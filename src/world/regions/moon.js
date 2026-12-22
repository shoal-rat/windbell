/* Region: 广寒 (moon) — owner moon (round 6c; built by east in 6a). The island under the moon where the journey ends.
   Sources: 嫦娥奔月 (she looks down at the home she left), 吴刚伐桂 (the cassia whose axe cut closes as fast as it is made),
   玉兔捣药 (the rabbit at its mortar). Real places (docs/api/moon.md §study): Pamukkale / Huanglong travertine — white
   rimstone terraces stepping down from a spring, pale blue pools held by thin dams, thin falls over the lip; 满觉陇
   (Hangzhou) — old sweet-osmanthus in bloom, a grove under one great tree, blossom like gold dust; 天坛 圜丘 — a round
   white altar of three tiers open to the sky; a karst summit at night.
   COMPOSITION (the reason for every number here): from the lip of 望月台 (eye 16, 203.5, 902) the moon stands at azimuth
   7.59° east of north, elevation 24.82°, disc radius 1.95°. The island lies ON that line, 478 m out and low enough that
   its skyline stays ≥ 1.5° under the disc's lower limb (tests/moon.test.cjs); a bay is cut into its south rim exactly
   on the line, so the cassia's trunk stands in the gap and its crown rises into the lower half of the disc — the
   legend's own picture: the dark tree on the moon. The 月阶 climbs from the torii to that bay.
   Plan (u = along the moon line, w = east, metres from the centre): the cassia on its terrace (0, −12); rimstone pools
   step down from it west, east and into the bay (the central fall under the tree); the hall on its raised round
   terrace (30, 24), its moon door facing back along the line (the moon shows in it from the foot of its stair);
   玉兔 at the mortar by the west pools; 嫦娥 on the west arm of the bay, facing the world below; slabs broken off
   the rim float round it. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v, T = root.WB.text.t;
const Mo = W.MOON, o = {};
const UX = 0.13213, UZ = 0.99123;                         // the moon line (horizontal), from the lip
const L = (w, u) => ({ x: Mo.x + w * UZ + u * UX, z: Mo.z - w * UX + u * UZ });
const top = (isl, x, z) => (W.sample(isl, x, z, o), o.m > 0 ? o.top : -Infinity);
const TREE = L(0, -12), HALL = L(30, 24), MORT = L(-27, -6), EDGE = L(-23, -49), BAY = L(0, -33);
const HALL_Y = Mo.y + 1.5;                                // the hall's level terrace (its altar raises it 2.1 m)
const ROT = -Math.asin(UX);                                // island local +z along the moon line
const pools = [
  { id: 'w1', ...L(-12, 1), r: 4.6 }, { id: 'w2', ...L(-21, -11), r: 5.6 }, { id: 'w3', ...L(-31, -25), r: 5.0 },
  { id: 'e1', ...L(12, 3), r: 4.2 }, { id: 'e2', ...L(21, -9), r: 5.4 }, { id: 'e3', ...L(28, -24), r: 4.6 },
  { id: 'b1', ...L(0, -27), r: 4.0 }, { id: 'still', ...L(-16, -44), r: 3.2 },
];
/** [moon] where the render modules and the duet put things (flora-moon.js, props-moon.js, duels/change.js). */
W.MOONISLE = { tree: TREE, hall: HALL, mortar: MORT, edge: EDGE, bay: BAY, hallY: HALL_Y, line: { x: UX, z: UZ }, pools };
const props = [];
const foot = L(30, 6.5), head = L(30, 13.6);
W.addIsland({ id: 'moon', region: 'moon', name: T('place.moon'), kind: 'moon', x: Mo.x, y: Mo.y, z: Mo.z, rx: 66, rz: 58, rot: ROT, hill: 0.8, rimH: 1.3, lip: 3.5, sq: 2.3, wob: 0.08,
  bays: [{ a: -Math.PI / 2, d: 0.98, r: 0.3 }],
  depth: 88, keels: [{ a: -1.3, d: 0.25, r: 0.42, k: 1.25 }, { a: 2.2, d: 0.45, r: 0.24, k: 0.8 }, { a: 0.4, d: 0.5, r: 0.2, k: 0.65 }], strata: 4.5, rock: 'karst', snowY: 9999, rockBias: 1.2,
  features: [
    { type: 'terraces', x: TREE.x, z: TREE.z, r: 44, h: 14, steps: 7, wob: 0.18 },            // rimstone steps down from the tree
    { type: 'mound', x: TREE.x, z: TREE.z, r: 10, h: 1.4 },                                     // the root plate
    { type: 'flat', x: HALL.x, z: HALL.z, r: 12.5, y: HALL_Y, blend: 5.5, pave: true },         // the hall's round terrace
    { type: 'stairs', from: { x: foot.x, z: foot.z }, to: { x: head.x, z: head.z, y: HALL_Y }, w: 3.2, steps: 12, blend: 1.4 },
    { type: 'path', pts: [L(0, -36), L(1, -27.5), L(2.5, -19)], w: 2.4, blend: 2, pave: true },  // the landing to the tree
    { type: 'path', pts: [L(4, -14), L(16, -4), L(26, 3), foot], w: 2.0, blend: 2, pave: true },
    { type: 'path', pts: [L(-4, -15), L(-16, -14), L(-24, -2)], w: 1.8, blend: 2, pave: true },
    { type: 'path', pts: [L(-5, -20), L(-14, -36), EDGE], w: 1.6, blend: 2, pave: true },
    { type: 'flat', x: EDGE.x, z: EDGE.z, r: 3.2, blend: 2.5, pave: true },                   // 嫦娥's step at the edge
    ...pools.map((p) => ({ type: 'pool', x: p.x, z: p.z, r: p.r, rim: 1.4, depth: 0.55, blend: 3, wob: 0.22 })),
  ],
  flora: [
    { kind: 'cassia', per100m2: 400, minDist: 0.4, mMin: 5, s: [1, 1], in: [{ x: TREE.x, z: TREE.z, r: 0.35 }] },   // exactly one (checked below)
    { kind: 'osmanthus', per100m2: 0.35, minDist: 7, mMin: 6, slopeMax: 0.3, cover: { path: [0, 0.05], water: [0, 0] }, s: [0.7, 1.15],
      out: [{ x: TREE.x, z: TREE.z, r: 20 }, { x: HALL.x, z: HALL.z, r: 17 }, { x: BAY.x, z: BAY.z, r: 22 }, { x: EDGE.x, z: EDGE.z, r: 7 }, { x: MORT.x, z: MORT.z, r: 6 }], seed: 5 },
    { kind: 'flower', per100m2: 2.2, minDist: 0.7, mMin: 2, cover: { path: [0, 0.05], water: [0, 0], moss: [0.08, 1] }, s: [0.3, 0.5], patch: { scale: 6, threshold: 0.1 },
      out: [{ x: TREE.x, z: TREE.z, r: 6 }, { x: HALL.x, z: HALL.z, r: 13 }, { x: EDGE.x, z: EDGE.z, r: 2.5 }] },
  ],
  props });
