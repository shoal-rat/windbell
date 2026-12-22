/* [play 7b] The hard set: test music synthesised in code WITH ITS TRUTH (beats, downbeats, tempo curve, onsets, section
   boundaries, key). Deterministic, no file on disk, no song but our own little band. Nothing here plays a sound.
     const P = require('./pieces.cjs');
     P.names()                          → every piece name (P.FAST = the fast core used by tests/analyse.test.cjs)
     const x = P.make('steady-128', {sr: 44100});
     x = {name, sr, ch: [Float32Array…] (1 or 2 channels), dur, cls, expect, truth}
   cls: 'metric' (one steady pulse) · 'change' (tempo moves) · 'free' (no pulse to find) · 'reason' (must end in a reason code)
   expect: 'chart' | 'short' | 'long' | 'silent'
   truth = {bpm, alt: [bpm also right (octave)], meter, beats [s], downs [s], tempo [{t, bpm}], onsets [s], bounds [s] (section
            starts after 0), key {tonic, minor}, free (bool), music [[t0, t1]] (where there is music to beat-track)} */
'use strict';
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ tiny deterministic synth (table oscillators)
const TBL = 4096, SIN = new Float32Array(TBL + 1); for (let i = 0; i <= TBL; i++) SIN[i] = Math.sin(TAU * i / TBL);
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** Add a tone: harmonics 1..harm at 1/h, attack att, linear release rel at the end, optional vibrato (Hz, cents), decay k (exp). */
function tone(buf, sr, t0, f, len, amp, o = {}) {
  const harm = o.harm || 3, att = o.att || 0.008, rel = o.rel || 0.03, dec = o.dec || 0, vib = o.vib || 0, vc = o.vc || 0, glide = o.glide || 0, f0 = o.from || f;
  const a = Math.round(t0 * sr), n = Math.round(len * sr), ph = new Float64Array(harm);
  const norm = 1 / (1 + (harm > 1 ? 0.5 : 0) + (harm > 2 ? 0.33 : 0));
  for (let i = 0; i < n; i++) {
    const j = a + i; if (j >= buf.length) break;
    const x = i / sr;
    let fr = glide > 0 && x < glide ? f0 * Math.pow(f / f0, x / glide) : f;
    if (vib) fr *= Math.pow(2, vc / 1200 * Math.sin(TAU * vib * x) * Math.min(1, x / 0.35));
    let v = 0;
    for (let h = 0; h < harm; h++) { ph[h] += fr * (h + 1) / sr; ph[h] -= Math.floor(ph[h]); if (fr * (h + 1) < 0.45 * sr) v += SIN[(ph[h] * TBL) | 0] / (h + 1); }
    let e = Math.min(1, x / att) * Math.min(1, (len - x) / rel);
    if (dec) e *= Math.exp(-x * dec);
    if (j >= 0) buf[j] += amp * norm * v * e;
  }
}
const cache = new Map();
/** Percussion one-shots rendered once per sample rate. */
function shot(kind, sr) {
  const key = kind + sr; if (cache.has(key)) return cache.get(key);
  const R = rng(kind.length * 977 + 3), len = { kick: 0.28, snare: 0.2, hat: 0.06, clap: 0.15, rim: 0.05 }[kind], n = Math.round(len * sr), b = new Float32Array(n);
  let p = 0, q = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const x = i / sr, nz = R() * 2 - 1;
    if (kind === 'kick') { ph += (48 + 90 * Math.exp(-x * 35)) / sr; b[i] = Math.sin(TAU * ph) * Math.exp(-x * 13) * Math.min(1, x / 0.002); }
    else if (kind === 'snare') { ph += 185 / sr; b[i] = (0.75 * nz + 0.35 * Math.sin(TAU * ph)) * Math.exp(-x * 20) * Math.min(1, x / 0.001); }
    else if (kind === 'hat') { const v = nz - p; p = nz; const w = v - q; q = v; b[i] = 0.7 * w * Math.exp(-x * 80); }
    else if (kind === 'clap') { b[i] = nz * Math.exp(-x * 30) * (x < 0.02 ? 0.6 + 0.4 * Math.sin(TAU * 150 * x) : 1); }
    else { ph += 1700 / sr; b[i] = Math.sin(TAU * ph) * Math.exp(-x * 120); }
  }
  cache.set(key, b); return b;
}
function hit(buf, sr, kind, t, amp) { const s = shot(kind, sr), a = Math.round(t * sr); for (let i = 0; i < s.length; i++) { const j = a + i; if (j >= 0 && j < buf.length) buf[j] += amp * s[i]; } }

