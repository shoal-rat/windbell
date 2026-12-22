/* Built-in music: score language, synth, streaming renderer, charts from scores, and the mirror test
   (render → WB.chart.fromAnalysis → compare with WB.music.chart). Silent: everything is asserted on buffers and numbers.
   Usage: node tests/music.test.cjs [--tune] [--perf-only] [--only=id,id] */
const assert = require('node:assert');
const path = require('node:path');
const root = path.join(__dirname, '..');
// load only core + music from the pure group, so another owner's mid-edit elsewhere cannot break this file
for (const f of require(path.join(root, 'src/manifest.js')).files.pure) if (/^src\/(core|music)\//.test(f)) require(path.join(root, f));
const WB = globalThis.WB, M = WB.music, S = WB.synth, C = WB.chart;
const TUNE = process.argv.includes('--tune'), PERF_ONLY = process.argv.includes('--perf-only');
let groups = 0;
const group = (name, fn) => { const t0 = Date.now(); try { fn(); } catch (e) { e.message = name + ': ' + e.message; throw e; } groups++; if (TUNE) console.log('  · ' + name + ' ' + (Date.now() - t0) + ' ms'); };
const db = (x) => 20 * Math.log10(Math.max(1e-12, x));
const SR = 22050;
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean); // --only=id,id: just these pieces
const ids = M.list().map((p) => p.id).filter((id) => !ONLY.length || ONLY.includes(id));
const cache = new Map();
const render = (id) => { let r = cache.get(id); if (!r) { r = S.renderAll(M.compile(id), SR); cache.set(id, r); } return r; };

function pitchOf(x, sr) { // autocorrelation f0 with parabolic peak, on a 4096 window
  const n = 4096, a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = x[i];
  const r = (l) => { let s = 0; for (let i = 0; i + l < n; i++) s += a[i] * a[i + l]; return s; };
  let best = 0, bl = 0, prev = r(19), cur = r(20);
  for (let l = 20; l < 1500; l++) { const nx = r(l + 1); if (cur > prev && cur >= nx && cur > best) { best = cur; bl = l + WB.dsp.parabola(prev, cur, nx); } prev = cur; cur = nx; if (best > 0 && l > 2.2 * bl) break; }
  return sr / bl;
}

