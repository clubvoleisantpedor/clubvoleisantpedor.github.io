/* 🔁 vsp-v99 (app 01.73.01) «Aquesta foto ja hi és»: the same 64-bit difference hash as the app (editor/PhotoHash.kt).
 * The picture is made 9×8 grey by averaging blocks (integer bounds, so a big or small copy give the same cells); each
 * bit = is this cell brighter than the one on its right. Stored in the album as hashes {photo id: 16 hex}. */
(function (g) {
  "use strict";
  var W = 9, H = 8, SAME = 1;   // vsp-v100: was 6 (two shots of a burst differ by 2–4 bits)
  /** RGBA pixels (Uint8ClampedArray) of a w×h picture → 72 grey cells. Pure. */
  function cells(px, w, h) {
    var out = [];
    for (var i = 0; i < W * H; i++) {
      var cx = i % W, cy = (i - cx) / W;
      var x0 = Math.floor(cx * w / W), x1 = Math.max(x0 + 1, Math.floor((cx + 1) * w / W));
      var y0 = Math.floor(cy * h / H), y1 = Math.max(y0 + 1, Math.floor((cy + 1) * h / H));
      var sum = 0, n = 0;
      for (var y = y0; y < Math.min(y1, h); y++) for (var x = x0; x < Math.min(x1, w); x++) {
        var k = (y * w + x) * 4;
        sum += Math.floor((px[k] * 299 + px[k + 1] * 587 + px[k + 2] * 114) / 1000); n++;
      }
      out.push(n ? Math.floor(sum / n) : 0);
    }
    return out;
  }
  /** 72 cells → 16 hex (most significant bit first, like the app). Pure. */
  function dhash(c) {
    var hex = "", nib = 0, bits = 0;
    for (var y = 0; y < H; y++) for (var x = 0; x < W - 1; x++) {
      nib = (nib << 1) | (c[y * W + x] > c[y * W + x + 1] ? 1 : 0); bits++;
      if (bits === 4) { hex += nib.toString(16); nib = 0; bits = 0; }
    }
    return hex;
  }
  function distance(a, b) {
    if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
    var d = 0;
    for (var i = 0; i < 16; i++) { var v = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (v) { d += v & 1; v >>= 1; } }
    return d;
  }
  function same(a, b) { return distance(a, b) <= SAME; }
  /** news: hashes (or null) of the new photos; known: [[hash, album title]]. → {index: title, or "" = twice here}. Pure. */
  function repeated(news, known) {
    var out = {};
    news.forEach(function (h, i) {
      if (!h) return;
      for (var k = 0; k < known.length; k++) if (same(known[k][0], h)) { out[i] = known[k][1] || ""; return; }
      for (var j = 0; j < i; j++) if (news[j] && same(news[j], h)) { out[i] = ""; return; }
    });
    return out;
  }
  /** [[hash, title]] of every album's hashes. Pure. */
  function known(albums) {
    var out = [];
    (albums || []).forEach(function (a) { var hs = a.hashes || {}; Object.keys(hs).forEach(function (k) { if (/^[0-9a-f]{16}$/.test(hs[k])) out.push([hs[k], a.titol || ""]); }); });
    return out;
  }
  /** The hash of an image / bitmap drawn at w×h on white (as the thumbnail). */
  function ofSource(src, w, h) {
    try {
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(src, 0, 0, w, h);
      return dhash(cells(x.getImageData(0, 0, w, h).data, w, h));
    } catch (e) { return null; }
  }
  /** Only the hashes of the photos still in the album. Pure. */
  function keep(hs, ids) { var o = {}; (ids || []).forEach(function (id) { if (hs && /^[0-9a-f]{16}$/.test(hs[id] || "")) o[id] = hs[id]; }); return o; }
  g.VSPHash = { cells: cells, dhash: dhash, distance: distance, same: same, repeated: repeated, known: known, ofSource: ofSource, keep: keep, W: W, H: H };
})(typeof window !== "undefined" ? window : globalThis);
