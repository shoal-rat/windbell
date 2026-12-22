/* WB.audio.sfx / WB.audio.onEvent / wind — every action answers with a note that fits the song (DESIGN §6.7 §6.8).
   Two kinds of voice, both made in code: small WebAudio node voices (osc, filtered noise) and NOTES of the game's own
   instruments (WB.synth.note → a cached AudioBuffer), so a keeper's rule sounds in HER instrument, by the same code as her
   piece. Pitches come from the playing chart: degrees of the pentatonic of chart.key, chord tones from chart.chords.
   ≤ 32 voice nodes alive (low-priority sounds are dropped first; nodes are counted until their ctx stop time).
   Player-made sounds land on the next sixteenth when it is ≤ 60 ms away; payoffs grow by √n (≤ +6 dB) and get fuller.
   Many small sounds in one beat stay a chord: counted per beat, rising, the rest dropped.
   sfx(name, opts) · onEvent(ev, sim) · route(ev, sim) → [name, opts] | null · wind(sim, on) per frame · SILENT (reasons).
   The ear (tools/listen.mjs) runs this very file on an offline graph. Owner: audio.
   [feel] 7b the hands: her strike sounds twice — a soft unpitched tap at the press itself (strike.tap, ≤ 10 ms) and the
   pitched note on the grid; 准 early / late adds a grace note before / after it; 散 is a dull thud of air; a streak (3 · 8 · 16
   · 32 in a row) climbs the scale, gains the octave, then the fifth; a broken streak sighs (streak.break). 对消 n is a run up
   the pentatonic over the wave (≤ 0.18 s), ≥ 10 ending in the chord, with a kick ∝ log n on the last pop. The newest sound
   is never the one dropped: a payoff without room silences the oldest small voices (steal). Wind: a near pass whispers
   (pass), wind down lets go, ground effect flutters, focus drops the wind a fifth, she stops → silent within 150 ms. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const A = WB.audio;
const MAX_NODES = 32;
const MAJ = [0, 2, 4, 7, 9], MIN = [0, 3, 5, 7, 10];
let ctx = null, bus = null, noise = null, alive = 0;
const held = [];            // [{at, n}] nodes alive until ctx time `at`
let shotN = 0, shotAt = -1, grazeN = 0, ringN = 0, treeN = 0;
const perBeat = { beat: -9, cancel: 0, plough: 0, small: 0 };
const cur = {};
const wind = { src: null, lo: null, hi: null, glo: null, ghi: null, on: false, at: -1, sheet: 0, swell: null, sg: null, swellOn: 0, lfo: null, lg: null, sp: 0 };
const watch = { made: -1, duel: null };
const EMPTY = {};

A._onInit.push((c, o) => {
  ctx = c; bus = o.sfx; alive = 0; held.length = 0; NC.clear(); perBeat.beat = -9;
  const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let s = 0x9e3779b9; for (let i = 0; i < n; i++) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; d[i] = (s / 2147483648) - 1; } // xorshift: the LCG's low bits rang (the ear: 12 dB lines)
  noise = b;
  // wind: two band-passed noise layers that follow speed and wind (persistent nodes, outside the voice budget)
  wind.src = ctx.createBufferSource(); wind.src.buffer = noise; wind.src.loop = true;
  wind.lo = ctx.createBiquadFilter(); wind.lo.type = 'bandpass'; wind.lo.frequency.value = 380; wind.lo.Q.value = 0.7;
  wind.hi = ctx.createBiquadFilter(); wind.hi.type = 'bandpass'; wind.hi.frequency.value = 2200; wind.hi.Q.value = 1.4;
  wind.glo = ctx.createGain(); wind.ghi = ctx.createGain(); wind.glo.gain.value = 0; wind.ghi.gain.value = 0;
  wind.src.connect(wind.lo); wind.src.connect(wind.hi); wind.lo.connect(wind.glo); wind.hi.connect(wind.ghi);
  wind.glo.connect(bus); wind.ghi.connect(bus); wind.src.start();
  // the swell under 鲲: low-passed noise, slow (persistent, silent until riding)
  wind.swell = ctx.createBiquadFilter(); wind.swell.type = 'lowpass'; wind.swell.frequency.value = 220; wind.swell.Q.value = 0.4;
  wind.sg = ctx.createGain(); wind.sg.gain.value = 0; wind.src.connect(wind.swell); wind.swell.connect(wind.sg); wind.sg.connect(bus);
  // [feel] 7b ground effect: a low flutter (13 Hz) on the low band's gain, silent until she skims the ground
  wind.lfo = ctx.createOscillator(); wind.lfo.type = 'sine'; wind.lfo.frequency.value = 13; wind.lg = ctx.createGain(); wind.lg.gain.value = 0;
  wind.lfo.connect(wind.lg); wind.lg.connect(wind.glo.gain); wind.lfo.start();
});

// ------------------------------------------------------------------ pitch
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function key() {
  const c = A.chart && A.chart();
  return c && c.key ? c.key : { tonic: 2, minor: false };
}
/** Chord at the playhead: {root, minor} from chart.chords, else the key's tonic triad. */
function chord() {
  const c = A.chart && A.chart(), k = key();
  if (c && c.chords && c.chords.length) {
    const t = A.time(), H = c.chords; let lo = 0, hi = H.length - 1, f = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (H[m].t <= t) { f = m; lo = m + 1; } else hi = m - 1; }
    if (f >= 0) return H[f];
  }
  return { root: k.tonic, minor: k.minor };
}
/** MIDI note of pentatonic degree d (0 = tonic) in octave o (4 = middle). */
function degree(d, o) {
  const k = key(), sc = k.minor ? MIN : MAJ, q = Math.floor(d / 5), r = d - q * 5;
  return 12 * (o + 1 + q) + k.tonic + sc[r];
}
/** MIDI note of chord tone i (0 root, 1 third, 2 fifth, 3 octave…) near octave o. */
function tone(i, o) {
  const h = chord(), T = [0, h.minor ? 3 : 4, 7], q = Math.floor(i / 3), r = i - q * 3;
  return 12 * (o + 1 + q) + h.root + T[r];
}
/** Where are we on the beat? {err (s to nearest beat), i (beat), len, ph} — null without a chart. */
function beatPos() {
  const c = A.chart && A.chart(); if (!c || !A.playing() || !c.beats || !c.beats.length) return null;
  const a = WB.chart.at(c, A.time(), cur), d = a.ph * a.len;
  return { err: d <= a.len - d ? d : d - a.len, i: a.i, len: a.len, ph: a.ph };
}
/** ctx time of the next sixteenth if it is ≤ 60 ms away (a payoff lands in time), else now. */
function q16(now) {
  const b = beatPos(); if (!b) return now;
  const six = b.len / 4, into = (b.ph * b.len) % six, wait = into < 1e-4 ? 0 : six - into;
  return wait <= 0.06 ? now + wait : now;
}
/** [touch] The next free place on the music's grid: sixteenths (in a slow piece thirty-seconds, never under 83 ms), one note a place, at most two waiting
    — what comes faster is left out, not smeared. → SL {at (ctx time, 0 = leave it out), on (it falls on a beat)} */
const SL = { at: 0, on: false }; let slotAt = 0;
function slot(now) {
  const b = beatPos(); let len = 0.0834, wait = 0;
  if (b) { len = b.len / 4; while (len > 0.2) len /= 2; while (len < 0.083) len *= 2; const into = (b.ph * b.len) % len; wait = into < 1e-4 ? 0 : len - into; }
  if (slotAt > now + 1) slotAt = 0; let at = now + wait; while (at < slotAt + len * 0.6) at += len;
  if (at > now + wait + len * 1.6) { SL.at = 0; return SL; }
  slotAt = at; SL.at = at; const q = b ? ((b.ph * b.len + at - now) / b.len) % 1 : 0.5; SL.on = q < 0.06 || q > 0.94; return SL;
}
/** [touch] The chord tone nearest to degree d of octave o: what falls on a beat belongs to the harmony. */
function chordNear(d, o) { const m = degree(d, o); let b = m, e = 99; for (let i = -1; i < 9; i++) { const c = tone(i, o), x = Math.abs(c - m); if (x < e) { e = x; b = c; } } return b; }
/** beat index for per-beat counting (no chart: half-second slots) */
function beatId(t) { const b = beatPos(); return b ? b.i : Math.floor(t * 2); }
function countBeat(t, k) { const i = beatId(t); if (i !== perBeat.beat) { perBeat.beat = i; perBeat.cancel = 0; perBeat.plough = 0; perBeat.small = 0; } return perBeat[k]++; }

// ------------------------------------------------------------------ voices
function drain() { const c = ctx.currentTime; for (let i = held.length - 1; i >= 0; i--) if (held[i].at <= c) { alive -= held[i].n; held.splice(i, 1); } }
let curPrio = 0;
/** n nodes alive until `at`; v = {g (its gain), s (its source)} lets a newer, more important sound silence it (steal). */
function hold(n, at, g, src) { alive += n; held.push({ at, n, g: g || null, s: src || null, prio: curPrio, t0: ctx.currentTime }); }
/** [feel] 7b the newest sound is never the one dropped: a prio sound without room silences the oldest non-prio voices. */
function steal(need) {
  const c = ctx.currentTime;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < held.length && alive + need > MAX_NODES; i++) { // small voices first, then the oldest big ones (never one started now)
    const h = held[i]; if (!h.g || !h.n || (h.prio && pass === 0) || h.t0 >= c) continue;
    try { h.g.gain.cancelScheduledValues(c); h.g.gain.setTargetAtTime(0, c, 0.004); if (h.s) h.s.stop(c + 0.03); } catch (e) { /* already stopped */ }
    alive -= h.n; h.n = 0; h.at = c;
  }
  return alive + need <= MAX_NODES;
}
function room(n, prio) { drain(); const ok = alive + n <= MAX_NODES - (prio ? 0 : 6); return ok || (prio ? steal(n) : false); }
function panOut(p, until) {
  if (!p) return bus;
  const s = ctx.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, p)); s.connect(bus); hold(1, until);
  return s;
}
/** Oscillator with an exponential envelope. o = {type, a (attack s), d (decay s), g (peak), bend (end ratio), det}. */
function osc(f, t, o, dest) {
  const v = ctx.createOscillator(), g = ctx.createGain();
  v.type = o.type || 'sine'; v.frequency.setValueAtTime(f, t); if (o.det) v.detune.value = o.det;
  if (o.bend) v.frequency.exponentialRampToValueAtTime(f * o.bend, t + (o.bt || o.d * 0.8));
  const a = o.a || 0.004, d = o.d || 0.3, pk = o.g || 0.1;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  v.connect(g); g.connect(dest || bus); hold(2, t + a + d + 0.03, g, v);
  v.start(t); v.stop(t + a + d + 0.03);
}
/** Band-passed noise burst. o = {f, f2 (sweep end), q, a, d, g, type}. */
function hiss(t, o, dest) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
  f.frequency.setValueAtTime(o.f, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.a || 0.01) + (o.d || 0.2));
  const a = o.a || 0.005, d = o.d || 0.2;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.g || 0.1, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  s.connect(f); f.connect(g); g.connect(dest || bus); hold(3, t + a + d + 0.03, g, s);
  s.start(t, (t * 7.31) % 1.5); s.stop(t + a + d + 0.03);
}
/** [orch] 8 paper: ONE noise voice whose gain opens in n short crackles — times o.at(i/n) s after t, each o.d ± s long, brightness f … f2. */
function crackle(t, o, dest) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), n = o.n || 8, end = t + (o.span || 0.6);
  s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = o.q || 0.9; g.gain.setValueAtTime(0.0001, t);
  let last = t, h = 0x2f6b;
  for (let i = 0; i < n; i++) {
    h = (h * 1103 + 12345) & 0xffff; const r = h / 65535, u = (i + 0.5 * r) / n, a = Math.max(last + 0.004, t + (o.at ? o.at(u) : u) * (end - t - 0.06)), d = (o.d || 0.03) * (0.6 + 0.9 * r);
    if (a + d > end) break;
    f.frequency.setValueAtTime((o.f || 2400) + ((o.f2 || 5200) - (o.f || 2400)) * (1 - r), a);
    g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime((o.g || 0.04) * (0.35 + 0.65 * r) * (1 - 0.6 * u), a + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, a + 0.002 + d);
    last = a + 0.002 + d;
  }
  s.connect(f); f.connect(g); g.connect(dest || bus); hold(3, end + 0.03, g, s);
  s.start(t, (t * 3.17) % 1.5); s.stop(end + 0.03);
}
// notes of the game's own instruments (WB.synth.note), peak-normalised, cached (LRU 120)
const NC = new Map();
const SOFT = { chime: 0.4, bell: 0.6, block: 0.4 }; // upper partials tamed for effects heard over the music (the ear: no partial ring within 12 dB of the note)
function nbuf(inst, m, o) {
  const k = inst + ':' + m + ':' + (o.dur || 0.3) + ':' + (o.att || 0) + ':' + (o.rel || 0) + ':' + (o.ring || 0) + ':' + (o.orn || 0) + ':' + (o.damp ? 1 : 0) + ':' + (o.vel || 0.8) + ':' + (o.max || 2) + ':' + (o.soft || 0);
  let b = NC.get(k); if (b) { NC.delete(k); NC.set(k, b); return b; }
  const r = WB.synth.note({ inst, midi: m, vel: o.vel || 0.8, dur: o.dur || 0.3, att: o.att, rel: o.rel, ring: o.ring, orn: o.orn, damp: o.damp, soft: o.soft === undefined ? SOFT[inst] : o.soft }, ctx.sampleRate, o.max || 2);
  let pk = 1e-9; for (let i = 0; i < r.n; i++) { const x = Math.abs(r.L[i]); if (x > pk) pk = x; }
  const B = ctx.createBuffer(1, r.n, ctx.sampleRate), d = B.getChannelData(0), sc = 1 / pk;
  for (let i = 0; i < r.n; i++) d[i] = r.L[i] * sc;
  b = { B, len: r.n / ctx.sampleRate }; NC.set(k, b); if (NC.size > 120) NC.delete(NC.keys().next().value);
  return b;
}
/** One note of instrument `inst` at MIDI m, peak g. o = {dur, att, rel, ring, orn, damp, vel, max (s), bend (rate at end), bt} */
function N(inst, m, t, g, dest, o) {
  o = o || EMPTY; const b = nbuf(inst, Math.round(m), o), s = ctx.createBufferSource(), gn = ctx.createGain();
  s.buffer = b.B;
  if (o.bend) { s.playbackRate.setValueAtTime(1, t); s.playbackRate.exponentialRampToValueAtTime(o.bend, t + (o.bt || 0.3)); }
  gn.gain.value = g; s.connect(gn); gn.connect(dest || bus);
  const len = b.len / (o.bend && o.bend < 1 ? o.bend : 1);
  hold(2, t + len + 0.03, gn, s); s.start(t); s.stop(t + len + 0.02);
  return len;
}
const pluck = (m, t, g, dest) => { const f = mtof(m); osc(f, t, { type: 'triangle', a: 0.003, d: 0.32, g }, dest); osc(f * 2, t, { a: 0.002, d: 0.14, g: g * 0.35 }, dest); };
const bellv = (m, t, g, dest, long) => { const f = mtof(m); osc(f, t, { a: 0.004, d: long ? 2.4 : 1.2, g }, dest); osc(f * 2.76, t, { a: 0.002, d: long ? 0.9 : 0.45, g: g * 0.32 }, dest); };
const glass = (m, t, g, dest) => { const f = mtof(m); osc(f, t, { a: 0.002, d: 0.22, g }, dest); osc(f * 3.01, t, { a: 0.001, d: 0.08, g: g * 0.25 }, dest); };
const tick = (t, g, dest, f) => hiss(t, { f: f || 3200, q: 4, a: 0.001, d: 0.035, g }, dest);

