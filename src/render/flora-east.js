/* Plant kind of 霜晶原 (owner: flora) through WB.flora.register: rimebirch — the mountain birch bent low by the wind, the craft of the
   birch (white card stems, garlands of punched discs, trees.js) cut from rime paper, one tree in four still amber. */
(function (root) {
'use strict';
const WB = root.WB, F = WB.flora;
if (!F || !F.register || !F.specs.birch) return;
F.register('rimebirch', Object.assign({}, F.specs.birch, { tones: WB.colour.LEAF.rime, shape: [0.16, 0.12, 0.09], wind: { amp: 0.26, freq: 0.42, rock: 0.09, trail: 0.25 } }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
