/* WB.synth — the game's own instruments and mixer, all by formula (docs/CONTRACT.md §music, docs/api/music.md).
   Pure, deterministic, DOM-free, no WebAudio: it fills Float32Arrays; the audio owner plays them. Owner: compose.

   WB.synth.stream(compiled, sr) → {frames, stems, loop, pos, render(outL[], outR[], n) → n, seek(frame)}
     compiled = WB.score.compile(piece) (notes in seconds + mix). Output is bit-identical whatever the block sizes:
     every voice, effect and gain runs per sample; note starts, steals and idle switches happen on exact frames.
   Instruments (n.inst): zither (Karplus–Strong: pick position, damping, body, slides) · flute (sine core + breath
     through a resonator, chiff, late vibrato) · chime (wind bell: free-bar partials) · bell (low struck bell) ·
     bowed (band-limited saw, formant, vibrato) · pad · sub · handdrum · lowdrum · block (梆子) · shaker.
   Bus per stem: dry → plate-like FDN reverb (8 lines) → width; master: linked compressor + peak limiter
   (one gain applied to every stem, so the stems still sum to the mix). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const TAU = Math.PI * 2;
const STEMS = ['base', 'drums', 'lead', 'bells', 'shine'];
const CEIL = 0.8;                        // −1.9 dBFS: the limiter's ceiling ([audio] 6d: was 0.85 — the ear measured inter-sample peaks up to −0.8 dBTP)
const SN = 4096, SIN = new Float32Array(SN + 1);
for (let i = 0; i <= SN; i++) SIN[i] = Math.sin(TAU * i / SN);
/** sine of a phase in cycles (≥ 0), table + linear interpolation */
function sn(p) { const x = (p - Math.floor(p)) * SN, i = x | 0; return SIN[i] + (SIN[i + 1] - SIN[i]) * (x - i); }
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
/** xorshift32 → [-1, 1) */
function noiser(seed) { let s = (seed >>> 0) || 0x9e3779b9; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; }

// one table of instrument levels (linear), set so a mezzo note of each sits at a similar loudness
const LEVEL = { zither: 1.2, flute: 0.21, chime: 0.26, bell: 0.23, bowed: 0.104, pad: 0.30, sub: 0.30, handdrum: 0.34, lowdrum: 0.30, block: 0.44, shaker: 0.30 };

// ---------------------------------------------------------------- voices
// Every voice: constructor(sr, note, seed) · render(L, R, a, b) adds into stem buffers · done · kill() (fast fade)
class Voice {
  init(n, sr) {
    this.sr = sr; this.k = 0; this.done = false; this.fade = 1; this.fadeK = 1;
    const p = clamp(n.pan || 0, -1, 1), g = LEVEL[n.inst] * (n.gain || 1);
    this.gl = g * Math.cos((p + 1) * Math.PI / 4); this.gr = g * Math.sin((p + 1) * Math.PI / 4);
    this.off = Math.max(1, Math.round((n.dur || 0.2) * sr));
  }
  kill() { this.fadeK = Math.exp(-1 / (0.006 * this.sr)); }
}

const POOL = [];
function getBuf() { const b = POOL.pop(); if (b) { b.fill(0); return b; } return new Float32Array(4096); }

class Zither extends Voice {
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const f = mtof(n.midi), vel = clamp(n.vel, 0.05, 1.2), R = noiser(seed);
    this.buf = getBuf(); this.w = 0;
    this.S = 0.18 + 0.3 * (1 - Math.min(1, vel));                 // loop lowpass: softer pluck → darker
    this.Dt = Math.min(4000, sr / f - this.S);
    this.dd = n.orn === 1 ? this.Dt * (Math.pow(2, 2 / 12) - 1) : 0;  // slide up a whole step
    this.ddk = Math.exp(-1 / (0.075 * sr));
    const t60 = clamp(5.5 * Math.pow(2, -(n.midi - 50) / 16), 0.8, 6);
    this.g = Math.pow(10, -3 / (t60 * f)); this.gOff = Math.pow(10, -3 / (0.14 * f)); this.damp = !!n.damp;
    // excitation: noise → brightness lowpass → pick-position comb, written into the loop
    const N = Math.max(2, Math.round(this.Dt + this.dd)), P = Math.max(1, Math.round(N * (0.12 + 0.06 * ((seed >>> 3) & 7) / 7)));
    const e = new Float32Array(N + P); let lp = 0, peak = 1e-9; const a = 0.12 + 0.7 * Math.min(1, vel);
    for (let i = 0; i < N + P; i++) { lp += a * (R() - lp); e[i] = lp; }
    for (let i = 0; i < N; i++) { const v = e[i + P] - e[i]; this.buf[(4096 - N + i) & 4095] = v; if (Math.abs(v) > peak) peak = Math.abs(v); }
    const sc = vel / peak; for (let i = 0; i < N; i++) this.buf[(4096 - N + i) & 4095] *= sc;
    this.prev = 0; this.env = 1;
    // body: one resonator (≈ 300 Hz) mixed under the string
    const bf = 300, r = 0.985, bw = TAU * bf / sr; this.b0 = (1 - r) * 2 * Math.sin(bw); this.b1 = 2 * r * Math.cos(bw); this.b2 = -r * r; this.y1 = 0; this.y2 = 0;
  }
  render(L, R, a, b) {
    const buf = this.buf, S = this.S, gl = this.gl, gr = this.gr;
    let w = this.w, prev = this.prev, k = this.k, dd = this.dd, env = this.env, fade = this.fade, y1 = this.y1, y2 = this.y2;
    for (let i = a; i < b; i++, k++) {
      const D = this.Dt + dd; dd *= this.ddk;
      const rp = w - D, ri = Math.floor(rp), fr = rp - ri;
      const v = buf[ri & 4095] + (buf[(ri + 1) & 4095] - buf[ri & 4095]) * fr;
      const g = (this.damp && k > this.off) ? this.gOff : this.g;
      const y = g * ((1 - S) * v + S * prev); prev = v;
      buf[w & 4095] = y; w++;
      const body = this.b0 * y + this.b1 * y1 + this.b2 * y2; y2 = y1; y1 = body;
      let s = y + 0.5 * body;
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      const ab = s < 0 ? -s : s; env = ab > env ? ab : env * 0.9995;
      if (env < 1e-4 && k > 2000) { this.done = true; POOL.push(buf); this.buf = null; break; }
    }
    this.w = w; this.prev = prev; this.k = k; this.dd = dd; this.env = env; this.fade = fade; this.y1 = y1; this.y2 = y2;
  }
}

