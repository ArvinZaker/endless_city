'use strict';
/* Buildings: tower plans and how a parcel of a block is filled with them, parks, plazas and courts. */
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
  gothic: { fixed: [[3, 3]], build: function (w, h, H) {               /* gothic skyscraper: buttressed shoulders, a slender shaft, a verdigris spire */
    return mk(3, 3, function (x, y) {
      if (x === 1 && y === 1) return { h: H, pier: true, caps: [{ ins: 0.08, fl: 4 }, { ins: 0.18, fl: 3 }], top: 'spire', tc: 4 };
      if (x === 1 || y === 1) return { h: Math.max(4, Math.round(H * 0.58)), pier: true, pin: true, top: 'pyr', tc: 4 };
      return { h: Math.max(3, Math.round(H * 0.36)), pier: true, pin: true };
    }); } },
  octa: { fixed: [[1, 1]], build: function (w, h, H, rng) { var t = rng() < 0.5 ? 'dome' : 'pyr', c = rng() < 0.55 ? 4 : 1; return mk(1, 1, function () { return { h: H, shape: 'oct', top: t, tc: c }; }); } },
  round: { fixed: [[1, 1]], build: function (w, h, H, rng) { var t = rng() < 0.6 ? 'dome' : 'spire'; return mk(1, 1, function () { return { h: H, shape: 'round', top: t, tc: 4 }; }); } },
  pyramid: { fixed: [[1, 1], [2, 2]], build: function (w, h, H) { return mk(w, h, function (x, y) { var main = x === 0 && y === 0; return main || w === 1 ? { h: H, pier: true, caps: [{ ins: 0.1, fl: 2 }], top: 'pyr', tc: 4, pin: true } : { h: Math.max(3, Math.round(H * 0.55)), pier: true, pin: true }; }); } },
  church: { fixed: [[3, 1]], build: function () { return mk(3, 1, function (x) { return x === 0 ? { h: 7, pier: true, pin: true, top: 'spire', tc: 4 } : { h: 3, pier: true, top: 'gable', tc: 2 }; }); } },
  capitol: { fixed: [[3, 2]], build: function () { return mk(3, 2, function (x, y) { return x === 1 && y === 0 ? { h: 7, pier: true, caps: [{ ins: 0.08, fl: 2 }], top: 'dome', tc: 4 } : { h: x === 1 ? 5 : 4, pier: true, top: x === 1 ? 'gable' : null, tc: 3 }; }); } },
  clock: { fixed: [[1, 1]], build: function (w, h, H) { return mk(1, 1, function () { return { h: Math.max(9, Math.round(H * 0.5)), pier: true, clock: true, top: 'pyr', tc: 4 }; }); } },
  market: { fixed: [[3, 2]], build: function () { return mk(3, 2, function (x) { return { h: 2, top: 'barrel', tc: x % 2 ? 4 : 2 }; }); } },
  warehouse: { fixed: [[3, 2]], build: function () { return mk(3, 2, function (x, y) { return { h: 3, top: 'saw', tc: 3, chim: x === 2 && y === 0 }; }); } },
  ziggurat: { fixed: [[3, 3]], build: function (w, h, H) { var f = Math.max(2, Math.round(H * 0.22)); return mk(3, 3, function (x, y) { return x === 1 && y === 1 ? { h: f * 3, pier: true, caps: [{ ins: 0.1, fl: f }, { ins: 0.24, fl: Math.max(2, f - 1) }], top: 'zig', tc: 1 } : x === 1 || y === 1 ? { h: f * 2, pier: true } : { h: f, pier: true }; }); } },
  wedding: { fixed: [[2, 2], [1, 1]], build: function (w, h, H, rng) { var t = rng() < 0.5 ? 'lantern' : 'cluster'; return mk(w, h, function (x, y) { var f = x + y === 0 ? 1 : x + y === 1 ? 0.7 : 0.45; return { h: Math.max(3, Math.round(H * 0.6 * f)), pier: true, caps: f === 1 ? [{ ins: 0.09, fl: Math.round(H * 0.14) + 2 }, { ins: 0.18, fl: Math.round(H * 0.12) + 2 }, { ins: 0.27, fl: 3 }] : null, top: f === 1 ? t : null, tc: 4, pin: f === 0.7 }; }); } },
  glass: { fixed: [[1, 1], [2, 1], [2, 2]], build: function (w, h, H, rng) { var t = ['heli', 'needle', null][R(rng, 0, 2)]; return mk(w, h, function (x, y) { var main = x === 0 && y === 0; return { h: Math.round(H * (main ? 1.1 : 0.82)), glass: true, top: main ? t : null }; }); } },
  lancet: { fixed: [[2, 1], [3, 1]], build: function (w, h, H) { return mk(w, 1, function (x) { var end = x === 0 || x === w - 1; return { h: Math.round(H * (end ? 0.82 : 0.6)), pier: true, ws: 1, top: end ? 'spire' : 'gable', tc: end ? 4 : 2, pin: end }; }); } },
  mansion: { fixed: [[2, 2], [3, 2], [1, 1]], build: function (w, h, H, rng) { var f = R(rng, 5, 9), c = rng() < 0.5 ? 4 : 2; return mk(w, h, function () { return { h: f, ws: 3, top: 'mansard', tc: c }; }); } },
  beacon: { fixed: [[1, 1]], build: function (w, h, H, rng) { var t = ['lantern', 'zig', 'cluster', 'needle', 'mansard'][R(rng, 0, 4)], step = R(rng, 2, 4); return mk(1, 1, function () { return { h: Math.round(H * 0.8), pier: true, caps: [{ ins: 0.08, fl: step }, { ins: 0.17, fl: step }], top: t, tc: rng() < 0.6 ? 4 : 1 }; }); } },
  crown: { fixed: [[1, 1]], build: function (w, h, H, rng) {
    var a = R(rng, 2, 4), b = R(rng, 2, 4), c = R(rng, 3, 6);
    return mk(1, 1, function () { return { h: H, caps: [{ ins: 0.12, fl: a }, { ins: 0.24, fl: b }, { ins: 0.38, fl: c, lamp: true }] }; }); } }
};
var THEME_ORDER = {
  tall: ['ziggurat', 'wedding', 'glass', 'lancet', 'beacon', 'gothic', 'octa', 'round', 'pyramid', 'empire', 'chrysler', 'willis', 'hshape', 'deco', 'taper', 'slabs', 'twin', 'spiral', 'cross', 'slab', 'podium', 'courtyard', 'crown'],
  mid: ['wedding', 'lancet', 'mansion', 'beacon', 'glass', 'octa', 'round', 'pyramid', 'church', 'clock', 'slab', 'podium', 'courtyard', 'hshape', 'steps', 'slabs', 'crown', 'chrysler', 'deco', 'cross', 'taper', 'spiral', 'row', 'civic', 'cathedral', 'empire', 'twin'],
  low: ['mansion', 'church', 'market', 'warehouse', 'clock', 'row', 'slab', 'courtyard', 'podium', 'civic', 'cathedral', 'crown', 'steps'] };
