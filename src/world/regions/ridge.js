/* Region: 雾松岭 (ridge). A long north–south granite spine in fog country.
   Real places and what we take from each (DESIGN §4.2):
   · Huangshan (黄山, Anhui) — a granite batholith pushed up and cracked along vertical and horizontal joints; rain and
     frost widen the joints into ravines, so the rock stands as peaks, walls and free pillars, and the blocks between
     joints round off from the corners inward (球状风化: domes and perched boulders such as 飞来石). Huangshan pines
     (Pinus hwangshanensis) root in the cracks above ~800 m where nothing else holds: flat crowns, limbs swept to one
     side by the wind; below them the rock is bare. In winter and spring an inversion fills the basins with cloud
     that spills over the lowest saddles and pours down the far side like slow water (瀑布云).
   · Sanqingshan (三清山, Jiangxi) — the same granite cut finer: crowds of slender pinnacles on the flanks of the
     peaks, plank walks bolted to the cliffs; azalea (云锦杜鹃) blooms pink along the saddles and ridges in May,
     silver-grass (芒) fills the saddle meadows in autumn.
   · palette — pale grey granite streaked dark, near-black pine green, azalea pink, silver plumes, white fog.
   Design from that logic: four long spine islands (two peaks each, a saddle between, cloud falls pouring east off
   the saddles) + three outlier knolls; pinnacles stand on the flanks (joint-cut), domes and boulders crown the
   peaks (rounded); pines only on ledges and tops, azalea and pampas in the saddles, bare rock between.
   Magic: the cloud falls really flow like water down the ridge (addFall kind 'cloud').
   Bells: under a cloud fall · on the lone flying rock · in the crevice between two pinnacles. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v;
const REG = W.get('region', 'ridge');
const o = {};
const top = (isl, x, z) => (W.sample(isl, x, z, o), o.m > 0 ? o.top : -Infinity);

// ---------------------------------------------------------------- flora: pines on ledges above bare rock, saddle meadows
const SADDLES = [];   // {x,z,r} — filled below, shared by the layers (arrays are read lazily by W.flora)
const SEAT = [], SEAT_LOW = [];   // [life] 山鬼's seat: no pines or birches on her or across the saddle paths to her; low plants 2.2 m off
const ridgeFlora = [
  // [land] 5b: Huangshan pines — few, big, flat-topped, on ledges and crests (level ground in the rock), leaning off the cliffs
  { kind: 'pine', per100m2: 0.55, minDist: 6.5, slopeMax: 0.35, mMin: 3, patch: { scale: 22, threshold: 0.1, soft: 0.12 }, ages: [[0.75, 1.0, 0.3], [1.05, 1.35, 0.55], [1.4, 1.7, 0.15]], out: SADDLES },  // [flora] 8a: in groups of three to six with bare rock between
  { kind: 'pine', per100m2: 0.1, minDist: 12, slopeMax: 0.72, mMin: 4, patch: { scale: 26, threshold: 0.1 }, s: [0.85, 1.25], yMin: 150, out: SADDLES, seed: 9 },  // cliff pines
  { kind: 'pine', per100m2: 0.8, minDist: 3.4, slopeMax: 0.3, mMin: 3, s: [0.9, 1.3], in: SADDLES, out: SEAT, seed: 4, patch: { scale: 16, threshold: -0.02, soft: 0.3, seed: 21 } }, // [life] out: SEAT · [foliage] 7a: saddle pines in groups with meadow between (was one every 14 m)
  { kind: 'azalea', per100m2: 3.2, minDist: 1.8, slopeMax: 0.35, mMin: 2, patch: { scale: 9, threshold: -0.1 }, s: [0.6, 1.1], in: SADDLES, out: SEAT_LOW }, // [life] out
  { kind: 'pampas', per100m2: 7, minDist: 1.1, slopeMax: 0.3, mMin: 2, patch: { scale: 12, threshold: 0.05, invert: true }, s: [0.7, 1.2], in: SADDLES, out: SEAT_LOW }, // [life] out
  { kind: 'birch', per100m2: 0.15, minDist: 7, slopeMax: 0.25, mMin: 5, s: [0.8, 1.1], out: SEAT }, // [life] out: SEAT
  { kind: 'fern', per100m2: 1.0, minDist: 1.4, cover: { moss: [0.2, 1] }, slopeMax: 0.45, mMin: 1.5, s: [0.5, 0.9] },
  { kind: 'rock', per100m2: 0.8, minDist: 2.5, cover: { rock: [0.3, 1] }, slopeMax: 0.42, mMin: 0.6, s: [0.6, 1.8] },   // [land] 5b: slopeMax — blocks stuck on cliff faces read as dark blobs floating in the air
  { kinds: [['rock', 0.6], ['stump', 0.25], ['bush', 0.15]], per100m2: 0.35, minDist: 3, cover: { rock: [0.05, 0.5] }, slopeMax: 0.5, mMin: 2, s: [0.8, 2.2], seed: 13 },  // [land] talus blocks, dead pine
];
REG.flora = ridgeFlora;

// ---------------------------------------------------------------- the spine: four long islands with two peaks and a saddle each
// [id, name, cx, y (rim), cz, rx, rz, rot, north peak [dz, h, r], south peak [dz, h, r]]
const SPINE = [
  ['ridge.north', '北垭', -1488, 96, 74, 58, 96, 0.08, [44, 118, 62], [-40, 132, 66]],
  ['ridge.crown', '松冠', -1516, 112, -152, 70, 100, -0.06, [46, 150, 70], [-50, 118, 64]],
  ['ridge.south', '卧云', -1492, 84, -372, 60, 92, 0.1, [40, 116, 60], [-42, 98, 56]],
  ['ridge.tail', '石尾', -1472, 62, -560, 48, 66, 0.18, [16, 84, 52], null],
];
const PEAKS = [];   // {x,z,top,isl}
const KNOBS = [];   // [land] 5b: {x,z,h,id} knob summits that become column clusters
const rnd = M.rng(0x51d6e);
for (const [id, name, cx, y, cz, rx, rz, rot, pn, ps] of SPINE) {
  const ca = Math.cos(rot), sa = Math.sin(rot);
  const at = (dz) => ({ x: cx + sa * dz, z: cz + ca * dz });
  // the massif: one long ridge along the island whose flanks fall as walls (flat-shouldered cross-section); a row of
  // knob summits along it makes the serrated skyline; ridged relief cuts joint ribs and gullies; the saddle dips
  const pk2 = [pn, ps].filter(Boolean), sdd = pk2.length > 1 ? (pn[0] + ps[0]) / 2 : 1e9;
  const crest = [];
  for (let d = -rz * 0.9; d <= rz * 0.9 + 1e-6; d += 10) {
    let h = Math.max(...pk2.map((p) => p[1])) * 0.62;
    for (const p of pk2) h += p[1] * 0.25 * Math.exp(-(((d - p[0]) / (p[2] * 0.7)) ** 2));
    h *= 1 - 0.42 * Math.exp(-(((d - sdd) / 22) ** 2));            // the saddle
    h *= 1 - 0.3 * (Math.abs(d) / rz) ** 4;                         // ends ease down toward the gaps
    const c = at(d), wig = 7 * Math.sin(d * 0.045 + cx * 0.013);
    crest.push({ x: c.x + ca * wig, z: c.z - sa * wig, h, r: rx * (0.98 - 0.2 * (Math.abs(d) / rz) ** 2) });
  }
  const feats = [{ type: 'crest', pts: crest, r: rx, k: 3, pow: 1.25 }, { type: 'crags', x: cx, z: cz, r: Math.max(rx, rz) * 1.05, h: 30, scale: 0.055, base: 0.42 }];
  for (let j = 0, n = Math.round(rz / 22); j < n; j++) {                            // knob summits along the crest
    const d = -rz * 0.78 + (j + 0.5) * (rz * 1.56 / n) + (rnd() - 0.5) * 10;
    if (Math.abs(d - sdd) < 26) continue;
    const c = at(d), side = (rnd() - 0.5) * rx * 0.5, kh = 24 + rnd() * 52;
    // [land] 5b: a knob is a low dome of jointed rock crowned by a cluster of granite columns (placed below)
    feats.push({ type: 'mound', x: c.x + ca * side, z: c.z - sa * side, r: 18 + rnd() * 14, h: kh * 0.45 });
    KNOBS.push({ x: c.x + ca * side, z: c.z - sa * side, h: kh * 0.62, id });
  }
  feats.push({ type: 'joints', x: cx, z: cz, r: Math.max(rx, rz) * 1.1, h0: 18, s: 14 + rnd() * 4, w: 2.8, a: rot + 0.3 + rnd() * 0.4, depth: 7, sheet: 12 });   // [land] 5b
  // ravines down the flanks (joints widened by frost): negative mounds east and west of each saddle
  const sd = at(pn && ps ? (pn[0] + ps[0]) / 2 : 0);
  if (pn && ps) feats.push({ type: 'flat', x: sd.x, z: sd.z, r: 15, blend: 22, wob: 0.25 });   // the saddle meadow
  feats.push({ type: 'mound', x: sd.x + rx * 0.72, z: sd.z + 8, r: 26, h: -14 }, { type: 'mound', x: sd.x - rx * 0.75, z: sd.z - 6, r: 22, h: -10 });
  W.addIsland({ id, region: 'ridge', name, kind: 'peak', x: cx, y, z: cz, rx, rz, rot: -rot, hill: 4, sq: 1.9, wob: 0.18, depth: Math.max(rx, rz) * 1.1,
    lobes: [{ a: 0.4, d: 0.55, r: 0.3 }, { a: 3.6, d: 0.6, r: 0.26 }], bays: [{ a: 1.6, d: 1.0, r: 0.2 }], keels: 3, strata: 7, features: feats, props: [] });
  const isl = W.get('island', id);
  for (const pk of [pn, ps]) if (pk) { const c = at(pk[0]); PEAKS.push({ x: c.x, z: c.z, top: top(isl, c.x, c.z), r: pk[2], isl }); }
  if (pn && ps) SADDLES.push({ x: sd.x, z: sd.z, r: 28, isl, y: top(isl, sd.x, sd.z) });
}
// outlier knolls: lone domes off the spine
const KNOLLS = [['ridge.west', -1650, 118, -262, 40, 44, 74], ['ridge.east', -1352, 88, -470, 34, 38, 58], ['ridge.knoll', -1660, 136, 66, 30, 32, 52],
  ['ridge.door', -1205, 70, -206, 28, 32, 42], ['ridge.step', -1355, 92, -236, 24, 26, 36], ['ridge.ne', -1332, 104, 136, 26, 28, 34]];   // the last two greet the road from home
for (const [id, x, y, z, rx, rz, h] of KNOLLS) {
  W.addIsland({ id, region: 'ridge', kind: 'peak', x, y, z, rx, rz, hill: 3, sq: 1.8, wob: 0.2, depth: rx * 1.4, keels: 2, strata: 6,
    features: [{ type: 'mound', x: x + 3, z: z - 2, r: rx * 0.95, h }, { type: 'joints', x, z, r: rx * 1.2, h0: 10, s: 12, w: 2.4, a: x * 0.01, depth: 6, sheet: 8 }] });
  const isl = W.get('island', id); PEAKS.push({ x: x + 3, z: z - 2, top: top(isl, x + 3, z - 2), r: rx * 0.9, isl });
}

// ---------------------------------------------------------------- domes on the knolls, pinnacles on the flanks
PEAKS.forEach((pk, i) => {
  if (i < 7) return;   // domes only on the outlier knolls (rounded blocks); the spine keeps its knob summits
  const r = Math.min(16, pk.r * 0.24);
  W.addFormation({ id: 'ridge.dome' + i, region: 'ridge', kind: 'boulder', path: [{ x: pk.x, y: pk.top - r * 0.9, z: pk.z, r: r * 1.1 }, { x: pk.x + 2, y: pk.top + r * 0.35, z: pk.z - 1, r: r * 0.85 }] });
});
const SPIRES = [];   // {x,z,top,r}
const FEET = [];     // {x,z,r} talus aprons round the columns (flora reads them)
// [land] 5c: a granite prism (Huangshan, Zhangjiajie): a near-square jointed plan, near-constant girth (it is a column,
// not a cone or a finger), sheeting blocks that step and turn, a flat top cut by a tilted joint and broken by another
function spire(id, x, z, base, height, r) {
  const lx = (rnd() - 0.5) * 1.4, lz = (rnd() - 0.5) * 1.4;
  const rock = { poly: rnd() < 0.7 ? 4 : 5, sheet: 5 + rnd() * 8, ell: 0.12 + rnd() * 0.3, tilt: 0.12 + rnd() * 0.4 };
  W.addFormation({ id, region: 'ridge', kind: 'granite', rock, path: [{ x, y: base, z, r: r * 1.12 }, { x: x + lx * 0.3, y: base + height * 0.45, z: z + lz * 0.3, r },
    { x: x + lx * 0.7, y: base + height * 0.86, z: z + lz * 0.7, r: r * 0.95 }, { x: x + lx, y: base + height, z: z + lz, r: r * 0.9 }] });
  SPIRES.push({ id, x, z, top: base + height, r });
}
/** A bundle of 2–4 prisms of unequal height packed against each other: joints split one block into columns, so the
    silhouette steps at the top and the sides (Huangshan 石柱, Zhangjiajie 峰林 in small). */
