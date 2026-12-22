/* Region: 镜原 (mirror) — owner east (round 6a). A wide, almost level island under a film of water: the sky lies twice.
   Real places (study: docs/api/east.md §study): Salar de Uyuni in the rainy season — a few centimetres of water over a
   salt crust as flat as a table; the horizon disappears, clouds and stars lie under your feet; the crust cracks into
   hexagonal ridges that show through the film; low islands stand in it — and a tidal flat at dusk (ripples only where
   something touches the water, wind in patches).
   Design from that logic: one level salt plain 300 × 250 m at y 40.30 under water at y 40.36 (the terrain shader and
   water-mirror.js read W.MIRROR); low white islets of salt crust and limestone with reeds at the waterline and a few
   birches; a line of stone torii standing in the water leads from the home side (WSW) to the centre; one tall salt
   tower with a wide cap. Magic: the mirror holds the whole night sky. 精卫 perches on the east rim, facing the open sea
   of clouds she is filling. Bells: inside the last torii a hand above the water · under the cap of the salt tower. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v, T = root.WB.text.t;
const REG = W.get('region', 'mirror');
const C = { x: REG.x, z: REG.z }, FLOOR = 40.3, LEVEL = 40.36;
/** [east] the mirror plain: water level over the salt floor inside the disc (render: terrain salt + water-mirror pass). */
W.MIRROR = { x: C.x, z: C.z, r: 340, floor: FLOOR, level: LEVEL };
const o = {};
const top = (isl, x, z) => (W.sample(isl, x, z, o), o.m > 0 ? o.top : -Infinity);
const h01 = (x, z, s) => M.hash2(Math.round(x * 4), Math.round(z * 4), s);

// ---------------------------------------------------------------- islets: low white mounds standing in the water
// [x off, z off, r, h] — off the torii line, scattered as Uyuni's islands are (a few big, more small)
const ISLETS = [[-120, 92, 22, 3.4], [96, 118, 15, 2.2], [150, -60, 19, 2.8], [-40, -128, 12, 1.6], [42, 46, 9, 1.3], [-178, -30, 10, 1.8], [8, -70, 7, 1.1], [205, 40, 11, 1.9]]
  .map(([dx, dz, r, h]) => ({ x: C.x + dx, z: C.z + dz, r, h }));
const TOWER = { x: C.x - 92, z: C.z + 150 };          // the salt tower, NNW of the centre (on the biggest islet's shoulder)
const PERCH = { x: C.x + 297, z: C.z + 8 };           // 精卫's perch: a salt hump ~9 m inside the east rim (tested)
const HOME = (() => { const dx = -C.x, dz = -10 - C.z, l = Math.hypot(dx, dz); return { x: dx / l, z: dz / l }; })();   // toward home (WSW)
const LINE = [0, 1, 2, 3, 4, 5].map((i) => { const d = 228 - i * 45.6; return { x: C.x + HOME.x * d, z: C.z + HOME.z * d }; });
const LINE_YAW = Math.atan2(-HOME.x, -HOME.z);        // the torii face along the line, toward the centre

const feats = [{ type: 'flat', x: C.x, z: C.z, r: 420, y: FLOOR, blend: 4 }];
for (const s of ISLETS) feats.push({ type: 'mound', x: s.x, z: s.z, r: s.r, h: s.h + (FLOOR - 40) });
feats.push({ type: 'mound', x: TOWER.x, z: TOWER.z, r: 16, h: 2.4 });   // the tower's foot
feats.push({ type: 'mound', x: PERCH.x, z: PERCH.z, r: 5, h: 1.4 });     // 精卫's perch
const flora = [
  // reeds in a band round each islet at the waterline (Uyuni has none; a tidal marsh does) — tufts, not a ring
  { kinds: [['reed', 0.85], ['pampas', 0.15]], per100m2: 9, minDist: 0.9, mMin: 3, s: [0.6, 1.1], in: ISLETS.map((s) => ({ x: s.x, z: s.z, r: s.r * 1.02 })),
    out: ISLETS.map((s) => ({ x: s.x, z: s.z, r: s.r * 0.62 })), patch: { scale: 7, threshold: -0.15, soft: 0.3 }, yMax: LEVEL + 0.9 },
  // birches on the bigger islets, a few, old and young, leaning off the wind
  { kind: 'birch', per100m2: 0.9, minDist: 5, mMin: 3, ages: [[0.5, 0.7, 0.35], [0.85, 1.15, 0.5], [1.2, 1.35, 0.15]], in: ISLETS.filter((s) => s.r >= 12).map((s) => ({ x: s.x, z: s.z, r: s.r * 0.55 })), yMin: LEVEL + 0.8 },
  { kinds: [['bush', 0.5], ['flower', 0.3], ['rock', 0.2]], per100m2: 3, minDist: 1.3, mMin: 3, s: [0.4, 0.9], in: ISLETS.map((s) => ({ x: s.x, z: s.z, r: s.r * 0.7 })), yMin: LEVEL + 0.5, seed: 5 },
  { kind: 'rock', per100m2: 0.8, minDist: 2.4, mMin: 2, s: [0.5, 1.3], in: [{ x: TOWER.x, z: TOWER.z, r: 15 }], seed: 9 },
];
const props = [];
W.addIsland({ id: 'mirror', region: 'mirror', name: T('place.mirror.plain'), kind: 'mirror', x: C.x, y: 40, z: C.z, rx: 300, rz: 252, rot: 0.25, hill: 0, rimH: 0.75, lip: 7,
  sq: 2.3, wob: 0.07, depth: 120, keels: [{ a: 0.3, d: 0.1, r: 0.42, k: 1.3 }, { a: 2.5, d: 0.45, r: 0.26, k: 0.8 }, { a: 4.4, d: 0.5, r: 0.22, k: 0.7 }], strata: 7,
  lobes: [{ a: 1.9, d: 0.75, r: 0.25 }], features: feats, flora, props, snowY: 2000, rockBias: 4 });   // salt and bare limestone: no sward (grass tufts follow cover.grass)
