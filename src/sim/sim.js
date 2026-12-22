/* WB.sim — simulation only (no DOM). Coordinate convention: +Y up, +Z forward (north) at yaw = 0.
   One flight model for exploring and duelling (docs/DESIGN.md §4.6 §5, docs/CONTRACT.md §sim):
   fly where you look; gears focus / cruise / wind (乘风) with ground effect (贴地生风) and graze wind;
   the wake and the loop (风环); bells, bell waves (铃波); wind lanes; world edge; discovery; save.
   Bullets, songs and keepers live in WB.duel (src/sim/duel.js); S.step calls it while a duel runs.
   API: docs/api/sim.md · docs/api/duel.md. Deterministic: no Math.random / Date. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const M = WB.math, W = WB.world, T = WB.text.t;
const { clamp, v, add, mul, len, unit, range, mix, flat, angDiff, smooth } = M;

const profiles = { normal: { rate: 1, velocity: 1, hp: 5 }, easy: { rate: 0.75, velocity: 0.8, hp: 7 },
  hard: { rate: 1, velocity: 1.05, hp: 5 }, wild: { rate: 1, velocity: 1.1, hp: 4 } }; // [score] the upper two tiers of a song (the performer's part: PF.tier)
const bells = W.bells;

// ------------------------------------------------------------------ tuning (CONTRACT F lines; "start" numbers tuned by combat)
const FLY = { base: 26, wind: 20, low: 8, focus: 8.2, dash: 51, dashTime: 0.21, dashInv: 0.29, dashCool: 1.1,
  windUp: 2.2, lowGain: 1.8, windBreak: 0.6, windMinSpeed: 20, bleedYaw: 2.0, bleedK: 1.4, windOn: 0.6, windOff: 0.45,
  grazeWind: 0.06, lockRate: 6, lowH: 4, lowFull: 1.5, look: 1.95, lookUp: 1.28, mouse: 0.0042, mouseY: 0.0032, pitchMin: -0.68, pitchMax: 0.46,
  relevelTime: 1.5, relevelRate: 3.5, turnLevel: 2.6, // [play] pitch eases back to level after a focus lock and in keyboard turns at wind speed
  ease: 13, easeFocus: 18, easeDash: 23 }; // [feel] velocity easing (/s): cruise/wind 9 → 13 so the first 100 ms of an input shows
const LANE = { speed: 95, ease: 0.4, side: 0.6, cool: 1.5 };
const EDGE = { zone: 90, push: 60, cool: 4, floorZone: 6, floorPush: 14, ceilZone: 24, ceilPush: 34 };
const WAKE = { N: 160, step: 2, life: 4.5, minAge: 1.0, rXZ: 6, rY: 12, pMin: 50, pMax: 240, areaK: 40, pad: 8, keep: 1.2 };
const BELL = { r: 8.7, speed: 30, cool: 8, wave: 45, waveR: 70 };
const DAY = 1200; // [sky] seconds per full day (CONTRACT §time: 0 midnight · 0.25 sunrise · 0.5 noon · 0.75 sunset)
const TIME_LOCK = { night: 0.0, day: 0.5, dawn: 0.27, dusk: 0.77 }; // [sky] s.timeLock (settings) → held hour
const TIME_EASE = 0.08; // [sky] day fraction per second at most while easing to a held hour (a duel's own sky, a lock)
const T0 = 0.80; // [sky] new games start just after sunset
const FACE = 0.35; // [play] the traveller's face above the sim point (talk hover, camera)
// [ways] updrafts · 织风 woven lanes · the barrier answering the bells · the moon (docs/api/sim.md §ways)
const WAY = { draftFeed: 0.7, draftHold: 0.2, weaveAt: 12, weaveMin: 150, weaveMax: 8, weaveStep: 8, weaveR: 12, weaveN: 600, weaveSpace: 24,
  barrierRate: 0.5, moonPad: 10 };

// ------------------------------------------------------------------ state
const POPN = 128; // [fx] s.pops: ring of the last cancelled bullets (written by WB.duel, read by the renderer through its own cursor)
function newPops() { const a = new Array(POPN); for (let i = 0; i < POPN; i++) a[i] = { x: 0, y: 0, z: 0, r: 0, kind: '', w: 0, how: '', from: '', color: '', vx: 0, vy: 0, vz: 0, nx: 0, ny: 0, nz: 1, shards: 0 }; return a; } // [play 8] from color v n shards: docs/api/duel.md §seams
function newWake() { const N = WAKE.N; return { x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N), t: new Float32Array(N), head: 0, n: 0, len: 0 }; }
function emptyState(mode) {
  const sp = W.spawn;
  const p = { pos: { ...sp.pos }, vel: v(), yaw: sp.yaw, pitch: sp.pitch, hp: profiles[mode].hp, inv: 0, charge: 1, graze: 0, dash: 0, dashLeft: 0,
    lastDir: v(0, 0, 1), wind: 0, windOn: false, low: 0, lane: null, speed: 0, floor: false, lock: false, yawRate: 0, ground: W.FLOOR_Y, relevel: 0,
    draft: null, lift: 0 }; // [ways] the updraft carrying her (id | null), its lift 0..1
  return { mode, p, phase: 'explore', clock: 0, time: T0, timeLock: null, frozen: false, // [sky] time T0, timeLock
    boss: null, gate: null, duel: null,
    enemy: [], friendly: [], effects: [], warnings: [], warning: null, wake: newWake(), loops: [], rings: [], focusTarget: null,
    pulses: [], pops: newPops(), popSeq: 0, // [fx] live strike pulses {x,y,z,r,max,age,kind} · cancelled bullets (docs/api/duel.md §pops)
    visited: new Set(), found: new Set(), seen: new Set(), won: new Set(), grades: {}, events: [],
    note: T('note.intro'), noteTime: 8, cleared: 0, way: '', record: null, records: {}, // [beat] records: per (track, keeper, difficulty)
    laneCool: Object.create(null), bellCool: Object.create(null), barrierCool: 0, laneAny: 0, wonGate: null, winTime: 0, grazeCool: 0, ploughCool: 0,
    // [ways] woven lanes (≤ 8, saved) · the ride being woven · barrier 0..1 · gate whose keeper is waiting here · caches
    woven: [], weaveSeq: 0, weave: newWeave(), barrier: 0, gateWait: null, wayN: -1, placeIsl: null, foundN: 0,
    asks: {}, courses: {}, courseRun: null, // [score] {<keeper>: [bool ×3]} · {<course>: {rank, t}} (both saved) · the wind path being flown
    score: null, // [score] the run being played (src/sim/score.js); null outside duels
    encores: {} }; // [play] best encore share per gate and movement {<gate id>: [e0, e1, e2]} (saved)
}
function newWeave() { const N = WAY.weaveN; return { from: null, n: 0, len: 0, x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N) }; }

function create(mode = 'normal', saved) {
  if (!profiles[mode]) mode = 'normal';
  const s = emptyState(mode);
  if (WB.beat) WB.beat.init(s); // [beat] s.beat s.judge s.bt, p.res p.combo p.harmony (src/sim/beat.js)
  if (WB.verbs) WB.verbs.init(s); // lit wisps course talk (src/sim/verbs.js)
  if (WB.arts) WB.arts.init(s); // [arts] s.arts: the book of folds (src/sim/arts.js)
  if (WB.quest) WB.quest.init(s, !(saved && typeof saved === 'object')); // [quest] s.quest: the journey (src/sim/quest.js)
  if (WB.touch) WB.touch.init(s); // [touch] s.touch: what answers her in the world (src/sim/touch.js)
  s.life = WB.life ? WB.life.create() : null; // [life] creatures near the traveller (src/sim/life.js; not saved)
  if (saved && typeof saved === 'object') restore(s, saved);
  s.barrier = barrierTarget(s); // [ways] a loaded world starts at its brightness
  W.setLanes('woven', s.woven); // [ways] the page's lanes show this traveller's woven ones (and none of an older game)
  return s;
}

const GRADE = { pass: 1, break: 2, harmony: 3 };
const ids = (kind, list) => (Array.isArray(list) ? list.filter((id) => typeof id === 'string' && W.get(kind, id)) : []);
const num = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
function restore(s, d) {
  const p = s.p;
  for (const id of ids('bell', d.bells)) s.visited.add(id);
  for (const id of ids('note', d.notes)) s.found.add(id);
  for (const id of ids('region', d.regions)) s.seen.add(id);
  for (const id of ids('gate', d.gates)) s.won.add(id);
  if (d.grades && typeof d.grades === 'object') {
    for (const id of Object.keys(d.grades)) {
      const g = d.grades[id];
      if (W.get('gate', id) && Array.isArray(g)) s.grades[id] = g.slice(0, 8).map((x) => (GRADE[x] ? x : null));
    }
  }
  if (Array.isArray(d.pos) && d.pos.length === 3) p.pos = v(num(d.pos[0], p.pos.x), num(d.pos[1], p.pos.y), num(d.pos[2], p.pos.z));
  p.yaw = num(d.yaw, p.yaw); p.pitch = clamp(num(d.pitch, p.pitch), FLY.pitchMin, FLY.pitchMax);
  { const t = num(d.time, s.time); s.time = t >= 0 && t < 1 ? t : ((t % 1) + 1) % 1; }
  p.graze = Math.max(0, Math.floor(num(d.graze, 0)));
  p.charge = clamp(Math.floor(num(d.charge, p.charge)), 0, 3);
  p.hp = clamp(Math.floor(num(d.hp, p.hp)), 1, profiles[s.mode].hp);
  s.note = ''; s.noteTime = 0;
  if (WB.verbs) WB.verbs.restore(s, d);
  restoreRecords(s, d.records); // [beat]
  if (WB.score && WB.score.restoreAsks) { WB.score.restoreAsks(s, d.asks); WB.score.restoreCourses(s, d.courses); } // [score]
  restoreWays(s, d); // [ways] seen (prefixed kinds), woven lanes
  if (WB.quest) WB.quest.restore(s, d); // [quest] after bells, gates, lit and seen, before the creases are counted
  if (WB.arts) WB.arts.restore(s, d); // [arts] after bells, gates, grades and lit
  if (WB.touch) WB.touch.restore(s, d); // [touch] friends, seats, the small things she left
  if (d.encores && typeof d.encores === 'object') for (const id of Object.keys(d.encores)) { const e = d.encores[id]; if (W.get('gate', id) && Array.isArray(e)) s.encores[id] = [0, 1, 2].map((i) => clamp(num(e[i], 0), 0, 1)); } // [play]
  safePlace(s);
  if (s.vb) { s.vb.px = p.pos.x; s.vb.py = p.pos.y; s.vb.pz = p.pos.z; }
}
/** Clamp a restored position into the world, out of solid ground and out of any un-won gate trigger. */
function safePlace(s) {
  const P = s.p.pos;
  const r = Math.hypot(P.x, P.z), lim = W.RADIUS - EDGE.zone;
  if (r > lim) { P.x *= lim / r; P.z *= lim / r; }
  P.y = clamp(P.y, W.FLOOR_Y + 2, W.CEIL_Y - 2);
  for (const g of W.gates) {
    if (s.won.has(g.id) || !gateReady(g)) continue; // [ways] a waiting keeper starts nothing
    const a = g.arena, dx = P.x - a.x, dz = P.z - a.z, d = Math.hypot(dx, dz);
    if (d < g.trigger && Math.abs(P.y - a.y) < 90) {
      const k = d > 0.01 ? 1 / d : 0, ux = d > 0.01 ? dx * k : 0, uz = d > 0.01 ? dz * k : -1;
      P.x = a.x + ux * (g.trigger + 10); P.z = a.z + uz * (g.trigger + 10);
    }
  }
  for (let i = 0; i < 4; i++) { W.resolve(P, 1.0, hit); if (!hit.hit) break; P.x = hit.x; P.y = hit.y; P.z = hit.z; }
  if (W.inside(P.x, P.y, P.z, 1)) { const sf = W.surface(P.x, P.z); if (sf) P.y = sf.y + 2; }
}

