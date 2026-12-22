/* Region atlas: every outer region of docs/DESIGN.md §4.3 as a named disc (id, name, centre, radius,
   base altitude y and top altitude yMax), plus each region's default flora layers. Region files fill
   them in later; until then the stepping-stone islets (stones.js) lead to their centres. */
(function (root) {
'use strict';
const W = root.WB.world;
// [land] stands: age classes, kinds in clumps, soft edges; the understory layer shares the stand field
const tree = (kinds, per = 0.4) => ({ kinds: kinds.map((k, i) => [k[0], k[1], i ? 1.4 : -0.4]), clump: 34, per100m2: per, minDist: 5.5, cover: { path: [0, 0.05], water: [0, 0] }, slopeMax: 0.3, mMin: 3.5,
  patch: { scale: 30, threshold: -0.05, seed: 3, shared: true, soft: 0.2 }, ages: [[0.45, 0.65, 0.22], [0.8, 1.15, 0.6], [1.2, 1.45, 0.18]] });
const under = [
  { kind: 'bush', per100m2: 1.1, minDist: 2.2, cover: { grass: [0.25, 1], path: [0, 0.05] }, slopeMax: 0.35, mMin: 2, patch: { scale: 16, threshold: -0.1 }, s: [0.6, 1.1] },
  { kind: 'fern', per100m2: 1.4, minDist: 1.3, cover: { moss: [0.15, 1], path: [0, 0.05] }, slopeMax: 0.45, mMin: 1.5, s: [0.5, 1] },
  { kind: 'flower', per100m2: 2.5, minDist: 0.9, cover: { grass: [0.5, 1], path: [0, 0.05] }, slopeMax: 0.25, mMin: 2, patch: { scale: 12, threshold: 0.3 }, s: [0.5, 0.9] },
  { kind: 'rock', per100m2: 0.5, minDist: 2.5, cover: { rock: [0.3, 1] }, mMin: 0.6, s: [0.4, 1.4] },
  { kinds: [['stump', 0.3], ['mushroom', 0.5], ['fern', 0.2]], per100m2: 0.6, minDist: 1.6, cover: { path: [0, 0.03], water: [0, 0] }, slopeMax: 0.4, mMin: 2, patch: { scale: 30, threshold: 0.1, seed: 3, shared: true }, s: [0.5, 1.0], seed: 17 },
];
const R = (id, name, x, z, r, y, yMax, trees, extra) => W.addRegion(Object.assign({ id, name, x, z, r, y, yMax, flora: [tree(trees)].concat(under) }, extra || {}));
R('pillars', '千柱林', -980, 760, 420, 0, 280, [['pine', 0.8], ['bush', 0.2]]);
R('ridge', '雾松岭', -1500, -250, 460, 60, 260, [['pine', 0.85], ['birch', 0.15]]);
R('maple', '枫火谷', -520, -1250, 380, -20, 90, [['maple', 0.75], ['cedar', 0.25]]);
R('wisteria', '紫藤古桥', -1650, -1350, 360, 20, 20, [['wisteria', 0.6], ['willow', 0.4]]);
R('terraces', '云梯田', 950, -820, 440, -20, 300, [['cedar', 0.5], ['bamboo', 0.2], ['pine', 0.3]]);
R('lanterns', '浮灯集', 480, -1800, 300, 10, 75, [['sakura', 0.5], ['maple', 0.5]]); // [west] yMax 10 → 75: the town climbs to its summit
R('mirror', '镜原', 1550, 520, 420, 40, 40, [['birch', 0.6], ['willow', 0.4]]);
R('frost', '霜晶原', 520, 1750, 480, 260, 340, [['birch', 0.7], ['pine', 0.3]], { snowY: 275 });
R('vista', '望月台', 16, 900, 120, 200, 200, [['pine', 0.6], ['sakura', 0.4]]);
R('moon', '广寒', 79, 1376, 110, 362, 420, [['birch', 1]]); // [east] 广寒 (W.MOON), built by moon.js · [moon] 6c moved with W.MOON
})(typeof globalThis !== 'undefined' ? globalThis : this);
