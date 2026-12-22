# WB.sim — actual API (round 3, owner play; round 2 combat)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source: `src/sim/sim.js`. Tests: `tests/sim.test.cjs`. Contract: `docs/CONTRACT.md` §sim. Duel half: `docs/api/duel.md`.

§key: S=`WB.sim` (alias `WindSim`) · W=`WB.world` · s=state · p=`s.p`

## calls
A `S.create(mode='normal'|'easy', saved?)` → s · `S.step(s, input, dt=1/60)` (dt clamped [0, 0.05]; no-op when `s.frozen`) · `S.serialize(s)` → save.
A `S.startDuel(s, gate=W.gates[0])` (alias `S.startBoss`) · `S.songs(s)` → `[{name,hint,color,hp,time,columns}]` · `S.columns(s)` → bells with a standing column now · `S.inLoop(loop,x,y,z)` · `S.inPoly(loop,x,z)`.
A legacy aliases (kept while old callers exist): `S.spells` (songs of the first gate's keeper) · `S.inLane(s,pos)` (= inside a column now) · `S.armedBells(s)`.
A `S.laneLive(s,lane)` · `S.lanesLive(s)` · `S.lanePoint(lane,t,out?)` · tables (read-only): `S.FLY S.LANE S.EDGE S.WAKE S.BELL S.DUEL S.profiles S.bells`.
C internal: `S._` = helpers shared with `src/sim/duel.js` (emit tell pushFx graze keepGrade windGear GRADE). N use from render/UI.

## input (all optional)
A `{forward, right, up ∈ [-1,1], look, lookUp (rate), mouseX, mouseY (px), manualLook, focus, shoot, dash, bomb, strikeT}` — [beat] `strikeT` = song time of the shoot key-down (`WB.audio.songTimeOf`); the rising edge of `shoot` is the strike.

## state (read by render/UI)
A s: `mode phase('explore'|'fight'|'win') clock time(0..1, 0.5 = deep night) frozen boss gate duel enemy[] friendly[] effects[] warnings[] warning wake loops[] rings[] focusTarget visited found seen won grades events[] note noteTime way record cleared` + round 3 `lit wisps course talk` (`docs/api/verbs.md`).
A p: `pos vel yaw pitch hp inv charge(余音 0..3) graze dash dashLeft lastDir wind(0..1) windOn low(0..1) ground(y under) speed floor lock(bool) yawRate relevel(s) lane(null|{id,t,dir,s,v0,age,ox,oy})`.
A wake: `{x,y,z,t: Float32Array(160), head, n}` — i-th newest = `(head − i + 160) % 160`; t = `clock` when recorded.
A loops[]: `{t, poly: Float32Array(x0,z0,…), n, y0, y1, cx, cy, cz, r, perimeter, area, count, bound}` — kept 1.2 s (drawing).
A rings[]: `{bell, x, y, z, age, r, r0, max(70)}` — bell wave shells; r grows 45 m/s; r0 = radius last step.
A focusTarget: `null | {x,y,z}` (the keeper during a duel; outside duels the head of the npc / the note being talked to while focus is held — set by `WB.verbs.pre` before flight; shared objects).
C internal (do not read): `laneCool laneAny bellCool barrierCool grazeCool ploughCool wonGate winTime`.
C events[] grows until the consumer drains it; capped at 512.

## events
A verbs (round 3): `docs/api/verbs.md` · world: `bell:<id>` (first ring) · `bell.ring:<id>` (rings again → 铃波) · `region:<id> note:<id> lane.enter:<id> lane.exit wind.up wind.down barrier loop:<count>` (count 0 outside a duel) · duel events: `docs/api/duel.md`.

## flight (one model, explore = duel)
C look frame: forward = (sin yaw·cos pitch, sin pitch, cos yaw·cos pitch), right horizontal, up = world up × 0.8; pitch ∈ [−0.68, 0.46]; look 1.95 rad/s, lookUp 1.28, mouse 0.0042 / 0.0032 rad/px.
C focus lock (focus ∧ focusTarget ∧ ¬lane): yaw and pitch ease onto the target at 6/s (manual look still adds); movement in the keeper-facing frame: forward = horizontal toward her, right = horizontal tangent (strafe = orbit), up = world up. Talk (outside duels, no movement input): glide to 4.5 m from the face (3 m from a note), ≤ 7 m/s.
C relevel (round 3): lock ends → pitch eases to 0 for 1.5 s at 3.5/s; windOn ∧ |look| > 0.1 → eases at 2.6/s; never with lookUp / mouseY / up / manualLook (`FLY.relevelTime relevelRate turnLevel`).
C gears: focus 8.2 m/s · cruise 26 · wind 26 + wind·(20 + 8·low) · dash 51 for 0.21 s, i-frames 0.29 s, cooldown 1.1 s. Velocity eases at 9/s (focus 18, dash 23).
C 乘风: forward ≥ 0.9 ∧ ¬focus ∧ speed ≥ 20 → wind += dt/2.2 × (1 + 0.8·low) · focus ∨ forward < 0.5 ∨ speed < 16 → wind −= dt/0.6 · |yaw rate| > 2.0 rad/s → wind −= (rate − 2)·1.4·dt · otherwise held (gentle turns keep it) · graze +0.06 · hit → 0. windOn on ≥ 0.6, off < 0.45 (`wind.up`/`wind.down`). Lane keeps wind; exit sets wind 1.
C ground effect: g = max(terrain top under p, pool water (`W.cover` water > 0.3), FLOOR_Y); h = y − g; target low = clamp((4 − h)/2.5) when speed ≥ 20 ∧ ¬lane; p.low eases at 10/s.
C edge: r > RADIUS − 90 → inward push 60·k²; hard clamp at RADIUS; `barrier` ≤ 1 / 4 s. Cloud crests: within 6 m above FLOOR_Y sinking fades by (1−k)²; below FLOOR_Y + 1.5 a lift 14·depth; hard clamp at FLOOR_Y. Ceiling: 24 m zone, hard clamp at CEIL_Y.
C ground: `W.resolve(pos, 1.0)` every step; velocity into the normal removed (slide); `p.floor`.

## §slip — round what stands (`src/sim/slip.js`, orch 8s)
C gate posts, stone lanterns, shrines, huts, pagodas, posts, ice needles, salt rocks, the parasols of the seats and (slower than 24 m/s) tree trunks have no solids. `WB.slip.step(s, ox, oy, oz, dt)`, called in `step` after `W.resolve`, bends her line instead: what lies on it within 0.45 s is led past its edge a little every step; the beams of a gate lift her over or press her under, whichever is nearer; what she touches all the same she slides along; on a broad top (r > 0.6 m: shrine, hut, parasol) she stands. Heading, speed and input stay as they are.
F not on a lane, not in a duel, not while she sits. N shop counters (a row of them pushes both ways).
V `tests/slip.test.cjs`: 1590 straight flights at 3–46 m/s, none through; 24 gates × 15 flights, ≤ 1 % clip a beam; ~2 µs a step; the trunks of a new 16 m square 0.3 ms once.

## wake + loop (风环)
C record while windOn ∧ ¬lane: a point every 2 m, points older than 4.5 s expire; windOn off → wake cleared.
C closure, at each new point: walk back from the head; candidate = point older than 1.0 s within 6 m (XZ) and 12 m (Y) of the head; perimeter (XZ, + closing edge) ∈ [50, 240] m ∧ shoelace area ≥ perimeter²/40 → loop. Volume = polygon × [yMin − 8, yMax + 8]. In a duel `WB.duel.onLoop` fills count/bound. Wake restarts at the head.

## bells
C first ring: within 8.7 m → visited, charge +1, hp +1 outside a duel, note, wave, `bell:<id>`.
C ring again: visited ∧ within 8.7 m ∧ speed ≥ 30 ∧ cooldown 0 → wave + `bell.ring:<id>`; 8 s cooldown per bell; any phase.

## lanes
C enter: ¬focus ∧ ¬dash ∧ within lane.r of the path ∧ lane live ∧ lane cooldown 0 ∧ 0.8 s since any lane exit ∧ (speed > 5: heading·tangent ≥ 0.5·speed; ≤ 5: forward > 0.2 and she faces along it within 60°, a steep one also with up/down: whoever hangs beside a bell with no key held stays there). Allowed in a duel (escape route). Ride: 95 m/s eased over 0.4 s, offsets ≤ 0.6·r. Exit: far end (velocity kept, wind 1), dash, forward < −0.5.

## gates, win
C trigger: flat distance < gate.trigger ∧ |y − arena.y| < 90 ∧ explore ∧ gate ∉ won → `WB.duel.startDuel`. Leash and fall: `docs/api/duel.md`.
C win: phase 'win' for 5 s (or until beyond the leash) → explore, boss/gate/duel null. Won gates never re-trigger.

## beat (round 4)
C `WB.beat.step` runs first in every step (after the clock): s.beat, s.bt, s.judge, p.res/resT/combo/comboMax/harmony — `docs/api/beat.md`. On-beat dash (准 window): i-frames ×1.6, no cooldown, once a bar, everywhere a chart is attached (`onbeat:dash`). Bell rung on the beat in a duel: wave 70 → 91 m (`onbeat:bell`).

## discovery, clock
C region disc → `seen` + `region:<id>` once · note within 6 m → `found` + `note:<id>` + note text 8 s · `s.way` = place name.
C time += dt/720, wraps; frozen → whole step skipped.

## save (`S.serialize`)
A `{v:1, mode, bells[], notes[], regions[], gates[], grades{gateId:[grade|null ×3]}, pos:[x,y,z], yaw, pitch, time, graze, charge, hp, lit[], records{}, seen[], weaveSeq, woven[{a,b,pts:[[x,y,z]…] (0.1 m)}]}` ([ways] last three; missing → empty: round-5 saves load, tested).
A [score] `asks {keeper: [bool ×3]}` (only what was answered) · `courses {id: {rank, t}}` · `records[key].score` (docs/api/score.md).
C records (round 4): `'<track>|<keeper>|<mode>' → {grades[3] best each, combo (best), miao, zhun, san (of that run), plays, n}`; ≤ 200 kept (least recent dropped), keys ≤ 160 chars, unknown grades → null; missing → {}.
C restore: `lit` strings kept (< 120 chars, ≤ 8192; missing → empty: round-2 saves load); unknown ids dropped; grades keep only known gates and values pass|break|harmony; round-1 saves (no grades) load; pos clamped and moved out of solid ground and out of a non-won gate trigger; pitch, charge, hp clamped; phase explore.

## ways [ways] (round 6a)
A `S.WAY` {draftFeed .7, draftHold .2, weaveAt 12, weaveMin 150, weaveMax 8, weaveStep 8, weaveR 12, weaveN 600, weaveSpace 24, barrierRate .5, moonPad 10} · `S.gateReady(gate)` (no boss or `WB.duel.keepers[boss]`) · `S.openWay(s,'magpie'|'moonstair')` → true when it opened now (debug / prepared save hook; tour stops `ways-*` use it) · `S.discover(s, kind, id)` → true on first.
C gates: inside a trigger with `!gateReady` → `s.gateWait = id`, `gate.wait:<id>` once per entry, nothing starts (duel.startDuel refuses too); a lane ride or a course never triggers a gate; ready → duel + discover keeper.
C drafts: off-lane, `W.draftAt` each step → `p.draft` (id|null), `p.lift` (0..1); entry → `draft:<id>`; `desired.y += v`; lift ≥ .2 → no idle wind bleed, wind += dt/windUp × .7 × lift (a hover in a core rises ≈ 25 m in 2 s, wind .3 → .94).
C lanes: `laneLive(s, lane)`: `need` → `s.lit.has(need)`; kind woven → in `s.woven`; else both bells rung. Ride pace = `lane.speed` (95) eased toward `slow.v` round `slow.t` (鹊桥 34 m/s at the crown).
C 鹊桥: every wisteria + terraces bell rung (needs ≥ 1 wisteria bell) → lit `way.magpie`, `bridge:magpie`, `lit:way.magpie`, note `way.magpie`. 月阶: 24 bells exist and all rung → lit `way.moonstair`, `moonstair`. Over 广寒 (y > 440, within r + 10) → lit `moon.arrived`, `arrive:moon`, discover place:moon.
C 织风: at 12 rung → lit `weave.open`, `way.weave.open`. With wind on, leaving a rung bell (≤ 12 m) records a point per 8 m (ring 600, preallocated); reaching another rung bell with path ≥ 150 m → lane `weave.<seq>` (kind woven, r 8, resampled 24 m + 3 smoothing passes, clear of terrain by 3 m else a finer pass), replaces the same pair, ≤ 8 (oldest out), `W.setLanes('woven')`, `weave:<a>:<b>`, first → lit `weave.first`. Wind lost, a lane, a fight → the ride is dropped.
C barrier: `s.barrier` eases (rate .5/s) to smoothstep(rung / 24); loaded saves start at the target. Rim push unchanged.
C seen: `region` ids (old form) + `place:<islandId>` (named island under her, `W.namedIsland`), `note:<id>`, `keeper:<who>` (talk or duel), `creature:<id>` (life calls `S.discover`) → `discover:<kind>:<id>` on first; region → also `discover:region:<id>`.
V explore step with ways ≈ 4 µs (tested < 50 µs).

## feel (tests/sim.test.cjs prints them)
V standstill → windOn 1.50 s · full wind 2.4 s · turning circle at wind speed 23.5 m radius (look 1.95 rad/s, no bleed) · 22 m loop closes every 3.1 s · speed over grass at low 1: 53.9 m/s · cloud crests held at FLOOR_Y + 1.4…2 m.

## verify
V `node tests/sim.test.cjs` — 20 groups · `node tests/duel.test.cjs` — duel + bots · `node tests/run.cjs`.
