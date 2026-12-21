'use strict';
/* Drawing kit: blocks, windows, courts, lamps, rooftop furniture and the ornaments that make no two towers alike. */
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
    var ws = o.ws | 0;
    if (ws === 2) { g.fillStyle = rng() < (o.litp || 0.1) * 1.3 ? 'rgba(255,214,140,.92)' : 'rgba(30,14,8,.62)'; g.fillRect(0.03, f * FH + FH * 0.24, 0.94, FH * 0.46); continue; }      // ribbon
    var nc = ws === 1 ? 5 : ws === 4 ? 2 : cols;
    for (var c = 0; c < nc; c++) {
      var lit = rng() < (o.litp || 0.1);
      g.fillStyle = lit ? 'rgba(255,' + (196 + Math.floor(rng() * 40)) + ',' + (110 + Math.floor(rng() * 50)) + ',' + (face === 0 ? 1 : 0.85) + ')' : (face === 0 ? 'rgba(48,22,10,.62)' : 'rgba(22,9,4,.66)');
      if (ws === 1) g.fillRect((c + 0.3) / nc, f * FH + FH * 0.1, 0.4 / nc, FH * 0.8);                  // lancets
      else if (ws === 3) { g.fillRect((c + 0.24) / nc, f * FH + FH * 0.16, 0.52 / nc, FH * 0.5); g.fillRect((c + 0.38) / nc, f * FH + FH * 0.66, 0.24 / nc, FH * 0.18); }   // arched
      else if (ws === 4) { g.fillRect((c + 0.1) / nc, f * FH + FH * 0.18, 0.36 / nc, FH * 0.64); g.fillRect((c + 0.54) / nc, f * FH + FH * 0.18, 0.36 / nc, FH * 0.64); }   // paired
      else g.fillRect((c + 0.18) / nc, f * FH + FH * 0.26, 0.64 / nc, FH * 0.5);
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
function lamp(g, Pt, a, b) {
  var lp = Pt(a, b, 0), grd = g.createRadialGradient(lp[0], lp[1] - 5, 0, lp[0], lp[1] - 5, 7);
  grd.addColorStop(0, 'rgba(255,190,110,.4)'); grd.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = grd; g.fillRect(lp[0] - 7, lp[1] - 12, 14, 14);
  g.fillStyle = '#6a4228'; g.fillRect(lp[0] - 0.5, lp[1] - 5, 1, 5); g.fillStyle = '#ffd9a0'; g.fillRect(lp[0] - 1, lp[1] - 6, 2, 1.5);
}

/* subway entrance: a stair hood with a lit doorway, a rail, and two lamp posts with glowing green globes */
function drawSubway(g, ox, oy, Pt, sb) {
  var J = sb.kind === 'j', c = sb.c, cw = 0.085;
  function Bx(a0, a1, b0, b1, y0, y1, col, o) { if (J) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, o); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, o); }   // (along, across)
  var HOOD = { top: '#4a3424', hi: '#d8a068', left: '#8a5a34', right: '#3a2414' }, DOOR = { top: '#ffd89a', hi: '#fff0c8', left: '#ffcf80', right: '#c89040' }, POST = { top: '#2a1a10', hi: '#7a5a3a', left: '#3a2616', right: '#1a0e06' };
  Bx(0.28, 0.72, c - cw, c + cw, 0, FH * 0.75, HOOD);
  Bx(0.3, 0.7, c - cw - 0.004, c + cw + 0.004, FH * 0.08, FH * 0.55, DOOR, { nostroke: true });          // the lit stairwell mouth, on both faces
  Bx(0.28, 0.72, c - cw - 0.01, c + cw + 0.01, FH * 0.75, FH * 0.85, HOOD, { nostroke: true });
  [0.2, 0.8].forEach(function (a) {
    Bx(a - 0.012, a + 0.012, c - 0.012, c + 0.012, 0, FH * 1.5, POST, { nostroke: true });
    var p = J ? Pt(c, a, FH * 1.6) : Pt(a, c, FH * 1.6), gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 7);
    gr.addColorStop(0, 'rgba(120,255,200,.75)'); gr.addColorStop(1, 'rgba(80,220,170,0)'); g.fillStyle = gr; g.fillRect(p[0] - 7, p[1] - 7, 14, 14);
    g.fillStyle = '#c8ffe8'; g.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4);
  });
}

