# duels A — 风伯 · 山鬼 · 题叶人 (round 6b, owner duelsA)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source: `src/sim/duels/fengbo.js` `shangui.js` `tiye.js` (on `docs/api/duel.md` §rules). Tests: `tests/duels-duelsA.test.cjs` (her piece; `DUEL_FULL=1` all three charts × every profile).
C every rule reads the beat clock (bars / beats / song time) and the traveller — never a bar number of her own piece: any chart is a fair duel. Calm voices carry the rule (her pieces open with 15–40 s of calm).
C payoffs fire once per move: `payoff:fengbo:<rel speed m/s>` · `payoff:shangui:<hidden things shown>` · `payoff:tiye:<leaves handed back>`.

## 风伯 `fengbo` — 千柱林 `pillarsgate` · light `sand` `windleaf` · heavy `hail`
F gust: uniform air across the hall, ~`sec` s long in whole bars of the music (`st.bars = max(2, round(sec / bar length))`, fixed per movement and counted from its first bar [play 8]: asked every step, 4.5 bars flipped between 4 and 5 and 三袋 on his own piece turned 100 times, now 8), each turn 135° round from the last (`gust:<cyc&7>`); first beat of each gust = lull: a calm over the whole hall (wind drains, `gust.lull`), second beat it rises, then full `G` m/s. Next direction known through the lull (`st.nx nz`).
F felt share: riding the wind 1 × G, slower gears 0.45 × G (focus is 8.2 m/s: nudged, never carried); light bullets drift with 0.5 × G (`air.drift = 0.5 / share`), heavy ones not.
F with / against (`st.ride` = cos between her flight and the air): wind builds ×clamp(1 + 1.4·ride, 0.35, 2.4) · ride < −0.35 bleeds the wind 0.55·|ride|·G/12 per s · skim damage ×clamp(0.5 + 0.55·ride, 0.25, 1.1) (`hurt`; was 0.55 + 0.75·ride, cap 1.3).
F [play 8] the teeth 「占上风」: shots, petals and echoes land ×1.2 from his windward side (`st.up` ≥ 0.35) and ×0.3 from his lee (`up` ≤ −0.5, event `glance`), linear between. 三袋 has no side: `up` is her own speed along the whirl (6 → 14 m/s), at least ×0.6 unless she flies against it. So the side is won again at every turn (135°): the way is through him with the gust, the lee of this gust is 45° off the next one's windward side.
F [play 8] what blocks the one who does not ride opens for the one who does: light bullets 0–11 m ahead and ≤ 2.6 m beside a rider with the gust (ride ≥ 0.5, ≥ 15 m/s) are turned round by it and fly on with her at 17 m/s (`st.open` counts them; `UP`, `WAY` in the file).
F lee: behind the three columns nearest her (within 70 m), r + 9 m downwind, a calm of r 8 m (`npc.fengbo.4`). Columns are terrain: hail dies on them (cover).
F 三袋 whirl: six gusts in a ring round him (r 32, reach 30), tangential, sign `st.whirl` flips each gust; no hall-wide lull (a loop ridden through the flip survives); he stands in the eye (`move: eye`). A loop closed against the whirl: bind 0, its 风花 ×0.25.
D 一袋「过堂风」 G 12, sec 7.5, hp 17.5/s (was 19) — the gust alone; sand cones / leaf fans, slow hail on strong lows. Ways: wait for the turn, ride downwind into a skim (×1.3) · or stay slow, shoot, and let the sand drift past (the sand pair `n:2` misses a still traveller).
D 二袋「穿林雹」 G 14, sec 3.8, hp 18.5/s (was 20) — + telegraphed hail lines. Ways: hide behind a column (the line breaks on the rock), leave its lee on the next gust, skim downwind · or strike on the beat (妙 shatters hail) and shoot.
D 三袋「旋地风」 G 15, sec 7.5, whirl, hp 18/s (was 21) — hail rings + sand spirals. Ways: circle him with the whirl (wind at once, loop binds, cut through for the skim) · or hold focus in the eye's lee and strike (the whirl carries the sand round you).
C terrain: nine columns within 110 m of the hall; hail lines and rings die on them; the lee calms sit behind them.
A state `s.duel.st {gx gz G lull nx nz whirl cyc ride}` + [play 8] `up` (−1…1: how much the wind is with her now, 0 in the lull) `hold` (1 while she holds the upper wind) `turnT` (song time of the next turn) `open` · events `gust:<n>` `gust.lull` `gust.up` (taken; once per gust) `payoff:fengbo:<n>` `glance` · lines `ride` (first payoff) `back` (first note blown back).