function cluster(id, isl, x, z, height, r) {
  const g = top(isl, x, z); if (!(g > -1e9)) return;
  const n = 2 + Math.floor(rnd() * 2.7), a0 = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + i * 2.1 + (rnd() - 0.5) * 0.6, ri = r * (i ? 0.5 + rnd() * 0.35 : 1);
    const d = i ? r * 0.75 + ri * 0.55 : 0, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
    const gi = top(isl, cx, cz); if (!(gi > -1e9)) continue;
    const hi = height * (i ? 0.35 + rnd() * 0.5 : 1);
    spire(id + (i ? String.fromCharCode(97 + i) : ''), cx, cz, gi - 12, hi + (g - gi) + 12, ri);
  }
  FEET.push({ x, z, r: r * 3.4 });
}
// the crevice: two pinnacles 9 m apart on the east flank of 松冠's south peak; the third bell hangs between them
const CREV = { x: -1470, z: -206 };
{
  const isl = W.get('island', 'ridge.crown'), g = top(isl, CREV.x, CREV.z);
  spire('ridge.crevN', CREV.x, CREV.z + 12, g - 20, 78, 6.5);
  spire('ridge.crevS', CREV.x + 1, CREV.z - 12, g - 20, 70, 6);
  FEET.push({ x: CREV.x, z: CREV.z, r: 22 });
  CREV.y = g + 34;
}
let k = 0;
PEAKS.forEach((pk, i) => {
  const n = i < 7 ? 2 : 1;
  for (let j = 0; j < n; j++) {
    const a = rnd() * Math.PI * 2, d = pk.r * (0.5 + rnd() * 0.25), x = pk.x + Math.cos(a) * d, z = pk.z + Math.sin(a) * d;
    if (Math.hypot(x - CREV.x, z - CREV.z) < 40) continue;
    cluster('ridge.spire' + k++, pk.isl, x, z, 30 + rnd() * 36, 4.5 + rnd() * 3.5);
  }
});
KNOBS.forEach((kb, i) => cluster('ridge.knob' + i, W.get('island', kb.id), kb.x, kb.z, kb.h, 5 + rnd() * 3.5));
// [land] 5c: no perched boulders on the columns (a round stone on a prism read as a head); 飞来石 stays the one below
ridgeFlora.push({ kind: 'rock', per100m2: 5, minDist: 1.6, mMin: 1, slopeMax: 0.5, s: [0.7, 2.4], in: FEET, seed: 21 });   // [land] talus at the feet

