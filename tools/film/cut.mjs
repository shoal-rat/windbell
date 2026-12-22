// Cuts the film. node tools/film/cut.mjs [--raw dir] [--cap dir] [--sound wav] [--out dir] [--fps 60] [--w 3840 --h 2160] [--mbps 90] [--only a,b] [--jobs 2] [--name film]
// Every shot becomes a finished piece (captions pasted on), then the pieces are joined without another pass. A piece that is newer than its picture is kept.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { grid, LEN } from './grid.mjs';
const A = process.argv.slice(2), opt = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1]; }, HERE = path.dirname(new URL(import.meta.url).pathname), WORK = path.resolve(HERE, '../../.tmp/film'), P = (n, d) => path.resolve(opt(n, path.join(WORK, d)));
const RAW = P('raw', 'raw'), CAP = P('cap', 'cap'), OUT = P('out', 'cut'), SND = opt('sound', ''), FPS = +opt('fps', 60), W = +opt('w', 3840), H = +opt('h', 2160), MB = +opt('mbps', 90), JOBS = +opt('jobs', 2), only = opt('only', '').split(',').filter(Boolean), NAME = opt('name', 'film');
const { shots } = await import(path.resolve(HERE, 'shots.mjs')), { caps } = await import(path.resolve(HERE, 'caps.mjs')), G = grid(shots, FPS), K = W / 3840; fs.mkdirSync(path.join(OUT, 'p'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'c'), { recursive: true });
const run = (c, a) => new Promise((ok, no) => { let e = '', o = ''; const p = spawn(c, a, { stdio: ['ignore', 'pipe', 'pipe'] }); p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { e += d; }); p.on('close', (k) => (k ? no(new Error(c + ' ' + k + ' ' + e.slice(-900) + '\n' + a.join(' ').slice(0, 1500))) : ok(o))); });
const age = (f) => { try { return fs.statSync(f).mtimeMs; } catch (e) { return 0; } }, pool = async (L, n, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < L.length) { const k = i++; await f(L[k], k); } })); }, T0 = Date.now(), at = () => ((Date.now() - T0) / 1000).toFixed(0) + ' s';
// 1 · a caption = one film with holes in it: unfolds, stays, folds up
const C = caps.map((c) => ({ id: c.id, f0: Math.round(c.at * FPS), f1: Math.round((c.end || LEN) * FPS) }));
await pool(C, 4, async (c) => {
  const d = path.join(CAP, c.id), j = JSON.parse(fs.readFileSync(d + '.json', 'utf8')), f = c.file = path.join(OUT, 'c', c.id + '.mov'); Object.assign(c, { x: Math.round(j.x * K), y: Math.round(j.y * K) }); if (age(f) > age(d + '.json')) return;
  const n = c.f1 - c.f0, sp = FPS / 60, hold = n / sp - j.nin - j.nout; if (hold < 0) throw new Error(c.id + ' is too short for its folds');
  await run('ffmpeg', ['-v', 'error', '-y', '-framerate', '60', '-i', path.join(d, 'in%03d.png'), ...(j.nout ? ['-framerate', '60', '-i', path.join(d, 'out%03d.png')] : []), '-filter_complex', `[0:v]tpad=stop_mode=clone:stop=${Math.round(hold)}[a];` + (j.nout ? '[a][1:v]concat=n=2:v=1[b];' : '[a]null[b];') + `[b]${K === 1 ? 'null' : `scale=iw*${K}:ih*${K}:flags=lanczos`},fps=${FPS}[v]`, '-map', '[v]', '-frames:v', String(n), '-c:v', 'qtrle', '-pix_fmt', 'argb', f]);
});
console.log(at(), C.length, 'captions');
// 2 · the pieces
const L = G.filter((q) => (!only.length || only.includes(q.id))), miss = L.filter((q) => !fs.existsSync(path.join(RAW, q.id + '.h265'))); if (miss.length) { console.error('no picture for', miss.map((q) => q.id).join(' ')); if (!only.length) process.exit(1); }
await pool(L.filter((q) => !miss.includes(q)), JOBS, async (q) => {
  const raw = path.join(RAW, q.id + '.h265'), f = path.join(OUT, 'p', q.id + '.h265'), my = C.filter((c) => c.f1 > q.f0 && c.f0 < q.f1); if (age(f) > Math.max(age(raw), ...my.map((c) => age(c.file)))) return;
  const inp = [], fl = [`[0:v]setpts=N/${FPS}/TB,tpad=stop_mode=clone:stop=4${q.s.dom ? `,scale=${K === 1 ? '' : `${W}:${H}:`}in_color_matrix=bt601:out_color_matrix=bt709:in_range=tv:out_range=tv:flags=accurate_rnd,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv` : K === 1 ? '' : `,scale=${W}:${H}:flags=lanczos`}[b0]`]; my.forEach((c, i) => { const skip = Math.max(0, q.f0 - c.f0), late = Math.max(0, c.f0 - q.f0); if (skip) inp.push('-ss', (skip / FPS).toFixed(5)); inp.push('-i', c.file); fl.push(`[${i + 1}:v]setpts=PTS-STARTPTS+${(late / FPS).toFixed(5)}/TB[c${i}]`, `[b${i}][c${i}]overlay=${c.x}:${c.y}:eof_action=pass:repeatlast=0[b${i + 1}]`); });
  const first = q.f0 === 0, last = q.f1 === Math.round(LEN * FPS); fl.push(`[b${my.length}]${first ? 'fade=t=in:st=0:d=0.5:color=0xf6efdf,' : ''}${last ? `fade=t=out:st=${(q.n / FPS - 1.1).toFixed(3)}:d=1.05:color=0xf6efdf,` : ''}format=yuv420p[v]`);
  await run('ffmpeg', ['-v', 'error', '-y', '-hwaccel', 'videotoolbox', '-r', String(FPS), '-f', 'hevc', '-i', raw, ...inp, '-filter_complex', fl.join(';'), '-map', '[v]', '-frames:v', String(q.n), '-r', String(FPS), '-c:v', 'hevc_videotoolbox', '-b:v', MB + 'M', '-maxrate', Math.round(MB * 1.4) + 'M', '-bf', '0', '-g', String(FPS), '-profile:v', 'main', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-f', 'hevc', f]);
  const n = +(await run('ffprobe', ['-v', 'error', '-f', 'hevc', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f])).trim(); if (n !== q.n) throw new Error(`${q.id}: ${n} pictures instead of ${q.n}`);
  console.log(at(), q.id, q.n, 'pictures', my.map((c) => c.id).join(' '));
});
// 3 · one strip, with its sound
if (!only.length) {
  const all = path.join(OUT, 'all.h265'), w = fs.createWriteStream(all); for (const q of G) await new Promise((ok, no) => { const r = fs.createReadStream(path.join(OUT, 'p', q.id + '.h265')); r.on('end', ok); r.on('error', no); r.pipe(w, { end: false }); }); await new Promise((ok) => w.end(ok));
  const f = path.join(OUT, NAME + '.mp4'); await run('ffmpeg', ['-v', 'error', '-y', '-r', String(FPS), '-f', 'hevc', '-i', all, ...(SND ? ['-i', path.resolve(SND)] : []), '-map', '0:v', ...(SND ? ['-map', '1:a', '-c:a', 'aac_at', '-b:a', '320k'] : []), '-c:v', 'copy', '-tag:v', 'hvc1', '-movflags', '+faststart', '-t', String(LEN), f]);
  fs.rmSync(all, { force: true }); console.log(at(), f, (fs.statSync(f).size / 1e6).toFixed(0) + ' MB', (await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,nb_frames,duration', '-of', 'csv=p=0', f])).trim().replace(/\n/g, ' · '));
}
