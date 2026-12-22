// Dev-only: what a frame costs, and which module pays for it. Opens the game in a private muted headless Chrome, goes to
// tour stops, and times whole frames: N × WB.view.draw between two readPixels syncs (GPU timer queries are unusable in
// this Chrome), best of 4 runs. One page load per `off` set (?off=<slots> leaves those render modules out), so the
// difference to the first column is that module's share. Run it ALONE: every other GPU user makes the numbers lie.
//   node tools/cost.mjs [--stops maple-gorge,spawn-noon] [--off none,flora,terrain,fx,verbs,props,water,actors,sky,mist]
//                       [--q high] [--w 1440 --h 810] [--page index.html] [--n 13] [--toggle "name=js;name=js"] [--json]
//   --toggle: extra columns measured in the first (full) page, each `name=expression that switches something off`;
//             the expression's value is used as the expression that switches it back on if it is a string.
//   --togglefile name=file.js: the same, the expression read from a file (repeatable; for shader-chunk swaps).
//   --eval: for stops that carry an `eval` in tools/tour.json (a duel, an opened way): time the plain place first, then run
//           the stop's script and time again → column "+eval" (in brackets: minus what it adds).
// Prints ms per frame (lower is better) and, per off set, the saving against the full frame.
import fs from 'node:fs';
import path from 'node:path';
import { launch, pageUrl, sleep, ROOT } from './cdp.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : args[i + 1]; };
const flag = (name) => args.includes('--' + name);
const W = +opt('w', 1440), H = +opt('h', 810), N = +opt('n', 13), tier = opt('q', 'high'), page = opt('page', 'index.html');
const tour = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tour.json'), 'utf8'));
const stops = opt('stops', 'maple-gorge,spawn,spawn-noon').split(',').map((n) => { const s = tour.find((x) => x.name === n); if (!s) throw new Error('no tour stop ' + n); return s; });
const offs = opt('off', 'none').split(',');
const toggles = (opt('toggle', '') || '').split(';').filter(Boolean).map((s) => { const i = s.indexOf('='); return { name: s.slice(0, i), js: s.slice(i + 1) }; });
for (let i = 0; i < args.length; i++) if (args[i] === '--togglefile') { const v = args[++i], k = v.indexOf('='); toggles.push({ name: v.slice(0, k), js: fs.readFileSync(v.slice(k + 1), 'utf8') }); } // name=path of a .js file holding the expression

const BENCH = `window.__cost = (n) => { const V = WB.view, gl = V.g.gl, px = new Uint8Array(4), s = __wb.sim();
  const ui = { dt: 1 / 60, alpha: 0, focus: false, menu: false, photo: null, hud: false, events: [] };
  const sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  let best = 1e9; for (let r = 0; r < 4; r++) { V.draw(s, ui); sync(); const t0 = performance.now(); for (let i = 0; i < n; i++) V.draw(s, ui); sync(); best = Math.min(best, (performance.now() - t0) / n); }
  return best; }; 1`;

const rows = {}; // stop → {col: ms}
const cols = [];
const b = await launch({ width: W, height: H, alone: true }); // a frame cost is honest only alone on the GPU
try {
  for (const off of offs) {
    const col = off === 'none' ? 'full' : '−' + off;
    cols.push(col);
    await b.goto(pageUrl(page, 'shot=1&q=' + tier + (off === 'none' ? '' : '&off=' + off)));
    await b.waitFor('window.__wb && __wb.ready && __wb.ready.then(() => true)', { timeout: 180000 });
    await b.evaluate('__wb.freeze(true), __wb.hud(false), 1');
    await b.evaluate(BENCH);
    for (const s of stops) {
      await b.evaluate(`__wb.tp(${s.tp.join(',')}), __wb.time(${s.time || 0}), 1`);
      for (let i = 0; i < 900; i++) { if (await b.evaluate('__wb.idle()')) break; await sleep(50); }
      await b.evaluate('__wb.frames(12)');
      const r = rows[s.name] || (rows[s.name] = {});
      r[col] = await b.evaluate(`__cost(${N})`);
      if (off === 'none') {
        const st = await b.evaluate('(() => { const t = __wb.stats(); return { draws: t.draws, tris: t.tris }; })()');
        r.draws = st.draws; r.tris = st.tris;
        for (const t of toggles) {
          const back = await b.evaluate(t.js);
          await b.evaluate('__wb.frames(3)');
          r['−' + t.name] = await b.evaluate(`__cost(${N})`);
          if (typeof back === 'string') await b.evaluate(back);
          await b.evaluate('__wb.frames(3)');
        }
        // --eval: the stop's own script (a duel started by __wb.duel, a way opened) is run AFTER the plain frame was timed,
        // and the frame is timed again: column "+eval" = the place with it, in brackets what it adds. The duel is left afterwards.
        if (flag('eval') && s.eval) {
          await b.evaluate(s.eval); await b.evaluate('__wb.frames(8)');
          r['+eval'] = await b.evaluate(`__cost(${N})`);
          const st2 = await b.evaluate('(() => { const t = __wb.stats(); return { draws: t.draws }; })()'); r.draws = r.draws + '→' + st2.draws;
          await b.evaluate("(() => { const S0 = __wb.sim(); if (S0.phase !== 'explore' && WB.duel && WB.duel.retreat) { __wb.freeze(false); WB.duel.retreat(S0); __wb.freeze(true); } return 1; })()");
          await b.evaluate('__wb.frames(3)');
        }
      }
    }
    if (b.errors.length) { console.error('page errors (' + col + '):', b.errors.slice(0, 3).join(' | ')); b.errors.length = 0; }
  }
} finally { await b.close(); }

for (const t of toggles) cols.splice(1 + toggles.indexOf(t), 0, '−' + t.name);
if (flag('eval')) cols.splice(1, 0, '+eval');
if (flag('json')) { console.log(JSON.stringify({ w: W, h: H, tier, page, rows }, null, 1)); process.exit(0); }
const pad = (s, n) => String(s).padEnd(n), num = (x) => (x === undefined ? '    –' : x.toFixed(1).padStart(5));
console.log(`${page} · ${tier} · ${W}×${H} · ms per frame (best of 4 × ${N} frames); "−x" columns: the frame without x, and (what x costs)`);
console.log(pad('stop', 20) + pad('draws', 7) + pad('tris', 9) + cols.map((c) => pad(c, c === 'full' ? 7 : 15)).join(''));
for (const name of Object.keys(rows)) {
  const r = rows[name];
  console.log(pad(name, 20) + pad(r.draws ?? '', 7) + pad(r.tris ?? '', 9) + cols.map((c) => (c === 'full' ? pad(num(r.full), 7) : pad(num(r[c]) + ' (' + (r[c] === undefined ? '–' : (r.full - r[c]).toFixed(1)) + ')', 15))).join(''));
}