class Flute extends Voice {
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2);
    this.f = mtof(n.midi); this.ph = 0; this.vp = ((seed >>> 4) & 255) / 256; this.ns = (seed | 0) || 1;
    this.h2 = 0.10 + 0.22 * vel; this.h3 = 0.03 + 0.08 * vel; this.br = 0.10 + 0.06 * (1 - vel);
    this.e = 0; this.ka = 1 - Math.exp(-1 / ((0.07 - 0.04 * Math.min(1, vel)) * sr)); this.kr = 1 - Math.exp(-6.9 / (0.45 * sr));
    this.scoop = n.orn === 1 ? -0.11 : -0.018; this.sk = Math.exp(-1 / ((n.orn === 1 ? 0.07 : 0.035) * sr));
    this.chiff = 0.30 * vel; this.ck = Math.exp(-1 / (0.018 * sr)); this.cp = 0;
    const r = 0.996, w = TAU * this.f / sr; this.a0 = (1 - r) * 2 * Math.sin(w); this.a1 = 2 * r * Math.cos(w); this.a2 = -r * r; this.y1 = 0; this.y2 = 0;
    this.vd0 = Math.round(0.28 * sr); this.vd1 = 0.5 * sr; const vw = TAU * (5.2 + ((seed >>> 9) & 7) * 0.08) / sr; this.vrc = Math.cos(vw); this.vrs = Math.sin(vw); this.vc = 1; this.vs = 0;
    this.inv = 1 / sr;
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv;
    const vrc = this.vrc, vrs = this.vrs, h2 = this.h2, h3 = this.h3;
    let k = this.k, ph = this.ph, e = this.e, sc = this.scoop, ch = this.chiff, cp = this.cp, y1 = this.y1, y2 = this.y2, vc = this.vc, vs = this.vs, fade = this.fade, ns = this.ns;
    for (let i = a; i < b; i++, k++) {
      const vd = k > this.vd0 ? Math.min(1, (k - this.vd0) / this.vd1) * 0.0065 : 0;
      const t = vc * vrc - vs * vrs; vs = vc * vrs + vs * vrc; vc = t;
      ph += this.f * (1 + vd * vs + sc) * inv; sc *= this.sk; if (ph >= 1) ph -= 1;
      let x = ph * SN, j = x | 0; const s1 = SIN[j] + (SIN[j + 1] - SIN[j]) * (x - j);
      x = (ph < 0.75 ? ph + 0.25 : ph - 0.75) * SN; j = x | 0; const c1 = SIN[j] + (SIN[j + 1] - SIN[j]) * (x - j);
      const core = s1 * (1 + 2 * h2 * c1 + h3 * (3 - 4 * s1 * s1));
      ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5; const nz = ns * 4.656612873077393e-10;
      const y = this.a0 * nz + this.a1 * y1 + this.a2 * y2; y2 = y1; y1 = y;
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr);
      const c = ch * (nz - cp); cp = nz; ch *= this.ck;
      let s = e * (0.8 * core + this.br * (y * 6 + 0.25 * nz)) + c;
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.ph = ph; this.e = e; this.scoop = sc; this.chiff = ch; this.cp = cp; this.y1 = y1; this.y2 = y2; this.vc = vc; this.vs = vs; this.fade = fade; this.ns = ns;
  }
}

// struck partials (complex rotation per partial): chime = free bar (wind bell), bell = low struck bell, gong-ish
const MODAL = {
  chime: { r: [1, 2.756, 5.404, 8.933], a: [1, 0.55, 0.28, 0.12], t: [3.2, 1.5, 0.7, 0.35], beat: 0.9, click: 0.25 },
  bell: { r: [0.5, 1, 1.183, 1.506, 2.0, 2.514, 3.011], a: [0.5, 0.8, 0.35, 0.25, 0.55, 0.18, 0.12], t: [7, 4.5, 3.5, 3, 2.4, 1.4, 1], beat: 0.6, click: 0.15 },
};
class Modal extends Voice {
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const M = MODAL[n.inst], f0 = mtof(n.midi), vel = clamp(n.vel, 0.05, 1.2), np = M.r.length;
    this.n = 0; this.life = new Float64Array(np * 2); this.c = new Float64Array(np * 2); this.s = new Float64Array(np * 2); this.rc = new Float64Array(np * 2); this.rs = new Float64Array(np * 2); this.amp = new Float64Array(np * 2);
    const ring = n.ring || 1;
    for (let p = 0; p < np; p++) for (let d = 0; d < (p ? 1 : 2); d++) {
      const f = f0 * M.r[p] + (d ? M.beat * (1 + 0.3 * p) : 0);
      if (f > 0.45 * sr) continue;
      const j = this.n++, dec = Math.exp(-6.9 / (M.t[p] * ring * sr)), w = TAU * f / sr;
      this.rc[j] = dec * Math.cos(w); this.rs[j] = dec * Math.sin(w); this.c[j] = 1; this.s[j] = 0; this.life[j] = M.t[p] * ring * sr; // partials: longest first
      this.amp[j] = M.a[p] * (p ? 1 : d ? 0.45 : 0.55) * vel * (p ? 0.4 + 0.6 * Math.min(1, vel) : 1) * (p && n.soft ? n.soft : 1); // [audio] soft: upper partials × soft (sfx only; pieces never set it)
    }
    this.R = noiser(seed); this.click = M.click * vel; this.ck = Math.exp(-1 / (0.003 * sr)); this.cp = 0; this.env = 1;
  }
  render(L, R, a, b) {
    const c = this.c, s = this.s, rc = this.rc, rs = this.rs, amp = this.amp, gl = this.gl, gr = this.gr, life = this.life;
    let n = this.n;
    let k = this.k, cl = this.click, cp = this.cp, fade = this.fade;
    for (let i = a; i < b; i++, k++) {
      let v = 0;
      for (let j = 0; j < n; j++) { const cj = c[j], sj = s[j]; c[j] = cj * rc[j] - sj * rs[j]; s[j] = cj * rs[j] + sj * rc[j]; v += sj * amp[j]; }
      if (cl > 1e-5) { const z = this.R(); v += cl * (z - cp); cp = z; cl *= this.ck; }
      fade *= this.fadeK; v *= fade;
      L[i] += v * gl; R[i] += v * gr;
      if ((k & 255) === 0) { while (n > 0 && k > life[n - 1]) n--; if (n === 0 || fade < 1e-4) { this.done = true; break; } } // a partial past −60 dB leaves
    }
    this.k = k; this.click = cl; this.cp = cp; this.fade = fade; this.n = n;
  }
}

class Bowed extends Voice {
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2);
    this.f = mtof(n.midi); this.ph = 0; this.inv = 1 / sr; this.vp = ((seed >>> 4) & 255) / 256;
    this.lc = 1 - Math.exp(-TAU * Math.min(0.45 * sr, this.f * (3 + 7 * Math.min(1, vel))) / sr); this.lp = 0;
    this.e = 0; this.ka = 1 - Math.exp(-1 / (0.09 * sr)); this.kr = 1 - Math.exp(-6.9 / (0.6 * sr));
    this.sl = n.orn === 1 ? -0.11 : -0.02; this.sk = Math.exp(-1 / (0.09 * sr));
    const r = 0.97, w = TAU * 1100 / sr; this.a0 = (1 - r) * 2 * Math.sin(w); this.a1 = 2 * r * Math.cos(w); this.a2 = -r * r; this.y1 = 0; this.y2 = 0;
    this.vd0 = Math.round(0.2 * sr); this.vRate = 5.6 / sr;
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv, lc = this.lc;
    let k = this.k, ph = this.ph, e = this.e, sl = this.sl, y1 = this.y1, y2 = this.y2, vp = this.vp, fade = this.fade, lp = this.lp;
    for (let i = a; i < b; i++, k++) {
      vp += this.vRate;
      const vd = k > this.vd0 ? Math.min(1, (k - this.vd0) * inv * 2) * 0.008 : 0;
      const dt = this.f * (1 + vd * sn(vp) + sl) * inv; sl *= this.sk; ph += dt; if (ph >= 1) ph -= 1;
      let v = 2 * ph - 1;                                   // polyBLEP sawtooth
      if (ph < dt) { const t = ph / dt; v -= t + t - t * t - 1; } else if (ph > 1 - dt) { const t = (ph - 1) / dt; v -= t * t + t + t + 1; }
      lp += lc * (1.57 * v - lp); v = lp;
      const y = this.a0 * v + this.a1 * y1 + this.a2 * y2; y2 = y1; y1 = y;
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr);
      let s = e * (0.55 * v + 0.8 * y);
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.ph = ph; this.e = e; this.sl = sl; this.y1 = y1; this.y2 = y2; this.vp = vp; this.fade = fade; this.lp = lp;
  }
}

