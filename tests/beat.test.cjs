/* WB.beat + WB.perform — the clock, the strike, the cancel, the echo, resonance, on-beat bonuses, the performer's fairness.
   Nothing here makes a sound: clocks, buffers and state only. Usage: node tests/beat.test.cjs */
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
const S = WB.sim, W = WB.world, M = WB.math, D = WB.duel, BT = WB.beat, PF = WB.perform, C = WB.chart;
const { v } = M;
const gate = W.gates[0], A = gate.arena, BEAT = BT.BEAT;
let n = 0; const ok = (name) => { n++; console.log('  ✓', name); };
const drain = (s) => { const e = s.events.slice(); s.events.length = 0; return e; };
const steps = (s, sec, fn = () => ({})) => { const ev = []; for (let i = 0; i < Math.round(sec * 60); i++) { S.step(s, fn(i)); ev.push(...drain(s)); } return ev; };
const m120 = C.metronome(120, 60, { id: 'm120' }); // beat 0.5 s
/** A duel on chart c with the performer silenced; the traveller at the usual spot. */
function duel(c = m120, live = false) {
  const s = S.create('normal'); s.p.pos = v(A.x, A.y + 30, A.z - 32); S.startDuel(s, gate, { chart: c });
  if (!live) s.duel.pf = null;
  s.duel.state = 'play'; s.enemy.length = 0; drain(s);
  return s;
}
const hold = (s) => { s.boss.pos.x = A.x; s.boss.pos.y = A.y + 60; s.boss.pos.z = A.z + 40; };
/** Press shoot (fresh) with song time stamp t. */
const press = (s, t, extra) => { S.step(s, {}); S.step(s, Object.assign({ shoot: true, strikeT: t }, extra)); return drain(s); };

// ------------------------------------------------------------------ clock: attach, beat/bar events, loop, slave
{
  const s = S.create('normal');
  assert.equal(s.beat.on, false); steps(s, 0.5); assert.equal(s.beat.t, 0, 'no chart, no clock');
  const amb = C.metronome(90, 24, { id: 'amb' });
  BT.attach(s, amb, { loop: true });
  let ev = steps(s, 30);
  const beats = ev.filter((e) => e.startsWith('beat:')).length, bars = ev.filter((e) => e.startsWith('bar:')).length;
  assert(beats >= 44 && beats <= 46, 'beat events at 90 BPM over 30 s: ' + beats);
  assert(bars >= 11 && bars <= 12, 'bar events: ' + bars);
  assert(s.beat.t > 5 && s.beat.t < 7, 'an ambient chart loops: t ' + s.beat.t.toFixed(2));
  assert(s.beat.pulse >= 0 && s.beat.pulse <= 1 && s.beat.len > 0.66 && s.beat.len < 0.67 && s.beat.bpm === 90);
  // slave: rate follows the audio clock within [0.92, 1.08]; > 0.25 s snaps
  const t0 = s.beat.t; BT.slave(s, t0 + 0.1); assert.equal(s.beat.rate, 1 + 0.1 * BEAT.slaveK > 1.08 ? 1.08 : 1 + 0.1 * BEAT.slaveK);
  BT.slave(s, t0 - 0.03); assert(s.beat.rate < 1 && s.beat.rate >= 0.92);
  BT.slave(s, t0 + 1); assert.equal(s.beat.t, t0 + 1); assert.equal(s.beat.rate, 1); assert(drain(s).includes('beat.snap'));
  // a duel takes the clock, the end of the duel gives the ambient piece back
  s.p.pos = v(A.x, A.y + 30, A.z - 32); S.step(s, {}); assert.equal(s.phase, 'fight');
  assert(s.beat.chart !== amb && s.beat.t < 0.1, 'the duel attaches its track at 0');
  D.retreat(s); assert.equal(s.beat.chart, amb, 'back to the ambient piece'); assert(s.beat.loop);
  ok(`clock: ${beats} beats / ${bars} bars in 30 s at 90 BPM, loops, slave ∈ [0.92, 1.08], snap > 0.25 s, duel ↔ ambient`);
}

