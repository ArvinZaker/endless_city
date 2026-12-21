'use strict';
/* Build mode: place buildings and paint tiles; edits are saved per seed in localStorage and can be exported. */
  var edits = [], mode = false, tool = 'build', ghost = null;
  var STORE = 'endless-city:v2:';
  function loadEdits() { try { edits = JSON.parse(localStorage.getItem(STORE + SEED) || '[]'); } catch (e) { edits = []; } if (!Array.isArray(edits)) edits = []; }
  function saveEdits() { try { localStorage.setItem(STORE + SEED, JSON.stringify(edits)); } catch (e) {} }
  var TILEINFO = { road: { g: 'road', road: 'x' }, grass: { g: 'grass' }, plaza: { g: 'plaza' }, water: { g: 'water' }, sand: { g: 'sand' }, pave: { g: 'pave' }, tennis: { g: 'pave', court: 'tennis', half: 0 }, basket: { g: 'pave', court: 'basket', half: 0 }, cafe: { g: 'plaza', deco: 'cafe', uv: 0 }, bench: { g: 'plaza', deco: 'bench' } };
  function planFor(e) {
    var rng = mulberry(e.s >>> 0), T = THEMES[e.theme], w = e.w, h = e.h;
    if (!T.variable) { var f = T.fixed[0]; w = f[0]; h = f[1]; for (var k = 0; k < T.fixed.length; k++) if (T.fixed[k][0] === e.w && T.fixed[k][1] === e.h) { w = e.w; h = e.h; } }
    var pl = makePlan(e.theme, w, h, e.H, rng, false);
    if (e.rot) pl = transpose(pl);
    return pl;
  }
  function rebuildOverrides() {
    overrides = new Map();
    var owner = new Map();
    function clearOwner(id) { if (id == null) return; owner.forEach(function (v, k) { if (v === id) { overrides.delete(k); owner.delete(k); } }); }
    edits.forEach(function (e, n) {
      if (e.t === 'b') {
        var pl = planFor(e), cells = [], x, y, k;
        for (x = 0; x < pl.w; x++) for (y = 0; y < pl.h; y++) { k = (e.i + x) + ',' + (e.j + y); if (owner.has(k)) clearOwner(owner.get(k)); cells.push([x, y, k]); }
        var litp = 0.35;
        cells.forEach(function (c) {
          var pc = pl.c[c[0]][c[1]], o;
          if (!pc) o = { g: 'pave', deco: ((c[0] + c[1]) % 2) ? 'tree' : null };
          else o = { g: 'pave', h: pc.h, ins: 0.03, pal: e.pal, caps: pc.caps || null, fl: pc.fl || null, litp: litp, win: 'win', pier: !!pc.pier, roof: pc.pin ? 3 : 0 };
          overrides.set(c[2], o); owner.set(c[2], n);
        });
      } else if (e.t === 't') {
        var kk = e.i + ',' + e.j; if (owner.has(kk)) clearOwner(owner.get(kk));
        var ti = TILEINFO[e.g]; if (ti) {
          var o2 = JSON.parse(JSON.stringify(ti)); if (e.g === 'grass' && ((e.i * 7 + e.j * 3) % 3 === 0)) o2.deco = 'tree';
          if (ti.court) {                                  // a court is two cells long: the second half goes next door
            o2.rot = !!e.rot; var k2 = (e.i + (e.rot ? 0 : 1)) + ',' + (e.j + (e.rot ? 1 : 0)), o3 = JSON.parse(JSON.stringify(o2));
            if (owner.has(k2)) clearOwner(owner.get(k2)); o3.half = 1; overrides.set(k2, o3); owner.set(k2, n);
          }
          overrides.set(kk, o2); owner.set(kk, n);
        }
      }
    });
    flush();
  }
  function applyEdit(e) { edits.push(e); saveEdits(); rebuildOverrides(); }
  function undo() { if (edits.length) { edits.pop(); saveEdits(); rebuildOverrides(); } }

  var sel = { theme: 'slab', H: 24, w: 2, h: 2, rot: false, pal: 0, tile: 'road' };
  function selectionPlan() { return planFor({ theme: sel.theme, w: sel.w, h: sel.h, H: sel.H, rot: sel.rot, s: 12345 }); }
  function place(c, erase) {
    if (!c) return;
    if (erase || tool === 'erase') {
      var hit = null, k = c[0] + ',' + c[1];
      for (var n = edits.length - 1; n >= 0 && !hit; n--) { var e = edits[n]; if (e.t === 'b') { var pl = planFor(e); if (c[0] >= e.i && c[0] < e.i + pl.w && c[1] >= e.j && c[1] < e.j + pl.h && pl.c[c[0] - e.i][c[1] - e.j]) hit = n; } }
      if (hit != null) { edits.splice(hit, 1); saveEdits(); rebuildOverrides(); }
      else applyEdit({ t: 't', i: c[0], j: c[1], g: 'pave' });
    } else if (tool === 'tile') applyEdit({ t: 't', i: c[0], j: c[1], g: sel.tile, rot: sel.rot });
    else applyEdit({ t: 'b', i: c[0], j: c[1], theme: sel.theme, w: sel.w, h: sel.h, H: sel.H, rot: sel.rot, pal: sel.pal, s: Math.floor(Math.random() * 4294967296) });
  }

