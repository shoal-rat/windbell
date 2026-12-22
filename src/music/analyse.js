/* WB.analyse — audio → chart (docs/CONTRACT.md §music, docs/DESIGN.md §6.3). Pure and deterministic: the same
   samples always give the same chart, however the work is sliced. Owner: orchestrator.

   const job = WB.analyse.job(pcm, sampleRate, {id, title, clock, repeat});   // pcm: Float32Array (mono) or [Float32Array…] (channels)
   [play 7b] job.reason 'short' | 'long' | 'silent' | null · repeat: a 20–45 s piece is analysed as three passes (chart.pass) ·
   chart.av = VERSION · chart.full (s) when the file was cut at 12 min · L = −R → the first channel alone · DC removed
   job.step(ms) → progress 0..1 (1 = done; job.chart is set)          // clock: () → ms; pass performance.now to keep slices ≤ ms
   WB.chart.fromAnalysis(pcm, sampleRate, opts) → chart               // runs a job to the end (Node, tests, tools)

   How: mono mix decimated to ≈ 22 kHz → 46 ms Hann frames, hop ¼ → log-compressed power in ≈ 36 bands →
   per-band spectral flux (rise against the frame half a window earlier, max over neighbouring bands) → onset envelope →
   tempo per 12 s window (comb of the autocorrelation at 1–4 beats, tempo prior, Viterbi through the windows) →
   beats by dynamic programming (Ellis 2007) with the local period → straightened to sub-frame times →
   metre and downbeat from bass accents and spectral change → per-beat levels, band events, sections, key.
   No steady pulse (confidence < 0.35) → free pulse: the same search with a loose spacing rule, so beats fall on the notes. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const D = WB.dsp, C = WB.chart;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

const BIAS = 0.0;               // s added to frame-centre times; ≈ 0 because the flux lag is exactly half a window (tests/analyse.test.cjs)
const TIGHT = 100, LOOSE = 12;  // spacing rule of the beat search: steady pulse / free pulse
const FREE_BELOW = 0.35;        // confidence under which a chart is `free`
const GAIN = 1e5;               // log compression: ln(1 + GAIN · band power), power relative to a mix normalised to RMS 0.1
const SHARP = 7;                // [play 8] frames: a flux hump no wider than this is a sharp attack (window 46 ms, hop 11.6 ms, smoothed: a click is 4–5)
const CALM = 60 / 72;           // s: beat length of the fallback grid
const VERSION = 3;              // [play 8] 3: the bar survives a held note · [play 7b] charts carry `av`; the library re-analyses a stored chart whose av differs
const REPEAT_BELOW = 45;        // [play 7b] s: a piece of 20–45 s is heard three times, one pass per movement (chart.pass)
const SILENT_PEAK = 1e-3;       // [play 7b] −60 dBFS: no channel louder than this → reason 'silent'
const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

/** Bands of whole FFT bins, log-spaced 30 Hz … 10 kHz but never narrower than one bin. group: 0 low (< 200 Hz) · 1 mid · 2 high (≥ 2.5 kHz). */
function makeBands(N, sre) {
  const binHz = sre / N, kmax = (N >> 1) - 1, top = Math.min(10000, 0.49 * sre), lo = 30, NB0 = 36, edges = [];
  let prev = 0;
  for (let k = 0; k <= NB0; k++) {
    let b = Math.max(prev + 1, Math.round(lo * Math.pow(top / lo, k / NB0) / binHz));
    if (b > kmax + 1) b = kmax + 1;
    if (edges.length && b <= edges[edges.length - 1]) break;
    edges.push(b); prev = b;
  }
  const nb = edges.length - 1, group = new Uint8Array(nb);
  for (let i = 0; i < nb; i++) { const fc = 0.5 * (edges[i] + edges[i + 1] - 1) * binHz; group[i] = fc < 200 ? 0 : fc < 2500 ? 1 : 2; }
  return { edges, nb, group };
}

