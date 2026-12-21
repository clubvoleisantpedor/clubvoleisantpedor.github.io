#!/usr/bin/env python3
"""Sends the club's new notices and call-ups as web push notifications (iPhone / browsers).
01.60.02: also new polls (club and ★ teams), new documents and the board's reply to a comment sent
from this browser (comentaris/{uid}_n → webpush/{uid}; only the reply fields are read).
vsp-v99 (app 01.73.01): also a new gallery album of the subscription's teams or of the whole club (albums/{id}: only
the title, teams and the list of photo ids are read, never a photo).

Run by .github/workflows/webpush.yml every few minutes. It signs in to Firebase with the club's
sending-service account (listed in Firestore serveis/{uid}), reads the new public notices
(`avisos`) and call-ups (`convocatories`: public summaries, only the number called), and sends each one to the browsers subscribed in
`webpush/{uid}` that want it: whole-club notices for everybody, team ones for the subscription's
teams (★ in the web), call-ups of its teams. What was already sent is kept in config/webpush.
The first run only records what exists (nobody gets a pile of old notices).

Environment (GitHub secrets): WEBPUSH_SERVICE_EMAIL, WEBPUSH_SERVICE_PASSWORD, VAPID_PRIVATE_KEY,
optional VAPID_SUBJECT (mailto:…). Without them it does nothing and exits 0.
Python 3.7+. Needs `pywebpush` only to send (pure parts: python3 webpush_send.py --selftest).
"""
import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

API_KEY = (os.environ.get("FIREBASE_API_KEY") or "").strip() or "AIzaSyAfdF-SxBI89qHnq_Ke2jCki_HnXosBxoY"   # server key: set the FIREBASE_API_KEY secret (the web uses its own key restricted to the club domains)
PROJECT = "volei-santpedor-eaa1d"
BASE = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents" % PROJECT
SITE = "https://clubvoleisantpedor.github.io"
KEEP = 600   # ids remembered per kind
TEAMS = {3629: "Sènior Femení", 4578: "Sènior Masculí", -3: "Màsters Mixt", 3630: "Juvenil Femení V",
         3631: "Juvenil Femení N", 3632: "Cadet Femení V", 3633: "Cadet Femení N", 3634: "Infantil Femení V",
         4916: "Infantil Femení N", 6731: "Aleví Femení", -1: "Escola Aleví Femení", -2: "Escola Femení"}


# ---------------------------------------------------------------- pure parts (selftest)

# Only the browsers' real push services (same list as the Firestore rules): a made-up address must
# never make this job post somewhere else or fail.
PUSH_HOSTS = re.compile(r"^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|"
                        r"[a-z0-9-]+\.notify\.windows\.com)/[A-Za-z0-9_:/.=+?%&-]+$")
MAX_SENDS = 3000   # per run: a flood of subscriptions cannot keep the job busy for ever


def valid_sub(s):
    """A subscription this job may send to (the rules check the same; old documents may not)."""
    return (isinstance(s.get("endpoint"), str) and len(s["endpoint"]) < 800 and PUSH_HOSTS.match(s["endpoint"]) is not None
            and isinstance(s.get("p256dh"), str) and re.match(r"^[A-Za-z0-9_-]{80,100}$", s["p256dh"]) is not None
            and isinstance(s.get("auth"), str) and re.match(r"^[A-Za-z0-9_-]{16,30}$", s["auth"]) is not None)


def relevant(notice_teams, sub_teams):
    """Same rule as the app (MembersLogic.relevant): club-wide for all; no teams chosen = everything."""
    return not notice_teams or not sub_teams or any(t in sub_teams for t in notice_teams)


def notice_payload(a):
    title = ("⚠️ " if a.get("urgent") else "📣 ") + (a.get("titol") or "Avís del club")
    body = (a.get("text") or "").strip().replace("\n", " ")
    if len(body) > 180:
        body = body[:179] + "…"
    teams = [TEAMS.get(t) for t in (a.get("equips") or []) if TEAMS.get(t)]
    if teams and not body:
        body = ", ".join(teams)
    return {"title": title, "body": body, "url": "/#inici", "tag": "avis-" + a["id"]}


def convocation_payload(c):
    team = TEAMS.get(c.get("equip"), "Vòlei Santpedor")
    # public summary {partit, equip, n, created, autor}: never the meeting time or place (they are
    # team-only data); an old full document still counts its "convocades"
    n = c.get("n")
    if not isinstance(n, int) or isinstance(n, bool):
        n = len(c.get("convocades") or [])
    body = ("%d convocades" % n) if n > 0 else "Convocatòria publicada"
    return {"title": "🏐 Convocatòria · " + team, "body": body,
            "url": "/#agenda", "tag": "conv-" + c["id"]}


WEEKDAYS = ["dilluns", "dimarts", "dimecres", "dijous", "divendres", "dissabte", "diumenge"]