var THEME_W = {
  tall: [8, 12, 9, 9, 14, 12, 7, 5, 8, 14, 12, 10, 14, 12, 8, 8, 6, 6, 6, 6, 3, 3, 4],
  mid: [8, 7, 10, 8, 3, 6, 5, 6, 3, 2, 16, 14, 10, 11, 8, 8, 5, 5, 6, 6, 4, 4, 10, 4, 3, 3, 3],
  low: [10, 4, 4, 4, 3, 30, 26, 14, 12, 5, 3, 3, 4] };

function heightFor(rng, d) { return clamp(Math.round(5 + Math.pow(d, 1.5) * 42 * (0.35 + rng() * 0.8)), 4, MAXF); }
var PALW = [[0, 18], [1, 14], [2, 14], [3, 11], [4, 6], [5, 11], [6, 8], [7, 9], [9, 9]];   // copper still leads
function pickPal(rng) { var r = rng() * 100, k = 0; while (r > PALW[k][1] && k < PALW.length - 1) r -= PALW[k++][1]; return PALW[k][0]; }
var TOPS = ['lantern', 'mansard', 'zig', 'cluster', 'needle', 'pyr', 'heli'];

function makePlan(theme, w, h, H, rng, rot) {
  var T = THEMES[theme], pl;
  if (T.variable) pl = T.build(w, h, H, rng);
  else { var f = T.fixed[0]; for (var k = 0; k < T.fixed.length; k++) if (T.fixed[k][0] === w && T.fixed[k][1] === h) f = T.fixed[k]; pl = T.build(f[0], f[1], H, rng); }
  if (rot) pl = transpose(pl);
  return pl;
}