const isl = W.get('island', 'moon');
// the one cassia: the layer's hashed candidate grid is fine (0.65 m), so the `in` disc is moved onto the nearest candidate
{
  const F0 = isl.flora[0], probe = Object.assign({}, F0, { in: [{ x: TREE.x, z: TREE.z, r: 2.5 }] });
  isl.flora[0] = probe;
  const c = W.flora(isl, TREE.x - 3, TREE.z - 3, TREE.x + 3, TREE.z + 3).filter((p) => p.kind === 'cassia').sort((a, b) => Math.hypot(a.x - TREE.x, a.z - TREE.z) - Math.hypot(b.x - TREE.x, b.z - TREE.z))[0];
  F0.in = [{ x: c.x, z: c.z, r: 0.05 }]; isl.flora[0] = F0; TREE.x = c.x; TREE.z = c.z;
}
const yTo = (x, z) => top(isl, x, z) + 0.02;
TREE.y = yTo(TREE.x, TREE.z); MORT.y = yTo(MORT.x, MORT.z);
// the hall faces back along the moon line (its front +Z turned to −u): through its two moon doors the moon shows from the
// foot of its stair (props-moon.js `mhall`: door centre 3.1 m over the terrace)
const HALL_YAW = Math.atan2(-UX, -UZ);
// the moon gate on the altar (props-moon.js HD.gate: local (−6.2, 1.0), opening centre 2.1 + 1.62 over the terrace): local +X
// = world (−UZ, UX), local +Z = world (−UX, −UZ); the moon shows in it from W.MOONISLE.gateView (eye height, on the line)
{ const gx = -6.2, gz = 1.0, gy = HALL_Y + 2.1 - 0.05 + 1.62;
  const G = { x: HALL.x + gx * -UZ + gz * -UX, y: gy, z: HALL.z + gx * UX + gz * -UZ };
  const tanE = 0.42 / Math.hypot(0.12, 0.9);
  let best = null;
  for (let d = 2; d < 40; d += 0.05) { const x = G.x - UX * d, z = G.z - UZ * d, ey = gy - tanE * d, gr = (W.sample(W.get('island', 'moon'), x, z, o), o.top); if (ey - gr >= 1.55 && ey - gr <= 1.75) { best = { x, y: ey, z, d }; break; } }
  W.MOONISLE.gate = G; W.MOONISLE.gateView = best; }
