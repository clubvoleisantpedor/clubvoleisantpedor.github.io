/* 🎬 vsp-v66: the app's intro videos on the iPhone (intro/*.mp4, the same ones as the Android app).
 * Shown once each time the web is opened (sessionStorage), muted (iOS only lets a video start on its own
 * without sound), over everything; a tap skips it. Ends when the video finishes, on any error (no network,
 * Low Power Mode blocks autoplay) or after MAX_MS. ⚙️ Preferències › «Vídeo d'entrada» switches it off.
 * Which video: same rules as the app (season/Festivities.kt + ui/SplashScreen.kt). */
(function () {
  "use strict";
  var VSP = window.VSP || (window.VSP = {});
  var MAX_MS = 12000, NADAL_FROM = 14;

  function ymd(y, m, d) { return new Date(y, m - 1, d); }
  function addDays(dt, n) { return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n); }
  function inRange(dt, a, b) { return dt >= a && dt <= b; }

  /** Easter Sunday (Gregorian, anonymous algorithm), like Festivities.easter. */
  function easter(year) {
    var a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var x = h + l - 7 * m + 114;
    return ymd(year, Math.floor(x / 31), (x % 31) + 1);
  }

  /** Festa Major de Santpedor: Thursday before to Monday after the second Sunday of June. */
  function festaMajor(year) {
    var first = ymd(year, 6, 1), sunday = addDays(first, (7 - first.getDay()) % 7 + 7);
    return [addDays(sunday, -3), addDays(sunday, 1)];
  }

  /** The festivity on that day (same names as the app's enum) or null. */
  function festivity(dt) {
    var md = (dt.getMonth() + 1) * 100 + dt.getDate(), y = dt.getFullYear(), ea = easter(y), fm = festaMajor(y);
    if (md >= 1200 + NADAL_FROM || md <= 107) return "NADAL";
    if (inRange(dt, addDays(ea, -52), addDays(ea, -46))) return "CARNAVAL";
    if (inRange(dt, addDays(ea, -7), addDays(ea, 1))) return "PASQUA";
    if (md === 423) return "SANT_JORDI";
    if (inRange(dt, fm[0], fm[1])) return "FESTA_MAJOR";
    if (md === 623 || md === 624) return "SANT_JOAN";
    if (md === 911) return "DIADA";
    if (md >= 1030 && md <= 1101) return "CASTANYADA";
    return null;
  }

  /** File name in intro/ for that day; on ordinary days the five generic club intros take turns ([turn]). */
  var GENERIC = ["intro", "intro2", "intro3", "intro4", "intro5"];
  function video(dt, turn) {
    var md = (dt.getMonth() + 1) * 100 + dt.getDate();
    if (md === 1231 || md === 101) return "capdany";
    if (md === 422 || md === 423) return "santjordi";
    if (md === 105 || md === 106) return "nitdereis";
    var f = festivity(dt);
    var map = { NADAL: "nadal", CARNAVAL: "carnestoltes", SANT_JOAN: "santjoan", CASTANYADA: "castanyada", FESTA_MAJOR: "festamajor", PASQUA: "pasqua" };
    if (f && map[f]) return map[f];
    var t = (+turn || 0) % GENERIC.length;
    return GENERIC[t < 0 ? t + GENERIC.length : t];
  }

  VSP.introFestivity = festivity;
  VSP.introVideo = video;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  VSP.introAvailable = ios;
  if (!ios || get("intro_video") === "0") return;
  try { if (sessionStorage.getItem("intro_seen") === "1") return; sessionStorage.setItem("intro_seen", "1"); } catch (e) { return; }
  // not on a link that opens a page of its own (notification, shared link with a #route): straight there
  if (location.hash && location.hash.length > 1) return;

  var n = parseInt(get("intro_n") || "0", 10) || 0;
  set("intro_n", String(n + 1));
  var name = video(new Date(), n);

  var box = document.createElement("div");
  box.id = "intro-video";
  box.setAttribute("aria-hidden", "true");
  box.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:#000;display:flex;align-items:center;" +
    "justify-content:center;transition:opacity .35s ease;cursor:pointer";
  var v = document.createElement("video");
  v.muted = true; v.defaultMuted = true; v.autoplay = true; v.playsInline = true;
  v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
  v.preload = "auto";
  v.style.cssText = "width:100%;height:100%;object-fit:cover";
  v.src = "intro/" + name + ".mp4";
  box.appendChild(v);

  var done = false;
  function finish() {
    if (done) return; done = true;
    box.style.opacity = "0";
    setTimeout(function () { try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {} if (box.parentNode) box.parentNode.removeChild(box); }, 380);
  }
  v.addEventListener("ended", finish);
  v.addEventListener("error", finish);
  box.addEventListener("click", finish);
  setTimeout(finish, MAX_MS);
  // if it has not started in 2.5 s (slow network, Low Power Mode), do not keep the family waiting
  setTimeout(function () { if (!done && (v.currentTime || 0) === 0) finish(); }, 2500);

  function mount() {
    (document.body || document.documentElement).appendChild(box);
    var p = v.play();
    if (p && p.catch) p.catch(finish);
  }
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
