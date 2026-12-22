/* Music analyser: synthetic audio with known beats → WB.chart.fromAnalysis must find them (docs/CONTRACT.md §music).
   Nothing here plays sound. The little band below is generated sample by sample from sines and noise. */
const assert = require('node:assert');
const WB = require('./load.cjs');
const C = WB.chart, A = WB.analyse, D = WB.dsp;
let groups = 0;
const group = (name, fn) => { try { fn(); } catch (e) { e.message = name + ': ' + e.message; throw e; } groups++; };
const TAU = Math.PI * 2;

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function add(buf, sr, t0, len, fn) { const a = Math.round(t0 * sr), n = Math.round(len * sr); for (let i = 0; i < n; i++) { const j = a + i; if (j >= 0 && j < buf.length) buf[j] += fn(i / sr); } }
const kick = (b, sr, t, amp = 0.9) => add(b, sr, t, 0.25, (x) => amp * Math.sin(TAU * (50 * x + 3 * (1 - Math.exp(-x * 30)))) * Math.exp(-x * 14) * Math.min(1, x / 0.002));
const snare = (b, sr, t, R, amp = 0.5) => add(b, sr, t, 0.18, (x) => amp * ((R() * 2 - 1) * 0.8 + 0.3 * Math.sin(TAU * 185 * x)) * Math.exp(-x * 22) * Math.min(1, x / 0.001));
const hat = (b, sr, t, R, amp = 0.2) => { let p = 0; add(b, sr, t, 0.05, (x) => { const n = R() * 2 - 1, v = n - p; p = n; return amp * v * Math.exp(-x * 90); }); };
const tone = (b, sr, t, f, len, amp = 0.2, harm = 3, att = 0.008) => add(b, sr, t, len, (x) => { let v = 0; for (let h = 1; h <= harm; h++) v += Math.sin(TAU * f * h * x) / h; return amp * v * Math.min(1, x / att) * Math.min(1, (len - x) / 0.03); });
const crash = (b, sr, t, R, amp = 0.3) => { let p = 0; add(b, sr, t, 0.9, (x) => { const n = R() * 2 - 1, v = n - 0.5 * p; p = n; return amp * v * Math.exp(-x * 5); }); };
const CH = [[220, 261.63, 329.63, 55], [174.61, 220, 261.63, 43.65], [261.63, 329.63, 392, 65.41], [196, 246.94, 293.66, 49]]; // Am F C G
/** A small band. o = {bpm | bpmAt(t), bars, meter, sr, swing, lead, seed, plan(bar) → {drums, hats, pad, bass, amp}} */
function song(o) {
  const sr = o.sr || 22050, meter = o.meter || 4, R = rng(o.seed || 1), lead = o.lead === undefined ? 0.37 : o.lead;
  const beats = []; let t = lead;
  for (let i = 0; i < o.bars * meter + 1; i++) { beats.push(t); t += 60 / (o.bpmAt ? o.bpmAt(t) : o.bpm); }
  const buf = new Float32Array(Math.ceil((t + 1.0) * sr)), down = [];
  for (let bar = 0; bar < o.bars; bar++) {
    const p = Object.assign({ drums: true, hats: true, pad: true, bass: true, amp: 1 }, o.plan ? o.plan(bar) : {}), c = CH[bar % 4];
    const b0 = bar * meter, T = (k) => beats[b0 + k], len = (k) => beats[b0 + k + 1] - beats[b0 + k];
    down.push(T(0));
    if (p.pad) for (let n = 0; n < 3; n++) tone(buf, sr, T(0), c[n], beats[b0 + meter] - T(0), 0.07 * p.amp, 4, 0.03);
    for (let k = 0; k < meter; k++) {
      if (meter === 3) {
        if (p.bass && k === 0) tone(buf, sr, T(0), c[3] * 2, len(0) * 0.9, 0.3 * p.amp, 3);
        if (p.drums && k > 0) for (let n = 0; n < 3; n++) tone(buf, sr, T(k), c[n], len(k) * 0.5, 0.11 * p.amp, 3);
        if (p.drums && k === 0) kick(buf, sr, T(0), 0.7 * p.amp);
        if (p.hats) hat(buf, sr, T(k), R, 0.12 * p.amp);
      } else {
        if (p.drums) { if (k % 2 === 0) kick(buf, sr, T(k), 0.9 * p.amp); else snare(buf, sr, T(k), R, 0.5 * p.amp); }
        if (p.hats) { hat(buf, sr, T(k), R, 0.2 * p.amp); hat(buf, sr, T(k) + len(k) * (0.5 + (o.swing || 0)), R, 0.14 * p.amp); }
        if (p.bass) { if (k === 0) tone(buf, sr, T(0), c[3] * 2, len(0) * 0.8, 0.28 * p.amp, 3); if (k === 2) tone(buf, sr, T(2) + len(2) * 0.5, c[3] * 2, len(2) * 0.45, 0.22 * p.amp, 3); }
      }
    }
    if (p.drums && bar % 4 === 0 && bar > 0) crash(buf, sr, T(0), R, 0.25 * p.amp);
  }
  return { pcm: buf, sr, beats: beats.slice(0, -1), down, meter };
}
/** How well chart beats sit on a true grid: share within tol of a true beat (or half-beat when half is true), median |error|. */
function fit(chartBeats, truth, tol, half) {
  const a = truth[0], b = truth[truth.length - 1]; let ok = 0, n = 0; const errs = [];
  const grid = half ? truth.flatMap((t, i) => (i + 1 < truth.length ? [t, 0.5 * (t + truth[i + 1])] : [t])) : truth;
  let j = 0;
  for (const t of chartBeats) { if (t < a - 0.01 || t > b + 0.01) continue; while (j + 1 < grid.length && Math.abs(grid[j + 1] - t) <= Math.abs(grid[j] - t)) j++; const e = t - grid[j]; errs.push(e); n++; if (Math.abs(e) <= tol) ok++; }
  errs.sort((x, y) => x - y);
  return { share: n ? ok / n : 0, bias: errs.length ? errs[errs.length >> 1] : 0, n };
}