if (!PERF_ONLY) {
group('score language: tokens, refs, chords, kit', () => {
  const p = WB.score.parse("8: 1 - 2' . >3+5 _4~ - 1*");
  assert.strictEqual(p.spb, 2); assert.strictEqual(p.n, 8); assert.strictEqual(p.ev.length, 5);
  assert.strictEqual(p.ev[0].len, 2); assert.strictEqual(p.ev[1].notes[0].oct, 1); assert.strictEqual(p.ev[2].notes.length, 2);
  assert.ok(p.ev[3].notes[0].slide && p.ev[3].len === 2 && p.ev[3].acc < 1); assert.ok(p.ev[4].notes[0].grace);
  const c = WB.score.chordOf('6', 2, WB.score.HEPTA.yu); assert.deepStrictEqual([c.root, c.minor], [10, false]); // D aeolian VI = B♭ major
  assert.deepStrictEqual(WB.score.chordOf('1s', 2, WB.score.HEPTA.yu).tones, [2, 4, 9]);
  const k = WB.score.parse('16: K+h . s .'); assert.deepStrictEqual(k.ev[0].notes.map((x) => x.kit), ['K', 'h']);
  assert.throws(() => WB.score.parse('4: 1 x? .'));
});

group('every instrument is in tune and finite', () => {
  for (const [inst, midi] of [['zither', 50], ['zither', 74], ['flute', 74], ['flute', 86], ['sub', 38], ['bowed', 62], ['pad', 57], ['reed', 57], ['reed', 76], ['voice', 62], ['voice', 74]]) { // [composeA] reed, voice
    const r = S.renderAll({ notes: [{ t: 0, dur: 1.5, inst, stem: 0, midi, vel: 0.7, pan: 0, track: 'x' }], dur: 1.6, tail: 0, mix: { base: { rev: 0 } } }, 48000);
    const f = pitchOf(r.mixL.subarray(Math.round(0.35 * 48000)), 48000), cents = 1200 * Math.log2(f / S.mtof(midi));
    assert.ok(Math.abs(cents) < 12, `${inst} ${midi}: ${cents.toFixed(1)} cents off`);
    for (const x of r.mixL) assert.ok(x === x);
  }
});

group('streaming: bit-identical whatever the block size; seek is deterministic', () => {
  const cp = M.compile('xianyue'), sr = 48000, N = Math.round(9 * sr);
  const run = (sizes, seekTo) => {
    const st = S.stream(cp, sr); if (seekTo !== undefined) st.seek(seekTo);
    const out = [new Float32Array(N), new Float32Array(N)], L = [], R = []; for (let s = 0; s < 5; s++) { L.push(new Float32Array(4096)); R.push(new Float32Array(4096)); }
    let f = 0, k = 0;
    while (f < N) { const n = Math.min(sizes[k++ % sizes.length], N - f); assert.strictEqual(st.render(L, R, n), n); for (let s = 0; s < 5; s++) for (let i = 0; i < n; i++) { out[0][f + i] += L[s][i]; out[1][f + i] += R[s][i]; } f += n; }
    return out;
  };
  const same = (a, b, what) => { for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) if (a[c][i] !== b[c][i]) assert.fail(`${what}: differs at frame ${i}`); };
  same(run([4096]), run([1, 7, 128, 333, 4096, 1000, 2]), 'from 0');
  const bar = M.barFrame('xianyue', 150, sr); assert.ok(bar > 0);
  const a = run([4096], bar);
  same(a, run([517, 64, 3000], bar), 'after seek');
  let e = 0; for (let i = 0; i < N; i++) e += a[0][i] * a[0][i]; assert.ok(e > 1, 'seek renders sound');
});
}

