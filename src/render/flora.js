/* slot flora — everything that grows, logs and loose stones (owner: flora). API: docs/api/flora.md · look: docs/api/paper.md.
   This file: the registry WB.flora, the wind and trail GLSL (chunks `florawind`, `floratrail`), the paper kit K (a builder that
   takes folded facets and packs them so that ONE vertex per facet is lit), tile streaming, and two renderers: plants (one opaque
   program; near, mid and far are the same builder with fewer folds, in the same papers) and the fringe (cut strips of card: grass).
   Kinds live in trees.js and flora-<place>.js. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, MA = WB.math, TAU = Math.PI * 2;
const TILE = 48, GSUB = 4, GCELL = TILE / GSUB; // flora tiles (m) and grass sub-cells

// ================================================================== registry
const specs = Object.create(null);
const kindList = [];
/** Register a plant kind. spec: see docs/api/flora.md. Re-registering a kind replaces it (rebuilt lazily). */
function register(kind, spec) {
  spec.kind = kind;
  spec.cat = spec.cat || 'small';
  spec.variants = Math.max(1, spec.variants | 0 || 3);
  spec.wind = Object.assign({ amp: 0.2, freq: 0.35, rock: 0.05, trail: 0.6 }, spec.wind || {});
  spec.vtab = new Uint8Array(64);
  for (let i = 0; i < 64; i++) spec.vtab[i] = Math.floor((i + 0.5) / 64 * spec.variants);
  // a family: spec.classes[v] names each individual's class (sapling pole stand open ridge giant fork); the tile picks the
  // class from the world and an individual of that class its neighbour did not take (siteVariants)
  spec.byClass = null;
  if (spec.classes && spec.classes.length === spec.variants) { spec.byClass = {}; spec.classes.forEach((c, v) => (spec.byClass[c] || (spec.byClass[c] = [])).push(v)); }
  // per-instance jitter (all LODs): x width, y height, z lean (m per m)
  spec.shape = spec.shape || (spec.cat === 'tree' ? [0.12, 0.14, 0.04] : [0.12, 0.15, 0.02]);
  // spec.tones: up to 8 sets of three papers [dark, main, light] (OKLCH, from WB.colour.LEAF): an individual is cut from one set
  const T = (spec.tones && spec.tones.length ? spec.tones : [[[0.7, 0.05, 140], [0.8, 0.05, 140], [0.9, 0.03, 120]]]).slice(0, 8);
  spec.nTone = T.length; spec.paper = new Float32Array(72);
  T.forEach((s, i) => s.forEach((c, j) => spec.paper.set(WB.colour.lin(c), (i * 3 + j) * 3)));
  if (!specs[kind]) kindList.push(kind);
  specs[kind] = spec;
  if (rt.ready) queueKind(kind);
}

// ================================================================== GLSL: wind + trail (shared; other slots may include them)
WB.glsl.florawind = `
#include <frame>
#include <textures>
/** Gust field 0..1 at world xz: large fronts elongated across the wind, travelling downwind (uWind). */
float wbGust(vec2 xz) {
  vec2 d = uWind.xy, q = vec2(-d.y, d.x);
  vec2 p = vec2(dot(xz, d) - uWind.w * 7.0, dot(xz, q));
  float a = texture(uNoise2, vec2(p.x / 150.0, p.y / 420.0)).a;
  float b = texture(uNoise2, vec2(p.x / 47.0, p.y / 90.0) + 0.31).g;
  return smoothstep(0.40, 0.80, a * 0.72 + b * 0.28);
}
`;
WB.glsl.floratrail = `
#include <frame>
uniform vec4 uTrail[24];  // xyz traveller path (newest first), w age s
uniform vec4 uTrailInfo;  // x count, y life s, z radius m, w 1 = off (dev gallery)
uniform vec4 uTrailBox;   // xz min, xz max of the path grown by the radius
uniform vec4 uClap[2];    // [touch] the ring of a strike: xyz its middle, w its radius m (< 0 none) · width m, strength, reach m, lift
/** How the ground answers the traveller at a plant root: xy = push direction × strength (world xz), z = strength 0..1. */
vec3 wbTrail0(vec3 r) {
  vec3 o = vec3(0.0);
  if (uTrailInfo.w > 0.5) return o;
  // the traveller right now: blades part around them
  vec3 dp = r - uPlayer.xyz;
  float R = 2.4 + uPlayer.w * 0.05;
  float hf = 1.0 - smoothstep(1.2, 6.5, -dp.y);
  float dl = length(dp.xz);
  float s0 = (1.0 - smoothstep(R * 0.3, R, dl)) * hf * (0.35 + 0.65 * smoothstep(3.0, 22.0, uPlayer.w));
  if (s0 > 0.0) o = vec3(dp.xz / max(dl, 0.05) * s0, s0);
  if (r.x < uTrailBox.x || r.z < uTrailBox.y || r.x > uTrailBox.z || r.z > uTrailBox.w) return o;
  int n = int(uTrailInfo.x + 0.5);
  float Rt = uTrailInfo.z, life = uTrailInfo.y;
  for (int i = 0; i < 23; i++) {
    if (i + 1 >= n) break;
    vec4 a = uTrail[i], b = uTrail[i + 1];
    vec2 ab = b.xz - a.xz;
    float L2 = max(dot(ab, ab), 1e-4);
    float t = clamp(dot(r.xz - a.xz, ab) / L2, 0.0, 1.0);
    vec2 c = a.xz + ab * t;
    vec2 off = r.xz - c;
    float dd = length(off);
    if (dd > Rt) continue;
    float age = mix(a.w, b.w, t), y = mix(a.y, b.y, t);
    float s = (1.0 - smoothstep(Rt * 0.35, Rt, dd)) * (1.0 - smoothstep(life * 0.35, life, age)) * (1.0 - smoothstep(1.5, 7.0, y - r.y));
    if (s > o.z) {
      vec2 fwd = -ab * inversesqrt(L2);                     // direction of travel (a is newer)
      vec2 dir = off / max(dd, 0.05) * 0.8 + fwd * 0.75;
      float dl2 = length(dir);
      dir = dl2 > 1e-4 ? dir / dl2 : vec2(0.0);   // a root right under a hovering traveller: no direction, no NaN
      o = vec3(dir * s, s);
    }
  }
  return o;
}
vec3 wbTrail(vec3 r) {   // [touch] and a clap: a ring runs out from her, blades bow away from it, loose leaves hop
  vec3 o = wbTrail0(r);
  if (uClap[0].w > 0.0) { vec2 c = r.xz - uClap[0].xz; float d = length(c), e = (d - uClap[0].w) / uClap[1].x, k = (e > 0.0 ? exp(-e * e * 4.0) : exp(-e * e)) * uClap[1].y * (1.0 - smoothstep(uClap[1].z - 2.0, uClap[1].z, d)) * (1.0 - smoothstep(5.0, 10.0, abs(r.y - uClap[0].y))); if (k > o.z) o = vec3(c / max(d, 0.05) * k, k); }
  return o;
}
`;
// ================================================================== paper kit (K) — build-time only
/** Four 8-bit steps of a square root: a linear colour in one float (exact in a float32). */
const pack24 = (r, g, b) => Math.round(Math.sqrt(MA.clamp(r, 0, 1)) * 255) * 65536 + Math.round(Math.sqrt(MA.clamp(g, 0, 1)) * 255) * 256 + Math.round(Math.sqrt(MA.clamp(b, 0, 1)) * 255);
/**
 * One individual under construction. B.out(a, b, c, ca, cb, cc) takes a facet (WB.paperkit's receiver: corners, corner colours
 * [r, g, b, ao]); a facet has ONE colour (the mean of its corners), the ao is kept per corner (the shade in a crease).
 * State read by out(): mat 0 colours are colours · 1 colours are weights of the individual's papers [dark, main, light] · 2 the
 * same over the place's paper (spec.place) · 3 a falling piece; clump [x, y, z, radius] the piece these facets belong to (it
 * rocks as one and takes the shadow as one; x y z = its middle or its hinge) or null; sway weight (number or (p) → number);
 * phase; thin 0..0.5 (light through); glow (< 0: by night the sheet keeps that share of its own colour); round 0..1 (a closed ball is lit half as a ball, so its folds tint it and do not break it); lift 0..1 (a thin upright cut is lit with the sheet it stands on). lod 0 near · 1 mid · 2 far; rnd(name) a random stream of this individual, the same in every lod.
 */
function builder(kind, v, lod) {
  const B = { kind, v, lod, tri: [], mat: 1, thin: 0.35, glow: 0, phase: 0, clump: null, sway: 0, round: 0, lift: 0 };
  B.rnd = (name) => MA.rng((MA.hashStr(kind + '/' + name) + v * 7919) >>> 0);
  B.out = (a, b, c, ca, cb, cc) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-6)) return;
    const s = B.sway, f = typeof s === 'function';
    B.tri.push({ p: [a, b, c], n: [nx / l, ny / l, nz / l], c: [(ca[0] + cb[0] + cc[0]) / 3, (ca[1] + cb[1] + cc[1]) / 3, (ca[2] + cb[2] + cc[2]) / 3],
      ao: [ca[3] === undefined ? 1 : ca[3], cb[3] === undefined ? 1 : cb[3], cc[3] === undefined ? 1 : cc[3]], sw: f ? [s(a), s(b), s(c)] : [s, s, s],
      ph: B.phase, mat: B.mat, gl: B.glow, th: B.thin, cl: B.clump, rd: B.clump ? B.round : 0, lf: B.lift });
  };
  return B;
}
/** Which corner of each triangle is lit: every triangle gets a vertex of its own at the corner where the fewest others have one, the
    other two corners borrow any vertex at their place → about one vertex per facet instead of three. T: [node, node, node][]. */
