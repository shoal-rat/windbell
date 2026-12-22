/* Stepping-stone islets (飞石): small floating isles (r 8–30 m) so that the next landing spot is always in
   view. Along the straight line from home to every outer region centre there is an islet at least every
   220 m (measured as horizontal distance to the nearest island of any kind ≤ 110 m along the line), their
   altitudes easing from home's toward the region's; plus sparse loose islets elsewhere. Loaded after the
   region files: islets keep clear of every island and formation already registered, and never enter a
   region disc that has its own islands (an empty region gets placeholder stones up to its centre).
   Deterministic (seeded hash). ≤ 120 islets in total. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math;
const { hash2, hashStr, lerp, smooth, TAU } = M;
const home = W.get('region', 'home');
const MAX = 150, SPACING = 150, GAP = 20;   // [world] 150: + neighbour lines between regions
const placed = [];   // {x,z,r,y}

// flora variants: each islet gets one look
const T = (kinds, per, md = 5) => ({ kinds, per100m2: per, minDist: md, cover: { path: [0, 0.05] }, slopeMax: 0.32, mMin: 3, s: [0.7, 1.2] });
const U = W.DEFAULT_FLORA.slice(1);
const LOOKS = [
  [T([['pine', 1]], 0.9)].concat(U),
  [T([['sakura', 0.8], ['bush', 0.2]], 0.8)].concat(U),
  [T([['maple', 0.7], ['pine', 0.3]], 0.8)].concat(U),
  [{ kind: 'bamboo', per100m2: 14, minDist: 1.2, mMin: 2.5, slopeMax: 0.45, patch: { scale: 9, threshold: 0 }, s: [0.5, 0.9] }].concat(U),
  [T([['birch', 0.6], ['willow', 0.4]], 0.6)].concat(U),
  [{ kind: 'rock', per100m2: 2, minDist: 2, mMin: 0.8, s: [0.5, 1.6] }, { kind: 'stump', per100m2: 0.4, minDist: 3, mMin: 2, s: [0.6, 1] }].concat(U),
];

const so = {};
const LANE_PTS = [];   // [world] samples of every lane registered so far: islets keep 16 m + r clear of them
function free(x, z, r, y, loose) {
  if (Math.hypot(x, z) + r * 1.3 > W.RADIUS - 70) return false;
  for (let i = 0; i < LANE_PTS.length; i++) { const q = LANE_PTS[i]; if (Math.abs(q.x - x) < r * 1.35 + 15 && Math.abs(q.z - z) < r * 1.35 + 15 && q.y > y - r * 1.9 - 16 && q.y < y + 20) return false; }
  for (const p of placed) if (Math.hypot(p.x - x, p.z - z) < p.r + r + GAP + 10) return false;
  for (const isl of W.islands) {
    const b = isl.bounds, R = Math.max(b.maxX - isl.x, b.maxZ - isl.z);
    if (Math.hypot(isl.x - x, isl.z - z) >= R + r * 1.3 + GAP) continue;
    if (R < 120) return false;
    W.sample(isl, x, z, so); if (so.m > -(r * 1.3 + GAP + 6)) return false;   // [world] big islands: test the real outline
  }
  for (const f of W.formations) {
    const b = f.bounds;
    if (x > b.minX - r * 1.3 - GAP && x < b.maxX + r * 1.3 + GAP && z > b.minZ - r * 1.3 - GAP && z < b.maxZ + r * 1.3 + GAP) return false;
  }
  for (const reg of W.regions) {
    if (reg.id === 'home') continue;
    if (Math.hypot(x - reg.x, z - reg.z) < reg.r + r && reg._hasIslands && !(loose && nearRegion(reg.id, x, z) > 80 + r)) return false;
  }
  return y > W.CLOUD_Y + 45;
}
function islet(id, region, x, y, z, r, seed) {
  const h = (k) => hash2(seed, k, 0x7155);
  const nl = Math.floor(h(1) * 3), lobes = [], bays = [];
  for (let i = 0; i < nl; i++) lobes.push({ a: h(10 + i) * TAU, d: 0.45 + 0.3 * h(20 + i), r: 0.25 + 0.2 * h(30 + i) });
  if (h(2) < 0.45) bays.push({ a: h(40) * TAU, d: 0.95 + 0.1 * h(41), r: 0.18 + 0.12 * h(42) });
  const rx = r * (0.85 + 0.3 * h(3)), rz = r * (0.85 + 0.3 * h(4));
  W.addIsland({ id, region, kind: 'islet', x, y, z, rx, rz, rot: h(5) * TAU, seed: seed & 0xffff, sq: 1.8 + 0.9 * h(6), wob: 0.1 + 0.14 * h(7),
    lobes, bays, keels: 1 + Math.floor(h(8) * 3), hill: 1 + 3.5 * h(9) * Math.min(1, r / 18), depth: r * (0.8 + 0.6 * h(11)),
    rimH: 0.8 + 0.6 * h(12), flora: LOOKS[Math.floor(h(13) * LOOKS.length)] });
  placed.push({ x, z, r: Math.max(rx, rz) * 1.25, y });
}
// distance (XZ) to the nearest island rim-ish disc
function nearest(x, z) {
  let best = Infinity;
  for (const isl of W.islands) {
    const R = Math.max(isl.bounds.maxX - isl.x, isl.bounds.maxZ - isl.z), d = Math.hypot(isl.x - x, isl.z - z);
    if (d - R > best) continue;
    W.sample(isl, x, z, so); best = Math.min(best, Math.max(0, -so.m));   // [world] outline distance (long islands count right)
  }
  return best;
}

for (const reg of W.regions) reg._hasIslands = W.islands.some((i) => i.region === reg.id);
// [world] rim distance to the nearest island of one region (neighbour lines may cross the empty edge of a region disc)
function nearRegion(rid, x, z) {
  let best = Infinity;
  for (const isl of W.islands) if (isl.region === rid) { W.sample(isl, x, z, so); best = Math.min(best, Math.max(0, -so.m)); }
  return best;
}
Object.defineProperty(W, 'stoneLines', { value: [], enumerable: false });

// ---------------------------------------------------------------- [world] lanes between regions (registered before the islets, which keep clear of them)
{
  const bp = (id) => W.get('bell', id).pos, V = M.v;
  const link = (id, a, b, mid) => { if (W.get('bell', a) && W.get('bell', b)) W.addLane({ id, a, b, r: 9, pts: [bp(a)].concat(mid.map(([x, y, z]) => V(x, y, z)), [bp(b)]) }); };
  link('link.tower-vista', 'tower', 'vista', [[-60, 80, 96], [-58, 120, 260], [-30, 170, 520], [0, 205, 760]]);
  link('link.bamboo-maple', 'bamboo', 'maple.fall', [[-96, 40, -110], [-200, 66, -420], [-330, 70, -800], [-395, 48, -960], [-416, 22, -1006]]);
  link('link.pond-terraces', 'pond', 'terraces.lip', [[130, 34, -70], [420, 36, -300], [760, 10, -505], [880, -18, -530], [930, -28, -548]]);
  link('link.floor-ridge', 'pillars.floor', 'ridge.fall', [[-850, -6, 560], [-900, 40, 400], [-1000, 110, 250], [-1150, 160, 60], [-1340, 175, -70], [-1400, 172, -140]]);
  const o = {};
  for (const l of W.lanes) for (let i = 0, n = Math.ceil(l.length / 6); i <= n; i++) { W.lanePoint(l, i / n, o); LANE_PTS.push({ x: o.x, y: o.y, z: o.z }); }
}

// ---------------------------------------------------------------- lines home → region centres, then between neighbouring regions
let count = 0;
const ROADS = Object.create(null);   // line tag → islets in order (for the lamp rows)
function stoneLine(tag, A, B, yFrom, yTo, s0, regionOf, loose) {
  const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  W.stoneLines.push({ region: tag, a: { x: A.x, z: A.z }, b: { x: B.x, z: B.z } });
  const s1 = L, road = ROADS[tag] = [];
  let s = s0, k = 0, guard = 0;
  while (s < s1 - 60 && count < MAX && guard++ < 100) {
    const sN = Math.min(s1, s + SPACING);
    if (nearest(A.x + ux * sN, A.z + uz * sN) < 55) { s = sN; continue; }   // an island is already there
    const seed = (hashStr(tag) ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
    let ok = false;
    for (let tr = 0; tr < 16 && !ok; tr++) {
      const along = sN + (hash2(seed, tr, 1) - 0.5) * 40 - tr * 5, side = (hash2(seed, tr, 2) - 0.5) * 70;
      const x = A.x + ux * along - uz * side, z = A.z + uz * along + ux * side;
      const t = smooth(s0, s1, along), r = 8 + 22 * Math.pow(hash2(seed, tr, 3), 1.4);
      const y = Math.round(lerp(yFrom, yTo, t) + (hash2(seed, tr, 4) - 0.5) * 30);
      if (!free(x, z, r, y, loose)) continue;
      const id = 'stone.' + tag + '.' + k;
      islet(id, regionOf(along / L), x, y, z, r, seed + tr);
      road.push(W.get('island', id));
      ok = true; count++; k++; s = along;
    }
    if (!ok) s = sN;
  }
}
const yIn = (reg) => reg.y + ((reg.yMax !== undefined ? reg.yMax : reg.y) - reg.y) * 0.25;
for (const reg of W.regions) if (reg.id !== 'home') stoneLine(reg.id, home, reg, home.y + 6, yIn(reg), 100, () => reg.id);
for (const [a, b] of [['ridge', 'pillars'], ['ridge', 'maple'], ['maple', 'terraces'], ['vista', 'pillars']]) {
  const A = W.get('region', a), B = W.get('region', b);
  stoneLine(a + '-' + b, A, B, yIn(A), yIn(B), A.r * 0.4, (t) => (t < 0.5 ? a : b), true);
}
// lamp rows along the roads to the new regions: one stone lantern on every islet (a lit row is a road sign)
for (const tag of ['ridge', 'maple', 'terraces', 'vista', 'ridge-pillars', 'maple-terraces']) {
  const road = ROADS[tag]; if (!road || road.length < 3) continue;
  const pts = road.map((isl) => ({ x: isl.x, z: isl.z }));
  const row = W.addRow({ id: 'road.' + tag, region: road[0].region, pts, s: 1.1, reward: tag === 'ridge' || tag === 'terraces' ? 'charge' : undefined });
  row.props.forEach((q, i) => { const isl = road[i]; (isl.props = isl.props || []).push(q); });
  W.rowY(row);
}

// ---------------------------------------------------------------- loose islets in the outer ring, between neighbouring regions (the inner ring stays open sky)
{
  let k = 0;
  for (let i = 0; i < 400 && count < MAX && k < 34; i++) {
    const a = hash2(i, 1, 0x1005e) * TAU, d = 1150 + Math.sqrt(hash2(i, 2, 0x1005e)) * (W.RADIUS - 1300);
    const x = Math.sin(a) * d, z = Math.cos(a) * d, r = 8 + 18 * Math.pow(hash2(i, 3, 0x1005e), 1.6);
    if (nearest(x, z) < 170) continue;
    let inReg = false; for (const reg of W.regions) if (Math.hypot(x - reg.x, z - reg.z) < reg.r + 40) inReg = true;
    if (inReg) continue;
    const y = Math.round(20 + 120 * (0.5 + 0.5 * M.fbm2(x * 0.0012, z * 0.0012, 2, 2, 0.5, 0x5707)) + (hash2(i, 4, 0x1005e) - 0.5) * 30);
    if (!free(x, z, r, y)) continue;
    let reg = null, bd = Infinity; for (const g of W.regions) { const dd = Math.hypot(x - g.x, z - g.z) - g.r; if (dd < bd) { bd = dd; reg = g; } }
    islet('stone.loose.' + k, reg.id, x, y, z, r, hashStr('loose' + i));
    k++; count++;
  }
}
for (const reg of W.regions) delete reg._hasIslands;
})(typeof globalThis !== 'undefined' ? globalThis : this);
