/* 🚫 vsp-v100 (app 01.73.02) Reserve limit of the gallery: from config/galeria.limit % (85) of Firestore's free 1 GiB no
 * more photos go up. The board's measurement leaves {fotos, avg, limit, ple} in config/galeria; before an upload we count
 * the photos now and refuse what would pass the limit (the rules also refuse new photos while ple = true).
 * Same as the app's GalleryQuota.kt. */
(function (g) {
  "use strict";
  var FREE = 1024 * 1024 * 1024, LIMIT = 85;
  /** How many more photos of [avg] bytes fit under [limit] % with [photos] there. Pure. */
  function room(photos, avg, limit) {
    if (!(avg > 0)) return Infinity;
    return Math.max(0, Math.floor((Math.floor(FREE * limit / 100) - photos * avg) / avg));
  }
  /** {room, limit} from config/galeria and the photos counted now (or null = unknown, nothing held back). Pure. */
  function fromConfig(cfg, photosNow) {
    if (!cfg || !(Number(cfg.avg) > 0)) return null;
    var limit = Number(cfg.limit); if (!(limit >= 10 && limit <= 100)) limit = LIMIT;
    return { room: room(photosNow == null ? Number(cfg.fotos) || 0 : photosNow, Number(cfg.avg), limit), limit: limit };
  }
  /** Error text (Catalan / i18n key arguments) or "" for [n] new photos. Pure. */
  function verdict(q, n) {
    if (!q || n <= 0) return null;
    if (q.room <= 0) return { key: "gq.full", args: [q.limit] };
    if (n > q.room) return { key: "gq.only", args: [q.room, q.limit, n] };
    return null;
  }
  g.VSPQuota = { room: room, fromConfig: fromConfig, verdict: verdict, LIMIT: LIMIT };
})(typeof window !== "undefined" ? window : globalThis);
