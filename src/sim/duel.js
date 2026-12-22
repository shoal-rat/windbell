/* WB.duel — a duel is a piece of music (docs/DESIGN.md §5 §6, docs/CONTRACT.md §combat §beat). API: docs/api/duel.md, docs/api/beat.md.
   S.step calls WB.duel.step(s, input, dt) while s.phase === 'fight'; WB.sim calls WB.duel.onLoop when a 风环 closes.
   The duel = the track: song j of the keeper runs over chart.songs[j]; WB.perform turns the chart into her waves through
   the keeper's voice; WB.beat judges strikes. hp 0 → break / harmony and 余韵 (afterglow) to the movement's end; the music
   never skips; the end of the track ends the duel. Bullets: strike pulses cancel and echo, shots and light bullets cancel
   each other, heavy ones soak shots. Deterministic (no Math.random / Date); the bullet loop allocates nothing (pooled).
   [hooks] round 6b: every keeper bends one rule through `spec.rule` / `song.rule` callbacks on the stage of src/sim/duel-rules.js
   (air · sight · bodies with rings · links · fakes · twins · damage gates · re-mapping · duet) — docs/api/duel.md §rules. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const M = WB.math, W = WB.world, B = WB.bullets, S = WB.sim, I = S._, T = WB.text.t, C = WB.chart, ST = WB.duelStage;
const { TAU, clamp, v, flat } = M;
const { emit, tell, pushFx, profiles, graze, keepGrade } = I;

// ------------------------------------------------------------------ numbers (tuned with the bots in tests/duel.test.cjs; finals in docs/api/beat.md)
const DUEL = {
  shotSpeed: 49, focusDps: 30, cruiseDps: 17, focusRate: 0.14, cruiseRate: 0.18, hitFocus: 0.28, hitCruise: 0.49, inv: 1.35,
  shotR: 0.3, soak: 6, fireMin: 0.1,                      // mutual cancel: shot radius; heavy bullets take 6 shots → shards; auto-fire grid ≥ 0.1 s
  echoSpeed: 46, echoTtl: 3,
  plough: 3.2, ploughPush: 15, ploughGrace: 1.2, shardGrace: 0.8, shardSpeed: 4.5, shardTtl: 5.5,
  petal: 5, petalCap: 100, petalMax: 40, petalSpeed: 42,
  bind: 4, bindHit: 80, bindMul: 1.5, bindCool: 1.5,
  skimR: 6, skimSpeed: 32, skimBase: 130, skimK: 2.5, skimCap: 200, skimCool: 2, guardBand: 1.5, guardBack: 6,
  bombR: 31, bombHit: 39, bombReach: 48, bombInv: 1.3,
  column: 6.5, cap: 1150, intro: 3.1, grazeR: 1.9, keepDist: 29,
  afterglowTtl: 3, teach: 7,
  // [play 8] what crosses into the next movement: at most `carry` bars of a running 和鸣 (it froze whole through the encore: ×1.4 and a
  // free pulse a bar did a keeper's answer for whoever had it) · 还谱: the notes a rider gathered in 循音 — each on-beat strike of hers
  // sends 1/noteStrikes of them home; all of a full 循音 are worth noteHp of the new movement's hp (nothing turns her own tune away)
  carry: 2, noteHp: 0.32, noteStrikes: 8,
  dusk: 40, // [score] the twist 夜里: bullets are seen within this many metres
  vain: 3, vainGap: 1.2, vainDecay: 4, hintEvery: 20, hintBars: 2, vainHold: 4, // [play 7b] vain 12 s → 3 attempts (a decaying count)      // [duels] 7a vainHold: a turned hit keeps the traveller 'trying in vain' for 4 s                   // [play] the answer comes again after 12 s of trying in vain (≤ every 20 s, not in the first 2 bars)
  bodyBump: 1.0, linkBreakCool: 0.25,                     // [hooks] traveller radius against bodies · one link break per 0.25 s at most
  duetHit: 4, duetHarmony: 0.85, duetBreak: 0.6, duetMin: 12, // [hooks] duet grade: answered / (answered + 4·hits) ≥ 0.85 harmony · ≥ 0.6 break
};
const ANSWER = { miao: 1, zhun: 1, shot: 1, soak: 1, bell: 1, loop: 1, bomb: 1, guard: 1 }; // [hooks] pops that count as answered (duet)
const keepers = Object.create(null);
const spells = []; // legacy alias S.spells: the songs of the first gate's keeper

// ------------------------------------------------------------------ bullets
const pool = [];
function newBullet() {
  return { p: v(), vel: v(), r: 0.5, kind: 'firefly', w: 0, color: '#fff', ttl: 1, age: 0, swept: false, near: false, grace: 0,
    acc: 0, vmin: 0, vmax: 0, grav: 0, turn: 0, flutter: 0, ph: 0, delay: 0, aim: 0, orb: 0, oa: 0, ow: 0, oy: 0, guard: false, dead: false,
    at: 0, hard: false, soak: 0, gid: 0, vis: 1, fake: false, ob: -1, lk: -1, lt: 0, ls: 0, twin: false, tr: 0, u: 0, held: 0, from: '', fromR: 0 }; // [play 8] from / fromR: a shard's parent (kind, radius) // [duels] 7a tr: a rule's train flag (a loop counts them) · u: the rule's own scratch number
}
let hookOff = 0; // [hooks] > 0 while the core spawns ring bullets or twins (the rule's spawn hook is not asked)
/** Spawn one enemy bullet at (ox,oy,oz), direction (dx,dy,dz) any length, speed m/s (× profile velocity). opt: behaviour fields. */
function spawnAt(s, kind, ox, oy, oz, dx, dy, dz, speed, opt) {
  if (s.enemy.length >= DUEL.cap) return null;
  const K = B.kind(kind), e = pool.length ? pool.pop() : newBullet();
  const l = Math.hypot(dx, dy, dz) || 1, sp = speed * profiles[s.mode].velocity / l;
  e.p.x = ox; e.p.y = oy; e.p.z = oz; e.vel.x = dx * sp; e.vel.y = dy * sp; e.vel.z = dz * sp;
  e.r = K.r; e.kind = kind; e.w = K.w; e.color = K.color; e.ttl = K.ttl; e.age = 0; e.swept = false; e.near = false; e.grace = 0;
  e.acc = 0; e.vmin = 0; e.vmax = 0; e.grav = 0; e.turn = 0; e.flutter = 0; e.ph = (s.duel ? s.duel.seq++ : 0) * 2.399; e.delay = 0; e.aim = 0;
  e.orb = 0; e.oa = 0; e.ow = 0; e.oy = 0; e.guard = false; e.dead = false; e.at = 0; e.hard = false; e.soak = 0; e.gid = 0;
  e.vis = 1; e.fake = false; e.ob = -1; e.lk = -1; e.lt = 0; e.ls = 0; e.twin = false; e.tr = 0; e.u = 0; e.held = 0; e.from = ''; e.fromR = 0; // [hooks] · [duels] 7a · [play 8]
  if (opt) for (const k in opt) e[k] = opt[k];
  s.enemy.push(e);
  const D = s.duel;
  if (D) {
    D.fired++;
    if (D.R && D.R.spawn && !hookOff) D.R.spawn(D.ctx, e); // [hooks] the rule sees every bullet: flags, re-mapping, twins
    if (D.sight.on) e.vis = ST.visAt(D.sight, s.p.pos.x, s.p.pos.y, s.p.pos.z, e.p.x, e.p.y, e.p.z);
  }
  return e;
}
/** [hooks] Re-map a bullet to another kind (weight, radius, colour, lifetime of that kind; position and velocity kept). */
function remap(e, kind) { const K = B.kind(kind); e.kind = kind; e.w = K.w; e.r = K.r; e.color = K.color; e.ttl = K.ttl; e.from = ''; e.fromR = 0; return e; } // [play 8] re-mapped: no longer a shard of anything
/** [hooks] Twin: a copy mirrored in the plane y = level (same group: it keeps the beat with its original). */
function twin(s, e, level) {
  hookOff++;
  const t = spawnAt(s, e.kind, e.p.x, 2 * level - e.p.y, e.p.z, e.vel.x, -e.vel.y, e.vel.z, 1, null);
  hookOff--;
  if (!t) return null;
  const sp = Math.hypot(e.vel.x, e.vel.y, e.vel.z); t.vel.x = e.vel.x; t.vel.y = -e.vel.y; t.vel.z = e.vel.z; if (!sp) { t.vel.x = t.vel.y = t.vel.z = 0; }
  t.r = e.r; t.w = e.w; t.color = e.color; t.ttl = e.ttl; t.acc = e.acc; t.vmin = e.vmin; t.vmax = e.vmax; t.grav = -e.grav; t.turn = e.turn; t.flutter = e.flutter;
  t.delay = e.delay; t.aim = e.aim; t.at = e.at; t.hard = e.hard; t.gid = e.gid; t.fake = e.fake; t.twin = true;
  return t;
}
function spawn(s, kind, o, dx, dy, dz, speed, opt) { return spawnAt(s, kind, o.x, o.y, o.z, dx, dy, dz, speed, opt); }
/** s.pops, the last S.POPN cancelled bullets: where, what it was (kind, w, r as it flew) and how it went: 'miao' | 'zhun' the 拍
    pulse · 'shot' the mutual cancel · 'soak' a heavy one broken by shots · 'bell' a bell wave · 'loop' taken by a 风环 · 'bomb'
    摇铃 · 'guard' the guard ring breaking. s.popSeq counts them; pop k sits in slot k & (S.POPN − 1), so a reader keeps its own
    cursor and reads max(cursor, s.popSeq − S.POPN) … s.popSeq − 1. Call it BEFORE shatter() changes the bullet.
    [play 8] what broke: from (a heavy body: its kind · a shard: the kind it was broken from · a light bullet: '') · color (as it
    flew) · vx vy vz (as it flew) · nx ny nz (unit: the way the blow throws the pieces, away from the wave's centre (cx,cy,cz);
    without one, along its flight) · shards (how many shard bullets it leaves in the air). */
const POPM = S.POPN - 1;
const BREAKS = { miao: 1, soak: 1, bell: 1, bomb: 1, guard: 1 }; // [play 8] what turns a heavy body into a shard
function pop(s, e, how, cx, cy, cz) {
  const o = s.pops[s.popSeq++ & POPM]; o.x = e.p.x; o.y = e.p.y; o.z = e.p.z; o.r = e.r; o.kind = e.kind; o.w = e.w; o.how = how;
  o.from = e.from || (e.w === 1 ? e.kind : ''); o.color = e.color; o.vx = e.vel.x; o.vy = e.vel.y; o.vz = e.vel.z; o.shards = e.w === 1 && BREAKS[how] === 1 ? 1 : 0; // [play 8]
  { let nx = cx === undefined ? e.vel.x : e.p.x - cx, ny = cx === undefined ? e.vel.y : e.p.y - cy, nz = cx === undefined ? e.vel.z : e.p.z - cz; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l > 1e-6) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 1; nz = 0; } o.nx = nx; o.ny = ny; o.nz = nz; }
  const D = s.duel; if (D && D.duet && ANSWER[how] === 1) D.duet.answered++; // [hooks]
}
/** s.pulses: a strike's shell where it was struck ({x, y, z, r, max, age, kind: 'miao' | 'zhun' | 'san'}); the sim ages and drops them. */
function pushPulse(s, kind, r) { const P = s.p.pos, U = s.pulses; if (U.length < 8) U.push({ x: P.x, y: P.y, z: P.z, r, max: kind === 'san' ? 0.3 : 0.42, age: 0, kind }); }
/** Heavy → light shard drifting away from (cx,cy,cz), harmless for 0.8 s (longer than the strike's shell lives, 0.42 s: the wave has
    passed before a piece can hurt). [play 8] The shard remembers what broke: e.from (kind), e.fromR (its radius), e.color (its colour, kept). */