def nice_team(s):
    """Same as VSP.niceTeam (js/core.js): "VOLEI SANTPEDOR N" -> "Santpedor N"."""
    small = {"de", "del", "dels", "la", "les", "el", "els", "i", "y", "en", "a"}

    def tc(x):
        out = []
        for i, w in enumerate((x or "").strip().lower().split()):
            if w in small:
                out.append(w if i > 0 else w[:1].upper() + w[1:])
            elif len(w) <= 2 or (len(w) == 3 and not re.search("[aeiouàèéíòóú]", w)):
                out.append(w.upper())
            else:
                out.append(w[:1].upper() + w[1:])
        return " ".join(out)
    m = re.match(r"^(?:club\s+)?v[oò]lei\s+santpedor\b\s*(.*)$", (s or "").strip(), re.I)
    return ("Santpedor " + tc(m.group(1))).strip() if m else tc(s)


def agenda_matches(agenda_docs, today):
    """Upcoming official matches [{id, team, date, time, rival, home}] of agenda/{team} (as js/agenda.js)."""
    out = []
    for d in agenda_docs:
        team = d.get("equip") or int(d["id"])
        for p in d.get("partits") or []:
            if not isinstance(p, dict) or not p.get("f"):
                continue
            f = str(p["f"])
            t = int(p.get("t") or team)
            hm = f[11:16]
            gl, gv, lid = int(p.get("gl") or 0), int(p.get("gv") or 0), int(p.get("lid") or 0)
            if f[:10] < today or gl + gv > 0 or re.search("finali[tz]", str(p.get("st") or ""), re.I):
                continue
            home = lid != 0 and lid == t
            out.append({"id": str(p.get("id")), "team": t, "date": f[:10], "time": hm if hm and hm != "00:00" else None,
                        "rival": str(p.get("v") if home else p.get("l") or "").strip(), "home": home})
    return out


def time_payload(m):
    y, mo, dd = (int(x) for x in m["date"].split("-"))
    day = WEEKDAYS[datetime.date(y, mo, dd).weekday()]
    team = TEAMS.get(m["team"], "Vòlei Santpedor")
    where = ("vs " if m["home"] else "a ") + nice_team(m["rival"])
    return {"title": "🕒 Hora confirmada · " + team, "body": "%s %d/%d · %s · %s" % (day, dd, mo, m["time"], where),
            "url": "/#partit/" + m["id"], "tag": "hora-" + m["id"]}


def moved_payload(m, old):
    """6.2: a ★ team's match moved to another day or time (old = "YYYY-MM-DD|HH:MM" of the last look)."""
    y, mo, dd = (int(x) for x in m["date"].split("-"))
    day = WEEKDAYS[datetime.date(y, mo, dd).weekday()]
    team = TEAMS.get(m["team"], "Vòlei Santpedor")
    where = ("vs " if m["home"] else "a ") + nice_team(m["rival"])
    od, _, ot = old.partition("|")
    before = []
    if od != m["date"]:
        oy, om, odd = (int(x) for x in od.split("-"))
        before.append("%s %d/%d" % (WEEKDAYS[datetime.date(oy, om, odd).weekday()], odd, om))
    if ot:
        before.append(ot)
    body = "%s %d/%d%s · %s" % (day, dd, mo, (" · " + m["time"]) if m["time"] else "", where)
    if before:
        body += " (abans: " + " · ".join(before) + ")"
    return {"title": "🕒 Canvi d'hora o de dia · " + team, "body": body, "url": "/#partit/" + m["id"],
            "tag": "canvi-" + m["id"] + "-" + m["date"] + (m["time"] or "")}


def moved(matches, known):
    """[(match, old)] of the matches whose day changed, or whose time changed from one set time to another."""
    before = {}
    for k in known or []:
        i = k.find("=")
        if i > 0:
            before[k[:i]] = k[i + 1:]
    out = []
    for m in matches:
        old = before.get(m["id"])
        if old is None:
            continue
        od, _, ot = old.partition("|")
        if od != m["date"] or (ot and m["time"] and ot != m["time"]):
            out.append((m, old))
    return out


def still_valid(a, today):
    """Notices whose "fins" (visible until) has passed are not sent."""
    fins = a.get("fins") or ""
    return not fins or fins >= today


def plan(state, avisos, convs, subs, today, matches=None):
    """(messages to send as (sub, payload), new state). First run: nothing to send, only remember.
    [matches] (agenda_matches): a ★ team's match seen without a time that now has one → «Hora confirmada»."""
    first = not state.get("inicialitzat")
    matches = matches or []
    tbc_known = "sense_hora" in state
    moved_known = "horaris" in state
    seen_tbc = set(state.get("sense_hora") or [])
    seen_a, seen_c = set(state.get("avisos") or []), set(state.get("convocatories") or [])
    out = []
    if not first:
        for a in avisos:
            if a["id"] in seen_a or not still_valid(a, today):
                continue
            p = notice_payload(a)
            for s in subs:
                if s.get("avisos", True) and relevant(a.get("equips") or [], s.get("equips") or []):
                    out.append((s, p))
        for c in convs:
            if c["id"] in seen_c:
                continue
            p = convocation_payload(c)
            for s in subs:
                if s.get("convocatories", True) and c.get("equip") in (s.get("equips") or []):
                    out.append((s, p))
        if tbc_known:
            for m in matches:
                if m["time"] and m["id"] in seen_tbc:
                    p = time_payload(m)
                    for s in subs:
                        if s.get("convocatories", True) and m["team"] in (s.get("equips") or []):
                            out.append((s, p))
        if moved_known:
            for m, old in moved(matches, state.get("horaris")):
                p = moved_payload(m, old)
                for s in subs:
                    if s.get("convocatories", True) and m["team"] in (s.get("equips") or []):
                        out.append((s, p))
    new_state = {"inicialitzat": True,
                 "avisos": [a["id"] for a in avisos][-KEEP:],
                 "convocatories": [c["id"] for c in convs][-KEEP:],
                 "sense_hora": [m["id"] for m in matches if not m["time"]][-1500:],
                 "horaris": [m["id"] + "=" + m["date"] + "|" + (m["time"] or "") for m in matches][-1500:]}
    return out, new_state


