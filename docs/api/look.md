# look API — light, exposure, post: how a colour reaches the screen (owner: orchestrator)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source of truth = code: `src/gl/colour.js` (every colour, every hour) · `src/gl/chunks.js` (shading) · `src/render/light-day.js` `light-rig.js` `light-skyvis.js` `light-ao.js` · `src/render/post.js`. The look itself (paper, shapes, colour script): `docs/api/paper.md`.
§key: env=`V.env` (filled every frame by `WB.sky.provide`) · PP=`WB.post.params` (live, JS) · E=the hour's exposure
C round 8 (2026-12-22) replaced the realistic rig of rounds 5–7 by the PRINT-TRUE rig. The old numbers (key : fill 200 : 1, eye adaptation, per-hour contrast, night levels 5c) are gone from the code; do not tune against them.

## §print-true
F by day a sheet facing the sun shows exactly the colour written in `colour.js`; its shade shows `wbShadeOf` = the same dye, deeper, × the sky's fill. What looks wrong is a wrong colour or a wrong normal — N compensating in a shader, N private exposure, ambient, fog or bloom constants. Need a knob → Q.
F exposure = the hour's E and nothing else: `env.expoEv` = log2 E, adaptation amount 0 (`alo ahi aamt` = 0). The post chain still measures the frame (a hook for later), it does not move the picture.
F tone curve `wbTonemap`: straight line to 0.82, soft shoulder above; grade neutral (tint, saturation, contrast, lift, toe all 1 / 0), vignette 0.1.
A `wbWhite()` = 1/E (Frame `uGroundAmb.w`) = the radiance that shows as paper white at this hour: an unlit printed thing = colour × `wbWhite()` × (1 lit … ≈ .55 shade).
A `wbGlowGain()` (JS `env.glow`; column `emis`: night 1 · civil 1.05 · sunrise 1.2 · golden 1.7 · day 2.4–3.0): × every emissive tuned at midnight.

## §hours — `WB.colour.HOUR`, rows keyed by the sun's height h = sin(elevation), smoothstep between rows
C columns `[L, C, h]` + strength: `sun moon` (key) · `amb` (fill from above) · `gnd` (from below) · `zen hor glow` (dome, haze) · `E`. `light-day.js` turns them into scene light: radiance = display / E. Night: silver-blue key 0.78, violet fill 0.125, E 0.36 · sunrise: apricot key 0.90, lilac fill 0.34, E 0.28 · noon: warm white key 0.80, sky fill 0.48, ground 0.22, E 0.177.
C the other columns of `light-day.js` (`REST`): rim · bloomT (1.0 night … 1.7 noon) · purk (night colour response 0.22 → 0) · wrap · lamp (1 night … 0.65 noon) · emis.
F key light: the moon by night, the sun by day, handed over through twilight with the shadow strength at 0 (docs/api/sky.md §handoff). `tests/sky.test.cjs` limits the key's step per 0.1 s.

