/* WB.cloudsPaper — the sea of cloud as sheets of cut paper (owner: sky; docs/api/sky.md §sea). Fragment shader of the deck, used by
   src/render/clouds.js. Six level sheets of board, 11 m apart, each cut along a row of round scallops where a slow field says so: white on
   top, taking the sky's colour downward, every sheet in the shade of the one above. Near the eye each has a body: a corrugated cut face
   1.4 m thick, waves printed on it, round holes cut through it with the deeper blue below. They slide a little against each other in the
   wind like the waves of an old stage. No march: a ray meets at most six planes. The field, the scallops and the drift have a CPU twin
   (WB.cloudsPaper.sheetAt, .drift): the standing crests (sea-crests.js) stand on the same sheets. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const TOP = -46.5, GAP = 11, THR = [0.95, 0.4, -0.15, -0.75, -1.45, -9];
WB.glsl.seaSheets = `
uniform vec4 uSeaDr[3];            // the drift of the six sheets (xz pairs)
uniform vec4 uSeaInk[6];           // their colours at this hour (WB.sky.seaInk)
const float TOP = ${TOP.toFixed(1)}, GAP = ${GAP.toFixed(1)}, TH = 1.4; const int NS = 6;
const float THR[6] = float[6](${THR.map((v) => v.toFixed(2)).join(', ')});
/** The hour of the shades by the height of the sun: x a low sun (stays on below the horizon), y night. */
vec2 seaHour() { float sy = uSky[0].w; return vec2(1.0 - smoothstep(0.04, 0.3, sy), 1.0 - smoothstep(-0.18, -0.045, sy)); }
vec2 seaDr(int k) { return (k & 1) == 0 ? uSeaDr[k >> 1].xy : uSeaDr[k >> 1].zw; }
vec2 seaH(vec2 c) {
  uvec2 q = uvec2(ivec2(c) + 32768); uint h = q.x * 1597334677u ^ q.y * 3812015801u;
  h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u;
  return vec2(float(h & 0xffffu), float(h >> 16u)) * (1.0 / 65536.0);
}
float seaField(vec2 p) {
  return sin(p.x * 0.0031 + 1.9 * sin(p.y * 0.0023 + 1.1)) + sin(p.y * 0.0037 + 1.6 * sin(p.x * 0.0027 + 0.3)) + 0.6 * sin(dot(p, vec2(0.011, 0.007)) + 1.3 * sin(p.y * 0.006));
}
/** Sheet k at p (its own drifting frame): metres inside its cut edge (< 0 outside). gN: away from the paper across the nearest edge ·
    gR: metres from the rim of the scallop that owns p. Four scallops can reach a point (jitter 0.31, radius ≤ 0.68 of the cell). */
