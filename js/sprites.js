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
  if (info.alley) {                                              // an alley: a narrow strip of asphalt between paved ground, no markings
    var aj = info.road === 'j', w0 = 0.36, w1 = 0.64;
    poly(g, aj ? [Pt(w0, 0, 0), Pt(w1, 0, 0), Pt(w1, 1, 0), Pt(w0, 1, 0)] : [Pt(0, w0, 0), Pt(1, w0, 0), Pt(1, w1, 0), Pt(0, w1, 0)], GROUND.road, true);
    if (r() < 0.2) lamp(g, Pt, aj ? 0.2 : 0.12, aj ? 0.12 : 0.2);
  } else if (gk === 'road' || gk === 'minor') {
    var wlk = function (a0, a1, b0, b1) { poly(g, [Pt(a0, b0, 0), Pt(a1, b0, 0), Pt(a1, b1, 0), Pt(a0, b1, 0)], GROUND.walk, true); };
    function curb(a0, b0, a1, b1) { var p = Pt(a0, b0, 0), q = Pt(a1, b1, 0); g.strokeStyle = 'rgba(255,244,225,.7)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    function joints(aj2, c0, c1) { g.strokeStyle = 'rgba(60,40,24,.4)'; g.lineWidth = 0.6; g.beginPath(); for (var q = 0.25; q < 1; q += 0.25) { var p = aj2 ? Pt(c0, q, 0) : Pt(q, c0, 0), p2 = aj2 ? Pt(c1, q, 0) : Pt(q, c1, 0); g.moveTo(p[0], p[1]); g.lineTo(p2[0], p2[1]); } g.stroke(); }
    if (info.major && info.road !== 'x') {                       // pavement on the outer kerb, a double line or a planted median on the seam
      var s = info.side, sw = info.blvd ? 0.22 : 0.16, o0 = s ? 1 - sw : 0, o1 = s ? 1 : sw, m = s ? 0.04 : 0.96, aj3 = info.road === 'j';
      if (aj3) { wlk(o0, o1, 0, 1); curb(s ? o0 : o1, 0, s ? o0 : o1, 1); joints(true, o0, o1); } else { wlk(0, 1, o0, o1); curb(0, s ? o0 : o1, 1, s ? o0 : o1); joints(false, o0, o1); }
      if (info.blvd) {                                           // median strip with kerbs and grass
        var m0 = s ? 0 : 0.9, m1 = s ? 0.1 : 1;
        poly(g, aj3 ? [Pt(m0, 0, 0), Pt(m1, 0, 0), Pt(m1, 1, 0), Pt(m0, 1, 0)] : [Pt(0, m0, 0), Pt(1, m0, 0), Pt(1, m1, 0), Pt(0, m1, 0)], GROUND.grass, true);
      } else {
        g.strokeStyle = 'rgba(240,170,80,.55)'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath();
        var p0 = aj3 ? Pt(m, 0, 0) : Pt(0, m, 0), p1 = aj3 ? Pt(m, 1, 0) : Pt(1, m, 0);
        g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); g.setLineDash([]);
      }
      if (info.lane) {                                           // a painted lane along the kerb
        var ln0 = s ? 1 - sw - (info.lane === 'bus' ? 0.2 : 0.11) : sw, ln1 = s ? 1 - sw : sw + (info.lane === 'bus' ? 0.2 : 0.11), lc = info.lane === 'bus' ? 'rgba(200,64,40,.6)' : 'rgba(60,170,100,.55)';
        poly(g, aj3 ? [Pt(ln0, 0, 0), Pt(ln1, 0, 0), Pt(ln1, 1, 0), Pt(ln0, 1, 0)] : [Pt(0, ln0, 0), Pt(1, ln0, 0), Pt(1, ln1, 0), Pt(0, ln1, 0)], lc);
      }
      if (r() < 0.5) lamp(g, Pt, aj3 ? (s ? 0.93 : 0.07) : 0.5, aj3 ? 0.5 : (s ? 0.93 : 0.07));
    } else if (info.cds) {                                       // the turning circle of a cul-de-sac: paved ground with a round of asphalt and a tree island
      poly(g, [Pt(0, 0, 0), Pt(1, 0, 0), Pt(1, 1, 0), Pt(0, 1, 0)], GROUND.walk, true);
      var dpts = [], dk, cd = info.cds;
      for (dk = 0; dk < 28; dk++) { var an = dk / 28 * 6.2832; dpts.push(Pt(clamp(cd.cx + Math.cos(an) * 1.32, 0, 1), clamp(cd.cy + Math.sin(an) * 1.32, 0, 1), 0)); }
      poly(g, dpts, GROUND.road, true);
      if (info.trees) { var isl = []; for (dk = 0; dk < 20; dk++) { var an2 = dk / 20 * 6.2832; isl.push(Pt(cd.cx + Math.cos(an2) * 0.42, cd.cy + Math.sin(an2) * 0.42, 0)); } poly(g, isl, GROUND.grass, true); }
      g.strokeStyle = 'rgba(255,244,225,.5)'; g.lineWidth = 1; g.beginPath(); dk = 0; for (var an3 = 0; an3 <= 6.3; an3 += 0.22) { var cx2 = cd.cx + Math.cos(an3) * 1.32, cy2 = cd.cy + Math.sin(an3) * 1.32; if (cx2 < 0 || cx2 > 1 || cy2 < 0 || cy2 > 1) { dk = 0; continue; } var pq = Pt(cx2, cy2, 0); dk ? g.lineTo(pq[0], pq[1]) : g.moveTo(pq[0], pq[1]); dk = 1; } g.stroke();
    } else if (info.minor) {                                     // a street: pavement on both sides, dashed centre line
      var sj = info.road === 'j', sv = info.svc ? 0.1 : 0.2;
      if (sj) { wlk(0, sv, 0, 1); wlk(1 - sv, 1, 0, 1); curb(sv, 0, sv, 1); curb(1 - sv, 0, 1 - sv, 1); } else { wlk(0, 1, 0, sv); wlk(0, 1, 1 - sv, 1); curb(0, sv, 1, sv); curb(0, 1 - sv, 1, 1 - sv); }
      g.strokeStyle = 'rgba(240,170,80,.3)'; g.lineWidth = 1; g.setLineDash([3, 5]); g.beginPath();
      var a = sj ? Pt(0.5, 0, 0) : Pt(0, 0.5, 0), b = sj ? Pt(0.5, 1, 0) : Pt(1, 0.5, 0);
      g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]);
      if (r() < 0.2) lamp(g, Pt, 0.14, 0.14);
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
  } else if (info.lot) {
    g.strokeStyle = 'rgba(255,240,215,.3)'; g.lineWidth = 1; g.beginPath();
    for (k = 1; k < 5; k++) { var l0 = Pt(0.12, k * 0.18, 0), l1 = Pt(0.36, k * 0.18, 0), l2 = Pt(0.64, k * 0.18, 0), l3 = Pt(0.88, k * 0.18, 0); g.moveTo(l0[0], l0[1]); g.lineTo(l1[0], l1[1]); g.moveTo(l2[0], l2[1]); g.lineTo(l3[0], l3[1]); }
    g.stroke();
  } else if (gk === 'pave' || gk === 'plaza' || gk === 'quay') {
    if (info.promen) { poly(g, [Pt(0.04, 0.04, 0), Pt(0.96, 0.04, 0), Pt(0.96, 0.96, 0), Pt(0.04, 0.96, 0)], GROUND.walk, true); g.strokeStyle = 'rgba(70,50,30,.35)'; g.lineWidth = 0.6; g.beginPath(); for (k = 1; k < 4; k++) { var q0 = Pt(k / 4, 0.04, 0), q1 = Pt(k / 4, 0.96, 0), q2 = Pt(0.04, k / 4, 0), q3 = Pt(0.96, k / 4, 0); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.moveTo(q2[0], q2[1]); g.lineTo(q3[0], q3[1]); } g.stroke(); }
    if (info.shore) { var se = info.shore, ra = se === 'W' ? [Pt(0.02, 0, 0), Pt(0.02, 1, 0), Pt(0.02, 0, FH * 0.7), Pt(0.02, 1, FH * 0.7)] : se === 'E' ? [Pt(0.98, 0, 0), Pt(0.98, 1, 0), Pt(0.98, 0, FH * 0.7), Pt(0.98, 1, FH * 0.7)] : se === 'N' ? [Pt(0, 0.02, 0), Pt(1, 0.02, 0), Pt(0, 0.02, FH * 0.7), Pt(1, 0.02, FH * 0.7)] : [Pt(0, 0.98, 0), Pt(1, 0.98, 0), Pt(0, 0.98, FH * 0.7), Pt(1, 0.98, FH * 0.7)]; g.strokeStyle = 'rgba(220,170,110,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(ra[0][0], ra[0][1]); g.lineTo(ra[1][0], ra[1][1]); g.moveTo(ra[2][0], ra[2][1]); g.lineTo(ra[3][0], ra[3][1]); g.stroke(); }
    if (info.lampy && r() < 0.5) lamp(g, Pt, 0.5, 0.5);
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
  var extra = (info.trees ? 4 : 0) + (info.sub ? 3 : 0) + (info.deco === 'tree' ? 4 : info.crane ? 8 : info.cont ? 4 : info.deco ? 2 : 0) + (info.roof ? 2 : 0) + (info.h || info.fl || info.deco || info.crane || info.cont ? 4 : 0);
  var rx = Math.max(info.roof ? (ROOFX[info.roof] || 2) : 0, info.orn && info.orn.length ? 3 : 0), dn = info.hwg === 'sunk' ? 3.8 * FH + 6 : 0;
  var hpx = Math.max(topFl + rx, extra) * FH + 14, sw = Math.ceil(TW + 8), sh;
  if (info.rp) for (k = 0; k < info.rp.length; k++) for (var kq = 0; kq < info.rp[k].pts.length; kq++) hpx = Math.max(hpx, info.rp[k].pts[kq][2] + 14);
  sh = Math.ceil(hpx + TH + 6 + dn);
  var pw = Math.ceil(sw * SQ), ph = Math.ceil(sh * SQ), ent = atlasAlloc(pw, ph, ck(i, j), cache), g = scratchCtx(pw, ph); g.setTransform(SQ, 0, 0, SQ, 0, 0); g.q = SQ;
  var ox = TW / 2 + 4, oy = sh - TH - 3 - dn, Pt = mkP(ox, oy);
  if (info.hwg === 'sunk') drawTrench(g, ox, oy, Pt, info, i, j);
  else {
    poly(g, [Pt(0, 0, 0), Pt(1, 0, 0), Pt(1, 1, 0), Pt(0, 1, 0)], GROUND[info.g] || GROUND.pave, true);
    groundDetails(g, Pt, info, rng);
  }
  if (info.trees) info.trees.forEach(function (q) {                  // street and median trees, smaller than park trees
    var tcol = TREE[Math.floor(hash(i, j, 72) * 3)];
    box(g, ox, oy, q[0] - 0.03, q[0] + 0.03, q[1] - 0.03, q[1] + 0.03, 0, FH * 0.8, TRUNK, { nostroke: true });
    box(g, ox, oy, q[0] - 0.13, q[0] + 0.13, q[1] - 0.13, q[1] + 0.13, FH * 0.8, FH * 2, tcol); box(g, ox, oy, q[0] - 0.08, q[0] + 0.08, q[1] - 0.08, q[1] + 0.08, FH * 2, FH * 2.7, tcol);
  });
  if (info.rp) drawRamps(g, ox, oy, Pt, info.rp);
  if (info.sub) drawSubway(g, ox, oy, Pt, info.sub);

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
  } else if (info.deco === 'planter') {
    var PL = { top: '#7a4a2a', hi: '#b8784a', left: '#5a3a22', right: '#33200f' };
    if (info.rot) box(g, ox, oy, 0.4, 0.6, 0.12, 0.88, 0, FH * 0.45, PL, { nostroke: true }); else box(g, ox, oy, 0.12, 0.88, 0.4, 0.6, 0, FH * 0.45, PL, { nostroke: true });
    var FLW = ['#ff5aa0', '#ffd23a', '#5ad0e0', '#ff8a3a', '#b06aff'];
    for (k = 0; k < 9; k++) { var fp = info.rot ? Pt(0.45 + rng() * 0.1, 0.16 + k * 0.08, FH * 0.5) : Pt(0.16 + k * 0.08, 0.45 + rng() * 0.1, FH * 0.5); g.fillStyle = FLW[(k + (info.uv || 0)) % FLW.length]; g.fillRect(fp[0] - 1.2, fp[1] - 1.2, 2.4, 2.4); }
  } else if (info.deco === 'towel') {
    var TW2 = ['#e0552f', '#2e86b6', '#f0b23a'][info.uv || 0], tw = info.rot ? [0.3, 0.7, 0.18, 0.82] : [0.18, 0.82, 0.3, 0.7];
    poly(g, [Pt(tw[0], tw[2], 0.5), Pt(tw[1], tw[2], 0.5), Pt(tw[1], tw[3], 0.5), Pt(tw[0], tw[3], 0.5)], TW2, true);
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; for (k = 1; k < 4; k++) { var s0 = info.rot ? [Pt(0.3 + k * 0.1, 0.18, 0.5), Pt(0.3 + k * 0.1, 0.82, 0.5)] : [Pt(0.18, 0.3 + k * 0.1, 0.5), Pt(0.82, 0.3 + k * 0.1, 0.5)]; g.beginPath(); g.moveTo(s0[0][0], s0[0][1]); g.lineTo(s0[1][0], s0[1][1]); g.stroke(); }
  } else if (info.deco === 'net') {                                       // a volleyball court: boundary lines, two posts and a net
    g.strokeStyle = 'rgba(255,250,235,.7)'; g.lineWidth = 1; var cp = [Pt(0.08, 0.08, 0.4), Pt(0.92, 0.08, 0.4), Pt(0.92, 0.92, 0.4), Pt(0.08, 0.92, 0.4)]; g.beginPath(); g.moveTo(cp[0][0], cp[0][1]); for (k = 1; k < 4; k++) g.lineTo(cp[k][0], cp[k][1]); g.closePath(); g.stroke();
    var POST = { top: '#d8d0c0', hi: '#fff', left: '#a8a090', right: '#605a50' }, NETC = { top: '#f4f0e4', hi: '#fff', left: '#e8e0d0', right: '#c8c0b0' };
    if (info.rot) { box(g, ox, oy, 0.06, 0.1, 0.49, 0.51, 0, FH * 1.6, POST, { nostroke: true }); box(g, ox, oy, 0.9, 0.94, 0.49, 0.51, 0, FH * 1.6, POST, { nostroke: true }); box(g, ox, oy, 0.1, 0.9, 0.495, 0.505, FH * 1.05, FH * 1.55, NETC, { nostroke: true }); }
    else { box(g, ox, oy, 0.49, 0.51, 0.06, 0.1, 0, FH * 1.6, POST, { nostroke: true }); box(g, ox, oy, 0.49, 0.51, 0.9, 0.94, 0, FH * 1.6, POST, { nostroke: true }); box(g, ox, oy, 0.495, 0.505, 0.1, 0.9, FH * 1.05, FH * 1.55, NETC, { nostroke: true }); }
  } else if (info.deco === 'tower') {                                    // lifeguard tower on stilts
    var WD2 = { top: '#a8703c', hi: '#d9a468', left: '#7a4c26', right: '#3e2512' }, RD = { top: '#e0482c', hi: '#ff8a68', left: '#c03a22', right: '#7a2414' }, WH = { top: '#f4ead8', hi: '#fff', left: '#d8ccb4', right: '#8a8070' };
    [[0.3, 0.3], [0.62, 0.3], [0.3, 0.62], [0.62, 0.62]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.06, q[1], q[1] + 0.06, 0, FH * 1.4, WD2, { nostroke: true }); });
    box(g, ox, oy, 0.24, 0.76, 0.24, 0.76, FH * 1.4, FH * 1.55, WD2); box(g, ox, oy, 0.3, 0.7, 0.3, 0.7, FH * 1.55, FH * 2.6, WH); box(g, ox, oy, 0.26, 0.74, 0.26, 0.74, FH * 2.6, FH * 2.85, RD);
    box(g, ox, oy, 0.4, 0.6, 0.7, 0.72, FH * 1.9, FH * 2.3, { top: '#20384a', hi: '#4a7a9a', left: '#20384a', right: '#10202a' }, { nostroke: true });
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
    if (info.orn && info.orn.length) drawOrn(g, ox, oy, Pt, info, hpxB, pal, ins, hideL, hideR);
    var yy = hpxB;
    if (info.corn && hpxB > FH * 4) box(g, ox, oy, ins - 0.025, 1 - ins + 0.025, ins - 0.025, 1 - ins + 0.025, hpxB - FH * 0.5, hpxB, pal);
    if (info.roof === 3) [[0.06, 0.06], [0.88, 0.06], [0.06, 0.88], [0.88, 0.88]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.07, q[1], q[1] + 0.07, hpxB, hpxB + FH * 1.7, pal, { nostroke: true }); box(g, ox, oy, q[0] + 0.02, q[0] + 0.05, q[1] + 0.02, q[1] + 0.05, hpxB + FH * 1.7, hpxB + FH * 2.3, pal, { nostroke: true }); });
    for (k = 0; k < caps.length; k++) { var c = caps[k]; box(g, ox, oy, c.ins, 1 - c.ins, c.ins, 1 - c.ins, yy, yy + c.fl * FH, pal, { win: wm && c.ins < 0.3 ? wm : 0, litp: 0.4, rng: rng, cols: 2, lamp: c.lamp }); yy += c.fl * FH; }
    if (info.roof === 4 && !caps.length) {                           /* wooden water tank on legs, as on New York roofs */
      var WT = { top: '#8a5e38', hi: '#c08a58', left: '#5e3e22', right: '#2e1c0e' };
      [[0.3, 0.3], [0.62, 0.3], [0.3, 0.62], [0.62, 0.62]].forEach(function (q) { box(g, ox, oy, q[0], q[0] + 0.07, q[1], q[1] + 0.07, yy, yy + FH * 0.7, TRUNK, { nostroke: true }); });
      box(g, ox, oy, 0.26, 0.74, 0.26, 0.74, yy + FH * 0.7, yy + FH * 1.8, WT); box(g, ox, oy, 0.3, 0.7, 0.3, 0.7, yy + FH * 1.8, yy + FH * 2.1, { top: '#3a2616', hi: '#6a4a2a', left: '#3a2616', right: '#1a0e06' });
    } else if (info.roof >= 5 && !caps.length) drawRoofExtras(g, ox, oy, Pt, info, yy);
    else if (info.roof === 1 && !caps.length) box(g, ox, oy, 0.32, 0.68, 0.32, 0.68, yy, yy + FH * 0.8, pal);
    else if (info.roof === 2 && !caps.length) { box(g, ox, oy, 0.36, 0.64, 0.36, 0.64, yy, yy + FH * 1.2, { top: '#6a5238', hi: '#b08a5e', left: '#42321f', right: '#1f160d' }); box(g, ox, oy, 0.32, 0.68, 0.32, 0.68, yy + FH * 1.2, yy + FH * 1.5, pal); }
  }
  if (info.fl) for (k = 0; k < info.fl.length; k++) { var bx = info.fl[k]; box(g, ox, oy, 0.0, 1.0, 0.36, 0.64, bx.f0 * FH, bx.f1 * FH, PAL[(info.pal || 0) % PAL.length], { win: 'win', litp: 0.5, rng: rng, cols: 3 }); }
  uploadEntry(ent, pw, ph); avgArea += (sw * sh - avgArea) * 0.002;
  var res = { e: ent, w: sw, h: sh, ox: ox, oy: oy, info: info, q: SQ };
  if (info.metro || info.bridge || hwRaised(info)) res.ov = makeOverlay(i, j, info);
  return res;
}

