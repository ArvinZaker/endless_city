'use strict';
/* The metro. Lines run on for ever along their avenue, on their own viaduct over water, highways and parks. A mountain that reaches the deck
   is tunnelled at deck height; only at an airport does the track ramp down and run underground, so a line never simply stops. */
var MZ = { j: 5.4 * FH, i: 8.2 * FH }, STEP_ST = 32;
var muCache = new Map();
function onField(ax, n, s) { var c = ax === 'j' ? XL(n) : YL(n); return inAirport(ax === 'j' ? c : s, ax === 'j' ? s : c, 1); }
function solid(ax, n, s) {                                    // something the viaduct cannot cross at cell s: the airfield, or rock as high as the deck
  var key = ax + n + ',' + s, v = muCache.get(key); if (v !== undefined) return v;
  var c = ax === 'j' ? XL(n) : YL(n), x = ax === 'j' ? c : s, y = ax === 'j' ? s : c, rock = Math.max(mountH(Math.floor(x), Math.floor(y)), ax === 'j' ? mountH(Math.floor(x) - 1, Math.floor(y)) : mountH(Math.floor(x), Math.floor(y) - 1));
  v = onField(ax, n, s) || rock * FH >= MZ[ax] - 6;
  if (muCache.size > 60000) muCache.clear();
  muCache.set(key, v); return v;
}
var SHORT = 10;                                               // a stretch of viaduct shorter than this stays in the tunnel
function under(ax, n, s) {                                    // is the line in tunnel at cell s along it
  if (solid(ax, n, s)) return true;
  var back = 0, ahead = 0, q;
  for (q = 1; q < SHORT && !back; q++) if (solid(ax, n, s - q)) back = q;
  if (!back) return false;
  for (q = 1; q <= SHORT - back && !ahead; q++) if (solid(ax, n, s + q)) ahead = q;
  return ahead > 0;
}
function metroZ(ax, n, s) {                                   // deck height at position s: ramps down over seven cells to a portal
  var c = Math.floor(s), d = 8;
  if (under(ax, n, c)) return -1;
  for (var q = 1; q < 8; q++) if ((under(ax, n, c - q) && onField(ax, n, c - q)) || (under(ax, n, c + q) && onField(ax, n, c + q))) { d = q; break; }
  return MZ[ax] * clamp(d / 8, 0.04, 1) + metroLift(ax, n, s);
}
function metroLift(ax, n, s) {
  var J = ax === 'j', c = J ? XL(n) : YL(n), at = Math.round((s - (J ? HOY : HOX)) / HS), hwAt = J ? hy(at) : hx(at);
  var near = hwArms(J ? Math.round((c - HOX) / HS) : at, J ? at : Math.round((c - HOY) / HS)).some(Boolean) ? Math.abs(s - hwAt) : 99;
  if (J) near = Math.min(near, railDist(s));
  if (near >= 16) return 0;
  return waterLift(J ? c : s, J ? (near === Math.abs(s - hwAt) ? hwAt : s) : c) * smooth(clamp((16 - near) / 9, 0, 1));
}
function stationAt(s) { var u = mod(s, STEP_ST); return u >= 13 && u < 19; }
function stationBuilt(ax, n, s) {                            // a station is only built where there are buildings round it
  var s0 = s - mod(s, STEP_ST) + 16, c = ax === 'j' ? XL(n) : YL(n);
  return memo(WC.st, ax + n + ',' + s0, function () {
    var count = 0;
    for (var u = -6; u <= 6; u++) [-5, -4, -3, -2, 1, 2, 3, 4].forEach(function (o) { var q = ax === 'j' ? cellInfo(c + o, s0 + u) : cellInfo(s0 + u, c + o); if (q.h || q.house) count++; });
    return count >= 14;
  });
}
function hasStation(ax, n, s) {                               // platforms here: the same answer for what is drawn and where trains stop
  var s0 = s - mod(s, STEP_ST) + 16;
  return metroZ(ax, n, s0 + 0.5) >= MZ[ax] - 1 && !isWater(ax === 'j' ? XL(n) : s0, ax === 'j' ? s0 : YL(n)) && stationBuilt(ax, n, s0);
}
/* what this cell carries: the deck is drawn once, by the cell just past the line */
function metroCell(i, j) {
  var out = null, n;
  n = xLineAt(i);
  if (n !== null && metroXLine(n) && XL(n) === i && !under('j', n, j)) out = { J: n, z: metroZ('j', n, j + 0.5) };
  n = yLineAt(j);
  if (n !== null && metroYLine(n) && YL(n) === j && !under('i', n, i)) { out = out || { z: 0 }; out.I = n; out.z = Math.max(out.z, metroZ('i', n, i + 0.5)); }
  return out;
}
var TRK = { top: '#3a2415', hi: '#e89a58', left: '#5a3820', right: '#22120a' }, CAN = { top: '#d9904a', hi: '#ffd08a', left: '#8f5628', right: '#3a1d0d' };
function drawMetro(g, ox, oy, Pt, mt, i, j) {
  [['j', mt.J], ['i', mt.I]].forEach(function (L) {
    var ax = L[0], n = L[1]; if (n === undefined) return;
    var J = ax === 'j', s = J ? j : i, z0 = metroZ(ax, n, s), z1 = metroZ(ax, n, s + 1), zm = metroZ(ax, n, s + 0.5);
    if (z0 < 0) z0 = 0; if (z1 < 0) z1 = 0;
    function P3(c, u, z) { return J ? Pt(c, u, z) : Pt(u, c, z); }                  // c across the line (0 = its centre), u along the cell
    function B(c0, c1, u0, u1, y0, y1, col, o) { if (J) box(g, ox, oy, c0, c1, u0, u1, y0, y1, col, o || NS); else box(g, ox, oy, u0, u1, c0, c1, y0, y1, col, o || NS); }
    var portal = under(ax, n, s - 1) || under(ax, n, s + 1);
    if (mod(s, 3) === 1 && zm > 14 && !laneAt(J ? i : s + 0.5, J ? s + 0.5 : j, 0.5)) B(-0.09, 0.09, 0.4, 0.6, 0, zm - 7, PIL, { noTop: true, nostroke: true });
    var st = stationAt(s) && hasStation(ax, n, s);
    if (st) {                                                                        // side platforms, a canopy over the far one, glass on the near one
      B(-0.98, -0.45, 0, 1, zm - 4, zm, CAN); B(0.45, 0.8, 0, 1, zm - 4, zm, CAN);
      if (mod(s, 2) === 0) B(-0.96, -0.9, 0.45, 0.55, zm, zm + 19, PIL);
      B(-1.0, -0.45, -0.01, 1.01, zm + 19, zm + 22, CAN, { nostroke: true });
      B(-0.98, -0.94, 0, 1, zm, zm + 8, LIT);
      var wp = P3(-0.7, 0.5, zm + 12); glow(g, wp[0], wp[1], 14, '255,214,150', 0.45);
    }
    poly(g, [P3(0.45, 0, z0 - 6), P3(0.45, 1, z1 - 6), P3(0.45, 1, z1), P3(0.45, 0, z0)], J ? TRK.right : TRK.left, true);
    poly(g, [P3(-0.45, 0, z0), P3(-0.45, 1, z1), P3(0.45, 1, z1), P3(0.45, 0, z0)], '#2c1c12', true);
    g.strokeStyle = 'rgba(90,56,34,.9)'; g.lineWidth = 2;
    for (var q = 0.12; q < 1; q += 0.25) { var a = P3(-0.4, q, z0 + (z1 - z0) * q), b = P3(0.4, q, z0 + (z1 - z0) * q); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    g.strokeStyle = 'rgba(255,212,155,.85)'; g.lineWidth = 0.9;
    [-0.32, -0.14, 0.14, 0.32].forEach(function (c) { var a = P3(c, 0, z0 + 0.5), b = P3(c, 1, z1 + 0.5); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); });
    if (st) B(0.76, 0.8, 0, 1, zm, zm + 5, LIT);
    if (portal) { var pz = zm > 20 ? zm - 6 : 0; B(-0.66, -0.48, 0.2, 0.8, pz, pz + 30, STONE_); B(0.48, 0.66, 0.2, 0.8, pz, pz + 30, STONE_); B(-0.66, 0.66, 0.2, 0.8, pz + 30, pz + 38, STONE_); var lp = P3(0, 0.5, pz + 26); glow(g, lp[0], lp[1], 10, '120,255,200', 0.6); }
  });
}
/* Trains: every line runs a train each three blocks of STEP_ST cells. A train stands for a few seconds where there is a station and
   runs straight through where there is none; either way it takes the same time over a block, so where it is depends only on the time. */
