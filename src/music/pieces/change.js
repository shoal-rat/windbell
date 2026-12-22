/* 《圆缺》 — 嫦娥's duel on 广寒, the finale: three movements = her three songs (DESIGN §4.10 §5.6 §6). Our own
   composition. Owner: composeB.
   A 羽 (A C D E G), the key of the world's night tune. Not a fight but a duet: the world's theme (home-night
   `theme`: 1 – 2 3 | 5 – – – …) slowed and widened, sung by her flute one bar at a time; every other bar is left
   open for the traveller's strike to answer. Her voice is in the `base` stem (heard from the first bar); the open
   bars hold only glass bells on the strong beats, in `lead` — they fill in as resonance rises. They carry the game's
   bell motif, 1 2 3 5 (A C D G), asked a note at a time; at the very end it is answered, 5 3 2 1, and one bell ends it.
   Four colours for the moon's phases (her rule: new = all light bullets, full = all heavy):
   I 朔 72 BPM — new moon: dark sus chords, high glints and glass only, almost no low.
   II 上弦 84 — waxing: the harmony turns toward C, a plucked pulse, zither answers fill the spaces.
   III 既望 96 — the full moon, the one loud place (frame drums, bells, the theme in octaves, the low band full),
   then waning: back to A, the spaces return, the world's tune once on a bell, the motif answered, one bell. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'change', title: '圆缺', kind: 'duel', keeper: 'change', gain: -2.3, tail: 6,
  key: { tonic: 9, mode: 'yu' }, humanise: { ms: 6, vel: 0.06 },
  reverb: { t60: 3.8, damp: 5600 },
  mix: { bells: { rev: 0.62, width: 1.5 }, lead: { rev: 0.42 }, shine: { rev: 0.55, width: 1.45 } },
  tracks: {
    pad:    { inst: 'pad', stem: 'base', scale: 'chord', base: 55, vel: 0.52, att: 1.6, rel: 2.4, poly: 8 },
    bass:   { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.66, gate: 0.9, poly: 2 },
    pulse:  { inst: 'zither', stem: 'base', scale: 'chord', base: 57, vel: 0.38, pan: -0.25, poly: 6, damp: true, gate: 0.7 },
    kit:    { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.6, poly: 12 },
    flute:  { inst: 'flute', stem: 'base', scale: 'penta', base: 69, vel: 0.66, pan: 0.15, poly: 3 },
    zith:   { inst: 'zither', stem: 'lead', scale: 'penta', base: 69, vel: 0.5, pan: -0.3, poly: 8 },
    glass:  { inst: 'glass', stem: 'lead', scale: 'penta', base: 81, vel: 0.56, pan: 0.25, poly: 10, ring: 1.3 },
    bell:   { inst: 'bell', stem: 'bells', scale: 'penta', base: 57, vel: 0.64, pan: -0.1, poly: 4, ring: 1.6 },
    chime:  { inst: 'chime', stem: 'shine', scale: 'penta', base: 93, vel: 0.34, pan: -0.4, poly: 10, ring: 0.8 },
    flute8: { inst: 'flute', stem: 'shine', scale: 'penta', base: 81, vel: 0.44, pan: -0.2, poly: 3 },
    bow:    { inst: 'bowed', stem: 'shine', scale: 'penta', base: 45, vel: 0.46, pan: 0.35, poly: 3 },
  },
  pats: {
    // --- her voice: the world's theme, slowed, widened, one bar sung and one bar left open
    duet1: "4: 1 - 2 3 | . . . . | 5 - - 3' | . . . . | 3 - 2 1 | . . . . | 2 - - - | . . . .",
    duet2: "4: 1 - 2 3 | . . . . | 5 - 1' 5 | . . . . | 3 - - 2 | . . . . | 1 - - - | . . . .",
    duet3: "4: 3 - 5 1' | . . . . | 2' - - 1' | . . . . | 5 - 3 5 | . . . . | 1' - - - | . . . .",
    duet4: "4: 5 - 1' 2' | . . . . | 3' - 2' 1' | . . . . | 5 - 1' 3' | . . . . | 2' - - - | . . . .",
    wane: "4: 3' - 2' 1' | . . . . | 5 - 3 2 | . . . . | 3 - - 2 | . . . . | 1 - - - | . . . .",
    // --- the full moon: the theme whole, in octaves
    full: "8: 1 - - - 2 - 3 - | 5 - - - - - 1' 2' | 3' - - - 2' - 1' - | 2' - - - 5 - - - | 1' - - - 2' - 3' - | 5' - - - 3' - 5 - | 3' - 2' - 1' - 5 - | 1' - - - - - - -",
    // --- the open bars: the bell motif 1 2 3 5 asked a note at a time, on the strong beats
    space: '4: . . . . | 1 . 2 . | . . . . | 3 . 5 . ', space2: "4: . . . . | 5 . 3 . | . . . . | 2 . 1' . ",
    zans: "8: . . . . . . . . | 5 . 3 . 2 . 1 . | . . . . . . . . | 3 . 5 . 1' . . .",
    zans2: "8: . . . . . . . . | 1' . 5 . 3 . 5 . | . . . . . . . . | 2' . 1' . 5 . . .",
    // --- base
    padBar: '1: c', padLong: '2: c -', deep: '2: 1 -', bassH: '2: 1 3', bassF: '8: 1 . 1 . 3 . 1 .', bassF2: '16: 1 . . 1 . . 1 . 3 . 1 . 4 . 3 .',
    arpQ: '4: 1 2 3 2', arpE: '8: 1 2 3 4 3 2 3 2', arpE2: '8: 1 . 3 4 . 3 2 3',
    counter: '2: 1 - 5, - 4, - 5, -', counter2: '2: 3 - 2 - 1 - 5, -',
    // --- drums
    heart: '4: g . g .', heart2: '8: h . . . g . . g', wax: '8: h . s . g . s .', wax2: '16: h . s . g . s s h . s . t . s .',
    fullK: '16: F . s . K . s . F . F . K . s s', fullK2: '16: F . s g K . s F K . F s H . F s',
    roll: '16: f . . . f . f . f f f . F F F F', fill: '16: H . t . H t H . F . F F t t H .',
    // --- bells and glints
    newstars: "8: . . 5 . . . 1' . | . . . 3 . . . . | . 2 . . . . 5 . | . . . . 4 . . .",
    sparkle: "16: 5 . 1' . 3 . . 2' . 5 . . 1' . 3 .", toll: '1: 1', toll2: '2: 1 .',
    home: '4: 1 - 2 3 | 5 - - - | 3 - 2 1 | 2 - - -',   // the world's tune (home-night `theme`), quoted once, literally
    answer: '4: 5 - 3 - | 2 - 1 - | 1 - - - | . . . .',  // the bell motif 1 2 3 5, answered at last
    end: '1: 1', endHi: '1: 1',
  },
  movements: [
    { name: '朔', bpm: 72, sections: [
      { name: 'dark', bars: 3, level: 0.1, kind: 'calm', chords: '1s 1s 6 4s',
        play: { pad: 'padLong', bass: 'deep', glass: 'space', chime: 'newstars*0.8' } },
      { name: 'duet', bars: 8, level: 0.3, kind: 'calm', chords: '1s 7 6 7 1s 7 4s 1s',
        play: { pad: 'padBar', bass: 'deep', flute: 'duet1', glass: ['space', 'space2'], chime: ['newstars', 'sparkle'], kit: 'heart' } },
      { name: 'glow', bars: 8, level: 0.45, kind: 'build', chords: '1 7 6 7 4 7 4s 1',
        play: { pad: 'padBar', bass: 'bassH', pulse: 'arpQ', flute: 'duet2', glass: ['space2', 'space'], bow: 'counter', chime: 'sparkle', kit: 'heart2' } },
    ] },
    { name: '上弦', bpm: 84, sections: [
      { name: 'bridge', bars: 2, level: 0.36, kind: 'build', chords: '3 3',
        play: { pad: 'padLong', pulse: 'arpE2', glass: 'space2', kit: 'heart2' } },
      { name: 'waxing', bars: 8, level: 0.5, kind: 'build', chords: '3 6 7 3 6 7 1 3',
        play: { pad: 'padBar', bass: 'bassH', pulse: 'arpE', flute: 'duet3', zith: 'zans', glass: 'space', kit: 'wax', chime: 'newstars' } },
      { name: 'brighter', bars: 8, level: 0.62, kind: 'build', chords: '6 7 3 1 6 7 5q 3',
        play: { pad: 'padBar', bass: 'bassF', pulse: 'arpE~', flute: 'duet4', flute8: [null, null, null, null, 'duet4'], zith: 'zans2', glass: 'space2', bow: 'counter2', kit: 'wax2', chime: 'sparkle*0.7' } },
      { name: 'halfmoon', bars: 6, level: 0.7, kind: 'build', chords: '6 7 3 3 6 5q',
        play: { pad: 'padBar', bass: 'bassF', pulse: 'arpE', flute: ['duet3~', 'duet4'], zith: ['zans', 'zans2'], bow: 'counter', kit: 'wax2', bell: 'toll2', chime: 'sparkle' },
        last: { kit: 'roll' } },
    ] },
    { name: '既望', bpm: 96, sections: [
      { name: 'rise', bars: 2, level: 0.6, kind: 'build', chords: '6 7',
        play: { pad: 'padLong', pulse: 'arpE', bass: 'bassF', kit: 'roll', glass: 'space2' } },
      { name: 'full', bars: 10, level: 1, kind: 'peak', chords: '6 7 3 1 6 7 3 3 6 5q',
        play: { pad: 'padBar', bass: 'bassF2', pulse: 'arpE', kit: ['fullK', 'fullK2'], flute: 'full@0v', flute8: 'full', zith: ['zans2', 'zans'], bow: ['counter', 'counter2'], bell: 'toll', glass: [null, 'toll2'] },
        last: { kit: 'fill' } },
      { name: 'wane', bars: 8, level: 0.48, kind: 'build', chords: '4 1 5 1 4 1 4s 1',
        play: { pad: 'padBar', bass: 'bassH', pulse: 'arpQ', flute: 'wane', glass: ['space', 'space2'], bow: 'counter2', kit: 'heart2', chime: 'newstars' } },
      { name: 'farewell', bars: 8, level: 0.3, kind: 'calm', chords: '4 1 6 7 4 1 4s 1s',
        play: { pad: 'padBar', bass: 'deep', bell: ['home', 'answer'], flute: [null, null, null, null, 'duet1'], kit: 'heart', chime: 'newstars*0.7' } },
      { name: 'one', bars: 2, level: 0.14, kind: 'calm', chords: '4s 1s',
        play: { pad: 'padLong', bass: 'deep', glass: 'space' },
        last: { bell: 'end', glass: 'endHi' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
