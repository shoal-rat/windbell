/* WB.library — every piece the player can fly to (docs/CONTRACT.md §audio §music, docs/api/audio.md).
   Three sources, one list:
     builtin   our own pieces (WB.music: score → chart, streamed by the synth); without WB.music a practice click piece
     embedded  music/<name>.js classic scripts (tools/addmusic.py: base64 audio) listed by music/index.js; the data script
               is loaded on demand through a <script> tag (the single-file bundle inlines them)
     file      a File picked or dropped on the window → decodeAudioData → WB.analyse.job (≤ 8 ms per slice) → chart;
               IndexedDB 'windbell': store 'charts' (meta + chart) and store 'audio' (bytes), key = content hash
   A: ready() → Promise · list() → [entry] · add(file, onprogress?) → job (docs/api/audio.md §library; [play 7b]) · remove(id) → Promise ·
      usage() → Promise<{bytes, entries, files}> · jobs() · info(id) · chart(id)
      load(id | chart) → Promise<track {id,title,kind,chart,source,loop?}> · best(id) · setBest(id, result) · status
   entry = {id, title, kind:'builtin'|'embedded'|'file', badge, dur, bpm, chart|null, keeper?, use:'duel'|'ambient'|'practice',
            loop?, audio (bool: playable without picking the file again), size?} */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => (WB.text ? WB.text.t(k, ...a) : k);
const MAX_BYTES = 512 * 1024 * 1024, MAX_SECONDS = 12 * 60, MIN_SECONDS = 20, SLICE_MS = 7; // [play 7b] 200 MB → 512 MB (a 12-min 96 kHz 24-bit WAV is 415 MB); > 12 min is cut, not refused
const DB = 'windbell', BEST_KEY = 'windbell.music.v1';
const CLICK = [{ id: 'click-100', bpm: 100, secs: 96, title: 'lib.click.100' }, { id: 'click-128', bpm: 128, secs: 96, title: 'lib.click.128' }];

const embedded = new Map();   // id → {id, name, title, file, mime, dur, bytes}
const files = new Map();      // id → meta from IndexedDB
const charts = new Map();     // id → chart (memo)
const status = { busy: false, progress: 0, title: '', stage: '', message: '', error: false };
let dbP = null, readyP = null;

// ------------------------------------------------------------------ IndexedDB
function db() {
  if (dbP) return dbP;
  dbP = new Promise((res) => {
    let req;
    try { req = root.indexedDB && root.indexedDB.open(DB, 1); } catch (e) { req = null; }
    if (!req) { res(null); return; }
    req.onupgradeneeded = () => { const d = req.result; if (!d.objectStoreNames.contains('charts')) d.createObjectStore('charts', { keyPath: 'id' }); if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio', { keyPath: 'id' }); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => { console.warn('IndexedDB unavailable: imported music lasts for this visit only'); res(null); };
    req.onblocked = () => res(null);
  });
  return dbP;
}
function tx(store, mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    if (!d) { res(null); return; }
    let t; try { t = d.transaction(store, mode); } catch (e) { rej(e); return; }
    const s = t.objectStore(store); let out = null;
    const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abort'));
  }));
}

