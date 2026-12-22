// Dev-only: the look meter. Reads PNG screenshots (zero dependencies) and prints numbers that describe the picture,
// so "flat", "too bright for a night" and "no depth" can be measured instead of argued about.
//   node tools/lookstat.mjs a.png [b.png …] [--box x,y,w,h] [--json] [--check night|blue|dusk|day]
// Per image (display-referred sRGB, luma 0..255 Rec.709):
//   p5 p50 p95 mean   luma percentiles — how dark the darks, the middle and the lights are
//   range             p95 − p5 — the tonal range the picture uses
//   detail            RMS of (luma − its 9 px blur): leaf, blade and rock detail that survives the lighting
//   form              RMS of (25 px blur − 81 px blur): light-and-shade shapes the size of a tree or a boulder
//   layers            std of the 6 horizontal band means below the sky line (ground bands): planes separated by value
//   grain             mean |luma − median of its 3×3| over the lower 55 % of the frame: single-pixel speckle (dither, stipple,
//                     leaf-card confetti, aliasing) — what the eye reads as noise; smooth shading and clean edges give ~0
//   sat               mean HSV saturation of pixels brighter than 24
//   vivid             share of pixels with S > 0.55 and V > 0.5 — daylight-saturated colour
//   warm              share of vivid pixels whose hue is red → yellow
//   dark              share of pixels with luma < 28;  clip: share < 4 (crushed) / > 250 (burnt)
// --check prints PASS/FAIL against the targets of docs/CONTRACT.md §light for that hour.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

function decodePng(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG: ' + file);
  let o = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0; const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), tag = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (tag === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; interlace = d[12]; }
    else if (tag === 'IDAT') idat.push(d);
    else if (tag === 'IEND') break;
    o += 12 + len;
  }
  if (depth !== 8 || interlace || (type !== 2 && type !== 6)) throw new Error(`unsupported PNG (depth ${depth}, type ${type}, interlace ${interlace}): ${file}`);
  const ch = type === 6 ? 4 : 3, stride = w * ch, raw = zlib.inflateSync(Buffer.concat(idat));
  const px = new Uint8Array(w * h * 3), cur = new Uint8Array(stride), prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const x = raw[s + i], a = i >= ch ? cur[i - ch] : 0, up = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v;
      if (f === 0) v = x; else if (f === 1) v = x + a; else if (f === 2) v = x + up; else if (f === 3) v = x + ((a + up) >> 1);
      else { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) { const t = (y * w + x) * 3, q = x * ch; px[t] = cur[q]; px[t + 1] = cur[q + 1]; px[t + 2] = cur[q + 2]; }
    prev.set(cur);
  }
  return { w, h, px };
}

// separable box blur of a Float32 plane (radius r), edges clamped
function blur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0; const row = y * w;
    for (let i = -r; i <= r; i++) s += src[row + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) { tmp[row + x] = s / n; s += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
const rms = (a, b, n) => { let s = 0; for (let i = 0; i < n; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s / n); };

export function stat(file, box) {
  const img = decodePng(file);
  let { w, h } = img; let px = img.px;
  if (box) {
    const [bx, by, bw, bh] = box, c = new Uint8Array(bw * bh * 3);
    for (let y = 0; y < bh; y++) c.set(px.subarray(((by + y) * w + bx) * 3, ((by + y) * w + bx + bw) * 3), y * bw * 3);
    px = c; w = bw; h = bh;
  }
  const n = w * h, L = new Float32Array(n), hist = new Uint32Array(256);
  let mean = 0, satS = 0, satN = 0, vivid = 0, warm = 0, dark = 0, lo = 0, hi = 0;
  for (let i = 0; i < n; i++) {
    const r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; L[i] = l; mean += l; hist[Math.min(255, Math.round(l))]++;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0;
    if (l > 24) { satS += s; satN++; }
    if (l < 28) dark++; if (l < 4) lo++; if (l > 250) hi++;
    if (s > 0.55 && mx > 127) {
      vivid++;
      let hue = 0; const d = mx - mn;
      if (d) hue = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hue *= 60; if (hue >= 340 || hue <= 65) warm++;
    }
  }
  const pct = (p) => { let acc = 0; const t = p * n; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= t) return i; } return 255; };
  const b4 = blur(L, w, h, 4), b12 = blur(L, w, h, 12), b40 = blur(L, w, h, 40);
  // ground bands: rows below the sky line (the first row, from the top, whose mean saturation×value says "not sky" is
  // hard to know) — use the lower 55 % of the frame, six bands
  const y0 = Math.floor(h * 0.45), bands = [];
  for (let k = 0; k < 6; k++) {
    const ya = y0 + Math.floor((h - y0) * k / 6), yb = y0 + Math.floor((h - y0) * (k + 1) / 6); let s = 0;
    for (let y = ya; y < yb; y++) for (let x = 0; x < w; x++) s += L[y * w + x];
    bands.push(s / ((yb - ya) * w));
  }
  const bm = bands.reduce((a, c) => a + c, 0) / 6, layers = Math.sqrt(bands.reduce((a, c) => a + (c - bm) * (c - bm), 0) / 6);
  // grain: 3×3 median residual of luma below the sky band (stars would count as speckle)
  let grain = 0, gn = 0; { const m = new Float32Array(9);
    for (let y = Math.max(1, y0); y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let k = 0; for (let dy = -1; dy <= 1; dy++) { const row = (y + dy) * w + x; m[k++] = L[row - 1]; m[k++] = L[row]; m[k++] = L[row + 1]; }
      for (let i = 1; i < 9; i++) { const v = m[i]; let j = i - 1; while (j >= 0 && m[j] > v) { m[j + 1] = m[j]; j--; } m[j + 1] = v; }
      grain += Math.abs(L[y * w + x] - m[4]); gn++;
    } }
  const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000, r2 = (v) => Math.round(v * 100) / 100;
  return { file: path.basename(file), w, h, p5: pct(0.05), p50: pct(0.5), p95: pct(0.95), mean: r1(mean / n), range: pct(0.95) - pct(0.05),
    detail: r1(rms(L, b4, n)), form: r1(rms(b12, b40, n)), layers: r1(layers), grain: r2(gn ? grain / gn : 0), sat: r3(satN ? satS / satN : 0),
    vivid: r3(vivid / n), warm: r3(warm / n), dark: r3(dark / n), crushed: r3(lo / n), burnt: r3(hi / n) };
}