function shatter(e, cx, cy, cz) {
  e.from = e.from || e.kind; e.fromR = e.r; e.held = 0; // [play 8] · [arts]
  const dx = e.p.x - cx, dy = e.p.y - cy, dz = e.p.z - cz, l = Math.hypot(dx, dy, dz) || 1, K = B.kind('shard');
  const sp = DUEL.shardSpeed / l, keep = e.orb > 0 ? 0 : 0.15;
  e.vel.x = e.vel.x * keep + dx * sp; e.vel.y = e.vel.y * keep + dy * sp; e.vel.z = e.vel.z * keep + dz * sp;
  e.kind = 'shard'; e.w = K.w; e.r = K.r; e.ttl = Math.max(K.ttl, DUEL.shardTtl); e.grace = DUEL.shardGrace; // long enough to be gathered by a loop
  e.orb = 0; e.guard = false; e.hard = false; e.acc = 0; e.grav = 0; e.turn = 0; e.delay = 0; e.near = false; e.swept = false; e.soak = 0; e.gid = 0; // (gid: no longer one of a time-locked wave)
}
/** [hooks] Body k's ring breaks as a whole: its bullets pop 'guard' and shatter outward; back after ring.back s (body alive). */
function breakRing(s, k, how) {
  const D = s.duel, b = D && D.bodies[k]; if (!b || !b.on || !b.ringUp) return;
  for (const e of s.enemy) if (e.guard && e.ob === k) { pop(s, e, 'guard', b.x, b.y, b.z); shatter(e, b.x, b.y, b.z); }
  b.ringUp = false; b.ringDown = b.ring && b.ring.back !== undefined ? b.ring.back : DUEL.guardBack;
  if (k === D.gb) { D.guardUp = false; D.guardDown = b.ringDown; }
  emit(s, 'ring.break:' + (how || 'rule'));
  if (D.R && D.R.broke) D.R.broke(D.ctx, b, how || 'rule', true);
}
/** The guard ring(s) around her break (skim, bell wave, 摇铃): every ring of a body that follows the keeper. */
function breakGuard(s, how) {
  const D = s.duel; if (!D) return;
  for (let k = 0; k < D.nb; k++) { const b = D.bodies[k]; if (b.on && b.oc === -1 && b.ringUp) breakRing(s, k, how || 'skim'); }
}
/** [hooks] Remove body k (its ring bullets shatter, its links go): how = 'wave' 'skim' 'bomb' 'shot' 'life' 'rule'. */
function killBody(s, k, how) {
  const D = s.duel, b = D && D.bodies[k]; if (!b || !b.on) return;
  for (const e of s.enemy) if (e.ob === k && e.guard) { pop(s, e, 'guard', b.x, b.y, b.z); shatter(e, b.x, b.y, b.z); }
  b.on = false; b.ringUp = false;
  for (let i = 0; i < D.nl; i++) { const L = D.links[i]; if (L.on && (L.a === k || L.b === k)) L.on = false; }
  if (k === D.gb) { D.gb = -1; D.guardUp = false; }
  if (D.target === k) D.target = -1;
  if (how !== 'quiet') { emit(s, 'body.break:' + how); if (s.effects.length < 200) pushFx(s, b, b.r + 3, B.kind(b.kind).color, 0.6); if (D.R && D.R.broke) D.R.broke(D.ctx, b, how, false); }
}
/** [hooks] A new body (see ST.newBody for the fields; o overrides them). null when all 64 are in use. */
function addBody(s, o) {
  const D = s.duel; let b = null;
  for (let i = 0; i < ST.CAP.bodies; i++) if (!D.bodies[i].on) { b = D.bodies[i]; break; }
  if (!b) return null;
  ST.resetBody(b);
  if (o) for (const k of ST.BODY_KEYS) if (o[k] !== undefined) b[k] = o[k];
  b.on = true; b.ringUp = false; b.ringDown = o && o.ringDown !== undefined ? o.ringDown : 0;
  if (b.oc === -1 && !b.orb) { const p = s.boss.pos; if (o.x === undefined) { b.x = p.x; b.y = p.y; b.z = p.z; } }
  if (b.i + 1 > D.nb) D.nb = b.i + 1;
  return b;
}
/** [hooks] A link between bodies a and b (indices or bodies): radius r, harm (slow contact hurts). null when 256 are in use. */
function addLink(s, a, b, o) {
  const D = s.duel; let L = null;
  for (let i = 0; i < ST.CAP.links; i++) if (!D.links[i].on) { L = D.links[i]; break; }
  if (!L) return null;
  L.on = true; L.a = typeof a === 'number' ? a : a.i; L.b = typeof b === 'number' ? b : b.i;
  L.r = (o && o.r) || 0.6; L.kind = (o && o.kind) || 'silk'; L.tag = (o && o.tag) || 0; L.harm = !(o && o.harm === false);
  if (L.i + 1 > D.nl) D.nl = L.i + 1;
  return L;
}
function breakLink(s, i, how) {
  const D = s.duel, L = D.links[i]; if (!L.on) return;
  L.on = false; emit(s, 'link.break:' + how);
  const A = D.bodies[L.a], Bb = D.bodies[L.b];
  if (s.effects.length < 200) s.effects.push({ p: v((A.x + Bb.x) / 2, (A.y + Bb.y) / 2, (A.z + Bb.z) / 2), r: 3, color: B.kind(L.kind).color, life: 0.4, max: 0.4 });
  if (D.R && D.R.cut) D.R.cut(D.ctx, L, how);
}
/** [hooks] Spawn body b's ring: ring.n hard bullets orbiting it at ring.r (plane + ring.y), n + gap slots, ring.w rad/s. */
function spawnRing(s, b) {
  const R = b.ring, n = R.n || 7, slots = n + (R.gap || 1), ph = R.phase || 0, o = b.oc === -1 && !b.orb ? s.boss.pos : b;
  hookOff++;
  for (let i = 0; i < n; i++) spawn(s, R.kind, o, 1, 0, 0, 0, { orb: R.r || 6, oa: ph + i * TAU / slots, ow: R.w !== undefined ? R.w : 0.9, oy: R.y || 0, guard: true, hard: true, ttl: 1e9, ob: b.i });
  hookOff--;
  b.ringUp = true;
}
/** 余韵: every bullet turns into a harmless drifting petal. */
function toPetals(s) {
  const K = B.kind('petal');
  for (const e of s.enemy) {
    if (e.orb > 0) { e.vel.x = Math.cos(e.oa) * 3; e.vel.y = 1; e.vel.z = Math.sin(e.oa) * 3; }
    else { e.vel.x *= 0.25; e.vel.y = e.vel.y * 0.25 + 0.6; e.vel.z *= 0.25; }
    e.kind = 'petal'; e.w = 0; e.r = K.r; e.color = K.color; e.grace = 9; e.ttl = Math.min(e.ttl, DUEL.afterglowTtl);
    e.orb = 0; e.guard = false; e.hard = false; e.acc = 0; e.grav = 0; e.turn = 0; e.delay = 0; e.flutter = 1.2; e.gid = 0;
    e.fake = false; e.ob = -1; e.lk = -1; e.from = ''; // [hooks] · [play 8]
  }
}

// ------------------------------------------------------------------ keepers + pattern helpers (ctx)
/** spec = {name, gate, piece?, time?, bpm?, dur?, lines, songs:[{name, hint, color, hp (per second of the movement), guard?, columns?, move?, voice}]} */
function define(id, spec) {
  const songs = spec.songs.map((g) => Object.assign({ hp: 14, color: '#9fe8ff', columns: false, guard: null, voice: {} }, g));
  for (const g of songs) g.rule = g.rule ? Object.assign({}, spec.rule || null, g.rule) : spec.rule || null; // [hooks] song.rule fields win over spec.rule
  keepers[id] = Object.assign({ id, lines: {} }, spec, { songs, metro: null });
  const g0 = W.gates[0];
  if (g0 && g0.boss === id) { spells.length = 0; for (const g of songs) spells.push(g); }
  return keepers[id];
}
const keeperOf = (gate) => keepers[gate && gate.boss] || keepers[Object.keys(keepers)[0]];
/** [score] The keeper of the running duel: hers, or under the twist `tide` her songs in another order (s.duel.src: which of hers each one is). */
const kOf = (s) => (s.duel && s.duel.K) || keeperOf(s.gate);
const TWIST = { mirror: 1, swift: 1, bare: 1, dusk: 1, echo: 1, tide: 1 }, TIDE = [1, 0, 2];
function tided(K) { return K.tided || (K.tided = Object.assign({}, K, { songs: TIDE.map((i) => K.songs[i]), tided: null })); }
/** [score] What a duel can be asked for besides the plain one: practice (one movement alone) · from (start at a movement) · twist. */
function asked(o, K) {
  const pr = o && o.practice !== undefined && o.practice !== null ? (typeof o.practice === 'object' ? o.practice.movement : o.practice) : -1;
  const practice = pr >= 0 ? clamp(pr | 0, 0, 2) : null, from = practice !== null ? practice : clamp((o && o.from) | 0, 0, 2);
  let twist = o && TWIST[o.twist] ? o.twist : null; if (twist === 'tide' && K.duet) twist = 'mirror';
  return { practice, from, twist };
}
/** The keeper's own piece (WB.music, when the composer's module is there), else a steady metronome chart. */
function defaultChart(K) {
  if (K.piece && WB.music && typeof WB.music.chart === 'function') {
    try { const c = WB.music.chart(K.piece); if (c && !C.validate(c)) return c; } catch (e) { /* the composer's module mid-edit: fall back */ }
  }
  return K.metro || (K.metro = C.metronome(K.bpm || 128, K.dur || 192, { id: 'metronome.' + K.id, title: K.name }));
}

const holeOf = (o, c, r) => (o.hole ? o.hole(c, r) : o.holeW > 0 && Math.abs(c - o.holeC) <= o.holeW - 1 + 0.5 && Math.abs(r - o.holeR) <= o.holeW - 1 + 0.5);
const gapOf = (o, i) => (o.gap ? o.gap(i) : o.gapN > 0 && ((((i + (o.gapAt | 0)) % o.gapN) + o.gapN) % o.gapN) < o.gapW);
function makeCtx(s) {
  const F = { fx: 0, fy: 0, fz: 1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 };
  const ctx = {
    s, n: 0, t: 0, song: null, index: 0, rate: 1, F,
    get boss() { return s.boss; }, get p() { return s.p; },
    /** Aim frame from `o` (default: the keeper) toward the traveller: f forward, r right, u up (shared object). */
    frame(o) {
      const a = o || s.boss.pos, P = s.p.pos;
      let fx = P.x - a.x, fy = P.y - a.y, fz = P.z - a.z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
      let ax = 0, ay = 1; const az = 0; if (Math.abs(fy) > 0.96) { ax = 1; ay = 0; }
      let rx = ay * fz - az * fy, ry = az * fx - ax * fz, rz = ax * fy - ay * fx; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
      F.fx = fx; F.fy = fy; F.fz = fz; F.rx = rx; F.ry = ry; F.rz = rz;
      F.ux = fy * rz - fz * ry; F.uy = fz * rx - fx * rz; F.uz = fx * ry - fy * rx;
      if (s.duel && s.duel.twist === 'mirror') { F.rx = -rx; F.ry = -ry; F.rz = -rz; } // [score] left is right
      return F;
    },
    /** One bullet along frame components (a·f + b·r + c·u) of the last frame(). */
    shot(kind, a, b, c, speed, opt, o) {
      const q = o || s.boss.pos;
      return spawnAt(s, kind, q.x, q.y, q.z, F.fx * a + F.rx * b + F.ux * c, F.fy * a + F.ry * b + F.uy * c, F.fz * a + F.rz * b + F.uz * c, speed, opt);
    },
    fire(kind, o, d, speed, opt) { return spawn(s, kind, o || s.boss.pos, d.x, d.y, d.z, speed, opt); },
    /** Ring of n around 'up' (default): horizontal, lift = y slope, wave = lift·sin 2a; around 'aim': a cone toward the
        traveller (cone = forward share, spread = radial share). Gaps: gap(i) → true, or numbers gapN / gapW / gapAt. */
    ring(kind, o) {
      const n = o.n || 16, ph = o.phase || 0, org = o.origin || s.boss.pos; let k = 0;
      if (o.around === 'aim') ctx.frame(o.origin);
      const mir = s.duel && s.duel.twist === 'mirror' ? -1 : 1; // [score]
      for (let i = 0; i < n; i++) {
        if (gapOf(o, i)) continue;
        const a = mir * (ph + i * TAU / n);
        if (o.around === 'aim') { const cone = o.cone !== undefined ? o.cone : 0.9, sp = o.spread !== undefined ? o.spread : 0.5; ctx.shot(kind, cone, Math.cos(a) * sp, Math.sin(a) * sp, o.speed, o.opt, o.origin); }
        else spawnAt(s, kind, org.x, org.y, org.z, Math.cos(a), (o.lift || 0) + (o.wave || 0) * Math.sin(2 * a), Math.sin(a), o.speed, o.opt);
        k++;
      }
      return k;
    },
    /** Fan of n across `spread` radians around the aim, one per entry of `rows` (vertical offsets). */
    fan(kind, o) {
      ctx.frame(o.origin); const n = o.n || 5, sp = o.spread || 0.6, rows = o.rows || ROW0; let k = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < rows.length; j++) { const t = n > 1 ? i / (n - 1) - 0.5 : 0; ctx.shot(kind, 1, Math.tan(t * sp), rows[j], o.speed, o.opt, o.origin); k++; }
      return k;
    },
    /** Fibonacci sphere of n. */
    sphere(kind, o) {
      const n = o.n || 32, ph = o.phase || 0, org = o.origin || s.boss.pos;
      for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = ph + i * 2.39996; spawnAt(s, kind, org.x, org.y, org.z, Math.cos(a) * r, y, Math.sin(a) * r, o.speed, o.opt); }
      return n;
    },
    /** Wall of cols×rows (rowsN) bullets across the aim, `spacing` m apart; hole(c, r) → true, or holeC / holeR / holeW, leaves a gap. */
    curtain(kind, o) {
      ctx.frame(o.origin); const cols = o.cols || 9, rows = o.rowsN || (typeof o.rows === 'number' ? o.rows : 5), d = o.spacing || 2.4, org = o.origin || s.boss.pos; let k = 0;
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        if (holeOf(o, c, r)) continue;
        const x = (c - (cols - 1) / 2) * d, y = (r - (rows - 1) / 2) * d;
        spawnAt(s, kind, org.x + F.rx * x + F.ux * y, org.y + F.ry * x + F.uy * y, org.z + F.rz * x + F.uz * y, F.fx, F.fy, F.fz, o.speed, o.opt); k++;
      }
      return k;
    },
    /** Guard ring: n bullets orbiting the keeper at radius r in her plane (+y), n + gap slots so `gap` slots stay open; w rad/s. Hard. */
    guard(kind, o) {
      const n = o.n || 7, slots = n + (o.gap || 1), ph = o.phase || 0;
      for (let i = 0; i < n; i++) spawn(s, kind, s.boss.pos, 1, 0, 0, 0, { orb: o.r || 6, oa: ph + i * TAU / slots, ow: o.w || 0.9, oy: o.y || 0, guard: true, hard: true, ttl: 1e9 });
      return n;
    },
    later(sec, fn) { s.duel.queue.push({ t: s.duel.t + sec, fn }); },
    say(key) { const k = kOf(s); if (k.lines[key]) tell(s, k.lines[key], 4); },
    // ---- [hooks] the rule's hands (docs/api/duel.md §rules)
    /** the rule's own state (plain numbers / typed arrays; made in rule.start) */
    get st() { return s.duel.st; }, set st(x) { s.duel.st = x; },
    get duel() { return s.duel; }, get air() { return s.duel.air; }, get sight() { return s.duel.sight; },
    get bodies() { return s.duel.bodies; }, get links() { return s.duel.links; }, get wake() { return s.wake; },
    /** The traveller takes one hit (her i-frames respected). → true if it landed. */
    /* [play 8] o = where it came from {x, y, z} (default: her): the side of the hit */
    hurt(o) { if (s.p.inv > 0 || s.phase !== 'fight') return false; const q = o || s.boss.pos, P = s.p.pos; hurtPlayer(s, P.x, P.y, P.z, P.x - q.x, P.y - q.y, P.z - q.z); return true; },
    /** Damage the keeper from a source (shot petal skim bind bomb echo, or your own word); gated by rule.hurt. */
    damage(dmg, src) { hurtBoss(s, dmg, src || 'rule'); },
    /** Cancel bullet e with a `how` (a pop the renderer shows); it leaves at the next bullet step. */
    cancel(e, how) { if (e.dead) return; pop(s, e, how || 'rule'); e.dead = true; },
    remap, twin(e, level) { return twin(s, e, level); },
    body(o) { return addBody(s, o); }, unbody(b, how) { killBody(s, typeof b === 'number' ? b : b.i, how || 'rule'); },
    breakRing(b, how) { breakRing(s, typeof b === 'number' ? b : b.i, how || 'rule'); },
    link(a, b, o) { return addLink(s, a, b, o); }, unlink(l, how) { breakLink(s, typeof l === 'number' ? l : l.i, how || 'rule'); },
    /** Put bullet e on link L (index or link): it slides at `speed` m/s from end a (dir 1) or b (dir −1), then flies on. */
    onLink(e, L, speed, dir) { const li = typeof L === 'number' ? L : L.i; e.lk = li; e.lt = dir < 0 ? 1 : 0; e.ls = (dir < 0 ? -1 : 1) * Math.abs(speed); e.gid = 0; },
    openSight(x, y, z, r, sec) { ST.openSight(s.duel.sight, x, y, z, r, sec); },
    gust(k, x, y, z, r, vx, vy, vz) { ST.setGust(s.duel.air, k, x, y, z, r, vx, vy, vz); },
    calm(k, x, z, r) { ST.setCalm(s.duel.air, k, x, z, r); },
    airAt(x, y, z, out) { return ST.airAt(s.duel.air, x, y, z, out); },
    /** Wake point k (0 = newest) → out {x, y, z, t}; false past the end. The wake exists while she rides the wind. */
    wakePoint(k, out) { const w = s.wake, N = w.x.length; if (k >= w.n) return false; const j = (w.head - k + N) % N; out.x = w.x[j]; out.y = w.y[j]; out.z = w.z[j]; out.t = w.t[j]; return true; },
    /** Aim the traveller's lock and shots at body b (a clone, a sun …); −1 = the keeper. */
    aimAt(b) { s.duel.target = typeof b === 'number' ? b : b ? b.i : -1; },
  };
  return ctx;
}
const ROW0 = [0];

