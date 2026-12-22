/* fx-air — what drifts in the air, cut from paper (owner: sky; docs/api/sky.md §air). WB.fxAir, driven by the fx module (fx.js).
   Every piece is a small sheet folded once along its middle: petals under the crowns · by place (W.weatherAt, WB.sky.airWeights): snow cut
   six-fold, maple leaves, petals, blossom that rises round 广寒, seeds on a folded parachute (by day, over the meadows), punched white
   dots over 镜海 · fireflies = tiny paper lanterns with a gold pane (dusk to dawn) · foil stars from the spawn to the first gate · strips
   of wind that roll into one loop and are gone. Few, never under 3 px, three depths (near, middle, far cells of the air round the eye).
   Motion = f(seed, time) on the GPU; only the wind strips have a slot each on the CPU. In a duel most of it leaves the stage. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const C = WB.colour;
const VS = `
#include <frame>
#include <fog>
layout(location = 0) in vec3 aPos;          // the sheet: x −1 0 1 (its fold at 0), y −1 1
uniform highp sampler2D uAnchors;           // row w of uK: xyz, spread m
uniform vec4 uK;                            // x kind, y size m, z anchors (0: the air round the eye), w row
uniform vec4 uM;                            // x fall m/s, y sway m, z flutter, w fold
uniform vec4 uA;                            // xy wind m/s, z night, w amount 0..1
uniform vec3 uC[4];
out vec2 vQ; out vec3 vP; flat out vec4 vI; flat out vec3 vC;
float h1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
void main() {
  float id = float(gl_InstanceID), t = uTime.x, k = uK.x, s0 = h1(id * 1.37 + 0.1), s1 = h1(id + 0.37), s2 = h1(id + 0.71), s3 = h1(id + 1.13), s4 = h1(id * 0.73 + 2.9);
  float a = 1.0, size = uK.y * (0.75 + 0.5 * s4), sw = t * uM.z * (0.7 + 0.6 * s3) + s0 * 40.0; vec3 P0;
  if (uK.z > 0.5) {
    vec4 A = texelFetch(uAnchors, ivec2(gl_InstanceID % int(uK.z), int(uK.w)), 0); float an = s1 * 6.2831, rr = sqrt(s2) * A.w;
    if (k < 0.5) {                          // petals fall from a crown
      float ph = fract(t / (9.0 + s3 * 5.0) + s0);
      P0 = A.xyz + vec3(cos(an) * rr, -ph * (5.0 + s3 * 5.0), sin(an) * rr); P0.xz += uA.xy * ph * 5.0; a = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.86, 1.0, ph));
    } else {                                // lanterns wander, foil stars hang
      P0 = A.xyz + vec3(cos(an) * rr, 0.6 + s3 * 3.0, sin(an) * rr);
      P0 += vec3(sin(t * 0.31 + s0 * 40.0) * 1.6, sin(t * 0.47 + s1 * 30.0) * 0.6, cos(t * 0.27 + s2 * 50.0) * 1.6) * uM.y;
    }
  } else {                                  // three depths of air round the eye
    int cl = gl_InstanceID % 3; vec3 cell = cl == 0 ? vec3(22.0, 15.0, 22.0) : cl == 1 ? vec3(52.0, 32.0, 52.0) : vec3(112.0, 60.0, 112.0);
    size *= cl == 0 ? 0.8 : cl == 1 ? 1.35 : 2.3;
    vec3 rel = mod(vec3(s1, s2, s3) * cell + vec3(uA.x, -uM.x * (0.7 + 0.6 * s4), uA.y) * t - uCamPos.xyz, cell) - cell * 0.5;
    P0 = uCamPos.xyz + rel; vec3 b = abs(rel) / cell; a = 1.0 - smoothstep(0.40, 0.49, max(b.x, max(b.y, b.z)));
    a *= step(h1(id * 3.1 + 0.5), uA.w);
  }
  P0 += vec3(sin(sw), 0.0, cos(sw * 0.83 + s1 * 9.0)) * uM.y * (k < 4.5 ? 1.0 : 0.0);
  float dist = max(-(uView * vec4(P0, 1.0)).z, 0.1), pm = uScreen.y * uProj[1][1] * 0.5 / dist, R = max(size, 1.6 / pm);
  a *= smoothstep(1.8, 3.4, dist) * (1.0 - smoothstep(34.0, 46.0, R * pm)) * (1.0 - smoothstep(150.0, 210.0, dist));
  vec3 X = vec3(uView[0][0], uView[1][0], uView[2][0]), Y = vec3(uView[0][1], uView[1][1], uView[2][1]), Z = cross(X, Y);
  if (k < 3.5) {                            // a sheet that swings as it falls
    float y = s1 * 6.2831 + t * 0.3 * (s2 - 0.5), ti = 0.9 * cos(sw) + 0.4, r = s3 * 6.2831 + t * uM.z * 0.35 * (s0 - 0.5);
    vec3 f = vec3(sin(y), 0.0, cos(y)), sd = vec3(f.z, 0.0, -f.x), u2 = vec3(0.0, 1.0, 0.0) * cos(ti) + f * sin(ti);
    X = sd * cos(r) + u2 * sin(r); Y = u2 * cos(r) - sd * sin(r); Z = cross(X, Y);
  } else { float r = 0.22 * sin(sw); if (k > 6.5) r = 0.0; vec3 x2 = X * cos(r) + Y * sin(r); Y = Y * cos(r) - X * sin(r); X = x2; if (k > 6.5) X *= 0.25 + 0.75 * abs(cos(t * 0.9 + s0 * 30.0)); }
  vec3 w = P0 + (X * aPos.x + Y * aPos.y + Z * abs(aPos.x) * uM.w) * R;
  vQ = aPos.xy; vP = w; vI = vec4(k, a, R * pm, s4); vC = uC[int(s2 * 3.999)];
  gl_Position = a > 0.01 ? uViewProj * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = `
#include <frame>
#include <fog>
in vec2 vQ; in vec3 vP; flat in vec4 vI; flat in vec3 vC;
uniform vec4 uA;
out vec4 oColor;
void main() {
  int k = int(vI.x + 0.5); vec2 p = vQ; float r = length(p), th = atan(p.y, p.x), d = 1.0, px = vI.z, aa = 1.4 / px, sh = 1.0, al = 1.0; vec3 c = vC, em = vec3(0.0);
  bool tiny = px < 4.5;
  if (k == 0) { vec2 q = p; q.y += 0.12; d = length(q * vec2(1.25, 0.95 + 0.25 * step(0.0, -q.y))) - 0.92; if (!tiny) d = max(d, 0.2 - length(p - vec2(0.0, 0.98))); }
  else if (k == 1) {
    if (tiny) d = abs(p.x) * 1.3 + abs(p.y) - 0.9;
    else if (vI.w > 0.3) { float a = th - 1.5708; d = r - (0.50 + 0.45 * pow(abs(cos(2.5 * a)), 0.8) * step(abs(a), 2.6)); d = min(d, max(abs(p.x) - 0.05, max(p.y, -p.y - 0.98))); d *= 0.7; }
    else d = length(vec2(abs(p.x) + 0.6, p.y)) - 1.1;
  } else if (k == 2) {
    float a = mod(th + 0.5236, 1.0472) - 0.5236; vec2 q = vec2(r * cos(a), abs(r * sin(a)));
    if (tiny) d = q.x - 0.62;
    else { d = max(q.y - 0.10, q.x - 0.96); float b1 = abs(q.y - (q.x - 0.36) * 0.95) - 0.10, b2 = abs(q.y - (q.x - 0.62) * 0.95) - 0.085; d = min(d, max(max(b1, 0.36 - q.x), q.x - 0.68)); d = min(d, max(max(b2, 0.62 - q.x), q.x - 0.86)); d = min(d, q.x - 0.34); d = max(d, 0.13 - r); }
    sh = a > 0.0 ? 1.0 : 0.90;
  } else if (k == 3) { d = r - (0.64 + 0.28 * cos(5.0 * th)); if (!tiny) d = max(d, 0.12 - r); }
  else if (k == 4) {
    if (tiny) d = length(p - vec2(0.0, 0.3)) - 0.7;
    else {
      vec2 q = p - vec2(0.0, 0.12); float fan = max(length(q) - 0.80 - 0.05 * abs(sin(atan(q.y, q.x) * 5.0)), -q.y), stem = max(abs(p.x) - 0.045, max(p.y - 0.14, -p.y - 0.7)), sd = length((p + vec2(0.0, 0.78)) / vec2(0.13, 0.2)) * 0.13 - 0.13;
      sh = fract(atan(q.y, q.x) * 1.5915) < 0.5 ? 1.0 : 0.84; d = min(fan, min(stem, sd)); if (fan > 0.0) { c = vec3(0.42, 0.24, 0.10); sh = 1.0; }
    }
  } else if (k == 5) { d = (abs(p.x) * 1.35 + abs(p.y) - 0.92) * 0.6; sh = p.x < 0.0 ? 1.0 : 0.82; } // [arts] 8r a chip folded once, not a round dot
  else if (k == 6) {                        // a paper lantern, its gold pane, two flat rings of light cut round it
    float bl = 0.35 + 0.65 * smoothstep(-0.2, 0.7, sin(uTime.x * (0.8 + vI.w * 0.7) + vI.w * 60.0)); vec2 q = p * 2.3; aa *= 2.3;
    if (tiny) { d = (abs(p.x) * 1.2 + abs(p.y) - 0.8) * 0.65; em = vC * bl; }
    else {
      vec2 b = abs(q) - vec2(0.30, 0.36); float body = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.26, cap = max(abs(q.x) - 0.30, abs(abs(q.y) - 0.68) - 0.09), str = max(abs(q.x) - 0.03, abs(q.y - 0.98) - 0.26);
      d = min(body, min(cap, str));
      if (min(cap, str) < body) c = vec3(0.10, 0.05, 0.08); else { em = vC * bl * (abs(fract(q.y * 1.9 + 0.5) - 0.5) < 0.08 ? 0.72 : 1.0) * (body > -0.08 ? 0.8 : 1.0); }
      if (min(cap, str) < body) em = vec3(0.0); // [arts] 8r no rings of light round it: a lantern is its paper
    }
  } else { float a = mod(th + 0.7854, 1.5708) - 0.7854; vec2 q = vec2(r * cos(a), abs(r * sin(a))); d = (q.x * 0.36 + q.y - 0.34) * 0.94; sh = a > 0.0 ? 1.0 : 0.74; }
  float a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d)) * vI.y * al;
  if (a < 0.01) discard;
  float sy = uSky[0].w, nt = 1.0 - smoothstep(-0.18, -0.045, sy), low = 1.0 - smoothstep(0.05, 0.3, sy);
  if (k < 4 && !tiny) { vec3 N = cross(dFdx(vP), dFdy(vP)); float l2 = dot(N, N); if (l2 > 1e-20) { N *= inversesqrt(l2); if (dot(N, vP - uCamPos.xyz) > 0.0) N = -N; sh *= 0.80 + 0.24 * max(dot(N, uMoonDir.xyz), 0.0); } if (d > -aa * 1.6 && px > 8.0) c = mix(c, vec3(1.0), 0.45); }
  vec3 lv = mix(mix(vec3(1.0), vec3(1.0, 0.88, 0.80), low), vec3(0.58, 0.64, 0.90), nt);
  if (k == 7) { c *= 1.0; lv = mix(lv, vec3(1.0), 0.6); }
  c = c * sh * lv; if (k == 6 && dot(em, em) > 0.0) c = em * 1.05;
  c = wbFog(c * wbWhite(), vP);
  oColor = vec4(max(c, vec3(0.0)) * a, a);
}`;
// strips of wind: a run along the wind with one loop in it; a strip slides through the curve and is gone
const WVS = `
#include <frame>
#include <fog>
layout(location = 0) in vec3 aPos;          // x 0 … 1 along the strip (0 tail), y −1 1 across
layout(location = 4) in vec4 iA;            // foot xyz, age 0..1
layout(location = 5) in vec4 iB;            // direction xz, length m, loop radius m (sign: the side)
out vec2 vQ; out vec3 vP; out float vF;
vec3 path(float s) {
  float th = 6.2831 * smoothstep(0.36, 0.68, s), r = abs(iB.w); vec2 q = vec2((s - 0.5) * iB.z + r * sin(th), r * (1.0 - cos(th)) + 0.5 * sin(s * 5.0));
  return iA.xyz + vec3(iB.x * q.x, q.y, iB.y * q.x) + vec3(-iB.y, 0.0, iB.x) * (0.55 * iB.w * sin(th * 0.5));
}
void main() {
  float hd = iA.w * 1.42, s = hd - 0.42 * (1.0 - aPos.x), sc = clamp(s, 0.0, 1.0); vec3 A = path(sc), T = normalize(path(min(sc + 0.01, 1.01)) - path(sc - 0.01) + 1e-5);
  vec3 S = vec3(-iB.y, 0.0, iB.x), U = normalize(cross(T, S)); float tw = 0.9 + 2.4 * sc; vec3 B = S * cos(tw) + U * sin(tw);
  float dist = max(-(uView * vec4(A, 1.0)).z, 0.1), pm = uScreen.y * uProj[1][1] * 0.5 / dist, w = max(0.085, 1.0 / pm) * smoothstep(0.0, 0.16, aPos.x) * smoothstep(1.0, 0.93, aPos.x) * smoothstep(0.0, 0.04, s) * smoothstep(1.0, 0.96, s) * smoothstep(2.0, 5.0, dist);
  vec3 P = A + B * aPos.y * w; vQ = aPos.xy; vP = P; vec3 N = cross(T, B); vF = dot(N, uCamPos.xyz - P);
  gl_Position = uViewProj * vec4(P, 1.0);
}`;
const WFS = `
#include <frame>
#include <fog>
in vec2 vQ; in vec3 vP; in float vF; uniform vec3 uC[4]; out vec4 oColor;
void main() {
  float nt = 1.0 - smoothstep(-0.18, -0.045, uSky[0].w); vec3 c = vF > 0.0 ? uC[0] : uC[1]; c = mix(c, vec3(1.0), step(0.72, abs(vQ.y)) * 0.5);
  c = wbFog(c * mix(vec3(1.0), vec3(0.60, 0.68, 0.92), nt) * wbWhite(), vP); oColor = vec4(c * 0.92, 0.92);
}`;

// ------------------------------------------------------------------ the kinds. per: pieces per anchor (0: the air round the eye) · n: most of them on high
const L3 = (...a) => { const o = new Float32Array(12); for (let i = 0; i < 4; i++) o.set(C.lin(a[i % a.length]), i * 3); return o; };
const KINDS = [
  { id: 'petal', kind: 0, per: 9, n: 300, size: 0.16, fall: 1, sway: 0.7, spin: 1.5, fold: 0.42, c: L3([0.865, 0.092, 359], [0.935, 0.052, 0], [0.905, 0.066, 358], [0.80, 0.090, 312]) },
  { id: 'firefly', kind: 6, per: 2, n: 80, size: 0.30, fall: 0, sway: 1, spin: 1.1, fold: 0, c: L3([0.90, 0.150, 88], [0.93, 0.110, 96], [0.86, 0.160, 78]) },
  { id: 'guide', kind: 7, per: 1, n: 40, size: 0.30, fall: 0, sway: 0.4, spin: 1, fold: 0, c: L3([0.90, 0.120, 90], [0.95, 0.060, 92]) },
  { id: 'snow', kind: 2, per: 0, n: 420, size: 0.10, fall: 1.1, sway: 0.5, spin: 0.9, fold: 0.12, c: L3([0.985, 0.006, 225], [0.94, 0.028, 228], [0.97, 0.014, 215]) },
  { id: 'leaf', kind: 1, per: 0, n: 190, size: 0.15, fall: 1.5, sway: 1.2, spin: 1.7, fold: 0.35, c: L3([0.625, 0.195, 34], [0.68, 0.175, 45], [0.56, 0.185, 28], [0.79, 0.145, 74]) },
  { id: 'petals', kind: 0, per: 0, n: 170, size: 0.12, fall: 0.8, sway: 1.1, spin: 1.5, fold: 0.42, c: L3([0.865, 0.092, 359], [0.935, 0.052, 0], [0.905, 0.066, 358]) },
  { id: 'blossom', kind: 3, per: 0, n: 130, size: 0.13, fall: -0.7, sway: 0.7, spin: 1.1, fold: 0.18, c: L3([0.97, 0.020, 95], [0.94, 0.045, 92], [0.96, 0.020, 300]) },
  { id: 'seed', kind: 4, per: 0, n: 34, size: 0.24, fall: 0.16, sway: 0, spin: 0.8, fold: 0, c: L3([0.985, 0.008, 95], [0.96, 0.030, 95]) },
  { id: 'salt', kind: 5, per: 0, n: 150, size: 0.055, fall: -0.12, sway: 0, spin: 0.4, fold: 0, c: L3([0.99, 0.004, 95], [0.95, 0.030, 210], [0.97, 0.020, 340]) },
];
const AIR0 = 3, NK = KINDS.length;
const anchors = [0, 1, 2].map(() => ({ a: new Float32Array(256), n: 0 }));
const counts = new Int32Array(NK), amount = new Float32Array(NK), want = new Float32Array(NK);
const uK = new Float32Array(4), uM = new Float32Array(4), uA = new Float32Array(4), windC = L3([0.985, 0.006, 210], [0.86, 0.060, 225]);
const anchorTex = new Float32Array(64 * 3 * 4), WXO = { fog: 0, snow: 0, leaves: 0, petals: 0, mist: 0, wind: { x: 0, z: 0 } };
let g = null, P = null, PW = null, sheet = null, strip = null, SI = null, tex = null, dirty = true, night = 0, windN = 0;
const eye = new Float32Array([1e9, 0, 0]);
const ST = { blend: 'premul', depthTest: true, depthFunc: 'lequal', depthWrite: false, cull: 'none', offset: null };
const SHEET = { pos: new Float32Array([-1, -1, 0, 0, -1, 0, 1, -1, 0, -1, 1, 0, 0, 1, 0, 1, 1, 0]), idx: new Uint16Array([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4]) };
const STRIP = (() => { const p = [], x = [], n = 44; for (let i = 0; i <= n; i++) p.push(i / n, -1, 0, i / n, 1, 0); for (let i = 0; i < n; i++) x.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); return { pos: new Float32Array(p), idx: new Uint16Array(x) }; })();
// wind strips: 5 slots, each: x y z age · dx dz length radius ; life s, wait s
const NW = 5, slot = new Float32Array(NW * 8), life = new Float32Array(NW * 2), wout = new Float32Array(NW * 8);
let rs = 7; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
function winds(dt, gust) {
  const cam = WB.view.camera, e = cam.eye, f = cam.fwd, wd = WB.view.env.windDir, wl = Math.hypot(wd[0], wd[1]) || 1; windN = 0;
  for (let i = 0; i < NW; i++) {
    const o = i * 8, l = i * 2;
    if (life[l] <= 0) {
      life[l + 1] -= dt; if (life[l + 1] > 0) continue;
      const D = 14 + 34 * rnd(), a = Math.atan2(f[0], f[2]) + (rnd() - 0.5) * 1.1, j = (rnd() - 0.5) * 0.5, dx = wd[0] / wl, dz = wd[1] / wl;
      slot[o] = e[0] + Math.sin(a) * D; slot[o + 1] = e[1] + (rnd() * 0.45 - 0.08) * D; slot[o + 2] = e[2] + Math.cos(a) * D; slot[o + 3] = 0;
      slot[o + 4] = dx * Math.cos(j) - dz * Math.sin(j); slot[o + 5] = dz * Math.cos(j) + dx * Math.sin(j); slot[o + 6] = 13 + 9 * rnd(); slot[o + 7] = (0.9 + 0.9 * rnd()) * (rnd() < 0.5 ? -1 : 1);
      life[l] = 2.6 + 1.4 * rnd(); life[l + 1] = (1.5 + 5 * rnd()) / (0.5 + gust);
    }
    slot[o + 3] += dt / Math.max(life[l], 0.5);
    if (slot[o + 3] >= 1) { life[l] = 0; continue; }
    for (let k = 0; k < 8; k++) wout[windN * 8 + k] = slot[o + k]; windN++;
  }
}

// ------------------------------------------------------------------ world sources (cached per island, built in tiles)
const islandSrc = new Map();   // id → {petal: [x, y, z, r, tint …], firefly: [x, y, z, r …], done, tiles, ti}
const TILE = 40;
function srcFor(isl) {
  let e = islandSrc.get(isl.id);
  if (e) return e;
  const b = isl.bounds;
  const nx = Math.max(1, Math.ceil((b.maxX - b.minX) / TILE)), nz = Math.max(1, Math.ceil((b.maxZ - b.minZ) / TILE));
  e = { petal: [], firefly: [], done: false, nx, nz, ti: 0, b };
  for (const f of isl.features || []) if (f.type === 'pool') e.firefly.push(f.x, (f.level !== undefined ? f.level : isl.y), f.z, Math.max(3, (f.r || 6) * 0.8));
  islandSrc.set(isl.id, e);
  return e;
}
/** Scan a few flora tiles of an island (deterministic W.flora is rect-partition invariant). */
function scanTiles(e, isl, budgetMs) {
  const W = WB.world, t0 = performance.now();
  while (!e.done && performance.now() - t0 < budgetMs) {
    const i = e.ti % e.nx, j = Math.floor(e.ti / e.nx);
    const x0 = e.b.minX + i * TILE, z0 = e.b.minZ + j * TILE;
    let list = null;
    try { list = W.flora(isl, x0, z0, x0 + TILE, z0 + TILE); } catch (err) { list = null; }
    if (list) for (let k = 0; k < list.length; k++) {
      const f = list[k], s = f.s || 1;
      if (f.kind === 'sakura') e.petal.push(f.x, f.y + 5.5 * s, f.z, 3.2 * s, 0);
      else if (f.kind === 'wisteria') e.petal.push(f.x, f.y + 3.5 * s, f.z, 2.5 * s, 1);
      else if (f.kind === 'bamboo' && (k % 9 === 0)) e.firefly.push(f.x, f.y + ((k * 7) % 5) * 3.5 * s, f.z, 6);
      else if (f.kind === 'reed' || f.kind === 'lotus') e.firefly.push(f.x, f.y, f.z, 5);
    }
    e.ti++;
    if (e.ti >= e.nx * e.nz) e.done = true;
  }
  return e.done;
}

