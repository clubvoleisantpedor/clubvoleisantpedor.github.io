/* 🗳️ Enquestes (enquestes/index.html): the club's polls (enquestes/{id}, anybody) and the polls of the
 * teams this browser is an approved member of (equips/{team}/enquestes/{id}, js/member.js «mem_approved»).
 * Each browser (its anonymous Firebase account) has one vote per poll: .../vots/{uid} = {o: [indices],
 * nom?, creat}, written with PATCH (create or change) until the poll closes ("tanca").
 * Polls are made in the app (Zona d'editors); here they are only answered. Same rules: docs/firestore.rules.
 * Loaded in <head> after core.js (no inline scripts: strict CSP). */
(function () {
  "use strict";
  var VSP = window.VSP;
  var saved = VSP.store("theme"); if (saved) document.documentElement.setAttribute("data-theme", saved);
  if (VSP.store("text_size") === "large") document.documentElement.setAttribute("data-text", "large");
  var esc = VSP.esc;

  var P = VSP.pollLogic = {
    MAX_NAME: 60,
    /** Open until [tanca] (ISO). */
    isOpen: function (poll, nowMs) { var t = Date.parse(poll.tanca || ""); return !isNaN(t) && nowMs < t; },
    /** Counts per option, total voters and names per option (only the valid indices). */
    tally: function (poll, votes) {
      var n = (poll.opcions || []).length, counts = [], names = [], voters = 0;
      for (var i = 0; i < n; i++) { counts.push(0); names.push([]); }
      votes.forEach(function (v) {
        var o = (Array.isArray(v.o) ? v.o : []).map(Number).filter(function (x, k, a) { return x >= 0 && x < n && a.indexOf(x) === k; });
        if (!o.length) return;
        voters++;
        o.forEach(function (x) { counts[x]++; if (v.nom) names[x].push(String(v.nom)); });
      });
      return { counts: counts, names: names, voters: voters };
    },
    /** 01.58.05: who may vote ("public": tots / families / jugadors; missing = everybody). */
    audience: function (poll) { var a = poll && poll["public"]; return a === "families" || a === "jugadors" ? a : "tots"; },
    roleOk: function (aud, rol) { return aud === "tots" || (aud === "families" && rol === "familia") || (aud === "jugadors" && rol === "jugador"); },
    /** Teams a club vote carries: approved ones whose role may vote (at most 4; the rules check each one). */
    voteTeams: function (poll, approved, roles) {
      var aud = P.audience(poll);
      return approved.slice().sort(function (a, b) { return a - b; })
        .filter(function (t, i, a) { return a.indexOf(t) === i && roles[t] && P.roleOk(aud, roles[t]); }).slice(0, 4);
    },
    /** May this browser vote (team 0 = club)? Same as the rules. */
    mayVote: function (poll, team, approved, roles) {
      if (!team) return P.audience(poll) === "tots" || P.voteTeams(poll, approved, roles).length > 0;
      return approved.indexOf(team) >= 0 && P.roleOk(P.audience(poll), roles[team] || null);
    },
    /** The vote document ({o, nom?, creat, equips?}) or an error key. [teams]: club polls only. */
    vote: function (poll, chosen, nom, nowIso, teams) {
      var n = (poll.opcions || []).length;
      var o = chosen.map(Number).filter(function (x, k, a) { return Number.isInteger(x) && x >= 0 && x < n && a.indexOf(x) === k; }).sort(function (a, b) { return a - b; });
      if (!o.length) return { err: "poll.err_choose" };
      if (!poll.multi && o.length > 1) return { err: "poll.err_one" };
      var d = { o: o, creat: nowIso };
      nom = String(nom || "").trim();
      if (nom.length > P.MAX_NAME) return { err: "poll.err_name" };
      if (nom) d.nom = nom;
      if (Array.isArray(teams)) d.equips = teams.slice(0, 4);
      return { data: d };
    },
    /** Open polls first (the one closing soonest first), then closed ones (newest first). */
    sort: function (list, nowMs) {
      return list.slice().sort(function (a, b) {
        var oa = P.isOpen(a.poll, nowMs), ob = P.isOpen(b.poll, nowMs);
        if (oa !== ob) return oa ? -1 : 1;
        if (oa) return Date.parse(a.poll.tanca) - Date.parse(b.poll.tanca);
        return String(b.poll.creat || "") < String(a.poll.creat || "") ? -1 : 1;
      });
    }
  };

  var items = [], uid = null, busy = {};

  /** This browser's approved teams and role per team (js/member.js: mem_approved, mem_roles; before 01.43 one mem_role). */
  function myTeams() { return teamsToTry(); }
  function myRoles() {
    var r = VSP.storeJson("mem_roles", undefined, null), old = VSP.store("mem_role"), out = {};
    if (r && typeof r === "object") Object.keys(r).forEach(function (k) { out[Number(k)] = r[k]; });
    else if (old) myTeams().forEach(function (t) { out[t] = old; });
    return out;
  }

  function teamsToTry() {
    function ints(k) { return (VSP.storeJson(k, undefined, []) || []).map(Number).filter(function (t) { return VSP.team(t); }); }
    var ap = ints("mem_approved");
    return ap.filter(function (t, i) { return ap.indexOf(t) === i; });
  }
  function loadVotes(base) {
    return VSP.fs.list(base + "/vots").catch(function () { return []; });
  }
  function load() {
    var box = VSP.$("polls");
    box.innerHTML = '<div class="empty">' + esc(VSP.t("common.loading")) + "</div>";
    return VSP.token().then(function () {
      uid = VSP.uid();
      var club = VSP.fs.list("enquestes").then(function (l) { return l.map(function (p) { return { base: "enquestes/" + p.id, poll: p, team: 0 }; }); });
      var teams = teamsToTry().map(function (t) {
        return VSP.fs.list("equips/" + t + "/enquestes").then(function (l) {
          return l.map(function (p) { return { base: "equips/" + t + "/enquestes/" + p.id, poll: p, team: t }; });
        }, function () { return []; });   // not (any more) a member of that team
      });
      return Promise.all([club].concat(teams));
    }).then(function (rs) {
      var all = [].concat.apply([], rs).filter(function (x) { return Array.isArray(x.poll.opcions) && x.poll.opcions.length >= 2; });
      return Promise.all(all.map(function (x) { return loadVotes(x.base).then(function (v) { x.votes = v; return x; }); }));
    }).then(function (all) {
      items = P.sort(all, Date.now());
      draw();
    }).catch(function (e) {
      box.innerHTML = '<div class="err">' + esc(VSP.errText(e)) + "</div>";
    });
  }

  function fmtWhen(iso) {
    var d = new Date(iso); if (isNaN(d)) return "";
    return VSP.fmtDate(VSP.isoDay(d)) + " " + VSP.fmtTime(d);
  }

  function pollHtml(x, idx) {
    var p = x.poll, now = Date.now(), open = P.isOpen(p, now);
    var mine = x.votes.filter(function (v) { return v.id === uid; })[0] || null;
    var myO = mine && Array.isArray(mine.o) ? mine.o.map(Number) : [];
    var t = P.tally(p, x.votes), max = Math.max.apply(null, t.counts.concat([1]));
    var who = x.team ? "🔒 " + VSP.teamName(x.team) : VSP.t("poll.club");
    var aud = P.audience(p), may = P.mayVote(p, x.team, myTeams(), myRoles());
    var h = '<section class="poll" data-i="' + idx + '"><div class="tags">' +
      '<span class="tag ' + (x.team ? "priv" : "poll-club") + '">' + esc(who) + "</span>" +
      (aud !== "tots" ? '<span class="tag">' + esc(VSP.t(aud === "families" ? "poll.aud_families" : "poll.aud_players")) + "</span>" : "") +
      (open ? "" : '<span class="tag urgent">' + esc(VSP.t("poll.closed")) + "</span>") + "</div>" +
      "<h2>🗳️ " + esc(p.titol || "") + "</h2>" +
      '<div class="meta">' + esc(open ? VSP.t("poll.closes", fmtWhen(p.tanca)) : VSP.t("poll.closed_on", fmtWhen(p.tanca))) +
      (p.autorNom ? " · " + esc(p.autorNom) : "") + "</div>";
    if (open && !may) h += '<p class="muted">' + esc(VSP.t(aud === "families" ? "poll.only_families" : aud === "jugadors" ? "poll.only_players" : "poll.err_403")) + "</p>";
    if (open && may) {
      h += '<form class="form poll-form" novalidate data-i="' + idx + '"><fieldset><legend>' + esc(VSP.t(p.multi ? "poll.choose_many" : "poll.choose_one")) + "</legend>" +
        p.opcions.map(function (o, i) {
          return '<label class="check"><input type="' + (p.multi ? "checkbox" : "radio") + '" name="o' + idx + '" value="' + i + '"' + (myO.indexOf(i) >= 0 ? " checked" : "") + "> <span>" + esc(o) + "</span></label>";
        }).join("") + "</fieldset>" +
        (p.noms ? '<label for="pn' + idx + '">' + esc(VSP.t("poll.name")) + '</label><input id="pn' + idx + '" maxlength="60" autocomplete="name" placeholder="' + esc(VSP.t("poll.name_hint")) + '" value="' + esc((mine && mine.nom) || "") + '">' +
          '<p class="muted">' + esc(VSP.t("poll.name_note")) + "</p>" : "") +
        '<div class="err" id="pe' + idx + '" role="alert"></div>' +
        '<div class="row"><button class="btn primary" type="submit">' + esc(VSP.t(mine ? "poll.change" : "poll.vote")) + "</button></div></form>";
    }
    h += '<h3 class="sub">' + esc(VSP.tn("poll.votes", t.voters)) + "</h3>" +
      p.opcions.map(function (o, i) {
        var c = t.counts[i], pct = t.voters ? Math.round(c * 100 / t.voters) : 0, me = myO.indexOf(i) >= 0;
        return '<div class="poll-opt' + (me ? " mine" : "") + '"><div class="row between"><span>' + esc(o) + (me ? ' <b class="ok">✓ ' + esc(VSP.t("poll.your_vote")) + "</b>" : "") + "</span>" +
          "<b>" + c + " · " + pct + "%</b></div>" +
          '<div class="poll-bar"><span data-w="' + Math.round(c * 100 / max) + '"></span></div>' +
          (p.noms && t.names[i].length ? '<div class="meta">' + esc(t.names[i].join(" · ")) + "</div>" : "") + "</div>";
      }).join("") +
      (mine && open ? '<p class="muted">' + esc(VSP.t("poll.can_change")) + "</p>" : "") + "</section>";
    return h;
  }

  function draw() {
    var box = VSP.$("polls");
    if (!items.length) {
      box.innerHTML = '<section><p class="empty">' + esc(VSP.t("poll.none")) + "</p>" +
        (teamsToTry().length ? "" : '<p class="muted">' + esc(VSP.t("poll.team_note")) + "</p>") + "</section>";
      return;
    }
    box.innerHTML = items.map(pollHtml).join("") +
      (teamsToTry().length ? "" : '<p class="muted">' + esc(VSP.t("poll.team_note")) + "</p>");
    // bar widths through the CSSOM (style attributes are blocked by the CSP)
    VSP.each(".poll-bar span", function (s) { s.style.width = (Number(s.getAttribute("data-w")) || 0) + "%"; }, box);
  }

  function submit(form) {
    var i = Number(form.getAttribute("data-i")), x = items[i]; if (!x || busy[i]) return;
    var err = VSP.$("pe" + i);
    if (!P.isOpen(x.poll, Date.now())) { err.textContent = VSP.t("poll.err_closed"); return; }
    var chosen = [];
    VSP.each("input[name=o" + i + "]", function (c) { if (c.checked) chosen.push(Number(c.value)); }, form);
    var nomEl = VSP.$("pn" + i);
    var r = P.vote(x.poll, chosen, x.poll.noms && nomEl ? nomEl.value : "", new Date().toISOString(),
      x.team ? null : P.voteTeams(x.poll, myTeams(), myRoles()));
    if (r.err) { err.textContent = VSP.t(r.err); return; }
    err.textContent = ""; busy[i] = true;
    var btn = form.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = VSP.t("try.sending");
    VSP.token().then(function () {
      uid = VSP.uid();
      return VSP.fs.set(x.base + "/vots/" + uid, r.data);
    }).then(function () {
      r.data.id = uid;
      x.votes = x.votes.filter(function (v) { return v.id !== uid; }).concat([r.data]);
      busy[i] = false;
      VSP.toast(VSP.t("poll.thanks"));
      draw();
    }, function (e) {
      busy[i] = false; btn.disabled = false; btn.textContent = VSP.t("poll.vote");
      err.textContent = e && e.status === 403 ? VSP.t("poll.err_403") : VSP.errText(e);
    });
  }

  function start() {
    var box = VSP.$("polls"); if (!box) return;
    box.addEventListener("submit", function (ev) {
      var f = ev.target.closest && ev.target.closest("form.poll-form"); if (!f) return;
      ev.preventDefault(); submit(f);
    });
    VSP.$("polls-reload").addEventListener("click", load);
    load();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
