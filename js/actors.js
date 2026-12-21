'use strict';
/* Things that move. Vehicles, pedestrians, trains and ships are sprites emitted into the frame in painter order; birds fly on the overlay canvas. */
/* ----- traffic. Each lane is a stream of slots VG cells apart that all move at the lane's speed, so vehicles never overtake or overlap.
   A vehicle is emitted in the cell holding its front end, which keeps it from being painted over by the cell ahead. ----- */
var FLEET = [['#ece7dc', 0.22], ['#2a2a2e', 0.20], ['#aeb2b8', 0.17], ['#62666e', 0.14], ['#2f62b0', 0.09], ['#b53434', 0.08], ['#7b5a3c', 0.04], ['#2f7d58', 0.03], ['#d9ba48', 0.03]];   // white, black, silver, grey lead, as on real roads
var FLEETC = FLEET.map(function (f) { return colorSet(f[0]); }), TAXI = colorSet('#f2c230'), VGLASS = colorSet('#15131a'), VTYRE = colorSet('#1a1411');
var TRUCKC = ['#f0ece4', '#d0d2d6', '#c8492a', '#2f62b0', '#7b5a3c', '#2f7d58'].map(colorSet), BUSC = ['#3f86d0', '#e6a030', '#d8d0c0'].map(colorSet), CABC = ['#c8492a', '#2f62b0', '#e8e4dc', '#2a2a2e'].map(colorSet);
var VG = 2.5, VS = { nostroke: true }, LIGHT = { top: '#fff4d0', hi: '#fff4d0', left: '#fff4d0', right: '#fff4d0' }, TAIL = { top: '#ff5a3a', hi: '#ff5a3a', left: '#ff5a3a', right: '#ff5a3a' };
function fleetIdx(u) { for (var k = 0; k < FLEET.length; k++) { u -= FLEET[k][1]; if (u <= 0) return k; } return 1; }
function vehOf(lane, n, d) {
  var tx = 0.02 + 0.3 * d * d, u = hash(lane, n, 45), q = hash(lane, n, 46), c = hash(lane, n, 47), cb = Math.floor(hash(lane, n, 48) * CABC.length), ci;
  if (u < tx) return { t: 'taxi', len: 0.31, col: TAXI, k: 'taxi' };
  if (q < 0.56) { ci = fleetIdx(c); return { t: 'car', len: 0.31, col: FLEETC[ci], k: 'car' + ci }; }
  if (q < 0.78) { ci = fleetIdx(c); return { t: 'suv', len: 0.34, col: FLEETC[ci], k: 'suv' + ci }; }
  if (q < 0.90) { ci = Math.floor(c * TRUCKC.length); return { t: 'truck', len: 0.5, col: TRUCKC[ci], cab: CABC[cb], k: 'tr' + ci + '_' + cb }; }
  if (q < 0.95) { ci = Math.floor(c * BUSC.length); return { t: 'bus', len: 0.8, col: BUSC[ci], k: 'bus' + ci }; }
  ci = Math.floor(c * 3); return { t: 'semi', len: 1.05, col: TRUCKC[ci], cab: CABC[cb], k: 'semi' + ci + '_' + cb };
}
function emitCars(i, j, info, px, py, t) {
  if (info.cul) { emitCulCars(i, j, info, px, py, t); return; }
  if (reduce || !CFG.traffic || info.ramp || info.cds || !(info.major || (info.minor && !info.alley))) return;
  var kinds = info.road === 'x' ? ['j', 'i'] : [info.road], occ = info.major ? 0.62 : 0.2;
  for (var kk = 0; kk < kinds.length; kk++) {
    var kind = kinds[kk], lf = info.bridge ? function (pos) { return bridgeLift(info, kind, pos); } : null;
    if (info.major) streamAve(i, j, kind, px, py, t, occ, lf); else streamCars(i, j, kind, px, py, t, occ, 1, 0, 1, lf);
  }
}
/* Avenue traffic. Every car drives on its own: it rolls at the lane speed, brakes to the stop line of a signalled crossing if the light is not green when it
   gets there, waits, and moves off again. Nothing is simulated. A car's position is a pure function of time: walk the last few stop lines it passed, delay it
   by each red it met (a car that has waited leaves exactly when the light turns green, so its past is forgotten after a stop), then let it queue behind the car
   ahead. Every crossing has its own phase, so the lights are not all alike. */
