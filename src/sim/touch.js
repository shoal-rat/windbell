/* WB.touch — the world answers the traveller (round 8r, owner touch). Pure and deterministic: no DOM, no Math.random, no Date.
   THE WORLD IS AN INSTRUMENT OF PAPER: what she brushes, strikes, treads on, sits by and leaves behind answers, and the answer is a note of
   the music that plays. No key of its own: flying, the strike (拍), standing still, "down" held on the ground. Nothing here gives points,
   blocks, slows or grabs her. Silent in duels, lanes, wind courses, encores and talks.
   API: init(s) · step(s, inp, dt) · save(s) · restore(s, d) · index() · friend(s, kind) · trustOf(s) · busy(s) · debug. docs/api/touch.md
   s.touch = {
     lamps  Float32Array 8 × 8: x y z (rest centre) · clock · dx dz (the way it swings) · strength · kind (0 hangs · 1 stone · 2 floats · 3 ice); nl = how many ever
     run {n, t, sgn, deg}  a row of lamps being played · street {n, t, x, y, z, g} the whole street answered
     clap {n, t, x, y, z, on (0 · 1 准 · 2 妙), r}  a ring runs out from her strike (CLAP m/s)
     crown {n, t, x, y, z, kind, r, h, dx, dz, v, snow}  the last tree she brushed · gate {n, t, i, dx, dz}  the last gate she flew through
     bloom {n, t, x, y, z, kind}  the last flower that sounded · floor {kind, h, y, on}  what is under her · pass {on, t, k 0..1, kind}  a low pass · land {n, t, x, y, z, kind, v} · walk {on, ph}
     prints Float32Array 64 × 6: x y z yaw kind (0 snow · 1 sand · 2 wet) clock; np = how many ever
     trust 0..1  how much the animals trust her now · hat {fly, glow 0..1}  a butterfly is on her hat, fireflies are round her · rest {on, k 0..1, t, x, y, z, yaw, seat (index in seats(), -1 none)}  she sits
     left [{k, x, y, z, yaw, w, t, n …}]  the small things she folded and left (≤ 24, saved) · friends, told, seats: Set (saved) } */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const M = WB.math, W = WB.world, S = WB.sim, T = WB.text.t;
const { clamp, smooth } = M, { emit, tell } = S._;

// ------------------------------------------------------------------ numbers
const K = {
  lampR: 1.6, stoneR: 2.4, iceR: 2.3, lampV: 4, lampAgain: 1.5, lampGap: 1.2, streetN: 8, streetCool: 7, link: 9.5,
  clapR: 14, clapOn: 22, clapMash: 7, clapV: 34, clapGap: 0.12,
  tile: 8, tiles: 420, crownV: 5, crownAgain: 3, crownGap: 0.16, caneGap: 0.07, crownTop: 30,
  flowerR: 1.7, flowerH: 3.1, flowerGap: 0.26, flowerN: 6, flowerRest: 6,
  floorH: 3.4, passV: 15, passGap: 0.75, passOn: 2.5, stride: 1.1, landV: 5, printGap: 1.25, printLife: 40, wet: 7,
  trustT: 12, trustSit: 8, trustH: 7, slow: 3.2, amble: 10, fast: 15, near: 30,
  hold: 0.45, day: 90, ease: 3, foldAt: 4, rise: 0.55, left: 24, leftR: 7, leftAway: 16, leftApart: 3 };
const NL = 8, LS = 8, NP = 64, PS = 6;

// ------------------------------------------------------------------ events (every one of them; the names are read by tests/sfx.test.cjs)
const num = (n, f) => { const a = []; for (let i = 0; i < n; i++) a.push(f(i)); return a; };
const EV = ['touch.lamp:', 'touch.ice:', 'touch.stone:', 'touch.street:', 'touch.clap:', 'touch.glow:', 'touch.tree:', 'touch.gate:', 'touch.pass:', 'touch.land:', 'touch.step:',
  'touch.sit', 'touch.rise', 'touch.fold:', 'touch.left:', 'touch.moved:', 'friend:', 'seat:', 'touch.flower:'];
const E = { lamp: num(13, (i) => EV[0] + i), ice: num(13, (i) => EV[1] + i), stone: num(13, (i) => EV[2] + i), clap: num(3, (i) => EV[4] + i), glow: num(9, (i) => EV[5] + i), gate: num(13, (i) => EV[7] + i), flower: num(13, (i) => EV[18] + i) };
const tagged = (base) => { const C = Object.create(null); return (k) => C[k] || (C[k] = base + k); };
const evTree = tagged(EV[6]), evPass = tagged(EV[8]), evLand = tagged(EV[9]), evStep = tagged(EV[10]);

