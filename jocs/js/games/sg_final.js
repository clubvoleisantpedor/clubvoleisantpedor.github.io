/*
 * Vòlei Santpedor · jocs: 👑 the final of the secret path (app 01.68.02, J-14, SecretFinal.kt).
 * Five rounds at ⚡ Turbo speed, one of each game (Recepció, Col·locació, Bloqueig, Rematada, Servei). A round is
 * passed at its target; losing the lives ends the final. Score = rounds passed (0–5). The rounds are the normal
 * game modules, played with an api of their own that stops them at the target.
 */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  var t = VSPG.t || function (k) { return k; };
  var esc = (window.VSP && window.VSP.esc) || function (s) { return String(s); };

  var ROUNDS = [["recepcio", 10], ["colocacio", 6], ["bloqueig", 6], ["rematada", 6], ["servei", 6]];
  var TURBO = 1.35;
  var F = {
    ROUNDS: ROUNDS,
    /** The round after [round]: null when the final is over (lost, or the last one passed). */
    next: function (round, passed) { return passed && round + 1 < ROUNDS.length ? round + 1 : null; },
    /** Rounds passed when [round] ends. */
    score: function (round, passed) { return passed ? round + 1 : round; }
  };
  VSPG.logic = VSPG.logic || {};
  VSPG.logic.final = F;

  /**
   * 🏆 vsp-v89 (N-6): the image of a final passed, 1080×1080 (as the app's FinalImage): the Pili champion, the
   * nickname, the day and the club's crest. Calls back with a canvas (the crest is skipped if it cannot load).
   */
  VSPG.finalImage = function (nick, isoDay, cb) {
    var S = 1080, c = document.createElement("canvas");
    c.width = S; c.height = S;
    var g = c.getContext("2d");
    var bg = g.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, "#0D3B1E"); bg.addColorStop(1, "#1B7A3A");
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    // rays
    g.save(); g.translate(S / 2, 470); g.fillStyle = "rgba(255,213,79,0.10)";
    for (var i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -700); g.lineTo(60, -700); g.closePath(); g.fill(); }
    g.restore();
    g.textAlign = "center"; g.fillStyle = "#FFD54F";
    g.font = "900 74px system-ui, sans-serif";
    g.fillText(t("fin.img_title"), S / 2, 130);
    g.fillStyle = "#FFFFFF"; g.font = "600 40px system-ui, sans-serif";
    g.fillText(t("fin.img_sub"), S / 2, 195);
    if (VSPG.drawPili) VSPG.drawPili(g, S / 2, 530, 185, { mood: "cheer", style: "champion" });
    g.font = "110px system-ui, sans-serif"; g.fillText("👑", S / 2, 330);
    g.fillStyle = "#FFFFFF"; g.font = "900 64px system-ui, sans-serif";
    if (nick) g.fillText(String(nick).slice(0, 16), S / 2, 812);
    g.fillStyle = "#B9F6C0"; g.font = "600 38px system-ui, sans-serif";
    g.fillText(isoDay.split("-").reverse().join("/"), S / 2, nick ? 862 : 812);
    g.fillStyle = "rgba(255,255,255,0.85)"; g.font = "600 32px system-ui, sans-serif";
    g.fillText("Club Vòlei Santpedor · clubvoleisantpedor.github.io/jocs", S / 2, 1040);
    var img = new Image(), done = false;
    function finish() { if (done) return; done = true; cb(c); }
    img.onload = function () {
      g.save(); g.beginPath(); g.arc(S / 2, 935, 58, 0, Math.PI * 2); g.closePath(); g.fillStyle = "#fff"; g.fill(); g.clip();
      g.drawImage(img, S / 2 - 56, 879, 112, 112); g.restore(); finish();
    };
    img.onerror = finish;
    setTimeout(finish, 2500);
    img.src = "../live/logo.jpg";
  };
  /** Shares the image (navigator.share with a file) or downloads it. */
  VSPG.shareFinalImage = function (canvas, text) {
    canvas.toBlob(function (blob) {
      if (!blob) return;
      var file = null;
      try { file = new File([blob], "llegenda-volei-santpedor.png", { type: "image/png" }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: text }).catch(function () {});
        return;
      }
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "llegenda-volei-santpedor.png";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }, "image/png");
  };

  function start(stage, api) {
    var round = 0, sub = null, box = null, done = false;
    function clear() { while (stage.firstChild) stage.removeChild(stage.firstChild); }

    function intro() {
      clear();
      var id = ROUNDS[round][0], target = ROUNDS[round][1];
      var d = document.createElement("div");
      d.className = "jg-final-intro";
      d.style.cssText = "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;" +
        "padding:24px;text-align:center;color:#fff";
      d.innerHTML = '<div style="font-size:48px">👑</div><h3 style="margin:0">' + esc(t("fin.round", round + 1, ROUNDS.length, target)) + "</h3>" +
        '<p style="margin:0">' + esc((VSPG.progress && VSPG.progress.title(id)) || id) + "</p>" +
        '<button type="button" class="jg-btn primary jg-final-go">' + esc(t("fr.play")) + "</button>";
      stage.appendChild(d);
      d.querySelector(".jg-final-go").onclick = function () { if (VSPG.sfx) VSPG.sfx.play("start"); play(); };
    }

    function endRound(passed) {
      if (done) return;
      var s = sub; sub = null;
      if (s && s.stop) try { s.stop(); } catch (e) {}
      var n = F.next(round, passed);
      if (n === null) { done = true; clear(); api.end(F.score(round, passed)); return; }
      if (VSPG.sfx) VSPG.sfx.play("phase");
      round = n;
      intro();
    }

    function play() {
      clear();
      box = document.createElement("div");
      box.style.cssText = "position:absolute;inset:0";
      stage.appendChild(box);
      var id = ROUNDS[round][0], target = ROUNDS[round][1], ended = false;
      var def = VSPG.games.get(id);
      var subApi = {
        mode: { variant: "TURBO", seed: null, daily: false, weekly: false, secret: null, final: true },
        rnd: api.rnd, speed: TURBO, best: 0, colors: api.colors,
        setScore: function (n) { api.setScore(n); if (!ended && n >= target) { ended = true; setTimeout(function () { endRound(true); }, 0); } },
        setLives: function (n) { api.setLives(n); },
        point: api.point, haptic: api.haptic, phase: api.phase,
        end: function (score) { if (ended) return; ended = true; setTimeout(function () { endRound(score >= target); }, 0); }
      };
      Object.defineProperty(subApi, "paused", { get: function () { return api.paused; }, set: function () {} });
      api.setScore(0);
      sub = def.start(box, subApi) || { stop: function () {} };
    }

    intro();
    return {
      stop: function () { done = true; if (sub && sub.stop) try { sub.stop(); } catch (e) {} clear(); },
      pause: function () { if (sub && sub.pause) sub.pause(); },
      resume: function () { if (sub && sub.resume) sub.resume(); }
    };
  }

  var def = { id: "sg_final", title: "👑", emoji: "👑", lives: 3, action: true, start: start, logic: F };
  if (VSPG.games && typeof VSPG.games.register === "function") VSPG.games.register(def);
})();