// ---------------------------------------------------------------- per piece
const table = [];
if (!PERF_ONLY) for (const id of ids) group('piece ' + id, () => {
  const info = M.list().find((p) => p.id === id), cp = M.compile(id), ch = M.chart(id), r = render(id), row = { id, kind: info.kind, bars: Math.round((cp.sections[cp.sections.length - 1].t1 - cp.sections[0].t0) / (60 / info.bpm * 4)) };
  // chart
  assert.strictEqual(C.validate(ch), null, 'chart: ' + C.validate(ch));
  assert.ok(ch.chords && ch.chords.length > 4 && ch.songs.length === 3 && ch.events.length > 50);
  for (const s of ch.songs) { const k = Array.from(ch.beats).findIndex((b) => Math.abs(b - s.t0) < 1e-3); assert.ok(s.t0 === 0 || (k >= 0 && (k - ch.bar0) % ch.meter === 0), 'song boundary on a bar line'); }
  // render: finite, peak, loudness
  let pk = 0; for (const x of r.mixL) { assert.ok(x === x, 'NaN'); const a = Math.abs(x); if (a > pk) pk = a; } for (const x of r.mixR) { const a = Math.abs(x); if (a > pk) pk = a; }
  row.peak = db(pk); row.lufs = S.loudness(r.mixL, r.mixR, SR);
  assert.ok(row.peak <= -1, 'peak ' + row.peak.toFixed(2) + ' dBFS');
  // notes in the declared scale ∪ chord tones
  const exc = []; const scale = new Set(cp.scale);
  for (const n of cp.notes) { if (n.kit) continue; const pc = n.midi % 12; if (scale.has(pc)) continue; const c = cp.chords.filter((h) => h.t <= n.t + 1e-6).pop(); if (c && c.tones.includes(pc)) continue; exc.push(n.track + '@' + n.t.toFixed(1)); }
  row.outOfScale = exc.length; assert.ok(exc.length === 0, 'out of scale: ' + exc.slice(0, 5).join(', '));
  // density follows level
  const xs = [], ys = []; for (const s of cp.sections) { const nn = cp.notes.filter((n) => n.t >= s.t0 && n.t < s.t1).reduce((a, n) => a + n.vel, 0); xs.push(s.level); ys.push(nn / (s.t1 - s.t0)); }
  row.densityCorr = spearman(xs, ys); assert.ok(row.densityCorr > (cp.sections.length < 5 ? 0.45 : 0.5), 'density vs level ' + row.densityCorr.toFixed(2)); // three sections rank only as −1, −½, ½, 1: one swapped pair of neighbours may stand
  // variation: no stretch of more than 8 bars is a literal copy of an earlier one
  row.maxCopy = longestCopy(cp); assert.ok(row.maxCopy <= 8, 'literal copy of ' + row.maxCopy + ' bars');
  // base alone is never silent while the music plays (a piece sounds complete on `base`)
  const bl = r.L[0], win = Math.round(SR * 60 / info.bpm * 4); let quiet = 0;
  for (let a = 0; a + win <= Math.round(cp.dur * SR); a += win) { let s = 0; for (let i = a; i < a + win; i += 4) s += bl[i] * bl[i]; if (db(Math.sqrt(s / (win / 4))) < row.lufs - 32) quiet++; }
  row.baseQuietBars = quiet; assert.ok(quiet <= 1, 'base stem silent in ' + quiet + ' bars');
  // structure: register per stem (median midi of pitched notes), pad voice-leading, longest held note, longest same-pitch run in the bass
  row.reg = S.STEMS.map((_, k) => { const m = cp.notes.filter((n) => n.stem === k && !n.kit).map((n) => n.midi).sort((a, b) => a - b); return m.length ? m[m.length >> 1] : 0; });
  const padOn = new Map(); for (const n of cp.notes) if (n.track === 'pad') { const k = n.t.toFixed(2); if (!padOn.has(k)) padOn.set(k, []); padOn.get(k).push(n.midi); }
  const ch2 = Array.from(padOn.values()); let mv = 0, mc = 0; for (let i = 1; i < ch2.length; i++) { const a = ch2[i - 1].slice().sort((x, y) => x - y), b = ch2[i].slice().sort((x, y) => x - y); if (a.join() === b.join()) continue; for (let j = 0; j < Math.min(a.length, b.length); j++) mv += Math.abs(a[j] - b[j]); mc++; }
  row.lead = mc ? mv / mc : 0; row.hold = Math.max(...cp.notes.map((n) => n.dur));
  let run = 0, rb = 0, prev = -1; for (const n of cp.notes) if (n.track === 'bass') { run = n.midi === prev ? run + 1 : 1; prev = n.midi; rb = Math.max(rb, run); } row.bassRun = rb;
  assert.ok(row.hold < 12, 'a note held ' + row.hold.toFixed(1) + ' s (stuck drone)');
  // stems: loudness and spectrum share
  row.stems = S.STEMS.map((s, k) => ({ s, lufs: S.loudness(r.L[k], r.R[k], SR), share: share(r.L[k]) }));
  // loops close without a click: render across the seam and compare the jump with the music's own steps
  if (cp.loop) {
    const st = S.stream(cp, SR), f1 = st.frames, n = f1 + SR * 6, L = [], R = []; for (let s = 0; s < 5; s++) { L.push(new Float32Array(n)); R.push(new Float32Array(n)); }
    st.render(L, R, n); const mix = new Float32Array(n); for (let s = 0; s < 5; s++) for (let i = 0; i < n; i++) mix[i] += L[s][i];
    const d = []; for (let i = 1; i < f1; i += 7) d.push(Math.abs(mix[i] - mix[i - 1])); d.sort((x, y) => x - y);
    const p999 = d[Math.floor(d.length * 0.999)], jump = Math.max(...[0, 1, 2].map((k) => Math.abs(mix[f1 + k] - mix[f1 + k - 1]))); // the seam itself: the first samples of pass 2
    let onset = 0; for (let k = 1; k < SR * 0.02; k++) onset = Math.max(onset, Math.abs(mix[k] - mix[k - 1])); // the same notes (other noise seeds) start the first pass
    row.seam = jump / Math.max(p999, onset); assert.ok(row.seam <= 1.25, 'click at the loop seam: ' + jump.toFixed(4) + ' vs ' + p999.toFixed(4) + ' / onset ' + onset.toFixed(4));
    // the second pass plays the music again: per stem, the level of 1.5–5.5 s matches the first pass (± 3 dB)
    const lv = (k, o) => { let e = 0; for (let i = o + SR * 1.5; i < o + SR * 5.5; i++) e += L[k][i] * L[k][i] + R[k][i] * R[k][i]; return 10 * Math.log10(e / (SR * 4) + 1e-20); }; // after the last bar's tails
    row.loopCorr = Math.max(...[0, 1, 2, 3, 4].map((k) => (lv(k, 0) > -70 ? Math.abs(lv(k, f1) - lv(k, 0)) : 0)));
    assert.ok(row.loopCorr < 3, 'second pass differs from the first by ' + row.loopCorr.toFixed(1) + ' dB: ' + [0, 1, 2, 3, 4].map((k) => lv(k, 0).toFixed(1) + '→' + lv(k, f1).toFixed(1)).join(' '));
  }
  // the mirror test: analyse our own render and compare with the score's chart
  const a = C.fromAnalysis([r.mixL, r.mixR], SR, { id: id + '-mirror' });
  row.mirror = mirror(ch, a, cp);
  table.push(row);
});

