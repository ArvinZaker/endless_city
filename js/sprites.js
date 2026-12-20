'use strict';
/* Block drawing and the per-cell sprites. Sprites are drawn once at SQ resolution and cached; the view only scales them. */
var HT = 6;   // metro deck height in floors
function mkP(ox, oy) { return function (a, b, h) { return [ox + (a - b) * TW / 2, oy + (a + b) * TH / 2 - h]; }; }
function poly(g, pts, fill, bleed) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (var k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]); g.closePath();
  g.fillStyle = fill; g.fill(); if (bleed) { g.strokeStyle = fill; g.lineWidth = 1.8; g.lineJoin = "round"; g.stroke(); }
}

/* a rectangular block spanning a0..a1 (i) and b0..b1 (j) between heights y0..y1 (px) */
function box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, o) {
  o = o || {};
  var Pt = mkP(ox, oy), hideL = o.hideL || 0, hideR = o.hideR || 0;
  var yl = Math.max(y0, hideL), yr = Math.max(y0, hideR);
  if (y1 > yl + 0.01) {
    poly(g, [Pt(a0, b1, yl), Pt(a1, b1, yl), Pt(a1, b1, y1), Pt(a0, b1, y1)], col.left, !o.nostroke);
    if (o.win) drawWindows(g, o, 0, Pt(a0, b1, 0), (a1 - a0) * TW / 2, (a1 - a0) * TH / 2, yl, y1);
  }
  if (y1 > yr + 0.01) {
    poly(g, [Pt(a1, b1, yr), Pt(a1, b0, yr), Pt(a1, b0, y1), Pt(a1, b1, y1)], col.right, !o.nostroke);
    if (o.win) drawWindows(g, o, 1, Pt(a1, b1, 0), (b1 - b0) * TW / 2, -(b1 - b0) * TH / 2, yr, y1);
  }
  if (!o.noTop) {
    var t = [Pt(a0, b0, y1), Pt(a1, b0, y1), Pt(a1, b1, y1), Pt(a0, b1, y1)];
    poly(g, t, o.topCol || col.top);
    if (!o.nostroke) { g.strokeStyle = col.hi; g.lineWidth = 1; g.beginPath(); g.moveTo(t[0][0], t[0][1]); g.lineTo(t[3][0], t[3][1]); g.lineTo(t[2][0], t[2][1]); g.lineTo(t[1][0], t[1][1]); g.stroke(); }
    if (o.lamp) {
      var c = Pt((a0 + a1) / 2, (b0 + b1) / 2, y1), gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], 11), cx = c[0], cy = c[1];
      gr.addColorStop(0, 'rgba(255,214,150,.75)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(cx - 11, cy - 11, 22, 22);
      g.fillStyle = '#fff1cf'; g.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    }
  }
  if (!o.nostroke) { g.strokeStyle = 'rgba(255,214,160,.30)'; g.lineWidth = 1; var e0 = Pt(a1, b1, Math.max(y0, 0)), e1 = Pt(a1, b1, y1); g.beginPath(); g.moveTo(e0[0], e0[1]); g.lineTo(e1[0], e1[1]); g.stroke(); }
}
function drawWindows(g, o, face, org, ux, uy, ya, yb) {
  var f0 = Math.ceil(ya / FH - 1e-6), f1 = Math.floor(yb / FH + 1e-6), cols = o.win === 'band' ? 1 : (o.cols || 3), rng = o.rng, q = g.q || 1;
  if (f1 <= f0) return;
  g.save(); g.setTransform(q * ux, q * uy, 0, -q, q * org[0], q * org[1]);
  for (var f = f0; f < f1; f++) {
    if (o.win === 'band') { g.fillStyle = (f % 2) ? 'rgba(20,9,4,.5)' : 'rgba(255,200,120,.16)'; g.fillRect(0.02, f * FH + FH * 0.3, 0.96, FH * 0.4); continue; }
    for (var c = 0; c < cols; c++) {
      var lit = rng() < (o.litp || 0.1);
      g.fillStyle = lit ? 'rgba(255,' + (196 + Math.floor(rng() * 40)) + ',' + (110 + Math.floor(rng() * 50)) + ',' + (face === 0 ? 1 : 0.85) + ')' : (face === 0 ? 'rgba(48,22,10,.62)' : 'rgba(22,9,4,.66)');
      g.fillRect((c + 0.18) / cols, f * FH + FH * 0.26, 0.64 / cols, FH * 0.5);
    }
  }
  if (o.piers) { g.fillStyle = 'rgba(255,214,160,.2)'; for (var c2 = 0; c2 <= cols; c2++) g.fillRect(Math.min(0.985, c2 / cols), f0 * FH, 0.016, (f1 - f0) * FH); }
  g.restore();
}