// ------------------------------------------------------------------ strike windows: 妙 / 准 / 散, the 22 % cap, half-beats with events
{
  const s = duel(); steps(s, 0.6);
  const judge = (err) => { s.bt.lastGrid = -1e9; s.bt.all.fill(-1e9); s.bt.off.fill(-1e9); s.bt.mashUntil = -1e9; const t = s.beat.t; const k = Math.round(t / 0.5) + 2; return BT.strike(s, k * 0.5 + err); };
  assert.equal(judge(0.03), 'miao'); assert.equal(judge(-0.049), 'miao'); assert.equal(judge(0.08), 'zhun'); assert.equal(judge(-0.105), 'zhun'); assert.equal(judge(0.14), 'san');
  // a fast chart: both windows ≤ 22 % of the beat
  const f = duel(C.metronome(300, 30)); steps(f, 0.5); const W2 = { ...BT.windows(f.beat.len) };
  assert(W2.zhun <= 0.22 * f.beat.len + 1e-9 && W2.miao <= W2.zhun, 'windows capped at 300 BPM: ' + W2.zhun.toFixed(3));
  // half-beats count only when a chart event sits on them
  const ev = C.make({ id: 'half', dur: 30, beats: Array.from({ length: 60 }, (_, i) => i * 0.5), events: [{ t: 5.25, band: 2, s: 0.5 }] });
  const h = duel(ev); steps(h, 0.3);
  h.bt.lastGrid = -1e9; assert.equal(BT.strike(h, 5.26), 'miao', 'the half-beat with an event');
  h.bt.lastGrid = -1e9; h.bt.all.fill(-1e9); assert.equal(BT.strike(h, 6.25), 'san', 'a half-beat without one');
  ok(`windows: 妙 ±${BEAT.miao * 1000} ms, 准 ±${BEAT.zhun * 1000} ms (≤ 22 % of a beat: ${(W2.zhun * 1000).toFixed(0)} ms at 300 BPM), half-beats with events`);
}

// ------------------------------------------------------------------ a held button never strikes; one pulse per grid point; anti-mash
{
  const s = duel(); steps(s, 0.6);
  let ev = steps(s, 2, () => ({ shoot: true }));
  assert.equal(ev.filter((e) => e.startsWith('strike:')).length, 1, 'holding fire: only the first press is judged');
  // two presses on one beat: the second is 散
  s.bt.lastGrid = -1e9; const k = Math.ceil(s.beat.t / 0.5) + 1;
  assert.equal(BT.strike(s, k * 0.5 + 0.01), 'miao'); assert.equal(BT.strike(s, k * 0.5 + 0.03), 'san', 'one pulse per grid point');
  // mash: random presses → the combo breaks and nothing is given for a bar; plain on-beat presses afterwards work again
  const m = duel(); steps(m, 0.6); m.p.combo = 5;
  const t0 = Math.ceil(m.beat.t / 0.5) * 0.5 + 1;
  const kinds = [0.2, 0.31, 0.44].map((d) => BT.strike(m, t0 + d));
  assert(drain(m).includes('mash') && m.p.combo === 0 && kinds[2] === 'san', 'three presses inside a beat → mash');
  assert.equal(BT.strike(m, t0 + 1.0), 'san', 'locked for the bar, even on the beat');
  assert.equal(BT.strike(m, t0 + 3.0), 'miao', 'after a bar of plain play the lock is gone');
  ok('held fire never strikes; one pulse per grid point; > 2 presses in 0.9 beat → mash: combo 0, a bar of nothing');
}

