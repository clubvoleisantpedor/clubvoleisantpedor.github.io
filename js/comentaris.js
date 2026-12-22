/* 💬 Explica'ns què en penses (#comentaris, Club tab › Ajuda): the web side of the app's comments
 * (community/Feedback.kt, FeedbackScreens.kt). Same document and limits as docs/firestore.rules:
 *  - comentaris/<uid>_0 … <uid>_4 with this browser's anonymous session (create only: a taken slot is
 *    refused with 403 and the next one is tried), optional screenshot (JPEG base64 < 400000), `pl`
 *    "web"/"iphone", `v` = web version, `caduca` = now + 180 days;
 *  - the sender reads its own slots back (rules: get <uid>_[0-4]) to see the board's answer
 *    (resposta, respostaNom, respostaQuan);
 *  - a light check (at most every 6 h, only if this browser sent something) marks the Club link 🆕
 *    and shows a toast when the board has answered.
 * Pure helpers in VSP.feedback (tested by tools/webtests). */
(function () {
  "use strict";
  var VSP = window.VSP, esc = VSP.esc, $ = VSP.$;

  var L = VSP.feedback = {
    /** ✍️ who is writing, for the board: «Anna · família de Laia (Cadet Femení N)» (like the app's FeedbackLogic.whoAmI). Pure. */
    whoAmI: function (name, roles, players, approved, teamName, familyOf) {
      var base = String(name || "").trim(), ids = Object.keys(roles || {}).map(Number);
      var team = approved.filter(function (t) { return ids.indexOf(t) >= 0; }).concat(ids)[0];
      var who = "";
      if (team !== undefined) {
        var label = teamName(team) || "", kids = ((players || {})[team] || []).filter(function (k) { return String(k).trim(); });
        if (roles[team] === "familia" && kids.length) who = familyOf.replace("%s", kids.join(", ")) + (label ? " (" + label + ")" : "");
        else who = label;
      }
      var out = !base ? who : (!who ? base : base + " · " + who);
      return out.slice(0, 60).trim();
    },
    defaultName: function () {
      var saved = VSP.store("fb_name");
      if (saved) return saved;
      var M = VSP.member;
      if (!M) return "";
      return L.whoAmI(M.name(), M.roles(), M.players(), M.approved(), function (t) { var x = VSP.team(t); return x && x.name; }, VSP.t("fb.family_of"));
    },
    COLLECTION: "comentaris", MIN_TEXT: 3, MAX_TEXT: 1500, MAX_NAME: 60, MAX_SLOTS: 5, KEEP_DAYS: 180,
    MAX_IMAGE: 380000, CHECK_MS: 6 * 3600000,
    FIELDS: ["text", "nom", "foto", "v", "pl", "creat", "resposta", "respostaNom", "respostaQuan", "estat", "estatV"],
    // 🏷️ vsp-v116 WC7 (app 02.00.03 Q1): what it is, as the first character of the text (no new field)
    KINDS: ["🐞", "💡", "❓"],
    kindOf: function (text) { var t = String(text || "").replace(/^\s+/, ""); return L.KINDS.filter(function (k) { return t.indexOf(k) === 0; })[0] || null; },
    withKind: function (kind, text) { return !kind || L.kindOf(text) ? String(text || "").trim() : kind + " " + String(text || "").trim(); },
    /** 📌 Q2: «📥 Rebut», «🔧 Ho mirem», «✅ Fet a la 02.00.05» (or nothing). */
    stateText: function (c) {
      return c.estat === "fet" ? (c.estatV ? VSP.t("fb.st_done_in", c.estatV) : VSP.t("fb.st_done")) : c.estat === "mirem" ? VSP.t("fb.st_looking") : c.estat === "rebut" ? VSP.t("fb.st_received") : "";
    },
    slotPath: function (uid, n) { return L.COLLECTION + "/" + uid + "_" + n; },
    slotPaths: function (uid) { var o = []; for (var n = 0; n < L.MAX_SLOTS; n++) o.push(L.slotPath(uid, n)); return o; },
    /** null when fine, else the i18n key of the error (FeedbackLogic.validate). */
    validate: function (text) {
      var t = String(text || "").trim();
      if (t.length < L.MIN_TEXT) return "fb.err_short";
      if (t.length > L.MAX_TEXT) return "fb.err_long";
      return null;
    },
    /** "iphone" on iPhone/iPad, else "web" (rules: pl in android, iphone, web). */
    platform: function (ua) { return /iPhone|iPad|iPod/i.test(String(ua || "")) ? "iphone" : "web"; },
    /** Short browser description for the board ("iPhone · Safari", "Android · Chrome", "Windows · Firefox"). */
    model: function (ua) {
      ua = String(ua || "");
      var os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
        : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
      var br = /Edg\//.test(ua) ? "Edge" : /(OPR|Opera)\//.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox"
        : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
      return [os, br].filter(Boolean).join(" · ").slice(0, 60) || "Web";
    },
    /** The document to create (only keys the rules accept; no `sdk` on the web). */
    doc: function (text, nom, img, version, ua, nowMs) {
      var d = { text: String(text || "").trim().slice(0, L.MAX_TEXT) };
      var n = String(nom || "").trim().slice(0, L.MAX_NAME);
      if (n) d.nom = n;
      if (img && img.length <= L.MAX_IMAGE) { d.img = img; d.foto = true; }
      d.v = String(version || "web").slice(0, 20);
      d.model = L.model(ua);
      d.pl = L.platform(ua);
      d.creat = new Date(nowMs).toISOString();
      d.caduca = VSP.ts(new Date(nowMs + L.KEEP_DAYS * 86400000).toISOString());
      return d;
    },
    /** Writes [data] in the first free slot with set(path, data); all taken -> error with .full. */
    send: function (set, uid, data) {
      function attempt(n) {
        if (n >= L.MAX_SLOTS) { var e = new Error("full"); e.full = true; return Promise.reject(e); }
        return set(L.slotPath(uid, n), data).then(function () { return uid + "_" + n; },
          function (e) { if (e && e.status === 403) return attempt(n + 1); throw e; });
      }
      return attempt(0);
    },
    sorted: function (list) { return list.slice().sort(function (a, b) { return String(b.creat || "").localeCompare(String(a.creat || "")); }); },
    replyKey: function (c) { return c.id + "@" + (c.respostaQuan || ""); },
    // 😀 01.60.02 «Com va l'app?» (same as the app's AppRatingLogic): two weeks after the first visit, once;
    // «Ara no» asks again two weeks later, only once more. state: 0 never asked, 1 «Ara no» once, 2 done
    RATE_AFTER_MS: 14 * 24 * 3600 * 1000,
    FACES: ["😣", "🙁", "😐", "🙂", "😍"],
    rateDue: function (firstMs, nowMs, state, laterMs) {
      if (!firstMs) return false;
      if (state === 0) return nowMs - firstMs >= L.RATE_AFTER_MS;
      if (state === 1) return nowMs - laterMs >= L.RATE_AFTER_MS;
      return false;
    },
    rateText: function (stars, comment) {
      var c = String(comment || "").trim().slice(0, L.MAX_TEXT - 12), n = Math.min(5, Math.max(1, stars | 0));
      return "⭐ " + n + "/5" + (c ? " · " + c : "");
    },
    stars: function (text) { var m = /^⭐ ([1-5])\/5(?: · |$)/.exec(String(text || "").trim()); return m ? +m[1] : null; },
    /** Comments with an answer not seen yet ([told] = list of replyKey). */
    newReplies: function (mine, told) {
      return mine.filter(function (c) { return String(c.resposta || "").trim() && (told || []).indexOf(L.replyKey(c)) < 0; });
    }
  };

  /** This browser's comments with the answers (newest first). */
  function mine() {
    return VSP.token().then(function () { return VSP.fs.batchGet(L.slotPaths(VSP.uid()), L.FIELDS); }).then(L.sorted);
  }
  function markSeen(list) {
    var told = VSP.storeJson("fb_told", undefined, []);
    list.forEach(function (c) { if (String(c.resposta || "").trim() && told.indexOf(L.replyKey(c)) < 0) told.push(L.replyKey(c)); });
    VSP.storeJson("fb_told", told.slice(-30));
    VSP.store("fb_unread", null);
    badge(false);
    if (VSP.renderPending) VSP.renderPending();
  }
  function badge(on) {
    var b = $("fb-new"); if (b) b.hidden = !on;
  }

  /** Screenshot -> JPEG base64 under MAX_IMAGE (longest side 1280 px, then smaller / lower quality), or null. */
  function shot(file) {
    return new Promise(function (ok) {
      if (!file || !/^image\//.test(file.type)) { ok(null); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var sides = [1280, 1024, 800, 640], out = null;
        for (var i = 0; i < sides.length && !out; i++) {
          var s = Math.min(1, sides[i] / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          for (var q = 0.8; q >= 0.45 && !out; q -= 0.15) {
            var b64 = c.toDataURL("image/jpeg", q).split(",")[1] || "";
            if (b64 && b64.length <= L.MAX_IMAGE) out = b64;
          }
        }
        ok(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ok(null); };
      img.src = url;
    });
  }

  function listHtml(list) {
    if (!list.length) return '<div class="empty">' + esc(VSP.t("fb.mine_none")) + "</div>";
    return list.map(function (c) {
      var rep = String(c.resposta || "").trim();
      var st = L.stateText(c);
      return '<div class="card"><div class="meta">' + esc(VSP.shortDate(c.creat) + (c.foto ? " · 📷" : "")) + (st ? ' · <span class="fb-st fb-' + esc(c.estat) + '">' + esc(st) + "</span>" : "") + "</div>" +
        '<p style="white-space:pre-wrap">' + esc(c.text || "") + "</p>" +
        (rep ? '<div class="card soft"><b>💬 ' + esc(VSP.t("fb.reply_from", c.respostaNom || VSP.t("fb.board"))) + "</b>" +
            (c.respostaQuan ? ' <span class="meta">' + esc(VSP.shortDate(c.respostaQuan)) + "</span>" : "") +
            '<p style="white-space:pre-wrap">' + esc(rep) + "</p></div>"
          : st ? "" : '<div class="meta">' + esc(VSP.t("fb.waiting")) + "</div>") + "</div>";
    }).join("");
  }

  VSP.pages.comentaris = { tab: "club", render: function (arg, el, title) {
    title(VSP.t("fb.title"));
    var img = null, busy = false, kind = null;
    var KL = { "🐞": "fb.kind_bug", "💡": "fb.kind_idea", "❓": "fb.kind_question" }, KH = { "🐞": "fb.hint_bug", "💡": "fb.hint_idea", "❓": "fb.hint_question" };
    el.innerHTML = "<section><p>" + esc(VSP.t("fb.intro")) + "</p>" +
      '<form class="form" id="fb-f" novalidate>' +
      '<div class="chips" role="group" id="fb-kinds">' + L.KINDS.map(function (k) { return '<button type="button" class="chip" aria-pressed="false" data-kind="' + k + '">' + k + " " + esc(VSP.t(KL[k])) + "</button>"; }).join("") + "</div>" +
      '<label><span id="fb-hint">' + esc(VSP.t("fb.hint")) + '</span><textarea id="fb-text" rows="5" maxlength="' + L.MAX_TEXT + '"></textarea></label>' +
      "<label>" + esc(VSP.t("fb.name")) + '<input id="fb-name" maxlength="' + L.MAX_NAME + '" value="' + esc(L.defaultName()) + '"></label>' +
      '<label class="check"><input type="checkbox" id="fb-anon"> ' + esc(VSP.t("fb.anon")) + "</label>" +
      '<label class="btn ghost filebtn">' + esc(VSP.t("fb.add_shot")) + '<input type="file" id="fb-file" accept="image/*"></label>' +
      '<div id="fb-shot"></div>' +
      '<p class="meta">' + esc(VSP.t("fb.device", VSP.WEB_VERSION, L.model(navigator.userAgent))) + "</p>" +
      '<button class="btn primary" type="submit" id="fb-send">' + esc(VSP.t("common.send")) + "</button>" +
      '<div class="err" id="fb-err" role="alert"></div><div class="ok" id="fb-ok" role="status"></div></form></section>' +
      "<section><h2>" + esc(VSP.t("fb.mine")) + '</h2><div id="fb-mine"><div class="empty">' + esc(VSP.t("common.loading")) + "</div></div></section>";

    function showShot() {
      var box = $("fb-shot"); if (!box) return;
      box.innerHTML = img ? '<div class="grid small"><span class="ph"><img alt="" src="data:image/jpeg;base64,' + img + '"><button type="button" class="rm" id="fb-rm" aria-label="' +
        esc(VSP.t("fb.remove_shot")) + '">×</button></span></div>' : "";
      if ($("fb-rm")) $("fb-rm").onclick = function () { img = null; showShot(); };
    }
    function load() {
      mine().then(function (l) {
        if (!$("fb-mine")) return;
        $("fb-mine").innerHTML = listHtml(l);
        markSeen(l);
      }, function () { if ($("fb-mine")) $("fb-mine").innerHTML = '<div class="empty">' + esc(VSP.t("common.no_conn")) + "</div>"; });
    }
    VSP.each("[data-kind]", function (b) {
      b.onclick = function () {
        kind = kind === b.getAttribute("data-kind") ? null : b.getAttribute("data-kind");
        VSP.each("[data-kind]", function (o) { var on = o.getAttribute("data-kind") === kind; o.classList.toggle("on", on); o.setAttribute("aria-pressed", String(on)); }, el);
        $("fb-hint").textContent = VSP.t(kind ? KH[kind] : "fb.hint");
      };
    }, el);
    $("fb-file").onchange = function () {
      var f = this.files && this.files[0]; this.value = "";
      if (!f) return;
      shot(f).then(function (b64) {
        if (!b64) { $("fb-err").textContent = VSP.t("fb.err_shot"); return; }
        $("fb-err").textContent = ""; img = b64; showShot();
      });
    };
    $("fb-f").onsubmit = function (ev) {
      ev.preventDefault(); if (busy) return;
      var anon = $("fb-anon").checked, text = $("fb-text").value, nom = anon ? "" : $("fb-name").value, bad = L.validate(text);
      $("fb-ok").textContent = "";
      if (bad) { $("fb-err").textContent = VSP.t(bad); $("fb-text").focus(); return; }
      if (!anon && !nom.trim()) { $("fb-err").textContent = VSP.t("fb.err_name"); $("fb-name").focus(); return; }
      $("fb-err").textContent = ""; busy = true;
      var btn = $("fb-send"); btn.disabled = true; btn.textContent = VSP.t("try.sending");
      if (!anon) VSP.store("fb_name", nom.trim().slice(0, L.MAX_NAME));
      var data = L.doc(L.withKind(kind, text), nom, img, VSP.WEB_VERSION, navigator.userAgent, Date.now());
      VSP.token().then(function () { return L.send(VSP.fs.set, VSP.uid(), data); }).then(function () {
        VSP.store("fb_sent", "1");
        $("fb-text").value = ""; img = null; showShot();
        $("fb-ok").textContent = VSP.t("fb.sent");
        load();
      }, function (e) {
        if ($("fb-err")) $("fb-err").textContent = e && e.full ? VSP.t("fb.err_limit") : VSP.errText(e);
      }).then(function () { busy = false; btn.disabled = false; btn.textContent = VSP.t("common.send"); });
    };
    load();
  } };

  /** Background check: 🆕 on the Club link and a toast when the board has answered (at most every 6 h). */
  function check() {
    if (!VSP.store("fb_sent")) return;
    var last = Number(VSP.store("fb_check")) || 0;
    if (Date.now() - last < L.CHECK_MS) { badge(VSP.store("fb_unread") === "1"); return; }
    VSP.store("fb_check", String(Date.now()));
    mine().then(function (l) {
      if (!l.length) { VSP.store("fb_sent", null); return; }   // all deleted (board or after 180 days)
      var fresh = L.newReplies(l, VSP.storeJson("fb_told", undefined, []));
      VSP.store("fb_unread", fresh.length ? "1" : null);
      if (VSP.renderPending) VSP.renderPending();
      badge(fresh.length > 0);
      if (fresh.length && location.hash !== "#comentaris") VSP.toast(VSP.t("fb.reply_toast"), 6000);
    }, function () {});
  }
  /** 😀 «Com va l'app?»: a small panel at the bottom, once (L.rateDue). */
  function rate() {
    var now = Date.now(), first = Number(VSP.store("fb_first")) || 0;
    if (!first) { VSP.store("fb_first", String(now)); return; }
    var state = Number(VSP.store("fb_rate")) || 0;
    if (!L.rateDue(first, now, state, Number(VSP.store("fb_rate_at")) || 0)) return;
    if (/^#(benvinguda|comentaris)/.test(location.hash) || $("fb-rate")) return;
    var stars = 0, box = document.createElement("div");
    box.id = "fb-rate"; box.className = "rate-panel"; box.setAttribute("role", "dialog"); box.setAttribute("aria-labelledby", "fb-rate-t");
    box.innerHTML = '<b id="fb-rate-t">' + esc(VSP.t("fb.rate_title")) + "</b><p>" + esc(VSP.t("fb.rate_text")) + "</p>" +
      '<div class="faces">' + L.FACES.map(function (f, i) { return '<button type="button" class="btn ghost" data-star="' + (i + 1) + '" aria-pressed="false">' + f + "</button>"; }).join("") + "</div>" +
      '<label>' + esc(VSP.t("fb.rate_comment")) + '<textarea id="fb-rate-c" rows="2" maxlength="500"></textarea></label>' +
      '<label>' + esc(VSP.t("fb.name")) + '<input id="fb-rate-n" maxlength="' + L.MAX_NAME + '" value="' + esc(L.defaultName()) + '"></label>' +
      '<label class="check"><input type="checkbox" id="fb-rate-anon"> ' + esc(VSP.t("fb.anon")) + "</label>" +
      '<p class="meta">' + esc(VSP.t("fb.rate_note")) + '</p><div class="err" id="fb-rate-err" role="alert"></div>' +
      '<div class="row"><button type="button" class="btn primary small" id="fb-rate-send" disabled>' + esc(VSP.t("common.send")) + '</button>' +
      '<button type="button" class="btn ghost small" id="fb-rate-later">' + esc(VSP.t("fb.rate_later")) + "</button></div>";
    document.body.appendChild(box);
    box.querySelectorAll("[data-star]").forEach(function (b) {
      b.onclick = function () {
        stars = +b.getAttribute("data-star");
        box.querySelectorAll("[data-star]").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); o.classList.toggle("on", o === b); });
        $("fb-rate-send").disabled = false;
      };
    });
    $("fb-rate-later").onclick = function () {
      VSP.store("fb_rate", String(state === 0 ? 1 : 2)); VSP.store("fb_rate_at", String(Date.now())); box.remove();
    };
    $("fb-rate-send").onclick = function () {
      var anon = $("fb-rate-anon").checked, nom = anon ? "" : $("fb-rate-n").value.trim();
      if (!anon && !nom) { $("fb-rate-err").textContent = VSP.t("fb.err_name"); return; }
      if (!anon) VSP.store("fb_name", nom.slice(0, L.MAX_NAME));
      var btn = this; btn.disabled = true;
      var data = L.doc(L.rateText(stars, $("fb-rate-c").value), nom, null, VSP.WEB_VERSION, navigator.userAgent, Date.now());
      VSP.token().then(function () { return L.send(VSP.fs.set, VSP.uid(), data); }).then(function () { return true; }, function (e) {
        if (e && e.full) return true;   // the 5 comments of this browser are used: nothing more to ask
        throw e;
      }).then(function () {
        VSP.store("fb_rate", "2"); VSP.store("fb_sent", "1"); box.remove(); VSP.toast(VSP.t("fb.rate_thanks"), 4000);
      }, function () { btn.disabled = false; $("fb-rate-err").textContent = VSP.t("fb.rate_error"); });
    };
  }
  function start() { check(); setTimeout(rate, 2000); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(start, 3000); });
  else setTimeout(start, 3000);
})();
