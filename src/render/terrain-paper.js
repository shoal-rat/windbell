/* WB.terrainPaper — the ground as a paper model (docs/api/paper.md): the fragment shader of the terrain.
   Tops are dyed sheets pasted in steps: broad lakes of the place's papers whose borders follow the contours of the land (one
   field: height / 5 m + a slow wander), each border a pale cut edge and the shade it drops; then the sheets of what lies on
   the ground — a printed one here and there, fallen leaves, rock card, sand, path, snow, paddies. Everything steep is stacked
   card: the mesh carries the boards (terrain-mesh.js), this file gives every board its paper, its pale lip, the shade under
   the one above. One function for every distance: far pieces show exactly the near colours.
   Vertex side, tiles and level of detail: src/render/terrain.js. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const G = {}; for (const k in WB.colour.GROUND) G[k] = WB.colour.glsl(WB.colour.GROUND[k]);   // [colour] src/gl/colour.js GROUND: no literal colour in this file
const FS = `
#include <lighting>
#include <fog>
#include <palette>
#include <noise>
#include <paper>
in vec3 vR; in vec3 vP; centroid in vec3 vN; in vec4 vCov; in vec4 vX; centroid in vec4 vLit; centroid in float vPad; in float vQ; in float vWet;
in vec3 vGa; in vec3 vGb; in vec3 vGc; in vec3 vGk; in vec3 vGq; in vec3 vGt;
flat in vec2 vRange; flat in vec2 vKR;
uniform vec3 uBounce;               // cloud-sea bounce light (linear)
out vec4 oColor;
vec3 gM; vec2 gL; float gT, gRed;   // the surface's inverse metric in the pixel · the key's direction on the screen · how thick a card looks (m) · 1 in the maple valley: more fallen leaves
float h1(float i, float s) { return fract(sin(i * 12.9898 + s * 78.233) * 43758.5453); }
/** Change per metre along the surface of a field with the screen derivatives d. */
float gradM(vec2 d) { return sqrt(max(gM.z * d.x * d.x - 2.0 * gM.y * d.x * d.y + gM.x * d.y * d.y, 1e-14)); }
/** Paste sheet \`col\` on \`cur\` where f > 0: f metres to its edge, fw metres a pixel covers across the edge, d the screen gradient of f. */
void paste(inout vec3 cur, inout float sh, vec3 col, float f, float fw, vec2 d, float thick) {
  float side = 0.35 + 0.65 * smoothstep(-0.4, 0.6, dot(d, gL) / max(length(d), 1e-9));
  vec3 e = wbLay(f, fw, thick, side);
  sh = mix(sh * (1.0 - 0.42 * e.z), 1.0, e.x);
  cur = mix(cur, mix(col, col * 1.08 + 0.07, e.y), e.x);
}
/** The same for any smooth field v (> 0 on the sheet). */
void lay(inout vec3 cur, inout float sh, vec3 col, float v, float thick) {
  vec2 d = vec2(dFdx(v), dFdy(v)); float g = gradM(d); paste(cur, sh, col, v / g, (abs(d.x) + abs(d.y)) * 0.75 / g, d, thick);
}
/** [near] The same with the gradient d of the bare field, taken OUTSIDE of every branch (inside one it is undefined along the border: dashed lines); v1: the field with the torn edge in it, v: without, so the shade stays smooth. */
void layD(inout vec3 cur, inout float sh, vec3 col, float v, float v1, vec2 d, float thick) {
  float g = gradM(d), fw = (abs(d.x) + abs(d.y)) * 0.75 / g, side = 0.35 + 0.65 * smoothstep(-0.4, 0.6, dot(d, gL) / max(length(d), 1e-9));
  vec3 e = wbLay(v1 / g, fw, thick, side); e.z = wbLay(v / g - 0.02, fw, thick, side).z * (1.0 - e.x);
  sh = mix(sh * (1.0 - 0.42 * e.z), 1.0, e.x); cur = mix(cur, mix(col, col * 1.08 + 0.07, e.y), e.x);
}
/** Sheet i of the contour model: the place's green, light and dark papers in turn; on steep ground some are rock card. */
vec3 sheetOf(float i, float rock, float snow) {
  float m = mod(i, 4.0), h = h1(i, 1.7);
  vec3 c = m < 0.5 ? vGa : m < 1.5 ? mix(vGa, vGb, 0.72) : m < 2.5 ? mix(vGa, vGc, gRed > 0.5 ? 0.8 : 0.42) : mix(vGb, vec3(1.0), 0.06);
  c = mix(c, mix(vGk, vGq, 0.3 * h), step(h1(i, 5.1), rock));
  return mix(c, m < 1.5 ? ${G.snow} : mix(${G.snow}, ${G.snowD}, 0.5 + 0.3 * h), snow) * (0.975 + 0.05 * h);
}
// joints between pasted pieces: distance to the joint (cell units), two hashes of the piece
vec3 pieces(vec2 q) {
  vec2 ip = floor(q), fp = fract(q), id = vec2(0.0); float f1 = 8.0, f2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j)), c = ip + o, r = o + 0.12 + 0.76 * wbHash33(vec3(c, 17.0)).xy - fp;
    float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; id = c; } else if (d < f2) f2 = d;
  }
  return vec3(sqrt(f2) - sqrt(f1), wbHash33(vec3(id + 7.3, 17.0)).xz);
}
/** The quiet print of a place: waves at home and in the south, hemp leaf in the woods, treasures in the terraces and the town, tortoise shell on snow. */
float placePrint(vec2 p) {
  return p.y > 1000.0 ? wbKikko(p / 2.4) : p.x < -400.0 && p.y < 300.0 ? wbAsanoha(p / 3.0) : p.x > 250.0 && p.y < 0.0 ? wbShippo(p / 2.6) : wbSeigaiha(p / 3.4);
}

/** What stands in a field: s its state (water · young rice · ripe gold), hf its own shade 0…1. */
vec3 fieldOf(float s, float hf) {
  return s < 0.36 ? mix(${G.tray}, ${G.w1}, 0.35 * hf) : s < 0.85 ? mix(${G.riceA}, ${G.riceB}, hf) : ${G.gold} * (0.96 + 0.07 * hf);
}