class Pad extends Voice {
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const f = mtof(n.midi), w1 = TAU * f * Math.pow(2, -6 / 1200) / sr, w2 = TAU * f * Math.pow(2, 6 / 1200) / sr, a1 = TAU * ((seed >>> 3) & 1023) / 1024, a2 = TAU * ((seed >>> 13) & 1023) / 1024;
    this.r1c = Math.cos(w1); this.r1s = Math.sin(w1); this.r2c = Math.cos(w2); this.r2s = Math.sin(w2);
    this.c1 = Math.cos(a1); this.s1 = Math.sin(a1); this.c2 = Math.cos(a2); this.s2 = Math.sin(a2);
    this.e = 0; this.ka = 1 - Math.exp(-1 / ((n.att || 0.45) * sr)); this.kr = 1 - Math.exp(-6.9 / ((n.rel || 0.9) * 2.5 * sr)); // −60 dB 2.5·rel after the note
    this.lp = 0; this.lc = 1 - Math.exp(-TAU * Math.min(0.4 * sr, f * (2.2 + 2 * clamp(n.vel, 0, 1.2))) / sr); this.lp2 = 0;
    this.vel = clamp(n.vel, 0.05, 1.2); const lw = TAU * 0.13 / sr; this.lrc = Math.cos(lw); this.lrs = Math.sin(lw); this.lcs = 1; this.lsn = 0;
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, lc = this.lc, vel = this.vel, r1c = this.r1c, r1s = this.r1s, r2c = this.r2c, r2s = this.r2s, lrc = this.lrc, lrs = this.lrs;
    let k = this.k, c1 = this.c1, s1 = this.s1, c2 = this.c2, s2 = this.s2, e = this.e, lp = this.lp, lp2 = this.lp2, lcs = this.lcs, lsn = this.lsn, fade = this.fade;
    for (let i = a; i < b; i++, k++) {
      let t = c1 * r1c - s1 * r1s; s1 = c1 * r1s + s1 * r1c; c1 = t;
      t = c2 * r2c - s2 * r2s; s2 = c2 * r2s + s2 * r2c; c2 = t;
      lp += lc * (s1 * (1 + 0.8 * c1) - lp); lp2 += lc * (s2 * (1 + 0.8 * c2) - lp2);
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr);
      t = lcs * lrc - lsn * lrs; lsn = lcs * lrs + lsn * lrc; lcs = t;
      const br = e * vel * (0.9 + 0.1 * lsn) * fade; fade *= this.fadeK;
      L[i] += (lp * 0.75 + lp2 * 0.25) * br * gl; R[i] += (lp2 * 0.75 + lp * 0.25) * br * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.c1 = c1; this.s1 = s1; this.c2 = c2; this.s2 = s2; this.e = e; this.lp = lp; this.lp2 = lp2; this.lcs = lcs; this.lsn = lsn; this.fade = fade;
  }
}

class Sub extends Voice {
  constructor(sr, n) {
    super(); this.init(n, sr);
    const w = TAU * mtof(n.midi) / sr; this.rc = Math.cos(w); this.rs = Math.sin(w); this.c = 1; this.s = 0; this.vel = clamp(n.vel, 0.05, 1.2);
    this.e = 0; this.ka = 1 - Math.exp(-1 / (0.006 * sr)); this.kr = 1 - Math.exp(-6.9 / (0.3 * sr)); this.d = 1; this.dk = Math.exp(-1 / (0.35 * sr));
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, vel = this.vel, rc = this.rc, rs = this.rs;
    let k = this.k, c = this.c, sn1 = this.s, e = this.e, d = this.d, fade = this.fade;
    for (let i = a; i < b; i++, k++) {
      const t = c * rc - sn1 * rs; sn1 = c * rs + sn1 * rc; c = t;
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr); d *= this.dk;
      const x = sn1 * (1 + 2 * (0.22 + 0.25 * d * vel) * c + 0.08 * (3 - 4 * sn1 * sn1));
      const s = e * (0.72 + 0.28 * d) * vel * x * fade; fade *= this.fadeK;
      L[i] += s * gl; R[i] += s * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.c = c; this.s = sn1; this.e = e; this.d = d; this.fade = fade;
  }
}

// drums: one class, three shapes (membrane with pitch fall · wooden block · shaker)
class Drum extends Voice {
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2), kind = n.inst; this.kind = kind; this.ns = (seed | 0) || 1; this.vel = vel; this.inv = 1 / sr;
    if (kind === 'lowdrum') { this.f = mtof(n.midi || 38); this.sw = 1.2; this.swk = Math.exp(-1 / (0.035 * sr)); this.dk = Math.exp(-1 / ((0.28 + 0.22 * vel) * sr)); this.m2 = 0.25; this.nz = 0.18 * vel; this.nk = Math.exp(-1 / (0.02 * sr)); }
    else if (kind === 'handdrum') { this.f = mtof(n.midi || 55); this.sw = 0.5; this.swk = Math.exp(-1 / (0.018 * sr)); this.dk = Math.exp(-1 / ((0.12 + 0.08 * vel) * sr)); this.m2 = 0.45; this.nz = 0.55 * vel * vel; this.nk = Math.exp(-1 / (0.012 * sr)); }
    else if (kind === 'block') { this.f = mtof(n.midi || 79); this.sw = 0.02; this.swk = Math.exp(-1 / (0.005 * sr)); this.dk = Math.exp(-1 / (0.045 * sr)); this.m2 = 0.5; this.nz = 0.25; this.nk = Math.exp(-1 / (0.002 * sr)); }
    else { this.f = 0; this.dk = Math.exp(-1 / ((0.035 + 0.04 * vel) * sr)); this.nz = 1; this.nk = this.dk; this.ak = 1 - Math.exp(-1 / (0.006 * sr)); this.a = 0; }
    this.ph = 0; this.ph2 = 0; this.d = 1; this.d2 = 1; this.d2k = this.dk * this.dk; this.n1 = 0; this.hp = 0;
    if (n.soft) this.m2 *= n.soft; // [audio] sfx only
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv, vel = this.vel;
    let k = this.k, ph = this.ph, ph2 = this.ph2, d = this.d, d2 = this.d2, na = this.nz, sw = this.sw, n1 = this.n1, fade = this.fade, ns = this.ns;
    for (let i = a; i < b; i++, k++) {
      let s;
      ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5; const z = ns * 4.656612873077393e-10;
      if (this.f) {
        const f = this.f * (1 + sw); sw *= this.swk;
        ph += f * inv; ph2 += f * 1.593 * inv; if (ph >= 1) ph -= 1; if (ph2 >= 1) ph2 -= 1;
        let x = ph * SN, j = x | 0; const a1 = SIN[j] + (SIN[j + 1] - SIN[j]) * (x - j);
        x = ph2 * SN; j = x | 0; const a2 = SIN[j] + (SIN[j + 1] - SIN[j]) * (x - j);
        s = vel * (d * a1 + this.m2 * d2 * a2) + na * (z - n1);
        d *= this.dk; d2 *= this.d2k; na *= this.nk;
      } else {                                        // shaker: high-passed noise, short swell
        this.a += (1 - this.a) * this.ak;
        s = vel * this.a * d * (z - n1); d *= this.dk;
      }
      n1 = z;
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      if (d < 1e-4) { this.done = true; break; }
    }
    this.k = k; this.ph = ph; this.ph2 = ph2; this.d = d; this.d2 = d2; this.nz = na; this.sw = sw; this.n1 = n1; this.fade = fade; this.ns = ns;
  }
}

