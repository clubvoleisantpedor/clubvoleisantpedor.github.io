/* 😂 Dia dels Sants Innocents (28 December, app 01.72.05 season/Innocents.kt): that day Inici shows a «very serious»
 * notice from the federation and the club; accepting the «new rules» brings a rain of volleyballs and llufes and the
 * «INNOCENT!». The web cannot send a notification by itself (iPhone): the card on Inici is the hook. */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc, T = function () { return VSP.t.apply(null, arguments); };
  /** Pure: is it the day? (today "AAAA-MM-DD"). */
  VSP.innDay = function (today) { return /-12-28$/.test(today || ""); };
  function year() { return String(VSP.today()).slice(0, 4); }
  function accepted() { return VSP.store("innocents") === year(); }

  function card() {
    var box = $("innocents-sec");
    if (!box) return;
    if (!VSP.innDay(VSP.today()) || accepted()) { box.hidden = true; return; }
    box.innerHTML = '<a class="inn-card" href="#innocents" data-href="#innocents"><b>' + esc(T("inn.notif_title")) + "</b><span>" + esc(T("inn.notif_text")) + "</span></a>";
    box.hidden = false;
  }

  VSP.pages.innocents = { tab: "inici", render: function (arg, el, title) {
    title(T("inn.screen_title"));
    el.innerHTML = '<section class="inn"><img src="icons/icon-192.png" alt="" width="110" height="110">' +
      "<h2>" + esc(T("inn.heading")) + "</h2><p>" + esc(T("inn.greeting")) + "</p><p>" + esc(T("inn.intro")) + "</p>" +
      [["inn.rule1_title", "inn.rule1"], ["inn.rule2_title", "inn.rule2"]].map(function (r) { return '<div class="box"><b>' + esc(T(r[0])) + "</b><p>" + esc(T(r[1])) + "</p></div>"; }).join("") +
      "<p>" + esc(T("inn.confirm")) + '</p><button type="button" class="btn primary" id="inn-ok" style="width:100%">' + esc(T("inn.accept")) + "</button></section>";
    $("inn-ok").onclick = function () { if (!accepted()) VSP.store("innocents_at", String(Date.now())); VSP.store("innocents", year()); fool(); card(); };
  } };

  /** 🏐 and llufes falling, and the message. */
  function fool() {
    var layer = document.createElement("div");
    layer.className = "inn-rain"; layer.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 34; i++) {
      var s = document.createElement("span");
      s.textContent = i % 2 ? "🏐" : "";
      if (!(i % 2)) s.className = "llufa";
      s.style.left = (Math.random() * 100) + "vw";
      s.style.animationDuration = (2.8 + Math.random() * 2.6) + "s";
      s.style.animationDelay = (-Math.random() * 4) + "s";
      s.style.fontSize = (24 + Math.random() * 24) + "px";
      layer.appendChild(s);
    }
    var msg = document.createElement("div");
    msg.className = "inn-msg"; msg.setAttribute("role", "alert");
    msg.innerHTML = "<b>" + esc(T("inn.fooled_big")) + "</b><p>" + esc(T("inn.fooled")) + '</p><button type="button" class="btn ghost">' + esc(T("common.close")) + "</button>";
    msg.querySelector("button").onclick = function () { layer.remove(); msg.remove(); VSP.go("#inici"); };
    document.body.appendChild(layer); document.body.appendChild(msg);
  }

  // I6 the fake transfer news (until it is opened)
  function news() {
    var box = $("inn-news-sec");
    if (!box) return;
    if (!VSP.innDay(VSP.today()) || VSP.store("innocents_news") === year()) { box.hidden = true; return; }
    box.innerHTML = '<button type="button" class="inn-news" id="inn-news"><b>' + esc(T("inn.news_title")) + "</b><span>" + esc(T("inn.news_text")) + "</span></button>";
    box.hidden = false;
    $("inn-news").onclick = function () {
      VSP.store("innocents_news", year()); box.hidden = true;
      var m = document.createElement("div"); m.className = "inn-msg"; m.setAttribute("role", "alert");
      m.innerHTML = "<b>" + esc(T("inn.fooled_big")) + "</b><p>" + esc(T("inn.news_reveal")) + '</p><button type="button" class="btn ghost">😂</button>';
      m.querySelector("button").onclick = function () { m.remove(); };
      document.body.appendChild(m);
    };
  }
  // I7 upside down for 2 s, the next time the web is opened after the notice was read (once a year)
  function flip() {
    var at = Number(VSP.store("innocents_at")) || 0;
    if (!VSP.innDay(VSP.today()) || !accepted() || VSP.store("innocents_flip") === year() || Date.now() - at < 60000) return;
    VSP.store("innocents_flip", year());
    setTimeout(function () {
      document.documentElement.classList.add("inn-flip");
      var m = document.createElement("div"); m.className = "inn-msg"; m.innerHTML = "<b>" + esc(T("inn.flip")) + "</b>"; document.documentElement.appendChild(m);
      setTimeout(function () { document.documentElement.classList.remove("inn-flip"); m.remove(); }, 2400);
    }, 1200);
  }
  function all() { card(); news(); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) flip(); });
  window.addEventListener("hashchange", all);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { all(); flip(); }); else setTimeout(function () { all(); flip(); }, 0);
})();
