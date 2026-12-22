# WB.score — playing a song well: tiers, points, ranks, chains, three requests, the day's song, practice, wind paths [AL v1.2]
C why: `docs/JOURNEY.md` §6 (read first). Sim half = pure, deterministic: `src/sim/score.js` (after `encore.js`), words `src/game/text-score.js` (zh + en). Screen half: `src/ui/select.js` (the door), `src/ui/result.js`, `src/ui/rhythm.js`, `src/ui/score.js`, words `text-door.js`.
C STATE of 12-22 evening (round 8r): everything below is built; where it differs from the first contract the line says `was`. `WB.score` is shared with `src/music/score.js` (compile parse chordOf …): both only add (`Object.assign`).
V `node tests/score.test.cjs` (`SCORE_FULL=1`: every keeper × player) · players = `tests/duelkit.cjs` PLAYERS.

## tiers and levels
A TIERS = [{id: 'easy', ch: '缓'}, {id: 'normal', ch: '平'}, {id: 'hard', ch: '急'}, {id: 'wild', ch: '狂'}] — ids of `s.mode`, `opts.difficulty`, `WB.sim.profiles` (hp 7 / 5 / 5 / 4; light ×1 / 1 / 1.05 / 1.1 fast). Hard and wild take their density from the chart's eighths and sixteenths (`perform.js` PF.tier: more voices at once, higher cap, lower bar for "strong"), N hp-sponge, never longer bars, arrivals stay on heard onsets, heavy ≥ 0.6 s in sight.
A level(chart, keeper, tier) → {n 1–15, per (arrivals/s), peak (busiest 8 s, /s), bpm} — from a dry walk of the performer over the chart (5–70 ms once per chart·keeper·tier, memo), the same for imported music; strictly rising with the tier.
V n easy/normal/hard/wild: 山鬼 2/3/6/7 · 题叶人 2/4/7/8 · 青女 3/4/8/9 · 嫦娥 2/4/8/10 · 弦月 5/6/11/12 · 风伯 6/7/11/12 · 狐仙 6/7/12/13 · 精卫 6/8/12/13 · 后羿 7/9/10/11 · 织女 8/10/14/15 (own pieces). F the keeper's own rule counts (`LV.rule`: 弦月 −2.5, she asks for nothing but the beat · 风伯 0.3 · 题叶人 0.7 · 狐仙 0.8 · 织女 0.9 · 后羿, 精卫 1 · 嫦娥 1.2), set by how the person-like player fares below; before, the first keeper stood at 9 and above eight others.
A density(chart, keeper, tier, n = 96) → arrivals per second in each n-th · offers(chart, keeper, tier) → {t[], song[], gap[], own[], heavy[], m, arr[], per, peak} (memo; read only).
A open(records, track, keeper, tier) → true | {need: text key} — hard after a pass of this piece with this keeper (or 能 on normal with any three), wild after a 和 on it or after the ending; easy, normal always.

