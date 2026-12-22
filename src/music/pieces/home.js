/* The world's own tune while exploring — one theme, two instrumentations (DESIGN §6.8). Our own composition.
   home-night 《云上夜铃》: A 羽 — wind bells, a low flute, a warm pad, a heartbeat drum.
   home-day   《云上昼风》: C 宫 — the same degrees heard in the relative major: bright plucks, flute, light percussion.
   66 BPM, 40 bars ≈ 2 min 25 s, one seamless loop (the last bar leads back into the first). Owner: compose. */
(function (root) {
'use strict';
const WB = root.WB;

const PATS = {
  theme: '4: 1 - 2 3 | 5 - - - | 3 - 2 1 | 2 - - - | 1 - 2 3 | 5 - 1\' 5 | 3 - 2 - | 1 - - -',
  theme2: '4: 5 - 1\' 2\' | 1\' - 5 - | 4 - 5 3 | 2 - - - | 3 - 5 4 | 3 - 2 - | 1 - 2 - | 1 - - -',
  echo: '8: . . . . . . 3 2 | 1 - - - . . . . | . . . . . . 5 4 | 3 - - - . . . .',
  echo2: '8: . . . . 1 2 3 5 | 3 - - - . . . . | . . . . 5 4 3 2 | 1 - - - . . . .',
  drift: '4: 3 - - - | 2 - 1 - | 5, - - - | 1 - - -',
  padBar: '1: c', bassW: '1: 1', bassH: '2: 1 3',
  arpQ: '4: 1 3 4 3', arpE: '8: 1 3 4 3 2 3 4 3', arpE2: '8: 1 . 3 4 . 3 2 3',
  heart: '4: g . . .', heart2: '8: h . . . g . . g', light: '8: s . s . S . s .', light2: '16: H . s . s . s s g . s . s . s .',
  stars: '4: 5 . . . | . . 1\' . | . . . . | 4 . . .', stars2: '8: . . 5 . . 1\' . . | . 4 . . 5 . . .', bloom: '4: 1 3 5 1\'',
  counter: '2: 1\' 5 | 4 - | 5 4 | 3 -', counter2: '2: 3 4 | 5 - | 1\' 2\' | 1\' -',
  shimmer: '8: 1 3 5 1\' 3\' 1\' 5 3', toll: '1: 1',
};

function home(variant) {
  const night = variant === 'night';
  const T = night ? { tonic: 9, mode: 'yu' } : { tonic: 0, mode: 'gong' };
  const CA = night ? '1 7 4 6 1 7 4 1' : '1 6 3 5 1 4 5 1';       // under `theme`
  const CB = night ? '6 7 1 1 4 5 6 1' : '4 5 6 6 4 5 1 1';       // under `theme2`
  const CC = night ? '4 4 6 7' : '2 4 5 5';
  const tracks = night ? {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 52, vel: 0.62, att: 1.0, rel: 1.8, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.6, gate: 0.9, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 57, vel: 0.36, pan: -0.25, poly: 6 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.55, poly: 6 },
    lead:  { inst: 'flute', stem: 'lead', scale: 'penta', base: 69, vel: 0.6, pan: 0.15, poly: 3 },
    lead2: { inst: 'zither', stem: 'lead', scale: 'penta', base: 69, vel: 0.5, pan: -0.3, poly: 6 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 81, vel: 0.6, pan: 0.3, poly: 12 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 57, vel: 0.5, pan: -0.15, poly: 3, ring: 1.6 },
    high:  { inst: 'chime', stem: 'shine', scale: 'penta', base: 93, vel: 0.3, pan: -0.4, poly: 12 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 57, vel: 0.45, pan: 0.35, poly: 3 },
  } : {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 55, vel: 0.5, att: 0.8, rel: 1.4, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 36, vel: 0.55, gate: 0.8, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 60, vel: 0.42, pan: -0.25, poly: 8, damp: true, gate: 0.7 },
    kit:   { inst: 'shaker', stem: 'drums', scale: 'kit', vel: 0.55, poly: 8 },
    lead:  { inst: 'flute', stem: 'lead', scale: 'penta', base: 72, vel: 0.62, pan: 0.15, poly: 3 },
    lead2: { inst: 'zither', stem: 'lead', scale: 'penta', base: 72, vel: 0.62, pan: -0.3, poly: 8 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 84, vel: 0.45, pan: 0.3, poly: 10 },
    bell:  { inst: 'zither', stem: 'bells', scale: 'penta', base: 84, vel: 0.45, pan: 0.4, poly: 8 },
    high:  { inst: 'flute', stem: 'shine', scale: 'penta', base: 84, vel: 0.4, pan: -0.2, poly: 3 },
    bow:   { inst: 'zither', stem: 'shine', scale: 'penta', base: 84, vel: 0.35, pan: 0.45, poly: 8 },
  };
  const P = night ? {
    a1: { pad: 'padBar', bass: 'bassW', pulse: 'arpQ', kit: 'heart', lead: 'theme', chime: 'stars', high: 'stars2*0.7' },
    b1: { pad: 'padBar', bass: 'bassH', pulse: 'arpQ', kit: 'heart2', lead: 'theme2', lead2: 'echo', chime: 'stars2', bell: [null, null, null, 'toll'], bow: 'counter', high: 'shimmer*0.6' },
    a2: { pad: 'padBar', bass: 'bassH', pulse: 'arpE2', kit: 'heart2', chime: 'theme', lead: 'echo2', bow: 'counter2', high: 'stars2' },
    c1: { pad: 'padBar', bass: 'bassW', pulse: 'arpQ*0.8', kit: 'heart', lead: 'drift', chime: 'bloom', bell: 'toll', high: 'stars' },
    a3: { pad: 'padBar', bass: 'bassW', pulse: 'arpQ', kit: 'heart', lead: 'theme~', lead2: 'echo2', chime: 'stars~', bow: 'counter' },
  } : {
    a1: { pad: 'padBar', bass: 'bassW', pulse: 'arpE', kit: 'light', lead2: 'theme', chime: 'stars' },
    b1: { pad: 'padBar', bass: 'bassH', pulse: 'arpE', kit: 'light2', lead: 'theme2', lead2: 'echo', chime: 'stars2', high: [null, null, null, null, 'theme2'] },
    a2: { pad: 'padBar', bass: 'bassH', pulse: 'arpE2', kit: 'light2', lead: 'theme', lead2: 'echo2', bell: 'shimmer*0.7', high: 'theme' },
    c1: { pad: 'padBar', bass: 'bassW', pulse: 'arpE*0.8', kit: 'light', lead2: 'drift', chime: 'bloom', bow: 'stars' },
    a3: { pad: 'padBar', bass: 'bassW', pulse: 'arpE', kit: 'light', lead: 'theme~', lead2: 'echo2', chime: 'stars~', bow: 'shimmer*0.5' },
  };
  return {
    id: 'home-' + variant, title: night ? '云上夜铃' : '云上昼风', kind: 'ambient', loop: true, gain: night ? -6.15 : -5.4, // [audio] 6d: ambient −20 LUFS (was −22.6)
    key: T, humanise: { ms: 9, vel: 0.09 }, swing: night ? 0 : 0.12,
    reverb: { t60: night ? 3.4 : 2.4, damp: night ? 4200 : 6500 },
    mix: night ? { bells: { rev: 0.6, width: 1.4 }, lead: { rev: 0.4 } } : { lead: { rev: 0.25 } },
    tracks, pats: PATS,
    movements: [{ name: night ? '夜' : '昼', bpm: 66, sections: [
      { name: 'theme', bars: 8, level: 0.2, kind: 'calm', chords: CA, play: P.a1 },
      { name: 'answer', bars: 8, level: 0.32, kind: 'build', chords: CB, play: P.b1 },
      { name: 'bells', bars: 8, level: 0.36, kind: 'build', chords: CA, play: P.a2 },
      { name: 'drift', bars: 8, level: 0.24, kind: 'calm', chords: CC, play: P.c1 },
      { name: 'return', bars: 8, level: 0.22, kind: 'calm', chords: CA, play: P.a3 },
    ] }],
  };
}
WB.music.add(home('night'));
WB.music.add(home('day'));
})(typeof globalThis !== 'undefined' ? globalThis : this);