var LINE = 'rgba(255,240,215,.9)';
/* a court is two cells: the long axis a runs 0..2 across the pair, b is 0..1; each half draws its own part, clipped to its cell */
function courtLines(g, Pt, info) {
  var tn = info.court === 'tennis', rot = info.rot, half = info.half | 0;
  function P(a, b) { a -= half; return rot ? Pt(b, a, 0) : Pt(a, b, 0); }
  function path(pts, fill, stroke) { g.beginPath(); pts.forEach(function (q, n) { var p = P(q[0], q[1]); n ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); } }
  function rect(a0, a1, b0, b1, fill, stroke) { path([[a0, b0], [a1, b0], [a1, b1], [a0, b1], [a0, b0]], fill, stroke); }
  function arc(ca, cb, r, t0, t1, flip) { var pts = []; for (var k = 0; k <= 12; k++) { var t = t0 + (t1 - t0) * k / 12; pts.push([ca + (flip ? -1 : 1) * r * Math.cos(t), cb + r * Math.sin(t)]); } path(pts, null, LINE); }
  g.save(); g.beginPath(); var d0 = Pt(0, 0, 0), d1 = Pt(1, 0, 0), d2 = Pt(1, 1, 0), d3 = Pt(0, 1, 0);
  g.moveTo(d0[0], d0[1]); g.lineTo(d1[0], d1[1]); g.lineTo(d2[0], d2[1]); g.lineTo(d3[0], d3[1]); g.closePath(); g.clip();
  if (tn) {                                              // 36 x 18 m with run-off, 24 x 11 m inside
    rect(0.04, 1.96, 0.06, 0.94, '#205a74', null); rect(0.2, 1.8, 0.14, 0.86, '#2e86b6', LINE);
    path([[0.2, 0.22], [1.8, 0.22]], null, LINE); path([[0.2, 0.78], [1.8, 0.78]], null, LINE);
    path([[0.57, 0.22], [0.57, 0.78]], null, LINE); path([[1.43, 0.22], [1.43, 0.78]], null, LINE); path([[0.57, 0.5], [1.43, 0.5]], null, LINE);
    path([[1, 0.12], [1, 0.88]], null, 'rgba(255,250,235,.95)');
  } else {                                               // 28 x 15 m
    rect(0.04, 1.96, 0.1, 0.9, '#d06a2c', LINE); path([[1, 0.1], [1, 0.9]], null, LINE);
    arc(1, 0.5, 0.12, 0, 6.3, false);
    rect(0.04, 0.42, 0.335, 0.665, null, LINE); rect(1.58, 1.96, 0.335, 0.665, null, LINE);
    arc(0.42, 0.5, 0.12, -1.57, 1.57, false); arc(1.58, 0.5, 0.12, -1.57, 1.57, true);
    arc(0.145, 0.5, 0.45, -1.1, 1.1, false); arc(1.855, 0.5, 0.45, -1.1, 1.1, true);
  }
  g.restore();
}
function groundDetails(g, Pt, info, r) {
  var gk = info.g, k;
  if (info.court) { courtLines(g, Pt, info); return; }
  if (gk === 'road' || gk === 'minor') {
    if (info.major && info.road !== 'x') {                       // sidewalk on the outer kerb, double line on the median seam
      var s = info.side, o0 = s ? 0.86 : 0, o1 = s ? 1 : 0.14, m = s ? 0.04 : 0.96;
      if (info.road === 'j') poly(g, [Pt(o0, 0, 0), Pt(o1, 0, 0), Pt(o1, 1, 0), Pt(o0, 1, 0)], GROUND.walk, true);
      else poly(g, [Pt(0, o0, 0), Pt(0, o1, 0), Pt(1, o1, 0), Pt(1, o0, 0)], GROUND.walk, true);
      g.strokeStyle = 'rgba(240,170,80,.55)'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath();
      var p0 = info.road === 'j' ? Pt(m, 0, 0) : Pt(0, m, 0), p1 = info.road === 'j' ? Pt(m, 1, 0) : Pt(1, m, 0);
      g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); g.setLineDash([]);
      if (r() < 0.5) lamp(g, Pt, info.road === 'j' ? (s ? 0.93 : 0.07) : 0.5, info.road === 'j' ? 0.5 : (s ? 0.93 : 0.07));
    } else if (info.minor) {
      g.strokeStyle = 'rgba(240,170,80,.3)'; g.lineWidth = 1; g.setLineDash([3, 5]); g.beginPath();
      var a = info.road === 'j' ? Pt(0.5, 0, 0) : Pt(0, 0.5, 0), b = info.road === 'j' ? Pt(0.5, 1, 0) : Pt(1, 0.5, 0);
      g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]);
      if (r() < 0.2) lamp(g, Pt, 0.12, 0.12);
    } else if (info.road === 'x') {
      g.fillStyle = 'rgba(240,190,130,.26)';
      for (k = 0; k < 4; k++) { var u = 0.2 + k * 0.2; poly(g, [Pt(u, 0.03, 0), Pt(u + 0.08, 0.03, 0), Pt(u + 0.08, 0.13, 0), Pt(u, 0.13, 0)], 'rgba(240,190,130,.24)'); poly(g, [Pt(0.03, u, 0), Pt(0.13, u, 0), Pt(0.13, u + 0.08, 0), Pt(0.03, u + 0.08, 0)], 'rgba(240,190,130,.24)'); }
    }
  } else if (gk === 'water') {
    for (k = 0; k < 5; k++) { var p = Pt(0.1 + r() * 0.8, 0.1 + r() * 0.8, 0); g.fillStyle = r() < 0.5 ? 'rgba(255,170,90,.32)' : 'rgba(120,225,235,.28)'; g.fillRect(p[0] - 5, p[1], 4 + r() * 7, 1); }
    if (info.fountain) { var c = Pt(0.5, 0.5, 0); g.fillStyle = 'rgba(200,235,240,.85)'; g.fillRect(c[0] - 1, c[1] - 8, 2, 8); g.fillRect(c[0] - 3, c[1] - 5, 6, 1); }
  } else if (gk === 'sand') {
    for (k = 0; k < 7; k++) { var sp = Pt(r(), r(), 0); g.fillStyle = r() < 0.5 ? 'rgba(255,225,160,.5)' : 'rgba(150,100,50,.4)'; g.fillRect(sp[0], sp[1], 1, 1); }
  } else if (gk === 'grass') {
    for (k = 0; k < 8; k++) { var s2 = Pt(r(), r(), 0); g.fillStyle = r() < 0.5 ? 'rgba(130,220,150,.4)' : 'rgba(8,40,26,.5)'; g.fillRect(s2[0], s2[1], 1, 1); }
  } else if (gk === 'field') {
    poly(g, [Pt(0, 0, 0), Pt(1, 0, 0), Pt(1, 1, 0), Pt(0, 1, 0)], info.stripe ? '#2d8c58' : '#237a4d', true);
  } else if (gk === 'pave' || gk === 'plaza' || gk === 'quay') {
    g.strokeStyle = 'rgba(240,170,100,.14)'; g.lineWidth = 1; g.beginPath(); var t0 = Pt(0, 0.5, 0), t1 = Pt(1, 0.5, 0), t2 = Pt(0.5, 0, 0), t3 = Pt(0.5, 1, 0); g.moveTo(t0[0], t0[1]); g.lineTo(t1[0], t1[1]); g.moveTo(t2[0], t2[1]); g.lineTo(t3[0], t3[1]); g.stroke();
  }
}
function lamp(g, Pt, a, b) {
  var lp = Pt(a, b, 0), grd = g.createRadialGradient(lp[0], lp[1] - 5, 0, lp[0], lp[1] - 5, 7);
  grd.addColorStop(0, 'rgba(255,190,110,.4)'); grd.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = grd; g.fillRect(lp[0] - 7, lp[1] - 12, 14, 14);
  g.fillStyle = '#6a4228'; g.fillRect(lp[0] - 0.5, lp[1] - 5, 1, 5); g.fillStyle = '#ffd9a0'; g.fillRect(lp[0] - 1, lp[1] - 6, 2, 1.5);
}

