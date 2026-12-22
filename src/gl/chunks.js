/* WB.glsl — shared GLSL ES 3.00 chunks. Pull them into a shader with `#include <name>` (WB.gl.program
   expands them, each at most once per shader, dependencies included automatically).
   Every lit surface goes through `lighting` + `fog` so the whole game shares one look.
   Data layout of the Frame/Pass/Lights blocks is filled by WB.view (see docs/api/render.md). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const G = {};

/* ---- frame: per-frame and per-pass uniform blocks (std140). Offsets in floats in [brackets]. */
G.frame = `
layout(std140) uniform Frame {
  mat4 uView;          // [0]
  mat4 uProj;          // [16]
  mat4 uViewProj;      // [32]
  mat4 uInvViewProj;   // [48]
  mat4 uPrevViewProj;  // [64]  last frame (reserved for temporal effects)
  mat4 uShadowMat[4];  // [80]  world → shadow uv/depth (bias applied) per cascade
  vec4 uCamPos;        // [144] xyz camera, w near
  vec4 uScreen;        // [148] w, h, 1/w, 1/h (render-target pixels)
  vec4 uTime;          // [152] x view time s, y sim clock s, z day 0..1, w frame index
  vec4 uMoonDir;       // [156] xyz unit direction TO THE KEY LIGHT (sun by day, moon by night; alias uKeyDir), w key disc radius
  vec4 uMoonColor;     // [160] rgb key light (linear, intensity folded in; alias uKeyColor), w rim strength
  vec4 uSkyAmb;        // [164] rgb sky ambient, w diffuse wrap (0..1)
  vec4 uGroundAmb;     // [168] rgb ground ambient (bounce), w paper white: the radiance that shows as 1.0 at this hour (1/E)
  vec4 uShadowTint;    // [172] rgb multiplier for unlit ambient (blue-violet), w strength
  vec4 uFogColor;      // [176] rgb far fog (blue-violet), w distance density (1/m)
  vec4 uFogMoon;       // [180] rgb in-scatter toward the moon, w exponent
  vec4 uFogParams;     // [184] x height-fog density, y height falloff (1/m), z base height, w max opacity
  vec4 uWind;          // [188] x,y wind dir (world x,z), z strength 0..1, w wind phase time
  vec4 uWorld;         // [192] x cloud-sea altitude, y far plane, z exposure, w quality index 0..3
  vec4 uPlayer;        // [196] xyz player position, w speed m/s
  vec4 uShadowSplits;  // [200] far view depth of cascade 0..3
  vec4 uShadowParams;  // [204] x cascade count, y 1/resolution, z depth bias, w blend band fraction
  vec4 uShadowTexel;   // [208] world size of one shadow texel per cascade
  vec4 uReserved[3];   // [212] claimed by sky (docs/api/sky.md)
  vec4 uWbLook[2];       // [224] the grade (docs/api/look.md): [0] x mist density 1/m, y mist falloff 1/m, z mist base y, w shaft strength
                       //       [1] x ambient fill gain, y key gain, z air (dust/petal visibility gain), w region warmth 0..1
  vec4 uSky[4];        // [232] the day (docs/api/look.md §day): [0] xyz unit direction to the SUN (any hour), w sun height (sin elev)
                       //       [1] rgb sunlight high in the air (first/last light on cirrus and towers), w day 0..1
                       //       [2] x key shadow strength 0..1, y beat pulse 0..1, z downbeat 0..1, w 和鸣 0..1
                       //       [3] x resonance 0..1, y meteor-shower age s (≥ 99: none), z night 0..1, w twilight 0..1
  vec4 uAir[4];        // [248] the air (owner air, docs/api/sky.md): fog and mist layers — filled from env.airv (Float32Array 16)
  vec4 uRig[4];        // [264] the light rig (owner light, docs/api/look.md): filled from env.rigv (Float32Array 16)
  vec4 uPop;           // [280] the page (WB.view.page): centre x z, seconds since it began, kind (> 0 opening, < 0 ripple of that strength, 0 none)
};                     // 284 floats
#define uKeyDir uMoonDir
#define uKeyColor uMoonColor
float wbDay() { return uSky[1].w; }
float wbNight() { return uSky[3].z; }
/** [orch] 8 THE PAGE. The world is a pop-up book: when a page opens, what stands on it swings up in a wave from the traveller
    outward; a bell sends a ripple through it. base = where a thing stands, r = 0..1 its own.
    → xy lean (rad) away from the centre, z how far it has unfolded (0 flat in the page … 1). */
vec3 wbPageNod(vec3 base, float r) {
  if (uPop.w == 0.0) return vec3(0.0, 0.0, 1.0);
  vec2 d = base.xz - uPop.xy; float l = length(d); vec2 dir = l > 0.1 ? d / l : vec2(0.6, 0.8);
  if (uPop.w > 0.0) {
    float u = (uPop.z - (sqrt(196.0 + 240.0 * l) - 14.0) / 120.0 - r * 0.18) / 0.85;   // the front: 14 t + 60 t² metres
    if (u <= 0.0) return vec3(dir * 1.3, 0.0);
    if (u >= 1.8) return vec3(0.0, 0.0, 1.0);
    return vec3(dir * (1.3 * exp(-3.6 * u) * cos(6.6 * u)), smoothstep(0.0, 0.4, u));
  }
  float u = uPop.z - l / 75.0 - r * 0.05;
  return vec3(dir * (u > 0.0 ? -uPop.w * exp(-2.4 * u - l / 260.0) * sin(8.5 * u) : 0.0), 1.0);
}
/** o = a point of the thing measured from base → the same point while the page moves. */
vec3 wbPage(vec3 o, vec3 base, float r) {
  if (uPop.w == 0.0) return o;
  vec3 nod = wbPageNod(base, r); float a = length(nod.xy); o *= nod.z;
  if (a < 1e-4) return o;
  vec3 ax = vec3(nod.y, 0.0, -nod.x) / a; float c = cos(a), s = sin(a);
  return o * c + cross(ax, o) * s + ax * (dot(ax, o) * (1.0 - c));
}
/** [colour] Paper white of the hour: a display colour × wbWhite() is the scene radiance that shows as that colour. */
float wbWhite() { return uGroundAmb.w; }
/** Gain for every glowing thing (lanterns, bells, rings, bullets, glyphs) by hour (round 5b, owner light): 1 at night,
    ≈ 1.4 in civil twilight, ≈ 2.8 golden hour, 4.2 at noon — multiply a scene-linear emissive tuned at midnight by it, so
    it holds against the day exposure and does not burn at night. CPU twin: env.glow. */
float wbGlowGain() { return uRig[0].y; }
layout(std140) uniform Pass {
  mat4 uPassViewProj;  // camera viewProj, or the light viewProj during the shadow pass
  vec4 uPassInfo;      // x kind (0 shadow 1 opaque 2 sky 3 water 4 transparent), y cascade, z 1 in shadow pass, w unused
};
bool wbShadowPass() { return uPassInfo.z > 0.5; }
float wbViewDepth(vec3 P) { return -(uView * vec4(P, 1.0)).z; }
/** World-space view ray for a fullscreen uv (0..1). */
vec3 wbViewRay(vec2 uv) {
  vec4 a = uInvViewProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  return normalize(a.xyz / a.w - uCamPos.xyz);
}
/** World position from uv and a depth-buffer value (0..1). */
vec3 wbWorldPos(vec2 uv, float d) {
  vec4 a = uInvViewProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
  return a.xyz / a.w;
}
`;

