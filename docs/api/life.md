# WB.life — animals, the 鲲, the townsfolk's places (round 8r, owner cast)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Look rules: `docs/api/paper.md` (animals = ORIGAMI: flat facets, creases, white reverse). Source: `src/sim/life.js` (rules, pure) · `src/render/life-mesh.js` (folded sheets) · `src/render/life.js` (slot `life`, order 42) · `src/render/life-wind.js` (cloth and pinwheels in the wind, not of this owner). Tests `tests/life.test.cjs` · gallery `dev/life.html`.

§key: L=`WB.life` · S=`WB.sim` · W=`WB.world` · s=state · p=`s.p` · LM=`WB.lifeMesh` · LV=`WB.lifeView`

## calls
A `L.create()` → `s.life` · `L.step(s, dt)` once per sim step after the world rules; dt = 0 → populate only (held page) · `L.kunAt(clock, out, dbg?)` · `L.roofs()` → [{x, y, z, rot, half}] ridges small birds sit on.
A tables (read-only): `L.KIND` {crane 1 bluebird 2 paper 3 kite 4 finch 5 egret 6 deer 7 fox 8 hare 9 squirrel 10 cat 11 koi 12 frog 13} · `L.NAMES` · `L.FLYER` · `L.L` (CAP 320, CELL 64, RANGE 380, …) · `L.ROOF`.
C deterministic: `s.clock` + p + W queries; same place → same animals. Nothing saved except first sights. N per-frame allocation in step.

## state `s.life` (render reads, no one writes)
A SoA [CAP]: `kind mood grp x y z vx vy vz yaw pitch bank ph amp pose hyaw hpitch tail t tx ty tz seed size vari vis aux`; alive ⇔ kind > 0. mood 0 calm · 1 alert · 2 flee · 3 return · 4 leaving. pose 0 stand/fly … 1 sit/fold. vis 0..1.
A `s.life.kun` {x, y, z, yaw, pitch, out 0…1, ph} · `flushes` · `groups[]` {kind, slots[], x, y, z, isl, site, mood, dead}.

