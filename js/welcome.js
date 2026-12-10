/* 👋 Benvinguda (first visit, as the app's): «Qui ets?» with several answers («Només segueixo el
 * club» goes alone) and the ★ teams, so «El teu proper partit» and the team notices work from the
 * first minute. Then: players / families → El meu equip; coaches / board → Zona d'editors. */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc, T = function () { return VSP.t.apply(null, arguments); };

  // same profiles as the app (extras/Onboarding.kt Who): member = asks to join a team, editor = Zona d'editors
  VSP.WHO = [
    { k: "player", icon: "🏐", member: true },
    { k: "family", icon: "👨‍👩‍👧", member: true },
    { k: "coach", icon: "📋", editor: true },
    { k: "board", icon: "🏛️", editor: true },
    { k: "fan", icon: "📣" }
  ];
  function who(k) { for (var i = 0; i < VSP.WHO.length; i++) if (VSP.WHO[i].k === k) return VSP.WHO[i]; return null; }
  /** Same as Onboarding.toggle: «fan» goes alone; emptying the choice leaves «fan». Pure: tested. */
  VSP.whoToggle = function (sel, k) {
    if (k === "fan") return ["fan"];
    var out = sel.filter(function (x) { return x !== "fan"; });
    var i = out.indexOf(k);
    if (i >= 0) out.splice(i, 1); else out.push(k);
    return out.length ? out : ["fan"];
  };
  /** Where to go after the welcome: "both", "member", "editor" or "home". Pure: tested. */
  VSP.whoNext = function (sel) {
    var m = sel.some(function (k) { return who(k) && who(k).member; }), e = sel.some(function (k) { return who(k) && who(k).editor; });
    return m && e ? "both" : m ? "member" : e ? "editor" : "home";
  };
  VSP.savedWho = function () { var w = VSP.storeJson("who", undefined, null); return Array.isArray(w) && w.length ? w : null; };

  VSP.pages.benvinguda = { tab: "inici", render: function (arg, el, title) {
    title(T("wel.title"));
    var sel = VSP.savedWho() || ["fan"], favs = VSP.favs(), done = false, statsOn = VSP.store("stats") === "1";
    // 🔔 6.7: the chosen teams' notices in this browser, asked right here (needs the tap of «Comença»)
    var pushSup = VSP.pushSupport ? VSP.pushSupport() : "no";
    var pushOn = pushSup === "ok" && window.Notification && Notification.permission !== "denied";
    // «Ja faig servir l'app o el web en un altre dispositiu»: its link code brings everything and links both for good
    var imp = { open: false, code: "", busy: false, error: "" };
    function importHtml() {
      if (!imp.open) {
        return '<div class="row"><button type="button" class="btn ghost small" id="wel-imp">' + esc(T("wel.import")) + "</button></div>";
      }
      return '<div class="form" style="margin-top:8px"><p class="meta" style="margin-top:0">' + esc(T("wel.import_text")) + "</p>" +
        "<label>" + esc(T("mem.link_code")) + '<input id="wel-code" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH" value="' + esc(imp.code) + '"></label>' +
        (imp.error ? '<p class="err" role="alert">' + esc(imp.error) + "</p>" : "") +
        '<div class="row"><button type="button" class="btn primary small" id="wel-imp-go"' + (imp.busy ? " disabled" : "") + ">" + esc(T("mem.link_join")) + "</button>" +
        '<button type="button" class="btn ghost small" id="wel-imp-x">' + esc(T("common.cancel")) + "</button></div></div>";
    }
    function bindImport() {
      if ($("wel-imp")) $("wel-imp").onclick = function () { imp.open = true; draw(); if ($("wel-code")) $("wel-code").focus(); };
      if ($("wel-imp-x")) $("wel-imp-x").onclick = function () { imp.open = false; imp.error = ""; draw(); };
      if ($("wel-code")) $("wel-code").oninput = function () { imp.code = this.value; };
      if ($("wel-imp-go")) $("wel-imp-go").onclick = function () {
        if (imp.busy) return;
        imp.busy = true; imp.error = ""; draw();
        VSP.member.joinLink(imp.code).then(function () {
          VSP.store("welcomed", "1");
          VSP.toast && VSP.toast(T("wel.import_done"));
          VSP.replace(VSP.member.requested().length ? "#meu-equip" : "#inici");
        }, function (e) { imp.busy = false; imp.error = (e && e.msg) || VSP.errText(e); draw(); });
      };
    }
    // 📲 iPhone in Safari: the setup lives in Safari's storage, which Safari wipes after 7 days without opening the web,
    // and the home-screen icon has storage of its own: say it before the setup (vsp-v56)
    var iosSafari = (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) &&
      !((window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true);
    function iosHtml() {
      return iosSafari ? '<section role="note" style="border-color:var(--brand);background:var(--soft)"><b>' + esc(T("wel.ios_keep_t")) + "</b><p class=\"muted\" style=\"margin:6px 0 0\">" + esc(T("wel.ios_keep")) + "</p></section>" : "";
    }
    function draw() {
      if (done) return drawNext();
      el.innerHTML = iosHtml() + '<section><p style="margin-top:0">' + esc(T("wel.intro")) + "</p>" + importHtml() + "</section><section>" +
        "<h2>" + esc(T("wel.who")) + "</h2>" +
        '<p class="muted">' + esc(T("wel.several")) + "</p>" +
        '<div class="whos" role="group" aria-label="' + esc(T("wel.who")) + '">' + VSP.WHO.map(function (w) {
          var on = sel.indexOf(w.k) >= 0;
          return '<button type="button" class="who' + (on ? " on" : "") + '" data-who="' + w.k + '" aria-pressed="' + on + '">' +
            '<span class="wi" aria-hidden="true">' + w.icon + "</span><span><b>" + esc(T("wel." + w.k)) + "</b>" +
            '<span class="meta">' + esc(T("wel." + w.k + "_sub")) + "</span></span>" + (on ? '<span class="tick" aria-hidden="true">✓</span>' : "") + "</button>";
        }).join("") + "</div></section>" +
        "<section><h2>" + esc(T("wel.teams")) + "</h2>" +
        '<p class="muted">' + esc(T("wel.teams_sub")) + "</p>" +
        '<div class="chips" role="group" aria-label="' + esc(T("wel.teams")) + '">' + VSP.TEAM_ORDER.map(function (id) {
          var on = favs.indexOf(id) >= 0;
          return '<button type="button" class="chip' + (on ? " on" : "") + '" data-fav="' + id + '" aria-pressed="' + on + '">' + (on ? "★ " : "☆ ") + esc(VSP.teamName(id)) + "</button>";
        }).join("") + "</div></section>" +
        (pushSup === "ok" && window.Notification && Notification.permission !== "denied"
          ? "<section><h2>" + esc(T("wel.push_title")) + '</h2><label class="sw" for="wel-push"><span>' + esc(T("wel.push_sw")) + '</span><input type="checkbox" class="switch" role="switch" id="wel-push"' + (pushOn ? " checked" : "") + "></label>" +
            '<p class="muted">' + esc(T("wel.push_note")) + "</p></section>"
          : pushSup === "ios-install" ? "<section><h2>" + esc(T("wel.push_title")) + '</h2><p class="muted">' + esc(T("wel.push_ios")) + "</p></section>" : "") +
        "<section><h2>" + esc(T("st.ask_title")) + '</h2><p class="muted">' + esc(T("st.ask_text")) + "</p>" +
        '<label class="sw" for="wel-stats"><span>' + esc(T("st.switch")) + '</span><input type="checkbox" class="switch" role="switch" id="wel-stats"' + (statsOn ? " checked" : "") + "></label></section>" +
        '<div class="row" style="margin-top:14px"><button type="button" class="btn primary" id="wel-go">' + esc(T("wel.go")) + "</button>" +
        '<button type="button" class="btn ghost" id="wel-skip">' + esc(T("wel.skip")) + "</button></div>";
      VSP.each("[data-who]", function (b) { b.onclick = function () { sel = VSP.whoToggle(sel, b.getAttribute("data-who")); draw(); }; }, el);
      VSP.each("[data-fav]", function (b) {
        b.onclick = function () { var id = Number(b.getAttribute("data-fav")), i = favs.indexOf(id); if (i >= 0) favs.splice(i, 1); else favs.push(id); draw(); };
      }, el);
      $("wel-skip").onclick = function () { VSP.store("welcomed", "1"); VSP.replace("#inici"); };
      $("wel-go").onclick = finish;
      $("wel-stats").onchange = function () { statsOn = this.checked; };
      if ($("wel-push")) $("wel-push").onchange = function () { pushOn = this.checked; };
      bindImport();
    }
    function finish() {
      VSP.store("welcomed", "1");
      if (VSP.showTour) setTimeout(VSP.showTour, 0);
      // ask the browser not to clear this site's data on its own (where it is supported)
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
      if (VSP.statsAnswer && (statsOn || VSP.store("stats") !== "0")) VSP.statsAnswer(statsOn);   // 📊 js/stats.js (seen here: not asked again on Inici)
      var before = VSP.savedWho() || [];
      VSP.storeJson("who", sel);
      if (before.slice().sort().join() !== sel.slice().sort().join()) { VSP.store("who_at", String(Date.now())); VSP.emit("who"); }   // linked devices follow
      VSP.TEAM_ORDER.forEach(function (id) { var on = favs.indexOf(id) >= 0; if (on !== VSP.isFav(id)) VSP.setFav(id, on); });
      // 🔔 the notices of the ★ teams just chosen (the permission prompt comes from this tap)
      if (pushOn && favs.length && VSP.pushEnable) VSP.pushEnable().then(function () { VSP.toast && VSP.toast(T("wel.push_done")); }, function () {});
      var next = VSP.whoNext(sel);
      // the welcome is replaced, not left behind: «←» on «El meu equip» must not open it again (vsp-v57)
      if (next === "member") VSP.replace("#meu-equip");
      else if (next === "editor") location.replace("editors/");
      else if (next === "home") VSP.replace("#inici");
      else { done = true; draw(); }
    }
    // a player or family AND a coach or board member: both doors
    function drawNext() {
      el.innerHTML = "<section><h2>" + esc(T("wel.both_h")) + '</h2><p class="muted">' + esc(T("wel.both_text")) + "</p>" +
        '<a class="linkrow" href="#meu-equip" id="wel-n-team"><span><b>' + esc(T("idx.c_team")) + '</b><span class="meta">' + esc(T("idx.c_team_sub")) + '</span></span><span aria-hidden="true">›</span></a>' +
        '<a class="linkrow" href="editors/" id="wel-n-ed"><span><b>' + esc(T("wel.editors")) + '</b><span class="meta">' + esc(T("wel.editors_sub")) + '</span></span><span aria-hidden="true">›</span></a></section>';
      $("wel-n-team").onclick = function (ev) { ev.preventDefault(); VSP.replace("#meu-equip"); };
      $("wel-n-ed").onclick = function (ev) { ev.preventDefault(); location.replace("editors/"); };
    }
    draw();
  } };

  /** First visit (no tab or page in the address): the welcome, once. */
  // 🧭 vsp-v74: «On és cada cosa», on Inici after the welcome, until «Entesos»
  VSP.showTour = function () {
    var box = $("tour-sec");
    if (!box || VSP.store("welcomed") !== "1" || VSP.store("tour") === "1") { if (box) box.hidden = true; return; }
    box.innerHTML = "<h2>" + esc(T("tour.h")) + "</h2><ul>" + ["tour.inici", "tour.equips", "tour.agenda", "tour.club", "tour.live"].map(function (k) {
      return "<li>" + esc(T(k)) + "</li>";
    }).join("") + '</ul><button class="btn primary" id="tour-ok">' + esc(T("tour.ok")) + "</button>";
    box.hidden = false;
    $("tour-ok").onclick = function () { VSP.store("tour", "1"); box.hidden = true; };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { VSP.showTour(); });
  else setTimeout(VSP.showTour, 0);

  VSP.maybeWelcome = function () {
    if (VSP.store("welcomed") === "1") return;
    var h = (location.hash || "").replace(/^#/, "");
    if (h && VSP.TABS.indexOf(h) < 0) return;   // opened from a link to a page (a match, an invitation…): not now
    if (VSP.favs().length) { VSP.store("welcomed", "1"); return; }   // already using the web before the welcome existed
    VSP.go("#benvinguda");
  };
})();
