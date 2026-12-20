'use strict';
/* Elevated metro. A few trunk avenues carry a line; a branch sometimes leaves a trunk at a crossing and runs a few blocks.
   A segment is only built when it and both of its end crossings are dry, so the viaduct never reaches into water. */
function trunkJ(a) { return hash(a, 0, 61) < 0.05; }          // avenue i = a*P, running along j
function trunkI(c) { return hash(0, c, 62) < 0.05; }          // avenue j = c*P, running along i
function branchSeg(s, seg, trunkFn, tag) {
  for (var c = seg - 5; c <= seg + 6; c++) {
    if (!trunkFn(c)) continue;
    if (hash(s, c, tag) >= 0.2) continue;
    var dir = hash(s, c, tag + 1) < 0.5 ? 1 : -1, L = 1 + Math.floor(hash(s, c, tag + 2) * 4);
    if (dir > 0 ? (seg >= c && seg < c + L) : (seg >= c - L && seg < c)) return true;
  }
  return false;
}
var mjCache = new Map();
function hwOverMetro(ax, s, seg) {                            // the metro keeps off any stretch where a highway crosses it, or the two decks would meet
  for (var e = seg; e <= seg + 1; e++) for (var q = s - 1; q <= s; q++) if (ax === 'J' ? (HI(e) && hwRun('I', e, q)) : (HJ(e) && hwRun('J', e, q))) return true;
  return false;
}
/* a stretch is only built where every cell of it, and both end crossings, is ordinary street: never water, never a park the avenue disappears into */
function segRoad(ax, s, seg) { for (var k = 0; k <= P; k++) if ((ax === 'J' ? roadKind(s * P, seg * P + k) : roadKind(seg * P + k, s * P)) !== 'road') return false; return true; }
function rawJ(a, seg) {
  var k = 'rJ' + a + ',' + seg, v = mjCache.get(k); if (v !== undefined) return v;
  v = !HJ(a) && !hwOverMetro('J', a, seg) && (trunkJ(a) || branchSeg(a, seg, trunkI, 65)) && segRoad('J', a, seg);
  mjCache.set(k, v); return v;
}
function rawI(c, seg) {
  var k = 'rI' + c + ',' + seg, v = mjCache.get(k); if (v !== undefined) return v;
  v = !HI(c) && !hwOverMetro('I', c, seg) && (trunkI(c) || branchSeg(c, seg, trunkJ, 68)) && segRoad('I', c, seg);
  mjCache.set(k, v); return v;
}
function metroJ(a, seg) { return rawJ(a, seg); }               // avenue i = a*P, running along j
function metroI(c, seg) {                                      // lines never cross: where a north-south line runs straight through, an east-west one stops short (a three-way at most)
  var k = 'I' + c + ',' + seg, v = mjCache.get(k); if (v !== undefined) return v;
  v = rawI(c, seg) && !(rawJ(seg, c - 1) && rawJ(seg, c) && rawI(c, seg - 1));
  if (mjCache.size > 30000) mjCache.clear();
  mjCache.set(k, v); return v;
}
function stationAt(axis, s, seg) {
  var f = axis === 'J' ? metroJ : metroI;
  var q = mod(seg, 12);                                          // a station at each end of a line, and where a very long line is cut into runs
  return !f(s, seg - 1) || !f(s, seg + 1) || q === 0 || q === 11;
}
/* what the cell carries: for each axis the avenue, the stretch, the track centre line c (the seam between the two lanes) and its arms */
function metroInfo(i, j) {
  var li = mod(i, P), lj = mod(j, P), bi = Math.floor(i / P), bj = Math.floor(j / P), inJ = li < 2, inI = lj < 2, out = null, m0, m1;
  if (inJ) {
    var aj = { mj: false, pj: false }, segJ = bj;
    if (!inI) { if (metroJ(bi, bj)) aj.mj = aj.pj = true; }
    else { m0 = metroJ(bi, bj - 1); m1 = metroJ(bi, bj); segJ = m1 ? bj : bj - 1; if (lj === 0) { aj.mj = m0; aj.pj = m0 || m1; } else { aj.mj = m0 || m1; aj.pj = m1; } }
    if (aj.mj || aj.pj) {
      out = out || {}; out.J = { street: bi, seg: segJ, c: li === 0 ? 1 : 0, mj: aj.mj, pj: aj.pj, st: !inI && lj >= 4 && lj <= 7 && stationAt('J', bi, bj) };
    }
  }
  if (inI) {
    var ai = { mi: false, pi: false }, segI = bi;
    if (!inJ) { if (metroI(bj, bi)) ai.mi = ai.pi = true; }
    else { m0 = metroI(bj, bi - 1); m1 = metroI(bj, bi); segI = m1 ? bi : bi - 1; if (li === 0) { ai.mi = m0; ai.pi = m0 || m1; } else { ai.mi = m0 || m1; ai.pi = m1; } }
    if (ai.mi || ai.pi) {
      out = out || {}; out.I = { street: bj, seg: segI, c: lj === 0 ? 1 : 0, mi: ai.mi, pi: ai.pi, st: !inJ && li >= 4 && li <= 7 && stationAt('I', bj, bi) };
    }
  }
  return out;
}
/* continuous run of stretches, cut into windows of 12 so every cell agrees on where a train turns round */
var runCache = new Map();
function runOf(axis, street, seg) {
  var f = axis === 'J' ? metroJ : metroI, w0 = Math.floor(seg / 12) * 12, w1 = w0 + 11, s0 = seg, s1 = seg;
  var key = axis + street + ',' + s0 + ',' + w0, r = null;
  while (s0 > w0 && f(street, s0 - 1)) s0--;
  while (s1 < w1 && f(street, s1 + 1)) s1++;
  key = axis + street + ',' + s0 + ',' + s1; r = runCache.get(key);
  if (r) return r;
  r = { lo: s0 * P + 6, hi: s1 * P + 6, ph: hash(street, s0, 44), per: 70 + hash(street, s0, 45) * 60 };
  if (runCache.size > 3000) runCache.clear();
  runCache.set(key, r); return r;
}
