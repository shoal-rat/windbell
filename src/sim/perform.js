/* WB.perform — the keeper plays the chart (docs/CONTRACT.md §beat, docs/DESIGN.md §6.4). API: docs/api/beat.md.
   The performer walks the chart PF.ahead beats ahead of song time and asks the keeper's voice for patterns:
     low events → heavy bullets · mid → volleys and walls · high → strings of light bullets · a bar with nothing → slow
     curtains (sustain) · a `peak` section → the signature pattern, announced first · calm / break → sparse aimed shots.
   Every pattern goes through c.arrive(kind, {at, shape, n, …}): the wave is LAUNCHED at at − lead with a speed chosen so
   that it crosses the traveller (distance measured at launch, radial motion predicted) at `at`. Every bullet carries `at`.
   The arrival is TIME-LOCKED: until PF.lock s before `at` each launched group re-solves its shared speed every step, so it
   crosses the traveller's distance on the beat however she flies in between (lateral motion stays her dodge).
   Fairness: a hard budget per beat and alive cap, one heavy wave per beat, nothing spawns within 9 m of the traveller,
   aimed / large / hard waves are telegraphed ≥ 2 beats ahead, rings and cones always keep a gap, a bar never stays empty.
   Pure, deterministic (rng from chart.seed and the movement index), DOM-free. Wave records are pooled. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const C = WB.chart, BL = WB.bullets, S = WB.sim, I = S._;
const { emit } = I;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ------------------------------------------------------------------ numbers (finals in docs/api/beat.md)
const PF = {
  ahead: 4, leadMin: 1, leadMax: 4, tele: 2,
  vPref: [15, 18], vMin: [6, 8], vMax: [27, 30],   // [light, heavy] m/s
  noSpawn: 9, heavySeen: 0.6, // [play] heavySeen: s of her own flight kept clear in front of a heavy bullet's birth
  perBeat: 34, waves: 128,
  launchFrom: 3.1, firstArrive: 4.6, breathBars: 1,
  diff: { easy: 0.68, normal: 1, hard: 1.16, wild: 1.3 }, free: 0.72, // [score] hard, wild
  // [score] the two upper tiers read more of the chart: events of a band per beat (low is always one: never two heavy waves on a beat), the
  // cap of the density, places per beat and per second, bullets per wave (× density), how strong a low must be for something heavy
  // (× the voice's own threshold), speed (lead ÷ this) and the first beats of a strong section (welcome) without the held-back start
  tier: { hard: { mid: 2, high: 3, cap: 1.3, beat: 40, sec: 80, n: 0.86, strong: 0.9, v: 1.05 }, wild: { mid: 2, high: 4, cap: 1.45, beat: 46, sec: 92, n: 0.8, strong: 0.78, v: 1.1 } },
  maxLow: 1, maxMid: 1, maxHigh: 2,
  // time lock: the shared speed of a group in flight is re-solved until `lock` s before its arrival, inside
  // [max(vMinS, slowS · launch speed), vMaxS] and changing by ≤ accS m/s² (fleeing at wind speed is answered; a traveller
  // who dives into a wave still meets it early: it slows but never stalls or backs away). After the beat it regains its speed.
  lock: 0.12, slowS: 0.4, vMinS: [4, 5], vMaxS: [70, 70], accS: 60, kkRate: 14, groups: 256,
  welcome: 24, welcomeDens: 0.7, welcomeHigh: 0,
  // [play 7b] the level follows the music: arrivals snap to the nearest beat or chart event within `heard` beats (what is HEARD) ·
  // the budget is per second too (perSec = perBeat at 120 BPM: fast music is not denser) · a telegraphed wave is seen ≥ teleS s ·
  // a 'break' section opens with the event `lull` (her waiting gesture) and plays at lullDens
  // [play 8] heard 0.3 → 0.5: every arrival is on a beat or an event of the chart (a string's inner notes and a line's wings sound where
  // the music subdivides, else they fall on the beat with the rest) · heardFill: a fill still goes between two beats · keep: places of
  // a beat's budget kept for the fill where a beat is longer than `fill` (a volley that used the beat up left a hole of a whole beat)
  heard: 0.5, heardFill: 0.3, keep: 2, freeBeat: true, freeGrid: false, perSec: 68, teleS: 0.6, lullDens: 0.5,
  // [play 7b] something to answer at least every `fill` s in a build or peak (slow music subdivides: half beats when a beat is
  // longer than that) · the loudest 8 bars of the piece play at × loud density (they hold the densest 8 bars of the fight)
  // [play 8] scout: the beats a dry run of the same planner reads ahead of song time (a wave is queued only `ahead` beats before it
  // arrives and a far one leaves her hand that very step: her wind-up needs to know ≥ 2 beats before) → pf.ahead
  scout: 8, seen: 48,
  // [play 8] fillFree: a free piece has its own holes (held notes): there only a longer one is filled, and on the next note of the grid
  fill: 0.6, fillFree: 1.0, loud: 1.3, loudBars: 8, loudSig: false, // [play] the track's first 24 s: a loud section plays at ≤ 0.55 density and without its strings (high) — a chart that opens loud no longer kills an idle traveller in 13 s; a calm intro is untouched
};

// ------------------------------------------------------------------ state
function newGroup() { return { on: false, id: 0, at: 0, ox: 0, oy: 0, oz: 0, mode: 0, kk: 1, kn: 0, wi: 0, sp: 10, sp0: 10, r: 0, free: false, fx: 0, fy: 0, fz: 1, hw: 0 }; }
function newWave() {
  return { on: false, kind: 'firefly', shape: 'aimed', n: 1, at: 0, launch: 0, hard: false, tele: false, cone: 0.9, spread: 0.5,
    phase: 0, lift: 0, wave: 0, lifts: null, rows: null, cols: 9, rowsN: 5, spacing: 2.4, gapN: 0, gapW: 0, gapAt: 0, t1: 0,
    holeC: -99, holeR: -99, holeW: 0, opt: null, off: 0, offY: 0, size: 3, warn: null, ax: 0, ay: 0, az: 1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, ox: 0, oy: 0, oz: 0, song: 0 };
}
/** [play 8] What one walk along the chart remembers. The performer has two: `pf` itself (the real one) and `pf.sc`, the scout (dry). */
function planner(dry) {
  return { dry, k: 0, cur: {}, cur2: {}, lastSec: -1, quiet: 0, had: false, hadBar: -1e9, bi: new Int32Array(32).fill(-1e9), bn: new Int16Array(32), bh: new Uint8Array(32),
    r: 1, planned: 0, skipped: 0, lullSec: -1, lastAt: -1e9, ats: new Float64Array(64).fill(-1e9), atn: 0, sigK: -1e9, ctx: null };
}
function newSeen() { return { on: false, own: false, at: 0, launch: 0, lead: 0, v: 0, kind: '', heavy: false, shape: '', n: 0, k: 0, song: 0 }; }
/** Fresh performer state for a duel over `chart` (WB.duel.startDuel calls it). */
function start(s, chart, keeper) {
  const pf = {
    chart, keeper, dry: false, k: 0, cur: {}, cur2: {}, waves: [], free: 0, lastSec: -1, quiet: 0, had: false, hadBar: -1e9,
    sc: planner(true), seen: [], seenN: 0, ahead: null, aheadO: { at: 0, launch: 0, kind: '', heavy: false, shape: '', n: 0, sure: false }, // [play 8] pf.ahead: docs/api/duel.md §seams
    bi: new Int32Array(32).fill(-1e9), bn: new Int16Array(32), bh: new Uint8Array(32), r: 1, nLow: 0, nMid: 0, nHigh: 0,
    follow: !(keeper && keeper.duet), // [play 7b] the duet (嫦娥) is the tune itself: she answers its notes as written, none of the 7b following
    launched: 0, planned: 0, skipped: 0, ctx: null, groups: [], gseq: 0, locked: 0, lullSec: -1, lastAt: -1e9, ats: new Float64Array(64).fill(-1e9), atn: 0, loud0: 0, loud1: -1, loudK: -1, sigK: -1e9,
  };
  for (let i = 0; i < PF.waves; i++) pf.waves.push(newWave());
  for (let i = 0; i < PF.groups; i++) pf.groups.push(newGroup());
  pf.ctx = makeCtx(s, pf, pf);
  for (let i = 0; i < PF.seen; i++) pf.seen.push(newSeen());
  pf.sc.ctx = makeCtx(s, pf, pf.sc); // [play 8]
  { // [play 7b] the loudest 8 bars (energy summed over a sliding window)
    const E = chart.energy, n = E.length, W = Math.min(n, PF.loudBars * chart.meter); let run = 0, best = -1, bi = 0;
    for (let i = 0; i < n; i++) { run += E[i]; if (i >= W) run -= E[i - W]; if (i >= W - 1 && run > best) { best = run; bi = i - W + 1; } }
    const m = chart.meter, k0 = bi + ((((chart.bar0 - bi) % m) + m) % m); // its first downbeat: the signature opens there too
    pf.loudK = k0 < n ? k0 : bi; pf.loud0 = chart.beats[bi]; pf.loud1 = bi + W < n ? chart.beats[bi + W] : chart.dur;
  }
  s.duel.pf = pf;
  seek(s, s.beat.t);
  return pf;
}
/** Restart planning from song time t (selectSong, debug pages). Planned waves are dropped. */
function seek(s, t) {
  const pf = s.duel.pf, c = pf.chart;
  for (const w of pf.waves) w.on = false;
  for (const g of pf.groups) g.on = false; // bullets in flight keep the speed they have
  pf.k = Math.max(0, C.at(c, t, pf.cur).i + 1); pf.lastSec = -1; pf.quiet = 0;
  seedFor(pf, pf, C.songAt(c, t));
  { const q = pf.sc; q.k = pf.k; q.lastSec = -1; q.quiet = 0; q.lullSec = -1; q.sigK = -1e9; q.bi.fill(-1e9); q.ats.fill(-1e9); seedFor(pf, q, C.songAt(c, t)); for (const w of pf.seen) w.on = false; pf.ahead = null; } // [play 8]
}
function seedFor(pf, q, j) { q.r = ((pf.chart.seed ^ Math.imul(j + 1, 0x9e3779b9)) >>> 0) || 1; }
function rnd(pf) { let x = pf.r; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; pf.r = x || 1; return (x >>> 0) / 4294967296; }

