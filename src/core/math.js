/* WB.math — the shared pure base: vec3 objects, scalar helpers, seeded RNG, integer hashing,
   coherent noise, small curve helpers and sRGB→linear colour. No DOM. Loaded by the browser as a
   classic script and by Node tests through tests/load.cjs. Everything here is deterministic
   (integer hashing only; no Math.random, no sin-based hashes). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const TAU = Math.PI * 2;

// ---- scalars ----
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;
/** Hermite smoothstep of x between edges a and b (a may be > b). */
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Remap x from [a,b] to [c,d], clamped. */
const remap = (x, a, b, c, d) => c + (d - c) * sat((x - a) / (b - a));
/** Shortest signed angle from b to a, in (-PI, PI]. */
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** Frame-rate independent approach factor: lerp(cur, target, damp(rate, dt)). */
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

// ---- vec3 as plain {x,y,z} objects (the simulation's currency) ----
const v = (x = 0, y = 0, z = 0) => ({ x, y, z });
const add = (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => v(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, n) => v(a.x * n, a.y * n, a.z * n);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const range = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Horizontal (XZ) distance. */
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, n) => v(a.x + (b.x - a.x) * n, a.y + (b.y - a.y) * n, a.z + (b.z - a.z) * n);
/** Closest point parameter t∈[0,1] of p on segment a→b. */
function segT(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, dd = dx * dx + dy * dy + dz * dz;
  return dd > 0 ? sat(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / dd) : 0;
}
/** Catmull-Rom point between p1 and p2 (t∈[0,1]); p0/p3 are the neighbours. */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return v(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z));
}

// ---- hashing / RNG ----
/** uint32 hash of three integers and a seed. */
function hashi(ix, iy, iz, seed) {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(iz | 0, 0x9e3779b1) ^ Math.imul((seed | 0) + 0x7f4a7c15, 0x85ebca6b);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}
/** [0,1) from integer lattice coordinates. */
const hash2 = (ix, iz, seed = 0) => hashi(ix, 0x3c6ef372, iz, seed) / 4294967296;
const hash3 = (ix, iy, iz, seed = 0) => hashi(ix, iy, iz, seed) / 4294967296;
/** Stable int seed from a string id. */
function hashStr(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
/** mulberry32: rng(seed)() → [0,1). */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- gradient noise (Perlin, quintic fade), output ≈ [-1, 1] ----
const G2 = [1, 0, -1, 0, 0, 1, 0, -1, 0.70710678, 0.70710678, -0.70710678, 0.70710678, 0.70710678, -0.70710678, -0.70710678, -0.70710678];
const G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, -1, 1, 0, 0, -1, 1, 0, -1, -1];
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function noise2(x, z, seed = 0) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const g = (ix, iz, dx, dz) => { const i = (hashi(ix, 0x3c6ef372, iz, seed) & 7) * 2; return G2[i] * dx + G2[i + 1] * dz; };
  const u = fade(fx), w = fade(fz);
  const a = lerp(g(x0, z0, fx, fz), g(x0 + 1, z0, fx - 1, fz), u);
  const b = lerp(g(x0, z0 + 1, fx, fz - 1), g(x0 + 1, z0 + 1, fx - 1, fz - 1), u);
  return lerp(a, b, w) * 1.4142;
}
function noise3(x, y, z, seed = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0;
  const g = (ix, iy, iz, dx, dy, dz) => { const i = (hashi(ix, iy, iz, seed) & 15) * 3; return G3[i] * dx + G3[i + 1] * dy + G3[i + 2] * dz; };
  const u = fade(fx), w = fade(fy), q = fade(fz);
  const a = lerp(lerp(g(x0, y0, z0, fx, fy, fz), g(x0 + 1, y0, z0, fx - 1, fy, fz), u), lerp(g(x0, y0 + 1, z0, fx, fy - 1, fz), g(x0 + 1, y0 + 1, z0, fx - 1, fy - 1, fz), u), w);
  const b = lerp(lerp(g(x0, y0, z0 + 1, fx, fy, fz - 1), g(x0 + 1, y0, z0 + 1, fx - 1, fy, fz - 1), u), lerp(g(x0, y0 + 1, z0 + 1, fx, fy - 1, fz - 1), g(x0 + 1, y0 + 1, z0 + 1, fx - 1, fy - 1, fz - 1), u), w);
  return lerp(a, b, q);
}
/** Fractal sum of noise2, normalised to ≈ [-1, 1]. */
function fbm2(x, z, oct = 5, lac = 2, gain = 0.5, seed = 0) {
  let amp = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * noise2(x, z, seed + i * 131); norm += amp; amp *= gain; x *= lac; z *= lac; }
  return sum / norm;
}
function fbm3(x, y, z, oct = 4, lac = 2, gain = 0.5, seed = 0) {
  let amp = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * noise3(x, y, z, seed + i * 131); norm += amp; amp *= gain; x *= lac; y *= lac; z *= lac; }
  return sum / norm;
}
/** Ridged multifractal in [0, 1]: sharp crests, good for mountain spines and rock strata. */
function ridge2(x, z, oct = 5, lac = 2, gain = 0.5, seed = 0) {
  let amp = 1, sum = 0, norm = 0, prev = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise2(x, z, seed + i * 131)); n *= n;
    sum += amp * n * prev; norm += amp; prev = n; amp *= gain; x *= lac; z *= lac;
  }
  return sum / norm;
}
/** Cellular noise: writes [f1, f2, cellHash] into out (distances to the nearest two feature points). */
function worley2(x, z, seed = 0, out = [0, 0, 0]) {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = x0 + i, cz = z0 + j, h = hashi(cx, 0x51ed270b, cz, seed);
    const px = cx + (h & 0xffff) / 65536, pz = cz + (h >>> 16) / 65536;
    const d = Math.hypot(px - x, pz - z);
    if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d;
  }
  out[0] = f1; out[1] = f2; out[2] = id / 4294967296;
  return out;
}

// ---- colour ----
/** '#rrggbb' (sRGB) → [r,g,b] in linear light, 0..1. Renderers work in linear. */
function srgb(hex) {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return c.map((u) => { const s = u / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
}

WB.math = { TAU, clamp, sat, lerp, smooth, remap, angDiff, damp, v, add, sub, mul, dot, len, unit, cross, range, flat, mix, segT, catmull,
  hashi, hash2, hash3, hashStr, rng, noise2, noise3, fbm2, fbm3, ridge2, worley2, srgb };
})(typeof globalThis !== 'undefined' ? globalThis : this);
