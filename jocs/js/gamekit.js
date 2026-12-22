/*
 * Vòlei Santpedor · jocs: the shared drawing kit of the action games (VSPG.gk).
 * J-6 (01.68.02 / vsp-v88): it was copied in toquets, recepcio, bloqueig, servei and colocacio.js;
 * now it is loaded once, before them (jocs/index.html).
 */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  VSPG.gk = (function () {
    var K = {};
    K.ext = function (s, p) { var o = {}, k; for (k in s) o[k] = s[k]; for (k in p) o[k] = p[k]; return o; };
    K.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
    /** The app draws in device pixels: a fixed size of n device px is n / devicePixelRatio CSS px. */
    K.px = function (n) { return n / (window.devicePixelRatio || 1); };
    K.rgba = function (hex, a) {
      var n = parseInt(hex.slice(1), 16);
      return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + (a == null ? 1 : a) + ")";
    };
    K.C = { green: "#1E8C34", dark: "#1C211E", accent: "#B9F6C0", skin: "#E8B98A", bad: "#FF8A80", bgTop: "#0D3B1E" };

    /** A canvas filling [stage], devicePixelRatio aware; [onResize](oldW, oldH, w, h) after a size change. */
    K.surface = function (stage, onResize) {
      var c = document.createElement("canvas");
      c.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;" +
        "-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent";
      stage.appendChild(c);
      var ctx = c.getContext("2d");
      var o = { el: c, ctx: ctx, w: 0, h: 0, dpr: 0 };
      o.fit = function () {
        var w = stage.clientWidth || 1, h = stage.clientHeight || 1, dpr = window.devicePixelRatio || 1;
        if (w === o.w && h === o.h && dpr === o.dpr) return false;
        var ow = o.w, oh = o.h;
        o.w = w; o.h = h; o.dpr = dpr;
        c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (ow && onResize) onResize(ow, oh, w, h);
        return true;
      };
      o.fit();
      var ro = null;
      if (window.ResizeObserver) { ro = new window.ResizeObserver(function () { o.fit(); }); ro.observe(stage); }
      window.addEventListener("resize", o.fit, false);
      o.destroy = function () {
        if (ro) ro.disconnect();
        window.removeEventListener("resize", o.fit, false);
        if (c.parentNode) c.parentNode.removeChild(c);
      };
      return o;
    };

    /**
     * requestAnimationFrame loop: frame(dt) with dt in s, capped at 0.033 and multiplied by api.speed.
     * While api.paused (frame.js pause overlay) nothing advances and the time restarts on resume. Returns stop().
     */
    K.loop = function (api, frame) {
      var raf = 0, last = -1, alive = true;
      function tick(now) {
        if (!alive) return;
        raf = window.requestAnimationFrame(tick);
        if (api.paused) { last = -1; return; }
        var dt = last < 0 ? 0 : Math.min(Math.max(0, (now - last) / 1000), 0.033) * (api.speed || 1);
        last = now;
        frame(dt);
      }
      raf = window.requestAnimationFrame(tick);
      return function () { alive = false; window.cancelAnimationFrame(raf); };
    };

    /** addEventListener remembered in [list] (array of remover functions). */
    K.on = function (list, el, type, fn) {
      el.addEventListener(type, fn, false);
      list.push(function () { el.removeEventListener(type, fn, false); });
    };

    K.rr = function (ctx, x, y, w, h, r) {
      r = Math.max(0, Math.min(r, w / 2, h / 2));
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };
    K.line = function (ctx, x0, y0, x1, y1, color, width, round) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = round ? "round" : "butt"; ctx.stroke();
    };
    K.circle = function (ctx, x, y, r, color, stroke) {
      if (r <= 0) return;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      if (stroke) { ctx.strokeStyle = color; ctx.lineWidth = stroke; ctx.stroke(); } else { ctx.fillStyle = color; ctx.fill(); }
    };
    /** Game background (GameFrame of the app): dark green to club green. */
    K.bg = function (ctx, w, h) {
      if (K.night) { K.nightCourt(ctx, w, h); return; }
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, K.C.bgTop); g.addColorStop(1, K.C.green);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 🏟️ K1 (app 02.00.01) each game its court (frame.js sets K.court) and, on top, the crowd
      if (K.court) { K.floor(ctx, w, h, K.court); K.crowd(ctx, w, K.cheer && Date.now() - K.cheer < 2500); }
    };
    /** 🌙 S8 (app 02.00.01) the secret path's court: night blue, still stars and faint gold lines (frame.js sets K.night). */
    K.nightCourt = function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#070c24"); g.addColorStop(1, "#16245a");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      for (var i = 0; i < 40; i++) { var x = ((i * 137) % 997) / 997 * w, y = ((i * 271) % 991) / 991 * h * 0.6; ctx.fillRect(x, y, i % 3 ? 1.5 : 2.5, i % 3 ? 1.5 : 2.5); }
      var m = w * 0.06, t0 = h * 0.3;
      ctx.strokeStyle = "rgba(255,210,63,0.22)"; ctx.lineWidth = 2;
      ctx.strokeRect(m, t0, w - 2 * m, h - t0 + 4);
      ctx.beginPath(); ctx.moveTo(m, t0 + (h - t0) * 0.33); ctx.lineTo(w - m, t0 + (h - t0) * 0.33); ctx.stroke();
      ctx.restore();
    };
    /** K1 the floor: wood for Toquets, a court with its lines for the others. Faint: the game goes over it. */
    K.floor = function (ctx, w, h, kind) {
      ctx.save();
      if (kind === "toquets") {
        var top = h * 0.8;
        ctx.fillStyle = "rgba(201,139,78,0.30)"; ctx.fillRect(0, top, w, h - top);
        ctx.strokeStyle = "rgba(90,50,20,0.25)"; ctx.lineWidth = 1;
        for (var y = top + 14; y < h; y += 14) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        for (var i = 0, x; i < 12; i++) { x = ((i * 97) % 100) / 100 * w; y = top + (i % 4) * 14; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 14); ctx.stroke(); }
      } else {
        var m = w * 0.06, t0 = h * 0.3;
        ctx.fillStyle = "rgba(255,255,255,0.04)"; ctx.fillRect(m, t0, w - 2 * m, h - t0);
        ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = 2;
        ctx.strokeRect(m, t0, w - 2 * m, h - t0 + 4);
        ctx.beginPath(); ctx.moveTo(m, t0 + (h - t0) * 0.33); ctx.lineTo(w - m, t0 + (h - t0) * 0.33); ctx.stroke();
      }
      ctx.restore();
    };
    var FANS = ["#ffd23f", "#ffffff", "#B9F6C0", "#ff8a80", "#90caf9", "#ce93d8"];
    /** K1 the crowd: a strip of heads at the top; [up] when the record is passed, standing with the arms up. */
    K.crowd = function (ctx, w, up) {
      var n = Math.max(8, Math.round(w / 22)), step = w / n, base = 24;
      ctx.save();
      ctx.globalAlpha = up ? 0.75 : 0.28;
      for (var i = 0; i < n; i++) {
        var x = step * (i + 0.5), lift = up ? 4 + (i % 3) * 2 : 0, c = FANS[(i * 5) % FANS.length];
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(x, base - 12 - lift, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(x - 6, base - 6 - lift, 12, 10 + lift);
        if (up) { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 6, base - 5 - lift); ctx.lineTo(x - 9, base - 17 - lift); ctx.moveTo(x + 6, base - 5 - lift); ctx.lineTo(x + 9, base - 17 - lift); ctx.stroke(); }
      }
      ctx.restore();
    };
    /** Text at (x, y) of the screen, never mirrored (MIRALL flips the stage, not the texts). */
    K.text = function (ctx, api, w, s, x, y, size, color, align, base) {
      ctx.save();
      ctx.font = "900 " + size + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
      ctx.fillStyle = color; ctx.textAlign = align || "center"; ctx.textBaseline = base || "middle";
      if (api.mode && api.mode.variant === "MIRALL") { ctx.translate(w - x, y); ctx.scale(-1, 1); ctx.fillText(s, 0, 0); }
      else ctx.fillText(s, x, y);
      ctx.restore();
    };
    /** The Pili ball (moods of the contract: happy, focus, wink, sad, cheer; [style] is only a hint). */
    K.pili = function (ctx, x, y, r, mood, style) {
      if (!(r > 0)) return;
      ctx.save();
      if (VSPG.drawPili) VSPG.drawPili(ctx, x, y, r, { mood: mood, style: style });
      else K.circle(ctx, x, y, r, K.C.green);
      ctx.restore();
    };
    return K;
  })();
})();
