'use strict';
/* The road network. Every lane is a path (a line of points with heights) that knows which paths can follow it, so cars turn, climb ramps and merge,
   and the road that is drawn is built from the same points the cars drive on. Right-hand traffic. */
var DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];                 // E S W N; the right of direction d is DIR[(d+1)%4]
var NET = new Map(), RIB = new Map();
var HWOFF = [0.45, 0.95], HWH = 3 * FH, OVH = 2.7 * FH;
function netFlush() { NET.clear(); RIB.clear(); if (typeof trafficReset === 'function') trafficReset(); }

function Path(id, pts, o) {
  o = o || {};
  var cum = [0], k;
  for (k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  this.id = id; this.pts = pts; this.cum = cum; this.len = cum[cum.length - 1]; this.preds = []; this._next = null; this.nextFn = o.next || null;
  this.hw = !!o.hw; this.v = o.v || (o.hw ? 2.3 : 1.0); this.sig = o.sig || null; this.node = o.node || null; this.conn = !!o.conn;
  this.cars = []; this.seen = 0;
}
Path.prototype.next = function () { if (!this._next) { this._next = this.nextFn ? this.nextFn() : []; var self = this; this._next.forEach(function (n) { if (n.preds.indexOf(self) < 0) n.preds.push(self); }); } return this._next; };
/* [x, y, z, dx, dy] at distance s */
Path.prototype.at = function (s) {
  var c = this.cum, p = this.pts, lo = 0, hi = p.length - 1;
  s = s < 0 ? 0 : s > this.len ? this.len : s;
  while (hi - lo > 1) { var m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  var d = c[hi] - c[lo] || 1, f = (s - c[lo]) / d, a = p[lo], b = p[hi];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, (b[0] - a[0]) / d, (b[1] - a[1]) / d];
};
function path(id, make) { var p = NET.get(id); if (!p) { p = make(); NET.set(id, p); } return p; }

/* ----- curve helpers ----- */
function catmull(c, step) {                                    // a smooth line through the control points, sampled about every step cells
  var out = [c[0]];
  for (var k = 0; k < c.length - 1; k++) {
    var p0 = c[Math.max(0, k - 1)], p1 = c[k], p2 = c[k + 1], p3 = c[Math.min(c.length - 1, k + 2)], n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / (step || 0.45)));
    for (var q = 1; q <= n; q++) {
      var t = q / n, t2 = t * t, t3 = t2 * t, r = [];
      for (var a = 0; a < 2; a++) r[a] = 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3);
      out.push(r);
    }
  }
  return out;
}
function line(a, b, step) { var n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (step || 0.5))), o = []; for (var k = 0; k <= n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); return o; }
function bezier(p0, p1, p2, p3, n) { var o = []; for (var k = 0; k <= n; k++) { var t = k / n, u = 1 - t; o.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); } return o; }
/* a highway or ramp humps up wherever it crosses water, so it stands on a bridge */
var HWB = 17;
function waterLift(x, y) {
  var i = Math.floor(x), j = Math.floor(y);
  return memo(WC.wl, ck(i, j), function () {
    if (isWater(i, j)) return HWB;
    for (var d = 1; d <= 9; d++) if (isWater(i + d, j) || isWater(i - d, j) || isWater(i, j + d) || isWater(i, j - d)) return HWB * smooth(clamp((10 - d) / 9, 0, 1));
    return 0;
  });
}
function overWater(zfn) { return function (f, p) { return Math.max(zfn(f, p), waterLift(p[0], p[1])); }; }
function withZ(xy, zfn) { var L = 0, d = [0], k; for (k = 1; k < xy.length; k++) { L += Math.hypot(xy[k][0] - xy[k - 1][0], xy[k][1] - xy[k - 1][1]); d.push(L); } return xy.map(function (p, n) { return [p[0], p[1], zfn(d[n] / (L || 1), p)]; }); }
function rise(a, b, f0, f1) { return function (f) { return a + (b - a) * smooth(clamp((f - (f0 || 0)) / ((f1 || 1) - (f0 || 0)), 0, 1)); }; }

