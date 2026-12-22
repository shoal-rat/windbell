#!/usr/bin/env node
/* tools/listen.mjs — the EAR (round 6d, owner audio). Node only, no audio device, deterministic, never plays a sound.
   Renders through the SAME code the game runs: pieces through WB.synth (score → stream), effects through
   src/audio/sfx.js itself on a small offline WebAudio graph of our own (FakeCtx below: oscillator, gain, biquad,
   buffer source, stereo panner, sample-accurate AudioParam automation), then measures what a mixing engineer listens for.
   usage: node tools/listen.mjs <piece id | sfx:<name> | ev:<event> | inst:<name> | pieces | sfx | all> [--json] [--wav <dir>]
     all ends in a ✓ / ✗ table against the targets (TARGETS below). --wav writes 16-bit WAVs (for a human, later).
   API (import): render{Piece,Sfx,Event,Inst}, analyse(L, R, sr, o), TARGETS, FakeCtx, loadWB. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SR = 48000, BS = 128;

// ====================================================================== offline WebAudio (enough for sfx.js)
class Param {
  constructor(ctx, v, lo, hi) { this.ctx = ctx; this.lastV = v; this.lastT = 0; this.ev = []; this.idx = 0; this.tgt = null; this.cur = v; this.buf = new Float32Array(BS); this.inputs = []; this.lo = lo === undefined ? -3.4e38 : lo; this.hi = hi === undefined ? 3.4e38 : hi; this.minValue = this.lo; this.maxValue = this.hi; }
  get value() { return this.cur; }
  set value(v) { if (this.idx >= this.ev.length && !this.tgt) { this.lastV = v; this.cur = v; this.lastT = this.ctx.currentTime; } else this.setValueAtTime(v, this.ctx.currentTime); }
  _ins(e) { let i = this.ev.length; while (i > this.idx && this.ev[i - 1].t > e.t) i--; this.ev.splice(i, 0, e); return this; }
  setValueAtTime(v, t) { return this._ins({ k: 0, v, t }); }
  linearRampToValueAtTime(v, t) { return this._ins({ k: 1, v, t }); }
  exponentialRampToValueAtTime(v, t) { if (!(v > 0 || v < 0)) throw new RangeError('exponentialRamp to 0'); return this._ins({ k: 2, v, t }); }
  setTargetAtTime(v, t, tau) { return this._ins({ k: 3, v, t, tau: Math.max(1e-6, tau) }); }
  setValueCurveAtTime(c, t, d) { const n = c.length; for (let i = 0; i < n; i++) this._ins({ k: i ? 1 : 0, v: c[i], t: t + d * i / Math.max(1, n - 1) }); return this; }
  cancelScheduledValues(t) { this.ev = this.ev.filter((e, i) => i < this.idx || e.t < t); if (this.idx > this.ev.length) this.idx = this.ev.length; return this; }
  cancelAndHoldAtTime(t) { return this.cancelScheduledValues(t); }
  at(x) {
    const ev = this.ev;
    while (this.idx < ev.length && ev[this.idx].t <= x) {
      const e = ev[this.idx++];
      if (e.k === 3) { const v0 = this.tgt ? this.tgt.v + (this.tgt.v0 - this.tgt.v) * Math.exp(-(e.t - this.tgt.t0) / this.tgt.tau) : this.lastV; this.tgt = { t0: e.t, v0, v: e.v, tau: e.tau }; this.lastT = e.t; this.lastV = v0; }
      else { this.lastV = e.v; this.lastT = e.t; this.tgt = null; }
    }
    if (this.idx < ev.length && (ev[this.idx].k === 1 || ev[this.idx].k === 2)) {
      const e = ev[this.idx], u = e.t > this.lastT ? (x - this.lastT) / (e.t - this.lastT) : 1;
      if (e.k === 1) return this.lastV + (e.v - this.lastV) * u;
      return this.lastV * e.v > 0 ? this.lastV * Math.pow(e.v / this.lastV, u) : this.lastV;
    }
    if (this.tgt) return this.tgt.v + (this.tgt.v0 - this.tgt.v) * Math.exp(-(x - this.tgt.t0) / this.tgt.tau);
    return this.lastV;
  }
  fill(t0) {
    const b = this.buf, sr = this.ctx.sampleRate;
    if (this.idx >= this.ev.length && !this.tgt) b.fill(this.lastV);
    else for (let i = 0; i < BS; i++) b[i] = this.at(t0 + i / sr);
    for (const n of this.inputs) { const o = n.out(this.ctx._blk); if (!o.silent) for (let i = 0; i < BS; i++) b[i] += o.L[i]; }
    for (let i = 0; i < BS; i++) b[i] = b[i] < this.lo ? this.lo : b[i] > this.hi ? this.hi : b[i];
    this.cur = b[BS - 1];
    return b;
  }
}
class Node {
  constructor(ctx) { this.ctx = ctx; this.ins = []; this.outs = []; this.blk = -1; this.L = new Float32Array(BS); this.R = new Float32Array(BS); this.stereo = false; this.silent = true; this.channelCount = 2; }
  connect(d) { if (d instanceof Param) d.inputs.push(this); else d.ins.push(this); this.outs.push(d); return d; }
  disconnect() { for (const d of this.outs) { const a = d instanceof Param ? d.inputs : d.ins; const i = a.indexOf(this); if (i >= 0) a.splice(i, 1); } this.outs = []; }
  out(b) { if (this.blk !== b) { this.blk = b; this.process(b); } return this; }
  mixIn(b) { // sum inputs into iL/iR; → {silent, stereo}
    if (!this.iL) { this.iL = new Float32Array(BS); this.iR = new Float32Array(BS); }
    const L = this.iL, R = this.iR; let silent = true, stereo = false; L.fill(0); R.fill(0);
    for (const n of this.ins) {
      const o = n.out(b); if (o.silent) continue; silent = false;
      if (o.stereo) { stereo = true; for (let i = 0; i < BS; i++) { L[i] += o.L[i]; R[i] += o.R[i]; } } else for (let i = 0; i < BS; i++) { L[i] += o.L[i]; R[i] += o.L[i]; }
    }
    this.inSilent = silent; this.inStereo = stereo; return silent;
  }
  process(b) { this.mixIn(b); this.L.set(this.iL); this.R.set(this.iR); this.silent = this.inSilent; this.stereo = this.inStereo; }
}
class Gain extends Node {
  constructor(ctx) { super(ctx); this.gain = new Param(ctx, 1); }
  process(b) { const s = this.mixIn(b), g = this.gain.fill(b * BS / this.ctx.sampleRate); this.silent = s; this.stereo = this.inStereo; if (s) return; for (let i = 0; i < BS; i++) { this.L[i] = this.iL[i] * g[i]; this.R[i] = this.iR[i] * g[i]; } }
}
class Panner extends Node {
  constructor(ctx) { super(ctx); this.pan = new Param(ctx, 0, -1, 1); }
  process(b) {
    const s = this.mixIn(b), p = this.pan.fill(b * BS / this.ctx.sampleRate); this.silent = s; this.stereo = true; if (s) return;
    for (let i = 0; i < BS; i++) {
      const x = p[i], l = this.iL[i], r = this.iR[i];
      if (!this.inStereo) { const a = (x + 1) / 2 * Math.PI / 2; this.L[i] = l * Math.cos(a); this.R[i] = l * Math.sin(a); }
      else if (x <= 0) { const a = (x + 1) * Math.PI / 2; this.L[i] = l + r * Math.cos(a); this.R[i] = r * Math.sin(a); }
      else { const a = x * Math.PI / 2; this.L[i] = l * Math.cos(a); this.R[i] = r + l * Math.sin(a); }
    }
  }
}
function biqCoef(type, f, Q, G, sr) {
  const ny = sr / 2; f = Math.max(1e-3, Math.min(ny * 0.999, f));
  const w0 = 2 * Math.PI * f / sr, cw = Math.cos(w0), sw = Math.sin(w0), A = Math.pow(10, G / 40);
  let b0, b1, b2, a0, a1, a2, al;
  switch (type) {
    case 'lowpass': al = sw / (2 * Math.pow(10, Q / 20)); b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'highpass': al = sw / (2 * Math.pow(10, Q / 20)); b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'bandpass': al = sw / (2 * Math.max(1e-4, Q)); b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'notch': al = sw / (2 * Math.max(1e-4, Q)); b0 = 1; b1 = -2 * cw; b2 = 1; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'allpass': al = sw / (2 * Math.max(1e-4, Q)); b0 = 1 - al; b1 = -2 * cw; b2 = 1 + al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'peaking': al = sw / (2 * Math.max(1e-4, Q)); b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; break;
    case 'lowshelf': { al = sw / 2 * Math.SQRT2; const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) - (A - 1) * cw + s); b1 = 2 * A * ((A - 1) - (A + 1) * cw); b2 = A * ((A + 1) - (A - 1) * cw - s); a0 = (A + 1) + (A - 1) * cw + s; a1 = -2 * ((A - 1) + (A + 1) * cw); a2 = (A + 1) + (A - 1) * cw - s; break; }
    case 'highshelf': { al = sw / 2 * Math.SQRT2; const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * cw + s); b1 = -2 * A * ((A - 1) + (A + 1) * cw); b2 = A * ((A + 1) + (A - 1) * cw - s); a0 = (A + 1) - (A - 1) * cw + s; a1 = 2 * ((A - 1) - (A + 1) * cw); a2 = (A + 1) - (A - 1) * cw - s; break; }
    default: throw new Error('biquad type ' + type);
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
class Biquad extends Node {
  constructor(ctx) { super(ctx); this.type = 'lowpass'; this.frequency = new Param(ctx, 350, 0, ctx.sampleRate / 2); this.Q = new Param(ctx, 1); this.gain = new Param(ctx, 0); this.detune = new Param(ctx, 0); this.z = [0, 0, 0, 0, 0, 0, 0, 0]; this.tail = 0; }
  process(b) {
    const s = this.mixIn(b), t0 = b * BS / this.ctx.sampleRate, F = this.frequency.fill(t0), Q = this.Q.fill(t0), G = this.gain.fill(t0), D = this.detune.fill(t0);
    if (s) { this.tail--; if (this.tail < 0) { this.silent = true; this.z.fill(0); return; } } else this.tail = 40;
    this.silent = false; this.stereo = this.inStereo || this.stereo;
    const z = this.z; let c = null;
    for (let i = 0; i < BS; i++) {
      if ((i & 15) === 0) c = biqCoef(this.type, F[i] * Math.pow(2, D[i] / 1200), Q[i], G[i], this.ctx.sampleRate);
      const xl = this.iL[i], xr = this.iR[i];
      const yl = c[0] * xl + c[1] * z[0] + c[2] * z[1] - c[3] * z[2] - c[4] * z[3]; z[1] = z[0]; z[0] = xl; z[3] = z[2]; z[2] = yl;
      const yr = c[0] * xr + c[1] * z[4] + c[2] * z[5] - c[3] * z[6] - c[4] * z[7]; z[5] = z[4]; z[4] = xr; z[7] = z[6]; z[6] = yr;
      this.L[i] = yl; this.R[i] = yr;
    }
  }
}
class Source extends Node {
  constructor(ctx) { super(ctx); this.t0 = Infinity; this.t1 = Infinity; this.ended = false; this.onended = null; }
  start(t) { this.t0 = Math.max(this.ctx.currentTime, t || 0); this.ctx._live.add(this); }
  stop(t) { this.t1 = Math.max(this.t0 === Infinity ? 0 : this.t0, t === undefined ? this.ctx.currentTime : t); }
  _end() { if (!this.ended) { this.ended = true; this.ctx._live.delete(this); if (this.onended) this.ctx._later.push(this.onended); } }
}
const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
class Osc extends Source {
  constructor(ctx) { super(ctx); this.type = 'sine'; this.frequency = new Param(ctx, 440); this.detune = new Param(ctx, 0); this.ph = 0; this.first = true; }
  process(b) {
    const sr = this.ctx.sampleRate, t0 = b * BS / sr, F = this.frequency.fill(t0), D = this.detune.fill(t0), L = this.L;
    this.silent = true; this.stereo = false;
    if (this.ended || t0 + BS / sr <= this.t0) return;
    if (this.first) { this.first = false; this.ph = this.type === 'sawtooth' ? 0.5 : 0; }
    let any = false;
    for (let i = 0; i < BS; i++) {
      const x = t0 + i / sr;
      if (x < this.t0 || x >= this.t1) { L[i] = 0; continue; }
      any = true;
      const f = F[i] * (D[i] ? Math.pow(2, D[i] / 1200) : 1), dt = Math.abs(f) / sr, p = this.ph;
      let v;
      switch (this.type) {
        case 'sine': v = Math.sin(2 * Math.PI * p); break;
        case 'sawtooth': v = 2 * p - 1 - blep(p, dt); break;
        case 'square': v = (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt); break;
        default: { v = 0; for (let k = 1, s = 1; k * f < sr / 2 && k < 60; k += 2, s = -s) v += s * Math.sin(2 * Math.PI * k * p) / (k * k); v *= 8 / (Math.PI * Math.PI); }
      }
      L[i] = v; this.ph = p + dt; if (this.ph >= 1) this.ph -= Math.floor(this.ph);
    }
    this.silent = !any;
    if (t0 + BS / sr >= this.t1) this._end();
  }
}
class BufSrc extends Source {
  constructor(ctx) { super(ctx); this.buffer = null; this.loop = false; this.loopStart = 0; this.loopEnd = 0; this.playbackRate = new Param(ctx, 1); this.detune = new Param(ctx, 0); this.pos = -1; }
  start(t, off, dur) { super.start(t); this.off = off || 0; if (dur !== undefined) this.t1 = this.t0 + dur; }
  process(b) {
    const sr = this.ctx.sampleRate, t0 = b * BS / sr, rate = this.playbackRate.fill(t0), B = this.buffer;
    this.silent = true; this.stereo = !!B && B.numberOfChannels > 1;
    if (this.ended || !B || t0 + BS / sr <= this.t0) return;
    const a = B.getChannelData(0), c = B.numberOfChannels > 1 ? B.getChannelData(1) : a, N = B.length, k = B.sampleRate / sr;
    if (this.pos < 0) this.pos = this.off * B.sampleRate;
    const ls = this.loopStart * B.sampleRate, le = this.loopEnd > 0 ? Math.min(N, this.loopEnd * B.sampleRate) : N;
    let any = false, over = false;
    for (let i = 0; i < BS; i++) {
      const x = t0 + i / sr;
      if (x < this.t0 || x >= this.t1 || over) { this.L[i] = 0; this.R[i] = 0; continue; }
      let p = this.pos;
      if (this.loop && p >= le) { p = ls + ((p - ls) % Math.max(1, le - ls)); this.pos = p; }
      if (p >= N) { over = true; this.L[i] = 0; this.R[i] = 0; continue; }
      const j = Math.floor(p), fr = p - j, j1 = Math.min(N - 1, j + 1);
      this.L[i] = a[j] + (a[j1] - a[j]) * fr; this.R[i] = c[j] + (c[j1] - c[j]) * fr; any = true;
      this.pos = p + rate[i] * k;
    }
    this.silent = !any;
    if (over || t0 + BS / sr >= this.t1) this._end();
  }
}
class Comp extends Node { // pass-through model: the master compressor is measured separately (compGR)
  constructor(ctx) { super(ctx); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) this[k] = new Param(ctx, 0); this.reduction = 0; }
}
class ABuf {
  constructor(ch, n, sr) { this.numberOfChannels = ch; this.length = n; this.sampleRate = sr; this.duration = n / sr; this.d = []; for (let i = 0; i < ch; i++) this.d.push(new Float32Array(n)); }
  getChannelData(c) { return this.d[c]; }
  copyToChannel(src, c, o) { this.d[c].set(src.subarray ? src.subarray(0, this.length - (o || 0)) : src, o || 0); }
  copyFromChannel(dst, c, o) { dst.set(this.d[c].subarray(o || 0, (o || 0) + dst.length)); }
}
export class FakeCtx {
  constructor(sr) { this.sampleRate = sr || SR; this.currentTime = 0; this.state = 'running'; this._blk = 0; this._live = new Set(); this._later = []; this._timers = []; this.destination = new Node(this); this.baseLatency = 0; this.outputLatency = 0; }
  createGain() { return new Gain(this); }
  createOscillator() { return new Osc(this); }
  createBiquadFilter() { return new Biquad(this); }
  createBufferSource() { return new BufSrc(this); }
  createStereoPanner() { return new Panner(this); }
  createDynamicsCompressor() { return new Comp(this); }
  createAnalyser() { const n = new Node(this); n.fftSize = 1024; n.smoothingTimeConstant = 0.7; return n; }
  createBuffer(ch, n, sr) { return new ABuf(ch, n, sr); }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  /** run fn when the render reaches ctx time t (events in the middle of a render) */
  at(t, fn) { this._timers.push({ t, fn }); this._timers.sort((a, b) => a.t - b.t); }
  /** render `secs` of the destination → {L, R} */
  render(secs) {
    const n = Math.ceil(secs * this.sampleRate / BS) * BS, L = new Float32Array(n), R = new Float32Array(n);
    for (let b = 0; b * BS < n; b++) {
      this._blk = b; this.currentTime = b * BS / this.sampleRate;
      while (this._timers.length && this._timers[0].t <= this.currentTime + 1e-9) this._timers.shift().fn();
      const d = this.destination; d.blk = -1; d.process(b);
      if (!d.silent) { L.set(d.L, b * BS); R.set(d.R, b * BS); }
      while (this._later.length) this._later.shift()();
    }
    this.currentTime = n / this.sampleRate;
    return { L, R };
  }
}

