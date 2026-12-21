'use strict';
/* City layout. Avenues (2 cells wide) every P cells enclose 8x8 blocks. A block is cut into parcels by minor
   streets that run edge to edge, so every parcel is ringed by streets and every building sits on a parcel
   edge, touching one to four streets. */
var P = 10, MAXF = 64;
var bfCache = new Map(), blCache = new Map(), overrides = new Map();

function blockFeature(bi, bj) {
  var k = bi + ',' + bj, v = bfCache.get(k); if (v) return v;
  v = { t: 'land', id: 0 };
  if (vnoise(bi / 3.4, bj / 3.4, 51) > 0.69) v = { t: 'water', id: 1 };
  else {
    var M = 4, mx = Math.floor(bi / M), my = Math.floor(bj / M);
    if (hash(mx, my, 52) < 0.2) {
      var w = 1 + (hash(mx, my, 53) < 0.65 ? 1 : 0) + (hash(mx, my, 57) < 0.2 ? 1 : 0), h = 1 + (hash(mx, my, 54) < 0.65 ? 1 : 0) + (hash(mx, my, 58) < 0.2 ? 1 : 0);
      if (w === 1 && h === 1) w = 2;
      var ox = Math.floor(hash(mx, my, 55) * (M - w + 1)), oy = Math.floor(hash(mx, my, 56) * (M - h + 1));
      var lx = mod(bi, M), ly = mod(bj, M);
      if (lx >= ox && lx < ox + w && ly >= oy && ly < oy + h) v = { t: 'park', id: mx * 10007 + my + 2 };
    }
  }
  bfCache.set(k, v); return v;
}
function bigWater(bi, bj) { var n = 0; for (var a = -2; a <= 2; a++) for (var b = -2; b <= 2; b++) if (blockFeature(bi + a, bj + b).t === 'water') n++; return n >= 9; }   // a lake of real size, not a pond
function nearWater(bi, bj) { return blockFeature(bi + 1, bj).t === 'water' || blockFeature(bi - 1, bj).t === 'water' || blockFeature(bi, bj + 1).t === 'water' || blockFeature(bi, bj - 1).t === 'water'; }

/* ----- building plans: a grid of cells {h floors, caps:[{ins,fl,lamp}], fl:[{f0,f1}]} or null for open ground ----- */
function mk(w, h, fn) { var c = []; for (var x = 0; x < w; x++) { c[x] = []; for (var y = 0; y < h; y++) c[x][y] = fn(x, y) || null; } return { w: w, h: h, c: c }; }
function transpose(pl) { return mk(pl.h, pl.w, function (x, y) { return pl.c[y][x]; }); }

