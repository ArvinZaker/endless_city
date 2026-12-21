'use strict';
/* What each cell looks like. A cell has up to three sprites: its ground (painted first, so it can never cover anything that moves),
   whatever stands on it, and any raised road or track passing over it. Each is drawn once with the 2D canvas and kept in the atlas. */

/* ----- shapes beyond the box ----- */
/* an upright prism on any convex footprint [[a,b],...] in cell units; faces turned to the viewer are drawn, back ones first */
function prism(g, ox, oy, foot, y0, y1, col, o) {
  o = o || {};
  var Pt = mkP(ox, oy), n = foot.length, ca = 0, cb = 0, k, faces = [];
  for (k = 0; k < n; k++) { ca += foot[k][0] / n; cb += foot[k][1] / n; }
  for (k = 0; k < n; k++) {
    var A = foot[k], B = foot[(k + 1) % n], nx = B[1] - A[1], ny = A[0] - B[0];
    if (nx * ((A[0] + B[0]) / 2 - ca) + ny * ((A[1] + B[1]) / 2 - cb) < 0) { nx = -nx; ny = -ny; }
    if (nx + ny <= 1e-6) continue;
    if ((A[0] - A[1]) > (B[0] - B[1])) { var t = A; A = B; B = t; }        // A is the left end on screen
    faces.push({ A: A, B: B, d: A[0] + A[1] + B[0] + B[1], side: ny > nx ? 0 : 1, mix: ny / (Math.abs(nx) + Math.abs(ny) || 1) });
  }
  faces.sort(function (p, q) { return p.d - q.d; });
  faces.forEach(function (f) {
    var p = Pt(f.A[0], f.A[1], y0), q = Pt(f.B[0], f.B[1], y0), p1 = Pt(f.A[0], f.A[1], y1), q1 = Pt(f.B[0], f.B[1], y1);
    poly(g, [p, q, q1, p1], f.side ? col.right : col.left, true);
    if (o.win && q[0] - p[0] > 4) drawWindows(g, { win: o.win, litp: o.litp, rng: o.rng, cols: Math.max(1, Math.round((q[0] - p[0]) / 9)) }, f.side, p, q[0] - p[0], q[1] - p[1], y0, y1);
  });
  if (!o.noTop) poly(g, foot.map(function (p) { return Pt(p[0], p[1], y1); }), o.topCol || col.top, true);
}
function ngon(a, b, r, n, ph) { var o = []; for (var k = 0; k < n; k++) { var t = (ph || 0) + k / n * 6.28318; o.push([a + Math.cos(t) * r, b + Math.sin(t) * r]); } return o; }
function cone(g, ox, oy, foot, apex, y0, y1, col) {                  // a pyramid or spire: faces from the far side to the near
  var Pt = mkP(ox, oy), n = foot.length, faces = [], top = Pt(apex[0], apex[1], y1);
  for (var k = 0; k < n; k++) { var A = foot[k], B = foot[(k + 1) % n], mx = (A[0] + B[0]) / 2 - apex[0], my = (A[1] + B[1]) / 2 - apex[1]; faces.push({ A: A, B: B, d: mx + my, c: my > Math.abs(mx) ? col.left : mx > Math.abs(my) ? col.right : (mx + my > 0 ? col.left : col.top) }); }
  faces.sort(function (p, q) { return p.d - q.d; });
  faces.forEach(function (f) { poly(g, [Pt(f.A[0], f.A[1], y0), Pt(f.B[0], f.B[1], y0), top], f.c, true); });
}
function glow(g, x, y, r, rgb, a) { var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
function seg3(g, Pt, a, b, col, w) { var p = Pt(a[0], a[1], a[2]), q = Pt(b[0], b[1], b[2]); g.strokeStyle = col; g.lineWidth = w || 1; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
var ROOFC = [colorSet('#9a4a2c'), colorSet('#c98e5c'), colorSet('#7a3a24'), colorSet('#b98650'), colorSet('#3fae90')];
var WOOD = colorSet('#8a5a32'), STONE_ = colorSet('#c9a57c'), WHITE = colorSet('#f4ead8'), DARK = colorSet('#3a2a22'), GOLD = colorSet('#e8b64a'), RED = colorSet('#c8432a'), BLUE = colorSet('#2e86b6'), LEAF = colorSet('#3fb585'), PINE = colorSet('#2a8a66'), AMBER = colorSet('#f0b23a');
var LIT = { top: '#ffe2a8', hi: '#fff0c8', left: '#ffcf80', right: '#c89040' }, RUBBER = colorSet('#15110f');
var NS = { nostroke: true };

/* roofs that crown the special buildings */
function drawCrown(g, ox, oy, Pt, c, yy) {
  var col = ROOFC[c.tc == null ? 4 : c.tc], ins = c.caps && c.caps.length ? c.caps[c.caps.length - 1].ins : 0.06, a = ins, b = 1 - ins, s = b - a, q = [[a, a], [b, a], [b, b], [a, b]];
  if (c.top === 'pyr') { cone(g, ox, oy, q, [0.5, 0.5], yy, yy + FH * (1.6 + s * 3.4), col); tip(yy + FH * (1.6 + s * 3.4)); }
  else if (c.top === 'spire') { prism(g, ox, oy, ngon(0.5, 0.5, s * 0.34, 8, 0.39), yy, yy + FH * 1.4, STONE_, { win: 'win', litp: 0.6, rng: mulberry(5) }); cone(g, ox, oy, ngon(0.5, 0.5, s * 0.4, 8, 0.39), [0.5, 0.5], yy + FH * 1.4, yy + FH * 8, col); tip(yy + FH * 8); }
  else if (c.top === 'dome') { prism(g, ox, oy, ngon(0.5, 0.5, s * 0.44, 12, 0), yy, yy + FH * 0.9, STONE_); var R0 = s * 0.42, k; for (k = 0; k < 6; k++) { var r = R0 * Math.cos(k / 6.6 * 1.5708); prism(g, ox, oy, ngon(0.5, 0.5, r, 12, 0), yy + FH * (0.9 + k * 0.42), yy + FH * (1.32 + k * 0.42), col); } prism(g, ox, oy, ngon(0.5, 0.5, 0.06, 6, 0), yy + FH * 3.4, yy + FH * 4.1, LIT); tip(yy + FH * 4.1); }
  else if (c.top === 'gable') { var rr = FH * 1.5; poly(g, [Pt(a, a, yy), Pt(b, a, yy), Pt(b, 0.5, yy + rr), Pt(a, 0.5, yy + rr)], col.right, true); poly(g, [Pt(b, a, yy), Pt(b, b, yy), Pt(b, 0.5, yy + rr)], col.right, true); poly(g, [Pt(a, b, yy), Pt(b, b, yy), Pt(b, 0.5, yy + rr), Pt(a, 0.5, yy + rr)], col.top, true); }
  else if (c.top === 'barrel') { for (var n = 0; n < 7; n++) { var u0 = a + s * n / 7, u1 = a + s * (n + 1) / 7, h0 = Math.sin(n / 7 * 3.1416) * FH * 1.5, h1 = Math.sin((n + 1) / 7 * 3.1416) * FH * 1.5; poly(g, [Pt(u0, a, yy + h0), Pt(u1, a, yy + h1), Pt(u1, b, yy + h1), Pt(u0, b, yy + h0)], n < 4 ? col.top : col.right, true); poly(g, [Pt(u0, b, yy), Pt(u1, b, yy), Pt(u1, b, yy + h1), Pt(u0, b, yy + h0)], col.left, true); } }
  else if (c.top === 'saw') { for (var m = 0; m < 3; m++) { var v0 = a + s * m / 3, v1 = a + s * (m + 1) / 3; poly(g, [Pt(v0, a, yy), Pt(v1, a, yy + FH), Pt(v1, b, yy + FH), Pt(v0, b, yy)], col.top, true); poly(g, [Pt(v1, a, yy), Pt(v1, b, yy), Pt(v1, b, yy + FH), Pt(v1, a, yy + FH)], LIT.right, true); poly(g, [Pt(v0, b, yy), Pt(v1, b, yy), Pt(v1, b, yy + FH)], col.left, true); } }
  if (c.chim) { prism(g, ox, oy, ngon(0.7, 0.3, 0.09, 8, 0), yy, yy + FH * 6, ROOFC[0]); prism(g, ox, oy, ngon(0.7, 0.3, 0.1, 8, 0), yy + FH * 5.3, yy + FH * 5.7, WHITE); var sm = Pt(0.7, 0.3, yy + FH * 7); glow(g, sm[0] + 4, sm[1], 9, '214,196,176', 0.35); glow(g, sm[0] + 10, sm[1] - 6, 11, '214,196,176', 0.22); }
  else if (c.top === 'lantern') { prism(g, ox, oy, ngon(0.5, 0.5, s * 0.34, 8, 0.39), yy, yy + FH * 2.2, STONE_, { win: 'win', litp: 0.9, rng: mulberry(6) }); prism(g, ox, oy, ngon(0.5, 0.5, s * 0.4, 8, 0.39), yy + FH * 2.2, yy + FH * 2.5, col); cone(g, ox, oy, ngon(0.5, 0.5, s * 0.24, 8, 0.39), [0.5, 0.5], yy + FH * 2.5, yy + FH * 4.6, col); glow(g, Pt(0.5, 0.5, yy + FH)[0], Pt(0.5, 0.5, yy + FH)[1], 16, '255,206,130', 0.55); tip(yy + FH * 4.6); }
  else if (c.top === 'mansard') { var m0 = a + s * 0.2, m1 = b - s * 0.2, hh = FH * 2.2; poly(g, [Pt(a, b, yy), Pt(b, b, yy), Pt(m1, m1, yy + hh), Pt(m0, m1, yy + hh)], col.left, true); poly(g, [Pt(b, b, yy), Pt(b, a, yy), Pt(m1, m0, yy + hh), Pt(m1, m1, yy + hh)], col.right, true); poly(g, [Pt(m0, m0, yy + hh), Pt(m1, m0, yy + hh), Pt(m1, m1, yy + hh), Pt(m0, m1, yy + hh)], col.top, true); [0.34, 0.6].forEach(function (u) { box(g, ox, oy, u, u + 0.08, b - s * 0.1 - 0.04, b - s * 0.1 + 0.04, yy + FH * 0.5, yy + FH * 1.3, STONE_, { win: 'win', litp: 0.9, rng: mulberry(8), cols: 1 }); }); tip(yy + hh + 6); }
  else if (c.top === 'zig') { for (var z = 0; z < 4; z++) { var zi = a + s * (0.08 + z * 0.1), zj = b - s * (0.08 + z * 0.1); box(g, ox, oy, zi, zj, zi, zj, yy + z * FH * 0.9, yy + (z + 1) * FH * 0.9, z % 2 ? col : STONE_); } tip(yy + FH * 3.6); }
  else if (c.top === 'cluster') { [[a, a], [b - 0.14, a], [0.43, 0.43], [a, b - 0.14], [b - 0.14, b - 0.14]].forEach(function (p, n) { var h = FH * (n === 2 ? 3.4 : 1.5); box(g, ox, oy, p[0], p[0] + 0.14, p[1], p[1] + 0.14, yy, yy + h, STONE_); cone(g, ox, oy, [[p[0], p[1]], [p[0] + 0.14, p[1]], [p[0] + 0.14, p[1] + 0.14], [p[0], p[1] + 0.14]], [p[0] + 0.07, p[1] + 0.07], yy + h, yy + h + FH * (n === 2 ? 3 : 1.6), col); }); tip(yy + FH * 6.4); }
  else if (c.top === 'needle') { box(g, ox, oy, 0.38, 0.62, 0.38, 0.62, yy, yy + FH * 1.2, STONE_); for (var nq = 0; nq < 4; nq++) { var w2 = 0.05 - nq * 0.01; box(g, ox, oy, 0.5 - w2, 0.5 + w2, 0.5 - w2, 0.5 + w2, yy + FH * (1.2 + nq * 1.9), yy + FH * (3.1 + nq * 1.9), nq % 2 ? RED : WHITE, NS); } tip(yy + FH * 8.8); }
  else if (c.top === 'heli') { box(g, ox, oy, a + s * 0.12, b - s * 0.12, a + s * 0.12, b - s * 0.12, yy, yy + FH * 0.5, DARK); var hc = Pt(0.5, 0.5, yy + FH * 0.5 + 1); g.strokeStyle = '#f4d060'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(hc[0], hc[1], s * 16, s * 8, 0, 0, 6.3); g.stroke(); seg3(g, Pt, [0.44, 0.44, yy + FH * 0.5 + 1], [0.44, 0.56, yy + FH * 0.5 + 1], '#f4d060', 1.2); seg3(g, Pt, [0.56, 0.44, yy + FH * 0.5 + 1], [0.56, 0.56, yy + FH * 0.5 + 1], '#f4d060', 1.2); seg3(g, Pt, [0.44, 0.5, yy + FH * 0.5 + 1], [0.56, 0.5, yy + FH * 0.5 + 1], '#f4d060', 1.2); }
  function tip(y) { var p = Pt(0.5, 0.5, y); glow(g, p[0], p[1], 9, '255,214,150', 0.8); g.fillStyle = '#fff1cf'; g.fillRect(p[0] - 1, p[1] - 1, 2, 2); }
}
function drawBuilding(g, ox, oy, Pt, info, i, j, rng) {
  var pal = info.pal === -1 ? STAND : PAL[info.pal == null ? 0 : info.pal], ins = info.ins == null ? 0.03 : info.ins, hpxB = info.h * FH, caps = info.caps || [], k;
  var wm = info.win === 'none' ? 0 : (info.win || 'win');
  if (info.shape) {
    var foot = ngon(0.5, 0.5, info.shape === 'oct' ? 0.5 : 0.47, info.shape === 'oct' ? 8 : 16, info.shape === 'oct' ? 0.3927 : 0);
    prism(g, ox, oy, foot, 0, hpxB, pal, { win: wm, litp: 0.45, rng: rng, ws: info.ws });
    for (var f = 6; f < info.h; f += 6) prism(g, ox, oy, ngon(0.5, 0.5, info.shape === 'oct' ? 0.53 : 0.5, foot.length, info.shape === 'oct' ? 0.3927 : 0), f * FH - 1.5, f * FH + 1.5, STONE_, { noTop: true });
    drawCrown(g, ox, oy, Pt, info, hpxB);
    return;
  }
  var hideL = ins <= 0.05 ? floorsAt(i, j + 1) * FH : 0, hideR = ins <= 0.05 ? floorsAt(i + 1, j) * FH : 0;
  box(g, ox, oy, ins, 1 - ins, ins, 1 - ins, 0, hpxB, pal, { hideL: hideL, hideR: hideR, win: wm, litp: info.litp == null ? 0.35 : info.litp, rng: rng, cols: info.pier ? 4 : 3, piers: info.pier, ws: info.ws });
  if (info.orn && info.orn.length) drawOrn(g, ox, oy, Pt, info, hpxB, pal, ins, hideL, hideR);
  var yy = hpxB;
  if (info.corn && hpxB > FH * 4) box(g, ox, oy, ins - 0.025, 1 - ins + 0.025, ins - 0.025, 1 - ins + 0.025, hpxB - FH * 0.5, hpxB, pal);
  if (info.roof === 3) [[0.06, 0.06], [0.88, 0.06], [0.06, 0.88], [0.88, 0.88]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.07, q[1], q[1] + 0.07, hpxB, hpxB + FH * 1.7, pal, NS); box(g, ox, oy, q[0] + 0.02, q[0] + 0.05, q[1] + 0.02, q[1] + 0.05, hpxB + FH * 1.7, hpxB + FH * 2.3, pal, NS); });
  for (k = 0; k < caps.length; k++) { var c = caps[k]; box(g, ox, oy, c.ins, 1 - c.ins, c.ins, 1 - c.ins, yy, yy + c.fl * FH, pal, { win: wm && c.ins < 0.3 ? wm : 0, litp: 0.4, rng: rng, cols: 2, lamp: c.lamp && !info.top, ws: info.ws }); yy += c.fl * FH; }
  if (info.clock) { [[Pt(0.5, 0.97, hpxB - FH * 1.6)], [Pt(0.97, 0.5, hpxB - FH * 1.6)]].forEach(function (q) { var p = q[0]; glow(g, p[0], p[1], 12, '255,230,170', 0.6); g.fillStyle = '#fff2cc'; g.beginPath(); g.arc(p[0], p[1], 5.5, 0, 6.3); g.fill(); g.strokeStyle = '#3a2010'; g.lineWidth = 1; g.beginPath(); g.moveTo(p[0], p[1] - 4); g.lineTo(p[0], p[1]); g.lineTo(p[0] + 3, p[1] + 1); g.stroke(); }); }
  if (info.top) drawCrown(g, ox, oy, Pt, info, yy);
  else if (info.roof === 4 && !caps.length) {
    var WT = { top: '#8a5e38', hi: '#c08a58', left: '#5e3e22', right: '#2e1c0e' };
    [[0.3, 0.3], [0.62, 0.3], [0.3, 0.62], [0.62, 0.62]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.07, q[1], q[1] + 0.07, yy, yy + FH * 0.7, TRUNK, NS); });
    prism(g, ox, oy, ngon(0.5, 0.5, 0.26, 10, 0), yy + FH * 0.7, yy + FH * 1.8, WT); cone(g, ox, oy, ngon(0.5, 0.5, 0.28, 10, 0), [0.5, 0.5], yy + FH * 1.8, yy + FH * 2.5, DARK);
  } else if (info.roof >= 5 && !caps.length) drawRoofExtras(g, ox, oy, Pt, info, yy);
  else if (info.roof === 1 && !caps.length) box(g, ox, oy, 0.32, 0.68, 0.32, 0.68, yy, yy + FH * 0.8, pal);
  else if (info.roof === 2 && !caps.length) { box(g, ox, oy, 0.36, 0.64, 0.36, 0.64, yy, yy + FH * 1.2, { top: '#6a5238', hi: '#b08a5e', left: '#42321f', right: '#1f160d' }); box(g, ox, oy, 0.32, 0.68, 0.32, 0.68, yy + FH * 1.2, yy + FH * 1.5, pal); }
  if (info.term) { box(g, ox, oy, 0, 1, 0.14, 0.86, hpxB, hpxB + 4, ROOFC[4], NS); box(g, ox, oy, 0.3, 0.7, 0.35, 0.65, hpxB + 4, hpxB + 8, LIT, NS); }
  if (info.hangar != null) { var hh = Math.sin((info.hangar + 0.5) / 6 * 3.1416) * FH * 2.2; box(g, ox, oy, 0, 1, 0, 1, hpxB, hpxB + hh, ROOFC[3], NS); }
}