def short(t, n=180):
    t = (t or "").strip().replace("\n", " ")
    return t if len(t) <= n else t[:n - 1] + "…"


def poll_payload(p):
    team = TEAMS.get(p.get("equip") or 0)
    return {"title": "🗳️ Enquesta nova" + (" · " + team if team else ""), "body": short(p.get("titol") or ""),
            "url": "/enquestes/", "tag": "enq-" + p["id"]}


def document_payload(d):
    return {"title": "📄 Document nou del club", "body": short(d.get("titol") or ""), "url": "/documents/", "tag": "doc-" + d["id"]}


def reply_payload(c):
    who = (c.get("respostaNom") or "").strip()
    return {"title": "💬 La junta t'ha respost" + (" (" + who + ")" if who else ""), "body": short(c.get("resposta") or ""),
            "url": "/#comentaris", "tag": "resp-" + c["id"]}


def reply_key(c):
    return c["id"] + "@" + (c.get("respostaQuan") or "")


def tournament_sig(t):
    return t["id"] + "=" + str(sum(1 for m in (t.get("partits") or []) if isinstance(m, dict) and m.get("hora")))


def plan_tournaments(state, tours, subs, today):
    """🏆 vsp-v58: a new tournament of the subscription's teams, and «its times are out» when more of its
    matches have a time than last time. First look only records. Returns (messages, signatures)."""
    out = []
    upcoming = [t for t in tours if isinstance(t, dict) and t.get("data") and (t.get("fins") or t["data"]) >= today and t.get("nom")]
    if "tornejos" in state:
        before = {}
        for sig in state.get("tornejos") or []:
            k, _, n = sig.partition("=")
            before[k] = int(n) if n.isdigit() else 0
        for t in upcoming:
            teams = [x for x in (t.get("equips") or []) if isinstance(x, int)] + \
                [g.get("equip") for g in (t.get("grups") or []) if isinstance(g, dict) and isinstance(g.get("equip"), int)]
            n = int(tournament_sig(t).split("=")[1])
            if t["id"] not in before:
                p = {"title": "🏆 Torneig: " + short(t["nom"], 80), "body": short(" · ".join(x for x in (t.get("data"), t.get("hora"), t.get("lloc")) if x)),
                     "url": "/#torneig/" + t["id"], "tag": "tor-" + t["id"]}
            elif before[t["id"]] == 0 and n > 0 and t["data"] > today:
                # vsp-v68 / 01.61.02: only once, when the times first come out, and never on the day itself
                # (coaches add times and results match by match: each one was a new notification)
                p = {"title": "🏆 Horaris del torneig " + short(t["nom"], 70), "body": "%d partits amb hora · %s" % (n, t.get("lloc") or t.get("data")),
                     "url": "/#torneig/" + t["id"], "tag": "torh-" + t["id"] + "-" + str(n)}
            else:
                continue
            for sub in subs:
                if sub.get("avisos", True) and relevant(teams, sub.get("equips") or []):
                    out.append((sub, p))
    return out, [tournament_sig(t) for t in tours if isinstance(t, dict) and t.get("id")][-KEEP:]


def plan_extra(state, polls, docs, comments, subs, now_iso):
    """(messages, state keys) for the 01.60.02 kinds. A kind seen for the first time only records what exists.
    [polls]: club (equip 0) and team polls; still open only. [comments]: id, resposta, respostaNom, respostaQuan."""
    out = []
    seen_p, seen_d, seen_r = (set(state.get(k) or []) for k in ("enquestes", "documents", "respostes"))
    if "enquestes" in state:
        for p in polls:
            if p["id"] in seen_p or str(p.get("tanca") or "9") < now_iso:
                continue
            pl = poll_payload(p)
            team = p.get("equip") or 0
            for s in subs:
                if s.get("avisos", True) and (team == 0 or team in (s.get("equips") or [])):
                    out.append((s, pl))
    if "documents" in state:
        for d in docs:
            if d["id"] in seen_d:
                continue
            pl = document_payload(d)
            for s in subs:
                if s.get("avisos", True):
                    out.append((s, pl))
    answered = [c for c in comments if (c.get("resposta") or "").strip()]
    if "respostes" in state:
        by_uid = {s["id"]: s for s in subs}
        for c in answered:
            if reply_key(c) in seen_r:
                continue
            s = by_uid.get(c["id"].rsplit("_", 1)[0])
            if s is not None:   # personal: sent even with the club notices off
                out.append((s, reply_payload(c)))
    return out, {"enquestes": [p["id"] for p in polls][-KEEP:], "documents": [d["id"] for d in docs][-KEEP:],
                 "respostes": [reply_key(c) for c in answered][-KEEP:]}