var ROOFX = { 1: 1, 2: 2, 3: 3, 4: 3, 5: 1, 6: 6, 7: 1, 8: 3, 9: 3 };
/* extra rooftop furniture: air-conditioning units, an antenna with its red lamp, a pool, a roof garden, a pitched roof */
function drawRoofExtras(g, ox, oy, Pt, info, yy) {
  var r = info.roof, MET = { top: '#8a7662', hi: '#c4a888', left: '#5e4c3c', right: '#31261c' }, DARK = { top: '#2a1f18', hi: '#6a5848', left: '#2a1f18', right: '#14100c' };
  if (r === 5) {
    box(g, ox, oy, 0.14, 0.42, 0.18, 0.4, yy, yy + FH * 0.55, MET, { nostroke: true }); box(g, ox, oy, 0.5, 0.86, 0.5, 0.78, yy, yy + FH * 0.75, MET, { nostroke: true });
    box(g, ox, oy, 0.18, 0.38, 0.22, 0.36, yy + FH * 0.55, yy + FH * 0.62, DARK, { nostroke: true }); box(g, ox, oy, 0.56, 0.8, 0.54, 0.74, yy + FH * 0.75, yy + FH * 0.82, DARK, { nostroke: true });
    box(g, ox, oy, 0.2, 0.3, 0.62, 0.72, yy, yy + FH * 0.4, MET, { nostroke: true });
  } else if (r === 6) {
    var mh = FH * (4.5 + hash(Math.floor(info.h || 0), 3, 113) * 2);
    box(g, ox, oy, 0.485, 0.515, 0.485, 0.515, yy, yy + mh, DARK, { nostroke: true });
    box(g, ox, oy, 0.3, 0.7, 0.49, 0.51, yy + mh * 0.6, yy + mh * 0.6 + 1.2, DARK, { nostroke: true }); box(g, ox, oy, 0.49, 0.51, 0.35, 0.65, yy + mh * 0.78, yy + mh * 0.78 + 1.2, DARK, { nostroke: true });
    box(g, ox, oy, 0.36, 0.5, 0.36, 0.5, yy, yy + FH * 0.5, MET, { nostroke: true });
    var ap = Pt(0.5, 0.5, yy + mh + 2), ga = g.createRadialGradient(ap[0], ap[1], 0, ap[0], ap[1], 7); ga.addColorStop(0, 'rgba(255,60,40,.9)'); ga.addColorStop(1, 'rgba(255,40,30,0)'); g.fillStyle = ga; g.fillRect(ap[0] - 7, ap[1] - 7, 14, 14); g.fillStyle = '#ff8a70'; g.fillRect(ap[0] - 1, ap[1] - 1, 2, 2);
  } else if (r === 7) {
    poly(g, [Pt(0.14, 0.14, yy + 0.5), Pt(0.86, 0.14, yy + 0.5), Pt(0.86, 0.86, yy + 0.5), Pt(0.14, 0.86, yy + 0.5)], '#d8c0a0', true);
    poly(g, [Pt(0.22, 0.24, yy + 0.7), Pt(0.78, 0.24, yy + 0.7), Pt(0.78, 0.7, yy + 0.7), Pt(0.22, 0.7, yy + 0.7)], '#2cb8d0', true);
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; var s0 = Pt(0.3, 0.34, yy + 0.7), s1 = Pt(0.5, 0.34, yy + 0.7), s2 = Pt(0.4, 0.5, yy + 0.7), s3 = Pt(0.66, 0.5, yy + 0.7); g.beginPath(); g.moveTo(s0[0], s0[1]); g.lineTo(s1[0], s1[1]); g.moveTo(s2[0], s2[1]); g.lineTo(s3[0], s3[1]); g.stroke();
    box(g, ox, oy, 0.3, 0.7, 0.76, 0.84, yy, yy + FH * 0.3, colorSet('#f0b23a'), { nostroke: true });
  } else if (r === 8) {
    poly(g, [Pt(0.1, 0.1, yy + 0.5), Pt(0.9, 0.1, yy + 0.5), Pt(0.9, 0.9, yy + 0.5), Pt(0.1, 0.9, yy + 0.5)], '#2a7a50', true);
    poly(g, [Pt(0.46, 0.1, yy + 0.7), Pt(0.54, 0.1, yy + 0.7), Pt(0.54, 0.9, yy + 0.7), Pt(0.46, 0.9, yy + 0.7)], '#9a7a58');
    var tc = TREE[Math.floor(hash(Math.floor(info.h || 0), 4, 114) * 3)];
    [[0.25, 0.25], [0.7, 0.3], [0.28, 0.72], [0.72, 0.7]].forEach(function (q) { box(g, ox, oy, q[0] - 0.09, q[0] + 0.09, q[1] - 0.09, q[1] + 0.09, yy, yy + FH * 1.2, tc, { nostroke: true }); });
  } else if (r === 9) {
    var RF = { top: '#7a3a24', left: '#5a2a1a', right: '#34170d' }, rr = FH * 1.1, ins = info.ins == null ? 0.06 : info.ins;
    poly(g, [Pt(ins, ins, yy), Pt(ins, 1 - ins, yy), Pt(0.5, 1 - ins, yy + rr), Pt(0.5, ins, yy + rr)], RF.left, true);
    poly(g, [Pt(1 - ins, ins, yy), Pt(1 - ins, 1 - ins, yy), Pt(0.5, 1 - ins, yy + rr), Pt(0.5, ins, yy + rr)], RF.top, true);
    poly(g, [Pt(ins, 1 - ins, yy), Pt(1 - ins, 1 - ins, yy), Pt(0.5, 1 - ins, yy + rr)], RF.right, true);
    box(g, ox, oy, 0.62, 0.74, 0.2, 0.3, yy + rr * 0.4, yy + rr + FH * 0.6, { top: '#6a3a28', hi: '#a8684a', left: '#4a281a', right: '#2a160c' }, { nostroke: true });
  }
}