const analyse = (s, opts) => { const j = A.job(s.pcm, s.sr, opts); while (j.step(64) < 1); return j; };
const downs = (c) => { const d = []; for (let i = c.bar0; i < c.beats.length; i += c.meter) d.push(c.beats[i]); return d; };
const plain = (c) => JSON.stringify(c, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v));

group('fft: impulse, one sine, Parseval', () => {
  const n = 256, plan = D.fftPlan(n), re = new Float64Array(n), im = new Float64Array(n);
  re[0] = 1; D.fft(plan, re, im); for (let k = 0; k < n; k++) assert.ok(Math.abs(re[k] - 1) < 1e-12 && Math.abs(im[k]) < 1e-12);
  re.fill(0); im.fill(0); let e = 0; for (let i = 0; i < n; i++) { re[i] = Math.sin(TAU * 7 * i / n) + 0.25 * Math.cos(TAU * 31 * i / n); e += re[i] * re[i]; }
  D.fft(plan, re, im); let s = 0; for (let k = 0; k < n; k++) s += re[k] * re[k] + im[k] * im[k];
  assert.ok(Math.abs(s / n - e) < 1e-9, 'Parseval');
  assert.ok(Math.abs(Math.hypot(re[7], im[7]) - n / 2) < 1e-9 && Math.abs(Math.hypot(re[31], im[31]) - n / 8) < 1e-9 && Math.hypot(re[8], im[8]) < 1e-9);
  assert.throws(() => D.fftPlan(100));
});

group('steady band: tempo, beats within 20 ms, downbeats, confident', () => {
  for (const bpm of [96, 128, 174]) {
    const s = song({ bpm, bars: Math.round(bpm / 240 * 42) }), c = analyse(s).chart;
    assert.strictEqual(C.validate(c), null);
    assert.ok(Math.abs(c.bpm - bpm) <= 0.5, bpm + ' → ' + c.bpm);
    const f = fit(c.beats, s.beats, 0.02, false);
    assert.ok(f.share >= 0.97 && Math.abs(f.bias) < 0.008, bpm + ': on-beat ' + f.share + ' bias ' + f.bias);
    assert.ok(!c.free && c.conf >= 0.8 && c.meter === 4, bpm + ': conf ' + c.conf);
    assert.ok(fit(downs(c), s.down, 0.03, false).share >= 0.9, bpm + ': downbeats');
    assert.ok(c.beats[0] < 60 / bpm + 0.01 && c.dur - c.beats[c.beats.length - 1] < 60 / bpm + 0.01, 'grid covers the whole track');
  }
});

