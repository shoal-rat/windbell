/* WB.post — the post chain after the HDR scene (owner: look). Created by WB.view; modules never call it.
   1 eye adaptation: log-luminance of the frame on a tiny grid (32×18, low 16×9) → one 1×1 history texel blended with
     alpha (k = 1 − e^(−dt/τ); k = 1 on a camera jump) → exposure = env.exposure · 2^bias · clamp((key/avg)^amount)
   3 bloom: soft-knee prefilter (after exposure), 13-tap mip downsample with Karis average, tent upsample, wide mix
   3b [orch] 8 the small-book lens (title, photo mode, endings; never in flight): frame.focus = [distance m, strength] → a
     half-resolution gather (30 taps on a spiral, weighted by each tap's own circle) mixed in by the pixel's circle
   4 composite: exposure, bloom → filmic curve (wbTonemap) → grade (violet lift, split tone, saturation that
     holds pinks and teals, gentle contrast) → vignette → sRGB → blue-noise dither (FXAA on low).
   Knobs: WB.post.params (live) + env.bloom / env.exposureBias (regional air, src/render/sky.js).
   Numbers and meaning: docs/api/look.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};

/** Live-tunable grade/bloom/adaptation parameters (shared by every view). */
const params = {
  bloomThreshold: 0.8, bloomKnee: 0.7, bloomIntensity: 0.06, bloomRadius: 1.0, bloomWide: 0.3,
  bloomKneeK: 0.45, bloomWideNight: 0.9, // [light]
  shadowTint: [1, 1, 1], highlightTint: [1, 1, 1], saturation: 1, contrast: 1.1,   // [colour] print-true: the colour script decides, the grade adds nothing
  lift: [0.004, 0.0034, 0.011], vignette: 0.1, // [light] lift halved: the night's darks reach p5 ≤ 14
  adaptKey: 0.062, adaptAmount: 0.62, adaptMin: 0.5, adaptMax: 2.6, adaptTau: 1.1, jump: 40, adaptMinDay: 0.08,
  shadowTintDay: [1, 1, 1], highlightTintDay: [1, 1, 1],
  // [glow] round 6c — energy-conserving HDR bloom: the light ABOVE the knee (exposed units, knee starts at the hour's
  // threshold = the rig's white) is moved, not added: composite = hdr + k · (blur(E) − E). Lobes: level shares
  // f_i ∝ (1 − wide)·tight^i + wide·wideR^i, normalised over the levels in use (tight core + wide tail).
  bloomOn: true, bloomDebug: false, bloomKneeR: 0.6, bloomGain: 2.5, bloomGainHot: 1.0, bloomHot: 1.6, bloomK: 0.5, bloomKDay: 0.35, bloomKMax: 0.7,
  bloomTight: 0.6, bloomWideR: 0.9, bloomWideMix: 0.15, bloomWideMixNight: 0.25,
  glare: 1, glareNight: 0.05, glareDay: 0.04, // [glow] 6c lens glare round the key in frame (× key colour × 0.2 × exposure)
};

const ADAPT_GLSL = `
uniform sampler2D uAdapt;          // 1×1: r = smoothed mean log2 luminance
uniform vec4 uExpo;                // x env exposure·2^bias, y key (log2), z amount, w min
uniform float uExpoMax;
uniform float uExpoUp;             // [light] round 5c: × the amount when the frame is darker than the key (brightening)
uniform vec2 uLumEnc;              // stored = (v − y) / x   (identity for float targets)
float postExposure() {
  float avg = texelFetch(uAdapt, ivec2(0), 0).r * uLumEnc.x + uLumEnc.y, d = uExpo.y - avg;
  return uExpo.x * clamp(exp2(d * uExpo.z * (d > 0.0 ? uExpoUp : 1.0)), uExpo.w, uExpoMax);
}`;

const LUM_FS = `
#include <tonemap>
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uCell;                // size of one grid cell in uv
uniform vec2 uLumEnc;
out vec4 oColor;
void main() {
  float s = 0.0;
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
    vec2 o = (vec2(float(i), float(j)) - 1.0) * uCell * 0.3;
    float l = wbLuma(textureLod(uSrc, vUv + o, 0.0).rgb);
    s += log2(clamp(l, 1e-4, 6.0));    // the moon disc and bullet cores do not darken the world
  }
  oColor = vec4((s / 9.0 - uLumEnc.y) / uLumEnc.x, 0.0, 0.0, 1.0);
}`;
const ADAPT_FS = `
uniform sampler2D uLum;
uniform float uK;
uniform vec2 uLumEnc;
out vec4 oColor;
void main() {
  ivec2 n = textureSize(uLum, 0);
  float s = 0.0, ws = 0.0;
  for (int j = 0; j < 18; j++) for (int i = 0; i < 32; i++) {
    if (i >= n.x || j >= n.y) continue;
    vec2 q = (vec2(float(i), float(j)) + 0.5) / vec2(n) - 0.5;
    float w = 1.0 - 1.3 * dot(q, q);                         // centre-weighted metering
    s += (texelFetch(uLum, ivec2(i, j), 0).r * uLumEnc.x + uLumEnc.y) * w; ws += w;
  }
  oColor = vec4((s / ws - uLumEnc.y) / uLumEnc.x, 0.0, 0.0, uK);
}`;

