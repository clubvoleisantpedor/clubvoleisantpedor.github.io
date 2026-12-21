/* 🌐 Languages of the public web (Català / Castellano / English). Loaded before every other
 * script of index.html and provar/index.html. Catalan is the source: a key missing in a language
 * comes out in Catalan (.github/scripts/textos.mjs), an unknown one as the key itself.
 *  - VSP.t(key, a, b…): the text with {0}, {1}… replaced by the arguments.
 *  - VSP.tn(key, n, …): plural: key + ".one" (n = 1) or key + ".other"; {0} is n.
 *  - Static HTML: data-i18n="key" (textContent), data-i18n-html="key" (innerHTML: dictionary
 *    texts are trusted, never data), data-i18n-attr="aria-label:key;title:key".
 *  - The manual/ and privacitat/ links follow the language (VSP.langHref).
 * Texts written by the club (notices, activities, team, hall and rival names) are never translated.
 * live/, jocs/, app/ and editors/ stay in Catalan and do not load this file. */
(function () {
  "use strict";
  var VSP = window.VSP = window.VSP || {};
  var LANGS = ["ca", "es", "en"];

  // vsp-v107: only the language in use is downloaded (js/i18n/{ca,es,en}.js, written from .github/i18n/textos.js and
  // loaded just before this file: index.html and js/llengua.js)
  var D = VSP.TEXTS || {};
  VSP.LANGS = LANGS;

  function store(k, v) {
    try { if (v === undefined) return window.localStorage.getItem(k); window.localStorage.setItem(k, v); } catch (e) {}
    return null;
  }
  // Catalan always, whatever the browser’s language: only a choice made in ⚙️ Preferències › Idioma
  // (stored "lang") changes it.
  var saved = store("lang");
  VSP.lang = LANGS.indexOf(saved) >= 0 ? saved : "ca";

  VSP.t = function (key) {
    var s = D[key];
    if (s == null) return key;
    var args = arguments;
    return s.replace(/\{(\d+)\}/g, function (m, i) { var v = args[+i + 1]; return v === undefined ? m : String(v); });
  };
  VSP.tn = function (key, n) {
    var args = Array.prototype.slice.call(arguments, 1);
    return VSP.t.apply(null, [key + (Number(n) === 1 ? ".one" : ".other")].concat(args));
  };

  /** manual/ → manual/index.es.html…, privacitat/ → privacitat/#es…: the page in the chosen language. */
  VSP.langHref = function (href) {
    var m = /^(.*?)(manual\/(?:index(?:\.(?:es|en))?\.html)?|privacitat\/(?:#(?:ca|es|en))?)$/.exec(String(href || ""));
    if (!m) return href;
    if (/^manual/.test(m[2])) return m[1] + "manual/" + (VSP.lang === "ca" ? "" : "index." + VSP.lang + ".html");
    return m[1] + "privacitat/" + (VSP.lang === "ca" ? "" : "#" + VSP.lang);
  };

  /** Applies the language to the static texts under [root] (default: the whole page). */
  VSP.applyI18n = function (root) {
    if (typeof document === "undefined" || !document.documentElement) return;
    root = root || document;
    if (root === document) document.documentElement.setAttribute("lang", VSP.lang);
    function each(sel, fn) { Array.prototype.forEach.call(root.querySelectorAll(sel), fn); }
    each("[data-i18n]", function (el) { el.textContent = VSP.t(el.getAttribute("data-i18n")); });
    each("[data-i18n-html]", function (el) { el.innerHTML = VSP.t(el.getAttribute("data-i18n-html")); });
    each("[data-i18n-attr]", function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var i = pair.indexOf(":"); if (i > 0) el.setAttribute(pair.slice(0, i).trim(), VSP.t(pair.slice(i + 1).trim()));
      });
    });
    each("a[href]", function (a) { var h = a.getAttribute("href"), n = VSP.langHref(h); if (n !== h) a.setAttribute("href", n); });
  };

  /** Saves the language and shows the page again in it (same address: the open page stays). */
  VSP.setLang = function (lang) {
    if (LANGS.indexOf(lang) < 0 || lang === VSP.lang) return;
    store("lang", lang);
    store("lang_at", String(Date.now()));   // the linked devices follow it (js/member.js)
    if (VSP.reload) VSP.reload(); else location.reload();
  };

  if (typeof document !== "undefined" && document.documentElement && document.addEventListener) {
    document.documentElement.setAttribute("lang", VSP.lang);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { VSP.applyI18n(); });
    else VSP.applyI18n();
  }
})();