// ------------------------------------------------------------------ anchor picking (every 0.75 s, or while sources load)
const near = [];
const cand = new Float32Array(4096 * 5);
let pickT = 0, pending = false;
function pick(list, stride, cx, cy, cz, maxD, outA) {
  // collect candidates with distance, select nearest ≤ 64 (partial selection)
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    const L = list[i];
    for (let k = 0; k + 3 < L.length && n < 4096; k += stride) {
      const d = Math.hypot(L[k] - cx, L[k + 1] - cy, L[k + 2] - cz);
      if (d > maxD) continue;
      const o = n * 5; cand[o] = d; cand[o + 1] = L[k]; cand[o + 2] = L[k + 1]; cand[o + 3] = L[k + 2]; cand[o + 4] = L[k + 3]; n++;
    }
  }
  const m = Math.min(64, n);
  for (let s = 0; s < m; s++) {           // selection sort of the first m (n small)
    let best = s;
    for (let r = s + 1; r < n; r++) if (cand[r * 5] < cand[best * 5]) best = r;
    if (best !== s) for (let q = 0; q < 5; q++) { const t = cand[s * 5 + q]; cand[s * 5 + q] = cand[best * 5 + q]; cand[best * 5 + q] = t; }
    outA.a[s * 4] = cand[s * 5 + 1]; outA.a[s * 4 + 1] = cand[s * 5 + 2]; outA.a[s * 4 + 2] = cand[s * 5 + 3]; outA.a[s * 4 + 3] = cand[s * 5 + 4];
  }
  outA.n = m;
}
const lists = { petal: [], firefly: [] };
function refresh(frame) {
  const W = WB.world, cam = frame.eye, s = frame.sim;
  const cx = cam[0], cy = cam[1], cz = cam[2];
  near.length = 0;
  W.islandsNear(cx, cz, 420, near);
  pending = false;
  let budget = Math.max(1, (WB.turns ? WB.turns.ms(frame) : frame.q.buildMs || 4) * 0.5);
  for (const k in lists) lists[k].length = 0;
  for (const isl of near) {
    const e = srcFor(isl);
    const d = Math.hypot(isl.x - cx, isl.z - cz) - Math.max(isl.rx || 0, isl.rz || 0);
    if (!e.done && d < 260 && budget > 0) { const t0 = performance.now(); scanTiles(e, isl, budget); budget -= performance.now() - t0; if (!e.done) pending = true; }
    lists.petal.push(e.petal); lists.firefly.push(e.firefly);
  }
  pick(lists.petal, 5, cx, cy, cz, 230, anchors[0]);
  pick(lists.firefly, 4, cx, cy, cz, 200, anchors[1]);
  // foil stars from the spawn to the first gate, only while exploring
  const A = anchors[2]; A.n = 0;
  if (s && s.phase === 'explore' && W.gates[0]) {
    const a = W.spawn.pos, gt = W.gates[0].arena, dx = gt.x - a.x, dz = gt.z - a.z, L = Math.hypot(dx, dz);
    for (let d = 34, i = 0; d < L - 50 && A.n < 64; d += 16, i++) {
      const u = d / L, x = a.x + dx * u + Math.sin(i * 0.48) * 7, z = a.z + dz * u, y = a.y + (gt.y + 4 - a.y) * u + 2;
      if (Math.hypot(x - cx, y - cy, z - cz) > 320) continue;
      const o = A.n * 4; A.a[o] = x; A.a[o + 1] = y; A.a[o + 2] = z; A.a[o + 3] = 2.5; A.n++;
    }
  }
  dirty = true;
}