/* ---- textures: global samplers bound by WB.view on fixed units 10..14 (uShadowMap = 15 lives in `shadow`). */
G.textures = `
uniform highp sampler2D uSceneDepth;  // unit 10: resolved opaque depth (valid in sky/water/transparent passes)
uniform highp sampler2D uSceneColor;  // unit 11: resolved opaque HDR colour (same passes)
uniform sampler2D uNoise2;            // unit 12: 256² tiling RGBA noise (R fbm p8, G fbm p16, B worley p8, A fbm p32)
uniform sampler2D uWashi;             // unit 13: [paper] the sheet everything is folded from, 1024² tiling: RG slope, B pigment, A creases (gl.js makePaper; read it through wbSheet)
uniform sampler2D uBlueNoise;         // unit 14: 64² blue noise (texelFetch & 63)
`;

/* ---- paper: every solid thing in this world is folded from dyed washi (docs/api/paper.md). Fragment stage. */
G.paper = `
#include <frame>
#include <textures>
vec2 gWbRake = vec2(0.62, 0.36);   // the key along the two axes of the sheet, longer the lower it rakes (set by wbPaperUV, wbPlanUV)
vec2 wbRake(vec2 l, float n) { l /= max(abs(n), 0.5); return l / max(length(l), 1.0); }
/** Metres along two axes of the facet itself: the sheet's texture turns at every fold. N = the facet's normal: ONE per facet (a normal that varies
    across the surface smears the sheet into streaks: use wbPlanUV there). flora.js holds a CPU twin of this formula. */
vec2 wbPaperUV(vec3 P, vec3 N) {
  vec3 a = abs(N.y) > 0.96 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 T = normalize(cross(a, N)), B = cross(N, T);
  gWbRake = wbRake(vec2(dot(uKeyDir.xyz, T), dot(uKeyDir.xyz, B)), dot(uKeyDir.xyz, N));
  return vec2(dot(P, T), dot(P, B));
}
/** The same for soft ground and round walls (N may vary): what lies takes the plan (x, z); what stands takes the level direction of its wall, one
    of sixteen, and its height. */
vec2 wbPlanUV(vec3 P, vec3 N) {
  vec3 T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0);
  if (abs(N.y) < 0.68) { float a = floor(atan(N.z, N.x) * 2.546479 + 0.5) * 0.3926991; T = vec3(-sin(a), 0.0, cos(a)); B = vec3(0.0, 1.0, 0.0); }
  vec3 L = uKeyDir.xyz;
  gWbRake = wbRake(vec2(dot(L, T - N * dot(N, T)), dot(L, B - N * dot(N, B))), dot(L, N));
  return vec2(dot(P, T), dot(P, B));
}
/** The sheet at uv (m): x pulp and relief (0.5 mean): formation, fibres, and the tooth, fibres and crumple of the surface shaded by the key
    raking over them · y pale fibres 0..1 · z creases (0.5 none, above a worn pale ridge, below a groove). Two readings of one texture: the sheet
    itself, and five times larger for the big flat facets of a sheet that was once crumpled (turned, so that nothing repeats). */
vec3 wbSheet(vec2 uv) {
  vec4 a = texture(uWashi, uv * 0.3125);
  float x = (a.b - 0.5) * 1.25 - dot(a.rg - 0.5, gWbRake) * 2.0, z = (a.a - 0.5) * 0.75;
  if (uWorld.w > 0.5) {
    vec4 b = texture(uWashi, mat2(0.79, 0.613, -0.613, 0.79) * uv * 0.059, 1.6);
    float q = mix(1.0, 0.35, clamp(dot(fwidth(uv), vec2(11.0)) - 0.15, 0.0, 1.0));            // the big buckles are for the near sheet: on a far wall they read as stains
    x += ((b.b - 0.5) * 0.4 - dot(b.rg - 0.5, gWbRake) * 2.6) * q; z += (b.a - 0.5) * 1.1;
  }
  return vec3(0.5 + x / (1.0 + 1.3 * abs(x)), clamp((a.b - 0.62) * 3.2, 0.0, 1.0), 0.5 + clamp(z, -0.5, 0.5));   // soft limits: never a stain
}
/** Dyed washi: never black, a little white fibre in every colour, uneven dye, paler fibres, old fold marks. */
vec3 wbDye(vec3 alb, vec3 w) {
  alb = alb * 0.97 + vec3(0.008, 0.008, 0.0075);                              // [colour] the written colour, a breath of white fibre
  alb *= 1.0 + (w.x - 0.5) * 0.34;
  alb = mix(alb, alb * 1.2 + 0.03, w.y * 0.5);
  return alb * (1.0 + (w.z - 0.5) * 0.26);
}
/** A flat facet normal from camera-relative position derivatives (R = P - eye), turned to the eye; N where it degenerates. */
vec3 wbFacet(vec3 R, vec3 N) {
  vec3 g = cross(dFdx(R), dFdy(R)); float g2 = dot(g, g);
  if (!(g2 > 1e-20)) return N;
  g *= inversesqrt(g2);
  return dot(g, R) > 0.0 ? -g : g;
}
// ---- cut and pasted sheets (docs/api/paper.md §glsl). Lengths in metres; fw = metres a pixel covers there.
/** Folded ramp 0..1..0 with period 1 (0 at whole numbers): zig-zags, pleats, teeth. */
float wbTri(float x) { return 1.0 - abs(fract(x) * 2.0 - 1.0); }
/** Metres from the pixel to the contour v = 0 of any smooth field (screen derivatives): the f of wbLay. */
float wbContour(float v, float fw) { return v * fw / max(fwidth(v), 1e-6); }
/** A sheet pasted on another along the contour f = 0 (f > 0: on the upper sheet). thick: the card's thickness. side: 1 where the
    lower sheet lies on the far side of the edge from the key, 0 where the key shines onto the joint. → x upper sheet 0..1 ·
    y the pale cut edge just inside it · z the shade it drops on the lower one. Edge and shade fade below 1.5 px. */
vec3 wbLay(float f, float fw, float thick, float side) {
  float a = smoothstep(-0.7, 0.7, f / max(fw, 1e-4)), w = max(thick, fw * 1.3);
  float e = a * (1.0 - smoothstep(w * 0.75, w, f)) * (1.0 - smoothstep(thick * 1.5, thick * 7.0, fw));
  float s = (1.0 - a) * exp(min(f, 0.0) / (thick * 4.5)) * side * (1.0 - smoothstep(thick * 3.0, thick * 16.0, fw));
  return vec3(a, e, s);
}
/** The cut face of corrugated board: x metres along the board, y 0..1 through its thickness. → value × (liners and wave pale, hollows dark). */
float wbFlute(float x, float y, float pitch, float fw) {
  float d = abs(y - 0.5 - 0.33 * sin(6.2831853 * x / pitch)), k = 1.0 - smoothstep(0.12, 0.35, fw / pitch);
  float paper = max(1.0 - smoothstep(0.09, 0.15, d), max(1.0 - smoothstep(0.1, 0.15, y), smoothstep(0.85, 0.9, y)));
  return mix(0.8, mix(0.5, 1.06, paper), k);
}
/** A printed line: d = distance to it, w its half width, both in motif units; p the motif coordinates (for the footprint). */
float wbInk(float d, float w, vec2 p) { float f = max(length(fwidth(p)) * 0.7, 1e-4); return (1.0 - smoothstep(w - f, w + f, d)) * (1.0 - smoothstep(0.12, 0.3, f)); }
/** Traditional prints, one motif per unit, 1 = ink: waves (seigaiha), hemp leaf (asanoha), seven treasures (shippo), checks (ichimatsu), tortoise shell (kikko). */
float wbSeigaiha(vec2 p) {
  float r = 9.0;
  for (int k = 2; k >= 0; k--) {
    float row = floor(p.y * 4.0) - float(k), off = mod(row, 2.0) * 0.5;
    vec2 c = vec2(floor(p.x - off + 0.5) + off, row * 0.25); float d = length(p - c) * 2.0;
    if (d < 1.0) { r = d; break; }
  }
  return r > 1.0 ? 0.0 : wbInk(min(abs(r - 0.96), min(abs(r - 0.68), abs(r - 0.4))), 0.045, p * 2.0);
}
float wbAsanoha(vec2 p) {
  vec2 q = vec2(p.x - p.y * 0.57735, p.y * 1.1547), f = fract(q);
  vec3 b = f.x + f.y < 1.0 ? vec3(f, 1.0 - f.x - f.y) : vec3(1.0 - f, f.x + f.y - 1.0);
  float lo = min(b.x, min(b.y, b.z)), hi = max(b.x, max(b.y, b.z)), md = 1.0 - lo - hi;
  return wbInk(min(lo, (md - lo) * 0.6), 0.022, p);
}
float wbShippo(vec2 p) {
  vec2 f = fract(p); float d = 9.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) d = min(d, abs(length(f - vec2(i, j)) - 0.70711));
  return wbInk(d, 0.022, p);
}
float wbIchimatsu(vec2 p) { vec2 t = vec2(wbTri(p.x), wbTri(p.y)) - 0.5, f = max(fwidth(p) * 2.0, 1e-4); t = clamp(t / f, -0.5, 0.5); return mix(0.5 - 2.0 * t.x * t.y, 0.5, smoothstep(0.2, 0.6, max(f.x, f.y))); }
float wbKikko(vec2 p) { vec2 r = vec2(1.0, 1.73205), a = mod(p, r) - r * 0.5, b = mod(p + r * 0.5, r) - r * 0.5, g = abs(dot(a, a) < dot(b, b) ? a : b); return wbInk(0.5 - max(g.x, dot(g, vec2(0.5, 0.866025))), 0.03, p); }
/** Print a mask on a paper: the same hue, k lighter (> 0) or darker (< 0). */
vec3 wbPrint(vec3 alb, float ink, float k) { return alb * (1.0 + k * ink) + max(k, 0.0) * ink * 0.03; }
`;