group('very slow and very fast: the pulse is folded to a playable tempo and stays on the grid', () => {
  for (const [bpm, want] of [[66, 132], [190, 95]]) {
    const s = song({ bpm, bars: Math.round(bpm / 240 * 42) }), c = analyse(s).chart;
    assert.ok(Math.abs(c.bpm - want) <= 0.6, bpm + ' → ' + c.bpm);
    assert.ok(fit(c.beats, s.beats, 0.02, true).share >= 0.97);
  }
});

group('44.1 kHz and 48 kHz, stereo: same answer as 22 kHz mono', () => {
  for (const sr of [44100, 48000]) {
    const s = song({ bpm: 128, bars: 16, sr }), c = analyse({ pcm: [s.pcm, s.pcm.map((v) => v * 0.6)], sr }).chart;
    assert.ok(Math.abs(c.bpm - 128) <= 0.5); assert.ok(fit(c.beats, s.beats, 0.02, false).share >= 0.97, sr + ' Hz');
  }
});

group('waltz: three in a bar', () => {
  const s = song({ bpm: 96, bars: 32, meter: 3 }), c = analyse(s).chart;
  assert.strictEqual(c.meter, 3); assert.ok(Math.abs(c.bpm - 96) <= 0.5);
  assert.ok(fit(downs(c), s.down, 0.03, false).share >= 0.9);
});

group('tempo that drifts, tempo that jumps, swing', () => {
  const a = song({ bpmAt: (t) => 104 + 22 * Math.min(1, t / 50), bars: 24 }), ca = analyse(a).chart;
  assert.ok(fit(ca.beats, a.beats, 0.025, false).share >= 0.9, 'drift');
  const b = song({ bpmAt: (t) => (t < 25 ? 96 : 140), bars: 26 }), cb = analyse(b).chart;
  assert.ok(fit(cb.beats, b.beats, 0.025, false).share >= 0.9, 'jump');
  const s = song({ bpm: 120, bars: 20, swing: 0.16 }), cs = analyse(s).chart;
  assert.ok(Math.abs(cs.bpm - 120) <= 0.5 && fit(cs.beats, s.beats, 0.02, false).share >= 0.97, 'swing');
});

group('bare clicks: no bias', () => {
  const sr = 22050, b = new Float32Array(sr * 30), beats = [];
  for (let t = 0.513; t < 29; t += 0.5) { beats.push(t); add(b, sr, t, 0.004, (x) => 0.9 * Math.sin(TAU * 1800 * x) * Math.exp(-x * 900)); }
  const c = analyse({ pcm: b, sr }).chart, f = fit(c.beats, beats, 0.015, false);
  assert.ok(Math.abs(c.bpm - 120) <= 0.5 && f.share >= 0.99 && Math.abs(f.bias) < 0.008, 'bias ' + f.bias);
});

group('no pulse → free chart, still playable: noise, drone, silence, one tone, clips too short to analyse', () => {
  const sr = 22050, R = rng(7), make = (sec, fn) => { const b = new Float32Array(Math.round(sr * sec)); if (fn) fn(b); return { pcm: b, sr }; };
  const cases = {
    noise: make(30, (b) => { for (let i = 0; i < b.length; i++) b[i] = (R() * 2 - 1) * 0.3 * (0.6 + 0.4 * Math.sin(i / sr * 0.9)); }),
    drone: make(30, (b) => { for (let k = 0; k < 4; k++) for (const f of CH[k].slice(0, 3)) tone(b, sr, k * 7.5, f, 7.5, 0.12, 4, 1.5); }),
    silence: make(25),
    tone: make(25, (b) => { for (let i = 0; i < b.length; i++) b[i] = 0.4 * Math.sin(TAU * 440 * i / sr); }),
    clip: make(2.5, (b) => kick(b, sr, 0.5)),
    crumbs: { pcm: new Float32Array(300), sr: 44100 },
    nothing: { pcm: new Float32Array(0), sr: 44100 },
  };
  for (const k in cases) {
    const c = analyse(cases[k]).chart;
    assert.strictEqual(C.validate(c), null, k); assert.ok(c.free && c.conf < A.FREE_BELOW, k + ' conf ' + c.conf);
    assert.ok(c.bpm >= 55 && c.bpm <= 100, k + ' bpm ' + c.bpm);
    if (k === 'silence' || k === 'tone' || k === 'clip') assert.ok(Math.abs(c.bpm - 72) < 1.5, k + ' calm grid, got ' + c.bpm);
    if (k === 'silence') { assert.ok(c.energy.every((v) => v === 0)); assert.strictEqual(c.events.length, 0); }
  }
});

