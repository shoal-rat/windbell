/* WB.chart — format, synthetic charts, grid lookup. The analyser owner extends this file (fromAnalysis on synthetic audio). */
const assert = require('node:assert');
const WB = require('./load.cjs');
const C = WB.chart;
let groups = 0;
const group = (name, fn) => { fn(); groups++; };

group('metronome charts are valid', () => {
  for (const bpm of [60, 72, 96, 128, 150, 174, 200]) for (const m of [3, 4]) {
    const c = C.metronome(bpm, 95, { meter: m });
    assert.strictEqual(C.validate(c), null, 'bpm ' + bpm);
    assert.ok(Math.abs(c.bpm - bpm) < 0.5, 'bpm kept');
    assert.strictEqual(c.songs.length, 3);
    for (const s of c.songs) { const a = C.at(c, s.t0 + 1e-4, {}); assert.ok(s.t0 === 0 || a.ph < 0.01 || a.ph > 0.99, 'songs start on beats'); }
  }
});

group('at(): cursor walk equals fresh lookup, phases are continuous', () => {
  const c = C.metronome(133, 60), cur = {};
  let prev = -Infinity;
  for (let t = -1.5; t < c.dur + 2; t += 1 / 120) {
    const a = C.at(c, t, cur), b = C.at(c, t, {});
    assert.strictEqual(a.i, b.i); assert.ok(Math.abs(a.ph - b.ph) < 1e-9);
    assert.ok(a.ph >= 0 && a.ph < 1); assert.ok(a.inBar >= 0 && a.inBar < 4);
    const pos = a.i + a.ph; assert.ok(pos >= prev - 1e-6, 'monotonic'); prev = pos;
  }
  // jump backwards with a stale cursor
  cur.i = 50; assert.strictEqual(C.at(c, 3.0, cur).i, C.at(c, 3.0, {}).i);
});

group('error(): signed distance to the nearest beat / half-beat', () => {
  const c = C.metronome(120, 40); // beat 0.5 s
  assert.ok(Math.abs(C.error(c, 10.02) - 0.02) < 1e-5);
  assert.ok(Math.abs(C.error(c, 10.48) + 0.02) < 1e-5);
  assert.ok(Math.abs(C.error(c, 10.27, true) - 0.02) < 1e-5);
  assert.ok(Math.abs(C.error(c, 10.23, true) + 0.02) < 1e-5);
});

group('make(): odd input still gives a playable chart', () => {
  for (const o of [{}, { dur: 3 }, { dur: 1e6, beats: [1, 2] }, { dur: 90, beats: [5, 5, 5, NaN, -3, 400] }, { dur: 60, beats: Array.from({ length: 200 }, (_, i) => i * 0.3), events: [{ t: -1 }, { t: 5, band: 9, s: 7 }, null], sections: [{ t0: 50, t1: 10 }], songs: [{}, {}, {}] }]) {
    const c = C.make(o);
    assert.strictEqual(C.validate(c), null, JSON.stringify(o).slice(0, 60));
  }
  const a = C.make({ id: 'x', dur: 100, beats: Array.from({ length: 180 }, (_, i) => 0.4 + i * 0.5) });
  const b = C.make({ id: 'x', dur: 100, beats: Array.from({ length: 180 }, (_, i) => 0.4 + i * 0.5) });
  assert.strictEqual(a.seed, b.seed); assert.strictEqual(a.bpm, 120);
});

group('events: sorted, on the grid, searchable', () => {
  const c = C.metronome(128, 64);
  const i = C.firstEvent(c, 30); assert.ok(c.events[i].t >= 30 && (i === 0 || c.events[i - 1].t < 30));
  for (const e of c.events) assert.ok(e.sub >= 0 && e.sub <= 3 && e.beat >= 0);
  assert.strictEqual(C.songAt(c, 0), 0); assert.strictEqual(C.songAt(c, c.dur - 0.1), 2);
});

console.log('chart: ' + groups + ' groups ok');
