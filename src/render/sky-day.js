/* WB.skyDay — the day as numbers (owner: sky). Pure: no GL, no DOM; loaded in Node by tests/sky.test.cjs.
   · sun(t, out): the one definition of the sun (CONTRACT §time) — rises east (+X) at 0.25, culminates south (−Z) at
     ≈ 55° at 0.5, sets west (−X) at 0.75; elevation shaped (|sin|^SUN_P) so the low-sun hours and twilights last.
   · light(t, out): every hour-dependent value of the picture — key light (direction, colour, shadow strength) with the
     twilight handoff sun ↔ moon, sky colours, ambient, haze, exposure key, bloom threshold, grade — from one table keyed
     by sun height h = sin(elevation). Read by src/render/sky.js (env provider). Numbers: docs/api/look.md §day.
   The table is in two files: sky and haze columns here (owner: air), light columns in light-day.js (owner: light). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const TAU = Math.PI * 2;

const SUN_CULM = 55 * Math.PI / 180, SUN_P = 1.6;
/** Direction to the sun at day fraction t: out {x, y, z, elev, az} (az: 0 north, +π/2 east). */
function sun(t, out) {
  out = out || {};
  const A = TAU * (t - 0.25), s = Math.sin(A);
  const e = SUN_CULM * Math.sign(s) * Math.pow(Math.abs(s), SUN_P);
  const ce = Math.cos(e);
  out.x = ce * Math.cos(A); out.y = Math.sin(e); out.z = -ce * Math.sin(A); out.elev = e;
  out.az = Math.atan2(out.x, out.z);
  return out;
}
// the moon: fixed in the north sky (CONTRACT conventions)
const ML = Math.hypot(0.12, 0.42, 0.90);
const MOON = [0.12 / ML, 0.42 / ML, 0.90 / ML];

// ------------------------------------------------------------------ handoff (sun height h = sin elev)
// The sun's light ends as its disc meets the horizon; the moon's light grows as the blue deepens. Between them the key
// colour is 0, the shadow strength is 0, and the key direction swings from one to the other (no visible jump).
const HAND = { sunOff: -0.005, sunFull: 0.05, swap: -0.035, swing: 0.03, moonOff: -0.065, moonFull: -0.2, shSun: 0.07, shMoon: -0.15 };

