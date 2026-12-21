'use strict';
/* Cars. Each one follows a lane path, keeps its distance from whatever is ahead, waits at red lights, enters a junction only when its way across is
   clear, and takes turns where two roads merge. Only the cars around the view exist; new ones appear out of sight as you move. */
var CARS = [], nodeHold = new Map(), confl = new Map(), tick = 0, popT = 0, carId = 1, lastRegion = null;
function trafficReset() { CARS.length = 0; nodeHold.clear(); confl.clear(); lastRegion = null; NET.forEach(function (p) { p.cars.length = 0; p.seen = 0; }); }
var CYC = 16;
function sigState(axis, t, th) { var u = mod(t + th + (axis ? 8 : 0), CYC); return u < 6 ? 0 : u < 7 ? 1 : 2; }     // 0 green, 1 amber, 2 red
/* do two turning paths through one junction cross? Cars from the same lane simply follow each other. */
function conflicts(a, b) {
  if (a === b || a.from === b.from) return false;
  var key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id, v = confl.get(key);
  if (v !== undefined) return v;
  v = false;
  for (var i = 0; i < a.pts.length && !v; i++) for (var j = 0; j < b.pts.length; j++) if (Math.abs(a.pts[i][0] - b.pts[j][0]) < 0.24 && Math.abs(a.pts[i][1] - b.pts[j][1]) < 0.24) { v = true; break; }
  if (confl.size > 20000) confl.clear();
  confl.set(key, v); return v;
}
function pick(p) { var n = p.next(); if (!n.length) return null; if (n.length === 1) return n[0]; if (p.hw) return Math.random() < 0.28 ? n[Math.random() < 0.5 ? 0 : n.length - 1] : n[n.length - 1].conn || n[0].id.charAt(0) !== 's' ? n[n.length - 1] : n[0]; return n[Math.random() * n.length | 0]; }
function newCar(p, s) {
  var d = district(p.pts[0][0], p.pts[0][1]), veh = vehicle(d, p.hw);
  var c = { id: carId++, p: p, s: s, v: p.v * 0.7, nx: pick(p), veh: veh, len: veh.len, pace: 0.88 + Math.random() * 0.24, still: 0, grant: null, dead: false };
  p.cars.push(c); CARS.push(c); return c;
}
function room(p, s, len) { for (var k = 0; k < p.cars.length; k++) if (Math.abs(p.cars[k].s - s) < (p.cars[k].len + len) / 2 + 0.6) return false; return true; }
/* the paths that lie near the view */
function activePaths(R) {
  var out = [], n, m, d, k, l, a = xIdx(R.i0) - 1, b = xIdx(R.i1) + 1, c = yIdx(R.j0) - 1, e = yIdx(R.j1) + 1;
  function near(p) { var A = p.pts[0], B = p.pts[p.pts.length - 1]; return (A[0] > R.i0 && A[0] < R.i1 && A[1] > R.j0 && A[1] < R.j1) || (B[0] > R.i0 && B[0] < R.i1 && B[1] > R.j0 && B[1] < R.j1); }
  function add(p) { if (p && near(p)) out.push(p); }
  for (n = a; n <= b; n++) for (m = c; m <= e; m++) for (d = 0; d < 4; d++) { add(cityLane(n, m, d, 0)); if (edgeArt(n, m, d)) add(cityLane(n, m, d, 1)); }
  var k0 = Math.floor((R.i0 - HOX) / HS), k1 = Math.floor((R.i1 - HOX) / HS) + 1, l0 = Math.floor((R.j0 - HOY) / HS), l1 = Math.floor((R.j1 - HOY) / HS) + 1;
  for (k = k0; k <= k1; k++) for (l = l0; l <= l1; l++) {
    if (hx(k) + ZR > R.i0 && hx(k) - ZR < R.i1 && hy(l) + ZR > R.j0 && hy(l) - ZR < R.j1) junction(k, l).paths.forEach(add);
    ['h', 'v'].forEach(function (o) {
      if (!(o === 'h' ? hwH(k, l) : hwV(k, l))) return;
      for (var f = 0; f < 2; f++) {
        for (var lane = 0; lane < 2; lane++) for (var q = 0; q < 3; q++) add(segPath(o, k, l, f, lane, q));
        if (hasSlip(o, k, l, f)) { add(offRamp(o, k, l, f)); var sn = slipNode(o, k, l, f); add(onRamp(sn[0], sn[1], carriage(o, k, l, f).d)); }
      }
    });
  }
  return out;
}
function populate(R) {
  tick++;
  var list = activePaths(R), k, want = 0;
  for (k = 0; k < list.length; k++) if (!list[k].conn) want += list[k].len / (list[k].hw ? 5.5 : 9);
  want = Math.min(1000, want);                                   // how many cars this much road should carry
  for (k = 0; k < list.length; k++) {
    var p = list[k], fresh = !p.seen || p.seen !== tick - 1;
    p.seen = tick;
    if (p.conn || CARS.length > 1300 || (!fresh && CARS.length >= want)) continue;
    var gap = p.hw ? 4 : p.id.charAt(0) === 'c' ? 4.5 : 8, chance = p.hw ? 0.7 : 0.55;
    if (fresh) { for (var s = Math.random() * gap; s < p.len - 1.2; s += gap) if (Math.random() < chance && room(p, s, 1)) newCar(p, s); }
    else {                                                      // feed the edges of the region, where nobody is looking
      var A = p.pts[0], edge = A[0] < R.i0 + 8 || A[0] > R.i1 - 8 || A[1] < R.j0 + 8 || A[1] > R.j1 - 8;
      if (edge && p.len > 2 && p.cars.length < 3 && Math.random() < (p.hw ? 0.75 : 0.3) && room(p, 0.4, 1)) newCar(p, 0.4);
    }
  }
  var keep = [];
  for (k = 0; k < CARS.length; k++) { var c = CARS[k], w = c.p.at(c.s); if (!c.dead && w[0] > R.i0 - 6 && w[0] < R.i1 + 6 && w[1] > R.j0 - 6 && w[1] < R.j1 + 6) keep.push(c); else drop(c); }   // only distance removes a car
  CARS = keep;
}
function release(c) { if (c.grant) { var l = nodeHold.get(c.grant.node); if (l) { var q = l.indexOf(c); if (q >= 0) l.splice(q, 1); if (!l.length) nodeHold.delete(c.grant.node); } c.grant = null; } }
function drop(c) { release(c); var q = c.p.cars.indexOf(c); if (q >= 0) c.p.cars.splice(q, 1); c.dead = true; }
function mayEnter(c, k) {                                       // take a place in the junction if nobody inside crosses our way and the road beyond has room
  var out = k.next()[0], held = nodeHold.get(k.node);
  if (out) {                                                    // room on the far side for us and for everyone already crossing to it
    var free = out.len, need = c.len + 0.12;
    for (var q = 0; q < out.cars.length; q++) if (out.cars[q].v < 0.5) free = Math.min(free, out.cars[q].s - out.cars[q].len / 2);
    if (held) for (var h = 0; h < held.length; h++) if (held[h].grant.next()[0] === out) need += held[h].len + 0.12;
    if (free < need) return false;
  }
  if (held) for (var n = 0; n < held.length; n++) if (conflicts(held[n].grant, k)) return false;
  if (!held) nodeHold.set(k.node, held = []);
  held.push(c); c.grant = k; return true;
}
function gapAhead(c, t) {
  var p = c.p, rem = p.len - c.s, gap = 1e9, k, o;
  for (k = 0; k < p.cars.length; k++) { o = p.cars[k]; if (o !== c && (o.s > c.s || (o.s === c.s && o.id < c.id))) gap = Math.min(gap, o.s - c.s - (o.len + c.len) / 2); }
  var nx = c.nx;
  if (p.rail !== undefined && !c.grant && rem < 3 && rem > c.len / 2 - 0.05 && railBlocked(p.rail, t)) return Math.min(gap, rem - c.len / 2);
  if (p.sig && nx && !c.grant && rem < 3) {
    var st = sigState(p.sig.axis, t, p.sig.th);
    if (st === 2 || (st === 1 && rem > 0.6)) return Math.min(gap, rem - c.len / 2);
  }
  if (!nx) return p.hw ? gap : Math.min(gap, rem);
  if (nx.conn && !c.grant && rem - c.len / 2 < 0.45) { if (!mayEnter(c, nx)) return Math.min(gap, rem - c.len / 2); }
  else if (nx.conn && !c.grant) gap = Math.min(gap, rem - c.len / 2 + 0.3);
  var ahead = rem, q = nx;
  for (var hop = 0; hop < 3 && q && ahead < 4; hop++) {
    for (k = 0; k < q.cars.length; k++) { o = q.cars[k]; if (o !== c) gap = Math.min(gap, ahead + o.s - (o.len + c.len) / 2); }
    ahead += q.len; q = q.next().length === 1 ? q.next()[0] : null;
  }
  /* merging: whoever is nearer the join goes first, the other fits in behind */
  if (!nx.conn && nx.preds.length > 1 && rem < 4) for (var m = 0; m < nx.preds.length; m++) {
    var side = nx.preds[m]; if (side === p) continue;
    for (k = 0; k < side.cars.length; k++) { o = side.cars[k]; if (o.nx !== nx) continue; var r2 = side.len - o.s; if (r2 < 4 && (r2 < rem || (r2 === rem && o.id < c.id))) gap = Math.min(gap, rem - r2 - (o.len + c.len) / 2); }
  }
  return gap;
}
function stepCars(dt, t) {
  var k, c, gone = false;
  for (k = 0; k < CARS.length; k++) {
    c = CARS[k];
    var gap = gapAhead(c, t), want = Math.min(c.p.v * c.pace, Math.sqrt(Math.max(0, 2.4 * (gap - 0.07))));
    c.v += clamp(want - c.v, -7 * dt, 1.1 * dt); if (c.v < 0) c.v = 0;
    var adv = Math.min(c.v * dt, Math.max(0, gap)); c.s += adv;
    c.still = adv < 0.003 ? c.still + dt : 0;
    if (c.still > 11 && !c.grant && c.nx && c.nx.conn && c.p.len - c.s < 1) c.nx = pick(c.p);      // try another way out
    while (c.s >= c.p.len - 1e-6) {
      if (!c.nx) { if (c.p.hw || c.still > 3) { drop(c); gone = true; } else c.s = c.p.len; break; }
      if (c.nx.conn && !c.grant && !mayEnter(c, c.nx)) { c.s = c.p.len; c.v = 0; break; }
      var over = c.s - c.p.len, i = c.p.cars.indexOf(c); if (i >= 0) c.p.cars.splice(i, 1);
      if (c.p.conn) release(c);
      c.p = c.nx; c.p.cars.push(c); c.s = over; c.nx = pick(c.p);
    }
    if (c.still > 26) { drop(c); gone = true; }                 // never leave a knot in place
  }
  if (gone) CARS = CARS.filter(function (o) { return !o.dead; });
}
function updateTraffic(view, dt, t) {
  if (reduce || !CFG.traffic) { if (CARS.length) trafficReset(); return; }
  var R = { i0: view.imin - 14, i1: view.imax + 14, j0: view.jmin - 14, j1: view.jmax + 14 };
  popT -= dt;
  if (!lastRegion || popT <= 0 || Math.abs(R.i0 - lastRegion.i0) + Math.abs(R.j0 - lastRegion.j0) > 6) { popT = 0.5; lastRegion = R; populate(R); }
  var n = Math.ceil(dt / 0.05); for (var q = 0; q < n; q++) stepCars(dt / n, t);
}
function emitCars(view, items) {
  for (var k = 0; k < CARS.length; k++) {
    var c = CARS[k], q = c.p.at(c.s), x = q[0], y = q[1], z = q[2];
    if (x < view.imin - 1 || x > view.imax + 1 || y < view.jmin - 1 || y > view.jmax + 1) continue;
    var h = mod(Math.round(Math.atan2(q[4], q[3]) / 6.2832 * 32), 32), high = z > 1.2 || isWater(Math.floor(x), Math.floor(y));
    items.push([Math.floor(x + 0.3) + Math.floor(y + 0.3) + (high ? 0.99 + z / 200 : 0.9) + (x + y) * 1e-5, vehicleSprite(c.veh, h), (x - y) * TW / 2, (x + y) * TH / 2 - z]);
  }
}