var THEMES = {
  slab: { min: [1, 1], variable: true,
    build: function (w, h, H, rng) { var step = rng() < 0.45 && w * h > 1; return mk(w, h, function (x, y) { return { h: step && ((x + y) % 3 === 0) ? Math.max(2, Math.round(H * 0.6)) : H }; }); } },
  courtyard: { min: [3, 3], variable: true, build: function (w, h, H) { return mk(w, h, function (x, y) { return (x === 0 || y === 0 || x === w - 1 || y === h - 1) ? { h: H } : null; }); } },
  podium: { min: [2, 2], variable: true, build: function (w, h, H, rng) {
    var tx = R(rng, 0, w - 1), ty = R(rng, 0, h - 1), pf = R(rng, 3, 5), two = w > 2 && rng() < 0.5;
    return mk(w, h, function (x, y) { if (x === tx && y === ty || two && x === Math.min(tx + 1, w - 1) && y === ty) return { h: H, caps: [{ ins: 0.2, fl: 3 }] }; return { h: pf }; }); } },
  row: { min: [2, 1], variable: true, build: function (w, h, H, rng) { var rh = R(rng, 3, 4), base = Math.floor(rng() * 4); return mk(w, h, function (x, y) { return { h: rh, row: true, pv: (base + x + y) % 4 }; }); } },
  deco: { fixed: [[3, 3]], build: function (w, h, H) {
    return mk(3, 3, function (x, y) {
      if (x === 1 && y === 1) return { h: H, caps: [{ ins: 0.12, fl: Math.round(H * 0.1) + 2 }, { ins: 0.24, fl: Math.round(H * 0.09) + 2 }, { ins: 0.38, fl: Math.round(H * 0.1) + 6, lamp: true }] };
      if (x === 1 || y === 1) return { h: Math.max(3, Math.round(H * 0.62)), caps: [{ ins: 0.16, fl: 3 }] };
      return { h: Math.max(2, Math.round(H * 0.34)) };
    }); } },
  hshape: { fixed: [[3, 3], [3, 4], [3, 5]], build: function (w, h, H) {
    var L = h;
    return mk(3, L, function (x, y) { if (x !== 1) return { h: H, caps: (y === 0 || y === L - 1) ? [{ ins: 0.2, fl: 3 }] : null }; if (y === (L >> 1)) return { h: Math.max(3, Math.round(H * 0.55)) }; return null; }); } },
  spiral: { fixed: [[3, 3], [2, 2]], build: function (w, h, H, rng) {
    var ring = w === 3 ? [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
    var s = R(rng, 0, ring.length - 1), dir = rng() < 0.5 ? 1 : -1, hs = {}, n = ring.length;
    for (var k = 0; k < n; k++) { var p = ring[mod(s + dir * k, n)]; hs[p[0] + ',' + p[1]] = Math.max(2, Math.round(H * (0.28 + 0.62 * k / (n - 0.5)))); }
    return mk(w, h, function (x, y) {
      if (w === 3 && x === 1 && y === 1) return { h: H, caps: [{ ins: 0.14, fl: Math.round(H * 0.1) + 2 }, { ins: 0.32, fl: Math.round(H * 0.12) + 5, lamp: true }] };
      var hh = hs[x + ',' + y]; return { h: hh, caps: (w === 2 && hh === Math.round(H * (0.28 + 0.62 * (n - 1) / (n - 0.5)))) ? [{ ins: 0.2, fl: 5, lamp: true }] : null };
    }); } },
  twin: { fixed: [[3, 1], [5, 1]], build: function (w, h, H) {
    var bf = Math.max(4, Math.round(H * 0.55));
    return mk(w, 1, function (x) { if (x === 0 || x === w - 1) return { h: H, caps: [{ ins: 0.14, fl: 3 }, { ins: 0.32, fl: 5, lamp: true }] }; return { h: 0, fl: [{ f0: bf, f1: bf + 3 }] }; }); } },
  empire: { fixed: [[3, 3]], build: function (w, h, H, rng) {            /* stepped setbacks under a mast, like the Empire State */
    var b = Math.max(3, Math.round(H * (0.18 + 0.1 * rng()))), m = Math.max(b + 3, Math.round(H * 0.36)), t = Math.max(m + 3, Math.round(H * 0.6)), a = Math.max(2, Math.round(H * 0.07));
    return mk(3, 3, function (x, y) {
      if (x === 1 && y === 1) return { h: t, pier: true, caps: [{ ins: 0.1, fl: a + 1 }, { ins: 0.2, fl: a }, { ins: 0.3, fl: a }, { ins: 0.4, fl: a + 1 }, { ins: 0.47, fl: Math.round(H * 0.12) + 3, lamp: true }] };
      if (x === 1 || y === 1) return { h: m, pier: true, caps: [{ ins: 0.16, fl: 3 }] };
      return { h: b };
    }); } },
  chrysler: { fixed: [[1, 1]], build: function (w, h, H) {               /* stepped deco crown with a needle */
    return mk(1, 1, function () { return { h: Math.round(H * 0.74), pier: true, caps: [{ ins: 0.1, fl: 3 }, { ins: 0.16, fl: 2 }, { ins: 0.22, fl: 2 }, { ins: 0.28, fl: 2 }, { ins: 0.34, fl: 2 }, { ins: 0.4, fl: 2 }, { ins: 0.46, fl: Math.round(H * 0.15) + 4, lamp: true }] }; }); } },
  willis: { fixed: [[3, 3]], build: function (w, h, H, rng) {            /* bundled tubes of different heights, like the Willis Tower */
    var hm = [[0.5, 0.75, 1], [0.75, 1, 0.75], [0.5, 0.5, 0.75]], fl = rng() < 0.5;
    return mk(3, 3, function (x, y) { var f = fl ? hm[y][x] : hm[x][y]; return { h: Math.max(3, Math.round(H * 0.85 * f)), caps: f === 1 ? [{ ins: 0.42, fl: 6, lamp: true }] : null }; }); } },
  taper: { fixed: [[1, 1]], build: function (w, h, H) {                  /* a shaft that narrows in many small steps, like the Hancock */
    var base = Math.round(H * 0.42), st = Math.max(2, Math.round(H * 0.5 / 7)), caps = [];
    for (var k = 0; k < 7; k++) caps.push({ ins: 0.07 + 0.05 * k, fl: st });
    caps.push({ ins: 0.46, fl: 5, lamp: true });
    return mk(1, 1, function () { return { h: base, caps: caps, pier: true }; }); } },
  slabs: { fixed: [[3, 1], [3, 2]], build: function (w, h, H) {          /* a tall slab between lower wings, like Rockefeller Center */
    return mk(3, h, function (x) {
      if (x === 1) return { h: Math.round(H * 0.7), pier: true, caps: [{ ins: 0.12, fl: 4 }, { ins: 0.26, fl: 3, lamp: true }] };
      return { h: Math.max(3, Math.round(H * 0.38)), caps: [{ ins: 0.2, fl: 2 }] };
    }); } },
  cross: { fixed: [[3, 3]], build: function (w, h, H) {
    return mk(3, 3, function (x, y) {
      if (x === 1 && y === 1) return { h: H, pier: true, caps: [{ ins: 0.14, fl: 3 }, { ins: 0.3, fl: 4, lamp: true }] };
      if (x === 1 || y === 1) return { h: Math.max(3, Math.round(H * 0.58)) };
      return null;
    }); } },
  steps: { fixed: [[3, 1], [4, 1], [3, 2]], build: function (w, h, H) {   /* a terraced ramp falling away from a tall end */
    return mk(w, h, function (x) { var f = 1 - x / w; return { h: Math.max(3, Math.round(H * 0.8 * f)), caps: x === 0 ? [{ ins: 0.2, fl: 4, lamp: true }] : null, pier: x === 0 }; }); } },
  civic: { fixed: [[3, 2]], build: function () {                         /* neoclassical hall, columns and a stepped dome */
    return mk(3, 2, function (x) { return x === 1 ? { h: 5, pier: true, caps: [{ ins: 0.12, fl: 2 }, { ins: 0.26, fl: 2 }, { ins: 0.4, fl: 3, lamp: true }] } : { h: 3, pier: true }; }); } },
  cathedral: { fixed: [[3, 2]], build: function () {                     /* gothic: twin west towers with spires, a long nave */
    return mk(3, 2, function (x, y) {
      if (y === 0 && x !== 1) return { h: 7, pier: true, pin: true, caps: [{ ins: 0.2, fl: 2 }, { ins: 0.34, fl: 3 }, { ins: 0.45, fl: 7, lamp: true }] };
      return { h: y === 0 ? 4 : 3, pier: true };
    }); } },
  crown: { fixed: [[1, 1]], build: function (w, h, H, rng) {
    var a = R(rng, 2, 4), b = R(rng, 2, 4), c = R(rng, 3, 6);
    return mk(1, 1, function () { return { h: H, caps: [{ ins: 0.12, fl: a }, { ins: 0.24, fl: b }, { ins: 0.38, fl: c, lamp: true }] }; }); } }
};
var THEME_ORDER = {
  tall: ['empire', 'chrysler', 'willis', 'hshape', 'deco', 'taper', 'slabs', 'twin', 'spiral', 'cross', 'slab', 'podium', 'courtyard', 'crown'],
  mid: ['slab', 'podium', 'courtyard', 'hshape', 'steps', 'slabs', 'crown', 'chrysler', 'deco', 'cross', 'taper', 'spiral', 'row', 'civic', 'cathedral', 'empire', 'twin'],
  low: ['row', 'slab', 'courtyard', 'podium', 'civic', 'cathedral', 'crown', 'steps'] };
var THEME_W = {
  tall: [14, 12, 10, 14, 12, 8, 8, 6, 6, 6, 6, 3, 3, 4],
  mid: [16, 14, 10, 11, 8, 8, 5, 5, 6, 6, 4, 4, 10, 4, 3, 3, 3],
  low: [30, 26, 14, 12, 5, 3, 3, 4] };

function heightFor(rng, d) { return clamp(Math.round(5 + Math.pow(d, 1.5) * 40 * (0.3 + rng() * 0.8)), 4, MAXF); }
function pickPal(rng) { return rng() < 0.05 ? 4 : Math.floor(rng() * 4); }

function makePlan(theme, w, h, H, rng, rot) {
  var T = THEMES[theme], pl;
  if (T.variable) pl = T.build(w, h, H, rng);
  else { var f = T.fixed[0]; for (var k = 0; k < T.fixed.length; k++) if (T.fixed[k][0] === w && T.fixed[k][1] === h) f = T.fixed[k]; pl = T.build(f[0], f[1], H, rng); }
  if (rot) pl = transpose(pl);
  return pl;
}

function stampPlan(grid, bx, by, plan, pal, litp, rng) {
  for (var x = 0; x < plan.w; x++) for (var y = 0; y < plan.h; y++) {
    var c = plan.c[x][y], tgt = (by + y) * grid.W + (bx + x), o;
    if (!c) o = { g: rng() < 0.5 ? 'grass' : 'pave', deco: rng() < 0.55 ? 'tree' : null };
    else {
      o = { g: 'pave', h: c.h, ins: c.row ? 0.06 : 0.03, pal: c.row ? c.pv : pal, caps: c.caps || null, fl: c.fl || null, litp: litp, win: 'win', pier: !!c.pier || (c.h >= 14 && rng() < 0.25), corn: c.h >= 6 && rng() < 0.45 };
      if (c.h >= 3 && !c.caps && rng() < 0.55) { var q = rng(); o.roof = q < 0.3 ? 1 : q < 0.5 ? 2 : (q < 0.78 && c.h <= 16) ? 4 : (c.h >= 8 ? 3 : 1); }
      else if (c.pin) o.roof = 3;
      o.orn = pickOrn(c.h, rng, !!c.row);
      if (c.row) o.roof = 9;
      else if (!c.caps && c.h >= 3) { var q2 = rng(); if (q2 < 0.2) o.roof = 5; else if (q2 < 0.3) o.roof = 6; else if (q2 < 0.38 && c.h <= 12) o.roof = 7; else if (q2 < 0.48 && c.h <= 14) o.roof = 8; }
    }
    grid[tgt] = o;
  }
}

function pickTheme(pw, ph, d, rng) {
  var tier = d > 0.6 ? 'tall' : d > 0.38 ? 'mid' : 'low', names = THEME_ORDER[tier], ws = THEME_W[tier], opts = [], tot = 0;
  for (var k = 0; k < names.length; k++) {
    var T = THEMES[names[k]], ok = false;
    if (T.variable) ok = pw >= T.min[0] && ph >= T.min[1];
    else for (var q = 0; q < T.fixed.length; q++) { var f = T.fixed[q]; if ((f[0] <= pw && f[1] <= ph) || (f[1] <= pw && f[0] <= ph)) ok = true; }
    if (ok) { opts.push([names[k], ws[k]]); tot += ws[k]; }
  }
  if (!opts.length) return 'slab';
  var r = rng() * tot;
  for (var m = 0; m < opts.length; m++) { r -= opts[m][1]; if (r <= 0) return opts[m][0]; }
  return opts[0][0];
}

/* par: parcel {x,y,w,h} in block cells. res: parcel-relative rect already taken by a park. */
function fillBuildings(grid, par, rng, d, res) {
  var occ = [], x, y, nb = par.w * par.h <= 12 ? 1 : (par.w * par.h <= 30 ? R(rng, 1, 2) : par.w * par.h <= 64 ? R(rng, 1, 4) : R(rng, 3, 6));
  for (x = 0; x < par.w; x++) { occ[x] = []; for (y = 0; y < par.h; y++) occ[x][y] = !!(res && x >= res.x && x < res.x + res.w && y >= res.y && y < res.y + res.h); }
  var litp = 0.28 + 0.4 * d + 0.12 * rng();
  for (var b = 0; b < nb; b++) {
    var theme = pickTheme(par.w, par.h, d, rng), T = THEMES[theme], w, h, rot = false, H = heightFor(rng, d), plan;
    if (T.variable) {
      var fill = b === 0 && rng() < 0.4, mw = theme === 'row' ? 6 : (theme === 'slab' ? 4 : 6);
      w = fill ? Math.min(par.w, mw) : R(rng, T.min[0], Math.min(par.w, mw)); h = fill ? Math.min(par.h, theme === 'row' ? 2 : mw) : R(rng, T.min[1], Math.min(par.h, theme === 'row' ? 2 : mw));
      if (theme === 'row' && rng() < 0.5) { var t0 = w; w = h; h = t0; if (w > par.w || h > par.h) { w = Math.min(w, par.w); h = Math.min(h, par.h); } }
      plan = makePlan(theme, w, h, H, rng, false);
    } else {
      var fx = T.fixed[R(rng, 0, T.fixed.length - 1)]; rot = rng() < 0.5;
      if (!rot && (fx[0] > par.w || fx[1] > par.h)) rot = true; else if (rot && (fx[1] > par.w || fx[0] > par.h)) rot = false;
      w = rot ? fx[1] : fx[0]; h = rot ? fx[0] : fx[1];
      if (w > par.w || h > par.h) continue;
      plan = makePlan(theme, fx[0], fx[1], H, rng, rot);
    }
    var cand = [];
    for (x = 0; x <= par.w - w; x++) for (y = 0; y <= par.h - h; y++) {
      if (!(x === 0 || y === 0 || x + w === par.w || y + h === par.h)) continue;
      var free = true;
      for (var a = 0; a < w && free; a++) for (var c = 0; c < h; c++) if (occ[x + a][y + c]) { free = false; break; }
      if (free) cand.push([x, y]);
    }
    if (!cand.length) continue;
    var pos = cand[Math.floor(rng() * cand.length)];
    for (var a2 = 0; a2 < w; a2++) for (var c2 = 0; c2 < h; c2++) occ[pos[0] + a2][pos[1] + c2] = true;
    stampPlan(grid, par.x + pos[0], par.y + pos[1], plan, pickPal(rng), litp, rng);
  }
  /* pack the rest of the parcel edge with low-rise so the street frontage is never empty */
  var fillP = 0.62 + 0.36 * d, cb = par.w * par.h >= 12 ? 1 : 0;
  for (x = 0; x < par.w; x++) for (y = 0; y < par.h; y++) {
    var ix = (par.y + y) * grid.W + (par.x + x); if (grid[ix] || occ[x][y]) continue;
    var edge = (x === 0 || y === 0 || x === par.w - 1 || y === par.h - 1), u = rng();
    if (edge && u < fillP) { var hh = R(rng, 2, 4 + Math.round(d * 5)); grid[ix] = { g: 'pave', h: hh, ins: 0.03, pal: pickPal(rng), litp: litp, win: 'win', roof: rng() < 0.5 ? 1 : (rng() < 0.3 ? 4 : 0), orn: pickOrn(hh, rng, false) }; }
    else if (edge && u < fillP + 0.05) grid[ix] = { g: 'grass', deco: 'tree', tv: Math.floor(rng() * 3) };
    else if (edge) grid[ix] = furnish(rng, 0.4);
    else if (cb > 0 && rng() < 0.06 && putCourt(grid, par, x, y, rng)) cb--;
    else grid[ix] = rng() < 0.75 ? { g: 'grass', deco: rng() < 0.7 ? 'tree' : null, tv: Math.floor(rng() * 3) } : furnish(rng, 0.3);
  }
}

function fillStadium(grid, par) {
  var w = par.w, h = par.h;
  for (var x = 0; x < w; x++) for (var y = 0; y < h; y++) {
    var r = Math.min(x, y, w - 1 - x, h - 1 - y), o, corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
    if (r === 0) { o = { g: 'pave', h: 5, ins: 0.03, pal: -1, win: 'band', litp: 0 }; if (corner) o.caps = [{ ins: 0.4, fl: 9, lamp: true }]; }
    else if (r === 1) o = { g: 'pave', h: 3, ins: 0.03, pal: -1, win: 'band', litp: 0 };
    else o = { g: 'field', stripe: (x + y) % 2 };
    grid[(par.y + y) * grid.W + (par.x + x)] = o;
  }
}
function fillPark(grid, par, rng, pond) {
  var cx = (par.w - 1) / 2, cy = (par.h - 1) / 2, cl = par.w * par.h >= 24 ? 2 : par.w * par.h >= 6 ? 1 : 0;
  for (var x = 0; x < par.w; x++) for (var y = 0; y < par.h; y++) {
    if (grid[(par.y + y) * grid.W + (par.x + x)]) continue;
    var o = { g: 'grass' };
    var path = par.w > 2 && par.h > 2 && (x === Math.round(cx) || y === Math.round(cy)) && rng() < 0.9;
    if (pond && Math.abs(x - cx) + Math.abs(y - cy) < 1.6) o = { g: 'water' };
    else if (path) o = rng() < 0.12 ? { g: 'pave', park: true, deco: 'bench', rot: x === Math.round(cx) } : { g: 'pave', park: true };
    else if (cl > 0 && rng() < 0.07 && putCourt(grid, par, x, y, rng)) { cl--; continue; }
    else if (rng() < 0.6) { o.deco = 'tree'; o.tv = Math.floor(rng() * 3); }
    grid[(par.y + y) * grid.W + (par.x + x)] = o;
  }
}
/* little furniture for paved ground: cafe tables with chairs, benches, trees */
function furnish(rng, tree) {
  var r = rng();
  if (r < 0.32) return { g: 'plaza', deco: 'cafe', rot: rng() < 0.5, uv: rng() < 0.5 ? Math.floor(rng() * 3) : -1 };
  if (r < 0.52) return { g: 'plaza', deco: 'bench', rot: rng() < 0.5 };
  if (r < 0.52 + tree) return { g: 'plaza', deco: 'tree', tv: Math.floor(rng() * 3) };
  return { g: 'plaza' };
}
/* a court is two cells long (about 30 m on a 15 m cell), so it is always placed as a pair on free ground inside the parcel */
function putCourt(grid, par, x, y, rng) {
  var rot = rng() < 0.5, kind = rng() < 0.55 ? 'tennis' : 'basket', x2 = rot ? x : x + 1, y2 = rot ? y + 1 : y;
  if (x2 >= par.w || y2 >= par.h) { rot = !rot; x2 = rot ? x : x + 1; y2 = rot ? y + 1 : y; if (x2 >= par.w || y2 >= par.h) return false; }
  var a = (par.y + y) * grid.W + par.x + x, b = (par.y + y2) * grid.W + par.x + x2;
  if (grid[a] || grid[b]) return false;
  grid[a] = { g: 'pave', court: kind, half: 0, rot: rot }; grid[b] = { g: 'pave', court: kind, half: 1, rot: rot };
  return true;
}
/* plaza: paved paths around and across, planted beds with trees in between, a fountain or monument in the middle,
   cafe tables and benches along the paths, and now and then a court */
function fillPlaza(grid, par, rng) {
  var cx = (par.w - 1) / 2, cy = (par.h - 1) / 2, mon = rng() < 0.5, big = par.w >= 3 && par.h >= 3, rx = Math.round(cx), ry = Math.round(cy), sports = par.w * par.h >= 12 ? 1 : 0;
  for (var x = 0; x < par.w; x++) for (var y = 0; y < par.h; y++) {
    if (grid[(par.y + y) * grid.W + (par.x + x)]) continue;
    var edge = (x === 0 || y === 0 || x === par.w - 1 || y === par.h - 1), path = !big || edge || x === rx || y === ry, o;
    if (big && Math.abs(x - cx) < 0.6 && Math.abs(y - cy) < 0.6) o = mon ? { g: 'plaza', h: 7, ins: 0.4, pal: 1, caps: [{ ins: 0.44, fl: 4, lamp: true }], win: 'none' } : { g: 'water', fountain: true };
    else if (path) o = furnish(rng, 0.3);
    else if (sports && rng() < 0.08 && putCourt(grid, par, x, y, rng)) { sports--; continue; }
    else o = { g: 'grass', deco: rng() < 0.75 ? 'tree' : null, tv: Math.floor(rng() * 3) };
    grid[(par.y + y) * grid.W + (par.x + x)] = o;
  }
}
function fillBeach(grid, rng) {                          // a promenade behind, then sand with umbrellas, towels, loungers, volleyball courts, a lifeguard tower and palms
  var towers = 0;
  for (var k = 0; k < 64; k++) {
    var x = k % 8, y = (k / 8) | 0, o = { g: 'sand' }, r = rng(), edge = Math.min(x, y, 7 - x, 7 - y) === 0;
    if (edge && r < 0.8) o = r < 0.2 ? { g: 'pave', promen: true, deco: 'bench', rot: rng() < 0.5 } : r < 0.45 ? { g: 'pave', promen: true, deco: 'tree', tv: Math.floor(rng() * 3) } : { g: 'pave', promen: true };
    else if (r < 0.16) { o.deco = 'umbrella'; o.uv = Math.floor(rng() * 3); }
    else if (r < 0.25) { o.deco = 'lounger'; o.rot = rng() < 0.5; o.uv = Math.floor(rng() * 3); }
    else if (r < 0.33) { o.deco = 'towel'; o.rot = rng() < 0.5; o.uv = Math.floor(rng() * 3); }
    else if (r < 0.41 && !edge) { o.deco = 'net'; o.rot = rng() < 0.5; }
    else if (r < 0.44 && towers < 2 && !edge) { o.deco = 'tower'; towers++; }
    else if (r < 0.5) { o.deco = 'tree'; o.tv = 0; }
    else if (r < 0.515) o = { g: 'sand', h: 2, ins: 0.2, pal: 3, win: 'none' };
    grid[k] = o;
  }
}
/* container port: stacks of coloured containers, gantry cranes on the quay that faces the water, warehouses */
function fillPort(grid, rng, bi, bj) {
  var side = { e: blockFeature(bi + 1, bj).t === 'water', w: blockFeature(bi - 1, bj).t === 'water', s: blockFeature(bi, bj + 1).t === 'water', n: blockFeature(bi, bj - 1).t === 'water' };
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var dirq = side.e && x === 7 ? 'e' : side.w && x === 0 ? 'w' : side.s && y === 7 ? 's' : side.n && y === 0 ? 'n' : null, o;
    if (dirq) { o = { g: 'quay' }; if ((x + y) % 3 === 0) o.crane = dirq; }
    else if (rng() < 0.1) o = { g: 'pave', h: 2, ins: 0.05, pal: 1, win: 'win', litp: 0.4 };
    else if (x % 3 !== 2 && y % 4 !== 3 && rng() < 0.88) { var n = R(rng, 1, 3); o = { g: 'quay', cont: [], flip: rng() < 0.5 }; for (var q = 0; q < n; q++) o.cont.push(Math.floor(rng() * CONT.length)); }
    else o = { g: 'quay' };
    grid[y * 8 + x] = o;
  }
}