/* ----- city lanes. Streets have one lane each way, avenues two (0 inner, 1 kerb side). ----- */
function nodeXY(n, m) { return [XL(n), YL(m)]; }
function nbr(n, m, d) { return d === 0 ? [n + 1, m] : d === 1 ? [n, m + 1] : d === 2 ? [n - 1, m] : [n, m - 1]; }
function edgeArt(n, m, d) { return d % 2 ? artX(n) : artY(m); }
var LANES_A = [0.22, 0.62], LANES_S = [0.3];
function laneOffs(art) { return art ? LANES_A : LANES_S; }
function sigOf(n, m, d) { return degree(n, m) >= 3 ? { axis: d % 2, th: hash(n, m, 43) * 16, key: n + ',' + m } : null; }
function cityLane(n, m, d, lane) {
  var e = nodeArms(n, m)[d]; if (!e) return null;
  var offs = laneOffs(edgeArt(n, m, d)); lane = Math.min(lane, offs.length - 1);
  var id = 'c' + n + ',' + m + ',' + d + ',' + lane;
  return path(id, function () {
    var A = nodeXY(n, m), t = nbr(n, m, d), B = nodeXY(t[0], t[1]), D = DIR[d], R = DIR[(d + 1) % 4], off = offs[lane];
    var xy = line([A[0] + D[0] + R[0] * off, A[1] + D[1] + R[1] * off], [B[0] - D[0] + R[0] * off, B[1] - D[1] + R[1] * off], 0.6);
    var span = Math.abs(B[0] - A[0]) + Math.abs(B[1] - A[1]);
    xy = bendPoints(d % 2 ? 'v' : 'h', d === 2 ? t[0] : n, d === 3 ? t[1] : m, xy);
    var pts = xy.map(function (p) { var u = Math.abs(p[0] - A[0]) * Math.abs(D[0]) + Math.abs(p[1] - A[1]) * Math.abs(D[1]); return [p[0], p[1], e === 2 ? overZ(u, span) : e === 3 ? bridgeZ(p[0], p[1]) : 0]; });
    var p = new Path(id, pts, { v: 0.95 + 0.25 * hash(n + d, m, 44), sig: sigOf(t[0], t[1], d), next: function () { return exits(t[0], t[1], d, lane, offs.length, pts[pts.length - 1]); } });
    return p;
  });
}
function overZ(u, span) { return OVH * smooth(clamp((6.8 - Math.abs(u - span / 2)) / 3.4, 0, 1)); }
function bridgeZ(x, y) {                                       // a river bridge humps up from each bank
  var d = 0; while (d < 4 && riverAt(Math.floor(x) - d, Math.floor(y)) && riverAt(Math.floor(x) + d, Math.floor(y))) d++;
  return Math.min(11, d * 4);
}
/* everything a car arriving at node (n,m) heading d may do next, as short turning paths through the junction */
function exits(n, m, d, lane, nl, from) {
  function collect(strict) {
    var out = [];
    for (var q = 0; q < 3; q++) {
      var d2 = (d + [0, 1, 3][q]) % 4, turn = q;               // 0 ahead, 1 right, 2 left
      var tl = null, offs = laneOffs(edgeArt(n, m, d2)), want = turn === 2 ? 0 : turn === 1 ? offs.length - 1 : Math.min(lane, offs.length - 1);
      if (strict && nl > 1 && ((turn === 2 && lane !== 0) || (turn === 1 && lane !== nl - 1))) continue;
      tl = cityLane(n, m, d2, want); if (tl) out.push(connector(n, m, d, lane, d2, from, tl));
      var on = onRamp(n, m, d2); if (on && !(strict && nl > 1 && turn === 2)) out.push(connector(n, m, d, lane, d2 + 4, from, on));
    }
    return out;
  }
  var r = collect(true);
  if (!r.length) r = collect(false);
  if (!r.length) { var back = cityLane(n, m, (d + 2) % 4, lane); if (back) r = [connector(n, m, d, lane, (d + 2) % 4, from, back)]; }   // a dead end: turn round
  return r;
}
function connector(n, m, d, lane, d2, from, to) {
  var id = 'k' + n + ',' + m + ',' + d + ',' + lane + '>' + d2;
  return path(id, function () {
    var a = from, b = to.pts[0], D = DIR[d], D2 = DIR[d2 % 4], dist = Math.hypot(b[0] - a[0], b[1] - a[1]), h = dist * ((d2 + 2) % 4 === d ? 1.1 : 0.45);
    var xy = bezier([a[0], a[1]], [a[0] + D[0] * h, a[1] + D[1] * h], [b[0] - D2[0] * h, b[1] - D2[1] * h], [b[0], b[1]], 10);
    var p = new Path(id, withZ(xy, rise(a[2], b[2])), { v: (d2 % 4) === d ? 1.1 : 0.7, conn: true, node: n + ',' + m, next: function () { return [to]; } });
    p.from = d + ',' + lane; return p;
  });
}

