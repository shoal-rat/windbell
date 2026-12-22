/* WB.turns — who may build in this frame (owner: ground; docs/api/terrain.md §turns). Ground, water, plants, grass and litter are made in slices
   while she flies; four slices in one frame are a frame lost. So one module builds a frame: the one that has asked in vain longest.
   A module asks mine(frame, key) only when it has work. Everybody builds at once when nobody can feel it: on the title, while a tool or a
   card holds the world still, and while the ground near her is missing (a jump, the first page). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const wait = Object.create(null);          // key → frames asked in vain
let at = -1, owner = '', asked = [], was = [];
const T = {
  SLICE: 3.3,                               // ms a turn may last (a step may overrun it by a millisecond)
  WEIGHT: { terrain: 3 },                  // the ground asks loudest
  late: false,                             // terrain.js: an island within 150 m still wants its near ground: it goes first, three frames of four
  missing: false,                          // terrain.js: the ground right under her is still the coarse one
  bald: false,                             // flora.js: a lawn within 80 m has no blades yet: the plants have every second frame
  covered: false,                          // game.js: the first page still lies over the picture: nobody sees a frame, so every builder works as long as it likes
  COVER: 14,                               // … ms each
  ms: (frame) => (T.covered ? T.COVER : frame.q.buildMs),
  /** No need to take turns: everybody may spend a whole budget. */
  rush: (frame) => T.covered || T.missing || !frame.sim || !!frame.sim.frozen || !!(frame.ui && frame.ui.menu),
  /** May key build now? */
  mine(frame, key) {
    if (frame.index === undefined) return true;
    if (frame.index !== at) {
      at = frame.index; const t = was; was = asked; asked = t; asked.length = 0; owner = ''; let most = -1;
      for (let i = 0; i < was.length; i++) { const w = wait[was[i]]; if (w > most) { most = w; owner = was[i]; } }
      if (T.bald && (at & 1) && was.indexOf('flora') >= 0) owner = 'flora'; else if (T.late && (at & 3) && was.indexOf('terrain') >= 0) owner = 'terrain';
    }
    if (asked.indexOf(key) < 0) asked.push(key);
    if (T.rush(frame)) return true;
    if (!owner) owner = key;
    if (owner === key) { wait[key] = 0; return true; }
    wait[key] = (wait[key] || 0) + (T.WEIGHT[key] || 1); return false;
  },
};
WB.turns = T;
})(typeof globalThis !== 'undefined' ? globalThis : this);
