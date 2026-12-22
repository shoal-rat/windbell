/* WB.audio — the WebAudio engine and THE clock of the rhythm game (docs/CONTRACT.md §audio, docs/api/audio.md).
   One AudioContext, created on the first user gesture (init). Graph:
     deck: source(s) → [stems: splitter → per-stem gains → merger] → low-pass (resonance) → air shelf → declick → fade
     decks → music → duck ─┐
     sfx voices → sfx ─────┼→ compressor → master → destination   (+ analyser tap)
     wind (sfx.js) → sfx ──┘
   A track = {id, title, kind, chart, source}: source = AudioBuffer (decoded file) or a stream {frames, stems, render, seek}
   (WB.music.open) pulled in blocks of 4096 frames ≥ 0.3 s ahead of the playhead, ≤ 4 ms of rendering per frame.
   time() = song position heard now: ctx clock (smoothed) − output latency − calibration offset. Monotonic between seeks
   (a looping ambient piece wraps). songTimeOf(perfMs) maps an event.timeStamp onto it. Browser only. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const BLOCK = 4096, SLICE = 1024, LEAD = 0.6, LEAD_MIN = 0.3, RENDER_MS = 4, MAX_STEMS = 8;
const LP_MIN = 3000, LP_MAX = 18000;
const STEM_LEVEL = { base: 0, drums: 1, lead: 2, bells: 3, shine: 4 };   // stem enters at this resonance level

let ctx = null, out = null, enabled = true, offsetS = 0, res = 4, resForced = null;
const vol = { master: 0.9, music: 0.8, sfx: 0.8 };
const decks = [];          // every live deck (playing, fading in or out)
let cur = null;            // the deck time() reads
let pending = null;        // track from load(), started by play({at})
let lastRaw = -1, lastRawPerf = 0, lastEst = 0;
let pumpAt = 0, timer = 0;
const stats = { underruns: 0, blocks: 0, renderMs: 0, maxRenderMs: 0 };

const now = () => performance.now();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ------------------------------------------------------------------ context
function init() {
  if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); return true; }
  const AC = root.AudioContext || root.webkitAudioContext;
  if (!AC) return false;
  try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { return false; } }
  const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  out = { master: g(0), comp: ctx.createDynamicsCompressor(), music: g(vol.music), amb: g(1), duck: g(1), sfx: g(vol.sfx), cue: g(vol.music), analyser: ctx.createAnalyser() };
  // [audio] 6d: gentler glue — the ear (tools/listen.mjs) measured 3–3.2 dB GR p99 on full movements at −14 / 3.5:1; now ≈ 1 dB
  const c = out.comp; c.threshold.value = -10; c.knee.value = 8; c.ratio.value = 3; c.attack.value = 0.006; c.release.value = 0.2;
  out.analyser.fftSize = 1024; out.analyser.smoothingTimeConstant = 0.7;
  out.music.connect(out.amb); out.amb.connect(out.duck); out.duck.connect(c); out.sfx.connect(c); out.cue.connect(c); c.connect(out.master); out.master.connect(ctx.destination); c.connect(out.analyser);
  applyVolume(0.05);
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  });
  timer = setInterval(() => { if (now() - pumpAt > 60) pump(); }, 100); // backup pump when no frames are drawn
  if (WB.audio._onInit) for (const f of WB.audio._onInit) try { f(ctx, out); } catch (e) { console.warn('audio init hook', e); }
  return true;
}
function applyVolume(ramp) {
  if (!ctx) return;
  const t = ctx.currentTime, k = ramp || 0.05;
  out.master.gain.setTargetAtTime(enabled ? vol.master : 0, t, k);
  out.music.gain.setTargetAtTime(vol.music, t, k); out.cue.gain.setTargetAtTime(vol.music, t, k);
  out.sfx.gain.setTargetAtTime(vol.sfx, t, k);
}
/** Volumes 0..1 ({master, music, sfx}); missing keys stay. */
function volumes(o) { if (o) for (const k of ['master', 'music', 'sfx']) if (typeof o[k] === 'number') vol[k] = clamp(o[k], 0, 1); applyVolume(); return Object.assign({}, vol); }
/** Master mute (the 音效 toggle). The clock runs either way, so a muted duel still follows the music. */
function setEnabled(v) { enabled = !!v; applyVolume(); return enabled; }