function serialize(s) {
  const p = s.p, grades = {};
  for (const id of Object.keys(s.grades)) grades[id] = s.grades[id].slice();
  return { v: 1, mode: s.mode, bells: [...s.visited], notes: [...s.found], regions: [...s.seen], gates: [...s.won], grades,
    pos: [p.pos.x, p.pos.y, p.pos.z], yaw: p.yaw, pitch: p.pitch, time: s.time, graze: p.graze, charge: p.charge, hp: p.hp,
    lit: s.lit ? [...s.lit] : [], records: s.records || {}, // [beat] records
    arts: WB.arts && s.arts ? WB.arts.save(s) : undefined, // [arts] what is folded, the fold she carries
    encores: s.encores || {}, // [play] best encore share per gate and movement
    asks: s.asks || {}, courses: s.courses || {}, // [score] requests answered · best run of every wind path
    quest: WB.quest && s.quest ? WB.quest.save(s) : undefined, // [quest] what the world does not know of the journey
    touch: WB.touch && s.touch ? WB.touch.save(s) : undefined, // [touch]
    seen: [...s.seen].filter((k) => k.indexOf(':') > 0), weaveSeq: s.weaveSeq, // [ways] discoveries (kind:id) · woven lanes
    woven: s.woven.map((l) => ({ a: l.a, b: l.b, pts: l.pts.map((q) => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(q.z * 10) / 10]) })) };
}
// [beat] records: key `<track>|<keeper>|<mode>` → {grades[3], miao, zhun, san, combo, plays, n (recency)}; best grades and best combo kept; ≤ RECORDS entries (oldest dropped)
const RECORDS = 200;
function keepRecord(s, r) {
  const R = s.records || (s.records = {}), key = String(r.track).slice(0, 80) + '|' + r.keeper + '|' + r.mode;
  const o = R[key] || { grades: [null, null, null], miao: 0, zhun: 0, san: 0, combo: 0, plays: 0, n: 0 };
  for (let i = 0; i < 3; i++) { const g = r.grades[i]; if (GRADE[g] && (!o.grades[i] || GRADE[g] > GRADE[o.grades[i]])) o.grades[i] = g; }
  if ((r.combo | 0) >= o.combo) { o.combo = r.combo | 0; o.miao = r.miao | 0; o.zhun = r.zhun | 0; o.san = r.san | 0; }
  o.plays++; let top = 0; for (const k in R) top = Math.max(top, R[k].n || 0); o.n = top + 1;
  delete R[key]; R[key] = o;
  const keys = Object.keys(R); if (keys.length > RECORDS) { keys.sort((a, b) => (R[a].n || 0) - (R[b].n || 0)); for (let i = 0; i < keys.length - RECORDS; i++) delete R[keys[i]]; }
  return o;
}
function restoreRecords(s, d) {
  if (!d || typeof d !== 'object') return;
  const keys = Object.keys(d).slice(-RECORDS);
  for (const k of keys) {
    const o = d[k]; if (typeof k !== 'string' || k.length > 160 || !o || typeof o !== 'object' || !Array.isArray(o.grades)) continue;
    const n = (x) => Math.max(0, Math.floor(num(x, 0)));
    s.records[k] = { grades: [0, 1, 2].map((i) => (GRADE[o.grades[i]] ? o.grades[i] : null)), miao: n(o.miao), zhun: n(o.zhun), san: n(o.san), combo: n(o.combo), plays: n(o.plays), n: n(o.n) };
    { const q = o.score && WB.score && WB.score.sound ? WB.score.sound(o.score) : null; if (q) s.records[k].score = q; } // [score] the best run and its curve
  }
}
/** Keep the better of two grades per song (harmony > break > pass). */
function keepGrade(s, gateId, i, grade) {
  const g = s.grades[gateId] || (s.grades[gateId] = []);
  while (g.length <= i) g.push(null);
  if (!g[i] || GRADE[grade] > GRADE[g[i]]) g[i] = grade;
}