/* ---- depth helpers */
G.depth = `
#include <frame>
/** Depth-buffer value (0..1) → linear view distance (m). */
float wbLinearDepth(float d) {
  float n = uCamPos.w, f = uWorld.y, z = d * 2.0 - 1.0;
  return 2.0 * n * f / (f + n - z * (f - n));
}
`;

/* ---- noise: hash and procedural noise (no textures). */
G.noise = `
uvec3 wbPcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
/** Hash of a lattice cell → [0,1)³. */
vec3 wbHash33(vec3 p) { return vec3(wbPcg3(uvec3(ivec3(floor(p)) + 32768))) * (1.0 / 4294967296.0); }
float wbHash13(vec3 p) { return wbHash33(p).x; }
float wbHash12(vec2 p) { return wbHash33(vec3(p, 17.0)).x; }
/** Smooth value noise in [0,1]. */
float wbNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  float a = wbHash13(i), b = wbHash13(i + vec3(1, 0, 0)), c = wbHash13(i + vec3(0, 1, 0)), d = wbHash13(i + vec3(1, 1, 0));
  float e = wbHash13(i + vec3(0, 0, 1)), f1 = wbHash13(i + vec3(1, 0, 1)), g = wbHash13(i + vec3(0, 1, 1)), h = wbHash13(i + vec3(1, 1, 1));
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, f1, u.x), mix(g, h, u.x), u.y), u.z);
}
float wbNoise2(vec2 p) { return wbNoise3(vec3(p, 0.5)); }
/** Fractal value noise in [0,1]. */
float wbFbm3(vec3 p, int oct) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 8; i++) { if (i >= oct) break; s += a * wbNoise3(p); n += a; a *= 0.5; p = p * 2.03 + 17.1; }
  return s / n;
}
float wbFbm2(vec2 p, int oct) { return wbFbm3(vec3(p, 0.5), oct); }
`;

/* ---- fog: lives in src/gl/chunks-air.js (owner: air) — distance + height fog, wbFogColor / wbFogAmount / wbFog. */

/* ---- skyvis (owner light): the sky-visibility maps round the camera (src/render/light-skyvis.js) → occlusion of the
   sky by crowns, roofs and rocks above a point, dappled key light under crowns, the far terrain's horizon for the key
   beyond the last shadow cascade. Atlas on unit 9 (uSkyVis, 768×512 RGBA16F):
   near map [0,512)×[0,512) round the camera: r crown cover, g top·cover, b bottom·cover, a solid·cover (roof, rock)
   far map [512,768)×[0,256) whole world: r terrain top (m), g sky openness 0..1 at the surface.
   uRig[1] = x,y near-map origin (world x,z), z 1/extent (1/m), w 1 = maps valid. */