const isl = W.get('island', 'mirror');

// ---------------------------------------------------------------- the torii in the water, the salt tower, the lanterns
// [east] 6c: a few paper lanterns already drift beside the torii line at night (tōrō-nagashi): warm lights doubled in the
// black film — the plain is found at night by them and by the gates' silhouettes (the row of nine still lights by skimming)
[[1, 7, 0.35], [2, -9, 0.6], [3, 6, 0.2], [4, -7, 0.75]].forEach(([i, side, f]) => {
  const a = LINE[i], b = LINE[i + 1], x = a.x + (b.x - a.x) * f - HOME.z * side, z = a.z + (b.z - a.z) * f + HOME.x * side;
  props.push({ kind: 'floatlamp', x, z, lit: 'always', v: (i * 3) % 5, s: 0.9 + 0.1 * i, rot: i * 1.7 });
});
LINE.forEach((p, i) => props.push({ kind: 'storii', x: p.x, z: p.z, rot: LINE_YAW, s: 1.05 + 0.07 * i + 0.08 * h01(p.x, p.z, 3), v: (i * 2 + 1 + Math.floor(h01(C.x, C.z, 1) * 5)) % 5, clear: 3 }));
W.MIRROR.pendant = { x: LINE[2].x - HOME.z * 5.5, y: LEVEL + 0.04, z: LINE[2].z + HOME.x * 5.5 };   // [quest] 明珰: the goddess's pendant lies at the foot of the third torii, on the right as one comes from home
W.addFormation({ id: 'mirror.tower', region: 'mirror', island: 'mirror', kind: 'pillar', rock: { strata: 5 },
  path: [{ x: TOWER.x, y: 30, z: TOWER.z, r: 9 }, { x: TOWER.x + 0.8, y: 58, z: TOWER.z - 0.5, r: 5.6 }, { x: TOWER.x + 1.4, y: 80, z: TOWER.z - 1, r: 4.8 },
    { x: TOWER.x + 1.6, y: 86, z: TOWER.z - 1, r: 8 }, { x: TOWER.x + 1.6, y: 89, z: TOWER.z - 1, r: 13.5 }, { x: TOWER.x + 1.6, y: 93, z: TOWER.z - 1, r: 14.5 }] });
// salt crust boulders and small cairns at the foot and round the islets (one family, see props-east.js)
ISLETS.forEach((s, i) => { for (let k = 0; k < 2 + (i % 3); k++) { const a = h01(s.x, s.z, 10 + k) * 6.283, d = s.r * (0.75 + 0.3 * h01(s.x, s.z, 20 + k));
  props.push({ kind: 'saltrock', x: s.x + Math.cos(a) * d, z: s.z + Math.sin(a) * d, rot: a * 1.7, s: 0.6 + 1.4 * h01(s.x, s.z, 30 + k), v: (i + k * 2) % 6 }); } });
// a row of small floating lanterns: from the third torii it curves south and back to the tower's islet
{
  const pts = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8, a = -0.9 + t * 2.6, rr = 128 - 40 * Math.sin(t * Math.PI);
    pts.push({ x: C.x - 30 + Math.cos(a + Math.PI) * rr * 0.9, z: C.z + 30 + Math.sin(a + Math.PI) * rr * 0.75 + 30 * t });
  }
  const row = W.addRow({ id: 'mirror.lamps', region: 'mirror', island: 'mirror', kind: 'floatlamp', pts, s: 1.0, reward: 'note:mirror.lamps' });
  row.props.forEach((q, i) => { q.v = (i * 7) % 5; props.push(q); });
  W.rowY(row);
}

