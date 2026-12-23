/*
 * 🛠️ vsp-v119 eines de l'organització del torneig propi (torneig/index.html#org…): només per als administradors i els
 * organitzadors que un administrador posa a la llista «org» (docs/firestore.rules). Fa servir la sessió de la zona d'editors.
 * TO1 tauler · TO2/TI5/TO11 inscripcions · TO3/TO5/TO12 calendari · TO4 resultats i accés de taula · TW6 anuncis ·
 * TO6/TO7/TO9 tasques, voluntaris i comptes · TO14 missatges · configuració, TW9 cartell, TO8 organitzadors, TO10 duplicar ·
 * TO13 imprimir i CSV.
 */
(function () {
  "use strict";
  var VSP = window.VSP, esc = VSP.esc, $ = function (id) { return document.getElementById(id); };
  var L = VSP.trn, D = VSP.trnData;
  var P = function (s) { return VSP.trnPath(s); };
  var nowTs = function () { return VSP.ts(new Date().toISOString()); };
  var SUB = [["org", "📊 Tauler"], ["org-ins", "✋ Inscripcions"], ["org-cal", "🗓️ Calendari"], ["org-res", "🏐 Resultats"], ["org-ann", "📣 Anuncis"],
    ["org-equip", "✅ Tasques i voluntaris"], ["org-msg", "💬 Missatges"], ["org-config", "⚙️ Configuració"]];
  var contacts = null, priv = {};
  function fail(e) { VSP.toast("No s'ha pogut desar: " + VSP.errText(e)); }
  function saveT(fields) { return VSP.fs.update(P(), Object.assign(fields, { editat: nowTs() })).then(function () { Object.assign(D.t, fields); }); }
  function loadContacts() { return contacts ? Promise.resolve(contacts) : VSP.fs.list(P("contactes")).then(function (l) { contacts = {}; l.forEach(function (c) { contacts[c.id] = c; }); return contacts; }); }
  function loadPriv(k) { return priv[k] ? Promise.resolve(priv[k]) : VSP.fs.get(P("privat/" + k)).then(function (d) { priv[k] = d || {}; return priv[k]; }); }
  function savePriv(k, data) { priv[k] = data; var c = Object.assign({}, data); delete c.id; return VSP.fs.set(P("privat/" + k), c); }
  function saveCal() { var c = { grups: D.cal.grups || {}, p: D.cal.p || [], editat: nowTs() }; return VSP.fs.set(P("dades/calendari"), c); }
  function team(id) { return VSP.trnTeam(id); }
  function rerender() { VSP.trnRoute(); }
  function on(id, ev, fn) { var e = $(id); if (e) e.addEventListener(ev, fn); }
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }

  var O = VSP.trnOrg = {};
  /** No hi ha cap edició: un administrador la crea (amagada). */
  O.create = function () {
    var y = new Date().getFullYear() + 1;
    $("trn-body").innerHTML = '<div class="card form"><b>🏆 Encara no hi ha cap torneig</b><p class="meta">Es crearà amagat: només el veuran els administradors fins que el publiquis.</p>' +
      '<label for="oc-ed">Edició (any)</label><input id="oc-ed" inputmode="numeric" maxlength="4" value="' + y + '">' +
      '<label for="oc-nom">Nom</label><input id="oc-nom" maxlength="80" value="1r Torneig Vòlei Santpedor ' + y + '">' +
      '<p><button class="btn primary" id="oc-go" type="button">Crea el torneig</button></p><p id="oc-msg" class="err"></p></div>';
    on("oc-go", "click", function () {
      var ed = $("oc-ed").value.trim(), nom = $("oc-nom").value.trim();
      if (!/^\d{4}$/.test(ed) || nom.length < 2) { $("oc-msg").textContent = "Escriu l'any (4 xifres) i el nom."; return; }
      VSP.fs.set("torneig/" + ed, { nom: nom, edicio: ed, publicat: false, org: [], insOberta: false, tancaMs: 0, baixaMs: 0, data: "", fins: "", pistes: 3, minuts: 30,
        categories: [{ id: "alevi", nom: "Aleví", places: 8, preu: 0 }, { id: "infantil", nom: "Infantil", places: 8, preu: 0 }, { id: "cadet", nom: "Cadet", places: 6, preu: 0 }],
        franges: ["0900", "1100", "1300", "1500", "1700"], calen: { barra: 2, taula: 2, cotxes: 0, muntatge: 4, arbitre: 0 },
        autor: VSP.trnUid, creat: nowTs() })
        .then(function () { return VSP.fs.set("torneig/" + ed + "/privat/tasques", { l: L.TASKS.map(function (t, i) { return { id: "t" + i, t: t, qui: "", data: "", fet: false }; }) }); })
        .then(function () { location.hash = "#org-config"; location.reload(); }, function (e) { $("oc-msg").textContent = VSP.errText(e); });
    });
  };

  O.render = function (body, h) {
    var nav = '<nav class="trn-row">' + SUB.map(function (x) { return '<a class="chip" href="#' + x[0] + '"' + (h === x[0] ? ' style="background:var(--chip-on);color:var(--chip-on-ink)"' : "") + ">" + x[1] + "</a>"; }).join("") + "</nav>";
    body.innerHTML = nav + '<div id="og"><p class="meta">Carregant…</p></div>';
    var box = $("og");
    ({ org: dash, "org-ins": ins, "org-cal": cal, "org-res": res, "org-ann": ann, "org-equip": equip, "org-msg": msg, "org-config": config }[h] || dash)(box);
  };

  // ---------- TO1 tauler
  function dash(box) {
    var t = D.t, now = new Date(), ph = L.phase(t, D.ins, now);
    Promise.all([loadPriv("tasques"), VSP.fs.list(P("interessats")).catch(function () { return []; })]).then(function (r) {
      var tasks = (r[0].l || []), today = VSP.today(), late = tasks.filter(function (x) { return !x.fet && x.data && x.data < today; });
      var h = [];
      if (!t.publicat) h.push('<p class="trn-warn">🔒 El torneig és <b>amagat</b>: només el veuen els administradors' + ((t.org || []).length ? " i els organitzadors" : "") + ". " + (D.admin ? "Es publica a Configuració." : "") + "</p>");
      var next = { aviat: "Omple la informació i la normativa, i obre les inscripcions quan tingueu les dates.", obert: "Revisa les inscripcions noves i marca els pagaments.",
        ple: "Totes les categories són plenes: gestiona la llista d'espera.", tancat: "Fes els grups i el calendari, i assigna àrbitres i taula.",
        joc: "Posa els resultats i avisa dels retards.", acabat: "Publica els campions, l'àlbum i l'enquesta." }[ph];
      h.push('<div class="card soft"><b>' + esc(L.PHASES[ph]) + "</b><p>👉 " + esc(next) + "</p></div>");
      h.push('<div class="trn-stat">' + (t.categories || []).map(function (c) {
        var l = D.ins.filter(function (i) { return i.cat === c.id; }), u = L.used(D.ins, c.id), unpaid = l.filter(function (i) { return i.estat === "acceptada" && !i.pagat; }).length;
        var wait = l.filter(function (i) { return i.estat === "espera"; }).length, pend = l.filter(function (i) { return i.estat === "pendent"; }).length;
        var free = c.places ? c.places - u : 1, fw = L.firstWaiting(D.ins, c.id);
        return '<div class="card"><span class="meta">' + esc(c.nom) + "</span><b>" + u + (c.places ? "/" + c.places : "") + "</b>" +
          (c.places ? '<div class="trn-bar' + (free <= 0 ? " full" : "") + '"><i style="width:' + Math.min(100, Math.round(u * 100 / c.places)) + '%"></i></div>' : "") +
          '<p class="meta">' + [pend ? pend + " per revisar" : "", unpaid ? unpaid + " per pagar" : "", wait ? wait + " en espera" : ""].filter(Boolean).join(" · ") + "</p>" +
          (fw && free > 0 ? '<button class="btn ghost" data-up="' + esc(fw.id) + '" type="button">⬆️ Puja ' + esc(fw.equip) + "</button>" : "") + "</div>";
      }).join("") + '<div class="card"><span class="meta">🔔 Interessats</span><b>' + r[1].length + '</b><p class="meta">Han tocat «Avisa\'m»</p></div>' +
        '<div class="card"><span class="meta">✅ Tasques</span><b>' + tasks.filter(function (x) { return x.fet; }).length + "/" + tasks.length + "</b>" + (late.length ? '<p class="err">' + late.length + " endarrerides</p>" : "") + "</div></div>");
      if (late.length) h.push("<h3>⏰ Tasques endarrerides</h3>" + late.map(function (x) { return '<div class="card">' + esc(x.t) + ' <span class="meta">· ' + esc(x.qui || "sense responsable") + " · " + esc(VSP.fmtDate(x.data)) + "</span></div>"; }).join(""));
      // TW11: quan s'obren les inscripcions, l'avís surt amb els avisos del club
      h.push('<div class="card"><b>📣 Avís d\'obertura per als interessats</b><p class="meta">Copia el text i publica\'l com a avís del club a la zona d\'editors: arriba als mòbils amb l\'app i al web.</p>' +
        '<textarea id="od-txt" class="grow" readonly>🏆 S\'han obert les inscripcions del ' + esc(t.nom) + "! Inscriviu el vostre equip: " + esc(location.origin + location.pathname) + "#inscripcio</textarea>" +
        '<p class="trn-row"><button class="btn ghost" id="od-copy" type="button">Copia</button><a class="btn ghost" href="../editors/">Zona d\'editors ›</a></p></div>');
      h.push('<p class="trn-row"><a class="btn ghost" href="#imprimeix">🖨️ Imprimir</a><a class="btn ghost" href="#tv">📺 Pantalla del pavelló</a><a class="btn ghost" href="#taula">📋 Accés de taula</a></p>');
      box.innerHTML = h.join("");
      on("od-copy", "click", function () { try { navigator.clipboard.writeText($("od-txt").value); VSP.toast("Copiat"); } catch (e) {} });
      each("[data-up]", function (b) { b.addEventListener("click", function () {
        VSP.fs.update(P("inscripcions/" + b.dataset.up), { estat: "pendent", editat: nowTs() }).then(function () { return VSP.trnReload(); }).then(rerender, fail); }); });
    });
  }

  // ---------- TO2 / TI5 / TO11 inscripcions
  function ins(box) {
    var t = D.t;
    loadContacts().then(function (cs) {
      var h = ['<div class="trn-row"><button class="btn ghost" id="oi-csv" type="button">⬇️ CSV</button><button class="btn ghost" id="oi-own" type="button">🏠 Inscriu equips del club</button></div><div id="oi-ownbox"></div>'];
      (t.categories || []).forEach(function (c) {
        var l = D.ins.filter(function (i) { return i.cat === c.id; }).sort(function (a, b) { return a.ordre - b.ordre; });
        h.push("<h3>" + esc(c.nom) + " · " + L.used(D.ins, c.id) + (c.places ? "/" + c.places : "") + "</h3>" + (l.length ? l.map(function (i) {
          var k = cs[i.id] || {};
          return '<div class="card trn-ins"><div class="top"><b>' + esc(i.equip) + " · " + esc(i.club) + (i.propi ? " 🏠" : "") + '</b><span class="trn-st ' + esc(i.estat) + '">' + esc(L.STATES[i.estat]) + "</span></div>" +
            '<span class="meta">' + esc(i.color) + " · " + i.jugadores + " jugadores · " + (i.pagat ? "💶 pagat" : "💶 per pagar") + (i.checkin ? " · ✅ ha arribat" : "") + "</span>" +
            (k.nom ? '<span class="meta">👤 ' + esc(k.nom) + (k.tel ? " · 📞 " + esc(k.tel) : "") + (k.email ? " · ✉️ " + esc(k.email) : "") + "</span>" : "") +
            (i.motiu ? '<span class="meta">Motiu: ' + esc(i.motiu) + "</span>" : "") +
            '<div class="trn-row">' + (i.estat !== "acceptada" ? '<button class="btn ghost" data-st="acceptada" data-id="' + esc(i.id) + '" type="button">✅ Accepta</button>' : "") +
            (i.estat !== "espera" ? '<button class="btn ghost" data-st="espera" data-id="' + esc(i.id) + '" type="button">🕒 Espera</button>' : "") +
            (i.estat !== "rebutjada" ? '<button class="btn ghost" data-st="rebutjada" data-id="' + esc(i.id) + '" type="button">❌ No</button>' : "") +
            '<button class="btn ghost" data-pay="' + esc(i.id) + '" type="button">' + (i.pagat ? "↩️ Treu pagat" : "💶 Pagat") + "</button>" +
            '<button class="btn ghost" data-in="' + esc(i.id) + '" type="button">' + (i.checkin ? "↩️ No ha arribat" : "📍 Ha arribat") + "</button>" +
            '<a class="btn ghost" href="#ins-' + esc(i.id) + '">🔗</a></div></div>';
        }).join("") : '<p class="meta">Encara cap equip.</p>'));
      });
      // TO11 check-in: equips que juguen d'aquí a 30 minuts i no han arribat
      if (L.phase(t, D.ins, new Date()) === "joc") {
        var hm = VSP.pad(new Date().getHours()) + ":" + VSP.pad(new Date().getMinutes()), soon = L.addMin(hm, 30), miss = {};
        L.resolve(t, D.cal, D.res).forEach(function (m) { if ((m.data || t.data) === VSP.today() && m.hora >= hm && m.hora <= soon) [m.a, m.b].forEach(function (x) {
          var i = D.ins.filter(function (y) { return y.id === x; })[0]; if (i && !i.checkin) miss[x] = m.hora; }); });
        var mk = Object.keys(miss); if (mk.length) h.unshift('<p class="trn-warn">⚠️ Juguen aviat i no han arribat: ' + mk.map(function (x) { return esc(team(x)) + " (" + esc(miss[x]) + ")"; }).join(", ") + "</p>");
      }
      box.innerHTML = h.join("");
      on("oi-csv", "click", function () { VSP.download("inscripcions-torneig.csv", "text/csv", L.csv(t, D.ins, cs)); });
      on("oi-own", "click", function () { ownForm($("oi-ownbox")); });
      each("[data-st]", function (b) { b.addEventListener("click", function () {
        var st = b.dataset.st, ch = { estat: st, editat: nowTs() };
        if (st === "rebutjada") { var w = prompt2(b); if (w === null) return; ch.motiu = w.slice(0, 200); }
        VSP.fs.update(P("inscripcions/" + b.dataset.id), ch).then(function () { return VSP.trnReload(); }).then(rerender, fail);
      }); });
      each("[data-pay]", function (b) { b.addEventListener("click", function () { var i = find(b.dataset.pay);
        VSP.fs.update(P("inscripcions/" + i.id), { pagat: !i.pagat, editat: nowTs() }).then(function () { i.pagat = !i.pagat; rerender(); }, fail); }); });
      each("[data-in]", function (b) { b.addEventListener("click", function () { var i = find(b.dataset.in);
        VSP.fs.update(P("inscripcions/" + i.id), { checkin: !i.checkin, editat: nowTs() }).then(function () { i.checkin = !i.checkin; rerender(); }, fail); }); });
    });
  }
  function find(id) { return D.ins.filter(function (i) { return i.id === id; })[0]; }
  // el motiu en un camp de la mateixa targeta (sense finestres del navegador)
  function prompt2(b) {
    var card = b.closest(".card"), f = card.querySelector(".oi-why");
    if (!f) { card.insertAdjacentHTML("beforeend", '<div class="oi-why trn-row"><input class="grow" maxlength="200" placeholder="Motiu (el veurà qui l\'ha inscrit)"><button class="btn ghost" type="button">Confirma</button></div>');
      f = card.querySelector(".oi-why"); f.querySelector("button").addEventListener("click", function () { b.dataset.why = f.querySelector("input").value.trim() || "-"; b.click(); }); return null; }
    var w = b.dataset.why; delete b.dataset.why; return w === "-" ? "" : w;
  }
  function ownForm(box) {
    var t = D.t;
    box.innerHTML = '<div class="card form"><b>🏠 Equips del club</b><p class="meta">S\'inscriuen ja acceptats i ocupen plaça.</p>' + VSP.TEAMS.map(function (x) {
      return '<label class="check"><input type="checkbox" value="' + x.id + '"> ' + esc(x.name) + '</label><select data-team="' + x.id + '">' + (t.categories || []).map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nom) + "</option>"; }).join("") + "</select>";
    }).join("") + '<p><button class="btn primary" id="oo-go" type="button">Inscriu-los</button></p></div>';
    on("oo-go", "click", function () {
      var picks = Array.prototype.filter.call(box.querySelectorAll("input[type=checkbox]"), function (c) { return c.checked; });
      var w = picks.map(function (c, n) {
        var x = VSP.team(c.value), id = "club" + x.id;
        return { create: P("inscripcions/" + id), data: { club: "CV Santpedor", equip: x.name, cat: box.querySelector('[data-team="' + x.id + '"]').value, color: "verd", jugadores: 10,
          estat: "acceptada", motiu: "", pagat: true, checkin: false, propi: Number(x.id), owner: VSP.trnUid, creat: nowTs(), ordre: Date.now() + n } };
      });
      if (!w.length) return;
      VSP.fs.commit(w).then(function () { return VSP.trnReload(); }).then(rerender, fail);
    });
  }

  // ---------- TO3 / TO5 / TO12 calendari
  function cal(box) {
    var t = D.t, today = VSP.today();
    var h = ['<div class="card form"><b>🎲 Grups i calendari</b><p class="meta">Fa servir els equips acceptats. Si ja hi ha calendari, el substitueix (els resultats es conserven pel número de partit).</p>' +
      '<div class="two"><div><label for="oc-data">Dia</label><input id="oc-data" type="date" value="' + esc(t.data || "") + '"></div><div><label for="oc-ini">Primer partit</label><input id="oc-ini" type="time" value="' + esc(t.hora || "09:00") + '"></div></div>' +
      '<div class="two"><div><label for="oc-pis">Pistes</label><input id="oc-pis" type="number" min="1" max="12" value="' + (t.pistes || 3) + '"></div><div><label for="oc-min">Minuts per partit</label><input id="oc-min" type="number" min="10" max="120" value="' + (t.minuts || 30) + '"></div></div>' +
      (t.categories || []).map(function (c) {
        var n = D.ins.filter(function (i) { return i.cat === c.id && i.estat === "acceptada"; }).length;
        return '<label for="oc-g-' + esc(c.id) + '">' + esc(c.nom) + " (" + n + ' equips): grups</label><input id="oc-g-' + esc(c.id) + '" type="number" min="1" max="8" value="' + Math.max(1, Math.round(n / 4)) + '">';
      }).join("") + '<label class="check"><input type="checkbox" id="oc-rnd" checked> Sorteig a l\'atzar (si no, per ordre d\'inscripció com a caps de sèrie)</label>' +
      '<p><button class="btn primary" id="oc-gen" type="button">Genera els grups i el calendari</button></p></div>'];
    var cf = L.conflicts(L.resolve(t, D.cal, D.res));
    if (D.cal.p.length) {
      h.push(cf.length ? '<div class="trn-warn"><b>⚠️ ' + cf.length + " avisos</b>" + cf.slice(0, 12).map(function (c) {
        return "<p>" + esc(c.slot) + " · " + esc({ doble: "juga dos partits alhora", arbitre: "arbitra mentre juga", seguit: "juga dues franges seguides", pista: "dos partits a la mateixa pista" }[c.kind]) + (c.team ? ": " + esc(team(c.team)) : "") + "</p>"; }).join("") + "</div>"
        : '<p class="meta">✅ Cap conflicte al calendari.</p>');
      // eliminatòries
      h.push('<div class="card form"><b>🏆 Eliminatòries</b><p class="meta">Es creen ara amb «1r A», «2n B»… i s\'omplen soles quan s\'acaba cada grup.</p>' + (t.categories || []).map(function (c) {
        return '<label for="ok-' + esc(c.id) + '">' + esc(c.nom) + ': classificats per grup</label><input id="ok-' + esc(c.id) + '" type="number" min="0" max="4" value="2">'; }).join("") +
        '<div class="two"><div><label for="ok-ini">Primera hora</label><input id="ok-ini" type="time" value=""></div><div></div></div><p><button class="btn ghost" id="ok-gen" type="button">Afegeix les eliminatòries</button></p></div>');
      // TO12 retards
      h.push('<div class="card form"><b>⏱️ Endarrerir partits</b><div class="two"><div><label for="os-pis">Pista</label><select id="os-pis"><option value="0">Totes</option>' +
        Array.apply(null, Array(t.pistes || 3)).map(function (_, i) { return '<option value="' + (i + 1) + '">Pista ' + (i + 1) + "</option>"; }).join("") + '</select></div>' +
        '<div><label for="os-min">Minuts</label><input id="os-min" type="number" min="-60" max="120" value="15"></div></div>' +
        '<label for="os-from">Des de l\'hora</label><input id="os-from" type="time" value="' + VSP.pad(new Date().getHours()) + ":" + VSP.pad(new Date().getMinutes()) + '">' +
        '<label class="check"><input type="checkbox" id="os-ann" checked> Avisa-ho als anuncis i a la pantalla</label><p><button class="btn ghost" id="os-go" type="button">Endarrereix</button></p></div>');
      h.push("<h3>Partits</h3>" + D.cal.p.map(function (m, idx) {
        var p = D.cal.p;
        return '<details class="card"><summary>' + esc((m.hora || "—") + " · P" + (m.pista || "?") + " · " + L.catName(t, m.cat) + " · " + (m.a ? team(m.a) : L.refLabel(m.aDe, p)) + " – " + (m.b ? team(m.b) : L.refLabel(m.bDe, p))) + "</summary>" +
          '<div class="form"><div class="two"><div><label>Hora</label><input data-f="hora" data-i="' + idx + '" type="time" value="' + esc(m.hora || "") + '"></div><div><label>Pista</label><input data-f="pista" data-i="' + idx + '" type="number" min="1" max="12" value="' + (m.pista || "") + '"></div></div>' +
          '<label>Àrbitre (equip)</label><select data-f="arb" data-i="' + idx + '"><option value="">—</option>' + D.ins.filter(function (i) { return i.estat === "acceptada"; }).map(function (i) { return '<option value="' + esc(i.id) + '"' + (i.id === m.arb ? " selected" : "") + ">" + esc(i.equip) + "</option>"; }).join("") + "</select>" +
          '<label>Taula (qui la porta)</label><input data-f="taula" data-i="' + idx + '" maxlength="40" value="' + esc(m.taula || "") + '">' +
          '<label>Directe (enllaç de YouTube)</label><input data-f="emet" data-i="' + idx + '" maxlength="300" value="' + esc(m.emet || "") + '" placeholder="https://youtube.com/…"></div></details>';
      }).join("") + '<p><button class="btn primary" id="oc-save" type="button">Desa els canvis dels partits</button></p>');
    }
    box.innerHTML = h.join("");
    on("oc-gen", "click", function () {
      var all = [], grups = {}, teams = {}, n = 0;
      (t.categories || []).forEach(function (c) {
        var ids = D.ins.filter(function (i) { return i.cat === c.id && i.estat === "acceptada"; }).sort(function (a, b) { return a.ordre - b.ordre; }).map(function (i) { return i.id; });
        if (ids.length < 2) return;
        var g = L.drawGroups(ids, Math.max(1, Math.min(8, parseInt($("oc-g-" + c.id).value, 10) || 1)), $("oc-rnd").checked ? Math.random : null);
        grups[c.id] = {}; teams[c.id] = ids;
        var rounds = g.map(function (gi, k) { grups[c.id][L.groupName(k)] = gi; return L.roundRobin(gi); });
        var maxR = Math.max.apply(null, rounds.map(function (r) { return r.length; }));
        for (var r = 0; r < maxR; r++) rounds.forEach(function (rr, k) { (rr[r] || []).forEach(function (pr) { all.push({ id: "m" + (++n), cat: c.id, fase: "grup", grup: L.groupName(k), a: pr[0], b: pr[1] }); }); });
      });
      // intercala les categories per ronda perquè totes juguin des del principi
      all.sort(function (a, b) { return Number(a.id.slice(1)) - Number(b.id.slice(1)); });
      var p = L.schedule(all, { pistes: parseInt($("oc-pis").value, 10) || 1, inici: $("oc-ini").value || "09:00", minuts: parseInt($("oc-min").value, 10) || 30, data: $("oc-data").value, teams: teams });
      D.cal = { grups: grups, p: p };
      // el document de resultats ha d'existir perquè la taula hi pugui escriure (només «update»)
      VSP.fs.get(P("dades/resultats")).then(function (d) { if (!d) return VSP.fs.set(P("dades/resultats"), {}); }).catch(function () {});
      Promise.all([saveCal(), saveT({ pistes: parseInt($("oc-pis").value, 10) || 1, minuts: parseInt($("oc-min").value, 10) || 30, hora: $("oc-ini").value || "09:00" })])
        .then(function () { VSP.toast("Calendari fet: " + p.length + " partits"); rerender(); }, fail);
    });
    on("ok-gen", "click", function () {
      var add = [], max = 0;
      D.cal.p.forEach(function (m) { var x = /^k(\d+)_/.exec(m.id); if (x) max = Math.max(max, +x[1]); });
      (t.categories || []).forEach(function (c) {
        var gk = Object.keys((D.cal.grups || {})[c.id] || {}).sort(), k = parseInt($("ok-" + c.id).value, 10) || 0;
        if (!gk.length || !k || D.cal.p.some(function (m) { return m.cat === c.id && m.fase !== "grup"; })) return;
        add = add.concat(L.knockout(c.id, gk, k, max + 1 + add.length));
      });
      if (!add.length) { VSP.toast("No hi ha eliminatòries per afegir"); return; }
      var last = D.cal.p.reduce(function (a, m) { return m.hora > a ? m.hora : a; }, "00:00"), ini = $("ok-ini").value || L.addMin(last, t.minuts || 30);
      // cada ronda en una franja nova, repartida per pistes
      var order = ["vuitens", "quarts", "semis", "tercer", "final"], slot = 0;
      order.forEach(function (f) {
        var l = add.filter(function (m) { return m.fase === f; }); if (!l.length) return;
        l.forEach(function (m, i) { m.hora = L.addMin(ini, (slot + Math.floor(i / (t.pistes || 1))) * (t.minuts || 30)); m.pista = (i % (t.pistes || 1)) + 1; m.data = D.cal.p[0] && D.cal.p[0].data || t.data || ""; m.arb = ""; });
        slot += Math.ceil(l.length / (t.pistes || 1)) + (f === "semis" ? 0 : 0);
      });
      D.cal.p = D.cal.p.concat(add);
      saveCal().then(function () { VSP.toast("Afegides " + add.length + " eliminatòries"); rerender(); }, fail);
    });
    on("os-go", "click", function () {
      var pista = parseInt($("os-pis").value, 10) || 0, min = parseInt($("os-min").value, 10) || 0, from = $("os-from").value || "00:00", data = D.cal.p[0] && D.cal.p[0].data || t.data || today;
      if (!min) return;
      D.cal.p = L.shift(D.cal.p, data, pista, from, min);
      var jobs = [saveCal()];
      if ($("os-ann").checked) jobs.push(VSP.fs.add(P("anuncis"), { text: (pista ? "La pista " + pista : "Totes les pistes") + (min > 0 ? " van " + min + " minuts tard" : " s'avancen " + (-min) + " minuts") + " des de les " + from + ". Els horaris ja estan canviats.",
        canvi: true, fixat: false, creat: new Date().toISOString(), caduca: new Date(Date.now() + 4 * 3600000).toISOString() }));
      Promise.all(jobs).then(function () { return VSP.trnReload(true); }).then(function () { VSP.toast("Horaris canviats"); rerender(); }, fail);
    });
    on("oc-save", "click", function () {
      each("[data-f]", function (e) { var m = D.cal.p[+e.dataset.i], f = e.dataset.f, v = e.value.trim();
        if (f === "pista") v = parseInt(v, 10) || 0; if (f === "emet" && v && !VSP.safeUrl(v)) v = ""; m[f] = v; });
      saveCal().then(function () { VSP.toast("Desat"); rerender(); }, fail);
    });
  }

  // ---------- TO4 resultats (i el codi de taula)
  function res(box) {
    var t = D.t;
    loadPriv("acces").then(function (ac) {
      var p = L.resolve(t, D.cal, D.res), open = p.filter(function (m) { return !L.played(D.res[m.id]); }), done = p.filter(function (m) { return L.played(D.res[m.id]); });
      var valid = ac.codi && ac.finsMs > Date.now();
      box.innerHTML = '<div class="card"><b>📋 Accés de taula</b><p class="meta">Qui porta la taula d\'una pista entra a <b>torneig/#taula</b> amb aquest codi i posa resultats des del seu mòbil fins a mitjanit. ' +
        (D.t.publicat ? "" : "Mentre el torneig és amagat, només funciona per a l'organització.") + "</p>" + (valid ? '<p style="font-size:28px;font-weight:700;letter-spacing:4px">' + esc(ac.codi) + "</p>" : "") +
        '<button class="btn ghost" id="or-code" type="button">' + (valid ? "🔄 Canvia el codi" : "🔑 Crea el codi d'avui") + "</button></div>" +
        "<h3>Per jugar o sense resultat (" + open.length + ")</h3>" + (open.map(resForm).join("") || '<p class="meta">Cap.</p>') +
        "<h3>Amb resultat (" + done.length + ")</h3>" + done.map(resForm).join("");
      on("or-code", "click", function () {
        var end = new Date(); end.setHours(23, 59, 0, 0);
        savePriv("acces", { codi: L.code(), finsMs: end.getTime() }).then(rerender, fail);
      });
      bindRes(box);
    });
  }
  function resForm(m) {
    var r = D.res[m.id] || {}, p = D.cal.p;
    return '<div class="card form" data-m="' + esc(m.id) + '"><b>' + esc((m.hora || "") + " · P" + (m.pista || "?") + " · " + (m.a ? team(m.a) : L.refLabel(m.aDe, p)) + " – " + (m.b ? team(m.b) : L.refLabel(m.bDe, p))) + "</b>" +
      '<div class="trn-row"><input type="number" min="0" max="5" class="rs-a" value="' + (typeof r.sa === "number" ? r.sa : "") + '" style="width:64px" aria-label="Sets del primer equip"> – ' +
      '<input type="number" min="0" max="5" class="rs-b" value="' + (typeof r.sb === "number" ? r.sb : "") + '" style="width:64px" aria-label="Sets del segon equip">' +
      '<input class="grow rs-p" maxlength="60" placeholder="Punts: 25-20 25-18" value="' + esc(r.punts || "") + '"><button class="btn primary rs-go" type="button">Desa</button></div>' +
      (r.qui ? '<p class="meta">Posat per ' + esc(r.qui) + (r.quan ? " a les " + esc(r.quan.slice(11, 16)) : "") + "</p>" : "") + "</div>";
  }
  function bindRes(box, who) {
    Array.prototype.forEach.call(box.querySelectorAll("[data-m] .rs-go"), function (b) {
      b.addEventListener("click", function () {
        var c = b.closest("[data-m]"), id = c.dataset.m, sa = parseInt(c.querySelector(".rs-a").value, 10), sb = parseInt(c.querySelector(".rs-b").value, 10), pts = c.querySelector(".rs-p").value.trim();
        if (isNaN(sa) || isNaN(sb) || sa === sb) {
          // si només hi ha punts, els sets surten d'ells
          var pp = L.parsePts(pts); sa = pp.filter(function (x) { return x[0] > x[1]; }).length; sb = pp.filter(function (x) { return x[1] > x[0]; }).length;
          if (sa === sb) { VSP.toast("Posa els sets (no pot quedar empatat)"); return; }
        }
        var data = {}; data[id] = { sa: sa, sb: sb, punts: pts.slice(0, 60), qui: who || (D.me && D.me.nom) || "Organització", quan: new Date().toISOString() };
        b.disabled = true;
        VSP.fs.update(P("dades/resultats"), data).catch(function (e) { if (e.status === 404) return VSP.fs.set(P("dades/resultats"), data); throw e; })
          .then(function () { D.res[id] = data[id]; VSP.toast("Resultat desat"); rerender(); }, function (e) { b.disabled = false; fail(e); });
      });
    });
  }
  /** #taula: el mòbil de qui porta una pista entra amb el codi del dia (taula/{uid}) i posa resultats. */
  O.table = function (body) {
    var uid = VSP.trnUid || VSP.uid();
    var go = function () {
      var p = L.resolve(D.t, D.cal, D.res).filter(function (m) { return (m.data || D.t.data) === VSP.today(); });
      var pista = VSP.store("trn_pista_" + D.ed) || "";
      var l = p.filter(function (m) { return !pista || String(m.pista) === pista; });
      body.innerHTML = '<h2>📋 Taula</h2><label for="tb-p">La meva pista</label><select id="tb-p" class="grow"><option value="">Totes</option>' +
        Array.apply(null, Array(D.t.pistes || 3)).map(function (_, i) { return '<option value="' + (i + 1) + '"' + (pista === String(i + 1) ? " selected" : "") + ">Pista " + (i + 1) + "</option>"; }).join("") + "</select>" +
        (l.map(resForm).join("") || '<p class="meta">Avui no hi ha partits en aquesta pista.</p>');
      on("tb-p", "change", function () { VSP.store("trn_pista_" + D.ed, this.value); go(); });
      bindRes(body, VSP.store("trn_taula_nom") || "Taula");
    };
    if (D.org || D.admin) return go();
    VSP.token().then(function () { return VSP.fs.get(P("taula/" + VSP.uid())); }).then(function (d) {
      if (d && d.finsMs > Date.now()) return go();
      body.innerHTML = '<h2>📋 Taula</h2><div class="card form"><p>Escriu el codi que t\'ha donat l\'organització.</p><label for="tb-c">Codi</label><input id="tb-c" maxlength="6" autocapitalize="characters">' +
        '<label for="tb-n">Nom de la taula</label><input id="tb-n" maxlength="40" placeholder="Taula pista 2"><p><button class="btn primary" id="tb-go" type="button">Entra</button></p><p id="tb-msg" class="err"></p></div>';
      on("tb-go", "click", function () {
        var end = new Date(); end.setHours(23, 59, 0, 0);
        var nom = $("tb-n").value.trim().slice(0, 40) || "Taula";
        VSP.fs.set(P("taula/" + VSP.uid()), { codi: $("tb-c").value.trim().toUpperCase(), finsMs: end.getTime(), nom: nom, owner: VSP.uid() })
          .then(function () { VSP.store("trn_taula_nom", nom); go(); }, function () { $("tb-msg").textContent = "El codi no és bo o ja ha caducat."; });
      });
    }).catch(function (e) { body.innerHTML = '<p class="err">' + esc(VSP.errText(e)) + "</p>"; });
  };

  // ---------- TW6 anuncis
  function ann(box) {
    var l = D.ann.slice().sort(function (a, b) { return a.creat < b.creat ? 1 : -1; });
    box.innerHTML = '<div class="card form"><b>📣 Anunci nou</b><textarea id="oa-t" maxlength="400" class="grow" placeholder="La pista 2 va 15 minuts tard"></textarea>' +
      '<label class="check"><input type="checkbox" id="oa-c"> ⚠️ És un canvi d\'horari (surt a dalt i a la pantalla)</label><label class="check"><input type="checkbox" id="oa-f"> 📌 Fixa\'l a dalt</label>' +
      '<label for="oa-h">Que desaparegui al cap de</label><select id="oa-h"><option value="0">Mai</option><option value="2">2 hores</option><option value="6">6 hores</option><option value="24">1 dia</option></select>' +
      '<p><button class="btn primary" id="oa-go" type="button">Publica</button></p></div>' + l.map(function (a) {
        return '<div class="card trn-ann' + (a.canvi ? " chg" : "") + '">' + esc(a.text) + '<p class="meta">' + esc((a.creat || "").slice(0, 16).replace("T", " ")) + (a.caduca ? " · fins " + esc(a.caduca.slice(11, 16)) : "") + '</p><button class="btn ghost" data-del="' + esc(a.id) + '" type="button">🗑️ Treu</button></div>';
      }).join("");
    on("oa-go", "click", function () {
      var text = $("oa-t").value.trim(); if (!text) return;
      var hrs = +$("oa-h").value;
      VSP.fs.add(P("anuncis"), { text: text.slice(0, 400), canvi: $("oa-c").checked, fixat: $("oa-f").checked, creat: new Date().toISOString(), caduca: hrs ? new Date(Date.now() + hrs * 3600000).toISOString() : "" })
        .then(function () { return VSP.trnReload(true); }).then(rerender, fail);
    });
    each("[data-del]", function (b) { b.addEventListener("click", function () { VSP.fs.del(P("anuncis/" + b.dataset.del)).then(function () { return VSP.trnReload(true); }).then(rerender, fail); }); });
  }

  // ---------- TO6 tasques · TO7 voluntaris · TO9 comptes
  function equip(box) {
    var t = D.t;
    Promise.all([loadPriv("tasques"), loadPriv("comptes"), VSP.fs.list(P("voluntaris")).catch(function () { return []; })]).then(function (r) {
      var tasks = r[0].l || [], lines = r[1].l || [], vol = r[2];
      var paid = D.ins.filter(function (i) { return i.pagat && !i.propi; }).reduce(function (a, i) { var c = L.cat(t, i.cat); return a + (c && c.preu || 0); }, 0);
      var tot = lines.reduce(function (a, x) { return a + (x.t === "ingres" ? 1 : -1) * (x.i || 0); }, 0) + paid;
      var h = ["<h3>✅ Tasques</h3>" + tasks.map(function (x, i) {
        return '<div class="card trn-row"><label class="check" style="flex:1"><input type="checkbox" data-task="' + i + '"' + (x.fet ? " checked" : "") + "> " + esc(x.t) + "</label>" +
          '<input data-tq="' + i + '" maxlength="40" placeholder="Responsable" value="' + esc(x.qui || "") + '" style="width:130px"><input data-td="' + i + '" type="date" value="' + esc(x.data || "") + '" style="width:150px"></div>';
      }).join("") + '<div class="trn-row"><input id="ot-new" class="grow" maxlength="80" placeholder="Tasca nova"><button class="btn ghost" id="ot-add" type="button">Afegeix</button><button class="btn primary" id="ot-save" type="button">Desa les tasques</button></div>'];
      // voluntaris per franges
      var fr = t.franges || [], calen = t.calen || {};
      h.push("<h3>🙋 Voluntaris</h3><p class=\"meta\">Quan el torneig sigui públic, les famílies del club s'hi apunten des de la pestanya Info. Calen per franja: " +
        Object.keys(L.ROLES).filter(function (k) { return calen[k]; }).map(function (k) { return esc(L.ROLES[k]) + " " + calen[k]; }).join(" · ") + "</p>" +
        fr.map(function (f) { var hh = f.slice(0, 2) + ":" + f.slice(2);
          return '<div class="card"><b>' + esc(hh) + "</b>" + Object.keys(L.ROLES).filter(function (k) { return calen[k]; }).map(function (k) {
            var who = vol.filter(function (v) { return v.franja === f && v.rol === k; });
            return '<p class="meta">' + esc(L.ROLES[k]) + " " + who.length + "/" + calen[k] + (who.length ? ": " + who.map(function (v) { return esc(v.nom); }).join(", ") : "") + (who.length < calen[k] ? " ⚠️" : "") + "</p>";
          }).join("") + "</div>"; }).join(""));
      h.push('<div class="card form"><b>Apunta un voluntari</b><div class="two"><div><label for="ov-f">Franja</label><select id="ov-f">' + fr.map(function (f) { return '<option value="' + f + '">' + f.slice(0, 2) + ":" + f.slice(2) + "</option>"; }).join("") +
        '</select></div><div><label for="ov-r">Feina</label><select id="ov-r">' + Object.keys(L.ROLES).map(function (k) { return '<option value="' + k + '">' + esc(L.ROLES[k]) + "</option>"; }).join("") + "</select></div></div>" +
        '<label for="ov-n">Nom (adult)</label><input id="ov-n" maxlength="40"><p><button class="btn ghost" id="ov-go" type="button">Apunta\'m</button></p><p class="meta">Des d\'aquest mòbil: cada persona s\'apunta amb el seu.</p></div>');
      // comptes
      h.push("<h3>💶 Comptes</h3><div class=\"card\"><p>Inscripcions pagades (equips de fora): <b>" + esc(L.money(paid)) + "</b></p>" + lines.map(function (x, i) {
        return '<div class="trn-row" style="justify-content:space-between"><span>' + (x.t === "ingres" ? "➕ " : "➖ ") + esc(x.c) + '</span><span>' + esc(L.money(x.i)) + ' <button class="btn ghost" data-ldel="' + i + '" type="button">🗑️</button></span></div>';
      }).join("") + '<p style="font-size:20px"><b>Saldo: ' + esc(L.money(tot)) + "</b></p></div>" +
        '<div class="card form"><div class="two"><div><label for="oc-t">Tipus</label><select id="oc-t"><option value="despesa">➖ Despesa</option><option value="ingres">➕ Ingrés</option></select></div>' +
        '<div><label for="oc-i">Import (€)</label><input id="oc-i" inputmode="decimal" placeholder="45,50"></div></div><label for="oc-c">Concepte</label><input id="oc-c" maxlength="60" placeholder="Trofeus"><p><button class="btn ghost" id="oc-add" type="button">Afegeix</button></p></div>');
      box.innerHTML = h.join("");
      on("ot-add", "click", function () { var v = $("ot-new").value.trim(); if (!v) return; tasks.push({ id: "t" + Date.now(), t: v.slice(0, 80), qui: "", data: "", fet: false }); savePriv("tasques", { l: tasks }).then(rerender, fail); });
      on("ot-save", "click", function () {
        each("[data-task]", function (c) { tasks[+c.dataset.task].fet = c.checked; });
        each("[data-tq]", function (c) { tasks[+c.dataset.tq].qui = c.value.trim().slice(0, 40); });
        each("[data-td]", function (c) { tasks[+c.dataset.td].data = c.value; });
        savePriv("tasques", { l: tasks }).then(function () { VSP.toast("Desat"); }, fail);
      });
      on("ov-go", "click", function () {
        var f = $("ov-f").value, rol = $("ov-r").value, nom = $("ov-n").value.trim(), uid = VSP.trnUid || VSP.uid(); if (nom.length < 2 || !f) return;
        VSP.fs.set(P("voluntaris/" + uid + "_" + f + "_" + rol), { owner: uid, franja: f, rol: rol, nom: nom, creat: nowTs() }).then(rerender, fail);
      });
      on("oc-add", "click", function () {
        var i = Math.round(parseFloat(String($("oc-i").value).replace(",", ".")) * 100), c = $("oc-c").value.trim(); if (!(i > 0) || !c) return;
        lines.push({ t: $("oc-t").value, c: c.slice(0, 60), i: i, d: VSP.today() }); savePriv("comptes", { l: lines }).then(rerender, fail);
      });
      each("[data-ldel]", function (b) { b.addEventListener("click", function () { lines.splice(+b.dataset.ldel, 1); savePriv("comptes", { l: lines }).then(rerender, fail); }); });
    });
  }

  // ---------- TO14 missatges als equips
  var TPL = [
    ["✅ Inscripció acceptada", "Hola! El vostre equip {equip} ja és inscrit al {torneig}. {pagament} Tota la informació: {link}"],
    ["💶 Recordatori de pagament", "Hola! Encara no ens consta el pagament de la inscripció de {equip} al {torneig}. {pagament} Gràcies!"],
    ["🗓️ Ja teniu el calendari", "Hola! Ja hi ha el calendari del {torneig}. Mireu els partits de {equip} (i si arbitreu) aquí: {link}#calendari"],
    ["📍 Recordatori del dia", "Demà és el {torneig}! Recordeu: {lloc}. Passeu per la taula d'organització en arribar. Info: {link}"],
    ["🙏 Gràcies", "Moltes gràcies per venir al {torneig}! Les fotos i els resultats són aquí: {link}. Ens veiem l'any vinent!"]
  ];
  function msg(box) {
    var t = D.t;
    loadContacts().then(function (cs) {
      box.innerHTML = '<div class="card form"><label for="om-who">A qui</label><select id="om-who"><option value="acceptada">Equips acceptats</option><option value="pendent">Pendents</option><option value="unpaid">Acceptats sense pagar</option><option value="espera">En espera</option><option value="all">Tots</option></select>' +
        '<label for="om-tpl">Missatge</label><select id="om-tpl">' + TPL.map(function (x, i) { return '<option value="' + i + '">' + esc(x[0]) + "</option>"; }).join("") + "</select>" +
        '<textarea id="om-txt" class="grow"></textarea><div class="trn-row"><button class="btn ghost" id="om-copy" type="button">📋 Copia el text</button><button class="btn ghost" id="om-tel" type="button">📞 Copia els telèfons</button><button class="btn ghost" id="om-mail" type="button">✉️ Copia els correus</button></div>' +
        '<p class="meta">El web no envia missatges: copia el text i els destinataris al WhatsApp o al correu (posa els correus a «Cco»).</p><div id="om-list"></div></div>';
      function who() {
        var w = $("om-who").value;
        return D.ins.filter(function (i) { return !i.propi && (w === "all" || (w === "unpaid" ? i.estat === "acceptada" && !i.pagat : i.estat === w)); });
      }
      function fill() {
        var l = who(), tpl = TPL[+$("om-tpl").value][1];
        $("om-txt").value = tpl.replace("{torneig}", t.nom || "torneig").replace("{pagament}", t.pagament || "").replace("{lloc}", (t.lloc || "") + (t.adreca ? ", " + t.adreca : ""))
          .replace(/\{link\}/g, location.origin + location.pathname).replace("{equip}", l.length === 1 ? l[0].equip : "el vostre equip");
        $("om-list").innerHTML = "<p class=\"meta\">" + l.length + " equips: " + l.map(function (i) { return esc(i.equip); }).join(", ") + "</p>";
      }
      on("om-who", "change", fill); on("om-tpl", "change", fill); fill();
      var copy = function (s) { try { navigator.clipboard.writeText(s); VSP.toast("Copiat"); } catch (e) {} };
      on("om-copy", "click", function () { copy($("om-txt").value); });
      on("om-tel", "click", function () { copy(who().map(function (i) { return (cs[i.id] || {}).tel; }).filter(Boolean).join(", ")); });
      on("om-mail", "click", function () { copy(who().map(function (i) { return (cs[i.id] || {}).email; }).filter(Boolean).join(", ")); });
    });
  }

  // ---------- configuració · TO8 organitzadors · TW9 cartell · TO10 duplicar · publicar
  function config(box) {
    var t = D.t, txt = function (s) { return esc(s || ""); };
    var cats = (t.categories || []).map(function (c) { return c.nom + " | " + (c.places || 0) + " | " + ((c.preu || 0) / 100); }).join("\n");
    var info = (t.info || []).map(function (s) { return "# " + s.t + "\n" + s.x; }).join("\n");
    var faq = (t.faq || []).map(function (f) { return "? " + f.q + "\n" + f.a; }).join("\n");
    var h = ['<form class="form" id="cf" novalidate>' +
      "<h3>Portada</h3><label for='cf-nom'>Nom</label><input id='cf-nom' maxlength='80' value='" + txt(t.nom) + "'>" +
      '<div class="two"><div><label for="cf-data">Primer dia (buit = per confirmar)</label><input id="cf-data" type="date" value="' + txt(t.data) + '"></div><div><label for="cf-fins">Últim dia</label><input id="cf-fins" type="date" value="' + txt(t.fins) + '"></div></div>' +
      '<div class="two"><div><label for="cf-lloc">Lloc</label><input id="cf-lloc" maxlength="120" value="' + txt(t.lloc) + '"></div><div><label for="cf-adr">Adreça</label><input id="cf-adr" maxlength="200" value="' + txt(t.adreca) + '"></div></div>' +
      '<label for="cf-mapa">Enllaç del mapa</label><input id="cf-mapa" maxlength="300" value="' + txt(t.mapa) + '" placeholder="https://maps.google.com/…">' +
      '<label for="cf-cont">Contacte de l\'organització</label><input id="cf-cont" maxlength="200" value="' + txt(t.contacte) + '">' +
      '<label for="cf-fmt">Format (curt)</label><textarea id="cf-fmt">' + txt(t.format) + "</textarea>" +
      '<h3>Categories</h3><p class="meta">Una per línia: nom | places (0 = sense límit) | preu en €</p><textarea id="cf-cats">' + txt(cats) + "</textarea>" +
      '<h3>Informació pràctica</h3><p class="meta">«# Títol» per començar un apartat; «- » per a una llista; els enllaços https funcionen.</p><textarea id="cf-info" style="min-height:160px">' + txt(info) + "</textarea>" +
      '<h3>Preguntes freqüents</h3><p class="meta">«? Pregunta» i a sota la resposta.</p><textarea id="cf-faq">' + txt(faq) + "</textarea>" +
      '<h3>Normativa</h3><textarea id="cf-norm" style="min-height:200px">' + txt(t.normativa) + "</textarea>" +
      '<label for="cf-nc">Què ha canviat (es mostra amb la data)</label><input id="cf-nc" maxlength="120" value="" placeholder="Ex.: sets a 21 punts a aleví">' +
      '<label for="cf-pdf">PDF de la normativa (enllaç)</label><input id="cf-pdf" maxlength="300" value="' + txt(t.normativaPdf) + '">' +
      '<h3>Inscripcions</h3><label class="check"><input type="checkbox" id="cf-open"' + (t.insOberta ? " checked" : "") + "> ✋ Obertes</label>" +
      '<div class="two"><div><label for="cf-obre">S\'obren el (només informatiu)</label><input id="cf-obre" type="date" value="' + txt(t.obreData) + '"></div><div><label for="cf-tanca">Es tanquen el</label><input id="cf-tanca" type="date" value="' + txt(t.tancaData) + '"></div></div>' +
      '<label for="cf-baixa">Baixa sense cost fins al</label><input id="cf-baixa" type="date" value="' + txt(t.baixaData) + '">' +
      '<label for="cf-pag">Com es paga</label><textarea id="cf-pag" placeholder="Transferència a ES00 … amb el concepte «Torneig + nom de l\'equip»">' + txt(t.pagament) + "</textarea>" +
      '<h3>El dia i després</h3><label for="cf-yt">Llista o canal de YouTube</label><input id="cf-yt" maxlength="300" value="' + txt(t.youtube) + '">' +
      '<label for="cf-alb">Àlbum de fotos (enllaç)</label><input id="cf-alb" maxlength="300" value="' + txt(t.album) + '"><label for="cf-enq">Enquesta (enllaç)</label><input id="cf-enq" maxlength="300" value="' + txt(t.enquesta) + '">' +
      '<label for="cf-fr">Franges de voluntaris (hores separades per comes)</label><input id="cf-fr" value="' + txt((t.franges || []).map(function (f) { return f.slice(0, 2) + ":" + f.slice(2); }).join(", ")) + '">' +
      '<label>Voluntaris que calen per franja</label><div class="two">' + Object.keys(L.ROLES).map(function (k) { return '<div><label for="cf-c-' + k + '">' + esc(L.ROLES[k]) + '</label><input id="cf-c-' + k + '" type="number" min="0" max="20" value="' + ((t.calen || {})[k] || 0) + '"></div>'; }).join("") + "</div>" +
      '<p><button class="btn primary" type="submit">Desa la configuració</button></p></form>'];
    h.push('<div class="card"><b>🖼️ Cartell</b><p class="meta">Amb el nom, les dates, el lloc i les categories, per compartir.</p><button class="btn ghost" id="cf-post" type="button">Fes el cartell</button><div id="cf-postbox"></div></div>');
    if (D.admin) {
      h.push('<div class="card form"><b>👥 Organitzadors</b><p class="meta">Editors que poden portar el torneig sense ser administradors (també veuen el torneig amagat).</p><div id="cf-org"><p class="meta">Carregant…</p></div></div>');
      h.push('<div class="card"><b>' + (t.publicat ? "🌐 El torneig és públic" : "🔒 El torneig és amagat") + '</b><p class="meta">' + (t.publicat ? "Tothom el pot veure a torneig/." : "Només el veuen els administradors i els organitzadors.") + "</p>" +
        '<button class="btn ' + (t.publicat ? "ghost" : "primary") + '" id="cf-pub" type="button">' + (t.publicat ? "🔒 Torna'l a amagar" : "🌐 Publica'l") + "</button></div>");
      h.push('<div class="card form"><b>📄 Edició següent</b><p class="meta">Copia la configuració (informació, normativa, categories, tasques) a una edició nova, amagada i sense inscripcions.</p>' +
        '<label for="cf-ned">Any</label><input id="cf-ned" maxlength="4" value="' + (Number(D.ed) + 1) + '"><p><button class="btn ghost" id="cf-dup" type="button">Crea l\'edició</button></p></div>');
      h.push('<div class="card form" style="border-color:#c62828"><b>🗑️ Esborra aquesta edició</b><p class="meta">Esborra el torneig ' + esc(D.ed) + ' sencer: inscripcions i contactes, calendari, resultats, anuncis, tasques, comptes i voluntaris. No es pot desfer.</p>' +
        '<label for="cf-del">Escriu l\'any per confirmar-ho</label><input id="cf-del" maxlength="4" inputmode="numeric"><p><button class="btn ghost" id="cf-delgo" type="button">Esborra-ho tot</button></p><p id="cf-delmsg" class="meta"></p></div>');
    }
    box.innerHTML = h.join("");
    $("cf").addEventListener("submit", function (e) {
      e.preventDefault();
      var g = function (id) { return $(id).value.trim(); }, url = function (id) { var v = g(id); return VSP.safeUrl(v) ? v : ""; };
      var dayMs = function (iso) { if (!iso) return 0; var m = iso.split("-"); return new Date(+m[0], +m[1] - 1, +m[2], 23, 59).getTime(); };
      var cats2 = g("cf-cats").split(/\n/).map(function (l) { var p = l.split("|").map(function (x) { return x.trim(); }); return p[0] ? { id: L.slug(p[0]) || "cat", nom: p[0].slice(0, 40), places: Math.max(0, parseInt(p[1], 10) || 0), preu: Math.round((parseFloat(String(p[2] || "0").replace(",", ".")) || 0) * 100) } : null; }).filter(Boolean);
      var info2 = [], cur = null; g("cf-info").split(/\n/).forEach(function (l) { if (/^# /.test(l)) { cur = { t: l.slice(2).trim().slice(0, 80), x: "" }; info2.push(cur); } else if (cur) cur.x += (cur.x ? "\n" : "") + l; else if (l.trim()) { cur = { t: "Informació", x: l }; info2.push(cur); } });
      var faq2 = [], cq = null; g("cf-faq").split(/\n/).forEach(function (l) { if (/^\? /.test(l)) { cq = { q: l.slice(2).trim().slice(0, 160), a: "" }; faq2.push(cq); } else if (cq) cq.a += (cq.a ? "\n" : "") + l; });
      var calen = {}; Object.keys(L.ROLES).forEach(function (k) { calen[k] = Math.max(0, parseInt($("cf-c-" + k).value, 10) || 0); });
      var f = { nom: g("cf-nom").slice(0, 80) || "Torneig", data: g("cf-data"), fins: g("cf-fins"), lloc: g("cf-lloc"), adreca: g("cf-adr"), mapa: url("cf-mapa"), contacte: g("cf-cont"),
        format: g("cf-fmt"), categories: cats2, info: info2, faq: faq2, normativa: $("cf-norm").value, normativaPdf: url("cf-pdf"), insOberta: $("cf-open").checked,
        obreData: g("cf-obre"), tancaData: g("cf-tanca"), tancaMs: dayMs(g("cf-tanca")), baixaData: g("cf-baixa"), baixaMs: dayMs(g("cf-baixa")), pagament: g("cf-pag"),
        youtube: url("cf-yt"), album: url("cf-alb"), enquesta: url("cf-enq"), calen: calen,
        franges: g("cf-fr").split(/[,\s]+/).map(function (x) { var m = /^(\d{1,2}):?(\d{2})$/.exec(x); return m ? VSP.pad(+m[1]) + m[2] : ""; }).filter(Boolean) };
      if ($("cf-norm").value !== (t.normativa || "") || g("cf-nc")) { f.normativaData = VSP.today(); f.normativaCanvi = g("cf-nc").slice(0, 120); }
      saveT(f).then(function () { VSP.toast("Configuració desada"); rerender(); }, fail);
    });
    on("cf-post", "click", poster);
    if (!D.admin) return;
    VSP.fs.list("editors").then(function (eds) {
      var org = t.org || [];
      $("cf-org").innerHTML = eds.filter(function (e) { return e.role !== "admin" && !e.suspes; }).map(function (e) {
        return '<label class="check"><input type="checkbox" value="' + esc(e.id) + '"' + (org.indexOf(e.id) >= 0 ? " checked" : "") + "> " + esc(e.nom || e.email || e.id) + ' <span class="meta">· ' + esc(e.role) + "</span></label>"; }).join("") +
        '<p><button class="btn ghost" id="cf-orgsave" type="button">Desa els organitzadors</button></p>';
      on("cf-orgsave", "click", function () {
        var l = Array.prototype.filter.call($("cf-org").querySelectorAll("input"), function (c) { return c.checked; }).map(function (c) { return c.value; });
        saveT({ org: l }).then(function () { VSP.toast("Desat"); }, fail);
      });
    }).catch(function () { $("cf-org").innerHTML = '<p class="meta">No s\'han pogut carregar els editors.</p>'; });
    var armed = false;
    on("cf-pub", "click", function () {
      if (!t.publicat && !armed) { armed = true; this.textContent = "Segur? Tothom el podrà veure. Toca un altre cop"; return; }
      saveT({ publicat: !t.publicat }).then(rerender, fail);
    });
    // 🗑️ per fer proves: primer les subcol·leccions (Firestore no les esborra soles), després el document
    on("cf-delgo", "click", function () {
      if ($("cf-del").value.trim() !== String(D.ed)) { $("cf-delmsg").textContent = "Escriu " + D.ed + " per confirmar-ho."; return; }
      var b = this; b.disabled = true; $("cf-delmsg").textContent = "Esborrant…";
      O.deleteEdition(D.ed).then(function () { location.href = location.pathname; }, function (e) { b.disabled = false; $("cf-delmsg").textContent = VSP.errText(e); });
    });
    on("cf-dup", "click", function () {
      var ed = $("cf-ned").value.trim(); if (!/^\d{4}$/.test(ed)) return;
      VSP.fs.get("torneig/" + ed).then(function (x) {
        if (x) { VSP.toast("Aquesta edició ja existeix"); return; }
        return VSP.fs.set("torneig/" + ed, Object.assign(L.dup(t, ed, VSP.trnUid), { creat: nowTs() }))
          .then(function () { return loadPriv("tasques"); })
          .then(function (tk) { return VSP.fs.set("torneig/" + ed + "/privat/tasques", { l: (tk.l || []).map(function (x) { return Object.assign({}, x, { fet: false, data: "" }); }) }); })
          .then(function () { location.href = location.pathname + "?ed=" + ed + "#org-config"; });
      }).catch(fail);
    });
  }
  O.SUBS = ["inscripcions", "contactes", "dades", "anuncis", "privat", "taula", "voluntaris", "interessats"];
  O.deleteEdition = function (ed) {
    var base = "torneig/" + ed + "/";
    return Promise.all(O.SUBS.map(function (c) {
      return VSP.fs.list(base + c).catch(function () { return []; })
        .then(function (l) { return Promise.all(l.map(function (d) { return VSP.fs.del(base + c + "/" + d.id); })); });
    })).then(function () { return VSP.fs.del("torneig/" + ed); });
  };
  // TW9 el cartell en una imatge (canvas)
  function poster() {
    var t = D.t, c = document.createElement("canvas"); c.width = 1080; c.height = 1350;
    var x = c.getContext("2d"), gr = x.createLinearGradient(0, 0, 1080, 1350);
    gr.addColorStop(0, "#0f5132"); gr.addColorStop(1, "#1e8c34"); x.fillStyle = gr; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = "#b9f6c0"; x.beginPath(); x.arc(900, 220, 150, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#0f5132"; x.font = "bold 150px sans-serif"; x.textAlign = "center"; x.fillText("🏐", 900, 270);
    x.textAlign = "left"; x.fillStyle = "#fff";
    var wrap = function (s, y, size, max) { x.font = "bold " + size + "px sans-serif"; var w = String(s).split(" "), line = ""; w.forEach(function (word) {
      if (x.measureText(line + word).width > max && line) { x.fillText(line.trim(), 80, y); y += size * 1.1; line = ""; } line += word + " "; }); x.fillText(line.trim(), 80, y); return y + size * 1.2; };
    var y = wrap(t.nom || "Torneig", 520, 96, 920);
    x.fillStyle = "#ffcc00"; y = wrap(t.data ? VSP.fmtDate(t.data, true) + (t.fins && t.fins > t.data ? " – " + VSP.fmtDate(t.fins, true) : "") : "Data per confirmar", y + 10, 56, 920);
    x.fillStyle = "#fff"; if (t.lloc) y = wrap("📍 " + t.lloc, y, 46, 920);
    x.font = "40px sans-serif"; (t.categories || []).forEach(function (k) { x.fillText("• " + k.nom, 80, y + 20); y += 56; });
    x.fillStyle = "#b9f6c0"; x.font = "bold 40px sans-serif"; x.fillText("clubvoleisantpedor.github.io/torneig", 80, 1270);
    var url = c.toDataURL("image/png");
    $("cf-postbox").innerHTML = '<img class="trn-poster" src="' + url + '" alt="Cartell del torneig"><p><a class="btn primary" href="' + url + '" download="cartell-torneig.png">⬇️ Baixa el cartell</a></p>';
  }

  // ---------- TO13 imprimir: fulls per pista, actes buides i llista d'equips
  O.print = function () {
    var t = D.t, box = $("trn-print"), p = L.resolve(t, D.cal, D.res), h = [];
    document.querySelector("main").hidden = true; box.hidden = false;
    var pistes = {}; p.forEach(function (m) { (pistes[m.pista || 0] = pistes[m.pista || 0] || []).push(m); });
    h.push('<p class="no-print"><button class="btn primary" id="pr-go" type="button">🖨️ Imprimeix</button> <a class="btn ghost" href="#org">← Torna</a></p>');
    Object.keys(pistes).sort().forEach(function (k) {
      h.push('<div class="sheet"><h2>' + esc(t.nom) + " · Pista " + esc(k) + "</h2><table><tr><th>Hora</th><th>Categoria</th><th>Partit</th><th>Àrbitre</th><th>Resultat</th></tr>" +
        pistes[k].sort(function (a, b) { return a.hora < b.hora ? -1 : 1; }).map(function (m) {
          return "<tr><td>" + esc(m.hora) + "</td><td>" + esc(L.catName(t, m.cat)) + "</td><td>" + esc((m.a ? team(m.a) : L.refLabel(m.aDe, p)) + " – " + (m.b ? team(m.b) : L.refLabel(m.bDe, p))) + "</td><td>" + esc(m.arb ? team(m.arb) : "") + "</td><td style='width:120px'></td></tr>";
        }).join("") + "</table></div>");
    });
    h.push('<div class="sheet"><h2>Acta de partit</h2><p>Pista: ____ Hora: ____ Categoria: ______________</p><table><tr><th>Equip</th><th>Set 1</th><th>Set 2</th><th>Set 3</th><th>Sets</th></tr><tr><td style="height:50px"></td><td></td><td></td><td></td><td></td></tr><tr><td style="height:50px"></td><td></td><td></td><td></td><td></td></tr></table><p>Àrbitre: ________________ Signatures: ________________</p></div>');
    h.push('<div class="sheet"><h2>Equips inscrits</h2><table><tr><th>Categoria</th><th>Club</th><th>Equip</th><th>Color</th><th>Ha arribat</th></tr>' +
      D.ins.filter(function (i) { return i.estat === "acceptada"; }).map(function (i) { return "<tr><td>" + esc(L.catName(t, i.cat)) + "</td><td>" + esc(i.club) + "</td><td>" + esc(i.equip) + "</td><td>" + esc(i.color) + "</td><td>☐</td></tr>"; }).join("") + "</table></div>");
    box.innerHTML = h.join("");
    on("pr-go", "click", function () { window.print(); });
    window.addEventListener("hashchange", function back() { box.hidden = true; document.querySelector("main").hidden = false; window.removeEventListener("hashchange", back); });
  };
})();
