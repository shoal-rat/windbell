# sky API — the heavens of a paper theatre
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: sky (round 8a: everything here was cut anew from paper). Source of truth = code. Look rules: `docs/api/paper.md`. Grade, hour table, Frame `uWbLook` / `uSky`: `docs/api/look.md`.
§key: V=`WB.view` · env=`V.env` · E=`env.extra` (Float32Array 12 → Frame `uReserved[0..2]`) · K=`env.sky` (Float32Array 16 → Frame `uSky[0..3]`) · h = sun height = sin(elevation) · W=`wbWhite()` (paper white: an unlit printed thing = colour × W)

| file | what |
|---|---|
| `src/render/sky-day.js` | the hour as numbers (pure): sun, key light, table row |
| `src/render/sky.js` | env provider, regional air, colours of the six sheets, strips, meteors, moon, draw order, `WB.sky` |
| `src/render/sky-stars.js` | the pricked sheet as data: stars, stitched figures, the river's great circle; `bake(g)` → two lookup maps |
| `src/render/sky-dome.js` | GLSL: chunk `sky`, dome shader `WB.skyDome.FS` |
| `src/render/cumulus.js` | hung clouds: 16 designs, banks, horizon, stage clouds on threads; chunks `cuFrame` `cuLight` |
| `src/render/clouds-paper.js` | sea of cloud: chunk `seaSheets`, deck shader, CPU twin |
| `src/render/sea-crests.js` | standing cut-out waves on the sea |
| `src/render/clouds.js` | module behind the sea: wake slit, islands' shadow map |
| `src/render/mist.js` | mist = bands of tracing paper (slot `mist`) |
| `src/render/fx-air.js` | motes, paper lanterns, strips of wind (`WB.fxAir`, driven by fx.js) |

## time (CONTRACT §time)
F `sim.time` 0 midnight · 0.25 sunrise · 0.5 noon · 0.75 sunset; 1200 s a day. `s.timeLock` 'night' 0 · 'day' 0.5 · 'dawn' 0.27 · 'dusk' 0.77 (or a number); a duel's own time is held while it runs. A held hour is reached by running the day forward.
A `WB.sky.sun(t, out)` → `{x,y,z,elev,az}`: east (+X) at 0.25 → south (−Z) 55° at 0.5 → west at 0.75; elev = 55°·sign(s)·|s|^1.6, s = sin 2π(t−0.25). Night = ½ the day, golden hour 67 s, twilight 76 s per side.
A `WB.sky.light(t, out)` → everything the hour decides (`WB.skyDay.light`, pure) · `WB.sky.cycle(t, out)` → `{s, side, az, night, day, sunY}` · `WB.sky.hour` = the live row (tools).
F key-light handoff (tests/sky.test.cjs): sun key × smoothstep(−0.005, 0.05, h), moon key × smoothstep(−0.065, −0.2, h); between them the key is dark and swings; shadow strength K[8] is 0 at the swap (t 0.2299 / 0.7702).

## environment (V.setEnv provider, every frame, no allocation)
A writes: moonDir (KEY) moonRadius moonColor (KEY) rim skyAmb wrap groundAmb shadowTint(+Strength) fogColor fogDensity fogMoon fogMoonExp heightFog heightFalloff heightBase fogMax exposure cloudY extra sky airv + look keys (fill key air warmth bloom exposureBias mistK).
F `env.mist` 0 · `env.airv[2..15]` 0 · `env.shafts` 0: no volumetric mist, no beams. What is left of the air: near veil airv[0] (saturates past L), far haze `fogDensity`, sea spray (height fog) → each farther layer a step paler and bluer. `env.mistK` = how thick the bands of mist.js lie.
A E: [0..2] glow under the sun · [3] sun azimuth · [4..6] zenith radiance · [7] stars · [8] level of the crêpe on the rim 0..1 (bells rung, eased) · [9] world radius · [10] dusk side · [11] twilight.
A K: [0..2] sun dir · [3] h · [4..6] sunlight on high things · [7] day · [8] key shadow strength · [9] beat pulse · [10] downbeat · [11] 和鸣 · [12] res/4 · [13] seconds since a first bell · [14] night · [15] twilight.
A `WB.sky.AIR` (per region: fogT fogK amb bloom ev warm aur key veil nf na nv, `day:{…}`; zen hor nzen nhor come from colour.js REGIONS) · `airAt(x,y,z,out,day)` · `airWeights` {id: 0..1} · `weather` {fog, mist} eased from `W.weatherAt`.
C bounce (terrain `uBounce`) = the colour of the sea's top sheet at this hour × W × 0.3.

