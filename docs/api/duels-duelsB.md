# duels-duelsB — 织女 · 狐仙 · 精卫 (round 6b, owner duelsB)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Files: `src/sim/duels/zhinu.js` `huxian.js` `jingwei.js` · test `tests/duels-duelsB.test.cjs` (default: own piece, every bot, ~18 s · `DUEL_FULL=1 node tests/duels-duelsB.test.cjs [keeper]`: 3 charts) · interface `docs/api/duel.md` §rules. Bots that know a rule: `linkAware` (test), `foxAware` (`tests/duelkit.cjs`).
C all three: nothing reads her own piece's bar numbers; parts alternate by `c.k` parity / bar (`alt`, `altBar`), never `V.turn` (its counter survives between duels: in-process nondeterminism). Calm bars also carry the rule (a shuttle pair / a stone pair every 4th / 2nd quiet bar): the rule shows in ≤ 7 s on any chart.

## 织女 zhinu — 紫藤古桥 `wisteriagate` · light `silk` · heavy `shuttle` · piece `zhinu` (126 BPM)
F rule: every fresh shuttle (age 0) spins a thread: knot A where thrown + knot B flying with it (bodies r 0.3, kind silk, life 10/11/13 s), link r 0.35 (L.tag 1 while spinning) until spun `dist(traveller)+30 m` or B touches stone; then strung, drifting (0.5 / 0.9 / 1.2 m/s, new way each song) and sinking 0.25 m/s. Core: slow touch = hit, windOn within r+1.2 = cut. ≤ 30 threads (60 bodies).
F `cut`: shuttles on it (`e.lk`) and the shuttle still spinning it are cancelled (pop `rule`); song 3 drops `loose` 5 silk along it (light, grace 0.35: a loop gathers them). Arches of the broken bridge (spheres from `isl.span.arches`, cached): a thread through one is cut `link.break:arch`.
F songs 2–3 `ride 2`: every 2nd fresh shuttle runs (22 m/s) along the strung thread nearest the traveller (6–30 m off, ≥ 0.8 s of run) and leaps off at 18 m/s at the point nearest her (`zhinu.leap`).
A events `payoff:zhinu:<n>` (threads cut in one wind run, 0.8 s after its last cut or when the wind drops) · `zhinu.leap` · `link.break:wind|arch|bomb`. State `s.duel.st {a b l (Int16 slots), spin (m left), dx dz, run, cut, arches}`. Lines `greet bow win cut weave`.
D 起经「月下抛梭」 hp 20/s: strong lows throw a bracketing pair (±2 m: still is safe, drifting is not), silk cones/strings. Way 1: ride the wind through the threads to her and skim (cuts stop the shuttles). Way 2: stay slow inside the bracket, shoot through (threads do not stop shots), sidestep a thread only along it. Not flat: a net strung in the air that the flight itself cuts.
D 穿纬「梭影成网」 21/s + silk rings: shuttles ride strung threads and leap at you. Way 1: the wind run clears ring, thread and its shuttle at once. Way 2: read the thread — leave the point nearest you before the shuttle reaches it; 拍 the silk.
D 织成「一夜云锦」 22/s, columns, three shuttles per throw: the net grows faster than one run can cut. Way 1: bell wave shatters shuttles → cut → loop the loose silk + shards into 风花. Way 2: stand in a 铃柱 (nothing enters) and shoot; dive toward the arches 40 m below (no thread passes them).
C terrain: arena 40 m over the bridge; the arches are gaps in every net; spinning knots stop on stone.