#ifndef LOW
// ---- [near] the lawn up close: what a hand did to the sheet between one contour and the next
/** At most one cut-out in each cell of a lattice, never across its border: x metres inside its edge (< 0 outside) · y, z hashes (z < 0.42: cut with pinking shears, else torn round). */
vec3 cutout(vec2 p, float cs, float s, float many) {
  vec2 c = floor(p / cs), q = p - (c + 0.5) * cs; vec3 h = wbHash33(vec3(c + s, 5.0));
  if (h.x > many) return vec3(-9.0, h.yz);
  float R = cs * (0.26 + 0.2 * h.y), a = h.z * 47.0, ca = cos(a), sa = sin(a);
  q -= (vec2(fract(h.y * 13.7), fract(h.z * 17.3)) - 0.5) * (cs * 0.96 - 2.0 * R); q = vec2(ca * q.x + sa * q.y, ca * q.y - sa * q.x);
  if (h.z < 0.42) { vec2 d = abs(q) - R * vec2(0.86, 0.36 + 0.26 * h.y); return vec3(-max(d.x, d.y) - 0.14 * wbTri((d.x > d.y ? q.y : q.x) / 0.32), h.yz); }
  float t = atan(q.y, q.x);
  return vec3(R * (0.79 + 0.11 * sin(3.0 * t + h.y * 9.0) + 0.07 * sin(5.0 * t + h.z * 23.0)) - length(q * vec2(1.0, 1.16)), h.yz);
}
/** A small printed trefoil, one a unit, rows staggered. */
float sprig(vec2 p) { vec2 q = vec2(fract(p.x + 0.5 * mod(floor(p.y), 2.0)), fract(p.y)) - 0.5; return wbInk(length(q) - 0.07 - 0.17 * abs(cos(1.5 * atan(q.x, q.y))), 0.0, p); }
/** Sheets of the roll laid side by side with a lap · mown stripes · a worn track · cut-outs one tone up or down pasted on, some with a print. white 1: snow and salt (blue greys). */
void quilt(inout vec3 alb, inout float sh, vec3 P, float fw, float cf, float cf2, float white, float flatK) {
  float k = (1.0 - smoothstep(0.16, 0.42, fw)) * flatK; if (k <= 0.002) return;
  vec3 a0 = alb; float s0 = sh;
  vec2 u = vec2(P.x * 0.951 + P.z * 0.309, P.z * 0.951 - P.x * 0.309); float row = floor(u.y / 8.6), su = u.x / 13.0 + h1(row, 4.0), col = floor(su); vec2 b = vec2(su - col, u.y / 8.6 - row) * vec2(13.0, 8.6);
  float ds = min(b.x, b.y), dn = min(13.0 - b.x, 8.6 - b.y), fib = wbSheet(P.xz * 0.5).x - 0.5;
  alb *= 0.965 + 0.07 * h1(row * 7.0 + col, 6.0);
  float mow = clamp((cf - 0.62) / max(fw * 0.12, 0.01), 0.0, 1.0) * (1.0 - white);   // a lawn somebody mows: stripes two paces wide
  alb *= 1.0 + 0.075 * mow * (clamp((wbTri(u.y / 3.6) - 0.5) * 1.8 / max(fw * 1.4, 0.02) + 0.5, 0.0, 1.0) - 0.5);
  alb = mix(alb, alb * 1.08 + 0.05, (1.0 - smoothstep(0.028, 0.045, ds)) * (1.0 - smoothstep(0.014, 0.032, fw)) * 0.8); sh *= 1.0 - 0.24 * exp(-dn / 0.13) * (1.0 - smoothstep(0.03, 0.08, fw));   // gone before they are thinner than a pixel
  if (white < 0.5) {                                                                   // the track feet have worn: a thin paler sheet, torn
    float v = wbCutField(P.zx * 0.36 + 71.0); vec2 d = vec2(dFdx(v), dFdy(v)); float f = min(0.58 + 0.12 * cf2 - abs(v) / max(gradM(d), 0.02), (cf + 0.5 - 9.0 * mow) * 5.0) + fib * 0.34;
    paste(alb, sh, mix(mix(alb, vGb, 0.5), ${G.trod}, 0.68 - 0.25 * wbNight()), f, fw, v > 0.0 ? -d : d, 0.035);
  }
  for (int i = 0; i < 3; i++) {
    if (i == 2 && (fw > 0.05 || white > 0.5)) break;                                   // [ground] the third lattice is for the first steps before her feet
    vec2 pl = i == 0 ? P.xz : i == 1 ? u : vec2(P.x * 0.53 - P.z * 0.848, P.x * 0.848 + P.z * 0.53); vec3 pr = i == 0 ? vec3(8.2, 3.0, 0.66) : i == 1 ? vec3(5.3, 61.0, 0.5) : vec3(2.7, 23.0, 0.66);
    vec3 q = cutout(pl, pr.x, pr.y, pr.z); if (q.x < -0.85) continue;   // beyond its shade · one call in the loop: a choice between calls runs them all · straw by night keeps the green of the lawn: under the moon it looked like slabs of stone
    vec3 a1 = alb; float s1 = sh, hq = fract(q.y * 5.7);
    bool clo = i == 2 && hq > 0.8;                    // a clearing of clover in flower: pale, printed all over
    vec3 t = white < 0.5 && hq < (i == 0 ? 0.24 : 0.48) ? mix(alb, ${G.trod}, (0.66 + 0.2 * hq) * (1.0 - 0.66 * wbNight())) : clo ? mix(vGb, ${G.crest}, 0.42) : q.y < 0.5 ? alb * vec3(1.27, 1.19, 1.06) + 0.006 : alb * mix(vec3(0.66, 0.84, 0.90), vec3(0.84, 0.66, 0.58), gRed);
    t = mix(t, mix(${G.snowD}, ${G.ice}, 0.25 + 0.4 * q.y), white * (q.y < 0.5 ? 0.45 : 0.8));
    if ((clo || fract(q.y * 7.3) > 0.55) && fw < 0.12 && q.x > -0.2) { float ink; if (q.z < 0.42 || i == 2) ink = sprig(u / (i == 2 ? 0.34 : 0.72)); else ink = placePrint(P.xz * 1.6); t = wbPrint(t, ink, clo ? -0.24 : q.y < 0.5 ? -0.09 : 0.13); }
    paste(alb, sh, t, q.x + (q.z < 0.42 ? 0.0 : fib * 0.22), fw, vec2(dFdx(q.x), dFdy(q.x)), i == 2 ? 0.03 : 0.045);
    if (i == 2) { float k2 = 1.0 - smoothstep(0.03, 0.05, fw); alb = mix(a1, alb, k2); sh = mix(s1, sh, k2); }
  }
  alb = mix(a0, alb, k); sh = mix(s0, sh, k);
}
#endif