function stampPlan(grid, bx, by, plan, pal, litp, rng) {
  var wstyle = rng() < 0.4 ? 0 : 1 + Math.floor(rng() * 4);        // one window style to a building
  for (var x = 0; x < plan.w; x++) for (var y = 0; y < plan.h; y++) {
    var c = plan.c[x][y], tgt = (by + y) * grid.W + (bx + x), o;
    if (!c) o = { g: rng() < 0.5 ? 'grass' : 'pave', deco: rng() < 0.55 ? 'tree' : null };
    else {
      o = { g: 'pave', h: c.h, shape: c.shape, top: c.top, tc: c.tc, clock: c.clock, chim: c.chim, ins: c.row ? 0.06 : 0.03, pal: c.row ? c.pv : pal, caps: c.caps || null, fl: c.fl || null, litp: litp, win: 'win', pier: !!c.pier || (c.h >= 14 && rng() < 0.25), corn: c.h >= 6 && rng() < 0.45 };
      if (c.h >= 3 && !c.caps && rng() < 0.55) { var q = rng(); o.roof = q < 0.3 ? 1 : q < 0.5 ? 2 : (q < 0.78 && c.h <= 16) ? 4 : (c.h >= 8 ? 3 : 1); }
      else if (c.pin) o.roof = 3;
      o.orn = c.shape || c.top ? (c.top === 'gable' ? ['butt'] : null) : pickOrn(c.h, rng, !!c.row);
      o.ws = c.ws != null ? c.ws : wstyle;
      if (c.glass) { o.pal = 8; o.ws = 2; o.orn = ['belt']; o.pier = false; o.corn = false; o.roof = 0; }
      else if (c.h >= 12 && !c.caps && !c.top && !c.shape && !c.row && rng() < 0.4) { o.top = TOPS[Math.floor(rng() * TOPS.length)]; o.tc = rng() < 0.6 ? 4 : Math.floor(rng() * 4); }
      if (c.row) o.roof = 9;
      else if (!c.caps && c.h >= 3 && !o.top && !c.shape && !c.glass) { var q2 = rng(); if (q2 < 0.2) o.roof = 5; else if (q2 < 0.3) o.roof = 6; else if (q2 < 0.38 && c.h <= 12) o.roof = 7; else if (q2 < 0.48 && c.h <= 14) o.roof = 8; }
    }
    if (o.top || o.shape) o.roof = 0;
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
    if (edge && u < fillP) { var hh = R(rng, 2, 4 + Math.round(d * 5)); grid[ix] = { g: 'pave', h: hh, ins: 0.03, pal: pickPal(rng), litp: litp, win: 'win', roof: rng() < 0.5 ? 1 : (rng() < 0.3 ? 4 : 0), orn: pickOrn(hh, rng, false), ws: Math.floor(rng() * 5) }; }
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

/* one landmark on a corner of the parcel, ordinary buildings round it */
var LANDMARKS = ['church', 'capitol', 'market', 'warehouse', 'clock', 'gothic', 'civic', 'cathedral'];
function fillLandmark(grid, par, rng, d) {
  var name = LANDMARKS[Math.floor(rng() * LANDMARKS.length)], T = THEMES[name], f = T.fixed[0], rot = f[0] > par.w || (rng() < 0.5 && f[1] <= par.w && f[0] <= par.h), w = rot ? f[1] : f[0], h = rot ? f[0] : f[1], res = null;
  if (w <= par.w && h <= par.h) {
    res = { x: rng() < 0.5 ? 0 : par.w - w, y: rng() < 0.5 ? 0 : par.h - h, w: w, h: h };
    stampPlan(grid, par.x + res.x, par.y + res.y, makePlan(name, f[0], f[1], heightFor(rng, Math.max(d, 0.5)), rng, rot), name === 'warehouse' ? 2 : pickPal(rng), 0.4, rng);
  }
  fillBuildings(grid, par, rng, d, res);
}
