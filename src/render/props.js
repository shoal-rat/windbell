/* slot props — everything people built (gates, lanterns, halls, bridges, flags …) and the wind bells (owner town).
   This file: the kind registry WB.props, the one lit shader of all cut card (prints, lantern paper, cut-out windows, pleated
   far roofs, flutter and swing; light driven by a light-state texture), batching, lantern light pools and the ignition
   wave, contact shades and glow sprites. The card kit: props-card.js. Models: props-kinds.js. Wind bells: props-bells.js.
   API: docs/api/props.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, MA = WB.math;
const TAU = Math.PI * 2;

// ================================================================== registry + vertex tags
/* Every prop vertex carries two packed floats in `uv` (the shader reads them):
   uv.x = slot + emissive/EMAX   slot 0 none · 1 the instance's light (lit state, flicker) · 2 the instance's glow flag
   uv.y = mat  + wind/WMAX       mat MAT.* · wind = flutter/swing amplitude in m (0 = rigid)
   MAT: what the sheet is — card (dyed, plain) · print (emissive = its number: 1 waves 2 hemp leaf 3 seven treasures 4 checks 5 tortoise
   shell, 6–10 the same small; tone on tone; 0 = plain) · cloth (flutters) · lamp (lantern paper: colour alpha = its pleats) · thread · glow (a lit pane) ·
   lattice (one quad = a cut-out window: colour = cell u, cell v, code; WB.props.card pane()) · moonlamp (cool lamp) · board (printed boards,
   uv.x < 0: their own coordinate) · roof (far roof sheet: pleats drawn, uv.x < 0) · stone (big courses of pale stone card, uv.x < 0). */
const EMAX = 8, WMAX = 2, PRINT_E = 0.7;   // PRINT_E: a print's number × this is its `emissive`
const MAT = { card: 0, print: 1, cloth: 2, lamp: 3, thread: 4, glow: 5, moonlamp: 8, board: 10, roof: 12, stone: 13, lattice: 14 };
/** Lattice papers by index (the code of a pane): names of the colour script. */
const TRIMS = ['timber', 'vermilion', 'tileTeal', 'indigoL', 'plum', 'jade', 'cedar', 'cream'];
const kinds = new Map();
const MK = () => WB.meshkit;
/** Tag a mesh (in place) with material + emissive + wind. o: {slot, emis: n | fn(p), wind: n | fn(p)}. */
function tag(mesh, mat, o) {
  o = o || {};
  const n = mesh.pos.length / 3, uv = new Float32Array(n * 2), P = mesh.pos, slot = o.slot || 0;
  const fe = typeof o.emis === 'function' ? o.emis : null, fw = typeof o.wind === 'function' ? o.wind : null;
  const p = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < n; i++) {
    p.x = P[i * 3]; p.y = P[i * 3 + 1]; p.z = P[i * 3 + 2];
    const e = (fe ? fe(p) : (o.emis || 0)) * (mat === MAT.print ? PRINT_E : 1), w = fw ? fw(p) : (o.wind || 0);
    uv[i * 2] = slot + Math.min(0.99, Math.max(0, e / EMAX));
    uv[i * 2 + 1] = mat + Math.min(0.99, Math.max(0, w / WMAX));
  }
  mesh.uv = uv; return mesh;
}
/** Retag only the slot of a mesh (baked batches turn slot 1 into a global light id). */
function retagSlot(mesh, from, to) {
  const uv = mesh.uv; if (!uv) return mesh;
  for (let i = 0; i < uv.length; i += 2) { const s = Math.floor(uv[i]); if (s === from) uv[i] = to + (uv[i] - s); }
  return mesh;
}
const api = WB.props = {
  MAT, EMAX, WMAX, PRINT_E, TRIMS, tag,
  /** def: {build(params, MK) → MeshData, lights?(params) → [[x,y,z,radius,type]] local (type 'stone'|'paper'),
      variant?(params) → string (meshes per variant), baked?: true (params with `to`: built in world space per island,
      build(params, MK, ctx) gets world coordinates), foot?: m (footprint radius for ground fitting), blob?: m (contact
      decal radius, 0 = none), far?: m (draw distance at s = 1), flags?(params) → bit field (1 rock on water, 2 glow)} */
  register(kind, def) { kinds.set(kind, def); api._dirty = true; },
  kind: (k) => kinds.get(k) || null,
  kinds: () => Array.from(kinds.keys()),
  _dirty: true,
  /** Light level of a lit prop key: 0 dark … 1 burning (for other modules: e.g. fx motes). */
  level: (id) => (id > 0 && id < LEVEL.length ? LEVEL[id] : 1),
  stats: null,
};