## habitat
C ground cell 64 m, one examined per step: koi 5–8 in still water, frogs 3–5 on lotus leaves · egrets 3–5 in paddies, 镜原 · deer 3–6 on meadows (a stag, a fawn) · hares 3–4 on snow · finches 8–13 on grass · squirrels 3 at trees · a vixen with two cubs by a torii or in 浮灯集 · cats on roofs and sills (also the town's houses: `roofOf`).
C sites: kites 3–4 per updraft · a bluebird per UNRUNG bell, always on the traveller's side of it · paper-crane roosts · 2 crane flocks (9 + 11).
C the visit: 7 s after the start and then every 88 s the second flock crosses the traveller's view for 26 s, 26 m before her and a little above; the line moves with her and lifts over rock (`visitStep`).

## answers
C fast low pass → `mood 2` + `flush:<kind>`: finches/egrets burst up · deer wheel away together · the foxes trot off, sit, look back · hares bolt · squirrels climb · koi scatter and dive · frogs plop · cats watch. Paper cranes ride her wake. The bluebird leads to its bell (LEAD 52/30/15/5 m, never through rock). Skimming the 鲲's back gives wind (`kun.ride`).
C 鲲: circuit round the archipelago at 15 m/s, 26 m under the deck; its back once in every 80 s for 24 s at the first open place (`kunBack`), a leap once in 390 s (`kunLeap`), only under open sky. Where its whole way is open (≈ one leap in three) the bird goes on: from the height of the leap 鹏 climbs 150 m in one wide turn, hangs, stoops (28 s; `out.bird` 0..1, `out.bank`).

## trust [touch]
C the friendly half (rules: `docs/api/touch.md` §animals): `WB.touch.trustOf(s)` > 0.55 → no flush of those near, `comeTo()` by kind, the nearest family of each kind only (`taken`; the others stay and look) (fox sits 1.6 m beside her, on the side `g.cs` = −rest.side, cubs beyond it · deer 3.1 m before her, ±1.05 rad · hare round her · squirrel, cat, finches, egrets come over · koi gather · frogs stay · paper cranes circle); > 0.6 → those that fled stop, look back and return (≤ 50 m, ×1.8 after a flight). First time a kind: `friend:<kind>`. `g.last` = clock of the last friendly step: 6 s of grace when she leaves. A clap: finches in the ring go up, beasts look up.

## how an animal is made (LM)
C flat facets only: every triangle has its own three corners; `sheets()` = {tri, quad, as(tags), hull(sections), rod(path)}. A facet is a fixed paper (`BEAST.*`) or a tone of the animal's own paper (tint per instance). Facets: crane 182 (the classic paper crane: keel with a peak, pointed tail, each wing one pointed sheet) · small bird 118 · paper crane 60 · deer 398 · fox 280 · hare 194 · squirrel 158 · cat 246 · koi 104 · frog 240 · egret 182 · leopard 354 · ox 300 · butterfly 42 · dragonfly 84 · 鲲 609.
A `LM.GROUP` {wader 0 small 1 paper 2 deer 3 fox 4 hare 5 squirrel 6 cat 7 koi 8 frog 9 kun 10 egret 11 leopard 12 ox 13 fly 14 drag 15} · `LM.paper` linear BEAST · `LM.creatures()` · `LM.kun()` · `LM.asm LM.ell` (used by life-wind.js).
C vertex: uv.x = group · 16 + part (0 body 1 neck/head 2 wing/fore leg 3 outer wing/hind leg 4 tail 5 bird legs/ears 6 antlers) · loc 9 pivot + t · loc 10 thin, coat, glow, two · col.a 1 crease lines, 0.5 crease + wave print, 0 none.
C VS: hinges only — wings beat about the shoulder crease and fold flat at rest, legs swing at hip and knee, heads turn at the neck crease, the barrel breathes, koi and 鲲 bend at their creases, the 鲲's fins open like fans and become the wings of 鹏 in a leap (`out` → 1).
C FS: crease lines from the triangle's own corners (`gl_VertexID % 3`) · the wave print `wbSeigaiha` on the 鲲's back · `wbShadePaper`, mixed 0.6 with a flat light of the hour so that a facet in the shade keeps its colour · `wbFog`.
C feet: `sheetY` before and behind every beast on the ground gives its pitch and height on the sheet as it is drawn (`WB.ground`); a patch of shade under each nearer than 28 m. Gait: `amp` 0.5 at a walk, 1 at a run, the stride grows with the speed.
C way: `walk` (sim) goes round what stands there: `hits(g, x, y, z, r)` = built solids + trunks and stones of `W.flora` + `BODY` things of `W.props` (gate posts, lanterns, shrines, huts), one list per 8 m square, looked up once. Six headings are tried; none free = the beast stops and picks another place. Pinned by numbers: 0 of 9300 samples inside. Water counts the same: `wades(g, x, z)` = the sheet lies > 0.14 m over the ground there; a cell puts its hares on dry points only, no herd flees through a lake (before: 42 of 405 hares stood on the bed of a lake). Frogs without a leaf sit on the first dry spot of the bank (`frogPad`), finches keep out of walls.
C drawn sizes over the sim's: `BIG` (crane 1.4 · deer 1.3 · fox 1.55 · small ones 1.7–2.4 · kite 5.4); koi: the back always lies 4 cm above the water's sheet, so the coat is seen.

## render only (functions of place, clock and the traveller; no rule reads them)
C `flyPack`: by day one butterfly in three of ten cells of 10 m, over water a dragonfly · `roofPack`: 3–6 sparrows on seven of ten ridges, they fly up when she comes within 9 m · `pets`: the ox and the leopard stand crosswise behind 牛郎 / 山鬼, on the side whose ground is level under the whole body (`SPOT`), head turned to the traveller (in 山鬼's duel the leopard is where the rules put it).
C cats: on the ridge, or (one in five) on the paving before the house where nothing stands (`R.front`); never in a counter.
C `folkPlace` / `folkPack`: ≤ 48 townsfolk of 浮灯集 (shop keepers BEHIND the counter in the lit opening of a stall's bay, walkers from flag to flag of ONE lane at its own height with 0.62 m free to both sides, watchers, a ring at the lantern tree; a walker called to the tree folds shut here and opens there); they turn to her within 8 m, step aside at wind speed, are gone during a duel in the town; everybody has room (0.55 m round each, clear of tables, stalls, walls, 2.2 m before a person of the story), walkers keep to the right; high all, med half, low a third; drawn as cards (`WB.folk`, docs/api/actors.md).
C the town is EMPTY at first, as the story says (灯还亮着，人都没了): `townShare(s)` = bells of `lanterns` rung / (bells + 1), all after 狐仙's duel; people who come home open like a page, the near ones first, 24 m a second. With `shot=1` it is full (`WB.lifeView.debug.story = true`: as in play).
C draws: air 1 · ground 1 (+ 1 shadow, < 70 m, cascade 0) · 鲲 1 · sprites 1 (glow of the bluebird and the paper cranes, specks of far flyers).

## dev
A `L.debug`: `kun = {x, z, yaw, out, s}` pins the 鲲 · `cranesToMoon` · `cranesNear(s, u)` the visit at u of its way · `aim(s, kind, d, h)` · `target(s, kind)` · `gallery(s, x, y, z, kinds)` a row of animals (ends when she moves 40 m) · `LV.debug.counts()` · `LV.debug.folk()`.
A stops: `life-cranes life-bluebird life-deer life-koi life-fox life-kun` (midnight) + `-noon` · `life-big-day life-small-day life-visit-day`.