// ====================================================================== the game's code, loaded once
let WB = null, sfxState = null;
export function loadWB() {
  if (WB) return WB;
  WB = require(path.join(ROOT, 'tests/load.cjs'));
  if (!globalThis.performance) globalThis.performance = { now: () => Date.now() };
  require(path.join(ROOT, 'src/audio/engine.js'));
  require(path.join(ROOT, 'src/audio/sfx.js'));
  return WB;
}
/** a chart stub for sfx: key + chord fixed (or a real chart + song time) */
function stubChart(key, chord) { const c = WB.chart.metronome(120, 200, { id: 'stub', title: 'stub' }); c.key = key || { tonic: 2, minor: false }; c.chords = [{ t: 0, root: chord ? chord.root : c.key.tonic, minor: chord ? !!chord.minor : !!c.key.minor }]; return c; }
/** Render effects on a fresh offline graph through sfx.js. calls = [{t (s), fn(A)}]; o = {key, chord, chart, songT, secs}. → {L, R, ducks, voicesMax} */
export function renderCalls(calls, o) {
  loadWB(); o = o || {};
  const A = WB.audio, ctx = new FakeCtx(SR), bus = ctx.createGain(); bus.connect(ctx.destination);
  const chart = o.chart || stubChart(o.key, o.chord), t0song = o.songT || 0, ducks = [];
  A.chart = () => chart; A.time = () => t0song + ctx.currentTime; A.playing = () => true; A.duck = (s, d) => { ducks.push({ t: ctx.currentTime, s, d }); };
  A.resonance = () => 4; A.track = () => ({ id: chart.id || 'stub', chart });
  const realST = globalThis.setTimeout; // sfx bookkeeping timers run on the render clock
  globalThis.setTimeout = (fn, ms) => { ctx.at(ctx.currentTime + (ms || 0) / 1000, fn); return 0; };
  try {
    for (const f of A._onInit) f(ctx, { sfx: bus, music: ctx.createGain(), duck: ctx.createGain(), master: ctx.createGain() });
    let vmax = 0;
    for (const c of calls) ctx.at(c.t || 0, () => { c.fn(A); vmax = Math.max(vmax, A.voices ? A.voices() : 0); });
    const r = ctx.render(o.secs || 3);
    return { L: r.L, R: r.R, ducks, voicesMax: vmax };
  } finally { globalThis.setTimeout = realST; }
}
export function renderSfx(name, opts, o) { return renderCalls([{ t: 0.02, fn: (A) => A.sfx(name, opts || {}) }], o); }
export function renderEvent(ev, sim, o) { return renderCalls([{ t: 0.02, fn: (A) => A.onEvent(ev, sim || fakeSim()) }], o); }
export function fakeSim(extra) { return Object.assign({ phase: 'fight', p: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, res: 2 }, duel: { keeper: 'xianyue', song: 0, state: 'fight', enc: { on: false, deg: 0 } }, beat: { on: true } }, extra || {}); }