/* metro structure: pier, deck, rails and station canopy, for each line through the cell */
var DECK = { top: '#3a2415', hi: '#e89a58', left: '#5a3820', right: '#22120a' }, PIL = { top: '#3a2415', hi: '#9a6a42', left: '#4a2e1b', right: '#1a0e07' };
var CAN = { top: '#d9904a', hi: '#ffd08a', left: '#8f5628', right: '#3a1d0d' };
function makeOverlay(i, j, info) {
  var m = info.metro || {}, deckY = HT * FH;
  var sh = Math.ceil(Math.max((HT + 5) * FH, info.bridge ? BR_HD + 7.2 * FH + 10 : 0) + TH + 12), sw = Math.ceil(TW + 8);
  var pw = Math.ceil(sw * SQ), ph = Math.ceil(sh * SQ), ent = atlasAlloc(pw, ph, ck(i, j), ovCache), g = scratchCtx(pw, ph); g.setTransform(SQ, 0, 0, SQ, 0, 0); g.q = SQ;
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
    var BUMP = { top: '#d85a38', hi: '#ff9a70', left: '#a83a22', right: '#5a1e10' };       // a buffer stop closes the track where the line ends
    if (L.mj && !L.pj || !L.mj && L.pj) {
      var bo = L.pj ? [0.42, 0.5] : [0.5, 0.58];
      if (ax === 0) box(g, ox, oy, Math.max(0, c - 0.28), Math.min(1, c + 0.28), bo[0], bo[1], deckY, deckY + FH * 0.9, BUMP, { nostroke: true }); else box(g, ox, oy, bo[0], bo[1], Math.max(0, c - 0.28), Math.min(1, c + 0.28), deckY, deckY + FH * 0.9, BUMP, { nostroke: true });
    }
    if (L.st) {                                                       // a station: platform, glass walls, pillars, a curved-look canopy and a lit sign
      var s0 = Math.max(0, c - 0.5), s1 = Math.min(1, c + 0.5), py = deckY + FH * 2.5, GLS = { top: '#ffe9b8', hi: '#fff4d8', left: '#f0c070', right: '#a8742e' }, PLT = { top: '#6a4026', hi: '#ffd08a', left: '#7a4a2a', right: '#2a160a' };
      function SB(a0, a1, b0, b1, y0, y1, col, o) { if (ax === 0) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, o); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, o); }     // (along, across)
      SB(0, 1, s0, s1, deckY - 1, deckY, PLT, { nostroke: true });
      SB(0, 1, s0, s0 + 0.04, deckY, deckY + FH * 1.5, GLS, { nostroke: true }); SB(0, 1, s1 - 0.04, s1, deckY, deckY + FH * 1.5, GLS, { nostroke: true });
      [0.08, 0.92].forEach(function (u) { SB(u - 0.02, u + 0.02, s0, s0 + 0.04, deckY, py, PIL, { nostroke: true }); SB(u - 0.02, u + 0.02, s1 - 0.04, s1, deckY, py, PIL, { nostroke: true }); });
      SB(0, 1, s0 - 0.04, s1 + 0.04, py, py + FH * 0.35, CAN, { nostroke: true }); SB(0, 1, s0 + 0.12, s1 - 0.12, py + FH * 0.35, py + FH * 0.55, CAN, { nostroke: true });
      SB(0.4, 0.6, (s0 + s1) / 2 - 0.05, (s0 + s1) / 2 + 0.05, py + FH * 0.55, py + FH * 1.2, { top: '#ffe9b8', hi: '#fff', left: '#ffd890', right: '#d8a850' }, { nostroke: true });
      var sp = Pt(0.5, 0.5, deckY + FH * 1.4), gl = g.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], 14); gl.addColorStop(0, 'rgba(255,214,150,.55)'); gl.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gl; g.fillRect(sp[0] - 14, sp[1] - 14, 28, 28);
    }
  });
  if (info.bridge) drawBridge(g, ox, oy, Pt, info, i, j);
  if (info.hw) drawViaduct(g, ox, oy, Pt, info, i, j);
  uploadEntry(ent, pw, ph);
  var o = { e: ent, w: sw, h: sh, ox: ox, oy: oy }; ovCache.set(ck(i, j), o); return o;
}

