# water API — slot `water` (`src/render/water.js` + `water-falls.js`) · slot `mirror` (`water-mirror.js`)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: water. Look: docs/api/paper.md. State: round 8s (ground: torn shore). Tests: `tests/water.test.cjs`.
§key: W=`WB.world` · cover=`W.cover(isl,x,z)`

## module
A `V.addModule({name:'water', slot:'water'})`. Hooks: `update` (stream, ripples) · `opaque` (falls: solid paper) · `water` (surfaces, after sky and sea).
C draws: ≤ 8 surfaces (nearest in view) + 1 strips + 1 flecks. Nothing blends: the shader reads `uSceneColor` `uSceneDepth` and writes the finished colour. Tiers `WB_TIER` 0 low · 1 med · 2 high; `EM_MARCH` 7 med, 11 high.

## surfaces — from the world, no feature list
C scan: islands within the stream radius (low 900 · med 1300 · high 1800 m, drop + 250) sampled on a 2 m grid, nearest first, ≤ min(2.5, 0.35·buildMs) ms per frame. Pool water only (`cover.water − cover.paddy`: paddies are the ground's).
C build: grid 0.8–4 m by wet area (> 8 levels: 1.2–2 m, exact footprint), one level per quad, dry corners pulled back to the shore by bisection. Quads merge along a row only in the open middle.
F `aNrm` = (height tolerance, depth of the bed m, metres to the shore). Shore distance = two-pass chamfer on the grid, ≤ 14; a lake wider than 16 m is squeezed beyond its first 2 m.
A `WB.water.buildSync(isl, g?)` → null | `{pos, idx, tol, cell, levels, multi}` (Node test hook).

## look
C sheets: four flat blues (`GROUND.w0…w3`, white `crest`), deepest in the middle, lighter ones pasted on it at ≈ 8 · 3.6 · 1.3 m from the shore, borders cut in waves that slide against each other, each with pale edge + dropped shade; waves printed on the deepest; white lozenges that open and close.
C strips (chunk `watermarch`: `wbStrips(P,t)` → {i v aa slide h w lat fwd r}, `wbStripCut(S,f)`; each strip swells and thins along its length, `w` 0.52…1): a cut every ≈ 10 px or 0.2 m, whichever is more; each strip pushed sideways by its own slow sine. Reflection, bed, sun and lamps are all printed on the same strips.
C med + high, bed: tracing paper in three depths (< 0.22 · < 0.58 m · deeper: 50 · 66 · 88 % paper), aqua tint (over warm sand anything greyer turns to mud), the scene under it shifted ≤ 0.12 m per strip; a small thing whose surroundings (0.75 m) lie deeper = `obj`: 72 % less paper, 65 % less reflection (fish keep their colours); caustics = pale cut lines 3 cm wide, day only, < 40 m, < 1 m deep.
C med + high, reflection: `emMarch(P,R,hit,th)` over the opaque frame → × cool 0.70–0.96, share 0.10 (looking down) … 0.88 (across), strips thinner the higher the thing stands; sky = `wbSkyBase` 0.12 · 0.36 in alternate strips; sun or moon = a row of cut discs; by night every lamp of the light block = a row of strips from its foot toward the eye (≤ 90 m): gold for a warm lamp, its own dye, narrower and fainter, for a cold one. Gone beyond 190 m.
C med + high, shore: the water sheet ends in a torn scalloped edge before the flat facets of the bed (depth 0.007–0.05 m) or the rim of its own mesh (0.05–0.5 m inside, only where it is < 0.34 m deep) would cut it straight; torn white foam 0.25–0.75 m wide from there (`sF` = metres from the torn edge, from depth ÷ slope of the bed, < 1.7 m), breathes in 2.6 s, each bay in its own time, leaves a thin line; white ring round what stands or floats (high 8, med 4 depth reads, < 42 m).
C low: flat sheets, scalloped crest at depth < 0.1 m; what swims shows through by the surroundings test.
C hours: under a low sun mixed half with `SEA.low` (rose, plum), by night `SEA.night`; × `wbWhite()`; shade = the sea of cloud's deep tint; lamps by `wbPointLights`.
A `WB.water.glsl` = `wBlue(k)` (0 shallow … 3 deep, 4 white at this hour) `wShade()`; used by surfaces, falls, mirror. Needs chunk `lighting`. `WB.water.src` {VS FS}: for offline shader checks.
C low tier: no print, no flecks.

## ripples = printed white rings
C ring buffer of 32 `{x, z, birth, strength, speed, spacing, life}`: traveller < 6 m above water · fall feet (0.42 s) · npcs in water (1.3 s) · a fish now and then. Furrow: 16-point track ≥ 14 m/s → two pairs of white strips + torn paper on the line of flight.
A `WB.water.addRing(x,z,h?,speed?,lam?,life?)` · `rings()` · `track()` · `drawn()` · `surfaces()`. [touch] a clap over water (`sim.touch.clap`) = three rings.

## falls (`W.falls`, traced once at init: `trace` unchanged)
C water: 5–12 strips (three blues + white) of 1.5 × their share of the width, rolled over the lip, folded along the middle, ribbon-cut ends, some end at 62–100 % of a long drop; sway grows with the way down; white slots slide down them. Foot in a pool: scalloped white curls, tossed flecks. Long drops: flecks beside the strips.
C cloud (云瀑): 7 broad white and pale sheets, sides cut in scallops, printed arcs sliding.
C far: a strip never thinner than ≈ 1.5 px. One mesh + one instanced batch, all motion in the vertex shader.
A `WB.waterFalls` {feet, list, tris, trace(fall)}.

## mirror (镜原)
C fullscreen pass on pixels whose opaque depth is the wet salt floor: silver foil = aqua paper × `wbSkyBase` of the reflected ray (0.62) + objects by the shared march on the shared strips (high 12, med 8 steps, 0.82; low none) + printed waves + the key as a punched disc + drifts of six-sided white salt plates (cut edge, shade) + rings.
C 霜晶原's crater lake is drawn by `water.js` like every lake (round 8a); ice needles deleted.

## debug
A `WB.water.debug` {off surfaces falls xray repeat gpu} · `WB.waterMirror.debug` {off mask}.
V `node tests/water.test.cjs`.
