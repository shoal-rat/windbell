/* Runs every tests/*.test.cjs in its own Node process, several at a time. Usage: node tests/run.cjs [name-filter] [--jobs 5] [--strict]
   Many tests hold a rule to a number of milliseconds. Only a quiet machine can judge that, so those limits are three to four times as wide here (WB_SLOW)
   and a file that fails is run once more by itself. --strict keeps the real limits: use it alone on a quiet machine, with --jobs 1. */
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const at = process.argv.indexOf('--jobs'), JOBS = at > 0 ? Math.max(1, +process.argv[at + 1] || 1) : Math.max(1, Math.floor(os.cpus().length / 2));
const filter = process.argv.slice(2).find((a, i) => !a.startsWith('--') && process.argv[i + 1] !== '--jobs') || '';
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.cjs') && f.includes(filter));
// the longest first, so that nothing long is left for the end
const LONG = ['music', 'journey', 'duels-duelsA', 'duels-duelsB', 'duels-duelsC', 'sfx', 'quest', 'arts', 'score', 'world', 'terrain'], rank = (f) => { const i = LONG.findIndex((n) => f.startsWith(n)); return i < 0 ? 99 : i; };
files.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
const env = process.argv.includes('--strict') ? process.env : { ...process.env, WB_SLOW: process.env.WB_SLOW || '1' };
const alive = new Set(); for (const s of ['SIGINT', 'SIGTERM', 'SIGALRM', 'SIGHUP']) process.on(s, () => { for (const p of alive) p.kill(); process.exit(1); });   // nothing is left running behind a stopped run
const run = (f) => new Promise((done) => {
  const t0 = Date.now(), p = spawn(process.execPath, [path.join(__dirname, f)], { env }); let out = '', err = ''; alive.add(p);
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
  p.on('close', (code) => { alive.delete(p); done({ f, ok: code === 0, ms: Date.now() - t0, out, err }); });
});
const line = (r, note = '') => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.f}  (${r.ms} ms)${note}`);
(async () => {
  const queue = files.slice(), again = []; let failed = 0;
  await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => { while (queue.length) { const r = await run(queue.shift()); if (r.ok) line(r); else again.push(r.f); } }));
  for (const f of again) {
    const r = await run(f); line(r, r.ok ? '  second try, alone' : ''); if (r.ok) continue;
    failed++; console.log(r.out.split('\n').slice(-15).join('\n') + r.err.split('\n').slice(0, 25).join('\n'));
  }
  console.log(failed ? `${failed} of ${files.length} test files failed` : `all ${files.length} test files passed`);
  process.exit(failed ? 1 : 0);
})();