group('rubato: beats follow the notes', () => {
  const sr = 22050, R = rng(3), b = new Float32Array(sr * 40), on = [], sc = [220, 246.94, 261.63, 293.66, 329.63, 392, 440];
  for (let t = 0.4; t < 38; t += 0.35 + R() * 0.8) { on.push(t); tone(b, sr, t, sc[(R() * 7) | 0] * (R() < 0.3 ? 2 : 1), 0.9, 0.25, 5, 0.004); }
  const c = analyse({ pcm: b, sr }).chart;
  assert.ok(c.free, 'free'); assert.ok(fit(c.beats, on, 0.04, false).share >= 0.5, 'beats on notes');
  let hit = 0; for (const t of on) if (c.events.some((e) => Math.abs(e.t - t) < 0.03)) hit++;
  assert.ok(hit / on.length >= 0.9, 'every note is an event: ' + hit + '/' + on.length);
});

group('structure: sections on the bar lines where the arrangement changes; events on the drums', () => {
  const s = song({ bpm: 124, bars: 56, plan: (bar) => (bar < 8 ? { drums: false, bass: false, amp: 0.5 } : bar < 24 ? {} : bar < 32 ? { drums: false, hats: false, amp: 0.6 } : bar < 48 ? {} : { drums: false, amp: 0.5 }) });
  const c = analyse(s).chart;
  assert.strictEqual(C.validate(c), null);
  for (const bar of [8, 24, 32, 48]) assert.ok(c.sections.some((x) => Math.abs(x.t0 - s.down[bar]) < 0.6), 'boundary at bar ' + bar);
  const at = (t) => c.sections[C.sectionAt(c, t)];
  assert.strictEqual(at(s.down[4]).kind, 'calm'); assert.strictEqual(at(s.down[16]).kind, 'peak'); assert.strictEqual(at(s.down[40]).kind, 'peak');
  assert.ok(at(s.down[28]).kind === 'break' || at(s.down[28]).kind === 'calm'); assert.ok(at(s.down[16]).level > at(s.down[28]).level + 0.25);
  for (const g of c.songs) assert.ok(g.t0 === 0 || downs(c).some((t) => Math.abs(t - g.t0) < 0.02), 'movements start on bar lines');
  // kicks are on beats 1 and 3 of the full bars → low-band events; hats on every eighth → high-band events
  let kicks = 0, found = 0, hats = 0, foundH = 0;
  for (let bar = 8; bar < 24; bar++) for (let k = 0; k < 4; k++) {
    const t = s.beats[bar * 4 + k];
    if (k % 2 === 0) { kicks++; if (c.events.some((e) => e.band === 0 && Math.abs(e.t - t) < 0.03)) found++; }
    hats++; if (c.events.some((e) => e.band === 2 && Math.abs(e.t - t) < 0.03)) foundH++;
  }
  assert.ok(found / kicks >= 0.9, 'kicks ' + found + '/' + kicks); assert.ok(foundH / hats >= 0.8, 'hats ' + foundH + '/' + hats);
  const i0 = C.at(c, s.down[4], {}).i, i1 = C.at(c, s.down[16], {}).i;
  assert.ok(c.energy[i1] > c.energy[i0] + 0.2 && c.lo[i1] > c.lo[i0] + 0.2, 'levels follow the arrangement');
});

group('same samples → same chart, however the work is sliced; and fast enough', () => {
  const s = song({ bpm: 133, bars: 30, sr: 44100 });
  const t0 = performance.now(), a = plain(C.fromAnalysis(s.pcm, s.sr, { id: 'x' })), ms = performance.now() - t0;
  let tick = 0; const j = A.job(s.pcm, s.sr, { id: 'x', clock: () => (tick += 0.9) }); let steps = 0, last = 0;
  for (;;) { const p = j.step(4); steps++; assert.ok(p >= last, 'progress never goes back'); last = p; if (p >= 1) break; }
  assert.ok(steps > 50, 'really sliced: ' + steps); assert.strictEqual(plain(j.chart), a);
  assert.ok(ms < 4000 * (process.env.WB_SLOW ? 3 : 1), Math.round(s.pcm.length / s.sr) + ' s of audio took ' + Math.round(ms) + ' ms');
});

