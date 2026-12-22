/* 镜原: the film of water over the salt = one sheet of silver foil paper (owner water, slot mirror). A fullscreen pass that
   keeps only the pixels whose opaque depth is the wet salt floor under W.MIRROR.level (everything else returns at once).
   The foil takes the sky's own colours and, softly, what stands in the water (a short screen-space march: high 12 steps, med 8,
   low none); on it a printed wave grid, plates of white salt card with a cut edge and their shade, the key as a punched
   disc, white rings where something touches the film: the traveller low over it, the floating lanterns now and then. */
(function (root) {
'use strict';
const WB = root.WB, V = WB.view;
if (!V || !V.addModule || !WB.world || !WB.world.MIRROR) return;
const Mi = WB.world.MIRROR, NR = 8;
const f3 = (x) => Number(x).toFixed(3);
const FS = () => `
#include <lighting>
#include <depth>
#include <fog>
#include <sky>
#include <noise>
#include <palette>
#include <paper>
in vec2 vUv;
out vec4 oColor;
uniform vec4 uMRing[${NR}];   // x, z, birth (view s), strength
uniform vec4 uMInfo;          // x live rings, z debug (1 = show the mask)
const vec3 EM_C = vec3(${f3(Mi.x)}, ${f3(Mi.level)}, ${f3(Mi.z)});
const float EM_R = ${f3(Mi.r)};
${WB.water.glsl}
#include <watermarch>
void main() {
  vec3 rd = wbViewRay(vUv);
  // the film: the opaque frame must show the wet floor here (just under the level, inside the plain), nothing in front
  if (rd.y > -1e-4 || uCamPos.y < EM_C.y) discard;
  float sz = wbLinearDepth(texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r), t = (uCamPos.y - EM_C.y) / -rd.y;
  vec3 P = uCamPos.xyz + rd * t, Ps = uCamPos.xyz + rd * (t * sz / max(wbViewDepth(P), 1e-3)); vec2 dc = P.xz - EM_C.xz;
  float tol = clamp((t - 30.0) * 0.008, 0.0, 3.0);                                   // coarse terrain far away sits a little high: still the floor
  if (dot(dc, dc) > EM_R * EM_R || Ps.y > EM_C.y - 0.004 + tol || Ps.y < EM_C.y - 0.5) discard;
  if (uMInfo.z > 0.5) { oColor = vec4(1.0, 0.0, 1.0, 1.0); return; }
  vec3 up = vec3(0.0, 1.0, 0.0), R = normalize(vec3(rd.x, max(-rd.y, 0.015), rd.z)); 
  float fx = t * 2.0 / (uProj[1][1] * uScreen.y), fw = fx / max(sqrt(-rd.y), 0.08);   // metres a pixel covers: across, and the mean of across and along
  // ---- the foil: silver-aqua paper under the sky's own colours
  vec3 foil = mix(mix(wBlue(1), wBlue(0), 0.6) * wbWhite(), wbSkyBase(R), 0.62);
#ifdef EM_MARCH
  WbStrip S = wbStrips(P, uTime.x);                                                   // [near] in level strips, as in every other water
  float hit, th; vec3 ob = emMarch(P + vec3(S.lat.x * S.slide, 0.01, S.lat.y * S.slide), R, hit, th); foil = mix(foil, ob * mix(vec3(0.80, 0.88, 0.94), vec3(0.94, 0.97, 1.0), step(0.45, S.h)), hit * 0.82 * wbStripCut(S, mix(1.0, 0.66, smoothstep(0.5, 9.0, th))));
#endif
  foil += wBlue(4) * wbWhite() * smoothstep(cos(0.034), cos(0.031), dot(R, uKeyDir.xyz)) * 0.9;    // the moon, or the sun: a punched disc
  float sh = wbShadow(P, up);
  vec3 deep = wShade(); foil *= mix(mix(deep, vec3(1.0), 0.45), vec3(1.0), sh);
#ifndef WB_LOW
  foil *= 1.0 + 0.16 * wbSeigaiha((P.xz + vec2(uTime.x * 0.04, 0.0)) / 6.5);
#endif
  // ---- salt: white plates, six-sided, in drifts, each with a cut edge and a shade beside it
  vec2 p = P.xz / 7.6, r = vec2(1.0, 1.73205), a = mod(p, r) - r * 0.5, b = mod(p + r * 0.5, r) - r * 0.5, h = dot(a, a) < dot(b, b) ? a : b, id = p - h;
  float hh = fract(sin(dot(floor(id * 4.0 + 0.5), vec2(12.9898, 78.233))) * 43758.5453), drift = wbCutField(P.xz * 0.42 + 17.0), size = clamp((drift - 0.55 - hh * 0.9) * 0.6, 0.0, 0.46);
  vec2 ah = abs(h); float he = (size - max(ah.x, dot(ah, vec2(0.5, 0.866025)))) * 7.6;
  if (size > 0.05) {
    vec3 e = wbLay(he, fw, clamp(t * 0.0012, 0.06, 0.4), 0.8), salt = mix(wBlue(4), wBlue(0), 0.10 + 0.12 * fract(hh * 7.3)) * mix(deep, vec3(1.0), mix(0.3, 1.0, sh)) * wbWhite();
    foil *= mix(vec3(1.0), deep, 0.6 * e.z); foil = mix(foil, mix(salt, salt * 1.05 + 0.03 * wbWhite(), e.y), e.x);
  }
  // ---- rings
  int n = int(uMInfo.x + 0.5); float m = 0.0;
  for (int i = 0; i < ${NR}; i++) {
    if (i >= n) break;
    vec4 q = uMRing[i]; float age = uTime.x - q.z; if (age < 0.0 || age > 4.0) continue;
    float d = length(P.xz - q.xy), rad = 0.12 + 0.75 * age, life = 1.0 - age / 4.0, w = 0.05 * (0.4 + 0.6 * life) * q.w, f = max(fw * 0.8, 0.012);
    m = max(m, max(1.0 - smoothstep(w - f, w + f, abs(d - rad)), 0.8 * (1.0 - smoothstep(w * 0.6 - f, w * 0.6 + f, abs(d - rad + 0.34))) * step(0.34, rad)) * smoothstep(0.0, 0.4, life) * min(1.0, w / f));
  }
  foil = mix(foil, wBlue(4) * wbWhite(), m);
  foil += mix(wBlue(0), vec3(1.0), 0.5) * wbPointLights(P, up) * 0.8;
  oColor = vec4(clamp(wbFog(foil, P), 0.0, 1024.0), 1.0);
}`;

let g = null, progs = [null, null, null], live = 0, visible = false;
const ring = new Float32Array(NR * 4), info = new Float32Array(4), RING_SRC = [];
let skimT = -9, lampT = -9, lampI = 0;
const ST = { blend: 'off', depthTest: false, depthWrite: false, cull: 'none' };
const debug = { off: false, mask: false };
function prog(tier) {
  if (!progs[tier]) progs[tier] = g.program('water.mirror', WB.glsl.fullscreenVS, FS(), { defines: tier === 0 ? { WB_LOW: true } : { EM_MARCH: tier === 1 ? 8 : 12 } });
  return progs[tier];
}
function addRing(x, z, t, a) {
  ring.copyWithin(4, 0, (NR - 1) * 4);
  ring[0] = x; ring[1] = z; ring[2] = t; ring[3] = a; live = Math.min(NR, live + 1);
}
V.addModule({
  name: 'mirror', slot: 'mirror', order: 51,
  init(gg) {
    g = gg; progs = [null, null, null]; live = 0;
    RING_SRC.length = 0;
    const isl = WB.world.get('island', 'mirror');
    if (isl) for (const p of WB.world.props(isl)) if (p.kind === 'floatlamp') RING_SRC.push(p.x, p.z);
    prog(V.q.index >= 2 ? 2 : V.q.index);
  },
  quality() { progs = [null, null, null]; prog(V.q.index >= 2 ? 2 : V.q.index); },
  update(frame) {
    visible = false;
    if (debug.off) return;
    const c = frame.cam.pos, t = frame.time, s = frame.sim;
    if (c.y < Mi.level || Math.hypot(c.x - Mi.x, c.z - Mi.z) > 2600 || !frame.cullBox(Mi.x - Mi.r, Mi.level - 0.1, Mi.z - Mi.r, Mi.x + Mi.r, Mi.level + 0.1, Mi.z + Mi.r)) return;
    visible = true;
    if (live && t - ring[2] > 4) live = 0;
    if (s && s.p) {
      const p = s.p.pos, h = p.y - Mi.level, sp = Math.hypot(s.p.vel.x, s.p.vel.y, s.p.vel.z);
      if (h < 4 && h > -0.5 && Math.hypot(p.x - Mi.x, p.z - Mi.z) < Mi.r && t - skimT > (sp > 6 ? 0.16 : 0.6)) { skimT = t; addRing(p.x, p.z, t, (1.2 - h / 4) * (sp > 6 ? 1.2 : 0.8)); }
    }
    if (RING_SRC.length && t - lampT > 1.3) {     // a lantern nods on the film now and then
      lampT = t; lampI = (lampI + 3) % (RING_SRC.length / 2);
      addRing(RING_SRC[lampI * 2], RING_SRC[lampI * 2 + 1], t, 0.6);
    }
  },
  water() {
    if (!visible || debug.off) return;
    const P = prog(V.q.index >= 2 ? 2 : V.q.index);
    P.use();
    info[0] = live; info[2] = debug.mask ? 1 : 0;
    P.set('uMRing', ring); P.set('uMInfo', info);
    g.state(ST); g.fullscreen(); g.state(g.OPAQUE);
  },
  dispose() { progs = [null, null, null]; },
});
WB.waterMirror = { debug, rings: () => live };
})(typeof globalThis !== 'undefined' ? globalThis : this);