// ------------------------------------------------------------------ the voice's context
/** q: the planner the ctx belongs to. [play 8] The scout's ctx (dry) schedules nothing and touches nothing: c.dry true, c.s a stub without the
    rule's state, c.mem a scratch object for a voice that keeps its own count, c.foresee(…) for one that keeps its own queue. */
function makeCtx(s, pf, q) {
  const c = {
    dry: q.dry, mem: {}, s: q.dry ? { duel: { st: null, state: 'play', chart: pf.chart }, beat: s.beat, get p() { return s.p; }, get boss() { return s.boss; } } : s, chart: pf.chart, at: 0, ev: null, once: false, fill: false, fillMax: 0, loud: 1, sec: null, k: 0, inBar: 0, e: 0, level: 0, dens: 1, len: 0.5, index: 0, song: null, lead: 0, lastSong: -1, strong: 1,
    get boss() { return s.boss; }, get p() { return s.p; },
    rnd() { return rnd(q); },
    /** Schedule a wave arriving at o.at (default c.at). o = {shape:'aimed'|'cone'|'ring'|'fan'|'curtain'|'line'|'sphere', n, nMin,
        fixed (n not scaled by density), lead (beats), tele, hard, cone, spread, phase, lift, wave, lifts[], rows[], cols, rowsN,
        spacing, gapN, gapW, gapAt, holeC, holeR, holeW, off, offY (aimed: sideways / vertical offset of the aim), size (line),
        opt (bullet behaviour fields; avoid acc/grav/turn: they break the arrival)}. → bullets promised (0 = refused). */
    arrive(kind, o) { return arrive(s, pf, q, kind, o); },
    /** [play 8] A dry voice that keeps its own queue (arrows, rain) tells what it will throw: launch = at − (v > 0 ? distance / v : `before` s). → 1 */
    foresee(kind, shape, at, v, before) { see(pf, q, kind, shape, 1, at, 0, v || 0, at - (before || 0), true); return 1; },
    say(key) { if (q.dry) return; const k = pf.keeper; if (k.lines && k.lines[key]) I.tell(s, k.lines[key], 4); },
  };
  return c;
}

/** [play 7b] The nearest heard time to t: a beat of the grid or a chart event within ±w s; else t. */
function heard(ch, t, a, w) {
  let best = t, bd = w + 1e-9;
  if (ch.free && !PF.freeBeat) return t; // [play 8] on since the free grid's own holes are filled on its notes only (fillFree): rubato 57 → 84 % on what is heard
  const t0 = t - a.ph * a.len, t1 = t0 + a.len;
  if (!ch.free || PF.freeGrid) {
    if (Math.abs(t0 - t) < bd) { bd = Math.abs(t0 - t); best = t0; }
    if (Math.abs(t1 - t) < bd) { bd = Math.abs(t1 - t); best = t1; }
  }
  const E = ch.events;
  for (let i = C.firstEvent(ch, t - w); i < E.length && E[i].t <= t + w; i++) { const d = Math.abs(E[i].t - t); if (d < bd) { bd = d; best = E[i].t; } }
  return best;
}
function freeWave(pf) { for (let i = 0; i < pf.waves.length; i++) if (!pf.waves[i].on) return pf.waves[i]; return null; }

