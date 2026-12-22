/* WB.world — world data + pure terrain queries. No DOM. The exported names and their meaning are the
   contract (docs/CONTRACT.md §world); the actual API with every extension is docs/api/world.md.
   Region files (src/world/regions/*.js) register content through add*() at load time.

   Shape model: island = footprint mask (signed rim distance m) + top heightfield + underside heightfield,
   watertight at the rim (top == bot at m == 0). Outline = noisy superellipse + lobes/bays; top = rim lip +
   gentle rolling ground + authored features (world coordinates); underside = inverted mountain with keels,
   strata ledges and stalactite noise. Exact W.sample for mesh builders; queries (surface/resolve/inside/
   blocked/placeName) read a lazy per-island 2 m grid (bilinear). Formations (pillar/arch/spire/boulder)
   are lofts: one radius(t,a) function for mesh and collision. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const M = WB.math;
const { v, clamp, sat, lerp, smooth, noise2, noise3, fbm2, ridge2, hashStr, hashi, TAU } = M;

const W = {
  /** Barrier radius: the playable disc in XZ (m). */
  RADIUS: 2600,
  /** Top of the cloud sea (visual), the lowest/highest altitude the traveller can reach. */
  CLOUD_Y: -54, FLOOR_Y: -48, CEIL_Y: 560,
  regions: [], islands: [], formations: [], bells: [], gates: [], notes: [], lanes: [], falls: [],
  npcs: [], rows: [], patches: [], courses: [],
  spawn: { pos: v(0, 7.2, -190), yaw: 0, pitch: 0.12 },   // 山门 landing terrace, facing the corridor, gate and moon
  profiles: Object.create(null),
  /** kind → id → object; ids are unique per kind. Use W.get('bell', id). */
  byId: Object.create(null),
  /** Grid cell size (m) of the cached per-island query grid. */
  GRID: 2,
};

// ------------------------------------------------------------------ small helpers
const H32 = 4294967296;
const hf = (a, b, c, s) => hashi(a, b, c, s) / H32;            // [0,1)
function smax(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
/** Distance from (x,z) to segment a→b in XZ; writes t (0..1) into seg.t. */
const seg = { t: 0, d: 0 };
function segXZ(ax, az, bx, bz, x, z) {
  const dx = bx - ax, dz = bz - az, dd = dx * dx + dz * dz;
  let t = dd > 0 ? ((x - ax) * dx + (z - az) * dz) / dd : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = ax + dx * t - x, pz = az + dz * t - z;
  seg.t = t; seg.d = Math.sqrt(px * px + pz * pz); return seg;
}
/** Nearest point of a polyline [{x,z,y?}] in XZ → seg.d, seg.i (segment), seg.t (0..1 in segment). */
function polyXZ(pts, x, z) {
  let bd = Infinity, bi = 0, bt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]; segXZ(a.x, a.z, b.x, b.z, x, z);
    if (seg.d < bd) { bd = seg.d; bi = i; bt = seg.t; }
  }
  seg.d = bd; seg.i = bi; seg.t = bt; return seg;
}
/** Smoothed terrace quantiser: flat treads, risers in the last (1-k) of each step. */
function terr(x, step, k) { const q = x / step, f = Math.floor(q), r = q - f; return (f + smooth(k, 1, r)) * step; }

// ------------------------------------------------------------------ registration
let dirty = true;
function reg(kind, list, def) {
  const ids = W.byId[kind] || (W.byId[kind] = Object.create(null));
  if (ids[def.id]) throw new Error('duplicate ' + kind + ' id: ' + def.id);
  ids[def.id] = def; list.push(def); dirty = true; return def;
}
/** Look up one object: kind ∈ region|island|bell|gate|note|lane|formation|fall|npc|row|patch|course. */
W.get = (kind, id) => (W.byId[kind] && W.byId[kind][id]) || null;
/** {id, name, x, z, r, y?, yMax?, palette?, flora?(default layers), snowY?} — a named disc in XZ. */
W.addRegion = (def) => reg('region', W.regions, Object.assign({ y: 0 }, def));

/** {id, region, name?, kind?, x, y, z, rx, rz, rot?, seed?, profile?, hill?, depth?,
    sq? (superellipse exponent, 2 = ellipse), wob? (outline noise 0..0.3), lobes?[{a,d,r}], bays?[{a,d,r}],
    keels? (1..3 or [{a,d,r,k}]), rimH?, lip?, features?[...], flora?[layers], props?[...]}.
    y is the rim plane; the top surface rises above it, the underside hangs below. */
W.addIsland = (def) => {
  const isl = Object.assign({ rot: 0, profile: 'meadow', hill: 6, sq: 2, wob: 0.12, rimH: 1.2, lip: 3, features: [] }, def);
  if (isl.depth === undefined) isl.depth = Math.max(isl.rx, isl.rz) * 0.9;
  if (isl.seed === undefined) isl.seed = hashStr(isl.id) & 0xffff;
  isl.cos = Math.cos(-isl.rot); isl.sin = Math.sin(-isl.rot);
  isl.rmean = (isl.rx + isl.rz) * 0.5;
  // keels: default 1..3 from the seed, as island-local {a (angle), d (fraction of radius), r (fraction), k (depth factor)}
  if (!Array.isArray(isl.keels)) {
    const n = isl.keels !== undefined ? isl.keels : 1 + (isl.seed % 3), ks = [];
    for (let i = 0; i < n; i++) ks.push({ a: hf(i, 1, 0, isl.seed) * TAU, d: i === 0 ? 0.12 * hf(i, 2, 0, isl.seed) : 0.25 + 0.3 * hf(i, 2, 0, isl.seed),
      r: 0.28 + 0.2 * hf(i, 3, 0, isl.seed), k: i === 0 ? 1.25 : 0.75 + 0.35 * hf(i, 4, 0, isl.seed) });
    isl.keels = ks;
  }
  prepFeatures(isl);
  if (isl.exact === undefined) isl.exact = isl.features.some((f) => f.type === 'paddies');
  // conservative bounds (analytic; tightened when the grid is built)
  let R = (isl.sq > 2.05 ? Math.hypot(isl.rx, isl.rz) : Math.max(isl.rx, isl.rz)) * (1 + isl.wob) + 2;
  for (const l of isl.lobes || []) R = Math.max(R, (l.d + l.r * 1.15) * Math.max(isl.rx, isl.rz) + 4);
  let up = isl.rimH + (isl.hill || 0) * 1.05 + 1.5 + (isl.H || 0);
  let featTop = -Infinity;
  for (const f of isl.features) {
    if (f.type === 'mound' || f.type === 'terraces' || f.type === 'crags') up += Math.max(0, f.h);
    if (f.type === 'crest') up += Math.max(0, ...f.pts.map((p) => p.h));
    if (f.y !== undefined) featTop = Math.max(featTop, f.y + 0.5);
    if (f.level !== undefined) featTop = Math.max(featTop, f.level + 0.5);
    if (f.pts) for (const p of f.pts) if (p.y !== undefined) featTop = Math.max(featTop, p.y + 0.5);   // [orch] 7a: crest points carry h, not y — maxY was NaN until the grid was built (found by land)
    if (f.from) featTop = Math.max(featTop, f.from.y + 0.5, f.to.y + 0.5);
  }
  const maxY = Math.max(isl.y + up, featTop + 0.5);
  const kmax = Math.max(1, ...isl.keels.map((k) => k.k));
  isl.bounds = { minX: isl.x - R, maxX: isl.x + R, minZ: isl.z - R, maxZ: isl.z + R,
    minY: isl.y - isl.depth * kmax * 1.35 - 12, maxY };
  isl._g = null; isl._props = null;
  return reg('island', W.islands, isl);
};
/** {id, region, island, name, pos:{x,y,z}, gate?} — gate = id of the gate whose final spell this bell shelters. */
W.addBell = (def) => reg('bell', W.bells, def);
/** {id, name, boss, arena:{x,y,z,r}, trigger, leash, spawn:{x,y,z}, bells:[bellId], region?, npc?} — pattern: docs/api/world.md §gates.
    [ways] With `npc` (the keeper waiting at her gate, a W.npcs entry) `gate.spawn` reads null until the keeper has a
    `WB.duel.define`: the figure at the gate is then the npc alone, and nothing can start a duel without a definition. */
W.addGate = (def) => {
  const g = Object.assign({ region: (W.regionAt(def.arena.x, def.arena.z) || { id: null }).id, bells: [] }, def);
  if (g.npc && g.spawn) {
    const sp = g.spawn; delete g.spawn;
    Object.defineProperty(g, 'duelSpawn', { value: sp, enumerable: false });
    Object.defineProperty(g, 'spawn', { enumerable: true, get() { const D = root.WB.duel; return D && D.keepers && D.keepers[this.boss] ? sp : null; } });
  }
  return reg('gate', W.gates, g);
};
/** {id, region, pos, text} — a wind note (风笺). */
W.addNote = (def) => reg('note', W.notes, def);
/** {id, a, b, pts:[{x,y,z}], r} — a wind lane between bell a and bell b; live when both have rung.
    Gets lane.length (m) and an arc-length cache for W.lanePoint / W.laneNearest. */
W.addLane = (def) => { const l = reg('lane', W.lanes, Object.assign({ r: 8 }, def)); laneCache(l); return l; };
/** {id, region, island?, kind:'pillar'|'arch'|'spire'|'granite'|'boulder', path:[{x,y,z,r}], seed?, ends?:'flat'|'round', rock?:{KIND overrides}} — see W.loft(). */
W.addFormation = (def) => {
  const f = Object.assign({ ends: def.kind === 'boulder' || def.kind === 'spire' ? 'round' : 'flat' }, def);   // [land] 5c: granite columns end flat (the mesher breaks the top)
  if (f.seed === undefined) f.seed = hashStr(f.id) & 0xffff;
  buildLoft(f);
  return reg('formation', W.formations, f);
};
/** {id, region, kind:'water'|'cloud', from:{x,y,z}, to:{x,y,z}, width} — a waterfall or cloud fall. */
W.addFall = (def) => reg('fall', W.falls, def);
/** {id, who (WB.cast id), region, island?, pos:{x,y,z}, yaw=0, pose='stand'|'sit'|'float'|'kneel', lesson?, lines?:[text key]}
    — a cast member standing in the world (mentors, keepers off duty, bystanders). pos = feet. */
W.addNpc = (def) => reg('npc', W.npcs, Object.assign({ yaw: 0, pose: 'stand' }, def));
/** 灯路. {id, region, island?, kind='lantern', pts:[{x,z,y?}], s=0.9, reward?} — lamps that light one by one when the
    traveller skims along them; lamp i is lit while sim.lit has '<id>.<i>'. Returns the row with row.props = the prop
    entries to push into the island's props (lit: 'flag:<id>.<i>'). pts[i].y (lamp light height) is filled by W.rowY(). */
W.addRow = (def) => {
  const row = Object.assign({ kind: 'lantern', s: 0.9 }, def);
  row.props = row.pts.map((p, i) => ({ kind: row.kind, x: p.x, z: p.z, rot: p.rot || 0, s: row.s, lit: 'flag:' + row.id + '.' + i }));
  return reg('row', W.rows, row);
};
/** Fill the missing pts[i].y of a row from the ground under each lamp (call after every island is registered). */
W.rowY = (row) => {
  for (const p of row.pts) if (p.y === undefined) { const g = W.surface(p.x, p.z); p.y = (g ? g.y : 0) + 1.5 * row.s; }
  return row;
};
/** {id, region, island?, kind:'bellflower'|'wisp', pos:{x,y,z}, r, n?, reward?} — something that answers a loop flown
    around it: bellflowers wake (sim.lit gets the id), wisps follow the traveller. */
W.addPatch = (def) => reg('patch', W.patches, Object.assign({ r: 8, n: 12 }, def));
/** 风径. {id, region, pts:[{x,y,z}], r=9, reward?} — rings to thread in order in one unbroken ride of the wind. */
W.addCourse = (def) => reg('course', W.courses, Object.assign({ r: 9 }, def));

// ------------------------------------------------------------------ [ways] the ways through the world: totals, drafts, special lanes, weather
/** Bells in the whole world once every region has landed its own, and per region (DESIGN §4.3). */
W.BELLS_TOTAL = 24;
W.BELLS_PER = { home: 3, pillars: 3, ridge: 3, maple: 3, wisteria: 2, terraces: 3, lanterns: 2, mirror: 2, frost: 2, vista: 1 };
/** 广寒 (F, DESIGN §4.10): one isle, rim-plane centre and radius; the moon stair `moonstair` ends over its south rim. */
W.MOON = { x: 79, y: 362, z: 1376, r: 60 };   // [moon] 6c: on the lip's moon line, 478 m out, under the disc (regions/moon.js)
/** 月阶 start (F): the vista bell terrace. */
W.MOONSTAIR_FROM = { x: 16, y: 200, z: 900 };
W.drafts = [];
/** 上升气流. {id, region, pos:{x,y,z} (base centre), r (m), h (column height above pos.y), v (m/s up at the core)} — where
    falling water, cloud falls, columns of rock and windward cliffs earn it. The sim lifts the traveller inside it. */
W.addDraft = (def) => reg('draft', W.drafts, Object.assign({ r: 22, h: 140, v: 12 }, def));
/** Lift at a point → out {k (0..1 of the column's v), v (m/s up), draft (the strongest column | null)}. Core 1 → rim 0
    ((1 − d²/r²)²), full from 6 m under the base, fading over the top 35 % of h. ≤ 40 columns, no allocation with out. */