## 狐仙 huxian — 浮灯集 `lanternsgate` · light `foxfire` · heavy `foxlantern` · piece `huxian` (116 BPM)
F three figures in a row across your view of their centre (13 m apart, middle +2.5 m); the centre keeps 30 m and drifts round you. `st.fig[slot]` = −1 (her, `s.boss`) or a body (clone, r 1.2, kind ember, skim 1 → `skimBody`). Her own motion: `song.move` to her slot.
F the lock holds a SLOT: while ¬p.lock the figure nearest the view direction is chosen (`st.aim`), then `c.aimAt` (her = −1). Shots / petals / echoes / skims on a likeness: `clone` → laugh (`huxian.laugh`, ≤ 1 per 0.8 s) and the two likenesses swap places.
F throws: every step with fresh bullets is one throw; throw n is hers if n % fakes = 0 (fakes 2 / 2 / 3), else a likeness's: its light bullets turn round that likeness to aim at you from there, `fake = true`, gid 0. Lanterns are always real and always hers. Tell: `st.real[slot]` s since real fire left that slot — only she throws solid fire and lanterns.
F flicker (songs 2–3, `every` 8 / 4 bars, on the bar, ≥ 2 s apart): the three vanish and stand in each other's places (her slot +1 or +2, alternating), `huxian.swap`; `st.real` reset (read the throws again).
F [play 8] the teeth 「添灯油」: a blow on a likeness gives her back `EYE.fed` 0.35 of it as hp (never over her full bar; a skim through one counts 40), the first one within a second of play tells it (`laugh`). The true one held in the lock (`st.aim === st.ts`) for `EYE.bars` 1 bar is FOUND (`huxian.found`): every fake in the sky goes out, the likenesses throw nothing, she takes ×1.25 — until she flickers or nobody has looked at her for `EYE.lose` 4 bars. A skim that lands on her or a binding 风环 finds her at once. She starts in slot 2 (the middle one is false); flickers walk all three places (`TURNS`; her slot used to visit only two), 一盏 flickers every 12 bars (was never).
A `payoff:huxian:<n>` (≥ 3 phantoms gone in one move: pops `fake` in a run, 0.35 s gap) · `huxian.swap` `huxian.laugh` `huxian.found`. State `{fig, ts, aim, cx cy cz, real[3], swapT}` + [play 8] `eye` (0…1, how far the look on the true one has gone) `found` (1 while known and open) `fed` (hp fed back this movement) `fedT` `fedJ` (when, which slot). `D.dmg.fed` books it (negative). Lines `greet bow win laugh swap bare found`.
D 一盏「灯下三影」 21/s, flicker / 12 bars. Way 1: watch who throws lanterns / solid fire, turn to her, focus-shoot. Way 2: a bell wave or a loop wipes the phantoms (half the sky) and shows who still throws; skim the true one.
D 换盏「灯影换人」 22/s + lantern rings, flicker / 8 bars. Way 1: re-read after each flicker (the lock is now on a stranger). Way 2: loop round the row — the bind lands only on her, the loop clears the phantoms either way.
D 散席「百灯夜宴」 21.5/s (was 23), columns, 2 throws in 3 are illusion, flicker / 4 bars. Way 1: ring the bells (arena a third as full) then find the lantern thrower. Way 2: 拍 on the beat (pops phantoms in the shell, echoes from the real ones).
C terrain: the roofs ≈ 55 m below; diving between the houses breaks her line of fire (terrain stops bullets).

## 精卫 jingwei — 镜原 `mirrorgate` (arena y 88 → 66 in mirror.js, [duelsB]: ±20 m clears the water at 40.4) · light `feather` · heavy `stone` · piece `jingwei` (108 BPM)
F gate `hurt`: 0 unless bound, or src bind / bomb / petal / echo, or (resting ∧ shot). Skims count only while bound. `c.air.build` 1.6 (the mirror gives the wind everywhere).
F motion (`song.move`): a perch keeps 28 m and wanders 4 m/s; on every beat she darts (34 m/s) to a point ≤ 10 m round it. Rest (`jingwei.rest` / `jingwei.fly`): section calm|break, or bar % rest = rest−1 (rest 3 / 3 / 6): 6 m/s, ≤ 2 m darts.
F twins: every fresh stone (age 0, ¬twin; ≤ 12 per step) over the mirror (`W.MIRROR` disc, solid under the water) gets a twin stone at (x, level+0.7, z) below where it was dropped: still in the water ≥ 0.6 s (`e.delay`), then rises at 14–28 m/s toward the traveller + its stone's miss offset (stored in e.oa e.ow e.oy), arriving `lag` beats after the stone (1 / 1 / 0: song 3 both on one beat).
A `payoff:jingwei:<n>` (damage taken while bound, when the bind ends) · `jingwei.rest` `jingwei.fly`. State `{rest, hx hy hz (perch), water, bindD}`. Lines `greet bow win rest`.
D 衔石「西山一枝」 16/s. Way 1: ride the wind, loop her (bind 80, 4 s ×1.5, then skim + petals). Way 2: strike on the beat — echoes home on her; shoot her in the resting bar.
D 填海「一石一浪」 15/s + feather rings / fans. Way 1: the loop also takes the feathers (风花). Way 2: wait for her resting bar and loop / shoot then.
D 精卫「镜中千石」 18/s, columns, stone and twin on the same beat, rest 1 bar in 6. Way 1: fly the gap between the pincer; ring a bell — stones and twins shatter, loop the shards. Way 2: 铃柱 and 拍.
C terrain: the mirror 6–46 m below the chase: twins show in it before they rise; a traveller low over the water meets them sooner.