// ---------------------------------------------------------------- the flying rock (飞来石): a lone pillar west of the spine with a boulder balanced on it
const FLY = { x: -1612, z: -118, top: 176 };
W.addFormation({ id: 'ridge.flyrock.pillar', region: 'ridge', kind: 'pillar', path: [{ x: FLY.x, y: -112, z: FLY.z, r: 13 }, { x: FLY.x + 2, y: 40, z: FLY.z - 1, r: 9 },
  { x: FLY.x + 4, y: 130, z: FLY.z - 2, r: 7 }, { x: FLY.x + 5, y: FLY.top, z: FLY.z - 2, r: 5.2 }] });
W.addFormation({ id: 'ridge.flyrock', region: 'ridge', kind: 'boulder', path: [{ x: FLY.x + 5, y: FLY.top + 6, z: FLY.z - 2, r: 6.5 }, { x: FLY.x + 6, y: FLY.top + 17, z: FLY.z - 3, r: 5.2 }] });

// ---------------------------------------------------------------- cloud falls: the saddles pour east, down toward the home side
SADDLES.forEach((sd, i) => {
  if (i > 3) return;
  const from = v(sd.x + 6, sd.y + 3, sd.z), to = v(sd.x + 150, Math.max(W.CLOUD_Y + 4, sd.y - 190), sd.z + (i - 1.5) * 8);
  W.addFall({ id: 'ridge.cloud' + i, region: 'ridge', kind: 'cloud', from, to, width: 46 });
  sd.fall = { from, to };
});

