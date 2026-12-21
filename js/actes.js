/* 📋 vsp-v105 (app 01.77.01): the official match sheets in digital form (#acta/{match}). They are transcribed on the
 * club's PC, only with jersey numbers, and kept here as files: club/actes/llista.json and club/actes/{match}.json.
 * No database reads. Same files and same look as the app (actes/ActaScreen.kt). */
(function () {
  "use strict";
  var VSP = window.VSP, esc = VSP.esc, list = null, teams = null, names = {};
  var A = VSP.actes = {
    /** Which matches have one (asked once per visit). */
    ids: function () {
      if (!list) list = VSP.getJson("club/actes/llista.json").then(function (r) { return (r.ids || []).map(String); }).catch(function () { list = null; return []; });
      return list;
    },
    /** The line-up as it stands on court, net on top: IV III II / V VI I (3x3: I II III). Pure: tested. */
    court: function (l) {
      var pos = ["I", "II", "III", "IV", "V", "VI"], order = l.length === 6 ? [3, 2, 1, 4, 5, 0] : l.map(function (x, i) { return i; });
      return order.map(function (i) { return [l[i], pos[i]]; });
    },
    won: function (a, k) { var o = k === "l" ? "v" : "l"; return a.sets.filter(function (s) { return s[k] > s[o]; }).length; },
    /** Only the federation's own site. Pure: tested. */
    photo: function (u) {
      u = String(u || "").trim(); if (!u) return null;
      if (u.indexOf("//") === 0) u = "https:" + u; else if (!/^https?:/i.test(u)) u = "https://resultadosvoleibol.isquad.es/" + u.replace(/^\/+/, "");
      return /^https:\/\/([a-z0-9-]+\.)*isquad\.es\//i.test(u) ? u : null;
    },
    /** vsp-v106 A correction saved by a coach or the board (Firestore actes/{match}.sets): never the points. Pure: tested (app: ActaFix.apply). */
    fixed: function (a, text) {
      var fix; try { fix = JSON.parse(text); } catch (e) { return a; }
      if (!Array.isArray(fix)) return a;
      var out = JSON.parse(JSON.stringify(a));
      out.sets.forEach(function (s, i) {
        var x = fix[i]; if (!x) return;
        ["fl", "fv", "tl", "tv", "cl", "cv"].forEach(function (k) { if (k in x && (x[k] === null || Array.isArray(x[k]))) s[k] = x[k]; });
      });
      return out;
    },
    /** "0|Inici;605|⭐ Set 1 · 12-10" → [[seconds, label]]. Pure: tested. */
    chapters: function (s) {
      return String(s || "").split(";").map(function (p) { var i = p.indexOf("|"); return [i > 0 ? Number(p.slice(0, i)) : NaN, p.slice(i + 1).trim()]; })
        .filter(function (c) { return c[0] >= 0 && c[1]; }).sort(function (x, y) { return x[0] - y[0]; });
    },
    stamp: function (t) { var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = VSP.pad(Math.floor(t % 60)); return h ? h + ":" + VSP.pad(m) + ":" + s : m + ":" + s; },
    /** ▶️ The recording of the match from each set or marked moment; only a YouTube video. */
    video: function (d) {
      if (!d || !d.fi || !/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(d.url || "")) return "";
      var c = A.chapters(d.caps), link = function (t, l) { return '<a class="btn ghost small" target="_blank" rel="noopener" href="' + esc(d.url + (t === null ? "" : "&t=" + Math.floor(t) + "s")) + '">' + esc(l) + "</a>"; };
      return "<h2>▶️ " + esc(VSP.t("ac.video")) + '</h2><div class="row">' + (c.length ? c.map(function (x) { return link(x[0], x[1] + " · " + A.stamp(x[0])); }).join("") : link(null, VSP.t("ac.video"))) + "</div>";
    },
    /** 👕 whose number each one is in this team, for everybody (first name and initial): one read per visit and team. */
    names: function (team) {
      if (!team || !VSP.fs) return Promise.resolve({});
      if (!names[team]) names[team] = VSP.fs.get("dorsals/" + team).then(function (d) { return (d && d.noms) || {}; }, function () { delete names[team]; return {}; });
      return names[team];
    },
    courtHtml: function (l, cls, who) {
      return '<div class="ac-c ' + cls + '">' + A.court(l).map(function (p) { return "<span>" + Number(p[0]) + (who && who[p[0]] ? "<em>" + esc(who[p[0]]) + "</em>" : "") + "<small>" + p[1] + "</small></span>"; }).join("") + "</div>";
    },
    /** 📊 What the sheets say about each of our teams (club/actes/equips.json, made on the club's PC). */
    teams: function () {
      if (!teams) teams = VSP.getJson("club/actes/equips.json").then(function (r) { return r.equips || {}; }, function () { teams = null; return null; });
      return teams;
    },
    teamHtml: function (d, who) {
      var t = VSP.t, n = function (w) { return Number(w[0]) + Number(w[1]); };
      function row(l, w) { w = w || [0, 0]; return "<tr><td>" + esc(l) + "</td><td><b>" + (n(w) ? Number(w[0]) + "-" + Number(w[1]) : "—") + '</b></td><td class="muted">' + (n(w) ? Math.round(w[0] * 100 / n(w)) + " %" : "") + "</td></tr>"; }
      function dec(x) { return String(Number(x).toFixed(1)).replace(".", VSP.lang === "en" ? "." : ","); }
      return '<p class="meta">' + esc(t("ta.from", d.n, String(d.fins || "").split("-").reverse().join("/"))) + "</p><section><h2>🏐 " + esc(t("ta.results")) + '</h2><table class="ac-t ta">' +
        row(t("ta.games"), d.p) + row(t("ag.home"), d.casa) + row(t("ag.away"), d.fora) + row(t("ta.sets"), d.s) + (d.set || []).map(function (w, i) { return row("· Set " + (i + 1), w); }).join("") + "</table>" +
        "<p>" + esc(t("ta.points", dec((d.pt || [0, 0])[0]), dec((d.pt || [0, 0])[1]))) + "</p></section>" +
        A.seasonHtml(d.ev) + "<section><h2>🔥 " + esc(t("ta.key")) + '</h2><table class="ac-t ta">' + row(t("ta.tight"), d.aj) + (n(d.s5 || [0, 0]) ? row(t("ta.fifth"), d.s5) : "") + (n(d.rem || [0, 0]) ? row(t("ta.comebacks"), d.rem) : "") + "</table>" +
        (d.tm && d.tm[1] !== null && d.tm[2] !== null ? "<p>⏱ " + esc(t("ta.timeouts", d.tm[0], d.tm[1], d.tm[2])) + "</p>" : "") +
        (d.min ? "<p>⌛ " + esc(d.durada ? t("ta.length", d.min, d.durada) : t("ta.length_set", d.min)) + "</p>" : "") + "</section>" +
        (d.f && d.f[1] > 1 ? "<section><h2>🧩 " + esc(t("ta.lineup")) + '</h2><p class="meta">' + esc(t("ta.lineup_times", d.f[1], d.f[2])) + '</p><div class="ta-c">' + A.courtHtml(d.f[0], "us", who) + "</div></section>" : "") +
        (d.j && d.j.length ? "<section><h2>👕 " + esc(t("ta.players")) + '</h2><table class="ac-t ta"><tr><th></th><th></th><th>' + esc(t("ta.games")) + "</th><th>" + esc(t("ta.starts")) + "</th><th>" + esc(t("ta.enters")) + "</th></tr>" +
          d.j.map(function (j) { return "<tr><td class=\"ta-n\"><b>" + Number(j[0]) + "</b></td><td>" + esc((who && who[j[0]]) || "") + "</td><td>" + Number(j[3]) + "</td><td>" + Number(j[1]) + "</td><td>" + Number(j[2]) + "</td></tr>"; }).join("") +
          '</table><p class="meta">' + esc(t("ta.players_note", d.llegits)) + "</p></section>" : "") + '<p class="meta center">' + esc(t("ta.note")) + "</p>";
    },
    /** vsp-v107 [wins in a row now, the longest run] of a season (ev, newest last). Pure: tested (app: TeamSeason.runs). */
    runs: function (ev) {
      var now = 0, best = 0;
      (ev || []).forEach(function (e) { now = e[4] > e[5] ? now + 1 : 0; best = Math.max(best, now); });
      return [now, best];
    },
    seasonHtml: function (ev) {
      if (!ev || ev.length < 2) return "";
      var r = A.runs(ev), top = Math.max.apply(null, ev.map(function (e) { return Math.max(e[4], e[5]); })) || 1;
      return "<section><h2>" + esc(VSP.t("se.title")) + '</h2><div class="se-bars">' + ev.map(function (e) {
        var w = e[4] > e[5], label = VSP.fmtDate(e[1]) + " · " + e[2] + " · " + e[4] + "-" + e[5];
        return '<a href="#acta/' + Number(e[0]) + '" data-href="#acta/' + Number(e[0]) + '" title="' + esc(label) + '" aria-label="' + esc(label) + '" class="' + (w ? "w" : "l") + '"><i style="height:' +
          Math.round(44 * e[4] / top) + 'px"></i><u style="height:' + Math.round(44 * e[5] / top) + 'px"></u><small>' + Number(e[4]) + "-" + Number(e[5]) + "</small></a>";
      }).join("") + "</div><p>" + (r[0] > 1 ? "🔥 " + esc(VSP.t("se.now_win", r[0])) + (r[1] > r[0] ? "<br>" : "") : "") + (r[1] > 1 && r[1] > r[0] ? "🏅 " + esc(VSP.t("se.best", r[1])) : "") + "</p></section>";
    },
    /** "18:00" + minutes, to the nearest 5: "19:35". Pure: tested (app: MatchCard.ends). */
    ends: function (time, min) {
      var h = /^(\d{1,2}):(\d{2})$/.exec(time || ""); if (!h || !min) return null;
      var t = Math.round((Number(h[1]) * 60 + Number(h[2]) + Number(min)) / 5) * 5;
      return t >= 1440 ? null : VSP.pad(Math.floor(t / 60)) + ":" + VSP.pad(t % 60);
    },
    /** 🔮 Before a match / 🏁 after it, in its page (js/agenda.js): files of this web and what is already loaded, no reads. */
    match: function (m, el) {
      var t = VSP.t, show = function (h) { if (h && el.isConnected) { el.innerHTML = h; el.hidden = false; } };
      if (m.friendly) return Promise.resolve();
      if (m.played) return A.ids().then(function (l) {
        if (l.indexOf(String(m.id)) < 0) return;
        return VSP.getJson("club/actes/" + m.id + ".json").then(function (a) {
          var c = String(a.cronica || "").split("\n").slice(2).filter(function (x) { return x && x.charAt(0) !== "#"; }).slice(0, 3);
          show("<h2>" + esc(t("fx.after")) + '</h2><p class="se-sets">' + a.sets.map(function (s) { return "<b>" + Number(s.l) + "-" + Number(s.v) + "</b>"; }).join(" · ") + "</p>" +
            (VSP.lang === "ca" ? c.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("") : "") +
            '<div class="row"><a class="btn ghost small" href="#analisi/' + Number(m.team) + '" data-href="#analisi/' + Number(m.team) + '">📊 ' + esc(t("ta.button")) + "</a></div>");
        });
      }).catch(function () {});
      return A.teams().then(function (all) {
        var d = (all || {})[m.team] || {}, end = A.ends(m.time, d.acaba), won = function (x) { return x.homeIsClub ? x.hs > x.as : x.as > x.hs; };
        var i = VSP.rivalInfo(m, VSP.matches, VSP.today()), se = VSP.rivalSeason(m, VSP.rivalSeasons), p = i.past[0], dots = function (l) { return l.map(function (w) { return w ? "🟢" : "🔴"; }).join(" "); };
        var us = VSP.matches.filter(function (x) { return x.team === m.team && x.played && !x.friendly && x.date < m.date; }).sort(function (x, y) { return x.date < y.date ? 1 : -1; }).slice(0, 5).map(won);
        var rows = [];
        if (end) rows.push("🕐 <b>" + esc(t("fx.ends", end)) + '</b> <span class="meta">' + esc(t("fx.ends_why", d.acaba)) + "</span>");
        if (p) rows.push((won(p) ? "✅ " : "❌ ") + esc(t("fx.last", p.homeIsClub ? p.hs + "-" + p.as : p.as + "-" + p.hs, VSP.fmtDate(p.date))));
        else rows.push("🆕 " + esc(t("rv.first")));
        if (us.length) rows.push(esc(t("fx.form_us")) + " " + dots(us));
        if (se && se.list.length) rows.push(esc(t("fx.form_them")) + " " + dots(se.form.slice(0, 5)));
        show("<h2>" + esc(t("fx.before")) + "</h2>" + rows.map(function (r) { return "<p>" + r + "</p>"; }).join(""));
      });
    },
    /** 🧩 How a rival played against us, for its card: past = our matches against them, newest first. Pure html of the sheets read. */
    rivalHtml: function (list) {
      var t = VSP.t;
      return list.map(function (x) {
        var m = x.m, s = ((x.a.res || {})[m.homeIsClub ? "v" : "l"]) || {};
        if (!s.f && !s.e && !s.t) return "";
        return '<div class="meta">' + esc(VSP.fmtDate(m.date)) + " · " + esc(m.homeIsClub ? m.hs + "-" + m.as : m.as + "-" + m.hs) + "</div>" +
          (s.f ? "<p>" + esc(s.f[1] > 1 ? t("ra.lineup", s.f[1], s.f[2]) : t("ra.lineup_one")) + '</p><div class="ta-c small">' + A.courtHtml(s.f[0], "them") + "</div>" : "") +
          (s.e ? "<p>" + esc(t("ra.subs", s.e.map(function (e) { return e[0] + (e[1] > 1 ? " (×" + e[1] + ")" : ""); }).join(", "))) + "</p>" : "") +
          (s.t ? "<p>" + esc(s.t[1] <= -0.5 ? t("ra.timeouts_behind", s.t[0], Math.round(-s.t[1])) : t("ra.timeouts", s.t[0])) + "</p>" : "") +
          '<a class="btn ghost small" href="#acta/' + esc(m.id) + '" data-href="#acta/' + esc(m.id) + '">📋 ' + esc(t("ac.title")) + "</a>";
      }).join("");
    },
    rival: function (past, el) {
      A.ids().then(function (ids) {
        return Promise.all(past.filter(function (m) { return ids.indexOf(String(m.id)) >= 0; }).slice(0, 3).map(function (m) {
          return VSP.getJson("club/actes/" + m.id + ".json").then(function (a) { return { m: m, a: a }; }, function () { return null; });
        }));
      }).then(function (l) {
        var h = A.rivalHtml(l.filter(Boolean)); if (!h || !el.isConnected) return;
        el.innerHTML = "<h2>🧩 " + esc(VSP.t("ra.title")) + "</h2>" + h + '<p class="meta">' + esc(VSP.t("ta.note")) + "</p>"; el.hidden = false;
      });
    },
    html: function (a, photo, who, by) {
      var t = VSP.t, n = function (s) { return esc(String(s).replace(":", "-")); };
      var own = function (k) { return VSP.crests.own(a[k]); }, cls = { l: own("l") || !own("v") ? "us" : "them" }; cls.v = cls.l === "us" ? "them" : "us";
      var name = { l: esc(VSP.niceTeam(a.l)), v: esc(VSP.niceTeam(a.v)) };
      var head = '<section><div class="meta center">' + esc(VSP.titleCase(a.co || "")) + "<br>" + esc(String(a.data || "").split("-").reverse().join("/") +
        (a.hi ? " · " + a.hi : "") + (a.hf ? " – " + a.hf : "")) + '</div><div class="ac-score"><div>' + VSP.crest(a.l) + "<b>" + name.l + '</b></div><span class="bigscore">' +
        A.won(a, "l") + " - " + A.won(a, "v") + "</span><div>" + VSP.crest(a.v) + "<b>" + name.v + '</b></div></div><table class="ac-t"><tr><th></th>' +
        a.sets.map(function (s, i) { return "<th>" + (i + 1) + "</th>"; }).join("") + "<th>" + esc(t("ac.points")) + "</th></tr>" +
        ["l", "v"].map(function (k) {
          var o = k === "l" ? "v" : "l";
          return '<tr><td><i class="' + cls[k] + '"></i>' + name[k] + "</td>" + a.sets.map(function (s) { return s[k] > s[o] ? "<td><b>" + Number(s[k]) + "</b></td>" : "<td>" + Number(s[k]) + "</td>"; }).join("") +
            "<td>" + a.sets.reduce(function (x, s) { return x + Number(s[k]); }, 0) + "</td></tr>";
        }).join("") + (a.sets.some(function (s) { return s.min; }) ? '<tr class="muted"><td>' + esc(t("ac.length")) + "</td>" +
        a.sets.map(function (s) { return "<td>" + (s.min ? Number(s.min) + "'" : "—") + "</td>"; }).join("") + "<td></td></tr>" : "") + "</table></section>";
      var full = function (k, x) { return own(k) && who && who[x] ? Number(x) + " " + esc(who[x]) : Number(x); };
      var side = function (s, k) {
        var l = s["f" + k], to = s["t" + k] || [], su = s["c" + k] || [];
        return '<div><b class="ac-n">' + name[k] + "</b>" + (l && l.length ? A.courtHtml(l, cls[k], own(k) ? who : null)
          : '<p class="muted">' + esc(t("ac.unread")) + "</p>") + "<p>⏱ " + esc(t("ac.timeouts")) + ": " + (to.map(n).join(" · ") || esc(t("ac.none"))) + "</p><p>🔁 " + esc(t("ac.subs")) + ": " +
          (su.length ? su.map(function (x) { return "<br>" + full(k, x[0]) + " → " + full(k, x[1]) + ' <span class="muted">' + n(x[2]) + (x[3] ? " (" + esc(t("ac.back", String(x[3]).replace(":", "-"))) + ")" : "") + "</span>"; }).join("") : esc(t("ac.none"))) + "</p></div>";
      };
      var notes = (a.obs ? [a.obs] : []).concat((a.sancions || []).map(function (x) { return "🟨 " + x; }));
      // 🔎 our own scoreboard against the sheet
      var mar = a.mar ? "<section>" + (a.mar[1].length ? "<b>🔎 " + esc(t("ac.board_differs")) + "</b>" + a.mar[1].map(function (i) {
        var s = a.sets[i - 1]; return '<br><span class="meta">' + esc(t("ac.board_set", i, a.mar[0][i - 1] || "—", s ? s.l + "-" + s.v : "—")) + "</span>"; }).join("") : "✅ " + esc(t("ac.board_same"))) + "</section>" : "";
      return head + mar + '<section id="ac-video" hidden></section>' + a.sets.map(function (s, i) {
        return '<section><details class="ac-d"' + (i ? "" : " open") + "><summary>Set " + (i + 1) + "<span>" + Number(s.l) + " - " + Number(s.v) + '</span></summary><div class="ac-two">' + side(s, "l") + side(s, "v") + "</div></details></section>";
      }).join("") + (notes.length ? "<section><h2>📝 " + esc(t("ac.notes")) + "</h2><p>" + notes.map(esc).join("<br>") + "</p></section>" : "") +
        (a.detall && a.detall.length ? '<section class="ac-w"><h2>⚠️ ' + esc(t("ac.doubts")) + "</h2><p>" + a.detall.map(function (x) { return "• " + esc(x); }).join("<br>") + "</p></section>" : "") +
        (by ? '<p class="meta center">✏️ ' + esc(t("ac.fixed_by", by)) + "</p>" : "") + (a.cronica ? '<section id="ac-chron" hidden><h2>📝 ' + esc(t("ac.chronicle")) + '</h2><p class="meta">' + esc(t("ac.chronicle_help")) +
        '</p><textarea id="ac-text" rows="12">' + esc(a.cronica) + '</textarea><button class="btn small" id="ac-send">📤 ' + esc(t("ac.share")) + "</button></section>" : "") +
        '<div class="row ac-b">' + (a.t ? '<a class="btn ghost small" href="#analisi/' + Number(a.t) + '" data-href="#analisi/' + Number(a.t) + '">📊 ' + esc(t("ta.button")) + "</a>" : "") +
        (a.cronica ? '<button class="btn ghost small" id="ac-write">📝 ' + esc(t("ac.chronicle")) + "</button>" : "") + (photo ? '<a class="btn ghost small" href="' + esc(photo) + '" target="_blank" rel="noopener">🏛️ ' + esc(t("ac.photo")) + "</a>" : "") +
        '<button class="btn ghost small" id="ac-share">📤 ' + esc(t("ac.share")) + '</button></div><p class="meta center">' + esc(t("ac.foot")) + "</p>";
    }
  };

  VSP.pages.analisi = { tab: "equips", render: function (id, el, title) {
    title("📊 " + VSP.teamName(Number(id)));
    el.innerHTML = '<div class="empty">' + esc(VSP.t("common.loading")) + "</div>";
    Promise.all([A.teams(), A.names(Number(id))]).then(function (r) {
      if (!el.isConnected || location.hash.indexOf("#analisi/" + id) !== 0) return;
      el.innerHTML = !r[0] ? '<div class="empty">' + esc(VSP.t("err.network")) + "</div>" : r[0][id] ? A.teamHtml(r[0][id], r[1]) : '<div class="empty">' + esc(VSP.t("ta.none")) + "</div>";
    });
  } };

  VSP.pages.acta = { tab: "agenda", render: function (id, el, title) {
    title("📋 " + VSP.t("ac.title"));
    el.innerHTML = '<div class="empty">' + esc(VSP.t("common.loading")) + "</div>";
    if (!/^\d{1,12}$/.test(String(id))) { el.innerHTML = '<div class="empty">' + esc(VSP.t("ac.missing")) + "</div>"; return; }
    VSP.getJson("club/actes/" + id + ".json").then(function (a) {
      var here = function () { return el.isConnected && location.hash.indexOf("#acta/" + id) === 0; };
      if (!here()) return;
      var m = VSP.matchById[id], share = function (text) {
        if (navigator.share) navigator.share({ text: text }).catch(function () {});
        else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
      };
      function draw(who, by) {
      el.innerHTML = A.html(a, m && A.photo(m.acta), who, by);
      if (a.cronica) {
        el.querySelector("#ac-write").onclick = function () { var s = el.querySelector("#ac-chron"); s.hidden = !s.hidden; if (!s.hidden) s.scrollIntoView({ block: "center" }); };
        el.querySelector("#ac-send").onclick = function () { share(el.querySelector("#ac-text").value); };
      }
      el.querySelector("#ac-share").onclick = function () {
        var text = "🏐 " + VSP.niceTeam(a.l) + " " + A.won(a, "l") + " - " + A.won(a, "v") + " " + VSP.niceTeam(a.v) + "\n" +
          a.sets.map(function (s) { return s.l + "-" + s.v; }).join(" · ") + "\n📋 " + location.origin + location.pathname + "#acta/" + id;
        share(text);
      };
      }
      draw();
      // ✏️ 👕 ▶️ vsp-v106: a correction of the club, the names of our numbers and the recording (a few reads, only here)
      var fix = VSP.fs ? VSP.fs.get("actes/" + id).catch(function () { return null; }) : Promise.resolve(null);
      var vid = VSP.fs && a.canal && /^vsp-[a-z0-9]{12}$/.test(a.canal) ? VSP.fs.get("videos/" + a.canal).catch(function () { return null; }) : Promise.resolve(null);
      Promise.all([A.names(a.t), fix, vid]).then(function (r) {
        if (!here()) return;
        if (r[1]) a = A.fixed(a, r[1].sets);
        if (r[1] || Object.keys(r[0]).length) draw(r[0], r[1] && r[1].nom);
        var v = A.video(r[2]), s = el.querySelector("#ac-video"); if (v && s) { s.innerHTML = v; s.hidden = false; }
      });
    }).catch(function (e) {
      if (location.hash.indexOf("#acta/" + id) === 0) el.innerHTML = '<div class="empty">' + esc(VSP.t(/404/.test(e && e.message) ? "ac.missing" : "err.network")) + "</div>";
    });
  } };
})();
