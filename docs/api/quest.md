# WB.quest — the journey: main line, errands, the red thread, papers, the fair [AL v1.2]
C why + story: `docs/JOURNEY.md` (read first) · text: `src/game/text-quest.js` (story lines: N rewrite their meaning; add in the same voice, zh + en).
C halves: simulation `src/sim/quest.js` (pure, deterministic, DOM-free; in the manifest after `encore.js`) · screen `src/ui/quest.js` (WB.questUi) · picture: the arts files that read `s.quest` · song: `docs/api/score.md`.
F names and shapes below are used by six modules: add fields freely, never rename.

## data
A ACTS = [{id, stations[]}] in story order: wedge [home] · west [pillars, ridge] · south [maple, wisteria] · east [lanterns, terraces, mirror] · north [frost, vista, moon] · coda [fair]
A STATION(id) → {id, act, gate|null, who|null, steps: STEP[]} · STEPS = all in order · STEP[id] = {id: 'pillars.bells', act, station, kind, text: 'quest.<id>', tag: 'quest.<id>.s', aside?: {npc, text, done(s)|null}, done(s), count?(s) → [n, of], target(s, out)}
A asides: at home the mentor by each bell · in every region's .bells step the one thing only that place has (its wind path, lamp row, rising air), aside.done(s) = she has been there · in every region's .gate step the keeper herself (where she stands; done = they have met) · moon.gate: the hare and the woodcutter.
A steps: home.rise .bamboo .tower .pond .gate · <region>.go .bells .gate (vista: .bells = its one bell) · terraces.go .bells .talk (no duel) · moon.stair .climb .gate · fair.go .tree · after the main line (station 'free'): free.carry free.errand free.course free.asks free.
A kinds: go · bells · duel · talk · stair (the unrung bells of the world) · climb · free.
M done(s) is READ from the world (visited, won, lit, seen): any order works, an old save opens at its right step. What the world does not know is a flag.
F <region>.go is done when she was in the region (seen), rang one of its bells or won its gate.
F a station is PASSED when its last step (duel or talk) is done: bells left behind do not hold the story up, moon.stair asks for them; quest.station:<id> comes only when all its steps are done.
A ERRANDS = [{id, from, to (id | id[]), rule 'free'|'wind'|'own'|'calm'|'high'|'find', need(s), gift, giver, takers[], ask[], ok[], at?}]: rope leaf twig thread frost pearl card drug flower arrow.
A PAPERS = [{id, name: 'paper.<id>', src 'own'|'errand:<id>'|'asks:<keeper>'|'end', c: [cape, trim, accent] each [L, C, h], motif, trail: [a, b] each [L, C, h]}] 22: own + 10 errands + 10 keepers + all. motif: bell check leaf twig line snow wave card hare flower arrow lamp wind vine letter cloud fire sea six sun moon winds.
A FLOWERS: the n-th bell rung = flower n (1–24), whatever the bell: `flower.<n>`, `flower.<n>.d`; s.quest.flowers = [bellId] in the order rung.

## state — s.quest (init in S.create, saved under `quest`)
A {flags: Set, err: {id: 1 taken | 2 delivered}, got: {card: [npcId], pearl?: 1}, carry: {id, k 1…0, t, warn, rule, rest}|null, pin: {kind, id}|null, flowers[], papers: Set, wear, step, act, scene: SCENE|null, thread: s left, quiet: s since the last progress}
C carry.rule = the rule NOW (pearl: find → free once found); several things can be carried, `carry` = the delicate one, else the latest (q.hand = all).
C a talk goes on by itself from one matter to the next (last words → what she waited for → what she asks); between two scenes there is no pause.
A SCENE = {who|null, npc|null, keys[], args|null, i, t, hold, kind 'start'|'win'|'ask'|'ok'|'end'} — who null = the teller (start, end). args go with EVERY key. A line stands hold = 2.2 s + 0.09 s per zh / 0.042 s per en character [first15] and never less than 1.1 s + 6 zh characters or 3 en words a second, or until next(s). The simulation never turns a line on 凝: the shell calls next() on the press.
C flags: start rise told.<gate> act.<id> end.<act> new.<errand> ask.<errand> terraces.talk fair.on fair.go fair.tree fair.over card.back · in s.lit: way.fair (the road 归途 is open).
A save shape = {flags, err, got, carry: [id, k]|null, pin, flowers, papers, wear}. A game closed before a keeper's last words hears them after loading; a save without `quest` opens in silence, nothing is announced twice. The opening waits while a song from the title is played first.

