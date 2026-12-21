'use strict';
/* Frame loop, camera, input. World pixels are drawn under one transform (centre + camera + zoom S). */
var SK = [], SA = [], SX = [], SY = [];                  // this frame's buildings and decks, in drawing order
function byKey(p, q) { return p[0] - q[0]; }
var warmed = false, holes = 0, dtS = 16.7, zT = 0, zAx = 0, zAy = 0, pfCur = 0, pendX = 0, pendY = 0;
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
  if (CFG.wall && !grabbed && !drifting) drifting = true;                 // wallpaper mode never stops drifting
  if (!grabbed) {
    camX += vx * dt / S; camY += vy * dt / S; var damp = Math.pow(0.0025, dt / 1000); vx *= damp; vy *= damp;
    if (drifting && Math.abs(vx) + Math.abs(vy) < 0.002) { camX -= dtD * 0.018 * CFG.drift; camY -= dtD * 0.009 * CFG.drift; }
  }
  if (zT && Math.abs(zT - S) > 0.0008) zoomAt(S + (zT - S) * (1 - Math.exp(-dt / 85)), zAx, zAy); else zT = 0;
  var vx0 = -W / 2 / S - camX, vx1 = W / 2 / S - camX, vy0 = -H / 2 / S - camY, vy1 = H / 2 / S - camY;
  var maxH = (MAXF + 14) * FH + 30, xs = [vx0 - TW, vx1 + TW], ys = [vy0 - TH * 2, vy1 + maxH + TH], imin = 1e9, imax = -1e9, jmin = 1e9, jmax = -1e9;
  for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
    var ci = (xs[a] / (TW / 2) + ys[b] / (TH / 2)) / 2, cj = (ys[b] / (TH / 2) - xs[a] / (TW / 2)) / 2;
    imin = Math.min(imin, ci); imax = Math.max(imax, ci); jmin = Math.min(jmin, cj); jmax = Math.max(jmax, cj);
  }
  imin = Math.floor(imin) - 1; imax = Math.ceil(imax) + 1; jmin = Math.floor(jmin) - 1; jmax = Math.ceil(jmax) + 1;
  /* the part of the world whose ground is on screen: what moves is only simulated around this */
  var mid = cellAt(W / 2, H / 2), span = Math.ceil((W / S / TW + H / S / TH) / 2) + 6, view = { imin: mid[0] - span, imax: mid[0] + span, jmin: mid[1] - span, jmax: mid[1] + span };
  /* sprite detail follows the zoom, held down so the cells in view always fit in the atlas */
  var need = dpr * S, zq = need < 0.6 ? 0.5 : need < 0.9 ? 0.75 : need < 1.25 ? 1 : need < 1.75 ? 1.5 : 2;
  var vis = (imax - imin + 1) * (jmax - jmin + 1) * 0.6 * 1.4, memq = Math.sqrt(0.5 * CAP_PX / (vis * avgArea));
  var qcap = CFG.quality === 'low' ? 0.75 : CFG.quality === 'medium' ? 1 : 2;
  SQ = Math.min(zq, qcap); while (SQ > 0.5 && SQ > memq) SQ = SQ <= 0.75 ? 0.5 : SQ <= 1 ? 0.75 : SQ <= 1.5 ? 1 : 1.5;
  spriteBudget = SHOT ? 1e9 : (frameNo < 90 || holes > 30 ? 16 : 9); holes = 0;
  var t = SHOT ? SHOTT : now / 1000;
  if (SHOT && !warmed) { warmed = true; for (var w = 0; w < 240; w++) { updateTraffic(view, 0.1, t - 24 + w * 0.1); updateShips(view, 0.1); } }
  updateTraffic(view, dt / 1000, t); updateShips(view, dt / 1000);
  /* the camera is applied by the graphics card, so the ground and buildings listed once stay right until the view leaves the listed area */
  if (!staticGood(vx0, vy0, vx1, vy1)) listStatic(vx0, vy0, vx1, vy1, maxH);
  else {
    if (instCap < ST.n) { instCap = ST.n * 2; instData = new Float32Array(instCap * INSTF); }
    instData.set(ST.ground.subarray(0, ST.n * INSTF)); instN = ST.n;
    for (var u = 0; u < ST.layers.length; u++) if (ST.layers[u]) pages[u].used = frameNo;
  }
  var items = [], cells = ST.cells;
  /* second pass: the things that move, sorted among themselves and then woven into the buildings */
  for (var c = 0; c < cells.length; c += 5) {
    var info = cells[c + 2], cx = cells[c + 3], cy = cells[c + 4];
    if (cx < vx0 - TW || cx > vx1 + TW || cy < vy0 - TH * 2 || cy > vy1 + TH * 2) continue;
    if (info.node) emitSignals(items, cells[c], cells[c + 1], info, t);
    if (info.g !== 'water') emitPeds(items, cells[c], cells[c + 1], info, t);
  }
  emitCars(view, items); emitTrains(view, t, items); emitRail(view, t, items); emitShips(view, items); emitPlanes(view, items, t);
  items.sort(byKey);
  for (var k = 0, n = 0, nS = ST.nS; k < items.length || n < nS;) {
    if (n < nS && (k >= items.length || SK[n] <= items[k][0])) { emitActor(SA[n], SX[n], SY[n], 1); n++; }
    else { var it = items[k++]; emitActor(it[1], it[2], it[3], it[4] === undefined ? 1 : it[4]); }
  }
  if (!SHOT && !holes) prefetch(imin, imax, jmin, jmax);
  if (!SHOT) warmStreets(mid[0], mid[1]);
  drawFrame();
  if (NET.size > 30000) { netFlush(); juncCache.clear(); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);          // overlay: birds, balloons and the build cursor
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * (W / 2 + camX * S), dpr * (H / 2 + camY * S));
  if (!birdsReady) { initBirds(vx0, vy0, vx1, vy1); birdsReady = true; }
  if (CFG.birds) drawBirds(t, dt, vx0, vy0, vx1, vy1);
  if (mode && ghost) drawGhost();
  var ci0 = Math.round(((-camX) / (TW / 2) + (-camY) / (TH / 2)) / 2), cj0 = Math.round(((-camY) / (TH / 2) - (-camX) / (TW / 2)) / 2);
  posEl.textContent = ci0 + ' , ' + cj0;
  if (!SHOT) requestAnimationFrame(frame);
}
var PAD = 96, ST = { seed: -1, gen: 0, sq: 0, x0: 0, y0: 0, x1: 0, y1: 0, n: 0, nS: 0, cells: [], layers: [], ground: new Float32Array(0), done: false };
function staticGood(x0, y0, x1, y1) {
  return ST.done && ST.seed === SEED && ST.gen === atlasGen && ST.sq === SQ && x0 >= ST.x0 && y0 >= ST.y0 && x1 <= ST.x1 && y1 <= ST.y1 &&
    ST.x1 - ST.x0 < (x1 - x0) + PAD * 4 && ST.y1 - ST.y0 < (y1 - y0) + PAD * 4;
}
function listStatic(vx0, vy0, vx1, vy1, maxH) {
  var gen = atlasGen; stale = 0;
  vx0 -= PAD; vy0 -= PAD; vx1 += PAD; vy1 += PAD;
  var xs = [vx0 - TW, vx1 + TW], ys = [vy0 - TH * 2, vy1 + maxH + TH], imin = 1e9, imax = -1e9, jmin = 1e9, jmax = -1e9;
  for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
    var ci = (xs[a] / (TW / 2) + ys[b] / (TH / 2)) / 2, cj = (ys[b] / (TH / 2) - xs[a] / (TW / 2)) / 2;
    imin = Math.min(imin, ci); imax = Math.max(imax, ci); jmin = Math.min(jmin, cj); jmax = Math.max(jmax, cj);
  }
  imin = Math.floor(imin) - 1; imax = Math.ceil(imax) + 1; jmin = Math.floor(jmin) - 1; jmax = Math.ceil(jmax) + 1;
  instN = 0;
  var cells = [], nS = 0, raised = [];
  /* first pass: all the ground, so nothing that stands or moves can ever be painted over by a road or a pavement.
     Buildings and decks met on the way are already in back-to-front order, so they are never sorted again. */
  for (var s = imin + jmin; s <= imax + jmax; s++) {
    var py = s * TH / 2;
    if (py < vy0 - TH * 2 || py > vy1 + maxH + TH) continue;
    var i0 = Math.max(imin, s - jmax, Math.ceil((vx0 - TW * 2.5) / TW + s / 2)), i1 = Math.min(imax, s - jmin, Math.floor((vx1 + TW * 2.5) / TW + s / 2));
    raised.length = 0;
    for (var i = i0; i <= i1; i++) {
      var j = s - i, px = (i - j) * TW / 2, sp = sprite(i, j);
      if (!sp) {                                       // not built yet: a flat tile of the ground colour holds the place
        if (py > vy1 + TH) continue;
        holes++; var gi = cellInfo(i, j), gk = GROUND[gi.g] ? gi.g : 'pave';
        var gs = actorSprite('gnd|' + gk, 66, 36, 33, 2, function (g) { g.fillStyle = GROUND[gk]; g.beginPath(); g.moveTo(33, 1.5); g.lineTo(65.5, 17); g.lineTo(33, 34.5); g.lineTo(0.5, 17); g.closePath(); g.fill(); });
        emitActor(gs, px, py, 1); continue;
      }
      if (py - TH < vy1 && py + TH * 2 > vy0) { emitActor(sp.g, px, py, 1); cells.push(i, j, sp.info, px, py); }
      var o = sp.o, el = sp.el;
      if (o && py - o.ay < vy1 && py - o.ay + o.h > vy0) { SK[nS] = s + 0.5; SA[nS] = o; SX[nS] = px; SY[nS] = py; nS++; }
      if (el && py - el.ay < vy1 && py - el.ay + el.h > vy0) raised.push(s + 0.96 + sp.z / 200, el, px);
    }
    while (raised.length) {                            // a diagonal's decks go after its buildings, lowest first
      var low = 0; for (var q = 3; q < raised.length; q += 3) if (raised[q] < raised[low]) low = q;
      SK[nS] = raised[low]; SA[nS] = raised[low + 1]; SX[nS] = raised[low + 2]; SY[nS] = py; nS++; raised.splice(low, 3);
    }
  }
  ST.n = instN; ST.nS = nS; ST.cells = cells;
  if (ST.ground.length < instN * INSTF) ST.ground = new Float32Array(instN * INSTF * 2);
  ST.ground.set(instData.subarray(0, instN * INSTF));
  ST.layers = [];
  for (var c = 0; c < instN; c++) ST.layers[instData[c * INSTF + 8]] = 1;
  for (var q = 0; q < nS; q++) ST.layers[SA[q].e.L] = 1;
  ST.seed = SEED; ST.gen = gen; ST.sq = SQ; ST.x0 = vx0; ST.y0 = vy0; ST.x1 = vx1; ST.y1 = vy1;
  ST.done = !holes && !stale;                          // sprites still being built: list again next frame
}
/* build sprites just outside the view, a slice of the ring per frame, so panning finds them ready */
function prefetch(imin, imax, jmin, jmax) {
  if (atlasFill() > 0.6) return;                       // the atlas is for what is in view first; the ring only fills spare room
  var M = 7, i0 = imin - M, j0 = jmin - M, w = imax - imin + 1 + 2 * M, h = jmax - jmin + 1 + 2 * M, n = w * h, t0 = performance.now();
  spriteBudget = 3.5;
  for (var k = 0; k < 500 && spriteBudget > 0; k++) {
    pfCur = (pfCur + 1) % n;
    var i = i0 + pfCur % w, j = j0 + (pfCur / w | 0);
    if (!cache.has(ck(i, j))) sprite(i, j);
  }
}
/* working out which streets survive takes a while for a district never seen: do the slow part a little each frame, ahead of the camera */
var warmAt = 0, warmKey = '';
function warmStreets(i, j) {
  var k = Math.floor((i - HOX) / HS), l = Math.floor((j - HOY) / HS), key = k + ',' + l + ',' + SEED;
  if (key !== warmKey) { warmKey = key; warmAt = 0; }
  var W7 = 35, H9 = 45, t0 = performance.now();           // five squares each way round the camera
  while (warmAt < W7 * H9 && performance.now() - t0 < 1.2) { var n = 7 * (k - 2) + warmAt % W7, m = 9 * (l - 2) + (warmAt / W7 | 0); rawH(n, m); rawV(n, m); warmAt++; }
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

function resize() { W = innerWidth; H = innerHeight; cv.width = ov.width = Math.round(W * dpr); cv.height = ov.height = Math.round(H * dpr); if (SHOT) requestAnimationFrame(frame); }
addEventListener('resize', resize); resize();
S = W < 600 ? 0.6 : 0.8;
if (mZ) S = clamp(+mZ[1], MINZ, MAXZ);
camX = -W * 0.05; camY = -H * 0.1;
if (mAt) { var ai = +mAt[1], aj = +mAt[2]; camX = -((ai - aj) * TW / 2); camY = -((ai + aj) * TH / 2); }
loadEdits(); syncSize(); rebuildOverrides();
requestAnimationFrame(frame);

/* ----- settings, full screen and wallpaper mode ----- */
(function () {
  var box = document.getElementById('settings'), btn = document.getElementById('setb');
  function sync() {
    document.getElementById('s-quality').value = CFG.quality; document.getElementById('s-pixel').value = CFG.pixel;
    document.getElementById('s-drift').value = CFG.drift; document.getElementById('s-dv').textContent = CFG.drift + 'x';
    [].forEach.call(box.querySelectorAll('[data-cfg]'), function (c) { c.checked = !!CFG[c.dataset.cfg]; });
  }
  sync();
  btn.addEventListener('click', function () { box.hidden = !box.hidden; btn.setAttribute('aria-pressed', !box.hidden); });
  document.getElementById('s-quality').addEventListener('change', function (e) { CFG.quality = e.target.value; saveCfg(); });
  document.getElementById('s-pixel').addEventListener('change', function (e) { CFG.pixel = e.target.value; dpr = Math.min(window.devicePixelRatio || 1, CFG.pixel === '1' ? 1 : 2); saveCfg(); flush(); resize(); });
  document.getElementById('s-drift').addEventListener('input', function (e) { CFG.drift = +e.target.value; document.getElementById('s-dv').textContent = CFG.drift + 'x'; saveCfg(); if (CFG.drift > 0) drifting = true; });
  [].forEach.call(box.querySelectorAll('[data-cfg]'), function (c) { c.addEventListener('change', function () { CFG[c.dataset.cfg] = c.checked; saveCfg(); }); });
  function fs() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function goFull() { var el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) { try { var r = f.call(el); if (r && r.catch) r.catch(function () {}); } catch (e) {} } }
  function leaveFull() { var f = document.exitFullscreen || document.webkitExitFullscreen; if (f && fs()) { try { f.call(document); } catch (e) {} } }
  document.getElementById('s-full').addEventListener('click', function () { fs() ? leaveFull() : goFull(); });
  function wall(on) {
    CFG.wall = on; document.body.classList.toggle('wall', on);
    if (on) { box.hidden = true; btn.setAttribute('aria-pressed', 'false'); if (typeof mode !== 'undefined' && mode) toggleEdit(); drifting = true; if (!CFG.drift) CFG.drift = 1; goFull(); }
    else leaveFull();
  }
  document.getElementById('s-wall').addEventListener('click', function () { wall(true); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && CFG.wall) wall(false); });
  function onFs() { if (!fs() && CFG.wall) wall(false); }
  document.addEventListener('fullscreenchange', onFs); document.addEventListener('webkitfullscreenchange', onFs);
  if (/[?&]wallpaper\b/.test(QS)) {                                   // a link that opens straight into wallpaper mode; the browser wants one click before it allows full screen
    wall(true); var once = function () { goFull(); removeEventListener('pointerdown', once); removeEventListener('keydown', once); }; addEventListener('pointerdown', once); addEventListener('keydown', once);
  }
})();