// ------------------------------------------------------------------ clock
/** Context time now, smoothed: currentTime advances in device-sized steps, so between steps we extrapolate with
    performance.now (capped at 50 ms — no long-term drift) and never go backwards. */
function ctxNow() {
  if (!ctx) return 0;
  const c = ctx.currentTime, p = now();
  if (c !== lastRaw) { lastRaw = c; lastRawPerf = p; }
  let e = lastRaw;
  if (ctx.state === 'running') e += Math.min(0.05, (p - lastRawPerf) / 1000);
  if (e < lastEst) e = lastEst;
  lastEst = e;
  return e;
}
const outLatency = () => (ctx ? (ctx.outputLatency > 0 ? ctx.outputLatency : ctx.baseLatency > 0 ? ctx.baseLatency : 0) : 0);

/** Song position (s) that deck d emits at context time c (before latency). */
function songOf(d, c) {
  let t = d.anchorSong + (c - d.anchorCtx);
  if (d.stream && !d.ended && c > d.schedEnd) t = d.anchorSong + (d.schedEnd - d.anchorCtx); // underrun: hold
  if (d.loop && t > d.loop.t1) t = d.loop.t0 + ((t - d.loop.t0) % (d.loop.t1 - d.loop.t0));
  return t;
}
function ctxOf(d, songT) { return d.anchorCtx + (songT - d.anchorSong); }

function time() {
  const d = cur;
  if (!d || !ctx) return d ? d.held : 0;
  if (d.paused) return d.held;
  let t = songOf(d, ctxNow() - outLatency()) - offsetS;
  if (t < d.lastT && !(d.loop && d.lastT - t > (d.loop.t1 - d.loop.t0) * 0.5)) t = d.lastT; // monotonic (a loop may wrap)
  d.lastT = t;
  return t;
}
/** Song time of a past moment given in performance.now() milliseconds (e.g. KeyboardEvent.timeStamp). */
function songTimeOf(ms) { return time() - Math.max(0, now() - ms) / 1000; }
function setOffset(ms) { offsetS = clamp(+ms || 0, -400, 400) / 1000; if (cur) cur.lastT = -1e9; return offsetS * 1000; }

