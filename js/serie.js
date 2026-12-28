/* 📺 vsp-v120 la pàgina de la sèrie de vòlei (serie/): on veure-la, les jugades, les regles, les paraules, el test de posició
 * i el cartell per a escoles, biblioteca i Sant Jordi (HC1 HC2 HC5). Els textos de la Guia vénen de l'app (js/serie-dades.js,
 * tools/serie_web.py); els d'aquesta pàgina són aquí, en tres idiomes. Res de la sèrie: ni imatges, ni personatges, ni música.
 */
(function () {
  "use strict";
  var URL_3CAT = "https://www.3cat.cat/tv3/sx3/haikyu-una-serie-sobre-la-passio-per-lesport/noticia/3188713/";
  var URL_MANGA = "https://www.planetadelibros.com/libro-haikyu-n-0345-catala/373257";
  var URL_TRY = "https://clubvoleisantpedor.github.io/provar/";
  var UI = {
    ca: { h1: "T'agrada la sèrie? Prova el vòlei", lead: "Si has vist Haikyu!! al SX3, ja saps com enganxa el vòlei. Al club t'expliquem les jugades de veritat i pots venir a provar-ho, gratis.",
      cta: "🏐 Vull provar el vòlei", nav: ["📺 On veure-la", "⚡ Jugades", "📜 Regles", "📖 Paraules", "🧭 La teva posició", "🖼️ Cartell"],
      w3: "📺 La sèrie al 3Cat", wm: "📚 El manga en català", glos: "📖 Les paraules del vòlei", glosIntro: "Les que surten a la sèrie i les que sentireu a pista, en català.",
      pos: "🧭 Quina posició t'aniria bé?", start: "Comença el test", quick: "atac ràpid",
      ph: "🖼️ Cartell per a escoles i biblioteca", pi: "Tria el cartell, descarrega'l i imprimeix-lo o comparteix-lo. Porta un codi QR a «Vull provar el vòlei».",
      dl: "⬇️ Descarrega el cartell", v: ["🏫 Escoles i biblioteca", "🌹 Sant Jordi: vòlei i manga"],
      p1: ["T'AGRADA LA SÈRIE?", "PROVA EL VÒLEI", "Entrenament de prova gratuït", "Per a nenes i nens de totes les edats", "Escaneja el codi o entra a"],
      p2: ["SANT JORDI", "VÒLEI I MANGA", "Llibres i manga de vòlei en català", "Vine a la parada del club", "Vols provar el vòlei? Escaneja el codi"],
      rights: "La sèrie Haikyu!! no és del club. En aquesta pàgina no hi ha imatges, música ni personatges de la sèrie: només el vòlei que s'hi veu, explicat per nosaltres.",
      back: "← Club Vòlei Santpedor", court: "L'atac ràpid: la recepció va a la col·locadora, que la deixa curta; la central ja és a l'aire" },
    es: { h1: "¿Te gusta la serie? Prueba el vóley", lead: "Si has visto Haikyu!! en SX3, ya sabes cómo engancha el vóley. En el club te explicamos las jugadas de verdad y puedes venir a probarlo, gratis.",
      cta: "🏐 Quiero probar el vóley", nav: ["📺 Dónde verla", "⚡ Jugadas", "📜 Reglas", "📖 Palabras", "🧭 Tu posición", "🖼️ Cartel"],
      w3: "📺 La serie en 3Cat", wm: "📚 El manga en catalán", glos: "📖 Las palabras del vóley", glosIntro: "Las que salen en la serie y las que oiréis en pista.",
      pos: "🧭 ¿Qué posición te iría bien?", start: "Empieza el test", quick: "ataque rápido",
      ph: "🖼️ Cartel para escuelas y biblioteca", pi: "Elige el cartel, descárgalo e imprímelo o compártelo. Lleva un código QR a «Quiero probar el vóley».",
      dl: "⬇️ Descarga el cartel", v: ["🏫 Escuelas y biblioteca", "🌹 Sant Jordi: vóley y manga"],
      p1: ["¿TE GUSTA LA SERIE?", "PRUEBA EL VÓLEY", "Entrenamiento de prueba gratuito", "Para niñas y niños de todas las edades", "Escanea el código o entra en"],
      p2: ["SANT JORDI", "VÓLEY Y MANGA", "Libros y manga de vóley en catalán", "Ven al puesto del club", "¿Quieres probar el vóley? Escanea el código"],
      rights: "La serie Haikyu!! no es del club. En esta página no hay imágenes, música ni personajes de la serie: solo el vóley que se ve, explicado por nosotros.",
      back: "← Club Vòlei Santpedor", court: "El ataque rápido: la recepción va a la colocadora, que la deja corta; la central ya está en el aire" },
    en: { h1: "Like the series? Try volleyball", lead: "If you have watched Haikyu!! on SX3, you know how addictive volleyball is. At the club we explain the real plays and you can come and try it, for free.",
      cta: "🏐 I want to try volleyball", nav: ["📺 Where to watch", "⚡ Plays", "📜 Rules", "📖 Words", "🧭 Your position", "🖼️ Poster"],
      w3: "📺 The series on 3Cat", wm: "📚 The manga in Catalan", glos: "📖 Volleyball words", glosIntro: "The ones in the series and the ones you will hear on court.",
      pos: "🧭 Which position would suit you?", start: "Start the test", quick: "quick attack",
      ph: "🖼️ Poster for schools and the library", pi: "Pick the poster, download it and print or share it. It has a QR code to «I want to try volleyball».",
      dl: "⬇️ Download the poster", v: ["🏫 Schools and library", "🌹 Sant Jordi: volleyball and manga"],
      p1: ["LIKE THE SERIES?", "TRY VOLLEYBALL", "Free trial training", "For girls and boys of every age", "Scan the code or go to"],
      p2: ["SANT JORDI", "VOLLEYBALL AND MANGA", "Volleyball books and manga in Catalan", "Come to the club's stand", "Want to try volleyball? Scan the code"],
      rights: "The Haikyu!! series does not belong to the club. This page has no pictures, music or characters from the series: only the volleyball in it, explained by us.",
      back: "← Club Vòlei Santpedor", court: "The quick attack: the reception goes to the setter, who sets it short; the middle is already in the air" },
  };
  var POS = ["C", "O", "M", "R", "L"];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /** «Terme: text» amb el terme en negreta (com a la Guia de l'app). */
  function line(l) {
    var c = l.indexOf(": ");
    return "<p>" + (c > 0 && c <= 28 ? "<b>" + esc(l.slice(0, c + 1)) + "</b>" + esc(l.slice(c + 1)) : esc(l)) + "</p>";
  }

  // ---------------------------------------------------------------- HG3 (la mateixa lògica que serie/Serie.kt)
  function parseQ(item) {
    var p = item.split("|");
    if (p.length < 3) return null;
    var ans = p.slice(1).map(function (a) {
      var i = a.lastIndexOf("=");
      if (i <= 0) return null;
      var g = a.slice(i + 1).split(",").map(function (x) { return x.trim(); }).filter(function (x) { return POS.indexOf(x) >= 0; });
      return g.length ? { text: a.slice(0, i).trim(), gives: g } : null;
    }).filter(Boolean);
    return ans.length >= 2 ? { text: p[0].trim(), answers: ans } : null;
  }
  function result(answers) {
    var t = {}; POS.forEach(function (p) { t[p] = 0; });
    answers.forEach(function (a) { a.gives.forEach(function (g) { t[g]++; }); });
    var order = POS.slice().sort(function (a, b) { return (t[b] - t[a]) || (POS.indexOf(a) - POS.indexOf(b)); });
    return [order[0], t[order[1]] > 0 ? order[1] : null];
  }
  VSP.serie = { parseQ: parseQ, result: result };

  function quiz(D, U) {
    var qs = D.pos.questions.map(parseQ).filter(Boolean), picked = [];
    function draw() {
      var h = '<h2>' + esc(U.pos) + '</h2>';
      if (picked.length === 0 && !draw.started) h += '<p>' + esc(D.pos.intro) + '</p><p><button class="btn primary" type="button" id="pq-go">' + esc(U.start) + '</button></p>';
      else if (picked.length < qs.length) {
        var q = qs[picked.length];
        h += '<p class="meta">' + esc(D.pos.q.replace("%1$d", picked.length + 1).replace("%2$d", qs.length)) + '</p><h3>' + esc(q.text) + '</h3><div class="ser-ans">' +
          q.answers.map(function (a, i) { return '<button class="btn" type="button" data-a="' + i + '">' + esc(a.text) + '</button>'; }).join("") + '</div>';
      } else {
        var r = result(qs.map(function (q, i) { return q.answers[picked[i]]; }));
        h += '<p>' + esc(D.pos.result) + '</p><div class="card ser-res"><h3>' + esc(D.pos.names[r[0]]) + '</h3><p>' + esc(D.pos.desc[r[0]]) + '</p></div>' +
          (r[1] ? '<p>' + esc(D.pos.second.replace("%1$s", D.pos.names[r[1]])) + '</p>' : "") +
          '<p class="row"><a class="btn primary" href="../provar/">' + esc(U.cta) + '</a> <button class="btn" type="button" id="pq-again">' + esc(D.pos.again) + '</button></p>';
      }
      $("posicio").innerHTML = h;
      if ($("pq-go")) $("pq-go").onclick = function () { draw.started = true; draw(); };
      if ($("pq-again")) $("pq-again").onclick = function () { picked = []; draw(); };
      Array.prototype.forEach.call($("posicio").querySelectorAll("[data-a]"), function (b) {
        b.onclick = function () { picked.push(Number(b.getAttribute("data-a"))); draw(); };
      });
    }
    draw();
  }

  // ---------------------------------------------------------------- HC2 HC5 el cartell
  function wrap(c, text, x, y, max, lh) {
    var words = String(text).split(" "), l = "", out = [];
    words.forEach(function (w) { var t = l ? l + " " + w : w; if (c.measureText(t).width > max && l) { out.push(l); l = w; } else l = t; });
    if (l) out.push(l);
    out.forEach(function (s, i) { c.fillText(s, x, y + i * lh); });
    return y + out.length * lh;
  }
  function fitFont(c, text, weight, size, max) {
    var s = size;
    do { c.font = weight + " " + s + "px system-ui, sans-serif"; s -= 2; } while (c.measureText(text).width > max && s > 16);
  }
  function poster(U, variant, logo) {
    var cv = $("p-canvas"), c = cv.getContext("2d"), W = cv.width, H = cv.height;
    var jordi = variant === 1, T = jordi ? U.p2 : U.p1;
    var bg = jordi ? "#b71c1c" : "#0f5a22", band = jordi ? "#fcdd09" : "#1e8c34", acc = jordi ? "#b71c1c" : "#ffd23f", top = "#ffd23f";
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    // la pista dibuixada i la trajectòria de l'atac ràpid
    c.save(); c.translate(90, 520); c.globalAlpha = 0.95;
    c.fillStyle = band; c.fillRect(0, 0, 900, 420);
    c.strokeStyle = "#ffffff"; c.lineWidth = 8; c.strokeRect(0, 0, 900, 420);
    c.lineWidth = 12; c.beginPath(); c.moveTo(450, 0); c.lineTo(450, 420); c.stroke();
    c.setLineDash([22, 16]); c.lineWidth = 8; c.strokeStyle = acc;
    c.beginPath(); c.moveTo(110, 330); c.quadraticCurveTo(250, 180, 390, 290); c.quadraticCurveTo(405, 170, 365, 140); c.lineTo(600, 300); c.stroke();
    c.setLineDash([]);
    [[110, 330, "#fff"], [390, 290, acc], [365, 140, "#fff"]].forEach(function (p) { c.fillStyle = p[2]; c.beginPath(); c.arc(p[0], p[1], 26, 0, 7); c.fill(); });
    c.fillStyle = "#fff"; c.beginPath(); c.arc(600, 300, 18, 0, 7); c.fill(); c.strokeStyle = "#111"; c.lineWidth = 4; c.stroke();
    c.restore();
    if (jordi) { c.font = "110px system-ui"; c.textAlign = "center"; c.fillText("🌹📖", 770, 680); }
    // títol
    c.fillStyle = "#ffffff"; c.textAlign = "center";
    fitFont(c, T[0], "800", 74, W - 140); c.fillText(T[0], W / 2, 150);
    c.fillStyle = top; fitFont(c, T[1], "900", 112, W - 120); c.fillText(T[1], W / 2, 270);
    c.fillStyle = "#ffffff"; c.font = "600 46px system-ui, sans-serif"; wrap(c, T[2], W / 2, 350, W - 160, 56);
    c.font = "400 38px system-ui, sans-serif"; wrap(c, T[3], W / 2, 420, W - 160, 48);
    // peu: logo, QR i adreça
    c.fillStyle = "#ffffff"; c.fillRect(0, 1000, W, 350);
    if (logo) c.drawImage(logo, 70, 1050, 220, 220);
    var qr = $("p-qr").querySelector("canvas");
    if (qr) c.drawImage(qr, W - 300, 1040, 240, 240);
    c.fillStyle = "#10170f"; c.textAlign = "left"; c.font = "700 40px system-ui, sans-serif";
    wrap(c, "Club Vòlei Santpedor", 320, 1110, 420, 48);
    c.font = "400 30px system-ui, sans-serif"; var y = wrap(c, T[4], 320, 1170, 420, 38);
    fitFont(c, "clubvoleisantpedor.github.io/provar", "700", 28, 430); c.fillText("clubvoleisantpedor.github.io/provar", 320, y + 10);
    try { $("p-dl").href = cv.toDataURL("image/png"); } catch (e) { $("p-dl").hidden = true; }
    $("p-dl").setAttribute("download", jordi ? "cartell-sant-jordi-volei-manga.png" : "cartell-prova-el-volei.png");
  }

  function start() {
    var L = (VSP.lang === "es" || VSP.lang === "en") ? VSP.lang : "ca";
    var D = window.VSP_SERIE[L], U = UI[L];
    document.documentElement.lang = L;
    $("s-h1").textContent = U.h1; $("s-lead").textContent = U.lead; $("s-cta").textContent = U.cta; $("s-cta2").textContent = U.cta;
    $("s-rights").textContent = U.rights; $("s-quick-lab").textContent = U.quick; $("s-court-t").textContent = U.court;
    ["n-on", "n-j", "n-r", "n-g", "n-p", "n-c"].forEach(function (id, i) { $(id).textContent = U.nav[i]; });
    var ico = ["📺 ", "⚡ ", "📜 "];
    ["on", "jugades", "regles"].forEach(function (id, i) {
      var t = D.topics[i];
      $(id).innerHTML = "<h2>" + esc(ico[i] + t.title) + "</h2>" + t.lines.map(line).join("") +
        (i === 0 ? '<p class="row"><a class="btn" href="' + URL_3CAT + '" rel="noopener">' + esc(U.w3) + '</a> <a class="btn" href="' + URL_MANGA + '" rel="noopener">' + esc(U.wm) + '</a></p>' : "") +
        (i === 1 ? '<p class="meta">' + esc(D.quick) + '</p>' : "");
    });
    $("glossari").innerHTML = "<h2>" + esc(U.glos) + "</h2><p class=\"meta\">" + esc(U.glosIntro) + "</p>" + D.glossary.map(line).join("");
    quiz(D, U);
    $("p-h").textContent = U.ph; $("p-intro").textContent = U.pi; $("p-dl").textContent = U.dl;
    var variant = location.hash === "#sant-jordi" ? 1 : 0, logo = null;
    function chips() {
      $("p-variants").innerHTML = U.v.map(function (v, i) { return '<button class="chip" type="button" data-v="' + i + '" aria-pressed="' + (i === variant) + '">' + esc(v) + "</button>"; }).join("");
      Array.prototype.forEach.call($("p-variants").querySelectorAll("[data-v]"), function (b) {
        b.onclick = function () { variant = Number(b.getAttribute("data-v")); chips(); poster(U, variant, logo); };
      });
    }
    chips();
    if (window.QRCode) { try { new QRCode($("p-qr"), { text: URL_TRY, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M }); } catch (e) {} }
    var img = new Image();
    img.onload = function () { logo = img; poster(U, variant, logo); };
    img.onerror = function () { poster(U, variant, null); };
    img.src = "../live/logo.jpg";
    poster(U, variant, null);
    window.addEventListener("hashchange", function () { if (location.hash === "#sant-jordi" || location.hash === "#cartell") { variant = location.hash === "#sant-jordi" ? 1 : 0; chips(); poster(U, variant, logo); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
