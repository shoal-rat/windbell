/* WB.score — the score language · WB.music — the built-in pieces · WB.chart.fromScore (docs/api/music.md).
   Pure, deterministic, DOM-free. Owner: compose.

   piece = { id, title, kind: 'duel'|'ambient'|'practice', keeper?, loop?: bool, gain (dB), tail (s), seed?,
     key: {tonic 0..11, mode: 'gong'|'shang'|'jue'|'zhi'|'yu'}  (pentatonic mode; the heptatonic parent gives chords)
     humanise: {ms, vel}, swing (0..0.3 of a sixteenth, odd sixteenths late),
     tracks: {name: {inst, stem, base (midi of degree 1 / lowest note of a chord window), scale: 'penta'|'hepta'|'chord'|'kit',
                     vel, pan, gate, poly, damp, ring, att, rel, hum (humanise ×)}},
     pats: {name: 'N: tokens'}   N = steps per 4/4 bar (16 default; 8 = eighths, 4 = quarters, 12 = eighth triplets…)
     movements: [{name, bpm, meter: 4, swing?, sections: [{name, bars, level 0..1, kind, chords: '1 6 4/5 …' (one token per bar,
                 '/' splits a bar), play: {track: ref | [ref…]}, last?: {track: ref} (replaces the end of the section), bpm? (ramp)}]}] }
   tokens:  . rest · - tie · melodic: [>|_]note[+note…]  note = [#|b]degree[' or , …][~ slide][* grace]  (> accent, _ soft)
            chord tracks: digits = chord tones (1 root 2 third 3 fifth 4 seventh/octave…), c = the whole chord, close-voiced
            kit: k low drum · h hand drum · t hand drum high · g ghost · b 梆子 high · p 梆子 low · s shaker — UPPER = accent, '+' joins
   ref:     'name' + suffixes: @n (scale steps) · ^ / v (octave) · ~ (varied, seeded per bar) · *0.8 (velocity) · null = a bar of rest */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const S = WB.synth;
const PENTA = { gong: [0, 2, 4, 7, 9], shang: [0, 2, 5, 7, 10], jue: [0, 3, 5, 8, 10], zhi: [0, 2, 5, 7, 9], yu: [0, 3, 5, 7, 10] };
const HEPTA = { gong: [0, 2, 4, 5, 7, 9, 11], shang: [0, 2, 3, 5, 7, 9, 10], jue: [0, 1, 3, 5, 7, 8, 10], zhi: [0, 2, 4, 5, 7, 9, 10], yu: [0, 2, 3, 5, 7, 8, 10] };
const MINOR = { gong: false, shang: true, jue: true, zhi: false, yu: true };
const KIT = { k: ['lowdrum', 38, 0.8], h: ['handdrum', 57, 0.75], t: ['handdrum', 64, 0.6], g: ['handdrum', 59, 0.3], b: ['block', 81, 0.7], p: ['block', 74, 0.65], s: ['shaker', 0, 0.55] };
const BAND = { sub: 0, lowdrum: 0, handdrum: 1, block: 1, pad: 1, bowed: 1, shaker: 2, chime: 2, bell: 2 };
KIT.f = ['framedrum', 33, 0.85]; Object.assign(BAND, { framedrum: 0, voice: 1, reed: 1 }); // [composeA] f = big frame drum (synth additions)
KIT.w = ['framedrum', 29, 0.95]; KIT.x = ['framedrum', 41, 0.75]; Object.assign(BAND, { horn: 1, sea: 0, glass: 2 }); // [composeB] w / x = war drums (low / high)

function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function hash(str) { return WB.chart.seedOf(str); }