// ================================================================== shaders
const PROP_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec2 aUv;
#if defined(INSTANCED)
layout(location=4) in vec4 aI0;   // xyz position, w yaw
layout(location=5) in vec4 aI1;   // x scale, y light id, z seed, w flags (1 rock, 2 glow)
#endif
uniform highp sampler2D uLightState;
uniform float uTouchOn; uniform vec4 uTouch[20];   // [touch] what she brushed (src/render/touch.js): 0–7 lamps xyz + age s (< 0 none) · 8–15 the way each swings xz, strength, kind · 16 17 fronts of light xyz + radius · 18 19 their reach, strength, trail, height
// [orch] 6d: centroid — under MSAA a partly covered pixel is otherwise shaded at its centre OUTSIDE the triangle and albedo,
// glow and ao are extrapolated (far lamps and lanterns wrote negative and very hot pixels; docs/CONTRACT.md §light 「no negative light」)
centroid out vec3 vP; centroid out vec3 vN; centroid out vec4 vCol; centroid out vec4 vMat;
out vec3 vR;   // [paper] position from the eye, not centroid: its derivatives are the facet's plane
float wbLevel(float id) {
  if (id < 0.5) return 1.0;
  int i = int(id + 0.5);
  return texelFetch(uLightState, ivec2(i & 1023, i >> 10), 0).r;
}
void main() {
  float slot = floor(aUv.x), e = fract(aUv.x) * ${EMAX.toFixed(1)};
  float mat = floor(aUv.y + 0.001), w = fract(aUv.y + 0.001) * ${WMAX.toFixed(1)};
  if (aUv.x < 0.0) { e = -1.0 - aUv.x; slot = 0.0; }   // [town] roof, stone, board carry their own along coordinate (m) in uv.x < 0
  vec3 p = aPos, n = aNrm;
  float id = 0.0, seed = 0.0, flags = 0.0, s = 1.0, t = uTime.x;
#if defined(INSTANCED)
  seed = aI1.z; flags = aI1.w;
  id = (slot > 0.5 && slot < 1.5) ? aI1.y : 0.0;
  if (slot > 1.5) e *= step(1.5, mod(flags, 4.0));
#else
  id = slot;
#endif
#if defined(INSTANCED)
  s = aI1.x;
  if (mod(flags, 2.0) > 0.5) {               // boat: rock and bob on the water
    float r = 0.045 * sin(t * 0.83 + seed * 6.0) + 0.015 * sin(t * 1.9 + seed);
    float q = 0.025 * sin(t * 0.61 + seed * 3.0);
    float cr = cos(r), sr = sin(r), cq = cos(q), sq = sin(q);
    p = vec3(cr * p.x - sr * p.y, sr * p.x + cr * p.y, p.z); n = vec3(cr * n.x - sr * n.y, sr * n.x + cr * n.y, n.z);
    p = vec3(p.x, cq * p.y - sq * p.z, sq * p.y + cq * p.z); n = vec3(n.x, cq * n.y - sq * n.z, sq * n.y + cq * n.z);
    p.y += 0.06 * sin(t * 1.07 + seed * 2.0) - 0.03;
  }
  float c = cos(aI0.w), sn = sin(aI0.w);
  vec3 wp = aI0.xyz + s * vec3(c * p.x + sn * p.z, p.y, -sn * p.x + c * p.z);
  vec3 wn = vec3(c * n.x + sn * n.z, n.y, -sn * n.x + c * n.z);
  wp = aI0.xyz + wbPage(wp - aI0.xyz, aI0.xyz, fract(seed)); // [orch] 8 the page
#else
  vec3 wp = p, wn = n;
  if (uPop.w > 0.0) { vec3 pg = wbPageNod(wp, 0.4); wp.y -= 16.0 * (1.0 - pg.z) + 2.5 * length(pg.xy) * pg.z; } // [orch] 8 the page: a card house slides up through its slot
#endif
  if (w > 0.0) {
    vec2 wd = uWind.xy; float st = 0.45 + uWind.z;
    vec3 side = vec3(-wd.y, 0.0, wd.x);
    float ph = seed * 6.2831 + id * 1.37;
    if (mat == 2.0 || mat == 4.0) {          // cloth / streamers: travelling flutter
      float k = dot(wp.xz, wd);
      float gust = 0.7 + 0.3 * sin(t * 0.63 + k * 0.045 + ph);
      float wave = sin(k * 2.1 - t * 6.3 + wp.y * 1.3 + ph) * 0.62 + sin(wp.y * 5.0 + dot(wp.xz, vec2(1.7, -1.1)) - t * 10.1 + ph) * 0.38;
      float a = 0.9 * (1.0 - exp(-w * s / 1.5));   // stiff paper: a long sheet leans less than its length
      wp += a * (vec3(wd.x, 0.0, wd.y) * st * gust * (0.85 + 0.15 * wave) + side * 0.42 * wave + vec3(0.0, 0.18 * st * gust + 0.12 * wave, 0.0));
      wn = normalize(wn + side * 0.6 * wave * min(a, 1.0));
    } else {                                 // hanging things: pendulum swing (w = depth below the hook)
      float a = 0.075 * sin(t * 1.31 + ph) + 0.04 * sin(t * 2.17 + ph * 1.7);
      float lean = 0.09 * st * (0.75 + 0.25 * sin(t * 0.55 + ph));
      wp += w * s * (vec3(wd.x, 0.0, wd.y) * (lean + a * 0.6) + side * a);
    }
  }
  if (uTouchOn > 0.5 && (w > 0.0 || mat == 3.0 || mat == 5.0 || mat == 8.0)) {   // [touch] a lamp she brushed swings away from her and back, and flares; a front of light runs along a street
    float fl = 0.0; vec3 w0 = wp;   // where it hung before it was brushed: a swing must not carry a corner into the reach of the next lamp
    for (int i = 0; i < 8; i++) {
      vec4 L = uTouch[i], D = uTouch[i + 8]; vec3 d = w0 - L.xyz; if (L.w < 0.0 || dot(d.xz, d.xz) > 0.62 || abs(d.y) > 1.3) continue;
      float q = exp(-L.w * 1.05) * D.z, sw = q * sin(L.w * 6.2); fl = max(fl, q);
      if (w > 0.0 && mat != 2.0 && mat != 4.0) {   // it turns about its hook, body, collar and tassel as one
        float c = cos(sw * 0.78), n = sin(sw * 0.78), h = w * s, a = dot(d.xz, D.xy), b = dot(wn.xz, D.xy);
        wp += vec3(D.x * (a * (c - 1.0) + h * n), h * (1.0 - c) + a * n, D.y * (a * (c - 1.0) + h * n)); wn += vec3(D.x * (b * (c - 1.0) - wn.y * n), wn.y * (c - 1.0) + b * n, D.y * (b * (c - 1.0) - wn.y * n));
      }
    }
    for (int i = 16; i < 18; i++) { vec4 L = uTouch[i], D = uTouch[i + 2]; float r = distance(wp.xz, L.xz); if (L.w > 0.0 && r < min(L.w, D.x) && abs(wp.y - L.y) < D.w) fl = max(fl, D.y * exp((r - L.w) / D.z)); }
    if (mat > 2.5) e *= 1.0 + fl * mix(2.2, 1.6, uSky[3].z);
  }
  vP = wp; vR = wp - uCamPos.xyz; vN = wn; vCol = aCol;
  float lv = wbLevel(id);
  vMat = vec4(mat, e, id + seed * 0.37, lv);
  gl_Position = uPassViewProj * vec4(wp, 1.0);
}`;
()=>''
const CL = WB.colour, glc = (n) => CL.glsl(CL.MADE[n]), gl3 = (v) => 'vec3(' + v.map((x) => x.toFixed(4)).join(', ') + ')';
const LAMP_HUE = CL.lamp([0.84, 0.135, 64], 0.6), MOON_HUE = CL.lamp([0.92, 0.045, 245], 0.82);
const PROP_FS = `
#include <lighting>
#include <fog>
#include <paper>
in vec3 vR;   // [paper]
centroid in vec3 vP; centroid in vec3 vN; centroid in vec4 vCol; centroid in vec4 vMat; // [orch] 6d (see the vertex stage)
out vec4 oColor;
#ifndef INSTANCED
uniform float uTown;   // 1 = a bucket of the lantern town
#endif
const vec3 WARM = ${gl3(LAMP_HUE)}, COOL = ${gl3(MOON_HUE)}, TISSUE = ${CL.glsl([0.955, 0.04, 88])}, WHITE = ${CL.glsl([0.955, 0.016, 92])};
const vec3 TRIM[8] = vec3[8](${TRIMS.map(glc).join(', ')});
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);   // [look2] 7a: a prop at the lens fades (dither 0.45 … 1.5 m)
float h1(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
/** Cut lattices of a window: distance (cells) from the nearest bar's edge, < 0 on the bar. q cell coordinates, n cells of the pane. */
float lattice(vec2 q, vec2 n, int pat) {
  vec2 b = min(q, n - q), f = fract(q) - 0.5; float d = min(b.x, b.y) - 0.16;
  if (pat == 0 || pat == 7) { float fx = fract(q.x + 0.5 * mod(floor(q.y), 2.0)) - 0.5; d = min(d, 0.5 - max(abs(f.y), abs(fx)) - 0.065); }
  else if (pat == 1 || pat == 6) { vec2 g = abs(fract(vec2(q.x + q.y, q.x - q.y)) - 0.5); d = min(d, (0.5 - max(g.x, g.y)) * 0.7071 - 0.06); }
  else if (pat == 2) { float r = length(f); d = min(d, min(abs(r - 0.33) - 0.06, max(min(abs(f.x), abs(f.y)) - 0.055, 0.33 - r))); }
  else if (pat == 3) { vec2 r = vec2(1.0, 1.73205), a = mod(q, r) - r * 0.5, c = mod(q + r * 0.5, r) - r * 0.5, g = abs(dot(a, a) < dot(c, c) ? a : c); d = min(d, 0.5 - max(g.x, dot(g, vec2(0.5, 0.866025))) - 0.055); }
  else if (pat == 4) d = min(d, min(0.5 - abs(f.x) - 0.09, min(abs(q.y - 1.0), abs(q.y - n.y + 1.0)) - 0.09));
  return d;
}
void main() {
#ifdef SHADOW
  oColor = vec4(0.0);
#else
  float dEye = length(uCamPos.xyz - vP);
#ifdef CUT
  if (dEye < 1.5) { ivec2 q = ivec2(gl_FragCoord.xy) & 3; if (smoothstep(0.45, 1.5, dEye) < (BAYER[q.x + q.y * 4] + 0.5) / 16.0) discard; }
#endif
  vec3 N = wbFacet(vR, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0)), Nf = N;   // [paper] one normal per fold
  float mat = vMat.x, e = vMat.y, lv = vMat.w, t = uTime.x, ph = vMat.z, ao = clamp(vCol.a, 0.0, 1.0), open = 1.0, core = 0.0;
  vec3 alb = clamp(vCol.rgb, 0.0, 1.0);
  vec2 uv = wbPaperUV(vP, Nf);
  if (mat > 13.5) {                                         // a cut-out window: lattice, tissue behind it
    int code = int(vCol.b + 0.5), pat = code & 7; vec2 n = vec2(float((code >> 3) & 15), float((code >> 7) & 15)), q = vCol.rg, fq = fwidth(q);
    float f = max(max(fq.x, fq.y) * 0.75, 1e-3), d = lattice(q, n, pat), far = smoothstep(0.22, 0.5, f), a = mix(1.0 - smoothstep(-f, f, d), 0.42, far);
#ifdef CUT
    if (pat > 5 && a < 0.5) discard;                        // an open rail
#endif
    vec3 bar = TRIM[(code >> 11) & 7]; bar = mix(bar, WHITE, 0.5 * smoothstep(-0.045, -0.012, d) * (1.0 - smoothstep(0.02, 0.07, f)));   // the pale cut of the lattice
    float drop = f < 0.12 ? 1.0 - smoothstep(-0.03, 0.12, lattice(q + vec2(0.12, 0.17), n, pat)) : 0.35;   // the shade the lattice drops on the tissue
    vec2 c = q / n - vec2(0.5, 0.42); core = 1.0 - clamp(dot(c, c) * 2.4, 0.0, 1.0);
    open = 1.0 - a; alb = mix(TISSUE * (1.0 - 0.15 * drop) * mix(0.8, 1.0, smoothstep(0.0, 0.9, n.y - q.y)), bar, a); ao = 1.0;
  }
#ifndef Q_LOW
  else if (mat > 12.5) {                                    // big courses of stone card, each a shade apart, a printed joint with a pale lip
    float cy = vP.y / 0.8, row = floor(cy), rh = h1(vec2(row, 3.0)), wd = 1.5 + 0.8 * rh, cu = e / wd + 0.5 * mod(row, 2.0), fb = 1.0 - smoothstep(0.12, 0.35, max(fwidth(cy), fwidth(cu)));
    float px = max(fwidth(vP.y), fwidth(e)), j = min(min(fract(cu), 1.0 - fract(cu)) * wd, min(fract(cy), 1.0 - fract(cy)) * 0.8), k = fb * (1.0 - smoothstep(0.05, 0.16, px));
    alb *= mix(1.0, 0.93 + 0.12 * h1(vec2(floor(cu), row)), fb) * (1.0 - 0.3 * k * (1.0 - smoothstep(0.02, 0.02 + px, j)));
    alb = mix(alb, WHITE, 0.22 * k * smoothstep(0.02, 0.02 + px, j) * (1.0 - smoothstep(0.06, 0.06 + px, j)));
  } else if (mat > 11.5) {                                  // a far roof: the same sheet, its pleats drawn, fading to their mean
    float hr = e / 0.68, fd = 1.0 - smoothstep(0.12, 0.35, fwidth(hr) + 1e-5), x = fract(hr) - 0.5, side = x < 0.0 ? -1.0 : 1.0; vec2 h2 = vec2(-N.z, N.x); h2 *= inversesqrt(max(dot(h2, h2), 1e-6));
    N = normalize(N + vec3(h2.x, 0.0, h2.y) * (side * 0.4 * fd)); alb *= 1.0 + 0.09 * side * fd;
  } else if (mat > 9.5) {                                   // printed boards: two inks, a seam between them
    float x = (e > 0.0 ? e : uv.x) / 0.34, i = floor(x), fw = fwidth(x) + 1e-5, k = 1.0 - smoothstep(0.15, 0.4, fw), s = min(fract(x), 1.0 - fract(x));
    alb *= mix(1.0, (0.92 + 0.13 * h1(vec2(i, 7.0))) * (1.0 - 0.3 * (1.0 - smoothstep(0.03, 0.03 + fw, s))), k);
  } else if (mat > 0.5 && mat < 1.5 && e > 0.3) {           // one print, tone on tone
    int id = int(e / ${PRINT_E.toFixed(2)} + 0.5); vec2 p = uv / (id > 5 ? 0.46 : 0.8); if (id > 5) id -= 5;
    float ink = id == 1 ? wbSeigaiha(p) : id == 2 ? wbAsanoha(p) : id == 3 ? wbShippo(p) : id == 4 ? wbIchimatsu(p) : wbKikko(p), l = dot(alb, vec3(0.2126, 0.7152, 0.0722));
    alb = wbPrint(alb, ink, l > 0.5 ? -0.13 : l > 0.2 ? 0.26 : 0.55);
  }
#endif
  if (mat < 4.5 && mat > 2.5 || mat > 7.5 && mat < 8.5) {   // lantern paper: accordion pleats round the body (colour alpha = pleat number)
    if (mat != 4.0) { float y = vCol.a, fd = 1.0 - smoothstep(0.15, 0.45, fwidth(y)), z = fract(y) - 0.5; N = normalize(N + vec3(0.0, (z < 0.0 ? 0.5 : -0.5) * fd, 0.0)); open = mix(0.86, 0.62 + 0.5 * wbTri(y), fd); }
    ao = 1.0;
  }
#ifndef Q_LOW
  alb = wbDye(alb, wbSheet(uv));                            // [paper] every wall, post and roof is dyed washi
#endif
  // emissive in the rig's units × wbGlowGain(): by day a lamp is paper with a breath of light, from dusk it burns at the calibrated level
  float fl = 0.9 + 0.05 * sin(t * 6.3 + ph * 7.13) + 0.05 * sin(t * 9.9 + ph * 3.71), gg = wbGlowGain(), nt = 1.0 - wbDay();
  vec3 emis = vec3(0.0);
  if (e > 0.0 && mat < 9.0 || mat > 13.5) {
    vec3 own = alb / max(max(alb.r, max(alb.g, alb.b)), 0.25);                                                        // the paper's own colour at full light
    if (mat > 13.5) alb *= mix(vec3(1.0), vec3(0.6, 0.36, 0.17), open * nt * clamp(e * lv * 1.5, 0.0, 1.0));               // lit from behind the tissue answers with the lamp's colour, not the moon's
    if (mat > 13.5) emis = mix(WARM, vec3(1.0, 0.62, 0.23), core) * (e * lv * fl * open * (0.8 + 1.2 * core) * (1.2 + 2.0 * smoothstep(25.0, 150.0, dEye)) * gg * mix(0.03, 1.0, nt));   // from afar the lit window is what remains of the house
    else if (mat == 5.0) emis = WARM * (e * lv * fl * gg * mix(0.04, 1.0, nt));
    else if (mat == 3.0) emis = mix(own, vec3(1.0, 0.8, 0.5), 0.12) * (e * lv * fl * open * gg * mix(0.13, 1.0, nt));
    else if (mat == 8.0) emis = mix(own, COOL, 0.5) * (e * lv * open * gg * mix(0.12, 1.0, nt));
    else if (mat < 0.5) emis = alb * (e * lv * (0.8 + 0.2 * sin(t * 0.9 + ph)) * gg * mix(0.5, 1.0, nt));             // a faint glow (gates)
  }
#ifndef INSTANCED
  if (uTown > 0.5 && dEye > 60.0 && nt > 0.0 && (mat < 11.5 || mat > 12.5 && mat < 13.5)) {   // beyond the reach of the real pools the lamps still lie on walls and lanes
    vec2 g = vP.xz / 7.5, i = floor(g), q = g - i; float r = h1(i); vec2 o = q - 0.3 - 0.4 * vec2(fract(r * 7.3), fract(r * 13.7)), b = min(q, 1.0 - q);
    emis += alb * WARM * (2.4 * exp(-dot(o, o) * 16.0) * smoothstep(0.0, 0.2, min(b.x, b.y)) * step(0.25, r) * nt * smoothstep(60.0, 190.0, dEye));
  }
#endif
  emis = min(emis, vec3(12.0));
#ifndef INSTANCED
  if (uTown > 0.5 && (mat < 1.5 || mat > 9.5 && mat < 10.5 || mat > 12.5 && mat < 13.5)) alb *= mix(vec3(1.0), mix(vec3(0.58, 0.50, 0.70), vec3(0.34, 0.28, 0.50), smoothstep(180.0, 620.0, dEye)), nt * (0.25 + 0.75 * smoothstep(40.0, 170.0, dEye)));   // at night the pale walls step back into violet, the lit paper stands out
#endif
  float sh = wbShadow(vP, Nf);
  // light through the card: its shaded side is never dead, and the dye shows stronger there
  if (mat < 1.5 || mat > 9.5) emis += alb * mix(vec3(1.0), alb / max(max(alb.r, max(alb.g, alb.b)), 0.2), 0.8) * (wbWhite() * 0.16 * wbDay() * (1.0 - 0.8 * sh * max(dot(Nf, uKeyDir.xyz), 0.0)));
  vec3 c = wbShadeEx(alb, N, vP, ao, emis, sh);
  if (mat > 1.5 && mat < 8.5) {                             // a single sheet: light through it
    float back = max(0.0, -dot(N, uKeyDir.xyz));
    c += alb * uKeyColor.rgb * (0.38 * back * (0.4 + 0.6 * sh));
#ifndef Q_LOW
    c += alb * wbPointLights(vP, -N) * 0.55;
#endif
  }
  c = wbFog(c, vP);
  oColor = vec4(c.r > 0.0 ? c.r : 0.0, c.g > 0.0 ? c.g : 0.0, c.b > 0.0 ? c.b : 0.0, 1.0); // [orch] 6d: never a negative light ([look2] 7a: a comparison also drops NaN)
#endif
}`;
// the soft shade a model drops on the sheet it stands on: the visible surface comes from the depth buffer
const BLOB_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aB;     // xyz base centre, w radius
layout(location=5) in vec4 aK;     // x strength, y vertical range
out vec4 vB; out vec4 vK;
void main() {
  vB = aB; vK = aK;
  vec4 cv = uView * vec4(aB.xyz, 1.0);
  cv.xy += aPos.xy * aB.w * 1.15;
  cv.z += aB.w * 1.2;                // toward the camera: the quad is never hidden by the ground at the base
  gl_Position = uProj * cv;
}`;
const BLOB_FS = `
#include <frame>
#include <textures>
#include <fog>
in vec4 vB; in vec4 vK;
out vec4 oColor;
void main() {
  float d01 = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r;
  if (d01 >= 1.0) discard;
  vec3 P = wbWorldPos(gl_FragCoord.xy * uScreen.zw, d01);
  vec3 r = P - vB.xyz;
  float q = length(r.xz) / vB.w;
  if (q >= 1.0) discard;
  vec3 Nn = cross(dFdx(P), dFdy(P));
  float up = abs(Nn.y) / max(length(Nn), 1e-6);
  float k = vK.x * pow(1.0 - smoothstep(0.0, 1.0, q), 1.6) * (1.0 - smoothstep(vK.y * 0.4, vK.y, abs(r.y)));
  k *= smoothstep(0.35, 0.8, up) * (1.0 - wbFogAmount(P));
  oColor = vec4(mix(vec3(1.0), vec3(0.65, 0.69, 0.78), k), 1.0);
}`;
// the light round a lamp (additive): flat discs of lit tissue lying on one another, cut clean — no soft ball [orch] 8s
const SPR_VS = `
#include <frame>
#include <fog>
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aS;     // xyz, w radius (m)
layout(location=5) in vec4 aC;     // rgb (HDR), a opacity
layout(location=6) in vec4 aP;     // x 0 halo (three discs) · 1 far point (two), y smallest radius (px)
out vec2 vQ; out vec4 vC; flat out float vKind; out float vDist; out float vR; out float vFog;
void main() {
  vQ = aPos.xy; vC = aC; vKind = aP.x;
  vFog = 1.0 - 0.85 * wbFogAmount(aS.xyz);
  vec4 cv = uView * vec4(aS.xyz, 1.0);
  float dist = max(-cv.z, 0.1);
  float pxPerM = uScreen.y * uProj[1][1] * 0.5 / dist;
  float r = max(aS.w, aP.y / pxPerM);
  vC.a *= min(1.0, (aS.w * aS.w) / (r * r) * 0.7 + 0.3);
  vR = r; vDist = dist;
  cv.xy += aPos.xy * r;
  gl_Position = uProj * cv;
}`;
const SPR_FS = `
#include <frame>
#include <depth>
#include <textures>
in vec2 vQ; in vec4 vC; flat in float vKind; in float vDist; in float vR; in float vFog;
out vec4 oColor;
void main() {
  float d = length(vQ); if (d > 1.0) discard;
  float scene = wbLinearDepth(texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r);
  float soft = clamp((scene - vDist) / max(vR * 0.8, 0.25), 0.0, 1.0);
  float e = max(fwidth(d), 1e-3) * 1.2, rim = smoothstep(1.0, 1.0 - e, d), core = smoothstep(0.40 + e, 0.40, d);
  float k = vKind > 0.5 ? 0.34 * rim + 0.66 * core : 0.30 * rim + 0.32 * smoothstep(0.68 + e, 0.68, d) + 0.45 * core;
  vec3 o = vC.rgb * k * vC.a * soft * vFog;
  if (dot(o, vec3(1.0)) < 0.0004) discard;
  oColor = vec4(o, 0.0);
}`;
const QUAD = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), bounds: { min: [-1, -1, 0], max: [1, 1, 0] } };