// ------------------------------------------------------------------ decks
function makeDeck(track, opts) {
  const src = track.source, stream = !!(src && typeof src.render === 'function');
  const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const d = {
    track, chart: track.chart || null, stream, buffer: stream ? null : src,
    loop: opts.loop || null, lp: ctx.createBiquadFilter(), air: ctx.createBiquadFilter(), declick: g(1), fade: g(0),
    anchorCtx: 0, anchorSong: 0, lastT: -1e9, held: opts.at || 0, paused: false, ended: false, dead: false,
    src: null, queue: [], input: null, stems: [], stemGain: [], fadeInAt: -1,
    rend: null, sr: ctx.sampleRate, stage: null, stageN: 0, frame: 0, schedEnd: 0, schedSong: 0,
  };
  d.lp.type = 'lowpass'; d.lp.Q.value = 0.5; d.air.type = 'highshelf'; d.air.frequency.value = 9000; d.air.gain.value = 0;
  d.cue = !!opts.cue; d.lp.connect(d.air); d.air.connect(d.declick); d.declick.connect(d.fade); d.fade.connect(d.cue ? out.cue : out.music);
  if (stream) {
    d.rend = src;
    const names = (src.stems && src.stems.length ? src.stems : ['base']).slice(0, MAX_STEMS);
    d.stems = names;
    d.split = ctx.createChannelSplitter(names.length * 2);
    d.merge = ctx.createChannelMerger(2);
    names.forEach((n, k) => {
      const gl = g(1), gr = g(1);
      d.split.connect(gl, 2 * k); d.split.connect(gr, 2 * k + 1);
      gl.connect(d.merge, 0, 0); gr.connect(d.merge, 0, 1);
      d.stemGain.push([gl, gr]);
    });
    d.merge.connect(d.lp);
    d.input = d.split;
    d.stage = { L: names.map(() => new Float32Array(BLOCK)), R: names.map(() => new Float32Array(BLOCK)) };
    d.sliceL = names.map(() => new Float32Array(SLICE)); d.sliceR = names.map(() => new Float32Array(SLICE));
  } else d.input = d.lp;
  setDeckRes(d, resLevel(), ctx.currentTime, 0);
  return d;
}
function startDeck(d, at, when) {
  d.anchorCtx = when; d.anchorSong = at; d.held = at - outLatency() - offsetS; d.lastT = -1e9; d.paused = false; d.ended = false;
  if (d.stream) {
    const f = Math.max(0, Math.round(at * d.sr));
    if (d.rend.seek) d.rend.seek(Math.min(f, d.rend.frames || f));
    d.frame = f; d.stageN = 0; d.schedEnd = when; d.schedSong = at; d.fadeInAt = -1;
    pumpDeck(d, RENDER_MS); // first blocks right away (≤ 4 ms); the start is ≥ 0.12 s ahead
  } else {
    const s = ctx.createBufferSource(); s.buffer = d.buffer;
    if (d.loop) { s.loop = true; s.loopStart = d.loop.t0; s.loopEnd = Math.min(d.loop.t1, d.buffer.duration); }
    s.connect(d.input);
    const off = clamp(at, 0, d.buffer.duration - 0.001);
    if (at < 0) s.start(when - at, 0); else s.start(when, off);
    s.onended = () => { if (d.src === s) d.ended = true; };
    d.src = s;
  }
}
function silenceDeck(d, when) {
  if (d.src) { try { d.src.stop(when); } catch (e) { /* not started */ } d.src = null; }
  for (const s of d.queue) { try { s.stop(when); } catch (e) { /* ignore */ } }
  d.queue.length = 0;
}
function killDeck(d, when) {
  silenceDeck(d, when);
  d.dead = true;
  setTimeout(() => { try { d.fade.disconnect(); } catch (e) { /* ignore */ } }, Math.max(0, (when - ctx.currentTime) * 1000 + 120));
  const i = decks.indexOf(d); if (i >= 0) decks.splice(i, 1);
}