// ------------------------------------------------------------------ the pulse: light cancelled → echoes; heavy only by 妙 (→ shards); hard untouched
{
  const s = duel(); hold(s); s.p.inv = 9; steps(s, 0.4);
  const P = s.p.pos, put = (kind, dx, opt) => D.spawn(s, kind, v(P.x + dx, P.y + 1, P.z + 2), 0, 0, 1, 0.01, Object.assign({ ttl: 30 }, opt));
  put('firefly', 3); put('snow', -4); put('firefly', 7.5); put('lantern', 2); put('lantern', -2, { hard: true }); put('firefly', 1, { hard: true });
  const seq0 = s.popSeq, PM = S.POPN - 1, popsSince = (k0) => { const a = []; for (let k = Math.max(k0, s.popSeq - S.POPN); k < s.popSeq; k++) a.push(Object.assign({}, s.pops[k & PM])); return a; };
  const nz = D.pulse(s, 'zhun');
  assert.equal(nz, 2, '准: r 6 → the two light ones inside'); assert(s.enemy.some((e) => e.kind === 'lantern' && !e.hard && e.w === 1), '准 leaves heavy');
  // published for the renderer: the shell where it was struck, and every cancelled bullet with what it was
  assert.equal(s.pulses.length, 1); assert.deepEqual([s.pulses[0].kind, s.pulses[0].r, s.pulses[0].age], ['zhun', BEAT.pulseZhun, 0]);
  assert(Math.hypot(s.pulses[0].x - P.x, s.pulses[0].y - P.y, s.pulses[0].z - P.z) < 1e-9, 'the shell is centred where she struck');
  const pz = popsSince(seq0);
  assert.equal(pz.length, 2); assert.deepEqual(pz.map((o) => o.kind + '/' + o.how + '/' + o.w).sort(), ['firefly/zhun/0', 'snow/zhun/0']);
  for (const o of pz) assert(Math.hypot(o.x - P.x, o.y - P.y, o.z - P.z) < BEAT.pulseZhun && o.r > 0, 'a pop is where the bullet was');
  const nm = D.pulse(s, 'miao');
  assert.equal(nm, 2, '妙: r 9 → the far light one and the heavy one'); assert(s.enemy.some((e) => e.kind === 'shard'), 'heavy → shard');
  const pm = popsSince(seq0 + 2);
  assert.deepEqual(pm.map((o) => o.kind + '/' + o.how + '/' + o.w).sort(), ['firefly/miao/0', 'lantern/miao/1'], 'a shattered heavy bullet is recorded as what it was, not as a shard');
  assert.equal(s.pulses.length, 2); assert.equal(s.pulses[1].kind, 'miao');
  assert.deepEqual(s.friendly.filter((o) => o.kind === 'echo').map((o) => o.miao), [false, false, true, true], 'echoes say whether a 妙 made them');
  assert.equal(s.enemy.filter((e) => e.hard).length, 2, 'hard bullets stay');
  const echoes = s.friendly.filter((o) => o.kind === 'echo');
  assert.equal(echoes.length, 4); const hp0 = s.boss.hp;
  steps(s, 0.2); assert.equal(s.pulses.length, 2); assert(Math.abs(s.pulses[0].age - 0.2) < 0.02, 'the sim ages its pulses');
  steps(s, 2.3); assert(s.boss.hp < hp0, 'echoes fly home and hurt her'); assert.equal(s.pulses.length, 0, 'and drops them after ' + 0.42 + ' s');
  ok(`pulse: 准 r ${BEAT.pulseZhun} m cancels light, 妙 r ${BEAT.pulseMiao} m also shatters heavy; hard stays; ${echoes.length} echoes home (${BEAT.echoMiao}/${BEAT.echoZhun} each, ≤ ${BEAT.echoCap} a pulse)`);
}

