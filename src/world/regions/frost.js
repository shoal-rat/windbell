/* Region: 霜晶原 (frost) — owner east (round 6a). A high island with a crater lake, closest to the aurora.
   Real places (study: docs/api/east.md §study): Changbai's Tianchi — a caldera lake ringed by sixteen jagged peaks,
   pale pumice slopes, tundra above the tree line, Erman's birch bent by the wind at the tree line, hot springs and a
   waterfall where the lake drains north through a gap in the rim — and frost flowers and rime (hoar on every twig,
   feathers growing into the wind).
   Design from that logic: a crater ring of jagged teeth (y 300…350) round a lake at y 292.3, frozen at its rim and
   open in the middle; the outlet breaks the ring to the north and falls off the island into the cloud sea; snow above
   275 m lies on the gentle ground, the steep and windward faces stay bare (terrain shader, W.FROST); tundra, rimed
   birch and a steaming spring on the low outer apron; birch islets lead up from the home side.
   Magic: ice crystals grow out of the snow and hold a faint light. 青女 stands on the ice. Bells: in the ice cave
   behind the outlet fall · on the highest tooth of the rim. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v, T = root.WB.text.t;
const REG = W.get('region', 'frost');
const C = { x: REG.x, z: REG.z }, LAKE = 292.3, R0 = 132, TAU = Math.PI * 2;
/** [east] the crater lake: open water inside rLake (a pool), ice from rLake to rIce at `level` (terrain shader). */
W.FROST = { x: C.x, z: C.z, rLake: 64, rIce: 100, level: LAKE };
const o = {};
const top = (isl, x, z) => (W.sample(isl, x, z, o), o.m > 0 ? o.top : -Infinity);
const h01 = (a, b, s) => M.hash2(Math.round(a * 4), Math.round(b * 4), s);
const at = (th, r) => ({ x: C.x + Math.sin(th) * r, z: C.z + Math.cos(th) * r });   // θ 0 = north (+z), clockwise to the east
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const GAP = 0.08;   // the outlet: just east of north