G.skyvis = `
#include <frame>
#include <textures>
uniform highp sampler2D uSkyVis;   // unit 9
const float WB_FARMAP_R = 2816.0;
vec4 wbNearMap(vec2 xz) {
  vec2 uv = (xz - uRig[1].xy) * uRig[1].z;
  vec2 e = min(uv, 1.0 - uv);
  float edge = smoothstep(0.0, 0.08, min(e.x, e.y));
  if (edge <= 0.0) return vec4(0.0);
  return textureLod(uSkyVis, vec2(uv.x * (2.0 / 3.0), uv.y), 0.0) * edge;
}
/** x terrain top (m) · y sky openness at the surface (0..1). */
vec2 wbFarMap(vec2 xz) {
  vec2 uv = clamp(xz * (0.5 / WB_FARMAP_R) + 0.5, 0.5 / 256.0, 1.0 - 0.5 / 256.0);
  return textureLod(uSkyVis, vec2((512.0 + uv.x * 256.0) / 768.0, uv.y * 0.5), 0.0).rg;
}
/** How much of the crown/roof cover m (a near-map texel) lies above P: 0 … cover. */
float wbCoverAbove(vec3 P, vec4 m) {
  if (m.r < 0.004) return 0.0;
  float top = m.g / m.r, bot = m.b / m.r;
  return min(m.r, 1.0) * (1.0 - smoothstep(mix(bot, top, 0.35), top + 0.4, P.y));
}
/** Sky visibility 0..1 at P (1 = open sky): crowns, roofs and rocks over P, the walls of a gorge round it. */
float wbSkyVis(vec3 P) {
  if (uRig[1].w < 0.5) return 1.0;
  vec4 m = wbNearMap(P.xz);
  float occ = wbCoverAbove(P, m);
  // [round 5b] a leafy crown hides the upper sky only (the low sky and the lit ground round it still reach under it);
  // roofs and rock hide more
  float solid = clamp(m.a / max(m.r, 1e-3), 0.0, 1.0);
  vec2 f = wbFarMap(P.xz);
  float open = mix(f.y, 1.0, smoothstep(4.0, 60.0, P.y - f.x));
  return clamp((1.0 - occ * (0.55 + 0.3 * solid)) * open, 0.1, 1.0);
}
/** Key light let through by the crowns between P and the key: dapple that moves with the wind (sun or moon). */
float wbCrownKey(vec3 P) {
  if (uRig[1].w < 0.5) return 1.0;
  vec3 L = uKeyDir.xyz;
  vec4 m0 = wbNearMap(P.xz);
  float mid = m0.r > 0.02 ? (m0.g + m0.b) * 0.5 / m0.r : P.y + 6.0;
  vec2 q = P.xz + L.xz / max(L.y, 0.22) * max(mid - P.y, 0.0);
  vec4 m = wbNearMap(q);
  float occ = wbCoverAbove(P, m);
  if (occ < 0.004) return 1.0;
  float leafy = 1.0 - clamp(m.a / max(m.r, 1e-3), 0.0, 1.0);
  vec2 wq = q + uWind.xy * uWind.w * 0.35;
  float n = textureLod(uNoise2, wq * 0.11, 0.0).r * 0.65 + textureLod(uNoise2, wq * 0.31 + 0.37, 0.0).g * 0.35;
  float gap = smoothstep(0.52, 0.66, n) * uRig[0].z;
  return clamp(1.0 - occ * (1.0 - leafy * gap), 0.0, 1.0);
}
/** The far terrain between P and the key (march over the far map): mountains shade valleys beyond the cascades. */
float wbHorizonKey(vec3 P) {
  vec3 L = uKeyDir.xyz;
  float lh = length(L.xz);
  if (lh < 0.02 || uRig[1].w < 0.5) return 1.0;
  vec2 dir = L.xz / lh;
  float slope = L.y / lh, occ = 0.0, d = 16.0;
  for (int i = 0; i < 8; i++) {
    float h = wbFarMap(P.xz + dir * d).x;
    occ = max(occ, smoothstep(3.0, 10.0 + d * 0.05, h - (P.y + slope * d)));
    d *= 1.85;
  }
  return 1.0 - occ;
}
/** Key visibility where no shadow map reaches (low tier, beyond the last cascade): crowns × far terrain. */
float wbFarKey(vec3 P) { return wbCrownKey(P) * wbHorizonKey(P); }
`;

/* ---- shadow: cascaded key shadows (sampler2DArrayShadow). Round 5b (CONTRACT §light 「no grain by construction」):
   a FIXED kernel of hardware-compared bilinear taps — no per-pixel rotation, no jitter, nothing that stipples or swims.
   wide = 5×5-texel tent from 9 taps (high/ultra), narrow = 3×3 tent from 4 taps (med; leaves; the second cascade inside
   the blend band → ≤ 13 taps there). Softness comes from the kernel footprint and the cascade texel (≈ 5 cm near the
   camera on high → a clean 20–25 cm edge; the far cascades are softer by their own texel), from the crown map's dapple.
   Bias: normal offset + receiver-plane depth gradient from the normal (per tap, no derivatives, works in any stage).
   Beyond the last cascade and on tiers without shadow maps: the far key of `skyvis` (crowns + terrain horizon). */
