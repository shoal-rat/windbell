/* WB.chart — the chart: what a piece of music looks like to the game (docs/CONTRACT.md §music, docs/DESIGN.md §6).
   Pure and deterministic. Owner: orchestrator — the FORMAT is fixed here; the analyser adds WB.chart.fromAnalysis
   (src/music/analyse.js) and the composer adds WB.chart.fromScore (src/music/synth.js); both end in WB.chart.make.

   chart = {
     v: 1, id, title, dur (s), bpm, meter (beats per bar), free (no reliable pulse: the grid follows the energy),
     conf (0..1 confidence in the beat grid),
     beats: Float32Array (time of every beat, s, strictly increasing), bar0 (index in beats of the first downbeat),
     energy, lo, mid, hi: Float32Array (one value per beat, 0..1: overall loudness and the three band levels),
     events: [{t (s), band (0 low | 1 mid | 2 high), s (strength 0..1), beat (nearest beat index), sub (0..3: sixteenth within it)}] sorted by t,
     sections: [{t0, t1, level (0..1), kind: 'calm' | 'build' | 'peak' | 'break'}] covering 0..dur without gaps,
     songs: [{t0, t1} × 3] — the three movements a keeper plays (boundaries on bar lines),
     key: {tonic (0..11, 0 = C), minor (bool)}, seed (uint32: fixes every random choice made from this chart),
     chords?: [{t, root (0..11), minor}] sorted — only charts made from a score have them
   } */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const DUR_MIN = 20, DUR_MAX = 720;
const KINDS = { calm: 1, build: 1, peak: 1, break: 1 };

/** FNV-1a of a string → uint32 (seed for charts without audio). */
function seedOf(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }

function median(a) { const b = Array.from(a).sort((x, y) => x - y); const n = b.length; return n ? (n & 1 ? b[n >> 1] : 0.5 * (b[n / 2 - 1] + b[n / 2])) : 0; }

/** Time of beat i, extrapolated with the first / last interval outside the grid. */
function beatTime(c, i) {
  const B = c.beats, n = B.length;
  if (i < 0) return B[0] + i * (B[1] - B[0]);
  if (i >= n) return B[n - 1] + (i - n + 1) * (B[n - 1] - B[n - 2]);
  return B[i];
}

/** Where is song time t on the grid? out = {i (beat index, may be < 0 or ≥ n), ph (0..1 into the beat), len (s),
    bar, inBar (0..meter-1), e (energy of this beat), next (time of the next beat)}. Pass the same `out` every call:
    out.i is used as a cursor, so stepping forward in time is O(1). */
function at(c, t, out) {
  out = out || {};
  const B = c.beats, n = B.length;
  let i = out.i === undefined ? 0 : out.i;
  if (!(i >= -1e9 && i <= 1e9)) i = 0;
  if (t < B[0]) i = Math.floor((t - B[0]) / (B[1] - B[0]));
  else if (t >= B[n - 1]) i = n - 1 + Math.floor((t - B[n - 1]) / (B[n - 1] - B[n - 2]));
  else {
    if (i < 0) i = 0; else if (i > n - 2) i = n - 2;
    if (B[i] > t || B[i + 1] <= t) {
      if (B[i + 1] <= t && i + 2 < n && B[i + 2] > t) i++; // the common case: one beat forward
      else { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m] <= t) lo = m; else hi = m; } i = lo; }
    }
  }
  const t0 = beatTime(c, i), t1 = beatTime(c, i + 1), len = t1 - t0;
  const k = i - c.bar0, m = c.meter;
  out.i = i; out.len = len; out.ph = clamp((t - t0) / len, 0, 0.999999); out.next = t1;
  out.bar = Math.floor(k / m); out.inBar = ((k % m) + m) % m;
  out.e = c.energy[clamp(i, 0, n - 1)];
  return out;
}