function makeSprite(i, j) {
  var info = cellInfo(i, j), caps = info.caps || [], capFl = 0, k, rng = mulberry(seedOf(i, j, 5));
  for (k = 0; k < caps.length; k++) capFl += caps[k].fl;
  var topFl = (info.h || 0) + capFl;
  if (info.fl) for (k = 0; k < info.fl.length; k++) topFl = Math.max(topFl, info.fl[k].f1);
  var extra = (info.deco === 'tree' ? 4 : info.crane ? 8 : info.cont ? 4 : info.deco ? 2 : 0) + (info.roof ? 2 : 0) + (info.h || info.fl || info.deco || info.crane || info.cont ? 4 : 0);
  var hpx = Math.max(topFl, extra) * FH + 14, sw = Math.ceil(TW + 8), sh;
  if (info.bridge) hpx = Math.max(hpx, BR_HD + 7.2 * FH + 14);
  sh = Math.ceil(hpx + TH + 6);
  var cvs = document.createElement('canvas'); cvs.width = Math.ceil(sw * SQ); cvs.height = Math.ceil(sh * SQ);
  var g = cvs.getContext('2d'); g.setTransform(SQ, 0, 0, SQ, 0, 0); g.q = SQ;
  var ox = TW / 2 + 4, oy = sh - TH - 3, Pt = mkP(ox, oy);
  poly(g, [Pt(0, 0, 0), Pt(1, 0, 0), Pt(1, 1, 0), Pt(0, 1, 0)], GROUND[info.g] || GROUND.pave, true);
  groundDetails(g, Pt, info, rng);
  if (info.bridge) drawBridge(g, ox, oy, Pt, info, i, j);

  if (info.deco === 'tree') {
    var tc = TREE[info.tv != null ? info.tv : Math.floor(rng() * 3)], tx = 0.3 + rng() * 0.4, ty = 0.3 + rng() * 0.4;
    box(g, ox, oy, tx - 0.05, tx + 0.05, ty - 0.05, ty + 0.05, 0, FH * 0.9, TRUNK);
    box(g, ox, oy, tx - 0.25, tx + 0.25, ty - 0.25, ty + 0.25, FH * 0.9, FH * 2.3, tc);
    box(g, ox, oy, tx - 0.15, tx + 0.15, ty - 0.15, ty + 0.15, FH * 2.3, FH * 3.3, tc);
  } else if (info.deco === 'cafe' || info.deco === 'bench') {
    var TBL = { top: '#f0c488', hi: '#ffe6b8', left: '#b8793c', right: '#6a4220' }, CHR = { top: '#d9863f', hi: '#f6b878', left: '#8f5226', right: '#4a2a12' }, WD = { top: '#a8703c', hi: '#d9a468', left: '#7a4c26', right: '#3e2512' };
    function F(a0, a1, b0, b1, y0, y1, col) { if (info.rot) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, { nostroke: true }); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, { nostroke: true }); }
    if (info.deco === 'bench') {
      [0.3, 0.7].forEach(function (b) { F(0.18, 0.82, b - 0.05, b + 0.05, FH * 0.15, FH * 0.38, WD); F(0.18, 0.82, b - 0.07, b - 0.04, FH * 0.38, FH * 0.8, WD); });
    } else {
      [[0.3, 0.3], [0.7, 0.68]].forEach(function (c) {
        F(c[0] - 0.03, c[0] + 0.03, c[1] - 0.03, c[1] + 0.03, 0, FH * 0.5, WD); F(c[0] - 0.12, c[0] + 0.12, c[1] - 0.12, c[1] + 0.12, FH * 0.5, FH * 0.62, TBL);
        F(c[0] - 0.22, c[0] - 0.15, c[1] - 0.04, c[1] + 0.04, 0, FH * 0.36, CHR); F(c[0] + 0.15, c[0] + 0.22, c[1] - 0.04, c[1] + 0.04, 0, FH * 0.36, CHR);
        F(c[0] - 0.04, c[0] + 0.04, c[1] - 0.22, c[1] - 0.15, 0, FH * 0.36, CHR); F(c[0] - 0.04, c[0] + 0.04, c[1] + 0.15, c[1] + 0.22, 0, FH * 0.36, CHR);
      });
      if (info.uv >= 0) { var uc2 = [colorSet('#e0552f'), colorSet('#f0b23a'), colorSet('#c23a3a')][info.uv]; F(0.47, 0.53, 0.47, 0.53, FH * 0.6, FH * 1.5, TRUNK); F(0.22, 0.78, 0.22, 0.78, FH * 1.5, FH * 1.8, uc2); }
    }
  } else if (info.deco === 'lounger') {
    var LC = [colorSet('#e0552f'), colorSet('#f0b23a'), colorSet('#2e86b6')][info.uv || 0];
    [0.3, 0.68].forEach(function (b) { if (info.rot) box(g, ox, oy, b - 0.09, b + 0.09, 0.15, 0.85, 0, FH * 0.25, LC, { nostroke: true }); else box(g, ox, oy, 0.15, 0.85, b - 0.09, b + 0.09, 0, FH * 0.25, LC, { nostroke: true }); });
  } else if (info.deco === 'umbrella') {
    var uc = [colorSet('#e0552f'), colorSet('#f0b23a'), colorSet('#c23a3a')][info.uv || 0];
    box(g, ox, oy, 0.43, 0.47, 0.43, 0.47, 0, FH * 0.8, TRUNK);
    box(g, ox, oy, 0.26, 0.74, 0.26, 0.74, FH * 0.8, FH * 1.2, uc);
  } else if (info.cont) {
    for (k = 0; k < info.cont.length; k++) {
      var y0 = k * FH * 0.85, cc = CONT[info.cont[k]];
      if (info.flip) box(g, ox, oy, 0.22, 0.78, 0.08, 0.92, y0, y0 + FH * 0.8, cc, { nostroke: true });
      else box(g, ox, oy, 0.08, 0.92, 0.22, 0.78, y0, y0 + FH * 0.8, cc, { nostroke: true });
    }
  }
  if (info.court) {
    var half = info.half | 0, NET = { top: '#f4e8d0', hi: '#fff4dc', left: '#e8d6b4', right: '#c8b48c' }, HOOP = { top: '#444', hi: '#888', left: '#333', right: '#111' }, ORG = { top: '#ff8a2a', hi: '#ffc070', left: '#e0661a', right: '#a04810' };
    function Cb(a0, a1, b0, b1, y0, y1, col) { a0 -= half; a1 -= half; if (info.rot) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, { nostroke: true }); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, { nostroke: true }); }
    if (info.court === 'tennis') { if (half === 1) { Cb(0.99, 1.01, 0.12, 0.88, FH * 0.12, FH * 0.4, NET); Cb(0.985, 1.015, 0.1, 0.12, 0, FH * 0.5, HOOP); Cb(0.985, 1.015, 0.88, 0.9, 0, FH * 0.5, HOOP); } }
    else [[0.07, 0.09], [1.91, 1.93]].forEach(function (q) { if (q[0] < half || q[0] >= half + 1) return; var west = q[0] < 1; Cb(q[0], q[1], 0.47, 0.53, 0, FH * 1.5, HOOP); Cb(q[0] - 0.01, q[1] + 0.01, 0.4, 0.6, FH * 1.2, FH * 1.9, NET); Cb(west ? q[1] : q[0] - 0.04, west ? q[1] + 0.04 : q[0], 0.47, 0.53, FH * 1.2, FH * 1.3, ORG); });
  }
  if (info.crane) {                                    // gantry crane, boom reaching toward the water
    var cd = info.crane, CR = colorSet('#e0482c'), cy0 = FH * 6, bm = cd === 'e' ? [0.2, 1, 0.38, 0.62] : cd === 'w' ? [0, 0.8, 0.38, 0.62] : cd === 's' ? [0.38, 0.62, 0.2, 1] : [0.38, 0.62, 0, 0.8];
    box(g, ox, oy, 0.1, 0.2, 0.1, 0.2, 0, cy0, CR, { nostroke: true }); box(g, ox, oy, 0.8, 0.9, 0.1, 0.2, 0, cy0, CR, { nostroke: true });
    box(g, ox, oy, 0.1, 0.2, 0.8, 0.9, 0, cy0, CR, { nostroke: true }); box(g, ox, oy, 0.8, 0.9, 0.8, 0.9, 0, cy0, CR, { nostroke: true });
    box(g, ox, oy, 0.1, 0.9, 0.1, 0.9, cy0, cy0 + FH * 0.5, CR, { nostroke: true });
    box(g, ox, oy, bm[0], bm[1], bm[2], bm[3], cy0 + FH * 0.5, cy0 + FH * 0.9, colorSet('#ffb23a'), { nostroke: true });
  }

  if (info.h) {
    var pal = info.pal === -1 ? STAND : PAL[info.pal == null ? 0 : info.pal], ins = info.ins == null ? 0.03 : info.ins, hpxB = info.h * FH;
    var hideL = ins <= 0.05 ? floorsAt(i, j + 1) * FH : 0, hideR = ins <= 0.05 ? floorsAt(i + 1, j) * FH : 0;
    var wm = info.win === 'none' ? 0 : (info.win || 'win');
    box(g, ox, oy, ins, 1 - ins, ins, 1 - ins, 0, hpxB, pal, { hideL: hideL, hideR: hideR, win: wm, litp: info.litp == null ? 0.35 : info.litp, rng: rng, cols: info.pier ? 4 : 3, piers: info.pier });
    var yy = hpxB;
    if (info.corn && hpxB > FH * 4) box(g, ox, oy, ins - 0.025, 1 - ins + 0.025, ins - 0.025, 1 - ins + 0.025, hpxB - FH * 0.5, hpxB, pal);
    if (info.roof === 3) [[0.06, 0.06], [0.88, 0.06], [0.06, 0.88], [0.88, 0.88]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.07, q[1], q[1] + 0.07, hpxB, hpxB + FH * 1.7, pal, { nostroke: true }); box(g, ox, oy, q[0] + 0.02, q[0] + 0.05, q[1] + 0.02, q[1] + 0.05, hpxB + FH * 1.7, hpxB + FH * 2.3, pal, { nostroke: true }); });
    for (k = 0; k < caps.length; k++) { var c = caps[k]; box(g, ox, oy, c.ins, 1 - c.ins, c.ins, 1 - c.ins, yy, yy + c.fl * FH, pal, { win: wm && c.ins < 0.3 ? wm : 0, litp: 0.4, rng: rng, cols: 2, lamp: c.lamp }); yy += c.fl * FH; }
    if (info.roof === 4 && !caps.length) {                           /* wooden water tank on legs, as on New York roofs */
      var WT = { top: '#8a5e38', hi: '#c08a58', left: '#5e3e22', right: '#2e1c0e' };
      [[0.3, 0.3], [0.62, 0.3], [0.3, 0.62], [0.62, 0.62]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.07, q[1], q[1] + 0.07, yy, yy + FH * 0.7, TRUNK, { nostroke: true }); });
      box(g, ox, oy, 0.26, 0.74, 0.26, 0.74, yy + FH * 0.7, yy + FH * 1.8, WT); box(g, ox, oy, 0.3, 0.7, 0.3, 0.7, yy + FH * 1.8, yy + FH * 2.1, { top: '#3a2616', hi: '#6a4a2a', left: '#3a2616', right: '#1a0e06' });
    } else if (info.roof === 1 && !caps.length) box(g, ox, oy, 0.32, 0.68, 0.32, 0.68, yy, yy + FH * 0.8, pal);
    else if (info.roof === 2 && !caps.length) { box(g, ox, oy, 0.36, 0.64, 0.36, 0.64, yy, yy + FH * 1.2, { top: '#6a5238', hi: '#b08a5e', left: '#42321f', right: '#1f160d' }); box(g, ox, oy, 0.32, 0.68, 0.32, 0.68, yy + FH * 1.2, yy + FH * 1.5, pal); }
  }
  if (info.fl) for (k = 0; k < info.fl.length; k++) { var bx = info.fl[k]; box(g, ox, oy, 0.0, 1.0, 0.36, 0.64, bx.f0 * FH, bx.f1 * FH, PAL[(info.pal || 0) % PAL.length], { win: 'win', litp: 0.5, rng: rng, cols: 3 }); }
  var res = { c: cvs, w: sw, h: sh, ox: ox, oy: oy, info: info, by: cvs.width * cvs.height * 4, q: SQ };
  if (info.metro) res.ov = makeOverlay(i, j, info);
  return res;
}