/* ----- modular ornaments. Each building takes a few of these, so no two towers, flats or terraces end up quite alike ----- */
var AWN = [colorSet('#c8402c'), colorSet('#2f8f86'), colorSet('#d9a030'), colorSet('#3a62a8'), colorSet('#8a3a6a')];
function pickOrn(h, rng, row) {
  var o = [];
  if (row) { if (rng() < 0.6) o.push('stoop'); if (rng() < 0.4) o.push('bay'); if (rng() < 0.4) o.push('dormer'); if (rng() < 0.3) o.push('band'); return o; }
  if (h >= 3 && h <= 10 && rng() < 0.4) o.push('awning');
  if (h >= 4 && h <= 14 && rng() < 0.3) o.push('fire');
  if (h >= 4 && rng() < 0.3) o.push('balc');
  if (h >= 6 && rng() < 0.4) o.push('butt');
  if (h >= 5 && rng() < 0.3) o.push('band');
  if (h >= 4 && h <= 20 && rng() < 0.22) o.push('crenel');
  if (h >= 7 && rng() < 0.2) o.push('turret');
  if (h >= 5 && h <= 16 && rng() < 0.2) o.push('gable');
  if (h >= 4 && h <= 12 && rng() < 0.2) o.push('bay');
  if (h >= 7 && rng() < 0.28) o.push('fins');
  if (h >= 6 && rng() < 0.22) o.push('quoins');
  if (h >= 8 && rng() < 0.2) o.push('gargoyle');
  if (h >= 4 && rng() < 0.2) o.push('arcade');
  if (h >= 5 && h <= 18 && rng() < 0.1) o.push('sign');
  if (h >= 10 && rng() < 0.25) o.push('belt');
  return o;
}
function drawOrn(g, ox, oy, Pt, info, H, pal, ins, hideL, hideR) {
  var orn = info.orn, k, f, nf = Math.floor(H / FH), uv = Math.floor(hash(Math.floor(H), Math.floor(ins * 100), 120) * AWN.length);
  var STONE = { top: pal.hi, hi: pal.hi, left: shade(pal.left, 1.25), right: shade(pal.right, 1.4) }, a0 = ins, a1 = 1 - ins, e = 0.05;
  function has(t) { return orn.indexOf(t) >= 0; }
  function Lf(y0) { return y0 >= hideL - 1; } function Rt(y0) { return y0 >= hideR - 1; }
  if (has('band')) for (f = 4; f < nf; f += 4) { if (Lf(f * FH)) box(g, ox, oy, a0 - 0.012, a1 + 0.012, a1 - 0.0, a1 + 0.014, f * FH - 1.4, f * FH + 1.4, STONE, { nostroke: true }); if (Rt(f * FH)) box(g, ox, oy, a1 - 0.0, a1 + 0.014, a0 - 0.012, a1 + 0.014, f * FH - 1.4, f * FH + 1.4, STONE, { nostroke: true }); }
  if (has('butt')) [0.18, 0.5, 0.82].forEach(function (a) {
    var top = H - 0.5;
    if (Lf(0)) box(g, ox, oy, a - 0.025, a + 0.025, a1, a1 + 0.04, 0, top, STONE, { nostroke: true });
    if (Rt(0)) box(g, ox, oy, a1, a1 + 0.04, a - 0.025, a + 0.025, 0, top, STONE, { nostroke: true });
    if (info.caps == null || !info.caps.length) { box(g, ox, oy, a - 0.025, a + 0.025, a1 - 0.0, a1 + 0.04, top, top + FH * 0.9, STONE, { nostroke: true }); }
  });
  if (has('awning') && Lf(0)) { box(g, ox, oy, a0, a1, a1, a1 + 0.08, FH * 1.05, FH * 1.3, AWN[uv], { nostroke: true }); if (Rt(0)) box(g, ox, oy, a1, a1 + 0.08, a0, a1, FH * 1.05, FH * 1.3, AWN[(uv + 1) % AWN.length], { nostroke: true }); }
  if (has('balc') && nf >= 4) for (f = 2; f < nf - 1; f += 3) if (Lf(f * FH)) {
    box(g, ox, oy, 0.22, 0.78, a1, a1 + 0.07, f * FH, f * FH + 2.4, STONE, { nostroke: true });
    g.strokeStyle = 'rgba(20,10,5,.7)'; g.lineWidth = 1; var p = Pt(0.22, a1 + 0.07, f * FH + FH * 0.5), q = Pt(0.78, a1 + 0.07, f * FH + FH * 0.5); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
  }
  if (has('fire') && nf >= 4 && Lf(FH * 2)) {
    g.strokeStyle = 'rgba(16,8,4,.85)'; g.lineWidth = 1; g.beginPath();
    for (f = 2; f < nf - 1; f++) { var x0 = (f % 2) ? 0.62 : 0.88, x1 = (f % 2) ? 0.88 : 0.62, pa = Pt(0.6, a1 + 0.03, f * FH), pb = Pt(0.9, a1 + 0.03, f * FH), pc = Pt(x0, a1 + 0.03, f * FH), pd = Pt(x1, a1 + 0.03, (f + 1) * FH); g.moveTo(pa[0], pa[1]); g.lineTo(pb[0], pb[1]); g.moveTo(pc[0], pc[1]); g.lineTo(pd[0], pd[1]); }
    g.stroke();
  }
  if (has('bay') && nf >= 3 && Lf(FH)) box(g, ox, oy, 0.3, 0.7, a1, a1 + 0.09, FH * 1.0, Math.min(H - FH * 0.5, FH * 4), { top: pal.top, hi: pal.hi, left: pal.left, right: pal.right }, { win: 'win', litp: 0.55, rng: mulberry(seedOf(Math.floor(H), uv, 121)), cols: 2 });
  if (has('stoop') && Lf(0)) { box(g, ox, oy, 0.34, 0.66, a1, a1 + 0.12, 0, FH * 0.55, STONE, { nostroke: true }); box(g, ox, oy, 0.42, 0.58, a1 + 0.001, a1 + 0.13, FH * 0.55, FH * 1.5, { top: '#3a2010', hi: '#6a4a30', left: '#4a2a14', right: '#22120a' }, { nostroke: true }); }
  if (has('arcade')) for (k = 0; k < 4; k++) { var u = 0.12 + k * 0.2; if (Lf(0)) { box(g, ox, oy, u, u + 0.03, a1, a1 + 0.07, 0, FH * 1.5, STONE, { nostroke: true }); } if (Rt(0)) box(g, ox, oy, a1, a1 + 0.07, u, u + 0.03, 0, FH * 1.5, STONE, { nostroke: true }); if (k === 3) { if (Lf(0)) box(g, ox, oy, a0, a1, a1, a1 + 0.08, FH * 1.5, FH * 1.8, STONE, { nostroke: true }); if (Rt(0)) box(g, ox, oy, a1, a1 + 0.08, a0, a1, FH * 1.5, FH * 1.8, STONE, { nostroke: true }); } }
  if (has('fins')) [0.08, 0.36, 0.64, 0.92].forEach(function (a) { if (Lf(0)) box(g, ox, oy, a - 0.012, a + 0.012, a1, a1 + 0.028, FH * 2, H + FH * 0.6, STONE, { nostroke: true }); if (Rt(0)) box(g, ox, oy, a1, a1 + 0.028, a - 0.012, a + 0.012, FH * 2, H + FH * 0.6, STONE, { nostroke: true }); });
  if (has('quoins')) for (f = 0; f < nf; f += 2) { if (Lf(f * FH)) box(g, ox, oy, a1 - 0.08, a1 + 0.014, a1, a1 + 0.014, f * FH, f * FH + FH, STONE, { nostroke: true }); if (Rt(f * FH)) box(g, ox, oy, a1, a1 + 0.014, a1 - 0.08, a1, f * FH, f * FH + FH, STONE, { nostroke: true }); }
  if (has('belt') && nf >= 8) { var by = Math.floor(nf / 2) * FH; if (Lf(by)) box(g, ox, oy, a0 - 0.02, a1 + 0.02, a1, a1 + 0.035, by, by + FH * 0.9, STONE, { win: 'win', litp: 0.8, rng: mulberry(17), cols: 4 }); if (Rt(by)) box(g, ox, oy, a1, a1 + 0.035, a0 - 0.02, a1 + 0.02, by, by + FH * 0.9, STONE, { nostroke: true }); }
  if (has('gargoyle')) { box(g, ox, oy, a1 - 0.03, a1 + 0.13, a1 - 0.03, a1 + 0.03, H - 5, H - 2, STONE, { nostroke: true }); box(g, ox, oy, a0, a0 + 0.05, a1, a1 + 0.14, H - 5, H - 2, STONE, { nostroke: true }); box(g, ox, oy, a1, a1 + 0.14, a0, a0 + 0.05, H - 5, H - 2, STONE, { nostroke: true }); }
  if (has('sign') && Lf(FH * 2)) { var sc = ['255,90,120', '90,230,255', '255,210,90'][uv % 3], sa = Pt(a1 - 0.14, a1 + 0.05, FH * 2), sb = Pt(a1 - 0.14, a1 + 0.05, Math.min(H - 3, FH * 6)); g.strokeStyle = 'rgb(' + sc + ')'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(sa[0], sa[1]); g.lineTo(sb[0], sb[1]); g.stroke(); glow(g, (sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2, 16, sc, 0.4); }
  if (has('crenel')) {
    var ms = []; for (k = 0; k < 5; k++) { var u = 0.06 + k * 0.2; ms.push([a0 + u * (a1 - a0), a0]); ms.push([a0, a0 + u * (a1 - a0)]); ms.push([a0 + u * (a1 - a0), a1 - 0.08]); ms.push([a1 - 0.08, a0 + u * (a1 - a0)]); }
    ms.sort(function (p, q) { return (p[0] + p[1]) - (q[0] + q[1]); });
    ms.forEach(function (m) { box(g, ox, oy, m[0], m[0] + 0.08, m[1], m[1] + 0.08, H, H + FH * 0.55, pal, { nostroke: true }); });
  }
  if (has('turret') && (!info.caps || !info.caps.length)) [[a0, a0], [a1 - 0.16, a0], [a0, a1 - 0.16], [a1 - 0.16, a1 - 0.16]].forEach(function (c, n) {
    if (n === 0 && !has('crenel')) return;
    box(g, ox, oy, c[0], c[0] + 0.16, c[1], c[1] + 0.16, H - FH, H + FH * 1.5, STONE, { nostroke: true });
    box(g, ox, oy, c[0] + 0.02, c[0] + 0.14, c[1] + 0.02, c[1] + 0.14, H + FH * 1.5, H + FH * 2.1, pal, { nostroke: true }); box(g, ox, oy, c[0] + 0.05, c[0] + 0.11, c[1] + 0.05, c[1] + 0.11, H + FH * 2.1, H + FH * 3.1, pal, { nostroke: true });
  });
  if (has('gable') && Lf(H - FH)) { box(g, ox, oy, 0.14, 0.86, a1 - 0.02, a1, H, H + FH * 0.55, pal, { nostroke: true }); box(g, ox, oy, 0.26, 0.74, a1 - 0.02, a1, H + FH * 0.55, H + FH * 1.1, pal, { nostroke: true }); box(g, ox, oy, 0.38, 0.62, a1 - 0.02, a1, H + FH * 1.1, H + FH * 1.65, pal, { nostroke: true }); }
}