const MAKERS = { zither: Zither, flute: Flute, chime: Modal, bell: Modal, bowed: Bowed, pad: Pad, sub: Sub, handdrum: Drum, lowdrum: Drum, block: Drum, shaker: Drum };
const INSTRUMENTS = Object.keys(MAKERS);

// ---------------------------------------------------------------- bus
const FDN_MS = [29.7, 37.1, 41.1, 43.7, 53.0, 59.9, 67.7, 73.1];
class Reverb {
  constructor(sr, t60, damp) {
    const len = this.len = Int32Array.from(FDN_MS, (ms) => Math.round(ms * sr / 1000));
    this.off = new Int32Array(8); let o = 0; for (let j = 0; j < 8; j++) { this.off[j] = o; o += len[j]; }
    this.buf = new Float32Array(o); this.w = new Int32Array(8);
    this.g = Float64Array.from(len, (l) => Math.pow(10, -3 * l / (t60 * sr))); this.lp = new Float64Array(8); this.o = new Float64Array(8);
    this.dc = 1 - Math.exp(-TAU * damp / sr); this.pre = new Float32Array(Math.round(0.018 * sr)); this.pw = 0; this.inlp = 0;
    this.quiet = 0; this.idle = true; this.maxLen = Math.max(...len) * 3 + this.pre.length;
  }
  /** In place over [0, n): L/R += wet (send from the dry mid), then stereo width. Idle (all state zero) and silent input → untouched. */
  process(L, R, n, send, width) {
    const B = this.buf, len = this.len, off = this.off, lp = this.lp, dc = this.dc, g = this.g, pre = this.pre, pl = pre.length, W = this.w;
    const o0 = off[0], o1 = off[1], o2 = off[2], o3 = off[3], o4 = off[4], o5 = off[5], o6 = off[6], o7 = off[7];
    const n0 = len[0], n1 = len[1], n2 = len[2], n3 = len[3], n4 = len[4], n5 = len[5], n6 = len[6], n7 = len[7];
    const g0 = g[0], g1 = g[1], g2 = g[2], g3 = g[3], g4 = g[4], g5 = g[5], g6 = g[6], g7 = g[7];
    let w0 = W[0], w1 = W[1], w2 = W[2], w3 = W[3], w4 = W[4], w5 = W[5], w6 = W[6], w7 = W[7];
    let l0 = lp[0], l1 = lp[1], l2 = lp[2], l3 = lp[3], l4 = lp[4], l5 = lp[5], l6 = lp[6], l7 = lp[7];
    let pw = this.pw, inlp = this.inlp, quiet = this.quiet, idle = this.idle;
    for (let i = 0; i < n; i++) {
      let l = L[i], r = R[i];
      if (idle) { if (l === 0 && r === 0) continue; idle = false; quiet = 0; }
      const x = (l + r) * 0.5 * send, xd = pre[pw]; pre[pw] = x; pw = pw + 1 === pl ? 0 : pw + 1;
      inlp += 0.5 * (xd - inlp);
      l0 += dc * (B[o0 + w0] - l0); l1 += dc * (B[o1 + w1] - l1); l2 += dc * (B[o2 + w2] - l2); l3 += dc * (B[o3 + w3] - l3);
      l4 += dc * (B[o4 + w4] - l4); l5 += dc * (B[o5 + w5] - l5); l6 += dc * (B[o6 + w6] - l6); l7 += dc * (B[o7 + w7] - l7);
      const y0 = l0 * g0, y1 = l1 * g1, y2 = l2 * g2, y3 = l3 * g3, y4 = l4 * g4, y5 = l5 * g5, y6 = l6 * g6, y7 = l7 * g7;
      const h = inlp - (y0 + y1 + y2 + y3 + y4 + y5 + y6 + y7) * 0.25;   // Householder feedback + input
      B[o0 + w0] = y0 + h; B[o1 + w1] = y1 + h; B[o2 + w2] = y2 + h; B[o3 + w3] = y3 + h;
      B[o4 + w4] = y4 + h; B[o5 + w5] = y5 + h; B[o6 + w6] = y6 + h; B[o7 + w7] = y7 + h;
      if (++w0 === n0) w0 = 0; if (++w1 === n1) w1 = 0; if (++w2 === n2) w2 = 0; if (++w3 === n3) w3 = 0;
      if (++w4 === n4) w4 = 0; if (++w5 === n5) w5 = 0; if (++w6 === n6) w6 = 0; if (++w7 === n7) w7 = 0;
      const oL = (y0 - y2 + y4 - y6 + 0.5 * (y1 - y7)) * 0.35, oR = (y1 - y3 + y5 - y7 + 0.5 * (y2 - y4)) * 0.35;
      l += oL; r += oR;
      const M = 0.5 * (l + r), S = 0.5 * (l - r) * width; L[i] = M + S; R[i] = M - S;
      if ((oL < 0 ? -oL : oL) + (x < 0 ? -x : x) < 1e-6) {
        if (++quiet > this.maxLen) { this.clear(); w0 = w1 = w2 = w3 = w4 = w5 = w6 = w7 = 0; l0 = l1 = l2 = l3 = l4 = l5 = l6 = l7 = 0; pw = 0; inlp = 0; quiet = 0; idle = true; }
      } else quiet = 0;
    }
    W[0] = w0; W[1] = w1; W[2] = w2; W[3] = w3; W[4] = w4; W[5] = w5; W[6] = w6; W[7] = w7;
    lp[0] = l0; lp[1] = l1; lp[2] = l2; lp[3] = l3; lp[4] = l4; lp[5] = l5; lp[6] = l6; lp[7] = l7;
    this.pw = pw; this.inlp = inlp; this.quiet = quiet; this.idle = idle;
  }
  clear() { this.buf.fill(0); this.pre.fill(0); this.lp.fill(0); this.w.fill(0); this.pw = 0; this.inlp = 0; this.idle = true; this.quiet = 0; }
}