// ------------------------------------------------------------------ streaming
/** Render and schedule blocks for one deck until it is LEAD s ahead or `ms` of work is spent. */
function pumpDeck(d, ms) {
  if (!d.stream || d.paused || d.ended || d.dead) return;
  const t0 = now(), c = ctx.currentTime;
  if (d.schedEnd < c + 0.012 && d.queue.length + d.stageN > 0 && d.anchorCtx < c) { // underrun → resync, fade back in
    stats.underruns++;
    const start = c + 0.08;
    d.anchorSong = d.schedSong; d.anchorCtx = start; d.schedEnd = start; d.fadeInAt = start;
  }
  const total = d.rend.frames || Infinity;
  let sl = 0; // [audio] 6d: cost of the last slice — stop before a slice would cross the budget (was: after it, ≤ 5.3 ms seen)
  while (d.schedEnd - c < LEAD) {
    const el = now() - t0; if (el + sl > ms) break;
    const loopEnd = d.loop ? Math.round(d.loop.t1 * d.sr) : total;
    let n = Math.min(SLICE, BLOCK - d.stageN, loopEnd - d.frame, total - d.frame);
    if (n > 0) {
      for (let k = 0; k < d.stems.length; k++) { d.sliceL[k].fill(0, 0, n); d.sliceR[k].fill(0, 0, n); }
      const got = d.rend.render(d.sliceL, d.sliceR, n);
      n = got > 0 ? Math.min(got, n) : 0;
      for (let k = 0; k < d.stems.length; k++) { d.stage.L[k].set(d.sliceL[k].subarray(0, n), d.stageN); d.stage.R[k].set(d.sliceR[k].subarray(0, n), d.stageN); }
      d.stageN += n; d.frame += n; sl = now() - t0 - el;
    }
    const atLoop = d.loop && d.frame >= loopEnd, atEnd = n <= 0 || d.frame >= total;
    if (d.stageN >= BLOCK || atLoop || atEnd) flush(d);
    if (atLoop) { d.frame = Math.round(d.loop.t0 * d.sr); if (d.rend.seek) d.rend.seek(d.frame); }
    else if (atEnd) { d.ended = true; break; }
  }
  const ms2 = now() - t0; stats.renderMs = ms2; if (ms2 > stats.maxRenderMs) stats.maxRenderMs = ms2;
}
function flush(d) {
  const n = d.stageN; if (!n) return;
  const ch = d.stems.length * 2, buf = ctx.createBuffer(ch, n, d.sr);
  for (let k = 0; k < d.stems.length; k++) { buf.copyToChannel(d.stage.L[k].subarray(0, n), 2 * k); buf.copyToChannel(d.stage.R[k].subarray(0, n), 2 * k + 1); }
  const s = ctx.createBufferSource(); s.buffer = buf; s.connect(d.input);
  const when = Math.max(d.schedEnd, ctx.currentTime);
  s.start(when);
  s.onended = () => { const i = d.queue.indexOf(s); if (i >= 0) d.queue.splice(i, 1); };
  d.queue.push(s);
  d.schedEnd = when + n / d.sr; d.schedSong += n / d.sr; d.stageN = 0; stats.blocks++;
  // declick: the tail fades over 6 ms unless the next block arrives first (it cancels this ramp)
  const g = d.declick.gain, c = ctx.currentTime;
  g.cancelScheduledValues(c);
  if (d.fadeInAt > c - 0.02) { g.setValueAtTime(0, Math.max(c, d.fadeInAt)); g.linearRampToValueAtTime(1, Math.max(c, d.fadeInAt) + 0.012); }
  else g.setValueAtTime(1, c);
  g.setValueAtTime(1, d.schedEnd - 0.006); g.linearRampToValueAtTime(0, d.schedEnd);
}
function pump() {
  if (!ctx) return;
  pumpAt = now();
  // ≤ 4 ms a frame, the current deck first; only when its lead has fallen under 0.3 s (long frames) up to 10 ms
  const lead = cur && cur.stream && !cur.paused ? cur.schedEnd - ctx.currentTime : 1, t0 = now(), budget = lead < LEAD_MIN ? 10 : RENDER_MS;
  if (cur) pumpDeck(cur, budget);
  for (const d of decks) if (d !== cur) { const left = budget - (now() - t0); if (left <= 0.5) break; pumpDeck(d, left); }
}

