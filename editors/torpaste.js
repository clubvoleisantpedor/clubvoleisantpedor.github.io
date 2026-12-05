/* 📋 «Enganxa els partits» (Zona d'editors › Tornejos): reads a pasted schedule (from a spreadsheet, a PDF,
 * WhatsApp or typed by hand), one match per line, and finds the matches of the club's mini teams.
 * A line is taken when it has the name of one of our teams; the rival is the team on the other side of the
 * «-», «–» or «vs» (or the next cell of a table); two of our teams on the same line = one match between them.
 * Pure (no DOM): tested with node (editors/torpaste.test.js). */
(function (root) {
  "use strict";
  function key(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  var TIME = /(^|[^\d])([01]?\d|2[0-3])[:.h]([0-5]\d)(?!\d)/;
  // tokens that are not part of a team name: match codes (M4, S12, M1-M2, QF1), categories, courts, rounds
  var CODE = /^(?:[a-z]{1,3}\d{1,3}(?:-[a-z]{0,3}\d{1,3})?|\d{1,3}-\d{1,3}|\d{1,2}[:.h]\d{2})$/i;
  var WORDS = ["jornada", "masters", "màsters", "senior", "sènior", "grup", "grupo", "group", "pista", "court", "partit", "fase", "hora", "s.or", "s.plata"];

  /** The words of [s] without codes, categories and the like ("9:00 M1 Masters M1-M2 Re_Clàssics" → "Re_Clàssics"). */
  function clean(s) {
    var w = String(s || "").split(/\s+/).filter(function (x) { return x; });
    var out = [], skipNext = false;
    for (var i = 0; i < w.length; i++) {
      var t = w[i], k = t.toLowerCase().replace(/[:,;·]+$/, "");
      if (skipNext) { skipNext = false; if (/^[a-z0-9]{1,2}$/i.test(k)) continue; }
      if (WORDS.indexOf(k) >= 0) { skipNext = k === "jornada" || k === "pista" || k === "senior" || k === "sènior" || k === "grup" || k === "grupo" || k === "court"; continue; }
      if (CODE.test(k)) continue;
      if (/^[·|•\-–—]+$/.test(k)) continue;
      out.push(t);
    }
    return out.join(" ").replace(/^[\s\-–—·|:]+|[\s\-–—·|:]+$/g, "");
  }

  /** Which of [groups] ({id, nom}) is named in [text] (longest name first). */
  function findGroups(text, groups) {
    var k = " " + key(text) + " ", found = [];
    groups.slice().sort(function (a, b) { return key(b.nom).length - key(a.nom).length; }).forEach(function (g) {
      var n = key(g.nom); if (!n) return;
      var i = k.indexOf(" " + n + " ");
      if (i >= 0 && !found.some(function (f) { return f.at <= i && i < f.at + f.len; })) found.push({ g: g, at: i, len: n.length + 2 });
    });
    return found.sort(function (a, b) { return a.at - b.at; }).map(function (f) { return f.g; });
  }

  function hasGroup(side, g) { return (" " + key(side) + " ").indexOf(" " + key(g.nom) + " ") >= 0; }

  /**
   * [text]: the pasted schedule. [groups]: the tournament's mini teams ({id, nom}). [opts.pista]: court for the
   * lines that don't say one. Returns {matches: [{grup, rival, hora, pista, fase}], skipped: [lines with a team of
   * ours but no rival]}.
   */
  function parse(text, groups, opts) {
    opts = opts || {};
    var out = [], skipped = [];
    String(text || "").split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/ /g, " ").trim();
      if (!line) return;
      var ours = findGroups(line, groups);
      if (!ours.length) return;
      var tm = TIME.exec(line), hora = tm ? ("0" + tm[2]).slice(-2) + ":" + tm[3] : "";
      var pm = /\bpista\s*([0-9a-z]{1,2})\b/i.exec(line), pista = pm ? "Pista " + pm[1].toUpperCase() : (opts.pista || "");
      var fm = /(?:^|\s)([A-Z]{1,2}\d{1,2})(?=\s|$)/.exec(line.replace(TIME, " ")), fase = fm ? fm[1] : "";
      var g = ours[0], rival = "";
      if (ours.length >= 2) rival = ours[1].nom;
      else {
        // table cells (tabs, «|» or 2+ spaces) or a «-» / «vs» between the two teams
        var cells = line.split(/\t|\s*\|\s*|\s{2,}/).map(function (c) { return c.trim(); }).filter(function (c) { return c && !/^[\-–—]$/.test(c); });
        var ci = -1;
        cells.forEach(function (c, i) { if (ci < 0 && hasGroup(c, g)) ci = i; });
        var cell = ci >= 0 ? cells[ci] : line;
        var sides = cell.split(/\s+(?:-|–|—|vs\.?|contra)\s+/i);
        if (sides.length >= 2) {
          var mine = hasGroup(sides[0], g) ? 0 : 1;
          rival = clean(sides[1 - mine]);
        } else if (cells.length > 1 && ci >= 0) {
          // the other team in the next cell (or the one before, if ours is the last)
          var j = ci + 1 < cells.length ? ci + 1 : ci - 1;
          rival = clean(cells[j]);
          if (findGroups(rival, groups).length) rival = "";
        }
      }
      if (!rival || key(rival) === key(g.nom)) { skipped.push(line); return; }
      out.push({ grup: g.id, rival: rival.slice(0, 60), hora: hora, pista: pista.slice(0, 30), fase: fase.slice(0, 40) });
    });
    return { matches: out, skipped: skipped };
  }

  /**
   * Adds [found] to [partits] (the tournament's matches, changed in place): the same match already there (same
   * teams, either way round for two of ours, and same time or no time) only gets its empty court / phase / time
   * filled. [newId] makes ids. Returns {added, updated}.
   */
  function merge(partits, found, groups, newId) {
    var byId = {}; groups.forEach(function (g) { byId[g.id] = g; });
    var added = 0, updated = 0;
    found.forEach(function (f) {
      var other = groups.filter(function (g) { return key(g.nom) === key(f.rival); })[0];
      var same = partits.filter(function (m) {
        var sameTeams = (m.grup === f.grup && key(m.rival) === key(f.rival)) ||
          (other && m.grup === other.id && byId[f.grup] && key(m.rival) === key(byId[f.grup].nom));
        return sameTeams && (!m.hora || !f.hora || m.hora === f.hora);
      })[0];
      if (same) {
        var ch = false;
        ["hora", "pista", "fase"].forEach(function (k) { if (!String(same[k] || "").trim() && f[k]) { same[k] = f[k]; ch = true; } });
        if (ch) updated++;
        return;
      }
      partits.push({ id: newId(), grup: f.grup, rival: f.rival, hora: f.hora, pista: f.pista, fase: f.fase });
      added++;
    });
    return { added: added, updated: updated };
  }

  var api = { parse: parse, merge: merge, clean: clean, key: key };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TorPaste = api;
})(this);