// ------------------------------------------------------------------ mutual cancel: held fire cuts a tunnel through light; heavy soaks 6 shots; hard lets them pass
{
  const s = duel(); hold(s); s.p.inv = 9; s.p.hp = 99; s.p.yaw = 0; steps(s, 0.6);
  s.boss.pos.x = s.p.pos.x; s.boss.pos.y = s.p.pos.y; s.boss.pos.z = s.p.pos.z + 45; s.boss.bound = 99;
  const P = s.p.pos;
  for (let k = 0; k < 12; k++) D.spawn(s, 'firefly', v(P.x + (k % 3 - 1) * 0.5, P.y + ((k / 3 | 0) % 2) * 0.5, P.z + 14 + k * 2), 0, 0, 1, 0.01, { ttl: 30 });
  D.spawn(s, 'lantern', v(P.x, P.y, P.z + 40), 0, 0, 1, 0.01, { ttl: 30 });
  let ev = steps(s, 3, () => { s.boss.bound = 99; return { shoot: true, focus: true }; });
  const cancels = ev.filter((e) => e.startsWith('cancel:')).reduce((a, e) => a + +e.split(':')[1], 0);
  assert(cancels >= 8, 'shots and light bullets cancel each other: ' + cancels);
  { let shot = 0; for (let k = Math.max(0, s.popSeq - S.POPN); k < s.popSeq; k++) { const o = s.pops[k & (S.POPN - 1)]; if (o.how === 'shot') { shot++; assert(o.kind === 'firefly' || o.kind === 'shard', o.kind); assert(Math.abs(o.x - P.x) < 3 && o.z > P.z + 5, 'popped in the tunnel ahead'); } } // (a shard of the lantern her shots broke is light: shots cancel it too)
    assert.equal(shot, cancels, 'every mutual cancel is published with its place'); }
  const left = s.enemy.filter((e) => e.kind === 'firefly').length;
  assert(left <= 4, 'a tunnel: ' + left + ' left');
  // heavy: six shots → shards
  const h = duel(); hold(h); h.p.inv = 9;
  const L1 = D.spawn(h, 'lantern', v(h.p.pos.x, h.p.pos.y, h.p.pos.z + 20), 0, 0, 1, 0.01, { ttl: 30 });
  for (let q = 0; q < 5; q++) h.friendly.push({ p: v(h.p.pos.x, h.p.pos.y, h.p.pos.z + 19), vel: v(0, 0, 49), ttl: 3, damage: 1, kind: 'shot', age: 0 });
  S.step(h, {}); assert.equal(L1.kind, 'lantern'); assert.equal(L1.soak, 5, 'heavy soaks shots');
  h.friendly.push({ p: v(h.p.pos.x, h.p.pos.y, h.p.pos.z + 19), vel: v(0, 0, 49), ttl: 3, damage: 1, kind: 'shot', age: 0 }); S.step(h, {});
  assert.equal(L1.kind, 'shard', 'the sixth shot shatters it');
  { const o = h.pops[(h.popSeq - 1) & (S.POPN - 1)]; assert.deepEqual([o.kind, o.how, o.w], ['lantern', 'soak', 1]); }
  // hard: shots pass, nothing happens
  const g = duel(); hold(g); const H = D.spawn(g, 'lantern', v(g.p.pos.x, g.p.pos.y, g.p.pos.z + 20), 0, 0, 1, 0.01, { ttl: 30, hard: true });
  for (let q = 0; q < 8; q++) g.friendly.push({ p: v(g.p.pos.x, g.p.pos.y, g.p.pos.z + 19), vel: v(0, 0, 49), ttl: 3, damage: 1, kind: 'shot', age: 0 });
  S.step(g, {}); assert.equal(H.soak, 0); assert.equal(g.friendly.filter((o) => o.kind === 'shot').length, 8, 'shots pass hard bullets');
  ok(`mutual cancel: ${cancels} light bullets cancelled by held fire (${left} left), heavy soaks ${D.DUEL.soak} shots → shard, hard ones let shots pass`);
}

// ------------------------------------------------------------------ auto-fire quantised to sixteenths (eighths when faster than 0.1 s)
{
  const count = (c) => { const s = duel(c); hold(s); s.p.inv = 9; steps(s, 0.3); drain(s); const ev = steps(s, 4, () => ({ shoot: true, focus: true })); return ev.filter((e) => e === 'shot').length / 4; };
  const r120 = count(m120), r174 = count(C.metronome(174, 30)), r60 = count(C.metronome(60, 30));
  assert(Math.abs(r120 - 8) <= 0.5, '120 BPM: sixteenths = 8 volleys/s: ' + r120);
  assert(Math.abs(r174 - 174 / 60 * 2) <= 0.5, '174 BPM: eighths (sixteenths would be < 0.1 s): ' + r174);
  assert(Math.abs(r60 - 4) <= 0.5, '60 BPM: sixteenths = 4/s: ' + r60);
  ok(`auto-fire on the grid: ${r60}/s at 60, ${r120}/s at 120, ${r174.toFixed(2)}/s at 174 BPM (damage per volley scales: same dps)`);
}