// ------------------------------------------------------------------ helpers
function hex(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; }
function hashOf(buf) {
  const sub = root.crypto && root.crypto.subtle;
  if (sub && sub.digest) return sub.digest('SHA-256', buf).then((h) => hex(h).slice(0, 20)).catch(() => fnv(buf));
  return Promise.resolve(fnv(buf));
}
function fnv(buf) {
  const b = new Uint8Array(buf); let h1 = 2166136261 >>> 0, h2 = 0x9e3779b9 >>> 0;
  for (let i = 0; i < b.length; i++) { h1 ^= b[i]; h1 = Math.imul(h1, 16777619) >>> 0; h2 = Math.imul(h2 ^ b[i], 2246822519) >>> 0; }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0') + (b.length >>> 0).toString(16)).slice(0, 20);
}
const seedOfHash = (h) => parseInt(h.slice(0, 8), 16) >>> 0;
function ctxOrNull() { if (WB.audio && WB.audio.init) WB.audio.init(); return WB.audio && WB.audio.context ? WB.audio.context() : null; }
function decode(buf) {
  const ctx = ctxOrNull();
  const C = ctx || (root.OfflineAudioContext ? new root.OfflineAudioContext(1, 1, 44100) : null);
  if (!C) return Promise.reject(new Error('no audio'));
  return new Promise((res, rej) => { const p = C.decodeAudioData(buf.slice(0), res, rej); if (p && p.then) p.then(res, rej); });
}
const nextSlice = (fn) => (document.hidden ? setTimeout(fn, 0) : requestAnimationFrame(fn));
/** AudioBuffer → {chart, reason}, sliced ≤ SLICE_MS per frame. onp(0..1). gone() → true stops it (cancel). [play 7b] */
function analyse(buffer, meta, onp, gone) {
  const ch = []; for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) ch.push(buffer.getChannelData(c));
  const job = WB.analyse.job(ch, buffer.sampleRate, { id: meta.id, title: meta.title, clock: () => performance.now(), repeat: true });
  return new Promise((res) => {
    const tick = () => {
      if (gone && gone()) { res({ chart: null, reason: 'cancelled' }); return; }
      let p = 0; try { p = job.step(SLICE_MS); } catch (e) { res({ chart: WB.chart.make({ id: meta.id, title: meta.title, dur: buffer.duration, seed: meta.seed }), reason: null }); return; }
      if (onp) onp(p);
      if (p >= 1 && job.chart) { const c = job.chart; c.id = meta.id; c.title = meta.title; if (meta.seed !== undefined) c.seed = meta.seed; res({ chart: c, reason: job.reason || null }); } else nextSlice(tick);
    };
    nextSlice(tick);
  });
}
/** [play 7b] A chart heard in passes (a 20–45 s piece: chart.pass) plays its buffer n times end to end. */
function tiled(buf, c, ctx) {
  if (!c || !c.pass || !(c.pass.n > 1) || !ctx) return buf;
  const n = c.pass.n, L = buf.length, out = ctx.createBuffer(buf.numberOfChannels, L * n, buf.sampleRate);
  for (let q = 0; q < buf.numberOfChannels; q++) { const src = buf.getChannelData(q), dst = out.getChannelData(q); for (let k = 0; k < n; k++) dst.set(src, k * L); }
  return out;
}
const fresh = (c) => !!c && c.av === (WB.analyse && WB.analyse.VERSION);
/** [play 7b] What the level will be, for the stage door: entry.info + entry.curve (≤ 256 points). Memoised per chart. */
const infoMemo = new WeakMap();
function infoOf(c) {
  if (!c || !c.beats) return null;
  if (infoMemo.has(c)) return infoMemo.get(c);
  const B = c.beats, E = c.energy, n = B.length; let sum = 0; for (let i = 0; i < n; i++) sum += E[i];
  const w = Math.min(n, 8 * c.meter); let best = -1, bi = 0, run = 0;
  for (let i = 0; i < n; i++) { run += E[i]; if (i >= w) run -= E[i - w]; if (i >= w - 1 && run > best) { best = run; bi = i - w + 1; } }
  const sure = c.free ? 'free' : c.conf < 0.5 ? 'unsure' : 'sure';
  const info = { dur: c.dur, file: c.pass ? c.pass.len : (c.full || c.dur), bpm: c.bpm, meter: c.meter, free: !!c.free, conf: c.conf, sure,
    key: { tonic: c.key.tonic, minor: c.key.minor }, sections: c.sections.map((x) => ({ kind: x.kind, t0: x.t0, len: x.t1 - x.t0 })),
    level: n ? sum / n : 0, peak: { t0: B[bi] || 0, t1: bi + w < n ? B[bi + w] : c.dur }, passes: c.pass ? c.pass.n : 1 };
  const K = Math.min(256, Math.max(16, Math.round(c.dur))), curve = new Float32Array(K), cur = {};
  for (let k = 0; k < K; k++) curve[k] = E[Math.min(n - 1, Math.max(0, WB.chart.at(c, (k + 0.5) / K * c.dur, cur).i))];
  const out = { info, curve }; infoMemo.set(c, out); return out;
}
function info(id) { const c = chart(id); const o = infoOf(c); return o ? o.info : null; }
function setStatus(o) { Object.assign(status, o); if (WB.library.onstatus) try { WB.library.onstatus(status); } catch (e) { /* ui */ } }

