/*
 * 🛟 vsp-v103 The reserve route of a live match (app: live/LiveReserve.kt, keep both in step). When the scorer's phone
 * cannot reach the relay (ntfy: daily limit used up, or a network that blocks it) it leaves the same signed message in
 * Firestore marcadors/{topic}. The first follower that notices the silence reads it every few seconds and posts it to
 * the relay again, so the others get it as always without reading anything. The message is signed: anybody may pass it on.
 */
(function () {
  "use strict";
  var VSP = window.VSP;
  var FAST = 8000, SLOW = 20000, SLOW_AFTER = 120000, GIVE_UP = 720000, MAX = 300000, DISCOVER = 300000, FRESH = 3 * 3600000, MAX_READS = 1500;

  /** When to look at the reserve document of one match. Pure: tested (ReservePace in the app). */
  VSP.reservePace = function (quiet, start) {
    var lastNew = start, lastCheck = 0, lastDoc = 0, misses = 0, heard = false;
    var p = {
      taking: false,
      onRelay: function (now, sentAt) { lastNew = heard ? now : Math.min(now, sentAt === undefined ? now : sentAt); heard = true; misses = 0; p.taking = false; },
      onCheck: function (now, newer) {
        lastCheck = now;
        if (newer) { p.taking = true; lastNew = lastDoc = now; misses = 0; }
        else if (p.taking && now - lastDoc > GIVE_UP) { p.taking = false; misses = 2; }
        else if (!p.taking) misses++;
      },
      due: function (now) {
        var at = p.taking ? lastCheck + (lastCheck - lastDoc > SLOW_AFTER ? SLOW : FAST)
          : misses === 0 ? lastNew + quiet : lastCheck + Math.min(quiet * Math.pow(2, Math.min(misses, 5)), MAX);
        return now >= at;
      }
    };
    return p;
  };
  /** When the scorer tries the relay again (SendRoute in the app). Pure: tested. */
  VSP.sendRoute = function () {
    var from = 0;
    return { due: function (now) { return now >= from; }, on: function () { return from > 0; }, ok: function () { from = 0; },
      failed: function (now, limited) { from = now + (limited ? 600000 : 120000); } };
  };

  var reads = 0, found = {}, foundAt = 0, told = {};
  function snapOf(doc, topic) {
    var d; try { d = JSON.parse(doc && doc.s); } catch (e) { return Promise.resolve(null); }
    return VSP.liveVerified(d, topic).then(function (ok) { return ok ? d : null; }, function () { return null; });
  }
  /** POST to the relay that does not wait for ever; resolves true / false. */
  function post(path, title, body) {
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    return fetch(VSP.NTFY + "/" + path + "?title=" + encodeURIComponent(title) + "&tags=volleyball", { method: "POST", body: body, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(tm); return r.ok; }, function () { clearTimeout(tm); return false; });
  }
  VSP.reserve = {
    quiet: function () { return 50000 + Math.floor(Math.random() * 15000); },
    /** One read: the signed score kept there, or null. */
    read: function (topic) {
      if (!VSP.fs || ++reads > MAX_READS) return Promise.resolve(null);
      return VSP.fs.get("marcadors/" + topic).then(function (doc) { return doc ? snapOf(doc, topic) : null; }, function () { return null; });
    },
    /** Matches on the reserve route {topic: score}: asked at most every 5 minutes, usually one read. */
    discover: function (asked) {   // asked: somebody pulled the list down (at most every 30 s)
      var now = Date.now();
      if (!VSP.fs || now - foundAt < (asked ? 30000 : DISCOVER)) return Promise.resolve(found);
      foundAt = now;
      return VSP.fs.query({ from: [{ collectionId: "marcadors" }], limit: 10,
        where: { fieldFilter: { field: { fieldPath: "t" }, op: "GREATER_THAN", value: { integerValue: String(now - FRESH) } } } }).then(function (l) {
        var out = {};
        return Promise.all(l.filter(function (d) { return /^vsp-[a-z0-9]{12}$/.test(d.id || ""); }).map(function (d) {
          return snapOf(d, d.id).then(function (s) { if (s) out[d.id] = s; });
        })).then(function () { found = out; return found; });
      }, function () { return found; });
    },
    repost: function (topic, d) { return post(topic, d.h + " - " + d.a, JSON.stringify(d)); },
    /**
     * vsp-v104 Whoever looks at a list of live matches also passes their scores on, not only who has the match open: older
     * apps see them only through the relay. relay = the newest score there (or null), found = the one discovered.
     * At most one read, and only when the relay has nothing of the last 45 s. Resolves the newest.
     */
    passOn: function (topic, relay, found) {
      var now = Date.now(), rt = relay ? relay.t : 0;
      if (relay && now - rt <= 45000 && rt <= now + 60000) return Promise.resolve(relay);
      return VSP.reserve.read(topic).then(function (d) {
        var best = [relay, found, d].filter(Boolean).sort(function (a, b) { return b.t - a.t; })[0] || null;
        if (best && best.t > rt) VSP.reserve.repost(topic, best);
        return best;
      });
    },
    /** Tells the club channel about a match whose scorer could not (once per visit). */
    announce: function (topic, d) {
      if (told[topic]) return; told[topic] = 1;
      post(VSP.CHANNEL, "En directe: " + d.h + " - " + d.a, JSON.stringify({ v: 1, k: "live", topic: topic, h: d.h, a: d.a, c: d.c || "", t: Date.now() }));
    }
  };
})();