// ------------------------------------------------------------------ resonance: 4 actions a level, 妙 counts double, hit −1, two idle bars −1, 和鸣
{
  const s = duel(C.metronome(120, 180)); hold(s); s.p.inv = 9; steps(s, 0.3); // [play] 8: 60 s a movement, so the 16 s of 和鸣 end inside the one they began in
  const on = (k, d = 0.01) => { s.bt.lastGrid = -1e9; return BT.strike(s, k * 0.5 + d); };
  let k = Math.ceil(s.beat.t / 0.5) + 1;
  for (let i = 0; i < 4; i++) on(k++, 0.08); assert.equal(s.p.res, 1, 'four 准 → level 1');
  for (let i = 0; i < 2; i++) on(k++); assert.equal(s.p.res, 2, 'two 妙 → level 2');
  assert.equal(BT.mul(s), 1 + 2 * BEAT.resMul);
  D.spawn(s, 'lantern', s.p.pos, 0, 0, 1, 0.1, {}); s.p.inv = 0; steps(s, 0.05); assert.equal(s.p.res, 1, 'a hit takes a level'); s.p.inv = 9;
  s.bt.lastAct = s.beat.t; const ev = steps(s, 6.2); assert.equal(s.p.res, 0, 'two idle bars take a level'); assert(ev.includes('res:0'));
  // 和鸣: level 4 → 8 bars of a 准 pulse on every downbeat, then level 3
  k = Math.ceil(s.beat.t / 0.5) + 1; s.bt.all.fill(-1e9);
  for (let i = 0; i < 8; i++) on(k++);
  assert.equal(s.p.res, 4); assert(s.p.harmony > 15.9 && s.p.harmony <= 16, '8 bars of 4 at 120 BPM = 16 s: ' + s.p.harmony);
  let cancels = 0;
  const ev2 = steps(s, 16.5, (i) => { if (i % 60 === 0) for (let q = 0; q < 3; q++) D.spawn(s, 'snow', v(s.p.pos.x + q, s.p.pos.y, s.p.pos.z + 3), 0, 0, 1, 0.01, { ttl: 9 }); return {}; });
  cancels = ev2.filter((e) => e.startsWith('cancel:')).length;
  assert(cancels >= 7, '和鸣 pulses on the downbeats: ' + cancels); assert(ev2.includes('harmony.end')); assert.equal(s.p.res, 3, 'back to level 3');
  { // [play] 8: over a movement's bar line at most DUEL.carry bars of 和鸣 go, worth one level until her first act on the beat there; unfed they leave one level
    const run = (feed) => {
      const q = duel(C.metronome(120, 60)), G = q.duel.chart.songs[1].t0; hold(q); q.p.inv = 99; while (q.beat.t < G - 0.5) { q.p.inv = 9; S.step(q, {}); } drain(q);
      q.p.res = 4; q.p.harmony = 14; while (q.duel.song < 1) { q.p.inv = 9; S.step(q, {}); }
      assert(q.p.harmony > 0 && q.p.harmony <= D.DUEL.carry * 2 + 1e-9, 'the carry is capped: ' + q.p.harmony); assert(Math.abs(BT.mul(q) - (1 + BEAT.resMul)) < 1e-9, 'unfed: one level, ×' + BT.mul(q));
      if (feed) { q.bt.lastGrid = -1e9; BT.strike(q, Math.ceil(q.beat.t / 0.5) * 0.5 + 0.01); assert(Math.abs(BT.mul(q) - (1 + 4 * BEAT.resMul)) < 1e-9, 'fed: hers in full'); }
      let ev = []; for (let i = 0; i < 60 * 4.6 && !ev.includes('harmony.end'); i++) { q.p.inv = 9; S.step(q, {}); ev = ev.concat(drain(q) || []); }
      assert(ev.includes('harmony.end'), 'it ends'); return q.p.res;
    };
    assert.equal(run(false), BEAT.carriedRes, 'unfed: one level is left'); assert.equal(run(true), 3, 'fed: level 3 as ever');
  }
  ok(`resonance: 4 actions/level (妙 ×2), ×${(1 + 4 * BEAT.resMul).toFixed(2)} at 4; hit −1; 2 idle bars −1; 和鸣 ${BEAT.harmonyBars} bars with ${cancels} downbeat pulses → level 3`);
}

