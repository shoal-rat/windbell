/* slot sky — the whole day of a paper theatre (owner: sky).
   · environment provider (V.setEnv): the hour (src/render/sky-day.js) → key light (sun by day, moon by night, a dark shadowless swing
     between them through twilight), ambient, haze, exposure key, bloom threshold; then the air of the place (REGIONS); then the beat and
     the meteor shower of a first bell.
   · the dome (src/render/sky-dome.js): its six sheets are coloured here, once a frame, in even OKLab steps from the horizon to the zenith.
   · drives the hung clouds (cumulus.js) and the sea of cloud (clouds.js) from the same module.
   API notes: docs/api/sky.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, MA = WB.math, D = WB.skyDay;

// ================================================================== regional air (DESIGN §4.2/§4.3)
// Multipliers and values blended by camera distance to the region centres. fogT fog tint · fogK fog density × · amb
// ambient tint · bloom × · ev exposure bias (stops) · warm (practical warmth) · aur aurora + · key key gain · veil near-veil
// optical depth ×. Mist is cut sheets (mist.js), beams of light there are none.
// `day: {…}` overrides for daylight (blended by the day factor): warm tints that suit lamplight are too orange at noon.
// [air, 6a] scratch row for the night haze (no per-frame allocation)
const HZ = { fogT: [0, 0, 0], insT: [0, 0, 0], fA: 0, fK: 0, iK: 0 };
const AIR_KEYS = ['zen', 'hor', 'nzen', 'nhor', 'fogT', 'fogK', 'amb', 'bloom', 'ev', 'warm', 'aur', 'key', 'veil', 'nf', 'na', 'nv'];
// [air, 6a] nf na nv: × haze tint, × ambient, × near veil at full NIGHT only (× mix(1, v, night)) — dusk keeps its table
const CS = WB.colour;   // [colour] zen hor (day) nzen nhor (night): the sky of the place in display colours (src/gl/colour.js)
const AIR_OPEN = { zen: CS.lin(CS.SKY.zen), hor: CS.lin(CS.SKY.hor), nzen: CS.lin(CS.SKY.nzen), nhor: CS.lin(CS.SKY.nhor), fogT: [1, 1, 1], fogK: 1, amb: [1, 1, 1], bloom: 1, ev: 0, warm: 0, aur: 0, key: 1,
  veil: 1, nf: [1, 1, 1], na: [1, 1, 1], nv: 1, day: {} };
const AIR = {
  home: {},
  pillars: { fogT: [0.92, 1.0, 1.06], fogK: 1.35, ev: 0.05, veil: 1.2,
    day: { fogT: [0.94, 1.0, 1.04] } },
  ridge: { fogT: [1.06, 1.06, 1.02], fogK: 1.35, nf: [1.23, 1.23, 1.24],   // [air, 6a] nf: silver banks at night (the far notch stays pale under the darker night haze)
    veil: 1.9,
    day: { fogT: [1.04, 1.04, 1.02] } },
  // [air, 6a] maple at night: a paler veil over the far notch and slopes (layers), the wood's own shade a little deeper
  maple: { fogT: [1.12, 1.0, 0.9], fogK: 1.25, amb: [1.12, 1.0, 0.88], bloom: 1.2, warm: 0.6, veil: 2.3,
    nf: [1.3, 1.3, 1.28], na: [0.88, 0.86, 0.86], nv: 1.3,
    day: { fogT: [1.12, 1.0, 0.86], amb: [1.06, 1.0, 0.92], bloom: 1.05 } },
  wisteria: { fogT: [1.06, 0.92, 1.16], amb: [1.04, 0.96, 1.1], bloom: 1.2, day: { fogT: [1.03, 0.97, 1.06], bloom: 1.05 } },
  terraces: { fogK: 0.8 },
  lanterns: { fogT: [1.32, 1.06, 0.8], fogK: 1.35, amb: [1.16, 1.02, 0.9], bloom: 1.35, warm: 1, ev: -0.05,
    day: { fogT: [1.1, 1.02, 0.9], amb: [1.05, 1.0, 0.95], bloom: 1.05, ev: 0 } },
  mirror: { fogK: 0.95, bloom: 0.9, ev: -0.1, key: 1.05, veil: 0.35 },
  frost: { fogT: [0.9, 1.02, 1.16], fogK: 1.0, veil: 1.35, amb: [0.9, 1.0, 1.16], aur: 0.35, key: 1.1, ev: -0.05,
    day: { fogT: [0.96, 1.0, 1.06], amb: [0.96, 1.0, 1.06], ev: -0.1 } },
  vista: { fogK: 0.45, bloom: 1.1, veil: 0.8 },
  // [air, 6a] 广寒 on the moon isle: the clearest silver air of the world
  moon: { fogT: [0.94, 1.0, 1.1], fogK: 0.4, key: 1.05, veil: 0.55, day: { fogT: [0.98, 1.0, 1.04] } },
};
for (const id in AIR) if (CS.by[id]) for (const k of ['zen', 'hor', 'nzen', 'nhor']) AIR[id][k] = CS.lin(CS.by[id][k]);
for (const id in AIR) for (const k of AIR_KEYS) if (AIR[id][k] === undefined) AIR[id][k] = AIR_OPEN[k];
for (const id in AIR) { const P = AIR[id]; P.day = P.day || {}; for (const k of AIR_KEYS) if (P.day[k] === undefined) P.day[k] = P[k]; }
for (const k of AIR_KEYS) if (AIR_OPEN.day[k] === undefined) AIR_OPEN.day[k] = AIR_OPEN[k];
const airMix = { zen: [0, 0, 0], hor: [0, 0, 0], nzen: [0, 0, 0], nhor: [0, 0, 0], fogT: [1, 1, 1], fogK: 1, amb: [1, 1, 1], bloom: 1, ev: 0, warm: 0, aur: 0, key: 1, veil: 1, nf: [1, 1, 1], na: [1, 1, 1], nv: 1 };
const airW = {};
let airDay = 0;
// [air, 6a] the weather of the place (W.weatherAt: fog and mist by region and height), eased over ~0.7 s; snapped on a jump
const WXS = { fog: 0, mist: 0.4, x: 0, z: 0, init: false }, WXO = { wind: { x: 0, z: 0 } };
function weather(cx, cy, cz, dt) {
  const W = WB.world;
  if (!W || !W.weatherAt) return;
  W.weatherAt(cx, cy, cz, WXO);
  const jump = !WXS.init || Math.hypot(cx - WXS.x, cz - WXS.z) > 120;
  const a = jump ? 1 : 1 - Math.exp(-Math.max(dt, 1 / 60) * 1.4);
  WXS.fog += ((WXO.fog || 0) - WXS.fog) * a; WXS.mist += ((WXO.mist || 0) - WXS.mist) * a;
  WXS.x = cx; WXS.z = cz; WXS.init = true;
}
/** Blend the regional air presets for camera position (x, z) into out (no allocation); `day` 0..1 picks day values. */
function airAt(x, y, z, out, day) {
  const W = WB.world, R = (W && W.regions) || [];
  const dk = day === undefined ? airDay : day;
  let tot = 0;
  for (const k of AIR_KEYS) { const v = AIR_OPEN[k]; if (Array.isArray(v)) { out[k][0] = 0; out[k][1] = 0; out[k][2] = 0; } else out[k] = 0; }
  const acc = (P, w) => {
    const Q = P.day;
    for (let i = 0; i < AIR_KEYS.length; i++) {
      const k = AIR_KEYS[i], v = P[k], u = Q[k];
      if (Array.isArray(v)) { for (let j = 0; j < 3; j++) out[k][j] += (v[j] + (u[j] - v[j]) * dk) * w; } else out[k] += (v + (u - v) * dk) * w;
    }
  };
  for (let i = 0; i < R.length; i++) {
    const r = R[i], P = AIR[r.id]; if (!P) continue;
    const d = Math.hypot(x - r.x, z - r.z), w = ss(r.r * 1.35, r.r * 0.55, d);
    airW[r.id] = w;
    if (w > 0) { acc(P, w); tot += w; }
  }
  const base = Math.max(0, 1 - tot);
  if (base > 0) acc(AIR_OPEN, base);
  const n = tot + base;
  for (const k of AIR_KEYS) { const v = out[k]; if (Array.isArray(v)) { v[0] /= n; v[1] /= n; v[2] /= n; } else out[k] = v / n; }
  void y;
  return out;
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const MOON_RADIUS = 0.026; // [air, 6c] 1.5° (≈ 5.7× the real moon; 5c 0.034): a small hard disc
// [air, 6c] the moon grows as you climb to it (docs/api/sky.md §moon): above y 210 (the 望月台 lip is 203.5: scale exactly 1
// there) toward 广寒 (W.MOON.y), within 350 → 700 m of W.MOON horizontally, × 1 → 2.2, smooth (no pop, nowhere else).
// Phase: null = the world's own full moon; a number 0 (new) … 1 (full) = 嫦娥's duet drives it (fxduel, every frame).
const MOON_GROW = 2.2;
const MOONS = { dir: null, radius: MOON_RADIUS, radiusDeg: MOON_RADIUS * 180 / Math.PI, scale: 1, phase: null };
let moonPh = null;
function moonScale(x, y, z) {
  const W = WB.world, M = W && W.MOON;
  if (!M) return 1;
  const kH = ss(210, M.y, y), kR = ss(700, 350, Math.hypot(x - M.x, z - M.z));
  return 1 + (MOON_GROW - 1) * kH * kR;
}
const SUN_RADIUS = 0.0115; // the key's disc in reflections; the card sun of the dome is larger (sunDisc)

// ================================================================== the six sheets of the sky (uSkyStep, uSkyEdge), every frame, no allocation
const NM = WB.skyDome.N_METEOR, NS = WB.skyDome.N_STRIP;
const step = new Float32Array(24), edge = new Float32Array(20), strip = new Float32Array(NS * 4), stripK = new Float32Array(4), meteor = new Float32Array(NM * 8);
let meteorN = 0;
const toLab = (r, g, b, o) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  o[0] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s; o[1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s; o[2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s; return o;
};
const toRgb = (L, a, b, k, o, i) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  o[i] = Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * k; o[i + 1] = Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * k; o[i + 2] = Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) * k;
};
// by day: six even steps; by night four broad ones. Elevation where each sheet begins (rad), depth of its waves, strength of rim and shade
const T_DAY = [0, 0.22, 0.42, 0.62, 0.81, 1], T_NIGHT = [0, 0.36, 0.66, 0.88, 1, 1];
const E_DAY = [0.050, 0.150, 0.270, 0.420, 0.650], E_NIGHT = [0.062, 0.175, 0.340, 0.560, 0.9];
const W_DAY = [0.014, 0.026, 0.038, 0.052, 0.070], W_NIGHT = [0.026, 0.044, 0.058, 0.070, 0.07], PH = [0.4, 2.3, 4.6, 1.1, 5.2];
const LOW = CS.HEAVEN.low.map((r) => ({ h: r.h, lab: r.s.map((c) => { const q = CS.lin(c); return toLab(q[0], q[1], q[2], [0, 0, 0]); }) }));
const LA = [0, 0, 0], LB = [0, 0, 0];
/** Colour the six sheets: hor, zen radiance · white = paper white · sy the sun's height · nk night 0..1 · dome extras stay out. */
function sheets(hor, zen, white, sy, nk) {
  toLab(hor[0] / white, hor[1] / white, hor[2] / white, LA); toLab(zen[0] / white, zen[1] / white, zen[2] / white, LB);
  const lw = ss(-0.19, -0.1, sy) * (1 - ss(0.15, 0.36, sy)), LN = LOW.length - 1;
  let a = LOW[0], b = LOW[0], f = 0;
  if (sy <= LOW[LN].h) a = b = LOW[LN]; else if (sy < LOW[0].h) { let k = 0; while (sy < LOW[k + 1].h) k++; a = LOW[k]; b = LOW[k + 1]; f = (a.h - sy) / (a.h - b.h); }
  for (let k = 0; k < 6; k++) {
    const t = T_DAY[k] + (T_NIGHT[k] - T_DAY[k]) * nk, p = a.lab[k], q = b.lab[k];
    const L = LA[0] + (LB[0] - LA[0]) * t, A = LA[1] + (LB[1] - LA[1]) * t, B = LA[2] + (LB[2] - LA[2]) * t;
    toRgb(L + (p[0] + (q[0] - p[0]) * f - L) * lw, A + (p[1] + (q[1] - p[1]) * f - A) * lw, B + (p[2] + (q[2] - p[2]) * f - B) * lw, white, step, k * 4);
  }
  for (let k = 0; k < 5; k++) {
    const o = k * 4; edge[o] = E_DAY[k] + (E_NIGHT[k] - E_DAY[k]) * nk; edge[o + 1] = W_DAY[k] + (W_NIGHT[k] - W_DAY[k]) * nk; edge[o + 2] = (k === 4 ? 1 - nk : 1) * (0.8 + 0.2 * nk); edge[o + 3] = PH[k];
  }
}
// the six sheets of the sea by the height of the sun: the rows of the script (SEA day, low, night) with three between them (HEAVEN.seaLate, seaDusk, seaViolet)
const SEAROW = [[0.32, CS.SEA.day], [0.17, CS.HEAVEN.seaLate], [0.06, CS.SEA.low], [-0.035, CS.SEA.low], [-0.08, CS.HEAVEN.seaDusk], [-0.135, CS.HEAVEN.seaViolet], [-0.20, CS.SEA.night]].map(([h, s]) => ({ h, lab: s.map((c) => { const q = CS.lin(c); return toLab(q[0], q[1], q[2], [0, 0, 0]); }) }));
const seaInk = new Float32Array(24);    // 6 × rgb (paper white 1), uniform uSeaInk of the deck and the crests
function seaColours(sy) {
  let k = 0; const N = SEAROW.length; while (k < N - 2 && sy < SEAROW[k + 1].h) k++;
  const a = SEAROW[k], b = SEAROW[k + 1]; let f = Math.min(1, Math.max(0, (a.h - sy) / (a.h - b.h))); f = f * f * (3 - 2 * f);
  for (let i = 0; i < 6; i++) { const p = a.lab[i], q = b.lab[i]; toRgb(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f, 1, seaInk, i * 4); }
}
// the torn strips of washi: seven groups round the sky and three overhead, drifting; fewer by night (the river of heaven has the sky then)
const GROUP = [[-34, 22, 0.13], [38, 27, 0.41], [96, 19, 0.67], [150, 31, 0.29], [-158, 20, 0.83], [-98, 25, 0.55], [8, 46, 0.97], [74, 66, 0.37], [-66, 73, 0.73], [172, 62, 0.11]];
function strips(tm, nk) {
  for (let i = 0; i < NS; i++) {
    const g = GROUP[i], az = g[0] * Math.PI / 180 + tm * 0.00045 * (1 + 0.5 * g[2]), el = g[1] * Math.PI / 180, o = i * 4;
    strip[o] = Math.sin(az) * Math.cos(el); strip[o + 1] = Math.sin(el); strip[o + 2] = Math.cos(az) * Math.cos(el); strip[o + 3] = g[2];
  }
  stripK[0] = nk > 0.95 ? 2 : NS;
}
// meteors: one lane now and then, six in the shower after a first bell. Each: a path on the sphere, a head running along it, a streamer unrolling
const RAD = [0.62, 0.68, -0.39];   // the shower's radiant, high in the south-east
const mh = (k, s) => MA.hash2(k, s, 77);
function meteors(time, stars, shower) {
  meteorN = 0;
  if (stars < 0.05) return;
  for (let l = 0; l < NM; l++) {
    const P = l === 0 ? 13 : 1.9 + 0.55 * l;
    if (l > 0 && shower <= 0) break;
    const t = time + l * 7.31, k = Math.floor(t / P), tau = t - k * P;
    if (mh(k, l * 8) > (l === 0 ? 0.30 : 0.95)) continue;                  // one in ≈ 43 s: seldom
    const dur = 1.5 + 0.7 * mh(k, l * 8 + 1), u = tau / dur;
    if (u >= 1.35) continue;
    let az = l === 0 ? (mh(k, l * 8 + 2) - 0.5) * 1.9 + CAMAZ : mh(k, l * 8 + 2) * 6.2832, el = 0.32 + 0.42 * mh(k, l * 8 + 3);
    let ax = Math.sin(az) * Math.cos(el), ay = Math.sin(el), az2 = Math.cos(az) * Math.cos(el);
    // its direction: falling aslant; in the shower away from the radiant
    let dx, dy, dz;
    if (l === 0) { const sg = mh(k, l * 8 + 4) < 0.5 ? -1 : 1; dx = Math.cos(az) * sg; dy = -0.62 - 0.3 * mh(k, l * 8 + 5); dz = -Math.sin(az) * sg; }
    else { ax += RAD[0] * 0.5; ay += RAD[1] * 0.5; az2 += RAD[2] * 0.5; const n = Math.hypot(ax, ay, az2); ax /= n; ay /= n; az2 /= n; dx = ax - RAD[0]; dy = ay - RAD[1]; dz = az2 - RAD[2]; }
    const dn = dx * ax + dy * ay + dz * az2; dx -= ax * dn; dy -= ay * dn; dz -= az2 * dn; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    const len = 0.42 + 0.22 * mh(k, l * 8 + 6), e = 1 - (1 - Math.min(1, u)) ** 1.8, s1 = len * e, s0 = Math.max(0, s1 - 0.30 - 0.1 * mh(k, l * 8 + 7)) + Math.max(0, u - 0.85) * 0.4, o = meteorN * 8;
    if (s0 >= s1 - 0.01) continue;
    const c1 = Math.cos(s1), n1 = Math.sin(s1), c0 = Math.cos(s0), n0 = Math.sin(s0);
    meteor[o] = ax * c1 + dx * n1; meteor[o + 1] = ay * c1 + dy * n1; meteor[o + 2] = az2 * c1 + dz * n1; meteor[o + 3] = stars * ss(0, 0.06, u) * (1 - ss(1.05, 1.35, u)) * (l === 0 ? 1 : shower);
    meteor[o + 4] = ax * c0 + dx * n0; meteor[o + 5] = ay * c0 + dy * n0; meteor[o + 6] = az2 * c0 + dz * n0; meteor[o + 7] = Math.floor(mh(k, l * 8 + 9) * 3) + 0.05 + 0.9 * mh(k, l * 8 + 10);
    meteorN++;
  }
}
let CAMAZ = 0;