// ------------------------------------------------------------------ keepers: each rule in HER instrument family
// lead = her voice in the piece · pl = a second colour · dr = her drum (WB.synth instruments)
const FAM = {
  xianyue: { lead: 'flute', pl: 'zither', dr: 'handdrum', o: 5 },
  fengbo: { lead: 'reed', pl: 'zither', dr: 'framedrum', o: 4 },
  shangui: { lead: 'voice', pl: 'bowed', dr: 'framedrum', o: 4 },
  tiye: { lead: 'zither', pl: 'flute', dr: 'handdrum', o: 4 },
  zhinu: { lead: 'zither', pl: 'flute', dr: 'block', o: 4 },
  huxian: { lead: 'zither', pl: 'zither', dr: 'handdrum', o: 4 },
  jingwei: { lead: 'flute', pl: 'sea', dr: 'framedrum', o: 5 },
  qingnu: { lead: 'glass', pl: 'glass', dr: 'block', o: 5 },
  houyi: { lead: 'horn', pl: 'horn', dr: 'framedrum', o: 3 },
  change: { lead: 'flute', pl: 'glass', dr: 'handdrum', o: 5 },
};
const LEAD_G = { flute: 0.2, zither: 0.17, reed: 0.2, voice: 0.2, glass: 0.16, horn: 0.2, bowed: 0.16, chime: 0.12, sea: 0.2 };
const fam = (o) => FAM[o.keeper] || FAM.xianyue;
const leadG = (inst) => LEAD_G[inst] || 0.16;
/** √n growth: n0 = a small payoff; ≤ ×2 (+6 dB) */
const grow = (n, n0) => Math.min(2, Math.sqrt(Math.max(1, (n || 1) / (n0 || 1))));
const fullness = (n, n0) => Math.min(5, 1 + Math.floor(Math.log2(Math.max(1, (n || 1) / (n0 || 1)))));
const PAY0 = { fengbo: 22, shangui: 3, tiye: 6, zhinu: 2, huxian: 2, jingwei: 6, qingnu: 1, houyi: 1, change: 2, xianyue: 2 };

// ------------------------------------------------------------------ the motif of the encore
/** MIDI of the k-th note of the keeper's melody: her piece's motif for the movement (WB.music.motif), else a walk of the
    chart's chord tones in a rising-falling contour seeded by the chart. */
const CONTOUR = [0, 1, 2, 3, 4, 3, 2, 1];
function motifNote(o, k) {
  const c = A.chart && A.chart(), M = WB.music;
  if (M && M.motif && c && c.id === o.keeper) { const mt = M.motif(o.keeper, o.song || 0); if (mt && mt.midi.length) { const L = mt.midi.length, m = mt.midi[((k % L) + L) % L]; return m; } }
  const seed = c && c.seed !== undefined ? c.seed >>> 0 : 7, i = CONTOUR[(k + (seed & 7)) % 8];
  return tone(i, fam(o).o);
}