var CYC = 24, SL = 2.5, VEL = 1.1, KB = 8, MARG = 70, CHAIN = 14, laneCache = new Map(), laneT = -1, lineCache = new Map();
function sigState(axis, t, th) { var u = (((t + th + (axis ? 12 : 0)) % CYC) + CYC) % CYC; return (u >= 0.3 && u < 10.8) ? 0 : (u >= 10.8 && u < 12) ? 1 : 2; }
function nextGo(a, axis, th) { var u = (((a + th + (axis ? 12 : 0)) % CYC) + CYC) % CYC; return (u >= 0.3 && u < 10.8) ? a : a + (u < 0.3 ? 0.3 - u : CYC - u + 0.3); }
function sigPhase(bi, bj) { return hash(bi, bj, 43) * CYC; }
function lineOf(kind, bl, k) {
  var key = kind + bl + '|' + k, r = lineCache.get(key);
  if (r) return r;
  var bi = kind === 'j' ? bl : k, bj = kind === 'j' ? k : bl, inf = cellInfo(bi * P, bj * P);
  r = { sig: !!inf.sig, th: sigPhase(bi, bj) };
  if (lineCache.size > 6000) lineCache.clear();
  lineCache.set(key, r);
  return r;
}
function carAlone(kind, lane, dir, u0, t, vel, cL) {
  vel = vel || VEL; cL = cL === undefined ? (dir > 0 ? -0.45 : -2.45) : cL;
  var bl = Math.floor(lane / P), ax = kind === 'j' ? 0 : 1, nat = u0 + vel * t, m0 = Math.floor((nat - cL) / P) - KB, D = 0;
  for (var m = m0; ; m++) {
    var uL = m * P + cL, ta = (uL - u0) / vel + D;
    if (ta > t) break;
    var ln = lineOf(kind, bl, dir > 0 ? m : -m);
    if (!ln.sig) continue;
    var dep = nextGo(ta, ax, ln.th);
    if (t < dep) return uL;
    D += dep - ta;
  }
  return u0 + vel * (t - D);
}
var TAU = [-0.7, 0, 0.7];
function laneCars(kind, lane, dir, cidx, t, occ) {
  if (t !== laneT) { laneCache.clear(); laneT = t; }
  var key = kind + lane + '|' + cidx + '|' + occ, e = laneCache.get(key);
  if (e) return e;
  var lo = cidx * 24 - 2, hi = cidx * 24 + 26, nLo = Math.floor((lo - VEL * t - 2) / SL), nHi = Math.ceil((hi + MARG + CHAIN - VEL * t) / SL), out = [], lead = null;
  for (var n = nHi; n >= nLo; n--) {
    if (hash(lane, n, 42) > occ) continue;
    var u0 = n * SL + (hash(lane, n, 41) - 0.5) * 0.4, d = kind === 'j' ? district(lane, n * SL) : district(n * SL, lane), v = vehOf(lane, n, d), xs = [], sum = 0;
    for (var q = 0; q < 3; q++) {
      var x = carAlone(kind, lane, dir, u0, t + TAU[q]);
      if (lead) x = Math.min(x, lead.xs[q] - ((lead.v.len + v.len) / 2 + 0.3));
      xs.push(x); sum += x;
    }
    var car = { n: n, u: sum / 3, v: v, xs: xs }; out.push(car); lead = car;
  }
  laneCache.set(key, out);
  return out;
}
function streamAve(i, j, kind, px, py, t, occ, liftFn) {
  var along = kind === 'j' ? j : i, lane = kind === 'j' ? i : j, li = mod(lane, P), dir = li ? -1 : 1, lc = li === 0 ? 0.6 : 0.4;
  var uc = dir > 0 ? along : -along - 1, cars = laneCars(kind, lane, dir, Math.floor(uc / 24), t, occ);
  for (var q = 0; q < cars.length; q++) {
    var car = cars[q], pos = dir * car.u, v = car.v;
    if (pos < along - 1.2 || pos > along + 1.6 || Math.floor(pos + v.len / 2) !== along) continue;
    var c = pos - along, lift = liftFn ? liftFn(pos) : 0, ca = kind === 'j' ? lc : c, cb2 = kind === 'j' ? c : lc;
    var A = actorSprite('v|' + v.k + kind + dir, 64, 80, 32, 68, function (g) { drawVehicle(g, v, kind, 32, 52, dir); });
    emitActor(A, px + (ca - cb2) * TW / 2, py + (ca + cb2) * TH / 2 - lift, 1);
  }
}
function emitParked(i, j, info, px, py) {
  if (reduce || !CFG.traffic || S < 0.7 || info.road === 'x' || info.bridge || info.alley || info.cds || info.svc || info.lane === 'bus') return;
  var sides;
  if (info.minor) sides = [[0.3, 1], [0.7, -1]];
  else if (info.major && info.walk) { var s = info.side; sides = [[s ? 0.72 : 0.28, s ? -1 : 1]]; }
  else return;
  var kind = info.road, along = kind === 'j' ? j : i;
  for (var si = 0; si < sides.length; si++) for (var sl = 0; sl < 2; sl++) {
    if (hash(i * 3 + si, j * 5 + sl, 300) > 0.34) continue;
    var v = vehOf(i * 11 + si, j * 7 + sl, 0.4), tries = 0; while (v.len > 0.35 && tries++ < 4) v = vehOf(i * 11 + si + tries * 97, j * 7 + sl, 0.4);
    var dir = sides[si][1], u = 0.27 + sl * 0.46 + (hash(i, j + sl, 301) - 0.5) * 0.1, ca = kind === 'j' ? sides[si][0] : u, cb2 = kind === 'j' ? u : sides[si][0];
    var A = actorSprite('v|' + v.k + kind + dir, 64, 80, 32, 68, function (g) { drawVehicle(g, v, kind, 32, 52, dir); });
    emitActor(A, px + (ca - cb2) * TW / 2, py + (ca + cb2) * TH / 2, 1);
  }
}
/* cars on the interchange ramps: a slow file along each path */
function rampPos(path, s) {
  var p = path.pts, cum = path.cum; if (!cum) { cum = path.cum = [0]; for (var k = 1; k < p.length; k++) cum.push(cum[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])); }
  var lo = 0, hi = p.length - 1; while (hi - lo > 1) { var m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  var f = (s - cum[lo]) / ((cum[hi] - cum[lo]) || 1), a = p[lo], b = p[hi];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, b[0] - a[0], b[1] - a[1]];
}
function emitRampCars(i, j, info, px, py, t) {
  if (reduce || !CFG.traffic || !info.rp) return;
  var seen = [];
  for (var q = 0; q < info.rp.length; q++) {
    var path = info.rp[q].path; if (seen.indexOf(path) >= 0) continue; seen.push(path);
    var gap = 3.0, nc = Math.floor(path.len / gap), pid = Math.floor(path.pts[0][0] * 7 + path.pts[0][1] * 13);
    for (var c = 0; c < nc; c++) {
      if (hash(pid, c, 302) > 0.7) continue;
      var s = (c * gap + t * 0.9) % path.len; if (path.fwd < 0) s = path.len - s;
      var r = rampPos(path, s); if (Math.floor(r[0]) !== i || Math.floor(r[1]) !== j) continue;
      var v = vehOf(pid, c, 0.4), kind = Math.abs(r[3]) > Math.abs(r[4]) ? 'i' : 'j', dir = (kind === 'i' ? r[3] : r[4]) * path.fwd >= 0 ? 1 : -1;     // the tangent points along the path; the car faces the way it travels
      var A = actorSprite('v|' + v.k + kind + dir, 64, 80, 32, 68, function (g) { drawVehicle(g, v, kind, 32, 52, dir); }), lx = r[0] - i, ly = r[1] - j;
      emitActor(A, px + (lx - ly) * TW / 2, py + (lx + ly) * TH / 2 - r[2], 1);
    }
  }
}
/* A dead-end street: cars drive in along one lane, round the turning circle and back out along the other, so none vanishes at the end.
   The path is drawn from the street's own numbers (side, length, column), and a car's place on it is a pure function of time like every other car. */