/* ----- longer blocks. Now and then an avenue dissolves between two blocks of ordinary land and they become one block, 18 by 8 cells (or 8 by 18),
   cut by its own minor streets. Only every second avenue can dissolve, so a block never merges twice, and an avenue that carries a highway,
   metro, boulevard or subway never does. A merge along j gives way to one along i. ----- */
var mgCache = new Map();
function mergeOK(ax, a, seg) {
  var key = 'ok' + ax + a + ',' + seg, v = mgCache.get(key); if (v !== undefined) return v;
  v = false;
  if (mod(a, 2) === 0) {
    var J = ax === 'J', b0 = J ? [a - 1, seg] : [seg, a - 1], b1 = J ? [a, seg] : [seg, a];
    if (blockFeature(b0[0], b0[1]).t === 'land' && blockFeature(b1[0], b1[1]).t === 'land' && hash(a, seg, J ? 130 : 131) < 0.7 * (1.3 - district(b0[0] * P + 10, b0[1] * P + 10))) {
      if (J) v = !HJ(a) && hash(a, 0, 98) >= 0.2 && !SJ(a) && !metroJ(a, seg) && !HI(seg) && !HI(seg + 1) && !metroI(seg, a - 1) && !metroI(seg, a) && !metroI(seg + 1, a - 1) && !metroI(seg + 1, a);
      else v = !HI(a) && hash(0, a, 98) >= 0.2 && !SI(a) && !metroI(a, seg) && !HJ(seg) && !HJ(seg + 1) && !metroJ(seg, a - 1) && !metroJ(seg, a) && !metroJ(seg + 1, a - 1) && !metroJ(seg + 1, a);
    }
  }
  if (mgCache.size > 20000) mgCache.clear();
  mgCache.set(key, v); return v;
}
function mergeI(c, bi) { return mergeOK('I', c, bi); }
function mergeJ(a, bj) {
  if (!mergeOK('J', a, bj)) return false;
  var key = 'J' + a + ',' + bj, v = mgCache.get(key); if (v !== undefined) return v;
  v = true;
  for (var q = a - 1; q <= a; q++) if (mergeOK('I', mod(bj, 2) ? bj + 1 : bj, q)) v = false;
  mgCache.set(key, v); return v;
}
function mergeOf(bi, bj) {
  var a = mod(bi, 2) ? bi + 1 : bi, c = mod(bj, 2) ? bj + 1 : bj;
  if (mergeJ(a, bj)) return { ax: 'J', W: 18, H: 8, bi0: a - 1, bi1: a, bj0: bj, bj1: bj, key: 'J' + a + ',' + bj };
  if (mergeI(c, bi)) return { ax: 'I', W: 8, H: 18, bi0: bi, bi1: bi, bj0: c - 1, bj1: c, key: 'I' + c + ',' + bi };
  return null;
}
function blockLayout(bi, bj) {
  var mg = mergeOf(bi, bj), key = mg ? 'm' + mg.key : bi + ',' + bj, L = blCache.get(key); if (L) return L;
  var bw = mg ? mg.W : 8, bh = mg ? mg.H : 8, bi0 = mg ? mg.bi0 : bi, bi1 = mg ? mg.bi1 : bi, bj0 = mg ? mg.bj0 : bj, bj1 = mg ? mg.bj1 : bj;
  if (mg) { bi = bi0; bj = bj0; }
  var F = blockFeature(bi, bj), grid = new Array(bw * bh), rng = mulberry(seedOf(bi, bj, 90)), k;
  grid.W = bw; L = { grid: grid, W: bw, H: bh, i0: bi * P + 2, j0: bj * P + 2 };
  if (F.t === 'water') { for (k = 0; k < 64; k++) grid[k] = { g: 'water' }; blCache.set(key, L); return L; }
  if (F.t === 'park') { for (k = 0; k < 64; k++) grid[k] = parkCell(bi * P + 2 + (k % 8), bj * P + 2 + Math.floor(k / 8)); blCache.set(key, L); return L; }
  var d = district(L.i0 + bw / 2, L.j0 + bh / 2), parcels = [], tpl, r;
  if (!mg && nearWater(bi, bj)) {
    r = rng();
    if (r < 0.3 && bigWater(bi, bj)) { fillBeach(grid, rng); blCache.set(key, L); return L; }
    if (r < 0.52 && bigWater(bi, bj)) { fillPort(grid, rng, bi, bj); blCache.set(key, L); return L; }
  }
  r = rng();
  if (r < 0.08 + (1 - d) * 0.08) tpl = 'single';
  else if (r < 0.28) tpl = 'splitI'; else if (r < 0.44) tpl = 'splitJ'; else if (r < 0.64) tpl = 'cross';
  else if (r < 0.78) tpl = 'rowsI'; else if (r < 0.9) tpl = 'rowsJ'; else tpl = 'T';
  if (!mg && d > 0.05 && d < 0.85 && !hwRun('J', bi, bj) && !hwRun('J', bi + 1, bj) && !hwRun('I', bj, bi) && !hwRun('I', bj + 1, bi) && !metroJ(bi, bj) && !metroJ(bi + 1, bj) && !metroI(bj, bi) && !metroI(bj + 1, bi) &&
      hash(bi, 0, 98) >= 0.2 && hash(bi + 1, 0, 98) >= 0.2 && hash(0, bj, 98) >= 0.2 && hash(0, bj + 1, 98) >= 0.2 && rng() < 0.15) tpl = 'cul';
  function road(x0, y0, w, h, dir) { var al = rng() < 0.28 - 0.1 * d; for (var x = x0; x < x0 + w; x++) for (var y = y0; y < y0 + h; y++) grid[y * bw + x] = al ? { g: 'pave', road: dir, minor: true, alley: true } : { g: 'minor', road: dir, minor: true }; }
  var ki = R(rng, 2, 5), kj = R(rng, 2, 5);
  if (mg) {                                                         // a long block: u runs along its length, v across it
    var isJ = mg.ax === 'J', Lu = isJ ? bw : bh, Lv = isJ ? bh : bw, dX = isJ ? 'j' : 'i', dL = isJ ? 'i' : 'j';
    var rc = function (u0, v0, lu, lv) { return isJ ? { x: u0, y: v0, w: lu, h: lv } : { x: v0, y: u0, w: lv, h: lu }; };
    var rd = function (u0, v0, lu, lv, dir) { var q = rc(u0, v0, lu, lv); road(q.x, q.y, q.w, q.h, dir); };
    var rr = rng();
    if (rr < 0.2) parcels.push(rc(0, 0, Lu, Lv));
    else if (rr < 0.55) { var ku = R(rng, 6, Lu - 7); rd(ku, 0, 1, Lv, dX); parcels.push(rc(0, 0, ku, Lv), rc(ku + 1, 0, Lu - 1 - ku, Lv)); }
    else if (rr < 0.75) { rd(5, 0, 1, Lv, dX); rd(12, 0, 1, Lv, dX); parcels.push(rc(0, 0, 5, Lv), rc(6, 0, 6, Lv), rc(13, 0, 5, Lv)); }
    else if (rr < 0.9) { var kv = R(rng, 2, 5); rd(0, kv, Lu, 1, dL); parcels.push(rc(0, 0, Lu, kv), rc(0, kv + 1, Lu, Lv - 1 - kv)); }
    else { var ku2 = R(rng, 6, Lu - 7), kv2 = R(rng, 3, 4); rd(ku2, 0, 1, Lv, dX); rd(0, kv2, Lu, 1, dL); parcels.push(rc(0, 0, ku2, kv2), rc(ku2 + 1, 0, Lu - 1 - ku2, kv2), rc(0, kv2 + 1, ku2, Lv - 1 - kv2), rc(ku2 + 1, kv2 + 1, Lu - 1 - ku2, Lv - 1 - kv2)); }
  }
  else if (tpl === 'cul') {                                        // a dead-end street with a turning circle and a tree in the middle; houses all around it
    var side = Math.floor(rng() * 4), len = R(rng, 2, 4), kc = R(rng, 3, 4), dr = side < 2 ? 'j' : 'i';
    var Tc = function (x, y) { return side === 0 ? [x, y] : side === 1 ? [x, 8 - y] : side === 2 ? [y, x] : [8 - y, x]; };
    var put = function (x, y, c) { var q = Tc(x + 0.5, y + 0.5); grid[Math.floor(q[1]) * 8 + Math.floor(q[0])] = c; };
    var bc = Tc(kc + 0.5, len + 1.5);
    var culD = { bi: bi, bj: bj, side: side, len: len, kc: kc };
    for (var yy = 0; yy < len; yy++) put(kc, yy, { g: 'minor', road: dr, minor: true, cul: culD });
    for (var bx = 0; bx < 3; bx++) for (var by = 0; by < 3; by++) {
      var qc = Tc(kc - 1 + bx + 0.5, len + by + 0.5), cx0 = Math.floor(qc[0]), cy0 = Math.floor(qc[1]), lcx = bc[0] - cx0, lcy = bc[1] - cy0;
      put(kc - 1 + bx, len + by, { g: 'minor', road: dr, minor: true, cul: culD, cds: { cx: lcx, cy: lcy }, walks: [], trees: (bx === 1 && by === 1) ? [[lcx, lcy]] : null });
    }
    var rects = [[0, 0, kc, len], [kc + 1, 0, 7 - kc, len], [0, len, kc - 1, 8 - len], [kc + 2, len, 6 - kc, 8 - len], [kc - 1, len + 3, 3, 5 - len]];
    rects.forEach(function (q) {
      if (q[2] <= 0 || q[3] <= 0) return;
      var a0 = Tc(q[0], q[1]), a1 = Tc(q[0] + q[2], q[1] + q[3]);
      parcels.push({ x: Math.min(a0[0], a1[0]), y: Math.min(a0[1], a1[1]), w: Math.abs(a1[0] - a0[0]), h: Math.abs(a1[1] - a0[1]) });
    });
  }
  else if (tpl === 'single') parcels.push({ x: 0, y: 0, w: 8, h: 8 });
  else if (tpl === 'splitI') { road(ki, 0, 1, 8, 'j'); parcels.push({ x: 0, y: 0, w: ki, h: 8 }, { x: ki + 1, y: 0, w: 7 - ki, h: 8 }); }
  else if (tpl === 'splitJ') { road(0, kj, 8, 1, 'i'); parcels.push({ x: 0, y: 0, w: 8, h: kj }, { x: 0, y: kj + 1, w: 8, h: 7 - kj }); }
  else if (tpl === 'cross') { ki = R(rng, 3, 4); kj = R(rng, 3, 4); road(ki, 0, 1, 8, 'j'); road(0, kj, 8, 1, 'i'); parcels.push({ x: 0, y: 0, w: ki, h: kj }, { x: ki + 1, y: 0, w: 7 - ki, h: kj }, { x: 0, y: kj + 1, w: ki, h: 7 - kj }, { x: ki + 1, y: kj + 1, w: 7 - ki, h: 7 - kj }); }
  else if (tpl === 'rowsI') { road(2, 0, 1, 8, 'j'); road(5, 0, 1, 8, 'j'); parcels.push({ x: 0, y: 0, w: 2, h: 8 }, { x: 3, y: 0, w: 2, h: 8 }, { x: 6, y: 0, w: 2, h: 8 }); }
  else if (tpl === 'rowsJ') { road(0, 2, 8, 1, 'i'); road(0, 5, 8, 1, 'i'); parcels.push({ x: 0, y: 0, w: 8, h: 2 }, { x: 0, y: 3, w: 8, h: 2 }, { x: 0, y: 6, w: 8, h: 2 }); }
  else { road(ki, 0, 1, 8, 'j'); var left = rng() < 0.5; parcels.push(left ? { x: 0, y: 0, w: ki, h: 8 } : { x: ki + 1, y: 0, w: 7 - ki, h: 8 });
    var sx = left ? ki + 1 : 0, sw = left ? 7 - ki : ki; road(sx, kj, sw, 1, 'i'); parcels.push({ x: sx, y: 0, w: sw, h: kj }, { x: sx, y: kj + 1, w: sw, h: 7 - kj }); }
  var hwL = hwRun('J', bi0, bj0) || hwRun('J', bi0, bj1), hwR = hwRun('J', bi1 + 1, bj0) || hwRun('J', bi1 + 1, bj1), hwT = hwRun('I', bj0, bi0) || hwRun('I', bj0, bi1), hwB = hwRun('I', bj1 + 1, bi0) || hwRun('I', bj1 + 1, bi1);
  var mtL = metroJ(bi0, bj0) || metroJ(bi0, bj1), mtR = metroJ(bi1 + 1, bj0) || metroJ(bi1 + 1, bj1), mtT = metroI(bj0, bi0) || metroI(bj0, bi1), mtB = metroI(bj1 + 1, bi0) || metroI(bj1 + 1, bi1);
  var bvL = hash(bi0, 0, 98) < 0.2, bvR = hash(bi1 + 1, 0, 98) < 0.2, bvT = hash(0, bj0, 98) < 0.2, bvB = hash(0, bj1 + 1, 98) < 0.2;
  var iL = hwL ? 2 : (bvL || mtL) ? 1 : 0, iR = hwR ? 2 : (bvR || mtR) ? 1 : 0, iT = hwT ? 2 : (bvT || mtT) ? 1 : 0, iB = hwB ? 2 : (bvB || mtB) ? 1 : 0;
  if (iL || iR || iT || iB) {                                        // a strip beside the avenue is kept clear: service road and verge (highway), promenade (boulevard), verge (metro)
    var np = [];
    parcels.forEach(function (q) { var x0 = Math.max(q.x, iL), x1 = Math.min(q.x + q.w, bw - iR), y0 = Math.max(q.y, iT), y1 = Math.min(q.y + q.h, bh - iB); if (x1 > x0 && y1 > y0) np.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); });
    parcels = np;
  }
  for (var p = 0; p < parcels.length; p++) {
    var par = parcels[p], area = par.w * par.h, big = par.w >= 7 && par.h >= 7, u = rng();
    if (big && d > 0.15 && d < 0.75 && u < 0.025) fillStadium(grid, par);
    else if (u < (big ? 0.26 : 0.09)) fillPark(grid, par, rng, area > 20 && rng() < 0.4);
    else if (u < (big ? 0.34 : 0.15)) fillPlaza(grid, par, rng);
    else {
      var res = null;
      if (par.w >= 3 && par.h >= 3 && rng() < 0.24) {       /* a park tucked into a corner of the parcel, any size */
        var pw = R(rng, 1, Math.min(4, par.w - 1)), ph = R(rng, 1, Math.min(4, par.h - 1));
        res = { x: rng() < 0.5 ? 0 : par.w - pw, y: rng() < 0.5 ? 0 : par.h - ph, w: pw, h: ph };
        fillPark(grid, { x: par.x + res.x, y: par.y + res.y, w: pw, h: ph }, rng, pw * ph >= 9 && rng() < 0.4);
      }
      fillBuildings(grid, par, rng, d, res);
    }
  }
  if (iL || iR || iT || iB) {
    var svc = function (x, y, dir) { grid[y * bw + x] = { g: 'minor', road: dir, minor: true, svc: true }; };
    var verge = function (x, y) { grid[y * bw + x] = { g: 'grass', deco: hash(L.i0 + x, L.j0 + y, 106) < 0.55 ? 'tree' : null, tv: Math.floor(hash(L.i0 + x, L.j0 + y, 107) * 3) }; };
    var prom = function (x, y, dir) { var n = dir === 'j' ? y : x; grid[y * bw + x] = n % 2 === 0 ? { g: 'pave', promen: true, deco: 'tree', tv: n % 3 } : { g: 'pave', promen: true, deco: n % 4 === 1 ? 'bench' : null, rot: dir === 'j' }; };
    var side = function (hw, bv, x0, y0, dx, dy, dir, k) {          // paint outward from the avenue, one cell per step
      var x = x0 + (dx ? 0 : k), y = y0 + (dy ? 0 : k);
      if (hw) { svc(x, y, dir); verge(x + dx, y + dy); } else if (bv) prom(x, y, dir); else verge(x, y);
    };
    for (k = 0; k < bh; k++) { if (iL) side(hwL, bvL, 0, 0, 1, 0, 'j', k); if (iR) side(hwR, bvR, bw - 1, 0, -1, 0, 'j', k); }
    for (k = 0; k < bw; k++) { if (iT) side(hwT, bvT, 0, 0, 0, 1, 'i', k); if (iB) side(hwB, bvB, 0, bh - 1, 0, -1, 'i', k); }
    for (k = 0; k < bw * bh; k++) {                                  // beyond the verge of a highway: low sheds, supermarkets and car parks
      var gx2 = k % bw, gy2 = Math.floor(k / bw), dist = Math.min(hwL ? gx2 : 99, hwR ? bw - 1 - gx2 : 99, hwT ? gy2 : 99, hwB ? bh - 1 - gy2 : 99), cc = grid[k];
      if (dist < 2 || dist > 4 || !cc) continue;
      if (cc.h) { var cp2 = {}; for (var k2 in cc) cp2[k2] = cc[k2]; cp2.h = Math.min(cc.h, 2 + (k % 2)); cp2.caps = null; cp2.fl = null; cp2.roof = (k % 3 === 0) ? 5 : 1; cp2.pier = false; cp2.win = 'band'; cp2.orn = null; grid[k] = cp2; }
      else if (dist <= 3 && hash(L.i0 + gx2, L.j0 + gy2, 108) < 0.5) grid[k] = { g: 'pave', lot: true };
    }
  }
  if (!mg) interchangeLawns(grid, bi, bj);
  /* keep the frontage along a metro avenue low so the viaduct and its trains stay in view */
  if (mtL || mtR || mtT || mtB) for (k = 0; k < bw * bh; k++) {
    var gc = grid[k], gx = k % bw, gy = Math.floor(k / bw);
    if (!gc || !gc.h || gc.pal === -1) continue;
    if ((mtL && gx <= 1) || (mtR && gx >= bw - 2) || (mtT && gy <= 1) || (mtB && gy >= bh - 2)) { var cp = {}; for (var kk in gc) cp[kk] = gc[kk]; cp.h = Math.min(gc.h, 3 + (k % 3)); cp.caps = null; cp.fl = null; cp.roof = 1; grid[k] = cp; }
  }
  blCache.set(key, L); return L;
}