W.draftAt = (x, y, z, out = {}) => {
  let bk = 0, bv = 0, bd = null;
  for (let i = 0; i < W.drafts.length; i++) {
    const d = W.drafts[i], P = d.pos, dx = x - P.x, dz = z - P.z, q = (dx * dx + dz * dz) / (d.r * d.r);
    if (q >= 1 || y < P.y - 6 || y > P.y + d.h) continue;
    const radial = (1 - q) * (1 - q), top = clamp((P.y + d.h - y) / (0.35 * d.h), 0, 1), k = radial * top * top * (3 - 2 * top);
    if (k * d.v > bv) { bk = k; bv = k * d.v; bd = d; }
  }
  out.k = bk; out.v = bv; out.draft = bd; return out;
};
/** Replace every lane of `kind` by `list` (lane-shaped objects with that kind). The sim mirrors its woven lanes (织风)
    here so that whatever walks W.lanes draws them; the sim itself rides them from its own state. */
W.setLanes = (kind, list) => {
  const ids = W.byId.lane || (W.byId.lane = Object.create(null));
  let n = 0;
  for (let i = 0; i < W.lanes.length; i++) { const l = W.lanes[i]; if (l.kind === kind) { if (ids[l.id] === l) delete ids[l.id]; } else W.lanes[n++] = l; }
  W.lanes.length = n;
  for (const l of list) { if (ids[l.id]) continue; if (!l._c) laneCache(l); ids[l.id] = l; W.lanes.push(l); }
};
/** The named island under (x,z) (within 12 m of its rim) | null — the place a traveller discovers. */
W.namedIsland = (x, z) => {
  const L = cellAt(x, z);
  for (let i = 0; i < L.length; i++) { const isl = L[i]; if (!isl.name) continue; gget(isl, x, z, tmp); if (tmp.m > -12) return isl; }
  return null;
};
// weather by region and height (DESIGN §4.8): channel → [value, yLo, yHi] (value full inside [yLo, yHi], fading over 30 m
// outside it); wind = direction (x,z) × strength. Regions blend over their rim (r − 40 … r + 80); open sky = mist by the
// cloud sea only; the prevailing wind (0.8, 0.6) × 0.5 is the one the renderer's sway already uses.
const WX = {
  home:     { petals: [0.45, -20, 90], mist: [0.2, -60, 10], wind: [0.8, 0.6, 0.45] },
  pillars:  { mist: [0.55, -60, 50], fog: [0.25, 40, 200], wind: [0.6, 0.8, 0.8] },
  ridge:    { fog: [0.85, 90, 250], mist: [0.4, -60, 80], wind: [1, 0.1, 0.7] },
  maple:    { leaves: [0.8, -20, 130], mist: [0.3, -60, 30], wind: [0.3, -1, 0.4] },
  wisteria: { petals: [0.7, -10, 80], mist: [0.35, -60, 40], wind: [0.9, 0.3, 0.35] },
  terraces: { mist: [0.6, -60, 10], fog: [0.2, 120, 330], petals: [0.1, 40, 140], wind: [-0.4, 0.9, 0.4] },
  lanterns: { mist: [0.25, -60, 30], petals: [0.25, -10, 60], fog: [0.1, -20, 80], wind: [0.7, 0.7, 0.3] },
  mirror:   { mist: [0.5, -60, 22], wind: [1, 0.2, 0.2] }, // [east] mist under the plain only: the mirror is clear air
  frost:    { snow: [0.9, 180, 560], fog: [0.25, 220, 380], wind: [-0.5, 0.85, 0.65] },
  vista:    { wind: [0.1, 1, 0.6] },
  moon:     { petals: [0.6, 340, 460], wind: [0.2, 0.3, 0.15] }, // [moon] 6c follows the island · [east] 广寒: blossom from the cassia (fx lets it drift up here)
};
const WCH = ['fog', 'snow', 'leaves', 'petals', 'mist'], WACC = [0, 0, 0, 0, 0];
const band = (c, y) => (!c ? 0 : c[0] * clamp(1 - Math.max(c[1] - y, y - c[2], 0) / 30, 0, 1));
/** Weather here → out {fog, snow, leaves, petals, mist (0..1), wind:{x,z} (direction × strength 0..1)}. ~0.3 µs, no allocation with out. */
W.weatherAt = (x, y, z, out = { wind: { x: 0, z: 0 } }) => {
  let sw = 0, wx = 0, wz = 0;
  for (let k = 0; k < 5; k++) WACC[k] = 0;
  for (let i = 0; i < W.regions.length; i++) {
    const R = W.regions[i], c = WX[R.id]; if (!c) continue;
    const d = Math.hypot(x - R.x, z - R.z); if (d >= R.r + 80) continue;
    const w = smooth(R.r + 80, R.r - 40, d); if (w <= 0) continue;
    for (let k = 0; k < 5; k++) WACC[k] += w * band(c[WCH[k]], y);
    const wd = c.wind, l = Math.hypot(wd[0], wd[1]) || 1; wx += w * wd[0] / l * wd[2]; wz += w * wd[1] / l * wd[2]; sw += w;
  }
  const n = sw > 1 ? 1 / sw : 1, open = Math.max(0, 1 - sw);
  out.fog = WACC[0] * n; out.snow = WACC[1] * n; out.leaves = WACC[2] * n; out.petals = WACC[3] * n;
  out.mist = Math.min(1, WACC[4] * n + open * 0.4 * clamp((W.FLOOR_Y + 50 - y) / 50, 0, 1));
  const w = out.wind || (out.wind = { x: 0, z: 0 });
  w.x = wx * n + open * 0.4; w.z = wz * n + open * 0.3;
  return out;
};
/** Register a terrain profile: {shape(isl, lx, lz, out)} sets out.m (m inside rim, <0 outside),
    out.h (top height above isl.y) and out.d (underside depth below isl.y); h = d = 0 at m = 0.
    Island features are composited by W.sample afterwards (world coordinates). */
W.profile = (name, impl) => { W.profiles[name] = impl; };

// ------------------------------------------------------------------ outline + profiles
/** Signed rim distance (m) at island-local (lx,lz). */
function outline(isl, lx, lz) {
  const p = isl.sq, ax = Math.abs(lx) / isl.rx, az = Math.abs(lz) / isl.rz;
  const q = p === 2 ? Math.sqrt(ax * ax + az * az) : Math.pow(Math.pow(ax, p) + Math.pow(az, p), 1 / p);
  const rl = Math.sqrt(lx * lx + lz * lz), ca = rl > 1e-6 ? lx / rl : 1, sa = rl > 1e-6 ? lz / rl : 0, s = isl.seed;
  const wob = 1 + isl.wob * (0.72 * noise2(ca * 1.6 + 7.1, sa * 1.6 - 3.3, s) + 0.28 * noise2(ca * 4.7 + 1.3, sa * 4.7 + 2.9, s + 9));
  const rdir = 1 / Math.sqrt((ca * ca) / (isl.rx * isl.rx) + (sa * sa) / (isl.rz * isl.rz));
  let m = (wob - q) * rdir;
  const L = isl.lobes, B = isl.bays;
  if (L) for (let i = 0; i < L.length; i++) {
    const l = L[i], cx = Math.cos(l.a) * l.d * isl.rx, cz = Math.sin(l.a) * l.d * isl.rz;
    const dx = lx - cx, dz = lz - cz, dl = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    const rr = l.r * isl.rmean * (1 + 0.12 * noise2(dx / dl * 1.5 + i * 3.1, dz / dl * 1.5, s + 17));
    m = smax(m, rr - dl, 8);
  }
  if (B) for (let i = 0; i < B.length; i++) {
    const b = B[i], cx = Math.cos(b.a) * b.d * isl.rx, cz = Math.sin(b.a) * b.d * isl.rz;
    const dx = lx - cx, dz = lz - cz, dl = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    const rr = b.r * isl.rmean * (1 + 0.15 * noise2(dx / dl * 1.5 + i * 2.3, dz / dl * 1.5, s + 23));
    m = smin(m, dl - rr, 8);
  }
  return m;
}
W.outline = outline;

/** Underside depth (below isl.y) for rim distance m at local (lx,lz). Shared by the profiles. */
function underside(isl, lx, lz, m) {
  const s = isl.seed, rm = isl.rmean, K = isl.keels;
  let d = isl.depth * (1 - Math.exp(-m / (rm * 0.3))) * 0.62;
  const kf = smooth(0, 10, m);
  for (let i = 0; i < K.length; i++) {
    const k = K[i], cx = Math.cos(k.a) * k.d * isl.rx, cz = Math.sin(k.a) * k.d * isl.rz;
    const dx = lx - cx, dz = lz - cz, rr = k.r * rm;
    const e = (dx * dx + dz * dz) / (rr * rr);
    d = smax(d, isl.depth * k.k * Math.exp(-e) * kf, 6);
  }
  d *= smooth(0, 5, m); // smax adds up to k/4 where both terms vanish: keep the rim watertight
  d *= 0.84 + 0.32 * (0.5 + 0.5 * fbm2(lx * 0.035, lz * 0.035, 3, 2.1, 0.55, s + 31));
  if (isl.strata !== 0) d = lerp(d, terr(d, isl.strata || 5.5, 0.55), 0.55);
  // [land] 7a: rounded bosses, not a ridged crease net (lit from below the creases read as a dark cracked web)
  const st = 0.5 + 0.5 * fbm2(lx * 0.09 + 3.7, lz * 0.09 - 1.9, 2, 2.2, 0.5, s + 41);
  d += 4.0 * st * st * smooth(2, 12, m);
  // [land] 7a: three scales under the hanging mass (sea stacks, karst roofs): the keels (above) · ribs and hollows at
  // ~25 m (ridged noise, deepest under the middle) · tapering spires, one per 24 m cell where its hash says so (a
  // cone (1 − q)^1.8, never two in one cell, kept off the first 9 m of the rim); isl.spires = 0 switches them off
  const ins = smooth(9, 30, m) * (isl.spires === undefined ? 1 : isl.spires);
  if (ins > 0) {
    let ex = 0, km = 1;
    for (let i = 0; i < K.length; i++) km = Math.max(km, K[i].k);
    const rb = ridge2(lx * 0.04 - 1.3, lz * 0.04 + 2.9, 2, 2.0, 0.5, s + 57);
    ex += isl.depth * 0.16 * (rb * rb - 0.3) * ins;
    const CS = 24, ci = Math.floor(lx / CS), cj = Math.floor(lz / CS), hs = M.hash2(ci, cj, s + 7);
    if (hs > 0.42) {
      const R = 4.5 + 4.5 * M.hash2(ci, cj, s + 8);
      const jx = (ci + 0.5) * CS + (M.hash2(ci, cj, s + 9) - 0.5) * (CS - 2 * R), jz = (cj + 0.5) * CS + (M.hash2(ci, cj, s + 10) - 0.5) * (CS - 2 * R);
      const q = Math.sqrt((lx - jx) * (lx - jx) + (lz - jz) * (lz - jz)) / R;
      if (q < 1) ex += (5 + 26 * (hs - 0.42) / 0.58) * Math.min(1, isl.depth / 45) * Math.pow(1 - q, 1.8) * ins;
    }
    d += Math.min(ex, Math.max(0, isl.depth * km * 1.3 + 5 - d));   // stay inside the island's conservative bounds (minY)
  }
  d += Math.min(m, 2.5) * 0.7;
  return d;
}

// meadow: the default island — rounded rim lip, gentle rolling top, inverted-mountain underside.
W.profile('meadow', {
  shape(isl, lx, lz, out) {
    const m = outline(isl, lx, lz); out.m = m;
    if (m <= 0) { out.h = 0; out.d = 0; return out; }
    const s = isl.seed, lw = isl.lip, t = 1 - Math.min(m, lw) / lw;
    const lipH = isl.rimH * (1 - t * t);
    const rin = Math.min(isl.rmean * 0.5, 26);
    const roll = 0.5 + 0.5 * fbm2((lx + s) * 0.021, (lz - s) * 0.021, 4, 2, 0.5, s);
    const det = fbm2(lx * 0.09, lz * 0.09, 2, 2, 0.5, s + 5);
    out.h = lipH + smooth(0, rin, m) * ((isl.hill || 0) * roll + 0.45 * det);
    out.d = underside(isl, lx, lz, m);
    return out;
  },
});
// mesa: flat cap rock (pillar tops) — shallow, almost flat top, thin underside resting on the formation.
W.profile('mesa', {
  shape(isl, lx, lz, out) {
    const m = outline(isl, lx, lz); out.m = m;
    if (m <= 0) { out.h = 0; out.d = 0; return out; }
    const t = 1 - Math.min(m, 1.6) / 1.6;
    out.h = (isl.rimH) * (1 - t * t) + smooth(0, 8, m) * (isl.hill || 0) * (0.5 + 0.5 * fbm2(lx * 0.07, lz * 0.07, 3, 2, 0.5, isl.seed));
    out.d = isl.depth * smooth(0, 3, m) + Math.min(m, 1) * 0.5;
    return out;
  },
});

// slope: a tilted island (terrace hillsides). Top rises by isl.H from the low side (local −z) to the high side (local +z),
// t^slopeK along local z; the high ground rolls down to the rim over isl.fall m (rounded cliff shoulders). Params:
// H (m), slopeK=1 (or curve=[a,p]: g = a·t + (1−a)·t^p), fall=40. Use rot to aim the slope: local +z = world (−sin rot, cos rot), i.e. rot = −θ aims it at (sin θ, cos θ).
W.profile('slope', {
  shape(isl, lx, lz, out) {
    const m = outline(isl, lx, lz); out.m = m;
    if (m <= 0) { out.h = 0; out.d = 0; return out; }
    const s = isl.seed, lw = isl.lip, t0 = 1 - Math.min(m, lw) / lw;
    const lipH = isl.rimH * (1 - t0 * t0);
    const t = sat((lz / isl.rz + 1) * 0.5), C = isl.curve;
    const g = C ? C[0] * t + (1 - C[0]) * Math.pow(t, C[1]) : Math.pow(t, isl.slopeK || 1);   // curve [a, p]: a gentle apron, a steep crown
    const roll = 0.5 + 0.5 * fbm2((lx + s) * 0.015, (lz - s) * 0.015, 4, 2, 0.5, s);
    out.h = lipH + smooth(0, isl.fall || 40, m) * ((isl.H || 0) * g + (isl.hill || 0) * roll);
    out.d = underside(isl, lx, lz, m);
    return out;
  },
});