/* ----- highway segments between two junctions, with a pair of slip ramps to the frontage road halfway ----- */
var SEG0 = ZR, SLIP_OFF = 34, SLIP_ON = 78;
/* the frame of one carriageway: o 'h' or 'v', f 0 travelling +, 1 travelling - */
function carriage(o, k, l, f) {
  var d = o === 'h' ? (f ? 2 : 0) : (f ? 3 : 1), sk = o === 'h' && f ? k + 1 : k, sl = o === 'v' && f ? l + 1 : l, D = DIR[d], R = DIR[(d + 1) % 4], x = hx(sk), y = hy(sl);
  return { d: d, P: function (s, r) { return [x + D[0] * s + R[0] * r, y + D[1] * s + R[1] * r]; } };
}
function slipNode(o, k, l, f) {                                // grid indices of the frontage crossing this side's ramps meet
  if (o === 'v') return f ? [7 * k, 9 * l + 4] : [7 * (k - 1) + 6, 9 * l + 4];
  return f ? [7 * k + 3, 9 * (l - 1) + 8] : [7 * k + 3, 9 * l];
}
function hasSlip(o, k, l, f) { if (!(o === 'h' ? hwH(k, l) : hwV(k, l))) return false; var n = slipNode(o, k, l, f); return degree(n[0], n[1]) > 0; }
function segPath(o, k, l, f, lane, q) {
  var id = 's' + o + k + ',' + l + ',' + f + lane + q;
  return path(id, function () {
    var C = carriage(o, k, l, f), br = [SEG0, SLIP_OFF, SLIP_ON, HS - ZR], pts = withZ(line(C.P(br[q], HWOFF[lane]), C.P(br[q + 1], HWOFF[lane]), 0.8), overWater(function () { return 0; }));
    return new Path(id, pts, {
      hw: true, v: lane ? 2.0 : 2.5, next: function () {
        if (q === 0) { var r = [segPath(o, k, l, f, lane, 1)]; if (lane === 1 && hasSlip(o, k, l, f)) r.push(offRamp(o, k, l, f)); return r; }
        if (q === 1) return [segPath(o, k, l, f, lane, 2)];
        var fk = o === 'h' && !f ? k + 1 : k, fl = o === 'v' && !f ? l + 1 : l, arm = o === 'h' ? (f ? 0 : 2) : (f ? 1 : 3);
        var e = junction(fk, fl).entry[arm]; return e ? [e[lane]] : [];
      }
    });
  });
}
function slipXY(o, k, l, f, on) {
  var C = carriage(o, k, l, f), c = on ? [[57, 8.62], [61, 8.55], [66, 6.6], [70, 3.4], [74, 1.5], [SLIP_ON, 0.95]] : [[SLIP_OFF, 0.95], [38, 1.5], [42, 3.4], [46, 6.6], [51, 8.55], [55, 8.62]];
  return catmull(c.map(function (p) { return C.P(p[0], p[1]); }));
}
function offRamp(o, k, l, f) {
  var id = 'so' + o + k + ',' + l + ',' + f;
  return path(id, function () {
    var xy = slipXY(o, k, l, f, false), n = slipNode(o, k, l, f), d = carriage(o, k, l, f).d;
    return new Path(id, withZ(xy, function () { return 0; }), { v: 1.4, sig: sigOf(n[0], n[1], d), next: function () { return exits(n[0], n[1], d, 1, 2, [xy[xy.length - 1][0], xy[xy.length - 1][1], 0]); } });
  });
}
function onRamp(n, m, d) {                                     // the on-ramp leaving node (n,m) in direction d, if there is one
  var o = null, k, l, f;
  if (mod(m, 9) === 4 && d === 1 && mod(n, 7) === 6) { o = 'v'; k = Math.floor(n / 7) + 1; l = Math.floor(m / 9); f = 0; }
  else if (mod(m, 9) === 4 && d === 3 && mod(n, 7) === 0) { o = 'v'; k = n / 7; l = Math.floor(m / 9); f = 1; }
  else if (mod(n, 7) === 3 && d === 0 && mod(m, 9) === 0) { o = 'h'; k = Math.floor(n / 7); l = m / 9; f = 0; }
  else if (mod(n, 7) === 3 && d === 2 && mod(m, 9) === 8) { o = 'h'; k = Math.floor(n / 7); l = Math.floor(m / 9) + 1; f = 1; }
  if (!o || !hasSlip(o, k, l, f)) return null;
  var id = 'si' + o + k + ',' + l + ',' + f;
  return path(id, function () { return new Path(id, withZ(slipXY(o, k, l, f, true), function () { return 0; }), { v: 1.6, hw: true, next: function () { return [segPath(o, k, l, f, 1, 2)]; } }); });
}
function leaving(k, l, arm, lane) {                            // the segment that carries traffic away from junction (k,l) along this arm
  if (arm === 0) return segPath('h', k, l, 0, lane, 0);
  if (arm === 2) return segPath('h', k - 1, l, 1, lane, 0);
  if (arm === 1) return segPath('v', k, l, 0, lane, 0);
  return segPath('v', k, l - 1, 1, lane, 0);
}

