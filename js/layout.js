'use strict';
/* The world: what is where. Terrain first (sea, rivers, mountains), then the super-grid of highways, then the big reserves
   (airport, great parks), then the street grid, and last what fills each block. Everything is a pure function of position and seed.
   Coordinates are cells (about 15 m). i runs down to the right on screen, j down to the left. */
var P = 10, MAXF = 64;
var overrides = new Map();
var HS = 112, HOX = 56, HOY = 72;                       // highways are HS cells apart, never closer
function hx(k) { return k * HS + HOX; }
function hy(l) { return l * HS + HOY; }
var WC = { x: new Map(), y: new Map(), eh: new Map(), ev: new Map(), res: new Map(), blk: new Map(), mt: new Map(), sea: new Map(), idx: new Map(), live: new Map(), cv: new Map(), cp: new Map(), rz: new Map(), st: new Map(), wl: new Map(), sl: new Map(), br: new Map(), cd: new Map() };
function worldFlush() { for (var k in WC) WC[k].clear(); infoCache.clear(); if (typeof netFlush === 'function') netFlush(); }
function memo(map, key, fn, cap) { var v = map.get(key); if (v !== undefined) return v; v = fn(); if (map.size > (cap || 80000)) map.clear(); map.set(key, v); return v; }

/* ----- terrain ----- */
function seaRaw(i, j) { return 0.8 * vnoise(i / 125 + 3.1, j / 125 + 1.7, 201) + 0.2 * vnoise(i / 26, j / 26, 202); }
function isSea(i, j) { return memo(WC.sea, ck(i, j), function () { return seaRaw(i, j) > 0.665 && !inAirport(i, j, 3); }, 200000); }
var RS = 250;                                           // a meandering river every RS cells, flowing along j
function riverAt(i, j) {
  var k = Math.floor(i / RS), c = k * RS + 214 + (vnoise(j / 70, k * 7.3, 203) - 0.5) * 44 + (vnoise(j / 19, k * 3.1, 207) - 0.5) * 8;
  return Math.abs(i - c) < 4.5 + vnoise(j / 40, k * 5.7, 208) * 3 && !inAirport(i, j, 3);
}
function isWater(i, j) { return isSea(i, j) || riverAt(i, j); }
/* mountains keep clear of highways, metro lines, the airport and rivers, which leaves passes and valleys between them */
function mountField(i, j) { return 0.74 * vnoise(i / 80 + 9.2, j / 80 + 4.4, 204) + 0.26 * vnoise(i / 21, j / 21, 205); }
function mountH(i, j) {
  return memo(WC.mt, ck(i, j), function () {
    var f = mountField(i, j) - 0.655; if (f <= 0 || isWater(i, j)) return 0;
    var clear = 99, k = Math.round((i - HOX) / HS), l = Math.round((j - HOY) / HS);
    clear = Math.min(clear, Math.abs(i - hx(k)) - 8, Math.abs(j - hy(l)) - 8);
    if (Math.abs(i - hx(k)) < 27 && Math.abs(j - hy(l)) < 27 && hwKind(k, l) !== 'none') return 0;
    clear = Math.min(clear, Math.abs(i - (hx(Math.floor((i - HOX) / HS)) + 40)) - 3);
    if (clear <= 0 || inAirport(i, j, 4)) return 0;
    var ridge = 1 - Math.abs(vnoise(i / 11, j / 11, 209) * 2 - 1), h = f * 62 + (ridge - 0.55) * Math.min(14, f * 190) + vnoise(i / 3.2, j / 3.2, 206) * 2.6 - 0.8;
    var shore = seaRaw(i, j) > 0.57 ? (0.66 - seaRaw(i, j)) * 220 : 99;         // slopes run down to the sea, never a wall at the water
    return Math.max(0, Math.round(Math.min(h, clear * 1.6, shore, 30)));
  }, 200000);
}
function isForest(i, j) { return mountField(i, j) > 0.615; }
/* the coast: how far a land cell is from the sea, and what that stretch of shore is like */
function coastDist(i, j) {
  if (seaRaw(i, j) < 0.56) return 99;
  for (var d = 1; d <= 6; d++) if (isSea(i + d, j) || isSea(i - d, j) || isSea(i, j + d) || isSea(i, j - d) || isSea(i + d, j + d) || isSea(i - d, j - d) || isSea(i + d, j - d) || isSea(i - d, j + d)) return d;
  return 99;
}
function coastKind(i, j) { var t = vnoise(i / 52, j / 52, 212); return t < 0.47 ? 'beach' : t < 0.62 ? 'marina' : 'port'; }
var COASTW = { beach: 5, marina: 2, port: 6 };
function coastBand(i, j) { var d = coastDist(i, j); if (d > 6) return null; var k = coastKind(i, j); return d <= COASTW[k] ? { kind: k, d: d } : null; }

/* ----- highways: a super-grid with some stretches left out, so junctions have four arms (cloverleaf), three (trumpet), two (bend or straight) ----- */
/* only every second line of the super-grid carries a highway, so they are about 3.4 km apart */
function hwH(k, l) { if (mod(l, 2)) return false; var a = Math.floor(k / 2), b = l / 2; return !(((a + b) & 1) === 0 && hash(a, b, 220) < 0.45); }     // from node (k,l) to (k+1,l), along i
function hwV(k, l) { if (mod(k, 2)) return false; var a = k / 2, b = Math.floor(l / 2); return !(((a + b) & 1) === 1 && hash(a, b, 221) < 0.45); }     // from node (k,l) to (k,l+1), along j
function hwArms(k, l) { return [hwH(k, l), hwV(k, l), hwH(k - 1, l), hwV(k, l - 1)]; }   // E S W N
function hwKind(k, l) {
  var a = hwArms(k, l), n = a[0] + a[1] + a[2] + a[3];
  return !n ? 'none' : n === 4 ? 'clover' : n === 3 ? 'trumpet' : (a[0] && a[2]) || (a[1] && a[3]) ? 'pass' : 'bend';
}
var ZR = 24;                                            // an interchange keeps this much land around it as open green
function inZone(x, y, pad) {
  var k = Math.round((x - HOX) / HS), l = Math.round((y - HOY) / HS), r = ZR + (pad || 0);
  var kd = hwKind(k, l);
  return Math.abs(x - hx(k)) < r && Math.abs(y - hy(l)) < r && kd !== 'pass' && kd !== 'none';
}
/* 'v' or 'h' when the cell is inside the green corridor of a highway, else null */
function corridor(i, j) {
  var x = i + 0.5, y = j + 0.5, k = Math.round((x - HOX) / HS), l = Math.round((y - HOY) / HS);
  if (Math.abs(x - hx(k)) < 7 && hwV(k, Math.floor((y - HOY) / HS))) return 'v';
  if (Math.abs(y - hy(l)) < 7 && hwH(Math.floor((x - HOX) / HS), l)) return 'h';
  return null;
}

