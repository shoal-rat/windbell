/* Region: 望月台 (vista). One high, lonely stone table squarely facing the moon.
   Real places and what we take from each (DESIGN §4.2 lists none for it; these are ours):
   · Tianzi-shan / Huangshan lookouts (天子山, 黄山 光明顶 观日台) — a flat summit of bare rock at the end of a long climb,
     a low stone parapet, a few wind-bent pines, nothing between you and the horizon; the view is the reason the
     place exists, so the platform is cut level and everything faces one way.
   · Mount Tai's Jade Emperor summit (泰山 玉皇顶) and Fushimi's mountain gates — a single large gate at the edge
     of the summit frames the sky; a line of stone lanterns leads to it.
   · Cappadocian / Zhangjiajie mesas (桌状山) — a hard cap rock protects a lone table while the softer stone round it
     wears away: flat top, sheer sides, a tapering foot.
   · palette — pale weathered stone, dark pines, vermilion torii, warm lanterns against the cold moon.
   Design: a flat paved terrace at y ≈ 200 on a lone table with a tapering keel; the big torii on the north lip
   frames the moon; lanterns lead from the south stair head to it; a spiral of small stepping stones climbs to it
   from the tower side of home; the air north of it stays empty (the lane to the moon starts here later).
   Magic: when all bells have rung, a lane to the moon lights here (later round). Bell: under the great torii. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v;
const REG = W.get('region', 'vista');
const CX = REG.x, CZ = REG.z, Y = 196, MOON_YAW = Math.atan2(0.12, 0.9);
const TERR = { x: CX, z: CZ + 6, y: 201 };
const LIPZ = CZ + 34;   // north lip of the terrace
const props = [];
props.push({ kind: 'torii', x: CX + Math.sin(MOON_YAW) * 30, z: CZ + 6 + Math.cos(MOON_YAW) * 30, rot: MOON_YAW, s: 3.2, glow: true });
props.push({ kind: 'stele', x: CX - 10, z: CZ + 26, rot: MOON_YAW + 0.3, s: 1.1 });
props.push({ kind: 'stairs', x: CX, z: CZ - 40, to: { x: CX, z: CZ - 21 }, w: 5, steps: 10 });
W.addIsland({ id: 'vista', region: 'vista', name: '望月台', kind: 'vista', x: CX, y: Y, z: CZ, rx: 48, rz: 44, rot: 0.2, hill: 2, sq: 2.6, wob: 0.08, depth: 150,
  keels: [{ a: 0, d: 0, r: 0.42, k: 1.25 }, { a: 2.4, d: 0.35, r: 0.25, k: 0.7 }], strata: 9, rimH: 1.6, lip: 2.5, rockBias: 0.45,
  features: [
    { type: 'flat', x: TERR.x, z: TERR.z, r: 27, y: TERR.y, blend: 6, pave: true },
    { type: 'stairs', from: { x: CX, z: CZ - 42, y: 197 }, to: { x: CX, z: CZ - 21, y: TERR.y }, w: 5, steps: 10, blend: 1.5 },
  ],
  flora: [
    { kind: 'pine', per100m2: 0.16, minDist: 8, slopeMax: 0.4, mMin: 2.5, cover: { path: [0, 0.02] }, ages: [[0.35, 0.55, 0.35], [0.65, 1.0, 0.65]], out: [{ x: TERR.x, z: TERR.z, r: 30 }, { x: 16, z: 940, r: 64 }] },  // [land] (+ houyi's arena)
    { kinds: [['bush', 0.6], ['azalea', 0.4]], per100m2: 0.5, minDist: 2.4, mMin: 2, cover: { path: [0, 0.02] }, slopeMax: 0.45, s: [0.4, 0.8], patch: { scale: 14, threshold: 0.05, soft: 0.2 }, out: [{ x: TERR.x, z: TERR.z, r: 29 }], seed: 3 },
    { kind: 'rock', per100m2: 1.8, minDist: 2.0, mMin: 0.8, cover: { path: [0, 0.02] }, s: [0.5, 1.4] },
    { kind: 'pampas', per100m2: 1.5, minDist: 1.6, mMin: 2, cover: { path: [0, 0.02] }, slopeMax: 0.4, s: [0.6, 1.0], patch: { scale: 9, threshold: 0.1 }, out: [{ x: TERR.x, z: TERR.z, r: 29 }] },
  ],
  props });
// lanterns from the stair head to the torii: a lamp row (two files)
{
  const pts = [];
  for (let i = 0; i < 6; i++) { const z = CZ - 18 + i * 8.5; pts.push({ x: CX - 4.5 + Math.sin(MOON_YAW) * (z - CZ), z, rot: MOON_YAW }, { x: CX + 4.5 + Math.sin(MOON_YAW) * (z - CZ), z, rot: MOON_YAW }); }
  const row = W.addRow({ id: 'vista.walk', region: 'vista', island: 'vista', pts, s: 1.0, reward: 'note:vista.walk' });
  for (const q of row.props) props.push(q);
  W.rowY(row);
}

// ---------------------------------------------------------------- the spiral of stepping stones, climbing from the home side
const STONES = [];
{
  const n = 13;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), a = Math.PI * (1.05 - 2.35 * t), d = 112 - 30 * t;      // from the south-west, round the east, up the north-west
    const x = CX + Math.sin(a) * d, z = CZ + Math.cos(a) * d * 0.92, y = Math.round(72 + 118 * t), r = 7 + 3 * ((k * 5) % 3) / 2;
    if (Math.cos(a) > 0.82 && Math.abs(Math.sin(a)) < 0.35) continue;   // keep the air north of the table empty
    W.addIsland({ id: 'vista.s' + k, region: 'vista', kind: 'islet', x, y, z, rx: r, rz: r * 0.85, rot: k * 1.3, hill: 0.8, depth: r * 1.4, keels: 1, wob: 0.18, rimH: 0.7,
      flora: [{ kind: 'pine', per100m2: k % 3 === 0 ? 3 : 0.01, minDist: 4, mMin: 2, s: [0.5, 0.8] }, { kind: 'rock', per100m2: 3, minDist: 1.6, mMin: 0.6, s: [0.4, 1] }, { kind: 'pampas', per100m2: 4, minDist: 1.2, mMin: 1.2, s: [0.5, 0.9] }] });
    STONES.push({ x, y, z, r });
  }
}

// ---------------------------------------------------------------- the bell, the archer, rings, notes
const isl = W.get('island', 'vista'), o = {};
const toriiP = props[0];
W.addBell({ id: 'vista', region: 'vista', island: 'vista', name: '望月台', pos: v(toriiP.x, TERR.y + 7.5, toriiP.z) });
W.addNpc({ id: 'vista.houyi', who: 'houyi', region: 'vista', island: 'vista', pos: v(CX + 5.4, (W.sample(isl, CX + 5.4, CZ + 29.5, o), o.top) + 0.02, CZ + 29.5), yaw: MOON_YAW, /* [cast] 8a: 6 m inside the great gate, framed by it (was behind its east post) */ pose: 'stand',
  gate: 'vistagate' }); // [ways] he waits on the lip; his gate is the sky in front of him (below)