var culCache = new Map();
function culPath(cu) {
  var key = cu.bi + ',' + cu.bj, pa = culCache.get(key); if (pa) return pa;
  var Tc = function (x, y) { return cu.side === 0 ? [x, y] : cu.side === 1 ? [x, 8 - y] : cu.side === 2 ? [y, x] : [8 - y, x]; };
  var U = cu.kc + 0.5, vc = cu.len + 1.5, o = 0.2, Rm = 0.9, v1 = vc - Math.sqrt(Rm * Rm - o * o), pts = [], k;
  for (k = 0; k <= 8; k++) pts.push([U + o, v1 * k / 8]);
  var a0 = Math.atan2(v1 - vc, o), a1 = Math.atan2(v1 - vc, -o) + 2 * Math.PI;
  for (k = 1; k < 30; k++) { var an = a0 + (a1 - a0) * k / 30; pts.push([U + Math.cos(an) * Rm, vc + Math.sin(an) * Rm]); }
  for (k = 0; k <= 8; k++) pts.push([U - o, v1 * (1 - k / 8)]);
  for (var it = 0; it < 2; it++) {                                   // round off the corners where the lane meets the circle
    var q = [pts[0]]; for (k = 0; k < pts.length - 1; k++) { var A = pts[k], B = pts[k + 1]; q.push([A[0] * 0.75 + B[0] * 0.25, A[1] * 0.75 + B[1] * 0.25], [A[0] * 0.25 + B[0] * 0.75, A[1] * 0.25 + B[1] * 0.75]); }
    q.push(pts[pts.length - 1]); pts = q;
  }
  var g = pts.map(function (p) { var w = Tc(p[0], p[1]); return [cu.bi * P + 2 + w[0], cu.bj * P + 2 + w[1], 0]; }), L = 0;
  for (k = 1; k < g.length; k++) L += Math.hypot(g[k][0] - g[k - 1][0], g[k][1] - g[k - 1][1]);
  pa = { pts: g, len: L, fwd: 1 }; if (culCache.size > 500) culCache.clear(); culCache.set(key, pa); return pa;
}
function emitCulCars(i, j, info, px, py, t) {
  if (reduce || !CFG.traffic) return;
  var path = culPath(info.cul), gap = 3.2, nc = Math.floor(path.len / gap), pid = info.cul.bi * 131 + info.cul.bj * 17;
  for (var c = 0; c < nc; c++) {
    if (hash(pid, c, 303) > 0.5) continue;
    var s = (c * gap + t * 0.8) % path.len, r = rampPos(path, s);
    if (Math.floor(r[0]) !== i || Math.floor(r[1]) !== j) continue;
    var v = vehOf(pid, c, 0.3); if (v.len > 0.4) v = vehOf(pid + 7, c, 0.3);
    var kind = Math.abs(r[3]) > Math.abs(r[4]) ? 'i' : 'j', dir = (kind === 'i' ? r[3] : r[4]) >= 0 ? 1 : -1;
    var A = actorSprite('v|' + v.k + kind + dir, 64, 80, 32, 68, function (g) { drawVehicle(g, v, kind, 32, 52, dir); }), lx = r[0] - i, ly = r[1] - j;
    emitActor(A, px + (lx - ly) * TW / 2, py + (lx + ly) * TH / 2, 1);
  }
}
function emitHwCars(i, j, info, px, py, t) {                       // traffic on the expressway: on a viaduct, or down in a trench
  if (reduce || !CFG.traffic || !info.hw) return;
  ['J', 'I'].forEach(function (ax) {
    var H = info.hw[ax]; if (!H) return;
    if (H.run.mode === 'sunk' && info.road === 'x') return;                // it runs under the cross street here
    streamCars(i, j, ax === 'J' ? 'j' : 'i', px, py, t, 0.7, 0, 50000 + (ax === 'J' ? 0 : 25000), 1.8, function (pos) { return hwHeight(H.run, pos - H.run.s0 * P); });
  });
}
function streamCars(i, j, kind, px, py, t, occ, dirMode, seedOff, spd, liftFn) {
  var along = kind === 'j' ? j : i, lane = kind === 'j' ? i : j, id = lane + seedOff, dir = dirMode ? (mod(lane, 2) ? -1 : 1) : (mod(lane, P) ? -1 : 1);
  var base = dir * t * (0.3 + 0.45 * hash(id, 0, 43)) * spd, n0 = Math.ceil((along - base - 0.95) / VG), n1 = Math.floor((along + 1 - base + 0.4) / VG);
  for (var n = n0; n <= n1; n++) {
    if (hash(id, n, 42) > occ) continue;
    var pos = n * VG + (hash(id, n, 41) - 0.5) * 0.8 + base;
    if (Math.floor(pos + 0.55) < along || Math.floor(pos - 0.2) > along) continue;      // cheap reject before the type is known
    var d = kind === 'j' ? district(lane, n * VG) : district(n * VG, lane), v = vehOf(id, n, d);
    if (Math.floor(pos + v.len / 2) !== along) continue;
    var c = pos - along, lift = liftFn ? liftFn(pos) : 0, ca = kind === 'j' ? 0.5 : c, cb2 = kind === 'j' ? c : 0.5;
    var A = actorSprite('v|' + v.k + kind + dir, 64, 80, 32, 68, function (g) { drawVehicle(g, v, kind, 32, 52, dir); });
    emitActor(A, px + (ca - cb2) * TW / 2, py + (ca + cb2) * TH / 2 - lift, 1);
  }
}
function drawVehicle(g, v, kind, px, py, dir) {                  // the vehicle's middle sits at (0.5, 0.5) of the cell whose top corner is (px, py)
  var c = 0.5, h = v.len / 2;
  function V(s0, s1, w0, w1, y0, y1, col) { if (kind === 'j') box(g, px, py, 0.5 + w0, 0.5 + w1, s0, s1, y0, y1, col, VS); else box(g, px, py, s0, s1, 0.5 + w0, 0.5 + w1, y0, y1, col, VS); }
  function rng2(a, b) { return dir > 0 ? [c + a, c + b] : [c - b, c - a]; }            // the range from a to b toward the nose, as ascending coordinates
  var r;
  if (v.t === 'car' || v.t === 'taxi' || v.t === 'suv') {
    var suv = v.t === 'suv', hw = suv ? 0.075 : 0.068, bh = suv ? 3.6 : 3.1, ch = suv ? 6.2 : 5.5;
    V(c - h, c + h, -hw, hw, 0.7, bh, v.col);
    r = rng2(-h * 0.55, h * (suv ? 0.5 : 0.28)); V(r[0], r[1], -hw * 0.78, hw * 0.78, bh, ch, v.col);
    V(r[0] + 0.012, r[1] - 0.012, -hw * 0.8, hw * 0.8, bh + 0.5, ch - 0.7, VGLASS);
    if (v.t === 'taxi') V(c - 0.025, c + 0.025, -0.03, 0.03, ch, ch + 1.2, { top: '#fff0c8', hi: '#fff8e0', left: '#ffd890', right: '#c89a50' });
    r = rng2(h * 0.96, h); [-1, 1].forEach(function (sg) { V(r[0], r[1], sg * hw * 0.62 - 0.012, sg * hw * 0.62 + 0.012, 1.4, 2.4, LIGHT); });
    r = rng2(-h, -h * 0.96); [-1, 1].forEach(function (sg) { V(r[0], r[1], sg * hw * 0.62 - 0.012, sg * hw * 0.62 + 0.012, 1.4, 2.2, TAIL); });
  } else if (v.t === 'truck') {                                                             // box truck: cab at the nose, box behind
    r = rng2(h * 0.58, h); V(r[0], r[1], -0.08, 0.08, 0.8, 6, v.cab); V(r[0] + (dir > 0 ? 0.03 : 0), r[1] - (dir > 0 ? 0 : 0.03), -0.082, 0.082, 3.8, 5.6, VGLASS);
    r = rng2(-h, h * 0.52); V(r[0], r[1], -0.088, 0.088, 1.2, 9.2, v.col);
    V(c - h, c + h, -0.06, 0.06, 0.5, 1.2, VTYRE);
  } else if (v.t === 'bus') {
    V(c - h, c + h, -0.088, 0.088, 0.7, 8.2, v.col); V(c - h + 0.04, c + h - 0.04, -0.09, 0.09, 4, 6.6, VGLASS);
    r = rng2(h * 0.9, h); V(r[0], r[1], -0.06, 0.06, 4.4, 6.2, { top: '#ffe2b0', hi: '#ffe2b0', left: '#ffe2b0', right: '#ffe2b0' });
  } else {                                                                                  // semi: cab, gap, long trailer
    r = rng2(h - 0.18, h); V(r[0], r[1], -0.08, 0.08, 0.8, 6.6, v.cab); V(r[0] + (dir > 0 ? 0.04 : 0), r[1] - (dir > 0 ? 0 : 0.04), -0.082, 0.082, 4, 6, VGLASS);
    r = rng2(-h, h - 0.22); V(r[0], r[1], -0.09, 0.09, 1.3, 9.6, v.col);
    r = rng2(-h, h - 0.2); V(r[0], r[1], -0.06, 0.06, 0.5, 1.3, VTYRE);
  }
}