/* ----- panel wiring ----- */
var panel = document.getElementById('panel'), editBtn = document.getElementById('edit'), msg = document.getElementById('msg');
function toggleEdit() { mode = !mode; editBtn.setAttribute('aria-pressed', mode); panel.classList.toggle('open', mode); cv.classList.toggle('edit', mode); if (!mode) ghost = null; interact(); }
editBtn.addEventListener('click', toggleEdit);
var palBox = document.getElementById('pals');
PAL.forEach(function (p, n) { var b = document.createElement('button'); b.type = 'button'; b.className = 'sw' + (n === 0 ? ' on' : ''); b.style.background = 'linear-gradient(135deg,' + p.hi + ',' + p.left + ')'; b.setAttribute('aria-label', 'Colour ' + (n + 1)); b.addEventListener('click', function () { sel.pal = n; Array.prototype.forEach.call(palBox.querySelectorAll('.sw'), function (x, m) { x.classList.toggle('on', m === n); }); }); palBox.appendChild(b); });
var themeEl = document.getElementById('theme'), floorsEl = document.getElementById('floors'), swEl = document.getElementById('sw'), sdEl = document.getElementById('sd');
function syncSize() {
  var T = THEMES[sel.theme], fixed = !T.variable;
  swEl.disabled = sdEl.disabled = fixed && T.fixed.length === 1;
  if (fixed) { var best = T.fixed[0], bd = 1e9; T.fixed.forEach(function (q) { var dd = Math.abs(q[0] - sel.w) + Math.abs(q[1] - sel.h); if (dd < bd) { bd = dd; best = q; } }); sel.w = best[0]; sel.h = best[1]; }
  else { sel.w = clamp(sel.w, T.min[0], 6); sel.h = clamp(sel.h, T.min[1], 6); }
  swEl.value = sel.w; sdEl.value = sel.h;
}
themeEl.addEventListener('change', function () { sel.theme = themeEl.value; syncSize(); });
floorsEl.addEventListener('input', function () { sel.H = +floorsEl.value; document.getElementById('fv').textContent = sel.H; });
swEl.addEventListener('change', function () { sel.w = +swEl.value; syncSize(); }); sdEl.addEventListener('change', function () { sel.h = +sdEl.value; syncSize(); });
document.getElementById('rot').addEventListener('click', function () { sel.rot = !sel.rot; });
document.getElementById('tile').addEventListener('change', function (e) { sel.tile = e.target.value; });
Array.prototype.forEach.call(document.querySelectorAll('#tools button'), function (b) {
  b.addEventListener('click', function () { tool = b.dataset.tool; Array.prototype.forEach.call(document.querySelectorAll('#tools button'), function (x) { x.classList.toggle('on', x === b); }); document.getElementById('p-build').hidden = tool !== 'build'; document.getElementById('p-tile').hidden = tool !== 'tile'; });
});
document.getElementById('undo').addEventListener('click', undo);
document.getElementById('reset').addEventListener('click', function () { if (edits.length && confirm('Remove all your changes from this city?')) { edits = []; saveEdits(); rebuildOverrides(); } });
document.getElementById('export').addEventListener('click', function () {
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ seed: SEED, edits: edits })], { type: 'application/json' })); a.download = 'endless-city-seed-' + SEED + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
});
var fileEl = document.getElementById('file');
document.getElementById('import').addEventListener('click', function () { fileEl.click(); });
fileEl.addEventListener('change', function () {
  var f = fileEl.files[0]; if (!f) return;
  var rd = new FileReader(); rd.onload = function () {
    try { var d = JSON.parse(rd.result); if (d && Array.isArray(d.edits)) { if (d.seed !== SEED) { SEED = d.seed % 100000; try { history.replaceState(null, '', '?seed=' + SEED); } catch (e) {} bfCache.clear(); blCache.clear(); mgCache.clear(); mjCache.clear(); runCache.clear(); } edits = d.edits; saveEdits(); rebuildOverrides(); msg.textContent = 'Imported ' + edits.length + ' changes.'; } else msg.textContent = 'That file is not a city export.'; } catch (e) { msg.textContent = 'That file is not a city export.'; }
  }; rd.readAsText(f); fileEl.value = '';
});
document.getElementById('new').addEventListener('click', function () {
  SEED = 1 + Math.floor(Math.random() * 99998); bfCache.clear(); blCache.clear(); mgCache.clear(); mjCache.clear(); runCache.clear(); loadEdits(); rebuildOverrides();
  camX = -W * 0.05; camY = -H * 0.1; vx = vy = 0;
  try { history.replaceState(null, '', '?seed=' + SEED); } catch (e) {}
});