// ------------------------------------------------------------------ keys and chords
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
/** midi of scale degree d (0-based, may exceed 6) in key {tonic, minor} from octave base midi. */
function deg(key, d, base) { const sc = key.minor ? MIN : MAJ, o = Math.floor(d / 7), k = ((d % 7) + 7) % 7; return base + key.tonic + sc[k] + 12 * o; }
const PROG = { maj: [0, 5, 3, 4], min: [0, 5, 2, 6] }; // I vi IV V · i VI III VII
const chordOf = (key, bar) => (key.minor ? PROG.min : PROG.maj)[bar % 4];

// ------------------------------------------------------------------ grooves: what sounds in one beat (k = beat in bar)
/* each returns [[inst, frac (of the beat), amp]]; inst: kick snare hat clap rim bass chord lead */
const GROOVE = {
  rock: (k, m) => [['kick', 0, k % 2 === 0 ? 0.9 : 0], ['snare', 0, k % 2 ? 0.55 : 0], ['hat', 0, 0.22], ['hat', 0.5, 0.15], ['bass', 0, k === 0 || k === 2 ? 0.3 : 0], ['lead', 0, 0.16]],
  waltz: (k) => [['kick', 0, k === 0 ? 0.85 : 0], ['bass', 0, k === 0 ? 0.32 : 0], ['chord', 0, k > 0 ? 0.12 : 0], ['hat', 0, 0.14], ['lead', 0, k !== 1 ? 0.15 : 0]],
  six8: (k) => [['kick', 0, k === 0 ? 0.9 : 0], ['snare', 0, k === 1 ? 0.5 : 0], ['hat', 0, 0.2], ['hat', 1 / 3, 0.12], ['hat', 2 / 3, 0.14], ['bass', 0, k === 0 ? 0.3 : 0], ['lead', 0, 0.15], ['lead', 2 / 3, 0.1]],
  swing: (k) => [['kick', 0, k % 2 === 0 ? 0.8 : 0], ['snare', 0, k % 2 ? 0.45 : 0], ['hat', 0, 0.2], ['hat', 2 / 3, 0.16], ['bass', 0, 0.25], ['lead', 2 / 3, k % 2 ? 0.14 : 0], ['lead', 0, k % 2 ? 0 : 0.14]],
  synco: (k) => [['kick', 0.5, k === 0 ? 0.85 : 0], ['kick', 0.75, k === 2 ? 0.8 : 0], ['snare', 0, k % 2 ? 0.5 : 0], ['hat', 0, 0.1], ['hat', 0.5, 0.24], ['bass', 0.5, k === 0 || k === 2 ? 0.3 : 0], ['lead', 0.5, k === 1 || k === 3 ? 0.16 : 0], ['lead', 0.75, k === 0 ? 0.13 : 0]],
  trap: (k) => [['kick', 0, k === 0 ? 0.95 : 0], ['kick', 0.75, k === 1 ? 0.7 : 0], ['snare', 0, k === 2 ? 0.6 : 0], ['clap', 0, k === 2 ? 0.25 : 0], ['hat', 0, 0.2], ['hat', 0.5, 0.15], ['bass', 0, k === 0 ? 0.35 : 0], ['lead', 0, k === 0 || k === 3 ? 0.13 : 0]],
};
const MELODY = [0, 2, 4, 2, 5, 4, 2, 1, 0, 4, 7, 5, 4, 2, 3, 1];

/** A metric piece. o = {name, sr, bpm | bpmAt(beatIndex, t), meter, groove, sections [{bars, on: {kick…lead: amp scale}, kind}], key, lead (s before beat 1),
    hold: {atBeat, secs} (fermata), seed} → {ch:[buf], truth} */