/** a piece through WB.synth, streamed in game-sized blocks → mix + per-level sums + lead stem; and the loop seam */
export function renderPiece(id, o) {
  loadWB(); o = o || {};
  const M = WB.music, S = WB.synth, cp = o.compiled || M.compile(id), st = S.stream(cp, SR), NS = S.STEMS.length, frames = st.frames;
  const LV = { base: 0, drums: 1, lead: 2, bells: 3, shine: 4 }, lvOf = S.STEMS.map((s) => (LV[s] === undefined ? 0 : LV[s]));
  const B = 4096, bl = [], br = []; for (let s = 0; s < NS; s++) { bl.push(new Float32Array(B)); br.push(new Float32Array(B)); }
  const mixL = new Float32Array(frames), mixR = new Float32Array(frames), lead = new Float32Array(frames);
  const meters = [0, 1, 2, 3, 4].map(() => new KMeter(SR)), lvL = new Float32Array(B), lvR = new Float32Array(B);
  const ileads = S.STEMS.indexOf('lead'); let ms = 0, msMax = 0; const mLead = new KMeter(SR), mBack = new KMeter(SR), bkL = new Float32Array(B), bkR = new Float32Array(B);
  for (let f = 0; f < frames; f += B) {
    const n = Math.min(B, frames - f), t = performance.now();
    st.render(bl, br, n);
    const d = performance.now() - t; ms += d; if (d > msMax) msMax = d;
    for (let L = 0; L <= 4; L++) {
      lvL.fill(0); lvR.fill(0);
      for (let s = 0; s < NS; s++) if (lvOf[s] <= L) { const a = bl[s], b2 = br[s]; for (let i = 0; i < n; i++) { lvL[i] += a[i]; lvR[i] += b2[i]; } }
      meters[L].push(lvL, lvR, n);
      if (L === 4) { mixL.set(lvL.subarray(0, n), f); mixR.set(lvR.subarray(0, n), f); }
    }
    if (ileads >= 0) { for (let i = 0; i < n; i++) { lead[f + i] = 0.5 * (bl[ileads][i] + br[ileads][i]); bkL[i] = mixL[f + i] - bl[ileads][i]; bkR[i] = mixR[f + i] - br[ileads][i]; } mLead.push(bl[ileads], br[ileads], n); mBack.push(bkL, bkR, n); }
  }
  let seam = null;
  if (cp.loop) { // keep going past the loop point: the seam is heard as frames−256 … frames+256
    const n = 512, sl = new Float32Array(n), sr2 = new Float32Array(n); st.render(bl, br, n);
    for (let s = 0; s < NS; s++) for (let i = 0; i < n; i++) { sl[i] += bl[s][i]; sr2[i] += br[s][i]; }
    seam = { L: Float32Array.from([...mixL.subarray(frames - 512), ...sl]), at: 512 };
  }
  return { cp, mixL, mixR, lead, leadDb: mLead.integrated() - mBack.integrated(), levels: meters.map((m) => m.integrated()), meter: meters[4], frames, seam, blockMs: ms / Math.ceil(frames / B), blockMsMax: msMax };
}