## the dome
C six sheets (`WB.sky.steps`, Float32Array 24 = 6 × rgb·W): sky.js `sheets()` ramps from the horizon (= `wbFogColor`, no seam) to the zenith in OKLab — by day six even steps, by night four broad ones; low sun (h −0.19 … 0.36): the rows of `HEAVEN.low` (apricot → coral → rose → plum → violet). Borders = long waves, pale rim, a breath of shade, drifting slowly against each other; they bulge round a low sun.
C night: stars are holes — pricks, punched dots with a stepped warm ring, 110 cut 4- and 6-point stars that turn, gold flecks (3060 in all; one map texel names the nearest star). River of heaven: torn strips of tissue (teal, pale, lilac) along one great circle rising at az 55°. Stitched: 北斗 织女 河鼓 天津 参宿 心宿 昴宿 (dashes of pale thread). Meteors: a cut star, a crêpe streamer unrolls behind it (one in ≈ 43 s where the eye looks; a shower for 16 s after a first bell).
## §discs — sun and moon (`src/render/sky-discs.js`, `WB.skyDiscs`)
C moon: a folded ball of 80 flat facets (an icosahedron, each face folded into four; front half as planes, the second nearest gives the crease) before three pleated rosettes of night paper; the phase crosses it facet by facet; a folded hare on it. By day a ball of tracing paper without rosettes. `MOON_CARD` 1.42 × the light's disc.
C sun: two pleated rosettes with a twist fold in the middle, 16 folded rays behind, a pale pleated sheet behind it all; larger and coral at the horizon.
C washi: 7 groups of 3 torn strips round the sky and 3 overhead by day; peach and rose at a low sun, lilac after sunset, 2 faint groups by night. Rim of the world: two slack lines strung all round it, strips of crêpe hang from them, more and longer with every bell rung.
A `WB.sky.moon()` → {dir, radius, radiusDeg, scale, phase} · `moonScale(x,y,z)` 1 … 2.2 near 广寒 · `moonPhase(p)` 0 new … 1 full, null = the world's.
A `WB.sky.domeSource({head, ray, out})` → the dome shader with another header / view ray / output (markers `WB.skyDome.INC RAY OUT` must stay), null if a marker is missing; with a ray it also loops over the 12 nearest clouds. `WB.sky.drawDome(P, mirror)` sets every dome uniform on P and draws. User: water-mirror.js.
A chunk `sky`: `wbSkyBase(rd)` (the flat steps without edges) · `wbSky(rd)` (+ the key's disc): what water and glass reflect.
F tiers: low = `WB_LOW` (no pulp in the sheets), else the same picture.
R colours: `WB.colour.HEAVEN` (`// [sky]`) = low sun rows, rows of the sea between those of SEA, stars, threads, river, moon, sun, washi, crêpe. SKY SEA CLOUD REGIONS HOUR are the orchestrator's.

## hung clouds (`WB.skyCumulus`)
C 16 designs, four characters: loaf · heap · shelf · scrap, 2 … 5 × as wide as high, 2–4 sheets white → sky-tinted, pale rims, prints (edge line, waves, hemp leaf) on some; outlines baked once into a distance map (192 × 96 × 16).
C crowds: banks high over the world (big one + companions, empty sky between) · horizon banks standing in the sea · stage clouds among the islands on two swaying threads (real depth; never near a bell or in the first view). One plane per cloud, turned to the eye; low sun: gold and coral on the edges.
A `.init .quality .update .draw() .drawStage() .mirror(P, level) .dispose .debug`.

## sea of cloud (`WB.skyClouds`, `WB.cloudsPaper`, `WB.seaCrests`)
C six level sheets, top y −46.5, 11 m apart, each cut in scallops where a slow field says so (the last has no gap); shade of the sheet above by one look-up along the key. Near the eye: corrugated cut face 1.4 m, printed waves in pasted squares, round holes in sheets 0–2, pulp. Far: calm steps, horizon = the dome's.
C colours by h: sky.js `seaColours()` → `WB.sky.seaInk` (6 × rgb of paper, uniform `uSeaInk` of deck and crests), ramps in OKLab through SEA.day · `HEAVEN.seaLate` · SEA.low · `HEAVEN.seaDusk` · `HEAVEN.seaViolet` · SEA.night: blue ↔ coral ↔ silver never through grey.
C wake: a slit where the traveller skims the top sheet (20 points). Islands' shadows: a small map round the camera, every 8th frame.
A `WB.cloudsPaper` {TOP, GAP, sheetAt(x, z, k) = metres inside sheet k in ITS drifting frame (< 0 no paper), drift(t, wx, wz, out12), seaH}. World → frame: subtract drift[2k], drift[2k+1].
C crests: strips of card bent along an arc, two sheets each with a scalloped top, rows square to the wind, staggered; small (3–7.4 m, within 300 m) and great (5–8.5 m, to 1050 m). They rise and sink, duck near the traveller and the eye, lie down above ≈ 300 m over the sea. ≤ 420, one draw, rebuilt every 9 m or 0.7 s (what stands in a cell is cached).

## mist (`WB.mist`)
C bands of tracing paper: three rows joined by fillets, rounded ends, 0.36–0.49 opaque, pale rim, fibres; one or two to a place, upright, turned to the eye, cut hard by the ground; slide slowly; a band folds shut nearer than 84 m (gone at 32 m) and under an eye that looks down on it (steeper than 0.085 … 0.15). `PLACES` rows {x, z, w half width, h, lift over the ground | y absolute | F over the crater ice, n}. ≤ 48 (med 22, low 12), far first.
A `.bodies .places .debug{off,n} .rebuild()`.

## the air (`WB.fxAir`)
C kinds: petal (under crowns) · firefly = paper lantern with a gold pane (dusk → dawn; bamboo, reeds, pools) · guide = foil stars, spawn → first gate · by place: snow (six-fold), leaf, petals, blossom (rises round 广寒), seed (folded parachute; day, meadows), salt (punched dots, 镜海) · wind = 5 strips that roll one loop and are gone.
C never under 3 px, three depths (cells 22 / 52 / 112 m round the eye), counts × 0.3 / 0.6 / 1 / 1.2 by tier; in a duel × 0.3: they must not look like bullets (no ink rim).
A `{init update draw count counts() weather() weatherOff kinds anchors dispose}`.

## tests, tools, cost
V `node tests/sky.test.cjs`: sun, handoff, haze, moon, stars, six sheets of the sky and six of the sea: each lighter than the next above / below it, no jump all day; cuts of the sea.
R tour stops `sky-h23 … sky-h80` = the hours over `overview`. `WB.sky.benchPass()` ms of the sky pass (after a frame). `WB.sky.debug` {skip, noDome} · `WB.skyClouds.debug` {off, noIsle} · `WB.seaCrests.debug.off`.
V cost, high 1440×810, slot `sky` (dome + clouds + sea + crests), ms before → after: spawn-noon 0.9 → 5.3 · cloud-skim 2.2 → 5.6 · ridge-saddle 0.5 → 0.0. NOT comparable: before on a quiet machine, after under load average 25+ with five agents working (whole frame 18.9 → 22.9 · 6.3 → 14.5 · 11.6 → 17.3; column `mist` swings by ± 10). Target (40 % below the old marches) unproven: measure again alone. First cut if it is too dear: in `skWashi` skip a group when |q.x| > 0.68 or |q.y| > 0.26 (exact bounds of its strips) before the two noise reads.
X one plane per cloud and per band: flying straight at one it turns with the eye.

## §strips — light between the crowns (`src/render/sunstrips.js`, slot `sunstrips`; orch, 8r)
G what other games draw as beams of light is here strips of tracing paper: 1–3 hang out of a crown along the key light, all of one place parallel, cut hard by the ground, thinning out before their end.
C trees within 70 m (scan of the planted tiles 4×/s, `OPEN[kind]` = share of trees that let light through) → ≤ 36 strips, one instanced draw, premultiplied; gone within 3–9 m of the eye; off on low, 16 strips on med.
C hours: none while the light lies flat (`uMoonDir.y` < 0.27: panes, not strips) · gold in the morning and afternoon · pale blue by moonlight (where they show best). `wbHorizonKey` hides them where a mountain takes the light.
A `WB.sunstrips.debug` {off, gain, n} · stops `strips-night` `strips-morning`.
