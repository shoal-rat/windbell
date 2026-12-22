/* slot `life` (owner cast) — the creatures of WB.life drawn as ORIGAMI: birds, beasts, pond fish, butterflies, the ox of 牛郎 and the leopard of 山鬼, the great
   fish 鲲 in the sea of cloud, and the townsfolk of 浮灯集 (paper cards, src/render/cast/folk.js). Bodies: src/render/life-mesh.js (flat facets with hinges); every part is
   turned in the vertex shader (wing beats about the wing crease, gaits, heads that follow her, sitting, folding up) from the light state of the sim.
   Draws: air birds · ground animals · 鲲 · wind things (life-wind.js) · sprites — ≤ 5 on high, 3 on low; the townsfolk ride in the one card draw of cards.js; shadows: the near
   prefix of the ground list, cascade 0 only. One paper a facet, lit flat (wbShadePaper), creases a shade lighter; the back of a single sheet is white. docs/api/life.md. */
(function (root) {
'use strict';
const WB = root.WB, V = WB.view, LM = WB.lifeMesh;
const TAU = Math.PI * 2;

const VS = `
#include <frame>
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec2 aUv;
layout(location=4) in vec4 iA;   // world xyz, yaw
layout(location=5) in vec4 iB;   // pitch, bank, size, group
layout(location=6) in vec4 iC;   // phase, amp, pose (fold | sit | out), flag (span | antlers | bound gait)
layout(location=7) in vec4 iD;   // head yaw, head pitch, tail, vari
layout(location=8) in vec4 iE;   // the paper of this one, glow
layout(location=9) in vec4 aPiv; // hinge xyz, t along the part
layout(location=10) in vec4 aEx; // thin radius, coat, glow mask, reverse
centroid out vec3 vP; centroid out vec3 vN; out vec3 vR; out vec3 vB; out vec3 vL; flat out vec4 vCol; flat out vec4 vEx; flat out vec4 vTint; flat out float vG;
mat3 rX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
void turn(inout vec3 p, inout vec3 n, vec3 o, mat3 R) { p = o + R * (p - o); n = R * n; }
const float TAU = 6.2831853;
void main() {
  float code = aUv.x, grp = floor(code / 16.0 + 0.01), part = code - grp * 16.0, s = aUv.y;
  if (abs(grp - iB.w) > 0.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec3 p = aPos, n = aNrm, pv = aPiv.xyz; float t = aPiv.w;
  float ph = iC.x, amp = iC.y, pose = iC.z, flag = iC.w, tm = uTime.x + iD.w * 37.0;
  if (grp < 2.5 || abs(grp - 11.0) < 0.5 || grp > 13.5) {
    // ---------------- birds: 0 crane · 11 egret · 1 small (bluebird, finch, kite) · 2 paper crane · 14 butterfly
    float fold = clamp(pose, 0.0, 1.0), fly = 1.0 - fold; bool wader = grp < 0.5 || abs(grp - 11.0) < 0.5;
    if (grp > 14.5) { if (part == 2.0) turn(p, n, pv, rZ(s * (0.1 + 0.42 * sin(ph + t * 2.2)))); } // 15 dragonfly: four leaves that shiver, hind pair behind the fore pair
    else if (grp > 13.5) { if (part == 2.0) turn(p, n, pv, rZ(s * (0.35 + 0.95 * sin(ph)))); }
    else if (grp > 1.5 && grp < 2.5) { if (part == 2.0) turn(p, n, pv, rZ(s * (0.5 * sin(ph) + 0.15))); }
    else if (part == 2.0 || part == 3.0) {
      // the wing beats about its crease at the shoulder, the outer sheet follows on the second crease; at rest it folds flat along the flank
      vec3 sh = wader ? vec3(0.12 * s, 1.08, 0.12) : vec3(0.022 * s, 0.07, 0.02), q = vec3(abs(p.x) - abs(sh.x), p.y - sh.y, p.z - sh.z);
      float span = wader ? 1.0 : flag, u = wader ? 1.0 : 0.115; p.x = sh.x + (p.x - sh.x) * span; pv.x = sh.x + (pv.x - sh.x) * span;
      float flap = amp * (0.95 * sin(ph) + 0.12);
      if (part == 3.0) turn(p, n, pv, rZ(s * (amp * 0.62 * sin(ph - 1.0) - 0.06)));
      turn(p, n, sh, rZ(s * (flap + 0.09)));
      float hang = clamp(0.5 - q.z / (0.7 * u), 0.0, 1.0); vec3 fo = vec3(s * (abs(sh.x) + u * (0.045 + 0.05 * hang) - max(0.0, q.x - 0.5 * u) * 0.16), sh.y + 0.05 * u - hang * 0.28 * u + q.y * 0.3, sh.z + 0.06 * u - q.x * 0.6 - hang * 0.05 * u);
      p = mix(p, fo, smoothstep(0.0, 1.0, fold));
    } else if (part == 1.0) {
      float hp = iD.y - fly * (wader ? 1.3 : 0.25), w = mix(mix(0.35, 1.0, t), 1.0, wader ? fly : 0.0);
      turn(p, n, pv, rY(iD.x * w) * rX(-hp * w));
    } else if (part == 5.0) {
      turn(p, n, pv, rX(fly * 1.45 + fold * amp * 0.5 * sin(ph + s * 1.5708)));
    } else if (part == 4.0) turn(p, n, pv, rX(-0.18 * amp * sin(ph + 1.0) * fly + fold * 0.25));
  } else if (grp < 7.5 || grp > 11.5) {
    // ---------------- beasts: 3 deer · 4 fox · 5 hare · 6 squirrel · 7 cat · 12 leopard · 13 ox
    bool feline = grp > 6.5 && grp < 12.5, ox = grp > 12.5;
    float bk = max(smoothstep(0.55, 0.85, amp), step(0.5, flag) * step(4.5, grp) * step(grp, 6.5));
    float hipY = grp < 3.5 ? 0.9 : grp < 4.5 ? 0.36 : grp < 5.5 ? 0.16 : grp < 6.5 ? 0.08 : grp < 7.5 ? 0.22 : ox ? 0.95 : 0.638;
    float hipZ = grp < 3.5 ? -0.38 : grp < 4.5 ? -0.24 : grp < 5.5 ? -0.1 : grp < 6.5 ? -0.05 : grp < 7.5 ? -0.16 : ox ? -0.62 : -0.464;
    float sitP = clamp(pose, 0.0, 1.0), sitA = (grp < 3.5 || ox ? 0.0 : grp < 4.5 ? 0.62 : grp < 5.5 ? 0.25 : grp < 6.5 ? 0.65 : 0.72) * sitP;
    float drop = sitP * hipY * (grp < 5.5 ? 0.55 : 0.45);
    vec3 hip = vec3(0.0, hipY, hipZ);
    if (part == 2.0 || part == 3.0) {
      bool front = part == 2.0;
      if (front && sitP > 0.0) { // straight fore legs that reach the ground under a raised chest
        vec3 q = hip + rX(-sitA) * (pv - hip); float k = (q.y - drop) / max(pv.y, 1e-3);
        p.y = pv.y + (p.y - pv.y) * k;
      }
      float o = front ? (s > 0.0 ? 0.0 : 0.5) : (s > 0.0 ? 0.75 : 0.25);
      float ob = front ? (s > 0.0 ? 0.0 : 0.1) : (s > 0.0 ? 0.55 : 0.65);
      float a = ph + mix(o, ob, bk) * TAU;
      float swing = 0.62 * amp * sin(a), lift = max(0.0, cos(a)) * amp * (1.15 + 0.05 * bk);
      vec3 kn = vec3(pv.x, pv.y * 0.5, pv.z);
      if (p.y < kn.y - 1e-4) turn(p, n, kn, rX(front ? lift * 1.2 : -lift * 1.0 + sitP * 2.2));
      turn(p, n, pv, rX(swing + (front ? sitA : -sitP * 1.25)));
    } else if (part == 1.0 || part == 6.0 || part == 5.0) {
      float hp = iD.y * (grp < 3.5 ? 1.5 : 1.0), w = part == 1.0 ? mix(0.4, 1.0, t) : 1.0;
      if (part == 6.0 && flag < 0.5) p = pv;   // antlers: the stag only
      vec3 nk = grp < 3.5 ? vec3(0.0, 1.02, 0.4) : grp < 4.5 ? vec3(0.0, 0.42, 0.2) : grp < 5.5 ? vec3(0.0, 0.25, 0.1) : grp < 7.5 ? vec3(0.0, 0.26, 0.15) : ox ? vec3(0.0, 1.15, 0.72) : vec3(0.0, 0.754, 0.435);
      if (part == 5.0) { float tw = step(0.93, sin(tm * 0.9)) * sin(tm * 21.0) * 0.25; turn(p, n, pv, rZ(s * tw) * rX(-0.5 * bk * amp)); }
      turn(p, n, nk, rY(iD.x * w) * rX((sitA * 0.95 - hp) * w));   // the face stays level when the body sits up
    } else if (part == 4.0) {
      float sway = sin(tm * (feline ? 1.7 : 1.1)) * (feline || abs(grp - 4.0) < 0.5 ? 0.35 : 0.15) * (1.0 - 0.5 * iD.z);
      turn(p, n, pv, rY(sway * mix(0.4, 1.0, t)) * rX(-iD.z * (grp < 3.5 ? 1.1 : 0.45) + 0.12 * amp * sin(ph * 2.0) + (feline ? 0.0 : 0.05 * sin(tm))));
    } else p.xy += (p.xy - vec2(0.0, hipY)) * 0.018 * sin(tm * 1.6) * (1.0 - amp);   // it breathes: the folds of the barrel open a little
    // the body: bob and rock with the gait, sit on the haunches
    p.y += amp * (0.025 + 0.1 * bk) * hipY * abs(sin(ph));
    turn(p, n, hip, rX(-sitA - bk * amp * 0.12 * sin(ph + 0.8)));
    p.y -= drop;
  } else if (grp < 8.5 || grp > 9.5) {
    // ---------------- fish: 8 koi · 10 the great fish. The swimming wave moves whole creases, the sheets between them stay flat
    bool kun = grp > 9.5; float len = kun ? 150.0 : 0.54, k = kun ? 0.42 : 1.0;
    float wv = sin(ph - t * 5.0) * (0.03 + 0.14 * t * t) * (0.35 + amp) * len * k;
    if (kun) p.y += 5.0 * sin(ph * 0.5 - t * 3.0) * (0.2 + t * t);
    if (kun && part == 2.0) {
      // side fins: a fan of pleats that opens and closes on every stroke; at the leap it grows into a wing (鹏)
      vec3 d = p - pv; float l = length(d.xz), a = atan(-d.z, s * d.x), wing = smoothstep(0.42, 1.0, pose), op = mix(0.68 + 0.32 * sin(ph * 0.5), 1.05, wing);
      a = mix(1.5, a, op) - 0.42 * wing; l *= 1.0 + 1.1 * wing; d = vec3(s * cos(a) * l, d.y * mix(2.6, 1.0, clamp(op, 0.0, 1.0)), -sin(a) * l);
      p = pv + rZ(s * (-0.16 + 0.24 * sin(ph * 0.7) * (1.0 + 1.6 * wing) + 0.3 * wing)) * d;
    } else if (kun && part == 4.0) { float op = 0.78 + 0.22 * sin(ph * 0.5 + 2.0); p.x *= op; p.y = 0.6 + (p.y - 0.6) * op; }
    p.x += wv;
    if (!kun && part == 2.0) turn(p, n, pv + vec3(wv, 0.0, 0.0), rZ(s * (0.1 + 0.4 * sin(ph * 1.3))));
  } else {
    // ---------------- frog: sits folded; the jump unfolds the hind legs; the throat breathes
    if (part == 3.0) { p.z -= (1.0 - pose) * 0.03 * smoothstep(0.03, 0.0, p.y); turn(p, n, pv, rX(-(1.0 - pose) * 1.3)); }
    if (part == 7.0) p = pv + (p - pv) * (1.0 + 0.4 * max(0.0, sin(ph * 3.0)));
    if (part == 1.0) turn(p, n, pv, rY(iD.x));
  }
  // thin parts (legs, necks, bills, antlers) never drop under ~0.8 px: they thicken with distance instead of flickering
  float size = iB.z;
  if (aEx.x > 0.0) { float dist = length(iA.xyz - uCamPos.xyz), px = 2.0 / (uProj[1][1] * uScreen.y); p += n * max(0.0, 0.8 * dist * px / max(size, 1e-3) - aEx.x); }
  mat3 R = rY(iA.w) * rX(-iB.x) * rZ(iB.y);
  vec3 P = iA.xyz + R * (p * size); int c = gl_VertexID % 3;
  vP = P; vR = P - uCamPos.xyz; vN = R * n; vB = vec3(c == 0, c == 1, c == 2); vL = aPos; vCol = aCol; vEx = aEx; vTint = iE; vG = grp;
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const FS = `
#include <lighting>
#include <fog>
#include <noise>
#include <paper>
centroid in vec3 vP; centroid in vec3 vN; in vec3 vR; in vec3 vB; in vec3 vL; flat in vec4 vCol; flat in vec4 vEx; flat in vec4 vTint; flat in float vG;
out vec4 oColor;
void main() {
#ifdef SHADOW
  oColor = vec4(0.0);
#else
  float nl2 = dot(vN, vN);   // [orch] guarded: a zero normal on a sliver never reaches the light
  vec3 N = wbFacet(vR, nl2 > 1e-10 ? vN * inversesqrt(nl2) : vec3(0.0, 1.0, 0.0));
  bool kun = vG > 9.5 && vG < 10.5, back = vEx.w > 0.5 && !gl_FrontFacing;
  vec3 a = vEx.y > 0.01 ? vTint.rgb * vEx.y : vCol.rgb; if (back) a = mix(vec3(0.88, 0.87, 0.83), a, 0.12);
  if (kun && vCol.a > 0.25 && vCol.a < 0.75) { vec2 q = vec2(vL.z, abs(vL.x) + (16.0 - vL.y) * 0.7) / 8.5; a = mix(a, vec3(0.42, 0.62, 0.86), 0.62 * wbSeigaiha(vec2(q.x, -q.y))); }   // the waves printed on the back
  // the crease: a hair of lighter paper where two facets meet, gone when a facet is only a few pixels
  float e = min(vB.x, min(vB.y, vB.z)), fw = max(fwidth(e), 1e-5); a = mix(a, vec3(0.9, 0.89, 0.85), 0.34 * step(0.25, vCol.a) * (1.0 - smoothstep(0.55, 1.5, e / fw)) * (1.0 - smoothstep(0.05, 0.13, fw)));
  a = clamp(wbDye(a, wbSheet((vL.xy + vL.z * 0.7) * (kun ? 0.05 : 1.4))), 0.0, 0.92);
  // own glow (the guide bird's breast, the paper cranes): emissive in rig units × the hour's glow gain
  float gl = clamp(vEx.z, 0.0, 1.0) * max(vTint.w, 0.0); vec3 emis = gl > 0.0 ? (vG > 1.5 ? vec3(1.0, 0.72, 0.42) : vec3(0.35, 0.78, 1.0)) * gl * 1.6 * wbGlowGain() : vec3(0.0);
  if (vG > 1.5 && vG < 2.5) emis += a * 0.35 * wbNight() * wbGlowGain();
  vec3 c = wbShadePaper(a, N, vP, 1.0, vEx.w > 0.5 || (vG > 1.5 && vG < 2.5) ? 0.7 : 0.12, emis);
  // printed paper keeps its colour in the shade: half of the light is the light of the hour laid flat on the facet (as on the people's cards)
  float up = N.y * 0.5 + 0.5; c = mix(c, a * wbWhite() * mix(1.0, 0.5, wbNight()) * (0.66 + 0.2 * up + 0.16 * clamp(dot(N, uKeyDir.xyz), 0.0, 1.0)) + emis, 0.6);
  oColor = vec4(min(max(wbFog(c, vP), 0.0), 1024.0), 1.0);
#endif
}`;
// soft round sprites: glows (additive: a = 0) and far specks (premultiplied dark)
const SPR_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 iA;  // xyz, world radius
layout(location=5) in vec4 iB;  // rgb, alpha (0 = additive glow)
layout(location=6) in vec4 iC;  // min px radius, intensity, unused, unused
out vec2 vQ; out vec4 vC; out float vI; out vec3 vP;
void main() {
  float dist = length(iA.xyz - uCamPos.xyz), px = 2.0 / (uProj[1][1] * uScreen.y);
  float r = max(iA.w, iC.x * dist * px);
  vec3 right = vec3(uView[0][0], uView[1][0], uView[2][0]), up = vec3(uView[0][1], uView[1][1], uView[2][1]);
  vec3 P = iA.xyz + (right * aPos.x + up * aPos.y) * r;
  // a speck smaller than its minimum keeps its ink: coverage falls with the true size
  float cover = clamp(iA.w / max(r, 1e-4), 0.0, 1.0);
  vQ = aPos.xy; vC = iB; vI = iC.y * (iB.a > 0.0 ? mix(0.35, 1.0, cover) : mix(0.55, 1.0, cover)); vP = iA.xyz;
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const SPR_FS = `
#include <frame>
#include <fog>
in vec2 vQ; in vec4 vC; in float vI; in vec3 vP;
out vec4 oColor;
void main() {
  // [orch] 8t: a dot of lit tissue on a larger, paler one, both cut clean (no soft ball); a far flyer is one cut speck
  float d = length(vQ); if (d > 1.0) discard;
  float e = max(fwidth(d), 1e-3) * 1.2, rim = smoothstep(1.0, 1.0 - e, d), core = smoothstep(0.46 + e, 0.46, d);
  float fog = 1.0 - wbFogAmount(vP);
  if (vC.a > 0.0) { float a = 0.5 * rim * vC.a * vI * fog; oColor = vec4(vC.rgb * a, a); }
  else oColor = vec4(vC.rgb * (0.16 * rim + 0.55 * core) * vI * fog * wbGlowGain(), 0.0);
}`;

// ------------------------------------------------------------------ per kind: mesh, group, tint, glow
const K = WB.life ? WB.life.KIND : {};
const G = LM.GROUP;
const PA = LM.paper, WHITE = PA.crane;
const TINT = { finch: [PA.finch, PA.sparrow, PA.finch, PA.sparrow], paper: [PA.paper, PA.koi, PA.blue, PA.gold, PA.pink], cat: [PA.catO, PA.cat, PA.catK, PA.catO, PA.cat, PA.catO], koi: [PA.koi, PA.koi, PA.koiG, PA.koi, PA.catK, PA.koiG], fly: [PA.fly, PA.fly2, PA.fly3, PA.koi, PA.crane] };
const pick = (T, v) => T[Math.min(T.length - 1, (v * T.length) | 0)];
/** Drawn size over the sim's size: a third larger than life, the smallest more (they are found by eye). */
const BIG = { crane: 1.4, egret: 1.1, bluebird: 2.3, finch: 1.9, kite: 5.4, paper: 1.7, deer: 1.3, fox: 1.55, hare: 1.55, squirrel: 1.7, cat: 1.5, koi: 1.75, frog: 2.4 };
const RAD = { crane: 1.7, egret: 1.1, bluebird: 0.28, finch: 0.2, kite: 0.9, paper: 0.26, deer: 1.4, fox: 0.9, hare: 0.5, squirrel: 0.35, cat: 0.5, koi: 0.5, frog: 0.14 };
const FAR = { crane: 2600, egret: 520, bluebird: 220, finch: 190, kite: 2400, paper: 260, deer: 420, fox: 300, hare: 220, squirrel: 130, cat: 200, koi: 140, frog: 70 };

// ------------------------------------------------------------------ module state
let g = null, prog = null, progS = null, sprP = null, meshAir = null, meshGnd = null, meshKun = null, meshSpr = null;
let IA = null, IG = null, IK = null, IS = null;
const MAXA = 220, MAXG = 200, MAXS = 260, ST = 20;
const bufA = new Float32Array(MAXA * ST), bufG = new Float32Array(MAXG * ST), bufK = new Float32Array(ST), bufS = new Float32Array(MAXS * 12);
const tmpA = new Float32Array(ST);
let nA = 0, nG = 0, nS = 0, nAnear = 0, nGnear = 0, kunOn = false, nF = 0;
const ordA = new Float32Array(MAXA), ordG = new Float32Array(MAXG);
const S_SHADOW = 70; // m: creatures nearer than this cast shadows (cascade 0)
let stSpr = null, stTwo = null;

function addExtra(gl, mesh, data) {
  gl.bindVertexArray(mesh.vao);
  for (const [key, loc] of [['piv', 9], ['ex', 10]]) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data[key], gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(loc, 0);
    mesh.bufs[key] = b;
  }
  gl.bindVertexArray(null);
}
/** Split the merged creature mesh into the flyers' groups and the ground groups (two draws, few wasted vertices). */
function split(data, keep) {
  const n = data.pos.length / 3, map = new Int32Array(n).fill(-1);
  let m = 0;
  for (let i = 0; i < n; i++) if (keep(Math.floor(data.uv[i * 2] / 16 + 0.01))) map[i] = m++;
  const out = { pos: new Float32Array(m * 3), nrm: new Float32Array(m * 3), col: new Float32Array(m * 4), uv: new Float32Array(m * 2), piv: new Float32Array(m * 4), ex: new Float32Array(m * 4) };
  for (let i = 0; i < n; i++) {
    const j = map[i]; if (j < 0) continue;
    for (let k = 0; k < 3; k++) { out.pos[j * 3 + k] = data.pos[i * 3 + k]; out.nrm[j * 3 + k] = data.nrm[i * 3 + k]; }
    for (let k = 0; k < 4; k++) { out.col[j * 4 + k] = data.col[i * 4 + k]; out.piv[j * 4 + k] = data.piv[i * 4 + k]; out.ex[j * 4 + k] = data.ex[i * 4 + k]; }
    out.uv[j * 2] = data.uv[i * 2]; out.uv[j * 2 + 1] = data.uv[i * 2 + 1];
  }
  const idx = [];
  for (let i = 0; i < data.idx.length; i += 3) { const a = map[data.idx[i]], b = map[data.idx[i + 1]], c = map[data.idx[i + 2]]; if (a >= 0 && b >= 0 && c >= 0) idx.push(a, b, c); }
  out.idx = new Uint32Array(idx); out.bounds = data.bounds;
  return out;
}
let lowTier = false;
const LAYOUT = () => [{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }, { loc: 7, size: 4 }, { loc: 8, size: 4 }];

const mod = {
  name: 'life', slot: 'life', order: 42,
  init(gg) {
    g = gg; const gl = g.gl;
    prog = g.program('wb.life', VS, FS);
    progS = g.program('wb.life', VS, FS, { defines: { SHADOW: true } });
    sprP = g.program('wb.life.spr', SPR_VS, SPR_FS);
    const all = LM.creatures();
    const flies = (q) => q <= 2 || q === G.egret || q === G.fly || q === G.drag, air = split(all, flies), gnd = split(all, (q) => !flies(q));
    IA = g.instances(LAYOUT(), MAXA); IG = g.instances(LAYOUT(), MAXG); IK = g.instances(LAYOUT(), 1);
    meshAir = g.mesh(air, { instances: IA }); addExtra(gl, meshAir, air);
    meshGnd = g.mesh(gnd, { instances: IG }); addExtra(gl, meshGnd, gnd);
    const kd = LM.kun(); meshKun = g.mesh(kd, { instances: IK }); addExtra(gl, meshKun, kd);
    stTwo = Object.assign({}, g.OPAQUE, { cull: 'none' });
    IS = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], MAXS);
    const q = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]) };
    meshSpr = g.mesh(q, { instances: IS });
    stSpr = { blend: 'premul', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none' };
    if (WB.lifeWind) WB.lifeWind.init(g);
  },
  update(frame) {
    const s = frame.sim; nA = nG = nS = 0; kunOn = false;
    if (!s || !s.life || !WB.life) return;
    lowTier = frame.q.name === 'low';
    if (s.frozen || (frame.ui && frame.ui.menu)) WB.life.step(s, 0); // a held picture still has its animals
    pack(frame, s.life, s);
    folkPack(frame, s);
    if (WB.lifeWind) WB.lifeWind.update(frame);
  },
  shadow(pass) {
    if (pass.cascade !== 0) return;
    if (nGnear) { progS.use(); g.state({ cull: 'none' }); meshGnd.draw(nGnear); g.state({ cull: 'back' }); } // ground animals only: one draw (flyers' shadows fall far below them); sheets have two faces
    if (WB.lifeWind) WB.lifeWind.shadow(pass);
  },
  opaque(pass) {
    if (nA || nG || kunOn) {
      g.state(stTwo); prog.use();
      if (nA) meshAir.draw(nA);
      if (nG) meshGnd.draw(nG);
      if (kunOn) meshKun.draw(1);
      g.state(g.OPAQUE);
    }
    if (WB.lifeWind) WB.lifeWind.opaque(pass);
  },
  transparent(pass) {
    if (!nS || (kunOn && lowTier)) return; // low: ≤ 3 draws — the 鲲's surfacing takes the sprites' draw
    g.state(stSpr); sprP.use(); meshSpr.draw(nS);
  },
  dispose() {},
};

// ------------------------------------------------------------------ pack the instances (no allocation)
const lift = (x, z, y) => (WB.ground || WB.fold).lift(x, z, y); // [cast] 8r the sheet as it is drawn (cast/ground.js)
const _wt = { water: 0, waterY: 0 };
/** The sheet of the water over a fish at (x, y, z): its back always lies a little above it, so the coat is seen (the paper of the water is not clear). */
const waterTop = (x, z, y0) => { const W = WB.world, s = W && W.surface ? W.surface(x, z, y0 + 2) : null; if (!s || !s.island || !W.cover) return -1e9; W.cover(s.island, x, z, _wt); return _wt.water > 0.2 ? _wt.waterY : -1e9; };
const sheetY = (x, z, y0) => { const s = WB.world.surface(x, z, y0 + 0.9); if (!s) return null; const y = s.y; return y + lift(x, z, y); };
function put(buf, o, x, y, z, yaw, pitch, bank, size, grp, ph, amp, pose, flag, hy, hp, tail, vari, tr, tg, tb, glow) {
  buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = yaw;
  buf[o + 4] = pitch; buf[o + 5] = bank; buf[o + 6] = size; buf[o + 7] = grp;
  buf[o + 8] = ph; buf[o + 9] = amp; buf[o + 10] = pose; buf[o + 11] = flag;
  buf[o + 12] = hy; buf[o + 13] = hp; buf[o + 14] = tail; buf[o + 15] = vari;
  buf[o + 16] = tr; buf[o + 17] = tg; buf[o + 18] = tb; buf[o + 19] = glow;
}
function spr(x, y, z, r, cr, cg, cb, a, minPx, k) {
  if (nS >= MAXS) return;
  const o = nS++ * 12;
  bufS[o] = x; bufS[o + 1] = y; bufS[o + 2] = z; bufS[o + 3] = r;
  bufS[o + 4] = cr; bufS[o + 5] = cg; bufS[o + 6] = cb; bufS[o + 7] = a;
  bufS[o + 8] = minPx; bufS[o + 9] = k; bufS[o + 10] = 0; bufS[o + 11] = 0;
}
const NAMES = WB.life ? WB.life.NAMES : [];
function pack(frame, L, s) {
  const cam = frame.cam || V.camera, ex = frame.eye || (cam && cam.eye), cx = ex[0], cy = ex[1], cz = ex[2];
  const px = 2 / (frame.proj[5] * frame.height); // radians per pixel
  const low = frame.q.name === 'low', night = frame.env && frame.env.sky ? Math.min(1, Math.max(0, frame.env.sky[14])) : 0;
  let a = 0, gq = 0;
  for (let i = 0; i < L.n; i++) {
    const k = L.kind[i]; if (!k || L.vis[i] <= 0.02) continue;
    const name = NAMES[k], x = L.x[i], y = L.y[i], z = L.z[i];
    const d = Math.hypot(x - cx, y - cy, z - cz);
    if (d > FAR[name] * (low ? 0.6 : 1)) continue;
    const r = RAD[name] * L.size[i];
    if (!frame.cullSphere(x, y, z, r * 2 + 1)) continue;
    const pxs = r / (d * px + 1e-6), vari = L.vari[i], sd = L.seed[i];
    const flyer = k === K.crane || k === K.kite || k === K.egret && L.pose[i] < 0.5 || k === K.paper || k === K.bluebird;
    // the guide's glow: findable from 150 m, by day too
    if (k === K.bluebird) spr(x, y + 0.08, z, 0.16, 0.3, 0.75, 1.0, 0, 3.0, (d < 150 ? 1.0 : 1 - (d - 150) / 10) * (0.8 + 0.2 * Math.sin(frame.time * 3 + sd * 9)) * L.vis[i]);
    if (k === K.paper && d < 140 && night > 0.05) spr(x, y + 0.02, z, 0.22, 1.0, 0.72, 0.42, 0, 1.6, 0.35 * night * (1 - d / 140)); // (by day paper does not shine)
    if (pxs < 2.2) { // too small for a body: a soft speck for flyers, nothing on the ground
      if (flyer && k !== K.bluebird) spr(x, y, z, r * 0.55, k === K.paper ? 0.6 : 0.025, k === K.paper ? 0.58 : 0.025, k === K.paper ? 0.55 : 0.035, 0.85, 1.1, 1);
      continue;
    }
    let grp, size = L.size[i] * BIG[name], c = WHITE, glow = 0, flag = 1, air = true;
    switch (k) {
      case K.crane: grp = G.wader; break;
      case K.egret: grp = G.egret; size *= 0.8; break;
      case K.bluebird: grp = G.small; c = PA.blue; glow = L.vis[i]; break;
      case K.finch: grp = G.small; c = pick(TINT.finch, vari); break;
      case K.kite: grp = G.small; flag = 1.5; c = PA.sparrow; break;
      case K.paper: grp = G.paper; c = pick(TINT.paper, vari); glow = 1; break;
      case K.deer: grp = G.deer; air = false; flag = L.aux[i] > 0.5 ? 1 : 0; c = PA.deer; if (!flag) size *= 0.9; break;
      case K.fox: grp = G.fox; air = false; c = PA.fox; break;
      case K.hare: grp = G.hare; air = false; c = PA.hare; break;
      case K.squirrel: grp = G.squirrel; air = false; c = PA.squirrel; break;
      case K.cat: grp = G.cat; air = false; c = pick(TINT.cat, vari); break;
      case K.koi: grp = G.koi; air = false; c = pick(TINT.koi, vari); break;
      case K.frog: grp = G.frog; air = false; c = PA.frog; break;
      default: continue;
    }
    let pitch = L.pitch[i], pose = L.pose[i], amp = L.amp[i];
    if (k === K.squirrel && pose > 1.5) { pitch = 1.45; pose = 0; } // on the trunk, head up
    if (k === K.frog && pose < 0.5) pitch = 0.5;
    let gdy = 0; if (!air && d < 50 && WB.world && (k === K.deer || k === K.fox || k === K.hare || k === K.cat || k === K.squirrel) && L.pose[i] < 1.5) { // [cast] 8r all four feet on the folded sheet: its height before and behind her, not only under her middle
      const l = (k === K.deer ? 0.42 : k === K.fox || k === K.cat ? 0.2 : 0.1) * size, sy = Math.sin(L.yaw[i]) * l, cy2 = Math.cos(L.yaw[i]) * l, h1 = sheetY(x + sy, z + cy2, y), h0 = sheetY(x - sy, z - cy2, y);
      if (h1 !== null && h0 !== null && Math.abs(h1 - h0) < l * 1.6) { pitch = Math.atan2(h1 - h0, 2 * l); gdy = (h1 + h0) / 2 - y - lift(x, z, y); if (gdy > 0.25 || gdy < -0.25) gdy = 0; }
      if (d < 28 && WB.actors && WB.actors.contact2) WB.actors.contact2(x, y + lift(x, z, y) + gdy, z, r * (k === K.deer ? 0.5 : 0.62)); }
    const vis = L.vis[i], yd = k === K.koi ? Math.max(y + 0.185 + 0.22 * sd, d < 60 ? waterTop(x, z, y) + 0.045 : -1e9) : k === K.frog ? y : y + lift(x, z, y) + gdy; // koi swim IN the sheet of the water: the back above it, the belly below; frightened ones dive under it
    if (air) {
      if (a >= MAXA) continue;
      put(tmpA, 0, x, yd, z, L.yaw[i], pitch, L.bank[i], size * vis, grp, L.ph[i], amp, pose, flag, L.hyaw[i], L.hpitch[i], L.tail[i], vari, c[0], c[1], c[2], glow);
      ordA[a] = d; bufA.set(tmpA, a * ST); a++;
    } else {
      if (gq >= MAXG) continue;
      put(tmpA, 0, x, yd, z, L.yaw[i], pitch, L.bank[i], size * vis, grp, L.ph[i], amp, pose, flag, L.hyaw[i], L.hpitch[i], L.tail[i], vari, c[0], c[1], c[2], glow);
      ordG[gq] = d; bufG.set(tmpA, gq * ST); gq++;
    }
  }
  a = roofPack(frame, s, flyPack(frame, s, a, cx, cy, cz), cx, cy, cz); gq = pets(frame, s, gq, cx, cy, cz);
  nA = a; nG = gq;
  nAnear = 0; // flyers cast no shadow (one shadow draw: the ground animals)
  nGnear = low ? 0 : nearFirst(bufG, ordG, nG);
  if (nA) IA.update(bufA, nA);
  if (nG) IG.update(bufG, nG);
  // the 鲲
  const kk = L.kun;
  if (Math.hypot(kk.x - cx, kk.z - cz) < 3200 && frame.cullSphere(kk.x, kk.y, kk.z, 110)) {
    put(bufK, 0, kk.x, kk.y, kk.z, kk.yaw, kk.pitch, kk.bank || 0, 1, G.kun, kk.ph, 0.6 + 0.6 * kk.out - 1.0 * (kk.bird || 0), kk.out, 1, 0, 0, 0, 0.5, 1, 1, 1, 0);
    IK.update(bufK, 1); kunOn = true;
  }
  if (nS) IS.update(bufS, nS);
}
/** Move instances nearer than S_SHADOW to the front (stable enough; the shadow pass draws that prefix). */
function nearFirst(buf, ord, n) {
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (ord[i] >= S_SHADOW) continue;
    if (i !== j) {
      tmpA.set(buf.subarray(i * ST, i * ST + ST));
      buf.copyWithin(i * ST, j * ST, j * ST + ST); buf.set(tmpA, j * ST);
      const t = ord[i]; ord[i] = ord[j]; ord[j] = t;
    }
    j++;
  }
  return j;
}

// ------------------------------------------------------------------ butterflies, the ox, the leopard: seen, not simulated
const CELL = 10, NF = 5, flyC = new Map(), wet = new Set(), _q = [0, 0, 0], _cv = {};
const hashF = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
/** By day: every cell of 10 m holds at most one butterfly, over water a dragonfly that stands in the air and darts (functions of the place and the clock). */
function flyPack(frame, s, a, cx, cy, cz) {
  const night = frame.env ? frame.env.night || 0 : 0; if (night > 0.35 || !s || s.phase === 'fight') return a;
  const W = WB.world, i0 = Math.round(s.p.pos.x / CELL), k0 = Math.round(s.p.pos.z / CELL), t = s.clock || 0; let left = 1; // one new cell a frame
  for (let di = -NF; di <= NF && a < MAXA; di++) for (let dk = -NF; dk <= NF && a < MAXA; dk++) {
    const i = i0 + di, k = k0 + dk, h = hashF(i * 1.7, k * 2.3); if (h > 0.45) continue; const key = (i + 4096) * 8192 + k + 4096; let y = flyC.get(key);
    if (y === undefined) { if (!left) continue; left--; const g0 = W.surface(i * CELL, k * CELL, s.p.pos.y + 6); y = g0 && Math.abs(g0.y - s.p.pos.y) < 25 ? g0.y : NaN; if (flyC.size > 600) { flyC.clear(); wet.clear(); } if (y === y) { W.cover(g0.island, i * CELL, k * CELL, _cv); if (_cv.water > 0.5) { wet.add(key); y = _cv.waterY || y; } else if (h > 0.3) y = NaN; } flyC.set(key, y); }
    if (!(y === y)) continue;
    if (wet.has(key)) { // it stands still, then is somewhere else
      const n0 = Math.floor(t * 0.7 + h * 9), f = t * 0.7 + h * 9 - n0, e = Math.min(1, f * 5), q = e * e * (3 - 2 * e), X = (j) => (hashF(j, h) - 0.5) * 7, Z = (j) => (hashF(h, j) - 0.5) * 7, x0 = X(n0 - 1), x1 = X(n0), z0 = Z(n0 - 1), z1 = Z(n0);
      const x = i * CELL + x0 + (x1 - x0) * q, z = k * CELL + z0 + (z1 - z0) * q, yy = y + 0.75 + 0.35 * hashF(n0, h) + 0.05 * Math.sin(t * 3 + h * 20), d = Math.hypot(x - cx, yy - cy, z - cz); if (d > 50 || !frame.cullSphere(x, yy, z, 0.6)) continue;
      put(tmpA, 0, x, yy, z, Math.atan2(x1 - x0, z1 - z0), 0.1, 0, 2.5, G.drag, t * 31 + h * 9, 1, 0, 1, 0, 0, 0, h, 1, 1, 1, 0); ordA[a] = d; bufA.set(tmpA, a * ST); a++; continue;
    }
    const h2 = hashF(k, i), p = t * (0.35 + 0.25 * h2) + h * 60, r = 1.6 + 2.6 * h2;
    const x = i * CELL + Math.sin(p) * r + Math.sin(p * 2.3) * 0.7, z = k * CELL + Math.cos(p * 0.83) * r + Math.cos(p * 1.9) * 0.6, yy = y + 1.1 + 0.5 * Math.sin(p * 1.7) + 0.12 * Math.sin(t * 7 + h * 30), d = Math.hypot(x - cx, yy - cy, z - cz);
    if (d > 46 || !frame.cullSphere(x, yy, z, 0.5)) continue; const c = pick(TINT.fly, hashF(h, 7.7));
    put(tmpA, 0, x, yy, z, Math.atan2(Math.cos(p) * r + Math.cos(p * 2.3) * 1.6, -Math.sin(p * 0.83) * 0.83 * r - Math.sin(p * 1.9) * 1.1), 0.25 + 0.2 * Math.sin(t * 7 + h * 30), 0, 1.5 + 0.6 * h2, G.fly, t * (13 + 5 * h2) + h * 9, 1, 0, 1, 0, 0, 0, h, c[0], c[1], c[2], 0);
    ordA[a] = d; bufA.set(tmpA, a * ST); a++;
  }
  return a;
}
/** Sparrows in a row on the ridges by day: they hop and look about, and fly up when she comes within 9 m (a function of her distance: they are back when she has gone). */
function roofPack(frame, s, a, cx, cy, cz) {
  if (!WB.life.roofs || (frame.env && frame.env.night > 0.45) || s.phase === 'fight') return a; const P = s.p.pos, t = s.clock || 0, R = WB.life.roofs(), lim = lowTier ? 45 : 80;
  for (let i = 0; i < R.length && a < MAXA - 8; i++) {
    const r = R[i], dx = r.x - cx, dz = r.z - cz; if (dx * dx + dz * dz > lim * lim || !frame.cullSphere(r.x, r.y + 1, r.z, 6)) continue; const h = hashF(r.x, r.z); if (h > 0.7) continue;
    const m = 3 + ((h * 5.7) | 0), c = Math.cos(r.rot), sn = Math.sin(r.rot), hd = Math.hypot(r.x - P.x, r.y - P.y, r.z - P.z), up = Math.max(0, Math.min(1, (9 - hd) / 5));
    for (let j = 0; j < m; j++) {
      const q = hashF(h * 31, j), u = (j - (m - 1) / 2) * 0.46 + (q - 0.5) * 0.2, hop = Math.max(0, Math.sin(t * (1.1 + q) + q * 40) - 0.86) * 0.7, e = up * up * (3 - 2 * up) * (0.7 + 0.6 * q), ang = q * 6.283 + h * 9;
      const x = r.x + c * u + Math.sin(ang) * e * 7, z = r.z - sn * u + Math.cos(ang) * e * 7, y = r.y + hop + e * (4 + 3 * q), k = pick(TINT.finch, q), fly = up > 0.02 ? 1 : 0;
      put(tmpA, 0, x, y, z, fly ? ang : r.rot + (q < 0.5 ? 0.3 : 2.9) + 0.5 * Math.sin(t * 0.5 + q * 30), fly ? 0.35 : 0, 0, 1.9 * (0.9 + 0.25 * q) * (1 - Math.max(0, e - 0.75) * 1.6), G.small, t * 24 + q * 9, fly, 1 - Math.min(1, up * 6), 1, 0.9 * Math.sin(t * (0.7 + q) + q * 50), 0.2 * Math.sin(t * 1.3 + q * 20), 0, q, k[0], k[1], k[2], 0);
      ordA[a] = Math.hypot(x - cx, y - cy, z - cz); bufA.set(tmpA, a * ST); a++;
    }
  }
  return a;
}
const PET = [{ who: 'niulang', g: G.ox, c: 'ox', dx: -1.5, dz: -1.0, size: 1.12, yaw: 1.25 }, { who: 'shangui', g: G.leopard, c: 'leopard', dx: 0.5, dz: -0.95, size: 1.15, yaw: -1.3 }]; // side on to the path: the long body is the picture
const SPOT = [[1, 1], [-1, 1], [2, 0.6], [-2, 0.6], [1.6, -1.6], [-1.6, -1.6]]; // where a companion may stand: the side with level ground wins
/** The two companions stand beside their people; their heads turn to the traveller. In 山鬼's duel the leopard is where the rules put it. */
function pets(frame, s, n, cx, cy, cz) {
  const W = WB.world, t = s.clock || 0, p = s.p;
  for (const e of PET) {
    if (e.spots === undefined) { e.spots = []; for (const q of W.npcs || []) if ((q.who || q.id) === e.who) { const y0 = q.yaw || 0, py = q.pos.y; let best = 1e9, at = null; // [cast] 8r one place beside each place of its person (at home · at the fair), clear of tables and of everybody else
      for (const k0 of q.quest ? [1, 1.5, 2] : [1]) for (const [mx, mz] of SPOT) { const dx = e.dx * mx * k0, dz = e.dz * mz * k0, yw = y0 + e.yaw * mx / Math.abs(mx), x = q.pos.x + Math.cos(y0) * dx + Math.sin(y0) * dz, z = q.pos.z - Math.sin(y0) * dx + Math.cos(y0) * dz, a = W.surface(x, z, py + 1.5); let o = (a ? Math.abs(a.y - py) : 9) + (k0 - 1) * 0.4;
        for (const k of [1.2, -1.2]) { const X = x + Math.sin(yw) * k, Z = z + Math.cos(yw) * k, b = W.surface(X, Z, py + 1.5); o += b ? Math.abs(b.y - py) : 9; if (W.inside(X, py + 0.9, Z, 0.3)) o += 4;
          if (q.quest) { for (const m of W.npcs) if (m !== q && m.quest && Math.hypot(m.pos.x - X, m.pos.z - Z) < 1.35) o += 3; const I = a && a.island; for (const t of (I && I.props) || []) if (t.kind === 'westtea' && Math.hypot(t.x - X, t.z - Z) < (t.small ? 1.2 : 1.6)) o += 3; } }
        if (o < best - 0.3) { best = o; at = { q, x, z, y: a ? a.y : py, yaw: yw }; } } if (at) e.spots.push(at); } }
    e.at = null; for (const o of e.spots) if (WB.quest && WB.quest.present ? WB.quest.present(s, o.q) : !o.q.quest) { e.at = o; break; }
    if (!e.at || n >= MAXG) continue; let { x, y, z, yaw } = e.at, amp = 0, ph = 0, pose = e.sit || 0; if (Math.hypot(x - cx, z - cz) < 80) y += lift(x, z, y);
    const fight = s.phase === 'fight' && s.gate && s.gate.keeper === e.who; if (fight) { const B = s.duel && s.duel.bodies; let L = null; if (B) for (const b of B) if (b && b.on && b.kind === 'leopard') L = b; if (!L) continue; const vx = L.x - (e.lx === undefined ? L.x : e.lx), vz = L.z - (e.lz === undefined ? L.z : e.lz); if (vx * vx + vz * vz > 1e-4) e.ly = Math.atan2(vx, vz); e.lx = L.x; e.lz = L.z; x = L.x; y = L.y - 0.6; z = L.z; yaw = e.ly || 0; pose = 0; amp = 0.9; ph = t * 14; }
    const d = Math.hypot(x - cx, y - cy, z - cz); if (d > 420 || !frame.cullSphere(x, y + 0.8, z, 3)) continue;
    let hy = Math.atan2(p.pos.x - x, p.pos.z - z) - yaw; hy -= Math.round(hy / TAU) * TAU; const near = Math.max(0, Math.min(1, (16 - Math.hypot(p.pos.x - x, p.pos.z - z)) / 6)), c = PA[e.c];
    e.hy = (e.hy || 0) + (Math.max(-1.1, Math.min(1.1, hy)) * near + 0.25 * Math.sin(t * 0.31) * (1 - near) - (e.hy || 0)) * Math.min(1, (frame.dt || 0) * 3);
    put(tmpA, 0, x, y, z, yaw, 0, 0, e.size, e.g, ph, amp, pose, 1, e.hy, 0.08 * Math.sin(t * 0.5) - 0.05 * near, 0, 0.37, c[0], c[1], c[2], 0);
    ordG[n] = d; bufG.set(tmpA, n * ST); n++; if (WB.actors && WB.actors.contact2) WB.actors.contact2(x, y, z, e.g === G.ox ? 1.6 : 0.9);
  }
  return n;
}

// ------------------------------------------------------------------ the townsfolk of 浮灯集
/* Placed once by rule from the town's props (W.props of the lanterns region): a keeper at every shop front (westhouse shop > 0, on the lane side), walkers between neighbouring lane
   flags (westpave, 6–16 m apart, back and forth), watchers at the foot of each stair (weststeps), a ring at the lantern tree (westltree) that the walkers join for the first tenth of
   every hour. All of it a function of s.clock and the traveller (deterministic, no allocation per frame): they turn to her within 8 m, bow within 4 m; at wind speed (≥ 16 m/s or
   WB.feel.rush) they step aside from her line; during a duel in the town they are gone into their lamps. [orch] 8s: the story says the lamps are lit and the people gone, so the
   town is empty at first (townShare): each of its bells brings back a part of them, the fox's duel the rest; they turn up like a page, the near ones first. Drawn as cards (cast/folk.js, three stills a type); high all (≤ MAXF), med half, low a third. */
const MAXF = 48;
let folk = null, townB = null, share = -1, shareS = null;
const SHOT = typeof location !== 'undefined' && /[?&]shot=1(?:&|$)/.test(location.search); // pictures of the town show it lived in (WB.lifeView.debug.story = true: as the story has it)
/** How much of the town is home, 0 … 1: by its bells and its keeper. */
function townShare(s) {
  if (!s.visited || !s.won || (SHOT && !WB.lifeView.debug.story)) return 1;
  if (!townB) { const W = WB.world; townB = { bells: W.bells.filter((b) => b.region === 'lanterns').map((b) => b.id), gates: W.gates.filter((g) => g.region === 'lanterns').map((g) => g.id) }; }
  let n = 0; for (const id of townB.bells) if (s.visited.has(id)) n++; for (const id of townB.gates) if (s.won.has(id)) return 1;
  return n / (townB.bells.length + townB.gates.length);
}
function folkPlace() {
  const W = WB.world, out = [], NT = WB.folk ? WB.folk.N : 1;
  const isl = W.islands.filter((i) => i.region === 'lanterns' && i.props && i.props.length);
  let nShop = 0;
  for (const I of isl) {
    const P = W.props(I), paves = P.filter((q) => q.kind === 'westpave'); // [cast] 8r the finished list: the flags get their height there
    const near = (x, z) => { let b = null, bd = 1e9; for (const q of paves) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return b; };
    const ground = (x, z, y0) => { const sf = W.surface(x, z, y0 + 4); if (!sf) return y0; const y = sf.y; return y + lift(x, z, y); };
    const fronts = P.filter((q) => q.kind === 'westhouse' && q.shop > 0);
    const way = (a, b, d) => { // is the lane from a to b free, 0.62 m to either side of its middle?
      const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
      for (let k = 0; k <= 10; k++) for (let sd = -0.62; sd < 1; sd += 1.24) { const t = d * k / 10, x = a.x + ux * t + uz * sd, z = a.z + uz * t - ux * sd, g = W.surface(x, z, a.y + 1.5); if (!g || Math.abs(g.y - a.y) > 0.5 || W.inside(x, g.y + 0.9, z, 0.25)) return false;
        for (const q of fronts) { if (Math.abs(q.y - a.y) > 2) continue; const dx = x - q.x, dz = z - q.z, c = Math.cos(q.rot), sn = Math.sin(q.rot), v = sn * dx + c * dz - q.d / 2; if (Math.abs(c * dx - sn * dz) < q.w / 2 + 0.2 && v > -0.2 && v < 1.3) return false; } }
      return true;
    };
    for (const q of P) {
      if (out.length >= MAXF) break;
      const h = hashF(q.x, q.z);
      if (q.kind === 'westhouse' && q.shop > 0 && nShop < 14 && h < 0.6) {
        nShop++;
        // [cast] 8r behind the counter (it stands 0.14–0.94 m before the front), in the lit opening of one of the stall's bays; the keeper used to stand in it
        const nb = q.bays > 1 ? q.bays - 1 : 1, bw = (q.w || 5) / Math.max(1, q.bays || 1), u = -(q.w || 5) / 2 + bw * (Math.floor(hashF(q.z, q.x) * nb) + 0.5) + (h - 0.3) * 0.7, v = (q.d || 5) / 2 - 0.42, c = Math.cos(q.rot), sn = Math.sin(q.rot);
        const x = q.x + c * u + sn * v, z = q.z - sn * u + c * v;
        out.push({ kind: 0, fix: 1, x, z, y: (q.y || 41) + (q.base === undefined ? 0.25 : q.base) + 0.03, yaw: q.rot, h, ax: x, az: z, bx: x, bz: z });
      } else if (q.kind === 'weststeps') {
        const x = q.x + (h - 0.5) * 1.2, z = q.z + (hashF(q.z, q.x) - 0.5) * 1.2, ty = q.to ? Math.atan2(q.x - q.to.x, q.z - q.to.z) : 0;
        out.push({ kind: 2, x, z, y: ground(x, z, q.y || 41), yaw: ty, h, ax: x, az: z, bx: x, bz: z });
      } else if (q.kind === 'westltree') {
        for (let k = 0; k < 4; k++) { const a = k * 1.57 + h, x = q.x + Math.sin(a) * 4.2, z = q.z + Math.cos(a) * 4.2;
          out.push({ kind: 3, x, z, y: ground(x, z, q.y || 41), yaw: a + Math.PI, h: hashF(k, h), ax: x, az: z, bx: x, bz: z, tx: q.x, tz: q.z }); }
      }
    }
    // walkers: every second lane flag that has a neighbour 6–16 m away
    const tree = P.find((q) => q.kind === 'westltree');
    for (let i = 0; i < paves.length && out.length < MAXF; i++) {
      // [cast] 8r on the lane's own height (they used to walk at 41 m, inside the hill), to a flag of the same lane, with both sides of the way free of walls and counters
      const a = paves[i]; let nb = null, bd = 1e9;
      for (const c of paves) { const d = Math.hypot(c.x - a.x, c.z - a.z); if (d > 6 && d < 16 && d < bd && Math.abs(c.y - a.y) < 0.6 && way(a, c, d)) { bd = d; nb = c; } }
      if (!nb) continue;
      const h = hashF(a.x, a.z), sp = 0.9 + 0.5 * h;
      out.push({ kind: 1, x: a.x, z: a.z, y: ground(a.x, a.z, a.y || 41), yaw: 0, h, ax: a.x, az: a.z, bx: nb.x, bz: nb.z, len: bd, sp, tx: tree ? tree.x : a.x, tz: tree ? tree.z : a.z, ty: tree ? tree.y : a.y });
    }
  }
  // [cast] 8r room for everybody: nobody inside a table, a wall, a stall or somebody else; the place before a person of the story stays open (2.2 m). The first free place in a spiral round the wanted one.
  const busy = []; for (const n of W.npcs || []) if (Math.hypot(n.pos.x - 470, n.pos.z + 1790) < 400) busy.push([n.pos.x, n.pos.z, n.quest ? 0.65 : 2.2]);
  for (const I of isl) for (const q of I.props) if (q.kind === 'westtea') busy.push([q.x, q.z, q.small ? 1.35 : 1.7]);
  const free = (x, z, y) => { for (const b of busy) if (Math.hypot(b[0] - x, b[1] - z) < b[2] + 0.5) return false; const sf = W.surface(x, z, y + 1.2); return !!sf && Math.abs(sf.y - y) < 0.8 && !W.inside(x, y + 0.9, z, 0.38); };
  const seat = (x, z, y) => { for (let k = 0; k < 90; k++) { const a = k * 2.4, r = k ? 0.34 * Math.sqrt(k) + 0.2 : 0, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (free(X, Z, y)) { busy.push([X, Z, 0.55]); return [X, Z]; } } return null; };
  const up = (x, z, y0) => { const sf = W.surface(x, z, y0 + 1.5); if (!sf) return y0; const y = sf.y; return y + lift(x, z, y); };
  for (let i = out.length - 1; i >= 0; i--) { const f = out[i]; if (f.kind === 1 || f.fix) continue; const p = seat(f.x, f.z, f.y); if (!p) { out.splice(i, 1); continue; } f.x = f.ax = f.bx = p[0]; f.z = f.az = f.bz = p[1]; f.y = up(p[0], p[1], f.y); }
  for (const f of out) if (f.kind === 1) { const a = f.h * 40, r = 9.8 + 2.4 * f.h, x = f.tx + Math.sin(a) * r, z = f.tz + Math.cos(a) * r, p = seat(x, z, up(x, z, f.ty)); f.gx = p ? p[0] : f.ax; f.gz = p ? p[1] : f.az; }
  // who: a shop keeper keeps to the trades (WB.folk.TRADE), everybody else in turn, so that neighbours never look alike
  const TR = WB.folk ? WB.folk.TRADE : [0]; let kt = 0, kw = 0; for (const f of out) { f.b = f.kind === 0 ? TR[kt++ % TR.length] : kw++ % NT; f.sz = 0.94 + 0.12 * hashF(f.h, 3.1); f.gy = f.y; f.ox = 0; f.oz = 0; f.yawS = f.yaw; f.flip = 0; f.view = -1; }
  return out;
}
function folkPack(frame, s) {
  nF = 0; if (!WB.folk || !WB.cards || !WB.cards.add) return;
  const W = WB.world, ex = frame.eye || V.camera.eye, cx = ex[0], cz = ex[2];
  if (Math.hypot(cx - 470, cz + 1790) > 620) return; // the town lies round (470, −1790): nothing to do elsewhere
  if (!WB.folk.ready()) return;
  if (!folk) { folk = folkPlace(); folk.map((f, i) => [hashF(f.ax * 1.7, f.az * 0.9), i]).sort((a, b) => a[0] - b[0]).forEach((q, k) => { folk[q[1]].turn = (k + 0.5) / folk.length; }); }
  { const k = townShare(s), at = s.clock || 0; // who is home; a bell rung now: they come one after another, the near ones first
    if (k !== share || s !== shareS) { const soon = s === shareS && share >= 0 && k > share; for (const f of folk) { const home = f.turn < k; if (!home) { f.due = Infinity; f.out = 1; } else if (!soon) { f.due = 0; f.out = 0; } else if (f.due === Infinity) f.due = at + 0.8 + Math.hypot(f.x - s.p.pos.x, f.z - s.p.pos.z) / 24; } share = k; shareS = s; } }
  if (s.phase === 'fight' && s.gate && s.gate.region === 'lanterns') return; // gone into their lamps
  const q = frame.q.name, every = q === 'low' ? 3 : q === 'med' ? 2 : 1;
  const p = s.p, clock = s.clock || 0, dt = Math.min(0.1, frame.dt || 0);
  const vx = p.vel ? p.vel.x : 0, vz = p.vel ? p.vel.z : 0, spd = Math.hypot(vx, vz), rush = (WB.feel && WB.feel.rush) || 0, fast = spd >= 16 || rush > 0.5;
  const hourT = ((s.time || 0) * 24) % 1, gather = hourT < 0.1; // the first tenth of every hour: to the lantern tree
  for (let i = 0; i < folk.length; i += every) {
    const f = folk[i];
    if (f.due > clock) continue; if (f.out > 0) f.out = Math.max(0, f.out - dt / 0.3);
    let x = f.x, z = f.z, yaw = f.yawS, amp = 0;
    if (f.kind === 1) {
      const to = gather && f.h < 0.6; if (f.sq === undefined) f.sq = to; // [cast] 8r to the tree and back: the card folds shut here and opens there
      if (to !== f.sq) { f.fold = Math.min(1, (f.fold || 0) + dt / 0.25); if (f.fold >= 1) f.sq = to; } else if (f.fold > 0) f.fold = Math.max(0, f.fold - dt / 0.25);
      const T = f.sq ? 0 : (clock * f.sp / f.len + f.h * 7) % 2, u = T < 1 ? T : 2 - T, k = u * u * (3 - 2 * u);
      if (f.sq) { x = f.gx; z = f.gz; yaw = Math.atan2(f.tx - x, f.tz - z); }
      else { const sd = (T < 1 ? 1 : -1) * 0.62 * Math.min(1, 8 * Math.min(u, 1 - u)); x = f.ax + (f.bx - f.ax) * k + (f.bz - f.az) / f.len * sd; z = f.az + (f.bz - f.az) * k - (f.bx - f.ax) / f.len * sd; /* each keeps to the right-hand side: nobody walks through somebody who comes the other way */ yaw = Math.atan2((f.bx - f.ax) * (T < 1 ? 1 : -1), (f.bz - f.az) * (T < 1 ? 1 : -1)); amp = Math.min(1, 6 * Math.min(u, 1 - u) + 0.2); }
    }
    // her: turn to her, bow · at wind speed step aside from her line
    const dx = p.pos.x - x, dz = p.pos.z - z, d = Math.hypot(dx, dz), dy = p.pos.y - f.gy;
    let tox = 0, toz = 0;
    if (fast && !f.fix && d < 10 && spd > 1) { const side = (dx * vz - dz * vx) > 0 ? -1 : 1, k = (10 - d) / 10 * 2.2; tox = -vz / spd * side * k; toz = vx / spd * side * k; }
    const kk = 1 - Math.exp(-6 * dt);
    f.ox += (tox - f.ox) * kk; f.oz += (toz - f.oz) * kk;
    x += f.ox; z += f.oz;
    if (x !== f.x || z !== f.z) { if (f.kind === 1 || Math.abs(f.ox) + Math.abs(f.oz) > 0.01) { const sf = W.surface(x, z, f.gy + 3), y = sf ? sf.y : f.gy; f.y = y + lift(x, z, y); } }
    f.x = f.kind === 1 ? x - f.ox : f.x; f.z = f.kind === 1 ? z - f.oz : f.z;
    const see = d < 8 && Math.abs(dy) < 5 && !fast ? 1 - Math.max(0, (d - 5) / 3) : 0;
    if (see > 0 && amp < 0.3) { let dyaw = Math.atan2(dx, dz) - yaw; dyaw -= Math.round(dyaw / TAU) * TAU; yaw += dyaw * see; }
    f.yawS = f.kind === 1 ? f.yawS : yaw;
    if (!frame.cullSphere(x, f.y + 0.9, z, 1.8) || (x - cx) * (x - cx) + (z - cz) * (z - cz) + (f.y + 1 - ex[1]) * (f.y + 1 - ex[1]) < 6) continue; // never a card across the lens
    // which still: front · side (mirrored for the left) · back; a page turn when it changes; walkers rock from foot to foot
    let rel = Math.atan2(cx - x, cz - z) - yaw; rel -= Math.round(rel / TAU) * TAU; const ar = Math.abs(rel), hold = f.view < 0 ? 0 : 0.12, v = ar < 0.8 + (f.view === 0 ? hold : -hold) ? 0 : ar < 2.35 + (f.view === 1 ? hold : -hold) ? 1 : 2, m = v === 1 && rel < 0 ? -1 : 1;
    if (v !== f.view || m !== f.mir) { f.view = v; f.mir = m; f.flip = 1; } f.flip = Math.max(0, f.flip - dt / 0.24);
    const step = Math.sin(clock * f.sp * 5.2 + f.h * 9), rock = f.kind === 1 ? 0.075 * step * amp : 0.02 * Math.sin(clock * 1.3 + f.h * 20) + (f.kind === 0 ? 0.05 * Math.max(0, Math.sin(clock * 0.7 + f.h * 20) - 0.8) * 4 * Math.sin(clock * 9) : 0) + (see > 0.6 ? 0.06 * Math.sin(clock * 5) * see : 0), hop = f.kind === 1 ? 0.05 * Math.abs(step) * amp : 0;
    WB.folk.put(f.b, v, x, f.y + hop, z, f.sz, m, (1 - f.flip) * (1 - (f.fold || 0)) * (1 - f.out), rock);
    if (WB.actors && WB.actors.contact2) WB.actors.contact2(x, f.y, z, f.sz * 0.7);
    if (++nF >= MAXF) break;
  }
}

WB.lifeView = { mod, folkPlace, debug: { counts: () => ({ air: nA, ground: nG, sprites: nS, kun: kunOn, folk: nF, shadow: nAnear + nGnear }), folk: () => folk } };
V.addModule(mod);
})(typeof globalThis !== 'undefined' ? globalThis : this);