// ------------------------------------------------------------------ on-beat bonuses: dash, skim, bell
{
  const s = duel(); hold(s); steps(s, 0.3);
  // dash exactly on a beat
  while (s.beat.ph > 0.05) S.step(s, {}); drain(s);
  S.step(s, { dash: true }); let ev = drain(s);
  assert(ev.includes('onbeat:dash') && s.p.dash === 0 && s.p.inv > S.FLY.dashInv * 1.5, 'on-beat dash: no cooldown, longer i-frames');
  steps(s, 0.6); while (s.beat.ph > 0.05) S.step(s, {}); drain(s);
  S.step(s, { dash: true }); ev = drain(s); assert(!ev.includes('onbeat:dash') && s.p.dash > 0, 'not twice within one bar');
  // off the beat: plain dash
  const o = duel(); hold(o); steps(o, 0.3); while (Math.abs(o.beat.ph - 0.5) > 0.05) S.step(o, {}); drain(o);
  S.step(o, { dash: true }); assert(!drain(o).includes('onbeat:dash') && o.p.dash > 0);
  // a rung bell re-rung on the beat: the wave reaches ×1.3 further
  const ringAt = (onBeat) => {
    const b = duel(); hold(b); const bell = W.bells.find((x) => gate.bells.includes(x.id)); b.visited.add(bell.id); steps(b, 0.3);
    while (onBeat ? b.beat.ph > 0.04 : Math.abs(b.beat.ph - 0.5) > 0.05) S.step(b, {}); drain(b);
    b.p.pos = { ...bell.pos }; b.p.vel = v(0, 0, 45); b.p.speed = 45; S.step(b, {});
    return { ev: drain(b), max: b.rings.length ? b.rings[b.rings.length - 1].max : 0 };
  };
  const on = ringAt(true), off = ringAt(false);
  assert(on.ev.includes('onbeat:bell') && Math.abs(on.max - S.BELL.waveR * BEAT.bellMul) < 1e-6, 'bell on the beat: ' + on.max);
  assert(!off.ev.includes('onbeat:bell') && off.max === S.BELL.waveR, 'bell off the beat: ' + off.max);
  ok(`on-beat dash: i-frames ×${BEAT.dashInv}, no cooldown (once a bar); bell wave ${S.BELL.waveR} → ${on.max.toFixed(0)} m on the beat (skim ×${BEAT.skimMul} and downbeat loop ×${BEAT.loopMul} are counted in the bot table)`);
}

// ------------------------------------------------------------------ the performer: arrival sync, every bullet carries `at`, fairness rules
{
  const s = duel(WB.music && WB.music.chart ? WB.music.chart('xianyue') : C.metronome(128, 120), true);
  s.p.hp = 99;
  let maxAlive = 0, nearSpawn = 0, missingAt = 0, heavyBeats = new Map(), perBeat = new Map(), worstBar = 0, barHas = new Map();
  const seen = new Set();
  for (let i = 0; i < 120 * 60 && s.phase === 'fight'; i++) {
    s.p.inv = 9; s.p.hp = 99;
    const n0 = s.enemy.length; S.step(s, i % 400 < 200 ? { focus: true, right: 1 } : {}); drain(s);
    maxAlive = Math.max(maxAlive, s.enemy.length);
    for (const e of s.enemy) {
      if (seen.has(e) && e._at === e.at) continue; seen.add(e); e._at = e.at;
      if (e.guard || e.kind === 'petal' || e.kind === 'shard') continue;
      if (!(e.at > 0)) { missingAt++; continue; }
      if (e.age <= 1 / 60 + 1e-6 && M.range(e.p, s.p.pos) < PF.PF.noSpawn - 0.6) nearSpawn++;
      const bi = C.at(s.beat.chart, e.at, {}).i, key = bi;
      perBeat.set(key, (perBeat.get(key) || 0) + 1);
      if (e.w === 1) { const m = heavyBeats.get(key) || new Set(); m.add(e.at.toFixed(2)); heavyBeats.set(key, m); }
      const bar = Math.floor((bi - s.beat.chart.bar0) / s.beat.chart.meter); barHas.set(bar, true);
    }
  }
  const maxBeat = Math.max(...perBeat.values());
  const bars = [...barHas.keys()].sort((a, b) => a - b), gaps = bars.slice(1).filter((b, i) => b - bars[i] > 1).length;
  assert.equal(missingAt, 0, 'every wave bullet carries at'); assert.equal(nearSpawn, 0, 'nothing spawns within 9 m');
  assert(maxAlive <= D.DUEL.cap); assert(maxBeat <= PF.PF.perBeat * 3, 'new bullets per beat within budget: ' + maxBeat);
  assert(gaps <= 3, 'at least one readable thing per bar (bars without arrivals: ' + gaps + ')');
  ok(`performer: every bullet carries at, none within 9 m, ≤ ${maxBeat} per beat (budget ${PF.PF.perBeat} per wave beat), max alive ${maxAlive}, ${gaps} empty bars`);
}