/* ----- pedestrians: a stream along each avenue's pavement, plus strollers on plazas, paths and beaches ----- */
var PEDC = ['#3a3f4a', '#6a3a2a', '#2a4a6a', '#a03a3a', '#d8d0c0', '#c89040', '#4a6a3a'].map(colorSet), SKIN = ['#e8b890', '#c88a5c', '#8a5a3a', '#5a3a28'].map(colorSet), PG = 1.5;
function emitPed(px, py, a, b, ci, si, lift) {                    // a, b in cell units, ci body colour, si skin
  var A = actorSprite('p|' + ci + '|' + si, 24, 40, 12, 28, function (g) {
    box(g, 12, 12, 0.5 - 0.03, 0.5 + 0.03, 0.5 - 0.03, 0.5 + 0.03, 0, FH * 0.62, PEDC[ci], VS);
    box(g, 12, 12, 0.5 - 0.022, 0.5 + 0.022, 0.5 - 0.022, 0.5 + 0.022, FH * 0.62, FH * 0.86, SKIN[si], VS);
  });
  emitActor(A, px + (a - b) * TW / 2, py + (a + b) * TH / 2 - (lift || 0), 1);
}
var PV = 0.4, pedCache = new Map(), pedT = -1;
function pedChunk(kind, lane, side, dir, cidx, t, dens, sig) {
  if (t !== pedT) { pedCache.clear(); pedT = t; }
  var key = kind + lane + '|' + side + '|' + cidx + '|' + (sig ? 1 : 0), e = pedCache.get(key);
  if (e) return e;
  var lo = cidx * 24 - 2, hi = cidx * 24 + 26, lid = lane * 4 + side, nLo = Math.floor((lo - PV * t - 2) / PG), nHi = Math.ceil((hi + 40 - PV * t) / PG), out = [];
  for (var n = nLo; n <= nHi; n++) {
    if (hash(lid, n, 50) > dens) continue;
    var u0 = n * PG + (hash(lid, n, 51) - 0.5) * 0.9;
    out.push({ n: n, u: sig ? carAlone(kind, lane, dir, u0, t, PV, dir > 0 ? -0.35 : -2.35) : u0 + PV * t });
  }
  pedCache.set(key, out);
  return out;
}
function emitPeds(i, j, info, px, py, t) {
  if (reduce || !CFG.peds || S < 0.8) return;
  var n;
  var walks = info.walks || (info.walk ? [info.walk] : null);
  if (walks) {                                                      // pavement streams along the avenue or street; on an avenue they wait at the kerb for their light and cross with it
    for (var wi = 0; wi < walks.length; wi++) {
      var wk = walks[wi], kind = wk.kind, side = wk.side, along = kind === 'j' ? j : i, lane = kind === 'j' ? i : j, dir = side ? 1 : -1, cc = wk.c;
      var uc = dir > 0 ? along : -along - 1, list = pedChunk(kind, lane, side, dir, Math.floor(uc / 24), t, wk.dens, !!wk.sig);
      for (var q = 0; q < list.length; q++) {
        var pos = dir * list[q].u; if (Math.floor(pos) !== along) continue;
        var nn = list[q].n, lid = lane * 4 + side, cross = cc + (hash(lid, nn, 52) - 0.5) * 0.06, u = pos - along;
        emitPed(px, py, kind === 'j' ? cross : u, kind === 'j' ? u : cross, Math.floor(hash(lid, nn, 53) * PEDC.length), Math.floor(hash(lid, nn, 54) * SKIN.length), 0);
      }
    }
  } else if (info.deco === 'net') {                                                              // a volleyball game: four players jumping at the net
    for (var pq = 0; pq < 4; pq++) {
      var side = pq < 2 ? 0.25 : 0.75, al = pq % 2 ? 0.32 : 0.68, jmp = Math.abs(Math.sin(t * 2.6 + pq * 1.7 + hash(i, j, 66) * 6)) * 5;
      emitPed(px, py, info.rot ? al : side, info.rot ? side : al, (pq * 2 + i) & 7 ? (pq + 3) % PEDC.length : 0, (pq + j) & 3, jmp);
    }
  } else if ((info.g === 'plaza' || info.g === 'sand' || info.park || info.promen) && info.deco !== 'tree' && info.deco !== 'tower' && info.deco !== 'bench' && info.deco !== 'planter' && !info.h && !info.court && hash(i, j, 60) < (info.g === 'sand' ? 0.55 : 0.22)) {
    var ph = hash(i, j, 61) * 6.28, sp = 0.6 + hash(i, j, 62);
    emitPed(px, py, 0.5 + 0.34 * Math.sin(t * 0.11 * sp + ph), 0.5 + 0.3 * Math.sin(t * 0.07 * sp + ph * 2), Math.floor(hash(i, j, 63) * PEDC.length), Math.floor(hash(i, j, 64) * SKIN.length), 0);
  }
}

