'use strict';
/* Suburbs and industry: how those blocks are filled and what their pieces look like. */
function fillSuburb(grid, W, H, rng) {
  var church = rng() < 0.14, shops = rng() < 0.16, x, y;
  if ((church || shops) && W >= 5 && H >= 4) {
    var par = { x: 1, y: 1, w: Math.min(W - 2, 6), h: Math.min(H - 2, 3) };
    for (x = 0; x < par.w; x++) for (y = 0; y < par.h; y++) grid[(par.y + y) * W + par.x + x] = { g: 'pave', deco: y === par.h - 1 ? 'parked' : null };
    if (church) stampPlan(grid, par.x, par.y, makePlan('church', 3, 1, 8, rng, false), 7, 0.4, rng);
    else for (x = 0; x < par.w; x++) grid[par.y * W + par.x + x] = { g: 'pave', h: 1, ins: 0.04, pal: x % 2 ? 2 : 5, win: 'win', litp: 0.8, orn: ['awning'] };
  }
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