function parkCell(i, j) {
  var h = hash(i, j, 71), o = { g: 'grass' };
  if (vnoise(i / 4.5, j / 4.5, 72) > 0.7) return { g: 'water' };
  if ((mod(i, 7) === 0 || mod(j, 7) === 0) && hash(i, j, 73) > 0.2) return { g: 'pave', park: true };
  if (h < 0.64) { o.deco = 'tree'; o.tv = Math.floor(hash(i, j, 74) * 3); }
  return o;
}

/* ----- avenues ----- */
function streetBlocks(i, j) {
  var li = mod(i, P), lj = mod(j, P), bi = Math.floor(i / P), bj = Math.floor(j / P);
  if (li < 2 && lj < 2) return [blockFeature(bi, bj), blockFeature(bi - 1, bj), blockFeature(bi, bj - 1), blockFeature(bi - 1, bj - 1)];
  if (li < 2) return [blockFeature(bi - 1, bj), blockFeature(bi, bj)];
  return [blockFeature(bi, bj - 1), blockFeature(bi, bj)];
}
function roadKind(i, j) {                                    // 'road' | 'park' | 'water' for an avenue cell
  var s = streetBlocks(i, j), allW = true, allP = true;
  for (var k = 0; k < s.length; k++) { if (s[k].t !== 'water') allW = false; if (s[k].t !== 'park' || s[k].id !== s[0].id) allP = false; }
  return allW ? 'water' : allP ? 'park' : 'road';
}
/* ----- bridges. An avenue that runs into a lake and comes out the other side (at most four blocks across) becomes a bridge.
   The kind follows the span: beam or truss when short, through arch, cable-stayed or suspension when long. Every avenue cell
   over water carries the run it belongs to, so the deck is continuous. ----- */
