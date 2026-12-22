/* WB.beat — the beat clock, the strike (拍) judge, combo, resonance (共鸣 / 和鸣) and the on-beat bonuses
   (docs/CONTRACT.md §beat, docs/DESIGN.md §6.5–§6.7). API: docs/api/beat.md.
   The sim owns song time `s.beat.t` and advances it every step; the shell slaves it to the audio clock once a frame.
   Bullet work (pulse, echoes, mutual cancel) lives in WB.duel; this file only judges and keeps score of the rhythm.
   Pure, deterministic, DOM-free; a step allocates nothing (event strings are cached per beat / bar index). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const C = WB.chart, S = WB.sim, I = S._;
const { emit } = I;

// ------------------------------------------------------------------ numbers (finals in docs/api/beat.md, tuned with tests/duel.test.cjs)
const BEAT = {
  miao: 0.050, zhun: 0.110, winShare: 0.22,   // windows (s); both ≤ 22 % of the beat
  halfTol: 0.06,                               // a half-beat counts when a chart event sits within 60 ms of it
  pulseMiao: 9, pulseZhun: 6,                  // pulse radius (m)
  echoMiao: 0.8, echoZhun: 0.4, echoMax: 24, echoCap: 8, // echo damage each; ≤ 24 echoes and ≤ 8 damage per pulse
  mashN: 2, mashAll: 2, mashWin: 0.9, mashBars: 1, // > 2 off-beat presses in a beat, or > 2 presses in 0.9 beat → mash: combo 0, nothing for one bar
  sanCost: 1,                                  // a 散 press takes back one on-beat action of progress toward the next level (never a level)
  resPer: 4, resMax: 4, resMul: 0.1, idleBars: 2, harmonyBars: 8, carriedRes: 1, // [play 8] carriedRes: 共鸣 left by a carried 和鸣 nobody fed
 
  rateMin: 0.92, rateMax: 1.08, slaveK: 1.5, snap: 0.25,
  pulseDecay: 6, downDecay: 3,
  dashInv: 1.6, skimMul: 1.5, loopMul: 1.5, bellMul: 1.3,
};

// cached event strings: no string building per step
const evBeat = [], evBar = [], evRes = ['res:0', 'res:1', 'res:2', 'res:3', 'res:4'];
const beatEv = (i) => (i >= 0 && i < 8192 ? evBeat[i] || (evBeat[i] = 'beat:' + i) : 'beat:' + i);
const barEv = (i) => (i >= 0 && i < 4096 ? evBar[i] || (evBar[i] = 'bar:' + i) : 'bar:' + i);
const STRIKE = { miao: 'strike:miao', zhun: 'strike:zhun', san: 'strike:san' };

// ------------------------------------------------------------------ state
/** Adds s.beat, s.judge, s.bt and the traveller's rhythm fields (S.create calls it). */
function init(s) {
  s.beat = { on: false, chart: null, t: 0, rate: 1, i: 0, ph: 0, len: 0.5, next: 0, bar: 0, inBar: 0, bpm: 0, meter: 4,
    e: 0, lo: 0, mid: 0, hi: 0, pulse: 0, down: 0, free: false, sec: 0, kind: 'calm', song: 0, loop: false, loop0: 0, loop1: 0,
    err: 0, snaps: 0, cur: {}, jc: {} };
  const p = s.p; p.res = 0; p.resT = 0; p.combo = 0; p.comboMax = 0; p.harmony = 0;
  s.judge = null;
  s.bt = { shootPrev: false, press: null, pressT: 0, lastI: -1e9, lastBar: -1e9, lastGrid: -1e9, mashUntil: -1e9,
    off: new Float64Array(4).fill(-1e9), offN: 0, all: new Float64Array(4).fill(-1e9), allN: 0, lastAct: 0, autoPulse: false, dashBonusT: -1e9, judge: { kind: 'san', err: 0, t: 0 },
    count: { miao: 0, zhun: 0, san: 0 } };
}

