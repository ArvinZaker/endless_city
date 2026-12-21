'use strict';
/* The other things that move: vehicle bodies, people, traffic lights, boats and ships, planes, birds and balloons. */
var FLEET = [['#ece7dc', 0.22], ['#2a2a2e', 0.20], ['#aeb2b8', 0.17], ['#62666e', 0.14], ['#2f62b0', 0.09], ['#b53434', 0.08], ['#7b5a3c', 0.04], ['#2f7d58', 0.03], ['#d9ba48', 0.03]];
var FLEETC = FLEET.map(function (f) { return colorSet(f[0]); }), TAXI = colorSet('#f2c230'), VGLASS = colorSet('#15131a');
var TRUCKC = ['#f0ece4', '#d0d2d6', '#c8492a', '#2f62b0', '#7b5a3c', '#2f7d58'].map(colorSet), BUSC = ['#3f86d0', '#e6a030', '#d8d0c0'].map(colorSet), CABC = ['#c8492a', '#2f62b0', '#e8e4dc', '#2a2a2e'].map(colorSet);
var LAMPF = { top: '#fff4d0', hi: '#fff4d0', left: '#fff4d0', right: '#fff4d0' }, LAMPR = { top: '#ff5a3a', hi: '#ff5a3a', left: '#ff5a3a', right: '#ff5a3a' };
function vehicle(d, highway) {
  var u = Math.random(), q = Math.random(), c = Math.random(), cb = Math.random() * CABC.length | 0, ci, acc = 0;
  if (u < 0.02 + 0.28 * d * d) return { t: 'taxi', len: 0.31, col: TAXI, k: 'taxi' };
  if (q < 0.76) { for (ci = 0; ci < FLEET.length - 1; ci++) { acc += FLEET[ci][1]; if (c <= acc) break; } return q < 0.55 ? { t: 'car', len: 0.31, col: FLEETC[ci], k: 'car' + ci } : { t: 'suv', len: 0.34, col: FLEETC[ci], k: 'suv' + ci }; }
  if (q < 0.89) { ci = c * TRUCKC.length | 0; return { t: 'truck', len: 0.5, col: TRUCKC[ci], cab: CABC[cb], k: 'tr' + ci + '_' + cb }; }
  if (q < 0.94 || !highway) { ci = c * BUSC.length | 0; return { t: 'bus', len: 0.72, col: BUSC[ci], k: 'bus' + ci }; }
  ci = c * 3 | 0; return { t: 'semi', len: 1.0, col: TRUCKC[ci], cab: CABC[cb], k: 'semi' + ci + '_' + cb };
}
/* a box turned to any heading: u forward, w to the side, both from the body's middle */
function turned(g, ox, oy, cs, sn, u0, u1, w0, w1, y0, y1, col, o) {
  var f = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(function (p) { return [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs]; });
  prism(g, ox, oy, f, y0, y1, col, o);
}
function vehicleSprite(v, h) {
  var had = v.spr && v.spr[h]; if (had && !had.e.dead && had.q === ASQ) return had;
  if (!v.spr) v.spr = [];
  return v.spr[h] = actorSprite('v|' + v.k + '|' + h, 72, 56, 36, 36, function (g) {
    var an = h / 32 * 6.2832, cs = Math.cos(an), sn = Math.sin(an), L = v.len / 2, k;
    function V(u0, u1, w0, w1, y0, y1, col) { turned(g, 36, 36, cs, sn, u0, u1, w0, w1, y0, y1, col); }
    function lamps(u, w, col) { [-w, w].forEach(function (s) { var x = u * cs - s * sn, y = u * sn + s * cs; if (x + y < -0.06) return; var p = [36 + (x - y) * TW / 2, 36 + (x + y) * TH / 2 - 2.4]; g.fillStyle = col.top; g.fillRect(p[0] - 1, p[1] - 1, 2, 1.6); }); }
    g.fillStyle = 'rgba(0,0,0,.28)'; var sh = [[-L, -0.09], [L, -0.09], [L, 0.09], [-L, 0.09]].map(function (p) { var x = p[0] * cs - p[1] * sn, y = p[0] * sn + p[1] * cs; return [36 + (x - y) * TW / 2, 37.5 + (x + y) * TH / 2]; }); poly(g, sh, g.fillStyle);
    if (v.t === 'car' || v.t === 'taxi' || v.t === 'suv') {
      var suv = v.t === 'suv', w = suv ? 0.085 : 0.078, bh = suv ? 3.8 : 3.2, ch = suv ? 6.6 : 5.7, a = -L * 0.6, b = L * (suv ? 0.45 : 0.25);
      V(-L, L, -w, w, 0.8, bh, v.col); V(a, b, -w * 0.82, w * 0.82, bh, ch - 1, VGLASS); V(a + 0.015, b - 0.02, -w * 0.82, w * 0.82, ch - 1, ch, v.col);
      if (v.t === 'taxi') V(-0.03, 0.03, -0.03, 0.03, ch, ch + 1.3, LAMPF);
      lamps(L, w * 0.65, LAMPF); lamps(-L, w * 0.65, LAMPR);
    } else if (v.t === 'truck') { V(-L, L, -0.07, 0.07, 0.5, 1.4, RUBBER); V(L * 0.55, L, -0.09, 0.09, 1.2, 6, v.cab); V(L * 0.75, L + 0.004, -0.092, 0.092, 3.8, 5.4, VGLASS); V(-L, L * 0.48, -0.1, 0.1, 1.4, 9.4, v.col); lamps(L, 0.06, LAMPF); lamps(-L, 0.06, LAMPR); }
    else if (v.t === 'bus') { V(-L, L, -0.1, 0.1, 0.8, 4, v.col); V(-L + 0.02, L - 0.01, -0.098, 0.098, 4, 6.4, VGLASS); V(-L, L, -0.1, 0.1, 6.4, 8.2, v.col); for (k = -2; k <= 2; k++) V(k * L * 0.36 - 0.008, k * L * 0.36 + 0.008, -0.101, 0.101, 4, 6.4, v.col); lamps(L, 0.07, LAMPF); lamps(-L, 0.07, LAMPR); }
    else { V(-L, L - 0.2, -0.07, 0.07, 0.6, 1.6, RUBBER); V(L - 0.18, L, -0.09, 0.09, 1, 6.8, v.cab); V(L - 0.07, L + 0.004, -0.092, 0.092, 4.2, 6, VGLASS); V(-L, L - 0.23, -0.1, 0.1, 1.6, 9.8, v.col); lamps(L, 0.06, LAMPF); lamps(-L, 0.06, LAMPR); }
  });
}

