/* Region: 千柱林 (pillars). Reference: Zhangjiajie / Wulingyuan quartz-sandstone pillar forest —
   100–300 m columns cut along vertical joints, horizontal bedding that weathers into ring ledges, flat
   tops crowned with pines (Huangshan pine: flat crown, leaning out of cracks), natural bridges (天生桥)
   where a joint block fell out between two columns. Magic: updrafts between the columns, hanging
   gardens on the tops. Everything is placed by a seeded RNG (deterministic) around three bells and
   the wind lanes between them: columns keep clear of the lanes, so the lanes become flying canyons. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v;
const REG = W.get('region', 'pillars'), CX = REG.x, CZ = REG.z;
const rnd = M.rng(0x51a7);

// ---------------------------------------------------------------- bells (three heights: crown, bridge, cloud floor)
const BELL_CROWN = v(CX - 150, 0, CZ + 165);   // y set from the crown pillar
const BELL_BRIDGE = v(CX - 20, 140, CZ - 10);
const BELL_FLOOR = v(CX + 140, -16, CZ - 150);

// ---------------------------------------------------------------- landmark pillars
const pillars = [];  // {id,x,z,top,r}
const capFlora = [
  { kinds: [['pine', 0.8, -0.5], ['maple', 0.2, 2]], clump: 16, per100m2: 1.5, minDist: 4.4, mMin: 1.4, slopeMax: 0.35, ages: [[0.5, 0.7, 0.3], [0.85, 1.25, 0.7]] },  // [land]  // [flora] 8a: fewer, larger pads on the caps
  { kind: 'bush', per100m2: 3.5, minDist: 1.5, mMin: 0.8, s: [0.4, 0.85] },
  { kind: 'fern', per100m2: 3, minDist: 1.1, mMin: 0.6, s: [0.4, 0.8] },
  { kind: 'flower', per100m2: 3, minDist: 0.9, mMin: 1, patch: { scale: 8, threshold: 0.15 }, s: [0.4, 0.8] },
  { kind: 'rock', per100m2: 0.8, minDist: 1.8, mMin: 0.3, cover: { rock: [0.3, 1] }, s: [0.3, 0.9] },
];
const BASE = -112; // feet hidden in the cloud sea
function pillar(id, x, z, top, r, extra) {
  const lean = extra && extra.still ? { x: 0, z: 0 } : { x: (rnd() - 0.5) * r * 0.5, z: (rnd() - 0.5) * r * 0.5 };
  W.addPillar({ id, region: 'pillars', x, z, top, height: top - BASE, r, lean, taper: 0.8 + rnd() * 0.12, capFlora });
  pillars.push({ id, x: x + lean.x, z: z + lean.z, top, r, bx: x, bz: z });
}
pillar('pillars.crown', BELL_CROWN.x, BELL_CROWN.z, 268, 19);
BELL_CROWN.y = 268 + 9;
// the bridge pair: a natural bridge spans between them; the bell hangs in the gap beneath it
pillar('pillars.gateW', BELL_BRIDGE.x - 36, BELL_BRIDGE.z, 196, 15, { still: true });
pillar('pillars.gateE', BELL_BRIDGE.x + 36, BELL_BRIDGE.z + 4, 181, 14, { still: true });

// ---------------------------------------------------------------- lanes first (the columns avoid them)
const lanes = [
  { id: 'pillars.crown-bridge', a: 'pillars.crown', b: 'pillars.bridge', pts: [BELL_CROWN, v(CX - 128, 280, CZ + 140), v(CX - 108, 250, CZ + 112), v(CX - 70, 205, CZ + 70), v(CX - 30, 165, CZ + 40), v(BELL_BRIDGE.x - 4, 142, BELL_BRIDGE.z + 26), v(BELL_BRIDGE.x, 140, BELL_BRIDGE.z - 11)] },
  { id: 'pillars.bridge-floor', a: 'pillars.bridge', b: 'pillars.floor', pts: [v(BELL_BRIDGE.x, 140, BELL_BRIDGE.z - 11), v(BELL_BRIDGE.x + 3, 136, BELL_BRIDGE.z - 34), v(CX + 30, 95, CZ - 70), v(CX + 95, 35, CZ - 110), v(CX + 125, 2, CZ - 140), BELL_FLOOR] },
  { id: 'pillars.floor-crown', a: 'pillars.floor', b: 'pillars.crown', pts: [BELL_FLOOR, v(CX + 175, 20, CZ - 60), v(CX + 170, 80, CZ + 60), v(CX + 90, 160, CZ + 175), v(CX - 40, 235, CZ + 215), v(CX - 120, 280, CZ + 190), BELL_CROWN] },
];
const laneSamples = [];
for (const l of lanes) {
  // sample the Catmull-Rom curve through an unregistered lane object (lanePoint builds its cache lazily)
  const probe = { pts: l.pts.map((p) => v(p.x, p.y, p.z)) }, o = {};
  for (let i = 0; i <= 120; i++) { W.lanePoint(probe, i / 120, o); laneSamples.push({ x: o.x, y: o.y, z: o.z }); }
}
// distance from a vertical column (x,z) [BASE..top] of radius r to the nearest lane sample
function laneGap(x, z, top, r) {
  let best = Infinity;
  for (const s of laneSamples) {
    const dh = Math.hypot(s.x - x, s.z - z), dy = s.y > top ? s.y - top : 0;
    best = Math.min(best, Math.hypot(Math.max(0, dh - r), dy));
  }
  return best;
}

// ---------------------------------------------------------------- the forest: rejection-sampled columns
const placedFree = (x, z, r) => {
  for (const p of pillars) if (Math.hypot(p.bx - x, p.bz - z) < (p.r + r) * 1.3 + 16) return false;
  return true;
};
let tries = 0, n = 0;
while (n < 44 && tries < 6000) {
  tries++;
  const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (REG.r - 40), x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d;
  const r = 7 + Math.pow(rnd(), 1.6) * 15;
  // taller toward the north-west crown, lower toward the south-east cloud floor; slender ones taller
  const grad = M.sat(0.5 + ((CZ - z) * -0.6 + (CX - x) * 0.6) / (REG.r * 1.6));
  const top = Math.round(45 + (0.25 + 0.75 * grad) * (110 + rnd() * 120) + (r < 11 ? 20 : 0));
  if (!placedFree(x, z, r)) continue;
  if (laneGap(x, z, top + 4, r * 1.35) < 12) continue;
  if (Math.hypot(x - BELL_BRIDGE.x, z - BELL_BRIDGE.z) < 30 + r) continue;
  pillar('pillars.c' + String(n).padStart(2, '0'), x, z, Math.min(top, 262), r);
  n++;
}

// ---------------------------------------------------------------- natural bridges
const bridges = [];
const LANES_CLEAR = (pts, r) => {
  for (const s of laneSamples) for (let i = 0; i < pts.length - 1; i++) {
    const t = M.segT(pts[i], pts[i + 1], s), q = M.mix(pts[i], pts[i + 1], t);
    if (M.range(q, s) < r + 10) return false;
  }
  return true;
};
function bridge(id, A, B, y, rise, r) {
  // anchors sit inside each column, so the arch ends are buried in rock
  const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  const a = v(A.x + ux * A.r * 0.55, y, A.z + uz * A.r * 0.55), b = v(B.x - ux * B.r * 0.55, y + (rnd() - 0.5) * 4, B.z - uz * B.r * 0.55);
  const f = W.addArch({ id, region: 'pillars', a, b, rise, r, rEnd: r * 1.5, n: 9 });
  bridges.push(f); return f;
}
const gw = pillars[1], ge = pillars[2];
bridge('pillars.bridge', gw, ge, 156, 8, 5.2)._used = new Set([gw.id, ge.id]);
// three more between neighbouring columns at similar heights, kept off the lanes
{
  const cand = [];
  for (let i = 3; i < pillars.length; i++) for (let j = i + 1; j < pillars.length; j++) {
    const A = pillars[i], B = pillars[j], d = Math.hypot(A.x - B.x, A.z - B.z), gap = d - (A.r + B.r) * 1.15;
    if (gap < 18 || gap > 55) continue;
    const y = Math.min(A.top, B.top) - 28 - (i * 7 + j * 13) % 30;
    if (y < 40) continue;
    cand.push({ A, B, y, score: gap + Math.abs(A.top - B.top) * 0.2 });
  }
  cand.sort((p, q) => p.score - q.score || p.A.id.localeCompare(q.A.id));
  let k = 0;
  for (const c of cand) {
    if (k >= 3) break;
    if (bridges.some((f) => f._used && (f._used.has(c.A.id) || f._used.has(c.B.id)))) continue;
    const pts = [v(c.A.x, c.y, c.A.z), v((c.A.x + c.B.x) / 2, c.y + 8, (c.A.z + c.B.z) / 2), v(c.B.x, c.y, c.B.z)];
    if (!LANES_CLEAR(pts, 8)) continue;
    const f = bridge('pillars.arch' + k, c.A, c.B, c.y, 5 + (k * 3) % 7, 3.6 + k * 0.6);
    f._used = new Set([c.A.id, c.B.id]); k++;
  }
}
// a few needle spires between the columns (no caps)
{
  let k = 0, t = 0;
  while (k < 8 && t < 2000) {
    t++;
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (REG.r - 30), x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d, r = 3 + rnd() * 3, top = 50 + rnd() * 110;
    if (!placedFree(x, z, r) || laneGap(x, z, top + 4, r * 1.4) < 12) continue;
    let near = false; for (const f of bridges) { const b = f.bounds; if (x > b.minX - 15 && x < b.maxX + 15 && z > b.minZ - 15 && z < b.maxZ + 15) near = true; }
    if (near) continue;
    W.addFormation({ id: 'pillars.spire' + k, region: 'pillars', kind: 'spire',
      path: [{ x, y: BASE, z, r: r * 1.5 }, { x, y: BASE + (top - BASE) * 0.5, z, r }, { x: x + (rnd() - 0.5) * 3, y: top - 8, z: z + (rnd() - 0.5) * 3, r: r * 0.55 }, { x: x + (rnd() - 0.5) * 4, y: top, z, r: r * 0.12 }] });
    pillars.push({ id: 'spire' + k, x, z, top, r, bx: x, bz: z });
    k++;
  }
}

// ---------------------------------------------------------------- bells, lanes, notes
W.addBell({ id: 'pillars.crown', region: 'pillars', island: 'pillars.crown', name: '千柱林', pos: BELL_CROWN });
// hung just south of the bridge's underside: in its shadow, but open to the sky
W.addBell({ id: 'pillars.bridge', region: 'pillars', island: null, name: '千柱林', pos: v(BELL_BRIDGE.x, BELL_BRIDGE.y, BELL_BRIDGE.z - 11) });
W.addBell({ id: 'pillars.floor', region: 'pillars', island: null, name: '千柱林', pos: BELL_FLOOR });
for (const l of lanes) W.addLane({ id: l.id, a: l.a, b: l.b, pts: l.pts.map((p) => v(p.x, p.y, p.z)), r: 9 });
W.addNote({ id: 'pillars.bridge', region: 'pillars', pos: v(BELL_BRIDGE.x, 132, BELL_BRIDGE.z - 14), text: '两根石柱握着手，手底下挂着一枚铃。' });
W.addNote({ id: 'pillars.crown', region: 'pillars', pos: v(BELL_CROWN.x + 4, 283, BELL_CROWN.z - 6), text: '松树把根扎进石缝，替整座山守着天。' });
W.addNote({ id: 'pillars.floor', region: 'pillars', pos: v(BELL_FLOOR.x - 12, -8, BELL_FLOOR.z + 10), text: '云海底下，石柱的脚还在往深处走。' });

// ---------------------------------------------------------------- [ways] 风伯's gate: the hall of columns north of the bridge pair
{ // the arena is the widest open hall in the forest (≥ 55 m to the nearest column at y 150, nine columns within 110 m):
  // gusts change direction between the columns, which are cover and narrows at once. 风伯 waits on the nearest cap.
  const A = { x: CX, y: 150, z: CZ + 90, r: 140 };
  let cap = null, best = Infinity;
  for (const p of pillars) { if (!/^pillars\.c\d/.test(p.id)) continue; const d = Math.hypot(p.x - (A.x + 56), p.z - (A.z - 65)); if (d < best) { best = d; cap = p; } }
  const ci = W.get('island', cap.id), so = {}, fy = Math.atan2(A.x - cap.x, A.z - cap.z), px = cap.x + Math.sin(fy) * 6.2, pz = cap.z + Math.cos(fy) * 6.2; W.sample(ci, px, pz, so); // [cast] 8a: on the rim before the open hall (stood among the bushes of the cap's middle)
  W.addNpc({ id: 'pillars.fengbo', who: 'fengbo', region: 'pillars', island: cap.id, pos: v(px, so.top + 0.05, pz), yaw: fy, pose: 'stand', gate: 'pillarsgate' });
  W.addGate({ id: 'pillarsgate', name: root.WB.text.t('place.gate.pillars'), boss: 'fengbo', region: 'pillars', arena: A, trigger: 36, leash: 400,
    spawn: v(A.x, A.y + 10, A.z), bells: ['pillars.crown', 'pillars.bridge', 'pillars.floor'], npc: 'pillars.fengbo' });
}
// [ways] updrafts: the air rises in the gaps between the columns (the bridge pair's gap lifts you to the bell under the bridge)
W.addDraft({ id: 'pillars.gap', region: 'pillars', pos: v(BELL_BRIDGE.x, W.FLOOR_Y, BELL_BRIDGE.z + 2), r: 16, h: 186, v: 13 });
W.addDraft({ id: 'pillars.west', region: 'pillars', pos: v(CX - 140, W.FLOOR_Y, CZ - 60), r: 22, h: 290, v: 12 });
W.addDraft({ id: 'pillars.north', region: 'pillars', pos: v(CX + 30, W.FLOOR_Y, CZ + 240), r: 24, h: 300, v: 11 });
W.addDraft({ id: 'pillars.south', region: 'pillars', pos: v(CX + 205, W.FLOOR_Y, CZ - 285), r: 22, h: 250, v: 11 });
})(typeof globalThis !== 'undefined' ? globalThis : this);