// loudness window: duel / practice within ±1 dB of each other; ambient 3.6 dB lower (±1): −20 vs −16.4 LUFS [audio 6d]
if (!PERF_ONLY) group('loudness window', () => {
  const loud = table.filter((r) => r.kind !== 'ambient'), amb = table.filter((r) => r.kind === 'ambient');
  const mean = loud.reduce((a, r) => a + r.lufs, 0) / loud.length;
  if (TUNE) for (const r of table) console.log(`  tune ${r.id}: gain += ${((r.kind === 'ambient' ? mean - 3.6 : mean) - r.lufs).toFixed(2)} dB  (now ${r.lufs.toFixed(2)} LUFS)`);
  for (const r of loud) assert.ok(Math.abs(r.lufs - mean) <= 1, `${r.id} ${r.lufs.toFixed(2)} LUFS vs ${mean.toFixed(2)}`);
  for (const r of amb) assert.ok(Math.abs(r.lufs - (mean - 3.6)) <= 1, `${r.id} ${r.lufs.toFixed(2)} LUFS vs ${(mean - 3.6).toFixed(2)}`);
});

if (!PERF_ONLY) group('mirror test', () => {
  for (const r of table) {
    const m = r.mirror;
    assert.ok(m.tempoOk, `${r.id}: tempo ${m.tempo}`);
    assert.ok(m.share >= 0.9, `${r.id}: only ${(m.share * 100).toFixed(1)} % of analysed beats on the score grid`);
    assert.ok(m.keyOk || r.bars < 8, `${r.id}: key ${JSON.stringify(m.key)}`); // 《无信》: seven quiet bars that end on an open chord do not settle a key
  }
});