const DOWN_FS = `
#include <frame>
#include <textures>
#include <tonemap>
${ADAPT_GLSL}
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;       // 1 / source size
uniform vec4 uPrefilter;   // x threshold, y knee, z 1 = first pass (exposure + prefilter + Karis)
uniform vec3 uBloomH;      // [glow] x glow gain G, y unused, z × share a burning core gives up
out vec4 oColor;
vec3 soft(vec3 c, float sky) { // [glow] 6c: the light a pixel gives up: 0 at the hour's white (T) … all of it at T·(1 + knee);
  float br = max(c.r, max(c.g, c.b)), T = uPrefilter.x;   // a core hotter than 4 … 16 T gives more (it would burn); the sky
  float x = clamp((br - T) / (T * uPrefilter.y), 0.0, 1.0), h = smoothstep(4.0 * T, 16.0 * T, br);   // (moon / sun disc) ÷ G:
  return c * (x * x * (3.0 - 2.0 * x) * mix(1.0, uBloomH.z, h) / mix(1.0, uBloomH.x, sky));   // its glow is pure spread (air owns it)
}
// [orch] 6d: a negative pixel (an extrapolated per-vertex light on a sub-pixel sliver) must never reach the weights: with
// a luma near −1 the division made a value of 10³…10⁶ and the bloom drew a ball of light over the frame
// [orch] 6d: 0 … 4096 by COMPARISON — max(NaN, 0.0) is NaN by the letter of GLSL (this GPU happens to return 0); a NaN compares
// false and becomes 0, an Inf becomes 4096: nothing invalid enters the chain on any driver
vec3 wbSane(vec3 c) { return mix(vec3(0.0), min(c, vec3(4096.0)), greaterThan(c, vec3(0.0))); }
vec3 karis(vec3 c) { c = wbSane(c); return c / (1.0 + wbLuma(c)); }
void main() {
  vec2 t = uTexel;
  vec3 a = texture(uSrc, vUv + t * vec2(-2, -2)).rgb, b = texture(uSrc, vUv + t * vec2(0, -2)).rgb, c = texture(uSrc, vUv + t * vec2(2, -2)).rgb;
  vec3 d = texture(uSrc, vUv + t * vec2(-1, -1)).rgb, e = texture(uSrc, vUv + t * vec2(1, -1)).rgb;
  vec3 f = texture(uSrc, vUv + t * vec2(-2, 0)).rgb, g = texture(uSrc, vUv).rgb, h = texture(uSrc, vUv + t * vec2(2, 0)).rgb;
  vec3 i = texture(uSrc, vUv + t * vec2(-1, 1)).rgb, j = texture(uSrc, vUv + t * vec2(1, 1)).rgb;
  vec3 k = texture(uSrc, vUv + t * vec2(-2, 2)).rgb, l = texture(uSrc, vUv + t * vec2(0, 2)).rgb, m = texture(uSrc, vUv + t * vec2(2, 2)).rgb;
  vec3 o;
  if (uPrefilter.z > 0.5) {
    float ex = postExposure();
    vec3 g0 = karis((d + e + i + j) * 0.25 * ex), g1 = karis((a + b + f + g) * 0.25 * ex), g2 = karis((b + c + g + h) * 0.25 * ex);
    vec3 g3 = karis((f + g + k + l) * 0.25 * ex), g4 = karis((g + h + l + m) * 0.25 * ex);
    o = g0 * 0.5 + (g1 + g2 + g3 + g4) * 0.125;
    float sky = step(0.99999, texelFetch(uSceneDepth, ivec2(clamp(vUv * uScreen.xy, vec2(0.0), uScreen.xy - 1.0)), 0).r); // [glow]
    o = soft(o / max(1.0 - wbLuma(o), 1e-3), sky);
  } else {
    o = (d + e + i + j) * 0.125 + (a + c + k + m) * 0.03125 + (b + f + h + l) * 0.0625 + g * 0.125;
  }
  oColor = vec4(max(o, 0.0), 1.0);
}`;
const UP_FS = `
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uWeight;     // how much of the wider level is added (wide, soft bloom)
out vec4 oColor;
void main() {
  vec2 t = uTexel * uRadius;
  vec3 s = texture(uSrc, vUv).rgb * 4.0;
  s += (texture(uSrc, vUv + vec2(-t.x, 0)).rgb + texture(uSrc, vUv + vec2(t.x, 0)).rgb + texture(uSrc, vUv + vec2(0, -t.y)).rgb + texture(uSrc, vUv + vec2(0, t.y)).rgb) * 2.0;
  s += texture(uSrc, vUv + vec2(-t.x, -t.y)).rgb + texture(uSrc, vUv + vec2(t.x, -t.y)).rgb + texture(uSrc, vUv + vec2(-t.x, t.y)).rgb + texture(uSrc, vUv + vec2(t.x, t.y)).rgb;
  oColor = vec4(s / 16.0 * uWeight, 1.0);
}`;
// ---- [orch] 8: a lens close to a small paper stage. uFocus = x focus distance (m), y strength, z largest circle (half-res px)
const FOCUS_GLSL = `
uniform vec4 uFocus;
float focusCircle(float z) { return clamp((z - uFocus.x) / max(z, 0.5) * uFocus.y, -1.0, 1.0) * uFocus.z; }   // px, < 0 nearer than the focus
`;
const FOCUS_PRE_FS = `
#include <frame>
#include <textures>
#include <depth>
${FOCUS_GLSL}
in vec2 vUv;
uniform sampler2D uSrc;
out vec4 oColor;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2, mx = ivec2(uScreen.xy) - 1;
  vec3 c = vec3(0.0); float a = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 q = min(p + ivec2(i & 1, i >> 1), mx);
    vec3 s = texelFetch(uSrc, q, 0).rgb; s = mix(vec3(0.0), min(s, vec3(64.0)), greaterThan(s, vec3(0.0)));
    c += s; a += focusCircle(wbLinearDepth(texelFetch(uSceneDepth, q, 0).r));
  }
  oColor = vec4(c * 0.25, a * 0.25);
}`;
const FOCUS_FS = `
${FOCUS_GLSL}
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;
out vec4 oColor;
void main() {
  vec4 c0 = texture(uSrc, vUv);
  vec3 farC = c0.rgb * 0.5, nearC = vec3(0.0); float farW = 0.5, nearW = 0.0;
  for (int i = 0; i < 40; i++) {                            // a still spiral, no noise: the composite's four taps close the gaps
    float r = sqrt((float(i) + 0.5) / 40.0) * uFocus.z, a = float(i) * 2.3999632;
    vec4 s = texture(uSrc, vUv + vec2(cos(a), sin(a)) * r * uTexel);
    float wf = clamp(s.a - r + 1.0, 0.0, 1.0), wn = clamp(-s.a - r + 1.0, 0.0, 1.0);
    farC += s.rgb * wf; farW += wf; nearC += s.rgb * wn; nearW += wn;
  }
  float cover = clamp(nearW / 40.0 * 2.2, 0.0, 1.0);
  oColor = vec4(mix(farC / farW, nearC / max(nearW, 1e-3), cover), cover);
}`;
const COMPOSITE_FS = `
#include <frame>
#include <tonemap>
#include <dither>
#include <depth>
${ADAPT_GLSL}
${FOCUS_GLSL}
in vec2 vUv;
uniform sampler2D uFocusTex;     // [orch] 8 half-res blurred scene, a = cover of what is nearer than the focus
uniform sampler2D uHdr;
uniform sampler2D uBloom;
uniform float uBloomOn;
uniform float uBloomIntensity;   // [glow] 6c: k, the share of the light above the knee that is spread (0 … 0.85)
uniform vec3 uBloomP;            // [glow] x threshold, y knee, z norm (share of level 0 = 1 / Σ products of the weights)
uniform float uBloomDbg;
uniform vec3 uBloomH;            // [glow] x glow gain G, y unused, z × share a burning core gives up
uniform vec4 uGlare;             // [glow] lens glare round the key (sun / moon) in frame: xy uv, z strength (0 off), w aspect
uniform vec3 uGlareC;            // [glow] key colour (scene-linear)         // [glow] dev: 1 = false colour of the exposed peak channel (bands of ×2 from the threshold)
uniform vec3 uGradeShadow;
uniform vec3 uGradeHigh;
uniform vec3 uLift;
uniform vec4 uGrade;      // x saturation, y contrast, z vignette, w 1 = write luma to alpha for FXAA (no dither)
uniform float uPivot;     // contrast pivot (display-linear): low at night, higher by day
uniform float uToe;       // [light] × the contrast below the pivot (1.15 by day … 1.45 at night)
// [feel] the lens (WB.feel.post): streaks at speed, chromatic fringe (2 taps), impact lines, bell ring ripple, hit desaturation + vignette pulse,
// harmony breath. One step; all zero → one texture read as before.
// [orch] 9 the streaks are what an open shutter sees, not a zoom of the whole picture: a point z metres away runs past by (metres flown while the shutter
// stands open) / z of its way from the vanishing point. So the sky, the isles far off and the shots before them stay sharp, only what rushes by close at the
// rim is drawn out, never further than uFeelD.w of the picture; round her nothing is drawn out at all.
uniform vec4 uFeelA;      // x blur, y chroma, z lines, w desat
uniform vec4 uFeelB;      // xy blur centre (uv), zw lines / ring centre (uv)
uniform vec4 uFeelC;      // x ring radius (height units), y ring strength, z vignette pulse, w breath
uniform vec4 uFeelD;      // x metres flown while the shutter is open, y her half height on the picture (height units), z unused, w longest streak (height units)
float feelNear(vec2 uv) { return wbLinearDepth(texelFetch(uSceneDepth, ivec2(clamp(uv * uScreen.xy, vec2(0.0), uScreen.xy - 1.0)), 0).r); }
vec3 feelHdr(vec2 uv) {
  float asp = uScreen.x * uScreen.w;
  if (uFeelC.y > 0.001) {                                   // bell: a slow wide ripple refracting the lens
    vec2 q = (uv - uFeelB.zw) * vec2(asp, 1.0); float rl = max(length(q), 1e-4), w = rl - uFeelC.x;
    uv -= (q / rl) / vec2(asp, 1.0) * uFeelC.y * 0.01 * (w / 0.06) * exp(-w * w / 0.0036);
  }
  vec3 c = texture(uHdr, uv).rgb;
  if (uFeelA.x + uFeelA.y < 0.002) return c;
  vec2 d = uv - uFeelB.xy;
  float dl = length(d * vec2(asp, 1.0)), edge = smoothstep(0.26, 0.80, dl);   // strongest in the outer third, none in the centre
  float ch = uFeelA.y * edge, k = 0.0;
  if (uFeelA.x * edge > 0.01) {
    vec2 o = d * 0.012; float z = min(feelNear(uv), min(feelNear(uv - o), feelNear(uv + o)));   // (the nearest of three: a trunk's streak runs out over what is behind it)
    float her = smoothstep(1.0, 1.9, length((uv - uFeelB.zw) * vec2(asp * 1.25, 1.0)) / uFeelD.y);
    k = min(uFeelD.x / max(z, 1.5), uFeelD.w / max(dl, 0.05)) * uFeelA.x * edge * her;
  }
  float px = k * dl * uScreen.y;                            // how long the streak is, in pixels
  if (px > 0.75) {                                          // blur taps toward the centre; the fringe rides the same taps
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 acc = c, ws = vec3(1.0);
    int taps = int(clamp(ceil(px * 0.75), 3.0, uWorld.w > 1.5 ? 14.0 : 9.0));   // a tap every pixel and a half: between two of them the filter fills in, and nothing shows
    jit = 0.5 + (jit - 0.5) * clamp(px / float(taps) - 1.5, 0.0, 1.0);          // (only where they stand further apart are they scattered)
    for (int i = 1; i <= 14; i++) {
      if (i > taps) break;
      float s = (float(i) - 1.0 + jit) / float(taps);
      vec3 w = vec3(max(0.0, 1.0 + ch * 3.0 * (s - 0.5)), 1.0, max(0.0, 1.0 - ch * 3.0 * (s - 0.5)));
      acc += texture(uHdr, uv - d * k * s).rgb * w; ws += w;
    }
    c = acc / ws;
  } else if (ch > 0.001) { vec2 o = d * ch * 0.008 * (1.0 - clamp(uFeelD.x * 4.0, 0.0, 1.0));   // (a blow while she hovers; at speed what is far stays clean)
    c.r = texture(uHdr, uv + o).r; c.b = texture(uHdr, uv - o).b; }
  return c;
}
out vec4 oColor;
void main() {
  float ex = postExposure();
  vec3 hdrIn = feelHdr(vUv);
  if (uFocus.y > 0.0) {                                     // [orch] 8 the small-book lens
    vec2 ft = 1.0 / vec2(textureSize(uFocusTex, 0));
    vec4 f = 0.25 * (texture(uFocusTex, vUv - ft) + texture(uFocusTex, vUv + ft) + texture(uFocusTex, vUv + vec2(ft.x, -ft.y)) + texture(uFocusTex, vUv + vec2(-ft.x, ft.y)));
    float px = focusCircle(wbLinearDepth(texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r));
    hdrIn = mix(hdrIn, f.rgb, max(smoothstep(0.3, 1.4, abs(px)), f.a));
  }
  vec3 hdr = mix(vec3(0.0), min(hdrIn, vec3(4096.0)), greaterThan(hdrIn, vec3(0.0))) * ex * (1.0 + 0.07 * uFeelC.w); // [feel] · [orch] 6d: never a negative or invalid light (by comparison: see karis)
  if (uBloomDbg > 0.5) { float br = max(hdr.r, max(hdr.g, hdr.b)) / uBloomP.x; float b = clamp(floor(log2(max(br, 1e-4)) + 4.0), 0.0, 8.0);
    oColor = vec4(b < 4.0 ? vec3(0.0, 0.0, b / 4.0) : vec3(b == 4.0 ? 0.0 : 1.0, b <= 5.0 ? 1.0 : (b == 6.0 ? 0.5 : 0.0), b >= 8.0 ? 1.0 : 0.0), 1.0); return; } // [glow] dev: blue < T · green T…2T · yellow 2…4T · orange 4…8T · red 8…16T · magenta > 16T
  if (uGlare.z > 0.0) {                                     // [glow] 6c: a hint of glare — a soft core glow, a wide faint halo
    vec2 q = (vUv - uGlare.xy) * vec2(uGlare.w, 1.0); float r = length(q);   // and six thin soft rays; no ghosts. Hidden by
    if (r < 0.6) {                                                           // what stands in front of the disc (5 depth taps)
      float occ = 0.0;
      for (int i = 0; i < 5; i++) {
        vec2 o = i == 0 ? vec2(0.0) : vec2(i == 1 ? 0.006 : i == 2 ? -0.006 : 0.0, i == 3 ? 0.006 : i == 4 ? -0.006 : 0.0);
        occ += step(0.99999, texelFetch(uSceneDepth, ivec2(clamp((uGlare.xy + o) * uScreen.xy, vec2(0.0), uScreen.xy - 1.0)), 0).r);
      }
      float a = atan(q.y, q.x);
      float star = pow(abs(cos(3.0 * a + 0.5)), 120.0) * exp(-r * 16.0) * smoothstep(0.01, 0.05, r);
      float halo = exp(-r * 26.0) * 0.8 + exp(-r * 8.0) * 0.2;
      hdr += uGlareC * ((halo + 0.12 * star) * occ * 0.2 * uGlare.z * ex);
    }
  }
  if (uBloomOn > 0.5) {                                     // [glow] 6c: spread, not added — hdr + k·(blur(E) − E)
    float br = max(hdr.r, max(hdr.g, hdr.b)), T = uBloomP.x, x = clamp((br - T) / (T * uBloomP.y), 0.0, 1.0);
    float sky = step(0.99999, texelFetch(uSceneDepth, ivec2(clamp(vUv * uScreen.xy, vec2(0.0), uScreen.xy - 1.0)), 0).r);
    float give = x * x * (3.0 - 2.0 * x) * mix(1.0, uBloomH.z, smoothstep(4.0 * T, 16.0 * T, br)) / mix(1.0, uBloomH.x, sky);
    // the source gives up k·E and gets back k·blur(E); OUTSIDE it (blur > E) the glow is × G — a lamp lights the air
    // round it; a wide source does not brighten itself (blur ≈ E on it)
    vec3 d = texture(uBloom, vUv).rgb * uBloomP.z - hdr * give;
    hdr += (d + max(d, 0.0) * (uBloomH.x - 1.0)) * uBloomIntensity;
  }
  vec3 c = wbTonemap(hdr);
  float l = wbLuma(c);
  // split tone: cool-violet shadows, near-neutral cool lights (warm practicals keep their own hue)
  c *= mix(uGradeShadow, uGradeHigh, smoothstep(0.04, 0.6, l));
  // saturation that holds: more in the mid tones, a little extra for pinks and teals, none forced into the blacks
  float sat = uGrade.x;
  vec3 cs = c - vec3(l);
  c = vec3(l) + cs * sat;
  c = max(c, 0.0);
  // [light] contrast (round 5b): below the pivot a power (same slope at the pivot), above it the old linear S — the
  // linear form clipped every value below ~¼ of the pivot to black (noon shade, the faint sky at night)
  vec3 cd = uPivot * pow(c / uPivot, vec3(uGrade.y * uToe)), cl = (c - uPivot) * uGrade.y + uPivot;   // C1 at the pivot
  c = clamp(mix(cd, cl, step(uPivot, c)), 0.0, 1.0);
  // lifted violet blacks
  c += uLift * pow(1.0 - clamp(l * 3.0, 0.0, 1.0), 3.0);
  vec2 q = (vUv - 0.5) * vec2(uScreen.x * uScreen.w, 1.0);
  c = mix(c, vec3(wbLuma(c)) * vec3(0.94, 0.97, 1.06), clamp(uFeelA.w * 0.7, 0.0, 0.85)); // [feel] hit: desaturate
  c *= 1.0 - clamp(uGrade.z + uFeelC.z * 0.45, 0.0, 0.9) * smoothstep(0.4 - 0.15 * uFeelC.z, 1.1, length(q) * 1.15); // [feel] + vignette pulse
  vec3 s = wbLinearToSrgb(c);
  if (uGrade.w > 0.5) oColor = vec4(s, dot(s, vec3(0.299, 0.587, 0.114)));
  else oColor = vec4(wbDither(s, gl_FragCoord.xy), 1.0);
}`;
const FXAA_FS = `
#include <frame>
#include <dither>
in vec2 vUv;
uniform sampler2D uLdr;
out vec4 oColor;
void main() {
  vec2 r = uScreen.zw;
  float lM = texture(uLdr, vUv).a;
  float lNW = texture(uLdr, vUv + vec2(-1.0, -1.0) * r).a, lNE = texture(uLdr, vUv + vec2(1.0, -1.0) * r).a;
  float lSW = texture(uLdr, vUv + vec2(-1.0, 1.0) * r).a, lSE = texture(uLdr, vUv + vec2(1.0, 1.0) * r).a;
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
  float red = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * r;
  vec3 a = 0.5 * (texture(uLdr, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(uLdr, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture(uLdr, vUv - dir * 0.5).rgb + texture(uLdr, vUv + dir * 0.5).rgb);
  float lB = dot(b, vec3(0.299, 0.587, 0.114));
  vec3 c = (lB < lMin || lB > lMax) ? a : b;
  if (lMax - lMin < max(0.0312, lMax * 0.125)) c = texture(uLdr, vUv).rgb;
  oColor = vec4(wbDither(c, gl_FragCoord.xy), 1.0);
}`;