// ================================================================== light state (ignition wave)
const MAXL = 4096;
const LEVEL = new Float32Array(MAXL);          // uploaded: 0 dark … 1 burning (flash overshoot up to ~1.8)
const L_START = new Float32Array(MAXL);        // view time the light starts igniting (−1 none)
const L_KEY = new Array(MAXL);                 // 'always' | bell id | null
const L_TARGET = new Uint8Array(MAXL);
let nLights = 1;                               // id 0 = none
const lamps = [];                              // {id, x,y,z, r, type}: point-light emitters (several per id possible)
const bellLights = new Map();                  // bell id → [light ids]
const bellKeys = [], bellIdLists = [];         // same, as arrays (iterated every frame without allocation)
let levelDirty = true;

// ================================================================== module state
let g = null, progs = null, lightTex = null, quad = null, blobI = null, sprI = null, blobMesh = null, sprMesh = null;
const groups = new Map();                      // `${kind}|${variant}` → group
const groupList = [];
const baked = [];                              // {mesh, bounds, cx,cy,cz,r, island, data}
const shadowBatches = [];                      // static casters merged per island (one draw per island per cascade)
let shadowDirty = false;
const jobs = [];                               // pending build jobs
const blobs = [];                              // {x,y,z,r,k,h}
let scanned = 0, scannedBells = 0, built = false;
const MAXB = 1024, MAXS = 2048;
const blobData = new Float32Array(MAXB * 8), sprData = new Float32Array(MAXS * 12);
let nBlob = 0, nSpr = 0;
const knownBells = new Map();                  // bell id → {lit, pend}
const ONE = new Float32Array([1, 1, 1, 0]);
const ST_BLOB = { blend: 'mul', depthTest: false, depthWrite: false, cull: 'none' };
const ST_ADD = { blend: 'premul', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none' };
const ST_BACK = { blend: 'premul', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none', offset: null };
const LAMP_COL = { stone: CL.lamp([0.86, 0.125, 70], 0.64), paper: CL.lamp([0.83, 0.140, 60], 0.6), moon: MOON_HUE };
const near = { n: 0, id: new Int32Array(64), d: new Float32Array(64) };
const tmpS = {};

function hash01(x, z, k) { return MA.hash3(Math.floor(x * 16), Math.floor(z * 16), k | 0, 7177); }

function newLight(key) {
  if (nLights >= MAXL) return 0;
  const id = nLights++;
  L_KEY[id] = key; L_START[id] = -1; LEVEL[id] = key === 'always' ? 1 : 0; L_TARGET[id] = key === 'always' ? 1 : 0;
  if (key && key !== 'always') { let a = bellLights.get(key); if (!a) { bellLights.set(key, a = []); bellKeys.push(key); bellIdLists.push(a); } a.push(id); }
  levelDirty = true;
  return id;
}
function litKey(p) {
  const l = p.lit;
  if (!l) return null;
  if (l === 'always' || l === true) return 'always';
  if (typeof l === 'string' && l.indexOf('bell:') === 0) return l.slice(5);
  if (typeof l === 'string' && l.indexOf('flag:') === 0) return l; // [orchestrator] lit while sim.lit has the name after 'flag:'
  return 'always';
}

// ------------------------------------------------------------------ scan world props → groups / bake jobs
function groundFit(isl, x, z, y, r) {
  if (!isl) return y;
  WB.world.sample(isl, x, z, tmpS); if (tmpS.m > 0 && Math.abs(y - tmpS.top) < 0.4) y += WB.fold.seat(isl, x, z, tmpS.top) - tmpS.top;
  if (!(r > 0)) return y;
  let lo = y;
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    const qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; WB.world.sample(isl, qx, qz, tmpS);
    if (tmpS.m > 0) { const t = WB.fold.seat(isl, qx, qz, tmpS.top); if (t < lo) lo = t; }   // the sheet, not the exact ground: nothing hovers over a fold
  }
  return Math.max(lo, y - r * 0.6);
}
function scan() {
  const W = WB.world;
  for (; scanned < W.islands.length; scanned++) {
    const isl = W.islands[scanned];
    const list = W.props(isl);
    const bake = [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i], def = kinds.get(p.kind);
      if (!def) continue;
      const key = litKey(p);
      if (def.baked || (def.bakeIf && def.bakeIf(p))) { bake.push(p); continue; }
      const variant = def.variant ? String(def.variant(p)) : '';
      const gk = p.kind + '|' + variant;
      let G = groups.get(gk);
      if (!G) {
        G = { key: gk, kind: p.kind, def, params: p, inst: [], mesh: null, data: null, I: null, IS: null, n: 0, ns: 0, r: 1, far: 200, box: new Float32Array(6) };
        groups.set(gk, G); groupList.push(G);
        jobs.push({ group: G });
      }
      const s = p.s || 1;
      const y = p.onWater ? p.y : groundFit(isl, p.x, p.z, p.y, (def.foot || 0) * s);
      const lights = def.lights ? def.lights(p) : null;
      const id = lights && lights.length ? newLight(key || (def.alwaysLit ? 'always' : null)) : 0;
      const seed = hash01(p.x, p.z, i);
      const flags = (def.flags ? def.flags(p) : 0) | (p.onWater ? 1 : 0) | (p.glow ? 2 : 0);
      const inst = { x: p.x, y, z: p.z, rot: p.rot || 0, s, id, seed, flags, island: isl.id };
      G.inst.push(inst);
      if (lights) for (const L of lights) addLamp(id, inst, L);
      const br = def.blob === undefined ? 1 : def.blob;
      if (br > 0 && !p.onWater) blobs.push({ x: p.x, y, z: p.z, r: br * s, k: def.blobK || 0.55, h: 1.2 * s + 0.4 });
    }
    if (bake.length) jobs.push({ island: isl, props: bake });
  }
  const bells = WB.world.bells;
  if (bells.length !== scannedBells) { scannedBells = bells.length; if (WB.props.bells) WB.props.bells.scan(bells); }
}
function addLamp(id, inst, L) {
  const c = Math.cos(inst.rot), sn = Math.sin(inst.rot), s = inst.s;
  lamps.push({ id, x: inst.x + s * (c * L[0] + sn * L[2]), y: inst.y + s * L[1], z: inst.z + s * (-sn * L[0] + c * L[2]), r: (L[3] || 9) * Math.sqrt(s), type: L[4] || 'stone', seed: inst.seed });
}
api._addLamp = (id, x, y, z, r, type) => lamps.push({ id, x, y, z, r, type: type || 'paper', seed: hash01(x, z, id) });
api._newLight = newLight;
/** Open rails (lattice 6, 7) are the only sheets that need discard: their triangles go to the end of the index list. → {idx, lod, main, cut} */
function cutLast(mesh) {
  const uv = mesh.uv, C = mesh.col, I = mesh.idx, lod = mesh.lod && mesh.lod.length === 4 ? mesh.lod : null, R = lod || [I.length], out = new Uint32Array(I.length), cut = [], L = [];
  let n = 0, at = 0;
  for (let r = 0; r < R.length; r++) {
    const s = n; for (let t = at; t < at + R[r]; t += 3) { const v = I[t], m = uv ? uv[v * 2 + 1] : 0; if (m >= MAT.lattice && ((C[v * 4 + 2] + 0.5) & 7) > 5) { if (!lod || r > 1) cut.push(I[t], I[t + 1], I[t + 2]); } else { out[n++] = I[t]; out[n++] = I[t + 1]; out[n++] = I[t + 2]; } }
    L.push(n - s); at += R[r];
  }
  const main = n; for (let i = 0; i < cut.length; i++) out[n++] = cut[i];
  return { idx: out.slice(0, n), lod: lod ? L : null, main, cut: cut.length };
}
/** Add a static world-space mesh (tagged) to the baked batches (bell stands, region set pieces). */
api._addBaked = (mesh, maxCascade, island) => {   // [look2] 7a: mesh.lod = [far-only, both, near-only] index counts → drawn by distance
  if (!g) return;
  shadowDirty = true;
  const b = mesh.bounds || WB.meshkit.bounds(mesh);
  const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const S = cutLast(mesh);
  baked.push({ mesh: g.mesh(Object.assign({}, mesh, { idx: S.idx })), main: S.main, cut: S.cut, close: false, key: 0, near2: -1, b, cx, cy, cz, r: Math.hypot(b.max[0] - cx, b.max[1] - cy, b.max[2] - cz), tris: mesh.idx.length / 3, maxCascade: maxCascade === undefined ? 9 : maxCascade, island: island || null, data: island ? mesh : null, lod: S.lod });
};
api._blobAt = (x, y, z, r) => blobs.push({ x, y, z, r, k: 0.5, h: 1.4 });
api._litKey = litKey;