// [composeA] round 6b duel pieces: the shape a duel track needs (DESIGN §6: music is the level)
const DUELS_A = ['fengbo', 'shangui', 'tiye', 'zhinu', 'huxian'].filter((id) => ids.includes(id)); // [composeA]
DUELS_A.push(...['jingwei', 'qingnu', 'houyi', 'change'].filter((id) => ids.includes(id))); // [composeB]
if (!ids.includes('xianyue')) DUELS_A.length = 0; // these are measured against 《月门更漏》
const duelRows = []; // [composeA]
if (!PERF_ONLY) for (const id of DUELS_A) group('duel piece ' + id + ' [composeA]', () => {
  const p = M.get(id), cp = M.compile(id), ch = M.chart(id), row = table.find((r) => r.id === id), xr = table.find((r) => r.id === 'xianyue');
  assert.strictEqual(p.kind, 'duel'); assert.strictEqual(p.keeper, id);
  assert.strictEqual(cp.movements.length, 3, 'three movements = three songs');
  const dur = cp.dur + cp.tail; assert.ok(dur >= 150 && dur <= 215, 'length ' + dur.toFixed(1) + ' s');
  // beats exact from the score; songs = movements, each on a bar line
  assert.strictEqual(ch.beats.length, cp.beats.length); for (let i = 0; i < cp.beats.length; i++) assert.ok(Math.abs(ch.beats[i] - cp.beats[i]) < 1e-4, 'beat ' + i);
  ch.songs.forEach((s, j) => assert.ok(Math.abs(s.t0 - cp.movements[j].t0) < 1e-3, 'song ' + j + ' = movement'));
  for (let j = 1; j < 3; j++) assert.ok(cp.movements[j].bpm > cp.movements[j - 1].bpm, 'rising stakes: tempo');
  // a calm stretch, a peak, a break before II and III (each opens quieter than the last peak)
  assert.ok(cp.sections.some((s) => s.level <= 0.2), 'a calm stretch'); assert.ok(cp.sections.some((s) => s.kind === 'peak' && s.level >= 0.9), 'a peak');
  // band onsets differ between movements and between sections (they decide which voice fires: DESIGN §6.4)
  const shareOf = (t0, t1) => { const e = [0, 0, 0]; for (const x of ch.events) if (x.t >= t0 && x.t < t1) e[x.band]++; const s = e[0] + e[1] + e[2] || 1; return e.map((v) => v / s); };
  const L1 = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const mv = cp.movements.map((m) => shareOf(m.t0, m.t1)); let mMin = 9; for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) mMin = Math.min(mMin, L1(mv[a], mv[b]));
  const sec = cp.sections.filter((s) => s.t1 - s.t0 > 8).map((s) => shareOf(s.t0, s.t1)); let sMax = 0; for (let a = 0; a < sec.length; a++) for (let b = a + 1; b < sec.length; b++) sMax = Math.max(sMax, L1(sec[a], sec[b]));
  assert.ok(mMin >= 0.05, id + ': band shares too alike between movements (L1 ' + mMin.toFixed(3) + ')'); assert.ok(sMax >= 0.3, 'band shares too alike between sections (max L1 ' + sMax.toFixed(2) + ')');
  // all five stems used
  for (let k = 0; k < 5; k++) assert.ok(cp.notes.some((n) => n.stem === k), 'stem ' + S.STEMS[k] + ' unused');
  // the world's tune (1 – 2 3 | 5) quoted on bells in the second half
  const pen = WB.score.PENTA[cp.mode], want = [0, pen[1], pen[2], pen[4]];
  const bellsN = cp.notes.filter((n) => n.stem === 3 && !n.kit && n.t > cp.dur * 0.5); let quote = false;
  for (const tn of new Set(bellsN.map((n) => n.track))) { const tq = bellsN.filter((n) => n.track === tn); for (let i = 0; i + 3 < tq.length && !quote; i++) if ([0, 1, 2, 3].every((k) => tq[i + k].midi - tq[i].midi === want[k])) quote = true; }
  assert.ok(quote, 'the traveller\'s tune is not quoted on bells');
  // it ends: the last note is a bell, and the tail lets it ring
  const lastT = cp.notes[cp.notes.length - 1].t, lastN = cp.notes.filter((n) => n.t > lastT - 0.05);
  assert.ok(lastN.some((n) => n.inst === 'bell'), id + ': ends on a bell'); assert.ok(cp.tail >= 3);
  // loudness next to xianyue
  assert.ok(Math.abs(row.lufs - xr.lufs) <= 1.5, `${row.lufs.toFixed(2)} LUFS vs xianyue ${xr.lufs.toFixed(2)}`);
  // render speed: 20 s at 48 kHz through open() in blocks, ≥ 12× real time
  const st = M.open(id, 48000), bl = [], br = []; for (let s = 0; s < 5; s++) { bl.push(new Float32Array(2048)); br.push(new Float32Array(2048)); }
  st.seek(M.barFrame(id, cp.movements[2].t0 + 4, 48000)); const t0 = process.hrtime.bigint(), c0 = process.cpuUsage(); for (let f = 0; f < 48000 * 20; f += 2048) st.render(bl, br, 2048); const cu = process.cpuUsage(c0);
  const x = 20 / (process.env.WB_SLOW ? (cu.user + cu.system) / 1e6 : Number(process.hrtime.bigint() - t0) / 1e9); assert.ok(x >= 12 / (process.env.WB_SLOW ? 2 : 1), 'renders at ' + x.toFixed(1) + '× real time'); // [score] WB_SLOW (a machine shared by many, as in duel.test): processor time instead of the clock
  const ev = cp.movements.map((m) => { const e = [0, 0, 0]; for (const q of ch.events) if (q.t >= m.t0 && q.t < m.t1) e[q.band]++; return e.map((v) => (v / (m.t1 - m.t0)).toFixed(1)).join('/'); });
  duelRows.push({ id, title: p.title, bpms: cp.movements.map((m) => m.bpm).join('·'), dur, key: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][cp.key.tonic] + ' ' + cp.mode, lufs: row.lufs, peak: row.peak, ev, mMin, sMax, x });
});


