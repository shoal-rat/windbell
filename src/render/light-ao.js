/* WB.lightAO — screen-space ambient occlusion (owner: light). Run by WB.view right after the opaque pass is resolved
   (before sky, water and transparent things, which it therefore never greys):
   1 ao (half res): world position + normal from the resolved depth, a golden-angle disc of samples rotated by a FIXED
     4×4 interleave of 16 angles (the blur covers exactly one period → no pattern, nothing swims), more of them near the
     point: what touches holds more shade than what passes by; obscurance with a range falloff (no halo).
     + CONTACT: a short march toward the key through the depth buffer: the foot of everything that stands on something is dark
     where the shadow map's texel is too coarse (hooves, pebbles, blades, a sheet lying on a sheet).
     + BOUNCE: the same samples bring the lit colour of the sheets round the point (red posts warm the paving, the lawn greens
     a white wall): one bounce of the light, as paper does it.
     Each is written as a share of the light the pixel already has, estimated from the rig itself — key (N·L × wbShadow), fill
     (wbFill × wbSkyVis), lamps (wbPointLights) — so albedo cancels and the pass can multiply. Out 0: r ambient factor, g view
     depth, b contact factor · out 1: rgb bounce share.
   2 blur (half res): 4×4 depth-aware box (one period of the interleave: removes the rotation pattern completely).
   3 apply (full res): depth-aware 4-tap upsample, multiplied into the HDR scene (blend DST_COLOR, ZERO).
   Tiers: low off (wbSkyVis is its occlusion) · med 6 samples · high 10 · ultra 16 and a wider radius. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const params = { radius: 1.35, strength: 2.5, maxPx: 90, on: true, show: 0, contact: 0.9, reach: 0.42, bounce: 0.8, seam: 0.62,   // contact strength · its reach near by, m · gain of the bounced colour
  ridge: 0.16, groove: 0.22, foldNear: 90, foldFar: 340, cut: 0.55, drop: 0.55, dropM: 0.3, cutFar: 170 };   // [paper] fold lines (foldLine)
// show: debug, 1 the factor replaces the scene · 2 only the bounce
const TIER = [null, { n: 6, r: 1.0, c: 5 }, { n: 10, r: 1.1, c: 8 }, { n: 16, r: 1.35, c: 12 }];

const AO_FS = `
#include <lighting>
#include <fog>
#include <tonemap>
in vec2 vUv;
#include <depth>
uniform vec4 uAO;   // x radius m, y strength, z samples, w max radius (full-res px)
uniform vec4 uTouch;   // x contact strength, y its reach m, z its steps, w bounce gain
uniform float uSeam;   // how much light a seam between two sheets loses
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oBounce;
ivec2 MX;
vec3 posAt(ivec2 p) {
  float d = texelFetch(uSceneDepth, p, 0).r;
  return wbWorldPos((vec2(p) + 0.5) * uScreen.zw, d);
}
/** 1 = nothing between P and the key within a hand's breadth .. 0 touched. The window depth is linear along a screen line, so the ray is walked there. */
float contactAt(vec3 P, vec3 N, float vd, float jit) {
  float len = uTouch.y * (1.0 + vd * 0.05);
  vec3 A = P + N * (0.01 + vd * 0.0015);
  vec4 c0 = uViewProj * vec4(A, 1.0), c1 = uViewProj * vec4(A + uKeyDir.xyz * len, 1.0);
  if (c1.w < 0.2 || c0.w < 0.2) return 1.0;
  vec3 s0 = c0.xyz / c0.w * 0.5 + 0.5, s1 = c1.xyz / c1.w * 0.5 + 0.5;
  float occ = 0.0, bias = 0.012 + vd * 0.0022, thick = 0.22 + vd * 0.012;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uTouch.z) break;
    float t = (float(i) + jit) / uTouch.z; t = t * (0.35 + 0.65 * t);
    vec3 q = mix(s0, s1, t); ivec2 px = ivec2(q.xy * uScreen.xy);
    if (px.x < 0 || px.y < 0 || px.x > MX.x || px.y > MX.y) break;
    float gap = wbLinearDepth(q.z) - wbLinearDepth(texelFetch(uSceneDepth, px, 0).r);
    occ = max(occ, smoothstep(bias, bias * 2.2, gap) * (1.0 - smoothstep(thick, thick * 2.0, gap)) * (1.0 - 0.75 * t));
  }
  return 1.0 - occ * uTouch.x;
}
void main() {
  MX = ivec2(uScreen.xy) - 1; oBounce = vec4(0.0);
  ivec2 fp = min(ivec2(gl_FragCoord.xy) * 2, MX);
  float d = texelFetch(uSceneDepth, fp, 0).r;
  if (d >= 0.99999) { oColor = vec4(1.0, 1e5, 1.0, 1.0); return; }
  vec3 P = posAt(fp);
  vec3 px1 = posAt(min(fp + ivec2(1, 0), MX)), px0 = posAt(max(fp - ivec2(1, 0), ivec2(0)));
  vec3 py1 = posAt(min(fp + ivec2(0, 1), MX)), py0 = posAt(max(fp - ivec2(0, 1), ivec2(0)));
  vec3 dx = dot(px1 - P, px1 - P) < dot(P - px0, P - px0) ? px1 - P : P - px0;
  vec3 dy = dot(py1 - P, py1 - P) < dot(P - py0, P - py0) ? py1 - P : P - py0;
  vec3 N = cross(dx, dy);
  N = dot(N, N) > 1e-14 ? normalize(N) : vec3(0.0, 1.0, 0.0);   // screen edge: a neighbour clamps onto P
  vec3 Vc = uCamPos.xyz - P;
  if (dot(N, Vc) < 0.0) N = -N;
  float vd = wbViewDepth(P);
  float R = uAO.x * (1.0 + vd * 0.006);
  float rpx = min(R * uProj[1][1] * 0.5 * uScreen.y / vd, uAO.w);
  float ao = 1.0, seam = 1.0; ivec2 cc = ivec2(gl_FragCoord.xy) & 3;
  float turn = float((cc.y & 1) * 2 + (cc.x & 1) + ((cc.y >> 1) * 2 + (cc.x >> 1)) * 4) / 16.0;
  vec3 bnc = vec3(0.0);
  if (rpx > 1.5) {
    // [round 5b] a FIXED 4×4 interleave of 16 rotations (ordered, not random): the 4×4 box blur averages exactly one
    // period, so a flat surface comes out without any pattern (CONTRACT §light 「no grain by construction」)
    float rnd = turn * 6.2831853;
    int n = int(uAO.z);
    float occ = 0.0, R2 = R * R, bias = 0.02 * R + vd * 0.0008, jr = fract(turn * 9.888 + 0.31);
    float rs = 0.3 + vd * 0.013, rs2 = rs * rs, sm = 0.0, sw = 0.0;   // the seam: what stands within a hand of the point, whatever the light
    for (int i = 0; i < 16; i++) {
      if (i >= n) break;
      float t = (float(i) + jr) / float(n);
      float a = rnd + float(i) * 2.39996;
      ivec2 q = clamp(fp + ivec2(vec2(cos(a), sin(a)) * (rpx * mix(t, sqrt(t), 0.45) + 0.7)), ivec2(0), MX);
      vec3 v = posAt(q) - P;
      float vv = dot(v, v);
      float w = 1.0 - smoothstep(R2, 4.0 * R2, vv);            // samples far in front do not count (no halo)
      float up = dot(v, N) - bias;
      occ += clamp(up * R / (vv + 0.02 * R2), 0.0, 1.0) * w;
      float k = max(0.0, 1.0 - vv / rs2); sw += k; sm += k * max(up * inversesqrt(vv + 1e-5) - 0.22, 0.0);
      if (up > 0.0 && w > 0.0) bnc += min(texelFetch(uSceneColor, q, 0).rgb, vec3(6.0)) * (up * inversesqrt(vv + 1e-4) * w / (0.35 + vv / R2));
    }
    ao = clamp(1.0 - uAO.y * occ / float(n), 0.26, 1.0);   // a floor: bounce light never dies in a crease
    seam = 1.0 - uSeam * min(sm / max(sw, 0.35) * 3.4, 1.0) * (1.0 - smoothstep(26.0, 60.0, vd));
    bnc *= uTouch.w / float(n);
  }
  // the light this pixel has now, from the rig's own terms (albedo cancels)
  vec3 L = uKeyDir.xyz; float ndl = max(dot(N, L), 0.0), sh = wbShadowK(P, N, 0);                      // 1 tap: an estimate of the key share
  vec3 key = uKeyColor.rgb * (ndl * sh * uWbLook[1].y), amb = wbFill(N) * wbSkyVis(P) + 1e-4, lamp = wbPointLights(P, N), all = key + amb + lamp;
  float kI = wbLuma(key), aI = wbLuma(amb), lI = wbLuma(lamp), sum = kI + aI + lI, open = 1.0 - wbFogAmount(P);
  float near = 1.0 - smoothstep(60.0, 140.0, vd);
  float touch = uTouch.z > 0.5 && near > 0.0 && kI > 0.02 * sum && ndl > 0.04 ? mix(1.0, contactAt(P, N, vd, turn), near) : 1.0;
  float f = (aI * ao + (kI + lI) * mix(1.0, ao, 0.5)) / sum;                                          // a hollow holds back a little of the direct light too: paper has thickness
  float c = (aI + lI + kI * touch) / sum;
  oColor = vec4(mix(1.0, f * seam, open), vd, mix(1.0, c, open), 1.0);
  oBounce = vec4(min(bnc / all, vec3(0.5)) * (open * seam * seam), 1.0);                              // in the seam itself no light gets round
}`;
const BLUR_FS = `
in vec2 vUv;
uniform sampler2D uSrc, uSrcB;
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oBounce;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), mx = textureSize(uSrc, 0) - 1;
  vec3 c = texelFetch(uSrc, p, 0).rgb;
  float tol = 0.03 * c.y + 0.08, ws = 0.0; vec2 s = vec2(0.0); vec3 b = vec3(0.0);
  for (int j = -2; j < 2; j++) for (int i = -2; i < 2; i++) {
    ivec2 q = clamp(p + ivec2(i, j), ivec2(0), mx);
    vec3 v = texelFetch(uSrc, q, 0).rgb;
    float w = max(0.0, 1.0 - abs(v.y - c.y) / tol);
    if (w > 0.0) { s += v.xz * w; b += texelFetch(uSrcB, q, 0).rgb * w; ws += w; }
  }
  if (ws > 0.0) { s /= ws; b /= ws; } else s = c.xz;
  oColor = vec4(s.x, c.y, s.y, 1.0); oBounce = vec4(b, 1.0);
}`;
const APPLY_FS = `
#include <frame>
#include <textures>
#include <depth>
in vec2 vUv;
uniform sampler2D uAo, uBnc;
uniform float uShow;
out vec4 oColor;
uniform vec4 uFold;   // [paper] x ridge gain · y groove gain · z fade start m · w fade end m
uniform vec4 uCut;    // [paper] x cut-edge gain · y shade of a sheet on the next one · z its reach m · w fade end m
/** [paper] Fold lines. The depth value is linear in screen space on a plane, so its second difference is zero on a facet and marks
    every fold: a ridge is worn (paler), a groove holds shade. Scaled to the angle between the two facets. */