// ------------------------------------------------------------------ resonance
function resLevel() { return resForced !== null ? resForced : res; }
function setDeckRes(d, L, when, len) {
  const ramp = (p, v) => { p.cancelScheduledValues(when); p.setValueAtTime(p.value, when); if (len > 0) p.linearRampToValueAtTime(v, when + len); else p.setValueAtTime(v, when); };
  if (d.cue) L = 4; // [audio] a cue is whole whatever the duel's resonance
  if (d.stream) {
    d.stems.forEach((name, k) => { const need = STEM_LEVEL[name] !== undefined ? STEM_LEVEL[name] : 0; const v = L >= need && !(mutes[name] && !d.cue) ? 1 : 0; ramp(d.stemGain[k][0].gain, v); ramp(d.stemGain[k][1].gain, v); });
    ramp(d.lp.frequency, 20000); ramp(d.air.gain, 0);
  } else {
    const f = LP_MIN * Math.pow(LP_MAX / LP_MIN, clamp(L, 0, 4) / 4);
    const p = d.lp.frequency; p.cancelScheduledValues(when); p.setValueAtTime(p.value, when);
    if (len > 0) p.exponentialRampToValueAtTime(f, when + len); else p.setValueAtTime(f, when);
    ramp(d.air.gain, L >= 4 ? 3 : L >= 3 ? 1.5 : 0);
  }
}
/** Resonance level 0..4 (4 = 和鸣). Lands on the next beat of the playing chart with a one-beat fade.
    `open` = null → follow levels; resonance(4) outside duels keeps everything open. */
function resonance(level) {
  const L = clamp(level | 0, 0, 4);
  if (L === res) return res;
  res = L;
  if (!ctx) return res;
  applyRes();
  return res;
}
function applyRes() {
  for (const d of decks) {
    let when = ctx.currentTime + 0.02, len = 0.4;
    if (d.chart && !d.paused) {
      const a = WB.chart.at(d.chart, songOf(d, ctx.currentTime), {});
      when = Math.max(when, ctxOf(d, a.next)); len = a.len;
      if (when - ctx.currentTime > 2) when = ctx.currentTime + 0.05;
    }
    setDeckRes(d, resLevel(), when, len);
  }
}
/** [audio] Silence one stem of the playing music (on the next beat, one-beat ramp) — the gap near an unrung bell:
    stemMute('bells', true) leaves the place where the bell's note belongs; false brings it back. */
const mutes = {};
function stemMute(name, on) { on = !!on; if (!!mutes[name] === on) return on; mutes[name] = on; if (ctx) applyRes(); return on; }

// ------------------------------------------------------------------ transport
/** Prepare a track; play({at}) starts it. Returns a Promise of the track. */
function load(track) {
  if (!track || !track.source) return Promise.reject(new Error('track without source'));
  pending = track;
  return Promise.resolve(track);
}
/** play({at, fade, bar, loop}) — or play(track, opts). Starts at song time `at` (s), cross-fading from the current
    deck over `fade` s (0.3–1.5). bar: start on the current piece's next bar line (when it has a chart, ≤ 4 s away). */