/** Shadow-caster LOD: clustered to ~40 % of the triangles; wind kept only on cloth/paper/rope vertices. */
function shadowLod(mesh, mk) {
  if (mesh.idx.length < 3000) return mesh;
  const m = mk.simplify(mesh, 0.4), uv = m.uv;
  if (uv) for (let i = 1; i < uv.length; i += 2) { const mat = Math.floor(uv[i] + 0.001); if (mat !== 2 && mat !== 3 && mat !== 4) uv[i] = mat; }
  return m;
}
function runJob(J) {
  const mk = WB.meshkit;
  if (J.group) {
    const G = J.group;
    let mesh = G.def.build(G.params, mk);
    if (!mesh.uv) tag(mesh, MAT.matte);
    G.data = mesh;
    const b = mesh.bounds || mk.bounds(mesh);
    G.r = Math.max(Math.hypot(b.min[0], b.min[1], b.min[2]), Math.hypot(b.max[0], b.max[1], b.max[2]));
    G.far = G.def.far || Math.max(160, G.r * 140);
    const n = G.inst.length;
    G.buf = new Float32Array(Math.max(1, n) * 8); G.sbuf = new Float32Array(Math.max(1, n) * 8);
    G.I = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], Math.max(1, n));
    G.IS = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], Math.max(1, n));
    G.lod = shadowLod(mesh, mk); G.dyn = G.inst.some((it) => it.flags & 1);
    { const C = mesh.col; G.cut = false; for (let v = 0; v < mesh.uv.length / 2 && !G.cut; v++) G.cut = mesh.uv[v * 2 + 1] >= MAT.lattice && ((C[v * 4 + 2] + 0.5) & 7) > 5; }
    G.mesh = g.mesh(mesh, { instances: G.I }); G.smesh = G.dyn ? g.mesh(G.lod, { instances: G.IS }) : null;
    shadowDirty = true;
    G.maxCascade = G.def.shadowMax !== undefined ? G.def.shadowMax : G.r < 1.3 ? 0 : G.r < 3 ? 1 : 9;
    G.tris = mesh.idx.length / 3;
    return;
  }
  // baked island batch (world-space): parts per prop, light ids patched in
  const parts = [];
  for (const p of J.props) {
    const def = kinds.get(p.kind);
    const key = litKey(p);
    const ctx = { island: J.island, light: 0, lamp: null };
    ctx.lamp = (x, y, z, r, type) => { if (!ctx.light) ctx.light = newLight(key || 'always'); lamps.push({ id: ctx.light, x, y, z, r: r || 8, type: type || 'paper', seed: hash01(x, z, ctx.light) }); };
    ctx.blob = (x, y, z, r, k) => blobs.push({ x, y, z, r, k: k || 0.5, h: 1.4 });
    const m = def.build(p, mk, ctx);
    if (!m) continue;
    if (!m.uv) tag(m, MAT.matte);
    retagSlot(m, 1, ctx.light); retagSlot(m, 2, 0);
    parts.push(m);
  }
  if (!parts.length) return;
  let small = true; for (const p of J.props) if (!SMALL_BAKED[p.kind]) small = false;
  api._addBaked(mk.merge(parts), small ? 1 : 9, J.island.id);
}
/** Merge the static casters of each island (instanced kinds at their transforms + baked pieces) into one shadow mesh. */
function buildShadows() {
  const mk = WB.meshkit, by = new Map();
  const put = (id, m) => { let a = by.get(id); if (!a) by.set(id, a = []); a.push(m); };
  for (const G of groupList) {
    if (!G.lod || G.dyn) continue;
    for (const it of G.inst) put(it.island, mk.transform(G.lod, mk.m4.compose([it.x, it.y, it.z], [0, it.rot, 0], it.s)));
  }
  for (const B of baked) if (B.island && B.data) put(B.island, B.data);
  for (const S of shadowBatches) S.mesh.dispose();
  shadowBatches.length = 0;
  for (const [id, list] of by) {
    const m = mk.merge(list), b = m.bounds || mk.bounds(m);
    shadowBatches.push({ id, mesh: g.mesh(m), b: [b.min[0], b.min[1], b.min[2], b.max[0], b.max[1], b.max[2]], cx: (b.min[0] + b.max[0]) / 2, cz: (b.min[2] + b.max[2]) / 2, r: Math.hypot(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2 });
  }
}
const SMALL_BAKED = { fence: 1, flags: 1, stairs: 1 };

// ------------------------------------------------------------------ per-frame
function handleEvents(frame) {
  const s = frame.sim, ev = frame.events, B = WB.props.bells;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (typeof e !== 'string') continue;
    if (e.indexOf('lit:') === 0) { ignite('flag:' + e.slice(4), frame.time, false); continue; } // [orchestrator] sim flag lamps (灯路)
    if (e.charCodeAt(0) !== 98 || e.indexOf('bell') !== 0) continue; // 'b'
    if (e.indexOf('bell:') === 0) { const id = e.slice(5); ignite(id, frame.time, true); if (B) B.ring(id, true, frame); }
    else if (e.indexOf('bell.ring:') === 0) { const id = e.slice(10); if (B) B.ring(id, false, frame); }
  }
  // state from sim.visited (reload, new game, bells rung while this module was not listening)
  const vis = s && s.visited;
  for (let bi = 0; bi < bellKeys.length; bi++) {
    const bid = bellKeys[bi], ids = bellIdLists[bi];
    const has = bid.indexOf('flag:') === 0 ? !!(s && s.lit && s.lit.has && s.lit.has(bid.slice(5))) : !!(vis && vis.has && vis.has(bid));
    let k = knownBells.get(bid);
    if (!k) { k = { lit: has, pend: 0 }; knownBells.set(bid, k); setBell(ids, has); continue; }
    if (has === k.lit) { k.pend = 0; continue; }
    if (!has) { k.lit = false; setBell(ids, false); continue; }
    if (++k.pend > 2) { k.lit = true; setBell(ids, true); }
  }
}
function setBell(ids, on) {
  for (const id of ids) { L_TARGET[id] = on ? 1 : 0; L_START[id] = -1; LEVEL[id] = on ? 1 : 0; }
  levelDirty = true;
}
/** The wave: lights of this bell ignite one after another outward from the bell over ~2.5 s. */
function ignite(bid, now, wave) {
  const ids = bellLights.get(bid);
  let k = knownBells.get(bid); if (!k) knownBells.set(bid, k = { lit: true, pend: 0 }); k.lit = true; k.pend = 0;
  if (!ids) return;
  const bell = WB.world.get('bell', bid);
  let dmax = 1;
  const dist = (id) => { let best = 1e9; for (const L of lamps) if (L.id === id) { const d = bell ? Math.hypot(L.x - bell.pos.x, L.y - bell.pos.y, L.z - bell.pos.z) : 0; if (d < best) best = d; } return best === 1e9 ? 0 : best; };
  const ds = ids.map(dist);
  for (const d of ds) if (d > dmax) dmax = d;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (L_TARGET[id] && !wave) continue;
    L_TARGET[id] = 1;
    L_START[id] = wave ? now + 0.25 + 2.25 * (ds[i] / dmax) : now;
    if (!wave) LEVEL[id] = 1;
  }
  levelDirty = true;
}
api.ignite = (bid) => ignite(bid, V ? (lastFrame ? lastFrame.time : 0) : 0, true);
function stepLevels(now) {
  for (let id = 1; id < nLights; id++) {
    const st = L_START[id];
    if (st < 0) continue;
    const u = now - st;
    if (u < 0) { if (LEVEL[id] !== 0) { LEVEL[id] = 0; levelDirty = true; } continue; }
    // catch: quick bright flare, settle to steady burn
    const v = u < 0.12 ? u / 0.12 * 1.9 : u < 0.9 ? 1 + 0.9 * Math.exp(-(u - 0.12) * 5) : 1;
    LEVEL[id] = v; levelDirty = true;
    if (u >= 0.9) { LEVEL[id] = 1; L_START[id] = -1; }
  }
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function flicker(t, ph) { return 0.87 + 0.07 * Math.sin(t * 11.3 + ph * 7.13) + 0.06 * Math.sin(t * 17.9 + ph * 3.71); }
function pushSpr(x, y, z, r, cr, cg, cb, a, kind, minPx) {
  if (nSpr >= MAXS) return;
  const o = nSpr++ * 12;
  sprData[o] = x; sprData[o + 1] = y; sprData[o + 2] = z; sprData[o + 3] = r;
  sprData[o + 4] = cr; sprData[o + 5] = cg; sprData[o + 6] = cb; sprData[o + 7] = a;
  sprData[o + 8] = kind; sprData[o + 9] = minPx;
}
function lightsAndGlows(frame) {
  const ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2], t = frame.time;
  near.n = 0;
  const maxC = 24;
  for (let i = 0; i < lamps.length; i++) {
    const L = lamps[i], lv = LEVEL[L.id];
    if (lv <= 0.001) continue;
    const dx = L.x - ex, dy = L.y - ey, dz = L.z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > 1400) continue;
    // glow sprite (small; bloom does the rest) — visible far away as a warm point
    if (frame.cullSphere(L.x, L.y, L.z, 2)) {
      const f = flicker(t, L.id + L.seed * 0.37) * lv, c = LAMP_COL[L.type] || LAMP_COL.stone;
      const paper = L.type === 'paper', big = paper ? 0.6 : 0.5, k0 = paper ? 0.6 : 1.3;
      // near: the halo of tissue (the lamp itself glows); far: a warm point that keeps the light readable
      const far = sstep(60, 260, d);
      if (far > 0.02) pushSpr(L.x, L.y, L.z, big * 0.6, c[0] * k0 * f, c[1] * k0 * f, c[2] * k0 * f, far, 1, d > 150 ? 1.6 : 0);
      if (d < 500) pushSpr(L.x, L.y, L.z, big * 3.2, c[0] * 0.13 * f, c[1] * 0.12 * f, c[2] * 0.11 * f, 1 - sstep(380, 500, d), 0, 0);
    }
    if (d > 260) continue;
    // keep the nearest maxC
    if (near.n < maxC) { near.id[near.n] = i; near.d[near.n] = d; near.n++; }
    else {
      let wi = 0; for (let k = 1; k < maxC; k++) if (near.d[k] > near.d[wi]) wi = k;
      if (d < near.d[wi]) { near.id[wi] = i; near.d[wi] = d; }
    }
  }
  for (let k = 0; k < near.n; k++) {
    const L = lamps[near.id[k]], lv = Math.min(LEVEL[L.id], 1.6), f = flicker(t, L.id + L.seed * 0.37) * lv, c = LAMP_COL[L.type] || LAMP_COL.stone;
    const I = L.type === 'paper' ? 3.0 : 3.4;
    frame.addLight(L.x, L.y, L.z, c[0] * I * f, c[1] * I * f, c[2] * I * f, L.r);
  }
}
function cullGroups(frame) {
  const ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2];
  const sd = frame.q.shadowCascades > 0 ? frame.q.shadowDist : 0, vd = frame.q.viewDist;
  const lowK = frame.q.index === 0 ? 0.6 : 1;
  for (let gi = 0; gi < groupList.length; gi++) {
    const G = groupList[gi];
    if (!G.mesh) continue;
    let n = 0, ns = 0; G.close = false;
    const B = G.box; B[0] = B[1] = B[2] = 1e9; B[3] = B[4] = B[5] = -1e9;
    for (let i = 0; i < G.inst.length; i++) {
      const it = G.inst[i], r = G.r * it.s;
      const dx = it.x - ex, dy = it.y - ey, dz = it.z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const far = Math.min(vd, G.far * it.s * lowK);
      if (d > far) continue;
      if (d < r + 1.6) G.close = true;
      if (frame.cullSphere(it.x, it.y + r * 0.5, it.z, r)) { writeInst(G.buf, n, it); n++; }
      if (d < Math.min(sd, G.r * it.s * 55) + r) {
        writeInst(G.sbuf, ns, it); ns++;
        if (it.x - r < B[0]) B[0] = it.x - r; if (it.y - r < B[1]) B[1] = it.y - r; if (it.z - r < B[2]) B[2] = it.z - r;
        if (it.x + r > B[3]) B[3] = it.x + r; if (it.y + r > B[4]) B[4] = it.y + r; if (it.z + r > B[5]) B[5] = it.z + r;
      }
    }
    G.n = n; G.ns = ns;
    G.I.update(G.buf, n); G.IS.update(G.sbuf, ns);
  }
}
function writeInst(buf, k, it) {
  const o = k * 8;
  buf[o] = it.x; buf[o + 1] = it.y; buf[o + 2] = it.z; buf[o + 3] = it.rot;
  buf[o + 4] = it.s; buf[o + 5] = it.id; buf[o + 6] = it.seed; buf[o + 7] = it.flags;
}
function collectBlobs(frame) {
  nBlob = 0;
  if (frame.q.index === 0) return;
  const ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2];
  for (let i = 0; i < blobs.length && nBlob < MAXB; i++) {
    const b = blobs[i], dx = b.x - ex, dy = b.y - ey, dz = b.z - ez;
    if (dx * dx + dy * dy + dz * dz > 220 * 220) continue;
    if (!frame.cullSphere(b.x, b.y, b.z, b.r)) continue;
    const o = nBlob++ * 8;
    blobData[o] = b.x; blobData[o + 1] = b.y; blobData[o + 2] = b.z; blobData[o + 3] = b.r;
    blobData[o + 4] = b.k; blobData[o + 5] = b.h; blobData[o + 6] = blobData[o + 7] = 0;
  }
}

