// The whole browser suite, its parts side by side: node tests/browser.all.mjs [--bundle] [--page x.html] [--only a,b] [--jobs 2]
// Every part of tests/browser.test.mjs runs in its own private, muted Chrome (WB_ONLY=<part>). A part that fails is run once more by itself:
// some parts hold a rule to a number of milliseconds, and only a quiet machine can judge that. Exit 1 when a part fails twice.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../tools/cdp.mjs';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const PARTS = ['desktop', 'music', 'mobile', 'ui2', 'library', 'door', 'guide', 'arts', 'near', 'touch', 'first15', 'mouse'];
const parts = opt('only', '') ? opt('only', '').split(',') : PARTS, jobs = Math.max(1, +opt('jobs', 2) || 1);
let page = opt('page', 'index.html');
if (args.includes('--bundle')) { // built once here, not once in every part
  const r = spawnSync('python3', [path.join(ROOT, 'tools/bundle.py')], { encoding: 'utf8' }); if (r.status !== 0) { console.error(r.stdout, r.stderr); process.exit(1); }
  page = 'Windbell_Play.html';
}
const alive = new Set(); for (const s of ['SIGINT', 'SIGTERM', 'SIGALRM', 'SIGHUP']) process.on(s, () => { for (const p of alive) p.kill('SIGTERM'); setTimeout(() => process.exit(1), 1500); });
const run = (part) => new Promise((done) => {
  const t0 = Date.now(), p = spawn(process.execPath, [path.join(ROOT, 'tests/browser.test.mjs'), '--page', page], { env: { ...process.env, WB_ONLY: part } });
  let out = ''; alive.add(p); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => { alive.delete(p); done({ part, ok: code === 0, s: ((Date.now() - t0) / 1000).toFixed(0), out }); });
});
const queue = parts.slice(), again = []; let failed = 0;
const line = (r, note = '') => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.part}  (${r.s} s, ${(r.out.match(/✓/g) || []).length} checks)${note}`);
console.log(`browser suite: ${page}, ${parts.length} parts, ${jobs} at a time`);
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => { while (queue.length) { const r = await run(queue.shift()); if (r.ok) line(r); else { again.push(r.part); console.log(`....  ${r.part} failed (${(r.out.match(/FAIL at step.*/) || ['no message'])[0].slice(0, 160)}); once more by itself later`); } } }));
for (const part of again) { const r = await run(part); line(r, ' second run, alone'); if (!r.ok) { failed++; console.log(r.out.split('\n').slice(-14).join('\n')); } }
console.log(failed ? `${failed} part(s) failed` : 'all parts pass'); process.exit(failed ? 1 : 0);