// ---------------------------------------------------------------- bells
const sd0 = SADDLES[1], f0 = sd0.fall;   // 松冠's saddle fall: the bell hangs in the cloud stream, clear of the flank
const B_FALL = v(f0.from.x + 34, f0.from.y - 14, f0.from.z);
{ // lift the bell until it clears the flank under it by ≥ 6 m
  const isl = sd0.isl;
  for (let i = 0; i < 40 && top(isl, B_FALL.x, B_FALL.z) > B_FALL.y - 6; i++) B_FALL.x += 2;
}
W.addBell({ id: 'ridge.fall', region: 'ridge', island: sd0.isl.id, name: '雾松岭', pos: B_FALL });
// [ways] round 6a: not on top of 飞来石 any more but in its shadow — 116 m down the west face of the pillar, in the rising air;
// from far you see the balanced rock, find nothing on it, and follow the rock down (a note on the top says where)
W.addBell({ id: 'ridge.flyrock', region: 'ridge', island: null, name: '雾松岭', pos: v(FLY.x - 16, 60, FLY.z + 2) });
W.addBell({ id: 'ridge.crevice', region: 'ridge', island: 'ridge.crown', name: '雾松岭', pos: v(CREV.x + 0.5, CREV.y, CREV.z) });

// lanes along the spine (bells a → b), lifted over the peaks
const bp = (id) => W.get('bell', id).pos;
W.addLane({ id: 'ridge.fall-crevice', a: 'ridge.fall', b: 'ridge.crevice', r: 9, pts: [bp('ridge.fall'), v(B_FALL.x + 40, B_FALL.y + 6, B_FALL.z - 20), v(CREV.x + 60, CREV.y + 4, CREV.z + 4), v(CREV.x + 26, CREV.y + 1, CREV.z), bp('ridge.crevice')] });
W.addLane({ id: 'ridge.crevice-flyrock', a: 'ridge.crevice', b: 'ridge.flyrock', r: 9, pts: [bp('ridge.crevice'), v(CREV.x + 26, CREV.y + 4, CREV.z), v(CREV.x + 50, CREV.y + 60, CREV.z + 10), v(-1515, 310, -175), v(-1590, 250, -130), v(FLY.x - 34, 150, FLY.z - 44), v(FLY.x - 30, 84, FLY.z - 14), bp('ridge.flyrock')] }); // [ways] down to the bell's new place
W.addLane({ id: 'ridge.flyrock-fall', a: 'ridge.flyrock', b: 'ridge.fall', r: 9, pts: [bp('ridge.flyrock'), v(FLY.x - 28, 92, FLY.z + 24), v(FLY.x - 6, 170, FLY.z + 52), v(FLY.x + 10, FLY.top + 60, FLY.z + 40), /* [ways] */ v(-1520, 300, -80), v(-1430, 240, -130), v(B_FALL.x + 20, B_FALL.y + 8, B_FALL.z - 10), bp('ridge.fall')] });

