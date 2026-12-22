/* Paper that moves in the wind and on the water (owner town, round 8a) — WB.lifeWind, drawn inside slot `life` (high/med; ≤ 8 draws).
   Placed by rule from the world's own props, so new regions get them without edits here:
     strings of big cut pennants (triangle · swallow-tail · fish) between neighbouring arena posts and between torii a few metres apart ·
     long streamers on the arena posts · cut curtains in hut doorways · pinwheels by huts, shrines and fence ends · a water wheel of
     cedar card where paddy or stream water runs beside a hamlet or a roofed bridge · kites on long threads (KITES below: swallow, fish,
     butterfly, eagle, centipede) over home, the lantern town and the terraces.
   All of them answer the ONE gust field `wbGust` (flora's fronts travelling downwind, uWind) with the place's own wind from
   `W.weatherAt`: a gust is seen crossing a hillside through grass, trees, flags and kites in turn. No shadows. docs/api/west.md §wind. */
(function (root) {
'use strict';
const WB = root.WB, M = WB.math, K = WB.props.card, { C, Acc, RIM, mixc, TAU } = K, MAT = WB.props.MAT;
const GW = { pennant: 16, rope: 17, pinwheel: 18, wheel: 19, noren: 20, streamer: 21, thread: 22, kite: 23 };
const PIN = [0, 1.3, 0.07], AXLE = [0, 1.5, 0];

const VS = `
#include <frame>
#include <florawind>
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;  // paper (red > 1.5: first paper of the instance, green > 1.5: second), distance to the cut edge (m)
layout(location=3) in vec2 aUv;   // 16 form + part, t (0 at the fixed edge … 1 free)
layout(location=4) in vec4 iA;    // world xyz, yaw
layout(location=5) in vec4 iB;    // pitch (rope), length (rope, x scale), size, group
layout(location=6) in vec4 iC;    // wind dir x, z (world), strength, seed
layout(location=7) in vec4 iD;    // sag (rope, m), form, light at night, –
layout(location=8) in vec4 iE;    // first paper | thread: foot minus kite
layout(location=9) in vec4 iF;    // second paper
centroid out vec3 vP; centroid out vec3 vN; centroid out vec4 vCol; centroid out float vGlow;
mat3 rY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
void main() {
  float form = floor(aUv.x / 16.0 + 0.01), part = floor(aUv.x - form * 16.0 + 0.01), t = aUv.y, grp = iB.w, size = iB.z, seed = iC.w, tm = uTime.x, ws = iC.z;
  if (abs(form - iD.y) > 0.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec3 p = aPos, n = aNrm, dw = vec3(iC.x, 0.0, iC.y), side = vec3(-iC.y, 0.0, iC.x), P;
  float gust = wbGust(iA.xz), g2 = wbGust(iA.xz - iC.xy * 6.0); gust = clamp(gust + (gust - g2) * 0.5, -0.2, 1.3);
  mat3 R = rY(iA.w);
  if (grp < 16.5 || (grp > 19.5 && grp < 20.5)) {                  // pennant, curtain: stiff paper hinged at the thread, blown out, rippling
    P = iA.xyz + R * (p * size); n = R * n;
    float k = pow(t, 1.2) * size * (grp > 19.5 ? 0.72 : 0.56), f = dot(P.xz, iC.xy);
    float wave = sin(f * 3.1 - tm * (6.0 + 4.0 * gust) + seed * 6.3 + t * 2.0) * 0.6 + sin(f * 6.3 + P.y * 3.0 - tm * 9.0 + seed * 3.1) * 0.4, blow = ws * (0.18 + 0.95 * gust) * (grp > 19.5 ? 0.5 : 1.0);
    P += dw * k * blow + side * k * 0.25 * wave * (0.3 + gust) + vec3(0.0, k * (blow * 0.38 + 0.05 * wave), 0.0); n = normalize(n + side * 0.5 * wave * t + vec3(0.0, -0.5 * blow * t, 0.0));
  } else if (grp < 17.5) {                                         // rope: a unit length along +x, stretched, sagging
    float u = p.x; R = R * rZ(iB.x); P = iA.xyz + R * vec3(u * iB.y, p.y - iD.x * 4.0 * u * (1.0 - u), p.z); n = R * n;
    P += (dw * 0.6 + vec3(0.0, 0.25, 0.0)) * 4.0 * u * (1.0 - u) * iD.x * (0.15 + 0.6 * gust) * ws;
  } else if (grp < 18.5) {                                         // pinwheel: turns with the wind's own clock, quickens in a gust
    if (part == 1.0) { float a = uWind.w * 5.0 * (0.5 + ws) + gust * 3.0 + seed * 6.2831; vec3 o = vec3(${PIN.map((v) => v.toFixed(3)).join(', ')}); p = o + rZ(a) * (p - o); n = rZ(a) * n; }
    P = iA.xyz + R * (p * size); n = R * n;
  } else if (grp < 19.5) {                                         // water wheel: turned by the water; the curls at its foot rise and fall
    if (part == 1.0) { float a = -tm * 0.55 + seed * 6.2831; vec3 o = vec3(${AXLE.map((v) => v.toFixed(3)).join(', ')}); p = o + rX(a) * (p - o); n = rX(a) * n; }
    else if (part == 2.0) p.y *= 0.82 + 0.22 * sin(tm * 2.6 + p.z * 3.0 + p.x * 5.0);
    P = iA.xyz + R * (p * size); n = R * n;
  } else if (grp < 21.5) {                                         // streamer: a long folded ribbon that flies downwind
    float x = p.x * size, b = clamp(ws * (0.25 + 0.8 * gust), 0.0, 1.0), wv = sin(p.x * 3.4 - tm * (4.6 + 2.0 * gust) + seed * 6.3) * 0.7 + sin(p.x * 6.1 - tm * 7.7 + seed * 2.0) * 0.3;
    P = iA.xyz + dw * (x * (0.5 + 0.45 * b)) + vec3(0.0, p.y * size - x * (0.72 - 0.62 * b) + 0.1 * x * wv, 0.0) + side * (0.16 * x * wv + p.z * size);
    n = normalize((n.z < 0.0 ? -1.0 : 1.0) * side + dw * 0.45 * wv);
  } else {                                                         // kite and its thread: one sway for both, so the thread always meets the kite
    vec3 sw = side * (sin(tm * 0.37 + seed * 9.0) * 3.2 + sin(tm * 0.91 + seed * 4.0) * 0.8) + vec3(0.0, sin(tm * 0.53 + seed * 5.0) * 1.7 + gust * 1.4, 0.0) + dw * gust * 1.8;
    if (grp < 22.5) {
      float u = p.x; vec3 q = iA.xyz + sw, B = iA.xyz + iE.xyz; P = mix(B, q, u) - vec3(0.0, iD.x * 4.0 * u * (1.0 - u), 0.0);
      float w = max(0.012, distance(P, uCamPos.xyz) * 0.0008); vec3 td = normalize(q - B), sd = normalize(cross(td, P - uCamPos.xyz) + vec3(1e-5));
      if (part < 0.5) { P += sd * (p.z * w); n = normalize(uCamPos.xyz - P); } else { P += vec3(0.0, p.y, 0.0) + dw * (p.z * (0.8 + 0.3 * sin(tm * 5.0 + u * 30.0))); n = side; }
    } else {
      if (iD.y > 3.5) { float wv = tm * 1.7 - part * 0.62 + seed * 6.0; p += vec3(cos(wv) * 0.1, sin(wv) * 0.13, 0.0) * part * 0.42; }
      else if (part == 2.0) p += vec3(sin(tm * 3.1 - t * 5.0 + seed * 7.0) * 0.32, 0.0, -0.5 - 0.3 * sin(tm * 2.3 - t * 4.0)) * t;   // tails
      else p.z -= t * t * (0.5 + 0.16 * sin(tm * 1.9 + seed * 6.0));                                                       // wings bent back by the wind
      R = R * rZ(0.16 * sin(tm * 0.37 + seed * 9.0 + 1.2)) * rX(iD.y > 3.5 ? 0.08 : -0.55 + 0.1 * sin(tm * 0.8 + seed * 3.0));
      P = iA.xyz + sw + R * (p * size); n = R * n;
    }
  }
  vP = P; vN = n; vGlow = iD.z;
  vCol = vec4(aCol.r > 1.5 ? iE.rgb * (aCol.r / 9.0) : aCol.g > 1.5 ? iF.rgb * (aCol.g / 9.0) : aCol.rgb, aCol.a * (grp > 22.5 || grp < 16.5 ? size : 1.0));
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const FS = `
#include <lighting>
#include <paper>
#include <fog>
centroid in vec3 vP; centroid in vec3 vN; centroid in vec4 vCol; centroid in float vGlow;
out vec4 oColor;
void main() {
  float nl2 = dot(vN, vN);   // [orch] 7a: guarded inputs, the output never below zero
  vec3 N = nl2 > 1e-10 ? vN * inversesqrt(nl2) : vec3(0.0, 1.0, 0.0); if (!gl_FrontFacing) N = -N;
  float px = fwidth(vCol.a) + 1e-4;
  vec3 alb = mix(${WB.colour.glsl(RIM)}, clamp(vCol.rgb, 0.0, 1.0), smoothstep(0.016, 0.016 + px, vCol.a));   // every cut edge is pale
  alb = wbDye(alb, wbSheet(wbPaperUV(vP, N)));
  vec3 c = wbShadePaper(alb, N, vP, 1.0, 0.8, alb * (vGlow * wbNight()));
  oColor = vec4(min(max(wbFog(c, vP), 0.0), 1024.0), 1.0);
}`;

// ------------------------------------------------------------------ the pieces
const A1 = (k) => [9 * k, 0, 0], B1 = (k) => [0, 9 * k, 0];   // papers of the instance, k = shade
/** One mesh from fn(A, T, Q): T(a, b, c, col, da, db, dc) a sheet seen from both sides, d = distance to the cut edge; A.part(form, part). t(x, y, z, part) = freedom. */
function geo(fn, tFn) {
  const A = Acc(); let code = 0; const tl = [];
  A.part = (form, part) => { code = form * 16 + part; A.tag(MAT.card); A.uFn = () => code; };
  const T = (a, b, c, col, da, db, dc, back) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return; n = n.map((x) => x / l);
    for (const s of [1, -1]) { const k = s < 0 && back ? back : col, i = A.v(...a, n[0] * s, n[1] * s, n[2] * s, k, da), j = A.v(...b, n[0] * s, n[1] * s, n[2] * s, k, db), m = A.v(...c, n[0] * s, n[1] * s, n[2] * s, k, dc); if (s > 0) A.I.push(i, j, m); else A.I.push(i, m, j); }
  };
  const Q = (a, b, c, d, col, da, db, dc, dd, back) => { T(a, b, c, col, da, db, dc, back); T(a, c, d, col, da, dc, dd, back); };
  A.part(0, 0); fn(A, T, Q); const m = A.out(), n = m.pos.length / 3;
  for (let i = 0; i < n; i++) { const c = A.U[i * 2]; m.uv[i * 2] = c; m.uv[i * 2 + 1] = tFn ? Math.max(0, Math.min(1, tFn(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], c % 16, Math.floor(c / 16)))) : 0; }
  void tl; return m;
}
/** A star-shaped cut sheet: outline pts [x, y], centre c, at depth z; the rim drawn by the shader. */
const cutS = (T, pts, c, z, col, back) => { const r = 0.2; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; T([c[0], c[1], z + 0.02], [p[0], p[1], z], [q[0], q[1], z], i & 1 ? col : col.map((v) => v * 0.93), r, 0, 0, back); } };
const mir = (pts) => pts.map(([x, y]) => [-x, y]).reverse();
const oval = (x, y, rx, ry, n) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; o.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); } return o; };

const GEO = {
  // 0 triangle · 1 swallow-tail · 2 fish; hinged at y 0, a hem of the second paper folded over the thread, a crease down the middle
  pennant: () => geo((A, T, Q) => {
    const sheet = (rows, col) => { for (let i = 0; i + 1 < rows.length; i++) { const [y0, w0, m0] = rows[i], [y1, w1, m1] = rows[i + 1], z = 0.018, c = col(i); for (const s of [-1, 1]) { const a = [s * w0, y0, 0], b = [0, y0 + (m0 || 0), z], e = [0, y1 + (m1 || 0), z], f = [s * w1, y1, 0], k = s < 0 ? c : c.map((v) => v * 0.9), last = i + 2 === rows.length; if (s < 0) Q(a, f, e, b, k, 0, 0, last ? 0 : w1, w0 || 0.02); else Q(b, e, f, a, k, w0 || 0.02, last ? 0 : w1, 0, 0); } } };
    A.part(0, 0); sheet([[0, 0.23], [-0.1, 0.19], [-0.32, 0.102], [-0.58, 0.004]], (i) => (i ? A1(1) : B1(1)));
    A.part(1, 0); sheet([[0, 0.2], [-0.1, 0.2], [-0.34, 0.2], [-0.62, 0.2, 0.2]], (i) => (i ? A1(1) : B1(1))); for (const s of [-1, 1]) T([0, -0.17, s * 0.024], [-0.07, -0.25, s * 0.024], [0.07, -0.25, s * 0.024], RIM, 1, 1, 1), T([0, -0.33, s * 0.024], [0.07, -0.25, s * 0.024], [-0.07, -0.25, s * 0.024], RIM, 1, 1, 1);
    A.part(2, 0); sheet([[0, 0.07], [-0.12, 0.15], [-0.3, 0.13], [-0.45, 0.04], [-0.64, 0.17, 0.07]], (i) => [B1(1), A1(1), A1(0.92), B1(1)][i]); for (const s of [-1, 1]) for (const e of [-1, 1]) { const q = oval(e * 0.075, -0.1, 0.026, 0.026, 5); for (let i = 1; i < 4; i++) T([q[0][0], q[0][1], s * 0.03], [q[i][0], q[i][1], s * 0.03], [q[i + 1][0], q[i + 1][1], s * 0.03], C.ink, 1, 1, 1); }
  }, (x, y) => -y / 0.6),
  rope: () => geo((A, T, Q) => { for (let i = 0; i < 12; i++) { const a = i / 12, b = (i + 1) / 12, c = i & 1 ? C.thread : C.lampRed; Q([a, -0.016, 0], [b, -0.016, 0], [b, 0.016, 0.006], [a, 0.016, 0.006], c, 1, 1, 1, 1); Q([a, 0, -0.016], [b, 0, -0.016], [b, 0.004, 0.016], [a, 0.004, 0.016], c, 1, 1, 1, 1); } }),
  // six folded vanes of two papers, a gold pin, a strip stick with a knot
  pinwheel: () => geo((A, T) => {
    A.tube([0, 0, 0], [0, 1.36, 0], 0.028, 0.022, 4, C.cedar, { col2: C.timber }); const [ox, oy, oz] = PIN; A.part(0, 1);
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6, q = (r, d, z) => [ox + Math.cos(a + d) * r, oy + Math.sin(a + d) * r, oz + z], o = q(0, 0, 0), t0 = q(0.34, 0, 0.0), t1 = q(0.3, 0.72, 0.0), f = q(0.15, 0.62, 0.075); T(o, t0, t1, k & 1 ? A1(1) : A1(0.9), 0.1, 0, 0); T(o, t1, f, k & 1 ? B1(1) : B1(0.9), 0.1, 0, 0.03); T(f, t1, t0, RIM, 1, 1, 1); }
    K.octa(A, ox, oy, oz + 0.08, 0.045, 0.045, C.gold);
  }),
  // r 1.5, 0.5 wide, axle along x: two flat rings, eight spokes, eight paddles; the trestle; white curls where it meets the water
  wheel: () => geo((A, T, Q) => {
    const at = (a, r, x) => [x, AXLE[1] + Math.sin(a) * r, Math.cos(a) * r]; A.part(0, 1);
    for (const x of [-0.27, 0.27]) { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = (i + 1) / 16 * TAU; Q(at(a, 1.24, x), at(b, 1.24, x), at(b, 1.5, x), at(a, 1.5, x), i & 1 ? C.cedar : C.straw, 1, 1, 1, 1); Q(at(a, 1.5, x - 0.03), at(b, 1.5, x - 0.03), at(b, 1.5, x + 0.03), at(a, 1.5, x + 0.03), RIM, 1, 1, 1, 1); } for (let k = 0; k < 8; k++) { const a = (k + 0.5) * TAU / 8; A.beam(at(a, 0.1, x), at(a, 1.3, x), 0.05, 0.13, k & 1 ? C.timber : C.cedar); } }
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8, c = k & 1 ? C.lampRed : C.straw; Q(at(a, 1.14, -0.36), at(a, 1.14, 0.36), at(a - 0.05, 1.76, 0.36), at(a - 0.05, 1.76, -0.36), c, 0, 0, 0, 0); for (const d of [-0.014, 0.014]) Q(at(a + d, 1.17, -0.33), at(a + d, 1.17, 0.33), at(a - 0.05 + d, 1.73, 0.33), at(a - 0.05 + d, 1.73, -0.33), c, 1, 1, 1, 1); }
    A.tube([-0.62, AXLE[1], 0], [0.62, AXLE[1], 0], 0.12, 0.12, 8, C.gold, { col2: C.goldD, both: true }); A.part(0, 0);
    for (const x of [-0.52, 0.52]) { for (const s of [-1, 1]) A.beam([x, -0.4, s * 0.62], [x, AXLE[1] + 0.12, s * 0.04], 0.1, 0.16, C.timber); A.box(x, 0.55, 0, 0.08, 0.14, 0.98, C.cedar); }
    A.part(0, 2); for (let i = 0; i < 7; i++) { const x = -0.45 + i * 0.15, z0 = (i & 1 ? 1 : -1) * (0.25 + 0.12 * (i % 3)), s = i & 1 ? 1 : -1, r = 0.2 + 0.05 * (i % 3); let u = null; for (let j = 0; j <= 7; j++) { const a = -0.4 + j * 0.62, q = r * (1 - j * 0.09), v = [x, 0.42 + Math.sin(a - 1.2) * q * 1.4, z0 + s * (0.16 + Math.cos(a - 1.2) * q)]; if (u) Q([x - 0.09, u[1], u[2]], [x + 0.09, u[1], u[2]], [x + 0.09, v[1], v[2]], [x - 0.09, v[1], v[2]], j & 1 ? C.white : mixc(C.white, C.aqua, 0.35), 1, 1, 1, 1); u = v; } }
  }),
  // a curtain of three panels with a cut moon, on a strip rod
  noren: () => geo((A, T, Q) => {
    A.beam([-0.76, 0.03, 0], [0.76, 0.03, 0], 0.05, 0.06, C.cedar);
    for (let q = 0; q < 3; q++) { const x0 = -0.68 + q * 0.46, x1 = x0 + 0.43, xm = (x0 + x1) / 2; for (let j = 0; j < 4; j++) { const y0 = -j / 4 * 0.78, y1 = -(j + 1) / 4 * 0.78, c = j === 3 ? B1(1) : A1(q === 1 ? 1 : 0.94), e = j === 3 ? 0 : 0.2; Q([x0, y0, 0], [x0, y1, 0], [xm, y1, 0.02], [xm, y0, 0.02], c, 0, 0, e, 0.2); Q([xm, y0, 0.02], [xm, y1, 0.02], [x1, y1, 0], [x1, y0, 0], c.map((v) => v * 0.92), 0.2, e, 0, 0); } }
    for (const z of [-0.012, 0.034]) { const o = oval(0, -0.32, 0.15, 0.15, 10); for (let i = 0; i < 10; i++) T([0, -0.32, z], [...o[i], z], [...o[(i + 1) % 10], z], C.cream, 1, 1, 1); }
  }, (x, y) => -y / 0.78),
  // a folded ribbon 2.6 × 0.24 m, two papers, a notched end
  streamer: () => geo((A, T, Q) => { const n = 9; for (let i = 0; i < n; i++) { const a = i / n * 2.6, b = (i + 1) / n * 2.6, z = (k) => (k & 1 ? 0.03 : -0.03), l = i === n - 1; Q([a, -0.12, z(i)], [b, -0.12, z(i + 1)], [l ? b - 0.14 : b, 0, z(i + 1)], [a, 0, z(i)], i % 3 ? A1(i & 1 ? 1 : 0.92) : B1(1), 0, 0, l ? 0 : 0.12, 0.12); Q([a, 0, z(i)], [l ? b - 0.14 : b, 0, z(i + 1)], [b, 0.12, z(i + 1)], [a, 0.12, z(i)], i % 3 ? A1(i & 1 ? 1 : 0.92) : B1(1), 0.12, l ? 0 : 0.12, 0, 0); } }),
  // the kite's thread: a hair-thin ribbon towards the eye, small slips tied to it
  thread: () => geo((A, T, Q) => { for (let i = 0; i < 12; i++) Q([i / 12, 0, -1], [(i + 1) / 12, 0, -1], [(i + 1) / 12, 0, 1], [i / 12, 0, 1], C.lampRed, 1, 1, 1, 1); A.part(0, 1); for (let i = 0; i < 7; i++) { const u = 0.2 + i * 0.11, c = [C.white, C.lampRed, C.lampGold][i % 3]; T([u, 0, 0], [u, -0.2, 0.42], [u, 0.14, 0.38], c, 0.1, 0.02, 0.02); } }),
  // 0 swallow · 1 fish · 2 butterfly · 3 eagle · 4 centipede. Face +z (to the hand), top +y; parts: 0 body and wings (t = |x| share) · 2 tails
  kite: () => geo((A, T, Q) => {
    const S = (pts, c, z, col, back) => cutS(T, pts, c, z, col, back), two = (pts, c, z, col, back) => { S(pts, c, z, col, back); S(mir(pts), [-c[0], c[1]], z, col, back); }, dot = (x, y, r, z, col) => { for (const k of [z, -z]) S(oval(x, y, r, r, 8), [x, y], k, col); };
    const tail = (x, y, w, L, col, col2) => { for (let i = 0; i < 6; i++) Q([x - w, y - i * L / 6, 0], [x - w, y - (i + 1) * L / 6, 0], [x + w, y - (i + 1) * L / 6, 0], [x + w, y - i * L / 6, 0], i & 1 ? col2 : col, 0.05, 0.05, 0.05, 0.05); };
    A.part(0, 0);
    two([[0.1, 0.42], [0.7, 0.62], [1.35, 0.6], [1.75, 0.3], [1.62, -0.1], [1.2, -0.02], [0.75, -0.12], [0.1, -0.2]], [0.85, 0.22], 0, A1(1)); two([[0.35, 0.3], [0.9, 0.44], [1.3, 0.36], [1.1, 0.14], [0.6, 0.08]], [0.85, 0.27], 0.03, B1(1)); two([[0.35, 0.3], [0.9, 0.44], [1.3, 0.36], [1.1, 0.14], [0.6, 0.08]], [0.85, 0.27], -0.03, B1(1));
    S([[0, 0.98], [0.2, 0.9], [0.26, 0.7], [0.2, 0.5], [0.3, 0.2], [0.22, -0.35], [0, -0.5], [-0.22, -0.35], [-0.3, 0.2], [-0.2, 0.5], [-0.26, 0.7], [-0.2, 0.9]], [0, 0.2], 0.05, C.cream); S(oval(0, 0.02, 0.17, 0.24, 8), [0, 0.02], 0.08, B1(1)); dot(0.1, 0.74, 0.05, 0.1, C.ink); dot(-0.1, 0.74, 0.05, 0.1, C.ink); two([[0.04, -0.35], [0.24, -0.42], [0.62, -1.35], [0.34, -1.2], [0.2, -1.42]], [0.27, -0.95], 0.01, A1(0.95)); A.part(0, 2); tail(0.42, -1.25, 0.035, 1.6, B1(1), C.cream); tail(-0.42, -1.25, 0.035, 1.6, B1(1), C.cream);
    A.part(1, 0); S([[0, 1.05], [0.36, 0.85], [0.52, 0.4], [0.46, -0.1], [0.2, -0.55], [-0.2, -0.55], [-0.46, -0.1], [-0.52, 0.4], [-0.36, 0.85]], [0, 0.3], 0, A1(1)); for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - (r & 1); i++) { const x = (i - (2 - (r & 1)) / 2) * 0.28, y = 0.42 - r * 0.24; for (const z of [0.035, -0.015]) S(oval(x, y, 0.12, 0.1, 6), [x, y], z, B1(1)); } two([[0.42, 0.5], [1.05, 0.62], [0.92, 0.3], [1.0, 0.02], [0.44, 0.16]], [0.7, 0.33], -0.02, B1(1)); dot(0.2, 0.74, 0.1, 0.05, C.white); dot(-0.2, 0.74, 0.1, 0.05, C.white); dot(0.2, 0.74, 0.055, 0.07, C.ink); dot(-0.2, 0.74, 0.055, 0.07, C.ink);
    two([[0.02, -0.5], [0.3, -0.55], [0.95, -1.35], [0.5, -1.25], [0.3, -1.5], [0.02, -1.0]], [0.3, -0.95], 0.01, B1(1)); A.part(1, 2); tail(0.6, -1.25, 0.03, 1.3, A1(1), C.cream); tail(-0.6, -1.25, 0.03, 1.3, A1(1), C.cream);
    A.part(2, 0); two([[0.08, 0.25], [0.5, 0.95], [1.15, 1.2], [1.62, 0.95], [1.55, 0.45], [1.0, 0.1], [0.08, 0.02]], [0.9, 0.6], 0, A1(1)); two([[0.08, 0.0], [0.9, 0.02], [1.3, -0.35], [1.1, -0.85], [0.7, -0.8], [0.3, -0.45]], [0.75, -0.38], -0.02, B1(1)); for (const s of [-1, 1]) { dot(s * 1.05, 0.72, 0.2, 0.035, B1(1)); dot(s * 1.05, 0.72, 0.09, 0.055, C.cream); dot(s * 0.8, -0.42, 0.14, 0.035, C.cream); A.beam([s * 0.04, 0.55, 0], [s * 0.3, 1.0, 0.02], 0.03, 0.02, C.ink); }
    S([[0, 0.62], [0.12, 0.45], [0.13, 0.05], [0.06, -0.6], [-0.06, -0.6], [-0.13, 0.05], [-0.12, 0.45]], [0, 0.1], 0.05, C.ink.map((v, i) => v + 0.06 * (3 - i))); A.part(2, 2); tail(0.85, -0.78, 0.03, 1.5, A1(1), C.cream); tail(-0.85, -0.78, 0.03, 1.5, A1(1), C.cream);
    A.part(3, 0); two([[0.1, 0.45], [0.8, 0.72], [1.7, 0.62], [2.3, 0.2], [2.0, 0.24], [2.02, -0.02], [1.72, 0.1], [1.7, -0.18], [1.35, 0.0], [0.8, -0.2], [0.1, -0.25]], [1.05, 0.24], 0, A1(1)); for (const z of [0.03, -0.03]) two([[0.3, 0.36], [0.85, 0.52], [1.45, 0.46], [1.2, 0.24], [0.4, 0.14]], [0.85, 0.34], z, B1(1));
    S([[0, 0.92], [0.17, 0.8], [0.18, 0.55], [0.26, 0.2], [0.18, -0.4], [-0.18, -0.4], [-0.26, 0.2], [-0.18, 0.55], [-0.17, 0.8]], [0, 0.2], 0.05, A1(0.85)); S([[0, 0.78], [0.08, 0.68], [0, 0.5], [-0.08, 0.68]], [0, 0.66], 0.09, C.gold); S([[-0.16, -0.36], [0.16, -0.36], [0.5, -1.1], [0.25, -0.98], [0, -1.16], [-0.25, -0.98], [-0.5, -1.1]], [0, -0.75], 0.01, B1(1));
    // centipede: a round head with horns, nine discs on two threads, a feather to each side
    for (let k = 0; k < 10; k++) { A.part(4, k); const z = -k * 0.72, r = (k ? 0.36 : 0.46) * (1 - k * 0.035), c = k & 1 ? B1(1) : A1(1); S(oval(0, 0, r, r, 10), [0, 0], z, c, k & 1 ? A1(1) : B1(1)); for (const s of [-1, 1]) { T([s * r * 0.9, 0.03, z], [s * (r + 0.72), 0.1, z], [s * r * 0.9, -0.05, z], k & 1 ? C.lampGold : C.cream, 0.05, 0.02, 0.05); } if (k < 9) for (const y of [0.9, -0.9]) Q([-0.012, y * r, z], [0.012, y * r, z], [0.012, y * r * 0.96, z - 0.72], [-0.012, y * r * 0.96, z - 0.72], C.lampRed, 1, 1, 1, 1);
      if (!k) { for (const s of [-1, 1]) { S(oval(s * 0.17, 0.1, 0.1, 0.1, 8), [s * 0.17, 0.1], 0.04, C.white); S(oval(s * 0.17, 0.1, 0.05, 0.05, 6), [s * 0.17, 0.1], 0.07, C.ink); T([s * 0.12, 0.42, 0], [s * 0.42, 0.95, 0], [s * 0.3, 0.36, 0], C.gold, 0.05, 0.02, 0.05); } S([[-0.24, -0.14], [0, -0.1], [0.24, -0.14], [0.14, -0.3], [-0.14, -0.3]], [0, -0.2], 0.05, C.lampRed); } }
  }, (x, y, z, part, form) => (form === 4 ? 0 : part === 2 ? -(y + (form === 0 ? 1.25 : form === 1 ? 1.25 : 0.78)) / 1.6 : Math.abs(x) / 2.3)),
};

// ------------------------------------------------------------------ placement by rule (deterministic, from W)
/** The three papers of a place: strings, streamers and curtains take turns with them. */
const PAPERS = { home: ['vermilion', 'cream', 'jade'], lanterns: ['lampOrange', 'cream', 'indigoL'], terraces: ['lampRed', 'lampGold', 'jade'], maple: ['aqua', 'cream', 'amber'], vista: ['lampGold', 'white', 'azalea'], wisteria: ['lilac', 'cream', 'lampGold'], pillars: ['jade', 'white', 'amber'], ridge: ['azalea', 'white', 'azure'], mirror: ['coral', 'white', 'aqua'], frost: ['azure', 'white', 'amber'], moon: ['azure', 'white', 'lampCream'] };
/** Kites: [region, x, z of the hand, kind 0 swallow · 1 fish · 2 butterfly · 3 eagle · 4 centipede, two papers, size, thread (m)]. */
const KITES = [
  ['home', -38, -148, 0, 'azureD', 'vermilion', 1.7, 34], ['home', 27, -132, 2, 'azalea', 'lampGold', 1.6, 30], ['home', 34, 126, 1, 'vermilion', 'lampGold', 1.6, 32], ['home', -60, -96, 4, 'jade', 'lampGold', 1.5, 40],
  ['lanterns', 452, -1774, 1, 'lampRed', 'lampGold', 1.8, 34], ['lanterns', 488, -1806, 0, 'azure', 'lampOrange', 1.9, 42], ['lanterns', 505, -1764, 4, 'lampOrange', 'cream', 1.6, 46], ['lanterns', 436, -1826, 2, 'azalea', 'lampGold', 1.7, 36],
  ['terraces', 926, -826, 3, 'cedar', 'cream', 1.9, 44], ['terraces', 950, -852, 0, 'vermilion', 'cream', 1.7, 34], ['terraces', 902, -806, 2, 'aqua', 'azalea', 1.6, 36],
];
let items = null;
function place() {
  const W = WB.world, out = [], WX = { wind: { x: 0, z: 0 } }, made = WB.colour.made, props = [], pap = (isl, i) => { const t = PAPERS[isl.region] || PAPERS.home; return made[t[((i % 3) + 3) % 3]]; };
  for (const isl of W.islands) for (const p of W.props(isl)) props.push({ p, isl });
  const wind = (x, y, z) => { W.weatherAt(x, y, z, WX); const l = Math.hypot(WX.wind.x, WX.wind.z) || 1; return [WX.wind.x / l, WX.wind.z / l, Math.min(1.2, 0.35 + l)]; };
  const h = (x, z, s) => M.hash2(Math.round(x * 3), Math.round(z * 3), s);
  const add = (g, x, y, z, yaw, size, w, seed, a, b, o) => out.push(Object.assign({ g, x, y, z, yaw, pitch: 0, len: 1, size, w, sag: 0, form: 0, lit: 0, seed, a, b }, o));
  const line = (a, b, sag, seed, isl) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx) * -1, w = wind((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2), n = Math.max(3, Math.round(L / 0.62)), form = (seed * 5 | 0) % 3;
    add(GW.rope, a[0], a[1], a[2], yaw, 1, w, seed, C.thread, C.thread, { pitch: Math.atan2(dy, L), len: Math.hypot(L, dy), sag });
    for (let i = 1; i < n; i++) { const u = i / n, x = a[0] + dx * u, y = a[1] + dy * u - sag * 4 * u * (1 - u), z = a[2] + dz * u; add(GW.pennant, x, y, z, yaw, 0.86 + 0.24 * h(x, z, 5), w, h(x, z, 6), pap(isl, i), pap(isl, i + 1), { form: i % 4 === 2 ? (form + 1) % 3 : form }); }
  };
  // strings: arena posts that stand 6–26 m apart (each post links to its nearest neighbour only); a streamer on every post
  const posts = props.filter((q) => q.p.kind === 'post'), top = (p) => 0.2 + 2.2 + (p.h || 2.4) * 1.6 - 0.5;
  for (const a of posts) {
    { const w = wind(a.p.x, a.p.y, a.p.z), s = h(a.p.x, a.p.z, 41), i = s * 3 | 0; add(GW.streamer, a.p.x, a.p.y + top(a.p) + 0.3, a.p.z, 0, 0.9 + 0.35 * h(a.p.x, a.p.z, 42), w, s, pap(a.isl, i), pap(a.isl, i + 1)); }
    let best = null, bd = 1e9; for (const b of posts) { if (a === b) continue; const d = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z); if (d < bd) { bd = d; best = b; } }
    if (!best || bd < 6 || bd > 26 || (a.p.x > best.p.x)) continue;
    line([a.p.x, a.p.y + top(a.p), a.p.z], [best.p.x, best.p.y + top(best.p), best.p.z], 0.04 * bd + 0.25, h(a.p.x, a.p.z, 7), a.isl);
  }
  // over paths: torii in a row 5–14 m apart carry a string between their lintels (every other pair)
  const torii = props.filter((q) => q.p.kind === 'torii'), done = new Set();
  for (const a of torii) {
    let b = null, d = 1e9; for (const q of torii) { if (q === a) continue; const e = Math.hypot(a.p.x - q.p.x, a.p.z - q.p.z); if (e < d) { d = e; b = q; } }
    if (!b || done.has(b) || done.has(a) || d < 5 || d > 14 || h(a.p.x + b.p.x, a.p.z + b.p.z, 9) > 0.6) continue;
    done.add(a); done.add(b); line([a.p.x, a.p.y + 3.15 * (a.p.s || 1), a.p.z], [b.p.x, b.p.y + 3.15 * (b.p.s || 1), b.p.z], 0.05 * d + 0.2, h(a.p.x, b.p.z, 8), a.isl);
  }
  const pin = (x, z, y0, s, isl) => { const g = W.surface(x, z, y0 + 3); if (!g) return; const w = wind(x, g.y, z), i = h(x, z, 13) * 9 | 0; add(GW.pinwheel, x, g.y - 0.1, z, Math.atan2(-w[0], -w[1]), s, w, h(x, z, 13), pap(isl, i), pap(isl, i + 1)); };
  // huts: a curtain in the doorway, pinwheels by the door; pinwheels at shrines and at some fence ends
  for (const { p, isl } of props) {
    if (p.kind === 'hut') {
      const s = p.s || 1, c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0), at = (lx, lz) => [p.x + s * (c * lx + sn * lz), p.z + s * (-sn * lx + c * lz)], [dx, dz] = at(0, 1.72), i = h(dx, dz, 3) * 3 | 0;
      add(GW.noren, dx, p.y + s * 2.5, dz, p.rot || 0, s, wind(dx, p.y, dz), h(dx, dz, 3), pap(isl, i), pap(isl, i + 1));
      for (const [lx, lz] of [[1.6, 2.8], [-1.9, 2.6], [2.6, 1.0]]) if (h(p.x + lx, p.z + lz, 11) <= 0.7) { const [px, pz] = at(lx, lz); pin(px, pz, p.y, 0.95 + 0.3 * h(px, pz, 12), isl); }
    } else if (p.kind === 'shrine' || p.kind === 'fence') { const sh = p.kind === 'shrine'; if (h(p.x, p.z, 21) > (sh ? 0.8 : 0.22)) continue; const a = (p.rot || 0) + 1.2, r = sh ? 1.8 : 0.3; pin(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, p.y, 0.9 + 0.3 * h(p.x, p.z, 22), isl); }
  }
  // a water wheel: paddy or stream water within 45 m of a hamlet hut or a roofed bridge, at the edge of the water
  const Cv = {}, wheelAt = [];
  for (const { p } of props) {
    if (!(p.kind === 'hut' || p.kind === 'bridge' && p.roof) || wheelAt.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 160)) continue;
    let found = null;
    for (let r = 8; r <= 45 && !found; r += 6) for (let k = 0; k < 16 && !found; k++) {
      const a = k * TAU / 16 + r, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, s = W.surface(x, z, p.y + 20); if (!s) continue;
      W.cover(s.island, x, z, Cv);
      if (Cv.water > 0.6 && Cv.m > 6) { // the axle along the contour (across the fall line): the slope's own direction
        const s2 = W.surface(x + 2, z, p.y + 20), s3 = W.surface(x, z + 2, p.y + 20); found = { x, z, y: Cv.waterY - 0.55, yaw: Math.atan2(s2 ? s2.y - s.y : 0, s3 ? s3.y - s.y : 0) + Math.PI / 2 };
      }
    }
    if (found) { wheelAt.push([found.x, found.z]); add(GW.wheel, found.x, found.y, found.z, found.yaw, 1, [1, 0, 1], h(found.x, found.z, 31), C.cedar, C.cream); }
  }
  // kites: the hand is a roof ridge or a peg in the ground; thread at about 52° downwind
  for (const [reg, x0, z0, form, a, b, size, L] of KITES) {
    let x = x0, z = z0, y = null; if (reg === 'lanterns') { let bd = 1e9; for (const { p } of props) if (p.kind === 'westhouse') { const d = Math.hypot(p.x - x0, p.z - z0); if (d < bd) { bd = d; x = p.x; z = p.z; y = p.y + (p.h || 3) + 2.4; } } }
    if (y === null) { const s = W.surface(x, z, 400); if (!s) continue; y = s.y; }
    const w = wind(x, y + 25, z), kx = x + w[0] * L * 0.62, ky = y + L * 0.79, kz = z + w[1] * L * 0.62, seed = h(x0, z0, 51), yaw = Math.atan2(-w[0], -w[1]);
    add(GW.kite, kx, ky, kz, yaw, size, w, seed, made[a], made[b], { form, lit: 1.7 }); add(GW.thread, kx, ky, kz, yaw, 1, w, seed, [x - kx, y - ky, z - kz], C.white, { sag: L * 0.05, len: L });
  }
  return out;
}

// ------------------------------------------------------------------ GL: one mesh and one instance list per group
const ST = 24, FAR = { pennant: 170, rope: 170, pinwheel: 130, wheel: 420, noren: 150, streamer: 260, thread: 420, kite: 900 };
let g = null, prog = null, sets = null;
function init(gg) {
  g = gg; prog = g.program('wb.life.wind', VS, FS); if (!items) items = place();
  sets = []; for (const k in GW) { const list = items.filter((it) => it.g === GW[k]); if (!list.length) continue; const I = g.instances([4, 5, 6, 7, 8, 9].map((loc) => ({ loc, size: 4 })), list.length); sets.push({ list, far: FAR[k], I, mesh: g.mesh(GEO[k](), { instances: I }), buf: new Float32Array(list.length * ST), n: 0, r: k === 'kite' ? 7 : k === 'streamer' ? 3.2 : 2.5 }); }
}
function update(frame) {
  if (!sets) return; const e = frame.eye, low = frame.q.name === 'low';
  for (const S of sets) {
    S.n = 0; if (low) continue; const buf = S.buf;
    for (const it of S.list) {
      const d = Math.hypot(it.x - e[0], it.y - e[1], it.z - e[2]); if (d > S.far || !frame.cullSphere(it.x, it.y, it.z, it.len > 1 ? it.len : S.r)) continue;
      const o = S.n++ * ST; buf[o] = it.x; buf[o + 1] = it.y; buf[o + 2] = it.z; buf[o + 3] = it.yaw; buf[o + 4] = it.pitch; buf[o + 5] = it.len; buf[o + 6] = it.size; buf[o + 7] = it.g;
      buf[o + 8] = it.w[0]; buf[o + 9] = it.w[1]; buf[o + 10] = it.w[2]; buf[o + 11] = it.seed; buf[o + 12] = it.sag; buf[o + 13] = it.form; buf[o + 14] = it.lit; buf[o + 15] = 0;
      buf[o + 16] = it.a[0]; buf[o + 17] = it.a[1]; buf[o + 18] = it.a[2]; buf[o + 19] = 0; buf[o + 20] = it.b[0]; buf[o + 21] = it.b[1]; buf[o + 22] = it.b[2]; buf[o + 23] = 0;
    }
    if (S.n) S.I.update(buf, S.n);
  }
}
function opaque() { let on = false; if (sets) for (const S of sets) if (S.n) { if (!on) { g.state(g.OPAQUE); prog.use(); on = true; } S.mesh.draw(S.n); } }
function shadow() {}
WB.lifeWind = { init, update, opaque, shadow, place: () => (items = items || place()), get items() { return items; }, GW, GEO };
})(typeof globalThis !== 'undefined' ? globalThis : this);
