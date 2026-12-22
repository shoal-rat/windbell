# api/terrain — slot `terrain` + fallback slot `water`
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: land. Look: docs/api/paper.md outranks this file. State: round 8s (ground: programs, turns, uppermost sheet first, banks of the paddies).
Files: `src/render/terrain.js` (module, streaming, vertex shader) · `terrain-mesh.js` (`WB.terrainKit`, pure CPU meshers) · `terrain-paper.js` (`WB.terrainPaper.FS`, the material) · `src/world/fold.js` (`WB.fold`: creases, strata, terraces of steep ground) · `terrain-water.js` (fallback pools) · `turns.js` (`WB.turns`, §turns) · test `tests/terrain.test.cjs`.

## two crafts
C folded sheet: ground with a rise ≤ `WB.fold.STEEP` 1.2 m/m = one sheet on the 6 m crease lattice (`WB.fold.warp/settle`), rim cut at m = 0 (y = `isl.y`), its cut edge a pale band 0.4 m high.
C stacked card: all the rest. Level boards of `WB.fold.pile(region, thick)` → `{z: ascending board edges, base}`: one strata table per region and thickness class (1.5 2.3 3.4 5 7 m; a board = base × 0.62…1.48 by hash), the same for every caller, so strata run on through islands and pillars of a place.
C steep ground (`WB.fold.steep(isl, F, i, j)`): board k covers the slope from `z[k] + ALPHA·T` up; tread at `z[k+1]`; riser = vertical wall on the contour. `WB.fold.top(isl, x, z)` returns the tread height there → plants stand on treads. Collision and walking never change (exact `W` ground).
C undersides: height field on a coarse own lattice, cut the same way downward; the first board stands ≈ 0.25–0.7 m out beyond the rim; 6 boards of 10 end in hanging folded points; occlusion falls with depth. Near mesh (`opts.lip`): a triangle of the lattice that crosses the rim is cut finer on the exact underside (wide islands: 19–25 m → ≈ 5 m) and the ledge on top of the first board runs in under the ground sheet as far as that lies over it: N slit between sheet and lip (was 51 % of the rim, 1.6 m wide on average; now 0.5 %).
C formations: pillar spire granite = `ringStack` (one polygon of 6–11 sides per board round the loft's axis, each board ± ≤ 1.1 m in or out, granite cut by `W.cutY`) · arch boulder = `sliceStack` (`W.formationGap` sliced at the middle of every board, marching squares). Boards stay ≈ 1 m from the exact rock (tested).

## levels
C far: every island (cells 3/6/12 m on the lattice + coarse underside) and every formation (its ONE mesh), merged per 1 km cell, always resident, shows `[f, 1)`.
C mid: whole island (1.5–3 m; terraces mirror frost 6 m; paddies flattened to their slope) + its underside for all near distances (`uv.x` −11: range `[0, f)`), merged per 512 m cell, streams in < 860 m × tier, drops > 1160 m, shows `[f·g, f)`.
C detail: 48 m tiles of the TOP only, 1.5 / 3 m (< 105 / < 170 m), paddies sliced along `W.paddyQ`, shows `[0, f·g)`. Skirts at tile borders; card closes its own sides (`closeEdge`).
C hand-over: blue-noise ranges, f and g per island in an RG8 table read by the vertex shader (id in `uv.y`); 0.6 s; LOD swap of a tile 0.45 s. Shadows: cascade 0 detail, others mid; far where f < 0.5; undersides cast none (they stand last in the index buffer of a merged mesh: `mesh.up` = indices before them).
M budget: ≤ `q.buildMs` − 1.2 ms per frame; steps are row-sized.

## turns — `WB.turns` (`src/render/turns.js`): one builder a frame while she flies
C users: terrain · water · flora (plants + fringe) · litter. `mine(frame, key)` true = build now; ask ONLY with work in hand. Owner of a frame = who asked in vain longest (terrain counts × 3); `late` (an island < 150 m without its near ground): terrain 3 frames of 4 · `bald` (flora: a lawn < 80 m without blades): flora every second frame, before `late`.
C everybody builds at once: no sim, `sim.frozen`, a card open, `missing` (the ground right under her is still the coarse one).
C start-up: far meshes, then the far batches one after the other within the budget (N all in one frame: she may be in the air by then).
M a turn ≤ `SLICE` 3.3 ms, steps row-sized. M a new streaming module asks too; N a second builder in a frame.
F Node, 46 m/s, 1200 frames, ms of building a frame p95 · p99 · max: high 千柱林 8.0 10.6 11.7 → 5.0 5.9 7.0 · high 梯田 11.6 15.5 17.4 → 5.1 5.4 5.9 · med 梯田 7.5 9.7 23.4 → 4.1 4.9 6.7.

## programs
C FS compiled 4 ×: `P` solid (no `discard`: hidden pixels are culled early) · `PB` (`BANK`) the same + `bank()`, for the near tiles of islands with paddies (`owner.bank`; not on low) · `PF` (`FADE` + `BANK`) only for pieces in a cross-fade · `PS` (`SHADOW`). A long function costs every pixel its registers, also where it is not called: M a new one for few places goes into `PB`. M a new `discard` only under `FADE`. M in a loop choose the arguments, then call once: `i == 0 ? f(a) : f(b)` runs both calls for every pixel.
C `ground()` top sheet first: weights of ice, salt, paddy, path, sand are known before any paper is computed; a sheet that covers a pixel and its neighbours whole hides all below → contour, print, quilt, leaves, outcrop are skipped. M a new layer states which of `floorF padF pathF sandF` hides it; N dFdx inside such a branch (use `d…` taken above).
C salt floor under the film: flat white, early out (`water-mirror.js` overwrites the pixel; same test in both files: change both).
C shadow taps: 9 < 90 m, 4 beyond.

## vertex layout
F tops: `col` = (rock outcrop, laid path, metres from the rim ≤ 60, snow | −1000 − q on islands with paddies) · `uv.x` = integer: sand 4 b · trodden 4 b · litter 4 b · litter colour 3 b · paddy 1 b.
F boards: `col` = (thickness m, board index + height in it 0…1, shade of the board above 0…1, material) · `uv.x` −1 formations · −2 steep ground · −11 undersides · material: walls 0, 1 = lower edge open, 3 = cut rim of the top sheet · ledges 0 card, 1 the place's sheet, 2 snow. Flat normals, no shared vertices.
F all: `uv.y` = id·256 + round(ao·255) + 0.999·wet (far, mid: wet = paddy weight · detail: 0.5 + 0.5·metres above the pool beside it, 1 = none near; `shoreOf` → `vWet` −1…1 m).
A `WB.terrainKit` {tileJob(isl,x0,z0,n,c,id,{skirts,trees,treeSrc,slice,far,under}) stackJob(f,id) underCell(isl,far) treesIn merge TREE_R LITTER}.

## material — one function for every distance, colours only from `src/gl/colour.js` (REGIONS a b c k q t, GROUND)
C ground: contour field F = y/5 m + 0.38·`wbCutField` → sheet i = floor F in turn a · a+b · a+c · b+white (snow: white, blue-white; maple: a+c = 80 % c and wider leaf sheets); each border = pale cut edge + shade downhill, edge width ≥ 5.5 cm and ≈ 1.2 px at any distance; borders dissolve when a sheet is < 3 px. Rise > 0.42: some sheets are rock card. One printed sheet here and there (waves home · hemp leaf west · treasures east · tortoise shell snow, −7.5 %). Then sheets of what lies there: trodden, fallen leaves (< 150 m), outcrop, sand (torn, two edges), path, snow.
C lawn up close (`quilt`, not on low; straw and track by night keep a third of their colour, else they look like slabs of stone): fades out at 0.16 → 0.42 m a pixel (≈ 60–150 m). Sheets 13 × 8.6 m with a lap (tone ± 3.5 %, pale edge, shade) · mown stripes 1.8 m where `wbCutField` > 0.62 · one worn track ≈ 1.2 m wide, thin torn straw paper · cut-outs, at most one per cell of three turned lattices (8.2 m, 5.3 m; < 0.05 m a pixel also 2.7 m; no neighbour search, never across a cell border): two in five of the smaller ones trodden straw, else lighter ×1.27 or darker ×0.66–0.9 of the sheet below, 42 % with pinked edges, the rest torn round; 45 % printed (`sprig` trefoil or the place's print). Snow, salt, ice shelf: blue-white instead. Its thin lines fade before they are 1.5 px wide.
M a layer behind a branch: gradient of its field taken OUTSIDE of the branch (`layD`), else dashed lines along the branch's border.
C beach (detail tiles): grass → torn sand (two edges) → damp `sandW1` < 0.15 m → wet `sandW2` < 0.055 m above the pool; foam and bed: water.md.
C paths: cut stones · planks in the terraces · crushed white by the salt lake · cards on snow.
C facets: normal drawn 1.9× deeper < 40 m → true at 160 m; ± 4.5 % value per facet near, 1.2 % far.
C paddies: state per (4–5 steps × ≈ 88 m) with ± per field near by (far: the group's colour, blended — a field never changes state inside itself): mirror aqua + one paler ripple · young rice · gold; bund, cross bund, riser (earth card under a hanging fringe of light turf, one turf per 4–5 steps); close by (< 0.12 m a pixel, not on low) `bank()`: three skirts of cut turf over earth boards, dry stone in stretches, roots, ferns, a stain and here and there a thin strip of water where the field above spills, wet foot; lines: every step at ≥ 15–30 px, below that only every third (riser paler), gone at 4.5 px; states merge below 3 px: broad bands, no moiré.
C boards: 70 : 30 k : k+q (a warm k takes 45 % `GROUND.card`: its shade stays russet, not khaki), one in six pale; steep ground: 58 % the place's greens (terraces: half of them tea, with clipped scalloped caps); pale lip ≥ 11 cm / 1.4 px, gone when a board is < 3 px; shade under a jutting board; 2–4 plies ± 3.5 %; corrugation < 13 m on one board in three, tone on tone. Wall normals snap to 20 directions: broad flat facets.
C sand on frost and moon (z > 1000): `snowD` / `iceStrip` instead of the warm papers, wet band blue.
C undersides: boards in three tones by hash (night strong, day 35 %), darker inward (ao), lips take the sky by night. Night papers (dyes, N extra light): ground × `1.12 · (aL / 0.36)^-0.42` for sheets darker than luminance 0.36, boards × `0.94 / (1 + 0.35 aL)`; within 480 m of the ridge (−1500, −250; fades to 640 m) ground × 1.6 more, boards × 1.3 (the mountain's shade by night is dark: more only through ambient); within 420 m of the terraces (950, −820; fades to 560 m) all night papers × 0.55, fringe × 0.6 (the slope lies open to the moon); ledges and undersides of an island in one of two families (`vKR.y` = its number): indigo · violet · slate or petrol · teal · slate.
C special floors: `EAST_MIRROR` salt card + tortoise print · `EAST_FROST` ice shelf (aqua tracing sheets, straight white cracks, long white cards).
C light: `wbShadeEx` + shadow + cloud-sea bounce (`uBounce`; undersides take it as if they looked a little down; the strip under a jutting board is shaded as a sheet that looks at the eye, always in shade: N black hole) + fog. Low tier (`LOW`): no prints, no plies, no corrugation, no quilt, no beach steps.
M [orch] guards: blue noise × 0.996 · normal guard nl2 · output clamped by comparison.

## fallback water
C `terrain.water`: discs at `pool` levels in flat blues; drawn only without `water.js`.

## debug
A `WB.terrain.stats()` · `WB.terrain.ab(fn)` recompiles from fn(FS) · `WB.terrain.skip(v)`.
V `node tests/terrain.test.cjs` · stops `land-*` of tools/tour.json.