// ---------------------------------------------------------------- the crater: a ring of teeth, a gap to the north
// [east] 6c: Tianchi's rim is a ring of broad snow shoulders with a few sharper summits, not pyramids: the crest height
// is a smooth sum of peaks (each a wide shoulder + a narrower summit) sampled densely (144 points, so no straight facets
// between crest points); radial ribs of rock run down from each summit to the lake and outward, with gullies between
// them (the low ground between ribs); the lee shoulder (SW of the crest, wind from NE) carries a sharper cornice step.
const TEETH = [];
{ let th = 0.55; for (let k = 0; th < TAU + 0.2 && k < 12; k++) { TEETH.push({ th, a: 14 + 27 * h01(k, 11, 3), w: 0.11 + 0.12 * h01(k, 12, 4) }); th += 0.48 + 0.42 * h01(k, 13, 5); } }
const toothH = (th) => { let s = 0; for (const t of TEETH) { const d = wrap(th - t.th); s += t.a * (0.62 * Math.exp(-((d / t.w) ** 2)) + 0.38 * Math.exp(-((d / (t.w * 0.38)) ** 2))); } return s; };
const crest = [];
for (let i = 0; i <= 144; i++) {
  const th = i / 144 * TAU, g = Math.exp(-((wrap(th - GAP) / 0.2) ** 2)), tH = toothH(th);
  let h = 38 + tH + 4 * M.noise2(th * 3, 1.7, 41) + 2.2 * M.noise2(th * 11, 2.3, 43) + (1.5 + 0.1 * tH) * M.noise2(th * 26, 5.1, 47);
  h *= 1 - 0.92 * g;
  const p = at(th, R0 + 8 * M.noise2(th * 2.3, 4.1, 13) + 0.12 * tH);
  crest.push({ x: p.x, z: p.z, h, r: (44 + 0.35 * tH) * (1 - 0.13 * g) });
}
// rock ribs: zig-zag polylines down the walls — every V is two ribs that meet at their foot, a gully between them;
// steep and short on the lake side, longer outside; their height follows the crest above them (one feature each side)
const ribs = [];
const crestAt = (th) => crest[Math.round(((th % TAU) + TAU) % TAU / TAU * 144)];
for (const side of [-1, 1]) {
  const n = side < 0 ? 58 : 44, pts = [];
  for (let i = 0; i <= n * 2; i++) {
    const th = (i / (n * 2)) * TAU + 0.02 * M.noise2(i * 0.7, side, 51), top_ = i % 2 === 0, c = crestAt(th);
    const rc = Math.hypot(c.x - C.x, c.z - C.z), gp = Math.exp(-((wrap(th - GAP) / 0.28) ** 2));
    const len = side < 0 ? 22 + 8 * h01(i, 3, 52) : 40 + 22 * h01(i, 4, 53);
    const p = at(th, top_ ? rc + side * 3 : rc + side * len);
    pts.push({ x: p.x, z: p.z, h: top_ ? (3 + 0.16 * c.h) * (1 - gp) * (0.6 + 0.6 * h01(i, 5, 54)) : 0, r: side < 0 ? 6 : 8 });
  }
  ribs.push({ type: 'crest', pts, r: 7, k: 1.3, pow: 1.5 });
}
// the cornice: a narrow step on the lee side of the crest, just below the top (wind from the NE → lee to the SW)
const lee = []; for (let i = 0; i <= 72; i++) { const th = i / 72 * TAU, c = crest[i * 2]; const lw = Math.max(0, -Math.cos(th - 0.55)); const p = at(th, Math.hypot(c.x - C.x, c.z - C.z) - 9 * lw); lee.push({ x: p.x, z: p.z, h: 3.2 * lw * lw * Math.min(1, c.h / 40), r: 7 }); }
const OUT = [96, 120, 144, 168, 196].map((r, i) => Object.assign(at(GAP, r), { y: [LAKE, LAKE - 1.2, LAKE - 3.5, LAKE - 7, LAKE - 12][i] }));
const SPRING = at(0.62, 168);
const feats = [
  { type: 'mound', x: C.x, z: C.z, r: 205, h: 26 },
  { type: 'crest', pts: crest, r: 46, k: 2, pow: 1.5 },
  { type: 'crest', pts: lee, r: 7, k: 2, pow: 3 },
  ...ribs,
  { type: 'crags', x: C.x, z: C.z, r: 300, h: 21, scale: 0.033, base: 0.42 },
  { type: 'crags', x: C.x, z: C.z, r: 260, h: 4, scale: 0.15, base: 0.4 },
  // [land] 7a: the teeth's second and third scale (arêtes with gendarmes and notches, ledges): ridged relief on the high
  // ground only (above 306 m), so the shelf, the lake and everything standing low keep their height
  { type: 'crags', x: C.x, z: C.z, r: 300, h: 13, scale: 0.065, base: 0.42, yMin: 306, yBl: 16, ph: 3.1 },
  { type: 'crags', x: C.x, z: C.z, r: 300, h: 6, scale: 0.15, base: 0.4, yMin: 312, yBl: 14, ph: 7.7 },
  { type: 'joints', x: C.x, z: C.z, r: 300, h0: 44, s: 13, w: 1.8, a: 0.4, depth: 4.5 },
  { type: 'flat', x: C.x, z: C.z, r: 100, y: LAKE, blend: 20, pave: true },   // pave: the ice shelf is no ground for grass (render: terrain ice, W.FROST)
  { type: 'pool', x: C.x, z: C.z, r: 64, level: LAKE, rim: 1.2, depth: 7, blend: 4 },
  { type: 'path', pts: OUT, w: 9, blend: 7 },
  { type: 'pool', x: SPRING.x, z: SPRING.z, r: 6.5, rim: 1.4, depth: 1.2, blend: 4 },
];
const birches = [
  // the tree line: Erman's birch, bent, in clumps on the low outer apron; rimed above ~278 m (flora-east.js `rimebirch`)
  { kinds: [['rimebirch', 0.65], ['birch', 0.35]], clump: 26, per100m2: 0.9, minDist: 4.5, mMin: 4, slopeMax: 0.4, yMax: 291, ages: [[0.45, 0.7, 0.4], [0.8, 1.05, 0.5], [1.1, 1.25, 0.1]],
    out: [{ x: C.x, z: C.z, r: 122 }], patch: { scale: 34, threshold: -0.1, soft: 0.25 } },
  { kinds: [['bush', 0.7], ['flower', 0.3]], per100m2: 2.2, minDist: 1.4, mMin: 3, slopeMax: 0.4, yMax: 286, s: [0.35, 0.7], out: [{ x: C.x, z: C.z, r: 120 }], patch: { scale: 11, threshold: 0 }, seed: 4 },   // tundra
  { kind: 'rock', per100m2: 0.3, minDist: 4, mMin: 1, yMax: 300, cover: { rock: [0.25, 1] }, s: [0.8, 2.2], seed: 7 },
  { kind: 'rock', per100m2: 0.25, minDist: 4, mMin: 3, slopeMax: 0.4, s: [0.6, 1.4], out: [{ x: C.x, z: C.z, r: 102 }], seed: 8 },
];
const props = [];
W.addIsland({ id: 'frost', region: 'frost', name: T('place.frost.crater'), kind: 'crater', x: C.x, y: 262, z: C.z, rx: 205, rz: 192, rot: 0.2, hill: 3, sq: 2.1, wob: 0.13,
  rimH: 1.4, lip: 4, depth: 170, keels: [{ a: 0, d: 0.05, r: 0.45, k: 1.35 }, { a: 2.2, d: 0.5, r: 0.25, k: 0.8 }, { a: 4.1, d: 0.45, r: 0.28, k: 0.85 }], strata: 8,
  snowY: 275, rockBias: 0.08, rock: 'volcanic', features: feats, flora: birches, props });