vec2 gN; float gR;
float sheetAt(vec2 p, int k) {
  float thr = THR[k]; gN = vec2(1.0, 0.0);
  if (k == 5) { gR = 260.0; return 400.0; }
  float S = 118.0 + 17.0 * mod(float(k) * 2.0, 5.0), f0 = seaField(p), d = (f0 - thr - 0.16) * 105.0; gR = d;
  if (d > 260.0) { gR = 260.0; return 260.0; }
  vec2 q = p / S, ip = floor(q), sd = vec2(float(k) * 37.0, float(k) * 91.0), o = step(0.5, q - ip) * 2.0 - 1.0; float best = -1e4;
  for (int i = 0; i < 4; i++) {
    vec2 c = ip + o * vec2(float(i & 1), float(i >> 1)), h = seaH(c + sd), m = (c + 0.5 + (h - 0.5) * 0.62) * S, v = p - m;
    float l = length(v); if (l > S * 0.76) continue;
    float r = S * (0.44 + 0.24 * h.x) * smoothstep(thr - 0.3, thr + 0.35, seaField(m)), e = r - l;
    if (r > S * 0.12 && e > best) { best = e; gN = v / max(l, 1e-3); }
  }
  gR = best;
  if (d > best && abs(d) < 26.0) {                                  // a long wave cut: true metres from its edge (the field is steep here, flat there)
    vec2 g = vec2(seaField(p + vec2(2.0, 0.0)) - f0, seaField(p + vec2(0.0, 2.0)) - f0) * 52.5; float gl = length(g);
    d /= max(gl, 0.10); gN = -g / max(gl, 1e-4);
  }
  return max(d, best);
}
`;
const FS = `
#include <frame>
#include <textures>
#include <depth>
#include <fog>
#include <paper>
in vec2 vUv;
out vec4 oColor;
uniform float uMaxDist;
uniform vec4 uWake[@@WAKE@@];      // xyz point, w strength (0 = unused)
uniform vec4 uWakeBox; uniform vec4 uWakeInfo;
uniform sampler2D uIsleShadow; uniform vec4 uIsle;
#include <seaSheets>
/** Round holes cut through the upper sheets: metres to the hole's rim (> 0 on paper). hN: toward its middle. */
float seaHole(vec2 p, int k, out vec2 hN) {
  hN = vec2(1.0, 0.0);
  float S = 92.0 + 21.0 * float(k); vec2 ip = floor(p / S), h = seaH(ip + vec2(211.0 + 53.0 * float(k), 17.0));
  if (h.x > 0.46) return 1e3;
  vec2 h2 = seaH(ip + vec2(7.0, 401.0)), m = (ip + 0.32 + 0.36 * h2) * S, v = p - m; float r = S * (0.075 + 0.085 * h.y), l = length(v), e = l - r;
  hN = -v / max(l, 1e-3);
  vec2 v2 = v - r * vec2(1.05, 0.35) * (h2.x < 0.5 ? -1.0 : 1.0); float l2 = length(v2), e2 = l2 - r * 0.62; if (e2 < e) { e = e2; hN = -v2 / max(l2, 1e-3); }
  vec2 v3 = v + r * vec2(0.95, -0.25) * (h2.x < 0.5 ? -1.0 : 1.0); float l3 = length(v3), e3 = l3 - r * 0.55; if (e3 < e) { e = e3; hN = -v3 / max(l3, 1e-3); }
  return e;
}
float wakeCut(vec2 xz) {
  if (xz.x < uWakeBox.x || xz.y < uWakeBox.y || xz.x > uWakeBox.z || xz.y > uWakeBox.w) return 1e3;
  float c = 1e3; int n = int(uWakeInfo.x);
  for (int i = 0; i < @@WAKE1@@; i++) {
    if (i + 1 >= n) break;
    vec4 a = uWake[i], b = uWake[i + 1]; vec2 ab = b.xz - a.xz, ap = xz - a.xz;
    float h = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
    c = min(c, length(ap - ab * h) - uWakeInfo.z * mix(a.w, b.w, h));
  }
  return c;
}
void main() {
  float d01 = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec3 ro = uCamPos.xyz, rd = wbViewRay((gl_FragCoord.xy) * uScreen.zw);
  float fwdZ = -(mat3(uView) * rd).z, sceneT = d01 >= 1.0 ? 1e9 : wbLinearDepth(d01) / max(fwdZ, 1e-4);
  if (rd.y > -1e-4) { oColor = vec4(0.0); return; }
  float pix = 2.0 / (uProj[1][1] * uScreen.y), day = uSky[1].w, nt = seaHour().y, W = wbWhite(), lowS = seaHour().x;
  vec3 L = uKeyDir.xyz;
  vec2 along = normalize(rd.xz + 1e-5); float slope = -rd.y / max(length(rd.xz), 1e-4);
  vec3 acc = vec3(0.0), hz = wbFogColor(rd); float al = 0.0;                          // hz: the dome's own horizon — no seam
  vec3 deep = mix(mix(vec3(0.62, 0.76, 0.86), vec3(0.72, 0.60, 0.76), lowS), vec3(0.60, 0.60, 0.78), nt);
  for (int i = 0; i < NS; i++) {
    float y = TOP - GAP * float(i), t = (y - ro.y) / rd.y;
    if (t <= 0.05) continue;
    if (t > sceneT || al > 0.995) break;
    if (t > uMaxDist) { acc += hz * (1.0 - al); al = 1.0; break; }
    vec2 p = ro.xz + rd.xz * t, q = p - seaDr(i);
    float d = sheetAt(q, i), ring = gR; vec2 n = gN;
    float fx = t * pix, fy = fx / max(-rd.y, 0.02), hole = 0.0;                       // the pixel's footprint across and along the view
    if (i < 3 && d > 3.0 && fx < 0.9) { vec2 hn; float h = seaHole(q, i, hn); if (h < d) { d = h; n = hn; hole = 1.0; } }
    if (i == 0 && uWakeInfo.x > 1.5) { float wk = wakeCut(p) + 1.2 * sin(dot(p, vec2(0.9, 0.7))); if (wk < d) { d = wk; hole = 1.0; } }
    float fw = length(vec2(dot(n, vec2(-along.y, along.x)) * fx, dot(n, along) * fy)), far = smoothstep(14.0, 60.0, fw), a = smoothstep(-0.7 * fw, 0.7 * fw, d);
    vec3 c = uSeaInk[i].rgb, lit;
    // the cut face of the board, where the ray would pass just under an edge that looks at the eye
    float cs = -dot(along, n), face = 0.0;
    if (d < 0.0 && cs > 0.05 && fx < 0.5) {
      float dp = -d / cs * slope;
      if (dp < TH) {
        float fk = smoothstep(0.0, 1.0, (TH - dp) / fx) * (1.0 - smoothstep(0.25, 0.5, fx));
        float x = atan(n.y, n.x) * (hole > 0.5 ? 9.0 : 52.0), fl = wbFlute(x, dp / TH, 1.7, fx);
        vec3 cf = c * mix(0.70, 1.0, fl) * mix(vec3(1.0), deep, 0.35 + 0.3 * step(0.0, -dot(n, L.xz))) * W;
        face = max(fk, 0.0) * (1.0 - a);
        acc += mix(cf, hz, wbFogAmount(ro + rd * t)) * face * (1.0 - al); al += face * (1.0 - al);
      }
    }
    if (a <= 0.002) continue;
    // the shade of the sheet above: the key's ray from here meets it a little way off
    float shd = 0.0;
    if (i > 0 && (1.0 - al) * a > 0.02) {
      vec2 off = L.xz / max(L.y, 0.22) * GAP; float ol = length(off); off *= min(1.0, 34.0 / max(ol, 1e-3));
      shd = smoothstep(-7.0 - fw, 9.0 + fw, sheetAt(p + off - seaDr(i - 1), i - 1));
    }
    // rings inside each scallop, waves printed near the eye, a pale cut edge
    float lw = max(0.55, fw * 0.9), rv = 1.0 - smoothstep(1.6, 4.5, fw);
    if (rv > 0.0 && hole < 0.5) { float rg = min(abs(ring - 11.0), min(abs(ring - 23.0), abs(ring - 36.0))); c *= 1.0 - 0.10 * (1.0 - smoothstep(lw * 0.6, lw * 1.5, rg)) * rv * step(d - 1.0, ring + 1.0); }
    if (fy < 5.0) {
      vec2 dn = vec2(0.8, 0.6); vec2 m = vec2(dot(q, vec2(-dn.y, dn.x)), dot(q, dn)) / 13.0;
      float pk = smoothstep(4.0, 1.2, fy) * smoothstep(1.5, 4.0, d);
      vec3 ik = i == 0 ? c * mix(mix(vec3(0.80, 0.91, 0.98), vec3(0.97, 0.86, 0.86), lowS), vec3(0.84, 0.87, 0.98), nt) : c * 1.06 + 0.03;
      vec2 cell = floor(q / 64.0); float big = seaH(cell + vec2(float(i) * 13.0, 91.0)).x;                       // the board is pasted from cut squares of printed paper: large waves, small waves, plain
      vec2 ed = abs(fract(q / 64.0) - 0.5) * 64.0; float seam = 32.0 - max(ed.x, ed.y);
      float wv = big < 0.42 ? wbSeigaiha(m) : big < 0.72 ? wbSeigaiha(m * 2.0) * smoothstep(2.6, 0.9, fy) : wbSeigaiha(m) * 0.35;
      c = mix(c, ik, wv * pk);
      c *= 1.0 - 0.10 * (1.0 - smoothstep(0.10 + fw * 0.3, 0.26 + fw, seam)) * smoothstep(2.0, 0.6, fw);
      vec3 s = wbSheet(q * 0.16); c *= 1.0 + ((s.x - 0.5) * 0.16 + s.y * 0.05 + (s.z - 0.5) * 0.14) * smoothstep(5.0, 1.0, fy);
    }
    float ew = max(0.45, fw * 1.4), edge = (1.0 - smoothstep(ew * 0.5, ew, d)) * (1.0 - smoothstep(3.0, 9.0, fw));
    c = mix(c, c * 1.10 + 0.07, edge);
    c *= 1.0 + (wbSheet(p * 0.012).x - 0.5) * 0.12;
    vec2 iu = (p + L.xz * ((uIsle.w - y) / max(L.y, 0.08)) - uIsle.xy) * uIsle.z;
    float isl = textureLod(uIsleShadow, iu + 0.5, 0.0).r * smoothstep(0.5, 0.36, max(abs(iu.x), abs(iu.y)));
    // [colour] print-true: a sheet in the light shows its own colour; in the shade of the one above, the same colour deeper
    lit = c * mix(vec3(1.0), deep, shd * (1.0 - 0.45 * far)) * mix(vec3(1.0), deep * 0.95, 0.75 * isl) * W;
    lit *= 1.0 - 0.3 * exp(-max(sceneT - t, 0.0) * -rd.y / 2.5) * step(sceneT, 1e8);   // where something stands in the sea: a breath of shade round its foot
    float gz = smoothstep(0.015, 0.12, -rd.y);
    float f = max(wbFogAmount(ro + rd * t) * mix(0.45, mix(0.5, 0.35, lowS), day), smoothstep(uMaxDist * mix(0.10, 0.4, gz), uMaxDist * mix(0.6, 0.98, gz), t));
    lit = mix(lit, hz, f);
    acc += lit * a * (1.0 - al); al += a * (1.0 - al);
  }
  oColor = vec4(max(acc, 0.0), al);
}`;

// ------------------------------------------------------------------ the CPU twin
const h2 = [0, 0];
function seaH(cx, cy) {
  let h = Math.imul(cx + 32768, 1597334677) ^ Math.imul(cy + 32768, -482951495);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  h2[0] = (h & 0xffff) / 65536; h2[1] = (h >>> 16) / 65536; return h2;
}
const field = (x, z) => Math.sin(x * 0.0031 + 1.9 * Math.sin(z * 0.0023 + 1.1)) + Math.sin(z * 0.0037 + 1.6 * Math.sin(x * 0.0027 + 0.3)) + 0.6 * Math.sin(x * 0.011 + z * 0.007 + 1.3 * Math.sin(z * 0.006));
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Metres inside the cut edge of sheet k at (x, z) in that sheet's drifting frame (< 0: no paper there). */
function sheetAt(x, z, k) {
  if (k >= 5) return 400;
  const thr = THR[k], S = 118 + 17 * ((k * 2) % 5), d = (field(x, z) - thr - 0.16) * 105;
  if (d > 260) return 260;
  const qx = x / S, qz = z / S, ix = Math.floor(qx), iz = Math.floor(qz), ox = qx - ix < 0.5 ? -1 : 1, oz = qz - iz < 0.5 ? -1 : 1;
  let best = -1e4;
  for (let i = 0; i < 4; i++) {
    const cx = ix + ox * (i & 1), cz = iz + oz * (i >> 1), h = seaH(cx + k * 37, cz + k * 91), mx = (cx + 0.5 + (h[0] - 0.5) * 0.62) * S, mz = (cz + 0.5 + (h[1] - 0.5) * 0.62) * S, h0 = h[0];
    const r = S * (0.44 + 0.24 * h0) * ss(thr - 0.3, thr + 0.35, field(mx, mz));
    if (r > S * 0.12) best = Math.max(best, r - Math.hypot(x - mx, z - mz));
  }
  return Math.max(d, best);
}
/** The drift of all six sheets at view time tm with the wind (wx, wz) into out (Float32Array 12). */
function drift(tm, wx, wz, out) {
  for (let k = 0; k < 6; k++) { const a = tm * (1.1 - 0.12 * k), b = 6 * Math.sin(tm * 0.11 + 1.9 * k); out[k * 2] = wx * a - wz * b; out[k * 2 + 1] = wz * a + wx * b; }
  return out;
}
WB.cloudsPaper = { fs: (n) => FS.replace('@@WAKE@@', String(n)).replace('@@WAKE1@@', String(n - 1)), TOP, GAP, sheetAt, drift, seaH };
})(typeof globalThis !== 'undefined' ? globalThis : this);