#ifdef BANK                                                                            // [ground] only in the programs that draw near paddies: a long function costs every pixel its registers
/** [ground] The wall between two fields, close by: three skirts of cut turf hang from the sill over boards of earth, the foot is dry stone in stretches,
    roots come out between them, ferns sit in the joints, and where the field above spills it leaves a stain and a thin strip of water.
    h 0 the foot … 1 the sill · k the step · y in metres above the foot, t below the sill, x along the wall (it turns in twelve directions). */
vec3 bank(vec3 P, vec3 N, float h, float k, float fw, vec3 turf, vec3 ris, inout float sh) {
  float H = P.x < 713.0 ? 1.1 : 2.4, a = floor(atan(N.z, N.x) * 1.9098593 + 0.5), y = h * H, t = H - y, sd = mod(k * 7.0 + a * 3.0, 97.0);
  float x = dot(P.xz, vec2(-sin(a * 0.5235988), cos(a * 0.5235988))); vec2 dt = vec2(dFdx(t), dFdy(t));
  float B = 0.23 * H, s = y / B + 0.13 * sin(x * 0.41 + sd) + 0.06 * sin(x * 1.3 + sd * 2.0), b = floor(s), yy = (s - b) * B, e = h1(b + sd, 3.0), w = max(0.035, fw * 1.4);
  vec3 c = e < 0.34 ? mix(ris, ${G.bank}, 0.6) : e < 0.68 ? ris : mix(ris, ${G.card}, 0.45);
  c = mix(c, c * 1.1 + 0.07, 1.0 - smoothstep(w * 0.7, w, yy)); sh *= 1.0 - 0.4 * exp(-(B - yy) / 0.09);
  float n = sin(x * 0.19 + sd) + 0.7 * sin(x * 0.071 + sd * 1.7) + 0.35;
  if (n > 0.0 && y < 0.62 * H) {                                                       // dry stone
    vec3 q = pieces(vec2(x / 0.62 + sd, y / 0.4 + 0.2)); float f = min((q.x - 0.15) * 0.22, min((0.27 + 0.10 * sin(x * 0.9 + sd)) * H + 0.22 * q.y - y, n * 0.9 - 0.2 * q.z - 1.1 * y / H));   // a stretch begins with its lowest stones: none hangs in the earth
    paste(c, sh, mix(mix(vGk, ${G.paveB}, 0.6), mix(${G.earth}, vGk, 0.45), 0.55 * q.y) * (0.93 + 0.13 * q.z), f, fw, vec2(dFdx(f), dFdy(f)), 0.035);
  }
  { float u = x / 3.9 + h1(sd, 5.0) * 7.0, i = floor(u), g = h1(i + sd, 8.0), g2 = fract(g * 17.0), dx = (u - i - 0.5 - 0.5 * (g2 - 0.5)) * 3.9, L = (0.5 + 0.35 * g2) * H;   // where the field above spills
    if (g > 0.42) { float f = min((0.17 + 0.2 * g2) * (1.0 - 0.5 * t / L) + 0.03 * sin(t * 6.0 + g * 40.0) - abs(dx), L - t); c *= mix(vec3(1.0), vec3(0.67, 0.78, 0.82), clamp(0.5 + f / max(fw * 1.4, 1e-3), 0.0, 1.0));
      if (g > 0.74) { float v = 0.055 + 0.012 * sin(t * 5.0) - abs(dx - 0.035 * sin(t * 2.6 + g * 30.0)); paste(c, sh, mix(${G.w0}, ${G.crest}, 0.35), v, fw, vec2(dFdx(v), dFdy(v)), 0.014); } } }
  c *= mix(vec3(0.76, 0.84, 0.88), vec3(1.0), clamp((y - 0.09 - 0.025 * sin(x * 2.3 + sd)) / max(fw * 1.4, 1e-3) + 0.5, 0.0, 1.0));   // the foot stands wet
  if (fw < 0.03) {                                                                     // roots
    float u = x / 0.47 + sd, i = floor(u), g = h1(i, 2.0); if (g > 0.48) { float g2 = fract(g * 23.0), dx = (u - i - 0.5) * 0.47 + 0.04 * sin(t * 6.0 + g * 30.0), L = (0.56 + 0.3 * g2) * H, f = min(0.026 * (1.25 - t / L), L - t) - abs(dx), k1 = 1.0 - smoothstep(0.018, 0.03, fw);
      c *= 1.0 - 0.22 * k1 * exp(-max(-f, 0.0) / 0.03) * step(f, 0.0); c = mix(c, mix(${G.trod}, ${G.bank}, 0.4 * g2), clamp(0.5 + f / max(fw * 1.3, 1e-3), 0.0, 1.0) * k1); } }
  if (fw < 0.06) {                                                                     // ferns: seven feathered blades from one joint
    float u = x / 1.8 + h1(sd, 9.0) * 5.0, i = floor(u), g = h1(i + sd, 12.0), g2 = fract(g * 31.0); if (g > 0.4) {
      vec2 p = vec2((u - i - 0.5) * 1.8 + 0.5 * (g2 - 0.5), y - (0.16 + 0.2 * g2) * H); float R = 0.44 + 0.24 * g2, rr = length(p), an = atan(p.x, p.y) / 0.44, ti = clamp(floor(an + 0.5), -3.0, 3.0), Rb = R * (1.0 - 0.055 * ti * ti), q = clamp(rr / Rb, 0.0, 1.0);
      float f = min(0.05 * sin(3.1416 * pow(q, 0.72)) * (0.5 + 0.5 * wbTri(rr / 0.062)) + 0.006 - rr * abs(an - ti) * 0.44, Rb - rr);
      paste(c, sh, (g2 < 0.5 ? mix(vGc, vGa, 0.35) : mix(turf, vGb, 0.4)) * (0.94 + 0.1 * fract(ti * 0.37 + 0.5)), f, fw, vec2(dFdx(f), dFdy(f)), 0.011);
    } }
  for (int j = 2; j >= 0; j--) {                                                       // the turf, cut into tongues: the lowest skirt is the darkest
    float J = float(j), u = x / (0.36 - 0.05 * J) + 17.0 * h1(sd, J), i = floor(u), g = h1(i + sd, 20.0 + J), ft = fract(u), f = (0.13 + 0.145 * J) * H + 0.045 * H * sin(x * (0.55 + 0.2 * J) + sd + J * 2.0) + (0.05 + 0.08 * g) * H * wbTri(u) - t;
    if (f < -0.5) continue;
    vec3 c1 = (j == 0 ? mix(turf, vGb, 0.45) : j == 1 ? turf : mix(turf, vGc, 0.6)) * (0.965 + 0.07 * fract(g * 13.0));
    c1 *= 1.0 - 0.13 * (1.0 - smoothstep(0.006, 0.006 + max(fw, 0.008), min(ft, 1.0 - ft) * 0.3)) * (1.0 - smoothstep(0.18, 0.4, f)) * (1.0 - smoothstep(0.02, 0.06, fw));   // slits between the tongues
    paste(c, sh, c1, f * 0.6, fw, -dt, 0.03);
  }
  return c;
}
#endif

