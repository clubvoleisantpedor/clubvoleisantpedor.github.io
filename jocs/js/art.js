/* 🎨 J4 (app 01.80.00) A picture and a colour for every game (GameArt.kt): the cards of the hub and of
 * the secret path. SVG drawn in a 320 × 180 box that covers the card (xMidYMid slice). The ball is a
 * simple club ball (green and white). */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  var A = VSPG.art = {};

  A.COLORS = {
    toquets: ["#2f7fd6", "#1f5fa8"], recepcio: ["#f08a3c", "#c9601b"], servei: ["#7a4fd0", "#54329b"],
    colocacio: ["#d94f83", "#a62f5e"], bloqueig: ["#22938a", "#14665f"], rematada: ["#d6382f", "#9d211b"],
    platja: ["#4fb7e8", "#f0cd86"], rotacions: ["#e07b2e", "#b85a16"], quiz: ["#3d57c9", "#283c96"],
    memoria: ["#5a8f2e", "#3e681d"], arbitre: ["#455a64", "#2d3c44"], temporada: ["#123f6e", "#dfeefb"]
  };
  var SUN = "#ffd23f", RED = "#e4572e", GOLD = "#ffc107";

  function ball(x, y, r) {
    return '<g transform="translate(' + x + " " + y + ')"><circle r="' + r + '" fill="#fff"/>' +
      '<path d="M0 0Q' + -r * .5 + " " + r * .1 + " " + -r * .82 + " " + r * .56 + "M0 0Q" + r * .18 + " " + -r * .5 + " " + -r * .06 + " " + -r +
      "M0 0Q" + r * .3 + " " + r * .42 + " " + r * .9 + " " + r * .42 + '" stroke="#1c211e" stroke-width="' + r * .09 + '" fill="none"/>' +
      '<path d="M' + -r * .95 + " " + -r * .3 + "A" + r + " " + r + " 0 0 1 " + -r * .06 + " " + -r + "Q" + -r * .1 + " " + -r * .6 + " " + -r * .95 + " " + -r * .3 + '" fill="#1e8c34"/>' +
      '<circle r="' + r + '" fill="none" stroke="#1c211e" stroke-width="' + r * .09 + '"/></g>';
  }
  function net(y, c) {
    c = c || "#fff";
    var d = "M-10 " + y + "H330M-10 " + (y + 16) + "H330M-10 " + (y + 32) + "H330";
    for (var i = 0; i < 17; i++) d += "M" + i * 20 + " " + y + "v32";
    return '<path d="' + d + '" stroke="' + c + '" stroke-width="2" opacity=".55"/><path d="M-10 ' + y + 'H330" stroke="' + c + '" stroke-width="7"/>';
  }
  function arm(x, y, a) {
    return '<g transform="translate(' + x + " " + y + ") rotate(" + a + ')"><rect x="-13" y="0" width="26" height="110" rx="13" fill="#e9b08a"/>' +
      '<rect x="-16" y="56" width="32" height="70" rx="10" fill="#1e8c34"/><circle cy="2" r="17" fill="#e9b08a"/></g>';
  }
  var INNER = {
    toquets: function () { return '<circle cx="270" cy="38" r="22" fill="' + SUN + '"/>' + arm(128, 124, -14) + arm(192, 124, 14) + ball(160, 66, 38); },
    recepcio: function () { return '<path d="M40 24Q150 10 178 82" stroke="#fff" stroke-width="5" stroke-dasharray="3 13" stroke-linecap="round" fill="none"/>' + arm(150, 122, 24) + arm(214, 122, -24) + ball(184, 92, 26); },
    servei: function () { return net(76) + '<circle cx="246" cy="142" r="20" fill="' + SUN + '"/><circle cx="246" cy="142" r="9" fill="' + RED + '"/>' + ball(84, 52, 27); },
    colocacio: function () { return net(96) + arm(140, 84, -8) + arm(180, 84, 8) + ball(160, 46, 30); },
    bloqueig: function () { return net(74) + arm(120, 30, 0) + arm(166, 30, 0) + ball(226, 46, 25); },
    rematada: function () { return net(100) + '<path d="M150 34L236 128" stroke="' + SUN + '" stroke-width="14" stroke-linecap="round" opacity=".75"/>' + arm(128, 22, -38) + ball(240, 132, 27); },
    platja: function () { return '<circle cx="52" cy="40" r="25" fill="' + SUN + '"/><path d="M0 104H320V130H0z" fill="#1d86bd"/>' + net(74, "#fff7dd") + ball(210, 46, 24); },
    rotacions: function () {
      return '<rect x="92" y="18" width="136" height="140" fill="#f3a65f" stroke="#fff" stroke-width="5"/><path d="M92 66H228" stroke="#fff" stroke-width="4"/>' +
        [[116, 42], [160, 42], [204, 42], [116, 110], [160, 110], [204, 110]].map(function (p, i) {
          return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="16" fill="#1e8c34"/><text x="' + p[0] + '" y="' + (p[1] + 6) + '" font-size="17" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">' + (i + 1) + "</text>";
        }).join("");
    },
    quiz: function () { return '<path d="M70 22H250Q266 22 266 38V104Q266 120 250 120H176L150 148V120H70Q54 120 54 104V38Q54 22 70 22Z" fill="#fff"/><text x="160" y="100" font-size="80" font-weight="800" fill="#3d57c9" text-anchor="middle" font-family="sans-serif">?</text>'; },
    memoria: function () {
      return [70, 140, 210].map(function (x, i) {
        return '<rect x="' + x + '" y="' + (i === 1 ? 22 : 38) + '" width="58" height="82" rx="9" fill="' + (i === 1 ? "#fff" : SUN) + '" stroke="#1c211e" stroke-width="3"/>';
      }).join("") + ball(169, 63, 20);
    },
    arbitre: function () { return '<g transform="rotate(-10 130 90)"><rect x="96" y="32" width="58" height="88" rx="7" fill="' + SUN + '"/></g><g transform="rotate(12 200 90)"><rect x="172" y="32" width="58" height="88" rx="7" fill="' + RED + '"/></g>'; },
    temporada: function () {
      return '<path d="M160 14L214 84H190L230 140H90L130 84H106Z" fill="#1e8c34"/><rect x="150" y="140" width="20" height="22" fill="#7a4a24"/>' +
        [[160, 48], [138, 96], [182, 108], [160, 126]].map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7" fill="' + (i % 2 ? RED : SUN) + '"/>'; }).join("") + ball(258, 124, 24);
    }
  };

  function raw(g) {
    var c = A.COLORS[g] || ["#1e8c34", "#0d3b1e"];
    return '<rect width="320" height="180" fill="' + c[0] + '"/><path d="M0 128H320V180H0z" fill="' + c[1] + '"/>' + (INNER[g] ? INNER[g]() : "");
  }
  function svg(body) { return '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + body + "</svg>"; }

  /** The picture of game [g] (an id of P.GAMES) as SVG markup. */
  A.game = function (g) { return svg(raw(g)); };

  /** A game of the secret path: night and gold; the normal game it is a version of ([base], or null); locked: a silhouette. */
  A.secret = function (base, open) {
    var b = '<rect width="320" height="180" fill="#0b1a2e"/><path d="M0 128H320V180H0z" fill="#14284a"/>' +
      [[30, 20], [80, 50], [290, 30], [250, 70], [40, 100], [200, 16], [120, 30]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.5" fill="' + GOLD + '" opacity=".8"/>'; }).join("") +
      '<circle cx="276" cy="40" r="18" fill="' + GOLD + '" opacity=".9"/><circle cx="268" cy="34" r="16" fill="#0b1a2e"/>';
    if (!open) b += '<circle cx="160" cy="84" r="44" fill="#000" opacity=".55"/><circle cx="160" cy="84" r="44" fill="none" stroke="' + GOLD + '" stroke-opacity=".6" stroke-width="3"/>';
    else if (base) b += '<g transform="translate(160 92) scale(.62) translate(-160 -92)"><rect x="-6" y="-6" width="332" height="192" rx="26" fill="' + GOLD + '"/>' + raw(base) + "</g>";
    else b += '<circle cx="160" cy="86" r="52" fill="' + GOLD + '" opacity=".25"/>';
    return svg(b);
  };
})();