## functions
A init(s, fresh) restore(s, d) save(s) step(s, input, dt) onEvent(s, ev) — called by sim.js only.
A current(s) → STEP: the fair while it is on → inside a region (≥ 1.2 s, not riding a lane) that has an unfinished step: that one → else the first unfinished station in story order → free roam. null in a duel.
A target(s, out={}) → {x y z (the thing) · vx vy vz (where to fly NOW: the thing, or an open point beside a rock, up a wall, along the moon stair, onto the road home) · kind 'place'|'bell'|'gate'|'npc'|'course'|'glint' · id · name · r}|null: the pin, else the step. second(s, out) → where the carried thing wants to go.
A pin(s, {kind 'gate'|'bell'|'npc'|'place'|'course'|'errand', id}|null) → bool; it comes undone on arrival, a gate when won, an errand when delivered, or on arrival at a giver who cannot give it now (hands full, the evening of the fair); a person's pin follows them to the fair and home again · thread(s) 8 s · next(s) · take(s, id) drop(s, id) give(s, id, npcId)
A available(s) → [errand ids her giver would give now] (one delicate thing at a time: with full hands a giver says `errand.full`; [] while the fair is on: there everybody has only a line of their own) · linesFor(s, npc) → {kind 'ask'|'ok'|'after', keys, args?, errand?, flag?}|null (a question, changes nothing) · talk(s, npc, again?) from verbs.js · telling(s, npc) = her story runs now.
C free roam (current after the main line): what she carries → a word still to be carried (it counts a quarter of its distance) → the nearest wind path not flown → a keeper with open requests (×1.5) → 'free'.
A refer(s, fromStation) → [key, args|null]|null: `to.<station>`, `to.bells` with the count, `to.moon`. progress(s) → {act, station, steps [n, of], errands [n, 10], acts [{id, done, of}]} · wear(s, paperId) · passed(s, stationId)
A present(s, npc) → bool: is this person here now (actors, 凝, marks ask it) · fairOn(s) · lamps(s) 0–10 (lamps of the tree) · glint(s) → {x y z}|null (the pendant in the water, while it is looked for)
A near(s, npc, cos?) → a weight for verbs.js: among several people within reach a press of 凝 takes the smallest distance² × weight: ×0.12 the one of the pin, ×0.3 whoever has something to say, up to ×4 whoever she does not look at. Every new press looks again.
A refuse(s, lane) (sim.js, before a lane takes her) · clear(ax…bz, stop) · approaches(key, x, y, z, n?) → {a: points, done} (n directions a call: the search is spread over ≈ 6 frames, a hall or cave ≈ 48)
A skipTo(s, 'maple' | 'moon.gate' | 'fair' | 'none') — pictures and tests: everything before that station or step is done, in silence ('none' = everything) · stage(s, id) → back(): the same on borrowed sets, until back() is called (tour stops quest-start win letter glint road fair).

## people that come and go (npc entries with `quest: 1`, registered by quest.js at load)
A home.xianyue (W.watch): under her gate, only after her duel · fair.<who> ×14 (W.lanterns.fair.seats; `hers` = the free stool): only while the fair is on; the same fourteen are then away from home.
A n.quest entries are drawn only while present() says so; whoever COUNTS people skips them.

## the road home
A W lane `fairway` (kind 'road', need `way.fair`, regions/lanterns.js): 广寒 → over the vista → low and slow past the first torii → the square with the lantern tree; 38 s; open for good once 嫦娥 is won.

## the fair
C opens after 嫦娥's last words (fair.on) · fair.go = within 30 m of the tree · fair.tree = 6 s within 17 m, or a word with three of them → scene 'end' (fair.lamps with the count, fair.end), paper `all` · fair.over = she is > 220 m away: everybody goes home, free roam begins.
C it is an evening: while the fair is on the night stands still at 0.10 and a day runs on to dusk (0.86) in ≈ 30 s; a sky fixed in the settings stays; afterwards morning comes by itself.