// [ways] 后羿's gate: the open sky before the moon, north of the lip (its trigger ≥ 30 m clear of the bell in the torii, so
// ringing the bell never starts the duel); 月阶 climbs through it (riding a lane never starts a duel)
W.addGate({ id: 'vistagate', name: root.WB.text.t('place.gate.vista'), boss: 'houyi', region: 'vista', arena: { x: CX, y: 245, z: CZ + 95, r: 110 }, trigger: 36, leash: 380,
  spawn: v(CX, 250, CZ + 95), bells: ['vista'], npc: 'vista.houyi' });
// [ways] 月阶: when all 24 bells have rung, a lane rises from the terrace (F: 16, 200, 900 — the lane starts 6 m over the
// paving) through the great torii, past the bell, to the south rim of 广寒 (W.MOON; [moon] 6c moved it onto the moon line)
{
  // [moon] 6c: level through the torii, then up the lip's moon line to the bay in 广寒's south rim (regions/moon.js BAY = 33 m
  // short of W.MOON along the line), rising fast first and arriving level, so the eye on the stair stays on or over the
  // lip→rim sight line (the moon keeps clear of the island's skyline all the way up: tests/moon.test.cjs); one gentle
  // bow to the west reads as a single curve from the terrace
  const F = W.MOONSTAIR_FROM, Mo = W.MOON, UX = 0.13213, UZ = 0.99123, B = { x: Mo.x - 33 * UX, z: Mo.z - 33 * UZ }, pts = [], zT = 940, yT = F.y + 9, yE = Mo.y + 19;
  for (let i = 0; i <= 2; i++) { const s = i / 2; pts.push(v(F.x + 1.2 * s, F.y + 6 + (yT - F.y - 6) * s, F.z + (zT - F.z) * s)); }   // through the torii
  for (let i = 1; i <= 16; i++) {
    const s = i / 16, x0 = F.x + 1.2, z = zT + (B.z - zT) * s;
    pts.push(v(x0 + (B.x - x0) * s - 11 * Math.sin(Math.PI * s), yT + (yE - yT) * (1 - Math.pow(1 - s, 2.2)), z));
  }
  W.addLane({ id: 'moonstair', kind: 'stair', need: 'way.moonstair', name: root.WB.text.t('place.moonstair'), a: 'vista', b: null, pts, r: 10, speed: 70,
    ends: [{ x: F.x, y: F.y, z: F.z, region: 'vista' }, { x: B.x, y: Mo.y, z: B.z, region: 'moon' }] });
}
// [ways] updraft on the windward (south) face of the table: from the low stepping stones up to the terrace
W.addDraft({ id: 'vista.south', region: 'vista', pos: v(CX, 40, CZ - 72), r: 20, h: 170, v: 12 });
W.addPatch({ id: 'vista.bf', region: 'vista', island: 'vista', kind: 'bellflower', pos: v(CX - 30, (W.sample(isl, CX - 30, CZ - 8, o), o.top) + 0.8, CZ - 8), r: 6, n: 10, reward: 'charge' });
// 风径: up the spiral, one ring beside each stone (outside it), ending over the terrace
const ring = STONES.filter((_, i) => i % 2 === 1).map((s) => { const dx = s.x - CX, dz = s.z - CZ, l = Math.hypot(dx, dz); return v(s.x + dx / l * (s.r + 13), s.y + 10, s.z + dz / l * (s.r + 13)); });
ring.push(v(CX, TERR.y + 14, CZ - 10));
W.addCourse({ id: 'vista.spiral', region: 'vista', r: 9, pts: ring });
W.addNote({ id: 'vista.walk', region: 'vista', pos: v(CX - 6, TERR.y + 3, CZ + 22), text: '这里什么都没有，只有对面那一轮月亮。', draft: true });
W.addNote({ id: 'vista.stones', region: 'vista', pos: v(STONES[3].x, STONES[3].y + 6, STONES[3].z), text: '一块石头接一块石头，路是绕着走的。', draft: true });
W.addNote({ id: 'vista.lip', region: 'vista', pos: v(CX - 14, TERR.y + 3, LIPZ - 2), text: '弓一直背着，箭一直没有搭上。', draft: true });
})(typeof globalThis !== 'undefined' ? globalThis : this);
