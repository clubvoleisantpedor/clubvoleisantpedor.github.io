/* 🛡️ Crests of the teams (app 01.64.07, data/Crests.kt): one document (escuts/llista) kept by the board. This browser
 * reads its date once a day and the whole list only when it changed. Same matching rules as the app's CrestLogic. */
(function () {
  "use strict";
  var VSP = window.VSP = window.VSP || {}, DAY = 24 * 3600000, KEY = "vsp_escuts", mem = null, busy = null;

  var GENERIC = " AE AEE CE CV C V VC CLUB VOLEI VOLEIBOL ESPORTIU ASSOCIACIO ESPORTIVA BLANC BLAU NEGRE VERMELL TARONJA LILA ROSA GROC VERD GRIS A B D N AB " +
    "SENIOR JUVENIL CADET INFANTIL ALEVI FEMENI MASCULI PREFERENT PREFERENTE SF JFB CFB 1 2 3 4 ";
  var C = VSP.crests = {
    /** "Vòlei Sant Martí" → "VOLEI SANT MARTI". Pure. */
    norm: function (s) {
      return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
    },
    own: function (name) { return (" " + C.norm(name) + " ").indexOf(" SANTPEDOR ") >= 0; },
    /** The club of a team name: the longest word(s) found win. Pure. */
    find: function (name, clubs) {
      var n = " " + C.norm(name) + " ", best = null;
      (clubs || []).forEach(function (c) {
        var w = C.norm(c.k);
        if (w && c.i && n.indexOf(" " + w + " ") >= 0 && (!best || w.length > C.norm(best.k).length)) best = c;
      });
      return best;
    },
    /** What identifies the club in a team name (CrestLogic.suggest): without «club», «vòlei», colours and categories. Pure. */
    suggest: function (name) {
      var w = C.norm(name).split(" "), x = w.filter(function (y) { return GENERIC.indexOf(" " + y + " ") < 0; });
      return (x.length ? x : w).join(" ");
    },
    /** Two teams of the same rival club? Same crest, or the same words without one (agenda/RivalCard.kt). Pure. */
    sameClub: function (a, b, clubs) {
      if (C.own(a) || C.own(b)) return false;
      function key(n) { var c = C.find(n, clubs); return c ? c.i : "?" + C.suggest(n); }
      return key(a) === key(b);
    },
    /** The document → [{k, i}]; anything that is not a base64 picture is dropped. Pure. */
    parse: function (doc) {
      return Object.keys(doc || {}).filter(function (id) { return id.indexOf("c_") === 0; }).map(function (id) { return doc[id]; })
        .filter(function (c) { return c && typeof c.k === "string" && c.k && typeof c.i === "string" && /^[A-Za-z0-9+/]{20,20000}={0,2}$/.test(c.i); })
        .map(function (c) { return { k: c.k, i: c.i }; });
    }
  };

  function kept() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { mem = {}; }
    return mem;
  }
  function keep(o) { mem = o; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* full or private: only for this page */ } }

  function src(name) {
    if (C.own(name)) return (VSP.CREST_BASE || "") + "live/logo.jpg";
    var c = C.find(name, kept().l);
    return c ? "data:image/webp;base64," + c.i : null;
  }
  function img(u) { return '<img class="crest" alt="" src="' + u + '">'; }

  VSP.crestSrc = src;
  VSP.crestList = function () { return kept().l || []; };
  /** HTML for the crest of a team: the picture, or an empty mark that is filled when the list arrives. */
  VSP.crest = function (name) {
    var u = src(name);
    return u ? img(u) : '<span class="crest-x" data-crest="' + VSP.esc(name) + '"></span>';
  };
  function fill() {
    document.querySelectorAll(".crest-x[data-crest]").forEach(function (el) {
      var u = src(el.getAttribute("data-crest"));
      if (u) el.outerHTML = img(u);
    });
  }
  /** Looks for changes (once a day) and fills the marks on the page. Never fails. */
  VSP.loadCrests = function () {
    var k = kept();
    if (busy || Date.now() - (k.at || 0) < DAY) return busy || Promise.resolve();
    busy = VSP.token().then(function () { return VSP.fs.get("escuts/llista", "?mask.fieldPaths=vers"); }).then(function (d) {
      var v = d && d.vers;
      if (!v || v === k.v) { keep({ at: Date.now(), v: k.v, l: k.l || [] }); return; }
      return VSP.fs.get("escuts/llista").then(function (doc) { keep({ at: Date.now(), v: v, l: C.parse(doc) }); fill(); });
    }).catch(function () {}).then(function () { busy = null; });
    return busy;
  };
})();
