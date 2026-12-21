/* 🌐 vsp-v107: loads the texts of the chosen language and then js/i18n.js, before the scripts that follow (pages without
 * inline scripts; index.html does the same in one line). Must be a plain <script>, never defer or async. */
(function () {
  "use strict";
  var l = "ca", base = document.currentScript.src.replace(/llengua\.js.*$/, "");
  try { var s = localStorage.getItem("lang"); if (s === "es" || s === "en") l = s; } catch (e) {}
  document.write('<script src="' + base + "i18n/" + l + '.js"><\/script><script src="' + base + 'i18n.js"><\/script>');
})();