/** The walkable ground. [ground] The uppermost sheet is asked for first: where it covers a pixel and its neighbours whole, nothing below it is computed. */
vec3 ground(vec3 P, vec3 Nm, float dist, float fw, inout float sh) {
  float outc = vCov.r, pathW = vCov.g, rimM = vCov.b, snowW = vCov.a, sandW = vX.x, trodW = vX.y, padK = vPad, ice = 0.0, salt = 0.0;
  float cf = wbCutField(P.xz), cf2 = wbCutField(P.zx * 2.3 + 41.0), wob = cf2 * 0.045, snow = smoothstep(0.3, 0.6, snowW + wob);
  vec2 dTr = vec2(dFdx(trodW), dFdy(trodW)), dLi = vec2(dFdx(vX.w), dFdy(vX.w)), dOu = vec2(dFdx(outc), dFdy(outc)), dSa = vec2(dFdx(sandW), dFdy(sandW)), dWe = -vec2(dFdx(vWet), dFdy(vWet)), dPa = vec2(dFdx(pathW), dFdy(pathW));
#ifdef EAST_MIRROR
  { vec2 d = P.xz - EAST_MIRROR.xy; if (dot(d, d) < EAST_MIRROR.z * EAST_MIRROR.z && P.y < EAST_MIRROR.w + 4.0) salt = 1.0 - smoothstep(EAST_MIRROR.w + 0.3, EAST_MIRROR.w + 2.2, P.y); }
#endif
#ifdef EAST_FROST
  { float rr = length(P.xz - EAST_FROST.xy); ice = (1.0 - smoothstep(EAST_FROST.z - 2.0, EAST_FROST.z + 1.0, rr)) * smoothstep(EAST_FROST_L - 2.5, EAST_FROST_L - 0.3, rr) * (1.0 - smoothstep(0.22, 0.5, abs(P.y - EAST_FROST.w - 0.08))); }
#endif
  bool floorF = max(ice, salt) > 0.999, padF = padK > 0.998, pathF = pathW - 2.0 * (abs(dPa.x) + abs(dPa.y)) > 0.66, sandF = sandW - 2.0 * (abs(dSa.x) + abs(dSa.y)) > 0.86;
  vec3 alb = vGa;
  if (!(floorF || padF || pathF || sandF)) {
  float rise = sqrt(max(1.0 - Nm.y * Nm.y, 0.0)) / max(Nm.y, 0.05), rock = smoothstep(0.42, 1.1, rise) * 0.5 * (1.0 - padK);
  // ---- contour sheets: one border every 5 m of height, more or less; on flat land every 20 m or so
  float F = P.y / 5.0 + 0.38 * cf + 0.035 * cf2, i = floor(F), lf = F - i; vec2 dF = vec2(dFdx(F), dFdy(F));
  float g = gradM(dF), pw = abs(dF.x) + abs(dF.y), far = smoothstep(0.22, 0.6, pw), fF = pw * 0.75 / g;
  alb = mix(vGa, vGb, 0.2);
  if (far < 0.999) {
    vec3 c = sheetOf(i, rock, snow);
    float f0 = lf / g, f1 = (1.0 - lf) / g; vec3 e0 = wbLay(f0, fF, gT, 1.0), e1 = wbLay(-f1, fF, gT, 0.35 + 0.65 * smoothstep(-0.4, 0.6, dot(dF, gL) / max(length(dF), 1e-9)));
    c = mix(c, c * 1.08 + 0.07, e0.y);
    if (e0.x < 0.998) c = mix(sheetOf(i - 1.0, rock, snow), c, e0.x);
    if (e1.x > 0.002) c = mix(c, sheetOf(i + 1.0, rock, snow), e1.x);
    sh *= 1.0 - 0.42 * e1.z;
    alb = mix(c, mix(alb, mix(vGk, vGq, 0.15), rock), far);
  } else alb = mix(alb, mix(vGk, vGq, 0.15), rock);
#ifndef LOW
  // ---- here and there one printed sheet
  if (fw < 0.36) {                                                                      // wider than the branch inside it: there the derivatives are sound
  float pf = wbCutField(P.xz * 0.62 + 113.0) - 1.28; vec2 dPf = vec2(dFdx(pf), dFdy(pf));
  if (fw < 0.3 && rise < 0.35 && pf > -0.3) layD(alb, sh, wbPrint(mix(mix(alb, vGb, 0.5), ${G.snow}, snow), placePrint(P.xz), -0.075), pf, pf, dPf, 0.05);
  }
#endif
#ifndef LOW
  if (padK < 0.5 && rock < 0.45) quilt(alb, sh, P, fw, cf, cf2, snow, (1.0 - smoothstep(0.45, 0.8, rise)) * (1.0 - padK * 2.0));   // [near]
#endif
  // ---- what lies on the ground, each a sheet of its own
  if (trodW > 0.03) layD(alb, sh, mix(vGb, ${G.trod}, 0.72), trodW - 0.52, trodW - 0.52 + wob, dTr, 0.05);
  if (vX.w > 0.03) { float v = vX.w - 0.42 + 0.14 * gRed - 0.75 * smoothstep(70.0, 150.0, dist); layD(alb, sh, mix(vLit.rgb / max(vLit.a, 1e-3), vGa, 0.12), v, v + wob, dLi, 0.05); }
  if (outc > 0.03) layD(alb, sh, mix(vGk, vGq, 0.25 * h1(floor(P.x / 9.0) + 7.0 * floor(P.z / 9.0), 2.2)), outc - 0.5, outc - 0.5 + wob, dOu, 0.09);
  alb = clamp(alb, 0.0, 2.0); sh = clamp(sh, 0.0, 1.0);
  }                                                                                    // [ground] end of what a path, a beach, a field or the salt may hide
  if (sandW > 0.02 && !(floorF || padF || pathF)) {                                                                  // torn, not cut: white fibres along two edges
    float tw = (wbSheet(P.xz * 0.35).x - 0.5) * 0.16;
    float cs = 0.88 * step(1000.0, P.z);   // [near] frost and moon: silver sand
    layD(alb, sh, mix(${G.sandD}, ${G.snowD}, cs), sandW - 0.32 + wob, sandW - 0.32 + wob + tw, dSa, 0.09); layD(alb, sh, mix(${G.sand}, ${G.iceStrip}, cs), sandW - 0.56 + wob, sandW - 0.56 + wob + tw * 1.6, dSa, 0.13);
  }
#ifndef LOW
  if (vWet < 0.8 && padK < 0.5 && !(floorF || pathF)) {                                                       // [near] the beach goes down to the water in steps: damp, wet, and the bed (vWet: metres above the pool)
    float tw = (wbSheet(P.xz * 0.35).x - 0.5) * 0.16 + 0.03 * cf2, cold = max(snow, step(1000.0, P.z));
    layD(alb, sh, mix(${G.sandW1}, ${G.snowD}, cold), min(0.15 - vWet, sandW - 0.5), min(0.15 - vWet + tw, sandW - 0.5), dWe, 0.07); layD(alb, sh, mix(${G.sandW2}, mix(${G.saltWet}, ${G.snowD}, 0.55), cold), min(0.055 - vWet, sandW - 0.5), min(0.055 - vWet + tw * 0.5, sandW - 0.5), dWe, 0.06);
  }
#endif
  // ---- the path: a pale strip with cut-out paving pasted on it; planks in the terraces, crushed white by the salt lake, cards laid on snow
  if (pathW > 0.02 && !(floorF || padF)) {
    float f = pathW - 0.42 + wob * 0.6; bool plank = P.x > 500.0 && P.z < -380.0 && P.z > -1300.0, white = P.x > 1100.0 && P.z > 80.0, cold = snow > 0.5;
    vec3 base = cold ? ${G.snowD} : plank ? mix(${G.riser}, ${G.pathBase}, 0.45) : white ? ${G.saltWet} * 0.5 + 0.4 : mix(vGk, ${G.pathBase}, 0.65);
    layD(alb, sh, base, pathW - 0.42, f, dPa, 0.05);
    if (f > -0.1 && fw < 0.25) {
      float ff; vec3 pc;
      if (plank) {                                                                    // boards 0.44 m wide, 2.6–4 m long
        float row = floor(P.z / 0.44), L = 2.6 + 1.4 * h1(row, 3.0), u = P.x / L + h1(row, 8.0) * 5.0, zz = fract(P.z / 0.44), uu = fract(u), id = row * 17.0 + floor(u);
        ff = min(min(zz, 1.0 - zz) * 0.44 - 0.022, min(uu, 1.0 - uu) * L - 0.03); pc = mix(${G.plankA}, ${G.plankB}, h1(id, 1.0) * 0.75) * (0.97 + 0.05 * h1(id, 6.0));
      } else {
        float cs = white ? 0.55 : cold ? 1.7 : 1.25; vec3 s = pieces(P.xz / cs);
        ff = (s.x - (cold ? 0.2 : white ? 0.05 : 0.09)) * 0.5 * cs; pc = white ? mix(${G.salt}, ${G.w0}, 0.35 * s.y) : mix(${G.paveA}, mix(vGk, ${G.paveB}, 0.7), s.y) * (0.95 + 0.07 * s.z);
      }
      ff = min(ff, (pathW - 0.5) * 2.2); vec2 d = vec2(dFdx(ff), dFdy(ff));
      paste(alb, sh, mix(base, pc, 1.0 - smoothstep(0.1, 0.25, fw)), ff, fw, d, 0.03);
    } else alb = mix(alb, cold ? ${G.snowD} : plank ? ${G.plankA} : ${G.paveB}, smoothstep(-0.02, 0.02, f) * 0.85);
  }
  // ---- paddies: every field one flat sheet — mirror aqua with a paler ripple, young rice or ripe gold — a pale bund, an earth-red riser.
  // Far away the lines go and four or five steps share a paper: broad bands, nothing to shimmer
  if (padK > 0.02 && !floorF) {
    float k = floor(vQ), r = vQ - k; vec2 dq = vec2(dFdx(vQ), dFdy(vQ)); float gq = gradM(dq), tw = 1.0 / gq, pq = abs(dq.x) + abs(dq.y), fq = pq * 0.75 / gq;
    float np = 1.0 / max(pq, 1e-5), all = smoothstep(15.0, 30.0, np), third = smoothstep(4.5, 9.0, np);   // [near] far off only every third step is drawn: wider steps, no weave of lines
    float line = third, lr = max(all, step(mod(k + 0.5, 3.0), 1.0)), lb = max(all, step(mod(k - 0.5, 3.0), 1.0)), some = smoothstep(1.2, 3.5, 1.0 / max(pq, 1e-5)), wide = smoothstep(0.3, 1.0, 1.0 / max(pq * 0.22, 1e-5));
    float u = P.x * 0.86 + P.z * 0.52 + 8.0 * sin(P.z * 0.023 + P.x * 0.011), W = 21.0 + 24.0 * h1(k, 3.0), o = 9.0 * h1(k, 4.0), uw = u / W + o, m = floor(uw), eu = uw - m, uc = (m + 0.5 - o) * W;   // uc: the middle of the field — all of it takes one state
    float grp = floor((k + 1.6 * sin(uc * 0.017)) / 4.6), cell = floor(uc / 88.0 + 5.0 * h1(grp, 2.0)), st = h1(grp * 3.0 + cell * 17.0, 7.0), hf = h1(k * 5.0 + m * 31.0, 9.0);
    float s = st + (hf - 0.5) * 0.42, s2 = 1.0;                                         // near: every field its own · far: the state of its group (two colours blended, never a state that changes inside a field)
    vec3 c = mix(fieldOf(st, 0.5), fieldOf(s, hf), some);
    c = mix(mix(fieldOf(0.5, 0.5), fieldOf(0.0, 0.5), 0.35), c, wide);
    if (s < 0.36 && line > 0.0) {                                                    // one paler ripple cut into the water, its own shape in every field
      float rp = r - 0.47 - 0.13 * sin(u * 0.21 + hf * 6.0), rd = abs(rp) * tw - 0.16;
      c = mix(c, ${G.trayL}, (1.0 - smoothstep(-0.6 * fq, 0.6 * fq, rd)) * line * 0.8);
    }
    vec3 bund = mix(${G.bund}, vGb, 0.4), ris = ${G.riser};
    float across = (0.26 - min(eu, 1.0 - eu) * W);                                    // a bund across the tread between two fields
    vec3 cn = c; float cr = clamp(0.5 + across / max(fw * 1.4, 1e-3), 0.0, 1.0); cn = mix(cn, bund, cr);
    vec3 c0 = cn; paste(cn, s2, bund, (PADDY_LIP - r) * tw, fq, -dq, 0.05); cn = mix(c0, cn, lb); s2 = mix(1.0, s2, lb);
    float wallT = (r - 1.0 + PADDY_WALL) * tw;                                        // the riser: earth card under a pale lip
    vec3 turf = st < 0.4 ? vGa : st < 0.75 ? mix(vGa, vGb, 0.4) : mix(vGb, ${G.gold}, 0.3);   // broad bands again: four or five steps share a turf
    ris = mix(ris, turf, smoothstep(0.34, 0.38, (r - 1.0) / PADDY_WALL + 1.0 + 0.12 * wbTri(u * 0.7)));   // a fringe of turf hangs over its upper half
    ris = mix(mix(ris, bund, 0.45), ris, smoothstep(12.0, 40.0, np));                 // [near] and paler
    float shW = 1.0;
#ifdef BANK
    if (fw < 0.12 && wallT > -2.0 * fq) { float kb = 1.0 - smoothstep(0.06, 0.12, fw); vec3 b = bank(P, Nm, clamp((r - 1.0) / PADDY_WALL + 1.0, 0.0, 1.0), k, fw, turf, ${G.riser}, shW); ris = mix(ris, b, kb); shW = mix(1.0, shW, kb); }   // [ground] close by it has a make of its own
#endif
    cn = mix(cn, ris, clamp(0.5 + wallT / max(fq * 1.4, 1e-3), 0.0, 1.0) * lr);
    s2 *= 1.0 - 0.35 * lr * exp(-max(-wallT, 0.0) / 0.5) * step(wallT, 0.0); if (wallT > 0.0) s2 = min(s2, shW);
    c = mix(mix(c, mix(bund, mix(turf, ris, 0.3), 0.6), 0.2 * some), cn, line);
    float lowSun = (1.0 - smoothstep(0.04, 0.3, uSky[0].w)) * smoothstep(-0.06, 0.02, uSky[0].w); c = mix(c, c * 1.4 + vec3(0.07, 0.10, 0.03), 0.85 * lowSun * step(0.36, st));   // [near] young leaves are light at dawn
    alb = mix(alb, c, padK); sh = mix(sh, mix(1.0, s2, line), padK);
  }
#ifdef EAST_MIRROR
  if (salt > 0.001) { // 镜原: the salt is white card with a tortoise-shell print
      alb = mix(alb, wbPrint(${G.salt}, fw < 0.6 ? wbKikko(P.xz / 2.6) : 0.0, -0.07), salt); sh = mix(sh, 1.0, salt);
#ifndef LOW
      if (salt > 0.9) quilt(alb, sh, P, fw, cf, cf2, 1.0, 0.8);   // [near]
#endif
  }
#endif
#ifdef EAST_FROST
  if (ice > 0.001) { // 霜晶原: the frozen shelf — layered tracing paper: pale aqua over white, straight cut cracks, long white cards
      vec2 ew = EAST_WIND, pr = vec2(dot(P.xz, vec2(-ew.y, ew.x)), dot(P.xz, ew));
      vec3 c = mix(${G.w0}, ${G.ice}, 0.45); float s2 = 1.0;
      lay(c, s2, ${G.w0}, cf + 0.5, 0.05);
      lay(c, s2, ${G.iceStrip}, wbCutField(vec2(pr.x * 1.3, pr.y * 0.35)) - 0.5, 0.07);
      if (fw < 0.4) { vec3 cr = pieces(pr / vec2(9.0, 14.0)); float w = max(0.05, fw * 0.8); c = mix(c, ${G.crest}, (1.0 - smoothstep(w * 0.6, w, cr.x * 5.0)) * 0.9); }
#ifndef LOW
      quilt(c, s2, P, fw, cf, cf2, 1.0, 1.0);   // [near]
#endif
      alb = mix(alb, c, ice); sh = mix(sh, s2, ice);
  }
#endif
  // ---- the rim: the sheet's own pale cut edge
  float rw = max(0.3, fw * 1.6);
  return mix(alb, alb * 1.05 + 0.10, (1.0 - smoothstep(rw * 0.7, rw, rimM)) * (1.0 - smoothstep(3.0, 9.0, fw)));
}