// ------------------------------------------------------------------ [play 7b] the hard set's fast core (tests/pieces.cjs, tools/hardset.mjs for all)
const PC = require('./pieces.cjs');
const job7 = (x) => { const j = A.job(x.ch, x.sr, { id: x.name, repeat: true }); while (j.step(64) < 1); return j; };
group('hard set (fast core): metric pieces on the beat with their metre, a pad is free, L = −R heard, reasons for silence and short', () => {
  for (const n of PC.FAST) {
    const x = PC.make(n, { sr: 22050 }), j = job7(x), c = j.chart;
    assert.strictEqual(C.validate(c), null, n + ' ' + C.validate(c));
    assert.strictEqual(c.av, A.VERSION, n + ' av');
    if (x.expect !== 'chart') { assert.strictEqual(j.reason, x.expect, n + ' reason ' + j.reason); continue; }
    const T = c.pass ? Object.assign({}, x.truth, { beats: [].concat(...[0, 1, 2].map((k) => x.truth.beats.map((t) => t + k * c.pass.len))), music: [[0, c.dur]] }) : x.truth;
    if (x.cls === 'free') { assert.ok(c.free && c.conf <= 0.4, n + ' free conf ' + c.conf); continue; }
    const f = PC.fbest(c.beats, T);
    assert.ok(f.x1 >= (x.cls === 'change' ? 0.85 : 0.92), n + ' F ' + f.x1.toFixed(2));
    assert.strictEqual(c.meter, x.truth.meter, n + ' metre'); assert.ok(!c.free && c.conf >= 0.5, n + ' conf ' + c.conf);
    for (const g of c.songs) assert.ok(g.t1 - g.t0 >= 12, n + ' movement ' + (g.t1 - g.t0).toFixed(1) + ' s');
  }
});
group('a 20–45 s piece is heard three times: one pass per movement, seams on bar lines', () => {
  const x = PC.make('len-20s', { sr: 22050 }), c = job7(x).chart;
  assert.ok(c.pass && c.pass.n === 3 && Math.abs(c.dur - 3 * x.dur) < 0.05, 'three passes, dur ' + c.dur);
  for (let k = 1; k < 3; k++) assert.ok(Math.abs(c.songs[k].t0 - k * c.pass.len) < 2.1, 'movement ' + k + ' at the seam');
  const d = []; for (let i = c.bar0; i < c.beats.length; i += c.meter) d.push(c.beats[i]);
  for (const g of c.songs.slice(1)) assert.ok(d.some((t) => Math.abs(t - g.t0) < 1e-4), 'on a bar line');
});

// ------------------------------------------------------------------ [play 7b] WB.library in Node: decode stubbed, a fake IndexedDB
function wav(ch, sr) { const n = ch[0].length, k = ch.length, buf = new ArrayBuffer(44 + n * 2 * k), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2 * k, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2 * k, true); v.setUint16(32, 2 * k, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2 * k, true);
  for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) v.setInt16(44 + (i * k + q) * 2, Math.max(-1, Math.min(1, ch[q][i])) * 32767, true);
  return buf; }
function unwav(buf) { const v = new DataView(buf); if (buf.byteLength < 44 || v.getUint32(0) !== 0x52494646) throw new Error('not audio'); const k = v.getUint16(22, true), sr = v.getUint32(24, true), n = v.getUint32(40, true) / 2 / k, ch = [];
  for (let q = 0; q < k; q++) { const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = v.getInt16(44 + (i * k + q) * 2, true) / 32767; ch.push(c); }
  return { sampleRate: sr, length: n, duration: n / sr, numberOfChannels: k, getChannelData: (q) => ch[q] }; }