props.push({ kind: 'mhall', x: HALL.x, z: HALL.z, rot: HALL_YAW, clear: 9 });
props.push({ kind: 'mmortar', ...L(-37.4, 4.4), rot: 0.6, clear: 1.6 });   // [cast] 8r the big stone one stands in the herb garden: 玉兔 pounds in her own, two side by side looked like a mistake
// [look2] 7a: stepping stones from the foot of the hall's stair toward the cassia, low stone lanterns beside them
{ const fx = HALL.x - UX * 13.5, fz = HALL.z - UZ * 13.5, dx = TREE.x - fx, dz = TREE.z - fz, Lp = Math.hypot(dx, dz), ux = dx / Lp, uz = dz / Lp;   // [look2]
  for (let i = 0; i < 6; i++) { const d = 1.5 + i * 4.2; if (d > Lp - 9) break; const wob = Math.sin(i * 1.7) * 0.8;
    props.push({ kind: 'mstep', x: fx + ux * d - uz * wob, z: fz + uz * d + ux * wob, rot: Math.atan2(ux, uz), v: i % 5, clear: 0 });   // [look2]
    if (i % 2 === 0) { const sd = i % 4 ? 1 : -1; props.push({ kind: 'mtoro', x: fx + ux * (d + 1.6) - uz * sd * 2.2, z: fz + uz * (d + 1.6) + ux * sd * 2.2, rot: i * 1.3, v: (i / 2) % 5, clear: 0.6 }); } } }   // [look2]
props.push({ kind: 'mherbs', ...L(-34, 2), rot: 0.4 + ROT, clear: 2.2 });   // the rabbit's herb garden
// jade lanterns, five individuals; the three by the landing, the mortar and 嫦娥 carry a real light, the others glow only
[[L(3.2, -33), 1], [L(-3.5, -24), 0], [L(6, -10), 0], [L(-25.5, -2.6), 1], [L(25.6, 5.5), 0], [L(34.4, 5.5), 0], [L(-19.8, -47.6), 1]]
  .forEach(([p, li], i) => props.push({ kind: 'mlamp', x: p.x, z: p.z, rot: i * 1.9, s: 0.95 + 0.07 * (i % 3), v: i % 5, light: li, lit: 'always' }));

// ---------------------------------------------------------------- falls: the pools spill down the steps, the lowest over the rim
{
  const byId = {}; for (const p of pools) { byId[p.id] = p; p.level = isl.features.find((f) => f.type === 'pool' && f.x === p.x && f.z === p.z).level; }
  const link = (a, b, k) => { const A = byId[a], B = byId[b], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    W.addFall({ id: 'moon.' + a, region: 'moon', kind: 'water', from: v(A.x + ux * (A.r + 0.7), A.level, A.z + uz * (A.r + 0.7)), to: v(B.x - ux * (B.r - 0.5), B.level, B.z - uz * (B.r - 0.5)), width: k }); };
  link('w1', 'w2', 1.6); link('w2', 'w3', 1.8); link('e1', 'e2', 1.5); link('e2', 'e3', 1.7);
  const spill = (a, dw, du, wd) => { const A = byId[a]; let fx = A.x, fz = A.z; const ux = dw * UZ + du * UX, uz = -dw * UX + du * UZ, l = Math.hypot(ux, uz);
    for (let s = 0; s < 60; s += 0.25) { W.sample(isl, A.x + ux / l * s, A.z + uz / l * s, o); if (o.m <= 0) { fx = A.x + ux / l * (s - 1.2); fz = A.z + uz / l * (s - 1.2); break; } }
    W.addFall({ id: 'moon.' + a + '.rim', region: 'moon', kind: 'water', from: v(fx, A.level, fz), to: v(fx + ux / l * 6, W.CLOUD_Y, fz + uz / l * 6), width: wd }); };
  spill('w3', -0.55, -1, 2.2); spill('e3', 0.6, -1, 2.0); spill('still', -0.9, -0.5, 1.4);   // not b1: its fall hung through the stair's last flight
}
// ---------------------------------------------------------------- slabs broken off the rim, floating round it (lower, smaller)
[[-58, -40, -9, 7.5], [-40, -62, -15, 4.5], [52, -50, -12, 6.5], [70, -12, -7, 4.2], [-74, 4, -13, 5.2], [62, 38, -18, 8], [-30, 70, -10, 5.5]].forEach(([w, u, dy, r], k) => {
  const c = L(w, u);
  W.addIsland({ id: 'moon.slab' + k, region: 'moon', kind: 'islet', x: c.x, y: Mo.y + dy, z: c.z, rx: r, rz: r * (0.6 + 0.08 * k), rot: k * 1.7, hill: 0.4, depth: r * 1.7, keels: 1, wob: 0.16, rimH: 0.5, sq: 2.8,
    rock: 'karst', snowY: 9999, rockBias: 0.7,
    flora: [{ kind: 'flower', per100m2: 3, minDist: 0.9, mMin: 1, s: [0.3, 0.55], patch: { scale: 4, threshold: 0.1 } }, { kind: 'fern', per100m2: 2, minDist: 1.2, mMin: 1, s: [0.35, 0.6] }] });
});