function provoke(T, nNodes) {
  const cnt = new Uint16Array(nNodes), first = new Int32Array(nNodes).fill(-1), vn = [], vt = [], own = [];
  T.forEach((t, i) => { let k = 0; if (cnt[t[1]] < cnt[t[k]]) k = 1; if (cnt[t[2]] < cnt[t[k]]) k = 2; cnt[t[k]]++; own.push([k, vn.length]); if (first[t[k]] < 0) first[t[k]] = vn.length; vn.push(t[k]); vt.push(i); });
  const idx = [], at = (n) => { if (first[n] < 0) { first[n] = vn.length; vn.push(n); vt.push(-1); } return first[n]; };
  T.forEach((t, i) => { const [k, v] = own[i], b = at(t[(k + 1) % 3]), c = at(t[(k + 2) % 3]); if (rt.pvFirst) idx.push(v, b, c); else idx.push(b, c, v); });
  return { vn, vt, idx: vn.length < 65536 ? new Uint16Array(idx) : new Uint32Array(idx) };
}
/** The facet's own axes: the same formula as wbPaperUV (chunk paper), so a cut edge is a straight line in uv. */
function facetUV(n) {
  const a = Math.abs(n[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0];
  let tx = a[1] * n[2] - a[2] * n[1], ty = a[2] * n[0] - a[0] * n[2], tz = a[0] * n[1] - a[1] * n[0]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
  const bx = n[1] * tz - n[2] * ty, by = n[2] * tx - n[0] * tz, bz = n[0] * ty - n[1] * tx;
  return (p) => [p[0] * tx + p[1] * ty + p[2] * tz, p[0] * bx + p[1] * by + p[2] * bz];
}
/** Finish a builder → {pos, nrm, col, ext, th, cl, e0, e1, idx, bounds, tris}. An edge that only one facet has is a CUT edge: its line goes into e0 / e1. */
function build(B) {
  const T = B.tri, nodes = new Map(), N = [], tri = [], edges = new Map(), cid = new Map(), ek = [];
  const q = (v) => Math.round(v * 500);
  for (const t of T) {
    let c = 0; if (t.cl) { c = cid.get(t.cl); if (!c) { c = cid.size + 1; cid.set(t.cl, c); } }
    const id = [0, 1, 2].map((k) => { const p = t.p[k], key = q(p[0]) + ',' + q(p[1]) + ',' + q(p[2]) + ',' + Math.round(t.ao[k] * 24) + ',' + Math.round(t.sw[k] * 48) + ',' + t.ph + ',' + c + (t.mat === 3 ? 'f' : ''); let n = nodes.get(key); if (n === undefined) { n = N.length; nodes.set(key, n); N.push([p, t.ao[k], t.sw[k], t.ph, t.cl, t.mat === 3]); } return n; });
    tri.push(id);
    const pk = t.p.map((p) => q(p[0]) + ',' + q(p[1]) + ',' + q(p[2]) + ',' + c), es = [0, 1, 2].map((k) => { const a = pk[k], b = pk[(k + 1) % 3]; return a < b ? a + '|' + b : b + '|' + a; });
    for (const e of es) edges.set(e, (edges.get(e) || 0) + 1);
    ek.push(es);
  }
  const P = provoke(tri, N.length), n = P.vn.length, M = { pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), col: new Float32Array(n * 4), ext: new Float32Array(n * 4), th: new Float32Array(n), cl: new Float32Array(n * 4), e0: new Float32Array(n * 3), e1: new Float32Array(n * 3), idx: P.idx, tris: T.length };
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const [p, ao, sw, ph, cl, fall] = N[P.vn[i]], t = P.vt[i] >= 0 ? T[P.vt[i]] : null;
    M.pos.set(p, i * 3); M.ext.set([sw, ph, t ? t.mat : fall ? -2 : -1, t ? t.gl : 0], i * 4); M.cl.set(cl || [0, 0, 0, 0], i * 4);
    for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
    M.col[i * 4 + 3] = ao; M.e0[i * 3 + 2] = M.e1[i * 3 + 2] = -1000;
    if (!t) { M.nrm[i * 3 + 1] = 1; continue; }
    if (t.rd) { const c = t.cl, o = [0, 1, 2].map((k) => (t.p[0][k] + t.p[1][k] + t.p[2][k]) / 3 - c[k]), l = Math.hypot(o[0], o[1], o[2]) || 1, w = o.map((x, k) => x / l * t.rd + t.n[k] * (1 - t.rd)), q = Math.hypot(w[0], w[1], w[2]); if (q > 0.2) t.n = w.map((x) => x / q); }
    if (t.lf) { const y = t.n[1] < 0 ? -1 : 1, w = [t.n[0] * y * (1 - t.lf), t.n[1] * y * (1 - t.lf) + t.lf, t.n[2] * y * (1 - t.lf)], q = Math.hypot(w[0], w[1], w[2]); t.n = w.map((x) => x / q); }
    M.nrm.set(t.lf ? t.n.map((x) => x * 2) : t.n, i * 3); M.col.set(t.c, i * 4); M.th[i] = t.th;
    const uv = facetUV(t.n), Q = t.p.map(uv), cut = [];
    for (let k = 0; k < 3; k++) if (edges.get(ek[P.vt[i]][k]) === 1) {
      const a = Q[k], b = Q[(k + 1) % 3], c = Q[(k + 2) % 3], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue;
      let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; if ((c[0] - a[0]) * nx + (c[1] - a[1]) * ny < 0) { nx = -nx; ny = -ny; }
      cut.push([l, nx, ny, nx * a[0] + ny * a[1]]);
    }
    cut.sort((a, b) => b[0] - a[0]);
    if (cut[0]) M.e0.set(cut[0].slice(1), i * 3); if (cut[1]) M.e1.set(cut[1].slice(1), i * 3);
  }
  M.bounds = { min, max };
  return M;
}
const K = { builder, build, lin: WB.colour ? WB.colour.lin : null };

// ================================================================== shaders
const PLANT_VS = `
#include <frame>
#include <textures>
#include <florawind>
#include <floratrail>
#ifndef SHADOW
#include <lighting>
#include <fog>
#endif
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;    // the facet's normal: ONE vertex of each facet is lit (flat, provoking), the others only place corners
layout(location=2) in vec4 aCol;    // rgb: a colour, or the weights of three papers (dark, main, light) · a: shade in the crease at this corner
layout(location=4) in vec4 iA;      // x y z rot
layout(location=5) in vec4 iB;      // scale · paper set + value jitter · shape seed · the place's paper (24 bit)
layout(location=6) in vec3 aE0;     // cut edges of the facet, lines in its own plane (wbPaperUV): normal, offset
layout(location=7) in vec3 aE1;
layout(location=9) in vec4 aExt;    // sway weight, phase, paper (0 own · 1 the individual's set · 2 the place's · 3 falling piece · −1 not lit), glow
layout(location=11) in float aThin; // 0 card … 0.5 one thin sheet
layout(location=12) in vec4 aClump; // the piece the facet belongs to: middle or hinge, radius (0 none)
uniform vec4 uKind;                 // sway m at weight 1, Hz, rocking of a piece (rad), answer to the traveller
uniform vec4 uShake[2];             // [touch] the tree she brushed: xz, s since, strength (0 none) · the way it was pushed xz
uniform vec4 uShape;                // per-instance jitter: width, height, lean · w the cut edge (m)
uniform vec3 uPaper[24];            // 8 sets of dark, main, light
#ifndef SHADOW
flat out vec3 vLit; flat out vec3 vPale; flat out vec3 vFogI; flat out vec3 vNo; flat out vec3 vE0; flat out vec3 vE1; flat out float vS;
centroid out vec4 vObj;             // place in the plant's own metres, crease shade
#endif
vec3 wbUn24(float f) { vec3 c = vec3(floor(f / 65536.0), mod(floor(f / 256.0), 256.0), mod(f, 256.0)) / 255.0; return c * c; }
void main() {
  float hj = iB.z, s = iB.x, c = cos(iA.w), sn = sin(iA.w), mat = aExt.z;
  float jx = 1.0 + uShape.x * (fract(hj * 7.13) - 0.5) * 2.0, jy = 1.0 + uShape.y * (fract(hj * 3.77) - 0.5) * 2.0;
  float la = hj * 18.85, lk = uShape.z * fract(hj * 5.31);
  vec2 lean = vec2(cos(la), sin(la)) * lk;
  vec3 p = aPos * s, q = aClump.xyz * s;
  p.xz *= jx; p.y *= jy; p.xz += lean * p.y; q.xz *= jx; q.y *= jy; q.xz += lean * q.y;
  p = vec3(c * p.x + sn * p.z, p.y, -sn * p.x + c * p.z); q = vec3(c * q.x + sn * q.z, q.y, -sn * q.x + c * q.z);
  vec3 n0 = vec3(aNrm.x / jx, aNrm.y / jy, aNrm.z / jx);
  vec3 n = vec3(c * n0.x + sn * n0.z, n0.y, -sn * n0.x + c * n0.z);
  bool lifted = dot(aNrm, aNrm) > 2.25;   // length 2 = lit with the sheet it stands on
  float nl2 = dot(n, n); n = nl2 > 1e-12 ? n * inversesqrt(nl2) : vec3(0.0, 1.0, 0.0);
  float cr = aClump.w * s, sw = aExt.x, tm = uTime.x;
  if (uPop.w != 0.0) { float pr = fract(hj * 5.17); p = wbPage(p, iA.xyz, pr); q = wbPage(q, iA.xyz, pr); } // [orch] 8 the page
  vec3 wp = iA.xyz + p, Cw = iA.xyz + q;
  if (sw > 0.0 || cr > 0.0) {
    vec2 wd = uWind.xy, wq = vec2(-wd.y, wd.x); float ws = uWind.z, f = uKind.y * 6.2831;
    float gust = wbGust(iA.xz), ph0 = dot(iA.xz, wd) * 0.045 + fract(iA.x * 0.173 + iA.z * 0.311) * 1.3, ph = ph0 + aExt.y * 6.2831;
    vec2 mv = wd * ws * (0.3 + 1.2 * gust) + (wd * sin(tm * f + ph0) * 0.3 + wq * cos(tm * f * 0.73 + ph0 * 1.7) * 0.18) * ws * (0.4 + gust);
    vec3 tr = wbTrail(iA.xyz);
    vec2 d = mv * uKind.x * s * sw + tr.xy * uKind.w * sw * s;
    float shk = uShake[0].w > 0.0 && abs(iA.x - uShake[0].x) + abs(iA.z - uShake[0].y) < 0.3 ? uShake[0].w * exp(-uShake[0].z * 1.5) : 0.0;   // [touch] a crown she flew through shivers
    if (shk > 0.0) d += uShake[1].xy * (shk * sin(uShake[0].z * 7.5) * 0.55 * sw * s);
    if (cr > 0.0) {   // a piece of paper turns at its hinge: quick small nods, more in a gust, a wave through the crown
      float a = uKind.z * (0.25 + 1.3 * gust) * (0.4 + ws) * (sin(tm * (4.2 + 2.6 * aExt.y) + ph * 2.0 + dot(Cw.xz, wd) * 0.6) + 0.45 * sin(tm * 9.7 + ph * 5.0)) + tr.z * 0.25 * sin(tm * 12.0 + ph * 3.0) + shk * 0.5 * sin(uShake[0].z * 21.0 + ph * 3.0);
      vec3 o = wp - Cw, ax = vec3(wq.x, 0.35 * sin(ph * 7.0), wq.y);
#ifndef SHADOW
      vec3 eC = Cw - uCamPos.xyz, eP = uPlayer.xyz - uCamPos.xyz; float l2 = max(dot(eP, eP), 1e-3), uP = dot(eC, eP) / l2, r1 = max(cr, 0.45);
      o *= smoothstep(0.35, 1.15, length(eC) / r1);   // a piece right at the lens folds away
      if (l2 < 225.0) o *= mix(1.0, smoothstep(0.3, 1.0, length(eC - eP * uP) / r1), smoothstep(0.0, 0.12, uP) * (1.0 - smoothstep(0.75, 0.95, uP)));   // [near] and one that would hide the traveller
#endif
      wp = Cw + o + cross(ax, o) * a;
      wp.y -= dot(d, d) * 0.5 / max(q.y, 0.6);
    } else {
      d += (wd * sin(tm * 6.1 + ph * 3.0) + wq * cos(tm * 7.3 + ph * 2.0)) * uKind.z * sw * s * (0.25 + gust) * (0.4 + ws);
      wp.y -= dot(d, d) * 0.5 / max(p.y, 0.6);
    }
    wp.xz += d; Cw.xz += d;
    if (mat > 2.5 || mat < -1.5) {  // a cut piece lets go in the crown and see-saws to the ground
      float T = 8.0 + 5.0 * fract(aExt.y * 3.7), u = fract(tm / T + aExt.y * 5.3 + hj * 3.1), w = u * T * 2.4 + ph;
      vec2 e = vec2(cos(ph * 5.0), sin(ph * 5.0)); vec3 o = iA.xyz + p - (iA.xyz + q), ax2 = vec3(-e.y, 0.0, e.x);
      float a2 = 0.9 * cos(w), ca = cos(a2), sa = sin(a2);
      o = o * ca + cross(ax2, o) * sa + ax2 * dot(ax2, o) * (1.0 - ca);
      wp = iA.xyz + vec3(q.x, q.y * (1.0 - u) + 0.05, q.z) + o * smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.95, 1.0, u));
      wp.xz += e * sin(w) * 0.55 + wd * ws * (0.6 + gust) * 2.2 * u; wp.y -= abs(sin(w)) * 0.16; Cw = wp;
      n = n * ca + cross(ax2, n) * sa + ax2 * dot(ax2, n) * (1.0 - ca);
    }
  }
#ifndef SHADOW
  vLit = vPale = vFogI = vec3(0.0); vNo = aNrm * (lifted ? 0.5 : 1.0); vE0 = aE0; vE1 = aE1; vS = s; vObj = vec4(aPos, aCol.a);
  if (mat > -0.5) {
    vec3 alb = aCol.rgb;
    if (mat > 0.5) {
      vec3 d3, m3, l3;
      if (mat > 1.5 && mat < 2.5) { m3 = wbUn24(iB.w); float gy = dot(m3, vec3(0.3333)); d3 = mix(m3, m3 * m3 / max(gy, 0.02), 0.5) * 0.6; l3 = mix(m3, vec3(0.93, 0.92, 0.89), 0.42); }
      else { int k = int(iB.y) * 3; d3 = uPaper[k]; m3 = uPaper[k + 1]; l3 = uPaper[k + 2]; }
      alb = d3 * aCol.r + m3 * aCol.g + l3 * aCol.b;
    }
    alb = clamp(alb * (0.95 + 0.1 * fract(iB.y)), 0.0, 0.94);
    vec3 E = uCamPos.xyz - wp, Ps = wp;
    if (!lifted && dot(n, E) < 0.0) n = -n;   // a sheet has two faces
    if (cr > 0.0) Ps = Cw + uKeyDir.xyz * (0.8 * cr * jx - 0.9) + (wp - Cw) * 0.35;   // the piece takes the shadow as one
    if (lifted) { Ps.y += 1.2; if (dot(n.xz, uKeyDir.xz) < 0.0) n.xz = -n.xz; }   // rows in a paddy are lit like the open field, and from either side
    vec3 c3 = wbShadePaper(alb * 0.97 + 0.008, n, Ps, 1.0, aThin, alb * (max(aExt.w, 0.0) * wbGlowGain()));
    if (aExt.w < 0.0) c3 = mix(c3, alb * (0.5 * wbWhite()), min(-aExt.w, 1.0) * wbNight());   // a dyed sheet keeps its own colour by night
    const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
    vec3 pale = mix(alb, vec3(0.92, 0.90, 0.86), 0.6) * (dot(c3, LW) / max(dot(alb, LW), 0.02));
    vFogI = wbFog(vec3(0.0), wp); vec3 fk = wbFog(vec3(1.0), wp) - vFogI;
    vLit = c3 * fk; vPale = pale * fk;
  }
#endif
  gl_Position = uPassViewProj * vec4(wp, 1.0);
}`;