## rules of carrying (k 1 → 0; at 0 it goes home: errand.lost; paused in duels, talks, scenes)
F wind: 4 s of grace, then falls in 5 s without 乘风 (a lane counts as wind), returns in 1.5 s · high: falls in 14 s below y 110, returns in 6 s above · calm: a dash or a knock > 9 m/s costs 0.55; after a shock 1 s of rest, then +0.1/s: two shocks within ≈ 2 s and it is gone · own: no lane takes her (moon stair excepted), errand.nolane says so, at most every 7 s · find: within 6 m of the glint, then free · free: nothing.
F errand.warn at k < 0.35 (calm: < 0.55), once per fall. Asked a second time she only repeats how it wants to be flown.
C arrow = main line: given in 后羿's win scene, received in 嫦娥's. card: three places in any order, then a word of thanks from the fox.

## events (every one has a sound or a reason in sfx.js SILENT)
A quest:<step> · quest.station:<id> · quest.act.end:<id> · errand.new:<id> · quest.act:<id> · quest.next:<step> — in this order, held back until nobody speaks and no duel runs.
A at once: flower:<n> · quest.scene:<who|-> · quest.line · quest.scene.end · errand.take|warn|lost|found|done:<id> · errand.nolane · paper.new:<id> · paper.wear:<id> · thread.on · thread.off · quest.pin:<id|->
C asks.done:<keeper> (score) → her paper.

## hooks outside this file, each marked [quest]
A sim.js: create, restore, serialize, emit → onEvent, tryEnterLane → refuse, gate trigger → g.floor (set here for a keeper who stands under her own arena, 山鬼 题叶人: below it one talks to her, above it the duel begins), a hit → s.quest.bump, end of step · verbs.js: present, telling, talk (start of a talk and every turn of it) · arts.js: EARN.errand 1 · mirror.js: W.MIRROR.pendant · lanterns.js: the road home · sfx.js: routes and SILENT.

## guidance on screen (WB.questUi; the settings value `guide` = 'always' | 'need' (default) | 'off')
M one small tag top-left: act seal · tag text · count · distance; it opens to the full sentence (+ aside) for 6 s when the step changes, on T, and when she comes back to the game; an errand carried = a second small tag with its rule and condition.
M red knot on the compass for the target, a paler one for the errand; the map marks the station order and the pinned thing; a click or the confirm button on a map mark pins it.
M 'need': after 75 s without progress while the distance does not shrink the thread shows once by itself (quiet resets).
M one voice at a time: scene, act sheet, place name, toast, sentence, lesson take turns (docs/api/ui.md, order); errand, flower and paper slips are never dropped; several flowers that had to wait are one slip (`flower.some`).
M act card at quest.act:<id>: a sheet folds open over the lower third for 4.5 s, never two at once with the region title, skippable, off in photo mode and duels.
M scenes: a slip with the speaker's portrait, name, one line; Enter / focus key / tap = next.

## in the world (pictures)
M the thread: a thin red paper ribbon from her wrist toward vx vy vz (≤ 400 m drawn, points the way beyond), a folded swallow 25–40 m ahead at her pace; 8 s; paper only.
M a folded letter (方胜) over the head of whoever is in available(s) (≤ 120 m); what she carries hangs from her staff and shows its condition.
M a bell rung for the first time throws its flower, once.

## tests
V `node tests/quest.test.cjs` — plan, any order, scenes, every errand taken / lost / delivered, pins, fair, free roam, save, texts in both languages, cost.
V `node tests/journey.test.cjs [line|clumsy|errands|social|storm] [-v]` — the bot that only follows target(s): always a goal, no hang, first duel ≤ 6 min, longest flight ≤ 70 s; clumsy: the same by somebody who flies badly (±20°, slow eyes, stops every 18 s): 11:24, no hang; ten errands one by one; the same journey with every word that lies on the way; storm: five journeys of 90 things in a random (fixed) order with saves, losses and pins: always a next step, nothing told twice, nothing left open.
