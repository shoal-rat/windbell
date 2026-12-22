# feel API — speed, impact, the rhythm HUD (drawn parts: stage, round 8a)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source of truth = code: `src/render/feel.js` · `src/render/camera.js` · `src/ui/rhythm.js` · the `[feel]` step in `src/render/post.js`.
§key: F=`WB.feel` · R=`WB.rhythm` · rush = one number 0..1 that scales every sense of speed

## WB.feel (slot `feel`, order 58; draws nothing itself: its paper goes through `WB.fxPaper`, `docs/api/fx.md`)
A `F.tick(frame)` — once per frame, idempotent (WB.camera calls it before building the view; the module's update calls it again harmlessly). Reads `frame.sim` `frame.events` `frame.q` `frame.viewProj` and settings.
A `F.rush` · `F.dash` (0..1 envelope, 60 ms in, ≈ 0.5 s out) · `F.pop` (7b: wind.up = −0.5 for 80 ms (squeeze, −1.5°) then +1; wind.down −0.25; τ 0.35 s) · `F.hold` (s of hit-stop left) · `F.harmony` (0..1).
A [7b] `F.wave` {x, y, z (strike origin = her position), t0 (view time s, `frame.time`), v (m/s, 60), n} | null — set in `tick` from `cancel:<n>`; `fx.js` tears a cancelled bullet at t0 + distance / v, capped t0 + 0.18 s · `F.streak` 0..4 (layers, falls one layer per ¼ beat after a break) · `F.swing` (s since the last strike) · `F.swingK` (its judgement).
A `F.cam` {fov (rad, sprung part: rush + harmony), rush, low, hold, cine 0..1, tremble (7b: METRES of eye shiver, ∝ rush²), kx ky kz (eye offset m), roll (rad), zoom (rad), shake, breath (rad, duel downbeat)}.
A `F.post` {on, rush (0..1, how much of the streaks: rush · setting `blur`, half in a duel), flown (m flown while the shutter is open: speed · 8 ms), her (half her height on the picture), cx cy (motion vanishing point, uv), lx ly (traveller, uv), chroma, lines (always 0 since 8a), desat, vig, ring 0..1, ringA, breath, gold, punch} — read by post.js. The table's `lines n` = the strength of the rays cut from card (`focusCuts`).
A `F.figure(f, c)` — actors hook for the traveller (cloth air ∝ rush + flutter, hat tilt, dash chest tuck; 7b the strike in her right arm: 2-frame gather −0.35 rad, sweep +0.9 by 120 ms, back by 320 ms; 准 ×0.8; 散 ×1.35 and back by 450 ms = the overshoot) · `F.fire(ev)` (inject an event, debug pages) · `F.K` live tunables · `F.stats` {streaks, ghosts, draws, ms (CPU update, EMA)} · `F.debug` {noPost, noDraw, noChroma, still} (tools only).
C rush = clamp((speed − 24) / (47 − 24)); lane → 1; dash keeps the previous value; rises at 4.5/s, settles at 1.6/s. Cruise 26 → 0.09 · full wind 46 → 0.96 · ground effect 54 → 1.
C settings: `WB.game.settings()` (fallback `WB.save.settings()`), re-read every 0.5 s: `shake` (bool or 0..1) scales tremble, kicks, roll and rumble — FOV and strips stay (speed must still be seen); `blur` 0 | 0.5 | 1 scales the streaks; `flash` scales chroma, the rays of card, bell ring, breath, desat (≥ 0.5) · `prefers-reduced-motion` → shake ×0.4, blur ×0.5, flash ×0.4.
C [7b] owners of the new effects: wave kick, san overshoot, bomb kick, eye tremble → `shake` · zhun rays, loop / encore.full ring, hit wrap (×0.6…1) → `flash` · downbeat breath → off under `calm` and reduced motion · gear squeeze / slack, vapour, arm swing → none (they ARE the speed and the hand; reduced motion keeps them).

## events → impact (drawn, never simulated; the sim and the song never pause)
| event | hold | lens | camera | rumble (strong, weak, ms) |
| --- | --- | --- | --- | --- |
| `skim:` | 80 ms (view rigid, pose frozen) | lines 1, chroma 1 | zoom −2.2°, kick along the pass, roll | 1, 0.8, 220 |
| `strike:miao` | 50 ms | lines 0.45·g, chroma 0.45 (g = 1 + 0.18·streak) | zoom −1.4°·g, arm swing | 0.45, 0.6, 70 |
| `strike:zhun` (7b) | — | lines 0.22·g (rays of its own), chroma 0.18 | zoom −0.8°·g, arm swing ×0.8 | 0.18, 0.4, 50 |
| `strike:san` (7b) | — | nothing lights | zoom +0.55° (outward), eye overshoots along the flight, arm over-swings | 0.05, 0.15, 40 |
| `cancel:<n>` (7b) | — | chroma ≤ 0.5 ∝ log n | `F.wave`; kick ∝ log(1+n) and zoom −0.25°·log on the LAST pop (r / v: 妙 150 ms, 准 100 ms) | 0.12·log+0.1, 0.25+, wave + 60 ms |
| `loop:` 环 (7b) | — | sweep ring 0.5 on the next beat (outside a duel: at once) | zoom −1.2° (τ 90 ms ≈ 3 frames) | 0.2, 0.4, 80 |
| `bomb` (7b) | — | ring 1 | zoom +2°, kick down | 0.7, 0.7, 300 |
| `enc:` 循音 (7b) | — | 妙 lines 0.3 | 妙 −0.6° · 准 −0.3° | — |
| `encore.full` (7b) | — | ring 0.8, lines 0.6 | — | 0.3, 0.5, 160 |
| `hit` | — | desat 0.5 (τ 0.35 s), no vignette (it greyed the torn white edge); a wrap of crêpe (3 strips × 5, r 0.85 m, 7.5 rad/s) circles her while `p.inv` > 0 (the torn edge of the picture: fx.js) | recoil kick + roll, zoom +1.5° | 0.9, 0.5, 260 |
| `bell` `bell.ring` | — | slow wide lens ripple from the traveller, 1.8 s | — | 0.2, 0.3, 140 |
| `harmony` | — | light breathes on each downbeat (`s.beat.down`) while `p.harmony` > 0 | FOV −2° then eases (1.6 s) | 0.4, 0.4, 200 |
| `song.end` | — | — | 0.6 s slow framing of the keeper (yaw/pitch springs ×0.3) | — |
| `dash` | — | dash blur/vignette | FOV +6° unsprung, nine strips, a cut ring, three silhouettes | 0.25, 0.5, 90 |
| `wind.up` (7b) | — | burst of strips at +80 ms | FOV −1.5° for 80 ms (squeeze), then +3° pop (τ 0.35 s) | 0.1, 0.35, 120 |
| `wind.down` (7b) | — | the strips slacken first (length ×(1 − 0.7·slack), τ 0.35 s) | FOV −0.75° then rush settles (1.6/s): the FOV last | — |
| focus let go (7b) | — | burst of strips 0.7 | — | — |
| downbeat in a duel (7b) | — | — | FOV −0.4°·`s.beat.down` (off: calm, reduced motion) | — |
C 8r `ring:<course>:<i>` (through the tissue of a hoop): hold 50 ms, on the beat 70 (N reduced motion; N twice within .7 s: a row of small rings holds once), zoom −1.7° (−2.4°), kick along her way, rays .5 on the beat, rumble .4–.6.
A 8r `F.bump(k)` k 0..1: a weight that lands (fx-moments: landing, pull-out, cloud torn open, .5 for the sheet of a ring that is not her next one): hold ≤ 60 ms · k, zoom +1.6° · k, kick down, rumble.
C hold: WB.camera returns the held view; actors skip motion and pose of the traveller; on release the lag spring absorbs the catch-up (a short whoosh forward).
C aim: impacts move the eye ≤ 0.1 m and roll ≤ 0.03 rad (centre-fixed); 7b tremble = eye shiver ≤ 0.045 m · rush² (an angle shook the whole frame: the centre moved MORE than the ring at full wind) → the aim point 60 m out moves ≤ 0.6 px at 720p.

## camera (chase, `src/render/camera.js`)
| speed m/s | rush | FOV ° | eye → traveller m |
| --- | --- | --- | --- |
| 0 (rest) | 0 | 54 | 12.5 |
| 26 cruise | 0.09 | 55.6 | ≈ 13 |
| 38 | 0.61 | 65 | 14.1 |
| 46 full wind (measured, 3.5 s of W) | 0.96 | 71.2 | 14.1 (back 11.1 + lag ≈ 2.5 + lift) |
| 51–54 ground effect | 1 | 72 | ≈ 12 (back −2.4·low, lift −1.5·low; computed) |
| release at full wind (soft settle) | 0.5 / 0.14 / 0.04 | 69.7 / 63.9 / 58.3 at +0.4 / +1.2 / +2.0 s | 12.9 → 12.5 |
| dash | — | + 6 (unsprung) | — |
C FOV = 54° + 18°·rush (sprung, ω 4.5 widening / 2.2 settling) + 7° in a lane + dash + pop + zoom + breath; clamp 30…100°. Lag = −vel · (0.035 + 0.02·rush) on ω 5 springs; look-ahead yaw ≤ 0.35 rad · 0.5 · rush toward the velocity heading; pitch follows the climb by 0.3·rush. `avoid()` (terrain + solids) runs after every offset.
C [7b] tight places: after the line-of-sight test the eye must be ≥ 2.4 m from every solid (`W.inside(eye, 2.4)`, ≤ 5 probes per frame, pull −0.15 each, floor 0.2) — the props' own lens fade (Bayer discard 0.45 → 1.5 m) covers what is left. `st.tight` 0..1 tells a tool the camera is pulled in.
C [7b] jumps: |Δpos| > 30 m + 140·dt in one frame (teleport, respawn after a fall, gate passage, a duel started from elsewhere) → the chase starts at its own pose (as `WB.view.snapCamera()`). Leaving the title ease / photo mode → the springs start at the yaw, pitch and eye that were on screen (no 0.25 rad pitch jump).
C [7b] photo: `ui.photo.roll` (rad, clamp ±0.27 = ±15°) tilts the orbit.
C [7b] 循音: while `s.duel.enc.on` the view turns toward the 3rd bead of `enc.path` (yaw at 4/s, pitch ×0.6 at 3/s, blended by a spring ω 3) and banks by 0.35·`enc.bank`.
A [7b] `WB.camera.lookAt({x, y, z} | null, weight 0…1 (default 0.7), seconds (default 1.2))` — the view turns toward the point by `weight` (spring ω 4.6 / seconds), the traveller stays centred; null lets go over the same time. For the endings (ui2: 嫦娥 and the moon).

## the lens (`post.js`, one `[feel]` step in the composite; off on `low`)
C streaks at speed (round 9; before: every pixel zoomed by 0.055 · rush, sky, far isles and she herself with it, too much): what an open shutter sees. A point z m away is drawn out by flown / z of its way from the motion vanishing point, at most 0.02 of the picture's height, · rush · edge (edge = smoothstep(0.26, 0.80, r)) · her (nothing within ≈ her own height of her). So sky, far isles, the middle and the shots ahead stay sharp. z = the nearest of three depth taps along the way; one colour tap per 1.3 px, ≤ 14 (9 on med) · chromatic fringe rides the same taps (r outward, b inward; 2 extra taps only when there is no streak) · bell ripple · desat · vignette pulse · breath.

## paper in the wind (round 8a; replaces light streaks, vapour, history lines and capsule ghosts)
C rim strips: `wisp` cut-outs (a long strip whose end is rolled into a curl), 6 / 8 / 10 / 12 (low / med / high / ultra) at full wind (8r: fewer, the wide cards of `WB.fxMoments` carry the speed); spawned 16–56 m ahead on the screen ring .66…1.08 (never the centre), they hang in the air and she flies past them; length 1.8 m + 0.085·speed, ≤ .32 of the distance.
C dash: fan of nine thin `dash` strips (2–3 m, gold in the middle) opening behind her in 150 ms, gone by 420 ms · a cut ring .6 → 3.8 m round the axis · three `figure` cards (her silhouette in one paper each) leave her at 55 ms steps, fly on with .9 of her speed, fan out left / up / right and turn away about their long side in .46 s; ≤ 7.5 % of their distance, so none fills the lens.
C rays of a hit (`focusCuts`): 14 (low 8) long wedges of white and gold card from the picture's rim toward her, redrawn at 15 Hz while `lines` > .07 (≈ 200 ms).
C after a hit: three crêpe strips circle her while `p.inv` > 0 · 3 m air cut: 8 chips and slips · near pass (`W.resolve(her, 12 m)` at 10 Hz, > 34 m/s) → `WB.audio.sfx('pass', {pan, v, d, gain})` once per 0.7 s.
C surface rush (spray, blades, leaves), shoulder ribbons and wake: `fx.js`.
A `F.stats` {streaks (strips alive), ghosts (cards alive), ms} · `F.debug.noDraw` draws no paper.

## WB.rhythm (`src/ui/rhythm.js`, DOM in `#hud`)
A `R.update(sim, {project}, hidden)` (called first thing in `WB.hud.update`) · `R.stats.ms` · `R.resize()`.
C reads `s.beat` {on, chart, ph, len, inBar, meter, pulse, down, song, free, t} · `p.res p.resT p.combo p.harmony` · `s.judge` {kind, err, t} (new when `t` changes) · `s.boss` {hp, name, id} · `WB.sim.songs(s)[song].color`.
C [7b] honest time: in a duel the ring's phase is `WB.chart.at(chart, WB.audio.time())` at draw time when the playing track carries the chart (the beat as heard: output latency + calibration are inside `A.time()`), else `s.beat.ph`. Judging uses the press's own `strikeT` (tests/feel.test.cjs: 30 = 120 fps, 60 and 174 BPM).
C [7b] downbeat: half-beat ticks gold, +1 px, alpha ∝ `s.beat.down` · a new chart section (`s.beat.sec`): the fixed circle gold and +1.2 px for one bar · streak ≥ 16: a second ring closes half a beat ahead · ≥ 32: the combo number turns from ink (`--yin`) to gold (`--jin-2`) (style.css `/* [feel] 7b */`).
C ring: 240 px canvas at the aim point (p.pos + look·60 m projected, smoothed); fixed circle r 42 px; closing ring r = 42 + 44·(1 − ph)^1.15 → meets it on the beat; half-beat ticks; downbeat = doubled ring with notches; 4 resonance pips; 和鸣 gold + breathing + bars left; early / late arc left / right of the circle.
C judgement 妙 / 准 / 散 (WAAPI, transform + opacity only), combo ≥ 3 with a pulse, fades on break; track line under the compass (title, BPM, 一二三, sections as heights, playhead, 余韵 after hp 0); title card at duel start for 2 beats. Outside duels: a faint heartbeat only. Text keys `rhythm.*` in `src/game/text.js`.

## streak layers (7b) — 妙 or 准 in a row (`p.combo`); a 散 or a hit breaks it
| layer | combo | ear (sfx strike) | eye |
| --- | --- | --- | --- |
| 1 | 3 | the strike's note one step up the pentatonic | combo number shows (ink) |
| 2 | 8 | +1 step · the octave (chime) | gold studs on her shoulder ribbons in a duel · rays ×1.36 |
| 3 | 16 | +1 step · the fifth over the octave | a second closing ring half a beat ahead |
| 4 | 32 | +1 step · fifth louder | combo in gold · rays ×1.72 |
C break (combo falls from ≥ 8): `streak.break` — two falling flute notes (a sigh), no red; layers fall one per ¼ beat.

## the ear of the hands (7b, `src/audio/sfx.js`; `docs/api/audio.md` §sfx)
C strike: `strike.tap` (noise 1.9 kHz + 320 Hz, ≤ 10 ms, −) at the event (≤ 1 frame after the press) · then the note: 妙 on the next sixteenth when ≤ 60 ms away · 准 at once, early → grace note a step below first (+50 ms), late → a step above after (+50 ms) · 散 = a dull thud of air (low-passed noise 420 → 160 Hz + 78 Hz knock), no note.
C cancel n: ≤ 7 glass notes up the pentatonic spread over the wave (150 ms 妙 / 100 ms 准), n ≥ 4 a kick (62 Hz, ∝ log n) on the last pop, n ≥ 10 the chord (two chimes) — the k-th cancel of a beat starts k steps higher; ≥ 6 per beat silent.
C voices: ≤ 32; a prio sound (or a cancel of ≥ 4) without room silences the OLDEST voices (small first, then big ones, never one started now) with a 4 ms fade — the newest is never the one dropped. Densest second (4 × [strike 妙 + cancel 20] + 12 cancels + bell + 和鸣 + payoff 200): peak −6.6 dBFS before the master compressor, 32 voices.
C wind bed: gains follow speed with τ 0.12 s up / 0.05 s down (silent < 150 ms after she stops; a drop of > 12 m/s is applied at once) · focus held → both bands ×2/3 in pitch (a fifth down) · ground effect → 13 Hz flutter on the low band (0.035·low·k) · `wind.down` = a falling breath · `wind.up` + a bright pop at +75 ms (the release) · `pass` = band-passed whisper 1.25 → 0.55 × (900 + 28·v) Hz over 0.38 s · `focus.off` = a rising rush.

## tools/strip.mjs (7b) — a strip of frames after one action
A `node tools/strip.mjs --out .tmp/agents/feel/<name>/ [--q high] [--eval "<setup>"] [--settle 40] [--keys KeyW,ShiftLeft] [--hold n] [--each "<js per frame>"] [--do "<action>"] [--at 0,1,2,4,8,16,32] [--hud] [--flow] [--print "<expr>"]` → `f<k>.png` per offset (k frames after the action's own frame, 16.7 ms each).
C one page, one GPU turn; requestAnimationFrame is wrapped: the game sees exactly 1/60 s per frame and the clock stops while a PNG is taken (the DOM HUD is in it with `--hud`). `--flow`: each drawn frame is copied (WB.game.grab, 320×180) and the mean |Δluma| to the previous frame is printed for the outer ring (r 0.55…1 of the half diagonal) and the centre (r < 0.25).

## §audit (7b) — what the player gets after each action (strips: `tools/strip.mjs`; ear: sfx.js + offline render)
C marks: a = first answer later than the action's own frame · b = one sense only · c = two actions answer alike · d = the same at the 1st and the 50th time · e = the answer hides what she must read next. "before" = round 7a as integrated; "after" = this round.
| action | eye (own frame · 50 · 150 · 500 ms) | ear (voice, delay) | rumble · setting | before | after |
| --- | --- | --- | --- | --- | --- |
| move from rest | FOV spring from f0 (ω 4.5); streaks only once speed > 24 (≈ 0.4 s) · body lean (traveller) | wind bed τ 0.25 s at 12 Hz (≈ 250 ms) → 7b τ 0.12 s | — | a | a (speed itself takes 0.4 s: the model is frozen) |
| turn hard | roll from yaw rate + bank pose (cast) | — | — | b | b (near pass now sounds when something is near) |
| climb / dive | pitch follows 0.3·rush; tuck / brake pose (cast) | — | — | b | b |
| wind up 乘风 | pop +3° at f0 (a ramp) + burst | hiss 80 ms attack | 0.1/0.35 · shake | c (alike wind down) | squeeze −1.5° f0…f4, release + burst at f5 with the bright pop (+75 ms) |
| wind down | FOV −1.5° at once | silent | — | b, c | streaks slacken first (τ 0.35), FOV −0.75° then rush 1.6/s · falling breath |
| ground effect 贴地生风 | camera low, surface streaks | none | — | b | + 13 Hz flutter on the low wind band |
| lane 风径 | +7° FOV, streaks | lane hiss + chime | — | — | — |
| dash | +6° unsprung, ghosts, air ring | whoosh (+ fifth on beat) | 0.25/0.5 · shake | — | — |
| strike 妙 | hold 50 ms, rays 0.45, zoom −1.4° at f0 | pluck + bell at once | 0.45/0.6 | d | + tap ≤ 10 ms, note on the 16th ≤ 60 ms; arm swing; rays/zoom ×(1 + 0.18·streak); note climbs, octave, fifth |
| strike 准 | chroma 0.2, zoom −0.7° | pluck | 0.15/0.4 | c (妙 lite), d | rays 0.22 of its own, no hold, arm ×0.8; grace note early / late |
| strike 散 | nothing | dry tick | — | b | view overshoots outward +0.55°, eye along the flight, arm over-swings · thud of air |
| cancel 1 / 5 / 20 | kick ∝ log n at f0, random direction | one glass ping (k-th of the beat a step up), ×√(n/3) ≤ 1.6 | ∝ log n, 60 ms | c, d (20 ≈ 1) | `F.wave` pops outward (妙 150 ms / 准 100 ms), kick + zoom on the LAST pop · run of min(n,7) notes over the wave, kick ≥ 4, chord ≥ 10 · rumble = wave + 60 ms |
| skim 掠 | hold 80 ms, rays 1, zoom −2.2°, kick | swell + thud | 1/0.8 | — | — |
| 风环 closed 环 | none from feel | harp run | — | b | lens in −1.2° (≈ 3 frames) · ring sweep on the next beat · two-note rising slide + run |
| focus 凝 held | streaks 0 (speed 8.2) | wind falls with speed | — | b | wind a fifth down; release: streak burst + rising rush |
| bomb | none from feel | boom | — | b | zoom +2°, ring, kick down · rumble 0.7 |
| being hit | desat 0.35 s, a torn white edge, recoil, zoom +1.5° | thud, music ducks | 0.9/0.5 | e (blink only) | + a wrap of wind circles her while `p.inv` > 0 (direction of the hit: not shown — X) |
| bell rung | lens ripple 1.8 s | partials on the chord | 0.2/0.3 | — | — |
| 和鸣 begins / ends | FOV −2° + gold breath / — | 4 bells + air / 3 falling | 0.4 | — | — |
| movement broken | 0.6 s slow framing (cine) | body.break + cadence | — | — | — |
| 循音 note 妙 / 准 / 散 | none from feel | motif note (+ octave 妙) / block | — | b | 妙 rays 0.3 + zoom −0.6°, 准 −0.3°; the view looks along the ribbon and banks |
| encore.full | none from feel | two notes + chime | — | b | ring 0.8, rays 0.6, rumble |
| duel won / lost (fall) | cine / snap | cadence / fall run | — | a (camera swam after the fall teleport) | the fall's jump snaps the camera to its own pose |
| streak 3·8·16·32 / break | combo number only | none | — | d | layers (§streak layers) · sigh on a break of ≥ 8 |
