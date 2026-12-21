/* Start-up: theme, tabs, install hint, data loading and first render. */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$;

  // theme
  var saved = VSP.store("theme"); if (saved) document.documentElement.setAttribute("data-theme", saved);
  // the button shows what it switches to: 🌙 (go dark) in the light theme, ☀️ (go light) in the dark one
  function isDark() {
    var cur = document.documentElement.getAttribute("data-theme");
    return cur ? cur === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function paintTheme() {
    var b = $("theme"), dark = isDark();
    // the iPhone's status bar (theme-color) follows the theme chosen here, not only the device's
    var forced = document.documentElement.getAttribute("data-theme");
    VSP.each('meta[name="theme-color"]', function (m) {
      if (!m.getAttribute("data-media")) m.setAttribute("data-media", m.getAttribute("media") || "");
      if (forced) { m.setAttribute("content", forced === "dark" ? "#101214" : "#f6f7f8"); m.removeAttribute("media"); }
      else { m.setAttribute("media", m.getAttribute("data-media")); m.setAttribute("content", /dark/.test(m.getAttribute("data-media")) ? "#101214" : "#f6f7f8"); }
    });
    b.textContent = dark ? "☀️" : "🌙";
    b.title = VSP.t(dark ? "main.to_light" : "main.to_dark");
    b.setAttribute("aria-label", b.title);
  }
  /** "auto" (follows the device: nothing stored), "light" or "dark". */
  VSP.themeMode = function () { var t = VSP.store("theme"); return t === "light" || t === "dark" ? t : "auto"; };
  VSP.setTheme = function (mode) {
    if (mode === "light" || mode === "dark") { document.documentElement.setAttribute("data-theme", mode); VSP.store("theme", mode); }
    else { document.documentElement.removeAttribute("data-theme"); VSP.store("theme", null); }
    paintTheme();
    VSP.emit("theme", VSP.themeMode());
  };
  $("theme").onclick = function () { VSP.setTheme(isDark() ? "light" : "dark"); };
  paintTheme();
  if (window.matchMedia) { var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", paintTheme); }
  $("prefs-btn").onclick = function () { if (location.hash === "#preferencies") VSP.route(); else VSP.go("#preferencies"); };
  $("year").textContent = new Date().getFullYear();

  // the header shrinks to the crest, the name and the buttons once the page scrolls (two thresholds: the
  // header's own change of height must not flip it back)
  var hero = document.querySelector("header.hero"), shrunk = false;
  function onScroll() { var y = window.scrollY, s = shrunk ? y > 10 : y > 80; if (s !== shrunk) { shrunk = s; hero.classList.toggle("scrolled", s); } }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // tabs
  VSP.each("nav.tabs button", function (b) {
    b.onclick = function () { var t = b.getAttribute("data-go"); if (location.hash === "#" + t) VSP.route(); else location.hash = t; };
  });

  // iPhone: install hint; Android-only parts hidden on iOS
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var standalone = window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  VSP.isIOS = ios;
  // 📲 vsp-v62: iPhone in a Safari tab (also an icon added with «Obre com a app web» off): its data is not the web app's
  VSP.iosSafari = ios && !standalone;
  if (ios) $("android-app").hidden = true;
  if (ios && !standalone && VSP.store("ios-install-closed2") !== "1") $("ios-install").hidden = false;
  $("ios-close").onclick = function () { $("ios-install").hidden = true; VSP.store("ios-install-closed2", "1"); };
  // vsp-v107: the web opens from its saved copy (sw.js). If a new version arrives while nobody has touched anything yet, it is
  // shown at once; if not, the next time the web is opened (never in the middle of a scoreboard or a form)
  VSP.showNewVersion = function (hadCopy, touched, ms, hash) { return hadCopy && !touched && ms < 15000 && !/^#(marcador|seguir|comentaris|inscripcio)/.test(hash || ""); };
  if ("serviceWorker" in navigator) {
    try {
      var touched = false, openedAt = Date.now(), hadCopy = !!navigator.serviceWorker.controller;
      ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (n) { addEventListener(n, function () { touched = true; }, { once: true, passive: true }); });
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (VSP.showNewVersion(hadCopy, touched, Date.now() - openedAt, location.hash)) { hadCopy = false; location.reload(); }
      });
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(function () {});
    } catch (e) {}
  }

  // ---------- wide screens: Inici and Club in two columns of about the same height (6.19). Each card
  // goes, in its order, to the shorter column; only on load, on resize and when a card appears or goes,
  // never while reading (a card that grows does not jump to the other side).
  var BAL_TABS = ["inici", "club"], wideMq = window.matchMedia ? matchMedia("(min-width:1100px)") : null;
  VSP.balance = function () {
    BAL_TABS.forEach(function (tab) {
      var box = document.querySelector('[data-tab="' + tab + '"]'); if (!box) return;
      var cols = box.querySelectorAll(":scope > .bal-col");
      var secs = Array.prototype.slice.call(box.querySelectorAll(":scope > section, :scope > .bal-col > section"));
      secs.forEach(function (s, i) { if (!s.hasAttribute("data-ord")) s.setAttribute("data-ord", String(i)); });
      secs.sort(function (a, b) { return a.getAttribute("data-ord") - b.getAttribute("data-ord"); });
      var first = box.firstElementChild;
      if (!wideMq || !wideMq.matches) {
        if (!cols.length) return;
        secs.forEach(function (s) { box.insertBefore(s, cols[0]); });
        Array.prototype.forEach.call(cols, function (c) { c.remove(); });
        box.classList.remove("bal");
        return;
      }
      if (cols.length !== 2) {
        cols = [document.createElement("div"), document.createElement("div")];
        cols.forEach(function (c) { c.className = "bal-col"; box.insertBefore(c, first); });
      }
      box.classList.add("bal");
      if (box.hidden) return;   // measured when the tab is shown
      secs.forEach(function (s) { cols[0].appendChild(s); });
      var h = [0, 0];
      secs.forEach(function (s) {
        var sh = s.hidden ? 0 : s.offsetHeight + 14;
        var c = h[1] < h[0] ? 1 : 0;
        cols[c].appendChild(s); h[c] += sh;
      });
    });
  };
  var balTimer = null;
  function balanceSoon() { clearTimeout(balTimer); balTimer = setTimeout(VSP.balance, 120); }
  window.addEventListener("resize", balanceSoon);
  window.addEventListener("hashchange", balanceSoon);
  if (window.MutationObserver) {
    var mo = new MutationObserver(function (list) {
      if (list.some(function (m) { return m.target.tagName === "SECTION" || m.target.hasAttribute("data-tab"); })) balanceSoon();
    });
    BAL_TABS.forEach(function (tab) {
      var box = document.querySelector('[data-tab="' + tab + '"]');
      if (box) mo.observe(box, { attributes: true, attributeFilter: ["hidden"], subtree: true });
    });
  }

  VSP.initAgenda();
  VSP.initLive();
  setTimeout(VSP.loadCrests, 2500);   // 🛡️ once a day
  if (VSP.initPush) VSP.initPush();

  // 🏠 just arrived from the old address (js/mudanca.js): say so once, and what must be done again here
  if (VSP.store("mudanca_done") && !VSP.store("mudanca_seen")) {
    VSP.store("mudanca_seen", "1");
    setTimeout(function () { VSP.toast(VSP.t("mud.welcome"), 9000); }, 1200);
  }

  /** vsp-v108 Everything that shows the club's content, again: something was published while the web was open. */
  function repaint(d) {
    VSP.setupMatches(d.agenda, d.amistosos, d.convocatories);
    VSP.setupTrainings(d.horarisWeb, d.horaris);
    VSP.renderNotices(d.avisos); VSP.renderActivities(d.activitats); VSP.renderResults(d.resultats);
    VSP.renderTrainings(); VSP.renderTeams(); VSP.renderAgendaTab(); VSP.renderToday(); VSP.renderNext(); VSP.renderFriendlies();
    balanceSoon();
  }
  // back to the web (an iPhone keeps it open for days): one read of the club's change mark, at most every 5 minutes; everything
  // is loaded again only if it moved after the last load
  var loadedAt = Date.now(), lookedAt = Date.now();
  VSP.contentMoved = function (t, at) { return typeof t === "number" && t > at - 120000; };
  VSP.lookAgain = function () {
    lookedAt = Date.now();
    return VSP.fs.get("canvis/contingut").then(function (m) {
      if (!m || !VSP.contentMoved(m.t, loadedAt)) return false;
      loadedAt = Date.now();
      return VSP.load().then(function (d) { repaint(d); return true; });
    }).catch(function () { return false; });
  };
  document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - lookedAt > 300000) VSP.lookAgain(); });

  VSP.loaded = VSP.load().then(function (d) {
    VSP.renderBanner();
    VSP.setupMatches(d.agenda, d.amistosos, d.convocatories);
    VSP.setupTrainings(d.horarisWeb, d.horaris);
    VSP.renderNotices(d.avisos);
    VSP.renderActivities(d.activitats);
    VSP.renderResults(d.resultats);
    VSP.renderTrainings();
    VSP.renderTeams();
    VSP.renderAgendaTab();
    if (VSP.leaveWins) VSP.leaveWins();   // 🏆 for «La meva Pili» in the games
    if (VSP.leaveMatchDays) VSP.leaveMatchDays();   // 🏐 match day in the games (vsp-v89)
    VSP.renderToday();
    VSP.renderNext();
    VSP.loadCalendars();
    VSP.renderFriendlies();
    VSP.renderOrders();
    $("tips-link").hidden = !VSP.featureOn("consells");
    $("propose-link").hidden = !VSP.featureOn("fotos");
    if (VSP.offline) VSP.toast(VSP.t("main.offline"));
    balanceSoon();
    return d;
  }).catch(function (e) { if (window.console) console.error(e); });
  VSP.route();
  if (VSP.maybeWelcome) VSP.maybeWelcome();

  // memberships: approved teams → team-only notices and full call-ups; then the status chips
  VSP.loaded.then(function () {
    VSP.member.loadPrivate();
    var mchk = VSP.member.requested().length ? VSP.member.check().then(function () { VSP.member.loadPrivate(); }, function () {}) : Promise.resolve();
    // devices linked for good (shared profile): ★ teams, «Qui ets?» and teams changed on the others
    mchk.then(function () { return VSP.member.syncProfile(); }).then(function (changed) {
      if (changed) { VSP.renderTeams(); if (VSP.renderNext) VSP.renderNext(); }
    }, function () {});
    VSP.carpoolCleanup();
    // 📊 anonymous statistics (js/stats.js): the one-time question, and today's record if they are on
    if (VSP.renderStatsAsk) VSP.renderStatsAsk();
    if (VSP.statsPing) VSP.statsPing();
  });
  VSP.on("member", function () { VSP.renderTeams(); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && VSP.member.profileKey()) VSP.member.syncProfile().then(function (c) { if (c) VSP.renderTeams(); }, function () {});
  });

  // latest Android app version
  function code(tag) { var m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag); return m ? (+m[1]) * 10000 + (+m[2]) * 100 + (+m[3]) : -1; }
  if (!ios) VSP.getJson("https://api.github.com/repos/clubvoleisantpedor/voleimanagerV/tags?per_page=100").then(function (tags) {
    var best = tags.map(function (t) { return t.name; }).filter(function (n) { return code(n) >= 0; })
      .sort(function (a, b) { return code(b) - code(a); })[0];
    if (best) $("ver").textContent = VSP.t("main.version", best.replace(/^v/, ""));
  }).catch(function () {});
})();