const isl = W.get('island', 'frost');

// ---------------------------------------------------------------- the outlet fall and the ice cave behind it
let rimR = 150; for (let r = 150; r < 260; r += 0.5) { const p = at(GAP, r); W.sample(isl, p.x, p.z, o); if (o.m <= 0) { rimR = r; break; } }
const lip = at(GAP, rimR - 2), fallTo = at(GAP, rimR + 70);
W.addFall({ id: 'frost.outlet', region: 'frost', kind: 'water', from: v(OUT[0].x, LAKE, OUT[0].z), to: v(fallTo.x, W.CLOUD_Y, fallTo.z), width: 8 });
// the bell hangs just off the rim beside the curtain, 13 m down, in a hollow of icicles and crystals (open to the sky
// above: every bell is reachable from over it); from the north and the east the falling water screens it
let rimC = rimR; for (let r = rimR - 20; r < rimR + 40; r += 0.25) { const p = at(GAP + 0.036, r); W.sample(isl, p.x, p.z, o); if (o.m <= 0) { rimC = r; break; } }
const cave = at(GAP + 0.036, rimC + 1.8);
const CAVE = v(cave.x, 262 - 13, cave.z);
// icicles and rime hang from the underside round the bell (props-east.js `icicle`, a family of 6)
for (let k = -14; k <= 14; k++) {   // [east] 6c: curtains along the lip on both sides of the bell, longest near the fall's spray
  if (Math.abs(k) < 2) continue;
  const p = at(GAP + 0.036 + k * 0.012, rimC - 0.6 - 2.2 * h01(k, 2, 5)); W.sample(isl, p.x, p.z, o);
  if (o.m > 0.3) props.push({ kind: 'icicle', x: p.x, z: p.z, y: o.bot + 0.3, rot: GAP + 0.036 + k * 0.012 + Math.PI / 2 + 0.3 * (h01(k, 4, 7) - 0.5), s: (0.7 + 1.3 * h01(k, 3, 6)) * (1.2 - 0.03 * Math.abs(k)), v: (k * 5 + 70) % 6 });
}

// ---------------------------------------------------------------- the highest tooth
let hi = null;
for (const c of crest) { const t = top(isl, c.x, c.z); if (!hi || t > hi.y) hi = { x: c.x, z: c.z, y: t }; }
for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, x = hi.x + Math.cos(a) * 6, z = hi.z + Math.sin(a) * 6, t = top(isl, x, z); if (t > hi.y) { hi.x = x; hi.z = z; hi.y = t; } }

