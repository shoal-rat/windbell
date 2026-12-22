# api/moon — 广寒 `moon`: world data, the palace in card
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: town (props) · world data as built by moon. Round 8a. Files: `src/world/regions/moon.js` · `src/render/props-moon.js` · `tests/moon.test.cjs`.

## world
A `W.MOON = {x 79, y 362, z 1376, r 60}` (core.js; was further east). Region disc in atlas: `R('moon', '广寒', 79, 1376, 110, 362, 420, …)`.
A `W.MOONISLE = {tree, hall, mortar, edge, bay, hallY, line:{x,z}, pools, gate, gateView}` — set by moon.js (loads after vista.js). `line` = the moon's ground direction (UX 0.13213, UZ 0.99123); places on it: `L(w,u) = Mo + w·(UZ, −UX) + u·(UX, UZ)`.
A island: `moon` rx 66 rz 58 rot −asin(UX), hill 0.8, rim 1.3, lip 3.5, sq 2.3, depth 88, 3 keels, strata 4.5, rock 'karst', rockBias 1.2, a bay (a −π/2, d 0.98, r 0.3). Features: terraces round the tree (r 44, h 14, 7 steps) · mound · paved hall flat (r 12.5) · hall stairs · 4 paved paths · edge flat · 8 pools (rim 1.4, depth 0.55).
A flora: `cassia` ×1 (snapped to TREE) · `osmanthus` 0.35/100 m², minDist 7 (19 trees) · `flower` on moss 2.2/100 m². No fern, no rock layer.
A npcs: `moon.wugang` · `moon.yutu` (pose sit) · `moon.change`. Gate `moonhall`: arena (hall.x, hallY + 6, hall.z, r 150), trigger 30, leash 380, need `moon.arrived` (sim's arrival test reads W.MOON).
A notes: `moon.tree` `moon.view` + new `moon.still` (the still pool) · `moon.herbs` (the herb bed) · `moon.door` (the moon gate) — text keys `note.moon.*` in text.js.
A moonstair lane (vista.js): level run through the torii to z 940, then 16 points rising `1 − (1−s)^2.2` and bowing 11 m west, ends 19 m over Mo.y at the bay (B = Mo − 33·line) → over ground by 9 m.

## composition (tests/moon.test.cjs pins it)
C moon dir (0.12, 0.42, 0.90): az 7.59°, el 24.82°, MOON_RADIUS 1.95° → lower limb 22.88°.
C from 望月台 lip (16, 203.5, 902): island skyline 20.81° (margin 2.07° ≥ 1.5) · cassia root 20.64°, crown top 24.82° (into the lower limb) · stair t 0.12–0.34: margin ≥ 1.82°.
C island top 379.2 = the highest land (frost 349); outside every other region's disc.

## props (props-moon.js, instanced, kit: docs/api/props.md)
A `mhall` (alwaysLit, 1 paper light, foot 6, far 1400; `WB.props.MHALL` = measures the solids use, unchanged): a pop-up spread of silver-white card and azure prints: three round printed tiers, open rails with gold knobs, white folded columns with gold bands, printed azure architraves, stepped brackets, one azure pleated hip roof with curled gold ridge ends, tall windows lit pale gold, the round moon door (gold ring, a line of light round it) in front, a lit sheet behind the brackets, the back bay open over a sill (the real moon stands in the door), the moon gate, a covered walk; behind it four flat towers and four cloud banks cut from sheets, off the door's axis.
A `mstep {v}` five cut rounds along +z · `mtoro {v}` low lamp with a pleated hat · `mmortar` · `mherbs` (bed 2.0 × 1.6 m) · `mlamp {v 0–4, light?}` moonlit paper lamps (MAT.moonlamp) on posts, their ribbons rise.
V tests/moon.test.cjs.
