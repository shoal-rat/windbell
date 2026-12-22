/* WB.feel's ear and hands (owner: feel) — nothing here makes a sound: buffers, clocks and state only.
   1 a strike is judged by the press's own song time, not by the frame that reads it (30 fps = 120 fps, 60 and 174 BPM)
   2 the hand hears itself at once (strike.tap within 12 ms of the event), the note follows
   3 n cancels sound like n: a cancel of 20 is louder and longer than a cancel of 1, a run, not a ping
   4 the densest second (20 cancels + a bell + 和鸣 + strikes) peaks ≤ −1 dBFS
   5 the newest sound is never the one dropped: a payoff after 60 small voices still plays
   Usage: node tests/feel.test.cjs */
const path = require('node:path');
const assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, fn) { try { fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('FAIL ' + name + ': ' + e.message); } }

(async () => {
  const E = await import(path.join(ROOT, 'tools/listen.mjs'));
  const WB = E.loadWB(), S = WB.sim, W = WB.world, C = WB.chart, A = WB.audio;

  // ---------------------------------------------------------------- 1 frame rate does not move a judgement
  const gate = W.gates[0], AR = gate.arena;
  function judgeAt(bpm, fps, offMs) {
    const c = C.metronome(bpm, 60, { id: 'm' + bpm });
    const s = S.create('normal'); s.p.pos = { x: AR.x, y: AR.y + 30, z: AR.z - 32 }; S.startDuel(s, gate, { chart: c });
    s.duel.pf = null; s.duel.state = 'play'; s.enemy.length = 0; s.events.length = 0;
    const dt = 1 / fps, beat = 60 / bpm, target = c.beats[8];
    while (s.beat.t < target - offMs / 1000 + dt * 0.37) { S.step(s, {}, dt); s.events.length = 0; } // the frame that reads the press comes up to a frame later
    S.step(s, { shoot: true, strikeT: target - offMs / 1000 }, dt);
    return { kind: s.judge && s.judge.kind, err: s.judge ? s.judge.err : NaN, beat };
  }
  for (const bpm of [60, 174]) {
    const a = judgeAt(bpm, 30, 5), b = judgeAt(bpm, 120, 5), c = judgeAt(bpm, 60, 70), d = judgeAt(bpm, 144, 70);
    check(`${bpm} BPM: a press 5 ms early is 妙 at 30 and at 120 fps`, () => { assert.equal(a.kind, 'miao'); assert.equal(b.kind, 'miao'); assert.ok(Math.abs(a.err - b.err) < 1e-6, a.err + ' vs ' + b.err); });
    check(`${bpm} BPM: a press 70 ms early is judged alike at 60 and 144 fps`, () => { assert.equal(c.kind, d.kind); assert.ok(Math.abs(c.err - d.err) < 1e-6); });
  }

  // ---------------------------------------------------------------- 2 the tap at the press
  const sim = E.fakeSim({ p: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, res: 2, combo: 0 }, judge: { kind: 'zhun', err: 0.04 } });
  const first = (L, from) => { for (let i = Math.floor(from * 48000); i < L.length; i++) if (Math.abs(L[i]) > 2e-4) return i / 48000 - from; return 9; };
  { const r = E.renderCalls([{ t: 0.1, fn: (a) => a.onEvent('strike:zhun', sim) }], { secs: 0.6 }), t = first(r.L, 0.1);
    check('strike: the hand hears itself within 12 ms', () => assert.ok(t <= 0.012, (t * 1000).toFixed(1) + ' ms')); }

  // ---------------------------------------------------------------- 3 n cancels feel like n
  const loud = (ev, s2) => { const r = E.renderCalls([{ t: 0.02, fn: (a) => a.onEvent(ev, s2 || sim) }], { secs: 1.2 }); return { a: E.analyse(r.L, r.R, 48000, { pitched: false }), L: r.L }; };
  const span = (L) => { let a = -1, b = -1; for (let i = 0; i < L.length; i++) if (Math.abs(L[i]) > 0.01) { if (a < 0) a = i; b = i; } return (b - a) / 48000; };
  { const s20 = E.fakeSim({ p: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, res: 2, combo: 0 }, judge: { kind: 'miao', err: 0 } });
    const c1 = loud('cancel:1', s20), c20 = loud('cancel:20', s20);
    check('cancel 20 louder than cancel 1', () => assert.ok(c20.a.mMax > c1.a.mMax + 1.5, c1.a.mMax.toFixed(1) + ' → ' + c20.a.mMax.toFixed(1) + ' LUFS'));
    check('cancel 20 is a run over the wave (≥ 0.14 s of onsets)', () => assert.ok(span(c20.L) > span(c1.L) + 0.1, span(c1.L).toFixed(3) + ' → ' + span(c20.L).toFixed(3) + ' s')); }

  // ---------------------------------------------------------------- 4 the densest second
  { const s2 = E.fakeSim({ p: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, res: 3, combo: 40 }, judge: { kind: 'miao', err: 0 } });
    const calls = [];
    for (let i = 0; i < 4; i++) { calls.push({ t: 0.02 + i * 0.25, fn: (a) => a.onEvent('strike:miao', s2) }); calls.push({ t: 0.03 + i * 0.25, fn: (a) => a.onEvent('cancel:20', s2) }); }
    for (let i = 0; i < 12; i++) calls.push({ t: 0.05 + i * 0.08, fn: (a) => a.onEvent('cancel:1', s2) });
    calls.push({ t: 0.3, fn: (a) => a.onEvent('bell:test', s2) }); calls.push({ t: 0.32, fn: (a) => a.onEvent('harmony', s2) }); calls.push({ t: 0.5, fn: (a) => a.onEvent('payoff:fengbo:200', s2) });
    const r = E.renderCalls(calls, { secs: 2 }); let pk = 0; for (let i = 0; i < r.L.length; i++) pk = Math.max(pk, Math.abs(r.L[i]), Math.abs(r.R[i]));
    const db = 20 * Math.log10(pk);
    check('densest second peaks ≤ −1 dBFS (before the master compressor)', () => assert.ok(db <= -1, db.toFixed(1) + ' dBFS'));
    check('densest second stays within 32 voices', () => assert.ok(r.voicesMax <= 32, 'voices ' + r.voicesMax));
    console.log(`    peak ${db.toFixed(1)} dBFS · voices ≤ ${r.voicesMax}`); }

  // ---------------------------------------------------------------- 5 the newest is never dropped
  { let played = null;
    const calls = []; for (let i = 0; i < 60; i++) calls.push({ t: 0.02 + i * 0.001, fn: (a) => a.sfx('graze', {}) });
    calls.push({ t: 0.09, fn: (a) => { played = a.sfx('payoff', { keeper: 'fengbo', n: 200 }); } });
    E.renderCalls(calls, { secs: 0.5 });
    check('a payoff after 60 small voices still plays (the oldest small ones are silenced)', () => assert.equal(played, true)); }

  console.log(`feel: ${pass} passed${fail ? ', ' + fail + ' FAILED' : ''}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