// ================================================================== environment, every frame (no allocation)
const ZEN = [0, 0, 0];   // [colour] the zenith of this frame (radiance)
const LT = {};               // the hour (WB.skyDay.light)
const moonPhU = new Float32Array([1, 1, 0, 0]);   // [air, 6c] uMoonPh
const moonSky = new Float32Array(4), sunDisc = new Float32Array(4), domeK = new Float32Array(4);
let auroraLevel = -1, showerT = -1, harmonyEase = 0;
const DBG = { skip: false, noDome: false };   // perf probes (tools only)
const MOON_DIR = D.MOON;
const MOON_CARD = 2;      // the card moon is cut larger than the light's disc: its print must read

/** The air (uAir): only the two haze layers are left — the near veil (saturates past veilL m) and the far haze (env.fogDensity). Mist is
    cut sheets now (mist.js): a[15] = 0 switches every mist layer of the fog chunk off. */
function airv(env, L, AA, wxF) {
  const a = env.airv; if (!a) return;
  a[0] = L.veil * AA.veil * (1 + 0.6 * (wxF || 0)); a[1] = 1 / (L.veilL * L.veilL);
  for (let i = 2; i < 16; i++) a[i] = 0;
}
function provide(env, frame) {
  if (!env.extra) env.extra = new Float32Array(12);
  if (!env.sky) env.sky = new Float32Array(16);
  if (!env.bounce) env.bounce = new Float32Array(3);
  const t = frame.day;
  const L = D.light(t, LT);
  airDay = L.day;
  // ---- the key light (CONTRACT §time): one direction, one colour, one shadow strength
  env.moonDir[0] = L.keyDir[0]; env.moonDir[1] = L.keyDir[1]; env.moonDir[2] = L.keyDir[2];
  env.moonRadius = L.keyIsSun ? SUN_RADIUS * 1.6 : MOON_RADIUS;
  for (let i = 0; i < 3; i++) env.moonColor[i] = L.keyColor[i];
  env.rim = L.rim;
  // ---- ambient, haze, glow
  for (let i = 0; i < 3; i++) {
    env.skyAmb[i] = L.sky[i]; env.groundAmb[i] = L.gnd[i];
    env.shadowTint[i] = L.tint[i];
  }
  env.shadowTintStrength = L.tintK;
  env.fogDensity = L.fogD; env.fogMoonExp = L.insX;
  env.exposure = 1; env.wrap = 0.42;
  env.adaptKey = L.akey; env.bloomThreshold = L.bloomT; env.gradeLift = L.lift; env.gradePivot = L.piv; env.gradeSat = L.sat;
  env.day = L.day; env.night = L.night;
  // ---- regional air, blended by camera position (day values by daylight)
  const cam = frame.eye, AA = airAt(cam[0], cam[1], cam[2], airMix, L.day);
  weather(cam[0], cam[1], cam[2], Math.min(0.25, frame.dt || 0.016));
  const wxF = WXS.fog, wxM = WXS.mist;
  const nk = L.night;
  for (let i = 0; i < 3; i++) { const na = 1 + (AA.na[i] - 1) * nk; env.skyAmb[i] *= AA.amb[i] * na; env.groundAmb[i] *= AA.amb[i] * na; }
  // [air] the haze from the rig as it stands now (after the light owner's edits above): tint × (ambient, key)
  // [colour] the horizon and the zenith: by day and by night the place's own colours (colour.js REGIONS), between them the hour's; in display
  // units × paper white. The in-scatter toward the key stays the rig's.
  HZ.fA = L.fA; HZ.fK = L.fK; HZ.iK = L.iK;
  for (let i = 0; i < 3; i++) { HZ.fogT[i] = L.fogT[i]; HZ.insT[i] = L.insT[i]; }
  D.haze(HZ, L.sunY, L.sky, env.moonColor, L.sun, L.moon, env.fogColor, env.fogMoon);
  const white = Math.pow(2, -L.ev), dS = ss(0.08, 0.3, L.sunY), nS = ss(-0.1, -0.28, L.sunY);
  for (let i = 0; i < 3; i++) {
    env.fogColor[i] += (AA.hor[i] * white - env.fogColor[i]) * dS; env.fogColor[i] += (AA.nhor[i] * white - env.fogColor[i]) * nS;
    ZEN[i] = L.zen[i] + (AA.zen[i] * white - L.zen[i]) * dS; ZEN[i] += (AA.nzen[i] * white - ZEN[i]) * nS;
    env.fogMoon[i] *= 0.5 + 0.5 * AA.fogT[i];
  }
  env.fogDensity *= AA.fogK * (1 + 0.8 * wxF);   // [air, 6a] weatherAt: fog banks thicken the far haze where they lie
  env.mist = 0; env.mistK = (0.55 + 0.45 * Math.min(1, L.mistK)) * (0.8 + 0.5 * wxM);   // mist.js: how thick the sheets of tracing paper lie
  env.bloom = AA.bloom * (1 - 0.45 * L.day); env.exposureBias = 0;   // daylight: bloom for the sun and emissives only
  env.warmth = AA.warm * (1 - 0.6 * L.day);
  env.shafts = 0;   // no beams in paper air
  env.fill = 1.45; env.key = AA.key; env.air = 1;
  // height fog: thin spray that thickens toward the crests of the cloud sea
  const W = WB.world;
  env.cloudY = (W && W.CLOUD_Y) || -54;
  env.heightBase = ((W && W.FLOOR_Y) || -48) - 1;
  env.heightFog = 0.0024 - 0.0002 * L.day; env.heightFalloff = 0.08; env.fogMax = 0.975;   // [air] a thin spray: the moonlit crests keep their contrast from above
  airv(env, L, AA, wxF);
  // ---- the cloud sea's bounce light (read by terrain as uBounce): the night value the look was tuned with, scaled by how
  // bright the deck is now (key on its tops + sky), tinted a little by the key in daylight
  // [colour] the top sheet of the sea in its colour of the hour, × 0.3 of paper white
  seaColours(L.sunY); for (let i = 0; i < 3; i++) env.bounce[i] = seaInk[4 + i] * white * 0.3;
  // ---- uReserved: glow (under the sun's azimuth), zenith, stars, aurora, barrier, side, twilight
  const e = env.extra;
  e[0] = L.glow[0]; e[1] = L.glow[1]; e[2] = L.glow[2]; e[3] = L.glowAz;
  e[4] = ZEN[0]; e[5] = ZEN[1]; e[6] = ZEN[2];
  e[7] = L.stars;
  const sim = frame.sim, nb = (W && W.bells && W.bells.length) || 1;
  const target = sim && sim.visited ? Math.min(1, sim.visited.size / nb) : 0;
  if (auroraLevel < 0) auroraLevel = target;
  auroraLevel += (target - auroraLevel) * (1 - Math.exp(-frame.dt * 0.7));
  e[8] = Math.min(1, auroraLevel + AA.aur); e[9] = (W && W.RADIUS) || 2600; e[10] = L.side; e[11] = L.twi;
  // ---- uSky: sun, high sunlight, shadow strength, the beat, the shower, night, twilight
  const sk = env.sky;
  sk[0] = L.sunDir[0]; sk[1] = L.sunDir[1]; sk[2] = L.sunDir[2]; sk[3] = L.sunY;
  sk[4] = L.sunHigh[0]; sk[5] = L.sunHigh[1]; sk[6] = L.sunHigh[2]; sk[7] = L.day;
  sk[8] = L.shadow;
  const bt = sim && sim.beat, pp = sim && sim.p;
  const on = bt && bt.on !== false;
  sk[9] = on && typeof bt.pulse === 'number' ? Math.min(1, Math.max(0, bt.pulse)) : 0;
  sk[10] = on && typeof bt.down === 'number' ? Math.min(1, Math.max(0, bt.down)) : 0;
  const harm = pp && typeof pp.harmony === 'number' && pp.harmony > 0 ? 1 : 0;
  harmonyEase += (harm - harmonyEase) * (1 - Math.exp(-frame.dt * 3));
  sk[11] = harmonyEase;
  sk[12] = pp && typeof pp.res === 'number' ? Math.min(1, Math.max(0, pp.res / 4)) : 0;
  const ev = frame.events;
  if (ev) for (let i = 0; i < ev.length; i++) { const s = ev[i]; if (typeof s === 'string' && s.charCodeAt(0) === 98 && s.startsWith('bell:')) showerT = frame.time; }
  sk[13] = showerT >= 0 ? Math.min(99, frame.time - showerT) : 99;
  sk[14] = L.night; sk[15] = L.twi;
  // ---- dome-private: the sheets, the moon's disc, the sun's card, strips, meteors, 和鸣
  const msc = moonScale(cam[0], cam[1], cam[2]);
  MOONS.scale = msc; MOONS.radius = MOON_RADIUS * msc; MOONS.radiusDeg = MOONS.radius * 180 / Math.PI; MOONS.phase = moonPh;
  moonSky[0] = MOON_DIR[0]; moonSky[1] = MOON_DIR[1]; moonSky[2] = MOON_DIR[2]; moonSky[3] = MOONS.radius * MOON_CARD;
  const ph = moonPh === null ? 1 : moonPh;
  moonPhU[0] = ph; moonPhU[1] = 0.04 + 0.96 * Math.pow(ph, 1.6); moonPhU[2] = moonPh === null ? 0 : 1;   // y: rings and glitter follow the phase
  const low = ss(-0.09, -0.03, L.sunY) * (1 - ss(0.1, 0.34, L.sunY));
  sunDisc[0] = 0.043 + 0.034 * low; sunDisc[1] = low; sunDisc[2] = ss(-0.11, -0.07, L.sunY); sunDisc[3] = (frame.time * 0.02) % (Math.PI * 2);
  domeK[0] = harmonyEase * sk[10]; domeK[1] = L.night; domeK[2] = L.day; domeK[3] = L.stars;
  sheets(env.fogColor, ZEN, white, L.sunY, L.night);
  strips(frame.time, L.night);
  const fw = V.camera && V.camera.fwd; CAMAZ = fw ? Math.atan2(fw[0], fw[2]) : 0;
  meteors(frame.time, L.stars, sk[13] < 16 ? 1 - ss(9, 16, sk[13]) : 0);
}