// ------------------------------------------------------------------ the click piece (fallback built-in + calibration)
/** Render a soft woodblock tick on every beat of `chart` (downbeats brighter) into an AudioBuffer. */
function clickBuffer(chart, ctx) {
  const sr = ctx.sampleRate, n = Math.ceil(chart.dur * sr), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  const B = chart.beats, k = chart.key || { tonic: 2 };
  for (let i = 0; i < B.length; i++) {
    const down = ((i - chart.bar0) % chart.meter + chart.meter) % chart.meter === 0;
    const f = 440 * Math.pow(2, ((down ? 84 : 79) + k.tonic - 69) / 12), f2 = f * 2.71, s0 = Math.round(B[i] * sr), L = Math.round(0.09 * sr);
    for (let j = 0; j < L && s0 + j < n; j++) {
      const t = j / sr, e = Math.exp(-t * 55) * Math.min(1, t * 2000);
      d[s0 + j] += e * (0.32 * Math.sin(6.2832 * f * t) + 0.09 * Math.sin(6.2832 * f2 * t)) * (down ? 1 : 0.75);
    }
  }
  return buf;
}
function clickChart(c) { return WB.chart.metronome(c.bpm, c.secs, { id: c.id, title: T(c.title) }); }

// ------------------------------------------------------------------ the list
function builtin() {
  const M = WB.music;
  if (M && typeof M.list === 'function') {
    try { return M.list().map((m) => ({ id: m.id, title: m.title, kind: 'builtin', badge: T('lib.badge.builtin'), dur: m.dur, bpm: m.bpm, chart: charts.get(m.id) || null, keeper: m.keeper, use: m.kind || 'duel', loop: m.loop || null, audio: true })); } catch (e) { console.warn('WB.music.list failed', e); }
  }
  return CLICK.map((c) => ({ id: c.id, title: T(c.title), kind: 'builtin', badge: T('lib.badge.builtin'), dur: c.secs, bpm: c.bpm, chart: charts.get(c.id) || null, use: 'practice', audio: true }));
}
function list() {
  const out = builtin();
  for (const e of embedded.values()) out.push({ id: e.id, title: e.title, kind: 'embedded', badge: T('lib.badge.embedded'), dur: e.dur || (charts.get(e.id) ? charts.get(e.id).dur : 0), bpm: charts.get(e.id) ? charts.get(e.id).bpm : 0, chart: charts.get(e.id) || null, use: 'duel', audio: true });
  const fl = [...files.values()].sort((a, b) => b.added - a.added);
  for (const f of fl) out.push({ id: f.id, title: f.title, kind: 'file', badge: T('lib.badge.file'), dur: f.dur, bpm: f.bpm, chart: f.chart, use: 'duel', audio: f.audio !== false || !!f.session, size: f.size }); // [play 8] a piece the full device refused still plays this session (its slip says so; the door used to ask for the file again)
  for (const e of out) {
    e.best = best(e.id);
    const o = e.chart ? infoOf(e.chart) : null; if (o) { e.info = o.info; e.curve = o.curve; } // [play 7b]
    const f = files.get(e.id); if (f) { if (f.cut) e.cut = f.cut; if (f.kept === false) e.kept = false; if (f.warn) e.warn = f.warn; if (f.stale) e.stale = true; }
  }
  return out;
}
function find(id) { return list().find((e) => e.id === id) || null; }
/** Chart of a piece if it is known now (built-in charts are computed here; embedded ones after their first load). */
function chart(id) {
  if (charts.has(id)) return charts.get(id);
  const M = WB.music;
  if (M && M.chart && M.list && M.list().some((m) => m.id === id)) { const c = M.chart(id); if (c) charts.set(id, c); return c; }
  const ck = CLICK.find((c) => c.id === id); if (ck) { const c = clickChart(ck); charts.set(id, c); return c; }
  const f = files.get(id); if (f) return f.chart;
  return null;
}
function ready() {
  if (readyP) return readyP;
  readyP = tx('charts', 'readonly', (s) => s.getAll()).then((rows) => {
    for (const r of rows || []) if (r && r.id && r.chart && !WB.chart.validate(r.chart)) {
      if (r.kind === 'embedded') { if (fresh(r.chart)) charts.set(r.id, r.chart); } // [play 7b] an older analyser's chart is made again on load
      else { if (!fresh(r.chart)) r.stale = true; files.set(r.id, r); }
    }
  }).catch((e) => { console.warn('music library: could not read IndexedDB', e); });
  return readyP;
}

