'use strict';
/* Suburbs and industry: how those blocks are filled and what their pieces look like. */
/* a suburb block is planned as one piece, on one of the usual patterns: a loop road off a street, a T of three cul-de-sacs, or a
   pair of cul-de-sacs. Every house stands beside a lane or a street and has a driveway down to it. */
function planSuburb(B, n, m, rng) {
  var ox = XL(n), oy = YL(m), W = XL(n + 1) - ox, H = YL(m + 1) - oy, grid = B.grid, lanes = [], bulbs = [], streets = [], sides = [];
  function free(x, y) {                                        // may a house or a lane go here
    var i = Math.floor(x), j = Math.floor(y), k = Math.floor((i - HOX) / HS), l = Math.floor((j - HOY) / HS), pr = parkRect(k, l);
    return !isWater(i, j) && !mountH(i, j) && !isForest(i, j) && !coastBand(i, j) && !besideTrack(i, j) && !corridor(i, j) && !inZone(i + 0.5, j + 0.5) && !inAirport(i, j, 2) && !(pr && i >= pr.x0 && i < pr.x1 && j >= pr.y0 && j < pr.y1);
  }
  [['h', n, m, 0], ['h', n, m + 1, 1], ['v', n, m, 2], ['v', n + 1, m, 3]].forEach(function (e) {
    var h = e[0] === 'h', kind = h ? edgeH(e[1], e[2]) : edgeV(e[1], e[2]);
    if (!kind) return;
    var bent = curveOf(e[0], e[1], e[2]), a = [XL(e[1]), YL(e[2])], b = h ? [XL(e[1] + 1), a[1]] : [a[0], YL(e[2] + 1)];
    streets.push(bent ? curveLine(e[0], e[1], e[2]) : line(a, b, 0.5));
    if (kind === 1) sides.push(e[3]);
  });

  if (sides.length && rng() < 0.9) {
    var side = sides[Math.floor(rng() * sides.length)], across = side < 2, w = across ? W : H, d = across ? H : W;
    var at = function (u, v) { return side === 0 ? [ox + u, oy + v] : side === 1 ? [ox + u, oy + H - v] : side === 2 ? [ox + v, oy + u] : [ox + W - v, oy + u]; };
    var lay = function (ctrl, closed) {                        // straight legs with rounded corners and a slight wander; stops where it cannot go on
      var pts = [ctrl[0]], k, q;
      for (k = 1; k < ctrl.length - 1; k++) {
        var p = ctrl[k], a = ctrl[k - 1], c = ctrl[k + 1], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lc = Math.hypot(c[0] - p[0], c[1] - p[1]), ra = Math.min(2.5, la / 2) / la, rc = Math.min(2.5, lc / 2) / lc;
        var s = [p[0] + (a[0] - p[0]) * ra, p[1] + (a[1] - p[1]) * ra], t = [p[0] + (c[0] - p[0]) * rc, p[1] + (c[1] - p[1]) * rc];
        pts = pts.concat(line(pts[pts.length - 1], s, 0.4).slice(1));
        for (q = 1; q <= 8; q++) { var f = q / 8, g = 1 - f; pts.push([g * g * s[0] + 2 * g * f * p[0] + f * f * t[0], g * g * s[1] + 2 * g * f * p[1] + f * f * t[1]]); }
      }
      pts = pts.concat(line(pts[pts.length - 1], ctrl[ctrl.length - 1], 0.4).slice(1));
      var amp = (rng() < 0.5 ? -1 : 1) * (0.2 + rng() * 0.25), N = pts.length - 1;
      pts = pts.map(function (p, k) {
        var a = pts[Math.max(0, k - 1)], b = pts[Math.min(N, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = amp * Math.sin(2 * Math.PI * k / N) * Math.sin(Math.PI * k / N) * 1.6;
        return [p[0] - (b[1] - a[1]) / l * o, p[1] + (b[0] - a[0]) / l * o];
      });
      var out = [];
      for (k = 0; k < pts.length; k++) { if (k > 3 && !free(pts[k][0], pts[k][1])) break; out.push(pts[k]); }
      if (out.length < 8) return null;
      lanes.push(out);
      if (!closed || out.length < pts.length) bulbs.push(out[out.length - 1]);
      return out;
    };
    var pattern = rng();
    if (pattern < 0.4 && w >= 10) {                             // a loop: in from the street, along, and back out to it
      var lo = w * 0.22, hi = w * 0.78, deep = Math.round(d * 0.6);
      lay([at(lo, 0), at(lo, deep), at(hi, deep), at(hi, 0)], true);
    } else if (pattern < 0.7 && w >= 10 && d >= 9) {            // a stem with two arms, each ending in a turning circle
      var stem = lay([at(w / 2, 0), at(w / 2, d * 0.68)]);
      if (stem) { var mid = stem[Math.floor(stem.length * 0.66)], v = d * 0.45; [w * 0.18, w * 0.82].forEach(function (u) { var end = at(u, v); lay([mid, end]); }); }
    } else {                                                    // two cul-de-sacs
      lay([at(w * 0.28, 0), at(w * 0.28, d * 0.64)]);
      lay([at(w * 0.72, 0), at(w * 0.72, d * 0.64)]);
    }
  }

  function near(x, y, list) {
    var best = { d: 99 };
    list.forEach(function (P) { for (var k = 0; k < P.length; k++) { var d = Math.hypot(P[k][0] - x, P[k][1] - y); if (d < best.d) { var a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)]; best = { d: d, p: P[k], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; } } });
    return best;
  }
  function flatPts(p) { return p.map(function (q) { return [q[0], q[1], 0]; }); }
  lanes.forEach(function (P) { B.ribs.push({ pts: flatPts(P), w: 0.72, cls: 'lane' }); });
  bulbs.forEach(function (c) { B.ribs.push({ pts: flatPts([c, c]), w: 1.9, cls: 'bulb' }); });

  /* shops or a church face the street along the top of the block, and only if there is one and no lane is in the way */
  var wantShop = rng(), x, y;
  if (wantShop < 0.25 && edgeH(n, m) && B.W >= 6 && B.H >= 5) {
    var cells = [], ok = true;
    for (x = 1; x < 6; x++) for (y = 0; y < 2; y++) cells.push([x, y]);
    cells.forEach(function (c) { var px = B.i0 + c[0] + 0.5, py = B.j0 + c[1] + 0.5; if (!free(px, py) || near(px, py, lanes).d < 1.3 || (y && near(px, py, streets).d < 1.1)) ok = false; });
    if (ok) {
      cells.forEach(function (c) { grid[c[1] * B.W + c[0]] = { g: 'pave', deco: c[1] === 0 && c[0] % 2 ? 'parked' : null }; });
      if (wantShop < 0.1) stampPlan(grid, 2, 1, makePlan('church', 3, 1, 8, rng, false), 7, 0.4, rng);
      else for (x = 1; x < 6; x++) grid[B.W + x] = { g: 'pave', h: 1, ins: 0.04, pal: x % 2 ? 2 : 5, win: 'win', litp: 0.8, orn: ['awning'] };
    }
  }

  for (x = 0; x < B.W; x++) for (y = 0; y < B.H; y++) {
    if (grid[y * B.W + x]) continue;
    var i = B.i0 + x, j = B.j0 + y, cx = i + 0.5, cy = j + 0.5, u = hash(i, j, 370), v = hash(i, j, 371), o = { g: 'grass' };
    grid[y * B.W + x] = o;
    if (!free(cx, cy)) continue;
    var la = near(cx, cy, lanes), st = near(cx, cy, streets), bd = 99, bc = null;
    bulbs.forEach(function (c) { var q = Math.hypot(c[0] - cx, c[1] - cy) - 0.95; if (q < bd) { bd = q; bc = c; } });
    if (la.d < 0.85 || bd < 0.45 || st.d < 1.1) continue;       // the verge
    var to = null, ang = 0, stop = 0;
    if (la.d <= 1.75) { to = la.p; ang = la.ang; }
    else if (bd <= 1.1) { to = bc; ang = Math.atan2(cy - bc[1], cx - bc[0]) + Math.PI / 2; }
    else if (st.d <= 1.8) { to = st.p; ang = st.ang; stop = 0.75; }
    if (to && u < 0.9) {
      var len = Math.hypot(to[0] - cx, to[1] - cy), f = (len - stop) / len;
      o.house = { h: hash(i, j, 372) < 0.3 ? 2 : 1, roof: Math.floor(v * 977) % 5, wall: Math.floor(v * 983) % 5, ang: ang + (hash(i, j, 373) - 0.5) * 0.16, dx: 0, dy: 0, chim: v < 0.5, garage: false };
      B.ribs.push({ pts: [[cx, cy, 0], [cx + (to[0] - cx) * f, cy + (to[1] - cy) * f, 0]], w: 0.2, cls: 'drive' });
    } else { greenery(o, i, j); if (Math.min(la.d, st.d) > 3) delete o.garden; }
  }
}
function greenery(o, i, j) {
  var w = hash(i, j, 377), v = hash(i, j, 371);
  if (w < 0.42) { o.deco = 'tree'; o.tv = Math.floor(v * 997) % 3; }
  else if (w < 0.48) o.garden = 'pool'; else if (w < 0.54) o.garden = 'shed';
  else if (w < 0.66) { o.deco = 'flowers'; o.uv = Math.floor(v * 991) % 5; }
  else if (w < 0.68) { o.deco = 'picnic'; o.uv = Math.floor(v * 997) % 3; }
  return o;
}
/* industry: a block is cut into yards, each given over to one kind of works */
function fillWorks(grid, W, H, rng) {
  var x, y;
  for (x = 0; x < W; x++) for (y = 0; y < H; y++) grid[y * W + x] = { g: 'yard' };
  /* a block has a trade: sheds and warehouses, a tank farm, a freight yard, a mill or (rarely) a power station, with open ground between */
  var trade = rng(), kinds = trade < 0.34 ? [0, 5, 5, 0] : trade < 0.54 ? [1, 1, 5] : trade < 0.76 ? [4, 4, 5] : trade < 0.93 ? [2, 6, 0] : [3, 1];
  for (var by = 0; by < H; by += 4) for (var bx = 0; bx < W; bx += 5) {
    var w = Math.min(4, W - bx), h = Math.min(3, H - by), kind = rng() < 0.16 ? -1 : kinds[Math.floor(rng() * kinds.length)], pal = [7, 9, 6, 3, 5][Math.floor(rng() * 5)];
    for (x = 0; x < w; x++) for (y = 0; y < h; y++) {
      var o = { g: 'yard' }, u = rng();
      if (kind < 0) o = u < 0.25 ? { g: 'grass', deco: 'tree', tv: Math.floor(rng() * 3) } : u < 0.45 ? { g: 'yard', deco: 'parked' } : o;
      else if (kind === 0) { if (y < h - 1 || h < 2) o = { g: 'yard', h: 3, ins: 0, pal: pal, win: 'band', litp: 0, top: 'saw', tc: 3, chim: x === 0 && y === 0, roof: 0 }; else o.deco = u < 0.5 ? 'lorry' : null; }
      else if (kind === 1) { if (x % 2 === 0 || u < 0.4) o.works = 'tank'; else o.deco = 'pipes'; o.tv = Math.floor(rng() * 3); }
      else if (kind === 2) { if (y === 0) o.works = 'silo'; else if (y === 1) o.deco = 'pipes'; else o.deco = u < 0.4 ? 'lorry' : 'pile'; o.tv = Math.floor(rng() * 3); }
      else if (kind === 3) { if (x === 1 && y === 1) o.works = 'cooling'; else if (x === 3 && y === 0) o.works = 'stack'; else if (u < 0.15) o.works = 'sub'; }
      else if (kind === 4) { if (y !== 1) { o.cont = []; for (var q = 0; q < 1 + Math.floor(rng() * 3); q++) o.cont.push(Math.floor(rng() * CONT.length)); } else o.deco = u < 0.35 ? 'lorry' : null; }
      else if (kind === 5) { if (y < 2) o = { g: 'yard', h: 2, ins: 0.01, pal: pal, win: 'band', litp: 0, hangar: x % 6, roof: 0 }; else o.deco = u < 0.6 ? 'lorry' : 'pile'; }
      else { o.deco = u < 0.55 ? 'pile' : u < 0.7 ? 'pipes' : null; if (x === 0 && y === 0) o.works = 'stack'; o.tv = Math.floor(rng() * 3); }
      grid[(by + y) * W + bx + x] = o;
    }
  }
}

var HOUSEW = ['#e8d8b8', '#c8785a', '#8fb0b8', '#d9b36a', '#a8b890'].map(colorSet), HOUSER = ['#8a3a24', '#3a4a58', '#4a6a4a', '#6a4a3a', '#a85a30'].map(colorSet);
function drawHouse(g, ox, oy, Pt, h, rng) {                   // a gabled house turned to any angle
  var cx = 0.5 + h.dx * 0.4, cy = 0.5 + h.dy * 0.4, L = 0.31, W = 0.2, ux = Math.cos(h.ang), uy = Math.sin(h.ang), hh = h.h * FH * 1.15, rr = FH * 1.2, wall = HOUSEW[h.wall], roof = HOUSER[h.roof];
  function at(a, b, z) { return Pt(cx + ux * a - uy * b, cy + uy * a + ux * b, z); }
  function face(x, y) { return x + y > 0; }                  // turned towards the viewer
  function shade(x, y, c) { return Math.abs(y) > Math.abs(x) ? c.left : c.right; }
  var sides = [[L, -W, L, W, ux, uy], [L, W, -L, W, -uy, ux], [-L, W, -L, -W, -ux, -uy], [-L, -W, L, -W, uy, -ux]];
  if (h.garage) { var gx = cx - ux * (L + 0.07), gy = cy - uy * (L + 0.07); box(g, ox, oy, gx - 0.08, gx + 0.08, gy - 0.08, gy + 0.08, 0, FH * 0.8, wall); }
  sides.forEach(function (f) {
    if (!face(f[4], f[5])) return;
    poly(g, [at(f[0], f[1], 0), at(f[2], f[3], 0), at(f[2], f[3], hh), at(f[0], f[1], hh)], shade(f[4], f[5], wall), true);
    for (var fl = 0; fl < h.h; fl++) [0.2, 0.62].forEach(function (t) {
      var a0 = f[0] + (f[2] - f[0]) * t, b0 = f[1] + (f[3] - f[1]) * t, a1 = f[0] + (f[2] - f[0]) * (t + 0.18), b1 = f[1] + (f[3] - f[1]) * (t + 0.18), z = fl * FH * 1.15;
      poly(g, [at(a0, b0, z + 3), at(a1, b1, z + 3), at(a1, b1, z + 8), at(a0, b0, z + 8)], rng() < 0.45 ? '#ffd98a' : '#3a2416');
    });
  });
  [1, -1].forEach(function (e) { if (face(ux * e, uy * e)) poly(g, [at(e * L, -W, hh), at(e * L, W, hh), at(e * L, 0, hh + rr)], shade(ux * e, uy * e, wall), true); });
  var near = face(-uy, ux) ? 1 : -1;
  [-near, near].forEach(function (s2) {
    poly(g, [at(-L - 0.04, s2 * (W + 0.05), hh), at(L + 0.04, s2 * (W + 0.05), hh), at(L + 0.04, 0, hh + rr), at(-L - 0.04, 0, hh + rr)], s2 === near ? roof.top : roof.left, true);
  });
  if (h.chim) { var q = [cx + ux * 0.14, cy + uy * 0.14]; box(g, ox, oy, q[0] - 0.035, q[0] + 0.035, q[1] - 0.035, q[1] + 0.035, hh + rr * 0.5, hh + rr + 6, HOUSER[0], NS); }
}
function drawGarden(g, ox, oy, Pt, kind) {
  if (kind === 'pool') { quad(g, Pt, 0.18, 0.82, 0.24, 0.76, '#d8c0a0'); quad(g, Pt, 0.24, 0.76, 0.3, 0.7, '#2cb8d0'); box(g, ox, oy, 0.1, 0.22, 0.6, 0.72, 0, 4, AMBER, NS); }
  else { box(g, ox, oy, 0.3, 0.62, 0.3, 0.56, 0, FH, WOOD); box(g, ox, oy, 0.27, 0.65, 0.27, 0.59, FH, FH * 1.25, HOUSER[1], NS); for (var k = 0; k < 6; k++) box(g, ox, oy, 0.1 + k * 0.14, 0.14 + k * 0.14, 0.86, 0.9, 0, 6, STONE_, NS); }
}
function drawWorks(g, ox, oy, Pt, info, rng) {
  var k, w = info.works, tv = info.tv | 0;
  function smoke(y, n) { var p = Pt(0.5, 0.5, y); for (var q = 0; q < n; q++) glow(g, p[0] + 5 + q * 7, p[1] - q * 7, 10 + q * 3, '222,206,190', 0.42 - q * 0.08); }
  if (w === 'tank') { var r = 0.42, h = FH * (2 + tv * 0.7), col = [WHITE, STONE_, colorSet('#b86a3a')][tv];
    prism(g, ox, oy, ngon(0.5, 0.5, r, 14, 0), 0, h, col); prism(g, ox, oy, ngon(0.5, 0.5, r + 0.02, 14, 0), h - 3, h - 1.5, DARK, { noTop: true }); cone(g, ox, oy, ngon(0.5, 0.5, r, 14, 0), [0.5, 0.5], h, h + 7, col); seg3(g, Pt, [0.82, 0.78, 0], [0.82, 0.78, h], '#f0d8a8', 1.2); }
  else if (w === 'silo') { [[0.3, 0.5], [0.72, 0.5]].forEach(function (q) { prism(g, ox, oy, ngon(q[0], q[1], 0.2, 10, 0), 0, FH * 6, STONE_); cone(g, ox, oy, ngon(q[0], q[1], 0.2, 10, 0), q, FH * 6, FH * 7, STONE_); }); box(g, ox, oy, 0.28, 0.76, 0.46, 0.54, FH * 7, FH * 7.5, DARK, NS); }
  else if (w === 'cooling') { var rs = [0.5, 0.44, 0.39, 0.36, 0.36, 0.38, 0.42]; for (k = 0; k < rs.length; k++) prism(g, ox, oy, ngon(0.5, 0.5, rs[k], 14, 0), k * FH * 1.15, (k + 1) * FH * 1.15, colorSet('#c4b4a0'), k < rs.length - 1 ? { noTop: true } : { topCol: '#3a2c22' }); smoke(rs.length * FH * 1.15 + 6, 4); }
  else if (w === 'stack') { for (k = 0; k < 9; k++) prism(g, ox, oy, ngon(0.5, 0.5, 0.15 - k * 0.006, 10, 0), k * FH * 1.3, (k + 1) * FH * 1.3, k > 5 && k % 2 ? WHITE : colorSet('#b4502e')); smoke(9 * FH * 1.3 + 5, 4); var p = Pt(0.5, 0.5, 9 * FH * 1.3); glow(g, p[0], p[1], 7, '255,70,50', 0.9); }
  else { for (k = 0; k < 6; k++) { var a = 0.14 + (k % 3) * 0.28, b = 0.22 + (k > 2 ? 0.34 : 0); box(g, ox, oy, a, a + 0.16, b, b + 0.2, 0, 10, colorSet('#8a8f94'), NS); seg3(g, Pt, [a + 0.08, b + 0.1, 10], [a + 0.08, b + 0.1, 22], '#d8c8b0', 1.4); } seg3(g, Pt, [0.2, 0.32, 22], [0.78, 0.32, 22], 'rgba(30,18,10,.8)', 0.9); seg3(g, Pt, [0.2, 0.66, 22], [0.78, 0.66, 22], 'rgba(30,18,10,.8)', 0.9); }
}
function drawYardDeco(g, ox, oy, Pt, info, i, j, rng) {
  var k, d = info.deco, tv = info.tv | 0;
  if (d === 'pile') { var col = colorSet(['#c8a060', '#3a3030', '#8a7a6a'][tv]); cone(g, ox, oy, [[0.14, 0.2], [0.82, 0.14], [0.9, 0.78], [0.2, 0.84]], [0.4 + rng() * 0.2, 0.4 + rng() * 0.2], 0, FH * (1 + rng()), col); }
  else if (d === 'pipes') { var y = 8 + tv * 2; [0.14, 0.82].forEach(function (a) { box(g, ox, oy, a, a + 0.05, 0.46, 0.54, 0, y, DARK, NS); }); box(g, ox, oy, 0, 1, 0.4, 0.46, y, y + 3, colorSet('#b86a3a'), NS); box(g, ox, oy, 0, 1, 0.52, 0.58, y, y + 3, STONE_, NS); }
  else { var c = CONT[Math.floor(rng() * CONT.length)]; for (k = 0; k < 2; k++) { var b = 0.14 + k * 0.4; box(g, ox, oy, 0.16, 0.62, b, b + 0.2, 2, 11, k ? WHITE : c, NS); box(g, ox, oy, 0.66, 0.84, b, b + 0.2, 2, 8, c, NS); box(g, ox, oy, 0.2, 0.3, b + 0.01, b + 0.21, 0, 3, DARK, NS); } }
}