var BR_HD = 5.2 * FH, brCache = new Map();            // the deck stands high enough for ships to pass under
function deckH(B, u) {                                  // deck height along the bridge: a ramp up from each shore, flat between
  if (u <= 0 || u >= B.N) return 0;
  var e = Math.min(u, B.N - u) / B.R;
  return e >= 1 ? BR_HD : BR_HD * e * e * (3 - 2 * e);
}
function bridgeLift(info, kind, pos) { var B = kind === 'j' ? info.bridge.J : info.bridge.I; return B ? deckH(B, pos - B.start) : 0; }
function wetSeg(ax, a, seg) { return ax === 'J' ? roadKind(a * P, seg * P + 5) === 'water' : roadKind(seg * P + 5, a * P) === 'water'; }
function bridgeRun(ax, a, seg) {
  var key = ax + a + ',' + seg, v = brCache.get(key); if (v !== undefined) return v;
  var s0 = seg, s1 = seg, q;
  while (s0 > seg - 6 && wetSeg(ax, a, s0 - 1)) s0--;
  while (s1 < seg + 6 && wetSeg(ax, a, s1 + 1)) s1++;
  v = null;
  var L = s1 - s0 + 1;
  /* only across a large lake (two blocks or more of open water), and only on every third avenue */
  if (L >= 2 && s1 - s0 < 4 && mod(a + Math.floor(hash(0, 0, 97) * 3), 3) === 0 && bigWater(ax === 'J' ? a : s0 + (L >> 1), ax === 'J' ? s0 + (L >> 1) : a) && hash(a, s0, ax === 'J' ? 91 : 92) < 0.85) {
    var h = hash(a, s0, 93), type;
    if (L === 2) type = h < 0.15 ? 'beam' : h < 0.45 ? 'truss' : h < 0.75 ? 'arch' : 'stay';
    else if (L === 3) type = h < 0.15 ? 'truss' : h < 0.4 ? 'arch' : h < 0.7 ? 'stay' : 'susp';
    else type = h < 0.4 ? 'stay' : 'susp';
    var N = L * P - 2;
    v = { type: type, start: s0 * P + 2, N: N, R: Math.min(5, Math.floor(N / 3)), ax: ax, a: a };
  }
  if (v && ax === 'I') for (var xa = s0; xa <= s1 + 1 && v; xa++) if (bridgeRun('J', xa, a - 1) || bridgeRun('J', xa, a)) v = null;   // bridges do not cross each other
  if (brCache.size > 4000) brCache.clear();
  for (q = s0; q <= s1; q++) brCache.set(ax + a + ',' + q, v);
  return v;
}
function bridgeAt(i, j) {
  var li = mod(i, P), lj = mod(j, P), bi = Math.floor(i / P), bj = Math.floor(j / P), bJ = li < 2 ? bridgeRun('J', bi, bj) : null, bI = lj < 2 ? bridgeRun('I', bj, bi) : null;
  if (!bJ && !bI) return null;
  var road = bJ && bI ? 'x' : bJ ? 'j' : 'i';
  return { g: 'water', road: road, major: true, side: road === 'x' ? 0 : (road === 'j' ? li : lj), bridge: { J: bJ, I: bI } };
}
/* ----- highways. A few avenues carry an elevated expressway over the street (J ones lower, I ones higher so they can cross).
   A run needs three dry segments; its deck ramps down to the street at both ends. At an interchange the deck stays up and
   ramp structures, built in the block corners beside it, bring traffic down to the cross street (a diamond) or round a loop
   to the other highway (a cloverleaf). ----- */
