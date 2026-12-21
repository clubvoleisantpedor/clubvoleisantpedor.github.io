/* 🤝 J7–J10 (app 01.80.00, PlayTogether.kt / ClubGoal.kt) playing together:
 *   - the goal of the whole club: the points of everybody in this week's game add up (club_setmana/{uid}, no names);
 *   - «Repta algú»: a link #joc=<game>&vs=<points>[&s=<seed>] with the score to beat (and the same game, web to web);
 *   - the word of the day (#paraula) and the club quiz (#quizclub, from the calendars cal/<team>.ics of the web).
 */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  var VSP = window.VSP, P = VSPG.progress, esc = VSP.esc, t = VSPG.t;
  var T = VSPG.together = {};

  // ---------------------------------------------------------------- 🤝 J7 the goal of the whole club
  var G = T.goal = { COLLECTION: "club_setmana", MAX_SUM: 20000, CROMO: "club_unit", TIMES: 25 };
  G.target = function (iso) { return P.challenge.target(iso || P.today()) * G.TIMES; };
  function gstate() { var o = P._get("club_goal", {}) || {}; return { week: Number(o.week) || 0, sum: Math.max(0, Math.floor(Number(o.sum) || 0)), pending: o.pending === true }; }
  G.mine = function (iso) { var s = gstate(); return s.week === P.challenge.week(iso || P.today()) ? s.sum : 0; };
  /** After a game of this week's game: its points add up and go up. */
  G.record = function (g, score, iso) {
    iso = iso || P.today();
    if (g !== P.challenge.game(iso) || score <= 0) return;
    P._set("club_goal", { week: P.challenge.week(iso), sum: Math.min(G.MAX_SUM, G.mine(iso) + P.cap(g, score)), pending: true });
    G.upload().catch(function () {});
  };
  G.upload = function () {
    var s = gstate(), iso = P.today();
    if (!s.pending || s.week !== P.challenge.week(iso) || s.sum <= 0 || !P.rankingOn()) return Promise.resolve(false);
    return VSP.token().then(function () {
      var uid = VSP.uid();
      if (!uid) throw new Error("sense sessió");
      var d = { joc: P.challenge.game(iso), setmana: s.week, suma: s.sum, updated: P.now().toISOString() };
      var team = P.team && P.team();
      if (team != null && VSP.team(team)) d.equip = team;
      return VSP.fs.set(G.COLLECTION + "/" + uid, d).then(function () {
        var n = gstate(); n.pending = false; P._set("club_goal", n); return true;
      }, function (e) { if (e && e.status === 403) return false; throw e; });   // 403: hidden, or the rules are not published yet
    });
  };
  /** Everybody's sum of [week] and per team. Pure. */
  G.total = function (docs, week) {
    var sum = 0, players = 0, teams = {};
    (docs || []).forEach(function (d) {
      if (Number(d.setmana) !== week) return;
      var v = Math.max(0, Math.min(G.MAX_SUM, Math.floor(Number(d.suma) || 0)));
      if (v <= 0) return;
      sum += v; players++;
      if (typeof d.equip === "number") teams[d.equip] = (teams[d.equip] || 0) + v;
    });
    var list = Object.keys(teams).map(function (k) { return [Number(k), teams[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    return { sum: sum, players: players, teams: list };
  };
  G.load = function () {
    return G.upload().catch(function () {}).then(function () { return VSP.token(); }).then(function () {
      return P.listAll(G.COLLECTION, 3000).then(function (docs) { return G.total(docs, P.challenge.week(P.today())); });
    });
  };
  /** The goal reached and this phone played: the special sticker, once. */
  G.reward = function (total, iso) {
    iso = iso || P.today();
    if (total.sum < G.target(iso) || G.mine(iso) <= 0) return null;
    var c = P.special(G.CROMO);
    if (!c || P.album()[c.id] > 0) return null;
    P.addCromo(c); P.markPending(); VSPG.emit("progress");
    return c;
  };

  T.goalCard = function () {
    var iso = P.today(), g = P.challenge.game(iso), mine = G.mine(iso);
    return '<section class="jg-daily jg-goal"><h2>' + esc(t("g5.club_title")) + "</h2><p>" + esc(t("g5.club_text", G.target(iso), P.title(g))) + "</p>" +
      '<div id="jg-goal-live"><div class="jg-spinner small"></div></div>' +
      "<p>" + esc(mine > 0 ? t("g5.club_mine", mine) : t("g5.club_none", P.title(g))) + "</p></section>";
  };
  T.bindGoal = function (root) {
    var box = root.querySelector("#jg-goal-live");
    if (!box) return;
    var iso = P.today(), target = G.target(iso);
    G.load().then(function (tot) {
      if (!box.isConnected) return;
      var html = (VSPG.hub.bar(tot.sum / target)) + '<p class="jg-acc"><b>' + esc(tot.sum >= target ? t("g5.club_done") : t("g5.club_progress", tot.sum, target, tot.players)) + "</b></p>";
      if (tot.teams.length) {
        var top = Math.max(1, tot.teams[0][1]);
        html += '<p class="jg-small"><b>' + esc(t("g5.club_teams")) + "</b></p>" + tot.teams.slice(0, 8).map(function (x) {
          var tm = VSP.team(x[0]);
          return '<div class="jg-teamrow"><span>' + esc(tm ? tm.name : "") + "</span>" + VSPG.hub.bar(x[1] / top) + "<b>" + x[1] + "</b></div>";
        }).join("");
      }
      box.innerHTML = html;
      var c = G.reward(tot, iso);
      if (c) VSPG.toast(t("g5.club_prize", c.title));
    }, function () { if (box.isConnected) box.innerHTML = '<p class="jg-small">' + esc(t("g5.club_offline")) + "</p>"; });
  };

  // ---------------------------------------------------------------- 📨 J8 «Repta algú»
  /** The text to share: the score to beat and a link to the same game ([seed]: the same game on the web). */
  T.challengeText = function (g, score, seed) {
    return t("g5.vs_text", score, P.title(g), VSPG.SITE_URL + "#joc=" + g + "&vs=" + score + (seed != null ? "&s=" + seed : ""));
  };

  // ---------------------------------------------------------------- 🔤 J9 the word of the day (WordLogic)
  var W = T.word = {
    WORDS: ["XARXA", "PISTA", "LLIGA", "EQUIP", "PUNTS", "SALTA", "LINIA", "GRADA", "FINAL", "TEMPS", "ROTAR", "XIULA",
      "FALTA", "DOBLE", "TOCAR", "BLOCS", "PASSA", "SORRA", "DUTXA", "SALUT", "EXITS", "ACTES", "MITJA", "BAMBA", "CLUBS", "VOLEI",
      "FORÇA", "SALTS", "RITME", "GUANY", "CANVI", "SERIE", "SALVA", "FESTA", "SOCIS", "AMICS", "GRUPS", "ENTRA", "ESCUT", "PREMI", "FOTOS"],
    TRIES: 6, LEN: 5, KEYS: ["QWERTYUIOP", "ASDFGHJKLÇ", "ZXCVBNM"]
  };
  function floorMod(a, n) { return ((a % n) + n) % n; }
  /** 41 words (a prime) and a step of 17: every word comes once before any repeats (the same as the app). */
  W.of = function (iso) { return W.WORDS[floorMod(P.epochDay(iso || P.today()) * 17, W.WORDS.length)]; };
  W.mark = function (guess, word) {
    var r = ["n", "n", "n", "n", "n"], left = word.split(""), i, j;
    for (i = 0; i < W.LEN; i++) if (guess[i] === word[i]) { r[i] = "g"; left[i] = null; }
    for (i = 0; i < W.LEN; i++) if (r[i] === "n") { j = left.indexOf(guess[i]); if (j >= 0) { r[i] = "y"; left[j] = null; } }
    return r.join("");
  };
  W.done = function (gs, word) { return gs.indexOf(word) >= 0 || gs.length >= W.TRIES; };
  W.squares = function (gs, word) {
    return gs.map(function (g) { return W.mark(g, word).split("").map(function (m) { return m === "g" ? "🟩" : m === "y" ? "🟨" : "⬛"; }).join(""); }).join("\n");
  };
  W.keys = function (gs, word) {
    var out = {};
    gs.forEach(function (g) { W.mark(g, word).split("").forEach(function (m, i) { var c = g[i], o = out[c]; if (!o || m === "g" || (m === "y" && o === "n")) out[c] = m; }); });
    return out;
  };
  W.guesses = function (iso) {
    var o = P._get("word", {}) || {};
    return o.day === (iso || P.today()) && Array.isArray(o.g) ? o.g.filter(function (x) { return typeof x === "string" && x.length === W.LEN; }) : [];
  };
  W.add = function (g, iso) { iso = iso || P.today(); P._set("word", { day: iso, g: W.guesses(iso).concat([g]) }); };

  T.wordCard = function () {
    var iso = P.today(), w = W.of(iso), gs = W.guesses(iso), done = W.done(gs, w);
    return '<section class="jg-daily"><h2>' + esc(t("g5.word_title")) + "</h2><p>" +
      esc(gs.indexOf(w) >= 0 ? t("g5.word_done_ok", gs.length) : done ? t("g5.word_done_ko", w) : t("g5.word_text")) + "</p>" +
      (done ? "" : '<button type="button" class="jg-btn outline" data-go="paraula">' + esc(t("g5.word_play")) + "</button>") + "</section>";
  };

  T.renderWord = function () {
    var iso = P.today(), word = W.of(iso), cur = "", msg = null;
    var body = VSPG.hub.page(t("g5.word_title"), '<div class="jg-word"></div>');
    var box = body.querySelector(".jg-word");
    function draw() {
      var gs = W.guesses(iso), done = W.done(gs, word), keys = W.keys(gs, word), html = '<div class="jg-wgrid">';
      for (var r = 0; r < W.TRIES; r++) {
        var g = gs[r] || (r === gs.length && !done ? cur : ""), m = gs[r] ? W.mark(gs[r], word) : "";
        html += "<div>";
        for (var i = 0; i < W.LEN; i++) html += '<i class="' + (m ? m[i] : "") + '">' + esc(g[i] || "") + "</i>";
        html += "</div>";
      }
      html += '</div><p class="jg-wmsg" role="status">' + esc(gs.indexOf(word) >= 0 ? t("g5.word_done_ok", gs.length) : done ? t("g5.word_done_ko", word) : msg || t("g5.word_hint")) + "</p>";
      if (done) {
        html += '<div class="jg-row center"><button type="button" class="jg-btn primary" id="jg-wshare">' + esc(t("fr.share")) + '</button></div><div class="jg-center"><button type="button" class="jg-link" id="jg-wback">' + esc(t("g5.enough")) + "</button></div>";
      } else {
        html += '<div class="jg-kb">' + W.KEYS.map(function (row, ri) {
          return "<div>" + (ri === 2 ? '<button type="button" class="w ok" data-k="enter">' + esc(t("g5.word_try")) + "</button>" : "") +
            row.split("").map(function (c) { return '<button type="button" class="' + (keys[c] || "") + '" data-k="' + c + '">' + c + "</button>"; }).join("") +
            (ri === 2 ? '<button type="button" class="w" data-k="del" aria-label="' + esc(t("g5.word_del")) + '">⌫</button>' : "") + "</div>";
        }).join("") + "</div>";
      }
      box.innerHTML = html;
      VSP.each("[data-k]", function (b) { b.onclick = function () { key(b.getAttribute("data-k")); }; }, box);
      var sh = VSP.$("jg-wshare");
      if (sh) sh.onclick = function () { VSPG.share(t("g5.word_share", gs.indexOf(word) >= 0 ? gs.length : "X") + "\n" + W.squares(gs, word) + "\n" + VSPG.SITE_URL); };
      var bk = VSP.$("jg-wback");
      if (bk) bk.onclick = VSPG.hub.back;
    }
    function key(k) {
      if (W.done(W.guesses(iso), word)) return;
      msg = null;
      if (k === "del") cur = cur.slice(0, -1);
      else if (k === "enter") { if (cur.length < W.LEN) msg = t("g5.word_short"); else { W.add(cur, iso); cur = ""; } }
      else if (cur.length < W.LEN) cur += k;
      draw();
    }
    T.wordKey = key;   // the physical keyboard
    draw();
  };
  document.addEventListener("keydown", function (e) {
    if (!document.querySelector(".jg-word") || e.ctrlKey || e.metaKey || e.altKey || !T.wordKey) return;
    var k = e.key === "Enter" ? "enter" : e.key === "Backspace" ? "del" : (e.key || "").toUpperCase();
    if (k === "enter" || k === "del" || (k.length === 1 && (W.KEYS.join("").indexOf(k) >= 0))) { e.preventDefault(); T.wordKey(k); }
  });

  // ---------------------------------------------------------------- 🏐 J10 the club quiz (ClubQuizLogic), from the web's calendars
  var Q = T.quiz = { DAYS: 14, SIZE: 5, MIN: 3 };
  /** The matches with a result of a calendar (cal/<team>.ics): {team, home, away, hs, as, date, homeIsClub}. Pure. */
  Q.parseIcs = function (text, teamName) {
    var lines = String(text || "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/), out = [], ev = null;
    lines.forEach(function (l) {
      if (l === "BEGIN:VEVENT") ev = {};
      else if (l === "END:VEVENT") {
        var m = ev && ev.sum && /^\S*\s*([^:]+):\s*(.+?)\s+–\s+(.+?)\s+\((\d+)-(\d+)\)\s*$/.exec(ev.sum);
        if (m && ev.date) out.push({ team: teamName || m[1].trim(), home: m[2].trim(), away: m[3].trim(), hs: Number(m[4]), as: Number(m[5]), date: ev.date, homeIsClub: !/A fora/.test(ev.desc || "") });
        ev = null;
      } else if (ev) {
        if (/^SUMMARY:/.test(l)) ev.sum = l.slice(8);
        else if (/^DTSTART/.test(l)) { var d = /:(\d{4})(\d{2})(\d{2})/.exec(l); if (d) ev.date = d[1] + "-" + d[2] + "-" + d[3]; }
        else if (/^DESCRIPTION:/.test(l)) ev.desc = l;
      }
    });
    return out;
  };
  function rival(m) { return m.homeIsClub ? m.away : m.home; }
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  /** Up to 5 questions: how it ended, who won, who they played. Pure. */
  Q.round = function (all, iso, rnd) {
    var from = P.addDays(iso, -Q.DAYS), seen = {};
    var ms = shuffle((all || []).filter(function (m) {
      var k = m.home + "|" + m.away + "|" + m.date;
      if (seen[k] || m.date > iso || m.date <= from || m.hs + m.as <= 0 || m.hs === m.as) return false;
      seen[k] = 1; return true;
    }), rnd);
    if (ms.length < Q.MIN) return [];
    return ms.slice(0, Q.SIZE).map(function (m, i) {
      var kind = i % 3, opts;
      function winner() { return { kind: 1, m: m, options: [m.home, m.away], correct: m.hs > m.as ? 0 : 1 }; }
      if (kind === 0) {
        var best = Math.max(m.hs, m.as), pool = [], right = m.hs + "-" + m.as;
        for (var l = 0; l < best; l++) { pool.push(best + "-" + l); pool.push(l + "-" + best); }
        opts = shuffle(shuffle(pool.filter(function (x) { return x !== right; }), rnd).slice(0, 3).concat([right]), rnd);
        return { kind: 0, m: m, options: opts, correct: opts.indexOf(right) };
      }
      if (kind === 1) return winner();
      var others = shuffle(ms.map(rival).filter(function (x, k, a) { return x !== rival(m) && a.indexOf(x) === k; }), rnd).slice(0, 2);
      if (others.length < 2) return winner();
      opts = shuffle(others.concat([rival(m)]), rnd);
      return { kind: 2, m: m, options: opts, correct: opts.indexOf(rival(m)) };
    });
  };
  Q.load = function () {
    var fed = VSP.TEAMS.filter(function (x) { return x.fed; });
    return Promise.all(fed.map(function (x) {
      return fetch("../cal/" + x.id + ".ics", { cache: "no-cache" }).then(function (r) { return r.ok ? r.text() : ""; }, function () { return ""; })
        .then(function (txt) { return Q.parseIcs(txt, x.name); });
    })).then(function (lists) { return [].concat.apply([], lists); });
  };

  T.quizCard = function () {
    return '<section class="jg-daily"><h2>' + esc(t("g5.cq_title")) + "</h2><p>" + esc(t("g5.cq_text")) + "</p>" +
      '<button type="button" class="jg-btn outline" data-go="quizclub">' + esc(t("fr.play")) + "</button></section>";
  };

  T.renderQuiz = function () {
    var body = VSPG.hub.page(t("g5.cq_title"), '<div class="jg-cq"><div class="jg-spinner"></div></div>');
    var box = body.querySelector(".jg-cq"), iso = P.today(), round = 0, all = null, qs, index, hits, chosen;
    function start() {
      qs = Q.round(all, iso, P.mulberry32(P.challenge.week(iso) * 31 + round)); index = 0; hits = 0; chosen = null; draw();
    }
    function draw() {
      if (!qs.length) {
        box.innerHTML = '<p class="jg-center">' + esc(t("g5.cq_none")) + '</p><div class="jg-center"><button type="button" class="jg-link" id="jg-cqback">' + esc(t("g5.enough")) + "</button></div>";
      } else if (index >= qs.length) {
        box.innerHTML = '<p class="jg-bigscore">' + esc(t("g5.cq_end", hits, qs.length)) + '</p><div class="jg-row center"><button type="button" class="jg-btn primary" id="jg-cqagain">' + esc(t("g5.cq_again")) +
          '</button></div><div class="jg-center"><button type="button" class="jg-link" id="jg-cqback">' + esc(t("g5.enough")) + "</button></div>";
      } else {
        var q = qs[index], m = q.m;
        var text = q.kind === 0 ? t("g5.cq_score", m.home, m.away) : q.kind === 1 ? t("g5.cq_winner", m.home, m.away) : t("g5.cq_rival", m.team, Number(m.date.slice(8)) + "/" + Number(m.date.slice(5, 7)));
        box.innerHTML = '<p class="jg-acc"><b>' + (index + 1) + " / " + qs.length + " · " + esc(m.team) + '</b></p><h2 class="jg-cqq">' + esc(text) + "</h2>" +
          q.options.map(function (o, i) {
            var cls = chosen == null ? "" : i === q.correct ? " ok" : i === chosen ? " ko" : " off";
            return '<button type="button" class="jg-cqo' + cls + '" data-o="' + i + '"' + (chosen == null ? "" : " disabled") + ">" + esc(o) + "</button>";
          }).join("") +
          (chosen != null ? '<div class="jg-row center"><button type="button" class="jg-btn primary" id="jg-cqnext">' + esc(t("g5.cq_next")) + "</button></div>" : "");
      }
      VSP.each("[data-o]", function (b) { b.onclick = function () { chosen = Number(b.getAttribute("data-o")); if (chosen === qs[index].correct) hits++; draw(); }; }, box);
      if (VSP.$("jg-cqnext")) VSP.$("jg-cqnext").onclick = function () { index++; chosen = null; draw(); };
      if (VSP.$("jg-cqagain")) VSP.$("jg-cqagain").onclick = function () { round++; start(); };
      if (VSP.$("jg-cqback")) VSP.$("jg-cqback").onclick = VSPG.hub.back;
    }
    Q.load().then(function (list) { all = list; if (box.isConnected) start(); }, function () { all = []; if (box.isConnected) start(); });
  };
})();