// ---------------------------------------------------------------- the three of the moon
const wg = { x: TREE.x + 3.4 * UZ - 3.2 * UX, z: TREE.z - 3.4 * UX - 3.2 * UZ };   // 吴刚 south-east of the trunk, facing it
W.addNpc({ id: 'moon.wugang', who: 'wugang', region: 'moon', island: 'moon', pos: v(wg.x, yTo(wg.x, wg.z), wg.z), yaw: Math.atan2(TREE.x - wg.x, TREE.z - wg.z) + 0.5, pose: 'stand' });
const yt = { x: MORT.x + 0.9, z: MORT.z - 1.3 };
W.addNpc({ id: 'moon.yutu', who: 'yutu', region: 'moon', island: 'moon', pos: v(yt.x, yTo(yt.x, yt.z), yt.z), yaw: Math.atan2(MORT.x - yt.x, MORT.z - yt.z), pose: 'sit' });
W.addNpc({ id: 'moon.change', who: 'change', region: 'moon', island: 'moon', pos: v(EDGE.x, yTo(EDGE.x, EDGE.z), EDGE.z), yaw: Math.atan2(0 - EDGE.x, -10 - EDGE.z), pose: 'stand', gate: 'moonhall' }); // [duelsC] gate; she faces home
// [duelsC] 嫦娥's duet (the finale): the trigger is the hall terrace; the arena is the air over the island and the open sky
// south of it (r 150 round the hall reaches the south rim + 80 m); `need`: offered only once she has arrived (moon.arrived,
// WB.duel.startDuel reads gate.need); no bells on 广寒 — her mortar, the cassia and the hall are the instruments (duels/change.js)
W.addGate({ id: 'moonhall', name: T('place.gate.moon'), boss: 'change', region: 'moon', arena: { x: HALL.x, y: HALL_Y + 6, z: HALL.z, r: 150 }, trigger: 30, leash: 380,
  spawn: v((TREE.x + HALL.x) / 2 + 6, HALL_Y + 16, (TREE.z + HALL.z) / 2 - 12), bells: [], npc: 'moon.change', need: 'moon.arrived' });
isl._props = null;   // props were pushed after the probe above read them
W.addNote({ id: 'moon.tree', region: 'moon', pos: v(TREE.x - 6, yTo(TREE.x - 6, TREE.z + 5) + 3, TREE.z + 5), text: T('note.moon.tree') });
W.addNote({ id: 'moon.view', region: 'moon', pos: v(EDGE.x + 4, yTo(EDGE.x + 4, EDGE.z - 3) + 2.5, EDGE.z - 3), text: T('note.moon.view') });
{ const s = pools.find((p) => p.id === 'still'), hb = L(-34, 2), dr = L(30, -1);
  W.addNote({ id: 'moon.still', region: 'moon', pos: v(s.x - 3.5, s.level + 2.4, s.z + 1), text: T('note.moon.still') });
  W.addNote({ id: 'moon.herbs', region: 'moon', pos: v(hb.x + 2, yTo(hb.x, hb.z) + 2.2, hb.z - 2), text: T('note.moon.herbs') });
  W.addNote({ id: 'moon.door', region: 'moon', pos: v(dr.x, yTo(dr.x, dr.z) + 2.6, dr.z), text: T('note.moon.door') }); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
