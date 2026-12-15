#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🗑️ Esborra del tot (app 01.70.02): the accounts an administrator asked to delete from the app.

The app writes esborrats/{uid} {nom, tipus, autor, created, estat: "pendent"} (rules: administrators only) and asks
GitHub to run this workflow. For each pending one this script deletes, with a service account (server key):
  - the Firebase Authentication account (and the accounts of the same person's linked devices),
  - its Firestore data: editor access, access request, pre-approval, cameras / DJ, games, memberships in every team
    (also the linked devices'), call-up answers, health data, poll votes, forms of the phone, proposed photos…
then marks the request "fet" (or "error") with a short summary, and puts «(persona esborrada)» in place of the person's
name in the action log (registre, append-only for the app) and in the request itself (also for requests already done). Kept, as with «Esborra les meves dades»: the kit orders
and the notes of a hall. Requests done more than 30 days ago are removed.

Environment: ESBORRA_SA_JSON = the JSON key of a service account with the roles «Firebase Authentication Admin» and
«Cloud Datastore User» (docs/Guia_EsborrarComptes.md in the app repository). Compatible with Python 3.7+.
"""
import datetime
import json
import os
import re
import sys
import time

import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account

PROJECT = "volei-santpedor-eaa1d"
BASE = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents" % PROJECT
PREFIX = "projects/%s/databases/(default)/documents/" % PROJECT
IDT = "https://identitytoolkit.googleapis.com/v1/projects/%s" % PROJECT
SCOPES = ["https://www.googleapis.com/auth/cloud-platform"]
KEEP_DAYS = 30
ERASED = "(persona esborrada)"

# documents named after the uid (MyDataLogic.ownDocs + the editors' own ones)
OWN = ["editors", "requests", "cameres", "djs", "installs", "jocs", "repte", "salts", "agrada", "socis", "webpush", "claus", "jocs_amagats"]
# anonymous forms of a phone: create-only slots <uid>_n (MyDataLogic.slotDocs)
SLOTS = [("comentaris", 5), ("inscripcions", 4), ("provatures", 3), ("perduts", 5)]
# per team: (subcollection, field holding the uid) (MyDataLogic.TEAM_QUERIES)
TEAM_QUERIES = [("respostes", "owner"), ("benestar", "uid"), ("lesions", "uid")]


def log(msg):
    print("[%s] %s" % (datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S.%f")[:-3], msg), flush=True)


class Api(object):
    def __init__(self, info):
        self.creds = service_account.Credentials.from_service_account_info(info, scopes=SCOPES)
        self.s = requests.Session()

    def call(self, method, url, ok=(200,), **kw):
        for attempt in range(5):
            if not self.creds.valid:
                self.creds.refresh(Request())
            r = self.s.request(method, url, headers={"Authorization": "Bearer " + self.creds.token}, timeout=60, **kw)
            if r.status_code in (429, 500, 502, 503, 504):
                time.sleep(2 ** attempt)
                continue
            if r.status_code not in ok:
                raise RuntimeError("%s %s -> %d %s" % (method, url.split("?")[0], r.status_code, r.text[:200]))
            return r.json() if r.text else {}
        raise RuntimeError("%s: massa reintents" % url)

    # ---- Firestore
    def delete(self, path):
        """True if it existed (Firestore answers 200 both ways: read it first)."""
        existed = self.call("GET", BASE + "/" + path, ok=(200, 404)).get("name") is not None
        if existed:
            self.call("DELETE", BASE + "/" + path)
        return existed

    def query_eq(self, parent, collection, field, value):
        url = (BASE + "/" + parent if parent else BASE) + ":runQuery"
        body = {"structuredQuery": {"from": [{"collectionId": collection}], "limit": 500,
                                    "where": {"fieldFilter": {"field": {"fieldPath": field}, "op": "EQUAL", "value": {"stringValue": value}}}}}
        rows = self.call("POST", url, json=body)
        return [r["document"]["name"][len(PREFIX):] for r in rows if "document" in r]

    def list_ids(self, path, show_missing=False):
        out, token = [], None
        while True:
            q = {"pageSize": 300, "mask.fieldPaths": "x"}
            if show_missing:
                q["showMissing"] = "true"
            if token:
                q["pageToken"] = token
            r = self.call("GET", BASE + "/" + path + "?" + "&".join("%s=%s" % (k, v) for k, v in q.items()), ok=(200, 404))
            out += [d["name"].rsplit("/", 1)[1] for d in r.get("documents", [])]
            token = r.get("nextPageToken")
            if not token:
                return out

    def list_docs(self, path):
        """Every document of a collection with its fields: [(path, {field: string value})]."""
        out, token = [], None
        while True:
            r = self.call("GET", BASE + "/" + path + "?pageSize=300" + ("&pageToken=" + token if token else ""), ok=(200, 404))
            for d in r.get("documents", []):
                out.append((d["name"][len(PREFIX):], {k: v.get("stringValue") for k, v in d.get("fields", {}).items()}))
            token = r.get("nextPageToken")
            if not token:
                return out

    def patch(self, path, fields):
        mask = "&".join("updateMask.fieldPaths=%s" % k for k in fields)
        enc = {k: ({"stringValue": v} if isinstance(v, str) else {"integerValue": str(v)}) for k, v in fields.items()}
        self.call("PATCH", BASE + "/" + path + "?" + mask, json={"fields": enc})

    # ---- Firebase Authentication (admin)
    def email_of(self, uid):
        r = self.call("POST", IDT + "/accounts:lookup", ok=(200, 400), json={"localId": [uid]})
        users = r.get("users") or []
        return (users[0].get("email") or "").lower() if users else ""

    def revoke(self, uid):
        """A-4: every refresh token of [uid] stops working (its ID tokens expire within the hour)."""
        r = self.call("POST", IDT + "/accounts:update", ok=(200, 400), json={"localId": uid, "validSince": str(int(time.time()))})
        return "error" not in r

    def users(self):
        """All the e-mail accounts (anonymous phones are left out): uid -> {email, created, last} (ms)."""
        out, token = {}, None
        while True:
            url = IDT + "/accounts:batchGet?maxResults=1000" + ("&nextPageToken=" + token if token else "")
            r = self.call("GET", url)
            for u in r.get("users", []):
                if u.get("email"):
                    out[u["localId"]] = {"email": u["email"].lower(), "created": int(u.get("createdAt", "0")), "last": int(u.get("lastLoginAt", "0"))}
            token = r.get("nextPageToken")
            if not token or not r.get("users"):
                return out

    def delete_account(self, uid):
        r = self.call("POST", IDT + "/accounts:delete", ok=(200, 400), json={"localId": uid})
        return "error" not in r


def erase(api, uid):
    """Everything of [uid] (and its linked devices). Returns the summary counts."""
    n = {"docs": 0, "comptes": 0}

    def d(path):
        if api.delete(path):
            n["docs"] += 1

    email = api.email_of(uid)
    teams = [t for t in api.list_ids("equips", show_missing=True)]
    # the same person's linked devices: memberships whose «enllac» is this uid
    uids = {uid}
    for t in teams:
        for p in api.query_eq("equips/" + t, "membres", "enllac", uid):
            uids.add(p.rsplit("/", 1)[1])
    for u in sorted(uids):
        for c in OWN:
            d("%s/%s" % (c, u))
        for c, m in SLOTS:
            for i in range(m):
                d("%s/%s_%d" % (c, u, i))
        for p in api.query_eq("", "fotos_proposades", "owner", u):
            d(p)
        for t in teams:
            d("equips/%s/membres/%s" % (t, u))
            for c, f in TEAM_QUERIES:
                for p in api.query_eq("equips/" + t, c, f, u):
                    d(p)
            for poll in api.list_ids("equips/%s/enquestes" % t):
                d("equips/%s/enquestes/%s/vots/%s" % (t, poll, u))
        for poll in api.list_ids("enquestes"):
            d("enquestes/%s/vots/%s" % (poll, u))
        if api.delete_account(u):
            n["comptes"] += 1
    if email:
        d("preaprovats/" + email)
    return n


def _close(a, b):
    """The same word, or one letter changed, added or missing (a typo in a name: «Niibe» / «Niobe»)."""
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1 or min(len(a), len(b)) < 4:
        return False
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) == 1
    if len(a) > len(b):
        a, b = b, a
    return any(b[:i] + b[i + 1:] == a for i in range(len(b)))


def anonymized(text, name):
    """[text] with the span naming [name] replaced by ERASED, or None. A name of several words needs two of them
    (each may carry a typo) so that one surname alone never hides somebody else."""
    words = [w for w in re.findall(r"\w+", (name or "").lower(), re.UNICODE) if len(w) >= 3]
    if not words or not text:
        return None
    found = [(m, w) for m in re.finditer(r"\w+", text, re.UNICODE) for w in words if _close(m.group(0).lower(), w)]
    if len(set(w for _, w in found)) < min(2, len(words)):
        return None
    start, end = min(m.start() for m, _ in found), max(m.end() for m, _ in found)
    return text[:start] + ERASED + text[end:]


def forget_name(api, uid, name, log_docs):
    """Out of the action log and the request: the name of an erased person. Returns the log entries changed."""
    n = 0
    for path, f in log_docs:
        change = {}
        t = anonymized(f.get("titol"), name)
        if t is not None and t != f.get("titol"):
            change["titol"] = t
        if f.get("autor") == uid or anonymized(f.get("nom"), name) is not None:
            change["nom"] = ERASED
        if change:
            api.patch(path, change)
            f.update(change)
            n += 1
    api.patch("esborrats/" + uid, {"nom": ERASED})
    return n


def accounts_summary(api):
    """A-5 / A-6: the editors' last sign-in and the e-mail accounts with nothing (no access, request, pre-approval or service)."""
    users = api.users()
    keep = set(api.list_ids("editors")) | set(api.list_ids("requests")) | set(api.list_ids("serveis"))
    pre = set(api.list_ids("preaprovats"))
    orphans = [{"uid": u, "email": d["email"], "created": d["created"], "last": d["last"]}
               for u, d in users.items() if u not in keep and d["email"] not in pre]
    last = {u: d["last"] for u, d in users.items() if u in keep}
    now = datetime.datetime.utcnow().replace(microsecond=0).isoformat() + "Z"
    api.call("PATCH", BASE + "/comptes_estat/resum", json={"fields": {
        "orfes": {"stringValue": json.dumps(sorted(orphans, key=lambda o: o["created"]))},
        "darrers": {"stringValue": json.dumps(last)}, "actualitzat": {"stringValue": now}}})
    return len(orphans)


def main():
    raw = os.environ.get("ESBORRA_SA_JSON", "").strip()
    if not raw:
        log("Falta el secret ESBORRA_SA_JSON: no es pot esborrar res (vegeu docs/Guia_EsborrarComptes.md).")
        return 0
    api = Api(json.loads(raw))
    pending = api.query_eq("", "esborrats", "estat", "pendent")
    log("Peticions pendents: %d" % len(pending))
    for path in pending:
        uid = path.rsplit("/", 1)[1]
        try:
            n = erase(api, uid)
            api.patch(path, {"estat": "fet", "fet": datetime.datetime.utcnow().replace(microsecond=0).isoformat() + "Z",
                             "resum": "%d documents, %d comptes" % (n["docs"], n["comptes"])})
            log("Esborrat %s…: %d documents, %d comptes" % (uid[:6], n["docs"], n["comptes"]))
        except Exception as e:   # noqa: the next request goes on
            api.patch(path, {"estat": "error", "resum": str(e)[:300]})
            log("ERROR amb %s…: %s" % (uid[:6], e))
    # the erased person's name out of the action log and the request (also the requests done before this step)
    try:
        todo = [(p.rsplit("/", 1)[1], f.get("nom")) for p, f in api.list_docs("esborrats")
                if f.get("estat") == "fet" and f.get("nom") and f.get("nom") != ERASED]
        if todo:
            entries = api.list_docs("registre")
            for uid, name in todo:
                log("Nom tret del registre de %s…: %d entrades" % (uid[:6], forget_name(api, uid, name, entries)))
    except Exception as e:   # noqa: not essential, tried again next time
        log("No s'ha pogut treure el nom del registre: %s" % e)
    # A-4: close every session of an editor
    for path in api.query_eq("", "tancasessions", "estat", "pendent"):
        uid = path.rsplit("/", 1)[1]
        try:
            ok = api.revoke(uid)
            api.patch(path, {"estat": "fet" if ok else "error", "fet": datetime.datetime.utcnow().replace(microsecond=0).isoformat() + "Z",
                             "resum": "sessions tancades" if ok else "compte no trobat"})
            log("Sessions tancades de %s…" % uid[:6])
        except Exception as e:   # noqa
            api.patch(path, {"estat": "error", "resum": str(e)[:300]})
    # A-5 / A-6: last sign-ins and orphan accounts for the administrators
    try:
        log("Comptes orfes: %d" % accounts_summary(api))
    except Exception as e:   # noqa: not essential
        log("No s'ha pogut fer el resum de comptes: %s" % e)
    # requests done long ago: out
    limit = (datetime.datetime.utcnow() - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    for path in api.query_eq("", "esborrats", "estat", "fet"):
        doc = api.call("GET", BASE + "/" + path, ok=(200, 404))
        if doc.get("fields", {}).get("fet", {}).get("stringValue", "9") < limit:
            api.call("DELETE", BASE + "/" + path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
