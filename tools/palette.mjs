#!/usr/bin/env node
/* tools/palette.mjs — the colour structure of a picture (docs/api/paper.md §colour).
   node tools/palette.mjs <png…>            one line per picture
   node tools/palette.mjs --sheet out.jpg [--cols 3] <png…>   the pictures with their nine main colours as bars under them
   Everything in OKLab. lead / second / accent = shares of the colour mass (chroma-weighted) of the three strongest hue families
   (40° windows); neutral = share of pixels with C < .04; hot = share with C > .15; shade turn = hue of the shaded half of the
   leading family minus the lit half. Needs ImageMagick (`magick`) to decode. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const LUT = Float64Array.from({ length: 256 }, (_, i) => lin(i));
export const oklab = (R, G, B) => {
  const r = LUT[R], g = LUT[G], b = LUT[B], l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
export const hex = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return '#' + c.map((v) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('');
};
const NAMES = [[20, 'red'], [50, 'red-orange'], [70, 'orange'], [95, 'gold'], [115, 'yellow'], [135, 'yel-green'], [155, 'green'], [180, 'jade'], [210, 'cyan'], [245, 'sky'], [275, 'blue'], [305, 'violet'], [335, 'magenta'], [360, 'rose']];
const hname = (h) => { h = ((h % 360) + 360) % 360; for (const [a, n] of NAMES) if (h <= a) return n; return 'red'; };
export function measure(d, w, h, ch = 3) {
  const n = w * h, P = new Array(n), Cs = new Float64Array(n), Hs = new Float64Array(n);
  for (let i = 0; i < n; i++) { const o = i * ch, p = oklab(d[o], d[o + 1], d[o + 2]); P[i] = p; Cs[i] = Math.hypot(p[1], p[2]); Hs[i] = (Math.atan2(p[2], p[1]) * 180 / Math.PI + 360) % 360; }
  const Ls = P.map((p) => p[0]).sort((a, b) => a - b), q = (t) => Ls[Math.min(n - 1, Math.floor(t * n))], K = 9;
  let c = [P[n >> 1].slice()];
  while (c.length < K) { let bi = 0, bd = -1; for (let i = 0; i < n; i += 7) { let m = 1e9; for (const u of c) { const x = (P[i][0] - u[0]) * 0.8, y = P[i][1] - u[1], z = P[i][2] - u[2]; m = Math.min(m, x * x + y * y + z * z); } if (m > bd) { bd = m; bi = i; } } c.push(P[bi].slice()); }
  let cnt = [];
  for (let it = 0; it < 14; it++) {
    const s = c.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) { let b = 0, bd = 1e9; for (let k = 0; k < K; k++) { const x = (P[i][0] - c[k][0]) * 0.8, y = P[i][1] - c[k][1], z = P[i][2] - c[k][2], e = x * x + y * y + z * z; if (e < bd) { bd = e; b = k; } } const t = s[b]; t[0] += P[i][0]; t[1] += P[i][1]; t[2] += P[i][2]; t[3]++; }
    cnt = s.map((t) => t[3]); c = s.map((t, k) => (t[3] ? [t[0] / t[3], t[1] / t[3], t[2] / t[3]] : c[k]));
  }
  const pal = c.map((u, k) => ({ lab: u, share: cnt[k] / n, L: u[0], C: Math.hypot(u[1], u[2]), h: (Math.atan2(u[2], u[1]) * 180 / Math.PI + 360) % 360 })).sort((a, b) => b.share - a.share);
  // hue families: the strongest 40° window of the chroma mass, taken out, then the next
  const H = new Float64Array(72); let tot = 0; for (let i = 0; i < n; i++) if (Cs[i] >= 0.03) { H[Math.floor(Hs[i] / 5) % 72] += Cs[i]; tot += Cs[i]; }
  const left = H.slice(), fam = [];
  for (let f = 0; f < 4; f++) { let b = 0, bv = -1; for (let i = 0; i < 72; i++) { let v = 0; for (let k = 0; k < 8; k++) v += left[(i + k) % 72]; if (v > bv) { bv = v; b = i; } } let x = 0, y = 0; for (let k = 0; k < 8; k++) { const j = (b + k) % 72, a = (j * 5 + 2.5) * Math.PI / 180; x += left[j] * Math.cos(a); y += left[j] * Math.sin(a); left[j] = 0; } fam.push({ h: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, share: tot ? bv / tot : 0 }); }
  const mean = (f) => { let a = 0, b = 0, L = 0, k = 0; for (let i = 0; i < n; i++) if (f(i)) { L += P[i][0]; a += P[i][1]; b += P[i][2]; k++; } return k ? { L: L / k, C: Math.hypot(a, b) / k, h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, k } : null; };
  const near = (i, h) => { const x = Math.abs(Hs[i] - h) % 360; return Math.min(x, 360 - x) <= 25 && Cs[i] >= 0.03; };
  const lead = fam[0].h, inL = []; for (let i = 0; i < n; i++) if (near(i, lead)) inL.push(P[i][0]); inL.sort((a, b) => a - b); const mid = inL[inL.length >> 1] || 0.5;
  const share = (f) => { let k = 0; for (let i = 0; i < n; i++) if (f(i)) k++; return k / n; };
  return { p5: q(0.05), p50: q(0.5), p95: q(0.95), Cm: Cs.reduce((a, b) => a + b, 0) / n, C90: Float64Array.from(Cs).sort()[Math.floor(0.9 * n)], hot: share((i) => Cs[i] > 0.15), neutral: share((i) => Cs[i] < 0.04), dark: share((i) => P[i][0] < 0.35), pal, fam,
    lit: mean((i) => near(i, lead) && P[i][0] >= mid), shade: mean((i) => near(i, lead) && P[i][0] < mid), darks: mean((i) => P[i][0] <= q(0.2)), lights: mean((i) => P[i][0] >= q(0.8)), top: mean((i) => i < w * h * 0.18), bottom: mean((i) => i > w * h * 0.75) };
}
export function read(file, w = 160) { const h = Math.round(w * 9 / 16), d = execFileSync('magick', [file, '-resize', `${w}x${h}!`, '-depth', '8', 'rgb:-'], { maxBuffer: 1 << 26 }); return { d, w, h }; }
const f = (v) => (v == null ? '-' : v.toFixed(2)), z = (m) => (m ? `L${f(m.L)} C${f(m.C)} h${Math.round(m.h)}` : '-');
export const line = (name, m) => `${name.padEnd(22)} L ${f(m.p5)}/${f(m.p50)}/${f(m.p95)} dark ${f(m.dark)} | C ${f(m.Cm)} p90 ${f(m.C90)} hot ${f(m.hot)} neutral ${f(m.neutral)} | ` + m.fam.slice(0, 3).map((x) => `${hname(x.h)} ${Math.round(x.share * 100)}`).join(' · ') + ` | lit ${z(m.lit)} shade ${z(m.shade)} | darks ${z(m.darks)} lights ${z(m.lights)} | top ${z(m.top)} bottom ${z(m.bottom)}`;
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const a = process.argv.slice(2), files = []; let sheet = null, cols = 3;
  for (let i = 0; i < a.length; i++) { if (a[i] === '--sheet') sheet = a[++i]; else if (a[i] === '--cols') cols = +a[++i]; else files.push(a[i]); }
  if (!files.length) { console.error('usage: node tools/palette.mjs [--sheet out.jpg --cols 3] <png…>'); process.exit(2); }
  const cells = [];
  for (const file of files) {
    const { d, w, h } = read(file), m = measure(d, w, h); console.log(line(path.basename(file, '.png'), m));
    if (sheet) { const W = 640, bar = []; let x = 0; for (const p of m.pal) { const e = Math.round(x + p.share * W); bar.push('-fill', hex(p.lab), '-draw', `rectangle ${Math.round(x)},0 ${e},30`); x += p.share * W; } const t = `${sheet}.${cells.length}.png`; execFileSync('magick', ['(', file, '-resize', `${W}x`, ')', '(', '-size', `${W}x30`, 'xc:#222', ...bar, ')', '-append', t]); cells.push(t); }
  }
  if (sheet) { const rows = []; for (let i = 0; i < cells.length; i += cols) { const r = `${sheet}.r${i}.png`; execFileSync('magick', [...cells.slice(i, i + cols), '-background', '#222', '+append', r]); rows.push(r); } execFileSync('magick', [...rows, '-background', '#222', '-append', '-quality', '88', sheet]); for (const x of [...cells, ...rows]) fs.unlinkSync(x); console.log('sheet', sheet); }
}