## 山鬼 `shangui` — 雾松岭 `ridgegate` · light `ivy` · heavy `pinecone`
F fog: `sight.range` 46 / 40 / 30 m (soft 10); seen = vis ≥ 0.5. She is hurt only while seen (`hurt`: shot petal echo skim → 0 unseen; bind / bomb always).
F clearings: 妙 strike → hole r 70 at the traveller 1.6 s · 准 r 52 0.9 s · 风环 → r max(52, loop r + 30) at its centre 7 s · bell wave → its reach 4 s · riding the wind → r 10 holes along the wake every 0.2 s (2.5 s). `fog.open:<how>`; `payoff:shangui:<n>` when a (non-准) clearing shows ≥ 3 hidden bullets.
F she comes and goes: `far` s out at range + 16 m, `near` s at 22 m (whole bars; 5/3.5 · 4.5/3 · 3.5/2.5). The leopard (body kind `leopard`, `st.lb`) runs ahead at 14 m/s to where she will come in and waits; with her while near (`npc.shangui.5`).
F fair fog: a heavy cone born out of sight → `fog.heavy` (one per step, bearing `st.hx hz`); 三折 rain cones fall 34 m (g 17, released 2 s before their beat, 2.5–7 m off the traveller, never on her).
D 一折「披薜荔」 range 46, hp 15/s — ivy cones / strings, slow cones. Ways: strike on the beat (her own light) · close in while she is near and shoot.
D 二折「乘赤豹」 range 40, hp 16/s — + telegraphed pine-cone rings. Ways: a 风环 room, fight inside it · ride and let the wake tear a lane to her, skim.
D 三折「雷填填」 range 30, hp 17/s — cones rain from the fog on strong lows. Ways: keep striking and looping (your own light) · ride the wind the whole song (light cannot hurt, wake holes, skims).
C terrain: 北垭's saddle — two peaks for walls; cones die on the slopes; the cloud fall pours east out of it.
A state `s.duel.st {seen near lb hx hz}` · events `fog.heavy` `fog.open:<how>` `payoff:shangui:<n>` · line `clear` (first loop room).

## 题叶人 `tiye` — 枫火谷 `maplegate` · light `redleaf` · heavy `ink`
F train: a red leaf ploughed aside while riding — or within `catchR` (7 / 9 / 12 m) of wake points 4–22 m back — joins (`e.tr = 1`, `e.at = 0`, `train:<n>` per 10). Riding: each holds its own wake point (4 + i mod 44, 2 m apart), harmless. Wind drops (`train.close`): they ring her at 9 m by the next beat and close on the one after (a sixteenth apart: one dash does not cover all; strike them, ride again, shoot). Weight: drag 0.3 m/s per leaf (≤ 16) and wind gain ÷(1 + n/25).
F hand-back: a round 风环 takes the train leaves within its r + 8 m (heights ± 6 m) → 风花, 4 each (≤ 200) + the core's loop petals; `payoff:tiye:<n>` (n ≥ 6). A long thin teardrop leaves a straight train behind.
F ink: a drop past its beat + 0.3 s becomes a pool (body `ink`, r 4.5, 7 s, ≤ 6; else it soaks away): leaves inside slow (drag 2.5/s) and gather; the traveller inside loses 1.3 wind/s; a skim through bursts it (gathered leaves join the train); bell wave / 摇铃 clear it.
D 一叶「随水去」 catchR 7, hp 15/s — leaves only, rare ink. Ways: ride through, loop round her (bind + train home) · stay slow and shoot (no train ever forms).
D 二叶「墨未干」 catchR 9, hp 16/s — + telegraphed ink lines → pools. Ways: keep out of the ink or burst it at speed, loop the gathered train · strike the closing ring on its beat.
D 三叶「一谷红」 catchR 12, hp 17/s — ink rings; the whole gorge falls in behind. Ways: fly low over the stream (ground effect), gather, one big round loop · strike / dash the ring when the wind drops.
C terrain: the gorge (walls both sides, the stream 30 m under the arena) — leaves and ink die on the walls; low along the water gives ground effect; she stays under the rims (`move`: ≤ arena.y + 30).
A state `s.duel.st {tn close ta pools}` · train leaves `e.tr` · bodies `kind:'ink'` · events `train:<n>` `train.close` `payoff:tiye:<n>` · line `back` (first ≥ 20 handed back).

## bot table (normal; `DUEL_FULL=1`; a/b/c/d/e as in the test header; c: answer vs ignore)
V fengbo · own 126 BPM: a 0 hits · b 53/53/83 % ×1.73 · c rider (with the gust) 1.57× flight · d 42.7 s · e 3.12 s, heavy seen ≥ 0.75 s · p-90: a 1 · b 67/58/73 % · c 1.71× · d 29.8 s · p-150: a 0 · b 81/82/92 % · c 1.75× · d 27.2 s.
V shangui (bots see e.vis ≥ 0.5) · own 80 BPM: a 0 · b 43/81/53 % ×2.10 · c rhythm·fog 2.09× dodge·fog · d 40.0 s · e heavy seen ≥ 1.40 s · p-90: b 53/59/55 % · c 2.55× · d 31.5 s · p-150: b 56/60/45 % · c 2.84× · d 28.6 s.
V tiye · own 88 BPM: a 0 · b 42/83/67 % ×1.30 · c flight 0 hits vs shuttle-with-train 2 hits · d 28.4 s · e heavy seen ≥ 1.5 s · p-90: b 51/79/49 % · c 0 vs 2 · d 31.4 s · p-150: b 57/87/67 % · c 0 vs 2 · d 28.5 s.
V f step at 1150 bullets, rule live: 0.24–0.46 ms · g hashes stable (fengbo 8892d88b, shangui ed4492ed, tiye fc070613).
X shangui: no bot is hit in the fog (the fog bites damage, not safety) · tiye: the shuttle and the flight bot are near equal in dps (c holds by hits) · flight breaks tiye at 28–34 % (the gorge is generous to riders).