/* ----- people: strolling the pavement between two corners, or ambling about squares, parks and beaches ----- */
var PEDC = ['#3a3f4a', '#6a3a2a', '#2a4a6a', '#a03a3a', '#d8d0c0', '#c89040', '#4a6a3a'].map(colorSet), SKIN = ['#e8b890', '#c88a5c', '#8a5a3a', '#5a3a28'].map(colorSet);
var pedSpr = [];
function emitPed(items, x, y, ci, si, lift) {
  var A = pedSpr[ci * 4 + si]; if (!A || A.e.dead || A.q !== ASQ) A = pedSpr[ci * 4 + si] = actorSprite('p|' + ci + '|' + si, 24, 40, 12, 28, function (g) { box(g, 12, 12, 0.47, 0.53, 0.47, 0.53, 0, FH * 0.62, PEDC[ci], NS); box(g, 12, 12, 0.478, 0.522, 0.478, 0.522, FH * 0.62, FH * 0.86, SKIN[si], NS); });
  items.push([Math.floor(x) + Math.floor(y) + 0.88, A, (x - 0.5 - (y - 0.5)) * TW / 2, (x - 0.5 + y - 0.5) * TH / 2 - (lift || 0)]);
}
function strollers(i, j, info) {                              // eight numbers a person: way, span, start, speed, from, across, coat, skin
  var out = [];
  for (var w = 0; w < info.walks.length; w++) {
    var wk = info.walks[w], J = wk.kind === 'j', lane = J ? i : j, a0, len;
    if (J) { var m = yIdx(j); a0 = YL(m) + 1; len = YL(m + 1) - 1 - a0; } else { var n = xIdx(i); a0 = XL(n) + 1; len = XL(n + 1) - 1 - a0; }
    if (len < 2) continue;
    var count = Math.floor(len * (0.18 + 0.35 * district(i, j)));
    for (var k = 0; k < count; k++) {
      var id = lane * 4 + wk.side, cross = (J ? i : j) + wk.c + (hash(id, a0 + k, 53) - 0.5) * 0.06;
      out.push(J, len - 0.4, hash(id, a0 + k, 51) * len * 2, 0.3 + 0.25 * hash(id, a0 + k, 52), a0 + 0.2, cross, hash(id, a0 + k, 54) * PEDC.length | 0, hash(id, a0 + k, 55) * SKIN.length | 0);
    }
  }
  return out;
}
function emitPeds(items, i, j, info, t) {
  if (reduce || !CFG.peds || S < 0.75) return;
  if (info.walks && info.road !== 'x') {
    var P = info.folk || (info.folk = strollers(i, j, info));
    for (var p = 0; p < P.length; p += 8) {
      var span = P[p + 1], u = (P[p + 2] + t * P[p + 3]) % (span * 2); if (u > span) u = span * 2 - u;
      var pos = P[p + 4] + u, J = P[p]; if (Math.floor(pos) !== (J ? j : i)) continue;
      emitPed(items, J ? P[p + 5] : pos, J ? pos : P[p + 5], P[p + 6], P[p + 7]);
    }
  } else if (info.deco === 'net') {
    for (var pq = 0; pq < 4; pq++) { var side = pq < 2 ? 0.25 : 0.75, al = pq % 2 ? 0.32 : 0.68; emitPed(items, i + side, j + al, (pq + 3) % PEDC.length, pq & 3, Math.abs(Math.sin(t * 2.6 + pq * 1.7 + hash(i, j, 66) * 6)) * 5); }
  } else if ((info.g === 'plaza' || info.g === 'sand' || info.promen) && !info.h && !info.feat && !info.court && (!info.deco || info.deco === 'flowers') && hash(i, j, 60) < (info.g === 'sand' ? 0.35 : 0.3)) {
    var ph = hash(i, j, 61) * 6.28, sp = 0.6 + hash(i, j, 62);
    emitPed(items, i + 0.5 + 0.34 * Math.sin(t * 0.11 * sp + ph), j + 0.5 + 0.3 * Math.sin(t * 0.07 * sp + ph * 2), hash(i, j, 63) * PEDC.length | 0, hash(i, j, 64) * SKIN.length | 0);
  }
}

