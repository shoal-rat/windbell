# WB.duel — actual API (round 6b hooks: the rule interface; round 4 beat; round 3 play; round 2 combat)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source: `src/sim/duel.js` + the stage `src/sim/duel-rules.js` (WB.duelStage) · keepers `src/sim/duels/<id>.js`. Tests: `tests/duel.test.cjs` · bots: `tests/duelkit.cjs`. Rules: `docs/DESIGN.md` §5–6. Flight half: `docs/api/sim.md`. Beat, strike, pulse, performer, voices: `docs/api/beat.md`.

§key: D=`WB.duel` · S=`WB.sim` · s=state · b=`s.boss` · c=pattern ctx

## calls
A `D.define(id, spec)` — register a keeper (below) · `D.startDuel(s, gate, {chart?, track?, difficulty?, practice?, from?, twist?, lesson?})` (§tiers, practice, twists) (default chart: `WB.music.chart(keeper.piece)`, else a metronome) · `D.step(s, input, dt)` (S.step calls it in phase fight) · `D.onLoop(s, loop)` (S calls it when a 风环 closes) · `D.retreat(s)` · `D.fall(s)`.
A [hooks] `D.airAt(s,x,y,z,out)` (flight reads it) · `D.remap` `D.twin` `D.addBody` `D.killBody` `D.breakRing` `D.addLink` `D.breakLink` `D.pop` (the ctx hands of §rules call these).
A `D.selectSong(s, i, into?)` (debug / tests: song time → movement i start + into s) · `D.pulse(s, 'miao'|'zhun')` → cancelled count · `D.spawnAt(...)` · `D.defaultChart(K)` · `D.keeperOf(s)` · `D.spawn(s, kind, origin, dx, dy, dz, speed, opt?)` → bullet | null (cap 1150) · `D.shatter(e, cx, cy, cz)` · `D.breakGuard(s)` · `D.columns(s)` · `D.songs(s)` · `D.armedBells(s)` · `D.keepers` · `D.DUEL` (numbers).

## state
A b: `{id, name, pos, vel, hp, max (= hp/s × movement length), song, spell (= song), songs (count), time (s into the movement, song time), limit (movement length), hit, bound, bindCool, skimCool, gate}`.
A s.duel: `{id, gate, song, grades[], state:'intro'|'play'|'afterglow', chart, track, ambient, broken[], time (keeper's time of day), clean, guardUp, guardDown, dmg{shot,petal,skim,bind,bomb,echo}, hits, songT[], age, pf (performer), cancel, echoes, teach, slot}` + [hooks] `{R (this movement's rule), st (its state), air, sight, bodies[64], nb, links[256], nl, gb (guard body | −1), target (aimed body | −1), duet {answered, ratio[]} | null}`.
A enemy[]: `{p, vel, r, kind, w (0 light | 1 heavy), color, ttl, age, swept, near, grace, acc, vmin, vmax, grav, turn, flutter, ph, delay, aim, orb, oa, ow, oy, guard, at (song time it meets the traveller), hard, soak, vis (0…1, sight), fake, ob (ring: body index | −1), lk lt ls (on a link), twin}` — pooled objects (do not keep references across frames).
A friendly[]: `{p, vel, ttl, damage, kind:'shot'|'petal'|'echo', age, miao? (echoes: a 妙 pulse made it)}` · warnings[]: `{kind:'line'|'cone'|'sphere', p, end, r, time, max, at, aim, right, up}` (`s.warning` = first).
A s.grades: `{gateId: [grade|null …]}` best per song (harmony > break > pass), saved.
A s.pulses[] (round 5): `{x, y, z, r, max, age, kind:'miao'|'zhun'|'san'}` — a strike's shell where it was struck (r 9 / 6 / 1.5 m, max 0.42 s, 散 0.3 s); the sim ages and drops them (≤ 8 alive; 和鸣 downbeat pulses included).
A s.pops[S.POPN = 128] + s.popSeq (round 5) §pops: the last cancelled bullets `{x, y, z, r, kind, w, how, from, color, vx vy vz, nx ny nz, shards}` (the last ones: §seams) — kind / w / r as the bullet flew (a shattered heavy one is recorded as what it was, not as a shard) · how: `miao` `zhun` (拍 pulse) · `shot` (mutual cancel) · `soak` (heavy broken by shots) · `bell` (bell wave) · `loop` (taken by a 风环) · `bomb` (摇铃) · `guard` (the guard ring breaking).
C reading s.pops: pop k sits in slot `k & (S.POPN − 1)`; keep a cursor c and read k = max(c, s.popSeq − S.POPN) … s.popSeq − 1, then c = s.popSeq. Fixed objects, no allocation; not saved; `S.create` starts at 0 (a reader whose cursor is above s.popSeq resets it to 0).
C not a pop: ploughed bullets (they live on), bullets that hit her, terrain or a column, bullets that ran out, and the petals of 余韵.

