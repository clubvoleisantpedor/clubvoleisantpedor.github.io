// node editors/torpaste.test.js
var T = require("./torpaste.js"), assert = require("assert");
var G = [{ id: "v", nom: "Vòlei Vintage" }, { id: "x", nom: "Vòlei Santpedor XXV" }, { id: "e", nom: "Edició Limitada" }];

// lines as typed or copied from the Santes Fruites schedule (Masters, court 3) + noise
var text = [
  "9:00 M1 Masters M1-M2 Re_Clàssics - Volei Santpedor XXV",
  "9:20\tM2\tMasters\tM3-M4\tVòlei Vintage\t-\tEdició Limitada",
  "9:40 S7 Senior D 2-4 Vic Digs - Miau",
  "10:20 M4 Masters M2-M3 Volei Santpedor XXV - Vòlei Vintage",
  "11:00 · M5 · Edició Limitada vs Los Zuloetas",
  "| 11:20 | M6 | Vòlei Vintage | Re_Clàssics |",
  "12:00 M7 Volei Santpedor XXV - Los Zuloetas",
  "12:20 M8 Re_Clàssics - Edició Limitada",
  "13:00 Pista 3 M9 Vòlei Vintage – Los Zuloetas",
  "13:20 M10 Volei Santpedor XXV - Edició Limitada",
  "15:40 M11 Masters M 3r - 4t",
  "Edició Limitada",
].join("\n");
var r = T.parse(text, G, { pista: "Pista 3" });
var s = r.matches.map(function (m) { return [m.hora, m.fase, m.grup, m.rival, m.pista].join(" | "); });
console.log(s.join("\n"));
assert.deepStrictEqual(s, [
  "09:00 | M1 | x | Re_Clàssics | Pista 3",
  "09:20 | M2 | v | Edició Limitada | Pista 3",
  "10:20 | M4 | x | Vòlei Vintage | Pista 3",
  "11:00 | M5 | e | Los Zuloetas | Pista 3",
  "11:20 | M6 | v | Re_Clàssics | Pista 3",
  "12:00 | M7 | x | Los Zuloetas | Pista 3",
  "12:20 | M8 | e | Re_Clàssics | Pista 3",
  "13:00 | M9 | v | Los Zuloetas | Pista 3",
  "13:20 | M10 | x | Edició Limitada | Pista 3",
]);
assert.deepStrictEqual(r.skipped, ["Edició Limitada"]);

// the 2 matches already entered by hand only get court and phase; the rest are added once
var partits = [{ id: "a", grup: "x", rival: "Re_Clàssics", hora: "09:00" }, { id: "b", grup: "v", rival: "Edició Limitada", hora: "09:20" }];
var n = 0, res = T.merge(partits, r.matches, G, function () { return "m" + (++n); });
assert.deepStrictEqual(res, { added: 7, updated: 2 });
assert.strictEqual(partits.length, 9);
assert.strictEqual(partits[0].pista, "Pista 3"); assert.strictEqual(partits[0].fase, "M1");
// pasting again adds nothing; the same match the other way round (Edició Limitada - Vòlei Vintage) is not repeated
assert.deepStrictEqual(T.merge(partits, r.matches, G, function () { return "z"; }), { added: 0, updated: 0 });
assert.deepStrictEqual(T.merge(partits, T.parse("9:20 Edició Limitada - Vòlei Vintage", G).matches, G, function () { return "z"; }), { added: 0, updated: 0 });
assert.strictEqual(T.clean("jornada 3 9:40 S5 Senior C 1-3 Bous Ananelsons"), "Bous Ananelsons");
console.log("OK");
