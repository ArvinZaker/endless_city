'use strict';
/* Shared state, randomness, palettes and the camera. Loaded first; every other file reads these globals. */
var cv = document.getElementById('c'), ov = document.getElementById('o'), ctx = ov.getContext('2d');
/* ----- settings, kept in this browser ----- */
var CFG = { quality: 'auto', pixel: 'auto', traffic: true, peds: true, ships: true, trains: true, planes: true, birds: true, lights: true, drift: 1, wall: false };
try { var _c = JSON.parse(localStorage.getItem('endlessCity.cfg') || '{}'); for (var _k in _c) if (_k in CFG && _k !== 'wall') CFG[_k] = _c[_k]; } catch (e) {}
function saveCfg() { try { localStorage.setItem('endlessCity.cfg', JSON.stringify(CFG)); } catch (e) {} }
var dpr = Math.min(window.devicePixelRatio || 1, CFG.pixel === '1' ? 1 : 2), W = 0, H = 0, SQ = dpr > 1 ? 2 : 1.5;   // SQ: sprite resolution
var QS = location.search;
var SHOT = /[?&]shot\b/.test(QS);
var mSeed = QS.match(/[?&]seed=(\d+)/), SEED = mSeed ? parseInt(mSeed[1], 10) % 100000 : 0;
var mAt = QS.match(/[?&]at=(-?\d+),(-?\d+)/);
var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ----- randomness ----- */
function hash(i, j, s) {
  var x = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul((s | 0) + 1 + SEED * 7919, 1442695041);
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  x = Math.imul(x, 2246822519); x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}
function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function seedOf(i, j, s) { return Math.floor(hash(i, j, s) * 4294967296); }
function smooth(t) { return t * t * (3 - 2 * t); }
function vnoise(x, y, s) {
  var x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
  var a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s);
  var top = a + (b - a) * fx, bot = c + (d - c) * fx;
  return top + (bot - top) * fy;
}
function mod(a, n) { return ((a % n) + n) % n; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function R(rng, a, b) { return a + Math.floor(rng() * (b - a + 1)); }
function shade(hex, f) {
  var n = parseInt(hex.slice(1), 16), r = clamp(Math.round((n >> 16) * f), 0, 255), g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255), b = clamp(Math.round((n & 255) * f), 0, 255);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
function colorSet(hex) { return { top: hex, hi: shade(hex, 1.3), left: shade(hex, 0.72), right: shade(hex, 0.42) }; }

/* ----- palettes: copper, bronze, red copper, rose copper, and a little verdigris ----- */
var PAL = [
  { top: '#e0894a', hi: '#ffc88c', left: '#a85e2c', right: '#612f14' },
  { top: '#dca445', hi: '#ffe08a', left: '#a0742a', right: '#5e4214' },
  { top: '#d4683c', hi: '#ff9e6e', left: '#9a4322', right: '#572513' },
  { top: '#c98e5c', hi: '#f5c493', left: '#8f5c35', right: '#503120' },
  { top: '#4cbfa4', hi: '#92ecd2', left: '#2f8470', right: '#1a4a40' },
  { top: '#d9c296', hi: '#fff0c8', left: '#9e8660', right: '#5a4a32' },   // limestone
  { top: '#6c5a58', hi: '#b89a90', left: '#463836', right: '#261c1c' },   // black stone
  { top: '#a8503c', hi: '#e08868', left: '#77301f', right: '#40180e' },   // brick
  { top: '#6f93ac', hi: '#c4e4f4', left: '#456478', right: '#243642' },   // slate glass
  { top: '#b9a26a', hi: '#f0dc9c', left: '#7e6a3e', right: '#45381f' }    // old brass
];
var STAND = { top: '#b98650', hi: '#f0c088', left: '#7a5430', right: '#3e2a16' };
var TREE = [colorSet('#3fb585'), colorSet('#7cc04e'), colorSet('#e8883a')];
var TRUNK = { top: '#5a3a24', hi: '#8a5a38', left: '#3e2616', right: '#20120a' };
var CONT = ['#e5782a', '#d03e2c', '#2eb394', '#eeb830', '#3f86d0', '#b3622f'].map(colorSet);
var GROUND = { road: '#1c120c', minor: '#190f0a', pave: '#3d291b', plaza: '#5e4029', grass: '#1f6244', sand: '#d6a766', yard: '#493c30', rail: '#3a2e24', water: '#0f4f66', field: '#27804f', lot: '#3d291b', quay: '#4a3524', walk: '#bba98e' };

/* ----- camera. World pixels are drawn at a fixed scale; S zooms the whole canvas so zooming never rebuilds a sprite ----- */
var TW = 64, TH = 32, FH = 9, Z = 1, S = 1, camX = 0, camY = 0;
var cache = new Map(), infoCache = new Map(), spriteBudget = 0, avgArea = 14000;
function ck(i, j) { return (i + 1048576) * 2097152 + (j + 1048576); }   // numeric key: no string building per cell per frame
function flush() { cache.clear(); actorCache.clear(); atlasReset(); infoCache.clear(); if (typeof worldFlush === 'function') { worldFlush(); juncCache.clear(); muCache.clear(); } }
