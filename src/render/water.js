/* slot water — still water of every island, its ripples, and the falls (water-falls.js) as layered blue paper (owner: water).
   Surfaces come from the world, not from a feature list: each island near the camera is scanned with W.cover
   (water weight, waterY) on a coarse grid; wet islands get a mesh built on a fine grid over the wet box, one level
   per quad, dry corners pulled back to the shore so no sheet floats over a lower terrace. Streamed by distance.
   Every vertex knows its metres to the shore and the depth of the bed. Look (sibling of the sea of cloud, clouds-paper.js):
   four flat blues, the deepest in the middle, each lighter one pasted on it toward the shore and cut in waves that slide
   against each other; a printed wave pattern on the deepest, white punched flecks. Medium and high: near the shore it is
   tracing paper in three depths — bed, stones, koi show through, pushed aside in strips, pale cuts of sunlight slide over
   them; a torn white strip of foam breathes along the shore, a white cut ring stands round every post and leaf; what stands
   on the bank, the sky, sun, moon and lamps come back cut in level strips that slide against each other (chunk watermarch).
   Low: flat sheets and a scalloped crest. No gloss. Ripples are white rings: a ring buffer of ≤ 32 (skim, fall feet, fish)
   and the two arms of a furrow behind a fast low pass. API: docs/api/water.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view;

const MAX_RINGS = 32, MAX_TRACK = 16, MAX_DRAW = 8;
const debug = { off: false, surfaces: true, falls: true, gpu: false, xray: false, repeat: 1 };

// ================================================================== shaders
const C = WB.colour, GR = C.GROUND, SEA = C.SEA;
const lit3 = (v) => 'vec3(' + v.map((n) => n.toFixed(5)).join(', ') + ')';
const arr4 = (n, a) => `const vec3 ${n}[5] = vec3[5](${a.map(lit3).join(', ')});`;
const mixL = (p, q, k) => C.lin(p).map((v, i) => v + (C.lin(q)[i] - v) * k);
// four blues shallow → deep, and the white: by day the ground table, under a low sun leaning to the sea of cloud's rose and plum, by night its silver and violet
const BLUES = [arr4('W_DAY', [GR.w0, GR.w1, GR.w2, GR.w3, GR.crest].map((c) => C.lin(c))),
  arr4('W_LOW', [mixL(GR.w0, SEA.low[1], 0.6), mixL(GR.w1, SEA.low[2], 0.55), mixL(GR.w2, SEA.low[3], 0.55), mixL(GR.w3, SEA.low[4], 0.55), C.lin(SEA.low[0])]),
  arr4('W_NIGHT', [SEA.night[1], SEA.night[2], SEA.night[3], SEA.night[4], SEA.night[0]].map((c) => C.lin(c)))].join('\n');
/** GLSL shared by still water, the mirror and the falls: wBlue(k) = paper k (0 shallow … 3 deep, 4 white) at this hour; wShade = what a shadow leaves of it. */
const WATER_GLSL = BLUES + `
float wLow() { return (1.0 - smoothstep(0.04, 0.3, uSky[0].w)) * smoothstep(-0.06, 0.02, uSky[0].w); }
vec3 wBlue(int k) { return mix(mix(W_DAY[k], W_LOW[k], wLow()), W_NIGHT[k], uSky[3].z); }
vec3 wShade() { return mix(mix(vec3(0.62, 0.76, 0.86), vec3(0.66, 0.56, 0.74), wLow()), vec3(0.60, 0.60, 0.78), uSky[3].z); }
`;

/** Chunk watermarch (needs textures, depth, lighting; EM_MARCH = steps, absent: no march): what water gives back, cut in level strips.
    emMarch: the opaque frame seen from P along R → its colour, hit 0..1, th = metres to it.
    wbStrips: the strips — a cut every ten pixels or 0.2 m, whichever is more, so they widen with distance; they slide sideways against each other. */
(WB.glsl = WB.glsl || {}).watermarch = `
#ifdef EM_MARCH
vec3 emMarch(vec3 P, vec3 R, out float hit, out float th) {
  hit = 0.0; th = 0.0; float t = 0.22, st = 0.46, tp = 0.0;
  vec4 c0 = uViewProj * vec4(P, 1.0), cR = uViewProj * vec4(R, 0.0);   // straight in clip space too: two products, then one read a step; w = metres of depth
  for (int i = 0; i < EM_MARCH; i++) {
    vec4 c = c0 + cR * t; if (c.w < 0.5) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float sz = wbLinearDepth(textureLod(uSceneDepth, uv, 0.0).r), diff = c.w - sz;
    if (diff > 0.0 && diff < max(st * 1.6, 1.2) && sz < uWorld.y * 0.98) {
      float a = tp, b = t;
      for (int k = 0; k < 3; k++) { float m = 0.5 * (a + b); vec4 cm = c0 + cR * m;
        if (cm.w > wbLinearDepth(textureLod(uSceneDepth, cm.xy / cm.w * 0.5 + 0.5, 0.0).r)) b = m; else a = m; }
      vec4 cb = c0 + cR * b; uv = cb.xy / cb.w * 0.5 + 0.5;
      vec2 e = smoothstep(0.0, 0.06, uv) * smoothstep(0.0, 0.06, 1.0 - uv);
      hit = e.x * e.y * (1.0 - smoothstep(0.75, 1.0, float(i) / float(EM_MARCH))); th = b;
      return textureLod(uSceneColor, uv, 0.0).rgb;
    }
    tp = t; t += st; st *= 1.62;
  }
  return vec3(0.0);
}
#endif
struct WbStrip { float i, v, aa, slide, h, w; vec2 lat, fwd; float r; };   // number, place across it 0..1, a pixel in that unit, metres it is pushed sideways, its hash, how full it is here 0.5..1 · across and along the look, metres to the eye
WbStrip wbStrips(vec3 P, float t) {
  WbStrip S; vec2 e = P.xz - uCamPos.xz; float r = max(length(e), 0.01), hC = max(uCamPos.y - P.y, 0.08);
  S.r = r; S.fwd = e / r; S.lat = vec2(-S.fwd.y, S.fwd.x);
  float sa = 0.2 + 0.013 * hC, sb = 0.013 / hC, q = atan(r * sqrt(sb / sa)) / sqrt(sa * sb) + 0.26 * sin(dot(P.xz, vec2(0.9, 0.7)) + t * 0.5) + t * 0.12;
  S.i = floor(q); S.v = q - S.i; S.aa = max(1.0 / max(1.0, (sa + sb * r * r) * hC / (r * r + hC * hC) * uProj[1][1] * uScreen.y * 0.5), 0.02);
  S.h = fract(sin(S.i * 12.9898 + 4.1) * 43758.5453);
  S.w = 0.76 + 0.24 * sin(atan(e.x, e.y) * floor(26.0 + 30.0 * fract(S.h * 5.3)) + S.h * 60.0 + t * (S.h - 0.5) * 0.9);   // each strip swells and thins along its length: cut leaves, not a ruled grid
  S.slide = (0.05 + 0.014 * r) * (0.75 * sin(t * (0.6 + 0.7 * S.h) + S.h * 40.0) + 0.5 * (fract(S.h * 7.7) - 0.5));
  return S;
}
/** The share of a strip that is card: f 0..1 of its height, a pixel soft. */
float wbStripCut(WbStrip S, float f) { return clamp((f * mix(S.w, 1.0, smoothstep(0.86, 1.0, f)) * 0.5 - abs(S.v - 0.5)) / S.aa + 0.5, 0.0, 1.0); }
`;

const VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;    // x: base tolerance (m) — flooded terraces 0.35, pools 0 · y: depth of the bed (m) · z: metres to the shore (< 0 under the bank)
out vec3 vP; out float vTol; out vec2 vD;
void main() {
  vP = aPos; vD = aNrm.zy;
  // the terrain mesh is coarser than a paddy tread or bund (and coarser still far away): pull the depth toward the eye
  // (along the view ray, so the pixel does not move) by that height error, and let the fragment shader treat ground
  // just above the water inside the wet footprint as flooded
  vec3 V = uCamPos.xyz - aPos; float d = length(V); V /= max(d, 1e-3);
  float tolV = aNrm.x + clamp((d - 30.0) * (0.0028 + aNrm.x * 0.006), 0.0, 0.9 + aNrm.x * 2.0);
  vTol = tolV;
  gl_Position = uPassViewProj * vec4(aPos + V * min(tolV / max(V.y, 0.05) * 1.5, d * 0.05), 1.0);
}`;

const FS = `
#include <lighting>
#include <depth>
#include <fog>
#include <noise>
#include <paper>
#include <sky>
#if WB_TIER > 0
#include <watermarch>
#endif
uniform vec4 uRing[${MAX_RINGS}];   // x, z, birth (view s), height m
uniform vec4 uRingP[${MAX_RINGS}];  // speed m/s, wavelength m, life s, 0
uniform vec4 uTrack[${MAX_TRACK}];  // furrow track newest first: x, z, time, strength
uniform vec4 uInfo;                 // x rings, y track points, w < 0: debug
in vec3 vP; in float vTol; in vec2 vD;
out vec4 oColor;
${WATER_GLSL}
/** Printed rings: a white line where the ring is now and a thinner one behind it. */
float rings(vec2 xz, float fw) {
  float m = 0.0; int n = int(uInfo.x + 0.5);
  for (int i = 0; i < ${MAX_RINGS}; i++) {
    if (i >= n) break;
    vec4 r = uRing[i], p = uRingP[i]; float age = uTime.x - r.z;
    if (age < 0.0 || age > p.z) continue;
    float d = length(xz - r.xy), R = p.x * age + 0.12, life = 1.0 - age / p.z, w = (0.03 + 0.05 * min(r.w * 40.0, 1.5)) * (0.35 + 0.65 * life), f = max(fw * 0.8, 0.012);
    if (abs(d - R) > p.y * 2.0 + w + f) continue;
    float a = 1.0 - smoothstep(w - f, w + f, abs(d - R)), b = (1.0 - smoothstep(w * 0.55 - f, w * 0.55 + f, abs(d - R + p.y * 0.9))) * step(p.y, R);
    m = max(m, max(a, 0.8 * b) * smoothstep(0.0, 0.35, life) * min(w / f, 1.0));
  }
  return m;
}
/** The wake of a fast low pass: two white strips spreading from the line of flight, torn paper between them while it is fresh. */
float furrow(vec2 xz, float fw) {
  int n = int(uInfo.y + 0.5); if (n < 2) return 0.0;
  float best = 1e9, bAge = 0.0, bStr = 0.0, along = 0.0;
  for (int i = 0; i < ${MAX_TRACK - 1}; i++) {
    if (i + 1 >= n) break;
    vec4 A = uTrack[i], B = uTrack[i + 1]; if (A.z - B.z > 0.45) continue;
    vec2 ab = B.xy - A.xy; float L2 = dot(ab, ab); if (L2 < 1e-4) continue;
    float h = clamp(dot(xz - A.xy, ab) / L2, 0.0, 1.0), dd = length(xz - A.xy - ab * h);
    if (dd < best) { best = dd; bAge = uTime.x - mix(A.z, B.z, h); bStr = mix(A.w, B.w, h); along = dot(xz, ab) * inversesqrt(L2); }
  }
  if (bAge < 0.0 || bAge > 3.2 || bStr <= 0.0 || best > 30.0) return 0.0;
  float fade = (1.0 - bAge / 3.2) * min(1.0, bStr * 2.0), arm = 0.7 + bAge * 4.6 + 0.35 * abs(sin(along * 1.3)), w = (0.10 + 0.16 * bStr) * fade, f = max(fw, 0.02);
  float m = 1.0 - smoothstep(w - f, w + f, abs(best - arm));
  m = max(m, 0.8 * (1.0 - smoothstep(w * 0.6 - f, w * 0.6 + f, abs(best - arm * 0.62))));
  float c = (0.55 + 0.2 * sin(along * 2.1)) * max(0.0, 1.0 - bAge * 0.8);
  return max(m, (1.0 - smoothstep(c - f, c + f, best)) * step(0.03, c));
}
vec3 gM; vec2 gL;
/** A sheet over the one below where v > 0 (metric as in terrain-paper.js): f metres to its cut edge. */
void lay(inout vec3 cur, inout float sh, vec3 col, float v, float thick) {
  vec2 d = vec2(dFdx(v), dFdy(v)); float g = sqrt(max(gM.z * d.x * d.x - 2.0 * gM.y * d.x * d.y + gM.x * d.y * d.y, 1e-14));
  vec3 e = wbLay(v / g, (abs(d.x) + abs(d.y)) * 0.75 / g, thick, 0.4 + 0.6 * smoothstep(-0.4, 0.6, dot(d, gL) / max(length(d), 1e-9)));
  sh = mix(sh * (1.0 - 0.75 * e.z), 1.0, e.x); cur = mix(cur, mix(col, col * 1.08 + 0.06, e.y), e.x);
}
/** The slow swing of cut edge k (m): scallops along the shore that slide, neighbours against each other. */
float swing(vec2 p, float k, float t) {
  float a = 0.9 + k * 2.1, s = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
  return 0.75 * abs(sin(dot(p, vec2(cos(a), sin(a))) * (0.62 - 0.09 * k) + s * t * 0.16)) + 0.45 * sin(dot(p, vec2(-sin(a), cos(a))) * (0.31 - 0.04 * k) - s * t * 0.11 + k);
}
void main() {
  if (uInfo.w < 0.0) { oColor = vec4(1.0, 0.0, 1.0, 1.0); return; }   // debug.xray
  vec3 P = vP, Vd = uCamPos.xyz - P; float dist = length(Vd); Vd /= max(dist, 1e-3);
  float t = uTime.x, fw = max(length(fwidth(P)) * 0.7071, 1e-4);
  vec3 vR = P - uCamPos.xyz, rx = dFdx(vR), ry = dFdy(vR); gM = vec3(dot(rx, rx), dot(rx, ry), dot(ry, ry)); gM /= max(gM.x * gM.z - gM.y * gM.y, 1e-12);
  gL = (mat3(uView) * uKeyDir.xyz).xy; gL /= max(length(gL), 1e-3);
  // ---- how deep it is under this pixel, along the view ray
  ivec2 fc = ivec2(gl_FragCoord.xy);
  float wz = wbViewDepth(P), sz = wbLinearDepth(texelFetch(uSceneDepth, fc, 0).r);
  bool poke = false;                                            // ground a little above the water that passed the biased depth test (see VS): shallow water
  if (sz < wz) {
    vec3 Ps = uCamPos.xyz - Vd * (dist * sz / max(wz, 1e-3));
    if (Ps.y > P.y + vTol + 0.04) discard;
    poke = true;
  }
  float rayLen = poke ? 0.08 / max(Vd.y, 0.03) : max(sz - wz, 0.0) * dist / max(wz, 1e-3), depthV = rayLen * max(Vd.y, 0.03);
  float dep = (sz - wz) * dist / max(wz, 1e-3) * max(Vd.y, 0.03);   // [ground] water over the ground straight under this pixel, < 0 where the ground pokes through (depthV is read a little beside it further down)
  vec3 under = texelFetch(uSceneColor, fc, 0).rgb;
#if WB_TIER > 0
  WbStrip S = wbStrips(P, t);
  vec3 bed = under; ivec2 fb = fc; float zb = sz;                // what lies under it is seen through the same strips, each a little beside the other
  if (!poke && depthV > 0.03 && dist < 90.0) {
    float mpx = dist * 2.0 / (uProj[1][1] * uScreen.y); ivec2 f2 = clamp(fc + ivec2(clamp(S.slide * 0.9, -0.12, 0.12) * min(depthV * 2.5, 1.0) / mpx, 0.0), ivec2(0), ivec2(uScreen.xy) - 1);
    float z2 = wbLinearDepth(texelFetch(uSceneDepth, f2, 0).r);
    if (z2 > wz + 0.02) { bed = texelFetch(uSceneColor, f2, 0).rgb; fb = f2; zb = z2; depthV = (z2 - wz) * dist / max(wz, 1e-3) * max(Vd.y, 0.03); }
  }
#endif
  // ---- the sheets: deep in the middle, a lighter one on it at 8, 3.6 and 1.3 m from the shore
  float s = vD.x, sh = 1.0, thk = clamp(dist * 0.0012, 0.05, 0.4);
  vec3 c = wBlue(3);
#if WB_TIER > 0
  c = wbPrint(c, wbSeigaiha((P.xz + vec2(t * 0.05, 0.0)) / 2.8), 0.13);
#endif
  lay(c, sh, wBlue(2), 7.4 + 1.5 * swing(P.xz, 2.0, t) - s, thk);
  lay(c, sh, wBlue(1), 3.3 + 1.0 * swing(P.xz, 1.0, t) - s, thk);
  lay(c, sh, wBlue(0), 1.0 + 0.62 * swing(P.xz, 0.0, t) - s, thk);
  vec3 white = wBlue(4); float wh = 0.0;
#if WB_TIER > 0
  if (dist < 160.0) {                                           // punched flecks: small white lozenges that open and close
    vec2 q = P.xz / vec2(2.3, 1.5) + vec2(t * 0.02, 0.0), id = floor(q), fq = fract(q) - 0.5; float h = wbHash12(id + 3.1), h2 = wbHash12(id + 17.7), h3 = wbHash12(id + 41.3);
    if (h < 0.26) { float sz2 = 0.11 * max(0.0, sin(t * (0.5 + h3) + h * 90.0)), ff = fw * 0.5, d = abs(fq.x - (h2 - 0.5) * 0.6) * 0.5 + abs(fq.y - (h3 - 0.5) * 0.6) * 1.5; wh = (1.0 - smoothstep(sz2 - ff, sz2 + ff, d)) * step(0.02, sz2) * smoothstep(1.2, 2.2, s) * (1.0 - smoothstep(110.0, 160.0, dist)); }
  }
#endif
  // ---- what swims under the surface shows through the paper
#if WB_TIER == 0
  ivec2 fb = fc; float zb = sz;
#endif
  float obj = 0.0;
  if (depthV > 0.03 && depthV < 1.6 && dist < 70.0 && s > 1.0) {   // a small thing: the bed a little way round it lies deeper
    float px = 0.75 / (dist * 2.0 / (uProj[1][1] * uScreen.y)), dn = 0.0; ivec2 hi = ivec2(uScreen.xy) - 1;
    for (int i = 0; i < 4; i++) { vec2 o = i < 2 ? vec2(i == 0 ? px : -px, 0.0) : vec2(0.0, i == 2 ? px * 0.6 : -px * 0.6); dn += step((zb - wz) + 0.16 / max(Vd.y, 0.1), wbLinearDepth(texelFetch(uSceneDepth, clamp(fb + ivec2(o), ivec2(0), hi), 0).r) - wz); }
    obj = step(2.5, dn);
  }
  // ---- the crest: a white scalloped strip pasted where the water meets land, a thin one round a stone
  float wv = abs(sin(dot(P.xz, vec2(1.7, 1.1)) + t * 0.4)), ws = abs(sin(dot(P.xz, vec2(1.3, -1.9)) - t * 0.3));
  // [ground] the bed is made of flat facets, so where it meets the water the edge would be a ruled line: the water sheet is torn a little before that,
  // in scallops with fibres: by its depth, and (while it is shallow) by the distance to the rim of its own mesh, which is a polygon too.
  // eF = metres inside the torn edge · sF = the same near the shore, farther out the mesh's own distance
  float fib = wbSheet(P.xz * 0.7).x - 0.5, torn = 0.004 + 0.026 * ws + 0.018 * abs(sin(dot(P.xz, vec2(0.47, 0.61)) + 1.7)) + 0.05 * max(fib + 0.18, 0.0), nearE = 1.0 - smoothstep(50.0, 100.0, dist);
  vec2 dD = vec2(dFdx(dep), dFdy(dep)); float gD = clamp(sqrt(max(gM.z * dD.x * dD.x - 2.0 * gM.y * dD.x * dD.y + gM.x * dD.y * dD.y, 0.0)), 0.07, 0.5), 
    tornS = (0.05 + 0.32 * abs(sin(dot(P.xz, vec2(0.93, 0.55)) + 0.7 * sin(dot(P.xz, vec2(-0.41, 0.73))))) + 0.4 * max(fib + 0.12, 0.0)) * (1.0 - smoothstep(0.14, 0.34, dep)),
    eF = min((dep - torn) / gD, s - tornS), sF = mix(eF, s, max(smoothstep(0.7, 1.7, s), 1.0 - nearE));
#if WB_TIER > 0
  float paperOp = 1.0;
  { // three depths of tracing paper: the bed and what swims shows through the first two
    float w = max(fwidth(depthV), 1e-3), k1 = clamp((depthV - 0.22) / w + 0.5, 0.0, 1.0), k2 = clamp((depthV - 0.58) / w + 0.5, 0.0, 1.0);
    paperOp = (0.50 + 0.16 * k1 + 0.22 * k2) * (1.0 - 0.72 * obj);   // a fish shows its colours
  }
  // the foam: a torn white strip that reaches in from the shore, holds, and slips back, each bay in its own time; it leaves a thin line behind
  float pz = fract(t * 0.38 + 0.16 * sin(dot(P.xz, vec2(0.31, 0.19))) + 0.12 * sin(dot(P.xz, vec2(-0.17, 0.43)) + 2.0)), breath = smoothstep(0.0, 0.3, pz) - smoothstep(0.42, 1.0, pz);
  float tear = fib * 0.3, foamW = 0.38 + 0.30 * breath + 0.16 * wv + tear, fs = clamp(fwidth(sF), fw * 0.7, fw * 3.0);   // [ground] at the low of its breath still a band
  lay(c, sh, white, foamW - sF, thk * 0.8);
  { float w = 0.035 + 0.02 * wv, d = abs(sF - 0.78 - 0.14 * wv + tear * 0.7), ln = 1.0 - smoothstep(w - fs * 0.5, w + fs * 0.6, d); wh = max(wh, ln * (1.0 - breath) * smoothstep(0.35, 0.6, pz) * step(s, 1.4)); }
  // a white cut ring round whatever stands or floats in it
  if (dist < 42.0 && s > 0.35) {
    float rr = 0.075 + 0.02 * sin(t * 2.4 + dot(P.xz, vec2(0.8, 0.5)));
    vec4 cP = uViewProj * vec4(P, 1.0), cx = uViewProj[0] * rr, cz = uViewProj[2] * rr;
    for (int j = 0; j < WB_TIER * 4; j++) {
      float a = float(j) * 6.2832 / float(WB_TIER * 4) + 0.5; vec4 cq = cP + cx * cos(a) + cz * sin(a);
      float dz = cq.w - wbLinearDepth(textureLod(uSceneDepth, cq.xy / cq.w * 0.5 + 0.5, 0.0).r);
      if (dz > 0.012 && dz < 0.32 && dz * Vd.y < 0.07) wh = 1.0;
    }
  }
#else
  lay(c, sh, white, max(0.045 + 0.055 * wv - depthV - 0.4 * (smoothstep(0.7, 1.5, s) + smoothstep(50.0, 120.0, dist)), (0.18 + 0.24 * wv - s) * 0.2), thk * 0.7);
#endif
  float crest = (1.0 - smoothstep(0.02, 0.035, depthV)) * step(1.0, s) * (poke ? 0.0 : 1.0);
  wh = max(wh, max(crest, max(rings(P.xz, fw), furrow(P.xz, fw))));
  c = mix(c, white, clamp(wh, 0.0, 1.0)); sh = mix(sh, 1.0, wh);
  // ---- light: print-true paper, the shade one sheet drops on the next, the shadow of what stands over it, lamps
  vec3 deep = wShade(), up = vec3(0.0, 1.0, 0.0);
  vec3 col = c * (1.0 + (wbSheet(P.xz * 0.4).x - 0.5) * 0.14) * mix(deep, vec3(1.0), sh) * mix(deep * 0.92, vec3(1.0), wbShadow(P, up)) * wbWhite();
#if WB_TIER > 0
  float night = uSky[3].z, foam = max(wh, clamp((foamW - sF) / fs + 0.5, 0.0, 1.0));
  { // the bed through tracing paper, caustics sliding over it by day: thin pale cuts
    vec3 tint = mix(mix(vec3(0.54, 0.98, 1.14), wBlue(1) * 1.3, min(depthV * 0.8, 0.75)), vec3(0.92, 1.0, 1.03), max(0.75 * obj, 0.5 * night));   // aqua: sand under a grey-blue sheet would be mud
    float sun = (1.0 - night) * (1.0 - wLow()) * smoothstep(0.03, 0.12, depthV) * (1.0 - smoothstep(0.5, 1.0, depthV)) * (1.0 - smoothstep(18.0, 40.0, dist));
    vec2 q = P.xz * 1.9; float a = sin(q.x * 1.7 + 1.3 * sin(q.y * 1.3 + t * 0.55)) + sin(q.y * 2.1 + 1.2 * sin(q.x * 1.5 - t * 0.45)); vec2 da = vec2(dFdx(a), dFdy(a));   // outside of the branch: a gradient inside one is undefined at its border
    if (sun > 0.01) {
      float g = sqrt(max(gM.z * da.x * da.x - 2.0 * gM.y * da.x * da.y + gM.x * da.y * da.y, 1e-14)), px = (abs(da.x) + abs(da.y)) * 0.75 / g, d = (abs(abs(a - 0.05 + S.slide * 1.5) - 0.62)) / max(g, 1.1);
      bed *= 1.0 + 0.5 * sun * (1.0 - smoothstep(0.014, 0.014 + max(px, 0.006), d)) * min(1.0, 0.03 / max(px, 1e-4));
    }
    col = mix(bed * tint, col, max(paperOp, foam));
  }
  // what stands over the water comes back in it, cut in level strips that slide against each other: weak looking down, strong looking across
  float look = 1.0 - smoothstep(0.10, 0.70, Vd.y), kR = mix(0.10, 0.88, look) * smoothstep(0.15, 1.6, s) * (1.0 - smoothstep(130.0, 190.0, dist)) * (1.0 - foam) * (1.0 - 0.65 * obj);
  if (kR > 0.02) {
    vec3 R = normalize(vec3(-Vd.x, max(Vd.y, 0.02), -Vd.z)); float white2 = wbWhite();
    float some = step(0.45, S.h); vec3 sky = wbSkyBase(R);
    col = mix(col, sky * mix(vec3(0.86, 0.95, 1.0), vec3(1.0), some), look * (0.12 + 0.24 * some) * smoothstep(0.15, 1.6, s) * wbStripCut(S, 0.86) * (1.0 - foam));
#ifdef EM_MARCH
    float hit, th; vec3 ob = emMarch(P + vec3(S.lat.x * S.slide, 0.015, S.lat.y * S.slide), R, hit, th);
    if (hit > 0.0) {
      float L = dot(ob, vec3(0.2126, 0.7152, 0.0722)), lamp = smoothstep(0.7, 1.6, L) * night;                       // deeper and cooler than the thing itself; a lamp keeps its gold
      ob = mix(ob * mix(vec3(0.70, 0.80, 0.90), vec3(0.84, 0.90, 0.96), some), ob, lamp);
      col = mix(col, ob, hit * kR * wbStripCut(S, mix(1.0, 0.46 + 0.36 * S.h, smoothstep(0.4, 7.0, th))));
    }
#endif
    // the sun or the moon: a row of cut discs, broken by the strips
    vec2 kh = uKeyDir.xz / max(length(uKeyDir.xz), 1e-3); float az = dot(S.fwd, vec2(-kh.y, kh.x)), dv = abs(Vd.y - uKeyDir.y);
    if (dot(S.fwd, kh) > 0.5 && dv < 0.3) {
      float w = 0.052 * (1.0 - dv / 0.3) * (0.55 + 0.9 * S.h), x = (w - abs(az - 0.03 * sin(t * 0.7 + S.h * 30.0))) * S.r / max(fw, 1e-3);
      col = mix(col, mix(wBlue(4), uKeyColor.rgb / max(max(uKeyColor.r, uKeyColor.g), 1e-3), 0.5) * white2 * 1.12, clamp(x + 0.5, 0.0, 1.0) * wbStripCut(S, 0.62) * 0.92);
    }
    // lamps after dark: long gold strips from the foot of the lamp toward the eye
    if (night > 0.25) {
      float hC = uCamPos.y - P.y; int n = int(uLightInfo.x + 0.5);
      for (int i = 0; i < 16; i++) {
        if (i >= n) break;
        vec3 Lp = uLightPos[i].xyz; float hl = Lp.y - P.y; vec2 e = Lp.xz - uCamPos.xz; float D = length(e); if (hl < 0.15 || hl > 12.0 || D > 90.0 || D < 1.5) continue;
        e /= D; if (dot(S.fwd, e) < 0.75) continue;
        float rs = D * hC / (hC + hl), a = smoothstep(rs * 0.42, rs, S.r) * (1.0 - smoothstep(rs * 1.04, max(D, rs * 1.2), S.r)); if (a < 0.02) continue;
        float x = (S.fwd.x * e.y - S.fwd.y * e.x) * S.r + S.slide * 1.3, w = (0.05 + 0.0075 * D) * (0.35 + 0.9 * a) * (0.45 + 1.0 * S.h);
        vec3 lc = uLightCol[i].rgb; lc /= max(max(lc.r, lc.g), max(lc.b, 1e-3)); float warm = smoothstep(-0.02, 0.12, lc.r - lc.b); lc = mix(lc * lc * 0.8, vec3(1.0, 0.60, 0.19), 0.85 * warm); w *= 0.55 + 0.45 * warm;   // gold paper for every warm lamp, dyed paper for the others
        col = mix(col, lc * white2 * 1.12 + 0.01, clamp((w - abs(x)) / max(fw, 1e-3) + 0.5, 0.0, 1.0) * wbStripCut(S, 0.35 + 0.4 * a) * min(1.0, a * 1.4) * (0.5 + 0.42 * warm) * night * smoothstep(0.1, 0.8, s));
      }
    }
  }
#else
  col = mix(col, under * mix(deep, vec3(1.0), 0.6) + col * 0.22, obj * 0.85 * exp(-depthV * 0.5) * (1.0 - wh));
#endif
  col += c * wbPointLights(P, up);
  col = wbFog(col, P);
  float shore = mix(clamp(0.5 + (depthV - 0.006 - 0.016 * ws) / max(fwidth(depthV) * 1.2, 1e-4), 0.0, 1.0), clamp(0.5 + eF / (fw * 1.3), 0.0, 1.0), nearE);   // a torn edge on the sand too
  oColor = vec4(clamp(mix(under, col, shore), 0.0, 1024.0), 1.0);   // [orch] 6d: never above the half-float range, no negative light
}`;

// ================================================================== surfaces (per island, streamed)
const S0 = { m: 0, h: 0, d: 0, top: 0, bot: 0 }, C0 = {};
const ST_NEW = 0, ST_SCAN = 1, ST_DRY = 2, ST_WET = 3, ST_BUILD = 4, ST_DONE = 5;
let g = null, programs = [null, null, null], ents = [], drawList = [], drawN = 0;
let lastFrame = null;

function streamDist(q) { return q.index === 0 ? 900 : q.index === 1 ? 1300 : 1800; }

function makeEntries() {
  ents = [];
  for (const isl of WB.world.islands) {
    const b = isl.bounds; if (!b) continue;
    ents.push({ isl, st: ST_NEW, row: 0, wet: null, grid: null, mesh: null, fish: null, dist: 1e9,
      cx: (b.minX + b.maxX) / 2, cz: (b.minZ + b.maxZ) / 2, rad: Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2,
      box: [0, 0, 0, 0, 0, 0] });
  }
}

const SCAN = 2;
// [land] 5c: pool water only — a flooded paddy (cover.paddy) is the terrain's own mirror, never a slab of ours
const poolW = (c) => c.water - (c.paddy || 0);
/** One row of the coarse scan; returns true when the island is done. */
function scanRow(e) {
  const W = WB.world, isl = e.isl, b = isl.bounds;
  const mx = Math.floor((b.maxX - b.minX) / SCAN) + 1, mz = Math.floor((b.maxZ - b.minZ) / SCAN) + 1;
  if (!e.wet) e.wet = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, n: 0, levels: new Set(), mx, mz, mask: null };
  const z = b.minZ + e.row * SCAN;
  if (z > b.maxZ) return true;
  for (let ci = 0, x = b.minX; x <= b.maxX; x += SCAN, ci++) {
    W.sampleFast(isl, x, z, S0);
    if (!(S0.m > 0.3)) continue;
    W.cover(isl, x, z, C0);
    if (poolW(C0) > 0.01) {   // [land] 5c: paddies are drawn by the terrain shader
      const w = e.wet; w.n++; if (w.levels.size < 64) w.levels.add(Math.round(C0.waterY * 10));
      if (!w.mask) w.mask = new Uint8Array(mx * mz);
      w.mask[e.row * mx + ci] = 1;
      if (x < w.minX) w.minX = x; if (x > w.maxX) w.maxX = x; if (z < w.minZ) w.minZ = z; if (z > w.maxZ) w.maxZ = z;
    }
  }
  e.row++;
  return false;
}

function startBuild(e) {
  const w = e.wet, area = w.n * SCAN * SCAN;
  // many levels (flooded terraces): narrow treads need a fine grid; one wide level (a mirror plain): coarse is fine
  e.multi = w.levels.size > 8;
  const c = e.multi ? Math.max(1.2, Math.min(2, Math.sqrt(area / 60000))) : Math.max(0.8, Math.min(4, Math.sqrt(area / 14000)));
  const x0 = w.minX - SCAN - 1, z0 = w.minZ - SCAN - 1, x1 = w.maxX + SCAN + 1, z1 = w.maxZ + SCAN + 1;
  const nx = Math.ceil((x1 - x0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1;
  e.grid = { c, x0, z0, nx, nz, w: new Float32Array(nx * nz), L: new Float32Array(nx * nz), top: new Float32Array(nx * nz) };
  e.row = 0; e.st = ST_BUILD;
}
function buildRow(e) {
  const W = WB.world, G = e.grid, isl = e.isl, j = e.row;
  if (j >= G.nz) return true;
  const z = G.z0 + j * G.c;
  const w = e.wet, b = isl.bounds, cj = Math.round((z - b.minZ) / SCAN);
  for (let i = 0; i < G.nx; i++) {
    const x = G.x0 + i * G.c, k = j * G.nx + i;
    // only near water found by the coarse scan (3×3 coarse cells)
    const ci = Math.round((x - b.minX) / SCAN);
    let near = false;
    for (let dj = -1; dj <= 1 && !near; dj++) for (let di = -1; di <= 1; di++) {
      const a = ci + di, c = cj + dj;
      if (a >= 0 && c >= 0 && a < w.mx && c < w.mz && w.mask[c * w.mx + a]) { near = true; break; }
    }
    if (!near) { G.w[k] = 0; G.L[k] = 0; G.top[k] = -1e9; continue; }
    W.cover(isl, x, z, C0);
    G.w[k] = C0.m > 0 ? poolW(C0) : 0; G.L[k] = C0.waterY; G.top[k] = C0.m > 0 ? C0.top : -1e9;   // [land] 5c: pool water only
  }
  e.row++;
  return false;
}
const FAR_D = 14;
/** Metres to the shore for every wet node of the grid (two-pass chamfer), ≤ FAR_D; a lake wider than that is squeezed beyond its first 2 m so its sheets keep their share. [ground] In steps of a dozen rows: the whole of a wide lake in one go was a frame lost. */
function* shoreDistance(G) {
  const { nx, nz, c, w } = G, D = G.D = new Float32Array(nx * nz), q = c * 1.4142; let mx = 0;
  for (let k = 0; k < D.length; k++) D[k] = w[k] > 0.01 ? 1e6 : 0;
  yield;
  const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : D[j * nx + i]);
  for (let j = 0; j < nz; j++) { if (j % 12 === 11) yield; for (let i = 0; i < nx; i++) { const k = j * nx + i; if (D[k]) D[k] = Math.min(D[k], at(i - 1, j) + c, at(i, j - 1) + c, at(i - 1, j - 1) + q, at(i + 1, j - 1) + q); } }
  for (let j = nz - 1; j >= 0; j--) { if (j % 12 === 0) yield; for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (D[k]) { D[k] = Math.min(D[k], at(i + 1, j) + c, at(i, j + 1) + c, at(i + 1, j + 1) + q, at(i - 1, j + 1) + q); if (D[k] > mx) mx = D[k]; } } }
  yield;
  const kS = mx > 16 ? (FAR_D - 1) / (mx - 2) : 1;
  for (let k = 0; k < D.length; k++) { const d = D[k] - c * 0.5; D[k] = Math.min(FAR_D, d < 2 ? d : 2 + (d - 2) * kS); }
}
// corner usable at level L: wet at that level, or under ground (terrain hides the plane there)
function okAt(isl, x, z, L, multi) {
  WB.world.cover(isl, x, z, C0);
  return (!multi && C0.m > 0 && C0.top >= L + 0.03) || (poolW(C0) > 0.01 && Math.abs(C0.waterY - L) < 0.03);
}
const cx = [0, 1, 1, 0], cz = [0, 0, 1, 1], px = new Float64Array(4), pz = new Float64Array(4);
/** One row of quads (sliced: pulling corners back costs a few cover calls each); true when the island is done. */
function emitRow(e) {
  const G = e.grid, isl = e.isl;
  if (!e.acc) { if (!e.sd) e.sd = shoreDistance(G); if (!e.sd.next().done) return false; e.sd = null; e.acc = { pos: [], dat: [], idx: [], fish: [], share: new Map(), min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], j: 0 }; }
  const A = e.acc, dat = A.dat, D = G.D, pos = A.pos, idx = A.idx, fish = A.fish, share = A.share, min = A.min, max = A.max, j = A.j;
  if (j >= G.nz - 1) { finishBuild(e); return true; }
  A.j++;
  const vert = (k, x, z, L) => {               // k < 0: a pulled corner (not shared)
    const key = k < 0 ? -1 : k * 8192 + ((Math.round(L * 20) % 8192) + 8192) % 8192;
    let v = key >= 0 ? share.get(key) : undefined;
    if (v === undefined) {
      v = pos.length / 3; pos.push(x, L, z); dat.push(k < 0 ? 0.03 : Math.max(0, Math.min(9, L - G.top[k])), k < 0 ? 0 : D[k]);
      if (key >= 0) share.set(key, v);
      if (x < min[0]) min[0] = x; if (x > max[0]) max[0] = x; if (z < min[2]) min[2] = z; if (z > max[2]) max[2] = z;
      if (L < min[1]) min[1] = L; if (L > max[1]) max[1] = L;
    }
    return v;
  };
  // plain quads (no corner pulled) of one level are merged along the row into one long quad
  let r0 = -1, r1 = -1, rL = 0, rO = false;
  const flush = () => {
    if (r0 < 0) return;
    const k00 = j * G.nx + r0, k10 = j * G.nx + r1 + 1, k01 = k00 + G.nx, k11 = k10 + G.nx;
    const xa = G.x0 + r0 * G.c, xb = G.x0 + (r1 + 1) * G.c, za = G.z0 + j * G.c, zb = za + G.c;
    const v0 = vert(k00, xa, za, rL), v1 = vert(k10, xb, za, rL), v2 = vert(k11, xb, zb, rL), v3 = vert(k01, xa, zb, rL);
    idx.push(v0, v3, v2, v0, v2, v1);         // +Y up, CCW-outward: (0,0)→(0,1)→(1,1) seen from above
    r0 = -1;
  };
  for (let i = 0; i < G.nx - 1; i++) {
    let best = -1, bw = 0.01;
    for (let q = 0; q < 4; q++) { const k = (j + cz[q]) * G.nx + i + cx[q]; if (G.w[k] > bw) { bw = G.w[k]; best = k; } }
    if (best < 0) { flush(); continue; }
    const L = G.L[best];
    let wx = 0, wz = 0, wn = 0, moved = 0;
    const good = [false, false, false, false];
    for (let q = 0; q < 4; q++) {
      const k = (j + cz[q]) * G.nx + i + cx[q];
      good[q] = (G.w[k] > 0.01 && Math.abs(G.L[k] - L) < 0.03);
      if (good[q]) { wx += G.x0 + (i + cx[q]) * G.c; wz += G.z0 + (j + cz[q]) * G.c; wn++; }
    }
    wx /= wn; wz /= wn;
    for (let q = 0; q < 4; q++) {
      const k = (j + cz[q]) * G.nx + i + cx[q];
      let x = G.x0 + (i + cx[q]) * G.c, z = G.z0 + (j + cz[q]) * G.c;
      if (!good[q] && (e.multi || !(G.top[k] >= L + 0.03))) {
        // pull the corner back toward the wet side until it is wet (or under ground, for single-level water)
        let a = 0, b = 1;                       // fraction from the wet centroid (0) to the corner (1)
        for (let it = 0, nit = e.multi ? 3 : 5; it < nit; it++) { const m = (a + b) / 2; if (okAt(isl, wx + (x - wx) * m, wz + (z - wz) * m, L, e.multi)) a = m; else b = m; }
        x = wx + (x - wx) * a; z = wz + (z - wz) * a; moved |= 1 << q;
      }
      px[q] = x; pz[q] = z;
    }
    if (wn === 4 && bw > 0.99 && ((i * 7 + j * 13) % 11 === 0) && fish.length < 600) fish.push(wx, L, wz);
    if (!moved) {                                // only the open middle is merged: nearer the shore every vertex carries its own distance
      const k = j * G.nx + i, open = D[k] === FAR_D && D[k + 1] === FAR_D && D[k + G.nx] === FAR_D && D[k + G.nx + 1] === FAR_D;
      if (r0 >= 0 && rL === L && r1 === i - 1 && open && rO) r1 = i; else { flush(); r0 = r1 = i; rL = L; rO = open; }
      continue;
    }
    flush();
    // pulled corners can fold a triangle: pick the diagonal that keeps both faces up, drop slivers
    const ar = (a, b, c) => (pz[b] - pz[a]) * (px[c] - px[a]) - (px[b] - px[a]) * (pz[c] - pz[a]);
    let t0 = [0, 3, 2], t1 = [0, 2, 1];
    if (ar(0, 3, 2) <= 1e-6 || ar(0, 2, 1) <= 1e-6) { t0 = [0, 3, 1]; t1 = [3, 2, 1]; }
    const vi = [0, 0, 0, 0];
    for (let q = 0; q < 4; q++) vi[q] = vert(moved & (1 << q) ? -1 : (j + cz[q]) * G.nx + i + cx[q], px[q], pz[q], L);
    if (ar(t0[0], t0[1], t0[2]) > 1e-6) idx.push(vi[t0[0]], vi[t0[1]], vi[t0[2]]);
    if (ar(t1[0], t1[1], t1[2]) > 1e-6) idx.push(vi[t1[0]], vi[t1[1]], vi[t1[2]]);
  }
  flush();
  return false;
}
function finishBuild(e) {
  const A = e.acc, pos = A.pos, idx = A.idx, fish = A.fish, min = A.min, max = A.max;
  e.grid = null; e.acc = null;
  if (!idx.length) { e.st = ST_DRY; return; }
  const p = new Float32Array(pos), nrm = new Float32Array(pos.length), tol = e.multi ? 0.35 : 0;
  for (let i = 0, k = 0; i < nrm.length; i += 3) { nrm[i] = tol; nrm[i + 1] = A.dat[k++]; nrm[i + 2] = A.dat[k++]; }   // tolerance · depth of the bed · metres to the shore
  e.data = { pos: p, nrm, idx: new Uint32Array(idx), bounds: { min, max } };
  e.mesh = g.mesh(e.data);
  e.box[0] = min[0]; e.box[1] = min[1] - 0.5; e.box[2] = min[2]; e.box[3] = max[0]; e.box[4] = max[1] + 0.5; e.box[5] = max[2];
  e.fish = new Float32Array(fish.length ? fish : [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]);
  e.tris = idx.length / 3;
  e.st = ST_DONE;
}

function stream(frame) {
  const ex = frame.cam.pos.x, ez = frame.cam.pos.z, R = streamDist(frame.q);
  for (const e of ents) e.dist = Math.max(0, Math.hypot(e.cx - ex, e.cz - ez) - e.rad);
  // drop far meshes (hysteresis); a dropped island keeps its scan result (ST_WET)
  for (const e of ents) if (e.st === ST_DONE && e.dist > R + 250) { e.mesh.dispose(); e.mesh = null; e.st = ST_WET; }
  for (const e of ents) if (e.st === ST_WET && e.data && e.dist <= R) { e.mesh = g.mesh(e.data); e.st = ST_DONE; }   // kept CPU data: upload only
  const t0 = performance.now(), budget = WB.turns && WB.turns.covered ? 7 : Math.max(0.8, Math.min(2.5, frame.q.buildMs * 0.35));   // [ground] a row of a wide island may take 2 ms by itself
  let pending = 0, mine = -1;
  for (;;) {
    let job = null;
    for (const e of ents) {
      if (e.dist > R) continue;
      if (e.st === ST_NEW || e.st === ST_SCAN || e.st === ST_WET || e.st === ST_BUILD) { pending++; if (!job || e.dist < job.dist) job = e; }
    }
    if (!job || performance.now() - t0 > budget) break;
    if (mine < 0) mine = !WB.turns || WB.turns.mine(frame, 'water') ? 1 : 0;   // [ground] one builder a frame
    if (!mine) break;
    pending = 0;
    if (job.st === ST_NEW) { job.st = ST_SCAN; job.row = 0; job.wet = null; }
    if (job.st === ST_SCAN) {
      while (performance.now() - t0 < budget) {
        if (scanRow(job)) { job.st = job.wet.n ? ST_WET : ST_DRY; break; }
      }
    } else if (job.st === ST_WET) startBuild(job);
    else if (job.st === ST_BUILD) {
      while (performance.now() - t0 < budget) { if (job.row < job.grid.nz) buildRow(job); else if (emitRow(job)) break; }
    }
  }
  if (pending) frame.busy(pending);
}

// ================================================================== ripple sources
const ringA = new Float32Array(MAX_RINGS * 4), ringB = new Float32Array(MAX_RINGS * 4);
const track = new Float32Array(MAX_TRACK * 4);
const liveA = new Float32Array(MAX_RINGS * 4), liveB = new Float32Array(MAX_RINGS * 4);
let liveN = 0;
/** Pack the rings still alive (and near the camera) to the front: the shader loops over these only. */
function packRings(t, ex, ez) {
  liveN = 0;
  for (let i = 0; i < ringCount; i++) {
    const o = i * 4, age = t - ringA[o + 2];
    if (age < 0 || age > ringB[o + 2]) continue;
    if (Math.abs(ringA[o] - ex) > 220 || Math.abs(ringA[o + 1] - ez) > 220) continue;
    const d = liveN * 4;
    for (let k = 0; k < 4; k++) { liveA[d + k] = ringA[o + k]; liveB[d + k] = ringB[o + k]; }
    liveN++;
  }
}
let clapSeen = -1; // [touch]
let ringHead = 0, ringCount = 0, trackN = 0, trackT = -1, skimT = -1, fishT = 0, footT = 0, npcT = 0, seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function addRing(x, z, t, h, speed, lam, life) {
  const o = ringHead * 4;
  ringA[o] = x; ringA[o + 1] = z; ringA[o + 2] = t; ringA[o + 3] = h;
  ringB[o] = speed; ringB[o + 1] = lam; ringB[o + 2] = life; ringB[o + 3] = 0;
  ringHead = (ringHead + 1) % MAX_RINGS; ringCount = Math.min(MAX_RINGS, ringCount + 1);
}
const over = { y: 0, ok: false };
/** Water level under (x,z) from the built surfaces (null-free: writes `over`). */
function waterUnder(x, z) {
  over.ok = false;
  for (const e of ents) {
    if (e.st !== ST_DONE) continue;
    const b = e.box; if (x < b[0] - 1 || x > b[3] + 1 || z < b[2] - 1 || z > b[5] + 1) continue;
    WB.world.cover(e.isl, x, z, C0);
    if (poolW(C0) > 0.3) { over.ok = true; over.y = C0.waterY; return over; }
  }
  return over;
}
function ripples(frame) {
  const t = frame.time, s = frame.sim;
  // the traveller: rings while low over water, a furrow track while fast and low
  if (s && s.p) {
    const p = s.p.pos, sp = s.p.speed !== undefined ? s.p.speed : Math.hypot(s.p.vel.x, s.p.vel.y, s.p.vel.z);
    waterUnder(p.x, p.z);
    const h = over.ok ? p.y - over.y : 1e9;
    if (h < 6 && h > -1) {
      const k = Math.min(1, (6 - h) / 4.5);
      const every = sp > 8 ? 0.14 : 0.7;
      if (t - skimT > every && (sp > 2 || h < 1.6)) {
        skimT = t; addRing(p.x, p.z, t, 0.03 * k * (sp > 8 ? 1 : 0.6), sp > 8 ? 2.4 : 1.1, sp > 8 ? 0.7 : 0.45, 2.6);
      }
      if (sp > 14 && t - trackT > 0.18) {
        trackT = t; track.copyWithin(4, 0, (MAX_TRACK - 1) * 4);
        track[0] = p.x; track[1] = p.z; track[2] = t; track[3] = k * Math.min(1, (sp - 14) / 20);
        trackN = Math.min(MAX_TRACK, trackN + 1);
      }
    }
  }
  if (trackN && t - track[2] >= 4) trackN = 0;                  // the whole track has aged out
  { const K = s && s.touch && s.touch.clap; if (K && K.n !== clapSeen) { if (clapSeen >= 0 && s.clock - K.t < 0.2) { const V = WB.touch.K.clapV; addRing(K.x, K.z, t, 0.05, V, 1.5, K.r / V + 0.1); addRing(K.x, K.z, t, 0.04, 9, 1, 1.5); addRing(K.x, K.z, t, 0.03, 4, 0.7, 2.6); } clapSeen = K.n; } } // [touch] a clap runs out over the water too
  // fall feet: steady rings where a fall meets a pool
  const F = WB.waterFalls;
  if (F && F.feet && t - footT > 0.42) {
    footT = t;
    const ex = frame.cam.pos.x, ez = frame.cam.pos.z, ft = F.feet;
    for (let i = 0; i < ft.length; i += 4) {
      if (Math.abs(ft[i] - ex) > 160 || Math.abs(ft[i + 2] - ez) > 160) continue;
      const w = ft[i + 3];
      addRing(ft[i] + (rnd() - 0.5) * w * 0.8, ft[i + 2] + (rnd() - 0.5) * w * 0.5, t, 0.012, 0.9, 0.38, 2.2);
    }
  }
  // people standing in the water: a slow ring now and then at their feet
  const NP = WB.world.npcs;
  if (NP && NP.length && t - npcT > 1.3) {
    npcT = t;
    const ex = frame.cam.pos.x, ez = frame.cam.pos.z;
    for (let i = 0; i < NP.length; i++) {
      const q = NP[i].pos; if (!q || Math.abs(q.x - ex) > 70 || Math.abs(q.z - ez) > 70) continue;
      waterUnder(q.x, q.z);
      if (over.ok && Math.abs(q.y - over.y) < 0.6) addRing(q.x, q.z, t, 0.014, 0.7, 0.45, 3.2);
    }
  }
  // now and then an unseen fish
  if (t > fishT) {
    fishT = t + 2.5 + rnd() * 6;
    let e = null;
    for (const c of ents) if (c.st === ST_DONE && c.dist < 90 && (!e || rnd() < 0.5)) e = c;
    if (e) {
      const n = e.fish.length / 3, k = Math.floor(rnd() * n) * 3;
      addRing(e.fish[k] + (rnd() - 0.5) * 2, e.fish[k + 2] + (rnd() - 0.5) * 2, t, 0.03, 0.55, 0.32, 3.6);
    }
  }
}

// ================================================================== debug GPU timing (debug.gpu only)
let tExt = null; const tPend = [], gpu = { water: 0, falls: 0, base: 0, n: 0, cpu: 0 };
function qBegin() {
  if (!debug.gpu) return null;
  const gl = g.gl; tExt = tExt || gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!tExt) return null;
  const q = gl.createQuery(); gl.beginQuery(tExt.TIME_ELAPSED_EXT, q); return q;
}
function qEnd(q, kind) { if (q) { g.gl.endQuery(tExt.TIME_ELAPSED_EXT); tPend.push(q, kind); } }
function qPoll() {
  if (!tPend.length) return;
  const gl = g.gl, dis = gl.getParameter(tExt.GPU_DISJOINT_EXT);
  while (tPend.length && gl.getQueryParameter(tPend[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = tPend.shift(), kind = tPend.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
    gl.deleteQuery(q);
    if (!dis) { gpu[kind] = gpu.n < 2 ? ms : gpu[kind] * 0.95 + ms * 0.05; if (kind === 'water') gpu.n++; }
  }
}

// ================================================================== module
const tierOf = (q) => (q.index >= 2 ? 2 : q.index);
function program(tier) {
  if (!programs[tier]) programs[tier] = g.program('water.surface', VS, FS, { defines: Object.assign({ WB_TIER: tier }, tier ? { EM_MARCH: tier === 1 ? 7 : 11 } : {}) });
  return programs[tier];
}
const info = new Float32Array(4), XRAY = { depthFunc: 'always' }, REPEAT = { depthFunc: 'lequal' };

if (V && V.addModule) V.addModule({
  name: 'water', slot: 'water',
  init(gg) {
    g = gg; programs = [null, null, null];
    if (ents.length) for (const e of ents) if (e.mesh) { e.mesh = null; }
    makeEntries();
    drawList = new Array(MAX_DRAW).fill(null); drawN = 0;
    if (WB.waterFalls) WB.waterFalls.init(g);
    program(tierOf(V.q));                                         // [near] compiled at load, not at the first pond
  },
  quality() { programs = [null, null, null]; program(tierOf(V.q)); },
  update(frame) {
    lastFrame = frame;
    if (debug.gpu) qPoll();
    if (debug.off) return;
    const c0 = performance.now();
    stream(frame);
    ripples(frame);
    packRings(frame.time, frame.cam.pos.x, frame.cam.pos.z);
    // nearest built surfaces in view
    drawN = 0;
    for (const e of ents) {
      if (e.st !== ST_DONE) continue;
      const b = e.box;
      if (!frame.cullBox(b[0], b[1], b[2], b[3], b[4], b[5])) continue;
      if (drawN < MAX_DRAW) { drawList[drawN++] = e; continue; }
      let far = 0; for (let i = 1; i < drawN; i++) if (drawList[i].dist > drawList[far].dist) far = i;
      if (e.dist < drawList[far].dist) drawList[far] = e;
    }
    if (WB.waterFalls && debug.falls) WB.waterFalls.update(frame);
    gpu.cpu = gpu.cpu * 0.95 + (performance.now() - c0) * 0.05;
  },
  water(pass) {
    if (debug.off || !debug.surfaces || !drawN) return;
    if (debug.gpu) qEnd(qBegin(), 'base');
    const tq = qBegin();
    const P = program(tierOf(V.q));
    P.use();
    info[0] = liveN; info[1] = trackN; info[2] = 0; info[3] = debug.xray ? -1 : 1;
    if (debug.xray) g.state(XRAY);
    P.set('uRing', liveA); P.set('uRingP', liveB); P.set('uTrack', track); P.set('uInfo', info);
    for (let i = 0; i < drawN; i++) drawList[i].mesh.draw();
    if (debug.repeat > 1) {                 // perf probe: shade the same pixels again (amplifies the cost above noise)
      g.state(REPEAT);
      for (let r = 1; r < debug.repeat; r++) for (let i = 0; i < drawN; i++) drawList[i].mesh.draw();
      g.state(g.OPAQUE);
    }
    if (debug.xray) g.state(g.OPAQUE);
    qEnd(tq, 'water');
  },
  opaque(pass) {                                                  // falls are hanging strips: solid paper
    if (debug.off || !debug.falls || !WB.waterFalls) return;
    const tq = qBegin();
    WB.waterFalls.draw(pass);
    qEnd(tq, 'falls');
  },
  dispose() {
    for (const e of ents) if (e.mesh) { e.mesh.dispose(); e.mesh = null; if (e.st === ST_DONE) e.st = ST_WET; }
    if (WB.waterFalls) WB.waterFalls.dispose();
  },
});

/** Test hook (Node or browser): build one island's surface synchronously with the streaming code path.
    → null (no water) | {pos: Float32Array, idx: Uint32Array, tol, cell, levels}. `gg` = {mesh(data)} stub or real g. */
function buildSync(isl, gg) {
  const g0 = g; g = gg || { mesh: (d) => d };
  try {
    const b = isl.bounds;
    const e = { isl, st: ST_SCAN, row: 0, wet: null, grid: null, mesh: null, fish: null, dist: 0, cx: 0, cz: 0, rad: 0, box: [0, 0, 0, 0, 0, 0] };
    if (!b) return null;
    while (!scanRow(e));
    if (!e.wet.n) return null;
    startBuild(e);
    const cell = e.grid.c;
    while (e.row < e.grid.nz) buildRow(e);
    while (!emitRow(e));
    if (!e.mesh) return null;
    return { pos: e.mesh.pos, idx: e.mesh.idx, tol: e.mesh.nrm[0], cell, levels: e.wet.levels.size, multi: !!e.multi };
  } finally { g = g0; }
}

WB.water = {
  debug, buildSync, glsl: WATER_GLSL, src: { VS, FS },
  /** Surfaces state for tests/tools: [{id, state, tris, dist}] of islands with water. */
  surfaces: () => ents.filter((e) => e.st >= ST_WET && e.st !== ST_DRY || e.st === ST_DONE).map((e) => ({ id: e.isl.id, state: e.st, tris: e.tris || 0, dist: Math.round(e.dist) })),
  /** debug.gpu = true → EMA of GPU ms per pass (timer queries) + CPU ms of update. */
  gpu: () => ({ water: +gpu.water.toFixed(3), falls: +gpu.falls.toFixed(3), base: +gpu.base.toFixed(3), cpu: +gpu.cpu.toFixed(3), n: gpu.n }),
  drawn: () => drawList.slice(0, drawN).map((e) => e.isl.id),
  rings: () => liveN, track: () => trackN,
  /** debug: add a ring now (view time) — x, z, height m, speed m/s, wavelength m, life s. */
  addRing: (x, z, h = 0.03, sp = 1.5, lam = 0.5, life = 3) => addRing(x, z, lastFrame ? lastFrame.time : 0, h, sp, lam, life),
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