/* trains: two tracks per deck, one train per track, eased between the ends of the run so they slow in and out like stops.
   A car is one sprite emitted in the cell that holds its front end, on the cell column that carries the seam between the two lanes. */
var TRAIN = { top: '#ece4d4', hi: '#fffaf0', left: '#d4c8b0', right: '#8a7e68' }, TCAR = 0.86, TLEN = 3 * TCAR + 0.1;
function emitTrains(i, j, info, px, py, t) {
  if (reduce || !CFG.trains || !info.metro) return;
  var m = info.metro, ax;
  for (ax = 0; ax < 2; ax++) {
    var L = ax === 0 ? m.J : m.I; if (!L) continue;
    var run = runOf(ax === 0 ? 'J' : 'I', L.street, L.seg), along = ax === 0 ? j : i;
    for (var k = 0; k < 2; k++) {
      var off = k === 0 ? -0.16 : 0.16, across = (L.c === 1 ? 1 : 0) + off;       // each train is emitted from the cell whose ground it stands on, so station walls and pillars paint over it correctly
      if (across < 0 || across >= 1) continue;
      var u = t / run.per + run.ph + k * 0.5, fr = u - Math.floor(u), pp = 1 - Math.abs(2 * fr - 1), e = smooth(clamp((pp - 0.08) / 0.84, 0, 1));
      var x = run.lo + (run.hi - run.lo) * e;                                      // platform centre to platform centre
      for (var c = 0; c < 3; c++) {
        var cx = x + (c - 1) * (TCAR + 0.05);
        if (Math.floor(cx + TCAR / 2) !== along) continue;
        var rel = cx - along, A = actorSprite('tr' + ax, 64, 70, 32, 56, function (g) {
          var WO = { nostroke: true, win: 'win', cols: 5, litp: 1, rng: mulberry(11 + ax) }; if (ax === 0) box(g, 32, 40, 0.4, 0.6, 0.5 - TCAR / 2, 0.5 + TCAR / 2, 0, FH * 1.5, TRAIN, WO); else box(g, 32, 40, 0.5 - TCAR / 2, 0.5 + TCAR / 2, 0.4, 0.6, 0, FH * 1.5, TRAIN, WO); });
        var a = ax === 0 ? across : rel, b = ax === 0 ? rel : across;
        emitActor(A, px + (a - b) * TW / 2, py + (a + b) * TH / 2 - HT * FH - 1, 1);
      }
    }
  }
}

