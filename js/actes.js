/* 📋 vsp-v105 (app 01.77.01): the official match sheets in digital form (#acta/{match}). They are transcribed on the
 * club's PC, only with jersey numbers, and kept here as files: club/actes/llista.json and club/actes/{match}.json.
 * No database reads. Same files and same look as the app (actes/ActaScreen.kt). */
(function () {
  "use strict";
  var VSP = window.VSP, esc = VSP.esc, list = null;
  var A = VSP.actes = {
    /** Which matches have one (asked once per visit). */
    ids: function () {
      if (!list) list = VSP.getJson("club/actes/llista.json").then(function (r) { return (r.ids || []).map(String); }).catch(function () { list = null; return []; });
      return list;
    },
    /** The line-up as it stands on court, net on top: IV III II / V VI I (3x3: I II III). Pure: tested. */
    court: function (l) {
      var pos = ["I", "II", "III", "IV", "V", "VI"], order = l.length === 6 ? [3, 2, 1, 4, 5, 0] : l.map(function (x, i) { return i; });
      return order.map(function (i) { return [l[i], pos[i]]; });
    },
    won: function (a, k) { var o = k === "l" ? "v" : "l"; return a.sets.filter(function (s) { return s[k] > s[o]; }).length; },
    /** Only the federation's own site. Pure: tested. */
    photo: function (u) {
      u = String(u || "").trim(); if (!u) return null;
      if (u.indexOf("//") === 0) u = "https:" + u; else if (!/^https?:/i.test(u)) u = "https://resultadosvoleibol.isquad.es/" + u.replace(/^\/+/, "");
      return /^https:\/\/([a-z0-9-]+\.)*isquad\.es\//i.test(u) ? u : null;
    },
    html: function (a, photo) {
      var t = VSP.t, n = function (s) { return esc(String(s).replace(":", "-")); };
      var own = function (k) { return VSP.crests.own(a[k]); }, cls = { l: own("l") || !own("v") ? "us" : "them" }; cls.v = cls.l === "us" ? "them" : "us";
      var name = { l: esc(VSP.niceTeam(a.l)), v: esc(VSP.niceTeam(a.v)) };
      var head = '<section><div class="meta center">' + esc(VSP.titleCase(a.co || "")) + "<br>" + esc(String(a.data || "").split("-").reverse().join("/") +
        (a.hi ? " · " + a.hi : "") + (a.hf ? " – " + a.hf : "")) + '</div><div class="ac-score"><div>' + VSP.crest(a.l) + "<b>" + name.l + '</b></div><span class="bigscore">' +
        A.won(a, "l") + " - " + A.won(a, "v") + "</span><div>" + VSP.crest(a.v) + "<b>" + name.v + '</b></div></div><table class="ac-t"><tr><th></th>' +
        a.sets.map(function (s, i) { return "<th>" + (i + 1) + "</th>"; }).join("") + "<th>" + esc(t("ac.points")) + "</th></tr>" +
        ["l", "v"].map(function (k) {
          var o = k === "l" ? "v" : "l";
          return '<tr><td><i class="' + cls[k] + '"></i>' + name[k] + "</td>" + a.sets.map(function (s) { return s[k] > s[o] ? "<td><b>" + Number(s[k]) + "</b></td>" : "<td>" + Number(s[k]) + "</td>"; }).join("") +
            "<td>" + a.sets.reduce(function (x, s) { return x + Number(s[k]); }, 0) + "</td></tr>";
        }).join("") + (a.sets.some(function (s) { return s.min; }) ? '<tr class="muted"><td>' + esc(t("ac.length")) + "</td>" +
        a.sets.map(function (s) { return "<td>" + (s.min ? Number(s.min) + "'" : "—") + "</td>"; }).join("") + "<td></td></tr>" : "") + "</table></section>";
      var side = function (s, k) {
        var l = s["f" + k], to = s["t" + k] || [], su = s["c" + k] || [];
        return '<div><b class="ac-n">' + name[k] + "</b>" + (l && l.length ? '<div class="ac-c ' + cls[k] + '">' + A.court(l).map(function (p) { return "<span>" + Number(p[0]) + "<small>" + p[1] + "</small></span>"; }).join("") + "</div>"
          : '<p class="muted">' + esc(t("ac.unread")) + "</p>") + "<p>⏱ " + esc(t("ac.timeouts")) + ": " + (to.map(n).join(" · ") || esc(t("ac.none"))) + "</p><p>🔁 " + esc(t("ac.subs")) + ": " +
          (su.length ? su.map(function (x) { return "<br>" + Number(x[0]) + " → " + Number(x[1]) + ' <span class="muted">' + n(x[2]) + (x[3] ? " (" + esc(t("ac.back", String(x[3]).replace(":", "-"))) + ")" : "") + "</span>"; }).join("") : esc(t("ac.none"))) + "</p></div>";
      };
      var notes = (a.obs ? [a.obs] : []).concat((a.sancions || []).map(function (x) { return "🟨 " + x; }));
      return head + a.sets.map(function (s, i) {
        return '<section><details class="ac-d"' + (i ? "" : " open") + "><summary>Set " + (i + 1) + "<span>" + Number(s.l) + " - " + Number(s.v) + '</span></summary><div class="ac-two">' + side(s, "l") + side(s, "v") + "</div></details></section>";
      }).join("") + (notes.length ? "<section><h2>📝 " + esc(t("ac.notes")) + "</h2><p>" + notes.map(esc).join("<br>") + "</p></section>" : "") +
        (a.detall && a.detall.length ? '<section class="ac-w"><h2>⚠️ ' + esc(t("ac.doubts")) + "</h2><p>" + a.detall.map(function (x) { return "• " + esc(x); }).join("<br>") + "</p></section>" : "") +
        '<div class="row ac-b">' + (photo ? '<a class="btn ghost small" href="' + esc(photo) + '" target="_blank" rel="noopener">🏛️ ' + esc(t("ac.photo")) + "</a>" : "") +
        '<button class="btn ghost small" id="ac-share">📤 ' + esc(t("ac.share")) + '</button></div><p class="meta center">' + esc(t("ac.foot")) + "</p>";
    }
  };

  VSP.pages.acta = { tab: "agenda", render: function (id, el, title) {
    title("📋 " + VSP.t("ac.title"));
    el.innerHTML = '<div class="empty">' + esc(VSP.t("common.loading")) + "</div>";
    if (!/^\d{1,12}$/.test(String(id))) { el.innerHTML = '<div class="empty">' + esc(VSP.t("ac.missing")) + "</div>"; return; }
    VSP.getJson("club/actes/" + id + ".json").then(function (a) {
      if (!el.isConnected || location.hash.indexOf("#acta/" + id) !== 0) return;
      var m = VSP.matchById[id];
      el.innerHTML = A.html(a, m && A.photo(m.acta));
      el.querySelector("#ac-share").onclick = function () {
        var text = "🏐 " + VSP.niceTeam(a.l) + " " + A.won(a, "l") + " - " + A.won(a, "v") + " " + VSP.niceTeam(a.v) + "\n" +
          a.sets.map(function (s) { return s.l + "-" + s.v; }).join(" · ") + "\n📋 " + location.origin + location.pathname + "#acta/" + id;
        if (navigator.share) navigator.share({ text: text }).catch(function () {});
        else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
      };
    }).catch(function (e) {
      if (location.hash.indexOf("#acta/" + id) === 0) el.innerHTML = '<div class="empty">' + esc(VSP.t(/404/.test(e && e.message) ? "ac.missing" : "err.network")) + "</div>";
    });
  } };
})();