/* ----- traffic lights at three- and four-way crossings, one pole on each outer corner ----- */
function emitSignals(items, i, j, info, t) {
  var nd = info.node; if (reduce || !CFG.lights || !nd || S < 0.7 || degree(nd.n, nd.m) < 3) return;
  var wx = i < XL(nd.n), ny = j < YL(nd.m), axis = wx === ny ? 0 : 1, st = sigState(axis, t, hash(nd.n, nd.m, 43) * 16);
  var A = actorSprite('sig|' + st, 20, 56, 10, 48, function (g) {
    var hh = FH * 2.4;
    box(g, 10, 48, -0.025, 0.025, -0.025, 0.025, 0, hh, { top: '#5a4a3c', hi: '#8a7058', left: '#3a2e24', right: '#1e1812' }, NS);
    var x = 10, y = 48 - hh - 5; g.fillStyle = '#17100b'; g.fillRect(x - 2.6, y - 1, 5.2, 12);
    var cols = ['#ff4a3a', '#ffc040', '#4dff9a'], on = st === 2 ? 0 : st === 1 ? 1 : 2;
    for (var q = 0; q < 3; q++) { var cy = y + 2 + q * 3.6; if (q === on) glow(g, x, cy, 7, q === 0 ? '255,74,58' : q === 1 ? '255,192,64' : '77,255,154', 0.7); g.fillStyle = q === on ? cols[q] : '#3a2a22'; g.beginPath(); g.arc(x, cy, 1.5, 0, 6.3); g.fill(); }
  });
  var x = i + (wx ? 0.08 : 0.92), y = j + (ny ? 0.08 : 0.92);
  items.push([i + j + 0.92, A, (x - y) * TW / 2, (x + y) * TH / 2]);
}

/* ----- boats and ships. They keep to shipping lanes: closed loops with one lane each way, up and down a river or a stretch of open
   sea. No two loops touch, and the boats on a loop share one speed and are spaced evenly, so they can never meet, catch up or
   get stuck. Like the airliners, their place is a function of time: nothing is spawned or steered. ----- */
