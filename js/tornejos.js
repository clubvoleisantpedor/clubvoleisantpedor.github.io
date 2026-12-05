/*
 * 🏆 Tournaments (vsp-v58, app 01.60.06): tornejos/{id}, one public document each with the club teams taking part
 * (equips), the mini teams (grups: id, nom, equip, color, jugadors) and the matches (partits: id, data, hora, pista,
 * fase, grup, rival, sets_club, sets_rival, punts). Same model as the app's agenda/Tournaments.kt. Every match is also
 * an agenda match (js/agenda.js); the tournament has its card on its day and its page (#torneig/<id>).
 * Edited by the coaches of its teams, the board and admins (editors/, docs/firestore.rules).
 */
(function () {
  "use strict";
  var VSP = window.VSP, esc = VSP.esc, $ = function (id) { return document.getElementById(id); };
  var COLORS = { verd: "#1e8c34", blau: "#1565c0", vermell: "#c62828", groc: "#f9a825", lila: "#6a1b9a", taronja: "#ef6c00", negre: "#212121", blanc: "#bdbdbd" };
  var EMOJI = { verd: "🟢", blau: "🔵", vermell: "🔴", groc: "🟡", lila: "🟣", taronja: "🟠", negre: "⚫", blanc: "⚪" };

  var T = VSP.tour = {
    COLORS: COLORS, EMOJI: EMOJI,
    list: function () { return (VSP.data && VSP.data.tornejos) || []; },
    byId: function (id) { return T.list().filter(function (t) { return String(t.id) === String(id); })[0] || null; },
    lastDay: function (t) { return t.fins && t.fins > t.data ? t.fins : t.data; },
    group: function (t, gid) { return (t.grups || []).filter(function (g) { return g.id === gid; })[0] || null; },
    /** vsp-v63: the rival is another of our mini teams (same name, case and accents apart). Pure. */
    rivalGroup: function (t, m) {
      var k = function (s) { return String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " "); };
      var r = k(m.rival); if (!r) return null;
      return (t.grups || []).filter(function (g) { return g.id !== m.grup && k(g.nom) === r; })[0] || null;
    },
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
          home: "VOLEI SANTPEDOR " + String(g.nom || "").toUpperCase(), away: (T.rivalGroup(t, m) ? "VOLEI SANTPEDOR " + String(T.rivalGroup(t, m).nom).toUpperCase() : String(m.rival)), homeIsClub: true, played: has,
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
    // ✋ sign-ups (tornejos/{id}/inscripcions/{uid}_{n}; app: TournamentLogic, 01.60.10)
    key: function (s) { return String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " "); },
    signupOpen: function (t, today) { return !!t.inscripcio && (!t.inscripcioFins || today <= t.inscripcioFins) && today <= T.lastDay(t); },
    groupFor: function (t, s) {
      return T.group(t, s.grup) || (s.nouGrup ? (t.grups || []).filter(function (g) { return T.key(g.nom) === T.key(s.nouGrup); })[0] || null : null);
    },
    /** New teams proposed by the sign-ups: [[name, [signups]]]. Pure. */
    proposed: function (t, list) {
      var by = {}, order = [];
      list.filter(function (s) { return !T.groupFor(t, s) && s.nouGrup; }).sort(function (a, b) { return String(a.creat).localeCompare(String(b.creat)); })
        .forEach(function (s) { var k = T.key(s.nouGrup); if (!by[k]) { by[k] = [s.nouGrup, []]; order.push(k); } by[k][1].push(s); });
      return order.map(function (k) { return by[k]; });
    },
    freeSlot: function (uid, ids) { for (var n = 0; n < 6; n++) { if (ids.indexOf(uid + "_" + n) < 0) return uid + "_" + n; } return null; },
    /** The schedule as a WhatsApp message (same as the app's TournamentText.share). Pure. */
    shareText: function (t) {
      var s = "🏆 " + t.nom + "\n" + T.whenWhere(t) + "\n" + (t.adreca ? "📍 " + t.adreca + "\n" : "");
      (t.grups || []).forEach(function (g) { s += "\n" + (EMOJI[g.color] || "•") + " " + g.nom + ((g.jugadors || []).length ? ": " + g.jugadors.join(", ") : ""); });
      var ms = T.sorted(t), day = "";
      if (ms.length) s += "\n\n" + VSP.t("tor.matches") + ":";
      ms.forEach(function (m) {
        var d = m.data || t.data, g = T.group(t, m.grup);
        if (T.lastDay(t) !== t.data && d !== day) { day = d; s += "\n" + VSP.pretty(VSP.fmtDate(d)) + ":"; }
        s += "\n" + (m.hora || "--:--") + " " + (m.pista ? "(" + m.pista + ") " : "") + (g ? (EMOJI[g.color] || "") + " " + g.nom + " vs " : "⏳ ") + (T.rivalGroup(t, m) ? (EMOJI[T.rivalGroup(t, m).color] || "") + " " : "") + m.rival +
          (m.fase ? " · " + m.fase : "") + (T.played(m) ? " → " + m.sets_club + "-" + m.sets_rival + (m.punts ? " (" + m.punts + ")" : "") : "");
      });
      if (t.enllac) s += "\n\n🔗 " + t.enllac;
      return s + "\n#VoleiSantpedor";
    }
  };

  function matchRow(t, m) {
    var g = T.group(t, m.grup), rg = T.rivalGroup(t, m), res = "";
    if (T.played(m)) res = '<span class="score ' + (m.sets_club > m.sets_rival ? "win" : "loss") + '">' + esc(m.sets_club) + "-" + esc(m.sets_rival) + "</span>";
    // vsp-v63: teams not known yet (a final…): the schedule anyway
    if (!g) return '<div class="match tmatch"><span class="t">' + esc(m.hora || "--:--") + '</span><span class="teams"><b>⏳ ' + esc(m.rival) + '</b> · ' + esc(VSP.t("tor.tbd")) + "</span>" +
      '<span class="info">' + [m.pista || "", m.fase || ""].filter(function (x) { return x; }).map(esc).join(" · ") + "</span></div>";
    var go = "#partit/t" + t.id + "-" + m.id;   // same id as T.matches (vsp-v60)
    return '<a class="match tmatch" href="' + esc(go) + '" data-href="' + esc(go) + '"><span class="t">' + esc(m.hora || "--:--") + "</span>" +
      '<span class="teams">' + (g ? T.dot(g.color) + "<b>" + esc(g.nom) + "</b>" : "") + " – " + (rg ? T.dot(rg.color) + "<b>" + esc(rg.nom) + "</b>" : esc(m.rival)) + "</span>" + res +
      '<span class="info">' + [T.lastDay(t) !== t.data ? VSP.fmtDate(m.data || t.data) : "", m.pista || "", m.fase || "", m.punts || ""]
        .filter(function (x) { return x; }).map(esc).join(" · ") + "</span></a>";
  }

  VSP.pages.torneig = { tab: "agenda", render: function (id, el, title) {
    var t = T.byId(id);
    if (!t) { title(VSP.t("tor.title")); el.innerHTML = '<div class="empty">' + esc(VSP.t("tor.missing")) + "</div>"; return; }
    title("🏆 " + t.nom);
    var only = null, photo = null, signups = [], signing = false, err = "";
    var path = "tornejos/" + t.id + "/inscripcions";
    function loadSignups() {
      return VSP.token().then(function () { return VSP.fs.list(path); }).then(function (l) { signups = l || []; draw(); }, function () {});
    }
    function chips(list) {
      var me = VSP.uid ? VSP.uid() : "";
      return list.length ? '<span class="meta tplayers">' + list.map(function (s) {
        return "⏳ " + esc(s.jugador) + (s.autor === me ? ' <button type="button" class="linkbtn" data-sdel="' + esc(s.id) + '" aria-label="' + esc(VSP.t("tor.sign_del")) + '">✕</button>' : "");
      }).join(" · ") + "</span>" : "";
    }
    function signupHtml() {
      var open = T.signupOpen(t, VSP.today());
      if (!open && !signups.length) return "";
      var h = "<section><h2>✋ " + esc(VSP.t(open ? "tor.sign_open" : "tor.sign_closed")) + (open && t.inscripcioFins ? ' <span class="meta">' + esc(VSP.t("tor.sign_until", VSP.fmtDate(t.inscripcioFins))) + "</span>" : "") + "</h2>" +
        (open ? '<p class="meta">' + esc(VSP.t("tor.sign_text")) + "</p>" : "") +
        (signups.length ? '<p class="meta">' + esc(VSP.t("tor.sign_count", signups.length)) + "</p>" : "");
      if (open && !signing) h += '<button class="btn primary small" type="button" id="tor-sign">' + esc(VSP.t("tor.sign_btn")) + "</button>";
      if (open && signing) {
        var teams = VSP.member ? VSP.member.approved() : [];
        if (!teams.length) h += '<p>' + esc(VSP.t("tor.sign_need_team")) + ' <a href="#meu-equip" data-href="#meu-equip">' + esc(VSP.t("idx.c_team")) + "</a></p>";
        else {
          var names = []; var pl = VSP.member.players(); Object.keys(pl).forEach(function (k) { (pl[k] || []).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
          var prop = T.proposed(t, signups).map(function (p) { return p[0]; });
          h += '<div class="form"><label>' + esc(VSP.t("tor.sign_player")) + '<input id="ts-player" maxlength="40" list="ts-names" value="' + esc(names[0] || "") + '"></label>' +
            '<datalist id="ts-names">' + names.map(function (n) { return '<option value="' + esc(n) + '">'; }).join("") + "</datalist>" +
            "<label>" + esc(VSP.t("tor.sign_team")) + '<select id="ts-team">' + teams.map(function (x) { return '<option value="' + x + '">' + esc(VSP.teamName(x)) + "</option>"; }).join("") + "</select></label>" +
            "<label>" + esc(VSP.t("tor.sign_which")) + '<select id="ts-group">' +
            (t.grups || []).map(function (g) { return '<option value="g:' + esc(g.id) + '">' + esc((EMOJI[g.color] || "") + " " + g.nom) + "</option>"; }).join("") +
            prop.map(function (n) { return '<option value="n:' + esc(n) + '">🆕 ' + esc(n) + "</option>"; }).join("") +
            '<option value="new">' + esc(VSP.t("tor.sign_new")) + "</option></select></label>" +
            '<label id="ts-newl" hidden>' + esc(VSP.t("tor.sign_new_name")) + '<input id="ts-new" maxlength="40"></label>' +
            '<div class="err" role="alert">' + esc(err) + "</div>" +
            '<div class="row"><button class="btn primary small" type="button" id="ts-send">' + esc(VSP.t("tor.sign_send")) + "</button>" +
            '<button class="btn ghost small" type="button" id="ts-cancel">' + esc(VSP.t("common.cancel")) + "</button></div></div>";
        }
      }
      return h + "</section>";
    }
    function send() {
      var player = $("ts-player").value.trim(), team = Number($("ts-team").value), g = $("ts-group").value;
      var doc = { jugador: player.slice(0, 40), equip: team, autor: VSP.uid(), creat: new Date().toISOString() };
      if (g === "new") doc.nouGrup = $("ts-new").value.trim().slice(0, 40); else if (g.indexOf("n:") === 0) doc.nouGrup = g.slice(2); else doc.grup = g.slice(2);
      if (player.length < 2) { err = VSP.t("tor.sign_err_player"); draw(); return; }
      if (doc.nouGrup !== undefined && doc.nouGrup.length < 2) { err = VSP.t("tor.sign_err_team"); draw(); return; }
      VSP.token().then(function () {
        var me = VSP.uid(), slot = T.freeSlot(me, signups.map(function (s) { return s.id; }).filter(function (i) { return i.indexOf(me + "_") === 0; }));
        if (!slot) throw { full: true };
        doc.autor = me;
        return VSP.fs.set(path + "/" + slot, doc);
      }).then(function () { signing = false; err = ""; VSP.toast(VSP.t("tor.sign_done")); loadSignups(); },
        function (e) { err = e && e.full ? VSP.t("tor.sign_full") : VSP.errText(e); draw(); });
    }
    var q = [t.lloc, t.adreca].filter(function (x) { return x; }).join(", "), maps = q ? VSP.directionsUrl(q) : null;
    function draw() {
      var ms = T.sorted(t).filter(function (m) { return !only || m.grup === only || (T.rivalGroup(t, m) || {}).id === only; });
      el.innerHTML = (t.foto ? '<div class="tphoto" id="tor-photo"></div>' : "") + '<section><div class="meta">' + esc(T.whenWhere(t)) + "</div>" +
        (t.adreca ? "<p>📍 " + esc(t.adreca) + "</p>" : "") +
        (t.organitzador ? '<p class="meta">' + esc(VSP.t("tor.organiser", t.organitzador)) + "</p>" : "") +
        ((t.equips || []).length ? '<p class="meta">🏐 ' + esc(t.equips.map(function (x) { return VSP.teamName(Number(x)); }).join(", ")) + "</p>" : "") +
        (t.notes ? '<p style="white-space:pre-wrap">' + esc(t.notes) + "</p>" : "") +
        '<div class="row">' + (maps ? '<a class="btn ghost small" href="' + esc(maps) + '" target="_blank" rel="noopener">' + esc(VSP.t("common.directions")) + "</a>" : "") +
        (/^https:\/\//.test(t.enllac || "") ? '<a class="btn ghost small" href="' + esc(t.enllac) + '" target="_blank" rel="noopener">' + esc(VSP.t("tor.link")) + "</a>" : "") +
        '<button class="btn ghost small" type="button" id="tor-share">' + esc(VSP.t("tor.share")) + "</button></div></section>" +
        signupHtml() +
        ((t.grups || []).length ? "<section><h2>" + esc(VSP.t("tor.groups")) + "</h2>" + t.grups.map(function (g) {
          return '<button type="button" class="tgroup' + (only === g.id ? " on" : "") + '" data-g="' + esc(g.id) + '" aria-pressed="' + (only === g.id) + '">' +
            T.dot(g.color) + "<b>" + esc(g.nom) + '</b> <span class="meta">' + esc(VSP.teamName(Number(g.equip))) + "</span>" +
            ((g.jugadors || []).length ? '<span class="meta tplayers">' + esc(g.jugadors.join(", ")) + "</span>" : "") + "</button>" +
            chips(signups.filter(function (s) { var x = T.groupFor(t, s); return x && x.id === g.id; }));
        }).join("") + "</section>" : "") +
        (T.proposed(t, signups).length ? "<section><h2>" + esc(VSP.t("tor.proposed")) + "</h2>" + T.proposed(t, signups).map(function (p) {
          return '<div class="tgroup"><b>🆕 ' + esc(p[0]) + "</b>" + chips(p[1]) + "</div>";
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
      if (el.querySelector("#tor-sign")) el.querySelector("#tor-sign").onclick = function () { signing = true; err = ""; draw(); };
      if (el.querySelector("#ts-cancel")) el.querySelector("#ts-cancel").onclick = function () { signing = false; draw(); };
      if (el.querySelector("#ts-send")) el.querySelector("#ts-send").onclick = send;
      if (el.querySelector("#ts-group")) el.querySelector("#ts-group").onchange = function () { el.querySelector("#ts-newl").hidden = this.value !== "new"; };
      VSP.each("[data-sdel]", function (b) {
        b.onclick = function (ev) { ev.stopPropagation(); VSP.token().then(function () { return VSP.fs.del(path + "/" + b.getAttribute("data-sdel")); }).then(loadSignups, function (e) { VSP.toast(VSP.errText(e)); }); };
      }, el);
      el.querySelector("#tor-share").onclick = function () {
        var text = T.shareText(t);
        if (navigator.share) navigator.share({ text: text }).catch(function () {});
        else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
      };
    }
    draw();
    loadSignups();
  } };
})();