var HWH = 4.4 * FH, HWH2 = HWH + 3.2 * FH, HW_RAMP = 7, hwCache = new Map();
function HJ(a) { return hash(a, 0, 96) < 0.1; }
function HI(c) { return hash(0, c, 96) < 0.1; }
function hwSegOK(ax, a, seg) { return ax === 'J' ? dry(a * P, seg * P + 5) && dry(a * P, seg * P) && dry(a * P, (seg + 1) * P) : dry(seg * P + 5, a * P) && dry(seg * P, a * P) && dry((seg + 1) * P, a * P); }
function hwCrossesI(a, s0, s1) { for (var c = s0; c <= s1 + 1; c++) if (HI(c) && (hwRun('I', c, a) || hwRun('I', c, a - 1))) return true; return false; }
function hwRun(ax, a, seg) {
  var key = ax + a + ',' + seg, v = hwCache.get(key); if (v !== undefined) return v;
  v = null;
  if ((ax === 'J' ? HJ(a) : HI(a)) && hwSegOK(ax, a, seg)) {
    var s0 = seg, s1 = seg, q;
    while (s0 > seg - 14 && hwSegOK(ax, a, s0 - 1)) s0--;
    while (s1 < seg + 14 && hwSegOK(ax, a, s1 + 1)) s1++;
    if (s1 - s0 >= 2) {
      v = { ax: ax, a: a, s0: s0, s1: s1, len: (s1 - s0 + 1) * P + 2, H: ax === 'J' ? HWH : HWH2, mode: 'raised' };
      if (ax === 'J' && hash(a, s0, 95) < 0.45 && !hwCrossesI(a, s0, s1)) { v.mode = 'sunk'; v.H = -3.6 * FH; }   // like the cut-and-cover expressways of US cities
      for (q = s0; q <= s1; q++) hwCache.set(ax + a + ',' + q, v);
    }
  }
  if (hwCache.size > 6000) hwCache.clear();
  hwCache.set(key, v); return v;
}
function hwHeight(run, u) {                                // deck height u cells along the run: ramps down to the street at both ends
  if (u <= 0 || u >= run.len) return 0;
  var e = Math.min(u, run.len - u) / HW_RAMP;
  return e >= 1 ? run.H : run.H * e * e * (3 - 2 * e);
}
function hwInfo(i, j) {
  var li = mod(i, P), lj = mod(j, P), bi = Math.floor(i / P), bj = Math.floor(j / P), out = null, r;
  if (li < 2) { r = hwRun('J', bi, bj) || (lj < 2 ? hwRun('J', bi, bj - 1) : null); if (r) { out = out || {}; out.J = { run: r, lane: li, u0: j - r.s0 * P }; } }
  if (lj < 2) { r = hwRun('I', bj, bi) || (li < 2 ? hwRun('I', bj, bi - 1) : null); if (r) { out = out || {}; out.I = { run: r, lane: lj, u0: i - r.s0 * P }; } }
  return out;
}
/* ramp structures: a cell holds strips, each running from one edge to another (a straight run or a quarter turn), with a height at each end.
   Local coordinates: p is the distance from the highway, q the distance from the cross street; the edges are H (toward the highway), h (away), C (toward the cross street), c (away). */
/* ----- interchanges. Every ramp is a free path laid out in cell units around the crossing and cut into the cells it passes through.
   A diamond (highway with an avenue, every third crossing at most) has one ramp in each corner: it climbs beside the highway in the
   green verge and then slides sideways over three cells into the deck, so it joins as a proper merge lane. Where two highways cross
   there is a cloverleaf: a loop in each quarter and a direct ramp for the right turns. ----- */