/** Signed distance (s) from t to the nearest beat — or half-beat when half is true. Negative = early. */
function error(c, t, half, cur) {
  const a = at(c, t, cur || {}), d = a.ph * a.len, L = a.len;
  if (!half) return d <= L - d ? d : d - L;
  const h = L * 0.5, r = d % h;
  return r <= h - r ? r : r - h;
}

/** Index of the section / song that holds time t (clamped). */
function sectionAt(c, t) { const S = c.sections; for (let i = 0; i < S.length; i++) if (t < S[i].t1) return i; return S.length - 1; }
function songAt(c, t) { const S = c.songs; for (let i = 0; i < S.length; i++) if (t < S[i].t1) return i; return S.length - 1; }

/** First event with t ≥ t0 (binary search); iterate events[i] while .t < t1. */
function firstEvent(c, t0) { const E = c.events; let lo = 0, hi = E.length; while (lo < hi) { const m = (lo + hi) >> 1; if (E[m].t < t0) lo = m + 1; else hi = m; } return lo; }

/** Cut the piece into three movements on bar lines, preferring section boundaries near 1/3 and 2/3. */
function splitSongs(c) {
  const B = c.beats, n = B.length, dur = c.dur, out = [];
  const snap = (t) => { // nearest downbeat to t
    let best = B[0], bd = Infinity;
    for (let i = c.bar0; i < n; i += c.meter) { const d = Math.abs(B[i] - t); if (d < bd) { bd = d; best = B[i]; } }
    return best;
  };
  const cut = (target) => {
    let best = target, bd = dur * 0.12; // a section boundary within 12 % of the track wins over the plain third
    for (const s of c.sections) { const d = Math.abs(s.t0 - target); if (s.t0 > 0 && d < bd) { bd = d; best = s.t0; } }
    return snap(best);
  };
  let a = cut(dur / 3), b = cut(dur * 2 / 3);
  const min = Math.max(6, dur * 0.18);
  if (!(a > min)) a = snap(dur / 3);
  if (!(b > a + min) || !(dur - b > min)) { a = snap(dur / 3); b = snap(dur * 2 / 3); }
  if (!(a > 0 && b > a && b < dur)) { a = dur / 3; b = dur * 2 / 3; }
  out.push({ t0: 0, t1: a }, { t0: a, t1: b }, { t0: b, t1: dur });
  return out;
}

/** Normalise raw material into a valid chart. o = {id, title, dur, beats, meter?, bar0?, conf?, free?, energy?, lo?, mid?,
    hi?, events?, sections?, songs?, key?, seed?}. Missing parts get safe defaults; nothing here throws on odd input. */