// ---------------------------------------------------------------- bells, the lane between them, the drafts
W.addBell({ id: 'frost.cave', region: 'frost', island: 'frost', name: T('place.frost.crater'), pos: CAVE });
W.addBell({ id: 'frost.tooth', region: 'frost', island: 'frost', name: T('place.frost.crater'), pos: v(hi.x, hi.y + 3.4, hi.z) });
{
  const c0 = W.get('bell', 'frost.cave').pos, c1 = W.get('bell', 'frost.tooth').pos, out = at(GAP, rimR + 40), mid = at(Math.atan2(c1.x - C.x, c1.z - C.z), R0 + 70);
  W.addLane({ id: 'frost.cave-tooth', a: 'frost.cave', b: 'frost.tooth', r: 9, pts: [c0, v(out.x, c0.y + 6, out.z), v(mid.x, c1.y + 30, mid.z), v(c1.x + (mid.x - c1.x) * 0.3, c1.y + 12, c1.z + (mid.z - c1.z) * 0.3), c1] });
}
W.addDraft({ id: 'frost.spring', region: 'frost', pos: v(SPRING.x, top(isl, SPRING.x, SPRING.z) + 2.5, SPRING.z), r: 11, h: 150, v: 12 });   // over the steam
W.addDraft({ id: 'frost.fall', region: 'frost', pos: v(fallTo.x - (fallTo.x - lip.x) * 0.6, W.FLOOR_Y, fallTo.z - (fallTo.z - lip.z) * 0.6), r: 18, h: 300, v: 11 });   // beside the outlet fall

// ---------------------------------------------------------------- 青女 on the ice, her gate over the lake
const QN = at(Math.PI + 0.25, 82);
W.addNpc({ id: 'frost.qingnu', who: 'qingnu', region: 'frost', island: 'frost', pos: v(QN.x, top(isl, QN.x, QN.z) + 0.02, QN.z), yaw: Math.atan2(C.x - QN.x, C.z - QN.z) + 0.25, pose: 'stand', gate: 'frostgate' });
W.addGate({ id: 'frostgate', name: T('place.gate.frost'), boss: 'qingnu', region: 'frost', arena: { x: C.x, y: 330, z: C.z, r: 108 }, trigger: 34, leash: 380,
  spawn: v(C.x, 316, C.z + 8), bells: ['frost.cave', 'frost.tooth'], npc: 'frost.qingnu' });

// ---------------------------------------------------------------- ice crystals: on the ice ring, the inner walls, round the cave lip
for (let i = 0; i < 26; i++) {
  const ring = i < 12, th = (i + h01(i, 1, 2) * 0.8) / (ring ? 12 : 14) * TAU + (ring ? 0.2 : 0.5);
  const r = ring ? 70 + 26 * h01(i, 2, 3) : 104 + 16 * h01(i, 3, 4), p = at(th, r);
  if (Math.abs(wrap(th - GAP)) < 0.2 || Math.hypot(p.x - QN.x, p.z - QN.z) < 8) continue;
  props.push({ kind: 'icecrystal', x: p.x, z: p.z, rot: th * 3.1, s: (ring ? 0.7 : 1.0) + 1.5 * h01(i, 4, 5) ** 2, v: (i * 5 + Math.floor(h01(i, 5, 6) * 6)) % 6, clear: 2.5 });
}
for (let k = 0; k < 4; k++) { const p = at(GAP + (k - 1.5) * 0.06, rimR - 7 - 3 * k); props.push({ kind: 'icecrystal', x: p.x, z: p.z, rot: k * 2.1, s: 0.8 + 0.4 * k, v: (k * 2 + 1) % 6 }); }