const emit = (s, id) => { s.events.push(id); if (s.events.length > 512) s.events.splice(0, s.events.length - 256); if (s.quest) WB.quest.onEvent(s, id); }; // [quest] onEvent
const tell = (s, n, time = 4) => { s.note = n; s.noteTime = time; };
const pushFx = (s, p, r, color, life = 0.5) => { if (s.effects.length < 200) s.effects.push({ p: { x: p.x, y: p.y, z: p.z }, r, color, life, max: life }); };

// ------------------------------------------------------------------ wind lanes
const laneGeoCache = new Map();
/** Sampled path of a lane: arrays of points with arc length s[] and lane parameter u[] (W.lanePoint's t when available). */
function laneGeom(lane) {
  let g = laneGeoCache.get(lane.id);
  if (g && g.lane === lane) return g;
  let fn = null;
  if (typeof W.lanePoint === 'function') {
    try {
      const probe = (t) => { const o = { x: NaN, y: NaN, z: NaN }; const r = W.lanePoint(lane, t, o); const q = r && Number.isFinite(r.x) ? r : o; return Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) ? v(q.x, q.y, q.z) : null; };
      if (probe(0) && probe(0.5) && probe(1)) fn = probe;
    } catch (err) { fn = null; }
  }
  const pts = lane.pts && lane.pts.length >= 2 ? lane.pts : [W.get('bell', lane.a).pos, W.get('bell', lane.b).pos];
  let P = [], U = [];
  if (fn) {
    let poly = 0; for (let i = 1; i < pts.length; i++) poly += range(pts[i - 1], pts[i]);
    const K = clamp(Math.ceil(poly / 3), 16, 512);
    for (let i = 0; i < K; i++) { const u = i / (K - 1); P.push(fn(u)); U.push(u); }
  } else {
    P = pts.map((q) => v(q.x, q.y, q.z));
  }
  const S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + range(P[i - 1], P[i]));
  const total = S[S.length - 1] || 1;
  if (!fn) U = S.map((x) => x / total);
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const q of P) { box.minX = Math.min(box.minX, q.x); box.maxX = Math.max(box.maxX, q.x); box.minY = Math.min(box.minY, q.y); box.maxY = Math.max(box.maxY, q.y); box.minZ = Math.min(box.minZ, q.z); box.maxZ = Math.max(box.maxZ, q.z); }
  g = { lane, P, S, U, total, box };
  laneGeoCache.set(lane.id, g);
  return g;
}
const near = { d: 0, s: 0 };
/** Distance from pos to the lane path and the arc length of the closest point (writes the shared `near`). */
function laneNearest(g, pos) {
  let bd = Infinity, bs = 0;
  for (let i = 1; i < g.P.length; i++) {
    const a = g.P[i - 1], b = g.P[i];
    const t = M.segT(a, b, pos);
    const x = a.x + (b.x - a.x) * t - pos.x, y = a.y + (b.y - a.y) * t - pos.y, z = a.z + (b.z - a.z) * t - pos.z;
    const d = x * x + y * y + z * z;
    if (d < bd) { bd = d; bs = g.S[i - 1] + (g.S[i] - g.S[i - 1]) * t; }
  }
  near.d = Math.sqrt(bd); near.s = bs;
  return near;
}
const at = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, u: 0 };
/** Point, unit tangent and lane parameter at arc length s (writes the shared `at`). */
function laneAt(g, s) {
  s = clamp(s, 0, g.total);
  let lo = 0, hi = g.S.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (g.S[m] <= s) lo = m; else hi = m; }
  const a = g.P[lo], b = g.P[hi], seg = g.S[hi] - g.S[lo], t = seg > 0 ? (s - g.S[lo]) / seg : 0;
  at.x = a.x + (b.x - a.x) * t; at.y = a.y + (b.y - a.y) * t; at.z = a.z + (b.z - a.z) * t;
  const k = 1 / (seg || 1);
  at.tx = (b.x - a.x) * k; at.ty = (b.y - a.y) * k; at.tz = (b.z - a.z) * k;
  at.u = g.U[lo] + (g.U[hi] - g.U[lo]) * t;
  return at;
}
// [ways] a lane with `need` is live while s.lit has that flag (鹊桥, 月阶); a woven lane while it is one of s.woven
const laneLive = (s, lane) => (lane.need ? !!(s.lit && s.lit.has(lane.need)) : lane.kind === 'woven' ? s.woven.indexOf(lane) >= 0 : s.visited.has(lane.a) && s.visited.has(lane.b));
function lanesLive(s) { return W.lanes.filter((l) => laneLive(s, l)); }
/** World point at lane parameter t ∈ [0,1] (the same path the sim carries the player along). */
function lanePoint(lane, t, out = v()) {
  const g = laneGeom(lane); t = clamp(t, 0, 1);
  let i = 1; while (i < g.U.length - 1 && g.U[i] < t) i++;
  const span = g.U[i] - g.U[i - 1], k = span > 0 ? (t - g.U[i - 1]) / span : 0;
  laneAt(g, g.S[i - 1] + (g.S[i] - g.S[i - 1]) * k);
  out.x = at.x; out.y = at.y; out.z = at.z; return out;
}

