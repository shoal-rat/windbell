/* Smoke: the pure modules load, the world answers, a traveller flies, rings a bell, enters the duel and clears it. */
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
const S = WB.sim, W = WB.world, M = WB.math;
const run = (s, sec, fn = () => ({})) => { for (let i = 0; i < sec * 60; i++) S.step(s, fn(i), 1 / 60); };
let mn = 9, mx = -9; for (let i = 0; i < 20000; i++) { const n = M.noise2(i * 0.137, i * 0.071, 3); mn = Math.min(mn, n); mx = Math.max(mx, n); }
assert(mn > -1.5 && mx < 1.5);
for (const b of W.bells) assert(Number.isFinite(b.pos.y));
const s = S.create();
run(s, 4, () => ({ right: 1, forward: 1, up: 1 }));
const at = S.bells[0]; s.p.pos = { ...at.pos }; S.step(s); assert(s.visited.has(at.id)); assert.equal(s.p.charge, 2);
s.p.pos = M.v(-83, 40, -61); run(s, 4, () => ({ up: -1 })); assert(s.p.pos.y >= W.surface(-83, -61).y + 0.99);
const gate = W.gates[0]; s.p.pos = M.v(gate.arena.x, 40, gate.arena.z - 20); S.step(s); assert.equal(s.phase, 'fight');
assert.equal(S.songs(s).length, 3); assert.equal(S.spells.length, 3);
const { tradBot, playDuel } = require('./duel.test.cjs');
const r = playDuel('easy', tradBot());
assert.equal(r.end, 'win'); assert.equal(r.songs.length, 3);
console.log('easy duel', r.songs.map((x) => x.grade + ' ' + x.time.toFixed(1) + 's').join(' · '));
console.log('SMOKE PASS');
// [ui2] 7b: every interface line has its English, and the English table holds no key the Chinese one lacks
require('../src/game/text-en.js');
{ const zh = WB.text.table, en = WB.textEn, miss = Object.keys(zh).filter((k) => en[k] === undefined), extra = Object.keys(en).filter((k) => zh[k] === undefined);
  assert.deepEqual(miss, [], 'English missing for: ' + miss.join(' ')); assert.deepEqual(extra, [], 'English for unknown keys: ' + extra.join(' '));
  for (const k of Object.keys(zh)) { const a = (zh[k].match(/\{\d\}/g) || []).sort().join(), b = (en[k].match(/\{\d\}/g) || []).sort().join(); assert.equal(b, a, 'placeholders of ' + k); }
  console.log('text: ' + Object.keys(zh).length + ' keys, every one in English'); }
