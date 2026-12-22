// Films the game frame by frame. node tools/film/film.mjs tools/film/shots.mjs [--out dir] [--only a,b] [--w 1920 --h 1080 --scale 2] [--fps 60] [--q ultra] [--mbps 140] [--still 0.5,2] [--page file] [--draft]
// A shot: { id, dur (s), dom?: true (the interface is in the picture: screenshots), pre (s, stepped before the first picture), open: 'js once, live clock', set: 'js once, clock held', each: '(t, i) => { … }' }
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { launch, pageUrl, sleep } from '../cdp.mjs'; import { bots } from './bots.mjs';
const A = process.argv.slice(2), opt = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1]; }, has = (n) => A.includes('--' + n), DRAFT = has('draft');
const HERE = path.dirname(new URL(import.meta.url).pathname), WORK = path.resolve(HERE, '../../.tmp/film'), OUT = path.resolve(opt('out', path.join(WORK, 'raw'))), W = +opt('w', DRAFT ? 960 : 1920), H = +opt('h', DRAFT ? 540 : 1080), S = +opt('scale', DRAFT ? 1 : 2), FPS = +opt('fps', DRAFT ? 30 : 60), Q = opt('q', DRAFT ? 'med' : 'ultra'), MBPS = +opt('mbps', DRAFT ? 12 : 140), STILL = opt('still', '').split(',').filter(Boolean).map(Number);
const { shots, lib = '' } = await import(path.resolve(A[0]) + '?' + Date.now()); if (shots[0].part) { const { grid } = await import('./grid.mjs'); for (const q of grid(shots, FPS)) q.s.dur = q.n / FPS; } const only = opt('only', '').split(',').filter(Boolean), list = shots.filter((s) => !only.length || only.includes(s.id)); if (!list.length) throw new Error('no such shot');
fs.mkdirSync(OUT, { recursive: true });
/** A film made from screenshots → the same raw stream + sizes of its pictures (for the cutting page). */
async function toRaw(f) { const sh = (c, a) => new Promise((ok) => { let o = ''; const p = spawn(c, a, { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => { o += d; }); p.on('close', () => ok(o)); });
  await sh('ffmpeg', ['-v', 'error', '-y', '-i', f + '.mp4', '-c', 'copy', '-bsf:v', 'hevc_mp4toannexb', '-f', 'hevc', f + '.h265']); const o = await sh('ffprobe', ['-v', 'error', '-f', 'hevc', '-show_entries', 'packet=size,flags', '-of', 'csv=p=0', f + '.h265']);
  fs.writeFileSync(f + '.idx.json', JSON.stringify(o.trim().split('\n').map((l) => { const [n, k] = l.split(','); return [+n, k.includes('K') ? 1 : 0]; }))); fs.rmSync(f + '.mp4', { force: true }); }
const b = await launch({ width: W, height: H, scale: S }); let bad = 0; const T0 = Date.now(), at = () => ((Date.now() - T0) / 1000).toFixed(0) + ' s';
try {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(HERE, 'clock.js'), 'utf8') });
  let where = '';
  for (const s of list) {
    const q = s.q || Q, want = (s.title ? 'title' : 'shot') + q + (s.lang || '');
    if (where !== want || s.fresh) { where = want; await b.goto(pageUrl(opt('page', 'index.html'), (s.title ? '' : 'shot=1&') + 'q=' + q + (s.lang ? '&lang=' + s.lang : ''))); await b.waitFor('window.__wb && __wb.ready && __wb.ready.then(() => true)', { timeout: 90000 });
      await b.evaluate(fs.readFileSync(path.join(HERE, 'inpage.js'), 'utf8') + ';1'); await b.evaluate(bots + ';1'); if (lib) await b.evaluate(lib + ';1');
      await b.evaluate(`(() => { const t = __wb.time; window.__hour = undefined; window.__setHour = t; __wb.time = (h) => { window.__hour = h; return t(h); }; return 1; })()`); }
    if (s.file) await b.evaluate(`(() => { const s = atob(${JSON.stringify(fs.readFileSync(path.join(WORK, s.file)).toString('base64'))}), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); window.songFile = new File([u], ${JSON.stringify(s.name || 'song.m4a')}, { type: 'audio/mp4' }); return 1; })()`);
    await b.evaluate(`__clock.creep = ${+s.creep || 0}; 1`);
    await b.evaluate(`__film.reset(${JSON.stringify({ px: W * H * S * S, fps: FPS, w: W * S, h: H * S, mbps: MBPS, dom: !!s.dom, title: !!s.title })})`);
    await b.evaluate('window.__hour = undefined; 1');
    if (s.open) await b.evaluate(`(async () => { ${s.open} })()`);
    for (let i = 0; i < 600; i++) { if (await b.evaluate('__wb.idle()')) break; await sleep(50); }
    await b.evaluate(`__clock.hold(); if (window.__hour !== undefined) __setHour(__hour); __film.log = []; __film.at = 0; __film.each = ${s.each || 'null'}; 1`);
    if (s.set) await b.evaluate(`(async () => { ${s.set} })()`);
    // the run-up is drawn small (nobody sees it); the last 40 pictures at full size again, so that blur and light have settled
    const small = (px) => b.evaluate(`(() => { const V = WB.view; if (V.q) V.q.maxPixels = ${px}; V.resize && V.resize(); return 1; })()`), PRE = Math.round((s.pre || 0) * 60), slim = !DRAFT && !s.dom && PRE > 90; if (slim) await small(960 * 540);
    for (let left = PRE; left > 0;) { const n = slim && left > 40 ? Math.min(30, left - 40) : Math.min(30, left); await b.evaluate(`__film.run(${n}, false, ${-left})`); left -= n; if (slim && left === 40) await small(W * H * S * S + 10); }
    const N = Math.round(s.dur * FPS), f = path.join(OUT, s.id), t0 = Date.now(); await b.evaluate('__film.log = []; 1');
    if (STILL.length) { let i = 0; for (const t of STILL) { const k = Math.min(N - 1, Math.round(t * FPS)); while (i <= k) { const n = Math.min(20, k - i + 1); await b.evaluate(`__film.run(${n}, false, ${i})`); i += n; } await b.screenshot(`${f}@${t}.png`); } }
    else if (s.dom) { const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-c:v', 'hevc_videotoolbox', '-b:v', MBPS + 'M', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p', f + '.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (let i = 0; i < N; i++) { await b.evaluate(`__film.run(1, false, ${i})`); const r = await b.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true }); if (!ff.stdin.write(Buffer.from(r.data, 'base64'))) await new Promise((ok) => ff.stdin.once('drain', ok)); }
      ff.stdin.end(); await new Promise((ok) => ff.on('close', ok)); await toRaw(f); }
    else { const fd = fs.openSync(f + '.h265', 'w'); await b.evaluate('__film.open()'); for (let i = 0; i < N; i += 12) { const r = await b.evaluate(`__film.run(${Math.min(12, N - i)}, true, ${i})`, { timeout: 110000 }); if (r) fs.writeSync(fd, Buffer.from(r, 'base64')); } const r = await b.evaluate('__film.close()'); if (r) fs.writeSync(fd, Buffer.from(r, 'base64')); fs.closeSync(fd); fs.writeFileSync(f + '.idx.json', JSON.stringify(await b.evaluate('__film.idx'))); }
    fs.writeFileSync(f + '.json', JSON.stringify({ id: s.id, dur: s.dur, fps: FPS, log: await b.evaluate('__film.log') }));
    await b.evaluate('__film.each = null; __film.cam = null; __clock.go(); 1');
    console.log(`${at()} ${s.id} ${N} frames · ${((Date.now() - t0) / Math.max(1, N)).toFixed(0)} ms each${b.errors.length ? ' · ERR ' + b.errors.splice(0).slice(0, 3).join(' | ').slice(0, 400) : ''}`);
  }
} catch (e) { bad = 1; console.error(at(), 'FAIL', e.message, b.errors.slice(0, 5).join(' | ').slice(0, 900)); } finally { await b.close(); }
process.exit(bad);
