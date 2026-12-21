'use strict';
/* The railway: a double-track main line across every second highway square, with freight and passenger trains. It never meets a road or a
   river on the level: it climbs onto a bridge over avenues, highways and water, and tunnels only through hills and under the airfield. */
var RAIL_V = 3.2, RAIL_GAP = 150, CAR_L = 1.2;
function railLineM(m) { return mod(m, 9) === 1 && mod(Math.floor(m / 9), 2) === 1; }
function railDist(j) {                                        // cells to the nearest line
  var l = Math.floor((j - HOY - 20) / HS), best = 1e9;
  for (var q = l - 1; q <= l + 2; q++) if (mod(q, 2) === 1) best = Math.min(best, Math.abs(j - (hy(q) + 20)));
  return best;
}
var RAILH = 22, RAILSEA = 46;
function railTall(i, j) {                                     // rock too high to pass over or cut through
  var h = mountH(i, j), m = h > 6 ? yLineAt(j) : null;
  return h > 6 && (m === null || h * FH > railZ(i + 0.5, m) + 10);
}
function railHidden(x, y) {                                    // tunnel only under the airfield, or through a hill at least five cells long
  if (inAirport(x, y, 1)) return true;
  var i = Math.floor(x), j = Math.floor(y), n = 1;
  if (!railTall(i, j)) return false;
  while (n < 5 && railTall(i - n, j)) n++;
  for (var q = 1; n < 5 && railTall(i + q, j); q++) n++;
  return n >= 5;
}
function railObstacle(c, m) {                                 // how high the line has to be to clear what is at cell c
  var y = YL(m), n = xLineAt(c), k = Math.round((c + 0.5 - HOX) / HS), l = Math.floor((y - HOY) / HS);
  if (Math.abs(c + 0.5 - hx(k)) < 6 && hwV(k, l)) return RAILH + waterLift(c, y);
  if (isWater(c, y) || isWater(c, y - 1)) return RAILSEA;
  return n !== null && artX(n) && degree(n, m) > 0 ? RAILH : 0;
}
function railTop(c, m) {                                      // height of the track in the middle of cell c
  return memo(WC.rz, m * 100003 + c, function () {
    var z = 0;
    for (var d = 0; d < 18; d++) {
      var h = Math.max(railObstacle(c - d, m), d ? railObstacle(c + d, m) : 0), run = h > RAILH ? 16 : 7;
      z = Math.max(z, h * clamp((run + 2 - d) / run, 0, 1));
    }
    return z;
  });
}
function railZ(x, m) { var u = x - 0.5, c = Math.floor(u), a = railTop(c, m); return a + (railTop(c + 1, m) - a) * (u - c); }
/* the bridge deck over a cell, or null where the line lies on the ground */
function railDeck(i, j) {
  var m = yLineAt(j); if (m === null || !railLineM(m) || railHidden(i, j)) return null;
  var z0 = railZ(i, m), z1 = railZ(i + 1, m);
  return Math.max(z0, z1) <= 1 ? null : { z0: z0, z1: z1, z: Math.max(z0, z1), m: m };
}
/* what the ground of a cell on the line holds, or null. track 1 runs towards +i, -1 towards -i */
function railCell(i, j) {
  var m = yLineAt(j); if (m === null || !railLineM(m) || railHidden(i, j)) return null;
  var track = j === YL(m) ? 1 : -1;
  if (railDeck(i, j)) return isWater(i, j) ? { g: 'water' } : corridor(i, j) || inZone(i + 0.5, j + 0.5) ? null : { g: 'grass' };
  var portal = railHidden(i - 1, j) ? -1 : railHidden(i + 1, j) ? 1 : 0;
  return { g: 'rail', rail: track, portal: portal };
}
function drawRailDeck(g, ox, oy, Pt, d, i, j) {
  var z0 = d.z0, z1 = d.z1, mid = (z0 + z1) / 2, k = Math.round((i + 0.5 - HOX) / HS);
  if (mod(i, 3) === 0 && mid > 9 && xLineAt(i) === null && Math.abs(i + 0.5 - hx(k)) > 3 && !laneAt(i + 0.5, j + 0.5, 1)) box(g, ox, oy, 0.4, 0.6, 0.3, 0.7, 0, mid - 6, PIL, { noTop: true, nostroke: true });
  poly(g, [Pt(0, 0.92, z0 - 6), Pt(1, 0.92, z1 - 6), Pt(1, 0.92, z1), Pt(0, 0.92, z0)], DECK.left, true);
  poly(g, [Pt(0, 0.08, z0), Pt(1, 0.08, z1), Pt(1, 0.92, z1), Pt(0, 0.92, z0)], '#4a3222', true);
  for (var q = 0; q < 5; q++) { var a = 0.05 + q * 0.2, za = z0 + (z1 - z0) * a; poly(g, [Pt(a, 0.2, za), Pt(a + 0.08, 0.2, za), Pt(a + 0.08, 0.8, za), Pt(a, 0.8, za)], '#2c1c10'); }
  [0.33, 0.67].forEach(function (v) { seg3(g, Pt, [0, v, z0 + 0.5], [1, v, z1 + 0.5], 'rgba(235,205,160,.9)', 1.2); });
  var hid = railHidden(i - 1, j) ? 0 : railHidden(i + 1, j) ? 0.8 : null;
  if (hid !== null && mid > 1) { box(g, ox, oy, hid, hid + 0.2, 0.86, 1, 0, mid + 34, STONE_); box(g, ox, oy, hid, hid + 0.2, 0, 0.14, 0, mid + 34, STONE_); box(g, ox, oy, hid, hid + 0.2, 0, 1, mid + 34, mid + 44, STONE_); }
  var edge = j === YL(d.m) ? 0.92 : 0.08;                     // a girder rail along the outer side of each track
  seg3(g, Pt, [0, edge, z0 + 5], [1, edge, z1 + 5], 'rgba(255,205,140,.8)', 1.2); seg3(g, Pt, [0.5, edge, mid], [0.5, edge, mid + 5], '#8a6a48', 1);
}
function drawRails(g, Pt, info, j) {                          // ballast, sleepers and two rails
  var k;
  quad(g, Pt, 0, 1, 0.08, 0.92, '#5c4a3a');
  for (k = 0; k < 5; k++) quad(g, Pt, 0.05 + k * 0.2, 0.13 + k * 0.2, 0.2, 0.8, '#2c1c10');
  [0.33, 0.67].forEach(function (v) { seg3(g, Pt, [0, v, 0], [1, v, 0], 'rgba(235,205,160,.9)', 1.2); });
}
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
          var z = railZ(x, m);
          items.push([Math.floor(x + 0.4) + row + (z > 1 ? 0.99 + z / 200 : 0.93), railCarSprite(kind, track, col), (x - y) * TW / 2, (x + y) * TH / 2 - z]);
        }
      });
    });
  }
}