var ovCache = new Map();
function sprite(i, j) {
  var key = ck(i, j), s = cache.get(key);
  if (s && (s.e.dead || (s.ov && s.ov.e.dead))) { cache.delete(key); s = null; }
  if (s && (s.q >= SQ - 0.01 || spriteBudget <= 0)) return s;   // an older, lower-resolution sprite stays until there is time to redo it
  if (spriteBudget <= 0) return null;
  var t0 = performance.now();
  s = makeSprite(i, j); spriteBudget -= performance.now() - t0;
  if (s.e.dead || (s.ov && s.ov.e.dead)) return null;      // the atlas page was recycled while this was being built
  cache.set(key, s);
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
  var J = info.road === 'j', B = J ? info.bridge.J : info.bridge.I, lane = info.side, k0 = (J ? cj : ci) - B.start, N = B.N, R = B.R, type = B.type;
  var hA = deckH(B, k0), hB = deckH(B, k0 + 1), hM = deckH(B, k0 + 0.5), flat = hA === HD && hB === HD;
  var edge = lane === 0 ? 0.04 : 0.96, seamC = lane === 0 ? 0.96 : 0.04, c0 = lane === 0 ? 0 : 0.88, c1 = lane === 0 ? 0.12 : 1, th = type === 'beam' ? 5 : 3;
  function Q(sv, c, h) { return J ? Pt(c, sv, h) : Pt(sv, c, h); }          // sv along the bridge, c across, h height in px
  function Bx(a0, a1, b0, b1, y0, y1, col, o) { if (J) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, o); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, o); }   // (along range, across range)
  function Ln(s0, c, h0, s1, h1) { var p = Q(s0, c, h0), q = Q(s1, c, h1); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
  function slab(col, ca, cb, ya, yb, thick) {                              // a sloping slab: top at ya (start) and yb (end), thickness thick, across ca..cb
    poly(g, [Q(0, cb, ya - thick), Q(1, cb, yb - thick), Q(1, cb, yb), Q(0, cb, ya)], J ? col.right : col.left, true);
    poly(g, [Q(0, ca, ya), Q(1, ca, yb), Q(1, cb, yb), Q(0, cb, ya)], col.top, true);
    g.strokeStyle = col.hi; g.lineWidth = 1; g.beginPath(); var p = Q(0, cb, ya), q = Q(1, cb, yb); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
  }
  function poly2(f, u0, u1) {                                              // a curve over the flat part only
    var on = false; g.beginPath();
    for (var m = 0; m <= 6; m++) { var u = k0 + m / 6; if (u < u0 || u > u1) { on = false; continue; } var p = Q(m / 6, edge, f(u)); if (on) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); on = true; }
    g.stroke();
  }
  g.lineJoin = 'round';
  var Nf = N - 2 * R;
  /* piers under the median every third cell, up to the deck; the cable types stand on their towers instead */
  if (type !== 'susp' && type !== 'stay' && k0 % 3 === 1 && hM > th + 2) Bx(0.38, 0.62, c0, c1, 0, hM - th, PIL, { noTop: true });
  slab(BR_DECK, 0, 1, hA, hB, th);
  g.strokeStyle = 'rgba(240,170,80,.55)'; g.lineWidth = 1; g.setLineDash([4, 4]); Ln(0, seamC, hA, 1, hB); g.setLineDash([]);
  var pc0 = lane === 0 ? 0 : 0.94, pc1 = lane === 0 ? 0.06 : 1, pt = FH * 0.4;
  poly(g, [Q(0, pc1, hA + pt), Q(1, pc1, hB + pt), Q(1, pc1, hB), Q(0, pc1, hA)], J ? BR_PAR.right : BR_PAR.left, true);
  poly(g, [Q(0, pc0, hA + pt), Q(1, pc0, hB + pt), Q(1, pc1, hB + pt), Q(0, pc1, hA + pt)], BR_PAR.top, true);
  if (k0 % 2 === 0) { var lp = Q(0.5, edge, hM + FH * 0.9), gr = g.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 7); gr.addColorStop(0, 'rgba(255,200,120,.55)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gr; g.fillRect(lp[0] - 7, lp[1] - 7, 14, 14); g.fillStyle = '#ffe2b0'; g.fillRect(lp[0] - 1, lp[1] - 1, 2, 2); }
  g.lineCap = 'round';
  var kf = k0 - R;                                                        // position inside the flat part
  if (type === 'truss' && flat) {
    var Hc = HD + FH * 2.2, lo = HD + FH * 0.4, even = k0 % 2 === 0;
    g.strokeStyle = '#ffc98a'; g.lineWidth = 1.4; Ln(0, edge, Hc, 1, Hc); g.lineWidth = 1; g.strokeStyle = 'rgba(255,200,130,.85)';
    Ln(0, edge, lo, 0, Hc); Ln(0.5, edge, lo, 0.5, Hc);
    if (even) { Ln(0, edge, lo, 0.5, Hc); Ln(0.5, edge, Hc, 1, lo); } else { Ln(0, edge, Hc, 0.5, lo); Ln(0.5, edge, lo, 1, Hc); }
  } else if (type === 'arch') {
    var AH = Math.min(6, 0.4 * Nf) * FH, rib = function (u) { var f = (u - R) / Nf; return HD + AH * 4 * f * (1 - f); };
    g.strokeStyle = '#ffd08a'; g.lineWidth = 2; poly2(rib, R, N - R);
    g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,205,140,.7)'; [0.1, 0.5, 0.9].forEach(function (sv) { var u = k0 + sv; if (u < R || u > N - R) return; var h = rib(u); if (h > HD + FH * 0.6) Ln(sv, edge, HD + FH * 0.4, sv, h); });
  } else if (type === 'susp') {
    var tA = R + 0.2 * Nf, tB = R + 0.8 * Nf, Ht = HD + FH * 6.4, ymin = HD + FH * 0.8, anc = HD + FH * 0.5, mid = R + Nf / 2;
    var cab = function (u) { if (u <= tA) return anc + (Ht - anc) * ((u - R) / (tA - R)); if (u >= tB) return anc + (Ht - anc) * ((N - R - u) / (N - R - tB)); var f = (u - mid) / (Nf / 2 - 0.2 * Nf); return ymin + (Ht - ymin) * f * f; };
    g.strokeStyle = '#ffe0b0'; g.lineWidth = 1.5; poly2(cab, R, N - R);
    g.lineWidth = 0.7; g.strokeStyle = 'rgba(255,205,140,.6)'; [0.25, 0.75].forEach(function (sv) { var u = k0 + sv; if (u > tA && u < tB) Ln(sv, edge, HD + FH * 0.4, sv, cab(u)); });
    [tA, tB].forEach(function (tu) { var sv = tu - k0; if (sv < 0 || sv >= 1) return;
      Bx(sv - 0.05, sv + 0.05, c0, c1, 0, Ht, BR_STEEL, { nostroke: true });
      Bx(sv - 0.035, sv + 0.035, 0, 1, Ht - FH * 0.9, Ht - FH * 0.4, BR_STEEL, { nostroke: true }); Bx(sv - 0.035, sv + 0.035, 0, 1, HD + FH * 2, HD + FH * 2.5, BR_STEEL, { nostroke: true }); });
  } else if (type === 'stay') {
    var Hp = HD + FH * 6, ups = Nf < 24 ? [R + Nf / 2] : [R + 0.3 * Nf, R + 0.7 * Nf];
    ups.forEach(function (up) {
      var sv = up - k0;
      if (sv >= 0 && sv < 1) { Bx(sv - 0.05, sv + 0.05, c0, c1, 0, Hp, BR_STEEL, { nostroke: true }); Bx(sv - 0.035, sv + 0.035, 0, 1, Hp - FH * 1.4, Hp - FH * 0.9, BR_STEEL, { nostroke: true }); }
      if (Math.abs(k0 + 0.5 - up) > 6) return;
      g.strokeStyle = 'rgba(255,217,160,.85)'; g.lineWidth = 0.9;
      for (var q = 1; q <= 6; q++) for (var sg = -1; sg <= 1; sg += 2) {
        var ud = up + sg * 0.7 * q;
        if (ud < R || ud > N - R) continue;
        Ln(sv, edge, Hp - (7 - q) * FH * 0.5, ud - k0, HD + FH * 0.4);
      }
    });
  }
  g.lineCap = 'butt';
}

