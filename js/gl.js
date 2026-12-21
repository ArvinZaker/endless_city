'use strict';
/* WebGL2 renderer. Every sprite (cell, metro overlay, vehicle, ship, pedestrian, train car) lives in one texture array and the whole
   frame is a single instanced draw in painter order, so the GPU does the compositing and nothing is re-uploaded while moving.
   Sprites are drawn with Canvas 2D on one scratch canvas, copied into the atlas once, and forgotten. */
var gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: SHOT, powerPreference: 'high-performance' });
if (!gl) { document.body.insertAdjacentHTML('beforeend', '<div class="noscript">This city needs WebGL2, which this browser does not offer.</div>'); throw new Error('WebGL2 unavailable'); }

var MOBILE = (navigator.deviceMemory && navigator.deviceMemory <= 4) || /Mobi|Android/.test(navigator.userAgent);
var PW = Math.min(MOBILE ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), LAYERS = MOBILE ? 4 : 6, CAP_PX = PW * PW * LAYERS;
var pages = [], frameNo = 0, INSTF = 10, instCap = 8192, instData = new Float32Array(instCap * INSTF), instN = 0;

(function initGL() {
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  var vs = '#version 300 es\nin vec4 aRect; in vec4 aUV; in vec2 aLA; uniform vec4 uCam; out vec2 vUV; flat out float vL; out float vA;\n' +
    'void main() { vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)); vec2 w = aRect.xy + c * aRect.zw;\n' +
    ' gl_Position = vec4(w * uCam.xy + uCam.zw, 0.0, 1.0); vUV = mix(aUV.xy, aUV.zw, c); vL = aLA.x; vA = aLA.y; }';
  var fs = '#version 300 es\nprecision mediump float; precision mediump sampler2DArray; uniform sampler2DArray uTex; in vec2 vUV; flat in float vL; in float vA; out vec4 o;\n' +
    'void main() { o = texture(uTex, vec3(vUV, vL)) * vA; }';
  var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  gl.useProgram(p); GLP = p; uCam = gl.getUniformLocation(p, 'uCam');
  gl.uniform1i(gl.getUniformLocation(p, 'uTex'), 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
  atlasTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlasTex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, PW, PW, LAYERS);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  for (var l = 0; l < LAYERS; l++) pages.push({ shelves: {}, y: 0, used: 0, items: [] });
  var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  instBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, instData.byteLength, gl.DYNAMIC_DRAW); instBufBytes = instData.byteLength;
  [['aRect', 4, 0], ['aUV', 4, 4], ['aLA', 2, 8]].forEach(function (a) {
    var loc = gl.getAttribLocation(p, a[0]); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, a[1], gl.FLOAT, false, INSTF * 4, a[2] * 4); gl.vertexAttribDivisor(loc, 1);
  });
})();
var GLP, uCam, instBuf, instBufBytes;