function play(a, b) {
  let track = pending, o = a || {};
  if (a && a.source) { track = a; o = b || {}; }
  if (!ctx || !track) return false;
  pending = null;
  const c = ctx.currentTime, fade = clamp(o.fade === undefined ? 0.6 : +o.fade, 0, 3);
  let when = c + (track.source && track.source.render ? 0.12 : 0.06);
  if (o.bar && cur && cur.chart && !cur.paused) {
    const C = cur.chart, t = songOf(cur, c + 0.06), A = WB.chart.at(C, t, {});
    const toBar = (C.meter - A.inBar) % C.meter; let bt = WB.chart.beatTime(C, A.i + (toBar || C.meter));
    if (A.ph < 0.02 && A.inBar === 0) bt = WB.chart.beatTime(C, A.i);
    const w = ctxOf(cur, bt); if (w > when && w - c < 4) when = w;
  }
  if (o.follow && cur && !cur.paused) { let t = songOf(cur, when); if (track.loop && track.loop.t1 > track.loop.t0) t = track.loop.t0 + ((t - track.loop.t0) % (track.loop.t1 - track.loop.t0) + (track.loop.t1 - track.loop.t0)) % (track.loop.t1 - track.loop.t0); o = Object.assign({}, o, { at: t }); } // [audio] same clock: a region's colour joins at the song time of its bar line
  for (const d of decks.slice()) {
    if (d.cue) continue; // [audio] a cue rings out over a change of music
    if (d.paused) { killDeck(d, c); continue; }
    const p = d.fade.gain; p.cancelScheduledValues(when); p.setValueAtTime(p.value, when); p.linearRampToValueAtTime(0, when + Math.max(0.05, fade));
    silenceDeck(d, when + Math.max(0.05, fade) + 0.05); d.leaving = true;
    setTimeout(() => killDeck(d, ctx.currentTime), (when - c + fade) * 1000 + 200);
  }
  const d = makeDeck(track, { loop: o.loop || null, at: o.at || 0 });
  decks.push(d);
  const p = d.fade.gain; p.setValueAtTime(0, c); p.setValueAtTime(0, when); p.linearRampToValueAtTime(1, when + Math.max(0.03, fade));
  startDeck(d, +o.at || 0, when);
  cur = d;
  return true;
}
function pause() {
  const d = cur; if (!d || !ctx || d.paused) return;
  const c = ctx.currentTime;
  d.held = time();
  d.pausePos = songOf(d, c);
  d.paused = true;
  const p = d.fade.gain; p.cancelScheduledValues(c); p.setValueAtTime(p.value, c); p.linearRampToValueAtTime(0, c + 0.04);
  silenceDeck(d, c + 0.06);
  for (const o of decks.slice()) if (o !== d) killDeck(o, c + 0.05);
  cueEnd(c);
}
function resume() {
  const d = cur; if (!d || !ctx || !d.paused) return;
  const c = ctx.currentTime, when = c + 0.04, held = d.held;
  startDeck(d, d.pausePos, when);
  d.held = held; d.lastT = held;
  const p = d.fade.gain; p.cancelScheduledValues(c); p.setValueAtTime(0, c); p.setValueAtTime(0, when); p.linearRampToValueAtTime(1, when + 0.05);
}
function stop(fade) {
  if (!ctx) { cur = null; return; }
  const c = ctx.currentTime, f = clamp(fade === undefined ? 0.6 : +fade, 0, 3);
  cueEnd(c);
  for (const d of decks.slice()) {
    const p = d.fade.gain; p.cancelScheduledValues(c); p.setValueAtTime(p.value, c); p.linearRampToValueAtTime(0, c + Math.max(0.03, f));
    d.leaving = true; silenceDeck(d, c + f + 0.05);
    setTimeout(() => killDeck(d, ctx.currentTime), f * 1000 + 150);
  }
  if (cur) { cur.held = time(); cur.paused = true; }
  cur = null;
}
function seek(t) { if (!cur || !ctx) return; const tr = cur.track, loop = cur.loop; play(tr, { at: t, fade: 0.05, loop }); }
/** Every frame (the shell): stream pumping. */
function update() { if (ctx) pump(); }
function duck(sec, depth) {
  if (!ctx) return;
  const g = out.duck.gain, c = ctx.currentTime, s = sec || 0.15;
  g.cancelScheduledValues(c); g.setValueAtTime(g.value, c); g.linearRampToValueAtTime(depth || 0.35, c + 0.012); g.setValueAtTime(depth || 0.35, c + s); g.linearRampToValueAtTime(1, c + s + 0.12);
}

// ------------------------------------------------------------------ [audio] 6d: cues and the regions' colours
let cueDeck = null, cueUntil = 0;
/** Play a cue piece (WB.music cue: 'magpie' 鹊桥 · 'moonstair' 月阶) over whatever plays: −19 LUFS, its own deck (not the
    clock), the ambient music ducked 4 dB for its length. Once per call; a cue already ringing is not restarted. */