def album_payload(a):
    n = len(a.get("fotos") or [])
    return {"title": "📷 Àlbum nou a la galeria", "body": short((a.get("titol") or "") + " · %d fotos" % n),
            "url": "/#album/fs-" + a["id"], "tag": "alb-" + a["id"]}


def plan_albums(state, albums, subs):
    """vsp-v99: a new album (with photos) of the subscription's ★ teams, or of the whole club. Saving an album again
    keeps its id, so it is told once. First look only records. Returns (messages, ids)."""
    out = []
    with_photos = [a for a in albums if isinstance(a, dict) and a.get("id") and (a.get("fotos") or [])]
    if "albums" in state:
        seen = set(state.get("albums") or [])
        for a in with_photos:
            if a["id"] in seen:
                continue
            teams = [t for t in (a.get("equips") or []) if isinstance(t, int)]
            p = album_payload(a)
            for s in subs:
                if s.get("avisos", True) and relevant(teams, s.get("equips") or []):
                    out.append((s, p))
    # albums still without photos are not remembered: they are told when their photos are in
    return out, [a["id"] for a in with_photos][-KEEP:]


def acta_payload(n):
    return {"title": "📋 Ja hi ha l'acta · " + TEAMS.get(n.get("t"), "Vòlei Santpedor"),
            "body": short("%s %s %s" % (nice_team(n.get("l")), n.get("r") or "-", nice_team(n.get("v")))), "url": "/#acta/%d" % n["id"], "tag": "acta-%d" % n["id"]}


def plan_actes(state, news, subs, today):
    """vsp-v106: the digital match sheet of a ★ team is new (club/actes/llista.json «noves», app 01.77.02 ActesNews): once, and
    only within a week of its publication. First look only records. Returns (messages, ids)."""
    out = []
    news = [n for n in news if isinstance(n, dict) and isinstance(n.get("id"), int)]
    if "actes" in state:
        seen = set(str(x) for x in state.get("actes") or [])
        limit = (datetime.date(*[int(x) for x in today.split("-")]) - datetime.timedelta(days=7)).isoformat()
        for n in news:
            if str(n["id"]) in seen or str(n.get("p") or "") < limit:
                continue
            p = acta_payload(n)
            for s in subs:
                if s.get("avisos", True) and n.get("t") in (s.get("equips") or []):
                    out.append((s, p))
    return out, [str(n["id"]) for n in news][-KEEP:]


# ---- vsp-v107: how often everything is read, and what was sent

FULL_EVERY_S = 2 * 3600   # the clock reads everything at least this often (new match times come from the agenda)
SENT_KEEP = 25            # deliveries remembered for the board (Administració › Avisos al web)


def full_due(clock, state, mark, now):
    """Must this run read everything? A run asked for by whoever has just published: always. One of the clock's: only
    if the club's change mark (canvis/contingut) moved since the last full run, or that was [FULL_EVERY_S] ago."""
    last = state.get("complet")
    if not clock or not state.get("inicialitzat") or not isinstance(last, int):
        return True
    return mark is None or mark != state.get("marca") or not 0 <= now - last < FULL_EVERY_S


def deliveries(sent, at):
    """What was sent in a run, one row per notification: {tag, titol, quan, a, ok}. [sent]: (payload, ok) per browser.
    The board's replies are personal: never listed (this document can be read by every phone of the club)."""
    rows = {}
    for p, ok in sent:
        if p["tag"].startswith("resp-"):
            continue
        r = rows.setdefault(p["tag"], {"tag": p["tag"], "titol": short(p["title"], 90), "quan": at, "a": 0, "ok": 0})
        r["a"] += 1
        r["ok"] += 1 if ok else 0
    return list(rows.values())