/* ----- ramp structures: ribbons of deck that run from one cell edge to another (straight or a quarter turn), rising or falling ----- */
var RMID = { W: [0, 0.5], E: [1, 0.5], N: [0.5, 0], S: [0.5, 1] };
function rampPoint(a, b, t) {
  var ma = RMID[a], mb = RMID[b];
  if ((a === 'W' && b === 'E') || (a === 'E' && b === 'W') || (a === 'N' && b === 'S') || (a === 'S' && b === 'N')) return [ma[0] + (mb[0] - ma[0]) * t, ma[1] + (mb[1] - ma[1]) * t];
  var cx = (a === 'W' || b === 'W') ? 0 : 1, cy = (a === 'N' || b === 'N') ? 0 : 1, a0 = Math.atan2(ma[1] - cy, ma[0] - cx), a1 = Math.atan2(mb[1] - cy, mb[0] - cx), d = a1 - a0;
  if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
  return [cx + 0.5 * Math.cos(a0 + d * t), cy + 0.5 * Math.sin(a0 + d * t)];
}
function drawRamps(g, ox, oy, Pt, pieces) {
  var th = 4;
  pieces.forEach(function (rp) {
    var pts = rp.pts, n = pts.length, k, L = [], Rr = [];
    if (n < 2) return;
    for (k = 0; k < n; k++) {
      var a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
      var W2 = (pts[k][3] != null ? pts[k][3] : rp.w) / 2; L.push([pts[k][0] + nx * W2, pts[k][1] + ny * W2]); Rr.push([pts[k][0] - nx * W2, pts[k][1] - ny * W2]);
    }
    function P3(c, h) { return Pt(c[0], c[1], h); }
    for (k = 0; k < n; k += 8) {                                   // pier bents: a column under the centre line with a cross-head, like the viaduct
      var h = pts[k][2], wk = (pts[k][3] != null ? pts[k][3] : rp.w);
      if (h > 12 && k > 0 && k < n - 1 && wk > 0.2) { box(g, ox, oy, pts[k][0] - 0.07, pts[k][0] + 0.07, pts[k][1] - 0.07, pts[k][1] + 0.07, 0, h - th - FH * 0.4, PIL, { noTop: true, nostroke: true }); box(g, ox, oy, pts[k][0] - 0.16, pts[k][0] + 0.16, pts[k][1] - 0.16, pts[k][1] + 0.16, h - th - FH * 0.4, h - th, PIL, { nostroke: true }); }
    }
    for (k = 0; k < n - 1; k++) {
      var A = pts[k], B = pts[k + 1];
      poly(g, [P3(L[k], A[2] - th), P3(L[k + 1], B[2] - th), P3(L[k + 1], B[2]), P3(L[k], A[2])], BR_DECK.right, true);
      poly(g, [P3(Rr[k], A[2] - th), P3(Rr[k + 1], B[2] - th), P3(Rr[k + 1], B[2]), P3(Rr[k], A[2])], BR_DECK.left, true);
    }
    for (k = 0; k < n - 1; k++) poly(g, [P3(L[k], pts[k][2]), P3(L[k + 1], pts[k + 1][2]), P3(Rr[k + 1], pts[k + 1][2]), P3(Rr[k], pts[k][2])], '#34241a', true);
    var PB = FH * 0.5;                                              // low concrete parapets along both edges; they fade out where the ramp thins into the lane
    [L, Rr].forEach(function (E, side) {
      for (k = 0; k < n - 1; k++) {
        if ((pts[k][3] != null ? pts[k][3] : rp.w) < 0.18) continue;
        var A = pts[k], B = pts[k + 1];
        poly(g, [P3(E[k], A[2] + PB), P3(E[k + 1], B[2] + PB), P3(E[k + 1], B[2]), P3(E[k], A[2])], side ? '#8a6a4c' : '#54402c', true);
        var dxk = (E[k + 1][0] - E[k][0]), dyk = (E[k + 1][1] - E[k][1]), l2 = Math.hypot(dxk, dyk) || 1, ex = -dyk / l2 * 0.05 * (side ? -1 : 1), ey = dxk / l2 * 0.05 * (side ? -1 : 1);
        poly(g, [P3(E[k], A[2] + PB), P3(E[k + 1], B[2] + PB), P3([E[k + 1][0] + ex, E[k + 1][1] + ey], B[2] + PB), P3([E[k][0] + ex, E[k][1] + ey], A[2] + PB)], '#c9a67c', true);
      }
    });
    g.lineWidth = 1; [L, Rr].forEach(function (E) { g.strokeStyle = 'rgba(255,214,160,.6)'; g.beginPath(); E.forEach(function (q, m) { var pp = P3(q, pts[m][2]); m ? g.lineTo(pp[0], pp[1]) : g.moveTo(pp[0], pp[1]); }); g.stroke(); });
    g.strokeStyle = 'rgba(240,170,80,.55)'; g.setLineDash([3, 3]); g.beginPath(); pts.forEach(function (q, m) { var pp = Pt(q[0], q[1], q[2]); m ? g.lineTo(pp[0], pp[1]) : g.moveTo(pp[0], pp[1]); }); g.stroke(); g.setLineDash([]);
  });
}