// [town] 8a: a humpbacked bridge of tracing paper over the open water, a little north of the middle, across the view from 青女's shore
// (props-east.js `moonbridge`: top(s) = the line of its deck, R and holes = its round openings; the solids repeat both, slice by slice:
// one walks over it and flies through the moons, never through the paper)
{ const a = 0.381, p = { x: C.x + Math.sin(a) * 30, z: C.z + Math.cos(a) * 30 }; props.push({ kind: 'moonbridge', x: p.x, z: p.z, y: LAKE, rot: a });
  const top = (s) => 0.4 + 16.4 * Math.exp(-((s / 30) ** 2)), HOLES = [[0, 14.2], [27, 4.2], [38.5, 2.1]], N = 132, d = 122 / N;
  for (let i = 0; i < N; i++) { const s = -61 + (i + 0.5) * d, h = HOLES.find((q) => Math.abs(Math.abs(s) - q[0]) < q[1]), lo = h ? Math.sqrt(h[1] * h[1] - (Math.abs(s) - h[0]) ** 2) : -1.5;
    W.addSolid({ id: 'frost.moonbridge.' + i, region: 'frost', box: { x: p.x + Math.cos(a) * s, z: p.z - Math.sin(a) * s, y0: LAKE + Math.min(lo, top(s) - 0.4), y1: LAKE + top(s) - 0.22 * Math.abs(top(s + 0.5) - top(s - 0.5)) / 0.47, hx: d / 2 + 0.01, hz: 2.55, rot: a } }); } }

// ---------------------------------------------------------------- birch islets on the way up from the home side
const toHome = Math.atan2(-C.x, -10 - C.z);
const ISLES = [[-0.55, 268, 226, 26], [-0.18, 305, 238, 32], [0.22, 285, 248, 22], [0.55, 262, 232, 18], [0.02, 360, 214, 20]];
ISLES.forEach(([da, d, y, r], i) => {
  const a = toHome + da, x = C.x + Math.sin(a) * d, z = C.z + Math.cos(a) * d;
  W.addIsland({ id: 'frost.isle' + i, region: 'frost', name: i === 1 ? T('place.frost.birch') : undefined, kind: 'islet', x, y, z, rx: r, rz: r * 0.82, rot: i * 1.1, hill: 3 + (i % 2) * 2, depth: r * 1.6, keels: 2, wob: 0.16, rimH: 1, snowY: 275,
    flora: [{ kinds: [['birch', 0.75], ['rimebirch', 0.25]], clump: 18, per100m2: 2.2, minDist: 4, mMin: 2.5, ages: [[0.5, 0.75, 0.35], [0.85, 1.1, 0.55], [1.15, 1.3, 0.1]] },
      { kinds: [['bush', 0.6], ['fern', 0.2], ['flower', 0.2]], per100m2: 3, minDist: 1.2, mMin: 1.5, s: [0.4, 0.8], seed: 3 }, { kind: 'rock', per100m2: 1.2, minDist: 2, mMin: 0.8, s: [0.5, 1.4], seed: 5 }] });
});

// ---------------------------------------------------------------- 风径 round the crater rim, through the notches between the teeth
{
  const pts = [];
  for (let k = 0; k < 11; k++) {
    const th = GAP + 0.55 + k * (TAU - 1.1) / 10, best = { t: 1e9, th };
    for (let j = -3; j <= 3; j++) { const a = th + j * 0.05, p = at(a, R0); const t = top(isl, p.x, p.z); if (t < best.t) { best.t = t; best.th = a; } }   // the lowest notch nearby
    const p = at(best.th, R0 + 2); pts.push(v(p.x, best.t + 15, p.z));
  }
  W.addCourse({ id: 'frost.rim', region: 'frost', r: 10, pts, reward: 'note:frost.tooth' });
}
const SP = at(Math.PI - 0.3, 172);
W.addPatch({ id: 'frost.bloom', region: 'frost', island: 'frost', kind: 'bellflower', pos: v(SP.x, top(isl, SP.x, SP.z) + 0.8, SP.z), r: 7, n: 14 });
const N = (id, x, y, z) => W.addNote({ id: 'frost.' + id, region: 'frost', pos: v(x, y, z), text: T('note.frost.' + id) });
{ const p = at(Math.PI - 0.1, 76); N('lake', p.x, LAKE + 3, p.z); }
{ const i = W.get('island', 'frost.isle1'); N('birch', i.x + 6, top(i, i.x + 6, i.z) + 3, i.z); }
{ const p = at(GAP, 150); N('fall', p.x + 8, top(isl, p.x + 8, p.z) + 4, p.z); }
N('tooth', hi.x, hi.y + 12, hi.z);
N('spring', SPRING.x + 9, top(isl, SPRING.x + 9, SPRING.z) + 3, SPRING.z);
})(typeof globalThis !== 'undefined' ? globalThis : this);
