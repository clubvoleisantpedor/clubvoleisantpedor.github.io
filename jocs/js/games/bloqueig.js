/* Club Vòlei Santpedor — jocs web: «Bloqueig».
 * Port of the Android app (extras/Block.kt + BlockLogic in GamesLogic.kt): same windows, speeds and scoring.
 * Tap to jump and block when the spike is in the light zone by the net. Perfect +2, good +1, early/late: a life. */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  var tr = VSPG.t || function (k) { return k; };
  VSPG.logic = VSPG.logic || {};

  // the shared drawing kit VSPG.gk is in js/gamekit.js (J-6)

  var gk = VSPG.gk, ext = gk.ext;

  // ------------------------------------------------------------------ pure logic (BlockLogic)
  // p: distance of the attack to the net, 1 = it is hit at the right edge, 0 = at the net.
  // While pause > 0 the last attack is resolved (last) and the ball bounces back (block) or goes on.
  var POINTS = { PERFECT: 2, GOOD: 1, EARLY: 0, LATE: 0 };
  var L = {
    LIVES: 3,
    SWEET: 0.10,          // ideal distance to the net
    PERFECT_WINDOW: 0.04, // |p - SWEET| <= this: perfect
    GOOD_WINDOW: 0.12,    // |p - SWEET| <= this: good
    MISS_AT: -0.08,       // the ball has passed: late
    PAUSE: 0.75,
    JUMP: 0.4,
    POINTS: POINTS
  };
  L.ZONE_START = L.SWEET + L.GOOD_WINDOW;
  L.ZONE_END = L.SWEET - L.GOOD_WINDOW;

  /** Attack speed (field fractions per second), faster with the score, capped. */
  L.speed = function (score) { return 0.45 + Math.min(score, 60) * 0.02; };

  // 🔥 J-11 (app 01.68.02) phases: from 20 points feints (slow, then a sudden hit), from 40 quick attacks (closer)
  L.NORMAL = 0; L.FEINT = 1; L.QUICK = 2; L.PHASE_EVERY = 20; L.FEINT_CHANCE = 0.3; L.QUICK_CHANCE = 0.25;
  L.FEINT_AT = 0.55; L.FEINT_SLOW = 0.6; L.FEINT_FAST = 1.7; L.QUICK_START = 0.6;
  L.phase = function (score) { return 1 + Math.min(Math.floor(score / L.PHASE_EVERY), 2); };
  L.kind = function (score, roll) {
    var ph = L.phase(score);
    if (ph >= 3 && roll < L.QUICK_CHANCE) return L.QUICK;
    if (ph >= 2 && roll >= 1 - L.FEINT_CHANCE) return L.FEINT;
    return L.NORMAL;
  };
  L.speedAt = function (s) { return s.kind === L.FEINT ? s.speed * (s.p > L.FEINT_AT ? L.FEINT_SLOW : L.FEINT_FAST) : s.speed; };

  L.state = function (p) {
    return ext({ p: 1, speed: L.speed(0), score: 0, lives: L.LIVES, pause: 0, last: null, jump: 0, kind: L.NORMAL }, p || {});
  };
  L.over = function (s) { return s.lives <= 0; };
  L.attacking = function (s) { return s.pause <= 0 && !L.over(s); };

  L.judge = function (p) {
    var d = p - L.SWEET;
    if (Math.abs(d) <= L.PERFECT_WINDOW) return "PERFECT";
    if (Math.abs(d) <= L.GOOD_WINDOW) return "GOOD";
    return d > 0 ? "EARLY" : "LATE";
  };
  L.inZone = function (p) { return p <= L.ZONE_START && p >= L.ZONE_END; };

  function resolve(s, hit) {
    return ext(s, {
      score: s.score + POINTS[hit],
      lives: POINTS[hit] === 0 ? Math.max(0, s.lives - 1) : s.lives,
      pause: L.PAUSE, last: hit
    });
  }

  /** The player taps (jumps). Ignored (same object) while in the air or between attacks. */
  L.tap = function (s) {
    if (!L.attacking(s) || s.jump > 0) return s;
    return ext(resolve(s, L.judge(s.p)), { jump: L.JUMP });
  };

  /** Advances [dt] s; [jitter] in [0.9, 1.1] varies the speed of the next attack, [roll] in [0, 1) its kind. */
  L.step = function (s, dt, jitter, roll) {
    if (jitter == null) jitter = 1;
    if (roll == null) roll = 0.5;
    var jump = Math.max(0, s.jump - dt);
    if (s.pause > 0) {
      var blocked = s.last === "PERFECT" || s.last === "GOOD";
      var p = s.p + (blocked ? 1.4 : -1) * s.speed * dt;
      var pause = s.pause - dt;
      if (pause <= 0 && !L.over(s)) {
        var k = L.kind(s.score, roll);
        return ext(s, { p: k === L.QUICK ? L.QUICK_START : 1, speed: L.speed(s.score) * jitter, pause: 0, jump: jump, kind: k });
      }
      return ext(s, { p: p, pause: Math.max(0, pause), jump: jump });
    }
    if (L.over(s)) return ext(s, { jump: jump });
    var np = s.p - L.speedAt(s) * dt;
    return np < L.MISS_AT ? resolve(ext(s, { p: np, jump: jump }), "LATE") : ext(s, { p: np, jump: jump });
  };
  VSPG.logic.bloqueig = L;

  // ------------------------------------------------------------------ field geometry (fractions of the play field)
  var F = {
    NET_X: 0.32, NET_TOP: 0.42, FLOOR: 0.86,
    RUN: 0.62, // horizontal distance covered from p = 1 to the net
    x: function (p, w) { return w * (F.NET_X + p * F.RUN); },
    y: function (p, h) {
      return p >= 0 ? h * (F.NET_TOP - 0.04 - p * 0.2) : Math.min(h * (F.NET_TOP - 0.04) - p * h * 3, h * F.FLOOR);
    }
  };
  var LABELS = {
    PERFECT: [tr("blk.perfect"), gk.C.accent], GOOD: [tr("blk.good"), "#FFFFFF"],
    EARLY: [tr("blk.early"), gk.C.bad], LATE: [tr("blk.late"), gk.C.bad]
  };

  // ------------------------------------------------------------------ game
  function start(stage, api) {
    var offs = [], rnd = api.rnd, playing = true;
    var S = gk.surface(stage, function () { draw(); });
    var state = L.state({ speed: L.speed(0) });
    api.setScore(0); api.setLives(L.LIVES);

    function draw() {
      var c = S.ctx, w = S.w, h = S.h, C = gk.C, px = gk.px;
      var st = state;
      gk.bg(c, w, h);
      gk.text(c, api, w, String(st.score), w / 2, 8, 110, "rgba(255,255,255,0.25)", "center", "top");
      var floor = h * F.FLOOR, netX = w * F.NET_X, netTop = h * F.NET_TOP;
      // floor and block zone (good: light, perfect: stronger)
      c.fillStyle = gk.rgba("#E07B39", 0.35); c.fillRect(0, floor, w, h - floor);
      var zx0 = F.x(Math.max(0, L.ZONE_END), w), zx1 = F.x(L.ZONE_START, w);
      c.fillStyle = gk.rgba(C.accent, 0.12); c.fillRect(zx0, 0, zx1 - zx0, floor);
      var px0 = F.x(L.SWEET - L.PERFECT_WINDOW, w), px1 = F.x(L.SWEET + L.PERFECT_WINDOW, w);
      c.fillStyle = gk.rgba(C.accent, 0.22); c.fillRect(px0, 0, px1 - px0, floor);
      // net: post, mesh and white band
      gk.line(c, netX, netTop, netX, floor, "rgba(255,255,255,0.7)", px(4));
      for (var yy = netTop; yy < netTop + h * 0.16; yy += px(10))
        gk.line(c, netX - px(6), yy, netX + px(6), yy, "rgba(255,255,255,0.3)", px(1.5));
      c.fillStyle = "#FFFFFF"; c.fillRect(netX - px(7), netTop - px(4), px(14), px(8));
      // the blocker (left of the net), jumping with both hands up
      var jumpK = st.jump > 0 ? Math.sin(Math.PI * (1 - st.jump / L.JUMP)) : 0;
      var lift = jumpK * h * 0.14;
      var bodyW = w * 0.09, bodyH = h * 0.17;
      var bx = netX - w * 0.07;
      var bodyTop = floor - bodyH - h * 0.03 - lift;
      c.fillStyle = C.dark; gk.rr(c, bx - bodyW / 2, bodyTop, bodyW, bodyH, bodyW / 3); c.fill();
      gk.circle(c, bx, bodyTop - bodyW * 0.45, bodyW * 0.42, C.skin);
      var handY = bodyTop - bodyH * (0.35 + jumpK * 0.35);
      gk.line(c, bx - bodyW * 0.3, bodyTop + px(6), netX - px(4), handY, C.skin, bodyW * 0.22, true);
      gk.line(c, bx + bodyW * 0.3, bodyTop + px(6), netX + px(6), handY + px(4), C.skin, bodyW * 0.22, true);
      c.fillStyle = C.accent; c.fillRect(bx - bodyW / 2, bodyTop + bodyH * 0.55, bodyW, bodyH * 0.12);
      // the attack
      if (st.p <= 1.05) {
        // 🔥 J-11 a slow feint has a dashed yellow ring; a quick attack a trail
        var ax = F.x(st.p, w), ay = F.y(st.p, h), ar = w * 0.05;
        if (st.pause <= 0 && st.kind === L.FEINT && st.p > L.FEINT_AT) {
          c.save(); c.setLineDash([10, 8]); gk.circle(c, ax, ay, ar * 1.5, "rgba(255,213,79,0.6)", px(3)); c.restore();
        }
        if (st.pause <= 0 && st.kind === L.QUICK) for (var tk = 1; tk <= 2; tk++) gk.circle(c, ax + ar * 0.9 * tk, ay - ar * 0.3 * tk, ar * 0.9, "rgba(255,255,255," + (0.18 / tk) + ")");
        gk.pili(c, F.x(st.p, w), F.y(st.p, h), w * 0.05,
          (st.last === "EARLY" || st.last === "LATE") ? "wink" : "focus", "spiker");
      }
      if (st.pause > 0 && st.last) {
        var lb = LABELS[st.last];
        gk.text(c, api, w, lb[0], w / 2, h / 2 - 60, 30, lb[1]);
      }
    }

    function frame(dt) {
      S.fit();
      if (!playing) return;
      var s = state;
      // the random numbers only when a new attack starts (as the app)
      var next = (s.pause > 0 && s.pause - dt <= 0) ? L.step(s, dt, 0.9 + rnd() * 0.2, rnd()) : L.step(s, dt);
      if (next.lives !== s.lives) api.setLives(next.lives);
      state = next;
      draw();
      if (L.over(next) && next.pause <= 0) {
        playing = false;
        stopLoop();
        api.end(next.score);
      }
    }

    gk.on(offs, S.el, "pointerdown", function (ev) {
      ev.preventDefault();
      if (!playing) return;
      var cur = state;
      var next = L.tap(cur);
      if (next !== cur) {
        state = next;
        if (next.score !== cur.score) { api.setScore(next.score); if (api.phase) api.phase(L.phase(next.score), "block"); }
        if (next.lives !== cur.lives) api.setLives(next.lives);
        api.haptic(POINTS[next.last] > 0 ? 30 : 10);
        draw();
      }
    });
    gk.on(offs, S.el, "contextmenu", function (ev) { ev.preventDefault(); });

    draw();
    var stopLoop = gk.loop(api, frame);
    return {
      stop: function () {
        playing = false;
        stopLoop();
        while (offs.length) offs.pop()();
        S.destroy();
      },
      /** For tests. */
      state: function () { return { s: state, playing: playing, w: S.w, h: S.h }; }
    };
  }

  VSPG.games.register({
    id: "bloqueig",
    title: tr("game.bloqueig"),
    emoji: "✋",
    help: tr("help.bloqueig"),
    lives: L.LIVES,
    action: true,
    start: start
  });
})();