// ------------------------------------------------------------------ the table
const SFX = {
  // [feel] 7b the strike: o.layer 0..4 (streak 3 · 8 · 16 · 32) climbs the scale and adds the octave, then the fifth;
  // o.grace −1 / +1: a grace note a step below before (early) / a step above after (late) the note on the grid
  'strike.miao'(t, o, d) {
    const L = o.layer || 0, m = degree(10 + (o.degree || 0) + Math.min(L, 4), 4);
    pluck(m, t, 0.16, d); bellv(tone(3 + ((o.n || 0) % 3), 5), t + 0.012, 0.08, d);
    if (L >= 2) N('chime', m + 12, t + 0.006, 0.05, d, { max: 0.8 });
    if (L >= 3) N('chime', m + 19, t + 0.014, 0.035 + 0.01 * (L - 3), d, { max: 0.8 });
  },
  'strike.zhun'(t, o, d) {
    const L = o.layer || 0, m = degree(10 + (o.degree || 0) + Math.min(L, 4), 4), gr = o.grace || 0;
    if (gr < 0) { pluck(degree(9 + (o.degree || 0) + Math.min(L, 4), 4), t, 0.06, d); t += 0.05; } // early: the grace note first, then hers
    pluck(m, t, 0.11, d);
    if (gr > 0) pluck(degree(11 + (o.degree || 0) + Math.min(L, 4), 4), t + 0.05, 0.06, d);
    if (L >= 2) N('chime', m + 12, t + 0.006, 0.035, d, { max: 0.7 });
  },
  /** an honest miss: a dull thud of air, no note */
  'strike.san'(t, o, d) { hiss(t, { f: 420, f2: 160, q: 0.7, type: 'lowpass', a: 0.004, d: 0.12, g: 0.07 }, d); osc(78, t, { a: 0.003, d: 0.09, g: 0.06, bend: 0.7 }, d); },
  /** the press itself: soft, unpitched, ≤ 10 ms, at the input's own time (the note waits for the grid) */
  'strike.tap'(t, o, d) { hiss(t, { f: 1900, q: 0.7, a: 0.0015, d: 0.009, g: 0.16 }, d); osc(320, t, { a: 0.001, d: 0.008, g: 0.05 }, d); },
  /** a streak of ≥ 8 broken: a sigh, two falling notes — not a punishment */
  'streak.break'(t, o, d) { N('flute', degree(7, 4), t, 0.07, d, { dur: 0.16, max: 0.5 }); N('flute', degree(5, 4), t + 0.13, 0.06, d, { dur: 0.28, max: 0.7 }); },
  shot(t, o, d) {
    if (t - shotAt > 0.6) shotN = 0; shotAt = t;
    const arp = [0, 1, 2, 3, 2, 1];
    osc(mtof(tone(arp[shotN++ % arp.length], 5)), t, { type: 'triangle', a: 0.002, d: 0.07, g: 0.028 }, d);
  },
  /** [feel] 7b n cancels feel like n: the pops run outward as a wave (o.dur s, ≤ 0.18) and the sound rides it — n ≤ 3 single
      notes, 4–9 a run up the pentatonic, ≥ 10 a run ending in the chord; a soft kick ∝ log n on the last pop. The k-th cancel
      of a beat starts a step higher. */
  cancel(t, o, d) {
    const n = Math.max(1, o.n || 1), k = o.k || 0, dur = Math.max(0.03, Math.min(0.18, o.dur || 0.15)), notes = Math.min(n, 7), g0 = 0.06 * Math.min(1.5, Math.pow(n, 0.18));
    for (let i = 0; i < notes; i++) N('glass', degree(10 + Math.min(6, k) + i, 4), t + (notes > 1 ? dur * i / (notes - 1) : 0), g0 * (0.75 + 0.25 * i / Math.max(1, notes - 1)), d, { max: 0.45 });
    const end = t + (notes > 1 ? dur : 0);
    if (n >= 4) osc(62, end, { a: 0.002, d: 0.14 + 0.02 * Math.log(n), g: Math.min(0.26, 0.06 * Math.log(1 + n)), bend: 0.6 }, d);
    if (n >= 10) { N('chime', tone(3, 5), end + 0.004, 0.06, d, { max: 1 }); N('chime', tone(5, 5), end + 0.012, 0.045, d, { max: 1 }); }
  },
  echo(t, o, d) { osc(mtof(tone(2, 5)), t, { type: 'sine', a: 0.004, d: 0.18, g: 0.05, bend: 1.5, bt: 0.05 }, d); },
  graze(t, o, d) { glass(tone((grazeN++ & 1) ? 1 : 2, 6), t, 0.035, d); },
  dash(t, o, d) {
    hiss(t, { f: 500, f2: 2600, q: 0.9, a: 0.03, d: 0.22, g: 0.09 }, d);
    if (o.onBeat) { pluck(tone(0, 5), t + 0.02, 0.08, d); pluck(tone(0, 5) + 7, t + 0.09, 0.08, d); }
  },
  skim(t, o, d) {
    const f = mtof(tone(0, 3)), v = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    v.type = 'sawtooth'; v.frequency.value = f; lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    v.connect(lp); lp.connect(g); g.connect(d); hold(3, t + 0.65); v.start(t); v.stop(t + 0.65);
    osc(90, t + 0.2, { a: 0.002, d: 0.25, g: 0.22, bend: 0.5 }, d); bellv(tone(2, 5), t + 0.2, 0.06, d);
  },
  'bell.first'(t, o, d) { bellv(tone(0, 5), t, 0.1, d, true); bellv(tone(1, 5), t + 0.07, 0.08, d, true); bellv(tone(2, 5), t + 0.14, 0.08, d, true); },
  'bell.again'(t, o, d) { bellv(tone(2, 5), t, 0.09, d, true); bellv(tone(3, 5), t + 0.05, 0.06, d, true); },
  loop(t, o, d) { N('zither', degree(5, 4), t, 0.08, d, { dur: 0.12, max: 0.5 }); N('zither', degree(7, 4), t + 0.07, 0.09, d, { dur: 0.25, max: 0.9, bend: 1.06, bt: 0.08 }); for (let i = 0; i < 4; i++) N('zither', degree(8 + i, 4), t + 0.16 + i * 0.04, 0.05, d, { dur: 0.18, max: 0.7 }); }, // [feel] 7b a rising slide of two notes, then the run
  bind(t, o, d) { bellv(tone(0, 4), t, 0.1, d); osc(mtof(tone(0, 3)), t, { type: 'triangle', a: 0.02, d: 0.5, g: 0.07 }, d); },
  hit(t, o, d) { osc(110, t, { a: 0.002, d: 0.3, g: 0.3, bend: 0.4 }, d); hiss(t, { f: 300, q: 0.7, a: 0.002, d: 0.12, g: 0.08 }, d); A.duck(0.15, 0.71); },
  res(t, o, d) { hiss(t, { f: 400, f2: 5000, q: 1.6, a: 0.35, d: 0.12, g: 0.05 }, d); osc(mtof(tone(0, 4)), t, { a: 0.3, d: 0.25, g: 0.04, bend: 2, bt: 0.35 }, d); },
  'harmony.start'(t, o, d) { for (let i = 0; i < 4; i++) bellv(tone(i, 5), t + i * 0.06, 0.07, d, true); hiss(t, { f: 2000, f2: 8000, q: 0.8, a: 0.4, d: 0.8, g: 0.04 }, d); },
  'harmony.end'(t, o, d) { for (let i = 0; i < 3; i++) bellv(tone(2 - i, 5), t + i * 0.08, 0.05, d); },
  cadence(t, o, d) { // song break: a short V → I close in the key
    const k = key(), r = 12 * 5 + k.tonic;
    [7, 11, 14].forEach((x, i) => pluck(r + x - (k.minor && x === 11 ? 1 : 0), t + i * 0.03, 0.06, d));
    [0, k.minor ? 3 : 4, 7, 12].forEach((x, i) => bellv(r + x, t + 0.28 + i * 0.035, 0.06, d, true));
  },
  lamp(t, o, d) { bellv(degree(5 + (o.degree || 0), 4), t, 0.07, d); },
  wisp(t, o, d) { for (let i = 0; i < 3; i++) glass(degree(10 + i * 2, 4), t + i * 0.07, 0.05, d); },
  ring(t, o, d) { pluck(degree(5 + (o.degree || 0), 4), t, o.on === false ? 0.055 : 0.08, d); if (o.on !== false) { glass(degree(10 + (o.degree || 0), 4), t + 0.01, 0.03, d); N('block', tone(2, 5), t, 0.05, d, { vel: 0.8, max: 0.1 }); } }, // [score] on its beat: the string, glass and a wooden click
  // [score] the song as a game
  /** 弦月's clapper, one stroke of the four (梆): two pieces of hard wood, no ring; the first of the bar a shade lower and fuller */
  'lesson.call'(t, o, d) { const k = o.k | 0; N('block', tone(k ? 1 : 0, 4), t, k ? 0.17 : 0.2, d, { vel: 1, max: 0.14 }); N('block', tone(k ? 1 : 0, 5), t + 0.004, 0.09, d, { vel: 0.9, max: 0.1 }); hiss(t, { f: 2400, q: 1.2, a: 0.001, d: 0.03, g: 0.05 }, d); },
  /** the run climbs to a better rank (o.k 1–4): a seal pressed on paper, then as many steps up the chord */
  'score.rank'(t, o, d) { const n = Math.max(1, Math.min(4, o.k | 0)); hiss(t, { f: 420, f2: 160, q: 0.8, type: 'lowpass', a: 0.003, d: 0.09, g: 0.15 }, d); for (let i = 0; i <= n; i++) N('zither', tone(i, 5), t + 0.03 + i * 0.06, 0.14, d, { dur: 0.34, max: 0.8 }); if (n > 2) N('chime', tone(n, 5), t + 0.09 + n * 0.06, 0.06, d, { max: 1 }); },
  /** 25, 50, 100 … answers in a row (o.k 1–4): a crease run and a rising pair */
  chain(t, o, d) { const n = Math.max(1, Math.min(4, o.k | 0)); crackle(t, { n: 3 + n * 2, span: 0.1 + n * 0.04, d: 0.016, f: 2200, f2: 5200, g: 0.04 }, d); for (let i = 0; i <= n; i++) N('glass', tone(i + 1, 5), t + i * 0.055, 0.035, d, { max: 0.7 }); },
  /** ahead of the best run for the first time: two notes, a fifth apart, far off */
  'score.best'(t, o, d) { N('flute', tone(0, 5), t, 0.05, d, { dur: 0.16, max: 0.5 }); N('flute', tone(2, 5), t + 0.14, 0.055, d, { dur: 0.36, max: 0.9 }); },
  'path.beat'(t, o, d) { const k = o.k | 0; N('block', tone(k ? 2 : 0, 4), t, k ? 0.085 : 0.04, d, { vel: k ? 0.8 : 0.5, max: 0.1 }); if (k) hiss(t, { f: 3200, q: 1, a: 0.001, d: 0.025, g: 0.02 }, d); }, // [score] a wind path keeps time under the wind; the last one of each stretch is the ring's moment
  lesson(t, o, d) { [0, 2, 4, 5].forEach((x, i) => bellv(degree(5 + x, 4), t + i * 0.11, 0.06, d, true)); },
  bomb(t, o, d) { osc(70, t, { a: 0.01, d: 0.7, g: 0.25, bend: 0.5 }, d); hiss(t, { f: 900, f2: 120, q: 0.6, a: 0.02, d: 0.6, g: 0.1 }, d); },
  warn(t, o, d) { osc(mtof(tone(0, 5)), t, { type: 'triangle', a: 0.04, d: 0.25, g: 0.03, bend: 1.06 }, d); },
  fall(t, o, d) { for (let i = 0; i < 4; i++) pluck(degree(9 - i * 2, 4), t + i * 0.09, 0.06, d); },
  click(t, o, d) { osc(o.down ? 1760 : 1320, t, { a: 0.001, d: 0.05, g: 0.12 }, d); },

  // ---------------------------------------------------------------- shared rule events
  /** a shot turned away: a soft dull knock in key — "not this way", no scolding */
  glance(t, o, d) { N('zither', tone(0, 3), t, 0.16, d, { dur: 0.05, damp: true, vel: 0.5, max: 0.3 }); N('handdrum', 52, t, 0.04, d, { dur: 0.05, vel: 0.3, max: 0.15 }); },
  /** her guard ring breaks: glass cluster falling, bigger for a bomb or bell wave */
  'ring.break'(t, o, d) {
    const big = o.how === 'bomb' || o.how === 'wave' ? 1 : 0, f = fam(o);
    for (let i = 0; i < 3 + big; i++) N('chime', tone(3 + (big ? 2 : 1) - i, 5), t + i * 0.035, 0.06, d, { max: 1 });
    N(f.lead, tone(2, f.o), t, leadG(f.lead) * 0.7, d, { dur: 0.15, max: 0.8 });
    hiss(t, { f: 6000, f2: 2500, q: 1.2, a: 0.002, d: 0.18 + 0.1 * big, g: 0.025 }, d);
  },
  /** a body breaks: her drum low + a chord of her lead */
  'body.break'(t, o, d) {
    const f = fam(o), big = o.how === 'bomb' ? 1 : 0;
    N(f.dr === 'block' ? 'framedrum' : f.dr, tone(0, 2) + 12 * (f.dr === 'handdrum' ? 1 : 0), t, 0.22, d, { vel: 0.9, max: 1 });
    N(f.lead, tone(0, f.o), t + 0.02, leadG(f.lead), d, { dur: 0.35, max: 1.2 });
    N(f.lead, tone(2, f.o), t + 0.05, leadG(f.lead) * 0.7, d, { dur: 0.35, max: 1.2 });
    if (big) N('bell', tone(0, 3), t, 0.12, d, { max: 1.5 });
  },
  'skim.body'(t, o, d) { const f = fam(o); hiss(t, { f: 700, f2: 2000, q: 1, a: 0.04, d: 0.16, g: 0.04 }, d); N(f.pl === 'sea' ? 'zither' : f.pl, tone((o.i || 0) % 3, f.o), t + 0.04, 0.12, d, { dur: 0.18, max: 0.9 }); },
  /** bumped a body: a muted, soft low knock (outside the scale's colour, but on the root) */
  bump(t, o, d) { N('handdrum', tone(0, 3), t, 0.12, d, { dur: 0.05, vel: 0.35, max: 0.2 }); },
  /** a link breaks (wind arch bomb): a plucked thread let go with a snap */
  'link.break'(t, o, d) {
    N('zither', tone(o.how === 'bomb' ? 0 : 2, 5), t, 0.16, d, { dur: 0.06, damp: true, max: 0.5 });
    N('block', degree(12, 5), t + 0.004, 0.08, d, { vel: 0.6, max: 0.15 });
  },
  /** a likeness unmasked: the phrase's bent note (a slide up a step) */
  fake(t, o, d) { const f = fam(o); N(f.lead === 'glass' ? 'zither' : f.lead, tone(1, f.o), t, 0.13, d, { dur: 0.3, orn: 1, max: 0.9 }); },
  clone(t, o, d) { N('zither', tone(2, 5), t, 0.06, d, { dur: 0.1, damp: true, vel: 0.4, max: 0.3 }); },
  /** on the beat: a small bright mark on the chord (the reward of timing) */
  onbeat(t, o, d) { N('chime', tone(3 + (o.k || 0) % 2, 5), t, 0.05, d, { max: 0.8 }); },
  afterglow(t, o, d) { for (let i = 0; i < 4; i++) N('chime', tone(4 - i, 5), t + i * 0.12, 0.05, d, { max: 1.4 }); N('bell', tone(0, 3), t + 0.5, 0.09, d, { max: 2 }); },
  /** payoff:<keeper>:<n> — her family; √n louder (≤ +6 dB), fuller with n */
  payoff(t, o, d) {
    const f = fam(o), g = grow(o.n, PAY0[o.keeper]), k = fullness(o.n, PAY0[o.keeper]), L = f.lead, gk = g / Math.sqrt(k); // fuller, but the sum grows by √n only
    for (let i = 0; i < k; i++) N(L, tone(i, f.o), t + i * 0.05, leadG(L) * gk * (i ? 0.8 : 1), d, { dur: 0.25, max: 1.2 });
    N(f.dr, f.dr === 'block' ? degree(10, 5) : tone(0, 2) + (f.dr === 'handdrum' ? 12 : 0), t, 0.16 * g, d, { vel: 0.85, max: 0.8 });
    if (k >= 3) N('chime', tone(k, 5), t + k * 0.05, 0.05 * g, d, { max: 1.2 });
  },
  // 风伯 — reed pipes and a frame drum
  gust(t, o, d) { N('reed', tone((o.n || 0) % 3, 4), t, 0.15, d, { dur: 0.45, att: 0.22, rel: 0.12, max: 0.8 }); hiss(t, { f: 700, f2: 1800, q: 0.8, a: 0.25, d: 0.25, g: 0.035 }, d); },
  'gust.lull'(t, o, d) { hiss(t, { f: 500, f2: 300, q: 0.5, type: 'lowpass', a: 0.35, d: 0.9, g: 0.05 }, d); N('reed', tone(0, 3), t + 0.1, 0.07, d, { dur: 1, att: 0.4, rel: 0.4, max: 1.6 }); },
  // 山鬼 — the wordless voice and a bowed drone
  'fog.open'(t, o, d) {
    const hi = o.how === 'miao' ? 1 : 0;
    N('voice', tone(2, 4), t, 0.2, d, { dur: 0.5, orn: 1, att: 0.05, rel: 0.3, max: 1.2 });
    if (hi || o.how === 'loop') N('voice', tone(0, 5), t + 0.06, 0.12, d, { dur: 0.45, att: 0.08, rel: 0.3, max: 1.1 });
    hiss(t, { f: 3000, f2: 7000, q: 0.7, a: 0.05, d: 0.35, g: 0.02 }, d);
  },
  'fog.heavy'(t, o, d) { N('bowed', tone(0, 2), t, 0.12, d, { dur: 0.9, max: 1.4 }); N('voice', tone(0, 3), t + 0.05, 0.08, d, { dur: 0.8, att: 0.3, rel: 0.4, max: 1.4 }); },
  // 题叶人 — zither and flute
  train(t, o, d) { const s = Math.floor((o.n || 0) / 10); N('zither', degree(9 - (s % 6), 4), t, 0.13, d, { dur: 0.3, max: 1 }); },
  'train.close'(t, o, d) { N('zither', tone(0, 4), t, 0.15, d, { dur: 0.4, max: 1.2 }); N('flute', tone(0, 5), t + 0.08, 0.17, d, { dur: 0.35, max: 1 }); },
  // [duels] 7a 题叶成诗: a seal = the zither damped low (the ring stills); a line = a plucked run up to the line's degree and the flute holding it; the answer line closes on the tonic
  'tiye.seal'(t, o, d) { N('zither', tone(0, 3), t, 0.13, d, { dur: 0.12, damp: true, max: 0.5 }); N('handdrum', 50, t + 0.01, 0.07, d, { dur: 0.08, vel: 0.5, max: 0.3 }); },
  'tiye.line'(t, o, d) { const k = o.k | 0; for (let i = 0; i <= k + 2; i++) N('zither', degree(i * 2, 4), t + i * 0.06, 0.1, d, { dur: 0.2, max: 0.8 }); N('flute', degree((k + 2) * 2, 5), t + (k + 3) * 0.06, 0.15, d, { dur: 0.5, orn: 1, max: 1.2 }); },
  // 织女 — threads and wood blocks: the shuttle runs
  'zhinu.leap'(t, o, d) { for (let i = 0; i < 5; i++) { N('block', degree(10 + (i & 1), 5), t + i * 0.045, 0.06, d, { vel: 0.6, max: 0.15 }); N('zither', degree(5 + i, 4), t + i * 0.045 + 0.005, 0.07, d, { dur: 0.08, damp: true, max: 0.4 }); } },
  // 狐仙 — a swung plucked lead
  'huxian.swap'(t, o, d) { N('zither', tone(0, 4), t, 0.12, d, { dur: 0.05, damp: true, max: 0.3 }); N('handdrum', 57, t + 0.002, 0.08, d, { dur: 0.05, vel: 0.4, max: 0.2 }); },
  'huxian.laugh'(t, o, d) { const m = tone(2, 5); [m, degree(Math.round((m - 60 - key().tonic) / 2.4) + 1, 4), m].forEach((x, i) => N('zither', i === 1 ? x : m, t + i * 0.05, 0.1, d, { dur: 0.08, max: 0.6 })); },
  // 精卫 — the sea and a high whistle
  'jingwei.rest'(t, o, d) { hiss(t, { f: 400, f2: 1400, q: 0.6, a: 0.45, d: 0.25, g: 0.04 }, d); N('sea', tone(0, 2), t, 0.15, d, { dur: 0.9, att: 0.5, rel: 0.8, max: 1.8 }); },
  'jingwei.fly'(t, o, d) { for (let i = 0; i < 3; i++) hiss(t + i * 0.09, { f: 900, q: 0.8, a: 0.01, d: 0.06, g: 0.05 }, d); N('flute', tone(2, 6), t + 0.25, 0.1, d, { dur: 0.25, orn: 1, max: 0.7 }); },
  // 青女 — glass: a crystal setting is a glass tone freezing (pitch held, noise dying)
  crystal(t, o, d) { N('glass', tone((o.n || 0) % 3, 5), t, 0.12, d, { max: 1.6 }); hiss(t, { f: 5000, f2: 9000, q: 1.5, a: 0.002, d: 0.3, g: 0.025 }, d); },
  // 后羿 — horn and war drums: a sun put out = a drum with a falling horn; the last sun of a set = a full chord
  sun(t, o, d) {
    const last = (o.n | 0) === 0;
    N('framedrum', 29, t, 0.22, d, { vel: 1, max: 1 }); N('framedrum', 41, t + 0.11, 0.14, d, { vel: 0.8, max: 0.8 });
    if (last) for (let i = 0; i < 4; i++) N('horn', tone(i, 3), t + 0.05 + i * 0.03, 0.14, d, { dur: 0.9, max: 1.4 });
    else N('horn', tone(2, 3), t + 0.04, 0.17, d, { dur: 0.45, bend: 0.89, bt: 0.4, max: 1 });
  },
  // 嫦娥 — her duet answered in turn; the finale a cadence that resolves
  'duet.dull'(t, o, d) { N('glass', tone(0, 4), t, 0.06, d, { dur: 0.06, damp: true, max: 0.25 }); }, // [duels] 7a the wrong kind for the moon: a muffled glass tap
  answer(t, o, d) { N('glass', tone(1 + (o.n || 0) % 2, 5), t, 0.11, d, { max: 1.5 }); N('zither', tone(0, 5), t + 0.18, 0.1, d, { dur: 0.3, max: 1 }); },
  finale(t, o, d) {
    const k = key(), r = 12 * 5 + k.tonic;
    [7, 11 - (k.minor ? 1 : 0), 14].forEach((x, i) => N('flute', r + x, t + i * 0.16, 0.14, d, { dur: 0.3, max: 0.8 }));
    [0, k.minor ? 3 : 4, 7, 12].forEach((x, i) => N('glass', r + x, t + 0.55 + i * 0.07, 0.08, d, { max: 2 }));
    N('bell', r - 12, t + 0.55, 0.12, d, { max: 2 });
  },

  // ---------------------------------------------------------------- the encore: her tune, gathered
  encore(t, o, d) { const f = fam(o), L = f.lead; N(L, motifNote(o, 0), t, leadG(L), d, { dur: 0.3, max: 1 }); N(L, motifNote(o, 1), t + 0.28, leadG(L), d, { dur: 0.4, max: 1.2 }); },
  'enc.note'(t, o, d) {
    const f = fam(o), L = f.lead, m = motifNote(o, o.k || 0);
    N(L, m, t, leadG(L) * (o.miao ? 1.1 : 0.95), d, { dur: 0.28, max: 1 });
    if (o.miao) N(L === 'glass' ? 'chime' : 'glass', m + 12, t + 0.008, 0.05, d, { max: 0.9 }); // 妙: the octave shimmer
  },
  'enc.san'(t, o, d) { N('block', degree(10, 5), t, 0.07, d, { vel: 0.5, max: 0.12 }); },
  'encore.full'(t, o, d) { const f = fam(o), L = f.lead; [tone(2, f.o), tone(3, f.o)].forEach((m, i) => N(L, m, t + i * 0.12, leadG(L), d, { dur: 0.25, max: 0.9 })); N('chime', tone(3, 5), t + 0.24, 0.06, d, { max: 1.2 }); },
  'encore.end'(t, o, d) {
    const f = fam(o), L = f.lead, k = key(), tonic = 12 * (f.o + 1) + k.tonic, p = o.n || 0;
    N(L, tonic, t, leadG(L) * (p > 80 ? 1 : 0.7), d, { dur: 0.6, max: 1.4 });
    if (p > 80) { N('chime', tonic + 12, t + 0.05, 0.05, d, { max: 1.4 }); N('bell', tonic - 12, t, 0.09, d, { max: 1.8 }); N('zither', tonic + (k.minor ? 3 : 4), t + 0.08, 0.08, d, { dur: 0.4, max: 1 }); }
  },

  // ---------------------------------------------------------------- the world
  /** a first discovery: two notes in the region's colour, a different figure per kind; never louder than a bell */
  discover(t, o, d) {
    const inst = REGION_INST[o.region] || 'flute', g = leadG(inst) * 0.33, kind = o.kind || 'place';
    const F = { place: [0, 4], note: [2, 1], creature: [4, 5], keeper: [0, 3], region: [0, 4, 5] }[kind] || [0, 4];
    F.forEach((x, i) => N(inst, degree(5 + x, inst === 'horn' ? 3 : 4), t + i * (kind === 'creature' ? 0.09 : 0.18), g, d, { dur: 0.35, max: 1.2 }));
    if (kind === 'keeper' || kind === 'region') N('chime', degree(10, 5), t + 0.4, 0.03, d, { max: 1.5 });
  },
  /** a lane woven: a harp run between the two bells' notes */
  weave(t, o, d) { const a = o.a || 0, b = o.b || 4, s = a <= b ? 1 : -1; let i = 0; for (let x = a; s > 0 ? x <= b : x >= b; x += s, i++) N('zither', degree(5 + x, 4), t + i * 0.04, 0.09, d, { dur: 0.25, max: 0.9 }); },
  'weave.open'(t, o, d) { for (let i = 0; i < 10; i++) N('zither', degree(5 + i, 4), t + i * 0.035, 0.08, d, { dur: 0.25, max: 0.9 }); N('chime', degree(15, 4), t + 0.38, 0.06, d, { max: 1.6 }); },
  'kun.ride'(t, o, d) { N('sea', tone(0, 1), t, 0.25, d, { dur: 1.6, att: 0.6, rel: 1.2, max: 2 }); N('bowed', tone(0, 2), t + 0.1, 0.08, d, { dur: 1.2, max: 1.6 }); },
  /** a 风笺 found: a paper rustle and two soft notes */
  note(t, o, d) { hiss(t, { f: 4200, q: 0.6, a: 0.005, d: 0.08, g: 0.03 }, d); N('zither', degree(7, 4), t + 0.05, 0.09, d, { dur: 0.3, max: 0.9 }); N('chime', degree(9, 5), t + 0.2, 0.04, d, { max: 1.2 }); },
  'arrive.moon'(t, o, d) { for (let i = 0; i < 4; i++) N('glass', tone(i, 5), t + i * 0.15, 0.08, d, { max: 2 }); N('bell', tone(0, 3), t, 0.1, d, { max: 2 }); },
  'course.lost'(t, o, d) { N('zither', degree(7, 4), t, 0.07, d, { dur: 0.15, max: 0.6 }); N('zither', degree(5, 4), t + 0.12, 0.06, d, { dur: 0.15, max: 0.6 }); },
  'wind.up'(t, o, d) { hiss(t, { f: 600, f2: 1600, q: 0.7, a: 0.08, d: 0.25, g: 0.03 }, d); hiss(t + 0.075, { f: 2400, f2: 5200, q: 1.1, a: 0.004, d: 0.12, g: 0.022 }, d); }, // [feel] 7b + the pop on the release
  /** [feel] 7b the air lets go: a falling breath */
  'wind.down'(t, o, d) { hiss(t, { f: 1500, f2: 420, q: 0.6, a: 0.02, d: 0.45, g: 0.03 }, d); },
  /** [feel] 7b a near pass (≤ 12 m at wind speed): a whisper whose pitch falls as the thing goes by (relative speed o.v) */
  pass(t, o, d) { const v = Math.max(30, Math.min(95, o.v || 46)), f = 900 + 28 * v; hiss(t, { f: f * 1.25, f2: f * 0.55, q: 2.2, a: 0.06, d: 0.32, g: 0.026 }, d); },
  /** [feel] 7b focus let go: the air rushes back */
  'focus.off'(t, o, d) { hiss(t, { f: 500, f2: 2200, q: 0.8, a: 0.05, d: 0.18, g: 0.03 }, d); },
  lane(t, o, d) { hiss(t, { f: 900, f2: 3000, q: 0.8, a: 0.1, d: 0.3, g: 0.035 }, d); N('chime', tone(2, 5), t + 0.15, 0.04, d, { max: 1 }); },
  plough(t, o, d) { hiss(t, { f: 2400, f2: 900, q: 0.5, type: 'lowpass', a: 0.01, d: 0.08, g: 0.06 }, d); },
  shatter(t, o, d) { const k = o.k || 0; N('chime', degree(11 + Math.min(8, k), 4), t, 0.045 * Math.min(1.6, Math.sqrt(Math.max(1, (o.n || 1) / 4))), d, { max: 0.7 }); },
  barrier(t, o, d) { osc(mtof(tone(0, 3)), t, { a: 0.03, d: 0.3, g: 0.035, bend: 0.94 }, d); },
  /** the ending: every bell of the archipelago answers in turn — a rising peal over ~6 s in the home key (wind-bell voice) */
  peal(t, o, d) {
    const n = 24; let at = t;
    const one = (i) => { N('chime', degree(i < 20 ? Math.floor(i * 0.75) : 15 + (i - 20), 5), at, 0.07 + 0.002 * i, d, { max: 1.6 }); at += Math.max(0.12, 0.42 - i * 0.014); };
    let i = 0; const go = () => { const end = ctx.currentTime + 0.7; while (i < n && at < end) one(i++); if (i < n) setTimeout(go, 400); else { N('bell', degree(0, 3), at + 0.1, 0.14, d, { max: 2 }); [0, 2, 4].forEach((x, j) => N('chime', degree(10 + x, 5), at + 0.1 + j * 0.02, 0.06, d, { max: 2 })); } };
    go();
  },

  // ---------------------------------------------------------------- the interface: dry, quiet, in key, paper and wood
  'ui.move'(t, o, d) { N('block', degree(12 + ((o.degree || 0) % 3), 5), t, 0.025, d, { vel: 0.4, max: 0.06 }); },
  'ui.confirm'(t, o, d) { N('zither', degree(5, 4), t, 0.05, d, { dur: 0.06, damp: true, max: 0.16 }); N('zither', degree(7, 4), t + 0.05, 0.05, d, { dur: 0.06, damp: true, max: 0.12 }); },
  'ui.pick'(t, o, d) { N('block', degree(10, 5), t, 0.03, d, { vel: 0.5, max: 0.06 }); N('zither', degree(7 + ((o.degree || 0) % 3), 4), t + 0.01, 0.05, d, { dur: 0.08, damp: true, max: 0.16 }); },
  'ui.open'(t, o, d) { hiss(t, { f: 1400, f2: 3400, q: 0.9, a: 0.03, d: 0.1, g: 0.016 }, d); N('block', degree(8, 5), t + 0.11, 0.02, d, { vel: 0.4, max: 0.05 }); },
  'ui.close'(t, o, d) { hiss(t, { f: 3000, f2: 1200, q: 0.9, a: 0.02, d: 0.1, g: 0.014 }, d); N('block', degree(5, 5), t + 0.1, 0.02, d, { vel: 0.4, max: 0.05 }); },
  'ui.page'(t, o, d) { hiss(t, { f: 2600, q: 0.4, a: 0.004, d: 0.04, g: 0.02 }, d); hiss(t + 0.06, { f: 3600, f2: 1800, q: 0.4, a: 0.004, d: 0.07, g: 0.016 }, d); },
  // [orch] 8 the page turns (WB.ui.turn) and the book stands up (V.page): paper, no pitch
  /** a big sheet sweeps over the picture and lands (0.55 s) */
  'page.cover'(t, o, d) {
    hiss(t, { f: 700, f2: 2900, q: 0.5, a: 0.2, d: 0.24, g: 0.075 }, d); crackle(t + 0.04, { n: 7, span: 0.42, d: 0.022, g: 0.05 }, d);
    hiss(t + 0.4, { f: 260, f2: 110, q: 0.7, type: 'lowpass', a: 0.004, d: 0.12, g: 0.12 }, d);
  },
  /** it is lifted and swept away (0.6 s) */
  'page.open'(t, o, d) { crackle(t, { n: 6, span: 0.3, d: 0.026, g: 0.06 }, d); hiss(t + 0.05, { f: 2700, f2: 800, q: 0.5, a: 0.12, d: 0.42, g: 0.07 }, d); },
  /** what lay folded stands up: snaps, dense at first, thinner as the wave runs out (2.4 s), and the last leaf settles */
  'page.stand'(t, o, d) {
    crackle(t + 0.12, { n: 34, span: 2.3, at: (u) => u * u * 0.55 + u * 0.45, d: 0.034, f: 1500, f2: 5600, g: 0.075, q: 1.1 }, d);
    crackle(t + 0.2, { n: 9, span: 1.6, d: 0.06, f: 320, f2: 760, g: 0.11, q: 1.3 }, d);
    N('block', degree(5, 4), t + 0.34, 0.035, d, { vel: 0.5, max: 0.08 }); N('block', degree(7, 4), t + 0.66, 0.03, d, { vel: 0.45, max: 0.08 }); N('block', degree(9, 4), t + 1.12, 0.022, d, { vel: 0.4, max: 0.08 });
  },
  // [arts] the book of folds: paper first (what opens, tears, snaps), then the instrument of who taught it, in the key of the piece
  /** a fold opens: o.id, o.gain. A sheet is shaken out, its creases run, and three notes say whose it is */
  'fold.cast'(t, o, d) {
    crackle(t, { n: 8, span: 0.26, d: 0.02, f: 1800, f2: 5200, g: 0.06 }, d); hiss(t, { f: 800, f2: 2600, q: 0.6, a: 0.05, d: 0.18, g: 0.05 }, d);
    const a = FOLDV[o.id] || FOLDV.bell; for (let i = 0; i < a.n.length; i++) N(a.v, tone(a.n[i], a.o), t + 0.05 + i * a.s, a.g, d, { dur: a.d, max: a.m });
    if (o.id === 'leopard') { N('handdrum', degree(0, 2) + 12, t + 0.02, 0.13, d, { dur: 0.1, vel: 0.9, max: 0.3 }); N('handdrum', degree(0, 2) + 12, t + 0.16, 0.1, d, { dur: 0.1, vel: 0.7, max: 0.3 }); }
    if (o.id === 'arrow') osc(mtof(tone(0, 3)), t + 0.04, { type: 'triangle', f2: mtof(tone(0, 3)) * 1.5, a: 0.3, d: 0.3, g: 0.035 }, d);
    if (o.id === 'wheel') for (let i = 0; i < 4; i++) hiss(t + 0.14 + i * 0.11, { f: 900 + i * 180, q: 1.1, a: 0.03, d: 0.06, g: 0.035 }, d);
  },
  /** a magpie carries one off: a beak on wood and one step up the scale (o.k 0-9) */
  'fold.peck'(t, o, d) { N('block', degree(9 + ((o.k | 0) % 5), 4), t, 0.05, d, { vel: 0.6, max: 0.09 }); hiss(t + 0.01, { f: 2600, f2: 1500, q: 0.9, a: 0.004, d: 0.05, g: 0.03 }, d); },
  /** a lantern shuts round a bullet */
  'fold.take'(t, o, d) { crackle(t, { n: 3, span: 0.09, d: 0.018, f: 2200, f2: 4200, g: 0.05 }, d); N('chime', degree(7 + ((o.k | 0) % 3) * 2, 4), t + 0.04, 0.05, d, { max: 0.7 }); },
  /** it comes down: o.id leopard | letter | snow | arrow */
  'fold.land'(t, o, d) {
    if (o.id === 'leopard') { N('handdrum', degree(0, 2), t, 0.2, d, { dur: 0.2, vel: 1, max: 0.6 }); crackle(t, { n: 9, span: 0.3, d: 0.04, f: 700, f2: 2400, g: 0.08 }, d); return; }
    if (o.id === 'letter') { hiss(t, { f: 1200, f2: 3800, q: 0.7, a: 0.08, d: 0.25, g: 0.06 }, d); crackle(t, { n: 14, span: 0.45, d: 0.018, f: 2400, f2: 5600, g: 0.05 }, d); for (let i = 0; i < 4; i++) N('zither', tone(3 - i, 5), t + i * 0.05, 0.07, d, { dur: 0.25, max: 0.7 }); return; }
    if (o.id === 'snow') { for (let i = 0; i < 5; i++) N('glass', tone(i, 5), t + i * 0.035, 0.06, d, { max: 1.1 }); crackle(t, { n: 16, span: 0.5, d: 0.014, f: 3600, f2: 7600, g: 0.05 }, d); return; }
    hiss(t, { f: 3200, f2: 700, q: 0.8, a: 0.003, d: 0.16, g: 0.12 }, d); N('zither', tone(0, 3), t, 0.18, d, { dur: 0.4, max: 1.1 }); N('handdrum', degree(0, 2) + 12, t + 0.05, 0.14, d, { dur: 0.12, vel: 0.9, max: 0.4 });
  },
  /** paper breaks in her stead: o.id fan | double | swan */
  shield(t, o, d) { crackle(t, { n: 10, span: 0.22, d: 0.03, f: 1400, f2: 4800, g: 0.09 }, d); N('flute', tone(o.id === 'swan' ? 2 : 1, 5), t + 0.03, 0.07, d, { dur: 0.2, max: 0.6 }); N('chime', tone(0, 5), t + 0.09, 0.05, d, { max: 0.9 }); },
  /** an art answers: one soft step of its own (o.k) and a crease */
  'art.small'(t, o, d) { crackle(t, { n: 3, span: 0.08, d: 0.016, f: 2400, f2: 5000, g: 0.035 }, d); N('zither', degree(o.k | 0, 4), t + 0.02, 0.06, d, { dur: 0.18, max: 0.5 }); },
  /** the crescent leaves the hand */
  blade(t, o, d) { hiss(t, { f: 900, f2: 1900, q: 0.5, a: 0.012, d: 0.09, g: 0.035 }, d); N('zither', tone(2, 4), t + 0.01, 0.08, d, { dur: 0.12, damp: true, max: 0.32 }); }, /* the fifth: the third partial of a third falls out of the key */
  /** she has taught it: the sheet is laid in the hand, and the four notes of the page */
  'fold.new'(t, o, d) { crackle(t, { n: 12, span: 0.5, d: 0.022, f: 1800, f2: 4800, g: 0.05 }, d); for (let i = 0; i < 4; i++) N('zither', tone(i, 4), t + 0.18 + i * 0.13, 0.09, d, { dur: 0.5, max: 1.3 }); N('chime', tone(2, 5), t + 0.72, 0.05, d, { max: 1.2 }); },
  // [touch] the world answers her (src/sim/touch.js): paper first, then a note of the piece on its own grid; everything stays well under the strike
  /** a hanging lamp swings: a plucked note; on a beat (o.up) it is a chord tone with a small bell over it */
  'touch.lamp'(t, o, d) { N('zither', o.m || degree(o.degree | 0, 4), t, o.up ? 0.18 : 0.14, d, { dur: 0.18, max: 0.62 }); if (o.up) N('chime', (o.m || degree(o.degree | 0, 4)) + 12, t + 0.004, 0.034, d, { max: 0.6 }); },
  /** a stone lamp: a stone chime, dry */
  'touch.stone'(t, o, d) { const m = o.m || degree(o.degree | 0, 4); N('chime', m, t, 0.05, d, { max: 0.8 }); N('block', m, t, 0.03, d, { vel: 0.5, max: 0.1 }); },
  /** an icicle, a crystal */
  'touch.ice'(t, o, d) { N('glass', o.m || degree(5 + (o.degree | 0) % 8, 4), t, 0.055, d, { max: 0.8 }); },
  /** a whole street answers: light runs along it and the chord climbs with it */
  'touch.street'(t, o, d) { const n = Math.max(4, Math.min(7, 3 + ((o.n | 0) >> 2))); for (let i = 0; i < n; i++) N('zither', tone(i, 4), t + i * 0.085, 0.085, d, { dur: 0.3, max: 1 }); N('chime', tone(n - 1, 4) + 12, t + n * 0.085, 0.05, d, { max: 1.4 }); },
  /** the strike out in the world: a flap of air over the grass; on the beat (o.k 1, 2) it carries a bell */
  'touch.clap'(t, o, d) { hiss(t, { f: 700, f2: 2500, q: 0.6, a: 0.05, d: 0.26, g: 0.045 }, d); if (o.k) { crackle(t + 0.03, { n: 7, span: 0.34, d: 0.018, f: 2000, f2: 4800, g: 0.035 }, d); if (o.k > 1) N('chime', tone(2, 5), t + 0.02, 0.03, d, { max: 0.9 }); } },
  /** o.n lamps inside the ring flare: a spread chord */
  'touch.glow'(t, o, d) { const n = Math.max(2, Math.min(5, 1 + (o.n | 0))); for (let i = 0; i < n; i++) N('zither', tone(i, 4), t + 0.05 + i * 0.045, 0.042, d, { dur: 0.25, max: 0.9 }); },
  /** a crown is brushed: o.id bamboo = a dry knock of two canes · snow = a load slides off · else its leaves, needles darker, and one quiet note in them */
  'touch.tree'(t, o, d) {
    if (o.id === 'bamboo') { const k = o.k | 0; N('block', degree(5 + [0, 2, 1, 3, 2, 4][k % 6], 4), t, 0.1, d, { vel: 0.8, max: 0.12 }); if (k & 1) N('block', degree(2 + k % 3, 4), t + 0.03, 0.05, d, { vel: 0.6, max: 0.1 }); return; }
    if (o.id === 'snow') { hiss(t, { f: 900, f2: 220, q: 0.5, type: 'lowpass', a: 0.05, d: 0.5, g: 0.08 }, d); hiss(t + 0.32, { f: 260, f2: 120, q: 0.6, type: 'lowpass', a: 0.01, d: 0.2, g: 0.1 }, d); return; }
    const dark = o.id === 'pine' || o.id === 'cedar'; hiss(t, { f: dark ? 1500 : 2700, f2: dark ? 700 : 1300, q: 0.5, a: 0.06, d: 0.42, g: 0.07 }, d);
    crackle(t, { n: 11, span: 0.5, d: 0.02, f: dark ? 1200 : 1900, f2: dark ? 2800 : 4600, g: 0.085 }, d); N('zither', degree(5 + (o.k | 0) * 2 % 5, 4), t + 0.03, 0.05, d, { dur: 0.2, max: 0.7 });
  },
  /** a flower under a low pass: one small high note of a phrase */
  'touch.flower'(t, o, d) { const m = o.m || degree(o.degree | 0, 5); N('zither', m, t, 0.075, d, { dur: 0.12, max: 0.5 }); N('glass', m, t + 0.004, 0.028, d, { max: 0.6 }); },
  /** through a gate: one clear strike of a small bell (o.degree climbs along a row of gates) */
  'touch.gate'(t, o, d) { const m = o.m || degree(5 + (o.degree | 0), 4); bellv(m, t, 0.06, d, true); N('chime', m, t, 0.05, d, { max: 1.6 }); },
  /** a low pass: o.id what lifts behind her */
  'touch.pass'(t, o, d) {
    const id = o.id; if (id === 'leaf') { crackle(t, { n: 13, span: 0.85, d: 0.026, f: 1500, f2: 3800, g: 0.08 }, d); hiss(t, { f: 1700, f2: 1100, q: 0.5, a: 0.2, d: 0.6, g: 0.04 }, d); }
    else if (id === 'water') hiss(t, { f: 1100, f2: 2600, q: 0.6, a: 0.16, d: 0.66, g: 0.04 }, d); else if (id === 'snow' || id === 'cloud') hiss(t, { f: id === 'snow' ? 1300 : 520, f2: id === 'snow' ? 700 : 380, q: 0.5, type: 'lowpass', a: 0.2, d: 0.66, g: 0.045 }, d);
    else hiss(t, { f: id === 'grass' ? 2600 : 3600, f2: id === 'grass' ? 1900 : 2600, q: 0.5, a: 0.2, d: 0.6, g: 0.032 }, d);
  },
  /** she comes down: o.id on what */
  'touch.land'(t, o, d) {
    const id = o.id; if (id === 'water') { hiss(t, { f: 2100, f2: 520, q: 0.6, a: 0.004, d: 0.42, g: 0.07 }, d); N('glass', tone(0, 5), t + 0.06, 0.02, d, { max: 0.6 }); return; }
    osc(id === 'wood' ? 120 : 82, t, { a: 0.003, d: 0.12, g: 0.09, bend: 0.6 }, d); if (id === 'leaf') crackle(t, { n: 8, span: 0.3, d: 0.022, f: 1500, f2: 3800, g: 0.05 }, d); else hiss(t, { f: id === 'snow' ? 700 : id === 'sand' ? 2600 : 1500, f2: id === 'snow' ? 320 : 900, q: 0.5, a: 0.004, d: 0.18, g: 0.05 }, d);
    if (id === 'wood' || id === 'stone') N('block', degree(0, 4), t, 0.05, d, { vel: 0.6, max: 0.1 });
  },
  /** a footfall: barely there */
  'touch.step'(t, o, d) {
    const id = o.id; if (id === 'leaf') crackle(t, { n: 3, span: 0.09, d: 0.018, f: 1500, f2: 3400, g: 0.055 }, d); else if (id === 'snow') hiss(t, { f: 1100, f2: 600, q: 0.5, type: 'lowpass', a: 0.008, d: 0.08, g: 0.075 }, d);
    else if (id === 'wood' || id === 'stone' || id === 'path') { hiss(t, { f: id === 'wood' ? 420 : 900, q: 0.8, a: 0.002, d: 0.035, g: 0.07 }, d); } else if (id === 'water') hiss(t, { f: 1600, f2: 900, q: 0.8, a: 0.01, d: 0.09, g: 0.03 }, d); else hiss(t, { f: id === 'sand' ? 3400 : 2500, q: 0.5, a: 0.006, d: 0.05, g: 0.034 }, d);
  },
  /** she sits: the skirt settles, two notes come down; she gets up: one goes up */
  'touch.sit'(t, o, d) { crackle(t, { n: 6, span: 0.4, d: 0.03, f: 900, f2: 2200, g: 0.035 }, d); N('zither', degree(4, 4), t + 0.12, 0.05, d, { dur: 0.3, max: 1 }); N('zither', degree(2, 4), t + 0.42, 0.055, d, { dur: 0.6, max: 1.5 }); },
  'touch.rise'(t, o, d) { hiss(t, { f: 700, f2: 1900, q: 0.6, a: 0.05, d: 0.2, g: 0.03 }, d); N('zither', degree(5, 4), t + 0.05, 0.05, d, { dur: 0.2, max: 0.7 }); },
  /** her hands fold something small: four creases, then three notes as it stands */
  'touch.fold'(t, o, d) { for (let i = 0; i < 4; i++) crackle(t + i * 0.2, { n: 4, span: 0.13, d: 0.02, f: 1400 + i * 300, f2: 3400 + i * 300, g: 0.05 }, d); for (let i = 0; i < 3; i++) N('chime', tone(i, 5), t + 0.86 + i * 0.12, 0.034, d, { max: 1.1 }); },
  /** what she left is still here: it stirs, and says so */
  'touch.left'(t, o, d) { crackle(t, { n: 3, span: 0.1, d: 0.018, f: 1800, f2: 4000, g: 0.035 }, d); N('chime', tone(1, 5), t + 0.04, 0.045, d, { max: 1 }); N('chime', tone(3, 5), t + 0.2, 0.038, d, { max: 1.2 }); },
  'touch.moved'(t, o, d) { hiss(t, { f: 800, f2: 2000, q: 0.7, a: 0.02, d: 0.12, g: 0.03 }, d); N('block', degree(7, 4), t + 0.16, 0.035, d, { vel: 0.5, max: 0.08 }); },
  /** while she sits: an insect in the grass by night (three dry pulses of a reed), a small bird by day */
  'touch.cricket'(t, o, d) { for (let i = 0; i < 3; i++) hiss(t + i * 0.062, { f: 4300 + 160 * ((o.k | 0) % 3), q: 14, a: 0.008, d: 0.034, g: 0.075 }, d); },
  'touch.bird'(t, o, d) { const m = 96 + [0, 3, 5, 7][(o.k | 0) % 4]; for (let i = 0; i < 2 + (o.k & 1); i++) osc(mtof(m - i * 2), t + i * 0.115, { a: 0.012, d: 0.055, g: 0.014, bend: 1.12 }, d); },
  /** an animal has come to her: two notes, low and near */
  friend(t, o, d) { N('flute', degree(5, 4), t, 0.034, d, { dur: 0.16, max: 0.5 }); N('flute', degree(7, 4), t + 0.17, 0.038, d, { dur: 0.42, max: 1 }); },
  /** [arts] a crease is pressed: the nail runs along it, and the sheet snaps over */
  'ui.fold'(t, o, d) { crackle(t, { n: 9, span: 0.2, d: 0.016, f: 1100, f2: 1950, g: 0.05, q: 0.5 }, d); hiss(t + 0.17, { f: 900, f2: 1900, q: 0.4, a: 0.004, d: 0.07, g: 0.04 }, d); N('block', degree(9, 4), t + 0.19, 0.04, d, { vel: 0.5, max: 0.08 }); N('zither', degree(8, 4), t + 0.2, 0.04, d, { dur: 0.2, max: 0.3 }); },
  'ui.no'(t, o, d) { N('block', degree(2, 3), t, 0.04, d, { vel: 0.35, max: 0.07 }); N('block', degree(1, 3), t + 0.08, 0.035, d, { vel: 0.3, max: 0.07 }); },
  'ui.toast'(t, o, d) { N('zither', degree(9, 4), t, 0.04, d, { dur: 0.1, damp: true, max: 0.17 }); },
  /** a seal stamped: a short wooden thud with a paper rustle (260 ms) */
  'ui.seal'(t, o, d) { N('handdrum', degree(0, 2) + 12, t, 0.09, d, { dur: 0.06, vel: 0.6, max: 0.22 }); N('block', degree(0, 4), t + 0.004, 0.025, d, { vel: 0.4, max: 0.07 }); hiss(t + 0.03, { f: 3800, q: 0.5, a: 0.01, d: 0.16, g: 0.012 }, d); },
};
/** [arts] whose fold it is: v instrument · n chord notes · o octave · s step s · d length · m longest · g level */
const FOLDV = {
  bell: { v: 'chime', n: [0, 2], o: 5, s: 0.07, d: 0.4, m: 1.2, g: 0.06 }, lamp: { v: 'zither', n: [0, 1, 2], o: 4, s: 0.07, d: 0.3, m: 0.9, g: 0.09 }, wheel: { v: 'reed', n: [0, 2], o: 4, s: 0.12, d: 0.3, m: 0.8, g: 0.07 },
  leopard: { v: 'reed', n: [0, 0, 1], o: 3, s: 0.12, d: 0.14, m: 0.5, g: 0.09 }, letter: { v: 'zither', n: [2, 1, 0], o: 5, s: 0.06, d: 0.2, m: 0.7, g: 0.07 }, magpie: { v: 'flute', n: [2, 3, 2, 3], o: 5, s: 0.06, d: 0.08, m: 0.3, g: 0.055 },
  double: { v: 'zither', n: [0, 2, 0], o: 4, s: 0.05, d: 0.1, m: 0.4, g: 0.08 }, pebble: { v: 'flute', n: [3, 2], o: 5, s: 0.09, d: 0.14, m: 0.5, g: 0.06 }, snow: { v: 'glass', n: [0, 1, 2], o: 5, s: 0.08, d: 0.5, m: 1.3, g: 0.06 },
  arrow: { v: 'zither', n: [0], o: 3, s: 0.1, d: 0.6, m: 1.2, g: 0.12 }, moon: { v: 'glass', n: [0, 2, 1], o: 4, s: 0.13, d: 0.8, m: 1.6, g: 0.06 },
};
const REGION_INST = { home: 'flute', pillars: 'reed', ridge: 'voice', maple: 'zither', wisteria: 'zither', terraces: 'zither', lanterns: 'zither', mirror: 'glass', frost: 'glass', vista: 'horn', moon: 'flute' };
const PRIO = { 'lesson.call': 1, 'score.rank': 1, /* [score] */ hit: 1, 'bell.first': 1, 'bell.again': 1, cadence: 1, 'harmony.start': 1, 'strike.miao': 1, 'strike.zhun': 1, loop: 1, skim: 1, lesson: 1, res: 1, 'ui.confirm': 1, click: 1, bomb: 1,
  payoff: 1, sun: 1, finale: 1, 'ring.break': 1, 'body.break': 1, encore: 1, 'enc.note': 1, 'encore.full': 1, 'encore.end': 1, discover: 1, weave: 1, 'weave.open': 1, peal: 1, 'arrive.moon': 1, 'ui.seal': 1, 'ui.pick': 1, 'page.cover': 1, 'page.open': 1, 'page.stand': 1 };