// ------------------------------------------------------------------ the things that hang and stand in the world, once per page
const CELL = 16, key = (i, j) => (i + 4096) * 8192 + (j + 4096);
const SETS = [[0, 0, 1], [1, 0, 1], [0, 2, 0], [3, 0, 3], [0, 5, 0], [4, 0, 4], [0, 1, 5]]; // props-west.js: the forms of the lanterns on a line
let IX = null;
function build() {
  const X = [], Y = [], Z = [], KD = [], G = [], gates = [];
  const add = (x, y, z, k) => { X.push(x); Y.push(y); Z.push(z); KD.push(k); };
  for (const isl of W.islands) {
    const from = X.length;
    for (const p of W.props(isl)) {
      const s = p.s || 1, c = Math.cos(p.rot || 0), n = Math.sin(p.rot || 0), loc = (lx, ly, lz, k) => add(p.x + s * (c * lx + n * lz), p.y + s * ly, p.z + s * (-n * lx + c * lz), k);
      switch (p.kind) {
        case 'westlstring': {
          const b = p.to, L = Math.hypot(b.x - p.x, b.z - p.z), sag = 0.08 * L + 0.2, m = Math.max(2, Math.floor(L / 1.5)), F = SETS[(((p.seed | 0) % 7) + 7) % 7];
          for (let i = 1; i <= m; i++) { const t = i / (m + 1), f = F[i % 3], hh = f === 1 ? 0.62 : f === 3 ? 0.5 : 0.46; add(p.x + (b.x - p.x) * t, p.y + (b.y - p.y) * t - sag * 4 * t * (1 - t) - 0.14 - hh / 2, p.z + (b.z - p.z) * t, 0); }
          break;
        }
        case 'paperlantern': {
          if (!p.to) { add(p.x, p.y, p.z, 0); break; }
          const b = p.to, L = Math.hypot(b.x - p.x, b.z - p.z), sag = 0.05 * L + 0.2, m = Math.max(1, Math.floor(L / 1.7)), h = 0.44 * s, by = Number.isFinite(b.y) ? b.y : p.y;
          for (let i = 1; i <= m; i++) { const t = i / (m + 1); add(p.x + (b.x - p.x) * t, p.y + (by - p.y) * t - sag * 4 * t * (1 - t) - 0.14 - h / 2, p.z + (b.z - p.z) * t, 0); }
          break;
        }
        case 'lantern': loc(0, 1.33, 0, 1); break;
        case 'westrowlamp': loc(0, 0.96, 0, 1); break;
        case 'westlamppost': loc(0, 2.72, 0, 1); break;
        case 'mtoro': loc(0, 1.2, 0, 1); break;
        case 'westlpole': loc(1.25, 3.85, 0, 0); break;
        case 'mlamp': { const v = (p.v | 0) % 5, H = [1.5, 1.9, 1.25, 2.2, 1.7][v], h = [0.46, 0.52, 0.5, 0.66, 0.5][v]; loc(0, H + 0.12 + h / 2, 0, 0); break; }
        case 'westltree': for (const [ty, R, m] of [[3.6, 3.5, 8], [5.6, 3.0, 10], [7.6, 2.5, 10], [9.6, 1.95, 8], [11.4, 1.35, 6]]) for (let i = 0; i < m; i++) { const a = (i + (ty % 2) * 0.5) / m * Math.PI * 2; loc(R * Math.cos(a), ty + 0.02, R * Math.sin(a), 0); } break;
        case 'floatlamp': loc(0, 0.34, 0, 2); break;
        case 'shrine': loc(-1.5, 1.72, 1.42, 0); loc(1.5, 1.72, 1.42, 0); break;
        case 'icicle': loc(0, -0.9, 0, 3); break;
        case 'icecrystal': loc(0, 0.9, 0, 3); break;
        case 'torii': case 'storii': gates.push({ x: p.x, y: p.y, z: p.z, c, n, w: 1.75 * s, h: 3.3 * s, s, isl: isl.id, deg: 0 }); break;
      }
    }
    // a street: lamps of one island that hang within reach of each other; its axis runs aslant of its two main directions, so that no lane crosses it square
    const to = X.length, root0 = []; for (let i = from; i < to; i++) root0.push(i - from); const find = (i) => { while (root0[i] !== i) i = root0[i] = root0[root0[i]]; return i; };
    for (let i = from; i < to; i++) for (let j = i + 1; j < to; j++) if ((KD[i] === 3) === (KD[j] === 3) && Math.abs(X[i] - X[j]) < K.link && Math.abs(Z[i] - Z[j]) < K.link && Math.hypot(X[i] - X[j], Y[i] - Y[j], Z[i] - Z[j]) < K.link) root0[find(i - from)] = find(j - from);
    const id = new Map();
    for (let i = from; i < to; i++) { const r = find(i - from); if (!id.has(r)) { id.set(r, groups.length); groups.push({ n: 0, mx: 0, mz: 0, xx: 0, xz: 0, zz: 0, ax: 0, az: 1 }); } G.push(id.get(r)); }
  }
  const n = X.length;
  for (let i = 0; i < n; i++) { const g = groups[G[i]]; g.n++; g.mx += X[i]; g.mz += Z[i]; }
  for (const g of groups) { g.mx /= g.n; g.mz /= g.n; }
  for (let i = 0; i < n; i++) { const g = groups[G[i]], a = X[i] - g.mx, b = Z[i] - g.mz; g.xx += a * a; g.xz += a * b; g.zz += b * b; }
  for (const g of groups) { const th = 0.5 * Math.atan2(2 * g.xz, g.xx - g.zz) + 0.6; g.ax = Math.cos(th); g.az = Math.sin(th); if (g.ax * 0.8 + g.az * 0.6 < 0) { g.ax = -g.ax; g.az = -g.az; } }
  const cell = new Map(); for (let i = 0; i < n; i++) { const k = key(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL)); let c = cell.get(k); if (!c) cell.set(k, c = []); c.push(i); }
  gates.sort((a, b) => (a.isl < b.isl ? -1 : a.isl > b.isl ? 1 : a.z - b.z || a.x - b.x)); { let last = '', k = 0; for (const g of gates) { k = g.isl === last ? k + 1 : 0; last = g.isl; g.deg = k; } } // a row of gates climbs
  return { n, x: Float32Array.from(X), y: Float32Array.from(Y), z: Float32Array.from(Z), kind: Uint8Array.from(KD), g: Uint16Array.from(G), groups, cell, gates };
}
const groups = [];
const index = () => IX || (IX = build());
let gust = 1; // the draught of her flight reaches further the faster she is: 1 up to 14 m/s … 1.7 at 45
const reach = (k) => (k === 0 ? K.lampR : k === 3 ? K.iceR : K.stoneR) * gust;

// ------------------------------------------------------------------ state
function init(s) {
  s.touch = {
    lamps: new Float32Array(NL * LS), nl: 0, run: { n: 0, t: -99, sgn: 1, deg: 0, g: -1 }, street: { n: 0, t: -99, x: 0, y: 0, z: 0, g: -1 },
    clap: { n: 0, t: -99, x: 0, y: 0, z: 0, on: 0, r: 0 }, crown: { n: 0, t: -99, x: 0, y: 0, z: 0, kind: '', r: 0, h: 0, dx: 0, dz: 1, v: 0, snow: 0 }, gate: { n: 0, t: -99, i: -1, dx: 0, dz: 1 }, bloom: { n: 0, t: -99, x: 0, y: 0, z: 0, kind: '', i: 0, k: 0, sgn: 1, from: 0 },
    floor: { kind: 'air', h: 99, y: 0, on: false }, pass: { on: false, t: -99, off: -99, k: 0, kind: '' }, land: { n: 0, t: -99, x: 0, y: 0, z: 0, kind: '', v: 0 }, walk: { on: false, ph: 0 },
    prints: new Float32Array(NP * PS), np: 0, trust: 0, hat: { fly: 0, glow: 0 }, rest: { seat: -1, side: 1, first: false, on: false, k: 0, t: 0, x: 0, y: 0, z: 0, yaw: 0, made: false },
    left: [], friends: new Set(), told: new Set(), seats: new Set(), seat: -1, answers: 0,
    // its own notes
    px: NaN, py: 0, pz: 0, at: null, tiles: new Map(), rt: new Float32Array(16).fill(-99), rx: new Float32Array(16), rz: new Float32Array(16), rn: 0, treeT: -99, rustle: 0, rustleT: -99, tick: 0,
    airT: 0, vy: 0, dip: false, wetT: 0, printX: 0, printZ: 0, foot: 0, downT: 0, dawn: 0, gift: 0, seq: 0 };
  for (let i = 0; i < NL; i++) s.touch.lamps[i * LS + 3] = -99;
}
const busy = (s) => s.phase !== 'explore' || !!s.p.lane || !!s.course || !!s.courseRun || !!s.talk || !!(s.duel && s.duel.enc && s.duel.enc.on);
const say = (s, id, time, x) => { const A = s.touch.told; if (A.has(id)) return false; A.add(id); tell(s, T(id, x), time || 4); return true; };
/** What "down" is called on the device she plays with (words only, no rule reads it). */
const downKey = () => { const d = WB.input && WB.input.device ? WB.input.device() : 'key'; return d === 'pad' ? 'B' : d === 'touch' ? T('touch.key.down') : d === 'mouse' ? T('touch.key.c') : 'C'; };
const answer = (s, ev) => { s.touch.answers++; emit(s, ev); };

