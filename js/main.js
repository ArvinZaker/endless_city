'use strict';
/* Frame loop, camera, input. World pixels are drawn under one transform (centre + camera + zoom S). */
var dtS = 16.7, zT = 0, zAx = 0, zAy = 0, pfCur = 0, pendX = 0, pendY = 0;
var last = performance.now(), vx = 0, vy = 0, drifting = !reduce && !SHOT, grabbed = false, birdsReady = false;
var posEl = document.getElementById('pos'), hint = document.getElementById('hint');
var BG = '#150d09', mT = QS.match(/[?&]t=(\d+)/), SHOTT = mT ? +mT[1] : 40, mZ = QS.match(/[?&]z=([\d.]+)/);

function frame(now) {
  var dt = Math.min(50, now - last); last = now;
  dtS += (dt - dtS) * 0.1; var dtD = Math.min(dt, dtS * 1.5 + 1);   // drift moves by a smoothed step, so one slow frame never shows as a jump
  var VMAX = 1.1, sp0 = Math.hypot(vx, vy); if (sp0 > VMAX) { vx *= VMAX / sp0; vy *= VMAX / sp0; }   // top speed, px per ms on screen
  if (pendX || pendY) {                                // dragging: the camera follows the pointer with a speed limit and easing
    var k0 = 1 - Math.exp(-dt / 55), sx = pendX * k0, sy = pendY * k0, ml = 1.5 * dt / S, sl = Math.hypot(sx, sy);
    if (sl > ml) { sx *= ml / sl; sy *= ml / sl; }
    camX += sx; camY += sy; pendX -= sx; pendY -= sy; if (Math.abs(pendX) + Math.abs(pendY) < 0.05) pendX = pendY = 0;
  }
  if (!grabbed) {
    camX += vx * dt / S; camY += vy * dt / S; var damp = Math.pow(0.0025, dt / 1000); vx *= damp; vy *= damp;
    if (drifting && Math.abs(vx) + Math.abs(vy) < 0.002) { camX -= dtD * 0.018; camY -= dtD * 0.009; }
  }
  if (zT && Math.abs(zT - S) > 0.0008) zoomAt(S + (zT - S) * (1 - Math.exp(-dt / 85)), zAx, zAy); else zT = 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * (W / 2 + camX * S), dpr * (H / 2 + camY * S));
  var vx0 = -W / 2 / S - camX, vx1 = W / 2 / S - camX, vy0 = -H / 2 / S - camY, vy1 = H / 2 / S - camY;
  var maxH = (MAXF + 14) * FH + 30, xs = [vx0 - TW, vx1 + TW], ys = [vy0 - TH * 2, vy1 + maxH + TH], imin = 1e9, imax = -1e9, jmin = 1e9, jmax = -1e9;
  for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
    var ci = (xs[a] / (TW / 2) + ys[b] / (TH / 2)) / 2, cj = (ys[b] / (TH / 2) - xs[a] / (TW / 2)) / 2;
    imin = Math.min(imin, ci); imax = Math.max(imax, ci); jmin = Math.min(jmin, cj); jmax = Math.max(jmax, cj);
  }
  imin = Math.floor(imin) - 1; imax = Math.ceil(imax) + 1; jmin = Math.floor(jmin) - 1; jmax = Math.ceil(jmax) + 1;
  var need = dpr * S; SQ = need < 0.9 ? 0.75 : need < 1.25 ? 1 : need < 1.75 ? 1.5 : 2;   // sprite detail follows the zoom, so far views stay light
  spriteBudget = SHOT ? 1e9 : 9;
  var t = SHOT ? SHOTT : now / 1000;
  for (var s = imin + jmin; s <= imax + jmax; s++) {
    var i0 = Math.max(imin, s - jmax), i1 = Math.min(imax, s - jmin);
    for (var i = i0; i <= i1; i++) {
      var j = s - i, px = (i - j) * TW / 2, py = (i + j) * TH / 2;
      if (px < vx0 - TW * 1.5 || px > vx1 + TW * 1.5 || py < vy0 - TH * 2 || py > vy1 + maxH + TH) continue;
      var sp = sprite(i, j), info;
      if (!sp) {                                       // not built yet: flat ground so there are no holes while moving
        info = cellInfo(i, j); ctx.fillStyle = GROUND[info.g] || GROUND.pave;
        ctx.beginPath(); ctx.moveTo(px, py - 0.5); ctx.lineTo(px + TW / 2 + 0.5, py + TH / 2); ctx.lineTo(px, py + TH + 0.5); ctx.lineTo(px - TW / 2 - 0.5, py + TH / 2); ctx.fill();
        continue;
      }
      info = sp.info;
      var sy0 = py - sp.oy, top = sp.ov ? Math.min(sy0, py - sp.ov.oy) : sy0;
      if (top > vy1 || sy0 + sp.h < vy0) continue;      // nothing of this cell (sprite or metro overlay) reaches the screen
      ctx.drawImage(sp.c, px - sp.ox, sy0, sp.w, sp.h);
      if (info.road) { if (S > 0.55) drawCars(i, j, info, px, py, t, info.bridge ? BR_HD : 0); drawPeds(i, j, info, px, py, t); }
      else { if (info.g === 'water') drawShips(i, j, px, py, t); else drawPeds(i, j, info, px, py, t); }
      if (sp.ov) { ctx.drawImage(sp.ov.c, px - sp.ov.ox, py - sp.ov.oy, sp.ov.w, sp.ov.h); drawTrain(i, j, info, px, py, t); }
    }
  }
  if (!SHOT) prefetch(imin, imax, jmin, jmax);
  if (!birdsReady) { initBirds(vx0, vy0, vx1, vy1); birdsReady = true; }
  drawBirds(t, dt, vx0, vy0, vx1, vy1);
  if (mode && ghost) drawGhost();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  var ci0 = Math.round(((-camX) / (TW / 2) + (-camY) / (TH / 2)) / 2), cj0 = Math.round(((-camY) / (TH / 2) - (-camX) / (TW / 2)) / 2);
  posEl.textContent = ci0 + ' , ' + cj0;
  if (!SHOT) requestAnimationFrame(frame);
}
/* build sprites just outside the view, a slice of the ring per frame, so panning finds them ready */
function prefetch(imin, imax, jmin, jmax) {
  var M = 7, i0 = imin - M, j0 = jmin - M, w = imax - imin + 1 + 2 * M, h = jmax - jmin + 1 + 2 * M, n = w * h, t0 = performance.now();
  spriteBudget = 3.5;
  for (var k = 0; k < 500 && spriteBudget > 0; k++) {
    pfCur = (pfCur + 1) % n;
    var i = i0 + pfCur % w, j = j0 + (pfCur / w | 0);
    if (!cache.has(ck(i, j))) sprite(i, j);
  }
}
function drawGhost() {
  var pl = tool === 'build' ? selectionPlan() : { w: 1, h: 1 };
  var i0 = ghost[0], j0 = ghost[1];
  ctx.save(); ctx.lineWidth = 2 / S; ctx.strokeStyle = tool === 'erase' ? 'rgba(255,90,60,.95)' : 'rgba(255,207,138,.95)'; ctx.fillStyle = tool === 'erase' ? 'rgba(255,90,60,.2)' : 'rgba(255,170,90,.22)';
  var P0 = function (i, j) { return [(i - j) * TW / 2, (i + j) * TH / 2]; };
  var a = P0(i0, j0), b = P0(i0 + pl.w, j0), c = P0(i0 + pl.w, j0 + pl.h), d = P0(i0, j0 + pl.h);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (tool === 'build') {
    var hh = sel.H * FH; ctx.strokeStyle = 'rgba(255,207,138,.5)'; ctx.lineWidth = 1 / S;
    ctx.beginPath(); [a, b, c, d].forEach(function (p) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - hh); }); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(a[0], a[1] - hh); ctx.lineTo(b[0], b[1] - hh); ctx.lineTo(c[0], c[1] - hh); ctx.lineTo(d[0], d[1] - hh); ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}