const COSTF = { cancel: (o) => { const n = Math.max(1, o.n || 1); return 2 * Math.min(n, 7) + (n >= 4 ? 2 : 0) + (n >= 10 ? 4 : 0); } }; // [feel] 7b nodes of a sound that grows with n
const COST = { 'path.beat': 3, /* [score] */ 'touch.cricket': 9, 'touch.bird': 6, 'touch.lamp': 4, 'touch.flower': 4, 'touch.stone': 4, 'touch.ice': 2, 'touch.pass': 5, 'touch.land': 6, 'touch.step': 3, 'touch.clap': 7, 'touch.tree': 7, 'touch.left': 7, 'touch.moved': 5, friend: 4, /* [touch] */ 'strike.tap': 5, 'streak.break': 4, pass: 3, 'wind.down': 3, 'focus.off': 3, shot: 2, graze: 4, echo: 2, 'strike.san': 5, 'ui.move': 2, warn: 2, click: 2, glance: 4, bump: 2, clone: 2, onbeat: 2, plough: 3, shatter: 2, 'enc.san': 2, 'enc.note': 4, 'ui.page': 6, 'ui.open': 5, 'ui.close': 5, 'ui.toast': 2, 'ui.pick': 4, 'ui.confirm': 4, 'ui.seal': 7,
  'link.break': 4, 'tiye.seal': 3, 'tiye.line': 3, 'duet.dull': 2, fake: 2, 'huxian.swap': 4, 'skim.body': 5, train: 2, 'train.close': 4, crystal: 5, answer: 4, gust: 5, 'fog.heavy': 4, 'course.lost': 4, barrier: 2, 'wind.up': 3, 'fold.peck': 4, 'fold.take': 5, 'art.small': 4, blade: 4, shield: 7, 'fold.cast': 11, 'fold.land': 10, 'fold.new': 9, lane: 5, note: 7, peal: 8, 'page.cover': 9, 'page.open': 6, 'page.stand': 12 };