function metric(o) {
  const sr = o.sr, meter = o.meter || 4, key = o.key || { tonic: 9, minor: true }, R = rng(o.seed || 7), gr = GROOVE[o.groove || 'rock'];
  const secs = o.sections || [{ bars: o.bars || 32 }];
  const bars = secs.reduce((a, s) => a + s.bars, 0), nb = bars * meter;
  const beats = []; let t = o.lead === undefined ? 0.4 : o.lead;
  for (let i = 0; i <= nb; i++) {
    beats.push(t);
    let d = 60 / (o.bpmAt ? o.bpmAt(i, t) : o.bpm);
    if (o.hold && i === o.hold.atBeat) d += o.hold.secs;
    t += d;
  }
  const end = beats[nb] + (o.tail === undefined ? 1.5 : o.tail);
  const buf = new Float32Array(Math.ceil(end * sr)), onsets = [], downs = [], bounds = [];
  const on = (kind, tt, a) => { if (a > 0.04) onsets.push(tt); };
  let bar = 0, bi = 0;
  for (const S of secs) {
    if (bar > 0) bounds.push(beats[bar * meter]);
    const sc = Object.assign({ kick: 1, snare: 1, hat: 1, clap: 1, rim: 1, bass: 1, chord: 1, lead: 1, pad: 1 }, S.on || {});
    for (let b = 0; b < S.bars; b++, bar++) {
      const b0 = bar * meter, cd = chordOf(key, bar);
      downs.push(beats[b0]);
      const barLen = beats[b0 + meter] - beats[b0];
      if (sc.pad) for (let n = 0; n < 3; n++) tone(buf, sr, beats[b0], mtof(deg(key, cd + 2 * n, 48)), barLen, 0.05 * sc.pad, { harm: 4, att: 0.08, rel: 0.1 });
      for (let k = 0; k < meter; k++) {
        const bt = beats[b0 + k], len = beats[b0 + k + 1] - bt;
        if (o.hold && b0 + k === o.hold.atBeat) { tone(buf, sr, bt, mtof(deg(key, cd, 48)), len, 0.18, { harm: 4, att: 0.01, rel: 0.6 }); on('chord', bt, 1); continue; }
        for (const [inst, fr, amp0] of gr(k, meter)) {
          const a = amp0 * (sc[inst] === undefined ? 1 : sc[inst]) * (S.amp || 1); if (a <= 0) continue;
          const tt = bt + fr * len;
          if (inst === 'bass') tone(buf, sr, tt, mtof(deg(key, cd, 36)), len * 0.85, a, { harm: 3, att: 0.006, dec: 2 });
          else if (inst === 'chord') for (let n = 0; n < 3; n++) tone(buf, sr, tt, mtof(deg(key, cd + 2 * n, 60)), len * 0.5, a * 0.6, { harm: 3, att: 0.004, dec: 6 });
          else if (inst === 'lead') { const m = MELODY[(bi++) % 16]; tone(buf, sr, tt, mtof(deg(key, cd + m, 72)), len * 0.45, a, { harm: 3, att: 0.004, dec: 5 }); }
          else hit(buf, sr, inst, tt, a * (inst === 'hat' ? 0.85 + 0.3 * R() : 1));
          on(inst, tt, a);
        }
      }
    }
  }
  const tempo = []; for (let i = 0; i < nb; i++) tempo.push({ t: beats[i], bpm: 60 / (beats[i + 1] - beats[i]) });
  return { ch: [buf], dur: end, truth: { bpm: o.bpm || 60 / (beats[1] - beats[0]), alt: o.alt || [], meter, beats: beats.slice(0, nb), downs, tempo, onsets: merge(onsets), bounds, key, free: false, music: [[beats[0], beats[nb]]] } };
}
function merge(a) { a.sort((x, y) => x - y); const o = []; for (const t of a) if (!o.length || t - o[o.length - 1] > 0.03) o.push(t); return o; }

