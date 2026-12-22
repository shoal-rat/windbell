/* WB.skyDiscs — the sun and the moon as folded paper: GLSL for the dome (docs/api/sky.md §discs). [orch] 8, asked for by the owner.
   Moon: a ball of flat facets (an icosahedron, every face folded into four) in front of three pleated rosettes of night paper; the phase crosses it facet by
   facet; the hare is folded too. By day a ball of tracing paper without rosettes. Sun: two pleated rosettes with a twist fold in the middle, sixteen folded rays
   behind them, a pale pleated sheet behind it all; low suns are larger and coral. Uses uMoonSky uMoonPh uSunDisc uDomeK uSky[0] uSkyStep[3] uTime wbWhite(). */
(function (root) {
'use strict';
const WB = root.WB, G = (c) => WB.colour.glsl(c), H = WB.colour.HEAVEN;
function build() {
  // the moon is a paper ball of 80 flat facets (each triangle of an icosahedron folded into four); front half only, as planes n·p = d
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); });
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = (a, b) => { const m = [0, 1, 2].map((i) => a[i] + b[i]), l = Math.hypot(...m); return m.map((x) => x / l); };
  const turn = (v) => { // a fixed turn, so that no seam runs straight across the face
    const [x, y, z] = v, a = 0.42, b = 0.31, c = 0.5; const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = z * Math.cos(a) - x * Math.sin(a), y2 = y * Math.cos(b) - z1 * Math.sin(b), z2 = y * Math.sin(b) + z1 * Math.cos(b); return [x1 * Math.cos(c) - y2 * Math.sin(c), x1 * Math.sin(c) + y2 * Math.cos(c), z2]; };
  const planes = [];
  for (const f of F) {
    const [a, b, c] = f.map((i) => turn(V[i])), ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    for (const q of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) {
      const u = [0, 1, 2].map((i) => q[1][i] - q[0][i]), w = [0, 1, 2].map((i) => q[2][i] - q[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); for (let i = 0; i < 3; i++) n[i] /= l;
      const d = n[0] * q[0][0] + n[1] * q[0][1] + n[2] * q[0][2]; if (d < 0) { for (let i = 0; i < 3; i++) n[i] = -n[i]; } if (n[2] > 0.02) planes.push([...n, Math.abs(d)]);
    }
  }
  const N = planes.length, f3 = (x) => { const s = x.toFixed(4); return s.includes('.') ? s : s + '.0'; };
  // the hare, folded from one sheet: triangles in units of the ball, tone 0 light … 1 dark
  const hare = [
    [-0.42, -0.08, -0.10, 0.12, -0.10, -0.28, 0.30], [-0.10, 0.12, 0.16, -0.10, -0.10, -0.28, 0.05], [0.16, -0.10, 0.20, -0.50, -0.10, -0.28, 0.55], [0.20, -0.50, -0.50, -0.50, -0.10, -0.28, 0.95], [-0.50, -0.50, -0.42, -0.08, -0.10, -0.28, 0.65], // the body: five folds that meet at the haunch
    [-0.47, -0.26, -0.66, -0.18, -0.60, -0.42, 0.20],                                                                                                    // tail
    [0.02, 0.28, -0.24, 0.46, -0.27, 0.80, 0.85], [0.02, 0.28, -0.27, 0.80, -0.07, 0.62, 0.35], [0.12, 0.30, 0.00, 0.60, 0.09, 0.88, 0.80], [0.12, 0.30, 0.09, 0.88, 0.22, 0.60, 0.15], // two ears, each with a fold down the middle
    [-0.08, 0.10, 0.02, 0.34, 0.20, 0.00, 0.50], [0.02, 0.34, 0.24, 0.35, 0.20, 0.00, 0.10], [0.24, 0.35, 0.44, 0.12, 0.20, 0.00, 0.60], [0.245, 0.235, 0.305, 0.215, 0.255, 0.165, 2.6],  // head and eye
  ];
  return `
// ---------------------------------------------------------------- moon and sun: folded paper
/** An accordion-pleated round: x = tone of the facet (-1 … 1), y = inside (0..1), z = distance to the cut rim. n pleats, radius R0, rim points of depth z. */
vec3 skPleat(float r, float th, float n, float R0, float z, float px) {
  float x = th * n / 6.2831853, f = fract(x), m = 1.0 - abs(f - 0.5) * 2.0;             // m: 0 valley … 1 ridge
  float e = R0 * (1.0 - z * (1.0 - m)) - r, w = 6.2831853 * r / n, k = smoothstep(1.6, 5.0, w / px);
  float s = f < 0.5 ? 1.0 : -1.0; s *= smoothstep(0.0, 0.10, m) * smoothstep(1.0, 0.92, m) * 0.35 + 0.65;
  return vec3((s - 0.55 * exp(-m * 5.0)) * k, smoothstep(-px, px, e), e);
}
const vec4 SK_BALL[${N}] = vec4[${N}](${planes.map((p) => 'vec4(' + p.map(f3).join(',') + ')').join(',')});
const float SK_HARE[${hare.length * 7}] = float[${hare.length * 7}](${hare.flat().map(f3).join(',')});
float skTri(vec2 p, vec2 a, vec2 b, vec2 c) {                         // > 0 inside, distance to the nearest edge
  float s = sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)); vec2 ab = normalize(b - a), bc = normalize(c - b), ca = normalize(a - c);
  return min(min(s * (ab.x * (p.y - a.y) - ab.y * (p.x - a.x)), s * (bc.x * (p.y - b.y) - bc.y * (p.x - b.x))), s * (ca.x * (p.y - c.y) - ca.y * (p.x - c.x)));
}
vec3 skMoon(vec3 c, vec3 rd, float pix) {
  vec3 L = uMoonSky.xyz; float R = uMoonSky.w, ang = acos(clamp(dot(rd, L), -1.0, 1.0)), W = wbWhite(), day = uDomeK.z;
  if (ang > R * 2.9) return c;
  float g = uMoonPh.y * (1.0 - day), dayK = smoothstep(0.2, 0.9, day);
  vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), L)), mu = cross(L, mr);
  vec2 q = vec2(dot(rd, mr), dot(rd, mu)) / sin(R);
  float r = length(q), px = pix / R, th = atan(q.y, q.x);
  if (g > 0.01) {                                                    // three pleated rosettes of night paper behind it, each a step lighter
    vec3 ring = ${G(H.moonRing)} * W;
    for (int i = 0; i < 3; i++) {
      float fi = float(i); vec3 p = skPleat(r, th + uTime.x * (0.012 - 0.010 * fi) + fi * 0.7, 40.0 - 6.0 * fi, 2.62 - 0.52 * fi, 0.075, px);
      c *= 1.0 - 0.30 * g * (1.0 - p.y) * exp(min(p.z, 0.0) / 0.09);
      vec3 s = mix(c, ring, 0.20 + 0.10 * fi); s *= 1.0 + 0.17 * p.x;
      c = mix(c, s, p.y * g);
    }
  }
  if (r > 1.12) return c;
  float z = 9.0, z2 = 9.0; vec3 n = vec3(0.0, 0.0, 1.0);              // the facet in front: the nearest of the planes; the second nearest gives the crease
  for (int i = 0; i < ${N}; i++) { vec4 P = SK_BALL[i]; float h = (P.w - dot(P.xy, q)) / P.z; if (h < z) { z2 = z; z = h; n = P.xyz; } else z2 = min(z2, h); }
  float ad = smoothstep(-0.02 - px * 6.0, px * 2.0, z), edge = 1.0 - smoothstep(px * 0.35, px * 1.25 + 0.004, (z2 - z) * n.z);
  float ph = acos(clamp(2.0 * uMoonPh.x - 1.0, -1.0, 1.0)), lit = smoothstep(-0.02, 0.02, dot(n, normalize(vec3(sin(ph), 0.22 * sin(ph), cos(ph) + 0.02))));   // the phase goes over it facet by facet
  float t = clamp(0.46 - 0.74 * dot(n.xy, vec2(-0.55, 0.83)) + 0.20 * sin(dot(n, vec3(41.0, 17.0, 29.0))), 0.0, 1.0);                                                       // drawn light from the upper left
  vec3 face = ${G(H.moon)} * W, s = mix(face, ${G([0.66, 0.095, 268])} * W, t * 0.88);
  float ink = 0.0, it = 0.0; vec2 hq = q * 1.16 + vec2(-0.09, 0.13);
  for (int i = 0; i < ${hare.length}; i++) { int o = i * 7; float d = skTri(hq, vec2(SK_HARE[o], SK_HARE[o + 1]), vec2(SK_HARE[o + 2], SK_HARE[o + 3]), vec2(SK_HARE[o + 4], SK_HARE[o + 5])), k = smoothstep(-px, px, d); it = mix(it, SK_HARE[o + 6], k); ink = max(ink, k); }
  s = mix(s, s * mix(${G([0.905, 0.070, 88])}, ${G([0.765, 0.105, 72])}, it), ink * 0.9);
  s = mix(s, face * 1.05, edge * (0.70 - 0.45 * ink));
  vec3 dk = mix(uSkyStep[3].rgb, ${G(H.moonRing)} * W, 0.10 + 0.14 * edge) * (1.12 - 0.42 * t);
  s = mix(dk, s, lit);
  s = mix(s, mix(c, s, 0.42 + 0.16 * edge - 0.14 * ink), dayK);      // by day a ball of tracing paper
  return mix(c, s, ad);
}
vec3 skSun(vec3 c, vec3 rd, float pix) {
  if (uSunDisc.z <= 0.0) return c;
  vec3 L = uSky[0].xyz; float R = uSunDisc.x, ang = acos(clamp(dot(rd, L), -1.0, 1.0)), W = wbWhite(), low = uSunDisc.y;
  if (ang > R * 3.2) return c;
  vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), L)), mu = cross(L, mr);
  vec2 q = vec2(dot(rd, mr), dot(rd, mu)) / sin(R);
  float r = length(q), px = pix / R, up = uSunDisc.z, th = atan(q.y, q.x), w = uSunDisc.w;
  vec3 ray = mix(${G(H.sunRay)}, ${G(H.sunRayLow)}, low) * W, disc = mix(${G(H.sun)} * 1.12, ${G(H.sunLow)} * 1.05, low) * W, deep = mix(${G([0.86, 0.135, 78])}, ${G([0.735, 0.170, 42])}, low) * W;
  // a pale pleated sheet behind it all
  vec3 p = skPleat(r, th - w * 0.5, 48.0, 2.95, 0.05, px);
  c = mix(c, mix(c, disc, 0.17 + 0.09 * low) * (1.0 + 0.05 * p.x), p.y * up);
  // sixteen folded rays, long and short by turns: a ridge down the middle, one side in shade
  for (int k = 0; k < 2; k++) {
    float fk = float(k), sec = 6.2831853 / 8.0, a = mod(th + w + sec * 0.5 * fk, sec) - sec * 0.5; vec2 s = r * vec2(cos(a), sin(a));
    float r1 = mix(2.12, 2.62, fk), wd = mix(0.30, 0.27, fk), hw = wd * min((s.x - 0.7) / 0.62, (r1 - s.x) / (r1 - 1.32)), d = hw - abs(s.y), in1 = smoothstep(-px, px, d);
    c *= 1.0 - 0.20 * up * (1.0 - in1) * exp(min(d, 0.0) / 0.05) * step(s.x, r1);
    vec3 f = mix(ray, deep, s.y > 0.0 ? 0.12 : 0.78); f = mix(f, disc, 0.55 * (1.0 - smoothstep(px * 0.5, px * 1.6 + 0.012, abs(s.y))));
    c = mix(c, f, in1 * up);
  }
  // two pleated rosettes and a twist fold in the middle
  p = skPleat(r, th + w * 0.4, 32.0, 1.24, 0.10, px); c *= 1.0 - 0.22 * up * (1.0 - p.y) * exp(min(p.z, 0.0) / 0.07);
  c = mix(c, mix(ray, p.x > 0.0 ? disc : deep, 0.55 * abs(p.x)), p.y * up);
  p = skPleat(r, th - w * 0.8 + 0.1, 20.0, 0.90, 0.11, px); c *= 1.0 - 0.20 * up * (1.0 - p.y) * exp(min(p.z, 0.0) / 0.06);
  c = mix(c, mix(disc, p.x > 0.0 ? disc * 1.04 : ray, 0.75 * abs(p.x)), p.y * up);
  float sg = 6.2831853 / 8.0, ta = th - w * 0.8, ti = 0.0, hx = 9.0; vec2 tq = q; { float a = mod(ta, sg) - sg * 0.5; hx = 0.40 - r * cos(a); }
  float in2 = smoothstep(-px, px, hx); c *= 1.0 - 0.20 * up * (1.0 - in2) * exp(min(hx, 0.0) / 0.05);
  if (in2 > 0.0) {                                                   // eight flaps, each lying over the next
    float tw = mod(ta + (0.40 - r) * 1.9, sg) / sg; vec3 f = mix(disc * 1.05, ray, 0.75 * tw); f = mix(f, disc * 1.08, 1.0 - smoothstep(0.0, 0.10, tw)); c = mix(c, f, in2 * up);
  }
  return c;
}
`;
}
WB.skyDiscs = build();
})(typeof globalThis !== 'undefined' ? globalThis : this);