// ------------------------------------------------------------------ time lock: waves keep their beat however the traveller flies
{
  /* Error = the moment a wave bullet's distance from its launch point passes the traveller's distance from that point (rings: in
     XZ), minus the bullet's `at`; only bullets that pass near her count (within max(6 m, 15 % of her distance)). */
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const circle = (R, fwd, weave) => (s, i) => { // fly round the arena centre: the keeper sits off-centre, so her distance swings
    const p = s.p, dx = p.pos.x - A.x, dz = p.pos.z - A.z, r = Math.hypot(dx, dz) || 1, k = (R + Math.sin(i * 0.013) * weave - r) * 0.04;
    const want = Math.atan2(-dz / r + dx / r * k, dx / r + dz / r * k);
    return { forward: fwd, look: Math.max(-1, Math.min(1, angDiff(want, p.yaw) * 2)) };
  };
  const measure = (bot, secs) => {
    const s = duel(WB.music && WB.music.chart ? WB.music.chart('xianyue') : C.metronome(128, 120), true);
    const errs = []; let wind = 0, steps = 0;
    for (let i = 0; i < secs * 60 && s.phase === 'fight'; i++) {
      s.p.inv = 9; s.p.hp = 99; S.step(s, bot(s, i)); drain(s); steps++; if (s.p.windOn) wind++;
      const pf = s.duel && s.duel.pf; if (!pf) break;
      const P = s.p.pos, t = s.beat.t;
      for (const e of s.enemy) {
        if (e.gid && !e._o) { const g = pf.groups[e.gid & (PF.PF.groups - 1)]; if (g.id === e.gid) e._o = { x: g.ox, y: g.oy, z: g.oz, flat: g.mode === 1, at: e.at, gap: null, t }; }
        const o = e._o; if (!o) continue;
        if (o.at !== e.at || e.kind === 'petal' || e.kind === 'shard' || e.swept) { e._o = null; continue; }
        const rb = Math.hypot(e.p.x - o.x, o.flat ? 0 : e.p.y - o.y, e.p.z - o.z), rp = Math.hypot(P.x - o.x, o.flat ? 0 : P.y - o.y, P.z - o.z), gap = rp - rb;
        if (o.gap !== null && o.gap > 0 && gap <= 0) {
          const tc = o.t + o.gap / (o.gap - gap) * (t - o.t);
          if (Math.hypot(e.p.x - P.x, o.flat ? 0 : e.p.y - P.y, e.p.z - P.z) < Math.max(6, 0.15 * rp)) errs.push(Math.abs(tc - e.at) * 1000);
          e._o = null; continue;
        }
        o.gap = gap; o.t = t;
      }
    }
    for (const e of s.enemy) e._o = null;
    errs.sort((a, b) => a - b);
    return { n: errs.length, mean: errs.reduce((a, b) => a + b, 0) / (errs.length || 1), p95: errs[Math.floor(errs.length * 0.95)] || 0, wind: wind / steps };
  };
  const rows = [
    ['standing', () => ({}), 20, 45],
    ['strafing (focus orbit)', (s, i) => ({ focus: true, right: i % 600 < 300 ? 1 : -1 }), 50, 110],
    ['cruising a circle, 21 m/s', circle(45, 0.8, 14), 50, 110],
    ['riding the wind round the arena, 46 m/s', circle(70, 1, 0), 70, 150],
  ];
  const out = [];
  for (const [name, bot, mean, p95] of rows) {
    const r = measure(bot, 100);
    assert(r.n >= 20, name + ': too few bullets came near to judge (' + r.n + ')');
    assert(r.mean <= mean && r.p95 <= p95, `${name}: arrival error mean ${r.mean.toFixed(0)} ms (≤ ${mean}), p95 ${r.p95.toFixed(0)} ms (≤ ${p95})`);
    if (name.startsWith('riding')) assert(r.wind > 0.8, 'the wind bot rides the wind: ' + r.wind.toFixed(2));
    out.push(`${name} ${r.mean.toFixed(0)} / ${r.p95.toFixed(0)}`);
  }
  // a bullet that leaves its wave (here: shattered) is no longer driven by it; a fresh bullet never inherits a group
  const s = duel(m120, true); s.p.hp = 99;
  let e = null; for (let i = 0; i < 20 * 60 && !e; i++) { s.p.inv = 9; S.step(s, {}); drain(s); e = s.enemy.find((x) => x.gid && x.w === 1) || null; }
  assert(e, 'wave bullets carry their group');
  D.shatter(e, e.p.x + 1, e.p.y, e.p.z); assert.equal(e.gid, 0, 'a shard has left its wave');
  const v0 = Math.hypot(e.vel.x, e.vel.y, e.vel.z); s.p.inv = 9; S.step(s, {}); drain(s);
  assert(Math.abs(Math.hypot(e.vel.x, e.vel.y, e.vel.z) - v0) < 1e-6, 'the wave no longer sets its speed');
  const f = D.spawn(s, 'firefly', s.boss.pos, 0, 1, 0, 10); assert.equal(f.gid, 0);
  ok('time lock, arrival error mean / p95 in ms: ' + out.join(' · '));
}