## bot table (normal; dodge / rhythm / flight / allin / idle; DUEL_FULL)
V zhinu own: dodge(linkAware) pass 0 hits 17.6 dps · rhythm harmony ×3 57/67/68 % · flight 58 · allin 71 · idle falls 39.8 s · blind (thread-blind) falls, 5 hits → (c) 0 vs 5. p-90: 0 hits, rhythm 65/49/67 %, idle 29.3 · p-150: 0 hits, 79/59/70 %, idle 28.5.
V huxian own: dodge(foxAware) 19.5 dps 0 hits · rhythm harmony ×3 58/66/84 % · flight 49.9 · allin 66.8 · idle 40.3 s · (c) aware 19.5 vs blind 13.7 (×1.42). p-90: ×1.31, idle 51.9 · p-150: ×1.42, idle 22.9.
V jingwei own: dodge 10.1 dps 0 hits (shots only in rest bars) · rhythm harmony ×3 49/69/79 % (echoes) · flight 52.3 · allin 84.0 · idle 28.6 · (c) loops 52.3 vs plain fire 10.1 (×5.2). p-90: rhythm 85/99/70 %, idle 17.6 · p-150: 69/64/67 %, idle 15.0.
V all: first bullets ≥ 3.12 s; heavy bullets visible ≥ 0.73 s before passing within 2 m of the dodge bot; step at the cap (1150 bullets + stage) median 0.08–0.16 ms; same inputs → same duel (twice in one process); payoff events fire (allin 120 s: zhinu 10, huxian 4, jingwei 3).
X idle on practice-90/150 falls at 15–23 s for huxian/jingwei (target 25–50; dense practice lows — 弦月 16.8/15.7 there too); huxian p-90 idle 51.9 s.

## round 6d
D jingwei: movement 2 「填海」 has a turn of its own. A closed 风环 makes her rest one bar (`rule.loop` → `st.lr`, line `still`; hint and `again` say so). She still rests every third bar.
D jingwei pacing: a straight stone at most every 7.5 s in m1 (`every()`; otherwise a pair 0.36 rad apart), and at most every 8 s in m2. In m1–2 a twin rises 2.4 m off its stone's line (an echo, not a second shot); m3's twins are unchanged.
D huxian: a straight lantern at most every 6 s in m1 (otherwise a pair 0.36 apart) and in m2 (otherwise the ring).
D `again:` lines for all three of jingwei's songs (精卫 「等她歇翅的那一小节」).
V idle fall (own / p-90 / p-120 / p-150), before → after: jingwei 28.6/17.6/12.7/15.0 → 28.6/38.3/26.7/35.4 · huxian 40.3/51.9/20.0/22.9 → 48.6/36.8/32.9/33.5 · zhinu 39.8/29.3/27.3/28.5 (unchanged).
V DUEL_FULL table: (c) zhinu hits 0–1 vs 5 · huxian ×1.44/×1.39/×1.49 · jingwei ×6.01/×4.85/×6.95; (e) heavy warning ≥ 0.87 s; every (g) determinism check same.
V g hashes (practice-120, 40 s, beatPress·figBot): zhinu 19aebe87 · huxian 2cf6aa9e · jingwei f0104c53. They moved because of the welcome and the pacing above.
X jingwei practice-90 m2: the rhythm bot breaks at 99 % (it was 99 % in 6c too).