// ====================================================================== measurements
const db = (x) => 20 * Math.log10(Math.max(1e-12, x));
class KMeter { // BS.1770 K-weighting, 100 ms energy slices (momentary = 4, short-term = 30)
  constructor(sr) {
    this.sr = sr; this.slice = Math.round(0.1 * sr); this.acc = 0; this.k = 0; this.e = [];
    const sh = kcoef('shelf', 1681.97, 0.7071752, 3.99984, sr), hp = kcoef('hp', 38.1355, 0.500327, 0, sr); this.c = [sh, hp];
    this.z = [new Float64Array(4), new Float64Array(4), new Float64Array(4), new Float64Array(4)];
  }
  push(L, R, n) {
    const [sh, hp] = this.c, zl = this.z[0], zl2 = this.z[1], zr = this.z[2], zr2 = this.z[3];
    for (let i = 0; i < n; i++) {
      const a = kstep(sh, zl, L[i]), yl = kstep(hp, zl2, a), b = kstep(sh, zr, R ? R[i] : L[i]), yr = kstep(hp, zr2, b);
      this.acc += yl * yl + yr * yr;
      if (++this.k === this.slice) { this.e.push(this.acc / this.slice); this.acc = 0; this.k = 0; }
    }
  }
  win(w) { const e = this.e, out = []; for (let i = 0; i + w <= e.length; i++) { let s = 0; for (let j = 0; j < w; j++) s += e[i + j]; out.push(s / w); } if (!out.length && e.length) out.push(e.reduce((a, b) => a + b, 0) / w); return out; }
  integrated() { const z = this.win(4), lk = (p) => -0.691 + 10 * Math.log10(p + 1e-30); let g = z.filter((p) => lk(p) > -70); if (!g.length) return -Infinity; const rel = lk(g.reduce((a, b) => a + b, 0) / g.length) - 10; g = g.filter((p) => lk(p) > rel); return lk(g.reduce((a, b) => a + b, 0) / g.length); }
  maxOf(w) { const z = this.win(w); let m = 0; for (const p of z) if (p > m) m = p; return -0.691 + 10 * Math.log10(m + 1e-30); }
  lra() { const z = this.win(30).map((p) => -0.691 + 10 * Math.log10(p + 1e-30)).filter((x) => x > -70); if (z.length < 3) return 0; const I = 10 * Math.log10(z.map((x) => Math.pow(10, x / 10)).reduce((a, b) => a + b, 0) / z.length) - 20; const g = z.filter((x) => x > I).sort((a, b) => a - b); if (g.length < 3) return 0; return g[Math.floor(g.length * 0.95) - 1] - g[Math.floor(g.length * 0.1)]; }
}
function kcoef(type, f0, Q, gainDb, sr) {
  const K = Math.tan(Math.PI * f0 / sr);
  if (type === 'hp') { const a0 = 1 + K / Q + K * K; return [1 / a0, -2 / a0, 1 / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]; }
  const Vh = Math.pow(10, gainDb / 20), Vb = Math.pow(Vh, 0.4996667741545416), a0 = 1 + K / Q + K * K;
  return [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
}
function kstep(c, z, x) { const y = c[0] * x + c[1] * z[0] + c[2] * z[1] - c[3] * z[2] - c[4] * z[3]; z[1] = z[0]; z[0] = x; z[3] = z[2]; z[2] = y; return y; }
const TP_K = (() => { const taps = 12, ph = 4, k = []; for (let p = 1; p < ph; p++) { const row = []; let s = 0; for (let j = -taps / 2 + 1; j <= taps / 2; j++) { const x = j - p / ph, w = 0.5 + 0.5 * Math.cos(Math.PI * x / (taps / 2)), v = (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w; row.push(v); s += v; } k.push(row.map((v) => v / s)); } return k; })();
function truePeak(x) {
  let m = 0; const n = x.length;
  for (let i = 0; i < n; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > m) m = a; }
  for (let i = 5; i < n - 6; i++) { // only around loud samples (a 4× inter-sample peak needs a loud neighbour)
    const a = x[i] < 0 ? -x[i] : x[i]; if (a < m * 0.7) continue;
    for (const row of TP_K) { let s = 0; for (let j = 0; j < 12; j++) s += row[j] * x[i - 5 + j]; const b = s < 0 ? -s : s; if (b > m) m = b; }
  }
  return m;
}
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } } for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
function welch(x, N, hop) {
  N = N || 8192; hop = hop || N; const P = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N), w = new Float64Array(N);
  for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  let cnt = 0;
  for (let a = 0; a + N <= Math.max(N, x.length); a += hop) {
    for (let i = 0; i < N; i++) { re[i] = (x[a + i] || 0) * w[i]; im[i] = 0; }
    fft(re, im); for (let k = 0; k < N / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k]; cnt++;
  }
  for (let k = 0; k < N / 2; k++) P[k] /= Math.max(1, cnt);
  return P;
}
const BANDS = [20, 60, 150, 400, 1000, 2500, 6000, 12000, 20000];
function balance(P, sr, N) { // dB of each band's share vs pink (equal energy per octave)
  const pb = new Array(8).fill(0); let tot = 0;
  for (let k = 1; k < P.length; k++) { const f = k * sr / N; for (let b = 0; b < 8; b++) if (f >= BANDS[b] && f < BANDS[b + 1]) { pb[b] += P[k]; tot += P[k]; } }
  const oct = BANDS.slice(0, 8).map((lo, b) => Math.log2(BANDS[b + 1] / lo)), ot = oct.reduce((a, b) => a + b, 0);
  return pb.map((p, b) => 10 * Math.log10((p / (tot || 1)) + 1e-12) - 10 * Math.log10(oct[b] / ot));
}
function resonances(P, sr, N, key) { // narrow peaks over their ±1/6-octave neighbourhood (excluding ±3 bins)
  const out = []; let mx = 0; for (let k = 2; k < P.length; k++) if (P[k] > mx) mx = P[k];
  for (let k = 4; k < P.length - 4; k++) {
    const f = k * sr / N; if (f < 120 || f > 14000) continue;
    if (!(P[k] >= P[k - 1] && P[k] >= P[k + 1])) continue;
    const lo = Math.max(1, Math.min(k - 10, Math.floor(k / 1.122))), hi = Math.min(P.length - 1, Math.max(k + 10, Math.ceil(k * 1.122))); let s = 0, c = 0;
    for (let j = lo; j <= hi; j++) if (Math.abs(j - k) > 3) { s += P[j]; c++; }
    const ex = 10 * Math.log10(P[k] / Math.max(s / Math.max(1, c), mx * 1e-8)), lv = 10 * Math.log10(P[k] / mx + 1e-30);
    const m = 69 + 12 * Math.log2(f / 440), inKey = key ? (key.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).some((q) => { const d = ((m - key.tonic - q) % 12 + 18) % 12 - 6; return Math.abs(d) < 0.35; }) : false;
    if (ex > 6) out.push({ f: Math.round(f), ex: +ex.toFixed(1), lv: +lv.toFixed(1), harsh: f >= 2000 && f <= 10000 && ex > 9 && lv > -12 && !inKey });
  }
  out.sort((a, b) => (b.ex + b.lv * 0.5) - (a.ex + a.lv * 0.5));
  return out;
}
function envelope(x, sr) { const w = Math.round(0.001 * sr), n = Math.floor(x.length / w), e = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < w; j++) { const v = x[i * w + j]; s += v * v; } e[i] = Math.sqrt(s / w); } return e; }
function attackDecay(x, sr) {
  const e = envelope(x, sr); let p = 0; for (let i = 1; i < e.length; i++) if (e[i] > e[p]) p = i;
  const pk = e[p] || 1e-12; let on = 0; while (on < p && e[on] < pk * 0.01) on++;
  let a = on; while (a < p && e[a] < pk * 0.708) a++;
  let sp = on; while (sp < p && e[sp] < pk * 0.25) sp++;
  let end = e.length - 1; while (end > p && e[end] < pk * 0.01) end--;
  return { onset: on / 1000, attack: (a - on) / 1000, speak: (sp - on) / 1000, decay40: (end - p) / 1000, length: (end - on) / 1000, peakAt: p / 1000 };
}
function yin(x, sr, from, fmin, fmax) { // normalised autocorrelation: the shortest lag within 3 % of the best (no octave errors)
  const W = 2048, tmax = Math.floor(sr / (fmin || 50)), tmin = Math.max(2, Math.floor(sr / (fmax || 2400)));
  if (from + W + tmax + 2 > x.length) from = Math.max(0, x.length - W - tmax - 2);
  const c = new Float64Array(tmax + 2); let e0 = 0; for (let i = 0; i < W; i++) e0 += (x[from + i] || 0) ** 2;
  let mx = -1;
  for (let t = tmin - 1; t <= tmax + 1; t++) { let s = 0, e1 = 0; for (let i = 0; i < W; i++) { const b = x[from + i + t] || 0; s += (x[from + i] || 0) * b; e1 += b * b; } c[t] = s / Math.sqrt(e0 * e1 + 1e-30); if (t >= tmin && t <= tmax && c[t] > mx) mx = c[t]; }
  let best = -1; for (let t = tmin; t <= tmax; t++) if (c[t] >= mx - 0.03 && c[t] >= c[t - 1] && c[t] >= c[t + 1]) { best = t; break; }
  if (best < 0) return { f: 0, clarity: 0 };
  const a = c[best - 1], b = c[best], d = c[best + 1], den = a - 2 * b + d, sh = den ? 0.5 * (a - d) / den : 0;
  return { f: sr / (best + sh), clarity: Math.max(0, b) };
}
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
function centsToKey(f, key, midi) {
  const m = 69 + 12 * Math.log2(f / 440);
  if (midi !== undefined) { let c = (m - midi) * 100; c -= Math.round(c / 1200) * 1200; return { note: NAMES[((Math.round(m) % 12) + 12) % 12], cents: c }; }
  const sc = key.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]; let best = 1e9;
  for (const s of sc) { const pc = (key.tonic + s) % 12; let d = (m - pc) * 100; d = ((d % 1200) + 1800) % 1200 - 600; if (Math.abs(d) < Math.abs(best)) best = d; }
  return { note: NAMES[((Math.round(m) % 12) + 12) % 12], cents: best };
}
function clicks(L, sr, seamAt) {
  const d = (x, i) => Math.abs(x[i] - (i ? x[i - 1] : 0)), rms = (x, a, b) => { let s = 0, c = 0; for (let i = Math.max(1, a); i < Math.min(x.length, b); i++) { const v = x[i] - x[i - 1]; s += v * v; c++; } return Math.sqrt(s / Math.max(1, c)); };
  let start = 0; for (let i = 0; i < 48; i++) start = Math.max(start, d(L, i));
  const sref = rms(L, 48, 48 + Math.round(0.01 * sr)), startClick = start > 0.01 && start > 6 * sref;
  const endV = Math.abs(L[L.length - 1]), endClick = endV > 0.003;
  let seam = null; if (seamAt !== undefined) { const j = d(L, seamAt), r = Math.max(rms(L, seamAt - 480, seamAt - 2), rms(L, seamAt + 2, seamAt + 480)); seam = { jump: j, ratio: j / (r || 1e-9), click: j > 0.01 && j > 6 * r }; }
  return { start: +start.toFixed(4), startClick, end: +endV.toFixed(4), endClick, seam };
}
/** every number for one sound. o = {key, midi, pitched, piece, seam, meter} */
export function analyse(L, R, sr, o) {
  o = o || {}; sr = sr || SR; const n = L.length, mid = new Float32Array(n), side = new Float32Array(n);
  let sl = 0, sr2 = 0, slr = 0, sm = 0, ss = 0, dc = 0, sq = 0;
  for (let i = 0; i < n; i++) { const l = L[i], r = R[i]; mid[i] = 0.5 * (l + r); side[i] = 0.5 * (l - r); sl += l * l; sr2 += r * r; slr += l * r; sm += mid[i] * mid[i]; ss += side[i] * side[i]; dc += l + r; sq += l * l + r * r; }
  const m = o.meter || (() => { const k = new KMeter(sr); const pad = Math.max(0, Math.round(0.4 * sr) - n); k.push(L, R, n); if (pad) k.push(new Float32Array(pad), new Float32Array(pad), pad); return k; })();
  const tp = Math.max(truePeak(L), truePeak(R)), rmsAll = Math.sqrt(sq / (2 * n || 1)), N = n > 8192 * 4 ? 8192 : 4096;
  const P = welch(mid, N, o.piece ? N * 2 : N / 2), bal = balance(P, sr, N), res = resonances(P, sr, N, o.key || null).slice(0, 3);
  const ad = attackDecay(mid, sr), out = {
    lufs: +m.integrated().toFixed(2), mMax: +m.maxOf(4).toFixed(2), sMax: +m.maxOf(30).toFixed(2), lra: +m.lra().toFixed(1),
    tp: +db(tp).toFixed(2), crest: +(db(tp) - db(rmsAll)).toFixed(1), dc: +(dc / (2 * n || 1)).toExponential(1),
    bands: bal.map((x) => +x.toFixed(1)), res, harsh: ad.length >= 0.1 && res.some((r) => r.harsh), // a ring has to ring: a burst under 100 ms has lumpy spectra, not resonances
    corr: +(slr / Math.sqrt(sl * sr2 || 1)).toFixed(2), width: Math.max(-60, +(10 * Math.log10((ss + 1e-20) / (sm + 1e-20))).toFixed(1)),
    attack: ad.attack, speak: ad.speak, decay40: ad.decay40, length: ad.length, onset: ad.onset, clicks: clicks(o.seam ? o.seam.L : mid, sr, o.seam ? o.seam.at : undefined),
  };
  if (o.seam) { const c2 = clicks(mid, sr); out.clicks.start = c2.start; out.clicks.startClick = c2.startClick; out.clicks.end = c2.end; out.clicks.endClick = false; }
  if (o.pitched !== false && !o.piece) {
    // pitch = median of YIN over the sustain (peak … +0.3 s, 4 windows): vibrato and scoops average out
    const fs2 = [], cl = [], s0 = ad.onset + Math.max(0.02, ad.speak), s1 = Math.max(s0 + 0.01, ad.onset + 0.6 * ad.length - 0.05); for (let w = 0; w < 4; w++) { const y = yin(mid, sr, Math.round((s0 + (s1 - s0) * w / 3) * sr), o.fmin, o.fmax); if (y.clarity >= 0.8) fs2.push(y.f); cl.push(y.clarity); }
    fs2.sort((x, z) => x - z); const y = { f: fs2.length ? fs2[fs2.length >> 1] : 0, clarity: fs2.length ? Math.max(...cl) : 0 };
    out.f0 = +y.f.toFixed(1); out.clarity = +y.clarity.toFixed(2);
    if (y.clarity >= 0.8) { const c = centsToKey(y.f, o.key || { tonic: 2, minor: false }, o.midi); out.note = c.note; out.cents = +c.cents.toFixed(1); }
  }
  return out;
}
/** master compressor (engine.js): soft knee on the peak level, attack/release on the gain reduction → GR dB p99 / max */
export function compGR(L, R, sr, c, gain) {
  const T = c.threshold, W = c.knee, Ra = c.ratio, ak = Math.exp(-1 / (c.attack * sr)), rk = Math.exp(-1 / (c.release * sr)), g = gain || 1;
  let gr = 0; const hist = new Float64Array(200); let mx = 0, cnt = 0;
  for (let i = 0; i < L.length; i++) {
    const x = db(Math.max(Math.abs(L[i]), Math.abs(R[i])) * g + 1e-9); let y;
    if (2 * (x - T) < -W) y = x; else if (2 * Math.abs(x - T) <= W) y = x + (1 / Ra - 1) * Math.pow(x - T + W / 2, 2) / (2 * W); else y = T + (x - T) / Ra;
    const want = x - y; gr = want > gr ? ak * gr + (1 - ak) * want : rk * gr + (1 - rk) * want;
    if ((i & 63) === 0) { hist[Math.min(199, Math.floor(gr * 10))]++; cnt++; if (gr > mx) mx = gr; }
  }
  let acc = 0, p99 = 0; for (let b = 0; b < 200; b++) { acc += hist[b]; if (acc >= cnt * 0.99) { p99 = b / 10; break; } }
  return { p99, max: +mx.toFixed(1) };
}

