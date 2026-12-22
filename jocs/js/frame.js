/* El camí de la Pili (web) — game registry and the game shell (port of GameFrame / GamePanel /
 * RewardLines of extras/Games.kt): top bar (back, title with the variant emoji and the "Repte del
 * dia" tag, lives, score, record), the play field (NIT and MIRALL applied here), the start panel
 * (help + Juga) and the game over panel (score, record, rewards, Torna-hi, Comparteix).
 * Also the overlays over the play field: the pause (page hidden / window without focus: api.paused
 * is true and every game loop stops advancing until «Continua») and the first-play tutorial.
 * Contract for the game modules: jocs_web_api.md (VSPG.games.register, api).
 */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  var VSP = window.VSP, P = VSPG.progress, esc = VSP.esc, t = VSPG.t, th = VSPG.th;

  VSPG.COLORS = { green: "#1E8C34", dark: "#0D3B1E", accent: "#B9F6C0", black: "#1C211E", white: "#fff" };
  VSPG.SITE_URL = "https://clubvoleisantpedor.github.io/jocs/";

  // ---------------------------------------------------------------- registry

  var registry = {};
  VSPG.games = {
    register: function (def) {
      if (!def || typeof def.id !== "string" || typeof def.start !== "function") {
        if (window.console) console.error("VSPG.games.register: cal id i start()", def);
        return;
      }
      registry[def.id] = def;
      VSPG.emit("games");
    },
    get: function (id) { return registry[id] || null; },
    has: function (id) { return !!registry[id]; },
    all: function () { return Object.keys(registry).map(function (k) { return registry[k]; }); }
  };

  // ---------------------------------------------------------------- small UI helpers (shared with hub.js)

  /** A modal dialog. html: body; buttons: [{text, primary, onClick(close) -> false keeps it open}]. Returns {el, close}. */
  VSPG.modal = function (title, html, buttons) {
    var prev = document.activeElement;
    var wrap = document.createElement("div");
    wrap.className = "jg-modal";
    wrap.innerHTML = '<div class="jg-dialog" role="dialog" aria-modal="true" aria-labelledby="jg-mt">' +
      '<h2 id="jg-mt">' + esc(title) + '</h2><div class="jg-mbody">' + html + '</div><div class="jg-mbtns"></div></div>';
    var box = wrap.querySelector(".jg-mbtns");
    function close() {
      if (!wrap.parentNode) return;
      wrap.parentNode.removeChild(wrap);
      document.removeEventListener("keydown", onKey);
      if (prev && prev.focus) try { prev.focus(); } catch (e) {}
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    (buttons || [{ text: t("fr.close") }]).forEach(function (b) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "jg-btn " + (b.primary ? "primary" : "ghost");
      btn.textContent = b.text;
      btn.onclick = function () { if (!b.onClick || b.onClick(close) !== false) close(); };
      box.appendChild(btn);
    });
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(wrap);
    var f = wrap.querySelector("input, button");
    if (f) try { f.focus(); } catch (e) {}
    return { el: wrap, close: close };
  };

  VSPG.toast = function (msg) {
    if (VSP.$("toast")) { VSP.toast(msg); return; }
  };

  /** Shares a text (navigator.share) or copies it. */
  VSPG.share = function (text, title) {
    if (navigator.share) {
      return navigator.share({ title: title || "Vòlei Santpedor", text: text }).catch(function () {});
    }
    return VSPG.copy(text).then(function (ok) { VSPG.toast(ok ? t("fr.copied_paste") : text); });
  };
  VSPG.copy = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
  };

  // ---------------------------------------------------------------- ⏰ time playing (app 01.74.01 PlayTime)
  // Every 10 minutes of real play (a game running, the page on screen, no pause) the Pili suggests a break.
  // A break of 15 minutes or a new day starts again from zero.
  VSPG.playTime = {
    STEP: 10 * 60000, BREAK: 15 * 60000,
    /** Pure: [dt] more of play at [now] on [day]. Returns [state, minutes to tell or null]. */
    add: function (s, now, dt, day) {
      s = s || {};
      var fresh = s.day !== day || (s.last > 0 && now - s.last > this.BREAK);
      var b = fresh ? { ms: 0, last: 0, told: 0, day: day } : s;
      var ms = b.ms + dt, steps = Math.floor(ms / this.STEP);
      var tell = steps > b.told ? steps * this.STEP / 60000 : null;
      return [{ ms: ms, last: now, told: Math.max(b.told, steps), day: day }, tell];
    },
    tick: function () {
      var r = this.add(VSP.storeJson("jocs_playtime", undefined, null), Date.now(), 1000, P.today());
      VSP.storeJson("jocs_playtime", r[0]);
      return r[1];
    },
    on: function () { return VSP.store("jocs_pt_off") !== "1"; },
    setOn: function (v) { VSP.store("jocs_pt_off", v ? null : "1"); }
  };
  setInterval(function () { if (current && current.tick) current.tick(); }, 1000);

  // ---------------------------------------------------------------- ♿ K13 «Menys moviment» (app 02.00.01)
  /** No confetti, shakes or counting up: the system setting or the games' own switch (⚙️ Ajustos). */
  VSPG.lessMotion = function () {
    if (VSP.store("jocs_less_motion") === "1") return true;
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
  };
  VSPG.setLessMotion = function (on) { VSP.store("jocs_less_motion", on ? "1" : null); applyMotion(); };
  function applyMotion() { if (document.body) document.body.classList.toggle("jg-calm", VSPG.lessMotion()); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", applyMotion); else applyMotion();

  // ---------------------------------------------------------------- 🗣️ K11 the Pili reads it aloud (app 02.00.01)
  // Only in the little ones' mode with its switch on, with a voice of the device in the language of the games
  // (speechSynthesis, offline); without one, silent.
  VSPG.voice = {
    on: function () { return VSP.store("jocs_little") === "1" && VSP.store("jocs_voice") === "1"; },
    set: function (v) { VSP.store("jocs_voice", v ? "1" : null); if (!v) VSPG.voice.stop(); },
    /** The voice of [lang] ("ca", "es", "en"), or null. Pure over the list (tests). */
    pick: function (voices, lang) {
      var l = String(lang || "ca").toLowerCase();
      return (voices || []).filter(function (v) { return String(v.lang || "").toLowerCase().replace("_", "-").split("-")[0] === l; })[0] || null;
    },
    say: function (text) {
      if (!VSPG.voice.on() || !text) return false;
      var S = window.speechSynthesis;
      if (!S || typeof window.SpeechSynthesisUtterance !== "function") return false;
      var v = VSPG.voice.pick(S.getVoices(), VSPG.lang);
      if (!v) return false;
      try {
        S.cancel();
        var u = new window.SpeechSynthesisUtterance(text);
        u.voice = v; u.lang = v.lang; u.rate = 0.95;
        S.speak(u);
        return true;
      } catch (e) { return false; }
    },
    stop: function () { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} }
  };
  // the list of voices comes late in some browsers
  try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (e) {}

  // ---------------------------------------------------------------- 🪙 K15 the coin that is not seen (app 02.00.01)
  // Windows has no 🪙: every one in the games' pages becomes a small drawn coin (the text stays for screen readers).
  VSPG.COIN = "🪙";
  VSPG.coins = function (el) {
    if (!el || !document.createTreeWalker) return;
    var w = document.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */, null, false), list = [], n;
    while ((n = w.nextNode())) if (n.nodeValue.indexOf(VSPG.COIN) >= 0 && !(n.parentNode && n.parentNode.closest && n.parentNode.closest("textarea, input, .jg-coin"))) list.push(n);
    list.forEach(function (node) {
      var parts = node.nodeValue.split(VSPG.COIN), frag = document.createDocumentFragment();
      parts.forEach(function (p, i) {
        if (i > 0) {
          var c = document.createElement("span");
          c.className = "jg-coin"; c.setAttribute("role", "img"); c.setAttribute("aria-label", t("g6.coin"));
          frag.appendChild(c);
        }
        if (p) frag.appendChild(document.createTextNode(p));
      });
      node.parentNode.replaceChild(frag, node);
    });
  };
  (function watchCoins() {
    if (typeof MutationObserver !== "function") return;
    var busy = false;
    function run() { busy = false; VSPG.coins(document.body); }
    function start() {
      run();
      new MutationObserver(function () { if (!busy) { busy = true; (window.requestAnimationFrame || setTimeout)(run); } })
        .observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
  })();

  // ---------------------------------------------------------------- the game shell

  var current = null;   // { id, def, handle, run, pause }

  // pause the running game when the page is hidden or the window loses the focus
  function pauseCurrent() { if (current && current.pause) current.pause(); }
  document.addEventListener("visibilitychange", function () { if (document.hidden) pauseCurrent(); });
  window.addEventListener("blur", pauseCurrent);
  VSPG.pauseGame = pauseCurrent;
  /** The running game (tests): {handle, api, ended, stopped} or null. */
  VSPG.currentRun = function () { return current && current.run ? current.run : null; };

  /** First-play tutorial: the gesture of every game (emoji, text key). */
  VSPG.GESTURES = {
    toquets: ["👆", "tut.tap_ball"], recepcio: ["👈 👉", "tut.drag"], bloqueig: ["⏱️ 👆", "tut.timing"],
    servei: ["👆 👆", "tut.two_taps"], colocacio: ["⏱️ 👈 👆 👉", "tut.side"], rematada: ["⏱️ 👆", "tut.court"],
    platja: ["👈 👉 · 👆", "tut.beach"], quiz: ["👆", "tut.answer"], memoria: ["👆 👆", "tut.cards"],
    rotacions: ["👆 → 👆", "tut.player_zone"], arbitre: ["👆", "tut.answer"], temporada: ["👈 👉", "tut.drag_pili"]
  };
  VSPG.tutorialSeen = function (id) { return VSP.store("jocs_tut_" + id) === "1"; };
  VSPG.markTutorial = function (id) { VSP.store("jocs_tut_" + id, "1"); };

  /** Stops the running game, if any (back / leaving). */
  VSPG.stopGame = function () {
    if (!current) return;
    var c = current;
    current = null;
    stopRun(c);
  };
  function stopRun(c) {
    if (c.run && c.run.handle && !c.run.stopped) {
      c.run.stopped = true;
      try { c.run.handle.stop(); } catch (e) { if (window.console) console.error(e); }
    }
  }

  function livesCanvas(el) {
    var c = document.createElement("canvas");
    c.className = "jg-lives";
    el.appendChild(c);
    var state = { n: 0, total: 0 };
    function draw() {
      if (!state.total) { c.hidden = true; return; }
      c.hidden = false;
      var h = 18, w = state.total * 20;
      var ctx = VSPG.setupCanvas(c, w, h);
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < state.total; i++) {
        var cx = h / 2 + i * (w / state.total), cy = h / 2, r = h / 2 * 0.9;
        if (i < state.n) VSPG.drawPili(ctx, cx, cy, r, { mood: "happy" });
        else { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fill(); }
      }
      c.setAttribute("aria-label", t("fr.lives", state.n));
    }
    return {
      set: function (n, total) {
        if (total != null) state.total = Math.max(0, total | 0);
        n = Math.max(0, n | 0);
        if (n > state.total) state.total = n;
        state.n = n;
        draw();
      }
    };
  }

  /**
   * Shows game [id] in [root]. mode: {variant, daily, weekly, secret}. onBack: back to the hub. A game
   * whose module is not loaded shows "Aviat!"; a locked one says what opens it.
   *   weekly: the secret weekly challenge (secret.js): this week's game, twist and seed.
   *   secret: a game of the secret path (its field; [id] is ignored): a new game "sg_*" or a normal
   *     game with its twist (api.mode.secret), with its own bests, stars and rewards (VSPG.secret.finish).
   */
  VSPG.openGame = function (root, id, mode, onBack) {
    VSPG.stopGame();
    var SEC = VSPG.secret;
    var sec = mode && mode.secret && SEC ? SEC.game(mode.secret) : null;
    if (sec) id = sec.module;
    var info = P.game(id);
    var def = VSPG.games.get(id);
    var today = P.today();
    var bests = P.bests();
    var challenge = !sec && mode && mode.weekly && SEC ? SEC.challenge(today) : null;
    var weekly = !!challenge && challenge.game === id;
    var daily = !sec && !weekly && !!(mode && mode.daily) && P.daily.game(today) === id;
    // 🎮 J3 the weekly challenge of the hub: playable even if its game is still locked (then it only counts for the week)
    var week = !sec && !weekly && !daily && !!(mode && mode.week) && P.challenge.game(today) === id;
    // 📨 J8 a challenge received (#joc=<g>&vs=<points>[&s=<seed>]): the score to beat, and the same game when the seed came
    var vs = !sec && !weekly && !daily && mode && Number(mode.vs) > 0 ? Math.min(P.MAX_SCORE, Math.floor(Number(mode.vs))) : 0;
    // 🧒 J12 (app 01.80.00) the little ones' mode: 15 % slower and only «Juga» before playing (not in the challenges)
    var little = VSP.store("jocs_little") === "1" && !sec && !daily && !weekly && !week && !vs;
    var vsSeed = vs && /^\d{1,12}$/.test(String(mode.s || "")) ? Number(mode.s) : null;
    var variant = (mode && mode.variant) || "NORMAL";
    if (weekly) variant = challenge.variant;   // the week's twist, unlocked or not (as the app)
    else if (sec || daily || !P.variantUnlocked(variant, id, bests)) variant = "NORMAL";
    var v = P.variant(variant);
    var m = { variant: variant, seed: daily ? P.daily.seed(today) : weekly ? SEC.seed(today) : vsSeed, daily: daily, weekly: weekly, vs: vs,
      secret: sec ? sec.field : null, week: week };
    var title = sec ? sec.title : info ? info.title : (def && def.title) || id;
    var night = variant === "NIT", mirror = variant === "MIRALL";
    function bestNow() { return sec ? SEC.best(sec.field) : P.best(id); }
    var tag = sec ? t("sec.team_tag", SEC.teamName(sec)) : weekly ? t("sec.weekly_tag") : daily ? t("fr.daily_tag") : "";

    root.innerHTML =
      '<div class="jg-game pre' + (night ? " night" : "") + (sec ? " secret" : "") + '">' +
      '<div class="jg-top"><button class="jg-back" type="button" aria-label="' + esc(t("fr.back")) + '">←</button>' +
      '<div class="jg-ttl"><b>' + (sec ? sec.emoji + " " : variant !== "NORMAL" ? v.emoji + " " : "") + esc(title) + "</b>" +
      (tag ? '<span class="jg-tag">' + esc(tag) + "</span>" : "") + "</div>" +
      // 🎮 K2 + K3 (app 02.00.01) the score in the middle and, under it, how far the record is
      '<div class="jg-mid"><span class="jg-score" aria-live="polite" hidden></span><span class="jg-recline" hidden></span></div>' +
      '<span class="jg-livesbox"></span>' +
      // ⏸️ J-7 (app 01.68.02); ❓ is inside the pause since K2
      '<button class="jg-pausebtn" type="button" aria-label="' + esc(t("fr.pause")) + '"><span class="jg-pz" aria-hidden="true"><i></i><i></i></span></button>' +
      '<span class="jg-best" hidden>' + th("fr.best", "<b>" + bestNow() + "</b>") + "</span></div>" +
      '<div class="jg-field"><div class="jg-stagebox"></div>' + (night ? '<div class="jg-night" aria-hidden="true"></div>' : "") +
      '<div class="jg-panel-wrap"></div></div></div>';
    var game = root.querySelector(".jg-game");
    var field = root.querySelector(".jg-field");
    var stageBox = root.querySelector(".jg-stagebox");
    var panelWrap = root.querySelector(".jg-panel-wrap");
    var scoreEl = root.querySelector(".jg-score");
    var recEl = root.querySelector(".jg-recline");
    var bestEl = root.querySelector(".jg-best b");
    // ⏸️ J-7: «←» in the middle of a game asks first
    root.querySelector(".jg-back").onclick = function () {
      var r = c.run;
      if (r && !r.ended && !r.stopped && !panelWrap.innerHTML) askExit(); else onBack();
    };
    root.querySelector(".jg-pausebtn").onclick = function () { if (c.pause) c.pause(); };
    var lives = livesCanvas(root.querySelector(".jg-livesbox"));
    var c = current = { id: id, def: def, run: null, lives: lives };
    if (mirror) stageBox.classList.add("mirror");

    function panel(html, piliMood, size) {
      closeOverlay();
      panelWrap.hidden = false;
      panelWrap.innerHTML = '<div class="jg-panel">' + (size === 0 ? "" : '<div class="jg-panel-pili"></div>') + html + "</div>";
      if (size !== 0) VSPG.piliWidget(panelWrap.querySelector(".jg-panel-pili"), size || 110, { mood: piliMood || "happy", style: "spiker", shadow: true });
      return panelWrap.querySelector(".jg-panel");
    }

    /**
     * An overlay over the play field (pause, tutorial): the Pili, [html] and one big button; the game
     * under it gets no taps. [onGo] runs when the button is pressed.
     */
    var overlayEl = null;
    function overlay(html, mood, btnText, onGo) {
      closeOverlay();
      var o = overlayEl = document.createElement("div");
      o.className = "jg-overlay";
      o.setAttribute("role", "dialog");
      o.setAttribute("aria-modal", "true");
      o.innerHTML = '<div class="jg-ov-box"><div class="jg-ov-pili"></div>' + html +
        '<button type="button" class="jg-btn primary big jg-ov-go">' + esc(btnText) + "</button></div>";
      ["pointerdown", "pointerup", "touchstart", "click", "contextmenu"].forEach(function (ev) {
        o.addEventListener(ev, function (e) { e.stopPropagation(); }, false);
      });
      field.appendChild(o);
      VSPG.piliWidget(o.querySelector(".jg-ov-pili"), 96, { mood: mood || "happy", style: "spiker", shadow: true });
      var go = o.querySelector(".jg-ov-go");
      go.onclick = function () { if (overlayEl !== o) return; closeOverlay(); onGo(); };
      try { go.focus(); } catch (e) {}
      return o;
    }
    function closeOverlay() {
      if (overlayEl && overlayEl.parentNode) overlayEl.parentNode.removeChild(overlayEl);
      overlayEl = null;
    }

    /** Pauses the running game (if any) for an overlay; returns how to resume it. */
    function hold() {
      var r = c.run;
      if (!r || r.ended || r.stopped || r.api.paused) return function () {};
      r.api.paused = true;
      if (r.handle && typeof r.handle.pause === "function") try { r.handle.pause(); } catch (e) {}
      return function () {
        if (c.run !== r || r.stopped) return;
        r.api.paused = false;
        if (r.handle && typeof r.handle.resume === "function") try { r.handle.resume(); } catch (e) {}
      };
    }
    function askExit() {
      var resume = hold();
      var o = overlay('<h3 class="jg-ov-title">' + esc(t("fr.exit_title")) + '</h3><p class="jg-ov-help">' + esc(t("fr.exit_text")) + "</p>",
        "sad", t("fr.exit_stay"), resume);
      var leave = document.createElement("button");
      leave.type = "button"; leave.className = "jg-btn ghost jg-ov-leave"; leave.textContent = t("fr.exit_leave");
      leave.onclick = function () { closeOverlay(); onBack(); };
      o.querySelector(".jg-ov-box").appendChild(leave);
    }
    // ⏰ one second of play at a time: only while a game runs, on screen, with nothing over it
    c.tick = function () {
      var r = c.run;
      if (current !== c || document.hidden || overlayEl || !r || r.ended || r.stopped || r.api.paused || !VSPG.playTime.on()) return;
      var min = VSPG.playTime.tick();
      if (!min) return;
      var resume = hold();
      var o = overlay('<h3 class="jg-ov-title">' + esc(t("pt.title", min)) + '</h3><p class="jg-ov-help">' + esc(t("pt.text")) + "</p>",
        "wink", t("pt.stop"), function () { onBack(); });
      var more = document.createElement("button");
      more.type = "button"; more.className = "jg-btn ghost jg-ov-leave"; more.textContent = t("pt.more");
      more.onclick = function () { closeOverlay(); resume(); };
      o.querySelector(".jg-ov-box").appendChild(more);
    };
    /** ❓ J-8: how to play it, again (pauses the game meanwhile). */
    function showHelp() {
      var resume = hold();
      var g = sec ? [sec.emoji, null] : (VSPG.GESTURES[id] || ["👆", "tut.answer"]);
      overlay('<h3 class="jg-ov-title">' + esc(title) + "</h3>" +
        '<p class="jg-ov-gesture" aria-hidden="true">' + g[0] + '</p><p class="jg-ov-ghint">' + esc(sec ? sec.gesture : t(g[1])) + "</p>" +
        '<p class="jg-ov-help">' + esc(help) + "</p>", "wink", t("fr.resume"), resume);
    }
    /** 🔥 J-11 «Phase N!» for a moment over the field, with what changes (i18n "phase.<kind>.<n>"). */
    var lastPhase = 1, phaseEl = null;
    function phaseBanner(n, kind) {
      if (!(n > lastPhase)) { lastPhase = Math.min(lastPhase, n); return; }
      lastPhase = n;
      if (VSPG.sfx) VSPG.sfx.play("phase");
      if (phaseEl && phaseEl.parentNode) phaseEl.parentNode.removeChild(phaseEl);
      var d = phaseEl = document.createElement("div");
      d.className = "jg-phase";
      d.setAttribute("role", "status");
      d.innerHTML = "<b>" + esc(t("fr.phase", n)) + "</b><span>" + esc(t("phase." + kind + "." + n)) + "</span>";
      field.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1800);
    }

    function backPanel(head, text, mood) {
      panel("<h3>" + esc(head) + "</h3><p>" + esc(text) + "</p>" +
        '<button type="button" class="jg-btn primary jg-go">' + esc(t("fr.back_games")) + "</button>", mood).querySelector(".jg-go").onclick = onBack;
    }
    // not available
    // a secret game is only played from the secret path (#secret=<field>), never as a normal one
    if ((mode && mode.secret && !sec) || (!sec && /^sg_/.test(id || ""))) { backPanel(t("fr.soon"), t("fr.soon_text"), "wink"); return; }
    if (!def) { backPanel(t("fr.soon"), t("fr.soon_text"), "wink"); return; }
    if (sec) {
      var sb = SEC.bests(), si = SEC.GAMES.indexOf(sec);
      if (!SEC.open(sec, sb)) { backPanel(t("fr.not_yet"), t("sec.locked", SEC.GAMES[si - 1].title), "focus"); return; }
    } else {
      if (id === "temporada" && !P.seasonOpen(today)) { backPanel(t("fr.not_yet"), t("hub.season_off"), "sleep"); return; }
      if (!daily && !weekly && !week && !vs && !P.unlocked(id, bests)) { backPanel(t("fr.not_yet"), t("g5.locked_text", P.title(id), P.starsToOpen(id), P.totalStars(bests)), "focus"); return; }
    }

    // lives: a number, or a function of the mode (a secret version may play with other lives)
    var initialLives = Math.max(0, (typeof def.lives === "function" ? def.lives(m) : def.lives) | 0);
    var help = sec ? sec.help : (def.help || "");
    lives.set(initialLives, initialLives);

    /** 🎮 K4 (app 02.00.01) three tips with icons: how it is played, the lives and the next star. */
    function gestureOf() { var g = sec ? [sec.emoji, null] : (VSPG.GESTURES[id] || ["👆", "tut.answer"]); return [g[0], sec ? sec.gesture : t(g[1])]; }
    function tipsHtml() {
      var th0 = sec ? sec.thresholds : P.thresholds(id), left = P.toNextStar(th0, bestNow()), g = gestureOf();
      var tips = [g, initialLives ? ["🏐", t("g6.tip_lives", initialLives)] : ["🧠", t("g6.tip_calm")], left != null ? ["⭐", t("g6.tip_star", left)] : ["🏆", t("g6.tip_all")]];
      return '<ul class="jg-tips">' + tips.map(function (x) { return '<li><span class="jg-tip-i" aria-hidden="true">' + x[0] + "</span><span>" + esc(x[1]) + "</span></li>"; }).join("") + "</ul>" +
        (help ? '<details class="jg-how"><summary>' + esc(t("g6.how")) + "</summary><p>" + esc(help) + "</p></details>" : "");
    }
    function starRow(th0, best) {
      var n = th0.filter(function (x) { return best >= x; }).length, row = "";
      for (var i = 0; i < th0.length; i++) row += '<i class="' + (i < n ? "on" : "") + '">⭐</i>';
      return '<p class="jg-starrow" aria-label="' + esc(t("hub.stars_aria", n)) + '">' + row + "</p>";
    }
    function startPanel() {
      game.classList.add("pre");
      var best = bestNow();
      // the game's own picture on top; 🌙 S8 (app 02.00.01) the secret path: its night picture and the team
      var art = VSPG.art && (sec ? VSPG.art.secret && VSPG.art.secret(sec.base, true) : VSPG.art.game && VSPG.art.game(id));
      var cover = (art ? '<div class="jg-cover-art' + (sec ? " night" : "") + '" aria-hidden="true">' + art + (sec && !sec.base ? '<span class="jg-cover-emoji">' + sec.emoji + "</span>" : "") + "</div>" : "") +
        (sec ? '<p class="jg-cover-team">' + esc(t("sec.team_tag", SEC.teamName(sec) || "Pili")) + "</p>" : "") +
        '<h3 class="jg-cover-title">' + esc(title) + "</h3>" + (little ? "" : starRow(sec ? sec.thresholds : P.thresholds(id), best) +
        (best > 0 ? '<p class="jg-small jg-cover-rec">' + esc(t("g6.record", best)) + "</p>" : ""));
      var p = panel(cover + (little ? "" : tipsHtml()) +
        (daily ? '<p class="jg-small">' + th("fr.daily_same", "<b>" + P.dailyBest(today) + "</b>") + "</p>" : "") +
        (weekly ? '<p class="jg-small">' + esc(t("sec.best", SEC.weeklyBest(today))) + "</p>" : "") +
        (vs ? '<p class="jg-vs">' + esc(t("g5.vs_start", vs)) + "</p>" : "") +
        '<button type="button" class="jg-btn primary jg-play' + (little ? " jg-huge" : "") + '">' + esc(t("fr.play")) + "</button>" +
        (duoOk ? '<button type="button" class="jg-btn outline jg-duo">' + esc(t("g5.duo_btn")) + '</button><p class="jg-small">' + esc(t("g5.duo_help")) + "</p>" : ""), "happy", art ? 0 : 90);
      // 🗣️ K11 the Pili reads how it is played (little ones' mode with its switch)
      VSPG.voice.say(title + ". " + gestureOf()[1] + ". " + help);
      p.querySelector(".jg-play").onclick = function () { m.duo = false; play(); };
      if (p.querySelector(".jg-duo")) p.querySelector(".jg-duo").onclick = function () { m.duo = true; play(); };
      try { p.querySelector(".jg-play").focus(); } catch (e) {}
    }

    // 👥 J11 two players on one phone (Platja): no records, no stars; who won and play again
    var duoOk = !!(def && def.duo) && !sec && !daily && !weekly && !week && !vs;
    function duoPanel(winner) {
      var p = panel('<h3 class="jg-over">' + esc(t("g5.duo_won", winner)) + '</h3><div class="jg-row"><button type="button" class="jg-btn primary jg-play">' + esc(t("fr.again")) +
        '</button></div><button type="button" class="jg-link jg-enough">' + esc(t("g5.enough")) + "</button>", "cheer", 72);
      p.querySelector(".jg-play").onclick = function () { m.duo = true; play(); };
      p.querySelector(".jg-enough").onclick = function () { onBack(); };
    }

    function overPanel(score, r) {
      var lines = P.rewardLines(r);
      var vsOk = !sec && P.isAction(id) && !!VSPG.together;   // 📨 J8 «Repta algú» in the action games
      // 🎮 J5 (app 01.80.00) the same end in every game: the points big, the stars, the bar and «Prou per avui»
      // 🎮 K5 (app 02.00.01) in two times: first the points (counting up) and the stars, then what it gave, chip by chip
      var calm = VSPG.lessMotion(), MAXC = 4;
      var chips = lines.length > MAXC + 1 ? lines.slice(0, MAXC).concat([t("g6.more", lines.length - MAXC)]) : lines;
      var html = '<h3 class="jg-over">' + esc(t("fr.over")) + '</h3><p class="jg-bigscore" data-score="' + score + '"><span>' + (calm ? score : 0) + "</span><small>" + esc(t("g5.points")) + "</small></p>" +
        (vs ? '<p class="jg-vs">' + esc(score > vs ? t("g5.vs_won") : t("g5.vs_left", vs - score + 1)) + "</p>" : "") +
        (r.record ? '<p class="jg-record">' + esc(t("fr.record")) + '</p><p class="jg-small">' + esc(t("g5.cheer")) + "</p>" : "") +
        hintsHtml() +
        (chips.length ? '<div class="jg-rewards jg-chips"' + (chips.length < lines.length ? ' title="' + esc(lines.join(" · ")) + '"' : "") + ">" + chips.map(function (l, i) {
          return '<span class="jg-chip" style="animation-delay:' + (0.9 + i * 0.25).toFixed(2) + 's">' + esc(l) + "</span>";
        }).join("") + "</div>" : "") +
        '<div class="jg-row"><button type="button" class="jg-btn primary jg-play">' + esc(t("fr.again")) + "</button>" +
        (score > 0 ? '<button type="button" class="jg-btn ghost jg-share">' + esc(t(vsOk ? "g5.vs_btn" : "fr.share")) + "</button>" : "") + "</div>" +
        '<button type="button" class="jg-link jg-enough">' + esc(t("g5.enough")) + "</button>";
      var p = panel(html, r.record ? "cheer" : "sad", 72);
      countUp(p.querySelector(".jg-bigscore span"), score, calm);
      VSPG.voice.say(t("g6.say_score", score) + (r.record ? " " + t("g6.say_record") : "") + (r.newStars > 0 ? " " + t("g6.say_star") : ""));
      // 🎉 J13 a record or a new star: confetti and the crowd cheers (not with «Menys moviment», K13)
      if ((r.record || r.newStars > 0) && !calm) {
        var cf = document.createElement("div");
        cf.className = "jg-confetti"; cf.setAttribute("aria-hidden", "true");
        for (var k = 0; k < 40; k++) {
          var i = document.createElement("i");
          i.style.left = (k * 37 % 100) + "%"; i.style.animationDelay = (k % 8) * 0.12 + "s"; i.style.background = ["#ffd23f", "#1e8c34", "#fff", "#b9f6c0"][k % 4];
          cf.appendChild(i);
        }
        panelWrap.appendChild(cf);
        setTimeout(function () { if (cf.parentNode) cf.parentNode.removeChild(cf); }, 3200);
      }
      p.querySelector(".jg-play").onclick = play;
      p.querySelector(".jg-enough").onclick = function () { onBack(); };
      // 🏆 N-6 the final passed: its image to share
      if (sec && sec.field === "llegenda" && VSPG.logic && VSPG.logic.final && score >= VSPG.logic.final.ROUNDS.length && VSPG.finalImage) {
        VSPG.finalImage(P.nickname(), today, function (cv) {
          if (!p.isConnected) return;
          var im = document.createElement("img");
          im.className = "jg-final-img"; im.alt = t("fin.img_title"); im.src = cv.toDataURL("image/png");
          var b = document.createElement("button");
          b.type = "button"; b.className = "jg-btn primary"; b.textContent = t("fin.share_img");
          b.onclick = function () { VSPG.shareFinalImage(cv, t("fin.share_text", VSPG.SITE_URL)); };
          var row = p.querySelector(".jg-row");
          p.insertBefore(im, row); p.insertBefore(b, row);
        });
      }
      var sh = p.querySelector(".jg-share");
      if (sh) sh.onclick = function () {
        VSPG.share(vsOk ? VSPG.together.challengeText(id, score, c.lastSeed) : sec ? t("sec.share_text", score, title, VSPG.SITE_URL) : t("fr.share_text", score, title, VSPG.SITE_URL));
      };
    }

    /** 🏆 K3 «a N del rècord» under the score; returns the kind. */
    function recordLine(score, best) {
      var x = P.recordLine(score, best);
      if (!recEl) return null;
      recEl.hidden = !x;
      recEl.className = "jg-recline" + (x ? " " + x.kind : "");
      if (x) recEl.textContent = x.kind === "beat" ? t("g6.record_beat") : x.kind === "tie" ? t("g6.record_tie") : t("g6.to_record", x.n);
      return x ? x.kind : null;
    }
    /** K5 the points of the game counting up (at once with «Menys moviment»). */
    function countUp(el, score, calm) {
      if (!el || calm || !(score > 0) || !window.requestAnimationFrame) { if (el) el.textContent = String(score); return; }
      var t0 = 0, dur = Math.min(900, 250 + score * 25);
      function step(ts) {
        if (!el.isConnected) return;
        if (!t0) t0 = ts;
        var k = Math.min(1, (ts - t0) / dur);
        el.textContent = String(Math.round(score * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    /** 📈 J-25 «N points for the next ⭐» and «your best today». */
    function hintsHtml() {
      var th0 = sec ? sec.thresholds : P.thresholds(id), best = bestNow(), left = P.toNextStar(th0, best);
      var tb = P.todayBest(sec ? "sg_" + sec.field : id);
      var n = th0.filter(function (x) { return best >= x; }).length;
      return starRow(th0, best) +
        (left != null && VSPG.hub && VSPG.hub.bar ? VSPG.hub.bar(best / th0[n]) : "") +
        '<p class="jg-hint">' + esc(left != null ? t("fr.next_star", left) : t("fr.all_stars")) + "</p>" +
        (tb > 0 ? '<p class="jg-small">' + esc(t("fr.today_best", tb)) + "</p>" : "");
    }

    function play() {
      if (current !== c) return;
      if (VSPG.sfx) VSPG.sfx.play("start");
      lastPhase = 1;
      if (c.run) stopRun({ run: c.run });
      closeOverlay();
      panelWrap.hidden = true;
      panelWrap.innerHTML = "";
      stageBox.innerHTML = "";
      var stage = document.createElement("div");
      stage.className = "jg-stage";
      stageBox.appendChild(stage);
      lives.set(initialLives, initialLives);
      game.classList.remove("pre");
      VSPG.voice.stop();
      scoreEl.hidden = false; scoreEl.textContent = "0";
      var best0 = bestNow();
      recordLine(0, best0);
      // 🏟️ K1 the court of this game and its crowd (gamekit.js K.bg)
      if (VSPG.gk) { VSPG.gk.court = sec ? null : id; VSPG.gk.night = !!sec; VSPG.gk.cheer = 0; }
      var run = { handle: null, ended: false, stopped: false };
      c.run = run;
      var api = {
        /** true while the pause overlay is shown: the game loops must not advance (nor their timers). */
        paused: false,
        mode: { variant: m.variant, seed: m.seed, daily: m.daily, weekly: m.weekly, secret: m.secret, duo: !!m.duo },
        rnd: P.mulberry32(c.lastSeed = (m.seed != null ? m.seed : P.randomSeed())),
        speed: v.speed * (little ? 0.85 : 1),
        best: bestNow(),
        colors: VSPG.COLORS,
        setScore: function (n) {
          if (current !== c || c.run !== run) return;
          // 🔊 J-21 a point won sounds
          var k = VSPG.sfx && run.lastScore != null ? VSPG.sfx.scoreKind(run.lastScore, n) : null;
          if (k) VSPG.sfx.play(k);
          run.lastScore = n;
          scoreEl.textContent = String(n);
          if (recordLine(n, best0) === "beat" && !run.beat) {
            // 🏆 K3 the record passed: the line lights up and the crowd stands up (once per game)
            run.beat = true;
            if (VSPG.gk) VSPG.gk.cheer = Date.now();
            if (VSPG.sfx) VSPG.sfx.play("star");
          }
        },
        setLives: function (n) {
          if (current !== c || c.run !== run) return;
          if (VSPG.sfx && run.lastLives != null && n < run.lastLives) VSPG.sfx.play("miss");
          run.lastLives = n;
          lives.set(n);
        },
        phase: function (n, kind) { if (current === c && c.run === run && !run.ended) phaseBanner(n, kind); },
        point: function (ev, el) {
          el = el || stage;
          var rect = el.getBoundingClientRect();
          var t = ev.touches && ev.touches[0] ? ev.touches[0] : (ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev);
          var x = t.clientX - rect.left, y = t.clientY - rect.top;
          if (mirror) x = rect.width - x;
          return { x: x, y: y };
        },
        haptic: function (ms) { if (VSPG.sfx) VSPG.sfx.vibrate(ms || 15); else try { if (navigator.vibrate) navigator.vibrate(ms || 15); } catch (e) {} },
        endDuo: function (winner) {
          if (run.ended || current !== c || c.run !== run) return;
          run.ended = true; api.paused = false; closeOverlay();
          if (VSPG.sfx) VSPG.sfx.play(VSPG.sfx.endKind(true, 0));
          setTimeout(function () { stopRun({ run: run }); }, 0);
          duoPanel(winner);
        },
        end: function (score) {
          if (run.ended || current !== c || c.run !== run) return;
          run.ended = true;
          api.paused = false;
          closeOverlay();
          score = sec ? SEC.cap(sec.field, score) : P.cap(id, score);
          var r = sec ? SEC.finish(sec.field, score) : P.finish(id, score, m);
          bestEl.textContent = bestNow();
          scoreEl.textContent = String(score);
          if (VSPG.sfx) VSPG.sfx.play(VSPG.sfx.endKind(r.record, r.newStars));   // 🔊📳 J-21/J-24
          setTimeout(function () { stopRun({ run: run }); }, 0);
          overPanel(score, r);
        }
      };
      // pause: page hidden or window without focus (games with nothing running in the background can
      // say pausable: false)
      c.pause = function () {
        if (current !== c || c.run !== run || run.ended || run.stopped || api.paused || def.pausable === false) return;
        api.paused = true;
        if (run.handle && typeof run.handle.pause === "function") try { run.handle.pause(); } catch (e) {}
        var resumeRun = function () {
          if (c.run !== run || run.stopped) return;
          api.paused = false;
          if (run.handle && typeof run.handle.resume === "function") try { run.handle.resume(); } catch (e) {}
        };
        var o = overlay('<h3 class="jg-ov-title">' + esc(t("fr.pause")) + "</h3>", "sleep", t("fr.resume"), resumeRun);
        // ❓ K2 how it is played, from the pause (it was a button of the bar)
        var how = document.createElement("button");
        how.type = "button"; how.className = "jg-btn ghost jg-ov-leave jg-help"; how.textContent = "❓ " + t("g6.how");
        how.onclick = function () { closeOverlay(); api.paused = false; showHelp(); };
        o.querySelector(".jg-ov-box").appendChild(how);
      };
      run.api = api;
      try {
        run.handle = def.start(stage, api) || { stop: function () {} };
        if (typeof run.handle.stop !== "function") run.handle.stop = function () {};
        if (run.ended) setTimeout(function () { stopRun({ run: run }); }, 0);
      } catch (e) {
        if (window.console) console.error(e);
        run.ended = true;
        backPanel(t("fr.oops"), t("fr.oops_text"), "sad");
      }
    }

    /** The first time a game is opened in this browser: how to play it, then straight to the game. */
    // a secret path game has its own tutorial (key jocs_tut_sg_<field>)
    var tutKey = sec ? "sg_" + sec.field : id;
    function tutorial() {
      var g = sec ? [sec.emoji, null] : (VSPG.GESTURES[id] || ["👆", "tut.answer"]);
      panelWrap.hidden = true;
      overlay('<h3 class="jg-ov-title">' + esc(t("fr.tut_title")) + "</h3>" +
        '<p class="jg-ov-gesture" aria-hidden="true">' + g[0] + '</p><p class="jg-ov-ghint">' + esc(sec ? sec.gesture : t(g[1])) + "</p>" +
        '<p class="jg-ov-help">' + esc(help) + "</p>", "wink", t("fr.go"), function () {
        VSPG.markTutorial(tutKey);
        play();
      });
    }

    if (VSPG.tutorialSeen(tutKey)) startPanel(); else tutorial();
    return game;
  };
})();