/* ----- trees, furniture and the small things that make a place ----- */
function tree(g, ox, oy, a, b, s, col) { box(g, ox, oy, a - 0.04 * s, a + 0.04 * s, b - 0.04 * s, b + 0.04 * s, 0, FH * 0.9 * s, TRUNK, NS); box(g, ox, oy, a - 0.23 * s, a + 0.23 * s, b - 0.23 * s, b + 0.23 * s, FH * 0.9 * s, FH * 2.2 * s, col); box(g, ox, oy, a - 0.14 * s, a + 0.14 * s, b - 0.14 * s, b + 0.14 * s, FH * 2.2 * s, FH * 3.1 * s, col); }
function pine(g, ox, oy, a, b, s, base) { base = base || 0; box(g, ox, oy, a - 0.03, a + 0.03, b - 0.03, b + 0.03, base, base + FH * 0.6 * s, TRUNK, NS); for (var k = 0; k < 3; k++) { var r = (0.27 - k * 0.07) * s; cone(g, ox, oy, [[a - r, b - r], [a + r, b - r], [a + r, b + r], [a - r, b + r]], [a, b], base + FH * (0.5 + k * 0.8) * s, base + FH * (2 + k * 0.85) * s, PINE); } }
function lampost(g, Pt, a, b) { seg3(g, Pt, [a, b, 0], [a, b, FH * 1.5], '#5a3a24', 1.2); var p = Pt(a, b, FH * 1.6); glow(g, p[0], p[1], 10, '255,200,120', 0.7); g.fillStyle = '#fff0c8'; g.fillRect(p[0] - 1, p[1] - 1, 2.4, 2.4); }
function person(g, ox, oy, a, b, ci, h) { box(g, ox, oy, a - 0.03, a + 0.03, b - 0.03, b + 0.03, h || 0, (h || 0) + FH * 0.55, colorSet(['#a03a3a', '#2a4a6a', '#c89040', '#4a6a3a', '#d8d0c0'][ci % 5]), NS); box(g, ox, oy, a - 0.022, a + 0.022, b - 0.022, b + 0.022, (h || 0) + FH * 0.55, (h || 0) + FH * 0.8, colorSet('#c88a5c'), NS); }
var UMB = ['#e0552f', '#f0b23a', '#c23a3a'].map(colorSet), FLW = ['#ff5aa0', '#ffd23a', '#5ad0e0', '#ff8a3a', '#b06aff'];
function drawDeco(g, ox, oy, Pt, info, i, j, rng) {
  var d = info.deco, uv = info.uv || 0, k, rot = info.rot;
  function B(a0, a1, b0, b1, y0, y1, col) { if (rot) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, NS); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, NS); }
  if (d === 'tree') tree(g, ox, oy, 0.35 + rng() * 0.3, 0.35 + rng() * 0.3, 0.9 + rng() * 0.3, TREE[info.tv != null ? info.tv : Math.floor(rng() * 3)]);
  else if (d === 'pine') { pine(g, ox, oy, 0.3 + rng() * 0.4, 0.3 + rng() * 0.4, 0.8 + rng() * 0.5); if (rng() < 0.4) pine(g, ox, oy, 0.7, 0.75, 0.6); }
  else if (d === 'palm') { var a = 0.4 + rng() * 0.2, b = 0.4 + rng() * 0.2; seg3(g, Pt, [a, b, 0], [a + 0.05, b, FH * 2.6], '#7a4c26', 2.4); for (k = 0; k < 6; k++) { var an = k * 1.047 + rng(); seg3(g, Pt, [a + 0.05, b, FH * 2.6], [a + 0.05 + Math.cos(an) * 0.34, b + Math.sin(an) * 0.34, FH * 2.05], '#4fbf7a', 2.2); } }
  else if (d === 'bench') { [0.3, 0.7].forEach(function (q) { B(0.18, 0.82, q - 0.05, q + 0.05, FH * 0.15, FH * 0.38, WOOD); B(0.18, 0.82, q - 0.07, q - 0.04, FH * 0.38, FH * 0.8, WOOD); }); }
  else if (d === 'cafe') { [[0.3, 0.3], [0.7, 0.68]].forEach(function (c) { B(c[0] - 0.03, c[0] + 0.03, c[1] - 0.03, c[1] + 0.03, 0, FH * 0.5, WOOD); B(c[0] - 0.12, c[0] + 0.12, c[1] - 0.12, c[1] + 0.12, FH * 0.5, FH * 0.62, STONE_); B(c[0] - 0.2, c[0] - 0.14, c[1] - 0.04, c[1] + 0.04, 0, FH * 0.36, RED); B(c[0] + 0.14, c[0] + 0.2, c[1] - 0.04, c[1] + 0.04, 0, FH * 0.36, RED); }); if (info.uv >= 0) { B(0.49, 0.51, 0.49, 0.51, 0, FH * 1.5, TRUNK); cone(g, ox, oy, ngon(0.5, 0.5, 0.3, 8, 0), [0.5, 0.5], FH * 1.45, FH * 2, UMB[uv % 3]); } }
  else if (d === 'planter') { B(0.12, 0.88, 0.4, 0.6, 0, FH * 0.45, WOOD); for (k = 0; k < 8; k++) { var fp = rot ? Pt(0.5, 0.16 + k * 0.09, FH * 0.55) : Pt(0.16 + k * 0.09, 0.5, FH * 0.55); g.fillStyle = FLW[(k + uv) % 5]; g.fillRect(fp[0] - 1.2, fp[1] - 1.2, 2.4, 2.4); } }
  else if (d === 'flowers') { for (k = 0; k < 16; k++) { var f2 = Pt(0.15 + rng() * 0.7, 0.15 + rng() * 0.7, 1.5); g.fillStyle = FLW[(uv + (k % 7 === 0 ? 1 : 0)) % 5]; g.fillRect(f2[0] - 1, f2[1] - 1, 2, 2); } }
  else if (d === 'towel') { var tw = rot ? [0.3, 0.7, 0.18, 0.82] : [0.18, 0.82, 0.3, 0.7]; poly(g, [Pt(tw[0], tw[2], 0.5), Pt(tw[1], tw[2], 0.5), Pt(tw[1], tw[3], 0.5), Pt(tw[0], tw[3], 0.5)], ['#e0552f', '#2e86b6', '#f0b23a'][uv], true); person(g, ox, oy, 0.5, 0.5, uv + 1, 0); }
  else if (d === 'net') { var POST = WHITE; B(0.49, 0.51, 0.06, 0.1, 0, FH * 1.6, POST); B(0.49, 0.51, 0.9, 0.94, 0, FH * 1.6, POST); B(0.495, 0.505, 0.1, 0.9, FH * 1.05, FH * 1.5, STONE_); }
  else if (d === 'tower') { [[0.3, 0.3], [0.62, 0.3], [0.3, 0.62], [0.62, 0.62]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.06, q[1], q[1] + 0.06, 0, FH * 1.4, WOOD, NS); }); box(g, ox, oy, 0.24, 0.76, 0.24, 0.76, FH * 1.4, FH * 1.55, WOOD); box(g, ox, oy, 0.3, 0.7, 0.3, 0.7, FH * 1.55, FH * 2.6, WHITE); box(g, ox, oy, 0.26, 0.74, 0.26, 0.74, FH * 2.6, FH * 2.85, RED); }
  else if (d === 'lounger') { [0.3, 0.68].forEach(function (q) { B(0.15, 0.85, q - 0.09, q + 0.09, 0, FH * 0.25, [UMB[0], UMB[1], BLUE][uv]); }); }
  else if (d === 'umbrella') { seg3(g, Pt, [0.45, 0.45, 0], [0.45, 0.45, FH * 1.3], '#5a3a24', 1.2); cone(g, ox, oy, ngon(0.45, 0.45, 0.34, 8, 0), [0.45, 0.45], FH * 1.05, FH * 1.7, UMB[uv]); person(g, ox, oy, 0.75, 0.7, uv + 2, 0); }
  else if (d === 'hut') { box(g, ox, oy, 0.2, 0.8, 0.2, 0.8, 0, FH * 1.3, [BLUE, RED, AMBER, WHITE][Math.floor(rng() * 4)]); cone(g, ox, oy, [[0.14, 0.14], [0.86, 0.14], [0.86, 0.86], [0.14, 0.86]], [0.5, 0.5], FH * 1.3, FH * 2.4, WHITE); }
  else if (d === 'castleS') { var SA = colorSet('#d6a766'); box(g, ox, oy, 0.3, 0.7, 0.3, 0.7, 0, 3, SA); [[0.3, 0.3], [0.6, 0.3], [0.3, 0.6], [0.6, 0.6]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.1, q[1], q[1] + 0.1, 3, 8, SA, NS); }); person(g, ox, oy, 0.82, 0.5, 2, 0); }
  else if (d === 'lampost') lampost(g, Pt, 0.5, 0.5);
  else if (d === 'cart') { box(g, ox, oy, 0.34, 0.66, 0.4, 0.6, FH * 0.15, FH * 0.8, WHITE); seg3(g, Pt, [0.5, 0.5, FH * 0.8], [0.5, 0.5, FH * 1.7], '#5a3a24'); cone(g, ox, oy, ngon(0.5, 0.5, 0.28, 8, 0), [0.5, 0.5], FH * 1.6, FH * 2.1, UMB[uv]); person(g, ox, oy, 0.78, 0.52, uv, 0); }
  else if (d === 'stall') { box(g, ox, oy, 0.18, 0.82, 0.25, 0.75, 0, FH * 0.6, WOOD); seg3(g, Pt, [0.2, 0.75, 0], [0.2, 0.75, FH * 1.6], '#5a3a24'); seg3(g, Pt, [0.8, 0.75, 0], [0.8, 0.75, FH * 1.6], '#5a3a24'); for (k = 0; k < 4; k++) box(g, ox, oy, 0.14 + k * 0.18, 0.32 + k * 0.18, 0.2, 0.82, FH * 1.6, FH * 1.85, k % 2 ? WHITE : UMB[uv], NS); for (k = 0; k < 6; k++) { var p = Pt(0.25 + k * 0.1, 0.5 + (k % 2) * 0.12, FH * 0.7); g.fillStyle = FLW[(k + uv) % 5]; g.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4); } }
  else if (d === 'picnic') { poly(g, [Pt(0.22, 0.22, 0.6), Pt(0.78, 0.22, 0.6), Pt(0.78, 0.78, 0.6), Pt(0.22, 0.78, 0.6)], ['#c8432a', '#2e86b6', '#e8e0d0'][uv], true); person(g, ox, oy, 0.34, 0.4, uv, 0); person(g, ox, oy, 0.66, 0.6, uv + 2, 0); box(g, ox, oy, 0.45, 0.57, 0.3, 0.4, 0.6, 4, WOOD, NS); }
  else if (d === 'kite') { person(g, ox, oy, 0.7, 0.7, i & 3, 0); seg3(g, Pt, [0.7, 0.7, FH * 0.6], [0.3, 0.2, FH * 8], 'rgba(255,240,215,.45)', 0.7); var kp = Pt(0.3, 0.2, FH * 8); poly(g, [[kp[0], kp[1] - 7], [kp[0] + 5, kp[1]], [kp[0], kp[1] + 9], [kp[0] - 5, kp[1]]], FLW[(i + j) & 3], true); }
  else if (d === 'cabin') { box(g, ox, oy, 0.14, 0.86, 0.2, 0.8, 0, FH * 1.5, WOOD); poly(g, [Pt(0.6, 0.8, 4), Pt(0.76, 0.8, 4), Pt(0.76, 0.8, 10), Pt(0.6, 0.8, 10)], '#ffd98a'); var wp = Pt(0.68, 0.8, 7); glow(g, wp[0], wp[1], 10, '255,200,110', 0.55); poly(g, [Pt(0.1, 0.14, FH * 1.5), Pt(0.9, 0.14, FH * 1.5), Pt(0.9, 0.5, FH * 2.8), Pt(0.1, 0.5, FH * 2.8)], ROOFC[2].right, true); poly(g, [Pt(0.9, 0.14, FH * 1.5), Pt(0.9, 0.86, FH * 1.5), Pt(0.9, 0.5, FH * 2.8)], WOOD.right, true); poly(g, [Pt(0.1, 0.86, FH * 1.5), Pt(0.9, 0.86, FH * 1.5), Pt(0.9, 0.5, FH * 2.8), Pt(0.1, 0.5, FH * 2.8)], ROOFC[2].top, true); box(g, ox, oy, 0.28, 0.38, 0.34, 0.44, FH * 2, FH * 3.3, STONE_, NS); var cs = Pt(0.33, 0.39, FH * 4.2); glow(g, cs[0] + 3, cs[1], 8, '220,205,190', 0.35); }
  else if (d === 'camp') { cone(g, ox, oy, [[0.15, 0.15], [0.55, 0.15], [0.55, 0.55], [0.15, 0.55]], [0.35, 0.35], 0, FH * 1.6, [AMBER, BLUE, RED][(i + j * 3) & 1]); var fr = Pt(0.72, 0.7, 3); glow(g, fr[0], fr[1], 16, '255,150,60', 0.75); g.fillStyle = '#ffd060'; g.fillRect(fr[0] - 1.5, fr[1] - 3, 3, 4); person(g, ox, oy, 0.9, 0.62, 1, 0); person(g, ox, oy, 0.62, 0.9, 3, 0); }
  else if (d === 'ducks') { for (k = 0; k < 3; k++) { var da = 0.25 + rng() * 0.5, db = 0.25 + rng() * 0.5; box(g, ox, oy, da - 0.05, da + 0.05, db - 0.035, db + 0.035, 0, 3, WHITE, NS); box(g, ox, oy, da + 0.02, da + 0.06, db - 0.02, db + 0.02, 3, 5.5, AMBER, NS); seg3(g, Pt, [da - 0.06, db, 0.5], [da - 0.2, db, 0.5], 'rgba(190,240,240,.35)'); } }
  else if (d === 'rowboat') { var bc = [RED, WOOD, BLUE][info.tv || 0]; prism(g, ox, oy, [[0.15, 0.5], [0.3, 0.38], [0.7, 0.38], [0.85, 0.5], [0.7, 0.62], [0.3, 0.62]], 0, 4, bc, { topCol: '#e8d0a8' }); person(g, ox, oy, 0.4, 0.5, i & 3, 2); person(g, ox, oy, 0.62, 0.5, j & 3, 2); seg3(g, Pt, [0.5, 0.2, 1], [0.5, 0.8, 1], '#d9a468'); }
  else if (d === 'ball') person(g, ox, oy, 0.5, 0.5, 4, 0);
  else if (d === 'parked') { var pc = [WHITE, DARK, BLUE, RED, STONE_][Math.floor(rng() * 5)]; box(g, ox, oy, 0.36, 0.64, 0.2, 0.78, 1, 4, pc, NS); box(g, ox, oy, 0.38, 0.62, 0.34, 0.62, 4, 6.5, pc, NS); }
}
/* park landmarks, airport and harbour pieces: the bigger one-offs */
function drawFeature(g, ox, oy, Pt, f) {
  var k;
  if (f === 'fountain') { prism(g, ox, oy, ngon(0.5, 0.5, 1.0, 16, 0), 0, 5, STONE_, { topCol: '#1c7a94' }); prism(g, ox, oy, ngon(0.5, 0.5, 0.34, 10, 0), 5, 14, STONE_, { topCol: '#2c9ab4' }); prism(g, ox, oy, ngon(0.5, 0.5, 0.12, 8, 0), 14, 22, STONE_); for (k = 0; k < 10; k++) { var an = k * 0.628, p = Pt(0.5, 0.5, 36), q = Pt(0.5 + Math.cos(an) * 0.6, 0.5 + Math.sin(an) * 0.6, 6); g.strokeStyle = 'rgba(200,240,250,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo((p[0] + q[0]) / 2, p[1] - 8, q[0], q[1]); g.stroke(); } var gp = Pt(0.5, 0.5, 24); glow(g, gp[0], gp[1], 24, '170,235,250', 0.35); }
  else if (f === 'carousel') { prism(g, ox, oy, ngon(0.5, 0.5, 0.95, 14, 0), 0, 4, ROOFC[1]); for (k = 0; k < 10; k++) { var a2 = k * 0.628, x = 0.5 + Math.cos(a2) * 0.75, y = 0.5 + Math.sin(a2) * 0.75; seg3(g, Pt, [x, y, 4], [x, y, 24], '#e8b64a', 1.2); box(g, ox, oy, x - 0.07, x + 0.07, y - 0.04, y + 0.04, 9 + (k % 2) * 3, 14 + (k % 2) * 3, [WHITE, RED, BLUE, AMBER][k % 4], NS); } prism(g, ox, oy, ngon(0.5, 0.5, 0.18, 8, 0), 4, 24, RED); for (k = 0; k < 12; k++) { var t0 = k / 12 * 6.2832, t1 = (k + 1) / 12 * 6.2832; if (Math.sin(t0 + 0.26) + Math.cos(t0 + 0.26) < -0.6) continue; poly(g, [Pt(0.5 + Math.cos(t0), 0.5 + Math.sin(t0), 24), Pt(0.5 + Math.cos(t1), 0.5 + Math.sin(t1), 24), Pt(0.5, 0.5, 42)], k % 2 ? '#f4ead8' : '#c8432a', true); } for (k = 0; k < 16; k++) { var a3 = k * 0.3927, lp = Pt(0.5 + Math.cos(a3), 0.5 + Math.sin(a3), 24); g.fillStyle = '#ffe9a8'; g.fillRect(lp[0] - 1, lp[1], 2, 2); } var cg = Pt(0.5, 0.5, 16); glow(g, cg[0], cg[1], 40, '255,200,110', 0.3); }
  else if (f === 'gazebo') { prism(g, ox, oy, ngon(0.5, 0.5, 0.9, 8, 0.39), 0, 5, STONE_); for (k = 0; k < 8; k++) { var a4 = k * 0.785 + 0.39, x2 = 0.5 + Math.cos(a4) * 0.75, y2 = 0.5 + Math.sin(a4) * 0.75; if (Math.sin(a4) + Math.cos(a4) < -0.2) seg3(g, Pt, [x2, y2, 5], [x2, y2, 26], '#f4ead8', 2); } person(g, ox, oy, 0.4, 0.45, 0, 5); person(g, ox, oy, 0.62, 0.55, 1, 5); for (k = 0; k < 8; k++) { var a5 = k * 0.785 + 0.39, x3 = 0.5 + Math.cos(a5) * 0.75, y3 = 0.5 + Math.sin(a5) * 0.75; if (Math.sin(a5) + Math.cos(a5) >= -0.2) seg3(g, Pt, [x3, y3, 5], [x3, y3, 26], '#f4ead8', 2); } cone(g, ox, oy, ngon(0.5, 0.5, 0.95, 8, 0.39), [0.5, 0.5], 26, 46, ROOFC[4]); for (k = 0; k < 14; k++) { var a6 = k * 0.45, lp2 = Pt(0.5 + Math.cos(a6) * 0.9, 0.5 + Math.sin(a6) * 0.9, 24); g.fillStyle = '#ffe9a8'; g.fillRect(lp2[0] - 1, lp2[1], 2, 2); } var zg = Pt(0.5, 0.5, 12); glow(g, zg[0], zg[1], 36, '255,200,110', 0.35); }
  else if (f === 'castle') { box(g, ox, oy, -0.3, 1.3, -0.3, 1.3, 0, FH * 1.4, STONE_); box(g, ox, oy, 0.0, 1.0, 0.0, 1.0, FH * 1.4, FH * 4, STONE_, { win: 'win', litp: 0.55, rng: mulberry(9), cols: 4 }); [[-0.25, -0.25], [0.95, -0.25], [-0.25, 0.95], [0.95, 0.95]].forEach(function (q, n) { prism(g, ox, oy, ngon(q[0] + 0.15, q[1] + 0.15, 0.22, 8, 0.39), FH * 1.4, FH * (n === 0 ? 7.5 : 5), STONE_, { win: 'win', litp: 0.4, rng: mulberry(n) }); cone(g, ox, oy, ngon(q[0] + 0.15, q[1] + 0.15, 0.27, 8, 0.39), [q[0] + 0.15, q[1] + 0.15], FH * (n === 0 ? 7.5 : 5), FH * (n === 0 ? 10.5 : 7), ROOFC[4]); }); cone(g, ox, oy, [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]], [0.5, 0.5], FH * 4, FH * 6.4, ROOFC[2]); }
  else if (f === 'playground') { poly(g, [Pt(-0.4, -0.4, 0.4), Pt(1.4, -0.4, 0.4), Pt(1.4, 1.4, 0.4), Pt(-0.4, 1.4, 0.4)], '#c8743a', true); box(g, ox, oy, 0.0, 0.3, 0.0, 0.3, 0, FH * 1.6, BLUE); poly(g, [Pt(0.3, 0.05, FH * 1.6), Pt(0.3, 0.25, FH * 1.6), Pt(1.0, 0.25, 2), Pt(1.0, 0.05, 2)], '#f0b23a', true); [0.2, 1.0].forEach(function (a) { seg3(g, Pt, [a, 0.9, 0], [a, 0.9, FH * 2], '#e0552f', 2); }); seg3(g, Pt, [0.2, 0.9, FH * 2], [1.0, 0.9, FH * 2], '#e0552f', 2); seg3(g, Pt, [0.45, 0.9, FH * 2], [0.45, 1.0, FH * 0.6], '#f4ead8'); seg3(g, Pt, [0.75, 0.9, FH * 2], [0.75, 0.82, FH * 0.6], '#f4ead8'); person(g, ox, oy, 0.45, 1.0, 2, 4); person(g, ox, oy, 0.75, 0.82, 0, 4); person(g, ox, oy, 0.9, 0.2, 1, 0); }
  else if (f === 'tower') { prism(g, ox, oy, ngon(0.5, 0.5, 0.22, 10, 0), 0, FH * 9, STONE_); prism(g, ox, oy, ngon(0.5, 0.5, 0.5, 10, 0), FH * 9, FH * 10.4, LIT); prism(g, ox, oy, ngon(0.5, 0.5, 0.58, 10, 0), FH * 10.4, FH * 10.9, RED); seg3(g, Pt, [0.5, 0.5, FH * 10.9], [0.5, 0.5, FH * 13], '#d8d0c0'); var tp = Pt(0.5, 0.5, FH * 13); glow(g, tp[0], tp[1], 10, '255,70,50', 0.9); }
}
/* a parked airliner, nose toward the terminal (+j) */
function drawJet(g, ox, oy) {
  var body = WHITE;
  prism(g, ox, oy, [[0.4, -1.3], [0.6, -1.3], [0.64, 1.1], [0.56, 1.5], [0.44, 1.5], [0.36, 1.1]], 6, 13, body);
  prism(g, ox, oy, [[0.4, 0.25], [-0.9, -0.3], [-0.9, -0.5], [0.4, -0.3]], 8, 9.5, STONE_); prism(g, ox, oy, [[0.6, 0.25], [1.9, -0.3], [1.9, -0.5], [0.6, -0.3]], 8, 9.5, STONE_);
  prism(g, ox, oy, [[0.42, -1.05], [0.0, -1.35], [0.0, -1.45], [0.42, -1.35]], 11, 12, STONE_); prism(g, ox, oy, [[0.58, -1.05], [1.0, -1.35], [1.0, -1.45], [0.58, -1.35]], 11, 12, STONE_);
  prism(g, ox, oy, [[0.48, -1.35], [0.52, -1.35], [0.52, -1.0], [0.48, -1.0]], 13, 23, RED);
  box(g, ox, oy, -0.05, 0.15, -0.15, 0.2, 4, 8, DARK, NS); box(g, ox, oy, 0.85, 1.05, -0.15, 0.2, 4, 8, DARK, NS);
}

/* ----- ground ----- */
function quad(g, Pt, a0, a1, b0, b1, col) { poly(g, [Pt(a0, b0, 0), Pt(a1, b0, 0), Pt(a1, b1, 0), Pt(a0, b1, 0)], col, true); }
var ASPH = '#241811', KERB = 'rgba(255,244,225,.65)', YEL = 'rgba(245,180,70,.75)', MARK = 'rgba(255,240,215,.55)';
function drawCityRoad(g, Pt, info, i, j, rng) {
  var hw = info.art ? 0.86 : 0.58, k;
  quad(g, Pt, 0, 1, 0, 1, GROUND.walk);
  if (info.road === 'x' && !info.node) { quad(g, Pt, 0, 1, 0, 1, ASPH); return; }   // a road tile painted in build mode
  if (info.road === 'x') {
    var nd = info.node, wx = i < XL(nd.n), ny = j < YL(nd.m), hwX = artX(nd.n) ? 0.86 : 0.58, hwY = artY(nd.m) ? 0.86 : 0.58;
    var a0 = wx ? 1 - hwX : 0, a1 = wx ? 1 : hwX, b0 = ny ? 1 - hwY : 0, b1 = ny ? 1 : hwY;
    quad(g, Pt, a0, a1, b0, b1, ASPH);
    var armA = nd.arms[wx ? 2 : 0], armB = nd.arms[ny ? 3 : 1];
    if (armA) quad(g, Pt, 0, 1, b0, b1, ASPH);
    if (armB) quad(g, Pt, a0, a1, 0, 1, ASPH);
    if (degree(nd.n, nd.m) >= 3) {                              // zebra crossings on each arm
      if (armA) for (k = 0; k < 5; k++) { var v = b0 + (b1 - b0) * (k + 0.2) / 5, u = wx ? 0.06 : 0.74; quad(g, Pt, u, u + 0.2, v, v + (b1 - b0) * 0.11, MARK); }
      if (armB) for (k = 0; k < 5; k++) { var u2 = a0 + (a1 - a0) * (k + 0.2) / 5, v2 = ny ? 0.06 : 0.74; quad(g, Pt, u2, u2 + (a1 - a0) * 0.11, v2, v2 + 0.2, MARK); }
    }
    return;
  }
  var J = info.road === 'j', s = info.side, lo = s ? 0 : 1 - hw, hi = s ? hw : 1, seam = s ? 0.015 : 0.985;
  function R(c0, c1, l0, l1, col) { if (J) quad(g, Pt, c0, c1, l0, l1, col); else quad(g, Pt, l0, l1, c0, c1, col); }
  function ln(c, col, w, dash) { g.strokeStyle = col; g.lineWidth = w || 1; if (dash) g.setLineDash(dash); var p = J ? Pt(c, 0, 0) : Pt(0, c, 0), q = J ? Pt(c, 1, 0) : Pt(1, c, 0); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]); }
  R(lo, hi, 0, 1, ASPH);
  ln(s ? hw : 1 - hw, KERB, 1.2);
  if (info.art) { ln(s ? 0.04 : 0.96, YEL, 0.9); ln(s ? 0.42 : 0.58, MARK, 0.8, [5, 6]); } else ln(seam, YEL, 0.9, [4, 5]);
  var w = s ? (1 + hw) / 2 : (1 - hw) / 2;
  if ((J ? j : i) % 3 === 0 && !info.metroRoad) { var p = J ? Pt(w, 0.5, 0) : Pt(0.5, w, 0); lamp(g, function () { return p; }, 0, 0); }
}
/* flat stretches of highway and ramp: all the shoulders first, then all the asphalt, then paint, so roads that meet run into each other */
function drawFlatRibbons(g, Pt, list, i, j) {
  function quadOf(p, extra) {
    if (p.cls === 'bulb') { var o = []; for (var q = 0; q < 20; q++) { var th = q / 20 * 6.2832, r = p.w / 2 + extra; o.push(Pt(p.a[0] + Math.cos(th) * r - i, p.a[1] + Math.sin(th) * r - j, 0)); } return o; }
    var a = p.a, b = p.b, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * (p.w / 2 + extra), ny = dx / l * (p.w / 2 + extra), ex = dx / l * 0.05, ey = dy / l * 0.05;
    return [Pt(a[0] - ex + nx - i, a[1] - ey + ny - j, 0), Pt(b[0] + ex + nx - i, b[1] + ey + ny - j, 0), Pt(b[0] + ex - nx - i, b[1] + ey - ny - j, 0), Pt(a[0] - ex - nx - i, a[1] - ey - ny - j, 0)];
  }
  list.forEach(function (p) { poly(g, quadOf(p, p.cls === 'drive' ? 0 : p.w < 1 ? 0.08 : 0.13), p.cls === 'city' || p.cls === 'bulb' || p.cls === 'lane' ? GROUND.walk : '#b89674', true); });
  list.forEach(function (p) { if (p.cls !== 'drive') poly(g, quadOf(p, 0.02), ASPH, true); });
  g.lineWidth = 0.9;
  list.forEach(function (p) {
    if ((p.cls !== 'hw' && p.cls !== 'city') || p.n % 4 > 1) return;
    g.strokeStyle = p.cls === 'city' ? YEL : MARK; var a = Pt(p.a[0] - i, p.a[1] - j, 0), b = Pt(p.b[0] - i, p.b[1] - j, 0); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  });
}
function groundBase(info, i, j) {
  if (info.air && info.g === 'grass') return '#2a6a42';
  if (info.g === 'tarmac') return '#2b201a';
  if (info.g === 'apron') return '#6a5644';
  if (info.g === 'mount') return '#2a5a3c';
  if (info.g === 'water') return info.pond ? '#14667c' : GROUND.water;
  return GROUND[info.g] || GROUND.pave;
}
function drawGround(g, Pt, info, i, j, rng, ribs) {
  var k, gk = info.g;
  quad(g, Pt, 0, 1, 0, 1, groundBase(info, i, j));
  if (gk === 'road' && !info.air) {
    drawCityRoad(g, Pt, info, i, j, rng);
    if (info.mouth) for (k = 0; k < 4; k++) { var m0 = info.mouth.dir > 0 ? k / 4 : 1 - k / 4, m1 = info.mouth.dir > 0 ? 1 : 0, lo = info.mouth.side ? 0 : 0.14, hi = info.mouth.side ? 0.86 : 1; quad(g, Pt, Math.min(m0, m1), Math.max(m0, m1), lo, hi, 'rgba(0,0,0,.22)'); }   // the road goes down into shadow
  }
  else if (info.rail) drawRails(g, Pt, info, j);
  else if (info.court) courtLines(g, Pt, info);
  else if (info.alley) { var aj = info.road === 'j'; quad(g, Pt, aj ? 0.36 : 0, aj ? 0.64 : 1, aj ? 0 : 0.36, aj ? 1 : 0.64, GROUND.road); if (rng() < 0.2) lamp(g, Pt, aj ? 0.2 : 0.12, aj ? 0.12 : 0.2); }
  else if (gk === 'water') {
    if (info.tube) { if (info.tube === 'i') quad(g, Pt, 0, 1, 0.2, 0.8, 'rgba(4,20,28,.28)'); else quad(g, Pt, 0.2, 0.8, 0, 1, 'rgba(4,20,28,.28)'); }
    for (k = 0; k < 4; k++) { var p = Pt(0.1 + rng() * 0.8, 0.1 + rng() * 0.8, 0); g.fillStyle = rng() < 0.4 ? 'rgba(255,170,90,.3)' : 'rgba(120,225,235,.24)'; g.fillRect(p[0] - 5, p[1], 4 + rng() * 7, 1); }
    if (info.fountain) { var c = Pt(0.5, 0.5, 0); g.fillStyle = 'rgba(200,235,240,.85)'; g.fillRect(c[0] - 1, c[1] - 8, 2, 8); g.fillRect(c[0] - 3, c[1] - 5, 6, 1); }
  } else if (gk === 'sand') {
    for (k = 0; k < 9; k++) { var sp = Pt(rng(), rng(), 0); g.fillStyle = rng() < 0.5 ? 'rgba(255,230,170,.55)' : 'rgba(150,100,50,.4)'; g.fillRect(sp[0], sp[1], 1.3, 1); }
  } else if (gk === 'grass' || gk === 'mount') {
    for (k = 0; k < 8; k++) { var s2 = Pt(rng(), rng(), 0); g.fillStyle = rng() < 0.5 ? 'rgba(130,220,150,.35)' : 'rgba(8,40,26,.45)'; g.fillRect(s2[0], s2[1], 1.2, 1); }
  } else if (gk === 'field') quad(g, Pt, 0, 1, 0, 1, info.stripe ? '#2d8c58' : '#237a4d');
  else if (gk === 'tarmac') {
    var W = 'rgba(255,240,215,.8)';
    if (info.runway != null) {
      var w = info.runway;
      if (w === 0) quad(g, Pt, 0, 1, 0.14, 0.2, W);
      if (w === 3) quad(g, Pt, 0, 1, 0.8, 0.86, W);
      if (w === 1 && info.rx % 4 < 2) quad(g, Pt, 0, 1, 0.96, 1, W);
      if (info.rx === 1 || info.rx === info.rw - 2) for (k = 0; k < 3; k++) quad(g, Pt, 0.1, 0.9, 0.12 + k * 0.3, 0.26 + k * 0.3, W);
      if (info.rx % 3 === 0 && (w === 0 || w === 3)) { var lp = Pt(0.5, w === 0 ? 0.04 : 0.96, 1); glow(g, lp[0], lp[1], 6, '255,220,130', 0.9); }
    } else { if (info.taxi === 'j') quad(g, Pt, 0.47, 0.53, 0, 1, YEL); else quad(g, Pt, 0, 1, 0.47, 0.53, YEL); if ((i + j) % 4 === 0) { var bl = Pt(0.1, 0.1, 1); glow(g, bl[0], bl[1], 5, '90,170,255', 0.9); } }
  } else if (gk === 'apron') { g.strokeStyle = 'rgba(30,20,12,.35)'; g.lineWidth = 0.7; var t0 = Pt(0, 0, 0), t1 = Pt(1, 0, 0), t2 = Pt(0, 1, 0); g.beginPath(); g.moveTo(t2[0], t2[1]); g.lineTo(t0[0], t0[1]); g.lineTo(t1[0], t1[1]); g.stroke(); if (info.deco === 'plane' || info.stand) quad(g, Pt, 0.48, 0.52, 0, 1, YEL); }
  else if (info.lot) { g.strokeStyle = 'rgba(255,240,215,.3)'; g.lineWidth = 1; g.beginPath(); for (k = 0; k < 5; k++) { var l0 = Pt(0.25, k * 0.25, 0), l1 = Pt(0.75, k * 0.25, 0); g.moveTo(l0[0], l0[1]); g.lineTo(l1[0], l1[1]); } g.stroke(); }
  else {
    if (info.promen) { quad(g, Pt, 0, 1, 0, 1, GROUND.walk); g.strokeStyle = 'rgba(70,50,30,.3)'; g.lineWidth = 0.6; g.beginPath(); for (k = 1; k < 4; k++) { var q0 = Pt(k / 4, 0, 0), q1 = Pt(k / 4, 1, 0); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); } g.stroke(); }
    else if (info.park) { quad(g, Pt, 0, 1, 0, 1, '#8a6a48'); for (k = 0; k < 8; k++) { var s3 = Pt(rng(), rng(), 0); g.fillStyle = 'rgba(255,230,190,.3)'; g.fillRect(s3[0], s3[1], 1.4, 1); } }
    else { g.strokeStyle = 'rgba(240,170,100,.14)'; g.lineWidth = 1; g.beginPath(); var a0 = Pt(0, 0.5, 0), a1 = Pt(1, 0.5, 0), a2 = Pt(0.5, 0, 0), a3 = Pt(0.5, 1, 0); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.moveTo(a2[0], a2[1]); g.lineTo(a3[0], a3[1]); g.stroke(); }
  }
  if (ribs.length) drawFlatRibbons(g, Pt, ribs, i, j);
  /* shorelines: surf where the sea meets sand, a stone lip where it meets anything built, a soft bank on grass */
  if (gk !== 'water') {
    var sides = [[i + 1, j, [1, 0], [1, 1]], [i, j + 1, [0, 1], [1, 1]], [i - 1, j, [0, 0], [0, 1]], [i, j - 1, [0, 0], [1, 0]]];
    for (k = 0; k < 4; k++) {
      var sd = sides[k]; if (!isWater(sd[0], sd[1])) continue;
      var A = sd[2], B = sd[3], inx = (i - sd[0]) * 0.1, iny = (j - sd[1]) * 0.1;
      if (gk === 'sand') { poly(g, [Pt(A[0], A[1], 0), Pt(B[0], B[1], 0), Pt(B[0] + inx * 2.4, B[1] + iny * 2.4, 0), Pt(A[0] + inx * 2.4, A[1] + iny * 2.4, 0)], '#a8824e', true); seg3(g, Pt, [A[0], A[1], 0], [B[0], B[1], 0], 'rgba(235,250,245,.85)', 1.8); seg3(g, Pt, [A[0] - inx, A[1] - iny, 0], [B[0] - inx, B[1] - iny, 0], 'rgba(200,240,240,.35)', 1); }
      else poly(g, [Pt(A[0], A[1], 0), Pt(B[0], B[1], 0), Pt(B[0] + inx, B[1] + iny, 0), Pt(A[0] + inx, A[1] + iny, 0)], gk === 'grass' ? '#1a4a34' : '#d8b88c', true);
    }
  }
}

