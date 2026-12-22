# WB.verbs + slot `verbs` — actual API (rules round 3, owner play · render: owner stage, round 8a)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Rules: `docs/CONTRACT.md` §explore. Source: `src/sim/verbs.js` (pure) · `src/render/verbs.js` (slot `verbs`) · HUD bubble/toasts in `src/ui/hud.js`, map tally in `src/ui/map.js`. Tests: `tests/verbs.test.cjs`, `tests/browser.test.mjs` steps 10–11.
§key: S=`WB.sim` · W=`WB.world` · s=state · p=`s.p`

## calls (S calls them; nobody else needs to)
A `init(s)` (S.create) · `restore(s, save)` · `pre(s, input, dt)` before flight (talk → `s.focusTarget`) · `step(s, input, dt)` after bells/discovery, every phase · `onLoop(s, loop)` · `onWave(s, bellId)` · `onFall(s)`.
A helpers: `tally(s, region)` → `{bells,rows,patches,courses: [done, total]}` (UI, allocates) · `ringNormal(course, i, out)` · `npcLines(npc)` · `npcHead(npc)` (head height above feet by pose) · `VB` (numbers below).

## state
A `s.lit` Set of flags (saved as `lit: []`): `<rowId>.<i>` · `<rowId>` · `<patchId>` · `<courseId>` · `lesson.<wind|loop|wave>`.
A `s.wisps` null | `{n, from (patch id), t}` · `s.course` null | `{id, i (next ring), t}` · `s.talk` null | `{npc, note, who, key (text key | null), text (note text | null), i (line, −1 = done line), t (s shown), far (true = done line called out from afar)}`.
C internal `s.vb` (prev pos, focus edge, heard npcs, open lessons, wind/low timers, shared focus target, hold time since focus release). Read-only for the HUD: `s.vb.hold`.

## rules as implemented (numbers in `WB.verbs.VB`)
C 掠 rows: lamp i lights within 7 m (3D, of `pts[i]` incl. y from `W.rowY`) at p.speed ≥ 20 m/s, any order → `lit:<row>.<i>`; all → `row:<id>` + reward. Rows skip by bbox (pad 7 m).
C 环 patches: any closed loop (explore or duel) whose volume contains `patch.pos` → bellflower: flag + `patch:<id>` + reward · wisp: `s.wisps`, `wisp:<n>`; at p.speed ≥ 20 within 9 m of `patch.to` → flag + `deliver:<id>` + reward. Fall → wisps go home.
C 径 courses: ring i threaded = this step's move crosses ring i's plane (normal along the course: pts[i−1] → pts[i+1]) inside r while `windOn`; ring 0 starts a run; wrong order never counts; wind lost → `course.lost:<id>` and reset; last ring → `course:<id>` (flag + reward on the first time; can be re-flown).
C 凝 talk (not in a duel): focus held, nearest npc head within 16 m (note within 8 m) with dot(look, to-it) > 0 → `s.focusTarget` = head, `s.talk`, `talk:<npcId>` (notes: found + `note:<id>`); the target is kept to 22 m. With no movement input she glides to 4.5 m from the face (3 m from a note) and hovers. Each new focus press → next line (wraps). Released → line lingers 7 s, ends beyond 22 m.
C lines: `npc.lines`, else text keys `npc.<who>.1…`; learnt lesson → the talk opens with `npc.<who>.done`. [ways] a talk start → `S.discover(s,'keeper',who)`. A keeper still waiting at her gate (no duel yet) talks like any npc.
C lessons open once the teacher was heard: `wind` (p.wind ≥ 0.99 for 3 s and p.low ≥ 0.6 for 2 s, each once) · `loop` (any loop) · `wave` (a rung bell rings again) → `lesson.<id>` flag, `lesson:<id>`, the nearest teacher within 90 m says the done line (`s.talk.far`).
C rewards: `charge` (+1 余音, max 3) · `note:<id>` (found, text shown 8 s, `note:<id>`).
A events: `lit:<name> row:<id> patch:<id> wisp:<n> deliver:<id> course:<id> ring:<courseId>:<i> course.lost:<id> talk:<npcId> lesson:<id>`.

## flight changes that belong to the verbs (sim.js, `S.FLY`)
C relevel: after a focus lock ends the pitch eases to level for 1.5 s (rate 3.5/s); while turning on the keys (|look| > 0.1) with windOn it eases at 2.6/s — only with no lookUp / mouseY / up input and not manualLook. A keyboard loop (W + one arrow) holds altitude: climb 6 m per half turn after a 0.3 rad pitch-up (round 2: 33 m after a lock).

## slot `verbs` (render; round 8a: cut paper, owner stage — rules above stay play's)
C source `src/render/verbs.js`; everything in the air goes through `WB.fxPaper` (`docs/api/fx.md`); on the ground one instanced mesh each: bellflowers (folded, five petals) · culms and cairns of the lit rows, program `verbs.lit`. `WB.verbsView.stats()` → `{draws, tris, cpuMs, flowers, marks, rings, sprites, glows}`.
C rings (风径) = wreaths of 14–24 pieces on a hoop of true radius `course.r`: the NEXT one vermilion petals, r pieces .34 R, turns four times faster, swells on the beat · the others gold pennants on a vermilion hoop · already flown: pale + lilac. ≥ 2 px from 300 m, fades 9 → 3.5 m from the eye.
C passed: the hoop snaps shut, its petals burst and tumble on with her speed (30 on the beat, 22 else), a star ring; the next ring opens. Between her and the next ring: a file of darts; what she drew through the rings stays as a dashed strip.
C wisps = lamp-bugs in tow · threads to a goal carry pennants · a finished row or patch: florets rise.

## HUD (DOM)
A `#talk.bubble` (speaker name in `<small>`, one line in `<span>`) placed over the head with `V.project`, fades in 0.35 s, out over the last 1.2 s of the linger · `#toasts .toast` on `lesson row patch deliver course` (≤ 3, 4.2 s) · map panel `.bigmap-head .tally`: per seen region `铃 a/b · 灯路 c/d · 花 e/f · 风径 g/h` (only kinds the region has).
A text keys: `toast.lesson toast.row toast.patch toast.deliver toast.course lesson.wind lesson.loop lesson.wave talk.note map.tally.bells map.tally.rows map.tally.patches map.tally.courses`.

## camera (`src/render/camera.js`)
C rest lift: below 3–12 m/s (unlocked) the view pitches up 0.13 rad (also on the first frame) → horizon + moon at spawn and after a fall. Talk: blends (spring 3.2) to an eye beside the line traveller → partner (side with open air), 1.3 × their distance out, faces at mid-height. Course: leans the yaw up to 0.3 rad toward the next ring within 160 m and backs off 3 m.

## verify
V `node tests/verbs.test.cjs` (8 groups; perf ≈ 0.7 µs per step with 40 rows, 42 patches, 21 courses) · duel `(j)(k)(l)` in `tests/duel.test.cjs`.