// ------------------------------------------------------------------ add (import) — [play 7b] jobs, a queue, reason codes
const ERR = { decode: 'lib.err.decode', short: 'library.err.short', silent: 'library.err.silent', big: 'library.err.big', cancelled: 'library.err.cancelled' };
const live = [];               // jobs queued or running
let queue = Promise.resolve();
let jobN = 0;
/** Import an audio File → job {id, name, title, progress, stage, cancel(), done: Promise<entry | {error, message}>, then()}. */
function add(file, onp) {
  const name = String((file && file.name) || T('lib.untitled'));
  const job = { n: ++jobN, id: null, name, title: name.replace(/\.[a-z0-9]{1,5}$/i, '').slice(0, 60) || T('lib.untitled'), progress: 0, stage: 'queued', error: null, entry: null, known: false, cancelled: false };
  const tell = () => { if (onp) try { onp(job.progress, job.stage); } catch (e) { /* caller */ } if (WB.library.onjob) try { WB.library.onjob(job); } catch (e) { /* ui */ } };
  const prog = (stage, p) => { job.stage = stage; job.progress = p; setStatus({ busy: true, stage, progress: p, title: job.title }); tell(); };
  const end = (r) => {
    const i = live.indexOf(job); if (i >= 0) live.splice(i, 1);
    if (r && r.error) { job.error = r.error; job.stage = 'done'; setStatus({ busy: live.length > 0, message: r.message, error: true, progress: 0 }); }
    else { r = (r && find(r.id)) || r; job.entry = r; job.stage = 'done'; job.progress = 1; setStatus({ busy: live.length > 0, progress: 1, stage: 'done', message: r && r.warn ? T(r.warn === 'long' ? 'library.warn.long' : 'lib.err.quota', r.title) : T(job.known ? 'lib.known' : 'lib.added', r.title), error: !!(r && r.warn === 'quota') }); }
    tell(); return r;
  };
  const fail = (code) => ({ error: code, message: T(ERR[code] || 'lib.err.decode') });
  job.cancel = () => { job.cancelled = true; };
  live.push(job);
  const run = () => {
    if (job.cancelled) return fail('cancelled');
    if (!file || typeof file.arrayBuffer !== 'function') return fail('decode');
    if (file.size > MAX_BYTES) return fail('big');
    let bytes = null, hash = '';
    prog('read', 0.01);
    return ready().then(() => file.arrayBuffer()).then((b) => { bytes = b; prog('read', 0.04); return hashOf(b); }).then((h) => {
      if (job.cancelled) return fail('cancelled');
      hash = h; const id = job.id = 'file:' + h;
      const known = files.get(id);
      if (known && known.audio !== false && !known.stale) { job.known = true; return known; } // the same bytes: no second analysis
      prog('decode', 0.06);
      return decode(bytes).then((buf) => {
        if (job.cancelled) return fail('cancelled');
        if (buf.duration < MIN_SECONDS) return fail('short');
        if (known && !known.stale) { prog('store', 0.98); return storeAudio(id, bytes, file.type).then(() => { known.audio = true; delete known.kept; delete known.warn; return putMeta(known); }, () => {}).then(() => { job.known = true; return known; }); }
        prog('analyse', 0.12);
        return analyse(buf, { id, title: job.title, seed: seedOfHash(hash) }, (p) => prog('analyse', 0.12 + 0.84 * p), () => job.cancelled).then(({ chart: c, reason }) => {
          if (reason === 'cancelled' || job.cancelled) return fail('cancelled');
          if (reason === 'silent') return fail('silent');
          if (reason === 'short') return fail('short');
          prog('store', 0.97);
          const meta = { id, kind: 'file', hash, title: job.title, name, size: file.size, mime: file.type || '', dur: c.dur, bpm: c.bpm, added: Date.now(), chart: c, audio: true };
          if (reason === 'long') { meta.cut = { dur: buf.duration, kept: WB.chart.DUR_MAX }; meta.warn = 'long'; }
          files.set(id, meta); charts.set(id, c);
          return putMeta(meta, true).then(() => storeAudio(id, bytes, file.type)).then(() => meta, () => {
            meta.audio = false; meta.kept = false; meta.warn = meta.warn || 'quota'; meta.session = bytes; // plays this session from memory
            return putMeta(meta).then(() => meta);
          });
        });
      }, () => fail('decode'));
    }).catch(() => fail('decode'));
  };
  job.done = (queue = queue.then(run, run).then(end, () => end(fail('decode'))));
  job.then = (ok, bad) => job.done.then((r) => (r && r.error ? Promise.reject(Object.assign(new Error(r.message), { code: r.error })) : r)).then(ok, bad);
  tell();
  return job;
}
function jobs() { return live.slice(); }
function putMeta(meta, strict) {
  const row = Object.assign({}, meta); delete row.session; delete row.stale;
  const p = tx('charts', 'readwrite', (s) => s.put(row));
  return strict ? p : p.catch(() => {});
}
function storeAudio(id, bytes, mime) { return tx('audio', 'readwrite', (s) => s.put({ id, bytes, mime: mime || '' })); }
/** Drop a piece: meta, chart and bytes (memory + IndexedDB). */
function remove(id) {
  files.delete(id); charts.delete(id);
  return Promise.all([tx('charts', 'readwrite', (s) => s.delete(id)), tx('audio', 'readwrite', (s) => s.delete(id))]).catch(() => {}).then(() => true);
}
/** [play 7b] Bytes the imported pieces hold (audio + an estimate of each chart) and how many entries there are. */
function usage() {
  return ready().then(() => tx('audio', 'readonly', (s) => s.getAll())).catch(() => null).then((rows) => {
    let bytes = 0; for (const r of rows || []) if (r && r.bytes) bytes += r.bytes.byteLength || 0;
    for (const f of files.values()) if (f.chart) bytes += 16 * f.chart.beats.length + 40 * f.chart.events.length + 512;
    return { bytes, entries: list().length, files: files.size };
  });
}