/** Attach a chart: duels attach the track, exploration attaches the ambient piece. o = {t?, loop? (true | {t0, t1})}. */
function attach(s, chart, o) {
  if (!s.beat) init(s);
  const B = s.beat; o = o || {};
  if (!chart || C.validate(chart)) { detach(s); return false; }
  B.on = true; B.chart = chart; B.t = +o.t || 0; B.rate = 1; B.err = 0;
  B.loop = !!o.loop; B.loop0 = o.loop && o.loop.t0 >= 0 ? o.loop.t0 : 0; B.loop1 = o.loop && o.loop.t1 > B.loop0 ? o.loop.t1 : chart.dur;
  B.cur = {}; B.jc = {}; B.free = !!chart.free; B.bpm = chart.bpm; B.meter = chart.meter; B.pulse = 0; B.down = 0;
  const bt = s.bt; bt.lastI = -1e9; bt.lastBar = -1e9; bt.lastGrid = -1e9; bt.lastAct = B.t;
  read(s);
  bt.lastI = B.i; bt.lastBar = B.bar; // the beat already under way is not announced again
  return true;
}
function detach(s) {
  const B = s.beat; if (!B) return;
  B.on = false; B.chart = null; B.rate = 1; B.pulse = 0; B.down = 0;
}

/** Once a frame from the shell: nudge the rate toward the audio clock (N jumps); an error > 0.25 s snaps. */
function slave(s, audioT) {
  const B = s.beat; if (!B || !B.on || !(audioT >= 0)) return;
  const err = audioT - B.t; B.err = err;
  if (Math.abs(err) > BEAT.snap) { B.t = audioT; B.rate = 1; B.snaps++; B.cur.i = undefined; emit(s, 'beat.snap'); return; }
  const r = 1 + err * BEAT.slaveK;
  B.rate = r < BEAT.rateMin ? BEAT.rateMin : r > BEAT.rateMax ? BEAT.rateMax : r;
}

/** Fill the read-only fields from song time. */
function read(s) {
  const B = s.beat, c = B.chart, a = C.at(c, B.t, B.cur), n = c.beats.length, k = a.i < 0 ? 0 : a.i >= n ? n - 1 : a.i;
  B.i = a.i; B.ph = a.ph; B.len = a.len; B.next = a.next; B.bar = a.bar; B.inBar = a.inBar;
  B.e = c.energy[k]; B.lo = c.lo[k]; B.mid = c.mid[k]; B.hi = c.hi[k];
  const S2 = c.sections; let j = B.sec < S2.length ? B.sec : 0;
  if (!(S2[j].t0 <= B.t && B.t < S2[j].t1)) j = C.sectionAt(c, B.t);
  B.sec = j; B.kind = S2[j].kind; B.song = C.songAt(c, B.t);
}

// ------------------------------------------------------------------ per step (S.step calls it before flight)
/** Advance song time, emit beat:/bar:, find the rising edge of shoot and judge it (→ s.bt.press). */
function step(s, input, dt) {
  const B = s.beat, bt = s.bt, p = s.p;
  const shoot = !!(input && input.shoot), fresh = shoot && (!bt.shootPrev || !!input.again); // again: a second beat key pressed while the first is still down
  bt.shootPrev = shoot; bt.press = null;
  if (!B.on) { if (fresh) bt.press = 'none'; return; }
  B.t += dt * B.rate;
  if (B.loop && B.t >= B.loop1) { B.t = B.loop0 + (B.t - B.loop1); B.cur.i = undefined; bt.lastI = -1e9; bt.lastBar = -1e9; }
  B.pulse *= Math.exp(-BEAT.pulseDecay * dt); B.down *= Math.exp(-BEAT.downDecay * dt);
  read(s);
  if (B.i !== bt.lastI) {
    bt.lastI = B.i; B.pulse = 1; emit(s, beatEv(B.i));
    if (B.inBar === 0 && B.bar !== bt.lastBar) { bt.lastBar = B.bar; B.down = 1; emit(s, barEv(B.bar)); onBar(s); }
  }
  // 和鸣 runs out → back to level 3
  if (p.harmony > 0 && (p.harmony -= dt) <= 0) { p.harmony = 0; p.res = s.bt.carried ? BEAT.carriedRes : 3; p.resT = 0; s.bt.carried = false; emit(s, 'harmony.end'); emit(s, evRes[p.res]); } // [play 8] carried over a movement's bar line and never fed there: little is left
  if (fresh) bt.press = strike(s, input.strikeT >= 0 ? input.strikeT : B.t);
}