const PLANT_FS = `
#include <paper>
#ifndef SHADOW
flat in vec3 vLit; flat in vec3 vPale; flat in vec3 vFogI; flat in vec3 vNo; flat in vec3 vE0; flat in vec3 vE1; flat in float vS;
centroid in vec4 vObj;
uniform vec4 uShape;                 // w: how wide the pale cut edge is, m
#endif
out vec4 oColor;
/** Radiance written to the HDR target is finite, ≥ 0 and bounded, by comparison (a NaN compares false). */
vec3 wbSafe(vec3 c) { return vec3(c.x > 0.0 ? min(c.x, 64.0) : 0.0, c.y > 0.0 ? min(c.y, 64.0) : 0.0, c.z > 0.0 ? min(c.z, 64.0) : 0.0); }
void main() {
#ifdef SHADOW
  oColor = vec4(0.0);
#else
  vec2 uv = wbPaperUV(vObj.xyz, vNo) * vS;
  // the cut edge: a pale line where the sheet ends
  float e = min(dot(vE0.xy, uv) - vE0.z * vS, dot(vE1.xy, uv) - vE1.z * vS), fw = length(vec2(dFdx(e), dFdy(e))) + 1e-5, w = uShape.w;
  float k = (1.0 - smoothstep(w - 0.5 * fw, w + 0.5 * fw, e)) * (1.0 - smoothstep(w * 1.2, w * 4.5, fw));
  vec3 t = wbSheet(uv + vNo.xz * 1.7);
  float m = (1.0 + (t.x - 0.5) * 0.3 + t.y * 0.07) * (1.0 + (t.z - 0.5) * 0.24);
  oColor = vec4(wbSafe(mix(wbSafe(vLit) * (m * clamp(vObj.w, 0.0, 1.0)), wbSafe(vPale), k * 0.8) + wbSafe(vFogI)), 1.0);
#endif
}`;

