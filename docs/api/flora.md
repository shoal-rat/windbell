# api/flora — `WB.flora` (slot `flora`), state of round 8s (paper; near: litter, fringe clumps; ground: cedar skirts, turns)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: flora. Look: `docs/api/paper.md` §who. Files: `src/render/flora.js` (registry · GLSL · kit K · streaming · renderers of plants and fringe) · `trees.js` (all common kinds) · `flora-moon.js` (cassia, osmanthus) · `flora-east.js` (rimebirch) · `flora-west.js` (wistveil, wistdrape) · shapes `paperkit.js` · papers `WB.colour.LEAF` · gallery `dev/flora.html` · what lies on the ground: `src/render/litter.js` (§litter).

## idea
C every plant = opaque folded facets of card. NO atlas, alpha, alpha-to-coverage, discard, shells, leaf cards, translucency stack.
C ONE lit vertex per facet: `flat` varyings from the provoking vertex (`provoke()` gives each facet a vertex of its own at the corner fewest others use; `WEBGL_provoking_vertex` FIRST around my draws, LAST restored after; without the extension the index order puts it last) → ≈ 1 lit vertex a facet instead of 3, crisp facets, no shading in the fragment stage.
C pale CUT EDGE: an edge that only one facet has is a cut; its line in the facet's plane (same axes as `wbPaperUV`) is a flat varying (≤ 2 per facet: e0, e1); FS draws a pale line there (`spec.edge` m wide: trees 0.026, small 0.007, cedar 0.04, cassia 0.06), it fades out when < ¼ px.
C near · mid · far = the same `build` with lod 0 · 1 · 2 (fewer folds, same skeleton, same papers): one program, no far-tree table, no colour drift with distance.
C a piece at the lens (< 1.15 × its radius) shrinks away instead of a dither; so does a piece between the eye and the traveller (camera ≤ 15 m from the traveller): leaves never hide the traveller; shadows stay.

