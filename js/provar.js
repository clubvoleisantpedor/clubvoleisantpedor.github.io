/* «Vull provar el vòlei» (provar/index.html): anybody asks the board for a trial training.
 * Creates provatures/<uid>_0, _1 or _2 with this browser's anonymous Firebase session (at most 3
 * requests per browser: the rules only allow "create", so a taken slot is refused with 403 and the
 * next one is tried); nobody but the board (junta / admin) can read it back. `caduca` (now + 180 days)
 * lets Firestore TTL delete it by itself. Same fields and limits as the app (community/TryVolleyball.kt)
 * and docs/firestore.rules. Anti-spam: a hidden honeypot field (filled = a bot: pretend it was sent)
 * and at least 3 s between showing the form and sending it.
 * Loaded in <head> after core.js (no inline scripts: strict CSP). */
(function () {
  "use strict";
  var VSP = window.VSP;
  // theme and text size chosen on the main page (before the first paint)
  var saved = VSP.store("theme"); if (saved) document.documentElement.setAttribute("data-theme", saved);
  if (VSP.store("text_size") === "large") document.documentElement.setAttribute("data-text", "large");

  var MIN_YEAR = 1950, DAYS = ["dl", "dt", "dc", "dj", "dv"], EXP = ["no", "poc", "si"];

  var L = VSP.tryLogic = {
    MAX_SLOTS: 3, MIN_FILL_MS: 3000, KEEP_DAYS: 180, CLUB_PHONE: "649 99 25 52", CLUB_EMAIL: "voleisantpedor@hotmail.com",
    slotPath: function (uid, n) { return "provatures/" + uid + "_" + n; },
    /** The honeypot has something in it: only a bot fills a field nobody can see. */
    isBot: function (hp) { return String(hp || "").length > 0; },
    /** Sent less than MIN_FILL_MS after the form was shown. */
    tooFast: function (shownAt, now) { return now - shownAt < L.MIN_FILL_MS; },
    /** Firestore TTL date of a request made at [nowMs] (rules: at most now + 181 days). */
    caduca: function (nowMs) { return new Date(nowMs + L.KEEP_DAYS * 86400000).toISOString(); },
    /** 🏐 vsp-v116 WP4 (app TryLogic.teamsFor): the club's teams for someone born in [year] in the season starting in
     * [seasonStart] (Escola up to 9, Aleví 10–11, Infantil 12–13, Cadet 14–15, Juvenil 16–17, Sènior from 18, Màsters from 30 too). Pure: tested. */
    teamsFor: function (year, seasonStart) {
      var a = seasonStart - year, keys = a < 5 ? [] : a <= 9 ? ["Escola"] : a <= 11 ? ["Aleví"] : a <= 13 ? ["Infantil"] : a <= 15 ? ["Cadet"] : a <= 17 ? ["Juvenil"] : a < 30 ? ["Sènior"] : ["Sènior", "Màsters"];
      return VSP.TEAMS.filter(function (t) { return keys.some(function (k) { return k === "Aleví" ? t.name === "Aleví Femení" : t.name.indexOf(k) === 0; }); });
    },
    seasonStart: function (d) { return d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; },
    /** The age groups of the year chips: [label key, youngest age, oldest age]. */
    AGES: [["try.age_6", 5, 9], ["try.age_10", 10, 13], ["try.age_14", 14, 17], ["try.age_18", 18, 29], ["try.age_30", 30, 76]],
    /** The years of an age group, youngest first. Pure: tested. */
    yearsOf: function (group, seasonStart) { var out = []; for (var a = group[1]; a <= group[2]; a++) out.push(seasonStart - a); return out; },
    /** Writes [data] in the first free slot with set(path, data); all taken -> error with .full. */
    send: function (set, uid, data) {
      function attempt(n) {
        if (n >= L.MAX_SLOTS) { var e = new Error("full"); e.full = true; return Promise.reject(e); }
        return set(L.slotPath(uid, n), data).catch(function (e) { if (e && e.status === 403) return attempt(n + 1); throw e; });
      }
      return attempt(0);
    }
  };

  function cleanPhone(s) { return String(s || "").replace(/[^0-9+ ]/g, "").slice(0, 20); }
  function phoneValid(p) {
    p = String(p || "").trim();
    if (!p || p.length > 20 || !/^[0-9+ ]+$/.test(p) || p.lastIndexOf("+") > 0) return false;
    var digits = p.replace(/\D/g, "").length;
    return digits >= 6 && digits <= 15;
  }
  function emailValid(e) { e = String(e || "").trim(); return e.length <= 80 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); }
  /** Under 18 the whole of this year: a guardian must send it (TryLogic.mustBeGuardian). */
  function mustBeGuardian(y, now) { return now - y < 18; }
  function mayBeMinor(y, now) { return now - y <= 18; }

  /** The form -> {data} or {err} (TryLogic.validate, same order). */
  function read(f, now) {
    var $ = VSP.$;
    var nom = $("t-nom").value.trim(), any = parseInt($("t-any").value, 10);
    var rol = (f.querySelector("input[name=t-rol]:checked") || {}).value || "jugador";
    var contacte = $("t-contacte").value.trim() || (rol === "jugador" ? nom : "");
    var tel = $("t-tel").value.trim().replace(/\s+/g, " "), email = $("t-email").value.trim().toLowerCase();
    var com = $("t-com").value.trim();
    var dies = DAYS.filter(function (d) { var c = f.querySelector("input[name=t-dia][value=" + d + "]"); return c && c.checked; });
    var exp = (f.querySelector("input[name=t-exp]:checked") || {}).value;
    if (EXP.indexOf(exp) < 0) exp = "no";
    if (nom.length < 2 || nom.length > 60) return { err: VSP.t("try.err_name"), el: "t-nom" };
    if (!(any >= MIN_YEAR && any <= now)) return { err: VSP.t("try.err_year"), el: "t-any" };
    if (rol === "jugador" && mustBeGuardian(any, now)) return { err: VSP.t("try.err_minor") };
    if (contacte.length < 2 || contacte.length > 60) return { err: VSP.t("try.err_contact"), el: "t-contacte" };
    if (!tel && !email) return { err: VSP.t("try.err_reach"), el: "t-tel" };
    if (tel && !phoneValid(tel)) return { err: VSP.t("try.err_phone"), el: "t-tel" };
    if (email && !emailValid(email)) return { err: VSP.t("try.err_email"), el: "t-email" };
    if (com.length > 300) return { err: VSP.t("try.err_comment"), el: "t-com" };
    if (!$("t-ok").checked) return { err: VSP.t("try.err_ok"), el: "t-ok" };
    return { data: {
      nom: nom.slice(0, 60), any: any, rol: rol, contacte: contacte.slice(0, 60), telefon: tel.slice(0, 20), email: email.slice(0, 80),
      dies: dies, experiencia: exp, comentari: com.slice(0, 300), creat: new Date().toISOString(), estat: "nova"
    } };
  }

  function start() {
    var $ = VSP.$, f = $("try-f"); if (!f) return;
    var now = new Date().getFullYear(), sel = $("t-any");
    for (var y = now; y >= MIN_YEAR; y--) { var o = document.createElement("option"); o.value = String(y); o.textContent = String(y); sel.appendChild(o); }
    function minorNote() {
      var y = parseInt(sel.value, 10);
      $("t-minor").hidden = !(y && mayBeMinor(y, now));
    }
    sel.addEventListener("change", minorNote);
    // ---- 🏐 WP4: the year by age groups, the team it would train with, three steps, share
    var season = L.seasonStart(new Date()), group = null, step = 1, trainings = null, NAMES = ["try.step_who", "try.step_contact", "try.step_when"];
    function drawAges() {
      $("t-ages").innerHTML = L.AGES.map(function (g, i) { return '<button type="button" class="chip' + (group === i ? " on" : "") + '" data-age="' + i + '">' + VSP.esc(VSP.t(g[0])) + "</button>"; }).join("");
      $("t-years").innerHTML = group === null ? "" : L.yearsOf(L.AGES[group], season).map(function (y) {
        return '<button type="button" class="chip' + (sel.value === String(y) ? " on" : "") + '" data-year="' + y + '">' + y + "</button>";
      }).join("");
      VSP.each("[data-age]", function (b) { b.onclick = function () { group = Number(b.getAttribute("data-age")); drawAges(); }; }, f);
      VSP.each("[data-year]", function (b) { b.onclick = function () { sel.value = b.getAttribute("data-year"); minorNote(); drawAges(); drawTeam(); }; }, f);
    }
    function drawTeam() {
      var y = parseInt(sel.value, 10), box = $("t-team");
      if (!y) { box.innerHTML = ""; return; }
      var teams = L.teamsFor(y, season);
      box.innerHTML = teams.length ? '<div class="card soft">' + teams.map(function (t) {
        var ses = (trainings && trainings[t.id]) || [];
        return "<b>🏐 " + VSP.esc(VSP.t("try.would_train", t.name)) + "</b>" + (ses.length ? '<div class="meta">' + VSP.esc(ses.map(function (s) {
          return VSP.dayLabel(s.dia) + " " + s.inici + (s.lloc ? " · " + s.lloc : "");
        }).join(" · ")) + "</div>" : "");
      }).join("<br>") + "</div>" : "";
    }
    VSP.token().then(function () { return VSP.fs.list("horaris"); }).then(function (l) {
      trainings = {}; l.forEach(function (o) { var id = o.equip || Number(o.id); if (id) trainings[id] = o.sessions || []; }); drawTeam();
    }, function () {});
    function goStep(n) {
      step = n;
      VSP.each(".rstep", function (d) { d.hidden = Number(d.getAttribute("data-step")) !== n; }, f);
      VSP.each("#t-bar i", function (b, i) { b.classList.toggle("on", i < n); }, f);
      $("t-stepname").textContent = VSP.t("try.step_n", n, VSP.t(NAMES[n - 1]));
      $("t-back").hidden = n === 1; $("t-next").hidden = n === 3; $("t-send").hidden = n !== 3;
    }
    $("t-next").addEventListener("click", function () {
      var r = read(f, now), err = $("t-err");
      // errors of the steps already shown stop it; the rest wait for «Envia»
      var stepOf = { "t-nom": 1, "t-any": 1, "t-contacte": 2, "t-tel": 2, "t-email": 2, "t-com": 3, "t-ok": 3 };
      if (r.err && (stepOf[r.el] || 2) <= step) { err.textContent = r.err; if (r.el && $(r.el) && !$(r.el).hidden) $(r.el).focus(); return; }
      err.textContent = ""; goStep(step + 1); window.scrollTo(0, 0);
    });
    $("t-back").addEventListener("click", function () { $("t-err").textContent = ""; goStep(step - 1); });
    $("t-share").addEventListener("click", function () {
      var url = location.origin + location.pathname, text = VSP.t("try.share_text");
      if (navigator.share) navigator.share({ title: document.title, text: text, url: url }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text + " " + url).then(function () { VSP.toast(VSP.t("try.copied")); }, function () {});
    });
    drawAges(); goStep(1);
    var shownAt = Date.now();
    function done() { $("try-sec").hidden = true; $("try-done").hidden = false; window.scrollTo(0, 0); }
    $("t-tel").addEventListener("input", function () { var c = cleanPhone(this.value); if (c !== this.value) this.value = c; });
    $("try-again").addEventListener("click", function () {
      f.reset(); minorNote(); $("t-err").textContent = ""; group = null; drawAges(); drawTeam(); goStep(1);
      $("try-done").hidden = true; $("try-sec").hidden = false; window.scrollTo(0, 0); shownAt = Date.now();
    });
    var busy = false;
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (busy) return;
      var r = read(f, now), err = $("t-err");
      if (r.err) {
        var back = { "t-nom": 1, "t-any": 1, "t-contacte": 2, "t-tel": 2, "t-email": 2 }[r.el];
        if (back && back < step) goStep(back);
        err.textContent = r.err; if (r.el && $(r.el) && !$(r.el).hidden) $(r.el).focus(); return;
      }
      if (L.isBot($("t-web") && $("t-web").value)) { err.textContent = ""; done(); return; }   // pretend: nothing is sent
      if (L.tooFast(shownAt, Date.now())) { err.textContent = VSP.t("try.err_fast"); return; }
      err.textContent = ""; busy = true;
      var btn = $("t-send"); btn.disabled = true; btn.textContent = VSP.t("try.sending");
      r.data.caduca = VSP.ts(L.caduca(Date.now()));
      VSP.token().then(function () { return L.send(VSP.fs.set, VSP.uid(), r.data); }).then(done, function (e) {
        err.textContent = e && e.full ? VSP.t("try.err_three", L.CLUB_PHONE, L.CLUB_EMAIL) : VSP.errText(e);
      }).then(function () { busy = false; btn.disabled = false; btn.textContent = VSP.t("common.send"); });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
