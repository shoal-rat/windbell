/* Region: 月门群岛 (home). The five isles of the original prototype at 1.6× spacing.
   Layout, ids and bell positions are fixed (docs/DESIGN.md §4.4): the final spell of the gate
   fight leaves a safe wind column at each rung bell, so their distances from the gate are tuned.
   Each isle is designed from a real place (DESIGN §4.2): 山门 = Fushimi Inari torii tunnel + Kurama
   stone stairs · 青竹渡 = Sagano / Anji moso grove · 月影池 = Huanglong travertine pools ·
   高风台 = Zhangjiajie sandstone pillars · 月门 = Tianmen cave arch. Feature coords are world x/z/y. */
(function (root) {
'use strict';
const W = root.WB.world, v = root.WB.math.v;
const PI = Math.PI;

W.addRegion({ id: 'home', name: '月门群岛', x: 0, z: -10, r: 330, y: 0 });

// ---------------------------------------------------------------- 山门 start
const S_AXIS = [{ x: 0, z: -200 }, { x: 0, z: -116 }];        // [world] corridor sight line (spawn → lookout)
const S_MEADOW = [{ x: 28, z: -204 }, { x: 28, z: -154 }];    // [world] open meadow east of the corridor
const S_STAND = { scale: 24, threshold: -0.24, seed: 61, shared: true, soft: 0.25 };   // [foliage] 7a: the wood's stands (山门)
const S_SHADE = { scale: 24, threshold: 0.04, seed: 61, shared: true };                // [foliage] 7a: their cores (ferns)
{
  const spine = [{ x: 0, z: -163 }, { x: 1.2, z: -152 }, { x: -1.0, z: -140 }, { x: 0.6, z: -130 }, { x: 0, z: -123 }];
  const props = [];
  // 千本鸟居: dense torii tunnel from the landing stairs to the north lookout
  const walk = [{ x: 0, z: -173 }].concat(spine);
  W.along(walk, 4.2, (x, z, yaw) => props.push({ kind: 'torii', x, z, rot: yaw, s: 1.05, glow: true }), 1.5);
  // stone lanterns both sides: the first two pairs always burn, the rest are a lamp row (灯路) that lights lamp by lamp
  // as the traveller first flies up the corridor  // [world]
  const side = { '-1': [], '1': [] };
  for (const sd of [-1, 1]) W.along(W.offsetLine(walk, sd * 3.4), 8.5, (x, z, yaw) => side[sd].push({ x, z, rot: yaw }), 3);
  for (let i = 0; i < 2; i++) for (const sd of [-1, 1]) props.push(Object.assign({ kind: 'lantern', s: 0.9, lit: 'always' }, side[sd][i]));
  const corridorPts = [];
  for (let i = 2; i < side['-1'].length; i++) corridorPts.push(side['-1'][i], side['1'][i]);
  const corridor = W.addRow({ id: 'home.corridor', region: 'home', island: 'start', pts: corridorPts, s: 0.9 });
  for (const q of corridor.props) props.push(q);
  props.push({ kind: 'lantern', x: -6.5, z: -184, s: 1.1, lit: 'always' }, { kind: 'lantern', x: 6.5, z: -184, s: 1.1, lit: 'always' });
  props.push({ kind: 'stele', x: 4.5, z: -121, rot: PI, s: 1 }, { kind: 'shrine', x: -16, z: -146, rot: PI / 2, s: 0.9 });
  props.push({ kind: 'flags', x: -9, z: -203, to: { x: 9, z: -203 }, yOff: 3.5 });   // [orch] 8s: behind the landing, not at z -190: there it hung before the camera that follows her
  props.push({ kind: 'stele', x: 33, z: -150, rot: 2.6, s: 0.8 });  // [world] at the north end of the meadow
  W.addIsland({ id: 'start', region: 'home', name: '山门', kind: 'shrine', x: 0, y: 0, z: -174, rx: 50, rz: 60, hill: 3, depth: 46, sq: 2.2, wob: 0.1,
    lobes: [{ a: -0.7, d: 0.62, r: 0.3 }], bays: [{ a: 2.5, d: 1.02, r: 0.18 }], keels: 2,
    features: [
      { type: 'mound', x: 0, z: -148, r: 42, h: 5 },
      { type: 'flat', x: 0, z: -185, r: 9, y: 2.6, blend: 6, pave: true },
      { type: 'stairs', from: { x: 0, z: -176, y: 2.6 }, to: { x: 0, z: -163 }, w: 4, steps: 9 },
      { type: 'path', pts: spine, w: 4, blend: 3, pave: true },
      { type: 'flat', x: 0, z: -121, r: 5.5, blend: 4, pave: true },
    ],
    // [foliage] 7a: S_STAND / S_SHADE — one stand field for the wood behind the cherries (cedars gather, the floor's ferns under them)
    // [world] spawn composition: the corridor axis is clear of trunks and crowns; cherries frame it (5.5–13 m off the
    // axis), cedars stand back (≥ 16 m) and thin; the east meadow (50 × 14 m) is pure grass and flowers.
    flora: [
      { kind: 'sakura', per100m2: 1.1, minDist: 3.8, cover: { path: [0, 0.04] },  // [foliage] 7a: minDist 5.2 → 3.8 (looser, not a grid)
        slopeMax: 0.35, mMin: 3, s: [0.85, 1.2], near: [{ pts: S_AXIS, d: 13 }], away: [{ pts: S_AXIS, d: 5.5 }, { pts: S_MEADOW, d: 9 }], out: [{ x: 0, z: -201, r: 15 }] },
      { kinds: [['cedar', 0.8, -0.8], ['sakura', 0.2, 2]], clump: 26, per100m2: 0.85, minDist: 4.2, cover: { path: [0, 0.04] }, slopeMax: 0.35, mMin: 3, ages: [[0.5, 0.7, 0.25], [0.8, 1.2, 0.6], [1.25, 1.45, 0.15]], away: [{ pts: S_AXIS, d: 16 }, { pts: S_MEADOW, d: 11 }], patch: S_STAND },  // [land] ages, clumps · [foliage] 7a: in stands (S_STAND), closer
      { kinds: [['stump', 0.25], ['mushroom', 0.45], ['rock', 0.3]], per100m2: 0.7, minDist: 1.8, cover: { path: [0, 0.03] }, slopeMax: 0.4, mMin: 2.5, s: [0.5, 1.0], away: [{ pts: S_AXIS, d: 6 }, { pts: S_MEADOW, d: 10 }], seed: 19 },  // [land] the floor of the wood
      { kind: 'log', per100m2: 0.12, minDist: 8, cover: { path: [0, 0.02] }, slopeMax: 0.25, mMin: 4, s: [0.8, 1.1], away: [{ pts: S_AXIS, d: 8 }, { pts: S_MEADOW, d: 12 }], out: [{ x: 0, z: -201, r: 18 }], seed: 23 },  // [land] 5b: fallen logs in the wood
      { kind: 'birch', per100m2: 0.5, minDist: 5, mMin: 4, slopeMax: 0.3, s: [0.8, 1.1], in: [{ x: -26, z: -205, r: 13 }] },
      { kind: 'fern', per100m2: 2.5, minDist: 1.2, cover: { path: [0, 0.05], moss: [0.1, 1] }, slopeMax: 0.45, mMin: 1.5, s: [0.6, 1.1], away: [{ pts: S_MEADOW, d: 8 }, { pts: S_AXIS, d: 3.2 }], patch: S_SHADE },  // [foliage] 7a: ferns in the stands' shade only
      { kind: 'bush', per100m2: 0.6, minDist: 2.4, cover: { path: [0, 0.05] }, slopeMax: 0.4, mMin: 2, patch: { scale: 14, threshold: 0.1 }, s: [0.6, 1.0], away: [{ pts: S_MEADOW, d: 9 }, { pts: S_AXIS, d: 4 }] },
      { kind: 'flower', per100m2: 3, minDist: 0.8, cover: { grass: [0.45, 1], path: [0, 0.03] }, slopeMax: 0.25, patch: { scale: 10, threshold: 0.25 }, s: [0.5, 0.9], away: [{ pts: S_MEADOW, d: 7 }] },
      { kind: 'flower', per100m2: 9, minDist: 0.7, cover: { path: [0, 0.03] }, slopeMax: 0.3, patch: { scale: 7, threshold: -0.15 }, s: [0.5, 1.0], near: [{ pts: S_MEADOW, d: 7 }], seed: 3 },
      { kind: 'rock', per100m2: 0.4, minDist: 2.5, cover: { rock: [0.35, 1] }, mMin: 0.6, s: [0.5, 1.3], away: [{ pts: S_MEADOW, d: 7 }] },
    ],
    props });
  W.rowY(corridor);  // [world]
}

// ---------------------------------------------------------------- 青竹渡 bamboo
{
  const east = [{ x: -26, z: -61 }, { x: -37, z: -56 }, { x: -49, z: -65 }, { x: -61, z: -57 }, { x: -72, z: -63 }];
  const west = [{ x: -92, z: -58 }, { x: -101, z: -47 }, { x: -110, z: -40 }];
  const south = [{ x: -86, z: -69 }, { x: -96, z: -80 }, { x: -108, z: -84 }];
  const GLADES = [{ x: -64, z: -92, r: 10 }, { x: -100, z: -18, r: 9 }, { x: -44, z: -80, r: 7 }];  // [foliage] 7a: glades in the grove (grass, flowers)
  const clear = [{ x: -82, z: -61, r: 8.5 }, { x: -112, z: -38, r: 6 }, { x: -110, z: -86, r: 6 }, { x: -56, z: -36, r: 6 }, { x: -122, z: -62, r: 7 }];  // [world] last: glowing-bamboo glade
  const props = [];
  for (const line of [east, west, south]) for (const side of [-1.7, 1.7]) {
    const off = W.offsetLine(line, side); let prev = null;
    W.along(off, 3.2, (x, z) => { if (prev) props.push({ kind: 'fence', x: prev.x, z: prev.z, to: { x, z } }); prev = { x, z }; });
  }
  props.push({ kind: 'bridge', x: -27, z: -61, to: { x: -8, z: -61 }, w: 2.4, piles: true, yOff: 0.15 });
  props.push({ kind: 'lantern', x: -29, z: -58.5, s: 0.8, lit: 'bell:bamboo' }, { kind: 'lantern', x: -29, z: -63.5, s: 0.8, lit: 'bell:bamboo' });
  props.push({ kind: 'paperlantern', x: -9.5, z: -59.6, yOff: 0.15, s: 1.0, lit: 'flag:home.wisp' });  // [world] the wisps' lantern at the jetty end
  props.push({ kind: 'torii', x: -74, z: -62.5, rot: -PI / 2, s: 0.95, glow: true });
  for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.3; props.push({ kind: 'paperlantern', x: -82 + Math.sin(a) * 6.5, z: -61 + Math.cos(a) * 6.5, yOff: 2.2, s: 0.8, lit: 'bell:bamboo' }); }
  props.push({ kind: 'hut', x: -113, z: -36, rot: 2.6, s: 0.9 }, { kind: 'stele', x: -109, z: -87, rot: 0.5 }, { kind: 'shrine', x: -57, z: -34, rot: PI * 0.9, s: 0.6 });
  W.addIsland({ id: 'bamboo', region: 'home', name: '青竹渡', kind: 'bamboo', x: -83, y: 6, z: -61, rx: 62, rz: 58, hill: 5, depth: 58, sq: 2.1, wob: 0.14,
    lobes: [{ a: 2.3, d: 0.7, r: 0.32 }], bays: [{ a: -2.2, d: 1.05, r: 0.2 }], keels: 3,
    features: [
      { type: 'mound', x: -95, z: -55, r: 45, h: 4 },
      { type: 'flat', x: -82, z: -61, r: 7, blend: 5, wob: 0.15 },
      { type: 'path', pts: east.concat([{ x: -78, z: -61 }]), w: 2.4, blend: 2.5, pave: true },
      { type: 'path', pts: [{ x: -86, z: -60 }].concat(west), w: 2.2, blend: 2.5, pave: true },
      { type: 'path', pts: south, w: 2.2, blend: 2.5, pave: true },
      { type: 'flat', x: -112, z: -38, r: 5, blend: 4, wob: 0.2 },
      { type: 'flat', x: -110, z: -86, r: 5, blend: 4, wob: 0.2 },
    ],
    flora: [
      // [foliage] 7a: the grove broken from above — two more glades (GLADES), the walks kept open 3 m each side, the stand edge thinning
      { kind: 'bamboo', per100m2: 26, minDist: 0.95, cover: { path: [0, 0.04] }, slopeMax: 0.5, mMin: 2.2, patch: { scale: 7.5, threshold: 0.02, soft: 0.08 }, s: [0.8, 1.25], out: clear.concat(GLADES), away: [{ pts: east, d: 3 }, { pts: west, d: 3 }, { pts: south, d: 3 }] },  // [foliage]  // [flora] 8a: loose groups with room to walk and fly between (patch 22 → 7.5 m)
      { kind: 'bamboo', per100m2: 5, minDist: 1.6, cover: { path: [0, 0.02] }, slopeMax: 0.5, mMin: 1.5, s: [0.45, 0.7], patch: { scale: 7.5, threshold: -0.05, soft: 0.08 }, out: clear.concat(GLADES), seed: 5 },  // [foliage] out: GLADES  // [flora] 8a: the young ones at the skirts of the groups
      { kind: 'fern', per100m2: 2, minDist: 1.2, cover: { path: [0, 0.05] }, slopeMax: 0.45, mMin: 1.5, patch: { scale: 9, threshold: 0.1 }, s: [0.5, 0.9] },
      { kind: 'mushroom', per100m2: 0.8, minDist: 1, cover: { moss: [0.2, 1], path: [0, 0.02] }, mMin: 2, s: [0.4, 0.8] },
      { kind: 'flower', per100m2: 4, minDist: 0.8, cover: { path: [0, 0.03] }, in: clear.concat(GLADES), s: [0.5, 0.9] },  // [foliage] + GLADES
      { kind: 'rock', per100m2: 0.3, minDist: 2.5, cover: { rock: [0.35, 1] }, mMin: 0.6, s: [0.5, 1.2] },
    ],
    props });
}

// ---------------------------------------------------------------- 月影池 pond (travertine pools stepping down to the east rim)
const P_MEADOW = [{ x: 44, z: -56 }, { x: 46, z: -8 }];       // [world] open meadow on the west shoulder
const P_TRELLIS = [{ x: 66, z: -34 }, { x: 78, z: -38 }];     // [world] wisteria walk beside the top pools
{
  const pools = [
    { x: 84, z: -20, r: 10, level: 6.2 },
    { x: 104, z: -6, r: 6, level: 4.9 },
    { x: 102, z: -33, r: 8, level: 4.4 },
    { x: 120, z: -22, r: 8, level: 2.7 },
    { x: 134, z: -36, r: 6.5, level: 1.2 },
    { x: 150, z: -27, r: 5, level: -0.4 },
  ].map((p) => Object.assign({ type: 'pool', rim: 1.5, depth: 1.0, blend: 4, wob: 0.16 }, p));
  const props = [];
  props.push({ kind: 'bridge', x: 93.5, z: -27.5, to: { x: 99.5, z: -27 }, w: 1.6, yOff: 0.3 });
  props.push({ kind: 'stele', x: 70, z: -30, rot: 1.2 }, { kind: 'boat', x: 84, z: -17, rot: 0.6, s: 0.8, onWater: true });
  for (const [x, z] of [[72, -8], [96, -44], [114, -40], [126, -12], [139, -18]]) props.push({ kind: 'lantern', x, z, s: 0.8, lit: 'bell:pond' });
  W.addIsland({ id: 'pond', region: 'home', name: '月影池', kind: 'pond', x: 88, y: -4, z: -22, rx: 64, rz: 60, hill: 2, depth: 52, sq: 2, wob: 0.11,
    lobes: [{ a: -0.25, d: 0.75, r: 0.33 }, { a: 2.6, d: 0.55, r: 0.35 }], keels: 2,
    features: [{ type: 'mound', x: 66, z: -16, r: 82, h: 11 }].concat(pools),
    flora: [
      { kinds: [['willow', 0.45], ['sakura', 0.55]], per100m2: 0.75, minDist: 4.2, patch: { scale: 26, threshold: -0.12, seed: 63, soft: 0.3 },  // [foliage] 7a: in groups, not spaced evenly
        cover: { water: [0, 0], sand: [0, 0.2], path: [0, 0.05] }, slopeMax: 0.3, mMin: 4, ages: [[0.55, 0.75, 0.25], [0.85, 1.2, 0.75]], away: [{ pts: P_MEADOW, d: 10 }, { pts: P_TRELLIS, d: 5 }], out: [{ x: 74, z: -64, r: 12 }, { x: 66.4, z: -13.4, r: 5.5 }, { x: 71, z: -28.8, r: 5 }, { x: 62, z: -21, r: 4 }] },  // [land] ages · [foliage] out: the bank willows' room
      { kind: 'willow', per100m2: 60, minDist: 1.2, mMin: 3, slopeMax: 0.35, cover: { water: [0, 0], path: [0, 0.05] }, s: [1.0, 1.25], in: [{ x: 67, z: -13.75, r: 0.8 }, { x: 71.5, z: -28.5, r: 0.8 }, { x: 94, z: -13, r: 0.8 }, { x: 111, z: -30, r: 0.8 }] },  // (one candidate each: circles picked so exactly one cell point lands in each)  // [foliage] 7a: old willows on the pools' banks, their curtains over the water
      { kind: 'wisteria', per100m2: 30, minDist: 4.2, mMin: 3, slopeMax: 0.35, cover: { water: [0, 0] }, s: [0.9, 1.1], near: [{ pts: P_TRELLIS, d: 1.6 }] },  // [world]
      { kind: 'birch', per100m2: 1.2, minDist: 4.5, mMin: 4, slopeMax: 0.3, s: [0.8, 1.15], in: [{ x: 74, z: -64, r: 12 }] },  // [world]
      { kind: 'reed', per100m2: 14, minDist: 0.7, cover: { water: [0, 0.35], sand: [0.05, 1] }, mMin: 1, s: [0.6, 1.1] },
      { kind: 'lotus', per100m2: 6, minDist: 1.4, cover: { water: [0.98, 1] }, onWater: true, patch: { scale: 6, threshold: -0.1 }, s: [0.6, 1.2] },
      { kind: 'flower', per100m2: 3.5, minDist: 0.8, cover: { grass: [0.4, 1] }, slopeMax: 0.3, patch: { scale: 11, threshold: 0.15 }, s: [0.5, 0.9], away: [{ pts: P_MEADOW, d: 7 }] },
      { kind: 'flower', per100m2: 9, minDist: 0.7, slopeMax: 0.3, patch: { scale: 7, threshold: -0.15 }, s: [0.5, 1.0], near: [{ pts: P_MEADOW, d: 7 }], seed: 3 },  // [world] meadow
      { kind: 'bush', per100m2: 0.5, minDist: 2.4, cover: { grass: [0.3, 1], water: [0, 0] }, slopeMax: 0.35, mMin: 3, s: [0.6, 1], away: [{ pts: P_MEADOW, d: 9 }] },
      { kind: 'rock', per100m2: 0.5, minDist: 2, cover: { rock: [0.3, 1] }, mMin: 0.6, s: [0.4, 1.1] },
    ],
    props });
  // thin falls between the pools, and the lowest pool spilling over the east rim into the cloud sea
  const isl = W.get('island', 'pond'), o = {};
  for (let i = 0; i < pools.length - 1; i++) {
    const a = pools[i], b = pools[i === 0 ? 2 : i === 1 ? 3 : i + 1];
    if (i === 1) continue; // side pool drains into pool 4 under the path; no visible fall
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    W.addFall({ id: 'pond.' + i, region: 'home', kind: 'water', from: v(a.x + ux * (a.r + 0.8), a.level, a.z + uz * (a.r + 0.8)),
      to: v(b.x - ux * (b.r - 0.5), b.level, b.z - uz * (b.r - 0.5)), width: Math.min(a.r, b.r) * 0.6 });
  }
  const last = pools[pools.length - 1];
  let fx = last.x, fz = last.z;
  for (let s = 0; s < 40; s += 0.25) { W.sample(isl, last.x + s, last.z, o); if (o.m <= 0) { fx = last.x + s; break; } }
  W.addFall({ id: 'pond.spill', region: 'home', kind: 'water', from: v(fx, last.level, fz), to: v(fx + 4, W.CLOUD_Y, fz - 2), width: 5 });
}

// ---------------------------------------------------------------- 高风台 tower (stepped mound + sandstone pillars)
{
  W.addIsland({ id: 'tower', region: 'home', name: '高风台', kind: 'tower', x: -62, y: 14, z: 62, rx: 46, rz: 46, hill: 3, depth: 70, sq: 2, wob: 0.1,
    lobes: [{ a: 2.5, d: 0.6, r: 0.3 }], keels: 1,
    features: [
      { type: 'terraces', x: -62, z: 62, r: 31, h: 15, steps: 5, wob: 0.18 },
      { type: 'stairs', from: { x: -61, z: 22 }, to: { x: -61.5, z: 43 }, w: 3, steps: 16, blend: 1.5 },
    ],
    flora: [
      { kinds: [['pine', 0.75, -0.5], ['cedar', 0.25, 1.6]], clump: 22, per100m2: 0.6, minDist: 5, cover: { path: [0, 0.05] }, slopeMax: 0.3, mMin: 3, patch: { scale: 20, threshold: -0.2, soft: 0.25 }, ages: [[0.45, 0.65, 0.25], [0.75, 1.1, 0.55], [1.15, 1.35, 0.2]] },  // [land]
      { kind: 'bush', per100m2: 1.2, minDist: 2, cover: { path: [0, 0.05], rock: [0, 0.6] }, slopeMax: 0.4, mMin: 2, s: [0.5, 1] },
      { kind: 'fern', per100m2: 1.5, minDist: 1.3, cover: { moss: [0.15, 1], path: [0, 0.05] }, slopeMax: 0.5, mMin: 1.5, s: [0.5, 0.9] },
      { kind: 'rock', per100m2: 1.2, minDist: 2, cover: { rock: [0.25, 1], path: [0, 0.05] }, mMin: 0.6, s: [0.5, 1.6] },
    ],
    props: [
      { kind: 'lantern', x: -63.8, z: 21, s: 0.9, lit: 'bell:tower' }, { kind: 'lantern', x: -58.2, z: 21, s: 0.9, lit: 'bell:tower' },
      { kind: 'flags', x: -70, z: 44, to: { x: -54, z: 44 }, yOff: 6.8 },
      { kind: 'pagoda', x: -27, z: 63, rot: -Math.PI / 2, s: 1.15, tiers: 5 },  // [world] 5-tier pagoda on the east terrace
      { kind: 'lantern', x: -33, z: 57, s: 0.8, lit: 'bell:tower' }, { kind: 'lantern', x: -33, z: 69, s: 0.8, lit: 'bell:tower' },
    ] });
  const SEAT0 = [{ x: -62, z: 59.5, r: 2.6 }]; // [cast] 8a: 列子 floats here: no bush under him
  const capFlora = [
    { kind: 'pine', per100m2: 1.8, minDist: 4, mMin: 1.2, slopeMax: 0.35, s: [0.7, 1.1] },  // [flora] 8a: fewer, larger
    { kind: 'bush', per100m2: 4, minDist: 1.4, mMin: 0.8, s: [0.4, 0.8], out: SEAT0 },
    { kind: 'fern', per100m2: 4, minDist: 1, mMin: 0.6, s: [0.4, 0.7], out: SEAT0 },
  ];
  const isl = W.get('island', 'tower'), o = {};
  const ground = (x, z) => (W.sample(isl, x, z, o), o.top);
  const pil = [
    ['tower.p0', -62, 62, 58, 5.6], ['tower.p1', -85, 70, 40, 4.4], ['tower.p2', -75, 90, 47, 5.0],
    ['tower.p3', -46, 88, 34, 4.0], ['tower.p4', -89, 47, 30, 3.8],
  ];
  for (const [id, x, z, top, r] of pil) {
    const base = ground(x, z) - 4;
    W.addPillar({ id, region: 'home', x, z, top, height: top - base, r, taper: 0.88, capFlora,
      profile: [[0, 1.3], [0.12, 1.06], [0.45, 0.95], [0.75, 0.92], [0.92, 0.9], [1, 0.88]] });
  }
}

// ---------------------------------------------------------------- 月门 gate (round arena, Tianmen-style arch on the north rim)
const G_MEADOW = [{ x: -29, z: 116 }, { x: -31, z: 160 }];    // [world] open meadow west of the arena (outside the 37 m trigger)
{
  const props = [];
  W.ring(16, 136, 24.5, 12, PI / 12, (x, z, a) => props.push({ kind: 'post', x, z, rot: a, h: 2.4, s: 1 }));
  W.ring(16, 136, 27.5, 8, PI / 8, (x, z, a) => props.push({ kind: 'lantern', x, z, rot: a, s: 1, lit: 'always' }));
  props.push({ kind: 'torii', x: 16, z: 186, rot: 0, s: 3.3, glow: true });
  props.push({ kind: 'lantern', x: 11, z: 168, s: 1.1, lit: 'always' }, { kind: 'lantern', x: 21, z: 168, s: 1.1, lit: 'always' });
  props.push({ kind: 'lantern', x: 11.5, z: 80, s: 1, lit: 'always' }, { kind: 'lantern', x: 20.5, z: 80, s: 1, lit: 'always' });
  props.push({ kind: 'stairs', x: 16, z: 79, to: { x: 16, z: 113 }, w: 6, steps: 16 });
  props.push({ kind: 'stele', x: 5, z: 188, rot: 0, s: 1.2 });
  // [world] strung paper lanterns across the approach stairs, and along the path to the arch
  for (const z of [85, 95, 105]) props.push({ kind: 'paperlantern', x: 10.5, z, to: { x: 21.5, z: z + 1 }, yOff: 4.4, s: 1, lit: 'always' });
  for (const z of [162, 174]) props.push({ kind: 'paperlantern', x: 10, z, to: { x: 22, z }, yOff: 4.8, s: 1.1, lit: 'always' });
  W.addIsland({ id: 'gate', region: 'home', name: '月门', kind: 'boss', x: 16, y: 8, z: 136, rx: 68, rz: 64, hill: 3, depth: 64, sq: 2.15, wob: 0.1,
    lobes: [{ a: PI / 2, d: 0.72, r: 0.36 }], bays: [{ a: -0.4, d: 1.0, r: 0.16 }, { a: -2.38, d: 1.02, r: 0.24 }], keels: 3,
    features: [
      { type: 'flat', x: 16, z: 186, r: 10, y: 11.5, blend: 6 },
      { type: 'path', pts: [{ x: 16, z: 158, y: 13 }, { x: 16, z: 172 }, { x: 16, z: 186, y: 11.5 }], w: 6, blend: 3, pave: true },
      { type: 'stairs', from: { x: 16, z: 77 }, to: { x: 16, z: 113, y: 13 }, w: 6, steps: 16, blend: 2 },
      { type: 'flat', x: 16, z: 136, r: 22, y: 13, blend: 8, pave: true },
    ],
    flora: [
      { kinds: [['sakura', 0.6, 0.6], ['pine', 0.25, -1.2], ['maple', 0.15, 0.4]], clump: 30, per100m2: 0.5, minDist: 6, cover: { path: [0, 0.03] }, slopeMax: 0.3, mMin: 4, ages: [[0.55, 0.75, 0.25], [0.85, 1.2, 0.75]], out: [{ x: 16, z: 136, r: 34 }, { x: 16, z: 186, r: 16 }], away: [{ pts: G_MEADOW, d: 10 }] },  // [land] ages
      { kind: 'bush', per100m2: 0.6, minDist: 2.2, cover: { path: [0, 0.03] }, slopeMax: 0.4, mMin: 2, out: [{ x: 16, z: 136, r: 29 }], s: [0.6, 1.1], away: [{ pts: G_MEADOW, d: 9 }] },
      { kind: 'flower', per100m2: 3, minDist: 0.8, cover: { grass: [0.45, 1], path: [0, 0.03] }, slopeMax: 0.25, patch: { scale: 12, threshold: 0.2 }, out: [{ x: 16, z: 136, r: 28 }], s: [0.5, 0.9], away: [{ pts: G_MEADOW, d: 7 }] },
      { kind: 'flower', per100m2: 9, minDist: 0.7, cover: { path: [0, 0.03] }, slopeMax: 0.3, patch: { scale: 7, threshold: -0.15 }, s: [0.5, 1.0], near: [{ pts: G_MEADOW, d: 7 }], seed: 3 },  // [world] meadow
      { kind: 'rock', per100m2: 0.4, minDist: 2.5, cover: { rock: [0.35, 1] }, mMin: 0.6, s: [0.5, 1.3] },
    ],
    props });
  // the great arch: legs buried at x = 16 ± 22, axis N–S, opening ≈ 30 m wide × 38 m high above the ground (y ≈ 11.5)
  { // vertical legs, round crown (Tianmen: a tall portal); centreline half-width 21.5 m, legs buried at y 4
    const path = [{ x: -5.5, y: 4, z: 186, r: 8 }, { x: -5.5, y: 20, z: 186, r: 7 }];
    for (let i = 0; i <= 8; i++) { const a = Math.PI - i * Math.PI / 8; path.push({ x: 16 + Math.cos(a) * 21.5, y: 34 + Math.sin(a) * 21.5, z: 186, r: 5.4 + 1.2 * Math.abs(Math.cos(a)) }); }
    path.push({ x: 37.5, y: 20, z: 186, r: 7 }, { x: 37.5, y: 4, z: 186, r: 8 });
    W.addFormation({ id: 'moonarch', region: 'home', kind: 'arch', path });
  }
  // [world] 天门洞: the arch is a hole worn through a rock wall, not a hoop on a lawn. Two more rings make the cave
  // ~22 m deep (same opening); shoulders run down off the island edge on both sides; a broken crest with two horns
  // tops the wall; fallen blocks lie at its feet (outside the arena circle and the approach path).
  for (const [k, dz, r0] of [[1, -6, 7.4], [2, 6, 7.2]]) {
    const z = 186 + dz, path = [{ x: -5.5, y: -16, z, r: 9.5 }, { x: -5.5, y: 20, z, r: 8.2 }];
    for (let i = 0; i <= 8; i++) { const a = Math.PI - i * Math.PI / 8; path.push({ x: 16 + Math.cos(a) * 21.5, y: 34 + Math.sin(a) * 21.5, z, r: r0 + 0.8 * Math.abs(Math.cos(a)) }); }
    path.push({ x: 37.5, y: 20, z, r: 8.2 }, { x: 37.5, y: -16, z, r: 9.5 });
    W.addFormation({ id: 'moonarch.ring' + k, region: 'home', kind: 'arch', path, seed: 811 + k });
  }
  const R = (id, kind, pts, extra) => W.addFormation(Object.assign({ id: 'moonarch.' + id, region: 'home', kind, path: pts.map(([x, y, z, r]) => ({ x, y, z, r })) }, extra || {}));
  R('west', 'arch', [[-6, 46, 186, 9], [-20, 30, 188, 12.5], [-34, 10, 190, 13], [-46, -18, 192, 10], [-52, -46, 193, 5]], { ends: 'round' });
  R('east', 'arch', [[38, 46, 186, 9], [52, 30, 188, 12.5], [66, 10, 190, 13], [78, -18, 192, 10], [84, -46, 193, 5]], { ends: 'round' });
  R('crest0', 'arch', [[-12, 50, 185, 6], [0, 61, 186, 7.5], [12, 64, 187, 6.5], [18, 62, 186, 4.5]], { ends: 'round' });
  R('crest1', 'arch', [[27, 60, 186, 4], [36, 61, 187, 6.5], [46, 50, 186, 6]], { ends: 'round' });
  // lumps on the shoulders so they read as broken rock, not tubes
  R('lumpW0', 'boulder', [[-24, 30, 184, 9], [-27, 36, 186, 7]]); R('lumpW1', 'boulder', [[-40, 4, 193, 9], [-43, 10, 194, 6.5]]);
  R('lumpE0', 'boulder', [[56, 28, 184, 9], [59, 35, 187, 7]]); R('lumpE1', 'boulder', [[72, 2, 193, 9.5], [75, 9, 195, 6]]);
  R('horn0', 'spire', [[2, 60, 186, 5.5], [4, 76, 185.5, 3.2], [6.5, 92, 185, 0.8]]);
  R('horn1', 'spire', [[44, 50, 187, 3.8], [48, 59, 187.5, 2], [52, 64, 188, 0.5]]);
  const isl = W.get('island', 'gate'), o = {};
  for (const [i, x, z, r] of [[0, -14, 175, 4.2], [1, -8, 167, 2.4], [2, 47, 176, 3.6], [3, 53, 168, 2], [4, 29, 199, 3], [5, -21, 186, 3.2]]) {
    W.sample(isl, x, z, o); const g = o.m > 0 ? o.top : 9;
    R('block' + i, 'boulder', [[x, g - r * 0.5, z, r], [x + r * 0.2, g + r * 0.35, z - r * 0.1, r * 0.8]]);
  }
}

W.addBell({ id: 'bamboo', region: 'home', island: 'bamboo', name: '青竹渡', pos: v(-80, 25, -61), gate: 'moongate' });
W.addBell({ id: 'pond', region: 'home', island: 'pond', name: '月影池', pos: v(86, 23, -22), gate: 'moongate' });
W.addBell({ id: 'tower', region: 'home', island: 'tower', name: '高风台', pos: v(-62, 64, 62), gate: 'moongate' });

W.addGate({ id: 'moongate', name: '月门', boss: 'xianyue', arena: { x: 16, y: 8, z: 136, r: 150 }, trigger: 37, leash: 420,
  spawn: v(16, 34, 136), bells: ['bamboo', 'pond', 'tower'] });

// ---------------------------------------------------------------- wind lanes (live once both bells have rung)
W.addLane({ id: 'bamboo-pond', a: 'bamboo', b: 'pond', pts: [v(-80, 25, -61), v(-52, 36, -70), v(-8, 44, -64), v(40, 40, -46), v(70, 31, -30), v(86, 23, -22)] });
W.addLane({ id: 'pond-tower', a: 'pond', b: 'tower', pts: [v(86, 23, -22), v(70, 36, 4), v(22, 54, 36), v(-24, 68, 56), v(-48, 67, 61), v(-62, 64, 62)] });
W.addLane({ id: 'tower-bamboo', a: 'tower', b: 'bamboo', pts: [v(-62, 64, 62), v(-68, 66, 40), v(-80, 56, 4), v(-88, 42, -30), v(-82, 30, -52), v(-80, 25, -61)] });

// ---------------------------------------------------------------- [world] people and things to do (CONTRACT §explore)
{
  const o = {}, top = (id, x, z) => (W.sample(W.get('island', id), x, z, o), o.top);
  // 列子 floats cross-legged over the tallest pillar of 高风台, under the bell
  W.addNpc({ id: 'home.liezi', who: 'liezi', region: 'home', island: 'tower.p0', pos: v(-62, top('tower.p0', -62, 59.5) + 0.6, 59.5), yaw: PI, pose: 'float', lesson: 'wind',
    lines: ['npc.liezi.1', 'npc.liezi.2', 'npc.liezi.3', 'npc.liezi.4'] });
  // 湘夫人 waits at the end of the 青竹渡 jetty, looking out over the cloud sea
  const jetty = W.props(W.get('island', 'bamboo')).find((p) => p.kind === 'bridge');
  const jx = -13, jt = (jx - jetty.x) / (jetty.to.x - jetty.x), jy = jetty.y + (jetty.to.y - jetty.y) * jt;
  W.addNpc({ id: 'home.xiang', who: 'xiang', region: 'home', island: 'bamboo', pos: v(jx, jy + 0.05, -61), yaw: PI / 2, pose: 'stand', lesson: 'loop',
    lines: ['npc.xiang.1', 'npc.xiang.2', 'npc.xiang.3', 'npc.xiang.4'] });
  // 洛神 walks on the top pool of 月影池
  W.addNpc({ id: 'home.luoshen', who: 'luoshen', region: 'home', island: 'pond', pos: v(82, 6.2, -21), yaw: PI * 0.8, pose: 'float', lesson: 'wave',
    lines: ['npc.luoshen.1', 'npc.luoshen.2', 'npc.luoshen.3', 'npc.luoshen.4'] });
  // [look] 8b: where 弦月 stands once her watch is over (quest's W.addNpc 'home.xianyue' takes pos and yaw from here): under her gate, beside the path
  W.watch = { pos: v(13.6, top('gate', 13.6, 171) + 0.03, 171), yaw: PI - 0.35, pose: 'stand' };
  // the glowing bamboo deep in the grove: loop it, carry the wisps to the jetty lantern
  W.addPatch({ id: 'home.wisp', region: 'home', island: 'bamboo', kind: 'wisp', pos: v(-122, top('bamboo', -122, -62) + 3, -62), r: 8, n: 14, mark: 'bamboo',
    to: v(-9.5, jetty.to.y + 1.2, -59.6), reward: 'charge' });
  // bellflowers on the three meadows and a 高风台 ledge
  W.addPatch({ id: 'home.bf.start', region: 'home', island: 'start', kind: 'bellflower', pos: v(28, top('start', 28, -180) + 0.8, -180), r: 7, n: 14 });
  W.addPatch({ id: 'home.bf.pond', region: 'home', island: 'pond', kind: 'bellflower', pos: v(45, top('pond', 45, -32) + 0.8, -32), r: 7, n: 12, reward: 'note:home.meadow' });
  W.addPatch({ id: 'home.bf.gate', region: 'home', island: 'gate', kind: 'bellflower', pos: v(-30, top('gate', -30, 138) + 0.8, 138), r: 7, n: 12 });
  W.addPatch({ id: 'home.bf.tower', region: 'home', island: 'tower', kind: 'bellflower', pos: v(-92, top('tower', -92, 74) + 0.8, 74), r: 6, n: 10 });
  // 风径: down from 高风台, around the pillars, along the gate's west side (never through the gate trigger)
  W.addCourse({ id: 'home.descent', region: 'home', reward: 'charge', pts: [
    v(-62, 74, 42), v(-99, 60, 60), v(-82, 50, 106), v(-46, 42, 108), v(-36, 34, 132), v(-30, 22, 150)] });
}
W.addNote({ id: 'home.meadow', region: 'home', pos: v(40, 12, -36), text: '风吹过草地的时候，草地替风把形状画了出来。', draft: true });

// ---------------------------------------------------------------- wind notes (draft text; ≤ 28 characters each)
W.addNote({ id: 'home.lookout', region: 'home', pos: v(0, 12, -119), text: '鸟居一路往北，尽头是挂着月亮的门。' });
W.addNote({ id: 'home.grove', region: 'home', pos: v(-112, 16, -38), text: '竹子一节一节长高，风也是一节一节吹过来的。' });
W.addNote({ id: 'home.spill', region: 'home', pos: v(150, 4, -27), text: '池水一层层往下走，最后一层走进了云里。' });
W.addNote({ id: 'home.steps', region: 'home', pos: v(-61, 40, 34), text: '石头记得每一阵风，所以长成了台阶。' });
W.addNote({ id: 'home.arch', region: 'home', pos: v(16, 30, 176), text: '门里的月亮从不落下。' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
