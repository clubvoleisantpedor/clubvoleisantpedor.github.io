/* Club Vòlei Santpedor — jocs web: «Recepció».
 * Port of the Android app (extras/Reception.kt + ReceptionLogic in GamesLogic.kt): same rules and scoring.
 * Balls are served from the top; drag the forearms along the bottom to receive them. 3 misses end it. */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  var tr = VSPG.t || function (k) { return k; };
  VSPG.logic = VSPG.logic || {};

  // the shared drawing kit VSPG.gk is in js/gamekit.js (J-6)

  var gk = VSPG.gk, ext = gk.ext, clamp = gk.clamp;

  // ------------------------------------------------------------------ pure logic (ReceptionLogic)
  // Units: px, seconds. A serve is { x, y, vx, vy, received, age }; received balls fly up and fade for FADE s.
  var L = { LIVES: 3, FADE: 0.7 };
  L.radius = function (w) { return w * 0.06; };
  /** The arms: from 25 points on they get narrower, down to 3/4. */
  L.paddleWidth = function (w, score) { return w * (0.28 - clamp((score || 0) - 25, 0, 70) * 0.001); };
  /** Things that are not balls (app 01.65.01): receiving one costs a life, letting it fall is right. */
  L.DECOYS = ["👟", "🍎", "🎒", "⏰", "🍌"]; L.DECOYS_FROM = 10;
  L.decoyChance = function (score) { return score < L.DECOYS_FROM ? 0 : Math.min(0.35, 0.15 + (score - L.DECOYS_FROM) * 0.003); };
  /** Top of the forearms (the contact line). */
  L.paddleY = function (h) { return h * 0.9; };
  /** Falling speed (px/s): faster with every reception; from 60 on more slowly, until 160 points. */
  L.fallSpeed = function (h, score) { return h * (0.32 + Math.min(score, 60) * 0.012 + clamp(score - 60, 0, 100) * 0.004); };
  /** Seconds between serves: shorter with the score, 0.7 s at 38 points and 0.5 s at 138. */
  L.serveInterval = function (score) { return Math.max(0.7, 2.2 - score * 0.04) - clamp(score - 38, 0, 100) * 0.002; };

  // dodged: decoys let go by; clean: score reached without losing a life (app 01.65.04)
  L.state = function (p) { return ext({ balls: [], paddleX: 0, score: 0, lives: L.LIVES, nextServe: 0.6, dodged: 0, clean: 0 }, p || {}); };
  L.over = function (s) { return s.lives <= 0; };
  L.start = function (w) { return L.state({ paddleX: w / 2 }); };
  L.ball = function (x, y, vx, vy) { return { x: x, y: y, vx: vx, vy: vy, received: false, age: 0 }; };

  // 🔥 J-11 (app 01.68.02) phases: from 25 points floating serves (they sway), from 50 jump serves (faster).
  // In the air, a ball's age is its flight time.
  L.PHASE_EVERY = 25; L.FLOAT_CHANCE = 0.3; L.JUMP_CHANCE = 0.25; L.JUMP_SPEED = 1.35; L.FLOAT_AMP = 0.06; L.FLOAT_FREQ = 7;
  L.phase = function (score) { return 1 + Math.min(Math.floor(score / L.PHASE_EVERY), 2); };
  L.sway = function (w, t0, t1) { return w * L.FLOAT_AMP * (Math.sin(L.FLOAT_FREQ * t1) - Math.sin(L.FLOAT_FREQ * t0)); };

  /** A new serve at a random x and angle (the ball always lands inside the court). */
  L.serve = function (w, h, score, rnd) {
    var r = L.radius(w);
    var x = r + rnd() * (w - 2 * r);
    var vy = L.fallSpeed(h, score);
    var travel = (L.paddleY(h) + r) / vy;
    var target = r + rnd() * (w - 2 * r);
    return L.ball(x, -r, (target - x) / travel, vy);
  };

  L.movePaddle = function (s, x, w) {
    var half = L.paddleWidth(w, s.score) / 2;
    return ext(s, { paddleX: clamp(x, half, w - half) });
  };

  /** True if the falling ball touches the forearms this frame. */
  L.catches = function (b, paddleX, w, h, score) {
    var r = L.radius(w);
    var top = L.paddleY(h);
    return !b.received && b.vy > 0 && b.y + r >= top && b.y - r <= top + r &&
      Math.abs(b.x - paddleX) <= L.paddleWidth(w, score) / 2 + r * 0.5;
  };

  /** Advances [dt] s: moves the balls, receptions (+1), misses and touched decoys (-1 life) and new serves. */
  L.step = function (s, dt, w, h, rnd, noDecoys) {
    if (L.over(s)) return s;
    var r = L.radius(w);
    var score = s.score, lives = s.lives, dodged = s.dodged || 0, balls = [], i;
    for (i = 0; i < s.balls.length; i++) {
      var b = s.balls[i];
      if (b.received) {
        var age = b.age + dt;
        if (age < L.FADE) balls.push(ext(b, { x: b.x + b.vx * dt, y: b.y + b.vy * dt, vy: b.vy + h * 1.2 * dt, age: age }));
        continue;
      }
      var x = b.x + b.vx * dt + (b.float ? L.sway(w, b.age || 0, (b.age || 0) + dt) : 0);
      var vx = b.vx;
      if (x < r) { x = r; vx = -vx; }
      if (x > w - r) { x = w - r; vx = -vx; }
      var moved = ext(b, { x: x, y: b.y + b.vy * dt, vx: vx, age: (b.age || 0) + dt });
      if (L.catches(moved, s.paddleX, w, h, s.score)) {
        if (moved.decoy) lives--; else score++;
        var side = clamp((moved.x - s.paddleX) / (L.paddleWidth(w, s.score) / 2), -1, 1);
        balls.push(ext(moved, { vx: side * w * 0.8, vy: -h * 1.1, received: true, age: 0 }));
      } else if (moved.y - r > h) { if (!moved.decoy) lives--; else dodged++; }
      else balls.push(moved);
    }
    var next = s.nextServe - dt;
    if (next <= 0 && lives > 0) {
      var ball = L.serve(w, h, score, rnd), falling = balls.filter(function (o) { return !o.received; }).pop();
      // never two decoys in a row
      var ph = L.phase(score);
      if (!noDecoys && score >= L.DECOYS_FROM && !(falling && falling.decoy) && rnd() < L.decoyChance(score)) ball.decoy = L.DECOYS[Math.floor(rnd() * L.DECOYS.length)];
      else if (ph >= 3 && rnd() < L.JUMP_CHANCE) { ball.vx *= L.JUMP_SPEED; ball.vy *= L.JUMP_SPEED; ball.jump = true; }
      else if (ph >= 2 && rnd() < L.FLOAT_CHANCE) ball.float = true;
      balls.push(ball);
      next = L.serveInterval(score);
    }
    return ext(s, { balls: balls, score: score, lives: Math.max(0, lives), nextServe: next,
      dodged: dodged, clean: lives >= L.LIVES ? score : (s.clean || 0) });
  };
  // ------------------------------------------------------------------ secret version «Recepció a cegues» (SecretVersionsA.kt CeguesLogic)
  /** Past the net (NET of the height) the ball fades out in FADE_RADII radii; only its shadow is left. */
  var CG = { NET: 0.33, FADE_RADII: 2 };
  CG.netY = function (h) { return h * CG.NET; };
  /** Opacity of the ball: 1 above the net, fading to 0 just below it; received balls always 1. */
  CG.ballAlpha = function (b, w, h) {
    if (b.received) return 1;
    var past = b.y - CG.netY(h);
    if (past <= 0) return 1;
    return clamp(1 - past / (L.radius(w) * CG.FADE_RADII), 0, 1);
  };
  /** Size (0.35…1) and darkness of the shadow: it grows as the ball comes down to the forearms. */
  CG.shadowScale = function (b, h) { return 0.35 + 0.65 * clamp(b.y / L.paddleY(h), 0, 1); };
  L.cegues = CG;
  VSPG.logic.recepcio = L;

  // ------------------------------------------------------------------ game
  function start(stage, api) {
    var offs = [], rnd = api.rnd;
    var playing = true, pressed = false;
    // "Recepció a cegues" of the secret path: the ball vanishes past the net, only its shadow is left
    var blind = !!(api.mode && api.mode.secret === "cegues");
    var S = gk.surface(stage, function (ow, oh, w, h) {
      // keep the balls and the forearms at the same place of the (resized) field
      var fx = w / ow, fy = h / oh;
      state = ext(state, {
        paddleX: state.paddleX * fx,
        balls: state.balls.map(function (b) { return ext(b, { x: b.x * fx, vx: b.vx * fx, y: b.y * fy, vy: b.vy * fy }); })
      });
      paddleX = paddleX * fx;
      draw();
    });
    var state = L.start(S.w);
    var paddleX = S.w / 2;
    api.setScore(0); api.setLives(L.LIVES);

    function draw() {
      var c = S.ctx, w = S.w, h = S.h, C = gk.C;
      var r = L.radius(w);
      gk.bg(c, w, h);
      gk.text(c, api, w, String(state.score), w / 2, 24, 110, "rgba(255,255,255,0.25)", "center", "top");
      // court: floor line and attack line
      c.fillStyle = "rgba(255,255,255,0.15)"; c.fillRect(0, h - gk.px(6), w, gk.px(6));
      if (blind) {
        // the net: white band with a mesh
        var ny = CG.netY(h), nh = r * 0.6;
        c.fillStyle = "rgba(255,255,255,0.10)"; c.fillRect(0, ny - nh, w, nh);
        for (var mx = 0; mx <= w; mx += r * 0.5) gk.line(c, mx, ny - nh, mx, ny, "rgba(255,255,255,0.18)", gk.px(1.5));
        c.fillStyle = "rgba(255,255,255,0.7)"; c.fillRect(0, ny - nh, w, gk.px(4));
        // the shadows on the floor, under the balls: bigger and darker as they come down
        state.balls.forEach(function (sb) {
          if (sb.received) return;
          var sk = CG.shadowScale(sb, h), sw = r * 2.2 * sk, sh = r * 0.7 * sk;
          c.beginPath(); c.ellipse(sb.x, h * 0.965, sw / 2, sh / 2, 0, 0, Math.PI * 2);
          c.fillStyle = "rgba(0,0,0," + (0.25 + 0.4 * sk) + ")"; c.fill();
        });
      } else { c.fillStyle = "rgba(255,255,255,0.08)"; c.fillRect(0, h * 0.33, w, gk.px(3)); }
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        var alpha = blind ? CG.ballAlpha(b, w, h) : 1;
        if (alpha <= 0) continue;
        if (b.decoy) {
          // not a ball: touched, it flies away inside a red ring
          var dk = b.received ? clamp(b.age / L.FADE, 0, 1) : 0;
          if (b.received) gk.circle(c, b.x, b.y, r * (1 + dk * 1.8), gk.rgba(C.bad, 1 - dk), r * 0.25);
          c.save(); c.globalAlpha = 1 - dk; gk.text(c, api, w, b.decoy, b.x, b.y, r * 1.9, "#fff"); c.restore();
        } else if (alpha < 1) {
          // fading out just past the net
          c.save(); c.globalAlpha = alpha; gk.pili(c, b.x, b.y, r, "focus", "green"); c.restore();
        } else if (b.received) {
          var k = clamp(b.age / L.FADE, 0, 1);
          gk.circle(c, b.x, b.y, r * (1 + k * 1.8), gk.rgba(C.accent, 1 - k), r * 0.18);
          gk.pili(c, b.x, b.y, r * (1 - k * 0.7), "happy", "green");
        } else {
          // 🔥 J-11 a jump serve leaves a trail; a floating one winks
          if (b.jump) for (var tk = 1; tk <= 2; tk++) gk.circle(c, b.x - b.vx * 0.03 * tk, b.y - b.vy * 0.03 * tk, r * (1 - 0.15 * tk), "rgba(255,255,255," + (0.18 / tk) + ")");
          gk.pili(c, b.x, b.y, r, b.float ? "wink" : "focus", "green");
        }
      }
      // the forearms: two arms joined (platform) with dark sleeves at the ends
      var pw = L.paddleWidth(w, state.score), top = L.paddleY(h), armH = r * 0.75, left = state.paddleX - pw / 2;
      c.fillStyle = C.skin; gk.rr(c, left, top, pw, armH, armH / 2); c.fill();
      gk.line(c, state.paddleX, top + armH * 0.15, state.paddleX, top + armH * 0.85, "#B98660", gk.px(2));
      c.fillStyle = C.dark;
      gk.rr(c, left - pw * 0.08, top - armH * 0.1, pw * 0.2, armH * 1.2, armH / 3); c.fill();
      gk.rr(c, left + pw * 0.88, top - armH * 0.1, pw * 0.2, armH * 1.2, armH / 3); c.fill();
    }

    function frame(dt) {
      S.fit();
      if (!playing) return;
      var s = state;
      var moved = L.movePaddle(s, paddleX, S.w);
      var next = L.step(moved, dt, S.w, S.h, rnd, blind);
      if (next.score > s.score || next.lives < s.lives) api.haptic(10);
      if (next.score !== s.score) { api.setScore(next.score); if (!blind && api.phase) api.phase(L.phase(next.score), "rec"); }
      if (next.lives !== s.lives) api.setLives(next.lives);
      state = next;
      draw();
      if (L.over(next)) {
        playing = false;
        stopLoop();
        // 🙅💎🏅 (not in «Recepció a cegues»)
        var P = VSPG.progress;
        if (!blind && P && P.COUNTER.DODGED) {
          if (next.dodged > 0) P.inc(P.COUNTER.DODGED, next.dodged);
          if (next.clean >= P.challenge.FLAWLESS_AT) P.inc(P.COUNTER.FLAWLESS);
        }
        api.end(next.score);
      }
    }

    function move(ev) {
      if (!playing) return;
      paddleX = api.point(ev, S.el).x;
    }
    gk.on(offs, S.el, "pointerdown", function (ev) {
      ev.preventDefault();
      pressed = true;
      try { S.el.setPointerCapture(ev.pointerId); } catch (e) { /* not supported */ }
      move(ev);
    });
    gk.on(offs, S.el, "pointermove", function (ev) {
      if (pressed || ev.pointerType === "touch" || ev.pointerType === "pen") { ev.preventDefault(); move(ev); }
    });
    var up = function () { pressed = false; };
    gk.on(offs, S.el, "pointerup", up);
    gk.on(offs, S.el, "pointercancel", up);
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
    id: "recepcio",
    title: tr("game.recepcio"),
    emoji: "🙌",
    help: tr("help.recepcio"),
    lives: L.LIVES,
    action: true,
    start: start
  });
})();
