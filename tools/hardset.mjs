#!/usr/bin/env node
/* [play 7b] The hard set: run WB.analyse on every piece of tests/pieces.cjs and print one table against the truth.
   node tools/hardset.mjs [--only a,b] [--sr 44100] [--rates] [--long] [--mem] [--json out.json]
     --rates  the same piece (steady-128) at 22.05 · 44.1 · 48 · 96 kHz: beats must agree within 10 ms
     --long   adds the 12-minute and 13-minute pieces (≈ 1 min) · --mem  peak memory of a 12-min stereo 96 kHz analysis
   Columns: piece · class · bpm true → found (oct = an octave of the truth) · F (± 70 ms, octave-aware; ✓ ≥ target) · metre · downbeat ·
   conf · free · sections hit/missed/invented (± 1 bar) · events P/R (± 50 ms) · key · movements (on bars? min s) · s of work · longest slice ms
   Targets: metric F ≥ 0.92 + right metre · change F ≥ 0.85 · free: free ∧ conf ≤ 0.4 · conf < 0.5 wherever F < 0.7 · reason pieces end in their code.
   Never plays a sound. */
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const WB = require('../tests/load.cjs');
const P = require('../tests/pieces.cjs');
const A = WB.analyse;

const argv = process.argv.slice(2), flag = (n) => argv.includes('--' + n), val = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const SR = +val('sr', 44100), only = val('only', '') ? val('only').split(',') : null;
const NOTE = { 'quiet-40db': 'master −40 dBFS', clipped: 'clipped ×9', 'l-minus-r': 'L = −R', 'hum-dc': '−32 dB + 50 Hz hum + DC', gap: '' };

