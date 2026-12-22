/* slot sunstrips — light between the crowns as strips of tracing paper (owner: orchestrator; docs/api/sky.md §strips): where a tree stands
   within 70 m, one to three long strips hang out of its crown along the light, all of one place parallel, cut hard where they meet the
   ground (depth test). Gold in the morning and the afternoon, pale at noon, pale blue by moonlight; none while the light lies flat (h < 0.27). No beam, no glow, no march: one instanced
   draw, ≤ 36 strips, and the strips near the eye are gone (never a pale pane before the camera). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, C = WB.colour, G = (c) => C.glsl(c), MAX = 36, NF = 8, REACH = 70;
const VS = `
#include <frame>
#include <fog>
#include <lighting>
layout(location = 0) in vec3 aPos;
layout(location = 4) in vec4 iA;          // top end xyz, half width m
layout(location = 5) in vec4 iB;          // length m, seed, opacity, height of the crown over the ground
out vec2 vQ; out vec3 vP; flat out vec4 vB; flat out vec3 vC;
void main() {
  float s = iB.y; vec3 A = -uMoonDir.xyz; vec3 T = iA.xyz;
  A = normalize(A + 0.012 * vec3(sin(uTime.x * 0.31 + s * 6.283), 0.0, cos(uTime.x * 0.23 + s * 9.1)));      // they hang: a breath of air moves them
  vec3 E = uCamPos.xyz - (T + A * iB.x * 0.6), S = cross(A, E); S /= max(length(S), 1e-3);
  float t = aPos.y * 0.5 + 0.5, w = iA.w * mix(0.72, 1.12, t);
  vec3 P = T + A * (iB.x * t) + S * (aPos.x * w * 1.08);
  float sy = uSky[0].w, low = 1.0 - smoothstep(0.58, 0.80, sy), up = smoothstep(0.27, 0.46, uMoonDir.y);      // a light that lies too flat makes panes, not strips
  float into = 0.5 + 0.5 * dot(normalize(T - uCamPos.xyz), uMoonDir.xyz);                                        // paper lets light through: strongest against it
  float lit = wbHorizonKey(T), o = iB.z * up * lit * mix(0.55, 1.0, into * into) * (sy > 0.0 ? mix(1.0, 1.35, low) : 1.0);
  vQ = vec2(aPos.x * w * 1.08, t * iB.x); vP = P; vB = vec4(w, s, o, iB.x);
  vC = mix(mix(${G([0.975, 0.075, 98])}, ${G([0.945, 0.125, 88])}, low), ${G([0.800, 0.060, 245])}, step(sy, -0.03));
  gl_Position = o > 0.012 ? uViewProj * vec4(P, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = `
#include <frame>
#include <fog>
#include <paper>
in vec2 vQ; in vec3 vP; flat in vec4 vB; flat in vec3 vC;
out vec4 oColor;
void main() {
  float w = vB.x, s = vB.y, fw = max(length(vec2(dFdx(vQ.x), dFdy(vQ.x))), 1e-4), d = abs(vQ.x) - w;
  float a = smoothstep(0.7 * fw, -0.7 * fw, d); if (a < 0.01) discard;
  float t = vQ.y / vB.w, eye = distance(vP, uCamPos.xyz);
  float top = smoothstep(0.02, 0.16, t - 0.05 * abs(vQ.x) / w);                                              // it comes out of the leaves
  float lay = (0.74 + 0.14 * step(0.42 + 0.1 * s, t) + 0.12 * step(0.66 + 0.1 * s, t)) * (1.0 - smoothstep(0.84, 1.0, t + 0.04 * abs(vQ.x) / w));      // pasted from three lengths, one over the other; it thins out before its end
  float rim = smoothstep(-max(0.035, fw * 1.7), -max(0.018, fw * 0.8), d);
  vec3 pu = wbSheet(vQ * vec2(0.9, 0.35) + s * 5.0);
  float o = vB.z * top * lay * (0.86 + 0.30 * pu.y + 0.45 * rim) * smoothstep(3.0, 9.0, eye) * a;
  o = min(o, 0.5);
  oColor = vec4(wbFog(vC * wbWhite() * (0.98 + 0.10 * (pu.x - 0.5)), vP) * o, o);
}`;
const QUAD = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]) };
// ---- which trees: share of trees that let a strip through, how high in the crown it starts
const OPEN = { maple: 0.62, sakura: 0.55, cedar: 0.7, pine: 0.4, ginkgo: 0.6, birch: 0.5, rimebirch: 0.35, bamboo: 0.12, wisteria: 0.5, osmanthus: 0.4, willow: 0.35 };
const fr = (x) => x - Math.floor(x);
let g = null, P = null, I = null, mesh = null, n = 0, tScan = -1, ex = 1e9, ez = 1e9, m = 0;
const pick = new Float32Array(MAX * NF), buf = new Float32Array(MAX * NF), key = new Float32Array(MAX), DBG = { off: false, n: 0, gain: 1 };
const ST = { blend: 'premul', depthTest: true, depthFunc: 'lequal', depthWrite: false, cull: 'none', offset: null };
/** The strips of the nearest trees: a scan over the planted tiles, four times a second. */
function scan(e) {
  m = 0;
  const rt = WB.flora && WB.flora._rt, L = V.env && V.env.moonDir; if (!rt || !L) return;
  const sp = WB.flora.specs, ly = Math.max(0.25, Math.abs(L[1])), cap = V.q.index === 1 ? 16 : MAX;
  if (L[1] < 0.27) return;
  for (const t of rt.farr) {
    if (!t.ready || !t.groups || e[0] < t.x0 - REACH || e[0] > t.x0 + 48 + REACH || e[2] < t.z0 - REACH || e[2] > t.z0 + 48 + REACH) continue;
    for (const q of t.groups) {
      const op = OPEN[q.kind]; if (!op || !sp[q.kind]) continue;
      const k = rt.kinds[q.kind], fl = k && k.farList, a = q.arr, w = q.n ? Math.round(a.length / q.n) : 8;
      for (let i = 0; i < q.n; i++) {
        const o = i * w, x = a[o], z = a[o + 2], d = Math.hypot(x - e[0], z - e[2]); if (d > REACH) continue;
        const h = a[o + 6]; if (fr(h * 57.31) > op) continue;
        const f = fl && fl[(a[o + 7] | 0) % fl.length] || { rx: 2.6, cy: 5, ry: 2.2 }, s = a[o + 4], y = a[o + 1];
        if (m === cap && d >= key[m - 1]) continue;
        const cnt = 1 + Math.floor(fr(h * 91.7) * 2.3);
        for (let c = 0; c < cnt; c++) {
          const u = fr(h * 131.1 + c * 0.618), ang = u * 6.283, r = f.rx * s * (0.35 + 0.6 * fr(h * 17.3 + c * 0.37)), top = (f.cy + 0.15 * f.ry) * s;
          if (m === cap) { if (d >= key[m - 1]) break; m--; }
          let j = m++;                                           // near first
          while (j > 0 && key[j - 1] > d) { key[j] = key[j - 1]; pick.copyWithin(j * NF, (j - 1) * NF, j * NF); j--; }
          key[j] = d; const b = j * NF;
          pick[b] = x + Math.cos(ang) * r; pick[b + 1] = y + top; pick[b + 2] = z + Math.sin(ang) * r; pick[b + 3] = (0.14 + 0.30 * fr(h * 43.1 + c * 0.71)) * (0.7 + 0.35 * s);
          pick[b + 4] = Math.min((top + 2.4) / ly, 30); pick[b + 5] = u; pick[b + 6] = 0.36 * (0.7 + 0.5 * fr(h * 7.7 + c * 0.29)); pick[b + 7] = top;
        }
      }
    }
  }
}
V.addModule({
  name: 'sunstrips', slot: 'sunstrips', order: 58,
  init(gg) { g = gg; P = g.program('sky.sunstrips', VS, FS); I = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], MAX); mesh = g.mesh(QUAD, { instances: I }); },
  transparent(pass, frame) {
    n = 0; DBG.n = 0;
    if (DBG.off || V.q.index === 0) return;
    const e = V.camera.eye, now = performance.now();
    if (now - tScan > 250 || Math.hypot(e[0] - ex, e[2] - ez) > 6) { scan(e); tScan = now; ex = e[0]; ez = e[2]; }
    for (let i = m - 1; i >= 0; i--) {                             // far first
      const a = i * NF, d = Math.hypot(pick[a] - e[0], pick[a + 2] - e[2]), k = 1 - WB.math.smooth(REACH * 0.62, REACH * 0.96, d), L = pick[a + 4]; if (k <= 0) continue;
      if (!pass.cullSphere(pick[a], pick[a + 1] - pick[a + 7] * 0.5, pick[a + 2], L * 0.75 + 2)) continue;
      buf.set(pick.subarray(a, a + NF), n * NF); buf[n * NF + 6] *= k * DBG.gain; n++;
    }
    DBG.n = n; if (!n) return;
    I.update(buf, n); g.state(ST); P.use(); mesh.draw(n);
  },
  dispose() { if (mesh) { mesh.dispose(); I.dispose(); } mesh = I = null; },
});
WB.sunstrips = { debug: DBG, scan };
})(typeof globalThis !== 'undefined' ? globalThis : this);
