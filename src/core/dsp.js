/* WB.dsp — small signal kit for the music analyser (pure, deterministic, no allocation in the hot calls).
   Owner: orchestrator. Used by src/music/analyse.js; anything that needs a spectrum may use it. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};

/** Plan for a radix-2 FFT of size n (power of two). */
function fftPlan(n) {
  const levels = Math.round(Math.log2(n));
  if ((1 << levels) !== n) throw new Error('fftPlan: n must be a power of two');
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < levels; b++) r |= ((i >>> b) & 1) << (levels - 1 - b); rev[i] = r; }
  const cos = new Float64Array(n >> 1), sin = new Float64Array(n >> 1);
  for (let i = 0; i < (n >> 1); i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  return { n, rev, cos, sin };
}

/** Forward FFT in place: X[k] = Σ x[j]·e^(−2πi·jk/n). re, im: Float64Array(n). */
function fft(plan, re, im) {
  const n = plan.n, rev = plan.rev, cos = plan.cos, sin = plan.sin;
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = i, k = 0; j < i + half; j++, k += step) {
        const l = j + half, c = cos[k], s = sin[k];
        const tr = re[l] * c + im[l] * s, ti = im[l] * c - re[l] * s;
        re[l] = re[j] - tr; im[l] = im[j] - ti; re[j] += tr; im[j] += ti;
      }
    }
  }
}

/** Periodic Hann window. */
function hann(n) { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); return w; }

/** Centred moving mean with half-width h (window 2h+1, shrinking at the ends). */
function movingMean(a, h, out) {
  const n = a.length; out = out || new Float32Array(n);
  let s = 0, lo = 0, hi = -1;
  for (let i = 0; i < n; i++) {
    const L = Math.max(0, i - h), R = Math.min(n - 1, i + h);
    while (hi < R) s += a[++hi];
    while (lo < L) s -= a[lo++];
    out[i] = s / (R - L + 1);
  }
  return out;
}

/** p-quantile (0..1) of an array (copy + sort; call it sparingly). */
function quantile(a, p) {
  const n = a.length; if (!n) return 0;
  const b = Float64Array.from(a).sort();
  const x = Math.min(n - 1, Math.max(0, p * (n - 1))), i = Math.floor(x), f = x - i;
  return i + 1 < n ? b[i] * (1 - f) + b[i + 1] * f : b[i];
}

/** Offset (−0.5..0.5) of the vertex of the parabola through three samples around a peak. */
function parabola(a, b, c) { const d = a - 2 * b + c; return d < -1e-12 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / d)) : 0; }

WB.dsp = { fftPlan, fft, hann, movingMean, quantile, parabola };
})(typeof globalThis !== 'undefined' ? globalThis : this);
