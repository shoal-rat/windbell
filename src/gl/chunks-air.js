/* WB.glsl — the air chunks (owner: air): `fog` (aerial perspective for every lit surface, the same colour the sky dome
   uses at the horizon). Split from chunks.js so the light owner and the air owner never edit one file.
   Signatures wbFogColor(rd) · wbFogAmount(P) · wbFog(c, P) are fixed (docs/CONTRACT.md §light).
   Model (docs/api/sky.md §air): two planes at island scale —
     · near veil: optical depth veil·(1 − e^(−d²/L²)) — clear and saturated inside ~60 m, a veil over the middle
       (60–400 m) that lowers contrast and shifts hue toward the horizon colour, saturating so the long view holds;
     · far haze: uFogColor.w·d + the spray over the cloud sea — other islands fold into one family of values.
   Mist that lies on the land is cut paper (src/render/mist.js), not a term here.
   All radiances come from the rig (sky.js): when the light owner darkens the night, the haze darkens with it. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const G = WB.glsl = WB.glsl || {};

/* ---- fog: distance + exponential height fog. Colour = the horizon haze of the hour (blue-violet at
   night, pale blue by day), the sun's Mie glow round its azimuth (also below the horizon at dawn and dusk), a silver lobe
   toward the moon at night, the horizon band under the sun (uReserved[0]). Same colour the sky dome uses at the horizon
   and the cloud sea fades into, so far islands, clouds and sky meet without a seam.
   uAir (Frame [248], filled by sky.js → env.airv): [0] x near-veil optical depth, y 1/L² of the veil (1/m²); the rest is free. */
G.fog = `
#include <frame>
// the moon's direction is a fixed convention (CONTRACT); only the sky's own chunks use it (lit modules use the key)
const vec3 WB_MOON = vec3(0.12204, 0.42713, 0.89617);
/** Fog colour seen along unit direction rd. */
vec3 wbFogColor(vec3 rd) {
  float sy = uSky[0].w;
  float kM = 1.0 - smoothstep(-0.1, 0.12, sy), kS = smoothstep(-0.16, 0.0, sy);
  float m = max(dot(rd, WB_MOON), 0.0), ms = max(dot(rd, uSky[0].xyz), 0.0);
  vec3 c = uFogColor.rgb + uFogMoon.rgb * (kM * 0.8 * pow(m, uFogMoon.w));   // [colour] added, not mixed: the horizon's own colour stays
  // broad moon-side brightening of the northern haze at night: silver toward the moon
  float m4 = m * m; m4 *= m4;
  c += uFogMoon.rgb * kM * 0.06 * m4 * m4;   // [air, 6c] narrower (5c 0.08 m² + 0.08 m⁴ lifted the whole moon half of the world)
  // the sun's glow in the haze: wide and warm when low, so the sun side of the horizon is brighter than the other
  c += uFogMoon.rgb * kS * (0.5 * pow(ms, uFogMoon.w) + 0.18 * ms * ms);
  // the band on the horizon under the sun (gold at sunset, rose at dawn, white by day)
  vec2 gd = vec2(sin(uReserved[0].w), cos(uReserved[0].w));
  float az = dot(rd.xz, gd) * inversesqrt(max(dot(rd.xz, rd.xz), 1e-6));
  float lobe = az * 0.5 + 0.5; lobe *= lobe; lobe *= lobe; lobe = mix(lobe, lobe * lobe, 0.6);   // ≈ ±70° around the sun
  c += uReserved[0].rgb * lobe * exp(-abs(rd.y) * 7.0);
  // [air, 5b] by day a brighter, whiter band right on the horizon: the haze over the far deck catches the sun
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * 1.05, uSky[1].w * 0.2 * exp(-abs(rd.y + 0.01) * 28.0));
  return c;
}
// [air, 5b] 1 = the sea spray counts; the cloud sea sets 0 (its crests are IN the spray, not behind it)
float gWbSpray = 1.0;
// optical depth of an exponential layer a·exp(−b·(y − base)) (capped at the base) along camera → P
float wbFogLayer(float a, float b, float base, float y0, float y1, float d) {
  float e0 = exp(-b * max(y0 - base, 0.0)), e1 = exp(-b * max(y1 - base, 0.0));
  float dy = y1 - y0;
  float hk = abs(b * dy) > 1e-3 ? (e0 - e1) / (b * dy) : e0;
  return a * d * max(hk, 0.0);
}
// optical depth of the haze along camera → P: veil + far haze + sea spray
float wbAirTau(vec3 P, out float d) {
  vec3 C = uCamPos.xyz;
  d = length(P - C);
  // the veil thins with height above the cloud sea (scale height 320 m): high views over the deck stay clear
  // (the far haze too, but it keeps a third: islands kilometres away still fold into the horizon colour)
  float hk = wbFogLayer(1.0, 1.0 / 320.0, uFogParams.z, C.y, P.y, 1.0);
  float veil = uAir[0].x * (1.0 - exp(-d * d * uAir[0].y)) * hk;
  return veil + uFogColor.w * d * (0.35 + 0.65 * hk) + gWbSpray * wbFogLayer(uFogParams.x, uFogParams.y, uFogParams.z, C.y, P.y, d);
}
/** Fog opacity 0..max between the camera and P. */
float wbFogAmount(vec3 P) {
  float d, t = wbAirTau(P, d);
  return min(1.0 - exp(-t), uFogParams.w);
}
/** Apply aerial perspective to a lit colour at world position P. Near haze is deeper and bluer, far haze lifts to the
    colour of the horizon: planes separate by value and hue. Reaches exactly wbFogColor at max opacity (sky seam). */
vec3 wbFog(vec3 c, vec3 P) {
  float d, t = wbAirTau(P, d), f = 1.0 - exp(-t);
  vec3 hz = wbFogColor((P - uCamPos.xyz) / max(d, 1e-4));
  return mix(c, hz * mix(vec3(0.86, 0.92, 1.0), vec3(1.0), smoothstep(0.0, uFogParams.w, f)), min(f, uFogParams.w));
}
`;

})(typeof globalThis !== 'undefined' ? globalThis : this);