/* ----- reserves: the airport and the great parks each take a rectangle of one highway square ----- */
function isAirportSq(k, l) { return (k === 0 && l === -1) || (hash(k, l, 230) < 0.09 && !(k === 0 && l === 0)); }
/* the field fits exactly inside the four streets that ring it, so none of them is painted over */
function airportRect(k, l) { return { x0: XL(7 * k + 1) + 1, x1: XL(7 * k + 5) - 1, y0: YL(9 * l + 2) + 1, y1: YL(9 * l + 6) - 1, k: k, l: l }; }
function airportNear(i, j) {
  var k = Math.floor((i - HOX) / HS), l = Math.floor((j - HOY) / HS);
  return isAirportSq(k, l) ? airportRect(k, l) : null;
}
function inAirport(i, j, pad) { var r = airportNear(i, j); return !!r && i >= r.x0 - pad && i < r.x1 + pad && j >= r.y0 - pad && j < r.y1 + pad; }
function parkRect(k, l) {
  return memo(WC.res, 'p' + k + ',' + l, function () {
    if (isAirportSq(k, l) || !((k === 0 && l === 0) || (k === -1 && l === -1) || hash(k, l, 231) < 0.55)) return null;
    var a = 1 + Math.floor(hash(k, l, 232) * 3), b = 1 + Math.floor(hash(k, l, 233) * 4);
    if (k === 0 && l === 0) { a = 1; b = 1; }
    if (k === -1 && l === -1) { a = 3; b = 3; }
    return { x0: hx(k) + 8 + 16 * a, x1: hx(k) + 8 + 16 * (a + 2), y0: hy(l) + 8 + 12 * b, y1: hy(l) + 8 + 12 * (b + 3), k: k, l: l };
  });
}

/* ----- the street grid. Line n along j sits at XL(n), line m along i at YL(m); a road covers the two cells either side of its line.
   Seven north-south lines and nine east-west lines fill each highway square; the outermost are the highway's frontage roads. ----- */
function XL(n) { var k = Math.floor(n / 7), t = n - 7 * k; return hx(k) + 8 + 16 * t + (t % 3 ? Math.floor(hash(k, t, 240) * 5) - 2 : 0); }
function YL(m) { var k = Math.floor(m / 9), t = m - 9 * k; return hy(k) + 8 + 12 * t + (t % 4 ? Math.floor(hash(k, t, 241) * 3) - 1 : 0); }
function artX(n) { return mod(n, 7) % 3 === 0; }
function artY(m) { return mod(m, 9) % 4 === 0; }
/* the last line at or before cell i */
function xIdx(i) { return memo(WC.x, i, function () { var n = Math.floor((i - HOX - 8) / HS) * 7 + 13; while (XL(n) > i) n--; return n; }); }
function yIdx(j) { return memo(WC.y, j, function () { var m = Math.floor((j - HOY - 8) / HS) * 9 + 17; while (YL(m) > j) m--; return m; }); }
/* the line whose road covers cell i (cells XL-1 and XL), or null */
function xLineAt(i) { var n = xIdx(i + 1); return XL(n) - i === 1 || XL(n) === i ? n : null; }
function yLineAt(j) { var m = yIdx(j + 1); return YL(m) - j === 1 || YL(m) === j ? m : null; }

