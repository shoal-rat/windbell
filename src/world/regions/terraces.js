/* Region: 云梯田 (terraces). One great slope island, ~290 m from its north lip to its forest crown.
   Real places and what we take from each (DESIGN §4.2):
   · Yuanyang Hani terraces (元阳哈尼梯田, Ailao mountains, Yunnan) — the Hani cut thousands of terraces into
     slopes of 15–75° over thirteen centuries, every tread level along a contour, a low earth bund on its outer edge.
     The system is vertical: forest on the summit catches the cloud and feeds springs (the "water tower"); the
     village of thatched mushroom-roofed houses sits in the middle; the terraces fill everything below; channels
     carry the water from the forest down through each level in turn, and from December to March every flooded
     tread is a mirror of the sky. Valley fog lies below the lowest fields.
   · Longji (龙脊梯田, Guangxi) — terraces wrapping round spurs and into gullies, so the bund lines bend with the
     land like scales on a dragon's back.
   · palette — silver-blue mirror water, dark earth bunds, ochre where the algae bloom, deep green forest,
     straw-gold thatch, warm doorway lamps.
   Design from that logic: a tilted island (profile `slope`, high side south, the low lip facing the moon so every
   tread mirrors it), two spurs and a gully to bend the contours, forest crown → hamlet (huts on a level shelf) →
   `paddies` cut along the contours of everything below, a stone stair from hamlet to forest, the water of the
   forest spring let in at the highest sluice and spilling off the lowest lip into the cloud sea.
   Magic: each tread holds the moon like a scale; bird-scaring wind bells ring on posts along the bunds.
   Bells: the highest sluice · the hamlet · the lowest lip over the cloud sea. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v;
const REG = W.get('region', 'terraces');
const CX = REG.x, CZ = REG.z, Y = -22;
// local frame with rot = π: local +z (high side) = world −z (south)
const HAM = { x: CX - 24, z: CZ - 8 }, SLUICE = { x: CX + 6, z: CZ - 168 };
// [nature] 7b: a tree belt down the gully (Yuanyang: the ravines between the terraced spurs keep their woods and carry the
// water down; from the air they are the dark seams that hold the hillside of mirrors together)
const GULLY = [[CX + 12, CZ - 64], [CX + 11, CZ - 26], [CX + 13, CZ + 12], [CX + 12, CZ + 48], [CX + 15, CZ + 84], [CX + 18, CZ + 118]].map(([x, z]) => ({ x, z }));

const feats = [
  // spurs (bund lines bulge north around them) and a gully between them (lines bend south into it)
  ...[[-95, 70, 9, 70], [-90, 0, 11, 72], [-86, -80, 8, 64], [105, 50, 8, 64], [100, -30, 9, 70], [12, 40, -7, 54], [16, -40, -6, 52]].map(([dx, dz, h, r]) => ({ type: 'mound', x: CX + dx, z: CZ + dz, r, h })),
  { type: 'flat', x: HAM.x, z: HAM.z, r: 26, blend: 14, wob: 0.22 },                 // the hamlet shelf
  { type: 'flat', x: SLUICE.x, z: SLUICE.z, r: 7, blend: 6 },                         // the highest sluice
  // [land] 5b: low walls (1.2 m rise + a 0.26 m bund), steep grassy banks 13 % of the band; treads 4–6 m on the apron, 2.5 m high up
  // [nature] 7b: fewer, broader steps (Yuanyang/Longji: treads 5–25 m by the slope, risers 1–2.5 m): step 1.2 → 2.4, bund 0.26 → 0.3
  { type: 'paddies', x: CX, z: CZ + 36, r: 232, step: 2.4, bund: 0.3, lip: 0.07, wall: 0.16, blend: 10, wob: 0.1, yMin: -12, yMax: 80, yJag: 16,
    holes: [{ x: HAM.x, z: HAM.z, r: 32 }, { x: SLUICE.x, z: SLUICE.z, r: 9 }, ...GULLY.map((q, i) => ({ x: q.x, z: q.z, r: 6 + (i % 3) * 1.5 }))] },   // [nature] 7b: the gully belt
  { type: 'stairs', from: { x: HAM.x + 4, z: HAM.z - 30 }, to: { x: SLUICE.x - 6, z: SLUICE.z + 14 }, w: 2.6, steps: 60, blend: 1.5 },
];
const props = [];
// the hamlet: mushroom-roofed huts round a threshing floor, a shrine to the forest
const huts = [[-14, 8], [6, 14], [-4, -12], [16, -4], [-20, -8], [2, 0], [-12, 18], [20, 10]];
huts.forEach(([dx, dz], i) => props.push({ kind: 'hut', x: HAM.x + dx, z: HAM.z + dz, rot: (i * 2.3) % (Math.PI * 2), s: 0.8 + (i % 3) * 0.08 }));
props.push({ kind: 'shrine', x: HAM.x - 2, z: HAM.z - 22, rot: Math.PI, s: 0.7 }, { kind: 'flags', x: HAM.x - 18, z: HAM.z + 2, to: { x: HAM.x + 18, z: HAM.z + 4 }, yOff: 4 });
props.push({ kind: 'stele', x: SLUICE.x + 3, z: SLUICE.z + 2, rot: Math.PI, s: 0.9 }, { kind: 'post', x: SLUICE.x - 2, z: SLUICE.z + 3, h: 7, s: 1 });
// bird-scaring wind bells on posts along the bunds (props owner: `chime` hangs a small bell)
for (let i = 0; i < 16; i++) {
  const a = -1.2 + i * 0.16, d = 60 + (i * 37) % 150;
  props.push({ kind: 'post', x: CX + Math.sin(a) * d, z: CZ + 60 - Math.cos(a) * d * 0.9, h: 3.2, s: 0.8, chime: true });
}
W.addIsland({ id: 'terraces', region: 'terraces', name: '云梯田', kind: 'slope', profile: 'slope', x: CX, y: Y, z: CZ, rx: 236, rz: 262, rot: Math.PI,
  H: 370, curve: [0.29, 7], fall: 34, hill: 8, sq: 2.1, wob: 0.12, depth: 170, keels: 3, strata: 9,
  lobes: [{ a: 1.2, d: 0.6, r: 0.3 }, { a: -2.2, d: 0.5, r: 0.28 }], bays: [{ a: -Math.PI / 2, d: 1.02, r: 0.08 }],
  features: feats,
  flora: [
    { kinds: [['cedar', 0.45, -0.6], ['pine', 0.3, 0.3], ['bamboo', 0.25, 2]], clump: 30, per100m2: 1.5, minDist: 4.8, slopeMax: 0.5, mMin: 3, yMin: 128, cover: { path: [0, 0.05] },  // [flora] 8a: larger trees in groups
      patch: { scale: 24, threshold: 0.0, soft: 0.12 }, out: [{ x: CX + 20, z: CZ - 190, r: 12 }, { x: CX + 80, z: CZ - 110, r: 12 }], ages: [[0.55, 0.75, 0.2], [0.95, 1.3, 0.6], [1.35, 1.6, 0.2]] },  // [land] the water-tower forest
    { kind: 'fern', per100m2: 3, minDist: 1.2, slopeMax: 0.55, mMin: 1.5, s: [0.5, 1], yMin: 126 },
    { kinds: [['stump', 0.3], ['mushroom', 0.5], ['rock', 0.2]], per100m2: 0.6, minDist: 1.8, slopeMax: 0.5, mMin: 2, s: [0.5, 1], yMin: 130, cover: { path: [0, 0.05] }, seed: 5 },
    { kinds: [['bush', 0.5], ['azalea', 0.3], ['pine', 0.2]], per100m2: 0.5, minDist: 3, slopeMax: 0.5, mMin: 2, s: [0.4, 0.8], yMin: 86, yMax: 136, cover: { path: [0, 0.05], water: [0, 0] }, seed: 7 },
    { kind: 'rice', per100m2: 3, minDist: 2.2, cover: { water: [0.9, 1] }, onWater: true, patch: { scale: 34, threshold: 0.1 }, s: [0.8, 1.1] },  // [land] planted in groups; the rest lie flooded as mirrors
    { kind: 'pampas', per100m2: 1.4, minDist: 2, cover: { water: [0, 0.05], path: [0, 0.05] }, slopeMax: 0.6, mMin: 3, patch: { scale: 16, threshold: 0.2 }, s: [0.7, 1.1], yMin: 92, yMax: 134 },   // [land] 5c: not on the bunds (pale plumes read as dotted lines from the air)
    { kind: 'pampas', per100m2: 3, minDist: 1.4, cover: { water: [0, 0.05], path: [0, 0.05] }, slopeMax: 0.6, mMin: 3, patch: { scale: 12, threshold: -0.1 }, s: [0.7, 1.15], yMin: 92, yMax: 130, seed: 9 },  // [land] grass band above the fields
    { kinds: [['bamboo', 0.5], ['sakura', 0.3], ['bush', 0.2]], per100m2: 0.8, minDist: 3.5, mMin: 2, slopeMax: 0.4, s: [0.5, 0.9], in: [{ x: HAM.x, z: HAM.z, r: 38 }], out: [{ x: HAM.x, z: HAM.z, r: 22 }] },
    { kind: 'flower', per100m2: 3, minDist: 0.9, cover: { water: [0, 0], path: [0, 0.05] }, slopeMax: 0.25, mMin: 2, in: [{ x: HAM.x, z: HAM.z, r: 30 }], s: [0.5, 0.9] },
    { kind: 'rock', per100m2: 0.4, minDist: 2.5, cover: { rock: [0.35, 1] }, mMin: 0.6, s: [0.5, 1.4] },
    // [nature] 7b: the forest reaches down the cone in tongues and clumps (the crest belt), so the slope above the fields is wood and grass, not a cap of bare beds
    { kinds: [['cedar', 0.45, -0.5], ['pine', 0.35, 0.4], ['maple', 0.2, 0.6]], clump: 22, per100m2: 1.0, minDist: 5, slopeMax: 0.68, mMin: 3, yMin: 84, yMax: 132, cover: { path: [0, 0.05], water: [0, 0.05] },  // [flora] 8a
      patch: { scale: 24, threshold: 0.08, soft: 0.12 }, ages: [[0.65, 0.85, 0.3], [0.95, 1.35, 0.7]], seed: 13 },
    // [nature] 7b: the gully wood — alder-like broadleaf, bamboo clumps and a few cedars, thickest on the axis
    { kinds: [['bush', 0.3, 0], ['bamboo', 0.3, 1], ['cedar', 0.2, -0.4], ['maple', 0.2, 0.5]], per100m2: 4, minDist: 3.2, slopeMax: 0.8, mMin: 2, cover: { water: [0, 0.1] }, near: [{ pts: GULLY, d: 9 }], out: [{ x: CX + 10, z: CZ - 50, r: 16 }, { x: CX + 10, z: CZ + 90, r: 16 }], s: [0.55, 1.05], seed: 11 },
    { kind: 'fern', per100m2: 4, minDist: 1.2, slopeMax: 0.8, mMin: 2, cover: { water: [0, 0.1] }, near: [{ pts: GULLY, d: 11 }], s: [0.5, 1], seed: 12 },
  ],
  props });
const isl = W.get('island', 'terraces'), o = {};
// an outlying field on a small isle toward home: one hut, a dozen treads
W.addIsland({ id: 'terraces.field', region: 'terraces', kind: 'islet', x: 688, y: 2, z: -592, rx: 24, rz: 20, rot: 0.6, hill: 3, depth: 26, keels: 2,
  features: [{ type: 'mound', x: 692, z: -596, r: 26, h: 9 }, { type: 'paddies', x: 686, z: -590, r: 22, step: 1.1, lip: 0.07, wall: 0.16, bund: 0.26, blend: 5, holes: [{ x: 694, z: -598, r: 6 }] }],
  flora: [{ kind: 'rice', per100m2: 3, minDist: 1.5, cover: { water: [0.9, 1] }, onWater: true, s: [0.8, 1.1] }, { kind: 'pampas', per100m2: 2, minDist: 1.8, cover: { water: [0, 0.05] }, mMin: 2, s: [0.7, 1] }],
  props: [{ kind: 'hut', x: 694, z: -598, rot: 2.2, s: 0.7 }, { kind: 'post', x: 680, z: -584, h: 3.2, s: 0.8, chime: true }] });
const top = (x, z) => (W.sample(isl, x, z, o), o.m > 0 ? o.top : -Infinity);

// ---------------------------------------------------------------- water: spring → sluice, the lowest lip spills into the cloud sea
const spring = { x: SLUICE.x + 4, z: SLUICE.z - 40 };
W.addFall({ id: 'terraces.spring', region: 'terraces', kind: 'water', from: v(spring.x, top(spring.x, spring.z) + 0.3, spring.z), to: v(SLUICE.x + 2, top(SLUICE.x, SLUICE.z) + 0.2, SLUICE.z - 4), width: 1.6 });
let lz = CZ + 200; for (; lz < CZ + 320; lz += 0.5) { W.sample(isl, CX + 8, lz, o); if (o.m <= 0) break; }
const LIP = { x: CX + 8, z: lz };
W.addFall({ id: 'terraces.lip', region: 'terraces', kind: 'water', from: v(LIP.x, Y + 1.2, LIP.z + 1), to: v(LIP.x + 2, W.CLOUD_Y, LIP.z + 22), width: 14 });

// ---------------------------------------------------------------- bells
W.addBell({ id: 'terraces.sluice', region: 'terraces', island: 'terraces', name: '云梯田', pos: v(SLUICE.x - 2, top(SLUICE.x, SLUICE.z) + 10, SLUICE.z + 3) });
// [ways] round 6a: no longer hovering 18 m over the roofs but hung low over the threshing floor between the huts — you drop
// in under the eaves to ring it (≥ 10 m from every hut, clear of the prayer-flag line)
W.addBell({ id: 'terraces.hamlet', region: 'terraces', island: 'terraces', name: '云梯田', pos: v(HAM.x + 8, top(HAM.x + 8, HAM.z - 10) + 5.5, HAM.z - 10) });
W.addBell({ id: 'terraces.lip', region: 'terraces', island: null, name: '云梯田', pos: v(LIP.x - 14, Y - 10, LIP.z + 12) });
const bp = (id) => W.get('bell', id).pos, over = (x, z, dy) => v(x, top(x, z) + dy, z);
W.addLane({ id: 'terraces.sluice-hamlet', a: 'terraces.sluice', b: 'terraces.hamlet', r: 8, pts: [bp('terraces.sluice'), over(SLUICE.x - 10, SLUICE.z + 50, 18), over(HAM.x + 10, HAM.z - 60, 18), bp('terraces.hamlet')] });
W.addLane({ id: 'terraces.hamlet-lip', a: 'terraces.hamlet', b: 'terraces.lip', r: 8, pts: [bp('terraces.hamlet'), over(HAM.x + 9, HAM.z - 2, 20), over(HAM.x - 30, HAM.z + 70, 26), /* [ways] up out of the hamlet first */ over(CX - 40, CZ + 150, 20), over(LIP.x - 30, LIP.z - 30, 18), v(LIP.x - 26, Y + 12, LIP.z + 24), bp('terraces.lip')] });
W.addLane({ id: 'terraces.lip-sluice', a: 'terraces.lip', b: 'terraces.sluice', r: 8, pts: [bp('terraces.lip'), v(LIP.x + 30, Y + 40, LIP.z + 40), over(CX + 130, CZ + 60, 60), over(CX + 80, CZ - 120, 50), over(SLUICE.x + 20, SLUICE.z + 6, 18), bp('terraces.sluice')] });