/** [play 8] The scout notes a telegraphed wave (ring of PF.seen). */
function see(pf, q, kind, shape, n, at, lead, v, launch, own) {
  const w = pf.seen[pf.seenN++ % PF.seen];
  if (q.list && own) { q.list.push(at, BL.kind(kind).w === 1 ? 1 : 0, n, 1); return; } // [score] survey
  w.on = true; w.own = !!own; w.at = at; w.launch = launch; w.lead = lead; w.v = v; w.kind = kind; w.heavy = BL.kind(kind).w === 1; w.shape = shape; w.n = n; w.k = q.ctx.k; w.song = C.songAt(pf.chart, at);
}
function arrive(s, pf, q, kind, o) {
  const c = q.ctx, B = s.beat, ch = pf.chart, t = B.t;
  let at = o.at !== undefined ? o.at : c.at;
  const j = C.songAt(ch, at), G = ch.songs[j], D = s.duel;
  const okFrom = j === 0 ? Math.max(G.t0 + PF.firstArrive, PF.launchFrom + 0.5) : G.t0 + PF.breathBars * ch.meter * c.len;
  if (!(at >= okFrom && at < G.t1 - 0.05) || D.broken[j]) { q.skipped++; return 0; }
  const K = BL.kind(kind), heavy = K.w === 1;
  let a = C.at(ch, at, q.cur2);
  if (!o.free && pf.follow) { const h = heard(ch, at, a, (c.fill ? PF.heardFill : PF.heard) * a.len); if (h !== at && !(c.fill && h > c.fillMax)) { at = h; a = C.at(ch, at, q.cur2); } } // [play 7b]
  const bi = a.i, slot = bi & 31;
  if (q.bi[slot] !== bi) { q.bi[slot] = bi; q.bn[slot] = 0; q.bh[slot] = 0; }
  if (heavy && (q.bh[slot] || c.fill)) { q.skipped++; return 0; } // never two heavy waves on one beat · [play 7b] a fill is light
  const nMin = o.nMin || 1;
  let n = o.n || 1;
  if (!o.fixed) n = Math.max(nMin, Math.round(n * c.dens * (heavy ? 1 : c.loud)));
  const TR = PF.tier[s.mode]; // [score] null on easy and normal
  const left = (pf.follow ? Math.min(TR ? TR.beat : PF.perBeat, Math.round((TR ? TR.sec : PF.perSec) * a.len)) : TR ? TR.beat : PF.perBeat) - q.bn[slot] - (pf.follow && !c.fill && a.len > PF.fill ? PF.keep : 0); // [play 7b] per second as well as per beat
  if (left < nMin) { q.skipped++; return 0; }
  if (n > left) n = left;
  if (q.dry) { // [play 8] the scout: count it as the real planner will, note it if it is telegraphed
    if (q.list) q.list.push(at, heavy ? 1 : 0, n, 0); // [score] survey
    else if (o.tele || o.shape === 'line') see(pf, q, kind, o.shape || 'aimed', n, at, c.lead || o.lead || 0, 0, 0, false);
    q.bn[slot] += n; if (heavy) q.bh[slot] = 1;
    q.had = true; q.planned++; if (at > q.lastAt) q.lastAt = at; q.ats[q.atn++ & 63] = at;
    return n;
  }
  const w = freeWave(pf); if (!w) { pf.skipped++; return 0; }
  // lead: as many beats as the preferred speed needs to cover the distance now (1…4)
  const b = s.boss, P = s.p.pos, len = a.len, wi = heavy ? 1 : 0;
  const d = Math.max(PF.noSpawn, Math.hypot(P.x - b.pos.x, o.shape === 'ring' ? 0 : P.y - b.pos.y, P.z - b.pos.z));
  let lead = c.lead || o.lead || clamp(Math.round(d / (PF.vPref[wi] * (TR ? TR.v : 1) * len)), PF.leadMin, PF.leadMax);
  if ((o.tele || o.shape === 'line') && lead < 1) lead = 1;
  let launch = at - lead * len / (D.twist === 'swift' ? 1.1 : 1); // [score] swift: she lets go later, it flies a tenth faster
  if (launch < t) launch = t;
  if (launch < PF.launchFrom) launch = PF.launchFrom;
  if (at - launch < 0.3) { pf.skipped++; return 0; }
  if (pf.follow && (o.tele || o.shape === 'line') && at - t < PF.teleS) { pf.skipped++; return 0; } // [play 7b] a telegraph shorter than 0.6 s is no telegraph
  w.on = true; w.kind = kind; w.shape = o.shape || 'aimed'; w.n = n; w.at = at; w.launch = launch; w.song = j;
  w.hard = !!o.hard || w.shape === 'line'; w.tele = !!o.tele || w.shape === 'line';
  w.cone = o.cone !== undefined ? o.cone : 0.9; w.spread = o.spread !== undefined ? o.spread : 0.5;
  w.phase = o.phase || 0; w.lift = o.lift || 0; w.wave = o.wave || 0; w.lifts = o.lifts || null; w.rows = o.rows || null;
  w.cols = o.cols || 9; w.rowsN = o.rowsN || 5; w.spacing = o.spacing || 2.4;
  w.gapN = o.gapN || 0; w.gapW = o.gapW || 0; w.gapAt = o.gapAt || 0;
  if ((w.shape === 'ring' || w.shape === 'cone') && !w.gapN) { w.gapN = Math.max(6, Math.round(n / 3)); w.gapW = 2; w.gapAt = bi; } // every ring has a way out
  w.holeC = o.holeC !== undefined ? o.holeC : -99; w.holeR = o.holeR !== undefined ? o.holeR : -99; w.holeW = o.holeW || 0;
  if (w.shape === 'curtain' && w.holeC === -99) { w.holeC = (bi * 3) % w.cols; w.holeR = (w.rowsN >> 1); w.holeW = 1; }
  w.opt = o.opt || null; w.off = o.off || 0; w.offY = o.offY || 0; w.size = o.size || 3;
  w.warn = null;
  // telegraph: lines lock their aim now; aimed heavy, large or hard waves show where they come from ≥ 2 beats ahead
  if (w.tele) {
    const ox = b.pos.x, oy = b.pos.y, oz = b.pos.z;
    let fx = P.x - ox, fy = P.y - oy, fz = P.z - oz; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    w.ax = fx; w.ay = fy; w.az = fz; w.rx = rx; w.ry = 0; w.rz = rz; w.ux = fy * rz; w.uy = fz * rx - fx * rz; w.uz = -fy * rx;
    w.ox = ox; w.oy = oy; w.oz = oz;
    const until = w.shape === 'line' ? launch : at;
    const warn = { kind: w.shape === 'line' ? 'line' : w.shape === 'ring' || w.shape === 'sphere' ? 'sphere' : 'cone',
      p: { x: ox, y: oy, z: oz }, end: w.shape === 'line' ? { x: ox + fx * 130, y: oy + fy * 130, z: oz + fz * 130 } : { x: P.x, y: P.y, z: P.z }, r: w.shape === 'line' ? 2 : w.shape === 'aimed' ? 1.2 : 4,
      time: until - t, max: until - t, at, aim: { x: fx, y: fy, z: fz }, right: { x: rx, y: 0, z: rz }, up: { x: w.ux, y: w.uy, z: w.uz } };
    s.warnings.push(warn); w.warn = warn; emit(s, 'warn');
  }
  pf.bn[slot] += n; if (heavy) pf.bh[slot] = 1;
  pf.had = true; pf.planned++; if (at > pf.lastAt) pf.lastAt = at; pf.ats[pf.atn++ & 63] = at;
  return n;
}

