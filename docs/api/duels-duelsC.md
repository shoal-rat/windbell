# duels: 青女 qingnu · 后羿 houyi · 嫦娥 change — actual API (round 6b, owner duelsC)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source: `src/sim/duels/{qingnu,houyi,change}.js` (+ marked `[duelsC]` lines in `src/sim/duel.js` `src/world/regions/moon.js` `src/game/text.js` `src/manifest.js` `tools/tour.json` `tests/world.test.cjs` `tests/east.test.cjs`). Tests: `tests/duels-duelsC.test.cjs` (own piece ≈ 20 s; `DUEL_FULL=1` + practice-120/90/150 ≈ 80 s). Rule interface: `docs/api/duel.md` §rules.

§key: D=`WB.duel` · c=rule ctx · st=`s.duel.st` (the rule's own state) · A=gate arena · bt=`s.beat.t`

## shared additions (S files)
A gate field `need` (flag id): `S.startDuel` returns early unless `s.lit.has(gate.need)`. Used by moonhall (`moon.arrived`). duelkit `K.play({keeper:'change'})` throws "no duel" unless the test adds the flag (`tests/duels-duelsC.test.cjs` patches `S.create`).
A rule hook `grade(c, j, answered, hits)` → ratio 0…1 (duet movements only; default `a / max(1, a + duetHit·h)`).
A text key `place.gate.moon` 桂影 · gate `moonhall` {boss change, arena (46, 488, 1450) r 150, trigger 30, leash 380, bells [], npc moon.change, need moon.arrived}; spawn 27, 496, 1436 (between cassia and hall, open air).
A tour stops `duel-qingnu-1|3` `duel-houyi-1|3` `duel-change-1|3` (change stops add `moon.arrived` first).
D voices take turns with a local `alt(...)` (by `c.k`), not `V.turn`: V.turn keeps a module counter across duels, so a replay differed after ~24 s.

## 青女 qingnu · 霜晶原 frostgate · 96 BPM 199 s · light `snow` / heavy `ice`
F ice that has flown its course stops: when bt ≥ e.at − before (one appointment in `every`, by golden index) or bt ≥ e.at + 0.25, 5–14 m from the traveller, inside the arena, under the song cap → `c.cancel(e,'rule')` + crystal body {r 1.5, kind `ice` (look by tag 7), cover, bump (wind, never hp), wave/skim/bomb/shot 2, hp 5, tag 7, life}. Song caps 12/18/26, life 16/14/12 s.
F scatter: a skim of one crystal unbodies every crystal within 9 m; bell wave / 爆 break them too. Each move that breaks crystals fires `payoff:qingnu:<n>` once (0.45 s quiet closes a move).
F frost: snow ploughed by the wind (`e.swept` this step) → st.frost += 1 (≤ 8). `air.build = max(−0.8, 1 − 0.35·frost)`: past 3 frost riding forward drains the wind. 2 s without ploughing → thaw 1.5/s; a 妙/准 strike (pulse) → frost 0 — hers only, not 和鸣's own downbeat pulse ([play 8] `pulse(c, kind, r, auto)`). [play 8] A frosted sleeve cuts light: skim damage × (1 − `blunt` 0.08·frost) (8 frost: ×0.36): frost only slowed the wind, and a rider out of 循音 has it full already.
F crater lake: steam gust over A (r 70, up 7, top 372); crystals over the steam melt 3×.
A st {frost, clean, n (crystals alive), cap, life, every, before, pay, payT, said, made, broke}. Lines: greet bow win frost clear.
A songs: 初降「霜信」hp 21 · 中降「沾衣」hp 22 · 霜降「千晶」hp 23.
D answers: (1) plough on the wind, then shake the frost off with an on-beat strike (allin ×2.05 flight dps); (2) stay slow, hide behind crystals and strike on the beat (rhythm breaks every song). Plain focus-fire passes.

## 后羿 houyi · 望月台 vistagate · 138 BPM 155 s · heavy only: `suarrow` (r 0.4, 80 m/s) `sunfire` (r 0.95) `corona` (r 0.5)
F arrows: a voice books an arrival (≥ 0.9 s ahead); warning line from 1.5 s before (follows the traveller), locked at 0.8 s, loosed at `at − d/80` from him or a lit sun (`hard`, `at`). ≤ 24 queued (st.q typed arrays), ≤ 2/2/3 volleys a bar, one a beat.
F suns: song i lights 3/6/9 `sunfire` bodies on an orbit (r 58, heights −6/10/24 m over A) spinning; each carries a corona ring (12 − gap slots, gap 3/3/2, r 8, spin ±0.4/0.6/0.85). Skim the sun from inside the ring (through the gap) → the sun goes out: `payoff:houyi:<suns left>`, he takes 0.9·max/n. Touching sun or corona costs a hit.
F shield: while suns burn every other damage × (1 − 0.85·burning/lit); shots also × 0.35 ("shots only chip"). Fewer suns → fewer arrow origins and less shield.
A st {left, n, out, loosed, W (24 warning objects {kind:'line', p, end, aim, arrow:true, locked, at, vis}), q}. Lines: greet bow win sun dark.
A songs: 一壶「三日」hp 15 · 二壶「六日」hp 17 · 九壶「九日」hp 19.
D answers: (1) out along the ray through the gap, commit through it (sun bot ×2.6 flight dps, hits 3 vs 1); (2) same with strikes (×2.2 allin). Plain focus-fire passes 0 hits but cannot break him.

## 嫦娥 change · 广寒 moonhall · duet (no hp) · 84 BPM 213 s · light `osmanthus` / heavy `jade`
F moon phase st.phase 0 (new) … 1 (full), eased 3/s: song 0 grows linearly over the movement; song 1 cosine every 8 bars; song 2 follows chart energy (normalised per movement). Each spawned note becomes jade with probability `phase` (golden sequence, deterministic).
F instruments: mortar (r 2.6), cassia (r 5.5, cover), hall (r 6, cover) on the island; skimming one (4 s rest) rings it: bell wave in s.rings, answered += 2 (+ on-beat bonus), `payoff:change:<heavy in range>`. Two sleeves orbit her (r 6.5): a skim answers 2.
F grade = answered / (answered + missed + 4·hits); missed = a note that came within 6 m and left neither near-missed nor swept; a jade note that leaves whole counts 3 (grazing jade is not answering: strike or shoot it). Jade only where it is seen ≥ 0.7 s before it can reach her (else blossom). Win → event `finale` once.
F she circles the island (r 38, A.y + 10); last 6 s of the last movement she flies at the traveller's side. No leash pull off the island.
A st {phase, missed, missTot, rung, sleeves, done, anchor, inst[3], rest}. Lines: greet bow win full new ring.
A songs: 初弦「望乡」· 盈亏「捣药」· 既望「同归」(hp 10, move).
D answers: full moon → slow + strike (jade shatters on 妙); new moon → ride the wind and skim. Following the moon: 0.78/0.82/0.85, 338 misses vs riding through 0.69/0.72/0.77, 601 (practice-150: 187 vs 208 only).

## tables (normal, own piece; full table in the test output)
| keeper | dodge | rhythm | flight | allin | answer | idle |
|---|---|---|---|---|---|---|
| 青女 | 19.9 dps 0 hit, h/p/p | 32.0, breaks 56/75/79 % | 36.2 | 74.3 | — | falls 44 s |
| 后羿 | 0.2, 0 hit | 0.5, 0 hit | 7.7, 1 | 10.8, 2 | suns 19.8 (3) · +beat 24.2 (4) | falls 27 s |
| 嫦娥 | .29/.25/.22 | .83/.86/.88 | — | .69/.72/.77 | moon .78/.82/.85 | .17/.15/.12, no fall |
Perf at 1150 bullets: 0.33–0.41 / 0.10–0.13 / 0.05–0.07 ms a step (qingnu with 26 crystals). First bullets ≥ 3.1 s; heavy seen ≥ 0.7 s on every chart; arrow lines ≥ 1.48 s. Practice charts: 后羿 suns ×1.65–1.89 flight; 青女 allin/flight ×1.30–2.44; 嫦娥 idle ≤ 0.35.

## deviations
X 后羿 b: rhythm does not break him (by design: shots chip); asserted as rhythm dps > dodge dps.
X practice charts: movements are 24 s, nobody slow breaks; b asserted as dps; idle falls in 14–20 s there (asserted on her own piece only).
X 嫦娥 d: duet has no fall; asserted as idle answering < 0.6 (practice < 0.75). c: own piece misses ≤ 0.65× allin, practice ≤ 0.95× (the always-slow striker beats the moon-follower: the new moon barely rewards the wind).

## for the effects round (draw)
Q 青女: crystal bodies (kind ice, tag 7) (cover, cracks at hp), frost on the traveller (st.frost 0…8: rime on the wings, wind trail dimming), steam column over the lake.
Q render: `src/render/fx-bullets.js` stageCol multiplies `WB.bullets.kinds[k].color` (a '#hex' string) → NaN → a body of a registered kind draws black and NaN spreads through bloom (whole screen black). Mine now use STAGE_COL names (ice, sun); fix for every keeper.
Q 后羿: arrow lines `w.arrow` (thin gold, brighten at `w.locked`), `sunfire` suns + corona ember rings with a visible gap, a sun going out (`payoff:houyi:*`).
Q 嫦娥: moon phase st.phase on the sky and her figure, sleeves (tag 21), mortar/cassia/hall ringing (`payoff:change:*`), `finale`.

## round 6d
D no keeper file changed. The shared welcome (first 24 s) and heavy births apply. 后羿's songs gain `again:` lines (掠过日冕的缺口，日就熄了). Her m3 hint now names the action.
V idle fall (own / p-90 / p-120 / p-150): qingnu 44.3/14.6–19.2 → 44.3/34.3/33.0/38.2 · houyi 27.1/50.7/38.5/30.8 (p-90 is still 0.7 s over).
V the hint again: a shoot-only bot against 后羿 passes all three movements. Its first turned shot is at 3.2 s, and 「掠过日冕的缺口，日就熄了。」 comes at 15.4 s (`tests/encore.test.cjs`).
V DUEL_FULL: every row ✓. houyi practice-150 (e) was failing after the welcome (a sunfire born 5 m from a 50 m/s traveller, seen 0.10 s) and holds again with heavy births. qingnu c ×1.84/×2.52/×1.86/×1.46.
V g hashes (practice-120, 40 s, beatPress·figBot): qingnu 86076634 · houyi bfa67d8d. They moved because of the welcome and heavy births.
X 嫦娥 (phase-follower lead ≥ 0.05, a graze is not an answer, new moon rewards wind) not started this round.

## round 7a
F 嫦娥 the phase decides what an answer is: full (phase ≥ 0.6) only a strike (`s.bt.press` with a pop of that kind since the last step), new (≤ 0.4) only the wind (riding into a light note within 6 m, marked `e.u |= 1`; a closed 风环 that takes notes or rings an instrument; a skim of her, a sleeve or an instrument), between: each counts ½. The wrong kind → `duet.dull` (≤ 1 per beat). A graze is never an answer. ≤ 1 answer per beat per kind. Movement 3's phase = the rank of the bar's mean chart energy within the movement.
F 嫦娥 grade (`grade` hook): per 4-bar phrase, credit = min(full-weight bars, strikes / (meter·0.5)) + min(new-weight bars, wind / (meter·0.25)); grade = Σ credit / (bars + 1·hits). Parity: a perfect player has meter·0.5 strikes or meter·0.25 wind gestures to give per bar (a wind gesture lasts ≥ 2 beats); `missed` / `missTot` stay as statistics.
A 嫦娥 st + `{rank (Float32Array 1024), nr, ns, nw, pa, pn, ps, pw, credit, bars, pc}` · events `duet.answer:strike|wind` `duet.dull` `phase:full|new` · C numbers `full 0.6 nw 0.4 need 0.5 needW 0.25 phrase 4 liveR 40 hitBars 1`.
V 嫦娥 share (moon / rhythm / wind / flight / allin): own .94/1.00/.92 · .50/.50/.48 · .48/.50/.48 · .48/.46/.43 · .70/.86/.87; p-120 .86/.90/.93 · ≤ .58; p-90 .90/.94/.95 · ≤ .51; p-150 .90/.98/.87 · ≤ .58. The phase bot leads rhythm and wind by ≥ 0.05 in every movement, neither reaches 0.85 (asserted); allin (always strike) .47–.99, below the moon on average (asserted).
F 后羿 `move` (the default keeper movement) × `H.draw` 0.7 while one of his own arrow lines is locked and the traveller is off the wind: the line slides less before the arrow flies it. Idle fall own / p-120 / p-90 / p-150: 27.1 / 34.5 / 38.0 / 32.7 s (was 27.1 / 38.5 / 50.7 / 30.8). Riders are untouched (the sun bots' rows hold).
F 青女 event `crystal` when a crystal sets; `st.last` = its body index (one event per crystal). Ice now stops 5–17 m from the traveller (`Q.far` 14 → 17): practice-90's flight bot set 1 crystal in a whole duel after the encore change; now 24–54.
V 青女 c (allin / flight): own ×1.96 · p-120 ×1.44 · p-90 ×2.53 · p-150 ×1.48; crystals made / scattered moves (flight) 35/3 · 6/1 · 54/5 · 49/6. 后羿 c suns ×1.82–2.23 flight, +beat ×1.64–2.76 allin.
V steps at the cap (median, machine load 4–6): qingnu 0.61–0.74 ms (26 crystals; 6d table 0.586) · houyi 0.27–0.31 · change 0.24–0.26.
V g hashes (practice-120, 40 s, beatPress·figBot): qingnu 86076634 → 76821ff1 (`far` 17, and the encore's ribbon after the first break: 2c9685a4 with the old ribbon) · houyi bfa67d8d → 85a20eb5 (the steadied draw; no encore inside 40 s).
X qingnu's step at the cap is over the 0.5 ms budget (lower quartile ≈ 0.6 ms); it was 0.586 ms median before 7a. Not addressed this round.