function onBar(s) {
  const B = s.beat, bt = s.bt, p = s.p;
  if (p.harmony > 0) { bt.autoPulse = true; return; } // a 准-size pulse on every downbeat (WB.duel fires it)
  if (p.res > 0 && B.t - bt.lastAct > BEAT.idleBars * B.meter * B.len - 1e-3) { p.res--; p.resT = 0; bt.lastAct = B.t; emit(s, evRes[p.res]); }
  if (p.combo && B.t - bt.lastAct > BEAT.idleBars * B.meter * B.len - 1e-3) p.combo = 0;
}

// ------------------------------------------------------------------ judging
/** Windows for the current beat length: {miao, zhun} (s). */
const win = { miao: 0, zhun: 0 };
function windows(len) {
  const cap = BEAT.winShare * len;
  win.zhun = Math.min(BEAT.zhun, cap); win.miao = Math.min(BEAT.miao, cap);
  return win;
}
/** Signed error (s, − early) from song time t to the nearest beat — or to the half-beat when that one is nearer and a chart
    event sits on it. Writes grid time into bt.gridT. */
function errorAt(s, t) {
  const B = s.beat, c = B.chart, a = C.at(c, t, B.jc), L = a.len, d = a.ph * L;
  let e = d <= L - d ? d : d - L;
  const eh = d - 0.5 * L;
  if (Math.abs(eh) < Math.abs(e)) {
    const th = t - eh, E = c.events, k = C.firstEvent(c, th - BEAT.halfTol);
    if (k < E.length && E[k].t <= th + BEAT.halfTol) e = eh;
  }
  s.bt.gridT = t - e; s.bt.len = L;
  if (s.score && s.score.fine) { const d = WB.score.errorTo(s, t); if (Math.abs(d) <= Math.abs(e)) { e = d; s.bt.gridT = t - d; s.bt.len = Math.min(L, s.score.g * WB.score.SC.winGap / BEAT.winShare); } } // [score] hard, wild, free music: her own eighths, sixteenths, notes are grid points too
  return e;
}
/** A fresh press of shoot at song time t → 'miao' | 'zhun' | 'san'. One pulse per grid point. Anti-mash: more than two presses
    inside 0.9 of a beat, or more than two off-beat presses inside one beat → mash: the combo breaks and every press is 散 and
    gives nothing for one bar (renewed while the mashing goes on; plain on-beat presses let it run out). */
function strike(s, t) {
  const B = s.beat, bt = s.bt, p = s.p, e = errorAt(s, t), W2 = windows(bt.len), ae = Math.abs(e), L = bt.len;
  let kind = ae <= W2.miao ? 'miao' : ae <= W2.zhun ? 'zhun' : 'san';
  bt.all[bt.allN++ & 3] = t;
  if (kind === 'san') bt.off[bt.offN++ & 3] = t;
  let na = 0, no = 0;
  for (let k = 0; k < 4; k++) { if (t >= bt.all[k] && t - bt.all[k] < BEAT.mashWin * L) na++; if (t >= bt.off[k] && t - bt.off[k] < L) no++; }
  if (na > BEAT.mashAll || no > BEAT.mashN) {
    if (t >= bt.mashUntil) { p.combo = 0; emit(s, 'mash'); }
    bt.mashUntil = Math.max(bt.mashUntil, t + BEAT.mashBars * B.meter * L); kind = 'san';
  } else if (t < bt.mashUntil) kind = 'san';
  else if (kind !== 'san' && Math.abs(bt.gridT - bt.lastGrid) < 0.01) kind = 'san'; // a second press on the same grid point
  if (kind === 'san') { if (s.phase === 'fight') p.resT = Math.max(0, p.resT - BEAT.sanCost / BEAT.resPer); }
  else {
    bt.lastGrid = bt.gridT; p.combo++; if (p.combo > p.comboMax) p.comboMax = p.combo;
    bt.struck = true; act(s, kind === 'miao' ? 2 : 1); bt.struck = false;
  }
  bt.count[kind]++;
  const J = bt.judge; J.kind = kind; J.err = e; J.t = s.clock; s.judge = J;
  if (s.score) WB.score.strike(s, kind, e, bt.gridT); // [score]
  emit(s, STRIKE[kind]);
  return kind;
}
/** Is song time now within the 准 window of a beat (down: of a downbeat)? → 'miao' | 'zhun' | null. For dash, skim, loop, bell. */
function onBeat(s, down) {
  const B = s.beat; if (!B || !B.on) return null;
  let e;
  if (down) {
    const L = B.len, d = B.ph * L;
    if (B.inBar === 0) e = d; else if (B.inBar === B.meter - 1) e = d - L; else return null;
  } else { const L = B.len, d = B.ph * L; e = d <= L - d ? d : d - L; }
  const W2 = windows(B.len), ae = Math.abs(e);
  return ae <= W2.miao ? 'miao' : ae <= W2.zhun ? 'zhun' : null;
}