/** A free line: notes whose lengths follow a written rhythm at a wandering tempo (no percussion). */
function freeLine(o) {
  const sr = o.sr, key = o.key, dur = o.dur, buf = new Float32Array(Math.ceil(dur * sr)), R = rng(o.seed || 5);
  const beats = [], onsets = []; let t = 0.5, i = 0, beat = 0;
  const RH = [1, 0.5, 0.5, 1, 1, 2, 0.5, 0.5, 1, 1.5, 0.5, 2];
  const P = 60 / (o.bpm || 72);
  while (t < dur - 3) {
    const wob = 1 + (o.wander || 0.15) * Math.sin(TAU * t / 11.3) * (0.7 + 0.3 * Math.sin(TAU * t / 4.1));
    const l = RH[i % RH.length] * P * wob, m = deg(key, MELODY[i % 16] + (i % 32 > 15 ? 2 : 0), o.base || 72);
    if (o.voice) tone(buf, sr, t, mtof(m), l * 1.05, 0.22, { harm: 5, att: 0.12, rel: 0.12, vib: 5.5, vc: 35, glide: 0.08, from: mtof(m) * (R() < 0.5 ? 0.94 : 1.06) });
    else tone(buf, sr, t, mtof(m), l * 0.95, 0.2, { harm: 2, att: 0.05, rel: 0.08, vib: 5, vc: 12 });
    onsets.push(t);
    const rl = RH[i % RH.length];
    for (let k = Math.ceil(beat - 1e-9); k < beat + rl - 1e-9; k++) beats.push(t + (k - beat) * P * wob);
    beat += rl; t += l; i++;
  }
  if (o.drone) { tone(buf, sr, 0.2, mtof(key.tonic + 48), dur - 0.5, 0.14, { harm: 6, att: 1.5, rel: 1.5 }); tone(buf, sr, 0.2, mtof(key.tonic + 55), dur - 0.5, 0.08, { harm: 5, att: 2, rel: 1.5 }); }
  return { ch: [buf], dur, truth: { bpm: o.bpm || 72, alt: [], meter: 4, beats: merge(beats), downs: [], tempo: [], onsets: merge(onsets), bounds: [], key, free: true, music: [[0.5, t]] } };
}
/** Slow swells of a pad: chords change every `every` s with sin² swells, no onsets. */
function pad(o) {
  const sr = o.sr, dur = o.dur, key = o.key, buf = new Float32Array(Math.ceil(dur * sr)), every = o.every || 8, swells = [];
  for (let c = 0, t = 0; t < dur - 1; c++, t += every) {
    const cd = chordOf(key, c), len = Math.min(every + 3, dur - t);
    for (let n = 0; n < 4; n++) tone(buf, sr, t, mtof(deg(key, cd + 2 * n, 48)), len, 0.07, { harm: 4, att: every * 0.45, rel: every * 0.5 });
    swells.push(t + every * 0.5);
  }
  return { ch: [buf], dur, truth: { bpm: 0, alt: [], meter: 4, beats: [], downs: [], tempo: [], onsets: [], bounds: [], key, free: true, swells, music: [] } };
}
function noise(o) { const R = rng(99), b = new Float32Array(Math.ceil(o.dur * o.sr)); for (let i = 0; i < b.length; i++) b[i] = 0.2 * (R() * 2 - 1); return { ch: [b], dur: o.dur, truth: { bpm: 0, alt: [], meter: 4, beats: [], downs: [], tempo: [], onsets: [], bounds: [], key: null, free: true, music: [] } }; }
function sweep(o) { const sr = o.sr, b = new Float32Array(Math.ceil(o.dur * sr)); let ph = 0; for (let i = 0; i < b.length; i++) { const x = i / b.length, f = 40 * Math.pow(12000 / 40, x); ph += f / sr; ph -= Math.floor(ph); b[i] = 0.3 * SIN[(ph * TBL) | 0] * Math.min(1, i / sr / 0.5); } return { ch: [b], dur: o.dur, truth: { bpm: 0, alt: [], meter: 4, beats: [], downs: [], tempo: [], onsets: [], bounds: [], key: null, free: true, music: [] } }; }

// ------------------------------------------------------------------ post: what happens to a master
function post(x, f, sr) {
  const b = x.ch[0];
  if (f.silence) { const [a, c] = f.silence; b.fill(0, Math.round(a * sr), Math.min(b.length, Math.round(c * sr))); x.truth.onsets = x.truth.onsets.filter((t) => t < a || t >= c); x.truth.music = [[x.truth.music[0][0], a], [c, x.truth.music[0][1]]]; x.truth.bounds = merge(x.truth.bounds.concat([a, c])); }
  if (f.fadeIn) for (let i = 0, n = Math.round(f.fadeIn * sr); i < n && i < b.length; i++) b[i] *= i / n;
  if (f.fadeOut) for (let i = 0, n = Math.round(f.fadeOut * sr), s = b.length - n; i < n; i++) if (s + i >= 0) b[s + i] *= 1 - i / n;
  if (f.gainDb !== undefined) { let pk = 0; for (let i = 0; i < b.length; i++) pk = Math.max(pk, Math.abs(b[i])); const g = Math.pow(10, f.gainDb / 20) / (pk || 1); for (let i = 0; i < b.length; i++) b[i] *= g; }
  if (f.clip) { for (let i = 0; i < b.length; i++) { const v = b[i] * f.clip; b[i] = v > 1 ? 1 : v < -1 ? -1 : v; } }
  if (f.hum || f.dc) { for (let i = 0; i < b.length; i++) b[i] += (f.hum || 0) * (Math.sin(TAU * 50 * i / sr) + 0.3 * Math.sin(TAU * 150 * i / sr)) + (f.dc || 0); }
  if (f.lr) x.ch = [b, Float32Array.from(b, (v) => -v)];
  if (f.stereo) x.ch = [b, Float32Array.from(b)];
  return x;
}