var SHIPK = { box: { len: 7 }, tanker: { len: 6 }, cruise: { len: 6.5 }, ferry: { len: 2.8 }, yacht: { len: 1.7 }, sail: { len: 1.2 }, barge: { len: 3 } };
var SEAK = ['box', 'tanker', 'cruise', 'ferry', 'yacht', 'sail'], RIVK = ['ferry', 'yacht', 'sail', 'barge'];
var SEA = { s: 16, t: 96, off: 3.5, v: 0.55 }, RIV = { t: 160, off: 2.5, v: 0.7 }, APART_SHIP = 32;
function riverMid(k, y) { return k * RS + 214 + (vnoise(y / 70, k * 7.3, 203) - 0.5) * 44 + (vnoise(y / 19, k * 3.1, 207) - 0.5) * 8; }
/* the stretches [y0, y1] of one tile along j where the whole width of a loop is clear */
function clearRuns(n, len, clear) {
  var out = [], from = null;
  for (var y = n * len + 8; y <= (n + 1) * len - 8; y++) {
    var ok = y < (n + 1) * len - 8 && clear(y);
    if (ok && from === null) from = y;
    if (!ok && from !== null) { if (y - from >= 32) out.push([from + 6, y - 7]); from = null; }
  }
  return out;
}
function navigable(x, y) { var i = Math.floor(x), j = Math.floor(y); return !overrides.has(i + ',' + j); }
function seaLoops(m, n) {
  return memo(WC.sl, 's' + m + ',' + n, function () {
    var x = m * SEA.s + 8;
    if (hash(m, n, 330) < 0.35) return [];                     // not every stretch of sea is a route
    return clearRuns(n, SEA.t, function (y) {
      if (Math.abs(mod(x - riverMid(Math.floor(x / RS), y) + RS / 2, RS) - RS / 2) < 16) return false;   // river traffic has that water
      for (var d = -6; d <= 6; d++) if (!isSea(Math.floor(x + d), y) || !navigable(x + d, y)) return false;
      return true;
    });
  });
}
function riverLoops(k, n) {
  return memo(WC.sl, 'r' + k + ',' + n, function () {
    return clearRuns(n, RIV.t, function (y) {
      var c = riverMid(k, y + 0.5);
      for (var d = -3; d <= 3; d++) if (!isWater(Math.floor(c + d), y) || !navigable(c + d, y)) return false;
      return true;
    });
  });
}
/* where a boat is after d cells round a loop: up one lane, across the end, down the other, across the start */
function loopAt(run, mid, off, d) {
  var L = run[1] - run[0], T = Math.PI * off, a, y;
  d = mod(d, 2 * (L + T));
  if (d < L) { y = run[0] + d; return [mid(y) - off, y]; }
  if (d < L + T) { a = (d - L) / off; return [mid(run[1]) - off * Math.cos(a), run[1] + off * Math.sin(a)]; }
  if (d < 2 * L + T) { y = run[1] - (d - L - T); return [mid(y) + off, y]; }
  a = (d - 2 * L - T) / off; return [mid(run[0]) + off * Math.cos(a), run[0] - off * Math.sin(a)];
}
function shipsOn(out, view, run, mid, off, v, names, a, b, t) {
  if (run[1] < view.jmin - 8 || run[0] > view.jmax + 8) return;
  var per = 2 * (run[1] - run[0] + Math.PI * off), count = Math.max(1, Math.floor(per / APART_SHIP));
  for (var q = 0; q < count; q++) {
    var d = v * t + per * (q / count + hash(a, b, 331)), p = loopAt(run, mid, off, d);
    if (p[0] < view.imin - 8 || p[0] > view.imax + 8 || p[1] < view.jmin - 8 || p[1] > view.jmax + 8) continue;
    var ahead = loopAt(run, mid, off, d + 0.6), id = Math.floor(hash(a * 31 + q, b * 17 + run[0], 332) * 9973);
    out.push({ k: names[id % names.length], x: p[0], y: p[1], a: Math.atan2(ahead[1] - p[1], ahead[0] - p[0]), col: id % 5, n: id });
  }
}
function shipsInView(view, t) {
  var out = [];
  for (var m = Math.floor((view.imin - 16) / SEA.s); m <= Math.floor((view.imax + 16) / SEA.s); m++)
    for (var n = Math.floor((view.jmin - 8) / SEA.t); n <= Math.floor((view.jmax + 8) / SEA.t); n++) {
      var x = m * SEA.s + 8, mid = function () { return x; };
      seaLoops(m, n).forEach(function (run) { shipsOn(out, view, run, mid, SEA.off, SEA.v, SEAK, m, n, t); });
    }
  for (var k = Math.floor((view.imin - 250) / RS); k <= Math.floor((view.imax - 180) / RS); k++)
    for (var r = Math.floor((view.jmin - 8) / RIV.t); r <= Math.floor((view.jmax + 8) / RIV.t); r++) {
      var rm = function (y) { return riverMid(k, y); };
      riverLoops(k, r).forEach(function (run) { shipsOn(out, view, run, rm, RIV.off, RIV.v, RIVK, k, r, t); });
    }
  return out;
}
/* cargo ships lying alongside the port quays: at most one berth in every other square of 14 cells */
var BERTH = 14;
function berth(a, b) {
  return memo(WC.sl, 'b' + a + ',' + b, function () {
    if (mod(a, 2) || mod(b, 2)) return false;                  // every other square, so no two moored ships can touch
    function free(x, y) { return isSea(Math.floor(x), Math.floor(y)) && navigable(x, y); }
    function quay(x, y) { var i = Math.floor(x), j = Math.floor(y); if (isWater(i, j)) return false; var cb = coastBand(i, j); return !!cb && cb.kind === 'port'; }
    for (var n = 0; n < BERTH * BERTH; n++) {
      var x = a * BERTH + mod(n * 5, BERTH) + 0.5, y = b * BERTH + Math.floor(n / BERTH) + 0.5;
      if (!free(x, y)) continue;
      for (var dir = 0; dir < 2; dir++) {
        var ux = dir ? 0 : 1, uy = dir ? 1 : 0, clear = true, u;
        for (u = -3; u <= 3; u++) if (!free(x + ux * u, y + uy * u)) { clear = false; break; }
        if (!clear) continue;
        for (var side = -1; side <= 1; side += 2) {
          var along = 0;
          for (u = -3; u <= 3; u++) if (quay(x + ux * u - uy * side, y + uy * u + ux * side) || quay(x + ux * u - uy * side * 2, y + uy * u + ux * side * 2)) along++;
          if (along >= 5 && !onLane(x, y)) { var id = Math.floor(hash(a, b, 335) * 9973); return { k: id % 3 ? 'box' : 'tanker', x: x, y: y, a: dir * Math.PI / 2 + (id % 2 ? Math.PI : 0), col: id % 5, n: id, moored: true }; }
        }
      }
    }
    return false;
  });
}
function onLane(x, y) {                                    // would a ship moored here be in the way of a shipping lane?
  if (Math.abs(mod(x - riverMid(Math.floor(x / RS), y) + RS / 2, RS) - RS / 2) < 10) return true;
  for (var m = Math.floor((x - 24) / SEA.s); m <= Math.floor((x + 8) / SEA.s); m++)
    for (var n = Math.floor((y - 12) / SEA.t); n <= Math.floor((y + 12) / SEA.t); n++)
      if (Math.abs(x - m * SEA.s - 8) < SEA.off + 5 && seaLoops(m, n).some(function (r) { return y > r[0] - 10 && y < r[1] + 10; })) return true;
  return false;
}
function mooredInView(view) {
  var out = [];
  for (var a = Math.floor((view.imin - 8) / BERTH); a <= Math.floor((view.imax + 8) / BERTH); a++)
    for (var b = Math.floor((view.jmin - 8) / BERTH); b <= Math.floor((view.jmax + 8) / BERTH); b++) { var s = berth(a, b); if (s) out.push(s); }
  return out;
}
/* is a ship ever here? bridge piers keep out of these places */
function laneAt(x, y, w) {
  if (!isWater(Math.floor(x), Math.floor(y))) return false;
  var half = 1 + w / 2, k = Math.floor((x - 214 + RS / 2) / RS);
  if (Math.abs(Math.abs(x - riverMid(k, y)) - RIV.off) < half) return true;
  for (var m = Math.floor((x - 24) / SEA.s); m <= Math.floor((x + 8) / SEA.s); m++) {
    var d = Math.abs(x - m * SEA.s - 8);
    if (d < SEA.off + half && seaLoops(m, Math.floor(y / SEA.t)).some(function (r) { return y > r[0] - SEA.off - half && y < r[1] + SEA.off + half && (d > SEA.off - half || y < r[0] || y > r[1]); })) return true;
  }
  return mooredInView({ imin: x, imax: x, jmin: y, jmax: y }).some(function (s) { var dx = Math.cos(s.a), dy = Math.sin(s.a), u = (x - s.x) * dx + (y - s.y) * dy, v = (y - s.y) * dx - (x - s.x) * dy; return Math.abs(u) < 3.5 + half && Math.abs(v) < half; });
}
var HULL = ['#c8432a', '#2e8fb0', '#e0a030', '#3a8a5a', '#a04a8a'].map(colorSet);
function shipSprite(name, h, col, part, parts, still) {
  return actorSprite('ship|' + name + h + '|' + col + '|' + part + (still ? 'm' : ''), 220, 180, 110, 110, function (g) {
    var K = SHIPK[name], an = h / 32 * 6.2832, cs = Math.cos(an), sn = Math.sin(an), L = K.len / 2, a = -L + part * K.len / parts, b = a + K.len / parts, k;
    var wd = { box: 0.55, tanker: 0.55, cruise: 0.5, ferry: 0.42, yacht: 0.26, sail: 0.18, jet: 0.08, barge: 0.4 }[name];
    function rot(p) { return [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs]; }
    function P(u0, u1, w, y0, y1, c, o) { u0 = Math.max(u0, a); u1 = Math.min(u1, b); if (u1 - u0 < 0.01) return; turned(g, 110, 110, cs, sn, u0, u1, -w, w, y0, y1, c, o); }
    function hull(y0, y1, c, top) {                             // a pointed bow and a square stern
      var bow = L - Math.min(1.1, K.len * 0.28), pts = [[-L, -wd], [bow, -wd], [L, 0], [bow, wd], [-L, wd]], cut = [];
      for (var q = 0; q < pts.length; q++) { var p = pts[q], nx = pts[(q + 1) % pts.length]; if (p[0] >= a && p[0] <= b) cut.push(p); [a, b].sort(function (x, y) { return nx[0] > p[0] ? x - y : y - x; }).forEach(function (e) { if ((p[0] - e) * (nx[0] - e) < 0) cut.push([e, p[1] + (nx[1] - p[1]) * (e - p[0]) / (nx[0] - p[0])]); }); }
      if (cut.length > 2) prism(g, 110, 110, cut.map(rot), y0, y1, c, { topCol: top });
    }
    if (part === 0 && !still) { g.globalAlpha = 0.45; for (k = 1; k <= 3; k++) turned(g, 110, 110, cs, sn, -L - k * K.len * 0.22, -L - (k - 1) * K.len * 0.22, -wd * (0.3 + k * 0.28), -wd * (0.2 + k * 0.28), 0, 0.3, LIT_W); for (k = 1; k <= 3; k++) turned(g, 110, 110, cs, sn, -L - k * K.len * 0.22, -L - (k - 1) * K.len * 0.22, wd * (0.2 + k * 0.28), wd * (0.3 + k * 0.28), 0, 0.3, LIT_W); g.globalAlpha = 1; }
    var back = cs + sn > 0;                                     // draw from the far end of the hull to the near one
    function order(list) { if (!back) list.reverse(); list.forEach(function (f) { f(); }); }
    if (name === 'box') {
      hull(0, 6, colorSet('#24323c'), '#3a2a22'); hull(6, 9, RED);
      var st = []; st.push(function () { P(-L + 0.15, -L + 1.0, wd * 0.85, 9, 30, WHITE, { win: 'win', litp: 0.6, rng: mulberry(3) }); P(-L + 0.4, -L + 0.75, wd * 0.25, 30, 37, DARK); });
      for (k = 0; k < 7; k++) (function (k) { st.push(function () { var u = -L + 1.15 + k * 0.68, lv = 1 + ((k * 5 + col) % 3); for (var q = 0; q < lv; q++) for (var s = -1; s <= 1; s++) { var u0 = Math.max(u, a), u1 = Math.min(u + 0.6, b); if (u1 - u0 > 0.02) turned(g, 110, 110, cs, sn, u0, u1, s * wd * 0.56 - wd * 0.26, s * wd * 0.56 + wd * 0.26, 9 + q * 5.6, 14.3 + q * 5.6, CONT[(k + q * 2 + s + 7 + col) % CONT.length]); } }); })(k);
      order(st);
    } else if (name === 'tanker') { hull(0, 5, DARK, '#7a3a2a'); hull(5, 8, colorSet('#8a3a2a'), '#9a4a34'); order([function () { P(-L + 0.2, -L + 1.0, wd * 0.8, 8, 26, WHITE, { win: 'win', litp: 0.5, rng: mulberry(4) }); P(-L + 0.35, -L + 0.6, wd * 0.2, 26, 34, HULL[col]); }, function () { for (var q = 0; q < 4; q++) P(-L + 1.3 + q * 1.0, -L + 2.1 + q * 1.0, wd * 0.5, 8, 13, STONE_); }, function () { P(-L + 1.1, L - 1.4, 0.04, 13, 15, AMBER); }]); }
    else if (name === 'cruise') { hull(0, 7, WHITE, '#d9a468'); order([function () { for (var q = 0; q < 3; q++) P(-L + 0.3 + q * 0.25, L - 1.4 - q * 0.4, wd * (0.88 - q * 0.1), 7 + q * 6, 13 + q * 6, WHITE, { win: 'win', litp: 0.85, rng: mulberry(q + 8) }); P(-L + 1.6, -L + 2.1, wd * 0.22, 25, 34, RED); P(-L + 2.7, -L + 3.2, wd * 0.22, 25, 33, RED); P(-L + 3.6, -L + 4.4, wd * 0.3, 19, 20, BLUE); }]); }
    else if (name === 'ferry') { hull(0, 5, HULL[col], '#d9a468'); P(-L + 0.3, L - 0.8, wd * 0.85, 5, 11, WHITE, { win: 'win', litp: 0.9, rng: mulberry(2) }); P(-L + 0.6, L - 1.3, wd * 0.6, 11, 15, LIT); P(-0.2, 0.2, wd * 0.2, 15, 20, DARK); }
    else if (name === 'barge') { hull(0, 4, colorSet('#4a3a30'), '#5a4636'); for (k = 0; k < 3; k++) P(-L + 0.6 + k * 0.6, -L + 1.1 + k * 0.6, wd * 0.6, 4, 9, CONT[(k + col) % CONT.length]); P(-L + 0.1, -L + 0.45, wd * 0.6, 4, 13, WHITE); }
    else if (name === 'yacht') { hull(0, 4.5, col % 2 ? WHITE : colorSet('#1f3a5a'), '#d9a468'); P(-L * 0.55, L * 0.25, wd * 0.7, 4.5, 8.5, WHITE); P(-L * 0.35, L * 0.05, wd * 0.6, 8.5, 11, BLUE); P(-L * 0.4, -L * 0.2, wd * 0.3, 11, 14, WHITE); }
    else if (name === 'sail') { hull(0, 3, col % 2 ? WOOD : WHITE, '#e8d0a8'); var m = rot([0.05, 0]), t0 = rot([-L * 0.9, 0]), f0 = rot([L * 0.85, 0]), Pt = mkP(110, 110); seg3(g, Pt, [m[0], m[1], 3], [m[0], m[1], 34], '#f4ead8', 1.2); poly(g, [Pt(m[0], m[1], 33), Pt(m[0], m[1], 6), Pt(t0[0], t0[1], 7)], col % 3 === 0 ? '#e0552f' : '#f4ead8', true); poly(g, [Pt(m[0], m[1], 29), Pt(m[0], m[1], 6), Pt(f0[0], f0[1], 5)], '#ffe2b0', true); }
    else { hull(0, 3, HULL[col]); P(-0.1, 0.06, wd * 0.6, 3, 7, DARK); P(-0.04, 0.02, wd * 0.5, 7, 9, colorSet('#c88a5c')); }
  });
}
var LIT_W = { top: '#bff0f0', hi: '#bff0f0', left: '#bff0f0', right: '#bff0f0' };
function emitShips(view, t, items) {
  if (reduce || !CFG.ships) return;
  var ships = shipsInView(view, t).concat(mooredInView(view));
  for (var n = 0; n < ships.length; n++) {
    var s = ships[n], K = SHIPK[s.k], h = mod(Math.round(s.a / 6.2832 * 32), 32), an = h / 32 * 6.2832, parts = K.len > 4 ? 4 : K.len > 2 ? 2 : 1;
    for (var p = 0; p < parts; p++) {
      var u = -K.len / 2 + (p + 0.5) * K.len / parts, cx = s.x + Math.cos(an) * u, cy = s.y + Math.sin(an) * u;
      items.push([Math.floor(cx + 0.4) + Math.floor(cy + 0.4) + 0.9 + p * (Math.cos(an) + Math.sin(an) > 0 ? 1e-3 : -1e-3), shipSprite(s.k, h, s.col, p, parts, s.moored), (s.x - s.y) * TW / 2, (s.x + s.y) * TH / 2 + (s.moored ? 0 : Math.sin(t / 0.7 + s.n) * 0.6)]);
    }
  }
}