G.shadow = `
#include <frame>
#include <skyvis>
uniform highp sampler2DArrayShadow uShadowMap; // unit 15
float wbShadowCascade(int c, vec3 P, vec3 N, int k) {   // k: 0 one bilinear tap · 1 3×3 tent · 2 5×5 tent
  float ndl = dot(N, uKeyDir.xyz), tx = uShadowTexel[c];
  vec3 Pn = P + N * tx * (1.0 + 1.5 * (1.0 - abs(ndl)));
  vec4 s = uShadowMat[c] * vec4(Pn, 1.0);
  vec3 q = s.xyz / s.w;
  if (q.x <= 0.0 || q.x >= 1.0 || q.y <= 0.0 || q.y >= 1.0 || q.z >= 1.0) return 1.0;
  float ts = uShadowParams.y, fc = float(c);
  // receiver plane: depth gradient per shadow uv from two tangents of N (clamped at a slope of 3 — steeper faces
  // turned from the key are faded by the terminator ramp of wbShade*)
  vec3 t1 = normalize(abs(N.y) < 0.99 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0))), t2 = cross(N, t1);
  mat3 A = mat3(uShadowMat[c]);
  vec3 a1 = A * t1, a2 = A * t2;
  float det = a1.x * a2.y - a1.y * a2.x, lim = 3.0 * uRig[3][c] * tx / ts;
  vec2 g = abs(det) > 1e-12 ? vec2(a1.z * a2.y - a2.z * a1.y, a1.x * a2.z - a2.x * a1.z) / det : vec2(0.0);
  g = clamp(g, -lim, lim);
  float z = q.z - uShadowParams.z - (abs(g.x) + abs(g.y)) * ts;   // + one texel of slope: the 2×2 of each bilinear tap
  vec2 uv = q.xy / ts, base = floor(uv + 0.5), st = uv + 0.5 - base;
  base = (base - 0.5) * ts;
  float sum = 0.0;
  if (k == 0) return texture(uShadowMap, vec4(q.xy, fc, z));   // one hardware-filtered tap (leaves: 2×2 texels)
  if (k == 1) {                      // 3×3 tent, 4 taps
    vec2 w0 = 3.0 - 2.0 * st, w1 = 1.0 + 2.0 * st;
    vec2 o0 = ((2.0 - st) / w0 - 1.0) * ts, o1 = (st / w1 + 1.0) * ts;
    sum += w0.x * w0.y * texture(uShadowMap, vec4(base + vec2(o0.x, o0.y), fc, z - abs(dot(g, vec2(o0.x, o0.y) + base - q.xy))));
    sum += w1.x * w0.y * texture(uShadowMap, vec4(base + vec2(o1.x, o0.y), fc, z - abs(dot(g, vec2(o1.x, o0.y) + base - q.xy))));
    sum += w0.x * w1.y * texture(uShadowMap, vec4(base + vec2(o0.x, o1.y), fc, z - abs(dot(g, vec2(o0.x, o1.y) + base - q.xy))));
    sum += w1.x * w1.y * texture(uShadowMap, vec4(base + vec2(o1.x, o1.y), fc, z - abs(dot(g, vec2(o1.x, o1.y) + base - q.xy))));
    return sum * (1.0 / 16.0);
  }
  // 5×5 tent, 9 taps (Castaño's optimised PCF)
  vec2 w0 = 4.0 - 3.0 * st, w1 = vec2(7.0), w2 = 1.0 + 3.0 * st;
  vec2 o0 = ((3.0 - 2.0 * st) / w0 - 2.0) * ts, o1 = ((3.0 + st) / 7.0) * ts, o2 = (st / w2 + 2.0) * ts;
  vec2 d = base - q.xy;
  for (int j = 0; j < 3; j++) {
    float wy = j == 0 ? w0.y : (j == 1 ? w1.y : w2.y), oy = j == 0 ? o0.y : (j == 1 ? o1.y : o2.y);
    for (int i = 0; i < 3; i++) {
      float wx = i == 0 ? w0.x : (i == 1 ? w1.x : w2.x), ox = i == 0 ? o0.x : (i == 1 ? o1.x : o2.x);
      vec2 o = vec2(ox, oy);
      sum += wx * wy * texture(uShadowMap, vec4(base + o, fc, z - abs(dot(g, o + d))));
    }
  }
  return sum * (1.0 / 144.0);
}
/** Key visibility with a chosen kernel: taps 0 = one bilinear tap (leaves), 1 = 3×3 tent (4 taps), 2 = 5×5 tent (9 taps on
    high/ultra, 4 on med). Inside a cascade blend band the next cascade adds ≤ 4 taps. */
float wbShadowK(vec3 P, vec3 N, int taps) {
  int n = int(uShadowParams.x + 0.5);
  float depth = wbViewDepth(P);
  int c = 0;
  for (int i = 0; i < 4; i++) { if (i >= n || depth < uShadowSplits[i]) break; c++; }
  float s;
  if (c >= n) s = wbFarKey(P);
  else {
    s = wbShadowCascade(c, P, N, taps > 1 && uWorld.w < 1.5 ? 1 : taps);
    float split = uShadowSplits[c], prev = c > 0 ? uShadowSplits[c - 1] : 0.0;
    float f = smoothstep(split - (split - prev) * uShadowParams.w, split, depth);
    if (f > 0.0) s = mix(s, c + 1 < n ? wbShadowCascade(c + 1, P, N, min(taps, 1)) : wbFarKey(P), f);
    if (float(c) >= uRig[0].w) s = min(s, wbCrownKey(P));   // cascades trees do not cast into: crowns from the map
  }
  return mix(1.0, s, uSky[2].x);   // the key's shadow strength: fades to 0 through the twilight handoff
}
/** Key visibility at P (1 = lit). N = geometric normal (normal-offset and receiver-plane bias). */
float wbShadow(vec3 P, vec3 N) { return wbShadowK(P, N, 2); }
`;

/* ---- lights: the nearest ≤ 16 point lights (warm lantern pools), filled by frame.addLight(). */
G.lights = `
#include <frame>
layout(std140) uniform Lights {
  vec4 uLightInfo;     // x count
  vec4 uLightPos[16];  // xyz position, w radius (m)
  vec4 uLightCol[16];  // rgb linear intensity, w unused
};
/** Sum of point-light irradiance at P with normal N: a warm pool — bright near the lamp, a long soft tail, windowed. */
/** [orch] 8r: lamps close to a wall add up, yet paper never burns out: their sum stays under the white of the hour, its hue kept. */
vec3 wbLampSum(vec3 a) { float m = max(a.r, max(a.g, a.b)), w = uGroundAmb.w * 0.68; return a / (1.0 + max(m - 0.35 * w, 0.0) / w); }
vec3 wbPointLights(vec3 P, vec3 N) {
  vec3 acc = vec3(0.0);
  int n = int(uLightInfo.x + 0.5);
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    vec3 L = uLightPos[i].xyz - P;
    float d2 = dot(L, L), r = uLightPos[i].w;
    if (d2 >= r * r) continue;
    float q = d2 / (r * r);
    float win = (1.0 - q * q); win *= win;
    float ndl = dot(N, L * inversesqrt(max(d2, 1e-4))) * 0.7 + 0.3;
    // round 5c: + a near-field pool (× up to 1.8 within ≈ 2 m: a carried lantern reads on dark ground); tail unchanged
    acc += uLightCol[i].rgb * (win / (1.0 + d2 * 0.06) * (1.0 + 0.8 * exp(-d2 * 0.25))) * max(ndl, 0.0);
  }
  return wbLampSum(acc * uRig[2].w);
}
/** Both faces at once (leaves, round 5c): front lit by max(ndl, 0), back by back × max(−ndl, 0) — one loop instead of
    two wbPointLights calls. */
vec3 wbPointLights2(vec3 P, vec3 N, float back) {
  vec3 acc = vec3(0.0);
  int n = int(uLightInfo.x + 0.5);
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    vec3 L = uLightPos[i].xyz - P;
    float d2 = dot(L, L), r = uLightPos[i].w;
    if (d2 >= r * r) continue;
    float q = d2 / (r * r);
    float win = (1.0 - q * q); win *= win;
    float c = dot(N, L * inversesqrt(max(d2, 1e-4))) * 0.7;
    acc += uLightCol[i].rgb * (win / (1.0 + d2 * 0.06) * (1.0 + 0.8 * exp(-d2 * 0.25))) * (max(c + 0.3, 0.0) + back * max(0.3 - c, 0.0));
  }
  return wbLampSum(acc * uRig[2].w);
}
`;

/* ---- lighting: the one shading model of the game (owner light; docs/api/look.md §rig). Every lit surface:
   key with a soft terminator × cast shadow · hemisphere fill (sky above, ground bounce below) × baked AO × sky
   visibility, the unlit side cool and coloured · rim on silhouettes · a faint key sheen · the night colour response
   (Purkinje) on moon- and sky-lit light only — lamps and emissives keep their colour · point lights · emissive.
   Screen-space AO is applied by the frame graph after the opaque pass (src/render/light-ao.js), never here. */
