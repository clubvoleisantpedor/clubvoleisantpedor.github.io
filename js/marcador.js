/*
 * 📡 Marcador en directe des de la web (vsp-v70): the same broadcast as the app's scoreboard.
 *  - Same wire format (live/LiveCodec.kt), signed like the app (live/LiveSign.kt: ECDSA P-256, raw r||s).
 *  - Same permissions: anybody can broadcast with a private link; to appear in the club's «En directe»
 *    list (and notify the families) the browser must be an editor (session of the editors' zone) or an
 *    approved player / family of the team (anonymous session) — the Firestore rules decide.
 *  - Same match lock (live/BroadcastLock.kt): one phone per match, «fi» when it is over, the board can stop it.
 *  - The match survives a reload (localStorage) while it is under 12 h old.
 */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc;
  function T() { return VSP.t.apply(null, arguments); }

  var STORE = "scorer_v1";
  var ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
  var BEAT_MS = 90000, STALE_MS = 15 * 60000, MAX_AGE = 12 * 3600000, MIN_GAP = 2500;
  /** Formats of the app (scoreboard/ScoreEngine.kt Rules): setsToWin, points, tie-break, lead, time-outs, subs, all sets. */
  var PRESETS = [
    { k: "b5", r: [3, 25, 15, 2, 2, 6, 0] }, { k: "b3", r: [2, 25, 15, 2, 2, 6, 0] }, { k: "b3_21", r: [2, 21, 15, 2, 2, 6, 0] },
    { k: "b3_15", r: [2, 15, 15, 2, 2, 6, 0] }, { k: "alevi", r: [3, 15, 15, 2, 2, 6, 1] }, { k: "one25", r: [1, 25, 15, 2, 2, 6, 0] }
  ];

  // ---------------------------------------------------------------- pure parts (tested with node)
  var SC = VSP.scorer = {};
  /** WM1: the rivals a team has met or will meet (most frequent first, at most [n]). Pure: tested. */
  SC.rivalsOf = function (matches, team, n) {
    var c = {}, order = [];
    matches.forEach(function (m) { if (m.team !== team) return; var r = m.homeIsClub ? m.away : m.home; if (!r) return; if (!c[r]) { c[r] = 0; order.push(r); } c[r]++; });
    return order.slice().sort(function (a, b) { return (c[b] - c[a]) || (order.indexOf(a) - order.indexOf(b)); }).slice(0, n || 8);
  };
  /** WM1: our side's name in the agenda («Santpedor N»), or "". Pure. */
  SC.clubSide = function (matches, team) {
    var m = matches.filter(function (x) { return x.team === team; })[0];
    return m ? VSP.niceTeam(m.homeIsClub ? m.home : m.away) : "";
  };
  /** WM1: the usual format of a team: Aleví 5 sets to 15 played out, school teams best of 3, else best of 5. Pure: tested. */
  SC.formatFor = function (team) { return team === 6731 ? "alevi" : team === -1 || team === -2 ? "b3" : "b5"; };
  SC.newTopic = function (rnd) {
    rnd = rnd || function (n) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
    var s = "vsp-"; for (var i = 0; i < 12; i++) s += ALPHABET[rnd(ALPHABET.length)]; return s;
  };
  /** BroadcastLock.key: "m" + federation id, or "x" + 20 hex of SHA-1(home|away|day) for a match typed by hand. */
  SC.norm = function (s) {
    var n = String(s || "").normalize("NFD");
    try { n = n.replace(new RegExp("\\p{M}+", "gu"), ""); } catch (e) { n = n.replace(/[̀-ͯ]+/g, ""); }
    return n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  };
  SC.lockKey = function (isq, home, away, day) {
    if (isq !== null && isq !== undefined && isq !== "" && /^-?\d+$/.test(String(isq))) return Promise.resolve("m" + String(isq).replace("-", "n"));
    var data = new TextEncoder().encode(SC.norm(home) + "|" + SC.norm(away) + "|" + day);
    return crypto.subtle.digest("SHA-1", data).then(function (h) {
      return "x" + Array.prototype.map.call(new Uint8Array(h), function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("").slice(0, 20);
    });
  };
  /** The wire snapshot (LiveCodec.encode), without the signature. */
  SC.snapshot = function (m, end, now) {
    return { v: 1, id: m.id, h: m.h, a: m.a, r: m.r, f: m.f, e: m.e, x: m.x || "", st: m.st, c: m.c || "", end: end, t: now };
  };
  /** The title on the relay (LiveCodec.title), in Catalan like the app. */
  SC.title = function (m, s, end) {
    var head = m.h + " " + s.sh + "-" + s.sa + " " + m.a;
    if (end === 2) return head + " · Retransmissió aturada";
    if (s.done || end === 1) return head + " · Final (" + s.sets.map(function (x) { return x[0] + "-" + x[1]; }).join(", ") + ")";
    return head + " · Set " + s.n + ": " + s.h + "-" + s.a;
  };
  /** The app's ScoreEngine on the event log (same as live/index.html). */
  SC.state = function (m) {
    var r = String(m.r).split(",").map(Number);
    var R = { win: r[0], pts: r[1], tb: r[2], lead: r[3], to: r[4], subs: r[5], all: r[6] === 1 };
    R.max = R.win * 2 - 1;
    var S = { sets: [], h: 0, a: 0, sh: 0, sa: 0, n: 1, server: m.f === "A" ? "A" : "H", toH: 0, toA: 0, suH: 0, suA: 0, done: false, R: R };
    var first = S.server, e = m.e || "";
    function target() { return (R.max > 1 && S.n === R.max) ? R.tb : R.pts; }
    for (var i = 0; i < e.length && !S.done; i++) {
      var c = e[i];
      if (c === "[") { var j = e.indexOf("]", i); if (j < 0) break; i = j; continue; }
      if (c === "h" || c === "a") {
        var side = c === "h" ? "H" : "A";
        S.server = side;
        if (side === "H") S.h++; else S.a++;
        if (Math.max(S.h, S.a) >= target() && Math.abs(S.h - S.a) >= R.lead) {
          S.sets.push([S.h, S.a]); if (S.h > S.a) S.sh++; else S.sa++;
          S.done = R.all ? S.sets.length >= R.max : (S.sh === R.win || S.sa === R.win);
          if (!S.done) { S.n++; S.h = 0; S.a = 0; S.toH = S.toA = S.suH = S.suA = 0; first = first === "H" ? "A" : "H"; S.server = first; }
        }
      } else if (c === "T") S.toH = Math.min(S.toH + 1, R.to);
      else if (c === "t") S.toA = Math.min(S.toA + 1, R.to);
      else if (c === "C") S.suH = Math.min(S.suH + 1, R.subs);
      else if (c === "c") S.suA = Math.min(S.suA + 1, R.subs);
      else if (c === "V" || c === "v") { S.server = c === "V" ? "H" : "A"; if (S.h === 0 && S.a === 0) first = S.server; }
    }
    if (S.done) { var last = S.sets[S.sets.length - 1]; S.h = last[0]; S.a = last[1]; }
    S.setPoint = function (side) {
      if (S.done) return false;
      var mine = (side === "H" ? S.h : S.a) + 1, theirs = side === "H" ? S.a : S.h;
      return mine >= target() && mine - theirs >= R.lead;
    };
    S.matchPoint = function (side) {
      if (!S.setPoint(side)) return false;
      var my = side === "H" ? S.sh : S.sa, their = side === "H" ? S.sa : S.sh;
      return R.all ? (S.sets.length + 1 === R.max && my + 1 > their) : my + 1 === R.win;
    };
    return S;
  };
  /** Adds an event unless the match is over or a counter is full (the app's ScoreEngine caps them too). */
  SC.add = function (m, ev) {
    var s = SC.state(m);
    if (s.done) return false;
    if ((ev === "T" && s.toH >= s.R.to) || (ev === "t" && s.toA >= s.R.to) || (ev === "C" && s.suH >= s.R.subs) || (ev === "c" && s.suA >= s.R.subs)) return false;
    m.e += ev; return true;
  };
  /** How many events the log has: a line-up in brackets (a match taken from the app) counts as one. */
  SC.count = function (e) { return String(e || "").replace(/\[[^\]]*\]/g, "L").length; };
  function parts(m) { return String(m.x || "").split(";").filter(Boolean); }
  /** Undo the last event, and what was noted after it (the ⭐ of that point, the names of that substitution). */
  SC.undo = function (m) {
    if (!m.e) return;
    m.e = /\]$/.test(m.e) ? m.e.slice(0, m.e.lastIndexOf("[")) : m.e.slice(0, -1);
    var n = SC.count(m.e);
    m.x = parts(m).filter(function (p) { return parseInt(p, 10) <= n; }).join(";");
  };
  /** ⭐ vsp-v106 The moment marked right now (nothing has happened since), as in the app's Event.Star: "events before:*:time in base 36". */
  SC.starred = function (m) { var p = parts(m), l = p.length ? p[p.length - 1].split(":") : []; return l.length === 3 && l[1] === "*" && Number(l[0]) === SC.count(m.e); };
  SC.star = function (m, now) {
    var p = parts(m);
    if (SC.starred(m)) p.pop();
    else if (p.filter(function (x) { return x.split(":")[1] === "*"; }).length < 30) p.push(SC.count(m.e) + ":*:" + now.toString(36));
    m.x = p.join(";");
  };
  /** 🐢 vsp-v106 Messages the rest of the match may use, and the least time between two so that the day's ones last (LiveQuota). */
  SC.need = function (r, sets, points) {
    var max = r[0] * 2 - 1, n = 0;
    for (var i = sets + 1; i <= max; i++) n += SC.setCost(max > 1 && i === max ? r[2] : r[1]);
    return Math.max(0, n - points) + 5;
  };
  SC.gap = function (left, need) { return left === null || left === undefined || left >= need ? MIN_GAP : Math.min(40000, Math.max(28000, 25000 * need / Math.max(1, left))); };
  /** 🚦 ✅ 🐢 🛟 ❌ how it is going, for the scorer (the app's LiveState). */
  SC.health = function (s) { return s.err ? "bad" : !s.sent ? "start" : s.reserve ? "reserve" : s.saving ? "saving" : "ok"; };
  /** 🤝 vsp-v106 The QR that passes the scoreboard to another phone (the app's live/Handover.kt). All of it after the «#». */
  SC.passUrl = function (origin, o) { return origin + "/live/?pas=1#" + [o.topic, o.key || "0", o.code || "0", o.isq || "0"].join("."); };
  SC.passOf = function (hash) {
    var p = String(hash || "").replace(/^#/, "").split(".");
    if (p.length !== 4 || !/^vsp-[a-z0-9]{6,32}$/.test(p[0])) return null;
    var key = p[1] === "0" ? null : p[1], code = p[2] === "0" ? null : p[2];
    if (!key !== !code || (key && !/^[A-Za-z0-9_-]{43}$/.test(key)) || (code && !/^[a-z0-9]{20,64}$/.test(code))) return null;
    return { topic: p[0], key: key, code: code, isq: /^\d{1,12}$/.test(p[3]) && p[3] !== "0" ? Number(p[3]) : null };
  };
  SC.hash = function (code) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)).then(function (h) { return btoa(String.fromCharCode.apply(null, new Uint8Array(h))); });
  };
  /** The private key from its number (d) and the public key of the list (SPKI: its last 64 bytes are x and y). */
  SC.jwkOf = function (d, pub) {
    var b = atob(String(pub).replace(/-/g, "+").replace(/_/g, "/")), raw = [];
    for (var i = b.length - 64; i < b.length; i++) raw.push(b.charCodeAt(i));
    return { kty: "EC", crv: "P-256", d: d, x: b64u(raw.slice(0, 32)), y: b64u(raw.slice(32)), key_ops: ["sign"], ext: true };
  };
  /** resultats/{topic} (results/ResultsPublisher.kt). */
  SC.result = function (m, s, at) {
    var d = new Date(at);
    return { local: m.h.slice(0, 60), visitant: m.a.slice(0, 60), sets_local: s.sh, sets_visitant: s.sa,
      parcials: s.sets.map(function (x) { return x[0] + "-" + x[1]; }).join(", ").slice(0, 80), competicio: (m.c || "").slice(0, 80),
      data: d.getFullYear() + "-" + VSP.pad(d.getMonth() + 1) + "-" + VSP.pad(d.getDate()), t: at };
  };

  // ---------------------------------------------------------------- keys and signature (WebCrypto)
  function b64u(buf) {
    var b = new Uint8Array(buf), s = ""; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  var ALG = { name: "ECDSA", namedCurve: "P-256" };
  SC.newKeys = function () {
    return crypto.subtle.generateKey(ALG, true, ["sign", "verify"]).then(function (kp) {
      return Promise.all([crypto.subtle.exportKey("spki", kp.publicKey), crypto.subtle.exportKey("jwk", kp.privateKey)])
        .then(function (x) { return { pub: b64u(x[0]), jwk: x[1], key: kp.privateKey }; });
    });
  };
  SC.importKey = function (jwk) { return crypto.subtle.importKey("jwk", jwk, ALG, false, ["sign"]); };
  SC.sign = function (d, topic, key) {
    return crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(VSP.liveCanonical(d, topic)))
      .then(function (sig) { d.sg = b64u(sig); return d; });
  };

  if (typeof document === "undefined" || !VSP.pages) return;   // node tests: pure parts only

  // ---------------------------------------------------------------- sessions (same accounts as the app)
  var edCache = null;
  /** The editors' zone session of this browser (editors/index.html keeps its refresh token), or null. */
  function editor() {
    if (edCache && Date.now() < edCache.until) return Promise.resolve(edCache);
    var rt = null;
    try { rt = sessionStorage.getItem("vspe_refresh") || localStorage.getItem("vspe_refresh"); } catch (e) {}
    if (!rt) return Promise.resolve(null);
    return fetch("https://securetoken.googleapis.com/v1/token?key=" + VSP.FIREBASE_KEY, { method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(rt) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.id_token ? (edCache = { kind: "ed", token: j.id_token, uid: j.user_id, until: Date.now() + 50 * 60000 }) : null; })
      .catch(function () { return null; });
  }
  function tokenOf(kind) {
    if (kind === "ed") return editor().then(function (e) { if (!e) throw new Error("no editor"); return e.token; });
    return VSP.token();
  }
  function uidOf(kind) { return kind === "ed" ? editor().then(function (e) { return e && e.uid; }) : VSP.token().then(function () { return VSP.uid(); }); }
  function fsCall(kind, method, path, body, query) {
    return tokenOf(kind).then(function (t) {
      var h = { Authorization: "Bearer " + t }; if (body) h["Content-Type"] = "application/json";
      return fetch(VSP.FS_BASE + "/" + path + (query || ""), { method: method, headers: h, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) {
      if (r.status === 404 && method === "GET") return null;
      return r.text().then(function (txt) {
        if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
        return txt ? JSON.parse(txt) : {};
      });
    });
  }
  function fsGet(kind, path) { return fsCall(kind, "GET", path).then(function (d) { return d && d.fields ? VSP.fsDoc(d) : null; }); }
  function fsSet(kind, path, data) { return fsCall(kind, "PATCH", path, { fields: VSP.toFields(data) }); }
  function fsUpdate(kind, path, data) {
    var mask = Object.keys(data).map(function (k) { return "updateMask.fieldPaths=" + encodeURIComponent(k); }).join("&");
    return fsCall(kind, "PATCH", path, { fields: VSP.toFields(data) }, "?" + mask + "&currentDocument.exists=true");
  }
  function fsDel(kind, path) { return fsCall(kind, "DELETE", path).catch(function () {}); }
  function approvedTeams() { return (VSP.storeJson("mem_approved", undefined, []) || []).map(Number).filter(function (t) { return VSP.team(t); }); }

  /** Who can list (for the setup screen): "ed", "anon" (with teams) or null (private link only). */
  function whoLists(team) {
    return editor().then(function (e) {
      if (e) return { kind: "ed" };
      var ap = approvedTeams();
      return ap.length ? { kind: "anon", teams: ap, ofTeam: team != null && ap.indexOf(Number(team)) >= 0 } : null;
    });
  }

  // ---------------------------------------------------------------- the broadcast
  var M = null;          // { m: match, topic, jwk, kind, lock, listed, uid }
  var left = null, leftAt = 0, urgent = false, minorTimer = null, passing = null;   // 🐢 🤝 vsp-v106
  var key = null, sending = false, dirty = false, lastSent = 0, sendErr = "", beatTimer = null, wake = null;
  function save() { if (M) VSP.store(STORE, JSON.stringify(M)); else try { localStorage.removeItem(STORE); } catch (e) {} }
  function load() {
    var o = null; try { o = JSON.parse(VSP.store(STORE) || "null"); } catch (e) {}
    if (!o || !o.m || !o.topic || Date.now() - o.m.st > MAX_AGE) return null;
    return o;
  }

  function post(path, title, body) {
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
    return fetch(VSP.NTFY + "/" + path + (title ? "?title=" + encodeURIComponent(title) + "&tags=volleyball" : ""), { method: "POST", body: body, signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        clearTimeout(tm);
        if (!r.ok) { var e = new Error(r.status === 429 ? T("sc.err_rate") : T("sc.err_server", r.status)); e.limited = r.status === 429; throw e; }
      }, function () { clearTimeout(tm); throw new Error(T("sc.err_relay")); });   // «Load failed» says nothing to anybody
  }
  // 🛟 vsp-v103 the relay or, while it fails, the club's database (js/reserva.js): only for listed matches
  var route = VSP.sendRoute(), unannounced = null;
  function deliver(cur, title, body, t) {
    function relay() {
      return post(cur.topic, title, body).then(function () {
        count(cur, "ok"); if (left !== null) left = Math.max(0, left - 1);
        route.ok();
        if (unannounced) { var u = unannounced; unannounced = null; post(VSP.CHANNEL, u.title, u.body).catch(function () { unannounced = u; }); }
      }, function (e) { count(cur, e.limited ? "limit" : "xarxa"); route.failed(Date.now(), e.limited); throw e; });
    }
    function spare() {
      return cur.listed && cur.uid ? fsSet(cur.kind, "marcadors/" + cur.topic, { owner: cur.uid, s: body, t: t }).then(function () {
        if (!count(cur, "reserva")) saveHealth(cur, false);
      }) : Promise.reject(new Error("private"));
    }
    if (route.due(Date.now())) return relay().catch(function (e) { return spare().catch(function () { throw e; }); });
    return spare().catch(relay);
  }
  /** 🩺 vsp-v106 How the messages went (the app's LiveHealth): counted here, left in salut/{topic} at the end and when the reserve starts. */
  function count(cur, k) { var n = cur.n = cur.n || {}, was = n[k] || 0; n[k] = was + 1; return was; }
  function saveHealth(cur, fi) {
    if (!cur.listed || !cur.uid) return;
    var n = cur.n || {};
    fsSet(cur.kind, "salut/" + cur.topic, { owner: cur.uid, t: Date.now(), os: /iPhone|iPad/.test(navigator.userAgent) ? "iphone" : "web", h: cur.m.h.slice(0, 60), a: cur.m.a.slice(0, 60),
      ok: n.ok || 0, reserva: n.reserva || 0, limit: n.limit || 0, xarxa: n.xarxa || 0, perduts: n.perduts || 0, fi: fi }).catch(function () {});
  }
  function askLeft() { if (Date.now() - leftAt < 600000) return; leftAt = Date.now(); quotaLeft().then(function (n) { if (n !== null) left = n; }); }
  function gapNow() {
    if (!M || route.on()) return MIN_GAP;   // the reserve route has no daily limit
    var s = SC.state(M.m); return SC.gap(left, SC.need(M.m.r.split(",").map(Number), s.sets.length, s.done ? 0 : s.h + s.a));
  }
  /** Waits the time between two messages; something important (end of a set, set point) cuts it short. */
  function pause(ms) {
    var until = Date.now() + ms;
    return new Promise(function (res) {
      setTimeout(function look() { if (Date.now() >= until || urgent) res(); else setTimeout(look, 500); }, Math.min(ms, MIN_GAP));
    });
  }
  /** Sends the newest state: at most one message every MIN_GAP, retried until it gets through. */
  function push(end) {
    if (!M) return Promise.resolve();
    if (end !== undefined) M.end = end;
    if (sending) { dirty = true; return Promise.resolve(); }
    clearTimeout(minorTimer);
    sending = true; dirty = false; urgent = false;
    var cur = M, end0 = M.end || 0, m = M.m, topic = M.topic, s = SC.state(m), d = SC.snapshot(m, end0, Date.now());
    var p = (key ? SC.sign(d, topic, key) : Promise.resolve(d)).then(function (d2) { return deliver(cur, SC.title(m, s, end0), JSON.stringify(d2), d2.t); });
    return p.then(function () { lastSent = Date.now(); sendErr = ""; }, function (e) { sendErr = navigator.onLine === false ? T("sc.err_offline") : (e.message || "error"); dirty = true; count(cur, "perduts"); })
      .then(function () {
        save(); status(); askLeft();
        return sendErr ? new Promise(function (res) { setTimeout(res, 4000); }) : pause(gapNow());
      }).then(function () { sending = false; if (dirty && M) return push(); });
  }
  /** The last message (finished / stopped): sent on its own, a few retries, whatever the queue is doing. */
  function finalSend(cur, k, endCode) {
    var s = SC.state(cur.m), tries = 0;
    function once() {
      var d = SC.snapshot(cur.m, endCode, Date.now());
      return (k ? SC.sign(d, cur.topic, k) : Promise.resolve(d)).then(function (d2) { return deliver(cur, SC.title(cur.m, s, endCode), JSON.stringify(d2), d2.t); })
        .catch(function () { if (++tries < 4) return new Promise(function (r) { setTimeout(r, 2500 * tries); }).then(once); });
    }
    return once();
  }
  function announce(live) {
    var m = M.m, body = JSON.stringify({ v: 1, k: live ? "live" : "end", topic: M.topic, h: m.h, a: m.a, c: m.c || "", t: Date.now() });
    var title = (live ? "En directe: " : "Final: ") + m.h + " - " + m.a, tries = 0;
    (function go() { post(VSP.CHANNEL, title, body).catch(function () { if (++tries < 5) setTimeout(go, 3000 * tries); else if (live) unannounced = { title: title, body: body }; }); })();
  }

  /** Lists the match (directes + lock) with the editor or an approved-member session; resolves the kind, or null. */
  function list(m, topic, pub, lock, by) {
    // 🎙️ vsp-v104 with the name; without it if the database rules do not know it yet
    function put(kind, data) {
      var path = "directes/" + topic;
      if (!by) return fsSet(kind, path, data);
      return fsSet(kind, path, Object.assign({ qui: by }, data)).catch(function (e) { if (e && e.status === 403) return fsSet(kind, path, data); throw e; });
    }
    var base = { pub: pub, h: m.h.slice(0, 60), a: m.a.slice(0, 60), c: (m.c || "").slice(0, 80), t: Date.now() };
    function claim(kind) {
      return uidOf(kind).then(function (uid) {
        return fsGet(kind, "retransmissions/" + lock).then(function (old) {
          if (old && old.fi) throw { ended: true };
          if (old && old.owner !== uid && Date.now() - Number(old.viu || 0) < STALE_MS) throw { taken: true };
          var now = Date.now();
          return fsSet(kind, "retransmissions/" + lock, { owner: uid, topic: topic, h: base.h, a: base.a, t: now, viu: now });
        }).then(function () { return { kind: kind, uid: uid }; }, function (e) {
          return fsDel(kind, "directes/" + topic).then(function () { throw (e && (e.ended || e.taken)) ? e : (e && e.status === 403 ? { taken: true } : e); });
        });
      });
    }
    return editor().then(function (ed) {
      if (ed) return put("ed", Object.assign({ owner: ed.uid }, base)).then(function () { return claim("ed"); });
      var teams = [];
      if (m.team != null) teams.push(Number(m.team));
      approvedTeams().forEach(function (t) { if (teams.indexOf(t) < 0) teams.push(t); });
      var i = 0;
      function next() {
        if (i >= teams.length) return null;
        var t = teams[i++];
        return VSP.token().then(function () {
          return put("anon", Object.assign({ owner: VSP.uid(), equip: t }, base));
        }).then(function () { return claim("anon"); }, function (e) { if (e && (e.ended || e.taken)) throw e; return next(); });
      }
      return next();
    });
  }

  // 📶 vsp-v102 (app 01.75.01 LiveQuota): the relay takes 250 messages a day per internet connection; before starting,
  // ask how many are left (costs none) and warn when the match may not fit. Pure parts first.
  SC.setCost = function (pts) { return Math.ceil(pts * 1.8) + 2; };
  SC.quota = function (left, r) {   // r = [setsToWin, points, tie-break points, …, all sets]
    var max = r[0] * 2 - 1, need = 5;
    for (var i = 1; i <= max; i++) need += SC.setCost(max > 1 && i === max ? r[2] : r[1]);
    return { level: left <= 5 ? "none" : left < need ? "short" : "ok", left: left, need: need, sets: Math.floor(Math.max(0, left - 5) / SC.setCost(r[1])) };
  };
  function quotaLeft() {
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    return fetch(VSP.NTFY + "/v1/account", { cache: "no-store", signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { clearTimeout(tm); var n = j && j.stats && j.stats.messages_remaining; return typeof n === "number" ? n : null; }, function () { clearTimeout(tm); return null; });
  }
  /** Checks and starts; with little left it asks first (unknown = starts, as before). */
  function checkAndStart(m) {
    var msg = $("sc-msg"); $("sc-go").disabled = true; msg.textContent = T("lq.checking");
    quotaLeft().then(function (left) {
      var q = left === null ? null : SC.quota(left, m.r.split(",").map(Number));
      if (!q || q.level === "ok") { start(m); return; }
      $("sc-go").disabled = false;
      msg.innerHTML = '<b class="err">' + esc(q.level === "none" ? T("lq.none") : T("lq.short", q.left, q.need, q.sets)) + "</b><br>" + esc(T("lq.tip")) + "<br>" + esc(T("lq.reserve")) +
        '<br><button type="button" class="btn primary small" id="lq-again">' + esc(T("lq.again")) + '</button> <button type="button" class="btn ghost small" id="lq-any">' + esc(T("lq.anyway")) + "</button>";
      $("lq-again").onclick = function () { checkAndStart(m); };
      $("lq-any").onclick = function () { start(m); };
    });
  }

  function start(m) {
    var topic = SC.newTopic();
    var day = new Date(m.st); day = day.getFullYear() + "-" + VSP.pad(day.getMonth() + 1) + "-" + VSP.pad(day.getDate());
    var msg = $("sc-msg"); msg.textContent = T("sc.starting");
    $("sc-go").disabled = true;
    var lock;
    return SC.lockKey(m.isq, m.h, m.a, day).then(function (k) {
      lock = k;
      return fsGet("anon", "retransmissions/" + lock).catch(function () { return null; });
    }).then(function (old) {
      if (old && old.fi) throw { ended: true };
      if (old && Date.now() - Number(old.viu || 0) < STALE_MS && old.owner !== VSP.uid() && !(edCache && old.owner === edCache.uid)) throw { taken: true };
      return SC.newKeys();
    }).then(function (keys) {
      key = keys.key;
      return list(m, topic, keys.pub, lock, VSP.store("sc_by") === "0" ? null : VSP.scorerName(VSP.member.name())).catch(function (e) { if (e && (e.ended || e.taken)) throw e; return null; })
        .then(function (who) {
          left = null; leftAt = 0;
          M = { m: m, topic: topic, jwk: keys.jwk, kind: who && who.kind, uid: who && who.uid, lock: who ? lock : null, listed: !!who, end: 0 };
          save();
          if (who) { announce(true); beat(); }
          VSP.toast(T(who ? "sc.listed" : "sc.private"), 6000);
          push();
          VSP.replace("#marcador");
          render($("page-body"));
        });
    }).catch(function (e) {
      $("sc-go").disabled = false;
      msg.textContent = e && e.ended ? T("sc.ended") : e && e.taken ? T("sc.taken") : T("sc.err_start");
    });
  }

  /** Every BEAT_MS: renews «viu»; if the lock is gone (the board stopped it), the broadcast ends here. */
  function beat() {
    clearTimeout(beatTimer);
    if (!M || !M.listed) return;
    beatTimer = setTimeout(function () {
      if (!M || !M.listed) return;
      fsGet(M.kind, "retransmissions/" + M.lock).then(function (l) {
        if (!M) return;
        if (!l || l.owner !== M.uid || l.topic !== M.topic) {
          // 🤝 passed on with the QR: it did not stop, it is on another phone
          return fsGet(M.kind, "directes/" + M.topic).catch(function () { return null; }).then(function (d) { if (!M) return; if (d && d.owner && d.owner !== M.uid) letGo(); else stopped(); });
        }
        return fsUpdate(M.kind, "retransmissions/" + M.lock, { viu: Date.now() }).then(beat);
      }, function (e) { if (e && (e.status === 403 || e.status === 404)) stopped(); else beat(); });
    }, document.hidden ? 15000 : BEAT_MS);
  }
  function stopped() {
    if (!M) return;
    var cur = M, k = key;
    announce(false);
    M = null; key = null; save(); clearTimeout(beatTimer);
    finalSend(cur, k, 2);
    alert(T("sc.stopped_by_board"));
    if (VSP.currentTab === null || /^#marcador/.test(location.hash)) render($("page-body"));
  }
  /** [finished]: the match is over → the lock keeps «fi»; otherwise it is freed. */
  function end(finished) {
    if (!M) return;
    var cur = M, k = key, s = SC.state(cur.m), endCode = s.done ? 1 : 2;
    clearTimeout(beatTimer);
    M = null; key = null; save();
    var pSend = finalSend(cur, k, endCode);
    if (cur.listed) {
      saveHealth(cur, true);
      announce(false);
      var lockPath = "retransmissions/" + cur.lock;
      fsGet(cur.kind, lockPath).then(function (l) {
        if (!l || l.owner !== cur.uid || l.topic !== cur.topic) return;
        return finished ? fsUpdate(cur.kind, lockPath, { fi: true, viu: Date.now() }).catch(function () { return fsDel(cur.kind, lockPath); }) : fsDel(cur.kind, lockPath);
      }).catch(function () {});
      if (finished && s.done) {
        var doc = SC.result(cur.m, s, Date.now());
        doc.autor = cur.uid;
        fsSet(cur.kind, "resultats/" + cur.topic, doc).catch(function () {});
      }
    }
    sleepAgain();
    VSP.toast(T(s.done ? "sc.saved_done" : "sc.saved_stopped"), 5000);
    render($("page-body"));
    return pSend;
  }

  // ---------------------------------------------------------------- 🤝 vsp-v106 another phone goes on with the match
  /** This phone lets the match go: nobody is told that it ended. */
  function letGo() {
    if (!M) return;
    var cur = M;
    clearTimeout(beatTimer); clearInterval(passing); passing = null;
    M = null; key = null; save(); sleepAgain();
    alert(T("ho.gone", cur.m.h + " – " + cur.m.a));
    if (/^#marcador/.test(location.hash)) render($("page-body"));
  }
  /** The QR for the other phone, in [box]. */
  function offerPass(box) {
    if (passing) { closePass(box); return; }
    box.hidden = false; box.innerHTML = '<p class="meta">' + esc(T("ho.preparing")) + "</p>";
    var cur = M, code = null, ready = Promise.resolve();
    if (cur.listed) {
      code = ""; var rnd = new Uint32Array(32); crypto.getRandomValues(rnd);
      for (var i = 0; i < 32; i++) code += ALPHABET[rnd[i] % ALPHABET.length];
      ready = SC.hash(code).then(function (h) { return fsUpdate(cur.kind, "directes/" + cur.topic, { relleu: h, relleuFins: Date.now() + 600000 }); });
    }
    passing = setInterval(function () {
      if (!cur.listed) return;
      fsGet(cur.kind, "directes/" + cur.topic).then(function (d) { if (M === cur && d && d.owner && d.owner !== cur.uid) letGo(); }, function () {});
    }, 4000);
    urgent = true;   // the last point must be out before the other phone asks for it
    ready.then(function () { return window.QRCode ? null : VSP.need("js/vendor/qrcode.min.js"); }).then(function () {
      if (M !== cur || !passing) return;
      box.innerHTML = "<p><b>🤝 " + esc(T("ho.menu")) + "</b></p>";
      new QRCode(box, { text: SC.passUrl(location.origin, { topic: cur.topic, key: cur.listed ? cur.jwk.d : null, code: code, isq: cur.m.isq }), width: 250, height: 250, correctLevel: QRCode.CorrectLevel.L });
      var c = document.createElement("div"); c.className = "meta"; c.textContent = T(cur.listed ? "ho.text" : "ho.text_private"); box.appendChild(c);
      if (!cur.listed) { var b = document.createElement("button"); b.className = "btn small"; b.textContent = T("ho.done"); b.onclick = letGo; box.appendChild(b); }
    }).catch(function () { clearInterval(passing); passing = null; box.innerHTML = '<p class="meta bad">' + esc(T("ho.failed")) + "</p>"; });
  }
  function closePass(box) {
    clearInterval(passing); passing = null; box.hidden = true; box.innerHTML = "";
    if (M && M.listed) fsUpdate(M.kind, "directes/" + M.topic, { relleu: "", relleuFins: 0 }).catch(function () {});
  }
  function latest(topic) {
    return fetch(VSP.NTFY + "/" + topic + "/json?poll=1&since=latest").then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      return t.split("\n").map(function (l) { try { var o = JSON.parse(l); return o.event === "message" ? JSON.parse(o.message) : null; } catch (e) { return null; } }).filter(Boolean).pop() || null;
    }, function () { return null; });
  }
  /** This phone goes on with the match of the QR. */
  function take(o) {
    var who, pub, snap, lock;
    return Promise.all([latest(o.topic), o.key ? VSP.reserve.read(o.topic) : null, o.key ? fsGet("anon", "directes/" + o.topic) : null]).then(function (r) {
      pub = r[2] && r[2].pub;
      if (o.key && !pub) throw { why: "expired" };
      return Promise.all([r[0], r[1]].filter(Boolean).map(function (d) {
        return o.key ? VSP.liveVerified(d, o.topic).then(function (ok) { return ok ? d : null; }, function () { return null; }) : d;
      }));
    }).then(function (l) {
      snap = l.filter(Boolean).sort(function (a, b) { return b.t - a.t; })[0];
      if (!snap) throw { why: "offline" };
      if (snap.end) throw { why: "expired" };
      if (!o.key) return null;
      return editor().then(function (ed) { return ed ? { kind: "ed", uid: ed.uid } : VSP.token().then(function () { return { kind: "anon", uid: VSP.uid() }; }); });
    }).then(function (w) {
      who = w; if (!who) return;
      return fsUpdate(who.kind, "directes/" + o.topic, { owner: who.uid, clau: o.code, relleu: "" }).catch(function (e) { throw { why: e && (e.status === 403 || e.status === 404) ? "expired" : "offline" }; });
    }).then(function () {
      var d = new Date(snap.st);
      return SC.lockKey(o.isq, snap.h, snap.a, d.getFullYear() + "-" + VSP.pad(d.getMonth() + 1) + "-" + VSP.pad(d.getDate()));
    }).then(function (k) {
      lock = k; var now = Date.now();
      if (who) return fsSet(who.kind, "retransmissions/" + lock, { owner: who.uid, topic: o.topic, h: snap.h, a: snap.a, t: now, viu: now }).catch(function () {});
    }).then(function () {
      var jwk = who ? SC.jwkOf(o.key, pub) : null;
      return (jwk ? SC.importKey(jwk) : Promise.resolve(null)).then(function (k) {
        key = k; left = null; leftAt = 0;
        M = { m: { id: snap.id, st: snap.st, h: snap.h, a: snap.a, c: snap.c || "", r: snap.r, f: snap.f, e: snap.e, x: snap.x || "", isq: o.isq, team: null },
          topic: o.topic, jwk: jwk, kind: who && who.kind, uid: who && who.uid, lock: who ? lock : null, listed: !!who, end: 0 };
        save(); beat(); push();
      });
    });
  }
  function takeScreen(el, o) {
    scoring(false);
    el.innerHTML = "<section><h2>🤝 " + esc(T("ho.take_title")) + "</h2><p>" + esc(T(M ? "ho.busy" : "ho.take_text")) + '</p><p id="ho-msg" class="meta" aria-live="polite"></p><div class="row">' +
      (M ? "" : '<button class="btn primary" id="ho-yes">' + esc(T("ho.take_yes")) + "</button>") + '<button class="btn ghost" id="ho-no">' + esc(T("common.cancel")) + "</button></div></section>";
    $("ho-no").onclick = function () { VSP.replace("#marcador"); };
    if ($("ho-yes")) $("ho-yes").onclick = function () {
      $("ho-yes").disabled = true; $("ho-msg").textContent = T("common.loading");
      take(o).then(function () { VSP.replace("#marcador"); }, function (e) { $("ho-yes").disabled = false; $("ho-msg").textContent = T(e && e.why === "expired" ? "ho.expired" : "ho.offline"); });
    };
  }

  // ---------------------------------------------------------------- screens
  // 👀👏 01.62.02 who follows and the claps, as on the app's scoreboard (same channels as live/index.html)
  var crowd = { topic: null, seen: {}, claps: 0, srcs: [] };
  function watchCrowd() {
    if (!M || crowd.topic === M.topic) return;
    crowd.srcs.forEach(function (x) { x.close(); });
    crowd = { topic: M.topic, seen: {}, claps: 0, srcs: [] };
    if (!window.EventSource) return;
    var opened = Date.now() / 1000;
    var pv = new EventSource(VSP.NTFY + "/" + M.topic + "-p/sse?since=9m");
    pv.onmessage = function (ev) { try { var o = JSONparse(ev.data), m = JSONparse(o.message); if (m.v === 1 && m.id) crowd.seen[m.id] = Math.max(crowd.seen[m.id] || 0, o.time); } catch (e) {} };
    var cl = new EventSource(VSP.NTFY + "/" + M.topic + "-a/sse?since=latest");
    cl.onmessage = function (ev) { try { var o = JSONparse(ev.data), m = JSONparse(o.message); if (m.v === 1 && m.n > 0 && m.n <= 50 && o.time >= opened - 10) { crowd.claps += m.n; status(); } } catch (e) {} };
    crowd.srcs = [pv, cl];
  }
  function JSONparse(t) { return JSON.parse(t); }
  function viewers() { var now = Date.now() / 1000, n = 0; for (var k in crowd.seen) if (now - crowd.seen[k] <= 540) n++; return n; }
  function status() {
    var el = $("sc-status"); if (!el || !M) return;
    var ago = lastSent ? Math.round((Date.now() - lastSent) / 1000) : null;
    // 🚦 vsp-v106 ✅ 🐢 🛟 ❌ at a glance whether the followers get it
    var st = SC.health({ err: sendErr, sent: lastSent, reserve: route.on(), saving: gapNow() > MIN_GAP });
    el.className = "meta sc-st " + st + (sendErr ? " bad" : "");
    var v = viewers();
    el.textContent = (M.listed ? "🔴 " + T("sc.live_listed") : "🔗 " + T("sc.live_private")) + " · " +
      (st === "bad" ? "❌ " + T("sc.st_bad") + " · " + sendErr : st === "start" ? T("sc.sending") : T("sc.st_" + st) + " · " + T("sc.sent_ago", ago)) +
      (v ? " · 👀 " + v : "") + (crowd.claps ? " · 👏 " + crowd.claps : "");
  }
  setInterval(status, 5000);
  // 📱 01.62.02 the screen on: the Wake Lock API, or (older iPhones) a tiny silent video playing in a loop
  var noSleep = null;
  function keepAwake() {
    if (!M || document.hidden) return;
    if (navigator.wakeLock) { navigator.wakeLock.request("screen").then(function (w) { wake = w; }).catch(fallback); return; }
    fallback();
    function fallback() {
      if (!noSleep) {
        noSleep = document.createElement("video");
        noSleep.setAttribute("playsinline", ""); noSleep.setAttribute("muted", ""); noSleep.muted = true; noSleep.loop = true;
        noSleep.src = "icons/nosleep.mp4"; noSleep.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
        document.body.appendChild(noSleep);
      }
      var p = noSleep.play(); if (p && p.catch) p.catch(function () {});
    }
  }
  function sleepAgain() { if (noSleep) { noSleep.pause(); } if (wake) { wake.release().catch(function () {}); wake = null; } }
  // ⚠️ the iPhone stops the page when the screen goes off or another app opens: say so when coming back
  var hiddenAt = 0;
  document.addEventListener("visibilitychange", function () {
    if (!M) return;
    if (document.hidden) { hiddenAt = Date.now(); return; }
    keepAwake(); push(); beat();
    if (hiddenAt && Date.now() - hiddenAt > 20000) VSP.toast(T("sc.was_hidden"), 7000);
    hiddenAt = 0;
  });
  window.addEventListener("beforeunload", function (e) { if (M) { e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("online", function () { if (M) push(); });

  function todayMatches() {
    var today = VSP.today(), favs = VSP.favs();
    return (VSP.matches || []).filter(function (x) { return x.date === today && !x.played; })
      .sort(function (a, b) { return (favs.indexOf(b.team) >= 0) - (favs.indexOf(a.team) >= 0) || String(a.time || "").localeCompare(String(b.time || "")); });
  }

  // 🔄 vsp-v104 pulling the list down (or ↻): the live matches now, and today's matches at most every 15 minutes (few reads)
  var agendaAt = Date.now(), refreshing = null, drawToday = null;
  function refreshList() {
    if (refreshing) return refreshing;
    var b = $("sc-refresh"); if (b) b.disabled = true;
    var agenda = Date.now() - agendaAt < 15 * 60000 || !VSP.data ? Promise.resolve() : VSP.fs.list("agenda").then(function (l) {
      agendaAt = Date.now(); VSP.data.agenda = l; VSP.setupMatches(l, VSP.data.amistosos, VSP.data.convocatories);
    }, function () {});
    refreshing = Promise.all([VSP.refreshLive(), agenda]).then(function () {}, function () {}).then(function () {
      refreshing = null;
      if ($("sc-refresh")) $("sc-refresh").disabled = false;
      if (!M && drawToday && $("sc-today")) drawToday();
      VSP.toast(T("sc.refreshed"), 1500);
    });
    return refreshing;
  }
  // A web app opened from the iPhone's home screen has no pull to refresh of its own (Safari and Android do)
  var pullY = null;
  function listOpen() { return !M && /^#marcador/.test(location.hash) && navigator.standalone === true; }
  document.addEventListener("touchstart", function (ev) { pullY = listOpen() && window.scrollY <= 0 && ev.touches.length === 1 ? ev.touches[0].clientY : null; }, { passive: true });
  document.addEventListener("touchend", function (ev) {
    var y = pullY; pullY = null;
    if (y !== null && listOpen() && window.scrollY <= 0 && ev.changedTouches[0] && ev.changedTouches[0].clientY - y > 90) refreshList();
  }, { passive: true });

  function setup(el, pre) {
    var ms = todayMatches(), chosen = pre ? VSP.matchById[pre] : null;
    el.innerHTML =
      '<section><p>' + esc(T("sc.intro")) + '</p><div id="sc-who" class="meta"></div></section>' +
      '<section><h2><span class="live-dot" aria-hidden="true"></span> ' + esc(T("idx.live_now")) + ' <button type="button" class="btn ghost small" id="sc-refresh" style="float:right">' + esc(T("common.update")) + "</button></h2>" +
      '<div id="sc-live">' + (VSP.liveHtml || '<div class="empty">' + esc(T(VSP.liveHtml === undefined ? "common.loading" : "home.no_live")) + "</div>") + "</div></section>" +
      '<section id="sc-today-sec"' + (ms.length ? "" : " hidden") + '><h2>' + esc(T("sc.today")) + '</h2><div id="sc-today"></div></section>' +
      '<section id="sc-vol" hidden></section>' +   // 🙋 vsp-v117 (app 02.00.06 MA1) who keeps the score of the coming matches, ★ first
      '<section class="form"><h2>' + esc(T("sc.match")) + '</h2>' +
      // 🏐 vsp-v116 WM1 (app 02.00.04 MS1): our team and its rivals in one tap (★ first); the format by category
      '<p class="meta">' + esc(T("sc.pick_team")) + '</p><div class="chips" id="sc-teams"></div><div class="chips" id="sc-rivals" hidden></div>' +
      '<label for="sc-h">' + esc(T("sc.home")) + '</label><input id="sc-h" maxlength="60" autocomplete="off">' +
      '<label for="sc-a">' + esc(T("sc.away")) + '</label><input id="sc-a" maxlength="60" autocomplete="off">' +
      '<label for="sc-c">' + esc(T("sc.comp")) + '</label><input id="sc-c" maxlength="80" autocomplete="off">' +
      '<label for="sc-r">' + esc(T("sc.format")) + '</label><select id="sc-r">' + PRESETS.map(function (p) { return '<option value="' + p.k + '">' + esc(T("sc.f_" + p.k)) + "</option>"; }).join("") + "</select>" +
      '<fieldset><legend>' + esc(T("sc.first")) + '</legend><label class="check"><input type="radio" name="sc-f" value="H" checked> <span>' + esc(T("sc.first_h")) + '</span></label>' +
      '<label class="check"><input type="radio" name="sc-f" value="A"> <span>' + esc(T("sc.first_a")) + "</span></label></fieldset>" +
      (VSP.scorerName(VSP.member.name()) ? '<label class="check"><input type="checkbox" id="sc-by"' + (VSP.store("sc_by") === "0" ? "" : " checked") + '> <span>' + esc(T("sc.by", VSP.scorerName(VSP.member.name()))) + "</span></label>" : "") +
      '<p class="meta">' + esc(T("sc.keep_open")) + '</p>' +
      '<button class="btn primary" id="sc-go">📡 ' + esc(T("sc.go")) + '</button><p id="sc-msg" class="meta" aria-live="polite"></p></section>';
    var sel = { isq: null, team: null };
    function pick(x) {
      sel = { isq: x.id, team: x.team };
      $("sc-h").value = VSP.niceTeam(x.home); $("sc-a").value = VSP.niceTeam(x.away); $("sc-c").value = x.comp || "";
      if ($("sc-r")) $("sc-r").value = SC.formatFor(x.team);
      VSP.each("#sc-today .btn", function (b) { b.classList.toggle("primary", b.getAttribute("data-id") === String(x.id)); });
      who();
    }
    function who() {
      whoLists(sel.team).then(function (w) {
        var t = !w ? "⚠️ " + T("sc.who_private") : w.kind === "ed" ? "✅ " + T("sc.who_editor")
          : w.ofTeam || sel.team == null ? "✅ " + T("sc.who_member", w.teams.map(VSP.teamName).join(", ")) : "⚠️ " + T("sc.who_other_team", VSP.teamName(sel.team));
        if ($("sc-who")) $("sc-who").textContent = t;
      });
    }
    drawToday = function () {
      ms = todayMatches(); $("sc-today-sec").hidden = !ms.length;
      $("sc-today").innerHTML = ms.map(function (x) {
        return '<button class="btn ghost small tgroup' + (sel.isq === x.id ? " primary" : "") + '" data-id="' + esc(x.id) + '">' + esc((x.time || "") + " · " + VSP.teamName(x.team)) + "<br><b>" +
          esc(VSP.niceTeam(x.home) + " – " + VSP.niceTeam(x.away)) + "</b></button>";
      }).join("");
      VSP.each("#sc-today .btn", function (b) { b.onclick = function () { var x = VSP.matchById[b.getAttribute("data-id")]; if (x) pick(x); }; });
    };
    var usTeam = null;
    function drawTeams() {
      var favs = VSP.favs(), ids = VSP.TEAM_ORDER.slice().sort(function (a, b) { return (favs.indexOf(b) >= 0) - (favs.indexOf(a) >= 0); });
      $("sc-teams").innerHTML = ids.map(function (id) {
        return '<button type="button" class="chip' + (usTeam === id ? " on" : "") + '" aria-pressed="' + (usTeam === id) + '" data-us="' + id + '">' + (favs.indexOf(id) >= 0 ? "★ " : "") + esc(VSP.teamName(id)) + "</button>";
      }).join("");
      var rv = usTeam == null ? [] : SC.rivalsOf(VSP.matches || [], usTeam, 8);
      $("sc-rivals").hidden = !rv.length;
      $("sc-rivals").innerHTML = rv.length ? '<span class="meta">' + esc(T("sc.rival")) + "</span> " + rv.map(function (n) {
        return '<button type="button" class="chip" data-rv="' + esc(n) + '">' + esc(VSP.niceTeam(n)) + "</button>";
      }).join("") : "";
      VSP.each("[data-us]", function (b) {
        b.onclick = function () {
          usTeam = Number(b.getAttribute("data-us"));
          sel = { isq: null, team: usTeam }; VSP.each("#sc-today .btn", function (x) { x.classList.remove("primary"); });
          $("sc-h").value = SC.clubSide(VSP.matches || [], usTeam) || VSP.teamName(usTeam); $("sc-a").value = "";
          $("sc-r").value = SC.formatFor(usTeam);
          drawTeams(); who();
        };
      }, el);
      VSP.each("[data-rv]", function (b) { b.onclick = function () { $("sc-a").value = VSP.niceTeam(b.getAttribute("data-rv")); }; }, el);
    }
    drawTeams();
    if ($("sc-by")) $("sc-by").onchange = function () { VSP.store("sc_by", this.checked ? "1" : "0"); };
    drawToday(); $("sc-refresh").onclick = refreshList;
    if (VSP.volunteersList) VSP.volunteersList($("sc-vol"));   // 🙋 vsp-v117
    ["sc-h", "sc-a"].forEach(function (id) { $(id).oninput = function () { if (sel.isq != null) { sel = { isq: null, team: usTeam }; VSP.each("#sc-today .btn", function (b) { b.classList.remove("primary"); }); who(); } }; });
    if (chosen) pick(chosen); else who();
    $("sc-go").onclick = function () {
      var h = $("sc-h").value.trim(), a = $("sc-a").value.trim();
      if (!h || !a) { $("sc-msg").textContent = T("sc.need_names"); return; }
      var p = PRESETS.filter(function (x) { return x.k === $("sc-r").value; })[0] || PRESETS[0];
      var f = (document.querySelector('input[name="sc-f"]:checked') || {}).value === "A" ? "A" : "H";
      var now = Date.now();
      checkAndStart({ id: now, st: now, h: h.slice(0, 60), a: a.slice(0, 60), c: $("sc-c").value.trim().slice(0, 80), r: p.r.join(","), f: f, e: "", isq: sel.isq, team: sel.team });
    };
  }

  // 📱 01.62.02 a phone on its side: only the scoreboard (no header nor tabs) while a match is on
  function scoring(on) { document.body.classList.toggle("sc-on", !!on); }
  window.addEventListener("hashchange", function () { if (!/^#marcador/.test(location.hash)) scoring(false); });
  var y2014Board = {};
  function board(el) {
    board.y2014 = y2014Board;
    scoring(true);
    var m = M.m, s = SC.state(m), R = s.R;
    // 🕗 20-14, the club's year (app 01.68.04, E-4): once per set
    var k2014 = m.id + ":" + s.n + ":" + s.h + "-" + s.a;
    if (!s.done && ((s.h === 20 && s.a === 14) || (s.h === 14 && s.a === 20)) && !board.y2014[k2014]) { board.y2014[k2014] = 1; VSP.toast(T("sc.y2014"), 4000); }
    function side(k) {
      var H = k === "H", serving = !s.done && s.server === k;
      var tag = s.matchPoint(k) ? T("sc.match_point") : s.setPoint(k) ? T("sc.set_point") : "";
      return '<button class="sc-team' + (serving ? " serving" : "") + '" data-p="' + (H ? "h" : "a") + '"' + (s.done ? " disabled" : "") + ">" +
        '<span class="sc-name">' + VSP.crest(H ? m.h : m.a) + esc(H ? m.h : m.a) + "</span>" +
        '<span class="sc-sets">' + esc(T("sc.sets")) + " " + (H ? s.sh : s.sa) + "</span>" +
        '<span class="sc-pts">' + (H ? s.h : s.a) + "</span>" +
        '<span class="sc-srv">' + (serving ? "🏐 " + esc(T("sc.serving")) : "&nbsp;") + "</span>" +
        '<span class="sc-tag">' + (tag ? esc(tag) : "&nbsp;") + "</span>" +
        '<span class="sc-plus">+1</span></button>';
    }
    function ctl(k) {
      var H = k === "H";
      return '<div class="sc-ctl"><button class="btn ghost small" data-ev="' + (H ? "T" : "t") + '"' + (s.done ? " disabled" : "") + ">⏱ " + esc(T("sc.timeout")) + " " + (H ? s.toH : s.toA) + "/" + R.to + "</button>" +
        '<button class="btn ghost small" data-ev="' + (H ? "C" : "c") + '"' + (s.done ? " disabled" : "") + ">🔁 " + esc(T("sc.sub")) + " " + (H ? s.suH : s.suA) + "/" + R.subs + "</button></div>";
    }
    el.innerHTML =
      '<section class="sc-board"><div id="sc-status" class="meta"></div>' +
      (m.c ? '<div class="meta">' + esc(m.c) + "</div>" : "") +
      '<div class="sc-head">' + (s.done ? "🏆 " + esc(T("sc.winner", s.sh > s.sa ? m.h : m.a, s.sh + "-" + s.sa)) : esc(T("sc.set_n", s.n))) + "</div>" +
      '<div class="sc-teams">' + side("H") + side("A") + "</div>" +
      '<div class="sc-ctls">' + ctl("H") + ctl("A") + "</div>" +
      '<div class="chips">' + s.sets.map(function (x, i) { return '<span class="chip">S' + (i + 1) + " " + x[0] + "-" + x[1] + "</span>"; }).join("") + "</div>" +
      '<div class="row"><button class="btn ghost small" id="sc-undo"' + (m.e ? "" : " disabled") + ">↶ " + esc(T("sc.undo")) + "</button>" +
      '<button class="btn ghost small' + (SC.starred(m) ? " primary" : "") + '" id="sc-star"' + (m.e ? "" : " disabled") + ' aria-pressed="' + SC.starred(m) + '">⭐ ' + esc(T("sc.star")) + "</button>" +
      '<button class="btn ghost small" id="sc-serve"' + (s.done ? " disabled" : "") + ">🏐 " + esc(T("sc.change_server")) + "</button>" +
      '<button class="btn ghost small" id="sc-share">🔗 ' + esc(T("sc.share")) + "</button>" +
      '<button class="btn ghost small" id="sc-qr">🔳 QR</button>' +
      '<a class="btn ghost small" href="#inici" data-href="#inici">📋 ' + esc(T("sc.other_live")) + "</a></div>" +
      '<div id="sc-qrbox" hidden style="text-align:center;margin-top:10px"></div><div id="sc-passbox" class="sc-pass" hidden></div></section>' +
      '<section><div class="row">' +
      (s.done ? '<button class="btn primary" id="sc-finish">🏁 ' + esc(T("sc.finish_done")) + "</button>"
        : '<button class="btn ghost" id="sc-finish">🏁 ' + esc(T("sc.finish")) + "</button>") +
      (s.done ? "" : '<button class="btn ghost" id="sc-pass">🤝 ' + esc(T("ho.menu")) + "</button>") +
      '<button class="btn danger" id="sc-stop">⏹ ' + esc(T("sc.stop")) + "</button></div>" +
      '<p class="meta">' + esc(T("sc.keep_open")) + "</p></section>";
    status();
    function changed(minor) {
      if (passing) closePass($("sc-passbox"));
      var n = SC.state(M.m);
      if (n.done || n.sets.length !== s.sets.length || (!minor && (n.setPoint("H") || n.setPoint("A")))) urgent = true;
      save(); board(el);
      // 🐢 a time-out, a substitution or a star goes with the next point, if it comes within 12 s
      if (minor && !urgent) { clearTimeout(minorTimer); minorTimer = setTimeout(function () { push(); }, 12000); } else push();
    }
    if ($("sc-pass")) $("sc-pass").onclick = function () { offerPass($("sc-passbox")); };
    $("sc-star").onclick = function () { SC.star(M.m, Date.now()); if (SC.starred(M.m)) VSP.toast(T("sc.star_on"), 2500); changed(true); };
    VSP.each(".sc-team", function (b) { b.onclick = function () { if (SC.add(M.m, b.getAttribute("data-p"))) { if (navigator.vibrate) navigator.vibrate(30); changed(); } }; }, el);
    VSP.each(".sc-ctl .btn", function (b) { b.onclick = function () { if (SC.add(M.m, b.getAttribute("data-ev"))) changed(true); }; }, el);
    // ↶ undoing the point that closed a set (or the match) reopens it: ask first
    $("sc-undo").onclick = function () {
      var before = SC.state(M.m), copy = { r: M.m.r, f: M.m.f, e: M.m.e.slice(0, -1) };
      if (SC.state(copy).sets.length < before.sets.length && !confirm(T("sc.undo_set_q"))) return;
      SC.undo(M.m); changed();
    };
    $("sc-qr").onclick = function () {
      var box = $("sc-qrbox"), url = location.origin + "/live/#" + M.topic;
      if (!box.hidden) { box.hidden = true; return; }
      box.hidden = false; box.innerHTML = "";
      function draw() { try { new QRCode(box, { text: url, width: 220, height: 220 }); var c = document.createElement("div"); c.className = "meta"; c.textContent = T("sc.qr_text"); box.appendChild(c); } catch (e) {} }
      if (window.QRCode) draw();
      else { var sc = document.createElement("script"); sc.src = "js/vendor/qrcode.min.js"; sc.onload = draw; document.head.appendChild(sc); }
    };
    $("sc-serve").onclick = function () { SC.add(M.m, s.server === "H" ? "v" : "V") && changed(true); };
    $("sc-share").onclick = function () {
      var url = location.origin + "/live/#" + M.topic, text = "🏐 " + T("sc.share_text", m.h + " - " + m.a) + "\n" + url;
      if (navigator.share) navigator.share({ title: m.h + " - " + m.a, text: text, url: url }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { VSP.toast(T("sc.copied")); }, function () {});
    };
    $("sc-finish").onclick = function () { if (s.done || confirm(T("sc.finish_q"))) end(true); };
    $("sc-stop").onclick = function () { if (confirm(T("sc.stop_q"))) end(false); };
  }

  /** The QR's content, left by live/index.html for this page only (it never stays in the address). */
  function takeOffer() { try { var o = sessionStorage.getItem("sc_offer"); sessionStorage.removeItem("sc_offer"); return o; } catch (e) { return null; } }
  function render(el, arg) {
    if (!el) return;
    if (!M) {
      var saved = load();
      if (saved) {
        M = saved;
        (M.jwk ? SC.importKey(M.jwk) : Promise.resolve(null)).then(function (k) { key = k; push(); }, function () { key = null; push(); });
        beat();
      }
    }
    var offer = arg === "relleu" ? SC.passOf(takeOffer()) : null;
    if (offer) { takeScreen(el, offer); return; }
    if (M) { keepAwake(); watchCrowd(); board(el); } else { scoring(false); setup(el, arg); }
  }

  VSP.pages.marcador = { tab: "club", render: function (arg, el, title) { title("📡 " + T("sc.title")); render(el, arg); } };
  /** The match page offers it for today's matches not played yet. */
  VSP.scorerFor = function (m) { return m && m.date === VSP.today() && !m.played; };
})();
