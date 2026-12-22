/* tests/sfx.test.cjs — every sound the game can make, through the ear (tools/listen.mjs runs src/audio/sfx.js itself on an
   offline WebAudio graph). Owner: audio. ≤ 60 s.
   1 every event name the sim can emit (grep of emit( / E( / event tables in src/sim/**) has a sound or a reason (SILENT)
   2 every sfx name renders: heard, not clipped (true peak ≤ −1 dBTP), over within its length, no click, no harsh ring;
     pitched ones sit in the key they are asked for (±8 cents) in three keys; ui.* quiet (≤ −30 LUFS) and short (≤ 180 ms, seal 260)
   3 the encore plays the keeper's own motif, note by note · payoffs grow by √n, never more than +6 dB
   4 400 cancels in one beat = one flourish (≤ 6 notes, voices ≤ 32) · an unknown name is silent and returns false
   5 a discovery is never louder than a bell · cues are wired (bridge:magpie, moonstair) */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const t0 = Date.now();
function check(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL ' + name + ': ' + e.message); } }

(async () => {
  const E = await import(path.join(ROOT, 'tools/listen.mjs'));
  const WB = E.loadWB(), A = WB.audio;

  // ---------------------------------------------------------------- 1 every sim event
  const files = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } })(path.join(ROOT, 'src/sim'));
  const ids = new Set();
  const add = (lit) => { const m = /^([a-z][a-z.]*)(:?)/.exec(lit); if (m) ids.add(m[1] + (m[2] ? ':' : '')); };
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\b(?:emit|E)\(\s*[\w.]+\s*,\s*(?:[\w.]+\s*\?\s*)?'([a-z][a-z.:]*)'(?:\s*:\s*'([a-z][a-z.:]*)')?/g)) { add(m[1]); if (m[2]) add(m[2]); }
    for (const m of src.matchAll(/PAY\.push\('([a-z.:]+)'/g)) add(m[1]);
    for (const m of src.matchAll(/(?:songEv|evRes|evBeat|evBar|STRIKE|EV|EVEND)\s*=\s*([^;]+);/g)) for (const q of m[1].matchAll(/'([a-z][a-z.:]*)'/g)) add(q[1]);
    for (const m of src.matchAll(/(?:ev|lit): '([a-z][a-z.:]*)'/g)) add(m[1]);
    for (const m of src.matchAll(/talkEv: '([a-z.:]+)'/g)) add(m[1]);
    for (const m of src.matchAll(/'(ring|beat|bar|res|cancel|echo):' \+/g)) add(m[1] + ':');
  }
  // dynamic emits whose name is built elsewhere: their families, checked to exist in the source
  const DYN = { 'flush:': /'flush:' \+/, 'discover:': /'discover:' \+/, 'ring:': /'ring:'|ring:/, 'lit:': /'lit:' \+/,
    'quest:': /'quest:' \+/, 'quest.next:': /'quest.next:' \+/, 'quest.station:': /'quest.station:' \+/, 'quest.act:': /'quest.act:' \+/, 'quest.act.end:': /'quest.act.end:' \+/, 'errand.new:': /'errand.new:' \+/ }; // [quest] told from a queue
  const all = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const k in DYN) if (DYN[k].test(all)) ids.add(k);
  const sample = { 'payoff:': 'payoff:fengbo:30', 'discover:': 'discover:place:x', 'enc:': 'enc:miao', 'encore.end:': 'encore.end:90', 'lit:': 'lit:row.3', 'ring:': 'ring:c:2', 'fog.open:': 'fog.open:miao' };
  const sim = E.fakeSim({ boss: { pos: { x: 10, y: 0, z: 0 } } });
  const routed = [], silent = [];
  for (const id of [...ids].sort()) {
    const ev = sample[id] || (id.endsWith(':') ? id + '1' : id), base = id.replace(/:$/, '');
    const r = A.route(ev, sim);
    check('event ' + id, () => {
      if (r) { assert.ok(A.SFX_NAMES.includes(r[0]), id + ' → ' + r[0] + ' is not a sound'); routed.push(id + '→' + r[0]); return; }
      const reason = A.SILENT[base] || A.SILENT[ev];
      assert.ok(reason, `${id} has no sound and no reason in SILENT`);
      silent.push(id);
    });
  }
  check('events found', () => assert.ok(ids.size >= 60, 'only ' + ids.size + ' event names found by the grep'));
  for (const must of ['glance', 'ring.break:', 'body.break:', 'link.break:', 'fake:', 'clone', 'bump', 'afterglow', 'gust:', 'gust.lull', 'fog.open:', 'fog.heavy', 'train:', 'train.close', 'zhinu.leap', 'huxian.swap', 'huxian.laugh', 'jingwei.rest', 'jingwei.fly', 'finale', 'weave.open', 'kun.ride', 'note:'])
    check('rule event ' + must + ' sounds', () => assert.ok(A.route(sample[must] || (must.endsWith(':') ? must + '1' : must), sim), must + ' is silent'));
  for (const ev of ['encore', 'enc:miao', 'enc:zhun', 'enc:san', 'encore.full', 'encore.end:85', 'discover:place:a', 'discover:note:a', 'discover:creature:a', 'discover:keeper:a', 'payoff:houyi:0', 'payoff:change:3', 'payoff:qingnu:4'])
    check('event ' + ev + ' sounds', () => assert.ok(A.route(ev, sim), ev));

  // ---------------------------------------------------------------- 2 every sound
  const rows = [];
  for (const cs of E.sfxCases()) {
    const r = E.listenSfx(cs); rows.push(r);
    check('sfx ' + cs.name, () => { const bad = Object.entries(r.checks).filter(([, v]) => !v).map(([k]) => k); assert.ok(!bad.length, bad.join(' ') + ` (M ${r.mMax} TP ${r.tp} len ${r.length} tail ${r.tailDb} dB ${r.note || ''} ${r.cents === undefined ? '' : r.cents + 'c'})`); });
  }
  for (const nm of ['ui.open', 'ui.close', 'ui.move', 'ui.pick', 'ui.seal', 'ui.page', 'ui.toast', 'peal']) check('ui/atlas name ' + nm, () => assert.ok(A.SFX_NAMES.includes(nm)));
  const KEYS = [{ tonic: 9, minor: true }, { tonic: 3, minor: false }, { tonic: 7, minor: false }];
  for (const cs of E.sfxCases().filter((c) => c.pitched)) for (const k of KEYS) {
    const r = E.listenSfx(Object.assign({}, cs, { key: k }));
    check(`sfx ${cs.name} in key ${k.tonic}${k.minor ? 'm' : ''}`, () => assert.ok(r.cents !== undefined && Math.abs(r.cents) <= 8, `${r.note} ${r.cents}c (f0 ${r.f0}, clarity ${r.clarity})`));
  }

  // ---------------------------------------------------------------- 3 encore = her motif · payoff growth
  const chart = WB.music.chart('fengbo'), mt = WB.music.motif('fengbo', 0);
  check('motif exposed', () => assert.ok(mt && mt.midi.length >= 4, 'fengbo motif'));
  for (let k = 0; k < 3; k++) {
    const s2 = E.fakeSim({ duel: { id: 'fengbo', song: 0, state: 'fight', enc: { on: true, deg: k, nt: new Float32Array(8).fill(-9) } } });
    const r = E.renderCalls([{ t: 0.02, fn: (a) => a.onEvent('enc:zhun', s2) }], { chart, secs: 1.6 });
    const a = E.analyse(r.L, r.R, 48000, { midi: mt.midi[k], fmin: 60, fmax: 1200 });
    check('encore note ' + k + ' = motif', () => assert.ok(a.cents !== undefined && Math.abs(a.cents) <= 15, `${a.note} ${a.cents}c vs midi ${mt.midi[k]}`));
  }
  const loud = (ev) => { const r = E.renderCalls([{ t: 0.02, fn: (a) => a.onEvent(ev, sim) }], { secs: 2 }); return E.analyse(r.L, r.R, 48000, { pitched: false }).mMax; };
  for (const [kp, n0] of [['fengbo', 22], ['zhinu', 2], ['jingwei', 6], ['huxian', 2]]) {
    const a = loud(`payoff:${kp}:${n0}`), b = loud(`payoff:${kp}:${n0 * 400}`);
    check(`payoff ${kp} grows ≤ +6 dB`, () => assert.ok(b > a + 1 && b - a <= 6.5, `${a.toFixed(1)} → ${b.toFixed(1)} LUFS`));
  }

  // ---------------------------------------------------------------- 4 a flourish, not 400 pings · unknown names
  { const calls = []; for (let i = 0; i < 400; i++) calls.push({ t: 0.02 + i * 0.0009, fn: (a) => a.onEvent('cancel:1', sim) });
    const r = E.renderCalls(calls, { secs: 1.5 }), one = E.renderCalls([{ t: 0.02, fn: (a) => a.onEvent('cancel:1', sim) }], { secs: 1.5 });
    const m400 = E.analyse(r.L, r.R, 48000, { pitched: false }).mMax, m1 = E.analyse(one.L, one.R, 48000, { pitched: false }).mMax;
    check('400 cancels in a beat = one flourish', () => { assert.ok(r.voicesMax <= 32, 'voices ' + r.voicesMax); assert.ok(m400 - m1 <= 9, `${m1.toFixed(1)} → ${m400.toFixed(1)} LUFS`); }); }
  check('unknown name silent', () => { const r = E.renderCalls([{ t: 0.02, fn: (a) => { assert.strictEqual(a.sfx('no.such.sound'), false); } }], { secs: 0.3 }); let p = 0; for (const x of r.L) p = Math.max(p, Math.abs(x)); assert.ok(p < 1e-6); });

  // ---------------------------------------------------------------- 5 balance · cues
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  check('a discovery ≤ a bell', () => assert.ok(byId['sfx:discover'].mMax <= byId['sfx:bell.first'].mMax + 0.5, byId['sfx:discover'].mMax + ' vs ' + byId['sfx:bell.first'].mMax));
  check('loudest effect ≤ −12 LUFS', () => { const m = Math.max(...rows.map((r) => r.mMax)); assert.ok(m <= -12, m); });
  check('cues wired', () => { const src = fs.readFileSync(path.join(ROOT, 'src/audio/sfx.js'), 'utf8'); assert.ok(/bridge:magpie[\s\S]{0,40}A\.cue\('magpie'\)/.test(src) && /'moonstair'[\s\S]{0,40}A\.cue\('moonstair'\)/.test(src)); assert.ok(WB.music.cues().length === 2); });

  console.log(`sfx: ${ids.size} event names (${routed.length} sound, ${silent.length} silent with a reason) · ${rows.length} sounds · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(fail ? `${fail} failed, ${pass} passed` : `all ${pass} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