G.lighting = `
#include <frame>
#include <shadow>
#include <lights>
/** Night colour response (scene-linear, before exposure): reds, oranges and pinks sink toward wine and violet-grey,
    blues and teals hold. uRig[0].x = amount by hour (0 by day). Bright (lamp-lit) values keep their colour. */
vec3 wbPurkinje(vec3 c) {
  float k = uRig[0].x;
  if (k <= 0.001) return c;
  // round 5c: long-wave cones lose first (reds × 0.55); the rod signal takes a tint that depends on how bright it is —
  // the dark keeps a deep blue cast and a third of the cone chroma (plum maples, olive ginkgo, teal grass stay apart as
  // DARK colour), the moon-lit side turns SILVER (blue-grey, little chroma): no navy wash over lit stone and cloud.
  // Lamps and emissives are added outside, so no luminance fade is needed here.
  c *= mix(vec3(1.0), vec3(0.55, 0.85, 0.95), k);
  float rod = dot(c, vec3(0.02, 0.38, 0.6)), l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float b = smoothstep(0.03, 0.6, rod);
  vec3 n = max(rod * mix(vec3(0.42, 0.6, 1.3), vec3(0.78, 0.88, 1.12), b) + (c - l) * mix(0.34, 0.12, b), 0.0);
  return mix(c, n, k);
}
/** GGX lobe of the key (no sky term). */
vec3 wbSpecKey(vec3 N, vec3 V, vec3 L, float rough, float lit) {
  float nl = dot(N, L);
  if (nl <= 0.0 || lit <= 0.0) return vec3(0.0);
  vec3 H = normalize(L + V);
  float nv = max(dot(N, V), 1e-3), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
  float a = max(rough * rough, 0.004), a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0, k = a * 0.5;
  float D = a2 / (3.14159265 * d * d);
  float G = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  float F = 0.04 + 0.96 * pow(1.0 - vh, 5.0);
  return uKeyColor.rgb * min(D * G * F * nl * lit * uWbLook[1].y, 48.0);
}
/** Highlight of the key on wet rock, lacquer, glazed tile, water-worn stone; rough 0..1; + the sky caught at grazing
    angles. HDR radiance to ADD (callers scale by their material). */
vec3 wbSpec(vec3 N, vec3 P, float rough, float shadowed) {
  vec3 V = normalize(uCamPos.xyz - P);
  vec3 s = wbSpecKey(N, V, uKeyDir.xyz, rough, shadowed);
  float fr = pow(1.0 - max(dot(N, V), 0.0), 5.0) * (1.0 - rough);
  s += uSkyAmb.rgb * (fr * 0.8 * wbSkyVis(P));
  return wbPurkinje(s);
}
/** Hemisphere fill at normal N: the sky dome above, ground bounce (table + lit ground, uRig[2]) below. */
vec3 wbFill(vec3 N) {
  float up = N.y * 0.5 + 0.5;
  up = up * up * (3.0 - 2.0 * up);
  return mix(uGroundAmb.rgb + uRig[2].rgb, uSkyAmb.rgb, up) * uWbLook[1].x;
}
/** ONE ambient occlusion (round 5b): baked ao × sky visibility (× nothing else — screen-space occlusion is the frame
    graph's), with a floor (the open air never below 0.2 of the open-sky ambient) and multi-bounce: a bright albedo
    darkens less (Jimenez 2016). Returns the factor per channel. */
vec3 wbAmbOcc(vec3 albedo, float x) {
  x = max(x, 0.2);
  vec3 a = 2.0404 * albedo - 0.3324, b = -4.7951 * albedo + 0.6417, c = 2.7552 * albedo + 0.6903;
  return max(vec3(x), ((x * a + b) * x + c) * x);
}
/** [colour] A dyed sheet out of the key: the same dye, deeper — green goes to deep teal, gold to russet, rose to wine, white stays white.
    Never a foreign tint (docs/api/paper.md §colour). Multiply the FILL by this, the key by the albedo itself. */
vec3 wbDeep(vec3 a) { float m = max(a.r, max(a.g, a.b)); return a * mix(vec3(1.0), a / max(m, 1e-3), 0.42); }
/** The whole shade: deep dye × fill. The fill's own hue (sky blue, night violet) reaches white, blue and green sheets; a warm sheet (rose, gold,
    vermilion, wood) takes only its brightness — blue on rose is mud. */
vec3 wbShadeOf(vec3 a, vec3 amb) {
  float m = max(a.r, max(a.g, a.b)), warm = clamp((a.r - a.b) / max(m, 1e-3) * 2.4, 0.0, 1.0) * mix(0.85, 0.5, wbNight());
  return wbDeep(a) * mix(amb, vec3(1.03, 1.0, 0.95) * dot(amb, vec3(0.2126, 0.7152, 0.0722)), warm);
}
/** The cool, coloured unlit side: the shadow tint where the key does not reach; even while the key hands over. */
vec3 wbShadeTint(float lit) {
  return mix(vec3(1.0), uShadowTint.rgb, uShadowTint.w * (1.0 - mix(0.5, lit, uSky[2].x)));
}
/**
 * albedo: linear base colour (luminance ≤ 0.75) · N: unit normal · P: world position · ao: 0..1 (baked) · emissive: HDR add
 * · shadowed: key visibility (wbShadow, or the module's own). Apply wbFog() to the result.
 */
vec3 wbShadeEx(vec3 albedo, vec3 N, vec3 P, float ao, vec3 emissive, float shadowed) {
  vec3 L = uKeyDir.xyz, V = normalize(uCamPos.xyz - P);
  float ndl = dot(N, L), w = uSkyAmb.w;
  float d = clamp((ndl + w) / (1.0 + w), 0.0, 1.0);
  float diff = d;                                                // [paper] a matte sheet: plain Lambert, the facets carry the form
  // faces turned from the key are self-shadowed in the map; the ramp fades them instead (no acne on the terminator)
  shadowed = max(shadowed, 1.0 - smoothstep(-w, 0.12, ndl));
  float lit = diff * shadowed;
  vec3 key = uKeyColor.rgb * (lit * uWbLook[1].y);
  float vis = wbSkyVis(P);
  vec3 amb = wbFill(N) * wbAmbOcc(albedo, ao * vis) * wbShadeTint(lit);
  float nv = max(dot(N, V), 0.0), f2 = (1.0 - nv) * (1.0 - nv);
  float fres = f2 * f2 * (1.0 - nv);
  float back = smoothstep(-0.25, 0.85, dot(-V, L));
  // rim: the key behind a silhouette (walls, trunks) — a thin edge, not a wash over the unlit side
  vec3 rim = uKeyColor.rgb * (fres * (0.06 + 0.94 * back) * uKeyColor.w * mix(0.3, 1.0, shadowed) * ao * vis * (1.0 - 0.85 * N.y * N.y));
  return wbPurkinje(albedo * key + wbShadeOf(albedo, amb) + rim * 0.12 * albedo) + albedo * wbPointLights(P, N) + emissive;   // [paper] no sheen: washi is matte; a breath of the key at a far edge
}
vec3 wbShade(vec3 albedo, vec3 N, vec3 P, float ao, vec3 emissive) {
  return wbShadeEx(albedo, N, P, ao, emissive, wbShadow(P, N));
}
/** Leaves, blades, petals. thick 0..1: 0 = a thin outer leaf the key shines through, 1 = deep inside the crown.
    A crown reads as a lit mass: a soft terminator across it, a dark cool inside and underside, outer leaves glowing only
    when the key is BEHIND them (warm toward a low sun, silver toward the moon), a sparkle on leaf tops by day.
    round 5c (light): wrap 0.32 (0.15 under a low sun: a lit side and a shade side on every crown at dusk); light
    through leaves turned from the key 0.08 (0 at sunset), forward lobe pow 8 … 12 (only crowns seen against the key
    glow — round 5b's pow 4 lit every crown in view); rim × (0.1 + 0.9 forward). Night: pale leaves and petals take moon
    and sky light at an albedo luminance ≤ 0.12 (silver-pink sakura, never snow; lamps still see the real albedo), and
    the leaves' own glow (emissive) is × 0.3 through the night colour response; by day the glow follows the key on the
    leaf (× 0.2 in shade … 1 lit). */
vec3 wbShadeFoliage(vec3 albedo0, vec3 N, vec3 P, float ao, float thick, vec3 emissive) {
  vec3 L = uKeyDir.xyz, V = normalize(uCamPos.xyz - P);
  float nt = wbNight(), aL = dot(albedo0, vec3(0.2126, 0.7152, 0.0722));
  vec3 albedo = albedo0 * mix(1.0, 0.92 / (1.0 + 0.45 * aL), nt);
  float sh = wbShadowK(P + L * 0.9, N, 0);             // looked up toward the key: a cluster does not speckle itself; 1 tap
  float ndl = dot(N, L), outer = 1.0 - thick;
  float lowS = wbDay() * (1.0 - smoothstep(0.06, 0.3, uSky[0].w)), fw = mix(0.32, 0.15, lowS);
  float d = clamp((ndl + fw) / (1.0 + fw), 0.0, 1.0);
  float lit = d * d * (3.0 - 2.0 * d) * sh * mix(1.0, 0.22, thick);
  vec3 key = uKeyColor.rgb * (lit * uWbLook[1].y);
  float fwd = pow(max(dot(-V, L), 0.0), mix(8.0, 12.0, lowS)) * (1.0 + 1.5 * lowS);
  float through = outer * sh * (mix(0.08, 0.0, min(1.0, lowS * 2.0)) * clamp(0.3 - ndl, 0.0, 1.0) + 0.85 * fwd);
  vec3 trans = uKeyColor.rgb * albedo * (through * mix(1.5, 0.9, nt) * uWbLook[1].y);
  float vis = wbSkyVis(P);
  float occ = mix(0.4, 1.0, ao) * mix(1.0, 0.3, thick);
  vec3 amb = wbFill(N) * wbAmbOcc(albedo, occ * vis) * wbShadeTint(lit);
  float nv = abs(dot(N, V));
  vec3 rimC = mix(albedo * 1.6, vec3(0.3, 0.33, 0.38), nt);   // [round 5b] night silver halved: crowns are not snow
  vec3 rim = uKeyColor.rgb * rimC * (pow(1.0 - nv, 3.0) * uKeyColor.w * mix(0.25, 1.0, sh) * outer * (0.1 + 0.9 * fwd));
  vec3 pl = wbPointLights2(P, N, 0.5 * outer);   // round 5c: one loop for both faces
  vec3 eDay = emissive * ((1.0 - nt) * mix(0.2, 1.0, clamp(lit * 1.5 + through, 0.0, 1.0)));
  return wbPurkinje(albedo * key + wbShadeOf(albedo, amb) + trans + rim + emissive * (0.3 * nt)) + albedo0 * pl + eDay;
}
/** [paper] One dyed sheet, lit flat on the facet it is folded into. thin 1 = a single sheet (the far face glows with the key that comes through,
    deeper in colour), 0 = many layers. The normal is turned to the eye: a sheet has two faces. */
vec3 wbShadePaper(vec3 albedo0, vec3 N, vec3 P, float ao, float thin, vec3 emissive) {
  vec3 L = uKeyDir.xyz, V = normalize(uCamPos.xyz - P);
  if (dot(N, V) < 0.0 && thin > 0.5) N = -N;
  float nt = wbNight(), aL = dot(albedo0, vec3(0.2126, 0.7152, 0.0722));
  vec3 albedo = albedo0 * mix(1.0, 0.92 / (1.0 + 0.45 * aL), nt);             // by night pale paper is held back a little
  float sh = wbShadowK(P + L * 0.6, N, 0), ndl = dot(N, L), lit = clamp((ndl + 0.06) / 1.06, 0.0, 1.0) * sh;
  float thru = clamp(-ndl, 0.0, 1.0) * sh * (0.1 + 0.5 * thin);
  vec3 key = uKeyColor.rgb * uWbLook[1].y, deep = albedo * mix(vec3(1.0), albedo / max(max(albedo.r, max(albedo.g, albedo.b)), 1e-3), 0.55);
  vec3 amb = wbFill(N) * wbAmbOcc(albedo, ao * wbSkyVis(P)) * wbShadeTint(lit);
  vec3 eDay = emissive * ((1.0 - nt) * mix(0.25, 1.0, clamp(lit + thru, 0.0, 1.0)));
  return wbPurkinje(albedo * (key * (lit * mix(0.7, 1.0, ao))) + wbShadeOf(albedo, amb) + deep * key * thru + emissive * (0.3 * nt)) + albedo0 * wbPointLights2(P, N, 0.3 + 0.4 * thin) + eDay;
}
/** People and creatures: a figure always separates from what is behind it — a broad key-side rim band, a faint cool sky
    rim on the far side, ambient from where it stands (sky visibility, ground bounce under a brim), a soft terminator. */
// [glow] round 6c: the figure light (body owner glow). uCkGround (charkit; life's animals leave it 0): x ground height
// under the figure, y contact 0..1, z the ground's albedo packed r·65536 + g·256 + b (linear × 255; 0 = not known).
uniform vec4 uCkGround;
vec3 wbShadeFigure(vec3 albedo, vec3 N, vec3 P, float ao, vec3 emissive) {
  vec3 L = uKeyDir.xyz, V = normalize(uCamPos.xyz - P);
  float sh = wbShadow(P, N);
  float ndl = dot(N, L);
  float lit = clamp((ndl + 0.1) / 1.1, 0.0, 1.0) * sh;   // [paper] a folded sheet: Lambert with a breath of wrap (was a soft vinyl ramp)
  vec3 key = uKeyColor.rgb * (lit * uWbLook[1].y);
  float vis = wbSkyVis(P);
  float up = N.y * 0.5 + 0.5; up = up * up * (3.0 - 2.0 * up);
  // [glow] the ground she stands on: its own albedo, lit by the key (one shadow tap there: her own shadow darkens it), the
  // sky and the lamps near it, bounced into the faces that look down; fades within ≈ 6 m of height. Unknown ground → the
  // rig's mean bounce (uRig[2]) as before.
  float hg = P.y - uCkGround.x, nearG = 1.0 - smoothstep(0.4, 6.0, hg);
  bool known = uCkGround.z > 0.5 && nearG > 0.0;
  vec3 ga = known ? vec3(floor(uCkGround.z / 65536.0), mod(floor(uCkGround.z / 256.0), 256.0), mod(uCkGround.z, 256.0)) / 255.0 : vec3(0.0);
  vec3 Pg = vec3(P.x, uCkGround.x + 0.05, P.z);
  vec3 gnd = known ? uKeyColor.rgb * (max(L.y, 0.0) * wbShadowK(Pg, vec3(0.0, 1.0, 0.0), 0) * uWbLook[1].y) + uSkyAmb.rgb * uWbLook[1].x : vec3(0.0);
  vec3 low = known ? uGroundAmb.rgb + ga * gnd * (0.5 * nearG) : uGroundAmb.rgb + uRig[2].rgb * 2.2;
  vec3 amb = mix(low, uSkyAmb.rgb, up) * uWbLook[1].x * wbAmbOcc(albedo, ao * vis) * wbShadeTint(lit);
  // round 5c: at night planes that face up (hat crown, shoulders, seen from the chase camera) take the open sky and a
  // little moonlight scattered round the figure — never near black from above
  amb += (uSkyAmb.rgb * 1.5 + uKeyColor.rgb * 0.03) * (max(N.y, 0.0) * wbNight() * vis * uWbLook[1].x);
  // [glow] rim: the key BEHIND or beside her lights the edge of her silhouette that faces it on screen (sun gold at dusk,
  // moon silver at night through the colour response) — a broad soft band over the outer half of the edge, never a wire
  // round all of her; with the key behind the camera it falls to a faint key-side sheen. + the cool sky band on the far side.
  float nv = max(dot(N, V), 0.0), edge = 1.0 - nv;
  vec3 Ls = L - V * dot(L, V); float lsl = length(Ls); Ls = lsl > 1e-3 ? Ls / lsl : vec3(0.0);
  float side = smoothstep(-0.35, 0.7, dot(N, Ls)), behind = smoothstep(-0.55, 0.65, dot(-V, L));
  float band = smoothstep(0.3, 0.95, edge) * side * (0.18 + 0.82 * behind);
  vec3 tintC = clamp(0.45 + albedo * 1.4, 0.0, 1.2);
  vec3 rim = uKeyColor.rgb * tintC * (band * uKeyColor.w * 0.55 * mix(0.3, 1.0, sh) * mix(0.55, 1.0, vis));
  rim += uSkyAmb.rgb * (smoothstep(0.3, 1.0, edge) * 0.6 * vis * (1.0 - smoothstep(-0.2, 0.45, ndl)));
  vec3 sheen = vec3(0.0);   // [paper] matte
  // [glow] lamps: a soft wrap round her (lanterns, bells, her own lamp: ndl·0.5 + 0.5) and the pool they make on the ground
  // under her, bounced up (lantern-lit paving warms the hem) — one loop, the falloff of wbPointLights
  vec3 pl = vec3(0.0), plg = vec3(0.0);
  int nL = int(uLightInfo.x + 0.5);
  for (int i = 0; i < 16; i++) {
    if (i >= nL) break;
    vec3 Lp = uLightPos[i].xyz - P;
    float d2 = dot(Lp, Lp), r2 = uLightPos[i].w * uLightPos[i].w;
    if (d2 >= r2) continue;
    float q = d2 / r2, win = (1.0 - q * q); win *= win;
    float fall = win / (1.0 + d2 * 0.06) * (1.0 + 0.8 * exp(-d2 * 0.25));
    float wr = mix(0.25, 0.5, smoothstep(1.0, 9.0, d2));   // a lamp she carries keeps her form (narrow wrap); lamps further off wrap round her
    pl += uLightCol[i].rgb * (fall * max(dot(N, Lp * inversesqrt(max(d2, 1e-4))) * (1.0 - wr) + wr, 0.0));
    if (known) {
      vec3 Lg = uLightPos[i].xyz - Pg; float g2 = dot(Lg, Lg);
      if (g2 < r2) { float qg = g2 / r2, wg = (1.0 - qg * qg); wg *= wg;
        plg += uLightCol[i].rgb * (wg / (1.0 + g2 * 0.06) * (1.0 + 0.8 * exp(-g2 * 0.25)) * max(Lg.y * inversesqrt(max(g2, 1e-4)) * 0.7 + 0.3, 0.0)); }
    }
  }
  pl = (pl + ga * plg * ((1.0 - up) * 0.5 * nearG)) * uRig[2].w;
  return wbPurkinje(albedo * key + wbShadeOf(albedo, amb) + rim * 0.2 * mix(0.5, 1.0, ao)) + albedo * pl + emissive;
}
`;