// ====================================================================== targets
/** pieces: duel/practice −16 ± 1 LUFS, ambient −20 ± 1, cue −19 ± 1; TP ≤ −1; no click; harsh ring none; level 4 − level 2 ≤ 3 dB.
    effects: loudest (momentary max) ≤ −12 LUFS; ui.* ≤ −30 and ≤ 180 ms (ui.seal 260); TP ≤ −1; no click; in key ± 8 c when pitched. */
export const TARGETS = {
  lufs: { duel: [-17, -15], practice: [-17, -15], ambient: [-21, -19], cue: [-20, -18] },
  tp: -1, sfxMax: -12, uiMax: -30, uiLen: 0.18, sealLen: 0.26, cents: 8, lvGain: 3, gr: 3, harsh: 0, renderMs: 4,
};
export const COMP = { threshold: -14, knee: 10, ratio: 3.5, attack: 0.004, release: 0.18 }; // read from engine.js below
function readComp() { try { const s = fs.readFileSync(path.join(ROOT, 'src/audio/engine.js'), 'utf8'), m = /c\.threshold\.value = (-?[\d.]+); c\.knee\.value = ([\d.]+); c\.ratio\.value = ([\d.]+); c\.attack\.value = ([\d.]+); c\.release\.value = ([\d.]+)/.exec(s); if (m) Object.assign(COMP, { threshold: +m[1], knee: +m[2], ratio: +m[3], attack: +m[4], release: +m[5] }); } catch (e) { /* defaults */ } return COMP; }

