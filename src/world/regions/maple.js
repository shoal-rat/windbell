/* Region: 枫火谷 (maple). One island split by a stream gorge along its whole length.
   Real places and what we take from each (DESIGN §4.2):
   · Tōfuku-ji, Kyoto (東福寺 通天橋) — a small stream (洗玉澗) has cut a narrow, steep-sided ravine into the hillside;
     about two thousand maples fill the ravine from floor to rim, so in autumn you look down into a bowl of red from
     a roofed wooden corridor bridge (通天橋) that spans it, with two more bridges at other heights downstream.
   · Nikkō (日光) — a volcanic plateau whose rivers cut gorges and leave it in falls (華厳の滝 drops a whole river
     off the plateau lip); stone-paved avenues lined with giant Japanese cedars on the high ground (杉並木); maples
     in the gorges where it is damp and sheltered; ginkgo turning gold by the temple halls.
   · palette — maple red to orange, ginkgo gold, near-black cedar, wet dark rock with moss, white water, warm lamps.
   Design from that logic: a long island whose axis points at home, so from the moon gate you look straight down the
   notch; two banks (the west one higher, with a cedar avenue to a small temple among ginkgo), a V gorge carved by the
   stream from the south spring to the north lip, the stream stepping down in pools and small falls, three roofed
   bridges at three heights, and the whole river leaving the island as one waterfall toward home.
   Magic: leaves carried upward by the draft out of the gorge (fx owner; the gorge is where the updraft lives).
   Bells: under the middle bridge · behind the last fall · on a rock in the stream. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v;
const REG = W.get('region', 'maple');
const CX = REG.x, CZ = REG.z, TH = Math.atan2(-CX, -10 - CZ);        // axis points at home
const UX = Math.sin(TH), UZ = Math.cos(TH), PX = Math.cos(TH), PZ = -Math.sin(TH);
const at = (s, t) => ({ x: CX + UX * s + PX * t, z: CZ + UZ * s + PZ * t });   // s along the gorge (+ = north, downstream), t across (+ = east bank)
const Y = 20, RX = 128, RZ = 245;

// ---------------------------------------------------------------- the stream: [s, floor y] (flat runs hold pools, steep runs hold falls)
const RUN = [[-212, 77], [-150, 76], [-122, 65], [-92, 64], [-62, 55], [-34, 54], [-4, 46], [26, 45], [62, 37], [96, 36], [134, 31], [200, 30], [262, 29]];
const POOLS = [[-170, 8, 75.9], [-106, 7, 63.9], [-48, 8.5, 53.9], [12, 9, 44.9], [80, 9.5, 35.9], [168, 8, 29.9]];
const gorge = RUN.map(([s, y]) => Object.assign(at(s, (s > 0 ? 6 : -4) * Math.sin(s * 0.012)), { y }));   // a gently winding bed
// stands and glades: one noise field shared by canopy (≥ threshold), understory (inside) and glade plants (outside)
// the 风径 course runs down the gorge axis: keep its rings in clear air
const RINGS = [-190, -140, -80, -20, 40, 100, 160, 220].map((s) => Object.assign(at(s, 0), { r: 9.5 }));
const KNEEL = [];   // [life] 题叶人's place on the bank: kept clear of reeds and understory (filled with the npc below; read lazily)
const STAND = { scale: 46, threshold: -0.04, seed: 9, shared: true, soft: 0.3 };   // [foliage] 7a: −.12 → −.04, soft .22 → .3: wider glades, stands thinning into them
const STAND_IN = { scale: 46, threshold: 0.02, seed: 9, shared: true };
const STAND_OUT = { scale: 46, threshold: 0.2, seed: 9, shared: true, invert: true };
const pools = POOLS.map(([s, r, level]) => { const c = at(s, (s > 0 ? 6 : -4) * Math.sin(s * 0.012)); return { type: 'pool', x: c.x, z: c.z, r, level, rim: 1.4, depth: 1.1, blend: 3, wob: 0.2, _s: s }; });

// ---------------------------------------------------------------- the banks, the temple, the avenue
const TEMPLE = at(-120, -82);
// the avenue follows the ground (a point every ~10 m), so it runs over the bank instead of cutting a trench through it
const AVENUE = [];
{ const K = [[170, -70], [60, -84], [-40, -86], [-110, -84]];
  for (let i = 0; i < K.length - 1; i++) { const n = Math.ceil(Math.abs(K[i + 1][0] - K[i][0]) / 10); for (let k = 0; k < n; k++) { const t = k / n; AVENUE.push(at(K[i][0] + (K[i + 1][0] - K[i][0]) * t, K[i][1] + (K[i + 1][1] - K[i][1]) * t)); } }
  AVENUE.push(at(-110, -84)); }
const props = [];
props.push({ kind: 'shrine', x: TEMPLE.x, z: TEMPLE.z, rot: TH + Math.PI / 2, s: 1.2 });
{ const p = at(-138, -60); props.push({ kind: 'pagoda', x: p.x, z: p.z, rot: TH + Math.PI / 2, s: 0.9, tiers: 3 }); }
for (const s of [150, 20, -95]) { const p = at(s, -76); props.push({ kind: 'torii', x: p.x, z: p.z, rot: TH + Math.PI, s: 1.05, glow: true }); }

W.addIsland({ id: 'maple', region: 'maple', name: '枫火谷', kind: 'gorge', x: CX, y: Y, z: CZ, rx: RX, rz: RZ, rot: -TH, hill: 5, sq: 1.8, wob: 0.3, depth: 150,
  lobes: [{ a: 3.0, d: 0.5, r: 0.34 }, { a: 0.1, d: 0.62, r: 0.3 }, { a: 2.2, d: 0.45, r: 0.36 }, { a: -0.9, d: 0.5, r: 0.3 }], bays: [{ a: Math.PI / 2, d: 1.04, r: 0.07 }, { a: 0.5, d: 1.0, r: 0.16 }, { a: -2.6, d: 1.0, r: 0.14 }], keels: 3, strata: 6,
  features: [
    // two banks, each a chain of hills, highest at the spring end; the stream bed is cut between them
    ...[[-170, -76, 90], [-60, -78, 80], [60, -74, 54], [-170, 76, 82], [-60, 78, 68], [60, 74, 44]].map(([sa, t, h]) => ({ type: 'mound', x: at(sa, t).x, z: at(sa, t).z, r: 112, h })),
    { type: 'mound', x: at(-215, 0).x, z: at(-215, 0).z, r: 70, h: 40 },          // the spring's hill closing the head of the valley
    { type: 'path', pts: AVENUE, w: 5, blend: 4, pave: true },
    { type: 'flat', x: TEMPLE.x, z: TEMPLE.z, r: 13, blend: 8, pave: true },
    { type: 'path', pts: gorge, w: 10, blend: 36 },
  ].concat(pools),
  // a wood composed like a wood (Tōfuku-ji ravine, Nikkō): stands of maple in groups with ginkgo, the odd cedar and
  // pine; pines on the rims; open grass glades; a stream-side band; understory only under the canopy (azalea, fern,
  // bush, mushrooms, stumps, saplings); boulders; drifts of flowers in the glades. One shared stand field (STAND)
  // makes canopy and understory agree; soft edges thin the stands out into the glades.
  flora: [
    { kinds: [['maple', 0.74, 0.2], ['ginkgo', 0.08, 2.2], ['cedar', 0.1, -1.4], ['pine', 0.08, -1.2]], clump: 38, per100m2: 1.4, minDist: 3.0,  // [foliage] 7a: 1.25/4.2 → 1.4/3.0 — a closed canopy in the stands, no plantation grid
     
      cover: { water: [0, 0], path: [0, 0.05] }, slopeMax: 0.46, mMin: 2.5, yMax: 100, patch: STAND, away: [{ pts: AVENUE, d: 9 }, { pts: gorge, d: 7 }],
      ages: [[0.42, 0.65, 0.22], [0.8, 1.15, 0.58], [1.2, 1.5, 0.2]], out: RINGS },
    { kind: 'maple', per100m2: 0.18, minDist: 7, cover: { water: [0, 0], path: [0, 0.05] }, slopeMax: 0.4, mMin: 3, s: [1.15, 1.45], yMax: 100, seed: 11,
      patch: { scale: 70, threshold: -0.35, seed: 5 }, away: [{ pts: AVENUE, d: 9 }, { pts: gorge, d: 7 }], out: RINGS },                       // lone veterans in the glades
    { kinds: [['pine', 0.7], ['cedar', 0.3]], per100m2: 0.9, minDist: 5, mMin: 3, slopeMax: 0.42, s: [0.75, 1.25], yMin: 92, away: [{ pts: AVENUE, d: 9 }], seed: 3,
      patch: { scale: 24, threshold: -0.2, soft: 0.3 } },                                                                              // pines on the rims
    { kinds: [['maple', 0.55], ['bush', 0.25], ['azalea', 0.2]], per100m2: 2.2, minDist: 2.6, cover: { water: [0, 0], sand: [0, 0.3] }, slopeMax: 0.5, mMin: 2,
      s: [0.45, 0.85], near: [{ pts: gorge, d: 16 }], away: [{ pts: gorge, d: 7.5 }], out: RINGS, seed: 21 },                                      // the stream-side band
    { kind: 'ginkgo', per100m2: 1.4, minDist: 6, slopeMax: 0.3, mMin: 3, s: [0.9, 1.3], cover: { path: [0, 0.05] }, in: [{ x: TEMPLE.x, z: TEMPLE.z, r: 34 }], out: [{ x: TEMPLE.x, z: TEMPLE.z, r: 15 }] },
    { kind: 'cedar', v: 3, per100m2: 12, minDist: 5.5, mMin: 3, slopeMax: 0.35, s: [1.0, 1.35], near: [{ pts: AVENUE, d: 6 }], away: [{ pts: AVENUE, d: 3.6 }] },
    // understory, under the stands only
    { kinds: [['azalea', 0.35], ['bush', 0.3], ['maple', 0.2], ['stump', 0.08], ['rock', 0.07]], per100m2: 1.6, minDist: 2, cover: { water: [0, 0], path: [0, 0.05] },
      slopeMax: 0.5, mMin: 2, s: [0.3, 0.75], yMax: 100, patch: STAND_IN, away: [{ pts: AVENUE, d: 4 }, { pts: gorge, d: 5 }], out: KNEEL, seed: 31 }, // [life] out: KNEEL
    { kind: 'fern', per100m2: 4, minDist: 1.1, cover: { water: [0, 0], path: [0, 0.05] }, slopeMax: 0.6, mMin: 1.5, s: [0.5, 1.0], patch: STAND_IN, seed: 33 },
    { kind: 'log', per100m2: 0.22, minDist: 7, cover: { water: [0, 0], path: [0, 0.02] }, slopeMax: 0.28, mMin: 4, s: [0.8, 1.2], yMax: 100, patch: STAND_IN, away: [{ pts: AVENUE, d: 6 }, { pts: gorge, d: 6 }], out: RINGS, seed: 37 },  // [land] 5b: fallen logs in the stands
    { kind: 'fern', per100m2: 3, minDist: 1.1, cover: { moss: [0.2, 1], water: [0, 0] }, slopeMax: 0.6, mMin: 1.5, s: [0.5, 1.0] },
    { kind: 'mushroom', per100m2: 0.8, minDist: 1.2, cover: { water: [0, 0], path: [0, 0.02] }, slopeMax: 0.4, mMin: 2, s: [0.5, 1.0], patch: { scale: 38, threshold: 0.1, seed: 71, shared: true }, seed: 35 },
    { kind: 'reed', per100m2: 8, minDist: 0.8, cover: { water: [0, 0.3], sand: [0.05, 1] }, mMin: 1, s: [0.5, 0.9], out: KNEEL }, // [life] out: KNEEL
    // glades: grass, drifts of flowers, a few bushes at the edges
    { kind: 'flower', per100m2: 5, minDist: 0.8, cover: { grass: [0.5, 1], path: [0, 0.02] }, slopeMax: 0.3, mMin: 2, patch: { scale: 9, threshold: 0.15, soft: 0.2 }, s: [0.5, 0.95], seed: 41 },
    { kind: 'pampas', per100m2: 1.5, minDist: 1.4, cover: { grass: [0.5, 1], path: [0, 0.02], water: [0, 0] }, slopeMax: 0.35, mMin: 2, patch: STAND_OUT, s: [0.6, 1.0], seed: 43 },
    { kind: 'bush', per100m2: 0.5, minDist: 2.4, cover: { water: [0, 0], path: [0, 0.05] }, slopeMax: 0.4, mMin: 2, s: [0.6, 1.0], patch: STAND_OUT, seed: 45 },
    { kind: 'rock', per100m2: 0.9, minDist: 2.2, cover: { rock: [0.3, 1] }, mMin: 0.6, s: [0.5, 1.6] },
    { kind: 'rock', per100m2: 0.25, minDist: 4, cover: { water: [0, 0], path: [0, 0.02] }, slopeMax: 0.5, mMin: 2, s: [0.9, 2.2], seed: 47 },                     // boulders in the wood
  ],
  props });
const isl = W.get('island', 'maple'), o = {};
// a small temple islet off the west bank, on the road to 雾松岭: one ginkgo, maples, a shrine
W.addIsland({ id: 'maple.isle', region: 'maple', kind: 'islet', x: -712, y: 36, z: -1068, rx: 26, rz: 22, rot: 0.9, hill: 3, depth: 34, keels: 2,
  features: [{ type: 'flat', x: -712, z: -1066, r: 6, blend: 5, pave: true }],
  flora: [{ kind: 'ginkgo', per100m2: 30, minDist: 8, mMin: 4, s: [1.2, 1.3], in: [{ x: -704, z: -1072, r: 3 }] }, { kind: 'maple', per100m2: 1.4, minDist: 4.5, mMin: 3, s: [0.7, 1.1], out: [{ x: -712, z: -1066, r: 8 }] },
    { kind: 'fern', per100m2: 2, minDist: 1.2, mMin: 1.5, s: [0.5, 0.9] }, { kind: 'rock', per100m2: 0.6, minDist: 2, mMin: 0.6, cover: { rock: [0.3, 1] }, s: [0.5, 1.2] }],
  props: [{ kind: 'shrine', x: -713, z: -1064, rot: 2.3, s: 0.6 }, { kind: 'lantern', x: -718, z: -1070, s: 0.8, lit: 'bell:maple.rock' }] });
const top = (x, z) => (W.sample(isl, x, z, o), o.m > 0 ? o.top : -Infinity);

// ---------------------------------------------------------------- roofed corridor bridges at three heights
const BRIDGES = [];
for (const [s, drop] of [[-128, 8], [-20, 8], [112, 12]]) {
  // deck y: below the lower bank lip by `drop`; ends where each bank reaches the deck
  const c = at(s, 0), yL = top(at(s, -46).x, at(s, -46).z), yR = top(at(s, 46).x, at(s, 46).z), y = Math.min(yL, yR) - drop;
  let tl = 0, tr = 0;
  while (tl > -90 && top(at(s, tl).x, at(s, tl).z) < y) tl -= 0.5;
  while (tr < 90 && top(at(s, tr).x, at(s, tr).z) < y) tr += 0.5;
  const a = at(s, tl - 1.5), b = at(s, tr + 1.5);
  props.push({ kind: 'bridge', x: a.x, z: a.z, to: { x: b.x, z: b.z }, w: 3.2, roof: true, yOff: 0.1 });
  props.push({ kind: 'lantern', x: at(s - 3, tl - 4).x, z: at(s - 3, tl - 4).z, s: 0.8, lit: 'bell:maple.bridge' }, { kind: 'lantern', x: at(s - 3, tr + 4).x, z: at(s - 3, tr + 4).z, s: 0.8, lit: 'bell:maple.bridge' });
  BRIDGES.push({ s, y, c, span: tr - tl });
}

// ---------------------------------------------------------------- water: falls between the pools, the river leaves as one fall
for (let i = 0; i < pools.length - 1; i++) {
  const A = pools[i], B = pools[i + 1], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  W.addFall({ id: 'maple.' + i, region: 'maple', kind: 'water', from: v(A.x + ux * (A.r + 1), A.level, A.z + uz * (A.r + 1)), to: v(B.x - ux * (B.r - 0.5), B.level, B.z - uz * (B.r - 0.5)), width: Math.min(A.r, B.r) * 0.55 });
}
let lipS = 200; for (; lipS < 300; lipS += 0.5) { const p = at(lipS, 0); W.sample(isl, p.x, p.z, o); if (o.m <= 0) break; }
const LIP = at(lipS, 0), last = pools[pools.length - 1];
W.addFall({ id: 'maple.lip', region: 'maple', kind: 'water', from: v(LIP.x + UX * 1.5, 29.2, LIP.z + UZ * 1.5), to: v(LIP.x + UX * 32, W.CLOUD_Y, LIP.z + UZ * 32), width: 9 });
W.addFall({ id: 'maple.run', region: 'maple', kind: 'water', from: v(last.x + UX * (last.r + 1), last.level, last.z + UZ * (last.r + 1)), to: v(LIP.x, 29.2, LIP.z), width: 5 });

// ---------------------------------------------------------------- bells
const MID = BRIDGES[1], ROCKP = pools[4];
W.addBell({ id: 'maple.bridge', region: 'maple', island: 'maple', name: '枫火谷', pos: v(MID.c.x, MID.y - 7, MID.c.z) });
W.addBell({ id: 'maple.fall', region: 'maple', island: 'maple', name: '枫火谷', pos: v(LIP.x + UX * 5.2, 14, LIP.z + UZ * 5.2) });
W.addFormation({ id: 'maple.rock', region: 'maple', island: 'maple', kind: 'boulder', path: [{ x: ROCKP.x + 1.5, y: ROCKP.level - 2.5, z: ROCKP.z, r: 2.8 }, { x: ROCKP.x + 1.8, y: ROCKP.level + 1.3, z: ROCKP.z - 0.4, r: 2.2 }] });
W.addBell({ id: 'maple.rock', region: 'maple', island: 'maple', name: '枫火谷', pos: v(ROCKP.x + 1.8, ROCKP.level + 9, ROCKP.z - 0.4) });
const bp = (id) => W.get('bell', id).pos;
const gz = (s, dy) => { const p = at(s, 0); return v(p.x, top(p.x, p.z) + dy, p.z); };
W.addLane({ id: 'maple.bridge-rock', a: 'maple.bridge', b: 'maple.rock', r: 8, pts: [bp('maple.bridge'), gz(10, 16), gz(45, 16), gz(68, 14), bp('maple.rock')] });
W.addLane({ id: 'maple.rock-fall', a: 'maple.rock', b: 'maple.fall', r: 8, pts: [bp('maple.rock'), gz(100, 15), gz(130, 16), gz(170, 15), gz(215, 13), v(LIP.x + UX * 26, 22, LIP.z + UZ * 26), v(LIP.x + UX * 14, 14, LIP.z + UZ * 14), bp('maple.fall')] });
W.addLane({ id: 'maple.fall-bridge', a: 'maple.fall', b: 'maple.bridge', r: 8, pts: [bp('maple.fall'), v(LIP.x + UX * 40, 40, LIP.z + UZ * 40), v(at(150, 0).x, 115, at(150, 0).z), v(at(40, 0).x, 112, at(40, 0).z), gz(0, 26), bp('maple.bridge')] });

// ---------------------------------------------------------------- people, lamps, loops, rings, notes
{ // 题叶人 kneels on the bank of the second pool, writing on leaves and setting them on the water
  // [life] round 6a: on the pool's own sand bank (was 2.4 m beyond r from the gorge axis, not from the pool: 6 m back in
  // knee-high grass, hidden from every approach) — 0.8 m from the water, a 2.2 m clearing round her
  const P = pools[1], a = { x: P.x - PX * (P.r + 0.8) + UX * 1.5, z: P.z - PZ * (P.r + 0.8) + UZ * 1.5 };
  KNEEL.push({ x: a.x, z: a.z, r: 5 }); RINGS.push({ x: a.x, z: a.z, r: 5 }); // [cast] 8a: 2.2 → 5 m, a maple stood 1.5 m off
  // [orch] 8r: on a flat stone whose top stands a hand above the water: the folded bank under her lies below its level
  const wy = P.level; props.push({ kind: 'slab', x: a.x, y: wy + 0.15, z: a.z, rot: TH, onWater: true });
  W.addNpc({ id: 'maple.tiye', who: 'tiye', region: 'maple', island: 'maple', pos: v(a.x, wy + 0.37, a.z), yaw: TH + Math.PI / 2, pose: 'kneel',
    gate: 'maplegate' }); // [ways] her gate is the gorge over her pool (below)
  // [ways] 题叶人's gate: the stream gorge between the spring and the upper bridge — walls on both sides, the red leaves
  // follow your wake down the narrow; the 风径 course threads it (a course run never starts a duel)
  const A = gz(-106, 30);   // over the treetops of the gorge floor, under its rims
  W.addGate({ id: 'maplegate', name: root.WB.text.t('place.gate.maple'), boss: 'tiye', region: 'maple', arena: { x: A.x, y: A.y, z: A.z, r: 110 }, trigger: 32, leash: 380,
    spawn: v(A.x, A.y + 10, A.z), bells: ['maple.bridge', 'maple.fall', 'maple.rock'], npc: 'maple.tiye' });
}
// stone lanterns along the east rim path: a lamp row looking down into the gorge
const lampPts = [];
for (let s = -150; s <= 150; s += 30) { const p = at(s, 46); lampPts.push({ x: p.x, z: p.z, rot: TH }); }
const row = W.addRow({ id: 'maple.rim', region: 'maple', island: 'maple', pts: lampPts, s: 0.85, reward: 'charge' });
for (const q of row.props) props.push(q);
W.rowY(row);
for (const [i, s, t] of [[0, -60, 84], [1, 110, -80]]) { const p = at(s, t); W.addPatch({ id: 'maple.bf' + i, region: 'maple', island: 'maple', kind: 'bellflower', pos: v(p.x, top(p.x, p.z) + 1.5, p.z), r: 7, n: 12 }); }
// 风径 down the gorge, from the spring to the waterfall and out over the cloud sea
const ringPts = [];
for (const s of [-190, -140, -80, -20, 40, 100, 160, 220]) ringPts.push(gz(s, s === -20 ? 9 : 13));
ringPts.push(v(LIP.x + UX * 40, 8, LIP.z + UZ * 40));
W.addCourse({ id: 'maple.gorge', region: 'maple', r: 9, pts: ringPts });
W.addNote({ id: 'maple.bridge', region: 'maple', pos: v(BRIDGES[0].c.x, BRIDGES[0].y + 4, BRIDGES[0].c.z), text: '桥上看是一谷的红，桥下看是一线天。', draft: true });
W.addNote({ id: 'maple.leaf', region: 'maple', pos: gz(-110, 6), text: '叶子顺水往下走，风却把它往上吹。', draft: true });
W.addNote({ id: 'maple.lip', region: 'maple', pos: v(LIP.x - UX * 6, 36, LIP.z - UZ * 6), text: '整条溪走到这里，一步迈进了云里。', draft: true });
// [ways] updrafts: beside the river's fall off the lip (spray and rising air), and out of the gorge's lower bowl
{ const f = W.get('fall', 'maple.lip'); W.addDraft({ id: 'maple.lip', region: 'maple', pos: v(f.to.x + UX * 6, W.FLOOR_Y, f.to.z + UZ * 6), r: 18, h: 130, v: 12 }); }
{ const p = gz(134, 4); W.addDraft({ id: 'maple.gorge', region: 'maple', pos: p, r: 12, h: 110, v: 9 }); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