const STEM_MIX = { base: { rev: 0.22, width: 1.0 }, drums: { rev: 0.10, width: 0.8 }, lead: { rev: 0.30, width: 1.0 }, bells: { rev: 0.50, width: 1.3 }, shine: { rev: 0.45, width: 1.35 } };

// ---------------------------------------------------------------- stream
const BLK = 512;
/** compiled: {notes:[{t, dur, inst, stem (index), midi, vel, pan, orn, damp, ring, att, rel, poly, track}], frames? , dur, tail,
    loop?: {t0, t1}, gain (dB), mix?: {stem: {rev, width}}, reverb?: {t60, damp}} */
function stream(cp, sr) {
  const NS = STEMS.length, notes = cp.loop ? cp.notes.filter((n) => n.t < cp.loop.t1) : cp.notes, nn = notes.length;
  const nf = new Float64Array(nn); for (let i = 0; i < nn; i++) nf[i] = Math.round(notes[i].t * sr);
  const loop = cp.loop ? { f0: Math.round(cp.loop.t0 * sr), f1: Math.round(cp.loop.t1 * sr) } : null;
  const frames = loop ? loop.f1 : Math.round((cp.dur + (cp.tail || 0)) * sr);
  const rv = cp.reverb || {}, mix = STEMS.map((s) => Object.assign({}, STEM_MIX[s], (cp.mix || {})[s]));
  const dryL = [], dryR = [], rev = [], voices = [];
  for (let s = 0; s < NS; s++) { dryL.push(new Float32Array(BLK)); dryR.push(new Float32Array(BLK)); rev.push(new Reverb(sr, rv.t60 || 2.6, rv.damp || 5200)); voices.push([]); }
  const master = Math.pow(10, (cp.gain || 0) / 20);
  const atk = 1 - Math.exp(-1 / (0.008 * sr)), relc = 1 - Math.exp(-1 / (0.25 * sr)), limRel = 1 - Math.exp(-1 / (0.12 * sr));
  const THR = 0.32, EXPO = 1 / 2.2 - 1, mixL = new Float32Array(BLK), mixR = new Float32Array(BLK), gainBuf = new Float32Array(BLK);
  let pos = 0, ni = 0, pass = 0, env = 0, lim = 1, gc = 1, seedBase = (cp.seed >>> 0) || 1;
  const byTrack = new Map();

  function nextFrame() { // absolute frame of the next note to start, Infinity if none
    if (ni < nn) return nf[ni] + pass * (loop ? loop.f1 - loop.f0 : 0);
    if (loop) return nextPassStart();
    return Infinity;
  }
  function nextPassStart() { let j = 0; while (j < nn && nf[j] < loop.f0) j++; return j < nn ? nf[j] + (pass + 1) * (loop.f1 - loop.f0) : Infinity; }
  function startDue(f) {
    for (;;) {
      if (ni >= nn) { if (!loop) return; let j = 0; while (j < nn && nf[j] < loop.f0) j++; if (j >= nn) return; pass++; ni = j; }
      const fn = nf[ni] + pass * (loop ? loop.f1 - loop.f0 : 0);
      if (fn > f) return;
      if (fn === f) spawn(notes[ni], ni);
      ni++;
    }
  }
  function spawn(n, uid) {
    const st = n.stem, list = voices[st];
    let tv = byTrack.get(n.track); if (!tv) byTrack.set(n.track, tv = []);
    for (let j = tv.length - 1; j >= 0; j--) if (tv[j].done) tv.splice(j, 1);
    const cap = n.poly || 8; while (tv.length >= cap) tv.shift().kill();
    const v = new MAKERS[n.inst](sr, n, (Math.imul(uid + 1, 2654435761) ^ seedBase) >>> 0);
    list.push(v); tv.push(v);
  }

  function block(oL, oR, o, n) { // n ≤ BLK frames into the out arrays at offset o; note starts only at frame 0 of a block
    const sumL = mixL, sumR = mixR; sumL.fill(0, 0, n); sumR.fill(0, 0, n);
    for (let s = 0; s < NS; s++) {
      const L = dryL[s], R = dryR[s], list = voices[s];
      L.fill(0, 0, n); R.fill(0, 0, n);
      const had = list.length;
      for (let j = 0; j < had; j++) list[j].render(L, R, 0, n);
      let w = 0; for (let j = 0; j < had; j++) if (!list[j].done) list[w++] = list[j]; list.length = w;
      if (had || !rev[s].idle) rev[s].process(L, R, n, mix[s].rev, mix[s].width); // idle reverb + no voices = silence
      for (let i = 0; i < n; i++) { sumL[i] += L[i]; sumR[i] += R[i]; }
    }
    const G = gainBuf;
    for (let i = 0; i < n; i++) {
      const sl = sumL[i] * master, sr2 = sumR[i] * master;
      const x = Math.max(sl < 0 ? -sl : sl, sr2 < 0 ? -sr2 : sr2);
      env += (x - env) * (x > env ? atk : relc);
      if (((pos + i) & 15) === 0) gc = env > THR ? Math.exp(EXPO * Math.log(env / THR)) : 1; // control rate, on absolute frames
      const y = x * gc;
      lim += (1 - lim) * limRel;
      if (y * lim > CEIL) lim = CEIL / y;
      G[i] = master * gc * lim;
    }
    for (let s = 0; s < NS; s++) { const L = dryL[s], R = dryR[s], A = oL[s], B = oR[s]; for (let i = 0; i < n; i++) { A[o + i] = L[i] * G[i]; B[o + i] = R[i] * G[i]; } }
  }

  const me = {
    frames, stems: STEMS.slice(), loop, sampleRate: sr,
    get pos() { return pos; },
    /** Render the next n frames into outL[k], outR[k] (one Float32Array per stem, length ≥ n). Returns frames rendered
        (< n only at the end of a non-loop piece; the rest is zeroed). */
    render(outL, outR, n) {
      let done = 0;
      while (done < n) {
        if (!loop && pos >= frames) { for (let s = 0; s < NS; s++) { outL[s].fill(0, done, n); outR[s].fill(0, done, n); } return done; }
        startDue(pos);
        let m = Math.min(n - done, BLK);
        const nx = nextFrame(); if (nx - pos < m) m = nx - pos;
        if (!loop && frames - pos < m) m = frames - pos;
        if (m <= 0) m = 1;
        block(outL, outR, done, m);
        pos += m; done += m;
      }
      return done;
    },
    /** Jump to frame f (snap to the bar line chosen by the caller). Effects restart clean; notes already sounding
        at f (pads, long tones, ringing strings started < 4 s before) re-enter (with their own attack). Deterministic. */
    seek(f) {
      f = Math.max(0, Math.round(f)); if (!loop) f = Math.min(f, frames);
      for (let s = 0; s < NS; s++) { voices[s].length = 0; rev[s].clear(); }
      byTrack.clear(); env = 0; lim = 1; gc = 1;
      let fl = f; pass = 0;
      if (loop && f >= loop.f1) { pass = Math.floor((f - loop.f0) / (loop.f1 - loop.f0)); fl = f - pass * (loop.f1 - loop.f0); }
      ni = 0; while (ni < nn && nf[ni] < fl) {
        const nt = notes[ni], end = nf[ni] + Math.round(Math.max(nt.dur, MAKERS[nt.inst] === Zither || MAKERS[nt.inst] === Modal ? 1.5 : 0) * sr);
        if (end > fl + 0.05 * sr && fl - nf[ni] < 4 * sr && (!loop || pass === 0 || nf[ni] >= loop.f0)) spawn(Object.assign({}, nt, { dur: Math.max(0.05, (end - fl) / sr) }), ni);
        ni++;
      }
      pos = f;
    },
  };
  return me;
}

