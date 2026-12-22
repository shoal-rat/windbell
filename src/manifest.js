/* Single source of truth for script load order. Read by: every HTML page (this file loads the rest),
   Node tests (tests/load.cjs loads the `pure` group) and tools/bundle.py (inlines everything).
   Add a file = add one line in its group. Order inside a group is load order. */
(function (root) {
'use strict';
const files = {
  // pure: no DOM, no WebGL. Deterministic. Also loaded by Node.
  pure: [
    'src/core/math.js',
    'src/gl/colour.js', // [paper] the colour script of the world (pure)
    'src/core/pace.js', // [orch] WB.pace: the governor of the render resolution
    'src/core/dsp.js',
    'src/game/text.js',
    'src/game/text-en.js',
    'src/game/text-arts.js', // [arts] both languages
    'src/game/text-quest.js', // [quest] the journey: story lines, steps, errands, flowers, papers, both languages
    'src/game/text-guide.js', // [guide] the tag, the pages 路 and 衣, the thread on the map, 谢幕, both languages
    'src/game/text-door.js', // [door] ranks, tiers, the review, the day's song: both languages
    'src/game/text-score.js', // [score] the keepers' requests, 弦月's call and answer, wind paths: both languages
    'src/game/text-touch.js', // [touch] both languages
    'src/game/text-mouse.js', // [orch] 9 the mouse, the streaks at speed, both languages
    // [ui2] English lines (settings → language)
    'src/world/core.js',
    'src/world/fold.js', // [paper] the ground as a folded sheet (crease lattice)
    'src/world/cast.js',
    'src/world/regions/home.js',
    'src/world/regions/atlas.js',
    'src/world/regions/pillars.js',
    'src/world/regions/ridge.js',
    'src/world/regions/maple.js',
    'src/world/regions/wisteria.js', // [west] 紫藤古桥
    'src/world/regions/lanterns.js', // [west] 浮灯集
    'src/world/regions/terraces.js',
    'src/world/regions/vista.js',
    'src/world/regions/mirror.js', // [east] 镜原
    'src/world/regions/frost.js', // [east] 霜晶原
    'src/world/regions/moon.js', // [east] 广寒
    'src/world/regions/stones.js',
    'src/world/clear.js', // [orch] 8r: after all regions: no wreath hangs inside a wall or a hill
    'src/music/chart.js',
    'src/music/analyse.js',
    'src/music/synth.js', // [compose]
    'src/music/score.js', // [compose]
    'src/music/pieces/xianyue.js', // [compose]
    'src/music/pieces/home.js', // [compose]
    'src/music/pieces/practice.js', // [compose]
    'src/music/pieces/title.js', // [compose]
    'src/music/pieces/fengbo.js', // [composeA]
    'src/music/pieces/shangui.js', // [composeA]
    'src/music/pieces/tiye.js', // [composeA]
    'src/music/pieces/zhinu.js', // [composeA]
    'src/music/pieces/huxian.js', // [composeA]
    'src/music/pieces/jingwei.js', // [composeB]
    'src/music/pieces/qingnu.js', // [composeB]
    'src/music/pieces/houyi.js', // [composeB]
    'src/music/pieces/change.js', // [composeB]
    'src/music/pieces/cues.js', // [composeB] magpie · moonstair (kind cue)
    'src/music/pieces/film.js', // [compose] five short songs from the trailer
    'src/sim/bullets.js',
    'src/sim/sim.js',
    'src/sim/beat.js', // [beat] beat clock, strike, resonance
    'src/sim/perform.js', // [beat] chart → the keeper's waves
    'src/sim/verbs.js', // [play] 掠/环/凝 outside duels
    'src/sim/life.js', // [life] creatures: where they are and what they do (pure)
    'src/sim/duel-rules.js', // [hooks] the stage a keeper's rule bends: air, sight, bodies, links
    'src/sim/duel.js',
    'src/sim/arts.js', // [arts] 折谱: the arts of the crease pattern, the keepers' folds
    'src/sim/encore.js', // [play] 循音: the encore after a break (ribbon, notes, ghost rider)
    'src/sim/quest.js', // [quest] the journey: next step, errands, scenes, papers, the fair (pure)
    'src/sim/score.js', // [score] 合拍分: offers, answers, ranks, the review of a run, levels, requests, the day's song (adds to WB.score)
    'src/sim/touch.js', // [touch] the world answers her: lamps, crowns, ground, gates, the strike, sitting, what she leaves (pure)
    'src/sim/slip.js', // [orch] 8s: round posts, lanterns, shrines, counters, parasols and trunks, over or under the beams of a gate (pure)
    'src/sim/duels/xianyue.js',
    'src/sim/duels/fengbo.js', // [duelsA] 风伯: gusts that turn on the bar
    'src/sim/duels/shangui.js', // [duelsA] 山鬼: fog, make your own light
    'src/sim/duels/tiye.js', // [duelsA] 题叶人: red leaves follow the wake
    'src/sim/duels/qingnu.js', // [duelsC] 青女: ice that stays
    'src/sim/duels/houyi.js', // [duelsC] 后羿: arrows and nine suns
    'src/sim/duels/change.js', // [duelsC] 嫦娥: the duet under the moon (finale)
    'src/sim/duels/zhinu.js', // [duelsB] 织女: threads spun behind shuttles
    'src/sim/duels/huxian.js', // [duelsB] 狐仙: three likenesses, half the fire illusion
    'src/sim/duels/jingwei.js', // [duelsB] 精卫: twins from the mirror, bound only in a loop
    'src/ui/atlas-data.js', // [atlas] what the chart and the journal know (pure; DOM kit used only when called)
  ],
  // render: WebGL2 renderer (browser only).
  render: [
    'src/gl/mat.js',
    'src/gl/gl.js',
    'src/gl/chunks.js',
    'src/gl/chunks-air.js', // [air] fog chunk
    'src/gl/palette.js',
    'src/render/meshkit.js',
    'src/render/meshkit-shapes.js',
    'src/render/paperkit.js', // [paper] folded shapes: ball, tier, rosette, leaf, flower, strip, prism
    'src/render/view.js',
    'src/render/camera.js',
    'src/render/fx-paper.js', // [stage] WB.fxPaper: cut-outs and ribbons in the air, one program each (before every fx file)
    'src/render/feel.js', // [feel] speed streaks, surface rush, afterimages, impact; WB.feel (camera.js reads it)
    'src/render/post.js',
    'src/render/placeholder.js',
    'src/render/charkit.js', // [actors]
    'src/render/cast/generic.js', // [actors]
    'src/render/cast/traveller.js', // [actors]
    'src/render/cast/xianyue.js', // [actors]
    'src/render/cast/liezi.js', // [actors]
    'src/render/cast/xiang.js', // [actors]
    'src/render/cast/luoshen.js', // [actors]
    'src/render/cast/shangui.js', // [cast]
    'src/render/cast/fengbo.js', // [cast]
    'src/render/cast/tiye.js', // [cast]
    'src/render/cast/niulang.js', // [cast]
    'src/render/cast/houyi.js', // [cast]
    'src/render/cast/zhinu.js', // [cast]
    'src/render/cast/huxian.js', // [cast]
    'src/render/cast/jingwei.js', // [cast]
    'src/render/cast/qingnu.js', // [cast]
    'src/render/cast/change.js', // [cast]
    'src/render/cast/wugang.js', // [cast]
    'src/render/cast/yutu.js', // [cast]
    'src/render/cast/folk.js', // [cast] the townsfolk of 浮灯集
    'src/render/cast/ground.js', // [cast] 8r the ground as it is drawn, for everybody's feet
    'src/render/cards.js',
    'src/render/actors.js', // [actors]
    'src/render/life-mesh.js', // [life] creature bodies (tagged parts for the vertex shader)
    'src/render/life.js', // [life] slot life: creatures, the 鲲, glows and far specks
    'src/render/light-day.js',      // [light] the light rig by hour (ambient, key, exposure, grade)
    'src/render/light-rig.js',      // [light] the rig's env hook (uRig, exposure by hour)
    'src/render/light-skyvis.js',   // [light] sky-visibility maps (crowns, roofs, far terrain)
    'src/render/light-ao.js',       // [light] screen-space occlusion pass
    'src/render/sky-day.js',        // [sky] the day as numbers (sun, key handoff, hour table)
    'src/render/sky-stars.js',      // [sky] stars, stitched figures, the river of heaven as data (two lookup maps)
    'src/render/sky-discs.js', // [orch] WB.skyDiscs: the folded sun and the folded moon
    'src/render/sky-dome.js',       // [sky] the dome shader: paper sheets, moon, sun, stars, washi, crêpe
    'src/render/cumulus.js',        // [sky] the hung clouds: banks, horizon, stage clouds on threads
    'src/render/sky.js',
    'src/render/clouds-paper.js',   // [sky] the sea of cloud: six cut sheets (shader + CPU twin of the sheets)
    'src/render/sea-crests.js',     // [sky] standing cut-out waves on the sea of cloud
    'src/render/clouds.js',
    'src/render/mist.js',           // [air] mist bodies (gorge, pond, bamboo, saddles, terraces)
    'src/render/sunstrips.js',      // [orch] light between the crowns: strips of tracing paper
    'src/render/terrain-paper.js',
    'src/render/terrain.js',
    'src/render/turns.js',          // [ground] one builder a frame
    'src/render/terrain-mesh.js',
    'src/render/terrain-water.js',
    'src/render/water.js',          // [water]
    'src/render/water-falls.js',    // [water]
    'src/render/water-mirror.js',   // [east] 镜原: the film of water (the dome reflected, the floor through it)
    'src/render/props.js',
    'src/render/props-card.js', // [town] 8a the card kit: accumulator, roofs, lanterns, cut-out windows
    'src/render/life-wind.js', // [town] 8a paper that moves in the wind: strings of pennants, streamers, curtains, pinwheels, water wheels, kites (drawn in slot life)
    'src/render/props-kinds.js',
    'src/render/props-bells.js',
    'src/render/props-west.js', // [west] bridge, trellis, hall, loom, houses, lanterns
    'src/render/props-east.js', // [east] stone torii, salt, float lanterns, ice crystals, icicles, jade hall, mortar, moon lamps
    'src/render/props-moon.js', // [moon] 6c 广寒: hall on its round altar, mortar, herb garden, jade lanterns
    'src/render/flora.js',
    'src/render/trees.js',
    'src/render/flora-west.js', // [west] wistveil, wistdrape
    'src/render/flora-east.js', // [east] rimebirch, cassia
    'src/render/flora-moon.js', // [moon] 6c the great cassia (replaces east's spec), the osmanthus grove
    'src/render/litter.js', // [near] what lies on the ground
    'src/render/fx.js',
    'src/render/fx-bullets.js', // [fx] bullets as lit objects (lantern · gem · sheet · light volumes · trails)
    'src/render/fx-air.js',
    'src/render/fx-light.js', // [fx] light that has body: rings of wind, shafts, soft capsules (WB.fxLight, one draw)
    'src/render/fx-ways.js', // [fx] 6a: the ways made visible (drafts, 鹊桥 magpies, 月阶 slabs, 织风 thread, barrier, waiting gates)
    'src/render/fx-arts.js', // [arts] WB.fxArts: the folds she has learned, as folded paper in the air
    'src/render/fx-journey.js', // [arts] 8r the red thread, letters over heads, what she carries, the flower of a first bell, the lamps of the fair
    'src/render/fx-moments.js', // [arts] 8r the big moments: tissue in the hoops, air cards, wings, clouds torn open, crests, landing, the two-colour print
    'src/render/fx-duel.js', // [fxduel] 6c: the duel stage drawn (warnings, bodies by kind, silk, air, fog, arena, payoffs)
    'src/render/verbs.js', // [play] slot verbs: bellflowers, wisps, patch marks, course rings, guide threads
    'src/render/touch.js', // [touch] 8r slot touch: how the world answers her (lamps, clap, crowns, prints, what she leaves)
  ],
  // game: DOM shell (input, save, audio, HUD, map, main loop). game.js is always last.
  game: [
    'src/game/input.js',
    'src/game/save.js',
    'src/audio/engine.js', // [audio] WB.audio: WebAudio engine + the song clock
    'src/audio/sfx.js', // [audio] sfx in the key of the song, wind
    'src/audio/library.js', // [audio] WB.library: built-in, embedded, imported tracks
    'music/index.js', // [audio] embedded tracks (tools/addmusic.py)
    'src/ui/kit.js', // [ui] WB.ui: the interface kit (tokens, seal, paper, card, toast)
    'src/ui/figure.js', // [orch] WB.figure: people and animals as small cut-outs for the cards
    'src/ui/folds.js', // [arts] WB.folds: the book of folds on paper, the fold she carries
    'src/ui/flowers.js', // [guide] WB.flower: the twenty-four flowers and the places of the journey, folded in SVG
    'src/ui/road.js', // [guide] the journal's 路 and 衣, the twenty-four winds
    'src/ui/quest.js', // [guide] WB.questUi: the tag, the knot, the slips and sheets of the journey
    'src/ui/teach.js', // [ui] WB.teach: each action taught once, at its moment
    'src/ui/photo.js', // [ui] WB.photo: photo mode
    'src/ui/score.js', // [door] WB.scoreUi: rank stamps, tier chips, curves, the three requests (shared drawing)
    'src/ui/select.js', // [audio] WB.select: song select, result card, calibration
    'src/ui/hud.js',
    'src/ui/rhythm.js', // [feel] the rhythm HUD (beat ring, judgement, track)
    'src/ui/map.js',
    'src/ui/journal.js', // [atlas] WB.journal: 行记 + the hub that keeps windbell.journal.v1
    'src/ui/result.js', // [atlas] WB.result: one result scroll for every duel
    'src/ui/ending.js', // [atlas] WB.ending: the two quiet scenes
    'src/ui/flat.js',
    'src/game/game.js',
  ],
};
const api = { files, all: () => [].concat(files.pure, files.render, files.game), ready: null };
if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
root.WB_MANIFEST = api;
// Browser: put <script src="src/manifest.js"></script> at the END of <body> (DOM is parsed before any module runs).
// data-base="../" for pages outside the project root; data-groups="pure,render" to load a subset.
// WB_MANIFEST.ready resolves once every listed script has run: page-specific code goes in .then().
const me = document.currentScript;
if (!me || me.dataset.manual !== undefined) { api.ready = Promise.resolve(); return; } // bundled build inlines the files itself
const base = me.dataset.base || '';
const groups = (me.dataset.groups || 'pure,render,game').split(',');
const list = [];
for (const g of groups) for (const f of files[g.trim()] || []) list.push(f);
api.ready = new Promise((resolve, reject) => {
  let left = list.length;
  if (!left) resolve();
  for (const f of list) {
    const s = document.createElement('script');
    s.src = base + f; s.async = false; // async=false keeps execution in insertion order
    s.onload = () => { if (--left === 0) resolve(); };
    s.onerror = () => { console.error('failed to load ' + f); reject(new Error('failed to load ' + f)); };
    document.body.appendChild(s);
  }
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
