/**
 * 🙋 vsp-v117 What the app got in 02.00.02–02.00.06, on the web:
 *  - «Qui porta el marcador?» (voluntaris/{match}/qui/{uid}_{rol}): on the match page and in the scoreboard page, ★ first;
 *  - «No vindré» to the next training of a team this browser is an approved member of (equips/{t}/absencies/{day}_{uid});
 *  - volunteer shifts of a tournament (tornejos/{id}/torns/{uid}_{rol});
 *  - the club's sponsors page (#patrocinadors, patrocinadors/{id});
 *  - «Demana treure aquesta foto» in the photo viewer (fotos_treure/{uid}_{photo});
 *  - the answers to my proposed photos (fotos_respostes, owner = me).
 * No names anywhere: counts and «me». The same Firestore rules as the app (docs/firestore.rules).
 */
(function () {
  var esc = VSP.esc;
  function T() { return VSP.t.apply(null, arguments); }
  function expires(iso) { return VSP.ts(new Date(Date.parse(VSP.addDays(iso, 2) + "T00:00:00")).toISOString()); }
  function rolesHtml(roles, counts, mine, label, attr) {
    return roles.map(function (r) {
      var n = counts[r] || 0, on = mine.indexOf(r) >= 0;
      return '<button type="button" class="chip' + (on ? " on" : "") + '" ' + attr + '="' + r + '" aria-pressed="' + on + '">' +
        esc(label(r)) + " · " + esc(n ? String(n) : T("vol.nobody")) + "</button>";
    }).join(" ");
  }

  // ---------------------------------------------------------------- 🙋 who keeps the score / films it
  VSP.VOL_ROLES = ["marcador", "video"];
  /** Pure: tested. Documents → counts per role and my roles. */
  VSP.volState = function (docs, uid, roles) {
    var c = {}, mine = [];
    (roles || VSP.VOL_ROLES).forEach(function (r) { c[r] = 0; });
    (docs || []).forEach(function (d) { if (c[d.rol] === undefined) return; c[d.rol]++; if (uid && d.owner === uid && mine.indexOf(d.rol) < 0) mine.push(d.rol); });
    return { counts: c, mine: mine };
  };
  /** Pure: tested. The coming matches → my ★ teams' first, the rest apart (no ★: the first 3, the rest apart). */
  VSP.volSplit = function (list, favs) {
    if (!favs.length) return { mine: list.slice(0, 3), others: list.slice(3) };
    return { mine: list.filter(function (m) { return favs.indexOf(m.team) >= 0; }), others: list.filter(function (m) { return favs.indexOf(m.team) < 0; }) };
  };
  VSP.volunteersBox = function (m, box) {
    if (!box || !m || m.played || m.tournament || !(Number(m.id) > 0)) return;
    var path = "voluntaris/" + m.id + "/qui", st = null, busy = false;
    function label(r) { return T(r === "marcador" ? "vol.score" : "vol.video"); }
    function draw() {
      if (!st) { box.innerHTML = '<span class="meta">' + esc(T("common.loading")) + "</span>"; return; }
      box.innerHTML = rolesHtml(VSP.VOL_ROLES, st.counts, st.mine, label, "data-vol");
      VSP.each("[data-vol]", function (b) {
        b.onclick = function () {
          if (busy) return; busy = true;
          var r = b.getAttribute("data-vol"), on = st.mine.indexOf(r) < 0, p = path + "/" + VSP.uid() + "_" + r;
          VSP.token().then(function () {
            return on ? VSP.fs.set(p, { rol: r, owner: VSP.uid(), equip: m.team, expira: expires(m.date) }) : VSP.fs.del(p);
          }).then(load, function (e) { busy = false; VSP.toast(VSP.errText(e)); });
        };
      }, box);
    }
    function load() {
      busy = false;
      return VSP.token().then(function () { return VSP.fs.list(path); }).then(function (l) { st = VSP.volState(l, VSP.uid()); draw(); },
        function () { box.innerHTML = '<span class="meta">' + esc(T("vol.unavailable")) + "</span>"; });
    }
    draw(); load();
  };
  /** The scoreboard page: the coming two weeks, ★ first; the rest folded (read only when opened). */
  VSP.volunteersList = function (sec) {
    if (!sec || !VSP.matches) return;
    var t = VSP.today(), end = VSP.addDays(t, 14);
    var list = VSP.matches.filter(function (m) { return !m.played && !m.tournament && m.date > t && m.date <= end && Number(m.id) > 0; })
      .sort(function (a, b) { return (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")); });
    if (!list.length) { sec.hidden = true; return; }
    var s = VSP.volSplit(list, VSP.favs());
    function row(m) {
      return '<div class="volrow"><div><b>' + (VSP.isFav(m.team) ? "★ " : "") + esc(VSP.fmtDate(m.date) + (m.time ? " · " + m.time : "")) + "</b> · " +
        esc(VSP.teamName(m.team)) + ' <span class="meta">' + esc(T("home.next_vs", VSP.niceTeam(VSP.rival(m)))) + '</span></div><div class="chips" data-volbox="' + esc(m.id) + '"></div></div>';
    }
    sec.hidden = false;
    sec.innerHTML = "<h2>" + esc(T("vol.title")) + "</h2>" + s.mine.map(row).join("") +
      (s.others.length ? '<details id="vol-more"><summary>' + esc(T("vol.others", s.others.length)) + "</summary>" + s.others.map(row).join("") + "</details>" : "");
    function fill(root) { VSP.each("[data-volbox]", function (b) { if (!b.firstChild) VSP.volunteersBox(VSP.matchById[b.getAttribute("data-volbox")], b); }, root); }
    s.mine.forEach(function (m) { var b = sec.querySelector('[data-volbox="' + m.id + '"]'); if (b) VSP.volunteersBox(m, b); });
    var more = sec.querySelector("#vol-more");
    if (more) more.addEventListener("toggle", function () { if (more.open) fill(more); });
  };

  // ---------------------------------------------------------------- 🙋 «No vindré»
  VSP.ABSENCE_REASONS = ["malalt", "examen", "viatge", "altre"];
  /** Pure: tested. The teams of this browser that get the line: approved and with a next training. */
  VSP.absenceTeams = function (approved, trainings, now) {
    return (approved || []).map(function (t) { var tr = VSP.nextTrainingOf(trainings[t], now); return tr ? { team: t, date: tr.date, s: tr.s } : null; })
      .filter(Boolean);
  };
  VSP.absenceBlock = function (box) {
    if (!box || !VSP.member || !VSP.nextTrainingOf) return;
    var n = new Date(), now = VSP.today() + "T" + VSP.pad(n.getHours()) + ":" + VSP.pad(n.getMinutes());
    var list = VSP.absenceTeams(VSP.member.approved(), VSP.trainings || {}, now);
    if (!list.length) { box.innerHTML = ""; return; }
    box.innerHTML = list.map(function (x, i) {
      return '<div class="absrow" data-abs="' + i + '"><span>🙋 <b>' + esc(VSP.teamName(x.team)) + "</b> · " +
        esc((VSP.relDay(x.date, VSP.today()) || VSP.fmtDate(x.date)) + " · " + x.s.inici) + '</span> <span class="abs-act meta">' + esc(T("common.loading")) + "</span></div>";
    }).join("");
    list.forEach(function (x, i) {
      var row = box.querySelector('[data-abs="' + i + '"] .abs-act'), path = "equips/" + x.team + "/absencies/" + x.date + "_" + VSP.uid(), mine = null;
      function draw(asking) {
        if (asking) {
          row.innerHTML = '<span class="chips">' + VSP.ABSENCE_REASONS.map(function (r) {
            return '<button type="button" class="chip" data-r="' + r + '">' + esc(T("abs." + r)) + "</button>";
          }).join(" ") + ' <button type="button" class="chip" data-r="">' + esc(T("abs.no_reason")) + "</button></span>";
          VSP.each("[data-r]", function (b) {
            b.onclick = function () {
              VSP.token().then(function () {
                return VSP.fs.set(path, { owner: VSP.uid(), dia: x.date, motiu: b.getAttribute("data-r"), expira: expires(x.date) });
              }).then(function () { mine = b.getAttribute("data-r"); draw(); }, function (e) { VSP.toast(VSP.errText(e)); });
            };
          }, row);
          return;
        }
        row.innerHTML = mine === null ? '<button type="button" class="btn ghost small" data-no>' + esc(T("abs.wont")) + "</button>" :
          "✅ " + esc(T("abs.said")) + ' <button type="button" class="linkbtn" data-undo>' + esc(T("abs.undo")) + "</button>";
        var no = row.querySelector("[data-no]"), undo = row.querySelector("[data-undo]");
        if (no) no.onclick = function () { draw(true); };
        if (undo) undo.onclick = function () { VSP.fs.del(path).then(function () { mine = null; draw(); }, function (e) { VSP.toast(VSP.errText(e)); }); };
      }
      VSP.token().then(function () { return VSP.fs.get(path); }).then(function (d) { mine = d ? (d.motiu || "") : null; draw(); },
        function () { mine = null; draw(); });
    });
  };

  // ---------------------------------------------------------------- 🙋 tournament shifts
  VSP.SHIFT_ROLES = ["barra", "taula", "cotxes", "muntatge"];
  VSP.shiftsBox = function (t, sec) {
    if (!sec || !t) return;
    var last = t.fins && t.fins > t.data ? t.fins : t.data;
    if (!last || last < VSP.today()) { sec.hidden = true; return; }
    var path = "tornejos/" + t.id + "/torns", st = null, busy = false;
    function label(r) { return T("shift." + r); }
    function draw() {
      sec.hidden = false;
      sec.innerHTML = "<h2>" + esc(T("shift.title")) + '</h2><p class="meta">' + esc(T("shift.sub")) + '</p><div class="chips">' +
        (st ? rolesHtml(VSP.SHIFT_ROLES, st.counts, st.mine, label, "data-shift") : esc(T("common.loading"))) + "</div>";
      VSP.each("[data-shift]", function (b) {
        b.onclick = function () {
          if (busy) return; busy = true;
          var r = b.getAttribute("data-shift"), on = st.mine.indexOf(r) < 0, p = path + "/" + VSP.uid() + "_" + r;
          VSP.token().then(function () { return on ? VSP.fs.set(p, { rol: r, owner: VSP.uid(), expira: expires(last) }) : VSP.fs.del(p); })
            .then(load, function (e) { busy = false; VSP.toast(VSP.errText(e)); });
        };
      }, sec);
    }
    function load() {
      busy = false;
      return VSP.token().then(function () { return VSP.fs.list(path); }).then(function (l) { st = VSP.volState(l, VSP.uid(), VSP.SHIFT_ROLES); draw(); },
        function () { sec.hidden = true; });
    }
    draw(); load();
  };

  // ---------------------------------------------------------------- 🤝 sponsors
  /** Pure: tested. Named ones only, by «ordre» then name; only https links. */
  VSP.sponsorList = function (docs) {
    return (docs || []).filter(function (d) { return d.nom; }).map(function (d) {
      return { id: d.id, nom: d.nom, web: VSP.safeUrl(d.web) || "", logo: /^[A-Za-z0-9+/=]+$/.test(d.logo || "") ? d.logo : "", ordre: Number(d.ordre === undefined ? 99 : d.ordre) };
    }).sort(function (a, b) { return a.ordre - b.ordre || a.nom.toLowerCase().localeCompare(b.nom.toLowerCase()); });
  };
  VSP.pages.patrocinadors = { tab: "club", render: function (arg, el, title) {
    title("💼 " + T("sp.title"));
    el.innerHTML = '<div class="empty">' + esc(T("common.loading")) + "</div>";
    VSP.token().then(function () { return VSP.fs.list("patrocinadors"); }).then(function (l) {
      var list = VSP.sponsorList(l);
      el.innerHTML = list.length ? "<section><p>" + esc(T("sp.intro")) + '</p><div class="sponsors">' + list.map(function (s) {
        var inner = (s.logo ? '<img alt="" src="data:image/webp;base64,' + esc(s.logo) + '">' : '<span class="sp-emoji" aria-hidden="true">🤝</span>') + "<b>" + esc(s.nom) + "</b>";
        return s.web ? '<a class="sponsor" href="' + esc(s.web) + '" target="_blank" rel="noopener">' + inner + "</a>" : '<div class="sponsor">' + inner + "</div>";
      }).join("") + "</div></section>" : '<div class="empty">🤝<br>' + esc(T("sp.empty")) + "</div>";
    }, function () { el.innerHTML = '<div class="empty">' + esc(T("sp.failed")) + "</div>"; });
  } };

  // ---------------------------------------------------------------- 🙈 ask to remove a photo
  VSP.REMOVAL_REASONS = ["surto", "menor", "lletja", "altre"];
  /** Pure: tested. The document id: my uid + the photo's own id, only safe characters. */
  VSP.removalId = function (uid, photo) { return uid + "_" + String(photo || "").split("/").pop().replace(/[^A-Za-z0-9_-]/g, "").slice(-60); };
  /** Shown inside the photo viewer: the reasons, then «sent». */
  VSP.askRemoval = function (holder, photo, album) {
    holder.innerHTML = '<div class="lb-rm-box"><b>' + esc(T("rm.title")) + "</b><span>" + esc(T("rm.text")) + "</span><div>" + VSP.REMOVAL_REASONS.map(function (r) {
      return '<button type="button" class="chip" data-rr="' + r + '">' + esc(T("rm." + r)) + "</button>";
    }).join(" ") + "</div></div>";
    VSP.each("[data-rr]", function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        VSP.token().then(function () {
          return VSP.fs.set("fotos_treure/" + VSP.removalId(VSP.uid(), photo), { owner: VSP.uid(), foto: String(photo).split("/").pop().slice(-80),
            album: String(album || "").slice(0, 80), motiu: b.getAttribute("data-rr"), creat: new Date().toISOString() });
        }).then(function () { holder.innerHTML = ""; VSP.toast(T("rm.sent")); }, function (e) { VSP.toast(VSP.errText(e)); });
      };
    }, holder);
  };

  // ---------------------------------------------------------------- 📷 answers to my proposed photos
  VSP.photoAnswers = function (box) {
    if (!box) return;
    VSP.token().then(function () {
      return VSP.fs.query({ from: [{ collectionId: "fotos_respostes" }],
        where: { fieldFilter: { field: { fieldPath: "owner" }, op: "EQUAL", value: { stringValue: VSP.uid() } } }, limit: 30 });
    }).then(function (l) {
      if (!l.length) { box.innerHTML = ""; return; }
      l.sort(function (a, b) { return String(b.created || "").localeCompare(String(a.created || "")); });
      box.innerHTML = "<section><h2>" + esc(T("pa.title")) + "</h2>" + l.map(function (a) {
        var ok = a.estat === "publicada";
        return '<div class="answer">' + (a.thumb ? '<img alt="" src="data:image/jpeg;base64,' + esc(a.thumb) + '">' : "") + "<div>" +
          "<b>" + esc(ok ? T("pa.published", a.album || T("gal.title")) : T("pa.rejected")) + "</b>" +
          (!ok && a.motiu ? '<span class="meta">' + esc(T("pa.r_" + a.motiu)) + "</span>" : "") +
          (a.text ? '<span class="meta">💬 ' + esc(a.text) + "</span>" : "") +
          '<span class="row">' + (ok && a.albumId ? '<a class="btn ghost small" href="#album/fs-' + esc(a.albumId) + '" data-href="#album/fs-' + esc(a.albumId) + '">' + esc(T("gal.photos")) + "</a>" : "") +
          '<button type="button" class="btn ghost small" data-pa="' + esc(a.id) + '">' + esc(T("pa.ok")) + "</button></span></div></div>";
      }).join("") + "</section>";
      VSP.each("[data-pa]", function (b) {
        b.onclick = function () { VSP.fs.del("fotos_respostes/" + b.getAttribute("data-pa")).then(function () { VSP.photoAnswers(box); }, function (e) { VSP.toast(VSP.errText(e)); }); };
      }, box);
    }, function () { box.innerHTML = ""; });
  };

  // ---------------------------------------------------------------- 📋 paste a follow code
  /** Pure: tested. The match code inside pasted text, or null. */
  VSP.codeIn = function (s) { var m = /vsp-[a-z0-9]{6,32}/.exec(String(s || "").toLowerCase()); return m ? m[0] : null; };

  // ---------------------------------------------------------------- 📺 YouTube (app 02.00.07)
  /** Pure: tested. «@club», «UC…» or a youtube.com address → the channel's page, or null. */
  VSP.channelUrl = function (c) {
    c = String(c || "").trim().replace(/\/+$/, "").replace(/\/live$/, "");
    if (/^@[A-Za-z0-9._-]{3,40}$/.test(c)) return "https://www.youtube.com/" + c;
    if (/^UC[A-Za-z0-9_-]{22}$/.test(c)) return "https://www.youtube.com/channel/" + c;
    if (/^https:\/\/(www\.|m\.)?youtube\.com\/(@[A-Za-z0-9._-]{3,40}|channel\/UC[A-Za-z0-9_-]{22}|c\/[A-Za-z0-9._-]{2,60})$/.test(c)) return c.replace("://m.", "://www.");
    return null;
  };
  /** Pure: tested. Only a playlist address is kept. */
  VSP.playlistUrl = function (u) { var m = /[?&]list=([A-Za-z0-9_-]{10,80})/.exec(String(u || "")); return m && /^https:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//.test(u) ? "https://www.youtube.com/playlist?list=" + m[1] : null; };
  /** The team's playlist, when this browser may read it (approved member). Promise of url or null. */
  VSP.teamPlaylist = function (team) {
    return VSP.token().then(function () { return VSP.fs.get("equips/" + team + "/video/llista"); }).then(function (d) { return d ? VSP.playlistUrl(d.url) : null; }, function () { return null; });
  };
  VSP.pages.youtube = { tab: "club", render: function (arg, el, title) {
    title("📺 " + T("yt.title"));
    var mine = VSP.member ? VSP.member.approved() : [];
    el.innerHTML = '<section><h2>📺 ' + esc(T("yt.channel")) + '</h2><p class="meta">' + esc(T("yt.channel_sub")) + '</p><div id="yt-ch">' + esc(T("common.loading")) + "</div></section>" +
      "<section><h2>🎬 " + esc(T("yt.teams")) + '</h2><div id="yt-teams">' + (mine.length ? esc(T("common.loading")) : '<p class="meta">' + esc(T("yt.teams_none")) + "</p>") + "</div></section>" +
      '<p class="meta">🔒 ' + esc(T("yt.private")) + "</p>";
    VSP.token().then(function () { return VSP.fs.get("config/youtube"); }).then(function (d) {
      var u = d && VSP.channelUrl(d.canal);
      el.querySelector("#yt-ch").innerHTML = u ? '<a class="btn primary" href="' + esc(u) + '" target="_blank" rel="noopener">▶️ ' + esc(T("yt.open")) + "</a>" : '<p class="meta">' + esc(T("yt.no_channel")) + "</p>";
    }, function () { el.querySelector("#yt-ch").innerHTML = '<p class="meta">' + esc(T("yt.no_channel")) + "</p>"; });
    if (mine.length) Promise.all(mine.map(function (t) { return VSP.teamPlaylist(t).then(function (u) { return u ? { team: t, url: u } : null; }); })).then(function (l) {
      l = l.filter(Boolean);
      el.querySelector("#yt-teams").innerHTML = l.length ? l.map(function (x) {
        return '<a class="linkrow" href="' + esc(x.url) + '" target="_blank" rel="noopener"><span><b>🎬 ' + esc(VSP.teamName(x.team)) + '</b><span class="meta">' + esc(T("yt.list")) + '</span></span><span aria-hidden="true">›</span></a>';
      }).join("") : '<p class="meta">' + esc(T("yt.teams_empty")) + "</p>";
    });
  } };
})();