WB.fxAir = {
  init(gg) {
    g = gg; P = g.program('sky.motes', VS, FS); PW = g.program('sky.wind', WVS, WFS);
    sheet = g.mesh(SHEET); SI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], NW); strip = g.mesh(STRIP, { instances: SI });
    tex = g.texture({ w: 64, h: 3, format: 'rgba32f', filter: 'nearest', wrap: 'clamp', data: anchorTex });
    pickT = 0; dirty = true;
  },
  update(frame) {
    pickT -= frame.dt;
    if (pickT <= 0 || pending) { pickT = 0.75; refresh(frame); }
    if (pending) frame.busy(1);
    const W = WB.world, E = frame.eye, dt = Math.min(frame.dt, 0.1), AW = (WB.sky && WB.sky.airWeights) || {}, day = WB.view.env.day || 0, fight = frame.sim && frame.sim.phase === 'fight';
    night = WB.view.env.night || 0; want.fill(0);
    if (W.weatherAt) W.weatherAt(E[0], E[1], E[2], WXO);
    if (!WB.fxAir.weatherOff) {              // weatherOff: dev switch
      want[3] = WXO.snow || 0; want[4] = WXO.leaves || 0; want[5] = WXO.petals || 0;
      const M = W.MOON, R = W.MIRROR; if (M) want[6] = Math.max(0, Math.min(1, (420 - Math.hypot(E[0] - M.x, E[1] - M.y, E[2] - M.z)) / 260));
      want[7] = Math.min(1, (AW.home || 0) + (AW.terraces || 0) + 0.6 * (AW.wisteria || 0)) * day;
      if (R) want[8] = Math.max(0, Math.min(1, (430 - Math.hypot(E[0] - R.x, E[2] - R.z)) / 160)) * Math.max(0, Math.min(1, (R.level + 110 - E[1]) / 60));
    }
    const jump = Math.hypot(E[0] - eye[0], E[1] - eye[1], E[2] - eye[2]) > 60; eye[0] = E[0]; eye[1] = E[1]; eye[2] = E[2];
    const ease = jump ? 1 : Math.min(1, dt * 0.8), tier = [0.3, 0.6, 1, 1.2][frame.q.index] || 1, stage = fight ? 0.3 : 1;
    for (let i = 0; i < NK; i++) {
      const K = KINDS[i];
      if (i < AIR0) { counts[i] = Math.floor(Math.min(K.n, anchors[i].n * K.per) * tier * stage * (i === 1 ? Math.max(0, Math.min(1, 1.3 - 1.6 * day)) : 1)); continue; }
      amount[i] += (want[i] - amount[i]) * ease; counts[i] = amount[i] < 0.03 ? 0 : Math.round(K.n * tier * stage);
    }
    winds(dt, (WB.view.env.windStrength || 0.3) + (AW.ridge || 0)); if (fight || frame.q.index === 0) windN = Math.min(windN, 1);
    if (dirty && tex) { anchorTex.fill(0); for (let i = 0; i < 3; i++) anchorTex.set(anchors[i].a, i * 256); tex.upload(anchorTex, 0, 0, 64, 3); dirty = false; }
  },
  /** One small draw per kind that is in the air here (one or two at most places), then the strips of wind. */
  draw() {
    if (!P) return;
    g.state(ST); P.use(); P.tex('uAnchors', tex);
    const wx = WXO.wind ? WXO.wind.x : 0.4, wz = WXO.wind ? WXO.wind.z : 0.3;
    for (let i = 0; i < NK; i++) {
      if (!counts[i]) continue; const K = KINDS[i];
      uK[0] = K.kind; uK[1] = K.size; uK[2] = i < AIR0 ? anchors[i].n : 0; uK[3] = i;
      uM[0] = K.fall; uM[1] = K.sway; uM[2] = K.spin; uM[3] = K.fold;
      uA[0] = wx * 1.6; uA[1] = wz * 1.6; uA[2] = night; uA[3] = i < AIR0 ? 1 : amount[i];
      P.set('uK', uK); P.set('uM', uM); P.set('uA', uA); P.set('uC', K.c); sheet.draw(counts[i]);
    }
    if (windN) { SI.update(wout, windN); PW.use(); PW.set('uC', windC); strip.draw(windN); }
  },
  kinds: KINDS, anchors,
  count() { let n = 0; for (let i = 0; i < NK; i++) n += counts[i]; return n; },
  counts: () => KINDS.map((K, i) => K.id + ' ' + counts[i]).join(' · ') + ' · wind ' + windN,
  dispose() { if (sheet) sheet.dispose(); if (strip) { strip.dispose(); SI.dispose(); } if (tex) tex.dispose(); sheet = strip = SI = tex = null; P = PW = null; },
  weather: () => ({ snow: +amount[3].toFixed(2), leaves: +amount[4].toFixed(2), petals: +amount[5].toFixed(2), up: +amount[6].toFixed(2), seeds: +amount[7].toFixed(2), salt: +amount[8].toFixed(2) }),
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
