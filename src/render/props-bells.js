/* slot props — the wind bells (owner town, round 8a): paper ornaments. One per W.bells entry: a bell of folded gores (chrysanthemum
   12 · lotus 8 · plum 10 petals) in two papers of its island, pale at every cut edge, with a shape cut out of each gore; a gold cap,
   red thread and a knot; under it a long printed slip that flutters and shows the wind, and a tassel of cut strips.
   Silent: closed, its papers pale, a breath of light in the cuts. Rung: the gores open one after another like a flower, the lit bud
   inside shows, a ring of twelve small folded flowers opens round it. It hangs from a tall banded streamer pole (or, with no ground
   in reach, from a big floating umbrella). Light bodies are WB.fxLight shapes: a soft beacon over a silent bell (found from ~300 m),
   a glow, motes, the ring of light a ringing bell throws over the ground. The expanding 铃波 (sim rings) is fx.js's. */
(function (root) {
'use strict';
const WB = root.WB;
const PR = WB.props, MA = WB.math, MT = WB.mat, K = PR.card, CL = WB.colour;
const TAU = Math.PI * 2;
const { C, Acc, mixc, octa, thread, umbrella, PK, rim } = K, MAT = PR.MAT;
const ROPE_L = 0.35, BODY_C = 0.75;            // pivot → body centre (bell.pos)
const SCALE = 1.5;
// papers of a bell by the first part of its id: [first paper, second paper, form 0 chrysanthemum · 1 lotus · 2 plum]
const LOOK = {
  bamboo: ['lime', 'white', 0], pond: ['lampRose', 'white', 1], tower: ['vermilion', 'lampCream', 2], pillars: ['amber', 'jade', 0], ridge: ['azalea', 'mist', 1],
  maple: ['aqua', 'lampCream', 0], wisteria: ['lampGold', 'lilac', 2], lanterns: ['indigoL', 'lampGold', 0], terraces: ['lampRed', 'lampCream', 2], vista: ['lampGold', 'jade', 1],
  mirror: ['coral', 'white', 1], frost: ['amber', 'white', 0],
};
const lookOf = (id) => LOOK[String(id).split('.')[0]] || LOOK.tower;

const BELL_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;    // paper id, distance to the cut edge (m) | u of the slip, v (0 top … 1 lip), half width (m)
layout(location=3) in vec2 aUv;     // form · 8 + part + order, angle | depth under the hook (m)
layout(location=4) in vec4 aM0;
layout(location=5) in vec4 aM1;
layout(location=6) in vec4 aM2;
layout(location=7) in vec4 aM3;
layout(location=8) in vec4 aB;      // x glow, y rung 0..1, z flash, w seed
layout(location=9) in vec4 aA;      // first paper, w form
layout(location=10) in vec4 aC;     // second paper, w pulse
centroid out vec3 vP; centroid out vec3 vN; centroid out vec4 vCol; centroid out vec4 vB; centroid out vec3 vA; centroid out vec3 vC; centroid out vec3 vK;
out vec3 vR;
vec3 turn(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * (dot(k, v) * (1.0 - c)); }
vec3 yaw(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
void main() {
  float code = floor(aUv.x + 0.001), f = fract(aUv.x + 0.001), form = floor(code / 8.0), part = code - form * 8.0, t = uTime.x, rung = clamp(aB.y, 0.0, 1.0);
  vec3 p = aPos, n = aNrm; float hide = form < 6.5 && abs(form - aA.w) > 0.5 ? 0.0 : 1.0;
  if (part == 1.0) {                                       // a gore: hinged at the cap, it opens in its turn
    float o = smoothstep(f * 0.5, f * 0.5 + 0.5, rung), a = aUv.y;
    float ang = o * (0.92 + 0.05 * sin(t * 1.7 + aB.w * 9.0 + f * 6.2831)) + 0.12 * aB.z + 0.05 * aC.w;
    vec3 h = vec3(cos(a) * 0.1, -0.385, sin(a) * 0.1), k = vec3(-sin(a), 0.0, cos(a));
    p = h + turn(p - h, k, ang); n = turn(n, k, ang);
  } else if (part == 4.0) {                                // the ring of small flowers
    float o = smoothstep(0.25 + f * 0.4, 0.6 + f * 0.4, rung), a = aUv.y + t * 0.16, s = o * (1.0 + 0.35 * aB.z + 0.2 * aC.w);
    p = yaw(vec3(1.28 + 0.1 * sin(t * 1.3 + f * 40.0), -0.86 + 0.14 * sin(a * 3.0 + t * 0.9), 0.0) + p * s, a); n = yaw(n, a); hide = min(hide, o > 0.01 ? 1.0 : 0.0);
  } else if (part == 3.0) { float s = 0.75 + 0.45 * rung + 0.1 * aC.w; p = vec3(0.0, -0.7, 0.0) + (p - vec3(0.0, -0.7, 0.0)) * s; }
  mat4 M = mat4(aM0, aM1, aM2, aM3);
  vec3 wp = (M * vec4(p, 1.0)).xyz, wn = normalize(mat3(M) * n);
  if (part == 2.0) {                                       // slip and tassel: they lean downwind and ripple
    float w = aUv.y * 1.5, st = 0.3 + uWind.z, k = dot(wp.xz, uWind.xy), g = 0.7 + 0.3 * sin(t * 0.63 + k * 0.045 + aB.w * 6.0);
    vec3 side = vec3(-uWind.y, 0.0, uWind.x); float wave = sin(k * 1.7 - t * 5.1 + aUv.y * 2.6 + aB.w * 6.28) * 0.6 + sin(aUv.y * 5.0 - t * 8.3) * 0.4;
    wp += w * (vec3(uWind.x, 0.0, uWind.y) * (st * g * (0.55 + 0.12 * wave)) + side * (0.2 * wave) + vec3(0.0, 0.14 * st * g, 0.0));
    wn = normalize(wn + side * (0.45 * wave * min(w, 1.0)));
  }
  vP = wp; vR = wp - uCamPos.xyz; vN = wn; vCol = aCol; vB = aB; vA = aA.rgb; vC = aC.rgb; vK = vec3(part, form, aC.w);
  gl_Position = hide > 0.5 ? uPassViewProj * vec4(wp, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
}`;
const gl3 = (v) => 'vec3(' + v.map((x) => x.toFixed(4)).join(', ') + ')';
const BELL_FS = `
#include <lighting>
#include <fog>
#include <paper>
in vec3 vR;
centroid in vec3 vP; centroid in vec3 vN; centroid in vec4 vCol; centroid in vec4 vB; centroid in vec3 vA; centroid in vec3 vC; centroid in vec3 vK;
out vec4 oColor;
const vec3 WHITE = ${CL.glsl([0.955, 0.016, 92])}, GOLD = ${gl3(C.gold)}, THREAD = ${gl3(C.thread)}, SUN = ${gl3(C.lampRed)}, TISSUE = ${CL.glsl([0.945, 0.05, 92])}, WARM = ${gl3(CL.lamp([0.9, 0.105, 84], 0.7))};
void main() {
#ifdef SHADOW
  oColor = vec4(0.0);
#else
  vec3 N = wbFacet(vR, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0));
  int id = int(vCol.r + 0.5), part = int(vK.x + 0.5), form = int(vK.y + 0.5);
  float d = vCol.g, v = vCol.b, hw = max(vCol.a, 1e-3), rung = clamp(vB.y, 0.0, 1.0), nt = 1.0 - wbDay(), gg = wbGlowGain(), open = 0.0;
  vec3 A = mix(mix(vA, WHITE, 0.24), vA, rung), B = mix(mix(vC, WHITE, 0.24), vC, rung);
  vec3 alb = id == 0 ? A : id == 1 ? B : id == 2 ? WHITE : id == 3 ? GOLD : id == 4 ? THREAD : TISSUE;
  if (part == 1) {
    float u = 1.0 - clamp(d / hw, 0.0, 1.0), L = 0.8, e = min(d, (1.0 - v) * L * 0.8), px = fwidth(d) + 1e-4, h;
    if (form == 0) { vec2 q = vec2(u / 0.5, (v - 0.55) / 0.27); h = 1.0 - dot(q, q); }
    else if (form == 1) { float y = (v - 0.5) / 0.3; h = 0.62 * (1.0 - y * y) * (0.72 + 0.28 * y) - u; h *= 1.0 - step(1.0, abs(y)) * 2.0; }
    else { vec2 q = vec2(u * hw, (v - 0.58) * L); float r = length(q), a = atan(q.x, -q.y); h = 1.0 - r / (0.092 * (0.62 + 0.38 * abs(cos(2.5 * a)))); }
    float fh = fwidth(h) + 1e-4; open = smoothstep(-fh, fh, h);
    float lip = 1.0 - smoothstep(0.0, 0.1 + fh, abs(h));                                            // the pale cut round the opening
    alb = mix(alb, WHITE, max(1.0 - smoothstep(0.016, 0.016 + px, e), lip * (1.0 - open)));
    alb = mix(alb, mix(WHITE, vA, 0.1), open);
    if (!gl_FrontFacing) alb = mix(alb, WHITE, 0.25);
  } else if (part == 2 && id == 2) {                                                                  // the printed slip: a border, a red sun, three rows of waves
    vec2 m = vec2((d - 0.5) * 0.34, v * 1.5), px = fwidth(m) + 1e-4; float b = min(0.17 - abs(m.x), min(m.y, 1.5 - m.y));
    float ln = smoothstep(px.x, 0.0, abs(b - 0.03) - 0.006), sun = smoothstep(px.x, -px.x, length(m - vec2(0.02, 0.3)) - 0.092), wv = smoothstep(0.86, 0.94, v) + smoothstep(0.55, 0.62, v) * wbSeigaiha(m / 0.17) * step(0.045, b);
    alb = mix(alb, vA, clamp(wv, 0.0, 1.0) * 0.85); alb = mix(alb, SUN, sun); alb = mix(alb, vC * 0.8, ln);
    alb = mix(alb, vA, smoothstep(0.045, 0.04, v));
  }
#ifndef Q_LOW
  alb = wbDye(alb, wbSheet(wbPaperUV(vP, N)));
#endif
  float fl = 0.93 + 0.07 * sin(uTime.x * 2.1 + vB.w * 17.0), e = mix(0.62, 2.7, rung) * (1.0 + 1.5 * vB.z + 0.6 * vK.z) * fl * gg * mix(0.07, 1.0, nt);
  vec3 own = alb / max(max(alb.r, max(alb.g, alb.b)), 0.25), emis = vec3(0.0);
  if (part == 1) emis = own * (e * 0.2) + mix(WARM, own, 0.35) * (e * open * 1.05);
  else if (part == 3) emis = WARM * (e * 1.35);
  else if (part == 4) emis = own * (e * 0.42);
  else if (part == 2) emis = own * (e * 0.09);
  emis = min(emis, vec3(12.0));
  float sh = wbShadow(vP, N), back = max(0.0, -dot(N, uKeyDir.xyz));
  vec3 c = wbShadeEx(alb, N, vP, 1.0, emis, sh) + alb * uKeyColor.rgb * (0.42 * back * (0.4 + 0.6 * sh)) + alb * (wbWhite() * wbDay() * (part == 1 ? 0.22 : 0.14));   // by day light comes through every sheet
  c = wbFog(c, vP);
  oColor = vec4(c.r > 0.0 ? c.r : 0.0, c.g > 0.0 ? c.g : 0.0, c.b > 0.0 ? c.b : 0.0, 1.0);
#endif
}`;

const bells = [];                 // {b, id, x,y,z (pivot), ax,az,vx,vz, glow, rung, flash, pulse, seed, top, A, B, form, la, lb}
let g = null, mesh = null, smesh = null, I = null, IS = null;
let data = null, sdata = null, nV = 0, nS = 0;
const M = MT.mat4(), ST = 28, MAXN = 64;
const MH = new Float32Array(32); for (let i = 0; i < 32; i++) MH[i] = MA.hash3(i, 7, 13, 29);   // [fx] 5b: fixed irregular mote phases

// profile of a gore: [radius, y, share of the free width]
const FORMS = [
  { n: 12, rows: [[0.1, -0.385, 1], [0.27, -0.43, 1], [0.4, -0.55, 1], [0.45, -0.73, 1], [0.46, -0.9, 0.98], [0.5, -1.05, 0.72], [0.55, -1.18, 0]] },
  { n: 8, rows: [[0.1, -0.385, 1], [0.3, -0.44, 1], [0.46, -0.58, 1], [0.51, -0.77, 1], [0.47, -0.94, 0.9], [0.47, -1.06, 0.55], [0.53, -1.2, 0]] },
  { n: 10, rows: [[0.1, -0.385, 1], [0.28, -0.42, 1], [0.42, -0.54, 1], [0.47, -0.72, 1], [0.47, -0.92, 1], [0.52, -1.06, 0.92], [0.55, -1.13, 0.6], [0.56, -1.16, 0]] },
];
function bellMesh(mk) {
  const P = [], N = [], Q = [], U = [], X = [];
  const tri = (a, b, c, ca, cb, cc, uv) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    const base = P.length / 3; for (const [p, q, w] of [[a, ca, uv[0]], [b, cb, uv[1]], [c, cc, uv[2]]]) { P.push(...p); N.push(...n); Q.push(...q); U.push(...w); } X.push(base, base + 1, base + 2);
  };
  const both = (a, b, c, ca, cb, cc, uv, back) => { tri(a, b, c, ca, cb, cc, uv); const k = (q) => (back === undefined ? q : [back, q[1], q[2], q[3]]); tri(c, b, a, k(cc), k(cb), k(ca), [uv[2], uv[1], uv[0]]); };
  // the gores: a strip each side of the ridge, folded in at the neighbours
  FORMS.forEach((F, fi) => { const len = F.rows.map((r, j) => (j ? Math.hypot(r[0] - F.rows[j - 1][0], r[1] - F.rows[j - 1][1]) : 0)), tot = len.reduce((a, b) => a + b, 0);
    for (let i = 0; i < F.n; i++) { const a = i / F.n * TAU, da = Math.PI / F.n * 0.985, uv = [fi * 8 + 1 + i / F.n * 0.96, a], id = i & 1, at = (r, y, g2) => [Math.cos(g2) * r, y, Math.sin(g2) * r];
      const R = []; let s = 0; F.rows.forEach((r, j) => { s += len[j]; const w = r[0] * Math.sin(da) * r[2], dg = Math.asin(Math.min(1, w / Math.max(r[0] * 0.93, 1e-3))); R.push({ c: at(r[0], r[1], a), l: at(r[0] * 0.93, r[1], a - dg), r: at(r[0] * 0.93, r[1], a + dg), w: Math.max(w, 1e-3), v: s / tot }); });
      for (let j = 0; j + 1 < R.length; j++) { const p = R[j], q = R[j + 1], ec = (k) => [id, k.w, k.v, k.w], ee = (k) => [id, 0, k.v, k.w], u3 = [uv, uv, uv];
        both(p.l, p.c, q.c, ee(p), ec(p), ec(q), u3, 1 - id); both(p.l, q.c, q.l, ee(p), ec(q), ee(q), u3, 1 - id); both(p.c, p.r, q.r, ec(p), ee(p), ee(q), u3, 1 - id); both(p.c, q.r, q.c, ec(p), ee(q), ec(q), u3, 1 - id); } } });
  const solid = (part, f, y) => (id) => (a, b, c) => { const q = [id, 0.5, 0.5, 1], w = (p) => [56 + part + (f || 0), y === undefined ? 0 : y(p)]; both(a, b, c, q, q, q, [w(a), w(b), w(c)]); };
  const lathe = (out, rows, seg) => { for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) { const p = (r, k) => [Math.cos(k / seg * TAU) * r[0], r[1], Math.sin(k / seg * TAU) * r[0]], a = p(rows[j], i), b = p(rows[j], i + 1), c = p(rows[j + 1], i + 1), d = p(rows[j + 1], i); if (rows[j][0] > 1e-4) out(a, b, c); if (rows[j + 1][0] > 1e-4) out(a, c, d); } };
  const rod = (out, y0, y1, w) => { for (let i = 0; i < 2; i++) { const a = [i ? w : 0, y0, i ? 0 : w], b = [i ? -w : 0, y0, i ? 0 : -w]; out(a, b, [b[0], y1, b[2]]); out(a, [b[0], y1, b[2]], [a[0], y1, a[2]]); } };
  const st = solid(0);
  rod(st(4), 0.05, -ROPE_L, 0.02); lathe(st(4), [[0, -0.14], [0.055, -0.185], [0, -0.23]], 6);                       // red thread, a knot
  lathe(st(3), [[0, -0.3], [0.08, -0.32], [0.17, -0.385], [0.19, -0.43], [0.13, -0.42]], 10);                       // the gold cap
  PK.ball((a, b, c) => solid(3)(5)(a, b, c), [0, -0.7, 0], [0.19, 0.24, 0.19], [[1, 1, 1], [1, 1, 1], [1, 1, 1]], { spike: 1.25 });   // the lit bud
  rod(st(4), -0.9, -1.46, 0.012); lathe(st(3), [[0, -1.26], [0.06, -1.32], [0, -1.38]], 6);                          // thread and clapper bead
  const dep = (p) => Math.max(0, -1.42 - p[1]);                                                                     // the slip: 0.36 × 1.6 m in ten folds, a tassel under it
  for (let j = 0; j < 10; j++) { const v0 = j / 10, v1 = (j + 1) / 10, y = (v) => -1.44 - 1.08 * v, z = (k) => (k & 1 ? 0.01 : -0.01), a = [-0.12, y(v1), z(j + 1)], b = [0.12, y(v1), z(j + 1)], c = [0.12, y(v0), z(j)], d = [-0.12, y(v0), z(j)], k = (u, v) => [2, u, v, 1], w = (p) => [58, dep(p)]; both(a, b, c, k(0, v1), k(1, v1), k(1, v0), [w(a), w(b), w(c)]); both(a, c, d, k(0, v1), k(1, v0), k(0, v0), [w(a), w(c), w(d)]); }
  { const T = solid(2, 0, dep); rod(T(4), -2.5, -2.6, 0.012); lathe(T(3), [[0, -2.56], [0.045, -2.6], [0, -2.64]], 6); for (let i = 0; i < 4; i++) { const a = i * TAU / 4, c = Math.cos(a), s = Math.sin(a), o = T(i & 1 ? 0 : 4), p = (r, y, q) => [c * r - s * q, y, s * r + c * q]; o(p(0.02, -2.62, -0.02), p(0.02, -2.62, 0.02), p(0.075, -2.94, 0.034)); o(p(0.02, -2.62, -0.02), p(0.075, -2.94, 0.034), p(0.075, -2.94, -0.034)); } }
  for (let i = 0; i < 12; i++) { const f = i / 12 * 0.96, uv = [60 + f, i / 12 * TAU]; PK.flower((a, b, c) => both(a, b, c, [i % 2, 0.5, 0.5, 1], [i % 2, 0.5, 0.5, 1], [i % 2 ? 1 : 2, 0.5, 0.5, 1], [uv, uv, uv]), [0, 0, 0], [0.55, 0.8, 0.1], 0.15, 5, 0.35, [1, 1, 1], [1, 1, 1]); }
  void mk; return WB.meshkit.make(new Float32Array(P), new Float32Array(N), new Float32Array(Q), new Float32Array(U), new Uint32Array(X));
}
/** The streamer pole: a banded folded tube planted ~1.35 m away, its arm over the bell, four metres of pole above it with ribbons. */
function standMesh(x, y, z, a, b) {
  const W = WB.world, yaw = MA.hash3(Math.floor(x), Math.floor(z), 3, 91) * TAU, bx = x + Math.sin(yaw) * 1.35, bz = z + Math.cos(yaw) * 1.35, gs = W.surface(bx, bz, y + 1), gy = gs ? gs.y : y - 10, A = Acc().frame(0, 0, 0, 0), top = y + 5.2, cr = C.lampCream;
  A.box(bx, gy + 0.05, bz, 0.8, 0.5, 0.8, C.stoneCard, yaw, 0.8); A.box(bx, gy + 0.36, bz, 0.56, 0.16, 0.56, C.stoneCardD, yaw);
  const n = Math.max(4, Math.round((top - gy) / 0.95)), r = (t) => 0.13 - 0.06 * t; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; A.tube([bx, gy + (top - gy) * t0, bz], [bx, gy + (top - gy) * t1, bz], r(t0), r(t1), 6, i & 1 ? cr : a, { open: true }); }
  let u = [bx, y + 0.1, bz]; for (const [t, h] of [[0.3, 0.55], [0.7, 0.72], [1.0, 0.62], [1.06, 0.48]]) { const q = [bx + (x - bx) * t, y + h, bz + (z - bz) * t]; A.beam(u, q, 0.07, 0.13, C.gold); u = q; } thread(A, [x, y + 0.62, z], [x, y, z], 0.03);
  octa(A, bx, top + 0.16, bz, 0.2, 0.26, C.gold); PK.tier(A.sheet(true), [bx, top - 0.02, bz], 0.55, 0.2, 10, [[...a, 1], [...cr, 1]], { r0: 0.04, dip: 0.08, edge: 0.4 });
  [[a, 3.6], [b, 3.0], [cr, 3.3]].forEach(([c, l], i) => { const g2 = yaw + 1 + i * 2.1, px = bx + Math.sin(g2) * 0.42, pz = bz + Math.cos(g2) * 0.42, y0 = top - 0.2, dx = Math.cos(g2) * 0.13, dz = -Math.sin(g2) * 0.13; A.tag(MAT.cloth, 0, 0, 0, y0); for (let j = 0; j < 6; j++) { const q = (k, s) => [px + dx * s, y0 - l * k / 6, pz + dz * s]; if (j < 5) A.quad2(q(j + 1, -1), q(j + 1, 1), q(j, 1), q(j, -1), c, mixc(c, K.RIM, 0.35)); else { A.tri2(q(6, -1), q(5.5, 0), q(5, -1), c, c); A.tri2(q(5.5, 0), q(6, 1), q(5, 1), c, c); A.tri2(q(5.5, 0), q(5, 1), q(5, -1), c, c); } } A.tag(MAT.card); });
  if (PR._blobAt) PR._blobAt(bx, gy, bz, 0.9);
  return { mesh: A.out(), tipY: top + 0.4 };
}
/** Where no ground is in reach: a wide paper umbrella floats over the bell and carries it. */
function umbrellaMesh(x, y, z, a, b) {
  const A = Acc().frame(0, 0, 0, 0), cr = C.lampCream; umbrella(A, x, y + 1.5, z, 1.7, 0.62, a, cr, { n: 16 }); A.tag(MAT.card); A.tube([x, y + 0.5, z], [x, y + 1.66, z], 0.045, 0.04, 6, C.cedar); octa(A, x, y + 1.76, z, 0.12, 0.2, C.gold); octa(A, x, y + 0.44, z, 0.09, 0.1, C.gold); thread(A, [x, y + 0.44, z], [x, y, z], 0.03);
  for (let i = 0; i < 8; i++) { const g2 = i / 8 * TAU, px = x + Math.cos(g2) * 1.55, pz = z + Math.sin(g2) * 1.55, y0 = y + 0.92, l = i & 1 ? 0.55 : 0.85, dx = -Math.sin(g2) * 0.08, dz = Math.cos(g2) * 0.08; A.tag(MAT.cloth, 0, 0, 0, y0); A.quad2([px - dx, y0 - l, pz - dz], [px + dx, y0 - l, pz + dz], [px + dx, y0, pz + dz], [px - dx, y0, pz - dz], i & 1 ? b : a, cr); A.tag(MAT.card); }
  return { mesh: A.out(), tipY: y + 1.9 };
}
const L3 = (n, k) => CL.lamp(CL.MADE[n], k);

const api = PR.bells = {
  init(gg) {
    g = gg; bells.length = 0;
    const lay = [4, 5, 6, 7, 8, 9, 10].map((loc) => ({ loc, size: 4 })), md = bellMesh(WB.meshkit);
    I = g.instances(lay, MAXN); IS = g.instances(lay, MAXN);
    mesh = g.mesh(md, { instances: I }); smesh = g.mesh(md, { instances: IS });
    data = new Float32Array(MAXN * ST); sdata = new Float32Array(MAXN * ST);
    g.program('props.bell', BELL_VS, BELL_FS, { defines: { SHADOW: false, Q_LOW: false } });
  },
  scan(list) {
    const mk = WB.meshkit, stands = [];
    for (let i = bells.length; i < list.length && i < MAXN; i++) {
      const b = list[i], x = b.pos.x, z = b.pos.z, y = b.pos.y + BODY_C * SCALE, [na, nb, form] = lookOf(b.id);
      const gs = WB.world.surface(x, z, b.pos.y), stand = !!(gs && b.pos.y - gs.y < 13), S = stand ? standMesh(x, y, z, C[na], C[nb]) : umbrellaMesh(x, y, z, C[na], C[nb]);
      stands.push(S.mesh);
      bells.push({ b, id: b.id, x, y, z, ax: 0, az: 0, vx: 0, vz: 0, glow: 0.2, rung: 0, flash: 0, pulse: 0, wave: -1, gy: gs ? Math.max(gs.y, y - 30) : y - 3, seed: MA.hash3(Math.floor(x), Math.floor(z), 1, 5), top: S.tipY, stand, known: false,
        A: C[na], B: C[nb], form, la: L3(na, 0.85), lp: CL.lamp(CL.mix(CL.MADE[na], CL.MADE.white, 0.55), 0.62), ll: L3(na, 0.95), ls: CL.lamp(CL.mix(CL.MADE[na], CL.MADE.white, 0.5), 0.5) });
    }
    if (stands.length) PR._addBaked(mk.merge(stands), 1);
  },
  /** first: true for the first ring (bell:<id>), false for a ring again (bell.ring:<id>). */
  ring(id, first, frame) {
    for (const B of bells) {
      if (B.id !== id) continue;
      const p = frame.sim && frame.sim.p;
      let dx = 1, dz = 0;
      if (p && p.vel) { const l = Math.hypot(p.vel.x, p.vel.z) || 1; dx = p.vel.x / l; dz = p.vel.z / l; }
      const k = first ? 3.2 : 2.2;
      B.vx += dz * k; B.vz += -dx * k;     // swing away along the traveller's path (rotation axis ⟂ velocity)
      if (first) { B.flash = 1; B.rung = Math.max(B.rung, 0.01); }
      B.pulse = 1; B.wave = 0;
    }
  },
  update(frame) {
    if (!g) return;
    const s = frame.sim, vis = s && s.visited, dt = Math.min(frame.dt, 0.05), t = frame.time;
    const ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2];
    const env = frame.env, wx = env && env.windDir ? env.windDir[0] : 1, wz = env && env.windDir ? env.windDir[1] : 0, ws = env ? env.windStrength : 0.3;
    const wl = Math.hypot(wx, wz) || 1;
    nV = 0; nS = 0;
    const sd = frame.q.shadowCascades > 0 ? frame.q.shadowDist : 0;
    const motes = frame.q.index === 0 ? 5 : 12;
    const bt = s && s.beat && s.beat.on ? s.beat : null, beatP = bt ? bt.pulse || 0 : 0, beatD = bt ? bt.down || 0 : 0;
    if (WB.fxLight) WB.fxLight.begin(frame);
    for (let i = 0; i < bells.length; i++) {
      const B = bells[i];
      const rungNow = !!(vis && vis.has && vis.has(B.id));
      // pendulum (ω² = g/L), damping; the wind leans it and stirs it
      const w2 = 13, damp = 0.9;
      const gust = 0.5 + 0.5 * Math.sin(t * 0.7 + B.seed * 20);
      const fx = (wz / wl) * 0.05 * (ws + 0.4) * gust + 0.02 * Math.sin(t * 1.9 + B.seed * 7);
      const fz = -(wx / wl) * 0.05 * (ws + 0.4) * gust + 0.02 * Math.sin(t * 1.3 + B.seed * 11);
      B.vx += (-w2 * (B.ax - fx) - damp * B.vx) * dt; B.vz += (-w2 * (B.az - fz) - damp * B.vz) * dt;
      B.ax += B.vx * dt; B.az += B.vz * dt;
      if (B.ax > 0.9) B.ax = 0.9; if (B.ax < -0.9) B.ax = -0.9; if (B.az > 0.9) B.az = 0.9; if (B.az < -0.9) B.az = -0.9;
      const target = rungNow ? 1 : 0;
      B.rung += (target - B.rung) * Math.min(1, dt * (target ? 1.6 : 6));
      const glowT = rungNow ? 1 : 0.35;
      B.glow += (glowT - B.glow) * Math.min(1, dt * 2);
      B.flash = Math.max(0, B.flash - dt / 1.6); B.pulse = Math.max(0, B.pulse - dt / 0.9);
      const dx = B.x - ex, dy = B.y - ey, dz = B.z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      // beacon / column, glow, motes, the ring of light a ringing bell throws (WB.fxLight analytic volumes; visible far)
      const r = B.rung, fl = B.flash, pu = B.pulse, FL = WB.fxLight;
      if (B.wave >= 0) { B.wave += dt; if (B.wave > 2.4) B.wave = -1; }
      if (d < 3200 && FL) {
        const PALE = B.lp, RUNG = B.la, cr = PALE[0] + (RUNG[0] - PALE[0]) * r, cg = PALE[1] + (RUNG[1] - PALE[1]) * r, cb = PALE[2] + (RUNG[2] - PALE[2]) * r;
        // [fx] 6a: a beacon is a navigation mark, soft at every hour: a faint wide body of light above the silent bell
        // that fades out within ~80 m (min 7 px wide far away: a short soft glow, never a 1-px line), rising shimmer,
        // a few slow motes climbing it. A rung bell keeps only the small light at the bell (no column).
        const breath = 1 + (0.28 * beatP + 0.12 * beatD) * r;
        const sil = 1 - r;
        if (sil > 0.02) {
          const ks = (0.85 + 1.2 * fl) * sil;
          FL.shaft(B.x, B.top - 0.6, B.z, 0, 1, 0, 82, 1.3, 4.2, PALE[0] * ks, PALE[1] * ks, PALE[2] * ks, 1.6, B.seed, 0.5, -7);
        }
        const gk = (0.16 + 0.85 * r + 3 * fl + 1.1 * pu) * breath;
        FL.dot(B.x, B.y - BODY_C * SCALE, B.z, 0.55 + 0.45 * r + 1.6 * fl, cr * 0.5 * gk, cg * 0.5 * gk, cb * 0.5 * gk, 0.6);
        if (B.wave >= 0) {
          const u = B.wave / 2.4, e = 1 - (1 - u) * (1 - u), k = (1 - u) * (1 - u) * 2.4;
          groundWave(FL, B, 2 + 30 * e, 0.55 + 0.7 * u, RUNG[0] * k, RUNG[1] * k, RUNG[2] * k);   // [fx] 5b: follows the ground (was a flat ring the terrain cut)
          FL.ring(B.x, B.y + 1 + 5 * e, B.z, 0, 1, 0, 1.5 + 22 * e, 1.0 + 2.2 * u, RUNG[0] * k * 0.35, RUNG[1] * k * 0.35, RUNG[2] * k * 0.35, 0, B.seed + 0.5, -1, -1);
        }
        if (r > 0.05 && d < 300) {
          for (let m = 0; m < 5; m++) {         // rung: a few motes in the bell's paper colour breathing off the bell (≤ 8 m)
            const ph = MH[m * 2] + B.seed * 3, life = 4 + 2.5 * MH[m * 2 + 1], u = ((t / life + ph) % 1 + 1) % 1;
            const a = m * 2.39996 + MH[m * 2 + 1] * 4 + t * 0.15, rr = 0.3 + 0.9 * MH[m * 2];
            const fade = Math.sin(Math.PI * u) * r * 0.9 * breath;
            FL.dot(B.x + Math.cos(a) * rr * (1 + u), B.y - 0.4 + u * 8, B.z + Math.sin(a) * rr * (1 + u), 0.05, RUNG[0] * fade, RUNG[1] * fade, RUNG[2] * fade, 1.2);
          }
        }
        if (sil > 0.02 && d < 1100) {
          const nm = d < 250 ? motes : 4;        // silent: slow motes climbing the beacon, irregular (no dotted line)
          for (let m = 0; m < nm; m++) {
            const life = 11 + 7 * MH[m * 2 + 1], u = ((t / life + MH[m * 2] + B.seed) % 1 + 1) % 1, a = m * 2.4 + t * (0.12 + 0.1 * MH[m * 2]);
            const rr = (0.4 + 1.6 * MH[m * 2 + 1]) * (1 + 2.5 * u), fade = Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u) * sil * (d < 250 ? 0.9 : 2.2);
            FL.dot(B.x + Math.cos(a) * rr, B.top + u * 70, B.z + Math.sin(a) * rr, Math.max(0.07, d * 0.0024), PALE[0] * fade, PALE[1] * fade, PALE[2] * fade, 1.4);   // far: ~2 px, full light
          }
        }
        if (d < 400) {
          const L = (0.12 + 0.88 * r) * (1 + 2.5 * fl + 0.8 * pu);
          const c0 = r > 0.5 ? B.ll : B.ls;
          frame.addLight(B.x, B.y - BODY_C * SCALE - 0.2, B.z, c0[0] * L * 1.4, c0[1] * L * 1.4, c0[2] * L * 1.4, 10 + 6 * r + 8 * fl);
          if (B.wave >= 0) { const u = B.wave / 2.4, k = (1 - u) * 2.2; frame.addLight(B.x, B.gy + 3, B.z, RUNG[0] * k, RUNG[1] * k, RUNG[2] * k, 8 + 34 * u); }
        }
      }
      // instance matrix: pivot · swing · scale
      MT.identity(M); MT.translate(M, M, B.x, B.y, B.z); MT.rotateX(M, M, B.ax); MT.rotateZ(M, M, B.az); MT.scale(M, M, SCALE, SCALE, SCALE);
      const vis1 = d < 900 && frame.cullSphere(B.x, B.y - 2.1, B.z, 4.2);
      if (vis1) { write(data, nV, B); nV++; }
      if (d < sd) { write(sdata, nS, B); nS++; }
    }
    low = frame.q.index === 0; if (nV) I.update(data, nV); if (nS) IS.update(sdata, nS);
  },
  solid(shadow) {
    const n = shadow ? nS : nV; if (!n) return;
    g.program('props.bell', BELL_VS, BELL_FS, { defines: { SHADOW: !!shadow, Q_LOW: low && !shadow } }).use();
    (shadow ? smesh : mesh).draw(n);
  },
  dispose() { if (mesh) { mesh.dispose(); smesh.dispose(); I.dispose(); IS.dispose(); mesh = null; } },
  list: () => bells,
};
let low = false;
/** [fx] 5b: the ring of light a ringing bell throws over the ground, laid on the terrain: 32 seamless links of light at
    the surface + 1.3 m (W.surface per point, only while a wave runs), so a slope or a rise never cuts it. */
const GW = 32, GWY = new Float32Array(GW + 1);
function groundWave(FL, B, R, sig, r, g2, b) {
  const S = WB.world.surface;
  for (let i = 0; i <= GW; i++) {
    if (i === GW) { GWY[i] = GWY[0]; break; }
    const a = i / GW * TAU, x = B.x + Math.cos(a) * R, z = B.z + Math.sin(a) * R;
    const gs = S(x, z, B.gy + 12);
    GWY[i] = gs && gs.y > B.gy - 14 && gs.y < B.gy + 24 ? gs.y + 1.3 : B.gy + 1.3;
  }
  let px = B.x + R, py = GWY[0], pz = B.z;
  for (let i = 1; i <= GW; i++) {
    const a = i / GW * TAU, x = B.x + Math.cos(a) * R, z = B.z + Math.sin(a) * R, y = GWY[i];
    FL.seg(x, y, z, px, py, pz, sig, r, g2, b, 1, 0.5);
    px = x; py = y; pz = z;
  }
}
function write(buf, k, B) {
  const o = k * ST;
  for (let i = 0; i < 16; i++) buf[o + i] = M[i];
  buf[o + 16] = B.glow; buf[o + 17] = B.rung; buf[o + 18] = B.flash; buf[o + 19] = B.seed;
  buf[o + 20] = B.A[0]; buf[o + 21] = B.A[1]; buf[o + 22] = B.A[2]; buf[o + 23] = B.form;
  buf[o + 24] = B.B[0]; buf[o + 25] = B.B[1]; buf[o + 26] = B.B[2]; buf[o + 27] = B.pulse;
}
void api; void rim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