// ------------------------------------------------------------------ duel lifecycle: the duel = the track
/** o = {chart?, track?}: no chart → the keeper's piece (WB.music.chart(spec.piece)), without WB.music a metronome. */
function startDuel(s, gate = W.gates[0], o) {
  if (s.phase !== 'explore') return;
  if (gate && gate.boss && !keepers[gate.boss]) return; // [ways] a keeper without a definition waits at her gate: nothing starts
  if (gate && gate.need && !(s.lit && s.lit.has(gate.need))) return; // [duelsC] a gate that waits for a flag (moonhall: moon.arrived)
  const K0 = keeperOf(gate), Bt = s.beat, ask = asked(o, K0), K = ask.twist === 'tide' ? tided(K0) : K0; // [score] ask
  if (o && profiles[o.difficulty]) s.mode = o.difficulty; // [score] a tier belongs to its song (the shell gives the world its own back)
  s.lastDuel = { gate: gate && gate.id, o: o ? Object.assign({}, o) : {}, x: s.p.pos.x, y: s.p.pos.y, z: s.p.pos.z, yaw: s.p.yaw }; // [score] retry
  let chart = o && o.chart; if (!chart || C.validate(chart)) chart = defaultChart(K);
  const ambient = Bt && Bt.on ? { chart: Bt.chart, t: Bt.t, loop: Bt.loop ? { t0: Bt.loop0, t1: Bt.loop1 } : false } : null;
  s.phase = 'fight'; s.gate = gate; s.enemy = []; s.friendly = []; s.warnings = []; s.warning = null;
  const p = s.p;
  s.boss = { id: K.id, name: K.name, pos: { ...gate.spawn }, vel: v(), hp: 1, max: 1, song: 0, spell: 0, songs: Math.min(K.songs.length, chart.songs.length), time: 0, limit: 1,
    hit: 0, bound: 0, bindCool: 0, skimCool: 0, gate: gate.id };
  s.duel = { id: K.id, gate: gate.id, song: 0, grades: [], state: 'intro', t: 0, clean: true, queue: [], seq: 0, fired: 0,
    guardDown: 0, guardUp: false, fire: 0, slot: -1, ctx: null, pf: null, dmg: { shot: 0, petal: 0, skim: 0, bind: 0, bomb: 0, echo: 0 }, hits: 0, songT: [], age: 0,
    pos: { ...gate.spawn }, chart, track: (o && o.track) || chart.id, ambient, broken: [false, false, false], time: ask.twist === 'dusk' ? 0 : K.time,
    K, src: ask.twist === 'tide' ? TIDE : null, practice: ask.practice, from: ask.from, twist: ask.twist, lesson: null, charge0: s.p.charge, echoAt: 0, // [score]
    cancel: 0, echoes: 0, teach: 0, teachAt: 0,
    R: null, st: null, gb: -1, target: -1, linkCool: 0, nShot: 0, nCover: 0, nClone: 0, duet: K.duet ? { answered: 0, a0: 0, h0: 0, ratio: [] } : null, // [hooks]
    enc: null, encS: [0, 0, 0], mended: [false, false, false], // [play]
    lastHit: { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, t: -1e9 }, // [play 8] the last hit: where it struck her, the way it flew (unit), s.clock (one object, reused; −1e9 = none yet)
    notes: 0, noteK: 0, noteDmg: 0, // [play 8] 还谱: gathered notes still to give back · per strike · hp each
    vain: 0, vainT: -1e9, vainD: 0, turnT: -1e9, fireT: -1e9, dmgT: -1e9, hintT: -1e9, floor: 0, hush: 0 }; // [duels] 7a floor: hp the ring cannot be worn below (> 0 on) · hush: song time until which she births nothing // [play] trying in vain (s) · last turned hit · last volley · last damage dealt · last repeated hint the encore (src/sim/encore.js): its state, best share per movement, heart mended
  Object.assign(s.duel, ST.create()); // [hooks] air · sight · bodies · links
  s.duel.ctx = makeCtx(s);
  if (s.arts) WB.arts.start(s); // [arts] s.duel.folds, s.duel.fold
  s.focusTarget = s.duel.pos;
  p.hp = profiles[s.mode].hp; p.lane = null;
  if (ask.twist === 'bare') p.charge = 0; // [score]
  const t0 = ask.from > 0 ? chart.songs[ask.from].t0 : 0; // [score] from
  WB.beat.reset(s); WB.beat.attach(s, chart, { t: t0 });
  WB.perform.start(s, chart, K);
  { const R0 = K.songs[0].rule; if (R0 && R0.start) { s.duel.R = R0; R0.start(s.duel.ctx); } } // [hooks] the rule makes its state
  setSong(s, ask.from);
  if (K.lines.greet && !ask.from) tell(s, K.lines.greet, 4); // [score] ask.from
  emit(s, 'start'); emit(s, 'track.start');
  if (WB.score && WB.score.begin) { WB.score.begin(s, t0); if (WB.score.lessonFor(s, o)) WB.score.lessonStart(s); } // [score] the run · her first duel opens with call and answer
}
const songEv = ['song:0', 'song:1', 'song:2'];
function setSong(s, i) {
  const K = kOf(s), g = K.songs[i], b = s.boss, D = s.duel, G = D.chart.songs[i], len = G.t1 - G.t0;
  b.song = b.spell = i; b.hp = b.max = Math.max(1, Math.round(g.hp * len)); b.time = Math.max(0, s.beat.t - G.t0); b.limit = len;
  D.song = i; D.state = i === 0 && s.beat.t < DUEL.intro ? 'intro' : 'play'; D.clean = true;
  D.guardDown = 0; D.guardUp = false; s.cleared = i;
  // [hooks] the guard of the old movement goes (its body and ring, silently); a song.guard is a ring on a body that follows her
  for (const e of s.enemy) if (e.guard && (e.ob === D.gb || e.ob < 0)) { e.dead = true; }
  if (s.enemy.some((e) => e.dead)) { let n = 0; for (const e of s.enemy) if (e.dead) pool.push(e); else s.enemy[n++] = e; s.enemy.length = n; }
  if (D.gb >= 0) { D.bodies[D.gb].on = false; D.gb = -1; } // (step makes the new movement's guard body)
  if (D.duet) { D.duet.a0 = D.duet.answered; D.duet.h0 = D.hits; }
  D.R = g.rule || null; D.vain = 0; D.hintT = -1e9; D.floor = 0; D.hush = 0; // [play] · [duels] 7a
  { const p = s.p, B = s.beat, E = D.enc, cap = DUEL.carry * B.meter * B.len; // [play 8]
    if (i > 0 && p.harmony > 0) { p.harmony = Math.min(p.harmony, cap); s.bt.carried = true; } // (an on-beat act clears the flag: WB.beat.act)
    const got = i > 0 && E && !E.on && E.song === i - 1 && E.end > s.clock - 0.5 ? E.got : 0;
    D.notes = got; D.noteK = Math.max(1, Math.ceil(got / DUEL.noteStrikes)); D.noteDmg = got ? b.max * DUEL.noteHp * E.share / got : 0; }
  if (s.arts) WB.arts.song(s); // [arts]
  emit(s, songEv[i] || 'song:' + i);
  if (D.R && D.R.song) D.R.song(D.ctx, D.src ? D.src[i] : i); // [score] src
  if (D.twist === 'dusk' && (!D.sight.on || D.sight.range > DUEL.dusk)) { D.sight.on = true; D.sight.range = DUEL.dusk; D.sight.soft = 12; } // [score]
  if (D.state === 'play') { tell(s, g.hint, 5); D.teachAt = D.t + DUEL.teach; }
}
/** hp 0 before the movement ends: break (or harmony), then 余韵 until the movement's end. */
function breakSong(s) {
  const K = kOf(s), D = s.duel, b = s.boss, p = s.p, j = D.song, grade = D.clean ? 'harmony' : 'break';
  D.grades[j] = grade; D.songT[j] = b.time; D.broken[j] = true;
  if (D.practice === null) keepGrade(s, s.gate.id, j, grade); // [score] practice keeps nothing
  emit(s, 'song.end:' + grade);
  p.charge = Math.min(3, p.charge + 1);
  WB.perform.silence(s, j); toPetals(s); D.guardUp = false; D.guardDown = 1e9;
  for (let k = 0; k < D.nb; k++) { const q = D.bodies[k]; q.ringUp = false; q.ringDown = 1e9; } // [hooks] no ring in 余韵
  if (D.R && D.R.songEnd) D.R.songEnd(D.ctx, j, grade);
  D.state = 'afterglow'; b.hp = 0; b.bound = 0;
  pushFx(s, b.pos, 12, K.songs[j].color, 0.8);
  if (K.lines.bow) tell(s, K.lines.bow, 4);
  emit(s, 'afterglow');
  if (WB.encore) WB.encore.start(s); // [play] 循音: ≥ 6 s left → the rest of the section is the encore
}
/** The movement's section of the track is over: pass if not yet graded, then the next movement or the end of the track. */
function endMovement(s) {
  const K = kOf(s), D = s.duel, b = s.boss, p = s.p, j = D.song;
  if (D.enc && D.enc.on) WB.encore.end(s); // [play] the encore ends with its section
  if (!D.broken[j]) {
    let grade = 'pass';
    if (D.duet) { // [hooks] duet: the grade is what was answered in time
      const a = D.duet.answered - D.duet.a0, h = D.hits - D.duet.h0;
      const r = D.R && D.R.grade ? D.R.grade(D.ctx, j, a, h) : a / Math.max(1, a + DUEL.duetHit * h); // [duelsC] rule.grade(c, j, answered, hits) → share 0…1 (the duet's own measure)
      D.duet.ratio[j] = r; grade = a >= DUEL.duetMin && r >= DUEL.duetHarmony && !h ? 'harmony' : a >= DUEL.duetMin && r >= DUEL.duetBreak ? 'break' : 'pass';
    }
    D.grades[j] = grade; D.songT[j] = b.time; if (D.practice === null) keepGrade(s, s.gate.id, j, grade); /* [score] */ emit(s, 'song.end:' + grade);
    p.charge = Math.min(3, p.charge + 1);
    for (const e of s.enemy) { e.grace = 9; e.ttl = Math.min(e.ttl, 0.6); e.orb = 0; e.guard = false; e.hard = false; e.ob = -1; e.lk = -1; e.fake = false; }
    for (let k = 0; k < D.nb; k++) { const q = D.bodies[k]; if (q.ringUp) { q.ringUp = false; q.ringDown = q.ring && q.ring.back !== undefined ? q.ring.back : DUEL.guardBack; } } // [hooks]
    pushFx(s, b.pos, 12, K.songs[j].color, 0.8);
    if (D.R && D.R.songEnd) D.R.songEnd(D.ctx, j, grade);
  }
  if (j + 1 < b.songs && D.practice === null) { setSong(s, j + 1); return; } // [score] practice ends with its movement
  trackEnd(s);
}
function trackEnd(s) {
  const K = kOf(s), D = s.duel, b = s.boss, p = s.p, bt = s.bt, whole = D.practice === null && !D.from; // [score] whole: the piece from its first bar
  b.hp = 0; s.phase = 'win'; s.winTime = 0; if (whole) s.won.add(s.gate.id); s.wonGate = s.gate.id; s.focusTarget = null;
  s.record = { seconds: D.age, graze: p.graze, bells: armedBells(s).length, hp: p.hp, grades: D.grades.slice(),
    track: D.track, keeper: K.id, mode: s.mode, miao: bt.count.miao, zhun: bt.count.zhun, san: bt.count.san, combo: p.comboMax, encore: D.encS.slice() }; // [play] encore: best share per movement
  if (D.practice !== null) s.record.practice = D.practice; if (D.from && D.practice === null) s.record.from = D.from; if (D.twist) s.record.twist = D.twist; // [score]
  if (D.twist === 'bare') p.charge = D.charge0;
  if (whole) I.keepRecord(s, s.record);
  if (s.score) WB.score.finish(s); // [score] record.review, the best run
  if (K.lines.win) tell(s, K.lines.win, 8);
  pushFx(s, b.pos, 17, '#ffd3ab', 1.6);
  restoreBeat(s);
  if (D.R && D.R.end) D.R.end(D.ctx, 'win'); // [hooks]
  if (s.arts && whole) WB.arts.won(s, K.id); // [arts] what she teaches
  emit(s, 'track.end'); if (whole) emit(s, 'win'); // [score] whole
}
/** Back to the ambient piece that was playing before the duel (or no beat). */
function restoreBeat(s) {
  const a = s.duel && s.duel.ambient;
  if (a && a.chart) WB.beat.attach(s, a.chart, { t: a.t, loop: a.loop || true }); else WB.beat.detach(s);
  const p = s.p; p.harmony = 0; p.res = 0; p.resT = 0;
}
function clearDuel(s) {
  if (s.duel && s.duel.R && s.duel.R.end) s.duel.R.end(s.duel.ctx, 'leave'); // [hooks]
  if (s.duel) restoreBeat(s);
  if (s.duel && s.duel.twist === 'bare') s.p.charge = s.duel.charge0; // [score]
  s.phase = 'explore'; s.boss = null; s.gate = null; s.duel = null; s.enemy = []; s.friendly = []; s.warnings = []; s.warning = null; s.focusTarget = null; s.score = null; // [score] s.score
}
/** Leaving the leash ends the duel without a result. */
function retreat(s) {
  emit(s, 'track.end');
  clearDuel(s);
  s.p.hp = profiles[s.mode].hp;
  tell(s, T('note.retreat'), 5); emit(s, 'retreat');
}
/** hp 0: the wind carries the traveller to the nearest rung bell (spawn if none); the keeper resets; the track fades. No lose screen. */
const fallHit = {};
function fall(s) {
  const p = s.p, g0 = s.gate;
  emit(s, 'track.end');
  clearDuel(s);
  let best = null, bd = Infinity;
  for (const b of W.bells) { if (!s.visited.has(b.id)) continue; const d = M.range(b.pos, p.pos); if (d < bd) { bd = d; best = b; } }
  const at = best ? best.pos : W.spawn.pos;
  p.pos = { x: at.x, y: at.y + (best ? -3 : 0), z: at.z };
  for (let i = 0; i < 4; i++) { W.resolve(p.pos, 1.2, fallHit); if (!fallHit.hit) break; p.pos.x = fallHit.x; p.pos.y = fallHit.y; p.pos.z = fallHit.z; }
  p.vel = v(); p.hp = profiles[s.mode].hp; p.wind = 0; p.windOn = false; p.inv = 2; p.lane = null; s.wake.n = 0;
  s.laneAny = 8; if (g0) { p.yaw = Math.atan2(g0.arena.x - p.pos.x, g0.arena.z - p.pos.z); p.pitch = 0; } // [first15] a wind lane runs through every bell: it carried her off at 95 m/s before she had read a word. She lands looking at the gate she fell from
  if (WB.verbs) WB.verbs.onFall(s); // [play] wisps go home, the course run ends
  tell(s, best ? T('note.fall', best.name) : T('note.fall.spawn'), 5);
  emit(s, 'fall');
}
/** (x,y,z) where it struck her, (dx,dy,dz) the way what struck her was flying (any length). */
function hurtPlayer(s, x, y, z, dx, dy, dz) {
  const p = s.p, D = s.duel;
  if (D.enc && D.enc.on) return false; // [play] nothing hurts in the encore
  if (s.arts && WB.arts.shield(s, x, y, z, dx, dy, dz)) return false; // [arts] 纸人 · 纸扇 · 惊鸿 take it
  { const H = D.lastHit, l = Math.sqrt(dx * dx + dy * dy + dz * dz); H.x = x; H.y = y; H.z = z; if (l > 1e-6) { H.dx = dx / l; H.dy = dy / l; H.dz = dz / l; } else { H.dx = 0; H.dy = -1; H.dz = 0; } H.t = s.clock; s.lastHit = H; } // [play 8] set before the event; s.lastHit = the same object (the hit that fells her clears s.duel)
  if (!D.duet) p.hp--; // [hooks] duet: a hit costs no hp (it costs the grade)
  p.inv = DUEL.inv; p.wind = 0; D.clean = false; D.hits++;
  if (p.windOn) { p.windOn = false; emit(s, 'wind.down'); }
  WB.beat.hurt(s);
  pushFx(s, p.pos, 4.5, '#ff839c', 0.48); emit(s, 'hit');
  if (p.hp <= 0 && D.practice !== null) p.hp = 1; // [score] practice: she stays in the air, the hit counts
  if (p.hp <= 0) { fall(s); return true; }
  return false;
}
/** Damage to the keeper (only while a movement plays): rule.hurt may gate it by source; × resonance; × bind. Duet: no hp. */
function hurtBoss(s, dmg, src) {
  const b = s.boss, D = s.duel; if (D.state !== 'play') return;
  if (D.R && D.R.hurt && src !== 'note') { const d0 = dmg; dmg = D.R.hurt(D.ctx, dmg, src); if (d0 > 0 && !(dmg >= d0 * 0.34) && src !== 'bomb') D.turnT = s.clock; if (src === 'shot' && d0 > 0 && !(dmg >= d0 * 0.34) && !(s.clock - (D.glT || -1) < 0.1)) { D.glT = s.clock; emit(s, 'glance'); } if (!(dmg > 0)) return; } // [play] turnT: any turned hit counts as trying in vain // [hooks] · [fxduel] 6c: a turned shot (< 0.34 of it lands) glances (≤ 1 event per 0.1 s)
  if (b.bound > 0 && src !== 'note') dmg *= DUEL.bindMul;
  if (src !== 'bomb' && src !== 'bind' && src !== 'note') dmg *= WB.beat.mul(s);
  if (!D.duet) b.hp -= dmg;
  if (D.floor > 0 && b.hp < D.floor) { dmg -= D.floor - b.hp; b.hp = D.floor; } // [duels] 7a a seal: the surplus is lost
  b.hit = 0.075; D.dmg[src] = (D.dmg[src] || 0) + dmg; D.dmgT = s.clock; // [play]
}