// ====================================================================== what `all` listens to
/** the sfx list: {name, how: () => calls, len (s, it must be over by then), key?, pitched, kind} */
export function sfxCases() {
  loadWB();
  const A = WB.audio, names = A.SFX_NAMES || [], meta = A.SFX_META || {}, out = [];
  for (const nm of names) {
    const mt = meta[nm] || {};
    out.push({ id: 'sfx:' + nm, name: nm, calls: [{ t: 0.02, fn: (a) => a.sfx(nm, Object.assign({}, mt.opts || {})) }], len: mt.len || 3, pitched: mt.pitched !== undefined ? mt.pitched : false, kind: mt.kind || 'fx', key: mt.key });
  }
  return out;
}
export function renderInst(inst, o) {
  loadWB(); o = o || {}; const n = WB.synth.note(Object.assign({ inst, midi: o.midi || 69, vel: o.vel || 0.8, dur: o.dur || 0.6 }, o.track || {}), SR, 3);
  return { L: n.L.slice(0, n.n + 2400), R: n.R.slice(0, n.n + 2400) };
}
const INST_CASES = { reed: { piece: 'fengbo', midi: 64 }, voice: { piece: 'shangui', midi: 69 }, horn: { piece: 'houyi', midi: 53 }, sea: { piece: 'jingwei', midi: 48, pitched: false, swell: true }, glass: { piece: 'qingnu', midi: 78 } };
function instCase(name) {
  const c = INST_CASES[name] || { piece: null, midi: 69 }; let track = {}, bpm = 120;
  if (c.piece) { const pc = WB.music.get(c.piece); for (const k in pc.tracks) if (pc.tracks[k].inst === name) { const t = pc.tracks[k]; track = { att: t.att, rel: t.rel, ring: t.ring }; break; } bpm = Math.max(...pc.movements.map((m) => m.bpm)); }
  return Object.assign({ track, bpm }, c);
}

function wav(file, L, R) {
  const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4); b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b);
}

