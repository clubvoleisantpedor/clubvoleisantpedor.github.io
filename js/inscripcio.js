/* 📝 Inscripció de temporada (inscripcio/index.html): open or closed in config/inscripcions (the board,
 * from the app). Anybody (no account: this browser's anonymous Firebase session) registers a player:
 * inscripcions/<uid>_0.._3 (at most 4 per browser, one per player; the rules only allow "create", so a
 * taken slot is refused with 403 and the next one is tried). Only the board reads them. `caduca`
 * (now + 365 days) lets Firestore TTL delete it. Same fields and limits as docs/firestore.rules.
 * Anti-spam as provar/: hidden honeypot field and at least 3 s before sending.
 * Loaded in <head> after core.js (no inline scripts: strict CSP). */
(function () {
  "use strict";
  var VSP = window.VSP;
  var saved = VSP.store("theme"); if (saved) document.documentElement.setAttribute("data-theme", saved);
  if (VSP.store("text_size") === "large") document.documentElement.setAttribute("data-text", "large");

  var SIZES = ["", "6", "8", "10", "12", "14", "XS", "S", "M", "L", "XL", "XXL"];

  var R = VSP.regLogic = {
    MAX_SLOTS: 4, MIN_FILL_MS: 3000, KEEP_DAYS: 365, SIZES: SIZES, DONT_KNOW: "No ho sé",
    CLUB_PHONE: "649 99 25 52", CLUB_EMAIL: "voleisantpedor@hotmail.com",
    slotPath: function (uid, n) { return "inscripcions/" + uid + "_" + n; },
    caduca: function (nowMs) { return new Date(nowMs + R.KEEP_DAYS * 86400000).toISOString(); },
    /** Age in whole years on [today] ("YYYY-MM-DD") of someone born on [birth]; null if not a real date. */
    age: function (birth, today) {
      var b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth || ""), t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today || "");
      if (!b || !t) return null;
      var d = new Date(+b[1], +b[2] - 1, +b[3]);
      if (d.getFullYear() !== +b[1] || d.getMonth() !== +b[2] - 1 || d.getDate() !== +b[3]) return null;
      var a = +t[1] - +b[1];
      if (+t[2] < +b[2] || (+t[2] === +b[2] && +t[3] < +b[3])) a--;
      return a;
    },
    phoneValid: function (p) {
      p = String(p || "").trim();
      return p.length >= 6 && p.length <= 20 && /^[0-9 ]+$/.test(p) && p.replace(/\D/g, "").length >= 6;
    },
    emailValid: function (e) { e = String(e || "").trim(); return e.length <= 80 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); },
    /** The form values -> {data} or {err, el} (keys of poll texts in VSP.t). */
    validate: function (v, temporada, today) {
      var nom = String(v.nom || "").trim(), cognoms = String(v.cognoms || "").trim(), naix = String(v.naixement || "").trim();
      var equip = String(v.equip || "").trim(), tutor = String(v.tutor || "").trim(), tel = String(v.telefon || "").trim().replace(/\s+/g, " ");
      var email = String(v.email || "").trim().toLowerCase(), talla = String(v.talla || "");
      var salut = String(v.salut || "").trim(), com = String(v.comentari || "").trim();
      if (nom.length < 2 || nom.length > 60) return { err: "reg.err_name", el: "r-nom" };
      if (cognoms.length < 2 || cognoms.length > 80) return { err: "reg.err_surname", el: "r-cognoms" };
      var age = R.age(naix, today);
      if (age === null || age < 3 || age > 99) return { err: "reg.err_birth", el: "r-naix" };
      if (!equip || equip.length > 40) return { err: "reg.err_team", el: "r-equip" };
      if (age < 18 && tutor.length < 2) return { err: "reg.err_tutor", el: "r-tutor" };
      if (tutor.length > 60) return { err: "reg.err_tutor_long", el: "r-tutor" };
      if (!R.phoneValid(tel)) return { err: "reg.err_phone", el: "r-tel" };
      if (email && !R.emailValid(email)) return { err: "reg.err_email", el: "r-email" };
      if (SIZES.indexOf(talla) < 0) return { err: "reg.err_size", el: "r-talla" };
      if (salut.length > 300) return { err: "reg.err_health", el: "r-salut" };
      if (com.length > 300) return { err: "reg.err_comment", el: "r-com" };
      if (v.dades !== true) return { err: "reg.err_data", el: "r-dades" };
      return { data: {
        temporada: String(temporada || "").slice(0, 9), nom: nom, cognoms: cognoms, naixement: naix, equip: equip, tutor: tutor,
        telefon: tel, email: email, talla: talla, salut: salut, imatge: v.imatge === true, dades: true, comentari: com,
        creat: new Date().toISOString(), estat: "nova"
      } };
    },
    /** 📝 vsp-v116 WP3: the step (1-4) of each field, as the form's four steps. */
    STEP_OF: { "r-nom": 1, "r-cognoms": 1, "r-naix": 1, "r-equip": 1, "r-talla": 1, "r-salut": 2, "r-tutor": 3, "r-tel": 3, "r-email": 3, "r-com": 4, "r-dades": 4 },
    /** The first error of steps up to [step] (null = it can go on). Pure: tested. */
    stepError: function (v, temporada, today, step) {
      var r = R.validate(v, temporada, today);
      return r.err && (R.STEP_OF[r.el] || 4) <= step ? r : null;
    },
    /** What is kept for next season: never health, comments or permissions. Pure: tested. */
    toKeep: function (d) { return { nom: d.nom, cognoms: d.cognoms, naixement: d.naixement, equip: d.equip, talla: d.talla, tutor: d.tutor, telefon: d.telefon, email: d.email }; },
    /** Writes [data] in the first free slot; all taken -> error with .full. */
    send: function (set, uid, data) {
      function attempt(n) {
        if (n >= R.MAX_SLOTS) { var e = new Error("full"); e.full = true; return Promise.reject(e); }
        return set(R.slotPath(uid, n), data).catch(function (e) { if (e && e.status === 403) return attempt(n + 1); throw e; });
      }
      return attempt(0);
    }
  };

  function start() {
    var $ = VSP.$, f = $("reg-f"); if (!f) return;
    var cfg = null, shownAt = Date.now(), busy = false;

    // teams of the club + «No ho sé»
    var sel = $("r-equip");
    VSP.TEAMS.forEach(function (t) { var o = document.createElement("option"); o.value = t.name; o.textContent = t.name; sel.appendChild(o); });
    var dk = document.createElement("option"); dk.value = R.DONT_KNOW; dk.textContent = VSP.t("reg.dont_know"); sel.appendChild(dk);
    var ts = $("r-talla");
    SIZES.forEach(function (s) { var o = document.createElement("option"); o.value = s; o.textContent = s || VSP.t("reg.size_none"); ts.appendChild(o); });
    $("r-naix").setAttribute("max", VSP.today());
    // 📝 02.00.03: the link the board sends after a try-out (?nom=…&equip=…) comes filled in
    try {
      var q = new URLSearchParams(location.search);
      if (q.get("nom")) $("r-nom").value = String(q.get("nom")).slice(0, 60);
      var qe = q.get("equip");
      if (qe && VSP.TEAMS.some(function (t) { return t.name === qe; })) sel.value = qe;
    } catch (e) {}

    // ---- 📝 WP3 the four steps
    var step = 1, NAMES = ["reg.step_player", "reg.step_health", "reg.step_contact", "reg.step_ok"];
    function values() {
      return { nom: $("r-nom").value, cognoms: $("r-cognoms").value, naixement: $("r-naix").value, equip: $("r-equip").value,
        tutor: $("r-tutor").value, telefon: $("r-tel").value, email: $("r-email").value, talla: $("r-talla").value,
        salut: $("r-salut").value, comentari: $("r-com").value, imatge: $("r-imatge").checked, dades: $("r-dades").checked };
    }
    function goStep(n) {
      step = n;
      VSP.each(".rstep", function (d) { d.hidden = Number(d.getAttribute("data-step")) !== n; }, f);
      VSP.each("#r-bar i", function (b, i) { b.classList.toggle("on", i < n); }, f);
      $("r-stepname").textContent = VSP.t("reg.step_n", n, VSP.t(NAMES[n - 1]));
      $("r-back").hidden = n === 1; $("r-next").hidden = n === 4; $("r-send").hidden = n !== 4;
      $("r-kept").hidden = n !== 1;
    }
    $("r-next").addEventListener("click", function () {
      var e = R.stepError(values(), cfg && cfg.temporada, VSP.today(), step);
      if (e) { $("r-err").textContent = VSP.t(e.err); if ($(e.el)) $(e.el).focus(); return; }
      $("r-err").textContent = ""; goStep(step + 1); window.scrollTo(0, 0);
    });
    $("r-back").addEventListener("click", function () { $("r-err").textContent = ""; goStep(step - 1); });
    function drawKept() {
      var kept = VSP.storeJson("reg_kept", undefined, []) || [];
      $("r-kept").innerHTML = kept.map(function (k, i) {
        return '<button type="button" class="btn ghost small" data-kept="' + i + '">📋 ' + VSP.esc(VSP.t("reg.fill_last", k.nom)) + "</button>";
      }).join(" ");
      VSP.each("[data-kept]", function (b) {
        b.onclick = function () {
          var k = kept[Number(b.getAttribute("data-kept"))]; if (!k) return;
          $("r-nom").value = k.nom || ""; $("r-cognoms").value = k.cognoms || ""; $("r-naix").value = k.naixement || "";
          if ([].some.call(sel.options, function (o) { return o.value === k.equip; })) sel.value = k.equip;
          if (SIZES.indexOf(k.talla) >= 0) ts.value = k.talla;
          $("r-tutor").value = k.tutor || ""; $("r-tel").value = k.telefon || ""; $("r-email").value = k.email || "";
          minor(); VSP.toast(VSP.t("reg.filled"));
        };
      }, f);
    }
    drawKept(); goStep(1);
    function minor() {
      var a = R.age($("r-naix").value, VSP.today());
      var m = a !== null && a < 18;
      $("r-minor").hidden = !m;
      if (m) $("r-tutor").setAttribute("required", ""); else $("r-tutor").removeAttribute("required");
    }
    $("r-naix").addEventListener("change", minor);
    $("r-naix").addEventListener("input", minor);
    $("r-tel").addEventListener("input", function () { var c = this.value.replace(/[^0-9 ]/g, "").slice(0, 20); if (c !== this.value) this.value = c; });

    function show(which) {
      $("reg-wait").hidden = which !== "wait"; $("reg-closed").hidden = which !== "closed";
      $("reg-sec").hidden = which !== "form"; $("reg-done").hidden = which !== "done";
    }
    VSP.token().then(function () { return VSP.fs.get("config/inscripcions"); }).then(function (c) {
      cfg = c;
      if (!c || c.oberta !== true || !c.temporada) { show("closed"); return; }
      $("reg-season").textContent = VSP.t("reg.season", c.temporada);
      var txt = String(c.text || "").trim();
      $("reg-text").hidden = !txt;
      $("reg-text").innerHTML = txt ? VSP.waFormat(VSP.esc(txt)) : "";
      show("form"); shownAt = Date.now();
    }).catch(function (e) {
      show("closed");
      $("reg-closed-msg").textContent = VSP.errText(e);
    });

    $("reg-again").addEventListener("click", function () {
      f.reset(); minor(); $("r-err").textContent = ""; goStep(1); drawKept();
      show("form"); window.scrollTo(0, 0); shownAt = Date.now();
    });
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (busy || !cfg) return;
      var err = $("r-err");
      var r = R.validate(values(), cfg.temporada, VSP.today());
      if (r.err) { err.textContent = VSP.t(r.err); goStep(R.STEP_OF[r.el] || 4); if (r.el && $(r.el)) $(r.el).focus(); return; }
      if ($("r-web").value) { err.textContent = ""; show("done"); return; }   // a bot: pretend it was sent
      if (Date.now() - shownAt < R.MIN_FILL_MS) { err.textContent = VSP.t("try.err_fast"); return; }
      err.textContent = ""; busy = true;
      var btn = $("r-send"); btn.disabled = true; btn.textContent = VSP.t("try.sending");
      r.data.caduca = VSP.ts(R.caduca(Date.now()));
      VSP.token().then(function () { return R.send(VSP.fs.set, VSP.uid(), r.data); }).then(function () {
        $("reg-done-name").textContent = r.data.nom + " " + r.data.cognoms;
        var kept = (VSP.storeJson("reg_kept", undefined, []) || []).filter(function (k) { return !(k.nom === r.data.nom && k.cognoms === r.data.cognoms); });
        VSP.storeJson("reg_kept", [R.toKeep(r.data)].concat(kept).slice(0, 4));
        show("done"); window.scrollTo(0, 0);
      }, function (e) {
        err.textContent = e && e.full ? VSP.t("reg.err_four", R.CLUB_PHONE, R.CLUB_EMAIL) : VSP.errText(e);
      }).then(function () { busy = false; btn.disabled = false; btn.textContent = VSP.t("reg.send"); });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