/** [play] When shots do nothing, say what does: ~DUEL.vain s of trying in vain (hits turned away by the rule, or firing with
    no damage dealt) → the movement's answer (song.again, else its hint) again; at most every DUEL.hintEvery s, never in 和鸣
    nor in the first DUEL.hintBars bars of a movement. Event `hint`. */
function hintAgain(s, g, dt) {
  const D = s.duel, c = s.clock, p = s.p, B = s.beat;
  // [play 7b] a decaying COUNT of vain attempts: a turned hit (one per vainGap s) or vainGap s of firing that deals nothing is one
  // attempt; the count loses one every vainDecay s without a new one; the third attempt in a row brings the answer again
  if (D.turnT > D.vainT + DUEL.vainGap || (c - D.fireT < 0.5 && c - D.dmgT > DUEL.vainGap && c - D.vainT > DUEL.vainGap)) { D.vainT = Math.max(D.turnT, c - 1e-9); D.vain++; }
  else if (D.vain > 0 && c - D.vainT > DUEL.vainDecay * (1 + D.vainD)) { D.vainD++; D.vain--; }
  if (c - D.vainT <= DUEL.vainDecay) D.vainD = 0;
  if (D.vain < DUEL.vain || c - D.hintT < DUEL.hintEvery || p.harmony > 0 || s.boss.time < DUEL.hintBars * B.meter * B.len) return;
  D.vain = 0; D.hintT = c; tell(s, g.again || g.hint, 6); emit(s, 'hint');
}

// ------------------------------------------------------------------ bells: columns (铃柱)
function armedBells(s) { const g = s.gate || W.gates[0]; return W.bells.filter((b) => g.bells.includes(b.id) && s.visited.has(b.id)); }
const colX = new Float32Array(32), colZ = new Float32Array(32); let colN = 0;
function columnsOn(s) {
  colN = 0;
  if (!s.boss || !s.gate || !s.duel) return 0;
  const g = kOf(s).songs[s.boss.song];
  if (!g || !g.columns || s.duel.state !== 'play') return 0;
  const list = s.gate.bells;
  for (let i = 0; i < W.bells.length && colN < 32; i++) { const b = W.bells[i]; if (s.visited.has(b.id) && list.indexOf(b.id) >= 0) { colX[colN] = b.pos.x; colZ[colN] = b.pos.z; colN++; } }
  return colN;
}
function inColumn(x, z) {
  for (let i = 0; i < colN; i++) { const dx = x - colX[i], dz = z - colZ[i]; if (dx * dx + dz * dz < DUEL.column * DUEL.column) return true; }
  return false;
}
function columns(s) { return columnsOn(s) ? armedBells(s) : []; }
function inLane(s, p) { columnsOn(s); return inColumn(p.x, p.z); }