/* can a street run here? Bridges carry the main east-west avenues over rivers; nothing else touches water, sand, docks or mountains */
function flat(x, y, bridge) {
  if (inAirport(x, y, 2)) return true;
  if (mountH(x, y) > 0) return false;
  if (riverAt(x, y)) return !!bridge;
  if (isSea(x, y)) return false;
  return coastDist(x, y) > 6 || !coastBand(x, y);
}
function reserved(ax, ay, bx, by) {                     // strictly inside the airport or a great park
  var mx = (ax + bx) / 2, my = (ay + by) / 2, k = Math.floor((mx - HOX) / HS), l = Math.floor((my - HOY) / HS);
  var rs = [isAirportSq(k, l) ? airportRect(k, l) : null, parkRect(k, l)];
  for (var q = 0; q < 2; q++) { var r = rs[q]; if (!r) continue; if (ax === bx) { if (ax > r.x0 + 3 && ax < r.x1 - 3 && my > r.y0 && my < r.y1) return true; } else if (ay > r.y0 + 3 && ay < r.y1 - 3 && mx > r.x0 && mx < r.x1) return true; }
  return false;
}
/* No street runs beside a highway: a slip ramp meets only the one cross street, which bridges over, so there is nothing for it to cross. */
function besideH(n, m) { var k = Math.floor(n / 7), l = Math.floor(m / 9), t = mod(m, 9); return (t === 0 && hwH(k, l)) || (t === 8 && hwH(k, l + 1)); }
function besideV(n, m) { var k = Math.floor(n / 7), l = Math.floor(m / 9), t = mod(n, 7); return (t === 0 && hwV(k, l)) || (t === 6 && hwV(k + 1, l)); }
function slipAnchor(n, m) {                                   // the crossing a highway's slip ramps end at
  var k = Math.floor(n / 7), l = Math.floor(m / 9), t = mod(n, 7), u = mod(m, 9);
  return (u === 4 && t === 6 && hwV(k + 1, l)) || (u === 4 && t === 0 && hwV(k, l)) || (t === 3 && u === 0 && hwH(k, l)) || (t === 3 && u === 8 && hwH(k, l + 1));
}
/* the edge from node (n,m) eastward. 0 none, 1 street, 2 over a highway, 3 with a river bridge */
function rawH(n, m) {
  return memo(WC.eh, n * 100003 + m, function () {
    var x0 = XL(n), x1 = XL(n + 1), y = YL(m), k = Math.floor((x0 - HOX) / HS);
    if (railLineM(m) || besideH(n, m)) return 0;
    if (inZone(x0, y, -2) || inZone(x1, y, -2) || inZone((x0 + x1) / 2, y, -2) || reserved(x0, y, x1, y)) return 0;
    var over = mod(n, 7) === 6 && hwV(k + 1, Math.floor((y - HOY) / HS));
    if (over && !artY(m)) return 0;
    var t = mod(m, 9), ring = (t === 2 || t === 6) && mod(n, 7) >= 1 && mod(n, 7) <= 4 && isAirportSq(k, Math.floor(m / 9));
    if (!ring && !artY(m) && mod(n + m, 2) === 0 && hash(n, m, 242) < 0.2 && !over) return 0;
    var wet = false;
    for (var x = x0 - 2; x <= x1 + 1; x++) for (var d = -1; d <= 0; d++) { if (riverAt(x, y + d)) wet = true; if (!flat(x, y + d, artY(m))) return 0; }
    return over ? 2 : wet ? 3 : 1;
  });
}
/* the edge from node (n,m) southward (+j) */
function rawV(n, m) {
  return memo(WC.ev, n * 100003 + m, function () {
    var y0 = YL(m), y1 = YL(m + 1), x = XL(n), l = Math.floor((y0 - HOY) / HS);
    if (besideV(n, m) || ((railLineM(m) || railLineM(m + 1)) && !artX(n))) return 0;      // only avenues cross the railway
    if (inZone(x, y0, -2) || inZone(x, y1, -2) || inZone(x, (y0 + y1) / 2, -2) || reserved(x, y0, x, y1)) return 0;
    var over = mod(m, 9) === 8 && hwH(Math.floor((x - HOX) / HS), l + 1);
    if (over && !artX(n)) return 0;
    var t = mod(n, 7), ring = (t === 1 || t === 5) && mod(m, 9) >= 2 && mod(m, 9) <= 5 && isAirportSq(Math.floor(n / 7), Math.floor(m / 9));
    if (!ring && !artX(n) && mod(n + m, 2) === 1 && hash(n, m, 243) < 0.2 && !over) return 0;
    for (var y = y0 - 2; y <= y1 + 1; y++) for (var d = -1; d <= 0; d++) if (!flat(x + d, y, false)) return 0;
    return over ? 2 : 1;
  });
}
/* Which streets survive: in a window of nine highway squares, cut every dead end back to a junction, then drop any piece that does not
   reach the edge of the window or a highway ramp. Each square decides its own streets, so the answer never depends on where you look from. */
function liveStreets(k, l) {
  return memo(WC.live, k + ',' + l, function () {
    var n0 = 7 * (k - 1), m0 = 9 * (l - 1), NW = 22, MH = 28, N = NW * MH, adj = [], deg = new Int16Array(N), anchor = new Uint8Array(N), a, b, q;
    for (q = 0; q < N; q++) adj.push([]);
    for (a = 0; a < NW; a++) for (b = 0; b < MH; b++) {
      q = a * MH + b; var n = n0 + a, m = m0 + b;
      anchor[q] = (a === 0 || b === 0 || a === NW - 1 || b === MH - 1 || slipAnchor(n, m)) ? 1 : 0;
      if (a < NW - 1 && rawH(n, m)) { adj[q].push(q + MH); adj[q + MH].push(q); }
      if (b < MH - 1 && rawV(n, m)) { adj[q].push(q + 1); adj[q + 1].push(q); }
    }
    for (q = 0; q < N; q++) deg[q] = adj[q].length;
    var dead = new Uint8Array(N), stack = [];
    for (q = 0; q < N; q++) if (deg[q] === 1 && !anchor[q]) stack.push(q);
    while (stack.length) { q = stack.pop(); if (dead[q] || deg[q] > 1) continue; dead[q] = 1; adj[q].forEach(function (p) { if (!dead[p] && --deg[p] === 1 && !anchor[p]) stack.push(p); }); }
    var ok = new Uint8Array(N);
    for (q = 0; q < N; q++) if (anchor[q] && !dead[q]) { ok[q] = 1; stack.push(q); }
    while (stack.length) { q = stack.pop(); adj[q].forEach(function (p) { if (!ok[p] && !dead[p]) { ok[p] = 1; stack.push(p); } }); }
    return { ok: ok, n0: n0, m0: m0, MH: MH };
  }, 400);
}
function alive(n, m, n2, m2) {
  var L = liveStreets(Math.floor(n / 7), Math.floor(m / 9));
  return L.ok[(n - L.n0) * L.MH + (m - L.m0)] && L.ok[(n2 - L.n0) * L.MH + (m2 - L.m0)];
}
function edgeH(n, m) { var e = rawH(n, m); return e && alive(n, m, n + 1, m) ? e : 0; }
function edgeV(n, m) { var e = rawV(n, m); return e && alive(n, m, n, m + 1) ? e : 0; }
function nodeArms(n, m) { return [edgeH(n, m), edgeV(n, m), edgeH(n - 1, m), edgeV(n, m - 1)]; }   // E S W N
function degree(n, m) { var a = nodeArms(n, m); return (a[0] ? 1 : 0) + (a[1] ? 1 : 0) + (a[2] ? 1 : 0) + (a[3] ? 1 : 0); }

/* metro: one line in every highway square running along j, and one along i in every other; they never end */
function metroXLine(n) { return mod(n, 7) === 2; }
function metroYLine(m) { return mod(m, 9) === 6 && mod(Math.floor(m / 9), 2) === 0; }

/* the road surface a cell carries: which edges cover it */
function roadCell(i, j) {
  var n = xLineAt(i), m = yLineAt(j), v = 0, h = 0, node = null;
  if (n !== null && m !== null) {
    var a = nodeArms(n, m); if (a[0] || a[1] || a[2] || a[3]) node = { n: n, m: m, arms: a };
    if (!node) return { lineX: n, lineY: m, v: 0, h: 0, node: null };
    return { lineX: n, lineY: m, node: node, v: 0, h: 0 };
  }
  if (n !== null) v = edgeV(n, yIdx(j));
  if (m !== null) h = edgeH(xIdx(i), m);
  return { lineX: n, lineY: m, v: v, h: h, node: null };
}

