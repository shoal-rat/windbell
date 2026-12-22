# shell — page, loop, input, save, HUD, map, harness (actual API)
AL v1.2. Owner: ui (round 6d; was shell). Files: `index.html` `style.css` `src/game/{input,save,game}.js` `src/ui/{kit,teach,photo,hud,rhythm,flat}.js` `tests/browser.test.mjs`. Interface language, kit, hub, HUD layout, teach, photo: `docs/api/ui.md`. map / select / journal / result / ending: atlas. `src/game/text.js` shared (keys by prefix).

## loop (`src/game/game.js`, `WB.game`)
C states: menu | playing | paused | win | done (选曲 result) — no lose state (hp 0 = a fall, `WB.duel.fall`). Settings card overlays the title or the pause card.
C step: fixed 1/60 s accumulator, ≤ 8 steps/frame (excess dropped), frame dt capped 0.25 s; no steps while `frozen` (`__wb.freeze`) or while a card holds the world (`WB.game.pauseFor`).
C draw: `view.draw(sim, ui)` every rAF; `ui = {dt, alpha (lag/STEP), focus, menu, photo, hud, events}` (one reused object); then `grab` callbacks (photo), `WB.hud.update` (not on the title), `WB.map.update`.
C view pick: `WB.view.init(canvas#view,{quality})` true → 3D. `WB.view` missing → `WB.flat` (top-down 2D, canvas#flat). init false/throw → WB.flat + `#nogl` slip linking `legacy/v0/index.html`.
C pause: Esc · `#pause` (歇) · window blur · visibility hidden · leaving pointer lock. Not in `?shot=1`. Esc order: kit card → photo → map → settings → pause ↔ game.
C events: each frame `sim.events` drained → `WB.audio.onEvent(ev, sim)`, `WB.hud.onEvent(ev, sim)`, hub listeners (`WB.game.on`), autosave triggers; then the music director + `WB.beat.slave` (docs/api/audio.md §shell).
A `WB.game` = `{on(fn), pauseFor(reason, on?), held(), photo(o|null), grab(fn), photoMode(on?)}` (ui.md §hub) + `{state(), sim(), begin(mode, saved?), mode(next), autosave(), setQuality(q), quality(), view(), gl(), settings()}`. `begin` from the title (not `?shot=1`) rolls the leaf away first (480 ms) and eases the camera in (1.6 s).

## a change of place is a page (round 8, `src/game/game.js` `pageTurn`)
F `#boot` (static HTML, there before any script) = the blank first page; when the title's world stands (`__wb.idle()`, ≤ 6 s) it turns and the isles fold up (`V.page`). In `?shot=1` and without WebGL it is removed at once.
F title → journey · journey → title · a chosen song (select → arena) · a fall (carried to a bell): `WB.ui.turn` covers, the shell moves her, `V.snapCamera()`, waits for `idle()` (2.6 s; a song 4 s; a fall 1.5 s), then opens: `V.page` at her feet; a new journey also glides the camera in from 40 m behind her. While the page lies over the picture the sim does not step (`pageHold`) and the deck stays as it is; a song starts as its page opens.
F a bell rung (`bell`, `bell.ring`) and a win send `V.page({…, ripple})` through the plants and props. Harness: none of this in shot mode.

## input (`WB.input`)
A `init({stage, stick, buttons, sim(), playing(), duel(), escape(), retry() → bool, map(), journal(), photo(), next() → bool, use(action)})` · `read()` → CONTRACT input object (shared out-object, consumes edges; `strikeMs` [audio]) · `reset()` · `configure({sens, invertY, mouse})` · `unlock()` · `focusHeld()` · `locked()` · `device()` → 'key' | 'mouse' | 'pad' | 'touch' (last used; keys beside a mouse used < 8 s ago = 'mouse') · `want(on)` once a frame: may play have the pointer? · `go(on?)` she flies ahead by herself · `hand()` → {on, x, y, fly} the mouse's stick (the mark `#steer` beside her) · `rumble(strong, weak, ms)` [feel] · `config()`.
C `playing()` = state playing AND no card holds the world.
C keys: WASD move · Space/C up/down · arrows look · Z or L shoot = the beat (in a duel J K too; a press counts while another beat key is held: `input.again`) · Shift focus · X dash · E bomb · M map · J journal (atlas) · P photo · Esc back one level.
C W twice (< 280 ms) = `go`; W or S once ends it; so do the pad, the touch stick, a talk, the end of a duel, and out in the world a page or a pause (in a duel she waits behind the page and flies on: there no click could start her again). A player on the keys alone (`hand.live` false) ends it with any key but the beat and the bell.
C mouse (setting `mouse`): one hand plays the whole game. Buttons: left = `go` on/off (held > 350 ms: while held), in a duel the beat · right = focus · wheel = dash (one a flick, to the side the hand pushes) · middle = bomb · side buttons = dash, bomb · while somebody speaks left or right turns the slip and nothing else.
C 'stick' (default): the view turns as far as the hand moves (1.7 mrad/px in flight, 2.4 hovering); in flight the hand also pushes a stick of 240 px / sens on a spring (back at 2.0 /s, 0.9 far out): |x| > 0.2 swings her on, a hand that keeps pushing (≥ 220 px/s) flies a circle, a resting one = straight on after ≤ 2 s (never an endless turn); ≤ 1.95 rad/s in all: a turn never bleeds the wind; y = pitch (−0.68 … 0.46 rad), left alone below 0.4 it levels out, in a tight turn below 0.62 (or a circle would not close). In a lane x y = her place in the tube, the stream leads her view. 'look': plain mouse look everywhere. 'drag': as before round 9: hold left and drag, right button = the beat, no wheel, no middle button, the pointer is never caught.
C under focus in a duel the hand moves HER (12 mm/px, at most her focus speed); `go` waits until the button is let go. A duel begun with the mouse and no W A S D held starts with `go` on.
C the hand has the view from 24 px of movement on; arrow keys, pad stick or a finger take it back (a `mousedown` after a tap is no mouse: `pointerType` of the last pointerdown decides): then all is as the keys alone have it (she levels in turns, `manualLook` false).
C the pointer: caught while `want(true)` and the last device is a mouse, or by a click on the picture; let go by every card, map, page turn, offer slip; Esc or a lost window = pause; a refusal within 3 s of Esc is asked again once. Without a lock the same movements over the picture steer.
C touch: `#stick` analog; drag on empty canvas = look (×1.25); buttons 升 降 射 慢 (hold) 闪 铃 (tap); top 图 记 影 歇.
C gamepad (standard): L stick move · R stick look · A up · B down · RT/RB shoot · LT/LB focus · X dash · Y bomb · Start pause · Back map.
C actions passed to `use()` (→ `WB.hud.used` → `WB.teach.done`): move updown look shoot focus dash bomb map (pad actions too).

## save (`WB.save`)
A `'windbell.save.v1'` = `{v:1, mode, sim:S.serialize(state), explored:<base64 bit-packed 96×96>, stamp:ms}`.
A `'windbell.settings.v1'` = `{quality:null|tier, sound, sens 0.2..3, invertY, mouse 'stick'|'look'|'drag', blur 0|0.5|1}` (an old `pointerLock: true` reads as mouse 'look') + [audio] `master music sfx latency timeLock shake flash` (sound defaults on; nothing sounds before a gesture) + [ui] `calm` (reduce motion → `body.calm`) `textSize` ('' | 'big' → `body.big-text`) `taught` (teaching moments done, ≤ 48 ids).
A `canSave()` · `snapshot(state)` → `{mode, sim}`|null · `write(snap, bits)` · `load()` → `{mode, sim, explored, stamp}`|null · `has()` · `clear()` · `settings()` · `saveSettings(o)` · `pack(bits)` · `unpack(str,n)`.
C autosave: on bell/note/region/win events, on pause, on back-to-title, every 30 s while playing. Fight → writes the pre-fight snapshot (taken every 2 s while exploring), with bells/notes/regions found mid-fight merged in. lose → no write. `?shot=1` → never writes.
C load: bad JSON, wrong `v`, missing fields → null (no 继续旅程). `S.create(mode, sim)` throwing → warn + fresh start.
C quality: `?q=` > saved setting > `low` on touch / `high` otherwise. `?q=` is not persisted.

## audio (`WB.audio`) — [audio] moved: `docs/api/audio.md` (engine + clock, sfx, library, 选曲, settings, the per-frame director). `src/game/audio.js` is gone.

## hud (`WB.hud`, `src/ui/hud.js`) — layout and behaviour: `docs/api/ui.md` §screen
A `init()` · `update(sim, {project, camera, frame, clock})` (also runs `WB.rhythm.update` and `WB.teach.update`) · `onEvent(ev, sim)` · `used(action)` · `reset()` · `regionCard(name, sealText?)` · `layout()` (on resize) · `stats {ms, peak}` · `meterAdd(ms)`.
C events shown: `region:<id>` → vertical title · `bell:<id>` → the count flashes under the moon window · `discover:creature:<kind>` → `life.seen.<kind>` slip · `discover:place:<id>` → place name slip · `weave` · `kun.ride` · `lesson` `row` `patch` `deliver` `course` slips. `sim.note` → `#notice` slip (unless `WB.teach.owns` it).
C ids the browser test reads: `#hp[aria-label]` + `i.bell` · `#alt` · `#bellcounter` · `#bossbar` `.track[aria-valuenow]` `#spell` `.grades i` `.songtime[aria-valuenow]` · `#notice` · `#talk small/span` · `#teach [data-teach]` · `#photorow`.

## map (`WB.map`)
A `GRID` 96 · `explored` Uint8Array · `reveal(x,z,r=260)` · `isExplored(x,z)` · `setExplored(bits|null)` · `init({mini, big, bigCanvas, close, miniClick})` · `toggle(force?)` · `isOpen()` · `update(sim, frame)` · `drawWorld(ctx, sim, cx, cz, pxPerM, ox, oy, {labels, fog, mini, islandNames})` · `islandImage(isl)`.
C islands rasterised once each (≈1 m/px, AA rim, moon-side slope light, `W.cover` tints) → offscreen canvas cache.
C fog: explored grid → bilinear ×4 + smoothstep canvas, rebuilt ≤ 2.5×/s when dirty. Regions named once `sim.seen` has them (or their centre is explored); island names once explored; unrung bells hidden under fog; rung bells teal; live lanes (both bells rung) as teal curves.
C full map: M / minimap click / 地图 button (touch); wheel or pinch zoom, drag pan; does not pause.

## debug (`window.__wb`)
A `ready` · `sim()` · `state()` · `start(mode)` (no title animation) · `tp(x,y,z,yaw?,pitch?)` (zeroes vel, clears lane, reveals fog) · `time(t)` · `quality(q?)` · `freeze(bool)` (no sim steps; sets `sim.frozen`) · `hud(bool)` · `idle()` · `frames(n)` · `stats()` · `map(open?)` · `photo(o|null)` (orbit camera) · `audio()` · `select(o)` · `game`.
A [hooks] `duel(id, song?, {at?})` → `{keeper, song, gate}` | null — starts keeper `id`'s defined duel from anywhere: ends any duel, un-wins her gate, teleports 30 m over and 25 m south of her arena facing her, `S.startDuel`, then `WB.duel.selectSong` to movement `song` (0…2) and, with `at`, steps that many seconds now (held safe, works while frozen). For shots and tests: tour stops `duel-<id>-<n>` use it (`tools/tour.json` `duel-xianyue-1`).
A params: `?shot=1` (start exploring, HUD/header hidden, no autosave/pause) · `?q=tier` · `?debug=1` (stats overlay) · `?seed` reserved.

## harness
A `node tools/tour.mjs [--only a,b] [--out dir] [--q tier] [--w --h] [--page]` → `.tmp/shots/tour/<name>.png`, exit 1 on page errors. `--init` regenerates `tools/tour.json` from W (spawn, home isles from 60 m S / 25 m up, each gate, overview).
A `python3 tools/bundle.py [out]` → `Windbell_Play.html` (style + manifest(data-manual) + every manifest script inlined in order).
A `python3 tools/site.py <site root>` → `<site root>/windbell/index.html` = the bundle + title, link-picture tags, the site's visit counter (run bundle.py first).
A `node tests/browser.test.mjs [--bundle|--page f]` — desktop (title, easy seal, teaching slip, flight, map, duel HUD, pause, fall, talk, row, autosave, reload, photo mode + PNG, settings, keyboard-only path) + music + mobile (touch rings, phone width); shots `.tmp/shots/test/`.
A tour stops `ui-explore` `ui-region` `ui-duel` `ui-phone` `ui-phone-land` show the HUD (`__wb.hud(true)`, switched off again by the tour's per-stop blur).
A `__wb.page('menu'|'paused'|'settings', tab?)` puts a page of the interface on screen over the running world (tab = look | sound | ctl), `__wb.page('')` back to play; stops `ui-title` `ui-title-phone` `ui-title-land` `ui-pause` `ui-settings` use it. `tour.mjs --lang en` = the English pages (`?lang=en`, nothing saved).

## [ui2] round 7b — save never lost quietly (checked by `tests/save.test.cjs`)
A `WB.save` + `peek()` (read without side effects) · `exportText()` · `importText(str)` → true | 'json' | 'shape' · `issue` ('backup' | 'migrated' | 'othertab') · `backup` · `otherTab` · `tab`. Unreadable save → copied to `windbell.save.backup` first; older / v-less → migrated, old kept as backup; another tab writing (storage event) → this tab stops writing (`write` → false) and says so once.
C settings 行记文件: 导出 (`windbell-YYYYMMDD.json`, not under `nodl=1`) · 导入 (file → importText → begin from it) · 语言 (`#set-lang`).
A `WB_ONLY=desktop|music|mobile|ui2 node tests/browser.test.mjs` runs one part. ui2 part: teaching record order + leaving, hint slip, door import (WAV + broken file → sentences), pad ↓ / B through the door with a stubbed `navigator.getGamepads`.

## [bugs] round 8s — nothing that fails stops the game
C a fault in a frame, a step, the hud, an event listener: said once in the console (`stumble`), the next frame comes; a keeper's rule that fails 30 steps in a row → she is let go (`WB.duel.retreat`).
C a card that does not open N hold her: the card after a duel → she flies on (`cardOr`) · a leaf of the journal → the book opens without it · the last scroll (`ending.js`) → the world is free again.
C 起飞 over a kept journey asks twice (9 s); the old one goes to the backup slot (`WB.save.setAside`). The title's line says what happened to the save (backup | migrated | full); a store that takes nothing is said once, the journey stays exportable.
C import = journey + settings + journal; its answer stands under the buttons (`#set-said`). A song that cannot play: only sentences written for her (`e.said`), else `lib.err.load`; N the browser's own words.
A `node tools/monkey.mjs [--seed n] [--seconds 120] [--q tier] [--phone|--land] [--lang en] [--mix] [--tame] [--page f]` = somebody who presses anything while the window, the tab, the store, the sound and the graphics misbehave round her; exit 1 + picture + the last 12 actions at a fault (error, number, camera, width, frames, held, empty screen, words).
V `tests/save.test.cjs` `quest.test.cjs` `slip.test.cjs` ([bugs] blocks) · monkey seeds in `.tmp/agents/bugs/PROGRESS.md`.