/** Stacked card: which paper this board is, its pale lip, the shade of the one above, now and then the wave inside it. */
vec3 card(vec3 P, vec3 N, float dist, float fw, inout float sh) {
  float T = max(vCov.r, 0.05), id = floor(vCov.g), y = vCov.g - id, over = vCov.b; int mat = int(vCov.a + 0.5);
  float a = h1(id, 3.7), b = h1(id, 9.1), ym = fwidth(vCov.g) * T, px = T / max(ym, 1e-4);
  vec3 k = mix(vGk, ${G.card}, 0.45 * smoothstep(0.02, 0.2, vGk.r - vGk.b)), pale = mix(k, vec3(1.0), 0.42), c = a < 0.7 ? mix(k, vGq, 0.14 * a) : mix(k, vGq, 0.46); bool tea = false;
  if (b < 0.16) c = pale;
  if (vKR.x < 1.5 && vKR.y > 0.5 && b > 0.42) {                                                        // steep ground: the place's own sheets step up into the rock
    c = a < 0.4 ? vGa : a < 0.7 ? mix(vGa, vGc, 0.42) : mix(vGa, vGb, 0.55);
    tea = a < 0.55 && P.x > 500.0 && P.z < -380.0 && P.z > -1300.0; if (tea) c = mix(${G.tea}, vGa, 0.18);   // rows of tea above the paddies
  }
  if (abs(N.y) > 0.5) {                                                                 // a ledge: the board's own face, or the place's sheet pasted on it
    if (N.y > 0.0) c = mat == 1 ? (tea ? mix(c, vGa, 0.4) : a < 0.5 ? vGa : mix(vGa, vGb, 0.6)) : mat == 2 ? ${G.snow} : mix(c, pale, 0.45);
    if (vKR.x > 1.5) c = mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * (vKR.y < 0.5 ? vec3(0.66, 0.66, 1.22) : vec3(0.34, 0.84, 0.94)), 0.7 * wbNight());   // [near] seen from below, by night: indigo; [ground] or petrol, by island
    return c;
  }
  if (mat == 3) return mix(vGb, vec3(1.0), 0.4);                                        // the cut rim of the top sheet
  c = mix(mix(k, vGq, 0.18), c, smoothstep(1.0, 4.0, px));
  float yt = (1.0 - y) * T, yb = y * T, n = 2.0 + floor(3.0 * b), ply = floor(y * n + 0.35 * sin(floor(y * n) * 2.1 + id));
