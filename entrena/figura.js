/* Entrena (web): the stick figure that shows how each warm-up exercise is done (E3).
 * The same poses as the app (app/src/main/java/cat/voleisantpedor/app/extras/WarmupFigure.kt): change both.
 * A pose = 11 points in a box 0..100 wide, -14..110 high (the floor at y = 104):
 * head, neck, hip, left knee, left foot, right knee, right foot, left elbow, left hand, right elbow, right hand.
 * Each exercise goes from pose A to pose B and back while t goes 0..1 (it loops); "arms" turns the hands in circles; "ball" and
 * "dx"/"dy" move a ball or the whole body. VSPF.svg(anim) makes the <svg>, VSPF.pose(svg, anim, t) moves it. */
(function () {
  "use strict";
  var S = [[50, 16], [50, 26], [50, 56], [45, 78], [44, 102], [55, 78], [56, 102], [41, 40], [39, 54], [59, 40], [61, 54]];
  var P = {
    run: { a: [[53, 16], [51, 26], [48, 56], [60, 70], [57, 87], [46, 80], [40, 102], [42, 40], [37, 51], [58, 38], [65, 31]],
      b: [[53, 16], [51, 26], [48, 56], [46, 80], [40, 102], [60, 70], [57, 87], [58, 38], [65, 31], [42, 40], [37, 51]], dy: -4 },
    arms: { a: S, b: S, circle: 13 },
    hips: { a: [[48, 16], [48, 26], [44, 57], [42, 79], [44, 102], [52, 79], [56, 102], [36, 44], [40, 57], [58, 44], [51, 57]],
      b: [[52, 16], [52, 26], [56, 57], [48, 79], [44, 102], [58, 79], [56, 102], [42, 44], [49, 57], [64, 44], [60, 57]] },
    side: { a: [[50, 24], [50, 34], [50, 62], [40, 82], [36, 102], [60, 82], [64, 102], [40, 48], [43, 60], [60, 48], [57, 60]],
      b: [[50, 24], [50, 34], [50, 62], [39, 82], [31, 102], [61, 82], [69, 102], [40, 48], [43, 60], [60, 48], [57, 60]], dx: 16 },
    lunge: { a: [[51, 16], [50, 26], [50, 56], [52, 78], [52, 102], [48, 78], [48, 102], [45, 42], [52, 55], [47, 42], [53, 56]],
      b: [[48, 30], [47, 40], [46, 68], [64, 74], [64, 102], [37, 92], [22, 100], [43, 55], [50, 68], [45, 55], [51, 69]] },
    jump: { a: [[50, 30], [50, 40], [50, 68], [41, 84], [44, 102], [59, 84], [56, 102], [43, 52], [38, 66], [57, 52], [62, 66]],
      b: [[50, 6], [50, 16], [50, 46], [47, 70], [47, 94], [53, 70], [53, 94], [42, 8], [36, -6], [58, 8], [64, -6]] },
    ball: { a: [[50, 26], [50, 36], [50, 64], [41, 84], [38, 102], [59, 84], [62, 102], [46, 50], [50, 62], [54, 50], [50, 62]],
      b: [[50, 16], [50, 26], [50, 56], [45, 78], [40, 102], [55, 78], [60, 102], [45, 38], [50, 46], [55, 38], [50, 46]], ball: [[50, 55], [50, -6]] },
    still: { a: S, b: [[50, 16], [50, 26], [50, 56], [45, 78], [44, 102], [55, 78], [56, 102], [38, 32], [27, 24], [62, 32], [73, 24]] },
    balance: { a: [[50, 16], [50, 26], [49, 56], [47, 78], [47, 102], [58, 66], [58, 86], [38, 32], [26, 33], [62, 32], [74, 33]],
      b: [[51, 16], [51, 26], [50, 56], [47, 78], [47, 102], [59, 67], [59, 87], [39, 33], [27, 37], [63, 31], [75, 28]] },
    squat: { a: [[51, 16], [50, 26], [50, 56], [52, 78], [52, 102], [48, 78], [48, 102], [56, 34], [68, 35], [55, 35], [67, 36]],
      b: [[56, 38], [52, 47], [38, 74], [58, 78], [54, 102], [57, 79], [53, 102], [62, 52], [75, 52], [61, 53], [74, 53]] },
    land: { a: [[50, 6], [50, 16], [50, 46], [48, 70], [47, 94], [52, 70], [53, 94], [41, 10], [36, 0], [59, 10], [64, 0]],
      b: [[50, 30], [50, 40], [50, 68], [40, 84], [43, 102], [60, 84], [57, 102], [41, 52], [36, 58], [59, 52], [64, 58]] },
    plank: { a: [[84, 70], [75, 76], [46, 82], [30, 90], [14, 99], [30, 90], [14, 99], [73, 101], [86, 102], [73, 101], [86, 102]],
      b: [[84, 69], [75, 75], [46, 78], [30, 88], [14, 99], [30, 88], [14, 99], [73, 101], [86, 102], [73, 101], [86, 102]] },
    shoulder: { a: [[50, 16], [50, 26], [50, 56], [45, 78], [44, 102], [55, 78], [56, 102], [41, 44], [47, 52], [59, 44], [53, 52]],
      b: [[50, 16], [50, 26], [50, 56], [45, 78], [44, 102], [55, 78], [56, 102], [41, 44], [27, 48], [59, 44], [73, 48]] }
  };
  var BONES = [[1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [1, 7], [7, 8], [1, 9], [9, 10]];
  var NS = "http://www.w3.org/2000/svg";

  function mix(a, b, t) { return a + (b - a) * t; }

  /** The 11 points of [anim] at t (0..1), and the ball's centre (or null). Pure. */
  function points(anim, t) {
    var p = P[anim] || P.still;
    var e = (1 - Math.cos(2 * Math.PI * t)) / 2;
    var pts = p.a.map(function (q, i) { return [mix(q[0], p.b[i][0], e), mix(q[1], p.b[i][1], e)]; });
    if (p.circle) {
      var r = p.circle, ang = t * 2 * Math.PI;
      pts[7] = [41, 36]; pts[9] = [59, 36];
      pts[8] = [41 - r * Math.cos(ang), 36 + r * Math.sin(ang)];
      pts[10] = [59 + r * Math.cos(ang), 36 + r * Math.sin(ang)];
    }
    var dx = (p.dx || 0) * (e - 0.5) * 2, dy = (p.dy || 0) * Math.abs(Math.sin(2 * Math.PI * t));
    pts = pts.map(function (q) { return [q[0] + dx, q[1] + dy]; });
    var ball = p.ball ? [mix(p.ball[0][0], p.ball[1][0], e) + dx, mix(p.ball[0][1], p.ball[1][1], e)] : null;
    return { pts: pts, ball: ball };
  }

  function el(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  /** A new figure: <svg class="ef-fig"> with its lines (colour by CSS: .ef-fig line, circle). */
  function svg() {
    var s = el("svg", { viewBox: "-6 -16 112 126", "class": "ef-fig", "aria-hidden": "true" });
    s.appendChild(el("line", { x1: -4, y1: 105, x2: 104, y2: 105, "class": "ef-floor" }));
    BONES.forEach(function () { s.appendChild(el("line", { "class": "ef-bone" })); });
    s.appendChild(el("circle", { r: 8.5, "class": "ef-head" }));
    s.appendChild(el("circle", { r: 5.5, "class": "ef-ball" }));
    return s;
  }

  function pose(s, anim, t) {
    var r = points(anim, t), bones = s.querySelectorAll(".ef-bone");
    BONES.forEach(function (b, i) {
      var a = r.pts[b[0]], c = r.pts[b[1]];
      bones[i].setAttribute("x1", a[0].toFixed(1)); bones[i].setAttribute("y1", a[1].toFixed(1));
      bones[i].setAttribute("x2", c[0].toFixed(1)); bones[i].setAttribute("y2", c[1].toFixed(1));
    });
    var h = s.querySelector(".ef-head");
    h.setAttribute("cx", r.pts[0][0].toFixed(1)); h.setAttribute("cy", r.pts[0][1].toFixed(1));
    var b = s.querySelector(".ef-ball");
    if (r.ball) { b.setAttribute("cx", r.ball[0].toFixed(1)); b.setAttribute("cy", r.ball[1].toFixed(1)); b.setAttribute("visibility", "visible"); }
    else b.setAttribute("visibility", "hidden");
  }

  /** How long one loop (A→B→A) takes, in ms (as the app). */
  var SPEED = { run: 760, jump: 1300, arms: 1800, hips: 1800, side: 1400, lunge: 2400, ball: 1600, still: 4800, balance: 3600,
    squat: 2600, land: 1600, plank: 4000, shoulder: 2200 };

  window.VSPF = { ANIMS: Object.keys(P), points: points, svg: svg, pose: pose, SPEED: SPEED };
})();