/** Whole render to stereo stems + mix (tests, tools). → {L:[Float32Array per stem], R:[…], mixL, mixR, frames} */
function renderAll(cp, sr, opts) {
  opts = opts || {}; const st = stream(cp, sr), frames = opts.frames || st.frames, NS = STEMS.length, B = opts.block || 4096;
  const L = [], R = []; for (let s = 0; s < NS; s++) { L.push(new Float32Array(frames)); R.push(new Float32Array(frames)); }
  const bl = [], br = []; for (let s = 0; s < NS; s++) { bl.push(new Float32Array(B)); br.push(new Float32Array(B)); }
  for (let f = 0; f < frames; f += B) {
    const n = Math.min(B, frames - f); st.render(bl, br, n);
    for (let s = 0; s < NS; s++) { L[s].set(bl[s].subarray(0, n), f); R[s].set(br[s].subarray(0, n), f); }
  }
  const mixL = new Float32Array(frames), mixR = new Float32Array(frames), on = opts.stems || STEMS.map(() => 1);
  for (let s = 0; s < NS; s++) if (on[s]) { const a = L[s], b = R[s], g = on[s]; for (let i = 0; i < frames; i++) { mixL[i] += a[i] * g; mixR[i] += b[i] * g; } }
  return { L, R, mixL, mixR, frames, sr };
}

/** Integrated loudness, BS.1770-style (K-weighting, 400 ms blocks, −70 / −10 LU gates). → LUFS (−Infinity for silence) */
function loudness(L, R, sr) {
  const kw = (x) => {
    const y = new Float64Array(x.length);
    // stage 1: high shelf +4 dB above ≈ 1.7 kHz; stage 2: high-pass ≈ 38 Hz (RLB); coefficients by bilinear design
    const sh = biq('shelf', 1681.97, 0.7071752, 3.99984, sr), hp = biq('hp', 38.1355, 0.5003270, 0, sr);
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i], u = sh.b0 * v + sh.b1 * a1 + sh.b2 * a2 - sh.a1 * b1 - sh.a2 * b2; a2 = a1; a1 = v; b2 = b1; b1 = u;
      const w = hp.b0 * u + hp.b1 * c1 + hp.b2 * c2 - hp.a1 * d1 - hp.a2 * d2; c2 = c1; c1 = u; d2 = d1; d1 = w; y[i] = w;
    }
    return y;
  };
  const yl = kw(L), yr = kw(R || L), blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), z = [];
  for (let a = 0; a + blk <= yl.length; a += hop) { let s = 0; for (let i = a; i < a + blk; i++) s += yl[i] * yl[i] + yr[i] * yr[i]; z.push(s / blk); }
  const lk = (p) => -0.691 + 10 * Math.log10(p + 1e-30);
  let g = z.filter((p) => lk(p) > -70); if (!g.length) return -Infinity;
  const rel = lk(g.reduce((a, b) => a + b, 0) / g.length) - 10; g = g.filter((p) => lk(p) > rel);
  return lk(g.reduce((a, b) => a + b, 0) / g.length);
}
function biq(type, f0, Q, gainDb, sr) {
  const K = Math.tan(Math.PI * f0 / sr);
  if (type === 'hp') { const a0 = 1 + K / Q + K * K; return { b0: 1 / a0, b1: -2 / a0, b2: 1 / a0, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0 }; }
  const Vh = Math.pow(10, gainDb / 20), Vb = Math.pow(Vh, 0.4996667741545416), a0 = 1 + K / Q + K * K;
  return { b0: (Vh + Vb * K / Q + K * K) / a0, b1: 2 * (K * K - Vh) / a0, b2: (Vh - Vb * K / Q + K * K) / a0, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0 };
}