function tryEnterLane(s, input) {
  const p = s.p;
  if (p.lane || input.focus || p.dashLeft > 0 || s.laneAny > 0) return;
  const P = p.pos, nW = W.lanes.length; // [ways] the world's lanes (its woven mirror skipped), then this traveller's woven ones
  for (let li = 0; li < nW + s.woven.length; li++) {
    const lane = li < nW ? W.lanes[li] : s.woven[li - nW];
    if ((li < nW && lane.kind === 'woven') || !laneLive(s, lane) || (s.laneCool[lane.id] || 0) > 0) continue;
    const g = laneGeom(lane), b = g.box, r = lane.r;
    if (P.x < b.minX - r || P.x > b.maxX + r || P.y < b.minY - r || P.y > b.maxY + r || P.z < b.minZ - r || P.z > b.maxZ + r) continue;
    const n = laneNearest(g, P);
    if (n.d >= r) continue;
    const s0 = n.s;
    laneAt(g, s0);
    let dir;
    if (s0 < 2) dir = 1; else if (s0 > g.total - 2) dir = -1;
    else {
      const sp = len(p.vel);
      const fx = sp > 1 ? p.vel.x : Math.sin(p.yaw), fy = sp > 1 ? p.vel.y : 0, fz = sp > 1 ? p.vel.z : Math.cos(p.yaw);
      dir = fx * at.tx + fy * at.ty + fz * at.tz >= 0 ? 1 : -1;
    }
    // moving fast: enter only when heading along the lane (no accidental capture, no carousel at shared bells)
    { const sp = len(p.vel); if (sp > 5 && (p.vel.x * at.tx + p.vel.y * at.ty + p.vel.z * at.tz) * dir < 0.5 * sp) continue;
      // [first15] slow or standing: only when she sets out along it. A lane runs by every bell, and whoever hung there to hear somebody out was 30 m away before she could press a key
      if (sp <= 5) { const h = Math.hypot(at.tx, at.tz); if (!((input.forward || 0) > 0.2 || (h < 0.5 && (input.up || 0) !== 0)) || (h >= 0.5 && (Math.sin(p.yaw) * at.tx + Math.cos(p.yaw) * at.tz) * dir < 0.5 * h)) continue; } }
    // lateral offset kept from the entry point so the ride starts where the traveller is
    const rx = at.tz * dir, rz = -at.tx * dir, rl = Math.hypot(rx, rz) || 1;
    const dx = P.x - at.x, dy = P.y - at.y, dz = P.z - at.z;
    const lim = LANE.side * r;
    let ox = (dx * rx + dz * rz) / rl, oy = dy;
    const ol = Math.hypot(ox, oy); if (ol > lim) { ox *= lim / ol; oy *= lim / ol; }
    if (s.quest && WB.quest.refuse(s, lane)) return; // [quest] 西山的树枝: she promised to fly it herself
    p.lane = { id: lane.id, t: at.u, dir, s: s0, v0: Math.max(len(p.vel), 10), age: 0, ox, oy };
    emit(s, 'lane.enter:' + lane.id);
    return;
  }
}
function exitLane(s) {
  const p = s.p, L = p.lane;
  s.laneCool[L.id] = LANE.cool; s.laneAny = 0.8;
  p.lane = null;
  p.wind = 1;
  if (!p.windOn) { p.windOn = true; emit(s, 'wind.up'); }
  emit(s, 'lane.exit');
}
/** Carry the traveller along the lane. Returns false when the ride ended this step (normal flight resumes). */
function rideLane(s, input, dt) {
  const p = s.p, L = p.lane, lane = laneById(s, L.id); // [ways] woven lanes live in s.woven
  if (!lane || input.dash || (input.forward || 0) < -0.5) { if (lane) exitLane(s); else p.lane = null; return false; }
  const g = laneGeom(lane);
  L.age += dt;
  // [ways] a lane may set its own pace (`speed`) and a slow stretch (`slow {t, w, v}`: 鹊桥 lingers at its crown)
  let cruise = lane.speed || LANE.speed;
  if (lane.slow) { const q = (L.t - lane.slow.t) / lane.slow.w; cruise += (lane.slow.v - cruise) * Math.exp(-q * q); }
  const speed = L.v0 + (cruise - L.v0) * smooth(0, 1, L.age / LANE.ease);
  L.s += L.dir * speed * dt;
  const end = L.s <= 0 || L.s >= g.total;
  laneAt(g, L.s);
  L.t = at.u;
  const tx = at.tx * L.dir, ty = at.ty * L.dir, tz = at.tz * L.dir;
  let rx = tz, rz = -tx; const rl = Math.hypot(rx, rz);
  if (rl > 1e-4) { rx /= rl; rz /= rl; } else { rx = Math.cos(p.yaw); rz = -Math.sin(p.yaw); }
  const lim = LANE.side * lane.r, k = 1 - Math.exp(-6 * dt);
  L.ox += ((input.right || 0) * lim - L.ox) * k; L.oy += ((input.up || 0) * lim - L.oy) * k;
  const ol = Math.hypot(L.ox, L.oy); if (ol > lim) { L.ox *= lim / ol; L.oy *= lim / ol; }
  const nx = at.x + rx * L.ox, ny = at.y + L.oy, nz = at.z + rz * L.ox;
  p.vel = v(tx * speed, ty * speed, tz * speed); // carried motion along the path (kept on exit)
  p.pos = v(nx, ny, nz);
  if (!input.look && !input.manualLook && !input.mouseX && Math.hypot(tx, tz) > 0.2) p.yaw += angDiff(Math.atan2(tx, tz), p.yaw) * Math.min(1, dt * 3);
  if (end) { exitLane(s); return false; }
  return true;
}


// ------------------------------------------------------------------ world edge
function edgePush(s, desired) {
  const P = s.p.pos, r = Math.hypot(P.x, P.z), r0 = W.RADIUS - EDGE.zone;
  if (r > r0) {
    const k = Math.min(1, (r - r0) / EDGE.zone), f = EDGE.push * k * k / r;
    desired.x -= P.x * f; desired.z -= P.z * f;
    if (s.barrierCool <= 0) { s.barrierCool = EDGE.cool; emit(s, 'barrier'); tell(s, T('note.barrier'), 3); }
  }
  // cloud crests: sinking fades out over the last 6 m (so the crests can be skimmed), a soft lift below 1.5 m
  const fl = W.FLOOR_Y + EDGE.floorZone;
  if (P.y < fl) {
    const k = Math.min(1, (fl - P.y) / EDGE.floorZone);
    if (desired.y < 0) desired.y *= (1 - k) * (1 - k);
    const lo = W.FLOOR_Y + 1.5;
    if (P.y < lo) desired.y = Math.max(desired.y, EDGE.floorPush * (lo - P.y));
  }
  const cl = W.CEIL_Y - EDGE.ceilZone;
  if (P.y > cl) { const k = Math.min(1, (P.y - cl) / EDGE.ceilZone); desired.y = Math.min(desired.y, 0) - EDGE.ceilPush * k * k; }
}
function edgeClamp(p) {
  const P = p.pos, r = Math.hypot(P.x, P.z);
  if (r > W.RADIUS) {
    P.x *= W.RADIUS / r; P.z *= W.RADIUS / r;
    const nx = P.x / W.RADIUS, nz = P.z / W.RADIUS, out = p.vel.x * nx + p.vel.z * nz;
    if (out > 0) { p.vel.x -= nx * out; p.vel.z -= nz * out; }
  }
  if (P.y < W.FLOOR_Y) { P.y = W.FLOOR_Y; if (p.vel.y < 0) p.vel.y = 0; }
  if (P.y > W.CEIL_Y) { P.y = W.CEIL_Y; if (p.vel.y > 0) p.vel.y = 0; }
}