/* ----- input ----- */
var MINZ = 0.45, MAXZ = 2.4;
var ptr = {}, np = 0, lastD = 0, lt = 0, downAt = null, moved = 0;
function interact() { drifting = false; hint.classList.add('quiet'); }
function cellAt(x, y) {
  var wx = (x - W / 2) / S - camX, wy = (y - H / 2) / S - camY;
  return [Math.floor((wx / (TW / 2) + wy / (TH / 2)) / 2), Math.floor((wy / (TH / 2) - wx / (TW / 2)) / 2)];
}
function zoomAt(nz, sx, sy) {                       // keep the world point under (sx, sy) fixed
  nz = clamp(nz, MINZ, MAXZ);
  var mx = sx - W / 2, my = sy - H / 2;
  camX += mx / nz - mx / S; camY += my / nz - my / S; S = nz;
}
function zoomBy(f) { zT = clamp((zT || S) * f, MINZ, MAXZ); zAx = W / 2; zAy = H / 2; interact(); }
document.getElementById('zin').addEventListener('click', function () { zoomBy(1.35); });
document.getElementById('zout').addEventListener('click', function () { zoomBy(1 / 1.35); });
cv.addEventListener('pointerdown', function (e) { try { cv.setPointerCapture(e.pointerId); } catch (err) {} ptr[e.pointerId] = [e.clientX, e.clientY]; np++; grabbed = true; vx = vy = 0; cv.classList.add('drag'); interact(); lt = performance.now(); downAt = [e.clientX, e.clientY]; moved = 0; });
cv.addEventListener('pointermove', function (e) {
  if (mode) ghost = cellAt(e.clientX, e.clientY);
  var p = ptr[e.pointerId]; if (!p) return;
  var nx = e.clientX, ny = e.clientY;
  if (np === 2) {
    var ids = Object.keys(ptr), o = ptr[ids[0] == e.pointerId ? ids[1] : ids[0]], dd = Math.hypot(nx - o[0], ny - o[1]);
    zT = 0; if (lastD) zoomAt(S * dd / lastD, (nx + o[0]) / 2, (ny + o[1]) / 2); lastD = dd; moved = 99;
  } else {
    var dx = nx - p[0], dy = ny - p[1], now = performance.now(), dtm = Math.max(1, now - lt); lt = now;
    pendX += dx / S; pendY += dy / S; vx = clamp(dx / dtm, -1.1, 1.1); vy = clamp(dy / dtm, -1.1, 1.1); moved += Math.abs(dx) + Math.abs(dy);
  }
  ptr[e.pointerId] = [nx, ny];
});
function up(e) {
  if (!ptr[e.pointerId]) return;
  if (mode && np === 1 && moved < 6 && downAt && e.type === 'pointerup') place(cellAt(e.clientX, e.clientY), e.button === 2);
  delete ptr[e.pointerId]; np = Math.max(0, np - 1); lastD = 0; if (!np) { grabbed = false; cv.classList.remove('drag'); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('contextmenu', function (e) { if (mode) { e.preventDefault(); place(cellAt(e.clientX, e.clientY), true); } });
cv.addEventListener('wheel', function (e) { e.preventDefault(); interact(); zT = 0; zoomAt(S * Math.exp(-e.deltaY * 0.0012), e.clientX, e.clientY); }, { passive: false });
window.addEventListener('keydown', function (e) {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  var k = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], a: [1, 0], d: [-1, 0], w: [0, 1], s: [0, -1] }[e.key];
  if (k) { e.preventDefault(); interact(); vx = clamp(vx + k[0] * 0.18, -0.7, 0.7); vy = clamp(vy + k[1] * 0.09, -0.35, 0.35); }
  if (e.key === '+' || e.key === '=') zoomBy(1.35);
  if (e.key === '-' || e.key === '_') zoomBy(1 / 1.35);
  if (e.key === 'b' || e.key === 'B') toggleEdit();
  if (e.key === 'r' || e.key === 'R') { sel.rot = !sel.rot; }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
});

function resize() { W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); if (SHOT) requestAnimationFrame(frame); }
addEventListener('resize', resize); resize();
S = W < 600 ? 0.6 : 0.8;
if (mZ) S = clamp(+mZ[1], MINZ, MAXZ);
camX = -W * 0.05; camY = -H * 0.1;
if (mAt) { var ai = +mAt[1], aj = +mAt[2]; camX = -((ai - aj) * TW / 2); camY = -((ai + aj) * TH / 2); }
loadEdits(); syncSize(); rebuildOverrides();
requestAnimationFrame(frame);