/* ----- raised roads: deck, parapets (left open where two roads join), piers, and arches on the river bridges ----- */
var DECK = { top: '#3a2415', hi: '#e89a58', left: '#7a4a2a', right: '#3a2010' }, PIL = { top: '#3a2415', hi: '#9a6a42', left: '#5a3820', right: '#1f120a' };
function covered(list, p, x, y, z) {
  for (var k = 0; k < list.length; k++) {
    var q = list[k]; if (q.id === p.id && Math.abs(q.n - p.n) < 4) continue;
    var dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], l2 = dx * dx + dy * dy || 1, t = clamp(((x - q.a[0]) * dx + (y - q.a[1]) * dy) / l2, 0, 1);
    if (Math.abs(q.z - z) < 4 && Math.hypot(x - q.a[0] - dx * t, y - q.a[1] - dy * t) < q.w / 2 - 0.04) return true;
  }
  return false;
}
/* is there straight highway deck at t along the line c? H: the line runs along i */
function hwStraight(H, c, t) {
  var line = (c - (H ? HOY : HOX)) / HS, at = Math.round((t - (H ? HOX : HOY)) / HS), u = t - (H ? hx(at) : hy(at));
  if (Math.abs(u) > ZR) { var seg = Math.floor((t - (H ? HOX : HOY)) / HS); return H ? hwH(seg, line) : hwV(line, seg); }
  var k = H ? at : line, l = H ? line : at, arms = hwArms(k, l), kind = hwKind(k, l);
  if (!arms[H ? (u > 0 ? 0 : 2) : (u > 0 ? 1 : 3)]) return false;
  return kind === 'clover' || kind === 'pass' || (kind === 'trumpet' && arms[H ? 0 : 1] && arms[H ? 2 : 3]) || Math.abs(u) > 18;
}
/* the whole water crossing that holds cell t of a straight road, as [from, to], or null */
function crossing(H, c, t) {
  return memo(WC.br, (H ? 'h' : 'v') + 'w' + c + ',' + t, function () {
    function wet(u) { var x = H ? u : c, y = H ? c : u; return (isWater(x, y) || isWater(H ? x : x - 1, H ? y - 1 : y)) && hwStraight(H, c, u + 0.5); }
    if (!wet(t)) return false;
    var a = t, b = t + 1;
    while (a > t - 300 && wet(a - 1)) a--;
    while (b < t + 300 && wet(b)) b++;
    return b - a >= 5 ? [a, b] : false;
  });
}
function drawArch(g, Pt, p, q, ax, ay, bx, by, i, j) {
  if (!(p.cls === 'hw' && p.wet && p.z > 12)) return;
  var dx = p.b[0] - p.a[0], dy = p.b[1] - p.a[1], H = Math.abs(dx) > Math.abs(dy);
  if (Math.abs(H ? dy : dx) > 0.02) return;                       // bends and ramps carry no arch
  var cross = H ? p.a[1] : p.a[0], c = hwLine(H, cross);
  if (c === null) return;
  var edge = (H ? ay + j : ax + i) - c;
  if (Math.abs(edge) < 1) return;                   // only the outer sides of the whole road
  var run = crossing(H, c, Math.floor(H ? (p.a[0] + p.b[0]) / 2 : (p.a[1] + p.b[1]) / 2));
  if (!run) return;
  var len = run[1] - run[0], w = len / Math.max(1, Math.round(len / 15)), top = Math.min(34, w * 2.6);
  function h(t) { t = clamp(t - run[0], 0, len); var u = t >= len ? 1 : mod(t, w) / w, v = 2 * u - 1; return (1 - v * v) * top; }
  var h0 = h(H ? p.a[0] : p.a[1]), h1 = h(H ? p.b[0] : p.b[1]);
  if (h0 < 0.5 && h1 < 0.5) return;
  seg3(g, Pt, [ax, ay, q.za + h0], [bx, by, q.zb + h1], '#ffcf8a', 2);
  if (p.n % 2 === 0) seg3(g, Pt, [ax, ay, q.za], [ax, ay, q.za + h0], 'rgba(255,205,140,.65)', 0.8);
}
function hwLine(H, cross) { var k = Math.round((cross - (H ? HOY : HOX)) / HS), c = H ? hy(k) : hx(k); return Math.abs(cross - c) < 2 ? c : null; }
function drawRaised(g, ox, oy, Pt, list, i, j) {
  var near = [], di, dj;
  for (di = -1; di <= 1; di++) for (dj = -1; dj <= 1; dj++) { var r = ribbonsAt(i + di, j + dj); near.push.apply(near, r.e); near.push.apply(near, r.g); }
  list.sort(function (a, b) { return a.z - b.z || (a.a[0] + a.a[1]) - (b.a[0] + b.a[1]); });
  function geo(p) { var a = p.a, b = p.b, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * p.w / 2, ny = dx / l * p.w / 2, ex = dx / l * 0.03, ey = dy / l * 0.03; return { nx: nx, ny: ny, A: [a[0] - ex - i, a[1] - ey - j], B: [b[0] + ex - i, b[1] + ey - j], za: a[2], zb: b[2] }; }
  list.forEach(function (p) {                                   // a bridge over water stands on broad stone piers, set out to the near side
    if (!p.wet || p.cls === 'ramp' || p.z < 6 || p.n % 8 !== 3 || laneAt((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, p.w)) return;
    var q = geo(p), s = q.nx + q.ny > 0 ? 1 : -1, mx = (q.A[0] + q.B[0]) / 2 + q.nx * s * 0.9, my = (q.A[1] + q.B[1]) / 2 + q.ny * s * 0.9;
    box(g, ox, oy, mx - 0.13, mx + 0.13, my - 0.13, my + 0.13, 0, p.z - 3, STONE_, NS);
  });
  list.forEach(function (p) {                                   // piers first, under everything
    if (p.n % 7 !== 3 || p.z < 11 || p.cls === 'ramp' && p.n % 14 !== 3) return;
    var mx = (p.a[0] + p.b[0]) / 2, my = (p.a[1] + p.b[1]) / 2, under = ribbonsAt(Math.floor(mx), Math.floor(my)).g, rc = roadCell(Math.floor(mx), Math.floor(my));
    if (under.some(function (q) { return Math.hypot((q.a[0] + q.b[0]) / 2 - mx, (q.a[1] + q.b[1]) / 2 - my) < q.w / 2 + 0.3; }) || rc.v === 1 || rc.h === 1 || laneAt(mx, my, p.w)) return;
    box(g, ox, oy, mx - i - 0.08, mx - i + 0.08, my - j - 0.08, my - j + 0.08, 0, p.z - 7, PIL, { noTop: true, nostroke: true });
    var q = geo(p); box(g, ox, oy, mx - i - Math.abs(q.nx) - 0.07, mx - i + Math.abs(q.nx) + 0.07, my - j - Math.abs(q.ny) - 0.07, my - j + Math.abs(q.ny) + 0.07, p.z - 7, p.z - 4, PIL, NS);
  });
  list.forEach(function (p) {
    var q = geo(p), s = q.nx + q.ny > 0 ? 1 : -1, ax = q.A[0] + q.nx * s, ay = q.A[1] + q.ny * s, bx = q.B[0] + q.nx * s, by = q.B[1] + q.ny * s;
    poly(g, [Pt(ax, ay, q.za - 4), Pt(bx, by, q.zb - 4), Pt(bx, by, q.zb), Pt(ax, ay, q.za)], Math.abs(q.ny) > Math.abs(q.nx) ? DECK.left : DECK.right, true);
  });
  list.forEach(function (p) { var q = geo(p); poly(g, [Pt(q.A[0] + q.nx, q.A[1] + q.ny, q.za), Pt(q.B[0] + q.nx, q.B[1] + q.ny, q.zb), Pt(q.B[0] - q.nx, q.B[1] - q.ny, q.zb), Pt(q.A[0] - q.nx, q.A[1] - q.ny, q.za)], p.cls === 'city' ? ASPH : '#34241a', true); });
  list.forEach(function (p) {
    var q = geo(p);
    if (p.cls !== 'ramp' && p.n % 4 < 2) seg3(g, Pt, [q.A[0], q.A[1], q.za], [q.B[0], q.B[1], q.zb], p.cls === 'city' ? YEL : MARK, 0.9);
    [-1, 1].forEach(function (s) {
      var ax = q.A[0] + q.nx * s, ay = q.A[1] + q.ny * s, bx = q.B[0] + q.nx * s, by = q.B[1] + q.ny * s;
      drawArch(g, Pt, p, q, ax, ay, bx, by, i, j);
      if (covered(near, p, (ax + bx) / 2 + i, (ay + by) / 2 + j, p.z)) return;
      var ph = p.z > 1.5 || p.wet ? 4 : 0; if (!ph) return;
      poly(g, [Pt(ax, ay, q.za), Pt(bx, by, q.zb), Pt(bx, by, q.zb + ph), Pt(ax, ay, q.za + ph)], (q.nx + q.ny) * s > 0 ? '#9a7656' : '#6a4a32', true);
      seg3(g, Pt, [ax, ay, q.za + ph], [bx, by, q.zb + ph], 'rgba(255,218,165,.8)', 1.1);
    });
    if (p.n % 9 === 0 && p.z > 6 && p.cls !== 'ramp') { var lp = Pt(q.A[0] + q.nx, q.A[1] + q.ny, q.za + 12); seg3(g, Pt, [q.A[0] + q.nx, q.A[1] + q.ny, q.za], [q.A[0] + q.nx, q.A[1] + q.ny, q.za + 12], '#5a3a24', 1); glow(g, lp[0], lp[1], 7, '255,195,110', 0.75); }
  });
}

/* ----- a whole cell ----- */
function mountColumn(g, ox, oy, Pt, i, j, rng) {
  var h = mountH(i, j), hp = h * FH, u = hash(i, j, 300);
  var rock = h < 6 ? colorSet(u < 0.5 ? '#2f6e46' : '#357a4a') : h < 13 ? colorSet(u < 0.5 ? '#8a6a48' : '#7d5d42') : colorSet(u < 0.5 ? '#9a8272' : '#8a7468');
  box(g, ox, oy, 0, 1, 0, 1, 0, hp, rock, { nostroke: true, hideL: mountH(i, j + 1) * FH, hideR: mountH(i + 1, j) * FH });
  if (h >= 17) { box(g, ox, oy, 0, 1, 0, 1, hp, hp + 3, colorSet('#efe6da'), NS); if (u < 0.45) cone(g, ox, oy, [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]], [0.4 + rng() * 0.2, 0.4 + rng() * 0.2], hp + 3, hp + FH * 2.4, colorSet('#f4ede4')); }
  else if (h >= 10) { if (u < 0.35) cone(g, ox, oy, [[0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]], [0.3 + rng() * 0.4, 0.3 + rng() * 0.4], hp, hp + FH * (1 + rng() * 2), rock); else if (u < 0.55 && !besideTrack(i, j)) pine(g, ox, oy, 0.5, 0.5, 0.7, hp); }
  else if (!besideTrack(i, j)) { if (u < 0.6) pine(g, ox, oy, 0.25 + rng() * 0.3, 0.25 + rng() * 0.3, 0.8, hp); if (u < 0.3) pine(g, ox, oy, 0.72, 0.68, 0.7, hp); }
}
function drawStanding(g, ox, oy, Pt, info, i, j, rng) {
  if (info.g === 'mount') { mountColumn(g, ox, oy, Pt, i, j, rng); return; }
  if (info.trees) info.trees.forEach(function (q) { tree(g, ox, oy, q[0], q[1], 0.62, TREE[Math.floor(hash(i, j, 72) * 3)]); });
  if (info.mouth) drawMouth(g, ox, oy, Pt, info.mouth);
  if (info.house) drawHouse(g, ox, oy, Pt, info.house, rng);
  else if (info.garden) drawGarden(g, ox, oy, Pt, info.garden);
  else if (info.works) drawWorks(g, ox, oy, Pt, info, rng);
  else if (info.portal) drawPortal(g, ox, oy, info.portal);
  else if (info.deco === 'pile' || info.deco === 'pipes' || info.deco === 'lorry') drawYardDeco(g, ox, oy, Pt, info, i, j, rng);
  else if (info.h) drawBuilding(g, ox, oy, Pt, info, i, j, rng);
  else if (info.cont) { for (var k = 0; k < info.cont.length; k++) { var y0 = k * FH * 0.85; box(g, ox, oy, 0.06, 0.94, 0.12, 0.48, y0, y0 + FH * 0.8, CONT[info.cont[k]], NS); box(g, ox, oy, 0.06, 0.94, 0.52, 0.88, y0, y0 + FH * 0.8, CONT[(info.cont[k] + k + 2) % CONT.length], NS); for (var q = 1; q < 9; q++) seg3(g, Pt, [0.06 + q * 0.098, 0.88, y0 + 1], [0.06 + q * 0.098, 0.88, y0 + FH * 0.7], 'rgba(0,0,0,.2)', 0.8); } }
  else if (info.feat) drawFeature(g, ox, oy, Pt, info.feat);
  else if (info.deco === 'plane') drawJet(g, ox, oy);
  else if (info.deco === 'jetway') { box(g, ox, oy, 0.42, 0.58, info.end ? 0.3 : -0.02, 1.02, 6, 12, STONE_, { win: 'win', litp: 0.8, rng: rng, cols: 3 }); box(g, ox, oy, 0.47, 0.53, 0.5, 0.56, 0, 6, DARK, NS); }
  else if (info.deco === 'bus') { box(g, ox, oy, 0.2, 0.9, 0.36, 0.64, 2, 9, AMBER); box(g, ox, oy, 0.22, 0.88, 0.35, 0.65, 5, 7.5, DARK, NS); }
  else if (info.deco) drawDeco(g, ox, oy, Pt, info, i, j, rng);
  if (info.court) {
    var half = info.half | 0, Cb = function (a0, a1, b0, b1, y0, y1, col) { a0 -= half; a1 -= half; if (info.rot) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, NS); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, NS); };
    if (info.court === 'tennis') { if (half === 1) Cb(0.99, 1.01, 0.12, 0.88, FH * 0.12, FH * 0.4, WHITE); }
    else [[0.07, 0.09], [1.91, 1.93]].forEach(function (q) { if (q[0] < half || q[0] >= half + 1) return; Cb(q[0], q[1], 0.47, 0.53, 0, FH * 1.5, DARK); Cb(q[0] - 0.01, q[1] + 0.01, 0.4, 0.6, FH * 1.2, FH * 1.9, WHITE); });
  }
  if (info.crane) {
    var cd = info.crane, cy0 = FH * 7, bm = cd === 'e' ? [0.2, 2.4, 0.4, 0.6] : cd === 'w' ? [-1.4, 0.8, 0.4, 0.6] : cd === 's' ? [0.4, 0.6, 0.2, 2.4] : [0.4, 0.6, -1.4, 0.8];
    [[0.1, 0.1], [0.8, 0.1], [0.1, 0.8], [0.8, 0.8]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.1, q[1], q[1] + 0.1, 0, cy0, RED, NS); });
    box(g, ox, oy, 0.1, 0.9, 0.1, 0.9, cy0, cy0 + 4, RED, NS); box(g, ox, oy, bm[0], bm[1], bm[2], bm[3], cy0 + 4, cy0 + 9, AMBER, NS); box(g, ox, oy, 0.36, 0.64, 0.36, 0.64, cy0 + 9, cy0 + 18, WHITE, { win: 'win', litp: 0.8, rng: rng, cols: 2 });
  }
  if (info.dock) { var J = info.dock === 'j', p0 = J ? [0.36, 0.64, -0.02, 1.02] : [-0.02, 1.02, 0.36, 0.64]; box(g, ox, oy, p0[0], p0[1], p0[2], p0[3], 1, 4, WOOD); [0.1, 0.9].forEach(function (u) { var a = J ? 0.36 : u, b = J ? u : 0.36; box(g, ox, oy, a - 0.03, a + 0.03, b - 0.03, b + 0.03, 0, 8, TRUNK, NS); }); lampost(g, Pt, J ? 0.62 : 0.9, J ? 0.9 : 0.62); }
  if (info.yacht) drawYacht(g, ox, oy, Pt, info.yacht === 'j', info.tv);
}
function drawMouth(g, ox, oy, Pt, m) {                       // a tunnel portal at the water's edge, over one carriageway
  var a = m.dir > 0 ? 0.78 : 0, out = m.side ? 0.86 : 0, x = a + 0.11;
  box(g, ox, oy, a, a + 0.22, out, out + 0.14, 0, 24, STONE_);
  box(g, ox, oy, a, a + 0.22, 0, 1, 24, 32, STONE_);
  seg3(g, Pt, [x, 0.05, 32], [x, 0.95, 32], '#ffcf8a', 1.2);
  var p = Pt(x, m.side ? 0.4 : 0.6, 22); glow(g, p[0], p[1], 9, '255,200,120', 0.7);
}
function drawYacht(g, ox, oy, Pt, J, tv) {                    // moored: hull pointed out to sea, with a mast or a flybridge
  function f(p) { return p.map(function (q) { return J ? [q[1], q[0]] : q; }); }
  var hull = [WHITE, WHITE, colorSet('#2a4a6a'), WOOD][tv || 0];
  prism(g, ox, oy, f([[0.02, 0.34], [0.62, 0.32], [1.04, 0.5], [0.62, 0.68], [0.02, 0.66]]), 0, 5, hull, { topCol: '#d9a468' });
  if (tv === 0 || tv === 2) { prism(g, ox, oy, f([[0.16, 0.39], [0.56, 0.39], [0.68, 0.5], [0.56, 0.61], [0.16, 0.61]]), 5, 9, WHITE); prism(g, ox, oy, f([[0.22, 0.43], [0.44, 0.43], [0.44, 0.57], [0.22, 0.57]]), 9, 12, BLUE); }
  else { var m = J ? [0.5, 0.52] : [0.52, 0.5], stern = J ? [0.5, 0.06] : [0.06, 0.5]; seg3(g, Pt, [m[0], m[1], 5], [m[0], m[1], 42], '#f4ead8', 1.2); poly(g, [Pt(m[0], m[1], 40), Pt(m[0], m[1], 8), Pt(stern[0], stern[1], 9)], tv === 1 ? '#f4ead8' : '#e0552f', true); }
}

