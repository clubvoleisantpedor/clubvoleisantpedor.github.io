/* 🗑️ «Esborra les meves dades» (#esborra-dades; privacy/MyData.kt in the app, same order and documents).
 * Deletes in Firestore what this browser wrote under its anonymous account, then that account, then
 * everything this site keeps in the browser (as if it had never been opened). Kept: clothing orders (the
 * club needs them) and hall notes; an editor account is not deleted here (sign out of the editors' zone
 * first: the board removes it). Pure part and the deletion: tested with node (mocked Firestore). */
(function () {
  "use strict";
  var VSP = window.VSP, $ = VSP.$, esc = VSP.esc;
  var STEPS = 5;

  var D = VSP.myData = {
    STEPS: STEPS,
    /** The word typed to confirm (dd.word: ESBORRA / BORRAR / DELETE), any case, spaces around. */
    confirmed: function (typed, word) {
      word = String(word || "").trim();
      return word !== "" && String(typed || "").trim().toLowerCase() === word.toLowerCase();
    },
    /** Documents named after the uid. */
    ownDocs: function (uid) {
      return ["installs", "jocs", "salts", "agrada", "peticions", "socis", "webpush"].map(function (c) { return c + "/" + uid; });
    },
    /** Anonymous forms of this browser (create-only slots <uid>_n): comments, registrations, «Vull provar», lost items. */
    slotDocs: function (uid) {
      var out = [];
      function slots(c, n) { for (var i = 0; i < n; i++) out.push(c + "/" + uid + "_" + i); }
      slots("comentaris", 5); slots("inscripcions", 4); slots("provatures", 3); slots("perduts", 5);
      return out;
    },
    /** Per team: [subcollection, field that holds the uid] of this browser's answers and health data. */
    TEAM_QUERIES: [["respostes", "owner"], ["benestar", "uid"], ["lesions", "uid"]],
    /** 403 / 404 on a delete: the document is not there or is not ours (nothing to delete). */
    nothingThere: function (e) { return !!e && (e.status === 403 || e.status === 404); },
    /** Signed in to the editors' zone in this browser (editors/: refresh token "vspe_refresh"). */
    blockedByEditor: function () {
      var t = null;
      try { t = localStorage.getItem("vspe_refresh"); } catch (e) {}
      if (!t) { try { t = sessionStorage.getItem("vspe_refresh"); } catch (e) {} }
      return !!t;
    }
  };

  function eq(coll, field, value) {
    return { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } } }, limit: 500 };
  }
  function seq(list, fn) { return list.reduce(function (p, x) { return p.then(function () { return fn(x); }); }, Promise.resolve()); }

  /** The anonymous account (identitytoolkit accounts:delete with its id token). */
  D.deleteAccount = function () {
    return VSP.token().then(function (t) {
      return fetch("https://identitytoolkit.googleapis.com/v1/accounts:delete?key=" + VSP.FIREBASE_KEY,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: t }) });
    }).then(function (r) { if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; } });
  };

  /** Everything this site keeps in the browser. */
  D.wipeBrowser = function () {
    try { localStorage.clear(); } catch (e) {}
    try { sessionStorage.clear(); } catch (e) {}
  };

  /**
   * Deletes everything it can; the account and the browser data only when nothing failed.
   * Resolves {failed: n}; rejects without having deleted anything when there is no connection (or "editor").
   */
  D.erase = function (progress) {
    progress = progress || function () {};
    if (D.blockedByEditor()) { var be = new Error("editor"); be.editor = true; return Promise.reject(be); }
    var M = VSP.member, fs = VSP.fs, failed = 0, uid;
    function del(p) { return fs.del(p).catch(function (e) { if (!D.nothingThere(e)) failed++; }); }
    var teams = [];
    M.requested().concat(M.profileTeams ? M.profileTeams() : []).forEach(function (t) { if (teams.indexOf(t) < 0) teams.push(t); });

    return VSP.token().then(function () {   // fails at once without connection: nothing deleted yet
      uid = VSP.uid();
      if (!uid) throw new Error("no uid");
      progress(1);   // car pool, forms, own documents
      return seq(VSP.storeJson("cp_mine", undefined, []) || [], function (c) {
        if (!c || !c.m || !c.id) return null;
        return fs.del("cotxes/" + c.m + "/telefons/" + c.id).catch(function () {}).then(function () { return del("cotxes/" + c.m + "/entrades/" + c.id); });
      });
    }).then(function () {
      return seq(D.ownDocs(uid).concat(D.slotDocs(uid)), del);
    }).then(function () {
      var code = VSP.storeJson("jocs_code", undefined, null);
      return typeof code === "string" && /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/.test(code) ? del("progres/" + code) : null;
    }).then(function () {
      return fs.query(eq("fotos_proposades", "owner", uid)).then(function (l) {
        return seq(l, function (d) { return del("fotos_proposades/" + d.id); });
      }, function () {});
    }).then(function () {
      progress(2);   // answers, health data and votes in the teams; club polls
      return seq(teams, function (t) {
        return seq(D.TEAM_QUERIES, function (q) {
          return fs.query(eq(q[0], q[1], uid), "equips/" + t).then(function (l) {
            return seq(l, function (d) { return del("equips/" + t + "/" + q[0] + "/" + d.id); });
          }, function (e) { if (!D.nothingThere(e)) failed++; });
        }).then(function () {
          return fs.list("equips/" + t + "/enquestes").then(function (l) {
            return seq(l, function (p) { return del("equips/" + t + "/enquestes/" + p.id + "/vots/" + uid); });
          }, function () {});
        });
      }).then(function () {
        return fs.list("enquestes").then(function (l) {
          return seq(l, function (p) { return del("enquestes/" + p.id + "/vots/" + uid); });
        }, function () {});
      });
    }).then(function () {
      progress(3);   // the shared profile: on the main browser, the linked devices' memberships and the profile
      var key = M.profileKey ? M.profileKey() : null;
      if (!key || M.persona()) return null;
      return seq(teams, function (t) {
        return fs.query(VSP.memberLogic.linkQuery(uid), "equips/" + t).then(function (l) {
          return seq(l, function (m) { return m.id && m.id !== uid ? del("equips/" + t + "/membres/" + m.id) : null; });
        }, function () {});
      }).then(function () { return del("perfils/" + key); });   // the linked devices then forget it by themselves
    }).then(function () {
      return del("claus/" + uid);
    }).then(function () {
      progress(4);   // the memberships of this browser
      return seq(teams, function (t) { return del("equips/" + t + "/membres/" + uid); });
    }).then(function () {
      if (failed > 0) return { failed: failed };
      progress(5);   // web push, the account, then everything in the browser
      var push = VSP.pushDisable ? VSP.pushDisable().catch(function () {}) : Promise.resolve();
      return push.then(function () { return D.deleteAccount(); }).then(function () {
        D.wipeBrowser();
        return { failed: 0 };
      }, function () { return { failed: 1 }; });
    });
  };

  /** Goes to the home page as a new visit (a function of its own so the tests can watch it). */
  VSP.goHome = function () { location.replace(location.pathname); };

  VSP.pages["esborra-dades"] = { tab: "club", render: function (arg, el, title) {
    var T = VSP.t;
    title(T("dd.title"));
    var step = 0, error = "", asking = false, typed = "";
    function draw() {
      var h = "<section>";
      if (step === 6) h += '<p class="ok" role="status"><b>✅ ' + esc(T("dd.done")) + "</b></p>";
      else if (step > 0) h += '<p role="status">⏳ ' + esc(T("dd.working", step, STEPS)) + "</p>";
      else if (D.blockedByEditor()) {
        h += '<div class="confirm" id="dd-editor"><p>🔐 ' + esc(T("dd.editor")) + "</p></div>" +
          '<div class="row"><a class="btn ghost" href="editors/">' + esc(T("dd.editor_btn")) + "</a></div>";
      } else {
        h += '<p style="margin-top:0">' + esc(T("dd.intro")) + "</p>" +
          '<div class="confirm"><p><b>' + esc(T("dd.what")) + "</b></p><ul id=\"dd-list\">" +
          ["dd.c_teams", "dd.c_answers", "dd.c_forms", "dd.c_games", "dd.c_browser", "dd.c_undo"].map(function (k) { return "<li>" + esc(T(k)) + "</li>"; }).join("") +
          "</ul></div>" +
          '<p class="muted">' + esc(T("dd.kept")) + "</p>" +
          '<div class="err" role="alert" id="dd-err">' + (error ? "⚠️ " + esc(error) : "") + "</div>";
        if (!asking) {
          h += '<div class="row"><button type="button" class="btn danger" id="dd-start">🗑️ ' + esc(T(error ? "dd.retry" : "dd.button")) + "</button>" +
            '<button type="button" class="btn ghost" id="dd-back">' + esc(T("common.cancel")) + "</button></div>";
        } else {
          var word = T("dd.word");
          h += '<div class="confirm" role="alertdialog" aria-labelledby="dd-sure"><p id="dd-sure"><b>' + esc(T("dd.sure_title")) + "</b></p>" +
            "<p>" + esc(T("dd.sure_text")) + '</p><div class="form"><label>' + esc(T("dd.type", word)) +
            '<input id="dd-word" autocomplete="off" autocapitalize="characters" spellcheck="false" value="' + esc(typed) + '"></label></div>' +
            '<div class="row"><button type="button" class="btn danger small" id="dd-yes"' + (D.confirmed(typed, word) ? "" : " disabled") + ">" + esc(T("dd.confirm")) + "</button>" +
            '<button type="button" class="btn ghost small" id="dd-no">' + esc(T("common.cancel")) + "</button></div></div>";
        }
      }
      el.innerHTML = h + "</section>";
      if ($("dd-start")) $("dd-start").onclick = function () { asking = true; typed = ""; draw(); if ($("dd-word")) $("dd-word").focus(); };
      if ($("dd-back")) $("dd-back").onclick = function () { VSP.back(); };
      if ($("dd-no")) $("dd-no").onclick = function () { asking = false; typed = ""; draw(); };
      if ($("dd-word")) $("dd-word").oninput = function () { typed = this.value; $("dd-yes").disabled = !D.confirmed(typed, T("dd.word")); };
      if ($("dd-yes")) $("dd-yes").onclick = function () { if (D.confirmed(typed, T("dd.word"))) start(); };
    }
    function start() {
      asking = false; typed = ""; error = ""; step = 1; draw();
      D.erase(function (s) { step = s; draw(); }).then(function (r) {
        if (r.failed === 0) { step = 6; draw(); setTimeout(VSP.goHome, 3000); }
        else { step = 0; error = T("dd.err_partial", r.failed); draw(); }
      }, function (e) {
        step = 0; error = e && e.editor ? T("dd.editor") : T("dd.err_network"); draw();
      });
    }
    draw();
  } };
})();