// ================================================================== module
let g = null, DP = null, DPL = null, MAPS = null;   // the dome (and its low tier: no pulp in the sheets)
V.addModule({
  name: 'sky', slot: 'sky',
  init(gg) {
    g = gg;
    DP = g.program('sky.dome', WB.glsl.fullscreenVS, WB.skyDome.FS, { defines: { WB_FAR: true } });
    DPL = g.program('sky.dome.low', WB.glsl.fullscreenVS, WB.skyDome.FS, { defines: { WB_FAR: true, WB_LOW: true } });
    MAPS = WB.skyStars.bake(g);
    V.setEnv(provide);
    if (WB.skyClouds) WB.skyClouds.init(g, V);
    if (WB.skyCumulus) WB.skyCumulus.init(g, V);
  },
  resize(w, h) { if (WB.skyClouds) WB.skyClouds.resize(w, h); },
  quality(q) { if (WB.skyClouds) WB.skyClouds.quality(q); if (WB.skyCumulus) WB.skyCumulus.quality(q); },
  update(frame) { if (WB.skyClouds) WB.skyClouds.update(frame); if (WB.skyCumulus) WB.skyCumulus.update(frame); },
  sky(pass) {
    DBG.pass = pass;
    if (DBG.skip) return;
    if (!DBG.noDome) drawDome(V.q.index === 0 ? DPL : DP, false);
    if (WB.skyCumulus) WB.skyCumulus.draw();
    if (WB.skyClouds) WB.skyClouds.draw(pass);
    if (WB.skyCumulus) WB.skyCumulus.drawStage();
  },
  dispose() { V.setEnv(null); if (WB.skyClouds) WB.skyClouds.dispose(); if (WB.skyCumulus) WB.skyCumulus.dispose(); if (MAPS) { MAPS.stars.dispose(); MAPS.stitch.dispose(); MAPS = null; } auroraLevel = -1; showerT = -1; },
});
/** The dome's uniforms on program P (the dome shader or one built by domeSource) and one fullscreen draw.
    mirror: a view reflected in a level floor (its clouds come as uniforms). The caller sets its own state. */