// ------------------------------------------------------------------ features (world coordinates; y values are world y)
// flat {x,z,r,y,blend=4,wob=0.08,pave?} · mound {x,z,r,h} · terraces {x,z,r,h,steps=5,wob=0.15}
// path {pts:[{x,z,y?}], w=3, blend=3, pave?} · stairs {from:{x,z,y?}, to:{x,z,y?}, w=4, steps=8, blend=2}
// pool {x,z,r,level,rim=1.6,depth=0.9,blend=5,wob=0.14}
// crest {pts:[{x,z,h,r?}], r, k=2, pow=2} — a ridge: height h along the polyline (interpolated), (1−(d/r)^k)^pow cross-section
// crags {x,z,r,h,scale=0.035,base=0.35,yMin?,yBl=12,ph=0} — ridged-noise relief (joint-cut ribs and gullies), (1−d²/r²)² falloff; [land] 7a: only above world y yMin (ramp yBl)
// joints {x,z,r,h0,s=15,w=2.4,a=0,depth=4,sheet?} — granite: two vertical joint sets as grooves (spacing s, s·1.3, angle a, a+77°)
//   above height h0 (relative to the rim), sheeting ledges every `sheet` m; (1−d²/r²)² falloff
// paddies {x,z,r, step=3, y0=0, bund=0.35, lip=0.12, wall=0.2, depth=0.12, blend=8, wob?, holes?[{x,z,r}], yMin?, yMax?, yJag? (m of noise on yMax)}
//   flooded rice terraces: the ground under the disc (as built by the features before) is cut into level treads along
//   its own contours (every `step` m of height, phase y0). Each tread = water over a shallow floor, a low bund on its
//   downhill edge (lip fraction of the band), a riser on its uphill edge (wall fraction). Writes f._w/_L/_r for cover.
// Features without y take it from the terrain built by the features before them (computed once at addIsland).
function wobR(f, x, z, seed) {
  const dx = x - f.x, dz = z - f.z, d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
  return d / (1 + (f.wob || 0) * noise2(dx / d * 1.4 + f.x * 0.01, dz / d * 1.4 + f.z * 0.01, seed + 61));
}
function featH(isl, f, x, z, h) {
  const base = isl.y;
  switch (f.type) {
    case 'mound': {
      const dx = x - f.x, dz = z - f.z, t = (dx * dx + dz * dz) / (f.r * f.r);
      if (t < 1) { const b = 1 - t; h += f.h * b * b; }
      return h;
    }
    case 'terraces': {
      const d = wobR(f, x, z, isl.seed);
      if (d >= f.r) return h;
      const c = f.h * smooth(f.r, f.r * 0.12, d);
      return h + terr(c, f.h / (f.steps || 5), 0.72);
    }
    case 'flat': {
      const d = f.wob ? wobR(f, x, z, isl.seed) : Math.hypot(x - f.x, z - f.z);
      const w = 1 - smooth(f.r, f.r + (f.blend || 4), d);
      return w > 0 ? h + (f.y - base - h) * w : h;
    }
    case 'path': {
      const P = f.pts; polyXZ(P, x, z);
      const hw = f.w * 0.5, w = 1 - smooth(hw, hw + (f.blend || 3), seg.d);
      if (w <= 0) return h;
      const a = P[seg.i], b = P[seg.i + 1], py = a.y + (b.y - a.y) * seg.t;
      return h + (py - 0.04 - base - h) * w;
    }
    case 'stairs': {
      const a = f.from, b = f.to; segXZ(a.x, a.z, b.x, b.z, x, z);
      const hw = f.w * 0.5, w = 1 - smooth(hw, hw + (f.blend || 2), seg.d);
      if (w <= 0) return h;
      const n = f.steps || 8, q = seg.t * n, k = Math.floor(q), r = q - k;
      const st = Math.min(n, k + smooth(0.82, 1, r)) / n;
      return h + (a.y + (b.y - a.y) * st - base - h) * w;
    }
    case 'pool': {
      const d = wobR(f, x, z, isl.seed), rim = f.rim || 1.6, bl = f.blend || 5;
      if (d >= f.r + rim + bl) return h;
      let ty;
      if (d < f.r) { const u = d / f.r; ty = f.level - (f.depth || 0.9) * (1 - u * u); }
      else { const u = (d - f.r) / rim; ty = u < 1 ? f.level + 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.02 : f.level + 0.02; }
      const w = 1 - smooth(f.r + rim, f.r + rim + bl, d);
      // terrain above the pool steps down onto it; terrain below rises as a travertine dam
      return h + (ty - base - h) * w;
    }
    case 'crest': {
      const P = f.pts; polyXZ(P, x, z);
      const a = P[seg.i], b = P[seg.i + 1], r = (a.r || f.r) + ((b.r || f.r) - (a.r || f.r)) * seg.t;
      if (seg.d >= r) return h;
      const u = 1 - Math.pow(seg.d / r, f.k || 2);
      return h + (a.h + (b.h - a.h) * seg.t) * Math.pow(u, f.pow || 2);
    }
    case 'crags': {
      const dx = x - f.x, dz = z - f.z, t = (dx * dx + dz * dz) / (f.r * f.r);
      if (t >= 1) return h;
      const b = 1 - t, sc = f.scale || 0.035;
      // [land] 7a: yMin (world y, ramp yBl m): relief only on the high ground (peaks get their notches, the shelf stays)
      const wy = f.yMin === undefined ? 1 : smooth(f.yMin, f.yMin + (f.yBl || 12), base + h);
      if (wy <= 0) return h;
      return h + wy * f.h * b * b * (ridge2(x * sc + 5.3 + (f.ph || 0), z * sc - 2.1, 3, 2.1, 0.5, isl.seed + 71) - (f.base || 0.35));
    }
    case 'joints': {   // [land] 5b: granite joints — two sets of vertical joints cut as grooves, sheeting ledges (Huangshan)
      const dx = x - f.x, dz = z - f.z, t = (dx * dx + dz * dz) / (f.r * f.r);
      if (t >= 1) return h;
      const wj = smooth(f.h0 || 0, (f.h0 || 0) + 28, h) * (1 - t) * (1 - t);
      if (wj <= 0) return h;
      const sp = f.s || 15, w = f.w || 2.4, a = f.a || 0, wx = noise2(x * 0.018, z * 0.018, isl.seed + 81) * 0.3;
      const p1 = (x * Math.cos(a) + z * Math.sin(a)) / sp + wx, p2 = (x * Math.cos(a + 1.35) + z * Math.sin(a + 1.35)) / (sp * 1.3) - wx;
      const d1 = (0.5 - Math.abs(p1 - Math.floor(p1) - 0.5)) * sp, d2 = (0.5 - Math.abs(p2 - Math.floor(p2) - 0.5)) * sp * 1.3;
      const g = Math.min(1.2, Math.exp(-((d1 / w) ** 2)) + 0.8 * Math.exp(-((d2 / w) ** 2)));
      let hh = h - (f.depth || 4) * g * wj;
      if (f.sheet) hh += (terr(hh, f.sheet, 0.6) - hh) * 0.25 * wj;
      return hh;
    }
    case 'paddies': {
      f._w = 0;
      let d = f.wob ? wobR(f, x, z, isl.seed) : Math.hypot(x - f.x, z - f.z);
      const bl = f.blend || 8;
      let w = 1 - smooth(f.r - bl, f.r, d);
      if (w <= 0) return h;
      const Ho = f.holes;
      if (Ho) for (let i = 0; i < Ho.length; i++) { const q = Ho[i]; w *= smooth(q.r, q.r + bl, Math.hypot(x - q.x, z - q.z)); }
      const y = base + h, st = f.step || 3;
      if (f.yMin !== undefined) w *= smooth(f.yMin, f.yMin + st, y);
      if (f.yMax !== undefined) { const yM = f.yMax + (f.yJag ? f.yJag * noise2(x * 0.011, z * 0.011, isl.seed + 67) : 0); w *= 1 - smooth(yM - st, yM, y); }   // [land] yJag: the top of the fields follows spurs, not one contour
      if (w <= 0) return h;
      const q = (y - (f.y0 || 0)) / st, k = Math.floor(q), r = q - k, L = (f.y0 || 0) + k * st;
      const lip = f.lip || 0.12, wall = f.wall || 0.2;
      let ty;
      if (r > 1 - wall) ty = L + st * smooth(1 - wall, 1, r);
      else if (r < lip) { const u = r / lip; ty = L + (f.bund || 0.35) * 4 * u * (1 - u); }
      else ty = L - 0.08;
      f._w = w; f._L = L; f._r = r;
      return h + (ty - base - h) * w;
    }
  }
  return h;
}
let postPad = 0;
function applyFeatures(isl, x, z, h, m, upto) {
  const F = isl.features, n = upto === undefined ? F.length : upto;
  if (!n) return h;
  let hf2 = h, pad = false;
  postPad = 0;
  for (let i = 0; i < n; i++) {
    const prev = hf2; hf2 = featH(isl, F[i], x, z, hf2);
    if (F[i].type === 'paddies') pad = true; else if (pad && hf2 !== prev) postPad = 1;   // a later feature reshaped a tread: dry
  }
  return h + (hf2 - h) * smooth(0, 4, m);
}
function prepFeatures(isl) {
  const F = isl.features, o = {};
  const ground = (x, z, i) => { rawShape(isl, x, z, o); return isl.y + applyFeatures(isl, x, z, o.h, o.m, i); };
  for (let i = 0; i < F.length; i++) {
    const f = F[i];
    if (f.type === 'path') {
      f.w = f.w || 3;
      const ys = f.pts.map((p) => (p.y !== undefined ? p.y : ground(p.x, p.z, i)));
      const fixed = f.pts.map((p) => p.y !== undefined);
      for (let it = 0; it < 3; it++) for (let k = 1; k < ys.length - 1; k++) if (!fixed[k]) ys[k] = (ys[k - 1] + 2 * ys[k] + ys[k + 1]) / 4;
      f.pts.forEach((p, k) => { p.y = ys[k]; });
    } else if (f.type === 'stairs') {
      f.w = f.w || 4;
      if (f.from.y === undefined) f.from.y = ground(f.from.x, f.from.z, i);
      if (f.to.y === undefined) f.to.y = ground(f.to.x, f.to.z, i);
    } else if (f.type === 'flat' && f.y === undefined) f.y = ground(f.x, f.z, i);
    else if (f.type === 'pool' && f.level === undefined) f.level = ground(f.x, f.z, i);
  }
}
function rawShape(isl, x, z, out) {
  const dx = x - isl.x, dz = z - isl.z;
  return (W.profiles[isl.profile] || W.profiles.meadow).shape(isl, dx * isl.cos - dz * isl.sin, dx * isl.sin + dz * isl.cos, out);
}

// ------------------------------------------------------------------ exact sample
/** Shape of one island at world (x,z). Writes out.m (signed metres inside the rim), out.top and
    out.bot (world y of the top surface / underside; meaningful when m ≥ 0; equal at m = 0). Exact. */
W.sample = (isl, x, z, out = {}) => {
  rawShape(isl, x, z, out);
  if (out.m <= 0) { out.top = isl.y; out.bot = isl.y; return out; }
  let h = applyFeatures(isl, x, z, out.h, out.m);
  if (h < -out.d) h = -out.d;
  out.h = h; out.top = isl.y + h; out.bot = isl.y - out.d;
  return out;
};
/** Paddy band coordinate at (x,z) for mesh builders: out.q = (ground height before the paddies − y0) / step
    (integer part = tread index, fraction = r: 0..lip bund, lip..1−wall flooded floor, 1−wall..1 riser),
    out.w = paddies weight (0 outside), out.f = the paddies feature (first one; null when the island has none).
    Iso-lines of q are the contour lines the terraces follow. */
const pq = { m: 0, h: 0, d: 0 };
W.paddyQ = (isl, x, z, out) => {
  out.q = 0; out.w = 0; out.f = null;
  const F = isl.features; let pi = -1;
  for (let i = 0; i < F.length; i++) if (F[i].type === 'paddies') { pi = i; break; }
  if (pi < 0) return out;
  const f = F[pi]; out.f = f;
  rawShape(isl, x, z, pq);
  if (pq.m <= 0) return out;
  let h = pq.h;
  for (let i = 0; i < pi; i++) h = featH(isl, F[i], x, z, h);
  featH(isl, f, x, z, h);
  out.w = f._w > 0 ? f._w * smooth(0, 4, pq.m) : 0;
  out.q = (isl.y + h - (f.y0 || 0)) / (f.step || 3);
  return out;
};

// ------------------------------------------------------------------ cover
const cs = { m: 0, h: 0, d: 0, top: 0, bot: 0 }, cs2 = { m: 0, h: 0, d: 0, top: 0, bot: 0 };
/** Ground cover weights at a point on an island's top (0..1, they sum to 1): grass path rock moss sand snow
    water, + out.waterY (pool level where water > 0), out.paddy (the share of water that is a flooded paddy), out.top, out.m, out.slope (0 flat .. 1 vertical, = 1 − ny),
    out.nx/ny/nz (top normal). Smooth: renderers blend them. */
