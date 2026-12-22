/* 《千柱风袋》 — 风伯's duel, three movements = his three songs (DESIGN §4.10 §5.6 §6.2). Our own composition.
   E 羽 (E G A B D; chords from E aeolian). The wind changes direction: the pipes play phrases of 7 and 5 beats laid
   over the 4/4 bar, swell and are cut off; a big frame drum; the lulls are real silences (only the air left).
   Motif 「起风」 (degrees 5, 1 2 4 = D E G B, the B swelled and cut). I 起风 104 BPM: single gusts between stone
   pillars. II 穿柱 126 BPM: the low wind — frame drum and bass in 2+2+3, the gusts veer. III 风袋 144 BPM: the bag
   is opened — shaker, chimes and the pipes an octave up, a lull, the traveller's tune on bells, the storm, a last
   gust cut off by the bell. Owner: composeA. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'fengbo', title: '千柱风袋', kind: 'duel', keeper: 'fengbo', gain: -5.3, tail: 5,
  key: { tonic: 4, mode: 'yu' }, humanise: { ms: 7, vel: 0.08 },
  tracks: {
    sig:   { inst: 'zither', stem: 'base', scale: 'penta', base: 52, vel: 0.55, damp: true, gate: 0.95, pan: 0.15, poly: 4 },   // the motif in the base stem: heard before resonance
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 52, vel: 0.56, att: 0.9, rel: 1.0, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 31, vel: 0.78, gate: 0.8, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 55, vel: 0.4, damp: true, pan: -0.3, poly: 6, gate: 0.5 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.72, poly: 12 },
    reed:  { inst: 'reed', stem: 'lead', scale: 'penta', base: 64, vel: 0.7, pan: 0.1, poly: 2, att: 0.22, rel: 0.05, gate: 0.97 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 64, vel: 0.62, pan: -0.35, poly: 8 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 88, vel: 0.5, pan: 0.4, poly: 10 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 64, vel: 0.62, pan: -0.1, poly: 4, ring: 1.5 },
    reed8: { inst: 'reed', stem: 'shine', scale: 'penta', base: 76, vel: 0.45, pan: -0.3, poly: 2, att: 0.3, rel: 0.05, gate: 0.97 },
    whist: { inst: 'flute', stem: 'shine', scale: 'penta', base: 88, vel: 0.36, pan: 0.45, poly: 2 },
    glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: 100, vel: 0.24, pan: -0.5, poly: 6, ring: 0.6 },
  },
  pats: {
    // --- the gusts: 7-beat and 5-beat phrases (eighths), swell then cut
    sigI:   "8: 5, 1 2 4 - - - - | - - . . . . . . | . . . . . . . . | . . . . . . . .",
    gust:   "8: 5, 1 2 4 - - - - - - . . . .",                  // the motif: D E G B~ (7 beats)
    gust2:  "8: 5, 1 2 5 - - - 4 - 2 . . . .",                  // (7)
    gust3:  "8: 1' - 5 4 - - 2 - 1 - - . . .",                  // the gust falls (7)
    gust4:  "8: 2 4 5 1' - - - - 2' - 1' . . .",                // the gust climbs (7)
    five:   "8: 4 5 1' - - - . 5 4 .",                          // (5)
    five2:  "8: 2 3 4 - 2 - 1 - . .",                           // (5)
    five3:  "8: 1' 2' 3' - - 2' 1' - . .",                      // (5)
    turn:   "8: 4 - 2 - 1 - 5, - 1 - - - - - - .",              // the wind turns back (8)
    // --- base
    padBar: '1: c', padHalf: '2: c c', padSoft: '1: c',
    bassW: '1: 1', bassI: '8: 1 - - - . . 1 3',
    low7: '8: 1 - - . 1 - - . 1 - . 3 1 .',                    // 2+2+3 under the bar (7)
    low7b: '8: 1 - - . 3 - - . 1 - . 4 3 .',
    low5: '8: 1 - . 3 . 1 - . 4 .',                             // 2+3 (5)
    arp: '8: 1 3 4 3 2 3 4 3', arpS: '4: 1 3 4 3', osti7: '8: 1 3 4 1 3 4 1 3 2 3 4 2 3 4', osti5: '8: 1 3 4 1 3 2 3 4 3 2',   // the base carries the uneven wind too (7 / 5 beats)
    // --- drums (f = big frame drum)
    beat4: '8: F . h . f . h .', beat4b: '8: F . h g f . h h',
    kit7: '8: F . h . F . h . F . h . h h',                     // 2+2+3 (7)
    kit7b: '8: F . h s F . h s F . h s H h',
    kit7L: '8: F . f h F . f h F . f . F f', kit7L2: '8: F f . h F f . h F . f h F F',   // the low wind (II)
    low7r: '16: 1 . 1 . . . 3 . 1 . 1 . . . 3 . 1 . 1 . 3 . 4 . 3 . 1 .',
    drive: '16: F . s . h . s s F . s . h . s s', drive2: '16: F . s s H . s s f . s s H s s s',
    storm: '16: F s s h H s F s f s s h H s H s', storm7: '8: F s H s F s H s F s H s H H',
    fill: '16: h . h . F . h h F . F . F F F .', roll: '16: f . . . f . . . f . f . f f F .',
    boom: '4: F . . . | . . . . ', cut: '4: F . . .',
    // --- bells and shine
    stars7: "8: 5 . . 1' . . . 4 . . . . 2' .", stars: "4: 5 . . . | . . 1' . | . . . . | 4 . . .",
    swirl5v: "16: 1, 2, 4, 5, 1 5, 4, 2, 4, 5, 1 2 1 5, 4, 2, 1, . . .",
    swirl: "16: 1 2 4 5 1' 5 4 2 1 2 4 5 1' 2' 1' 5", swirl5: "16: 1 2 4 5 1' 5 4 2 4 5 1' 2' 1' 5 4 2 1 . . .",
    whoosh: '4: 1~ - - - | 3~ - - -', whoosh2: '4: . . 2~ - | - - 4~ -',
    toll: '1: 1', toll2: '2: 1 .',
    home: "4: 1 - 2 3 | 5 - - - | 4 - - 2 | 1 - - -",          // the traveller's tune, then the gust's tail
    end: '1: 1', endHi: "1: 1'",
  },
  movements: [
    { name: '起风', bpm: 104, sections: [
      { name: 'still', bars: 4, level: 0.15, kind: 'calm', chords: '1 1 6 7',
        play: { pad: 'padBar*0.7', bass: 'bassW*0.7', sig: 'sigI', kit: 'boom', reed: [null, null, 'gust'], chime: 'stars' } },
      { name: 'gusts', bars: 7, level: 0.38, kind: 'calm', chords: '1 7 6 7 1 4 5',
        play: { pad: 'padBar', bass: 'bassW', pulse: 'osti7*0.8', kit: 'beat4', reed: ['gust', 'gust2', 'gust3', 'gust~'], chime: 'stars7', whist: [null, null, null, 'whoosh'] } },
      { name: 'lull', bars: 2, level: 0.08, kind: 'break', chords: '6 6',
        play: { pad: 'padSoft*0.35' } },
      { name: 'swell', bars: 8, level: 0.6, kind: 'build', chords: '1 6 7 5 1 6 4 5',
        play: { pad: 'padBar', bass: 'bassI', pulse: 'osti5', kit: ['beat4', 'beat4b'], reed: ['five', 'five2', 'five~', 'five2@1'], zith: [null, null, null, null, 'swirl5*0.8'], chime: 'stars7', reed8: [null, null, null, null, 'gust4'], glint: 'stars*0.7' },
        last: { kit: 'fill' } },
      { name: 'gale', bars: 3, level: 0.7, kind: 'peak', chords: '6 7 1',
        play: { pad: 'padHalf', bass: 'low7', pulse: 'osti7', kit: 'kit7', reed: 'gust4', reed8: 'gust4', chime: 'stars7' },
        last: { kit: 'cut' } },
    ] },
    { name: '穿柱', bpm: 126, sections: [
      { name: 'bridge', bars: 2, level: 0.45, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', kit: 'roll', bass: 'low7', sig: 'gust' } },
      { name: 'pillars', bars: 7, level: 0.62, kind: 'build', chords: '1 1 7 7 6 6 7',
        play: { pad: 'padBar', bass: ['low7', 'low7b'], pulse: 'osti7', kit: ['kit7L', 'kit7L2'], reed: ['gust', 'gust3', 'gust2', 'gust3~'], chime: [null, null, null, null, 'stars7*0.8'], bell: [null, null, null, 'toll2'] } },
      { name: 'veer', bars: 8, level: 0.78, kind: 'peak', chords: '6 7 1 1 4 5 6 7',
        play: { pad: 'padHalf', bass: ['low5', 'low7r'], pulse: 'osti5~', kit: ['kit7L', 'kit7L2~'], reed: ['five', 'five3', 'five2', 'five~'], zith: ['swirl5v', 'swirl5v~'], reed8: [null, null, null, null, 'five3'], whist: 'whoosh2' },
        last: { kit: 'fill' } },
      { name: 'lull', bars: 2, level: 0.1, kind: 'break', chords: '4 4',
        play: { pad: 'padSoft*0.35', chime: [null, 'toll*0.6'] } },
      { name: 'gale', bars: 8, level: 0.9, kind: 'peak', chords: '1 7 6 7 1 4 5 5',
        play: { pad: 'padHalf', bass: ['low7r', 'low7b'], pulse: 'osti7', kit: ['kit7L2', 'storm7', 'kit7L'], reed: ['gust4', 'gust2@1', 'gust3', 'gust4~'], reed8: [null, null, null, null, 'gust3', 'gust4~'], chime: 'stars7*0.8', bell: 'toll2' },
        last: { kit: 'fill' } },
      { name: 'eye', bars: 5, level: 0.4, kind: 'calm', chords: '6 6 4 4 5',
        play: { pad: 'padBar', bass: 'bassW', pulse: 'arpS', kit: [null, 'beat4*0.7'], reed: ['turn'], chime: 'stars' },
        last: { kit: 'cut' } },
    ] },
    { name: '风袋', bpm: 144, sections: [
      { name: 'bridge', bars: 2, level: 0.55, kind: 'build', chords: '6 7',
        play: { pad: 'padBar*0.6', kit: 'roll', bass: 'low5', sig: 'gust@1', glint: 'swirl*0.6' } },
      { name: 'open', bars: 8, level: 0.8, kind: 'peak', chords: '1 6 7 5 1 6 4 5',
        play: { pad: 'padHalf', bass: 'bassI', pulse: 'osti5', kit: ['drive2', 'drive2~'], reed8: ['five', 'five3', 'five~', 'five2@2'], zith: ['swirl5', 'swirl5~'], chime: 'swirl*0.7', whist: 'whoosh', glint: 'stars7' } },
      { name: 'whirl', bars: 7, level: 0.86, kind: 'peak', chords: '1 7 6 7 1 4 5',
        play: { pad: 'padHalf', bass: ['low7', 'low7b'], pulse: 'osti7', kit: ['storm7', 'kit7b'], reed: ['gust', 'gust2', 'gust3', 'gust4'], reed8: ['gust~', 'gust2~', 'gust3~', 'gust4~'], chime: 'stars7', glint: 'swirl~*0.5' },
        last: { kit: 'cut' } },
      { name: 'lull', bars: 2, level: 0.1, kind: 'break', chords: '6 6',
        play: { pad: 'padSoft*0.35' } },
      { name: 'home', bars: 4, level: 0.32, kind: 'calm', chords: '1 7 4 1',
        play: { pad: 'padBar', bass: 'bassW', bell: 'home', chime: [null, 'toll*0.7', null, 'toll*0.7'], kit: [null, null, 'beat4*0.6', 'beat4b*0.7'] } },
      { name: 'storm', bars: 10, level: 1, kind: 'peak', chords: '1 6 7 5 1 6 4 5 6 7',
        play: { pad: 'padHalf', bass: ['low7', 'low7b', 'low5'], pulse: 'osti7', kit: ['storm', 'storm7', 'drive2'], reed: ['gust4', 'five3', 'gust2@1', 'five', 'gust~'], reed8: ['gust4', 'five3', 'gust2@1', 'five', 'gust~'], zith: ['swirl5', 'swirl5~'], chime: 'swirl*0.6', bell: 'toll2', whist: 'whoosh2', glint: 'stars7' },
        last: { kit: 'fill' } },
      { name: 'last', bars: 3, level: 0.3, kind: 'calm', chords: '1 6 1',
        play: { pad: 'padBar', bass: 'bassW', reed: 'gust', kit: 'boom' },
        last: { bell: 'end', chime: 'endHi', kit: 'cut', glint: 'endHi', reed: null, pad: 'padBar', bass: 'bassW' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
