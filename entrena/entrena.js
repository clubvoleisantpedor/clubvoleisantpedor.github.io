/* Entrena (web, entrena/index.html): what the app has in Club › Entrena, for every phone (also iPhone).
 *  · 🏃 E8 the warm-up: the same routines as the app (rutines.js, generated from it), the same pitch screen (dark,
 *    big, «Preparats… 3, 2, 1», ‹ ❚❚ ›), the stick figure of each exercise (figura.js) and the Pili's voice (the
 *    device's, offline; without one, silent). A coach's routine opens from its link: #r=VSP-ESC-…
 *  · 🎯 O1 the serve counter (big buttons, series of 5 or 10, the evolution of the %).
 *  · 🦘 O1 the jump test «a provar»: Safari asks permission for the motion sensor and it measures less often than
 *    the app, so it is marked as a test until it is compared with real phones.
 * Everything stays in this browser (localStorage "entrena_*"); nothing is sent anywhere.
 * Language: localStorage "lang" (es / en); Catalan by default, never the browser's. */
(function () {
  "use strict";
  var saved = null;
  try { saved = localStorage.getItem("lang"); } catch (e) { saved = null; }
  var lang = (saved === "es" || saved === "en") ? saved : "ca";
  var LI = ["ca", "es", "en"].indexOf(lang);
  document.documentElement.setAttribute("lang", lang);

  /** key: [ca, es, en] — the same words as the app's strings_warmup.xml / strings_perf.xml */
  var TX = {
    title: ["Entrena", "Entrena", "Train"],
    back_club: ["← Club Vòlei Santpedor", "← Club Vòlei Santpedor", "← Club Vòlei Santpedor"],
    intro: ["Escalfament guiat amb la Pili, comptador de serveis i prova de salt. Funciona sense instal·lar res i es queda en aquest navegador.",
      "Calentamiento guiado con la Pili, contador de saques y prueba de salto. Funciona sin instalar nada y se queda en este navegador.",
      "Guided warm-up with Pili, serve counter and jump test. Nothing to install; it stays in this browser."],
    warm: ["🏃 Escalfament", "🏃 Calentamiento", "🏃 Warm-up"],
    warm_sub: ["Rutines amb la Pili, es veuen de lluny", "Rutinas con la Pili, se ven de lejos", "Routines with Pili, readable from afar"],
    serves: ["🎯 Serveis", "🎯 Saques", "🎯 Serves"],
    serves_sub: ["Dins, fora i asos, en sèries", "Dentro, fuera y aces, en series", "In, out and aces, in series"],
    jump: ["🦘 Prova de salt", "🦘 Prueba de salto", "🦘 Jump test"],
    jump_sub: ["Tres salts amb el mòbil al pit", "Tres saltos con el móvil en el pecho", "Three jumps with the phone on your chest"],
    beta: ["a provar", "en pruebas", "being tested"],
    min: ["{0} min", "{0} min", "{0} min"],
    ex: ["{0} exercicis", "{0} ejercicios", "{0} exercises"],
    level: ["Nivell {0}", "Nivel {0}", "Level {0}"],
    prev_note: ["Feu-la dos o tres cops per setmana. Si fa mal, para i avisa l'entrenador.", "Hacedla dos o tres veces por semana. Si duele, para y avisa al entrenador.",
      "Do it two or three times a week. If it hurts, stop and tell the coach."],
    start: ["▶ Comença", "▶ Empezar", "▶ Start"],
    last: ["L'última: {0}", "La última: {0}", "Last time: {0}"],
    mine: ["Les rutines del teu entrenador", "Las rutinas de tu entrenador", "Your coach's routines"],
    mine_how: ["S'obren amb l'enllaç que et passi (es fan a l'app).", "Se abren con el enlace que te pase (se hacen en la app).", "They open with the link your coach sends (made in the app)."],
    received: ["Rutina rebuda", "Rutina recibida", "Routine received"],
    save_start: ["Desa-la i comença", "Guardarla y empezar", "Save it and start"],
    del: ["Esborra", "Borrar", "Delete"],
    bad_code: ["Aquest enllaç no porta cap rutina.", "Este enlace no lleva ninguna rutina.", "This link has no routine."],
    ready: ["Preparats…", "Preparados…", "Get ready…"],
    now: ["Ara: {0}, {1} segons", "Ahora: {0}, {1} segundos", "Now: {0}, {1} seconds"],
    ten: ["Deu segons!", "¡Diez segundos!", "Ten seconds!"],
    done: ["Escalfament fet! A jugar! 🏐", "¡Calentamiento hecho! ¡A jugar! 🏐", "Warm-up done! Let's play! 🏐"],
    done_say: ["Escalfament fet! A jugar!", "¡Calentamiento hecho! ¡A jugar!", "Warm-up done! Let's play!"],
    count: ["{0} de {1} · queden {2}", "{0} de {1} · quedan {2}", "{0} of {1} · {2} left"],
    next: ["Després: {0}", "Después: {0}", "Next: {0}"],
    prev: ["Anterior", "Anterior", "Previous"], pause: ["Pausa", "Pausa", "Pause"], resume: ["Continua", "Seguir", "Resume"], skip: ["Següent", "Siguiente", "Next"],
    finish: ["Acaba", "Terminar", "Finish"], sound_off: ["Treu el so", "Quita el sonido", "Turn sound off"], sound_on: ["Activa el so", "Activa el sonido", "Turn sound on"],
    close: ["Tanca", "Cerrar", "Close"],
    me: ["Jo", "Yo", "Me"], s_in: ["✅ Dins", "✅ Dentro", "✅ In"], s_out: ["❌ Fora", "❌ Fuera", "❌ Out"], s_ace: ["🔥 As", "🔥 Ace", "🔥 Ace"],
    free: ["Lliure", "Libre", "Free"], series: ["Sèries de {0}", "Series de {0}", "Series of {0}"],
    s_line: ["{0}/{1} dins · {2}% · {3} asos", "{0}/{1} dentro · {2}% · {3} aces", "{0}/{1} in · {2}% · {3} aces"],
    s_series: ["Sèrie de {0} · servei {1}", "Serie de {0} · saque {1}", "Series of {0} · serve {1}"],
    undo: ["↶ Desfés", "↶ Deshacer", "↶ Undo"], save: ["Desa la sessió", "Guardar la sesión", "Save the session"], saved: ["Sessió desada", "Sesión guardada", "Session saved"],
    history: ["Historial", "Historial", "History"], evo: ["% dins de les últimes sessions", "% dentro de las últimas sesiones", "% in of the last sessions"],
    share: ["Comparteix", "Compartir", "Share"], clear: ["Esborra l'historial", "Borrar el historial", "Clear history"],
    local: ["Es queda només en aquest navegador.", "Se queda solo en este navegador.", "It stays only in this browser."],
    j_how: ["Agafa el mòbil amb les dues mans ben enganxat al pit, peus junts. La Pili compta «3, 2, 1, salta!» tres vegades i diu els centímetres de cada salt.",
      "Coge el móvil con las dos manos pegado al pecho, pies juntos. La Pili cuenta «3, 2, 1, ¡salta!» tres veces y dice los centímetros de cada salto.",
      "Hold the phone with both hands against your chest, feet together. Pili counts «3, 2, 1, jump!» three times and says the centimetres of each jump."],
    j_beta: ["Al web el sensor mesura menys sovint que a l'app: pot variar uns centímetres. Compara't amb tu mateixa, sempre amb el mateix mòbil.",
      "En la web el sensor mide menos a menudo que en la app: puede variar unos centímetros. Compárate contigo misma, siempre con el mismo móvil.",
      "On the web the sensor measures less often than in the app: it can be a few centimetres off. Compare yourself with yourself, always with the same phone."],
    j_start: ["▶ Comença la prova", "▶ Empezar la prueba", "▶ Start the test"], j_again: ["▶ Una altra prova", "▶ Otra prueba", "▶ Another test"],
    j_stop: ["Atura", "Parar", "Stop"], j_go: ["Salta!", "¡Salta!", "Jump!"], j_ready: ["Preparada…", "Preparada…", "Get ready…"],
    j_cm: ["centímetres", "centímetros", "centimetres"], j_record: ["Rècord!", "¡Récord!", "Record!"], j_best: ["El millor", "El mejor", "The best"],
    j_n: ["SALT {0} DE 3", "SALTO {0} DE 3", "JUMP {0} OF 3"], j_best3: ["EL MILLOR DELS 3", "EL MEJOR DE LOS 3", "THE BEST OF 3"],
    j_nosensor: ["Aquest navegador no dona el sensor de moviment.", "Este navegador no da el sensor de movimiento.", "This browser gives no motion sensor."],
    j_denied: ["Sense permís per al sensor de moviment.", "Sin permiso para el sensor de movimiento.", "No permission for the motion sensor."],
    j_rec: ["El teu rècord: {0} cm", "Tu récord: {0} cm", "Your record: {0} cm"],
    j_tip: ["⚠️ No llancis el mòbil ni el deixis anar.", "⚠️ No lances el móvil ni lo sueltes.", "⚠️ Don't throw or let go of the phone."]
  };
  function T(k) {
    var a = TX[k], s = a ? (a[LI] || a[0]) : k;
    for (var i = 1; i < arguments.length; i++) s = s.split("{" + (i - 1) + "}").join(String(arguments[i]));
    return s;
  }
  function L(o) { return (o && (o[lang] || o.ca)) || ""; }
  var esc = VSP.esc;
  var app = document.getElementById("app");
  var R = window.VSPR || { routines: [], levels: {} };

  // ---------------------------------------------------------------- data
  var CATALOG = {};
  R.routines.forEach(function (r) { r.steps.forEach(function (s) { CATALOG[s.id] = s; }); });
  function routine(key) { return R.routines.filter(function (r) { return r.key === key; })[0]; }
  function stepsOf(r) { return r.steps.map(function (s) { return { s: s.s, n: L(s.n), d: L(s.d), a: s.a }; }); }
  function totalOf(steps) { return steps.reduce(function (a, s) { return a + s.s; }, 0); }
  function minutes(steps) { return Math.ceil(totalOf(steps) / 60); }
  function clock(s) { return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }

  /** A coach's routine: "VSP-ESC-" + base64url(JSON {t, s: [[ref, seconds]]}) (the app's WarmupCodes). Pure. */
  var Codes = {
    decode: function (text) {
      var m = /VSP-ESC-([A-Za-z0-9_-]{8,4000})/.exec(String(text || ""));
      if (!m) return null;
      try {
        var b = m[1].replace(/-/g, "+").replace(/_/g, "/");
        while (b.length % 4) b += "=";
        var bin = atob(b), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        var j = JSON.parse(new TextDecoder("utf-8").decode(bytes));
        var items = (j.s || []).filter(function (x) { return x && typeof x[0] === "string" && x[0] && x[0] !== "~"; }).slice(0, 30)
          .map(function (x) { return [x[0].charAt(0) === "~" ? "~" + x[0].slice(1).trim().slice(0, 40) : x[0], Math.max(5, Math.min(600, parseInt(x[1], 10) || 30))]; });
        if (!items.length) return null;
        return { t: String(j.t || "").trim().slice(0, 60), s: items, code: m[0] };
      } catch (e) { return null; }
    },
    steps: function (r) {
      return r.s.map(function (x) {
        if (x[0].charAt(0) === "~") return { s: x[1], n: x[0].slice(1), d: "", a: "" };
        var c = CATALOG[x[0]];
        return c ? { s: x[1], n: L(c.n), d: L(c.d), a: c.a } : { s: x[1], n: x[0], d: "", a: "" };
      });
    }
  };
  function mine() { return VSP.storeJson("entrena_mine", undefined, []).map(Codes.decode).filter(Boolean); }
  function saveMine(r) {
    var codes = VSP.storeJson("entrena_mine", undefined, []).filter(function (c) { var d = Codes.decode(c); return d && d.t !== r.t; });
    VSP.storeJson("entrena_mine", [r.code].concat(codes).slice(0, 20));
  }
  function lastDone(k) { return VSP.store("entrena_last_" + k); }
  function markDone(k) { VSP.store("entrena_last_" + k, VSP.isoDay ? VSP.isoDay(new Date()) : new Date().toISOString().slice(0, 10)); }
  function soundOn() { return VSP.store("entrena_sound") !== "0"; }

  // ---------------------------------------------------------------- sound and voice
  var actx = null;
  function audio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === "suspended") { try { actx.resume(); } catch (e) {} }
    return actx;
  }
  function tone(freq, ms, vol) {
    if (!soundOn()) return;
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.frequency.value = freq; o.type = "square";
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
  }
  function beep() { tone(880, 120); }
  /** The referee's whistle: two tones warbling. */
  function whistle() {
    if (!soundOn()) return;
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain(), t = a.currentTime;
    o.frequency.value = 2600; lfo.frequency.value = 28; lg.gain.value = 260;
    lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.03); g.gain.setValueAtTime(0.18, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g); g.connect(a.destination); o.start(t); lfo.start(t); o.stop(t + 0.62); lfo.stop(t + 0.62);
  }
  function pickVoice() {
    var S = window.speechSynthesis; if (!S) return null;
    return (S.getVoices() || []).filter(function (v) { return String(v.lang || "").toLowerCase().replace("_", "-").split("-")[0] === lang; })[0] || null;
  }
  function say(text) {
    if (!soundOn() || !text) return;
    var S = window.speechSynthesis; if (!S || typeof window.SpeechSynthesisUtterance !== "function") return;
    var v = pickVoice(); if (!v) return;   // no voice in this language: silent
    try { S.cancel(); var u = new window.SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 0.95; S.speak(u); } catch (e) {}
  }
  function hush() { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} }
  try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (e) {}
  var wake = null;
  function keepAwake(on) {
    try {
      if (on && navigator.wakeLock && !wake) navigator.wakeLock.request("screen").then(function (w) { wake = w; }, function () {});
      if (!on && wake) { wake.release(); wake = null; }
    } catch (e) {}
  }

  // ---------------------------------------------------------------- views
  var stopRun = null;
  function head(title, backHash) {
    return '<header class="en-head"><a class="en-back" href="' + (backHash == null ? "../" : backHash) + '" aria-label="' + esc(T("close")) + '">←</a><h1>' + esc(title) + "</h1></header>";
  }
  function home() {
    app.innerHTML = '<header class="hero en-hero"><a href="../"><img src="../live/logo.jpg" alt="Club Vòlei Santpedor"></a><div><h1>🏃 ' + esc(T("title")) + '</h1><p><a href="../">' + esc(T("back_club")) + "</a></p></div></header>" +
      '<p class="en-intro">' + esc(T("intro")) + "</p>" +
      '<a class="en-door" href="#escalfa"><b>' + esc(T("warm")) + "</b><span>" + esc(T("warm_sub")) + "</span></a>" +
      '<a class="en-door" href="#serveis"><b>' + esc(T("serves")) + "</b><span>" + esc(T("serves_sub")) + "</span></a>" +
      '<a class="en-door" href="#salt"><b>' + esc(T("jump")) + ' <i class="en-beta">' + esc(T("beta")) + "</i></b><span>" + esc(T("jump_sub")) + "</span></a>" +
      '<p class="en-note">' + esc(T("local")) + "</p>";
  }

  function card(key, emoji, title, sub) {
    var r = routine(key), st = stepsOf(r), last = lastDone(key);
    return '<article class="en-card"><div class="en-row"><span class="en-emoji">' + emoji + '</span><div class="en-grow"><b>' + esc(title) + '</b><span class="en-sub">' +
      esc(sub + " · " + T("min", minutes(st)) + " · " + T("ex", st.length)) + "</span>" + (last ? '<span class="en-sub">' + esc(T("last", VSP.shortDate ? VSP.shortDate(last) : last)) + "</span>" : "") +
      '</div><a class="btn primary" href="#rutina/' + key + '">' + esc(T("start")) + "</a></div></article>";
  }
  function warmList() {
    var lvl = parseInt(VSP.store("entrena_level") || "0", 10) || 0;
    var pkey = ["p", "q", "r"][lvl];
    var own = mine();
    app.innerHTML = head(T("warm").replace(/^\S+\s/, ""), "#") +
      card("m", "🏐", L(routine("m").title), L(routine("m").desc)) + card("b", "🏃", L(routine("b").title), L(routine("b").desc)) +
      card("k", "🦘", L(routine("k").title), L(routine("k").desc)) +
      '<article class="en-card"><div class="en-row"><span class="en-emoji">🛡️</span><div class="en-grow"><b>' + esc(L(routine("p").title)) + '</b><span class="en-sub">' +
      esc(L(routine("p").desc) + " · " + T("min", minutes(stepsOf(routine(pkey))))) + '</span></div><a class="btn primary" href="#rutina/' + pkey + '">' + esc(T("start")) + "</a></div>" +
      '<div class="en-chips" role="group">' + [0, 1, 2].map(function (l) { return '<button class="chip' + (l === lvl ? " on" : "") + '" data-level="' + l + '" aria-pressed="' + (l === lvl) + '">' + esc(T("level", l + 1)) + "</button>"; }).join("") + "</div>" +
      '<p class="en-sub">' + esc((R.levels[lang] || R.levels.ca || [])[lvl] || "") + '</p><p class="en-note">' + esc(T("prev_note")) + "</p></article>" +
      "<h2>" + esc(T("mine")) + "</h2>" +
      (own.length ? own.map(function (r) {
        var st = Codes.steps(r);
        return '<article class="en-card"><div class="en-row"><span class="en-emoji">✏️</span><div class="en-grow"><b>' + esc(r.t || "—") + '</b><span class="en-sub">' +
          esc(T("min", minutes(st)) + " · " + T("ex", st.length)) + '</span></div><a class="btn primary" href="#r=' + esc(r.code) + '&amp;go=1">' + esc(T("start")) + "</a>" +
          '<button class="btn ghost" data-del="' + esc(r.code) + '">' + esc(T("del")) + "</button></div></article>";
      }).join("") : '<p class="en-note">' + esc(T("mine_how")) + "</p>");
    app.querySelectorAll("[data-level]").forEach(function (b) { b.addEventListener("click", function () { VSP.store("entrena_level", b.getAttribute("data-level")); warmList(); }); });
    app.querySelectorAll("[data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        var c = b.getAttribute("data-del");
        VSP.storeJson("entrena_mine", VSP.storeJson("entrena_mine", undefined, []).filter(function (x) { return x !== c; }));
        warmList();
      });
    });
  }

  function received(hash) {
    var r = Codes.decode(hash);
    if (!r) { app.innerHTML = head(T("received"), "#escalfa") + '<p class="en-note">' + esc(T("bad_code")) + "</p>"; return; }
    if (/[&?]go=1/.test(hash)) { run(r.t, Codes.steps(r), "c:" + r.t); return; }
    var st = Codes.steps(r);
    app.innerHTML = head(T("received"), "#escalfa") + '<article class="en-card"><b>' + esc(r.t || "—") + '</b><p class="en-sub">' + esc(T("min", minutes(st)) + " · " + T("ex", st.length)) + "</p><ol>" +
      st.map(function (s) { return "<li>" + esc(s.n) + " · " + s.s + " s</li>"; }).join("") + '</ol><button class="btn primary" id="en-save">' + esc(T("save_start")) + "</button></article>";
    document.getElementById("en-save").addEventListener("click", function () { saveMine(r); location.hash = "#r=" + r.code + "&go=1"; });
  }

  /** E1/E2/E3 the pitch screen. */
  function run(title, steps, key) {
    var total = totalOf(steps), elapsed = 0, paused = false, ready = 3, timer = null, lastIndex = -1, done = false;
    document.body.classList.add("en-dark");
    keepAwake(true);
    app.innerHTML = '<div class="en-run"><div class="en-run-top"><a class="en-back" href="#escalfa" aria-label="' + esc(T("close")) + '">←</a><b class="en-grow">' + esc(title) +
      '</b><button class="en-sound" id="en-sound"></button></div><div class="en-segs" id="en-segs">' +
      steps.map(function (s) { return '<i data-w="' + s.s + '"></i>'; }).join("") + '</div><p class="en-count" id="en-count"></p>' +
      '<div class="en-stage"><div class="en-name"><p class="en-ready" id="en-ready"></p><h2 id="en-name"></h2><p id="en-desc"></p></div><div class="en-figbox" id="en-figbox"></div>' +
      '<p class="en-clock" id="en-clock"></p><p class="en-nextp" id="en-next"></p></div>' +
      '<div class="en-ctl"><button id="en-prev" aria-label="' + esc(T("prev")) + '">‹</button><button class="en-main" id="en-pause"></button><button id="en-skip" aria-label="' + esc(T("skip")) + '">›</button></div></div>';
    var segs = app.querySelectorAll("#en-segs i");
    segs.forEach(function (i) { i.style.flexGrow = i.getAttribute("data-w"); });
    var fig = window.VSPF ? VSPF.svg() : null, figAnim = "", raf = 0, t0 = performance.now();
    if (fig) document.getElementById("en-figbox").appendChild(fig);
    function animate(now) {
      if (fig && figAnim && VSPF.SPEED[figAnim]) VSPF.pose(fig, figAnim, (paused || ready > 0) ? 0.25 : ((now - t0) % VSPF.SPEED[figAnim]) / VSPF.SPEED[figAnim]);
      raf = requestAnimationFrame(animate);
    }
    raf = requestAnimationFrame(animate);
    function at(e) { var t = e; for (var i = 0; i < steps.length; i++) { if (t < steps[i].s) return [i, steps[i].s - t]; t -= steps[i].s; } return [steps.length, 0]; }
    function startOf(i) { var s = 0; for (var k = 0; k < i && k < steps.length; k++) s += steps[k].s; return s; }
    function soundBtn() { var b = document.getElementById("en-sound"); b.textContent = soundOn() ? "🔊" : "🔇"; b.setAttribute("aria-label", T(soundOn() ? "sound_off" : "sound_on")); }
    function draw() {
      var p = at(elapsed), i = p[0], left = p[1];
      if (i >= steps.length) { finish(); return; }
      var s = steps[i];
      segs.forEach(function (el, k) { el.className = k < i ? "d" : (k === i ? "n" : ""); });
      document.getElementById("en-count").textContent = T("count", i + 1, steps.length, clock(total - elapsed));
      document.getElementById("en-ready").textContent = ready > 0 ? T("ready") : "";
      document.getElementById("en-name").textContent = s.n;
      document.getElementById("en-desc").textContent = s.d;
      var c = document.getElementById("en-clock");
      c.textContent = ready > 0 ? String(ready) : clock(left);
      c.classList.toggle("warn", ready === 0 && left <= 3);
      document.getElementById("en-next").textContent = steps[i + 1] ? T("next", steps[i + 1].n) : "";
      document.getElementById("en-pause").textContent = paused ? "▶" : "❚❚";
      document.getElementById("en-pause").setAttribute("aria-label", T(paused ? "resume" : "pause"));
      figAnim = s.a && window.VSPF && VSPF.SPEED[s.a] ? s.a : "";
      document.getElementById("en-figbox").hidden = !figAnim;
      if (i !== lastIndex && ready === 0) { lastIndex = i; say(T("now", s.n, s.s)); }
    }
    function tick() {
      if (paused) return;
      if (ready > 0) {
        if (ready === 3) say(T("ready"));
        beep(); ready--;
        if (ready === 0) whistle();
        draw(); return;
      }
      elapsed++;
      var p = at(elapsed), i = p[0], left = p[1];
      if (i < steps.length) {
        if (left === 10 && steps[i].s >= 25) say(T("ten"));
        if (left >= 1 && left <= 3) beep();
        if (left === steps[i].s) whistle();
      }
      draw();
    }
    function finish() {
      if (done) return;
      done = true; clearInterval(timer); cancelAnimationFrame(raf); keepAwake(false);
      whistle(); say(T("done_say")); markDone(key);
      app.querySelector(".en-stage").innerHTML = '<p class="en-done">🏆</p><h2>' + esc(T("done")) + '</h2><a class="btn primary" href="#escalfa">' + esc(T("finish")) + "</a>";
      app.querySelector(".en-ctl").hidden = true;
      segs.forEach(function (el) { el.className = "d"; });
      document.getElementById("en-count").textContent = "";
    }
    document.getElementById("en-sound").addEventListener("click", function () { VSP.store("entrena_sound", soundOn() ? "0" : null); if (!soundOn()) hush(); soundBtn(); });
    document.getElementById("en-pause").addEventListener("click", function () { audio(); paused = !paused; if (paused) hush(); draw(); });
    document.getElementById("en-prev").addEventListener("click", function () {
      var p = at(elapsed), i = p[0];
      if (i >= steps.length) i = steps.length - 1;
      var into = steps[i].s - p[1];
      ready = 0; elapsed = startOf(into < 3 && i > 0 ? i - 1 : i); lastIndex = -1; draw();
    });
    document.getElementById("en-skip").addEventListener("click", function () { var i = at(elapsed)[0]; ready = 0; elapsed = Math.min(total, startOf(i + 1)); lastIndex = -1; draw(); });
    soundBtn(); audio(); draw();
    timer = setInterval(tick, 1000);
    stopRun = function () { clearInterval(timer); cancelAnimationFrame(raf); keepAwake(false); hush(); document.body.classList.remove("en-dark"); };
  }

  // ---------------------------------------------------------------- 🎯 serves
  function serves() {
    var c = { i: 0, o: 0, a: 0 }, undo = [], series = parseInt(VSP.store("entrena_series") || "0", 10) || 0;
    function pct(x) { var t = x.i + x.o + x.a; return t ? Math.round((x.i + x.a) * 100 / t) : 0; }
    function history() { return VSP.storeJson("entrena_serves", undefined, []); }
    function draw() {
      var t = c.i + c.o + c.a, h = history();
      var pts = h.slice(0, 12).reverse();
      var svg = "";
      if (pts.length) {
        var W = 300, H = 110, n = pts.length;
        var xy = pts.map(function (p, k) { return [n === 1 ? W / 2 : 14 + (W - 28) * k / (n - 1), H - 12 - (H - 30) * p.p / 100]; });
        svg = '<svg class="en-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(T("evo")) + '"><polyline points="' + xy.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + '"/>' +
          xy.map(function (q, k) { return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="4"/><text x="' + q[0].toFixed(1) + '" y="' + (q[1] - 8).toFixed(1) + '">' + pts[k].p + "</text>"; }).join("") + "</svg>";
      }
      var done = series && t ? ((t - 1) % series) + 1 : 0;
      app.innerHTML = head(T("serves").replace(/^\S+\s/, ""), "#") +
        '<div class="en-chips">' + [0, 5, 10].map(function (n) { return '<button class="chip' + (n === series ? " on" : "") + '" data-series="' + n + '" aria-pressed="' + (n === series) + '">' + esc(n ? T("series", n) : T("free")) + "</button>"; }).join("") + "</div>" +
        '<p class="en-line"><b>' + esc(T("me")) + "</b> · " + esc(T("s_line", c.i + c.a, t, pct(c), c.a)) + "</p>" +
        (series ? '<div class="en-dots">' + Array.apply(null, Array(series)).map(function (_, k) { return "<i" + (k < done ? ' class="d"' : "") + "></i>"; }).join("") + '</div><p class="en-sub">' + esc(T("s_series", series, (t % series) + 1)) + "</p>" : "") +
        '<div class="en-big"><button class="en-in" data-r="i">' + esc(T("s_in")) + '</button><button class="en-out" data-r="o">' + esc(T("s_out")) + '</button><button class="en-ace" data-r="a">' + esc(T("s_ace")) + "</button></div>" +
        '<div class="en-row"><button class="btn ghost" id="en-undo"' + (undo.length ? "" : " disabled") + ">" + esc(T("undo")) + '</button><span class="en-grow"></span><button class="btn primary" id="en-ssave"' + (t ? "" : " disabled") + ">" + esc(T("save")) + "</button></div>" +
        (h.length ? "<h2>" + esc(T("evo")) + "</h2>" + svg + "<h2>" + esc(T("history")) + '</h2><ul class="en-list">' + h.map(function (x) { return "<li>" + esc((VSP.shortDate ? VSP.shortDate(x.d) : x.d) + " · " + T("s_line", x.i + x.a, x.i + x.o + x.a, x.p, x.a)) + "</li>"; }).join("") + "</ul>" +
          '<div class="en-row"><button class="btn ghost" id="en-share">' + esc(T("share")) + '</button><button class="btn ghost" id="en-clear">' + esc(T("clear")) + "</button></div>" : "") +
        '<p class="en-note">' + esc(T("local")) + "</p>";
      app.querySelectorAll("[data-series]").forEach(function (b) { b.addEventListener("click", function () { series = parseInt(b.getAttribute("data-series"), 10); VSP.store("entrena_series", series ? String(series) : null); draw(); }); });
      app.querySelectorAll("[data-r]").forEach(function (b) {
        b.addEventListener("click", function () {
          var r = b.getAttribute("data-r"); c[r]++; undo.push(r);
          try { if (navigator.vibrate) navigator.vibrate(r === "o" ? 30 : 60); } catch (e) {}
          if (series && (c.i + c.o + c.a) % series === 0) tone(660, 300, 0.2);
          draw();
        });
      });
      document.getElementById("en-undo").addEventListener("click", function () { var r = undo.pop(); if (r && c[r] > 0) c[r]--; draw(); });
      document.getElementById("en-ssave").addEventListener("click", function () {
        var list = history(); list.unshift({ d: new Date().toISOString().slice(0, 10), i: c.i, o: c.o, a: c.a, p: pct(c) });
        VSP.storeJson("entrena_serves", list.slice(0, 40)); c = { i: 0, o: 0, a: 0 }; undo = []; VSP.toast(T("saved")); draw();
      });
      var sh = document.getElementById("en-share");
      if (sh) sh.addEventListener("click", function () {
        var x = history()[0], text = "🎯 " + T("serves").replace(/^\S+\s/, "") + " · " + x.d + "\n" + T("s_line", x.i + x.a, x.i + x.o + x.a, x.p, x.a);
        if (navigator.share) navigator.share({ text: text }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { VSP.toast("✔"); }, function () {});
      });
      var cl = document.getElementById("en-clear");
      if (cl) cl.addEventListener("click", function () { VSP.store("entrena_serves", null); draw(); });
    }
    draw();
  }

  // ---------------------------------------------------------------- 🦘 the jump test (a provar)
  /** Free fall below 0.4 g between 200 and 1000 ms → h = g·t²/8 (the app's JumpDetector). Pure. */
  function Detector() { this.start = -1; }
  Detector.prototype.feed = function (tMs, g) {
    if (g < 0.4) { if (this.start < 0) this.start = tMs; return null; }
    if (this.start < 0) return null;
    var ms = tMs - this.start; this.start = -1;
    if (ms < 200 || ms > 1000) return null;
    var t = ms / 1000; return 9.81 * t * t / 8 * 100;
  };
  function jump() {
    var jumps = [], phase = "idle", count = 3, det = new Detector(), listening = false, timers = [];
    var hist = VSP.storeJson("entrena_jumps", undefined, []);
    var record = hist.reduce(function (m, x) { return Math.max(m, x.cm); }, 0) || null;
    function later(f, ms) { timers.push(setTimeout(f, ms)); }
    function onMotion(e) {
      var a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
      var g = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) / 9.81;
      var h = det.feed(e.timeStamp || performance.now(), g);
      if (h != null && phase === "armed") landed(h);
    }
    function listen(on) {
      if (on && !listening) { window.addEventListener("devicemotion", onMotion); listening = true; }
      if (!on && listening) { window.removeEventListener("devicemotion", onMotion); listening = false; }
    }
    function landed(h) {
      jumps.push(h);
      try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) {}
      var best = Math.max.apply(null, jumps), rec = record != null && h > record && h >= best;
      say(Math.round(h) + " " + T("j_cm") + (rec ? ". " + T("j_record") : ""));
      if (jumps.length >= 3) {
        phase = "result"; listen(false); keepAwake(false);
        hist.unshift({ d: new Date().toISOString().slice(0, 10), cm: Math.round(best * 10) / 10 });
        hist = hist.slice(0, 60); VSP.storeJson("entrena_jumps", hist);
        later(function () { say(T("j_best") + ": " + Math.round(best) + " " + T("j_cm")); }, 1800);
        record = Math.max(record || 0, best);
      } else { phase = "countdown"; later(countdown, 2200); }
      draw();
    }
    function countdown() {
      if (phase !== "countdown") return;
      say(T("j_ready"));
      count = 3; draw();
      [1, 2, 3].forEach(function (k) {
        later(function () { if (phase !== "countdown") return; count = 4 - k; beep(); draw(); }, 600 + k * 900);
      });
      later(function () { if (phase !== "countdown") return; count = 0; tone(1200, 300, 0.2); say(T("j_go")); phase = "armed"; draw(); }, 600 + 4 * 900);
    }
    function begin() {
      audio();
      var go = function () { jumps = []; phase = "countdown"; listen(true); keepAwake(true); countdown(); draw(); };
      if (typeof window.DeviceMotionEvent === "undefined") { VSP.toast(T("j_nosensor")); return; }
      if (typeof DeviceMotionEvent.requestPermission === "function") {
        DeviceMotionEvent.requestPermission().then(function (r) { if (r === "granted") go(); else VSP.toast(T("j_denied")); }, function () { VSP.toast(T("j_denied")); });
      } else go();
    }
    function draw() {
      var best = jumps.length ? Math.max.apply(null, jumps) : null;
      var big = phase === "countdown" ? (count > 0 ? String(count) : "⬆️") : phase === "armed" ? (jumps.length ? String(Math.round(jumps[jumps.length - 1])) : "⬆️") :
        phase === "result" ? String(Math.round(best)) : "⬆️";
      var label = phase === "idle" ? "" : phase === "result" ? T("j_best3") : T("j_n", Math.min(3, jumps.length + 1));
      app.innerHTML = head(T("jump").replace(/^\S+\s/, ""), "#") + '<p class="en-beta-note"><i class="en-beta">' + esc(T("beta")) + "</i> " + esc(T("j_beta")) + "</p>" +
        '<div class="en-dots en-dots3">' + [0, 1, 2].map(function (k) { return "<i" + (k < jumps.length ? ' class="d"' : "") + "></i>"; }).join("") + "</div>" +
        '<p class="en-label">' + esc(label) + '</p><div class="en-circle"><b>' + esc(big) + "</b><span>" + esc(phase === "countdown" ? T("j_ready") : phase === "armed" && !jumps.length ? T("j_go") : phase === "idle" ? "" : T("j_cm")) + "</span></div>" +
        (jumps.length ? '<p class="en-line">' + jumps.map(function (h, k) { return (k + 1) + " · " + Math.round(h) + " cm"; }).join(" &nbsp; ") + "</p>" : "") +
        '<div class="en-row en-center">' + (phase === "idle" || phase === "result" ? '<button class="btn primary" id="en-jgo">' + esc(T(phase === "idle" ? "j_start" : "j_again")) + "</button>" :
          '<button class="btn ghost" id="en-jstop">' + esc(T("j_stop")) + "</button>") + "</div>" +
        '<p class="en-sub">' + esc(T("j_how")) + "</p>" + (record ? '<p class="en-line">' + esc(T("j_rec", Math.round(record))) + "</p>" : "") +
        (hist.length ? "<h2>" + esc(T("history")) + '</h2><ul class="en-list">' + hist.slice(0, 12).map(function (x) { return "<li>" + esc((VSP.shortDate ? VSP.shortDate(x.d) : x.d) + " · " + Math.round(x.cm) + " cm") + "</li>"; }).join("") + "</ul>" : "") +
        '<p class="en-note">' + esc(T("j_tip")) + " " + esc(T("local")) + "</p>";
      var g = document.getElementById("en-jgo"); if (g) g.addEventListener("click", begin);
      var s = document.getElementById("en-jstop"); if (s) s.addEventListener("click", function () { phase = "idle"; jumps = []; listen(false); keepAwake(false); timers.forEach(clearTimeout); timers = []; draw(); });
    }
    draw();
    stopRun = function () { listen(false); keepAwake(false); timers.forEach(clearTimeout); hush(); };
  }

  // ---------------------------------------------------------------- router
  function route() {
    if (stopRun) { stopRun(); stopRun = null; }
    document.body.classList.remove("en-dark");
    var h = decodeURIComponent(location.hash || "");
    window.scrollTo(0, 0);
    if (h.indexOf("#r=") === 0 || h.indexOf("VSP-ESC-") >= 0) return received(h);
    if (h.indexOf("#rutina/") === 0) {
      var k = h.slice(8), r = routine(k);
      if (r) { var lv = ["p", "q", "r"].indexOf(k); return run(L(r.title) + (lv >= 0 ? " · " + T("level", lv + 1) : ""), stepsOf(r), k); }
    }
    if (h === "#escalfa") return warmList();
    if (h === "#serveis") return serves();
    if (h === "#salt") return jump();
    home();
  }
  window.addEventListener("hashchange", route);
  route();
  window.VSPE = { Codes: Codes, Detector: Detector, T: T };   // tests
})();