/* ----- atlas: shelf packing per layer; when full, the layer that was drawn from longest ago is wiped and its sprites are rebuilt on demand ----- */
var curL = 0, HCLS = [16, 20, 25, 32, 40, 50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1300, 1700, 2200, 3000, 4096];
var atlasGen = 1;                                              // goes up whenever sprites are thrown away
var wipeFB = null, atlasTex;                                  // no initialiser: the setup above has already filled atlasTex
function clearLayer(L) {                                       // old pixels left between sprites would show as hairlines
  if (!wipeFB) wipeFB = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, wipeFB); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, atlasTex, 0, L);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function wipeLayer(L) {
  var pg = pages[L]; clearLayer(L); atlasGen++;
  for (var k = 0; k < pg.items.length; k++) { var it = pg.items[k], r = it.map.get(it.key); it.e.dead = true; if (r && r.e === it.e) it.map.delete(it.key); }
  pg.items = []; pg.shelves = {}; pg.y = 0;
}
function atlasFill() { var y = 0; for (var L = 0; L < LAYERS; L++) y += pages[L].y; return y / (PW * LAYERS); }
function atlasAlloc(w, h, key, map) {
  var aw = w + 2, ah = h + 2, pg, s = null, k = 0, cls;
  if (aw > PW || ah > PW) throw new Error('sprite larger than the atlas');
  while (HCLS[k] < ah) k++;
  cls = HCLS[k];                                                   // shelves come in fixed heights, so a few sizes share each one and little is wasted
  for (var tries = 0; tries <= LAYERS && !s; tries++) {
    pg = pages[curL];
    var c = pg.shelves[cls];
    if (c && c.x + aw <= PW) s = c;
    else if (pg.y + cls <= PW) { s = { y: pg.y, h: cls, x: 0 }; pg.y += cls; pg.shelves[cls] = s; }
    if (!s) {                                                      // recycle the page that was drawn from longest ago, never just the next in line
      var best = -1, old = 1e18;
      for (var L = 0; L < LAYERS; L++) { var u = pages[L].items.length ? pages[L].used : -1; if (L !== curL && u < old) { old = u; best = L; } }
      curL = best; if (pages[curL].items.length) wipeLayer(curL);
    }
  }
  var e = { L: curL, x: s.x + 1, y: s.y + 1, w: w, h: h, u0: (s.x + 1) / PW, v0: (s.y + 1) / PW, u1: (s.x + 1 + w) / PW, v1: (s.y + 1 + h) / PW };
  s.x += aw; pg.items.push({ map: map, key: key, e: e });
  return e;
}
function atlasReset() { atlasGen++; for (var L = 0; L < LAYERS; L++) { clearLayer(L); pages[L].shelves = {}; pages[L].y = 0; pages[L].items = []; } curL = 0; }
var scratch = document.createElement('canvas'), sctx;
function scratchCtx(w, h) {
  if (!sctx || w > scratch.width || h > scratch.height) { scratch.width = Math.max(w, scratch.width, 320); scratch.height = Math.max(h, scratch.height, 1200); sctx = scratch.getContext('2d', { willReadFrequently: true }); }
  var g = sctx; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w + 2, h + 2);
  g.globalAlpha = 1; g.setLineDash([]); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.lineWidth = 1; g.fillStyle = '#000'; g.strokeStyle = '#000';
  return g;
}
function uploadEntry(e, w, h) {
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, e.x, e.y, e.L, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
}

/* ----- per-frame instance list ----- */
function emit(e, x, y, w, h, a) {
  pages[e.L].used = frameNo;
  if (instN >= instCap) { instCap *= 2; var nd = new Float32Array(instCap * INSTF); nd.set(instData); instData = nd; }
  var o = instN * INSTF, d = instData;
  d[o] = x; d[o + 1] = y; d[o + 2] = w; d[o + 3] = h; d[o + 4] = e.u0; d[o + 5] = e.v0; d[o + 6] = e.u1; d[o + 7] = e.v1; d[o + 8] = e.L; d[o + 9] = a;
  instN++; pages[e.L].used = frameNo;
}
function drawFrame() {
  frameNo++;
  gl.viewport(0, 0, cv.width, cv.height);
  gl.clearColor(0.0824, 0.0510, 0.0353, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  if (!instN) return;
  gl.uniform4f(uCam, 2 * S / W, -2 * S / H, camX * 2 * S / W, -camY * 2 * S / H);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  if (instData.byteLength > instBufBytes) { gl.bufferData(gl.ARRAY_BUFFER, instData.byteLength, gl.DYNAMIC_DRAW); instBufBytes = instData.byteLength; }
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, instData, 0, instN * INSTF);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, instN);
}

/* small sprites for things that move: built once per look (vehicle type and colour, ship, train car, pedestrian) */
var ASQ = dpr > 1 ? 2 : 1.5, actorCache = new Map();
function actorSprite(key, w, h, ax, ay, fn) {
  var a = actorCache.get(key); if (a) return a;
  var pw = Math.ceil(w * ASQ), ph = Math.ceil(h * ASQ), e = atlasAlloc(pw, ph, key, actorCache), g = scratchCtx(pw, ph);
  g.setTransform(ASQ, 0, 0, ASQ, 0, 0); g.q = ASQ; fn(g); uploadEntry(e, pw, ph);
  a = { e: e, w: w, h: h, ax: ax, ay: ay, q: ASQ }; actorCache.set(key, a); return a;
}
function emitActor(a, cx, cy, alpha) { emit(a.e, cx - a.ax, cy - a.ay, a.w, a.h, alpha); }
