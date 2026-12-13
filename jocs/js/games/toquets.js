/* Club Vòlei Santpedor — jocs web: «Toquets».
 * Port of the Android app (extras/KeepyUppy.kt + GamePhysics in FunLogic.kt): same physics and scoring.
 * Tap the ball to keep it in the air; the more touches, the faster it falls. No lives: the floor ends it. */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  VSPG.logic = VSPG.logic || {};

  // the shared drawing kit VSPG.gk is in js/gamekit.js (J-6)

  var gk = VSPG.gk;
  var tr = VSPG.t || function (k) { return k; };

  // ------------------------------------------------------------------ pure logic (GamePhysics)
  // Units: px of the play field, seconds. A ball is { x, y, vx, vy }.
  var L = {
    /** From this many touches the ball turns into the Pili "rematador". */
    SPIKER_FROM: 20
  };
  L.radius = function (w) { return w * 0.11; };
  L.gravity = function (h, touches) { return h * (1.25 + Math.min(touches, 40) * 0.025); };
  L.start = function (w, h) { return { x: w / 2, y: h * 0.35, vx: 0, vy: 0 }; };

  /** Advances [dt] s; returns null when the ball reaches the floor (game over). */
  L.step = function (b, dt, w, h, touches) {
    var r = L.radius(w);
    var vx = b.vx;
    var vy = b.vy + L.gravity(h, touches) * dt;
    var x = b.x + vx * dt;
    var y = b.y + vy * dt;
    if (x < r) { x = r; vx = -vx * 0.8; }
    if (x > w - r) { x = w - r; vx = -vx * 0.8; }
    if (y > h - r) return null;
    if (y < r && vy < 0) vy = -vy * 0.5;
    return { x: x, y: Math.max(y, r), vx: vx, vy: vy };
  };

  /** A tap: kicks the ball up (and sideways, away from the tap) if it hits; null if it misses. */
  L.kick = function (b, tapX, tapY, w, h, touches) {
    var r = L.radius(w);
    var dx = b.x - tapX;
    var dy = b.y - tapY;
    if (dx * dx + dy * dy > (r * 1.6) * (r * 1.6)) return null;
    var up = Math.sqrt(2 * L.gravity(h, touches) * h * 0.42);
    return { x: b.x, y: b.y, vy: -up, vx: (dx / r) * w * 0.9 + b.vx * 0.3 };
  };
  // ------------------------------------------------------------------ secret version «Malabars» (SecretVersionsA.kt MalabarsLogic)
  /** Toquets with a second ball at SECOND_AT touches and a third at THIRD_AT; any ball down = game over. */
  var M = { SECOND_AT: 5, THIRD_AT: 15, MAX_BALLS: 3 };
  M.ballsFor = function (touches) { return touches >= M.THIRD_AT ? 3 : touches >= M.SECOND_AT ? 2 : 1; };
  /** Difficulty handed to the physics: gravity grows half as fast as in Toquets. */
  M.pace = function (touches) { return Math.floor(touches / 2); };
  M.start = function (w, h) { return [L.start(w, h)]; };
  /** A new ball, still, near the top, at the lane (¼, ½, ¾ of the width) farthest from the balls in play. */
  M.spawn = function (balls, w, h) {
    var lanes = [0.25, 0.5, 0.75].map(function (f) { return f * w; }), x = w / 2, bestD = -1;
    lanes.forEach(function (lane) {
      var d = Infinity;
      balls.forEach(function (b) { d = Math.min(d, Math.abs(b.x - lane)); });
      if (d > bestD) { bestD = d; x = lane; }
    });
    return { x: x, y: h * 0.15, vx: 0, vy: 0 };
  };
  /** Advances every ball; null as soon as one reaches the floor. */
  M.step = function (balls, dt, w, h, touches) {
    var out = [];
    for (var i = 0; i < balls.length; i++) {
      var n = L.step(balls[i], dt, w, h, M.pace(touches));
      if (n === null) return null;
      out.push(n);
    }
    return out;
  };
  /** A tap: kicks the nearest ball within reach (null if it misses all); a new ball enters at SECOND_AT / THIRD_AT. */
  M.kick = function (balls, tapX, tapY, w, h, touches) {
    var order = balls.map(function (b, i) { return i; }).sort(function (a, b) {
      function d2(k) { var dx = balls[k].x - tapX, dy = balls[k].y - tapY; return dx * dx + dy * dy; }
      return d2(a) - d2(b);
    });
    for (var j = 0; j < order.length; j++) {
      var i = order[j];
      var kicked = L.kick(balls[i], tapX, tapY, w, h, M.pace(touches));
      if (!kicked) continue;
      var next = balls.slice();
      next[i] = kicked;
      while (next.length < Math.min(M.MAX_BALLS, M.ballsFor(touches + 1))) next.push(M.spawn(next, w, h));
      return next;
    }
    return null;
  };
  /** The balls of Malabars, each its own look (the app: GREEN, CLASSIC, SENYERA). */
  M.STYLES = ["green", "stripes", "champion"];
  L.malabars = M;
  VSPG.logic.toquets = L;

  // ------------------------------------------------------------------ game
  function start(stage, api) {
    var offs = [];
    var ball = null, touches = 0, playing = true;
    // "Malabars" of the secret path: up to three balls at once
    var juggle = !!(api.mode && api.mode.secret === "malabars"), balls = [];
    function scale(b, ow, oh, w, h) { return { x: b.x * w / ow, y: b.y * h / oh, vx: b.vx * w / ow, vy: b.vy * h / oh }; }
    var S = gk.surface(stage, function (ow, oh, w, h) {
      // keep the ball at the same place of the (resized) field
      if (ball) ball = scale(ball, ow, oh, w, h);
      balls = balls.map(function (b) { return scale(b, ow, oh, w, h); });
      draw();
    });
    if (juggle) balls = M.start(S.w, S.h); else ball = L.start(S.w, S.h);
    api.setScore(0);

    function draw() {
      var c = S.ctx, w = S.w, h = S.h;
      gk.bg(c, w, h);
      gk.text(c, api, w, String(touches), w / 2, 24, 120, "rgba(255,255,255,0.25)", "center", "top");
      // net
      c.fillStyle = "rgba(255,255,255,0.15)";
      c.fillRect(0, h - gk.px(6), w, gk.px(6));
      if (ball) gk.pili(c, ball.x, ball.y, L.radius(w), playing ? "focus" : "sad",
        touches >= L.SPIKER_FROM ? "spiker" : "green");
      balls.forEach(function (b, i) { gk.pili(c, b.x, b.y, L.radius(w), playing ? "focus" : "sad", M.STYLES[i % M.STYLES.length]); });
    }

    function frame(dt) {
      S.fit();
      if (playing && juggle && balls.length) {
        var nb = M.step(balls, dt, S.w, S.h, touches);
        if (nb === null) {
          playing = false;
          stopLoop();
          draw();
          api.end(touches);
          return;
        }
        balls = nb;
      } else if (playing && ball) {
        var next = L.step(ball, dt, S.w, S.h, touches);
        if (next === null) {
          playing = false;
          stopLoop();
          draw();
          api.end(touches);
          return;
        }
        ball = next;
      }
      draw();
    }

    gk.on(offs, S.el, "pointerdown", function (ev) {
      ev.preventDefault();
      if (juggle) {
        if (!playing || !balls.length) return;
        var q = api.point(ev, S.el);
        var kb = M.kick(balls, q.x, q.y, S.w, S.h, touches);
        if (kb) { balls = kb; touches++; api.setScore(touches); api.haptic(10); }
        return;
      }
      if (!playing || !ball) return;
      var p = api.point(ev, S.el);
      var k = L.kick(ball, p.x, p.y, S.w, S.h, touches);
      if (k) {
        ball = k; touches++;
        api.setScore(touches);
        api.haptic(10);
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
      state: function () { return { ball: ball, balls: balls, touches: touches, playing: playing, w: S.w, h: S.h }; }
    };
  }

  VSPG.games.register({
    id: "toquets",
    title: tr("game.toquets"),
    emoji: "🏐",
    help: tr("help.toquets"),
    lives: 0,
    action: true,
    start: start
  });
})();
