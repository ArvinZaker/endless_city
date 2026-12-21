'use strict';
/* The railway: a double-track main line across every second highway square, with freight and passenger trains, level crossings where
   avenues meet it, a trestle over water and tunnels under highways and hills. */
var RAIL_V = 3.2, RAIL_GAP = 150, CAR_L = 1.2;
function railLineM(m) { return mod(m, 9) === 1 && mod(Math.floor(m / 9), 2) === 1; }
function railDist(j) {                                        // cells to the nearest line
  var l = Math.floor((j - HOY - 20) / HS), best = 1e9;
  for (var q = l - 1; q <= l + 2; q++) if (mod(q, 2) === 1) best = Math.min(best, Math.abs(j - (hy(q) + 20)));
  return best;
}
function railHidden(x, y) {                                   // the line is in a tunnel here
  var k = Math.round((x - HOX) / HS), l = Math.floor((y - HOY) / HS);
  return inZone(x, y, 1) || (Math.abs(x + 0.5 - hx(k)) < 4 && hwV(k, l)) || mountH(x, y) > 0 || inAirport(x, y, 1);
}
/* what a cell on the line holds, or null. track 1 runs towards +i, -1 towards -i */
function railCell(i, j) {
  var m = yLineAt(j); if (m === null || !railLineM(m)) return null;
  var track = j === YL(m) ? 1 : -1;
  if (railHidden(i, j)) return null;
  var portal = railHidden(i - 1, j) ? -1 : railHidden(i + 1, j) ? 1 : 0;
  return { g: isWater(i, j) ? 'water' : 'rail', rail: track, portal: portal };
}
function drawRails(g, Pt, info, j) {                          // ballast, sleepers and two rails, or a trestle deck over water
  var k, wet = info.g === 'water';
  if (wet) { quad(g, Pt, 0, 1, 0.1, 0.9, '#4a3222'); seg3(g, Pt, [0, 0.9, 0], [1, 0.9, 0], '#8a6a48', 2); }
  else quad(g, Pt, 0, 1, 0.08, 0.92, '#5c4a3a');
  for (k = 0; k < 5; k++) quad(g, Pt, 0.05 + k * 0.2, 0.13 + k * 0.2, 0.2, 0.8, '#2c1c10');
  [0.33, 0.67].forEach(function (v) { seg3(g, Pt, [0, v, 0], [1, v, 0], 'rgba(235,205,160,.9)', 1.2); });
}
function drawCrossing(g, Pt) { [0.33, 0.67].forEach(function (v) { seg3(g, Pt, [0, v, 0], [1, v, 0], 'rgba(235,205,160,.9)', 1.2); }); }
function drawPortal(g, ox, oy, side) {
  var a = side < 0 ? 0 : 0.8;
  box(g, ox, oy, a, a + 0.2, 0, 0.14, 0, 34, STONE_); box(g, ox, oy, a, a + 0.2, 0.86, 1, 0, 34, STONE_); box(g, ox, oy, a, a + 0.2, 0, 1, 34, 44, STONE_);
}