/* ----- the elevated expressway: a slab on pier cross-heads, concrete barriers, lane lines and lamps; one slice per cell ----- */
function drawViaduct(g, ox, oy, Pt, info, ci, cj) {
  ['J', 'I'].forEach(function (ax) {
    var H = info.hw[ax]; if (!H || H.run.mode === 'sunk') return;
    var J = ax === 'J', run = H.run, lane = H.lane, hA = hwHeight(run, H.u0), hB = hwHeight(run, H.u0 + 1), hM = hwHeight(run, H.u0 + 0.5), th = 4;
    if (hM < 1) return;
    function Q(sv, c, h) { return J ? Pt(c, sv, h) : Pt(sv, c, h); }
    function Bx(a0, a1, b0, b1, y0, y1, col, o) { if (J) box(g, ox, oy, b0, b1, a0, a1, y0, y1, col, o); else box(g, ox, oy, a0, a1, b0, b1, y0, y1, col, o); }
    var c0 = lane === 0 ? 0.88 : 0, c1 = lane === 0 ? 1 : 0.12, seam = lane === 0 ? 0.96 : 0.04;
    if (hM > 12 && H.u0 % 2 === 0) {                                  // pier with a cross-head under the seam between the carriageways
      Bx(0.4, 0.6, c0, c1, 0, hM - th - FH * 0.5, PIL, { noTop: true });
      Bx(0.3, 0.7, 0, 1, hM - th - FH * 0.5, hM - th, PIL);
    }
    poly(g, [Q(0, 1, hA - th), Q(1, 1, hB - th), Q(1, 1, hB), Q(0, 1, hA)], J ? BR_DECK.right : BR_DECK.left, true);
    poly(g, [Q(0, 0, hA), Q(1, 0, hB), Q(1, 1, hB), Q(0, 1, hA)], '#34241a', true);
    g.lineWidth = 1; g.strokeStyle = 'rgba(240,170,80,.5)'; g.setLineDash([4, 4]); var p = Q(0, 0.5, hA), q = Q(1, 0.5, hB); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]);
    var mb0 = lane === 0 ? 0.93 : 0, mb1 = lane === 0 ? 1 : 0.07, mh = FH * 0.7, MB = { top: '#b08c68', left: '#8a6a4c', right: '#54402c' };   // a concrete barrier splits the two carriageways
    poly(g, [Q(0, mb1, hA + mh), Q(1, mb1, hB + mh), Q(1, mb1, hB), Q(0, mb1, hA)], J ? MB.right : MB.left, true);
    poly(g, [Q(0, mb0, hA + mh), Q(1, mb0, hB + mh), Q(1, mb1, hB + mh), Q(0, mb1, hA + mh)], MB.top, true);
    var oc = lane === 0 ? 0.08 : 0.92; g.strokeStyle = 'rgba(255,240,215,.55)'; p = Q(0, oc, hA); q = Q(1, oc, hB); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
    var b0 = lane === 0 ? 0 : 0.93, b1 = lane === 0 ? 0.07 : 1, bh = FH * 0.55, CONC = { top: '#9a7a5c', hi: '#d8b890', left: '#7a5c42', right: '#4a3624' };
    if (!info.hwm) poly(g, [Q(0, b1, hA + bh), Q(1, b1, hB + bh), Q(1, b1, hB), Q(0, b1, hA)], J ? CONC.right : CONC.left, true);
    if (!info.hwm) poly(g, [Q(0, b0, hA + bh), Q(1, b0, hB + bh), Q(1, b1, hB + bh), Q(0, b1, hA + bh)], CONC.top, true);
    if (H.u0 % 2 === 0 && hM > 8) { var lp = Q(0.5, lane === 0 ? 0.04 : 0.96, hM + bh + FH * 0.9), gr = g.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 8); gr.addColorStop(0, 'rgba(255,190,100,.6)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(lp[0] - 8, lp[1] - 8, 16, 16); g.fillStyle = '#ffd9a0'; g.fillRect(lp[0] - 1, lp[1] - 1, 2, 2); Bx(0.48, 0.52, lane === 0 ? 0.02 : 0.96, lane === 0 ? 0.06 : 1, hM + bh, hM + bh + FH * 0.9, PIL, { nostroke: true }); }
  });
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
function hwRaised(info) { var h = info.hw; return !!h && ((h.J && h.J.run.mode !== 'sunk') || (h.I && h.I.run.mode !== 'sunk')); }