// ------------------------------------------------------------------ planning: one beat at a time, PF.ahead beats ahead
function density(s, pf, e, level) {
  const d = (0.42 + 0.38 * e + 0.38 * level) * (PF.diff[s.mode] || 1) * (pf.chart.free ? PF.free : 1);
  const TR = PF.tier[s.mode]; return clamp(d, 0.22, TR ? TR.cap : 1.15); // [score]
}
/** q: which walk plans beat k — `pf` (the real one) or `pf.sc` (the scout: the same decisions, nothing scheduled). */
function plan(s, pf, q, k) {
  const ch = pf.chart, c = q.ctx, D = s.duel, n = ch.beats.length;
  if (k >= n) return;
  const tk = ch.beats[k], t1 = k + 1 < n ? ch.beats[k + 1] : ch.dur;
  const j = C.songAt(ch, tk), K = pf.keeper, song = K.songs[j];
  if (!song || D.broken[j]) return;
  const voice = song.voice || {};
  const si = C.sectionAt(ch, tk), sec = ch.sections[si];
  const inBar = (((k - ch.bar0) % ch.meter) + ch.meter) % ch.meter;
  c.k = k; c.inBar = inBar; c.len = t1 - tk; c.e = ch.energy[k]; c.level = sec.level; c.sec = sec; c.index = D.src ? D.src[j] : j; /* [score] tide */ c.song = song; c.lead = 0;
  c.dens = density(s, pf, c.e, sec.level);
  if (j !== c.lastSong) { c.lastSong = j; seedFor(pf, q, j); }
  if (inBar === 0) { q.had = false; q.hadBar = k; }
  const before = q.planned;
  // the peak: the signature pattern, announced two beats before it is launched
  const loudHere = PF.loudSig && !ch.free && k === pf.loudK && k - q.sigK > 2 * ch.meter && sec.kind !== 'break'; // [play 7b] the loudest 8 bars open with it as well
  if (si !== q.lastSec || loudHere) {
    q.lastSec = si;
    if ((loudHere || sec.kind === 'peak') && voice.peak && tk >= sec.t0 - 1e-6) {
      q.sigK = k;
      c.at = tk; c.lead = 2;
      const got = voice.peak(c, sec);
      c.lead = 0;
      if (got && !q.dry) { const w = freeWave(pf); if (w) { w.on = true; w.shape = 'announce'; w.n = 0; w.at = tk; w.launch = Math.max(s.beat.t, tk - 4 * c.len); w.warn = null; } }
    }
  }
  if (!q.dry && pf.follow && sec.kind === 'break' && si !== pf.lullSec && tk >= sec.t0 - 1e-6) { // [play 7b] she waits: event `lull` on the break's first beat
    pf.lullSec = si; const w = freeWave(pf);
    if (w) { w.on = true; w.shape = 'lull'; w.n = 0; w.at = tk; w.launch = tk; w.song = j; w.warn = null; w.t1 = sec.t1; }
  }
  const quiet = sec.kind === 'calm' || sec.kind === 'break', welcome = tk < PF.welcome; // [play] welcome: see PF.welcome
  if (sec.kind === 'break' && pf.follow) c.dens *= PF.lullDens;
  c.loud = pf.follow && sec.kind !== 'break' && tk >= pf.loud0 && tk < pf.loud1 && !quiet ? PF.loud : 1; // [play 7b] the loudest 8 bars: more light bullets (heavy waves unchanged)
  if (welcome && !quiet) c.dens = Math.min(c.dens, PF.welcomeDens);
  if (quiet) {
    if (inBar === 0 && voice.calm) { c.at = tk; voice.calm(c, sec); }
  } else {
    // band events inside this beat: strongest first per band, capped per beat, filtered by density
    const TR = PF.tier[s.mode], maxMid = TR ? TR.mid : PF.maxMid, maxHigh = TR ? TR.high : PF.maxHigh; // [score]
    const thr = clamp(1.05 - c.dens, 0.12, 0.85), E = ch.events; c.strong = TR ? TR.strong : 1; if (TR) c.dens *= TR.n;
    let nl = 0, nm = 0, nh = 0;
    for (let i = C.firstEvent(ch, tk - 1e-6); i < E.length && E[i].t < t1 - 1e-6; i++) {
      const ev = E[i]; if (ev.s < thr) continue;
      c.at = ev.t; c.ev = ev;
      if (ev.band === 0 && nl < PF.maxLow && voice.low) { if (voice.low(c, ev)) nl++; }
      else if (ev.band === 1 && nm < maxMid && voice.mid) { if (voice.mid(c, ev)) nm++; }
      else if (ev.band === 2 && nh < (welcome ? PF.welcomeHigh : maxHigh) && voice.high) { if (voice.high(c, ev)) nh++; }
    }
    c.ev = null;
    // a full bar with nothing played: a slow curtain over the sustained sound
    if (q.planned === before) { if (++q.quiet >= ch.meter && voice.sustain) { c.at = tk; if (voice.sustain(c, sec)) q.quiet = 0; } }
    else q.quiet = 0;
    // [play 7b] never a hole longer than PF.fill in a build or peak: a light shot on the next beat (half beat in slow music), snapped to what is heard
    if (voice.calm && !welcome && pf.follow) {
      const hole = ch.free ? PF.fillFree : PF.fill, step = c.len <= hole ? c.len : c.len / 2, A = q.ats;
      let prev = -1e9; for (let i = 0; i < 64; i++) if (A[i] < tk - 1e-6 && A[i] > prev) prev = A[i];
      for (let g = 0; g < 6; g++) {
        const want = Math.max(tk, prev + step); if (want >= t1 - 1e-6) break;
        let nxt = 1e9; for (let i = 0; i < 64; i++) if (A[i] >= prev + 1e-3 && A[i] < nxt) nxt = A[i];
        if (nxt <= prev + hole + 1e-6) { prev = nxt; continue; } // no hole here
        c.at = want; c.once = true; c.fill = true; c.fillMax = prev + hole + 1e-6; voice.calm(c, sec); c.once = false; c.fill = false; prev = want;
      }
    }
  }
  // the floor: at least one readable thing per bar
  if (inBar === ch.meter - 1 && !q.had && voice.calm) { c.at = tk; voice.calm(c, sec); }
}

