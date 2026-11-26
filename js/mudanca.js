/* 🏠 The move from dpericas.github.io (6.9 of the migration, 2026-11): the old address is now a bridge
 * that sends each visitor here with what their browser had saved there (★ teams, «Qui ets?», the
 * anonymous account of the memberships, the games, preferences…) in the address fragment
 * "#mudanca=<base64url JSON>" — a fragment never reaches any server. Here it is written into this
 * address's storage (never over what is already here) and removed from the address bar at once.
 * Loaded first on every page, before anything reads the storage.
 */
(function () {
  "use strict";
  var h = location.hash || "", i = h.indexOf("mudanca=");
  if (i < 0) return;
  var data = null;
  try {
    var b = h.slice(i + 8).split("&")[0].replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    data = JSON.parse(decodeURIComponent(escape(atob(b))));
  } catch (e) { data = null; }
  var back = (data && typeof data.h === "string") ? data.h : "";
  try {
    if (data && data.k && typeof data.k === "object") {
      Object.keys(data.k).forEach(function (k) {
        // not carried: the data cache, an editor's session (they sign in again) and «the iPhone tip is closed» (here it must be added again)
        if (typeof data.k[k] !== "string" || k === "cache_data" || k.indexOf("vspe_") === 0 || k === "ios-install-closed") return;
        if (localStorage.getItem(k) === null) localStorage.setItem(k, data.k[k]);
      });
      localStorage.setItem("mudanca_done", new Date().toISOString());
    }
  } catch (e) {}
  // the original page and fragment, without the data
  try { history.replaceState(null, "", location.pathname + location.search + (back ? "#" + back.replace(/^#/, "") : "")); } catch (e) { location.hash = back; }
})();