// ---------------------------------------------------------------- people, lamps, loops, rings, notes
{ // 牛郎 stands barefoot at the edge of a paddy on the west spur, looking across the cloud sea toward the wisteria isles
  // the nearest bund (dry, level) with a flooded tread just downhill of it
  let p = { x: CX - 112, z: CZ + 40 };
  const cv = {}, cw = {};
  search: for (let r = 0; r < 30; r += 0.5) for (let k = 0; k < 24; k++) {
    const x = CX - 112 + Math.cos(k * 0.2618) * r, z = CZ + 40 + Math.sin(k * 0.2618) * r;
    W.cover(isl, x, z, cv); if (cv.water > 0.02 || cv.slope > 0.12) continue;
    W.cover(isl, x, z + 1.6, cw); if (cw.water > 0.99 && cw.top < cv.top) { p = { x, z }; break search; }
  }
  W.addNpc({ id: 'terraces.niulang', who: 'niulang', region: 'terraces', island: 'terraces', pos: v(p.x, top(p.x, p.z) + 0.05, p.z), yaw: -1.77, pose: 'stand',
    arena: { x: CX, y: 70, z: CZ + 360, r: 65 } });
}
{ // lamps up the stone stair from the hamlet to the sluice
  const A = feats[feats.length - 1], pts = [];
  for (let i = 1; i <= 8; i++) { const t = i / 9, x = A.from.x + (A.to.x - A.from.x) * t, z = A.from.z + (A.to.z - A.from.z) * t; pts.push({ x: x + (i % 2 ? 2.4 : -2.4), z }); }
  const row = W.addRow({ id: 'terraces.stair', region: 'terraces', island: 'terraces', pts, s: 0.8, reward: 'note:terraces.stair' });
  for (const q of row.props) props.push(q);
  W.rowY(row);
}
W.addPatch({ id: 'terraces.bf0', region: 'terraces', island: 'terraces', kind: 'bellflower', pos: v(HAM.x + 30, top(HAM.x + 30, HAM.z + 20) + 0.8, HAM.z + 20), r: 7, n: 12 });
W.addPatch({ id: 'terraces.bf1', region: 'terraces', island: 'terraces', kind: 'bellflower', pos: v(SLUICE.x - 40, top(SLUICE.x - 40, SLUICE.z - 10) + 0.8, SLUICE.z - 10), r: 7, n: 10, reward: 'charge' });
// 风径 skimming down across the terraces from the forest to the lip, swinging between the spurs
W.addCourse({ id: 'terraces.skim', region: 'terraces', r: 9, pts: [over(CX + 20, CZ - 190, 14), over(CX + 80, CZ - 110, 13), over(CX + 10, CZ - 50, 13), over(CX - 60, CZ + 20, 12),
  over(CX + 10, CZ + 90, 12), over(CX + 80, CZ + 150, 11), over(CX + 20, CZ + 210, 10), v(LIP.x, Y + 6, LIP.z + 30)] });
