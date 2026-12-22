/* slot water (fallback; owner: terrain) — a level sheet at cover.waterY for every `pool` feature, in three flat blues by depth
   with a pale edge at the shore. Drawn only when src/render/water.js is absent. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view;

const VS = `
#include <frame>
layout(location=0) in vec3 aPos;
out vec3 vP;
void main() { vP = aPos; gl_Position = uPassViewProj * vec4(aPos, 1.0); }`;
const G = WB.colour.GROUND, c3 = (k) => WB.colour.glsl(G[k]);
const FS = `
#include <frame>
#include <depth>
#include <textures>
#include <fog>
#include <lights>
#include <shadow>
in vec3 vP;
out vec4 oColor;
void main() {
  vec3 P = vP, Vd = uCamPos.xyz - P; float dist = length(Vd); Vd /= max(dist, 1e-3);
  ivec2 fc = ivec2(gl_FragCoord.xy);
  float wz = wbViewDepth(P), sz = wbLinearDepth(texelFetch(uSceneDepth, fc, 0).r);
  float d = max(sz - wz, 0.0) * dist / max(wz, 1e-3) * max(Vd.y, 0.02) + 0.08 * sin(P.x * 1.1 + uTime.x * 0.2) * sin(P.z * 0.9), f = max(fwidth(d), 1e-3);
  vec3 c = mix(${c3('crest')}, ${c3('w0')}, smoothstep(0.08 - f, 0.08 + f, d));
  c = mix(c, ${c3('w1')}, smoothstep(0.45 - f, 0.45 + f, d)); c = mix(c, ${c3('w2')}, smoothstep(1.1 - f, 1.1 + f, d));
  float sh = wbShadow(P, vec3(0.0, 1.0, 0.0));
  c *= mix(0.62, 1.0, sh) * mix(1.0, 0.42, uSky[3].z) * uGroundAmb.w;                 // print-true paper: wbWhite() of the lighting chunk
  oColor = vec4(clamp(wbFog(c, P), 0.0, 1024.0), 1.0);                               // [orch] 6d: never negative, never above the half-float range (see water.js)
}`;

let g = null, P = null, mesh = null;
function build() {
  const W = WB.world, S = {};
  const pos = [], idx = [];
  const SEG = 48, RINGS = 4;
  for (const isl of W.islands) for (const f of isl.features || []) {
    if (f.type !== 'pool' || f.level === undefined) continue;
    const lv = f.level, rMax = f.r + (f.rim || 1.6) + 3;
    const edge = new Float32Array(SEG);
    for (let j = 0; j < SEG; j++) {
      const a = j / SEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let r = Math.max(0.5, f.r * 0.4);
      for (; r < rMax; r += 0.2) {
        W.sample(isl, f.x + ca * r, f.z + sa * r, S);
        if (S.m <= 0.05 || S.top >= lv + 0.05) break;
      }
      edge[j] = r + 0.35;
    }
    const base = pos.length / 3;
    pos.push(f.x, lv, f.z);
    for (let i = 1; i <= RINGS; i++) for (let j = 0; j < SEG; j++) {
      const a = j / SEG * Math.PI * 2, r = edge[j] * i / RINGS;
      pos.push(f.x + Math.cos(a) * r, lv, f.z + Math.sin(a) * r);
    }
    // +Y facing: (x,z) angle increases CCW from +X toward +Z, which is clockwise seen from above → reverse
    for (let j = 0; j < SEG; j++) { const j1 = (j + 1) % SEG; idx.push(base, base + 1 + j1, base + 1 + j); }
    for (let i = 1; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
      const j1 = (j + 1) % SEG, a = base + 1 + (i - 1) * SEG + j, b = base + 1 + (i - 1) * SEG + j1, c = a + SEG, d = b + SEG;
      idx.push(a, d, c, a, b, d);
    }
  }
  if (!idx.length) return null;
  const p = new Float32Array(pos), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }
  const nrm = new Float32Array(p.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  return { pos: p, nrm, idx: new Uint32Array(idx), bounds: { min, max } };
}

V.addModule({
  name: 'terrain.water', slot: 'water', fallback: true,
  init(gg) { g = gg; P = g.program('terrain.water', VS, FS); const md = build(); mesh = md ? g.mesh(md) : null; },
  water(pass) {
    if (!mesh) return;
    const b = mesh.bounds;
    if (!pass.cullBox(b.min[0], b.min[1] - 1, b.min[2], b.max[0], b.max[1] + 1, b.max[2])) return;
    P.use(); mesh.draw();
  },
  dispose() { if (mesh) mesh.dispose(); mesh = null; },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