/* ---- tonemap: filmic curve (ACES fit, Hill) + sRGB encode. */
G.tonemap = `
/** [colour] The print curve: straight up to 0.82 (a colour of the colour script comes out as written), then a soft shoulder to
    white. Hue-preserving on the peak channel; only what is far brighter than paper (moon, lamp cores, bullets) burns to white. */
vec3 wbTonemap(vec3 c) {
  c = max(c, vec3(0.0));
  float m = max(max(c.r, c.g), c.b), s = 0.18;
  vec3 pc = mix(c, 1.0 - s * exp(-(c - 1.0 + s) / s), step(1.0 - s, c));
  float f = m > 1.0 - s ? 1.0 - s * exp(-(m - 1.0 + s) / s) : m;
  return clamp(mix(c * (f / max(m, 1e-6)), pc, 0.35 + 0.55 * smoothstep(1.0, 4.0, m)), 0.0, 1.0);
}
vec3 wbLinearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float wbLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/* ---- dither: blue-noise ±1 LSB (8-bit output) — call last, on display-referred colour. */
G.dither = `
#include <frame>
#include <textures>
vec3 wbDither(vec3 c, vec2 fragCoord) {
  float n = texelFetch(uBlueNoise, ivec2(fragCoord) & 63, 0).r;
  n = fract(n + 0.61803398875 * mod(uTime.w, 64.0));
  float tri = (n < 0.5 ? sqrt(2.0 * n) - 1.0 : 1.0 - sqrt(2.0 - 2.0 * n));
  return c + tri / 255.0;
}
`;

/** Attribute-less fullscreen triangle. Outputs vUv (0..1). Define WB_FAR to place it at far depth (sky). */
G.fullscreenVS = `
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
#ifdef WB_FAR
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
#else
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
#endif
}
`;

WB.glsl = G;
})(typeof globalThis !== 'undefined' ? globalThis : this);