// ------------------------------------------------------------------ the hour table
const lin = (hex, k = 1) => {
  const n = parseInt(hex.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return [f((n >> 16) & 255) * k, f((n >> 8) & 255) * k, f(n & 255) * k];
};
// h: sun height. zen zenith · fog TINT of the horizon haze (away from the sun; hue only — its brightness comes from
// the rig) · fA fK haze radiance = tint × (fA·lum(sky ambient) + fK·lum(key)) · ins TINT of the in-scatter lobe toward
// the key (Mie glow by day, silver round the moon by night) · iK its gain × lum(sun or moon of the light table) · insX
// its exponent · glow the bright band on the horizon under the sun · fogD far haze density 1/m · veil the near veil's
// optical depth (saturates past veilL m: near clear, middle veiled, far = the slow haze) · mistK how thick the bands of mist lie
// (thick at night and dawn, thin at noon) · stars.  [owner: air]
// The LIGHT columns (ambient, sun, moon, rim, exposure key, bloom, shadow tint, grade) live in src/render/light-day.js
// (owner: light) and are sampled by the same h; each table may have rows of its own. When light darkens the night,
// the haze, the in-scatter and the mist darken with it (CONTRACT §light): no haze brightness is written here.
// [colour] zen, fog (horizon) and glow are written in display units in the colour script (src/gl/colour.js HOUR): radiance = display / E.
// The horizon follows the rig: fA is what makes tint × fA × lum(ambient) the written colour (fK 0).
const C = WB.colour;
const AIRY = [
  { ins: lin('#9aaee0'), iK: 0.06, insX: 9, fogD: 0.00022, veil: 0.5, veilL: 230, mistK: 1.1, stars: 1 },
  { ins: lin('#9aaee0'), iK: 0.06, insX: 9, fogD: 0.00022, veil: 0.5, veilL: 230, mistK: 1.1, stars: 1 },
  { ins: lin('#a8a6e2'), iK: 0.08, insX: 8, fogD: 0.00022, veil: 0.45, veilL: 240, mistK: 1.0, stars: 0.75 },
  { ins: lin('#c0aede'), iK: 0.12, insX: 7, fogD: 0.00022, veil: 0.42, veilL: 250, mistK: 0.9, stars: 0.3 },
  { ins: lin('#ecb49c'), iK: 0.2, insX: 6, fogD: 0.0002, veil: 0.4, veilL: 260, mistK: 0.9, stars: 0.05 },
  { ins: lin('#ffba80'), iK: 0.2, insX: 5, fogD: 0.00017, veil: 0.36, veilL: 280, mistK: 0.8, stars: 0 },
  { ins: lin('#ffd8a4'), iK: 0.16, insX: 5, fogD: 0.00013, veil: 0.2, veilL: 320, mistK: 0.5, stars: 0 },
  { ins: lin('#fff0dc'), iK: 0.09, insX: 5, fogD: 0.00012, veil: 0.14, veilL: 340, mistK: 0.25, stars: 0 },
  { ins: lin('#fff6ea'), iK: 0.08, insX: 5, fogD: 0.00011, veil: 0.12, veilL: 360, mistK: 0.15, stars: 0 },
];
const KEYS = C.HOUR.map((H, i) => {
  const e = 1 / H.E, hor = C.lin(H.hor), amb = WB.lightDay.KEYS[i].sky, lm = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return Object.assign({ h: H.h, zen: C.lin(H.zen).map((v) => v * e), fog: hor, fA: lm(hor) * e / lm(amb), fK: 0, glow: C.lamp(H.glow, H.glowE * e) }, AIRY[i]);
});
// tints: hue only (luminance 1); the rig gives the brightness
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
for (const r of KEYS) for (const k of ['fog', 'ins']) { const l = lum(r[k]) || 1; r[k] = r[k].map((v) => v / l); }
const VEC = ['zen', 'fog', 'ins', 'glow'];
const NUM = ['fA', 'fK', 'iK', 'insX', 'fogD', 'veil', 'veilL', 'mistK', 'stars'];
/**
 * Haze radiance from the rig (CONTRACT §light): fogOut = fog tint × (fA·lum(skyAmb) + fK·lum(key)) — the horizon haze
 * the far world fades into; insOut = ins tint × iK × (lum(sun)·[sun up or just below] + lum(moon)·[night]) — the lobe
 * toward the key. row = a sampled row (tints + gains), h sun height; sun/moon = the light table's raw columns.
 */
function haze(row, h, skyAmb, key, sun, moon, fogOut, insOut) {
  const f = row.fA * lum(skyAmb) + row.fK * lum(key);
  const i = row.iK * (lum(sun) * ss(-0.16, 0.0, h) + lum(moon) * (1 - ss(-0.1, 0.12, h)));
  const ft = row.fogT || row.fog, it = row.insT || row.ins;      // tints (light() keeps them in fogT / insT)
  for (let c = 0; c < 3; c++) { fogOut[c] = ft[c] * f; insOut[c] = it[c] * i; }
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LD = WB.lightDay;   // the light rig by hour (src/render/light-day.js, loaded first)
function newRow() { const o = { h: 0 }; for (const k of VEC) o[k] = [0, 0, 0]; for (const k of NUM) o[k] = 0; return LD.fields(o); }
/** Interpolate both tables (sky here, light in WB.lightDay) at sun height h into out (no allocation). */
function sample(h, out) {
  let i = 0;
  while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++;
  const A = KEYS[i], B = KEYS[i + 1];
  let f = Math.min(1, Math.max(0, (h - A.h) / (B.h - A.h)));
  f = f * f * (3 - 2 * f);
  for (const k of VEC) { const a = A[k], b = B[k], o = out[k]; o[0] = a[0] + (b[0] - a[0]) * f; o[1] = a[1] + (b[1] - a[1]) * f; o[2] = a[2] + (b[2] - a[2]) * f; }
  for (const k of NUM) out[k] = A[k] + (B[k] - A[k]) * f;
  LD.sample(h, out);
  out.h = h;
  return out;
}

const SUN = {}, ROW = newRow(), ROW2 = newRow();
/**
 * Everything the hour decides, at day fraction t. out (reused): row fields (see KEYS) plus
 * sunDir[3] sunY · keyDir[3] keyColor[3] shadow (strength 0..1) keyIsSun · day night twi (0..1) side (1 dusk, 0 dawn)
 * sunHigh[3] (sunlight up at cirrus height: first and last light) · glowAz (azimuth of the sun, rad).
 */
function light(t, out) {
  if (!out.sunDir) { Object.assign(out, newRow()); out.fogT = [0, 0, 0]; out.insT = [0, 0, 0]; out.sunDir = [0, 0, 0]; out.keyDir = [0, 0, 0]; out.keyColor = [0, 0, 0]; out.sunHigh = [0, 0, 0]; }
  sun(t, SUN);
  const h = SUN.y, H = HAND;
  sample(h, out);
  out.sunDir[0] = SUN.x; out.sunDir[1] = SUN.y; out.sunDir[2] = SUN.z; out.sunY = h; out.glowAz = SUN.az;
  // key direction: the sun above the swing, the moon below, a smooth swing between while the key is dark
  const w = ss(H.swap - H.swing, H.swap + H.swing, h);
  let kx = MOON[0] + (SUN.x - MOON[0]) * w, ky = MOON[1] + (Math.max(SUN.y, 0.05) - MOON[1]) * w, kz = MOON[2] + (SUN.z - MOON[2]) * w;
  const kl = Math.hypot(kx, ky, kz) || 1; kx /= kl; ky /= kl; kz /= kl;
  out.keyDir[0] = kx; out.keyDir[1] = ky; out.keyDir[2] = kz;
  out.keyIsSun = w > 0.5;
  const sk = ss(H.sunOff, H.sunFull, h), mk = ss(H.moonOff, H.moonFull, h);
  for (let i = 0; i < 3; i++) out.keyColor[i] = out.sun[i] * sk + out.moon[i] * mk;
  // the haze from the rig: out.fog / out.ins become radiance (tints kept in fogT / insT for the env provider)
  for (let i = 0; i < 3; i++) { out.fogT[i] = out.fog[i]; out.insT[i] = out.ins[i]; }
  haze(out, h, out.sky, out.keyColor, out.sun, out.moon, out.fog, out.ins);
  out.shadow = h > H.swap ? ss(H.sunOff, H.shSun, h) : ss(H.moonOff, H.shMoon, h);
  out.day = ss(-0.04, 0.12, h); out.night = ss(-0.1, -0.28, h);
  out.twi = 1 - ss(0.0, 0.22, Math.abs(h + 0.03));
  out.side = ss(-0.12, 0.12, -SUN.x);         // west = dusk
  // sunlight at cirrus height (≈ 8 km): sees the sun ~4° longer; colour of a lower sun
  sample(Math.min(0.82, h + 0.07), ROW2);
  const hk = ss(-0.1, -0.02, h);
  for (let i = 0; i < 3; i++) out.sunHigh[i] = ROW2.sun[i] * hk;
  return out;
}
/** Back-compat factors (round 3 API): {s twilight, side, az glow azimuth, night}, plus sunY, day. */
function cycle(t, out) {
  out = out || {};
  sun(t, SUN);
  const h = SUN.y;
  out.sunY = h; out.s = 1 - ss(0.0, 0.22, Math.abs(h + 0.03)); out.side = ss(-0.12, 0.12, -SUN.x); out.az = SUN.az;
  out.night = ss(-0.1, -0.28, h); out.day = ss(-0.04, 0.12, h);
  return out;
}

WB.skyDay = { sun, light, cycle, sample, haze, KEYS, HAND, MOON, SUN_CULM, SUN_P };
void ROW;
})(typeof globalThis !== 'undefined' ? globalThis : this);