float gCut;   // 1 on the near side of a silhouette (a cut edge: the neighbour is far behind)
/** [paper] The shade a sheet drops on the one just behind it: something nearer lies toward the key within uCut.z metres on screen. */
float dropShade(ivec2 p, float z) {
  vec3 Lv = mat3(uView) * uKeyDir.xyz; vec2 dir = Lv.xy; float dl = length(dir);
  float px = uCut.z * uProj[1][1] * 0.5 * uScreen.y / z * min(1.0, dl * 1.4);
  if (px < 1.5 || dl < 0.05) return 0.0;
  dir /= dl; px = min(px, 26.0);
  float s = 0.0; ivec2 mx = ivec2(uScreen.xy) - 1;
  for (int i = 1; i <= 3; i++) {
    ivec2 q = clamp(p + ivec2(dir * (px * float(i) / 3.0)), ivec2(0), mx);
    float gap = z - wbLinearDepth(texelFetch(uSceneDepth, q, 0).r);
    s = max(s, smoothstep(0.03 + 0.004 * z, 0.08 + 0.012 * z, gap) * (1.0 - smoothstep(1.2, 4.0, gap)) * (1.15 - 0.3 * float(i)));
  }
  return s * (1.0 - smoothstep(uCut.w * 0.5, uCut.w, z));
}
float foldLine(ivec2 p, float d, float z) {
  ivec2 mx = ivec2(uScreen.xy) - 1;
  float l = texelFetch(uSceneDepth, max(p - ivec2(1, 0), ivec2(0)), 0).r, r = texelFetch(uSceneDepth, min(p + ivec2(1, 0), mx), 0).r;
  float b = texelFetch(uSceneDepth, max(p - ivec2(0, 1), ivec2(0)), 0).r, t = texelFetch(uSceneDepth, min(p + ivec2(0, 1), mx), 0).r;
  // d = A - B/z (window depth): 1/z = (A - d)/B with B = n f/(f - n)
  float n = uCamPos.w, f = uWorld.y, B = n * f / (f - n), px = 2.0 / (uProj[1][1] * uScreen.y);
  vec2 q = vec2(2.0 * d - l - r, 2.0 * d - b - t) / B * z / px;   // > 0: the neighbours are nearer (groove) · < 0: farther (ridge)
  float k = abs(q.x) > abs(q.y) ? q.x : q.y;
  float fade = 1.0 - smoothstep(uFold.z, uFold.w, z);
  float ridge = smoothstep(0.05, 0.45, -k) * (1.0 - 0.55 * smoothstep(3.0, 12.0, -k)), groove = smoothstep(0.05, 0.6, k) * (1.0 - 0.8 * smoothstep(2.5, 9.0, k));
  gCut = smoothstep(7.0, 22.0, -k) * (1.0 - smoothstep(uCut.w * 0.4, uCut.w, z));
  return 1.0 + (uFold.x * ridge - uFold.y * groove) * fade;
}
void main() {
  ivec2 fp = ivec2(gl_FragCoord.xy);
  float d = texelFetch(uSceneDepth, fp, 0).r;
  if (d >= 0.99999) { oColor = vec4(1.0); return; }
  float z = wbLinearDepth(d);
  ivec2 mx = textureSize(uAo, 0) - 1;
  vec2 hp = (vec2(fp) + 0.5) * 0.5 - 0.5;
  ivec2 b = ivec2(floor(hp));
  vec2 f = hp - vec2(b);
  float tol = 0.03 * z + 0.08, ws = 0.0; vec2 s = vec2(0.0); vec3 bn = vec3(0.0);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    ivec2 q = clamp(b + ivec2(i, j), ivec2(0), mx); vec3 v = texelFetch(uAo, q, 0).rgb;
    float bw = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y);
    float w = bw * max(0.0, 1.0 - abs(v.y - z) / tol) + 1e-4 * bw;
    s += v.xz * w; bn += texelFetch(uBnc, q, 0).rgb * w; ws += w;
  }
  s /= ws; bn /= ws;
  float a = s.x * (1.0 - uCut.y * dropShade(fp, z)), fl = foldLine(fp, d, z);
  // [colour] contact shade deepens the colour that is there (a multiply that keeps the hue; blue falls a breath later, the way a fold holds sky light)
  float a2 = smoothstep(0.0, 1.0, a) * 0.35 + a * 0.65;
  vec3 c = mix(vec3(0.40, 0.43, 0.50), vec3(1.0), a2);
  oColor = vec4((c * s.y + bn) * fl * (1.0 + uCut.x * gCut * mix(1.0, 0.45, wbNight())), 1.0);
  if (uShow > 2.5) oColor = vec4(vec3(s.x, s.x, s.y) * 0.8, 1.0); else if (uShow > 1.5) oColor = vec4(bn * 2.0, 1.0); else if (uShow > 0.5) oColor = vec4(c * s.y * 0.8, 1.0);
}`;

let g = null, V = null, PA = null, PB = null, PU = null, A = null, B = null, W = 0, H = 0, ok = false;
const uAO = new Float32Array(4), uTouch = new Float32Array(4), uFold = new Float32Array(4), uCut = new Float32Array(4);
const ST = { blend: 'off', depthTest: false, depthWrite: false, cull: 'none', offset: null }, ST_MUL = { blend: 'mul' }, ST_OFF = { blend: 'off' };
const stats = { on: false, samples: 0 };
function init(gg, VV) {
  g = gg; V = VV;
  ok = !!g.caps.colorHalf;
  if (!ok) return;
  const VS = WB.glsl.fullscreenVS;
  PA = g.program('light.ao', VS, AO_FS); PB = g.program('light.aoBlur', VS, BLUR_FS); PU = g.program('light.aoApply', VS, APPLY_FS);
  if (A) { A.dispose(); B.dispose(); }
  A = null; B = null; W = 0; H = 0;
}
function size(w, h) {
  const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
  if (hw === W && hh === H && A) return;
  W = hw; H = hh;
  if (A) { A.resize(W, H); B.resize(W, H); }
  else { const o = { w: W, h: H, colors: ['rgba16f', 'rgba16f'], depth: null, filter: 'nearest' }; A = g.target(o); B = g.target(o); }
}
/** frame: the view frame · main: the MSAA scene target (bound again on return). */
function run(frame, main) {
  const T = TIER[frame.q.index];
  stats.on = false;
  if (!ok || !T || !params.on) return;
  size(frame.width, frame.height);
  g.state(ST);
  A.bind();
  PA.use();
  uAO[0] = params.radius * T.r / 1.1; uAO[1] = params.strength; uAO[2] = T.n; uAO[3] = params.maxPx;
  PA.set('uAO', uAO);
  uTouch[0] = params.contact; uTouch[1] = params.reach; uTouch[2] = T.c; uTouch[3] = params.bounce; PA.set('uTouch', uTouch); PA.set('uSeam', params.seam);
  g.fullscreen();
  B.bind();
  PB.use(); PB.tex('uSrc', A.colors[0]); PB.tex('uSrcB', A.colors[1]);
  g.fullscreen();
  main.bind();
  g.state(params.show ? ST_OFF : ST_MUL);
  PU.use(); PU.tex('uAo', B.colors[0]); PU.tex('uBnc', B.colors[1]); PU.set('uShow', +params.show);
  uFold[0] = params.ridge; uFold[1] = params.groove; uFold[2] = params.foldNear; uFold[3] = params.foldFar; PU.set('uFold', uFold);   // [paper]
  uCut[0] = params.cut; uCut[1] = params.drop; uCut[2] = params.dropM; uCut[3] = params.cutFar; PU.set('uCut', uCut);
  g.fullscreen();
  g.state(ST_OFF);
  stats.on = true; stats.samples = T.n;
}
function dispose() { if (A) { A.dispose(); B.dispose(); } A = null; B = null; }
WB.lightAO = { init, run, dispose, params, stats, _rt: () => ({ A, B }) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