let lastFrame = null;
let qLow = false;   // [look2] 7a: the low tier's prop shader (no material detail, no light through thin things)
/** cut: the variant with discard (open rails, sheets at the lens). Everything else is opaque to the GPU, which then shades each pixel once. */
function program(kind, shadow, cut) {
  const d = { INSTANCED: kind === 1, SHADOW: !!shadow, Q_LOW: qLow && !shadow, CUT: !!cut && !shadow };
  const P = g.program('props.mat', PROP_VS, PROP_FS, { defines: d });
  return P;
}
const LOD_NEAR = [-1, 10, 16, 24];   // low: the far detail only
const LOD_VFAR = [26, 60, 95, 130];  // [look2] 7a: m beyond which a bucket draws its very-far massing   // [look2] 7a: m from a bucket's sphere within which its near detail draws (low · med · high · ultra)
/** One baked batch at its detail: idx = [very far | far-only | far & near | near-only | rails]. */
function drawMain(B, qi, P) {
  const L = B.lod, dd = B.near2; P.set('uTown', L ? 1 : 0);
  if (!L) drawRange(B.mesh, 0, B.main);
  else if (dd > LOD_VFAR[qi] && L[0]) drawRange(B.mesh, 0, L[0]);
  else if (DBG.near && dd < LOD_NEAR[qi]) drawRange(B.mesh, L[0] + L[1], L[2] + L[3]);
  else drawRange(B.mesh, L[0], L[1] + L[2]);
}
function drawRange(M, first, count) {
  if (!count) return;
  const gl = g.gl; gl.bindVertexArray(M.vao);
  gl.drawElements(gl.TRIANGLES, count, M.idxType, first * (M.idxType === gl.UNSIGNED_INT ? 4 : 2));
  g.counters.draws++; g.counters.tris += count / 3;
}
const DBG = api._dbg = { baked: true, shadow: true, inst: true, spr: true, blob: true, bells: true, near: true, sort: true };   // [look2] 7a: cost toggles (tools/cost.mjs --toggle)
const touched = (P) => { if (WB.touch3d) WB.touch3d.lampUniforms(P); else P.set('uTouchOn', 0); }; // [touch]
function drawSolid(pass, shadow) {
  if (shadow && !DBG.shadow) return;
  const P0 = program(0, shadow), P1 = program(1, shadow);
  const fr = pass.frame, ex = fr.eye[0], ez = fr.eye[2];
  P0.use(); P0.tex('uLightState', lightTex); touched(P0); // [touch]
  if (shadow) {
    const sd = fr.q.shadowDist;
    for (let i = 0; i < shadowBatches.length; i++) {
      const S = shadowBatches[i], b = S.b;
      if (Math.hypot(S.cx - ex, S.cz - ez) > sd + S.r) continue;
      if (!pass.cullBox(b[0], b[1], b[2], b[3], b[4], b[5])) continue;
      S.mesh.draw();
    }
    for (let i = 0; i < baked.length; i++) {           // pieces without an island (bell stands)
      const B = baked[i];
      if (B.island || pass.cascade > B.maxCascade || !pass.cullSphere(B.cx, B.cy, B.cz, B.r)) continue;
      if (Math.hypot(B.cx - ex, B.cz - ez) > sd + B.r) continue;
      if (B.lod) drawRange(B.mesh, B.lod[0], B.lod[1] + B.lod[2]); else drawRange(B.mesh, 0, B.main);   // [look2] 7a: casters at the far detail
    }
  } else if (DBG.baked) {
    if (DBG.sort) for (let i = 0; i < baked.length; i++) {           // nearest first: what stands behind is rejected before it is shaded (insertion sort, almost sorted from the last frame)
      const B = baked[i]; B.key = Math.sqrt((B.cx - ex) ** 2 + (B.cy - fr.eye[1]) ** 2 + (B.cz - ez) ** 2) - B.r * 0.6; let j = i - 1;
      while (j >= 0 && baked[j].key > B.key) { baked[j + 1] = baked[j]; j--; } baked[j + 1] = B;
    }
    const qi = fr.q.index, ey = fr.eye[1], M = 1.6; let cuts = 0;
    for (let i = 0; i < baked.length; i++) {
      const B = baked[i]; B.near2 = -1;
      if (!pass.cullSphere(B.cx, B.cy, B.cz, B.r)) continue;
      const dx = B.cx - ex, dz = B.cz - ez; if (dx * dx + dz * dz > (fr.q.viewDist * 0.5 + B.r) ** 2) continue;
      const lo = B.b.min, hi = B.b.max; B.near2 = Math.max(0, Math.sqrt(dx * dx + (B.cy - ey) ** 2 + dz * dz) - B.r);
      B.close = ex > lo[0] - M && ex < hi[0] + M && ey > lo[1] - M && ey < hi[1] + M && ez > lo[2] - M && ez < hi[2] + M;
      if (B.close || B.cut) cuts++;
      if (!B.close) drawMain(B, qi, P0);
    }
    if (cuts) {                                            // sheets at the lens, open rails
      const Pc = program(0, false, true); Pc.use(); Pc.tex('uLightState', lightTex); touched(Pc);
      for (let i = 0; i < baked.length; i++) { const B = baked[i]; if (B.near2 < 0) continue; if (B.close) drawMain(B, qi, Pc); if (B.cut && B.near2 <= LOD_VFAR[qi]) drawRange(B.mesh, B.lod ? B.lod[0] + B.lod[1] + B.lod[2] + B.lod[3] : B.main, B.cut); }
    }
  }
  P1.use(); P1.tex('uLightState', lightTex); touched(P1); // [touch]
  if (DBG.inst) {
    let cuts = 0;
    for (let gi = 0; gi < groupList.length; gi++) {
      const G = groupList[gi];
      if (!G.mesh) continue;
      if (shadow) {
        if (!G.dyn || !G.ns || pass.cascade > G.maxCascade) continue;
        const b = G.box; if (!pass.cullBox(b[0], b[1], b[2], b[3], b[4], b[5])) continue;
        G.smesh.draw(G.ns);
      } else if (G.n) { if (G.cut || G.close) cuts++; else G.mesh.draw(G.n); }
    }
    if (cuts) { const Pc = program(1, false, true); Pc.use(); Pc.tex('uLightState', lightTex); touched(Pc); for (let gi = 0; gi < groupList.length; gi++) { const G = groupList[gi]; if (G.mesh && G.n && (G.cut || G.close)) G.mesh.draw(G.n); } }
  }
  if (DBG.bells && WB.props.bells && (!shadow || pass.cascade <= 1)) WB.props.bells.solid(shadow);
}