W.cover = (isl, x, z, out = {}) => {
  W.sample(isl, x, z, cs); const top = cs.top, m = cs.m;
  const F = isl.features;
  let Wt = 0, wy = 0, padW = 0, padWt = 0;
  const dry = postPad || m < 4.2;   // rim fade (4 m) tilts treads; stairs/paths laid over treads are dry
  for (let i = 0; i < F.length && !dry; i++) {
    const f = F[i];
    if (f.type !== 'paddies' || !(f._w > 0) || m <= 0) continue;
    const lip = f.lip || 0.12, wall = f.wall || 0.2, r = f._r;
    const wet = smooth(lip * 0.85, lip * 1.25, r) * (1 - smooth(1 - wall - 0.05, 1 - wall + 0.01, r)) * smooth(0.97, 0.999, f._w);
    if (wet > Wt) { Wt = wet; wy = f._L + (f.depth || 0.12) - 0.08; padWt = wet; }
    if (f._w > padW) padW = f._w;
  }
  const e = 0.6;
  W.sample(isl, x + e, z, cs2); const gx = cs2.m > 0 ? (cs2.top - top) / e : 0;
  W.sample(isl, x, z + e, cs2); const gz = cs2.m > 0 ? (cs2.top - top) / e : 0;
  const L = Math.sqrt(1 + gx * gx + gz * gz), ny = 1 / L, nx = -gx / L, nz = -gz / L;
  const s = isl.seed;
  let P = 0, S = 0, near = 0, Pv = 0;
  for (let i = 0; i < F.length; i++) {
    const f = F[i];
    if (f.type === 'pool') {
      const d = wobR(f, x, z, s), rim = f.rim || 1.6;
      const w = 1 - smooth(f.r - 0.25, f.r + 0.15, d);
      if (w > Wt) { Wt = w; wy = f.level; padWt = 0; }
      S = Math.max(S, (1 - smooth(f.r + rim, f.r + rim + 1.4, d)) * smooth(f.r - 1.2, f.r - 0.2, d));
      near = Math.max(near, 1 - smooth(f.r + rim, f.r + rim + 7, d));
    } else if (f.type === 'path' || f.type === 'stairs') {
      const d = f.type === 'path' ? polyXZ(f.pts, x, z).d : segXZ(f.from.x, f.from.z, f.to.x, f.to.z, x, z).d;
      const hw = f.w * 0.5;
      const pw = 1 - smooth(hw - 0.6, hw + 1.1, d);   // [land] a worn shoulder, not a kerb
      P = Math.max(P, pw); if (f.pave || f.type === 'stairs') Pv = Math.max(Pv, pw);
    } else if (f.type === 'flat' && f.pave) {
      const d = f.wob ? wobR(f, x, z, s) : Math.hypot(x - f.x, z - f.z);
      const pw = 1 - smooth(f.r - 0.4, f.r + 0.4, d);
      P = Math.max(P, pw); Pv = Math.max(Pv, pw);
    }
  }
  const slope = 1 - ny;
  let R = smooth(0.17, 0.33, slope) + (1 - smooth(0.4, 2.6, m)) * 0.75;
  const outc = fbm2(x * 0.045, z * 0.045, 3, 2, 0.5, s + 91);
  R = sat(R + smooth(0.42, 0.62, outc) * 0.55);
  if (padW > 0) R *= 1 - 0.8 * padW;   // paddy risers are earth and grass, not rock
  if (isl.rockBias) R = sat(R + isl.rockBias * (0.6 + 0.8 * fbm2(x * 0.08, z * 0.08, 2, 2, 0.5, s + 93)));   // bare-rock islands
  const snowY = isl.snowY !== undefined ? isl.snowY : 430;
  const Sn = smooth(snowY, snowY + 25, top) * (1 - smooth(0.4, 0.6, slope));
  let Mo = near * 0.65 + smooth(0.12, 0.45, nz) * 0.45 + smooth(0.2, 0.55, fbm2(x * 0.03, z * 0.03, 3, 2, 0.5, s + 77)) * 0.45;
  Mo = sat(Mo);
  let rem = 1;
  out.water = rem * Wt; rem -= out.water;
  out.paddy = out.water * (Wt > 0 ? padWt / Wt : 0);   // [land] 5b: the part of `water` that is a flooded paddy (the terrain shader draws it)
  out.path = rem * P; rem -= out.path;
  out.sand = rem * S; rem -= out.sand;
  out.rock = rem * R; rem -= out.rock;
  out.snow = rem * Sn; rem -= out.snow;
  out.moss = rem * Mo; rem -= out.moss;
  out.grass = rem;
  out.waterY = Wt > 0 ? wy : 0;
  out.pave = P > 0 ? out.path * Math.min(1, Pv / P) : 0;   // [land] share of path that is laid stone (the rest: trodden earth, stream gravel)
  out.top = top; out.m = m; out.slope = slope; out.nx = nx; out.ny = ny; out.nz = nz;
  return out;
};

// ------------------------------------------------------------------ ground tone (round 5b)
// Linear albedo of each ground material as the terrain shader shows it beyond its fine detail (mean over the
// shader's own patch noise). Colours from the shared palette (src/gl/palette.js hex, mirrored here: world is pure).
const GT = (() => {
  const L = (h) => { const n = parseInt(h.slice(1), 16), f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), mul = (a, k) => a.map((x, i) => x * (Array.isArray(k) ? k[i] : k));
  const gD = L('#1f3b3a'), gDry = L('#6f8a5e'), gLush = L('#2f6a5a'), soil = L('#3a3140'), moss = L('#3f7a5f'), mossL = L('#6fae7c');
  const rD = L('#2f3346'), rL = L('#7c7f95'), sand = L('#a9a3b0'), snow = L('#dfe8ff'), path = L('#8d8fa3');
  // grass root (wbGrassRoot at the patch mean) × the terrain's GRASS_K 0.9
  const grass = mul(mix(mul(gD, 0.9), mix(mul(gDry, 0.55), mul(gLush, 0.8), 0.5), 0.5), 0.9);
  return {
    grass, earth: mul(soil, 1.0), moss: mul(mix(moss, mossL, 0.5), 0.85), sand: mul(sand, 0.88), snow: mul(snow, 0.9),
    path: mul(path, 0.68), mud: mul(mix(mul(soil, 0.55), mul(gD, 0.6), 0.4), 0.7),
    rock: [mul(mix(rD, rL, 0.5), [1.1, 0.98, 0.84]), mul(mix(rL, rD, 0.42), [1.02, 1.0, 0.97]), mul(mix(rL, rD, 0.45), [0.98, 1.0, 1.02]), mul(mix(rD, rL, 0.35), [1.1, 1.02, 0.95])],
  };
})();
const ROCK_KIND = { home: 2, pillars: 0, ridge: 1, vista: 1, maple: 3, terraces: 0, wisteria: 2, lanterns: 0, mirror: 2, frost: 3 };
const RK_NAMES = { sandstone: 0, granite: 1, karst: 2, volcanic: 3 };
W.rockKind = (o) => {
  const r = o.rockType !== undefined ? o.rockType : (typeof o.rock === 'string' ? o.rock : undefined);
  if (r !== undefined) return typeof r === 'number' ? r : (RK_NAMES[r] || 0);
  let reg = o.region; if (reg === 'stones' && o.id) reg = o.id.split('.')[1];
  return ROCK_KIND[reg] !== undefined ? ROCK_KIND[reg] : 0;
};
const gtc = {};
/** Linear albedo [r,g,b] of the ground at (x,z) (the top surface under it; the cover-weighted mix of the materials,
    the dominant one in practice): what grass blades should take as their colour so near and far ground agree.
    Pure, deterministic; ≈ one W.cover. Off every island → the grass tone. Writes into out (array of 3) and returns it. */
W.groundTone = (x, z, out = [0, 0, 0]) => {
  const s = W.surface(x, z);
  if (!s) { out[0] = GT.grass[0]; out[1] = GT.grass[1]; out[2] = GT.grass[2]; return out; }
  const isl = s.island;
  W.cover(isl, x, z, gtc);
  const rk = GT.rock[W.rockKind(isl)];
  const wPath = gtc.path - gtc.pave;   // a trodden corridor reads as earth
  for (let i = 0; i < 3; i++) {
    out[i] = gtc.grass * GT.grass[i] + gtc.rock * rk[i] + gtc.moss * GT.moss[i] + gtc.sand * GT.sand[i] + gtc.snow * GT.snow[i]
      + gtc.pave * GT.path[i] + wPath * GT.earth[i] + gtc.water * GT.mud[i];
  }
  return out;
};

// ------------------------------------------------------------------ cached query grid (per island, lazy)
function gridOf(isl) {
  if (isl._g) return isl._g;
  const b = isl.bounds;
  let c = W.GRID;
  while (((b.maxX - b.minX) / c + 1) * ((b.maxZ - b.minZ) / c + 1) > 260000) c *= 1.5;
  const nx = Math.ceil((b.maxX - b.minX) / c) + 1, nz = Math.ceil((b.maxZ - b.minZ) / c) + 1;
  const gm = new Float32Array(nx * nz), gt = new Float32Array(nx * nz), gb = new Float32Array(nx * nz);
  const o = {};
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    W.sample(isl, b.minX + i * c, b.minZ + j * c, o);
    const k = j * nx + i; gm[k] = o.m; gt[k] = o.top; gb[k] = o.bot;
    if (o.m > -c * 1.5) { if (o.top > hi) hi = o.top; if (o.bot < lo) lo = o.bot; }
  }
  // [orch] 7a: the grid (2 m cells) misses the tip of a spire of the underside (7a: cones of 4.5–9 m radius, up to
  // 31 m × min(1, depth / 45) long): a sample 1.4 m off the axis sees half of it. The box keeps that half as a margin
  // (wisteria.s01 and stone.loose.3 reached 1.2–4.8 m below their boxes: culled or missed by a query too early).
  const spireM = (isl.spires === undefined ? 1 : isl.spires) > 0 ? 15.5 * Math.min(1, isl.depth / 45) : 0;
  const peakM = isl.features.some((f) => f.type === 'crags' || f.type === 'crest') ? 4 : 1;   // a crag's tip between two samples (ridge.crown: 1.8 m over the highest sample)
  if (hi > -Infinity) { b.maxY = Math.max(hi + peakM, isl.y + 0.5); b.minY = Math.min(lo - 1 - spireM, isl.y - 0.5); }
  isl._g = { x0: b.minX, z0: b.minZ, c, inv: 1 / c, nx, nz, m: gm, top: gt, bot: gb };
  return isl._g;
}
/** Grid sample → o.m, o.top, o.bot and gradients o.tx,o.tz (top) o.bx,o.bz (bot). o.m = -1e9 outside the grid.
    Islands with isl.exact (paddies: sharp bunds and risers) take the top from the exact sample (+ gradients when grad). */
const gx = { m: 0, h: 0, d: 0, top: 0, bot: 0 };
function gget(isl, x, z, o, grad) {
  gridGet(isl, x, z, o);
  if (isl.exact && o.m > 0) {
    W.sample(isl, x, z, gx); if (gx.m > 0) o.top = gx.top;
    if (grad) { const t0 = gx.top; W.sample(isl, x + 0.5, z, gx); o.tx = ((gx.m > 0 ? gx.top : t0) - t0) * 2; W.sample(isl, x, z + 0.5, gx); o.tz = ((gx.m > 0 ? gx.top : t0) - t0) * 2; }
  }
  return o;
}
function gridGet(isl, x, z, o) {
  const g = isl._g || gridOf(isl);
  const fx = (x - g.x0) * g.inv, fz = (z - g.z0) * g.inv;
  if (!(fx >= 0 && fz >= 0 && fx <= g.nx - 1 && fz <= g.nz - 1)) { o.m = -1e9; return o; }
  let ix = fx | 0, iz = fz | 0; if (ix > g.nx - 2) ix = g.nx - 2; if (iz > g.nz - 2) iz = g.nz - 2;
  const u = fx - ix, w = fz - iz, k = iz * g.nx + ix, k2 = k + g.nx;
  const A = g.m, T = g.top, B = g.bot;
  const m0 = A[k] + (A[k + 1] - A[k]) * u, m1 = A[k2] + (A[k2 + 1] - A[k2]) * u;
  o.m = m0 + (m1 - m0) * w;
  const t0 = T[k] + (T[k + 1] - T[k]) * u, t1 = T[k2] + (T[k2 + 1] - T[k2]) * u;
  o.top = t0 + (t1 - t0) * w;
  const b0 = B[k] + (B[k + 1] - B[k]) * u, b1 = B[k2] + (B[k2 + 1] - B[k2]) * u;
  o.bot = b0 + (b1 - b0) * w;
  o.tx = ((T[k + 1] - T[k]) * (1 - w) + (T[k2 + 1] - T[k2]) * w) * g.inv; o.tz = (t1 - t0) * g.inv;
  o.bx = ((B[k + 1] - B[k]) * (1 - w) + (B[k2 + 1] - B[k2]) * w) * g.inv; o.bz = (b1 - b0) * g.inv;
  return o;
}
/** Cached (bilinear, 2 m grid) version of W.sample: out.m, out.top, out.bot. Fast; used by all queries. */
W.sampleFast = (isl, x, z, out = {}) => gget(isl, x, z, out);

