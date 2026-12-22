/* 《衔石》 — 精卫's duel, three movements = her three songs (DESIGN §4.10 §5.6 §6). Our own composition. Owner: composeB.
   C 羽 (C E♭ F G B♭; chords from C aeolian). She never stops: a small stubborn ostinato on plucked strings — her motif
   G B♭ C B♭ E♭ (4 5 1' 5 2'), a twig carried up, set down, carried further — against the sea, a huge slow swell
   of noise and sub that rises and falls under everything. The music grows by layers; every calm stretch is the sea
   alone, and she starts again on top of it. The ostinato lives in the `base` stem with the sea: she is heard from
   the first bar of a duel, before resonance brings in drums, flute, bells and shine.
   I 一趟 88 BPM: the sea, then the twig, then the heartbeat, then her call on the flute.
   II 十趟 108: the ostinato an octave up and doubled, the sea now one wave a bar, bowed lines rising like weather;
   a trough where only the sea is left; again, harder.
   III 百趟 126: everything at once; the sea alone one last time with the traveller's tune on bells, far off;
   the final climb, her call in octaves; the ostinato slows to eighths and one bell ends it. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'jingwei', title: '衔石', kind: 'duel', keeper: 'jingwei', gain: -4.4, tail: 5,
  key: { tonic: 0, mode: 'yu' }, humanise: { ms: 5, vel: 0.06 },
  reverb: { t60: 2.8, damp: 4800 },
  mix: { base: { rev: 0.3, width: 1.2 }, bells: { rev: 0.6, width: 1.4 } },
  tracks: {
    sea:   { inst: 'sea', stem: 'base', scale: 'chord', base: 36, vel: 0.85, att: 2.2, rel: 2.6, poly: 3, hum: 0 },
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 51, vel: 0.5, att: 1.4, rel: 1.8, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 31, vel: 0.72, gate: 0.9, poly: 2 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.66, poly: 12 },
    osti:  { inst: 'zither', stem: 'base', scale: 'penta', base: 60, vel: 0.55, pan: -0.2, poly: 6, damp: true, gate: 0.7 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 60, vel: 0.66, pan: 0.15, poly: 3 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 60, vel: 0.6, pan: -0.1, poly: 4, ring: 1.4 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 84, vel: 0.46, pan: 0.35, poly: 10 },
    high:  { inst: 'flute', stem: 'shine', scale: 'penta', base: 72, vel: 0.42, pan: -0.2, poly: 3 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 48, vel: 0.5, pan: 0.3, poly: 3 },
    glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: 96, vel: 0.24, pan: -0.45, poly: 6, ring: 0.6 },
  },
  pats: {
    // --- the sea
    swell: '4: 1 - - - | - - - .', wave: '4: 1 - - .', padBar: '1: c', padLong: '2: c -',
    deep: '2: 1 -', bassJ: '8: 1 - - 1 - - 3 -', bassJ2: '16: 1 . . . 1 . 3 . . . 1 . 4 . 3 .', bassP: '8: 1 . 1 . 1 . 3 4',
    // --- her: the ostinato (motif 4 5 1' 5 2')
    osti: "16: 4 5 1' 5 2' . 1' 5 4 5 1' 5 1' . . .",
    osti2: "16: 4 5 1' 5 2' 1' 5 4 5 1' 2' 3' 2' 1' 5 .",
    osti3: "16: 4 5 1' 5 2' . 1' 5 4 5 1' 5 2' 3' 4' 3'",
    osti8: "8: 4 5 1' 5 2' . 1' .", ostiE: "8: >4 _5 >1' _5 >2' _5 >1' _5", ostiE2: "8: >4 _5 >1' _5 >2' _1' >5 _4", /* [audio] 6d: the written beat accented (it analysed at 2×) */ ostiEnd: "8: 4 - 5 - 1' - 5 - | 2' - - - - - . .",
    // --- her call (精卫 is named for it) and the long line
    call: "8: 2'~ - 1' . . . 2' 1' | 5 - - - . . . . | 2'~ - 1' . 5 . 4 5 | 1' - - - . . . .",
    themeA: "8: 1' - - 5 4 - 5 - | 2' - 1' - 5 - - - | 4 - 5 1' 2' - 1' 5 | 4 - - - - - . . | 3 - 4 5 4 - 3 1 | 2 - 1 - 5, - - - | 1 - 2 3 4 - 5 4 | 1 - - - - - . .",
    themeB: "8: 5 - 1' - 2' - 4' - | 3' - - 2' 1' - - - | 5 - 4 - 5 - 1' 2' | 1' - - - - - . . | 4 - 5 - 1' - 5 4 | 3 - 4 - 2 - - - | 1 - 2 4 3 - 2 1 | 1 - - - - - . .",
    rise: "4: 1 - 2 - | 3 - 4 - | 5 - 1' - | 2' - - -", rise2: '4: 3 - 4 - | 5 - 4 - | 3 - 2 - | 1 - - -',
    // --- drums (f frame drum, k low drum, h/t hand drum, g ghost, s shaker)
    heart: '8: F . h . F . h .', /* [audio] 6d: a quarter pulse */ tide: '8: F . g s h . g s', bassQ: '4: 1 . 1 3',
    waves: '16: F . s . h . s g F . s . h s t s', storm: '16: F . s s H . s f . F s . H . t s',
    storm2: '16: F . s s H . s F F . s s H t H s', fill: '16: H . t . H t H . F . F F t t H .', roll: '16: f . f . f f f . f f f f F . F .',
    endK: '1: F',
    // --- bells
    toll: '1: 1', toll2: '2: 1 .', stars: "4: 1' . . . | . 5 . . | . . . . | 4 . . .", glit: "8: . 5 . 1' . . 4 . | . . 2' . 5 . . .",
    spray: "16: 5 1' 2' 1' 5 4 5 1' 2' 4' 2' 1' 5 1' 2' 1'",
    home: '4: 1 - 2 3 | 5 - - - | 3 - 2 1 | 2 - - -',   // the world's tune (home-night `theme`), quoted once
    end: '1: 1', endHi: "1: 1'",
  },
  movements: [
    { name: '一趟', bpm: 88, sections: [
      { name: 'sea', bars: 4, level: 0.12, kind: 'calm', chords: '1 1 6 6',
        play: { sea: 'swell', pad: 'padLong', bass: 'deep' } },
      { name: 'twig', bars: 6, level: 0.3, kind: 'calm', chords: '1 1 6 7 1 1',
        play: { sea: 'swell', pad: 'padBar', bass: 'deep', osti: 'ostiE*0.8', bell: [null, 'toll2'], glint: 'stars*0.7' } },
      { name: 'heart', bars: 8, level: 0.5, kind: 'build', chords: '1 7 6 7 4 5 6/7 1',
        play: { sea: 'swell', pad: 'padBar', bass: 'bassQ', osti: ['ostiE', 'ostiE2', 'ostiE~', 'ostiE2'], kit: 'heart', flute: 'themeA', chime: 'stars', glint: 'glit*0.6' } },
      { name: 'gather', bars: 4, level: 0.62, kind: 'build', chords: '6 7 1 1',
        play: { sea: 'wave', pad: 'padBar', bass: 'bassQ', osti: 'osti2', kit: 'tide', flute: 'call', bow: 'rise', glint: 'glit' },
        last: { kit: 'fill' } },
    ] },
    { name: '十趟', bpm: 108, sections: [
      { name: 'bridge', bars: 2, level: 0.42, kind: 'build', chords: '1 1',
        play: { sea: 'wave', osti: 'osti', kit: 'roll', bass: 'bassP' } },
      { name: 'waves', bars: 8, level: 0.6, kind: 'build', chords: '1 6 7 1 4 6 7 1',
        play: { sea: 'wave', pad: 'padBar', bass: 'bassJ2', osti: ['osti^', 'osti2^', 'osti^~', 'osti3^'], kit: 'waves', bow: ['rise', 'rise2'], chime: 'glit', glint: 'stars' } },
      { name: 'storm', bars: 8, level: 0.82, kind: 'peak', chords: '6 7 1 1 4 5 6 7',
        play: { sea: 'wave', pad: 'padBar', bass: 'bassJ2', osti: ['osti2', 'osti3~'], kit: ['storm', 'storm2'], flute: 'themeB', high: [null, null, null, null, 'themeB'], bell: 'toll', glint: 'spray*0.6' },
        last: { kit: 'fill' } },
      { name: 'trough', bars: 4, level: 0.18, kind: 'break', chords: '6 6 4 5q',
        play: { sea: 'swell', pad: 'padLong', bass: 'deep' } },
      { name: 'again', bars: 8, level: 0.9, kind: 'peak', chords: '1 7 6 7 4 5 6 7',
        play: { sea: 'wave', pad: 'padBar', bass: 'bassJ2', osti: ['osti3^', 'osti2^~'], kit: ['storm2', 'storm~'], flute: 'call', high: 'call', bow: 'rise', chime: 'spray*0.7', bell: 'toll2' },
        last: { kit: 'fill' } },
    ] },
    { name: '百趟', bpm: 126, sections: [
      { name: 'bridge', bars: 2, level: 0.48, kind: 'build', chords: '6 7',
        play: { sea: 'wave', osti: 'osti2', kit: 'roll', bass: 'bassP', glint: 'glit' } },
      { name: 'climb', bars: 8, level: 0.85, kind: 'peak', chords: '1 7 6 7 4 5 6/7 1',
        play: { sea: 'wave', pad: 'padBar', bass: 'bassJ2', osti: ['osti3', 'osti2~'], kit: ['storm', 'storm2~'], flute: 'themeA', high: 'themeA', bow: ['rise', 'rise2~'], bell: 'toll' },
        last: { kit: 'fill' } },
      { name: 'alone', bars: 4, level: 0.2, kind: 'calm', chords: '6 6 1 1',
        play: { sea: 'swell', pad: 'padLong', bass: 'deep', bell: 'home' } },
      { name: 'last', bars: 12, level: 1, kind: 'peak', chords: '1 7 6 7 4 5 6 7 1 6 5q 1',
        play: { sea: 'wave', pad: 'padBar', bass: 'bassJ2', osti: ['osti3', 'osti2', 'osti3~'], kit: ['storm2', 'storm', 'storm2~'], flute: ['themeB', 'call~'], high: ['themeB', 'call'], bow: ['rise', 'rise2', 'rise~'], bell: 'toll' },
        last: { kit: 'fill' } },
      { name: 'shore', bars: 4, level: 0.34, kind: 'calm', chords: '6 7 1 1',
        play: { sea: 'swell', pad: 'padBar', bass: 'deep', osti: ['osti8', 'osti8~', 'ostiEnd'], kit: [null, null, null, 'endK'] },
        last: { bell: 'end', chime: 'endHi' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