V.addModule({
  name: 'props', slot: 'props',
  init(gg) {
    g = gg;
    // context loss: all GL handles dead → rebuild everything from scratch
    for (const G of groupList) { G.mesh = null; G.smesh = null; }
    shadowBatches.length = 0; shadowDirty = false;
    groups.clear(); groupList.length = 0; baked.length = 0; jobs.length = 0; blobs.length = 0; lamps.length = 0;
    bellLights.clear(); bellKeys.length = 0; bellIdLists.length = 0; knownBells.clear(); nLights = 1; scanned = 0; scannedBells = 0; built = false;
    lightTex = g.texture({ w: 1024, h: MAXL / 1024, format: 'r32f', filter: 'nearest', wrap: 'clamp' });
    levelDirty = true;
    quad = QUAD;
    blobI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], MAXB);
    sprI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], MAXS);
    blobMesh = g.mesh(quad, { instances: blobI }); sprMesh = g.mesh(quad, { instances: sprI });
    g.program('props.blob', BLOB_VS, BLOB_FS); g.program('props.spr', SPR_VS, SPR_FS);
    qLow = !!V.q && V.q.index === 0; for (const k of [0, 1]) { program(k, false, false); program(k, false, true); program(k, true); }   // all built before the first picture: nothing is compiled in the middle of a flight
    if (WB.props.bells) WB.props.bells.init(g);
  },
  update(frame) {
    lastFrame = frame; qLow = frame.q.index === 0;
    if (api._dirty || WB.world.islands.length !== scanned) { api._dirty = false; scan(); }
    if (jobs.length) {
      const deadline = performance.now() + (WB.turns ? WB.turns.ms(frame) : frame.q.buildMs);
      // nearest first is not needed: kinds are shared; bake jobs are small
      while (jobs.length && performance.now() < deadline) runJob(jobs.shift());
      frame.busy(jobs.length);
    }
    if (!jobs.length && shadowDirty) { shadowDirty = false; buildShadows(); }
    handleEvents(frame);
    stepLevels(frame.time);
    if (levelDirty) { lightTex.upload(LEVEL); levelDirty = false; }
    cullGroups(frame);
    nSpr = 0;
    lightsAndGlows(frame);
    collectBlobs(frame);
    if (WB.props.bells) WB.props.bells.update(frame);
    if (nBlob) blobI.update(blobData, nBlob);
    if (nSpr) sprI.update(sprData, nSpr);
  },
  shadow(pass) { drawSolid(pass, true); },
  opaque(pass) { drawSolid(pass, false); },
  transparent(pass) {
    if (nBlob && DBG.blob) {
      g.state(ST_BLOB);
      const P = g.program('props.blob', BLOB_VS, BLOB_FS); P.use(); blobMesh.draw(nBlob);
      g.state(ST_BACK);
    }
    if (nSpr && DBG.spr) { g.state(ST_ADD); const P = g.program('props.spr', SPR_VS, SPR_FS); P.use(); sprMesh.draw(nSpr); }
    void pass;
  },
  quality() {},
  dispose() {
    for (const G of groupList) { if (G.mesh) { G.mesh.dispose(); if (G.smesh) G.smesh.dispose(); G.I.dispose(); G.IS.dispose(); } }
    for (const B of baked) B.mesh.dispose();
    for (const S of shadowBatches) S.mesh.dispose();
    if (blobMesh) { blobMesh.dispose(); sprMesh.dispose(); blobI.dispose(); sprI.dispose(); lightTex.dispose(); }
    if (WB.props.bells) WB.props.bells.dispose();
  },
});
api._ui = () => lastFrame && lastFrame.ui; // debug: photo-camera control for screenshots
api._state = () => ({ groups: groupList.map((G) => ({ key: G.key, n: G.inst.length, vis: G.n, sh: G.ns, tris: G.tris })), baked: baked.length, bakedList: () => baked.map((B) => [Math.round(B.cx), Math.round(B.cz), Math.round(B.r), B.tris, B.maxCascade, B.island || '', B.lod ? B.lod.map((x) => x / 3) : 0]), lights: nLights - 1, lamps: lamps.length, blobs: blobs.length, jobs: jobs.length, levels: LEVEL });
})(typeof globalThis !== 'undefined' ? globalThis : this);