// ---------------------------------------------------------------- [composeA] additions (round 6b): reed · voice · framedrum
// Appended; the voices above are untouched, so every older piece renders bit-identically.
// reed  — a pipe (管/笙 colour): band-limited narrow pulse + a soft octave, reed formant, breath; `att` swells, `rel` cuts.
// voice — a sung vowel without words: saw source through three vowel formants, slow attack, late vibrato, breath.
// framedrum — the big frame drum: low membrane modes with a pitch fall and a skin slap (kit letter f).
function blep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; } // [composeA]
class Reed extends Voice { // [composeA]
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2); this.vel = vel;
    this.f = mtof(n.midi); this.ph = ((seed >>> 3) & 255) / 512; this.ph2 = ((seed >>> 11) & 255) / 256; this.inv = 1 / sr; this.ns = (seed | 0) || 1;
    this.lc = 1 - Math.exp(-TAU * Math.min(0.45 * sr, this.f * (2.2 + 5 * Math.min(1, vel))) / sr); this.lp = 0;
    this.e = 0; this.ka = 1 - Math.exp(-1 / ((n.att || 0.04) * sr)); this.kr = 1 - Math.exp(-6.9 / ((n.rel || 0.12) * sr));
    this.bend = n.orn === 1 ? -0.11 : -0.01; this.bk = Math.exp(-1 / ((n.orn === 1 ? 0.08 : 0.03) * sr));
    const r = 0.95, w = TAU * Math.min(0.4 * sr, 1350) / sr; this.a0 = (1 - r) * 2 * Math.sin(w); this.a1 = 2 * r * Math.cos(w); this.a2 = -r * r; this.y1 = 0; this.y2 = 0;
    const vw = TAU * 4.6 / sr; this.vrc = Math.cos(vw); this.vrs = Math.sin(vw); this.vc = 1; this.vs = 0; this.vd0 = Math.round(0.35 * sr);
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv, lc = this.lc, vrc = this.vrc, vrs = this.vrs;
    let k = this.k, ph = this.ph, ph2 = this.ph2, e = this.e, bend = this.bend, lp = this.lp, y1 = this.y1, y2 = this.y2, vc = this.vc, vs = this.vs, fade = this.fade, ns = this.ns;
    for (let i = a; i < b; i++, k++) {
      const t = vc * vrc - vs * vrs; vs = vc * vrs + vs * vrc; vc = t;
      const dt = this.f * (1 + bend + (k > this.vd0 ? 0.004 * vs : 0)) * inv; bend *= this.bk;
      ph += dt; if (ph >= 1) ph -= 1; let q = ph + 0.68; if (q >= 1) q -= 1;
      const pulse = (2 * ph - 1 - blep(ph, dt)) - (2 * q - 1 - blep(q, dt));          // narrow pulse (duty 0.32)
      ph2 += 2 * dt; if (ph2 >= 1) ph2 -= 1; const oct = 2 * ph2 - 1 - blep(ph2, 2 * dt);
      lp += lc * (pulse + 0.22 * oct - lp);
      ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5; const nz = ns * 4.656612873077393e-10;
      const y = this.a0 * (lp + 0.25 * nz) + this.a1 * y1 + this.a2 * y2; y2 = y1; y1 = y;
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr);
      let s = e * (0.6 * lp + 1.6 * y + 0.03 * nz * e);
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.ph = ph; this.ph2 = ph2; this.e = e; this.bend = bend; this.lp = lp; this.y1 = y1; this.y2 = y2; this.vc = vc; this.vs = vs; this.fade = fade; this.ns = ns;
  }
}
const VOWEL = { lo: [[330, 1, 0.985], [760, 0.5, 0.982], [2500, 0.12, 0.975]], hi: [[560, 1, 0.985], [1000, 0.6, 0.982], [2700, 0.16, 0.975]] }; // [composeA] 'u'-ish low, 'o/a' high
class Vox extends Voice { // [composeA]
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2), m = clamp((n.midi - 55) / 24, 0, 1); this.vel = vel;
    this.f = mtof(n.midi); this.ph = 0; this.inv = 1 / sr; this.ns = (seed | 0) || 1;
    this.lc = 1 - Math.exp(-TAU * Math.min(0.45 * sr, this.f * (3 + 5 * Math.min(1, vel))) / sr); this.lp = 0;
    this.e = 0; this.ka = 1 - Math.exp(-1 / ((n.att || 0.14) * sr)); this.kr = 1 - Math.exp(-6.9 / ((n.rel || 0.4) * sr));
    this.sc = n.orn === 1 ? -0.11 : -0.03; this.sk = Math.exp(-1 / ((n.orn === 1 ? 0.12 : 0.06) * sr));
    this.fa = new Float64Array(3); this.fb = new Float64Array(3); this.fc = new Float64Array(3); this.fg = new Float64Array(3); this.z1 = new Float64Array(3); this.z2 = new Float64Array(3);
    for (let j = 0; j < 3; j++) {
      const lo = VOWEL.lo[j], hi = VOWEL.hi[j], fq = Math.min(0.4 * sr, lo[0] + (hi[0] - lo[0]) * m), r = lo[2], w = TAU * fq / sr;
      this.fa[j] = (1 - r) * 2 * Math.sin(w); this.fb[j] = 2 * r * Math.cos(w); this.fc[j] = -r * r; this.fg[j] = lo[1] + (hi[1] - lo[1]) * m;
    }
    const vw = TAU * (5 + ((seed >>> 7) & 7) * 0.07) / sr; this.vrc = Math.cos(vw); this.vrs = Math.sin(vw); this.vc = 1; this.vs = 0; this.vd0 = Math.round(0.3 * sr); this.vd1 = 0.6 * sr;
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv, lc = this.lc, vrc = this.vrc, vrs = this.vrs, fa = this.fa, fb = this.fb, fc = this.fc, fg = this.fg, z1 = this.z1, z2 = this.z2;
    let k = this.k, ph = this.ph, e = this.e, sc = this.sc, lp = this.lp, vc = this.vc, vs = this.vs, fade = this.fade, ns = this.ns;
    for (let i = a; i < b; i++, k++) {
      const t = vc * vrc - vs * vrs; vs = vc * vrs + vs * vrc; vc = t;
      const vd = k > this.vd0 ? Math.min(1, (k - this.vd0) / this.vd1) * 0.011 : 0;
      const dt = this.f * (1 + vd * vs + sc) * inv; sc *= this.sk; ph += dt; if (ph >= 1) ph -= 1;
      const saw = 2 * ph - 1 - blep(ph, dt);
      ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5; const nz = ns * 4.656612873077393e-10;
      lp += lc * (saw - lp); const x = lp + 0.06 * nz;
      let y = 0;
      for (let j = 0; j < 3; j++) { const v = fa[j] * x + fb[j] * z1[j] + fc[j] * z2[j]; z2[j] = z1[j]; z1[j] = v; y += v * fg[j]; }
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr);
      let s = e * (2.2 * y + 0.18 * lp);
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.ph = ph; this.e = e; this.sc = sc; this.lp = lp; this.vc = vc; this.vs = vs; this.fade = fade; this.ns = ns;
  }
}
class FrameDrum extends Voice { // [composeA]
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2); this.vel = vel; this.inv = 1 / sr; this.ns = (seed | 0) || 1;
    this.f = mtof(n.midi || 33); this.sw = 0.7; this.swk = Math.exp(-1 / (0.05 * sr));
    this.r = [1, 1.59, 2.14, 2.65]; this.am = [1, 0.45, 0.28, 0.16]; this.ph = new Float64Array(4);
    this.d = new Float64Array(4); this.dk = new Float64Array(4);
    const T = [0.75, 0.38, 0.24, 0.16]; for (let j = 0; j < 4; j++) { this.d[j] = 1; this.dk[j] = Math.exp(-1 / (T[j] * (0.55 + 0.45 * Math.min(1, vel)) * sr)); }
    this.sl = 0.7 * vel; this.slk = Math.exp(-1 / (0.014 * sr)); this.slp = 0; this.n1 = 0;
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv, vel = this.vel, r = this.r, am = this.am, ph = this.ph, d = this.d, dk = this.dk;
    let k = this.k, sw = this.sw, sl = this.sl, slp = this.slp, fade = this.fade, ns = this.ns;
    for (let i = a; i < b; i++, k++) {
      const f = this.f * (1 + sw) * inv; sw *= this.swk;
      let s = 0;
      for (let j = 0; j < 4; j++) { let p = ph[j] + f * r[j]; if (p >= 1) p -= 1; ph[j] = p; const x = p * SN, q = x | 0; s += (SIN[q] + (SIN[q + 1] - SIN[q]) * (x - q)) * am[j] * d[j]; d[j] *= dk[j]; }
      ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5; const nz = ns * 4.656612873077393e-10;
      slp += 0.25 * (nz - slp);
      s = vel * s + sl * slp; sl *= this.slk;
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      if (d[0] < 1e-4) { this.done = true; break; }
    }
    this.k = k; this.sw = sw; this.sl = sl; this.slp = slp; this.fade = fade; this.ns = ns;
  }
}
Object.assign(MAKERS, { reed: Reed, voice: Vox, framedrum: FrameDrum }); // [composeA]
Object.assign(LEVEL, { reed: 0.09, voice: 0.13, framedrum: 0.40 }); // [composeA]
INSTRUMENTS.push('reed', 'voice', 'framedrum'); // [composeA]