/** sound meta for the ear and the tests: len = it is over by then (s) · kind 'ui' | 'fx' · pitched (one clear note to check against the key) */
const DUCK = { payoff: 1, sun: 1, 'body.break': 1, 'ring.break': 1, 'fog.open': 1, 'train.close': 1, fake: 1, 'encore.full': 1 };
const META = {
  'path.beat': { len: 0.3, opts: { k: 1 } }, // [score]
  'touch.lamp': { len: 0.8, pitched: true, opts: { degree: 5 } }, 'touch.stone': { len: 1.1 }, 'touch.ice': { len: 1.1 }, 'touch.street': { len: 2.6, opts: { n: 20 } }, 'touch.clap': { len: 1.2, opts: { k: 2 } }, 'touch.glow': { len: 1.6, opts: { n: 6 } }, 'touch.tree': { len: 1, opts: { id: 'maple' } }, // [touch]
  'touch.cricket': { len: 0.4, opts: { k: 1 } }, 'touch.bird': { len: 0.6, opts: { k: 1 } }, 'touch.gate': { len: 3 }, 'touch.flower': { len: 0.9, pitched: true, opts: { degree: 4 } }, 'touch.pass': { len: 1.1, opts: { id: 'leaf' } }, 'touch.land': { len: 0.6, opts: { id: 'leaf' } }, 'touch.step': { len: 0.2, opts: { id: 'snow' } }, 'touch.sit': { len: 2.4 }, 'touch.rise': { len: 1 }, 'touch.fold': { len: 2.6 }, 'touch.left': { len: 1.7 }, 'touch.moved': { len: 0.4 }, friend: { len: 1.6 }, // [touch]
  'ui.move': { kind: 'ui', len: 0.18 }, 'ui.confirm': { kind: 'ui', len: 0.18 }, 'ui.pick': { kind: 'ui', len: 0.18 }, 'ui.open': { kind: 'ui', len: 0.18 }, 'ui.close': { kind: 'ui', len: 0.18 },
  'ui.page': { kind: 'ui', len: 0.18 }, 'ui.toast': { kind: 'ui', len: 0.18, pitched: true }, 'ui.seal': { kind: 'ui', len: 0.26 }, 'page.cover': { kind: 'fx', len: 0.7 }, 'page.open': { kind: 'fx', len: 0.7 }, 'page.stand': { kind: 'fx', len: 2.6 }, 'ui.fold': { kind: 'fx', len: 0.6 }, 'fold.cast': { len: 2, opts: { id: 'lamp' } }, 'fold.peck': { len: 0.3 }, 'fold.take': { len: 1 }, 'fold.land': { len: 1.6, opts: { id: 'snow' } }, shield: { len: 1.2 }, 'art.small': { len: 0.7 }, blade: { len: 0.6 }, 'fold.new': { len: 2.4 }, 'ui.no': { kind: 'ui', len: 0.18 }, click: { kind: 'fx', len: 0.2 },
  peal: { len: 9.5 }, lesson: { len: 3.4 }, cadence: { len: 3.4 }, 'bell.first': { len: 3 }, 'bell.again': { len: 3 }, 'harmony.start': { len: 3 }, afterglow: { len: 3 }, finale: { len: 3.4 }, 'arrive.moon': { len: 3.4 },
  'kun.ride': { len: 3.4 }, 'gust.lull': { len: 2.4 }, 'jingwei.rest': { len: 2.4 }, 'fog.heavy': { len: 2 }, 'weave.open': { len: 2.4 }, discover: { len: 2.4 }, sun: { len: 2 },
  'strike.tap': { len: 0.05 }, 'streak.break': { len: 1.3 }, pass: { len: 0.5 }, 'wind.down': { len: 0.6 }, 'focus.off': { len: 0.3 },
  cancel: { opts: { n: 12, dur: 0.15 } },
  'strike.zhun': { pitched: true }, glance: { pitched: true }, train: { pitched: true }, 'enc.note': { pitched: true }, 'encore.end': { pitched: true } };