## offers and answers
F an OFFER = a moment at which something of hers reaches the traveller, on the grid of the tier: beats (easy, normal), halves (hard), quarters (wild; two may stand 0.1 s apart); in free music the heard notes themselves. An offer of which nothing left her hand in the end costs nothing.
F an ANSWER = an act on the beat within the window: 妙 1 · 准 0.6 · skim, loop, dash, bell, fold on the beat 1 · a held shot or a plough 0.3 (keeps the chain, the run is no longer `full`).
F points: 700 000 × Σ over phrases of 8 offers, a phrase answered to the share a gives 1 − (1 − a)² of its weight (was: plain share: a player at 70 % got 能 only on paper) · 200 000 × chain heat (full from the 8th answer in a row, a miss halves it; a perfect run = 1) (was: Σ runs²: one slip in the middle halved it) · 100 000 × (1 − 0.2 · hits) × min(1, 2 · acc) (was: paid to one who did nothing).
F when a movement breaks early, the weight of its unplayed offers goes to the notes of 循音 (≤ 3 each; 妙 1 · 准 0.6 · 散 0.3 · missed 0; missed in its first two bars, on the way to it: nothing).
A RANKS = [yi 逸 ≥ 980 000 and `full` · shen 神 940 000 · jing 精 860 000 · neng 能 720 000 · xi 习 0]; rankOf(pts, full) → id, rankN(id) 0–4.
V own pieces, points in thousands, h = hits (12-22 19:20, after the ribbon's bound; 织女 played by a bot that sees her threads):
| keeper | all 妙 ±20 ms | rhythm ±45, 85 % | human ±60, 70 % | masher | hard: all 妙 | rhythm | human | masher | wild: rhythm |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 弦月 | 逸 998 | 神 971 | 精 888 h2 | 习 338 | 神 991 | 神 962 | 精 862 h2 | 习 305 | 神 958 |
| 风伯 | 逸 999 | 神 970 | 能 860 h2 | 习 347 | 神 994 | 神 960 | 精 896 h1 | 习 318 | 神 948 |
| 山鬼 | 逸 998 | 神 974 | 精 905 h1 | 习 292 | 逸 998 | 神 944 | 精 922 | 习 207 | 神 962 |
| 题叶人 | 逸 1000 | 神 956 | 精 861 h1 | 习 371 | 逸 1000 | 神 952 | 精 895 | 习 382 | 精 929 |
| 青女 | 逸 997 | 神 971 | 精 910 | 习 314 | 神 995 | 精 925 | 精 888 | 习 320 | 神 958 |
| 后羿 | 逸 980 h1 | 精 908 h1 | 能 844 h1 | 习 48 h2 | 逸 1000 | 精 916 | 能 799 h1 | 习 38 | 精 860 h1 |
| 嫦娥 | 逸 1000 | 精 930 | 能 844 | 习 247 | 逸 1000 | 精 927 | 能 842 | 习 197 | 精 897 |
| 织女 | 逸 998 | 神 952 h1 | fell @141 s | 习 348 | 逸 998 | 神 968 | 精 918 h1 | 习 298 | 神 969 |
| 狐仙 | 逸 1000 | 精 923 | 能 856 | 习 198 | 逸 1000 | 精 921 | 能 832 | 习 160 | 能 855 |
| 精卫 | 逸 997 | 神 971 | 能 839 h4 | 习 344 | 逸 997 | 神 975 | 精 927 | 习 316 | 神 957 |
still: falls everywhere (27–59 s) but with 嫦娥, who takes no hearts: 0 points. The rhythm player falls nowhere on hard or wild (10 of 10 each).
V imported pieces (`tests/pieces.cjs`, 风伯, normal; all 妙 / rhythm / human / masher): 60 BPM 神 981 / 神 950 / 精 902 / 习 341 · 96 逸 1000 / 神 981 / 精 925 / 习 336 · 110 syncopated 逸 999 / 神 984 / 精 876 / 习 326 · 120 swing 逸 999 / 神 954 / 能 838 / 习 334 · waltz 140 逸 994 / 神 956 / 精 881 / 习 285 · 174 神 985 / 神 944 / 能 849 / 习 323 · tempo step 100 → 130 逸 1000 / 神 957 / 精 882 / 习 343 · free flute 逸 1000 / 神 973 / 精 912 / 习 349.

## while it plays — s.score (null outside duels; made once per duel, typed arrays, no allocation per step)
A {pts 0–1e6 so far, pace 0–1e6 projected, acc 0–1, chain, chainBest, answered, offered, hurt, full (no beat lost), flawless (all 妙), rank (id by pace), delta (points ahead of the best run at this place | null), curve Float32Array(64), off Int16Array(256) (ms, − early), n}.
A events: `score.rank:<id>` (the pace passes a rank for the first time) · `chain:<25|50|100|200…>` · `chain.lost:<n ≥ 25>` · `score.best` (ahead of the best for the first time after a third of the piece).

## when it ends — record.review
A {pts, rank, acc, chain, offers, answered, full, flawless, early, late, on, meanMs, sdMs, hits, hist[41] (−200…200 ms by 10), curve[64] (points EARNED by the end of each 64th of the piece's time), share[64] (answered ÷ offered in it, −1 = nothing offered), best[64] | null, shareBest | null, delta | null, isBest, movements [{pts, rank, grade}], dip {t0, t1 (s), from, to (64ths), why 'late'|'early'|'missed'|'hurt', meanMs, song, n, hits, share} | null, asks (below), tier, level, twist, practice}.
A s.records[`<track>|<keeper>|<mode>`].score = {pts, rank, chain, full, flawless, curve (128 chars), share (64 chars)}: the best whole, untwisted run; sound(x) checks one read from a save; older records without it stay valid. unpack / unpackShare → arrays.

## three requests 三问
A ASKS[keeper] = [{id, text 'asks.<keeper>.<n>', check(r)}] ×3 · settleAsks (called by finish) → review.asks [{i, id, text, new, done, now}] · asks(sim | saved sim) → {<keeper>: [bool ×3]} (a view; `s.asks` keeps only what was answered, saved) · events `asks:<keeper>:<i>`, `asks.done:<keeper>` (the journey gives her paper). Practice and `from` answer nothing; twisted runs do.
A r.did.<fact> = [whole, movement 1, 2, 3] with FACT = the counted events (skim loop bind bomb fold miao fog glance laugh found dull line shatter payoff hit …) · r.pay {max[4], min[4]} · r.okM[3] · r.wind[3] · r.iced · r.inst.
V 30 of 30 answered by bots on normal (which: all 妙 = A, all 妙 + figures = F, F with a strike on every beat = B, own = built for it):
| keeper | 1 | 2 | 3 |
| --- | --- | --- | --- |
| 弦月 | no bell, no fold · A | 60 妙 in one watch · A | two skims in the third watch · B |
| 风伯 | ≤ 15 blown back · F | 5 passes · F | one tune without a miss · A |
| 山鬼 | 20 clearings in one tune · A | 3 rings · F | no hit · A |
| 题叶人 | 3 lines in one tune · F | 20 leaves in one ring · F | last tune without a miss · A |
| 青女 | sleeves never heavy > 3 s while riding · B | 3 crystals in one move · B | acc ≥ 0.9 · A |
| 后羿 | every sun of one tune · own (suns) | no hit · F | ≤ 8 strikes ahead of the beat (and ≥ 40 % answered) · A |
| 嫦娥 | ≤ 20 wrong answers · own (moon) | all three instruments · F | 3 skims of her · F |
| 织女 | 5 threads on one breath · B | 20 shuttles broken · A | one tune untouched · F |
| 狐仙 | ≤ 12 wrong ones · own (fox-aware) | found 3 times · A | no bell, no fold · A |
| 精卫 | 4 binds · F | last tune untouched · A | 50 in a row · A |

## the first lesson 一问一答 §lesson
F 弦月's very first duel at her gate: she strikes four on the beat (梆), the traveller answers four; ≥ 3 of 4 妙/准 = a good round; two good rounds or three tries, then her tune goes on from the next bar (12 s answered, 17 s at most); nothing flies, nothing hurts, what it took of the movement is taken off her hp too. Left at once by the bell key (no charge spent) or by flying > 110 m off. `s.lit` flag `lesson.beat`: never again. Only `startDuel(…, {lesson: true})` = sim.js at a gate.
F her words: `score.lesson.call` from the first moment (in place of her greeting, 5 s: read before the strokes) · `.answer` · `.again` · at the end `.done` after two good rounds, `.later` after three tries without (no praise that is not true); the song's own hint waits 5 s for them.
A (while it runs she keeps 25 m before the traveller's eyes and comes down 1.8 m on every beat) s.duel.lesson {phase 'call'|'answer'|'done', n (round), got Int8[4] (0 open · 1 妙 · 2 准 · 3 散 · −1 missed), good, k (index of the bar's first beat), i, tn (song time of the next stroke), skipped, t1} · events `lesson.call:<i>` (0.06 s ahead, sounded at tn) · `lesson.answer:<i>:<miao|zhun|san|miss>` · `lesson.done`.

## the day's song 今日一曲
A daily(ymd, {tracks[], met[]}) → {key, track, keeper, tier, twist}: a hash of the date over the sorted shelf; never the same keeper two days running (on an unchanged shelf); every fourth day 急. It changes when the shelf does: the screen keeps the day's answer once it was shown (Q door). TWISTS [{id, name, line}] = mirror 左右对调 · swift 快一成 · bare 不带余音 · dusk 只看得清近处 · echo 每个妙多响一次 · tide 两支曲对调 (what each does: duel.md §tiers, practice, twists).
A dailyMark(store, ymd, review | null) → {done, streak, best {pts, rank} | null}: fills store.days (≤ 400 kept); the streak counts back from today, or from yesterday while today is open. The caller owns the store and the clock. dayN(ymd) = days since 2000-01-01.

## wind paths 风径
F every ring has its beat: the moment a rider at full wind passes it who left the ring before on the shortest free line (46 m/s, faster low over the ground); ± 90 ms = on the beat. Rings in order and the wind never lost stay verbs.js's rule. Rank = share of rings on the beat: 逸 all · 神 ≥ 0.8 · 精 ≥ 0.6 · 能 ≥ 0.35 · 习.
A courseLegs(course) → Float32Array (s per leg; a table for the three whose straight line runs through stone) · s.courseRun {id, i (next ring), n, t (run time at the last ring), k (beats heard of this stretch), due (run time of the next ring's beat), beats, on (the last ring), err (s), best, rank | null, left} (kept 6 s after the end) · a path keeps time: each stretch is cut into even beats of ≈ 0.55 s, event `course.beat:0`, the last one, the ring's own moment, `course.beat:1` (sfx `path.beat`: a soft wood tick, the last one a third higher and drier; none where rings stand closer than 0.35 s) · event `course.rank:<id>:<rank>` + a note · s.courses {<id>: {rank, t}} (saved, best kept).
V one try 4.2–17.5 s. A rider on the smooth line: home.descent 逸 · ridge.spine 逸 · maple.gorge 神 · terraces.skim 神 · vista.spiral 逸–神; the same rider letting go of the wind now and then: 习–能. Round the stone (a way found on a 2 m grid, flown by pure pursuit; beats set to it 12-22 19:47): wisteria.arches 逸 on the wide line, 精 / 能 when she follows more tightly · frost.rim 逸, 精, wind lost. X lanterns.lanes cannot be finished as laid: 48 riders with real inputs, none past ring 10 of 16 (bends of 3–9 m radius against her 23.5 m at full wind, and ring 13 turns back on itself: 180°). Proved with the rings 0 3 6 10 14 15 alone: whole in 3.1–3.3 s, 逸 (the beats then come from the straight line; the 16-ring row of LEGS is ignored as soon as the number differs).

## the world's tune grows
A docs/api/music.md §voices.