var ichKindCache = new Map(), ichCache = new Map(), RAMP_W = 0.6;
function ichgKind(A, C) {
  var key = A + ',' + C, v = ichKindCache.get(key); if (v !== undefined) return v;
  v = null;
  var rj = hwRun('J', A, C - 1), ri = hwRun('I', C, A - 1), hj = rj && rj === hwRun('J', A, C), hi = ri && ri === hwRun('I', C, A);
  if ((hj || hi) && blockFeature(A - 1, C - 1).t === 'land' && blockFeature(A, C - 1).t === 'land' && blockFeature(A - 1, C).t === 'land' && blockFeature(A, C).t === 'land') {
    if (hj && hi) v = 'clover';
    else { var run = hj ? rj : ri; if (run.mode !== 'sunk') { var idx = hj ? C - run.s0 : A - run.s0; if (mod(idx + Math.floor(hash(run.a, run.s0, 94) * 3), 3) === 0) v = 'diamond'; } }
  }
  if (ichKindCache.size > 4000) ichKindCache.clear();
  ichKindCache.set(key, v); return v;
}
function bez(p0, p1, p2, p3, n) { var o = []; for (var k = 0; k <= n; k++) { var t = k / n, u = 1 - t; o.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); } return o; }
function resamplePath(pts, step) {
  var out = [pts[0]], acc = 0, k;
  for (k = 1; k < pts.length; k++) {
    var a = out[out.length - 1], b = pts[k], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (d >= step) { var f = step / d; a = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; out.push(a); d = Math.hypot(b[0] - a[0], b[1] - a[1]); }
  }
  out.push(pts[pts.length - 1]); return out;
}
function withHeights(xy, h0, h1, keep) {                       // heights rise smoothly along the path, from h0 at the start to h1 at the end
  var L = 0, d = [0], k; for (k = 1; k < xy.length; k++) { L += Math.hypot(xy[k][0] - xy[k - 1][0], xy[k][1] - xy[k - 1][1]); d.push(L); }
  return xy.map(function (p, n) { var f = d[n] / (L || 1); if (keep) f = Math.min(1, f / keep); return [p[0], p[1], h0 + (h1 - h0) * f]; });
}
function rotQ(p, k) { var x = p[0], y = p[1]; for (var q = 0; q < k; q++) { var t = x; x = -y; y = t; } return [x, y]; }
function ichgPaths(A, C) {
  var key = A + ',' + C, v = ichCache.get(key); if (v) return v;
  var kind = ichgKind(A, C), Ox = A * P + 1, Oy = C * P + 1, paths = [], sx, sy, k, n, merge = null;
  if (kind === 'diamond') {
    var rj = hwRun('J', A, C - 1), J = rj && rj === hwRun('J', A, C), run = J ? rj : hwRun('I', C, A), H = run.H, st = 0.15, W = RAMP_W, mg = [];
    /* A ramp, seen from the avenue outwards (s is the distance from the crossing): it climbs in the verge, slides in beside the deck, runs along the outer lane as
       a parallel acceleration lane, and tapers away into that lane; the deck's edge barrier opens along the parallel stretch. Cars carry on along the lane. */
    for (sx = -1; sx <= 1; sx += 2) for (sy = -1; sy <= 1; sy += 2) {
      var xy = [], nr = 0, s, e;
      for (s = 1; s <= 12.4; s += st) {
        var x, w = W, h = H * smooth(clamp((s - 1) / 3.4, 0, 1));
        if (s < 4.4) x = 2.5; else if (s < 6.8) { e = smooth((s - 4.4) / 2.4); x = 2.5 + (1 + W / 2 - 2.5) * e; } else if (s < 8.6) x = 1 + W / 2;
        else if (s < 10.6) { e = smooth((s - 8.6) / 2); w = W * (1 - e); x = 1 + w / 2; } else { e = smooth(clamp((s - 10.6) / 1.8, 0, 1)); x = 1 - 0.22 * e; w = 0; }
        if (s <= 10.6) nr++;
        if (s >= 6.8 && s <= 10.6) mg.push(J ? ck(Math.floor(Ox + sx * 0.5 - (sx > 0 ? 0 : 0)), Math.floor(Oy + sy * s)) : ck(Math.floor(Ox + sy * s), Math.floor(Oy + sx * 0.5)));
        xy.push(J ? [Ox + sx * x, Oy + sy * s, h, w] : [Ox + sy * s, Oy + sx * x, h, w]);
      }
      paths.push({ pts: xy, nr: nr, fwd: sx * sy < 0 ? 1 : -1, w: W });
    }
    merge = new Set(mg);
  } else if (kind === 'clover') {
    var H1 = HWH, H2 = HWH2;
    for (k = 0; k < 4; k++) {
      var hin = k % 2 ? H2 : H1, hout = k % 2 ? H1 : H2, r = 1.5, cc = [-3.9, -3.7];
      var A0 = [-1, -1.6], E = [cc[0] + r, cc[1]], seg = bez(A0, [-1, -2.8], [E[0], E[1] + 1.4], E, 14);
      for (n = 1; n <= 36; n++) { var th = -(n / 36) * 1.5 * Math.PI; seg.push([cc[0] + r * Math.cos(th), cc[1] + r * Math.sin(th)]); }
      var Nn = seg[seg.length - 1], M = [-1.1, -1.0];
      seg = seg.concat(bez(Nn, [Nn[0] + 1.3, Nn[1]], [M[0] - 1.0, M[1] - 0.2], M, 12).slice(1));
      seg = resamplePath(seg.map(function (p) { return rotQ(p, k); }), 0.12);
      paths.push({ pts: withHeights(seg.map(function (p) { return [Ox + p[0], Oy + p[1]]; }), hin, hout), fwd: 1, w: RAMP_W });
      var out = bez([-1, 5.2], [-1, 2.6], [-2.2, 1.0], [-4.6, 1.0], 20);
      out = resamplePath(out.map(function (p) { return rotQ(p, k); }), 0.12);
      paths.push({ pts: withHeights(out.map(function (p) { return [Ox + p[0], Oy + p[1]]; }), hin, hout), fwd: 1, w: RAMP_W });
    }
  }
  paths.forEach(function (p) { var L = 0; for (var q = 1; q < p.pts.length; q++) L += Math.hypot(p.pts[q][0] - p.pts[q - 1][0], p.pts[q][1] - p.pts[q - 1][1]); p.len = L; });
  var cells = new Map();                                        // the pieces of path that fall in each cell, with one sample of overlap so neighbours join
  paths.forEach(function (path) {
    var pts = path.pts, piece = null, curKey = null, q;
    for (q = 0; q < pts.length; q++) {
      var kk = ck(Math.floor(pts[q][0]), Math.floor(pts[q][1]));
      if (kk !== curKey) {
        if (piece) piece.idx.push(q);
        curKey = kk; var cell = cells.get(kk); if (!cell) { cell = { list: [] }; cells.set(kk, cell); }
        piece = { path: path, idx: q > 0 ? [q - 1, q] : [q] }; cell.list.push(piece);
      } else piece.idx.push(q);
    }
  });
  v = { kind: kind, paths: paths, cells: cells, merge: merge }; ichCache.set(key, v); if (ichCache.size > 400) ichCache.clear();
  return v;
}
function rampAt(i, j) {
  var bi = Math.floor(i / P), bj = Math.floor(j / P), out = null;
  for (var A = bi - 1; A <= bi + 2; A++) for (var C = bj - 1; C <= bj + 2; C++) {
    if (!ichgKind(A, C)) continue;
    var c = ichgPaths(A, C).cells.get(ck(i, j)); if (!c) continue;
    out = out || [];
    c.list.forEach(function (pc) { var f = pc.idx, a = Math.max(0, f[0] - 1), b = Math.min(pc.path.pts.length - 1, f[f.length - 1] + 1), pts = []; var nr = pc.path.nr || 1e9; for (var q = a; q <= b; q++) if (q < nr) pts.push([pc.path.pts[q][0] - i, pc.path.pts[q][1] - j, pc.path.pts[q][2], pc.path.pts[q][3]]); out.push({ pts: pts, w: pc.path.w, path: pc.path }); });
  }
  return out;
}
function interchangeLawns(grid, bi, bj) {                       // a cloverleaf takes the whole corner: lawn and trees beneath the loops
  for (var A = bi; A <= bi + 1; A++) for (var C = bj; C <= bj + 1; C++) {
    if (ichgKind(A, C) !== 'clover') continue;
    var x0 = A === bi ? 0 : 2, x1 = A === bi ? 5 : 7, y0 = C === bj ? 0 : 2, y1 = C === bj ? 5 : 7;
    for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) { var c = grid[y * 8 + x]; if (c && c.svc) continue; grid[y * 8 + x] = { g: 'grass', deco: (x + y) % 3 === 0 ? 'tree' : null, tv: (x * 2 + y) % 3 }; }
  }
}

/* ----- subway: lines run under some avenues; every station has entrance kiosks on the pavement just off its crossing ----- */
function SJ(a) { return hash(a, 0, 100) < 0.14; }
function SI(c) { return hash(0, c, 100) < 0.14; }
function subStation(ax, a, C) { return (ax === 'J' ? SJ(a) : SI(a)) && hash(a, C, ax === 'J' ? 101 : 102) < 0.6 && (ax === 'J' ? dry(a * P, C * P) : dry(C * P, a * P)); }
function subAt(i, j, li, lj, bi, bj) {                       // an entrance on the outer kerb, two cells off the crossing, alternating sides
  var r = null;
  if (li < 2 && lj >= 2) { if (lj === 2 && li === 0 && subStation('J', bi, bj)) r = { kind: 'j', c: 0.08 }; else if (lj === 9 && li === 1 && subStation('J', bi, bj + 1)) r = { kind: 'j', c: 0.92 }; }
  if (!r && lj < 2 && li >= 2) { if (li === 2 && lj === 0 && subStation('I', bj, bi)) r = { kind: 'i', c: 0.08 }; else if (li === 9 && lj === 1 && subStation('I', bj, bi + 1)) r = { kind: 'i', c: 0.92 }; }
  return r;
}
function dry(i, j) { var s = streetBlocks(i, j); for (var k = 0; k < s.length; k++) if (s[k].t === 'water') return false; return true; }