/* metro structure: pier, deck, rails and station canopy, for each line through the cell */
var DECK = { top: '#3a2415', hi: '#e89a58', left: '#5a3820', right: '#22120a' }, PIL = { top: '#3a2415', hi: '#9a6a42', left: '#4a2e1b', right: '#1a0e07' };
var CAN = { top: '#d9904a', hi: '#ffd08a', left: '#8f5628', right: '#3a1d0d' };
function makeOverlay(i, j, info) {
  var m = info.metro, deckY = HT * FH;
  var sh = Math.ceil((HT + 5) * FH + TH + 12), sw = Math.ceil(TW + 8);
  var cvs = document.createElement('canvas'); cvs.width = Math.ceil(sw * SQ); cvs.height = Math.ceil(sh * SQ);
  var g = cvs.getContext('2d'); g.setTransform(SQ, 0, 0, SQ, 0, 0); g.q = SQ;
  var ox = TW / 2 + 4, oy = sh - TH - 3, Pt = mkP(ox, oy), lowY = deckY - FH * 0.55;
  function rail(a0, b0, a1, b1) { var p = Pt(a0, b0, deckY), q = Pt(a1, b1, deckY); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
  g.strokeStyle = 'rgba(255,205,140,.6)'; g.lineWidth = 1;
  [m.J, m.I].forEach(function (L, ax) {
    if (!L) return;
    var c = L.c, c0 = Math.max(0, c - 0.3), c1 = Math.min(1, c + 0.3), e0, e1;
    if (ax === 0) { e0 = L.mj ? 0 : 0.4; e1 = L.pj ? 1 : 0.6; } else { e0 = L.mi ? 0 : 0.4; e1 = L.pi ? 1 : 0.6; }
    var pc0 = Math.max(0, c - 0.07), pc1 = Math.min(1, c + 0.07);
    if (pc1 > pc0) { if (ax === 0) box(g, ox, oy, pc0, pc1, 0.45, 0.55, 0, deckY, PIL, { noTop: true }); else box(g, ox, oy, 0.45, 0.55, pc0, pc1, 0, deckY, PIL, { noTop: true }); }
    if (c1 > c0) { if (ax === 0) box(g, ox, oy, c0, c1, e0, e1, lowY, deckY, DECK); else box(g, ox, oy, e0, e1, c0, c1, lowY, deckY, DECK); }
    [-0.16, 0.16].forEach(function (d) { var r0 = c + d; if (r0 < 0 || r0 > 1) return; if (ax === 0) rail(r0, e0, r0, e1); else rail(e0, r0, e1, r0); });
    if (L.st) {
      var s0 = Math.max(0, c - 0.5), s1 = Math.min(1, c + 0.5), py = deckY + FH * 2.6;
      if (ax === 0) { box(g, ox, oy, s0, s1, 0, 1, deckY - 1, deckY, { top: '#6a4026', hi: '#ffd08a', left: '#7a4a2a', right: '#2a160a' }, { nostroke: true }); box(g, ox, oy, s0, s1, 0, 1, py, py + FH * 0.4, CAN, { nostroke: true }); }
      else { box(g, ox, oy, 0, 1, s0, s1, deckY - 1, deckY, { top: '#6a4026', hi: '#ffd08a', left: '#7a4a2a', right: '#2a160a' }, { nostroke: true }); box(g, ox, oy, 0, 1, s0, s1, py, py + FH * 0.4, CAN, { nostroke: true }); }
      var sp = Pt(0.5, 0.5, deckY + FH * 1.4);
      var gl = g.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], 10); gl.addColorStop(0, 'rgba(255,200,120,.5)'); gl.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gl; g.fillRect(sp[0] - 10, sp[1] - 10, 20, 20);
      g.fillStyle = '#ffe2b0'; g.fillRect(sp[0] - 1.5, sp[1] - 1, 3, 2);
    }
  });
  return { c: cvs, w: sw, h: sh, ox: ox, oy: oy };
}