// ---------------------------------------------------------------- [composeB] additions (round 6b): horn · sea · glass
// Appended; the voices above are untouched, so every older piece renders bit-identically.
// horn  — a brass-like call: two slightly detuned band-limited saws through a two-pole lowpass that opens with the
//         envelope (the "blat" of a lip-buzzed attack), a scoop from below, late vibrato.
// sea   — the sea under the clouds: stereo noise through a lowpass that swells open with a slow envelope, over a
//         quiet sine body at the note's pitch (midi = the depth of the swell). `att` / `rel` shape the wave.
// glass — a glassy struck bell: near-harmonic partials (1 : 2 : 3 : 4.2), long and pure, almost no click.
MODAL.glass = { r: [1, 2.003, 3.01, 4.17], a: [1, 0.32, 0.14, 0.06], t: [7, 3.6, 1.9, 0.9], beat: 0.22, click: 0.03 }; // [composeB]
class Horn extends Voice { // [composeB]
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2); this.vel = Math.min(1, vel);
    this.f = mtof(n.midi); this.ph = 0; this.ph2 = ((seed >>> 5) & 1023) / 1024; this.inv = 1 / sr;
    this.e = 0; this.ka = 1 - Math.exp(-1 / ((n.att || (0.05 - 0.025 * this.vel)) * sr)); this.kr = 1 - Math.exp(-6.9 / ((n.rel || 0.22) * sr));
    this.sc = n.orn === 1 ? -0.12 : -0.03; this.sk = Math.exp(-1 / ((n.orn === 1 ? 0.09 : 0.04) * sr));
    this.bl = 1; this.blk = Math.exp(-1 / (0.09 * sr)); this.lp1 = 0; this.lp2 = 0;
    this.vp = ((seed >>> 13) & 255) / 256; this.vRate = 5.1 / sr; this.vd0 = Math.round(0.4 * sr);
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv, f0 = this.f, vel = this.vel, lim = 0.42 * this.sr;
    let k = this.k, ph = this.ph, ph2 = this.ph2, e = this.e, sc = this.sc, bl = this.bl, lp1 = this.lp1, lp2 = this.lp2, vp = this.vp, fade = this.fade;
    for (let i = a; i < b; i++, k++) {
      vp += this.vRate;
      const vd = k > this.vd0 ? 0.0045 * sn(vp) : 0;
      const dt = f0 * (1 + vd + sc) * inv; sc *= this.sk;
      ph += dt; if (ph >= 1) ph -= 1; ph2 += dt * 1.0041; if (ph2 >= 1) ph2 -= 1;
      const v = (2 * ph - 1 - blep(ph, dt)) + 0.7 * (2 * ph2 - 1 - blep(ph2, dt * 1.0041));
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr);
      const fc = Math.min(lim, f0 * (1 + (1.5 + 7 * vel) * e * e + 4 * vel * bl * e)); bl *= this.blk;
      const g = 1 - Math.exp(-TAU * fc * inv);
      lp1 += g * (v - lp1); lp2 += g * (lp1 - lp2);
      let s = e * lp2 * (0.3 + 0.7 * vel);
      fade *= this.fadeK; s *= fade;
      L[i] += s * gl; R[i] += s * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.ph = ph; this.ph2 = ph2; this.e = e; this.sc = sc; this.bl = bl; this.lp1 = lp1; this.lp2 = lp2; this.vp = vp; this.fade = fade;
  }
}
class Sea extends Voice { // [composeB]
  constructor(sr, n, seed) {
    super(); this.init(n, sr);
    const vel = clamp(n.vel, 0.05, 1.2); this.vel = vel; this.inv = 1 / sr;
    this.f = mtof(n.midi); this.n1 = (seed | 0) || 1; this.n2 = (Math.imul(seed ^ 0x5bd1e995, 2654435761) | 0) || 7;
    this.e = 0; this.ka = 1 - Math.exp(-1 / ((n.att || 1.4) * sr)); this.kr = 1 - Math.exp(-6.9 / ((n.rel || 2.2) * sr));
    this.c0 = this.f * 1.5; this.span = 300 + 1100 * Math.min(1, vel);
    this.a1 = 0; this.b1 = 0; this.a2 = 0; this.b2 = 0;
    const w = TAU * this.f / sr; this.rc = Math.cos(w); this.rs = Math.sin(w); this.c = 1; this.s = 0;
  }
  render(L, R, a, b) {
    const gl = this.gl, gr = this.gr, inv = this.inv, vel = this.vel, rc = this.rc, rs = this.rs;
    let k = this.k, e = this.e, n1 = this.n1, n2 = this.n2, a1 = this.a1, b1 = this.b1, a2 = this.a2, b2 = this.b2, c = this.c, sv = this.s, fade = this.fade;
    for (let i = a; i < b; i++, k++) {
      e += ((k < this.off ? 1 : 0) - e) * (k < this.off ? this.ka : this.kr);
      const g = 1 - Math.exp(-TAU * (this.c0 + this.span * e * e) * inv);
      n1 ^= n1 << 13; n1 ^= n1 >>> 17; n1 ^= n1 << 5; n2 ^= n2 << 13; n2 ^= n2 >>> 17; n2 ^= n2 << 5;
      a1 += g * (n1 * 4.656612873077393e-10 - a1); a2 += g * (a1 - a2);
      b1 += g * (n2 * 4.656612873077393e-10 - b1); b2 += g * (b1 - b2);
      const t = c * rc - sv * rs; sv = c * rs + sv * rc; c = t;
      const body = 0.35 * sv * e, amp = 0.5 * e * vel * fade / Math.sqrt(g);
      fade *= this.fadeK;
      L[i] += (a2 * amp + body * vel * fade) * gl; R[i] += (b2 * amp + body * vel * fade) * gr;
      if (k > this.off && e < 1e-3) { this.done = true; break; }
    }
    this.k = k; this.e = e; this.n1 = n1; this.n2 = n2; this.a1 = a1; this.b1 = b1; this.a2 = a2; this.b2 = b2; this.c = c; this.s = sv; this.fade = fade;
  }
}
Object.assign(MAKERS, { horn: Horn, sea: Sea, glass: Modal }); // [composeB]
Object.assign(LEVEL, { horn: 0.21, sea: 0.45, glass: 0.2 }); // [composeB]
INSTRUMENTS.push('horn', 'sea', 'glass'); // [composeB]

/** [audio] One dry note of any instrument, for the sound effects (WB.audio.sfx plays it as a buffer, so a keeper's rule
    sounds in HER instrument, by the same code as her piece). n = {inst, midi, vel, dur, att?, rel?, ring?, orn?, damp?};
    maxS caps the length (a 6 ms fade closes a note cut short). → {L, R, n (frames)} mono-centred (pan 0). Pure. */
function note(n, sr, maxS) {
  const N = Math.round((maxS || 2.5) * sr), L = new Float32Array(N), R = new Float32Array(N);
  const v = new MAKERS[n.inst](sr, Object.assign({ vel: 0.8, dur: 0.3, pan: 0 }, n, { pan: 0 }), (n.seed >>> 0) || 0x2545f491);
  let a = 0; for (; a < N && !v.done; a += 256) v.render(L, R, a, Math.min(N, a + 256));
  let end = Math.min(N, a); while (end > 0 && Math.abs(L[end - 1]) < 1e-5 && Math.abs(R[end - 1]) < 1e-5) end--;
  if (!v.done || end === N) { const F = Math.min(end, Math.round(0.006 * sr)); for (let i = 0; i < F; i++) { const g = i / F; L[end - 1 - i] *= g; R[end - 1 - i] *= g; } }
  return { L, R, n: Math.max(1, end) };
}
WB.synth = { STEMS, INSTRUMENTS, LEVEL, CEIL, stream, renderAll, loudness, mtof, note };
})(typeof globalThis !== 'undefined' ? globalThis : this);
