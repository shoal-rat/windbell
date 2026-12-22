/* 《霜不落》 — 青女's duel, three movements = her three songs (DESIGN §4.10 §5.6 §6). Our own composition. Owner: composeB.
   B 羽 (B D E F♯ A; chords from B aeolian, often suspended). Ice that stays in the air: glassy bells struck once and
   left to ring a bar and more, long cold tones, much silence. Her motif is four struck glass notes, F♯ B E D (4 1 3 2),
   each left hanging before the next — in the `base` stem, so it sounds from the first bar of a duel. Her song (the
   flute) never lands on the tonic: it stops on F♯, still in the air.
   I 降霜 76 BPM: the air, the motif alone, then snow grains and long tones; ice clicks on the 梆子.
   II 冰停 96: a patter of crystal, then heavy ice on the low drum (the frozen falls), a silence where only the
   glass still rings, then hail.
   III 霜天 112: whiteout; a clearing where the traveller's tune rings on a bell under the hanging glass; the cold
   bright peak (glass, chimes and flute an octave up); one bell, and the glass dies away by itself. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'qingnu', title: '霜不落', kind: 'duel', keeper: 'qingnu', gain: -4.1, tail: 6,
  key: { tonic: 11, mode: 'yu' }, humanise: { ms: 4, vel: 0.05 },
  reverb: { t60: 3.6, damp: 7000 },
  mix: { base: { rev: 0.42, width: 1.3 }, bells: { rev: 0.62, width: 1.5 }, shine: { rev: 0.55, width: 1.5 }, lead: { rev: 0.4 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 54, vel: 0.5, att: 1.6, rel: 2.2, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 35, vel: 0.66, gate: 0.9, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 59, vel: 0.36, pan: -0.25, poly: 6, damp: true, gate: 0.5 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.62, poly: 12 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 71, vel: 0.62, pan: 0.15, poly: 3 },
    pat:   { inst: 'zither', stem: 'lead', scale: 'penta', base: 71, vel: 0.5, pan: -0.3, poly: 8 },
    glass: { inst: 'glass', stem: 'base', scale: 'penta', base: 71, vel: 0.62, pan: 0.25, poly: 14, ring: 1.5 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 59, vel: 0.6, pan: -0.15, poly: 4, ring: 1.5 },
    snow:  { inst: 'chime', stem: 'bells', scale: 'penta', base: 95, vel: 0.3, pan: -0.4, poly: 10, ring: 0.7 },
    high:  { inst: 'flute', stem: 'shine', scale: 'penta', base: 83, vel: 0.4, pan: -0.2, poly: 3 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 59, vel: 0.42, pan: 0.35, poly: 3 },
  },
  pats: {
    // --- her motif (4 1 3 2: F♯ B E D), each note left in the air
    frost: '8: 4 - - - - - - - | 1 - - - 3 - - - | 2 - - - - - - - | . . . . . . . .',
    frost2: "8: 5 - - - - - - - | 2 - - - 4 - - - | 3 - - - . . 1' . | . . . . . . . .",
    frost3: "8: 4 - - - 1 - - - | 3 - - - 2 - - - | 4 - 1' - 3' - - - | 2' - - - . . . .",
    crys: "8: 1 3 4 1' 4 3 1' 2'", crys2: "8: 4 . 1' 3' . 2' 1' .",
    cluster: "4: 4+1' . . . | . . 3+5 . | 2'+4' . . . | . . . .",
    // --- the song (never resolves: it ends on F♯)
    theme: "8: 4 - - - 5 - 4 2 | 3 - - - - - . . | 1' - - - 5 - 4 - | 3 - 2 - 1 - - - | 2 - - 3 4 - - - | 5 - 4 - 1' - - - | 2' - - - 1' - 5 4 | 4 - - - - - . .",
    longs: '2: 4 - - - 3 - 2 -', longs2: "2: 5 - 4 - 1' - - -",
    hold: "4: 4 - - - | 3 - - - | 2 - - - | 4 - - -",
    // --- crystal patter
    patter: "16: 1' . 4 . 3' . 1' 4 . 2' . 4 1' . 3 .", patter2: "16: 4 . 1' 2' . 4 3' . 2' . 1' 4 . 3 1' .",
    // --- base
    padBar: '1: c', padLong: '2: c -', deep: '2: 1 -', bassH: '2: 1 3', bassG: '8: 1 . . . 1 . . 3', bassR: '16: 1 . . . 1 . . 1 . . 1 . 3 . . .',
    arp: '4: 1 2 3 2', arp8: '8: 1 . 2 3 . 2 3 .',
    // --- drums (b/p 梆子 = ice clicks, k low drum = falling ice, s shaker = snow)
    tick: '8: b . . . p . . .', tick2: '8: b . s . p . s .',
    crack: '16: K . . b . . s . h . . b . s . s', gale: '16: K . s . H . s b K . s . H s b s',
    hail: '16: K s s b H . s b K . K s H s b b', fill: '16: H . b . H b H . K . K K b b H .', roll: '16: k . . . k . . . k . k . k k k k',
    // --- bells
    toll: '1: 1', snowS: "16: . . 4 . . . . 1' . . . . 2' . . .", snowD: "16: . 4 . 1' . . 2' . . 5 . . 4' . 1' .",
    spray: "16: 4 1' 3' 1' 4 2' 1' 4 3 1' 4' 2' 1' 4 2' 1'",
    home: '4: 1 - 2 3 | 5 - - - | 3 - 2 1 | 2 - - -',   // the world's tune (home-night `theme`), quoted once
    end: '1: 1', endHi: '1: 4',
  },
  movements: [
    { name: '降霜', bpm: 76, sections: [
      { name: 'air', bars: 4, level: 0.12, kind: 'calm', chords: '1s 1s 6 6',
        play: { pad: 'padLong', bass: 'deep', glass: 'frost' } },
      { name: 'frost', bars: 8, level: 0.3, kind: 'calm', chords: '1s 6 4s 5q 1s 6 7 1s',
        play: { pad: 'padBar', bass: 'deep', glass: ['frost2', 'frost'], flute: 'longs', snow: 'snowS', kit: 'tick' } },
      { name: 'crystal', bars: 6, level: 0.5, kind: 'build', chords: '6 7 1 1 4s 5q',
        play: { pad: 'padBar', bass: 'bassH', pulse: 'arp', glass: ['crys', 'crys2', 'crys~'], flute: 'longs2', bow: 'hold', snow: 'snowD', kit: 'tick2' } },
      { name: 'held', bars: 2, level: 0.22, kind: 'break', chords: '5q 5q',
        play: { pad: 'padLong', glass: 'cluster' } },
    ] },
    { name: '冰停', bpm: 96, sections: [
      { name: 'bridge', bars: 2, level: 0.42, kind: 'build', chords: '1s 1s',
        play: { pad: 'padLong', pulse: 'arp8', kit: 'roll', glass: 'crys' } },
      { name: 'drift', bars: 8, level: 0.6, kind: 'build', chords: '1 6 7 1 4 6 5q 1',
        play: { pad: 'padBar', bass: 'bassG', pulse: 'arp8', pat: ['patter', 'patter2'], kit: 'crack', glass: ['frost3', 'frost2'], bow: 'hold', snow: 'snowD' } },
      { name: 'gale', bars: 8, level: 0.8, kind: 'peak', chords: '6 7 1 1 4 5 6 7',
        play: { pad: 'padBar', bass: 'bassR', pulse: 'arp8~', kit: 'gale', flute: 'theme', glass: 'cluster', bell: 'toll', snow: 'snowS' },
        last: { kit: 'fill' } },
      { name: 'silence', bars: 4, level: 0.16, kind: 'break', chords: '6 6 4s 5q',
        play: { pad: 'padLong', bass: 'deep', glass: 'frost' } },
      { name: 'hail', bars: 6, level: 0.86, kind: 'peak', chords: '1 7 6 7 4 5q',
        play: { pad: 'padBar', bass: 'bassR', pulse: 'arp8', pat: ['patter2', 'patter~'], kit: 'hail', flute: 'longs2', high: 'longs2', glass: ['crys', 'crys2~'], snow: 'spray*0.6' },
        last: { kit: 'fill' } },
    ] },
    { name: '霜天', bpm: 112, sections: [
      { name: 'bridge', bars: 2, level: 0.5, kind: 'build', chords: '6 7',
        play: { pad: 'padLong', pulse: 'arp8', kit: 'roll', glass: 'crys2', snow: 'snowD' } },
      { name: 'whiteout', bars: 8, level: 0.88, kind: 'peak', chords: '1 6 7 1 4 5 6 7',
        play: { pad: 'padBar', bass: 'bassR', pulse: 'arp8', pat: ['patter', 'patter2~'], kit: ['gale', 'hail'], flute: 'theme', glass: 'cluster', bow: 'hold', snow: 'snowD' },
        last: { kit: 'fill' } },
      { name: 'clearing', bars: 4, level: 0.22, kind: 'calm', chords: '1s 6 4s 1s',
        play: { pad: 'padLong', bass: 'deep', bell: 'home', glass: [null, 'frost2'] } },
      { name: 'brightest', bars: 10, level: 1, kind: 'peak', chords: '6 7 1 1 4 5 6 7 5q 1',
        play: { pad: 'padBar', bass: 'bassR', pulse: 'arp8~', pat: ['patter2', 'patter'], kit: ['hail', 'gale~'], flute: 'theme^', high: 'theme', glass: ['crys', 'frost3'], bell: 'toll', snow: 'spray*0.7' },
        last: { kit: 'fill' } },
      { name: 'stillair', bars: 4, level: 0.3, kind: 'calm', chords: '6 7 1s 1s',
        play: { pad: 'padLong', bass: 'deep', glass: 'frost', flute: [null, 'hold'] },
        last: { bell: 'end', glass: 'endHi' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
