// Dev-only (owner: feel): a strip of frames after one action, in ONE page and ONE GPU turn, on a fixed 60 fps clock.
//   node tools/strip.mjs --out .tmp/agents/feel/<name>/ [--q high|med|low] [--eval "<setup js>"] [--settle 40]
//        [--keys "KeyW,ShiftLeft"] [--hold 0] [--do "<action js>"] [--at 0,1,2,4,8,16,32] [--hud] [--flow] [--w 1280 --h 720]
//        [--each "<js run before every frame>"] [--page index.html] [--allow-errors]
// The page opens with shot=1 (a game, no title). requestAnimationFrame is wrapped: every frame the game sees exactly
// 1/60 s pass, whatever the wall clock does, and between frames the harness may stop the clock to take a screenshot
// (the DOM HUD is in it). Order: setup eval → `settle` frames → keys held down → `hold` frames → `do` evaluated between
// two frames → the frame after it is offset 0 (the action's own frame); a PNG per offset: <out>/f<k>.png (k frames
// = k·16.7 ms after the action's frame). --flow: in-page, after each drawn frame the WebGL canvas is copied (WB.game.grab,
// 320×180) and the flow number is printed per offset ≥ 1: mean |Δluma| between that frame and the one before, over the
// outer ring (r 0.55…1 of the half diagonal) and the centre (r < 0.25). --print "<expr>" is logged at every offset.
// Exit code 1 when the page logged an error.
import fs from 'node:fs';
import path from 'node:path';
import { launch, pageUrl, sleep, ROOT } from './cdp.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : args[i + 1]; };
const flag = (name) => args.includes('--' + name);
const width = Number(opt('w', 1280)), height = Number(opt('h', 720));
const outDir = path.resolve(ROOT, opt('out', '.tmp/agents/feel/strip/'));
if (!outDir.startsWith(path.join(ROOT, '.tmp'))) { console.error('--out must lie under .tmp/'); process.exit(2); }
const at = String(opt('at', '0,1,2,4,8,16,32')).split(',').map(Number).filter((n) => n >= 0).sort((a, b) => a - b);
const q = opt('q', 'high'), hud = flag('hud'), flow = flag('flow'), printE = opt('print', '');

const CLOCK = `(() => {
  const S = window.__strip = { t: performance.now(), n: 0, hold: false, stopAt: -1, flow: null };
  const raf0 = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf0(function w() {
    if (S.hold) return raf0(w);
    S.t += 1000 / 60; S.n++;
    if (S.flow) WB.game.grab(S.flow.grab);
    if (S.each) S.each();
    cb(S.t);
    if (S.stopAt >= 0 && S.n >= S.stopAt) { S.hold = true; S.stopAt = -1; }
  });
  return true;
})()`;
const FLOW = `(() => {
  const S = window.__strip, W = 320, H = 180, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }), prev = new Float32Array(W * H), cur = new Float32Array(W * H);
  const F = S.flow = { have: false, ring: 0, mid: 0, grab(cv) {
    x.drawImage(cv, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
    for (let i = 0, j = 0; i < W * H; i++, j += 4) cur[i] = 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2];
    if (F.have) {
      let sr = 0, nr = 0, sm = 0, nm = 0; const hd = Math.hypot(W / 2, H / 2);
      for (let y = 0; y < H; y++) for (let k = 0; k < W; k++) {
        const r = Math.hypot(k + 0.5 - W / 2, y + 0.5 - H / 2) / hd, i = y * W + k, a = Math.abs(cur[i] - prev[i]);
        if (r >= 0.55) { sr += a; nr++; } else if (r < 0.25) { sm += a; nm++; }
      }
      F.ring = sr / nr; F.mid = sm / nm;
    }
    prev.set(cur); F.have = true;
  } };
  return true;
})()`;

const b = await launch({ width, height });
let code = 0;
try {
  await b.goto(pageUrl(opt('page', 'index.html'), `shot=1&q=${q}`));
  await b.waitFor('window.__wb&&__wb.ready&&__wb.ready.then(()=>true)', { timeout: 60000 });
  if (!hud) await b.evaluate('__wb.hud(false)');
  await b.evaluate(CLOCK);
  if (flow) await b.evaluate(FLOW);
  if (opt('each', '')) await b.evaluate(`(__strip.each = () => { ${opt('each', '')}; }, true)`);
  const setup = opt('eval', '');
  if (setup) console.log('eval:', JSON.stringify(await b.evaluate(setup)));
  const frames = async (n) => {
    if (n <= 0) return;
    await b.evaluate(`(__strip.stopAt = __strip.n + ${n}, __strip.hold = false, true)`);
    await b.waitFor('__strip.hold', { timeout: 60000, every: 15 });
  };
  if (setup) { await b.evaluate('__wb.frames(3)'); for (let i = 0; i < 300; i++) { if (await b.evaluate('__wb.idle()')) break; await sleep(50); } } // [orch] 8t: the land round the new place is built before the clock starts
  await b.evaluate('(__strip.hold = true, true)');
  await frames(Number(opt('settle', 40)));
  for (const k of (opt('keys', '') || '').split(',').filter(Boolean)) await b.keyDown(k);
  await frames(Number(opt('hold', 0)));
  const act = opt('do', '');
  if (act) console.log('do:', JSON.stringify(await b.evaluate(act)));
  fs.mkdirSync(outDir, { recursive: true });
  let done = -1;
  for (const k of at) {
    await frames(k - done); done = k;
    const f = path.join(outDir, `f${k}.png`);
    await b.screenshot(f);
    let line = `f${k} (+${(k * 1000 / 60).toFixed(0)} ms)`;
    if (flow) { const v = await b.evaluate('[__strip.flow.ring, __strip.flow.mid]'); line += ` flow ring ${v[0].toFixed(2)} mid ${v[1].toFixed(2)}`; }
    if (printE) line += ' ' + JSON.stringify(await b.evaluate(printE));
    console.log(line);
  }
  if (b.errors.length) { console.log('errors:', JSON.stringify(b.errors.slice(0, 12), null, 1)); if (!flag('allow-errors')) code = 1; }
} catch (e) {
  console.error('FAIL:', e.message); if (b.errors.length) console.error('errors:', JSON.stringify(b.errors.slice(0, 12), null, 1)); code = 1;
} finally { await b.close(); }
await sleep(10);
process.exit(code);
