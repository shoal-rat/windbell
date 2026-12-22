// Dev-only: the look meter over a whole tour folder — one table, one verdict per stop, optional comparison with an older folder.
//   node tools/looktour.mjs <shots dir> [--against <older dir>] [--tour tools/tour.json] [--only a,b] [--group land-,fx-] [--json]
// Every stop of the tour that has <name>.png in the folder is measured (tools/lookstat.mjs) and checked against the targets of
// docs/CONTRACT.md §light for its hour (taken from the stop's time). Close-up stops (a rock at 3 m, a ring at 5 m) are measured too,
// but the targets describe open views, so they are listed as "close" and left out of the pass count. Exit code 0 always: this is a report.
import fs from 'node:fs';
import path from 'node:path';
import { stat, check } from './lookstat.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const dir = args[0] && !args[0].startsWith('--') ? path.resolve(args[0]) : null;
if (!dir) { console.error('usage: node tools/looktour.mjs <shots dir> [--against <older dir>] [--tour file] [--only a,b] [--group prefix,…] [--json]'); process.exit(2); }
const old = opt('against', null) ? path.resolve(opt('against')) : null;
const only = (opt('only', '') || '').split(',').filter(Boolean);
const group = (opt('group', '') || '').split(',').filter(Boolean);
const tour = JSON.parse(fs.readFileSync(path.resolve(ROOT, opt('tour', 'tools/tour.json')), 'utf8'));

// The hour class of a stop (sim time: 0 midnight · 0.25 sunrise · 0.5 noon · 0.75 sunset).
export const hourOf = (t) => { t = ((t || 0) % 1 + 1) % 1; return t < 0.2 || t >= 0.82 ? 'night' : t < 0.24 || t > 0.78 ? 'blue' : t < 0.31 || t > 0.69 ? 'dusk' : 'day'; };
// Stops whose frame is filled by one near thing: the open-view targets do not apply to them.
const CLOSE = /^(land-rock3|land-rock30|land-path|land-maplefloor|land-cliff|land-under|fx-ring-5|fx-bell-near|figures-|foliage-cedar|foliage-under|gate-moongate|bamboo-inside)/;

const rows = [];
for (const s of tour) {
  if (only.length && !only.includes(s.name)) continue;
  if (group.length && !group.some((g) => s.name.startsWith(g))) continue;
  const f = path.join(dir, s.name + '.png');
  if (!fs.existsSync(f)) continue;
  const m = stat(f), hour = hourOf(s.time), bad = check(m, hour), close = CLOSE.test(s.name);
  const row = { name: s.name, hour, close, ...m, bad };
  if (old) { const g = path.join(old, s.name + '.png'); if (fs.existsSync(g)) row.was = stat(g); }
  rows.push(row);
}
if (args.includes('--json')) { console.log(JSON.stringify(rows)); process.exit(0); }

const pad = (v, n) => String(v).padStart(n);
const d = (r, k) => (r.was ? pad((r[k] - r.was[k] >= 0 ? '+' : '') + Math.round((r[k] - r.was[k]) * 10) / 10, 6) : '      ');
console.log('stop'.padEnd(22) + 'hour   p5 p50 p95 range  form layers grain vivid  dark' + (old ? '   Δp50 Δrange  Δform' : '') + '  verdict');
const tally = {};
for (const r of rows) {
  const t = (tally[r.hour] = tally[r.hour] || { n: 0, pass: 0, close: 0 });
  if (r.close) t.close++; else { t.n++; if (!r.bad.length) t.pass++; }
  console.log(r.name.padEnd(22) + r.hour.padEnd(6) + pad(r.p5, 3) + pad(r.p50, 4) + pad(r.p95, 4) + pad(r.range, 6) + pad(r.form, 6) + pad(r.layers, 7) + pad(r.grain.toFixed(1), 6) + pad(r.vivid.toFixed(3), 6) + pad(r.dark.toFixed(2), 6)
    + (old ? ' ' + d(r, 'p50') + ' ' + d(r, 'range') + ' ' + d(r, 'form') : '') + '  ' + (r.close ? '(close) ' : '') + (r.bad.length ? 'FAIL ' + r.bad.map((b) => b.split(' ∉')[0]).join(' · ') : 'PASS'));
}
console.log('');
for (const h of ['night', 'blue', 'dusk', 'day']) if (tally[h]) console.log(`${h.padEnd(6)} open views ${tally[h].pass}/${tally[h].n} pass` + (tally[h].close ? ` · ${tally[h].close} close-ups not counted` : ''));
const med = (k, f) => { const v = rows.filter(f).map((r) => r[k]).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : '-'; };
for (const h of ['night', 'day']) if (tally[h]) console.log(`${h.padEnd(6)} median of open views: p5 ${med('p5', (r) => r.hour === h && !r.close)} · p50 ${med('p50', (r) => r.hour === h && !r.close)} · p95 ${med('p95', (r) => r.hour === h && !r.close)} · range ${med('range', (r) => r.hour === h && !r.close)} · form ${med('form', (r) => r.hour === h && !r.close)}`);