// ------------------------------------------------------------------ terrain envelope for bullets (skip W.inside far from any solid)
const envCache = new Map();
function envelope(gate) {
  let e = envCache.get(gate.id);
  const key = W.islands.length + W.formations.length * 1000;
  if (e && e.n === key) return e;
  const a = gate.arena, reach = a.r + 260;
  e = { n: key, minY: Infinity, maxY: -Infinity, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const grow = (x0, x1, y0, y1, z0, z1) => {
    e.minX = Math.min(e.minX, x0); e.maxX = Math.max(e.maxX, x1); e.minY = Math.min(e.minY, y0); e.maxY = Math.max(e.maxY, y1); e.minZ = Math.min(e.minZ, z0); e.maxZ = Math.max(e.maxZ, z1);
  };
  for (const isl of W.islandsNear(a.x, a.z, reach, [])) { const b = isl.bounds; grow(b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ); }
  for (const f of W.formations) for (const q of f.path || []) {
    const r = (q.r || 0) * 1.6 + 4;
    if (Math.hypot(q.x - a.x, q.z - a.z) < reach + r) grow(q.x - r, q.x + r, q.y - r, q.y + r, q.z - r, q.z + r);
  }
  for (const S of W.solids || []) if (Math.hypot(S.x - a.x, S.z - a.z) < reach) grow(S.minX, S.maxX, S.y0, S.y1, S.minZ, S.maxZ);   // [west] bullets stop on built solids (W.inside holds them)
  envCache.set(gate.id, e);
  return e;
}
const solidAt = (e, x, y, z) => !(y > e.maxY || y < e.minY || x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) && W.inside(x, y, z);
const sparkFx = (s, x, y, z, color) => { if (s.effects.length < 160) s.effects.push({ p: v(x, y, z), r: 1.4, color, life: 0.25, max: 0.25 }); };

// ------------------------------------------------------------------ loop (风环): light bullets inside → 风花, keeper inside → bind
function onLoop(s, loop) {
  const b = s.boss, E = s.enemy;
  if (!b || !s.duel) return;
  const heavy = !!(s.duel.fold && s.duel.fold.heavy); // [arts] 衔石: heavy ones too
  let count = 0, fakes = 0, train = 0; // [duels] 7a train: bullets a rule flagged `tr` taken by this loop
  for (let i = 0; i < E.length; i++) {
    const e = E[i];
    if (e.fake) { if (!e.dead && S.inLoop(loop, e.p.x, e.p.y, e.p.z)) { pop(s, e, 'fake'); e.dead = true; fakes++; } continue; } // [hooks] a loop shows phantoms for what they are
    if ((e.w === 0 || (heavy && !e.guard && !e.hard)) && e.grace < 5 && S.inLoop(loop, e.p.x, e.p.y, e.p.z)) { e.dead = true; count++; if (e.tr) train++; pop(s, e, 'loop'); }
  }
  if (fakes && !count) { let n = 0; for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.dead) pool.push(e); else E[n++] = e; } E.length = n; }
  if (fakes) emit(s, 'fake:' + fakes);
  if (count) {
    const q = WB.beat.onBeat(s, true), k = q ? WB.beat.BEAT.loopMul : 1; // closing on a downbeat gathers more
    if (q) { WB.beat.act(s, 1); emit(s, 'onbeat:loop'); }
    const total = Math.min(DUEL.petal * count, DUEL.petalCap) * k * (s.arts ? WB.arts.loopMul(s) : 1), np = Math.min(count, DUEL.petalMax), dmg = total / np;
    let n2 = 0;
    for (let i = 0; i < E.length && n2 < np; i++) {
      const e = E[i]; if (!e.dead || e.fake) continue;
      s.friendly.push({ p: { x: e.p.x, y: e.p.y, z: e.p.z }, vel: { x: e.vel.x * 0.2, y: 6, z: e.vel.z * 0.2 }, ttl: 4, damage: dmg, kind: 'petal', age: 0 });
      n2++;
    }
    let n = 0; for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.dead) pool.push(e); else E[n++] = e; } E.length = n;
  }
  loop.count = count; loop.train = train; // [duels] 7a
  if (s.arts) WB.arts.onLoop(s, loop, count); // [arts] 纸甲 · 顺风 · 花阵
  if (s.duel.state === 'play' && b.bindCool <= 0 && b.bound <= 0 && S.inLoop(loop, b.pos.x, b.pos.y, b.pos.z)) {
    b.bound = DUEL.bind + (s.arts ? s.arts.mods.bind : 0); b.bindCool = b.bound + DUEL.bindCool; loop.bound = true; // [arts] 缠丝
    const D = s.duel; let dmg = DUEL.bindHit; // [hooks] the bind's damage passes the rule's gate
    if (D.R && D.R.hurt) dmg = Math.max(0, D.R.hurt(D.ctx, dmg, 'bind') || 0);
    if (!D.duet) b.hp -= dmg; if (D.floor > 0 && b.hp < D.floor) { dmg -= D.floor - b.hp; b.hp = D.floor; } D.dmg.bind += dmg; b.hit = 0.2; // [duels] 7a floor
    pushFx(s, b.pos, 8, '#c8fff0', 0.8);
  }
  if (s.duel.R && s.duel.R.loop) s.duel.R.loop(s.duel.ctx, loop); // [hooks]
}

// ------------------------------------------------------------------ strike (拍): the pulse cancels and echoes
/** [play 8] 还谱: a strike on the beat sends the next handful of the notes she gathered in 循音 home to the keeper (kind 'note'). */
function giveBack(s, miao) {
  const D = s.duel, P = s.p.pos, b = s.boss.pos, m = Math.min(D.notes, D.noteK); D.notes -= m;
  const dx = b.x - P.x, dz = b.z - P.z, h = Math.hypot(dx, dz) || 1, rx = dz / h, rz = -dx / h;
  for (let k = 0; k < m; k++) {
    const a = m > 1 ? (k / (m - 1) - 0.5) * 2.4 : 0, sx = Math.sin(a), cy = Math.cos(a); // a fan over her head
    s.friendly.push({ p: { x: P.x + rx * sx * 2.5, y: P.y + cy * 2.5, z: P.z + rz * sx * 2.5 }, vel: { x: rx * sx * 16, y: cy * 16 + 3, z: rz * sx * 16 }, ttl: DUEL.echoTtl + 1, damage: D.noteDmg, kind: 'note', age: -k * 0.02, miao });
  }
  if (m) emit(s, 'notes');
}
const echoP = new Float32Array(WB.beat.BEAT.echoMax * 3);
/** A pulse of radius by kind around the traveller: light (not hard) bullets cancelled; heavy only by 妙 (→ shards); echoes fly home.
    auto: 和鸣's own pulse on the downbeat, not a strike of hers — a keeper's rule that waits for her strike is told so. [play 8] */
function pulse(s, kind, auto) {
  const BT = WB.beat.BEAT, p = s.p, P = p.pos, E = s.enemy, D = s.duel, miao = kind === 'miao';
  const r = (miao ? BT.pulseMiao : BT.pulseZhun) * (s.arts ? WB.arts.pulseR(s) : 1), R2 = r * r, heavy = !!(D.fold && D.fold.heavy); // [arts]
  let n = 0, ne = 0;
  for (let i = 0; i < E.length; i++) {
    const e = E[i]; if (e.hard || e.guard || e.grace > 5 || e.dead) continue;
    const dx = e.p.x - P.x, dy = e.p.y - P.y, dz = e.p.z - P.z; if (dx * dx + dy * dy + dz * dz >= R2) continue;
    if (e.fake) { pop(s, e, 'fake'); e.dead = true; continue; } // [hooks] a phantom in the shell just goes (no echo)
    if (e.w === 1 && !miao && !heavy) continue;
    if (ne < BT.echoMax) { echoP[ne * 3] = e.p.x; echoP[ne * 3 + 1] = e.p.y; echoP[ne * 3 + 2] = e.p.z; ne++; }
    pop(s, e, kind, P.x, P.y, P.z);
    if (e.w === 1 && !heavy) shatter(e, P.x, P.y, P.z); else e.dead = true;
    n++;
  }
  { let m = 0; for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.dead) pool.push(e); else E[m++] = e; } E.length = m; }
  pushFx(s, P, r, miao ? '#e6fff9' : '#a8f3ff', 0.32); pushPulse(s, kind, r);
  if (D.R && D.R.pulse) D.R.pulse(D.ctx, kind, r, !!auto); // [hooks] · [play 8] auto
  if (!auto && D.notes > 0 && D.state === 'play') giveBack(s, miao); // [play 8]
  if (!n) return 0;
  const dmg = Math.min(n * (miao ? BT.echoMiao : BT.echoZhun), BT.echoCap) / ne * (s.arts ? s.arts.mods.echo : 1);
  for (let k = 0; k < ne; k++) {
    const x = echoP[k * 3], y = echoP[k * 3 + 1], z = echoP[k * 3 + 2], ox = x - P.x, oy = y - P.y, oz = z - P.z, l = Math.hypot(ox, oy, oz) || 1;
    s.friendly.push({ p: { x, y, z }, vel: { x: ox / l * 14, y: oy / l * 14 + 4, z: oz / l * 14 }, ttl: DUEL.echoTtl, damage: dmg, kind: 'echo', age: 0, miao });
  }
  D.cancel += n; D.echoes += ne;
  emit(s, 'cancel:' + n); emit(s, 'echo:' + ne);
  return n;
}
const TV = { vel: { x: 0, y: 0, z: 0 } };
/** One volley: two shots aimed (intercept) at her. dmg each. */
function volley(s, dmg) {
  const p = s.p, D = s.duel, tb = D.target >= 0 ? D.bodies[D.target] : null, sp = DUEL.shotSpeed; // [hooks] aimed at the target body, else her
  if (tb) { TV.vel.x = tb.vx; TV.vel.y = tb.vy; TV.vel.z = tb.vz; }
  const b = tb ? TV : s.boss, bp = tb || b.pos;
  const qx = bp.x - p.pos.x, qy = bp.y - p.pos.y, qz = bp.z - p.pos.z;
  const a = b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z - sp * sp, d = qx * b.vel.x + qy * b.vel.y + qz * b.vel.z;
  const tau = clamp((-d - Math.sqrt(Math.max(0, d * d - a * (qx * qx + qy * qy + qz * qz)))) / a, 0, 1.8);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  for (let n = -1; n <= 1; n += 2) {
    const o = { x: p.pos.x + rx * n * 0.55, y: p.pos.y, z: p.pos.z + rz * n * 0.55 };
    const tx = bp.x + b.vel.x * tau - o.x, ty = bp.y + b.vel.y * tau - o.y, tz = bp.z + b.vel.z * tau - o.z, l = Math.hypot(tx, ty, tz) || 1;
    s.friendly.push({ p: o, vel: { x: tx / l * sp, y: ty / l * sp, z: tz / l * sp }, ttl: 3, damage: dmg, kind: 'shot', age: 0, dead: false });
  }
  D.fireT = s.clock; // [play]
  emit(s, 'shot');
}

// ------------------------------------------------------------------ [hooks] the stage, once per step
const ringHit = new Uint8Array(ST.CAP.bodies), airO = { x: 0, y: 0, z: 0, build: 1, calm: false };
/** A skim may reach her unless a ring that follows her is up and the pass is out of its plane (cy: her height offset at closest approach). */
function ringOpen(D, cy) {
  for (let k = 0; k < D.nb; k++) { const q = D.bodies[k]; if (q.on && q.oc === -1 && q.ringUp && Math.abs(cy - ((q.ring && q.ring.y) || 0) - (q.orb ? q.oy : 0)) >= DUEL.guardBand) return false; }
  return true;
}
function stageStep(s, dt) {
  const D = s.duel, b = s.boss, p = s.p, P = p.pos, Bd = D.bodies, idt = 1 / (dt || 1);
  let nb = 0, nShot = 0, nCover = 0, nClone = 0;
  for (let k = 0; k < D.nb; k++) {
    const q = Bd[k]; if (!q.on) continue;
    q.age += dt; q.cool = Math.max(0, q.cool - dt);
    if ((q.life -= dt) <= 0) { killBody(s, k, 'life'); continue; }
    const x0 = q.x, y0 = q.y, z0 = q.z;
    if (q.oc === -2) { q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
    else {
      const c = q.oc === -1 ? b.pos : q.oc >= 0 && Bd[q.oc].on ? Bd[q.oc] : null;
      const cx = c ? c.x : q.ocx, cy = c ? c.y : q.ocy, cz = c ? c.z : q.ocz;
      if (q.orb > 0) { q.oa += q.ow * dt; q.x = cx + Math.cos(q.oa) * q.orb; q.y = cy + q.oy; q.z = cz + Math.sin(q.oa) * q.orb; }
      else { q.x = cx; q.y = cy + q.oy; q.z = cz; }
      q.vx = (q.x - x0) * idt; q.vy = (q.y - y0) * idt; q.vz = (q.z - z0) * idt;
    }
    nb = k + 1; if (q.shot) nShot++; if (q.cover && q.r > 0) nCover++; if (q.clone) nClone++;
    // bump: the traveller cannot fly through a body; it costs her the wind (or a hit, if it harms)
    if (q.bump && q.r > 0 && !(D.enc && D.enc.on)) { // [play] no bumps in the encore
      const dx = P.x - q.x, dy = P.y - q.y, dz = P.z - q.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), R = q.r + DUEL.bodyBump;
      if (d < R) {
        const k2 = d > 1e-3 ? 1 / d : 0; P.x = q.x + (k2 ? dx * k2 : 0) * R; P.y = q.y + (k2 ? dy * k2 : 1) * R; P.z = q.z + (k2 ? dz * k2 : 0) * R;
        const vn = k2 ? (p.vel.x * dx + p.vel.y * dy + p.vel.z * dz) * k2 : 0; if (vn < 0) { p.vel.x -= dx * k2 * vn; p.vel.y -= dy * k2 * vn; p.vel.z -= dz * k2 * vn; }
        if (q.harm) { if (p.inv === 0 && hurtPlayer(s, P.x, P.y, P.z, dx, dy, dz)) return; }
        else if (q.cool <= 0) { p.wind = 0; if (p.windOn) { p.windOn = false; emit(s, 'wind.down'); } emit(s, 'bump'); q.cool = 0.4; }
      }
    }
  }
  D.nb = nb; D.nShot = nShot; D.nCover = nCover; D.nClone = nClone;
  // links: wind breaks them, slow contact hurts
  D.linkCool = Math.max(0, D.linkCool - dt);
  if (D.nl) {
    let nl = 0; const hitR = p.lock ? DUEL.hitFocus : DUEL.hitCruise;
    for (let i = 0; i < D.nl; i++) {
      const L = D.links[i]; if (!L.on) continue;
      const A = Bd[L.a], Q = Bd[L.b]; if (!A.on || !Q.on) { L.on = false; continue; }
      nl = i + 1;
      const t = ST.segT(A.x, A.y, A.z, Q.x, Q.y, Q.z, P.x, P.y, P.z), dx = A.x + (Q.x - A.x) * t - P.x, dy = A.y + (Q.y - A.y) * t - P.y, dz = A.z + (Q.z - A.z) * t - P.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (p.windOn) { if (d2 < (L.r + 1.2) * (L.r + 1.2) && D.linkCool <= 0) { breakLink(s, i, 'wind'); D.linkCool = DUEL.linkBreakCool; } }
      else if (L.harm && d2 < (L.r + hitR) * (L.r + hitR) && p.inv === 0) { if (hurtPlayer(s, P.x + dx, P.y + dy, P.z + dz, -dx, -dy, -dz)) return; }
    }
    D.nl = nl;
  }
  // sight: holes close; warnings fade with distance like bullets
  const V = D.sight;
  if (V.on) {
    for (let k = 0; k < V.n; k++) if (V.ht[k] > 0) V.ht[k] -= dt;
    const Wn = s.warnings; for (let i = 0; i < Wn.length; i++) { const w = Wn[i]; w.vis = ST.visAt(V, P.x, P.y, P.z, w.p.x, w.p.y, w.p.z); }
  }
  // bell waves: the rule hears each new one; bodies in the shell break or lose their ring
  const rings = s.rings;
  for (let r = 0; r < rings.length; r++) {
    const Rg = rings[r];
    if (Rg.r0 === 0 && D.R && D.R.wave) D.R.wave(D.ctx, Rg);
    for (let k = 0; k < D.nb; k++) {
      const q = Bd[k]; if (!q.on || !q.wave || k === D.gb) continue;
      const d = Math.hypot(q.x - Rg.x, q.y - Rg.y, q.z - Rg.z);
      if (d >= Rg.r0 - q.r && d < Rg.r + q.r) { if (q.wave === 2) killBody(s, k, 'wave'); else breakRing(s, k, 'wave'); }
    }
  }
}
/** Skims of bodies (not those that follow her: her own skim covers them). */
function skimBodies(s, dt) {
  const D = s.duel, p = s.p, P = p.pos, Bd = D.bodies;
  for (let k = 0; k < D.nb; k++) {
    const q = Bd[k]; if (!q.on || !q.skim || q.oc === -1 || q.cool > 0) continue;
    const rvx = p.vel.x - q.vx, rvy = p.vel.y - q.vy, rvz = p.vel.z - q.vz, rs = Math.hypot(rvx, rvy, rvz);
    if (rs < DUEL.skimSpeed) continue;
    const qx = P.x - q.x, qy = P.y - q.y, qz = P.z - q.z, sx = rvx * dt, sy = rvy * dt, sz = rvz * dt;
    const t = clamp((qx * sx + qy * sy + qz * sz) / (sx * sx + sy * sy + sz * sz || 1), 0, 1);
    const cx = qx - sx * t, cy = qy - sy * t, cz = qz - sz * t;
    const reach = q.ringUp ? Math.max(q.r + 1, ((q.ring && q.ring.r) || 6) - 1) : q.r + DUEL.skimR; // a ring is up: only from inside it, through its plane (the gap)
    if (Math.hypot(cx, cy, cz) >= reach) continue;
    if (q.ringUp && Math.abs(cy - ((q.ring && q.ring.y) || 0)) >= DUEL.guardBand) continue;
    q.cool = DUEL.skimCool; emit(s, 'skim.body:' + k); pushFx(s, q, q.r + 4, '#e8fff8', 0.5);
    if (D.R && D.R.skimBody) D.R.skimBody(D.ctx, q);
    if (q.skim === 2) killBody(s, k, 'skim'); else breakRing(s, k, 'skim');
  }
}
/** A homing petal / echo / shot reached the target body: a clone takes it for nothing; others by their `shot` breaker. */
function bodyTaken(s, q, o) {
  const D = s.duel;
  if (q.clone) { emit(s, 'clone'); if (D.R && D.R.clone) D.R.clone(D.ctx, q, o); return; }
  if (q.shot && (q.hp -= 1) <= 0) { if (q.shot === 2) killBody(s, q.i, 'shot'); else { breakRing(s, q.i, 'shot'); q.hp = 1; } }
}
/** A straight shot into a body with a `shot` breaker (or a clone): spent. */
function shotBody(s, o) {
  const D = s.duel, Bd = D.bodies;
  for (let k = 0; k < D.nb; k++) {
    const q = Bd[k]; if (!q.on || !(q.shot || q.clone) || k === D.target) continue;
    const dx = o.p.x - q.x, dy = o.p.y - q.y, dz = o.p.z - q.z, R = q.r + DUEL.shotR;
    if (dx * dx + dy * dy + dz * dz < R * R) { bodyTaken(s, q, o); return true; }
  }
  return false;
}