/* ----- planes. Each airport has two jets that are never out of the picture: each lands on the north runway, taxis to its own free stand,
   waits at the gate, pushes back, taxis out and takes off from the south runway. Where each is depends only on the time. ----- */
var PCYC = 96;
function along(keys, t) {                                        // keys [time, x, y, z, nose x, nose y]; the nose follows the movement unless given
  if (t < keys[0][0] || t > keys[keys.length - 1][0]) return null;
  for (var k = 0; k < keys.length - 1; k++) if (t <= keys[k + 1][0]) { var a = keys[k], b = keys[k + 1], f = (t - a[0]) / (b[0] - a[0] || 1); return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f, a[4] !== undefined ? a[4] : b[1] - a[1], a[5] !== undefined ? a[5] : b[2] - a[2]]; }
  return null;
}
function flight(r, gate) {
  var x = r.x0 + 0.5, y = r.y0, east = r.x0 + (r.x1 - r.x0) - 5, g = x + gate;
  return [[0, x - 140, y + 6, 430], [8, x - 40, y + 6, 190], [13, x - 6, y + 6, 34], [15, x + 6, y + 6, 0], [19, x + 32, y + 6, 0], [24, east, y + 6, 0], [30, east, y + 22, 0], [40, g, y + 22, 0],
    [43, g, y + 26.5, 0, 0, 1], [58, g, y + 26.5, 0, 0, 1], [62, g, y + 22, 0], [68, x + 4, y + 22, 0], [70, x + 4, y + 16, 0], [72, x + 8, y + 16, 0], [76, x + 14, y + 16, 0], [80, x + 34, y + 16, 0], [82, x + 50, y + 16, 24], [87, x + 86, y + 16, 180], [95, x + 150, y + 16, 470]];
}
function planeSprite(h, col) {
  return actorSprite('plane|' + h + '|' + col, 200, 150, 100, 90, function (g) {
    var an = h / 32 * 6.2832, cs = Math.cos(an), sn = Math.sin(an);
    function rot(p) { return [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs]; }
    function P(foot, y0, y1, c) { prism(g, 100, 90, foot.map(rot), y0, y1, c); }
    var tail = [RED, BLUE, AMBER, LEAF][col], wing = function (s) { P([[0.35, s * 0.12], [-0.25, s * 1.5], [-0.55, s * 1.5], [-0.3, s * 0.12]], 8, 9.5, STONE_); P([[0.25, s * 0.55], [-0.05, s * 0.55], [-0.05, s * 0.72], [0.25, s * 0.72]], 4, 8, DARK); };
    var far = (-sn + cs) > 0 ? -1 : 1;                          // the wing on the far side goes under the body
    wing(far);
    P([[-1.5, -0.08], [1.05, -0.14], [1.55, 0], [1.05, 0.14], [-1.5, 0.08]], 6, 13, WHITE);
    P([[-1.2, -0.14], [1.0, -0.145], [1.0, 0.145], [-1.2, 0.14]], 9.5, 10.8, VGLASS);
    P([[-1.2, -0.12], [1.05, -0.14], [1.55, 0], [1.05, 0.14], [-1.2, 0.12]], 10.8, 13.5, WHITE);
    wing(-far);
    P([[-1.15, 0], [-1.5, 0.55], [-1.62, 0.55], [-1.5, 0]], 11, 12, STONE_); P([[-1.15, 0], [-1.5, -0.55], [-1.62, -0.55], [-1.5, 0]], 11, 12, STONE_);
    P([[-1.05, -0.025], [-1.05, 0.025], [-1.55, 0.025], [-1.55, -0.025]], 13, 19, tail); P([[-1.3, -0.025], [-1.3, 0.025], [-1.62, 0.025], [-1.62, -0.025]], 19, 25, tail);
  });
}
function planeShadow(h) {
  return actorSprite('pshadow|' + h, 200, 120, 100, 60, function (g) {
    var an = h / 32 * 6.2832, cs = Math.cos(an), sn = Math.sin(an), Pt = mkP(100, 60);
    [[[1.55, 0], [1.0, 0.14], [-1.5, 0.08], [-1.5, -0.08], [1.0, -0.14]], [[0.35, 0.12], [-0.25, 1.5], [-0.55, 1.5], [-0.3, 0], [-0.55, -1.5], [-0.25, -1.5], [0.35, -0.12]]].forEach(function (f) { poly(g, f.map(function (p) { return Pt(p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs, 0); }), 'rgba(0,0,0,.34)'); });
  });
}
function emitPlane(view, items, q, col) {
  var x = q[0], y = q[1], z = q[2], h = mod(Math.round(Math.atan2(q[4], q[3]) / 6.2832 * 32), 32);
  var pad = z / TH + 6;
  if (x < view.imin - pad - 4 || x > view.imax + pad + 4 || y < view.jmin - pad - 4 || y > view.jmax + pad + 4) return;
  if (z > 2) items.push([Math.floor(x) + Math.floor(y) + 0.93, planeShadow(h), (x - y) * TW / 2, (x + y) * TH / 2, 0.8]);
  items.push([z > 30 ? 1e9 + z : Math.floor(x + 1) + Math.floor(y + 1) + 0.95, planeSprite(h, col), (x - y) * TW / 2, (x + y) * TH / 2 - z]);
}
function emitPlanes(view, items, t) {
  if (reduce || !CFG.planes) return;
  var k0 = Math.floor((view.imin - HOX) / HS) - 2, k1 = Math.floor((view.imax - HOX) / HS) + 2, l0 = Math.floor((view.jmin - HOY) / HS) - 1, l1 = Math.floor((view.jmax - HOY) / HS) + 1;
  for (var k = k0; k <= k1; k++) for (var l = l0; l <= l1; l++) {
    if (!isAirportSq(k, l)) continue;
    var r = airportRect(k, l);
    for (var n = 0; n < 2; n++) { var q = along(flight(r, FREE_GATES[n]), mod(t + hash(k, l, 320) * PCYC + n * PCYC / 2, PCYC)); if (q) emitPlane(view, items, q, mod(k + l + n, 4)); }
  }
  /* high above the city, airliners cross along fixed lanes of the sky: they belong to the map, not to the screen */
  var LANE = 180, APART = 760, V = 13;
  for (var row = Math.floor((view.jmin - 90) / LANE); row <= Math.floor((view.jmax + 90) / LANE); row++) {
    var dir = row & 1 ? -1 : 1, y = row * LANE + 40 + hash(row, 2, 321) * 90, off = dir * V * t + hash(row, 1, 321) * APART;
    for (var c = Math.floor((view.imin - 90 - off) / APART); off + c * APART <= view.imax + 90; c++) if (off + c * APART >= view.imin - 90) emitPlane(view, items, [off + c * APART, y, 520, dir, 0], mod(row + c, 4));
  }
}