// ------------------------------------------------------------------ flight: one model (explore = duel)
const desired = v(), dirV = v(), cov = {}, draftOut = { k: 0, v: 0, draft: null }, airOut = { x: 0, y: 0, z: 0, build: 1, calm: false }; // [hooks] airOut
/** Look (or focus lock), wind gear, desired velocity, integrate. */
function fly(s, input, dt) {
  const p = s.p, focus = !!input.focus, fwdIn = input.forward || 0;
  const yaw0 = p.yaw, tgt = s.focusTarget;
  const lock = focus && !!tgt && !p.lane;
  if (p.lock && !lock) p.relevel = FLY.relevelTime;
  p.lock = lock;
  let tx = 0, tz = 1;
  if (lock) {
    const dx = tgt.x - p.pos.x, dy = tgt.y - p.pos.y, dz = tgt.z - p.pos.z, h = Math.hypot(dx, dz);
    const k = 1 - Math.exp(-FLY.lockRate * dt);
    if (h > 0.5) { p.yaw += angDiff(Math.atan2(dx, dz), p.yaw) * k; tx = dx / h; tz = dz / h; } else { tx = Math.sin(p.yaw); tz = Math.cos(p.yaw); }
    p.pitch += (clamp(Math.atan2(dy, Math.max(h, 1)), FLY.pitchMin, FLY.pitchMax) - p.pitch) * k;
  }
  p.yaw += (input.look || 0) * dt * FLY.look + (input.mouseX || 0) * FLY.mouse;
  p.pitch = clamp(p.pitch + (input.lookUp || 0) * dt * FLY.lookUp - (input.mouseY || 0) * FLY.mouseY, FLY.pitchMin, FLY.pitchMax);
  // [play] level out: after a lock ends, and while turning on the keys at wind speed, with no vertical input of any kind
  if (!lock && !input.lookUp && !input.mouseY && !input.up && !input.manualLook) {
    let k = p.relevel > 0 ? FLY.relevelRate : 0;
    if (p.windOn && Math.abs(input.look || 0) > 0.1) k = Math.max(k, FLY.turnLevel);
    if (k) p.pitch -= p.pitch * Math.min(1, k * dt);
  } else if (input.lookUp || input.mouseY) p.relevel = 0;
  p.relevel = Math.max(0, p.relevel - dt);
  p.yawRate = dt > 0 ? Math.abs(angDiff(p.yaw, yaw0)) / dt : 0;
  // movement frame: the look frame, or (locked) the keeper-facing frame where strafe = orbit
  let fx, fy, fz, rx, rz;
  if (lock) { fx = tx; fy = 0; fz = tz; rx = tz; rz = -tx; }
  else { const cp = Math.cos(p.pitch); fx = Math.sin(p.yaw) * cp; fy = Math.sin(p.pitch); fz = Math.cos(p.yaw) * cp; rx = Math.cos(p.yaw); rz = -Math.sin(p.yaw); }
  const ri = input.right || 0, up = (input.up || 0) * 0.8;
  dirV.x = fx * fwdIn + rx * ri; dirV.y = fy * fwdIn + up; dirV.z = fz * fwdIn + rz * ri;
  const dl = len(dirV);
  if (dl > 0.05 && p.dashLeft <= 0) { p.lastDir.x = dirV.x / dl; p.lastDir.y = dirV.y / dl; p.lastDir.z = dirV.z / dl; }
  // [ways] updraft: inside a column she is lifted, and the rising air feeds the wind instead of bleeding it
  const dr = p.lane ? null : W.draftAt(p.pos.x, p.pos.y, p.pos.z, draftOut).draft, lift = dr ? draftOut.k : 0;
  if (dr && p.draft !== dr.id) emit(s, 'draft:' + dr.id);
  p.draft = dr ? dr.id : null; p.lift = lift;
  // 乘风: gain while pressing on, hold through gentle turns, bleed in sharp ones, drop on brake / focus
  const air = !p.lane && WB.duel && WB.duel.airAt ? WB.duel.airAt(s, p.pos.x, p.pos.y, p.pos.z, airOut) : null; // [hooks] a keeper's air: push, build factor, calm
  if (!p.lane) {
    const inDraft = lift >= WAY.draftHold, build = (air ? air.build : 1) * (s.arts ? s.arts.mods.wind : 1); // [arts] 薄翼
    if (focus || (air && air.calm) || (!inDraft && (fwdIn < 0.5 || p.speed < FLY.windMinSpeed * 0.8))) p.wind -= dt / FLY.windBreak;
    else if (inDraft) p.wind += dt / FLY.windUp * WAY.draftFeed * lift * build;
    else if (fwdIn >= 0.9 && p.speed >= FLY.windMinSpeed) p.wind += dt / FLY.windUp * (1 + (FLY.lowGain - 1) * p.low) * build;
    if (p.yawRate > FLY.bleedYaw) p.wind -= (p.yawRate - FLY.bleedYaw) * FLY.bleedK * dt;
    p.wind = clamp(p.wind, 0, 1);
  }
  windGear(s);
  const dashNow = input.dash && p.dash === 0;
  let riding = false;
  if (p.lane) riding = rideLane(s, input, dt);
  if (!riding && dashNow) {
    p.dash = FLY.dashCool; p.dashLeft = FLY.dashTime; p.inv = Math.max(p.inv, FLY.dashInv);
    if (WB.beat) WB.beat.dash(s, FLY); // [beat] on the beat: i-frames ×1.6, no cooldown (once per bar)
    if (dl < 0.05) { p.lastDir.x = fx; p.lastDir.y = fy; p.lastDir.z = fz; }
    pushFx(s, p.pos, 3.8, '#a4d5ff', 0.35); emit(s, 'dash');
  }
  if (riding) return;
  const speed = p.dashLeft > 0 ? FLY.dash : focus ? FLY.focus : FLY.base + p.wind * (FLY.wind + FLY.low * p.low);
  if (p.dashLeft > 0) { desired.x = p.lastDir.x * speed; desired.y = p.lastDir.y * speed; desired.z = p.lastDir.z * speed; }
  else { const k = speed / Math.max(1, dl); desired.x = dirV.x * k; desired.y = dirV.y * k; desired.z = dirV.z * k; }
  // [play] 凝 talk: with no movement input she glides to a conversational hover (4.5 m from a face, 3 m from a note)
  if (lock && s.phase !== 'fight' && s.talk && dl < 0.05 && p.dashLeft <= 0) {
    const ax = tgt.x - p.pos.x, ay = tgt.y - FACE - p.pos.y, az = tgt.z - p.pos.z, ad = Math.hypot(ax, ay, az) || 1;
    const sp = clamp((ad - (s.talk.npc ? 4.5 : 3)) * 1.2, -3, 7);
    desired.x = ax / ad * sp; desired.y = ay / ad * sp; desired.z = az / ad * sp;
  }
  if (lift > 0) desired.y += draftOut.v; // [ways] the column's lift adds to whatever she asks for
  if (air) { desired.x += air.x; desired.y += air.y; desired.z += air.z; } // [hooks] the keeper's air carries her (with the wind fast, against it slow)
  edgePush(s, desired);
  const a = Math.min(1, dt * (p.dashLeft > 0 ? FLY.easeDash : focus ? FLY.easeFocus : FLY.ease)); // [feel]
  p.vel.x += (desired.x - p.vel.x) * a; p.vel.y += (desired.y - p.vel.y) * a; p.vel.z += (desired.z - p.vel.z) * a;
  p.pos.x += p.vel.x * dt; p.pos.y += p.vel.y * dt; p.pos.z += p.vel.z * dt;
}
/** windOn with hysteresis (on ≥ 0.6, off < 0.45). */
function windGear(s) {
  const p = s.p;
  if (!p.windOn && p.wind >= FLY.windOn) { p.windOn = true; emit(s, 'wind.up'); }
  else if (p.windOn && p.wind < FLY.windOff && !p.lane) { p.windOn = false; emit(s, 'wind.down'); }
}
/** Graze wind: called by the duel for every graze / plough. */
function graze(s) {
  const p = s.p;
  p.graze++; p.wind = Math.min(1, p.wind + FLY.grazeWind);
  if (p.graze % 12 === 0) p.charge = Math.min(3, p.charge + 1);
  if (s.grazeCool <= 0) { s.grazeCool = 0.12; emit(s, 'graze'); }
}
/** Height above terrain top / pool water / cloud crest → p.low (ground effect, 贴地生风). */
function groundEffect(s, dt) {
  const p = s.p, P = p.pos;
  let g = W.FLOOR_Y;
  const sf = W.surface(P.x, P.z, P.y + 0.5);
  if (sf) {
    let gy = sf.y;
    if (sf.island && P.y - gy < 8) { W.cover(sf.island, P.x, P.z, cov); if (cov.water > 0.3 && cov.waterY > gy && cov.waterY < P.y + 0.5) gy = cov.waterY; }
    if (gy > g) g = gy;
  }
  p.ground = g;
  const h = P.y - g;
  const target = p.speed >= FLY.windMinSpeed && !p.lane ? clamp((FLY.lowH - h) / (FLY.lowH - FLY.lowFull), 0, 1) : 0;
  p.low += (target - p.low) * Math.min(1, dt * 10);
}