// ------------------------------------------------------------------ the set
const K = { a: { tonic: 9, minor: true }, C: { tonic: 0, minor: false }, G: { tonic: 7, minor: false }, d: { tonic: 2, minor: true }, E: { tonic: 4, minor: false }, f: { tonic: 5, minor: true }, Bb: { tonic: 10, minor: false } };
/** sections: an intro, a build, a peak, a break, a peak — a shape with boundaries to find. */
function form(n) { const q = Math.max(4, Math.round(n / 8)); return [{ bars: q, on: { kick: 0, snare: 0, bass: 0.7, lead: 0 }, amp: 0.7 }, { bars: 2 * q, on: { lead: 0.8 } }, { bars: 2 * q, amp: 1.25, on: { chord: 1 } }, { bars: q, on: { kick: 0, snare: 0, hat: 0, bass: 0, lead: 0.6 }, amp: 0.6 }, { bars: Math.max(4, n - 6 * q), amp: 1.3 }]; }
const SET = {
  'steady-60': (sr) => metric({ sr, bpm: 60, groove: 'rock', key: K.a, sections: form(20) }),
  'steady-96': (sr) => metric({ sr, bpm: 96, groove: 'rock', key: K.C, sections: form(28) }),
  'steady-128': (sr) => metric({ sr, bpm: 128, groove: 'rock', key: K.G, sections: form(40) }),
  'steady-174': (sr) => metric({ sr, bpm: 174, groove: 'rock', key: K.d, sections: form(56), alt: [87] }),
  'waltz-140': (sr) => metric({ sr, bpm: 140, meter: 3, groove: 'waltz', key: K.E, sections: form(48) }),
  'six8-88': (sr) => metric({ sr, bpm: 88, meter: 2, groove: 'six8', key: K.f, sections: form(40), alt: [] }),
  'swing-120': (sr) => metric({ sr, bpm: 120, groove: 'swing', key: K.Bb, sections: form(32) }),
  'synco-110': (sr) => metric({ sr, bpm: 110, groove: 'synco', key: K.a, sections: form(32) }),
  'trap-140': (sr) => metric({ sr, bpm: 140, groove: 'trap', key: K.f, sections: form(40), alt: [70] }),
  'step-100-130': (sr) => metric({ sr, bpmAt: (i) => (i < 64 ? 100 : 130), bpm: 100, groove: 'rock', key: K.C, sections: [{ bars: 16 }, { bars: 16, amp: 1.2 }] }),
  'accel-90-126': (sr) => metric({ sr, bpmAt: (i) => 90 + 36 * Math.min(1, Math.max(0, (i - 16) / 128)), bpm: 90, groove: 'rock', key: K.G, sections: [{ bars: 4 }, { bars: 32, amp: 1.15 }, { bars: 4, amp: 1.25 }] }),
  'rit-fermata': (sr) => metric({ sr, bpmAt: (i) => (i < 64 ? 100 : i < 80 ? 100 - 30 * (i - 64) / 16 : 100), bpm: 100, hold: { atBeat: 80, secs: 3 }, groove: 'rock', key: K.d, sections: [{ bars: 16 }, { bars: 4, amp: 0.9 }, { bars: 16, amp: 1.2 }] }),
  'rubato-flute': (sr) => freeLine({ sr, dur: 70, key: K.d, bpm: 76, wander: 0.15 }),
  'pad-swells': (sr) => pad({ sr, dur: 64, key: K.Bb, every: 8 }),
  'voice-drone': (sr) => freeLine({ sr, dur: 64, key: K.a, bpm: 54, voice: true, drone: true, base: 60, wander: 0.2 }),
  'gap-8s': (sr) => post(metric({ sr, bpm: 112, groove: 'rock', key: K.E, sections: form(40) }), { silence: [34, 42] }, sr),
  'fades': (sr) => post(metric({ sr, bpm: 104, groove: 'rock', key: K.a, sections: form(48) }), { fadeIn: 12, fadeOut: 20 }, sr),
  'quiet-40db': (sr) => post(metric({ sr, bpm: 118, groove: 'rock', key: K.C, sections: form(32) }), { gainDb: -40 }, sr),
  'clipped': (sr) => post(metric({ sr, bpm: 136, groove: 'rock', key: K.G, sections: form(40) }), { clip: 9 }, sr),
  'l-minus-r': (sr) => post(metric({ sr, bpm: 122, groove: 'rock', key: K.d, sections: form(32) }), { lr: true }, sr),
  'hum-dc': (sr) => post(metric({ sr, bpm: 92, groove: 'rock', key: K.f, sections: form(28) }), { gainDb: -32, hum: 0.03, dc: 0.08 }, sr),
  'noise': (sr) => noise({ sr, dur: 40 }),
  'sweep': (sr) => sweep({ sr, dur: 40 }),
  'silence': (sr) => ({ ch: [new Float32Array(30 * sr)], dur: 30, truth: { free: true, beats: [], onsets: [], bounds: [], music: [] } }),
  'len-20s': (sr) => metric({ sr, bpm: 120, groove: 'rock', key: K.a, bars: 9, lead: 0.4, tail: 2.1 }),
  'len-15s': (sr) => metric({ sr, bpm: 120, groove: 'rock', key: K.a, bars: 6 }),
  'len-12min': (sr) => metric({ sr, bpm: 124, groove: 'rock', key: K.G, sections: [].concat(...Array.from({ length: 8 }, () => form(46))) }),
  'len-13min': (sr) => metric({ sr, bpm: 124, groove: 'rock', key: K.G, sections: [].concat(...Array.from({ length: 9 }, () => form(44))) }),
};
const CLS = { 'step-100-130': 'change', 'accel-90-126': 'change', 'rit-fermata': 'change', 'rubato-flute': 'free', 'pad-swells': 'free', 'voice-drone': 'free', noise: 'free', sweep: 'free', silence: 'reason', 'len-15s': 'reason' };
const EXPECT = { silence: 'silent', 'len-15s': 'short', 'len-13min': 'long' };
/** The fast core (tests/analyse.test.cjs, ≤ 60 s): short pieces at 22.05 kHz that cover every class. */
const FAST = ['steady-96', 'waltz-140', 'swing-120', 'step-100-130', 'pad-swells', 'l-minus-r', 'silence', 'len-15s'];