// ------------------------------------------------------------------ a) lamps
/** The contour of a run: 0 1 2 4 · 3 4 5 7 · 6 7 8 10 …, folded back at both ends of 0 … 12: a scale that turns on itself, not a siren. */
const TURN = [0, 1, 2, 4];
function contour(k, sgn) { let v = 3 * (k >> 2) + TURN[k & 3]; v %= 24; if (v > 12) v = 24 - v; return sgn < 0 ? 12 - v : v; }
const hitT = new Float32Array(6), hitI = new Int32Array(6);
function lamps(s, Q) {
  const p = s.p, P = p.pos; if (p.speed < K.lampV) return;
  const I = index(), ax = Q.px, ay = Q.py, az = Q.pz, dx = P.x - ax, dy = P.y - ay, dz = P.z - az, L2 = dx * dx + dy * dy + dz * dz; if (L2 > 64) return;
  if (!Q.at) Q.at = new Float32Array(I.n).fill(-99);
  const m = 4.2, i0 = Math.floor((Math.min(ax, P.x) - m) / CELL), i1 = Math.floor((Math.max(ax, P.x) + m) / CELL), j0 = Math.floor((Math.min(az, P.z) - m) / CELL), j1 = Math.floor((Math.max(az, P.z) + m) / CELL);
  let n = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const c = I.cell.get(key(i, j)); if (!c) continue;
    for (let q = 0; q < c.length; q++) {
      const a = c[q], ex = I.x[a] - ax, ey = I.y[a] - ay, ez = I.z[a] - az, t = L2 > 1e-6 ? clamp((ex * dx + ey * dy + ez * dz) / L2, 0, 1) : 0, r = reach(I.kind[a]);
      const fx = ex - dx * t, fy = ey - dy * t, fz = ez - dz * t; if (fx * fx + fy * fy + fz * fz > r * r || s.clock - Q.at[a] < K.lampAgain) continue;
      if (n < 6) { let k = n++; while (k > 0 && hitT[k - 1] > t) { hitT[k] = hitT[k - 1]; hitI[k] = hitI[k - 1]; k--; } hitT[k] = t; hitI[k] = a; }
    }
  }
  for (let k = 0; k < n; k++) lamp(s, Q, I, hitI[k]);
}
function swing(s, Q, I, a, dx, dz, k) {
  Q.at[a] = s.clock; const o = (Q.nl++ % NL) * LS, A = Q.lamps;
  A[o] = I.x[a]; A[o + 1] = I.y[a]; A[o + 2] = I.z[a]; A[o + 3] = s.clock; A[o + 4] = dx; A[o + 5] = dz; A[o + 6] = k; A[o + 7] = I.kind[a];
}
function lamp(s, Q, I, a) {
  const p = s.p, v = p.vel, h = Math.hypot(v.x, v.z), g = I.groups[I.g[a]], R = Q.run, kind = I.kind[a];
  let fx = h > 0.5 ? v.x / h : 0, fz = h > 0.5 ? v.z / h : 1; const ox = I.x[a] - p.pos.x, oz = I.z[a] - p.pos.z, side = ox * fz - oz * fx, m = Math.abs(side) > 0.12 ? (side < 0 ? -1.15 : 1.15) : 0, l = Math.hypot(1, m); // away from her: on, and out to its own side
  swing(s, Q, I, a, (fx + fz * m) / l, (fz - fx * m) / l, clamp(p.speed / 38, 0.35, 1.15));
  if (s.clock - R.t < K.lampGap && (R.g === I.g[a] || g.n < 3)) R.n++;
  else { const u = Math.abs(v.y) > h ? v.y : v.x * g.ax + v.z * g.az; R.n = 1; R.sgn = u < 0 ? -1 : 1; } // the notes climb one way along a street and fall the other
  R.t = s.clock; R.g = I.g[a]; R.deg = contour(R.n - 1, R.sgn);
  if (R.n === 1) Q.answers++; emit(s, (kind === 3 ? E.ice : kind === 1 ? E.stone : E.lamp)[R.deg]); // a run is one answer, however many lamps sing in it
  const X = Q.street;
  if (R.n >= K.streetN && kind !== 3 && s.clock - X.t > K.streetCool) { X.n = R.n; X.t = s.clock; X.x = I.x[a]; X.y = I.y[a]; X.z = I.z[a]; X.g = R.g; answer(s, EV[3] + Math.min(24, g.n)); say(s, 'touch.first.street'); }
}

// ------------------------------------------------------------------ b) the strike outside duels
function clap(s, Q) {
  const B = s.bt, pr = B && B.press, C = Q.clap; if (!pr || s.clock - C.t < K.clapGap) return;
  const P = s.p.pos, mash = s.beat.on && s.beat.t < B.mashUntil, on = pr === 'miao' ? 2 : pr === 'zhun' ? 1 : 0;
  const lead = 0.34 * smooth(12, 24, s.p.speed); // in full flight it opens where she will be when it is half out: under her, not behind her
  C.n++; C.t = s.clock; C.x = P.x + s.p.vel.x * lead; C.y = P.y; C.z = P.z + s.p.vel.z * lead; C.on = on; C.r = mash ? K.clapMash : on ? K.clapOn : K.clapR;
  const I = index(), r = C.r, i0 = Math.floor((C.x - r) / CELL), i1 = Math.floor((C.x + r) / CELL), j0 = Math.floor((C.z - r) / CELL), j1 = Math.floor((C.z + r) / CELL); let n = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = I.cell.get(key(i, j)); if (c) for (let q = 0; q < c.length; q++) { const a = c[q]; if (Math.hypot(I.x[a] - C.x, I.z[a] - C.z) < r && Math.abs(I.y[a] - C.y) < 9) n++; } }
  if (P.y - s.p.ground < 9 || n) answer(s, E.clap[on]);
  if (n) emit(s, E.glow[Math.min(8, n)]);
  for (const o of Q.left) { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); if (d < Math.min(r, 9) && Math.abs(o.y - P.y) < 6) move(s, o, d > 0.2 ? dx / d : Math.sin(s.p.yaw), d > 0.2 ? dz / d : Math.cos(s.p.yaw)); }
}