function mergeAt(i, j) {
  var bi = Math.floor(i / P), bj = Math.floor(j / P), key = ck(i, j);
  for (var A = bi - 1; A <= bi + 2; A++) for (var C = bj - 1; C <= bj + 2; C++) if (ichgKind(A, C) === 'diamond' && ichgPaths(A, C).merge.has(key)) return true;
  return false;
}
function computeInfo(i, j) {
  var ov = overrides.get(i + ',' + j);
  if (ov) return ov;
  var o = computeInfo0(i, j), rp = rampAt(i, j), hm = o.hw && mergeAt(i, j);
  return rp || hm ? Object.assign({}, o, rp ? { rp: rp } : {}, hm ? { hwm: true } : {}) : o;
}
function armRoad(i, j) { return !!cellInfo(i, j).road; }
function endsInWater(i, j, axis) {                       // the road runs into open water within two cells, with no bridge to carry it on
  for (var d = 1; d <= 2; d++) for (var sg = -1; sg <= 1; sg += 2) {
    var a = axis === 'j' ? i : i + sg * d, b = axis === 'j' ? j + sg * d : j;
    if (roadKind(a, b) === 'water' && !bridgeAt(a, b)) return true;
  }
  return false;
}
function computeInfo0(i, j) {
  var li = mod(i, P), lj = mod(j, P), bi = Math.floor(i / P), bj = Math.floor(j / P);
  if ((li < 2) !== (lj < 2)) {                                  // a stretch of avenue that has dissolved into a long block
    var dsv = li < 2 ? mergeJ(bi, bj) : mergeI(bj, bi);
    if (dsv) { var ML = blockLayout(bi, bj), mc = ML.grid[(j - ML.j0) * ML.W + (i - ML.i0)] || { g: 'pave' }; if (mc.minor && !mc.alley && !mc.walks) mc.walks = [{ kind: mc.road, side: 0, c: 0.06, dens: 0.3 }, { kind: mc.road, side: 1, c: 0.94, dens: 0.3 }]; return mc; }
  }
  if (li < 2 || lj < 2) {
    var rk = roadKind(i, j);
    if (rk === 'water') return bridgeAt(i, j) || { g: 'water' };
    if (rk === 'park') { var pk = parkCell(i, j), hp = hwInfo(i, j); if (hp) pk.hw = hp; return pk; }
    var xj = li < 2 && lj < 2 && mergeJ(bi, bj - 1) && mergeJ(bi, bj), xi = li < 2 && lj < 2 && mergeI(bj, bi - 1) && mergeI(bj, bi);   // a crossing whose cross avenue has dissolved is plain avenue
    var o = { g: 'road', road: xj ? 'i' : xi ? 'j' : (li < 2 && lj < 2) ? 'x' : (li < 2 ? 'j' : 'i'), major: true, side: xj ? lj : xi ? li : li < 2 && lj < 2 ? 0 : (li < 2 ? li : lj) };
    var hw0 = hwInfo(i, j), m0 = metroInfo(i, j);
    if (o.road === 'x') {                                      // lights only where four roads meet; a three-way, a bend or a dead end needs none
      var bJ = hash(bi, 0, 98) < 0.2, bI = hash(0, bj, 98) < 0.2, ich = ichgKind(bi, bj);
      o.walks = [{ kind: 'j', side: li, c: li ? 0.93 : 0.07, dens: 0.5, sig: true }, { kind: 'i', side: lj, c: lj ? 0.93 : 0.07, dens: 0.5, sig: true }];
      if ((armRoad(bi * P, bj * P - 5) && armRoad(bi * P, bj * P + 5) && armRoad(bi * P - 5, bj * P) && armRoad(bi * P + 5, bj * P)) || ich === 'diamond') o.sig = { n: (bJ || bI || ich) ? 2 : 1, cx: li, cy: lj };
    }
    else if (!hw0 && !m0) {                                  // a quiet waterfront: the road gives way to a promenade or a beach
      var ss = streetBlocks(i, j), w0 = ss[0].t === 'water', w1 = ss[1].t === 'water';
      if (w0 !== w1) {
        var sk = hash(li < 2 ? bi : bj, li < 2 ? bj : bi, li < 2 ? 103 : 104), kd = li < 2 ? 'j' : 'i', wlow = w0, edge = li < 2 ? (wlow ? li === 0 : li === 1) : (wlow ? lj === 0 : lj === 1);
        if (sk < 0.3) var dd = hash(i, j, 113); return { g: 'quay', walk: { kind: kd, side: li < 2 ? li : lj, c: 0.5, dens: 0.9 }, deco: dd < 0.22 ? 'bench' : dd < 0.4 ? 'planter' : null, uv: Math.floor(hash(i, j, 114) * 3), rot: kd === 'j', promen: true, trees: hash(i, j, 110) < 0.3 ? [[0.5, 0.5]] : null, shore: edge ? (kd === 'j' ? (wlow ? 'W' : 'E') : (wlow ? 'N' : 'S')) : null, lampy: true };
        if (sk < 0.55) { var bu = hash(i, j, 111); return { g: 'sand', deco: bu < 0.12 ? 'umbrella' : bu < 0.2 ? 'lounger' : null, uv: Math.floor(hash(i, j, 112) * 3), rot: li < 2 }; }
      }
    }
    if (o.road === 'x' && !hw0 && !m0) {                       // a crossing where the street ends at the water: seawalk or beach instead of a bare patch of asphalt
      var na = 0, nw = 0, ar = [[0, -5], [0, 5], [-5, 0], [5, 0]];
      for (var aq = 0; aq < 4; aq++) { var ac = cellInfo(bi * P + ar[aq][0], bj * P + ar[aq][1]); if (ac.road) na++; else if (ac.g === 'water') nw++; }
      if (na <= 1 && nw >= 1) {
        var xk = hash(bi, bj, 120), xd = hash(i, j, 121);
        if (xk < 0.5) return { g: 'quay', walk: { kind: 'j', side: li, c: 0.5, dens: 0.9 }, deco: xd < 0.25 ? 'bench' : xd < 0.45 ? 'planter' : null, uv: Math.floor(hash(i, j, 122) * 3), rot: false, promen: true };
        return { g: 'sand', deco: xd < 0.15 ? 'umbrella' : xd < 0.25 ? 'lounger' : null, uv: Math.floor(hash(i, j, 123) * 3), rot: false };
      }
    }
    if (o.road !== 'x' && !hw0 && !m0 && endsInWater(i, j, o.road)) {   // a street that runs into the water ends in a seawalk or a beach, never in a bare kerb
      var ek = hash(Math.floor(i / P), Math.floor(j / P), o.road === 'j' ? 115 : 116), ed = hash(i, j, 117);
      if (ek < 0.5) return { g: 'quay', walk: { kind: o.road, side: o.side, c: 0.5, dens: 0.9 }, deco: ed < 0.25 ? 'bench' : ed < 0.45 ? 'planter' : null, uv: Math.floor(hash(i, j, 118) * 3), rot: o.road === 'j', promen: true };
      return { g: 'sand', deco: ed < 0.15 ? 'umbrella' : ed < 0.25 ? 'lounger' : null, uv: Math.floor(hash(i, j, 119) * 3), rot: o.road === 'j' };
    }
    if (o.road !== 'x') {
      var bl = o.road === 'j' ? hash(bi, 0, 98) < 0.2 : hash(0, bj, 98) < 0.2, al = o.road === 'j' ? j : i;
      o.blvd = bl;
      if (!bl) { var lt = hash(o.road === 'j' ? bi : bj, o.road === 'j' ? 5 : 6, 105); o.lane = lt < 0.28 ? 'bus' : lt < 0.45 ? 'bike' : null; } o.walk = { kind: o.road, side: o.side, c: o.side ? 0.93 : 0.07, dens: bl ? 0.8 : 0.5, sig: true };
      var tr = [];                                          // street trees on the pavement; boulevards also plant the median
      if (bl ? al % 2 === 0 : hash(i, j, 70) < 0.18) tr.push(o.road === 'j' ? [o.side ? 0.93 : 0.07, 0.5] : [0.5, o.side ? 0.93 : 0.07]);
      if (bl && al % 2 === 1) tr.push(o.road === 'j' ? [o.side ? 0.05 : 0.95, 0.5] : [0.5, o.side ? 0.05 : 0.95]);
      if (tr.length) o.trees = tr;
      var sb = subAt(i, j, li, lj, bi, bj); if (sb) { o.sub = sb; o.trees = null; }
    }
    if (m0) o.metro = m0;
    if (hw0) {
      o.hw = hw0;
      if (o.road !== 'x') {                                   // open stretch: no street under a highway, grass beside it; the deck is a trench or a viaduct
        var A = hw0.J || hw0.I, hM = hwHeight(A.run, A.u0 + 0.5);
        if (A.run.mode === 'sunk' ? hM < -FH * 0.8 : hM > FH * 1.6) return { g: A.run.mode === 'sunk' ? 'pave' : 'grass', hw: hw0, hwg: A.run.mode, hwk: o.road, side: o.side };
      }
    }
    return o;
  }
  var BL = blockLayout(bi, bj), cell = BL.grid[(j - BL.j0) * BL.W + (i - BL.i0)] || { g: 'pave' };
  if (cell.minor && !cell.alley && !cell.walks) cell.walks = [{ kind: cell.road, side: 0, c: 0.06, dens: 0.3 }, { kind: cell.road, side: 1, c: 0.94, dens: 0.3 }];
  return cell;
}
function cellInfo(i, j) {
  var k = ck(i, j), v = infoCache.get(k);
  if (v) return v;
  v = computeInfo(i, j); infoCache.set(k, v);
  if (infoCache.size > 40000) infoCache.clear();
  return v;
}
function floorsAt(i, j) { return cellInfo(i, j).h | 0; }