// ------------------------------------------------------------------ step
const tmpB = v();
function step(s, input, dt) {
  const p = s.p, b = s.boss, gate = s.gate, D = s.duel, A = gate.arena, K = kOf(s), ctx = D.ctx, Bt = s.beat, bt = s.bt;
  if (flat(p.pos, A) > gate.leash) { retreat(s); return; }
  D.t += dt; D.age += dt;
  b.hit = Math.max(0, b.hit - dt); b.bound = Math.max(0, b.bound - dt); b.bindCool = Math.max(0, b.bindCool - dt); b.skimCool = Math.max(0, b.skimCool - dt);
  D.fire = Math.max(0, D.fire - dt);
  // ---- the track: intro → play; the movement ends with its section of the music
  const taught = D.lesson && D.lesson.phase !== 'done' ? WB.score.lesson(s, input) : false; // [score] while she calls and the traveller answers nothing flies and the song waits
  if (D.state === 'intro' && Bt.t >= DUEL.intro && !taught) { D.state = 'play'; D.teachAt = D.t + DUEL.teach; if (D.lesson && D.lesson.word) D.queue.push({ t: D.t + 5, fn: () => tell(s, kOf(s).songs[D.song].hint, 5) }); else tell(s, K.songs[D.song].hint, 5); } // [score] after the lesson her own word comes first
  if (Bt.t >= D.chart.songs[D.song].t1 - 1e-6) { endMovement(s); if (s.phase !== 'fight') return; }
  const song = K.songs[b.song];
  b.time = Math.max(0, Bt.t - D.chart.songs[b.song].t0);
  if (D.teachAt && D.t >= D.teachAt && D.teach < 2 && !(s.noteTime > 0)) { /* [first15] never over a line that still stands: it cut her movement's own hint after 2 s */ tell(s, T(D.teach === 0 ? 'hint.strike' : 'hint.cancel'), 6); D.teach++; D.teachAt = D.teach < 2 ? D.t + 14 : 0; }
  if (D.state === 'play') hintAgain(s, K.songs[b.song], dt); // [play] trying in vain → the movement's answer again
  const play = D.state === 'play';
  // [hooks] rings: the movement's guard is a ring on a body that follows her (D.gb); any other body may carry one too
  if (song.guard && D.gb < 0 && D.state !== 'afterglow') { const gb = addBody(s, { oc: -1, r: 0, draw: false, cover: false, bump: false, wave: 1, skim: 0, bomb: 1, ring: song.guard }); if (gb) D.gb = gb.i; }
  if (play && D.gb >= 0 && !D.guardUp && (D.guardDown -= dt) <= 0) { spawnRing(s, D.bodies[D.gb]); D.guardUp = true; }
  for (let k = 0; k < D.nb; k++) { const q = D.bodies[k]; if (k !== D.gb && q.on && q.ring && play && !q.ringUp && (q.ringDown -= dt) <= 0) spawnRing(s, q); }
  for (let i = 0; i < D.queue.length; i++) { const q = D.queue[i]; if (q.t <= D.t) { D.queue.splice(i--, 1); q.fn(ctx); } }
  if (!taught) WB.perform.step(s, dt);
  // ---- keeper movement (bound or bowing in 余韵 → still)
  const ox = b.pos.x, oy = b.pos.y, oz = b.pos.z;
  if (taught) { // [score] while she teaches she stays before the traveller's eyes, and comes down on every beat
    const tx = p.pos.x + Math.sin(p.yaw) * 25 - b.pos.x, tz = p.pos.z + Math.cos(p.yaw) * 25 - b.pos.z, tl = Math.hypot(tx, tz) || 1, tv = Math.min(16, tl * 2.2) / tl;
    b.pos.x += tx * tv * dt; b.pos.z += tz * tv * dt; b.pos.y += clamp((p.pos.y + 1 + 1.8 * Math.sin(Math.PI * clamp(Bt.ph || 0, 0, 1)) - b.pos.y) * 12, -14, 14) * dt;
    const br = Math.hypot(b.pos.x - A.x, b.pos.z - A.z); if (br > A.r) { b.pos.x = A.x + (b.pos.x - A.x) * A.r / br; b.pos.z = A.z + (b.pos.z - A.z) * A.r / br; } b.pos.y = clamp(b.pos.y, A.y + 4, A.y + 70);
  } else if (b.bound <= 0 && D.state !== 'afterglow') {
    const dx = p.pos.x - b.pos.x, dz = p.pos.z - b.pos.z, dist = Math.hypot(dx, dz) || 1, ux = dx / dist, uz = dz / dist;
    ctx.t = b.time;
    if (song.move) song.move(ctx, tmpB);
    else {
      const radial = clamp((dist - DUEL.keepDist) * 0.87, -11, 15), orbit = 4.2 + Math.sin(D.age * 0.6) * 3.2;
      const calm = p.windOn ? 0.35 : 1; // she holds her ground and watches while the traveller rides the wind
      tmpB.x = (ux * radial - uz * orbit) * calm; tmpB.z = (uz * radial + ux * orbit) * calm;
      tmpB.y = clamp((p.pos.y + 6 + Math.sin(D.age * 0.8) * 4 - b.pos.y) * 1.1, -8, 8);
    }
    b.pos.x += tmpB.x * dt; b.pos.y += tmpB.y * dt; b.pos.z += tmpB.z * dt;
    const br = Math.hypot(b.pos.x - A.x, b.pos.z - A.z);
    if (br > A.r) { b.pos.x = A.x + (b.pos.x - A.x) * A.r / br; b.pos.z = A.z + (b.pos.z - A.z) * A.r / br; }
    b.pos.y = clamp(b.pos.y, A.y + 4, A.y + 70);
  } else if (D.enc && D.enc.on) WB.encore.step(s, dt); // [play] she leads the dance along the ribbon
  const idt = 1 / (dt || 1);
  b.vel.x = (b.pos.x - ox) * idt; b.vel.y = (b.pos.y - oy) * idt; b.vel.z = (b.pos.z - oz) * idt;
  stageStep(s, dt); // [hooks] bodies follow / orbit / drift, bump her, links touch her, sight holes close, new bell waves
  if (s.phase !== 'fight') return;
  const tb = D.target >= 0 && D.bodies[D.target].on ? D.bodies[D.target] : null; // [hooks] the lock follows the target body
  const ft = D.pos; ft.x = tb ? tb.x : b.pos.x; ft.y = tb ? tb.y : b.pos.y; ft.z = tb ? tb.z : b.pos.z; s.focusTarget = ft;
  if (D.R && D.R.step) { D.R.step(ctx, dt); if (s.phase !== 'fight') return; } // [hooks]
  // ---- strike + fire: a fresh press fires and (on the beat) pulses; held fire is quantised to sixteenths (eighths when faster than 0.1 s)
  const press = bt.press, canShoot = !p.windOn && !p.lane, dps = input.focus ? DUEL.focusDps : DUEL.cruiseDps;
  let sub = 4; while (sub > 1 && Bt.len / sub < DUEL.fireMin) sub >>= 1;
  const grid = Bt.len / sub, slot = Bt.i * sub + Math.floor(Bt.ph * sub);
  if (press && press !== 'none') {
    if (canShoot && slot !== D.slot) { volley(s, dps * grid / 2); D.slot = slot; } // never faster than the grid, however fast the presses
    if (press === 'miao' || press === 'zhun') pulse(s, s.arts ? WB.arts.press(s, press) : press); else if (press === 'san') pushPulse(s, 'san', 1.5);
  } else if (input.shoot && canShoot && slot !== D.slot) { volley(s, dps * grid / 2); D.slot = slot; }
  if (D.twist === 'echo') { if (press === 'miao') D.echoAt = Bt.t + Bt.len / 2; else if (D.echoAt > 0 && Bt.t >= D.echoAt) { D.echoAt = 0; pulse(s, 'zhun', true); } } // [score] every 妙 sounds once more, half a beat later
  if (D.twist === 'bare') p.charge = 0; // [score]
  if (bt.autoPulse) { bt.autoPulse = false; pulse(s, 'zhun', true); } // 和鸣: a pulse on every downbeat
  // ---- 摇铃: light bullets around vanish, heavy ones shatter
  if (input.bomb && p.charge > 0 && !(D.lesson && D.lesson.t1 > Bt.t) && !(s.arts && WB.arts.cast(s))) { // [arts] the fold she carries answers first
    p.charge--; p.inv = Math.max(p.inv, DUEL.bombInv); D.clean = false;
    const E = s.enemy, R2 = DUEL.bombR * DUEL.bombR; let n = 0, guardHit = false;
    for (let i = 0; i < E.length; i++) {
      const e = E[i], dx = e.p.x - p.pos.x, dy = e.p.y - p.pos.y, dz = e.p.z - p.pos.z;
      if (dx * dx + dy * dy + dz * dz < R2) {
        if (e.fake) { pop(s, e, 'fake'); pool.push(e); continue; } // [hooks]
        if (e.w === 1) { if (e.guard) { if (e.ob >= 0) ringHit[e.ob] = 1; else guardHit = true; } else { pop(s, e, 'bomb', p.pos.x, p.pos.y, p.pos.z); shatter(e, p.pos.x, p.pos.y, p.pos.z); } } else { pop(s, e, 'bomb', p.pos.x, p.pos.y, p.pos.z); pool.push(e); continue; }
      }
      E[n++] = e;
    }
    E.length = n;
    if (guardHit) breakGuard(s, 'bomb');
    for (let k = 0; k < D.nb; k++) { // [hooks] rings touched by the shell break; bodies that break under 摇铃 inside it break
      const q = D.bodies[k]; if (!q.on) { ringHit[k] = 0; continue; }
      if (ringHit[k]) { ringHit[k] = 0; if (q.bomb === 2) killBody(s, k, 'bomb'); else if (q.bomb === 1) breakRing(s, k, 'bomb'); continue; }
      if (q.bomb === 2 && Math.hypot(q.x - p.pos.x, q.y - p.pos.y, q.z - p.pos.z) < DUEL.bombR + q.r) killBody(s, k, 'bomb');
    }
    if (M.range(b.pos, p.pos) < DUEL.bombReach && play) hurtBoss(s, DUEL.bombHit, 'bomb');
    pushFx(s, p.pos, 27, '#c4fff2', 0.65); emit(s, 'bomb');
  }
  // ---- skim (掠击): a fast close pass while riding the wind; with a guard up only through her plane (the gap); ×1.5 on the beat
  if (play && p.windOn && b.skimCool <= 0) {
    const rvx = p.vel.x - b.vel.x, rvy = p.vel.y - b.vel.y, rvz = p.vel.z - b.vel.z, rs = Math.hypot(rvx, rvy, rvz);
    if (rs >= DUEL.skimSpeed) {
      const qx = p.pos.x - b.pos.x, qy = p.pos.y - b.pos.y, qz = p.pos.z - b.pos.z;
      const sx = rvx * dt, sy = rvy * dt, sz = rvz * dt;
      const t = clamp((qx * sx + qy * sy + qz * sz) / (sx * sx + sy * sy + sz * sz || 1), 0, 1);
      const cx = qx - sx * t, cy = qy - sy * t, cz = qz - sz * t, dmin = Math.hypot(cx, cy, cz);
      if (dmin < DUEL.skimR && ringOpen(D, cy)) {
        let dmg = Math.min(DUEL.skimCap, DUEL.skimBase + DUEL.skimK * (rs - DUEL.skimSpeed));
        const q = WB.beat.onBeat(s, false);
        if (q) { dmg *= WB.beat.BEAT.skimMul; WB.beat.act(s, 1); emit(s, 'onbeat:skim'); }
        const mul = (b.bound > 0 ? DUEL.bindMul : 1) * WB.beat.mul(s);
        hurtBoss(s, dmg, 'skim'); b.skimCool = DUEL.skimCool;
        emit(s, 'skim:' + Math.round(dmg * mul)); pushFx(s, b.pos, 6, '#e8fff8', 0.5);
        breakGuard(s);
        if (s.arts) WB.arts.onSkim(s, !!q); // [arts] 侧锋 · 踏拍
        if (D.R && D.R.skim) D.R.skim(ctx, dmg); // [hooks]
      }
    }
  }
  if (play && p.windOn && D.nb) skimBodies(s, dt); // [hooks] skimming a body: through its ring's plane, or straight at it
  if (s.arts) { WB.arts.step(s, dt, input); if (s.phase !== 'fight') return; } // [arts] the folds that are open
  const env = envelope(gate);
  // ---- friendly: shots (home within 13 m), 风花 petals and echoes (always home)
  { const F = s.friendly, bp0 = tb || b.pos; let nf = 0; // [hooks] home on the target body (a clone takes them for nothing)
    for (let i = 0; i < F.length; i++) {
      const o = F[i], homing = o.kind !== 'shot', note = o.kind === 'note', bp = note ? b.pos : bp0; // [play 8] her own tune finds her, whoever stands in the lock
      const hx = bp.x - o.p.x, hy = bp.y - o.p.y, hz = bp.z - o.p.z, hd = Math.hypot(hx, hy, hz) || 1;
      if (homing || hd < 13) {
        const sp = o.kind === 'petal' ? DUEL.petalSpeed : o.kind === 'echo' || note ? DUEL.echoSpeed : DUEL.shotSpeed, k = Math.min(1, dt * (homing ? 5 : 6));
        const vx = o.vel.x + (hx / hd * sp - o.vel.x) * k, vy = o.vel.y + (hy / hd * sp - o.vel.y) * k, vz = o.vel.z + (hz / hd * sp - o.vel.z) * k;
        const vl = Math.hypot(vx, vy, vz) || 1, ts = homing ? Math.min(sp, vl + 60 * dt) : sp;
        o.vel.x = vx / vl * ts; o.vel.y = vy / vl * ts; o.vel.z = vz / vl * ts;
      }
      if (o.age !== undefined) o.age += dt;
      const ox2 = o.p.x, oy2 = o.p.y, oz2 = o.p.z, dx = o.vel.x * dt, dy = o.vel.y * dt, dz = o.vel.z * dt;
      const tt = clamp(((bp.x - ox2) * dx + (bp.y - oy2) * dy + (bp.z - oz2) * dz) / ((dx * dx + dy * dy + dz * dz) || 1), 0, 1);
      const cx = ox2 + dx * tt - bp.x, cy = oy2 + dy * tt - bp.y, cz = oz2 + dz * tt - bp.z;
      o.p.x = ox2 + dx; o.p.y = oy2 + dy; o.p.z = oz2 + dz;
      if (cx * cx + cy * cy + cz * cz < 2.7 * 2.7) { if (tb && !note) bodyTaken(s, tb, o); else hurtBoss(s, o.damage, o.kind); continue; }
      if (!homing && D.nShot && shotBody(s, o)) continue; // [hooks] a shot into a body that shots can break
      if (!homing && solidAt(env, o.p.x, o.p.y, o.p.z)) { sparkFx(s, o.p.x, o.p.y, o.p.z, '#c8f4ff'); continue; }
      if ((o.ttl -= dt) > 0) F[nf++] = o;
    }
    F.length = nf; }
  // ---- hp 0 → break; the movement's music goes on as 余韵
  if (play && b.hp <= 0) breakSong(s);
  bulletStep(s, input, dt, env);
  if (s.score && s.phase === 'fight') WB.score.step(s, dt); // [score]
}