## round 6d
D shared: encore 「循音」 after every early break · the hint again (`again:`) · welcome (a track's first 24 s) · heavy births ≥ 9 m + 0.6 s of closing speed (`docs/api/duel.md` §round 6d). No keeper file here changed.
V idle fall (own / p-90 / p-120 / p-150): fengbo 42.7/37.0/32.3/33.2 · shangui 40.0/31.5/30.7/28.6 · tiye 28.4/31.4/28.7/28.5 s.
V g hashes (beatPress·figBot, practice-120, 40 s): fengbo 146beda6 · shangui 4fe39aa5 · tiye ae7f2918. They moved from 8892d88b / ed4492ed / fc070613 because practice-120 opens loud: the welcome thins its first 24 s, and heavy births are pushed back.
X tiye rule c is NOT met. Own: flight 52.1 dps 0 hits vs shuttle 67.4 dps 1 hit; p-90 55.9/0 vs 56.2/1. The 6c "pass" on her own piece came from ink drops born too close to a charging shuttle (now pushed back, which is what rule e asks), not from the train. Tried in 6d and reverted, each measured on all four charts: a train turning on its carrier near her (no hits: light leaves cannot touch a rider), a wind tangle (both bots stall and time out), round-loop payoff ×2 (≤ 0.05 change), drag 0.8/leaf (hurts the looper more). Movements end in 9–20 s via 和鸣, before a train forms. A real answer needs the train to gate 和鸣 or damage.
X shangui fog look (shaped banks, lit rims, her eyes) not started this round.

## round 7a — 题叶人「题叶成诗」
F seals: each movement's ring has seals at 2/3, 1/3 and 0 of max (0 = `max·1e-3`). `D.floor` holds `b.hp` at the next unwritten seal: damage past it is lost and `st.wait = 1` (event `seal`). The rule `hurt` returns 0 while she waits.
F a line: a round 风环 that hands back ≥ `need` train leaves (taken inside it + `L.train`) writes line k: the ring drops to seal k at once (k = 2 → hp 0, the break; the drop is `D.dmg.line`), `seal++`, event `line:<k>`, the verse `duel.tiye.verse.<movement>.<k>` is told, and she rests one bar (`D.hush`: no births). Leaves beyond `need` are 风花 (4 each, ≤ 200). `payoff:tiye:<n>` for n ≥ 6.
F the answer: a movement ended in 和鸣 with all three lines written → `line.answer`, verse 3 (`st.lines` bit 8).
F need per movement 6 / 22 / 48 (catchR 7 / 9 / 10, close 13 / 15 / 18). Hints: `duel.tiye.hint.seal` once per wait when it has stood 4 s with the train short; `duel.tiye.hint.ready` the first time the train is long enough (`st.ready`).
A st + `{need seal wait ready lines waitT hs rs mv}` · events `seal` `line:0|1|2` `line.answer` · `D.dmg.line`.
V own piece (`DUEL_FULL=1`): flight 25.7 dps 0 hits, harmony ×3, breaks at 48.3 / 36.0 / 41.6 s (band 28–55), lines 3/3/3 · shuttle (`noRing`: never closes a 风环) 5.8 dps 5 hits, falls · c ×4.4. Practice: c 2.01× (p-90) · 1.87× (p-120) · 2.10× (p-150), the shuttle never breaks a movement (no line). Rhythm reaches seal 1 at 10.4 / 16.2 / 17.0 s vs dodge 13.2 / 27.0 / 27.2 s. Idle 28.4 / 31.4 / 28.7 / 28.5 s. Step at the cap 0.20–0.34 ms.
D [play 7b] the 28–55 s band is asked of her own piece only. Practice movements last 24–25 s (p-90 26.6 / 21.3 / 26.6, p-120 24.0 / 20.0 / 17.4, p-150 25.6 / 15.8 / 25.6 s as played): shorter than the band's floor, so a movement there ends by its own clock before three lines can be written (lines 2/3/–, 1/1/3, 1/3/2; flight breaks –/–/–, –/–/62 %, –/83 %/–). What is asked of practice instead: c (flight vs shuttle) and the rhythm seal sooner, as above. Measured 12-22 with every table bot on the ribbon.
D tests: b became "the rhythm bot reaches seal 1 no later than the dodge bot" (nobody breaks her without lines, by the rule); the shuttle is `noRing(shuttle)` (its U-turns closed 风环s and wrote lines); new checks: the shuttle never breaks a movement, the flight bot writes 3 lines in every movement of her piece.
V g hashes: tiye `ae7f2918` → `fe1efb41` (the seals hold her ring; the 40 s run writes lines). shangui `4fe39aa5` → `aae1b8fc` (the encore's new ribbon after the bot's first break). fengbo `146beda6` unchanged.
