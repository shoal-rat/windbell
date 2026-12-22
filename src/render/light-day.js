/* WB.lightDay — the light rig by hour (owner: light). Pure: no GL, no DOM; loaded before sky-day.js, which merges it
   into WB.skyDay.light(t). Rows are keyed by sun height h = sin(elevation) and sampled on their own, so this table may
   have other rows than the sky table. Numbers and targets: docs/api/look.md §rig, docs/CONTRACT.md §light.
   Columns: sky / gnd hemisphere ambient (dome above, bounce below) · sun / moon the key's light before the handoff
   fade · rim · akey eye-adaptation key · bloomT bloom threshold · tint shadow tint + tintK its strength ·
   lift (grade black lift ×) · piv contrast pivot · sat saturation · round 5: ev base exposure (stops) · alo / ahi how far
   eye adaptation may move it (stops) · purk night colour response · wrap terminator wrap of hard surfaces · lamp point-
   light gain · dapple light through crown gaps · round 5b: aamt eye-adaptation amount (how much of the
   frame's own average it follows) · emis the gain of every glowing thing by hour (wbGlowGain / env.glow). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const lin = (hex, k = 1) => {
  const n = parseInt(hex.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return [f((n >> 16) & 255) * k, f((n >> 8) & 255) * k, f(n & 255) * k];
};
// [colour] the hues, the gains and the exposure of every hour come from the colour script (src/gl/colour.js HOUR), written in display
// units; here they become scene light: radiance = display / E. Exposure is fixed for the hour (aamt 0): a sheet keeps its colour
// whatever else is in the picture. The other columns are this file's.
const C = WB.colour, FILL_DAY = 1.1;
const REST = [
  { rim: 0.6, akey: 0.2, bloomT: 1.0, purk: 0.22, wrap: 0.12, lamp: 1.0, emis: 1.0 },
  { rim: 0.6, akey: 0.2, bloomT: 1.0, purk: 0.22, wrap: 0.12, lamp: 1.0, emis: 1.0 },
  { rim: 0.6, akey: 0.2, bloomT: 1.0, purk: 0.18, wrap: 0.13, lamp: 1.0, emis: 1.0 },
  { rim: 0.55, akey: 0.2, bloomT: 1.0, purk: 0.1, wrap: 0.15, lamp: 0.95, emis: 1.05 },
  { rim: 0.5, akey: 0.2, bloomT: 1.1, purk: 0, wrap: 0.2, lamp: 0.85, emis: 1.2 },
  { rim: 0.5, akey: 0.2, bloomT: 1.4, purk: 0, wrap: 0.12, lamp: 0.75, emis: 1.7 },
  { rim: 0.45, akey: 0.2, bloomT: 1.6, purk: 0, wrap: 0.1, lamp: 0.7, emis: 2.4 },
  { rim: 0.4, akey: 0.2, bloomT: 1.7, purk: 0, wrap: 0.1, lamp: 0.65, emis: 3.0 },
  { rim: 0.4, akey: 0.2, bloomT: 1.7, purk: 0, wrap: 0.1, lamp: 0.65, emis: 3.0 },
];
const KEYS = C.HOUR.map((H, i) => {
  const e = 1 / H.E, f = 1 / (H.h > 0 ? FILL_DAY : 1);
  return Object.assign({ h: H.h, sky: C.lamp(H.amb, H.ambE * e * f), gnd: C.lamp(H.gnd, H.gndE * e * f), sun: C.lamp(H.sun, H.sunE * e), moon: C.lamp(H.moon, H.moonE * e),
    tint: [1, 1, 1], tintK: 0, lift: 0, piv: 0.2, sat: 1, ev: Math.log2(H.E), alo: 0, ahi: 0, aamt: 0, dapple: 1, con: 1 / 1.1 }, REST[i]);
});
const VEC = ['sky', 'gnd', 'sun', 'moon', 'tint'];
const NUM = ['rim', 'akey', 'bloomT', 'tintK', 'lift', 'piv', 'sat', 'ev', 'alo', 'ahi', 'aamt', 'purk', 'wrap', 'lamp', 'emis', 'dapple', 'con'];
/** Add this table's fields to a row object (allocation happens here, once). */
function fields(o) { for (const k of VEC) o[k] = [0, 0, 0]; for (const k of NUM) o[k] = 0; return o; }
/** Interpolate the light columns at sun height h into out (no allocation; smooth between rows). */
function sample(h, out) {
  let i = 0;
  while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++;
  const A = KEYS[i], B = KEYS[i + 1];
  let f = Math.min(1, Math.max(0, (h - A.h) / (B.h - A.h)));
  f = f * f * (3 - 2 * f);
  for (const k of VEC) { const a = A[k], b = B[k], o = out[k]; o[0] = a[0] + (b[0] - a[0]) * f; o[1] = a[1] + (b[1] - a[1]) * f; o[2] = a[2] + (b[2] - a[2]) * f; }
  for (const k of NUM) out[k] = A[k] + (B[k] - A[k]) * f;
  return out;
}
WB.lightDay = { KEYS, VEC, NUM, fields, sample };
})(typeof globalThis !== 'undefined' ? globalThis : this);