/** [hooks] Is (x,y,z) with radius r inside a body that gives cover? */
const cvX = new Float32Array(ST.CAP.bodies), cvY = new Float32Array(ST.CAP.bodies), cvZ = new Float32Array(ST.CAP.bodies), cvR = new Float32Array(ST.CAP.bodies);
let cvN = 0, cvX0 = 0, cvX1 = 0, cvY0 = 0, cvY1 = 0, cvZ0 = 0, cvZ1 = 0;
/** Pack this step's cover bodies (typed, with a box around them) for the bullet loop. */
function packCover(Bd, nb) {
  cvN = 0; cvX0 = cvY0 = cvZ0 = Infinity; cvX1 = cvY1 = cvZ1 = -Infinity;
  for (let k = 0; k < nb; k++) {
    const q = Bd[k]; if (!q.on || !q.cover || q.r <= 0) continue;
    cvX[cvN] = q.x; cvY[cvN] = q.y; cvZ[cvN] = q.z; cvR[cvN] = q.r + 1.2; cvN++; // + the largest bullet radius
    if (q.x - q.r < cvX0) cvX0 = q.x - q.r; if (q.x + q.r > cvX1) cvX1 = q.x + q.r; if (q.y - q.r < cvY0) cvY0 = q.y - q.r; if (q.y + q.r > cvY1) cvY1 = q.y + q.r; if (q.z - q.r < cvZ0) cvZ0 = q.z - q.r; if (q.z + q.r > cvZ1) cvZ1 = q.z + q.r;
  }
  cvX0 -= 1.2; cvY0 -= 1.2; cvZ0 -= 1.2; cvX1 += 1.2; cvY1 += 1.2; cvZ1 += 1.2;
}
function coverAt(x, y, z, r) {
  if (x < cvX0 || x > cvX1 || y < cvY0 || y > cvY1 || z < cvZ0 || z > cvZ1) return false;
  for (let k = 0; k < cvN; k++) {
    const dx = x - cvX[k], dy = y - cvY[k], dz = z - cvZ[k], R = cvR[k] - 1.2 + r;
    if (dx * dx + dy * dy + dz * dz < R * R) return true;
  }
  return false;
}
// shots of this step for the mutual cancel (typed scratch, ≤ 96)
const SN = 96, HB = 256, CELL = 4, hHead = new Int16Array(HB), hNext = new Int16Array(SN * 8), hShot = new Int16Array(SN * 8), sx0 = new Float32Array(SN), sy0 = new Float32Array(SN), sz0 = new Float32Array(SN), sdx = new Float32Array(SN), sdy = new Float32Array(SN), sdz = new Float32Array(SN), sil = new Float32Array(SN), sidx = new Int16Array(SN), sdead = new Uint8Array(SN);
function bulletStep(s, input, dt, env) {
  const p = s.p, b = s.boss, E = s.enemy, P = p.pos, rings = s.rings, nr = rings.length, F = s.friendly;
  const hitR = input.focus ? DUEL.hitFocus * (s.arts ? s.arts.mods.hit : 1) : DUEL.hitCruise, windOn = p.windOn; // [arts] 定睛
  const sp = p.speed > 0.5 ? p.speed : 1, ux = p.vel.x / sp, uy = p.vel.y / sp, uz = p.vel.z / sp;
  columnsOn(s);
  const playerSafe = colN > 0 && inColumn(P.x, P.z);
  // shots this step: segment (back along their velocity) and a box around them
  let ns = 0, bx0 = Infinity, by0 = Infinity, bz0 = Infinity, bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity;
  for (let i = 0; i < F.length && ns < SN; i++) {
    const o = F[i]; if (o.kind !== 'shot') continue;
    const dx = o.vel.x * dt, dy = o.vel.y * dt, dz = o.vel.z * dt, x0 = o.p.x - dx, y0 = o.p.y - dy, z0 = o.p.z - dz;
    sx0[ns] = x0; sy0[ns] = y0; sz0[ns] = z0; sdx[ns] = dx; sdy[ns] = dy; sdz[ns] = dz; sil[ns] = 1 / ((dx * dx + dy * dy + dz * dz) || 1); sidx[ns] = i; sdead[ns] = 0;
    bx0 = Math.min(bx0, x0, o.p.x); by0 = Math.min(by0, y0, o.p.y); bz0 = Math.min(bz0, z0, o.p.z); bx1 = Math.max(bx1, x0, o.p.x); by1 = Math.max(by1, y0, o.p.y); bz1 = Math.max(bz1, z0, o.p.z);
    ns++;
  }
  const pad = 1.6; bx0 -= pad; by0 -= pad; bz0 -= pad; bx1 += pad; by1 += pad; bz1 += pad;
  // a small spatial hash: each shot's swept segment (+ 1.2 m) goes into every 4 m cell it touches; a bullet reads one cell
  let hn = 0;
  if (ns) {
    hHead.fill(-1);
    for (let q = 0; q < ns; q++) {
      const xa = sx0[q], ya = sy0[q], za = sz0[q], xb = xa + sdx[q], yb = ya + sdy[q], zb = za + sdz[q], r = 1.2;
      const i0 = Math.floor((Math.min(xa, xb) - r) / CELL), i1 = Math.floor((Math.max(xa, xb) + r) / CELL);
      const j0 = Math.floor((Math.min(ya, yb) - r) / CELL), j1 = Math.floor((Math.max(ya, yb) + r) / CELL);
      const k0 = Math.floor((Math.min(za, zb) - r) / CELL), k1 = Math.floor((Math.max(za, zb) + r) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
        if (hn >= SN * 8) break;
        const h = ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) & (HB - 1);
        hShot[hn] = q; hNext[hn] = hHead[h]; hHead[h] = hn; hn++;
      }
    }
  }
  let n = 0, ploughs = 0, hurt = false, shards = 0, guardHit = false, cancels = 0, shotsGone = 0, fakes = 0;
  const bx = b.pos.x, by = b.pos.y, bz = b.pos.z;
  // [hooks] the stage this step: bodies (orbit centres, cover), links (bullets on them), air (light drift), sight (e.vis), duet
  const D = s.duel, Bd = D.bodies, Ln = D.links, nCover = D.nCover, A = D.air, airOn = A.on, drift = A.drift, V = D.sight, duet = D.duet;
  if (nCover) packCover(Bd, D.nb);
  for (let i = 0; i < E.length; i++) {
    const e = E[i];
    if (e.dead) { pool.push(e); continue; } // [hooks] cancelled by the rule (c.cancel)
    e.age = (e.age || 0) + dt;
    if (e.grace > 0) e.grace -= dt;
    const ox = e.p.x, oy = e.p.y, oz = e.p.z;
    if (e.orb > 0) {
      e.oa += e.ow * dt;
      const q = e.ob >= 0 ? Bd[e.ob] : null; // [hooks] a ring orbits its body
      e.p.x = (q ? q.x : bx) + Math.cos(e.oa) * e.orb; e.p.y = (q ? q.y : by) + e.oy; e.p.z = (q ? q.z : bz) + Math.sin(e.oa) * e.orb;
    } else if (e.lk >= 0) { // [hooks] sliding along a link, then flying on
      const L = Ln[e.lk], Q0 = Bd[L.a], Q1 = Bd[L.b];
      if (!L.on || !Q0.on || !Q1.on) e.lk = -1;
      else {
        const lx = Q1.x - Q0.x, ly = Q1.y - Q0.y, lz = Q1.z - Q0.z, ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1;
        e.lt += e.ls * dt / ll;
        e.vel.x = lx / ll * e.ls; e.vel.y = ly / ll * e.ls; e.vel.z = lz / ll * e.ls;
        if (e.lt > 1 || e.lt < 0) { e.lk = -1; e.lt = e.lt > 1 ? 1 : 0; } // off the end: it flies on with that velocity
        e.p.x = Q0.x + lx * e.lt; e.p.y = Q0.y + ly * e.lt; e.p.z = Q0.z + lz * e.lt;
      }
    } else {
      if (e.delay > 0 && (e.delay -= dt) <= 0 && e.aim > 0) {
        const ax = P.x - ox, ay = P.y - oy, az = P.z - oz, al = Math.hypot(ax, ay, az) || 1, k = e.aim * profiles[s.mode].velocity / al;
        e.vel.x = ax * k; e.vel.y = ay * k; e.vel.z = az * k; e.aim = 0;
      }
      if (e.acc) {
        const vl = Math.hypot(e.vel.x, e.vel.y, e.vel.z) || 1;
        let ns2 = vl + e.acc * dt; if (e.vmax > 0 && ns2 > e.vmax) ns2 = e.vmax; if (ns2 < e.vmin) ns2 = e.vmin;
        const k = ns2 / vl; e.vel.x *= k; e.vel.y *= k; e.vel.z *= k;
      }
      if (e.grav) e.vel.y -= e.grav * dt;
      if (e.turn) { const c = Math.cos(e.turn * dt), sn = Math.sin(e.turn * dt), vx = e.vel.x; e.vel.x = vx * c + e.vel.z * sn; e.vel.z = -vx * sn + e.vel.z * c; }
      e.p.x = ox + e.vel.x * dt; e.p.y = oy + e.vel.y * dt; e.p.z = oz + e.vel.z * dt;
      if (e.flutter) { const f = e.flutter * Math.cos(e.age * 5 + e.ph) * dt; e.p.x += f * Math.cos(e.ph); e.p.y += f * 0.5; e.p.z += f * Math.sin(e.ph); }
      if (airOn && e.w === 0) { ST.airAt(A, e.p.x, e.p.y, e.p.z, airO); e.p.x += airO.x * drift * dt; e.p.y += airO.y * drift * dt; e.p.z += airO.z * drift * dt; } // [hooks] light drifts with the air
    }
    const ex = e.p.x, ey = e.p.y, ez = e.p.z;
    if (V.on) e.vis = ST.visAt(V, P.x, P.y, P.z, ex, ey, ez); // [hooks]
    if (colN && inColumn(ex, ez)) { pool.push(e); continue; }
    if (!e.guard && solidAt(env, ex, ey, ez)) { sparkFx(s, ex, ey, ez, e.color); pool.push(e); continue; }
    if (nCover && !e.guard && coverAt(ex, ey, ez, e.r)) { sparkFx(s, ex, ey, ez, e.color); pool.push(e); continue; } // [hooks] a body is cover
    // mutual cancel (抵消): a shot and the first light bullet it touches destroy each other; heavy ones soak shots; hard ones let them pass
    if (ns && !e.hard && !e.guard && !e.fake && e.grace <= 5 && ex > bx0 && ex < bx1 && ey > by0 && ey < by1 && ez > bz0 && ez < bz1) {
      const rr = e.r + DUEL.shotR, r2 = rr * rr; let gone = false;
      const h = ((Math.floor(ex / CELL) * 73856093) ^ (Math.floor(ey / CELL) * 19349663) ^ (Math.floor(ez / CELL) * 83492791)) & (HB - 1);
      for (let c = hHead[h]; c >= 0; c = hNext[c]) {
        const q = hShot[c];
        if (sdead[q]) continue;
        const qx = ex - sx0[q], qy = ey - sy0[q], qz = ez - sz0[q];
        let t = (qx * sdx[q] + qy * sdy[q] + qz * sdz[q]) * sil[q]; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = qx - sdx[q] * t, cy = qy - sdy[q] * t, cz = qz - sdz[q] * t;
        if (cx * cx + cy * cy + cz * cz >= r2) continue;
        sdead[q] = 1; F[sidx[q]].dead = true; shotsGone++;
        if (e.w === 0) { gone = true; cancels++; break; }
        if (++e.soak >= DUEL.soak) { pop(s, e, 'soak', sx0[q], sy0[q], sz0[q]); shatter(e, sx0[q], sy0[q], sz0[q]); shards++; break; }
      }
      if (gone) { if (s.score) WB.score.held(s, e.at); /* [score] */ pop(s, e, 'shot'); if (s.effects.length < 160) sparkFx(s, ex, ey, ez, e.color); pool.push(e); continue; }
    }
    // a bell wave shatters the heavy bullets its shell passes this step
    if (nr && e.fake) { // [hooks] a bell wave shows phantoms for what they are
      let gone = false;
      for (let k = 0; k < nr; k++) { const R = rings[k], d = Math.hypot(ex - R.x, ey - R.y, ez - R.z); if (d >= R.r0 - e.r && d < R.r + e.r) { gone = true; break; } }
      if (gone) { pop(s, e, 'fake'); fakes++; pool.push(e); continue; }
    } else if (e.w === 1 && nr) {
      for (let k = 0; k < nr; k++) {
        const R = rings[k], d = Math.hypot(ex - R.x, ey - R.y, ez - R.z);
        if (d >= R.r0 - e.r && d < R.r + e.r) { if (e.guard) { if (e.ob >= 0) ringHit[e.ob] = 1; else guardHit = true; } else { pop(s, e, 'bell', R.x, R.y, R.z); shatter(e, R.x, R.y, R.z); shards++; } break; }
      }
    }
    if (e.fake) { if ((e.ttl -= dt) > 0) E[n++] = e; else pool.push(e); continue; } // [hooks] a phantom: no hit, no graze, no plough
    // closest approach of this step's segment to the traveller
    const dx = ex - ox, dy = ey - oy, dz = ez - oz;
    const t = clamp(((P.x - ox) * dx + (P.y - oy) * dy + (P.z - oz) * dz) / ((dx * dx + dy * dy + dz * dz) || 1), 0, 1);
    const nearD = Math.hypot(ox + dx * t - P.x, oy + dy * t - P.y, oz + dz * t - P.z);
    if (e.w === 0 && windOn && !e.swept && !e.held && nearD < DUEL.plough) {
      // plough: the light bullet is pushed off the flight axis (one graze, 1.2 s grace)
      const qx = ex - P.x, qy = ey - P.y, qz = ez - P.z, al = qx * ux + qy * uy + qz * uz;
      let nx = qx - ux * al, ny = qy - uy * al, nz = qz - uz * al;
      const nl = Math.hypot(nx, ny, nz);
      if (nl < 0.05) { nx = Math.cos(p.yaw); ny = 0; nz = -Math.sin(p.yaw); } else { nx /= nl; ny /= nl; nz /= nl; }
      const off = Math.max(nl, DUEL.plough);
      e.p.x = P.x + ux * al + nx * off; e.p.y = P.y + uy * al + ny * off; e.p.z = P.z + uz * al + nz * off;
      e.vel.x = e.vel.x * 0.25 + nx * DUEL.ploughPush + p.vel.x * 0.3; e.vel.y = e.vel.y * 0.25 + ny * DUEL.ploughPush + p.vel.y * 0.3; e.vel.z = e.vel.z * 0.25 + nz * DUEL.ploughPush + p.vel.z * 0.3;
      if (s.score) WB.score.held(s, e.at); // [score]
      e.swept = true; e.near = true; e.grace = DUEL.ploughGrace; e.acc = 0; e.delay = 0; e.turn = 0; e.gid = 0;
      graze(s); ploughs++; if (duet) duet.answered++;
    } else if (!hurt && nearD < e.r + hitR && p.inv === 0 && !playerSafe && !(e.grace > 0) && !(e.w === 0 && windOn)) {
      hurt = true;
      if (hurtPlayer(s, ox + dx * t, oy + dy * t, oz + dz * t, e.orb > 0 ? dx : e.vel.x, e.orb > 0 ? dy : e.vel.y, e.orb > 0 ? dz : e.vel.z)) return; // fell: the duel is gone
      if (!e.guard) { pool.push(e); continue; }
    } else if (!e.near && nearD < e.r + DUEL.grazeR && nearD > e.r + hitR && !(e.grace > 0)) { e.near = true; graze(s); if (duet) duet.answered++; }
    if ((e.ttl -= dt) > 0) E[n++] = e; else pool.push(e);
  }
  E.length = n;
  if (shotsGone) { let m = 0; for (let i = 0; i < F.length; i++) { const o = F[i]; if (!o.dead) F[m++] = o; } F.length = m; }
  if (cancels) { s.duel.cancel += cancels; emit(s, 'cancel:' + cancels); }
  if (guardHit) breakGuard(s, 'wave');
  if (fakes) emit(s, 'fake:' + fakes);
  for (let k = 0; k < D.nb; k++) if (ringHit[k]) { ringHit[k] = 0; const q = Bd[k]; if (q.on && q.wave === 2) killBody(s, k, 'wave'); else if (q.on && q.wave === 1) breakRing(s, k, 'wave'); } // [hooks]
  if (ploughs && s.ploughCool <= 0) { s.ploughCool = 0.1; emit(s, 'plough'); }
  if (shards) emit(s, 'shatter:' + shards);
}