#ifndef LOW
  c *= 1.0 + 0.035 * (h1(ply + id * 7.0, 4.4) - 0.5) * 2.0 * smoothstep(20.0, 60.0, px);  // a board is glued from two to four plies
  if (dist < 14.0 && a > 0.45 && a < 0.8) {                                              // corrugated: tone on tone, only close by
    float ha = floor(atan(N.z, N.x) * 2.54648 + 0.5) * 0.392699, wx = dot(P.xz, vec2(-sin(ha), cos(ha)));
    c *= mix(1.0, wbFlute(wx, fract(yb / 0.34), 0.3, fw), 0.3 * (1.0 - smoothstep(7.0, 13.0, dist)));
  }
#endif
  if (tea && px > 12.0) {                                                                // clipped hedges: a light scalloped cap along the top of the board
    float ha = floor(atan(N.z, N.x) * 2.54648 + 0.5) * 0.392699, wx = dot(P.xz, vec2(-sin(ha), cos(ha))), cap = (0.34 + 0.2 * abs(sin(wx * 2.1))) * T;
    c = mix(c, mix(c, vGb, 0.5), clamp(0.5 + (cap - yt) / max(ym * 1.4, 1e-3), 0.0, 1.0) * smoothstep(12.0, 24.0, px));
  }
  float w = max(0.11, ym * 1.4), lip = (1.0 - smoothstep(w * 0.7, w, yt)) * (1.0 - over) * smoothstep(3.0, 8.0, px);
  if (vKR.x > 1.5) {                                                                    // [near] the underside: boards in three tones, darker the deeper they hang; the lip of each catches the sky
    float nt = wbNight(), h = h1(id, 2.6), tone = (h < 0.34 ? 0.58 : h < 0.7 ? 0.9 : 1.42) * mix(0.82, 1.06, clamp(vX.z * 1.3 - 0.3, 0.0, 1.0));
    c *= mix(vec3(1.0), mix(vec3(tone * 0.84, tone * 0.88, tone * 1.16), vec3(tone * 0.95, tone * 0.97, tone * 1.08), step(1.0, tone)), mix(0.35, 0.95, nt)); lip *= 1.0 + 1.6 * nt;
    c = mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * (vKR.y < 0.5 ? h < 0.34 ? vec3(0.78, 0.80, 1.5) : h < 0.7 ? vec3(1.02, 0.86, 1.42) : vec3(0.86, 0.98, 1.34) : h < 0.34 ? vec3(0.30, 1.00, 1.12) : h < 0.7 ? vec3(0.40, 1.14, 0.98) : vec3(0.66, 1.08, 1.10)), mix(0.6, 0.86, step(0.5, vKR.y)) * nt);   // by night indigo, violet and slate card, no brown grey · [ground] every other island in petrol and teal
  }
  c = mix(c, c * 1.08 + 0.10, lip);
  sh *= 1.0 - 0.42 * over * exp(-yt / (0.35 + 0.09 * T));
  return c;
}

