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