// ------------------------------------------------------------------ formations (lofts)
// dip: tilt of the bedding (m of height per m across); beds pinch out round the column (ledge × a noise ∈ 0..1)
const KIND = {
  pillar: { strata: 7.5, ledge: 0.1, noise: 0.13, flute: 0.05, dip: 0.11 },
  arch: { strata: 5.5, ledge: 0.06, noise: 0.12, flute: 0.02, dip: 0.12 },
  spire: { strata: 4.5, ledge: 0.07, noise: 0.12, flute: 0.06, dip: 0.1 },
  // [land] 5b granite column: poly sides · sheet (m between sheeting joints) · joint (groove depth) · round (corner
  // weathering 0..1) · ell (plan elongation) · setback (block to block) · edge (rounding at a sheeting joint)
  // [land] 5c: corners stay sharp (cjoint: corner groove, was the full joint = a chamfer that rounded every column), blocks
  // step harder (setback .26, edge .035), twist per block; top: tilt (m/m) + broken step (× r) cut by the mesher
  granite: { strata: 9, ledge: 0, noise: 0.03, flute: 0, dip: 0, poly: 4, sheet: 9, joint: 0.09, cjoint: 0.015, round: 0.04, ell: 0.22, setback: 0.26, edge: 0.035, twist: 0.3, tilt: 0.3, brk: 0.35 },
  boulder: { strata: 0, ledge: 0, noise: 0.16, flute: 0, dip: 0 },
};
/** How much of bed `fb`'s ledge stands out at angle (ca, sa) round a column: 0 (pinched out) … 1. Cheap (hash + trig). */
function ledgePinch(fb, ca, sa, s) {
  const h1 = hf(fb, 1, 77, s) - 0.5, h2 = hf(fb, 2, 77, s) - 0.5, h3 = hf(fb, 3, 77, s) - 0.5;
  return smooth(-0.3, 0.35, h1 * 1.8 * ca + h2 * 1.8 * sa + h3 * 1.2 * (ca * ca - sa * sa) + (hf(fb, 4, 77, s) - 0.45));
}
W.ledgePinch = ledgePinch;
function buildLoft(f) {
  const P = f.path, n = P.length;
  if (n < 2) throw new Error('formation needs ≥ 2 path points: ' + f.id);
  const K = Object.assign({}, KIND[f.kind] || KIND.pillar, f.rock || {});
  const D = [], len = [], ts = [0];
  let tot = 0;
  for (let i = 0; i < n - 1; i++) {
    const dx = P[i + 1].x - P[i].x, dy = P[i + 1].y - P[i].y, dz = P[i + 1].z - P[i].z, l = Math.hypot(dx, dy, dz) || 1e-6;
    D.push([dx / l, dy / l, dz / l]); len.push(l); tot += l; ts.push(tot);
  }
  for (let i = 0; i < n; i++) ts[i] /= tot;
  // parallel-transported frames: per segment (collision) and per point (meshing)
  const d0 = D[0], ad = [Math.abs(d0[0]), Math.abs(d0[1]), Math.abs(d0[2])];
  const ref = ad[0] <= ad[1] && ad[0] <= ad[2] ? [1, 0, 0] : ad[2] <= ad[1] ? [0, 0, 1] : [0, 1, 0];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const proj = (nv, d) => { const k = nv[0] * d[0] + nv[1] * d[1] + nv[2] * d[2]; return norm([nv[0] - d[0] * k, nv[1] - d[1] * k, nv[2] - d[2] * k]); };
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const SN = [], SB = [];
  let N = proj(ref, d0);
  for (let i = 0; i < n - 1; i++) { N = proj(N, D[i]); SN.push(N); SB.push(crs(D[i], N)); }
  const frames = [];
  for (let i = 0; i < n; i++) {
    const T = norm(i === 0 ? D[0] : i === n - 1 ? D[n - 2] : [D[i - 1][0] + D[i][0], D[i - 1][1] + D[i][1], D[i - 1][2] + D[i][2]]);
    const Nn = proj(SN[Math.min(i, n - 2)], T), Bn = crs(T, Nn);
    frames.push({ tx: T[0], ty: T[1], tz: T[2], nx: Nn[0], ny: Nn[1], nz: Nn[2], bx: Bn[0], by: Bn[1], bz: Bn[2] });
  }
  const s = f.seed, so = (s % 97) * 0.37;
  // [land] tilted bedding (dip toward phi) that pinches out round the column, so ledges are not level rings
  const phi = (s * 0.0137) % TAU, dipR = (K.dip || 0) * P[0].r;
  K.phi = phi; K.dipR = dipR; K.so = so; f._K = K;
  // [land] 5c: granite tops are cut by a tilted joint plane and broken by a second joint (a step); the mesher draws it and
  // fQuery collides with it (solid = column ∩ below the cut). Set f._K.cut = null for a flat top.
  K.cut = null;
  if (K.poly && K.tilt) {
    const rT = P[n - 1].r, e = P[n - 1], th = hf(1, 91, 7, s) * TAU, tl = K.tilt * (0.25 + 0.75 * hf(2, 91, 7, s)), th2 = th + 1.2 + hf(3, 91, 7, s) * 1.6;
    const st = hf(4, 91, 7, s) > 0.3 ? (K.brk || 0) * rT * (0.5 + hf(5, 91, 7, s)) : 0, nl = Math.hypot(tl, 1);
    K.cut = { cx: e.x, cz: e.z, y: e.y, c1: Math.cos(th), s1: Math.sin(th), tl, c2: Math.cos(th2), s2: Math.sin(th2), off: (hf(6, 91, 7, s) - 0.5) * rT, st, rT,
      nx: tl * Math.cos(th) / nl, ny: 1 / nl, nz: tl * Math.sin(th) / nl };
  }
  // [land] 5b: granite (K.poly = sides): a jointed polygonal plan — two joint sets give flat faces and corner grooves (some
  // faces split again mid-face, so the column reads as a bundle of prisms), the plan a little elongated, each sheeting
  // block (K.sheet m) turned, set back or forward, its edges rounded by weathering (Huangshan, Sanqingshan)
  let PC = 1, PN = 0;
  if (K.poly) {
    if (K.polyA === undefined) K.polyA = hf(1, 2, 3, s) * TAU;   // [land] 5c: a bundle shares its joint directions
    if (K.ellA === undefined) K.ellA = hf(4, 5, 6, s) * TAU;
    PC = Math.cos(Math.PI / K.poly); PN = 2 / (1 + PC);
  }
  const plan = (y, a) => {
    const N = K.poly, sec = TAU / N, yb = (y + so * 5) / K.sheet, bj = Math.floor(yb), qb = yb - bj;
    const aa = a - K.polyA - (hf(bj, 5, 3, s) - 0.5) * (K.twist === undefined ? 0.3 : K.twist);
    const w = ((aa % TAU) + TAU) % TAU, face = Math.floor(w / sec), u = w - face * sec - sec / 2;
    let rp = PC / Math.cos(u);
    rp = PC + (rp - PC) * (1 - K.round);                                        // weathered corners
    rp *= PN;
    const dc = (sec / 2 - Math.abs(u)) / sec;                                   // 0 at a corner
    const mid = hf(face + bj * 3, 7, 1, s) > 0.55 ? Math.exp(-(((u / sec) / 0.09) ** 2)) : 0;
    rp -= (K.cjoint === undefined ? K.joint : K.cjoint) * Math.exp(-((dc / 0.1) ** 2)) + K.joint * 0.8 * mid;   // [land] 5c
    rp *= 1 + K.ell * Math.cos(2 * (a - K.ellA));
    rp *= 1 + (hf(bj, 9, 2, s) - 0.5) * K.setback;
    rp *= 1 - K.edge * (smooth(0.84, 1, qb) + 1 - smooth(0, 0.1, qb));        // rounded block edges at the sheeting joints
    return rp;
  };
  const factor = (y, a) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    let r = K.poly ? plan(y, a) : 1;
    if (K.ledge) {
      const fr = (y + dipR * Math.cos(a - phi) + so * 3) / K.strata + 0.25 * noise2(ca * 0.8 + so, sa * 0.8, s + 3), fb = Math.floor(fr), q = fr - fb;
      const pinch = ledgePinch(fb, ca, sa, s);
      r += K.ledge * pinch * (smooth(0.5, 0.58, q) * (1 - smooth(0.9, 0.99, q)) - 0.35);
    }
    r += K.noise * (0.62 * noise3(ca * 1.15 + so, sa * 1.15, y * 0.032, s) + 0.28 * noise3(ca * 2.9, sa * 2.9 + so, y * 0.085, s + 7) + 0.1 * noise3(ca * 6.5, sa * 6.5, y * 0.3, s + 13));
    if (K.flute) r -= K.flute * Math.abs(noise3(ca * 4.2, sa * 4.2, y * 0.012, s + 21));
    return r;
  };
  let fmin = 1 - K.ledge * 0.36 - K.noise * 1.05 - K.flute, fmax = 1 + K.ledge * 0.66 + K.noise * 1.05;
  if (K.poly) {
    fmin = PC * PN * (1 - K.ell) * (1 - K.setback / 2) * (1 - K.edge) - K.joint * 1.8 - K.ledge * 0.36 - K.noise * 1.05;
    fmax = PN * (1 + K.ell) * (1 + K.setback / 2) + K.ledge * 0.66 + K.noise * 1.05;
  }
  const radius = (t, a) => {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    let k = 0; while (k < n - 2 && ts[k + 1] < t) k++;
    const u = (t - ts[k]) / (ts[k + 1] - ts[k] || 1);
    const r0 = P[k].r + (P[k + 1].r - P[k].r) * u, y = P[k].y + (P[k + 1].y - P[k].y) * u;
    return r0 * factor(y, a);
  };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity, rmax = 0;
  for (const p of P) {
    const r = p.r * fmax; rmax = Math.max(rmax, p.r);
    minX = Math.min(minX, p.x - r); maxX = Math.max(maxX, p.x + r); minY = Math.min(minY, p.y - r); maxY = Math.max(maxY, p.y + r);
    minZ = Math.min(minZ, p.z - r); maxZ = Math.max(maxZ, p.z + r);
  }
  f.bounds = { minX, maxX, minY, maxY, minZ, maxZ };
  f.length = tot;
  f._L = { n, D, len, ts, SN, SB, fmin, fmax, radius };
  f._loft = { path: P.map((p) => ({ x: p.x, y: p.y, z: p.z })), r: P.map((p) => p.r), ts: ts.slice(), frames, length: tot, ends: f.ends,
    rmin: fmin, rmax: fmax, radius };
}
/** Mesh/collision description of a formation: {path:[{x,y,z}], r:[base radius per point], ts:[arc-length t per point],
    frames:[{tx..,nx..,bx..}] per point, length, ends:'flat'|'round', rmin, rmax (radius factor bounds), radius(t,a) → m}.
    Surface point = P(t) + radius(t,a)·(cos a·n + sin a·b); t ∈ [0,1] by arc length. */
W.loft = (f) => f._loft || (buildLoft(f), f._loft);

/** Distance query against one formation → q {gap (m, <0 inside), nx,ny,nz outward unit}. pad: early-out margin. */
const fq = { gap: 0, nx: 0, ny: 0, nz: 0 };
function fQuery(f, x, y, z, reach) {
  const b = f.bounds;
  if (x < b.minX - reach || x > b.maxX + reach || y < b.minY - reach || y > b.maxY + reach || z < b.minZ - reach || z > b.maxZ + reach) { fq.gap = Infinity; return fq; }
  const L = f._L, P = f.path, n = L.n;
  let best = Infinity, bk = 0, bu = 0, bvx = 0, bvy = 0, bvz = 0, brd = 0;
  for (let k = 0; k < n - 1; k++) {
    const p = P[k], d = L.D[k], vx = x - p.x, vy = y - p.y, vz = z - p.z;
    let u = vx * d[0] + vy * d[1] + vz * d[2];
    const uc = u < 0 ? 0 : u > L.len[k] ? L.len[k] : u;
    const px = vx - d[0] * uc, py = vy - d[1] * uc, pz = vz - d[2] * uc;
    const rd = Math.sqrt(px * px + py * py + pz * pz);
    const rr = Math.max(p.r, P[k + 1].r) * L.fmax;
    if (rd - rr < best) { best = rd - rr; bk = k; bu = u; bvx = px; bvy = py; bvz = pz; brd = rd; }
  }
  if (best > reach) { fq.gap = best; return fq; }
  const k = bk, d = L.D[k], lk = L.len[k];
  const endS = k === 0 && bu < 0, endE = k === n - 2 && bu > lk;
  if ((endS || endE) && f.ends === 'round') {
    const e = endS ? P[0] : P[n - 1], vx = x - e.x, vy = y - e.y, vz = z - e.z, dl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6;
    const R = e.r * L.fmax * 0.9;
    fq.gap = dl - R; fq.nx = vx / dl; fq.ny = vy / dl; fq.nz = vz / dl; return fq;
  }
  // radial part: perpendicular to the axis line (for end caps use the unclamped projection)
  let px = bvx, py = bvy, pz = bvz, rd = brd;
  if (endS || endE) {
    const p = P[k], vx = x - p.x, vy = y - p.y, vz = z - p.z;
    px = vx - d[0] * bu; py = vy - d[1] * bu; pz = vz - d[2] * bu; rd = Math.sqrt(px * px + py * py + pz * pz);
  }
  const N = L.SN[k], B = L.SB[k];
  const a = Math.atan2(px * B[0] + py * B[1] + pz * B[2], px * N[0] + py * N[1] + pz * N[2]);
  const uc = bu < 0 ? 0 : bu > lk ? lk : bu;
  const t = L.ts[k] + (L.ts[k + 1] - L.ts[k]) * (uc / lk);
  const R = L.radius(t, a);
  let rx = 0, ry = 0, rz = 0;
  if (rd > 1e-6) { rx = px / rd; ry = py / rd; rz = pz / rd; } else { rx = N[0]; ry = N[1]; rz = N[2]; }
  if (endS || endE) {
    const e = endS ? -bu : bu - lk, s = endS ? -1 : 1;   // overshoot beyond the flat end plane
    if (rd <= R) { fq.gap = e; fq.nx = d[0] * s; fq.ny = d[1] * s; fq.nz = d[2] * s; }
    else { const q = rd - R, g = Math.sqrt(q * q + e * e) || 1e-6; fq.gap = g; fq.nx = (rx * q + d[0] * s * e) / g; fq.ny = (ry * q + d[1] * s * e) / g; fq.nz = (rz * q + d[2] * s * e) / g; }
    return endE ? cutQ(f, x, y, z) : fq;   // [land] 5c
  }
  fq.gap = rd - R; fq.nx = rx; fq.ny = ry; fq.nz = rz; return cutQ(f, x, y, z);
}
/** [land] 5c: the cut top of a granite column (K.cut): gap = max(column gap, height above the cut). */
function cutQ(f, x, y, z) {
  const C = f._K && f._K.cut; if (!C) return fq;
  const g = y - W.cutY(C, x, z);
  if (g > fq.gap) { fq.gap = g; fq.nx = C.nx; fq.ny = C.ny; fq.nz = C.nz; }
  return fq;
}
/** Height of a granite cut top at (x, z) (the mesher clamps the column's vertices to it). */
W.cutY = (C, x, z) => { const dx = x - C.cx, dz = z - C.cz; return C.y - C.tl * (dx * C.c1 + dz * C.s1 + C.rT) - (dx * C.c2 + dz * C.s2 > C.off ? C.st : 0); };
/** Signed distance-ish gap from (x,y,z) to a formation's rock (m; < 0 inside). */
W.formationGap = (f, x, y, z) => fQuery(f, x, y, z, Infinity).gap;

