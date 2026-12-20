'use strict';
/* Things that move: cars, trains, ships and birds. All are drawn in world pixels on the main canvas. */
/* ----- traffic. Each lane is a stream of slots G cells apart that all move at the lane's speed, so vehicles never overtake or overlap.
   A vehicle is drawn in the cell holding its front end, which keeps it from being painted over by the cell ahead. ----- */
var FLEET = [['#ece7dc', 0.22], ['#2a2a2e', 0.20], ['#aeb2b8', 0.17], ['#62666e', 0.14], ['#2f62b0', 0.09], ['#b53434', 0.08], ['#7b5a3c', 0.04], ['#2f7d58', 0.03], ['#d9ba48', 0.03]];   // white, black, silver, grey lead, as on real roads
var FLEETC = FLEET.map(function (f) { return colorSet(f[0]); }), TAXI = colorSet('#f2c230'), VGLASS = colorSet('#15131a'), VTYRE = colorSet('#1a1411');
var TRUCKC = ['#f0ece4', '#d0d2d6', '#c8492a', '#2f62b0', '#7b5a3c', '#2f7d58'].map(colorSet), BUSC = ['#3f86d0', '#e6a030', '#d8d0c0'].map(colorSet), CABC = ['#c8492a', '#2f62b0', '#e8e4dc', '#2a2a2e'].map(colorSet);
var VG = 2.4, VS = { nostroke: true };
function fleetColor(u) { for (var k = 0; k < FLEET.length; k++) { u -= FLEET[k][1]; if (u <= 0) return FLEETC[k]; } return FLEETC[1]; }
function vehOf(lane, n, d) {
  var tx = 0.02 + 0.3 * d * d, u = hash(lane, n, 45), q = hash(lane, n, 46), c = hash(lane, n, 47);
  if (u < tx) return { t: 'taxi', len: 0.31, col: TAXI };
  if (q < 0.56) return { t: 'car', len: 0.31, col: fleetColor(c) };
  if (q < 0.78) return { t: 'suv', len: 0.34, col: fleetColor(c) };
  if (q < 0.90) return { t: 'truck', len: 0.5, col: TRUCKC[Math.floor(c * TRUCKC.length)], cab: CABC[Math.floor(hash(lane, n, 48) * CABC.length)] };
  if (q < 0.95) return { t: 'bus', len: 0.8, col: BUSC[Math.floor(c * BUSC.length)] };
  return { t: 'semi', len: 1.05, col: TRUCKC[Math.floor(c * 3)], cab: CABC[Math.floor(hash(lane, n, 48) * CABC.length)] };
}
function drawCars(i, j, info, px, py, t, lift) {
  if (reduce || !info.major) return;
  py -= lift || 0;
  var kinds = info.road === 'x' ? ['j', 'i'] : [info.road];
  for (var kk = 0; kk < kinds.length; kk++) {
    var kind = kinds[kk], along = kind === 'j' ? j : i, lane = kind === 'j' ? i : j, dir = mod(lane, P) ? -1 : 1;
    var base = dir * t * (0.3 + 0.45 * hash(lane, 0, 43)), n0 = Math.ceil((along - base - 0.95) / VG), n1 = Math.floor((along + 1 - base + 0.4) / VG);
    for (var n = n0; n <= n1; n++) {
      if (hash(lane, n, 42) > 0.62) continue;
      var pos = n * VG + (hash(lane, n, 41) - 0.5) * 0.8 + base, len = 0.31;
      if (Math.floor(pos + 0.55) < along || Math.floor(pos - 0.2) > along) continue;      // cheap reject before the type is known
      var d = kind === 'j' ? district(lane, n * VG) : district(n * VG, lane), v = vehOf(lane, n, d);
      if (Math.floor(pos + v.len / 2) !== along) continue;
      drawVehicle(v, kind, px, py, pos - along, dir);
    }
  }
}
function drawVehicle(v, kind, px, py, c, dir) {
  var h = v.len / 2, Pt = mkP(px, py);
  function V(s0, s1, w0, w1, y0, y1, col) { if (kind === 'j') box(ctx, px, py, 0.5 + w0, 0.5 + w1, s0, s1, y0, y1, col, VS); else box(ctx, px, py, s0, s1, 0.5 + w0, 0.5 + w1, y0, y1, col, VS); }
  function at(sv, w, y) { return kind === 'j' ? Pt(0.5 + w, sv, y) : Pt(sv, 0.5 + w, y); }
  function front(off) { return c + dir * off; }                                       // a position measured from the middle toward the nose
  function rng2(a, b) { return dir > 0 ? [c + a, c + b] : [c - b, c - a]; }            // the range from a to b toward the nose, as ascending coordinates
  var r, W, y1, k;
  if (v.t === 'car' || v.t === 'taxi' || v.t === 'suv') {
    var suv = v.t === 'suv', hw = suv ? 0.075 : 0.068, bh = suv ? 3.6 : 3.1, ch = suv ? 6.2 : 5.5;
    V(c - h, c + h, -hw, hw, 0.7, bh, v.col);
    r = rng2(-h * 0.55, h * (suv ? 0.5 : 0.28)); V(r[0], r[1], -hw * 0.78, hw * 0.78, bh, ch, v.col);
    V(r[0] + 0.012, r[1] - 0.012, -hw * 0.8, hw * 0.8, bh + 0.5, ch - 0.7, VGLASS);
    if (v.t === 'taxi') V(c - 0.025, c + 0.025, -0.03, 0.03, ch, ch + 1.2, { top: '#fff0c8', hi: '#fff8e0', left: '#ffd890', right: '#c89a50' });
    r = rng2(h * 0.96, h); [-1, 1].forEach(function (sg) { V(r[0], r[1], sg * hw * 0.62 - 0.012, sg * hw * 0.62 + 0.012, 1.4, 2.4, { top: '#fff4d0', hi: '#fff4d0', left: '#fff4d0', right: '#fff4d0' }); });
    r = rng2(-h, -h * 0.96); [-1, 1].forEach(function (sg) { V(r[0], r[1], sg * hw * 0.62 - 0.012, sg * hw * 0.62 + 0.012, 1.4, 2.2, { top: '#ff5a3a', hi: '#ff5a3a', left: '#ff5a3a', right: '#ff5a3a' }); });
  } else if (v.t === 'truck') {                                                             // box truck: cab at the nose, box behind
    r = rng2(h * 0.58, h); V(r[0], r[1], -0.08, 0.08, 0.8, 6, v.cab); V(r[0] + (dir > 0 ? 0.03 : 0), r[1] - (dir > 0 ? 0 : 0.03), -0.082, 0.082, 3.8, 5.6, VGLASS);
    r = rng2(-h, h * 0.52); V(r[0], r[1], -0.088, 0.088, 1.2, 9.2, v.col);
    r = rng2(-h, h); V(r[0], r[1], -0.06, 0.06, 0.5, 1.2, VTYRE);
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
function pedBox(kind, px, py, a, b, col, skin) {                 // a along the walk, b across (cell units); the body and a head
  var A = kind === 'j' ? b : a, B = kind === 'j' ? a : b;
  box(ctx, px, py, A - 0.03, A + 0.03, B - 0.03, B + 0.03, 0, FH * 0.62, col, VS);
  box(ctx, px, py, A - 0.022, A + 0.022, B - 0.022, B + 0.022, FH * 0.62, FH * 0.86, skin, VS);
}
function drawPeds(i, j, info, px, py, t) {
  if (reduce || S < 0.8) return;
  var n;
  if (info.major && info.road && info.road !== 'x' && !info.bridge) {
    var kind = info.road, along = kind === 'j' ? j : i, lane = kind === 'j' ? i : j, side = mod(lane, P), dir = side ? 1 : -1;
    var base = dir * t * (0.05 + 0.04 * hash(lane, 1, 49)), n0 = Math.ceil((along - base - 0.2) / PG), n1 = Math.floor((along + 1 - base + 0.2) / PG);
    for (n = n0; n <= n1; n++) {
      if (hash(lane, n, 50) > 0.5) continue;
      var pos = n * PG + (hash(lane, n, 51) - 0.5) * 0.9 + base;
      if (Math.floor(pos) !== along) continue;
      pedBox(kind, px, py, pos - along, (side ? 0.93 : 0.07) + (hash(lane, n, 52) - 0.5) * 0.05, PEDC[Math.floor(hash(lane, n, 53) * PEDC.length)], SKIN[Math.floor(hash(lane, n, 54) * SKIN.length)]);
    }
  } else if ((info.g === 'plaza' || info.g === 'sand' || info.park) && !info.deco && !info.h && !info.court && hash(i, j, 60) < 0.2) {
    var ph = hash(i, j, 61) * 6.28, sp = 0.6 + hash(i, j, 62);
    pedBox('i', px, py, 0.5 + 0.34 * Math.sin(t * 0.11 * sp + ph), 0.5 + 0.3 * Math.sin(t * 0.07 * sp + ph * 2), PEDC[Math.floor(hash(i, j, 63) * PEDC.length)], SKIN[Math.floor(hash(i, j, 64) * SKIN.length)]);
  }
}

/* trains: two tracks per deck, one train per track, eased between the ends of the run so they slow in and out like stops */
var TRAIN = { top: '#f2c27a', hi: '#fff0c8', left: '#e8a04c', right: '#9a5a26' }, TCAR = 0.86, TLEN = 3 * TCAR + 0.1;
function drawTrain(i, j, info, px, py, t) {
  if (reduce || !info.metro) return;
  var m = info.metro, ax;
  for (ax = 0; ax < 2; ax++) {
    var L = ax === 0 ? m.J : m.I; if (!L) continue;
    var run = runOf(ax === 0 ? 'J' : 'I', L.street, L.seg), along = ax === 0 ? j : i;
    for (var k = 0; k < 2; k++) {
      var off = k === 0 ? -0.16 : 0.16, tc = L.c + off, a0 = Math.max(0, tc - 0.1), a1 = Math.min(1, tc + 0.1);
      if (a1 <= a0) continue;
      var u = t / run.per + run.ph + k * 0.5, fr = u - Math.floor(u), pp = 1 - Math.abs(2 * fr - 1), e = smooth(clamp((pp - 0.08) / 0.84, 0, 1));
      var lo = run.lo + TLEN / 2, hi = run.hi - TLEN / 2, x = lo + (hi - lo) * e;
      for (var c = 0; c < 3; c++) {
        var cx = x + (c - 1) * (TCAR + 0.05), s0 = Math.max(cx - TCAR / 2, along), s1 = Math.min(cx + TCAR / 2, along + 1);
        if (s1 <= s0) continue;
        s0 -= along; s1 -= along;
        if (ax === 0) box(ctx, px, py, a0, a1, s0, s1, HT * FH + 1, HT * FH + FH * 1.5, TRAIN, { nostroke: true });
        else box(ctx, px, py, s0, s1, a0, a1, HT * FH + 1, HT * FH + FH * 1.5, TRAIN, { nostroke: true });
      }
    }
  }
}

/* ships sail along lanes of open water, easing between the two ends of a clear stretch */
var shipCache = new Map(), LANE = 6, CH = 22;
var SHIPCOL = ['#c8432a', '#2e8fb0', '#e0a030', '#3a8a5a', '#a04a8a'];
function laneClear(ax, l, k) {
  var key = ax + l + ',' + k, v = shipCache.get(key);
  if (v !== undefined) return v;
  v = true;
  for (var n = 0; n < CH && v; n += 3) for (var w = -6; w <= 6 && v; w += 3) {   // open water 13 cells wide along the whole stretch: a large lake or sea only
    var inf = ax === 0 ? cellInfo(k * CH + n, l + w) : cellInfo(l + w, k * CH + n); if (inf.g !== 'water' || inf.bridge) v = false;
  }
  for (n = 0; n < CH && v; n++) { inf = ax === 0 ? cellInfo(k * CH + n, l) : cellInfo(l, k * CH + n); if (inf.g !== 'water' || inf.bridge) v = false; }
  if (v && ((ax === 0 ? hash(l, k, 81) : hash(l, k, 82)) > 0.5)) v = false;
  shipCache.set(key, v); return v;
}
function shipOf(ax, l, k, t) {
  var h = hash(l, k, 83 + ax), type = h < 0.55 ? 0 : h < 0.8 ? 1 : 2, len = type === 2 ? 2.6 : 4.8, per = 90 + hash(l, k, 85 + ax) * 90;
  var u = t / per + hash(l, k, 87 + ax), fr = u - Math.floor(u), pp = 1 - Math.abs(2 * fr - 1), e = smooth(clamp((pp - 0.1) / 0.8, 0, 1));
  var lo = k * CH + len / 2 + 0.6, hi = (k + 1) * CH - len / 2 - 0.6;
  return { x: lo + (hi - lo) * e, dir: fr < 0.5 ? 1 : -1, type: type, len: len, col: Math.floor(hash(l, k, 89 + ax) * SHIPCOL.length), seed: h };
}
function drawShips(i, j, px, py, t) {
  if (reduce) return;
  for (var ax = 0; ax < 2; ax++) {
    var lane = ax === 0 ? j : i, along = ax === 0 ? i : j;
    if (mod(lane, LANE) !== 3) continue;
    var k = Math.floor(along / CH);
    if (!laneClear(ax, lane, k)) continue;
    var sh = shipOf(ax, lane, k, t);
    if (Math.floor(sh.x + sh.len / 2) !== along) continue;       // drawn at its front-most cell so nothing in front paints over it
    drawShip(sh, ax, i, j, px, py, t);
  }
}
function drawShip(sh, ax, i, j, px, py, t) {
  var org = ax === 0 ? i : j, hullC = colorSet(SHIPCOL[sh.col]), white = colorSet('#f4e6cc'), dark = colorSet('#3a2a22'), bob = Math.sin(t * 1.6 + sh.seed * 20) * 0.7;
  function B(s0, s1, w0, w1, y0, y1, col) {                      // s along the ship in cells from its centre, w across from the lane centre
    var d = sh.dir, c = sh.x - org, a0 = c + (d > 0 ? s0 : -s1), a1 = c + (d > 0 ? s1 : -s0);
    if (ax === 0) box(ctx, px, py, a0, a1, 0.5 + w0, 0.5 + w1, y0 + bob, y1 + bob, col, { nostroke: true });
    else box(ctx, px, py, 0.5 + w0, 0.5 + w1, a0, a1, y0 + bob, y1 + bob, col, { nostroke: true });
  }
  var h = sh.len / 2, wk = ctx.globalAlpha;
  ctx.globalAlpha = 0.5;                                          // wake
  B(-h - 0.9, -h + 0.2, -0.04, 0.04, 0, 0.4, { top: '#bff0f0', hi: '#bff0f0', left: '#bff0f0', right: '#bff0f0' });
  ctx.globalAlpha = wk;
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
    var sp = Math.hypot(f.vx, f.vy), hx = f.vx / sp, hy = f.vy / sp, qx = -hy, qy = hx;
    ctx.strokeStyle = f.gull ? '#fff1d6' : '#f6c88a'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var k = 0; k < f.n; k++) {
      var row = Math.ceil(k / 2), side = k % 2 ? 1 : -1, bx = f.x - hx * row * 9 + qx * side * row * 7 * (k ? 1 : 0), by = f.y - hy * row * 9 + qy * side * row * 7 * (k ? 1 : 0) + Math.sin(t * 0.8 + k) * 2;
      var fl = Math.sin(t * 5.5 + f.ph + k * 1.3) * 2.2, ux = qx * 5, uy = qy * 5;
      ctx.beginPath(); ctx.moveTo(bx - ux - hx * 2.5, by - uy - hy * 2.5 - fl);
      ctx.quadraticCurveTo(bx - ux * 0.45, by - uy * 0.45 - fl * 0.2 - 2.2, bx, by);
      ctx.quadraticCurveTo(bx + ux * 0.45, by + uy * 0.45 - fl * 0.2 - 2.2, bx + ux - hx * 2.5, by + uy - hy * 2.5 - fl); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(bx - 1, by - 1, 2, 2);
    }
  }
}
