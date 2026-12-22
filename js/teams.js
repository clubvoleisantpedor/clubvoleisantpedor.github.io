/* Equips: every club team with ★ favourites first; team page with next matches, results,
 * training times, official federation page and (non-federated teams) the squad names. */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc;

  /** Squad of a team: plantilles/{team} (edited in the app) or the club's bundled list. Names and numbers only. */
  VSP.squad = function (id) {
    var t = VSP.team(id); if (!t) return [];
    if (!t.fed) {
      var doc = (VSP.data.plantilles || []).filter(function (d) { return Number(d.id) === t.id; })[0];
      if (doc && Array.isArray(doc.membres)) {
        return doc.membres.map(function (m) {
          return { nom: String(m.nom || "").trim().slice(0, 50), rol: String(m.rol || "").trim().slice(0, 40), dorsal: String(m.dorsal || "").replace(/\D/g, "").slice(0, 3) };
        }).filter(function (m) { return m.nom; });
      }
    }
    return t.squad || [];
  };
  VSP.isStaff = function (m) { return /ntrenador/i.test(m.rol || "") && !m.dorsal; };
  /**
   * Names as written in the call-ups ("Laia G."): the squad's players (non-federated teams) plus
   * everybody already called in a published call-up of the team (federated squads are not public).
   */
  VSP.roster = function (id) {
    var out = [];
    function add(n) { n = String(n || "").trim(); if (n && !out.some(function (x) { return VSP.sameName(x, n); })) out.push(n); }
    VSP.squad(id).filter(function (m) { return !VSP.isStaff(m); }).forEach(function (m) { add(VSP.shortPerson(m.nom)); });
    Object.keys(VSP.convocations).forEach(function (k) { var c = VSP.convocations[k]; if (c.team === Number(id)) c.players.forEach(add); });
    return out;
  };

  function nextOf(id) {
    return VSP.sortMatches(VSP.matches.filter(function (m) { return m.team === id && VSP.upcoming(m); }));
  }
  function star(id) {
    var on = VSP.isFav(id);
    return '<button class="star' + (on ? " on" : "") + '" data-star="' + id + '" aria-pressed="' + on + '" aria-label="' +
      esc(VSP.t(on ? "teams.fav_off" : "teams.fav_on", VSP.teamName(id))) + '">' + (on ? "★" : "☆") + "</button>";
  }
  function bindStars(root) {
    VSP.each("[data-star]", function (b) {
      b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); var id = Number(b.getAttribute("data-star")); VSP.setFav(id, !VSP.isFav(id)); };
    }, root);
  }

  function won(m) { return m.homeIsClub ? m.hs > m.as : m.as > m.hs; }
  function resultBadge(m) {
    return '<span class="tc-res ' + (won(m) ? "win" : "loss") + '">' + (won(m) ? "✅ " : "❌ ") + esc(m.homeIsClub ? m.hs + "–" + m.as : m.as + "–" + m.hs) + "</span>";
  }
  /** WE2: wins, losses and the last five (oldest first) of a team's played matches. Pure: tested. */
  VSP.teamBalance = function (matches, id) {
    var l = VSP.sortMatches(matches.filter(function (m) { return m.team === id && m.played && (m.hs + m.as) > 0; }), true);
    var w = l.filter(won).length;
    return { won: w, lost: l.length - w, streak: l.slice(0, 5).reverse().map(function (m) { return won(m) ? "✅" : "❌"; }).join("") };
  };
  VSP.renderTeams = function () {
    var favs = VSP.favs();
    var order = VSP.TEAMS.slice().sort(function (a, b) {
      var fa = favs.indexOf(a.id) >= 0 ? 0 : 1, fb = favs.indexOf(b.id) >= 0 ? 0 : 1;
      return (fa - fb) || (VSP.TEAM_ORDER.indexOf(a.id) - VSP.TEAM_ORDER.indexOf(b.id));
    });
    var member = VSP.memberStatus ? VSP.memberStatus() : {};
    var today = VSP.today();
    $("teams").innerHTML = order.map(function (t) {
      var n = nextOf(t.id)[0], last = VSP.lastOfTeam ? VSP.lastOfTeam(VSP.matches, t.id, today) : null;
      var st = member[t.id];
      // 🃏 vsp-v116 WE1 (app 02.00.02 T1): the last result big, the next match with the rival's crest
      return '<a class="teamcard" href="#equip/' + t.id + '" data-href="#equip/' + t.id + '">' +
        '<span class="tc-main"><b>' + esc(t.name) + "</b>" +
        '<span class="meta">' + esc(VSP.teamSub(t)) + (st ? " · " + esc(st) : "") + "</span>" +
        (n ? '<span class="meta next">📅 ' + VSP.crest(VSP.rival(n)) + esc(VSP.t("teams.next", VSP.fmtDate(n.date) + (n.time ? " · " + n.time : ""), VSP.t(n.homeIsClub ? "teams.vs" : "teams.at", VSP.niceTeam(VSP.rival(n))))) + "</span>"
          : t.fed ? "" : '<span class="meta">' + esc(VSP.t("teams.no_agenda")) + "</span>") +
        (last ? '<span class="meta">' + esc(VSP.t("teams.last", VSP.fmtDate(last.date), VSP.niceTeam(VSP.rival(last)))) + "</span>" : "") +
        "</span>" + (last ? resultBadge(last) : "") + star(t.id) + "</a>";
    }).join("");
    $("teams-hint").hidden = favs.length > 0;
    bindStars($("teams"));
  };
  VSP.on("favs", function () { if (VSP.data.agenda) VSP.renderTeams(); });

  /** 🎬 vsp-v65: only a YouTube playlist address is shown (as the Firestore rule allows). Pure. */
  VSP.teamVideoUrl = function (u) {
    return typeof u === "string" && /^https:\/\/www\.youtube\.com\/playlist\?list=[A-Za-z0-9_-]+$/.test(u) ? u : null;
  };
  VSP.pages.equip = { tab: "equips", render: function (arg, el, title) {
    var t = VSP.team(arg);
    if (!t) { title(VSP.t("teams.team")); el.innerHTML = '<div class="empty">' + esc(VSP.t("teams.missing")) + "</div>"; return; }
    title(t.name);
    var next = nextOf(t.id).slice(0, 6);
    var played = VSP.sortMatches(VSP.matches.filter(function (m) { return m.team === t.id && m.played; }), true).slice(0, 12);
    var ses = VSP.trainings[t.id] || [];
    var st = VSP.memberStatus ? VSP.memberStatus()[t.id] : null;
    function draw() {
      var squad = t.fed ? [] : VSP.squad(t.id);
      var players = squad.filter(function (m) { return !VSP.isStaff(m); }), staff = squad.filter(VSP.isStaff);
      var numbers = players.some(function (m) { return m.dorsal; });
      var locked = !squad.length && VSP.member.approved().indexOf(t.id) < 0 && t.id !== -3;
      var bal = VSP.teamBalance(VSP.matches, t.id), nx = next[0];
      el.innerHTML =
        '<section class="team-head"><div><div class="meta">' + esc(VSP.teamSub(t)) + "</div>" +
        (st ? '<div class="meta">👤 ' + esc(st) + "</div>" : "") +
        // 📊 vsp-v116 WE2 (app 02.00.02 T3/T4): balance, the last five and the next rival, and the season in one picture
        (bal.won + bal.lost ? '<div class="th-bal"><span class="tc-res win">' + bal.won + " ✅</span> <span class=\"tc-res loss\">" + bal.lost + " ❌</span> <span>" + bal.streak + "</span></div>" : "") +
        (nx ? '<div class="meta">' + esc(VSP.t("teams.next_rival")) + " " + VSP.crest(VSP.rival(nx)) + "<b>" + esc(VSP.niceTeam(VSP.rival(nx))) + "</b> · " + esc(VSP.fmtDate(nx.date)) + "</div>" : "") +
        '<div class="row" style="margin-top:6px">' +
        (t.fed ? '<a class="btn ghost small" href="#analisi/' + t.id + '" data-href="#analisi/' + t.id + '">📊 ' + esc(VSP.t("ta.button")) + "</a>" : "") +
        (bal.won + bal.lost ? '<button type="button" class="btn ghost small" id="season-img">📤 ' + esc(VSP.t("teams.season_img")) + "</button>" : "") + "</div></div>" + star(t.id) + "</section>" +
        "<section><h2>" + esc(VSP.t("teams.next_matches")) + "</h2>" + (next.length ? next.map(function (m) {
          return '<div class="day-head">' + esc(VSP.fmtDate(m.date)) + "</div>" + VSP.matchRow(m);
        }).join("") : '<div class="empty">' + esc(VSP.t("teams.no_next")) + "</div>") + "</section>" +
        (played.length ? "<section><h2>🏆 " + esc(VSP.t("common.results")) + "</h2>" + played.map(function (m) {
          return '<div class="day-head">' + esc(VSP.fmtDate(m.date)) + "</div>" + VSP.matchRow(m);
        }).join("") + "</section>" : "") +
        "<section><h2>" + esc(VSP.t("teams.trainings")) + "</h2>" + (ses.length ? VSP.trainingTable(ses) : '<div class="empty">' + esc(VSP.t("common.no_trainings")) + "</div>") + "</section>" +
        (t.fed ? "<section><h2>" + esc(VSP.t("teams.official")) + '</h2><p class="muted">' + esc(VSP.t("teams.official_text")) + "</p>" +
          '<a class="btn ghost" href="' + esc(VSP.teamUrl(t.id)) + '" target="_blank" rel="noopener">' + esc(VSP.t("teams.official_btn")) + "</a></section>" : "") +
        (!t.fed ? "<section><h2>" + esc(VSP.t("teams.squad")) + "</h2>" + (squad.length ?
          (staff.length ? '<div class="meta">' + staff.map(function (m) { return esc(m.nom) + " (" + esc(m.rol) + ")"; }).join(" · ") + "</div>" : "") +
          '<ul class="squad">' + players.map(function (m) {
            return "<li>" + (numbers ? '<span class="num">' + esc(m.dorsal || "") + "</span>" : "") + esc(m.nom) + (m.rol && !/^jugador/i.test(m.rol) ? ' <span class="meta">' + esc(m.rol) + "</span>" : "") + "</li>";
          }).join("") + "</ul>" : locked ? '<div class="empty">' + esc(VSP.t("teams.squad_locked")) + "</div>"
            : '<div class="empty">' + esc(VSP.t("teams.no_squad")) + "</div>") + "</section>" : "") +
        // 🎬 vsp-v65: the team's YouTube playlist (equips/{team}/video/llista), approved members only
        (VSP.member.approved().indexOf(t.id) >= 0 ? '<section id="team-videos"><h2>' + esc(VSP.t("teams.videos")) + "</h2>" + videosHtml() + "</section>" : "") +
        "<section><h2>" + esc(VSP.t("teams.yours")) + '</h2><p class="muted">' + esc(VSP.t("teams.yours_text")) + "</p>" +
        '<a class="btn ghost" href="#meu-equip" data-href="#meu-equip">👤 ' + esc(VSP.t("member.title")) + "</a></section>";
      bindStars(el);
      var si = document.getElementById("season-img");
      if (si) si.onclick = function () {
        si.disabled = true;
        VSP.shareSeason(t.id).then(function () { si.disabled = false; }, function () { si.disabled = false; VSP.toast(VSP.t("teams.season_img_fail")); });
      };
    }
    // 🎬 undefined = still reading, null = none, else the playlist address
    var videos;
    function videosHtml() {
      if (videos === undefined) return '<div class="empty">…</div>';
      if (!videos) return '<p class="muted">' + esc(VSP.t("teams.videos_none")) + "</p>";
      return '<a class="btn" href="' + esc(videos) + '" target="_blank" rel="noopener">▶️ ' + esc(VSP.t("teams.videos_open")) + "</a>";
    }
    draw();
    if (VSP.member.approved().indexOf(t.id) >= 0 && VSP.fs) {
      VSP.fs.get("equips/" + t.id + "/video/llista").then(function (d) { videos = VSP.teamVideoUrl(d && d.url); }, function () { videos = null; })
        .then(function () { var s = document.getElementById("team-videos"); if (s && location.hash === "#equip/" + arg) s.innerHTML = "<h2>" + esc(VSP.t("teams.videos")) + "</h2>" + videosHtml(); });
    }
    var redraw = function () { if (location.hash === "#equip/" + arg) draw(); };
    VSP.on("favs", redraw);
    VSP.on("squads", redraw);
  } };
})();
