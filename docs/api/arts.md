# arts — 折谱, the book of folds (AL v1.2; owner orchestrator; rules `src/sim/arts.js` = `WB.arts`, page `src/ui/folds.js`, texts `src/game/text-arts.js`, pictures `src/render/fx-arts.js`)

§key: S=`WB.sim` state · D=`s.duel` · mods=`s.arts.mods` · h=beats
G: skills are earned by the journey and by beating keepers, and every one is a thing of folded paper. Design: docs/DESIGN.md §5.8, docs/JOURNEY.md.
F without any art all mods are neutral: flight and duels are bit-identical to a game without this file (tests/arts.test.cjs).
F pure and deterministic; a step allocates only the echoes it sends.

## §sheet — the 20 crossings (creases of a paper crane)
C `TREE[]` {id, b: corner(s) 0 掠 1 拍 2 凝 3 环 (two = a midline), x y ∈ [−1, 1] on the sheet, cost 1·2·3·5, all: every one of these first, any: one of these first, ch: glyph} · `NODE[id]`.
C creases = COUNTED, never stored: `tally(s)` → {bells ×1, notes ⌊n/3⌋, keepers ×2, harmony ×1 per movement in 和, rows, courses, errands, all} · `spent(s)` · `free(s)`. An old save owns what its journey is worth.
A `why(s,id)` '' can be folded | 'learned' | 'need' | 'cost' · `learn(s,id)` → bool, event `art:<id>` · `smooth(s)` everything back, free, never in a duel, event `art.smooth` · `ready(s)` cheapest one that can be folded now (journal badge).
C effect numbers in `ART[id]` → merged into mods: wind (gear builds faster) · wake (s of trail) · loop (m of ring) · hit (hit radius while 凝) · pulse (radius) · echo (damage) · petal · harmony · bind (s) · again · hum · blade · breath · fan · swan · side (m) · tread · bloom · guard (h) · gale · chain.
N read an art by name outside arts.js: read mods.

## §folds — ten figures, one per keeper
C `FOLDS[]` {id, keeper, ch, beats[lv], r, n, dmg, cap}: bell (from the start) · lamp 弦月 · wheel 风伯 · leopard 山鬼 · letter 题叶人 · magpie 织女 · double 狐仙 · pebble 精卫 · snow 青女 · arrow 后羿 · moon 嫦娥. `BY[keeper]`.
C level = sheets of paper: won 1 · one movement in 和 2 · all three 3 → `level(s,id)` 0–3 · `owns` · `wear(s,id)` event `fold.wear:<id>` · `next(s,dir)` the next owned one.
F in a duel the charm key folds the worn one for one 余音; on the beat ×1.25 and event `onbeat:fold`; she is untouchable 0.8 s. Damage caps in `cap[]`: a fold helps, the wood fish wins.
A D.folds[] = open folds {id, t s, b h, lv, no, k, got, …place} (the pictures read it) · D.fold = counters of the arts.
C out in the world the same key costs nothing (`WORLD`: pause 6 s, long ones 20 s): lamp lights from 34 m · wheel lifts · leopard leaps · letter a paper swallow flies ahead to the next aim · magpie carries · double marks a place and swaps back · pebble steps on air · snow slows · arrow shoots her forward · moon moves the hour a quarter day.

## §hooks (who calls what)
A sim.js `init(s)` `restore(s,d)` `save(s)` `world(s,input,dt)` · verbs.js `loopWind(s)`
A duel.js `start(s)` `song(s)` `step(s,dt,input)` `cast(s)` (true = a fold answered the charm key) `shield(s,x,y,z,dx,dy,dz)` (true = paper took the hit) `press(s,kind)` `pulseR(s)` `onSkim(s,onb)` `loopMul(s)` `onLoop(s,loop,n)` `won(s,keeper)` → `s.arts.news` {id, from, to} for the result page.
A events: `fold:<id>` · `fold.land|take|peck|loose|back|new|up|wear:<id>` · `world:<id>` `world.end:<id>` · `scout.end` · `shield:<kind>` · `side:<n>` `tread` `chain` `guard` `again` `hum` `breath` `bloom`.
S save field `arts` {learned: [ids], worn}; unknown ids and unpaid arts are dropped on load.

## §look
M every fold is opened paper: sheets with thickness, cut edges, creases, printed patterns; it folds out, works on the beat, folds away.
N light balls, additive glows, soft sprites, photo textures.
V `node tests/arts.test.cjs` · pictures: tour stops `fold-*`, `arts-*` · `dev/fx.html`.