var CACHE_BYTES = (navigator.deviceMemory && navigator.deviceMemory <= 4) || /Mobi|Android/.test(navigator.userAgent) ? 160e6 : 380e6;
function sprite(i, j) {
  var key = ck(i, j), s = cache.get(key);
  if (s && (s.q >= SQ - 0.01 || spriteBudget <= 0)) return s;   // an older, lower-resolution sprite stays until there is time to redo it
  if (spriteBudget <= 0) return null;
  var t0 = performance.now(); if (s) cacheBytes -= s.by + (s.ov ? s.ov.c.width * s.ov.c.height * 4 : 0);
  s = makeSprite(i, j); spriteBudget -= performance.now() - t0;
  cache.set(key, s); cacheBytes += s.by + (s.ov ? s.ov.c.width * s.ov.c.height * 4 : 0);
  if (cacheBytes > CACHE_BYTES) {                      // drop the oldest quarter
    var drop = cache.size >> 2, n = 0;
    for (var e of cache) { cacheBytes -= e[1].by + (e[1].ov ? e[1].ov.c.width * e[1].ov.c.height * 4 : 0); cache.delete(e[0]); if (++n >= drop) break; }
  }
  return s;
}

/* ----- bridges: a flat deck BR_HD above the water, carrying the avenue. Each cell draws its own slice of the deck and of whatever
   stands on or under it, using the run's position (cells from the start) so neighbouring slices join up. ----- */