const ST_POST = { blend: 'off', depthTest: false, depthWrite: false, cull: 'none', offset: null }, ST_ADD = { blend: 'add' }, ST_OFF = { blend: 'off' };
const ST_ALPHA = { blend: 'alpha' };
// [feel] WB.feel.post → composite uniforms (zero on low and when WB.feel is absent)
const feelA = new Float32Array(4), feelB = new Float32Array([0.5, 0.5, 0.5, 0.5]), feelC = new Float32Array(4), feelD = new Float32Array([0, 0.1, 0, 0.02]);
function feelUniforms(p, q) {
  const f = WB.feel && WB.feel.post;
  if (!f || !f.on || q.index === 0) { feelA.fill(0); feelC.fill(0); }
  else {
    feelA[0] = f.rush; feelA[1] = f.chroma; feelA[2] = f.lines; feelA[3] = f.desat;
    feelB[0] = f.cx; feelB[1] = f.cy; feelB[2] = f.lx; feelB[3] = f.ly;
    feelD[0] = f.flown; feelD[1] = f.her;
    feelC[0] = 0.05 + 1.1 * f.ring; feelC[1] = f.ringA; feelC[2] = f.vig; feelC[3] = f.breath;
  }
  p.set('uFeelA', feelA); p.set('uFeelB', feelB); p.set('uFeelC', feelC); p.set('uFeelD', feelD);
}
function create(g, V) {
  const gl = g.gl, VS = WB.glsl.fullscreenVS;
  const down = g.program('post.down', VS, DOWN_FS), up = g.program('post.up', VS, UP_FS);
  const comp = g.program('post.composite', VS, COMPOSITE_FS), fxaa = g.program('post.fxaa', VS, FXAA_FS);
  const lumP = g.program('post.lum', VS, LUM_FS), adaptP = g.program('post.adapt', VS, ADAPT_FS);
  const focPre = g.program('post.focusPre', VS, FOCUS_PRE_FS), focP = g.program('post.focus', VS, FOCUS_FS), focU = new Float32Array(4); let foA = null, foB = null; // [orch] 8
  const mips = [];
  let ldr = null, W = 1, H = 1, lum = null, adapt = null, fresh = true, lumTier = -1;
  const floatLum = !!(g.caps.colorHalf || g.caps.colorFloat);
  const lumFmt = floatLum ? (g.caps.colorHalf ? 'rgba16f' : 'rgba32f') : 'rgba8';
  const lumEnc = new Float32Array(floatLum ? [1, 0] : [16, -13]);      // rgba8: log2 L ∈ [−13, 3]
  const texel = new Float32Array(2), pre = new Float32Array(4), grade = new Float32Array(4), cell = new Float32Array(2);
  const expo = new Float32Array(4);
  const last = new Float32Array(3), gShadow = new Float32Array(3), gHigh = new Float32Array(3), gLift = new Float32Array(3); // [sky]
  const P = { mips, stats: { adapt: true } };
  const glare = new Float32Array(4), glareC = new Float32Array(3); // [glow]
  const lobe = new Float32Array(8), bloomP = new Float32Array([1, 0.2, 1]), bloomH = new Float32Array([3, 1, 1.6]); // [glow]
  function makeLum(tier) {
    lumTier = tier;
    const lw = tier === 0 ? 16 : 32, lh = tier === 0 ? 9 : 18;
    if (lum) lum.dispose();
    lum = g.target({ w: lw, h: lh, colors: [lumFmt], depth: null, filter: 'nearest' });
    if (!adapt) adapt = g.target({ w: 1, h: 1, colors: [lumFmt], depth: null, filter: 'nearest' });
    fresh = true;
  }
  P.resize = (w, h) => {
    W = w; H = h;
    for (const m of mips) m.dispose();
    mips.length = 0;
    const fmt = g.caps.hdrFormat;
    let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < 8 && mw >= 2 && mh >= 2; i++) { mips.push(g.target({ w: mw, h: mh, colors: [fmt], depth: null })); mw >>= 1; mh >>= 1; }
    if (ldr) ldr.resize(w, h); else ldr = g.target({ w, h, colors: ['rgba8'], depth: null });
    if (foA) { foA.dispose(); foB.dispose(); foA = foB = null; } // [orch] 8 made again when the lens is next used
    fresh = true;
  };
  /** Force the next frame to adapt at once (teleports, respawn, quality change). */
  P.snap = () => { fresh = true; };
  /** src: HDR texture (resolved scene). Renders to the canvas. */
  P.run = (src, frame) => {
    const q = frame.q, env = frame.env, levels = q.bloom && params.bloomOn ? Math.min(q.bloomLevels, mips.length) : 0; // [glow] bloomOn: dev toggle
    if (lumTier !== q.index) makeLum(q.index);
    g.state(ST_POST);
    // ---- 1 eye adaptation
    const e = frame.eye, jump = Math.hypot(e[0] - last[0], e[1] - last[1], e[2] - last[2]);
    last[0] = e[0]; last[1] = e[1]; last[2] = e[2];
    const k = fresh || jump > params.jump ? 1 : 1 - Math.exp(-frame.dt / params.adaptTau);
    fresh = false;
    lum.bind();
    lumP.use(); lumP.tex('uSrc', src); cell[0] = 1 / lum.w; cell[1] = 1 / lum.h; lumP.set('uCell', cell); lumP.set('uLumEnc', lumEnc);
    g.fullscreen();
    adapt.bind();
    g.state(ST_ALPHA);
    adaptP.use(); adaptP.tex('uLum', lum.colors[0]); adaptP.set('uK', k); adaptP.set('uLumEnc', lumEnc);
    g.fullscreen();
    g.state(ST_OFF);
    // [sky] the adaptation key follows the hour (env.adaptKey: dark nights, bright days); the floor drops by day so a
    // noon frame can come down as far as it needs (bloom and exposure must not kill emissives: they are HDR above it)
    const dayK = env.day || 0;
    // [light] exposure by hour: a base exposure per hour (env.expoEv, stops) that adaptation may only move within
    // [adaptLo, adaptHi] stops — the night cannot be re-brightened, a noon frame of sky vs shade still balances
    const hasRig = env.expoEv !== undefined;
    expo[0] = env.exposure * Math.pow(2, (env.exposureBias || 0) + (hasRig ? env.expoEv : 0)); expo[1] = Math.log2(env.adaptKey || params.adaptKey); expo[2] = hasRig && env.adaptAmt ? env.adaptAmt : params.adaptAmount; // [light] amount by hour
    expo[3] = hasRig ? Math.pow(2, env.adaptLo) : params.adaptMin + (params.adaptMinDay - params.adaptMin) * dayK;
    const expoMax = hasRig ? Math.pow(2, env.adaptHi) : params.adaptMax;
    const expoUp = hasRig && env.adaptUp !== undefined ? env.adaptUp : 1; // [light] round 5c: a bright frame is held down more than a dark one is lifted
    const setExpo = (p) => { p.tex('uAdapt', adapt.colors[0]); p.set('uExpo', expo); p.set('uExpoMax', expoMax); p.set('uExpoUp', expoUp); p.set('uLumEnc', lumEnc); };
    // ---- 3 bloom
    if (levels > 0) {
      down.use(); setExpo(down);
      bloomH[0] = params.bloomGain; bloomH[1] = params.bloomGainHot; bloomH[2] = params.bloomHot; down.set('uBloomH', bloomH); // [glow]
      for (let i = 0; i < levels; i++) {
        const s = i === 0 ? src : mips[i - 1].colors[0];
        const sw = i === 0 ? W : mips[i - 1].w, sh = i === 0 ? H : mips[i - 1].h;
        mips[i].bind();
        texel[0] = 1 / sw; texel[1] = 1 / sh; down.set('uTexel', texel);
        // [light] threshold by hour (exposed units: moonlit white ≈ 0.9 stays below it at night, only emissives bloom);
        // the knee is at most half the threshold so the soft start never reaches the lit world (no fog of glow)
        pre[0] = env.bloomThreshold || params.bloomThreshold; pre[1] = params.bloomKneeR; // [glow] 6c: knee T … T·(1 + kneeR) above white
        pre[2] = i === 0 ? 1 : 0; pre[3] = 0; down.set('uPrefilter', pre);
        down.tex('uSrc', s);
        g.fullscreen();
      }
      up.use(); up.set('uRadius', params.bloomRadius); // [glow] (down.uBloomH set above)
      g.state(ST_ADD);
      // [glow] 6c: level shares f_i (tight core + wide tail, wider by night); m_{i−1} += (f_i / f_{i−1}) · m_i, so
      // level 0 ends as Σ f_i·blur_i / f_0 → × f_0 in the composite = unit energy
      const wm = params.bloomWideMix + (params.bloomWideMixNight - params.bloomWideMix) * (env.night || 0);
      let fs = 0;
      for (let i = 0; i < levels; i++) { lobe[i] = (1 - wm) * Math.pow(params.bloomTight, i) + wm * Math.pow(params.bloomWideR, i); fs += lobe[i]; }
      bloomP[2] = lobe[0] / fs;
      for (let i = levels - 1; i > 0; i--) {
        mips[i - 1].bind();
        texel[0] = 1 / mips[i].w; texel[1] = 1 / mips[i].h; up.set('uTexel', texel);
        up.set('uWeight', lobe[i] / lobe[i - 1]);
        up.tex('uSrc', mips[i].colors[0]);
        g.fullscreen();
      }
      g.state(ST_OFF);
      bloomP[0] = pre[0]; bloomP[1] = pre[1];
    }
    // ---- [glow] 6c: glare round the key light when its disc is in frame (all tiers; one branch + 5 depth taps near it)
    glare[2] = 0;
    if (params.glare > 0 && env.moonDir) {
      const vp = frame.viewProj, md = env.moonDir;
      const x = vp[0] * md[0] + vp[4] * md[1] + vp[8] * md[2], y = vp[1] * md[0] + vp[5] * md[1] + vp[9] * md[2], w = vp[3] * md[0] + vp[7] * md[1] + vp[11] * md[2];
      if (w > 0.05) {
        const u = (x / w) * 0.5 + 0.5, v = (y / w) * 0.5 + 0.5;
        if (u > -0.02 && u < 1.02 && v > -0.02 && v < 1.02) {
          const kc = env.moonColor, day = dayK;
          glare[0] = u; glare[1] = v; glare[3] = W / H; glare[2] = params.glare * (params.glareNight + (params.glareDay - params.glareNight) * day);
          glareC[0] = kc[0]; glareC[1] = kc[1]; glareC[2] = kc[2];
        }
      }
    }
    // ---- 3b [orch] 8 the small-book lens
    const fo = frame.focus; focU[1] = 0;
    if (fo && fo[1] > 0.004 && q.index >= 1) {
      if (!foA) { const fw = Math.max(1, W >> 1), fh = Math.max(1, H >> 1); foA = g.target({ w: fw, h: fh, colors: [g.caps.hdrFormat], depth: null }); foB = g.target({ w: fw, h: fh, colors: [g.caps.hdrFormat], depth: null }); }
      focU[0] = fo[0]; focU[1] = fo[1]; focU[2] = Math.max(3, H / 80);
      foA.bind(); focPre.use(); focPre.tex('uSrc', src); focPre.set('uFocus', focU); g.fullscreen();
      foB.bind(); focP.use(); focP.tex('uSrc', foA.colors[0]); focP.set('uFocus', focU); texel[0] = 1 / foA.w; texel[1] = 1 / foA.h; focP.set('uTexel', texel); g.fullscreen();
    }
    // ---- 4 composite
    const useFxaa = !!q.fxaa;
    if (useFxaa) ldr.bind(); else g.bindScreen();
    comp.use(); setExpo(comp);
    comp.tex('uHdr', src); comp.tex('uBloom', levels > 0 ? mips[0].colors[0] : src);
    comp.set('uBloomOn', levels > 0 ? 1 : 0); // [glow] 6c: k by hour × regional env.bloom
    const bk = (params.bloomK + (params.bloomKDay - params.bloomK) * dayK) * (env.bloom !== undefined ? env.bloom : 1);
    comp.set('uBloomIntensity', Math.min(params.bloomKMax, bk)); comp.set('uBloomP', bloomP); comp.set('uBloomDbg', params.bloomDebug ? 1 : 0); comp.set('uBloomH', bloomH); comp.set('uGlare', glare); comp.set('uGlareC', glareC);
    comp.set('uFocus', focU); comp.tex('uFocusTex', focU[1] > 0 ? foB.colors[0] : src); // [orch] 8
    // [sky] grade by hour: violet split tone and lifted blacks at night, nearly neutral by day; contrast pivot follows the key
    for (let i = 0; i < 3; i++) {
      gShadow[i] = params.shadowTint[i] + (params.shadowTintDay[i] - params.shadowTint[i]) * dayK;
      gHigh[i] = params.highlightTint[i] + (params.highlightTintDay[i] - params.highlightTint[i]) * dayK;
      gLift[i] = params.lift[i] * (env.gradeLift !== undefined ? env.gradeLift : 1);
    }
    comp.set('uGradeShadow', gShadow); comp.set('uGradeHigh', gHigh); comp.set('uLift', gLift);
    comp.set('uPivot', env.gradePivot || 0.16);
    comp.set('uToe', 1); // [colour] print-true: no toe (sky.js places the faint stars with the same number)
    grade[0] = env.gradeSat || params.saturation; grade[1] = params.contrast * (env.gradeCon || 1); // [light] contrast by hour
    grade[2] = params.vignette; grade[3] = useFxaa ? 1 : 0;
    comp.set('uGrade', grade);
    feelUniforms(comp, q); // [feel]
    g.fullscreen();
    if (useFxaa) {
      g.bindScreen();
      fxaa.use(); fxaa.tex('uLdr', ldr.colors[0]);
      g.fullscreen();
    }
  };
  /** debug/tools only (GPU readback): {avgLog2, exposure} of the adaptation history. */
  P.readAdapt = () => {
    if (!adapt) return null;
    adapt.bind();
    let v;
    if (floatLum) { const b = new Float32Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, b); v = b[0]; }
    else { const b = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); v = b[0] / 255 * lumEnc[0] + lumEnc[1]; }
    g.bindScreen();
    const env = V.env, rig = env.expoEv !== undefined; // [light]
    const mn = rig ? Math.pow(2, env.adaptLo) : params.adaptMin + (params.adaptMinDay - params.adaptMin) * (env.day || 0);
    const mx = rig ? Math.pow(2, env.adaptHi) : params.adaptMax;
    const dk = Math.log2(env.adaptKey || params.adaptKey) - v, up = dk > 0 && rig && env.adaptUp !== undefined ? env.adaptUp : 1; // [light] 5c
    const ex = env.exposure * Math.pow(2, (env.exposureBias || 0) + (rig ? env.expoEv : 0)) * Math.min(mx, Math.max(mn, Math.pow(2, dk * up * (rig && env.adaptAmt ? env.adaptAmt : params.adaptAmount))));
    return { avgLog2: v, avg: Math.pow(2, v), exposure: ex };
  };
  P.dispose = () => { for (const m of mips) m.dispose(); if (ldr) ldr.dispose(); if (lum) lum.dispose(); if (adapt) adapt.dispose(); if (foA) { foA.dispose(); foB.dispose(); } };
  return P;
}

WB.post = { create, params };
})(typeof globalThis !== 'undefined' ? globalThis : this);