## registry
A `WB.flora.register(kind, spec)` adds/replaces a kind (own file in the render group after `trees.js`); built in steps ≤ 1.5 ms. Kinds of `W.flora` without a spec are skipped.
A spec: `cat 'tree'|'small'` · `variants` · `classes[]` (one per variant: sapling pole stand open ridge giant fork; the tile picks the class from age, neighbours and ground and an individual no neighbour within 11 m has) · `tones` ≤ 8 sets `[dark, main, light]` OKLCH from `LEAF` · `pick 'hash'|'drift'|'field'` (own set · drifts of one colour `driftM` m apart, `driftMix` hash share · one set per water level) · `sets {region: [set…]}` (the few sets a place uses) · `place 'k'` (paperAt key for paper 2) · `shape [w, h, lean]` jitter · `wind {amp m, freq Hz, rock rad, trail}` · `shadow` · `canopy` m (fringe under it thins; crown map) · `nearMul midMul` · `farEvery farS` · `dist` (small: × `q.floraDist` m) · `cap` · `snap contour` (rows along the contour) · `noRing` (no fringe at the foot) · `edgeLean windRot` · `edge` (width of the pale cut, m) · `company [{kind, n, r0, r1, same}]` (renderer-side only, no rule sees it: n fallen leaves or moss cushions on the ground r0..r1 m round the foot; `same` = in the tree's own papers) · **`build(B, v, lod)`**, lod 0 1 2 (trees) / 0 1 (small).
A `B` (builder, also `F.K.builder`): `B.out(a, b, c, ca, cb, cc)` = paperkit receiver; a facet has ONE colour (mean of its corners), ao stays per corner · `B.rnd(name)` stream, same in every lod · state read by `out`: `mat` 0 own colour · 1 weights of the individual's three papers · 2 the same over the place's paper · 3 falling piece (clump = its start in the crown; see-saws to the ground) · `clump [x, y, z, r]` the piece (middle or hinge; one array object per piece; rocks as one, one shadow value) or null · `sway` number | (p) → number (≈ 0.95·(y/H)^1.6) · `phase` · `thin` 0..0.5 · `glow` (> 0: × wbGlowGain; < 0: by night the sheet keeps that share of its own print colour) · `round` 0..1 (a closed ball is lit partly as a ball: folds tint it, they do not break it) · `lift` 0..1 (thin upright cuts are lit with the sheet they stand on, from either side; such a facet has a normal of length 2).
A `trees.js` helpers: `life(v, r)` (proportions by class) · `ballTree limbs stem` · `piece(B, c, rad, H, phase, thin, mat, round)` / `loose(…)` set the state for one hinged piece / for blades; `B.own` = that night share for every piece of the individual (sakura ginkgo 0.42, birch 0.3, pine 0.2, bamboo 0.36): blossom stays pink and gold stays gold under a violet moon.
A also: `specs hashFor kinds lod() stats() showcase(list) CASSIA_H chain limePad`; `_rt.skip {grass plants near mid far shadow}` for `cost.mjs --toggle`; `_rt.farr[].groups[] {kind, arr (8 floats: x y z rot s paper+jitter hash variant), pc, n}` and `_rt.kinds[k].farList[v] {rx ry cy}` feed `light-skyvis.js`.
X its reader (`jobStep`) steps `arr` by 7, not 8 → phantom crowns hundreds of metres wide lie over places with x > 0 or z > 0 (山门, 听竹, 梯田: 11–15 of them) and dim plants and far shade there; right: `const o = i * (gr.arr.length / gr.n)` (owner light).
A chunks `florawind` (`wbGust(xz)` 0..1) · `floratrail` (`wbTrail(root)`), users: life-wind.

## who is made how
| kind | craft | individuals | tris near · mid · far |
|---|---|---|---|
| sakura | folded balls in 3 sizes, 3 pinks each (`ballTree` `under`: sheets that look down are cut from d = rose-lilac, those that look up never), five-petal blossoms pinned on; no. 5 weeps in strips | 8 | 580–1430 · 114–338 · 46–80 |
| maple | nos. 0–2 sharp folded balls · the rest 3–7 tilted tiers of 8 cut maple leaves (1.1–2.6 m) | 8 | 360–1005 · 114–444 · 46–132 |
| ginkgo | pleated fans in whorls | 8 | 298–448 · 106–154 · 30–36 |
| cedar | pleated umbrellas, an own green per tier, dark skirt under each, no skirt lower than 0.95 m (sapling 0.62) at scale 1; no. 3 is an umbrella on a bare trunk | 8 | 416–848 · 268–556 · 82 |
| pine | 2–7 pleated pads with a body (dark under, jade, light cap) on a bent trunk | 8 | 194–540 · 96–306 · 32–82 |
| willow | two low pleated caps, 40 strips that arch over, hang to the hem and curl | 8 | 792 · 280 · 92 |
| birch rimebirch | white card with printed dashes, garlands of punched discs (gold · rime) | 8 | 428–1450 · 162–566 · 42–150 |
| bamboo | rolled tubes 11–17 cm, pale ring at every node, sprays of 0.8–1.6 m leaves with one crease | 8 in 7 culm papers | 248–458 · 104–188 · 24 |
| wisteria wistveil wistdrape | lime pleated pads, chains of folded petals | 6 · 4 · 4 | 336–908 · 93–286 · 14–56 |
| cassia osmanthus | folded jade units under big leaf cards like shingles, gold punched blossoms (glow) in threes; the cut on cassia faces 吴刚 (`CUT_A`) | 1 · 5 | 6870 · 1000 · 307 (one tree) |
| bush azalea fern | half balls and fans · half balls with cut flowers · one spine with folded pinnae | 6 · 5 · 5 | 15–449 near, 10–168 mid, no far |
| flower | pinwheel · folded tulip · five-petal cut-out, in drifts of one colour | 6 in 8 sets | " |
| reed pampas lotus mushroom rice | strips · folded plumes · round leaves with a cut and cups · pleated caps · planting rows of fringe 3–3.9 m long, one green or gold per water level | 4 4 4 5 2 | " |
| rock log stump | crumpled card in the place's `k`, light on top · rolled card with a printed spiral | 8 4 3 | " |
| fallen.maple .ginkgo .petal .birch moss | cut leaves lying flat, low cut-out cushions (only as `company`) | 4 each | " |

## fringe (grass)
C strip = card 1.25–2.35 m long, 0.32–0.78 m high, the lowest fifth uncut, blades of uneven height and lean, bent forward (12 blades of 5 facets < 24 m, 9 of 2 < 64 m, 7 of 1 beyond), lit with the sheet it stands on; papers from `paperAt` a c t: three cuts. Strips stand in CLUMPS: a long one (0.95–1.85 m, 1.5 m to the next clump) + 1–3 short ones (42–72 % long, 50–135 % high) turned ≤ 0.65 rad beside it; half of the clumps on the contour rows (`ROW`), the rest free; in drifts (≈ half a meadow stays open sheet), in arcs round tree feet; thin under crowns; never on path or water.
C lawns are made tile by tile (48 m) while she flies, those on her way first (`gq` by distance − half the way ahead); a tile made in flight grows out of the ground in `GROW` 48 frames, counted in frames: a frozen picture stays the same, `busy` until it stands.
C wind: `wbGust` bends the blades (a gust is a wave through the rows), quick small nods, the traveller parts them (`wbTrail`); [touch] `wbTrail` = `wbTrail0` + the bow in the ring of a clap (`uClap[2]`: centre + radius · reach, strength), crowns take `uShake[2]` (the one she brushed shivers); `docs/api/touch.md`.

## litter — `WB.litter` (slot `litter`, `src/render/litter.js`): small paper things lying on the ground within 45 m × tier (low 0.42 · med 0.72 · high 1 · ultra 1.2)
C one instanced draw for all kinds + one in shadow cascade 0 (< 13 m): facets of every individual in an RGBA32F texture (row 0 papers; 8 texels a facet: 3 corners + shade, paper, normal, 2 cut edges, behaviour), an instance = patch of ≤ 8 facets (12 floats). ONE lit vertex per facet as in the plants; only that corner reads paper and light.
C kinds `KIND` (35, 5–9 individuals each): pebble (single pair cairn) chip clod · clover dock tuft weed frond moss thyme · daisy wheel five umbel puff plume stalk · petal blossom mleaf gleaf bleaf straw feather scrap slip (loose) · twig cap acorn cone shell · salt flake ice ripple. `kind(name, {s, n, set|place, reach, hop, sway, lie, path, min}, build(B,v,r))`: s size · set paper sets of `WB.colour.LITTER` / `LEAF.flower` by region, or place = key of `paperAt` · hop 0..1 thrown up by a low fast pass (`wbTrail`) · lie never stands up · path how much path it may lie on.
C where: beds of 8 m, cells of 2 m, one little composition per cell from `SETS[region][open rim foot shore stone pave card bund | any]` (`weight|kind:least-most:spread[:scale] …`, `@` = the leaf of the nearest tree); chance: open 0.34–0.84 by drift · rim 0.9 · foot of a tree 0.88 · beside stone, wall 0.8–0.85 · shore 0.62 · paving 0.42, plain path 0.26 · paddy bund 0.45, × `LUSH[region]`. Off: water, paddies, props, walls (`formationGap` < 0.2), slope > 1.05, 3 m squares round bells, gates, course rings; 1.1 m round people (they stand IN the litter). Trees and stones from the plants' tiles (`_rt.ftiles`): a bed waits for its tile. Cost of a bed ≈ 0.4 ms, ≤ 0.9 ms a frame, nearest first.
C no pop: at the end of its reach a thing grows lying flat, then hinges up with a quiver (all by distance, in the vertex shader).
A `WB.litter` {stats() KIND SETS skip{all shadow} gallery(x,z,kinds?)} · `?off=litter`. V `node tests/litter.test.cjs`.
M a new kind: 6–40 facets, no inner edge drawn (`B.clump = 1` = no cut edge), reads at 6 m; colours in `LITTER`.

## distances, shadows
C m by tier low med high ultra: near 22 36 52 80 · mid 80 130 200 320 · far 900 1200 1700 2200 · fringe 80 130 190 240.
C cascade 0: own mesh < 14 m, then the mid mesh · cascade 1: far mesh · nothing beyond (crown map).

## places (lines `[flora] 8a` in `src/world/regions/`)
C 听竹 grove: 26 / 100 m², minDist 0.95, in clumps of the patch field {scale 7.5, threshold 0.02} with room to walk and fly between (1046 culms, was 1700) · 千柱林 caps, 雾松岭 ridge, 梯田 hill: fewer, larger trees in groups with bare sheet between (pine 671 → 539, cedar 182 → 141). Counts of plants change only there; trunks still keep off paths, rings, arenas (tests/world).

## rules
M colours only from `LEAF` / `paperAt`; N hex literals in plant files. M a new kind: ≥ 5 individuals, near ≤ 1000 tris, mid ≤ 300, far ≤ 90. M `d m l` of `LEAF` lighter than the eye wants: the shade is blue, so pinks and golds are cut warm and light (sakura m L .87, ginkgo m L .865). M same stream order in every lod (use `rnd('form')` for the skeleton, `rnd('cut')` for detail). M `B.clump` = one array object per piece.