// ------------------------------------------------------------------ spatial index (islands + formations, 256 m cells)
const CELL = 256;
let grid = new Map(), fgrid = new Map();
const key = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);
function index(map, b, item) {
  for (let cx = Math.floor(b.minX / CELL); cx <= Math.floor(b.maxX / CELL); cx++)
    for (let cz = Math.floor(b.minZ / CELL); cz <= Math.floor(b.maxZ / CELL); cz++) {
      const k = key(cx, cz); let l = map.get(k); if (!l) map.set(k, l = []); l.push(item);
    }
}
function finalize() {
  grid = new Map(); fgrid = new Map();
  for (const isl of W.islands) index(grid, isl.bounds, isl);
  for (const f of W.formations) index(fgrid, f.bounds, f);
  dirty = false;
}
W.finalize = finalize;
const NONE = [];
const cellAt = (x, z) => { if (dirty) finalize(); return grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE; };
const formsAt = (x, z) => { if (dirty) finalize(); return fgrid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE; };
W.formationsNear = (x, z, r, out = []) => { for (const f of W.formations) { const b = f.bounds; if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) out.push(f); } return out; };

// ------------------------------------------------------------------ [west] solids: built things that stop flight and bullets (docs/api/world.md §solids)
// W.addSolid({id, region, box:{x,z,y0,y1,hx,hz,rot} | cyl:{x,z,y0,y1,r}}) — upright boxes (yaw rot: local x → world
// (cos, −sin), local z → (sin, cos), as the props' frames) and upright cylinders. A 16 m hash (each solid listed in every
// cell its footprint + 2 m touches); per-region AABBs reject far queries before any hash lookup. No allocation per query.
W.solids = [];
const SCELL = 16, SPAD = 2, sgrid = new Map(), sreg = [];   // sreg: [{minX,maxX,minY,maxY,minZ,maxZ}] one per region
const skey = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);
W.addSolid = (def) => {
  const b = def.box, c = def.cyl, S = { id: def.id, region: def.region, cyl: !!c, x: 0, z: 0, y0: 0, y1: 0, hx: 0, hz: 0, r: 0, c: 1, s: 0, minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  if (b) { S.x = b.x; S.z = b.z; S.y0 = b.y0; S.y1 = b.y1; S.hx = b.hx; S.hz = b.hz; S.c = Math.cos(b.rot || 0); S.s = Math.sin(b.rot || 0); const ex = Math.abs(S.c) * S.hx + Math.abs(S.s) * S.hz, ez = Math.abs(S.s) * S.hx + Math.abs(S.c) * S.hz; S.minX = S.x - ex; S.maxX = S.x + ex; S.minZ = S.z - ez; S.maxZ = S.z + ez; }
  else { S.x = c.x; S.z = c.z; S.y0 = c.y0; S.y1 = c.y1; S.r = c.r; S.minX = S.x - S.r; S.maxX = S.x + S.r; S.minZ = S.z - S.r; S.maxZ = S.z + S.r; }
  reg('solid', W.solids, S);
  for (let cx = Math.floor((S.minX - SPAD) / SCELL); cx <= Math.floor((S.maxX + SPAD) / SCELL); cx++)
    for (let cz = Math.floor((S.minZ - SPAD) / SCELL); cz <= Math.floor((S.maxZ + SPAD) / SCELL); cz++) { const k = skey(cx, cz); let l = sgrid.get(k); if (!l) sgrid.set(k, l = []); l.push(S); }
  let R = sreg.find((q) => q.region === S.region);
  if (!R) sreg.push(R = { region: S.region, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity });
  R.minX = Math.min(R.minX, S.minX); R.maxX = Math.max(R.maxX, S.maxX); R.minZ = Math.min(R.minZ, S.minZ); R.maxZ = Math.max(R.maxZ, S.maxZ); R.minY = Math.min(R.minY, S.y0); R.maxY = Math.max(R.maxY, S.y1);
  return S;
};
/** Bounds of all solids of a region (or null) — for envelopes (bullets). */
W.solidBounds = (region) => sreg.find((q) => q.region === region) || null;
function nearSolids(x, y, z, pad) {
  for (let i = 0; i < sreg.length; i++) { const R = sreg[i]; if (x > R.minX - pad - SPAD && x < R.maxX + pad + SPAD && z > R.minZ - pad - SPAD && z < R.maxZ + pad + SPAD && y > R.minY - pad && y < R.maxY + pad) return true; }
  return false;
}
// closest point of solid S to (x,y,z) → sq.{dx,dy,dz,d,in, nx,ny,nz (outward when inside), pen}
const sq = { dx: 0, dy: 0, dz: 0, d: 0, inside: false, nx: 0, ny: 0, nz: 0, pen: 0 };
function solidQ(S, x, y, z) {
  const qy = y < S.y0 ? S.y0 : y > S.y1 ? S.y1 : y;
  if (S.cyl) {
    const dx = x - S.x, dz = z - S.z, rr = Math.sqrt(dx * dx + dz * dz), k = rr > S.r ? S.r / rr : 1;
    sq.dx = dx - dx * k; sq.dz = dz - dz * k; sq.dy = y - qy;
    sq.d = Math.sqrt(sq.dx * sq.dx + sq.dy * sq.dy + sq.dz * sq.dz); sq.inside = sq.d === 0;
    if (sq.inside) { const ps = S.r - rr, pt = S.y1 - y, pb = y - S.y0;
      if (ps <= pt && ps <= pb) { const l = rr || 1; sq.nx = rr ? dx / l : 1; sq.ny = 0; sq.nz = rr ? dz / l : 0; sq.pen = ps; }
      else if (pt <= pb) { sq.nx = 0; sq.ny = 1; sq.nz = 0; sq.pen = pt; } else { sq.nx = 0; sq.ny = -1; sq.nz = 0; sq.pen = pb; } }
    return sq;
  }
  const wx = x - S.x, wz = z - S.z, lx = S.c * wx - S.s * wz, lz = S.s * wx + S.c * wz;
  const qx = lx < -S.hx ? -S.hx : lx > S.hx ? S.hx : lx, qz = lz < -S.hz ? -S.hz : lz > S.hz ? S.hz : lz;
  const ex = lx - qx, ez = lz - qz;
  sq.dy = y - qy; sq.dx = S.c * ex + S.s * ez; sq.dz = -S.s * ex + S.c * ez;
  sq.d = Math.sqrt(ex * ex + sq.dy * sq.dy + ez * ez); sq.inside = sq.d === 0;
  if (sq.inside) {
    let pen = S.hx - lx, ax = 1, ay = 0, az = 0;
    if (lx + S.hx < pen) { pen = lx + S.hx; ax = -1; }
    if (S.hz - lz < pen) { pen = S.hz - lz; ax = 0; az = 1; }
    if (lz + S.hz < pen) { pen = lz + S.hz; ax = 0; az = -1; }
    if (S.y1 - y < pen) { pen = S.y1 - y; ax = 0; az = 0; ay = 1; }
    if (y - S.y0 < pen) { pen = y - S.y0; ax = 0; az = 0; ay = -1; }
    sq.pen = pen; sq.ny = ay; sq.nx = S.c * ax + S.s * az; sq.nz = -S.s * ax + S.c * az;
  }
  return sq;
}
function solidInside(x, y, z, pad) {
  if (!sreg.length || !nearSolids(x, y, z, pad)) return false;
  const r = pad > SPAD ? pad - SPAD : 0;
  for (let cx = Math.floor((x - r) / SCELL); cx <= Math.floor((x + r) / SCELL); cx++) for (let cz = Math.floor((z - r) / SCELL); cz <= Math.floor((z + r) / SCELL); cz++) {
    const L = sgrid.get(skey(cx, cz)); if (!L) continue;
    for (let i = 0; i < L.length; i++) { const S = L[i]; if (y < S.y0 - pad || y > S.y1 + pad) continue; solidQ(S, x, y, z); if (sq.d <= pad) return true; }
  }
  return false;
}
/** Entry t of segment a→b into solid S grown by r: t ∈ (−∞, 1], −1 when the start is already inside, 2 when it misses. */
function entry(S, ax, ay, az, bx, by, bz, r) {
  let t0 = -Infinity, t1 = Infinity;
  const dy = by - ay; if (Math.abs(dy) < 1e-9) { if (ay < S.y0 - r || ay > S.y1 + r) return 2; } else { let u0 = (S.y0 - r - ay) / dy, u1 = (S.y1 + r - ay) / dy; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; } t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) return 2; }
  if (S.cyl) {
    const px = ax - S.x, pz = az - S.z, dx = bx - ax, dz = bz - az, R = S.r + r, A2 = dx * dx + dz * dz, B = px * dx + pz * dz, Cc = px * px + pz * pz - R * R;
    if (Cc > 0) { if (A2 < 1e-12) return 2; const disc = B * B - A2 * Cc; if (disc < 0) return 2; t0 = Math.max(t0, (-B - Math.sqrt(disc)) / A2); t1 = Math.min(t1, (-B + Math.sqrt(disc)) / A2); }
  } else {
    const wx = ax - S.x, wz = az - S.z, lx = S.c * wx - S.s * wz, lz = S.s * wx + S.c * wz;
    const ddx = bx - ax, ddz = bz - az, vx = S.c * ddx - S.s * ddz, vz = S.s * ddx + S.c * ddz, HX = S.hx + r, HZ = S.hz + r;
    if (Math.abs(vx) < 1e-9) { if (lx < -HX || lx > HX) return 2; } else { let u0 = (-HX - lx) / vx, u1 = (HX - lx) / vx; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; } t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); }
    if (t0 > t1) return 2;
    if (Math.abs(vz) < 1e-9) { if (lz < -HZ || lz > HZ) return 2; } else { let u0 = (-HZ - lz) / vz, u1 = (HZ - lz) / vz; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; } t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); }
  }
  if (t0 > t1 || t0 > 1) return 2;
  return t0 < 0 ? -1 : t0;
}
/** First contact of a sphere (radius r) moving a→b with any solid: t ∈ (0,1], or 2 when clear. Two tests per solid:
    the footprint grown by r (conservative at corners) when the start is clear of it — a contact within 5 cm of the
    start counts as touching (resolve slides it); else the bare solid for the centre, so a thin wall is never crossed. */
W.solidSweep = (ax, ay, az, bx, by, bz, r) => {
  if (!sreg.length) return 2;
  const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, half = Math.hypot(bx - ax, by - ay, bz - az) / 2;
  if (!nearSolids(mx, my, mz, half + r)) return 2;
  let best = 2;
  const ext = half + r, tEps = 0.05 / Math.max(1e-6, 2 * half);
  for (let cx = Math.floor((mx - ext) / SCELL); cx <= Math.floor((mx + ext) / SCELL); cx++) for (let cz = Math.floor((mz - ext) / SCELL); cz <= Math.floor((mz + ext) / SCELL); cz++) {
    const L = sgrid.get(skey(cx, cz)); if (!L) continue;
    for (let i = 0; i < L.length; i++) {
      const S = L[i]; let t = entry(S, ax, ay, az, bx, by, bz, r);
      if (t === -1 || (t >= 0 && t <= tEps)) { t = entry(S, ax, ay, az, bx, by, bz, 0); if (t < 0) continue; }   // touching: only the centre's own crossing counts
      if (t >= 0 && t <= 1 && t < best) best = t;
    }
  }
  return best;
};
// [west] end of solids (resolve / inside below honour them)