var TRUN = 12, TDWELL = 4, TSPACE = 3 * STEP_ST, TCAR = 1.3;
function blockRun(tau, stopA, stopB) {                        // cells covered tau seconds into a block, smooth across both ends
  var T = TRUN + TDWELL, V = STEP_ST / T, d = stopB ? TRUN : T;
  if (tau >= d) return STEP_ST;
  var u = tau / d, u2 = u * u, u3 = u2 * u;
  return (u3 - 2 * u2 + u) * d * (stopA ? 0 : V) + (3 * u2 - 2 * u3) * STEP_ST + (u3 - u2) * d * (stopB ? 0 : V);
}
/* the noses of the trains of one line and direction that can be between lo and hi */
function trainNoses(ax, n, dir, t, lo, hi) {
  var T = TRUN + TDWELL, tt = t + hash(n, ax === 'j' ? 1 : 2, 45) * 40, B = Math.floor(tt / T), tau = tt - B * T;
  var off = Math.floor(hash(n, dir + 2, 46) * 3) * STEP_ST + 16, half = 2 * (TCAR + 0.04);       // stopped, the train sits in the middle of the platform
  var x0 = dir * (lo - off), x1 = dir * (hi - off), out = [];
  for (var q = Math.floor((Math.min(x0, x1) / STEP_ST - B) / 3) - 1; q <= Math.ceil((Math.max(x0, x1) / STEP_ST - B) / 3) + 1; q++) {
    var from = dir * STEP_ST * (B + 3 * q) + off, to = from + dir * STEP_ST;
    out.push(from + dir * (blockRun(tau, hasStation(ax, n, from), hasStation(ax, n, to)) + half));
  }
  return out;
}
var TSIL = { top: '#e8e2d6', hi: '#fffaf0', left: '#d6cfc0', right: '#958e82' }, TROOF = colorSet('#8a7e70'), TSTRIPE = colorSet('#c4602c');
function drawTrainCar(g, ax, dir, part) {                     // part 0 leading, 1 middle, 2 tail; drawn about the cell point (0,0)
  var J = ax === 'j', h = TCAR / 2 - 0.02, w = 0.17, ox = 48, oy = 46, Pt = mkP(ox, oy);
  var nose = part === 0 ? 1 : part === 2 ? -1 : 0, n = 0.3;
  function map(p) { var u = p[0] * dir, c = p[1]; return J ? [c, u] : [u, c]; }
  function body(k, cut) {                                       // the outline, k wide, with a tapered end where the cab is
    var f = [[-h, -w * k], [h, -w * k], [h, w * k], [-h, w * k]];
    if (nose > 0) f = [[-h, -w * k], [h - n - cut, -w * k], [h - cut, -w * k * 0.4], [h - cut, w * k * 0.4], [h - n - cut, w * k], [-h, w * k]];
    if (nose < 0) f = [[-h + n + cut, -w * k], [h, -w * k], [h, w * k], [-h + n + cut, w * k], [-h + cut, w * k * 0.4], [-h + cut, -w * k * 0.4]];
    return f.map(map);
  }
  prism(g, ox, oy, body(0.8, 0.06), 0, 3, DARK);
  prism(g, ox, oy, body(1, 0), 3, 8.5, TSIL);
  prism(g, ox, oy, body(1.03, 0), 5, 7, TSTRIPE, { noTop: true });
  prism(g, ox, oy, body(1, 0.03), 8.5, 15, { top: '#201812', left: '#2c1f18', right: '#1c1410' });
  prism(g, ox, oy, body(1, 0.07), 15, 17, TSIL);
  prism(g, ox, oy, body(0.72, 0.14), 17, 19, TROOF);
  /* lit windows and two doors along the side that faces us */
  var side = J ? [w, 0] : [0, w], a0 = nose < 0 ? -h + n + 0.04 : -h + 0.05, a1 = nose > 0 ? h - n - 0.04 : h - 0.05, cnt = 6, step = (a1 - a0) / cnt;
  function on(u, y) { var v = u * dir; return J ? Pt(side[0] + 0.004, v, y) : Pt(v, side[1] + 0.004, y); }
  for (var k = 0; k < cnt; k++) { var u0 = a0 + k * step + 0.02, u1 = a0 + (k + 1) * step - 0.02, door = k === 1 || k === 4; poly(g, [on(u0, door ? 4 : 9.5), on(u1, door ? 4 : 9.5), on(u1, 14), on(u0, 14)], door ? '#7a6a58' : '#ffd98a'); if (door) poly(g, [on(u0 + 0.02, 9.5), on(u1 - 0.02, 9.5), on(u1 - 0.02, 13.5), on(u0 + 0.02, 13.5)], '#ffe8b0'); }
  if (nose) { var tip = map([nose * (h - 0.02), 0]), p = Pt(tip[0], tip[1], 6); if (tip[0] + tip[1] > -0.1) { glow(g, p[0], p[1], 9, nose > 0 ? '255,244,200' : '255,70,50', 0.95); g.fillStyle = nose > 0 ? '#fff8e0' : '#ff6a50'; g.fillRect(p[0] - 2, p[1] - 1, 4, 2.4); } }
}
/* add every train car in view to the frame's list */
function emitTrains(view, t, items) {
  if (reduce || !CFG.trains) return;
  [['j', view.imin, view.imax, view.jmin, view.jmax], ['i', view.jmin, view.jmax, view.imin, view.imax]].forEach(function (A) {
    var ax = A[0], J = ax === 'j';
    for (var c = A[1]; c <= A[2]; c++) {
      var n = J ? xLineAt(c) : yLineAt(c);
      if (n === null || !(J ? metroXLine(n) : metroYLine(n)) || (J ? XL(n) : YL(n)) !== c) continue;
      for (var dir = -1; dir <= 1; dir += 2) {
        var noses = trainNoses(ax, n, dir, t, A[3] - 6, A[4] + 6);
        for (var k = 0; k < noses.length; k++) {
          var lead = noses[k];
          if (lead < A[3] - 6 || lead > A[4] + 6) continue;
          for (var q = 0; q < 4; q++) {
            var s = lead - dir * q * (TCAR + 0.04), z = metroZ(ax, n, s);
            if (z < 1 || s < A[3] - 1 || s > A[4] + 1) continue;
            var across = c + dir * (J ? -0.23 : 0.23), x = J ? across : s, y = J ? s : across, part = q === 0 ? 0 : q === 3 ? 2 : 1;
            var spr = trainSprite(ax, dir, part);
            items.push([Math.floor(x + (J ? 0.2 : 0.6)) + Math.floor(y + (J ? 0.6 : 0.2)) + 0.99 + z / 200, spr, (x - y) * TW / 2, (x + y) * TH / 2 - z - 1]);
          }
        }
      }
    }
  });
}
function trainSprite(ax, dir, part) { return actorSprite('train' + ax + dir + part, 96, 72, 48, 46, function (g) { drawTrainCar(g, ax, dir, part); }); }