W.addNote({ id: 'terraces.mirror', region: 'terraces', pos: over(CX + 40, CZ + 120, 4), text: '一层田一面镜子，每面镜子里都住着一个月亮。', draft: true });
W.addNote({ id: 'terraces.stair', region: 'terraces', pos: over(HAM.x + 4, HAM.z - 34, 3), text: '水从林子里来，一层一层往下走，人跟着水住。', draft: true });
W.addNote({ id: 'terraces.lip', region: 'terraces', pos: v(LIP.x + 10, Y + 5, LIP.z - 6), text: '最低的一层田，把水还给了云。', draft: true });
// ---------------------------------------------------------------- [ways] 鹊桥: the long arched lane across the southern sky to 紫藤古桥
// opens when every bell of 云梯田 and of 紫藤古桥 has rung (sim). Anchors (F, published for 紫藤古桥's builder and the renderer):
// this side in the air off the west spur where 牛郎 looks across the cloud sea; the far side over the east shore of 紫藤古桥.
{
  const A = v(690, 70, -770), B = v(-1340, 50, -1300);
  const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), sx = dz / L, sz = -dx / L;   // the side toward the south (−z)
  const bow = (sz < 0 ? 1 : -1) * 360, pts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, k = Math.sin(Math.PI * t);
    pts.push(v(A.x + dx * t + sx * bow * k, A.y + (B.y - A.y) * t + 410 * Math.pow(k, 0.85), A.z + dz * t + sz * bow * k));
  }
  W.addLane({ id: 'magpie', kind: 'arc', need: 'way.magpie', name: root.WB.text.t('place.magpie'), a: null, b: null, pts, r: 16, speed: 90,
    slow: { t: 0.5, w: 0.16, v: 34 }, ends: [{ x: A.x, y: A.y, z: A.z, region: 'terraces' }, { x: B.x, y: B.y, z: B.z, region: 'wisteria' }] });
}
// [ways] updraft: the lowest lip pours into the cloud sea; the air comes back up beside it
{ const f = W.get('fall', 'terraces.lip'); W.addDraft({ id: 'terraces.lip', region: 'terraces', pos: v(f.to.x + 4, W.FLOOR_Y, f.to.z + 8), r: 18, h: 120, v: 11 }); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
