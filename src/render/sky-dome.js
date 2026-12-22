/* sky dome (owner: sky) — GLSL only: the heavens of a paper theatre. The module, the uniforms and the env provider: src/render/sky.js;
   stars, threads and the river's place: src/render/sky-stars.js; colours: src/gl/colour.js (SKY, REGIONS, HOUR, HEAVEN).
   · chunk `sky`: wbSkyBase / wbSky — the flat steps of the sky without edges or things: what water and glass reflect.
   · DOME_FS, back to front: six sheets from horizon to zenith, cut in long waves (they bulge round a low sun) · by night the river of
     heaven (torn tissue), stitched figures, stars as holes, meteors with a crêpe streamer · moon and sun: folded paper bodies (src/render/sky-discs.js draws
     them; here only their light on the sheets) · torn washi strips · hanging crêpe on the world's rim (the aurora of the bells) · ribbons overhead.
   Everything is a function of the view ray: the salt lake draws the same sky with a reflected ray (WB.sky.domeSource). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const C = WB.colour, H = C.HEAVEN, G = (c) => C.glsl(c), S = WB.skyStars;
const v3 = (a) => 'vec3(' + a.map((x) => x.toFixed(5)).join(', ') + ')';

WB.glsl.sky = `
#include <frame>
#include <fog>
/** The sky of any hour in its flat steps, without cut edges: horizon haze (= wbFogColor) → zenith. */
vec3 wbSkyBase(vec3 rd) {
  float h = max(rd.y, 0.0), nt = uSky[3].z;
  float t = 0.2 * (smoothstep(0.035, 0.055, h) + smoothstep(0.125, 0.145, h) + smoothstep(0.24, 0.26, h) + smoothstep(0.39, 0.41, h) + smoothstep(0.61, 0.63, h));
  return mix(wbFogColor(rd), uReserved[1].rgb, min(t * (1.0 + 0.5 * nt), 1.0));
}
/** The same with the key's disc (the sun by day, the moon by night). */
vec3 wbSky(vec3 rd) {
  vec3 c = wbSkyBase(rd);
  float ang = acos(clamp(dot(rd, uMoonDir.xyz), -1.0, 1.0)), R = uMoonDir.w;
  return c + uMoonColor.rgb * (0.4 * exp(-max(ang - R, 0.0) * 40.0) + 4.0 * smoothstep(R * 1.15, R * 0.85, ang));
}
`;

const N_STRIP = 10, N_METEOR = 6;
const DOME_FS = `
#include <frame>
#include <textures>
#include <noise>
#include <fog>
#include <sky>
#include <paper>
in vec2 vUv;
out vec4 oColor;
uniform vec4 uMoonSky;               // xyz direction to the moon, w its angular radius
uniform vec4 uMoonPh;                // x lit share 0 new … 1 full, y the gain of its rings, z 1 = driven by a duet
uniform vec4 uSunDisc;               // x angular radius, y 1 = low and red, z above the horizon 0..1, w turn of the rays (rad)
uniform vec4 uDomeK;                 // x downbeat of 和鸣 0..1, y night 0..1, z day 0..1, w stars 0..1
uniform vec4 uSkyStep[6];            // the six sheets, horizon → zenith (radiance); [0] is replaced by the haze of the direction
uniform vec4 uSkyEdge[5];            // where sheet k + 1 begins: x elevation (rad), y depth of its waves, z strength of rim and shade, w phase
uniform vec4 uStrip[${N_STRIP}];           // torn washi strips: xyz the group's middle, w seed; uStripK x how many show
uniform vec4 uStripK;
uniform vec4 uMeteor[${N_METEOR * 2}];     // pairs: head direction, w fade · tail direction, w hue + seed
uniform int uMeteorN;
uniform highp sampler2D uStarMap;    // sky-stars.js
uniform highp sampler2D uStitch;
#define DEG 57.29578
vec3 skRim(vec3 c, float k) { return mix(c, c * 1.09 + 0.055 * wbWhite(), k); }        // a cut edge: the same paper, one step paler
/** A star with n points in its own frame (rad): signed distance; fold = the half of the point turned away. */
float skStar(vec2 q, float r, float n, float inner, out float fold) {
  float sec = 6.2831853 / n, a = atan(q.x, q.y), m = mod(a + sec * 0.5, sec) - sec * 0.5, l = length(q);
  fold = step(0.0, m);
  vec2 p = l * vec2(cos(abs(m)), sin(abs(m))), A = vec2(r, 0.0), B = r * inner * vec2(cos(sec * 0.5), sin(sec * 0.5)), e = B - A;
  return dot(p - A, normalize(vec2(e.y, -e.x)));
}
// ---------------------------------------------------------------- the six sheets
vec3 skSheets(vec3 rd, float el, float pd, vec2 p, out float top) {
  float az = atan(rd.x, rd.z), tm = uTime.x;
  float da = abs(mod(az - uReserved[0].w + 3.14159265, 6.2831853) - 3.14159265);
  float low = uSunDisc.y, lobe = exp(-da * da / 0.62);
  vec3 c = wbFogColor(rd);
#ifndef WB_LOW
  vec3 w = textureLod(uWashi, p * 2.9 + vec2(0.13, 0.37), clamp(log2(2.9 * 1024.0 * pd / DEG), 0.0, 6.0)).bba; w.y = max(w.y - 0.6, 0.0) * 2.5;   // the pulp of the hung sheets
  float fib = 1.0 + (w.x - 0.5) * 0.2 + w.y * 0.05 + (w.z - 0.5) * 0.12;
#else
  float fib = 1.0;
#endif
  float k0 = smoothstep(0.0, 1.5, el * DEG);
  c *= mix(1.0, fib, k0);
  top = 0.0;
  for (int k = 0; k < 5; k++) {
    vec4 e = uSkyEdge[k];
    if (e.x > 2.0) break;
    float fk = float(k), m = 4.0 - fk, dr = tm * 0.009 * (mod(fk, 2.0) * 2.0 - 1.0) + e.w;
    float wv = 0.56 * sin(az * (3.0 + m) + dr) + 0.3 * sin(az * (5.0 + 2.0 * m) - dr * 1.7 + 1.3) + 0.16 * sin(az * (11.0 + 2.0 * m) + dr * 2.3 + 4.1);
    float f = (el - e.x * (1.0 + low * (1.35 * lobe - 0.35)) - e.y * wv) * DEG;
    vec3 L = wbLay(f, pd, 0.13, 1.0);
    c *= 1.0 - 0.13 * L.z * e.z;
    c = mix(c, uSkyStep[k + 1].rgb * fib, L.x);
    c = skRim(c, L.y * 0.8 * e.z);
    top += L.x;
  }
  return c;
}
// ---------------------------------------------------------------- night
vec3 skRiver(vec3 c, vec3 rd, float pix, float vis) {
  const vec3 NB = ${v3(S.NB)}, E1 = ${v3(S.E1)}, E2 = ${v3(S.E2)};
  float lat = dot(rd, NB);
  if (abs(lat) > 0.27) return c;
  float lon = atan(dot(rd, E2), dot(rd, E1)), W = wbWhite();
  vec4 n1 = textureLod(uNoise2, vec2(lon * 0.95, lat * 1.3) + 0.21, 0.0), n2 = textureLod(uNoise2, vec2(lon * 5.3, lat * 7.0) + 0.57, 0.0);
  vec4 C0 = vec4(0.012, -0.066, 0.058, -0.012), HW = vec4(0.112, 0.046, 0.040, 0.021);
  for (int i = 0; i < 4; i++) {
    float fi = float(i), s = lon * (1.7 + 0.7 * fi) + fi * 2.1;
    float cen = C0[i] + 0.030 * sin(s) + 0.012 * sin(s * 2.7 + 1.0);
    float hw = HW[i] * (0.80 + 0.30 * sin(lon * (3.1 + fi) + fi * 1.7)) * smoothstep(-0.35, 0.5, lon + 0.24 * fi) * smoothstep(3.5, 2.6, lon + 0.2 * fi);
    float rag = (n1[i] - 0.5) * 0.085 + (n2[3 - i] - 0.5) * 0.018;
    float f = hw - abs(lat - cen) + rag * min(1.0, hw * 30.0);
    float a = smoothstep(-pix, pix, f), sh = (1.0 - a) * exp(min(f, 0.0) / 0.012);
    float torn = a * (1.0 - smoothstep(0.0, 0.004 + 0.018 * n2[i], f));
    vec3 pc = i == 0 ? ${G(H.river[0])} : i == 1 ? ${G(H.river[1])} : i == 2 ? ${G(H.river[2])} : ${G(H.river[3])};
    c *= 1.0 - 0.16 * sh * vis;
    c = mix(c, pc * W * (0.9 + 0.2 * n2.x), a * vis * (i == 3 ? 0.62 : 0.56));
    c = mix(c, ${G(H.riverRim)} * W, torn * vis * 0.42);
  }
  return c;
}
vec3 skStars(vec3 c, vec3 rd, vec2 p, float pix, float vis) {
  float W = wbWhite(), sc = 1.0 + rd.y, tm = uTime.x;
  ivec2 ip = ivec2(floor((p / ${(2 * S.EXT).toFixed(4)} + 0.5) * ${S.N}.0));
  if (ip.x < 0 || ip.y < 0 || ip.x >= ${S.N} || ip.y >= ${S.N}) return c;
  float hz = smoothstep(-0.01, 0.06, rd.y);
  vec4 t = texelFetch(uStitch, ip, 0);
  if (abs(t.x) + abs(t.z) > 0.0) {                                   // a running stitch of pale thread
    vec2 ba = t.zw - t.xy, pa = p - t.xy; float L = length(ba); vec2 e = ba / max(L, 1e-5);
    float s = dot(pa, e) * sc * DEG, y = (pa.x * e.y - pa.y * e.x) * sc * DEG, len = L * sc * DEG, n = max(floor(len / 1.02), 1.0), per = len / n;
    float x = (fract(clamp(s / len, 0.0, 0.9999) * n) - 0.5) * per, hl = per * 0.29, px = pix * DEG, r = max(0.055, px * 0.85);
    float out1 = max(-s, s - len);
    float d = length(vec2(max(abs(x) - hl, 0.0), y)) - r, d2 = length(vec2(max(abs(x) - hl, 0.0), y + 0.07)) - r;
    float on = step(out1, 0.0) * hz * smoothstep(0.35, 0.8, vis);
    c *= 1.0 - 0.3 * on * smoothstep(px, -px, d2);
    c = mix(c, ${G(H.thread)} * W * (0.92 + 0.12 * step(0.0, y)), on * smoothstep(px * 0.75, -px * 0.75, d) * 0.92);
  }
  vec4 s = texelFetch(uStarMap, ip, 0);
  if (s.z <= 0.0) return c;
  float code = floor(s.w), kind = mod(code, 8.0), hue = floor(code / 8.0), sd = fract(s.w);
  float on = smoothstep(sd * 0.6, sd * 0.6 + 0.3, vis) * hz;         // at dusk they are pricked one after another
  if (on <= 0.0) return c;
  vec2 q0 = (p - s.xy) * sc, up = -normalize(s.xy + 1e-5), q = vec2(dot(q0, vec2(-up.y, up.x)), dot(q0, up));
  float l = length(q), r = s.z * mix(0.6, 1.0, on);
  vec3 sc3 = hue < 0.5 ? ${G(H.star)} : hue < 1.5 ? ${G(H.starBlue)} : hue < 2.5 ? ${G(H.starGold)} : ${G(H.starRose)};
  if (kind < 0.5) {                                                  // a needle prick: never under a pixel, paler instead
    float rm = 0.62 * pix, f = min(1.0, (r * r) / (rm * rm)), tw = 0.78 + 0.22 * sin(tm * (1.0 + 2.5 * sd) + sd * 90.0);
    return mix(c, sc3 * W, smoothstep(0.6 * pix, -0.6 * pix, l - max(r, rm)) * max(f, 0.35) * tw * on);
  }
  if (kind < 1.5) {                                                  // a punched dot: crisp edge, a little warm light on the paper round it
    float d = l - max(r, 0.9 * pix);
    float gl = exp(-max(d, 0.0) / (r * 0.75)) * smoothstep(r * 1.9, r * 0.7, d);
    c = mix(c, ${G(H.halo)} * W, gl * 0.34 * on);
    return mix(c, sc3 * W, smoothstep(0.6 * pix, -0.6 * pix, d) * on);
  }
  if (kind > 3.5) {                                                  // gold fleck: a tiny cut lozenge
    float a = sd * 6.28, d = abs(q.x * cos(a) + q.y * sin(a)) * 1.7 + abs(q.y * cos(a) - q.x * sin(a)) - r * 1.25;
    return mix(c, sc3 * W * (0.72 + 0.28 * step(0.0, q.x)), smoothstep(0.8 * pix, -0.8 * pix, d) * on);
  }
  // a cut star on a thread: it swings, and turns edge-on now and then
  float a = 0.32 * sin(tm * (0.35 + 0.4 * sd) + sd * 40.0), ph = tm * (0.16 + 0.22 * sd) + sd * 60.0, tn = cos(ph), w = max(abs(tn), 0.3) * 0.35 + 0.65;
  tn = smoothstep(0.93, 1.0, abs(sin(ph))); w = mix(1.0, 0.28, tn);
  q = vec2(q.x * cos(a) + q.y * sin(a), q.y * cos(a) - q.x * sin(a)); q.x /= w;
  float fold, d = skStar(q, r, kind < 2.5 ? 4.0 : 6.0, kind < 2.5 ? 0.36 : 0.46, fold);
  float gl = exp(-max(l - r * 0.62, 0.0) / (r * 0.42)) * smoothstep(r * 1.5, r * 0.8, l);
  c = mix(c, ${G(H.halo)} * W, gl * 0.2 * on);
  return mix(c, sc3 * W * mix(0.80, 1.0, fold) * mix(1.0, 0.86, tn), smoothstep(0.7 * pix, -0.7 * pix, d) * on);
}
// a cut star pulls a crêpe streamer along its way
vec3 skMeteors(vec3 c, vec3 rd, float pix) {
  float W = wbWhite();
  for (int i = 0; i < ${N_METEOR}; i++) {
    if (i >= uMeteorN) break;
    vec4 Hd = uMeteor[i * 2], Tl = uMeteor[i * 2 + 1];
    if (dot(rd, Hd.xyz) < 0.82) continue;
    vec3 ba = Hd.xyz - Tl.xyz; float L = max(length(ba), 1e-4); vec3 e = ba / L, n = normalize(cross(Hd.xyz, e));
    vec3 v = rd - Tl.xyz; float s = dot(v, e), y = dot(v, n), back = L - s, sd = fract(Tl.w);
    if (s < -0.03 || back < -0.03 || abs(y) > 0.05) continue;
    vec3 cc = Tl.w < 1.0 ? ${G(H.crepe[4])} : Tl.w < 2.0 ? ${G(H.crepe[3])} : ${G(H.crepe[1])};
    float ph = back * 95.0 - uTime.x * 9.0, amp = min(back * 0.10, 0.0085), tw = cos(ph * 0.5 + 0.6), yc = amp * sin(ph);
    float hw = 0.0052 * (0.35 + 0.65 * abs(tw)) * smoothstep(0.0, 0.05, s) * smoothstep(0.0, 0.012, back);
    float a = smoothstep(pix, -pix, abs(y - yc) - hw) * step(0.0, s) * step(0.0, back);
    c = mix(c, mix(cc * 0.72, cc, step(0.0, tw)) * W, a * Hd.w);
    vec2 q = vec2(back, y); float sp = uTime.x * 3.0 + sd * 9.0, fold; q = vec2(q.x * cos(sp) - q.y * sin(sp), q.x * sin(sp) + q.y * cos(sp));
    float d = skStar(q, 0.0165, 5.0, 0.46, fold);
    c = mix(c, ${G(H.starGold)} * W * mix(0.82, 1.06, fold), smoothstep(pix, -pix, d) * Hd.w);
  }
  return c;
}
${WB.skyDiscs}// ---------------------------------------------------------------- high cloud: long torn strips of washi, a few in a group
vec3 skWashi(vec3 c, vec3 rd, float pix) {
  float W = wbWhite(), sy = uSky[0].w, nt = uDomeK.y, low = 1.0 - smoothstep(0.04, 0.32, sy), du = 1.0 - smoothstep(-0.11, -0.03, sy);   // low sun · after sunset · night
  vec3 front = mix(mix(mix(${G(H.washi)}, ${G(H.washiLow)}, low), ${G(H.washiDusk)}, du), ${G(H.washiNight)}, nt), back = mix(mix(mix(${G(H.washiBack)}, ${G(H.washiLowBack)}, low), ${G(H.washiDuskBack)}, du), ${G(H.washiNight)} * 0.75, nt);
  for (int i = 0; i < ${N_STRIP}; i++) {
    vec4 g = uStrip[i]; float cs = dot(rd, g.xyz);
    if (cs < 0.80 || float(i) >= uStripK.x) continue;
    float op = i < 2 ? mix(0.94, 0.26, nt) : 0.94 * (1.0 - smoothstep(0.0, 0.9, nt));      // two groups stay by night, the river has the sky then
    vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), g.xyz)), v = cross(g.xyz, u);
    vec2 q = vec2(dot(rd, u), dot(rd, v)) / cs;
    vec4 n1 = textureLod(uNoise2, q * vec2(0.9, 2.6) + g.w, 0.0), n2 = textureLod(uNoise2, q * vec2(5.0, 9.0) + g.w * 3.1, 0.0);
    for (int j = 0; j < 3; j++) {
      float fj = float(j), h1 = fract(g.w * 7.13 + fj * 0.379), h2 = fract(g.w * 3.77 + fj * 0.617);
      float len = mix(0.20, 0.46, h1), wid = mix(0.017, 0.032, h2) * (j == 1 ? 1.35 : 1.0), x = q.x - (h2 - 0.5) * 0.42;
      float y = q.y - (fj - 1.0) * 0.062 - 0.11 * (h1 - 0.5) * x * x * 6.0 - 0.012 * sin(x * 9.0 + g.w * 20.0);
      float tp = 1.0 - pow(abs(x) / len, 2.6);
      if (tp <= 0.0) continue;
      float f = wid * sqrt(tp) - abs(y) + (n1[j] - 0.5) * 0.050 * sqrt(tp) + (n2[j] - 0.5) * 0.012;
      float a = smoothstep(-pix, pix, f), sh = (1.0 - a) * exp(min(f, 0.0) / 0.010), torn = a * (1.0 - smoothstep(0.002, 0.004 + 0.012 * n2.w, f));
      c *= 1.0 - 0.10 * sh * op;
      vec3 pc = mix(front, back, j == 0 ? 0.85 : j == 1 ? 0.0 : 0.45) * W * (0.965 + 0.07 * n2.x);
      c = mix(c, mix(pc, front * W * 1.02, torn * 0.8), a * op);
    }
  }
  return c;
}
// ---------------------------------------------------------------- crêpe: strips hanging on the world's rim (more of them with every bell), ribbons overhead
/** How strongly the hanging crêpe answers now: bells rung, the beat, 和鸣; pale by day. */
float skCrepeGain() { return (1.0 + uSky[2].y * (0.12 + 0.45 * uSky[3].x) + uSky[2].w * uSky[2].z * 0.9) * mix(1.0, 0.45, uSky[1].w); }
vec3 skCrepeCol(float k) { return k < 0.34 ? ${G(H.crepe[0])} : k < 0.62 ? ${G(H.crepe[1])} : k < 0.86 ? ${G(H.crepe[2])} : ${G(H.crepe[3])}; }
vec3 skCurtain(vec3 c, vec3 ro, vec3 rd, float r, float row, float pix) {
  float A = dot(rd.xz, rd.xz), B = dot(ro.xz, rd.xz), Cc = dot(ro.xz, ro.xz) - r * r, D = B * B - A * Cc;
  if (A < 1e-5 || D < 0.0) return c;
  float t = (-B + sqrt(D)) / A, lev = uReserved[2].x; vec3 P = ro + rd * t;
  float y0 = P.y - uWorld.x, fw = t * pix, Y1 = mix(215.0, 390.0, lev) + 55.0 * row;
  if (t <= 0.0 || y0 < 0.0 || y0 > Y1 + 62.0 + fw * 2.0) return c;
  // a line is strung round the world, slack between its posts; the strips hang from it
  float a01 = atan(P.x, P.z) / 6.2831853 + 0.5, s = a01 * 6.2831853 * r, w = 44.0 + 14.0 * row, N = floor(r / w + 0.5), gs = a01 * N, g0 = floor(gs), gx = gs - g0, tm = uTime.x;
  float ys = Y1 + 55.0 * mix(wbHash33(vec3(g0, 3.0 + row, 1.0)).x, wbHash33(vec3(mod(g0 + 1.0, N), 3.0 + row, 1.0)).x, gx) - 190.0 * gx * (1.0 - gx);
  float sa = acos(clamp(dot(rd, uSky[0].xyz), -1.0, 1.0)), gain = skCrepeGain() * smoothstep(60.0, 500.0, t) * mix(1.0, smoothstep(uSunDisc.x * 1.1, uSunDisc.x * 2.0, sa), uSunDisc.y) * mix(0.55, 1.0, lev);
  c = mix(c, ${G(H.thread)} * wbWhite(), smoothstep(1.4 + fw, 1.0, abs(y0 - ys)) * min(gain, 0.8));
  if (y0 > ys) return c;
  s += (7.0 * sin(tm * 0.5 + s * 0.004) + 3.0 * sin(tm * 0.9 + s * 0.011)) * clamp(1.0 - y0 / ys, 0.0, 1.0);          // it swings below, hangs still above
  float id = floor(s / w), u = fract(s / w) - 0.5; vec3 h = wbHash33(vec3(id, 5.0 + row * 9.0, 2.0)), hg = wbHash33(vec3(floor(id / 4.0), 9.0 + row, 7.0));
  if (h.x > 0.42 + 0.45 * lev) return c;
  float hem = ys - (ys - 54.0) * (0.34 + 0.66 * h.y) * mix(0.72, 1.0, lev) + 7.0 * wbTri(u * 5.0);
  float x = (0.36 + 0.10 * h.z) * w - abs(u) * w, a = smoothstep(-fw, fw, x), y = y0 - hem, f = (ys - y0) / max(ys - hem, 1.0);
  if (y < -fw) return c;
  float st = f < 0.40 ? 0.62 : f < 0.72 ? 0.44 : 0.28;                                // three lengths of tissue over one another
  vec3 col = skCrepeCol(hg.x) * wbWhite() * (0.86 + 0.14 * step(0.5, wbTri(u * 4.0)));
  float edge = 1.0 - smoothstep(fw, fw * 2.0 + 1.0, min(x, y));
  return mix(c, mix(col, col * 1.1 + 0.08 * wbWhite(), edge), a * smoothstep(-fw, fw, y) * min(st * gain, 0.85));
}
vec3 skRibbons(vec3 c, vec3 rd, vec2 p, float pix) {
  float k = max(smoothstep(0.45, 1.0, uReserved[2].x), uSky[2].w * (0.45 + 0.55 * uSky[2].z)) * mix(1.0, 0.5, uSky[1].w);
  if (k < 0.01 || rd.y < 0.1) return c;
  float tm = uTime.x, px = pix / (1.0 + rd.y);
  for (int i = 0; i < 3; i++) {
    float fi = float(i), x = p.x * 0.8 + p.y * (fi - 1.0) * 0.5, b = 3.4 + fi, yy = p.y - (fi - 1.0) * 0.3 - 0.12 * sin(x * b + tm * 0.11 + fi * 2.1) - 0.035 * sin(x * 8.3 - tm * 0.19 + fi);
    float sl = 0.12 * b * cos(x * b + tm * 0.11 + fi * 2.1) + 0.29 * cos(x * 8.3 - tm * 0.19 + fi), tw = sin(x * 11.0 + tm * 0.35 + fi * 1.7);
    float d = abs(yy) / sqrt(1.0 + sl * sl) - 0.017 * (0.25 + 0.75 * abs(tw));
    vec3 col = skCrepeCol(fract(0.2 + fi * 0.31)) * wbWhite();
    c = mix(c, col * (tw > 0.0 ? 1.0 : 0.74), smoothstep(px, -px, d) * k * 0.72 * smoothstep(0.1, 0.3, rd.y));
  }
  return c;
}