/* ----- blocks ----- */
/* ----- zones: a tall downtown, a mixed middle, suburbs and industry, the last mostly beside the railway ----- */
function cbdAt(i, j) {
  var c = 0.72 * vnoise(i / 85 + 1.3, j / 85 + 2.9, 330) + 0.28 * vnoise(i / 30, j / 30, 331);
  var home = Math.hypot(i + 6, j - 34);                        // the city you open on starts downtown
  return home < 60 ? Math.max(c, 0.74 - home * 0.002) : c;
}
function zoneAt(i, j) {
  var c = cbdAt(i, j);
  if (c >= 0.66) return 'down';
  /* suburbs and industry follow only the broad shape of the city, so each is one large district and never a scatter of blocks */
  var broad = vnoise(i / 85 + 1.3, j / 85 + 2.9, 330);
  if (c >= 0.6 || broad >= 0.5 || Math.hypot(i + 6, j - 34) < 60) return 'mid';
  return railDist(j) < 48 && vnoise(i / 90, j / 90, 332) > 0.5 ? 'works' : 'suburb';   // industry out of town, along the freight line
}
function district(i, j) {
  var z = zoneAt(i, j), u = vnoise(i / 9, j / 9, 8);
  return z === 'down' ? 0.66 + 0.34 * u : z === 'mid' ? 0.32 + 0.3 * u : 0.08 + 0.18 * u;
}
/* at most one stadium in any five by five blocks, and never two within two blocks of each other */
function stadiumBlock(n, m) {
  var a = Math.floor(n / 5), b = Math.floor(m / 5);
  return hash(a, b, 340) < 0.5 && mod(n, 5) === 1 + Math.floor(hash(a, b, 341) * 3) && mod(m, 5) === 1 + Math.floor(hash(a, b, 342) * 3);
}
/* the shops or church of a suburb block stand clear of every street and track, or are not built; houses keep a cell away */
function clearShops(L) {
  var used = [], k;
  for (k = 0; k < L.W * L.H; k++) if (L.grid[k]) used.push([k % L.W, Math.floor(k / L.W)]);
  var bad = used.some(function (c) { var i = L.i0 + c[0], j = L.j0 + c[1]; return besideTrack(i, j) || nearCurve(i, j).d <= 1.8 || isWater(i, j) || mountH(i, j) > 0 || !!coastBand(i, j); });
  if (bad) { used.forEach(function (c) { delete L.grid[c[1] * L.W + c[0]]; }); return; }
  used.forEach(function (c) {
    for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
      var x = c[0] + a, y = c[1] + b;
      if (x >= 0 && y >= 0 && x < L.W && y < L.H && !L.grid[y * L.W + x]) L.grid[y * L.W + x] = { g: 'grass' };
    }
  });
}
/* cul-de-sacs: short closed lanes off the streets above and below a suburb block, each ending in a turning circle */
function culsOf(n, m) {
  return memo(WC.cd, n + ',' + m, function () {
    var out = [];
    if (!suburbBlock(n, m)) return out;
    var x0 = XL(n), span = XL(n + 1) - x0, y0 = YL(m), y1 = YL(m + 1), len = Math.floor((y1 - y0) * 0.55);
    [[m, 1, 0.3], [m + 1, -1, 0.7]].forEach(function (s, q) {
      if (edgeH(n, s[0]) !== 1 || hash(n, m, 366 + q) < 0.2) return;
      var u = Math.round(span * s[2]), c = curveOf('h', n, s[0]), x = x0 + u, y = (q ? y1 : y0) + (c ? bendAt(c, u, span) : 0), end = (q ? y1 : y0) + s[1] * len;
      for (var t = 0; t <= len + 1; t++) for (var d = -2; d <= 1; d++) {
        var i = x + d, j = Math.floor((q ? y1 : y0) + s[1] * t);
        if (isWater(i, j) || mountH(i, j) > 0 || coastBand(i, j) || (t > 1 && besideTrack(i, j))) return;
      }
      out.push({ stem: line([x, y], [x, end], 0.5), end: [x, end] });
    });
    return out;
  });
}
function blockLayout(n, m) {
  return memo(WC.blk, n + ',' + m, function () {
    var i0 = XL(n) + 1, i1 = XL(n + 1) - 1, j0 = YL(m) + 1, j1 = YL(m + 1) - 1, bw = i1 - i0, bh = j1 - j0;
    var grid = new Array(bw * bh), rng = mulberry(seedOf(n, m, 90)), L = { grid: grid, W: bw, H: bh, i0: i0, j0: j0 }, k;
    grid.W = bw;
    var zone = zoneAt(i0 + bw / 2, j0 + bh / 2), d = district(i0 + bw / 2, j0 + bh / 2), parcels = [], r = rng();
    if (zone === 'suburb') { fillSuburb(grid, bw, bh, rng); clearShops(L); L.suburb = true; return L; }
    if (zone === 'works') { fillWorks(grid, bw, bh, rng); return L; }
    if (stadiumBlock(n, m) && d < 0.8 && bw >= 7 && bh >= 7) { fillStadium(grid, { x: 0, y: 0, w: bw, h: bh }); return L; }
    var open = zone === 'down' ? 0.55 : 1;                     // downtown gives less room to parks and plazas
    function road(x0, y0, w, h) { for (var x = x0; x < x0 + w; x++) for (var y = y0; y < y0 + h; y++) grid[y * bw + x] = { g: 'plaza', deco: hash(i0 + x, j0 + y, 93) < 0.14 ? 'lampost' : null }; }   // a footway between lots
    var vx = 3 + Math.floor(rng() * Math.max(1, bw - 6)), vy = 3 + Math.floor(rng() * Math.max(1, bh - 6));
    if (r < 0.1 || bw < 7 || bh < 6) parcels.push({ x: 0, y: 0, w: bw, h: bh });
    else if (r < 0.45) { road(vx, 0, 1, bh, 'j'); parcels.push({ x: 0, y: 0, w: vx, h: bh }, { x: vx + 1, y: 0, w: bw - vx - 1, h: bh }); }
    else if (r < 0.65) { road(0, vy, bw, 1, 'i'); parcels.push({ x: 0, y: 0, w: bw, h: vy }, { x: 0, y: vy + 1, w: bw, h: bh - vy - 1 }); }
    else { road(vx, 0, 1, bh, 'j'); road(0, vy, bw, 1, 'i'); parcels.push({ x: 0, y: 0, w: vx, h: vy }, { x: vx + 1, y: 0, w: bw - vx - 1, h: vy }, { x: 0, y: vy + 1, w: vx, h: bh - vy - 1 }, { x: vx + 1, y: vy + 1, w: bw - vx - 1, h: bh - vy - 1 }); }
    var mtx = metroXLine(n) || metroXLine(n + 1), mty = metroYLine(m) || metroYLine(m + 1);
    for (var p = 0; p < parcels.length; p++) {
      var par = parcels[p], area = par.w * par.h, u = rng();
      if (par.w <= 0 || par.h <= 0) continue;
      if ((u /= open) < 0.08) fillPark(grid, par, rng, area > 20 && rng() < 0.4);
      else if (u < 0.14) fillPlaza(grid, par, rng);
      else if (u < 0.19 && par.w >= 4 && par.h >= 3) fillLandmark(grid, par, rng, d);
      else {
        var res = null;
        if (par.w >= 3 && par.h >= 3 && rng() < 0.16) {
          var pw = 1 + Math.floor(rng() * Math.min(4, par.w - 1)), ph = 1 + Math.floor(rng() * Math.min(4, par.h - 1));
          res = { x: rng() < 0.5 ? 0 : par.w - pw, y: rng() < 0.5 ? 0 : par.h - ph, w: pw, h: ph };
          fillPark(grid, { x: par.x + res.x, y: par.y + res.y, w: pw, h: ph }, rng, false);
        }
        fillBuildings(grid, par, rng, d, res);
      }
    }
    if (mtx || mty) for (k = 0; k < bw * bh; k++) {      // frontage beside the metro stays low so the viaduct shows
      var c = grid[k], gx = k % bw, gy = Math.floor(k / bw);
      if (!c || !c.h || c.pal === -1) continue;
      if ((metroXLine(n) && gx === 0) || (metroXLine(n + 1) && gx >= bw - 2) || (metroYLine(m) && gy === 0) || (metroYLine(m + 1) && gy >= bh - 2)) { var cp = {}; for (var kk in c) cp[kk] = c[kk]; cp.h = Math.min(c.h, 3 + (k % 3)); cp.caps = null; cp.fl = null; cp.roof = 1; cp.cap = null; grid[k] = cp; }
    }
    return L;
  }, 3000);
}
function greenCell(i, j, dens, seedk) {
  var o = { g: 'grass' };
  if (hash(i, j, seedk) < dens) { o.deco = hash(i, j, seedk + 1) < 0.35 ? 'pine' : 'tree'; o.tv = Math.floor(hash(i, j, seedk + 2) * 3); }
  return o;
}
/* a great park: a lake with boats, meadows with picnics, woods, winding paths and a few landmarks */
function greatParkCell(i, j, R0) {
  var w = R0.x1 - R0.x0, h = R0.y1 - R0.y0, x = i - R0.x0, y = j - R0.y0, u = hash(i, j, 250), o = { g: 'grass' };
  var lake = Math.hypot((x - w * 0.62) / (w * 0.23), (y - h * 0.34) / (h * 0.17)) + (vnoise(i / 4, j / 4, 251) - 0.5) * 0.8;
  if (lake < 1) { if (lake < 0.85 && u < 0.035) return { g: 'water', deco: 'rowboat', tv: Math.floor(hash(i, j, 252) * 3) }; if (u > 0.965) return { g: 'water', deco: 'ducks' }; return { g: 'water', pond: true }; }
  var feat = [[0.22, 0.2, 'castle'], [0.25, 0.66, 'carousel'], [0.66, 0.66, 'gazebo'], [0.5, 0.5, 'fountain'], [0.78, 0.84, 'diamond'], [0.2, 0.86, 'playground']];
  for (var q = 0; q < feat.length; q++) {
    var fx = Math.round(w * feat[q][0]), fy = Math.round(h * feat[q][1]), dx = x - fx, dy = y - fy;
    if (feat[q][2] === 'diamond') { if (dx >= -3 && dx <= 3 && dy >= -3 && dy <= 3) return { g: dx >= -1 && dy >= -1 && dx + dy <= 2 ? 'sand' : 'field', stripe: (x + y) % 2, deco: dx === 0 && dy === 0 ? 'ball' : null }; continue; }
    if (dx === 0 && dy === 0) return { g: 'plaza', feat: feat[q][2], h: 0 };
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return { g: 'plaza', park: true, deco: (dx && dy) ? 'lampost' : null };
  }
  var path = Math.abs(x - w * 0.5 - Math.sin(y / 5.5) * 5) < 0.75 || Math.abs(y - h * 0.5 - Math.sin(x / 6) * 4) < 0.75 || Math.abs(lake - 1.3) < 0.09 || x === 1 || y === 1 || x === w - 3 || y === h - 3;
  if (path) return { g: 'plaza', park: true, deco: u < 0.05 ? 'bench' : u < 0.08 ? 'lampost' : u < 0.095 ? 'cart' : null, rot: hash(i, j, 253) < 0.5, uv: Math.floor(u * 997) % 3 };
  var wood = vnoise(i / 6, j / 6, 254);
  if (wood > 0.56) { if (u < 0.75) { o.deco = u < 0.2 ? 'pine' : 'tree'; o.tv = Math.floor(hash(i, j, 255) * 3); } }
  else if (u < 0.025) { o.deco = 'picnic'; o.uv = Math.floor(hash(i, j, 256) * 3); } else if (u < 0.033) o.deco = 'kite'; else if (u < 0.1) { o.deco = 'flowers'; o.uv = Math.floor(u * 3331) % 5; } else if (u < 0.17) { o.deco = 'tree'; o.tv = Math.floor(hash(i, j, 255) * 3); }
  return o;
}
var GATES = [14, 23, 32, 41, 50], FREE_GATES = [23, 41];  // the two free stands are where the flying jets come and go
function airportCell(i, j, r) {
  var x = i - r.x0, y = j - r.y0, w = r.x1 - r.x0, h = r.y1 - r.y0, o = { g: 'grass', air: true };
  if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return { g: 'pave', air: true };
  if ((y >= 4 && y < 8) || (y >= 14 && y < 18)) return { g: 'tarmac', runway: y < 9 ? y - 4 : y - 14, rx: x, rw: w, air: true };
  var side = x === 3 || x === 4 || x === w - 6 || x === w - 5;
  if (y >= 9 && y < 13 && (side || x === 30 || x === 31)) return { g: 'tarmac', taxi: 'j', air: true };
  if ((y >= 21 && y < 23) || (side && y >= 18 && y < 21)) return { g: 'tarmac', taxi: y >= 21 ? 'i' : 'j', air: true };
  if (x === w - 5 && y === 35) return { g: 'apron', air: true, feat: 'tower' };
  if (y >= 23 && y < 33) {
    var gate = GATES.indexOf(x) >= 0, taken = gate && FREE_GATES.indexOf(x) < 0;
    return { g: 'apron', air: true, end: y === 28, stand: gate && y === 26, deco: y === 26 && taken ? 'plane' : gate && y >= 28 ? 'jetway' : (y === 31 && x % 9 === 7 && x > 8 && x < 54) ? 'bus' : null, tv: (x / 9) | 0 };
  }
  if (y >= 33 && y < 36 && x >= 8 && x < w - 8) return { g: 'pave', air: true, h: y === 33 ? 3 : 4, ins: 0, pal: 3, win: 'band', litp: 0, roof: 0, term: true };
  if (y >= 37 && y < h - 2) {
    if (x >= 4 && x < 16 && y >= 38) return { g: 'apron', air: true, h: 4, ins: 0, pal: 1, win: 'band', litp: 0, hangar: Math.min(5, y - 38) };
    if (x >= 20 && x < 44) return { g: 'road', air: true, lot: true, deco: (hash(i, j, 260) < 0.6 && y % 2) ? 'parked' : null };
  }
  if (hash(i, j, 261) < 0.1 && y > 40) o.deco = 'tree';
  return o;
}
function coastCell(i, j, b) {
  var u = hash(i, j, 270);
  if (b.kind === 'beach') {
    var o = { g: 'sand', foam: b.d === 1 };
    if (b.d === 1) return o;
    if (b.d === 5) { if (u < 0.22) { o.deco = 'palm'; } else if (u < 0.3) o.deco = 'hut'; return o; }
    if (u < 0.2) { o.deco = 'umbrella'; o.uv = Math.floor(u * 997) % 3; } else if (u < 0.3) { o.deco = 'lounger'; o.rot = u < 0.25; o.uv = Math.floor(u * 997) % 3; } else if (u < 0.39) { o.deco = 'towel'; o.rot = u < 0.34; o.uv = Math.floor(u * 997) % 3; }
    else if (u < 0.41 && b.d > 2) o.deco = 'net'; else if (u < 0.425) o.deco = 'tower'; else if (u < 0.45) o.deco = 'palm'; else if (u < 0.465) o.deco = 'castleS';
    return o;
  }
  if (b.kind === 'marina') {
    if (b.d === 1) return { g: 'quay', promen: true, deco: u < 0.2 ? 'bench' : u < 0.3 ? 'lampost' : null, rot: true };
    return { g: 'pave', promen: true, deco: u < 0.35 ? 'palm' : u < 0.45 ? 'cafe' : u < 0.5 ? 'cart' : null, uv: Math.floor(u * 997) % 3 };
  }
  if (b.d === 1) return { g: 'quay', crane: (mod(i + j, 6) === 0) ? (isSea(i + 1, j) ? 'e' : isSea(i, j + 1) ? 's' : isSea(i - 1, j) ? 'w' : 'n') : null };
  if (u < 0.05) return { g: 'quay', h: 3, ins: 0.02, pal: 1, win: 'band', litp: 0, saw: true };
  if (mod(j, 4) !== 3 && mod(i, 7) !== 6) { var st = 1 + Math.floor(hash(i >> 1, j, 271) * 3.4), c = { g: 'quay', cont: [], flip: false }; for (var q = 0; q < st; q++) c.cont.push(Math.floor(hash(i >> 1, j * 7 + q, 272) * CONT.length)); return c; }
  return { g: 'quay' };
}

