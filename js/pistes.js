/* 💬 vsp-v109 (app 01.78.04 ui/common/IconHints.kt): press and hold an icon and it says what it is. One listener for the whole
 * page: the name is the one the button already has for screen readers (aria-label or title). Buttons with words are left alone;
 * letting go after the hint does not press the button. */
(function () {
  "use strict";
  var P = window.VSPHINT = {
    /** The name to show, or "" (it already reads, or has no name). Pure: tested. */
    name: function (label, text) {
      var words = function (s) { return (String(s || "").match(/[A-Za-zÀ-ÿ]/g) || []).length > 1; };
      if (words(text)) return "";
      var d = String(label || "").replace(/^[^A-Za-zÀ-ÿ0-9]+/, "").trim();
      return words(d) ? d : "";
    }
  };
  var timer = null, bubble = null, x0 = 0, y0 = 0, swallow = false;
  function hide() { if (bubble) { bubble.remove(); bubble = null; } }
  function show(el, text) {
    hide();
    bubble = document.createElement("div"); bubble.setAttribute("aria-hidden", "true"); bubble.className = "icon-hint"; bubble.textContent = text;
    bubble.style.cssText = "position:fixed;z-index:9999;max-width:260px;padding:8px 12px;border-radius:10px;background:#1d2420;color:#fff;font:500 15px/1.3 system-ui,sans-serif;text-align:center;box-shadow:0 3px 12px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.25);pointer-events:none";
    document.body.appendChild(bubble);
    var r = el.getBoundingClientRect(), b = bubble.getBoundingClientRect(), top = r.top - b.height - 8;
    bubble.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)) + "px";
    bubble.style.top = (top >= 32 ? top : r.bottom + 8) + "px";
    var mine = bubble; setTimeout(function () { if (bubble === mine) hide(); }, 1800);
  }
  function stop() { clearTimeout(timer); timer = null; }
  document.addEventListener("touchstart", function (e) {
    stop(); swallow = false;
    if (e.touches.length !== 1) return;
    var el = e.target.closest && e.target.closest("button,a,[role=button],summary"); if (!el) return;
    var text = P.name(el.getAttribute("aria-label") || el.getAttribute("title"), el.textContent); if (!text) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    timer = setTimeout(function () { timer = null; swallow = true; show(el, text); try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) {} }, 500);
  }, { passive: true, capture: true });
  document.addEventListener("touchmove", function (e) { var t = e.touches[0]; if (timer && t && Math.abs(t.clientX - x0) + Math.abs(t.clientY - y0) > 12) stop(); }, { passive: true, capture: true });
  document.addEventListener("touchend", function (e) { stop(); if (swallow) { e.preventDefault(); setTimeout(function () { swallow = false; }, 400); } }, { passive: false, capture: true });
  document.addEventListener("touchcancel", stop, { passive: true, capture: true });
  // the phone's own menu of a held button would cover the hint, and its click must not press it
  document.addEventListener("contextmenu", function (e) { if (swallow) e.preventDefault(); }, true);
  document.addEventListener("click", function (e) { if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; } }, true);
})();