// ------------------------------------------------------------------ launching
const L = { around: 'up', n: 0, phase: 0, cone: 0.9, spread: 0.5, lift: 0, wave: 0, gap: null, gapN: 0, gapW: 0, gapAt: 0,
  rows: null, rowsN: 0, cols: 0, spacing: 0, hole: null, holeC: 0, holeR: 0, holeW: 0, speed: 10, opt: null, origin: null };
const ROW0 = [0];
function fire(s, pf, w) {
  const D = s.duel, b = s.boss, B = s.beat, ctx = D.ctx;
  if (w.shape === 'lull') { // [play 7b] she waits: state for the drawing (s.duel.lull), and what already passed the traveller fades — the air empties
    D.lull = { t0: w.at, t1: w.t1 }; emit(s, 'lull');
    for (const e of s.enemy) if (e.at > 0 && e.at < B.t - 0.25 && !e.guard && e.ttl > 0.8) e.ttl = 0.8;
    return;
  }
  if (w.shape === 'announce') { emit(s, 'peak'); s.warnings.push({ kind: 'sphere', p: { x: b.pos.x, y: b.pos.y, z: b.pos.z }, end: { x: b.pos.x, y: b.pos.y, z: b.pos.z }, r: 5, time: w.at - B.t, max: w.at - B.t, at: w.at }); return; }
  if (D.broken[w.song] || s.phase !== 'fight') return;
  if (D.hush > B.t) { if (w.warn) { const i = s.warnings.indexOf(w.warn); if (i >= 0) s.warnings.splice(i, 1); } return; } // [duels] 7a the rule hushes her (题叶人 rests a bar when a line is written)
  const ox = w.shape === 'line' ? w.ox : b.pos.x, oy = w.shape === 'line' ? w.oy : b.pos.y, oz = w.shape === 'line' ? w.oz : b.pos.z;
  const E = s.enemy, i0 = E.length;
  L.n = w.n; L.phase = w.phase; L.cone = w.cone; L.spread = w.spread; L.lift = w.lift; L.wave = w.wave; L.gap = null;
  L.gapN = w.gapN; L.gapW = w.gapW; L.gapAt = w.gapAt; L.rows = w.rows || ROW0; L.cols = w.cols; L.spacing = w.spacing; L.hole = null;
  L.holeC = w.holeC; L.holeR = w.holeR; L.holeW = w.holeW; L.speed = 10; L.opt = w.opt; L.origin = null; L.around = 'up';
  switch (w.shape) {
    case 'cone': L.around = 'aim'; ctx.ring(w.kind, L); sync(s, pf, w, i0, E.length, ox, oy, oz, w.at, false); break;
    case 'ring': { // each elevation is its own group: every ring crosses the traveller's distance at `at`
      const lifts = w.lifts, nl = lifts ? lifts.length : 1, per = lifts ? Math.max(4, Math.round(w.n / nl)) : w.n;
      for (let q = 0; q < nl; q++) { const j0 = E.length; L.n = per; L.lift = lifts ? lifts[q] : w.lift; ctx.ring(w.kind, L); sync(s, pf, w, j0, E.length, ox, oy, oz, w.at, true); }
      break;
    }
    case 'fan': L.n = Math.max(1, Math.round(w.n / L.rows.length)); ctx.fan(w.kind, L); sync(s, pf, w, i0, E.length, ox, oy, oz, w.at, false); break;
    case 'curtain': { const cols = w.cols, rows = Math.max(1, Math.min(w.rowsN, Math.round(w.n / cols) || 1)); L.cols = cols; L.rows = null; L.rowsN = rows; ctx.curtain(w.kind, L); sync(s, pf, w, i0, E.length, ox, oy, oz, w.at, false); break; }
    case 'sphere': ctx.sphere(w.kind, L); sync(s, pf, w, i0, E.length, ox, oy, oz, w.at, false); break;
    case 'line': { // the diamond rolls past: tier |a| arrives |a| sixteenths after `at` ([play 8] on the beat or event nearest to that)
      const m = w.size, sub = B.len / 4; let k = 0;
      for (let a = 0; a <= m && k < w.n; a++) {
        const j0 = E.length;
        for (let a2 = -a; a2 <= a && k < w.n; a2 += a ? 2 * a : 1) for (let c = -m; c <= m && k < w.n; c++) {
          if (Math.abs(a2) + Math.abs(c) > m) continue;
          const bx = w.ax + w.rx * a2 * 0.066 + w.ux * c * 0.082, by = w.ay + w.ry * a2 * 0.066 + w.uy * c * 0.082, bz = w.az + w.rz * a2 * 0.066 + w.uz * c * 0.082;
          WB.duel.spawnAt(s, w.kind, ox, oy, oz, bx, by, bz, 10, w.opt); k++;
        }
        let ta = w.at + a * sub; if (a && pf.follow) { const h = heard(pf.chart, ta, C.at(pf.chart, ta, pf.cur2), PF.heard * B.len); if (h >= w.at - 1e-6) ta = h; } // [play 8] the wings come on what is heard
        sync(s, pf, w, j0, E.length, ox, oy, oz, ta, false);
      }
      break;
    }
    default: { // aimed: n bullets in a tight fan, offset sideways / vertically by (off, offY)
      ctx.frame(); const n = w.n;
      for (let q = 0; q < n; q++) { const t = n > 1 ? (q / (n - 1) - 0.5) * w.spread : 0; ctx.shot(w.kind, 1, t + w.off, w.offY, 10, w.opt); }
      sync(s, pf, w, i0, E.length, ox, oy, oz, w.at, false);
    }
  }
  if (w.warn) { const i = s.warnings.indexOf(w.warn); if (i >= 0 && w.shape === 'line') s.warnings.splice(i, 1); }
  if (E.length === i0) return;
  pf.launched++;
  if (WB.score && WB.score.came) WB.score.came(s, w.at); // [score]
  emit(s, 'burst');
}
/** Arrival sync for bullets i0..i1 launched from (ox,oy,oz): the one heading most directly at the traveller crosses the
    traveller's distance (measured now, its radial motion predicted) at song time `at`; horizontal: distances in XZ (rings). */