function make(o) {
  let dur = clamp(+o.dur || DUR_MIN, DUR_MIN, DUR_MAX);
  let src = o.beats && o.beats.length >= 2 ? Array.from(o.beats).filter((t) => t >= 0 && t <= dur && isFinite(t)) : null;
  if (src) { src.sort((a, b) => a - b); src = src.filter((t, i) => i === 0 || t - src[i - 1] > 0.12); }
  if (!src || src.length < 8) { src = []; for (let t = 0; t < dur; t += 60 / 72) src.push(t); } // calm 72 BPM fallback grid
  const beats = Float32Array.from(src), n = beats.length;
  const iv = []; for (let i = 1; i < n; i++) iv.push(beats[i] - beats[i - 1]);
  const bpm = Math.round(600 / median(iv)) / 10;
  const meter = o.meter === 3 ? 3 : 4;
  const per = (a, d) => { const f = new Float32Array(n); for (let i = 0; i < n; i++) { const v = a && a.length ? +a[Math.min(i, a.length - 1)] : d; f[i] = clamp(isFinite(v) ? v : d, 0, 1); } return f; };
  const c = {
    v: 1, id: String(o.id || 'untitled'), title: String(o.title || o.id || '无题'), dur, bpm, meter,
    free: !!o.free, conf: clamp(o.conf === undefined ? 1 : +o.conf || 0, 0, 1),
    beats, bar0: clamp((o.bar0 | 0) || 0, 0, meter - 1),
    energy: per(o.energy, 0.5), lo: per(o.lo, 0.5), mid: per(o.mid, 0.5), hi: per(o.hi, 0.5),
    events: [], sections: [], songs: [],
    key: { tonic: clamp(((o.key && o.key.tonic) | 0) || 0, 0, 11), minor: !!(o.key && o.key.minor) },
    seed: (o.seed === undefined ? seedOf(String(o.id || 'untitled')) : o.seed) >>> 0,
  };
  // events: keep the valid ones, attach the grid position
  const cur = {};
  for (const e of o.events || []) {
    if (!e || !(e.t >= 0 && e.t < dur)) continue;
    const a = at(c, e.t, cur), q = Math.round(a.ph * 4);
    c.events.push({ t: +e.t, band: clamp(e.band | 0, 0, 2), s: clamp(+e.s || 0, 0, 1), beat: q === 4 ? a.i + 1 : a.i, sub: q === 4 ? 0 : q });
  }
  c.events.sort((x, y) => x.t - y.t);
  // sections: contiguous cover of 0..dur
  let secs = (o.sections || []).filter((s) => s && s.t1 > s.t0).map((s) => ({ t0: clamp(+s.t0, 0, dur), t1: clamp(+s.t1, 0, dur), level: clamp(+s.level || 0, 0, 1), kind: KINDS[s.kind] ? s.kind : 'build' })).sort((x, y) => x.t0 - y.t0);
  if (!secs.length) secs = [{ t0: 0, t1: dur, level: 0.5, kind: 'build' }];
  secs[0].t0 = 0; secs[secs.length - 1].t1 = dur;
  for (let i = 1; i < secs.length; i++) secs[i].t0 = secs[i - 1].t1 = Math.max(secs[i - 1].t0 + 0.01, Math.min(secs[i].t0, secs[i].t1 - 0.01));
  c.sections = secs;
  // songs: three movements
  const ok = o.songs && o.songs.length === 3 && o.songs[0].t1 > 1 && o.songs[1].t1 > o.songs[0].t1 + 1 && dur > o.songs[1].t1 + 1;
  c.songs = ok ? [{ t0: 0, t1: +o.songs[0].t1 }, { t0: +o.songs[0].t1, t1: +o.songs[1].t1 }, { t0: +o.songs[1].t1, t1: dur }] : splitSongs(c);
  if (Array.isArray(o.chords)) c.chords = o.chords.filter((h) => h && h.t >= 0 && h.t < dur && h.root >= 0 && h.root <= 11).map((h) => ({ t: +h.t, root: h.root | 0, minor: !!h.minor })).sort((x, y) => x.t - y.t);
  return c;
}

/** A synthetic chart: steady pulse with a simple drum-like event pattern and a rise in energy toward each third's end.
    Use it in tests and wherever real music is not there yet. opts = {meter, id, title, swing?} */