// ------------------------------------------------------------------ queries
const tmp = { m: 0, top: 0, bot: 0, tx: 0, tz: 0, bx: 0, bz: 0 };
/** Islands whose bounds come within r of (x,z); appended to out. */
W.islandsNear = (x, z, r, out = []) => {
  if (dirty) finalize();
  for (const isl of W.islands) { const b = isl.bounds; if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) out.push(isl); }
  return out;
};
/** Highest top surface at (x,z) that is not above yMax → {y, island} (shared object!) or null. */
const surf = { y: 0, island: null };
W.surface = (x, z, yMax = Infinity) => {
  let best = null, by = -Infinity;
  const L = cellAt(x, z);
  for (let i = 0; i < L.length; i++) {
    const isl = L[i], b = isl.bounds; if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ || b.minY > yMax) continue;
    gget(isl, x, z, tmp);
    if (tmp.m >= 0 && tmp.top <= yMax && tmp.top > by) { by = tmp.top; best = isl; }
  }
  if (!best) return null;
  surf.y = by; surf.island = best; return surf;
};
function insideRaw(x, y, z, pad) {
  const L = cellAt(x, z);
  for (let i = 0; i < L.length; i++) {
    const isl = L[i], bb = isl.bounds;
    if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ || y > bb.maxY + pad || y < bb.minY - pad) continue;
    gget(isl, x, z, tmp);
    if (tmp.m >= -pad && tmp.m > -1e8 && y < tmp.top + pad && y > tmp.bot - pad) return true;
  }
  const F = formsAt(x, z);
  for (let i = 0; i < F.length; i++) if (fQuery(F[i], x, y, z, pad).gap < pad) return true;
  if (sreg.length && solidInside(x, y, z, pad)) return true;   // [west] solids
  return false;
}
/** True when the point lies inside solid ground or rock (pad > 0 grows the solid). Cheap: bullets call it. */
W.inside = (x, y, z, pad = 0) => insideRaw(x, y, z, pad);
/** True when the segment a→b passes through solid (march ≤ 2 m; pad widens the test). */
W.blocked = (a, b, pad = 0) => {
  const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(1, Math.ceil(d / 2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (insideRaw(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, pad)) return true;
  }
  return false;
};
/** Push a sphere (centre p, radius) out of islands and formations. Writes the corrected centre and contact
    info into out: {x,y,z, hit, nx,ny,nz, floor}. floor = resting on walkable ground (normal.y > 0.6).
    Gentle ground pushes straight up (no sliding); steep ground, undersides and rock push along the normal.
    Post-condition: the returned centre is never W.inside(). Does not mutate p. */
W.resolve = (p, radius, out = {}) => {
  let x = p.x, y = p.y, z = p.z, hit = false, floor = false, nx = 0, ny = 0, nz = 0, solid = false;   // [west] solid
  for (let it = 0; it < 4; it++) {
    let moved = false;
    const L = cellAt(x, z);
    for (let i = 0; i < L.length; i++) {
      const isl = L[i], b = isl.bounds;
      if (x < b.minX - radius || x > b.maxX + radius || z < b.minZ - radius || z > b.maxZ + radius || y > b.maxY + radius || y < b.minY - radius) continue;
      gget(isl, x, z, tmp, true);
      if (tmp.m < 0 || tmp.m < -1e8) continue;
      const Lt = Math.sqrt(1 + tmp.tx * tmp.tx + tmp.tz * tmp.tz), Lb = Math.sqrt(1 + tmp.bx * tmp.bx + tmp.bz * tmp.bz);
      const fTop = (y - tmp.top) / Lt, fBot = (tmp.bot - y) / Lb;   // signed distance to each surface (+ outside)
      if (fTop >= radius || fBot >= radius) continue;
      hit = true; moved = true;
      if (radius - fTop <= radius - fBot) {
        const push = radius - fTop;
        if (Lt < 1.35) { y = tmp.top + radius; nx = 0; ny = 1; nz = 0; }
        else { nx = -tmp.tx / Lt; ny = 1 / Lt; nz = -tmp.tz / Lt; x += nx * push; y += ny * push; z += nz * push; }
        if (ny > 0.6) floor = true;
      } else {
        const push = radius - fBot;
        nx = tmp.bx / Lb; ny = -1 / Lb; nz = tmp.bz / Lb; x += nx * push; y += ny * push; z += nz * push;
      }
    }
    const F = formsAt(x, z);
    for (let i = 0; i < F.length; i++) {
      const q = fQuery(F[i], x, y, z, radius);
      if (q.gap >= radius) continue;
      const push = radius - q.gap; hit = true; moved = true;
      x += q.nx * push; y += q.ny * push; z += q.nz * push; nx = q.nx; ny = q.ny; nz = q.nz;
      if (ny > 0.6) floor = true;
    }
    // [west] solids: slide off boxes and cylinders like off rock (outward normal; on a roof = floor)
    if (sreg.length && nearSolids(x, y, z, radius)) {
      const L = sgrid.get(skey(Math.floor(x / SCELL), Math.floor(z / SCELL)));
      if (L) for (let i = 0; i < L.length; i++) {
        const S = L[i]; if (y < S.y0 - radius || y > S.y1 + radius) continue;
        solidQ(S, x, y, z);
        let push, qx, qy, qz;
        if (sq.inside) { push = sq.pen + radius; qx = sq.nx; qy = sq.ny; qz = sq.nz; }
        else if (sq.d < radius) { push = radius - sq.d; qx = sq.dx / sq.d; qy = sq.dy / sq.d; qz = sq.dz / sq.d; }
        else continue;
        x += qx * push; y += qy * push; z += qz * push; nx = qx; ny = qy; nz = qz; hit = true; moved = true; solid = true;
        if (ny > 0.6) floor = true;
      }
    }
    if (!moved) break;
  }
  // guarantee: never leave the centre inside solid
  for (let k = 0; k < 12 && insideRaw(x, y, z, 0); k++) {
    const s = W.surface(x, z, Infinity); y = Math.max(y + radius, s ? s.y + radius : y + radius); hit = true; nx = 0; ny = 1; nz = 0; floor = true;
  }
  for (let k = 0; k < 300 && insideRaw(x, y, z, 0); k++) y += 2;   // deep inside thick rock (arch legs, mountain cores): climb out
  out.x = x; out.y = y; out.z = z; out.hit = hit; out.floor = floor; out.nx = nx; out.ny = ny; out.nz = nz; out.solid = solid;   // [west] solid: the push came from a built solid
  return out;
};
/** Smallest region disc containing (x,z), or null. */
W.regionAt = (x, z) => {
  let best = null;
  for (const r of W.regions) if (Math.hypot(x - r.x, z - r.z) < r.r && (!best || r.r < best.r)) best = r;
  return best;
};
/** Display name of the place under (x,z): a named island (within 12 m of its rim), else its region, else null. */
W.placeName = (x, z) => {
  const L = cellAt(x, z);
  for (let i = 0; i < L.length; i++) { const isl = L[i]; if (!isl.name) continue; gget(isl, x, z, tmp); if (tmp.m > -12) return isl.name; }
  const r = W.regionAt(x, z); return r ? r.name : null;
};

// ------------------------------------------------------------------ props
/** Resolved set pieces of an island: [{kind, x, y, z, rot, s, lit?, ...}] — y defaults to the exact top + yOff. Cached. */
W.props = (isl) => {
  if (isl._props) return isl._props;
  const o = {}, out = [];
  for (const p of isl.props || []) {
    const q = Object.assign({ rot: 0, s: 1 }, p);
    if (q.y === undefined && q.onWater) { W.cover(isl, q.x, q.z, o); q.y = (o.water > 0 ? o.waterY : o.top) + (q.yOff || 0); }
    if (q.y === undefined) { W.sample(isl, q.x, q.z, o); q.y = (o.m > 0 ? o.top : isl.y) + (q.yOff || 0); }
    if (q.to && q.to.y === undefined) { W.sample(isl, q.to.x, q.to.z, o); q.to = { x: q.to.x, y: (o.m > 0 ? o.top : isl.y) + (q.yOff || 0), z: q.to.z }; }
    out.push(q);
  }
  isl._props = out; return out;
};
const PROP_CLEAR = { torii: 2.2, lantern: 1.3, paperlantern: 0.8, stele: 1.4, shrine: 3.5, pagoda: 5, hut: 4.5, post: 1, boat: 2.5, bridge: 1.5, fence: 0.9, flags: 0.9, stairs: 2.5, bench: 1.2 };
/** Walk a polyline [{x,z}] every `step` metres (from `start` m): fn(x, z, yaw, i) — yaw faces along the line. */
W.along = (pts, step, fn, start = 0) => {
  let d0 = 0, next = start, i = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    while (next <= d0 + l + 1e-9) { const s = l > 0 ? (next - d0) / l : 0; fn(a.x + (b.x - a.x) * s, a.z + (b.z - a.z) * s, yaw, i++); next += step; }
    d0 += l;
  }
};
/** n points on a ring: fn(x, z, yaw (facing outward), i). */
W.ring = (cx, cz, r, n, phase, fn) => { for (let i = 0; i < n; i++) { const a = phase + i * TAU / n; fn(cx + Math.sin(a) * r, cz + Math.cos(a) * r, a, i); } };
/** Offset polyline: points shifted `off` m to the right of travel direction (negative = left). */
W.offsetLine = (pts, off) => pts.map((p, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  return { x: p.x + (dz / l) * off, z: p.z - (dx / l) * off };
});

// ------------------------------------------------------------------ flora rule engine
/* layer: {kind | kinds:[[kind,weight],…], per100m2, minDist, cover:{grass:[min,max], path:[..], water:[..], …},
   slopeMax (0..1, = 1 − ny), mMin (rim distance, default 1.5), patch:{scale, threshold, seed?, invert?},
   s:[min,max], yOff?, onWater? (y = waterY), in:[{x,z,r}]?, out:[{x,z,r}]?, near:[{pts,d}]? (within d of a polyline),
   away:[{pts,d}]? (farther than d from every polyline), yMin?, yMax?, seed?, v? (the one build of the kind this layer grows)} */
const DEFAULT_FLORA = [
  { kinds: [['pine', 0.7], ['maple', 0.3]], per100m2: 0.35, minDist: 6, cover: { grass: [0.35, 1], path: [0, 0.1] }, slopeMax: 0.28, mMin: 4, patch: { scale: 34, threshold: 0.05 }, s: [0.75, 1.25] },
  { kind: 'bush', per100m2: 1.2, minDist: 2.2, cover: { grass: [0.25, 1], path: [0, 0.1] }, slopeMax: 0.35, mMin: 2, patch: { scale: 18, threshold: -0.1 }, s: [0.6, 1.2] },
  { kind: 'fern', per100m2: 1.5, minDist: 1.4, cover: { moss: [0.15, 1], path: [0, 0.1] }, slopeMax: 0.4, mMin: 1.5, s: [0.6, 1.1] },
  { kind: 'flower', per100m2: 2.5, minDist: 0.9, cover: { grass: [0.5, 1], path: [0, 0.05] }, slopeMax: 0.25, mMin: 2, patch: { scale: 12, threshold: 0.3 }, s: [0.5, 1] },
  { kind: 'rock', per100m2: 0.5, minDist: 2.5, cover: { rock: [0.3, 1] }, mMin: 0.6, s: [0.4, 1.4] },
];
W.DEFAULT_FLORA = DEFAULT_FLORA;
function prepLayer(L) {
  if (L._cell) return L;
  const md = L.minDist || 1;
  let c = 10 / Math.sqrt(L.per100m2);
  if (c < md * 1.3) c = md * 1.3;
  L._cell = c; L._p = Math.min(1, L.per100m2 * c * c / 100); L._j0 = (md * 0.5) / c;
  if (L.kinds) { let t = 0; for (const k of L.kinds) t += k[1]; L._kt = t; }
  if (L.ages) { let t = 0; for (const a of L.ages) t += a[2]; L._at = t; }
  return L;
}
const fcov = {};
function propClear(isl, x, z, more = 0) {
  const P = W.props(isl);
  for (let i = 0; i < P.length; i++) {
    const p = P[i]; if (more && p.clear === 0) continue; const c = (p.clear !== undefined ? p.clear : (PROP_CLEAR[p.kind] || 1) * (p.s || 1)) + more;
    if (p.to && (p.kind === 'fence' || p.kind === 'bridge' || p.kind === 'flags' || p.kind === 'stairs')) {
      if (segXZ(p.x, p.z, p.to.x, p.to.z, x, z).d < c + (p.w || 0) * 0.5) return false;
    } else if (Math.abs(x - p.x) < c && Math.abs(z - p.z) < c && Math.hypot(x - p.x, z - p.z) < c) return false;
  }
  return true;
}
// [orch] 8r: crowns that stand in nothing. Per kind, at s = 1, measured on the meshes of trees.js (`tools/crown.cjs` prints them): [radius of the widest build,
// how high its rim hangs, height where a wall would meet it, room over a path (0 = never mind)], then builds that need less room: [variant, radius, height of the rim].
const CROWN = {
  maple: [[5.4, 1.2, 4, 2.2], [3, 3.4, 2.4], [2, 3.1, 2.3], [1, 2.7, 1.7]], sakura: [[4.9, 0.9, 4.2, 0], [3, 4.3, 2.0], [2, 4.2, 1.9], [1, 3.4, 1.8]],
  ginkgo: [[3.6, 2.6, 4, 0], [2, 3.2, 4.4], [1, 2.5, 2.9]], cedar: [[5.1, 0.3, 6, 2.6], [2, 3.7, 5.0], [1, 3.4, 2.1]], pine: [[6.5, 3.0, 6, 0], [3, 4.8, 4.4], [1, 3.3, 3.0]],
  birch: [[3.0, 1.0, 5, 0], [3, 1.7, 2.4], [1, 1.7, 2.0]], willow: [[4.8, 1.0, 5, 0], [1, 3.6, 1.0]], wisteria: [[4.0, 1.5, 4, 0], [3, 3.1, 2.0], [2, 2.3, 1.9]], osmanthus: [[2.7, 1.2, 3, 0]], rimebirch: [[2.6, 1.2, 4, 0]],
};
W.CROWN = CROWN;
const ct = {}, cc = {}, FIT = { f: 1, v: -1 }, RIM = []; for (let i = 0; i < 8; i++) RIM.push(Math.cos(i * TAU / 8 + 0.3), Math.sin(i * TAU / 8 + 0.3));
/** Does a crown (radius r, rim lo above the foot, widest at mid) dig into the hillside, a wall, a set piece, or hang into a path? solid = rock or walls are near at all. */
function crownHits(isl, x, y, z, r, lo, mid, room, solid) {
  if (!propClear(isl, x, z, r * 0.6)) return true;
  for (let i = 0; i < 16; i += 2) {
    const px = x + RIM[i] * r, pz = z + RIM[i + 1] * r;
    gget(isl, px, pz, ct); if (ct.m > 0 && ct.top > y + lo - 0.1) return true; if (solid && insideRaw(px, y + mid, pz, 0)) return true;
  }
  if (room) for (let i = 0; i < 16; i += 4) { W.cover(isl, x + RIM[i] * r, z + RIM[i + 1] * r, cc); if (cc.m > 0 && cc.path > 0.5 && y + lo - cc.top < room) return true; }
  return false;
}
/** A crown (middle x y z, radius r) reaches into a wreath of a course or stands in its opening. */
function nearWreath(x, y, z, r) { for (const co of W.courses) for (const p of co.pts) { const dx = p.x - x, dy = p.y - y, dz = p.z - z, d = co.r * 1.36 + r; if (dx * dx + dy * dy + dz * dz < d * d) return true; } return false; }
/** [orch] 8t A crown (middle x y z, radius r) reaches into the sheets of a waterfall or a cloud fall: it would come out on the other side in scraps. */
function nearFall(x, y, z, r) {
  for (const f of W.falls) {
    const a = f.from, b = f.to, d = f.width / 2 + r, ax = b.x - a.x, az = b.z - a.z; if (x < Math.min(a.x, b.x) - d || x > Math.max(a.x, b.x) + d || z < Math.min(a.z, b.z) - d || z > Math.max(a.z, b.z) + d) continue;
    const ay = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ax + (y - a.y) * ay + (z - a.z) * az) / (ax * ax + ay * ay + az * az || 1))), dx = a.x + ax * t - x, dy = a.y + ay * t - y, dz = a.z + az * t - z; if (dx * dx + dy * dy + dz * dz < d * d) return true;
  }
  return false;
}
/** How a tree stands free at (x, y, z): FIT.f share of its size (0 = no room for it), FIT.v the build it must be (−1 = any). fixed: the layer grows one build whose crown starts far overhead. */
function crownFit(isl, kind, x, y, z, s, fixed) {
  FIT.f = 1; FIT.v = -1; const q = CROWN[kind]; if (!q || fixed) return FIT;
  if (nearWreath(x, y + q[0][2] * s, z, q[0][0] * s * 0.7)) { FIT.f = 0; return FIT; }
  if (nearFall(x, y + q[0][2] * s, z, q[0][q[0].length - 4] * s * 0.6)) { FIT.f = 0; return FIT; }
  const a = q[0], solid = W.formationsNear(x, z, a[0] * s + 1, []).length > 0 || nearSolids(x, y + 4, z, a[0] * s);
  if (!crownHits(isl, x, y, z, a[0] * s * 0.92, a[1] * s, a[2] * s, a[3], solid)) return FIT;
  for (const f of [1, 0.8, 0.62]) for (let i = 1; i < q.length; i++) { const b = q[i], k = s * f; if (!crownHits(isl, x, y, z, b[1] * k * 0.92, b[2] * k, a[2] * k, a[3], solid)) { FIT.f = f; FIT.v = b[0]; return FIT; } }
  if (q.length < 2) for (const f of [0.84, 0.7, 0.56]) if (!crownHits(isl, x, y, z, a[0] * s * f * 0.92, a[1] * s * f, a[2] * s * f, a[3], solid)) { FIT.f = f; return FIT; }
  FIT.f = 0; return FIT;
}
/** Another tree of this list stands closer than d. */
function treeNear(res, x, z, d) { for (let i = res.length - 1; i >= 0; i--) { const e = res[i]; if (CROWN[e.kind] && (e.x - x) * (e.x - x) + (e.z - z) * (e.z - z) < d * d) return true; } return false; }
/** Deterministic plant/rock instances anchored inside the half-open rect [x0,x1)×[z0,z1) of an island:
    [{kind, x, y, z, rot, s, tint}]. Rect-partition invariant; order = layer, then cell row, then cell column. */
