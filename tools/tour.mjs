// Dev-only: screenshot tour. Opens the game once with ?shot=1 in a private muted headless Chrome, then for
// each stop of tools/tour.json teleports, waits for __wb.idle() and a few frames, and saves a PNG.
//   node tools/tour.mjs [--only name[,name]] [--out dir] [--q tier] [--w 1280 --h 720] [--page index.html] [--pre "<js>"] [--time 0.42] [--lang en]
//   node tools/tour.mjs --init      regenerate tools/tour.json starter stops from WB.world (Node, no browser)
// stop: {name, tp:[x,y,z,yaw,pitch], time?, q?, w?, h?, eval?}. Exit 1 when the page logged any error.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, pageUrl, sleep, ROOT } from './cdp.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : args[i + 1]; };
const flag = (name) => args.includes('--' + name);
const TOUR = path.join(ROOT, 'tools/tour.json');

if (flag('init')) {
  const WB = createRequire(import.meta.url)(path.join(ROOT, 'tests/load.cjs'));
  const W = WB.world, r1 = (n) => Math.round(n * 10) / 10, sp = W.spawn;
  const stops = [{ name: 'spawn', tp: [sp.pos.x, sp.pos.y, sp.pos.z, 0, -0.05] }];
  for (const isl of W.islands) {
    if (isl.region !== 'home' || !isl.name) continue;
    const s = W.sample(isl, isl.x, isl.z, {});
    stops.push({ name: 'isle-' + isl.id, tp: [r1(isl.x), r1(s.top + 25), r1(isl.z - 60), 0, -0.32] });
  }
  for (const g of W.gates) stops.push({ name: 'gate-' + g.id, tp: [r1(g.arena.x), r1(g.arena.y + 28), r1(g.arena.z - g.trigger - 40), 0, -0.08] });
  stops.push({ name: 'overview', tp: [0, 320, -720, 0, -0.42] });
  fs.writeFileSync(TOUR, '[\n' + stops.map((s) => ' ' + JSON.stringify(s)).join(',\n') + '\n]\n');
  console.log(`wrote ${stops.length} stops → ${path.relative(ROOT, TOUR)}`);
  process.exit(0);
}

const only = (opt('only', '') || '').split(',').filter(Boolean);
const outDir = path.resolve(ROOT, opt('out', '.tmp/shots/tour'));
const tier = opt('q', '');
const stops = JSON.parse(fs.readFileSync(TOUR, 'utf8')).filter((s) => !only.length || only.includes(s.name));
if (opt('time', '')) for (const s of stops) { s.time = Number(opt('time', '')); s.name += '@' + opt('time', ''); }   // --time 0.42: every stop at this hour (0 midnight … 0.5 noon)
if (!stops.length) { console.error('no stops'); process.exit(1); }
const W0 = Number(opt('w', 1280)), H0 = Number(opt('h', 720));
const b = await launch({ width: W0, height: H0 });
let code = 0;
try {
  await b.goto(pageUrl(opt('page', 'index.html'), 'shot=1' + (tier ? '&q=' + tier : '') + (opt('lang', '') ? '&lang=' + opt('lang', '') : '')));
  await b.waitFor('window.__wb && __wb.ready && __wb.ready.then(() => true)', { timeout: 60000 });
  await b.evaluate('__wb.freeze(true), __wb.hud(false), 1');
  if (opt('pre', '')) await b.evaluate(opt('pre', ''));   // --pre "<js>": once after load, before the first stop (A / B of a live knob)
  let size = [W0, H0];
  for (const s of stops) {
    const w = s.w || W0, h = s.h || H0;
    if (w !== size[0] || h !== size[1]) { await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); size = [w, h]; await sleep(200); }
    const t0 = Date.now();
    if (s.q || tier) await b.evaluate(`__wb.quality(${JSON.stringify(s.q || tier)})`);
    // every stop starts at rest: an earlier stop may have let the sim run (a held key, wind riding) and that state would blur every later picture
    await b.evaluate(`(() => { window.dispatchEvent(new Event('blur')); for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyQ', 'KeyE']) window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); const p = __wb.sim().p; p.wind = 0; p.speed = 0; if ('windOn' in p) p.windOn = false; if (WB.feel) WB.feel.rush = 0; const S0 = __wb.sim(); if (S0.phase !== 'explore' && WB.duel && WB.duel.retreat) { __wb.freeze(false); WB.duel.retreat(S0); S0.note = null; } if (S0.lit) { if (!window.__tourLit) window.__tourLit = Array.from(S0.lit); else { S0.lit.clear(); for (const k of window.__tourLit) S0.lit.add(k); } } __wb.freeze(true); if (__wb.photo) __wb.photo(null); return 1; })()`);
    await b.evaluate(`__wb.tp(${s.tp.slice(0, 5).map(Number).join(',')})`);
    await b.evaluate('(WB.view && WB.view.snapCamera && WB.view.snapCamera(), 1)');   // the camera starts at this stop's pose, whatever the stop before left in its springs
    if (typeof s.time === 'number') await b.evaluate(`__wb.time(${s.time})`);
    if (s.eval) await b.evaluate(s.eval);
    await b.evaluate('__wb.frames(3)');
    for (let i = 0; i < 400; i++) { if (await b.evaluate('__wb.idle()')) break; await sleep(50); }
    await b.evaluate('__wb.frames(4)');
    const file = path.join(outDir, s.name + '.png');
    await b.screenshot(file);
    const st = await b.evaluate('__wb.stats()');
    console.log(`${s.name.padEnd(16)} ${String(Date.now() - t0).padStart(5)} ms  fps ${Math.round(st.fps)} draws ${st.draws}  → ${path.relative(ROOT, file)}`);
  }
  if (b.errors.length) { console.log('page errors:\n' + b.errors.slice(0, 20).join('\n')); code = 1; }
} catch (e) {
  console.error('FAIL:', e.message); if (b.errors.length) console.error('page errors:\n' + b.errors.slice(0, 20).join('\n')); code = 1;
} finally { await b.close(); }
process.exit(code);