function cue(id) {
  if (!ctx || !WB.music || !WB.music.open) return false;
  const c = ctx.currentTime; if (cueDeck && c < cueUntil) return false;
  let src; try { src = WB.music.open(id, ctx.sampleRate); } catch (e) { return false; }
  const d = makeDeck({ id, title: id, kind: 'cue', chart: null, source: src }, { cue: true }), when = c + 0.12;
  decks.push(d); d.fade.gain.setValueAtTime(1, c); startDeck(d, 0, when);
  const len = src.frames / ctx.sampleRate; cueDeck = d; cueUntil = when + len;
  const a = out.amb.gain; a.cancelScheduledValues(c); a.setValueAtTime(a.value, c); a.linearRampToValueAtTime(0.63, when + 0.3); a.setValueAtTime(0.63, when + len - 1.5); a.linearRampToValueAtTime(1, when + len);
  setTimeout(() => { if (cueDeck === d) { killDeck(d, ctx.currentTime); cueDeck = null; } }, (len + 0.5) * 1000);
  return true;
}
function cueEnd(c) { if (!cueDeck) return; const d = cueDeck; cueDeck = null; cueUntil = 0; const p = d.fade.gain; p.cancelScheduledValues(c); p.setValueAtTime(p.value, c); p.linearRampToValueAtTime(0, c + 0.3); setTimeout(() => killDeck(d, ctx.currentTime), 450); const a = out.amb.gain; a.cancelScheduledValues(c); a.setValueAtTime(a.value, c); a.linearRampToValueAtTime(1, c + 0.3); }
/** The region the traveller is in (id | null over open cloud), set by the director every frame. A change holds 1.5 s
    before the tune takes it (no flapping at a rim). colourOf(homeId) → the id of that region's colour of the home piece. */
const reg = { want: null, since: 0, now: null };
function region(id) { id = id || null; const t = now(); if (id !== reg.want) { reg.want = id; reg.since = t; } if (reg.now !== reg.want && t - reg.since > 1500) reg.now = reg.want; return reg.now; }
function colourOf(baseId) { return WB.music && WB.music.colour && (reg.now || voiceMask) ? WB.music.colour(baseId, reg.now, voiceMask) : baseId; }
/** [score] The keepers whose line sounds in the world's tune: a Set (or array) of keeper ids → how many. They join the next time the tune is
    chosen (after the duel, at the next region): same clock, the bar line, two bars of cross-fade. */
let voiceMask = 0, wonSeen = -1;
function homeVoices(set) { const V = (WB.music && WB.music.VOICES) || []; let m = 0, n = 0; for (const k of set || []) { const i = V.indexOf(k); if (i >= 0 && !(m & (1 << i))) { m |= 1 << i; n++; } } voiceMask = m; return n; }
/** The same from a sim: whom she has won over (looked at only when their number changes). */
function voicesOf(sim) { const w = sim && sim.won; if (!w || w.size === wonSeen) return; wonSeen = w.size; const a = []; for (const id of w) { const g = WB.world && WB.world.get('gate', id); if (g) a.push(g.boss); } homeVoices(a); }

WB.audio = Object.assign(WB.audio || {}, {
  cue, region, colourOf, homeVoices, voicesOf, stemMute, cueing: () => !!(cueDeck && ctx && ctx.currentTime < cueUntil),
  init, ready: () => !!ctx, running: () => !!ctx && ctx.state === 'running', context: () => ctx, bus: () => out,
  load, play, pause, resume, stop, seek, update, time, songTimeOf, setOffset, offset: () => offsetS * 1000,
  resonance, duck, volumes, setEnabled, enabled: () => enabled,
  playing: () => !!(cur && !cur.paused && ctx && ctx.state === 'running'),
  paused: () => !!(cur && cur.paused),
  track: () => (cur ? cur.track : null), chart: () => (cur ? cur.chart : null),
  ended: () => !!(cur && cur.ended && (!cur.stream || ctx.currentTime > cur.schedEnd)),
  analyser: () => (out ? out.analyser : null),
  latency: () => ({ output: outLatency() * 1000, offset: offsetS * 1000 }),
  stats: () => Object.assign({ decks: decks.length, lead: cur && cur.stream ? cur.schedEnd - (ctx ? ctx.currentTime : 0) : 0 }, stats),
  _onInit: (WB.audio && WB.audio._onInit) || [],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