/** Run one analysis sliced like the page (≤ 7 ms by performance.now). */
export function run(x, slice = 7) {
  const t0 = performance.now(); let worst = 0, n = 0, err = null, j = null;
  try {
    j = A.job(x.ch, x.sr, { id: x.name, title: x.name, clock: () => performance.now(), repeat: true });
    for (;;) { const a = performance.now(), p = j.step(slice); const d = performance.now() - a; if (d > worst) worst = d; n++; if (p >= 1) break; }
  } catch (e) { err = e; }
  return { job: j, chart: j && j.chart, reason: j && j.reason, err, secs: (performance.now() - t0) / 1000, worst, slices: n };
}
const near = (arr, t, tol) => arr.some((u) => Math.abs(u - t) <= tol);
function score(x, r) {
  const c = r.chart; let T = x.truth; const o = { name: x.name, cls: x.cls, sr: x.sr, dur: x.dur, secs: r.secs, worst: r.worst, reason: r.reason || null, err: r.err ? String(r.err.message || r.err) : null };
  if (!c) return o;
  if (c.pass && T.beats && T.beats.length) { // a short piece heard n times: the truth repeats with it
    const L = c.pass.len, tile = (a) => [].concat(...Array.from({ length: c.pass.n }, (_, k) => a.map((t) => t + k * L)));
    x = Object.assign({}, x, { truth: Object.assign({}, T, { beats: tile(T.beats), downs: tile(T.downs || []), onsets: tile(T.onsets || []), bounds: T.bounds.concat(Array.from({ length: c.pass.n - 1 }, (_, k) => (k + 1) * L)), music: [[T.music[0][0], T.music[0][1] + (c.pass.n - 1) * L]] }) });
  }
  const T2 = x.truth;
  o.free = !!c.free; o.pass = c.pass ? c.pass.n : 0; o.conf = c.conf; o.meter = c.meter; o.av = c.av;
  const B = c.beats, iv = []; for (let i = 1; i < B.length; i++) iv.push(B[i] - B[i - 1]); iv.sort((a, b) => a - b);
  o.bpm = iv.length ? 60 / iv[iv.length >> 1] : 0;
  T = T2;
  if (T.beats && T.beats.length) {
    const f = P.fbest(B, T); o.F = f.x1; o.Foct = Math.max(f.x2, f.h0, f.h1); o.octLabel = f.x2 >= Math.max(f.h0, f.h1) ? '×2' : '½';
    const tb = T.bpm || 0; o.tbpm = tb;
    o.oct = tb && (Math.abs(o.bpm / tb - 2) < 0.1 || Math.abs(o.bpm / tb - 0.5) < 0.05 || (T.alt || []).some((a) => Math.abs(o.bpm / a - 1) < 0.05));
    // downbeats
    if (T.downs && T.downs.length && !c.free) {
      const D = []; for (let i = c.bar0; i < B.length; i += c.meter) D.push(B[i]);
      const span = T.music && T.music.length ? T.music : [[0, 1e9]];
      const inside = D.filter((t) => span.some(([a, b]) => t >= a && t <= b));
      let ok = 0; const which = {}; const tb0 = T.beats;
      for (const t of inside) {
        if (near(T.downs, t, 0.07)) { ok++; continue; }
        let k = 0, best = 1e9; for (let i = 0; i < tb0.length; i++) { const d = Math.abs(tb0[i] - t); if (d < best) { best = d; k = i; } }
        if (best <= 0.07) { const w = k % T.meter; which[w] = (which[w] || 0) + 1; } else which.off = (which.off || 0) + 1;
      }
      o.down = inside.length ? ok / inside.length : 0;
      o.downWhich = Object.entries(which).sort((a, b) => b[1] - a[1]).map(([k, v]) => (k === 'off' ? 'off' : 'b' + (+k + 1)) + ':' + v).slice(0, 2).join(' ');
    }
    // events against onsets
    if (T.onsets && T.onsets.length) { const ev = P.merge(c.events.map((e) => e.t)), m = P.fmeasure(ev, T.onsets, 0.05); o.evP = m.p; o.evR = m.r; }
    // sections
    const bar = (T.meter || 4) * 60 / (T.bpm || 120);
    const cb = c.sections.slice(1).map((s) => s.t0), tb2 = T.bounds || [];
    o.secHit = tb2.filter((t) => near(cb, t, bar)).length; o.secMiss = tb2.length - o.secHit; o.secInv = cb.filter((t) => !near(tb2, t, bar)).length;
    // movements
    const mv = c.songs.map((s) => s.t1 - s.t0); o.mvMin = Math.min(...mv);
    const mb = c.songs.slice(1).map((s) => s.t0);
    o.mvOnBar = T.downs && T.downs.length ? mb.every((t) => near(T.downs, t, 0.07)) : null;
  } else {
    o.F = null; const mv = c.songs.map((s) => s.t1 - s.t0); o.mvMin = Math.min(...mv);
  }
  if (T.key && c.key) { const k = c.key, t = T.key; o.key = (k.tonic === t.tonic && k.minor === t.minor) ? 'ok' : ((k.minor !== t.minor && ((t.minor ? t.tonic + 3 : t.tonic + 9) % 12) === k.tonic) ? 'rel' : 'x' + k.tonic + (k.minor ? 'm' : '')); }
  return o;
}
/** Does a row meet its target? → '' | the reason it does not */
export function verdict(x, o) {
  const T = x.truth;
  if (x.expect !== 'chart') { if (x.expect === 'long') return o.reason === 'long' && o.dur > 0 ? '' : 'no long'; return o.reason === x.expect ? '' : 'want ' + x.expect + ' got ' + (o.reason || (o.err ? 'throw' : 'chart')); }
  if (o.err) return 'threw';
  if (!o.conf && o.conf !== 0) return 'no chart';
  const out = [];
  if (x.cls === 'metric') { const F = Math.max(o.F, o.oct ? o.Foct : 0); if (!(F >= 0.92)) out.push('F'); if (o.meter !== T.meter && !(T.meter === 2 && o.meter === 4)) out.push('metre'); if (o.free) out.push('free'); }
  if (x.cls === 'change') { const F = Math.max(o.F, o.oct ? o.Foct : 0); if (!(F >= 0.85)) out.push('F'); }
  if (x.cls === 'free') { if (!o.free) out.push('not free'); if (o.conf > 0.4) out.push('conf'); }
  if (o.F !== null && o.F !== undefined && Math.max(o.F, o.oct ? o.Foct : 0) < 0.7 && o.conf >= 0.5) out.push('conf lies');
  if (o.mvMin < 12) out.push('mv<12s');
  if (o.mvOnBar === false && !o.free) out.push('mv off bar');
  return out.join(' ');
}
const f2 = (x) => (x === null || x === undefined ? '–' : x.toFixed(2));
function row(x, o) {
  const v = verdict(x, o);
  const bpm = o.bpm ? `${o.tbpm ? o.tbpm.toFixed(0) : '–'}→${o.bpm.toFixed(1)}${o.oct ? ' oct' : ''}` : '–';
  const F = o.F === null || o.F === undefined ? '–' : `${f2(o.F)}${o.Foct > o.F + 0.05 ? ' (' + o.octLabel + ' ' + f2(o.Foct) + ')' : ''}`;
  return `| ${x.name}${x.sr !== 44100 ? ' @' + x.sr / 1000 : ''} | ${x.cls} | ${bpm} | ${F} | ${x.truth.meter || '–'}/${o.meter || '–'} | ${o.down === undefined ? '–' : (o.down * 100).toFixed(0) + '%' + (o.down < 0.9 && o.downWhich ? ' ' + o.downWhich : '')} | ${f2(o.conf)} | ${o.free === undefined ? '–' : o.free ? 'free' : '·'} | ${o.secHit === undefined ? '–' : o.secHit + '/' + o.secMiss + '/' + o.secInv} | ${o.evP === undefined ? '–' : f2(o.evP) + '/' + f2(o.evR)} | ${o.key || '–'} | ${o.mvMin === undefined ? '–' : (o.mvOnBar === false ? 'off ' : o.mvOnBar ? 'bar ' : '') + o.mvMin.toFixed(0)} | ${o.secs.toFixed(2)} | ${o.worst.toFixed(1)} | ${o.reason || (o.err ? 'THROW' : '')} | ${v ? '✗ ' + v : '✓'} |`;
}
const HEAD = '| piece | class | bpm true→found | F ±70 ms | metre t/f | downbeat | conf | free | sections h/m/i | events P/R | key | movements | s | slice ms | reason | target |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |';