void main() {
#ifdef FADE                                                                            // [ground] only pieces in a cross-fade are dithered: a program with a discard is shaded even where trees, houses and people stand before it
  if (vRange.x > 0.002 || vRange.y < 0.998) {
    float bn = texelFetch(uBlueNoise, ivec2(gl_FragCoord.xy) & 63, 0).r * 0.996;     // always < 1: the value 1.0 fell through every level (white pinholes in each cross-fade)
    if (bn < vRange.x || bn >= vRange.y) discard;
  }
#endif
#ifdef SHADOW
  oColor = vec4(0.0);
#else
  vec3 P = vP;
#ifdef EAST_MIRROR
  { // [ground] what the film of water covers whole (water-mirror.js, the same test) needs no paper: a flat white (not toward the horizon: there the film leaves some of it bare)
    vec2 fy = vec2(fwidth(P.y), length(fwidth(P.xz))); vec3 v = P - uCamPos.xyz; float up = uCamPos.y - EAST_MIRROR.w;
    if (vKR.x < 0.5 && P.y + 2.0 * fy.x < EAST_MIRROR.w - 0.006 && P.y - 2.0 * fy.x > EAST_MIRROR.w - 0.45 && up > 0.05 && -v.y > 0.06 * length(v)) {
      vec2 m = uCamPos.xz + v.xz * (up / max(-v.y, 1e-3)) - EAST_MIRROR.xy, q = P.xz - EAST_MIRROR.xy; float r = EAST_MIRROR.z - 0.5 - 2.0 * fy.y;
      if (r > 0.0 && dot(m, m) < r * r && dot(q, q) < r * r) { oColor = vec4(${G.salt} * (wbWhite() * 0.7), 1.0); return; }
    }
  }
#endif
  float nl2 = dot(vN, vN);                                                            // [orch] 6d: a zero (or invalid) normal must not become NaN
  vec3 Nm = (nl2 > 1e-10 ? vN * inversesqrt(nl2) : vec3(0.0, 1.0, 0.0)) * (gl_FrontFacing ? 1.0 : -1.0);
  float dist = length(uCamPos.xyz - P), fw = max(length(fwidth(P)) * 0.7071, 1e-4);
  vec3 rx = dFdx(vR), ry = dFdy(vR); gM = vec3(dot(rx, rx), dot(rx, ry), dot(ry, ry)); gM /= max(gM.x * gM.z - gM.y * gM.y, 1e-12);
  gL = (mat3(uView) * uKeyDir.xyz).xy; gL /= max(length(gL), 1e-3); gT = clamp(dist * 0.0012, 0.055, 0.5);
  gRed = step(length(P.xz - vec2(-520.0, -1250.0)), 400.0);
  float sh = 1.0, ao = vX.z; vec3 alb, N = Nm; bool ledge = false;
  if (vKR.x < 0.5) {
    N = wbFacet(vR, Nm);                                                              // one normal per facet; near by, the folds are drawn a little deeper than they are
    N = normalize(N * vec3(1.0, 0.0, 1.0) * mix(1.9, 1.0, smoothstep(40.0, 160.0, dist)) + vec3(0.0, N.y, 0.0));
    alb = ground(P, Nm, dist, fw, sh);
    alb *= 1.0 + mix(0.045, 0.012, smoothstep(50.0, 260.0, dist)) * sin(dot(N, vec3(97.0, 41.0, 73.0)));   // every facet a shade of its own
  } else {
    if (abs(N.y) < 0.5) {                                                             // walls turn in broad flat facets: twenty directions, leaning back a little into the light
      float a = floor(atan(N.z, N.x) * 3.1831 + 0.5) * 0.314159; N = normalize(vec3(cos(a), vKR.x < 1.5 ? 0.32 : 0.16, sin(a)));
    } else if (vKR.x > 1.5 && N.y < 0.0) { vec2 v = uCamPos.xz - P.xz; ledge = true; N = normalize(vec3(v.x, -0.4 * max(length(v), 0.1), v.y)); }   // [ground] the strip under a jutting board: a sheet in the shade that looks at us, never a black hole
    alb = card(P, Nm, dist, fw, sh);
    if (ledge) { ao = max(ao, 0.62); sh = max(sh, 0.72); }
    alb *= 1.0 + 0.03 * sin(dot(ledge ? Nm : N, vec3(97.0, 41.0, 73.0)));
  }
  alb = wbDye(alb, wbSheet(wbPlanUV(P, vKR.x < 0.5 || ledge ? Nm : N)));
  if (wbNight() > 0.001) { float aL = dot(alb, vec3(0.2126, 0.7152, 0.0722)); float ridge = 1.0 - smoothstep(480.0, 640.0, length(P.xz - vec2(-1500.0, -250.0))), terr = 1.0 - smoothstep(420.0, 560.0, length(P.xz - vec2(950.0, -820.0)));
    alb *= mix(1.0, vKR.x < 0.5 ? 1.12 * (1.0 + 0.6 * ridge) * pow(max(aL, 0.02) / 0.36, -0.42 * step(aL, 0.36)) : (0.94 + 0.3 * ridge) / (1.0 + 0.35 * aL), wbNight()) * (1.0 - 0.45 * terr * wbNight()); }   // [near] a dark sheet more than a light one; the ridge lies in the shade of its own rocks: its night papers are lighter; the terraces lie open to the moon: deeper   // by night the moon lifts the ground; pale card is held back a little
  float occ = ao * sh, shK = ledge ? 0.0 : wbShadowK(P, N, dist < 90.0 ? 2 : 1);
  if (ledge) alb *= 1.0 + mix(0.35, 1.5, wbNight()) * (1.0 - exp(-max(P.y - uWorld.x, 0.0) / 140.0));   // high over the sea of cloud only the wall below throws light up at it                      // [ground] far off four taps are as soft as nine
  vec3 c = wbShadeEx(alb * mix(1.0, sh, 0.35), N, P, occ, vec3(0.0), shK * mix(1.0, sh, 0.55));
  // the white sea of cloud lights what looks down at it
  float under = step(1.5, vKR.x), bnc = (1.0 - smoothstep(-0.35, 0.45, under > 0.5 ? min(N.y, -0.15) : N.y)) * exp(-max(P.y - uWorld.x, 0.0) / 140.0);
  if (bnc > 0.001) c += wbPurkinje(alb * uBounce * (bnc * (1.0 + 1.2 * under)) * mix(0.55, 1.0, occ) * (under > 0.5 ? 1.0 : wbSkyVis(P)));
  oColor = vec4(max(wbFog(c, P), 0.0), 1.0);                                           // never a negative light
  oColor.rgb = mix(vec3(0.0), min(oColor.rgb, vec3(1024.0)), greaterThan(oColor.rgb, vec3(0.0)));   // by comparison (NaN → 0)
#endif
}`;
WB.terrainPaper = { FS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
