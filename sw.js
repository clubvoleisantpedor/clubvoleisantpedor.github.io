// Service worker of the club web: works offline with the last version seen.
// vsp-v107: the pages and scripts of SHELL open at once from the copy of this version (they are all downloaded together
// when CACHE changes, so files of two versions never mix) and the network is not asked again. A new version is
// downloaded in the background and js/main.js shows it. SO: ANY CHANGE IN A FILE OF SHELL NEEDS A NEW CACHE NAME
// (.github/scripts/revisa.mjs checks it before each push).
// Everything else of this site (club data, photos, editors/): network first, cache as fallback. Data from Firebase /
// the live relay (other origins) is never cached here.
// Keep in sync by hand with VSP.WEB_VERSION in js/core.js (shown in ⚙️ Preferències › Quant a).
const CACHE = "vsp-v117";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/apple-touch-icon.png", "/live/logo.jpg",
  "/css/app.css", "/js/i18n.js", "/js/llengua.js", "/js/intro.js", "/js/core.js", "/js/livesign.js", "/js/reserva.js", "/js/escuts.js", "/js/home.js", "/js/agenda.js", "/js/teams.js", "/js/member.js", "/js/club.js", "/js/perduts.js", "/js/comentaris.js", "/js/tornejos.js", "/js/marcador.js", "/js/mudanca.js", "/js/push.js", "/js/stats.js", "/js/poster.js", "/js/prefs.js", "/js/dades.js", "/js/welcome.js", "/js/phhash.js", "/js/galquota.js", "/js/fotografs.js", "/js/innocents.js", "/js/actes.js", "/js/pistes.js", "/js/participa.js", "/js/main.js",
  "/provar/", "/provar/index.html", "/js/provar.js",
  "/entrena/", "/entrena/index.html", "/entrena/entrena.css", "/entrena/entrena.js", "/entrena/rutines.js", "/entrena/figura.js",
  "/enquestes/", "/enquestes/index.html", "/js/enquestes.js", "/inscripcio/", "/inscripcio/index.html", "/js/inscripcio.js",
  "/documents/", "/documents/index.html", "/js/documents.js",
  "/jocs/", "/jocs/index.html", "/jocs/css/jocs.css", "/jocs/js/i18n.js", "/jocs/js/i18n_sg.js", "/jocs/js/progress.js", "/jocs/js/art.js", "/jocs/js/together.js", "/jocs/js/secret.js", "/jocs/js/pili.js", "/jocs/js/sfx.js", "/jocs/js/frame.js", "/jocs/js/gamekit.js", "/jocs/js/hub.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== "vsp-notif-once").map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  // 🎬 intro videos: Safari asks for byte ranges (206), which the cache cannot keep: the browser handles them
  // 🎶 the club chant (/media/) too
  if (new URL(req.url).pathname.indexOf("/intro/") === 0 || new URL(req.url).pathname.indexOf("/media/") === 0) return;
  const path = new URL(req.url).pathname;
  // this version's own files: from its copy. The texts (js/i18n/xx.js) join it the first time each language is used
  if (SHELL.indexOf(path) >= 0 || path.indexOf("/js/i18n/") === 0) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(path).then((hit) => hit ||
      fetch(path, { cache: "no-cache" }).then((res) => { if (res.ok) c.put(path, res.clone()); return res; })))
      .catch(() => caches.match(path).then((r) => r || (req.mode === "navigate" ? caches.match("/") : Response.error()))));
    return;
  }
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === "navigate" ? caches.match("/") : Response.error())))
  );
});

// 🔔 Web push (iPhone / browsers): the club's sending service posts {title, body, url, tag}
// 🔁 app 01.74.01: the same notification (same title and text) only once a day. A browser must show something for every
// push, so a repeat replaces the first one silently (same tag, no sound) instead of a second alert.
function onceKey(title, body) { let h = 0; const s = title + "\u0001" + body; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); }
async function seenToday(key) {
  const day = new Date().toISOString().slice(0, 10);
  const c = await caches.open("vsp-notif-once");
  const r = await c.match("/__notif_once");
  let seen = []; try { seen = r ? await r.json() : []; } catch (err) { seen = []; }
  seen = seen.filter((x) => x.startsWith(day + "|"));
  const was = seen.indexOf(day + "|" + key) >= 0;
  if (!was) { seen.push(day + "|" + key); await c.put("/__notif_once", new Response(JSON.stringify(seen.slice(-200)))); }
  return was;
}
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: "Vòlei Santpedor", body: e.data ? e.data.text() : "" }; }
  const title = d.title || "Vòlei Santpedor", body = d.body || "", key = onceKey(title, body);
  e.waitUntil(seenToday(key).catch(() => false).then((was) => self.registration.showNotification(title, {
    body: body, tag: d.tag || "once-" + key, renotify: false, silent: was,
    icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: d.url || "/" },
  })));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.location.origin) && "focus" in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

