// Dev-only: the HDR frame under the microscope. A screenshot cannot show a NEGATIVE or an invalid radiance — the tone
// curve clamps it to black — yet the bloom and every later pass read it. For each stop this tool teleports like the
// tour, then reads the resolved HDR frame back for N frames (the last colour blit of each frame, before post) and reports
// what it holds: NaN / Inf pixels, pixels below --neg, the most negative pixel and the hottest one.
//   node tools/hdrscan.mjs [--stops a,b] [--frames 40] [--q tier] [--off slot,…] [--neg -0.02] [--fail -2] [--w 1280 --h 720]
// Exit 1 when any frame holds an invalid pixel or one below --fail. Round 6d found −49 … −519 on sub-pixel far crowns
// (per-vertex light extrapolated outside the triangle under MSAA) and a bloom that turned them into a ball of light:
// docs/CONTRACT.md §light 「no negative light」.
import fs from 'node:fs';
import path from 'node:path';
import { launch, pageUrl, sleep, ROOT } from './cdp.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : args[i + 1]; };
const names = (opt('stops', 'spawn,isle-bamboo,maple-gorge,spawn-noon') || '').split(',').filter(Boolean);
const frames = Number(opt('frames', 40)), negT = Number(opt('neg', -0.02)), failT = Number(opt('fail', -2));
const tier = opt('q', ''), off = opt('off', '');
const W0 = Number(opt('w', 1280)), H0 = Number(opt('h', 720));
const tour = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tour.json'), 'utf8'));
const stops = names.map((n) => tour.find((s) => s.name === n)).filter(Boolean);
if (!stops.length) { console.error('no such stops'); process.exit(1); }

const WRAP = `(() => {
  const gl = WB.view.g.gl, orig = gl.blitFramebuffer.bind(gl);
  const S = window.__hdrscan = { on: false, log: [], err: 0 };
  let px = null;
  gl.blitFramebuffer = function (...a) {
    orig(...a);
    if (!S.on || a[8] !== gl.COLOR_BUFFER_BIT) return;
    const rd = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), dr = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    const w = a[6], h = a[7];
    if (!px || px.length !== w * h * 4) px = new Float32Array(w * h * 4);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, dr);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rd);
    const e = gl.getError(); if (e) { S.err = e; return; }
    let bad = 0, badAt = 0, neg = 0, mn = 0, mnAt = 0, mx = 0, mxAt = 0;
    for (let i = 0, n = w * h; i < n; i++) {
      const r = px[i * 4], g2 = px[i * 4 + 1], b = px[i * 4 + 2];
      if (!(r === r && g2 === g2 && b === b) || r > 1e30 || g2 > 1e30 || b > 1e30 || r < -1e30 || g2 < -1e30 || b < -1e30) { if (!bad) { badAt = i; S.what = (r !== r || g2 !== g2 || b !== b) ? 'NaN' : (r > 0 || g2 > 0 || b > 0 ? '+Inf' : '-Inf'); } bad++; continue; }
      const lo = r < g2 ? (r < b ? r : b) : (g2 < b ? g2 : b), hi = r > g2 ? (r > b ? r : b) : (g2 > b ? g2 : b);
      if (lo < ${negT}) neg++;
      if (lo < mn) { mn = lo; mnAt = i; }
      if (hi > mx) { mx = hi; mxAt = i; }
    }
    S.log.push([bad, neg, mn, mnAt % w, h - 1 - Math.floor(mnAt / w), mx, mxAt % w, h - 1 - Math.floor(mxAt / w), badAt % w, h - 1 - Math.floor(badAt / w)]);
  };
  return 1;
})()`;

const b = await launch({ width: W0, height: H0 });
let code = 0;
try {
  await b.goto(pageUrl(opt('page', 'index.html'), 'shot=1' + (tier ? '&q=' + tier : '') + (off ? '&off=' + off : '')));
  await b.waitFor('window.__wb && __wb.ready && __wb.ready.then(() => true)', { timeout: 60000 });
  await b.evaluate('__wb.freeze(true), __wb.hud(false), 1');
  await b.evaluate(WRAP);
  console.log(`${opt('page', 'index.html')} · ${tier || 'default tier'} · ${W0}×${H0} · ${frames} frames a stop · "neg" = pixels below ${negT} (mean per frame)`);
  console.log('stop'.padEnd(22) + 'frames invalid   neg  worst (at x,y)            hottest (at x,y)');
  for (const s of stops) {
    await b.evaluate(`__wb.tp(${s.tp.slice(0, 5).map(Number).join(',')})`);
    if (typeof s.time === 'number') await b.evaluate(`__wb.time(${s.time})`);
    if (s.eval) await b.evaluate(s.eval);
    await b.evaluate('__wb.frames(3)');
    for (let i = 0; i < 400; i++) { if (await b.evaluate('__wb.idle()')) break; await sleep(50); }
    // the frames right after arriving are the ones that matter: plants still build, light and fog still settle
    await b.evaluate('window.__hdrscan.log.length = 0, window.__hdrscan.on = true, 1');
    await b.evaluate(`__wb.frames(${frames})`);
    const r = JSON.parse(await b.evaluate('window.__hdrscan.on = false, JSON.stringify({ log: window.__hdrscan.log, err: window.__hdrscan.err, what: window.__hdrscan.what || "" })'));
    if (r.err || !r.log.length) { console.log(s.name.padEnd(22) + `not readable (GL error ${r.err}): this tier's HDR target is not a float target`); continue; }
    const L = r.log, n = L.length;
    const bad = L.reduce((a, e) => a + e[0], 0), neg = L.reduce((a, e) => a + e[1], 0) / n;
    const w = L.reduce((a, e) => (e[2] < a[2] ? e : a)), h = L.reduce((a, e) => (e[5] > a[5] ? e : a));
    const fail = bad > 0 || w[2] < failT;
    if (fail) code = 1;
    console.log(s.name.padEnd(22) + String(n).padStart(6) + String(bad).padStart(8) + neg.toFixed(1).padStart(6) + '  '
      + (w[2].toPrecision(3) + ' (' + w[3] + ',' + w[4] + ')').padEnd(26) + (h[5].toPrecision(3) + ' (' + h[6] + ',' + h[7] + ')').padEnd(22) + (fail ? '✗' : '✓'));
    if (bad) console.log('    invalid pixels: ' + L.map((e, i) => (e[0] ? 'frame ' + i + ': ' + e[0] + ' px, first at (' + e[8] + ',' + e[9] + ')' : '')).filter(Boolean).slice(0, 3).join(' · ') + ' · kind of the last one seen: ' + r.what);
  }
  if (b.errors.length) { console.log('page errors:\n' + b.errors.slice(0, 10).join('\n')); code = 1; }
} catch (e) {
  console.error('FAIL:', e.message); code = 1;
} finally { await b.close(); }
process.exit(code);