// Targets (docs/CONTRACT.md §light). A range is [min, max]; null = no bound.
export const TARGETS = {
  night: { p50: [16, 46], p5: [null, 14], p95: [120, null], range: [110, null], form: [12, null], grain: [null, 3.2], vivid: [null, 0.06], dark: [0.22, 0.75], crushed: [null, 0.06] },
  blue: { p50: [24, 62], p95: [130, null], range: [110, null], form: [11, null], grain: [null, 3.6] },
  dusk: { p50: [50, 110], p5: [null, 26], p95: [185, null], range: [150, null], form: [15, null], grain: [null, 5] },
  day: { p50: [78, 150], p5: [null, 38], p95: [205, null], range: [160, null], form: [15, null], grain: [null, 5.5], burnt: [null, 0.04] },
};
export function check(s, hour) {
  const T = TARGETS[hour], bad = [];
  for (const k in T) { const [a, b] = T[k]; if ((a !== null && s[k] < a) || (b !== null && s[k] > b)) bad.push(`${k} ${s[k]} ∉ [${a ?? ''}, ${b ?? ''}]`); }
  return bad;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2), files = [];
  let box = null, json = false, hour = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--box') box = args[++i].split(',').map(Number);
    else if (args[i] === '--json') json = true;
    else if (args[i] === '--check') hour = args[++i];
    else files.push(args[i]);
  }
  if (!files.length) { console.error('usage: node tools/lookstat.mjs a.png [b.png …] [--box x,y,w,h] [--json] [--check night|blue|dusk|day]'); process.exit(2); }
  if (hour && !TARGETS[hour]) { console.error('unknown hour: ' + hour); process.exit(2); }
  let fail = 0; const rows = [];
  for (const f of files) {
    const s = stat(f, box); rows.push(s);
    if (json) continue;
    console.log(`${s.file.padEnd(22)} p5 ${String(s.p5).padStart(3)} p50 ${String(s.p50).padStart(3)} p95 ${String(s.p95).padStart(3)} range ${String(s.range).padStart(3)}  detail ${String(s.detail).padStart(4)} form ${String(s.form).padStart(4)} layers ${String(s.layers).padStart(4)} grain ${s.grain.toFixed(2)}  sat ${s.sat.toFixed(2)} vivid ${s.vivid.toFixed(3)} warm ${s.warm.toFixed(3)}  dark ${s.dark.toFixed(2)} crushed ${s.crushed.toFixed(3)} burnt ${s.burnt.toFixed(3)}`);
    if (hour) { const bad = check(s, hour); if (bad.length) { fail++; console.log('   FAIL ' + hour + ': ' + bad.join(' · ')); } else console.log('   PASS ' + hour); }
  }
  if (json) console.log(JSON.stringify(rows));
  process.exit(fail ? 1 : 0);
}