// ------------------------------------------------------------------ records: best grades + best combo per (track, keeper, mode), capped, saved
{
  const s = S.create('normal'), K = S._.keepRecord;
  K(s, { track: 't1', keeper: 'xianyue', mode: 'normal', grades: ['pass', 'break', null], combo: 40, miao: 30, zhun: 10, san: 5 });
  K(s, { track: 't1', keeper: 'xianyue', mode: 'normal', grades: ['harmony', 'pass', null], combo: 12, miao: 9, zhun: 3, san: 0 });
  const r = s.records['t1|xianyue|normal'];
  assert.deepEqual(r.grades, ['harmony', 'break', null]); assert.equal(r.combo, 40); assert.equal(r.miao, 30); assert.equal(r.plays, 2);
  for (let i = 0; i < 230; i++) K(s, { track: 'x' + i, keeper: 'k', mode: 'easy', grades: ['pass', 'pass', 'pass'], combo: i });
  assert.equal(Object.keys(s.records).length, 200, 'capped at 200'); assert(!s.records['t1|xianyue|normal'] && s.records['x229|k|easy'], 'least recent dropped');
  const back = S.create('normal', JSON.parse(JSON.stringify(S.serialize(s))));
  assert.deepEqual(back.records['x229|k|easy'], s.records['x229|k|easy'], 'round trip');
  const bad = S.create('normal', { v: 1, records: { 'a|b|c': { grades: ['nope', 'pass'], combo: -3 }, 'z': 7 } });
  assert.deepEqual(bad.records['a|b|c'].grades, [null, 'pass', null]); assert.equal(bad.records['a|b|c'].combo, 0); assert(!bad.records.z);
  ok('records: best grades, best combo with its counts, plays; ≤ 200 (least recent dropped); save round trip; junk cleaned');
}

console.log(`BEAT PASS (${n} groups)`);