def read_actes():
    """The list in this same checkout (no network, no database reads)."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "club", "actes", "llista.json")
    with open(path, encoding="utf-8") as f:
        return json.load(f).get("noves") or []


# ---------------------------------------------------------------- Firestore REST

def acta_ids():
    """The ids [plan_actes] remembers, to know without the database whether a sheet is new; None if not readable."""
    try:
        return [str(n["id"]) for n in read_actes() if isinstance(n, dict) and isinstance(n.get("id"), int)][-KEEP:]
    except Exception:
        return None


def http(method, url, body=None, token=None, form=False):
    data = None
    headers = {}
    if body is not None:
        data = body.encode() if form else json.dumps(body).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded" if form else "application/json"
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as r:
        txt = r.read().decode()
        return json.loads(txt) if txt else {}


def value(v):
    if "stringValue" in v:
        return v["stringValue"]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return v["doubleValue"]
    if "booleanValue" in v:
        return v["booleanValue"]
    if "timestampValue" in v:
        return v["timestampValue"]
    if "arrayValue" in v:
        return [value(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return {k: value(x) for k, x in v["mapValue"].get("fields", {}).items()}
    return None


def to_value(x):
    if x is None:
        return {"nullValue": None}
    if isinstance(x, dict):
        return {"mapValue": {"fields": {k: to_value(v) for k, v in x.items()}}}
    if isinstance(x, bool):
        return {"booleanValue": x}
    if isinstance(x, int):
        return {"integerValue": str(x)}
    if isinstance(x, list):
        return {"arrayValue": {"values": [to_value(i) for i in x]}}
    return {"stringValue": str(x)}


def doc(d):
    o = {k: value(v) for k, v in d.get("fields", {}).items()}
    o["id"] = d["name"].rsplit("/", 1)[-1]
    return o


def list_all(coll, token):
    out, page = [], None
    while True:
        url = BASE + "/" + coll + "?pageSize=300" + ("&pageToken=" + urllib.parse.quote(page) if page else "")
        r = http("GET", url, token=token)
        out += [doc(d) for d in r.get("documents", [])]
        page = r.get("nextPageToken")
        if not page:
            return out


def list_masked(coll, fields, token):
    """Like list_all, only [fields] (comentaris: never the text or the screenshot)."""
    out, page = [], None
    mask = "".join("&mask.fieldPaths=" + f for f in fields)
    while True:
        url = BASE + "/" + coll + "?pageSize=300" + mask + ("&pageToken=" + urllib.parse.quote(page) if page else "")
        r = http("GET", url, token=token)
        out += [doc(d) for d in r.get("documents", [])]
        page = r.get("nextPageToken")
        if not page:
            return out


def read_extra(token):
    """(polls, docs, comments); a kind that can't be read (rules not published yet) is None."""
    def safe(f):
        try:
            return f()
        except Exception as e:
            print("not read (%s)" % type(e).__name__)
            return None
    polls = safe(lambda: [dict(p, equip=0) for p in list_all("enquestes", token)])
    if polls is not None:
        for t in TEAMS:
            tp = safe(lambda: [dict(p, id="%d-%s" % (t, p["id"]), equip=t) for p in list_all("equips/%d/enquestes" % t, token)])
            polls += tp or []
    docs = safe(lambda: list_all("documents", token))
    comments = safe(lambda: list_masked("comentaris", ["resposta", "respostaNom", "respostaQuan"], token))
    return polls, docs, comments


def sign_in(email, password):
    """The service account's id token. On failure, says why in plain words (Firebase's error code,
    never the secrets) instead of a bare «HTTP Error 400»."""
    try:
        return http("POST", "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + API_KEY,
                    {"email": email, "password": password, "returnSecureToken": True})["idToken"]
    except urllib.error.HTTPError as e:
        try:
            code = json.loads(e.read().decode()).get("error", {}).get("message", "")
        except Exception:
            code = ""
        hint = {
            "INVALID_LOGIN_CREDENTIALS": "the e-mail or the password of the secrets do not match the Firebase user",
            "INVALID_PASSWORD": "the password secret does not match the Firebase user",
            "EMAIL_NOT_FOUND": "there is no Firebase user with that e-mail (Authentication > Users)",
            "INVALID_EMAIL": "the e-mail secret is not a valid address",
            "USER_DISABLED": "the Firebase user is disabled",
            "OPERATION_NOT_ALLOWED": "the Email/Password sign-in method is off (Authentication > Sign-in method)",
            "PASSWORD_LOGIN_DISABLED": "the Email/Password sign-in method is off (Authentication > Sign-in method)",
        }.get(code.split(" ")[0], "")
        print("Firebase sign-in failed: HTTP %d %s%s" % (e.code, code or "(no code)", (" — " + hint) if hint else ""))
        raise SystemExit(1)