// ------------------------------------------------------------------ c) crowns
const BLOOM = { flower: 1, azalea: 1, lotus: 1 }, plays = (k) => !!W.CROWN[k] || k === 'bamboo' || BLOOM[k] === 1;
const isTree = (L) => (L.kind ? plays(L.kind) : !!L.kinds && L.kinds.some((k) => plays(k[0])));
const NIL = { kind: 'none', per100m2: 0, minDist: 1e5 }, masks = new Map(), isls = [];
/** The trees (and flowers: low) of a tile: W.flora with every layer that grows none emptied (their places stay: a layer's number is part of its seed). */
function treesOf(isl, x0, z0, x1, z1, out) {
  let L = masks.get(isl.id);
  if (L === undefined) { const F = isl.flora || (W.get('region', isl.region) || {}).flora; L = F ? (F.some(isTree) ? F.map((q) => (isTree(q) ? q : NIL)) : null) : false; masks.set(isl.id, L); }
  if (L === null) return;
  const own = Object.prototype.hasOwnProperty.call(isl, 'flora'), keep = isl.flora; let r;
  if (L) isl.flora = L; try { r = W.flora(isl, x0, z0, x1, z1); } finally { if (L) { if (own) isl.flora = keep; else delete isl.flora; } }
  for (const f of r) {
    let q = W.CROWN[f.kind];
    if (q) { // [radius, rim, widest] of the widest build, then the builds that need less room: [variant, radius, rim]
      let R = q[0], lo = q[1], mid = q[2]; if (Array.isArray(R)) { mid = R[2]; lo = R[1]; R = R[0]; for (let i = 1; i < q.length; i++) if (q[i][0] === f.v) { R = q[i][1]; lo = q[i][2]; } }
      out.push({ kind: f.kind, x: f.x, y: f.y + Math.max(mid, lo + 0.8) * f.s, z: f.z, r: R * f.s * 0.9, h: Math.max(0.8, (Math.max(mid, lo + 0.8) - lo) * f.s), lo: f.y + lo * f.s, isl });
    } else if (f.kind === 'bamboo') out.push({ kind: 'bamboo', x: f.x, y: f.y + 8 * f.s, z: f.z, r: 1.15, h: 9 * f.s, lo: f.y, isl });
    else if (BLOOM[f.kind]) out.push({ kind: f.kind, low: true, x: f.x, y: f.y, z: f.z, r: 0.6, h: 0.5, lo: f.y, isl });
  }
}
const NONE = [];
function tile(Q, i, j) {
  const k = key(i, j); let t = Q.tiles.get(k); if (t) return t;
  if (Q.tiles.size >= K.tiles) { let n = 60; for (const q of Q.tiles.keys()) { Q.tiles.delete(q); if (!--n) break; } }
  const x0 = i * K.tile, z0 = j * K.tile; isls.length = 0; W.islandsNear(x0 + K.tile / 2, z0 + K.tile / 2, K.tile * 0.71, isls); t = NONE;
  for (const isl of isls) { if (t === NONE) t = []; treesOf(isl, x0, z0, x0 + K.tile, z0 + K.tile, t); }
  if (!t.length) t = NONE; Q.tiles.set(k, t); return t;
}
/** One tile a step at most: where she will be in a quarter of a second first, then her own, then those beside her way. */
function load(s, Q) {
  const P = s.p.pos, v = s.p.vel, c = K.tile, h = Math.hypot(v.x, v.z) || 1, sx = -v.z / h * 3.6, sz = v.x / h * 3.6;
  for (let a = 0; a < 4; a++) {
    const f = a === 1 ? 0 : 0.26, w = a === 2 ? 1 : a === 3 ? -1 : 0, i = Math.floor((P.x + v.x * f + sx * w) / c), j = Math.floor((P.z + v.z * f + sz * w) / c);
    if (!Q.tiles.has(key(i, j))) { tile(Q, i, j); return; }
  }
}
const cv = {}, RUSTLE = [0, 0.7, 1.4, 2.4, 3.6, 4.6];
function crowns(s, Q) {
  const p = s.p, P = p.pos; if (P.y - p.ground > K.crownTop) return;
  load(s, Q); if (p.speed < K.crownV) return;
  const c = K.tile, i0 = Math.floor((P.x - 5.6) / c), i1 = Math.floor((P.x + 5.6) / c), j0 = Math.floor((P.z - 5.6) / c), j1 = Math.floor((P.z + 5.6) / c);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const t = Q.tiles.get(key(i, j)); if (!t) continue;
    for (let q = 0; q < t.length; q++) {
      const f = t[q], dx = P.x - f.x, dz = P.z - f.z; if (f.low) { if (dx * dx + dz * dz < K.flowerR * K.flowerR * gust * gust && P.y - f.y < K.flowerH * gust) flower(s, Q, f); continue; }
      const r = f.r + 0.8 * gust, d2 = dx * dx + dz * dz; if (d2 > r * r) continue;
      const cane = f.kind === 'bamboo', dy = (P.y - f.y) / (f.h + (P.y > f.y ? f.h * 0.25 : 0) + 0.7 * gust); if (d2 / (r * r) + dy * dy > 1) continue;
      if (s.clock - Q.treeT < (cane ? K.caneGap : K.crownGap)) continue;
      let old = false; for (let k = 0; k < 16; k++) if (s.clock - Q.rt[k] < K.crownAgain && Q.rx[k] === Math.fround(f.x) && Q.rz[k] === Math.fround(f.z)) { old = true; break; } if (old) continue;
      const k = Q.rn++ & 15, C = Q.crown, h = Math.hypot(p.vel.x, p.vel.z) || 1; Q.rt[k] = s.clock; Q.rx[k] = f.x; Q.rz[k] = f.z; Q.treeT = s.clock;
      W.cover(f.isl, f.x, f.z, cv);
      const since = s.clock - Q.rustleT; if (since > 3) Q.rustle = 0; // a wood is not a rattle: crown after crown they answer less often; canes knock a run of ten, then now and then
      C.n++; C.t = s.clock; C.x = f.x; C.y = f.y; C.z = f.z; C.kind = f.kind; C.r = f.r; C.h = f.h; C.dx = p.vel.x / h; C.dz = p.vel.z / h; C.v = p.speed; C.snow = cv.snow > 0.35 || f.kind === 'frostpine' ? 1 : 0;
      if (since >= (cane ? (Q.rustle < 10 ? K.caneGap : 0.3) : RUSTLE[Math.min(5, Q.rustle)])) { Q.rustle++; Q.rustleT = s.clock; answer(s, evTree(C.snow ? 'snow' : f.kind)); }
    }
  }
}