## §shading — chunk `lighting` (signatures F)
A `wbShadePaper(albedo, N, P, ao, thin, emissive)` a sheet (thin 1 = one sheet: light comes through) · `wbShade(albedo, N, P, ao, emissive)` / `wbShadeEx(…, shadowed)` solid card · `wbShadeFoliage(albedo, N, P, ao, thick, emissive)` · `wbShadeFigure(albedo, N, P, ao, emissive)` · `wbShadeOf(albedo, fill)` the shade term (keeps the dye's hue; warm sheets stay warm) · `wbAmbOcc(albedo, x)` ONE occlusion: baked ao × `wbSkyVis(P)` × SSAO · `wbPointLights(P, N)` lamps · `wbFog(c, P)` last.
N `wbSpec` except wet foil in the mirror region; N sheen; N own ambient; N baked light; N light added after wbShade*.
F shadows: fixed kernels of hardware-compared taps, N rotation, N jitter: 5×5 tent from 9 taps (high / ultra), 3×3 from 4 (med), 1 tap for leaves and the occlusion's key share; beyond the last cascade and on low `wbFarKey` = crown gaps × the terrain's horizon.
F sky visibility (`light-skyvis.js`): near map 512² × 2 m, far 256² × 22 m; `wbSkyVis` 0.1 … 1, folded into the ambient by wbShade* (N multiply again). Occlusion (`light-ao.js`, off on low): half res, 6 / 10 / 16 samples, fixed 4×4 interleave, two targets: (ambient share × seam, depth, contact) + (bounced colour). CONTACT = a march of 5 / 8 / 12 steps toward the key in screen space (reach 0.42 m): hooves, blades, pebbles stand on the ground. SEAM = the nearest samples darken the joint of two sheets (0.62, gone at 26–60 m). BOUNCE = the lit colour of the sheets round a point (0.8; × seam²: a joint stays dark). The same pass draws the fold and the pale cut edge of everything opaque — N own outlines. Debug `WB.lightAO.params.show` 1 factor · 2 bounce · 3 factor | contact.
F lamps (`wbLampSum`): the sum of all lamps at a point bends under 0.7 × paper white, hue kept: a wall beside three lamps glows, it never burns out.
F no negative light: a fragment never writes radiance < 0, NaN or Inf (varyings `centroid`, clamp by comparison); `node tools/hdrscan.mjs` finds the module.

## §frame UBO (std140; 284 floats, [280] `uPop` = the page, docs/api/render.md §page)
A `uMoonDir` / `uMoonColor` = the KEY light (sun by day; alias `uKeyDir` `uKeyColor`) · [224] `uWbLook[2]` [0] unused (0 since 8r) · fill, key gain, air (dust), region warmth · [232] `uSky[4]` sun direction + h · high sunlight + day · shadow strength, beat, downbeat, 和鸣 · resonance, meteor age, night, twilight · [248] `uAir[4]` fog and mist layers · [264] `uRig[4]` x purk · y emissive gain · z dapple · w first cascade without trees | near-map origin, 1/extent, valid | ground bounce rgb, lamp gain | shadow depth per metre per cascade. Helpers `wbDay()` `wbNight()`.

## §fog (chunk `fog`, `src/gl/chunks-air.js`)
C haze = the horizon colour of the place and hour; distance paper: far things pale toward it in steps of hue and value, they never grey out. A exponential height layers integrated along the segment; `wbFogColor(rd)` = the dome at the horizon (no seam).

## regional air (`WB.sky.AIR`, blended by camera distance: w = smoothstep(1.35 r, 0.55 r, d), remainder = open sky)
A day values: each region has a `day:{}` override blended by env.day (open: mist 0.0005, shafts 0.55; maple/lanterns/wisteria: warm tints halved, bloom 1.05; mist ~½). Table = night values.
C columns mist and shafts: `mist` is read by mist.js only (how thick the tracing paper lies), `shafts` is dead.
| region | haze tint · density× | mist d/m · falloff · base+ | bloom · ev | shafts | other |
| --- | --- | --- | --- | --- | --- |
| open (none) | 1 · 1 | 0.0016 · 0.035 · 0 | 1 · 0 | 0.5 | |
| home | 1 · 1 | 0.001 · 0.03 | 1 · 0 | 0.6 | clear |
| pillars | teal · 1.35 | 0.0035 · 0.012 (≈150 m deep) | 1 · +0.05 | 0.95 | haze between columns |
| ridge | silver · 1.35 | 0.0035 · 0.008 · +40 | 1 · 0 | 0.85 | fog banks (uniform, see X) |
| maple | amber (1.3,1.02,0.74) · 1.25 | 0.0026 · 0.025 | 1.2 · 0 | 0.5 | amb warm, warmth 0.6 |
| wisteria | violet · 1 | 0.002 | 1.2 | 0.5 | |
| terraces | 1 · 0.8 | 0.007 · 0.06 · +44 (low water mist) | 1 | 0.55 | |
| lanterns | warm (1.32,1.06,0.8) · 1.35 | 0.003 | 1.35 · −0.05 | 0.5 | warmth 1 |
| mirror | 1 · 0.5 | 0 | 0.9 · −0.1 | 0.4 | key 1.05, crystal clear |
| frost | cold (0.9,1.02,1.16) · 0.7 | 0.0008 | 1 · −0.05 | 0.5 | key 1.1, aurora +0.35 |
| vista | 1 · 0.45 | 0.0005 | 1.1 | 1.0 | clearest moon |
A `WB.sky.airAt(x,y,z,out,day?)` · `WB.sky.air` (current mix) · `WB.sky.airWeights` (id → weight).

## §post (`src/render/post.js`, order F: measure → bloom → small-book lens → composite → FXAA on low)
N beams of light, N fog banks: paper air has cut sheets (`src/render/mist.js`), the passes went in round 8r.
A the small-book lens [orch, 8]: `frame.focus` = [distance m, strength]; on only on the title (118 m, 0.42), in photo mode (slider 景深, focus on the traveller) and in the endings — never in flight. Half-res pre-pass (colour + signed circle) → 40-tap still spiral gather (no noise), near and far kept apart → four taps in the composite close its gaps, mixed by the pixel's own circle; largest circle H / 80 px (half res); not on low. 0 = no pass, no cost.
A `[feel]` lens effects (rush blur, fringe, impact lines, bell ripple, hit) belong to `WB.feel.post`; all zero = one texture read.
A debug: `WB.view.post.readAdapt()` · PP.bloomDebug.

## bloom (energy-conserving; `src/render/post.js`)
F HDR, before the curve, in exposed units (exposure applied in the first downsample). Nothing re-levels: exposure, curve, hour table untouched.
C knee: share s(c) of a pixel's light that scatters = smoothstep(0, 1, (peak − T) / (T · PP.bloomKneeR 0.6)), T = env.bloomThreshold (column `bloomT`: 1.0 night … 1.7 noon, above paper white) → lit snow, plaster, cloud tops do not scatter; lamps (1.0–1.6 T), lit windows, beacons, bullet cores, moon and sun discs do.
C energy: d = blur(E) − E with E = s·c (× PP.bloomHot 1.6 for a core hotter than 4 … 16 T: it gives more of itself instead of burning white); composite hdr += k · (d + (G − 1) · max(d, 0)), G = PP.bloomGain 2.5 — the source gives up k·E and gets k·blur(E) back; only OUTSIDE it (d > 0) the glow is × G (a lamp lights the air round it), so a wide source (beacon, window) never brightens itself. Sky pixels (depth = far: moon, sun discs) enter as E / G → their glow is a pure spread (the moon's corona is air's). PP.bloomGainHot: unused. k = mix(PP.bloomK 0.5, PP.bloomKDay 0.35, day) × env.bloom (regional), ≤ PP.bloomKMax 0.7. Only pixels above T contribute → the meter's p50 holds (A/B same page, bloom on/off: mirror-low-dusk p50 69 / 69, p95 175 / 173).
C lobes: 13-tap Karis downsample (first pass: 5 Karis-weighted 2×2 groups → no fireflies, steady under motion) · 9-tap tent upsample · level shares f_i ∝ (1 − w)·PP.bloomTight 0.6^i + w·PP.bloomWideR 0.9^i, w = mix(PP.bloomWideMix 0.15, PP.bloomWideMixNight 0.25, night), normalised over the levels in use (upsample weight f_i / f_(i−1), composite × f_0) → a tight lobe of a few px + a wide soft tail (wider by night: lamps in damp air).
C tiers (`V.q.bloomLevels`, view.js): high 6 levels from ½ res (½ … 1/64) · med 4 (½ … 1/16) · low 3 (½ … ⅛: one cheap lobe, no wide tail) · ultra 7.
A dev: PP.bloomOn (false = off, for same-page A/B) · PP.bloomDebug (true = false colour of the exposed peak channel: blue < T · green T…2T · yellow 2…4T · orange 4…8T · red 8…16T · magenta > 16T).
C glare (lens, all tiers): when the key's disc (sun by day, moon at night: env.moonDir/moonColor = the key) is on screen and not hidden (5 depth taps round it): key colour × (0.7·e^(−22 r) + 0.3·e^(−6 r) + 0.6 · six soft rays |cos 3θ|^80 · e^(−11 r)) × 0.2 × mix(PP.glareNight 0.2, PP.glareDay 0.1, day) × exposure, r in screen heights. No ghosts, no flare chain. PP.glare 0 = off.
C dither: unchanged — blue-noise ±1 LSB on the display value (composite; FXAA on low) — the night gradients and the bloom tails do not band.
X sources measured with PP.bloomDebug at midnight: lantern-tree paper 1.0 … 1.6 T (orange ones ≈ 1.1–1.3 T: they scatter a little, the white ones glow) · lit windows 1–2 T · the beacon under the wisteria arch 2–4 T across its whole 20–30 px width (a wide emitter, not a burning core: bloom softens its edge, it stays a bar) · moon disc 2–4 T. Lamps only 1.5× the moonlit white is the reason a lantern glows only a little (Q to the owners of lanterns / beacons in the round report).
C [orch, 6d] the chain is guarded against invalid input: `karis()` clamps what it weighs to 0 … 4096 (a negative group average with luma near −1 made 10³ … 10⁶ out of c / (1 + luma) and drew a ball of light; an Inf would leave as NaN and spread down the mips), and the composite reads `max(hdr, 0)`. Unchanged for valid radiance. The guards do not excuse the source: `docs/CONTRACT.md` §light 「no negative light」 (centroid varyings, a clamped last line, `node tools/hdrscan.mjs`).

## §cost
F budget (whole frame, `node tools/cost.mjs`, 1440×810, Apple M5, ALONE on the GPU, noise ±1–1.5 ms): high ≤ 16.6 ms at `maple-gorge` `gorge-dusk`, ≤ 14 at `spawn` `spawn-noon` · med ≤ 9.5 · low ≤ 4.5. Numbers of each round: `docs/CONTRACT.md` §light.
V shadow lookups per lit fragment: high 9 (≤ 13 in a blend band) · leaves 1 · med 4 · low 0.