/** Songs of the keeper at the current (or first) gate: hp and time from the duel's chart (or the keeper's own piece). */
function songs(s) {
  const K = (s && s.duel && s.duel.K) || keeperOf((s && s.gate) || W.gates[0]); if (!K) return [];
  const ch = (s && s.duel && s.duel.chart) || defaultChart(K);
  return K.songs.map((g, i) => { const G = ch.songs[i] || ch.songs[2], len = G.t1 - G.t0; return { name: g.name, hint: g.hint, color: g.color, hp: Math.round(g.hp * len), time: len, columns: !!g.columns }; });
}

/** Jump to song i of the running duel (debug pages, tests): song time moves to the movement's start (+ `into` s); planning restarts. */
function selectSong(s, i, into) {
  if (!s.duel || !s.boss) return false;
  const D = s.duel; i = clamp(i | 0, 0, s.boss.songs - 1);
  const G = D.chart.songs[i], t = Math.min(G.t1 - 0.5, G.t0 + (into === undefined ? (i === 0 ? DUEL.intro : 0) : into));
  s.beat.t = t; s.beat.cur.i = undefined; WB.beat.read(s); s.bt.lastI = s.beat.i; s.bt.lastBar = s.beat.bar;
  for (let j = 0; j < i; j++) D.broken[j] = D.broken[j] || false;
  s.enemy.length = 0; s.warnings.length = 0; s.warning = null;
  WB.perform.seek(s, t);
  setSong(s, i);
  return true;
}

/** [score] The same song again, at once (≤ 1 step): the running duel ends without a word, she stands where it began. o: what to change
    ({from: 1}, {practice: 2} …; practice / from / twist of the last one hold unless given). → true when it runs. */
function retry(s, o) {
  const L = s.lastDuel; if (!L) return false; const gate = W.get('gate', L.gate); if (!gate) return false;
  if (s.phase === 'fight') { emit(s, 'track.end'); clearDuel(s); }
  s.phase = 'explore'; s.boss = null; s.gate = null; s.duel = null; s.score = null; s.wonGate = null;
  const p = s.p; p.pos = { x: L.x, y: L.y, z: L.z }; p.vel = v(); p.yaw = L.yaw; p.pitch = 0; p.lane = null; p.inv = 1; s.wake.n = 0;
  startDuel(s, gate, Object.assign({}, L.o, o || {})); return s.phase === 'fight';
}
/** [hooks] The air at a point while a duel with air runs (sim.js fly() reads it), else null. out = {x, y, z, build, calm}. */
function airAt(s, x, y, z, out) { const D = s.duel; return D && D.air && D.air.on && s.phase === 'fight' && !(D.enc && D.enc.on) ? ST.airAt(D.air, x, y, z, out) : null; } // [play] still air in the encore (the ribbon's timing is the plain flight model)
/** [play] Debug / pictures: break the movement now (as if her hp ran out). → true if it broke. */
function forceBreak(s) { const D = s.duel; if (!D || D.state !== 'play' || D.duet) return false; s.boss.hp = 0; breakSong(s); return true; }
WB.duel = { hurtBoss, /* [arts] */ DUEL, define, keepers, step, startDuel, retreat, fall, onLoop, armedBells, columns, inLane, songs, spawn, spawnAt, shatter, breakGuard, selectSong, pulse, defaultChart, keeperOf,
  retry, kOf, TWIST, /* [score] */ airAt, remap, twin, addBody, killBody, breakRing, addLink, breakLink, pop, forceBreak }; // [hooks] · [play] forceBreak
S.startDuel = startDuel; S.startBoss = startDuel; S.inLane = inLane; S.armedBells = armedBells; S.columns = columns; S.songs = songs; S.spells = spells; S.DUEL = DUEL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