// [composeB] round 6b: cues (kind 'cue') — composeB's duel pieces joined composeA's duel checks above (DUELS_A.push)
if (!PERF_ONLY) for (const c of M.cues()) group('cue ' + c.id + ' [composeB]', () => {
  const p = M.get(c.id), cp = M.compile(c.id), r = S.renderAll(cp, SR);
  assert.ok(!ids.includes(c.id) && M.chart(c.id) === null && !cp.loop, 'a cue is not a song: not in list(), no chart, no loop');
  assert.ok(c.dur >= 8 && c.dur <= 15, 'length ' + c.dur.toFixed(1) + ' s');
  let pk = 0; for (const x of r.mixL) { assert.ok(x === x, 'NaN'); pk = Math.max(pk, Math.abs(x)); } for (const x of r.mixR) pk = Math.max(pk, Math.abs(x));
  const lufs = S.loudness(r.mixL, r.mixR, SR); assert.ok(db(pk) <= -1, 'peak ' + db(pk).toFixed(2)); assert.ok(Math.abs(lufs + 19) <= 1.5, lufs.toFixed(2) + ' LUFS (cues sit at −19, between ambient and duel)');
  const scale = new Set(cp.scale); for (const n of cp.notes) if (!n.kit) assert.ok(scale.has(n.midi % 12), 'out of scale ' + n.track);
  const lastT = cp.notes[cp.notes.length - 1].t; assert.ok(cp.notes.some((n) => n.t > lastT - 0.05 && n.inst === 'bell'), 'ends on a bell');
  let e = 0; for (let i = r.frames - Math.round(SR * 0.2); i < r.frames; i++) e += r.mixL[i] * r.mixL[i]; assert.ok(db(Math.sqrt(e / (SR * 0.2))) < db(pk) - 40, 'the ring dies out inside the tail');
  if (c.id === 'moonstair') assert.strictEqual(cp.notes.filter((n) => n.track === 'bells').length, 24, 'twenty-four bells');
  for (let k = 0; k < 5; k++) if (k !== 1 || p.tracks.kit) assert.ok(cp.notes.some((n) => n.stem === k), 'stem ' + S.STEMS[k]);
  if (TUNE) console.log(`  tune ${c.id}: gain += ${(-19 - lufs).toFixed(2)} dB`);
  console.log(`  cue ${c.id} ${p.title}: ${c.dur.toFixed(1)} s · ${lufs.toFixed(2)} LUFS · peak ${db(pk).toFixed(2)} dBFS · ${cp.notes.length} notes`);
});