function sync(s, pf, w, i0, i1, ox, oy, oz, at, horizontal) {
  if (i1 <= i0) return;
  const E = s.enemy, B = s.beat, P = s.p.pos, V = s.p.vel;
  const dts = Math.max(0.05, (at - B.t) / (B.rate || 1));
  let fx, fy, fz, d;
  if (w.shape === 'line') { fx = w.ax; fy = w.ay; fz = w.az; d = (P.x - ox) * fx + (P.y - oy) * fy + (P.z - oz) * fz; }
  else { fx = P.x - ox; fy = horizontal ? 0 : P.y - oy; fz = P.z - oz; d = Math.hypot(fx, fy, fz) || 1; fx /= d; fy /= d; fz /= d; }
  d += (V.x * fx + V.y * fy + V.z * fz) * dts; // radial motion of the traveller until `at` (lateral motion is the player's dodge)
  if (d < PF.noSpawn) d = PF.noSpawn;
  let kmax = 0;
  for (let i = i0; i < i1; i++) { const e = E[i], l = Math.hypot(e.vel.x, e.vel.y, e.vel.z) || 1, k = (e.vel.x * fx + e.vel.y * fy + e.vel.z * fz) / l; if (k > kmax) kmax = k; }
  const kk = Math.max(kmax, 0.3), wi = BL.kind(w.kind).w === 1 ? 1 : 0;
  let sp = d / (dts * kk), shift = 0;
  if (sp > PF.vMax[wi]) { sp = PF.vMax[wi]; shift = (d - sp * kk * dts) / kk; } // start further out along the path
  else if (sp < PF.vMin[wi]) { sp = PF.vMin[wi]; shift = (d - sp * kk * dts) / kk; } // start a little behind her
  for (let i = i0; i < i1; i++) {
    const e = E[i], l = Math.hypot(e.vel.x, e.vel.y, e.vel.z) || 1, ux = e.vel.x / l, uy = e.vel.y / l, uz = e.vel.z / l;
    e.vel.x = ux * sp; e.vel.y = uy * sp; e.vel.z = uz * sp;
    if (shift) { e.p.x += ux * shift; e.p.y += uy * shift; e.p.z += uz * shift; }
    let ns = PF.noSpawn;
    if (wi) { const qx = e.p.x - P.x, qy = e.p.y - P.y, qz = e.p.z - P.z, q = Math.hypot(qx, qy, qz) || 1; ns += Math.max(0, (V.x * qx + V.y * qy + V.z * qz) / q - (ux * qx + uy * qy + uz * qz) / q * sp) * PF.heavySeen; } // [play] heavy: never where it meets her (closing speed) in < heavySeen s — rule e by construction
    const ns2 = ns * ns;
    for (let q = 0; q < 3; q++) { // nothing appears within 9 m of the traveller: step back along its own path
      const qx = e.p.x - P.x, qy = e.p.y - P.y, qz = e.p.z - P.z, d2 = qx * qx + qy * qy + qz * qz;
      if (d2 >= ns2) break;
      const back = ns - Math.sqrt(d2) + 0.5; e.p.x -= ux * back; e.p.y -= uy * back; e.p.z -= uz * back;
    }
    e.at = at; e.hard = w.hard;
  }
  // time lock: this group keeps re-solving its speed in lockStep (not for bullets that steer themselves)
  const o = w.opt;
  if (o && (o.acc || o.grav || o.turn || o.aim || o.delay || o.orb)) return;
  const id = ++pf.gseq, g = pf.groups[id & (PF.groups - 1)]; // (a bullet's gid is cleared when it is spawned, shattered, ploughed or turned to a petal)
  g.on = true; g.free = false; g.id = id; g.at = at; g.ox = ox; g.oy = oy; g.oz = oz; g.kk = kk; g.kn = 0; g.wi = wi;
  g.sp = sp; g.sp0 = sp; g.r = shift; g.mode = horizontal ? 1 : 0; g.fx = fx; g.fy = fy; g.fz = fz;
  if (w.shape === 'curtain') { // a wall flying along one axis: it arrives when it reaches her plane, as long as she is in front of it
    const e = E[i0], l = Math.hypot(e.vel.x, e.vel.y, e.vel.z) || 1;
    g.mode = 2; g.fx = e.vel.x / l; g.fy = e.vel.y / l; g.fz = e.vel.z / l; g.kk = 1; g.hw = Math.max(w.cols, w.rowsN) * 0.5 * w.spacing + 4;
  }
  for (let i = i0; i < i1; i++) E[i].gid = id;
}
/** Time lock, once per step: every group still ahead of its arrival re-solves the speed its bullets share so that its front
    reaches the traveller at `at`. The front of a radial group (cone, ring, fan, sphere, aimed, line) is r · kk, r = the way
    its bullets have flown and kk = how directly its most direct bullet heads at her NOW (so the bullet she strafes in front of
    is the one that keeps the beat; rings measure in XZ); a wall (curtain) is timed along its own axis while she is in front
    of it. PF.lock s before the beat the speed is committed; a group that had to slow down then regains its launch speed. */
