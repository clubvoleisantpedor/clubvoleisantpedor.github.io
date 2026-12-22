/* Inici: remote message, live matches of the club (ntfy club channel), today's matches, latest
 * results, notices (public + 🔒 team-only ones of the approved teams), activities. */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc;

  // ---------- administrators' message (config/app "missatge"; closable, back when the text changes)
  VSP.renderBanner = function () {
    var c = VSP.config, el = $("rc-banner");
    if (!c.message || VSP.store("rc_closed") === c.message) { el.hidden = true; return; }
    el.hidden = false;
    el.className = "banner" + (c.level === "avis" ? " warn" : "");
    el.innerHTML = "<span>" + (c.level === "avis" ? "⚠️ " : "ℹ️ ") + esc(c.message) + '</span><button aria-label="' + esc(VSP.t("home.close_msg")) + '">×</button>';
    el.querySelector("button").onclick = function () { VSP.store("rc_closed", c.message); el.hidden = true; };
  };

  // ---------- notices
  /** Who signs a notice ("signatura"): «Junta», «Entrenador/a», the club, or the short name ("Maria P."); never the full name. Pure: tested. */
  VSP.signedBy = function (o) {
    var s = o.signatura;
    if (s === "junta" || s === "entrenador" || s === "club") return VSP.t("sig." + s);
    return o.autorNom ? VSP.shortPerson(o.autorNom) : "";
  };
  var publicNotices = [], privateNotices = [], open = false;
  VSP.renderNotices = function (list) { if (list) publicNotices = list; draw(); };
  VSP.setPrivateNotices = function (list) { privateNotices = list || []; draw(); };

  /** A notice's id, the same as the app's (ClubContent.parseNotices): its "id", or "{data}_{titol}". Pure: tested. */
  VSP.noticeId = function (o) {
    if (o.id) return String(o.id);
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(o.data || "")) ? o.data : "null";
    return d + "_" + String(o.titol || "").trim();
  };
  /** Ids of the notices already seen here (or on a linked device: js/member.js shares them). */
  VSP.seenNotices = function () { var a = VSP.storeJson("notices_seen", undefined, []); return Array.isArray(a) ? a.map(String) : []; };
  /** Adds [ids] to the seen ones (the last 300 are kept); "seen" tells the shared profile. */
  VSP.addSeenNotices = function (ids, fromProfile) {
    var have = VSP.seenNotices(), add = (ids || []).map(String).filter(function (x) { return have.indexOf(x) < 0; });
    if (!add.length) return false;
    VSP.storeJson("notices_seen", have.concat(add).slice(-300));
    if (!fromProfile) VSP.emit("seen");
    draw();
    return true;
  };
  /** ⚠️ Urgent notices stay visible while «Avisos» is folded (⚙️ Preferències; on by default). */
  VSP.urgentAlways = function () { return VSP.store("notices_urgent") !== "0"; };
  /** Pure: what the folded box shows. list = current notices; returns { unread, top } (top = urgent ones shown folded). Tested. */
  VSP.foldedNotices = function (list, seen, urgentAlways) {
    return { unread: list.filter(function (o) { return seen.indexOf(VSP.noticeId(o)) < 0; }).length,
      top: urgentAlways ? list.filter(function (o) { return o.urgent; }) : [] };
  };
  function current() {
    var t = VSP.today();
    return publicNotices.concat(privateNotices).filter(function (o) { return o.titol && (!o.fins || o.fins >= t); })
      .sort(function (a, b) { return ((b.urgent ? 1 : 0) - (a.urgent ? 1 : 0)) || String(b.data || b.created || "").localeCompare(String(a.data || a.created || "")); });
  }
  function draw() {
    var list = current(), fold = $("avisos-fold");
    if (fold && !fold.onclick) fold.onclick = function () {
      open = !open;
      // opening = all seen (like the app's Club tab)
      if (open) { VSP.addSeenNotices(current().map(VSP.noticeId)); VSP.statsTouch("avisos"); }
      draw();
    };
    var f = VSP.foldedNotices(list, VSP.seenNotices(), VSP.urgentAlways());
    if (fold) {
      fold.setAttribute("aria-expanded", String(open));
      var badge = $("avisos-badge");
      badge.hidden = open || !f.unread;
      badge.textContent = f.unread;
      fold.setAttribute("aria-label", VSP.t("idx.notices") + (f.unread && !open ? " · " + VSP.tn("home.notices_new", f.unread) : ""));
      $("avisos").hidden = !open;
      // 🆕 vsp-v116 WI3 (app 02.00.04 AV1/AV2): the new ones whole, with their picture, above the folded rest
      var seen = VSP.seenNotices(), top = f.top.concat(list.filter(function (o) { return f.top.indexOf(o) < 0 && seen.indexOf(VSP.noticeId(o)) < 0; }).slice(0, 3));
      $("avisos-top").innerHTML = open ? "" : top.map(item).join("") +
        (!top.length && !list.length ? '<div class="empty">' + esc(VSP.t("home.no_notices")) + "</div>" : "") +
        peek(list.filter(function (o) { return top.indexOf(o) < 0; }));
      var pk = $("avisos-peek");
      if (pk) pk.onclick = fold.onclick;
    }
    // 🗂️ AV3: those older than a month folded under «Anteriors»
    var parts = VSP.recentAndOld(list, VSP.today());
    $("avisos").innerHTML = list.length ? parts.recent.map(item).join("") +
      (parts.old.length ? '<details class="old-notices"><summary>' + esc(VSP.t("home.older", parts.old.length)) + "</summary>" + parts.old.map(item).join("") + "</details>" : "")
      : '<div class="empty">' + esc(VSP.t("home.no_notices")) + "</div>";
    wire("#avisos-top"); wire("#avisos");
    VSP.each("#avisos-top [data-img]", function (b) { b.click(); });
  }
  /** AV3: notices of the last 30 days and the older ones (by their date). Pure: tested. */
  VSP.recentAndOld = function (list, today) {
    var lim = VSP.addDays(today, -30), out = { recent: [], old: [] };
    list.forEach(function (o) { var d = String(o.data || o.created || "").slice(0, 10); (d && d < lim && !o.urgent ? out.old : out.recent).push(o); });
    return out;
  };
  /** Folded: the newest notice not already shown, in one line (tapping it opens them all), and how many more. */
  function peek(rest) {
    if (!rest.length) return "";
    var o = rest[0], isNew = VSP.seenNotices().indexOf(VSP.noticeId(o)) < 0;
    return '<button type="button" class="fold-more" id="avisos-peek"><span class="peek-t">' + (isNew ? "🆕 " : "") +
      esc(String(o.titol || "").replace(/[*_~]/g, "")) + "</span>" +
      (rest.length > 1 ? '<span class="muted">' + esc(VSP.tn("home.notices_more", rest.length - 1)) + "</span>" : "") + "</button>";
  }
  function item(o) {
      var link = VSP.safeUrl(o.enllac);
      var fresh = VSP.seenNotices().indexOf(VSP.noticeId(o)) < 0;
      return '<div class="item' + (o.urgent ? " urgent" : "") + (o.priv ? " priv" : "") + '">' +
        (o.urgent || o.priv || fresh ? '<div class="tags">' + (fresh ? '<span class="tag">🆕</span>' : "") + (o.urgent ? '<span class="tag urgent">' + esc(VSP.t("home.tag_urgent")) + "</span>" : "") +
          (o.priv ? '<span class="tag priv">' + esc(VSP.t("home.tag_team")) + "</span>" : "") + "</div>" : "") +
        "<h3>" + esc(o.titol) + "</h3>" +
        '<div class="meta">' + esc(VSP.fmtDate(o.data || String(o.created || "").slice(0, 10))) + (VSP.signedBy(o) ? " · " + esc(VSP.signedBy(o)) : "") + "</div>" +
        (o.text ? "<p>" + VSP.waFormat(esc(o.text)) + "</p>" : "") +
        (link ? '<p><a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(VSP.t("common.more_info")) + "</a></p>" : "") +
        (o.imatge ? '<p><button class="btn ghost small" data-img="' + esc(o.imatge) + '">' + esc(VSP.t("home.see_image")) + "</button></p>" : "") +
        (o.adjunt ? '<p><button class="btn ghost small" data-doc="' + esc(o.adjunt) + '" data-name="' + esc(o.adjuntNom || "document.pdf") + '">📎 ' + esc(o.adjuntNom || VSP.t("home.document")) + "</button></p>" : "") +
        VSP.chips(VSP.teamsOf(o)) + "</div>";
  }
  function wire(box) {
    // PDF documents attached from the app (fs://fitxers/{id}) or plain https ones
    VSP.each(box + " [data-doc]", function (b) {
      b.onclick = function () {
        var src = b.getAttribute("data-doc"), name = b.getAttribute("data-name");
        if (/^https:\/\//.test(src)) { window.open(src, "_blank", "noopener"); return; }
        var m = /^fs:\/\/fitxers\/([A-Za-z0-9]+)$/.exec(src); if (!m) return;
        var label = b.textContent; b.textContent = VSP.t("home.downloading");
        VSP.blob("fitxers/" + m[1], "dades").then(function (b64) {
          var bin = atob(b64), bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          var url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
          var a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.download = name;
          document.body.appendChild(a); a.click(); a.remove();
          b.textContent = label;
        }).catch(function (e) {
          // a team-only document (fitxers privat) can be read only by the team's approved members
          b.textContent = e && e.status === 403 ? VSP.t("home.doc_members_only") : VSP.t("home.doc_failed");
        });
      };
    });
    // images attached from the app (fs://fotos/{id}) or plain https ones
    VSP.each(box + " [data-img]", function (b) {
      b.onclick = function () {
        var src = b.getAttribute("data-img");
        var show = function (url) { var img = document.createElement("img"); img.src = url; img.alt = ""; img.className = "notice-img"; b.replaceWith(img); };
        if (/^https:\/\//.test(src)) { show(src); return; }
        var m = /^fs:\/\/fotos\/([A-Za-z0-9]+)$/.exec(src); if (!m) return;
        b.textContent = VSP.t("common.loading");
        VSP.blob("fotos/" + m[1], "jpeg").then(function (j) { show("data:image/jpeg;base64," + j); })
          .catch(function () { b.textContent = VSP.t("home.img_failed"); });
      };
    });
  }

  VSP.renderActivities = function (list) {
    var t = VSP.today();
    list = list.filter(function (o) { return o.titol && o.data && (o.fins || o.data) >= t; })
      .sort(function (a, b) { return a.data.localeCompare(b.data); });
    $("act-sec").hidden = !list.length;
    $("activitats").innerHTML = list.map(function (o) {
      var link = VSP.safeUrl(o.enllac), maps = VSP.directionsUrl(o.adreca || o.lloc);
      var when = VSP.fmtDate(o.data) + (o.hora ? " · " + o.hora : "") + (o.fins && o.fins !== o.data ? " – " + VSP.fmtDate(o.fins) : "");
      return '<div class="item"><h3>' + esc(o.titol) + '</h3><div class="meta">' + esc(when) +
        (o.lloc ? " · " + esc(o.lloc) : "") + "</div>" + (o.text ? "<p>" + VSP.waFormat(esc(o.text)) + "</p>" : "") +
        '<p class="row">' + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(VSP.t("common.more_info")) + "</a>" : "") +
        (maps && (o.lloc || o.adreca) ? '<a href="' + esc(maps) + '" target="_blank" rel="noopener">' + esc(VSP.t("common.directions")) + "</a>" : "") + "</p>" +
        VSP.chips(VSP.teamsOf(o)) + "</div>";
    }).join("");
  };

  VSP.renderResults = function (list) {
    var since = Date.now() - 60 * 24 * 3600 * 1000;
    list = list.filter(function (o) { return o.local && o.visitant && (o.t || 0) > since; })
      .sort(function (a, b) { return (b.t || 0) - (a.t || 0); }).slice(0, 8);
    lastResults = list;
    $("res-sec").hidden = !list.length;
    list = VSP.resultsFirst(list, VSP.favs());
    $("resultats").innerHTML = list.map(function (o, i) {
      return (i === 3 ? '<div id="res-more" hidden>' : "") + resRow(o);
    }).join("") + (list.length > 3 ? '</div><button type="button" class="btn ghost small" id="res-all">' + esc(VSP.t("home.res_all", list.length)) + "</button>" : "");
    var all = $("res-all");
    if (all) all.onclick = function () { $("res-more").hidden = false; all.remove(); };
    function resRow(o) {
      var hw = o.sets_local > o.sets_visitant;
      return '<div class="res"><span class="h' + (hw ? " win" : "") + '">' + VSP.crest(o.local) + esc(VSP.niceTeam(o.local)) + "</span>" +
        '<span class="score">' + esc(o.sets_local) + " – " + esc(o.sets_visitant) + "</span>" +
        '<span class="a' + (hw ? "" : " win") + '">' + VSP.crest(o.visitant) + esc(VSP.niceTeam(o.visitant)) + "</span>" +
        '<div class="meta">' + esc(VSP.fmtDate(o.data)) + (o.parcials ? " · " + esc(o.parcials) : "") +
        (o.competicio ? " · " + esc(o.competicio) : "") + '<span class="rv" data-topic="' + esc(o.id || "") + '"></span></div></div>';
    }
    // ▶️ 01.62.02 the matches that had video: «Torna a veure el partit» (one read for all of them)
    var topics = list.map(function (o) { return o.id; }).filter(function (id) { return /^vsp-[a-z0-9]{12}$/.test(id || ""); });
    if (topics.length && VSP.fs && VSP.fs.batchGet) VSP.fs.batchGet(topics.map(function (t) { return "videos/" + t; })).then(function (docs) {
      docs.forEach(function (d) {
        var m = d && d.fi === true && typeof d.url === "string" && /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(d.url);
        var el = m && document.querySelector('#resultats .rv[data-topic="' + d.id + '"]');
        if (el) el.innerHTML = ' · <a href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(VSP.t("res.rewatch")) + "</a>";
      });
    }, function () {});
  };

  var lastResults = [];
  VSP.on("favs", function () { if (lastResults.length) VSP.renderResults(lastResults); });
  /** WI2: the ★ teams' results first, newest first inside each group. Pure: tested. */
  VSP.resultsFirst = function (list, favs) {
    function mine(o) { return favs.indexOf(Number(o.equip)) >= 0 ? 0 : 1; }
    return list.map(function (o, i) { return [o, i]; }).sort(function (a, b) { return (mine(a[0]) - mine(b[0])) || (a[1] - b[1]); })
      .map(function (x) { return x[0]; });
  };
  /** "Avui", "Demà", "D'aquí a 3 dies" or "" (a week or more away). Pure: tested. */
  VSP.relDay = function (iso, today) {
    var d = Math.round((Date.parse(iso + "T12:00:00") - Date.parse(today + "T12:00:00")) / 86400000);
    return d === 0 ? VSP.t("home.next_today") : d === 1 ? VSP.t("home.next_tomorrow") : d > 1 && d < 7 ? VSP.t("home.next_in_days", d) : "";
  };
  /** The next match of each ★ team (soonest first, 3 at most). Pure: tested. */
  VSP.nextOfTeams = function (matches, favs, today) {
    var best = {};
    matches.forEach(function (m) {
      if (favs.indexOf(m.team) < 0 || m.played || m.date < today) return;
      var b = best[m.team];
      if (!b || (m.date + (m.time || "99")) < (b.date + (b.time || "99"))) best[m.team] = m;
    });
    return VSP.sortMatches(Object.keys(best).map(function (k) { return best[k]; })).slice(0, 3);
  };
  /** 🏁 app 02.00.02 H1: a team's last played match with sets (newest), or null. Pure: tested. */
  VSP.lastOfTeam = function (matches, team, today) {
    var l = matches.filter(function (m) { return m.team === team && m.played && (m.hs + m.as) > 0 && m.date <= today; });
    return VSP.sortMatches(l, true)[0] || null;
  };
  /** 🕒 H1: a team's next training from [now] ("YYYY-MM-DDTHH:MM"), within a week: {date, s} or null. Pure: tested. */
  VSP.nextTrainingOf = function (sessions, now) {
    var day = now.slice(0, 10), time = now.slice(11, 16);
    for (var i = 0; i < 7; i++) {
      var d = VSP.addDays(day, i), dow = (new Date(d + "T12:00:00").getDay() + 6) % 7;
      var l = (sessions || []).filter(function (s) { return VSP.DAYS.indexOf(s.dia) === dow && (i > 0 || String(s.inici || "") > time); })
        .sort(function (a, b) { return String(a.inici).localeCompare(String(b.inici)); });
      if (l.length) return { date: d, s: l[0] };
    }
    return null;
  };
  /** 🎄 H3: none of the ★ teams plays in the next [days] days but they play later: the day they come back. Pure: tested. */
  VSP.pauseUntil = function (matches, favs, today, days) {
    if (!favs.length) return null;
    var next = matches.filter(function (m) { return favs.indexOf(m.team) >= 0 && !m.played && m.date >= today; })
      .map(function (m) { return m.date; }).sort()[0];
    return next && next >= VSP.addDays(today, days || 10) ? next : null;
  };
  VSP.isChristmas = function (iso) { var md = iso.slice(5); return md >= "12-15" || md <= "01-15"; };
  function lastChip(m) {
    if (!m) return "";
    var won = m.homeIsClub ? m.hs > m.as : m.as > m.hs, sc = m.homeIsClub ? m.hs + "-" + m.as : m.as + "-" + m.hs;
    return '<span class="glance">' + esc(VSP.t("home.g_last")) + ' <span class="score ' + (won ? "win" : "loss") + '">' + esc(sc) + "</span> " +
      esc(VSP.fmtDate(m.date)) + " · " + esc(VSP.niceTeam(VSP.rival(m))) + "</span>";
  }
  function trainChip(team) {
    var n = new Date(), now = VSP.today() + "T" + ("0" + n.getHours()).slice(-2) + ":" + ("0" + n.getMinutes()).slice(-2);
    var tr = VSP.nextTrainingOf(VSP.trainings[team], now);
    return tr ? '<span class="glance">🕒 ' + esc(VSP.t("home.g_training", (VSP.relDay(tr.date, VSP.today()) || VSP.fmtDate(tr.date)) + " · " + tr.s.inici + (tr.s.lloc ? " · " + tr.s.lloc : ""))) + "</span>" : "";
  }
  /** 📣 «Dia de partit»: crests, time, hall, directions and the rival of a ★ team's match of today. */
  function matchDay(m) {
    var maps = VSP.directionsUrl(VSP.mapsQuery(m)), left = "";
    if (m.time) {
      var min = Math.round((new Date(m.date + "T" + m.time + ":00") - Date.now()) / 60000);
      left = min > 60 ? VSP.t("md.in_h", Math.floor(min / 60), min % 60) : min > 0 ? VSP.t("md.in_m", min) : min > -150 ? VSP.t("md.now") : "";
    }
    function side(n) { return '<span class="side">' + VSP.crest(n) + "<b>" + esc(VSP.niceTeam(n)) + "</b></span>"; }
    return '<div class="mday"><div class="mt">🏐 ' + esc(VSP.t("md.title")) + " · " + esc(VSP.teamName(m.team)) + "</div>" +
      '<div class="mv">' + side(m.home) + '<span class="mh"><b>' + esc(m.time || VSP.t("ag.tbc")) + "</b><small>" + esc(left) + "</small></span>" + side(m.away) + "</div>" +
      '<div class="mi">' + esc(VSP.t(m.homeIsClub ? "ag.home" : "ag.away")) + (m.venue ? " · 📍 " + esc(VSP.niceVenue(m.venue)) : "") + "</div>" +
      '<div class="row">' + (maps ? '<a class="btn small" href="' + esc(maps) + '" target="_blank" rel="noopener">' + esc(VSP.t("common.directions")) + "</a>" : "") +
      '<a class="btn small" href="#rival/' + esc(m.id) + '" data-href="#rival/' + esc(m.id) + '">🛡️ ' + esc(VSP.t("rv.btn")) + "</a>" +
      '<a class="btn small" href="#partit/' + esc(m.id) + '" data-href="#partit/' + esc(m.id) + '">' + esc(VSP.t(VSP.convocations[m.id] ? "ag.conv" : "home.see_match")) + "</a></div></div>";
  }
  function pauseCard(back, t) {
    var left = Math.round((Date.parse(back + "T12:00:00") - Date.parse(t + "T12:00:00")) / 86400000);
    return '<div class="pausecard"><b>' + esc(VSP.t(VSP.isChristmas(t) ? "home.pause_xmas" : "home.pause")) + "</b><span>" +
      esc(VSP.t("home.pause_back", VSP.fmtDate(back))) + '</span><span class="left">' + esc(VSP.t("home.pause_days", left)) + "</span></div>";
  }
  /** 📅 El teu proper partit, at the top of Inici: the ★ teams' next match, or how to choose them. */
  VSP.renderNext = function () {
    var favs = VSP.favs(), t = VSP.today(), sec = $("next-sec");
    if (!sec || !VSP.matches.length) { if (sec) sec.hidden = true; return; }
    sec.hidden = false;
    if (!favs.length) {
      // 🎄 vsp-v116 WI1 (app 02.00.02 H1/H3): the club's break also without ★, and the teams to pick in one tap
      var clubBack = VSP.pauseUntil(VSP.matches, VSP.TEAM_ORDER.filter(function (id) { return VSP.team(id).fed; }), t);
      $("next").innerHTML = (clubBack ? pauseCard(clubBack, t) : "") +
        '<p class="muted" style="margin-top:0">' + esc(VSP.t("home.pick_here")) + "</p>" +
        '<div class="chips">' + VSP.TEAM_ORDER.map(function (id) {
          return '<button type="button" class="chip" data-pick="' + id + '">☆ ' + esc(VSP.teamName(id)) + "</button>";
        }).join("") + "</div>";
      VSP.each("[data-pick]", function (b) { b.onclick = function () { VSP.setFav(Number(b.getAttribute("data-pick")), true); }; }, $("next"));
      return;
    }
    var list = VSP.nextOfTeams(VSP.matches, favs, t);
    // 🎄 app 02.00.02 H3: a break (no ★ match for 10 days or more): when they come back
    var back = VSP.pauseUntil(VSP.matches, favs, t), pause = back ? pauseCard(back, t) : "";
    // 🏁 H1: the ★ teams with no match ahead still show their last result
    var without = favs.filter(function (id) { return !list.some(function (m) { return m.team === id; }); }).slice(0, 3);
    $("next").innerHTML = pause + (list.length ? list.map(function (m) {
      if (m.date === t) return matchDay(m);   // 📣 app 01.64.08
      var rel = VSP.relDay(m.date, t), conv = VSP.convocations[m.id];
      var when = (rel ? rel + " · " : "") + VSP.fmtDate(m.date) + " · " + (m.time || VSP.t("ag.tbc_long"));
      return '<a class="nextm" href="#partit/' + esc(m.id) + '" data-href="#partit/' + esc(m.id) + '"><span class="when">' + esc(when) + "</span>" +
        '<span class="vs">' + VSP.crest(VSP.rival(m)) + esc(VSP.t(m.homeIsClub ? "home.next_vs" : "home.next_at", VSP.niceTeam(VSP.rival(m)))) + "</span>" +
        '<span class="btn primary small">' + esc(conv ? VSP.t("ag.conv") : VSP.t("home.see_match")) + "</span>" +
        '<span class="info">★ ' + esc(VSP.teamName(m.team)) + " · " + esc(VSP.t(m.homeIsClub ? "ag.home" : "ag.away")) + (m.venue ? " · " + esc(VSP.niceVenue(m.venue)) : "") + "</span>" +
        lastChip(VSP.lastOfTeam(VSP.matches, m.team, t)) + trainChip(m.team) + "</a>";
    }).join("") : (without.length ? "" : '<div class="empty">' + esc(VSP.t("home.next_none")) + "</div>")) +
      without.map(function (id) {
        var l = VSP.lastOfTeam(VSP.matches, id, t);
        return '<div class="nextm"><span class="info">★ ' + esc(VSP.teamName(id)) + " · " + esc(VSP.t("home.g_no_next")) + "</span>" + lastChip(l) + trainChip(id) + "</div>";
      }).join("");
    // 🙋 vsp-v117 (app 02.00.06 AN3) «No vindré» to the next training of my teams (js/participa.js)
    if (VSP.absenceBlock) { $("next").insertAdjacentHTML("beforeend", '<div id="absences"></div>'); VSP.absenceBlock($("absences")); }
    // 📅 the whole season of each ★ team in the phone's calendar (files written by .github/workflows/calendaris.yml)
    var cal = favs.filter(function (id) { return VSP.calTeams.indexOf(id) >= 0; });
    if (cal.length) $("next").innerHTML += '<div class="calsub"><p class="muted">' + esc(VSP.t("cal.text")) + '</p><div class="row">' + cal.map(function (id) {
      return '<a class="btn ghost small" data-calsub="' + id + '" href="' + esc(VSP.calUrl(id)) + '" target="_blank" rel="noopener">📅 ' + esc(VSP.teamName(id)) + "</a>";
    }).join("") + "</div></div>";
    // 📊 8.7: which team calendars this browser subscribed to (anonymous statistics, only if they are on)
    VSP.each("[data-calsub]", function (a) { a.addEventListener("click", function () { if (VSP.statsCal) VSP.statsCal(Number(a.getAttribute("data-calsub"))); }); }, $("next"));
  };
  /** Teams with a subscribable calendar (cal/index.json) and its address: webcal:// on Apple devices, Google Calendar elsewhere. */
  VSP.calTeams = [];
  VSP.calUrl = function (id, apple) {
    var ics = location.host + location.pathname.replace(/[^/]*$/, "") + "cal/" + id + ".ics";
    if (apple === undefined) apple = VSP.isIOS || /Macintosh/.test(navigator.userAgent);
    return apple ? "webcal://" + ics : "https://calendar.google.com/calendar/render?cid=" + encodeURIComponent("webcal://" + ics);
  };
  VSP.loadCalendars = function () {
    return VSP.getJson("cal/index.json").then(function (o) {
      VSP.calTeams = (o && Array.isArray(o.teams) ? o.teams : []).map(Number);
      VSP.renderNext();
    }).catch(function () {});
  };
  VSP.on("favs", function () { VSP.renderNext(); });
  VSP.on("convs", function () { VSP.renderNext(); });

  /** Training sessions per team (web horaris.json + Firestore horaris). */
  VSP.trainings = {};
  VSP.setupTrainings = function (webList, fsList) {
    var byTeam = {};
    webList.forEach(function (o) { if (o.equip) byTeam[o.equip] = o.sessions || []; });
    fsList.forEach(function (o) { var id = o.equip || Number(o.id); if (id) byTeam[id] = o.sessions || []; });
    Object.keys(byTeam).forEach(function (k) {
      byTeam[k] = byTeam[k].slice().sort(function (a, b) {
        return (VSP.DAYS.indexOf(a.dia) - VSP.DAYS.indexOf(b.dia)) || String(a.inici || "").localeCompare(String(b.inici || ""));
      });
    });
    VSP.trainings = byTeam;
  };
  VSP.trainingTable = function (ses) {
    return "<table>" + ses.map(function (s) {
      return '<tr><td class="day">' + esc(VSP.dayLabel(s.dia)) + '</td><td class="time">' + esc(s.inici) + "–" + esc(s.fi) + "</td><td>" + esc(s.lloc) + "</td></tr>";
    }).join("") + "</table>";
  };
  /** 🗓️ vsp-v116 WE3 (app 02.00.02 C4): the teams training on weekday [dow] (0 = Monday), with the first time. Pure: tested. */
  VSP.trainingDay = function (trainings, dow) {
    return VSP.TEAM_ORDER.map(function (id) {
      var l = (trainings[id] || []).filter(function (s) { return VSP.DAYS.indexOf(s.dia) === dow; });
      return l.length ? { team: id, at: l.map(function (s) { return s.inici; }).sort()[0] } : null;
    }).filter(Boolean).sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); });
  };
  function trainingGrid(ids) {
    var days = [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return ids.some(function (id) { return VSP.trainings[id].some(function (s) { return VSP.DAYS.indexOf(s.dia) === d; }); }); });
    var dow = (new Date().getDay() + 6) % 7;
    return '<div class="scroll"><table class="tgrid"><tr><th></th>' + days.map(function (d) {
      return "<th" + (d === dow ? ' class="today"' : "") + ">" + esc(VSP.dayLabel(VSP.DAYS[d]).slice(0, 2)) + "</th>";
    }).join("") + "</tr>" + ids.map(function (id) {
      return '<tr><td class="tn">' + esc(VSP.teamName(id)) + "</td>" + days.map(function (d) {
        var l = VSP.trainings[id].filter(function (s) { return VSP.DAYS.indexOf(s.dia) === d; });
        return "<td" + (l.length ? ' class="on' + (d === dow ? " today" : "") + '"' : "") + ">" + esc(l.map(function (s) { return s.inici; }).join(" ")) + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</table></div>";
  }
  VSP.renderTrainings = function () {
    var ids = VSP.TEAM_ORDER.filter(function (i) { return VSP.trainings[i] && VSP.trainings[i].length; });
    var today = VSP.trainingDay(VSP.trainings, (new Date().getDay() + 6) % 7);
    $("horaris").innerHTML = (ids.length ? '<p class="muted" style="margin-top:0">' + esc(today.length ? VSP.t("home.train_today", today.map(function (x) { return VSP.teamName(x.team) + " " + x.at; }).join(" · ")) : VSP.t("home.train_none_today")) + "</p>" +
      trainingGrid(ids) : "") + (ids.length ? ids.map(function (id) {
      return '<details class="team"' + (ids.length === 1 ? " open" : "") + "><summary>" + esc(VSP.teamName(id)) +
        "</summary>" + VSP.trainingTable(VSP.trainings[id]) + "</details>";
    }).join("") : '<div class="empty">' + esc(VSP.t("common.no_trainings")) + "</div>");
  };

  // ---------- 🔴 live now (live/ClubLive.kt liveNow(): club channel + latest snapshot of each match)
  /** Same rules as the app's ScoreEngine, only points and sets (copied from live/index.html). */
  VSP.replay = function (d) {
    var r = String(d.r || "3,25,15,2").split(",").map(Number), setsToWin = r[0] || 3, setPts = r[1] || 25, tbPts = r[2] || 15, lead = r[3] || 2, all = r[6] === 1;
    var maxSets = setsToWin * 2 - 1, sets = [], h = 0, a = 0, sh = 0, sa = 0, done = false, e = d.e || "";
    for (var i = 0; i < e.length && !done; i++) {
      var c = e[i];
      if (c === "[") { var j = e.indexOf("]", i); if (j < 0) break; i = j; continue; }
      if (c !== "h" && c !== "a") continue;
      if (c === "h") h++; else a++;
      var n = sets.length + 1, target = (maxSets > 1 && n === maxSets) ? tbPts : setPts;
      if (Math.max(h, a) >= target && Math.abs(h - a) >= lead) {
        sets.push([h, a]); if (h > a) sh++; else sa++;
        done = all ? sets.length >= maxSets : (sh === setsToWin || sa === setsToWin);
        if (!done) { h = 0; a = 0; }
      }
    }
    return { sets: sets, h: done ? sets[sets.length - 1][0] : h, a: done ? sets[sets.length - 1][1] : a, sh: sh, sa: sa, done: done, n: sets.length + (done ? 0 : 1) };
  };
  var STALE = 3 * 3600 * 1000;
  var MAX_MATCH = 12 * 3600 * 1000;
  function lines(url) {
    return fetch(url).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      return t.split("\n").map(function (l) { try { return JSON.parse(l); } catch (e) { return null; } }).filter(function (m) { return m && m.event === "message"; });
    });
  }
  /** Active announcements (latest per topic is "live"), newest first. Pure: tested. */
  VSP.activeTopics = function (msgs) {
    var last = {};
    msgs.forEach(function (m) {
      try {
        var a = JSON.parse(m.message);
        if (a.v !== 1 || !/^vsp-[a-z0-9]{6,32}$/.test(a.topic || "")) return;
        if (!last[a.topic] || last[a.topic].t <= a.t) last[a.topic] = a;
      } catch (e) {}
    });
    return Object.keys(last).map(function (k) { return last[k]; }).filter(function (a) { return a.k === "live"; })
      .sort(function (a, b) { return b.t - a.t; });
  };
  /**
   * Matches live now: announced on the club channel, listed by an editor or a team member (Firestore
   * directes/{topic}) and with the newest score signed by them (js/livesign.js). "end" messages are
   * not trusted (anyone can post to the channel): the signed scores say when a match is over.
   */
  function loadLive(asked) {
    return lines(VSP.NTFY + "/" + VSP.CHANNEL + "/json?poll=1&since=12h").then(function (msgs) {
      var seen = {}, active = [], now = Date.now();
      msgs.forEach(function (m) {
        try { var a = JSON.parse(m.message); if (a.v === 1 && a.k === "live" && /^vsp-[a-z0-9]{12}$/.test(a.topic || "") && !seen[a.topic]) { seen[a.topic] = 1; active.push(a); } } catch (e) {}
      });
      active = active.slice(-30);
      return Promise.all(active.map(function (a) {
        return VSP.liveKey(a.topic).then(function (key) {
          if (!key) return null;
          return lines(VSP.NTFY + "/" + a.topic + "/json?poll=1&since=12h").then(function (ms) {
            var snaps = [];
            ms.forEach(function (m) { try { var d = JSON.parse(m.message); if (VSP.liveGuard(d, now)) snaps.push(d); } catch (e) {} });
            return Promise.all(snaps.map(function (d) { return VSP.liveVerified(d, a.topic).then(function (ok) { return ok ? d : null; }); }));
          }).then(function (ok) {
            var snap = null;
            ok.forEach(function (d) { if (d && (!snap || d.t > snap.t)) snap = d; });
            return snap;
          });
        }).then(function (snap) {
          if (!snap) return null;
          var s = VSP.replay(snap);
          if ((snap.end || 0) !== 0 || s.done || now - (snap.t || 0) >= STALE) return null;
          // ⏳ vsp-v68 (app 01.61.02): no match lasts 12 h — a phone that kept a match open for days is not «live»
          if (now - (snap.st || snap.id || now) >= MAX_MATCH) return null;
          var x = { a: { topic: a.topic, h: snap.h, a: snap.a, c: snap.c }, d: snap, s: s };
          // 📺 the match also has video on the club's YouTube channel
          return VSP.fs.get("videos/" + a.topic).then(function (v) {
            x.video = !!(v && typeof v.url === "string" && now - Number(v.t || 0) < 15 * 60000);
            return x;
          }, function () { return x; });
        }, function () { return null; });
      }));
    }).then(function (live) { return { l: (live || []).filter(Boolean) }; }, function (e) { return { l: [], err: e }; }).then(function (r) {
      // 🛟 vsp-v103 and the ones whose scorer cannot reach the relay (js/reserva.js)
      return VSP.reserve.discover(asked === true).then(function (spare) {
        function on(d, s) { return (d.end || 0) === 0 && !s.done && Date.now() - (d.t || 0) < STALE && Date.now() - (d.st || d.id || 0) < MAX_MATCH; }
        return Promise.all(Object.keys(spare).filter(function (t) { return on(spare[t], VSP.replay(spare[t])); }).map(function (t) {
          var old = r.l.filter(function (x) { return x.a.topic === t; })[0];
          return VSP.reserve.passOn(t, old && old.d, spare[t]).then(function (d) {
            var s = d && VSP.replay(d);
            if (!d || !on(d, s)) { r.l = r.l.filter(function (x) { return x !== old; }); return; }
            if (old) { old.d = d; old.s = s; return; }
            r.l.push({ a: { topic: t, h: d.h, a: d.a, c: d.c }, d: d, s: s });
            VSP.reserve.announce(t, d);
          });
        })).then(function () {
          if (r.err && !r.l.length) throw r.err;
          return r.l;
        });
      });
    }).then(function (live) {
      $("live-sec").hidden = !live.length;
      var html = live.map(function (x) {
        var h = x.d ? x.d.h : x.a.h, aw = x.d ? x.d.a : x.a.a, c = (x.d && x.d.c) || x.a.c;
        var sc = x.s ? '<span class="lscore">' + x.s.sh + "-" + x.s.sa + '</span><span class="muted">' + esc(VSP.t("home.set_score", x.s.n, x.s.h + "-" + x.s.a)) + "</span>" : "";
        return '<a class="live" href="live/#' + esc(x.a.topic) + '"><span><b>' + (x.video ? '<span title="' + esc(VSP.t("home.has_video")) + '">🔴📺 </span>' : "") + VSP.crest(h) + esc(h) + " – " + VSP.crest(aw) + esc(aw) + "</b>" +
          (c ? '<span class="muted">' + esc(c) + "</span>" : "") +
          (VSP.liveBy[x.a.topic] ? '<span class="muted">🎙️ ' + esc(VSP.t("home.live_by", VSP.liveBy[x.a.topic])) + "</span>" : "") + sc + "</span><span>" + esc(VSP.t("home.follow")) + "</span></a>";
      }).join("");
      $("live").innerHTML = html;
      VSP.liveHtml = html;
      if ($("sc-live")) $("sc-live").innerHTML = html || '<div class="empty">' + esc(VSP.t("home.no_live")) + "</div>";   // 🔄 vsp-v104 #marcador
      // "Seguir un partit": the same list (or that nothing is live now), and the code box below it
      if ($("follow-live")) $("follow-live").innerHTML = html || '<div class="empty">' + esc(VSP.t("home.no_live")) + "</div>";
    }).catch(function () {
      ["follow-live", "sc-live"].forEach(function (id) { if ($(id)) $(id).innerHTML = '<div class="empty">' + esc(VSP.t("home.live_failed")) + "</div>"; });
    });
  }
  VSP.refreshLive = function () { return loadLive(true); };
  VSP.initLive = function () {
    loadLive();
    setInterval(function () { if (!document.hidden) loadLive(); }, 60000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) loadLive(); });
    // 📋 vsp-v117 (app 02.00.06 MA3) paste the code in one tap, and say at once whether it is good
    if ($("code-paste")) {
      if (!navigator.clipboard || !navigator.clipboard.readText) $("code-paste").hidden = true;
      else $("code-paste").onclick = function () {
        navigator.clipboard.readText().then(function (t) { var c = VSP.codeIn(t); $("code-in").value = c || String(t || "").trim().slice(0, 200); check(); }, function () {});
      };
    }
    function check() {
      var v = $("code-in").value.trim();
      $("code-err").textContent = !v ? "" : VSP.codeIn(v) ? "✅ " + VSP.t("home.code_ok") : VSP.t("home.code_bad");
      $("code-err").classList.toggle("good", !!VSP.codeIn(v));
    }
    $("code-in").addEventListener("input", check);
    $("code-f").onsubmit = function (ev) {
      ev.preventDefault();
      var m = /vsp-[a-z0-9]{6,32}/.exec(String($("code-in").value || "").toLowerCase());
      if (!m) { $("code-err").textContent = VSP.t("home.code_bad"); return; }
      $("code-err").textContent = "";
      location.href = "live/#" + m[0];
    };
  };
})();