/* a cut-and-cover expressway: no ground, a floor sunk below street level, the far retaining wall in view and a fence along the rim */
function drawTrench(g, ox, oy, Pt, info, ci, cj) {
  var A = info.hw.J || info.hw.I, J = !!info.hw.J, run = A.run, d0 = hwHeight(run, A.u0), d1 = hwHeight(run, A.u0 + 1), lane = A.lane;
  function Q(sv, c, h) { return J ? Pt(c, sv, h) : Pt(sv, c, h); }
  poly(g, [Q(0, 0, d0), Q(1, 0, d1), Q(1, 1, d1), Q(0, 1, d0)], '#241812', true);
  if (lane === 0) {
    poly(g, [Q(0, 0, d0), Q(1, 0, d1), Q(1, 0, 0), Q(0, 0, 0)], J ? '#6a4a34' : '#7e5a40', true);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1; g.beginPath();
    for (var k = 1; k < 4; k++) { var u = k / 4, pa = Q(u, 0, d0 + (d1 - d0) * u), pb = Q(u, 0, 0); g.moveTo(pa[0], pa[1]); g.lineTo(pb[0], pb[1]); } g.stroke();
    var r0 = Q(0, 0, 0), r1 = Q(1, 0, 0); g.strokeStyle = 'rgba(255,214,160,.5)'; g.beginPath(); g.moveTo(r0[0], r0[1]); g.lineTo(r1[0], r1[1]); g.stroke();
  }
  g.strokeStyle = 'rgba(240,170,80,.5)'; g.setLineDash([4, 4]); var p = Q(0, 0.5, d0), q = Q(1, 0.5, d1); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]);
  var m0 = lane === 0 ? 0.97 : 0.03; g.strokeStyle = 'rgba(255,240,215,.45)'; p = Q(0, m0, d0); q = Q(1, m0, d1); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
  if (lane === 1) {
    g.strokeStyle = 'rgba(200,160,110,.75)'; [0, FH * 0.7].forEach(function (h) { var a = Q(0, 0.96, h), b = Q(1, 0.96, h); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); });
  }
  if (A.u0 % 3 === 0) { var lp = Q(0.5, lane === 0 ? 0.05 : 0.95, d0 + FH * 2.2), gr = g.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 8); gr.addColorStop(0, 'rgba(255,190,100,.5)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(lp[0] - 8, lp[1] - 8, 16, 16); g.fillStyle = '#ffd9a0'; g.fillRect(lp[0] - 1, lp[1] - 1, 2, 2); }
}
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