// ------------------------------------------------------------------ [play 7b] the second table: does the level follow the music?
/* node tools/hardset.mjs --level [--only a,b] [--keeper xianyue] [--keepers]  (--keepers: the four rule pieces × every keeper)
   per piece: (a) corr(bullets alive per beat smoothed over 2 bars, chart energy) ≥ 0.6 · quiet = alive in break/silence ÷ peak ≤ 0.15
   and > 0 (breathes) · (b) peak event within ± 1 beat of the first peak's downbeat · densest 8 bars inside the loudest 8 · (c) arrivals
   on a true beat or onset ± 40 ms (free ± 60) · (d) longest gap between arrivals in build/peak ≤ 0.6 s · born/s and alive max ·
   telegraph ≥ 0.6 s · hits by a bullet seen < 0.45 s · rhythm dps vs dodge dps · idle wins? */
let K = null, TAP = null;
function tapSteps() {
  if (K) return; K = require('../tests/duelkit.cjs');
  const S = WB.sim, step0 = S.step;
  S.step = function (st, inp, dt) { step0(st, inp, dt); if (TAP && st.duel) for (const e of st.events) TAP(st, e); };
}
function truthOf(x, c) {
  let T = x.truth;
  if (c.pass && T.beats && T.beats.length) { const L = c.pass.len, tile = (a) => [].concat(...Array.from({ length: c.pass.n }, (_, k) => a.map((t) => t + k * L))); T = Object.assign({}, T, { beats: tile(T.beats), onsets: tile(T.onsets || []), music: [[0, c.dur]] }); }
  return T;
}
function levelRun(x, c, keeper, profile) {
  tapSteps();
  const CH = WB.chart, n = c.beats.length, gate = K.gateOf(keeper);
  const rec = { bornB: new Float64Array(n), alive: new Float64Array(n), cnt: new Float64Array(n), born: new Float64Array(Math.ceil(c.dur) + 2), ats: new Map(), warns: [], peak: [], lull: [], hitsUnseen: 0, hits: 0, seenW: new WeakSet(), maxAlive: 0 };
  const cur = {};
  const look = (s) => {
    if (s.phase !== 'fight' || !s.duel) return;
    const B = s.beat, i = CH.at(c, B.t, cur).i; if (i < 0 || i >= n) return;
    let live = 0;
    for (const e of s.enemy) {
      if (e.guard) continue; if (!(e.at > 0 && e.at < B.t - 0.3)) live++; // what she will meet: not what already passed her
      if (e.age <= 1 / 60 + 1e-6) { e._sv = e.vis < 0.5 ? -1 : 0; rec.born[Math.floor(B.t)]++; rec.bornB[i]++; if (e.at > 0) { const k = Math.round(e.at * 1000); if (!rec.ats.has(k)) rec.ats.set(k, { at: e.at, song: s.duel.song }); } }
      else if (e._sv === -1 && !(e.vis < 0.5)) e._sv = e.age;
    }
    rec.alive[i] += live; rec.cnt[i]++; if (live > rec.maxAlive) rec.maxAlive = live;
    for (const w of s.warnings) if (!rec.seenW.has(w)) { rec.seenW.add(w); rec.warns.push(w.at > 0 ? w.at - B.t : w.max); } // seen from the warning to the arrival
  };
  TAP = (s, e) => {
    if (e === 'peak') rec.peak.push(s.beat.t);
    else if (e === 'lull') rec.lull.push(s.beat.t);
    else if (e === 'hit') { // the bullet that hit: nearest to her; how long had it been seen?
      let best = null, bd = 9; const P = s.p.pos;
      for (const q of s.enemy) { const d = Math.hypot(q.p.x - P.x, q.p.y - P.y, q.p.z - P.z) - q.r; if (d < bd) { bd = d; best = q; } }
      rec.hits++; if (best && (best._sv === undefined || best._sv < 0 || best.age - best._sv < 0.45)) rec.hitsUnseen++;
    }
  };
  const use = { shoot: profile !== 'still', strike: true, loop: true, skim: true, bell: true, dash: true };
  const base = profile === 'idle' ? K.idleBot : profile === 'rhythm' ? K.beatPress(K.tradBot({ use })) : profile === 'ribbon' ? K.PROFILES.ribbon({ sight: 0, use, lag: 0 }) : K.tradBot({ use });
  const bot = (s, i) => { look(s); return base(s, i); };
  const r = K.playDuel('normal', bot, { gate, chart: c, bells: profile === 'ribbon' ? gate.bells.slice() : [] });
  TAP = null; r.rec = rec; delete r.state; return r;
}
function corr(a, b) { const n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; } return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0; }
export function levelRow(x, c, keeper) {
  const T = truthOf(x, c), still = levelRun(x, c, keeper, 'still'), R = still.rec, n = c.beats.length, m = c.meter;
  // (a) alive per beat, smoothed over two bars, against the chart's energy (inside the fight: after the welcome's first arrivals)
  const al = new Float64Array(n); for (let i = 0; i < n; i++) al[i] = R.cnt[i] ? R.alive[i] / R.cnt[i] : 0;
  const sm = new Float64Array(n), w = 2 * m; for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = Math.max(0, i - w + 1); j <= i; j++) { s += al[j]; k++; } sm[i] = s / k; }
  const e2 = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = Math.max(0, i - w + 1); j <= i; j++) { s += c.energy[j]; k++; } e2[i] = s / k; }
  const WEL = WB.perform.PF.welcome; // the welcome (first 24 s, a global decision) is left out of (a) and (d)
  const i0 = Math.min(n - 1, WB.chart.at(c, WEL, {}).i), A1 = Array.from(sm.slice(i0)), E1 = Array.from(e2.slice(i0));
  const o = { name: x.name, keeper, cls: x.cls, bpm: c.bpm, free: c.free, corr: corr(A1, E1) };
  { let m1 = 0, m2 = 0; for (const v of E1) { m1 += v; m2 += v * v; } m1 /= E1.length || 1; o.estd = Math.sqrt(Math.max(0, m2 / (E1.length || 1) - m1 * m1)); } // a flat piece has nothing to follow
  const top = A1.slice().sort((p, q) => p - q)[Math.floor(A1.length * 0.95)] || 1;
  // quiet stretches: sections 'break' and the true silence → alive share of the peak, and does it breathe (an arrival every 2 bars)?
  const quiet = c.sections.filter((q) => q.kind === 'break' && q.t0 > 8);
  let qs = 0, qn = 0, breathe = true;
  for (const q of quiet) {
    const a = WB.chart.at(c, q.t0, {}).i, b = WB.chart.at(c, q.t1, {}).i; for (let i = a + m; i < b; i++) { qs += sm[i]; qn++; }
    const ats = [...R.ats.values()].map((v) => v.at).filter((t) => t >= q.t0 && t < q.t1).sort((p, q2) => p - q2);
    const barL = m * 60 / c.bpm; let last = q.t0; for (const t of ats) { if (t - last > 2.2 * barL) breathe = false; last = t; } if (q.t1 - last > 2.2 * barL && q.t1 - q.t0 > 3 * barL) breathe = false;
  }
  o.quiet = qn ? qs / qn / top : null; o.breathe = quiet.length ? breathe : null; o.lull = R.lull.length;
  // (b) the first peak: announced, on its downbeat ± 1 beat
  const pk = c.sections.find((q) => q.kind === 'peak' && q.t0 > 4);
  const beatL = 60 / c.bpm;
  const atsAll = [...R.ats.values()].map((v) => v.at);
  o.peakAt = pk ? (R.peak.some((t) => t <= pk.t0 + 0.05 && pk.t0 - t <= 8 * beatL) && atsAll.length ? Math.min(...atsAll.map((t) => Math.abs(t - pk.t0))) / beatL : Infinity) : null; // announced, then arriving on its downbeat
  // the densest 8 bars of the fight (alive + born per beat) inside the loudest 8 bars of the piece (overlap ≥ half)
  const W8 = 8 * m; let be = -1, bi = 0, bd = -1, di = 0, se = 0, sd = 0;
  for (let i = 0; i < n; i++) { se += c.energy[i]; sd += al[i] + R.bornB[i]; if (i >= W8) { se -= c.energy[i - W8]; sd -= al[i - W8] + R.bornB[i - W8]; } if (i >= W8 - 1) { if (se > be) { be = se; bi = i; } if (sd > bd) { bd = sd; di = i; } } }
  let ed = 0; for (let i = Math.max(0, di - W8 + 1); i <= di; i++) ed += c.energy[i];
  o.dense = be > 0 ? ed / be : 1; // the energy of the densest 8 bars ÷ that of the loudest 8 bars (≥ 0.9: the fight is densest where the music is loudest) o.denseAt = 'loud ' + c.beats[Math.max(0, bi - W8 + 1)].toFixed(1) + ' dense ' + c.beats[Math.max(0, di - W8 + 1)].toFixed(1);
  // (c) arrivals on what is heard
  const truth = P.merge((T.beats || []).concat(T.onsets || [])), tol = x.cls === 'free' ? 0.06 : 0.04, ats = [...R.ats.values()].map((v) => v.at).sort((p, q) => p - q);
  if (truth.length) { let hit = 0; o.offs = []; for (const t of ats) { if (near(truth, t, tol)) hit++; else if (o.offs.length < 12) { const a = WB.chart.at(c, t, {}); o.offs.push(t.toFixed(2) + '@' + a.ph.toFixed(2)); } } o.onHeard = ats.length ? hit / ats.length : 0; } else o.onHeard = null;
  // (d) longest gap between arrivals inside build / peak sections (skipping the first 8 s and movement seams)
  let gap = 0; const bp = c.sections.filter((q) => (q.kind === 'build' || q.kind === 'peak') && q.t1 > 8);
  for (const q of bp) { const a2 = ats.filter((t) => t >= Math.max(q.t0, WEL) + 1 && t < q.t1 - 0.5); for (let k = 1; k < a2.length; k++) if (a2[k] - a2[k - 1] > gap && !c.songs.some((g) => g.t0 > a2[k - 1] - 0.05 && g.t0 < a2[k] + 2)) { /* a movement's seam is its breath */ gap = a2[k] - a2[k - 1]; o.gapAt = a2[k - 1].toFixed(2) + '–' + a2[k].toFixed(2) + ' ' + q.kind; } }
  { const q4 = []; for (let i = i0; i + 4 * m <= n; i += 4 * m) { let a = 0, e = 0; for (let j = i; j < i + 4 * m; j++) { a += sm[j]; e += e2[j]; } q4.push(Math.round(a / 4 / m) + ':' + (e / 4 / m).toFixed(2)); } o.curve = q4.join(' '); }
  o.gap = gap; o.bornMax = Math.max(...R.born); o.aliveMax = R.maxAlive;
  o.tele = R.warns.length ? Math.min(...R.warns) : null; o.unseenStill = R.hitsUnseen;
  // bots
  const rh = levelRun(x, c, keeper, 'rhythm'), dg = levelRun(x, c, keeper, 'dodge'), id = levelRun(x, c, keeper, 'idle');
  o.rh = rh.dps; o.dg = dg.dps; o.rhEnd = rh.end; o.idleEnd = id.end; o.unseen = rh.rec.hitsUnseen + dg.rec.hitsUnseen + R.hitsUnseen; o.hitsRh = rh.hits; o.hitsDg = dg.hits;
  return o;
}
function levelVerdict(o) {
  const out = [];
  if (!(o.corr >= 0.6) && o.estd >= 0.08) out.push('a:corr');
  if (o.quiet !== null && !(o.quiet <= 0.15)) out.push('a:quiet');
  if (o.breathe === false) out.push('a:dead air');
  if (o.peakAt !== null && !(o.peakAt <= 1.01)) out.push('b:peak');
  if (!(o.dense >= 0.9)) out.push('b:dense');
  if (o.onHeard !== null && !(o.onHeard >= (o.cls === 'free' ? 0.75 : 0.85))) out.push('c:arrive');
  if (!(o.gap <= 0.6 + 1e-6)) out.push('d:gap');
  if (o.tele !== null && !(o.tele >= 0.6 - 1e-6)) out.push('d:tele');
  if (o.unseen) out.push('unseen hits');
  if (o.idleEnd === 'win') out.push('idle wins');
  if (o.cls === 'free' ? !(o.rh >= o.dg - 1e-9) : !(o.rh > o.dg)) out.push('beat no matter');
  return out.join(' ');
}
const LHEAD = '| piece | keeper | bpm | corr ≥ .6 | quiet ≤ .15 · breathes · lull | peak ± beats | dense/loud energy ≥ .9 | on heard | gap s ≤ .6 | born/s max · alive max | tele s ≥ .6 | rhythm/dodge dps | idle | unseen | target |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |';
function lrow(o) {
  const v = levelVerdict(o);
  return `| ${o.name} | ${o.keeper} | ${o.bpm}${o.free ? ' free' : ''} | ${f2(o.corr)}${o.estd < 0.08 ? ' (flat ' + o.estd.toFixed(2) + ')' : ''} | ${o.quiet === null ? '–' : f2(o.quiet)} · ${o.breathe === null ? '–' : o.breathe ? 'yes' : 'NO'} · ${o.lull} | ${o.peakAt === null ? '–' : isFinite(o.peakAt) ? o.peakAt.toFixed(1) : 'none'} | ${f2(o.dense)} | ${o.onHeard === null ? '–' : (o.onHeard * 100).toFixed(0) + '%'} | ${o.gap.toFixed(2)} | ${o.bornMax} · ${o.aliveMax} | ${o.tele === null ? '–' : o.tele.toFixed(2)} | ${o.rh.toFixed(1)}/${o.dg.toFixed(1)} | ${o.idleEnd} | ${o.unseen} | ${v ? '✗ ' + v : '✓'} |`;
}
async function level() {
  let names = P.names().filter((n) => !/^len-1|^silence$/.test(n));
  if (only) names = only;
  const keeper = val('keeper', 'xianyue'), json = [];
  console.log(LHEAD);
  const rows = [];
  if (flag('keepers')) {
    for (const n of only || ['steady-60', 'steady-174', 'rubato-flute', 'len-20s']) {
      const x = P.make(n, { sr: 44100 }), c = run(x).chart;
      for (const k of Object.keys(WB.duel.keepers)) { const o = levelRow(x, c, k); console.log(lrow(o)); json.push(o); }
    }
  } else {
    for (const n of names) { const x = P.make(n, { sr: 44100 }), c = run(x).chart; const o = levelRow(x, c, keeper); console.log(lrow(o)); json.push(o); }
  }
  if (val('json')) fs.writeFileSync(val('json'), JSON.stringify(json, null, 1));
}