function metronome(bpm, seconds, opts) {
  opts = opts || {};
  const meter = opts.meter === 3 ? 3 : 4, len = 60 / bpm, dur = clamp(seconds, DUR_MIN, DUR_MAX);
  const beats = [], energy = [], lo = [], mid = [], hi = [], events = [];
  for (let i = 0, t = 0; t < dur - 1e-6; i++, t = i * len) {
    const pos = i % meter, third = (t / dur * 3) % 1, e = 0.35 + 0.55 * third;
    beats.push(t); energy.push(e); lo.push(pos === 0 ? 1 : 0.3); mid.push(pos === meter - 2 || pos === meter - 1 ? 0.8 : 0.3); hi.push(0.3 + 0.5 * third);
    events.push({ t, band: pos === 0 ? 0 : (pos === 2 ? 1 : 2), s: pos === 0 ? 1 : 0.65 });
    if (e > 0.5 && t + len * 0.5 < dur) events.push({ t: t + len * 0.5, band: 2, s: 0.4 });
    if (e > 0.75 && t + len * 0.75 < dur) events.push({ t: t + len * 0.75, band: 2, s: 0.3 });
  }
  const sections = [];
  for (let k = 0; k < 3; k++) {
    const a = dur * k / 3, b = dur * (k + 1) / 3, m = a + (b - a) * 0.6;
    sections.push({ t0: a, t1: m, level: 0.35 + 0.15 * k, kind: k === 0 ? 'calm' : 'build' }, { t0: m, t1: b, level: 0.75 + 0.1 * k, kind: 'peak' });
  }
  return make({ id: opts.id || 'metronome-' + bpm, title: opts.title || '节拍器 ' + bpm, dur, beats, meter, bar0: 0, conf: 1, energy, lo, mid, hi, events, sections, key: { tonic: 2, minor: false } });
}

/** null when the chart is well-formed, else a short reason (first problem found). */
function validate(c) {
  if (!c || c.v !== 1) return 'not a v1 chart';
  if (!(c.dur >= DUR_MIN && c.dur <= DUR_MAX)) return 'dur out of range';
  const B = c.beats, n = B && B.length;
  if (!(B instanceof Float32Array) || n < 8) return 'too few beats';
  for (let i = 1; i < n; i++) if (!(B[i] > B[i - 1])) return 'beats not increasing at ' + i;
  if (!(B[0] >= 0 && B[n - 1] <= c.dur + 1e-3)) return 'beats outside the track';
  if (!(c.bpm > 20 && c.bpm < 400)) return 'bpm out of range';
  if (c.meter !== 3 && c.meter !== 4) return 'meter';
  if (!(c.bar0 >= 0 && c.bar0 < c.meter)) return 'bar0';
  for (const k of ['energy', 'lo', 'mid', 'hi']) { const a = c[k]; if (!(a instanceof Float32Array) || a.length !== n) return k + ' length'; for (let i = 0; i < n; i++) if (!(a[i] >= 0 && a[i] <= 1)) return k + ' range at ' + i; }
  let pt = -1;
  for (const e of c.events) { if (!(e.t >= pt)) return 'events not sorted'; pt = e.t; if (!(e.t >= 0 && e.t < c.dur)) return 'event outside the track'; if (e.band !== 0 && e.band !== 1 && e.band !== 2) return 'event band'; if (!(e.s >= 0 && e.s <= 1)) return 'event strength'; }
  const S = c.sections; if (!S.length || S[0].t0 !== 0 || Math.abs(S[S.length - 1].t1 - c.dur) > 1e-6) return 'sections do not cover the track';
  for (let i = 0; i < S.length; i++) { if (!(S[i].t1 > S[i].t0)) return 'empty section'; if (i && Math.abs(S[i].t0 - S[i - 1].t1) > 1e-6) return 'section gap'; if (!KINDS[S[i].kind]) return 'section kind'; }
  const G = c.songs; if (!G || G.length !== 3) return 'songs';
  if (G[0].t0 !== 0 || Math.abs(G[2].t1 - c.dur) > 1e-6 || !(G[0].t1 > 0) || G[1].t0 !== G[0].t1 || G[2].t0 !== G[1].t1 || !(G[1].t1 > G[1].t0) || !(G[2].t1 > G[2].t0)) return 'songs do not cover the track';
  if (!c.key || !(c.key.tonic >= 0 && c.key.tonic <= 11)) return 'key';
  return null;
}

WB.chart = Object.assign(WB.chart || {}, { DUR_MIN, DUR_MAX, make, metronome, validate, at, error, beatTime, sectionAt, songAt, firstEvent, splitSongs, seedOf });
})(typeof globalThis !== 'undefined' ? globalThis : this);