// ------------------------------------------------------------------ wake + loop (风环)
function wakeStep(s) {
  const p = s.p, w = s.wake, N = WAKE.N, P = p.pos;
  if (!p.windOn || p.lane) { w.n = 0; return; }
  while (w.n > 0) { const o = (w.head - w.n + 1 + N) % N; if (s.clock - w.t[o] > WAKE.life + (s.arts ? s.arts.mods.wake : 0)) w.n--; else break; }
  if (w.n > 0) { const h = w.head; if (Math.hypot(P.x - w.x[h], P.y - w.y[h], P.z - w.z[h]) < WAKE.step) return; }
  w.head = (w.head + 1) % N; const h = w.head;
  w.x[h] = P.x; w.y[h] = P.y; w.z[h] = P.z; w.t[h] = s.clock;
  if (w.n < N) w.n++;
  if (w.n >= 8) tryClose(s);
}
function tryClose(s) {
  const w = s.wake, N = WAKE.N, X = w.x, Y = w.y, Z = w.z, h = w.head;
  const hx = X[h], hy = Y[h], hz = Z[h], r2 = WAKE.rXZ * WAKE.rXZ;
  let per = 0; const pMax = WAKE.pMax + (s.arts ? s.arts.mods.loop : 0); // [arts] 长尾
  for (let i = 1; i < w.n; i++) {
    const k = (h - i + N) % N, kn = (k + 1) % N;
    per += Math.hypot(X[kn] - X[k], Z[kn] - Z[k]);
    if (per > pMax) return;
    if (s.clock - w.t[k] < WAKE.minAge) continue;
    const dx = X[k] - hx, dz = Z[k] - hz;
    if (dx * dx + dz * dz > r2 || Math.abs(Y[k] - hy) > WAKE.rY) continue;
    const P = per + Math.sqrt(dx * dx + dz * dz);
    if (P < WAKE.pMin || P > pMax) continue;
    let area = 0;
    for (let j = 0; j <= i; j++) { const a = (h - j + N) % N, b = (h - (j + 1) % (i + 1) + N) % N; area += X[a] * Z[b] - X[b] * Z[a]; }
    area = Math.abs(area) / 2;
    if (area >= P * P / WAKE.areaK) { closeLoop(s, i, P, area); return; }
  }
}
function closeLoop(s, n1, per, area) {
  const w = s.wake, N = WAKE.N, h = w.head, n = n1 + 1;
  const poly = new Float32Array(n * 2);
  let y0 = Infinity, y1 = -Infinity, cx = 0, cy = 0, cz = 0;
  for (let j = 0; j < n; j++) {
    const k = (h - j + N) % N;
    poly[j * 2] = w.x[k]; poly[j * 2 + 1] = w.z[k];
    y0 = Math.min(y0, w.y[k]); y1 = Math.max(y1, w.y[k]); cx += w.x[k]; cy += w.y[k]; cz += w.z[k];
  }
  const loop = { t: s.clock, poly, n, y0: y0 - WAKE.pad, y1: y1 + WAKE.pad, cx: cx / n, cy: cy / n, cz: cz / n,
    r: Math.sqrt(area / Math.PI), perimeter: per, area, count: 0, bound: false };
  if (s.phase === 'fight' && WB.duel && WB.duel.onLoop) WB.duel.onLoop(s, loop);
  if (WB.verbs) WB.verbs.onLoop(s, loop);
  s.loops.push(loop);
  w.n = 1; // the wake restarts at the head
  emit(s, 'loop:' + loop.count);
  if (loop.bound) emit(s, 'bind');
}
/** Point in the loop's XZ polygon (even-odd). */
function inPoly(loop, x, z) {
  const P = loop.poly, n = loop.n;
  let c = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = P[i * 2], zi = P[i * 2 + 1], xj = P[j * 2], zj = P[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const inLoop = (loop, x, y, z) => y >= loop.y0 && y <= loop.y1 && inPoly(loop, x, z);

// ------------------------------------------------------------------ bells + bell waves (铃波)
function ringWave(s, b) {
  s.bellCool[b.id] = BELL.cool;
  const onb = WB.beat && s.phase === 'fight' && WB.beat.onBeat(s, false); // [beat] re-ringing on the beat: wave range ×1.3
  if (onb) { WB.beat.act(s, 1); emit(s, 'onbeat:bell'); }
  s.rings.push({ bell: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, age: 0, r: 0, r0: 0, max: BELL.waveR * (onb ? WB.beat.BEAT.bellMul : 1) });
  pushFx(s, b.pos, 9, '#94ffe9', 1);
}
function bellStep(s, dt) {
  const p = s.p;
  for (const id in s.bellCool) if ((s.bellCool[id] -= dt) <= 0) delete s.bellCool[id];
  let nr = 0;
  for (let i = 0; i < s.rings.length; i++) {
    const R = s.rings[i]; R.r0 = R.r; R.r += BELL.wave * dt; R.age += dt;
    if (R.r0 < R.max) s.rings[nr++] = R;
  }
  s.rings.length = nr;
  for (const l of bells) {
    const dx = p.pos.x - l.pos.x, dy = p.pos.y - l.pos.y, dz = p.pos.z - l.pos.z;
    if (dx * dx + dy * dy + dz * dz >= BELL.r * BELL.r) continue;
    if (!s.visited.has(l.id)) {
      s.visited.add(l.id); p.charge = Math.min(3, p.charge + 1);
      if (s.phase !== 'fight') p.hp = Math.min(profiles[s.mode].hp, p.hp + 1);
      tell(s, T('note.bell', l.name), 4);
      ringWave(s, l); emit(s, 'bell:' + l.id);
    } else if (p.speed >= BELL.speed && !(s.bellCool[l.id] > 0)) {
      ringWave(s, l); emit(s, 'bell.ring:' + l.id);
      if (WB.verbs) WB.verbs.onWave(s, l.id);
    }
  }
}

// ------------------------------------------------------------------ [sky] the day: free-running, or eased to a held hour
/** Held hour: the settings lock, else the duel's own sky (`s.duel.time`, a day fraction), else null (free). */
function heldTime(s) {
  if (s.timeLock && TIME_LOCK[s.timeLock] !== undefined) return TIME_LOCK[s.timeLock];
  if (typeof s.timeLock === 'number' && Number.isFinite(s.timeLock)) return ((s.timeLock % 1) + 1) % 1;
  const d = s.duel;
  if (!d) return null;
  let t = d.time;
  if (typeof t !== 'number') { const K = WB.duel && WB.duel.keepers && WB.duel.keepers[d.id]; t = K && K.time; } // keeper spec `time`
  return typeof t === 'number' && Number.isFinite(t) ? ((t % 1) + 1) % 1 : null;
}
function advanceTime(s, dt) {
  const h = heldTime(s);
  if (h === null) { s.time = (s.time + dt / DAY) % 1; return; }
  let d = (((h - s.time) % 1) + 1) % 1;             // the day runs forward to the held hour …
  if (d > 1 - 0.06) d -= 1;                          // … unless it is just behind it
  const m = dt * Math.max(0.012, Math.min(TIME_EASE, Math.abs(d) * 0.9));
  s.time = (((s.time + (Math.abs(d) <= m ? d : Math.sign(d) * m)) % 1) + 1) % 1;
}

// ------------------------------------------------------------------ [ways] gates that wait, ways that open, lanes you weave, discovery, the barrier
/** A gate can start a duel only when its keeper has a `WB.duel.define`; until then she waits there and talks (凝). */
const gateReady = (g) => !!(g && WB.duel && WB.duel.keepers && WB.duel.keepers[g.boss]);
const barrierTarget = (s) => Math.min(1, s.visited.size / W.BELLS_TOTAL);
const WAYS = { magpie: { flag: 'way.magpie', ev: 'bridge:magpie', lit: 'lit:way.magpie', note: 'way.magpie' },
  moonstair: { flag: 'way.moonstair', ev: 'moonstair', lit: 'lit:way.moonstair', note: 'way.moonstair' } };
let regionBells = null;
function bellsOf(region) {
  if (!regionBells || regionBells.n !== W.bells.length) { regionBells = { n: W.bells.length }; for (const b of W.bells) (regionBells[b.region] || (regionBells[b.region] = [])).push(b.id); }
  return regionBells[region] || NOBELLS;
}
const NOBELLS = [];
const allRung = (s, region) => { const L = bellsOf(region); if (!L.length) return false; for (let i = 0; i < L.length; i++) if (!s.visited.has(L[i])) return false; return true; };
/** Open a way (鹊桥 'magpie' · 月阶 'moonstair'): flag `way.<id>` in s.lit (saved), its event, a line. Also a debug hook. */
function openWay(s, id) {
  const w = WAYS[id]; if (!w || !s.lit || s.lit.has(w.flag)) return false;
  s.lit.add(w.flag); emit(s, w.lit); emit(s, w.ev); tell(s, T(w.note), 7);
  return true;
}
/** Record a first discovery: s.seen gets '<kind>:<id>' (kind ∈ place note creature keeper) + event `discover:<kind>:<id>`. */
function discover(s, kind, id) {
  const k = kind + ':' + id;
  if (s.seen.has(k)) return false;
  s.seen.add(k); emit(s, 'discover:' + k); return true;
}
function restoreWays(s, d) {
  if (Array.isArray(d.seen)) for (let i = 0; i < d.seen.length && i < 4096; i++) { const k = d.seen[i]; if (typeof k === 'string' && k.length < 120 && /^(place|note|creature|keeper):./.test(k)) s.seen.add(k); }
  s.weaveSeq = Math.max(0, Math.floor(num(d.weaveSeq, 0)));
  if (Array.isArray(d.woven)) for (const o of d.woven.slice(-64)) {
    if (!o || !W.get('bell', o.a) || !W.get('bell', o.b) || !Array.isArray(o.pts) || o.pts.length < 2 || o.pts.length > 256) continue;
    const pts = []; let ok = true;
    for (const q of o.pts) { if (!Array.isArray(q) || q.length !== 3 || !q.every(Number.isFinite)) { ok = false; break; } pts.push(v(q[0], q[1], q[2])); }
    if (ok) s.woven.push(wovenLane(s, o.a, o.b, pts));
  }
  if (s.woven.length > WAY.weaveMax) s.woven.splice(0, s.woven.length - WAY.weaveMax); // the last 8 sound ones
}
function wovenLane(s, a, b, pts) { return { id: 'weave.' + (++s.weaveSeq), kind: 'woven', a, b, pts, r: 8 }; }
const laneById = (s, id) => { const l = W.get('lane', id); if (l) return l; for (let i = 0; i < s.woven.length; i++) if (s.woven[i].id === id) return s.woven[i]; return null; };

// 织风: from one rung bell to another without losing the wind, the flown path becomes a lane (≥ 150 m, ≤ 8, oldest replaced)
function weaveStep(s) {
  const p = s.p, w = s.weave, P = p.pos;
  if (s.visited.size < WAY.weaveAt || !p.windOn || p.lane || s.phase === 'fight') { w.from = null; return; }
  // at a rung bell: finish the ride that started at another one, then start a new ride here
  const R2 = WAY.weaveR * WAY.weaveR;
  for (let i = 0; i < bells.length; i++) {
    const b = bells[i]; if (!s.visited.has(b.id)) continue;
    const dx = P.x - b.pos.x, dy = P.y - b.pos.y, dz = P.z - b.pos.z; if (dx * dx + dy * dy + dz * dz >= R2) continue;
    if (w.from === b.id) return;
    if (w.from && w.len >= WAY.weaveMin) weave(s, W.get('bell', w.from), b);
    w.from = b.id; w.n = 1; w.len = 0; w.x[0] = b.pos.x; w.y[0] = b.pos.y; w.z[0] = b.pos.z;
    return;
  }
  if (!w.from) return;
  const k = w.n - 1, d = Math.hypot(P.x - w.x[k], P.y - w.y[k], P.z - w.z[k]);
  if (d < WAY.weaveStep) return;
  if (w.n >= WAY.weaveN) { w.from = null; return; }   // too long a ride: it frays
  w.x[w.n] = P.x; w.y[w.n] = P.y; w.z[w.n] = P.z; w.n++; w.len += d;
}
/** Resample the ride every weaveSpace m, relax it (ends fixed), keep it ≥ 3 m clear of rock; else a rougher version; else nothing. */
function weave(s, A, B) {
  const w = s.weave;
  for (const [space, passes] of [[WAY.weaveSpace, 3], [WAY.weaveSpace * 0.6, 1], [WAY.weaveStep, 0]]) {
    const pts = [v(A.pos.x, A.pos.y, A.pos.z)];
    let acc = 0;
    for (let i = 1; i < w.n; i++) { acc += Math.hypot(w.x[i] - w.x[i - 1], w.y[i] - w.y[i - 1], w.z[i] - w.z[i - 1]); if (acc >= space) { pts.push(v(w.x[i], w.y[i], w.z[i])); acc = 0; } }
    if (acc < space * 0.5 && pts.length > 1) pts.pop();
    pts.push(v(B.pos.x, B.pos.y, B.pos.z));
    for (let it = 0; it < passes; it++) for (let i = 1; i < pts.length - 1; i++) { const a = pts[i - 1], b = pts[i + 1], q = pts[i]; q.x = (a.x + 2 * q.x + b.x) / 4; q.y = (a.y + 2 * q.y + b.y) / 4; q.z = (a.z + 2 * q.z + b.z) / 4; }
    const lane = wovenLane(s, A.id, B.id, pts), o = {};
    W.lanePoint(lane, 0, o);
    let clear = true;
    for (let i = 1, n = Math.ceil(lane.length / 4); i < n && clear; i++) { W.lanePoint(lane, i / n, o); if (W.inside(o.x, o.y, o.z, 3)) clear = false; }
    if (!clear) { s.weaveSeq--; continue; }
    for (let i = s.woven.length - 1; i >= 0; i--) { const l = s.woven[i]; if ((l.a === A.id && l.b === B.id) || (l.a === B.id && l.b === A.id)) s.woven.splice(i, 1); }
    while (s.woven.length >= WAY.weaveMax) s.woven.shift();
    s.woven.push(lane);
    W.setLanes('woven', s.woven);
    emit(s, 'weave:' + A.id + ':' + B.id);
    if (!s.lit || !s.lit.has('weave.first')) { if (s.lit) s.lit.add('weave.first'); tell(s, T('way.weave'), 6); }
    return lane;
  }
  return null;
}
function waysStep(s, dt) {
  const p = s.p, P = p.pos;
  // the barrier answers the bells
  s.barrier += (barrierTarget(s) - s.barrier) * Math.min(1, dt * WAY.barrierRate);
  // ways open as the bells ring (checked when the count changes)
  const n = s.visited.size;
  if (n !== s.wayN) {
    if (s.wayN >= 0 && n >= WAY.weaveAt && s.wayN < WAY.weaveAt && s.lit && !s.lit.has('weave.open')) { s.lit.add('weave.open'); emit(s, 'weave.open'); tell(s, T('way.weave.open'), 7); }
    s.wayN = n;
    if (s.lit && !s.lit.has(WAYS.magpie.flag) && allRung(s, 'wisteria') && allRung(s, 'terraces')) openWay(s, 'magpie');
    if (s.lit && !s.lit.has(WAYS.moonstair.flag) && W.bells.length >= W.BELLS_TOTAL && n >= W.bells.length) {
      let all = true; for (let i = 0; i < bells.length; i++) if (!s.visited.has(bells[i].id)) { all = false; break; }
      if (all) openWay(s, 'moonstair');
    }
  }
  // 广寒: arriving
  const Mo = W.MOON;
  if (s.lit && !s.lit.has('moon.arrived') && P.y > Mo.y - 40 && Math.hypot(P.x - Mo.x, P.z - Mo.z) < Mo.r + WAY.moonPad) {
    s.lit.add('moon.arrived'); emit(s, 'arrive:moon'); discover(s, 'place', 'moon'); tell(s, T('way.moon'), 8);
  }
  // discovery: named places under her, notes found by any means
  const isl = W.namedIsland(P.x, P.z);
  if (isl !== s.placeIsl) { s.placeIsl = isl; if (isl) discover(s, 'place', isl.id); }
  if (s.found.size !== s.foundN) { s.foundN = s.found.size; for (const id of s.found) discover(s, 'note', id); }
  weaveStep(s);
}

/** [orch] 8: a fight has its own air. Keepers keep to A.y + 4 … 70; a dive far below them lost the keeper from the picture (后羿: 70 % of a
    movement). From 8 m below the arena an updraft takes the fall out of her, by 30 m it carries her; the same, softer, 88 m above. */
const AIR = { lo: -8, hi: 88, soft: 22, v: 26 };
function airOfArena(p, A) {
  const y = p.pos.y - A.y, d = y < AIR.lo ? AIR.lo - y : y > AIR.hi ? y - AIR.hi : 0;
  if (d <= 0) return;
  const most = AIR.v * (1 - d / AIR.soft);   // the fastest she may still go away from the arena; below 0 she is carried back
  if (y < AIR.lo) p.vel.y = Math.max(p.vel.y, -Math.max(-AIR.v, most)); else p.vel.y = Math.min(p.vel.y, Math.max(-AIR.v, most));
}
// ------------------------------------------------------------------ step
const hit = {}, FIRST = { lesson: true }; // [score] a duel met at its gate: 弦月's first one opens with call and answer
function step(s, input = {}, dt = 1 / 60) {
  if (s.frozen) return;
  dt = clamp(dt, 0, 0.05);
  const p = s.p;
  s.clock += dt; advanceTime(s, dt); s.noteTime = Math.max(0, s.noteTime - dt);
  if (WB.beat) WB.beat.step(s, input, dt); // [beat] song time, beat:/bar:, the strike judge
  p.inv = Math.max(0, p.inv - dt); p.dash = Math.max(0, p.dash - dt); p.dashLeft = Math.max(0, p.dashLeft - dt);
  s.barrierCool = Math.max(0, s.barrierCool - dt); s.laneAny = Math.max(0, s.laneAny - dt); s.grazeCool = Math.max(0, s.grazeCool - dt); s.ploughCool = Math.max(0, s.ploughCool - dt);
  for (const id in s.laneCool) if ((s.laneCool[id] -= dt) <= 0) delete s.laneCool[id];
  if (s.phase !== 'fight') s.focusTarget = null;
  if (WB.verbs) WB.verbs.pre(s, input, dt); // 凝: a person or a note ahead becomes the focus target
  const ox = p.pos.x, oy = p.pos.y, oz = p.pos.z;   // [west] for the sweep against built solids
  fly(s, input, dt);
  if (s.phase === 'fight' && s.gate && !p.lane) airOfArena(p, s.gate.arena); // [orch] 8
  // ---- world limits and solid ground (slide: drop the velocity component into the surface)
  edgeClamp(p);
  if (W.solidSweep) { const t = W.solidSweep(ox, oy, oz, p.pos.x, p.pos.y, p.pos.z, 1.0); if (t <= 1) { const k = Math.max(0, t - 0.002); p.pos.x = ox + (p.pos.x - ox) * k; p.pos.y = oy + (p.pos.y - oy) * k; p.pos.z = oz + (p.pos.z - oz) * k; } }   // [west] never tunnel through a wall
  W.resolve(p.pos, 1.0, hit);
  p.floor = !!hit.floor;
  if (hit.hit) {
    p.pos.x = hit.x; p.pos.y = hit.y; p.pos.z = hit.z;
    const vn = p.vel.x * hit.nx + p.vel.y * hit.ny + p.vel.z * hit.nz;
    if (vn < 0) { p.vel.x -= hit.nx * vn; p.vel.y -= hit.ny * vn; p.vel.z -= hit.nz * vn; if (s.quest) s.quest.bump = Math.max(s.quest.bump, -vn); } // [quest] bump: a knock for what she carries
    if (hit.solid && vn < -14 && !p.lane) { p.wind = Math.max(0, p.wind - 0.5); windGear(s); }   // [west] a hard bump on a wall or roof costs the wind
  }
  if (WB.slip) WB.slip.step(s, ox, oy, oz, dt); // [orch] 8s: round posts, lanterns, shrines, parasols, trunks; over or under the beams of a gate
  p.speed = len(p.vel);
  groundEffect(s, dt);
  if (!p.lane && !(s.duel && s.duel.enc && s.duel.enc.on)) tryEnterLane(s, input); // [play] the encore's ribbon is her lane: no wind lane catches her while it runs
  // ---- effects (in place), loops kept for drawing
  let ne = 0;
  for (let i = 0; i < s.effects.length; i++) { const e = s.effects[i]; if ((e.life -= dt) > 0) s.effects[ne++] = e; }
  s.effects.length = ne;
  { const U = s.pulses; let nu = 0; for (let i = 0; i < U.length; i++) { const u = U[i]; if ((u.age += dt) < u.max) U[nu++] = u; } U.length = nu; }
  let nl = 0;
  for (let i = 0; i < s.loops.length; i++) { const l = s.loops[i]; if (s.clock - l.t < WAKE.keep) s.loops[nl++] = l; }
  s.loops.length = nl;
  wakeStep(s);
  bellStep(s, dt);
  // ---- discovery
  for (const r of W.regions) {
    if (!s.seen.has(r.id) && Math.hypot(p.pos.x - r.x, p.pos.z - r.z) < r.r) { s.seen.add(r.id); emit(s, 'region:' + r.id); emit(s, 'discover:region:' + r.id); } // [ways] discover:
  }
  for (const n of W.notes) {
    if (!s.found.has(n.id) && range(p.pos, n.pos) < 6) { s.found.add(n.id); tell(s, n.text, 8); emit(s, 'note:' + n.id); }
  }
  s.way = W.placeName(p.pos.x, p.pos.z) || T('place.open');
  if (WB.verbs) WB.verbs.step(s, input, dt); // 掠 rows · wisps · 径 courses · lessons
  if (s.arts) WB.arts.world(s, input, dt); // [arts] the worn fold out in the world, the paper swallow
  waysStep(s, dt); // [ways] barrier, ways opening, 广寒, discovery, 织风
  if (s.touch) WB.touch.step(s, input, dt); // [touch] lamps, crowns, ground, gates, the strike, sitting: before the animals, who read her calm
  if (WB.life) WB.life.step(s, dt); // [life] creatures: spawn by habitat near her, answer her, first sights
  // ---- gates and the duel
  if (s.phase === 'explore') {
    let wait = null;
    for (const g of W.gates) {
      if (s.won.has(g.id)) continue;
      if (flat(p.pos, g.arena) < g.trigger && Math.abs(p.pos.y - g.arena.y) < 90 && !(p.pos.y < g.floor)) { // [quest] g.floor (quest.js): below it she stands before the keeper and may talk first; the duel begins when she flies up
        if (p.lane || s.course) break; // [ways] riding a lane or threading a 风径 through an arena starts nothing
        if (gateReady(g)) { WB.duel.startDuel(s, g, FIRST); if (s.phase === 'fight') discover(s, 'keeper', g.boss); break; }
        wait = g.id; // [ways] her keeper has no duel yet: she waits at the gate; 凝 talks to her
        if (s.gateWait !== g.id) emit(s, 'gate.wait:' + g.id);
        break;
      }
    }
    s.gateWait = wait;
  } else if (s.phase === 'win') {
    s.winTime += dt;
    const g = s.wonGate && W.get('gate', s.wonGate);
    if (s.winTime > 5 || !g || flat(p.pos, g.arena) > g.leash) { s.phase = 'explore'; s.boss = null; s.gate = null; s.duel = null; s.wonGate = null; s.focusTarget = null; s.score = null; }
  }
  if (s.phase === 'fight') WB.duel.step(s, input, dt);
  if (s.quest) WB.quest.step(s, input, dt); // [quest] last: it reads what this step did
}

WB.sim = { DAY, TIME_LOCK, heldTime, POPN, bells, profiles, create, step, // [sky] DAY TIME_LOCK heldTime
   serialize, laneLive, lanesLive, lanePoint, FLY, LANE, EDGE, WAKE, BELL, inLoop, inPoly,
  WAY, gateReady, openWay, discover, // [ways]
  _: { emit, tell, pushFx, profiles, bells, graze, keepGrade, keepRecord, windGear, GRADE, fly } }; // [beat] keepRecord · [play] fly: the encore's ghost rider flies the game's own model
root.WindSim = WB.sim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