void main() {
  vec3 rd = wbViewRay(vUv);
  float h = rd.y, el = asin(clamp(h, -1.0, 1.0)), pix = 2.0 / (uProj[1][1] * uScreen.y), top;      // pix: radians a pixel covers
  vec2 p = rd.xz / (1.0 + max(h, -0.5));
  vec3 col = skSheets(rd, el, pix * DEG, p, top);
  float stars = uDomeK.w;
  if (stars > 0.01 && h > -0.08) {
    col = skRiver(col, rd, pix, stars * smoothstep(-0.02, 0.16, h) * smoothstep(0.3, 0.9, stars));
    col = skStars(col, rd, p, pix, stars);
  }
  if (h > -0.12) {
    col = skMoon(col, rd, pix);
    col = skSun(col, rd, pix);
    col = skMeteors(col, rd, pix);
    col = skWashi(col, rd, pix);
    col = skCurtain(col, uCamPos.xyz, rd, uReserved[2].y + 60.0, 1.0, pix);
    col = skCurtain(col, uCamPos.xyz, rd, uReserved[2].y - 45.0, 0.0, pix);
    col = skRibbons(col, rd, p, pix);
  }
#ifdef WB_CU_LOOP
  vec4 cu = cuLoop(uCamPos.xyz, rd);   // the salt lake: the hung clouds nearest its view
  col = col * (1.0 - cu.a) + cu.rgb;
#endif
  col += col * vec3(0.10, 0.16, 0.12) * uDomeK.x * smoothstep(-0.1, 0.5, h);        // 和鸣: every sheet answers the downbeat
  col = max(col, vec3(0.0));
  oColor = vec4(col, 1.0);
}`;

// the markers WB.sky.domeSource() replaces (the view ray, the output): each stays in DOME_FS, the ray once, the output last
WB.skyDome = { FS: DOME_FS, N_STRIP, N_METEOR, INC: '#include <paper>', RAY: 'vec3 rd = wbViewRay(vUv);', OUT: 'oColor = vec4(col, 1.0);' };
})(typeof globalThis !== 'undefined' ? globalThis : this);
