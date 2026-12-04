/*
 * 🏆 Tournaments (vsp-v58, app 01.60.06): tornejos/{id}, one public document each with the club teams taking part
 * (equips), the mini teams (grups: id, nom, equip, color, jugadors) and the matches (partits: id, data, hora, pista,
 * fase, grup, rival, sets_club, sets_rival, punts). Same model as the app's agenda/Tournaments.kt. Every match is also
 * an agenda match (js/agenda.js); the tournament has its card on its day and its page (#torneig/<id>).
 * Edited by the coaches of its teams, the board and admins (editors/, docs/firestore.rules).
 */
(function () {
  "use strict";
  var VSP = window.VSP, esc = VSP.esc;
  var COLORS = { verd: "#1e8c34", blau: "#1565c0", vermell: "#c62828", groc: "#f9a825", lila: "#6a1b9a", taronja: "#ef6c00", negre: "#212121", blanc: "#bdbdbd" };
  var EMOJI = { verd: "🟢", blau: "🔵", vermell: "🔴", groc: "🟡", lila: "🟣", taronja: "🟠", negre: "⚫", blanc: "⚪" };

  var T = VSP.tour = {
    COLORS: COLORS, EMOJI: EMOJI,
    list: function () { return (VSP.data && VSP.data.tornejos) || []; },
    byId: function (id) { return T.list().filter(function (t) { return String(t.id) === String(id); })[0] || null; },
    lastDay: function (t) { return t.fins && t.fins > t.data ? t.fins : t.data; },
    group: function (t, gid) { return (t.grups || []).filter(function (g) { return g.id === gid; })[0] || null; },
    played: function (m) { return typeof m.sets_club === "number" && typeof m.sets_rival === "number"; },
    /** Matches by day, time and court. Pure. */
    sorted: function (t) {
      return (t.partits || []).slice().sort(function (a, b) {
        var da = (a.data || t.data) + " " + (a.hora || "99:99"), db = (b.data || t.data) + " " + (b.hora || "99:99");
        return da < db ? -1 : da > db ? 1 : String(a.pista || "").localeCompare(String(b.pista || ""));
      });
    },
    /** The tournament's matches as agenda matches (same shape as js/agenda.js fromFriendly). Pure. */
    matches: function (t) {
      var out = [];
      (t.partits || []).forEach(function (m) {
        var g = T.group(t, m.grup); if (!g || !m.rival) return;
        var team = Number(g.equip) || Number((t.equips || [])[0]) || 0; if (!team) return;
        var has = T.played(m);
        out.push({ id: "t" + t.id + "-" + m.id, team: team, date: m.data || t.data, time: m.hora || null,
          home: "VOLEI SANTPEDOR " + String(g.nom || "").toUpperCase(), away: String(m.rival), homeIsClub: true, played: has,
          hs: has ? m.sets_club : 0, as: has ? m.sets_rival : 0,
          venue: [t.lloc, m.pista].filter(function (x) { return x; }).join(" · "), address: t.adreca || "", lat: null, lon: null,
          comp: "🏆 " + t.nom + (m.fase ? " · " + m.fase : ""), round: 0, friendly: true, tournament: String(t.id), points: m.punts || "" });
      });
      return out;
    },
    /** Ongoing or upcoming. Pure. */
    upcoming: function (list, today) { return list.filter(function (t) { return t.data && T.lastDay(t) >= today; }); },
    /** A tournament of one of [teams] (or of no team); everything when [teams] is empty. Pure. */
    relevant: function (t, teams) {
      if (!teams || !teams.length) return true;
      var eq = (t.equips || []).map(Number).concat((t.grups || []).map(function (g) { return Number(g.equip); }));
      return !eq.length || eq.some(function (x) { return teams.indexOf(x) >= 0; });
    },
    days: function (t) {
      var a = VSP.fmtDate(t.data), last = T.lastDay(t);
      return last !== t.data ? VSP.t("tor.days", a, VSP.fmtDate(last)) : a;
    },
    /** "10:00 – 18:00", "10:00", "– 18:00" or "" (horaFi, vsp-v59). Pure. */
    hours: function (t) { return t.hora && t.horaFi ? t.hora + " – " + t.horaFi : t.hora ? t.hora : t.horaFi ? "– " + t.horaFi : ""; },
    whenWhere: function (t) { return [VSP.pretty(T.days(t)), T.hours(t), t.lloc || ""].filter(function (x) { return x; }).join(" · "); },
    dot: function (c) { return '<span class="tdot" style="background:' + (COLORS[c] || COLORS.verd) + '"></span>'; },
    cardHtml: function (t) {
      return '<a class="tcard" href="#torneig/' + esc(t.id) + '" data-href="#torneig/' + esc(t.id) + '"><b>🏆 ' + esc(t.nom) + "</b>" +
        '<span class="meta">' + esc(T.whenWhere(t)) + "</span>" +
        '<span class="meta">' + (t.grups || []).slice(0, 8).map(function (g) { return T.dot(g.color); }).join("") + " " +
        esc(VSP.t("tor.counts", (t.grups || []).length, (t.partits || []).length)) + "</span></a>";
    },
    /** The schedule as a WhatsApp message (same as the app's TournamentText.share). Pure. */
    shareText: function (t) {
      var s = "🏆 " + t.nom + "\n" + T.whenWhere(t) + "\n" + (t.adreca ? "📍 " + t.adreca + "\n" : "");
      (t.grups || []).forEach(function (g) { s += "\n" + (EMOJI[g.color] || "•") + " " + g.nom + ((g.jugadors || []).length ? ": " + g.jugadors.join(", ") : ""); });
      var ms = T.sorted(t), day = "";
      if (ms.length) s += "\n\n" + VSP.t("tor.matches") + ":";
      ms.forEach(function (m) {
        var d = m.data || t.data, g = T.group(t, m.grup);
        if (T.lastDay(t) !== t.data && d !== day) { day = d; s += "\n" + VSP.pretty(VSP.fmtDate(d)) + ":"; }
        s += "\n" + (m.hora || "--:--") + " " + (m.pista ? "(" + m.pista + ") " : "") + (g ? (EMOJI[g.color] || "") + " " + g.nom : "") + " vs " + m.rival +
          (m.fase ? " · " + m.fase : "") + (T.played(m) ? " → " + m.sets_club + "-" + m.sets_rival + (m.punts ? " (" + m.punts + ")" : "") : "");
      });
      if (t.enllac) s += "\n\n🔗 " + t.enllac;
      return s + "\n#VoleiSantpedor";
    }
  };

  function matchRow(t, m) {
    var g = T.group(t, m.grup), res = "";
    if (T.played(m)) res = '<span class="score ' + (m.sets_club > m.sets_rival ? "win" : "loss") + '">' + esc(m.sets_club) + "-" + esc(m.sets_rival) + "</span>";
    var go = "#partit/t" + t.id + "-" + m.id;   // same id as T.matches (vsp-v60)
    return '<a class="match tmatch" href="' + esc(go) + '" data-href="' + esc(go) + '"><span class="t">' + esc(m.hora || "--:--") + "</span>" +
      '<span class="teams">' + (g ? T.dot(g.color) + "<b>" + esc(g.nom) + "</b>" : "") + " – " + esc(m.rival) + "</span>" + res +
      '<span class="info">' + [T.lastDay(t) !== t.data ? VSP.fmtDate(m.data || t.data) : "", m.pista || "", m.fase || "", m.punts || ""]
        .filter(function (x) { return x; }).map(esc).join(" · ") + "</span></a>";
  }

  VSP.pages.torneig = { tab: "agenda", render: function (id, el, title) {
    var t = T.byId(id);
    if (!t) { title(VSP.t("tor.title")); el.innerHTML = '<div class="empty">' + esc(VSP.t("tor.missing")) + "</div>"; return; }
    title("🏆 " + t.nom);
    var only = null, photo = null;
    var q = [t.lloc, t.adreca].filter(function (x) { return x; }).join(", "), maps = q ? VSP.directionsUrl(q) : null;
    function draw() {
      var ms = T.sorted(t).filter(function (m) { return !only || m.grup === only; });
      el.innerHTML = (t.foto ? '<div class="tphoto" id="tor-photo"></div>' : "") + '<section><div class="meta">' + esc(T.whenWhere(t)) + "</div>" +
        (t.adreca ? "<p>📍 " + esc(t.adreca) + "</p>" : "") +
        (t.organitzador ? '<p class="meta">' + esc(VSP.t("tor.organiser", t.organitzador)) + "</p>" : "") +
        ((t.equips || []).length ? '<p class="meta">🏐 ' + esc(t.equips.map(function (x) { return VSP.teamName(Number(x)); }).join(", ")) + "</p>" : "") +
        (t.notes ? '<p style="white-space:pre-wrap">' + esc(t.notes) + "</p>" : "") +
        '<div class="row">' + (maps ? '<a class="btn ghost small" href="' + esc(maps) + '" target="_blank" rel="noopener">' + esc(VSP.t("common.directions")) + "</a>" : "") +
        (/^https:\/\//.test(t.enllac || "") ? '<a class="btn ghost small" href="' + esc(t.enllac) + '" target="_blank" rel="noopener">' + esc(VSP.t("tor.link")) + "</a>" : "") +
        '<button class="btn ghost small" type="button" id="tor-share">' + esc(VSP.t("tor.share")) + "</button></div></section>" +
        ((t.grups || []).length ? "<section><h2>" + esc(VSP.t("tor.groups")) + "</h2>" + t.grups.map(function (g) {
          return '<button type="button" class="tgroup' + (only === g.id ? " on" : "") + '" data-g="' + esc(g.id) + '" aria-pressed="' + (only === g.id) + '">' +
            T.dot(g.color) + "<b>" + esc(g.nom) + '</b> <span class="meta">' + esc(VSP.teamName(Number(g.equip))) + "</span>" +
            ((g.jugadors || []).length ? '<span class="meta tplayers">' + esc(g.jugadors.join(", ")) + "</span>" : "") + "</button>";
        }).join("") + "</section>" : "") +
        "<section><h2>" + esc(VSP.t("tor.matches")) + (only ? ' <button class="linkbtn" type="button" id="tor-all">' + esc(VSP.t("tor.all")) + "</button>" : "") + "</h2>" +
        (ms.length ? ms.map(function (m) { return matchRow(t, m); }).join("") : '<div class="empty">' + esc(VSP.t("tor.no_matches")) + "</div>") + "</section>";
      VSP.each("[data-g]", function (b) { b.onclick = function () { var g = b.getAttribute("data-g"); only = only === g ? null : g; draw(); }; }, el);
      if (el.querySelector("#tor-all")) el.querySelector("#tor-all").onclick = function () { only = null; draw(); };
      // 📷 its photo or poster (fotos/{id}, as the gallery), loaded once
      var ph = el.querySelector("#tor-photo");
      if (ph && t.foto) {
        if (photo) ph.innerHTML = photo;
        else if (VSP.blob) VSP.blob("fotos/" + t.foto, "jpeg").then(function (j) {
          if (!j) return; photo = '<img alt="' + esc(VSP.t("tor.photo")) + '" src="data:image/jpeg;base64,' + j + '">';
          var p2 = el.querySelector("#tor-photo"); if (p2) p2.innerHTML = photo;
        }, function () {});
      }
      el.querySelector("#tor-share").onclick = function () {
        var text = T.shareText(t);
        if (navigator.share) navigator.share({ text: text }).catch(function () {});
        else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
      };
    }
    draw();
  } };
})();