/* ----- junctions. Each covers ZR cells along every arm. Four arms: a cloverleaf. Three: a trumpet. Two: straight through or a sweeping bend. ----- */
var juncCache = new Map();
function axisH(r) { return HWH * smooth(clamp((22 - Math.abs(r)) / 12, 0, 1)); }
function junction(k, l) {
  var key = k + ',' + l, J = juncCache.get(key);
  if (J && (!J.probe || NET.get(J.probe.id) === J.probe)) return J;
  var arms = hwArms(k, l), kind = hwKind(k, l), x = hx(k), y = hy(l), J2 = { kind: kind, entry: {}, ribs: [], paths: [], k: k, l: l, probe: null };
  function mk(name, xy, zfn, o) { var id = 'j' + key + name; o = o || {}; o.hw = true; var p = new Path(id, withZ(xy, overWater(zfn)), o); NET.set(id, p); J2.probe = J2.probe || p; J2.paths.push(p); return p; }
  function to() { var list = Array.prototype.slice.call(arguments); return function () { return list; }; }
  function away(arm, lane) { return function () { return [leaving(k, l, arm, lane)]; }; }
  function rib(xy, zfn, w, cls) { J2.ribs.push({ pts: withZ(xy, overWater(zfn)), w: w, cls: cls || 'hw' }); }
  if (kind === 'clover') {
    var st = [];                                               // per approach heading h = arm u inbound
    var frame = function (u) { var h = DIR[(u + 2) % 4], R = DIR[(u + 3) % 4]; return function (t, r) { return [x + h[0] * t + R[0] * r, y + h[1] * t + R[1] * r]; }; };
    var zAxis = function (u) { return function (F) { return function (f, p) { return u % 2 ? axisH(Math.hypot(p[0] - x, p[1] - y)) : 0; }; }; };
    [0, 1, 2, 3].forEach(function (u) {
      var F = frame(u), z = zAxis(u)(F), o = (u + 2) % 4, s = st[u] = {};
      var piece = function (a, b) { return line(F(a, 0.95), F(b, 0.95)); };
      s.p4 = mk('p4' + u, piece(21, 24), z, { next: away(o, 1) });
      s.p3 = mk('p3' + u, piece(1, 21), z, { next: to(s.p4) });
      s.p2 = mk('p2' + u, piece(-1, 1), z, {});
      s.p1 = mk('p1' + u, piece(-21, -1), z, { next: to(s.p2) });
      s.p0 = mk('p0' + u, piece(-24, -21), z, {});
      s.inner = mk('in' + u, line(F(-24, 0.45), F(24, 0.45)), z, { next: away(o, 0), v: 2.5 });
      J2.entry[u] = [s.inner, s.p0];
      rib(line(F(-24, 0.7), F(24, 0.7)), z, 1.12);
    });
    [0, 1, 2, 3].forEach(function (u) {
      var F = frame(u), s = st[u], h = (u + 2) % 4, leftH = (h + 3) % 4, rightH = (h + 1) % 4, uL = (leftH + 2) % 4, uR = (rightH + 2) % 4;
      var c = [F(1, 0.95), F(4, 1.45), F(6.45, 1.45)], q;
      for (q = 1; q <= 9; q++) { var th = q / 9 * 1.5 * Math.PI; c.push(F(6.45 + 5 * Math.sin(th), 6.45 - 5 * Math.cos(th))); }
      c.push(F(1.45, 4.2), F(0.95, 1));
      var z0 = u % 2 ? axisH(1) : 0, z1 = uL % 2 ? axisH(6.45) : 0;
      var loopXY = catmull(c), loop = mk('lp' + u, loopXY, rise(z0, z1, 0.08, 0.92), { v: 1.3, next: to(st[uL].p2) });
      var rc = [F(-21, 0.95), F(-18, 1.7), F(-14, 4.2), F(-12.2, 9), F(-9, 12.2), F(-4.2, 14), F(-1.7, 18), F(-0.95, 21)];
      var rXY = catmull(rc), rr = mk('rr' + u, rXY, function () { return 0; }, { v: 1.5, next: to(st[uR].p4) });
      s.p2.nextFn = to(loop, s.p3); s.p0.nextFn = to(rr, s.p1);
      rib(loopXY, rise(z0, z1, 0.08, 0.92), 0.62, 'ramp'); rib(rXY, function () { return 0; }, 0.62, 'ramp');
    });
    [0, 1, 2, 3].forEach(function (u) { var s = st[u]; [s.p0, s.p1, s.p2, s.p3].forEach(function (p) { p.next(); }); });
    [0, 1, 2, 3].forEach(function (u) { var h = (u + 2) % 4; NET.get('j' + key + 'lp' + u).next(); NET.get('j' + key + 'rr' + u).next(); void h; });
  } else if (kind === 'trumpet') {
    var stem = arms.indexOf(false); stem = (stem + 2) % 4;     // the arm with nothing opposite
    var dd = (stem + 2) % 4, D = DIR[dd], R = DIR[(dd + 1) % 4], rArm = (dd + 1) % 4, lArm = (dd + 3) % 4;
    var F = function (t, r) { return [x + D[0] * t + R[0] * r, y + D[1] * t + R[1] * r]; };
    var G = function (c) { return catmull(c.map(function (p) { return F(p[0], p[1]); })); };
    var zStem = function (f, p) { var t = (p[0] - x) * D[0] + (p[1] - y) * D[1]; return axisH(t); }, z0f = function () { return 0; };
    var ln = function (a, b) { return line(F(a[0], a[1]), F(b[0], b[1])); };
    /* main carriageway heading -R (coming from the right arm), on the far side */
    var w2 = mk('w2', ln([0.95, -21], [0.95, -24]), z0f, { next: away(lArm, 1) });
    var w1 = mk('w1', ln([0.95, -1], [0.95, -21]), z0f, { next: to(w2) });
    var w0 = mk('w0', ln([0.95, 24], [0.95, -1]), z0f, {});
    var wi = mk('wi', ln([0.45, 24], [0.45, -24]), z0f, { next: away(lArm, 0), v: 2.5 });
    /* main carriageway heading R (coming from the left arm), on the near side */
    var e2 = mk('e2', ln([-0.95, 18], [-0.95, 24]), z0f, { next: away(rArm, 1) });
    var e1 = mk('e1', ln([-0.95, -18], [-0.95, 18]), z0f, { next: to(e2) });
    var e0 = mk('e0', ln([-0.95, -24], [-0.95, -18]), z0f, {});
    var ei = mk('ei', ln([-0.45, -24], [-0.45, 24]), z0f, { next: away(rArm, 0), v: 2.5 });
    /* stem outbound */
    var o2 = mk('o2', ln([-20, -0.95], [-24, -0.95]), zStem, { next: away(stem, 1) });
    var lc = mk('lc', G([[-20, -0.95], [-21.5, -0.82], [-23, -0.55], [-24, -0.45]]), zStem, { next: away(stem, 0) });
    var o1 = mk('o1', ln([-6, -0.95], [-20, -0.95]), zStem, { next: to(o2, lc) });
    /* the loop: main (from the right) turns left onto the stem */
    var c = [[0.95, -1], [1.45, -4], [1.45, -6.45]], q;
    for (q = 1; q <= 9; q++) { var th = q / 9 * 1.5 * Math.PI; c.push([6.45 - 5 * Math.cos(th), -6.45 - 5 * Math.sin(th)]); }
    c.push([3, -1.4], [0, -1.2], [-6, -0.95]);
    var loopXY = G(c), loop = mk('lp', loopXY, rise(0, axisH(6), 0.08, 0.9), { v: 1.3, next: to(o1) });
    /* the flyover: stem turns left, over the main road and round the outside of the loop */
    var fXY = G([[-10, 0.7], [-4, 0.7], [2, 0.8], [7, 0.2], [11.5, -2.5], [13, -8], [10.5, -13], [5.5, -16.5], [1.8, -19], [0.95, -21]]);
    var fly = mk('fl', fXY, rise(axisH(10), 0, 0.42, 0.98), { v: 1.7, next: to(w2) });
    var r1 = G([[-21, 0.95], [-17, 1.6], [-10, 3.6], [-4.4, 8], [-1.9, 14], [-0.95, 18]]), m1 = mk('m1', r1, z0f, { v: 1.5, next: to(e2) });
    var r3 = G([[-0.95, -18], [-1.9, -14], [-4.4, -8], [-10, -3.6], [-17, -1.6], [-20, -0.95]]), m3 = mk('m3', r3, rise(0, axisH(20)), { v: 1.5, next: to(o2) });
    var s0 = mk('s0', G([[-24, 0.45], [-16, 0.45], [-12, 0.52], [-10, 0.7]]), zStem, { next: to(fly), v: 2.0 });
    var q1 = mk('q1', G([[-21, 0.95], [-14, 0.95], [-12, 0.88], [-10, 0.7]]), zStem, { next: to(fly), v: 1.8 });
    var q0 = mk('q0', ln([-24, 0.95], [-21, 0.95]), zStem, { next: to(m1, q1) });
    w0.nextFn = to(loop, w1); e0.nextFn = to(m3, e1);
    J2.entry[stem] = [s0, q0]; J2.entry[rArm] = [wi, w0]; J2.entry[lArm] = [ei, e0];
    [w0, w1, e0, e1, o1, loop, fly, m1, m3, s0, q0, q1].forEach(function (p) { p.next(); });
    rib(ln([0.7, -24], [0.7, 24]), z0f, 1.12); rib(ln([-0.7, -24], [-0.7, 24]), z0f, 1.12);
    rib(ln([-24, 0.7], [-10, 0.7]), zStem, 1.12); rib(ln([-24, -0.7], [-18, -0.7]), zStem, 1.12); rib(G([[-6, -0.95], [-12, -0.9], [-18, -0.75]]), zStem, 0.7, 'ramp');
    rib(loopXY, rise(0, axisH(6), 0.08, 0.9), 0.62, 'ramp'); rib(fXY, rise(axisH(10), 0, 0.42, 0.98), 0.7, 'ramp'); rib(r1, z0f, 0.62, 'ramp'); rib(r3, rise(0, axisH(20)), 0.62, 'ramp');
  } else {                                                     // two arms: straight on, or a wide bend
    var both = []; arms.forEach(function (a, n) { if (a) both.push(n); });
    var zero = function () { return 0; };
    var shape = function (u, v, off) {
      var Du = DIR[u], Dv = DIR[v], Ru = DIR[(u + 3) % 4], Rv = DIR[(v + 1) % 4];
      var pin = function (r) { return [x + Du[0] * r + Ru[0] * off, y + Du[1] * r + Ru[1] * off]; }, pout = function (r) { return [x + Dv[0] * r + Rv[0] * off, y + Dv[1] * r + Rv[1] * off]; };
      if ((u + 2) % 4 === v) return line(pin(24), pout(24), 0.6);
      var a = pin(18), b = pout(18);
      return line(pin(24), a).concat(bezier(a, [a[0] - Du[0] * 12, a[1] - Du[1] * 12], [b[0] - Dv[0] * 12, b[1] - Dv[1] * 12], b, 44).slice(1), line(b, pout(24)).slice(1));
    };
    both.forEach(function (u) {
      var v = both[0] === u ? both[1] : both[0];
      J2.entry[u] = [0, 1].map(function (lane) { return mk('t' + u + lane, shape(u, v, HWOFF[lane]), zero, { next: away(v, lane), v: lane ? 2.0 : 2.5 }); });
      rib(shape(u, v, 0.7), zero, 1.12);
    });
  }
  juncCache.set(key, J2);
  if (juncCache.size > 60) juncCache.clear();
  return J2;
}

