/*
 * 🏆 vsp-v119 TORNEIG PROPI DEL CLUB (torneig/index.html). Una edició per document torneig/{ed} (docs/firestore.rules):
 *   torneig/{ed}                 portada, informació, normativa, categories, terminis (publicat=false: només admins i organitzadors)
 *   …/inscripcions/{id}          equips inscrits (públic: club, equip, categoria, estat); sense noms de jugadores
 *   …/contactes/{id}             la persona responsable de cada inscripció (només qui l'envia i l'organització)
 *   …/dades/calendari            {grups: {cat: {A: [ids]}}, p: [partits]} · …/dades/resultats {<id partit>: {sa, sb, punts, qui, quan}}
 *   …/anuncis, …/privat (tasques, comptes, acces), …/taula, …/voluntaris, …/interessats
 * Aquest fitxer: la lògica pura (VSP.trn, provada a tools/webtests/tests/torneig.mjs), la sessió (anònima o la de la zona
 * d'editors), la càrrega de dades i la pàgina pública. Les eines de l'organització són a js/torneig-org.js.
 * De moment en català: la pàgina és amagada. Es traduirà quan es publiqui.
 */
(function () {
  "use strict";
  var VSP = window.VSP, esc = VSP.esc, $ = function (id) { return document.getElementById(id); };
  var saved = VSP.store("theme"); if (saved) document.documentElement.setAttribute("data-theme", saved);
  if (VSP.store("text_size") === "large") document.documentElement.setAttribute("data-text", "large");

  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var ACTIVE = ["pendent", "acceptada"];
  var L = VSP.trn = {
    ROLES: { barra: "🍺 Barra", taula: "📋 Taula", cotxes: "🚗 Cotxes", muntatge: "🔧 Muntatge", arbitre: "🧑‍⚖️ Arbitratge" },
    STATES: { pendent: "⏳ Pendent", acceptada: "✅ Acceptada", espera: "🕒 En espera", rebutjada: "❌ No acceptada", baixa: "🚪 Baixa" },
    PHASES: { aviat: "🏐 Aviat", obert: "✋ Inscripcions obertes", ple: "🈵 Places exhaurides", tancat: "🗓️ Inscripcions tancades", joc: "🟢 En joc", acabat: "🏆 Acabat" },
    FASES: { grup: "Fase de grups", vuitens: "Vuitens", quarts: "Quarts de final", semis: "Semifinals", tercer: "3r i 4t lloc", final: "Final" },
    COLORS: ["blanc", "negre", "vermell", "blau", "verd", "groc", "taronja", "lila", "rosa", "gris"],
    slug: function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "").slice(0, 20); },
    cat: function (t, id) { return ((t && t.categories) || []).filter(function (c) { return c.id === id; })[0] || null; },
    catName: function (t, id) { var c = L.cat(t, id); return c ? c.nom : id; },
    lastDay: function (t) { return t.fins && t.fins > t.data ? t.fins : t.data; },
    used: function (ins, cat) { return ins.filter(function (i) { return i.cat === cat && ACTIVE.indexOf(i.estat) >= 0; }).length; },
    /** Places que queden en una categoria (null = sense límit). Pur: provat. */
    left: function (t, ins, cat) { var c = L.cat(t, cat); if (!c || !c.places) return null; return Math.max(0, c.places - L.used(ins, cat)); },
    /** Estat d'una inscripció nova: en espera si la categoria és plena. Pur: provat. */
    newState: function (t, ins, cat) { var l = L.left(t, ins, cat); return l === 0 ? "espera" : "pendent"; },
    /** El primer equip en espera d'una categoria (el més antic). */
    firstWaiting: function (ins, cat) {
      return ins.filter(function (i) { return i.cat === cat && i.estat === "espera"; }).sort(function (a, b) { return a.ordre - b.ordre; })[0] || null;
    },
    insOpen: function (t, nowMs) { return !!t.insOberta && (!t.tancaMs || nowMs < t.tancaMs); },
    mayChange: function (t, nowMs) { var lim = t.baixaMs || t.tancaMs || 0; return !lim || nowMs < lim; },
    /** Fase de la portada (TW1). Pur: provat. */
    phase: function (t, ins, now) {
      var today = VSP.isoDay(now);
      if (t.data && today > L.lastDay(t)) return "acabat";
      if (t.data && today >= t.data) return "joc";
      if (L.insOpen(t, now.getTime())) {
        var cats = t.categories || [];
        var full = cats.length && cats.every(function (c) { return c.places && L.left(t, ins, c.id) === 0; });
        return full ? "ple" : "obert";
      }
      if (t.tancaMs && now.getTime() >= t.tancaMs) return "tancat";
      return "aviat";
    },
    /** Dies que falten fins a [iso] (0 = avui). */
    daysTo: function (iso, now) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); if (!m) return null;
      var a = new Date(+m[1], +m[2] - 1, +m[3]), b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return Math.round((a - b) / 86400000);
    },
    groupName: function (i) { return String.fromCharCode(65 + i); },
    /** Sorteig de grups: [ids] en ordre de caps de sèrie (o barrejats) repartits en serp. Pur: provat. */
    drawGroups: function (ids, n, rnd) {
      var l = ids.slice();
      if (rnd) for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var x = l[i]; l[i] = l[j]; l[j] = x; }
      var g = []; for (var k = 0; k < n; k++) g.push([]);
      l.forEach(function (id, idx) { var row = Math.floor(idx / n), col = idx % n; g[row % 2 ? n - 1 - col : col].push(id); });
      return g;
    },
    /** Tots contra tots (mètode del cercle): rondes de parelles [a, b]. Pur: provat. */
    roundRobin: function (ids) {
      var l = ids.slice(); if (l.length < 2) return [];
      if (l.length % 2) l.push(null);
      var n = l.length, rounds = [];
      for (var r = 0; r < n - 1; r++) {
        var pairs = [];
        for (var i = 0; i < n / 2; i++) { var a = l[i], b = l[n - 1 - i]; if (a && b) pairs.push(r % 2 ? [b, a] : [a, b]); }
        rounds.push(pairs);
        l.splice(1, 0, l.pop());
      }
      return rounds;
    },
    addMin: function (h, m) {
      var x = /^(\d{1,2}):(\d{2})$/.exec(h || ""); if (!x) return h;
      var t = (+x[1]) * 60 + (+x[2]) + m; t = Math.max(0, Math.min(t, 23 * 60 + 59));
      return pad(Math.floor(t / 60)) + ":" + pad(t % 60);
    },
    /**
     * Calendari: posa hora i pista a [games] ({id, cat, grup, a, b}, en ordre de rondes) amb [o.pistes] pistes des de [o.inici]
     * cada [o.minuts], el dia [o.data]. Evita que un equip jugui dues franges seguides si pot, i hi posa d'àrbitre un equip
     * de la mateixa categoria que descansa. Pur: provat.
     */
    schedule: function (games, o) {
      var left = games.slice(), out = [], slot = 0, prev = {}, pistes = Math.max(1, o.pistes || 1);
      while (left.length && slot < 200) {
        var busy = {}, inSlot = [];
        // primer els que no han jugat la franja d'abans; si no n'hi ha prou, els altres
        [true, false].forEach(function (strict) {
          for (var i = 0; i < left.length && inSlot.length < pistes; i++) {
            var g = left[i];
            if (busy[g.a] || busy[g.b]) continue;
            if (strict && (prev[g.a] || prev[g.b])) continue;
            inSlot.push(g); busy[g.a] = busy[g.b] = 1; left.splice(i, 1); i--;
          }
        });
        var hora = L.addMin(o.inici || "09:00", slot * (o.minuts || 30));
        inSlot.forEach(function (g, k) {
          var idle = (o.teams && o.teams[g.cat] || []).filter(function (t) { return !busy[t] && t !== g.a && t !== g.b; });
          var arb = idle.filter(function (t) { return prev[t]; })[0] || idle[0] || "";
          if (arb) busy[arb] = 1;
          out.push(Object.assign({}, g, { data: o.data || "", hora: hora, pista: k + 1, arb: arb }));
        });
        prev = {}; inSlot.forEach(function (g) { prev[g.a] = prev[g.b] = 1; });
        slot++;
      }
      return out;
    },
    /** Avisos del calendari: un equip a dues pistes alhora, que arbitra mentre juga o que juga franges seguides. Pur: provat. */
    conflicts: function (p) {
      var bySlot = {}, out = [];
      p.forEach(function (m) { var k = (m.data || "") + " " + m.hora; (bySlot[k] = bySlot[k] || []).push(m); });
      var slots = Object.keys(bySlot).sort();
      slots.forEach(function (k, i) {
        var seen = {};
        bySlot[k].forEach(function (m) {
          [m.a, m.b].forEach(function (t) { if (!t) return; if (seen[t]) out.push({ kind: "doble", id: m.id, team: t, slot: k }); seen[t] = 1; });
          if (m.pista && bySlot[k].some(function (x) { return x !== m && x.pista === m.pista; }) && !seen["p" + m.pista]) { out.push({ kind: "pista", id: m.id, slot: k }); seen["p" + m.pista] = 1; }
        });
        bySlot[k].forEach(function (m) { if (m.arb && seen[m.arb]) out.push({ kind: "arbitre", id: m.id, team: m.arb, slot: k }); });
        if (i && slots[i - 1].slice(0, 10) === k.slice(0, 10)) {
          var before = {}; bySlot[slots[i - 1]].forEach(function (m) { before[m.a] = before[m.b] = 1; });
          bySlot[k].forEach(function (m) { [m.a, m.b].forEach(function (t) { if (t && before[t]) out.push({ kind: "seguit", id: m.id, team: t, slot: k }); }); });
        }
      });
      return out;
    },
    /** «25-20 18-25 15-10» → [[25,20],[18,25],[15,10]]. Pur: provat. */
    parsePts: function (s) {
      var out = []; String(s || "").replace(/(\d{1,2})\s*[-–:]\s*(\d{1,2})/g, function (_, a, b) { out.push([+a, +b]); }); return out;
    },
    played: function (r) { return !!r && typeof r.sa === "number" && typeof r.sb === "number" && (r.sa !== r.sb); },
    /** Resol els equips d'eliminatòria: aDe/bDe «W:m5» (guanyador), «L:m5» (perdedor) o «1:A» (1r del grup A de la categoria). */
    resolve: function (t, cal, res) {
      var p = (cal && cal.p) || [], byId = {};
      p.forEach(function (m) { byId[m.id] = m; });
      var cache = {};
      function stand(cat, g) {
        var k = cat + ":" + g; if (cache[k]) return cache[k];
        var ids = ((cal.grups || {})[cat] || {})[g] || [];
        var gm = p.filter(function (m) { return m.cat === cat && m.fase === "grup" && m.grup === g; });
        var done = gm.length && gm.every(function (m) { return L.played(res[m.id]); });
        return (cache[k] = done ? L.standings(ids, gm, res) : null);
      }
      function team(ref, cat, depth) {
        if (!ref || depth > 12) return "";
        var w = /^([WL]):(.+)$/.exec(ref);
        if (w) { var m = byId[w[2]]; if (!m) return ""; var r = res[m.id]; if (!L.played(r)) return "";
          var a = m.a || team(m.aDe, m.cat, depth + 1), b = m.b || team(m.bDe, m.cat, depth + 1);
          return (r.sa > r.sb) === (w[1] === "W") ? a : b; }
        var g = /^(\d+):(.+)$/.exec(ref);
        if (g) { var s = stand(cat, g[2]); var row = s && s[+g[1] - 1]; return row ? row.id : ""; }
        return "";
      }
      return p.map(function (m) {
        if (m.a && m.b) return m;
        return Object.assign({}, m, { a: m.a || team(m.aDe, m.cat, 0), b: m.b || team(m.bDe, m.cat, 0) });
      });
    },
    /** Etiqueta d'un lloc encara buit: «1r A», «Guanyador P12». */
    refLabel: function (ref, p) {
      var w = /^([WL]):(.+)$/.exec(ref || ""); if (w) { var n = 0; p.forEach(function (m, i) { if (m.id === w[2]) n = i + 1; }); return (w[1] === "W" ? "Guanya P" : "Perd P") + n; }
      var g = /^(\d+):(.+)$/.exec(ref || ""); if (g) return g[1] + "r " + g[2];
      return "?";
    },
    /**
     * Classificació d'un grup: partits guanyats, després diferència de sets, després diferència de punts, després el
     * partit entre ells. Files {id, pj, pg, pp, sf, sc, pf, pc}. Pur: provat.
     */
    standings: function (ids, games, res) {
      var row = {}; ids.forEach(function (id) { row[id] = { id: id, pj: 0, pg: 0, pp: 0, sf: 0, sc: 0, pf: 0, pc: 0 }; });
      var h2h = {};
      games.forEach(function (m) {
        var r = res[m.id]; if (!L.played(r) || !row[m.a] || !row[m.b]) return;
        var A = row[m.a], B = row[m.b], pts = L.parsePts(r.punts);
        A.pj++; B.pj++; A.sf += r.sa; A.sc += r.sb; B.sf += r.sb; B.sc += r.sa;
        pts.forEach(function (x) { A.pf += x[0]; A.pc += x[1]; B.pf += x[1]; B.pc += x[0]; });
        if (r.sa > r.sb) { A.pg++; B.pp++; h2h[m.a + ">" + m.b] = 1; } else { B.pg++; A.pp++; h2h[m.b + ">" + m.a] = 1; }
      });
      return ids.map(function (id) { return row[id]; }).sort(function (x, y) {
        return (y.pg - x.pg) || ((y.sf - y.sc) - (x.sf - x.sc)) || ((y.pf - y.pc) - (x.pf - x.pc)) || (h2h[y.id + ">" + x.id] ? 1 : h2h[x.id + ">" + y.id] ? -1 : 0);
      });
    },
    /**
     * Eliminatòries d'una categoria a partir dels grups: [perGroup] equips per grup → creuaments 1r contra l'últim classificat
     * d'un altre grup, i les rondes següents amb «W:» fins a la final (i el 3r i 4t lloc). Pur: provat.
     */
    knockout: function (cat, groups, perGroup, startN) {
      var seeds = [];
      for (var pos = 1; pos <= perGroup; pos++) groups.forEach(function (g) { seeds.push(pos + ":" + g); });
      var size = 1; while (size < seeds.length) size *= 2;
      if (seeds.length < 2) return [];
      var n = startN || 1, out = [], round = [];
      var names = { 2: "final", 4: "semis", 8: "quarts", 16: "vuitens" };
      for (var i = 0; i < size / 2; i++) {
        var a = seeds[i], b = seeds[size - 1 - i] || "";
        if (a && b && a.split(":")[1] === b.split(":")[1] && groups.length > 1) {
          // mateix grup: canvia amb el del creuament següent
          var j = size - 2 - i; if (j > i && seeds[j]) { var x = seeds[j]; seeds[j] = b; b = x; seeds[size - 1 - i] = b; }
        }
        round.push({ a: a, b: b });
      }
      var prev = [];
      round.forEach(function (x) {
        if (!x.b) { prev.push(x.a); return; }   // passa directament (exempt)
        var id = "k" + (n++) + "_" + cat; out.push({ id: id, cat: cat, fase: names[size] || "vuitens", aDe: x.a, bDe: x.b, a: "", b: "" }); prev.push("W:" + id);
      });
      var s = size / 2;
      while (prev.length > 1) {
        var next = [], semis = s === 2;
        for (var k = 0; k < prev.length; k += 2) {
          var id2 = "k" + (n++) + "_" + cat;
          out.push({ id: id2, cat: cat, fase: names[s] || "vuitens", aDe: prev[k], bDe: prev[k + 1], a: "", b: "" });
          next.push("W:" + id2);
        }
        if (semis && prev.length === 2 && /^W:/.test(prev[0]) && /^W:/.test(prev[1])) {
          out.push({ id: "k" + (n++) + "_" + cat, cat: cat, fase: "tercer", aDe: "L:" + prev[0].slice(2), bDe: "L:" + prev[1].slice(2), a: "", b: "" });
        }
        prev = next; s = s / 2;
      }
      return out;
    },
    /** Endarrereix [min] minuts els partits de [data] a la [pista] (0 = totes) des de [from]. Pur: provat. */
    shift: function (p, data, pista, from, min) {
      return p.map(function (m) {
        if ((m.data || data) !== data || (pista && m.pista !== pista) || !m.hora || m.hora < from) return m;
        return Object.assign({}, m, { hora: L.addMin(m.hora, min) });
      });
    },
    /** Campions d'una categoria: guanyador i finalista de la final, i el 3r. */
    podium: function (cat, p, res) {
      var f = p.filter(function (m) { return m.cat === cat && m.fase === "final"; })[0], t = p.filter(function (m) { return m.cat === cat && m.fase === "tercer"; })[0];
      var out = {};
      if (f && L.played(res[f.id])) { var r = res[f.id]; out.first = r.sa > r.sb ? f.a : f.b; out.second = r.sa > r.sb ? f.b : f.a; }
      if (t && L.played(res[t.id])) { var r3 = res[t.id]; out.third = r3.sa > r3.sb ? t.a : t.b; }
      return out;
    },
    /** Fitxer de calendari (.ics) dels partits [ms]. Pur: provat. */
    ics: function (t, ms, name) {
      var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Club Volei Santpedor//Torneig//CA", "CALSCALE:GREGORIAN"];
      var clean = function (s) { return String(s || "").replace(/[\\;,]/g, function (c) { return "\\" + c; }).replace(/\n/g, "\\n"); };
      ms.forEach(function (m) {
        var d = (m.data || t.data || "").replace(/-/g, ""); if (!d || !m.hora) return;
        var st = d + "T" + m.hora.replace(":", "") + "00", en = d + "T" + L.addMin(m.hora, t.minuts || 30).replace(":", "") + "00";
        lines.push("BEGIN:VEVENT", "UID:" + clean(m.id) + "-" + clean(t.id) + "@clubvoleisantpedor", "DTSTAMP:" + st, "DTSTART:" + st, "DTEND:" + en,
          "SUMMARY:" + clean("🏐 " + name(m.a) + " – " + name(m.b)), "LOCATION:" + clean((t.lloc || "") + (m.pista ? " · Pista " + m.pista : "")), "END:VEVENT");
      });
      lines.push("END:VCALENDAR");
      return lines.join("\r\n");
    },
    /** Inscripcions en CSV (amb el contacte, només per a l'organització). Pur: provat. */
    csv: function (t, ins, contacts) {
      var q = function (s) { s = String(s == null ? "" : s); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
      var rows = [["Categoria", "Club", "Equip", "Color", "Jugadores", "Estat", "Pagat", "Responsable", "Telèfon", "Correu"]];
      ins.forEach(function (i) { var c = contacts[i.id] || {}; rows.push([L.catName(t, i.cat), i.club, i.equip, i.color, i.jugadores, i.estat, i.pagat ? "sí" : "no", c.nom, c.tel, c.email]); });
      return "\ufeff" + rows.map(function (r) { return r.map(q).join(";"); }).join("\r\n");
    },
    /** Còpia per a l'edició següent: la configuració sense inscripcions ni resultats, amagada i sense dates. Pur: provat. */
    dup: function (t, ed, autor) {
      var keep = ["nom", "lloc", "adreca", "mapa", "contacte", "info", "faq", "normativa", "normativaPdf", "format", "categories", "preu", "pagament",
        "youtube", "pistes", "minuts", "franges", "calen", "org"];
      var o = { publicat: false, insOberta: false, tancaMs: 0, baixaMs: 0, data: "", fins: "", autor: autor, edicio: ed };
      keep.forEach(function (k) { if (t[k] !== undefined) o[k] = t[k]; });
      o.nom = String(o.nom || "Torneig").replace(/\b(19|20)\d\d\b/, ed);
      return o;
    },
    /** Codi de taula del dia: 6 lletres i números sense els que es confonen. */
    code: function (rnd) { var a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", s = ""; for (var i = 0; i < 6; i++) s += a.charAt(Math.floor((rnd || Math.random)() * a.length)); return s; },
    newId: function () { var a = "abcdefghijkmnopqrstuvwxyz23456789", s = ""; var r = new Uint8Array(20); (window.crypto || {}).getRandomValues(r); for (var i = 0; i < 20; i++) s += a.charAt(r[i] % a.length); return s; },
    money: function (c) { return ((Number(c) || 0) / 100).toLocaleString("ca-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; },
    /** Text amb «## títol», «- punt» i paràgrafs → HTML escapat. */
    md: function (s) {
      var out = [], list = false;
      String(s || "").split(/\r?\n/).forEach(function (line) {
        var l = line.trim();
        if (/^- /.test(l)) { if (!list) { out.push("<ul>"); list = true; } out.push("<li>" + linkify(l.slice(2)) + "</li>"); return; }
        if (list) { out.push("</ul>"); list = false; }
        if (/^## /.test(l)) out.push("<h3>" + esc(l.slice(3)) + "</h3>");
        else if (l) out.push("<p>" + linkify(l) + "</p>");
      });
      if (list) out.push("</ul>");
      return out.join("");
    },
    TASKS: ["Reservar el pavelló i les pistes", "Permís de l'ajuntament", "Assegurança de l'activitat", "Àrbitres", "Farmaciola i telèfon d'urgències",
      "Trofeus i medalles", "Pilotes, xarxes i marcadors", "Bar: begudes i menjar", "Megafonia i música", "Cartell i difusió", "Muntatge el dia abans",
      "Desmuntatge i neteja"]
  };
  function linkify(s) {
    return esc(s).replace(/https:\/\/[^\s<]+/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>"; });
  }

  // ---------- sessió: la de la zona d'editors (si n'hi ha) o l'anònima del web
  var RT = "vspe_refresh";
  function edRefresh() {
    try { var s = sessionStorage.getItem(RT); if (s) return { t: s, st: sessionStorage }; } catch (e) {}
    try { var l = localStorage.getItem(RT); if (l) return { t: l, st: localStorage }; } catch (e) {}
    return null;
  }
  /** Fa servir el compte d'editor per a totes les crides si n'hi ha; torna {uid, role, nom} o null. */
  VSP.trnSession = function () {
    var rt = edRefresh(); if (!rt) return Promise.resolve(null);
    var tok = null, until = 0, refresh = rt.t;
    function renew() {
      return fetch("https://securetoken.googleapis.com/v1/token?key=" + VSP.FIREBASE_KEY, { method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(refresh) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.id_token) throw new Error("token"); return j; }); })
        .then(function (j) {
          tok = j.id_token; until = Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60000;
          if (j.refresh_token && j.refresh_token !== refresh) { refresh = j.refresh_token; try { rt.st.setItem(RT, refresh); } catch (e) {} }
          return j;
        });
    }
    return renew().then(function (j) {
      VSP.token = function () { return Date.now() < until ? Promise.resolve(tok) : renew().then(function () { return tok; }); };
      VSP.trnUid = j.user_id;
      return VSP.fs.get("editors/" + j.user_id).then(function (p) { return p ? { uid: j.user_id, role: p.role, nom: p.nom || "" } : null; }, function () { return null; });
    }).catch(function () { return null; });
  };

  // ---------- dades
  var D = VSP.trnData = { ed: null, t: null, ins: [], cal: { p: [], grups: {} }, res: {}, ann: [], me: null, org: false, admin: false, sponsors: [] };
  VSP.trnPath = function (s) { return "torneig/" + D.ed + (s ? "/" + s : ""); };
  function loadEdition() {
    var want = (/[?&]ed=(\w+)/.exec(location.search) || [])[1];
    if (D.admin) {
      return VSP.fs.list("torneig").then(function (l) {
        l.sort(function (a, b) { return a.id < b.id ? 1 : -1; });
        return (want && l.filter(function (x) { return x.id === want; })[0]) || l[0] || null;
      });
    }
    // un organitzador que no és admin no pot llistar les edicions amagades: les busca pel nom (l'any)
    var y = new Date().getFullYear(), ids = want ? [want] : [String(y + 1), String(y), String(y + 2)];
    var tryGet = function (i) {
      if (i >= ids.length) return Promise.resolve(null);
      return VSP.fs.get("torneig/" + ids[i]).catch(function () { return null; }).then(function (t) { return t || tryGet(i + 1); });
    };
    return tryGet(0).then(function (t) { return t || published(); });
  }
  function published() {
    var want = (/[?&]ed=(\w+)/.exec(location.search) || [])[1];
    return VSP.fs.query({ from: [{ collectionId: "torneig" }], where: { fieldFilter: { field: { fieldPath: "publicat" }, op: "EQUAL", value: { booleanValue: true } } } })
      .then(function (l) { l.sort(function (a, b) { return a.id < b.id ? 1 : -1; }); return (want && l.filter(function (x) { return x.id === want; })[0]) || l[0] || null; });
  }
  VSP.trnReload = function (light) {
    var P = VSP.trnPath;
    var jobs = [VSP.fs.get(P("dades/calendari")).catch(function () { return null; }), VSP.fs.get(P("dades/resultats")).catch(function () { return null; }),
      VSP.fs.list(P("anuncis")).catch(function () { return []; })];
    if (!light) jobs.push(VSP.fs.list(P("inscripcions")).catch(function () { return []; }), VSP.fs.get(P()).catch(function () { return null; }));
    return Promise.all(jobs).then(function (r) {
      D.cal = r[0] || { p: [], grups: {} }; D.cal.p = D.cal.p || []; D.cal.grups = D.cal.grups || {};
      D.res = r[1] || {}; delete D.res.id;
      D.ann = r[2] || [];
      if (!light) { D.ins = r[3] || []; if (r[4]) D.t = r[4]; }
    });
  };
  function boot() {
    VSP.trnSession().then(function (me) {
      D.me = me; D.admin = !!me && me.role === "admin";
      // un organitzador (llista org) no és admin: ho sabrem quan llegim l'edició
      D.org = D.admin || (!!me && ["junta", "entrenador"].indexOf(me.role) >= 0);
      return loadEdition().catch(function () { return null; });
    }).then(function (t) {
      if (t && !D.admin) D.org = !!D.me && (t.org || []).indexOf(D.me.uid) >= 0;
      // amagat: encara que el servidor el donés, la pàgina no l'ensenya a qui no l'organitza
      if (t && t.publicat !== true && !D.org && !D.admin) t = null;
      else if (!t && !D.admin) D.org = false;
      if (!t) return hidden();
      D.ed = t.id; D.t = t;
      return VSP.trnReload().then(function () {
        VSP.fs.list("patrocinadors").then(function (l) { D.sponsors = l; if (/^#info/.test(location.hash || "#info")) route(); }).catch(function () {});
        route();
        setInterval(liveTick, 30000);
      });
    }).catch(function (e) { $("trn-body").innerHTML = '<p class="err">No s\'ha pogut carregar: ' + esc(VSP.errText(e)) + "</p>"; });
  }
  function hidden() {
    $("trn-phase").textContent = "🔒";
    $("trn-name").textContent = "Torneig del club";
    if (D.admin) { VSP.trnOrg.create(); return; }
    $("trn-body").innerHTML = '<div class="card"><b>🔒 Aquesta pàgina encara no està disponible.</b><p class="meta">Quan el club tingui el torneig a punt, el trobaràs aquí.</p>' +
      '<p><a class="btn ghost" href="../">← Torna al web del club</a></p></div>';
  }
  function liveTick() {
    if (document.hidden || !D.t) return;
    var ph = L.phase(D.t, D.ins, new Date());
    if (ph !== "joc" && !/^#tv/.test(location.hash)) return;
    VSP.trnReload(true).then(function () { if (!/^#org|^#ins-|^#inscripcio/.test(location.hash)) route(); });
  }

  // ---------- pàgina pública
  var TABS = [["info", "ℹ️ Info"], ["normes", "📜 Normativa"], ["inscripcio", "✋ Inscripció"], ["calendari", "🗓️ Calendari"], ["resultats", "🏆 Resultats"], ["anuncis", "📣 Anuncis"]];
  var name = VSP.trnTeam = function (id) {
    var i = D.ins.filter(function (x) { return x.id === id; })[0];
    return i ? i.equip + (i.club && i.equip.indexOf(i.club) < 0 ? " (" + i.club + ")" : "") : (id ? "?" : "—");
  };
  function short(id) { var i = D.ins.filter(function (x) { return x.id === id; })[0]; return i ? i.equip : "—"; }
  function header() {
    var t = D.t, now = new Date(), ph = L.phase(t, D.ins, now);
    $("trn-phase").textContent = L.PHASES[ph] + (t.publicat ? "" : " · 🔒 amagat");
    $("trn-name").textContent = t.nom || "Torneig";
    var when = t.data ? VSP.fmtDate(t.data, true) + (t.fins && t.fins > t.data ? " – " + VSP.fmtDate(t.fins, true) : "") : "📅 Data per confirmar";
    $("trn-when").textContent = when + (t.lloc ? " · 📍 " + t.lloc : "");
    var dd = t.data ? L.daysTo(t.data, now) : null, c = $("trn-count");
    c.hidden = !(dd > 0);
    if (dd > 0) c.textContent = dd === 1 ? "⏳ Demà comença!" : "⏳ Falten " + dd + " dies";
    var cur = (location.hash || "#info").slice(1).split("-")[0];
    $("trn-tabs").hidden = false;
    $("trn-tabs").innerHTML = TABS.map(function (x) {
      return '<a href="#' + x[0] + '"' + (cur === x[0] ? ' aria-current="page"' : "") + ">" + x[1] + "</a>";
    }).join("") + (D.org || D.admin ? '<a class="org" href="#org"' + (cur === "org" ? ' aria-current="page"' : "") + ">🛠️ Organització</a>" : "");
    var pinned = D.ann.filter(function (a) { return a.canvi && !expired(a); })[0];
    $("trn-banner").innerHTML = pinned ? '<div class="card trn-ann chg"><b>⚠️ ' + esc(pinned.text) + "</b></div>" : "";
  }
  function expired(a) { return a.caduca && a.caduca < new Date().toISOString(); }
  function route() {
    var h = (location.hash || "#info").slice(1);
    $("trn-tv").hidden = h !== "tv"; document.querySelector("main").hidden = h === "tv";
    if (!D.t) return;
    if (h === "tv") return tv();
    if (h === "imprimeix" && (D.org || D.admin)) return VSP.trnOrg.print();
    header();
    var body = $("trn-body");
    if (/^org/.test(h)) { if (D.org || D.admin) VSP.trnOrg.render(body, h); else location.hash = "#info"; return; }
    if (/^ins-/.test(h)) return myIns(body, h.slice(4));
    if (h === "taula") return VSP.trnOrg.table(body);
    ({ info: info, normes: normes, inscripcio: inscripcio, calendari: calendari, resultats: resultats, anuncis: anuncis }[h] || info)(body);
  }
  VSP.trnRoute = route;
  window.addEventListener("hashchange", route);

  function info(body) {
    var t = D.t, now = new Date(), ph = L.phase(t, D.ins, now), h = [];
    // l'acció del moment (TW1)
    if (ph === "obert") h.push('<div class="card soft"><b>✋ Inscripcions obertes</b>' + (t.tancaData ? '<p class="meta">Fins al ' + esc(VSP.fmtDate(t.tancaData, true)) + "</p>" : "") +
      '<p><a class="btn primary" href="#inscripcio">Inscriu el teu equip</a></p></div>');
    else if (ph === "aviat") h.push('<div class="card soft"><b>✋ Inscripcions</b><p class="meta">S\'obriran ' + (t.obreData ? "el " + esc(VSP.fmtDate(t.obreData, true)) : "quan tinguem la data") +
      '.</p><p><button class="btn primary" id="trn-notify" type="button">🔔 Avisa\'m quan s\'obrin</button></p></div>');
    else if (ph === "joc") h.push(nowPlaying());
    else if (ph === "acabat") h.push(after());
    var mine = (VSP.storeJson("trn_mine_" + D.ed, undefined, []) || []);
    if (mine.length) h.push('<div class="card"><b>📋 Les meves inscripcions</b>' + mine.map(function (id) {
      return '<p><a href="#ins-' + esc(id) + '">' + esc(name(id) === "?" ? "La meva inscripció" : name(id)) + " ›</a></p>"; }).join("") + "</div>");
    if ((t.categories || []).length) {
      h.push("<h2>👧 Categories</h2>" + (t.categories || []).map(function (c) {
        var l = L.left(t, D.ins, c.id), u = L.used(D.ins, c.id);
        return '<div class="card"><div class="trn-row" style="justify-content:space-between"><b>' + esc(c.nom) + "</b><span>" + (c.places ? (l ? "Queden " + l + " de " + c.places + " places" : "🈵 Plena · llista d'espera") : u + " equips") +
          "</span></div>" + (c.places ? '<div class="trn-bar' + (l === 0 ? " full" : "") + '"><i style="width:' + Math.min(100, Math.round(u * 100 / c.places)) + '%"></i></div>' : "") +
          (c.preu ? '<p class="meta">' + esc(L.money(c.preu)) + " per equip</p>" : "") + "</div>";
      }).join(""));
    }
    if (t.format) h.push("<h2>🏐 Format</h2><div class=\"trn-md\">" + L.md(t.format) + "</div>");
    // TW2 informació pràctica
    h.push("<h2>📍 Com arribar</h2><div class=\"card\"><b>" + esc(t.lloc || "Lloc per confirmar") + "</b>" + (t.adreca ? "<p>" + esc(t.adreca) + "</p>" : "") +
      (VSP.safeUrl(t.mapa) ? '<p><a class="btn ghost" href="' + esc(t.mapa) + '" target="_blank" rel="noopener">🗺️ Obre el mapa</a></p>' : "") + "</div>");
    (t.info || []).forEach(function (s) { h.push("<h2>" + esc(s.t) + '</h2><div class="trn-md">' + L.md(s.x) + "</div>"); });
    if ((t.faq || []).length) h.push("<h2>❓ Preguntes freqüents</h2>" + t.faq.map(function (f) { return "<details class=\"card\"><summary><b>" + esc(f.q) + "</b></summary><div class=\"trn-md\">" + L.md(f.a) + "</div></details>"; }).join(""));
    if (t.contacte) h.push("<h2>📞 Contacte</h2><p>" + linkify(t.contacte) + "</p>");
    // TO7: les famílies s'apunten de voluntàries (noms d'adults; només amb el torneig visible)
    var calen = t.calen || {}, roles = Object.keys(L.ROLES).filter(function (k) { return calen[k]; });
    if ((t.franges || []).length && roles.length && ph !== "acabat") h.push('<h2>🙋 Vols donar un cop de mà?</h2><div class="card form"><div class="two"><div><label for="tv-f">Franja</label><select id="tv-f">' +
      t.franges.map(function (f) { return '<option value="' + esc(f) + '">' + esc(f.slice(0, 2) + ":" + f.slice(2)) + "</option>"; }).join("") + '</select></div><div><label for="tv-r">Feina</label><select id="tv-r">' +
      roles.map(function (k) { return '<option value="' + k + '">' + esc(L.ROLES[k]) + "</option>"; }).join("") + '</select></div></div><label for="tv-n">El teu nom</label><input id="tv-n" maxlength="40" autocomplete="name">' +
      '<p><button class="btn ghost" id="tv-go" type="button">M\'hi apunto</button></p><p id="tv-msg" class="meta"></p></div>');
    // TW9 patrocinadors
    var sp = (D.sponsors || []).filter(function (s) { return s.nom; }).sort(function (a, b) { return (a.ordre || 0) - (b.ordre || 0); });
    if (sp.length) h.push("<h2>🤝 Amb el suport de</h2><div class=\"trn-sp\">" + sp.map(function (s) {
      var inner = /^data:image\/(png|jpe?g|webp);base64,/.test(s.logo || "") ? '<img src="' + esc(s.logo) + '" alt="' + esc(s.nom) + '">' : "<b>" + esc(s.nom) + "</b>";
      return VSP.safeUrl(s.web) ? '<a href="' + esc(s.web) + '" target="_blank" rel="noopener">' + inner + "</a>" : "<span>" + inner + "</span>";
    }).join("") + "</div>");
    if (VSP.safeUrl(t.youtube)) h.push('<p><a class="btn ghost" href="' + esc(t.youtube) + '" target="_blank" rel="noopener">📺 Vídeos i directes del torneig</a></p>');
    body.innerHTML = h.join("");
    var n = $("trn-notify"); if (n) n.addEventListener("click", notifyMe);
    var vg = $("tv-go"); if (vg) vg.addEventListener("click", function () {
      var f = $("tv-f").value, rol = $("tv-r").value, nom = $("tv-n").value.trim(); if (nom.length < 2) { $("tv-msg").textContent = "Escriu el teu nom."; return; }
      vg.disabled = true;
      VSP.token().then(function () { var uid = VSP.trnUid || VSP.uid();
        return VSP.fs.set(VSP.trnPath("voluntaris/" + uid + "_" + f + "_" + rol), { owner: uid, franja: f, rol: rol, nom: nom, creat: VSP.ts(new Date().toISOString()) }); })
        .then(function () { $("tv-msg").textContent = "✅ Gràcies! T'hem apuntat."; vg.disabled = false; }, function (e) { vg.disabled = false; $("tv-msg").textContent = VSP.errText(e); });
    });
  }
  // TW11: «Avisa'm» desa només que aquest mòbil hi està interessat (cap dada); l'avís surt amb els avisos del club
  function notifyMe() {
    var b = $("trn-notify"); b.disabled = true;
    VSP.token().then(function () {
      var uid = VSP.trnUid || VSP.uid();
      return VSP.fs.set(VSP.trnPath("interessats/" + uid), { owner: uid, creat: VSP.ts(new Date().toISOString()) });
    }).then(function () {
      b.textContent = "✅ T'avisarem"; VSP.store("trn_notify_" + D.ed, "1");
      VSP.toast("T'avisarem amb els avisos del club. Activa les notificacions del web o fes servir l'app.");
    }, function (e) { b.disabled = false; VSP.toast(VSP.errText(e)); });
  }
  function nowPlaying() {
    var t = D.t, today = VSP.today(), hm = VSP.pad(new Date().getHours()) + ":" + VSP.pad(new Date().getMinutes());
    var p = L.resolve(t, D.cal, D.res).filter(function (m) { return (m.data || t.data) === today && m.hora && !L.played(D.res[m.id]); })
      .sort(function (a, b) { return a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : a.pista - b.pista; });
    var cur = p.filter(function (m) { return m.hora <= hm; }), next = p.filter(function (m) { return m.hora > hm; }).slice(0, 6);
    return '<div class="card soft"><b>🟢 Ara a la pista</b>' + (cur.length ? cur.map(mRow).join("") : '<p class="meta">Cap partit en joc ara mateix.</p>') +
      (next.length ? "<h3>Després</h3>" + next.map(mRow).join("") : "") + '<p><a href="#tv">📺 Mode pantalla</a></p></div>';
  }
  function after() {
    var t = D.t, p = L.resolve(t, D.cal, D.res), h = ['<div class="card soft"><b>🏆 Campions</b>'];
    (t.categories || []).forEach(function (c) {
      var pd = L.podium(c.id, p, D.res);
      if (pd.first) h.push("<p><b>" + esc(c.nom) + "</b>: 🥇 " + esc(name(pd.first)) + (pd.second ? " · 🥈 " + esc(name(pd.second)) : "") + (pd.third ? " · 🥉 " + esc(name(pd.third)) : "") + "</p>");
    });
    h.push("</div>");
    if (VSP.safeUrl(t.album)) h.push('<p><a class="btn ghost" href="' + esc(t.album) + '" target="_blank" rel="noopener">📸 Fotos del torneig</a></p>');
    if (VSP.safeUrl(t.enquesta)) h.push('<p><a class="btn ghost" href="' + esc(t.enquesta) + '" target="_blank" rel="noopener">📝 Com ha anat? Respon l\'enquesta</a></p>');
    h.push('<div class="card"><b>📅 L\'any vinent, més!</b><p><button class="btn primary" id="trn-notify" type="button">🔔 Avisa\'m de la propera edició</button></p></div>');
    return h.join("");
  }
  function normes(body) {
    var t = D.t;
    body.innerHTML = "<h2>📜 Normativa</h2>" + (t.normativaData ? '<p class="meta">Actualitzada el ' + esc(VSP.fmtDate(t.normativaData, true)) + (t.normativaCanvi ? " · " + esc(t.normativaCanvi) : "") + "</p>" : "") +
      '<div class="trn-md">' + (L.md(t.normativa) || '<p class="meta">Encara no hi ha normativa.</p>') + "</div>" +
      (VSP.safeUrl(t.normativaPdf) ? '<p><a class="btn ghost" href="' + esc(t.normativaPdf) + '" target="_blank" rel="noopener">📄 Normativa en PDF</a></p>' : "") +
      '<h3>Classificació dels grups</h3><p class="meta">Partits guanyats; si hi ha empat, diferència de sets, després diferència de punts i després el partit entre ells.</p>';
  }
  function mRow(m) {
    var r = D.res[m.id], mine = VSP.store("trn_team_" + D.ed), p = D.cal.p;
    var a = m.a ? short(m.a) : L.refLabel(m.aDe, p), b = m.b ? short(m.b) : L.refLabel(m.bDe, p);
    var won = L.played(r) ? (r.sa > r.sb ? "a" : "b") : "";
    var isMine = mine && (m.a === mine || m.b === mine || m.arb === mine);
    return '<div class="trn-m' + (isMine ? " mine" : "") + '"><div><div class="h">' + esc(m.hora || "—") + '</div><div class="p">' + (m.pista ? "Pista " + m.pista : "") + "</div></div>" +
      "<div><span" + (won === "a" ? ' class="w"' : "") + ">" + esc(a) + "</span> – <span" + (won === "b" ? ' class="w"' : "") + ">" + esc(b) + "</span>" +
      '<div class="p">' + esc(L.catName(D.t, m.cat)) + " · " + esc(m.fase === "grup" ? "Grup " + m.grup : L.FASES[m.fase] || "") + (m.arb ? " · 🧑‍⚖️ " + esc(short(m.arb)) : "") +
      (VSP.safeUrl(m.emet) ? ' · <a href="' + esc(m.emet) + '" target="_blank" rel="noopener">📺 en directe</a>' : "") + "</div></div>" +
      '<div class="s">' + (L.played(r) ? r.sa + "–" + r.sb : "") + (r && r.punts ? '<div class="p">' + esc(r.punts) + "</div>" : "") + "</div></div>";
  }
  VSP.trnRow = mRow;
  function calendari(body) {
    var t = D.t, p = L.resolve(t, D.cal, D.res), mine = VSP.store("trn_team_" + D.ed) || "";
    if (!p.length) { body.innerHTML = '<h2>🗓️ Calendari</h2><p class="meta">El calendari sortirà uns dies abans del torneig.</p>'; return; }
    var teams = D.ins.filter(function (i) { return i.estat === "acceptada"; }).sort(function (a, b) { return a.equip.localeCompare(b.equip); });
    var h = ['<h2>🗓️ Calendari</h2><div class="form"><label for="trn-me">El meu equip</label><select id="trn-me"><option value="">Tots els partits</option>' +
      teams.map(function (i) { return '<option value="' + esc(i.id) + '"' + (i.id === mine ? " selected" : "") + ">" + esc(i.equip + " · " + L.catName(t, i.cat)) + "</option>"; }).join("") + "</select></div>"];
    var list = mine ? p.filter(function (m) { return m.a === mine || m.b === mine || m.arb === mine; }) : p;
    if (mine) h.push('<p><button class="btn ghost" id="trn-ics" type="button">📅 Afegeix els partits al calendari</button></p>');
    var days = {};
    list.forEach(function (m) { var d = m.data || t.data || ""; (days[d] = days[d] || []).push(m); });
    Object.keys(days).sort().forEach(function (d) {
      h.push("<h3>" + esc(d ? VSP.fmtDate(d, true) : "Dia per confirmar") + '</h3><div class="card">' +
        days[d].sort(function (a, b) { return (a.hora || "") < (b.hora || "") ? -1 : (a.hora || "") > (b.hora || "") ? 1 : (a.pista || 0) - (b.pista || 0); }).map(mRow).join("") + "</div>");
    });
    if (VSP.safeUrl(t.youtube)) h.push('<p class="meta">📺 Els partits amb «en directe» s\'emeten a <a href="' + esc(t.youtube) + '" target="_blank" rel="noopener">YouTube</a>.</p>');
    body.innerHTML = h.join("");
    $("trn-me").addEventListener("change", function () { VSP.store("trn_team_" + D.ed, this.value); calendari(body); });
    var ic = $("trn-ics"); if (ic) ic.addEventListener("click", function () { VSP.download("torneig.ics", "text/calendar", L.ics(t, list.filter(function (m) { return m.a === mine || m.b === mine; }), short)); });
  }
  function standTable(ids, gm) {
    var s = L.standings(ids, gm, D.res);
    return '<table class="trn-tab"><thead><tr><th>#</th><th>Equip</th><th>PJ</th><th>PG</th><th>Sets</th><th>Punts</th></tr></thead><tbody>' + s.map(function (r, i) {
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(short(r.id)) + "</td><td>" + r.pj + "</td><td>" + r.pg + "</td><td>" + r.sf + "–" + r.sc + "</td><td>" + r.pf + "–" + r.pc + "</td></tr>";
    }).join("") + "</tbody></table>";
  }
  VSP.trnStand = standTable;
  function resultats(body) {
    var t = D.t, p = L.resolve(t, D.cal, D.res), h = ["<h2>🏆 Resultats i classificació</h2>"];
    if (!p.length) { body.innerHTML = h[0] + '<p class="meta">Els resultats sortiran aquí en directe el dia del torneig.</p>'; return; }
    var last = p.filter(function (m) { return L.played(D.res[m.id]); }).sort(function (a, b) { return (D.res[b.id].quan || "") < (D.res[a.id].quan || "") ? -1 : 1; }).slice(0, 5);
    if (last.length) h.push('<h3>Últims resultats</h3><div class="card">' + last.map(mRow).join("") + "</div>");
    (t.categories || []).forEach(function (c) {
      var gr = (D.cal.grups || {})[c.id] || {}, gk = Object.keys(gr).sort();
      if (!gk.length && !p.some(function (m) { return m.cat === c.id; })) return;
      h.push("<h2>" + esc(c.nom) + "</h2>");
      var pd = L.podium(c.id, p, D.res);
      if (pd.first) h.push('<div class="card soft">🥇 ' + esc(name(pd.first)) + (pd.second ? " · 🥈 " + esc(name(pd.second)) : "") + (pd.third ? " · 🥉 " + esc(name(pd.third)) : "") + "</div>");
      gk.forEach(function (g) {
        var gm = p.filter(function (m) { return m.cat === c.id && m.fase === "grup" && m.grup === g; });
        h.push("<h3>Grup " + esc(g) + "</h3>" + standTable(gr[g], gm));
      });
      var ko = p.filter(function (m) { return m.cat === c.id && m.fase !== "grup"; });
      ["vuitens", "quarts", "semis", "tercer", "final"].forEach(function (f) {
        var l = ko.filter(function (m) { return m.fase === f; }); if (l.length) h.push("<h3>" + L.FASES[f] + '</h3><div class="card">' + l.map(mRow).join("") + "</div>");
      });
    });
    body.innerHTML = h.join("");
  }
  function anuncis(body) {
    var l = D.ann.filter(function (a) { return !expired(a); }).sort(function (a, b) { return (b.fixat ? 1 : 0) - (a.fixat ? 1 : 0) || (a.creat < b.creat ? 1 : -1); });
    body.innerHTML = "<h2>📣 Anuncis</h2>" + (l.length ? l.map(function (a) {
      return '<div class="card trn-ann' + (a.canvi ? " chg" : "") + (a.fixat ? " pin" : "") + '">' + (a.fixat ? "📌 " : "") + (a.canvi ? "⚠️ " : "") + linkify(a.text) +
        '<p class="meta">' + esc(a.creat ? VSP.fmtDate(a.creat.slice(0, 10)) + " " + a.creat.slice(11, 16) : "") + "</p></div>";
    }).join("") : '<p class="meta">Encara no hi ha anuncis. Aquí sortiran els canvis d\'horari i les novetats del torneig.</p>');
  }

  // ---------- TI1–TI4 inscripció
  function inscripcio(body) {
    var t = D.t, now = Date.now();
    if (!L.insOpen(t, now) && !(D.org || D.admin)) {
      body.innerHTML = "<h2>✋ Inscripció</h2><div class=\"card\">" + (t.tancaMs && now >= t.tancaMs ? "<b>Les inscripcions estan tancades.</b>" :
        "<b>Les inscripcions encara no estan obertes.</b><p class=\"meta\">" + (t.obreData ? "S'obriran el " + esc(VSP.fmtDate(t.obreData, true)) + "." : "Les obrirem quan tinguem la data.") + "</p>") + "</div>";
      return;
    }
    var cats = t.categories || [];
    body.innerHTML = "<h2>✋ Inscriu el teu equip</h2>" + (!L.insOpen(t, now) ? '<p class="trn-warn">🔒 Tancades per al públic: com a organització pots provar el formulari.</p>' : "") +
      '<p class="meta">S\'inscriu l\'equip, no les jugadores: no cal cap nom. Una persona adulta en serà la responsable.' + (t.tancaData ? " Termini: " + esc(VSP.fmtDate(t.tancaData, true)) + "." : "") + "</p>" +
      '<form class="form" id="ti-f" novalidate>' +
      '<label for="ti-cat">Categoria</label><select id="ti-cat" required><option value="">Tria la categoria</option>' + cats.map(function (c) {
        var l = L.left(t, D.ins, c.id); return '<option value="' + esc(c.id) + '">' + esc(c.nom) + (l === 0 ? " · plena (llista d'espera)" : l != null ? " · queden " + l : "") + "</option>"; }).join("") + "</select>" +
      '<div class="two"><div><label for="ti-club">Club o escola</label><input id="ti-club" maxlength="60" required></div>' +
      '<div><label for="ti-equip">Nom de l\'equip</label><input id="ti-equip" maxlength="60" required placeholder="Ex.: Infantil A"></div></div>' +
      '<div class="two"><div><label for="ti-color">Color de la samarreta</label><select id="ti-color">' + L.COLORS.map(function (c) { return "<option>" + c + "</option>"; }).join("") + "</select></div>" +
      '<div><label for="ti-n">Quantes jugadores, més o menys</label><input id="ti-n" type="number" min="1" max="30" value="10"></div></div>' +
      '<fieldset><legend>Persona responsable (adulta)</legend><label for="ti-nom">Nom</label><input id="ti-nom" maxlength="60" autocomplete="name" required>' +
      '<div class="two"><div><label for="ti-tel">Telèfon</label><input id="ti-tel" maxlength="20" inputmode="tel" autocomplete="tel"></div>' +
      '<div><label for="ti-mail">Correu</label><input id="ti-mail" maxlength="80" type="email" autocomplete="email"></div></div>' +
      '<p class="meta">Només ho veurà l\'organització, per parlar amb vosaltres del torneig.</p></fieldset>' +
      '<div class="trn-hp" aria-hidden="true"><label for="ti-web">Web</label><input id="ti-web" tabindex="-1" autocomplete="off"></div>' +
      '<label class="check"><input type="checkbox" id="ti-ok"> He llegit la <a href="#normes">normativa</a> i el club inscrit té l\'assegurança o les llicències de les jugadores.</label>' +
      '<p id="ti-msg" class="err" role="alert"></p><button class="btn primary" type="submit" id="ti-send">Envia la inscripció</button></form>';
    var shown = Date.now();
    $("ti-f").addEventListener("submit", function (e) {
      e.preventDefault();
      var g = function (id) { return $(id).value.trim(); }, msg = $("ti-msg");
      var d = { cat: g("ti-cat"), club: g("ti-club"), equip: g("ti-equip"), color: g("ti-color"), jugadores: Math.max(0, Math.min(30, parseInt(g("ti-n"), 10) || 0)) };
      var c = { nom: g("ti-nom"), tel: g("ti-tel").replace(/[^0-9+ ]/g, ""), email: g("ti-mail").toLowerCase() };
      var err = !d.cat ? "Tria la categoria." : d.club.length < 2 ? "Escriu el club." : !d.equip ? "Escriu el nom de l'equip." : c.nom.length < 2 ? "Escriu el nom de la persona responsable." :
        (!c.tel && !c.email) ? "Cal un telèfon o un correu." : (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) ? "El correu no sembla bo." : !$("ti-ok").checked ? "Cal acceptar la normativa." : "";
      if (err) { msg.textContent = err; return; }
      if ($("ti-web").value || Date.now() - shown < 3000) { msg.textContent = ""; return; }
      $("ti-send").disabled = true; msg.textContent = "";
      VSP.token().then(function () {
        var uid = VSP.trnUid || VSP.uid(), id = L.newId();
        var estat = L.newState(t, D.ins, d.cat);
        var doc = Object.assign(d, { estat: estat, motiu: "", pagat: false, checkin: false, propi: 0, owner: uid, creat: VSP.ts(new Date().toISOString()), ordre: Date.now() });
        return VSP.fs.commit([{ create: VSP.trnPath("inscripcions/" + id), data: doc }, { create: VSP.trnPath("contactes/" + id), data: Object.assign(c, { owner: uid }) }])
          .then(function () { doc.id = id; D.ins.push(doc); var mine = VSP.storeJson("trn_mine_" + D.ed, undefined, []) || []; mine.push(id); VSP.storeJson("trn_mine_" + D.ed, mine); location.hash = "#ins-" + id; });
      }).catch(function (e2) { $("ti-send").disabled = false; msg.textContent = "No s'ha pogut enviar: " + VSP.errText(e2); });
    });
  }
  // TI3 l'estat de la meva inscripció (l'enllaç privat #ins-<id>)
  function myIns(body, id) {
    var t = D.t;
    VSP.fs.get(VSP.trnPath("inscripcions/" + id)).then(function (i) {
      if (!i) { body.innerHTML = '<div class="card"><b>No trobem aquesta inscripció.</b></div>'; return; }
      var uid = VSP.trnUid || VSP.uid(), own = i.owner === uid, may = own && L.mayChange(t, Date.now()) && ["baixa", "rebutjada"].indexOf(i.estat) < 0;
      var link = location.origin + location.pathname + "#ins-" + id;
      var wait = i.estat === "espera" ? D.ins.filter(function (x) { return x.cat === i.cat && x.estat === "espera" && x.ordre < i.ordre; }).length + 1 : 0;
      body.innerHTML = "<h2>📋 La inscripció</h2><div class=\"card trn-ins\"><div class=\"top\"><b>" + esc(i.equip) + " · " + esc(i.club) + '</b><span class="trn-st ' + esc(i.estat) + '">' + esc(L.STATES[i.estat] || i.estat) + "</span></div>" +
        '<p class="meta">' + esc(L.catName(t, i.cat)) + " · samarreta " + esc(i.color) + " · " + i.jugadores + " jugadores</p>" +
        (wait ? "<p>Sou els <b>" + wait + "</b>ns de la llista d'espera. Si s'allibera una plaça, us avisarem.</p>" : "") +
        (i.estat === "pendent" ? "<p>L'organització la revisarà aviat." + (t.pagament ? " " + linkify(t.pagament) : "") + "</p>" : "") +
        (i.estat === "acceptada" ? "<p>" + (i.pagat ? "✅ Pagament rebut. Ja ho teniu tot!" : "Falta el pagament." + (t.pagament ? " " + linkify(t.pagament) : "")) + "</p>" : "") +
        (i.motiu ? "<p><b>Motiu:</b> " + esc(i.motiu) + "</p>" : "") + "</div>" +
        '<div class="card"><b>🔗 Enllaç d\'aquesta inscripció</b><p class="meta">Guarda\'l per consultar-ne l\'estat des de qualsevol mòbil.</p><p class="trn-row"><input class="grow" id="mi-link" readonly value="' + esc(link) + '"><button class="btn ghost" id="mi-copy" type="button">Copia</button></p></div>' +
        (may ? '<div class="card form"><b>✏️ Canviar dades</b><label for="mi-equip">Nom de l\'equip</label><input id="mi-equip" maxlength="60" value="' + esc(i.equip) + '">' +
          '<div class="two"><div><label for="mi-color">Color</label><select id="mi-color">' + L.COLORS.map(function (c) { return "<option" + (c === i.color ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></div>" +
          '<div><label for="mi-n">Jugadores</label><input id="mi-n" type="number" min="1" max="30" value="' + i.jugadores + '"></div></div>' +
          '<div class="trn-row"><button class="btn primary" id="mi-save" type="button">Desa</button><button class="btn ghost" id="mi-drop" type="button">🚪 Ens donem de baixa</button></div><p id="mi-msg" class="meta"></p></div>' : "");
      $("mi-copy").addEventListener("click", function () { $("mi-link").select(); try { navigator.clipboard.writeText(link); VSP.toast("Copiat"); } catch (e) {} });
      if (!may) return;
      var path = VSP.trnPath("inscripcions/" + id);
      $("mi-save").addEventListener("click", function () {
        var ch = { equip: $("mi-equip").value.trim().slice(0, 60) || i.equip, color: $("mi-color").value, jugadores: Math.max(0, Math.min(30, parseInt($("mi-n").value, 10) || 0)), editat: VSP.ts(new Date().toISOString()) };
        VSP.fs.update(path, ch).then(function () { VSP.toast("Desat"); return VSP.trnReload(); }).then(function () { myIns(body, id); }, function (e) { $("mi-msg").textContent = VSP.errText(e); });
      });
      var armed = false;
      $("mi-drop").addEventListener("click", function () {
        if (!armed) { armed = true; this.textContent = "Segur? Toca un altre cop per donar-vos de baixa"; return; }
        VSP.fs.update(path, { estat: "baixa", editat: VSP.ts(new Date().toISOString()) }).then(function () { return VSP.trnReload(); }).then(function () { myIns(body, id); }, function (e) { $("mi-msg").textContent = VSP.errText(e); });
      });
    }).catch(function (e) { body.innerHTML = '<p class="err">' + esc(VSP.errText(e)) + "</p>"; });
  }

  // ---------- TW8 pantalla del pavelló: va passant sola
  var tvTimer = null, tvN = 0;
  function tv() {
    var box = $("trn-tv"), t = D.t, p = L.resolve(t, D.cal, D.res), today = VSP.today();
    var hm = VSP.pad(new Date().getHours()) + ":" + VSP.pad(new Date().getMinutes());
    var todays = p.filter(function (m) { return (m.data || t.data) === today; });
    var open = todays.filter(function (m) { return !L.played(D.res[m.id]); }).sort(function (a, b) { return a.hora < b.hora ? -1 : 1; });
    var line = function (m) { var r = D.res[m.id]; return '<div class="tv-m"><span>' + esc(m.hora || "") + " · P" + esc(m.pista || "") + "</span><span>" + esc(m.a ? short(m.a) : L.refLabel(m.aDe, p)) + " – " + esc(m.b ? short(m.b) : L.refLabel(m.bDe, p)) + "</span><b>" + (L.played(r) ? r.sa + "–" + r.sb : "") + "</b></div>"; };
    var panels = [];
    panels.push("<h2>🟢 Ara i després</h2><div class=\"tv-grid\"><div>" + (open.filter(function (m) { return m.hora <= hm; }).map(line).join("") || "<p>Cap partit en joc ara.</p>") +
      "</div><div>" + open.filter(function (m) { return m.hora > hm; }).slice(0, 8).map(line).join("") + "</div></div>");
    var done = todays.filter(function (m) { return L.played(D.res[m.id]); }).sort(function (a, b) { return (D.res[b.id].quan || "") < (D.res[a.id].quan || "") ? -1 : 1; }).slice(0, 10);
    if (done.length) panels.push("<h2>🏐 Últims resultats</h2>" + done.map(line).join(""));
    (t.categories || []).forEach(function (c) {
      var gr = (D.cal.grups || {})[c.id] || {}, gk = Object.keys(gr).sort(); if (!gk.length) return;
      panels.push("<h2>📊 " + esc(c.nom) + '</h2><div class="tv-grid">' + gk.map(function (g) {
        var s = L.standings(gr[g], p.filter(function (m) { return m.cat === c.id && m.fase === "grup" && m.grup === g; }), D.res);
        return "<div><b>Grup " + esc(g) + "</b><table>" + s.map(function (r, i) { return "<tr><td>" + (i + 1) + "</td><td>" + esc(short(r.id)) + "</td><td>" + r.pg + "</td><td>" + r.sf + "–" + r.sc + "</td></tr>"; }).join("") + "</table></div>";
      }).join("") + "</div>");
    });
    var ann = D.ann.filter(function (a) { return a.canvi && !expired(a); })[0];
    box.innerHTML = "<h1>🏆 " + esc(t.nom || "Torneig") + "</h1>" + (ann ? '<p style="color:#ffcc00;font-size:3vh">⚠️ ' + esc(ann.text) + "</p>" : "") + panels[tvN % panels.length] +
      '<div class="tv-foot"><span>' + esc(hm) + "</span><span>clubvoleisantpedor.github.io/torneig</span></div>";
    clearTimeout(tvTimer);
    tvTimer = setTimeout(function () { tvN++; if (location.hash === "#tv") tv(); }, 12000);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