// the fringe: a strip of card, its upper part cut into blades and bent forward; flat facets, one lit vertex each
const GRASS_VS = `
#include <frame>
#include <textures>
#include <noise>
#include <florawind>
#include <floratrail>
#include <lighting>
#include <fog>
layout(location=0) in vec4 aPos;   // blade · node 0 foot, 1 top of the uncut band, 2 the bend, 3 tip · side −1 / 1 · facet 0 not lit, 1 band, 2 blade, 3 tip
layout(location=4) in vec4 iA;     // x y z heading
layout(location=5) in vec4 iB;     // height, rank, curvature 1/m, length
layout(location=6) in vec4 iC;     // body paper, tip paper (24 bit), slope along the strip, seed
uniform vec4 uGrass;               // full-density distance, end distance, blades on a strip (this level), 1 = without a band
flat out vec3 vC;
vec3 wbUn24(float f) { vec3 c = vec3(floor(f / 65536.0), mod(floor(f / 256.0), 256.0), mod(f, 256.0)) / 255.0; return c * c; }
vec3 arcAt(float t, float k) { float a = k * t; return abs(k) > 0.02 ? vec3(sin(a) / k, (1.0 - cos(a)) / k, a) : vec3(t, 0.5 * k * t * t, a); }
void main() {
  float d = length(iA.xyz - uCamPos.xyz), n = uGrass.z, nd = aPos.y, sd = aPos.z, fc = aPos.w;
  float dens = 1.0 - smoothstep(uGrass.x, uGrass.y, d);
  float keep = clamp((dens - iB.y) / 0.12 + 0.15, 0.0, 1.0);
  vC = vec3(0.0);
  vec3 pg = wbPageNod(iA.xyz, iC.w); keep *= pg.z; // [orch] 8 the page
  if (keep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 h3 = wbHash33(vec3(iC.w * 91.0, aPos.x, 3.0));
  float L = iB.w * (0.8 + 0.2 * keep), H = iB.x * keep, uc = (aPos.x + 0.5) / n - 0.5, hw = 0.5 / n * (nd < 1.5 ? 1.0 : nd < 2.5 ? 0.66 : 0.0);
  if (nd > 1.5) uc += (h3.z - 0.5) * 0.45 / n;                  // blades do not stand like a fence
  vec2 T0 = vec2(cos(iA.w), sin(iA.w)), N0 = vec2(-T0.y, T0.x);
  vec3 qc = arcAt(uc * L, iB.z), qs = arcAt((uc + sd * hw) * L, iB.z);
  float ca = cos(qc.z), sa = sin(qc.z);
  vec2 al = T0 * ca + N0 * sa, fw = -T0 * sa + N0 * ca;       // along the strip and forward, at this blade
  vec3 A3 = vec3(al.x, iC.z, al.y), up = vec3(0.0, 1.0, 0.0);
  vec2 gm = T0 * qc.x + N0 * qc.y, ge = T0 * qs.x + N0 * qs.y;
  float gust = wbGust(iA.xz + gm), ws = uWind.z, tm = uTime.x; vec2 wd = uWind.xy;
  vec3 tr = wbTrail(iA.xyz + vec3(gm.x, 0.0, gm.y));
  vec2 D = fw * (0.4 + 0.65 * h3.x) + al * ((h3.z - 0.5) * 0.9 + uc * 0.95) + wd * ws * (0.15 + 0.95 * gust) + tr.xy * 1.6 + pg.xy * 1.6;
  D += wd * sin(tm * (5.0 + 2.5 * h3.z) + h3.x * 6.2831 + dot(iA.xz + gm, wd) * 0.5) * 0.14 * (0.25 + gust) * (0.4 + ws);   // quick small nods
  float ph = min(length(D), 1.45); vec2 F2 = D / max(length(D), 1e-3);
  float tooth = 0.6 + 0.7 * h3.y, hb = uGrass.w > 0.5 ? 0.0 : H * 0.2, l1 = H * 0.44 * tooth, l2 = H * 0.5 * tooth;
  vec3 d0 = normalize(vec3(fw.x * 0.14, 1.0, fw.y * 0.14)), d1 = vec3(F2.x * sin(ph * 0.5), cos(ph * 0.5), F2.y * sin(ph * 0.5)), d2 = vec3(F2.x * sin(ph), cos(ph), F2.y * sin(ph));
  vec3 R = vec3(iA.x, iA.y - 0.05, iA.z), P;
  if (nd < 1.5) P = R + vec3(ge.x, iC.z * (uc + sd * hw) * L, ge.y) + d0 * (nd < 0.5 ? 0.0 : hb);
  else P = R + vec3(gm.x, iC.z * uc * L, gm.y) + A3 * (sd * hw * L) + d0 * hb + d1 * l1 + (nd < 2.5 ? vec3(0.0) : d2 * l2);
  if (fc > 0.5) {
    vec3 fn = cross(A3, fc < 1.5 ? d0 : fc < 2.5 ? d1 : d2); fn = normalize(fn);
    if (dot(fn, uCamPos.xyz - P) < 0.0) fn = -fn;
    vec3 body = wbUn24(iC.x), tip = wbUn24(iC.y), alb = fc < 1.5 ? body * 0.88 : mix(body, tip, fc < 2.5 ? 0.3 : 0.8);
    alb *= 0.95 + 0.1 * mod(aPos.x, 2.0); alb = min(alb * (1.0 + 0.6 * wbNight() * (1.0 - smoothstep(480.0, 640.0, length(iA.xz - vec2(-1500.0, -250.0))))) * (1.0 - 0.4 * wbNight() * (1.0 - smoothstep(420.0, 560.0, length(iA.xz - vec2(950.0, -820.0))))), 0.92);   // [near] with the ridge's lighter and the terraces' deeper night papers (terrain-paper.js)
    if (dot(fn, uKeyDir.xyz) < 0.0) fn = -fn;                               // thin card: light comes through, a back-lit blade glows
    fn = normalize(mix(fn, up, 0.5 + 0.35 * smoothstep(30.0, 90.0, d)));   // lit with the sheet it stands on: its folds only tint it
    vec3 c = wbShadePaper(alb * 0.97 + 0.008, fn, vec3(iA.x + gm.x, P.y, iA.z + gm.y), fc < 1.5 ? 0.85 : 1.0, 0.4, vec3(0.0));
    c = wbFog(c, P);
    vC = vec3(c.x > 0.0 ? min(c.x, 64.0) : 0.0, c.y > 0.0 ? min(c.y, 64.0) : 0.0, c.z > 0.0 ? min(c.z, 64.0) : 0.0);
  }
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const GRASS_FS = `
flat in vec3 vC;
out vec4 oColor;
void main() { oColor = vec4(vC, 1.0); }`;

// ================================================================== runtime state
const rt = {
  g: null, ready: false, pvFirst: false, pv: null,
  kinds: Object.create(null),       // kind → {spec, ready, nearV, midV, farV, farList}
  buildQ: [],
  ftiles: new Map(), gtiles: new Map(), gq: [], fq: [], farr: [], garr: [], karr: [],
  lastScan: { x: 1e9, z: 1e9, t: -1 }, bald: false, fr: 0, bornAt: -99,
  grass: null,
  trail: new Float32Array(96), trailInfo: new Float32Array(4), trailBox: new Float32Array(4),
  hist: new Float32Array(48 * 4), histN: 0, histHead: 0, histT: -1e9,
  stat: { msGrass: 0, msPlants: 0, msBuild: 0, strips: 0, plants: 0, far: 0, ftiles: 0, gtiles: 0, draws: 0, tris: 0, sdraws: 0, stris: 0, grassTris: 0 },
};
function queueKind(kind) {
  const old = rt.kinds[kind];
  if (old) disposeKind(old);
  rt.kinds[kind] = { spec: specs[kind], ready: false };
  rt.karr = Object.keys(rt.kinds).map((k) => rt.kinds[k]);
  if (!rt.buildQ.includes(kind)) rt.buildQ.push(kind);
}
function disposeKind(k) {
  k.bs = null;
  for (const key of ['nearV', 'midV', 'farV']) if (k[key]) { for (const S of k[key]) { for (const m of S.mesh) if (m) m.dispose(); S.I.dispose(); } k[key] = null; }
}
const PLANT_LAYOUT = [{ loc: 4, size: 4 }, { loc: 5, size: 4 }];
function addVertexAttr(g, M, loc, data, size) {
  const gl = g.gl, b = gl.createBuffer();
  gl.bindVertexArray(M.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(loc, 0);
  gl.bindVertexArray(null);
  M.bufs['x' + loc] = b;
}
/** The instances of one individual in one distance band and the meshes they are drawn with: S.mesh[lod] (near band: 0 own, 1 and 2 as casters). */
function band(g, mds, cap) {
  const I = g.instances(PLANT_LAYOUT, cap);
  const mesh = mds.map((md) => {
    if (!md) return null;
    const M = g.mesh(md, { instances: I });
    addVertexAttr(g, M, 6, md.e0, 3); addVertexAttr(g, M, 7, md.e1, 3); addVertexAttr(g, M, 9, md.ext, 4); addVertexAttr(g, M, 11, md.th, 1); addVertexAttr(g, M, 12, md.cl, 4);
    return M;
  });
  return { mesh, I, cap, n: 0, stage: new Float32Array(cap * 8), stage2: new Float32Array(cap * 8), dist: new Float32Array(cap), n0: 0, n1: 0, n2: 0 };
}
/** More room (doubled): only when a wood turns out larger than any before. */
function grow(S) {
  const gl = rt.g.gl, cap = S.cap * 2, st = new Float32Array(cap * 8), di = new Float32Array(cap);
  st.set(S.stage); di.set(S.dist); S.stage = st; S.stage2 = new Float32Array(cap * 8); S.dist = di; S.cap = S.I.max = cap;
  gl.bindBuffer(gl.ARRAY_BUFFER, S.I.buf); gl.bufferData(gl.ARRAY_BUFFER, cap * 32, gl.DYNAMIC_DRAW);
}
/** Build one kind step by step inside the per-frame budget: one individual in one LOD per step, then the GPU meshes, one individual per step. */
function buildKind(kind) {
  const k = rt.kinds[kind]; if (!k) return true;
  const spec = k.spec, g = rt.g, t0 = performance.now(), nL = spec.cat === 'tree' ? 3 : spec.lods || 2;
  const B = k.bs || (k.bs = { v: 0, lod: 0, md: [], i: 0, ms: 0, worst: 0, nv: [], mv: [], fv: [] });
  while (B.v < spec.variants) {
    const b = builder(kind, B.v, B.lod);
    spec.build(b, B.v, B.lod);
    (B.md[B.v] || (B.md[B.v] = []))[B.lod] = build(b);
    if (++B.lod >= nL) { B.lod = 0; B.v++; }
    if (performance.now() - t0 > 1.5) return note(kind, B, t0);
  }
  while (B.i < spec.variants) {
    const v = B.i++, m = B.md[v], tree = spec.cat === 'tree', c = spec.cap || (tree ? 64 : 256);
    B.nv[v] = band(g, tree ? [m[0], spec.shadow ? m[1] : null, spec.shadow ? m[2] : null] : [m[0], spec.shadow && m[1] ? m[1] : null, null], c);
    if (nL > 1) B.mv[v] = band(g, [null, m[1], tree && spec.shadow ? m[2] : null], c);
    if (tree) B.fv[v] = band(g, [null, null, m[2]], c * 2);
    if (B.i < spec.variants && performance.now() - t0 > 1.5) return note(kind, B, t0);
  }
  k.nearV = B.nv; k.midV = nL > 1 ? B.mv : null; k.farV = spec.cat === 'tree' ? B.fv : null;
  k.tris = B.md.map((m) => m.map((q) => q.tris)); k.verts = B.md.map((m) => m.map((q) => q.pos.length / 3));
  const near = B.md.map((m) => m[0]);
  k.height = Math.max(...near.map((m) => m.bounds.max[1]));
  k.radius = Math.max(...near.map((m) => Math.max(-m.bounds.min[0], m.bounds.max[0], -m.bounds.min[2], m.bounds.max[2])));
  if (spec.cat === 'tree') k.farList = B.md.map((m) => { const b = m[2].bounds, y0 = b.min[1] + (b.max[1] - b.min[1]) * 0.3; return { rx: (b.max[0] - b.min[0] + b.max[2] - b.min[2]) * 0.22, ry: (b.max[1] - y0) * 0.5, cy: (b.max[1] + y0) * 0.5 }; });   // the crown map of the light (light-skyvis.js)
  k.wind = new Float32Array([spec.wind.amp, spec.wind.freq, spec.wind.rock, spec.wind.trail]);
  k.shape = new Float32Array([spec.shape[0], spec.shape[1], spec.shape[2], spec.edge || (spec.cat === 'tree' ? 0.026 : 0.007)]);
  note(kind, B, t0); k.ready = true; k.bs = null;
  return true;
}
function note(kind, B, t0) { const dt = performance.now() - t0; B.ms += dt; B.worst = Math.max(B.worst, dt); (rt.buildMs || (rt.buildMs = {}))[kind] = [Math.round(B.ms), +B.worst.toFixed(1)]; return false; }
/** Shape seed of an instance (0..1) from its hash: the same in every LOD. */
const jseed = (h) => (h * 13.7) % 1;

// ================================================================== streaming: flora tiles (instances from W.flora)
function tileKey(isl, ix, iz) { return isl.id + '|' + ix + '|' + iz; }
const LOD_NEAR = [22, 36, 52, 80], LOD_MID = [80, 130, 200, 320], LOD_FAR = [900, 1200, 1700, 2200], LOD_GRASS = [80, 130, 190, 240];   // m, by tier
const _lod = [];
function lodDists(q) {
  const i = q.index | 0;
  return _lod[i] || (_lod[i] = { near: LOD_NEAR[i], mid: LOD_MID[i], far: LOD_FAR[i], grass: LOD_GRASS[i], band: 8, thin: Math.min(1, q.floraDensity * 1.4) });
}
const _isl = [];
function scanTiles(frame) {
  const W = WB.world, ex = frame.eye[0], ez = frame.eye[2], L = lodDists(frame.q);
  const R = L.far + TILE, RG = L.grass + TILE * 0.75;
  _isl.length = 0; W.islandsNear(ex, ez, R + 400, _isl);
  for (const isl of _isl) {
    const b = isl.bounds;
    const ix0 = Math.floor(b.minX / TILE), ix1 = Math.floor(b.maxX / TILE), iz0 = Math.floor(b.minZ / TILE), iz1 = Math.floor(b.maxZ / TILE);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const x0 = ix * TILE, z0 = iz * TILE;
      const dx = Math.max(x0 - ex, 0, ex - x0 - TILE), dz = Math.max(z0 - ez, 0, ez - z0 - TILE), d = Math.hypot(dx, dz);
      const key = tileKey(isl, ix, iz);
      if (d < R && !rt.ftiles.has(key)) { const t = { key, isl, ix, iz, x0, z0, ready: false, d }; rt.ftiles.set(key, t); rt.fq.push(t); }
      if (d < RG && !rt.gtiles.has(key)) { const t = { key, isl, ix, iz, x0, z0, ready: false, d, job: null }; rt.gtiles.set(key, t); rt.gq.push(t); }
    }
  }
  // evict with hysteresis
  for (const [key, t] of rt.ftiles) { if (tileDist(t, ex, ez) > R * 1.15 + TILE) { rt.ftiles.delete(key); } }
  for (const [key, t] of rt.gtiles) { if (tileDist(t, ex, ez) > RG * 1.2 + TILE) { rt.gtiles.delete(key); } }
  rt.farr = Array.from(rt.ftiles.values()); rt.garr = Array.from(rt.gtiles.values());
  if (rt.showcase) rt.farr.push(rt.showcase);
  for (const t of rt.fq) t.d = tileDist(t, ex, ez);
  // [ground] lawns: what lies on her way first (her way = the way since the last scan)
  const mx = ex - rt.lastScan.x, mz = ez - rt.lastScan.z, ml = rt.lastScan.t < 0 ? 0 : Math.hypot(mx, mz), mk = ml > 6 && ml < 60 ? 0.5 / ml : 0; rt.bald = false;
  for (const t of rt.gq) { const d = tileDist(t, ex, ez); if (d < 80) rt.bald = true; t.d = d - MA.clamp(((t.x0 + TILE / 2 - ex) * mx + (t.z0 + TILE / 2 - ez) * mz) * mk, -60, 60); }
  rt.fq.sort((a, b) => a.d - b.d); rt.gq.sort((a, b) => a.d - b.d);
}
function tileDist(t, ex, ez) {
  const T = t.size || TILE, dx = Math.max(t.x0 - ex, 0, ex - t.x0 - T), dz = Math.max(t.z0 - ez, 0, ez - t.z0 - T);
  return Math.hypot(dx, dz);
}
const _ctr = {}, _wx = { wind: { x: 0, z: 0 } };
const IST = 8;   // floats per plant instance in a tile group: x y z rot s tint hash variant
/** [foliage] round 6d — the site of every tree of a tile, from the world: how many trees stand within 8 m (a stand or
    the open), whether it stands on a ridge or the island's rim (convex ground, wind), and the wind there. Then each tree
    of a family kind (spec.byClass) gets its class — age from its world scale and hash, site from the ground — and an
    individual of that class by hash, stepping on while a tree of the same kind within 11 m already has it. */
function siteVariants(t, list) {
  const W = WB.world, isl = t.isl, n = list.length, out = new Int16Array(n).fill(-1);
  const tr = [];
  for (let i = 0; i < n; i++) { const sp = specs[list[i].kind]; if (sp && sp.cat === 'tree') tr.push(i); }
  for (let ii = 0; ii < tr.length; ii++) {
    const i = tr[ii], e = list[i], sp = specs[e.kind];
    if (e.v !== undefined) { out[i] = Math.min(sp.variants - 1, e.v | 0); continue; }
    if (!sp.byClass && !sp.edgeLean) continue;
    const h = e.h !== undefined ? e.h : MA.hash2(Math.round(e.x * 10), Math.round(e.z * 10), 77), h2 = (h * 91.7) % 1, h3 = (h * 37.3) % 1;
    let nb = 0, sx = 0, sz = 0, ns = 0;
    for (const j of tr) { if (j === i) continue; const dx = list[j].x - e.x, dz = list[j].z - e.z; if (dx * dx + dz * dz < 64) { nb++; if (list[j].kind === e.kind) { sx += dx; sz += dz; ns++; } } }
    const lx = e.x - t.x0, lz = e.z - t.z0, TS = t.size || TILE;
    // [foliage] 7a: a grove's edge culms lean out to the light — kinds with spec.edgeLean whose same-kind neighbours (8 m) sit
    // to one side by > 2.2 m on average turn their bend (+x) away from them; not at a tile seam (half the grove is unseen)
    if (sp.edgeLean && ns >= 3 && (t.showcase || Math.min(lx, lz, TS - lx, TS - lz) >= 8)) { const mx = sx / ns, mz = sz / ns; if (mx * mx + mz * mz > 4.8) e._rot = Math.atan2(mz, -mx) + (h3 - 0.5) * 0.5; }
    if (!sp.byClass) continue;
    if (!t.showcase && Math.min(lx, lz, TS - lx, TS - lz) < 8) nb *= 1.6;   // half its neighbourhood lies in the next tile
    let ridge = false, rim = false;
    if (isl && W && W.sampleFast) {
      const c = W.sampleFast(isl, e.x, e.z, _ctr); rim = c.m > -1e8 && c.m < 7;
      let s = 0, k = 0;
      for (let q = 0; q < 4; q++) { const a = q * 1.5708 + 0.4, o = W.sampleFast(isl, e.x + Math.cos(a) * 11, e.z + Math.sin(a) * 11, _ctr); if (o.m > -1e8) { s += o.top; k++; } }
      ridge = k >= 3 && e.y - s / k > 1.4;
    }
    let cls;
    if (h2 < 0.03 && e.s > 0.9) cls = 'giant';
    else if (h2 < 0.055 && !sp.noSnag && nb <= 2) cls = 'snag';   // [foliage] 7a: a dead tree only among conifers and never inside a stand (a pale candelabra in the middle of the wood)
    else if ((ridge || rim) && h3 < 0.8) cls = 'ridge';
    else if (e.s < 0.86 && h3 < 0.7) cls = h3 < 0.32 ? 'sapling' : 'pole';
    else if (nb >= 3) cls = h3 < 0.12 ? 'fork' : 'stand';
    else if (nb <= 1) cls = h3 < 0.18 ? 'fork' : 'open';
    else cls = h3 < 0.3 ? 'pole' : h3 < 0.65 ? 'open' : 'stand';   // the edge of a wood: young trees, open-grown ones
    const C = sp.byClass[cls] || sp.byClass.stand || sp.byClass.open || [0];
    let k = Math.floor(((h * 7.31) % 1) * C.length), v = C[k];
    for (let tries = 0; tries < C.length; tries++) {
      v = C[(k + tries) % C.length];
      let clash = false;
      for (let jj = 0; jj < ii; jj++) { const j = tr[jj], f = list[j]; if (f.kind !== e.kind || out[j] !== v) continue; const dx = f.x - e.x, dz = f.z - e.z; if (dx * dx + dz * dz < 121) { clash = true; break; } }
      if (!clash) break;
    }
    out[i] = v;
    // ridge trees and kinds with spec.windRot turn their local +x downwind (the wind-shaped crown streams to the lee)
    if ((cls === 'ridge' || sp.windRot) && W && W.weatherAt) {
      W.weatherAt(e.x, e.y, e.z, _wx);
      const wl = Math.hypot(_wx.wind.x, _wx.wind.z);
      if (wl > 1e-3) e._rot = Math.atan2(-_wx.wind.z, _wx.wind.x) + (h3 - 0.5) * (sp.windRot || 0.5);
    }
  }
  return out;
}
/** Which set of papers an individual is cut from: spec.pick 'hash' (each its own) · 'drift' (neighbours share: drifts of one colour, spec.driftM apart) · 'field' (by its
    height: a paddy is one colour); spec.sets[region]: the few sets a place uses. */
function paperOf(sp, e, h, region) {
  const S = sp.sets && sp.sets[region], n = S ? S.length : sp.nTone, at = (u) => { const i = Math.min(n - 1, Math.floor(u * n)); return S ? S[i] : i; };
  if (n < 2) return S ? S[0] : 0;
  if (sp.pick === 'field') return at(MA.hash2(Math.round(e.y * 8), 5, 311));
  if (sp.pick === 'drift' && e.tint === undefined) { const w = sp.driftM || 14; return at(MA.clamp(0.5 + 0.62 * MA.noise2(e.x / w, e.z / w, 71) + 0.3 * MA.noise2(e.x / w * 2.7, e.z / w * 2.7, 72) + (h - 0.5) * (sp.driftMix === undefined ? 0.3 : sp.driftMix), 0, 0.999)); }
  return at(((e.tint === undefined ? h : e.tint) * 5.17 + 0.13) % 1);
}
const _pc = [0, 0, 0], hashAt = (e) => (e.h !== undefined ? e.h : MA.hash2(Math.round(e.x * 10), Math.round(e.z * 10), 77));   // e.h: gallery override
/** What a plant has lying round its foot: spec.company [{kind, n, r0, r1 (m × size), same (cut from the plant's own set of papers)}] — fallen leaves, moss. Only drawn; the world does not know of them. */
function company(t, list) {
  const W = WB.world; let out = list;
  for (const e of list) {
    const sp = specs[e.kind], C = sp && sp.company; if (!C) continue;
    const sd = (hq(Math.round(e.x * 10), Math.round(e.z * 10), 31) * 1048576) | 0;
    for (const c of C) {
      if (!specs[c.kind]) continue;
      const n = Math.round(c.n * Math.min(1.5, e.s) * (0.6 + 0.8 * hq(sd, 1, 30))), paper = c.same ? paperOf(sp, e, hashAt(e), t.isl.region) : -1;
      for (let i = 0; i < n; i++) {
        const a = hq(sd, i, 32) * TAU, r = c.r0 + (c.r1 - c.r0) * Math.sqrt(hq(sd, i, 33)) * e.s, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, o = W.cover(t.isl, x, z, _cov);
        if (!(o.m > 0.6) || o.water > 0.02 || !(Math.abs(o.top - e.y) < 2.5)) continue;
        if (out === list) out = list.slice();
        out.push({ kind: c.kind, x, y: o.top, z, rot: hq(sd, i, 34) * TAU, s: 0.75 + 0.5 * hq(sd, i, 35), h: hq(sd, i, 36), paper });
      }
    }
  }
  return out;
}
/** [ground] A tile of plants is made in steps of well under a millisecond (a patch of the world's plants, their company, their builds, 24 plants at a time): never a whole tile in one frame of flight. */
const STRIPS = 12;
let until = Infinity;
function* makeFloraTile(t, given) {
  let list = given;
  if (!given) {
    list = []; const h = TILE / STRIPS, w = TILE / 4;
    for (let k = 0; k < STRIPS * 4; k++) { const j = k >> 2, i = k & 3; for (const e of WB.world.flora(t.isl, t.x0 + i * w, t.z0 + j * h, t.x0 + (i + 1) * w, t.z0 + (j + 1) * h)) list.push(e); yield; }
    list = company(t, list); yield;
  }
  const by = Object.create(null), vi = siteVariants(t, list); if (!given) yield;
  let yMin = Infinity, yMax = -Infinity;
  for (let i = 0; i < list.length; i++) {
    const e = list[i]; e._v = vi[i];
    (by[e.kind] || (by[e.kind] = [])).push(e);
    if (e.y < yMin) yMin = e.y; if (e.y > yMax) yMax = e.y;
  }
  t.groups = [];
  for (const kind in by) {
    const a = by[kind], arr = new Float32Array(a.length * IST), sp = specs[kind], ctr = sp && sp.contour && t.isl;
    const pc = sp && sp.place ? new Float32Array(a.length) : null;
    for (let i = 0; i < a.length; i++) {
      if (i % 6 === 5 && performance.now() > until) yield;
      const e = a[i], h = hashAt(e);
      let rot = e._rot !== undefined ? e._rot : e.rot;
      if (ctr) { // rows along the contour: local +x turned across the slope (gradient over ±3 m, once per tile)
        const W = WB.world, x = e.x, z = e.z;
        const hx = W.sampleFast(t.isl, x + 3, z, _ctr).top - W.sampleFast(t.isl, x - 3, z, _ctr).top;
        const hz = W.sampleFast(t.isl, x, z + 3, _ctr).top - W.sampleFast(t.isl, x, z - 3, _ctr).top;
        if (hx * hx + hz * hz > 1e-4) rot = Math.atan2(-hx, -hz);   // local +x → (cos rot, −sin rot) ⟂ (hx, hz)
        else rot = 0;
      }
      const v = e._v >= 0 ? e._v : e.v !== undefined ? e.v : sp ? sp.vtab[Math.min(63, Math.floor(h * 64))] : 0;
      let ey = e.y;
      if (t.isl && !given) { const tp = WB.world.sampleFast(t.isl, e.x, e.z, _ctr).top; if (Math.abs(tp - ey) < 0.35) ey += WB.fold.top(t.isl, e.x, e.z, tp) - tp; }   // rooted in the folded sheet
      if (pc) { WB.palette.paperAt(e.x, e.z, sp.place, _pc); pc[i] = pack24(_pc[0], _pc[1], _pc[2]); }
      arr.set([e.x, ey, e.z, rot, e.s, sp ? (e.paper >= 0 ? e.paper : paperOf(sp, e, h, t.isl && t.isl.region)) + 0.98 * ((h * 7.7) % 1) : 0, h, v], i * IST);
    }
    t.groups.push({ kind, arr, pc, n: a.length });
  }
  t.yMin = yMin; t.yMax = yMax; t.n = list.length;
  t.ready = true;
}
function buildFloraTile(t, given) { until = Infinity; const G = makeFloraTile(t, given); while (!G.next().done); }

// ================================================================== streaming: grass tiles (strips of fringe)
const _cov = {}, _smp = {}, _pa = [0, 0, 0], _pb = [0, 0, 0], _pt = [0, 0, 0];
const GROW = 48;  // [ground] frames a lawn made in flight takes to stand up
const GST = 12;   // floats per strip: iA (x y z heading) · iB (height rank curvature length) · iC (body tip slope seed)
/** Fast integer hash → [0,1) (render-side placement only). */
function hq(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x2545f491);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const ROW = 0.24;   // step of the row field: rows ≈ 2 m apart, following the contour lines and wandering on the flat
/** Strips stand in clumps — a long one, one to three shorter ones of other heights turned against it, before and behind — half of them along the contour lines,
    in drifts with open sheet between them (about half of a meadow), and in arcs round the feet of trees. */
function grassJob(t, q) {
  const W = WB.world, isl = t.isl, S2 = 2, N = TILE / S2 + 1, G = new Float32Array(N * N), H = new Float32Array(N * N);
  const cs = 1.35 / Math.sqrt(MA.clamp(q.floraDensity, 0.35, 1.2)), nc = Math.ceil(TILE / cs), job = { phase: 0, row: 0, col: 0, k: 0, ti: 0, trees: [], can: null };
  const put = [], cells = []; for (let c = 0; c < GSUB * GSUB; c++) cells.push([]);
  const grid = (F, x, z) => { const u = MA.clamp((x - t.x0) / S2, 0, N - 1.001), v = MA.clamp((z - t.z0) / S2, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + N] * (1 - a) + F[k + N + 1] * a) * b; };
  const field = (x, z) => grid(H, x, z) * 0.5 + 1.5 * MA.noise2(x * 0.042, z * 0.042, 91) + 0.4 * MA.noise2(x * 0.12, z * 0.12, 92);
  const okAt = (x, z) => { W.cover(isl, x, z, _cov); return _cov.m > 0.9 && !(_cov.path > 0.04) && !(_cov.water > 0.02) && _cov.grass + 0.7 * _cov.moss > 0.3; };
  const topAt = (x, z) => { W.sampleFast(isl, x, z, _smp); return WB.fold.top(isl, x, z, _smp.top); };
  function strip(x, z, head, kap, len, hgt, rank, seed, kin) {   // [near] kin: a small one of a clump
    if (!kin) for (const p of put) { const dx = p[0] - x, dz = p[1] - z; if (dx * dx + dz * dz < 2.3) return false; }
    const ax = Math.cos(head) * len * 0.42, az = Math.sin(head) * len * 0.42;
    if (!okAt(x, z) || !okAt(x + ax, z + az) || !okAt(x - ax, z - az)) return false;
    const y = topAt(x, z), y1 = topAt(x + ax, z + az), y0 = topAt(x - ax, z - az), sl = (y1 - y0) / (len * 0.84);
    if (!(Math.abs(sl) < 1.2)) return false;
    WB.palette.paperAt(x, z, 'a', _pa); WB.palette.paperAt(x, z, 'c', _pb); WB.palette.paperAt(x, z, 't', _pt);
    const k = hq(seed, 7, 3), mx = (a, b, u) => a + (b - a) * u, B = [0, 0, 0], T = [0, 0, 0];
    for (let c = 0; c < 3; c++) {   // three cuts: turf with light tips · a dark sheet with turf tips · a light one
      if (k < 0.5) { B[c] = mx(_pa[c], _pb[c], 0.5); T[c] = _pt[c]; } else if (k < 0.78) { B[c] = mx(_pa[c], _pb[c], 0.95); T[c] = mx(_pa[c], _pt[c], 0.5); } else { B[c] = mx(_pa[c], _pt[c], 0.25); T[c] = mx(_pt[c], 0.9, 0.3); }
    }
    if (!kin) put.push([x, z]);
    const cell = MA.clamp(Math.floor((z - t.z0) / GCELL), 0, GSUB - 1) * GSUB + MA.clamp(Math.floor((x - t.x0) / GCELL), 0, GSUB - 1);
    cells[cell].push([x, y, z, head, hgt, rank, kap, len, pack24(B[0], B[1], B[2]), pack24(T[0], T[1], T[2]), sl, hq(seed, 11, 5)]);
    return true;
  }
  job.step = (deadline) => {
    while (performance.now() < deadline) {
      if (job.phase === 0) { // cover and height on a 2 m grid
        for (let i = 0; i < N; i++) { const k = job.row * N + i; W.cover(isl, t.x0 + i * S2, t.z0 + job.row * S2, _cov); G[k] = _cov.m > 0.8 ? _cov.grass + 0.6 * _cov.moss : 0; H[k] = _cov.m > 0 ? _cov.top : 0; }
        if (++job.row >= N) { job.phase = 1; job.row = 0; }
      } else if (job.phase === 1) { // arcs round the feet of trees; the shade under a crown stays open
        if (job.k < 14) { const h = (TILE + 8) / 14; for (const e of W.flora(isl, t.x0 - 4, t.z0 - 4 + job.k * h, t.x0 + TILE + 4, t.z0 - 4 + (job.k + 1) * h)) job.trees.push(e); job.k++; continue; }   // [ground] in strips: a wood of 56 m was 5 ms at once
        const trees = job.trees, can = job.can || (job.can = new Float32Array(N * N));
        while (job.ti < trees.length) {
          if (performance.now() > deadline) return false;
          const e = trees[job.ti++], sp = specs[e.kind]; if (!sp || sp.cat !== 'tree') continue;
          const rc = (sp.canopy || 2.4) * e.s, lx = (e.x - t.x0) / S2, lz = (e.z - t.z0) / S2, r2 = rc / S2;
          for (let j = Math.max(0, Math.floor(lz - r2)); j <= Math.min(N - 1, Math.ceil(lz + r2)); j++) for (let i = Math.max(0, Math.floor(lx - r2)); i <= Math.min(N - 1, Math.ceil(lx + r2)); i++) { const d = Math.hypot(i - lx, j - lz); if (d < r2) can[j * N + i] += 1 - d / r2; }
          if (sp.noRing || e.x < t.x0 || e.z < t.z0 || e.x >= t.x0 + TILE || e.z >= t.z0 + TILE) continue;
          const sd = (hq(Math.round(e.x * 10), Math.round(e.z * 10), 21) * 1048576) | 0, r = 0.55 + 0.35 * e.s, k = hq(sd, 1, 1) < 0.62 ? 1 + Math.floor(hq(sd, 2, 1) * 2.6) : 0;
          for (let i = 0; i < k; i++) { const a = hq(sd, 3, 1) * TAU + i * 2.2 + hq(sd, i, 4) * 0.5, rr = r * (0.9 + 0.4 * hq(sd, i, 5)); strip(e.x + Math.cos(a) * rr, e.z + Math.sin(a) * rr, a - Math.PI / 2, -1 / rr, MA.clamp(rr * 1.5, 0.8, 1.6), 0.34 + 0.24 * hq(sd, i, 6), hq(sd, i, 7) * 0.7, sd + i); }
        }
        for (let k = 0; k < N * N; k++) G[k] *= 1 - 0.55 * Math.min(1, can[k]);
        job.phase = 2;
      } else if (job.phase === 2) { // rows
        const j = job.row;
        for (let i = job.col; i < nc; i++) {
          if ((i & 3) === 3 && i > job.col && performance.now() > deadline) { job.col = i; return false; }   // [ground]
          const gi = t.ix * 4096 + i, gj = t.iz * 4096 + j;
          let x = t.x0 + (i + hq(gi, gj, 1)) * cs, z = t.z0 + (j + hq(gi, gj, 2)) * cs;
          if (x >= t.x0 + TILE || z >= t.z0 + TILE) continue;
          const gw = grid(G, x, z); if (gw < 0.25) continue;
          const drift = 0.7 * MA.noise2(x * 0.036, z * 0.036, 57) + 0.34 * MA.noise2(x * 0.11, z * 0.11, 58);
          if (drift < 0.02 + (hq(gi, gj, 3) - 0.5) * 0.16) continue;
          const f0 = field(x, z); let gx = (field(x + 0.7, z) - field(x - 0.7, z)) / 1.4, gz = (field(x, z + 0.7) - field(x, z - 0.7)) / 1.4; const g2 = gx * gx + gz * gz, gl = Math.sqrt(g2);
          if (gl < 0.02) continue;
          const st = (Math.round(f0 / ROW) * ROW - f0) / g2; if (Math.abs(st) * gl > 1.5) continue;
          if (hq(gi, gj, 8) < 0.5) { x += gx * st; z += gz * st; } if (x < t.x0 || z < t.z0 || x >= t.x0 + TILE || z >= t.z0 + TILE) continue;
          const head = Math.atan2(gx, -gz), cx = Math.cos(head), cz = Math.sin(head), hd = (px, pz) => Math.atan2(field(px + 0.7, pz) - field(px - 0.7, pz), -(field(px, pz + 0.7) - field(px, pz - 0.7)));
          let dh = hd(x + cx * 0.9, z + cz * 0.9) - hd(x - cx * 0.9, z - cz * 0.9); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          const edge = MA.smooth(0, 0.3, drift);
          const sd = (hq(gi, gj, 4) * 1048576) | 0, kap = MA.clamp(dh / 1.8, -0.9, 0.9), len = 0.95 + 0.9 * hq(gi, gj, 5), hgt = 0.30 + 0.24 * edge * Math.min(1, gw) + 0.24 * hq(gi, gj, 6), rank = hq(gi, gj, 7);
          if (strip(x, z, head + (hq(sd, 1, 8) - 0.5) * 0.7, kap, len, hgt, rank, sd)) for (let q = 0, kin = 1 + Math.floor(hq(sd, 2, 8) * 2.4); q < kin; q++) {   // [near] a clump, not a drawn row
            const off = (q & 1 ? -1 : 1) * (0.2 + 0.24 * hq(sd, q, 9)), al = (hq(sd, q, 10) - 0.5) * len * 0.9;
            strip(x - cz * off + cx * al, z + cx * off + cz * al, head + (hq(sd, q, 12) - 0.5) * 1.3, kap * 0.5, len * (0.42 + 0.3 * hq(sd, q, 13)), hgt * (0.5 + 0.85 * hq(sd, q, 14)), Math.min(1, rank + 0.12 * q), sd + 1 + q, true);
          }
        }
        job.col = 0; if (++job.row >= nc) job.phase = 3;
      } else { // pack: per cell sorted by rank (prefix = density)
        let n = 0; for (const c of cells) n += c.length;
        const data = new Float32Array(n * GST), out = [];
        let off = 0, yMin = Infinity, yMax = -Infinity;
        for (let c = 0; c < cells.length; c++) {
          const L = cells[c]; L.sort((a, b) => a[5] - b[5]);
          let y0 = Infinity, y1 = -Infinity;
          for (let i = 0; i < L.length; i++) { data.set(L[i], (off + i) * GST); if (L[i][1] < y0) y0 = L[i][1]; if (L[i][1] > y1) y1 = L[i][1]; }
          out.push({ off, n: L.length, x0: t.x0 + (c % GSUB) * GCELL, z0: t.z0 + Math.floor(c / GSUB) * GCELL, y0, y1 });
          off += L.length; if (y0 < yMin) yMin = y0; if (y1 > yMax) yMax = y1;
        }
        t.data = data; t.cells = out; t.n = n; t.yMin = yMin; t.yMax = yMax; t.ready = true; t.job = null;
        return true;
      }
    }
    return false;
  };
  return job;
}

// ================================================================== fringe renderer
const GRASS_LODS = [{ blades: 12, full: 2, cap: 4096 }, { blades: 9, full: 1, cap: 12288 }, { blades: 7, full: 0, cap: 24576 }];   // blades of a strip · full 2: band, bend, tip (5 facets a blade) · 1: band and blade (3) · 0: teeth (1)
function stripMesh(blades, full) {
  const T = [], F = [], id = (b, n, s) => b * 8 + n * 2 + (s > 0 ? 1 : 0);
  for (let b = 0; b < blades; b++) {
    if (!full) { T.push([id(b, 0, -1), id(b, 0, 1), id(b, 3, 1)]); F.push(3); continue; }
    T.push([id(b, 0, -1), id(b, 0, 1), id(b, 1, 1)], [id(b, 0, -1), id(b, 1, 1), id(b, 1, -1)]); F.push(1, 1);
    if (full > 1) { T.push([id(b, 1, -1), id(b, 1, 1), id(b, 2, 1)], [id(b, 1, -1), id(b, 2, 1), id(b, 2, -1)], [id(b, 2, -1), id(b, 2, 1), id(b, 3, 1)]); F.push(2, 2, 3); }
    else { T.push([id(b, 1, -1), id(b, 1, 1), id(b, 3, 1)]); F.push(3); }
  }
  const P = provoke(T, blades * 8), pos = new Float32Array(P.vn.length * 4);
  P.vn.forEach((n, i) => pos.set([n >> 3, (n >> 1) & 3, n & 1 ? 1 : -1, P.vt[i] >= 0 ? F[P.vt[i]] : 0], i * 4));
  return { pos4: pos, idx: P.idx, bounds: null };
}
function initGrass(g) {
  const lods = GRASS_LODS.map((L) => {
    const I = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], L.cap);
    return { I, mesh: g.mesh(stripMesh(L.blades, L.full), { instances: I }), stage: new Float32Array(L.cap * GST), n: 0, cap: L.cap, blades: L.blades, full: L.full };
  });
  rt.grass = { lods, uGrass: new Float32Array(4) };
}
function composeGrass(frame) {
  const G = rt.grass, L = lodDists(frame.q), ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2];
  const dEnd = L.grass, dFull = dEnd * 0.32, l0 = 24, l1 = 64;
  G.uGrass[0] = dFull; G.uGrass[1] = dEnd;
  for (const lod of G.lods) lod.n = 0;
  let strips = 0;
  for (let ti = 0; ti < rt.garr.length; ti++) { const t = rt.garr[ti];
    if (!t.ready || !t.n) continue;
    if (!frame.cullBox(t.x0 - 2, t.yMin - 1, t.z0 - 2, t.x0 + TILE + 2, t.yMax + 1.6, t.z0 + TILE + 2)) continue;
    const age = (rt.fr - t.born) / GROW, grow = age < 1 ? 1 - (1 - age) * (1 - age) : 1;   // [ground] a late lawn does not jump in
    for (const c of t.cells) {
      if (!c.n) continue;
      const dx = Math.max(c.x0 - ex, 0, ex - c.x0 - GCELL), dz = Math.max(c.z0 - ez, 0, ez - c.z0 - GCELL);
      const dy = Math.max(c.y0 - ey, 0, ey - c.y1 - 1.2);
      const d = Math.hypot(dx, dy, dz);
      if (d > dEnd) continue;
      if (!frame.cullBox(c.x0 - 2, c.y0 - 0.5, c.z0 - 2, c.x0 + GCELL + 2, c.y1 + 1.6, c.z0 + GCELL + 2)) continue;
      const dens = 1 - MA.smooth(dFull, dEnd, d), want = Math.min(c.n, Math.ceil(c.n * Math.min(1, dens + 0.04)));
      if (want <= 0) continue;
      const lod = G.lods[d < l0 ? 0 : d < l1 ? 1 : 2], n = Math.min(want, lod.cap - lod.n);
      if (n <= 0) continue;
      const src = t.data, dst = lod.stage, so = c.off * GST, d0 = lod.n * GST, m = n * GST;
      for (let q = 0; q < m; q++) dst[d0 + q] = src[so + q];
      if (grow < 1) for (let q = 4; q < m; q += GST) dst[d0 + q] *= grow;
      lod.n += n; strips += n;
    }
  }
  for (const lod of G.lods) if (lod.n) lod.I.update(lod.stage, lod.n);
  rt.stat.strips = strips;
}
const ST_PAPER = { cull: 'none' };
function drawGrass() {
  const G = rt.grass; if (!G) return;
  const g = rt.g, P = g.program('flora.grass', GRASS_VS, GRASS_FS);
  P.use(); setTrail(P);
  g.state(ST_PAPER);
  const t0 = g.counters.tris;
  for (const lod of G.lods) if (lod.n) { G.uGrass[2] = lod.blades; G.uGrass[3] = lod.full ? 0 : 1; P.set('uGrass', G.uGrass); lod.mesh.draw(lod.n); }
  rt.stat.grassTris = g.counters.tris - t0;
  g.state(g.OPAQUE);
}

// ================================================================== traveller trail (uniform polyline, last ~3 s)
const TRAIL_LIFE = 3.2, TRAIL_R = 3.4;
function updateTrail(frame) {
  const s = frame.sim, now = frame.clock;
  const T = rt.trail; let n = 0;
  const p = s && s.p;
  if (p) { // own short history, always kept
    if (now < rt.histT) { rt.histN = 0; }
    if (now - rt.histT >= 0.1 || rt.histN === 0) {
      rt.histHead = (rt.histHead + 1) % 48; const o = rt.histHead * 4;
      rt.hist[o] = p.pos.x; rt.hist[o + 1] = p.pos.y; rt.hist[o + 2] = p.pos.z; rt.hist[o + 3] = now;
      rt.histN = Math.min(48, rt.histN + 1); rt.histT = now;
    }
  }
  const wk = s && s.wake;
  const wn = wk && wk.n ? wk.n : 0;
  const useWake = wn > 1 && wk.t && (now - wk.t[wk.head]) < 0.35;
  if (p) { T[0] = p.pos.x; T[1] = p.pos.y; T[2] = p.pos.z; T[3] = 0; n = 1; }
  let lastAge = 0;
  if (useWake) {
    for (let i = 0; i < wn && n < 24; i++) {
      const k = (wk.head - i + 160) % 160, age = now - wk.t[k];
      if (age > TRAIL_LIFE) break;
      if (age - lastAge < 0.1 && i > 0) continue;
      T[n * 4] = wk.x[k]; T[n * 4 + 1] = wk.y[k]; T[n * 4 + 2] = wk.z[k]; T[n * 4 + 3] = age; n++; lastAge = age;
    }
  } else {
    for (let i = 0; i < rt.histN && n < 24; i++) {
      const k = (rt.histHead - i + 48) % 48, age = now - rt.hist[k * 4 + 3];
      if (age > TRAIL_LIFE) break;
      if (age - lastAge < 0.1 && i > 0) continue;
      T[n * 4] = rt.hist[k * 4]; T[n * 4 + 1] = rt.hist[k * 4 + 1]; T[n * 4 + 2] = rt.hist[k * 4 + 2]; T[n * 4 + 3] = age; n++; lastAge = age;
    }
  }
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = T[i * 4], z = T[i * 4 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  for (let i = n; i < 24; i++) T[i * 4 + 3] = 99;
  rt.trailInfo[0] = n; rt.trailInfo[1] = TRAIL_LIFE; rt.trailInfo[2] = TRAIL_R; rt.trailInfo[3] = rt.noTrail ? 1 : 0;
  const B = rt.trailBox; if (n) { B[0] = x0 - TRAIL_R; B[1] = z0 - TRAIL_R; B[2] = x1 + TRAIL_R; B[3] = z1 + TRAIL_R; } else { B[0] = B[1] = 1e9; B[2] = B[3] = -1e9; }
}
function setTrail(P) { if (WB.touch3d) WB.touch3d.clapUniforms(P); P.set('uTrail', rt.trail); P.set('uTrailInfo', rt.trailInfo); P.set('uTrailBox', rt.trailBox); }
// ================================================================== plants: per-frame instance collection
function push8(S, x, y, z, rot, s, paper, seed, pc, d) {
  if (S.n >= S.cap) grow(S);
  const i = S.n++, o = i * 8, st = S.stage;
  S.dist[i] = d; st[o] = x; st[o + 1] = y; st[o + 2] = z; st[o + 3] = rot; st[o + 4] = s; st[o + 5] = paper; st[o + 6] = seed; st[o + 7] = pc;
}
function collectPlants(frame) {
  const L = lodDists(frame.q), ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2], KA = rt.karr;
  for (let ki = 0; ki < KA.length; ki++) { const k = KA[ki]; if (!k.ready) continue; for (const S of k.nearV) S.n = 0; if (k.midV) for (const S of k.midV) S.n = 0; if (k.farV) for (const S of k.farV) S.n = 0; }
  let plants = 0, far = 0;
  const pad = 24;
  for (let ti = 0; ti < rt.farr.length; ti++) { const t = rt.farr[ti];
    if (!t.ready || !t.n) continue;
    const td = tileDist(t, ex, ez);
    if (td > L.far) continue;
    const TS = t.size || TILE;
    if (!frame.cullBox(t.x0 - pad, t.yMin - 4, t.z0 - pad, t.x0 + TS + pad, t.yMax + 40, t.z0 + TS + pad)) continue;
    for (const grp of t.groups) {
      const k = rt.kinds[grp.kind];
      if (!k || !k.ready) continue;
      const spec = k.spec, a = grp.arr, tree = spec.cat === 'tree', pc = grp.pc;
      const dmax = tree ? L.far : (spec.dist || 0.5) * frame.q.floraDist;
      if (td > dmax) continue;
      const nearD = L.near * (spec.nearMul || (tree ? 1 : 0.55)), midD = L.mid * (spec.midMul || 1);
      const hgt = k.height, rad = k.radius, snap = spec.snap || 0, thin = spec.thin ? L.thin : 1, every = spec.farEvery || 1, farS = spec.farS || 1, nV = k.nearV.length - 1;
      for (let i = 0; i < grp.n; i++) {
        const o = i * IST, y = a[o + 1], s = a[o + 4], hh = a[o + 6];
        if (thin < 1 && (hh * 7.31) % 1 > thin) continue;
        let x = a[o], z = a[o + 2]; const rot = a[o + 3];
        if (snap) { // patches on a grid of their own row frame (rot: rows along the contour, spec.contour)
          const c = Math.cos(rot), sn = Math.sin(rot), u = Math.round((x * c - z * sn) / snap) * snap, w = Math.round((x * sn + z * c) / snap) * snap;
          x = u * c + w * sn; z = -u * sn + w * c;
        }
        const dx = x - ex, dy = y + hgt * s * 0.4 - ey, dz = z - ez;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > dmax) continue;
        const v = Math.min(a[o + 7], nV), hj = jseed(hh), pl = pc ? pc[i] : 0;
        // each switches LOD at its own distance inside the band (hash): the line where it happens breaks up
        const sN = nearD + L.band * (((hh * 53.3) % 1) * 2 - 1) * (tree ? 1 : 0.4);
        if (!tree) {
          if (!frame.cullSphere(x, y + hgt * s * 0.5, z, (hgt + rad) * s + 2)) continue;
          const shrink = 1 - MA.smooth(dmax * 0.75, dmax, d);
          if (shrink <= 0.02) continue;
          push8(d < sN || !k.midV ? k.nearV[v] : k.midV[v], x, y, z, rot, s * shrink, a[o + 5], hj, pl, d); plants++;
          continue;
        }
        if (!frame.cullSphere(x, y + hgt * s * 0.5, z, (hgt * 0.6 + rad) * s + 18)) continue;
        const sM = midD + L.band * 3 * (((hh * 71.9) % 1) * 2 - 1);
        if (d < sN) { push8(k.nearV[v], x, y, z, rot, s, a[o + 5], hj, pl, d); plants++; }
        else if (d < sM) { push8(k.midV[v], x, y, z, rot, s, a[o + 5], hj, pl, d); plants++; }
        else {
          if (every > 1 && Math.floor(hh * 997) % every !== 0) continue;
          // the far edge of the wood: trees drop out one by one and shrink into the haze
          const thinF = MA.smooth(L.far * 0.55, L.far, d);
          if (thinF > 0 && ((hh * 31.7) % 1) < thinF * 0.9) continue;
          push8(k.farV[v], x, y, z, rot, s * farS * (1 - 0.2 * thinF), a[o + 5], hj, pl, d); far++;
        }
      }
    }
  }
  // casters: instances inside a cascade's reach go first, so each cascade draws a prefix
  const sp = shadowSplits(frame.q);
  for (let ki = 0; ki < KA.length; ki++) {
    const k = KA[ki]; if (!k.ready) continue;
    for (const S of k.nearV) { if (S.n) { partition(S, SH_NEAR, sp[0] + 20, sp[1] + 30); S.I.update(S.stage, S.n); } else S.n0 = S.n1 = S.n2 = 0; }
    if (k.midV) for (const S of k.midV) { if (S.n) { partition(S, SH_NEAR, sp[0] + 20, sp[1] + 30); S.I.update(S.stage, S.n); } else S.n0 = S.n1 = S.n2 = 0; }
    if (k.farV) for (const S of k.farV) if (S.n) S.I.update(S.stage, S.n);
  }
  rt.stat.plants = plants; rt.stat.far = far;
}
const _sp = [0, 0, 0, 0], SH_NEAR = 14;   // m: nearer trees cast with their own mesh, farther ones with the mid mesh, in the second cascade with the far one
/** Cascade far distances, the same formula as WB.view (practical split, λ 0.82). */
function shadowSplits(q) {
  const n = q.shadowCascades, dist = q.shadowDist, NEAR = 0.5;
  for (let c = 0; c < 4; c++) { const f = (c + 1) / Math.max(1, n); _sp[c] = c < n ? 0.82 * NEAR * Math.pow(dist / NEAR, f) + 0.18 * (NEAR + (dist - NEAR) * f) : 0; }
  return _sp;
}
/** Order a band's instances into four rings (< a, < b, < c, the rest): n0, n1, n2 = how many lie inside each. */
function partition(S, a, b, c) {
  const n = S.n, ds = S.dist, A = S.stage, B = S.stage2; let n0 = 0, n1 = 0, n2 = 0;
  for (let i = 0; i < n; i++) { const d = ds[i]; if (d < a) n0++; else if (d < b) n1++; else if (d < c) n2++; }
  let i0 = 0, i1 = n0, i2 = n0 + n1, i3 = n0 + n1 + n2;
  for (let i = 0; i < n; i++) { const d = ds[i], o = (d < a ? i0++ : d < b ? i1++ : d < c ? i2++ : i3++) * 8, s = i * 8; for (let k = 0; k < 8; k++) B[o + k] = A[s + k]; }
  S.stage = B; S.stage2 = A; S.n0 = n0; S.n1 = n0 + n1; S.n2 = n0 + n1 + n2;
}
function drawPlants(pass, shadow) {
  const g = rt.g, P = g.program('flora.plant', PLANT_VS, PLANT_FS, { defines: { SHADOW: shadow } }), sk = rt.skip;
  P.use(); setTrail(P);
  g.state(ST_PAPER);
  for (let ki = 0; ki < rt.karr.length; ki++) {
    const k = rt.karr[ki]; if (!k.ready || (shadow && !k.spec.shadow)) continue;
    P.set('uKind', k.wind); P.set('uShape', k.shape); if (!shadow) P.set('uPaper', k.spec.paper);
    const NV = k.nearV, MV = k.midV, FV = k.farV;
    for (let v = 0; v < NV.length; v++) {
      const N = NV[v], M = MV ? MV[v] : null, F = FV ? FV[v] : null;
      if (!shadow) {
        if (N.n && !(sk && sk.near)) N.mesh[0].draw(N.n);
        if (M && M.n && !(sk && sk.mid)) M.mesh[1].draw(M.n);
        if (F && F.n && !(sk && sk.far)) F.mesh[2].draw(F.n);
      } else if (pass.cascade === 0) {
        if (N.n0) N.mesh[0].draw(N.n0);
        if (N.n1 > N.n0) drawFrom(N.mesh[1] || N.mesh[0], N.I, N.n0, N.n1 - N.n0);
        if (M && M.n1) M.mesh[1].draw(M.n1);
      } else if (N.mesh[2]) {
        if (N.n2) N.mesh[2].draw(N.n2);
        if (M && M.n2) M.mesh[2].draw(M.n2);
      }
    }
  }
  g.state(g.OPAQUE);
}
/** Draw instances [first, first + count) of I with mesh M (WebGL2 has no base instance: the instance attributes are
    re-pointed for the draw and put back). */
function drawFrom(M, I, first, count) {
  if (count <= 0) return;
  if (!first) { M.draw(count); return; }
  const gl = rt.g.gl, L = I.layout, st = I.stride * 4;
  gl.bindVertexArray(M.vao); gl.bindBuffer(gl.ARRAY_BUFFER, I.buf);
  for (let i = 0; i < L.length; i++) gl.vertexAttribPointer(L[i].loc, L[i].size, gl.FLOAT, false, st, (L[i].offset + first * I.stride) * 4);
  M.draw(count);
  gl.bindVertexArray(M.vao); gl.bindBuffer(gl.ARRAY_BUFFER, I.buf);
  for (let i = 0; i < L.length; i++) gl.vertexAttribPointer(L[i].loc, L[i].size, gl.FLOAT, false, st, L[i].offset * 4);
}
/** One lit vertex per facet needs the driver to take a flat varying from a corner we know: the first one where the extension allows it (Metal's own order, no index rewrite), else the last. */
const provokeFirst = (on) => { if (rt.pv) rt.pv.provokingVertexWEBGL(on ? rt.pv.FIRST_VERTEX_CONVENTION_WEBGL : rt.pv.LAST_VERTEX_CONVENTION_WEBGL); };

// ================================================================== module
V.addModule({
  name: 'flora', slot: 'flora',
  init(g) {
    rt.g = g; rt.ready = true;
    rt.pv = g.gl.getExtension('WEBGL_provoking_vertex'); rt.pvFirst = !!rt.pv;
    for (const kind in rt.kinds) disposeKind(rt.kinds[kind]);
    rt.kinds = Object.create(null); rt.buildQ.length = 0;
    for (const kind of kindList) queueKind(kind);
    rt.ftiles.clear(); rt.gtiles.clear(); rt.fq.length = 0; rt.gq.length = 0; rt.farr = []; rt.garr = []; rt.lastScan.t = -1;
    initGrass(g);
  },
  quality() {
    // grass density depends on the tier: rebuild grass tiles
    rt.gtiles.clear(); rt.gq.length = 0; rt.garr = []; rt.lastScan.t = -1;
  },
  update(frame) {
    const q = frame.q;
    const TN = WB.turns, todo = rt.buildQ.length + rt.fq.length + rt.gq.length, mine = !todo || !TN || TN.mine(frame, 'flora'), rush = !TN || TN.rush(frame), bald = rt.bald && rt.gq.length > 0;   // [ground] one builder a frame
    const t0 = performance.now(), free = TN && TN.covered ? TN.COVER : 0, deadline = mine ? t0 + (free || (rush || bald ? Math.min(3, q.buildMs) : 2)) : 0; if (TN) TN.bald = bald;
    while (mine && rt.buildQ.length) { if (buildKind(rt.buildQ[0])) rt.buildQ.shift(); if (performance.now() - t0 > (free || 2)) break; }
    const ex = frame.eye[0], ez = frame.eye[2];
    if (rt.lastScan.t < 0 || Math.hypot(ex - rt.lastScan.x, ez - rt.lastScan.z) > 12 || frame.time - rt.lastScan.t > 2) {
      scanTiles(frame); rt.lastScan.x = ex; rt.lastScan.z = ez; rt.lastScan.t = frame.time;
    }
    while (rt.fq.length && performance.now() < deadline) {
      const t = rt.fq[0];
      if (rt.ftiles.get(t.key) !== t) { rt.fq.shift(); continue; }
      if (!t.mk) t.mk = makeFloraTile(t);
      until = deadline;
      if (t.mk.next().done) { t.mk = null; rt.fq.shift(); }
    }
    while (rt.gq.length && performance.now() < deadline) {
      const t = rt.gq[0];
      if (rt.gtiles.get(t.key) !== t) { rt.gq.shift(); continue; }
      if (!t.job) t.job = grassJob(t, q);
      if (t.job.step(deadline)) { rt.gq.shift(); t.born = rush ? -GROW : (rt.bornAt = rt.fr); }   // [ground] made in flight: it grows out of the ground
    }
    rt.fr++; frame.busy(rt.buildQ.length + rt.fq.length + rt.gq.length + (rt.fr - rt.bornAt <= GROW ? 1 : 0));
    const tc = performance.now();
    updateTrail(frame);
    composeGrass(frame);
    const tg = performance.now();
    collectPlants(frame);
    const tp = performance.now(), S = rt.stat;
    S.msGrass = S.msGrass * 0.9 + (tg - tc) * 0.1; S.msPlants = S.msPlants * 0.9 + (tp - tg) * 0.1; S.msBuild = S.msBuild * 0.9 + (tc - t0) * 0.1;
    S.ftiles = rt.ftiles.size; S.gtiles = rt.gtiles.size;
    if (!(q.shadowCascades > 0)) { S.sdraws = 0; S.stris = 0; }
  },
  shadow(pass) {
    if (pass.cascade > 1 || (rt.skip && rt.skip.shadow)) return;   // farther woods shade themselves through the crown map (chunk skyvis)
    const g = rt.g, d0 = g.counters.draws, t0 = g.counters.tris;
    drawPlants(pass, true);
    if (pass.cascade === 0) { rt.stat.sdraws = 0; rt.stat.stris = 0; }
    rt.stat.sdraws += g.counters.draws - d0; rt.stat.stris += g.counters.tris - t0;
  },
  opaque(pass) {
    const g = rt.g, d0 = g.counters.draws, t0 = g.counters.tris, sk = rt.skip;   // sk: debug A/B (tools/cost.mjs --toggle): {grass, plants, near, mid, far, shadow}
    provokeFirst(true);
    if (!sk || !sk.grass) drawGrass();
    if (!sk || !sk.plants) drawPlants(pass, false);
    provokeFirst(false);
    rt.stat.draws = g.counters.draws - d0; rt.stat.tris = g.counters.tris - t0;
  },
  dispose() {
    for (const kind in rt.kinds) disposeKind(rt.kinds[kind]);
    rt.ready = false;
  },
});

/** Dev gallery: show a fixed list of plants [{kind,x,y,z,rot,s,tint}] (any place, no island), or null to clear. */
function showcase(list) {
  if (!list || !list.length) { rt.showcase = null; rt.lastScan.t = -1; return 0; }
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const e of list) { x0 = Math.min(x0, e.x); z0 = Math.min(z0, e.z); x1 = Math.max(x1, e.x); z1 = Math.max(z1, e.z); }
  const t = { key: 'showcase', isl: null, showcase: true, x0: x0 - 1, z0: z0 - 1, size: Math.max(x1 - x0, z1 - z0) + 2, ready: false };
  buildFloraTile(t, list);
  rt.showcase = t; rt.lastScan.t = -1;
  return list.length;
}
/** Instance hash that picks variant v of a kind (dev gallery). */
function hashFor(kind, v) { const sp = specs[kind]; if (!sp) return 0; for (let i = 0; i < 64; i++) if (sp.vtab[i] === v) return (i + 0.5) / 64; return 0; }
WB.flora = { register, specs, hashFor, kinds: () => kindList.slice(), K, stats: () => Object.assign({}, rt.stat), lod: lodDists, showcase, _rt: rt };
})(typeof globalThis !== 'undefined' ? globalThis : this);
