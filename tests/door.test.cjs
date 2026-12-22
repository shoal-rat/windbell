/* The words and numbers of the song's screen (src/ui/score.js, src/game/text-door.js), without a page: node tests/door.test.cjs */
const assert = require('node:assert/strict');
const path = require('node:path');
const WB = require('./load.cjs');
const src = (f) => require(path.join(__dirname, '../src', f));
if (!WB.text || !WB.text.t) { src('game/text.js'); src('game/text-en.js'); }
const zh0 = new Map(), add0 = WB.text.add; WB.text.add = (o) => { for (const k in o) zh0.set(k, o[k]); return add0.call(WB.text, o); };
delete require.cache[require.resolve(path.join(__dirname, '../src/game/text-door.js'))]; src('game/text-door.js'); WB.text.add = add0;
if (!WB.scoreUi) src('ui/score.js');
const U = WB.scoreUi, ok = (s) => console.log('  ✓ ' + s);

// 1. both languages, plain words
for (const [k, v] of zh0) {
  const e = WB.textEn && WB.textEn[k]; assert.ok(typeof v === 'string' && v.length && typeof e === 'string' && e.length, k + ': both languages');
  assert.deepEqual((v.match(/\{\d\}/g) || []).sort(), (e.match(/\{\d\}/g) || []).sort(), k + ': the same places to fill');
  assert.ok(!/[!！]|系统|任务|\bquest\b|\bsystem\b/i.test(v + e), k + ': no shouting, no talk about the machine');
}
ok(zh0.size + ' lines in both languages');

// 2. numbers in words
const flat = (s) => s.replace(/[\u2009\u202f\u00a0]/g, ' ');
assert.equal(flat(U.pts(874612)), '874 612'); assert.equal(flat(U.delta(1240)), '+1 240'); assert.match(flat(U.delta(-860)), /^[−-]860$/);
assert.deepEqual([0, 719999, 720000, 860000, 940000].map(U.rankOf), ['xi', 'xi', 'neng', 'jing', 'shen']);
ok('points, distance, ranks');

// 3. every piece: a tempo that can be read, and bars that stand for it when it is heard at the door
const M = WB.music, ids = M.list().filter((m) => m.kind !== 'ambient' && m.kind !== 'cue').map((m) => m.id); let n = 0;
for (const id of ids) {
  const c = M.chart(id); if (!c || !c.songs || c.songs.length !== 3) continue; n++;
  const t = U.tempo(c); assert.ok(t && t.lo > 40 && t.hi < 240 && t.lo <= t.hi, id + ' tempo ' + JSON.stringify(t)); assert.match(U.tempoWords(c, c.bpm), /^\d+(–\d+)? \S+/);
  const g = U.stretch(c), a = WB.chart.at(c, g.t0 + 0.01, {}), e = WB.chart.at(c, g.t1 + 0.01, {}); assert.ok(g.t0 > 5 && g.t1 <= c.dur && g.t1 - g.t0 > 6 && g.t1 - g.t0 < 32, `${id} is heard from ${g.t0} to ${g.t1}`);
  assert.equal(a.inBar, 0, id + ': from a bar line'); assert.equal(e.inBar, 0, id + ': to a bar line');
}
assert.ok(n >= 10, n + ' pieces'); ok(n + ' pieces: tempo and the bars heard at the door');

// 4. what went wrong, in one sentence
const c = M.chart('houyi'), G = c.songs[1], mid = (G.t0 + G.t1) / 2, dip = (o) => U.weakest({ meanMs: 0, dip: Object.assign({ song: 1, t0: mid - 4, t1: mid + 4 }, o) }, c);
assert.equal(dip({ why: 'late', meanMs: 38 }).text, '第二支曲中段偏晚，平均晚 38 毫秒。');
for (const o of [{ why: 'early', meanMs: -31 }, { why: 'late', meanMs: 1 }, { why: 'missed', n: 9 }, { why: 'missed', n: 0 }, { why: 'hurt' }]) { const s = dip(o).text; assert.match(s, /^第二支曲中段[^{}]+。$/, JSON.stringify(o) + ' → ' + s); }
assert.equal(U.weakest({ dip: null }, c), null); ok('the weakest stretch: early, late, missed, hurt');
console.log('door: 4 groups passed');