function fakeIDB(state) {
  const stores = { charts: new Map(), audio: new Map() };
  return { stores, open() { const req = {}; setTimeout(() => { req.result = { objectStoreNames: { contains: () => true }, createObjectStore() {}, transaction(name) {
    const t = {}, done = (r, val) => setTimeout(() => { if (r) { r.result = val; if (r.onsuccess) r.onsuccess(); } if (t.oncomplete) t.oncomplete(); });
    t.objectStore = () => ({ put(v) { const r = {}; if (name === 'audio' && state.full) { setTimeout(() => { t.error = new Error('QuotaExceededError'); if (t.onabort) t.onabort(); }); return r; } stores[name].set(v.id, v); done(r, v.id); return r; },
      get(id) { const r = {}; done(r, stores[name].get(id)); return r; }, getAll() { const r = {}; done(r, [...stores[name].values()]); return r; }, delete(id) { const r = {}; stores[name].delete(id); done(r); return r; } });
    return t; } }; req.onsuccess(); }); return req; } };
}
async function libraryGroup() {
  const state = { full: false, decodes: 0 }, idb = fakeIDB(state);
  globalThis.indexedDB = idb; globalThis.document = { hidden: true, querySelector: () => null };
  const mem = {}; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } } });
  WB.audio = { init() {}, context: () => ({ sampleRate: 22050, decodeAudioData: (b, ok, bad) => { state.decodes++; try { const x = unwav(b); setTimeout(() => ok(x)); } catch (e) { setTimeout(() => bad(e)); } },
    createBuffer: (k, n, sr) => { const ch = Array.from({ length: k }, () => new Float32Array(n)); return { numberOfChannels: k, length: n, sampleRate: sr, duration: n / sr, getChannelData: (q) => ch[q] }; } }) };
  require('../src/audio/library.js');
  const L = WB.library, file = (name, buf) => new File([buf], name, { type: 'audio/wav' });
  const piece = (n, sr = 22050) => { const x = PC.make(n, { sr }); return file(n + '.wav', wav(x.ch, sr)); };
  const codes = {};
  // several files queue; each resolves to an entry or a code (never throws)
  const jobs = [L.add(piece('steady-96')), L.add(piece('silence')), L.add(piece('len-15s')), L.add(file('junk.mp3', new Uint8Array(4000).fill(7).buffer)),
    L.add({ name: 'huge.wav', size: 600 * 1024 * 1024, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })];
  const cancelled = L.add(piece('swing-120')); cancelled.cancel();
  assert.ok(L.jobs().length >= 5 && jobs[1].stage === 'queued', 'queued: ' + L.jobs().length);
  const res = await Promise.all(jobs.concat([cancelled]).map((j) => j.done));
  for (const r of res) if (r && r.error) codes[r.error] = 1;
  const e0 = res[0]; assert.ok(e0 && e0.id && e0.chart && !e0.error, 'entry for steady-96');
  assert.ok(e0.info && Math.abs(e0.info.bpm - 96) < 1 && e0.info.sure === 'sure' && e0.info.sections.length >= 3 && e0.info.peak.t1 > e0.info.peak.t0 && e0.curve.length <= 256, 'entry.info ' + JSON.stringify(e0.info && { bpm: e0.info.bpm, sure: e0.info.sure }));
  // the same bytes twice: the same entry, no second analysis
  const d0 = state.decodes, again = await L.add(piece('steady-96')).done;
  assert.strictEqual(again.id, e0.id); assert.strictEqual(state.decodes, d0, 'no second decode');
  // a free piece is not refused: it says so
  const padE = await L.add(piece('pad-swells')).done; assert.ok(padE.info && padE.info.sure === 'free', 'pad: free');
  // over 12 min: the entry from the first 12 minutes, entry.cut
  const longE = await L.add(piece('len-13min', 8000)).done; assert.ok(longE.cut && longE.cut.kept === 720 && longE.cut.dur > 760 && longE.warn === 'long', 'long: ' + JSON.stringify(longE.cut)); codes.long = 1;
  // IndexedDB full: the entry still plays this session, kept = false
  state.full = true; const q = await L.add(piece('waltz-140')).done; state.full = false;
  assert.ok(q && !q.error && q.kept === false && q.warn === 'quota', 'quota'); codes.quota = 1;
  // remove frees chart and bytes; usage counts
  const u0 = await L.usage(); assert.ok(u0.bytes > 0 && u0.files >= 4, 'usage ' + JSON.stringify(u0));
  await L.remove(e0.id); const u1 = await L.usage();
  assert.ok(!idb.stores.audio.has(e0.id) && !idb.stores.charts.has(e0.id) && u1.bytes < u0.bytes && !L.find(e0.id), 'removed');
  for (const c of ['decode', 'short', 'long', 'silent', 'quota', 'cancelled', 'big']) assert.ok(codes[c], 'code ' + c + ' reached: ' + Object.keys(codes));
  // legacy then(): rejects with the code
  const err = await L.add(piece('silence')).then(() => null, (e) => e.code); assert.strictEqual(err, 'silent');
  groups++;
}
libraryGroup().then(() => console.log('analyse: ' + groups + ' groups ok'), (e) => { console.error('library: ' + e.message); console.error(e.stack); process.exit(1); });