/* Trains. Where each one is depends only on the time: they run a fixed distance apart at one speed, so two never meet on a track. */
function trainAt(track, k) {                                  // one train of this track: where its nose is, and its cars
  var freight = hash(k, track + 2, 340) < 0.65, n = freight ? 11 + Math.floor(hash(k, track, 341) * 9) : 6;
  return { freight: freight, n: n, k: k };
}
function eachTrain(track, t, lo, hi, fn) {                    // trains whose cars can lie between lo and hi along i
  var off = track * RAIL_V * t + (track > 0 ? 0 : 63);
  var k0 = Math.floor((lo - off) / RAIL_GAP) - 1, k1 = Math.floor((hi - off) / RAIL_GAP) + 1;
  for (var k = k0; k <= k1; k++) fn(trainAt(track, k), off + k * RAIL_GAP);
}
function railBlocked(x, t) {                                  // is a train at, or about to reach, the crossing at x
  var hit = false;
  [1, -1].forEach(function (track) {
    eachTrain(track, t, x - 40, x + 40, function (T, nose) {
      var tail = nose - track * T.n * CAR_L, ahead = (x - nose) * track;
      if (ahead > -1.5 && ahead < 9) hit = true;
      if ((x - tail) * track >= -1.5 && ahead <= 0) hit = true;
    });
  });
  return hit;
}
function railCarSprite(kind, track, col) {
  return actorSprite('rc|' + kind + '|' + track + '|' + col, 100, 76, 50, 46, function (g) {
    var cs = track, h = CAR_L / 2 - 0.05, k;
    function P(u0, u1, w, y0, y1, c, o) { turned(g, 50, 46, cs, 0, u0, u1, -w, w, y0, y1, c, o); }
    function side(u0, u1, y0, y1, fill) { var Pt = mkP(50, 46), w = 0.19; poly(g, [Pt(u0 * cs, w, y0), Pt(u1 * cs, w, y0), Pt(u1 * cs, w, y1), Pt(u0 * cs, w, y1)], fill); }
    P(-h + 0.06, -h + 0.22, 0.12, 0, 3, DARK); P(h - 0.22, h - 0.06, 0.12, 0, 3, DARK);
    if (kind === 'loco') { var c = [RED, AMBER, BLUE, LEAF][col % 4]; P(-h, h, 0.18, 3, 6, DARK); P(-h, h - 0.34, 0.16, 6, 15, c); P(h - 0.34, h - 0.02, 0.18, 6, 18, c); P(h - 0.1, h - 0.01, 0.182, 12, 16, DARK); side(-h + 0.1, h - 0.4, 9, 10.4, '#f4ead8'); var p = mkP(50, 46)(h * cs, 0, 8); glow(g, p[0], p[1], 9, '255,240,190', 0.9); }
    else if (kind === 'coach') { P(-h, h, 0.17, 3, 14, TSIL); P(-h, h, 0.16, 14, 16, TROOF); side(-h + 0.04, h - 0.04, 5, 6.4, '#c4602c'); for (k = 0; k < 6; k++) side(-h + 0.08 + k * 0.17, -h + 0.19 + k * 0.17, 8.5, 12, '#ffd98a'); }
    else if (kind === 'box') { P(-h, h, 0.18, 3, 5, DARK); P(-h, h, 0.17, 5, 15, CONT[col % CONT.length]); for (k = 1; k < 8; k++) side(-h + k * 0.13, -h + k * 0.13 + 0.015, 6, 14, 'rgba(0,0,0,.3)'); }
    else if (kind === 'stack') { P(-h, h, 0.16, 3, 5, DARK); P(-h + 0.02, h - 0.02, 0.17, 5, 12, CONT[col % CONT.length]); P(-h + 0.02, h - 0.02, 0.17, 12.5, 19, CONT[(col + 3) % CONT.length]); }
    else if (kind === 'tank') { P(-h, h, 0.16, 3, 5, DARK); var tc = col % 2 ? WHITE : DARK; P(-h + 0.05, h - 0.05, 0.11, 5, 7, tc); P(-h + 0.02, h - 0.02, 0.16, 7, 12, tc); P(-h + 0.05, h - 0.05, 0.11, 12, 14, tc); P(-0.08, 0.08, 0.07, 14, 16, tc); }
    else { P(-h, h, 0.17, 3, 11, colorSet(col % 2 ? '#7a4a2a' : '#4a4038')); P(-h + 0.06, h - 0.06, 0.13, 11, 12.5, colorSet(col % 3 ? '#2a2422' : '#c8a060')); }
  });
}
function emitRail(view, t, items) {
  if (reduce || !CFG.trains) return;
  for (var j = view.jmin; j <= view.jmax; j++) {
    var m = yLineAt(j); if (m === null || !railLineM(m) || YL(m) !== j) continue;
    [1, -1].forEach(function (track) {
      var row = track > 0 ? j : j - 1;
      eachTrain(track, t, view.imin, view.imax, function (T, nose) {
        var goods = ['box', 'stack', 'tank', 'hopper'], block = Math.floor(hash(T.k, track, 342) * 4);
        for (var c = 0; c < T.n; c++) {
          var x = nose - track * (c + 0.5) * CAR_L;
          if (x < view.imin || x > view.imax || railHidden(Math.floor(x), row)) continue;
          var kind = c === 0 || (T.freight && T.n > 15 && c === 1) ? 'loco' : !T.freight ? 'coach' : goods[(block + Math.floor(c / 4)) % 4];
          var col = kind === 'loco' ? mod(T.k, 4) : Math.floor(hash(T.k * 31 + c, track, 343) * 6), y = row + 0.5;
          items.push([Math.floor(x + 0.4) + row + 0.93, railCarSprite(kind, track, col), (x - y) * TW / 2, (x + y) * TH / 2]);
        }
      });
    });
    for (var n = xIdx(view.imin); XL(n) <= view.imax; n++) if (artX(n) && degree(n, m) > 0) emitGates(items, XL(n), j, railBlocked(XL(n), t), t);
  }
}
function emitGates(items, x, y, shut, t) {
  var frame = shut ? 1 + (Math.floor(t * 3) & 1) : 0;
  [[x - 0.92, y - 1.12, 1], [x + 0.92, y + 1.12, -1]].forEach(function (q) {
    var A = actorSprite('gate|' + frame + '|' + q[2], 90, 80, 45, 56, function (g) {
      var Pt = mkP(45, 56), k;
      box(g, 45, 56, -0.04, 0.04, -0.04, 0.04, 0, 20, DARK, NS);
      if (frame) for (k = 0; k < 6; k++) seg3(g, Pt, [q[2] * k * 0.15, 0, 9], [q[2] * (k + 1) * 0.15, 0, 9], k % 2 ? '#f4ead8' : '#e0402c', 2.6);
      else seg3(g, Pt, [0, 0, 9], [q[2] * 0.12, 0, 34], '#f4ead8', 2.4);
      var p = Pt(0, 0, 22); glow(g, p[0] + (frame === 2 ? 3 : -3), p[1], 7, frame ? '255,70,50' : '120,255,170', 0.85);
    });
    items.push([Math.floor(q[0]) + Math.floor(q[1]) + 0.95, A, (q[0] - q[1]) * TW / 2, (q[0] + q[1]) * TH / 2]);
  });
}