var SPW = 72;                                                  // a cell sprite's width, with room for what leans over its edges
function bakeCell(i, j, what, top, depth, wide, draw) {
  var sw = wide ? 168 : SPW + 8, sh = Math.ceil(top + TH + 10 + depth), pw = Math.ceil(sw * SQ), ph = Math.ceil(sh * SQ);
  var ent = atlasAlloc(pw, ph, what + ck(i, j), cache), g = scratchCtx(pw, ph); g.setTransform(SQ, 0, 0, SQ, 0, 0); g.q = SQ;
  var ox = sw / 2, oy = sh - TH - 6 - depth;
  draw(g, ox, oy, mkP(ox, oy));
  uploadEntry(ent, pw, ph);
  return { e: ent, w: sw, h: sh, ax: ox, ay: oy };
}
function makeCell(i, j) {
  var info = cellInfo(i, j), rb = ribbonsAt(i, j), rng = mulberry(seedOf(i, j, 5)), res = { info: info, q: SQ, o: null, el: null, z: 0 };
  /* ground: a diamond of its own */
  var sw = TW + 8, sh = TH + 8, pw = Math.ceil(sw * SQ), ph = Math.ceil(sh * SQ), ent = atlasAlloc(pw, ph, 'g' + ck(i, j), cache), g = scratchCtx(pw, ph); g.setTransform(SQ, 0, 0, SQ, 0, 0); g.q = SQ;
  var Pt = mkP(TW / 2 + 4, 4);
  g.save(); g.beginPath(); g.moveTo(TW / 2 + 4, 3); g.lineTo(TW + 6, TH / 2 + 4); g.lineTo(TW / 2 + 4, TH + 5); g.lineTo(2, TH / 2 + 4); g.closePath(); g.clip();
  drawGround(g, Pt, info, i, j, rng, rb.g);
  g.restore(); uploadEntry(ent, pw, ph);
  res.g = { e: ent, w: sw, h: sh, ax: TW / 2 + 4, ay: 4 };
  /* what stands on it */
  var caps = info.caps || [], capFl = 0, k;
  for (k = 0; k < caps.length; k++) capFl += caps[k].fl;
  var stands = info.h || info.g === 'mount' || info.trees || info.deco || info.feat || info.cont || info.crane || info.court || info.dock || info.yacht || info.house || info.garden || info.works || info.portal || info.mouth;
  if (stands) {
    var top = info.deco === 'jetway' ? 30 : info.g === 'mount' ? mountH(i, j) * FH + 50 : info.h ? (info.h + capFl) * FH + (info.top || info.chim ? 80 : info.roof === 6 ? 70 : info.hangar != null ? 30 : 36) : info.feat === 'tower' ? 140 : info.feat ? 110 : info.deco === 'kite' ? 90 : info.cont ? 40 : info.crane ? 92 : info.yacht ? 52 : info.works ? 170 : info.house ? 56 : 50;
    res.o = bakeCell(i, j, 'o', top, 0, info.feat || info.deco === 'plane' || info.crane, function (g, ox, oy, Pt) { drawStanding(g, ox, oy, Pt, info, i, j, rng); });
  }
  var mt = metroCell(i, j), rd = railDeck(i, j);
  if (rb.e.length || mt || rd) {
    var z = 0; rb.e.forEach(function (p) { z = Math.max(z, p.z); }); if (mt) z = Math.max(z, mt.z); if (rd) z = Math.max(z, rd.z);
    var et = Math.max(z + 52, mt ? mt.z + 48 : 0, rb.e.some(function (p) { return p.wet; }) ? 72 : 0, rd ? rd.z + 62 : 0);
    res.z = z;
    res.el = bakeCell(i, j, 'e', et, 0, true, function (g, ox, oy, Pt) { if (rd) drawRailDeck(g, ox, oy, Pt, rd, i, j); if (rb.e.length) drawRaised(g, ox, oy, Pt, rb.e, i, j); if (mt) drawMetro(g, ox, oy, Pt, mt, i, j); });
  }
  return res;
}
function cellDead(c) { return c.g.e.dead || (c.o && c.o.e.dead) || (c.el && c.el.e.dead); }
var stale = 0;                                                  // cells shown this frame at a coarser detail than wanted
function sprite(i, j) {
  var key = ck(i, j), s = cache.get(key);
  if (s && cellDead(s)) { cache.delete(key); s = null; }
  if (s && s.q < SQ - 0.01 && spriteBudget <= 0) stale++;
  if (s && (s.q >= SQ - 0.01 || spriteBudget <= 0)) return s;   // an older, coarser sprite stays until there is time to redo it
  if (spriteBudget <= 0) return null;
  var t0 = performance.now();
  s = makeCell(i, j); spriteBudget -= performance.now() - t0;
  if (cellDead(s)) return null;                                 // the atlas page was recycled while this was being built
  cache.set(key, s);
  return s;
}
