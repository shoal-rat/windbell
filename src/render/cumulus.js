/* the hung clouds (owner: sky; docs/api/sky.md §clouds): cards of cut paper, three or four sheets one behind the other.
   · 16 designs in four characters — loaf (low, wide), heap (broad dome), shelf (long, flat), scrap — 2 … 5 × as wide as high, built from
     round heads of mixed sizes over a knife-cut foot; each sheet's outline is baked once into a small distance map (one texel read per
     sheet: sharp at any size, no textures shipped).
   · three crowds: BANKS high over the world (a big one with its companions, empty sky between the groups), the low HORIZON banks standing
     in the sea of cloud, and STAGE clouds hung among the islands on two threads that run up out of the picture and sway a little.
   · the salt lake (water-mirror.js draws the dome with a reflected ray): WB.skyCumulus.mirror(P) uploads the cards nearest that view;
     the dome's WB_CU_LOOP path draws them. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};

// ------------------------------------------------------------------ the designs (object units: width 2, foot at y 0)
const NX = 192, NY = 96, X0 = -1.16, X1 = 1.16, Y0 = -0.06, Y1 = 1.10, NL = 4;
// sheets back → front: [half spread, tallest head, heads, shift]; r: head radii min, max · print: 0 none 1 a line along the edge 2 waves 3 hemp leaf
const KIND = {
  loaf:  { top: 0.60, r: [0.17, 0.30], print: [1, 0, 2, 1], L: [[0.42, 0.60, 3, 0.16], [0.66, 0.50, 4, -0.12], [0.86, 0.38, 6, 0.06], [1.00, 0.25, 7, 0]] },
  heap:  { top: 0.92, r: [0.17, 0.36], print: [0, 1, 1, 3], L: [[0.40, 0.92, 2, 0.10], [0.62, 0.74, 4, -0.10], [0.84, 0.52, 5, 0.08], [1.00, 0.31, 6, 0]] },
  shelf: { top: 0.40, r: [0.10, 0.22], print: [2, 1, 0, 1], L: [null, [0.40, 0.40, 3, -0.36], [0.74, 0.29, 5, 0.18], [1.00, 0.16, 8, 0]] },
  scrap: { top: 0.56, r: [0.20, 0.34], print: [0, 1, 0, 0], L: [null, null, [0.56, 0.56, 3, 0.12], [0.94, 0.34, 4, 0]] },
};
const ORDER = ['loaf', 'loaf', 'loaf', 'loaf', 'loaf', 'heap', 'heap', 'heap', 'heap', 'heap', 'shelf', 'shelf', 'shelf', 'scrap', 'scrap', 'scrap'], ND = ORDER.length;
const SET = (() => {
  const rng = WB.math.rng(90211), list = [], by = {};
  ORDER.forEach((id, i) => {
    const K = KIND[id], sheets = [], v = 0.86 + 0.28 * rng(), side = rng() < 0.5 ? -1 : 1;
    for (let k = 0; k < NL; k++) {
      const S = K.L[k]; if (!S) { sheets.push(null); continue; }
      const [w, h, n, sh] = S, heads = [], big = Math.floor(rng() * n), cx = sh * side * (0.7 + 0.6 * rng());
      for (let j = 0; j < n; j++) {
        const u = n > 1 ? j / (n - 1) * 2 - 1 : 0, dome = 1 - 0.62 * Math.pow(Math.abs(u + 0.25 * side * (rng() - 0.3)), 1.8);
        const hh = h * v * Math.max(0.42, dome) * (0.80 + 0.3 * rng()) * (j === big ? 1.08 : 1);
        const r = Math.min(Math.max(K.r[0] + (K.r[1] - K.r[0]) * (j === big ? 1 : rng() * rng()), hh * 0.46), hh * 0.98, w * 0.62);   // never a neck: a head is at least half as broad as it stands high
        heads.push([cx * (1 - w * 0.6) + u * Math.max(0, w - r) + (Math.abs(u) < 0.9 ? (rng() - 0.5) * 0.10 : 0), r, Math.max(hh, r)]);
      }
      sheets.push(heads);
    }
    let top = 0; for (const s of sheets) if (s) for (const q of s) top = Math.max(top, q[2]);
    list.push({ id, sheets, top, print: K.print[i % 4] }); (by[id] = by[id] || []).push(i);
  });
  return { list, by };
})();
function bakeSdf(g) {
  const data = new Float32Array(NX * NY * ND * 4);
  for (let d = 0; d < ND; d++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + 0.5) / NX * (X1 - X0), y = Y0 + (j + 0.5) / NY * (Y1 - Y0), o = ((d * NY + j) * NX + i) * 4;
    for (let k = 0; k < NL; k++) {
      const S = SET.list[d].sheets[k]; let m = 9;
      if (S) for (const [cx, r, h] of S) { const qx = x - cx, qy = y - Math.min(Math.max(y, 0), h - r); m = Math.min(m, Math.sqrt(qx * qx + qy * qy) - r); }
      data[o + k] = m;
    }
  }
  return g.textureArray({ w: NX, h: NY, layers: ND, format: 'rgba16f', data, filter: 'linear', wrap: 'clamp' });
}
const TOPS = new Float32Array(ND * 4); SET.list.forEach((c, i) => { TOPS[i * 4] = c.top; TOPS[i * 4 + 1] = c.print; });

// ------------------------------------------------------------------ the paper cloud (shared by the cards and the mirror loop)
const CG = (c) => WB.colour.glsl(c);
WB.glsl.cuFrame = `
#include <frame>
/** The upright frame of a card seen from ro: R across, U up, N toward the eye (it tips forward when it hangs high overhead). */
void cuFrame(vec3 ro, vec4 A, vec4 B, vec4 C, out vec3 Pv, out vec3 R, out vec3 U, out vec3 N) {
  Pv = A.xyz + vec3(0.0, C.w * A.w * 0.5 * B.x, 0.0);
  vec3 vm = Pv - ro; float dm = max(length(vm), 1e-3), e = vm.y / dm;
  vec2 cr = normalize(vec2(uView[0][0], uView[2][0]) + 1e-6);         // the feet lie level across the picture
  vec2 tc = ro.xz - Pv.xz; vec3 nh = vec3(-cr.y, 0.0, cr.x); if (dot(nh.xz, tc) < 0.0) nh = -nh;
  R = vec3(nh.z, 0.0, -nh.x);
  float tilt = C.y > 0.5 ? 0.0 : smoothstep(0.25, 0.9, abs(e));
  N = normalize(mix(nh, normalize(-vm / dm - R * dot(-vm / dm, R)), tilt)); U = cross(N, R);
}
`;
WB.glsl.cuLight = `
#include <cuFrame>
#include <fog>
#include <paper>
uniform highp sampler2DArray uCuSdf;
uniform vec4 uCuTop[${ND}];          // x height of the design (object units), y its print
float cuD(vec2 p, float ind, int k) { return texture(uCuSdf, vec3((p.x - ${X0.toFixed(3)}) / ${(X1 - X0).toFixed(3)}, (p.y - ${Y0.toFixed(3)}) / ${(Y1 - Y0).toFixed(3)}, ind))[k]; }
/** One cloud at p (object units) → premultiplied colour. fw: units a pixel covers · t: distance · kind 0 high bank 1 horizon 2 stage. */
vec4 cuPaint(vec2 p, float fw, vec4 A, vec4 B, vec4 C, vec3 ro, vec3 rd, float t, vec3 R, vec3 U, vec3 N) {
  if (abs(p.x) > 1.15 || p.y < -0.05 || p.y > 1.08) return vec4(0.0);
  float ind = B.y, kind = C.y, day = uSky[1].w, nt = uSky[3].z, sy = uSky[0].w, W = wbWhite();
  float low = smoothstep(-0.09, -0.01, sy) * (1.0 - smoothstep(0.08, 0.30, sy)), lc = 1.0 - smoothstep(0.08, 0.30, sy), dc = 1.0 - smoothstep(-0.105, -0.03, sy), nc = 1.0 - smoothstep(-0.19, -0.105, sy);   // light on the edges · colour of the sheets: low sun, blue hour, night
  vec3 L = uMoonDir.xyz; vec2 tc = normalize(ro.xz - A.xz + 1e-4);
  float rel = sin(atan(tc.x, tc.y) - B.z) * 0.10 * C.x, relY = clamp((A.y - ro.y) / max(t, 1.0), -0.6, 0.6) * 0.10;   // flying round it the sheets slide past each other
  vec2 Ls = vec2(dot(L, R) * C.x, dot(L, U)); float ll = length(Ls); Ls = ll > 1e-3 ? Ls / ll : vec2(0.0, 1.0);
  float front = 0.5 + 0.5 * dot(L, N), aw = max(fw, 1e-4), near = 1.0 - smoothstep(0.006, 0.016, aw);
  vec3 col = vec3(0.0); float al = 0.0, dPrev = 9.0, stack = 0.0; vec4 pr = uCuTop[int(ind + 0.5)];
  for (int k = 3; k >= 0; k--) {
    float fk = float(k), back = 1.0 - fk / 3.0;
    vec2 q = p + vec2(rel, relY) * (fk / 3.0 - 0.5);
    float d = max(cuD(q, ind, k), -p.y + 0.012 * fk), a = 1.0 - smoothstep(-0.7 * aw, 0.7 * aw, d);
    stack += a;
    if (a > 0.0 && al < 0.996) {
      vec3 cd = mix(${CG([0.985, 0.006, 90])}, ${CG([0.845, 0.070, 224])}, back), cs = mix(${CG([0.955, 0.050, 66])}, ${CG([0.735, 0.105, 350])}, back), cn = mix(${CG([0.640, 0.052, 250])}, ${CG([0.375, 0.090, 274])}, back);   // white in front, the sky's colour behind
      vec3 c = mix(mix(mix(cd, cs, lc), mix(${CG([0.795, 0.055, 330])}, ${CG([0.510, 0.112, 310])}, back), dc), cn, nc);
      float shd = k < 3 ? 1.0 - smoothstep(-0.015, 0.11 + aw, dPrev) : 0.0;                              // the shade of the sheet in front
      c *= 1.0 - shd * mix(vec3(0.25, 0.16, 0.10), vec3(0.40, 0.40, 0.26), max(nt, low * 0.6));
      float ink = 0.0;
      if (near > 0.0) {
        if (pr.y > 0.5 && pr.y < 1.5) { float ln = max(0.010, aw * 1.1); ink = (1.0 - smoothstep(ln * 0.6, ln * 1.4, abs(d + 0.07))) * smoothstep(0.02, 0.1, q.y); }
        else if (k == 3 && pr.y > 1.5 && pr.y < 2.5) ink = wbSeigaiha(q * 5.0) * smoothstep(-0.03, -0.06, d);
        else if (k == 2 && pr.y > 2.5) ink = wbAsanoha(q * 7.0) * smoothstep(-0.03, -0.06, d);
        c *= 1.0 - 0.12 * ink * near;
      }
      float g2 = max(0.013, aw * 1.35), edge = smoothstep(-g2, -g2 * 0.4, d) * (1.0 - smoothstep(0.02, 0.05, aw));
      c = mix(c, c * 1.08 + 0.07, edge);
      // a low sun runs along the cut edges: gold where they look at it, coral on the rest
      float g3 = max(0.030, aw * 1.8), rim = smoothstep(-g3, -g3 * 0.35, d) * low * (1.0 - smoothstep(0.03, 0.07, aw));
      if (rim > 0.0) { float dl = cuD(q + Ls * 0.045, ind, k) - d; c = mix(c, mix(${CG([0.80, 0.130, 28])}, ${CG([0.93, 0.120, 82])}, smoothstep(0.0, 0.03, dl)), rim * 0.9); }
      col += c * a * (1.0 - al); al += a * (1.0 - al);
    }
    dPrev = cuD(q + Ls * 0.055, ind, k);                              // what the light, coming along Ls, finds in front
  }
  if (al < 0.004) return vec4(0.0);
  col /= al;
  col *= 0.975 + 0.05 * wbSheet(p * vec2(1.7, 1.7) + ind * 0.31).x;
  float face = mix(0.55, 1.0, smoothstep(0.15, 0.7, front)), thru = pow(0.6, stack) * (1.0 - front) * (1.3 + 2.0 * low);
  vec3 lit = col * W * mix(mix(vec3(0.85, 0.93, 0.99), vec3(0.84, 0.75, 0.86), low), vec3(1.0), clamp(face + 0.4 * thru, 0.0, 1.0));   // print-true; turned from the sun a breath deeper
  if (kind < 1.5) {
    float f = (1.0 - exp(-t * uFogColor.w * 0.62)) * (1.0 - 0.75 * smoothstep(0.02, 0.35, rd.y)), foot = kind > 0.5 ? 1.0 - smoothstep(0.0, 0.16, p.y) : 0.0;
    lit = mix(lit, wbFogColor(rd), clamp(f * 0.85 + foot * 0.7, 0.0, 0.95));
  } else lit = wbFog(lit, ro + rd * t);
  al *= B.w;
  return vec4(max(lit, vec3(0.0)) * al, al);
}`;

const VS = `
#include <cuFrame>
layout(location = 0) in vec3 aPos;                                  // x −1 1 · y 0 1 · z part: 0 the card, 1 2 its threads
layout(location = 4) in vec4 iA;                                    // foot xyz, width m
layout(location = 5) in vec4 iB;                                    // height scale, design, yaw, gain
layout(location = 6) in vec4 iC;                                    // mirror ±1, kind, thread length m, mid height (object units)
out vec2 vQ; out vec3 vP; flat out float vPart; flat out vec4 vA; flat out vec4 vB; flat out vec4 vC; flat out vec3 vR; flat out vec3 vU; flat out vec3 vN;
void main() {
  vec3 Pv, R, U, N; cuFrame(uCamPos.xyz, iA, iB, iC, Pv, R, U, N);
  float hw = iA.w * 0.5, hs = hw * iB.x, top = iC.w * 2.0, sg = iB.z * 7.0;
  vPart = aPos.z; vA = iA; vB = iB; vC = iC; vR = R; vU = U; vN = N;
  vec3 w;
  if (aPos.z < 0.5) {
    vQ = vec2(aPos.x * 1.15, mix(-0.045, min(top + 0.05, 1.07), aPos.y));
    vec2 q = vec2(vQ.x * iC.x * hw, (vQ.y - iC.w) * hs);
    if (iC.y > 1.5) { float a = 0.028 * sin(uTime.x * 0.55 + sg) + 0.012 * sin(uTime.x * 1.3 + sg * 2.0); q.y -= iC.z; q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); q.y += iC.z; }
    w = Pv + R * q.x + U * q.y;
  } else {                                                          // a thread: from the card up out of the picture
    float sd = aPos.z < 1.5 ? -1.0 : 1.0, y0 = (top * 0.62 - iC.w) * hs;
    vec2 q = vec2(sd * 0.40 * hw, mix(y0, iC.z, aPos.y)); float a = 0.028 * sin(uTime.x * 0.55 + sg) + 0.012 * sin(uTime.x * 1.3 + sg * 2.0);
    q.y -= iC.z; q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); q.y += iC.z;
    float t = length(Pv - uCamPos.xyz), px = 2.0 * t / (uProj[1][1] * uScreen.y);
    w = Pv + R * (q.x + aPos.x * max(0.05, px * 0.75)) + U * q.y; vQ = vec2(aPos.x, aPos.y);
    if (iC.y < 1.5) w = vec3(0.0, -1e6, 0.0);
  }
  vP = w;
  gl_Position = uViewProj * vec4(w, 1.0);
  if (iC.y < 1.5) gl_Position.z = gl_Position.w;                    // banks stand at the far end of the depth, like the dome
}`;
const FS = `
#include <cuLight>
in vec2 vQ; in vec3 vP; flat in float vPart; flat in vec4 vA; flat in vec4 vB; flat in vec4 vC; flat in vec3 vR; flat in vec3 vU; flat in vec3 vN;
out vec4 oColor;
void main() {
  vec3 ro = uCamPos.xyz, rd = vP - ro; float t = length(rd); rd /= max(t, 1e-4);
  if (vPart > 0.5) {
    float a = (1.0 - smoothstep(0.75, 1.0, vQ.y)) * vB.w * 0.85;
    vec3 c = mix(mix(${CG([0.93, 0.020, 85])}, ${CG([0.90, 0.060, 60])}, 1.0 - uSky[1].w), ${CG([0.62, 0.050, 262])}, uSky[3].z) * wbWhite();
    oColor = vec4(wbFog(c, vP) * a, a); return;
  }
  float fw = length(vec2(dFdx(vQ.x), dFdy(vQ.y)));
  vec4 c = cuPaint(vQ, max(fw, 1e-4), vA, vB, vC, ro, rd, t, vR, vU, vN);
  if (c.a < 0.003) discard;
  oColor = c;
}`;
const CARD = (() => {
  const p = [], idx = [];
  for (let k = 0; k < 3; k++) { const o = k * 4; p.push(-1, 0, k, 1, 0, k, 1, 1, k, -1, 1, k); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  return { pos: new Float32Array(p), idx: new Uint16Array(idx) };
})();

// ------------------------------------------------------------------ module state
const MAXC = 200, NM = 12, NLOOP = 12;
const YB = 1300, CB = 5400, NB = 3;      // the banks' level · the side of a bank's cell · cells each way (≈ 16 km)
const DBG = { off: false, n: 0, stage: true };
let g = null, V = null, P = null, I = null, mesh = null, SDF = null, STAGE = null, nFar = 0, N = 0;
const buf = new Float32Array(MAXC * NM), out = new Float32Array(MAXC * NM), key = new Float32Array(MAXC), ord = new Int16Array(MAXC);
const ST_FAR = { blend: 'premul', depthTest: true, depthFunc: 'lequal', depthWrite: false, cull: 'none', offset: null };
const hash = (i, j, k) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pick = (l, a) => l[Math.min(l.length - 1, Math.floor(a * l.length))];

function push(x, y, z, W, hs, ind, yaw, gain, mir, kind, thread, ex, ey, ez) {
  if (N >= MAXC || gain < 0.01) return;
  const o = N * NM;
  buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = W; buf[o + 4] = hs; buf[o + 5] = ind; buf[o + 6] = yaw; buf[o + 7] = gain;
  buf[o + 8] = mir; buf[o + 9] = kind; buf[o + 10] = thread; buf[o + 11] = SET.list[ind].top * 0.5;
  key[N] = (x - ex) * (x - ex) + (y - ey) * (y - ey) + (z - ez) * (z - ez) + (kind > 1.5 ? -1e12 : 0);   // stage clouds always last
  N++;
}
/** Stage clouds: a sparse grid between the islands, each clear of ground, rules and roofs (chosen once). */
function buildStage() {
  STAGE = [];
  const W = WB.world; if (!W || !W.surface) return;
  const C = 300, n = 9, A = SET.by;
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    if (hash(i, j, 61) > 0.52) continue;
    const w = 34 + 52 * hash(i, j, 62) * hash(i, j, 63) + 10 * hash(i, j, 69), x = (i + 0.2 + 0.6 * hash(i, j, 64)) * C, z = (j + 0.2 + 0.6 * hash(i, j, 65)) * C;
    if (Math.hypot(x, z) > 2350) continue;
    let top = -48; for (let a = 0; a < 8; a++) for (const r of [w * 0.6, w * 1.3]) { const s = W.surface(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r, 900); if (s && s.y > top) top = s.y; }
    { const s = W.surface(x, z, 900); if (s && s.y > top) top = s.y; }
    let ok = true; for (const b of W.bells || []) if (Math.hypot(b.x - x, b.z - z) < 90) ok = false;
    if (Math.hypot(x - 0, z + 190) < 120) ok = false;                  // the first view stays open
    if (!ok) continue;
    const y = top + 34 + 70 * hash(i, j, 66), k = hash(i, j, 67);
    STAGE.push({ x, y, z, w, ind: pick(k < 0.4 ? A.loaf : k < 0.62 ? A.scrap : k < 0.82 ? A.shelf : A.heap, hash(i, j, 68)), hs: 0.9 + 0.25 * hash(i, j, 70), yaw: hash(i, j, 71) * 6.283, mir: hash(i, j, 72) < 0.5 ? -1 : 1 });
  }
}
/** Every card of this frame, far first (no allocation). */
function field(frame) {
  N = 0;
  const env = V.env, e = V.camera.eye, ex = e[0], ey = e[1], ez = e[2];
  const wl = Math.hypot(env.windDir[0], env.windDir[1]) || 1, wx = env.windDir[0] / wl, wz = env.windDir[1] / wl, tm = frame.time, dx = wx * tm * 3, dz = wz * tm * 3;
  const sy = env.sky ? env.sky[3] : 0.5, cover = sy < 0 ? 0.55 - 0.23 * ss(0, -0.12, sy) : 0.55 + 0.45 * ss(0.03, 0.4, sy);   // most at noon, a third left at night
  const qx = ex - dx, qz = ez - dz, ci = Math.floor(qx / CB), cj = Math.floor(qz / CB), A = SET.by;
  // the banks: a cell holds one group or none. The great one, then its companions strung out along the wind, small scraps last
  for (let a = -NB; a <= NB; a++) for (let b = -NB; b <= NB; b++) {
    const i = ci + a, j = cj + b;
    if (hash(i, j, 1) > 0.60) continue;
    const cx = (i + 0.3 + 0.4 * hash(i, j, 2)) * CB, cz = (j + 0.3 + 0.4 * hash(i, j, 3)) * CB, W0 = 1500 + 1500 * hash(i, j, 4), n = 2 + Math.floor(hash(i, j, 5) * 3.99), th = hash(i, j, 6);
    for (let k = 0; k < n; k++) {
      const h = (s) => hash(i * 7 + k, j * 13 - k, 20 + s), big = k === 0, W = big ? W0 : W0 * (k < 3 ? 0.36 + 0.24 * h(1) : 0.18 + 0.1 * h(1)), s = big ? 0 : (k % 2 ? 1 : -1) * W0 * (0.52 + 0.30 * Math.floor((k + 1) / 2)) + (h(2) - 0.5) * W0 * 0.2;
      const x = cx + wx * s - wz * (h(3) - 0.5) * W0 * 0.7 + dx, z = cz + wz * s + wx * (h(3) - 0.5) * W0 * 0.7 + dz, dist = Math.hypot(x - ex, z - ez);
      const ind = big ? pick(h(4) < 0.6 ? A.heap : A.loaf, h(5)) : k < 3 ? pick(h(4) < 0.5 ? A.loaf : h(4) < 0.8 ? A.shelf : A.heap, h(5)) : pick(A.scrap, h(5));
      push(x, YB + (h(6) - 0.5) * 160 - (big ? 60 : 0), z, W, 0.9 + 0.2 * h(7), ind, h(8) * 6.283, ss(16200, 13500, dist) * ss(th * 0.9 - 0.08, th * 0.9, cover), h(9) < 0.5 ? -1 : 1, 0, 0, ex, ey, ez);
    }
  }
  // the horizon: five groups of low wide banks standing in the sea of cloud beyond the world's rim
  const base = ((WB.world && WB.world.FLOOR_Y) || -48) - 26;
  for (let k = 0; k < 15; k++) {
    const gr = Math.floor(k / 3), m = k % 3, az = (gr + 0.16 + 0.5 * hash(gr, 3, 41)) / 5 * 6.2832 + (m - 1) * (0.15 + 0.07 * hash(k, 5, 41)), R = 5200 + 1900 * hash(k, 1, 42) + (m === 1 ? -500 : 300), W = (m === 1 ? 2100 : 1250) + 900 * hash(k, 2, 43);
    push(Math.sin(az) * R, base, Math.cos(az) * R, W, m === 1 ? 0.95 : 0.8, pick(m === 1 ? (hash(k, 6, 44) < 0.5 ? A.heap : A.loaf) : hash(k, 6, 44) < 0.4 ? A.shelf : A.loaf, hash(k, 4, 45)), 0, ss(0.02, 0.3, cover - 0.25 * hash(gr, 9, 46)), hash(k, 8, 47) < 0.5 ? -1 : 1, 1, 0, ex, ey, ez);
  }
  if (DBG.stage && STAGE) for (let k = 0; k < STAGE.length; k++) {
    const S = STAGE[k], d = Math.hypot(S.x - ex, S.y - ey, S.z - ez);
    if (d > 900) continue;
    push(S.x, S.y, S.z, S.w, S.hs, S.ind, S.yaw, ss(900, 700, d) * ss(S.w * 0.35, S.w * 0.9, d) * 0.97, S.mir, 2, d < 420 ? 170 : 0.01, ex, ey, ez);
  }
  for (let i = 0; i < N; i++) ord[i] = i;
  for (let i = 1; i < N; i++) { const v = ord[i], kv = key[v]; let j = i - 1; while (j >= 0 && key[ord[j]] < kv) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }
}
/** Cards in view, far first, into `out`; the first nFar of them are banks, the rest stage clouds. */
function cull(fwd, fov, aspect, eye) {
  const halfD = Math.atan(Math.tan(fov / 2) * Math.hypot(1, aspect)) + 0.02;
  let m = 0; nFar = 0;
  for (let k = 0; k < N; k++) {
    const o = ord[k] * NM, W = buf[o + 3], stage = buf[o + 9] > 1.5;
    const cx = buf[o] - eye[0], cy = buf[o + 1] + W * 0.25 - eye[1], cz = buf[o + 2] - eye[2], d = Math.hypot(cx, cy, cz) || 1, R = W * 0.62 + (stage ? 60 : 0);
    if (d > R && Math.acos(Math.max(-1, Math.min(1, (cx * fwd[0] + cy * fwd[1] + cz * fwd[2]) / d))) > halfD + Math.asin(Math.min(1, R / d))) continue;
    for (let j = 0; j < NM; j++) out[m * NM + j] = buf[o + j];
    m++; if (!stage) nFar = m;
  }
  return m;
}

// ------------------------------------------------------------------ the mirror (the dome's WB_CU_LOOP path)
const mA = new Float32Array(NLOOP * 4), mB = new Float32Array(NLOOP * 4), mC = new Float32Array(NLOOP * 4), MF = new Float32Array(3), ME = new Float32Array(3);
const LOOP_GLSL = `
uniform vec4 uCuLA[${NLOOP}]; uniform vec4 uCuLB[${NLOOP}]; uniform vec4 uCuLC[${NLOOP}];
uniform int uCuLN;
vec4 cuLoop(vec3 ro, vec3 rd) {
  vec4 acc = vec4(0.0); float pix = 2.0 / (uProj[1][1] * uScreen.y);
  for (int i = 0; i < ${NLOOP}; i++) {
    if (i >= uCuLN) break;
    vec4 A = uCuLA[i], B = uCuLB[i], C = uCuLC[i]; vec3 Pv, R, U, N; cuFrame(ro, A, B, C, Pv, R, U, N);
    float den = dot(rd, N); if (den > -1e-4) continue;
    float t = dot(Pv - ro, N) / den; vec3 d3 = ro + rd * t - Pv; float hw = A.w * 0.5;
    vec4 c = cuPaint(vec2(dot(d3, R) / hw * C.x, dot(d3, U) / (hw * B.x) + C.w), t * pix / (hw * max(-den, 0.3)), A, B, C, ro, rd, t, R, U, N);
    acc = c + acc * (1.0 - c.a);                          // far first: each nearer card over
  }
  return acc;
}`;

const uniforms = (Q) => { Q.tex('uCuSdf', SDF); Q.set('uCuTop', TOPS); };
WB.skyCumulus = {
  debug: DBG, LOOP_GLSL,
  get set() { return SET; },
  get stage() { return STAGE; },
  init(gg, VV) {
    g = gg; V = VV;
    P = g.program('sky.cumulus', VS, FS);
    SDF = bakeSdf(g);
    I = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], MAXC);
    mesh = g.mesh(CARD, { instances: I });
    if (!STAGE) buildStage();
  },
  quality() {},
  update(frame) { if (g && !DBG.off) field(frame); },
  /** The banks (behind the sea of cloud): sky.js calls it after the dome. */
  draw() {
    if (!g || DBG.off || !N) return;
    const cam = V.camera, sz = V.size();
    cull(cam.fwd, cam.fov, sz.w / sz.h, cam.eye); DBG.n = nFar;
    if (!nFar) return;
    I.update(out, nFar); g.state(ST_FAR); P.use(); uniforms(P); mesh.draw(nFar);
  },
  /** The stage clouds (in front of the sea, real depth): after the sea of cloud. */
  drawStage() {
    if (!g || DBG.off || !N) return;
    const cam = V.camera, sz = V.size(), m = cull(cam.fwd, cam.fov, sz.w / sz.h, cam.eye), k = m - nFar;
    if (k <= 0) return;
    I.update(out.subarray(nFar * NM, m * NM), k); g.state(ST_FAR); P.use(); uniforms(P); mesh.draw(k);
  },
  /** The cards nearest the reflected view's centre as uniforms of program Pm (the mirror's dome). */
  mirror(Pm, level) {
    if (!g || !Pm || !Pm.has('uCuLN')) return;
    const cam = V.camera, f = cam.fwd, e = cam.eye, sz = V.size();
    MF[0] = f[0]; MF[1] = -f[1]; MF[2] = f[2]; ME[0] = e[0]; ME[1] = 2 * level - e[1]; ME[2] = e[2];
    cull(MF, cam.fov, sz.w / sz.h, ME);
    let c = 0;
    for (let k = Math.max(0, nFar - NLOOP); k < nFar; k++, c++) for (let j = 0; j < 4; j++) { mA[c * 4 + j] = out[k * NM + j]; mB[c * 4 + j] = out[k * NM + 4 + j]; mC[c * 4 + j] = out[k * NM + 8 + j]; }
    Pm.set('uCuLA', mA); Pm.set('uCuLB', mB); Pm.set('uCuLC', mC); Pm.set('uCuLN', c); uniforms(Pm);
  },
  dispose() { if (mesh) { mesh.dispose(); I.dispose(); SDF.dispose(); } mesh = I = SDF = null; g = null; },
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