/** Flowers under a low pass: a phrase of six notes that climbs or falls with her way, then the meadow rests six seconds. */
function flower(s, Q, f) {
  const B = Q.bloom, c = s.clock; if (c - B.t < K.flowerGap || (B.x === f.x && B.z === f.z && c - B.t < 3)) return;
  if (B.i >= K.flowerN) { if (c - B.t < K.flowerRest) return; B.i = 0; } else if (c - B.t > 1.6) B.i = 0;
  if (!B.i) { B.sgn = s.p.vel.x * 0.8 + s.p.vel.z * 0.6 < 0 ? -1 : 1; B.from = 3 * (B.k++ % 3); s.touch.answers++; }
  B.n++; B.t = c; B.x = f.x; B.y = f.y; B.z = f.z; B.kind = f.kind; emit(s, E.flower[clamp(B.sgn > 0 ? B.from + contour(B.i, 1) : 12 - B.from - contour(B.i, 1), 0, 12)]); B.i++;
}

// ------------------------------------------------------------------ d) what is under her
const LEAFY = { maple: 1, ginkgo: 1, sakura: 1, birch: 1, osmanthus: 1, wisteria: 1 };
/** The sheet under her: air · cloud · water · snow · sand · stone · path · wood (a roof, a deck) · leaf (a floor of fallen leaves) · grass. */
function floorKind(s, Q) {
  const p = s.p, P = p.pos, F = Q.floor; F.y = p.ground; F.h = P.y - p.ground; F.on = p.floor || F.h < 1.3;
  if (F.h > 1.7 && (p.floor || p.speed < 12)) { const t = W.solidSweep ? W.solidSweep(P.x, P.y, P.z, P.x, P.y - 2.4, P.z, 0.12) : 2; if (t <= 1 || p.floor) { F.h = t <= 1 ? 2.4 * t + 0.12 : 1; F.kind = 'wood'; F.y = P.y - F.h; F.on = p.floor || F.h < 1.3; return; } }
  if (F.h > K.floorH * gust) { F.kind = 'air'; F.on = false; return; }
  const q = W.surface(P.x, P.z, P.y + 0.5);
  if (!q || q.y < W.FLOOR_Y + 0.05) { F.kind = 'cloud'; F.on = false; return; }
  const m = W.MIRROR; if (m && q.y < m.level + 0.4 && Math.hypot(P.x - m.x, P.z - m.z) < m.r) { F.kind = 'water'; F.on = false; return; } // the mirror: a hand of water on salt
  const c = W.cover(q.island, P.x, P.z, cv);
  if (c.water > 0.3 && c.waterY > c.top) { F.kind = 'water'; F.on = false; return; }
  if (c.snow > 0.4) F.kind = 'snow'; else if (c.sand > 0.45) F.kind = 'sand'; else if (c.pave > 0.5 || c.rock > 0.6) F.kind = 'stone'; else if (c.path > 0.55) F.kind = 'path';
  else {
    F.kind = 'grass'; const i0 = Math.floor((P.x - 6) / K.tile), j0 = Math.floor((P.z - 6) / K.tile);
    for (let i = i0; i < i0 + 3; i++) for (let j = j0; j < j0 + 3; j++) { const t = Q.tiles.get(key(i, j)); if (t) for (let k = 0; k < t.length; k++) { const f = t[k]; if (LEAFY[f.kind] && Math.hypot(P.x - f.x, P.z - f.z) < f.r * 1.7) { F.kind = 'leaf'; return; } } }
  }
}
function print(s, Q, side, kind) {
  const p = s.p, P = p.pos, o = (Q.np++ % NP) * PS, A = Q.prints, h = Math.hypot(p.vel.x, p.vel.z), yaw = h > 1 ? Math.atan2(p.vel.x, p.vel.z) : p.yaw, w = side ? 0.17 : -0.17;
  A[o] = P.x + Math.cos(yaw) * w; A[o + 1] = Q.floor.y; A[o + 2] = P.z - Math.sin(yaw) * w; A[o + 3] = yaw; A[o + 4] = kind; A[o + 5] = s.clock; Q.printX = P.x; Q.printZ = P.z;
}
const PRINT = { snow: 0, sand: 1, stone: 2, path: 2, wood: 2 }, PASS = { leaf: 1, grass: 1, snow: 1, sand: 1, water: 1, cloud: 1, path: 1 };
function ground(s, Q, dt) {
  const p = s.p, P = p.pos, F = Q.floor, X = Q.pass, was = F.on;
  const deep = K.floorH * gust; // a fast pass is felt from higher up, like the lamps
  if (!(Q.tick % 6) || p.floor !== Q.wasFloor || P.y - p.ground > deep) floorKind(s, Q); else if (F.kind !== 'wood') { F.h = P.y - p.ground; F.y = p.ground; }
  Q.wasFloor = p.floor; Q.wetT = F.kind === 'water' && F.h < 1.6 ? K.wet : Math.max(0, Q.wetT - dt);
  // landing: she comes out of the air
  const dip = F.kind === 'water' && F.h < 1.3, hit = (F.on && !was && Q.airT > 0.45) || (dip && !Q.dip); Q.dip = dip; // on water she does not stand: she dips
  if (hit && -Q.vy > K.landV) { const L = Q.land; L.n++; L.t = s.clock; L.x = P.x; L.y = F.y; L.z = P.z; L.kind = F.kind; L.v = -Q.vy; answer(s, evLand(F.kind)); }
  Q.airT = F.on ? 0 : Q.airT + dt; Q.vy = p.vel.y;
  // a low pass: a curtain behind her
  const low = p.speed > K.passV && F.h < deep && PASS[F.kind] === 1;
  if (low && !X.on && s.clock - X.off > K.passOn) X.t = -99; if (low) X.off = s.clock; X.on = low; // a roof or a ditch between: still the same pass
  X.k += ((low ? 1 - smooth(1.2, deep, F.h) : 0) - X.k) * Math.min(1, dt * 8);
  if (low) { X.kind = F.kind; if (s.clock - X.t > K.passGap) { const first = X.t < -50; X.t = s.clock; if (first) Q.answers++; emit(s, evPass(F.kind)); } }
  // her feet
  const wk = Q.walk, h = Math.hypot(p.vel.x, p.vel.z); wk.on = F.on && h > 0.8 && h < 12 && !Q.rest.on;
  if (wk.on) { wk.ph += h * dt / K.stride; if (wk.ph >= 1) { wk.ph -= 1; Q.foot ^= 1; if (Q.foot) emit(s, evStep(F.kind)); /* her legs take a step in 1.1 m; every other one is heard */ const k = PRINT[F.kind]; if (k !== undefined && (k < 2 || Q.wetT > 0)) print(s, Q, Q.foot, k); } } else wk.ph = 0.6;
  if (low && F.h < 1.7) { const k = PRINT[F.kind]; if (k !== undefined && k < 2 && Math.hypot(P.x - Q.printX, P.z - Q.printZ) > K.printGap) { Q.foot ^= 1; print(s, Q, Q.foot, k); } }
}