// ---------------------------------------------------------------- people, things to do, notes
{ // 山鬼 sits in the fog on 北垭's saddle; her arena is the clear air east of the spine
  const sd = SADDLES[0];
  { // [life] round 6a: a pine grew 1 m from her and azaleas closed round her — clear her seat (r 6) and the saddle's
    // three ways in (along the spine both ways, and from the arena she faces) for 30 m
    const sx = sd.x - 4, sz = sd.z + 3;
    SEAT.push({ x: sx, z: sz, r: 6 }); SEAT_LOW.push({ x: sx, z: sz, r: 2.2 });
    for (let d = 9; d <= 30; d += 5) SEAT.push({ x: sx, z: sz + d, r: 3.5 }, { x: sx, z: sz - d, r: 3.5 }, { x: sx + d, z: sz, r: 3.5 });
  }
  W.addNpc({ id: 'ridge.shangui', who: 'shangui', region: 'ridge', island: sd.isl.id, pos: v(sd.x - 4, top(sd.isl, sd.x - 4, sd.z + 3) + 0.05, sd.z + 3), yaw: Math.PI / 2, pose: 'stand', // [cast] 8a: a cut-out reads standing; her leopard stands crosswise behind her
    gate: 'ridgegate' }); // [ways] her gate is the saddle itself (arena below)
  // [ways] 山鬼's gate: the fog-filled saddle of 北垭 — two peaks for walls, the cloud fall pouring east out of it
  W.addGate({ id: 'ridgegate', name: root.WB.text.t('place.gate.ridge'), boss: 'shangui', region: 'ridge', arena: { x: sd.x, y: sd.y + 40, z: sd.z, r: 120 }, trigger: 34, leash: 380,
    spawn: v(sd.x, sd.y + 38, sd.z), bells: ['ridge.fall', 'ridge.flyrock', 'ridge.crevice'], npc: 'ridge.shangui' });
  for (const [i, s] of SADDLES.entries()) W.addPatch({ id: 'ridge.bf' + i, region: 'ridge', island: s.isl.id, kind: 'bellflower', pos: v(s.x - 8, s.y + 1, s.z - 6), r: 7, n: 12, reward: i === 2 ? 'charge' : undefined });
}
// 风径 along the east flank of the spine, north to south, between the pinnacles and under the cloud falls
W.addCourse({ id: 'ridge.spine', region: 'ridge', reward: 'note:ridge.course', r: 10, pts: [
  v(-1395, 200, 150), v(-1405, 190, 40), v(-1395, 196, -60), v(-1388, 182, -150), v(-1400, 170, -270), v(-1408, 160, -380), v(-1400, 140, -500), v(-1420, 120, -600)] });