/** 'N: a b - c' → {spb (steps per beat), n (steps), ev: [{step, len, notes: [{deg, oct, acc, orn, grace, kit, acc2}], acc}]} */
const parsed = new Map();
function parse(src) {
  let p = parsed.get(src); if (p) return p;
  let body = src, per = 16; const m = /^\s*(\d+)\s*:/.exec(src); if (m) { per = +m[1]; body = src.slice(m[0].length); }
  const toks = body.replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean), ev = [];
  toks.forEach((tk, i) => {
    if (tk === '.') return;
    if (tk === '-') { if (ev.length && ev[ev.length - 1].step + ev[ev.length - 1].len === i) ev[ev.length - 1].len++; return; }
    let acc = 1; if (tk[0] === '>') { acc = 1.3; tk = tk.slice(1); } else if (tk[0] === '_') { acc = 0.6; tk = tk.slice(1); }
    const notes = tk.split('+').map((x) => {
      const r = /^([#b]?)(\d+|[a-zA-Z])([',]*)(~?)(\*?)$/.exec(x); if (!r) throw new Error('score: bad token "' + x + '" in ' + src);
      const kitKey = /[a-zA-Z]/.test(r[2]) && r[2] !== 'c' ? r[2] : null;
      return { deg: kitKey || r[2] === 'c' ? 0 : +r[2], chord: r[2] === 'c', kit: kitKey, alt: r[1] === '#' ? 1 : r[1] === 'b' ? -1 : 0,
        oct: (r[3].match(/'/g) || []).length - (r[3].match(/,/g) || []).length, slide: !!r[4], grace: !!r[5] };
    });
    ev.push({ step: i, len: 1, notes, acc });
  });
  p = { spb: per / 4, n: toks.length, ev }; parsed.set(src, p); return p;
}
function parseRef(ref) {
  if (ref === null || ref === undefined) return null;
  const r = /^([\w-]+)(.*)$/.exec(ref); let rest = r[2]; const o = { name: r[1], tr: 0, oct: 0, vary: false, vel: 1 };
  while (rest.length) {
    let q;
    if ((q = /^@(-?\d+)/.exec(rest))) o.tr += +q[1]; else if ((q = /^\^/.exec(rest))) o.oct++; else if ((q = /^v/.exec(rest))) o.oct--;
    else if ((q = /^~/.exec(rest))) o.vary = true; else if ((q = /^\*([\d.]+)/.exec(rest))) o.vel *= +q[1]; else throw new Error('score: bad ref ' + ref);
    rest = rest.slice(q[0].length);
  }
  return o;
}
/** chord token '6', '4s', '5q', '1/7' already split → {root pc, minor, tones: [pc…] (root first)} */
function chordOf(tok, tonic, hepta) {
  const r = /^(\d)([sq75]*)$/.exec(tok); if (!r) throw new Error('score: bad chord ' + tok);
  const d = +r[1] - 1, at = (k) => (tonic + hepta[(d + k) % 7] + 12) % 12, root = at(0), third = at(2), fifth = at(4);
  const minor = ((third - root + 12) % 12) === 3;
  let tones = [root, third, fifth];
  if (r[2].includes('s')) tones = [root, at(1), fifth]; else if (r[2].includes('q')) tones = [root, at(3), fifth]; else if (r[2].includes('5')) tones = [root, fifth];
  if (r[2].includes('7')) tones.push(at(6));
  return { root, minor, tones };
}

/** Light, seeded variation of one pattern instance: neighbour tones, passing notes, dropped / added ghosts. */
function vary(ev, R, kit, nScale) {
  return ev.map((e, i) => {
    if (i === 0 || R() > 0.3) return e;
    const x = R();
    if (kit) return x < 0.5 ? { step: e.step, len: e.len, acc: e.acc * 0.8, notes: e.notes } : e;
    if (x < 0.45) return { step: e.step, len: e.len, acc: e.acc, notes: e.notes.map((n) => Object.assign({}, n, { deg: n.chord ? 0 : Math.max(1, n.deg + (R() < 0.5 ? -1 : 1)) })) };
    if (x < 0.65 && e.len >= 2) return [{ step: e.step, len: e.len >> 1, acc: e.acc, notes: e.notes }, { step: e.step + (e.len >> 1), len: e.len - (e.len >> 1), acc: e.acc * 0.75, notes: e.notes.map((n) => Object.assign({}, n, { deg: n.chord ? 0 : n.deg + (n.deg >= nScale ? -1 : 1) })) }];
    if (x < 0.8) return { step: e.step, len: e.len, acc: e.acc, notes: e.notes.map((n) => Object.assign({}, n, { grace: !n.chord })) };
    return e;
  }).flat();
}

/** piece → {notes (seconds), beats, meter, bar0, sections, chords, movements, dur, tail, key, scale, loop, gain, mix, reverb, seed} */
function compile(pc) {
  const seed = pc.seed === undefined ? hash(pc.id) : pc.seed >>> 0, R = rng(seed ^ 0x51ed);
  const mode = pc.key.mode || 'yu', tonic = pc.key.tonic, pen = PENTA[mode], hep = HEPTA[mode];
  const hum = Object.assign({ ms: 7, vel: 0.07 }, pc.humanise);
  const beats = [], sections = [], chords = [], movements = [], raw = [];
  let beat = 0, t = 0, bpm = pc.movements[0].bpm;
  const meter = pc.movements[0].meter || 4;
  pc.movements.forEach((mv, mi) => {
    const mt0 = t; bpm = mv.bpm;
    mv.sections.forEach((sec, si) => {
      const nb = sec.bars * meter, b0 = beat, st0 = t, from = bpm, to = sec.bpm || bpm;
      for (let k = 0; k < nb; k++) { beats.push(t); const bp = from + (to - from) * (k + 0.5) / nb; t += 60 / bp; }
      bpm = to; beat += nb;
      sections.push({ name: sec.name, t0: st0, t1: t, level: sec.level, kind: sec.kind, mv: mi, b0, nb });
      // chords
      const ct = String(sec.chords || '1').trim().split(/\s+/);
      for (let bar = 0; bar < sec.bars; bar++) {
        const parts = ct[bar % ct.length].split('/');
        parts.forEach((p, j) => { const c = chordOf(p, tonic, hep); c.beat = b0 + bar * meter + j * meter / parts.length; c.sec = sections.length - 1; chords.push(c); });
      }
      // tracks
      const swing = mv.swing !== undefined ? mv.swing : pc.swing || 0;
      const names = Object.keys(sec.play || {}); for (const k of Object.keys(sec.last || {})) if (!names.includes(k)) names.push(k);
      for (const tn of names) {
        const tr = pc.tracks[tn]; if (!tr) throw new Error('score: no track ' + tn);
        let refs = sec.play && sec.play[tn] !== undefined ? sec.play[tn] : null; if (!Array.isArray(refs)) refs = [refs];
        const lastRef = sec.last && sec.last[tn] !== undefined ? parseRef(sec.last[tn]) : undefined;
        let lastStart = nb;
        if (lastRef !== undefined) { const lp = lastRef ? parse(pc.pats[lastRef.name]) : { n: 4, spb: 1 }; lastStart = Math.max(0, nb - Math.ceil(lp.n / lp.spb)); }
        let pos = 0, inst = 0;
        while (pos < lastStart) { const r = parseRef(refs[inst % refs.length]); pos += emit(tr, tn, r, b0 + pos, b0 + lastStart, si, mi, inst, swing, sec); inst++; }
        if (lastRef !== undefined && lastRef) emit(tr, tn, lastRef, b0 + lastStart, b0 + nb, si, mi, 999, swing, sec);
      }
    });
    movements.push({ name: mv.name, t0: mt0, t1: t, bpm: mv.bpm });
  });
  const dur = t; beats.push(t);
  function emit(tr, tn, ref, bStart, bEnd, si, mi, inst, swing, sec) {
    if (!ref) return meter;
    const src = pc.pats[ref.name]; if (src === undefined) throw new Error('score: no pattern ' + ref.name);
    const p = parse(src), len = p.n / p.spb;
    let ev = p.ev; if (ref.vary) ev = vary(ev, rng(hash(pc.id + tn + si + ':' + mi + ':' + inst)), tr.scale === 'kit', tr.scale === 'hepta' ? 7 : 5);
    for (const e of ev) {
      const b = bStart + e.step / p.spb; if (b >= bEnd - 1e-9) continue;
      const lenB = Math.min(e.len / p.spb, bEnd - b);
      const ch = chordAtBeat(b);
      for (const n of e.notes) {
        const kt = n.kit ? KIT[n.kit.toLowerCase()] : null;
        if (n.kit && !kt) throw new Error('score: kit ' + n.kit);
        const midis = kt ? [kt[1]] : pitches(tr, n, ref, ch);
        let vel = (tr.vel || 0.7) * e.acc * ref.vel * (0.8 + 0.3 * sec.level) * (kt ? kt[2] / 0.7 * (n.kit === n.kit.toUpperCase() ? 1.35 : 1) : 1);
        const swung = swing && Math.abs((b * 4) % 2 - 1) < 1e-6 ? swing * 0.25 : 0;
        for (const midi of midis) {
          raw.push({ b: b + swung, lenB, tn, tr, inst: kt ? kt[0] : tr.inst, midi, vel, orn: n.slide ? 1 : 0, alt: n.alt, kit: !!kt });
        }
        if (n.grace && !kt && !n.chord && tr.scale !== 'chord') { const gm = pitches(tr, Object.assign({}, n, { deg: n.deg + 1, alt: 0 }), ref, ch)[0]; raw.push({ b: b + swung - 0.12, lenB: 0.12, tn, tr, inst: tr.inst, midi: gm, vel: vel * 0.55, orn: 0, alt: 0, grace: true }); }
      }
    }
    return len;
  }
  function chordAtBeat(b) { let lo = 0; for (let i = 0; i < chords.length; i++) if (chords[i].beat <= b + 1e-9) lo = i; else break; return chords[lo]; }
  function pitches(tr, n, ref, ch) {
    if (n.chord) { const out = []; for (const pcl of ch.tones) { let m = tr.base + ((pcl - tr.base) % 12 + 12) % 12; out.push(m + 12 * ref.oct); } return out.sort((a, b) => a - b); }
    if (tr.scale === 'chord') {
      const T = ch.tones, k = n.deg - 1, nt = T.length;
      let r = tr.base + ((T[0] - tr.base) % 12 + 12) % 12;
      const i = ((k % nt) + nt) % nt, o = Math.floor(k / nt), iv = (T[i] - T[0] + 12) % 12;
      return [r + iv + 12 * (o + n.oct + ref.oct) + n.alt];
    }
    const sc = tr.scale === 'hepta' ? hep : pen, ns = sc.length, d = n.deg - 1 + ref.tr;
    return [tr.base + sc[((d % ns) + ns) % ns] + 12 * (Math.floor(d / ns) + n.oct + ref.oct) + n.alt];
  }
  const B = beats, tOf = (b) => { if (b < 0) return b * (B[1] - B[0]); const i = Math.min(B.length - 2, Math.floor(b)); return B[i] + (b - i) * (B[i + 1] - B[i]); };
  const notes = [];
  raw.forEach((r, i) => {
    const tr = r.tr, low = r.inst === 'sub' || r.inst === 'lowdrum', h = (tr.hum === undefined ? 1 : tr.hum) * (low ? 0.3 : 1) * (r.grace ? 0.2 : 1);
    const jt = (R() * 2 - 1) * hum.ms / 1000 * h, jv = 1 + (R() * 2 - 1) * hum.vel * h;
    const t0 = Math.max(0, tOf(r.b) + jt), t1 = tOf(r.b + r.lenB);
    notes.push({ t: t0, dur: Math.max(0.03, (t1 - t0) * (tr.gate || 0.92)), b: r.b, inst: r.inst, stem: S.STEMS.indexOf(tr.stem), midi: r.midi, vel: Math.min(1.25, r.vel * jv),
      pan: tr.pan || 0, orn: r.orn, damp: !!tr.damp, ring: tr.ring, att: tr.att, rel: tr.rel, poly: tr.poly || 8, track: r.tn, alt: r.alt, kit: r.kit, gain: tr.gain, i });
    if (notes[notes.length - 1].stem < 0) throw new Error('score: bad stem ' + tr.stem);
  });
  notes.sort((a, b) => a.t - b.t || a.i - b.i);
  for (const c of chords) c.t = tOf(c.beat);
  return { id: pc.id, notes, beats: Float64Array.from(B.slice(0, -1)), meter, bar0: 0, sections, chords, movements, dur, tail: pc.loop ? 0 : (pc.tail === undefined ? 3 : pc.tail),
    key: { tonic, minor: MINOR[mode] }, mode, scale: hep.map((x) => (x + tonic) % 12), loop: pc.loop ? { t0: 0, t1: dur } : null, gain: pc.gain || 0, mix: pc.mix, reverb: pc.reverb, seed };
}

// ------------------------------------------------------------------ chart from the score
function bandOf(n) {
  const b = BAND[n.inst]; if (b !== undefined) return b;
  if (n.inst === 'zither') return n.midi < 72 ? 1 : 2;
  if (n.inst === 'flute') return n.dur < 0.25 ? 2 : 1;
  return 1;
}
function fromScore(pc) {
  const cp = pc.notes ? pc : compile(pc), B = cp.beats, nb = B.length, dur = cp.dur + cp.tail;
  const sum = [new Float64Array(nb), new Float64Array(nb), new Float64Array(nb)], cnt = new Float64Array(nb), lvl = new Float64Array(nb);
  for (const s of cp.sections) for (let i = s.b0; i < s.b0 + s.nb; i++) lvl[i] = s.level;
  const ev = []; const lastT = [-1, -1, -1], lastI = [-1, -1, -1];
  for (const n of cp.notes) {
    if (n.vel < 0.2 || n.t >= dur) continue;
    const band = bandOf(n), s = Math.min(1, n.vel * (band === 2 ? 0.9 : 1));
    const bi = Math.max(0, Math.min(nb - 1, Math.floor(n.b))); sum[band][bi] += n.vel; cnt[bi]++;
    if (n.t - lastT[band] < 0.03 && lastI[band] >= 0) { const e = ev[lastI[band]]; if (s > e.s) e.s = s; continue; }
    lastT[band] = n.t; lastI[band] = ev.length; ev.push({ t: n.t, band, s });
  }
  const norm = (a) => { const v = Array.from(a).filter((x) => x > 0).sort((x, y) => x - y); const q = v.length ? v[Math.floor(v.length * 0.9)] : 1; return (i) => Math.min(1, a[i] / (q || 1)); };
  const nl = norm(sum[0]), nm = norm(sum[1]), nh = norm(sum[2]), nc = norm(cnt);
  const E = [], lo = [], mid = [], hi = [];
  for (let i = 0; i < nb; i++) { const sm = (f) => 0.6 * f(i) + 0.2 * f(Math.max(0, i - 1)) + 0.2 * f(Math.min(nb - 1, i + 1)); E.push(Math.min(1, 0.55 * lvl[i] + 0.45 * sm(nc))); lo.push(sm(nl)); mid.push(sm(nm)); hi.push(sm(nh)); }
  const mv = cp.movements, songs = mv.length === 3 ? [{ t0: 0, t1: mv[1].t0 }, { t0: mv[1].t0, t1: mv[2].t0 }, { t0: mv[2].t0, t1: dur }] : null;
  const ch = []; for (const c of cp.chords) if (!ch.length || ch[ch.length - 1].root !== c.root || ch[ch.length - 1].minor !== c.minor) ch.push({ t: c.t, root: c.root, minor: c.minor });
  return WB.chart.make({ id: cp.id, title: pc.title || cp.title, dur, beats: cp.beats, meter: cp.meter, bar0: 0, conf: 1, free: false, energy: E, lo, mid, hi,
    events: ev, sections: cp.sections.map((s) => ({ t0: s.t0, t1: s.t1, level: s.level, kind: s.kind })), songs, key: cp.key, seed: cp.seed, chords: ch });
}

// ------------------------------------------------------------------ WB.music
const pieces = new Map(), cCache = new Map(), chCache = new Map();
const music = {
  add(pc) { pieces.set(pc.id, pc); cCache.delete(pc.id); chCache.delete(pc.id); return pc; },
  get(id) { return pieces.get(id) || null; },
  compile(id) { let c = cCache.get(id); if (!c) { const p = pieces.get(id); if (!p) throw new Error('music: no piece ' + id); c = compile(p); cCache.set(id, c); } return c; },
  /** [{id, title, bpm, bpms, dur, kind, keeper?, loop?:{t0,t1}}] */
  list() { // [composeB] cues (kind 'cue': short non-loop stingers) are not songs: listed by cues(), never here
    return Array.from(pieces.values()).filter((p) => p.kind !== 'cue' && p.kind !== 'colour').map( // [audio] colours are not songs either
      (p) => { const c = music.compile(p.id); const o = { id: p.id, title: p.title, bpm: p.movements[0].bpm, bpms: p.movements.map((m) => m.bpm), dur: c.dur + c.tail, kind: p.kind, stems: S.STEMS.slice() }; if (p.keeper) o.keeper = p.keeper; if (c.loop) o.loop = c.loop; return o; });
  },
  chart(id) { let c = chCache.get(id); if (!c) { const p = pieces.get(id); if (!p || p.kind === 'cue') return null; if (p.kind === 'colour') { const b = music.chart(p.base); c = Object.assign({}, b, { id }); chCache.set(id, c); return c; } /* [audio] a colour shares its home piece's chart */ /* [composeB] a cue has no chart */ c = fromScore(Object.assign({}, music.compile(id), { title: p.title })); chCache.set(id, c); } return c; },
  /** [composeB] [{id, title, kind:'cue', dur (s, incl. tail)}] — short stingers for world events (play with open(id)) */
  cues() { return Array.from(pieces.values()).filter((p) => p.kind === 'cue').map((p) => { const c = music.compile(p.id); return { id: p.id, title: p.title, kind: 'cue', dur: c.dur + c.tail }; }); },
  /** streaming renderer (WB.synth.stream) of piece id at sampleRate */
  open(id, sr) { return S.stream(music.compile(id), sr || 48000); },
  /** the frame of the bar line at or before time t (for seek) */
  barFrame(id, t, sr) { const c = music.compile(id); let best = 0; for (let i = 0; i < c.beats.length; i += c.meter) if (c.beats[i] <= t + 1e-9) best = c.beats[i]; return Math.round(best * (sr || 48000)); },
};
// ------------------------------------------------------------------ [audio] round 6d: motifs (the encore) and the regions' colours
/** the track that carries each keeper's motif (her identity, in `base` from resonance 0) */
const MOTIF_TRACK = { xianyue: 'flute', fengbo: 'sig', shangui: 'sig', tiye: 'sig', zhinu: 'sig', huxian: 'sig', jingwei: 'osti', qingnu: 'glass', houyi: 'horn', change: 'flute' };
const motifs = new Map();
/** WB.music.motif(id, movement) → {midi:[…], deg:[…] (pentatonic degree, 0 = tonic, octaves continue), track} | null:
    the first ≤ 8 notes of the keeper's motif track in that movement, as written in her score (cached). */
function motif(id, mv) {
  const k = id + ':' + (mv | 0); if (motifs.has(k)) return motifs.get(k);
  let out = null;
  const pc = pieces.get(id), tn = MOTIF_TRACK[id];
  if (pc && tn && pc.tracks[tn]) {
    const cp = music.compile(id), M = cp.movements[Math.max(0, Math.min(cp.movements.length - 1, mv | 0))], midi = [];
    let last = -1;
    for (const n of cp.notes) { if (n.t < M.t0 - 1e-6 || n.track !== tn || n.grace || n.vel < 0.15) continue; if (n.t >= M.t1) break; if (Math.abs(n.t - last) < 0.03) continue; last = n.t; midi.push(n.midi); if (midi.length >= 8) break; }
    const pen = PENTA[cp.mode], tonic = cp.key.tonic;
    const deg = midi.map((m) => { const r = ((m - tonic) % 12 + 12) % 12, o = Math.floor((m - tonic) / 12); let d = 0, best = 99; pen.forEach((x, i) => { if (Math.abs(x - r) < best) { best = Math.abs(x - r); d = i; } }); return d + 5 * (o - 4); });
    if (midi.length) out = { midi, deg, track: tn };
  }
  if (!out && (mv | 0) > 0) out = motif(id, (mv | 0) - 1); // a movement whose motif track rests: the one before
  motifs.set(k, out); return out;
}
/** a region's colour of a home piece (DESIGN §6.8): an instrument that takes the lead + one added layer, as extra tracks of
    the SAME score (same beats, same chart grid, no new clock). Pieces `<id>@<region>`, kind 'colour' (not listed). */
const COLOUR = {
  pillars: { lead: 'reed', add: { far: [{ inst: 'framedrum', stem: 'drums', scale: 'kit', vel: 0.42, pan: 0.45, poly: 3 }, '4: f . . . | . . F .'] }, mix: { drums: { rev: 0.45, width: 1.3 } } },
  ridge: { trim: 1, lead: 'voice', leadVel: 0.8, add: { drone: [{ inst: 'bowed', stem: 'base', scale: 'chord', base: 45, vel: 0.5, poly: 2, pan: -0.1 }, '1: 1'] }, drop: ['kit', 'chime', 'high', 'pulse'] },
  maple: { lead: 'zither', leadVel: 0.95, add: { warm: [{ inst: 'flute', stem: 'shine', scale: 'penta', base: 57, vel: 0.5, pan: -0.25, poly: 3 }, 'counter'] }, reverb: { damp: 3600 } },
  wisteria: { trim: 1.4, lead: 'zither', leadVel: 0.9, add: { thread: [{ inst: 'zither', stem: 'shine', scale: 'penta', base: 81, vel: 0.42, pan: -0.55, poly: 6 }, 'echo2'] } },
  terraces: { add: { drops: [{ inst: 'zither', stem: 'bells', scale: 'penta', base: 84, vel: 0.36, pan: 0.4, poly: 8, damp: true, gate: 0.25 }, 'stars2'], slow: [{ inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.5, poly: 2, gate: 0.95 }, 'bassW'] }, drop: ['bass'] },
  lanterns: { trim: 1.5, lead: 'zither', leadVel: 0.95, swing: 0.2, add: { walk: [{ inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.45, poly: 6, pan: 0.2 }, '8: h . g . t . g .'] } },
  mirror: { trim: -1.1, add: { sea: [{ inst: 'sea', stem: 'base', scale: 'chord', base: 36, vel: 0.7, att: 2.2, rel: 2.6, poly: 3, hum: 0 }, '1: 1'] }, drop: ['kit', 'pulse', 'lead2'], reverb: { t60: 5.5 }, mix: { lead: { rev: 0.6 }, bells: { rev: 0.75, width: 1.5 } } },
  frost: { trim: 2.3, lead: 'glass', leadVel: 0.8, add: { ice: [{ inst: 'glass', stem: 'bells', scale: 'penta', base: 81, vel: 0.4, pan: 0.35, poly: 8 }, 'stars'] }, drop: ['kit', 'pulse', 'chime', 'bell'] },
  vista: { lead: 'horn', leadOct: -1, leadVel: 0.75, add: { open: [{ inst: 'horn', stem: 'shine', scale: 'chord', base: 53, vel: 0.35, pan: -0.4, poly: 3 }, '1: 1'] }, drop: ['kit'], mix: { lead: { rev: 0.6, width: 1.4 } } },
  moon: { trim: 4.4, leadOct: 1, only: ['lead', 'pad'], silences: true },
};
function colourPiece(pc, region) {
  const C = COLOUR[region]; if (!C) return null;
  const tracks = {}; for (const k of Object.keys(pc.tracks)) tracks[k] = Object.assign({}, pc.tracks[k]);
  const pats = Object.assign({}, pc.pats);
  if (C.lead) { tracks.lead.inst = C.lead; if (C.leadVel) tracks.lead.vel = (tracks.lead.vel || 0.6) * C.leadVel; }
  if (C.leadOct) tracks.lead.base += 12 * C.leadOct;
  const add = C.add || {};
  for (const k of Object.keys(add)) { tracks[k] = Object.assign({}, add[k][0]); const src = add[k][1]; if (!pats[src]) pats['col_' + k] = src; }
  const movements = pc.movements.map((mv) => Object.assign({}, mv, { sections: mv.sections.map((sec, si) => {
    let play = Object.assign({}, sec.play);
    if (C.drop) for (const d of C.drop) delete play[d];
    if (C.only) { const o = {}; for (const k of C.only) if (play[k] !== undefined) o[k] = play[k]; play = o; if (play.pad) play.pad = 'padBar*0.6'; }
    if (C.silences && (si === 1 || si === 3)) delete play.lead; // 广寒: the tune nearly alone, with long silences
    if (C.only && !play.lead && C.silences && (si === 0 || si === 2 || si === 4)) play.lead = 'theme';
    for (const k of Object.keys(add)) play[k] = pats[add[k][1]] ? add[k][1] : 'col_' + k;
    return Object.assign({}, sec, { play });
  }) }));
  return Object.assign({}, pc, { id: pc.id + '@' + region, kind: 'colour', base: pc.id, region, tracks, pats, movements, gain: (pc.gain || 0) + (C.trim || 0), // trim: the ear's −20 LUFS
    swing: C.swing !== undefined ? C.swing : pc.swing, reverb: Object.assign({}, pc.reverb, C.reverb || {}), mix: Object.assign({}, pc.mix, C.mix || {}) });
}
/** [score] The world's tune grows: every keeper won over leaves one quiet line in it, in her own instrument and out of her own motif, 8 dB under
    the tune. A line is 8 bars of one-bar patterns (penta degrees: they move with the mode and stay inside every region's harmony), written into
    the bars where the tune holds its breath, so that all ten together are still one tune. play: {section 0–4: 8 letters, '.' = a bar of rest}. */
const VOICE = {
  xianyue: { inst: 'flute', base: [69, 72], pan: -0.4, vel: 0.24, gain: 0.46, pats: { a: "8: . . 4 5 1' 5 4 -", b: "8: . . 4 3 4 5 1' -", c: '8: . . 4 3 2 - 1 -' }, play: { 3: '.a.b.a.c', 4: '.a.b...c' } }, // the wave of her 梆声夜行
  fengbo: { inst: 'zither', base: [45, 48], pan: 0.35, vel: 0.3, gain: 0.72, pats: { a: '16: . . . . . . . . 5, 1 2 4 5 - - -', b: "16: . . . . . . . . 1 2 4 5 1' - - -" }, play: { 0: '...a...b', 1: '.a...b..' } }, // a gust up the low strings
  shangui: { inst: 'voice', base: [57, 60], pan: -0.15, vel: 0.26, gain: 0.47, rel: 0.8, pats: { a: '4: 4 - 5 -', b: "4: 1' - - -", c: '4: 5 - 4 -', d: '4: 4 - - .' }, play: { 1: 'abcd....', 4: '....abcd' } }, // somebody humming in the fog
  tiye: { inst: 'zither', base: [69, 72], pan: -0.5, vel: 0.28, gain: 1.3, pats: { a: '8: . . 5 4 2 1 5, -', b: '8: . . . 5 4 2 1 -' }, play: { 0: '.a.b...a', 2: '..b...a.' } }, // leaves coming down
  qingnu: { inst: 'glass', base: [81, 84], pan: 0.3, vel: 0.2, gain: 2.4, pats: { a: '4: 4 1 3 2', b: '4: 5 2 4 3' }, play: { 2: 'a...b...', 3: '..a...b.' } }, // frost, one flake a beat
  houyi: { inst: 'horn', base: [45, 48], pan: 0.1, vel: 0.24, gain: 1.2, rel: 0.7, pats: { a: '2: 1 3', b: '1: 4', c: "2: 1' -", d: '1: 1' }, play: { 1: '....abcd', 4: 'abcd....' } }, // a horn a long way off
  change: { inst: 'bowed', base: [57, 60], pan: -0.25, vel: 0.26, gain: 0.69, rel: 0.9, pats: { a: '4: 1 2 3 5', b: "4: 3' - - -", c: '4: 3 2 1 -' }, play: { 0: '....ab.c', 3: 'ab.c....' } }, // up to the moon and back
  zhinu: { inst: 'zither', base: [81, 84], pan: -0.6, vel: 0.24, gain: 1.7, damp: true, gate: 0.4, pats: { a: '16: . . . . 1 . 4 . 3 . 5 . 4 . . .', b: '16: . . . . 4 . 5 . 3 . 4 . 1 . . .' }, play: { 2: '.a.b.a.b', 4: '..a...b.' } }, // the shuttle
  huxian: { inst: 'zither', base: [69, 72], pan: 0.5, vel: 0.24, gain: 1.6, damp: true, gate: 0.35, pats: { a: "8: . 5 . 4 5 . 2' .", b: "8: . 1' . 4 5 . 5 ." }, play: { 1: 'ab..ab..', 3: 'a...b...' } }, // always off the beat
  jingwei: { inst: 'flute', base: [69, 72], pan: 0.6, vel: 0.2, gain: 0.6, gate: 0.5, pats: { a: "8: 4 5 1' 5 2' - . .", b: "8: 4 5 1' 5 4 - . ." }, play: { 2: '..a...b.', 3: '....a..b' } }, // a small bird, busy
};
const VOICES = Object.keys(VOICE), VOICE_TRIM = 0.6; // dB taken off the whole with all ten in it (the ear's −20 LUFS stays)
function voicedPiece(pc, mask) {
  const tracks = Object.assign({}, pc.tracks), pats = Object.assign({}, pc.pats), v = pc.key.mode === 'yu' ? 0 : 1; let n = 0;
  const add = [{}, {}, {}, {}, {}];
  VOICES.forEach((k, i) => {
    if (!(mask & (1 << i))) return; n++; const q = VOICE[k], tn = 'v_' + k;
    tracks[tn] = { inst: q.inst, stem: 'shine', scale: 'penta', base: q.base[v], vel: q.vel, pan: q.pan, poly: 4, gain: q.gain, rel: q.rel, damp: q.damp, gate: q.gate, att: q.att };
    for (const c in q.pats) pats[tn + '_' + c] = q.pats[c];
    for (const s in q.play) add[s][tn] = q.play[s].split('').map((c) => (c === '.' ? null : tn + '_' + c));
  });
  const movements = pc.movements.map((mv) => Object.assign({}, mv, { sections: mv.sections.map((sec, si) => Object.assign({}, sec, { play: Object.assign({}, sec.play, add[si] || {}) })) }));
  return Object.assign({}, pc, { kind: 'colour', tracks, pats, movements, gain: (pc.gain || 0) - VOICE_TRIM * n / VOICES.length });
}
/** WB.music.colour(id, region, mask) → the id to play: `<id>@<region>` (registered on first use), `<id>@<region>+<hex>` with the voices of the
    keepers in `mask` (bit i = VOICES[i]) or id itself. region may already carry the voices ('ridge+3f', '+3f'). */
function colour(id, region, mask) {
  const q = /^([a-z]*)(?:\+([0-9a-f]+))?$/.exec(region || '') || ['', '', '']; let r = COLOUR[q[1]] ? q[1] : '', m = (mask || parseInt(q[2] || '0', 16) || 0) & ((1 << VOICES.length) - 1); if (r === 'moon') m = 0; // on 广寒 the tune is nearly alone
  if (!r && !m) return id;
  const pc = pieces.get(id); if (!pc || pc.kind !== 'ambient' || !/^home-/.test(id)) return id;
  const cid = id + '@' + r + (m ? '+' + m.toString(16) : ''); if (pieces.has(cid)) return cid;
  if (m) for (const k of Array.from(pieces.keys())) if (k.startsWith(id + '@') && k.indexOf('+') > 0 && k.slice(k.indexOf('+')) !== '+' + m.toString(16)) { pieces.delete(k); cCache.delete(k); chCache.delete(k); } // last week's world is not kept
  const col = r ? colourPiece(pc, r) : pc; music.add(m ? Object.assign(voicedPiece(col, m), { id: cid, base: id, region: r || null }) : col); return cid;
}
Object.assign(music, { motif, colour, COLOURS: Object.keys(COLOUR), VOICES, VOICE });

WB.score = { compile, parse, chordOf, PENTA, HEPTA, KIT, bandOf };
WB.music = music;
WB.chart.fromScore = fromScore;
})(typeof globalThis !== 'undefined' ? globalThis : this);