// ------------------------------------------------------------------ e) gates
function gates(s, Q) {
  const p = s.p, P = p.pos, D = index().gates; if (p.speed < 3) return;
  for (let i = 0; i < D.length; i++) {
    const g = D[i], ax = Q.px - g.x, az = Q.pz - g.z, bx = P.x - g.x, bz = P.z - g.z; if (bx * bx + bz * bz > 100 || ax * ax + az * az > 100) continue;
    const u = ax * g.n + az * g.c, v = bx * g.n + bz * g.c; if ((u > 0) === (v > 0) || u === v) continue; // the side of the gate she was on, and is on
    const t = u / (u - v), lx = (ax + (bx - ax) * t) * g.c - (az + (bz - az) * t) * g.n, y = Q.py + (P.y - Q.py) * t - g.y; if (Math.abs(lx) > g.w || y < -0.2 || y > g.h) continue;
    if (Q.gate.i === i && s.clock - Q.gate.t < 2) continue;
    const h = Math.hypot(p.vel.x, p.vel.z) || 1, G = Q.gate; G.deg = s.clock - G.t < 2.5 ? Math.min(12, (G.deg | 0) + 1) : 0; G.n++; G.t = s.clock; G.i = i; G.dx = p.vel.x / h; G.dz = p.vel.z / h; answer(s, E.gate[G.deg]);
  }
}

// ------------------------------------------------------------------ trust: how the animals take her
function trust(s, Q, dt) {
  const p = s.p, low = p.pos.y - p.ground < K.trustH || Q.floor.on, v = p.speed;
  if (Q.rest.on) Q.trust = Math.min(1, Q.trust + dt / K.trustSit);
  else if (low && v < K.slow) Q.trust = Math.min(1, Q.trust + dt / K.trustT);
  else if (low && v < K.amble) Q.trust += Q.trust < 0.55 ? dt / 30 : -dt * 0.1; // a slow walk
  else Q.trust = Math.max(0, Q.trust - dt * (v > K.fast ? 0.9 : 0.25));
  if (p.dashLeft > 0) Q.trust = 0;
  if (s.clock - Q.clap.t < 0.02) Q.trust *= 0.6;
  // a butterfly on her hat by day, fireflies round her by night: drawn by WB.touch3d, where anything grows and it is warm (not in 霜钟, not on the moon)
  const F = Q.floor.kind, green = F === 'grass' || F === 'leaf' || F === 'path' || F === 'water' || (Q.rest.on && F === 'stone'), reg = green && Q.trust > 0.5 ? W.regionAt(p.pos.x, p.pos.z) : null, warm = !!reg && reg.id !== 'frost' && reg.id !== 'moon', night = s.time < 0.2 || s.time > 0.82, day = s.time > 0.27 && s.time < 0.74, X = Q.hat;
  X.fly += ((warm && day && Q.trust > 0.8 ? 1 : 0) - X.fly) * Math.min(1, dt * (Q.trust > 0.8 ? 0.45 : 2.2)); X.glow += ((warm && night && Q.trust > 0.5 ? 1 : 0) - X.glow) * Math.min(1, dt * (Q.trust > 0.5 ? 0.35 : 1.4));
  if (X.fly > 0.9 && !Q.friends.has('butterfly')) friend(s, 'butterfly'); if (X.glow > 0.9 && !Q.friends.has('firefly')) friend(s, 'firefly');
}
/** An animal has come to her (called by WB.life): the first of each kind is told. */
function friend(s, kind) { const Q = s.touch; if (!Q || Q.friends.has(kind)) return false; Q.friends.add(kind); emit(s, EV[16] + kind); tell(s, T('touch.friend.' + kind), 5); return true; }
const trustOf = (s) => (s.touch && s.phase === 'explore' ? s.touch.trust : 0);

// ------------------------------------------------------------------ the eleven seats: a round cushion under a parasol, one a region, where its view is best
/** x z · yaw of the view · a little up or down · y (the sheet they stand on, looked up once). Each stands beside the photo stops of its place, never in their picture; dry and
    flat, nothing on it, before her or where the eye goes (tests/touch.test.cjs). */
const SEATS = [
  { id: 'home', x: 68, z: -7, yaw: 2.01, pitch: -0.05 }, { id: 'pillars', x: -816, z: 485, yaw: -0.4, pitch: -0.05 }, { id: 'ridge', x: -1530.1, z: -157.2, yaw: 1.257, pitch: -0.02 },
  { id: 'maple', x: -534.1, z: -1278.8, yaw: -2.75, pitch: 0.08 }, { id: 'wisteria', x: -1866.5, z: -1391, yaw: -0.46, pitch: 0.02 }, { id: 'terraces', x: 890, z: -843, yaw: 2.4, pitch: 0 },
  { id: 'lanterns', x: 470, z: -1779.2, yaw: -1.5, pitch: -0.06, top: 52 }, { id: 'mirror', x: 1404.5, z: 456, yaw: 0.52, pitch: 0.02 }, { id: 'frost', x: 474, z: 1665.25, yaw: 0.4, pitch: 0.03 },
  { id: 'vista', x: 5, z: 904, yaw: 0.26, pitch: 0.12 }, { id: 'moon', x: 92, z: 1324, yaw: -3.05, pitch: -0.12 }];
function seats() { if (SEATS[0].y === undefined) for (const q of SEATS) { const g = W.surface(q.x, q.z, q.top || 500); q.y = g ? g.y : -999; } return SEATS; }
function seatNear(P, r) { const L = seats(); for (let i = 0; i < L.length; i++) { const q = L[i], dx = P.x - q.x, dz = P.z - q.z; if (dx * dx + dz * dz < r * r && Math.abs(P.y - 1 - q.y) < 1.6) return i; } return -1; }

// ------------------------------------------------------------------ she sits down
/** From which side the eye looks past her: 1 over her left shoulder (she sits at the right of the picture), −1 over her right one. A parasol stands at her
    left: from the right. Else from the left, if no wall or trunk is there. The fox sits down on the open side (WB.life). */