function lockStep(s, pf, dt) {
  const G = pf.groups, B = s.beat, P = s.p.pos, rate = B.rate || 1, dv = PF.accS * dt, kq = Math.min(1, PF.kkRate * dt);
  let live = 0;
  for (let i = 0; i < G.length; i++) {
    const g = G[i]; if (!g.on) continue;
    const px = P.x - g.ox, py = g.mode === 1 ? 0 : P.y - g.oy, pz = P.z - g.oz;
    let d, kk = 1;
    if (g.mode === 2) {
      d = px * g.fx + py * g.fy + pz * g.fz;
      if (!g.free && px * px + py * py + pz * pz - d * d > g.hw * g.hw) g.free = true; // she has left its path: it flies on
    } else {
      d = Math.hypot(px, py, pz) || 1; g.fx = px / d; g.fy = py / d; g.fz = pz / d;
      if (g.kn > 0) g.kk += ((g.kn < 0.3 ? 0.3 : g.kn) - g.kk) * kq;
      g.kn = 0; kk = g.kk;
    }
    if (!g.free && (g.at - B.t) / rate <= PF.lock) g.free = true;
    if (g.free) { // committed: back to the launch speed if it was slowed, then the group is done
      if (g.sp >= g.sp0) { g.on = false; continue; }
      g.sp = Math.min(g.sp0, g.sp + dv); live++; continue;
    }
    const tau = (g.at - B.t) / rate + dt; // the clock has stepped, the bullets move later in this step: they are one step behind it
    if (d < PF.noSpawn) d = PF.noSpawn;
    let sp = (d - g.r * kk) / (tau * kk);
    const lo = Math.max(PF.vMinS[g.wi], PF.slowS * g.sp0), hi = PF.vMaxS[g.wi];
    sp = sp < lo ? lo : sp > hi ? hi : sp;
    if (sp > g.sp + dv) sp = g.sp + dv; else if (sp < g.sp - dv) sp = g.sp - dv;
    g.sp = sp; g.r += sp * dt; live++;
  }
  pf.locked = live;
  const E = s.enemy, GM = PF.groups - 1;
  for (let i = 0; i < E.length; i++) {
    const e = E[i], id = e.gid; if (!id) continue;
    const g = G[id & GM];
    if (g.id !== id || !g.on) { e.gid = 0; continue; }
    const l = Math.hypot(e.vel.x, e.vel.y, e.vel.z); if (l < 1e-6) continue;
    if (g.mode !== 2) { const c = (e.vel.x * g.fx + e.vel.y * g.fy + e.vel.z * g.fz) / l; if (c > g.kn) g.kn = c; }
    const k = g.sp / l; e.vel.x *= k; e.vel.y *= k; e.vel.z *= k;
  }
}

// ------------------------------------------------------------------ per step (WB.duel.step calls it)
function step(s, dt) {
  const pf = s.duel && s.duel.pf; if (!pf || !s.beat.on) return;
  const B = s.beat, ch = pf.chart, n = ch.beats.length;
  // plan every beat whose arrival window opens
  while (pf.k < n && ch.beats[pf.k] - PF.ahead * (pf.k + 1 < n ? ch.beats[pf.k + 1] - ch.beats[pf.k] : B.len) <= B.t) plan(s, pf, pf, pf.k++);
  // [play 8] the scout reads on: what the same walk will queue later
  { const q = pf.sc; if (q.k < pf.k) q.k = pf.k; while (q.k < n && ch.beats[q.k] - PF.scout * (q.k + 1 < n ? ch.beats[q.k + 1] - ch.beats[q.k] : B.len) <= B.t) plan(s, pf, q, q.k++); }
  // launch what is due
  for (let i = 0; i < pf.waves.length; i++) { const w = pf.waves[i]; if (w.on && w.launch <= B.t) { w.on = false; fire(s, pf, w); } }
  if (s.phase === 'fight') look(s, pf);
  // groups in flight keep their appointment with the beat
  lockStep(s, pf, dt);
  // warnings run out
  const Wn = s.warnings; let m = 0;
  for (let i = 0; i < Wn.length; i++) { const x = Wn[i]; x.time = Math.max(0, x.time - dt); if (x.time > 0 || x.kind === 'line') Wn[m++] = x; }
  Wn.length = m;
  s.warning = m ? Wn[0] : null;
}
/** [play 8] pf.ahead: the next TELEGRAPHED wave that has not left her hand yet — {at (song time it reaches the traveller), launch (song time
    it leaves her), kind, heavy, shape, n, sure (true once it is queued; before that `launch` still follows the distance)} or null.
    Known ≥ 2 beats before its launch (PF.scout), kept until it launches, then the one after it. One reused object. */
function look(s, pf) {
  const D = s.duel, t = s.beat.t, O = pf.aheadO, b = s.boss, P = s.p.pos; let best = 1e9;
  pf.ahead = null; if (!b || (D.enc && D.enc.on)) return;
  for (let i = 0; i < pf.waves.length; i++) {
    const w = pf.waves[i]; if (!w.on || !w.tele || w.n <= 0 || w.launch <= t || w.launch >= best || D.broken[w.song]) continue;
    best = w.launch; O.at = w.at; O.launch = w.launch; O.kind = w.kind; O.heavy = BL.kind(w.kind).w === 1; O.shape = w.shape; O.n = w.n; O.sure = true; pf.ahead = O;
  }
  let d3 = -1, len = 0;
  for (let i = 0; i < pf.seen.length; i++) {
    const w = pf.seen[i]; if (!w.on) continue;
    if (D.broken[w.song] || (!w.own && w.k < pf.k)) { w.on = false; continue; } // the real planner has been there: its own word counts
    if (d3 < 0) { d3 = Math.hypot(P.x - b.pos.x, P.y - b.pos.y, P.z - b.pos.z); len = s.beat.len; }
    let la;
    if (w.own) la = w.v > 0 ? w.at - d3 / w.v : w.launch;
    else { const d = Math.max(PF.noSpawn, w.shape === 'ring' ? Math.hypot(P.x - b.pos.x, P.z - b.pos.z) : d3), L2 = w.lead || clamp(Math.round(d / (PF.vPref[w.heavy ? 1 : 0] * len)), PF.leadMin, PF.leadMax); la = Math.max(PF.launchFrom, w.at - L2 * len); }
    if (la <= t) { if (w.own) w.on = false; continue; }
    if (la >= best) continue;
    best = la; O.at = w.at; O.launch = la; O.kind = w.kind; O.heavy = w.heavy; O.shape = w.shape; O.n = w.n; O.sure = false; pf.ahead = O;
  }
}
/** [score] Everything she would throw over the whole piece, from the chart alone: a dry walk of the same planner.
    → flat list [at, heavy 0/1, n, own 0/1 (from the voice's own queue), …] in planning order. mode = a tier id. */