function job(pcm, sampleRate, opts) {
  opts = opts || {};
  let chans = (Array.isArray(pcm) ? pcm : [pcm]).filter((c) => c && c.length > 0);
  if (!chans.length) chans.push(new Float32Array(1));
  let nch = chans.length; const sr = sampleRate > 1000 ? +sampleRate : 44100;
  let len = chans[0].length; for (const c of chans) len = Math.min(len, c.length);
  // [play 7b] reasons: under 20 s 'short' · over 12 min 'long' (the first 12 min are analysed) · silent (set in stage 0)
  let reason = len < C.DUR_MIN * sr ? 'short' : len > C.DUR_MAX * sr ? 'long' : null;
  const fullDur = len / sr;
  // [play 7b] a short piece (20–45 s) is heard three times: the chart covers three passes, one movement each
  const rep = opts.repeat && !reason && fullDur < REPEAT_BELOW ? 3 : 1; // opts.repeat: the game's path (library, hardset); tests see one pass
  if (rep > 1) { chans = chans.map((c) => { const o = new Float32Array(len * rep); for (let k = 0; k < rep; k++) o.set(c.subarray(0, len), k * len); return o; }); len *= rep; }
  const maxLen = Math.min(len, Math.floor(C.DUR_MAX * sr)), audioDur = maxLen / sr;
  const dec = Math.max(1, Math.round(sr / 22050)), sre = sr / dec, nd = Math.max(1, Math.floor(maxLen / dec));
  const N = 1 << Math.floor(Math.log2(0.058 * sre)), hop = N >> 2, fr = sre / hop, sec = hop / sre;
  const F = Math.floor(nd / hop) + 1;
  const tiny = F < 64; // under ≈ 0.7 s of sound: nothing to analyse
  const dbg = {};
  const me = { chart: null, done: false, progress: 0, debug: dbg, step, frames: F, frameRate: fr, reason, pass: rep > 1 ? { len: fullDur, n: rep } : null };

  // decimation kernel (triangle, unit sum) and a reader of n decimated mono samples starting at decimated index c
  const tri = new Float64Array(2 * dec - 1); for (let k = 0; k < tri.length; k++) tri[k] = (dec - Math.abs(k - (dec - 1))) / (dec * dec);
  let inv = 1 / nch, ch0 = chans[0], dcm = 0; // [play 7b] dcm: the mix's DC, taken out before every transform
  function grab(c, n, win, re, im) {
    for (let j = 0; j < n; j++) {
      const d = c + j; let v = 0;
      if (d >= 0 && d < nd) {
        const s0 = d * dec;
        if (dec === 1) { v = ch0[s0]; for (let q = 1; q < nch; q++) v += chans[q][s0]; }
        else for (let k = 0; k < tri.length; k++) {
          const s = s0 + k - (dec - 1); if (s < 0 || s >= maxLen) continue;
          let m = ch0[s]; for (let q = 1; q < nch; q++) m += chans[q][s];
          v += m * tri[k];
        }
      }
      re[j] = (d >= 0 && d < nd ? v * inv - dcm : 0) * win[j]; im[j] = 0;
    }
  }

  let stage = 0, pos = 0;

  // ---- 0 · level of the mix and a content hash -------------------------------------------------------------
  let sumSq = 0, sumM = 0, cnt = 0, gain2 = 1, seed = 2166136261 >>> 0, peak = 0;
  const chSq = new Float64Array(nch), chS = new Float64Array(nch);
  function sLevel() {
    if (pos === 0) {
      const st = Math.max(1, Math.floor(maxLen / 8192));
      for (let i = 0; i < maxLen; i += st) { let m = 0; for (let q = 0; q < nch; q++) m += chans[q][i]; const v = Math.round(clamp(m * inv, -1, 1) * 32767) & 0xffff; seed ^= v & 0xff; seed = Math.imul(seed, 16777619) >>> 0; seed ^= v >>> 8; seed = Math.imul(seed, 16777619) >>> 0; }
      seed ^= maxLen & 0xffff; seed = Math.imul(seed, 16777619) >>> 0;
    }
    const end = Math.min(maxLen, pos + 16384 * dec);
    for (let i = pos; i < end; i += dec) {
      let m = 0;
      for (let q = 0; q < nch; q++) { const x = chans[q][i]; m += x; chSq[q] += x * x; chS[q] += x; const a = x < 0 ? -x : x; if (a > peak) peak = a; }
      m *= inv; sumSq += m * m; sumM += m; cnt++;
    }
    pos = end;
    if (pos >= maxLen) {
      const n = Math.max(1, cnt); let mv = sumSq / n - (sumM / n) * (sumM / n), cv = 0;
      for (let q = 0; q < nch; q++) cv += chSq[q] / n - (chS[q] / n) * (chS[q] / n);
      cv /= nch; dcm = sumM / n;
      // [play 7b] the channels cancel in the mono sum (L = −R, a phase-flipped side): listen to the first channel alone
      if (nch > 1 && cv > 1e-10 && mv < 0.02 * cv) { dbg.side = true; chans = [chans[0]]; nch = 1; inv = 1; ch0 = chans[0]; dcm = chS[0] / n; mv = chSq[0] / n - dcm * dcm; }
      const rms = Math.sqrt(mv > 0 ? mv : 0); gain2 = rms > 1e-5 ? (0.1 / rms) * (0.1 / rms) : 1; dbg.rms = rms; dbg.dc = dcm; dbg.peak = peak;
      if (peak < SILENT_PEAK) { reason = me.reason = 'silent'; stage = 6; pos = 0; return; }
      stage = tiny ? 6 : 1; pos = 0;
    }
  }

  // ---- 1 · short-time spectrum → log band power --------------------------------------------------------------
  let plan, win, re, im, wsum = 0, B, NB = 0, L, pw, gp;
  function sFrame() {
    if (pos === 0) {
      plan = D.fftPlan(N); win = D.hann(N); re = new Float64Array(N); im = new Float64Array(N);
      for (let i = 0; i < N; i++) wsum += win[i] * win[i];
      B = makeBands(N, sre); NB = B.nb;
      L = new Float32Array(F * NB); pw = new Float32Array(F); gp = [new Float32Array(F), new Float32Array(F), new Float32Array(F)];
    }
    const f = pos;
    grab(f * hop - (N >> 1), N, win, re, im);
    D.fft(plan, re, im);
    const pn = 2 * gain2 / (N * wsum), e = B.edges, o = f * NB, grp = B.group;
    let tot = 0, g0 = 0, g1 = 0, g2 = 0;
    for (let b = 0; b < NB; b++) {
      let p = 0; for (let k = e[b]; k < e[b + 1]; k++) p += re[k] * re[k] + im[k] * im[k];
      p *= pn; tot += p; L[o + b] = Math.log(1 + GAIN * p);
      if (grp[b] === 0) g0 += p; else if (grp[b] === 1) g1 += p; else g2 += p;
    }
    pw[f] = tot; gp[0][f] = g0; gp[1][f] = g1; gp[2][f] = g2;
    if (++pos >= F) { stage = 2; pos = 0; }
  }

  // ---- 2 · pitch classes from a 4× longer transform (semitones resolved from ≈ 100 Hz) ----------------------
  const N2 = N * 4, F2 = Math.max(1, Math.floor(nd / (2 * N)));
  let plan2, win2, re2, im2, mag2, pcOf; const chroma = new Float64Array(12);
  function sChroma() {
    if (pos === 0) {
      plan2 = D.fftPlan(N2); win2 = D.hann(N2); re2 = new Float64Array(N2); im2 = new Float64Array(N2); mag2 = new Float64Array(N2 >> 1);
      pcOf = new Int8Array(N2 >> 1).fill(-1);
      for (let k = 1; k < (N2 >> 1); k++) { const f = k * sre / N2; if (f >= 100 && f <= 4000) { const m = Math.round(12 * Math.log2(f / 440) + 69); pcOf[k] = ((m % 12) + 12) % 12; } }
    }
    grab(pos * 2 * N, N2, win2, re2, im2);
    D.fft(plan2, re2, im2);
    const h = N2 >> 1; let mx = 0;
    for (let k = 1; k < h; k++) { const m = pcOf[k] >= 0 || pcOf[k - 1] >= 0 || (k + 1 < h && pcOf[k + 1] >= 0) ? Math.sqrt(re2[k] * re2[k] + im2[k] * im2[k]) : 0; mag2[k] = m; if (m > mx) mx = m; }
    if (mx > 1e-7) for (let k = 2; k < h - 1; k++) { const m = mag2[k]; if (pcOf[k] >= 0 && m > 0.05 * mx && m > mag2[k - 1] && m >= mag2[k + 1]) chroma[pcOf[k]] += m; }
    if (++pos >= F2) { stage = 3; pos = 0; }
  }

  // ---- 3 · spectral flux: onset envelope and the three band envelopes ---------------------------------------
  let onset, flux, o, ls, rhythm = false; const bandN = [0, 0, 0];
  function sFlux() { // [play 8] 256 frames a unit (the whole piece in one was the longest slice: 12–16 ms on three minutes)
    const mu = 2, grp = B.group; // frames = half a window: the rise is largest when the frame is centred on the attack
    if (pos === 0) {
      onset = new Float32Array(F); flux = [new Float32Array(F), new Float32Array(F), new Float32Array(F)];
      for (let b = 0; b < NB; b++) bandN[grp[b]]++;
      pos = mu;
    }
    const end = Math.min(F, pos + 256);
    for (let f = pos; f < end; f++) {
      const a = f * NB, p = (f - mu) * NB; let s0 = 0, s1 = 0, s2 = 0;
      for (let b = 0; b < NB; b++) {
        let r = L[p + b];
        if (b > 0 && L[p + b - 1] > r) r = L[p + b - 1];
        if (b + 1 < NB && L[p + b + 1] > r) r = L[p + b + 1];
        const d = L[a + b] - r;
        if (d > 0) { if (grp[b] === 0) s0 += d; else if (grp[b] === 1) s1 += d; else s2 += d; }
      }
      onset[f] = (s0 + s1 + s2) / NB;
      flux[0][f] = s0 / Math.max(1, bandN[0]); flux[1][f] = s1 / Math.max(1, bandN[1]); flux[2][f] = s2 / Math.max(1, bandN[2]);
    }
    pos = Math.max(pos, end); if (pos < F) return;
    const mean = D.movingMean(onset, Math.round(0.5 * fr));
    o = new Float32Array(F); let sq = 0;
    for (let f = 0; f < F; f++) { const v = onset[f] - mean[f]; if (v > 0) { o[f] = v; sq += v * v; } }
    const sd = Math.sqrt(sq / F);
    rhythm = sd > 1e-5; dbg.sd = sd;
    if (rhythm) for (let f = 0; f < F; f++) o[f] /= sd;
    ls = new Float32Array(F);
    for (let f = 0; f < F; f++) ls[f] = 0.5 * o[f] + 0.25 * (f > 0 ? o[f - 1] : o[f]) + 0.25 * (f + 1 < F ? o[f + 1] : o[f]);
    stage = 4; pos = 0;
  }

  // ---- 4 · tempo: one estimate per window, joined by a Viterbi path ------------------------------------------
  const lmin = Math.max(2, Math.floor(0.3 * fr)), lmax = Math.max(lmin + 1, Math.ceil(1.0 * fr)), K = lmax - lmin + 1;
  const Wn = Math.min(F, Math.round(12 * fr)), Wh = Math.max(1, Math.round(3 * fr));
  const nW = F <= Wn ? 1 : Math.floor((F - Wn) / Wh) + 1;
  const maxLag = Math.max(1, Math.min(4 * lmax + 1, Wn - 8));
  let rr, ow, E, clar, prior, perW, per, clarity = 0;
  function sTempo() {
    if (pos === 0) {
      rr = new Float64Array(maxLag + 2); ow = new Float32Array(Wn); E = new Float32Array(nW * K); clar = new Float32Array(nW); prior = new Float64Array(K);
      for (let k = 0; k < K; k++) { const x = Math.log2(((lmin + k) / fr) / 0.48) / 0.9; prior[k] = Math.exp(-0.5 * x * x); }
    }
    const w = pos, a = w * Wh;
    let mu = 0; for (let t = 0; t < Wn; t++) mu += o[a + t]; mu /= Wn;
    for (let t = 0; t < Wn; t++) ow[t] = o[a + t] - mu; // autocovariance: a rectified envelope has a mean, and a mean is not a pulse
    for (let l = 0; l <= maxLag; l++) { const n = Wn - l; let s = 0; for (let t = 0; t < n; t++) s += ow[t] * ow[t + l]; rr[l] = s / n; }
    rr[maxLag + 1] = 0;
    const R = (m) => (m > maxLag ? 0 : Math.max(rr[m - 1], rr[m], rr[m + 1]));
    let best = 0, cbest = 0;
    for (let k = 0; k < K; k++) {
      const l = lmin + k, c = (l <= maxLag ? rr[l] : 0) + 0.5 * R(2 * l) + 0.33 * R(3 * l) + 0.25 * R(4 * l);
      const v = c > 0 ? c * prior[k] : 0; E[w * K + k] = v;
      if (v > best) best = v; if (c > cbest) cbest = c;
    }
    clar[w] = rr[0] > 0.02 ? clamp01(cbest / (2.08 * rr[0])) : 0; // a window with under 2 % of the piece's average onset energy says nothing
    const wt = best > 0 ? Math.min(1, clar[w] / 0.15) / best : 0; // weak windows weigh less
    for (let k = 0; k < K; k++) E[w * K + k] = E[w * K + k] * wt + 0.01 * prior[k];
    if (++pos >= nW) { viterbi(); stage = 5; pos = 0; }
  }
  function viterbi() {
    const lam = 6, J = 1.5, delta = new Float64Array(K), next = new Float64Array(K), psi = new Int16Array(nW * K), lg = new Float64Array(K);
    for (let k = 0; k < K; k++) { lg[k] = Math.log2(lmin + k); delta[k] = E[k]; }
    for (let w = 1; w < nW; w++) {
      let gmax = -Infinity, garg = 0; for (let k = 0; k < K; k++) if (delta[k] > gmax) { gmax = delta[k]; garg = k; }
      for (let b = 0; b < K; b++) {
        let bs = gmax - J, arg = garg;
        for (let a = 0; a < K; a++) { const s = delta[a] - lam * Math.abs(lg[a] - lg[b]); if (s > bs) { bs = s; arg = a; } }
        next[b] = bs + E[w * K + b]; psi[w * K + b] = arg;
      }
      delta.set(next);
    }
    let k = 0; for (let b = 1; b < K; b++) if (delta[b] > delta[k]) k = b;
    perW = new Float64Array(nW);
    for (let w = nW - 1; w >= 0; w--) {
      perW[w] = lmin + k + (k > 0 && k + 1 < K ? D.parabola(E[w * K + k - 1], E[w * K + k], E[w * K + k + 1]) : 0);
      if (w > 0) k = psi[w * K + k];
    }
    per = new Float32Array(F);
    for (let f = 0; f < F; f++) {
      if (nW === 1) { per[f] = perW[0]; continue; }
      const x = clamp((f - Wn / 2) / Wh, 0, nW - 1), i = Math.min(nW - 2, Math.floor(x)), u = x - i;
      per[f] = perW[i] * (1 - u) + perW[i + 1] * u;
    }
    let cs = 0; for (let w = 0; w < nW; w++) cs += clar[w]; clarity = cs / nW;
  }

  // ---- 5 · beats: best-scoring chain of frames whose spacing follows the local period -----------------------
  let cum, back, alpha = TIGHT, free = false, conf = 0, beats = null, align = 0;
  function sBeats() {
    if (pos === 0) { cum = new Float64Array(F); back = new Int32Array(F); }
    const end = Math.min(F, pos + 2048);
    for (let t = pos; t < end; t++) {
      const P = per[t], lo = Math.max(0, t - Math.round(2 * P)), hi = t - Math.max(1, Math.round(0.5 * P));
      let best = -Infinity, arg = -1;
      for (let p = lo; p <= hi; p++) { const d = Math.log((t - p) / P), s = cum[p] - alpha * d * d; if (s > best) { best = s; arg = p; } }
      if (arg < 0 || (best < 0 && t < 2 * P)) { cum[t] = ls[t]; back[t] = -1; } else { cum[t] = ls[t] + best; back[t] = arg; }
    }
    pos = end;
    if (pos < F) return;
    // trace back from the best frame of the last period
    let t = F - 1, best = -Infinity;
    for (let i = Math.max(0, F - 1 - Math.round(per[F - 1])); i < F; i++) if (cum[i] > best) { best = cum[i]; t = i; }
    const bf = []; while (t >= 0) { bf.push(t); t = back[t]; } bf.reverse();
    if (!free) {
      // how much stronger are the onsets on the beats than half-way between them?
      let on = 0, off = 0, m = 0;
      for (let i = 0; i + 1 < bf.length; i++) { const f = bf[i], h = (bf[i] + bf[i + 1]) >> 1; on += Math.max(ls[f], f > 0 ? ls[f - 1] : 0, f + 1 < F ? ls[f + 1] : 0); off += Math.max(ls[h], ls[h - 1], h + 1 < F ? ls[h + 1] : 0); m++; }
      align = m ? (on - off) / (on + off + 1e-9) : 0;
      conf = rhythm ? clamp01((clarity - 0.08) / 0.22) * (0.5 + 0.5 * clamp01(align / 0.4)) * clamp01((dbg.sd - 0.005) / 0.01) : 0; // [play 7b] × onset strength: a pad's beating partials are no pulse
      dbg.clarity = clarity; dbg.align = align; dbg.period = per[F >> 1] / fr;
      if (conf < FREE_BELOW) { // no steady pulse: search again with a calm period and a loose spacing rule
        free = true; alpha = LOOSE;
        let P0 = clarity < 0.02 || !rhythm ? CALM : per[F >> 1] / fr;
        while (P0 < 0.62) P0 *= 2; while (P0 >= 1.24) P0 /= 2; // [play 8] one whole octave (was 0.62–1.05: a 0.54 s pulse went to 1.08 and back to 0.54)
        per.fill(P0 * fr); pos = 0;
        if (!rhythm) { beats = []; stage = 6; }
        return;
      }
    }
    const tb = new Float64Array(bf.length);
    for (let i = 0; i < bf.length; i++) { const f = bf[i]; let dl = 0; if (f > 0 && f + 1 < F && o[f] > 0.5 && o[f] >= o[f - 1] && o[f] >= o[f + 1]) dl = D.parabola(o[f - 1], o[f], o[f + 1]); tb[i] = (f + dl) * sec + BIAS; }
    if (free) for (let i = 0; i < bf.length; i++) { let f = bf[i]; for (let k = -2; k <= 2; k++) if (f + k >= 0 && f + k < F && ls[f + k] > ls[f]) f += k; tb[i] = Math.max(i ? tb[i - 1] + 0.05 : 0, tb[i] - foot(ls, f)); } // [play 8] a free beat is a note: where it starts
    beats = free ? Array.from(tb) : straighten(tb);
    if (!free) backbeat(bf);
    stage = 6; pos = 0;
  }
  /** [play 7b] The backbeat rule: a snare-like mid-band hit on every other HALF beat means the grid sits on the off-beats
      (syncopated kick and accents pulled it there) — the snare marks beats 2 and 4, so the grid moves by half a beat. */
  function backbeat(bf) {
    const n = bf.length; if (n < 16) return;
    const mx = (f) => { let m = 0; for (let k = -2; k <= 2; k++) { const g = f + k; if (g >= 0 && g < F && flux[1][g] > m) m = flux[1][g]; } return m; };
    let on = 0, h0 = 0, h1 = 0, a = 0, b = 0;
    for (let i = 0; i + 1 < n; i++) { const h = (bf[i] + bf[i + 1]) >> 1, v = mx(h); on += mx(bf[i]); if (i & 1) { h1 += v; b++; } else { h0 += v; a++; } }
    on /= Math.max(1, n - 1); h0 /= Math.max(1, a); h1 /= Math.max(1, b);
    const hiH = Math.max(h0, h1), loH = Math.min(h0, h1);
    dbg.backbeat = [on, h0, h1];
    if (hiH > 1.1 * on && hiH > 3 * loH) {
      dbg.shifted = true;
      for (let i = 0; i < beats.length; i++) beats[i] += 0.5 * ((i + 1 < beats.length ? beats[i + 1] : beats[i] + (beats[i] - beats[i - 1])) - beats[i]);
    }
  }
  /** Remove frame jitter: one straight line when the whole piece keeps one tempo, else local lines where they fit. */
  function straighten(t) {
    const n = t.length; if (n < 8) return Array.from(t);
    const fit = (lo, hi) => { let sx = 0, sy = 0, sxx = 0, sxy = 0; const m = hi - lo + 1; for (let i = lo; i <= hi; i++) { sx += i; sy += t[i]; sxx += i * i; sxy += i * t[i]; } const b = (m * sxy - sx * sy) / (m * sxx - sx * sx), a = (sy - b * sx) / m; return [a, b]; };
    const g = fit(0, n - 1); let worst = 0; for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(t[i] - g[0] - g[1] * i));
    dbg.steady = worst < 0.02;
    const out = new Array(n);
    if (worst < 0.02) { for (let i = 0; i < n; i++) out[i] = g[0] + g[1] * i; return out; }
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - 8), hi = Math.min(n - 1, i + 8), l = fit(lo, hi);
      let sq = 0; for (let j = lo; j <= hi; j++) { const r = t[j] - l[0] - l[1] * j; sq += r * r; }
      const k = clamp01((0.030 - Math.sqrt(sq / (hi - lo + 1))) / 0.018);
      out[i] = t[i] + (l[0] + l[1] * i - t[i]) * k;
    }
    return out;
  }

  // ---- 6 · everything per beat: metre, levels, events, sections, key → chart ---------------------------------
  // [play 7b] sliced: grid → beat spectrum (256 beats a unit) → metre → levels → events per band → sections
  let P = null; const holds = []; // [play 8] held notes the bar was seated again after: [t of the last beat before, t of the first struck beat after]
  function sPost() {
    if (pos === 0) {
      const dur = clamp(audioDur, C.DUR_MIN, C.DUR_MAX);
      const base = { id: opts.id || 'a' + seed.toString(16), title: opts.title || opts.id || '无题', dur, seed, key: keyOf() };
      if (tiny || reason === 'silent' || !beats || beats.length < 4) {
        const g = []; for (let t = 0; t < dur; t += CALM) g.push(t);
        return finish(Object.assign(base, { beats: g, free: true, conf: 0 }, reason === 'silent' ? { energy: [0], lo: [0], mid: [0], hi: [0] } : tiny ? {} : flat(g)));
      }
      // cover the whole track: extend the grid to both ends with the nearest interval
      const tb = beats.slice();
      const d0 = tb[1] - tb[0]; if (d0 > 0.12) while (tb[0] - d0 >= 0) tb.unshift(tb[0] - d0);
      const d1 = tb[tb.length - 1] - tb[tb.length - 2]; if (d1 > 0.12) while (tb[tb.length - 1] + d1 < dur) tb.push(tb[tb.length - 1] + d1);
      while (tb.length && tb[0] < 0) tb.shift();
      const n = tb.length;
      const fb = new Int32Array(n + 1); for (let i = 0; i < n; i++) fb[i] = clamp(Math.round((tb[i] - BIAS) / sec), 0, F - 1); fb[n] = F;
      P = { dur, base, tb, n, fb, M: new Float32Array(n * NB), mi: 0, meter: 4, bar0: 0, lv: null, events: [] };
      pos = 1; return;
    }
    const { tb, n, fb, M } = P;
    if (pos === 1) { // beat-synchronous mean spectrum
      const end = Math.min(n, P.mi + 256);
      for (let i = P.mi; i < end; i++) { const a = fb[i], b = Math.max(a + 1, Math.min(F, fb[i + 1])), m = b - a; for (let f = a; f < b; f++) for (let k = 0; k < NB; k++) M[i * NB + k] += L[f * NB + k]; for (let k = 0; k < NB; k++) M[i * NB + k] /= m; }
      P.mi = end; if (end >= n) pos = 2; return;
    }
    if (pos === 2) { // metre and downbeat
      let meter = 4, bar0 = 0;
      if (!free && n >= 24) {
        const acc = new Float64Array(n), low = new Float64Array(n), chg = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          const h = Math.max(1, Math.round(per[fb[i]] / 6));
          for (let f = Math.max(0, fb[i] - h); f <= Math.min(F - 1, fb[i] + h); f++) { if (ls[f] > acc[i]) acc[i] = ls[f]; if (flux[0][f] > low[i]) low[i] = flux[0][f]; }
          if (i > 0) { let s = 0; for (let k = 0; k < NB; k++) s += Math.abs(M[i * NB + k] - M[(i - 1) * NB + k]); chg[i] = s / NB; }
        }
        const norm = (a) => { let s = 0; for (let i = 0; i < n; i++) s += a[i]; s = s / n || 1; for (let i = 0; i < n; i++) a[i] /= s; };
        norm(acc); norm(low); norm(chg);
        const dn = new Float64Array(n); let mean = 0;
        for (let i = 0; i < n; i++) { dn[i] = low[i] + 0.5 * acc[i] + 0.8 * chg[i]; mean += dn[i]; } mean /= n;
        let v0 = 0; for (let i = 0; i < n; i++) v0 += (dn[i] - mean) * (dn[i] - mean);
        const ac = (l) => { let s = 0; for (let i = 0; i + l < n; i++) s += (dn[i] - mean) * (dn[i + l] - mean); return v0 > 0 ? s / v0 : 0; };
        const a2 = ac(2), a3 = ac(3), a4 = ac(4), a6 = ac(6);
        if (a3 > Math.max(a2, a4) + 0.08 && a6 > a4 - 0.05) meter = 3;
        // the downbeat is where the accents are and where the sound of one bar gives way to the next
        const bc = new Float64Array(n);
        for (let i = meter; i + meter <= n; i++) { let s = 0; for (let k = 0; k < NB; k++) { let a = 0, b = 0; for (let j = 0; j < meter; j++) { a += M[(i + j) * NB + k]; b += M[(i - 1 - j) * NB + k]; } s += Math.abs(a - b); } bc[i] = s; }
        norm(bc);
        // [play 7b] the backbeat is not the downbeat: low flux that comes with a mid-band (snare) burst is not a kick
        const mid = new Float64Array(n);
        for (let i = 0; i < n; i++) { const h = Math.max(1, Math.round(per[fb[i]] / 6)); for (let f = Math.max(0, fb[i] - h); f <= Math.min(F - 1, fb[i] + h); f++) if (flux[1][f] > mid[i]) mid[i] = flux[1][f]; }
        norm(mid);
        const sc = new Float64Array(n); for (let i = 0; i < n; i++) { const kick = low[i] > mid[i] ? low[i] - mid[i] : 0; sc[i] = kick + 0.5 * acc[i] + 0.8 * chg[i] + 1.5 * bc[i]; } // a kick is low without the snare's mid
        let bs = -Infinity; for (let p = 0; p < meter; p++) { let s = 0, m = 0; for (let i = p; i < n; i += meter) { s += sc[i]; m++; } s /= Math.max(1, m); if (s > bs) { bs = s; bar0 = p; } }
        if (opts.debugBar) { const ph = (a) => { const o = []; for (let p = 0; p < meter; p++) { let s = 0, m = 0; for (let i = p; i < n; i += meter) { s += a[i]; m++; } o.push(+(s / m).toFixed(2)); } return o; }; dbg.bar = { low: ph(low), acc: ph(acc), chg: ph(chg), bc: ph(bc), mid: ph(mid) }; }
        dbg.meterAc = [a2, a3, a4, a6];
        // [play 7b] the bar can slip (a fermata, a pass seam, a dropped beat): where the local downbeat moves for good, the grid
        // gains or loses beats at the widest interval nearby so one bar0 holds for the whole piece (once; then the spectrum again)
        if (!P.fixed && n >= 16 * meter) {
          P.fixed = true;
          const W = 4 * meter, ph = new Int8Array(n);
          for (let i = 0; i < n; i++) { const a = Math.max(0, i - W), b = Math.min(n, i + W); let bp = 0, bv = -Infinity; for (let p = 0; p < meter; p++) { let s = 0, m = 0; for (let j = a; j < b; j++) if (((j - p) % meter + meter) % meter === 0) { s += sc[j]; m++; } s /= Math.max(1, m); if (s > bv) { bv = s; bp = p; } } ph[i] = bp; }
          // [play 8] the phase the piece opens with: the local downbeat that holds from the first full window for 6 bars (one phase over the
          // whole piece is a vote of both halves, and a fermata between them can make either half lose it)
          let open = bar0; { let k = 1; while (k < 6 * meter && W + k < n && ph[W + k] === ph[W]) k++; if (k >= 6 * meter) open = ph[W]; }
          const cuts = []; let cur = open, run = 0, cand = -1;
          for (let i = 0; i < n; i++) {
            if (i < W || i > n - W) { run = 0; cand = -1; continue; } // the windows at the ends are half empty
            if (ph[i] !== cur) { if (cand < 0) cand = i; run++; if (run >= 6 * meter) { cuts.push([cand, ph[i]]); cur = ph[i]; run = 0; cand = -1; } }
            else { run = 0; cand = -1; }
          }
          if (cuts.length) {
            const out = tb.slice(0, 0); let k0 = 0;
            const seams = me.pass ? Array.from({ length: me.pass.n - 1 }, (_, k) => (k + 1) * me.pass.len) : [];
            const fixes = [];
            for (const [c, ph1] of cuts) {
              // the seam: a pass boundary near the change, else the quietest beat (no onset: a held note) within ± 2 bars
              const lo = Math.max(1, c - 2 * meter - 2), hi = Math.min(n - 1, c + 2 * meter + 2); let at = -1;
              for (const t of seams) for (let i = lo; i <= hi; i++) if (tb[i - 1] < t && tb[i] >= t) at = i;
              if (at < 0) { // else a held beat: an interval half again as long as the ones around it
                let w = 0; for (let i = lo; i <= hi; i++) { const d0 = tb[i] - tb[i - 1], a2 = Math.max(1, i - 5), b2 = Math.min(n - 1, i + 5); let m = 0, k = 0; for (let q = a2; q <= b2; q++) if (q !== i) { m += tb[q] - tb[q - 1]; k++; } const r = d0 / (m / Math.max(1, k)); if (r > 1.5 && r > w) { w = r; at = i; } }
              }
              let held = 0;
              if (at < 0) { // [play 8] else a held note the grid ran on through: the longest run of ≥ 2 beats nothing is struck on, within ± 6 bars;
                // the bar is seated again on the first struck beat after it (the a tempo)
                const lo2 = Math.max(1, c - 6 * meter), hi2 = Math.min(n - 2, c + 6 * meter); let q = 0;
                for (let i = lo2; i <= hi2; i++) { if (acc[i] < 0.3) { q++; continue; } if (q >= 2 && q > held && acc[i] >= 0.5) { held = q; at = i; } q = 0; }
              }
              if (at > 0) fixes.push([at, ph1, held]); // no seam, no held beat, no held note: the local evidence is not enough to move the bar
            }
            fixes.sort((p, q) => p[0] - q[0]);
            let shift = 0;
            for (const [at, ph1, held] of fixes) {
              const d = ((ph1 - open - shift) % meter + meter) % meter; if (!d) continue; // beats moved so far count
              shift += d;
              for (let i = k0; i < at; i++) out.push(tb[i]);
              if (held >= d) { // [play 8] inside a held note: d of its counted beats go, the rest breathe evenly through it
                for (let k = 0; k < held; k++) out.pop();
                const a = out[out.length - 1], b = tb[at], m = held - d; for (let k = 1; k <= m; k++) out.push(a + (b - a) * k / (m + 1));
                holds.push([a, b]);
              } else if (d <= meter / 2) { for (let k = 0; k < d && out.length > 1; k++) out.pop(); } // drop d beats before the seam
              else { const a = out.length ? out[out.length - 1] : 0, b = tb[at], m = meter - d; for (let k = 1; k <= m; k++) out.push(a + (b - a) * k / (m + 1)); } // insert beats in the gap
              k0 = at;
            }
            for (let i = k0; i < n; i++) out.push(tb[i]);
            dbg.barFix = fixes;
            if (!shift) { P.dn = dn; P.bc = bc; P.meter = meter; P.bar0 = bar0; pos = 3; return; }
            const nn = out.length, fb2 = new Int32Array(nn + 1); for (let i = 0; i < nn; i++) fb2[i] = clamp(Math.round((out[i] - BIAS) / sec), 0, F - 1); fb2[nn] = F;
            Object.assign(P, { tb: out, n: nn, fb: fb2, M: new Float32Array(nn * NB), mi: 0 });
            pos = 1; return;
          }
        }
        P.dn = dn; P.bc = bc;
      }
      P.meter = meter; P.bar0 = bar0; pos = 3; return;
    }
    if (pos === 3) { P.lv = flat(tb, fb); pos = 4; return; }
    if (pos <= 6) { pick(pos - 4, P.events); pos++; return; }
    const { dur, base, meter, bar0, lv, events } = P;
    events.sort((a, b) => a.t - b.t);
    // intensity per beat: loudness and how much is happening
    const inten = new Float32Array(n);
    { let j0 = 0, j1 = 0; for (let i = 0; i < n; i++) { const a = tb[Math.max(0, i - 2)], b = i + 2 < n ? tb[i + 2] : dur; while (j0 < events.length && events[j0].t < a) j0++; while (j1 < events.length && events[j1].t < b) j1++; inten[i] = 0.65 * lv.energy[i] + 0.35 * clamp01((j1 - j0) / Math.max(0.5, b - a) / 9); } }
    const sections = cut(tb, n, M, inten, meter, bar0, dur);
    P = null;
    finish(Object.assign(base, { beats: tb, meter, bar0, free, conf, events, sections }, lv));
  }
  /** Loudness per beat and per band, each mapped to 0..1 against its own range in this piece. */
  function flat(tb, fb) {
    const n = tb.length;
    if (!fb) { fb = new Int32Array(n + 1); for (let i = 0; i < n; i++) fb[i] = clamp(Math.round(tb[i] / sec), 0, F - 1); fb[n] = F; }
    const level = (src) => {
      const db = new Float64Array(n);
      for (let i = 0; i < n; i++) { const a = fb[i], b = Math.max(a + 1, Math.min(F, fb[i + 1])); let s = 0; for (let f = a; f < b; f++) s += src[f]; db[i] = 10 * Math.log10(s / (b - a) + 1e-12); }
      const top = D.quantile(db, 0.95), out = new Float32Array(n);
      if (top < -75) return out;
      const span = Math.max(12, top - Math.max(D.quantile(db, 0.10), top - 30));
      for (let i = 0; i < n; i++) out[i] = clamp01(1 - (top - db[i]) / span);
      return out;
    };
    return { energy: level(pw), lo: level(gp[0]), mid: level(gp[1]), hi: level(gp[2]) };
  }
  /** [play 8] How far an onset's flux peak trails the start of the sound (s). A click's flux stands above a quarter of its peak for
      ≈ 4.5 frames (the window's smear) and peaks on the attack; a bowed or sung one swells for 60–150 ms, its flux is a plateau that long,
      and what is played starts before it: the slower the swell, the later its edge shows. Sharp onsets are left where they are. */
  function foot(e, f) {
    const top = e[f]; if (!(top > 0)) return 0;
    const q = 0.25 * top, lim = Math.round(0.14 * fr); let a = f, b = f;
    while (f - a < lim && a > 0 && (e[a - 1] > q || (a > 1 && e[a - 2] > q))) a--;
    while (b - f < lim && b + 1 < F && (e[b + 1] > q || (b + 2 < F && e[b + 2] > q))) b++;
    const over = b - a + 1 - SHARP; if (over <= 0) return 0;
    return Math.min(0.09, Math.max(0, f - a - 2 + 0.77 * over) * sec);
  }
  /** Peaks of one band's flux → events. */
  function pick(g, out) {
    const e = flux[g], sm = new Float32Array(F), posv = [];
    for (let f = 1; f + 1 < F; f++) { sm[f] = 0.25 * e[f - 1] + 0.5 * e[f] + 0.25 * e[f + 1]; if (sm[f] > 1e-5) posv.push(sm[f]); }
    if (posv.length < 4) return;
    const ref = D.quantile(posv, 0.98); if (!(ref > 1e-3)) return;
    const mean = D.movingMean(sm, Math.round(0.35 * fr)), h = Math.max(1, Math.round(0.035 * fr)), gap = 0.085 * fr;
    let last = -1e9, lastV = 0, lastI = -1;
    for (let f = h; f + h < F; f++) {
      const v = sm[f]; if (v < 0.12 * ref + 1.4 * mean[f]) continue;
      let top = true; for (let k = 1; k <= h; k++) if (sm[f - k] > v || sm[f + k] >= v) { top = false; break; }
      if (!top) continue;
      const ev = { t: Math.max(0, (f + D.parabola(sm[f - 1], v, sm[f + 1])) * sec + BIAS - foot(sm, f)), band: g, s: Math.pow(clamp01(v / ref), 0.8) };
      if (!(ev.t >= 0 && ev.t < audioDur)) continue;
      if (f - last < gap) { if (v > lastV) { out[lastI] = ev; last = f; lastV = v; } continue; }
      lastI = out.length; out.push(ev); last = f; lastV = v;
    }
  }
  /** Sections: where the average sound of the next bars differs most from the bars before. */
  function cut(tb, n, M, inten, meter, bar0, dur) {
    const dims = 13, X = new Float64Array((n + 1) * dims); // prefix sums of the features
    for (let i = 0; i < n; i++) {
      for (let d = 0; d < dims; d++) X[(i + 1) * dims + d] = X[i * dims + d];
      for (let k = 0; k < NB; k++) X[(i + 1) * dims + Math.min(11, (k * 12 / NB) | 0)] += M[i * NB + k] * 12 / NB;
      X[(i + 1) * dims + 12] += 3 * inten[i];
    }
    const nov = new Float64Array(n);
    const diff = (i, w) => { const a = Math.max(0, i - w), b = Math.min(n, i + w); if (i - a < 4 || b - i < 4) return 0; let s = 0; for (let d = 0; d < dims; d++) { const v = (X[b * dims + d] - X[i * dims + d]) / (b - i) - (X[i * dims + d] - X[a * dims + d]) / (i - a); s += v * v; } return Math.sqrt(s); };
    let mean = 0, sq = 0;
    for (let i = 0; i < n; i++) { nov[i] = diff(i, 8) + diff(i, 16); mean += nov[i]; } mean /= n;
    for (let i = 0; i < n; i++) sq += (nov[i] - mean) * (nov[i] - mean);
    const thr = mean + 0.5 * Math.sqrt(sq / n), cand = [];
    for (let i = 8; i < n - 8; i++) { if (nov[i] < thr) continue; let top = true; for (let k = 1; k <= 8; k++) if (nov[i - k] > nov[i] || nov[i + k] >= nov[i]) { top = false; break; } if (top) cand.push(i); }
    cand.sort((a, b) => nov[b] - nov[a]);
    const cuts = [], minGap = 4 * meter;
    for (let c of cand) {
      if (!free) { const r = (((c - bar0) % meter) + meter) % meter; c += r <= meter / 2 ? -r : meter - r; } // snap to the bar line
      while (c < n && holds.some(([a, b]) => tb[c] > a + 1e-6 && tb[c] < b - 1e-6)) c += meter; // [play 8] nothing begins inside a held note: the next bar after it
      if (c < minGap || c > n - minGap) continue;
      if (cuts.some((x) => Math.abs(x - c) < minGap)) continue;
      cuts.push(c); if (cuts.length >= 30) break;
    }
    cuts.sort((a, b) => a - b);
    const secs = []; let a = 0;
    for (let k = 0; k <= cuts.length; k++) {
      const b = k < cuts.length ? cuts[k] : n; let s = 0; for (let i = a; i < b; i++) s += inten[i];
      secs.push({ t0: a === 0 ? 0 : tb[a], t1: b === n ? dur : tb[b], level: s / Math.max(1, b - a), beats: b - a, kind: 'build' }); a = b;
    }
    let top = 0; for (const s of secs) if (s.level > top) top = s.level;
    for (let k = 0; k < secs.length; k++) {
      const s = secs[k], prev = k > 0 ? secs[k - 1] : null;
      if (s.level >= Math.max(0.55, top - 0.12)) s.kind = 'peak';
      else if (prev && k + 1 < secs.length && s.level < 0.5 && prev.level - s.level >= 0.22 && s.beats <= 16 * meter) s.kind = 'break';
      else if (s.level < 0.38) s.kind = 'calm';
    }
    let peakT = 0; for (const s of secs) if (s.kind === 'peak') peakT += s.t1 - s.t0;
    if (peakT > 0.55 * dur && secs.length > 2) for (const s of secs) if (s.kind === 'peak' && s.level < top - 0.05) s.kind = 'build';
    return secs;
  }
  function keyOf() {
    let sum = 0; for (let i = 0; i < 12; i++) sum += chroma[i];
    if (!(sum > 1e-6)) return { tonic: 2, minor: false };
    const corr = (prof, rot) => { let ma = 0, mb = 0; for (let i = 0; i < 12; i++) { ma += chroma[(i + rot) % 12]; mb += prof[i]; } ma /= 12; mb /= 12; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < 12; i++) { const a = chroma[(i + rot) % 12] - ma, b = prof[i] - mb; ab += a * b; aa += a * a; bb += b * b; } return ab / Math.sqrt(aa * bb + 1e-12); };
    let best = -2, tonic = 0, minor = false;
    for (let r = 0; r < 12; r++) { const a = corr(KS_MAJOR, r), b = corr(KS_MINOR, r); if (a > best) { best = a; tonic = r; minor = false; } if (b > best) { best = b; tonic = r; minor = true; } }
    dbg.keyCorr = best;
    return { tonic, minor };
  }
  function finish(o) {
    const c = C.make(o);
    // [play 7b] optional chart fields: av (analyser version) · pass {len, n} (a short piece heard n times) · full (s of the file when cut at 12 min)
    c.av = VERSION;
    if (me.pass) { c.pass = me.pass; c.songs = passSongs(c, me.pass); }
    else c.songs = minSongs(c);
    if (reason === 'long') c.full = fullDur;
    me.chart = c; me.done = true; stage = 7;
  }
  /** [play 7b] one movement per pass: the seams snapped to the nearest downbeat. */
  function passSongs(c, P) {
    const snap = (t) => { let best = t, bd = 1e9; for (let i = c.free ? 0 : c.bar0; i < c.beats.length; i += c.free ? 1 : c.meter) { const d = Math.abs(c.beats[i] - t); if (d < bd) { bd = d; best = c.beats[i]; } } return best; };
    const a = snap(P.len), b = snap(2 * P.len);
    return b > a + 1 && a > 1 && c.dur > b + 1 ? [{ t0: 0, t1: a }, { t0: a, t1: b }, { t0: b, t1: c.dur }] : c.songs;
  }
  /** [play 7b] no movement shorter than 12 s: else the plain thirds on bar lines. */
  function minSongs(c) {
    if (c.songs.every((g) => g.t1 - g.t0 >= 12)) return c.songs;
    const snap = (t) => { let best = t, bd = 1e9; for (let i = c.bar0; i < c.beats.length; i += c.meter) { const d = Math.abs(c.beats[i] - t); if (d < bd) { bd = d; best = c.beats[i]; } } return best; };
    const a = snap(c.dur / 3), b = snap(2 * c.dur / 3);
    return a >= 12 && b - a >= 12 && c.dur - b >= 12 ? [{ t0: 0, t1: a }, { t0: a, t1: b }, { t0: b, t1: c.dur }] : c.songs;
  }

  const STAGES = [sLevel, sFrame, sChroma, sFlux, sTempo, sBeats, sPost];
  const SHARE = [0.03, 0.72, 0.13, 0.01, 0.06, 0.03, 0.02], TOTAL = () => [maxLen, F, F2, F, nW, F, 8];
  function progress() {
    if (me.done) return 1;
    let p = 0; const tot = TOTAL();
    for (let i = 0; i < stage && i < 7; i++) p += SHARE[i];
    if (stage < 7) p += SHARE[stage] * Math.min(1, pos / Math.max(1, tot[stage]));
    return Math.min(0.999, p);
  }
  /** Work for about `ms` milliseconds (by opts.clock; without a clock: ms × 8 units). Returns progress; 1 when done. */
  function step(ms) {
    const clock = opts.clock, t0 = clock ? clock() : 0, budget = ms > 0 ? ms : 8; let n = 0, u0 = t0, unit = 0;
    while (stage < 7) {
      STAGES[stage]();
      n++;
      if (clock) { // [play 7b] the clock is read after every unit · [play 8] and the slice ends when one more as long as its longest would not fit
        const t = clock(); if (t - u0 > unit) unit = t - u0; u0 = t; if (t - t0 + unit >= budget) break;
      } else if (n >= budget * 8) break;
    }
    return (me.progress = progress());
  }
  return me;
}

/** Audio → chart in one call. */
function fromAnalysis(pcm, sampleRate, opts) { const j = job(pcm, sampleRate, opts); while (j.step(64) < 1); return j.chart; }

WB.analyse = { job, fromAnalysis, makeBands, FREE_BELOW, VERSION, REPEAT_BELOW };
C.fromAnalysis = fromAnalysis;
})(typeof globalThis !== 'undefined' ? globalThis : this);