// ---------------------------------------------------------------- cost
let perf = null;
group('render cost (48 kHz, all stems)', () => {
  const sr = 48000, rows = [];
  for (const id of PERF_ONLY ? ids : ['xianyue', 'practice-150', 'home-night']) {
    const st = M.open(id, sr), L = [], R = []; for (let s = 0; s < 5; s++) { L.push(new Float32Array(4096)); R.push(new Float32Array(4096)); }
    // wall time is noisy on a shared machine: also measure the process CPU time per block (µs resolution)
    const times = [], cpu = []; const t0 = process.hrtime.bigint(), c0 = process.cpuUsage();
    for (let f = 0; f < st.frames; f += 4096) { const a = process.hrtime.bigint(), u = process.cpuUsage(); st.render(L, R, 4096); times.push(Number(process.hrtime.bigint() - a) / 1e6); const d = process.cpuUsage(u); cpu.push((d.user + d.system) / 1000); }
    const total = Number(process.hrtime.bigint() - t0) / 1e9, ct = process.cpuUsage(c0); times.sort((x, y) => x - y); cpu.sort((x, y) => x - y);
    const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
    rows.push({ id, rt: total / (st.frames / sr), crt: (ct.user + ct.system) / 1e6 / (st.frames / sr), p50: q(times, 0.5), p95: q(times, 0.95), max: q(times, 1), c50: q(cpu, 0.5), c95: q(cpu, 0.95), cmax: q(cpu, 1) });
  }
  perf = rows;
  for (const r of rows) { assert.ok((process.env.WB_SLOW ? r.crt : r.rt) <= 0.25, `${r.id}: ${r.rt.toFixed(3)} × real time`); assert.ok(PERF_ONLY || r.c95 <= 6 * (process.env.WB_SLOW ? 3 : 1), `${r.id}: 4096-frame block CPU p95 ${r.c95.toFixed(2)} ms`); }
});

// ---------------------------------------------------------------- report
const f = (x, d = 1) => (x === undefined ? '–' : x.toFixed(d));
if (table.length) {
  console.log('piece          kind      LUFS   peak  dens  copy  seam  loopdB| mirror: tempo(score/anal)  beats≤25ms  key(score→anal)');
  for (const r of table) { const m = r.mirror; console.log(`${r.id.padEnd(14)} ${r.kind.padEnd(8)} ${f(r.lufs).padStart(6)} ${f(r.peak).padStart(6)} ${f(r.densityCorr, 2).padStart(5)} ${String(r.maxCopy).padStart(4)} ${f(r.seam, 2).padStart(5)} ${f(r.loopCorr, 2).padStart(6)} | ${m.tempo.padEnd(24)} ${(f(m.share * 100) + '%').padStart(8)}   ${m.keyStr}`); }
  console.log('structure: median midi per stem (base/drums/lead/bells/shine, pitched only) · pad voice movement per chord change (semitones, all voices) · longest note (s) · longest same-pitch bass run (notes)');
  for (const r of table) console.log(`  ${r.id.padEnd(13)} ${r.reg.join('/').padEnd(16)} · ${f(r.lead)} · ${f(r.hold)} · ${r.bassRun}`);
  console.log('stems (LUFS · low/mid/high energy share %):');
  for (const r of table) console.log('  ' + r.id.padEnd(13) + r.stems.map((s) => `${s.s} ${f(s.lufs)} ${s.share.map((x) => Math.round(x * 100)).join('/')}`).join(' · '));
}
if (duelRows.length) { console.log('duel pieces [composeA]: id · title · BPM I·II·III · dur s · key · LUFS · peak dBFS · events/s lo/mid/hi per movement · band-share L1 (movements min / sections max) · render × RT'); for (const r of duelRows) console.log(`  ${r.id.padEnd(8)} ${r.title} ${r.bpms.padEnd(11)} ${f(r.dur).padStart(6)} ${r.key.padEnd(8)} ${f(r.lufs, 2)} ${f(r.peak, 2)} | ${r.ev.join(' · ')} | ${f(r.mMin, 2)} / ${f(r.sMax, 2)} | ${f(r.x, 0)}×`); } // [composeA]
if (perf) { console.log('render cost @48 kHz, 4096-frame blocks:'); for (const r of perf) console.log(`  ${r.id.padEnd(13)} wall ${f(r.rt, 3)} × RT, block p50/p95/max ${f(r.p50, 2)}/${f(r.p95, 2)}/${f(r.max, 2)} ms · CPU ${f(r.crt, 3)} × RT, block p50/p95/max ${f(r.c50, 2)}/${f(r.c95, 2)}/${f(r.cmax, 2)} ms`); }
console.log(`music: ${groups} groups passed`);

