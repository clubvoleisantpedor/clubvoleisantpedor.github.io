/* Club tab extras: photo gallery, friendlies, halls guide (families' tips), club values, kit
 * orders and "propose a photo". Same Firestore documents and limits as the app. */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc;

  // ---------- gallery (albums/{id} made in the app with photos fotos/{id}; web galeria.json albums)
  VSP.allAlbums = function () { return albums(); };   // 🏆 vsp-v116 WG2: the tournament page looks for its album
  function albums() {
    var out = (VSP.data.albums || []).filter(function (a) { return Array.isArray(a.fotos) && a.fotos.length; }).map(function (a) {
      var caps = {};   // 💬 vsp-v97 (app 01.72.04) captions
      Object.keys(a.peus || {}).forEach(function (k) { var v = String(a.peus[k] || "").trim(); if (v) caps["fs:" + k] = v.slice(0, 140); });
      return { id: "fs-" + a.id, title: a.titol || "", date: a.data || "", teams: a.equips || [], cover: "fs:" + (a.portada || a.fotos[0]),
        photos: a.fotos.map(function (f) { return "fs:" + f; }), folder: splitFolder(a.carpeta), captions: caps, match: String(a.partit || "").trim() };
    });
    (VSP.data.albumsWeb || []).forEach(function (a) {
      var photos = (a.fotos || []).map(function (f) { return /^https:\/\//.test(f) ? f : "club/" + String(f).replace(/^\/+/, ""); })
        .filter(function (f) { return !/\.\.|^club\/[a-z]+:/i.test(f); });
      var link = VSP.safeUrl(a.enllac);
      if (!a.titol || (!photos.length && !link)) return;
      out.push({ id: "w-" + (a.id || a.data + a.titol), title: a.titol, date: a.data || "", teams: a.equips || [], cover: photos[0] || null, photos: photos, link: link,
        folder: splitFolder(a.carpeta) });
    });
    return out.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  }
  // 🗂️ vsp-v68 (app 01.61.02): collections per team («Club» = albums of the whole club) and folders within
  // folders from each album's «carpeta» ("Lliga 2025-26/Jornada 3"), like the app's GalleryTree
  function splitFolder(p) {
    return String(p || "").split("/").map(function (x) { return x.trim().slice(0, 40); }).filter(Boolean).slice(0, 5);
  }
  function teamsOfAlbum(a) { return a.teams && a.teams.length ? a.teams : [0]; }

  // ---- vsp-v97 (app 01.72.04): 🗓️ G6 seasons · 🆕 G5 not opened yet · ❤️ G4 the most liked · 📦 G1 zip
  /** "2025-26" (a season starts on 1 August). Pure: tested. */
  VSP.galSeason = function (iso) {
    var m = /^(\d{4})-(\d{2})/.exec(iso || ""); if (!m) return null;
    var y = Number(m[1]) - (Number(m[2]) >= 8 ? 0 : 1);
    return y + "-" + ("0" + ((y + 1) % 100)).slice(-2);
  };
  var season = null;   // null = every season
  function inSeason(a) { return !season || VSP.galSeason(a.date) === season; }
  function seenSet() {
    var s = VSP.storeJson("gal_seen", undefined, null);
    if (!Array.isArray(s)) { s = albums().map(function (a) { return a.id; }); VSP.storeJson("gal_seen", s); }
    return s;
  }
  /** New: not opened and from the last 30 days. Pure: tested. */
  VSP.galIsNew = function (id, date, seen, today) {
    if (seen.indexOf(id) >= 0 || !/^\d{4}-\d{2}-\d{2}/.test(date || "")) return false;
    return (Date.parse(today) - Date.parse(String(date).slice(0, 10))) / 864e5 <= 30;
  };
  function isNew(a) { return VSP.galIsNew(a.id, a.date, seenSet(), VSP.today()); }
  function markSeen(id) { var s = seenSet(); if (s.indexOf(id) < 0) { s.push(id); VSP.storeJson("gal_seen", s.slice(-800)); } }
  // ❤️ the likes of every phone (agrada/{uid}: {fotos: [keys]}), keys as the app's Likes.key: SHA-1 of "fs://fotos/<id>", 20 hex
  var likes = null, likesAt = 0;
  function sha1key(s) {
    return crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("").slice(0, 20);
    });
  }
  function likeCounts() {
    // 📉 vsp-v107: kept between visits and read again every 6 hours
    if (!likes) { var kept = VSP.storeJson("likes_n"); if (kept && kept.c && kept.at <= Date.now()) { likes = kept.c; likesAt = kept.at; } }
    if (likes && Date.now() - likesAt < 6 * 3600000) return Promise.resolve(likes);
    return VSP.fs.list("agrada").then(function (docs) {
      var c = {};
      docs.forEach(function (d) { (d.fotos || []).filter(function (k, i, l) { return l.indexOf(k) === i; }).forEach(function (k) { c[k] = (c[k] || 0) + 1; }); });
      likes = c; likesAt = Date.now(); VSP.storeJson("likes_n", { at: likesAt, c: c }); return c;
    });
  }
  /** The most liked photos of [list] (only with likes), best first: [{photo, n}]. */
  function topLiked(list, n) {
    var photos = []; list.forEach(function (a) { a.photos.forEach(function (p) { if (p.indexOf("fs:") === 0 && photos.indexOf(p) < 0) photos.push(p); }); });
    if (!photos.length || !window.crypto || !crypto.subtle) return Promise.resolve([]);
    return likeCounts().then(function (c) {
      return Promise.all(photos.map(function (p) { return sha1key("fs://fotos/" + p.slice(3)).then(function (k) { return { photo: p, n: c[k] || 0 }; }); }));
    }).then(function (l) { return l.filter(function (x) { return x.n > 0; }).sort(function (x, y) { return y.n - x.n; }).slice(0, n); });
  }
  /** A zip without compression (the photos are JPEG already): [{name, data: Uint8Array}] → Blob. */
  var CRC = null;
  function crc32(d) {
    if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var x = 0xFFFFFFFF; for (var i = 0; i < d.length; i++) x = CRC[(x ^ d[i]) & 0xFF] ^ (x >>> 8);
    return (x ^ 0xFFFFFFFF) >>> 0;
  }
  VSP.makeZip = function (files) {
    var parts = [], central = [], off = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), crc = crc32(f.data), size = f.data.length;
      var head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(size), u32(size), u16(name.length), u16(0));
      parts.push(new Uint8Array(head), name, f.data);
      central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(size), u32(size),
        u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += head.length + name.length + size;
    });
    var csize = central.reduce(function (s, x) { return s + x.length; }, 0);
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(csize), u32(off), u16(0)));
    return new Blob(parts.concat(central, [end]), { type: "application/zip" });
  };
  function b64bytes(b64) { var bin = atob(b64), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  /** The full photo as bytes (fs:ID from Firestore, other ones over https). */
  function photoBytes(p) {
    if (p.indexOf("fs:") === 0) return VSP.blob("fotos/" + p.slice(3), "jpeg").then(function (j) { if (!j) throw new Error("photo"); return b64bytes(j); });
    return fetch(p).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); });
  }
  function download(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  VSP.galDownload = download; VSP.galPhotoBytes = photoBytes;
  function low(l) { return l.map(function (x) { return x.toLowerCase(); }).join("/"); }
  function collName(t) { return t === 0 ? VSP.t("gal.whole_club") : ((VSP.team(t) || {}).short || (VSP.team(t) || {}).name || String(t)); }
  function galHref(parts) { return "#galeria/" + parts.map(function (x) { return encodeURIComponent(x); }).join("/"); }
  function folderCard(href, name, n, cover, nNew) {
    return '<a class="album folder" href="' + esc(href) + '" data-href="' + esc(href) + '">' +
      (cover ? '<img alt="" loading="lazy" data-thumb="' + esc(cover) + '">' : '<span class="noimg">🗂️</span>') +
      "<b>" + esc(name) + '</b><span class="meta">' + esc(VSP.tn("gal.albums", n)) + (nNew ? " · 🆕 " + nNew : "") + "</span></a>";
  }
  function albumCard(a) {
    return '<a class="album" href="#album/' + esc(a.id) + '" data-href="#album/' + esc(a.id) + '">' + (isNew(a) ? '<span class="gal-new">🆕</span>' : "") +
      (a.cover ? '<img alt="" loading="lazy" data-thumb="' + esc(a.cover) + '">' : '<span class="noimg">🖼️</span>') +
      "<b>" + esc(a.title) + '</b><span class="meta">' + esc(VSP.fmtDate(a.date)) + " · " + esc(VSP.tn("gal.photos", a.photos.length)) + "</span></a>";
  }
  var thumbCache = {};
  /** Fills <img data-thumb="fs:ID"> with the photos' thumbnails (one batch request). */
  function loadThumbs(root) {
    var imgs = Array.prototype.slice.call(root.querySelectorAll("img[data-thumb]"));
    var need = [];
    imgs.forEach(function (img) {
      var src = img.getAttribute("data-thumb");
      if (src.indexOf("fs:") !== 0) { img.src = src; return; }
      var id = src.slice(3);
      if (thumbCache[id]) img.src = thumbCache[id]; else if (need.indexOf(id) < 0 && /^[A-Za-z0-9]+$/.test(id)) need.push(id);
    });
    for (var i = 0; i < need.length; i += 50) {
      VSP.fs.batchGet(need.slice(i, i + 50).map(function (id) { return "fotos/" + id; }), ["thumb"]).then(function (docs) {
        docs.forEach(function (d) { if (d.thumb) thumbCache[d.id] = "data:image/jpeg;base64," + d.thumb; });
        imgs.forEach(function (img) { var s = img.getAttribute("data-thumb"); if (s.indexOf("fs:") === 0 && thumbCache[s.slice(3)]) img.src = thumbCache[s.slice(3)]; });
      }).catch(function () {});
    }
  }
  VSP.pages.galeria = { tab: "club", render: function (arg, el, title) {
    var at = String(arg || "").split("/").filter(Boolean);
    var team = at.length ? Number(at[0]) : NaN, path = at.slice(1);
    var all = albums(), list = all.filter(inSeason), head = "", cards = "";
    if (isNaN(team)) {
      // the collections: «Club» first, then the teams in the club's order
      title(VSP.t("gal.title"));
      head = VSP.featureOn("fotos") ? '<div class="row" style="margin:12px 0"><a class="btn ghost" href="#proposa" data-href="#proposa">' + esc(VSP.t("gal.propose")) + "</a></div>" : "";
      var seasons = all.map(function (a) { return VSP.galSeason(a.date); }).filter(function (x, i, l) { return x && l.indexOf(x) === i; }).sort().reverse();
      if (seasons.length > 1) head += '<div class="chips" id="gal-seasons" role="group">' + [null].concat(seasons).map(function (x) {
        var on = season === x;
        return '<button type="button" class="chip' + (on ? " on" : "") + '" aria-pressed="' + on + '" data-season="' + (x || "") + '">' + esc(x || VSP.t("gal.all_seasons")) + "</button>";
      }).join("") + "</div>";
      // 🆕 vsp-v116 WC3 (app 02.00.04 GA1): the newest albums of the whole club first
      var latest = VSP.latestAlbums(list, 4);
      if (latest.length > 1) head += '<section><h2 style="margin-top:0">' + esc(VSP.t("gal.latest")) + '</h2><div class="albums latest">' + latest.map(albumCard).join("") + "</div></section>";
      head += '<section id="gal-top" hidden></section>';
      var by = {}, order = [];
      list.forEach(function (a) { teamsOfAlbum(a).forEach(function (t) { if (!by[t]) { by[t] = []; order.push(t); } by[t].push(a); }); });
      function rank(t) { if (t === 0) return -1; var i = VSP.TEAM_ORDER.indexOf(t); return i < 0 ? 1e6 : i; }
      order.sort(function (x, y) { return rank(x) - rank(y); });
      cards = order.map(function (t) { return folderCard(galHref([String(t)]), (t === 0 ? "🏛️ " : "🏐 ") + collName(t), by[t].length, by[t][0].cover, by[t].filter(isNew).length); }).join("");
    } else {
      // one collection: its folders at this level, then the albums right here
      title(path.length ? path[path.length - 1] : collName(team));
      var p = low(path), folders = {}, names = [], here = [];
      list.filter(function (a) { return teamsOfAlbum(a).indexOf(team) >= 0; }).forEach(function (a) {
        if (a.folder.length > path.length && low(a.folder.slice(0, path.length)) === p) {
          var k = a.folder[path.length].toLowerCase();
          if (!folders[k]) { folders[k] = { name: a.folder[path.length], n: 0, cover: a.cover }; names.push(k); }
          folders[k].n++;
        } else if (low(a.folder) === p) here.push(a);
      });
      names.sort();
      var crumbs = [{ href: "#galeria", name: VSP.t("gal.title") }, { href: galHref([String(team)]), name: collName(team) }]
        .concat(path.slice(0, -1).map(function (x, i) { return { href: galHref([String(team)].concat(path.slice(0, i + 1))), name: x }; }));
      head = '<p class="meta crumbs">' + crumbs.map(function (c) { return '<a href="' + esc(c.href) + '" data-href="' + esc(c.href) + '">' + esc(c.name) + "</a>"; }).join(" › ") + "</p>";
      cards = names.map(function (k) { var f = folders[k]; return folderCard(galHref([String(team)].concat(path, [f.name])), "🗂️ " + f.name, f.n, f.cover); }).join("") +
        here.map(albumCard).join("");
    }
    el.innerHTML = head + (cards ? '<div class="albums">' + cards + "</div>" : '<section><div class="empty">' + esc(VSP.t("gal.none")) + "</div></section>");
    loadThumbs(el);
    if ($("gal-seasons")) $("gal-seasons").onclick = function (ev) {
      var b = ev.target.closest("button[data-season]"); if (!b) return;
      season = b.getAttribute("data-season") || null; VSP.pages.galeria.render(arg, el, title);
    };
    // ❤️ the most liked of this season (G4)
    if ($("gal-top")) topLiked(list, 12).then(function (l) {
      var box = $("gal-top"); if (!box || !l.length) return;
      box.innerHTML = '<div class="row between"><h2 style="margin:0">' + esc(VSP.t("gal.top")) + '</h2><a href="#album/top:' + esc(season || "all") + '" data-href="#album/top:' + esc(season || "all") + '">' + esc(VSP.t("gal.top_all")) + "</a></div>" +
        '<div class="gal-strip">' + l.map(function (x) { return '<a href="#album/top:' + esc(season || "all") + '"><img alt="" data-thumb="' + esc(x.photo) + '"><span>❤️ ' + x.n + "</span></a>"; }).join("") + "</div>";
      box.hidden = false; loadThumbs(box);
    }).catch(function () {});
  } };
  /** WC3: the [n] newest albums (by date) that have photos. Pure: tested. */
  VSP.latestAlbums = function (list, n) {
    return list.filter(function (a) { return a.photos.length && a.date; }).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, n);
  };
  /** WC3 (GA2): «Cadet V 3 – 1 Vic» for the album's match, our team first. Pure: tested. */
  VSP.albumMatchLine = function (m) {
    if (!m) return "";
    var us = VSP.teamName(m.team), them = VSP.niceTeam(VSP.rival(m));
    var sc = m.played && (m.hs + m.as) > 0 ? " " + (m.homeIsClub ? m.hs + " – " + m.as : m.as + " – " + m.hs) + " " : " – ";
    return us + sc + them;
  };
  VSP.pages.album = { tab: "club", render: function (id, el, title) {
    // ❤️ G4 «Les més votades» of a season as an album of their own
    if (/^top:/.test(id)) {
      var s = id.slice(4), all = albums(), caps = {};
      all.forEach(function (x) { Object.keys(x.captions || {}).forEach(function (k) { caps[k] = x.captions[k]; }); });
      title(VSP.t("gal.top")); el.innerHTML = '<div class="empty">' + esc(VSP.t("common.loading")) + "</div>";
      topLiked(all.filter(function (x) { return s === "all" || VSP.galSeason(x.date) === s; }), 60).then(function (l) {
        drawAlbum({ id: id, title: VSP.t("gal.top") + (s === "all" ? "" : " · " + s), date: "", teams: [], photos: l.map(function (x) { return x.photo; }), captions: caps }, el, title);
      }, function () { el.innerHTML = '<div class="empty">' + esc(VSP.t("gal.photo_failed")) + "</div>"; });
      return;
    }
    var a = albums().filter(function (x) { return x.id === id; })[0];
    if (!a) { title(VSP.t("gal.album")); el.innerHTML = '<div class="empty">' + esc(VSP.t("gal.album_missing")) + "</div>"; return; }
    markSeen(a.id);   // 🆕 G5
    drawAlbum(a, el, title);
  } };
  /** One album: the grid, ▶️ slideshow (G3), ☑️ pick several (G1) to share or download in a zip. */
  function drawAlbum(a, el, title) {
    title(a.title);
    var picking = false, sel = [], busy = "";
    function draw() {
      var am = a.match && VSP.matchById[a.match];
      el.innerHTML = (a.date ? '<p class="meta">' + esc(VSP.fmtDate(a.date, true)) + "</p>" + VSP.chips(VSP.teamsOf({ equips: a.teams })) : "") +
        // 🏐 WC3 (GA2): the album's match and a link to share it
        (am ? '<p><a class="btn ghost small" href="#partit/' + esc(am.id) + '" data-href="#partit/' + esc(am.id) + '">🏐 ' + esc(VSP.albumMatchLine(am)) + "</a></p>" : "") +
        (/^fs-/.test(a.id) ? '<p><button type="button" class="btn ghost small" id="al-link">📤 ' + esc(VSP.t("gal.share_album")) + "</button></p>" : "") +
        (a.link ? '<p><a class="btn ghost small" href="' + esc(a.link) + '" target="_blank" rel="noopener">' + esc(VSP.t("gal.open_album")) + "</a></p>" : "") +
        (a.photos.length ? '<div class="row" style="flex-wrap:wrap;gap:6px;margin:8px 0">' + (picking
          ? '<b>' + esc(VSP.t("gal.selected", sel.length)) + '</b><button type="button" class="btn ghost small" id="al-all">☑️</button>' +
            '<button type="button" class="btn primary small" id="al-share"' + (sel.length && !busy ? "" : " disabled") + ">📤 " + esc(VSP.t("gal.share_n")) + "</button>" +
            '<button type="button" class="btn ghost small" id="al-zip"' + (sel.length && !busy ? "" : " disabled") + ">⬇️ zip</button>" +
            '<button type="button" class="btn ghost small" id="al-pick">' + esc(VSP.t("common.cancel")) + "</button>"
          : '<button type="button" class="btn ghost small" id="al-play">▶️ ' + esc(VSP.t("gal.slides")) + "</button>" +
            '<button type="button" class="btn ghost small" id="al-pick">☑️ ' + esc(VSP.t("gal.pick")) + "</button>" +
            '<button type="button" class="btn ghost small" id="al-zipall"' + (busy ? " disabled" : "") + ">⬇️ " + esc(VSP.t("gal.zip_all")) + "</button>") + "</div>" : "") +
        (busy ? '<p class="meta" role="status">' + esc(busy) + "</p>" : "") +
        '<div class="grid">' + a.photos.map(function (p, i) {
          var on = sel.indexOf(i) >= 0;
          return '<button class="ph' + (on ? " on" : "") + '" data-ph="' + i + '" aria-pressed="' + on + '" aria-label="' + esc(VSP.t("gal.photo_n", i + 1, a.photos.length)) + '"><img alt="" loading="lazy" data-thumb="' + esc(p) + '">' + (on ? '<span class="ph-tick">✓</span>' : "") + "</button>";
        }).join("") + "</div>";
      loadThumbs(el);
      VSP.each("[data-ph]", function (b) {
        b.onclick = function () {
          var i = +b.getAttribute("data-ph");
          if (picking) { var k = sel.indexOf(i); if (k >= 0) sel.splice(k, 1); else sel.push(i); draw(); }
          else lightbox(a.photos, i, a.title, false, a.captions);
        };
      }, el);
      if ($("al-pick")) $("al-pick").onclick = function () { picking = !picking; sel = []; draw(); };
      if ($("al-link")) $("al-link").onclick = function () {
        var url = location.origin + location.pathname + "#album/" + a.id, text = VSP.t("gal.share_album_text", a.title);
        if (navigator.share) navigator.share({ title: a.title, text: text, url: url }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(text + " " + url).then(function () { VSP.toast(VSP.t("gal.link_copied")); }, function () {});
      };
      if ($("al-all")) $("al-all").onclick = function () { sel = a.photos.map(function (x, i) { return i; }); draw(); };
      if ($("al-play")) $("al-play").onclick = function () { lightbox(a.photos, 0, a.title, true, a.captions); };
      if ($("al-zipall")) $("al-zipall").onclick = function () { zip(a.photos.map(function (x, i) { return i; })); };
      if ($("al-zip")) $("al-zip").onclick = function () { zip(sel.slice().sort(function (x, y) { return x - y; })); };
      if ($("al-share")) $("al-share").onclick = function () { share(sel.slice().sort(function (x, y) { return x - y; })); };
    }
    function fetchAll(idx) {
      var out = [];
      return idx.reduce(function (p, i, k) {
        return p.then(function () { busy = VSP.t("gal.fetching", k + 1, idx.length); draw(); return photoBytes(a.photos[i]); })
          .then(function (b) { out.push({ name: VSP.photoFileName(a.title, i + 1), data: b }); });
      }, Promise.resolve()).then(function () { return out; });
    }
    function done(e) { busy = ""; if (e && e.name !== "AbortError") VSP.toast && VSP.toast(VSP.t("gal.photo_failed")); draw(); }
    function zip(idx) {
      if (busy || !idx.length) return;
      fetchAll(idx).then(function (files) {
        download(VSP.makeZip(files), VSP.photoFileName(a.title, "fotos").replace(/\.jpg$/, ".zip")); picking = false; sel = []; done();
      }, done);
    }
    function share(idx) {
      if (busy || !idx.length) return;
      fetchAll(idx).then(function (files) {
        var fs = files.map(function (f) { return new File([f.data], f.name, { type: "image/jpeg" }); });
        busy = ""; draw();
        if (navigator.canShare && navigator.canShare({ files: fs })) return navigator.share({ files: fs, title: a.title });
        download(VSP.makeZip(files), VSP.photoFileName(a.title, "fotos").replace(/\.jpg$/, ".zip"));
      }).then(function () { picking = false; sel = []; done(); }, done);
    }
    draw();
  }
  /** "vsp_<album>_<n>.jpg" (as the app's GalleryActions.fileName). Pure: tested. */
  VSP.photoFileName = function (album, n) {
    var base = String(album || "").normalize ? String(album || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "") : String(album || "");
    base = base.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "galeria";
    return "vsp_" + base + "_" + n + ".jpg";
  };
  /** The photo as a Blob: data: URLs decoded here (the site's security policy does not let fetch() read them). */
  function photoBlob(url) {
    var m = /^data:([^;,]+);base64,(.*)$/.exec(url || "");
    if (!m) return fetch(url).then(function (r) { return r.blob(); });
    try {
      var bin = atob(m[2]), a = new Uint8Array(bin.length);
      for (var k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
      return Promise.resolve(new Blob([a], { type: m[1] }));
    } catch (e) { return Promise.reject(e); }
  }
  function lightbox(photos, i, albumTitle, autoplay, captions) {
    var box = $("lightbox"), cur = null, timer = null, audio = null;
    captions = captions || {};
    // ▶️ G3 slideshow with the club chant
    function play(on) {
      clearTimeout(timer); timer = null;
      if (on) { timer = setTimeout(function () { i = (i + 1) % photos.length; show(); play(true); }, 3500); if (!audio) { audio = new Audio("media/cantic.mp4"); audio.loop = true; } audio.play().catch(function () {}); }
      else if (audio) audio.pause();
      var b = box.querySelector(".lb-play"); if (b) b.textContent = on ? "⏸" : "▶️";
    }
    // ⬇️ 📤 vsp-v96 (app 01.72.03): save or share the photo shown (on iPhone «Comparteix» › «Desa la imatge» puts it in Photos)
    function save() {
      if (!cur) return;
      var name = VSP.photoFileName(albumTitle, i + 1);
      photoBlob(cur).then(function (b) {
        var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name;
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      });
    }
    function share() {
      if (!cur) return;
      var name = VSP.photoFileName(albumTitle, i + 1);
      photoBlob(cur).then(function (b) {
        var f = new File([b], name, { type: "image/jpeg" });
        if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: albumTitle || VSP.t("gal.title") });
        save();
      }).catch(function (e) { if (!e || e.name !== "AbortError") VSP.toast && VSP.toast(VSP.t("gal.photo_failed")); });
    }
    function show() {
      var src = photos[i];
      cur = null;
      box.innerHTML = '<button class="lb-close" aria-label="' + esc(VSP.t("common.close")) + '">×</button>' +
        (photos.length > 1 ? '<button class="lb-prev" aria-label="' + esc(VSP.t("gal.prev")) + '">‹</button><button class="lb-next" aria-label="' + esc(VSP.t("gal.next")) + '">›</button>' : "") +
        '<div class="lb-img"><div class="empty" style="color:#fff">' + esc(VSP.t("common.loading")) + '</div></div><div class="lb-n">' + (i + 1) + " / " + photos.length + "</div>" +
        (captions[src] ? '<div class="lb-cap">' + esc(captions[src]) + "</div>" : "") +
        '<div class="lb-act"><button type="button" class="lb-play" aria-label="' + esc(VSP.t("gal.slides")) + '">' + (timer ? "⏸" : "▶️") + '</button><button type="button" class="lb-save" aria-label="' + esc(VSP.t("gal.save")) + '">⬇️</button><button type="button" class="lb-share" aria-label="' + esc(VSP.t("gal.share")) + '">📤</button>' +
        (VSP.askRemoval ? '<button type="button" class="lb-rm" aria-label="' + esc(VSP.t("rm.ask")) + '" title="' + esc(VSP.t("rm.ask")) + '">🙈</button>' : "") + '</div><div class="lb-rm-holder"></div>';
      box.querySelector(".lb-close").onclick = close;
      box.querySelector(".lb-save").onclick = save;
      box.querySelector(".lb-play").onclick = function () { play(!timer); };
      box.querySelector(".lb-share").onclick = share;
      // 🙈 vsp-v117 (app 02.00.06 AN7) ask the editors to remove this photo (js/participa.js)
      if (box.querySelector(".lb-rm")) box.querySelector(".lb-rm").onclick = function (ev) { ev.stopPropagation(); play(false); VSP.askRemoval(box.querySelector(".lb-rm-holder"), src, albumTitle); };
      if (photos.length > 1) {
        box.querySelector(".lb-prev").onclick = function () { i = (i + photos.length - 1) % photos.length; show(); };
        box.querySelector(".lb-next").onclick = function () { i = (i + 1) % photos.length; show(); };
      }
      var put = function (url) { cur = url; var holder = box.querySelector(".lb-img"); if (!holder) return; holder.innerHTML = ""; var img = document.createElement("img"); img.alt = ""; img.src = url; holder.appendChild(img); pinch(img); };
      if (src.indexOf("fs:") === 0) {
        VSP.blob("fotos/" + src.slice(3), "jpeg").then(function (j) { if (photos[i] === src) put("data:image/jpeg;base64," + j); })
          .catch(function () { var h = box.querySelector(".lb-img"); if (h) h.innerHTML = '<div class="empty" style="color:#fff">' + esc(VSP.t("gal.photo_failed")) + "</div>"; });
      } else put(src);
    }
    function close() { play(false); audio = null; box.hidden = true; box.innerHTML = ""; document.removeEventListener("keydown", key); }
    // 🔍 G2 two fingers zoom (1× to 5×); zoomed, one finger moves the photo; double tap back to 1×
    function pinch(img) {
      var pts = {}, s = 1, x = 0, y = 0, d0 = 0, s0 = 1, last = null, tapAt = 0;
      img.style.touchAction = "none";
      function apply() { img.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")"; }
      function dist() { var p = Object.keys(pts).map(function (k) { return pts[k]; }); return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
      img.addEventListener("pointerdown", function (e) {
        pts[e.pointerId] = { x: e.clientX, y: e.clientY }; last = { x: e.clientX, y: e.clientY };
        if (Object.keys(pts).length === 2) { d0 = dist(); s0 = s; }
        var now = Date.now(); if (now - tapAt < 300) { s = 1; x = 0; y = 0; apply(); } tapAt = now;
      });
      img.addEventListener("pointermove", function (e) {
        if (!pts[e.pointerId]) return;
        pts[e.pointerId] = { x: e.clientX, y: e.clientY };
        var n = Object.keys(pts).length;
        if (n === 2 && d0) { s = Math.min(5, Math.max(1, s0 * dist() / d0)); if (s === 1) { x = 0; y = 0; } apply(); }
        else if (n === 1 && s > 1 && last) { x += e.clientX - last.x; y += e.clientY - last.y; apply(); }
        last = { x: e.clientX, y: e.clientY };
      });
      function up(e) { delete pts[e.pointerId]; if (Object.keys(pts).length < 2) d0 = 0; }
      img.addEventListener("pointerup", up); img.addEventListener("pointercancel", up);
    }
    function key(e) {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft" && photos.length > 1) { i = (i + photos.length - 1) % photos.length; show(); }
      else if (e.key === "ArrowRight" && photos.length > 1) { i = (i + 1) % photos.length; show(); }
    }
    box.hidden = false; show(); document.addEventListener("keydown", key);
    if (autoplay) play(true);
    box.querySelector(".lb-close").focus();
  }

  // ---------- friendlies and tournaments (amistosos)
  VSP.renderFriendlies = function () {
    var t = VSP.today();
    var list = VSP.matches.filter(function (m) { return m.friendly; });
    var next = VSP.sortMatches(list.filter(function (m) { return m.date >= t && !m.played; }));
    var done = VSP.sortMatches(list.filter(function (m) { return m.played; }), true).slice(0, 6);
    $("friendly-sec").hidden = !next.length && !done.length;
    $("friendlies").innerHTML = (next.length ? next.map(function (m) { return '<div class="day-head">' + esc(VSP.fmtDate(m.date)) + "</div>" + VSP.matchRow(m); }).join("") : "") +
      (done.length ? '<h3 class="sub">' + esc(VSP.t("common.results")) + "</h3>" + done.map(VSP.matchRow).join("") : "");
  };

  // ---------- halls guide (pavellons/{key}/notes, venues/Venues.kt)
  var KINDS = { parking: ["🅿️", "tips.parking"], bar: ["☕", "tips.bar"], acces: ["🚪", "tips.access"], altres: ["📝", "tips.other"] };
  var KIND_ORDER = ["parking", "bar", "acces", "altres"];
  function venues() {
    var by = {};
    VSP.matches.forEach(function (m) {
      if (!m.venue) return;
      var k = VSP.venueKey(m.venue), v = by[k];
      if (!v) v = by[k] = { key: k, name: m.venue, address: m.address, lat: m.lat, lon: m.lon, n: 0, home: false, teams: [] };
      if (!m.homeIsClub && m.home && v.teams.indexOf(m.home) < 0) v.teams.push(m.home);
      v.n++; if (!v.address && m.address) v.address = m.address; if (v.lat == null && m.lat != null) { v.lat = m.lat; v.lon = m.lon; }
      if (/santpedor|rafa-martinez/.test(VSP.venueKey(m.venue + " " + m.address))) v.home = true;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.home - a.home) || a.name.localeCompare(b.name, VSP.lang); });
  }
  /** 📍 vsp-v103 a map link in a tip (only map sites: anybody writes tips), or null. Pure (app: VenueRepository.mapLink). */
  VSP.mapLink = function (t) {
    var m = /https:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/|maps\.google\.(?:[a-z]{2,3}|com?\.[a-z]{2})\/|(?:www\.)?google\.(?:[a-z]{2,3}|com?\.[a-z]{2})\/maps|maps\.apple\.com\/|maps\.apple\/|(?:www\.)?waze\.com\/|(?:www\.)?openstreetmap\.org\/)[^\s<>"']*/i.exec(String(t || ""));
    return m ? m[0].replace(/[.,;)!]+$/, "") : null;
  };
  /** 🔎 halls with every word of [q] in the name or the address. Pure. */
  VSP.searchVenues = function (list, q) {
    if (!String(q || "").trim()) return list;
    var w = VSP.venueKey(q).split("-");
    return list.filter(function (v) { var k = VSP.venueKey(v.name) + "-" + VSP.venueKey(v.address || "-") + "-" + (v.teams || []).map(VSP.venueKey).join("-"); return w.every(function (x) { return k.indexOf(x) >= 0; }); });
  };
  // ---------- 🏟️ vsp-v116 WC4 (app 02.00.02 C5): one hall per place, the courts inside, a short address and the minutes by car
  /** «Pavelló Rafa Martínez - Pista 1» → «Pavelló Rafa Martínez» and «1». Pure: tested. */
  VSP.venueBase = function (name) {
    var m = /^(.*?)\s*[-–]\s*pista\s*(\w+)\s*$/i.exec(String(name || "").trim());
    return m ? { base: m[1], court: m[2] } : { base: String(name || "").trim(), court: "" };
  };
  /** «Ctra. Navarcles, 60, 08251 Santpedor, Barcelona, España» → «Ctra. Navarcles, 60 · Santpedor». Pure: tested. */
  VSP.shortAddress = function (a) {
    var parts = String(a || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean)
      .filter(function (x) { return !/^(barcelona|espa(ña|nya)|spain|catalunya|catalonia)$/i.test(x); });
    var town = "", rest = [];
    parts.forEach(function (x) { var m = /^\d{5}\s+(.+)$/.exec(x); if (m) town = m[1]; else rest.push(x); });
    return rest.join(", ") + (town ? " · " + town : "");
  };
  /** Minutes by car from Santpedor (straight line × 1.3 at 60 km/h, to 5 min), or null. Pure: tested. */
  VSP.carMinutes = function (lat, lon) {
    if (lat == null || lon == null || isNaN(lat) || isNaN(lon)) return null;
    var R = 6371, toR = Math.PI / 180, a0 = 41.7838, o0 = 1.8361;
    var dl = (lat - a0) * toR, dn = (lon - o0) * toR;
    var h = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a0 * toR) * Math.cos(lat * toR) * Math.sin(dn / 2) * Math.sin(dn / 2);
    var km = 2 * R * Math.asin(Math.sqrt(h)) * 1.3;
    return km < 2 ? 0 : Math.max(5, Math.round(km / 5) * 5);
  };
  /** The halls of [list] grouped by place: the one with most matches gives the link. Pure: tested. */
  VSP.groupVenues = function (list) {
    var by = {}, order = [];
    list.forEach(function (v) {
      var b = VSP.venueBase(v.name), k = VSP.venueKey(b.base), g = by[k];
      if (!g) { g = by[k] = { key: v.key, name: b.base, address: v.address, lat: v.lat, lon: v.lon, n: 0, home: v.home, teams: [], courts: [], best: 0 }; order.push(k); }
      if (b.court && g.courts.indexOf(b.court) < 0) g.courts.push(b.court);
      if (v.n > g.best) { g.best = v.n; g.key = v.key; }
      g.n += v.n; g.home = g.home || v.home;
      if (!g.address && v.address) g.address = v.address; if (g.lat == null && v.lat != null) { g.lat = v.lat; g.lon = v.lon; }
      (v.teams || []).forEach(function (t) { if (g.teams.indexOf(t) < 0) g.teams.push(t); });
    });
    return order.map(function (k) { by[k].courts.sort(); return by[k]; });
  };
  VSP.pages.pavellons = { tab: "club", render: function (arg, el, title) {
    title(VSP.t("tips.title"));
    var list = VSP.groupVenues(venues());
    el.innerHTML = '<section><p class="muted">' + esc(VSP.t("tips.intro")) + "</p>" +
      (list.length ? '<div class="form"><input id="ven-q" type="search" maxlength="60" placeholder="🔎 ' + esc(VSP.t("tips.search")) + '" aria-label="' + esc(VSP.t("tips.search")) + '"></div><div id="ven-l"></div>'
        : '<div class="empty">' + esc(VSP.t("tips.no_halls")) + "</div>") + "</section>";
    function draw() {
      var shown = VSP.searchVenues(list, $("ven-q").value);
      $("ven-l").innerHTML = shown.length ? shown.map(function (v) {
        var min = v.home ? null : VSP.carMinutes(v.lat, v.lon);
        return '<a class="linkrow" href="#pavello/' + esc(v.key) + '" data-href="#pavello/' + esc(v.key) + '"><span><b>' + (v.home ? "🏠 " : "🏟️ ") + esc(VSP.niceVenue(v.name)) + "</b>" +
          (v.address ? '<span class="meta">' + esc(VSP.shortAddress(VSP.niceVenue(v.address))) + (min ? " · 🚗 " + esc(VSP.t("tips.car_min", min)) : "") + "</span>" : "") +
          (v.courts.length > 1 ? '<span class="meta">' + esc(VSP.t("tips.courts", v.courts.join(", "))) + "</span>" : "") +
          (v.home ? '<span class="meta">' + esc(VSP.t("tips.home_all")) + "</span>" : v.teams.length ? '<span class="meta">🏐 ' + esc(v.teams.map(VSP.niceTeam).join(", ")) + "</span>" : "") +
          '</span><span aria-hidden="true">›</span></a>';
      }).join("") : '<div class="empty">' + esc(VSP.t("tips.search_none")) + "</div>";
    }
    if (list.length) { $("ven-q").oninput = draw; draw(); }
  } };
  VSP.pages.pavello = { tab: "club", render: function (key, el, title) {
    var v = venues().filter(function (x) { return x.key === key; })[0] || { key: key, name: key.replace(/-/g, " "), address: "" };
    title(VSP.niceVenue(v.name));
    var maps = VSP.directionsUrl(v.lat != null ? v.lat + "," + v.lon : (v.address || v.name));
    var tipsOn = VSP.featureOn("consells");
    el.innerHTML = '<section>' + (v.address ? "<p>📍 " + esc(VSP.niceVenue(v.address)) + "</p>" : "") +
      '<a class="btn ghost small" href="' + esc(maps) + '" target="_blank" rel="noopener">' + esc(VSP.t("common.directions")) + "</a></section>" +
      (tipsOn ? "<section><h2>" + esc(VSP.t("tips.families")) + '</h2><div id="tips"><div class="empty">' + esc(VSP.t("common.loading")) + "</div></div>" +
        '<form class="form" id="tip-f"><h3 class="sub" id="tip-h">' + esc(VSP.t("tips.add_title")) + '</h3><div class="chips" role="radiogroup" aria-label="' + esc(VSP.t("tips.kind")) + '">' +
        KIND_ORDER.map(function (k, i) { return '<button type="button" role="radio" class="chip' + (i === 0 ? " on" : "") + '" aria-checked="' + (i === 0) + '" data-kind="' + k + '">' + KINDS[k][0] + " " + esc(VSP.t(KINDS[k][1])) + "</button>"; }).join("") +
        "</div><label>" + esc(VSP.t("tips.tip")) + '<textarea id="tip-text" maxlength="300" rows="3" placeholder="' + esc(VSP.t("tips.placeholder")) + '" required></textarea></label>' +
        "<label>" + esc(VSP.t("common.your_name_opt")) + '<input id="tip-name" maxlength="40" value="' + esc(VSP.store("tip_name") || "") + '"></label>' +
        '<div class="meta">' + esc(VSP.t("tips.public")) + '</div><button class="btn primary small" type="submit" id="tip-go">' + esc(VSP.t("common.add")) + '</button> <button type="button" class="btn ghost small" id="tip-x" hidden>' + esc(VSP.t("common.cancel")) + '</button><div class="err" id="tip-err" role="alert"></div></form></section>' : "");
    if (!tipsOn) return;
    var kind = "parking", busy = false, editing = null;   // ✏️ vsp-v103 the tip being changed
    function pickKind(k) {
      kind = k;
      VSP.each("[data-kind]", function (x) { var on = x.getAttribute("data-kind") === k; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); }, el);
    }
    VSP.each("[data-kind]", function (b) { b.onclick = function () { pickKind(b.getAttribute("data-kind")); }; }, el);
    function edit(t) {
      editing = t;
      $("tip-h").textContent = VSP.t(t ? "tips.edit_title" : "tips.add_title");
      $("tip-go").textContent = VSP.t(t ? "tips.save" : "common.add"); $("tip-x").hidden = !t; $("tip-err").textContent = "";
      $("tip-text").value = t ? t.text : ""; $("tip-name").value = t ? t.nom || "" : VSP.store("tip_name") || "";
      pickKind(t && KINDS[t.tipus] ? t.tipus : "parking");
      if (t) { $("tip-f").scrollIntoView({ behavior: "smooth", block: "center" }); $("tip-text").focus({ preventScroll: true }); }
    }
    $("tip-x").onclick = function () { edit(null); };
    function load() {
      VSP.fs.list("pavellons/" + key + "/notes").then(function (l) {
        var me = VSP.uid();
        l.sort(function (a, b) { return (KIND_ORDER.indexOf(a.tipus) - KIND_ORDER.indexOf(b.tipus)) || String(b.created || "").localeCompare(String(a.created || "")); });
        $("tips").innerHTML = l.length ? l.map(function (t) {
          var k = KINDS[t.tipus] || KINDS.altres, link = VSP.mapLink(t.text), text = link ? t.text.replace(link, "").trim() : t.text;
          return '<div class="item"><p>' + k[0] + " <b>" + esc(VSP.t(k[1])) + ":</b> " + esc(text) + "</p>" +
            (link ? '<p><a class="btn ghost small" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(VSP.t("tips.open_map")) + "</a></p>" : "") +
            '<div class="meta">' + (t.nom ? esc(t.nom) + " · " : "") + esc(VSP.fmtDate(String(t.created || "").slice(0, 10))) +
            (t.owner && t.owner === me ? ' · <button class="linkbtn" data-edtip="' + esc(t.id) + '">' + esc(VSP.t("tips.edit")) + '</button> · <button class="linkbtn" data-deltip="' + esc(t.id) + '">' + esc(VSP.t("common.delete")) + "</button>" : "") + "</div></div>";
        }).join("") : '<div class="empty">' + esc(VSP.t("tips.none")) + "</div>";
        VSP.each("[data-edtip]", function (b) { b.onclick = function () { edit(l.filter(function (t) { return t.id === b.getAttribute("data-edtip"); })[0]); }; }, el);
        VSP.each("[data-deltip]", function (b) {
          b.onclick = function () {
            if (!confirm(VSP.t("tips.delete_q"))) return;
            VSP.fs.del("pavellons/" + key + "/notes/" + b.getAttribute("data-deltip")).then(load, function (e) { VSP.toast(VSP.errText(e)); });
          };
        }, el);
      }, function (e) { $("tips").innerHTML = '<div class="empty">' + esc(VSP.errText(e)) + "</div>"; });
    }
    $("tip-f").onsubmit = function (ev) {
      ev.preventDefault(); if (busy) return;
      var text = $("tip-text").value.trim().slice(0, 300), nom = $("tip-name").value.trim().slice(0, 40);
      if (!text) { $("tip-err").textContent = VSP.t("tips.err_text"); return; }
      if (!editing) VSP.store("tip_name", nom);
      busy = true;
      var was = editing;
      VSP.token().then(function () {
        if (was) return VSP.fs.update("pavellons/" + key + "/notes/" + was.id, { tipus: kind, text: text, nom: nom });
        return VSP.fs.add("pavellons/" + key + "/notes", { tipus: kind, text: text, nom: nom, owner: VSP.uid(),
          pavello: String(v.name).trim().slice(0, 120), created: new Date().toISOString() });
      }).then(function () { busy = false; edit(null); VSP.toast(VSP.t(was ? "tips.saved" : "tips.thanks")); load(); },
        function (e) { busy = false; $("tip-err").textContent = VSP.errText(e); });
    };
    load();
  } };

  // ---------- club values (strings_values.xml)
  var VALUES = [   // dictionary keys (app: strings_values.xml)
    ["values.s1", ["values.v1", "values.v2", "values.v3", "values.v4", "values.v5", "values.v6"]],
    ["values.s2", ["values.p1", "values.p2", "values.p3", "values.p4", "values.p5", "values.p6"]],
    ["values.s3", ["values.f1", "values.f2", "values.f3", "values.f4", "values.f5"]],
    ["values.s4", ["values.e1", "values.e2", "values.e3", "values.e4"]]
  ];
  /** WC5: the value of the month (0 = January), the same all month long for everybody. Pure: tested. */
  VSP.valueOfMonth = function (month, n) { return ((month % n) + n) % n; };
  VSP.pages.valors = { tab: "club", render: function (arg, el, title) {
    title(VSP.t("values.title"));
    // 🤝 vsp-v116 WC5 (app 02.00.02 C6): six cards with the value of the month, the codes folded
    var vs = VALUES[0][1], month = VSP.valueOfMonth(new Date().getMonth(), vs.length);
    function card(k, big) {
      var txt = VSP.t(k), i = txt.indexOf(":");
      return '<div class="vcard' + (big ? " big" : "") + '"><b>' + esc(i > 0 ? txt.slice(0, i) : txt) + "</b>" + (i > 0 ? "<span>" + esc(txt.slice(i + 1).trim()) + "</span>" : "") + "</div>";
    }
    el.innerHTML = "<section><p>" + esc(VSP.t("values.intro")) + "</p></section>" +
      "<section><h2>⭐ " + esc(VSP.t("values.month")) + "</h2>" + card(vs[month], true) + '<div class="vcards">' + vs.filter(function (k, i) { return i !== month; }).map(function (k) { return card(k); }).join("") + "</div></section>" +
      VALUES.slice(1).map(function (s) { return '<section><details><summary><b>' + esc(VSP.t(s[0])) + "</b></summary><ul>" + s[1].map(function (x) { return "<li>" + esc(VSP.t(x)) + "</li>"; }).join("") + "</ul></details></section>"; }).join("") +
      '<p class="muted">' + esc(VSP.t("values.note")) + "</p>";
  } };

  // ---------- 🎶 club chant (app: ui/club/ChantScreen.kt; same video: media/cantic.mp4 = crest + recording)
  var CHANT = "media/cantic.mp4";
  var CHANT_VERSIONS = [["", "🎶", "chant.official"], ["cant_disco", "🪩", "chant.v_disco"], ["cant_disco_classic", "🕺", "chant.v_disco_classic"],
    ["cant_techno", "🎛️", "chant.v_techno"], ["cant_hardcore", "💥", "chant.v_hardcore"], ["cant_heavy", "🤘", "chant.v_heavy"], ["cant_classica", "🎻", "chant.v_classica"]];
  VSP.pages.cantic = { tab: "club", render: function (arg, el, title) {
    title(VSP.t("chant.title"));
    el.innerHTML = '<section class="chant"><img src="icons/icon-192.png" alt="" width="120" height="120">' +
      "<h2>«Vòlei Santpedor»</h2><p>" + esc(VSP.t("chant.intro")) + "</p>" +
      // 🎶 app 01.71.02: the versions of the chant (not official; dj/*.mp3, the same as the app's DJ)
      '<div class="chips" id="chant-v" role="group" aria-label="' + esc(VSP.t("chant.versions")) + '">' +
      CHANT_VERSIONS.map(function (v, i) { return '<button type="button" class="chip" data-cv="' + i + '" aria-pressed="' + (i === 0) + '">' + esc(v[1] + " " + VSP.t(v[2])) + "</button>"; }).join("") +
      "</div>" + '<p class="muted small" id="chant-note" hidden>' + esc(VSP.t("chant.version_note")) + "</p>" +
      '<audio controls preload="metadata" src="' + CHANT + '" id="chant-audio"></audio>' +
      '<p><button class="btn" type="button" id="chant-share">' + esc(VSP.t("chant.share")) + "</button></p>" +
      '<p class="muted" id="chant-hint">' + esc(VSP.t("chant.share_hint")) + "</p></section>";
    $("chant-v").onclick = function (ev) {
      var b = ev.target.closest("button[data-cv]"); if (!b) return;
      var v = CHANT_VERSIONS[+b.getAttribute("data-cv")], au = $("chant-audio");
      Array.prototype.forEach.call(document.querySelectorAll("#chant-v [data-cv]"), function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      au.src = v[0] ? "dj/" + v[0] + ".mp3" : CHANT;
      $("chant-note").hidden = !v[0]; $("chant-share").parentNode.hidden = !!v[0]; $("chant-hint").hidden = !!v[0];
      if (v[0]) { var p = au.play(); if (p && p.catch) p.catch(function () {}); }
    };
    $("chant-share").onclick = function () {
      var name = "cantic_volei_santpedor.mp4", label = VSP.t("chant.share_title");
      fetch(CHANT).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (b) {
        var f = new File([b], name, { type: "video/mp4" });
        if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: label });
        // no file sharing (desktop browsers): download it
        var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name;
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      }).catch(function (e) { if (!e || e.name !== "AbortError") VSP.toast && VSP.toast(VSP.t("common.offline")); });
    };
  } };

  // ---------- kit orders (comandes + comandes/{id}/peticions/{uid}, editor/Orders.kt)
  function campaigns() {
    var t = VSP.today();
    return (VSP.data.comandes || []).filter(function (c) { return c.oberta === true && /^\d{4}-\d{2}-\d{2}$/.test(String(c.fins || "").trim()) && String(c.fins).trim() >= t; })
      .map(function (c) {
        return { id: c.id, title: c.titol || "", text: c.text || "", until: String(c.fins).trim(),
          products: (c.productes || []).map(function (p) {
            return { name: String(p.nom || ""), sizes: (p.talles || []).map(String).filter(function (s) { return s.trim(); }),
              price: typeof p.preu === "number" && isFinite(p.preu) ? p.preu : null, custom: !!p.personalitzable,
              // product photo published from the app: fs://fotos/{id} → loaded by loadThumbs as "fs:{id}"
              image: /^fs:\/\/fotos\/[A-Za-z0-9]+$/.test(String(p.imatge || "")) ? "fs:" + String(p.imatge).slice(12) : null };
          }).filter(function (p) { return p.name; }) };
      });
  }
  function euro(v) { var s = v.toFixed(2); return VSP.lang === "en" ? "€" + s : s.replace(".", ",") + " €"; }
  VSP.orderTotal = function (lines, c) {
    var s = 0;
    lines.forEach(function (l) { var p = c.products.filter(function (x) { return x.name === l.producte; })[0]; s += ((p && p.price) || 0) * l.quantitat; });
    return Math.round(s * 100) / 100;
  };
  /** Orders.checkRequest: cleaned lines and the error, or null. */
  VSP.checkOrder = function (name, lines, comment, c) {
    var clean = lines.map(function (l) {
      var p = c.products.filter(function (x) { return x.name === l.producte; })[0];
      return { producte: l.producte, talla: String(l.talla || "").trim(), quantitat: l.quantitat, text: p && p.custom ? String(l.text || "").trim() : "" };
    });
    function prod(l) { return c.products.filter(function (x) { return x.name === l.producte; })[0]; }
    var err = !String(name).trim() ? VSP.t("ord.err_name") : String(name).trim().length > 40 ? VSP.t("ord.err_name_long") :
      !clean.length ? VSP.t("ord.err_no_lines") : clean.length > 20 ? VSP.t("ord.err_too_many") :
      clean.some(function (l) { return !prod(l); }) ? VSP.t("ord.err_product") :
      clean.some(function (l) { var s = prod(l).sizes; return s.length && s.indexOf(l.talla) < 0; }) ? VSP.t("ord.err_size") :
      clean.some(function (l) { return !(l.quantitat >= 1 && l.quantitat <= 10); }) ? VSP.t("ord.err_qty") :
      clean.some(function (l) { return l.text.length > 20; }) ? VSP.t("ord.err_text") :
      String(comment).trim().length > 200 ? VSP.t("ord.err_comment") : null;
    return { lines: clean, error: err };
  };
  // ---------- 🔎 vsp-v116 WC1/WC2 (app 02.00.02 C1/C2): Club with search, the most used, and the account in one line
  VSP.fold = function (x) { return String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
  /** The [n] most used Club rows (hrefs) from the counts, most first; ties keep the page order. Pure: tested. */
  VSP.mostUsed = function (counts, hrefs, n) {
    return hrefs.filter(function (h) { return (counts[h] || 0) > 0; })
      .sort(function (a, b) { return (counts[b] - counts[a]) || (hrefs.indexOf(a) - hrefs.indexOf(b)); }).slice(0, n || 4);
  };
  function clubRows() { return [].slice.call(document.querySelectorAll('[data-tab="club"] section:not(#club-find):not(#pend-sec) a.linkrow:not(#acct-short)')); }
  VSP.renderClubTop = function () {
    var box = $("club-top"); if (!box) return;
    var rows = clubRows(), hrefs = rows.map(function (a) { return a.getAttribute("href"); });
    var top = VSP.mostUsed(VSP.storeJson("club_uses", undefined, {}) || {}, hrefs, 4);
    box.innerHTML = top.length ? '<div class="chips">' + top.map(function (h) {
      var a = rows[hrefs.indexOf(h)], b = a.querySelector("b");
      return '<a class="chip" href="' + esc(h) + '"' + (a.hasAttribute("data-href") ? ' data-href="' + esc(h) + '"' : "") + ">" + esc(b ? b.textContent.replace(/🆕/g, "").trim() : h) + "</a>";
    }).join("") + "</div>" : "";
    // WC2: approved in a team: the account in one line, the rest behind it
    var ap = VSP.member ? VSP.member.approved() : [], st = VSP.memberStatus ? VSP.memberStatus() : {}, roles = VSP.storeJson("mem_roles", undefined, {}) || {};
    var short = $("acct-short");
    if (short) {
      short.hidden = !ap.length;
      VSP.each(".acct-row", function (a) { a.hidden = ap.length > 0; });
      if (ap.length) $("acct-line").textContent = "👤 " + ap.map(function (t) {
        return VSP.teamName(t) + (roles[t] ? " · " + VSP.t(roles[t] === "jugador" ? "cl.role_player" : "cl.role_family") : "") + (st[t] ? " · " + st[t] : "");
      }).join(" · ");
    }
  };
  function initClubFind() {
    var q = $("club-q"); if (!q) return;
    q.addEventListener("input", function () {
      var w = VSP.fold(q.value).trim(), any = false;
      clubRows().forEach(function (a) { var on = !w || VSP.fold(a.textContent).indexOf(w) >= 0; a.classList.toggle("q-hide", !on); if (on && w) any = true; });
      VSP.each('[data-tab="club"] section', function (sec) {
        if (sec.id === "club-find") return;
        var rows = sec.querySelectorAll("a.linkrow");
        sec.classList.toggle("q-hide", !!w && (!rows.length || [].every.call(rows, function (a) { return a.classList.contains("q-hide") || a.hidden; })));
      });
      $("club-top").hidden = !!w;
      $("club-none").hidden = !w || any;
    });
    document.querySelector('[data-tab="club"]').addEventListener("click", function (ev) {
      var a = ev.target.closest && ev.target.closest("a.linkrow"); if (!a || a.id === "acct-short") return;
      var h = a.getAttribute("href"), c = VSP.storeJson("club_uses", undefined, {}) || {};
      c[h] = (c[h] || 0) + 1; VSP.storeJson("club_uses", c);
    });
    VSP.renderClubTop();
    VSP.on("member", VSP.renderClubTop);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initClubFind); else initClubFind();

  /** 📌 vsp-v73 «Pendent per a tu» (as the app 01.62.03): the board's reply to a comment, open kit orders. */
  VSP.renderPending = function () {
    var el = $("pending"); if (!el) return;
    var rows = [];
    if (VSP.store("fb_unread") === "1") rows.push({ e: "💬", t: VSP.t("cl.pending_reply"), h: "#comentaris" });
    campaigns().forEach(function (c) { rows.push({ e: "👕", t: VSP.t("cl.pending_order", c.title), h: "#comanda/" + c.id }); });
    // 🗳️ vsp-v116 WI4 (app 02.00.04 EN1): open polls this browser has not voted yet
    if (pollsToVote.length) rows.push({ e: "🗳️", t: VSP.tn("cl.pending_polls", pollsToVote.length) + " · " + VSP.t("cl.pending_closes", VSP.fmtDate(pollsToVote[0].slice(0, 10))), h: "enquestes/", page: true });
    $("pend-sec").hidden = !rows.length;
    el.innerHTML = rows.map(row).join("");
    // WI4: the same on Inici, only when there is something
    if ($("ipending")) { $("ipend-sec").hidden = !rows.length; $("ipending").innerHTML = rows.map(row).join(""); }
    function row(r) {
      return '<a class="linkrow" href="' + esc(r.h) + '"' + (r.page ? "" : ' data-href="' + esc(r.h) + '"') + '><span><b>' + r.e + " " + esc(r.t) + '</b></span><span aria-hidden="true">›</span></a>';
    }
  };
  /** WI4: closing times (ISO) of the open polls (club + approved teams) without this browser's vote, soonest first. */
  var pollsToVote = [];
  VSP.openPollsToVote = function (polls, votedIds, nowMs) {
    return polls.filter(function (p) { var t = Date.parse(p.tanca || ""); return !isNaN(t) && t > nowMs && Array.isArray(p.opcions) && p.opcions.length >= 2 && votedIds.indexOf(p.base) < 0; })
      .map(function (p) { return p.tanca; }).sort();
  };
  function loadPolls() {
    if (!VSP.fs || !VSP.token) return;
    VSP.token().then(function () {
      var uid = VSP.uid(), approved = (VSP.storeJson("mem_approved", undefined, []) || []).map(Number).filter(function (t) { return VSP.team(t); });
      var lists = [VSP.fs.list("enquestes").then(function (l) { return l.map(function (p) { p.base = "enquestes/" + p.id; return p; }); })]
        .concat(approved.map(function (t) {
          return VSP.fs.list("equips/" + t + "/enquestes").then(function (l) { return l.map(function (p) { p.base = "equips/" + t + "/enquestes/" + p.id; return p; }); }, function () { return []; });
        }));
      return Promise.all(lists).then(function (rs) {
        var open = [].concat.apply([], rs).filter(function (p) { var t = Date.parse(p.tanca || ""); return !isNaN(t) && t > Date.now(); });
        return Promise.all(open.map(function (p) { return VSP.fs.get(p.base + "/vots/" + uid).then(function (v) { return v ? p.base : null; }, function () { return p.base; }); }))
          .then(function (voted) { pollsToVote = VSP.openPollsToVote(open, voted.filter(Boolean), Date.now()); VSP.renderPending(); });
      });
    }).catch(function () {});
  }
  setTimeout(loadPolls, 1500);
  setInterval(function () { if (!document.hidden) VSP.renderPending(); }, 30000);
  VSP.renderOrders = function () {
    var list = campaigns();
    $("orders-sec").hidden = !list.length;
    VSP.renderPending && VSP.renderPending();
    $("orders").innerHTML = list.map(function (c) {
      return '<a class="linkrow" href="#comanda/' + esc(c.id) + '" data-href="#comanda/' + esc(c.id) + '"><span><b>🛍️ ' + esc(c.title) + '</b><span class="meta">' + esc(VSP.t("common.until", VSP.fmtDate(c.until))) + "</span></span><span aria-hidden=\"true\">›</span></a>";
    }).join("");
  };
  VSP.pages.comanda = { tab: "club", render: function (id, el, title) {
    var c = campaigns().filter(function (x) { return x.id === id; })[0];
    title(c ? c.title : VSP.t("ord.title"));
    if (!c) { el.innerHTML = '<div class="empty">' + esc(VSP.t("ord.closed")) + "</div>"; return; }
    var hasPrices = c.products.some(function (p) { return p.price != null; });
    var lines = [{ producte: c.products[0].name, talla: "", quantitat: 1, text: "" }], name = VSP.store("ord_name") || "", comment = "", existing = null, busy = false, msg = "", err = "";
    var path = function () { return "comandes/" + c.id + "/peticions/" + VSP.uid(); };
    function draw() {
      var total = VSP.orderTotal(lines, c);
      el.innerHTML = '<section>' + (c.text ? '<p style="white-space:pre-line">' + esc(c.text) + "</p>" : "") +
        '<div class="meta">' + esc(VSP.t("common.until", VSP.fmtDate(c.until, true)) + " · " + VSP.t("ord.one_per")) + "</div>" +
        (existing ? '<p class="ok">' + esc(VSP.t("ord.editing")) + "</p>" : "") +
        (msg ? '<p class="ok" role="status"><b>' + esc(msg) + "</b></p>" : "") + "</section>" +
        (c.products.some(function (x) { return x.image; }) ? '<section><div class="albums">' + c.products.map(function (x) {
          return '<div class="album">' + (x.image ? '<img alt="' + esc(x.name) + '" loading="lazy" data-thumb="' + esc(x.image) + '">' : '<span class="noimg">👕</span>') +
            "<b>" + esc(x.name) + "</b>" + '<span class="meta">' + (x.price != null ? esc(euro(x.price)) : "&nbsp;") + "</span></div>";
        }).join("") + "</div></section>" : "") +
        '<section><form class="form" id="ord-f"><label>' + esc(VSP.t("ord.name")) + '<input id="ord-name" maxlength="40" value="' + esc(name) + '"></label>' +
        '<h3 class="sub">' + esc(VSP.t("ord.lines")) + "</h3>" + lines.map(function (l, i) {
          var p = c.products.filter(function (x) { return x.name === l.producte; })[0] || c.products[0];
          return '<div class="card line"><label>' + esc(VSP.t("ord.product")) + '<select data-l="' + i + '" data-f="producte">' + c.products.map(function (x) {
            return "<option" + (x.name === l.producte ? " selected" : "") + ' value="' + esc(x.name) + '">' + esc(x.name) + (x.price != null ? " · " + esc(euro(x.price)) : "") + "</option>";
          }).join("") + "</select></label>" +
            (p.sizes.length ? "<label>" + esc(VSP.t("ord.size")) + '<select data-l="' + i + '" data-f="talla"><option value="">—</option>' + p.sizes.map(function (s) {
              return "<option" + (s === l.talla ? " selected" : "") + ' value="' + esc(s) + '">' + esc(s) + "</option>";
            }).join("") + "</select></label>" : "") +
            "<label>" + esc(VSP.t("ord.qty")) + '<input type="number" min="1" max="10" data-l="' + i + '" data-f="quantitat" value="' + l.quantitat + '"></label>' +
            (p.custom ? "<label>" + esc(VSP.t("ord.custom")) + '<input maxlength="20" data-l="' + i + '" data-f="text" value="' + esc(l.text) + '"></label>' : "") +
            (lines.length > 1 ? '<button type="button" class="linkbtn" data-rm="' + i + '">' + esc(VSP.t("ord.rm_line")) + "</button>" : "") + "</div>";
        }).join("") +
        (lines.length < 20 ? '<button type="button" class="btn ghost small" id="ord-add">＋ ' + esc(VSP.t("ord.add_line")) + "</button>" : "") +
        "<label>" + esc(VSP.t("ord.comment")) + '<textarea id="ord-comment" maxlength="200" rows="2">' + esc(comment) + "</textarea></label>" +
        (hasPrices ? "<p><b>" + esc(VSP.t("ord.total", euro(total))) + "</b></p>" : "") +
        '<div class="err" role="alert">' + esc(err) + "</div>" +
        '<div class="row"><button class="btn primary" type="submit"' + (busy ? " disabled" : "") + ">" + esc(VSP.t(existing ? "ord.update" : "ord.send")) + "</button>" +
        (existing ? '<button class="btn ghost" type="button" id="ord-del">' + esc(VSP.t("ord.withdraw")) + "</button>" : "") + "</div>" +
        '<p class="meta">' + esc(VSP.t("ord.pay_info")) + "</p></form></section>";
      loadThumbs(el);
      $("ord-name").oninput = function () { name = this.value; };
      $("ord-comment").oninput = function () { comment = this.value; };
      VSP.each("[data-l]", function (inp) {
        var ev = inp.tagName === "SELECT" ? "onchange" : "oninput";
        inp[ev] = function () {
          var l = lines[+inp.getAttribute("data-l")], f = inp.getAttribute("data-f");
          l[f] = f === "quantitat" ? parseInt(inp.value, 10) || 0 : inp.value;
          if (f === "producte") { l.talla = ""; l.text = ""; draw(); }
          else if (hasPrices && f === "quantitat") { var tb = el.querySelector("form p b"); if (tb) tb.textContent = VSP.t("ord.total", euro(VSP.orderTotal(lines, c))); }
        };
      }, el);
      VSP.each("[data-rm]", function (b) { b.onclick = function () { lines.splice(+b.getAttribute("data-rm"), 1); draw(); }; }, el);
      if ($("ord-add")) $("ord-add").onclick = function () { lines.push({ producte: c.products[0].name, talla: "", quantitat: 1, text: "" }); draw(); };
      if ($("ord-del")) $("ord-del").onclick = function () {
        if (!confirm(VSP.t("ord.withdraw_q"))) return;
        busy = true; VSP.fs.del(path()).then(function () { busy = false; existing = null; msg = VSP.t("ord.withdrawn"); draw(); },
          function (e) { busy = false; err = VSP.errText(e); draw(); });
      };
      $("ord-f").onsubmit = function (ev) {
        ev.preventDefault(); if (busy) return;
        var r = VSP.checkOrder(name, lines, comment, c);
        err = r.error || ""; msg = "";
        if (err) { draw(); return; }
        busy = true; VSP.store("ord_name", name.trim()); draw();
        VSP.token().then(function () {
          return VSP.fs.set(path(), { nom: name.trim(), linies: r.lines, comentari: comment.trim(), total: VSP.dbl(VSP.orderTotal(r.lines, c)),
            owner: VSP.uid(), created: new Date().toISOString() });
        }).then(function () {
          busy = false; existing = true;
          msg = VSP.t("ord.sent") + " " + r.lines.map(function (l) { return l.producte + (l.talla ? " " + l.talla : "") + " ×" + l.quantitat + (l.text ? " «" + l.text + "»" : ""); }).join("; ") +
            (hasPrices ? " · " + VSP.t("ord.total", euro(VSP.orderTotal(r.lines, c))) : "");
          draw();
        }, function (e) { busy = false; err = VSP.errText(e); draw(); });
      };
    }
    draw();
    VSP.token().then(function () { return VSP.fs.get(path()); }).then(function (r) {
      if (!r) return;
      existing = true; name = r.nom || name; comment = r.comentari || "";
      var ls = (r.linies || []).map(function (l) { return { producte: String(l.producte || ""), talla: String(l.talla || ""), quantitat: Number(l.quantitat) || 1, text: String(l.text || "") }; })
        .filter(function (l) { return c.products.some(function (p) { return p.name === l.producte; }); });
      if (ls.length) lines = ls;
      draw();
    }).catch(function () {});
  } };

  // ---------- propose a photo (fotos_proposades, editor/PhotoData.kt sizes)
  var MAX_SIDE = 1600, THUMB_SIDE = 360, MAX_BYTES = 550000;
  function b64size(s) { return Math.floor(s.length * 3 / 4); }
  /** Decoded with an <img>: browsers apply the photo's EXIF orientation when drawing it to a canvas. */
  function loadImage(file) { return viaImg(file); }
  function viaImg(file) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { ok(img); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error("img")); };
      img.src = url;
    });
  }
  function draw(img, max) {
    var w = img.width, h = img.height, f = Math.min(1, max / Math.max(w, h));
    var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * f)); c.height = Math.max(1, Math.round(h * f));
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  /** JPEG ≤ 1600 px and ≤ 550 KB (quality 82 → 42) + 360 px thumbnail, in base64. */
  VSP.photoData = function (file) {
    return loadImage(file).then(function (img) {
      var c = draw(img, MAX_SIDE), q = 0.82, jpeg = c.toDataURL("image/jpeg", q).split(",")[1];
      while (b64size(jpeg) > MAX_BYTES && q > 0.4) { q -= 0.1; jpeg = c.toDataURL("image/jpeg", q).split(",")[1]; }
      if (b64size(jpeg) > MAX_BYTES || jpeg.length >= 900000) return null;
      var thumb = draw(img, THUMB_SIDE).toDataURL("image/jpeg", 0.7).split(",")[1];
      if (thumb.length >= 100000) return null;
      return { jpeg: jpeg, thumb: thumb, w: c.width, h: c.height };
    }).catch(function () { return null; });
  };
  /** Only the 360 px thumbnail (JPEG quality 70, PhotoData.THUMB_SIDE) in base64, or null if it can't be
   * read or is not under 100000 characters (LostFoundRepository.thumbB64). Used by 🧦 Objectes perduts. */
  VSP.photoThumb = function (file) {
    return loadImage(file).then(function (img) {
      var thumb = draw(img, THUMB_SIDE).toDataURL("image/jpeg", 0.7).split(",")[1] || "";
      return thumb && thumb.length < 100000 ? thumb : null;
    }).catch(function () { return null; });
  };
  VSP.pages.proposa = { tab: "club", render: function (arg, el, title) {
    title(VSP.t("pp.title"));
    if (!VSP.featureOn("fotos")) { el.innerHTML = '<div class="empty">' + esc(VSP.t("pp.off")) + "</div>"; return; }
    var files = [], busy = false;
    el.innerHTML = "<section><p>" + esc(VSP.t("pp.intro")) + "</p>" +
      '<p class="muted">' + esc(VSP.t("pp.review")) + "</p>" +
      '<form class="form" id="pp-f"><label class="btn ghost filebtn">' + esc(VSP.t("pp.choose")) + '<input type="file" id="pp-files" accept="image/*" multiple></label>' +
      '<div id="pp-list" class="grid small"></div>' +
      "<label>" + esc(VSP.t("pp.team")) + '<select id="pp-team"><option value="0">' + esc(VSP.t("pp.whole_club")) + "</option>" + VSP.TEAMS.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + "</option>"; }).join("") + "</select></label>" +
      "<label>" + esc(VSP.t("pp.desc")) + '<input id="pp-text" maxlength="140"></label>' +
      "<label>" + esc(VSP.t("common.your_name_opt")) + '<input id="pp-name" maxlength="40" value="' + esc(VSP.store("pp_name") || "") + '"></label>' +
      '<label class="check"><input type="checkbox" id="pp-ok"> ' + esc(VSP.t("pp.permission")) + "</label>" +
      '<p class="meta">' + esc(VSP.t("pp.only_yours")) + "</p>" +
      '<button class="btn primary" type="submit">' + esc(VSP.t("common.send")) + '</button><div class="err" id="pp-err" role="alert"></div><div class="ok" id="pp-ok-msg" role="status"></div></form></section>' +
      '<div id="pp-answers"></div>' +   // 📷 vsp-v117 (app 02.00.03 F3/F4) what the club answered
      "<section><h2>" + esc(VSP.t("pp.mine")) + '</h2><div id="pp-mine"><div class="empty">' + esc(VSP.t("common.loading")) + "</div></div></section>";
    function showFiles() {
      if (!$("pp-list")) return;
      $("pp-list").innerHTML = files.map(function (f, i) {
        return '<span class="ph"><img alt="" src="' + URL.createObjectURL(f) + '"><button type="button" class="rm" data-rmf="' + i + '" aria-label="' + esc(VSP.t("pp.remove_photo")) + '">×</button></span>';
      }).join("");
      VSP.each("[data-rmf]", function (b) { b.onclick = function () { files.splice(+b.getAttribute("data-rmf"), 1); showFiles(); }; }, el);
    }
    $("pp-files").onchange = function () {
      Array.prototype.forEach.call(this.files || [], function (f) { if (files.length < 5 && /^image\//.test(f.type)) files.push(f); });
      this.value = ""; showFiles();
    };
    function mine() {
      if (VSP.photoAnswers) VSP.photoAnswers($("pp-answers"));
      VSP.token().then(function () {
        return VSP.fs.query({ from: [{ collectionId: "fotos_proposades" }], select: { fields: ["thumb", "text", "equip", "created", "owner"].map(function (f) { return { fieldPath: f }; }) },
          where: { fieldFilter: { field: { fieldPath: "owner" }, op: "EQUAL", value: { stringValue: VSP.uid() } } }, limit: 50 });
      }).then(function (l) {
        if (!$("pp-mine")) return;
        l.sort(function (a, b) { return String(b.created || "").localeCompare(String(a.created || "")); });
        $("pp-mine").innerHTML = l.length ? '<div class="grid small">' + l.map(function (p) {
          return '<span class="ph"><img alt="' + esc(p.text || "") + '" src="data:image/jpeg;base64,' + esc(p.thumb || "") + '"><button type="button" class="rm" data-wd="' + esc(p.id) + '" aria-label="' + esc(VSP.t("pp.withdraw")) + '">×</button></span>';
        }).join("") + "</div>" : '<div class="empty">' + esc(VSP.t("pp.none")) + "</div>";
        VSP.each("[data-wd]", function (b) {
          b.onclick = function () { if (confirm(VSP.t("pp.withdraw_q"))) VSP.fs.del("fotos_proposades/" + b.getAttribute("data-wd")).then(mine, function (e) { VSP.toast(VSP.errText(e)); }); };
        }, el);
      }, function () { if ($("pp-mine")) $("pp-mine").innerHTML = '<div class="empty">' + esc(VSP.t("common.no_conn")) + "</div>"; });
    }
    $("pp-f").onsubmit = function (ev) {
      ev.preventDefault(); if (busy) return;
      $("pp-ok-msg").textContent = "";
      if (!files.length) { $("pp-err").textContent = VSP.t("pp.err_none"); return; }
      if (!$("pp-ok").checked) { $("pp-err").textContent = VSP.t("pp.err_perm"); return; }
      $("pp-err").textContent = ""; busy = true;
      var nom = $("pp-name").value.trim().slice(0, 40), text = $("pp-text").value.trim().slice(0, 140), equip = parseInt($("pp-team").value, 10) || 0;
      VSP.store("pp_name", nom);
      var list = files.slice(), skipped = 0, i = 0;
      function next() {
        if (i >= list.length) return Promise.resolve();
        if ($("pp-ok-msg")) $("pp-ok-msg").textContent = VSP.t("pp.sending", i + 1, list.length);
        var f = list[i++];
        return VSP.photoData(f).then(function (p) {
          if (!p) { skipped++; return; }
          // at most 10 proposals waiting per browser: ids <uid>_0 … <uid>_9 (rules allow only "create",
          // so a taken slot is refused and the next one is tried)
          var doc = { jpeg: p.jpeg, thumb: p.thumb, w: p.w, h: p.h, owner: VSP.uid(), nom: nom, text: text, equip: equip, created: new Date().toISOString() };
          var trySlot = function (n) {
            if (n >= 10) { var e = new Error(VSP.t("pp.err_ten")); e.user = true; throw e; }
            return VSP.fs.set("fotos_proposades/" + VSP.uid() + "_" + n, doc).catch(function (e) { if (e && e.status === 403) return trySlot(n + 1); throw e; });
          };
          return trySlot(0);
        }).then(next);
      }
      VSP.token().then(next).then(function () {
        busy = false; files = []; showFiles();
        if (!$("pp-ok-msg")) return;
        $("pp-ok-msg").textContent = skipped === list.length ? "" : VSP.t("pp.thanks") + (skipped ? " " + VSP.tn("pp.skipped", skipped) : "");
        if (skipped === list.length) $("pp-err").textContent = VSP.t("pp.err_unreadable");
        mine();
      }, function (e) { busy = false; if (!$("pp-err")) return; $("pp-ok-msg").textContent = ""; $("pp-err").textContent = VSP.errText(e); });
    };
    mine();
  } };
})();