W.addNote({ id: 'ridge.saddle', region: 'ridge', pos: v(SADDLES[0].x - 12, SADDLES[0].y + 4, SADDLES[0].z), text: '云从这个垭口翻过去，像水找到了最低的地方。', draft: true });
W.addNote({ id: 'ridge.pine', region: 'ridge', pos: v(PEAKS[2].x + 8, PEAKS[2].top + 36, PEAKS[2].z), text: '松树只朝一边长，那一边是风常来的方向。', draft: true });
W.addNote({ id: 'ridge.course', region: 'ridge', pos: v(FLY.x + 14, FLY.top + 10, FLY.z - 4), text: '石头从别处飞来，落在这里，就再也不想走了。', draft: true });
// [ways] a note where the bell used to hang, on top of 飞来石; updrafts — beside the flying rock (through the bell), on the
// windward (west) cliffs of 松冠, and beside the foot of the 松冠 cloud fall
W.addNote({ id: 'ridge.shadow', region: 'ridge', pos: v(FLY.x + 6, FLY.top + 27, FLY.z - 3), text: '铃不在石头上。石头的影子里，风往上走。' });
W.addDraft({ id: 'ridge.flyrock', region: 'ridge', pos: v(FLY.x - 22, W.FLOOR_Y, FLY.z + 2), r: 13, h: 220, v: 12 });
W.addDraft({ id: 'ridge.west', region: 'ridge', pos: v(-1602, W.FLOOR_Y, -160), r: 24, h: 250, v: 11 });
{ const f = W.get('fall', 'ridge.cloud1'); W.addDraft({ id: 'ridge.cloudfall', region: 'ridge', pos: v(f.to.x + 20, W.FLOOR_Y, f.to.z), r: 22, h: 200, v: 10 }); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