## seams (round 8) — what the sim tells the picture; F names. Read only; nothing here changes a rule
A a shard remembers what broke: `e.kind === 'shard'` → `e.from` = the kind it came from ('lantern' 'stone' 'sunfire' 'ice' …; '' = not a shard) · `e.fromR` = that body's radius (m) · `e.color` = that body's colour (was: the shard's own #b9fff0 for all) · `e.vel` points away from the wave's centre (4.5 m/s + 15 % of its flight) · seconds since it broke = `DUEL.shardGrace − e.grace` while `e.grace > 0`. Rules unchanged: light, r 0.42, harmless for `shardGrace` 0.8 s (kept: a strike's shell lives 0.42 s and a bell wave has passed the bullet when it breaks it, so no piece can hurt before its wave is gone and seen).
A `s.pops[k]` also carries: `from` (a heavy body: its own kind · a shard gathered or cancelled later: what it was broken from · a light bullet: '') · `color` (as it flew) · `vx vy vz` (as it flew, m/s) · `nx ny nz` (unit: the way the blow throws the pieces, away from the wave's centre; without a centre, along its flight) · `shards` (1 = a heavy body that leaves a shard in the air, 0 = gone). Draw: `from && shards` → pieces of `from` in `color` flying along n from (x, y, z); `!from` → the small death of a light bullet.
A `s.duel.lastHit` = `{x, y, z, dx, dy, dz, t}`: where the last hit struck her (m), the way what struck her was flying (unit vector; it came FROM −d), `t` = `s.clock` (s; −1e9 = no hit yet). Set before the event `hit`; one object, reused. The hit that fells her clears `s.duel` before the shell reads the event: the same object is also `s.lastHit`. A thread, a body or a rule's own hit (`c.hurt(from?)`) points from its source to her.
A `s.duel.pf.ahead` = `{at, launch, kind, heavy, shape, n, sure}` | null (guard: `s.duel.pf && s.duel.pf.ahead`) — the next TELEGRAPHED wave that has not left her hand: `at` song time it reaches the traveller · `launch` song time it leaves her (always > `s.beat.t`) · `kind` bullet kind · `heavy` bool · `shape` aimed cone ring fan curtain line sphere rain · `n` bullets · `sure` false while `launch` is still an estimate (it follows her distance, ± 1 beat) and true once queued. Known ≥ 2 beats before its launch, or from the moment the one before it left; it STAYS until it launches, then names the one after it → wind-up w = 1 − clamp((launch − s.beat.t) / (2 · s.beat.len), 0, 1). null in 循音 and when none is near. One object, reused; no allocation in a step. 后羿's arrows (kind `suarrow`, shape `line`, 80 m/s: launch = arrival − distance / 80) and 山鬼's rain are in it.
C how: `perform.js` runs the same planner twice — the real one (`PF.ahead` 4 beats before arrival) and a dry one (`pf.sc`, `PF.scout` 8 beats; `c.dry` true, `c.arrive` only notes). A voice that keeps its own queue answers `c.dry` with `c.foresee(kind, shape, at, v, before)`. Fights are bit-identical with and without it.
V `tests/duel.test.cjs` §seams: 弦月 狐仙 青女 at 96 and 174 BPM: every telegraphed wave named ≥ 2 beats before it leaves, or since the one before it left.

## teeth and carry (round 8) — a rule must be worth learning, also for one who rides every ribbon; F names
F 风伯 「占上风」: a hit with the wind lands (×1.2), against it is blown back (×0.3, `glance`); the side changes at every turn; through him with the gust is the way. The sand before a rider is turned round and flies with her. Numbers: `duels-duelsA.md`.
F 狐仙 「添灯油」: a blow on a likeness gives her hp back; the true one held in the lock for a bar is found: false fire goes out, ×1.25 until she flickers. Numbers: `duels-duelsB.md`.
F 青女: frost also blunts the cut-through (×(1 − 0.08·frost)); only her own strike shakes it off. `duels-duelsC.md`.
F the carry (`DUEL.carry` 2 bars, `s.bt.carried`): beat.md §resonance. 循音's own reward is unchanged while it is flown.
F 「还谱」, what riding brings into the next movement instead: `D.notes` = the notes gathered in 循音 just before; each of her strikes on the beat sends `D.noteK` = ⌈notes / `DUEL.noteStrikes` 8⌉ of them home (friendly `kind: 'note'`, `D.noteDmg` each, together `DUEL.noteHp` 0.32 of the movement's hp × the share flown), event `notes`. They go to her body whatever the rule says (`rule.hurt`, bind and 共鸣 do not touch them); `floor` (a seal) still holds.
A rule hooks: `pulse(c, kind, r, auto)` — `auto` true for 和鸣's own downbeat pulse. Events new: `gust.up` `huxian.found` `notes`.
V `tests/duelkit.cjs`: `slip(s, inp, opt)` = the sideways / up-down slip while running (heavy always; light unless the wind carries her through it) · `windBot` `foxAware` = the two answers · `meanRun` = three starts (hers, ± 8 m): one run swings ± 30–40 % on where the first cut lands, so 风伯 and 青女 (c) and the teeth rows are means of three · `teeth(keeper, charts)`. The creatures of the place stand still in bot runs (bit-identical, `duel.test` §life; the full tables took 5–10 min for them, now ≈ 1).
V the rule's worth on the ribbon — c = the player who uses the rule ÷ the one who does not (dps; 织女 hits, 嫦娥 answered share), r = rhythm with the ribbon flown ÷ not flown; charts: her own · practice 90 · 120 · 150 (12-22, 17:0x; means of three starts for 风伯, 青女):
| keeper | c own | c 90 | c 120 | c 150 | r own / 90 / 120 / 150 |
| --- | --- | --- | --- | --- | --- |
| xianyue | ×2.33 | ×1.72 | ×1.91 | ×2.35 | ×1.26 / ×1.22 / ×1.26 / ×1.39 |
| fengbo | ×2.72 | ×2.17 | ×1.04 | ×1.91 | ×1.23 / ×1.32 / ×1.30 / ×0.72 |
| shangui | ×2.51 | ×1.46 | ×2.52 | ×3.23 | ×1.19 / ×1.27 / ×1.08 / ×1.04 |
| tiye | ×3.84 | ×1.93 | ×1.87 | ×2.85 | ×1.00 / ×1.00 / ×1.00 / ×1.00 |
| zhinu | hits 0 vs 5 | hits 1 vs 3 | hits 1 vs 3 | hits 0 vs 5 | ×1.19 / ×1.16 / ×1.08 / ×1.07 |
| huxian | ×2.34 | ×3.55 | ×2.99 | ×2.51 | ×1.14 / ×1.19 / ×1.26 / ×1.00 |
| jingwei | ×7.04 | ×6.08 | ×4.14 | ×6.84 | ×1.27 / ×1.00 / ×1.00 / ×1.03 |
| qingnu | ×3.40 | ×2.11 | ×1.72 | ×4.59 | ×1.39 / ×1.00 / ×1.00 / ×1.00 |
| houyi | ×2.47 | ×1.86 | ×1.82 | ×1.69 | ×1.00 / ×1.00 / ×1.00 / ×1.00 |
| change | answered 0.95 vs 0.49 | answered 0.93 vs 0.46 | answered 0.90 vs 0.47 | answered 0.92 vs 0.51 | ×1.00 / ×1.00 / ×1.00 / ×1.00 |
V 风伯 with the answer known (`rhythm+answer` ÷ `rhythm`, dps): own ×3.63 · 90 ×4.66 · 120 ×3.94 · 150 ×2.87, 0 hits everywhere; `idle` falls at 33–43 s.

## tiers, practice, twists, again (round 8r) [score]
A `opts.difficulty` 'easy'|'normal'|'hard'|'wild' sets `s.mode` for this duel (the shell puts the traveller's own back) · without it `s.mode` stands. World duels keep easy / normal; hard and wild come from the door or from 「再来」 at the gate.
A `opts.practice` 0–2 (or `{movement}`) → `s.duel.practice`: that movement alone; hp never below 1, hits still counted; ends with its movement (`track.end`, phase explore, `s.record.practice`); keeps no grade, no record, no fold, no win · `opts.from` 0–2: the piece from there on; keeps no record and no win.
A `opts.twist` → `s.duel.twist`: `mirror` (every pattern and her orbit left for right) · `swift` (light and heavy leave later and fly ×1.1; arrival stays on the beat) · `bare` (余音 0, given back after) · `dusk` (bullets seen from 40 m; keeper's time = midnight) · `echo` (a 妙 answers once more half a beat later) · `tide` (her first two movements change places; 嫦娥: mirror instead). Whole twisted runs keep their grade, not their points.
A `D.retry(s, o?)` → bool: the last duel again (`s.lastDuel {gate, o}`), at once, from wherever she is (≤ 50 ms of work measured on a machine under load, 1–3 ms when the chart is known; the piece runs from the same step, her first bullet comes after the usual 3.1 s).
A `s.score` lives from startDuel to clearDuel; `s.record.review` = docs/api/score.md.
F the first lesson (score.md §lesson): `opts.lesson` true AND 弦月 AND never done → `s.duel.lesson`; while its phase ≠ 'done' the state stays 'intro', `WB.perform.step` does not run, 摇铃 only ends the lesson. sim.js passes it at a gate; the door, tests and debug starts do not.

## events
A `start track.start track.end song:<i> song.end:<grade> afterglow win fall retreat cancel:<n> echo:<n> peak hint hit graze shot warn burst bomb dash plough skim:<damage> bind loop:<count> shatter:<count> bell.ring:<id>`.
C `burst` fires on every beat that spawned bullets (her clapper) and when a telegraphed line releases; `warn` when a line appears.

## rules as implemented
C gears: shots only while ¬windOn ∧ ¬lane: 2 shots per volley on the sixteenth grid (eighths when < 0.1 s), damage dps·grid/2 (focus 30 dps, cruise 17 dps); a fresh press fires at once (never twice in a grid slot); 49 m/s, intercept aim, home within 13 m; die in terrain. Shots cancel light bullets (both gone), heavy soak 6, hard let them pass — `docs/api/beat.md`.
C hits: closest approach of the bullet's step segment < r + hitR (focus 0.28, else 0.49), inv 0, no grace, not in a column, and not (light ∧ windOn). One hit per step; hit → hp −1, inv 1.35 s, wind 0, song not clean. No body-contact damage.
C plough: light ∧ windOn ∧ ¬swept ∧ closest approach < 3.2 m → pushed off the flight axis to ≥ 3.2 m, velocity 0.25·v + 15 m/s outward + 0.3·traveller v, grace 1.2 s, one graze (+0.06 wind). Event `plough` ≤ 10/s.
C graze: once per bullet, closest approach ∈ (r + hitR, r + 1.9) → graze; every 12th → +1 余音.
C behaviours (optional fields, cheap): `acc` m/s² (clamped vmin..vmax) · `grav` m/s² down · `turn` rad/s about +Y · `flutter` m/s sideways wobble · `delay` s then re-aim at the traveller with speed `aim` · `orb` > 0 → orbit the keeper at radius orb, angle oa += ow·dt, height oy (guard).
C terrain: every bullet but guard dies in solid (spark). Columns (song.columns, during play): bullets inside r 6.5 m of a rung gate bell vanish; the traveller inside is safe.
C bell wave: a heavy bullet the shell passes this step (r0 − r_b ≤ d < r + r_b) → `shatter`: becomes light `shard`, drifting 4.5 m/s outward, grace 0.8 s, ttl 5.5 s. Guard lanterns hit → the whole guard breaks. `shatter:<count>` per step.
C 摇铃 (bomb): charge −1, inv 1.3 s, song not clean; light bullets within 31 m vanish, heavy ones shatter; she takes 39 within 48 m.
C skim: play ∧ windOn ∧ skimCool 0 ∧ relative speed ≥ 32 ∧ closest approach (this step) < 6 m ∧ (no guard ∨ |dy| < 1.5 m at closest approach) → 130 + 2.5·(speed − 32), cap 200 (× 1.5 bound); cooldown 2 s; breaks the guard.
C guard (song.guard): a ring (§rules 8) on a body that follows her: n lanterns orbiting her at r in her plane, n + gap slots; broken by skim / wave / 摇铃 → back after 6 s.
C loop: light bullets (not end-of-song) inside the loop volume → removed, ≤ 40 petals carrying min(5·count, 100) damage in total; petals home at 42 m/s. Keeper inside ∧ bindCool 0 ∧ play → bind: +80 now, ×1.5 damage for 4 s, she stops moving; bindCool 5.5 s from the bind.
C keeper movement (default): keeps ~29 m from the traveller (radial ≤ 15 m/s), orbit drift 4.2 ± 3.2 m/s, height → traveller + 6 ± 4; × 0.35 horizontally while the traveller rides the wind; clamped to arena.r and arena.y + 4 … + 70; still while bound.
C songs = the track's movements (`chart.songs[j]` t0…t1): `song:<i>` at its bar line → intro (3.1 s at the start of the track: greeting; first waves arrive ≥ 4.6 s) → play. hp 0 → `harmony` if clean else `break` → 余韵 (`afterglow`: bullets → petals, no damage, she bows) until the next movement; movement end with hp left → `pass`. `song.end:<grade>` → +1 余音. Track end → phase win, `won`, `track.end`, `s.record {seconds, graze, bells, hp, grades, track, keeper, mode, miao, zhun, san, combo}`, `s.records` updated, explore after 5 s.
C fall: hp 0 → `fall` + `track.end`: duel cleared (ambient chart back), wisps go home and the course run ends (`WB.verbs.onFall`), carried to the nearest rung bell (3 m below it, resolved out of rock) or the spawn, hp full, inv 2 s, note `note.fall`. N lose phase.
C retreat: flat distance from the arena > gate.leash → `retreat`, duel cleared, hp full.
C profiles: easy = density ×0.68, hp 7 · normal = ×1, hp 5 · hard = ×1, light ×1.05 faster, hp 5 · wild = ×1, ×1.1, hp 4 (what is denser there: `perform.js` PF.tier, beat.md §tiers). Patterns come from the performer (WB.perform), not a beat timer.

## keeper file (≤ 320 lines; one per keeper)
A `D.define(id, {name, gate, piece, time, bpm, dur, duet?, rule?, lines:{greet, bow, win, …}, songs:[{name, hint, color, hp (per second of the movement), columns?, guard?:{kind,n,gap,r,w,y}, move?(c, out), rule?, voice:{low, mid, high, sustain, peak, calm}}]})` — `piece` not (yet) in WB.music → a metronome from `bpm`/`dur` (never a throw) — voices and `c.arrive`: `docs/api/beat.md`.
A new bullet kinds: `WB.bullets.add(name, {w, r, ttl, color, shape})` in the keeper file, shape ∈ `WB.bullets.SHAPES` — light: firefly snow petal leaf paper shard silk feather sand foxfire · heavy: lantern stone ice bead arrow ember sun hail cone ink shuttle (sand foxfire hail cone ink shuttle are drawn as shard firefly ice stone bead arrow until the fx round).
A see it: `__wb.duel('<id>', song)` (docs/api/shell.md) · tour stops `duel-<id>-<n>` (tools/tour.json, pattern `duel-xianyue-1`) · bots: `node tests/duelkit.cjs <id> [profile]`.
A spawn helpers kept for voices and tests: `c.frame` `c.shot` `c.fire` `c.ring({…, gapN, gapW, gapAt})` `c.fan` `c.sphere` `c.curtain({…, rowsN, holeC, holeR, holeW})` `c.guard` `c.later` `c.say` (numbers instead of closures: no allocation).
C worked example:
```js
WB.duel.define('example', { name: '示例', gate: 'somegate', piece: 'example', time: 0.5, lines: { greet: '……' }, songs: [{
  name: '一曲「例」', hint: '踩拍按射击：拍掉身边的轻弹。', color: '#9fe8ff', hp: 16,
  voice: { low: V.strong(0.7, V.aimed('lantern', { n: 3 })), mid: V.cone('firefly', { n: 18 }), high: V.string('snow'), sustain: V.curtain('snow'), peak: V.peak(V.ring('lantern', { n: 40 })), calm: V.calm('firefly', { n: 2 }) },
}] }); // V = WB.perform.voices
```

## rules [hooks] round 6b — how a keeper bends one rule (a keeper author reads only this section + §keeper file)
C a keeper file ≤ 320 lines: `D.define(id, {…, rule, songs:[{…, rule?}]})`. `song.rule` fields override `spec.rule` (merged at define). Nothing in the core is edited for a keeper.
C every callback gets `c` = the pattern ctx (§keeper file helpers) plus the rule's hands below. State: `c.st = {…}` in `start` (plain numbers, typed arrays; nothing saved; never allocate in `step`).
A callbacks (all optional): `start(c)` once, the duel begins (spec.rule's) · `song(c, i)` movement i begins · `step(c, dt)` every step (after she moved, before strikes / bullets) · `spawn(c, e)` every enemy bullet just made (voices, rules, ring bullets `e.guard`; not twins) · `wave(c, R)` a new bell wave `R {x,y,z,r,max}` · `pulse(c, kind, r)` a 拍 pulse ('miao'|'zhun') · `loop(c, loop)` a 风环 closed (`loop {cx,cy,cz,r,count,bound,poly,n,y0,y1}`; S.inLoop(loop,x,y,z)) · `skim(c, dmg)` a skim on her landed · `skimBody(c, b)` a skim through a body · `hurt(c, dmg, src) → dmg` gate damage to her (0 = immune) · `broke(c, b, how, ringOnly)` a body or its ring broke · `cut(c, L, how)` a link broke · `clone(c, b, o)` a clone took a shot / petal · `songEnd(c, j, grade)` · `end(c, 'win'|'leave')`.
A hands: `c.hurt()` → one hit on the traveller (her i-frames) · `c.damage(dmg, src)` (src any word; through `hurt`) · `c.cancel(e, how)` pop + gone next step · `c.remap(e, kind)` · `c.twin(e, y)` → mirrored copy · `c.body(o)` → body|null · `c.unbody(b, how)` · `c.breakRing(b, how)` · `c.link(a, b, o)` → link|null · `c.unlink(L, how)` · `c.onLink(e, L, speed, dir ±1)` · `c.openSight(x,y,z,r,sec)` · `c.gust(k,x,y,z,r,vx,vy,vz)` · `c.calm(k,x,z,r)` · `c.airAt(x,y,z,out)` · `c.wakePoint(k,out)` · `c.aimAt(b|−1)`. Reading: `c.s` `c.p` (traveller) `c.boss` `c.duel` `c.air` `c.sight` `c.bodies` `c.links` `c.wake` `c.st`.
C bullet fields a rule may set (spawn hook, or opt of `c.fire`/`c.ring`/voices `opt`): `fake` · `hard` (pulse / shots pass) · `twin` · `vis` (read) · `lk/lt/ls` (via onLink) · `ob` (ring) + the behaviour fields of §rules as implemented (acc grav turn flutter delay aim orb…). Voice opt with acc/grav/turn/aim/delay/orb is not time-locked.
C events added: `ring.break:<how>` `body.break:<how>` (wave skim bomb shot life rule) `skim.body:<i>` `link.break:<how>` `fake:<n>` `clone` `bump`. Pops: `fake` (a phantom revealed) · `rule` (c.cancel default).

### 2 air — `c.air` {on, x,y,z (m/s on everything), build (wind gain ×), drift (light-bullet share, 1), gusts k<16, calms k<8}
C flight (sim.js fly) adds the air to her desired velocity (with the wind fast, against it slow); `build` scales how fast 乘风 builds; inside a calm the wind drains (cannot be ridden). Light bullets (w 0, not orbiting / on a link) drift by air·drift each step; heavy ones do not. A gust is a sphere: full inside r/2, fading to 0 at r. Any setter turns `air.on`.
```js
rule: { start(c) { c.st = { a: 0 }; }, step(c, dt) { c.st.a += dt * 0.4; const b = c.boss.pos;           // 风伯: a gust that turns
  c.gust(0, b.x, b.y, b.z, 60, Math.cos(c.st.a) * 14, 0, Math.sin(c.st.a) * 14); c.calm(0, b.x + 50, b.z, 18); } }
```
C 青女 frost: `step(c) { c.air.on = true; c.air.build = 1 / (1 + c.st.frost); }` (count snow touches in `spawn`/grazes yourself).

### 3 sight — `c.sight` {on, range m, soft m (fade width, 10), 16 holes}
C each step `e.vis` = 1 within range of the traveller, fading to 0 over `soft`; 1 inside an open hole (4 m soft rim, closes over its last 0.6 s); warnings get `w.vis` too. Hits do not care: unseen bullets still hurt. The renderer draws by vis; duelkit bots with `sight: 0.5` see only e.vis ≥ 0.5.
```js
rule: { start(c) { c.sight.on = true; c.sight.range = 40; }, wave(c, R) { c.openSight(R.x, R.y, R.z, R.max, 4); },   // 山鬼
  step(c) { const o = c.st.o; if (c.p.windOn && c.wakePoint(8, o)) c.openSight(o.x, o.y, o.z, 9, 2.5); } } // st.o = {} made in start
```

### 4 the wake — `c.wake` {x,y,z,t Float32Array(160), head, n}; `c.wakePoint(k, out)` k = 0 newest (2 m apart, 4.5 s, only while windOn)
```js
step(c, dt) { for (const e of c.s.enemy) if (e.kind === 'leaf' && c.wakePoint(6, c.st.o)) { const o = c.st.o; e.vel.x += (o.x - e.p.x) * dt; e.vel.z += (o.z - e.p.z) * dt; } } // 题叶人 (cap the work: every 3rd step)
```

### 5 links — up to 256 segments between bodies {on, a, b, r 0.6, kind (colour), tag, harm true}
C traveller within r + 1.2 of a link while windOn → it breaks (`link.break:wind`, ≤ 1 per 0.25 s, no hit); slower within r + hitR → a hit (if harm). A link dies with either body. `c.onLink(e, L, 18, 1)` slides a bullet a → b at 18 m/s, then it flies on with that velocity.
```js
start(c) { const n = []; for (let i = 0; i < 6; i++) n.push(c.body({ r: 0.4, draw: false, cover: false, bump: false, oc: -1, orb: 14, oa: i, ow: 0.2 }));  // 织女: a turning web
  for (let i = 0; i < 6; i++) c.link(n[i], n[(i + 1) % 6], { kind: 'silk' }); }
```

### 6 fakes and clones
C `e.fake`: no hit, no graze, no plough, shots pass through; a bell wave shell, a 风环 (inside), a pulse or 摇铃 removes it with pop `fake`. Drawn like its kind at ~55 % with a softer edge. Clones: bodies with `clone: true` — a homing petal / echo or a shot reaching one is spent (`clone` event, `rule.clone`). `c.aimAt(b)` makes the lock, the volleys and the homing go to body b (−1 = her): the rule decides what the traveller is aiming at.
```js
spawn(c, e) { if (!e.guard && (c.st.n++ & 1)) e.fake = true; }                                                         // 狐仙: half are phantoms
start(c) { c.st = { n: 0, cl: [0, 1, 2].map((i) => c.body({ oc: -1, orb: 16, oa: i * 2.1, ow: 0.5, r: 1.2, clone: true, cover: false, bump: false })) }; }
```

### 7 twins and damage gates
```js
spawn(c, e) { if (e.w === 1 && !e.guard) c.twin(e, c.st.water); }        // 精卫: every stone has a rising reflection (same group, keeps the beat)
hurt(c, dmg, src) { return src === 'bind' || src === 'bomb' ? dmg : 0; } // too small and fast to hit: only a loop binds her
```
C sources: `shot petal echo skim bind bomb` + your own words through `c.damage`. hurt sees the raw amount (before bind ×1.5 and resonance).

### 8 bodies — up to 64 spheres {x,y,z, vx,vy,vz, r, hp, life s, kind (colour / look), draw, cover, bump, harm, clone, wave, skim, bomb, shot, oc, ocx,ocy,ocz, orb, oa, ow, oy, ring, tag}
C motion: `oc −2` free (moves by vx,vy,vz; default) · `−1` follows her · `k ≥ 0` follows body k (made before it) · `−3` a fixed centre (ocx, ocy, ocz). Following: with `orb > 0` it orbits the centre (oa += ow·dt, height + oy), else sits on it (+ oy). vx,vy,vz are kept current.
C cover: enemy bullets entering it are stopped (spark) · bump: the traveller is pushed out and loses the wind (`bump`), or takes a hit if `harm` · breakers wave / skim / bomb / shot: 0 nothing · 1 its ring breaks · 2 the body breaks (default 2, 2, 2, 0). `shot` with hp: each shot (or homing hit when it is the target) −1 hp.
C ring {kind, n 7, gap 1, r 6, w 0.9 rad/s, y 0, back 6 s}: n hard bullets orbit the body in n + gap slots; they cannot be pulsed or ploughed and hit like any heavy bullet; the ring comes back `back` s after it breaks. A skim through a ringed body counts only from inside the ring and within ±1.5 m of its plane — through the gap. 弦月's `song.guard` is exactly this on a body that follows her (`D.gb`).
```js
step(c) { for (const e of c.s.enemy) if (e.kind === 'ice' && e.age > 1.4 && !e.dead && c.st.n < 24) {   // 青女: an ice bullet stops and stays
  c.cancel(e, 'rule'); c.st.n++; c.body({ x: e.p.x, y: e.p.y, z: e.p.z, r: 1.6, kind: 'ice', life: 12, skim: 0 }); } }  // (count down st.n in broke())
start(c) { for (let i = 0; i < 9; i++) c.body({ oc: -3, ocx: A.x, ocy: A.y + 40, ocz: A.z, orb: 50, oa: i * 0.698, ow: 0.12, r: 2.5, kind: 'ember', cover: false, bump: true, harm: true, wave: 0, skim: 2, ring: { kind: 'ember', n: 9, gap: 2, r: 7, w: 0.6 } }); } // 后羿
```

### 9 re-mapping — in `spawn`: `c.remap(e, kind)` (weight, radius, colour, ttl of that kind; motion kept)
```js
spawn(c, e) { if (e.guard) return; const full = c.st.phase > 0.5; if (full && e.w === 0) c.remap(e, 'bead'); else if (!full && e.w === 1) c.remap(e, 'snow'); } // 嫦娥
```

### 10 duet — `D.define(id, {duet: true, …})`
C hits cost no hp and nobody falls (still i-frames, wind lost, resonance drop); her hp never breaks; each movement ends graded by answered / (answered + 4·hits): ≥ 0.85 with no hit → harmony, ≥ 0.6 → break, else pass (≥ 12 answers needed). Answered = pops by miao zhun shot soak bell loop bomb guard + ploughs + grazes. `s.duel.duet.ratio[j]`. Numbers: `D.DUEL.duet*`.

## 弦月 (`src/sim/duels/xianyue.js`) — plays `WB.music.chart('xianyue')` (128 BPM, 226 s; movements 0–65 / 65–136 / 136–226 s)
D 初更「萤雪回廊」 hp 22/s: low = an aimed lantern pair on strong beats, mid = alternating firefly / snow cones with a walking gap, high = snow strings, sustain = snow curtain, peak = both cones, calm = 2 fireflies. Lesson: strike on the beat, cut tunnels with held fire.
D 三更「朱雀追月」 22/s, guard: low = telegraphed lantern line (25, hard), mid = snow ring (17, gap), high = firefly strings, peak = line + ring. Lesson: heavy and hard do not yield — dodge, skim the gap, 妙 to shatter.
D 五更「月下万灯」 24/s, columns: low = lantern rings on three elevations (66, gaps), mid = fans, high = strings, peak = ring + fan. Lesson: 铃碎 → 环收 → 花返, 和鸣.

## bot table (round 4; round 6b re-run after the port: identical — `node tests/duel.test.cjs`; full table + finals in `docs/api/beat.md`)
V 弦月's piece, normal: (a) dodge-only pass ×3, 0 hits, 17.7 dps · (b) rhythm harmony ×3 at 62 / 74 / 79 %, 0 hits, 31.9 dps (×1.85) · (c) flight 62 dps · (d) all-in 74 dps, 和鸣 ×14 · (e) masher 11 dps (×0.63) · (f) idle falls at 37 s.
V plough 0 hits at wind speed · loop:40 → 100 petal dmg · bell wave 23/24 lanterns → shards · combo shatter ×30 → loop:11 → 55 · skim through the gap 165, a lantern → hit · opening: first bullets 3.13 s, no hit in 6 s standing.
V perf: one step with 1150 bullets + 40 shots 0.39–0.51 ms (node, M-series, shared machine; 0.76–1.0 ms under load 11–25).
V round 6b port of 弦月 onto the rule interface (guard = body ring): every row of the table identical before / after (xianyue b/a ×1.79, d 77 dps, e/a ×0.64, breaks 61/73/85 %; 174 ×2.00; 3/4 ×1.64; free ×1.56; analysed ×1.87), determinism hash 4e61b125 unchanged · rule unit tests: air, sight, wake, links, fakes + clones, twins + gates, bodies + rings, re-map, duet · caps: 1150 bullets + 64 bodies + 256 links + air + sight + 40 shots median 0.57 ms.

## round 6d — encore 「循音」, the hint again, welcome, heavy births
F encore (`src/sim/encore.js`, `WB.encore`): a movement broken with ≥ `ENC.minLeft` 6 s of its section left plays the rest as an encore; the duet (嫦娥) has none. `breakSong` → `WB.encore.start(s)`; `endMovement` → `WB.encore.end(s)`; keeper movement → `WB.encore.step(s, dt)`.
F while it runs: `hurtPlayer` returns false (nothing hurts) · `airAt` null · no wind-lane entry (sim.js `tryEnterLane`) · 和鸣 held · stage bumps off.
F the ribbon: a hash-seeded star circuit `r = r0 + r1·sin(kθ+ph)`, `y = y0 + h·sin(mθ+ps)`, r 42–108 m, ±22 m, ≥ 10 m clear of terrain and solids at 15 probes (asserted ≥ 6 m), inside the leash. It is flown by a ghost traveller with `S._.fly` (the game's own flight model) `horizon` 3.5–8 s ahead of song time, sampled every 0.1 s into `E.curve` (≤ 1024). Note places are where the ghost is at each note's time.
F [score 8r] the circuit stays under `ENC.top` 90 m over the arena: the fight's own air (sim.js `airOfArena`, soft lid from 88 m) does not carry her higher; without the bound 7 of 48 test breaks laid notes at 115–135 m, and once at 498 m (弦月's arch), out of reach. Choice: 160 tries as before → 96 without asking for a free way in (she may stand under an arch) → 64 at 5 m clearance; at most 6 fitting circuits are compared; else no ribbon.
F [score 8r] the ghost looks at each of its four distances every 4th step while they are free: the break's frame costs 24 ms CPU (median of 48 breaks, machine under load) instead of 68–83.
V rides of the ribbon by `E.steer` from 12 break points per keeper (3 movements × 4 places, 30–76 m up): 108 of 108 rides all notes (before: 弦月 71 %, 风伯 94 %, 山鬼 94 %).
F notes: chart onsets of bands 1/2 with strength ≥ 0.22, ≥ ½ beat apart (the stronger of two kept), ≤ 256; judged at closest approach within 5 m: |Δt| ≤ 50 ms 妙 · ≤ 110 ms 准 · else 散. 妙/准 → `s.judge`, `bt.count`, combo, `BT.act` 2/1 (共鸣). A note passed further than 5 m is missed.
F the keeper leads `lead` = 1.5 beats (0.55–1.2 s) ahead on the ribbon, 1.5 m above it.
F end: share = got / n → `D.encS[j]`, `s.encores[gate id][j]` (best, 0.001) and `s.record.encore`. Share ≥ 0.8 mends one heart once per movement (`D.mended[j]`).
S state `s.duel.enc` {on, t0, t1, n, got, miao, zhun, san, cursor, lead, pts Float32Array xyzt ×256, curve Float32Array, bead {x,y,z}, deg} · save `encores: {<gate>: [e0,e1,e2]}` (old saves: `{}`).
S events `encore` · `enc:miao|zhun|san` (`s.duel.enc.deg` = the note's index) · `encore.full` (the heart) · `encore.end:<pct>`.
S `WB.encore.steer(s, out, lag)`: the autopilot the tests and `__wb.duelBreak(ride, keep)` use. `WB.duel.forceBreak(s)`: break the running movement now (tests, tour).
F the hint again (`hintAgain`): after `DUEL.vain` 12 s of shots turned away (< 0.34 of a shot lands) with no damage landing, the movement's `again` line (else its `hint`) is said again and `hint` is emitted. At most every `hintEvery` 20 s, never in 和鸣, never in the first `hintBars` 2 bars. Every keeper song may carry `again:` — the hint worded as the answer.
F welcome (`perform.js` `PF.welcome` 24 s): in the track's first 24 s a loud section plays at ≤ `welcomeDens` 0.7 density and without its high voice. A calm intro is untouched. This puts a still traveller's fall at 25–50 s on every chart, where loud-opening practice charts used to drop her in 13–19 s.
F heavy births (`perform.js` `sync`): a heavy bullet is pushed back along its own path until it is ≥ 9 m + 0.6 s × her speed from the traveller. Rule e (seen ≥ 0.6 s) holds by construction.
F 精卫 movement 2 「填海」: a closed 风环 makes her rest for one bar (`R.loopRest`, `st.lr`, line `still`). Straight stones come at most every 7.5 s in movement 1 and every 8 s in movement 2 (`every()`); a twin in movements 1–2 rises 2.4 m off its stone's line.
F 狐仙: a straight lantern at most every 6 s in movements 1–2.
V hashes: 弦月 before her first break: `9f85993f` (rhythm) · `7cc05856` (dodge, end of movement 1), unchanged by everything above (`tests/encore.test.cjs`). Whole-duel determinism (`tests/duel.test.cjs`): `4e61b125`, unchanged.

## round 7a — seals, hush, the train count, the hint at 4 s, the encore's way in
A `D.floor` (hp; 0 = none): `hurtBoss` and the 风环 bind never take `b.hp` below it; `D.dmg` records only the damage that landed. Reset per movement. Set by a rule each step (题叶人's seals).
A `D.hush` (song time s): `perform.js` `fire()` births nothing before it (a pending warning is dropped). Reset per movement. Set by a rule (题叶人 rests one bar after a line).
A bullets gain `e.tr` (a rule's train flag, 0) and `e.u` (a rule's use bits, 0; 嫦娥 bit 1 = answered by the wind). Pooled: `spawnAt` resets both.
A `loop.train`: in `onLoop`, the count of popped bullets that had `e.tr` (what a rule's `loop(c, L)` reads as `L.train`). The duet takes no bind damage (`D.duet`).
F the hint again: `DUEL.vainHold` 4 s — a shot turned away less than 4 s ago counts as wasted (was: 12 s of turned shots). Row (`tests/duel.test.cjs`, tradBot, first wasted answer → hint): shangui 16.7 · tiye 12.0 · huxian 12.0 · jingwei 12.0 · houyi 11.9 s · xianyue fengbo zhinu qingnu change: no wasted stretch (vain ≤ 0.4–5.5 s). Every keeper ≤ 20 s (asserted); 精卫 12 s, 山鬼 16.7 s.
F encore way in (`src/sim/encore.js`): until `ENC.coneBeats` 8 beats past the break the ghost aims within `coneYaw` 0.78 rad / `conePitch` 0.42 rad of her flight direction at the break (velocity; facing below 3 m/s) at full throttle; its turn and climb inputs scale with speed / `vFull` 49.5 m/s (0.25…1), so the ribbon never turns tighter than a full-wind turn. `wayIn` flies past the cone's end + 3 s. Horizon ≥ 17 beats (`ENC.horizon` 3.5–12 s).
V cone: 108 breaks (9 keepers × 3 movements × 4 headings, at 46 m/s): 8-beat angle ≤ 45° (before: 107 outside 50°, worst 178°); tightest ribbon radius 24.3 m vs full-wind 23.6 m (before: 108 tighter, 17.3 m). `tests/encore.test.cjs` asserts both on its 36 encores (≤ 50°, ≥ 23.1 m).
A exposed, no allocation, refreshed each encore step: `E.path` Float32Array(16 × 6) = the next 16 beat points `x y z tx ty tz` (unit tangent) · `E.pathN` how many are laid (to what the ghost has flown and the section's end) · `E.tan` {x,y,z} the bead's unit tangent · `E.yaw` her heading a lead ahead (atan2(x, z), as `p.yaw`) · `E.bank` rad (+ rolls right, ±1.1) of a coordinated turn at that speed and turn rate. (`E.n` stays the note count.)
S events `seal` · `line:<0|1|2>` · `line.answer` (题叶人) · `duet.answer:strike|wind` · `duet.dull` · `phase:full|new` (嫦娥) · `crystal` (青女; `st.last` = the body index). Sounds (`src/audio/sfx.js`, marked): `tiye.seal`, `tiye.line` (zither + flute), `duet.dull` (muffled glass); `crystal` stays heard through `st.made`; `duet.answer` / `phase` silent with a reason.
V hashes: 弦月 before her first break `9f85993f` / `7cc05856` unchanged. Whole-duel determinism `e51abb95` (6d: `4e61b125`): already `e51abb95` before the encore edit, and the same with `vainHold` off: not from a 7a rule (likely the world edits of this round); unchanged by the encore edit. g hashes moved by the encore's ribbon (a bot breaks a movement inside the 40 s): shangui `4fe39aa5` → `aae1b8fc`; tiye `ae7f2918` → `fe1efb41` (seals).
X the ribbon reshapes everything after a bot's first early break (where she leads, so where the next movement opens). Rows with thin margins moved with it; the tuned set (coneYaw 0.78, vFull 49.5, 题叶人 need 6/22/48, 青女 far 17, 后羿 draw off the wind) is the one that passed every table (found by screening 30 pairs).

## round 7b [play] — the hint by count, the lull, the tables on the ribbon
F the hint again counts vain attempts (`DUEL.vain` 3, was 12 s of vain time): a turned hit (≤ 1 per `vainGap` 1.2 s) or `vainGap` s of firing that deals nothing is one attempt; the count drops by one every `vainDecay` 4 s without a new one (each further drop waits longer). The third attempt in a row brings `song.again` (≤ every 20 s, never in 和鸣 nor the first 2 bars). State `s.duel.vain` (count), `vainT`, `vainD`.
V first vain run → hint (tradBot; 山鬼 sight 0.5): 弦月 4.2 · 风伯 2.8 · 山鬼 8.5 · 题叶人 2.4 · 织女 — (never 3 in a row) · 狐仙 2.9 · 精卫 2.4 · 青女 5.9 · 后羿 2.6 · 嫦娥 2.4 s (was 精卫 17.5, 山鬼 76 s from the first wasted shot). A lone wasted shot the traveller stops repeating is forgotten.
F state `s.duel.lull = {t0, t1}` while the music breaks; event `lull` (see beat.md §round 7b).
F `tests/duelkit.cjs`: every table bot but idle rides the ribbon in 循音 (`ribbonBot(base)`; `o.ribbon: false` = the fight alone, printed beside 青女's rows).
F `tests/duels-duelsC.test.cjs` (f): the boss is held up through the warm-up and the timing (asserted: still in the fight). The timed step includes the creatures of the place: 青女's crater has koi, and `life.js` `stepKoi` samples `W.cover` twice per koi per step (≈ 0.55 ms of the 0.68). The test prints the step with and without `WB.life.step`: 青女 0.68 / 0.07 · 后羿 0.34 / 0.12 · 嫦娥 0.26 / 0.11 ms.
F `tests/encore.test.cjs`: 弦月's pinned hashes re-pinned (f0b26f87 rhythm, f0164943 dodge; were 9f85993f / 7cc05856): the level now follows the music.
V the rule table: §teeth and carry.