/* ships sail along lanes of open water, easing between the two ends of a clear stretch. Bridges stand high enough for them to pass under. */
var shipCache = new Map(), LANE = 6, CH = 22;
var SHIPCOL = ['#c8432a', '#2e8fb0', '#e0a030', '#3a8a5a', '#a04a8a'];
function laneClear(ax, l, k) {
  var key = ax + l + ',' + k, v = shipCache.get(key);
  if (v !== undefined) return v;
  v = true;
  for (var n = 0; n < CH && v; n += 3) for (var w = -6; w <= 6 && v; w += 3) {   // open water 13 cells wide along the whole stretch: a large lake or sea only
    var inf = ax === 0 ? cellInfo(k * CH + n, l + w) : cellInfo(l + w, k * CH + n); if (inf.g !== 'water') v = false;
  }
  for (n = 0; n < CH && v; n++) { inf = ax === 0 ? cellInfo(k * CH + n, l) : cellInfo(l, k * CH + n); if (inf.g !== 'water') v = false; }
  if (v && ((ax === 0 ? hash(l, k, 81) : hash(l, k, 82)) > 0.5)) v = false;
  shipCache.set(key, v); return v;
}
function shipOf(ax, l, k, t) {
  var h = hash(l, k, 83 + ax), type = h < 0.55 ? 0 : h < 0.8 ? 1 : 2, len = type === 2 ? 2.6 : 4.8, per = 90 + hash(l, k, 85 + ax) * 90;
  var u = t / per + hash(l, k, 87 + ax), fr = u - Math.floor(u), pp = 1 - Math.abs(2 * fr - 1), e = smooth(clamp((pp - 0.1) / 0.8, 0, 1));
  var lo = k * CH + len / 2 + 0.6, hi = (k + 1) * CH - len / 2 - 0.6;
  return { x: lo + (hi - lo) * e, dir: fr < 0.5 ? 1 : -1, type: type, len: len, col: Math.floor(hash(l, k, 89 + ax) * SHIPCOL.length), seed: h, lane: l, ax: ax };
}
function emitShips(i, j, px, py, t) {
  if (reduce || !CFG.ships) return;
  for (var ax = 0; ax < 2; ax++) {
    var lane = ax === 0 ? j : i, along = ax === 0 ? i : j;
    if (mod(lane, LANE) !== 3) continue;
    var k = Math.floor(along / CH);
    if (!laneClear(ax, lane, k)) continue;
    var sh = shipOf(ax, lane, k, t);
    if (along < Math.floor(sh.x - sh.len / 2) || along > Math.floor(sh.x + sh.len / 2)) continue;
    var q = Math.floor(sh.seed * 8), key = 'sh' + sh.type + '|' + sh.col + '|' + ax + '|' + sh.dir + '|' + q;
    var A = actorSprite(key, 200, 156, 100, 100, function (g) { drawShip({ x: 0.5, dir: sh.dir, type: sh.type, len: sh.len, col: sh.col, seed: (q + 0.5) / 8 }, ax, g, 100, 84); });
    var a = ax === 0 ? sh.x : lane + 0.5, b = ax === 0 ? lane + 0.5 : sh.x, bob = Math.sin(t * 1.6 + sh.seed * 20) * 0.7;
    var cx = (a - b) * TW / 2, cy = (a + b) * TH / 2 + bob, sl = cx - A.ax;
    /* the ship is cut into one slice per cell it covers and each slice is painted in that cell's turn, so a bridge deck hides exactly the part of the hull beneath it */
    var lo = ax === 0 ? (along - (lane + 0.5)) * TW / 2 : ((lane + 0.5) - (along + 1)) * TW / 2, hi = lo + TW / 2, c0 = Math.floor(sh.x - sh.len / 2), c1 = Math.floor(sh.x + sh.len / 2);
    if (along === c0) { if (ax === 0) lo = -1e9; else hi = 1e9; }                        // the end slices also take the hull's sideways overhang
    if (along === c1) { if (ax === 0) hi = 1e9; else lo = -1e9; }
    var xl = Math.max(sl, lo), xr = Math.min(sl + A.w, hi); if (xr <= xl) continue;
    var e = A.e, du = (e.u1 - e.u0) / A.w, pe = { L: e.L, u0: e.u0 + (xl - sl) * du, u1: e.u0 + (xr - sl) * du, v0: e.v0, v1: e.v1 };
    emit(pe, xl, cy - A.ay, xr - xl, A.h, 1);
  }
}
function drawShip(sh, ax, g, ox, oy) {                          // the ship's middle sits at (0.5, 0.5) of the cell whose top corner is (ox, oy)
  var hullC = colorSet(SHIPCOL[sh.col]), white = colorSet('#f4e6cc'), dark = colorSet('#3a2a22');
  function B(s0, s1, w0, w1, y0, y1, col) {                      // s along the ship in cells from its centre, w across from the lane centre
    var d = sh.dir, c = sh.x, a0 = c + (d > 0 ? s0 : -s1), a1 = c + (d > 0 ? s1 : -s0);
    if (ax === 0) box(g, ox, oy, a0, a1, 0.5 + w0, 0.5 + w1, y0, y1, col, { nostroke: true });
    else box(g, ox, oy, 0.5 + w0, 0.5 + w1, a0, a1, y0, y1, col, { nostroke: true });
  }
  var h = sh.len / 2;
  g.globalAlpha = 0.5;                                          // wake
  B(-h - 0.9, -h + 0.2, -0.04, 0.04, 0, 0.4, { top: '#bff0f0', hi: '#bff0f0', left: '#bff0f0', right: '#bff0f0' });
  g.globalAlpha = 1;
  if (sh.type === 0) {                                            // container ship
    B(-h, h - 0.7, -0.3, 0.3, 0, FH * 1.1, hullC); B(h - 0.7, h, -0.18, 0.18, 0, FH * 1.1, hullC);
    B(-h + 0.1, -h + 0.9, -0.24, 0.24, FH * 1.1, FH * 3.1, white);
    B(-h + 0.97, -h + 1.05, -0.04, 0.04, FH * 3.1, FH * 3.9, dark);
    for (var n = 0; n < 5; n++) for (var s = 0; s < 2; s++) { var lv = 1 + ((n * 3 + s * 5 + Math.floor(sh.seed * 9)) % 3); for (var q = 0; q < lv; q++) B(-h + 1.2 + n * 0.62, -h + 1.75 + n * 0.62, -0.26 + s * 0.27, -0.02 + s * 0.27, FH * 1.1 + q * FH * 0.7, FH * 1.1 + (q + 1) * FH * 0.7 - 0.5, CONT[(n + s * 2 + q + Math.floor(sh.seed * 7)) % CONT.length]); }
  } else if (sh.type === 1) {                                     // tanker
    B(-h, h - 0.7, -0.3, 0.3, 0, FH * 0.9, colorSet('#4a3a30')); B(h - 0.7, h, -0.18, 0.18, 0, FH * 0.9, colorSet('#4a3a30'));
    B(-h + 0.1, -h + 0.9, -0.24, 0.24, FH * 0.9, FH * 3, white);
    B(-h + 1.2, h - 0.9, -0.2, 0.2, FH * 0.9, FH * 1.5, hullC);
  } else {                                                        // ferry
    B(-h, h, -0.26, 0.26, 0, FH * 0.8, white); B(-h + 0.3, h - 0.5, -0.22, 0.22, FH * 0.8, FH * 1.9, { top: '#ffd9a0', hi: '#fff0c8', left: '#ffc070', right: '#a86a2a' });
    B(-h + 0.6, h - 0.9, -0.2, 0.2, FH * 1.9, FH * 2.5, hullC);
  }
}

