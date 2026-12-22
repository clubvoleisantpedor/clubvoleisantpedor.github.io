/* 📂 Documents del club (documents/index.html): what the board publishes from the app in documents/{id}
 * (titol, descripcio, categoria, creat and either url — an https link — or fitxer — the id of a PDF in
 * fitxers/{id}: base64 in "dades", file name in "nom"). Grouped by category; a PDF is downloaded only
 * when tapped. Loaded in <head> after core.js (no inline scripts: strict CSP). */
(function () {
  "use strict";
  var VSP = window.VSP;
  var saved = VSP.store("theme"); if (saved) document.documentElement.setAttribute("data-theme", saved);
  if (VSP.store("text_size") === "large") document.documentElement.setAttribute("data-text", "large");
  var esc = VSP.esc;

  var D = VSP.docsLogic = {
    CATS: ["general", "inscripcio", "normativa", "salut", "equipacio", "calendari", "altres"],
    /** [{cat, docs}] in the fixed category order (unknown category -> altres), newest first inside. */
    group: function (list) {
      var by = {};
      list.forEach(function (d) {
        var c = D.CATS.indexOf(d.categoria) >= 0 ? d.categoria : "altres";
        (by[c] = by[c] || []).push(d);
      });
      return D.CATS.filter(function (c) { return by[c]; }).map(function (c) {
        return { cat: c, docs: by[c].sort(function (a, b) { return String(b.creat || "") < String(a.creat || "") ? -1 : 1; }) };
      });
    },
    /** base64 -> bytes */
    bytes: function (b64) {
      var s = atob(String(b64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "")), a = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
      return a;
    },
    /** 🔎 vsp-v116 WP2 (app 02.00.04 EN2): the documents of category [cat] (null = all) with every word of [q] (no accents). Pure: tested. */
    filter: function (list, cat, q) {
      var f = function (x) { return String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
      var w = f(q).split(/\s+/).filter(Boolean);
      return list.filter(function (d) {
        var c = D.CATS.indexOf(d.categoria) >= 0 ? d.categoria : "altres", txt = f(d.titol + " " + (d.descripcio || ""));
        return (!cat || c === cat) && w.every(function (x) { return txt.indexOf(x) >= 0; });
      });
    },
    /** 🆕 published in the last 30 days. Pure: tested. */
    isNew: function (d, nowMs) { var t = Date.parse(d.creat || ""); return !isNaN(t) && nowMs - t < 30 * 86400000; },
    fileName: function (nom, titol) {
      var n = String(nom || titol || "document").replace(/[\\/:*?"<>|]+/g, "_").trim() || "document";
      return /\.pdf$/i.test(n) ? n : n + ".pdf";
    }
  };

  var docs = [], urls = {}, cat = null, q = "";

  function sizeText(n) {
    n = Number(n) || 0; if (!n) return "";
    return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " kB" : (n / 1048576).toFixed(1).replace(".", VSP.lang === "en" ? "." : ",") + " MB";
  }

  function itemHtml(d) {
    var link = d.url && VSP.safeUrl(d.url), cd = new Date(d.creat || ""), when = isNaN(cd) ? "" : VSP.fmtDate(VSP.isoDay(cd), true);
    var btn = link ? '<a class="btn ghost small" href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(VSP.t("docs.open_link")) + "</a>"
      : d.fitxer ? '<button class="btn ghost small" type="button" data-doc="' + esc(d.id) + '">' + esc(VSP.t("docs.open_pdf")) + "</button>" +
        '<span class="meta" id="dm-' + esc(d.id) + '"></span>' : "";
    return '<div class="item doc-item"><b>' + (link ? "🔗 " : "📄 ") + esc(d.titol || "") + (D.isNew(d, Date.now()) ? ' <span class="tag">🆕</span>' : "") + "</b>" +
      (d.descripcio ? '<div class="doc-desc">' + VSP.waFormat(esc(d.descripcio)) + "</div>" : "") +
      '<div class="meta">' + esc([when, d.fitxer ? sizeText(d.mida) : ""].filter(Boolean).join(" · ")) + "</div>" +
      (btn ? '<div class="row">' + btn + "</div>" : "") + "</div>";
  }

  function draw() {
    var box = VSP.$("docs");
    if (!docs.length) { box.innerHTML = '<section><p class="empty">' + esc(VSP.t("docs.none")) + "</p></section>"; return; }
    var cats = D.group(docs).map(function (g) { return g.cat; });
    var bar = VSP.$("docs-bar");
    if (!bar) {
      bar = document.createElement("section"); bar.id = "docs-bar";
      bar.innerHTML = '<input type="search" id="docs-q" autocomplete="off" placeholder="🔎 ' + esc(VSP.t("docs.search")) + '" aria-label="' + esc(VSP.t("docs.search")) + '"><div class="chips" id="docs-cats" role="group"></div>';
      box.parentNode.insertBefore(bar, box);
      VSP.$("docs-q").addEventListener("input", function () { q = this.value; draw(); });
      VSP.$("docs-cats").addEventListener("click", function (ev) { var b = ev.target.closest("[data-cat]"); if (!b) return; cat = b.getAttribute("data-cat") || null; draw(); });
    }
    bar.hidden = docs.length < 4;
    VSP.$("docs-cats").innerHTML = cats.length > 1 ? [null].concat(cats).map(function (c) {
      var on = cat === c;
      return '<button type="button" class="chip' + (on ? " on" : "") + '" aria-pressed="' + on + '" data-cat="' + (c || "") + '">' + esc(c ? VSP.t("docs.cat_" + c) : VSP.t("docs.all")) + "</button>";
    }).join("") : "";
    var shown = D.filter(docs, cat, q);
    box.innerHTML = shown.length ? D.group(shown).map(function (g) {
      return "<section><h2>" + esc(VSP.t("docs.cat_" + g.cat)) + "</h2>" + g.docs.map(itemHtml).join("") + "</section>";
    }).join("") : '<section><p class="empty">' + esc(VSP.t("docs.search_none")) + "</p></section>";
  }

  function load() {
    var box = VSP.$("docs");
    box.innerHTML = '<div class="empty">' + esc(VSP.t("common.loading")) + "</div>";
    VSP.fs.list("documents").then(function (l) {
      docs = l.filter(function (d) { return d.titol && (d.url || d.fitxer); });
      draw();
    }).catch(function (e) { box.innerHTML = '<section><p class="err">' + esc(VSP.errText(e)) + "</p></section>"; });
  }

  /** Downloads fitxers/{id} (only now: it can be up to 1 MB), makes a PDF Blob and opens / saves it. */
  function openPdf(btn) {
    var id = btn.getAttribute("data-doc"), d = docs.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    var meta = VSP.$("dm-" + id);
    function give(u, name) {
      var a = document.createElement("a"); a.href = u; a.download = name; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
      // and a real link to open it again (a tap is a user gesture: the browser's PDF viewer opens)
      meta.innerHTML = '<a href="' + esc(u) + '" target="_blank" rel="noopener" download="' + esc(name) + '">' + esc(VSP.t("docs.open_again", name)) + "</a>";
    }
    if (urls[d.fitxer]) { give(urls[d.fitxer].u, urls[d.fitxer].n); return; }
    btn.disabled = true; meta.textContent = VSP.t("docs.downloading");
    VSP.fs.get("fitxers/" + d.fitxer, "?mask.fieldPaths=dades&mask.fieldPaths=nom").then(function (f) {
      if (!f || !f.dades) { var e = new Error("404"); e.status = 404; throw e; }
      var name = D.fileName(f.nom || d.nom, d.titol);
      var u = URL.createObjectURL(new Blob([D.bytes(f.dades)], { type: "application/pdf" }));
      urls[d.fitxer] = { u: u, n: name };
      give(u, name);
    }).catch(function (e) { meta.textContent = VSP.errText(e); }).then(function () { btn.disabled = false; });
  }

  function start() {
    var box = VSP.$("docs"); if (!box) return;
    box.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("button[data-doc]"); if (b) openPdf(b);
    });
    VSP.$("docs-reload").addEventListener("click", load);
    load();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