function drawDome(P, mirror) {
  if (!g || !P || !MAPS) return;
  P.use();
  P.set('uMoonSky', moonSky); P.set('uMoonPh', moonPhU); P.set('uSunDisc', sunDisc); P.set('uDomeK', domeK);
  P.set('uSkyStep', step); P.set('uSkyEdge', edge); P.set('uStrip', strip); P.set('uStripK', stripK);
  P.set('uMeteor', meteor); P.set('uMeteorN', meteorN);
  P.tex('uStarMap', MAPS.stars); P.tex('uStitch', MAPS.stitch);
  if (mirror && WB.skyCumulus) WB.skyCumulus.mirror(P, (WB.world && WB.world.MIRROR && WB.world.MIRROR.level) || 0);
  g.fullscreen();
}
/** [air, 6c] the dome's fragment shader with another view ray (a supported entry: water-mirror.js uses it).
    o.head: GLSL inserted after the dome's includes (functions, uniforms) · o.ray: statements that declare `vec3 rd`
    (replaces the dome's `vec3 rd = wbViewRay(vUv);`; may discard) · o.out: replaces the final `oColor = vec4(col, 1.0);`
    (col = the dome's colour along rd). Returns null if a marker is missing (never silently wrong). */
function domeSource(o) {
  const SD = WB.skyDome;
  let fs = SD.FS;
  if (fs.indexOf(SD.INC) < 0 || fs.indexOf(SD.RAY) < 0 || fs.lastIndexOf(SD.OUT) < 0) return null;
  // [air, 6d] a view of the dome along another ray draws the baked cumulus nearest it in a loop (cumulus.js)
  if (o && o.ray && WB.skyCumulus && WB.glsl.cuLight) fs = fs.replace(SD.INC, SD.INC + '\n#define WB_CU_LOOP 1\n#include <cuLight>\n' + WB.skyCumulus.LOOP_GLSL);
  if (o && o.head) fs = fs.replace(SD.INC, SD.INC + '\n' + o.head);
  if (o && o.ray) fs = fs.replace(SD.RAY, o.ray);
  if (o && o.out) { const i = fs.lastIndexOf(SD.OUT); fs = fs.slice(0, i) + o.out + fs.slice(i + SD.OUT.length); }
  return fs;
}
/** Tools only: the sky pass alone (dome, hung clouds, sea) n times between 1-pixel syncs, minus as many empty syncs: ms per pass.
    Run after a frame (the last pass state is reused; shared machine: run twice). */
