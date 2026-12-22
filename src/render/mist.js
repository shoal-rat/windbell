/* slot mist — mist as cut sheets of tracing paper (owner: sky; docs/api/sky.md §mist): long flat 祥云 bands with rounded ends, three
   rows to a band, one or two bands to a place, pale at the rim, lying in valleys, round the stone pillars, between the ridges, over the
   ice. Upright cards turned to the eye, cut hard where they meet the ground (depth test, no soft fade), sliding slowly past each other.
   One instanced draw, ≤ 48 cards. Thicker at night and dawn, thin at noon. No volume, no noise. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, C = WB.colour, G = (c) => C.glsl(c), MAX = 48, NF = 8;
const VS = `
#include <frame>
#include <fog>
layout(location = 0) in vec3 aPos;
layout(location = 4) in vec4 iA;          // centre xyz, half width m
layout(location = 5) in vec4 iB;          // height m, seed, opacity, free
out vec2 vQ; out vec3 vP; flat out vec4 vB; flat out float vW;
void main() {
  vec2 d = uCamPos.xz - iA.xz; float l = max(length(d), 1e-3), k = smoothstep(32.0, 84.0, l) * (1.0 - smoothstep(0.085, 0.15, (uCamPos.y - iA.y) / l)); d /= l;       // it folds shut near the eye and under an eye that looks down on it: never a pale pane
  vec3 R = vec3(d.y, 0.0, -d.x); float W0 = iA.w * mix(0.6, 1.0, k), H0 = iB.x * k, hw = W0 * 1.06;
  vec3 w = iA.xyz + R * (aPos.x * hw + iA.w * 0.10 * sin(uTime.x * 0.045 + iB.y * 6.283)) + vec3(0.0, aPos.y * H0 * 0.56 + 0.10 * iB.x * sin(uTime.x * 0.11 + iB.y * 9.0), 0.0);
  vQ = vec2(aPos.x * hw, aPos.y * H0 * 0.56); vP = w; vB = vec4(max(H0, 1e-3), iB.y, iB.z * (1.0 - smoothstep(1150.0, 1700.0, l)), k); vW = W0;
  gl_Position = k > 0.03 ? uViewProj * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = `
#include <frame>
#include <fog>
#include <paper>
in vec2 vQ; in vec3 vP; flat in vec4 vB; flat in float vW;
out vec4 oColor;
float gLn;                                 // the lines printed inside each rounded end, one inside the other (the curl of a 祥云)
float cap(vec2 q, float c, float l, float y, float r, float w) {
  float d = length(vec2(max(abs(q.x - c) - max(l - r, 0.0), 0.0), q.y - y)) - r, m = smoothstep(l - 4.2 * r, l - 2.0 * r, abs(q.x - c)) * step(d, 0.0);
  gLn = max(gLn, m * (1.0 - smoothstep(w * 0.5, w, min(abs(d + 0.36 * r), abs(d + 0.70 * r)))));
  return d;
}
float smn(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
void main() {
  float h = vB.x, s = vB.y, r = h * 0.172, sg = s < 0.5 ? -1.0 : 1.0, f1 = fract(s * 7.31), f2 = fract(s * 3.77);
  float fw = max(length(vec2(length(dFdx(vQ)), length(dFdy(vQ)))) * 0.7, 1e-3), lw = max(0.28, fw * 1.3); gLn = 0.0;
  float d = cap(vQ, 0.0, vW, 0.0, r, lw);
  d = smn(d, cap(vQ, sg * vW * mix(0.12, 0.42, f1), vW * mix(0.34, 0.56, f2), r * 1.9, r, lw), r * 0.7);
  d = smn(d, cap(vQ, -sg * vW * mix(0.10, 0.40, f2), vW * mix(0.40, 0.58, f1), -r * 1.9, r, lw), r * 0.7);
  float a = smoothstep(0.7 * fw, -0.7 * fw, d);
  if (a < 0.01) discard;
  float sy = uSky[0].w, nt = 1.0 - smoothstep(-0.19, -0.105, sy), du = 1.0 - smoothstep(-0.105, -0.03, sy), low = 1.0 - smoothstep(0.08, 0.30, sy), th = max(0.35, fw * 1.6);
  vec3 c = mix(mix(mix(${G([0.980, 0.012, 205])}, ${G([0.950, 0.055, 62])}, low), ${G([0.795, 0.058, 325])}, du), ${G([0.700, 0.055, 258])}, nt);
  float rim = smoothstep(-th * 1.6, -th * 0.8, d), ln = (1.0 - smoothstep(th * 0.35, th * 0.9, abs(d + h * 0.055))) * (1.0 - smoothstep(0.3, 0.8, fw));
  vec3 pu = wbSheet(vQ * 0.10 + s * 3.0); c *= 0.94 + 0.10 * pu.x + 0.10 * pu.y * (1.0 - smoothstep(0.2, 0.7, fw)); c = mix(c, c * 0.90, ln); gLn *= 1.0 - smoothstep(r * 0.10, r * 0.24, fw); c *= 1.0 + 0.12 * gLn;     // its fibres show against the light
  float o = vB.z * (0.94 + 0.30 * rim + 0.10 * ln + 0.34 * gLn) * mix(0.72, 1.12, smoothstep(-0.5, 0.5, vQ.y / h)) * (0.90 + 0.20 * pu.z) * a;      // printed thinner toward its foot
  oColor = vec4(wbFog(c * wbWhite(), vP) * min(o, 0.85), min(o, 0.85));
}`;
const QUAD = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]) };

// ------------------------------------------------------------------ where it lies: x, z, half width, height, lift above the ground (or y: absolute), how many bands
const PLACES = [
  { x: -500, z: -1080, w: 46, h: 19, lift: 5 }, { x: -535, z: -1190, w: 54, h: 21, lift: 6 }, { x: -572, z: -1300, w: 60, h: 22, lift: 6 }, { x: -590, z: -1395, w: 56, h: 21, lift: 6 },   // the maple gorge
  { x: 88, z: -22, w: 17, h: 7, lift: 3.6 }, { x: 70, z: -45, w: 15, h: 6, lift: 3.4, n: 1 }, { x: -83, z: -61, w: 22, h: 9, lift: 6 },                                                     // 月影池, the bamboo hall
  { x: -1580, z: -150, w: 84, h: 38, y: 172 }, { x: -1700, z: -175, w: 96, h: 42, y: 150 }, { x: -1470, z: -360, w: 70, h: 30, lift: 18 }, { x: -1560, z: -40, w: 80, h: 34, y: 142 },    // the ridges
  { x: -1455, z: -152, w: 27, h: 11.5, y: 200, n: 1 }, { x: -1556, z: -171, w: 36, h: 15, y: 192, n: 1 }, { x: -1625, z: -200, w: 62, h: 25, y: 176, n: 1 },                                                                                              // … and the saddle
  { x: 880, z: -665, w: 40, h: 16, lift: 9 }, { x: 960, z: -760, w: 50, h: 19, lift: 12 }, { x: 905, z: -720, w: 42, h: 16, y: 40, n: 1 }, { x: 1015, z: -735, w: 44, h: 17, y: 46, n: 1 },   // the terraces
  { x: -900, z: 640, w: 86, h: 34, y: -20 }, { x: -1040, z: 690, w: 90, h: 36, y: 18 }, { x: -940, z: 800, w: 96, h: 38, y: 52 }, { x: -1090, z: 860, w: 92, h: 36, y: -8 }, { x: -1010, z: 980, w: 90, h: 36, y: 66, n: 1 },   // round the stone pillars
  { x: 545, z: 1775, w: 52, h: 21, F: 13 }, { x: 445, z: 1760, w: 46, h: 18, F: 20, n: 1 },                                                                                               // over the crater ice
  { x: 455, z: -1700, w: 40, h: 16, lift: 12, n: 1 }, { x: 540, z: -1830, w: 44, h: 18, lift: 13 }, { x: -1640, z: -1310, w: 48, h: 19, lift: 14 },                                       // lantern town, the wisteria
  { x: -260, z: 170, w: 62, h: 26, y: -24 }, { x: 270, z: 60, w: 58, h: 24, y: -26 }, { x: 40, z: 420, w: 74, h: 30, y: -12 }, { x: -190, z: -420, w: 60, h: 24, y: -28 }, { x: 220, z: -470, w: 56, h: 23, y: -24 },      // among the first islands
];
const BODY = [];
const h1 = (i, k) => WB.math.hash2(i, k, 501);
function build() {
  BODY.length = 0;
  const W = WB.world, F = W && W.FROST;
  PLACES.forEach((p, i) => {
    const s = p.y !== undefined ? null : p.F !== undefined ? { y: F ? F.level : 280 } : W && W.surface ? W.surface(p.x, p.z, 1e4) : null;
    if (p.y === undefined && !s) return;
    const y = p.y !== undefined ? p.y : s.y + (p.F !== undefined ? p.F : p.lift), n = p.n || 2;
    for (let k = 0; k < n; k++) {
      const a = h1(i, k * 5) * 6.283, q = k - (n - 1) / 2, off = p.w * (n > 1 ? 0.6 : 0.15);
      BODY.push({ x: p.x + Math.cos(a) * off, y: y + q * p.h * 0.62 + (h1(i, k * 5 + 1) - 0.5) * p.h * 0.2, z: p.z + Math.sin(a) * off, w: p.w * (0.72 + 0.5 * h1(i, k * 5 + 2)), h: p.h * (0.75 + 0.4 * h1(i, k * 5 + 3)), s: h1(i, k * 5 + 4), o: 0.36 + 0.13 * h1(i, k * 5 + 6) });
    }
  });
}
let g = null, P = null, I = null, mesh = null, n = 0;
const buf = new Float32Array(MAX * NF), key = new Float32Array(MAX), DBG = { off: false, n: 0 };
const ST = { blend: 'premul', depthTest: true, depthFunc: 'lequal', depthWrite: false, cull: 'none', offset: null };
V.addModule({
  name: 'mist', slot: 'mist', order: 57,
  init(gg) { g = gg; P = g.program('sky.mist', VS, FS); I = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], MAX); mesh = g.mesh(QUAD, { instances: I }); build(); },
  transparent(pass) {
    n = 0;
    const e = V.camera.eye, k0 = V.env && V.env.mistK !== undefined ? V.env.mistK : 1, cap = V.q.index === 0 ? 12 : V.q.index === 1 ? 22 : MAX;
    if (DBG.off || k0 < 0.02) return;
    for (let i = 0; i < BODY.length; i++) {
      const b = BODY[i], d = Math.hypot(b.x - e[0], b.z - e[2]);
      if (d > 1700 || d < 32 || e[1] - b.y > d * 0.15 || !pass.cullSphere(b.x, b.y, b.z, b.w * 1.2)) continue;
      if (n === cap) { if (d >= key[0]) continue; n--; key.copyWithin(0, 1, n + 1); buf.copyWithin(0, NF, (n + 1) * NF); }   // full: the farthest leaves
      let j = n++;                                                // far first
      while (j > 0 && key[j - 1] < d) { key[j] = key[j - 1]; buf.copyWithin(j * NF, (j - 1) * NF, j * NF); j--; }
      key[j] = d; const o = j * NF;
      buf[o] = b.x; buf[o + 1] = b.y; buf[o + 2] = b.z; buf[o + 3] = b.w; buf[o + 4] = b.h; buf[o + 5] = b.s; buf[o + 6] = b.o * k0; buf[o + 7] = 0;
    }
    DBG.n = n; if (!n) return;
    I.update(buf, n); g.state(ST); P.use(); mesh.draw(n);
  },
  dispose() { if (mesh) { mesh.dispose(); I.dispose(); } mesh = I = null; },
});
WB.mist = { bodies: BODY, places: PLACES, debug: DBG, rebuild: build };
})(typeof globalThis !== 'undefined' ? globalThis : this);