/* ----- birds and hot-air balloons drift on the overlay ----- */
var flocks = [], balloons = [];
function initBirds(x0, y0, x1, y1) {
  flocks = []; balloons = [];
  for (var n = 0; n < 9; n++) { var ang = Math.random() * 6.283, sp = 22 + Math.random() * 30; flocks.push({ x: x0 + Math.random() * (x1 - x0), y: y0 + Math.random() * (y1 - y0), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.5, n: 2 + Math.floor(Math.random() * 6), ph: Math.random() * 9, gull: Math.random() < 0.5 }); }
  for (n = 0; n < 2; n++) balloons.push({ x: x0 + Math.random() * (x1 - x0), y: y0 + Math.random() * (y1 - y0), vx: 6 + Math.random() * 5, vy: -1 - Math.random() * 2, c: n });
}
function drawBirds(t, dt, x0, y0, x1, y1) {
  if (reduce) return;
  var mx = 260, mxw = x1 - x0 + mx * 2, myh = y1 - y0 + mx * 2;
  function wrap(f) { f.x += f.vx * dt / 1000; f.y += f.vy * dt / 1000; if (f.x < x0 - mx) f.x += mxw; else if (f.x > x1 + mx) f.x -= mxw; if (f.y < y0 - mx) f.y += myh; else if (f.y > y1 + mx) f.y -= myh; }
  flocks.forEach(function (f) {
    wrap(f);
    var sp = Math.hypot(f.vx, f.vy), hx_ = f.vx / sp, hy_ = f.vy / sp, qx = -hy_, qy = hx_, col = f.gull ? '#fff3dc' : '#e9b57a';
    for (var k = 0; k < f.n; k++) {
      var row = Math.ceil(k / 2), side = k % 2 ? 1 : -1, bx = f.x - hx_ * row * 12 + qx * side * row * 9 * (k ? 1 : 0), by = f.y - hy_ * row * 12 + qy * side * row * 9 * (k ? 1 : 0) + Math.sin(t * 0.8 + k) * 2.5;
      var fl = Math.sin(t * 6 + f.ph + k * 1.7), sz = f.gull ? 3.8 : 3.1, wy = (fl * 0.5 + 0.35) * sz;
      ctx.fillStyle = col;
      for (var w = -1; w <= 1; w += 2) { var tx = bx + qx * w * sz * 1.3 - hx_ * sz * 0.45, ty = by + qy * w * sz * 0.75 - hy_ * sz * 0.45 - wy; ctx.beginPath(); ctx.moveTo(bx + hx_ * sz * 0.45, by + hy_ * sz * 0.45); ctx.lineTo(tx, ty); ctx.lineTo(tx - hx_ * sz * 0.5, ty - hy_ * sz * 0.5); ctx.lineTo(bx - hx_ * sz * 0.45, by - hy_ * sz * 0.45); ctx.closePath(); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(bx, by, sz * 0.6, sz * 0.26, Math.atan2(hy_, hx_), 0, 6.3); ctx.fill();
    }
  });
  balloons.forEach(function (b) {
    wrap(b);
    var y = b.y + Math.sin(t * 0.5 + b.c) * 5, cols = b.c ? ['#e0552f', '#f4e6cc'] : ['#2eb394', '#eeb830'];
    for (var k = 0; k < 6; k++) { ctx.fillStyle = cols[k % 2]; ctx.beginPath(); ctx.ellipse(b.x, y, 17 * (1 - k / 6.5), 21, 0, 0, 6.3); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,230,200,.7)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(b.x - 8, y + 18); ctx.lineTo(b.x - 4, y + 31); ctx.moveTo(b.x + 8, y + 18); ctx.lineTo(b.x + 4, y + 31); ctx.stroke();
    ctx.fillStyle = '#7a4c26'; ctx.fillRect(b.x - 4.5, y + 30, 9, 6);
    ctx.fillStyle = 'rgba(255,200,100,' + (0.5 + 0.5 * Math.max(0, Math.sin(t * 2.3 + b.c * 3))) + ')'; ctx.beginPath(); ctx.ellipse(b.x, y + 24, 2.5, 4, 0, 0, 6.3); ctx.fill();
  });
}