// ------------------------------------------------------------------ resonance (共鸣)
/** An on-beat action worth n (妙 2, otherwise 1). Resonance grows only in a duel. */
function act(s, n) {
  if (s.score && !s.bt.struck) WB.score.act(s); // [score] skim, loop, dash, bell, fold on the beat
  const p = s.p, B = s.beat; s.bt.lastAct = B.t; s.bt.carried = false; // [play 8] fed: the 和鸣 she carried in is hers again
  if (s.phase !== 'fight' || p.harmony > 0) return;
  p.resT += n / BEAT.resPer;
  while (p.resT >= 1 && p.res < BEAT.resMax) {
    p.resT -= 1; p.res++; emit(s, evRes[p.res]);
    if (p.res === BEAT.resMax) { p.resT = 0; p.harmony = BEAT.harmonyBars * B.meter * B.len * (s.arts ? s.arts.mods.harmony : 1); // [arts] 满堂
      emit(s, 'harmony'); }
  }
  if (p.res >= BEAT.resMax) p.resT = 0;
}
/** A hit takes one level (and ends 和鸣) and the combo. */
function hurt(s) {
  const p = s.p;
  p.combo = 0;
  if (p.harmony > 0) { p.harmony = 0; emit(s, 'harmony.end'); }
  if (p.res > 0) { p.res--; p.resT = 0; emit(s, evRes[p.res]); } else p.resT = 0;
}
/** Damage multiplier ×(1 + 0.25·level). */
/** [play 8] A 和鸣 carried over a movement's bar line sounds in full only once she has fed it (her first act on the beat there); until
    then it multiplies like the one level of 共鸣 it would leave: what she gathered before is no substitute for this movement's rule. */
const mul = (s) => 1 + BEAT.resMul * (s.bt && s.bt.carried ? Math.min(BEAT.carriedRes, s.p.res || 0) : s.p.res || 0);
/** Clear the rhythm score at a duel start (resonance and combo belong to one duel). */
function reset(s) {
  const p = s.p, bt = s.bt;
  p.res = 0; p.resT = 0; p.combo = 0; p.comboMax = 0; p.harmony = 0; bt.autoPulse = false; bt.mashUntil = -1e9; bt.lastGrid = -1e9;
  bt.count.miao = bt.count.zhun = bt.count.san = 0; s.judge = null; bt.off.fill(-1e9); bt.all.fill(-1e9);
}

// ------------------------------------------------------------------ on-beat bonuses (called by sim / duel at the moment)
/** Dash pressed: on the beat → i-frames ×1.6 and no cooldown (not twice within one bar: the second takes the normal cooldown). */
function dash(s, fly) {
  const q = onBeat(s, false); if (!q) return null;
  const p = s.p, B = s.beat, bt = s.bt;
  if (B.t - bt.dashBonusT < B.meter * B.len) return null;
  bt.dashBonusT = B.t;
  p.inv = Math.max(p.inv, fly.dashInv * BEAT.dashInv); p.dash = 0;
  act(s, 1); emit(s, 'onbeat:dash');
  return q;
}

WB.beat = { BEAT, init, attach, detach, slave, step, read, windows, errorAt, strike, onBeat, act, hurt, mul, reset, dash };
})(typeof globalThis !== 'undefined' ? globalThis : this);
