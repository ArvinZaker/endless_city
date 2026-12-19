'use strict';
/* Things that move: cars, trains, ships and birds. All are drawn in world pixels on the main canvas. */
var CARCOL = ['#ffd08a', '#ff9a52', '#f4e2c4', '#ee6a3a', '#e8b030'].map(colorSet);

function drawCars(i, j, info, px, py, t) {
  if (reduce || !info.major || info.road === 'x') return;
  var kind = info.road, along = kind === 'j' ? j : i, line = kind === 'j' ? i : j, dir = info.side ? -1 : 1;
  for (var n = 0; n < 2; n++) {
    var slot = Math.floor(along / 6), sp = 0.3 + hash(line, slot, 31 + n) * 0.5;
    var f = ((hash(line, slot, 33 + n * 7) + dir * t * sp * 0.04) % 1 + 1) % 1, pos = slot * 6 + f * 6;
    if (Math.floor(pos) !== along) continue;
    var u = pos - along, al = Math.min(1, Math.sin(Math.PI * f) * 3), col = CARCOL[Math.floor(hash(line, slot, 35 + n) * CARCOL.length)];
    ctx.globalAlpha = al;
    if (kind === 'j') box(ctx, px, py, 0.4, 0.6, u - 0.15, u + 0.15, 0, 3.6, col, { nostroke: true });
    else box(ctx, px, py, u - 0.15, u + 0.15, 0.4, 0.6, 0, 3.6, col, { nostroke: true });
    var hx = kind === 'j' ? 0.5 : u + dir * 0.15, hy = kind === 'j' ? u + dir * 0.15 : 0.5, hp = [px + (hx - hy) * TW / 2, py + (hx + hy) * TH / 2 - 2];
    ctx.fillStyle = '#fff0c8'; ctx.fillRect(hp[0] - 1, hp[1] - 0.5, 2, 1.4);
    ctx.globalAlpha = 1;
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