W.flora = (isl, x0, z0, x1, z1) => {
  const res = [];
  const layers = isl.flora || (W.get('region', isl.region) || {}).flora || DEFAULT_FLORA;
  const b = isl.bounds;
  const X0 = Math.max(x0, b.minX), X1 = Math.min(x1, b.maxX), Z0 = Math.max(z0, b.minZ), Z1 = Math.min(z1, b.maxZ);
  if (X0 >= X1 || Z0 >= Z1) return res;
  const F = W.formationsNear((X0 + X1) * 0.5, (Z0 + Z1) * 0.5, Math.max(X1 - X0, Z1 - Z0) * 0.5 + 2, []);
  for (let li = 0; li < layers.length; li++) {
    const L = prepLayer(layers[li]), c = L._cell, j0 = L._j0, jr = 1 - 2 * j0, ls = (isl.seed * 31 + li * 7919 + (L.seed || 0)) | 0;
    const ix0 = Math.floor((X0 - j0 * c) / c), ix1 = Math.floor(X1 / c), iz0 = Math.floor((Z0 - j0 * c) / c), iz1 = Math.floor(Z1 / c);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      if (hf(ix, iz, 1, ls) >= L._p) continue;
      const x = (ix + j0 + jr * hf(ix, iz, 2, ls)) * c, z = (iz + j0 + jr * hf(ix, iz, 3, ls)) * c;
      if (x < x0 || x >= x1 || z < z0 || z >= z1 || x < b.minX || x >= b.maxX || z < b.minZ || z >= b.maxZ) continue;
      if (L.in) { let ok = false; for (const q of L.in) if (Math.hypot(x - q.x, z - q.z) < q.r) { ok = true; break; } if (!ok) continue; }
      if (L.out) { let ok = true; for (const q of L.out) if (Math.hypot(x - q.x, z - q.z) < q.r) { ok = false; break; } if (!ok) continue; }
      if (L.near) { let ok = false; for (const q of L.near) if (polyXZ(q.pts, x, z).d < q.d) { ok = true; break; } if (!ok) continue; }
      if (L.away) { let ok = true; for (const q of L.away) if (polyXZ(q.pts, x, z).d < q.d) { ok = false; break; } if (!ok) continue; }
      if (L.patch) {
        const P = L.patch, n = fbm2(x / P.scale, z / P.scale, 3, 2, 0.5, (P.seed || 0) + isl.seed + (P.shared ? 0 : li * 13));
        if (P.invert ? n > -P.threshold : n < P.threshold) continue;
        // [land] soft stand edges: thinning over `soft` of field value past the threshold
        if (P.soft && hf(ix, iz, 8, ls) > smooth(0, P.soft, P.invert ? -P.threshold - n : n - P.threshold)) continue;
      }
      W.sample(isl, x, z, cs);
      if (cs.m < (L.mMin !== undefined ? L.mMin : 1.5)) continue;
      W.cover(isl, x, z, fcov);
      if (L.slopeMax !== undefined && fcov.slope > L.slopeMax) continue;
      let ok = true;
      if (L.cover) for (const k in L.cover) { const r = L.cover[k], vv = fcov[k]; if (vv < r[0] || vv > r[1]) { ok = false; break; } }
      if (!ok) continue;
      const y = L.onWater ? fcov.waterY : fcov.top + (L.yOff || 0);
      if (L.yMin !== undefined && y < L.yMin) continue;
      if (L.yMax !== undefined && y > L.yMax) continue;
      for (let k = 0; k < F.length; k++) if (fQuery(F[k], x, y + 1, z, 1).gap < 1) { ok = false; break; }
      if (!ok || !propClear(isl, x, z)) continue;
      let kind = L.kind;
      if (L.kinds) {
        // [land] clumps: with `clump` (m) each kind's weight follows a noise field (3rd entry = how strongly), so kinds
        // gather in groups instead of a salt-and-pepper mix
        let r = hf(ix, iz, 4, ls), kt = L._kt, cn = 0;
        if (L.clump) { cn = fbm2(x / L.clump, z / L.clump, 2, 2, 0.5, isl.seed + 401 + (L.seed || 0)); kt = 0; for (const kk of L.kinds) kt += kk[1] * Math.max(0, 1 + (kk[2] || 0) * cn); }
        r *= kt;
        for (const kk of L.kinds) { r -= L.clump ? kk[1] * Math.max(0, 1 + (kk[2] || 0) * cn) : kk[1]; if (r < 0) { kind = kk[0]; break; } }
        if (!kind) kind = L.kinds[L.kinds.length - 1][0];
      }
      let s = L.s ? L.s[0] + (L.s[1] - L.s[0]) * hf(ix, iz, 5, ls) : 1;
      if (L.ages) {                       // [land] age classes [[sMin, sMax, weight], …] (saplings, mature, veterans)
        let r = hf(ix, iz, 9, ls) * L._at;
        for (const a of L.ages) { r -= a[2]; if (r < 0 || a === L.ages[L.ages.length - 1]) { s = a[0] + (a[1] - a[0]) * hf(ix, iz, 5, ls); break; } }
      }
      let v = L.v; if (CROWN[kind]) { if (treeNear(res, x, z, 1.5)) continue; const q = crownFit(isl, kind, x, y, z, s, v === 3); if (!q.f) continue; s *= q.f; if (v === undefined && q.v >= 0) v = q.v; }
      const it = { kind, x, y, z, rot: hf(ix, iz, 6, ls) * TAU, s, tint: hf(ix, iz, 7, ls) }; if (v !== undefined) it.v = v;   // v: the one build that fits here
      res.push(it);
    }
  }
  return res;
};

// ------------------------------------------------------------------ lanes
function laneCache(l) {
  const P = l.pts, n = P.length, xs = [], ys = [], zs = [];
  const at = (i) => P[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const steps = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z) / 2));
    for (let s = 0; s < steps; s++) { const q = M.catmull(p0, p1, p2, p3, s / steps); xs.push(q.x); ys.push(q.y); zs.push(q.z); }
  }
  xs.push(P[n - 1].x); ys.push(P[n - 1].y); zs.push(P[n - 1].z);
  const N = xs.length, cum = new Float64Array(N);
  for (let i = 1; i < N; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1], zs[i] - zs[i - 1]);
  l.length = cum[N - 1];
  Object.defineProperty(l, '_c', { value: { N, x: Float64Array.from(xs), y: Float64Array.from(ys), z: Float64Array.from(zs), cum }, enumerable: false, writable: true });
}
function laneOut(c, i, u, len, out) {
  const dx = c.x[i + 1] - c.x[i], dy = c.y[i + 1] - c.y[i], dz = c.z[i + 1] - c.z[i], l = Math.hypot(dx, dy, dz) || 1;
  out.x = c.x[i] + dx * u; out.y = c.y[i] + dy * u; out.z = c.z[i] + dz * u;
  out.tx = dx / l; out.ty = dy / l; out.tz = dz / l;
  out.t = (c.cum[i] + (c.cum[i + 1] - c.cum[i]) * u) / len;
  return out;
}
/** Point on a lane at t ∈ [0,1] (arc-length fraction; t·lane.length = metres from bell a) →
    out {t, dist:0, x,y,z, tx,ty,tz (unit tangent toward b)}. */
W.lanePoint = (lane, t, out = {}) => {
  const c = lane._c || (laneCache(lane), lane._c), s = clamp(t, 0, 1) * lane.length;
  let lo = 0, hi = c.N - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c.cum[mid] <= s) lo = mid; else hi = mid; }
  const span = c.cum[lo + 1] - c.cum[lo];
  laneOut(c, lo, span > 0 ? (s - c.cum[lo]) / span : 0, lane.length, out); out.dist = 0;
  return out;
};
/** Nearest point of a lane to p → out {t, dist (m from p), x,y,z, tx,ty,tz}. */
W.laneNearest = (lane, p, out = {}) => {
  const c = lane._c || (laneCache(lane), lane._c);
  let bd = Infinity, bi = 0, bu = 0;
  for (let i = 0; i < c.N - 1; i++) {
    const ax = c.x[i], ay = c.y[i], az = c.z[i], dx = c.x[i + 1] - ax, dy = c.y[i + 1] - ay, dz = c.z[i + 1] - az;
    const dd = dx * dx + dy * dy + dz * dz;
    let u = dd > 0 ? ((p.x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz) / dd : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const qx = ax + dx * u - p.x, qy = ay + dy * u - p.y, qz = az + dz * u - p.z, d2 = qx * qx + qy * qy + qz * qz;
    if (d2 < bd) { bd = d2; bi = i; bu = u; }
  }
  laneOut(c, bi, bu, lane.length, out); out.dist = Math.sqrt(bd);
  return out;
};

// ------------------------------------------------------------------ authoring helpers
/** A free-standing rock pillar with a thin mesa cap island where flora grows.
    {id, region, x, z, top, height, r, lean?:{x,z} (top offset m), taper?, cap?:true, capFlora?, name?, seed?}
    → {formation, island|null}. Formation and cap island share the id. */
W.addPillar = (o) => {
  const base = o.top - o.height, lx = (o.lean && o.lean.x) || 0, lz = (o.lean && o.lean.z) || 0, r = o.r, tp = o.taper || 0.86;
  const prof = o.profile || [[0, 1.22], [0.18, 1.04], [0.45, 0.96], [0.7, 0.93], [0.9, tp * 1.02], [1, tp]];
  const path = prof.map(([t, k]) => ({ x: o.x + lx * t * t, y: base + o.height * t, z: o.z + lz * t * t, r: r * k }));
  const f = W.addFormation({ id: o.id, region: o.region, kind: o.kind || 'pillar', path, seed: o.seed });
  let isl = null;
  if (o.cap !== false) {
    const tr = r * tp * 1.04;
    isl = W.addIsland(Object.assign({ id: o.id, region: o.region, name: o.name, kind: 'mesa', profile: 'mesa', x: o.x + lx, y: o.top, z: o.z + lz,
      rx: tr, rz: tr * (0.92 + 0.12 * hf(1, 2, 3, hashStr(o.id))), rot: hf(4, 5, 6, hashStr(o.id)) * TAU, wob: 0.1, hill: Math.min(1.6, tr * 0.08), rimH: 0.5,
      depth: 3, keels: 0, strata: 0, flora: o.capFlora }, o.capOpts || {}));
    f.island = isl.id;
  }
  return { formation: f, island: isl };
};
/** Rock arch / natural bridge between two points (feet or anchors buried in rock or ground):
    {id, region, a:{x,y,z}, b:{x,y,z}, rise (m above the chord at the middle), r (mid radius), rEnd?, n?=9} */
W.addArch = (o) => {
  const n = o.n || 9, path = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), s = Math.sin(Math.PI * t);
    const shape = o.shape === 'round' ? Math.sqrt(Math.max(0, s)) : s;
    path.push({ x: o.a.x + (o.b.x - o.a.x) * t, y: o.a.y + (o.b.y - o.a.y) * t + o.rise * shape, z: o.a.z + (o.b.z - o.a.z) * t,
      r: o.r + ((o.rEnd || o.r * 1.4) - o.r) * Math.pow(Math.abs(1 - 2 * t), 2) });
  }
  return W.addFormation({ id: o.id, region: o.region, kind: 'arch', path, seed: o.seed });
};

WB.world = W;
})(typeof globalThis !== 'undefined' ? globalThis : this);