/** one piece → row with every number and the checks */
export function listenPiece(id, o) {
  loadWB(); o = o || {};
  const t0 = Date.now(), pc = WB.music.get(id), r = renderPiece(id), kind = pc.kind;
  const a = analyse(r.mixL, r.mixR, SR, { piece: true, meter: r.meter, seam: r.seam, key: r.cp.key });
  const chart = kind === 'cue' ? null : WB.music.chart(id);
  // onset density per bar (chart events), lead ownership (masking)
  let dens = null; if (chart) { const B = chart.beats, nb = Math.floor(B.length / 4), cnt = new Array(nb).fill(0); let j = 0; for (const e of chart.events) { while (j + 1 < nb && B[(j + 1) * 4] <= e.t) j++; cnt[j]++; } const s = cnt.slice().sort((x, y) => x - y); dens = { mean: +(cnt.reduce((x, y) => x + y, 0) / nb).toFixed(1), p10: s[Math.floor(nb * 0.1)], max: s[nb - 1] }; }
  const own = leadOwns(r);
  const lv = r.levels.map((x) => +x.toFixed(1)), gr = compGR(r.mixL, r.mixR, SR, readComp(), 0.8);
  const motif = motifAtZero(r.cp);
  const row = Object.assign({ id, kind, dur: +(r.frames / SR).toFixed(1), levels: lv, lv42: +(lv[4] - lv[2]).toFixed(1), gr, dens, leadOwns: own, leadDb: +r.leadDb.toFixed(1), motif0: motif, blockMs: +r.blockMs.toFixed(2), blockMsMax: +r.blockMsMax.toFixed(1), secs: (Date.now() - t0) / 1000 }, a);
  if (pc.kind === 'colour' && o.baseMs && o.baseMs[pc.base] !== undefined) row.colourMs = +(row.blockMs - o.baseMs[pc.base]).toFixed(2);
  row.checks = pieceChecks(row);
  if (o.wav && pc.kind !== 'colour') wav(path.join(o.wav, id + '.wav'), r.mixL, r.mixR);
  return row;
}
function leadOwns(r) { // share of the lead's energy that sits in bins where the lead is louder than everything else
  const N = 2048, hop = 24000, w = new Float64Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  let own = 0, tot = 0; const a = new Float64Array(N), ai = new Float64Array(N), b = new Float64Array(N), bi = new Float64Array(N);
  for (let s = 0; s + N < r.frames; s += hop) {
    for (let i = 0; i < N; i++) { const l = r.lead[s + i]; a[i] = l * w[i]; ai[i] = 0; b[i] = (0.5 * (r.mixL[s + i] + r.mixR[s + i]) - l) * w[i]; bi[i] = 0; }
    fft(a, ai); fft(b, bi);
    for (let k = 4; k < N / 2; k++) { const pl = a[k] * a[k] + ai[k] * ai[k], pb = b[k] * b[k] + bi[k] * bi[k]; tot += pl; if (pl > pb) own += pl; }
  }
  return tot > 1e-12 ? +(100 * own / tot).toFixed(0) : null;
}
function motifAtZero(cp) { // level 0 = base only: is there a melody in base in the first 8 bars, and a bass?
  const B = cp.beats, end = B[Math.min(B.length - 1, 32)], mel = new Set(), base = WB.synth.STEMS.indexOf('base'); let bass = false;
  for (const n of cp.notes) { if (n.t > end) break; if (n.stem !== base) continue; if (n.inst === 'sub' || n.inst === 'pad' && n.midi < 50) bass = true; if (['zither', 'flute', 'glass', 'horn', 'voice', 'reed', 'chime', 'bell'].includes(n.inst) && !n.kit) mel.add(n.midi); }
  return { pitches: mel.size, bass };
}
function pieceChecks(r) {
  const T = TARGETS, rng = T.lufs[r.kind === 'colour' ? 'ambient' : r.kind] || T.lufs.duel, c = {};
  c.lufs = r.lufs >= rng[0] && r.lufs <= rng[1];
  c.tp = r.tp <= T.tp;
  c.click = !r.clicks.startClick && !(r.clicks.seam && r.clicks.seam.click);
  c.ring = !r.harsh;
  if (r.kind !== 'cue') c.lv42 = r.lv42 <= T.lvGain;
  if (r.kind === 'duel') { c.motif0 = r.motif0.pitches >= 3 && r.motif0.bass; c.gr = r.gr.p99 <= T.gr; }
  c.render = r.blockMs <= T.renderMs;
  if (r.colourMs !== undefined) c.colourCost = r.colourMs <= 1; // a region's colour adds ≤ 1 ms of render per 4096-frame block
  return c;
}
export function listenSfx(cs, o) {
  o = o || {}; const r = renderCalls(cs.calls, { secs: Math.max(1, cs.len + 0.8), key: cs.key }), key = cs.key || { tonic: 2, minor: false };
  const a = analyse(r.L, r.R, SR, { key, pitched: cs.pitched, midi: cs.midi });
  // over within its length: nothing above −60 dB of the peak after `len`
  const nlen = Math.round((cs.len + 0.02) * SR); let tail = 0, pk = 0; for (let i = 0; i < r.L.length; i++) { const v = Math.max(Math.abs(r.L[i]), Math.abs(r.R[i])); if (v > pk) pk = v; if (i >= nlen && v > tail) tail = v; }
  const row = Object.assign({ id: cs.id, kind: cs.kind, len: cs.len, tailDb: +(db(tail) - db(pk)).toFixed(0), ducks: r.ducks, voicesMax: r.voicesMax }, a);
  const T = TARGETS, c = {}, ui = cs.kind === 'ui';
  c.heard = row.mMax > -60;
  c.loud = row.mMax <= (ui ? T.uiMax : T.sfxMax);
  c.tp = row.tp <= T.tp;
  c.click = !row.clicks.startClick && !row.clicks.endClick;
  c.ends = row.tailDb <= -60 || pk < 1e-6;
  if (ui) c.short = row.length <= (cs.name === 'ui.seal' ? T.sealLen : T.uiLen) + 0.005;
  if (cs.pitched) c.key = row.cents !== undefined && Math.abs(row.cents) <= T.cents;
  c.ring = !row.harsh;
  c.duck = row.ducks.every((d) => d.d >= 0.707 && d.s <= 0.151);
  row.checks = c;
  if (o.wav) wav(path.join(o.wav, cs.id.replace(':', '-') + '.wav'), r.L, r.R);
  return row;
}
export function listenInst(name, o) {
  o = o || {}; loadWB(); const c = instCase(name), r = renderInst(name, { midi: c.midi, track: c.track, dur: 60 / c.bpm * 2 });
  const f0 = 440 * Math.pow(2, (c.midi - 69) / 12), a = analyse(r.L, r.R, SR, { midi: c.midi, pitched: c.pitched !== false, key: { tonic: c.midi % 12, minor: false }, fmin: f0 / 1.5, fmax: f0 * 1.5 });
  const six = 60 / c.bpm / 4, row = Object.assign({ id: 'inst:' + name, kind: 'inst', bpm: c.bpm, sixteenth: +six.toFixed(3) }, a), ch = {};
  ch.ring = !row.harsh; if (c.swell) row.speakNote = 'a swell by design (2-bar waves): no attack to speak'; else ch.speak = row.speak <= six; if (c.pitched !== false) ch.pitch = row.cents !== undefined && Math.abs(row.cents) <= TARGETS.cents; ch.click = !row.clicks.startClick;
  row.checks = ch;
  if (o.wav) wav(path.join(o.wav, 'inst-' + name + '.wav'), r.L, r.R);
  return row;
}

/** score-level profile of a piece per movement (audio 5, the weak pieces): lead range / mean pitch, rhythmic hook (most
    repeated onset pattern in a bar of the lead), pitch-class histogram L1 between movements, chord roots, the pulse a
    player can find (share of beats from bar 2 with a base-stem onset within 30 ms), and the analysed tempo vs the written one. */
