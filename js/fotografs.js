/* 📸 Fotògrafs del club (app 01.72.01, community/Photographers.kt): a browser chosen by the board (fotografs/{uid},
 * like the DJs and the cameras) publishes photo albums of any team or of the whole club without being an editor.
 * It changes and deletes only its own albums (the rules check it). Photos as in the app: ≤ 1600 px, ≤ ~550 KB JPEG
 * (quality 82 → 42), thumbnail 360 px; the album is saved after every photo, so an interrupted upload loses nothing. */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc, T = function () { return VSP.t.apply(null, arguments); };
  var PHOTO = { MAX_SIDE: 1280, THUMB_SIDE: 360, MAX_BYTES: 250000 }, DAY = 24 * 3600 * 1000;   // vsp-v100: was 1600 px / 550 KB

  // ---- pure (tested)
  VSP.phScale = function (w, h, max) { var s = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; };
  VSP.phB64Bytes = function (b64) { var n = (b64 || "").length; return Math.floor(n * 3 / 4) - ((b64 || "").slice(-2) === "==" ? 2 : (b64 || "").slice(-1) === "=" ? 1 : 0); };
  /** M4 "A/B/C" with [from] renamed [to]; null when not inside (as the app's AlbumOps.renameFolder). Pure: tested. */
  VSP.phRename = function (path, from, to) {
    var a = VSP.phFolder(path).split("/").filter(Boolean), f = VSP.phFolder(from).split("/").filter(Boolean), t = VSP.phFolder(to).split("/").filter(Boolean);
    if (!f.length || a.length < f.length) return null;
    for (var i = 0; i < f.length; i++) if (a[i].toLowerCase() !== f[i].toLowerCase()) return null;
    return t.concat(a.slice(f.length)).slice(0, 5).join("/");
  };
  VSP.phFolder = function (s) { return String(s || "").split("/").map(function (x) { return x.trim().slice(0, 40); }).filter(Boolean).slice(0, 5).join("/"); };
  /** Error text (key) or null: title, date, 1..300 photos. Any team or none (= the whole club). */
  VSP.phCheck = function (meta, count) {
    if (!String(meta.titol || "").trim()) return "ph.err_title";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(meta.data || "").trim())) return "ph.err_date";
    if (count < 1) return "ph.err_none";
    if (count > 300) return "ph.err_many";
    return null;
  };
  VSP.phAlbumDoc = function (meta, photos, uid, name, now) {
    var peus = {};   // 💬 vsp-v97 (app 01.72.04) captions of the photos still in the album
    photos.forEach(function (id) { var c = String((meta.peus || {})[id] || "").trim(); if (c) peus[id] = c.slice(0, 140); });
    return { titol: String(meta.titol || "").trim().slice(0, 80), data: String(meta.data || "").trim(), equips: (meta.equips || []).map(Number),
      fotos: photos.slice(), portada: photos[0] || "", carpeta: VSP.phFolder(meta.carpeta), autor: uid, autorNom: String(name || "").slice(0, 60), created: now, peus: peus,
      // 🔁 / 📷 vsp-v99 (app 01.73.01): hashes of the photos (repeated ones) and the match of the album, kept as they were
      hashes: window.VSPHash ? VSPHash.keep(meta.hashes || {}, photos) : {}, partit: String(meta.partit || "") };
  };

  // ---- is this browser a photographer? (once a day, and when the page opens)
  function cached() { return VSP.storeJson("photographer", undefined, null) || {}; }
  VSP.isPhotographer = function () { return cached().is === true; };
  VSP.checkPhotographer = function (force) {
    var c = cached();
    if (!force && c.at && Date.now() - c.at < DAY) return Promise.resolve(c.is === true);
    return VSP.token().then(function () { return VSP.fs.get("fotografs/" + VSP.uid()); }).then(function (d) {
      VSP.storeJson("photographer", { is: !!d, nom: d ? String(d.nom || "") : "", at: Date.now() });
      showTile();
      return !!d;
    }, function () { return c.is === true; });
  };
  function showTile() { var t = $("ph-tile"); if (t) t.hidden = !VSP.isPhotographer(); }

  // ---- photos
  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return createImageBitmap(file); }).catch(viaImg);
    }
    return viaImg();
    function viaImg() {
      return new Promise(function (ok, ko) {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () { ok(img); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); };
        img.onerror = function () { URL.revokeObjectURL(url); ko(new Error("READ")); };
        img.src = url;
      });
    }
  }
  function jpegOf(src, w, h, q) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
    return c.toDataURL("image/jpeg", q).split(",")[1] || "";
  }
  function photoFrom(file) {
    return decode(file).then(function (bmp) {
      var w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
      if (!w0 || !h0) return null;
      var d = VSP.phScale(w0, h0, PHOTO.MAX_SIDE), q = 82, jpeg = jpegOf(bmp, d[0], d[1], q / 100);
      while (VSP.phB64Bytes(jpeg) > PHOTO.MAX_BYTES && q > 40) { q -= 10; jpeg = jpegOf(bmp, d[0], d[1], q / 100); }
      if (!jpeg || VSP.phB64Bytes(jpeg) > PHOTO.MAX_BYTES) return null;
      var td = VSP.phScale(d[0], d[1], PHOTO.THUMB_SIDE), thumb = jpegOf(bmp, td[0], td[1], 0.7);
      var hash = window.VSPHash ? VSPHash.ofSource(bmp, td[0], td[1]) : null;
      if (bmp.close) bmp.close();
      return { jpeg: jpeg, thumb: thumb, w: d[0], h: d[1], hash: hash };
    }).catch(function () { return null; });
  }
  function series(items, fn) { return items.reduce(function (p, x, i) { return p.then(function () { return fn(x, i); }); }, Promise.resolve()); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  // 📉 vsp-v99: each thumbnail is read once per visit (the form is drawn again on every tap: it read them all again)
  var thumbMem = {};
  function thumbInto(img, id) {
    if (thumbMem[id]) { thumbMem[id].then(function (src) { if (src) img.src = src; }); return; }
    thumbMem[id] = VSP.fs.get("fotos/" + encodeURIComponent(id), "?mask.fieldPaths=thumb").then(function (d) { return d && d.thumb ? "data:image/jpeg;base64," + d.thumb : null; }, function () { delete thumbMem[id]; return null; });
    thumbMem[id].then(function (src) { if (src) img.src = src; });
  }

  // ---- 📸 the page: my albums and the album form
  VSP.pages["puja-fotos"] = { tab: "club", render: function (arg, el, title) {
    title(T("ph.title"));
    var mine = null, editing = null, form = null, busy = false, msg = "", err = "", renaming = false, moving = false;
    /** Every folder path of my albums ("A", "A/B"…). */
    function folders() {
      var seen = {}, out = [];
      (mine || []).forEach(function (a) {
        var parts = VSP.phFolder(a.carpeta).split("/").filter(Boolean);
        for (var i = 1; i <= parts.length; i++) { var k = parts.slice(0, i).join("/"); if (!seen[k.toLowerCase()]) { seen[k.toLowerCase()] = 1; out.push(k); } }
      });
      return out.sort();
    }
    function bump() { VSP.fs.set("canvis/contingut", { t: Date.now(), autor: VSP.uid() }).catch(function () {}); }
    function docOf(a, ids, peus, carpeta) {
      return VSP.phAlbumDoc({ titol: a.titol, data: a.data, equips: a.equips || [], carpeta: carpeta === undefined ? a.carpeta : carpeta, peus: peus || a.peus || {},
        hashes: a.hashes || {}, partit: a.partit || "" },
        ids, VSP.uid(), cached().nom || "", new Date().toISOString());
    }
    /** M4: [from] becomes [to] in every album of mine (a folder and what is inside it). */
    function renameFolder(from, to) {
      if (!to || to === from) return;
      var list = (mine || []).map(function (a) { return { a: a, p: VSP.phRename(a.carpeta, from, to) }; }).filter(function (x) { return x.p !== null; });
      busy = true; msg = T("ph.saving"); draw();
      series(list, function (x) { return VSP.fs.set("albums/" + x.a.id, docOf(x.a, x.a.fotos || [], null, x.p)); }).then(function () {
        bump(); busy = false; renaming = false; msg = T("ph.rf_done", list.length); return load().then(draw);
      }, function (e) { busy = false; err = VSP.errText ? VSP.errText(e) : String(e.message || e); draw(); });
    }
    /** M2: the picked photos to another album of mine (or a new one): copied (a photo can't change) and the old ones deleted. */
    function movePhotos(from, ids, target, title) {
      var uid = VSP.uid(), tMeta = target || { titol: title, data: from.data, equips: from.equips || [], carpeta: from.carpeta || "", peus: {} };
      var tIds = target ? (target.fotos || []).slice() : [], tCaps = Object.assign({}, (target && target.peus) || {}), tid = target ? target.id : null;
      var fCaps = from.peus || {}, moved = [];
      var fH = from.hashes || {}; tMeta = Object.assign({}, tMeta, { hashes: Object.assign({}, tMeta.hashes || {}) });
      function saveT() {
        var d = docOf(tMeta, tIds, tCaps);
        return tid ? VSP.fs.set("albums/" + tid, d) : VSP.fs.add("albums", d).then(function (n) { tid = n; });
      }
      return saveT().then(function () {
        return series(ids, function (id, k) {
          msg = T("ph.moving", k + 1, ids.length); draw();
          return VSP.fs.get("fotos/" + encodeURIComponent(id)).then(function (p) {
            return VSP.fs.add("fotos", { album: tid, equips: (tMeta.equips || []).map(Number), jpeg: p.jpeg, thumb: p.thumb, w: p.w, h: p.h, autor: uid });
          }).then(function (nid) { tIds.push(nid); if (fCaps[id]) tCaps[nid] = fCaps[id]; if (fH[id]) tMeta.hashes[nid] = fH[id]; moved.push(id); return saveT(); });
        });
      }).then(function () {
        var left = (from.fotos || []).filter(function (id) { return moved.indexOf(id) < 0; });
        return left.length ? VSP.fs.set("albums/" + from.id, docOf(from, left)) : VSP.fs.del("albums/" + from.id);
      }).then(function () { return series(moved, function (id) { return VSP.fs.del("fotos/" + id).catch(function () {}); }); })
        .then(function () { bump(); return moved.length; });
    }
    function load() {
      return VSP.fs.query({ from: [{ collectionId: "albums" }], where: { fieldFilter: { field: { fieldPath: "autor" }, op: "EQUAL", value: { stringValue: VSP.uid() } } }, limit: 200 })
        .then(function (l) { mine = l.sort(function (a, b) { return String(a.data || "") < String(b.data || "") ? 1 : -1; }); }, function (e) { mine = mine || []; err = VSP.errText ? VSP.errText(e) : String(e.message || e); });
    }
    function chipsHtml() {
      var club = '<button type="button" class="chip' + (form.teams.length ? "" : " on") + '" data-pt="0" aria-pressed="' + !form.teams.length + '">🏛️ ' + esc(T("gal.whole_club")) + "</button>";
      return club + VSP.TEAM_ORDER.map(function (t) {
        var on = form.teams.indexOf(t) >= 0;
        return '<button type="button" class="chip' + (on ? " on" : "") + '" data-pt="' + t + '" aria-pressed="' + on + '">' + esc(VSP.teamName(t)) + "</button>";
      }).join("");
    }
    function draw() {
      if (!VSP.isPhotographer()) { el.innerHTML = '<section><p class="muted">' + esc(T("ph.not")) + "</p></section>"; return; }
      if (form) return drawForm();
      el.innerHTML = '<section><p class="muted" style="margin-top:0">' + esc(T("ph.intro")) + "</p>" +
        (msg ? '<p class="ok" role="status">' + esc(msg) + "</p>" : "") + (err ? '<p class="err" role="alert">' + esc(err) + "</p>" : "") +
        '<div class="row" style="flex-wrap:wrap;gap:6px"><button type="button" class="btn primary" id="ph-new">📷 ' + esc(T("ph.new")) + "</button>" +
        (folders().length ? '<button type="button" class="btn ghost" id="ph-rf">🗂️ ' + esc(T("ph.rf")) + "</button>" : "") + "</div>" +
        (renaming ? '<div class="form" style="margin-top:8px"><label>' + esc(T("ph.f_folder")) + '<select id="ph-rf-from">' + folders().map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + "</option>"; }).join("") + "</select></label>" +
          "<label>" + esc(T("ph.rf_new")) + '<input id="ph-rf-to" maxlength="200" value="' + esc(folders()[0] || "") + '"></label>' +
          '<div class="row"><button type="button" class="btn primary small" id="ph-rf-go">' + esc(T("ph.rf")) + '</button><button type="button" class="btn ghost small" id="ph-rf-x">' + esc(T("common.cancel")) + "</button></div></div>" : "") + "</section>" +
        "<section><h2>" + esc(T("ph.mine")) + "</h2>" + (mine === null ? '<div class="empty">' + esc(T("common.loading")) + "</div>"
          : mine.length ? mine.map(function (a, i) {
            var n = (a.fotos || []).length;
            return '<div class="row between ph-row"><span class="row">' + (a.portada ? '<img alt="" width="56" height="56" style="object-fit:cover;border-radius:8px" data-phthumb="' + esc(a.portada) + '">' : "") +
              "<span><b>" + esc(a.titol) + '</b><br><span class="meta">' + esc([a.data, VSP.tn("gal.photos", n), (a.equips || []).length ? a.equips.map(function (t) { return VSP.teamName(Number(t)); }).join(", ") : T("gal.whole_club")].filter(Boolean).join(" · ")) +
              '</span></span></span><span><button type="button" class="btn ghost small" data-pe="' + i + '">✏️</button> <button type="button" class="btn ghost small" data-pd="' + i + '" aria-label="' + esc(T("ph.delete")) + '">🗑️</button></span></div>';
          }).join("") : '<p class="muted">' + esc(T("ph.none")) + "</p>") + "</section>";
      Array.prototype.forEach.call(el.querySelectorAll("img[data-phthumb]"), function (img) { thumbInto(img, img.getAttribute("data-phthumb")); });
      $("ph-new").onclick = function () { open(null); };
      if ($("ph-rf")) $("ph-rf").onclick = function () { renaming = !renaming; draw(); };
      if ($("ph-rf-x")) $("ph-rf-x").onclick = function () { renaming = false; draw(); };
      if ($("ph-rf-from")) $("ph-rf-from").onchange = function () { $("ph-rf-to").value = this.value; };
      if ($("ph-rf-go")) $("ph-rf-go").onclick = function () { renameFolder($("ph-rf-from").value, $("ph-rf-to").value.trim()); };
      VSP.each("[data-pe]", function (b) { b.onclick = function () { open(mine[+b.getAttribute("data-pe")]); }; }, el);
      VSP.each("[data-pd]", function (b) { b.onclick = function () { remove(mine[+b.getAttribute("data-pd")]); }; }, el);
    }
    function open(a) {
      editing = a; msg = ""; err = "";
      form = { titol: a ? a.titol : "", data: a ? a.data : today(), carpeta: a ? (a.carpeta || "") : "", teams: a ? (a.equips || []).map(Number) : [],
        keep: a ? (a.fotos || []).slice() : [], removed: [], add: [], reading: 0, sel: [], peus: Object.assign({}, (a && a.peus) || {}) };
      draw();
    }
    /** 🔁 the new photos that look already uploaded (in my albums) or picked twice: {index: album title or ""}. */
    function repeatedNow() {
      if (!window.VSPHash || !form || !form.add.length) return {};
      return VSPHash.repeated(form.add.map(function (ph) { return ph.hash || null; }), VSPHash.known((mine || []).concat(editing ? [editing] : [])));
    }
    function dupNote(rep) {
      var keys = Object.keys(rep); if (!keys.length) return "";
      var where = keys.map(function (k) { return rep[k]; }).filter(function (t, i, a) { return t && a.indexOf(t) === i; }).slice(0, 3);
      return '<div class="card" role="status" style="border-left:4px solid #e65100;margin:6px 0"><b>⚠️ ' + esc(T(keys.length === 1 ? "ph.dup_one" : "ph.dup_n", keys.length)) + "</b>" +
        where.map(function (t) { return '<br><span class="meta">• ' + esc(T("ph.dup_in", t)) + "</span>"; }).join("") +
        (keys.some(function (k) { return rep[k] === ""; }) ? '<br><span class="meta">• ' + esc(T("ph.dup_twice")) + "</span>" : "") +
        '<br><button type="button" class="btn ghost small" id="pf-dup-x">' + esc(T("ph.dup_remove")) + "</button></div>";
    }
    function drawForm() {
      var rep = repeatedNow();
      el.innerHTML = '<section><h2>' + esc(T(editing ? "ph.edit" : "ph.new")) + '</h2><div class="form">' +
        "<label>" + esc(T("ph.f_title")) + '<input id="pf-t" maxlength="80" value="' + esc(form.titol) + '"></label>' +
        "<label>" + esc(T("ph.f_date")) + '<input id="pf-d" type="date" value="' + esc(form.data) + '"></label>' +
        "<label>" + esc(T("ph.f_folder")) + '<input id="pf-c" maxlength="120" placeholder="Lliga 2026-27/Jornada 3" value="' + esc(form.carpeta) + '"></label>' +
        '<p class="step">' + esc(T("ph.f_teams")) + '</p><div class="chips" id="pf-teams" role="group">' + chipsHtml() + "</div>" +
        (form.keep.length ? '<p class="step">' + esc(T("ph.f_pick")) + '</p><div class="ph-grid">' + form.keep.map(function (id, i) {
          var gone = form.removed.indexOf(id) >= 0, on = form.sel.indexOf(id) >= 0;
          return '<button type="button" data-px="' + esc(id) + '" aria-pressed="' + on + '" style="position:relative;' + (gone ? "opacity:.3;" : "") + (on ? "outline:3px solid var(--brand);" : "") + '"><img alt="" width="72" height="72" style="object-fit:cover" data-phthumb="' + esc(id) + '">' +
            (i === 0 && !gone ? '<span style="position:absolute;top:2px;left:2px">⭐</span>' : "") + (form.peus[id] ? '<span style="position:absolute;bottom:2px;left:2px">💬</span>' : "") + "</button>";
        }).join("") + '</div><div class="row" id="pf-sel" style="flex-wrap:wrap;gap:6px;margin-top:6px">' + (form.sel.length
          ? '<button type="button" class="btn ghost small" data-ps="front">⭐ ' + esc(T("ph.s_front")) + "</button>" +
            (form.sel.length === 1 ? '<button type="button" class="btn ghost small" data-ps="left">◀</button><button type="button" class="btn ghost small" data-ps="right">▶</button><button type="button" class="btn ghost small" data-ps="cap">💬 ' + esc(T("ph.s_caption")) + "</button>" : "") +
            '<button type="button" class="btn ghost small" data-ps="rm">🗑️ ' + esc(T("ph.s_remove", form.sel.length)) + "</button>" +
            (editing ? '<button type="button" class="btn ghost small" data-ps="move">📦 ' + esc(T("ph.s_move", form.sel.length)) + "</button>" : "") +
            '<button type="button" class="btn ghost small" data-ps="none">' + esc(T("ph.s_none")) + "</button>"
          : '<button type="button" class="btn ghost small" data-ps="all">' + esc(T("ph.s_all")) + "</button>") + "</div>" +
          (moving ? '<div class="form" style="margin-top:6px"><label>' + esc(T("ph.mv_to")) + '<select id="pf-mv-to"><option value="">➕ ' + esc(T("ph.mv_new")) + "</option>" +
            (mine || []).filter(function (x) { return !editing || x.id !== editing.id; }).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc((x.data || "") + " · " + (x.titol || "")) + "</option>"; }).join("") +
            '</select></label><input id="pf-mv-title" maxlength="80" placeholder="' + esc(T("ph.f_title")) + '">' +
            '<div class="row"><button type="button" class="btn primary small" id="pf-mv-go">📦 ' + esc(T("ph.mv_go")) + '</button><button type="button" class="btn ghost small" id="pf-mv-x">' + esc(T("common.cancel")) + "</button></div></div>" : "") : "") +
        '<label class="btn ghost small" style="margin-top:10px;display:inline-block">📷 ' + esc(T("ph.f_add")) + '<input type="file" id="pf-files" accept="image/*" multiple class="sr"></label>' +
        (form.reading ? '<p class="meta">' + esc(T("ph.reading", form.reading)) + "</p>" : "") +
        (form.add.length ? '<p class="meta">' + esc(T("ph.f_new", form.add.length)) + '</p>' + dupNote(rep) + '<div class="ph-grid">' + form.add.map(function (ph, i) {
          return '<button type="button" data-pn="' + i + '" aria-label="' + esc(T("ph.f_remove")) + '"' + (rep[i] !== undefined ? ' style="outline:3px solid #e65100"' : "") + '><img alt="" width="72" height="72" style="object-fit:cover" src="data:image/jpeg;base64,' + ph.thumb + '"></button>';
        }).join("") + "</div>" : "") +
        (err ? '<p class="err" role="alert">' + esc(err) + "</p>" : "") + (msg ? '<p class="meta" role="status">' + esc(msg) + "</p>" : "") +
        '<div class="row" style="margin-top:12px"><button type="button" class="btn primary" id="pf-go"' + (busy || form.reading ? " disabled" : "") + ">" + esc(T("ph.publish")) + "</button>" +
        '<button type="button" class="btn ghost" id="pf-x"' + (busy ? " disabled" : "") + ">" + esc(T("common.cancel")) + "</button></div></div></section>";
      Array.prototype.forEach.call(el.querySelectorAll("img[data-phthumb]"), function (img) { thumbInto(img, img.getAttribute("data-phthumb")); });
      function keepFields() { form.titol = $("pf-t").value; form.data = $("pf-d").value; form.carpeta = $("pf-c").value; }
      $("pf-teams").onclick = function (ev) {
        var b = ev.target.closest("button[data-pt]"); if (!b) return;
        keepFields();
        var t = Number(b.getAttribute("data-pt")), i = form.teams.indexOf(t);
        if (t === 0) form.teams = []; else if (i >= 0) form.teams.splice(i, 1); else form.teams.push(t);
        draw();
      };
      VSP.each("[data-px]", function (b) {
        b.onclick = function () {
          keepFields();
          var id = b.getAttribute("data-px"), r = form.removed.indexOf(id), i = form.sel.indexOf(id);
          if (r >= 0) form.removed.splice(r, 1); else if (i >= 0) form.sel.splice(i, 1); else form.sel.push(id);
          draw();
        };
      }, el);
      // 🗂️ M1 order and cover · M3 several at once · M5 captions
      if ($("pf-sel")) $("pf-sel").onclick = function (ev) {
        var b = ev.target.closest("button[data-ps]"); if (!b) return;
        keepFields();
        var a = b.getAttribute("data-ps"), sel = form.sel, keep = form.keep;
        if (a === "all") form.sel = keep.filter(function (id) { return form.removed.indexOf(id) < 0; });
        else if (a === "none") form.sel = [];
        else if (a === "front") form.keep = keep.filter(function (id) { return sel.indexOf(id) >= 0; }).concat(keep.filter(function (id) { return sel.indexOf(id) < 0; }));
        else if (a === "left" || a === "right") { var i = keep.indexOf(sel[0]), j = Math.max(0, Math.min(keep.length - 1, i + (a === "left" ? -1 : 1))); if (i >= 0 && i !== j) { keep.splice(i, 1); keep.splice(j, 0, sel[0]); } }
        else if (a === "cap") { var t = prompt(T("ph.s_caption_q"), form.peus[sel[0]] || ""); if (t !== null) { t = t.trim().slice(0, 140); if (t) form.peus[sel[0]] = t; else delete form.peus[sel[0]]; } }
        else if (a === "rm") { sel.forEach(function (id) { if (form.removed.indexOf(id) < 0) form.removed.push(id); }); form.sel = []; }
        else if (a === "move") moving = true;
        draw();
      };
      if ($("pf-dup-x")) $("pf-dup-x").onclick = function () {
        keepFields();
        form.add = form.add.filter(function (_, i) { return rep[i] === undefined; }); draw();
      };
      VSP.each("[data-pn]", function (b) { b.onclick = function () { keepFields(); form.add.splice(+b.getAttribute("data-pn"), 1); draw(); }; }, el);
      $("pf-files").onchange = function () {
        keepFields();
        var files = Array.prototype.slice.call(this.files || []).slice(0, 300);
        form.reading = files.length; err = ""; draw();
        var skipped = 0;
        series(files, function (f) {
          return photoFrom(f).then(function (ph) { if (ph) form.add.push(ph); else skipped++; form.reading--; if (form) draw(); });
        }).then(function () { form.reading = 0; if (skipped) err = T("ph.skipped", skipped); draw(); });
      };
      $("pf-x").onclick = function () { form = null; editing = null; moving = false; draw(); };
      if ($("pf-mv-to")) $("pf-mv-to").onchange = function () { $("pf-mv-title").hidden = !!this.value; };
      if ($("pf-mv-x")) $("pf-mv-x").onclick = function () { moving = false; draw(); };
      if ($("pf-mv-go")) $("pf-mv-go").onclick = function () {
        var v = $("pf-mv-to").value, target = (mine || []).filter(function (x) { return x.id === v; })[0] || null, title = $("pf-mv-title").value.trim();
        if (!target && !title) { err = T("ph.err_title"); draw(); return; }
        busy = true; err = ""; draw();
        movePhotos(editing, form.sel.slice(), target, title).then(function (n) {
          busy = false; moving = false; form = null; editing = null; msg = T("ph.moved", n); return load().then(draw);
        }, function (e) { busy = false; err = VSP.errText ? VSP.errText(e) : String(e.message || e); draw(); });
      };
      $("pf-go").onclick = function () { keepFields(); publish(); };
    }
    function publish() {
      if (busy) return;
      var meta = { titol: form.titol, data: form.data, carpeta: form.carpeta, equips: form.teams.slice(), peus: form.peus,
        hashes: Object.assign({}, (editing && editing.hashes) || {}), partit: (editing && editing.partit) || "" };
      var keep = form.keep.filter(function (id) { return form.removed.indexOf(id) < 0; }), add = form.add.slice(), removed = form.removed.slice();
      var e = VSP.phCheck(meta, keep.length + add.length);
      if (e) { err = T(e); draw(); return; }
      var ids = keep.slice(), id = editing ? editing.id : null, name = cached().nom || "", uid = VSP.uid();
      if (add.length && window.VSPQuota && !form.quotaOk) {   // 🚫 vsp-v100 reserve limit of the gallery
        busy = true; msg = T("ph.saving"); draw();
        Promise.all([VSP.fs.get("config/galeria"), VSP.fs.count("fotos").catch(function () { return null; })]).then(function (r) {
          var v = VSPQuota.verdict(VSPQuota.fromConfig(r[0], r[1]), add.length);
          busy = false; msg = "";
          if (v) { err = T(v.key).replace("{0}", v.args[0]).replace("{1}", v.args[1]).replace("{2}", v.args[2]); draw(); return; }
          form.quotaOk = true; publish();
        }, function () { busy = false; form.quotaOk = true; publish(); });
        return;
      }
      function save() {
        var data = VSP.phAlbumDoc(meta, ids, uid, name, new Date().toISOString());
        if (id) return VSP.fs.set("albums/" + id, data);
        return VSP.fs.add("albums", data).then(function (nid) { id = nid; });
      }
      busy = true; err = ""; msg = T("ph.saving"); draw();
      save().then(function () {
        return series(add, function (ph, i) {
          msg = T("ph.uploading", i + 1, add.length); draw();
          return VSP.fs.add("fotos", { album: id, equips: meta.equips.map(Number), jpeg: ph.jpeg, thumb: ph.thumb, w: ph.w, h: ph.h, autor: uid })
            .then(function (pid) { ids.push(pid); if (ph.hash) meta.hashes[pid] = ph.hash; return save(); });
        });
      }).then(function () {
        return series(removed, function (pid) { return VSP.fs.del("fotos/" + pid).catch(function () {}); });
      }).then(function () {
        // the other phones read the gallery again at once (rules: photographers may mark it since 01.72.04)
        VSP.fs.set("canvis/contingut", { t: Date.now(), autor: uid }).catch(function () {});
        busy = false; form = null; editing = null; msg = T("ph.published"); VSP.toast && VSP.toast(T("ph.published"));
        return load().then(draw);
      }, function (e2) {
        busy = false; msg = ""; err = (VSP.errText ? VSP.errText(e2) : String(e2.message || e2)) + (ids.length > keep.length ? " " + T("ph.partial", ids.length - keep.length) : ""); draw();
      });
    }
    function remove(a) {
      if (!a || !confirm(T("ph.delete_q", a.titol, (a.fotos || []).length))) return;
      series(a.fotos || [], function (pid) { return VSP.fs.del("fotos/" + pid).catch(function () {}); })
        .then(function () { return VSP.fs.del("albums/" + a.id); })
        .then(function () { msg = T("ph.deleted"); return load().then(draw); }, function (e) { err = VSP.errText ? VSP.errText(e) : String(e.message || e); draw(); });
    }
    draw();
    VSP.checkPhotographer(true).then(function () { return VSP.isPhotographer() ? load() : null; }).then(draw);
  } };

  function start() { showTile(); if (VSP.uid()) VSP.checkPhotographer(false); }
  window.addEventListener("hashchange", showTile);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else setTimeout(start, 0);
})();