function make(name, o = {}) {
  const f = SET[name]; if (!f) throw new Error('no piece ' + name);
  const sr = o.sr || 44100, x = f(sr);
  x.name = name; x.sr = sr; x.cls = CLS[name] || 'metric'; x.expect = EXPECT[name] || 'chart';
  x.dur = x.ch[0].length / sr;
  return x;
}
const names = () => Object.keys(SET);

// ------------------------------------------------------------------ scoring against the truth
/** Beat F-measure (± tol): each truth beat matched at most once. Only truth inside music spans counts. */
function fmeasure(est, truth, tol = 0.07, spans) {
  const inS = (t) => !spans || !spans.length || spans.some(([a, b]) => t >= a - tol && t <= b + tol);
  const E = Array.from(est).filter(inS), T = truth.filter(inS);
  if (!T.length) return { f: E.length ? 0 : 1, p: 0, r: 0 };
  let j = 0, hit = 0; const used = new Uint8Array(T.length);
  for (const t of E) { while (j < T.length && T[j] < t - tol) j++; for (let k = j; k < T.length && T[k] <= t + tol; k++) if (!used[k]) { used[k] = 1; hit++; break; } }
  const p = E.length ? hit / E.length : 0, r = hit / T.length;
  return { f: p + r > 0 ? 2 * p * r / (p + r) : 0, p, r };
}
/** Octave-aware F: the best F of the estimate against the truth, the truth's half grid and double grid; says which. */
function fbest(est, tr, tol = 0.07) {
  const B = tr.beats, sp = tr.music;
  const half = []; for (let i = 0; i + 1 < B.length; i++) half.push(B[i], 0.5 * (B[i] + B[i + 1]));
  const dbl0 = B.filter((_, i) => i % 2 === 0), dbl1 = B.filter((_, i) => i % 2 === 1);
  const r = { x1: fmeasure(est, B, tol, sp).f, x2: fmeasure(est, half, tol, sp).f, h0: fmeasure(est, dbl0, tol, sp).f, h1: fmeasure(est, dbl1, tol, sp).f };
  return r;
}
function prf(est, truth, tol = 0.05) { const m = fmeasure(est, truth, tol); return m; }

module.exports = { make, names, FAST, SET, CLS, EXPECT, fmeasure, fbest, prf, merge, metric, tone, hit, rng, K };