var BR_DECK = { top: '#2a1a10', hi: '#e89a58', left: '#7a4a2a', right: '#3a2010' }, BR_PAR = { top: '#d9904a', hi: '#ffd08a', left: '#a8662e', right: '#5a3010' };
var BR_STEEL = { top: '#e0a060', hi: '#ffe0b0', left: '#c07838', right: '#6a3a14' };
function drawBridge(g, ox, oy, Pt, info, ci, cj) {
  var HD = BR_HD;
  if (info.road === 'x') {                                          // crossing of two decks: one square slab on a pier
    box(g, ox, oy, 0, 1, 0, 1, HD - 3, HD, BR_DECK); box(g, ox, oy, 0.4, 0.6, 0.4, 0.6, 0, HD - 3, PIL, { noTop: true });
    return;
  }
  var J = info.road === 'j', B = J ? info.bridge.J : info.bridge.I, lane = info.side, k0 = (J ? cj : ci) - B.start, N = B.N, type = B.type;
  var edge = lane === 0 ? 0.04 : 0.96, seamC = lane === 0 ? 0.96 : 0.04, c0 = lane === 0 ? 0 : 0.88, c1 = lane === 0 ? 0.12 : 1, th = type === 'beam' ? 5 : 3;
  function Q(sv, c, h) { return J ? Pt(c, sv, h) : Pt(sv, c, h); }          // sv along the bridge, c across, h height in px
  function Bx(a0, a1, b0, b1, y0, y1, col, o) { if (J) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, o); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, o); }   // (along range, across range)
  function Ln(s0, c, h0, s1, h1) { var p = Q(s0, c, h0), q = Q(s1, c, h1); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
  function poly2(f) { var p = Q(0, edge, f(k0)); g.beginPath(); g.moveTo(p[0], p[1]); for (var m = 1; m <= 6; m++) { p = Q(m / 6, edge, f(k0 + m / 6)); g.lineTo(p[0], p[1]); } g.stroke(); }
  g.lineJoin = 'round';
  /* piers under the median every third cell; the cable types stand on their towers instead */
  if (type !== 'susp' && type !== 'stay' && k0 % 3 === 1) Bx(0.38, 0.62, c0, c1, 0, HD - th, PIL, { noTop: true });
  Bx(0, 1, 0, 1, HD - th, HD, BR_DECK);
  g.strokeStyle = 'rgba(240,170,80,.55)'; g.lineWidth = 1; g.setLineDash([4, 4]); Ln(0, seamC, HD, 1, HD); g.setLineDash([]);
  Bx(0, 1, lane === 0 ? 0 : 0.94, lane === 0 ? 0.06 : 1, HD, HD + FH * 0.4, BR_PAR, { nostroke: true });
  if (k0 % 2 === 0) { var lp = Q(0.5, edge, HD + FH * 0.9), gr = g.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 7); gr.addColorStop(0, 'rgba(255,200,120,.55)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gr; g.fillRect(lp[0] - 7, lp[1] - 7, 14, 14); g.fillStyle = '#ffe2b0'; g.fillRect(lp[0] - 1, lp[1] - 1, 2, 2); }
  g.lineCap = 'round';
  if (type === 'truss') {
    var Hc = HD + FH * 2.2, lo = HD + FH * 0.4, even = k0 % 2 === 0;
    g.strokeStyle = '#ffc98a'; g.lineWidth = 1.4; Ln(0, edge, Hc, 1, Hc); g.lineWidth = 1; g.strokeStyle = 'rgba(255,200,130,.85)';
    Ln(0, edge, lo, 0, Hc); Ln(0.5, edge, lo, 0.5, Hc);
    if (even) { Ln(0, edge, lo, 0.5, Hc); Ln(0.5, edge, Hc, 1, lo); } else { Ln(0, edge, Hc, 0.5, lo); Ln(0.5, edge, lo, 1, Hc); }
  } else if (type === 'arch') {
    var AH = Math.min(6, 0.4 * N) * FH, rib = function (u) { var f = u / N; return HD + AH * 4 * f * (1 - f); };
    g.strokeStyle = '#ffd08a'; g.lineWidth = 2; poly2(rib);
    g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,205,140,.7)'; [0.1, 0.5, 0.9].forEach(function (sv) { var h = rib(k0 + sv); if (h > HD + FH * 0.6) Ln(sv, edge, HD + FH * 0.4, sv, h); });
  } else if (type === 'susp') {
    var tA = 0.2 * N, tB = 0.8 * N, Ht = HD + FH * 6.4, ymin = HD + FH * 0.8, anc = HD + FH * 0.5;
    var cab = function (u) { if (u <= tA) return anc + (Ht - anc) * (u / tA); if (u >= tB) return anc + (Ht - anc) * ((N - u) / (N - tB)); var f = (u - N / 2) / (N / 2 - tA); return ymin + (Ht - ymin) * f * f; };
    g.strokeStyle = '#ffe0b0'; g.lineWidth = 1.5; poly2(cab);
    g.lineWidth = 0.7; g.strokeStyle = 'rgba(255,205,140,.6)'; [0.25, 0.75].forEach(function (sv) { var u = k0 + sv; if (u > tA && u < tB) Ln(sv, edge, HD + FH * 0.4, sv, cab(u)); });
    [tA, tB].forEach(function (tu) { var sv = tu - k0; if (sv < 0 || sv >= 1) return;
      Bx(sv - 0.05, sv + 0.05, c0, c1, 0, Ht, BR_STEEL, { nostroke: true });
      Bx(sv - 0.035, sv + 0.035, 0, 1, Ht - FH * 0.9, Ht - FH * 0.4, BR_STEEL, { nostroke: true }); Bx(sv - 0.035, sv + 0.035, 0, 1, HD + FH * 2, HD + FH * 2.5, BR_STEEL, { nostroke: true }); });
  } else if (type === 'stay') {
    var Hp = HD + FH * 6, ups = N < 24 ? [N / 2] : [0.3 * N, 0.7 * N];
    ups.forEach(function (up) {
      var sv = up - k0;
      if (sv >= 0 && sv < 1) { Bx(sv - 0.05, sv + 0.05, c0, c1, 0, Hp, BR_STEEL, { nostroke: true }); Bx(sv - 0.035, sv + 0.035, 0, 1, Hp - FH * 1.4, Hp - FH * 0.9, BR_STEEL, { nostroke: true }); }
      if (Math.abs(k0 + 0.5 - up) > 6) return;
      g.strokeStyle = 'rgba(255,217,160,.85)'; g.lineWidth = 0.9;
      for (var q = 1; q <= 6; q++) for (var sg = -1; sg <= 1; sg += 2) {
        var ud = up + sg * 0.7 * q;
        if (ud < 0 || ud > N) continue;
        Ln(sv, edge, Hp - (7 - q) * FH * 0.5, ud - k0, HD + FH * 0.4);
      }
    });
  }
  g.lineCap = 'butt';
}
