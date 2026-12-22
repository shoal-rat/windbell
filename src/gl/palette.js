/* WB.palette + GLSL chunk `palette` — the shared colours of the ground, so that terrain, grass roots,
   props and water agree (docs/DESIGN.md §3). JS side: linear-RGB arrays. Shader side: `#include <palette>`
   gives the same colours as constants plus the large soft patch pattern that both the terrain material
   and the grass blades must use, so a blade's root is exactly the colour of the soil under it.
   Loaded after src/gl/chunks.js. Owner: orchestrator — ask before changing a value. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const lin = WB.math.srgb;
const hex = {
  grassD: '#1f3b3a', grassL: '#4f8f79', grassDry: '#6f8a5e', grassLush: '#2f6a5a',
  soil: '#3a3140', moss: '#3f7a5f', mossL: '#6fae7c',
  rockD: '#2f3346', rockL: '#7c7f95', rockWarm: '#8a7f8f', rockCool: '#69728f',
  path: '#8d8fa3', pathJoint: '#3b4a45', sand: '#a9a3b0', snow: '#dfe8ff',
  waterShallow: '#3fb8b0', waterDeep: '#12305e',
  sakura: '#f3a9c4', torii: '#c9504f', lantern: '#ffb86b', teal: '#7dffe0',
  moon: '#bcd0ff', shadow: '#2a2550', cloudL: '#c9cfee', cloudD: '#3b3a63', skyZenith: '#0b1026', skyHorizon: '#3a3f66',
};
const P = { hex };
for (const k in hex) P[k] = lin(hex[k]);
WB.palette = P;

// [paper] the sheets of each region: src/gl/colour.js (the colour script) — a main ground · b light sheet on it · c dark sheet
// under it · k card of the rock · q its second liner · t cut leaves and turf tips. World x, z, radius as in W.regions.
const REG = WB.colour.REGIONS.map((R) => { const o = { id: R.id, x: R.x, z: R.z, r: R.r }; for (const k of ['a', 'b', 'c', 'k', 'q', 't']) { o[k] = WB.colour.hex(R[k]); o['_' + k] = WB.colour.lin(R[k]); } return o; });
P.paper = REG;
/** Region weights at (x, z): the nearest region by distance over radius, melting over the last fifth of the way. JS twin of wbPaperGround. */
P.paperAt = (x, z, key, out) => {
  let s = 0; out[0] = out[1] = out[2] = 0;
  for (const R of REG) { const d = ((x - R.x) ** 2 + (z - R.z) ** 2) / (R.r * R.r) + 0.02, w = 1 / (d * d * d), c = R['_' + key] || (R['_' + key] = lin(R[key])); out[0] += c[0] * w; out[1] += c[1] * w; out[2] += c[2] * w; s += w; }
  out[0] /= s; out[1] /= s; out[2] /= s; return out;
};
const arr = (key) => `const vec3 WB_REG_${key.toUpperCase()}[${REG.length}] = vec3[${REG.length}](${REG.map((R) => 'vec3(' + R['_' + key].map((n) => n.toFixed(4)).join(', ') + ')').join(', ')});`;
const v3 = (k) => 'vec3(' + P[k].map((n) => n.toFixed(5)).join(', ') + ')';
if (WB.glsl) WB.glsl.palette = `
#include <textures>
const vec3 WB_GRASS_D = ${v3('grassD')};
const vec3 WB_GRASS_L = ${v3('grassL')};
const vec3 WB_GRASS_DRY = ${v3('grassDry')};
const vec3 WB_GRASS_LUSH = ${v3('grassLush')};
const vec3 WB_SOIL = ${v3('soil')};
const vec3 WB_MOSS = ${v3('moss')};
const vec3 WB_MOSS_L = ${v3('mossL')};
const vec3 WB_ROCK_D = ${v3('rockD')};
const vec3 WB_ROCK_L = ${v3('rockL')};
const vec3 WB_ROCK_WARM = ${v3('rockWarm')};
const vec3 WB_ROCK_COOL = ${v3('rockCool')};
const vec3 WB_PATH = ${v3('path')};
const vec3 WB_PATH_JOINT = ${v3('pathJoint')};
const vec3 WB_SAND = ${v3('sand')};
const vec3 WB_SNOW = ${v3('snow')};
const vec3 WB_WATER_SHALLOW = ${v3('waterShallow')};
const vec3 WB_WATER_DEEP = ${v3('waterDeep')};
const vec3 WB_TEAL = ${v3('teal')};
const vec3 WB_LANTERN = ${v3('lantern')};
// [paper] the region sheets
const int WB_REGN = ${REG.length};
const vec3 WB_REG[${REG.length}] = vec3[${REG.length}](${REG.map((R) => `vec3(${R.x.toFixed(1)}, ${R.z.toFixed(1)}, ${R.r.toFixed(1)})`).join(', ')});
${['a', 'b', 'c', 'k', 'q', 't'].map(arr).join('\n')}
/** The region's paper at a world place: ground sheets a (main), b (light, on top), c (dark, under), rock card k, its second liner q, turf tips t. Vertex or fragment. */
void wbPaperGround(vec2 xz, out vec3 a, out vec3 b, out vec3 c, out vec3 k, out vec3 q, out vec3 t) {
  a = b = c = k = q = t = vec3(0.0); float s = 0.0;
  for (int i = 0; i < WB_REGN; i++) {
    vec2 d = (xz - WB_REG[i].xy) / WB_REG[i].z; float e = dot(d, d) + 0.02, w = 1.0 / (e * e * e);
    a += WB_REG_A[i] * w; b += WB_REG_B[i] * w; c += WB_REG_C[i] * w; k += WB_REG_K[i] * w; q += WB_REG_Q[i] * w; t += WB_REG_T[i] * w; s += w;
  }
  s = 1.0 / s; a *= s; b *= s; c *= s; k *= s; q *= s; t *= s;
}
/** Smooth wandering field (−2.4 .. 2.4, ≈ 60 m apart): its contours are scissor cuts — no texture, exact at any distance. */
float wbCutField(vec2 p) {
  return sin(p.x * 0.083 + 1.7 * sin(p.y * 0.061 + 0.4)) + sin(p.y * 0.097 + 1.3 * sin(p.x * 0.071 + 2.1)) + 0.38 * sin(dot(p, vec2(0.31, 0.23)) + 1.2 * sin(p.x * 0.19));
}
// Large soft patches over the ground, world-space (no tiling visible: two octaves at unrelated scales).
// x = lush(1)..dry(0) at ~70 m, y = fine mottling at ~9 m, z = flower-tint mask (sparse), all 0..1.
vec3 wbGroundPatch(vec2 xz) {
  vec4 a = texture(uNoise2, xz / 137.0);
  vec4 b = texture(uNoise2, xz / 23.0 + 0.37);
  float lush = smoothstep(0.30, 0.70, a.a * 0.65 + a.g * 0.35);
  float fine = b.r;
  float flower = smoothstep(0.62, 0.80, a.r) * smoothstep(0.35, 0.6, b.g);
  return vec3(lush, fine, flower);
}
// Colour of grass-covered ground at a world position: what the terrain shows between the blades and what
// a blade uses at its root. Tips: wbGrassTip. Both take the same patch so they melt together.
vec3 wbGrassRoot(vec3 P) {
  vec3 k = wbGroundPatch(P.xz);
  vec3 c = mix(WB_GRASS_D * 0.9, mix(WB_GRASS_DRY * 0.55, WB_GRASS_LUSH * 0.8, k.x), 0.35 + 0.35 * k.y);
  return c;
}
vec3 wbGrassTip(vec3 P) {
  vec3 k = wbGroundPatch(P.xz);
  return mix(WB_GRASS_DRY, WB_GRASS_L, k.x) * (0.85 + 0.3 * k.y);
}
`;
})(typeof globalThis !== 'undefined' ? globalThis : this);