// ------------------------------------------------------------------ embedded tracks (music/index.js + music/<name>.js)
/** music/index.js calls register([{name, title, file, mime, dur?, bytes?}]). */
function register(items) {
  for (const it of [].concat(items || [])) {
    if (!it || !it.name) continue;
    const id = 'emb:' + it.name;
    embedded.set(id, { id, name: it.name, title: String(it.title || it.name), file: it.file || ('music/' + it.name + '.js'), mime: it.mime || '', dur: +it.dur || 0, bytes: +it.bytes || 0 });
  }
}
function embeddedData(e) {
  const have = () => WB.musicData && WB.musicData[e.name];
  if (have()) return Promise.resolve(have());
  return new Promise((res, rej) => {
    const base = (document.querySelector('script[src$="src/manifest.js"]') || {}).dataset;
    const s = document.createElement('script'); s.src = ((base && base.base) || '') + e.file; s.async = true;
    s.onload = () => (have() ? res(have()) : rej(new Error('empty')));
    s.onerror = () => rej(new Error('missing ' + e.file));
    document.body.appendChild(s);
  });
}
function b64bytes(b64) { const s = atob(b64), n = s.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = s.charCodeAt(i); return u.buffer; }

// ------------------------------------------------------------------ load (→ playable track)
/** id (or a chart object, e.g. the metronome a duel fell back to) → Promise<track>. Needs the gesture (WB.audio.init). */
function load(what, onp) {
  const ctx = ctxOrNull();
  if (!ctx) return Promise.reject(new Error('no audio'));
  if (what && typeof what === 'object' && what.beats) { // a chart without a known track: its click rendering
    const known = typeof what.id === 'string' && find(what.id);
    if (!known) return Promise.resolve({ id: what.id, title: what.title, kind: 'builtin', chart: what, source: clickBuffer(what, ctx) });
    what = what.id;
  }
  const id = String(what);
  const M = WB.music;
  if (M && M.open && M.list && M.list().some((m) => m.id === id)) {
    const m = M.list().find((x) => x.id === id), c = chart(id);
    return Promise.resolve({ id, title: m.title, kind: 'builtin', chart: c, source: M.open(id, ctx.sampleRate), loop: m.loop || null });
  }
  if (M && M.colour && id.indexOf('@') > 0) { // [audio] 6d: a region's colour of a home piece (same chart grid)
    const j = id.indexOf('@'), base = M.list().find((x) => x.id === id.slice(0, j)), cid = base ? M.colour(base.id, id.slice(j + 1)) : null;
    if (cid === id) return Promise.resolve({ id, title: base.title, kind: 'builtin', chart: M.chart(id), source: M.open(id, ctx.sampleRate), loop: base.loop || null });
  }
  const ck = CLICK.find((c) => c.id === id);
  if (ck) { const c = chart(id); return Promise.resolve({ id, title: c.title, kind: 'builtin', chart: c, source: clickBuffer(c, ctx) }); }
  if (embedded.has(id)) {
    const e = embedded.get(id);
    return embeddedData(e).then((d) => decode(b64bytes(d.b64 || d.data)).then((buf) => {
      if (charts.has(id)) return { id, title: e.title, kind: 'embedded', chart: charts.get(id), source: tiled(buf, charts.get(id), ctx) };
      setStatus({ busy: true, title: e.title, stage: 'analyse', progress: 0, message: '', error: false });
      return analyse(buf, { id, title: e.title, seed: WB.chart.seedOf(id + ':' + buf.length) }, (p) => { setStatus({ progress: p }); if (onp) onp(p); }).then(({ chart: c }) => {
        charts.set(id, c); setStatus({ busy: false, progress: 1, stage: 'done' });
        tx('charts', 'readwrite', (s) => s.put({ id, kind: 'embedded', title: e.title, chart: c })).catch(() => {});
        return { id, title: e.title, kind: 'embedded', chart: c, source: tiled(buf, c, ctx) };
      });
    }));
  }
  if (files.has(id)) {
    const f = files.get(id);
    const bytesP = f.session ? Promise.resolve({ bytes: f.session }) : tx('audio', 'readonly', (s) => s.get(id));
    return bytesP.then((row) => {
      if (!row || !row.bytes) { f.audio = false; throw Object.assign(new Error(T('lib.err.missing', f.title)), { said: true }); } // [bugs] said: a sentence made for her
      return decode(row.bytes).then((buf) => {
        if (!f.stale) return { id, title: f.title, kind: 'file', chart: f.chart, source: tiled(buf, f.chart, ctx) };
        // [play 7b] made by an older analyser: analyse again (same id, same seed), then play
        setStatus({ busy: true, title: f.title, stage: 'analyse', progress: 0, message: '', error: false });
        return analyse(buf, { id, title: f.title, seed: f.chart.seed }, (p) => { setStatus({ progress: p }); if (onp) onp(p); }).then(({ chart: c }) => {
          f.chart = c; f.bpm = c.bpm; f.dur = c.dur; delete f.stale; charts.set(id, c); setStatus({ busy: false, progress: 1, stage: 'done' });
          putMeta(f);
          return { id, title: f.title, kind: 'file', chart: c, source: tiled(buf, c, ctx) };
        });
      });
    });
  }
  return Promise.reject(new Error('unknown track ' + id));
}