def main():
    # secrets pasted with a space or a line break at the end still work
    email = (os.environ.get("WEBPUSH_SERVICE_EMAIL") or "").strip()
    password = (os.environ.get("WEBPUSH_SERVICE_PASSWORD") or "").strip()
    vapid = (os.environ.get("VAPID_PRIVATE_KEY") or "").strip()
    if not (email and password and vapid):
        print("Web push not configured yet (secrets missing): nothing to do.")
        return 0
    subject = os.environ.get("VAPID_SUBJECT") or "mailto:voleisantpedor@hotmail.com"
    token = sign_in(email, password)
    try:
        state = doc(http("GET", BASE + "/config/webpush", token=token))
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        state = {}
    clock = (os.environ.get("ORIGEN") or "").strip() == "rellotge"
    now_s = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
    try:
        mark = doc(http("GET", BASE + "/canvis/contingut", token=token)).get("t")
    except Exception as e:   # without the mark everything is read, as always
        print("mark not read (%s)" % type(e).__name__)
        mark = None
    news_actes = acta_ids()
    if news_actes == state.get("actes") and not full_due(clock, state, mark, now_s):
        print("nothing changed since the last full look: done with 2 reads")
        return 0
    avisos = list_all("avisos", token)
    convs = list_all("convocatories", token)
    subs = [s for s in list_all("webpush", token) if valid_sub(s)]
    today = datetime.date.today().isoformat()
    try:
        matches = agenda_matches(list_all("agenda", token), today)
    except Exception as e:   # the notices must go out even if the agenda can't be read
        print("agenda not read (%s)" % type(e).__name__)
        matches = None
    if matches is None:
        state = dict(state)
        prev_tbc = state.get("sense_hora")
        prev_hours = state.get("horaris")
    messages, new_state = plan(state, avisos, convs, subs, today, matches or [])
    polls, docs, comments = read_extra(token)
    try:
        tours = list_all("tornejos", token)
    except Exception as e:
        print("tournaments not read (%s)" % type(e).__name__)
        tours = None
    extra, extra_state = plan_extra(state, polls or [], docs or [], comments or [], subs,
                                    datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S"))
    for k, got in (("enquestes", polls), ("documents", docs), ("respostes", comments)):
        if got is None:   # not readable now: keep what was remembered, send nothing of that kind
            extra = [m for m in extra if not m[1]["tag"].startswith({"enquestes": "enq-", "documents": "doc-", "respostes": "resp-"}[k])]
            if k in state:
                extra_state[k] = state[k]
            else:
                extra_state.pop(k, None)
    messages += extra
    new_state.update(extra_state)
    try:
        albums = list_masked("albums", ["titol", "equips", "fotos"], token)
    except Exception as e:
        print("albums not read (%s)" % type(e).__name__)
        albums = None
    if albums is not None:
        amsgs, aids = plan_albums(state, albums, subs)
        messages += amsgs
        new_state["albums"] = aids
    elif "albums" in state:
        new_state["albums"] = state["albums"]
    try:
        cmsgs, cids = plan_actes(state, read_actes(), subs, today)
        messages += cmsgs
        new_state["actes"] = cids
    except Exception as e:
        print("match sheets not read (%s)" % type(e).__name__)
        if "actes" in state:
            new_state["actes"] = state["actes"]
    if tours is not None:
        tmsgs, tsigs = plan_tournaments(state, tours, subs, today)
        messages += tmsgs
        new_state["tornejos"] = tsigs
    elif "tornejos" in state:
        new_state["tornejos"] = state["tornejos"]
    if matches is None:   # keep what was remembered about the matches for the next run
        if prev_tbc is not None:
            new_state["sense_hora"] = prev_tbc
        else:
            new_state.pop("sense_hora", None)
        if prev_hours is not None:
            new_state["horaris"] = prev_hours
        else:
            new_state.pop("horaris", None)
    new_state["marca"] = mark
    new_state["complet"] = now_s
    new_state["enviats"] = state.get("enviats") or []
    print("subscriptions: %d · new messages: %d" % (len(subs), len(messages)))
    # remember what is being sent BEFORE sending: if anything fails half way, nothing is sent twice
    http("PATCH", BASE + "/config/webpush", {"fields": {k: to_value(v) for k, v in new_state.items()}}, token=token)
    messages = messages[:MAX_SENDS]
    if messages:
        from pywebpush import webpush, WebPushException   # only needed to send
        gone = set()
        sent = []
        for s, payload in messages:
            if s["id"] in gone:
                continue
            try:
                webpush(subscription_info={"endpoint": s["endpoint"], "keys": {"p256dh": s["p256dh"], "auth": s["auth"]}},
                        data=json.dumps(payload, ensure_ascii=False), vapid_private_key=vapid,
                        vapid_claims={"sub": subject}, ttl=86400, timeout=10)
                sent.append((payload, True))
            except WebPushException as e:
                sent.append((payload, False))
                code = getattr(getattr(e, "response", None), "status_code", None)
                if code in (404, 410):   # the browser dropped the subscription: forget it
                    gone.add(s["id"])
                    http("DELETE", BASE + "/webpush/" + s["id"], token=token)
                else:
                    print("send failed (%s) for one subscription" % code)
            except Exception as e:   # bad keys, timeouts, network: skip this one, never stop the job
                sent.append((payload, False))
                print("send failed (%s) for one subscription" % type(e).__name__)
        print("removed expired subscriptions: %d" % len(gone))
        rows = deliveries(sent, datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"))
        if rows:   # the board sees when each notice went out and to how many browsers
            http("PATCH", BASE + "/config/webpush?updateMask.fieldPaths=enviats",
                 {"fields": {"enviats": to_value((new_state["enviats"] + rows)[-SENT_KEEP:])}}, token=token)
    return 0


def selftest():
    subs = [{"id": "a", "equips": [3633], "avisos": True, "convocatories": True},
            {"id": "b", "equips": [], "avisos": True, "convocatories": True},
            {"id": "c", "equips": [3629], "avisos": False, "convocatories": True}]
    avisos = [{"id": "n1", "titol": "Entreno anul·lat", "equips": [3633]},
              {"id": "n2", "titol": "Sopar", "equips": []},
              {"id": "n3", "titol": "Vell", "equips": [], "fins": "2020-01-01"}]
    convs = [{"id": "100", "equip": 3629, "quedada": "9:30", "lloc": "Pavelló", "convocades": ["A", "B"]}]
    msgs, st = plan({}, avisos, convs, subs, "2026-11-20")
    assert msgs == [] and st["inicialitzat"] and st["avisos"] == ["n1", "n2", "n3"], "first run only records"
    msgs, st2 = plan({"inicialitzat": True, "avisos": [], "convocatories": []}, avisos, convs, subs, "2026-11-20")
    got = sorted((s["id"], p["tag"]) for s, p in msgs)
    assert got == [("a", "avis-n1"), ("a", "avis-n2"), ("b", "avis-n1"), ("b", "avis-n2"), ("c", "conv-100")], got
    msgs, _ = plan(st2, avisos, convs, subs, "2026-11-20")
    assert msgs == [], "never twice"
    p = notice_payload({"id": "x", "titol": "T", "text": "a" * 300, "urgent": True})
    assert p["title"].startswith("⚠️") and len(p["body"]) == 180
    assert convocation_payload(convs[0])["body"] == "2 convocades", "old full doc: only the count"
    assert convocation_payload({"id": "101", "equip": 3629, "partit": "101", "n": 5})["body"] == "5 convocades"
    assert convocation_payload({"id": "102", "equip": 3629, "n": 0})["body"] == "Convocatòria publicada"
    assert "Pavelló" not in str(convocation_payload(convs[0])) and "9:30" not in str(convocation_payload(convs[0]))
    assert relevant([1], []) and relevant([], [2]) and not relevant([1], [2])
    good = {"endpoint": "https://fcm.googleapis.com/fcm/send/abc:DEF-123", "p256dh": "B" * 87, "auth": "a" * 22}
    assert valid_sub(good)
    assert not valid_sub(dict(good, endpoint="https://nonexistent.invalid/x"))
    assert not valid_sub(dict(good, endpoint="https://fcm.googleapis.com.evil.example/x"))
    assert not valid_sub(dict(good, p256dh="short"))
    assert valid_sub(dict(good, endpoint="https://web.push.apple.com/QGm1abc"))
    assert valid_sub(dict(good, endpoint="https://wns2-db5p.notify.windows.com/w/?token=BQYAAAB%2bx&a=1"))
    # «Hora confirmada»: only for matches seen before without a time, only to their teams, never twice
    ag = [{"id": "3633", "equip": 3633, "partits": [
        {"id": 7, "f": "2026-11-28 00:00:00", "t": 3633, "l": "VOLEI SANTPEDOR N", "v": "CV ENCAMP", "lid": 3633},
        {"id": 8, "f": "2026-11-29 10:00:00", "t": 3633, "l": "AE MANRESA", "v": "VOLEI SANTPEDOR N", "lid": 1},
        {"id": 6, "f": "2026-11-01 00:00:00", "t": 3633, "l": "X", "v": "Y", "lid": 1}]}]
    m1 = agenda_matches(ag, "2026-11-24")
    assert [m["id"] for m in m1] == ["7", "8"]
    st0 = {"inicialitzat": True, "avisos": [], "convocatories": []}
    msgs, st3 = plan(st0, [], [], subs, "2026-11-24", m1)
    assert msgs == [] and st3["sense_hora"] == ["7"], "first look only records"
    ag[0]["partits"][0]["f"] = "2026-11-28 18:00:00"
    msgs, st4 = plan(st3, [], [], subs, "2026-11-24", agenda_matches(ag, "2026-11-24"))
    assert [(s["id"], p["tag"]) for s, p in msgs] == [("a", "hora-7")], msgs
    assert msgs[0][1]["body"] == "dissabte 28/11 · 18:00 · vs CV Encamp" and msgs[0][1]["url"] == "/#partit/7"
    assert plan(st4, [], [], subs, "2026-11-24", agenda_matches(ag, "2026-11-24"))[0] == []
    # 6.2 «Canvi d'hora o de dia»: a set time that changes, or another day; never the first time a time is set
    ag[0]["partits"][0]["f"] = "2026-11-28 19:30:00"
    msgs, st5 = plan(st4, [], [], subs, "2026-11-24", agenda_matches(ag, "2026-11-24"))
    assert [(s["id"], p["tag"]) for s, p in msgs] == [("a", "canvi-7-2026-11-2819:30")], msgs
    assert msgs[0][1]["body"] == "dissabte 28/11 · 19:30 · vs CV Encamp (abans: 18:00)", msgs[0][1]["body"]
    ag[0]["partits"][1]["f"] = "2026-11-30 10:00:00"
    msgs, st6 = plan(st5, [], [], subs, "2026-11-24", agenda_matches(ag, "2026-11-24"))
    assert len(msgs) == 1 and "(abans: diumenge 29/11 · 10:00)" in msgs[0][1]["body"], msgs
    assert plan(st6, [], [], subs, "2026-11-24", agenda_matches(ag, "2026-11-24"))[0] == [], "never twice"
    # 01.60.02: polls, documents, replies — first look only records; then once each, to the right browsers
    subs2 = [{"id": "u1", "equips": [3633], "avisos": True}, {"id": "u2", "equips": [3629], "avisos": False}]
    polls = [{"id": "p1", "equip": 0, "titol": "Sopar", "tanca": "2026-12-20T00:00:00Z"},
             {"id": "3633-p2", "equip": 3633, "titol": "Horari", "tanca": "2026-12-20T00:00:00Z"},
             {"id": "3629-p3", "equip": 3629, "titol": "Vell", "tanca": "2026-12-01T00:00:00Z"}]
    docs = [{"id": "d1", "titol": "Normativa"}]
    coms = [{"id": "u2_0", "resposta": "Ho mirem", "respostaNom": "Anna", "respostaQuan": "t1"}, {"id": "u1_1", "resposta": ""}]
    now = "2026-12-10T10:00:00"
    m, sx = plan_extra({}, polls, docs, coms, subs2, now)
    assert m == [] and sx["respostes"] == ["u2_0@t1"], "first look only records"
    m, _ = plan_extra({"enquestes": [], "documents": [], "respostes": []}, polls, docs, coms, subs2, now)
    got = sorted((s["id"], p["tag"]) for s, p in m)
    assert got == [("u1", "doc-d1"), ("u1", "enq-3633-p2"), ("u1", "enq-p1"), ("u2", "resp-u2_0")], got
    assert plan_extra(sx, polls, docs, coms, subs2, now)[0] == [], "never twice"
    coms[0]["respostaQuan"] = "t2"
    m, _ = plan_extra(sx, polls, docs, coms, subs2, now)
    assert [(s["id"], p["tag"]) for s, p in m] == [("u2", "resp-u2_0")], "a changed reply is told again"
    assert reply_payload(coms[0])["title"] == "💬 La junta t'ha respost (Anna)" and poll_payload(polls[1])["title"] == "🗳️ Enquesta nova · Cadet Femení N"
    # 🏆 tournaments: first look records; a new one goes to its teams; more matches with a time = «Horaris»
    tours = [{"id": "T1", "nom": "Torneig de Nadal", "data": "2026-12-08", "lloc": "Manresa", "equips": [3633],
              "grups": [{"id": "g1", "equip": 3633}], "partits": []}]
    m, sig = plan_tournaments({}, tours, subs, "2026-12-04")
    assert m == [] and sig == ["T1=0"], "first look only records"
    m, sig = plan_tournaments({"tornejos": []}, tours, subs, "2026-12-04")
    assert sorted((x["id"], p["tag"]) for x, p in m) == [("a", "tor-T1"), ("b", "tor-T1")], m
    tours[0]["partits"] = [{"id": "m1", "hora": "10:00", "grup": "g1", "rival": "X"}]
    m, sig2 = plan_tournaments({"tornejos": sig}, tours, subs, "2026-12-04")
    assert [p["tag"] for _, p in m] == ["torh-T1-1", "torh-T1-1"] and sig2 == ["T1=1"], m
    assert plan_tournaments({"tornejos": sig2}, tours, subs, "2026-12-04")[0] == [], "never twice"
    assert plan_tournaments({"tornejos": []}, tours, subs, "2026-12-09")[0] == [], "past tournaments are not told"
    # 📷 vsp-v99 albums: first look records; a new one with photos to its teams (whole club = all); never twice
    albs = [{"id": "A1", "titol": "Partit a Manresa", "equips": [3633], "fotos": ["f1", "f2"]},
            {"id": "A2", "titol": "Sopar", "equips": [], "fotos": ["f3"]},
            {"id": "A3", "titol": "Buit", "equips": [3629], "fotos": []}]
    m, ids = plan_albums({}, albs, subs)
    assert m == [] and ids == ["A1", "A2"], "first look only records"
    m, ids = plan_albums({"albums": []}, albs, subs)
    assert sorted((x["id"], p["tag"]) for x, p in m) == [("a", "alb-A1"), ("a", "alb-A2"), ("b", "alb-A1"), ("b", "alb-A2")], m
    assert album_payload(albs[0]) == {"title": "📷 Àlbum nou a la galeria", "body": "Partit a Manresa · 2 fotos", "url": "/#album/fs-A1", "tag": "alb-A1"}
    assert plan_albums({"albums": ids}, albs, subs)[0] == [], "never twice"
    albs[2]["fotos"] = ["f9"]
    m, _ = plan_albums({"albums": ids}, albs, subs)
    assert sorted(x["id"] for x, _ in m) == ["b"], "an empty album is told when its photos are in (to its teams)"
    # vsp-v106: match sheets
    news = [{"id": 7, "t": 3633, "l": "VOLEI SANTPEDOR N", "v": "CV ENCAMP", "r": "3-1", "p": "2026-12-20"}, {"id": 8, "t": 3631, "l": "A", "v": "B", "r": "3-1", "p": "2026-12-20"},
            {"id": 9, "t": 3633, "l": "A", "v": "B", "r": "3-1", "p": "2026-12-01"}]
    m, ids = plan_actes({}, news, subs, "2026-12-21")
    assert m == [] and ids == ["7", "8", "9"], "first look only records"
    m, _ = plan_actes({"actes": []}, news, subs, "2026-12-21")
    assert [(s["id"], p["url"]) for s, p in m] == [("a", "/#acta/7")] and m[0][1]["body"] == "Santpedor N 3-1 CV Encamp", m
    assert plan_actes({"actes": ids}, news, subs, "2026-12-21")[0] == [], "never twice"
    # vsp-v107: when everything is read, and the deliveries the board sees
    st = {"inicialitzat": True, "complet": 1000, "marca": 5}
    assert full_due(False, st, 5, 1100), "whoever publishes: always"
    assert not full_due(True, st, 5, 1100), "the clock, nothing changed"
    assert full_due(True, st, 6, 1100) and full_due(True, st, None, 1100) and full_due(True, {}, 5, 1100)
    assert full_due(True, st, 5, 1000 + FULL_EVERY_S) and full_due(True, st, 5, 900), "too long ago, or the time went back"
    dl = deliveries([({"tag": "avis-1", "title": "A"}, True), ({"tag": "avis-1", "title": "A"}, False),
                     ({"tag": "resp-u_1", "title": "Maria"}, True)], "x")
    assert dl == [{"tag": "avis-1", "titol": "A", "quan": "x", "a": 2, "ok": 1}], dl
    assert value(to_value(dl)) == dl, "saved and read back"
    print("selftest OK")
    return 0


if __name__ == "__main__":
    sys.exit(selftest() if "--selftest" in sys.argv else main())
