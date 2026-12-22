# WB.touch — the world answers the traveller (round 8r, owner touch)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source: `src/sim/touch.js` (rules, pure) · `src/render/touch.js` (pictures, `WB.touch3d`) · `src/game/text-touch.js` · voices `touch.*` `friend` in `src/audio/sfx.js` · the friendly half of `src/sim/life.js`.

§key: T=`WB.touch` · T3=`WB.touch3d` · Q=`s.touch` · K=`T.K` (all numbers) · W=`WB.world`

C idea: THE WORLD IS AN INSTRUMENT OF PAPER. What is touched answers in the scale and on the grid of the music that plays. No key of its own (flying, the strike 拍, standing still, "down" held on the ground), no prompt, no points; nothing blocks, slows or grabs her. Silent in duels, lanes, courses, encores, talks (`T.busy(s)`).

## calls
A `T.init(s)` in S.create · `T.step(s, inp, dt)` in S.step after flight and verbs, before the animals · `T.save(s)` `T.restore(s, d)` (key `touch` of the save; old saves load) · `T.index()` the hanging things of the world, built once ({n, x, y, z, kind, g, groups, cell, gates}) · `T.seats()` eleven {id, x, y, z, yaw, pitch} · `T.trustOf(s)` 0..1 · `T.friend(s, kind)` (called by WB.life) · `T.debug`.
F deterministic: clock + p + W queries. Q never holds a function; Sets `friends told seats` + list `left` are saved.

## what answers
| rule | when | event | state |
|---|---|---|---|
| lamp | her way of this step within K.lampR (stone 2.4, ice 2.3) × gust, > 4 m/s; same lamp after 1.5 s | `touch.lamp: ice: stone:<degree>` | `lamps` (8 × 8: xyz clock dxz strength kind), `run` |
| street | 8 in a row, gaps < 1.2 s | `touch.street:<n>` | `street` |
| clap | the strike outside duels; 14 m, on the beat 22 m, mashed 7 m | `touch.clap:0·1·2`, `touch.glow:<lamps in it>` | `clap` |
| crown | she flies into or past a crown, > 5 m/s, 3 s a tree | `touch.tree:<kind>` (winter: snow) | `crown` |
| flower | under a low pass; a phrase of 6 notes, then 6 s rest | `touch.flower:<degree>` | `bloom` |
| floor | below K.floorH 3.4 m × gust; a low pass answers from 15 m/s, a roof or ditch between (< 2.5 s) does not start a new one; a print for every step of her legs (1.1 m), a sound for every other one; into water below 1.3 m = `land:water` | `touch.pass: land: step:<kind>` | `floor pass land walk prints` |
| gate | through a torii or gate | `touch.gate:<degree>` | `gate` |
| trust | stands, sits 0 → 1 in 12 / 8 s, a slow walk to 0.55, fast = gone | `friend:<kind>` once a kind | `trust hat friends` |
| rest | `down` 0.45 s on the ground | `touch.sit` `touch.rise` | `rest {on k t x y z yaw seat side}` |
| fold | 4 s of sitting | `touch.fold:<thing>` | `left[]` ≤ 24 |
| again | she comes back within 7 m | `touch.left:<thing>`, a clap: `touch.moved:` | |
| seat | sits within 2.4 m of a cushion; told once (`touch.first.seat`) when she stands or hovers slowly within 5 m of one | `seat:<region>` once | `seats` |
C gust = 1 → 1.7 from 14 to 45 m/s: the draught of her flight reaches further the faster she is (lamps, crowns, flowers, the ground).
F seats: where the sentence of the place is TRUE from the eye that looks past her (restView: 4.6 m behind, past her right shoulder) · beside the photo stops of the place, never in their picture · flat (≤ 0.3 m under the cushion), dry (but the mirror) · no rock, bush or trunk on it, before her or where the eye goes · the ground behind her does not rise (else the eye is lifted and her feet leave a tall screen). The last three rules are a test; the first two are looked at: `lanterns` sees the whole lamp tree, `moon` ≈ 100 isles of all ten regions, `home` the pond between two willows, `ridge` two leaning pines, `frost` the whole bridge.
C a run is ONE answer (`Q.answers`), its notes follow `T.contour(k, sgn)`: a scale that turns on itself, up one way along the street, down the other.
C thing by place and hour: night lamp · water boat · 浮灯集 cat · snow hare · under a crown slip · grass wheel · else crane; one of a kind within 14 m → the next of the list.
C the day runs K.day = 90 s while she sits (not when `S.heldTime` holds the hour); up again → full wind at the next take-off. A journey (she is put > 3.6 m away) ends the sitting.
C rest.side = from which shoulder the eye looks (camera.js `restView`): 1 left, −1 right (always under a parasol: it stands at her left). The fox takes the other side: nothing stands between her and the eye.
C butterfly on the hat, fireflies: only where it is green and warm (not 霜钟, not the moon).

## animals (life.js [touch])
C TR = trust at the start of the step. > 0.55: nothing flees her; of every kind ONE family comes, the nearest on that island (`taken`), the others look (`comeTo`): fox 1.6 m at her open side, sits (told only then), cubs beyond it · deer to 3.1 m before her, heads low · hare round her · squirrel by starts · cat (≤ 40 m) down from its place, round her legs, sits, goes home · finches land before her · egrets wade over · koi and frogs stay, koi gather · paper cranes circle. > 0.6 those that fled stop and return. A fast move: 6 s of grace for the ones beside her, then the old rules.
C a clap: finches in the ring go up, beasts look up.

## pictures (T3)
A `T3.lampUniforms(P)` for `PROP_VS` (`uTouch[20]`, `uTouchOn` 0 = no cost) · `T3.demo(kind, o)` dev holds: run lamps clap crown pass things off (run lets a frozen page step) · `T3.stats()` · `T3.BUILD` meshes of the things · `T3.hatTop`.
C all loose pieces through WB.fxPaper (the ring of a landing is fx-moments.js: here only the leaves, snow, sand that lie there); the ring of a clap = tabs cut into the ground that stand up and lie down (pen); prints one instanced draw (mul), 40 s, wet 9 s; the seven things + the seat one instanced draw a kind, shadow < 34 m, ≤ 2 lights by night. All of it stands on the drawn sheet (`WB.ground.lift`).
C in other files, marked [touch]: props.js pendulum branch (a brushed lamp turns about its hook, flares) · flora.js + litter.js `wbTrail` = `wbTrail0` + the ring of a clap (`uClap`), a shiver of the crown she brushed (`uShake`), both set by `T3.clapUniforms` · water.js: a clap = three rings on the water · journal.js `seatRow`: 坐过的地方 at the end of the slips · camera.js `restView` · traveller.js pose `rest`.
C body class `tch-rest` while she sits: the interface fades (style.css).
F low tier: no prints, 45 % of the pieces, ring of thirds.

## sound
C `slot(now)` in sfx.js: the next free sixteenth of the music (83–200 ms), one note a place, else left out → never more than 12 notes/s, never smeared. On a beat a lamp takes the nearest chord tone and a small chime.
C rest: amb −4 dB, the air forward, a cricket by night, a bird by day (`resting` in windUpdate).

V `node tests/touch.test.cjs` · stops `touch-lamps touch-clap touch-crown touch-leafpass touch-snow touch-fox touch-rest touch-boat touch-things touch-night` · `WB_ONLY=touch node tests/browser.test.mjs`.