// ------------------------------------------------------------------ best results (localStorage)
const RANK = { pass: 1, break: 2, harmony: 3 };
function bestAll() { try { const d = JSON.parse(root.localStorage.getItem(BEST_KEY) || '{}'); return d && typeof d === 'object' ? d : {}; } catch (e) { return {}; } }
function best(id) { const b = (bestAll().best || {})[id]; return b && typeof b === 'object' ? b : null; }
function setBest(id, r) {
  const all = bestAll(); all.best = all.best || {};
  const o = all.best[id] || { grades: [null, null, null], miao: 0, zhun: 0, combo: 0, plays: 0 };
  for (let i = 0; i < 3; i++) { const g = r.grades && r.grades[i]; if (g && (RANK[g] || 0) > (RANK[o.grades[i]] || 0)) o.grades[i] = g; }
  o.miao = Math.max(o.miao || 0, r.miao | 0); o.zhun = Math.max(o.zhun || 0, r.zhun | 0); o.combo = Math.max(o.combo || 0, r.combo | 0); o.plays = (o.plays | 0) + 1;
  all.best[id] = o;
  try { root.localStorage.setItem(BEST_KEY, JSON.stringify(all)); } catch (e) { /* full */ }
  return o;
}
function prefs(o) {
  const all = bestAll();
  if (o) { all.last = Object.assign({}, all.last || {}, o); try { root.localStorage.setItem(BEST_KEY, JSON.stringify(all)); } catch (e) { /* full */ } }
  return all.last || {};
}

WB.library = Object.assign(WB.library || {}, { ready, list, find, chart, add, remove, load, register, best, setBest, prefs, status, clickBuffer, jobs, usage, info, MAX_BYTES, MAX_SECONDS, MIN_SECONDS });
})(typeof globalThis !== 'undefined' ? globalThis : this);