// ---------------------------------------------------------------- [east] 6c: the rim — brine seeps over it in thin falls that fray to mist
// in the fall to the cloud sea; salt stalactites hang under the lip all round (props-east.js saltdrip); none on 精卫's side
{
  const edgeAt = (a) => { let r0 = 150; for (let r = 150; r < 420; r += 1) { W.sample(isl, C.x + Math.cos(a) * r, C.z + Math.sin(a) * r, o); if (o.m <= 0) { r0 = r; break; } } return r0; };
  [1.2, 2.05, 2.75, 3.6, 4.5, 5.3].forEach((a, i) => {
    const re = edgeAt(a), cx = Math.cos(a), cz = Math.sin(a);
    W.addFall({ id: 'mirror.brine' + i, region: 'mirror', kind: 'water', from: v(C.x + cx * (re - 12), LEVEL, C.z + cz * (re - 12)), to: v(C.x + cx * (re + 26), W.CLOUD_Y, C.z + cz * (re + 26)), width: 1.1 + 1.3 * h01(a, i, 41) });
  });
  for (let k = 0; k < 64; k++) {
    const a = (k + 0.6 * h01(k, 1, 42)) / 64 * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.22) continue;
    const re = edgeAt(a), d = re - 1.2 - 2.5 * h01(k, 2, 43), x = C.x + Math.cos(a) * d, z = C.z + Math.sin(a) * d;
    W.sample(isl, x, z, o); if (o.m <= 0.2) continue;
    props.push({ kind: 'saltdrip', x, z, y: o.bot + 0.3, rot: a + Math.PI / 2 + 0.4 * (h01(k, 3, 44) - 0.5), s: 1.2 + 2.6 * h01(k, 4, 45) ** 1.5, v: (k * 7) % 6 });
  }
}

// ---------------------------------------------------------------- bells
const last = LINE[5];
W.addBell({ id: 'mirror.torii', region: 'mirror', island: 'mirror', name: T('place.mirror.plain'), pos: v(last.x, FLOOR + 4.3, last.z) });   // between the posts, hung from the tie beam
W.addBell({ id: 'mirror.tower', region: 'mirror', island: null, name: T('place.mirror.tower'), pos: v(TOWER.x + 1.6 + 17.5, 84.5, TOWER.z - 1) });   // just off the cap's east brim, at its lip
W.addLane({ id: 'mirror.torii-tower', a: 'mirror.torii', b: 'mirror.tower', r: 9,
  pts: [W.get('bell', 'mirror.torii').pos, v(last.x + 14, 12 + LEVEL, last.z + 34), v(TOWER.x + 52, 62, TOWER.z - 24), v(TOWER.x + 34, 82, TOWER.z - 2), W.get('bell', 'mirror.tower').pos] });
W.addDraft({ id: 'mirror.tower', region: 'mirror', pos: v(TOWER.x + 24, 43, TOWER.z - 10), r: 12, h: 60, v: 11 });   // warm air off the salt rises along the tower

// ---------------------------------------------------------------- 精卫 and her gate (docs/api/world.md §gates)
W.addNpc({ id: 'mirror.jingwei', who: 'jingwei', region: 'mirror', island: 'mirror', pos: v(PERCH.x, top(isl, PERCH.x, PERCH.z) + 0.02, PERCH.z), yaw: Math.PI / 2, pose: 'stand', gate: 'mirrorgate' });
props.push({ kind: 'floatlamp', x: PERCH.x - 6, z: PERCH.z + 4, lit: 'always', v: 2, s: 1.1 });   // her light at night (and the twig's ember)
W.addGate({ id: 'mirrorgate', name: T('place.gate.mirror'), boss: 'jingwei', region: 'mirror', arena: { x: C.x + 190, y: 66, z: C.z + 10, r: 120 }, trigger: 34, leash: 380, // [duelsB] y 88 → 66: the chase is flown 6–46 m over the mirror (the twins rise from it)
  spawn: v(C.x + 205, 78, C.z + 10), bells: ['mirror.torii', 'mirror.tower'], npc: 'mirror.jingwei' });

// ---------------------------------------------------------------- things to find: wisps, notes
const big = ISLETS[0];
W.addPatch({ id: 'mirror.wisp', region: 'mirror', island: 'mirror', kind: 'wisp', pos: v(big.x + 4, top(isl, big.x + 4, big.z - 3) + 1.2, big.z - 3), r: 8, n: 10,
  to: v(TOWER.x + 12, LEVEL + 2.5, TOWER.z - 14) });
const N = (id, x, y, z) => W.addNote({ id: 'mirror.' + id, region: 'mirror', pos: v(x, y, z), text: T('note.mirror.' + id) });
N('sky', LINE[1].x, LEVEL + 3.5, LINE[1].z);
N('salt', ISLETS[6].x + 3, LEVEL + 2.5, ISLETS[6].z + 6);
N('tower', TOWER.x + 4, 96, TOWER.z - 1);
N('rim', PERCH.x - 18, LEVEL + 4, PERCH.z - 14);
N('lamps', C.x - 140, LEVEL + 3, C.z - 60);
})(typeof globalThis !== 'undefined' ? globalThis : this);