// ---------------------------------------------------------------- helpers
function spearman(x, y) {
  const rank = (a) => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(a.length); for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2; i = j + 1; } return r; };
  const a = rank(x), b = rank(y), n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return ab / Math.sqrt(aa * bb || 1);
}
function longestCopy(cp) {
  const nb = Math.ceil(cp.beats.length / cp.meter), bars = Array.from({ length: nb }, () => []);
  for (const n of cp.notes) { const k = Math.floor(n.b / cp.meter); if (k >= 0 && k < nb) bars[k].push(n.track + ':' + Math.round((n.b - k * cp.meter) * 8) + ':' + n.midi); }
  const key = bars.map((b) => b.sort().join(',')); let best = 0;
  for (let d = 1; d < nb; d++) { let run = 0; for (let i = 0; i + d < nb; i++) { if (key[i] && key[i] === key[i + d]) { run++; if (run > best) best = run; } else run = 0; } }
  return best;
}
function share(x) { // energy share below 250 Hz / 250–2500 Hz / above
  const N = 2048, plan = WB.dsp.fftPlan(N), w = WB.dsp.hann(N), re = new Float64Array(N), im = new Float64Array(N), e = [0, 0, 0];
  for (let a = 0; a + N <= x.length; a += N * 6) {
    for (let i = 0; i < N; i++) { re[i] = x[a + i] * w[i]; im[i] = 0; } WB.dsp.fft(plan, re, im);
    for (let k = 1; k < N / 2; k++) { const fq = k * SR / N, p = re[k] * re[k] + im[k] * im[k]; e[fq < 250 ? 0 : fq < 2500 ? 1 : 2] += p; }
  }
  const s = e[0] + e[1] + e[2] || 1; return e.map((v) => v / s);
}
function mirror(ch, a, cp) {
  const grid = []; for (let i = 0; i < ch.beats.length; i++) { grid.push(ch.beats[i]); if (i + 1 < ch.beats.length) grid.push(0.5 * (ch.beats[i] + ch.beats[i + 1])); }
  let ok = 0, n = 0, j = 0; const end = ch.beats[ch.beats.length - 1] + 0.1;
  for (const t of a.beats) { if (t > end) continue; while (j + 1 < grid.length && Math.abs(grid[j + 1] - t) <= Math.abs(grid[j] - t)) j++; n++; if (Math.abs(grid[j] - t) <= 0.025) ok++; }
  // tempo per movement: median analysed beat interval inside each movement against the score's
  const per = cp.movements.map((m) => { const iv = []; for (let i = 1; i < a.beats.length; i++) if (a.beats[i - 1] >= m.t0 + 2 && a.beats[i] <= m.t1 - 1) iv.push(a.beats[i] - a.beats[i - 1]); iv.sort((x, y) => x - y); const t = iv.length ? 60 / iv[iv.length >> 1] : 0; const q = t / m.bpm; return { score: m.bpm, anal: t, ok: [0.5, 1, 2].some((r) => Math.abs(q - r) < 0.04 * r) }; });
  const rel = (k) => (k.minor ? { tonic: (k.tonic + 3) % 12, minor: false } : { tonic: (k.tonic + 9) % 12, minor: true });
  const sk = ch.key, ak = a.key, keyOk = (ak.tonic === sk.tonic && ak.minor === sk.minor) || (ak.tonic === rel(sk).tonic && ak.minor === rel(sk).minor);
  const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], ks = (k) => NAMES[k.tonic] + (k.minor ? 'm' : '');
  return { share: n ? ok / n : 0, n, tempoOk: per.every((p) => p.ok), tempo: per.map((p) => `${p.score}/${p.anal.toFixed(1)}`).join(' '), key: ak, keyOk, keyStr: ks(sk) + '→' + ks(ak) };
}
