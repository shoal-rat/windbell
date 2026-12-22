/* WB.lightRig — the light rig's per-frame env hook (owner: light). Called by WB.view right after the env provider
   (src/render/sky.js) has filled env from the hour table: reads the light columns of WB.lightDay at the current sun
   height and fills what the chunks and the post chain need beyond the provider —
   env.rigv → Frame uRig[4] (docs/api/look.md §rig):
     [0] x night colour response (Purkinje) · y emissive gain by hour (wbGlowGain; round 5b, was spec gain) · z crown-gap dapple · w first cascade trees do
         not cast into (crowns from the sky map there; 4 = none)
     [1] sky-visibility maps: x,y near-map origin (world x,z) · z 1/extent · w 1 = valid   (WB.lightSky fills)
     [2] rgb ground bounce from the lit ground (key × ground albedo × gain) · w point-light (lamp) gain
     [3] depth per metre of each shadow cascade (WB.view fills, after fitting the cascades)
   env.wrap (terrain/props terminator wrap) · env.expoEv / env.adaptLo / env.adaptHi (exposure by hour, stops) · env.gradeCon (post contrast × by hour) · env.fill.
   Live knobs: WB.lightRig.params. No allocation per frame. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const LD = WB.lightDay;
const ROW = LD.fields({});
const params = {
  purk: 1, spec: 1, dapple: 1, lamp: 1,   // spec: wbSpec gain (a constant since round 5b)
  groundAlbedo: [0.13, 0.16, 0.11],  // mean albedo of what lies under things (grass, path, rock)
  bounce: 0.22,                      // lit ground → undersides (round 5b: 0.12 → 0.22, faces under a brim)
  bounceDay: 0.7, fillDay: 1.1,     // [paper] by day: a paper world throws its light about — shade is luminous and coloured, never black
  floraCascades: 2,                  // trees cast into cascades 0..n−1 (docs/api/flora.md); the map shades the rest
  fill: 1.0,                         // ambient fill gain (× the regional key/fill of the air table)
  adaptUp: 0.55,                     // round 5c: × the adaptation amount when the frame is darker than the hour's key
};
function apply(env, frame) {
  if (!env.rigv) env.rigv = new Float32Array(16);
  const h = env.sky ? env.sky[3] : -0.8;
  LD.sample(h, ROW);
  const r = env.rigv;
  r[0] = ROW.purk * params.purk; r[1] = ROW.emis; r[2] = ROW.dapple * params.dapple;
  env.glow = ROW.emis;   // round 5b: emissive gain by hour (CPU side; the GPU side is wbGlowGain())
  r[3] = Math.min(4, params.floraCascades);
  // ground bounce: the key on the ground below (shadow strength through the handoff)
  const L = env.moonDir, kc = env.moonColor, sh = env.sky ? env.sky[8] : 1;
  const dayK = env.day === undefined ? Math.max(0, Math.min(1, (h + 0.04) / 0.16)) : env.day;   // [paper]
  const e = Math.max(L[1], 0) * (params.bounce + (params.bounceDay - params.bounce) * dayK) * (0.35 + 0.65 * sh), ga = params.groundAlbedo;
  r[8] = kc[0] * ga[0] * e; r[9] = kc[1] * ga[1] * e; r[10] = kc[2] * ga[2] * e;
  r[11] = ROW.lamp * params.lamp;
  env.wrap = ROW.wrap;
  env.expoEv = ROW.ev; env.adaptLo = ROW.alo; env.adaptHi = ROW.ahi; env.adaptAmt = ROW.aamt;
  env.adaptUp = params.adaptUp;   // round 5c: brightening uses adaptAmt × this (a dark land frame is not lifted much)
  env.gradeCon = ROW.con;
  env.fill = params.fill * (1 + (params.fillDay - 1) * dayK) * (env.fillRegion || 1);
  void frame;
}
WB.lightRig = { apply, params, row: ROW };
})(typeof globalThis !== 'undefined' ? globalThis : this);