const eyeA = { x: 0, y: 0, z: 0 }, eyeB = { x: 0, y: 0, z: 0 };
function openSide(p, at) {
  if (at >= 0) return -1; eyeA.x = p.pos.x; eyeA.y = p.pos.y + 0.4; eyeA.z = p.pos.z; eyeB.y = p.pos.y + 0.6;
  for (let q = 1; q >= -1; q -= 2) { eyeB.x = eyeA.x - Math.sin(p.yaw + 0.36 * q) * 5; eyeB.z = eyeA.z - Math.cos(p.yaw + 0.36 * q) * 5; if (!W.blocked(eyeA, eyeB, 0.4)) return q; } return 1;
}
function rest(s, Q, inp, dt) {
  const p = s.p, R = Q.rest, F = Q.floor, near = !R.on && p.speed < 6 ? seatNear(p.pos, 5) : -1, by = p.floor ? near : -1, at = by >= 0 && seatNear(p.pos, 2.4) >= 0 ? by : -1, up = inp.up || 0, go = Math.abs(inp.forward || 0) > 0.3 || Math.abs(inp.right || 0) > 0.3 || up > 0.3 || !!inp.dash;
  Q.gift = Math.max(0, Q.gift - dt);
  if (!R.on) {
    R.k = Math.max(0, R.k - dt / K.rise);
    Q.downT = up < -0.5 && !go && p.floor && p.speed < 4 && (at >= 0 || (F.kind !== 'water' && F.kind !== 'cloud' && F.kind !== 'air')) ? Q.downT + dt : 0;
    if (near >= 0 && !Q.told.has('touch.first.seat') && p.speed < 2) say(s, 'touch.first.seat', 6, downKey()); // also while she still hovers beside it
    if (Q.gift > 0 && go) { p.wind = 1; S._.windGear(s); Q.gift = 0; } // rested: the wind is there at once
    if (Q.downT < K.hold) return;
    Q.downT = 0; R.on = true; R.t = 0; R.side = openSide(p, at); R.x = p.pos.x; R.y = F.y; R.z = p.pos.z; R.yaw = p.yaw; R.made = false; answer(s, EV[11]); R.seat = at; R.first = at >= 0 && !Q.seats.has(SEATS[at].id);
    if (at >= 0) { R.x = SEATS[at].x; R.y = SEATS[at].y; R.z = SEATS[at].z; R.yaw = SEATS[at].yaw; Q.told.add('touch.first.seat'); } if (!R.first) say(s, 'touch.first.rest', 6); return;
  }
  if (go || p.speed > 9 || Math.hypot(p.pos.x - R.x, p.pos.z - R.z) > 3.6) { R.on = false; Q.gift = 1.5; emit(s, EV[12]); if (go) { p.wind = 1; S._.windGear(s); Q.gift = 0; } return; }
  R.t += dt; R.k = Math.min(1, R.k + dt / 0.9);
  if (S.heldTime(s) === null) { s.time += dt * (1 / K.day - 1 / S.DAY) * smooth(0.5, 0.5 + K.ease, R.t); if (s.time >= 1) s.time -= 1; }
  if (R.seat >= 0) { // the cushion: she takes her place on it and looks the way it looks; after that the view is hers again
    const q = SEATS[R.seat], e = Math.min(1, dt * 5); p.pos.x += (q.x - p.pos.x) * e; p.pos.z += (q.z - p.pos.z) * e;
    if (R.t < 1.6) { p.yaw += Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw)) * Math.min(1, dt * 3.4); p.pitch += (q.pitch - p.pitch) * Math.min(1, dt * 3.4); }
    if (R.first && R.t > 1) { R.first = false; Q.seats.add(q.id); answer(s, EV[17] + q.id); tell(s, T('touch.seat.' + q.id), 6); R.made = -2.4; }
  }
  if (R.made !== true && R.t + (R.made || 0) > K.foldAt) { R.made = true; fold(s, Q); }
}

// ------------------------------------------------------------------ what she leaves
const THINGS = ['boat', 'lamp', 'wheel', 'hare', 'slip', 'cat', 'crane'];
const spot = { x: 0, y: 0, z: 0, w: 0 };
/** Open water within reach of where she sits → spot. */
function waterNear(P, yaw) {
  for (const r of [2.4, 3.8, 5.4]) for (let i = 0; i < 8; i++) {
    const a = yaw + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * 0.785, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r, q = W.surface(x, z, P.y + 2); if (!q) continue;
    const c = W.cover(q.island, x, z, cv); if (c.water > 0.8 && c.waterY > c.top + 0.12 && Math.abs(c.waterY - P.y) < 3.5) { spot.x = x; spot.y = c.waterY; spot.z = z; spot.w = 1; return true; }
  }
  return false;
}
function floorAt(x, z, y) { const q = W.surface(x, z, y + 1.6); if (!q || Math.abs(q.y - y) > 1.3) return null; const c = W.cover(q.island, x, z, cv); return c.water > 0.3 && c.waterY > c.top || c.slope > 0.5 ? null : q; }
function treeNear(Q, P, r) { let b = null, bd = r * r; const c = K.tile, i0 = Math.floor((P.x - r) / c), i1 = Math.floor((P.x + r) / c), j0 = Math.floor((P.z - r) / c), j1 = Math.floor((P.z + r) / c); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const f of tile(Q, i, j)) { const d = (f.x - P.x) ** 2 + (f.z - P.z) ** 2; if (f.kind !== 'bamboo' && !f.low && d < bd && f.lo - P.y < 4 && f.lo - P.y > -2) { bd = d; b = f; } } return b; }
/** What her hands make here and now, best first; where she already left one of a kind close by, they make the next. */
function choose(s, Q) {
  const P = s.p.pos, F = Q.floor, night = s.time < 0.22 || s.time > 0.8, water = waterNear(P, s.p.yaw), wx = spot.x, wy = spot.y, wz = spot.z, tree = treeNear(Q, P, 6), reg = W.regionAt(P.x, P.z), L = [];
  if (night) L.push('lamp'); if (water) L.push('boat'); if (reg && reg.id === 'lanterns') L.push('cat'); if (F.kind === 'snow') L.push('hare'); if (tree) L.push('slip'); if (F.kind === 'grass' || F.kind === 'leaf') L.push('wheel'); L.push('crane'); if (!night) L.push('lamp');
  let k = L[0]; for (const q of L) { let near = false; for (const o of Q.left) if (o.k === q && Math.hypot(o.x - P.x, o.z - P.z) < 14) near = true; if (!near) { k = q; break; } }
  spot.w = 0; const yaw = s.p.yaw;
  if (k === 'boat' || (k === 'lamp' && water)) { spot.x = wx; spot.y = wy; spot.z = wz; spot.w = 1; return k; }
  if (k === 'slip') { const dx = P.x - tree.x, dz = P.z - tree.z, d = Math.hypot(dx, dz) || 1, r = tree.r * 0.62; spot.x = tree.x + dx / d * r; spot.y = tree.lo + 0.2; spot.z = tree.z + dz / d * r; spot.w = 2; return k; }
  for (const [a, r] of [[0.62, 1.5], [-0.62, 1.5], [0, 1.7], [1.2, 1.4], [-1.2, 1.4], [2.2, 1.4], [-2.2, 1.4]]) { const x = P.x + Math.sin(yaw + a) * r, z = P.z + Math.cos(yaw + a) * r, q = F.kind === 'wood' ? { y: F.y } : floorAt(x, z, F.y); if (q) { spot.x = x; spot.y = q.y; spot.z = z; return k; } }
  spot.x = P.x + Math.sin(yaw) * 0.8; spot.y = F.y; spot.z = P.z + Math.cos(yaw) * 0.8; return k;
}
function thing(k, x, y, z, yaw, w) { return { k, x, y, z, yaw, w: w | 0, born: 0, t: -99, n: 0, away: true, vx: 0, vz: 0, hop: 0, hx: 0, hy: 0, hz: 0, id: 0 }; }
function fold(s, Q) {
  const k = choose(s, Q); for (const o of Q.left) if (Math.hypot(o.x - spot.x, o.y - spot.y, o.z - spot.z) < 0.9) return; // the place is taken: she only looks
  const o = thing(k, spot.x, spot.y, spot.z, s.p.yaw + (k === 'boat' ? 0.5 : Math.PI + 0.35), spot.w); o.born = s.clock; o.away = false; o.id = ++Q.seq; if (k === 'boat') { const d = Math.hypot(o.x - s.p.pos.x, o.z - s.p.pos.z) || 1; o.vx = (o.x - s.p.pos.x) / d * 0.7; o.vz = (o.z - s.p.pos.z) / d * 0.7; }
  Q.left.push(o); if (Q.left.length > K.left) Q.left.shift(); answer(s, EV[13] + k); say(s, 'touch.made.' + k, 4);
}
/** A clap moves it on: a boat sails, the rest hops a step. */
function move(s, o, dx, dz) {
  if (o.w === 1) { o.vx += dx * 1.6; o.vz += dz * 1.6; } else if (o.w === 0 && !(o.hop > 0)) { const x = o.x + dx * 1.3, z = o.z + dz * 1.3, q = floorAt(x, z, o.y); if (q) { o.hop = 0.5; o.hx = x; o.hy = q.y; o.hz = z; o.yaw = Math.atan2(dx, dz); } }
  o.t = s.clock; o.n++; emit(s, EV[15] + o.k);
}
function things(s, Q, dt) {
  const P = s.p.pos;
  for (let i = 0; i < Q.left.length; i++) {
    const o = Q.left[i], d = Math.hypot(o.x - P.x, o.y - P.y, o.z - P.z);
    if (o.hop > 0) { const u = Math.min(1, dt / o.hop); o.x += (o.hx - o.x) * u; o.y += (o.hy - o.y) * u; o.z += (o.hz - o.z) * u; o.hop = Math.max(0, o.hop - dt); }
    if (o.w === 1 && (o.vx || o.vz)) { // on the water: it glides out and comes to rest; the shore turns it
      const x = o.x + o.vx * dt, z = o.z + o.vz * dt; o.look = (o.look || 0) - dt;
      if (o.look <= 0) { o.look = 0.4; const nx = x + o.vx * 0.9, nz = z + o.vz * 0.9, q = W.surface(nx, nz, o.y + 1), c = q ? W.cover(q.island, nx, nz, cv) : null; if (!c || c.water < 0.8 || Math.abs(c.waterY - o.y) > 0.05) { o.vx *= -0.35; o.vz *= -0.35; } }
      else { o.x = x; o.z = z; } const f = Math.exp(-0.28 * dt); o.vx *= f; o.vz *= f; const h = Math.hypot(o.vx, o.vz); if (h < 0.02) o.vx = o.vz = 0; else o.yaw += Math.atan2(Math.sin(Math.atan2(o.vx, o.vz) - o.yaw), Math.cos(Math.atan2(o.vx, o.vz) - o.yaw)) * Math.min(1, dt * 0.8);
    }
    if (d > K.leftAway) o.away = true;
    else if (d < K.leftR && o.away && s.clock - o.t > 3) { o.away = false; o.t = s.clock; o.n++; answer(s, EV[14] + o.k); say(s, 'touch.left.' + o.k, 5); }
  }
}

