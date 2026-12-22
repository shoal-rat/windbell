/* sea-crests (owner: sky; docs/api/sky.md §sea) — the standing waves of a paper stage on the sea of cloud: strips of card bent along an arc
   and stood up in a slot of the sheet, their top cut in scallops, two sheets each (a tall one behind, a low one in front, white and pale
   blue by turns, waves printed on some). They rise and sink through the slot, one row against the next, and duck where the traveller or
   the eye comes near. Two sets: small ones in staggered rows (within 300 m), great ones farther out (to 1 km); above ≈ 300 m over the sea
   they lie down and leave the calm stepped sheets. They stand on the same drifting sheets as the shader draws (WB.cloudsPaper.sheetAt). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const CP = WB.cloudsPaper, SEG = 14, MAXN = 420, NF = 12;
const VS = `
#include <frame>
#include <seaSheets>
layout(location = 0) in vec3 aPos;          // x −1 … 1 along the arc · y 0 1 up · z 0 its shade on the sheet, 1 the card
layout(location = 4) in vec4 iA;            // centre xz (in the sheet's drifting frame), azimuth, radius m
layout(location = 5) in vec4 iB;            // half span rad, height m, seed 0..1, sheet
layout(location = 6) in vec4 iC;            // reach m, phase, scallop m, inks (0 1 2)
uniform vec4 uCr;                           // x how far they stand up at this height of the eye
out vec2 vS; out vec3 vP; flat out vec4 vB; flat out vec4 vC; out float vPart; out vec3 vN;
void main() {
  int k = int(iB.w + 0.5); float base = TOP - GAP * iB.w, H = iB.y, tm = uTime.x;
  float an = iA.z + aPos.x * iB.x; vec2 dv = vec2(sin(an), cos(an)), c = iA.xy + seaDr(k) + vec2(cos(iA.z), -sin(iA.z)) * 3.0 * sin(tm * 0.31 + iC.y * 2.0);
  vec2 f = c + dv * iA.w; float de = distance(vec3(f.x, base, f.y), uCamPos.xyz);
  float g = uCr.x * smoothstep(iC.x, iC.x * 0.7, distance(c, uCamPos.xz)) * smoothstep(7.0, 30.0, de) * mix(0.12, 1.0, smoothstep(5.0, 17.0, distance(f, uPlayer.xz)));
  if (iC.x > 500.0) g *= smoothstep(228.0, 330.0, distance(c, uCamPos.xz));                    // the great ones sink before the eye is among them
  float up = H * (0.62 + 0.38 * sin(tm * 0.62 + iC.y)) * g;
  vB = iB; vC = iC; vPart = aPos.z; vN = vec3(dv.x, 0.0, dv.y);
  vec3 P;
  if (aPos.z > 0.5) { float y = aPos.y * up; P = vec3(f.x, base + y, f.y); P.xz += dv * 0.20 * y; vS = vec2(aPos.x * iB.x * iA.w, y + H - up); }
  else { vec2 sh = -uMoonDir.xz / max(uMoonDir.y, 0.35) * up * 0.75; P = vec3(f.x, base, f.y); P.xz += sh * aPos.y; vS = vec2(aPos.x * iB.x * iA.w, aPos.y); }
  vP = P; gl_Position = uViewProj * vec4(P, 1.0);
  if (up < 0.06) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = `
#include <frame>
#include <fog>
#include <paper>
#include <seaSheets>
in vec2 vS; in vec3 vP; flat in vec4 vB; flat in vec4 vC; in float vPart; in vec3 vN;
out vec4 oColor;
/** Metres inside a strip whose top is cut in scallops under a long arch (hl half length, H height). */
float crest(vec2 p, float H, float hl, float sc, float sd) {
  float cell = floor(p.x / sc), best = -9.0;
  for (int i = -1; i <= 1; i++) {
    float c = cell + float(i); vec2 h = seaH(vec2(c, floor(sd * 997.0))); float cx = (c + 0.5 + (h.x - 0.5) * 0.3) * sc, r = sc * (0.52 + 0.22 * h.y);
    float env = H * (1.0 - pow(min(abs(cx) / hl, 1.0), 2.6)) * (0.78 + 0.22 * h.x), cy = env - r;
    best = max(best, r - length(vec2(p.x - cx, p.y - min(p.y, cy))));
  }
  return min(best, (hl - abs(p.x)) * 0.7);
}
void main() {
  float W = wbWhite(), nt = seaHour().y, lowS = seaHour().x;
  // under an upper sheet? (the deck itself keeps no depth)
  int k = int(vB.w + 0.5); vec3 ro = uCamPos.xyz, v = vP - ro; float open = 1.0;
  for (int j = 0; j < 2; j++) { if (j >= k) break; float y = TOP - GAP * float(j); if (ro.y > y) { vec2 q = ro.xz + v.xz * ((y - ro.y) / min(v.y, -1e-3)); open *= 1.0 - smoothstep(-0.4, 0.4, sheetAt(q - seaDr(j), j)); } }
  if (open < 0.01) discard;
  if (vPart < 0.5) { float a = 0.20 * clamp(1.0 - vS.y, 0.0, 1.0) * (1.0 - smoothstep(0.7, 1.0, abs(vS.x) / (vB.x * (vC.x > 500.0 ? 66.0 : 26.0)))) * open; oColor = vec4(mix(vec3(0.16, 0.24, 0.42), vec3(0.06, 0.05, 0.16), nt) * W * a, a); return; }
  float H = vB.y, hl = max(vC.z * 1.5, vB.x * (vC.x > 500.0 ? 66.0 : 26.0)), fw = max(length(vec2(length(dFdx(vS)), length(dFdy(vS)))) * 0.72, 1e-3);
  float d0 = crest(vS, H, hl, vC.z, vB.z), d1 = crest(vS + vec2(vC.z * 0.45, H * 0.27), H, hl * 1.02, vC.z * 1.25, vB.z + 0.31);
  float a0 = smoothstep(-0.7 * fw, 0.7 * fw, d0), a1 = smoothstep(-0.7 * fw, 0.7 * fw, d1), a = max(a0, a1);
  if (a * open < 0.02) discard;
  int f0 = vC.w < 0.5 ? 0 : vC.w < 1.5 ? 1 : 2, b0 = vC.w < 0.5 ? 2 : vC.w < 1.5 ? 3 : 0;     // white before blue, pale before deep, blue before white
  vec3 cf = uSeaInk[f0].rgb, cb = uSeaInk[b0].rgb;
  float th = max(0.16, fw * 1.4), near = 1.0 - smoothstep(0.10, 0.35, fw);
  if (near > 0.0) {
    vec2 m = vS / vec2(2.6, 2.6); cf *= 1.0 - 0.13 * wbSeigaiha(m) * near * step(0.35, vB.z) * smoothstep(0.1, 0.4, d1);
    float r0 = abs(fract(d0 / 0.62) - 0.5) * 0.62; cb *= 1.0 - 0.14 * smoothstep(0.24, 0.30, r0) * step(0.4, d0) * step(d0, 2.4) * near;   // rings printed along the edge, one inside the other
  }
  cb *= 1.0 - 0.24 * (1.0 - a1) * exp(min(d1, 0.0) / 0.55);                                                       // the front sheet's shade on the back one
  cb = mix(cb, cb * 1.10 + 0.06, 1.0 - smoothstep(th * 0.6, th, d0)); cf = mix(cf, cf * 1.10 + 0.06, 1.0 - smoothstep(th * 0.6, th, d1));
  vec3 c = mix(cb, cf, a1);
  c *= 1.0 + (wbSheet(vS * 0.35).x - 0.5) * 0.14 * near;
  vec3 N = normalize(vN); if (dot(N, v) > 0.0) N = -N;
  vec3 deep = mix(mix(vec3(0.66, 0.80, 0.90), vec3(0.90, 0.78, 0.84), lowS), vec3(0.66, 0.66, 0.84), nt);
  c *= mix(deep, vec3(1.0), smoothstep(-0.25, 0.45, dot(N, uMoonDir.xyz))) * W;
  c = wbFog(c, vP);
  a *= open; oColor = vec4(max(c, vec3(0.0)) * a, a);
}`;
const STRIP = (() => {
  const p = [], idx = [];
  for (let part = 0; part < 2; part++) {
    const o = p.length / 3;
    for (let i = 0; i <= SEG; i++) p.push(i / SEG * 2 - 1, 0, part, i / SEG * 2 - 1, 1, part);
    for (let i = 0; i < SEG; i++) { const a = o + i * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  }
  return { pos: new Float32Array(p), idx: new Uint16Array(idx) };
})();

// ------------------------------------------------------------------ where they stand
const SETS = [{ S: 39, r: 26, span: 1.05, H: [3.0, 7.4], reach: 300, sc: 4.2, p: 0.92 }, { S: 126, r: 66, span: 0.92, H: [5, 8.5], reach: 1050, sc: 9, p: 0.58 }];
// what stands in a cell of the lattice never changes (its own sheet carries it): kept, so a rebuild asks only for the new cells
const CK = new Int32Array(6 * 4096).fill(0x7fffffff), CV = new Int8Array(6 * 4096);
const buf = new Float32Array(MAXN * NF), out = new Float32Array(MAXN * NF), key = new Float32Array(MAXN), ord = new Int16Array(MAXN), dr = new Float32Array(12), uCr = new Float32Array(4);
const DBG = { off: false, n: 0 };
let g = null, V = null, P = null, I = null, M = null, n = 0, lx = 1e9, lz = 1e9, lt = -1e9, F = [0, 1];
const ST = { blend: 'premul', depthTest: true, depthFunc: 'lequal', depthWrite: true, cull: 'none', offset: null };
function place(frame) {
  const e = V.camera.eye, wx = F[0], wz = F[1], fx = -wx, fz = -wz, px = -fz, pz = fx, az = Math.atan2(fx, fz), low = V.q.index === 0;
  n = 0;
  for (let s = 0; s < 2; s++) {
    const T = SETS[s], du = T.S * 0.62, dv = T.S * 1.15, reach = T.reach * (low && s === 0 ? 0.6 : 1), NU = Math.ceil(reach / du), NW = Math.ceil(reach / dv);
    for (let k = 0; k < 3; k++) {                                   // on whichever sheet lies open there
      const ox = e[0] - dr[k * 2], oz = e[2] - dr[k * 2 + 1], ju = Math.round((ox * fx + oz * fz) / du), jv = Math.round((ox * px + oz * pz) / dv);
      for (let a = -NU; a <= NU; a++) for (let b = -NW; b <= NW; b++) {
        if (n >= MAXN) return;
        const i = ju + a, j = jv + b, u = i * du, w = (j + (i & 1) * 0.5) * dv, cx = fx * u + px * w, cz = fz * u + pz * w;      // staggered rows, square to the wind
        const x = cx + fx * T.r, z = cz + fz * T.r, dist = Math.hypot(cx - ox, cz - oz);
        if (dist > reach || (s === 1 && dist < 220)) continue;
        const h = CP.seaH(i + 700 + s * 1300, j + k * 57); if (h[0] > T.p) continue; const h1 = h[1];
        const slot = (s * 3 + k) * 4096 + ((i & 63) << 6 | (j & 63)), id = i * 65536 + j;
        if (CK[slot] !== id) {
          const g55 = T.r * 0.55, g8 = T.r * 0.8;
          CK[slot] = id; CV[slot] = CP.sheetAt(x, z, k) >= 5 && CP.sheetAt(cx + fx * g55 + px * g8, cz + fz * g55 + pz * g8, k) >= 2 && CP.sheetAt(cx + fx * g55 - px * g8, cz + fz * g55 - pz * g8, k) >= 2 ? 1 : 0;
        }
        if (!CV[slot]) continue;
        if (k > 0 && CP.sheetAt(x + dr[k * 2] - dr[0], z + dr[k * 2 + 1] - dr[1], 0) > -6) continue;
        if (k > 1 && CP.sheetAt(x + dr[4] - dr[2], z + dr[5] - dr[3], 1) > -6) continue;
        const q = CP.seaH(i * 3 + 11, j * 5 + k), o = n * NF;
        buf[o] = cx; buf[o + 1] = cz; buf[o + 2] = az + (q[0] - 0.5) * 0.5; buf[o + 3] = T.r * (0.86 + 0.24 * h1);
        buf[o + 4] = T.span * (0.62 + 0.42 * q[1]); buf[o + 5] = T.H[0] + (T.H[1] - T.H[0]) * h1 * (0.4 + 0.6 * h1); buf[o + 6] = q[0]; buf[o + 7] = k;
        buf[o + 8] = reach; buf[o + 9] = i * 1.9 + q[1] * 1.6; buf[o + 10] = T.sc * (0.85 + 0.4 * q[1]); buf[o + 11] = q[0] < 0.5 ? 0 : q[0] < 0.8 ? 1 : 2;
        const wx0 = x + dr[k * 2] - e[0], wz0 = z + dr[k * 2 + 1] - e[2]; key[n] = wx0 * wx0 + wz0 * wz0; n++;
      }
    }
  }
}
WB.seaCrests = {
  debug: DBG, get count() { return n; }, drift: dr,
  init(gg, VV) {
    g = gg; V = VV; lx = 1e9;
    P = g.program('sky.crests', VS, FS);
    I = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], MAXN); M = g.mesh(STRIP, { instances: I });
  },
  update(frame) {
    if (!g) return;
    const env = V.env, wl = Math.hypot(env.windDir[0], env.windDir[1]) || 1; F[0] = env.windDir[0] / wl; F[1] = env.windDir[1] / wl;
    CP.drift(frame.time, F[0], F[1], dr);
    const e = V.camera.eye, up = 1 - Math.min(1, Math.max(0, (e[1] - CP.TOP - 130) / 190)); uCr[0] = up;
    if (up <= 0 || DBG.off) { n = 0; lx = 1e9; return; }
    if (Math.hypot(e[0] - lx, e[2] - lz) < 9 && Math.abs(frame.time - lt) < 0.7) return;
    lx = e[0]; lz = e[2]; lt = frame.time;
    place(frame);
    for (let i = 0; i < n; i++) ord[i] = i;
    for (let i = 1; i < n; i++) { const v = ord[i], kv = key[v]; let j = i - 1; while (j >= 0 && key[ord[j]] < kv) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }
    for (let i = 0; i < n; i++) for (let j = 0, o = ord[i] * NF; j < NF; j++) out[i * NF + j] = buf[o + j];
    I.update(out, n); DBG.n = n;
  },
  draw() {
    if (!g || !n || DBG.off) return;
    g.state(ST); P.use(); P.set('uSeaDr', dr); P.set('uSeaInk', WB.sky.seaInk); P.set('uCr', uCr); M.draw(n);
  },
  dispose() { if (M) { M.dispose(); I.dispose(); } M = I = null; g = null; n = 0; },
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