/** Play one sound now (or at opts.at). opts = {degree?, gain?, pan?, onBeat?, n?, at? (ctx time), keeper?, how?, k?, …}. false when skipped. */
function sfx(name, opts) {
  if (!ctx || ctx.state !== 'running' || !SFX[name]) return false;
  const o = opts || EMPTY;
  const prio = PRIO[name] || (name === 'cancel' && (o.n || 1) >= 4) ? 1 : 0; curPrio = prio; // [feel] 7b a big cancel may steal small voices
  if (!room(COSTF[name] ? COSTF[name](o) : COST[name] || 8, prio)) return false;
  const t = o.at || ctx.currentTime + 0.005, until = t + ((META[name] && META[name].len) || 2.5);
  let d = panOut(o.pan, until);
  if (o.gain !== undefined && o.gain !== 1) { const g = ctx.createGain(); g.gain.value = o.gain; g.connect(d); d = g; hold(1, until); }
  SFX[name](t, o, d);
  if (alive > MAX_NODES) steal(0); // [feel] 7b a sound fuller than its estimate: the oldest small voices make way
  if (DUCK[name]) A.duck(0.15, 0.71); // a loud effect over the lead: the music steps back 3 dB for 150 ms
  return true;
}

// ------------------------------------------------------------------ sim events → sounds
/** Events with no sound of their own, and why (tests/sfx.test.cjs checks every event the sim can emit is here or routed). */
const SILENT = {
  beat: 'the music is the beat', bar: 'the music is the bar', 'res': 'handled: resonance stems (a riser only when it rises)', start: 'the duel piece starts: music', 'track.start': 'music', 'track.end': 'music ends by itself',
  song: 'the movement change is in the score', 'song.end': 'handled: cadence', burst: 'her clapper is the music\'s own beat — doubling it would mask the lead', peak: 'the score\'s peak section announces itself',
  hint: 'a line of text (ui.toast if the ui wants one)', mash: 'combo reset: the missing strike sound is the answer', 'beat.snap': 'clock correction, inaudible by design', retreat: 'the music fades (director)',
  'lane.exit': 'the wind bed says it', 'gate.wait': 'the keeper talks (text)', talk: 'a line of text', draft: 'the wind bed rises with the lift',
  flush: 'creatures startled: their wings are drawn, the wind bed covers it', 'onbeat:dash': 'handled: dash has its on-beat fifth', echo: 'handled', 'lit': 'handled', bridge: 'handled: cue', moonstair: 'handled: cue', arrive: 'handled',
  region: 'handled: discover:region carries the sound; region: sets the tune\'s colour', skim: 'handled', win: 'handled', 'harmony.end': 'handled',
  crystal: 'handled: windUpdate hears st.made (one glass tone per crystal)', 'duet.answer': 'her answer sounds as payoff:change', phase: 'the moon is drawn; the score turns with it', // [duels] 7a
  lull: 'the music\'s own break is the sound: she waits with it', // [play 7b]
  'lesson.answer': 'the strike itself sounds; a missed one is silence', 'chain.lost': 'the broken streak sighs already (streak.break, WB.feel)', asks: 'the seal on the result card sounds it (ui.seal)', // [score]
  art: 'the page sounds it (ui.fold)', 'art.smooth': 'the page sounds it (ui.page)', 'fold.wear': 'the page or the key sounds it (ui.fold)', 'fold.end': 'it folds up again: the crackle of its opening was the sound', 'fold.loose': 'what hung in the air falls on: seen, not heard', // [arts]
  // [quest] the journey: what the slips, the sheet and the keys sound themselves, or what has just rung
  quest: 'handled: go, talk and the fair are stamped; a bell or a cadence has just sounded for the others', 'quest.next': 'the tag turns over: a line of text', 'quest.station': 'her cadence or the last bell has just sounded',
  'quest.act': 'the sheet sounds it (ui.open)', 'quest.act.end': 'the sheet sounds it (ui.open)', 'quest.scene': 'the slip sounds it (ui.open)', 'quest.line': 'the slip sounds it when she turns it (ui.page); by itself it turns in silence', 'quest.scene.end': 'the slip folds away',
  'quest.pin': 'the map and the page sound it (ui.seal)', 'errand.new': 'a folded letter over somebody\'s head, a line of text', flower: 'the bell that brought it is ringing', 'paper.new': 'the delivery\'s phrase or the result card carries it', 'paper.wear': 'the page sounds it (ui.fold)',
  'thread.on': 'the key sounds it (ui.pick); when it comes by itself it comes quietly', 'thread.off': 'it goes as quietly as it came',
  side: 'the skim it belongs to is loud enough', 'world.end': 'drawn', 'scout.end': 'the bell, the note or the course it led to answers for itself',
};
/** ev → [sound, opts] (no side effects) — null when silent. */
const RO = {};
function route(ev, sim) {
  const s = String(ev), i = s.indexOf(':'), id = i < 0 ? s : s.slice(0, i), arg = i < 0 ? '' : s.slice(i + 1);
  const D = sim && sim.duel, keeper = (D && D.id) || 'xianyue';
  for (const k in RO) delete RO[k];
  RO.keeper = keeper;
  switch (id) {
    case 'strike': if (arg === 'miao') { RO.n = ringN++; return ['strike.miao', RO]; } return [arg === 'zhun' ? 'strike.zhun' : 'strike.san', RO];
    case 'shot': return ['shot', RO];
    case 'cancel': case 'shatter': { RO.n = +arg || 1; return [id, RO]; }
    case 'echo': return ['echo', RO];
    case 'graze': return ['graze', RO];
    case 'dash': return ['dash', RO];
    case 'skim': return ['skim', RO];
    case 'bell': return ['bell.first', RO];
    case 'bell.ring': return ['bell.again', RO];
    case 'loop': return ['loop', RO];
    case 'bind': return ['bind', RO];
    case 'hit': return ['hit', RO];
    case 'harmony': return ['harmony.start', RO];
    case 'harmony.end': return ['harmony.end', RO];
    case 'song.end': case 'win': return ['cadence', RO];
    case 'lit': { const m = /\.(\d+)$/.exec(arg); if (m) { RO.degree = +m[1]; return ['lamp', RO]; } return null; }
    case 'row': case 'patch': return ['loop', RO];
    case 'deliver': case 'wisp': return ['wisp', RO];
    case 'ring': { const m = /:(\d+)$/.exec(arg), run = sim && sim.courseRun; RO.degree = m ? +m[1] : 0; RO.on = run ? run.on || run.i === 1 : true; return ['ring', RO]; } // [score] a ring passed on its beat rings full, off it only the string
    case 'course': case 'lesson': return ['lesson', RO];
    // [score]
    case 'lesson.call': RO.k = +arg || 0; return ['lesson.call', RO]; case 'lesson.done': return ['lesson', RO];
    case 'score.rank': RO.k = { neng: 1, jing: 2, shen: 3, yi: 4 }[arg] || 0; return RO.k ? ['score.rank', RO] : null;
    case 'score.best': return ['score.best', RO];
    case 'course.beat': RO.k = +arg || 0; return ['path.beat', RO]; // [score]
    case 'course.rank': RO.k = { neng: 1, jing: 2, shen: 3, yi: 4 }[arg.slice(arg.lastIndexOf(':') + 1)] || 0; return RO.k ? ['score.rank', RO] : null; // a wind path has a rank too
    case 'asks.done': return ['fold.new', RO];
    case 'quest': RO.gain = 0.8; return /\.(go|rise|talk|climb|tree)$/.test(arg) ? ['ui.seal', RO] : null; // [quest] a step done that made no sound of its own
    case 'errand.take': return ['fold.take', RO]; case 'errand.done': return ['lesson', RO]; case 'errand.found': return ['note', RO]; // [quest]
    case 'errand.warn': RO.gain = 0.55; return ['warn', RO]; case 'errand.lost': return ['course.lost', RO]; case 'errand.nolane': return ['wind.down', RO]; // [quest]
    case 'course.lost': return ['course.lost', RO];
    case 'bomb': return ['bomb', RO];
    case 'warn': return ['warn', RO];
    case 'fall': return ['fall', RO];
    case 'note': return ['note', RO];
    case 'glance': return ['glance', RO];
    case 'ring.break': case 'body.break': case 'link.break': RO.how = arg; return [id, RO];
    case 'skim.body': RO.i = +arg || 0; return ['skim.body', RO];
    case 'bump': return ['bump', RO];
    case 'fake': RO.n = +arg || 1; return ['fake', RO];
    case 'clone': return ['clone', RO];
    case 'onbeat': if (arg === 'dash') return null; RO.k = ringN++; return ['onbeat', RO];
    case 'afterglow': return ['afterglow', RO];
    case 'payoff': {
      const j = arg.indexOf(':'), kp = j < 0 ? arg : arg.slice(0, j), n = j < 0 ? 1 : +arg.slice(j + 1) || 0; RO.keeper = kp; RO.n = n;
      if (kp === 'houyi') return ['sun', RO];
      if (kp === 'change') return ['answer', RO];
      if (kp === 'qingnu') { RO.n = n; return ['payoff', RO]; }
      return ['payoff', RO];
    }
    case 'gust': RO.n = +arg || 0; return ['gust', RO];
    case 'gust.lull': return ['gust.lull', RO];
    case 'gust.up': case 'huxian.found': RO.n = 6; RO.keeper = keeper; return ['payoff', RO]; // [play] 8 the upper wind is hers / the true fox is known: the keeper's own payoff, small
    case 'fog.open': RO.how = arg; return ['fog.open', RO];
    case 'fog.heavy': return ['fog.heavy', RO];
    case 'train': RO.n = +arg || 0; return ['train', RO];
    case 'train.close': return ['train.close', RO];
    case 'seal': return ['tiye.seal', RO]; // [duels] 7a (题叶人 only)
    case 'line': RO.k = +arg || 0; return ['tiye.line', RO]; // [duels] 7a line:<k>
    case 'line.answer': RO.k = 3; return ['tiye.line', RO]; // [duels] 7a
    case 'duet.dull': return ['duet.dull', RO]; // [duels] 7a
    case 'zhinu.leap': return ['zhinu.leap', RO];
    case 'huxian.swap': return ['huxian.swap', RO];
    case 'huxian.laugh': return ['huxian.laugh', RO];
    case 'jingwei.rest': return ['jingwei.rest', RO];
    case 'jingwei.fly': return ['jingwei.fly', RO];
    case 'finale': return ['finale', RO];
    case 'encore': RO.song = D ? D.song : 0; return ['encore', RO];
    case 'notes': RO.song = D ? Math.max(0, D.song - 1) : 0; RO.k = D && D.enc ? D.enc.got - (D.notes || 0) : 0; RO.miao = false; return ['enc.note', RO]; // [play] 8 还谱: the notes gathered in 循音 go home on her strikes
    case 'enc': { RO.song = D ? D.song : 0; RO.k = D && D.enc ? D.enc.deg : 0; if (arg === 'san') return ['enc.san', RO]; RO.miao = arg === 'miao'; return ['enc.note', RO]; }
    case 'encore.full': return ['encore.full', RO];
    case 'encore.end': RO.n = +arg || 0; return ['encore.end', RO];
    case 'discover': {
      const j = arg.indexOf(':'); RO.kind = j < 0 ? arg : arg.slice(0, j);
      const p = sim && sim.p, r = p && WB.world && WB.world.regionAt ? WB.world.regionAt(p.pos.x, p.pos.z) : null; RO.region = r ? r.id : 'home';
      return ['discover', RO];
    }
    case 'weave': { const ids = arg.split(':'), W = WB.world, bi = (x) => { const L = W && W.bells; if (!L) return 0; for (let q = 0; q < L.length; q++) if (L[q].id === x) return q % 5 + (q % 3 === 0 ? 5 : 0); return 0; }; RO.a = bi(ids[0]); RO.b = bi(ids[1]); if (RO.a === RO.b) RO.b = RO.a + 4; return ['weave', RO]; }
    case 'weave.open': return ['weave.open', RO];
    case 'kun.ride': return ['kun.ride', RO];
    case 'arrive': return arg === 'moon' ? ['arrive.moon', RO] : null;
    case 'wind.up': return ['wind.up', RO];
    case 'wind.down': return ['wind.down', RO]; // [feel] 7b
    case 'lane.enter': return ['lane', RO];
    case 'plough': return ['plough', RO];
    case 'barrier': return ['barrier', RO];
    // [arts] the book of folds
    case 'fold': if (arg === 'bell') return ['bomb', RO]; RO.id = arg; return ['fold.cast', RO];
    case 'world': RO.id = arg; RO.gain = 0.7; return ['fold.cast', RO];
    case 'fold.peck': RO.k = +arg || 0; return ['fold.peck', RO];
    case 'fold.take': RO.k = ringN++; return ['fold.take', RO];
    case 'fold.land': RO.id = arg; return ['fold.land', RO];
    case 'fold.back': RO.id = 'double'; RO.gain = 0.7; return ['fold.cast', RO];
    case 'shield': RO.id = arg; return ['shield', RO];
    case 'blade': return ['blade', RO];
    case 'again': case 'tread': case 'hum': case 'breath': case 'guard': case 'chain': if (id === 'chain' && arg) { RO.k = arg === '25' ? 1 : arg === '50' ? 2 : arg === '100' ? 3 : 4; return ['chain', RO]; } /* [score] chain:<n> · [arts] chain */ RO.k = { again: 9, tread: 7, hum: 11, breath: 5, guard: 4, chain: 8 }[id]; return ['art.small', RO];
    case 'fold.new': return ['fold.new', RO];
    case 'fold.up': return ['ui.seal', RO];
    // [touch] what she brushes, strikes, treads on, sits by, leaves
    case 'touch.flower': case 'touch.lamp': case 'touch.stone': case 'touch.ice': case 'touch.gate': RO.degree = +arg || 0; return [id, RO];
    case 'touch.street': case 'touch.glow': RO.n = +arg || 1; return [id, RO];
    case 'touch.clap': RO.k = +arg || 0; return ['touch.clap', RO];
    case 'touch.tree': RO.id = arg; RO.k = treeN++; return [id, RO];
    case 'touch.pass': case 'touch.land': case 'touch.step': case 'touch.fold': case 'touch.left': case 'touch.moved': RO.id = arg; return [id, RO];
    case 'touch.sit': case 'touch.rise': return [id, RO];
    case 'friend': return ['friend', RO]; case 'seat': return ['touch.left', RO];
    default: return null;
  }
}
const GRID = { 'touch.flower': 1, 'touch.lamp': 1, 'touch.stone': 1, 'touch.ice': 1, 'touch.gate': 1 }; // [touch]
const PLAYER = { 'touch.tree': 1, 'touch.glow': 1, 'touch.street': 1, /* [touch] */ payoff: 1, sun: 1, answer: 1, 'ring.break': 1, 'body.break': 1, 'link.break': 1, 'fog.open': 1, 'train.close': 0, fake: 1, crystal: 1, glance: 1, 'skim.body': 1 };
function onEvent(ev, sim) {
  if (!ctx) return;
  const s = String(ev);
  // side effects first
  if (s.startsWith('res:')) { const L = +s.slice(4) || 0; if (sim && sim.phase === 'fight') A.resonance(L); if (L > 0) sfx('res'); return; }
  if (s === 'harmony') A.resonance(4);
  if (s === 'bridge:magpie' && A.cue) { A.cue('magpie'); return; }
  if (s === 'moonstair' && A.cue) { A.cue('moonstair'); return; }
  const r = route(s, sim); if (!r) return;
  const name = r[0], o = r[1], now = ctx.currentTime + 0.005;
  if (name === 'dash') { const b = beatPos(); o.onBeat = !!b && Math.abs(b.err) <= 0.11; }
  if (name === 'cancel') { o.k = countBeat(now, 'cancel'); if (o.k >= 6) return; }
  if (name === 'shatter') { o.k = countBeat(now, 'cancel'); if (o.k >= 6) return; }
  if (name === 'plough') { if (countBeat(now, 'plough') >= 2) return; }
  if (name === 'onbeat' || name === 'clone' || name === 'bump' || name === 'glance') { if (countBeat(now, 'small') >= 3) return; }
  if (PLAYER[name]) o.at = q16(now);
  if (GRID[name] || (name === 'touch.tree' && o.id === 'bamboo')) { // [touch] on the grid of the music, one note a place; on a beat a tone of the chord
    const g = slot(now); if (!g.at) return; o.at = g.at; if (GRID[name]) { o.up = g.on; if (g.on) o.m = chordNear(name === 'touch.ice' ? 5 + o.degree % 8 : name === 'touch.gate' ? 5 + o.degree : o.degree, name === 'touch.flower' ? 5 : 4); }
  }
  if (name === 'strike.miao' || name === 'strike.zhun' || name === 'strike.san') { // [feel] 7b the hand hears itself at once; the note waits for the grid
    sfx('strike.tap', EMPTY);
    const c = sim && sim.p ? sim.p.combo || 0 : 0; o.layer = c >= 32 ? 4 : c >= 16 ? 3 : c >= 8 ? 2 : c >= 3 ? 1 : 0;
    if (name === 'strike.zhun') { const e = sim && sim.judge ? sim.judge.err || 0 : 0; o.grace = e < -0.02 ? -1 : e > 0.02 ? 1 : 0; o.at = now; }
    else if (name === 'strike.miao') o.at = q16(now);
  }
  if (name === 'cancel') { const KW = WB.feel && WB.feel.K && WB.feel.K.wave, miao = sim && sim.judge && sim.judge.kind === 'miao'; o.dur = KW ? Math.min(KW.cap, (miao ? KW.miao : KW.zhun) / KW.v) : 0.15; } // [feel] 7b ride the wave (same numbers as WB.feel.wave)
  if (name === 'lesson.call' && sim && sim.duel && sim.duel.lesson) { const dt = sim.duel.lesson.tn - A.time(); o.at = dt > 0 && dt <= 0.25 ? now + dt : now; } // [score] exactly on the beat: it is what she teaches
  if (name === 'enc.note' && sim && sim.duel && sim.duel.enc && sim.duel.enc.nt) { // the gathered note sounds at its written time when that is just ahead
    const E = sim.duel.enc, tn = E.nt[E.deg], dt = tn - A.time(); o.at = dt > 0 && dt <= 0.25 ? now + dt : q16(now);
  }
  o.pan = panOf(sim, name);
  sfx(name, o);
}
/** where it happens: a duel's sounds come from the keeper's side (≤ ±0.6), the rest from the middle */
const DUELISH = { payoff: 1, sun: 1, answer: 1, 'ring.break': 1, 'body.break': 1, fake: 1, clone: 1, 'huxian.laugh': 1, 'huxian.swap': 1, 'zhinu.leap': 1, 'fog.heavy': 1, 'jingwei.fly': 1, 'jingwei.rest': 1, encore: 1, 'enc.note': 1, gust: 1 };
function panOf(sim, name) {
  if (!DUELISH[name] || !sim || !sim.boss || !sim.p) return 0;
  const p = sim.p, b = sim.boss.pos, dx = b.x - p.pos.x, dz = b.z - p.pos.z, l = Math.hypot(dx, dz); if (l < 1) return 0;
  return Math.max(-0.6, Math.min(0.6, (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / l * 0.6));
}

/** Per frame: wind layers follow p.speed and p.wind; `on` false fades them out (menus, pause). Also the swell under 鲲,
    青女's frost (a thin high sheet over the wind) and a crystal setting (watched from her state, no event). */
/** [touch] She sits: the piece steps back 4 dB, the air comes forward (windUpdate), now and then a cricket or a bird. */
const RESTS = { at: 0, n: 0 };
function resting(sim, t, k) {
  const calm = k > 0.5; if (calm !== !!wind.calm) { wind.calm = calm; const a = A.bus && A.bus().amb && A.bus().amb.gain; if (a) { a.cancelScheduledValues(t); a.setValueAtTime(a.value, t); a.setTargetAtTime(calm ? 0.63 : 1, t, calm ? 1.1 : 0.5); } RESTS.at = t + 1.6; }
  if (!calm || t < RESTS.at || t > RESTS.at + 30) { if (calm && t > RESTS.at) RESTS.at = t + 1; return; }
  const F = sim.touch.floor.kind, green = F === 'grass' || F === 'leaf' || F === 'path' || F === 'stone', night = sim.time < 0.2 || sim.time > 0.8, r = Math.abs(Math.sin(++RESTS.n * 12.9898)) % 1; RESTS.at = t + (night ? 0.9 + 1.5 * r : 2.2 + 3.4 * r);
  if (green) sfx(night ? 'touch.cricket' : 'touch.bird', { k: RESTS.n, pan: Math.sin(RESTS.n * 2.4) * 0.7 });
}
function windUpdate(sim, on) {
  if (A.voicesOf) A.voicesOf(sim); // [score] every keeper won over leaves her line in the world's tune
  if (!ctx || !wind.src) return;
  const p = sim && sim.p, t = ctx.currentTime;
  let sp = 0, w = 0;
  if (on && p) { sp = typeof p.speed === 'number' ? p.speed : Math.hypot(p.vel.x, p.vel.y, p.vel.z); w = +p.wind || 0; }
  const stop = sp < wind.sp - 12; // [feel] 7b a sudden stop is heard at once (not at the next 80 ms tick)
  if (t - wind.at < 0.08 && on === wind.on && !stop) return; // ≈ 12 updates a second are plenty for a wind bed
  wind.at = t; wind.on = on; wind.sp = sp;
  const D = sim && sim.duel, st = D && D.st, frost = D && D.id === 'qingnu' && st ? Math.min(8, +st.frost || 0) : 0;
  const k = Math.max(0, Math.min(1, (sp - 6) / 60)), sheet = Math.max(0, frost - 2) / 6;
  // [feel] 7b no step with speed (τ follows the direction: up 0.12 s, down 0.05 s → silent within 150 ms of stopping);
  // focus drops the wind a fifth (×2/3); ground effect adds a 13 Hz flutter to the low band
  const lo = on ? 0.05 * k + 0.035 * w + 0.004 * Math.min(1, sp / 3) : 0, tau = lo < wind.glo.gain.value ? 0.05 : 0.12;
  const foc = !!(on && WB.input && WB.input.focusHeld && WB.input.focusHeld()), fifth = foc ? 2 / 3 : 1, low = on && p ? +p.low || 0 : 0;
  const rs = on && sim.touch ? sim.touch.rest.k : 0, air = rs * (0.72 + 0.28 * Math.sin((sim ? sim.clock : 0) * 0.6)); if (rs > 0 || wind.calm) resting(sim, t, rs); // [touch]
  wind.glo.gain.setTargetAtTime(lo + 0.016 * air, t, tau);
  wind.ghi.gain.setTargetAtTime(on ? 0.028 * k * k + 0.03 * w * Math.min(1, sp / 12) + 0.03 * sheet + 0.0065 * air : 0, t, tau);
  if (wind.lg) wind.lg.gain.setTargetAtTime(on ? 0.035 * low * k : 0, t, 0.1);
  wind.lo.frequency.setTargetAtTime((220 + sp * 7) * fifth, t, 0.12);
  wind.hi.frequency.setTargetAtTime(sheet > 0 ? 6500 + 1500 * sheet : (1300 + sp * 28 + w * 900) * fifth, t, 0.12);
  wind.hi.Q.setTargetAtTime(sheet > 0 ? 6 : 1.4, t, 0.3);
  const L = sim && sim.life, riding = !!(on && L && L.riding);
  if (riding !== !!wind.swellOn) { wind.swellOn = riding ? 1 : 0; wind.sg.gain.setTargetAtTime(riding ? 0.07 : 0, t, riding ? 1.2 : 0.8); }
  if (D && D.id === 'qingnu' && st) { // a crystal set
    if (watch.duel !== D) { watch.duel = D; watch.made = st.made | 0; }
    else if ((st.made | 0) > watch.made) { watch.made = st.made | 0; sfx('crystal', { keeper: 'qingnu', n: watch.made, pan: 0 }); }
  } else watch.duel = null;
}

Object.assign(A, { sfx, onEvent, route, wind: windUpdate, pitch: { degree, tone, chord, key, mtof }, voices: (set) => { if (set) return A.homeVoices(set); if (ctx) drain(); return alive; }, /* [score] voices(set of keeper ids) = their lines in the world's tune · voices() = small voices sounding now */
  SFX_NAMES: Object.keys(SFX), SFX_META: META, SILENT, FAM });
})(typeof globalThis !== 'undefined' ? globalThis : this);