// ------------------------------------------------------------------ one step (S.step, after flight and the verbs, before the animals)
function step(s, inp, dt) {
  const Q = s.touch; if (!Q) return; const P = s.p.pos;
  if (busy(s)) { if (Q.rest.on) { Q.rest.on = false; emit(s, EV[12]); } Q.rest.k = Math.max(0, Q.rest.k - dt / K.rise); Q.downT = 0; Q.trust = Math.max(0, Q.trust - dt * (s.talk ? 0 : 0.5)); Q.pass.on = Q.walk.on = false; Q.pass.k = 0; Q.px = P.x; Q.py = P.y; Q.pz = P.z; Q.airT = 0; return; }
  if (!(Math.abs(P.x - Q.px) < 9 && Math.abs(P.z - Q.pz) < 9 && Math.abs(P.y - Q.py) < 9)) { Q.px = P.x; Q.py = P.y; Q.pz = P.z; Q.airT = 0; Q.vy = 0; } // she was set down somewhere else
  Q.tick++; gust = 1 + 0.7 * clamp((s.p.speed - 14) / 31, 0, 1);
  lamps(s, Q); gates(s, Q); clap(s, Q); crowns(s, Q); ground(s, Q, dt); trust(s, Q, dt); rest(s, Q, inp || {}, dt); if (Q.left.length) things(s, Q, dt);
  Q.px = P.x; Q.py = P.y; Q.pz = P.z;
}

// ------------------------------------------------------------------ the save
const r2 = (x) => Math.round(x * 100) / 100;
function save(s) { const Q = s.touch; return { friends: [...Q.friends], told: [...Q.told], seats: [...Q.seats], left: Q.left.map((o) => [o.k, r2(o.hop > 0 ? o.hx : o.x), r2(o.hop > 0 ? o.hy : o.y), r2(o.hop > 0 ? o.hz : o.z), r2(o.yaw), o.w]) }; }
function restore(s, d) {
  const Q = s.touch, D = d && d.touch; if (!Q || !D || typeof D !== 'object') return;
  const words = (L, re) => (Array.isArray(L) ? L.filter((x) => typeof x === 'string' && x.length < 32 && re.test(x)).slice(0, 64) : []);
  for (const x of words(D.friends, /^[a-z]+$/)) Q.friends.add(x); for (const x of words(D.told, /^touch\.[a-z.]+$/)) Q.told.add(x); for (const x of words(D.seats, /^[a-z]+$/)) Q.seats.add(x);
  if (Array.isArray(D.left)) for (const o of D.left.slice(-K.left)) if (Array.isArray(o) && THINGS.includes(o[0]) && [1, 2, 3, 4].every((i) => Number.isFinite(o[i])) && Math.abs(o[1]) < 2 * W.RADIUS && Math.abs(o[3]) < 2 * W.RADIUS) { const q = thing(o[0], o[1], o[2], o[3], o[4], o[5] === 1 || o[5] === 2 ? o[5] : 0); q.id = ++Q.seq; Q.left.push(q); }
}

WB.touch = { K, NL, LS, NP, PS, THINGS, EVENTS: EV, seats, init, step, save, restore, index, friend, trustOf, busy, contour,
  debug: { treesOf, floorKind, choose, fold, spot, tile } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
