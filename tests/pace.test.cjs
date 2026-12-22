/* WB.pace tests: node tests/pace.test.cjs — the governor of the render resolution against simple models of a graphics card and a display. */
const assert = require('node:assert/strict'), WB = require('./load.cjs');
if (!WB.pace) require('../src/core/pace.js');
const P = (globalThis.WB || WB).pace; let n = 0;
const test = (name, f) => { try { f(); n++; console.log('  ✓ ' + name); } catch (e) { console.error('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1; } };
/** Play `secs` seconds: cost(share, t) = ms the picture needs, hz = the display. Frames are shown on the display's beat, late ones on the next (triple buffering keeps the average honest). */
function play(p, secs, cost, hz, o) {
  o = o || {}; const beat = 1000 / hz, out = []; let t = 0, due = 0, last = 0, share = p.share;
  while (t < secs * 1000) { const c = Math.max(beat, cost(share, t / 1000)); due += c; const shown = Math.max(last + beat, Math.round(due / beat) * beat); const ms = shown - last; last = shown; t = shown; const s = p.add(ms + (o.hitch && Math.floor(t / 1000) % 7 === 0 && ms < 40 && (out.hit = (out.hit || 0) + 1) % 40 === 0 ? 90 : 0), !(o.duel && o.duel(t / 1000))); if (s) { share = s; out.push([+(t / 1000).toFixed(1), s]); } }
  out.share = share; return out;
}
test('a picture inside the budget is never touched', () => { for (const hz of [60, 120]) assert.equal(play(P.make(), 120, (s) => 4 + 9 * s, hz).length, 0); });
test('too heavy at full size: it settles within five seconds and then holds 56 frames', () => { for (const hz of [60, 120]) { const p = P.make(), c = (s) => 4 + 20 * s, r = play(p, 5, c, hz); assert.ok(c(r.share) <= 17.9, hz + ' Hz: ' + c(r.share)); assert.ok(r.share >= 0.5); } });
test('attempts to go sharper become rare when they fail', () => { const p = P.make(), r = play(p, 600, (s) => 4 + 20 * s, 60); const ups = r.filter((v, i) => i && v[1] > r[i - 1][1]).length; assert.ok(ups >= 1 && ups <= 6, 'ups ' + ups); });
test('a fast display knows better and does not even try', () => { const p = P.make(), r = play(p, 600, (s) => 4 + 20 * s, 120); assert.ok(r.length <= 3, JSON.stringify(r)); });
test('a light place after a heavy one: the picture becomes sharp again', () => { for (const hz of [60, 120]) { const p = P.make(), r = play(p, 150, (s, t) => (t < 20 ? 4 + 20 * s : 3 + 8 * s), hz); assert.equal(r.share, 1, hz + ' Hz ' + JSON.stringify(r)); } });
test('never sharper in the middle of a duel', () => { const p = P.make(), r = play(p, 200, (s, t) => (t < 20 ? 4 + 20 * s : 3 + 8 * s), 60, { duel: (t) => t > 15 && t < 180 }); assert.ok(r.filter((v) => v[0] > 16 && v[0] < 180).length === 0, JSON.stringify(r)); });
test('a display that saves power (30 Hz) costs no sharpness for long', () => { const p = P.make(), r = play(p, 60, () => 5, 30); assert.equal(r.share, 1, JSON.stringify(r)); assert.ok(r[r.length - 1][0] < 15); });
test('a busy processor (pixels do not matter) as well', () => { const p = P.make(), r = play(p, 60, () => 24, 60); assert.equal(r.share, 1, JSON.stringify(r)); });
test('too heavy even at the smallest share: it asks for a lower tier; a display at 30 Hz never does', () => { const p = P.make(); play(p, 30, (s) => 14 + 30 * s, 60); assert.equal(p.stuck, true); const q = P.make(); play(q, 60, () => 5, 30); assert.equal(q.stuck, false); const r = P.make(); play(r, 60, (s) => 4 + 20 * s, 60); assert.equal(r.stuck, false); });
test('single hitches do nothing', () => { const p = P.make(), r = play(p, 200, (s) => 3 + 10 * s, 60, { hitch: true }); assert.equal(r.length, 0, JSON.stringify(r)); });
test('a tab that was away starts over', () => { const p = P.make(); for (let i = 0; i < 40; i++) p.add(30, true); assert.equal(p.add(5000, true), 0); assert.equal(p.n, 0); });
test('it starts from the share it is given, at the nearest step', () => { assert.equal(P.make({ share: 0.63 }).share, 0.64); assert.equal(P.make({ share: 9 }).share, 1); assert.equal(P.make({}).share, 1); });
console.log('pace: ' + n + ' checks passed');