/* birds: flocks drifting over the city, wrapped around the view */
var flocks = [];
function initBirds(x0, y0, x1, y1) {
  flocks = [];
  for (var n = 0; n < 10; n++) {
    var ang = Math.random() * 6.283, sp = 22 + Math.random() * 30;
    flocks.push({ x: x0 + Math.random() * (x1 - x0), y: y0 + Math.random() * (y1 - y0), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.5, n: 2 + Math.floor(Math.random() * 6), ph: Math.random() * 9, gull: Math.random() < 0.5 });
  }
}
function drawBirds(t, dt, x0, y0, x1, y1) {
  if (reduce) return;
  var mx = 260, mxw = x1 - x0 + mx * 2, myh = y1 - y0 + mx * 2;
  for (var n = 0; n < flocks.length; n++) {
    var f = flocks[n]; f.x += f.vx * dt / 1000; f.y += f.vy * dt / 1000;
    if (f.x < x0 - mx) f.x += mxw; else if (f.x > x1 + mx) f.x -= mxw;
    if (f.y < y0 - mx) f.y += myh; else if (f.y > y1 + mx) f.y -= myh;
    var sp = Math.hypot(f.vx, f.vy), hx = f.vx / sp, hy = f.vy / sp, qx = -hy, qy = hx, col = f.gull ? '#fff3dc' : '#e9b57a';
    for (var k = 0; k < f.n; k++) {
      var row = Math.ceil(k / 2), side = k % 2 ? 1 : -1, bx = f.x - hx * row * 12 + qx * side * row * 9 * (k ? 1 : 0), by = f.y - hy * row * 12 + qy * side * row * 9 * (k ? 1 : 0) + Math.sin(t * 0.8 + k) * 2.5;
      var fl = Math.sin(t * 6 + f.ph + k * 1.7), sz = f.gull ? 5.5 : 4.4, wy = (fl * 0.5 + 0.35) * sz;           // flap: wing tips swing above and below the body
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(bx + 3, by + 16, sz * 0.9, sz * 0.35, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = col;
      [-1, 1].forEach(function (w) {                                                                   // a wing is a swept triangle from the shoulder
        var tx = bx + qx * w * sz * 1.3 - hx * sz * 0.45, ty = by + qy * w * sz * 0.75 - hy * sz * 0.45 - wy;
        ctx.beginPath(); ctx.moveTo(bx + hx * sz * 0.45, by + hy * sz * 0.45); ctx.lineTo(tx, ty); ctx.lineTo(tx - hx * sz * 0.5, ty - hy * sz * 0.5); ctx.lineTo(bx - hx * sz * 0.45, by - hy * sz * 0.45); ctx.closePath(); ctx.fill();
      });
      ctx.beginPath(); ctx.ellipse(bx, by, sz * 0.6, sz * 0.26, Math.atan2(hy, hx), 0, 6.3); ctx.fill();   // body
      ctx.beginPath(); ctx.arc(bx + hx * sz * 0.55, by + hy * sz * 0.55, sz * 0.2, 0, 6.3); ctx.fill();   // head
    }
  }
}

/* traffic lights: one pole on the outer corner of each cell of a four-way crossing, with a three-lamp head, as on the side poles of a European junction.
   Boulevards get a taller pole. The lamps follow the same cycle that the cars obey. */
function emitSignals(i, j, info, px, py, t) {
  if (reduce || !CFG.lights || !info.sig || S < 0.7) return;
  var sg = info.sig, ax = (sg.cx === sg.cy) ? 0 : 1, st = sigState(ax, t, sigPhase(Math.floor(i / P), Math.floor(j / P))), big = sg.n === 2;
  var A = actorSprite('sig|' + st + '|' + (big ? 1 : 0), 20, 56, 10, 48, function (g) {
    var hh = big ? FH * 3.0 : FH * 2.3;
    box(g, 10, 48, -0.025, 0.025, -0.025, 0.025, 0, hh, { top: '#5a4a3c', hi: '#8a7058', left: '#3a2e24', right: '#1e1812' }, { nostroke: true });
    var hx = 10, hy = 48 - hh - 5; g.fillStyle = '#17100b'; g.fillRect(hx - 2.6, hy - 1, 5.2, 12);
    var cols = ['#ff4a3a', '#ffc040', '#4dff9a'], on = st === 2 ? 0 : st === 1 ? 1 : 2;
    for (var q = 0; q < 3; q++) {
      var cy = hy + 2 + q * 3.6, lit = q === on;
      if (lit) { var gr = g.createRadialGradient(hx, cy, 0, hx, cy, 7); gr.addColorStop(0, cols[q]); gr.addColorStop(0.3, cols[q]); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.5; g.fillStyle = gr; g.fillRect(hx - 8, cy - 8, 16, 16); g.globalAlpha = 1; }
      g.fillStyle = lit ? cols[q] : '#3a2a22'; g.beginPath(); g.arc(hx, cy, 1.5, 0, 6.3); g.fill();
    }
  });
  emitActor(A, px + ((sg.cx ? 0.93 : 0.07) - (sg.cy ? 0.93 : 0.07)) * TW / 2, py + ((sg.cx ? 0.93 : 0.07) + (sg.cy ? 0.93 : 0.07)) * TH / 2, 1);
}