export function profile(id) {
  loadWB(); const cp = WB.music.compile(id), S = WB.synth.STEMS, lead = S.indexOf('lead'), base = S.indexOf('base'), B = cp.beats;
  const mel = (n) => !n.kit && n.inst !== 'pad' && n.inst !== 'sub' && n.inst !== 'sea' && !n.grace && n.vel >= 0.15;
  const rows = cp.movements.map((M, mi) => {
    const ln = cp.notes.filter((n) => n.stem === lead && n.t >= M.t0 && n.t < M.t1 && mel(n)), all = cp.notes.filter((n) => n.t >= M.t0 && n.t < M.t1 && mel(n));
    const mids = ln.map((n) => n.midi).sort((a, b) => a - b), pc = new Array(12).fill(0); for (const n of all) pc[n.midi % 12] += n.dur; const tot = pc.reduce((a, b) => a + b, 0) || 1;
    const roots = new Set(cp.chords.filter((c) => c.t >= M.t0 && c.t < M.t1).map((c) => c.root + (c.minor ? 'm' : '')));
    const b0 = B.findIndex((t) => t >= M.t0 - 1e-6), b1 = B.findIndex((t) => t >= M.t1 - 1e-6), on = cp.notes.filter((n) => n.stem === base && n.vel >= 0.2).map((n) => n.t);
    let hit = 0, cnt = 0; for (let i = b0 + 4; i < (b1 < 0 ? B.length : b1); i++) { cnt++; if (on.some((t) => Math.abs(t - B[i]) < 0.03)) hit++; }
    return { mv: mi, bpm: M.bpm, leadNotes: ln.length, range: mids.length ? mids[mids.length - 1] - mids[0] : 0, mean: mids.length ? +(mids.reduce((a, b) => a + b, 0) / mids.length).toFixed(1) : 0, pc: pc.map((x) => x / tot), roots: [...roots].length, basePulse: cnt ? +(hit / cnt).toFixed(2) : 0 };
  });
  for (let i = 1; i < rows.length; i++) rows[i].pcL1 = +rows[i].pc.reduce((a, x, k) => a + Math.abs(x - rows[i - 1].pc[k]), 0).toFixed(2);
  // the analysed tempo (WB.chart.fromAnalysis on our own render)
  const r = renderPiece(id), ch = WB.chart.fromAnalysis([r.mixL, r.mixR], SR, { id: id + '-ear' });
  for (const row of rows) { const M = cp.movements[row.mv], iv = []; for (let i = 1; i < ch.beats.length; i++) if (ch.beats[i - 1] >= M.t0 + 2 && ch.beats[i] <= M.t1 - 1) iv.push(ch.beats[i] - ch.beats[i - 1]); iv.sort((x, y) => x - y); row.anal = iv.length ? +(60 / iv[iv.length >> 1]).toFixed(1) : 0; delete row.pc; }
  return rows;
}

// ====================================================================== CLI
const ok = (c) => Object.values(c).every(Boolean);
const mark = (c) => Object.entries(c).map(([k, v]) => (v ? '' : '✗' + k)).filter(Boolean).join(' ') || '✓';
function fmtPiece(r) { return `${r.id.padEnd(19)} ${r.kind.padEnd(8)} ${String(r.lufs).padStart(6)} ${String(r.tp).padStart(6)} ${String(r.lra).padStart(4)} ${String(r.crest).padStart(5)} lv[${r.levels.join(' ')}] Δ42 ${String(r.lv42).padStart(4)}  GR99 ${r.gr.p99} max ${r.gr.max}  lead ${r.leadOwns === null ? '—' : r.leadOwns + '%'} ${r.leadDb}dB  dens ${r.dens ? r.dens.mean + '/' + r.dens.p10 : '—'}  m0 ${r.motif0.pitches}${r.motif0.bass ? '+b' : ''}  ring ${r.res.map((x) => x.f + '@' + x.ex).join(',')}  seam ${r.clicks.seam ? r.clicks.seam.ratio.toFixed(1) : '—'}  bands ${r.bands.join(' ')}  ${r.blockMs}ms${r.colourMs !== undefined ? ' (+' + r.colourMs + ')' : ''}  ${mark(r.checks)}`; }
function fmtSfx(r) { return `${r.id.padEnd(22)} ${String(r.mMax).padStart(6)} ${String(r.tp).padStart(6)} att ${(r.attack * 1000).toFixed(0).padStart(3)}/${(r.speak * 1000).toFixed(0).padStart(3)} len ${(r.length * 1000).toFixed(0).padStart(4)} ${r.note ? (r.note + ' ' + (r.cents >= 0 ? '+' : '') + r.cents + 'c').padEnd(11) : '—'.padEnd(11)} w ${String(r.width).padStart(5)} ring ${r.res.slice(0, 2).map((x) => x.f + '@' + x.ex + '/' + x.lv + (x.harsh ? '!' : '')).join(',').padEnd(26)} ${mark(r.checks)}`; }
async function main() {
  const args = process.argv.slice(2), json = args.includes('--json'), wi = args.indexOf('--wav'), wdir = wi >= 0 ? path.resolve(args[wi + 1] || path.join(ROOT, '.tmp/agents/audio/wav')) : null;
  const what = args.filter((x, i) => !x.startsWith('--') && (wi < 0 || i !== wi + 1))[0] || 'all';
  loadWB();
  const rows = [], log = (s) => { if (!json) console.log(s); };
  const pieces = () => WB.music.list().map((m) => m.id).concat(WB.music.cues().map((c) => c.id), what === 'pieces' || what === 'all' || what === 'colours' ? colours() : []);
  const colours = () => (WB.music.COLOURS || []).flatMap((r) => ['home-night', 'home-day'].map((b) => WB.music.colour(b, r)));
  const doPieces = (ids) => { log('piece         kind       LUFS     TP  LRA crest  LUFS per 共鸣 level 0…4 · Δ(4−2) · master GR (dB) · lead owns · onsets/bar mean/p10 · motif at 0 · rings f@dB · seam · bands vs pink (20 60 150 400 1k 2.5k 6k 12k) · ms/4096'); const ms = {}; for (const id of ids) { const r = listenPiece(id, { wav: wdir, baseMs: ms }); ms[id] = r.blockMs; rows.push(r); log(fmtPiece(r)); } };
  const doSfx = (cases) => { log('effect                  M max     TP  attack ms · length ms · pitch vs key · width dB · rings'); for (const c of cases) { const r = listenSfx(c, { wav: wdir }); rows.push(r); log(fmtSfx(r)); } };
  const doInst = (names) => { log('instrument              M max     TP  att  len  pitch            width  rings   (attack ≤ a sixteenth at its piece\'s fastest tempo)'); for (const n of names) { const r = listenInst(n, { wav: wdir }); rows.push(r); log(fmtSfx(r) + `  16th ${r.sixteenth * 1000 | 0}ms`); } };
  if (what === 'all' || what === 'pieces') doPieces(pieces());
  if (what === 'colours') doPieces(['home-night', 'home-day'].concat(colours()));
  if (what === 'all' || what === 'inst') doInst(['reed', 'voice', 'horn', 'sea', 'glass', 'zither', 'flute']);
  if (what === 'all' || what === 'sfx') doSfx(sfxCases());
  if (what.startsWith('sfx:')) doSfx(sfxCases().filter((c) => c.id === what));
  if (what.startsWith('inst:')) doInst([what.slice(5)]);
  if (what.startsWith('profile:')) { for (const id of what.slice(8).split(',')) { const p = profile(id); if (json) rows.push({ id, profile: p, checks: {} }); else for (const r of p) console.log(`${id.padEnd(8)} mv${r.mv} ${r.bpm} BPM (analysed ${r.anal}) · lead ${r.leadNotes} notes range ${r.range} st mean ${r.mean} · chord roots ${r.roots} · pc L1 vs prev ${r.pcL1 === undefined ? '—' : r.pcL1} · base pulse ${r.basePulse}`); } }
  if (what.startsWith('ev:')) { const ev = what.slice(3); doSfx([{ id: what, name: ev, calls: [{ t: 0.02, fn: (A) => A.onEvent(ev, fakeSim()) }], len: 3, pitched: false, kind: 'fx' }]); }
  if (!['all', 'pieces', 'sfx', 'inst', 'colours'].includes(what) && !/^(sfx|inst|ev|profile):/.test(what)) doPieces([what]);
  const bad = rows.filter((r) => !ok(r.checks));
  if (json) console.log(JSON.stringify(rows, null, 1));
  else { console.log(`\n${rows.length - bad.length} / ${rows.length} ✓` + (bad.length ? '   ✗ ' + bad.map((r) => r.id + ' (' + mark(r.checks) + ')').join(' · ') : '')); if (wdir) console.log('wav → ' + wdir); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(2); });