function benchPass(n = 13) {
  const gl = V.g.gl, px = new Uint8Array(4), pass = DBG.pass, mod = V.module('sky');
  if (!pass || !mod) return null;
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const time = (fn) => { sync(); const t0 = performance.now(); for (let i = 0; i < n; i++) fn(); sync(); return (performance.now() - t0) / n; };
  const best = (fn) => Math.min(time(fn), time(fn), time(fn));
  const empty = best(() => {});
  return { sky: +(best(() => mod.sky(pass)) - empty).toFixed(2) };
}
/** [air, 6c] the moon as the dome draws it now: {dir (unit, fixed), radius (rad, × scale), radiusDeg, scale 1 … 2.2, phase}. */
function moon() { MOONS.dir = MOON_DIR; return MOONS; }
/** [air, 6c] drive the moon's phase (0 new … 1 full; 嫦娥's duet) or give it back to the world (null = full). */
function moonPhase(p) {
  if (p === undefined) return moonPh;
  moonPh = p === null || !isFinite(p) ? null : Math.min(1, Math.max(0, +p));
  MOONS.phase = moonPh;
  return moonPh;
}
WB.sky = { domeSource, drawDome, moon, moonPhase, moonScale, moonGain: () => moonPhU[1], MOON_GROW, cycle: D.cycle, benchPass, sun: D.sun, light: D.light, provide, MOON_RADIUS, SUN_RADIUS, AIR, AIR_OPEN, airAt, airWeights: airW, air: airMix, weather: WXS,
  debug: DBG, steps: step, seaInk,
  get auroraLevel() { return auroraLevel; }, get hour() { return LT; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