function survey(chart, keeper, mode) {
  const s = { mode, phase: 'fight', events: [], warnings: [], enemy: [], clock: 0, duel: { broken: [false, false, false], pf: null, st: null, state: 'play', chart, song: 0 },
    beat: { on: true, chart, t: 0, rate: 1, len: 60 / (chart.bpm || 120), i: 0, ph: 0, bar: 0, inBar: 0, meter: chart.meter, cur: {}, jc: {}, free: !!chart.free },
    p: { pos: { x: 0, y: 30, z: -32 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, wind: 0, windOn: false, speed: 0 }, boss: { pos: { x: 0, y: 30, z: 0 }, vel: { x: 0, y: 0, z: 0 } } };
  const pf = start(s, chart, keeper), q = pf.sc, out = q.list = [];
  for (let k = 0; k < chart.beats.length; k++) plan(s, pf, q, k);
  return out;
}
/** Drop every planned wave of movement j (its hp broke: 余韵). */
function silence(s, j) {
  const pf = s.duel && s.duel.pf; if (!pf) return;
  for (const w of pf.waves) if (w.on && w.song === j) { w.on = false; if (w.warn) { const i = s.warnings.indexOf(w.warn); if (i >= 0) s.warnings.splice(i, 1); } }
}

// ------------------------------------------------------------------ the library of voice parts (keepers compose theirs)
/* Each part is (c, ev|sec) → bullets promised. Parts keep one scratch option object each: calling them allocates nothing. */
const voices = {
  /** Cone of light toward the traveller with a gap that walks one slot per beat. */
  cone(kind, o = {}) {
    const q = { shape: 'cone', n: o.n || 18, cone: o.cone || 0.92, spread: o.spread || 0.4, gapN: o.gapN || 9, gapW: o.gapW || 2, gapAt: 0, phase: 0, opt: o.opt || null, tele: !!o.tele, at: undefined };
    return (c) => { q.gapAt = c.k * (o.walk || 1); q.phase = c.k * 0.34; return c.arrive(kind, q); };
  },
  /** Horizontal rings expanding from her, one per lift (elevation slope); a gap every gapN slots. Telegraphed. */
  ring(kind, o = {}) {
    const q = { shape: 'ring', n: o.n || 24, lifts: o.lifts || null, wave: o.wave || 0, gapN: o.gapN || 8, gapW: o.gapW || 1, gapAt: 0, phase: 0, opt: o.opt || null, tele: o.tele !== false, hard: !!o.hard, at: undefined, nMin: o.nMin || 6 };
    return (c) => { q.gapAt = c.k; q.phase = c.k * 0.38; return c.arrive(kind, q); };
  },
  /** A telegraphed, locked line of heavy bullets in a diamond (hard: only 铃波 / 摇铃 break it). */
  line(kind, o = {}) {
    const q = { shape: 'line', n: o.n || 25, size: o.size || 4, opt: o.opt || null, at: undefined, nMin: 5 };
    return (c) => c.arrive(kind, q);
  },
  /** A fan across the aim, one per row offset. */
  fan(kind, o = {}) {
    const q = { shape: 'fan', n: o.n || 10, spread: o.spread || 0.7, rows: o.rows || [0], opt: o.opt || null, at: undefined, nMin: 3 };
    return (c) => c.arrive(kind, q);
  },
  /** A string of light bullets: one aimed bullet per `every` sixteenths, swinging sideways. */
  string(kind, o = {}) {
    const q = { shape: 'aimed', n: 1, fixed: true, off: 0, offY: 0, opt: o.opt || null, at: 0 };
    return (c) => {
      const n = Math.max(1, Math.round((o.n || 4) * Math.min(1, c.dens + 0.2))), sub = c.len / 4 * (o.every || 1), sw = o.swing || 0.09;
      let got = 0;
      for (let j = 0; j < n; j++) { q.at = c.at + j * sub; q.off = (j - (n - 1) / 2) * sw * (c.k & 1 ? 1 : -1); got += c.arrive(kind, q); }
      return got;
    };
  },
  /** A slow wall across the aim with one hole that walks. */
  curtain(kind, o = {}) {
    const q = { shape: 'curtain', n: o.n || 35, cols: o.cols || 7, rowsN: o.rows || 5, spacing: o.spacing || 2.6, holeC: 0, holeR: 0, holeW: o.holeW || 1, opt: o.opt || null, at: undefined, nMin: 10 };
    return (c) => { q.holeC = 1 + (c.k % Math.max(1, q.cols - 2)); q.holeR = 1 + ((c.k >> 1) % Math.max(1, q.rowsN - 2)); return c.arrive(kind, q); };
  },
  /** n aimed bullets in a small fan; heavy ones are telegraphed. */
  aimed(kind, o = {}) {
    const q = { shape: 'aimed', n: o.n || 1, spread: o.spread || 0.12, tele: o.tele !== undefined ? o.tele : BL.kind(kind).w === 1, opt: o.opt || null, at: undefined, fixed: !!o.fixed };
    return (c) => c.arrive(kind, q);
  },
  /** A full sphere (large: telegraphed). */
  sphere(kind, o = {}) {
    const q = { shape: 'sphere', n: o.n || 32, tele: true, opt: o.opt || null, at: undefined, nMin: 12 };
    return (c) => c.arrive(kind, q);
  },
  /** Sparse aimed shots for calm passages: n light shots on the beat, the second half a bar later. */
  calm(kind, o = {}) {
    const q = { shape: 'aimed', n: o.n || 2, spread: o.spread || 0.16, fixed: true, opt: o.opt || null, at: 0 };
    return (c) => { q.at = c.at; let g = c.arrive(kind, q); if (o.twice !== false && !c.once) { q.at = c.at + c.len * Math.max(1, c.chart.meter >> 1); g += c.arrive(kind, q); } return g; };
  },
  /** All parts at once. */
  both(...parts) { return (c, x) => { let n = 0; for (let i = 0; i < parts.length; i++) n += parts[i](c, x); return n; }; },
  /** Parts in turn, one per call. */
  turn(...parts) { const n = new WeakMap(); return (c, x) => { const i = n.get(c) | 0; n.set(c, i + 1); return parts[i % parts.length](c, x); }; }, // [orch] the count belongs to the performance (its ctx): a second duel starts from 0 again
  /** Only when the event is at least this strong (else the next part, if any). */
  strong(min, part, weak) { return (c, ev) => (ev && ev.s >= min * (c.strong || 1) ? part(c, ev) : weak ? weak(c, ev) : 0); }, // [score] c.strong < 1 on hard and wild
  /** The signature: `part` on every `every` beats for `beats` beats from the peak's start (announced by the performer). */
  peak(part, o = {}) {
    return (c, sec) => {
      const t0 = c.at, k0 = c.k, every = o.every || 2, n = Math.max(1, Math.floor((o.beats || 8) / every)); let got = 0;
      for (let j = 0; j < n; j++) { c.at = t0 + j * every * c.len; if (c.at >= sec.t1) break; c.k = k0 + j * every; got += part(c, sec); }
      c.at = t0; c.k = k0;
      return got;
    };
  },
};

WB.perform = { PF, start, seek, step, silence, voices, density, survey }; // [score] survey
})(typeof globalThis !== 'undefined' ? globalThis : this);