async function main() {
  if (flag('level')) return level();
  const rows = [], json = [];
  let names = P.names().filter((n) => !/^len-1[23]/.test(n));
  if (flag('long')) names.push('len-12min', 'len-13min');
  if (only) names = only;
  console.log(HEAD);
  for (const n of names) {
    const x = P.make(n, { sr: SR }), r = run(x), o = score(x, r);
    const line = row(x, o); console.log(line); rows.push(line); json.push(o);
    if (n === 'len-12min') console.log(`  ↳ ${(o.secs / (x.dur / 60)).toFixed(2)} s of work per minute of audio at ${SR / 1000} kHz`);
  }
  if (flag('rates')) {
    console.log('\nsame piece at four sample rates (steady-128): beats vs 44.1 kHz');
    const ref = run(P.make('steady-128', { sr: 44100 })).chart.beats;
    for (const sr of [22050, 44100, 48000, 96000]) {
      const x = P.make('steady-128', { sr }), r = run(x), o = score(x, r), B = r.chart.beats;
      let worst = 0, m = 0; for (const t of B) { let d = 1e9; for (const u of ref) d = Math.min(d, Math.abs(u - t)); if (d < 0.2) { worst = Math.max(worst, d); m++; } }
      console.log(`  ${(sr / 1000).toFixed(2)} kHz  beats ${B.length} (ref ${ref.length})  max |Δ| ${(worst * 1000).toFixed(1)} ms  F ${f2(o.F)}  ${r.secs.toFixed(2)} s  slice ≤ ${r.worst.toFixed(1)} ms  ${worst <= 0.010 && B.length === ref.length ? '✓' : '✗'}`);
      json.push(Object.assign(o, { rate: sr, dRef: worst }));
    }
  }
  if (flag('mem')) {
    global.gc && global.gc();
    const x = P.make('len-12min', { sr: 96000 }); x.ch = [x.ch[0], Float32Array.from(x.ch[0])];
    const inBytes = x.ch.reduce((a, c) => a + c.byteLength, 0);
    global.gc && global.gc();
    const h0 = process.memoryUsage(); let peak = 0;
    const j = A.job(x.ch, x.sr, { clock: () => performance.now() });
    while (j.step(7) < 1) { const m = process.memoryUsage(); peak = Math.max(peak, m.heapUsed + m.arrayBuffers - h0.heapUsed - h0.arrayBuffers); }
    console.log(`\n12-min stereo 96 kHz: input ${(inBytes / 1048576).toFixed(0)} MB (the decoded AudioBuffer: in the page the context decodes at its own 44.1 / 48 kHz = ${(inBytes / 2 / 1048576).toFixed(0)} MB) · analysis adds ≤ ${(peak / 1048576).toFixed(0)} MB`);
  }
  if (val('json')) fs.writeFileSync(val('json'), JSON.stringify(json, null, 1));
}
if (import.meta.url === 'file://' + process.argv[1]) main();