/* the metro and the railway keep a strip clear of trees, huts and hills on both sides */
function besideTrack(i, j) {
  for (var q = -2; q <= 2; q++) { var n = xIdx(i + q); if (XL(n) === i + q && metroXLine(n)) return true; var m = yIdx(j + q); if (YL(m) === j + q && (metroYLine(m) || railLineM(m))) return true; }
  return false;
}
/* ----- winding streets: in the suburbs a side street leaves its straight line between two crossings and comes back to it ----- */
function suburbBlock(n, m) {
  var x = (XL(n) + XL(n + 1)) / 2, y = (YL(m) + YL(m + 1)) / 2, k = Math.floor((x - HOX) / HS), l = Math.floor((y - HOY) / HS), pr = parkRect(k, l);
  return zoneAt(x, y) === 'suburb' && !inZone(x, y, 6) && !corridor(Math.floor(x), Math.floor(y)) && !inAirport(x, y, 10) && !(pr && x > pr.x0 - 6 && x < pr.x1 + 6 && y > pr.y0 - 6 && y < pr.y1 + 6);
}
function curveOf(axis, n, m) {                                 // 0 for a straight street, else how it bends
  return memo(WC.cv, axis + n + ',' + m, function () {
    var H = axis === 'h';
    if (H ? artY(m) || metroYLine(m) || railLineM(m) : artX(n) || metroXLine(n)) return 0;
    if ((H ? edgeH(n, m) : edgeV(n, m)) !== 1 || !suburbBlock(n, m) || !suburbBlock(H ? n : n - 1, H ? m - 1 : m)) return 0;
    var x0 = XL(n), y0 = YL(m), x1 = H ? XL(n + 1) : x0, y1 = H ? y0 : YL(m + 1);
    for (var t = 0; t <= 1; t += 0.25) for (var d = -4; d <= 4; d += 4) { var x = Math.floor(x0 + (x1 - x0) * t + (H ? 0 : d)), y = Math.floor(y0 + (y1 - y0) * t + (H ? d : 0)); if (isWater(x, y) || mountH(x, y) > 0 || coastBand(x, y)) return 0; }
    var u = hash(n, m, H ? 361 : 362), amp = (1.0 + hash(n, m, H ? 363 : 364) * 1.3) * (u < 0.5 ? 1 : -1);
    return { a: amp, s: H && XL(n + 1) - XL(n) > 13 && hash(n, m, 365) < 0.3 };   // a double bend needs a long block
  });
}
function bendAt(c, u, span) {                                  // sideways shift u cells along a winding street: nothing at either crossing
  var w = clamp((u - 1.5) / (span - 3), 0, 1), e = Math.sin(Math.PI * w);
  return c.s ? c.a * 0.8 * Math.sin(2 * Math.PI * w) * e : c.a * e * e;
}
function bendPoints(axis, n, m, pts) {                         // moves the points of a lane or a road surface onto the curve
  var c = curveOf(axis, n, m); if (!c) return pts;
  var H = axis === 'h', base = H ? XL(n) : YL(m), span = (H ? XL(n + 1) : YL(m + 1)) - base;
  return pts.map(function (p) { var q = p.slice(); q[H ? 1 : 0] += bendAt(c, p[H ? 0 : 1] - base, span); return q; });
}
function curvesNear(i, j) {
  var n = xIdx(i), m = yIdx(j), out = [];
  [['h', n, m], ['h', n, m + 1], ['h', n - 1, m], ['h', n - 1, m + 1], ['v', n, m], ['v', n + 1, m], ['v', n, m - 1], ['v', n + 1, m - 1]].forEach(function (e) { if (curveOf(e[0], e[1], e[2])) out.push(e); });
  return out;
}
function curveLine(axis, n, m) {
  return memo(WC.cp, axis + n + ',' + m, function () {
    var H = axis === 'h', a = [XL(n), YL(m)], b = H ? [XL(n + 1), YL(m)] : [XL(n), YL(m + 1)];
    return bendPoints(axis, n, m, line(H ? [a[0] + 1, a[1]] : [a[0], a[1] + 1], H ? [b[0] - 1, b[1]] : [b[0], b[1] - 1], 0.5));
  }, 4000);
}
function nearCurve(i, j) {                                     // the winding street closest to the middle of a cell, and the way it runs there
  var x = i + 0.5, y = j + 0.5, best = 99, ang = 0;
  curvesNear(i, j).forEach(function (e) {
    seek(curveLine(e[0], e[1], e[2]));
  });
  culsOf(xIdx(i), yIdx(j)).forEach(function (c) {
    seek(c.stem);
    var d = Math.hypot(c.end[0] - x, c.end[1] - y) - 0.7;          // the turning circle is wider than the lane
    if (d < best) { best = d; ang = Math.atan2(y - c.end[1], x - c.end[0]) + Math.PI / 2; }
  });
  function seek(P) {
    for (var k = 0; k < P.length; k++) { var d = Math.hypot(P[k][0] - x, P[k][1] - y); if (d < best) { best = d; var a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)]; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
  }
  return { d: best, ang: ang };
}
function tiledRoad(i, j) { var r = roadCell(i, j); return !!(r.node || (r.v && !curveOf('v', r.lineX, yIdx(j))) || (r.h && !curveOf('h', xIdx(i), r.lineY))); }
/* suburbs are worked out cell by cell: houses line whichever street is near and turn to face it, gardens and trees fill in behind */
function suburbCell(i, j, strip) {
  var c = nearCurve(i, j), u = hash(i, j, 370), v = hash(i, j, 371), tv = Math.floor(v * 997) % 3;
  if (strip || c.d < 1.1) return { g: 'grass' };
  var byX = tiledRoad(i, j - 1) || tiledRoad(i, j + 1), byY = tiledRoad(i - 1, j) || tiledRoad(i + 1, j), front = byX || byY || c.d < 2.7;
  if (front ? u < 0.62 : u < 0.13) {
    var ang = byX ? 0 : byY ? Math.PI / 2 : c.d < 6 ? c.ang : v * Math.PI;
    return { g: 'grass', house: { h: hash(i, j, 372) < 0.3 ? 2 : 1, roof: Math.floor(v * 977) % 5, wall: Math.floor(v * 983) % 5, ang: ang + (hash(i, j, 373) - 0.5) * (front ? 0.3 : 0.9), dx: (hash(i, j, 374) - 0.5) * 0.16, dy: (hash(i, j, 375) - 0.5) * 0.16, chim: v < 0.5, garage: front && hash(i, j, 376) < 0.45 } };
  }
  var w = hash(i, j, 377);
  return w < 0.4 ? { g: 'grass', deco: 'tree', tv: tv } : w < 0.45 ? { g: 'grass', garden: 'pool' } : w < 0.5 ? { g: 'grass', garden: 'shed' } : w < 0.6 ? { g: 'grass', deco: 'flowers', uv: Math.floor(v * 991) % 5 } : w < 0.62 ? { g: 'grass', deco: 'picnic', uv: tv } : { g: 'grass' };
}
function computeInfo(i, j) {
  var ov = overrides.get(i + ',' + j);
  if (ov) return ov;
  var ap = airportNear(i, j);
  if (ap && i >= ap.x0 && i < ap.x1 && j >= ap.y0 && j < ap.y1) return airportCell(i, j, ap);
  var water = isWater(i, j), rc = roadCell(i, j);
  var bent = !rc.node && ((rc.v && curveOf('v', rc.lineX, yIdx(j))) || (rc.h && curveOf('h', xIdx(i), rc.lineY)));   // a winding street is painted over the ground, not tiled
  var on = !bent && (rc.node || rc.v || rc.h);
  if (on) {
    var lifted = !rc.node && (rc.v === 2 || rc.h === 2);
    var metro = (rc.lineX !== null && metroXLine(rc.lineX)) || (rc.lineY !== null && metroYLine(rc.lineY));
    if (water) return { g: 'water', wroad: true };
    if (!lifted) {
      var o = { g: 'road', road: rc.node ? 'x' : rc.v ? 'j' : 'i', major: true, node: rc.node, metroRoad: metro };
      o.art = rc.node ? true : rc.v ? artX(rc.lineX) : artY(rc.lineY);
      if (!rc.node) {
        o.side = rc.v ? (i === XL(rc.lineX) ? 1 : 0) : (j === YL(rc.lineY) ? 1 : 0);
        if (o.art && !metro && hash(i, j, 70) < 0.14) o.trees = [rc.v ? [o.side ? 0.95 : 0.05, 0.5] : [0.5, o.side ? 0.95 : 0.05]];
        o.walks = [{ kind: o.road, side: o.side, c: o.side ? 0.9 : 0.1 }];
      }
      return o;
    }
  }
  var rl = railCell(i, j);
  if (rl) return rl;
  var strip = besideTrack(i, j);
  var cor = corridor(i, j);
  /* the lines left without a street beside a highway carry its slip ramps: nothing stands on them */
  if (!water && ((rc.lineY !== null && besideH(xIdx(i), rc.lineY)) || (rc.lineX !== null && besideV(rc.lineX, yIdx(j))))) return { g: 'grass' };
  if (cor || inZone(i + 0.5, j + 0.5)) {
    if (water) return { g: 'water' };
    if (mountH(i, j)) return { g: 'mount' };
    var dk = Math.min(Math.abs(i + 0.5 - hx(Math.round((i - HOX) / HS))), Math.abs(j + 0.5 - hy(Math.round((j - HOY) / HS))));
    if (strip) return { g: 'grass' };
    if (!cor && vnoise(i / 5, j / 5, 280) > 0.7 && dk > 4) return { g: 'water', pond: true };
    return greenCell(i, j, cor ? (dk > 3 ? 0.55 : 0.12) : 0.3, 281);
  }
  if (water) {
    if (isSea(i, j) && hash(i, j, 290) < 0.5) { var sh = coastDist(i + 0, j + 0) ; void sh;
      var land = !isSea(i - 1, j) ? 'w' : !isSea(i, j - 1) ? 'n' : !isSea(i - 2, j) ? 'w2' : !isSea(i, j - 2) ? 'n2' : null;
      if (land && coastKind(i, j) === 'marina' && (land.charAt(0) === 'w' ? mod(j, 3) === 0 : mod(i, 3) === 0)) return { g: 'water', dock: land.charAt(0) === 'w' ? 'i' : 'j' };
      if (land && coastKind(i, j) === 'marina') return { g: 'water', yacht: land.charAt(0) === 'w' ? 'i' : 'j', tv: Math.floor(hash(i, j, 291) * 4) };
    }
    return { g: 'water' };
  }
  var cb = coastBand(i, j);
  if (cb) return coastCell(i, j, cb);
  var k = Math.floor((i - HOX) / HS), l = Math.floor((j - HOY) / HS), pr = parkRect(k, l);
  if (pr && i >= pr.x0 && i < pr.x1 && j >= pr.y0 && j < pr.y1) { var pc = greatParkCell(i, j, pr); return strip && pc.g !== 'water' && (pc.h || pc.feat || pc.deco) ? { g: 'grass' } : pc; }
  if (mountH(i, j)) return { g: 'mount' };
  if (isForest(i, j)) {
    if (strip) return { g: 'grass' }; var f = greenCell(i, j, 0.62, 285); if (hash(i, j, 288) < 0.012) return { g: 'grass', deco: 'cabin' }; if (hash(i, j, 289) < 0.008) return { g: 'grass', deco: 'camp' }; return f; }
  if (rc.lineX !== null || rc.lineY !== null) {                  // where a street was left out: a mall downtown, gardens or a yard elsewhere
    var u = hash(i, j, 292), z = zoneAt(i, j);
    if (bent || z === 'suburb') return suburbCell(i, j, strip);
    if (z === 'works') return { g: 'yard', deco: u < 0.1 ? 'pile' : u < 0.16 ? 'pipes' : null, tv: Math.floor(u * 997) % 3 };
    return { g: 'plaza', deco: u < 0.3 ? 'tree' : u < 0.36 ? 'cafe' : u < 0.42 ? 'bench' : u < 0.46 ? 'stall' : u < 0.48 ? 'lampost' : null, tv: Math.floor(u * 997) % 3, uv: Math.floor(u * 991) % 3 };
  }
  var BL = blockLayout(xIdx(i), yIdx(j)), cell = BL.grid[(j - BL.j0) * BL.W + (i - BL.i0)];
  if (BL.suburb) return cell && !strip && nearCurve(i, j).d > 1.8 ? cell : suburbCell(i, j, strip);
  if (cell && (cell.h || cell.g === 'field') && !reachable(BL, xIdx(i), yIdx(j))[(j - BL.j0) * BL.W + (i - BL.i0)]) return greenCell(i, j, 0.55, 286);
  if (strip && cell && !cell.h && (cell.deco === 'tree' || cell.deco === 'pine')) return { g: cell.g };
  return cell || { g: 'pave' };
}
/* which cells of a block can be walked to from one of its streets without crossing a mountain or water */
function reachable(BL, n, m) {
  if (BL.reach) return BL.reach;
  var W = BL.W, H = BL.H, ok = new Uint8Array(W * H), stack = [];
  var top = edgeH(n, m), bottom = edgeH(n, m + 1), left = edgeV(n, m), right = edgeV(n + 1, m);
  function visit(x, y) { if (x < 0 || y < 0 || x >= W || y >= H || ok[y * W + x] || mountH(BL.i0 + x, BL.j0 + y) > 0 || isWater(BL.i0 + x, BL.j0 + y)) return; ok[y * W + x] = 1; stack.push(y * W + x); }
  for (var x = 0; x < W; x++) { if (top) visit(x, 0); if (bottom) visit(x, H - 1); }
  for (var y = 0; y < H; y++) { if (left) visit(0, y); if (right) visit(W - 1, y); }
  while (stack.length) { var q = stack.pop(), a = q % W, b = Math.floor(q / W); visit(a + 1, b); visit(a - 1, b); visit(a, b + 1); visit(a, b - 1); }
  return (BL.reach = ok);
}
function cellInfo(i, j) {
  var k = ck(i, j), v = infoCache.get(k);
  if (v) return v;
  v = computeInfo(i, j);
  if (infoCache.size > 60000) infoCache.clear();
  infoCache.set(k, v);
  return v;
}
function floorsAt(i, j) { var c = cellInfo(i, j); return c.g === 'mount' ? mountH(i, j) : c.h | 0; }
