/*
 * Vòlei Santpedor · jocs: 🔊 sounds and 📳 vibration of the games (app 01.68.02, J-21/J-24, GameFeedback.kt).
 * The sounds are made by the browser (Web Audio): no files, no copyright. «🔊 Sons» is off at first, «📳 Vibració»
 * on; both switches are in the games hub and kept in this browser (localStorage jocs_snd / jocs_vib).
 */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};

  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {}
    return null;
  }

  /** Vibration of each kind (ms on/off…); none for a hit (each game already vibrates). */
  var PATTERNS = { miss: [45, 70, 45], star: [30, 60, 30, 60, 30], record: [80, 70, 80, 70, 220], over: [160], phase: [25, 40, 60], thud: [30], bell: [20] };

  var ctx = null;
  function audio() {
    if (ctx) return ctx;
    var A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    try { ctx = new A(); } catch (e) { ctx = null; }
    return ctx;
  }

  /** A tone from [f0] to [f1] Hz, starting [at] s from now, [dur] s long. */
  function tone(c, f0, f1, at, dur, type, gain) {
    var o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + at;
    o.type = type || "sine";
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.25, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  /** A short applause: filtered noise bursts. */
  function claps(c, at) {
    var len = Math.floor(c.sampleRate * 0.9), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      var k = (i / c.sampleRate * 14) % 1;
      d[i] = (Math.random() * 2 - 1) * Math.exp(-k * 9) * (1 - i / len) * 0.5;
    }
    var s = c.createBufferSource(), f = c.createBiquadFilter();
    f.type = "bandpass"; f.frequency.value = 1800;
    s.buffer = buf; s.connect(f); f.connect(c.destination);
    s.start(c.currentTime + at);
  }

  var SOUNDS = {
    hit: function (c) { tone(c, 880, 1320, 0, 0.07, "sine", 0.22); },
    hitBig: function (c) { tone(c, 1046, 1400, 0, 0.06, "sine", 0.24); tone(c, 1400, 1760, 0.06, 0.08, "sine", 0.24); },
    miss: function (c) { tone(c, 330, 150, 0, 0.24, "triangle", 0.3); },
    start: function (c) { tone(c, 3000, 3100, 0, 0.35, "square", 0.05); },
    star: function (c) { tone(c, 1046, 1046, 0, 0.09); tone(c, 1318, 1318, 0.09, 0.09); tone(c, 1568, 1568, 0.18, 0.18); },
    record: function (c) {
      [784, 1046, 1318].forEach(function (f, i) { tone(c, f, f, i * 0.08, 0.08); });
      tone(c, 1568, 1568, 0.24, 0.24, "sine", 0.28); claps(c, 0.45);
    },
    over: function (c) { tone(c, 523, 262, 0, 0.45, "sine", 0.26); },
    phase: function (c) { tone(c, 660, 990, 0, 0.1); tone(c, 990, 1320, 0.1, 0.14); },
    // 🥚 vsp-v90: the 12 grapes' chime and the tió's stick
    bell: function (c) { [[1, 0.22], [2, 0.12], [2.4, 0.08], [3, 0.05]].forEach(function (p) { tone(c, 392 * p[0], 392 * p[0], 0, 1.4, "sine", p[1]); }); },
    thud: function (c) { tone(c, 140, 60, 0, 0.18, "sine", 0.35); }
  };

  var X = VSPG.sfx = {
    soundsOn: function () { return store("jocs_snd") === "1"; },
    vibrationOn: function () { return store("jocs_vib") !== "0"; },
    setSounds: function (on) { store("jocs_snd", on ? "1" : "0"); if (on) X.play("star"); },
    setVibration: function (on) { store("jocs_vib", on ? "1" : "0"); },
    /** A plain vibration (the games' own haptics), only if it is on. */
    vibrate: function (ms) { try { if (X.vibrationOn() && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} },
    /** A sound (if on) and its vibration (if on). kind: hit, hitBig, miss, start, star, record, over, phase. */
    play: function (kind) {
      if (X.soundsOn() && SOUNDS[kind]) {
        var c = audio();
        if (c) { try { if (c.state === "suspended") c.resume(); SOUNDS[kind](c); } catch (e) {} }
      }
      if (PATTERNS[kind]) X.vibrate(PATTERNS[kind]);
    },
    /** ✨ S16 (app 02.00.01) the golden room's tune (CreditsMusic of the app): asked for with a button, so it plays even with the sounds off. */
    tune: function () {
      var c = audio();
      if (!c) return;
      try { if (c.state === "suspended") c.resume(); } catch (e) {}
      var T = [[392, .5], [392, .5], [392, .5], [523.25, 2], [0, .5], [659.25, .5], [587.33, .5], [523.25, .5], [783.99, 2], [0, .5],
        [659.25, .5], [698.46, .5], [659.25, .5], [587.33, 1], [523.25, 1], [587.33, 1], [392, .5], [392, .5], [523.25, 1], [659.25, 1], [783.99, 1], [1046.5, 3]];
      var beat = 60 / 140, at = 0.05;
      T.forEach(function (n) { if (n[0]) { tone(c, n[0], n[0], at, n[1] * beat * 0.95, "triangle", 0.22); tone(c, n[0] * 2, n[0] * 2, at, n[1] * beat * 0.6, "sine", 0.05); } at += n[1] * beat; });
    },
    /** The end of a game: record > new star > over. */
    endKind: function (record, newStars) { return record ? "record" : newStars > 0 ? "star" : "over"; },
    /** Points from [before] to [after]: hit, hitBig or nothing (a new game). */
    scoreKind: function (before, after) { return after - before >= 2 ? "hitBig" : after > before ? "hit" : null; }
  };
})();
