/* El camí de la Pili (web) — the secret room (7 taps on the crest of the hub) and the secret path.
 * Port of extras/SecretRoom.kt (SecretLogic, SecretStore, ClubCodes, SecretRoomScreen) and
 * extras/SecretPath.kt (SecretGame, SecretPathLogic, SecretPath.finish) of the Android app:
 *   - the weekly secret challenge: an action game with a twist (turbo, mirror or night), the same
 *     game and seed for everybody during an ISO week (same week / seed formulas as the app);
 *   - club codes (Firestore codis/{CODE}, published by the board): a special sticker each;
 *   - secret statistics (local) and the secret rankings (jocs/{uid}: sec + sec_set, runner, s);
 *   - the secret path: 12 games, one per club team; 2 ⭐ open the next one; the bests go to the
 *     leaderboard document as the map "s" (field -> best), capped as the Firestore rules want.
 * Local storage: localStorage "jocs_sec_*" and "jocs_sp" (bests of the secret path).
 * Routes (hub.js): #sala (the room) · #setmanal (the weekly challenge) · #secret=<field> (a path game).
 */
(function () {
  "use strict";
  var VSPG = window.VSPG = window.VSPG || {};
  var VSP = window.VSP, P = VSPG.progress;
  var t = VSPG.t || function (k) { return k; };
  var S = VSPG.secret = {};

  // ---------------------------------------------------------------- pure rules (SecretLogic)

  /** Highest believable scores (the Firestore rules refuse more). */
  S.WEEKLY_CAP = 1000;
  S.RUNNER_CAP = 2000;
  /** Taps on the crest that open the room (FunLogic.CREST_TAPS) and the time between two of them. */
  S.CREST_TAPS = 7;
  S.TAP_GAP_MS = 1500;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function floorMod(a, n) { return ((a % n) + n) % n; }
  /** Weeks since a Monday: floorDiv(epochDay + 3, 7) (1970-01-01 was a Thursday). */
  S.weekIndex = function (iso) { return Math.floor((P.epochDay(iso || P.today()) + 3) / 7); };
  /** "2026-W48": the week of the secret challenge (ISO weeks, Monday to Sunday; IsoFields of java.time). */
  S.week = function (iso) {
    var day = P.epochDay(iso || P.today());
    var dow = floorMod(day + 3, 7) + 1;              // 1 = Monday … 7 = Sunday
    var thursday = day - (dow - 1) + 3;               // the ISO year is the year of the week's Thursday
    var th = new Date(thursday * 86400000), year = th.getUTCFullYear();
    var jan1 = Math.round(Date.UTC(year, 0, 1) / 86400000);
    return year + "-W" + pad(Math.floor((thursday - jan1) / 7) + 1);
  };
  /** The twists of the weekly challenge, in the app's order. */
  S.TWISTS = ["TURBO", "MIRALL", "NIT"];
  /** This week's challenge {game, variant}: the same for everybody (SecretLogic.challenge). */
  S.challenge = function (iso) {
    var i = S.weekIndex(iso);
    return { game: P.ACTION[floorMod(i * 3 + 1, P.ACTION.length)], variant: S.TWISTS[floorMod(i, S.TWISTS.length)] };
  };
  S.seed = function (iso) { return S.weekIndex(iso) * 104729 + 77; };

  /** Club codes: letters and digits, 4 to 16 ("pili-2026" → "PILI2026"); null if not one. */
  S.normalizeCode = function (input) {
    var up = String(input == null ? "" : input).toUpperCase(), c = "";
    for (var i = 0; i < up.length; i++) { var ch = up.charAt(i); if ((ch >= "A" && ch <= "Z") || (ch >= "0" && ch <= "9")) c += ch; }
    return c.length >= 4 && c.length <= 16 ? c : null;
  };
  /** Stickers a club code can give (special ones: only by code). */
  S.CODE_PRIZES = ["codi_pavello", "codi_xarxes", "codi_derbi", "codi_gala", "codi_festa", "codi_campions"];

  function cmpStr(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function rankSort(a, b) { return (b.score - a.score) || cmpStr(a.updated, b.updated) || cmpStr(a.name.toLowerCase(), b.name.toLowerCase()); }
  function entry(d, v, cap) {
    var name = typeof d.nom === "string" ? P.cleanNick(d.nom) : "";
    var score = typeof v === "number" && isFinite(v) ? Math.max(0, Math.min(cap, Math.trunc(v))) : 0;
    if (typeof d.id !== "string" || name.length < P.MIN_NICK || score <= 0) return null;
    return { uid: d.id, name: name, score: score, updated: typeof d.updated === "string" ? d.updated : "" };
  }
  /** Ranking of [field] (sec / runner); [week] = only the documents of this week (sec_set). */
  S.rank = function (docs, field, cap, week) {
    return (docs || []).map(function (d) {
      if (week != null && d.sec_set !== week) return null;
      return entry(d, d[field], cap);
    }).filter(Boolean).sort(rankSort);
  };
  /** The hour with most games played ("hora_N" counters), or null (the first one on a tie). */
  S.favouriteHour = function (counts) {
    var best = null, n = 0;
    for (var h = 0; h < 24; h++) { var c = (counts && counts[P.hourKey(h)]) || 0; if (c > 0 && c > n) { n = c; best = h; } }
    return best;
  };

  // ---------------------------------------------------------------- the secret path (SecretGame, SecretPathLogic)

  /**
   * The 12 stages, from the youngest team to Màsters. field: NEVER renamed (phones and Firestore);
   * module: the web game that plays it (a normal game with its twist, api.mode.secret = field, or a
   * new game "sg_*"); base: the normal game it is a version of.
   */
  function sg(field, team, emoji, thresholds, cap, module, base) {
    return { field: field, team: team, emoji: emoji, thresholds: thresholds, cap: cap, module: module, base: base || null,
      title: t("sp." + field), help: t("sp.help." + field), gesture: t("sp.g." + field), cromoId: "sec_" + field };
  }
  S.GAMES = [
    sg("runner", -2, "🏃", [5, 10, 20, 35, 55], 2000, "sg_runner"),
    sg("malabars", -1, "🤹", [5, 12, 20, 32, 50], 600, "toquets", "toquets"),
    sg("ritme", 6731, "🥁", [10, 25, 45, 70, 100], 1000, "sg_ritme"),
    sg("cegues", 3634, "🙈", [4, 9, 15, 24, 36], 450, "recepcio", "recepcio"),
    sg("memoria_gran", 4916, "🃏", [200, 400, 600, 800, 1000], 1500, "memoria", "memoria"),
    sg("vent", 3632, "🌬️", [4, 9, 15, 24, 36], 450, "servei", "servei"),
    sg("senyals", 3633, "🟨", [5, 10, 15, 20, 30], 500, "sg_senyals"),
    sg("trenca", 3630, "🧱", [15, 35, 60, 90, 130], 2000, "sg_trenca"),
    sg("libero", 3631, "🦸", [5, 10, 18, 28, 40], 500, "sg_libero"),
    sg("triple", 4578, "🚧", [4, 9, 15, 24, 36], 450, "rematada", "rematada"),
    sg("forat", 3629, "🧠", [5, 10, 18, 28, 40], 500, "sg_forat"),
    sg("llegenda", -3, "👑", [1, 2, 3, 4, 5], 60, "sg_final")   // 👑 J-14 (app 01.68.02): five rounds (was a version of Platja)
  ];
  S.OPEN_STARS = 3;   // 2 until app 01.65.00
  S.DONE_STARS = 2;
  S.MAX_STARS = 5;
  S.FIELDS = S.GAMES.map(function (g) { return g.field; });
  S.game = function (field) { for (var i = 0; i < S.GAMES.length; i++) if (S.GAMES[i].field === field) return S.GAMES[i]; return null; };
  function sgOf(g) { return typeof g === "string" ? S.game(g) : g; }
  S.teamName = function (g) { var x = VSP.team(sgOf(g).team); return x ? x.name : ""; };
  /** [v] clamped to 0..cap of the secret game [field]. */
  S.cap = function (field, v) { var g = S.game(field); v = Math.floor(Number(v) || 0); return Math.max(0, Math.min(g ? g.cap : 0, v)); };
  S.stars = function (g, best) { g = sgOf(g); best = Number(best) || 0; return g.thresholds.filter(function (x) { return best >= x; }).length; };
  function bestOf(bests, g) { return (bests && bests[g.field]) || 0; }
  /** A stage opens when the previous one has OPEN_STARS stars. bests: {field: best}. */
  S.open = function (g, bests) {
    g = sgOf(g);
    var i = S.GAMES.indexOf(g);
    if (i <= 0) return i === 0;
    var n = S.stars(S.GAMES[i - 1], bestOf(bests, S.GAMES[i - 1]));
    return n >= S.OPEN_STARS || (n >= S.DONE_STARS && bestOf(bests, g) > 0);   // played before: stays open
  };
  S.totalStars = function (bests) { return S.GAMES.reduce(function (s, g) { return s + S.stars(g, bestOf(bests, g)); }, 0); };
  S.maxStars = function () { return S.GAMES.length * S.MAX_STARS; };
  /** Every stage has DONE_STARS stars: the path is done (Pili Llegenda). */
  S.done = function (bests) { return S.GAMES.every(function (g) { return S.stars(g, bestOf(bests, g)) >= S.DONE_STARS; }); };
  S.gold = function (bests) { return S.GAMES.every(function (g) { return S.stars(g, bestOf(bests, g)) >= S.MAX_STARS; }); };
  /** Leaderboard map "s": only games with a score, capped (whole numbers: the rules want int). */
  S.upload = function (bests) {
    var out = {};
    S.GAMES.forEach(function (g) { var v = Math.floor(Number(bestOf(bests, g)) || 0); if (v > 0) out[g.field] = Math.min(g.cap, v); });
    return out;
  };
  /** Ranking of a secret game (leaderboard map "s"), best first. */
  S.rankPath = function (docs, g) {
    g = sgOf(g);
    return (docs || []).map(function (d) {
      var m = d.s && typeof d.s === "object" ? d.s : {};
      return entry(d, m[g.field], g.cap);
    }).filter(Boolean).sort(rankSort);
  };
  /**
   * The Pili's run: the path's "runner", or the document's "runner" (the run of the secret room,
   * uploaded too) when that one is higher.
   */
  S.rankRunner = function (docs) {
    return (docs || []).map(function (d) {
      var a = d.s && typeof d.s === "object" && typeof d.s.runner === "number" ? d.s.runner : 0;
      var b = typeof d.runner === "number" ? d.runner : 0;
      return entry(d, Math.max(a, b), S.RUNNER_CAP);
    }).filter(Boolean).sort(rankSort);
  };

  // ---------------------------------------------------------------- storage (SecretStore, SecretPath)

  var get = P._get, set = P._set;
  function strList(a) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === "string" && x; }) : []; }
  function num(v) { v = Math.floor(Number(v) || 0); return v > 0 ? v : 0; }

  /** Date the secret was found ("YYYY-MM-DD"), or null. */
  S.found = function () { var f = get("sec_found", null); return typeof f === "string" && P.validDay(f) ? f : null; };
  /** First time in the secret room: the medal and the exclusive sticker. True if it was the first time. */
  S.discover = function (today) {
    if (S.found()) return false;
    set("sec_found", today || P.today());
    var c = P.special("escut_secret");
    if (c) P.addCromo(c);
    P.bump(P.COUNTER.SECRET_DOOR);   // the medal
    P.markPending();
    P.sync.pushAsync();
    VSPG.emit("progress");
    return true;
  };

  function weekState() { var w = get("sec_week", {}) || {}; return { week: typeof w.week === "string" ? w.week : null, best: num(w.best) }; }
  S.weeklyBest = function (today) { var w = weekState(); return w.week === S.week(today) ? Math.min(S.WEEKLY_CAP, w.best) : 0; };
  /** A weekly challenge game; true if it is this week's best. */
  S.weeklyScore = function (score, today) {
    var s = Math.max(0, Math.min(S.WEEKLY_CAP, Math.floor(Number(score) || 0)));
    if (s <= S.weeklyBest(today)) return false;
    set("sec_week", { week: S.week(today), best: s });
    P.markPending();
    return true;
  };

  S.runnerBest = function () { return Math.min(S.RUNNER_CAP, num(get("sec_runner", 0))); };
  /** A run of the Pili; a record goes to the secret ranking. */
  S.runnerScore = function (score) {
    var s = Math.max(0, Math.min(S.RUNNER_CAP, Math.floor(Number(score) || 0)));
    if (s <= S.runnerBest()) return false;
    set("sec_runner", s);
    P.markPending();
    return true;
  };

  /** For the leaderboard document (jocs/{uid}): sec + sec_set (this week), runner and the map "s". */
  S.uploadFields = function (today) {
    var out = {}, w = S.weeklyBest(today), r = S.runnerBest();
    if (w > 0) { out.sec = w; out.sec_set = S.week(today); }
    if (r > 0) out.runner = r;
    return out;
  };
  S.boardFields = function (today) {
    var out = S.uploadFields(today), m = S.upload(S.bests());
    if (Object.keys(m).length) out.s = m;
    return out;
  };

  S.redeemed = function () { return strList(get("sec_codes", [])); };
  S.markRedeemed = function (code) { var l = S.redeemed(); if (l.indexOf(code) < 0) l.push(code); set("sec_codes", l); };

  /** Days the games page was opened (once a day; hub start) and the first one (the "days with the games"). */
  S.recordOpen = function (today) {
    today = today || P.today();
    var o = get("sec_open", {}) || {};
    if (o.last === today) return;
    set("sec_open", { last: today, days: num(o.days) + 1, first: typeof o.first === "string" && P.validDay(o.first) ? o.first : today });
  };
  S.openDays = function () { return num((get("sec_open", {}) || {}).days); };
  S.firstDay = function () { var f = (get("sec_open", {}) || {}).first; return typeof f === "string" && P.validDay(f) ? f : null; };

  /** Bests of the secret path {field: best} (localStorage "jocs_sp"). */
  S.bests = function () {
    var raw = get("sp", {}) || {}, out = {};
    S.GAMES.forEach(function (g) { out[g.field] = Math.min(g.cap, num(raw[g.field])); });
    return out;
  };
  S.best = function (field) { return S.bests()[field] || 0; };

  /**
   * A finished secret game (SecretPath.finish): record, stars, the team's sticker at the first star,
   * the Pili Llegenda (all stages open) and the medals. The hard Pili's run also goes to the secret
   * ranking (runner). Returns the result for the game over panel (as P.finish) with secret = field
   * and secretOpened = the stages it opened. opts (tests): {hour}.
   */
  S.finish = function (field, score, opts) {
    opts = opts || {};
    var g = S.game(field);
    if (!g) throw new Error("secret game " + field);
    var s = S.cap(field, score);
    if (field === "runner") S.runnerScore(s);
    var before = S.bests();
    var record = s > (before[field] || 0);
    if (record) { var raw = get("sp", {}) || {}; raw[field] = s; set("sp", raw); }
    var after = S.bests();
    var oldStars = S.stars(g, before[field] || 0);
    var newStars = Math.max(0, S.stars(g, after[field] || 0) - oldStars);
    var C = P.COUNTER;
    P.inc(C.GAMES);
    P.inc(P.hourKey(opts.hour != null ? opts.hour : P.now().getHours()));
    var cromos = [];
    if (oldStars === 0 && newStars > 0) { var c = P.special(g.cromoId); if (c) { P.addCromo(c); cromos.push(c); } }
    if (S.done(after) && P.count(C.SECRET_PATH) === 0) P.inc(C.SECRET_PATH);
    if (S.gold(after) && P.count(C.SECRET_GOLD) === 0) P.inc(C.SECRET_GOLD);
    var medals = P.checkMedals();
    if (record || newStars > 0 || cromos.length) P.markPending();
    var opened = S.GAMES.filter(function (x) { return !S.open(x, before) && S.open(x, after); }).map(function (x) { return x.field; });
    if (P.recordToday) P.recordToday("sg_" + field, s);   // 📈 J-25
    var r = { game: g.base || g.module, secret: field, score: s, record: record, newStars: newStars, stars: S.stars(g, after[field] || 0),
      medals: medals, cromos: cromos, opened: [], secretOpened: opened, dailyBest: false };
    P.last = r;
    P.sync.pushAsync();
    VSPG.emit("progress");
    return r;
  };

  // ---------------------------------------------------------------- club codes (ClubCodes.redeem)

  /**
   * Redeems a club code: resolves {cromo} (the prize, already in the album) or {error: i18n key}.
   * Only reads codis/{CODE} (the rules let anybody signed in get one code, never list them).
   */
  S.redeem = function (input) {
    var code = S.normalizeCode(input);
    if (!code) return Promise.resolve({ error: "sec.code_bad" });
    if (S.redeemed().indexOf(code) >= 0) return Promise.resolve({ error: "sec.code_already" });
    return VSP.fs.get("codis/" + code).then(function (doc) {
      if (!doc) return { error: "sec.code_missing" };
      var until = Number(doc.expira) || 0;
      if (until < Date.now()) return { error: "sec.code_expired" };
      var cromo = typeof doc.premi === "string" ? P.special(doc.premi) : null;
      if (!cromo) return { error: "sec.code_missing" };
      P.addCromo(cromo);
      S.markRedeemed(code);
      P.bump(P.COUNTER.CLUB_CODES);
      P.markPending();
      P.sync.pushAsync();
      VSPG.emit("progress");
      return { cromo: cromo };
    }, function (e) {
      // codis/{code} is readable by anybody signed in: a 403 here means a broken session, not a missing code
      return { error: e && e.status === 404 ? "sec.code_missing" : "sec.code_offline" };
    });
  };

  // ---------------------------------------------------------------- 🛡️ S1–S16 (app 02.00.01): what the new room keeps

  /** 📖 S5 the book: the app's secrets (SecretEgg, same order) + 🧩 the riddle and ✨ the golden room. */
  S.EGGS = ["CREST", "PATH", "LEGEND", "LIVE_CODES", "CLUB_CODE", "CREDITS", "RUNNER", "BEACH", "BALL_RAIN", "GLASSES", "MANUAL_PILI",
    "TICKLES", "BEATBOX", "SLEEPY", "FOUNDING", "HALLOWEEN", "REIS", "APP_BDAY", "TIO", "GRAPES", "SCORE_2014", "COMEBACK",
    "GOLD_COIN", "DJ", "HANGING", "SEASON_END", "BOOKWORM", "ENIGMA", "GOLDEN"];
  S.EGG_EMOJI = ["🛡️", "🗺️", "👑", "🔐", "🔑", "🎬", "🏃", "🏖️", "🌧️", "👓", "🔎", "🤭", "🎤", "💤", "🕗", "🎃", "🎁", "🎂", "🪵", "🍇",
    "🔢", "🔥", "🌟", "🪩", "🙃", "😴", "🤓", "🧩", "✨"];
  /** Days after finding the room when a hidden page shows its second clue. */
  S.HINT2_DAYS = 14;
  /** What this browser shows was found (EggBookLogic.derived: counters and stickers, synced with the progress code) + marked here. */
  S.bookFound = function (counts, album, marked) {
    function c(k) { return (counts[k] || 0) > 0; }
    var out = {};
    (marked || []).forEach(function (e) { if (S.EGGS.indexOf(e) >= 0) out[e] = true; });
    if (c(P.COUNTER.SECRET_DOOR) || album.escut_secret) out.CREST = true;
    if (c(P.COUNTER.SECRET_PATH) || Object.keys(album).some(function (k) { return k.indexOf("sec_") === 0; })) out.PATH = true;
    if (album.sec_llegenda) out.LEGEND = true;
    if (P.SECRET_CODES.some(function (k) { return c(k); })) out.LIVE_CODES = true;
    if (c(P.COUNTER.CLUB_CODES)) out.CLUB_CODE = true;
    if (album.reis_regal) out.REIS = true;
    if (album.aniversari_app) out.APP_BDAY = true;
    if (album.tio_nadal) out.TIO = true;
    if (album.any_nou) out.GRAPES = true;
    if (album.rata_biblioteca) out.BOOKWORM = true;
    if (album.sala_daurada) out.GOLDEN = true;
    return S.EGGS.filter(function (e) { return out[e]; });
  };
  S.found7 = function () { return S.bookFound(P.counters(), P.album(), strList(get("book", []))); };
  S.markEgg = function (e) { var l = strList(get("book", [])); if (l.indexOf(e) < 0) { l.push(e); set("book", l); } };
  /** S5 the second clue shows when the room was found [days] or more days ago. Pure. */
  S.showHint2 = function (found, today, days) { return !!found && P.epochDay(today) - P.epochDay(found) >= (days == null ? S.HINT2_DAYS : days); };

  /** 🧩 S11 the riddle of the week: the same for everybody, no internet. Accepted answers (any language). */
  S.ENIGMA_ANSWERS = [["bloqueig", "bloqueo", "block", "bloc"], ["rotacio", "rotación", "rotation", "rotar", "rotate"], ["libero", "líbero", "libero"], ["col·locació", "colocación", "set", "setting", "colocacion", "collocacio", "colocar"], ["servei", "saque", "serve", "servicio", "service"], ["sis", "seis", "six", "6"], ["25", "vint-i-cinc", "veinticinco", "twenty-five", "twentyfive"], ["2014"], ["pili", "la pili"], ["platja", "playa", "beach", "sorra", "arena", "sand"], ["dins", "dentro", "in"], ["quatre tocs", "cuatro toques", "four hits", "4 tocs", "falta", "fault", "foul"], ["rematada", "remate", "spike", "atac", "ataque", "attack"], ["avantbraços", "antebrazos", "forearm", "bump", "avantbracos", "antebrazo", "dig", "forearm pass"], ["peu", "pie", "foot", "peus", "pies", "feet"], ["xarxa", "red", "net"]];
  S.enigmaIndex = function (iso) { return floorMod(S.weekIndex(iso), S.ENIGMA_ANSWERS.length); };
  /** "Col·locació!" → "collocacio": lower case, no accents, only letters and digits, without a leading article. Pure. */
  S.normAnswer = function (s) {
    s = String(s == null ? "" : s).toLowerCase();
    try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
    s = s.replace(/^\s*(el|la|els|les|l'|l’|un|una|the|a|an|los|las)\s+/, "").replace(/^\s*l['’]/, "");
    return s.replace(/[^a-z0-9]/g, "");
  };
  S.enigmaOk = function (i, answer) {
    var a = S.normAnswer(answer);
    return !!a && (S.ENIGMA_ANSWERS[i] || []).some(function (x) { return S.normAnswer(x) === a; });
  };
  function enigmaState(today) { var e = get("enigma", {}) || {}; return e.week === S.week(today) ? { solved: !!e.solved, tries: num(e.tries) } : { solved: false, tries: 0 }; }
  S.enigmaState = enigmaState;
  /** A try: true if right (the first riddle ever solved is a page of the book). */
  S.enigmaTry = function (answer, today) {
    today = today || P.today();
    var st = enigmaState(today), ok = S.enigmaOk(S.enigmaIndex(today), answer);
    set("enigma", { week: S.week(today), solved: st.solved || ok, tries: st.tries + (st.solved ? 0 : 1) });
    if (ok) S.markEgg("ENIGMA");
    return ok;
  };

  /** 👗 S12 the wardrobe: the Pili's secret clothes and what opens them (secrets found; the cape: the golden room). */
  S.WARDROBE = [{ id: "crown", need: 0 }, { id: "barretina", need: 4 }, { id: "headphones", need: 8 }, { id: "tophat", need: 12 }, { id: "cape", gold: true }];
  S.wardrobeOpen = function (w, found, gold) { return w.gold ? !!gold : found >= w.need; };
  S.goldDone = function () { return P.count(P.COUNTER.SECRET_GOLD) > 0 || !!P.album().sala_daurada; };
  /** The Pili's chosen secret clothes (null = none, or no longer open). */
  VSPG.myProp = function () {
    var id = get("pili_prop", null);
    var w = S.WARDROBE.filter(function (x) { return x.id === id; })[0];
    return w && S.found() && S.wardrobeOpen(w, S.found7().length, S.goldDone()) ? id : null;
  };

  /** 🔑 S10 the day each code sticker was got (from 02.00.01 on). */
  S.codeDays = function () { var m = get("sec_code_days", {}) || {}; return typeof m === "object" ? m : {}; };
  function markCodeDay(prize, today) { var m = S.codeDays(); if (!m[prize]) { m[prize] = today || P.today(); set("sec_code_days", m); } }
  /** S10 the board's clue in config/app (pista_codi + pista_fins), or null. Pure. */
  S.codeHint = function (cfg, now) {
    var l = cfg && cfg.pista_codi, until = cfg && Number(cfg.pista_fins) || 0;
    return (l === "pavello" || l === "xarxes" || l === "partit") && until > now ? l : null;
  };

  var cfgRead = null, lastRoot = null;
  function cfgNow() {
    if (VSP.config && "pista_codi" in VSP.config) return VSP.config;
    if (!cfgRead && VSP.fs && VSP.fs.get) {
      cfgRead = { loading: true };
      VSP.fs.get("config/app").then(function (o) { cfgRead = VSP.parseConfig(o); if (S.codeHint(cfgRead, Date.now()) && lastRoot && lastRoot.querySelector(".jg-codegrid")) { var y = window.pageYOffset; S.renderRoom(lastRoot, false); window.scrollTo(0, y); } },
        function () { cfgRead = {}; });
    }
    return cfgRead;
  }

  /** S3 days left of the weekly challenge (0 = today is Sunday). Pure. */
  S.daysLeft = function (iso) { var day = P.epochDay(iso || P.today()); return 6 - floorMod(day + 3, 7); };

  /** S7 where the player is on the path: the last open stop. Pure. */
  S.here = function (bests) { var h = 0; S.GAMES.forEach(function (g, i) { if (S.open(g, bests)) h = i; }); return h; };

  /** S6 «2 de novembre de 2026» in the language of the page. */
  S.longDate = function (iso) {
    if (!iso || !P.validDay(iso)) return "—";
    var p = iso.split("-"), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    try { return d.toLocaleDateString({ ca: "ca-ES", es: "es-ES", en: "en-GB" }[VSPG.lang] || "ca-ES", { day: "numeric", month: "long", year: "numeric" }); }
    catch (e) { return iso; }
  };

  // ---------------------------------------------------------------- the room (SecretRoomScreen)

  var esc = function (s) { return VSP.esc(s); };
  var rankState = null;   // {loading, docs, uid, error} while the room is shown
  var rankTab = "setmana";
  var codeMsg = null;     // {text, bad}
  var enigmaMsg = null;   // {text, bad}
  var bookPage = -1;      // -1: the first hidden page
  var mapSel = -1;        // the stop open in the map's card (-1: where the player is)
  S.TABS = ["cami", "repte", "arxiu", "rank"];
  function roomTab() { var x = get("sec_tab", "cami"); return S.TABS.indexOf(x) >= 0 ? x : "cami"; }

  function starStr(n) { var s = ""; for (var i = 0; i < S.MAX_STARS; i++) s += i < n ? "★" : "☆"; return s; }
  function card(emoji, title, body, cls) {
    return '<section class="jg-scard' + (cls ? " " + cls : "") + '"><h2>' + (emoji ? emoji + " " : "") + esc(title) + "</h2>" + body + "</section>";
  }
  function stateTag(done) { return VSPG.hub && VSPG.hub.state ? VSPG.hub.state(done) : ""; }

  // ---- 🗺️ Camí: welcome, the map, the golden door
  function heroHtml(bests, found) {
    return '<div class="jg-s7hero"><div class="jg-hero-pili" id="jg-sec-pili"></div><div><b>' + esc(t("s7.back")) + "</b><p>" +
      esc(t("s7.back_text", S.totalStars(bests), S.maxStars(), found, S.EGGS.length)) + "</p></div></div>";
  }
  /** S7 the stops along a winding path (x, y in % of the map). */
  var STOPS = [[20, 95], [62, 88], [66, 77], [32, 68], [36, 58], [72, 49], [63, 39], [28, 32], [37, 21], [67, 15], [80, 7], [50, 2]];
  function mapHtml(bests) {
    var here = S.here(bests), openN = S.GAMES.filter(function (g) { return S.open(g, bests); }).length;
    var d = "M" + STOPS.map(function (p) { return (p[0] * 3) + " " + (p[1] * 4.6 + 12); }).join(" L");
    var stops = S.GAMES.map(function (g, i) {
      var open = S.open(g, bests), st = S.stars(g, bests[g.field] || 0), next = !open && i > 0 && S.open(S.GAMES[i - 1], bests);
      var label = open ? g.title + " · " + t("hub.stars_aria", st) : next ? t("s7.stop", i + 1) + " · ?" : t("s7.stop", i + 1);
      return '<button type="button" class="jg-stop' + (open ? " open" : next ? " next" : " off") + (i === here ? " here" : "") + (i === mapSel ? " sel" : "") +
        '" data-stop="' + i + '" style="left:' + STOPS[i][0] + "%;top:" + STOPS[i][1] + '%" aria-label="' + esc(label) + '">' +
        (open ? '<span aria-hidden="true">' + g.emoji + "</span>" : next ? "?" : "") + (open ? '<i aria-hidden="true">' + starStr(st).replace(/☆/g, "") + "</i>" : "") + "</button>";
    }).join("");
    return '<div class="jg-map" role="group" aria-label="' + esc(t("s7.map_aria", openN, S.GAMES.length)) + '"><svg viewBox="0 0 300 472" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="' + d + '" fill="none" stroke="#ffd23f" stroke-width="4" stroke-dasharray="2 10" stroke-linecap="round" opacity=".8"/></svg>' + stops +
      '<div class="jg-map-pili" id="jg-map-pili" style="left:' + STOPS[here][0] + "%;top:" + STOPS[here][1] + '%" aria-hidden="true"></div></div>' +
      '<div class="jg-stopcard" id="jg-stopcard" aria-live="polite">' + stopCard(mapSel < 0 ? here : mapSel, bests) + "</div>";
  }
  function stopCard(i, bests) {
    var g = S.GAMES[i], open = S.open(g, bests), here = S.here(bests);
    var team = esc(S.teamName(g) || "Pili");
    if (open) {
      var best = bests[g.field] || 0, st = S.stars(g, best);
      return '<p class="jg-acc jg-small"><b>' + esc(t("s7.stop", i + 1)) + " · " + team + (i === here ? " · " + esc(t("s7.here")) : "") + "</b></p>" +
        "<h3>" + g.emoji + " " + esc(g.title) + '</h3><p><span class="jg-sstars" aria-label="' + esc(t("hub.stars_aria", st)) + '">' + starStr(st) + "</span>" +
        (best > 0 ? " · " + esc(t("g6.record", best)) : "") + '</p><div class="jg-row"><button type="button" class="jg-btn primary" data-sg="' + g.field + '">' + esc(t("sec.play")) +
        '</button><button type="button" class="jg-btn ghost" data-rankof="' + g.field + '">' + esc(t("s7.stop_rank")) + "</button></div>";
    }
    var prev = S.GAMES[i - 1], nextUp = i > 0 && S.open(prev, bests);
    var left = nextUp ? Math.max(1, S.OPEN_STARS - S.stars(prev, bests[prev.field] || 0)) : 0;
    return '<p class="jg-acc jg-small"><b>' + esc(t("s7.stop", i + 1)) + " · " + team + "</b></p><h3>?</h3><p>" +
      esc(nextUp ? t("s7.stop_next", left, prev.title) : t("s7.stop_far")) + "</p>";
  }
  function goldHtml(bests) {
    if (!S.gold(bests)) return '<p class="jg-s7gold-locked">' + esc(t("s7.gd_locked", S.maxStars())) + "</p>";
    return '<button type="button" class="jg-btn jg-s7gold-door wide big" id="jg-gold-door">' + esc(t("s7.gd_door")) + "</button>";
  }

  // ---- 🗝️ Repte: the weekly challenge with its state and podium, and the riddle
  function weeklyHtml(today) {
    var ch = S.challenge(today), v = P.variant(ch.variant), best = S.weeklyBest(today), left = S.daysLeft(today);
    var ends = left === 0 ? t("s7.w_ends_0") : left === 1 ? t("s7.w_ends_1") : t("s7.w_ends", left);
    return '<section class="jg-scard"><div class="jg-s7head"><h2>🗝️ ' + esc(t("sec.weekly_title")) + "</h2>" + stateTag(best > 0) + "</div>" +
      '<p class="jg-s7big">' + esc(P.title(ch.game)) + " · " + v.emoji + " " + esc(v.title) + "</p>" +
      '<p class="jg-small">' + esc(t("sec.weekly_text", P.title(ch.game), v.emoji + " " + v.title)) + " · <b>" + esc(ends) + "</b></p>" +
      '<div class="jg-row"><button type="button" class="jg-btn primary" id="jg-sec-weekly">' + esc(t("sec.play")) + '</button><span class="jg-acc"><b>' +
      esc(best > 0 ? t("sec.best", best) : t("s7.w_best_none")) + "</b></span></div>" +
      '<h3 class="jg-s7sub">' + esc(t("s7.podium")) + '</h3><div id="jg-s7podium" aria-live="polite"></div></section>';
  }
  function podiumBox() {
    var box = VSP.$("jg-s7podium");
    if (!box || !rankState) return;
    if (rankState.loading) { box.innerHTML = '<div class="jg-center"><div class="jg-spinner" aria-label="' + esc(t("rank.loading")) + '"></div></div>'; return; }
    if (rankState.error || !P.rankingOn()) { box.innerHTML = '<p class="jg-small">' + esc(t(rankState.error ? "rank.offline" : "rank.off")) + "</p>"; return; }
    var ranked = S.rank(rankState.docs, "sec", S.WEEKLY_CAP, S.week(P.today()));
    var me = ranked.map(function (e) { return e.uid; }).indexOf(rankState.uid);
    if (!ranked.length) { box.innerHTML = '<p class="jg-small">' + esc(t("sec.ranking_empty")) + "</p>"; return; }
    box.innerHTML = '<div class="jg-podium">' + [1, 0, 2].map(function (i) {
      var e = ranked[i];
      return '<div class="p' + (i + 1) + (e && e.uid === rankState.uid ? " me" : "") + '">' + (e ? '<span class="n">' + esc(e.name) + "</span><b>" + e.score + "</b>" : "") +
        '<i>' + (i + 1) + "</i></div>";
    }).join("") + '</div><p class="jg-small">' + esc(me >= 0 ? t("s7.pos", me + 1, ranked.length) : t("s7.pos_none")) + "</p>";
  }
  function enigmaHtml(today) {
    var i = S.enigmaIndex(today), st = enigmaState(today);
    var A = S.ENIGMA_ANSWERS[i], shown = /^\d+$/.test(A[0]) ? A[0] : A[{ ca: 0, es: 1, en: 2 }[VSPG.lang] || 0] || A[0];
    return '<section class="jg-scard jg-s7enigma"><div class="jg-s7head"><h2>🧩 ' + esc(t("s7.en_title")) + "</h2>" + stateTag(st.solved) + "</div>" +
      '<p class="jg-s7q">' + esc(t("s7.eq." + i)) + "</p>" +
      (st.solved ? '<p class="jg-acc"><b>' + esc(t("s7.en_done", shown)) + "</b></p>" :
        '<form class="jg-row" id="jg-en-form"><input class="jg-input grow" id="jg-en-input" maxlength="40" autocomplete="off" spellcheck="false" placeholder="' + esc(t("s7.en_answer")) +
        '" aria-label="' + esc(t("s7.en_answer")) + '"><button type="submit" class="jg-btn primary">' + esc(t("s7.en_try")) + "</button></form>" +
        (st.tries >= 3 ? '<p class="jg-small">' + esc(t("s7.en_hint", S.ENIGMA_ANSWERS[i][0].charAt(0).toUpperCase())) + "</p>" : "") +
        '<p class="jg-small">' + esc(t("s7.en_prize")) + "</p>") +
      '<p class="jg-msg' + (enigmaMsg && enigmaMsg.bad ? " bad" : "") + '" id="jg-en-msg" role="status" aria-live="polite">' + (enigmaMsg ? esc(enigmaMsg.text) : "") + "</p>" +
      '<p class="jg-small">' + esc(t("s7.en_new")) + "</p></section>";
  }

  // ---- 📖 Arxiu: the book, the wardrobe, the codes and the statistics
  function bookHtml(today) {
    var found = S.found7(), n = S.EGGS.length;
    if (bookPage < 0) { bookPage = 0; for (var k = 0; k < n; k++) if (found.indexOf(S.EGGS[k]) < 0) { bookPage = k; break; } }
    var e = S.EGGS[bookPage], got = found.indexOf(e) >= 0, hint2 = S.showHint2(S.found(), today);
    return '<section class="jg-scard"><div class="jg-s7head"><h2>' + esc(t("s7.bk_title")) + '</h2><span class="jg-acc"><b>' + esc(t("s7.bk_count", found.length, n)) + "</b></span></div>" +
      '<div class="jg-bar" aria-hidden="true"><i style="width:' + Math.round(found.length / n * 100) + '%"></i></div>' +
      '<div class="jg-page7' + (got ? "" : " hid") + '"><p class="k">' + esc(t("s7.bk_page", bookPage + 1, n)) + " · " + esc(t(got ? "s7.bk_found" : "s7.bk_hidden")) + "</p>" +
      (got ? '<p class="t">' + S.EGG_EMOJI[bookPage] + " " + esc(t("s7.bt." + e)) + "</p>" :
        '<p class="t">❓ «' + esc(t("s7.bh." + e)) + "»</p>" + (hint2 ? '<p class="h2">' + esc(t("s7.bk_hint2", t("s7.bh2." + e))) + "</p>" : "")) + "</div>" +
      '<div class="jg-row jg-s7pager"><button type="button" class="jg-btn ghost" data-bk="-1" aria-label="' + esc(t("s7.bk_prev")) + '">‹</button><span class="jg-small">' +
      esc(t("s7.bk_page", bookPage + 1, n)) + '</span><button type="button" class="jg-btn ghost" data-bk="1" aria-label="' + esc(t("s7.bk_next")) + '">›</button></div></section>';
  }
  function wardrobeHtml() {
    var found = S.found7().length, gold = S.goldDone(), mine = VSPG.myProp();
    var items = [{ id: null }].concat(S.WARDROBE).map(function (w) {
      var open = !w.id || S.wardrobeOpen(w, found, gold), name = w.id ? t("s7.p_" + w.id) : t("s7.ar_none");
      return '<button type="button" class="jg-ward' + (open ? "" : " locked") + (mine === w.id ? " on" : "") + '" data-prop="' + (w.id || "") + '"' + (open ? "" : " disabled") +
        ' aria-pressed="' + (mine === w.id) + '"><span class="jg-ward-pili" data-wp="' + (open && w.id ? w.id : "") + '" aria-hidden="true"></span><b>' + esc(open ? name : "?") + "</b>" +
        (open ? "" : '<small>' + esc(w.gold ? t("s7.ar_lock_gold") : t("s7.ar_lock", w.need)) + "</small>") + "</button>";
    }).join("");
    return card("", t("s7.ar_title"), '<p class="jg-small">' + esc(t("s7.ar_text")) + '</p><div class="jg-wardrobe">' + items + "</div>");
  }
  function codesHtml() {
    var album = P.album(), days = S.codeDays(), got = S.CODE_PRIZES.filter(function (id) { return album[id]; }).length;
    var hint = S.codeHint(cfgNow(), Date.now());
    var grid = '<div class="jg-codegrid">' + S.CODE_PRIZES.map(function (id) {
      var c = P.special(id), has = !!album[id];
      return '<div class="jg-codec' + (has ? " got" : "") + '"><span aria-hidden="true">' + (has ? c.emoji : "?") + "</span><b>" + esc(has ? c.title : t("s7.cd_find")) + "</b>" +
        (has && days[id] ? "<small>" + esc(S.longDate(days[id])) + "</small>" : "") + "</div>";
    }).join("") + "</div>";
    return card("🔑", t("sec.codes_title"),
      (hint ? '<p class="jg-codehint">' + esc(t("s7.cd_hint_" + hint)) + "</p>" : "") +
      "<p>" + esc(t("sec.codes_text")) + "</p>" +
      '<div class="jg-row"><input class="jg-input grow" id="jg-sec-code" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' +
      esc(t("sec.code_label")) + '" aria-label="' + esc(t("sec.code_label")) + '">' +
      '<button type="button" class="jg-btn primary" id="jg-sec-redeem" disabled>' + esc(t("sec.code_go")) + "</button></div>" +
      '<p class="jg-msg' + (codeMsg && codeMsg.bad ? " bad" : "") + '" id="jg-sec-code-msg" role="status" aria-live="polite">' + (codeMsg ? esc(codeMsg.text) : "") + "</p>" +
      '<p class="jg-acc jg-small"><b>' + esc(t("s7.cd_count", got, S.CODE_PRIZES.length)) + "</b></p>" + grid);
  }

  /** The secret statistics (only in this browser; the counters also come with a progress code). */
  S.stats = function (today) {
    today = today || P.today();
    var first = S.firstDay() || today, counters = P.counters();
    var hour = S.favouriteHour(counters);
    return [
      ["📅", t("sec.st_days", Math.max(1, P.epochDay(today) - P.epochDay(first) + 1))],
      ["📲", t("sec.st_opened", S.openDays())],
      ["🎮", t("sec.st_games", counters[P.COUNTER.GAMES] || 0)],
      ["🕒", hour === null ? t("sec.st_hour_none") : t("sec.st_hour", hour)],
      ["⭐", t("sec.st_stars", P.totalStars(P.bests()))],
      ["🃏", t("sec.st_cromos", Object.keys(P.album()).length)],
      ["🏅", t("sec.st_medals", P.medals().length)],
      ["📡", t("sec.st_lives", counters[P.COUNTER.LIVES_FOLLOWED] || 0)],
      ["👏", t("sec.st_claps", counters[P.COUNTER.CLAPS] || 0, counters[P.COUNTER.DRUMS] || 0)],
      ["🛡️", t("sec.st_found", S.longDate(S.found()))]
    ];
  };
  function statsHtml(today) {
    return card("📊", t("sec.stats_title"), S.stats(today).map(function (x) {
      return '<p class="jg-sstat"><span aria-hidden="true">' + x[0] + "</span> " + esc(x[1]) + "</p>";
    }).join("") + '<p class="jg-small">' + esc(t("sec.stats_note")) + "</p>");
  }

  // ---- 🏆 Rànquings: one at a time, chosen from a short list (the stops open, and the weekly challenge)
  function rankingHtml(bests) {
    var opts = [["setmana", "🗝️ " + t("sec.weekly_title")]].concat(S.GAMES.filter(function (g) { return S.open(g, bests); }).map(function (g) { return [g.field, g.emoji + " " + g.title]; }));
    if (!opts.some(function (o) { return o[0] === rankTab; })) rankTab = "setmana";
    return card("🏆", t("sec.ranking_title"),
      (P.nickname() ? "" : '<p class="jg-small">' + esc(t("sec.need_nick")) + "</p>") +
      '<label class="jg-small" for="jg-s7rank">' + esc(t("s7.rank_pick")) + '</label><select class="jg-input jg-s7select" id="jg-s7rank">' + opts.map(function (o) {
        return '<option value="' + o[0] + '"' + (o[0] === rankTab ? " selected" : "") + ">" + esc(o[1]) + "</option>";
      }).join("") + '</select><p class="jg-acc" id="jg-s7mypos" aria-live="polite"></p><div id="jg-sec-rank"></div>');
  }
  function showRank() {
    podiumBox();
    var box = VSP.$("jg-sec-rank");
    if (!box || !rankState) return;
    var hub = VSPG.hub, pos = VSP.$("jg-s7mypos");
    if (!P.rankingOn()) { box.innerHTML = '<p class="jg-empty">' + esc(t("rank.off")) + "</p>"; return; }
    if (rankState.loading) { box.innerHTML = '<div class="jg-center"><div class="jg-spinner" aria-label="' + esc(t("rank.loading")) + '"></div></div>'; return; }
    if (rankState.error) {
      box.innerHTML = '<div class="jg-center"><p>' + esc(t("rank.offline")) + '</p><button type="button" class="jg-btn primary" id="jg-sec-retry">' +
        esc(t("rank.retry")) + "</button></div>";
      VSP.$("jg-sec-retry").onclick = function () { rankState = null; loadRank(); };
      return;
    }
    var docs = rankState.docs, ranked;
    if (rankTab === "setmana") ranked = S.rank(docs, "sec", S.WEEKLY_CAP, S.week(P.today()));
    else if (rankTab === "runner") ranked = S.rankRunner(docs);
    else ranked = S.rankPath(docs, rankTab);
    var me = ranked.map(function (e) { return e.uid; }).indexOf(rankState.uid);
    if (pos) pos.innerHTML = ranked.length ? "<b>" + esc(me >= 0 ? t("s7.pos", me + 1, ranked.length) : t("s7.pos_none")) + "</b>" : "";
    box.innerHTML = hub.rankList(ranked, rankState.uid, t("sec.ranking_empty"));
    var ep = box.querySelector(".jg-empty-pili");
    if (ep) VSPG.piliWidget(ep, 90, { mood: "wink", style: "champion", prop: "crown" });
  }
  function loadRank() {
    if (rankState) { showRank(); return; }
    if (!P.rankingOn()) { rankState = { docs: [] }; showRank(); return; }
    var mine = rankState = { loading: true };
    showRank();
    P.board.load().then(function (r) { mine.docs = r.docs; mine.uid = r.uid; }, function () { mine.error = true; mine.docs = []; })
      .then(function () { mine.loading = false; if (rankState === mine) showRank(); });
  }

  /** S1 the door: once a day, a tap goes in; never with «Menys moviment». */
  function door(page) {
    var today = P.today();
    if (get("sec_door", null) === today || (VSPG.lessMotion && VSPG.lessMotion())) return;
    set("sec_door", today);
    var d = document.createElement("button");
    d.type = "button"; d.className = "jg-door"; d.setAttribute("aria-label", t("s7.door_skip"));
    d.innerHTML = '<span class="l"></span><span class="r"></span><b>' + esc(t("sec.title")) + "</b><small>" + esc(t("s7.door_skip")) + "</small>";
    function go() { d.classList.add("open"); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 700); }
    d.onclick = go;
    page.appendChild(d);
    setTimeout(go, 1600);
  }

  /** Renders the room in [root] (hub.js routes #sala here). [fresh]: entering (not a re-render). */
  S.renderRoom = function (root, fresh) {
    var hub = VSPG.hub, today = P.today();
    lastRoot = root;
    if (fresh) { rankState = null; codeMsg = null; enigmaMsg = null; bookPage = -1; mapSel = -1; }
    var justFound = fresh ? S.discover(today) : false;
    var bests = S.bests(), found = S.found7().length, tab = roomTab();
    var tabs = '<div class="jg-s7tabs" role="tablist">' + S.TABS.map(function (x) {
      return '<button type="button" role="tab" class="' + (x === tab ? "on" : "") + '" aria-selected="' + (x === tab) + '" data-rtab="' + x + '">' + esc(t("s7.tab_" + (x === "rank" ? "rank" : x))) + "</button>";
    }).join("") + "</div>";
    var count = '<p class="jg-s7count" aria-label="' + esc(t("s7.counts_aria", S.totalStars(bests), S.maxStars(), found, S.EGGS.length)) + '">' +
      S.totalStars(bests) + "/" + S.maxStars() + " ⭐ · " + found + "/" + S.EGGS.length + " 🔍</p>";
    var content = tab === "repte" ? weeklyHtml(today) + enigmaHtml(today)
      : tab === "arxiu" ? bookHtml(today) + wardrobeHtml() + codesHtml() + statsHtml(today)
      : tab === "rank" ? rankingHtml(bests)
      : heroHtml(bests, found) + card("🗺️", t("sec.path_title"), mapHtml(bests)) + goldHtml(bests);
    var body = hub.page(t("sec.title"), count + tabs + content +
      '<button type="button" class="jg-btn outline wide big" id="jg-sec-games">🎮 ' + esc(t("sec.all_games")) + "</button>");
    var page = root.querySelector(".jg-page");
    if (page) { page.classList.add("jg-secret", "jg-night"); if (fresh) door(page); }
    var prop = VSPG.myProp() || "crown";
    if (VSP.$("jg-sec-pili")) VSPG.piliWidget(VSP.$("jg-sec-pili"), 96, { mood: "wink", style: S.gold(bests) ? "legend" : "champion", prop: prop });
    if (VSP.$("jg-map-pili")) VSPG.piliWidget(VSP.$("jg-map-pili"), 34, { mood: "happy", style: "champion", prop: prop, shadow: false });
    VSP.each("[data-wp]", function (el) { VSPG.piliWidget(el, 56, { mood: "happy", style: "champion", prop: el.getAttribute("data-wp") || null, shadow: false }); }, body);
    VSP.each("[data-rtab]", function (b) {
      b.onclick = function () { set("sec_tab", b.getAttribute("data-rtab")); S.renderRoom(root, false); window.scrollTo(0, 0); };
    }, body);
    VSP.each("[data-stop]", function (b) {
      b.onclick = function () {
        mapSel = Number(b.getAttribute("data-stop"));
        VSP.each("[data-stop]", function (x) { x.classList.toggle("sel", x === b); }, body);
        VSP.$("jg-stopcard").innerHTML = stopCard(mapSel, bests);
        bindStopCard(root, body);
      };
    }, body);
    bindStopCard(root, body);
    if (VSP.$("jg-sec-weekly")) VSP.$("jg-sec-weekly").onclick = function () { hub.go("setmanal"); };
    if (VSP.$("jg-gold-door")) VSP.$("jg-gold-door").onclick = function () { hub.go("daurada"); };
    if (VSP.$("jg-s7rank")) VSP.$("jg-s7rank").onchange = function () { rankTab = this.value; showRank(); };
    VSP.each("[data-bk]", function (b) {
      b.onclick = function () { bookPage = (bookPage + Number(b.getAttribute("data-bk")) + S.EGGS.length) % S.EGGS.length; S.renderRoom(root, false); };
    }, body);
    VSP.each("[data-prop]", function (b) {
      b.onclick = function () { set("pili_prop", b.getAttribute("data-prop") || null); var y = window.pageYOffset; S.renderRoom(root, false); window.scrollTo(0, y); };
    }, body);
    var ef = VSP.$("jg-en-form");
    if (ef) ef.onsubmit = function (e) {
      e.preventDefault();
      var v = VSP.$("jg-en-input").value;
      if (!S.normAnswer(v)) return;
      var ok = S.enigmaTry(v, today);
      enigmaMsg = ok ? { text: t("s7.en_ok"), bad: false } : { text: t("s7.en_bad"), bad: true };
      if (ok) { VSPG.sfx.play("star"); P.sync.pushAsync(); }
      var y = window.pageYOffset; S.renderRoom(root, false); window.scrollTo(0, y);
      if (!ok && VSP.$("jg-en-input")) VSP.$("jg-en-input").focus();
    };
    VSP.$("jg-sec-games").onclick = function () { hub.go(""); };
    if (VSP.$("jg-sec-code")) bindCodes(root);
    if (tab === "repte" || tab === "rank") loadRank();
    if (justFound) {
      var d = VSPG.modal(t("sec.found_title"), '<div class="jg-center"><div id="jg-sec-found-pili"></div></div><p>' + esc(t("sec.found_text")) + "</p>",
        [{ text: t("fr.go"), primary: true }]);
      VSPG.piliWidget(d.el.querySelector("#jg-sec-found-pili"), 100, { mood: "cheer", style: "champion", prop: "crown" });
    }
    return body;
  };
  function bindStopCard(root, body) {
    VSP.each("#jg-stopcard [data-sg]", function (b) { b.onclick = function () { VSPG.hub.go("secret=" + b.getAttribute("data-sg")); }; }, body);
    VSP.each("#jg-stopcard [data-rankof]", function (b) {
      b.onclick = function () { rankTab = b.getAttribute("data-rankof"); set("sec_tab", "rank"); S.renderRoom(root, false); window.scrollTo(0, 0); };
    }, body);
  }

  /** ✨ S16 the golden room (#daurada): only with every stop at 5 ⭐. The first time: the golden sticker and the book's page. */
  S.renderGold = function (root) {
    var hub = VSPG.hub;
    if (!S.gold(S.bests())) { hub.go("sala"); return null; }
    var c = P.special("sala_daurada"), fresh = !P.album().sala_daurada;
    if (fresh && c) { P.addCromo(c); S.markEgg("GOLDEN"); P.markPending(); P.sync.pushAsync(); VSPG.emit("progress"); }
    var body = hub.page(t("s7.gd_title"),
      '<div class="jg-goldroom"><div class="jg-gold-trophy" aria-hidden="true">🏆</div><div id="jg-gold-pili"></div>' +
      "<h2>" + esc(t("s7.gd_legend", S.maxStars())) + "</h2><p><b>" + esc(t("s7.gd_made")) + "</b></p>" +
      '<div class="jg-credits"><p>' + esc(t("s7.gd_c1")) + "</p><p>" + esc(t("s7.gd_c2")) + "</p><p>" + esc(t("s7.gd_c3")) + "</p></div>" +
      '<button type="button" class="jg-btn big" id="jg-gold-tune">' + esc(t("s7.gd_play")) + "</button>" +
      '<p class="jg-gold-cromo">' + (c ? c.emoji + " " + esc(t("s7.gd_cromo", c.title)) : "") + "</p><p>" + esc(t("s7.gd_cape")) + "</p></div>" +
      '<button type="button" class="jg-btn outline wide big" id="jg-gold-back">🛡️ ' + esc(t("sec.title")) + "</button>");
    var page = root.querySelector(".jg-page");
    if (page) page.classList.add("jg-secret", "jg-gold");
    VSPG.piliWidget(VSP.$("jg-gold-pili"), 130, { mood: "cheer", style: "legend", prop: "cape" });
    VSP.$("jg-gold-tune").onclick = function () { if (VSPG.sfx.tune) VSPG.sfx.tune(); };
    VSP.$("jg-gold-back").onclick = function () { hub.go("sala"); };
    return body;
  };

  function bindCodes(root) {
    var input = VSP.$("jg-sec-code"), btn = VSP.$("jg-sec-redeem"), busy = false;
    function setMsg(text, bad) {
      codeMsg = text ? { text: text, bad: !!bad } : null;
      var el = VSP.$("jg-sec-code-msg");
      if (el) { el.textContent = text || ""; el.classList.toggle("bad", !!bad); }
    }
    function check() { btn.disabled = busy || S.normalizeCode(input.value) === null; }
    input.oninput = check;
    input.onkeydown = function (e) { if (e.key === "Enter" && !btn.disabled) btn.click(); };
    btn.onclick = function () {
      if (busy) return;
      busy = true; check();
      setMsg(t("sync.wait"), false);
      S.redeem(input.value).then(function (r) {
        busy = false;
        if (r.cromo) {
          markCodeDay(r.cromo.id);
          codeMsg = { text: t("sec.code_prize", r.cromo.emoji + " " + r.cromo.title), bad: false };
          if (!document.body.contains(btn)) return;
          // the stats and the album changed: draw the room again where it was
          var y = window.pageYOffset; S.renderRoom(root, false); window.scrollTo(0, y);
          return;
        }
        setMsg(t(r.error), true);
        check();
      });
    };
    check();
  }
})();