/* ----- ribbons: the road surfaces, cut into short pieces and filed by cell. Flat ones are painted on the ground, raised ones stand on their own. ----- */
function ribSet(id, make) {
  var s = RIB.get(id); if (s) return s;
  s = { g: new Map(), e: new Map() };
  make().forEach(function (r, ri) {
    var P0 = r.pts;
    for (var k = 0; k < P0.length - 1; k++) {
      var a = P0[k], b = P0[k + 1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      var wet = isWater(Math.floor(mx), Math.floor(my)), high = a[2] > 1.2 || b[2] > 1.2 || wet;
      var pc = { a: a, b: b, w: r.w, cls: r.cls, wet: wet, n: k, id: id + ':' + ri, z: (a[2] + b[2]) / 2, over: r.over };
      if (high) add(s.e, ck(Math.floor(mx), Math.floor(my)), pc);
      else {
        var h = r.w / 2 + 0.2, x0 = Math.floor(Math.min(a[0], b[0]) - h), x1 = Math.floor(Math.max(a[0], b[0]) + h), y0 = Math.floor(Math.min(a[1], b[1]) - h), y1 = Math.floor(Math.max(a[1], b[1]) + h);
        for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) add(s.g, ck(x, y), pc);
      }
    }
  });
  function add(map, key, v) { var l = map.get(key); if (l) l.push(v); else map.set(key, [v]); }
  if (RIB.size > 1500) RIB.clear();
  RIB.set(id, s); return s;
}
function edgeRibs(axis, n, m) {
  return ribSet('e' + axis + n + ',' + m, function () {
    var d = axis === 'h' ? 0 : 1, e = axis === 'h' ? edgeH(n, m) : edgeV(n, m), A = nodeXY(n, m), t = nbr(n, m, d), B = nodeXY(t[0], t[1]), D = DIR[d];
    var span = Math.abs(B[0] - A[0]) + Math.abs(B[1] - A[1]);
    var wetA = e === 3 && riverAt(A[0], A[1]) ? 0 : 1, wetB = e === 3 && riverAt(B[0], B[1]) ? 0 : 1;   // the deck runs on over a junction in the water
    var xy = line([A[0] + D[0] * wetA, A[1] + D[1] * wetA], [B[0] - D[0] * wetB, B[1] - D[1] * wetB], 0.5);
    var pts = bendPoints(axis, n, m, xy).map(function (p) { var u = Math.abs(p[0] - A[0]) * Math.abs(D[0]) + Math.abs(p[1] - A[1]) * Math.abs(D[1]); return [p[0], p[1], e === 2 ? overZ(u, span) : e === 3 ? bridgeZ(p[0], p[1]) : 0]; });
    return [{ pts: pts, w: edgeArt(n, m, d) ? 1.86 : curveOf(axis, n, m) ? 0.92 : 1.3, cls: 'city', over: e }];
  });
}
function culRibs(n, m) {
  return ribSet('d' + n + ',' + m, function () {
    var r = [];
    culsOf(n, m).forEach(function (c) {
      r.push({ pts: c.stem.map(function (p) { return [p[0], p[1], 0]; }), w: 0.92, cls: 'city' });
      r.push({ pts: [[c.end[0], c.end[1], 0], [c.end[0], c.end[1], 0]], w: 2.2, cls: 'bulb' });
    });
    return r;
  });
}
function segRibs(o, k, l) {
  return ribSet('s' + o + k + ',' + l, function () {
    var r = [], zero = overWater(function () { return 0; });
    if (!(o === 'h' ? hwH(k, l) : hwV(k, l))) return r;
    [0, 1].forEach(function (f) {
      var C = carriage(o, k, l, f);
      r.push({ pts: withZ(line(C.P(ZR, 0.7), C.P(HS - ZR, 0.7), 0.5), zero), w: 1.12, cls: 'hw' });
      if (hasSlip(o, k, l, f)) r.push({ pts: withZ(slipXY(o, k, l, f, false), zero), w: 0.62, cls: 'ramp' }, { pts: withZ(slipXY(o, k, l, f, true), zero), w: 0.62, cls: 'ramp' });
    });
    return r;
  });
}
/* all road surface over cell (i,j): flat pieces in out.g, raised ones in out.e */
function ribbonsAt(i, j) {
  var key = ck(i, j), g = [], e = [];
  function take(s) { var a = s.g.get(key), b = s.e.get(key); if (a) g.push.apply(g, a); if (b) e.push.apply(e, b); }
  var x = i + 0.5, y = j + 0.5, k = Math.round((x - HOX) / HS), l = Math.round((y - HOY) / HS), kf = Math.floor((x - HOX) / HS), lf = Math.floor((y - HOY) / HS);
  if (Math.abs(x - hx(k)) < ZR + 1 && Math.abs(y - hy(l)) < ZR + 1) { var J = junction(k, l); take(ribSet('j' + k + ',' + l, function () { return J.ribs; })); }
  if (Math.abs(x - hx(k)) < 11) take(segRibs('v', k, lf));
  if (Math.abs(y - hy(l)) < 11) take(segRibs('h', kf, l));
  var rc = roadCell(i, j);
  if (rc.node && isWater(i, j)) { if (rc.node.arms[0] === 3) take(edgeRibs('h', rc.node.n, rc.node.m)); if (rc.node.arms[2] === 3) take(edgeRibs('h', rc.node.n - 1, rc.node.m)); }
  var bn = xIdx(i), bm = yIdx(j);
  [[bn, bm], [bn - 1, bm], [bn, bm - 1], [bn - 1, bm - 1]].forEach(function (b) { if (culsOf(b[0], b[1]).length) take(culRibs(b[0], b[1])); });
  curvesNear(i, j).forEach(function (q) { take(edgeRibs(q[0], q[1], q[2])); });
  if (rc.v > 1 || rc.v === 1 && isWater(i, j)) take(edgeRibs('v', rc.lineX, yIdx(j)));
  if (rc.h > 1 || rc.h === 1 && isWater(i, j)) take(edgeRibs('h', xIdx(i), rc.lineY));
  return { g: g, e: e };
}
