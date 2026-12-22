/* 《御沟红叶》 — 题叶人's duel, three movements = her three songs (DESIGN §4.10 §5.6 §6.2). Our own composition.
   G 宫 (G A B D E; chords from G major). Leaves on a stream at dusk: plucked strings in a lilting three-feel
   (every beat split long–short in triplets, a 12/8 sway inside the 4/4 bar), a falling line that the stream keeps
   handing back an octave up — the zither lets it fall, the flute catches it above. Motif 「题叶」 (degrees
   5 4 2 1 5, = E D A G E): a leaf turning down past the bank. I 红叶 76 BPM: the first leaves. II 御沟 88 BPM:
   the channel runs — ripples of high zither, the line handed faster. III 流水 104 BPM: fuller, a bowed
   counter-melody climbing against the falling line, the traveller's tune on bells, the last leaf, a bell. Owner: composeA. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'tiye', title: '御沟红叶', kind: 'duel', keeper: 'tiye', gain: -3.9, tail: 5,
  key: { tonic: 7, mode: 'gong' }, humanise: { ms: 7, vel: 0.08 },
  tracks: {
    sig:   { inst: 'zither', stem: 'base', scale: 'penta', base: 55, vel: 0.55, damp: true, gate: 0.95, pan: 0.15, poly: 4 },   // the motif in the base stem: heard before resonance
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 52, vel: 0.56, att: 0.8, rel: 1.2, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 31, vel: 0.76, gate: 0.8, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 55, vel: 0.42, pan: -0.25, poly: 8, gate: 0.9 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.8, poly: 12 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 67, vel: 0.7, pan: -0.2, poly: 8 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 67, vel: 0.62, pan: 0.25, poly: 3 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 91, vel: 0.46, pan: 0.4, poly: 10 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 55, vel: 0.62, pan: -0.1, poly: 4, ring: 1.5 },
    ripple:{ inst: 'zither', stem: 'shine', scale: 'penta', base: 79, vel: 0.4, pan: 0.45, poly: 10 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 67, vel: 0.46, pan: -0.4, poly: 3, att: 0.35 },
    glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: 103, vel: 0.24, pan: -0.5, poly: 6, ring: 0.6 },
  },
  pats: {
    // --- the falling line (zither) and the catch an octave up (flute, played with ^): two bars each, 12 = triplet eighths
    fallA:  "12: 5 - 4 2 - 1 5, - - - - - | . . . . . . . . . . . .",       // the motif
    catchA: "12: . . . . . . . . . . . . | 5 - 4 2 - 1 5, - - - - -",
    fallB:  "12: 3' - 2' 1' - 5 4 - - 2 - - | . . . . . . . . . . . .",
    catchB: "12: . . . . . . . . . . . . | 3 - 2 1 - 5, 4, - - 5, - -",
    fallC:  "12: 1' - 5 4 - 5 4 - 2 1 - - | 2 - 1 5, - - . . . . . .",
    catchC: "12: . . . . . . . . . . . . | . . . . . . 1 - 2 4 - 5",
    turnD:  "12: 2 - 4 5 - 1' 2' - - 1' - 5 | 4 - 2 1 - - - - - . . .",
    run:    "12: 1' 5 4 2 1 5, 1 2 4 5 4 2 | 1' 5 4 5 4 2 1 2 4 2 1 .",   // II: the channel runs
    last:   "12: 5 - 4 2 - 1 5, - - - - - | - - - - - - . . . . . .",
    // [audio] 6d: a clearer profile — the leaf snaps off the branch (a repeated triplet pickup = the hook), falls a wider
    // range (A5 → D4), and the flute ANSWERS in the second bar with a rising line (a counter-voice, not an echo)
    hookA:  "12: 2' 2' 1' 5 - - 4 - 2 1 - 5, | - - - . . . . . . . . .",
    hookB:  "12: 3' 3' 2' 1' - - 5 - 4 2 - - | 1 - - . . . . . . . . .",
    ansA:   "12: . . . . . . . . . . . . | 5, - 1 2 - 4 5 - - 1' - -",
    ansB:   "12: . . . . . . . . . . . . | 1 - 2 4 - 5 1' - 2' 3' - -",
    // --- base (triplet sway: long–short in every beat)
    padBar: '1: c', padHalf: '2: c c',
    bassW: '1: 1', bassL: '4: 1 . 3 .', bassR: '12: 1 - 3 1 - . 1 - 3 4 - 3', bassR2: '12: 1 - . 1 - 3 1 - 3 4 - 2', bassR3: '12: 1 - 1 3 - 1 1 - 3 4 - 3', bassR4: '12: 1 - 1 1 - 3 4 - 3 1 - 1',
    sway: '12: 1 - 3 4 - 3 2 - 3 4 - 3', sway2: '12: 1 - 3 4 - 2 1 - 3 4 - 3', swayS: '4: 1 3 4 3',
    // --- drums
    lilt: '12: H . . g . h H . . g . t', lilt2: '12: H . g h . g H . g h . t', lilt3: '12: H . s h s g K . s h s t',
    stream: '12: K s g H s g K s g H s t', stream2: '12: K s s H s g K s s H s H',
    deep: '12: K . g K s g K . g K s t', deep2: '12: K s K H s g K . K H s H',   // III: the water deepens
    fill: '12: H . t H . t H t t K . K', roll: '12: k . . k . . k . k k . k',
    // --- bells and shine
    stars: "4: 5 . . . | . . 1' . | . . . . | 4 . . .", stars2: "12: . . . 5 . . . . . 1' . . | . . . 4 . . 5 . . . . .",
    ripple: "12: 1' 5 4 . . . 2' 1' 5 . . . | 4 2 1 . . . 5 4 2 . . .", ripple2: "12: 5 1' 2' 1' 5 4 5 1' 2' 3' 2' 1' | 5 4 2 4 5 1' 2' 1' 5 4 2 1",
    counter: "4: 1 - 2 - | 4 - - - | 5 - 1' - | 2' - - - ", counter2: "4: 4 - 5 - | 1' - - 2' | 3' - 2' - | 1' - - - ",
    toll: '1: 1', toll4: '4: 1 . . . | . . . . | . . . . | . . . . ',
    home: "4: 1 - 2 3 | 5 - - - | 4 - 2 - | 1 - - - ",                // the traveller's tune; the leaf's turn answers it
    end: '1: 1', endHi: "1: 1'",
  },
  movements: [
    { name: '红叶', bpm: 76, sections: [
      { name: 'dusk', bars: 4, level: 0.15, kind: 'calm', chords: '1 6 4 5',
        play: { pad: 'padBar', bass: 'bassW', pulse: 'swayS*0.8', sig: ['fallA', null, null], zith: [null, null, 'fallA'], chime: 'stars', bell: 'toll4' } },
      { name: 'leaves', bars: 8, level: 0.38, kind: 'calm', chords: '1 6 2 5 1 6 4 1',
        play: { pad: 'padBar', bass: 'bassL', pulse: 'sway', kit: 'lilt', zith: ['hookA', 'fallB', 'hookB', 'fallC'], flute: ['ansA', 'catchB^', 'ansB', 'catchC^'], chime: 'stars2' } }, // [audio] 6d hook + answer
      { name: 'eddy', bars: 6, level: 0.55, kind: 'build', chords: '4 5 6 3 4 5',
        play: { pad: 'padBar', bass: 'bassR', pulse: 'sway2', kit: 'lilt2', zith: ['turnD', 'fallB@1', 'turnD~'], flute: ['catchC^', 'catchB^', 'catchA^'], ripple: 'ripple*0.7', chime: 'stars' },
        last: { kit: 'fill' } },
    ] },
    { name: '御沟', bpm: 88, sections: [
      { name: 'bridge', bars: 2, level: 0.42, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', bass: 'bassR', pulse: 'sway', sig: 'fallB', kit: 'roll' } },
      { name: 'channel', bars: 8, level: 0.65, kind: 'build', chords: '1 5 6 3 4 1 2 5',
        play: { pad: 'padBar', bass: 'bassR', pulse: 'sway~', kit: ['lilt2', 'lilt3'], zith: ['hookB', 'fallA', 'hookA', 'turnD'], flute: ['ansB', 'catchA^', 'ansA', 'catchB~^'], /* [audio] 6d */ ripple: ['ripple', 'ripple2'], chime: 'stars2', glint: 'stars*0.7' } },
      { name: 'pool', bars: 2, level: 0.18, kind: 'break', chords: '6 6',
        play: { pad: 'padBar*0.7', pulse: 'swayS*0.6', bell: 'toll4', chime: [null, 'stars*0.6'] } },
      { name: 'rapids', bars: 8, level: 0.82, kind: 'peak', chords: '1 6 4 5 1 6 2 5',
        play: { pad: 'padHalf', bass: 'bassR2', pulse: 'sway2~', kit: ['lilt3', 'stream'], zith: ['run', 'run~'], flute: ['fallA^', 'fallB', 'fallC^', 'turnD^'], ripple: ['ripple2', 'ripple2~'], chime: 'stars2~', glint: 'stars' },
        last: { kit: 'fill' } },
      { name: 'reach', bars: 2, level: 0.5, kind: 'build', chords: '4 5',
        play: { pad: 'padBar', bass: 'bassL', pulse: 'sway', kit: 'lilt', zith: 'catchC', flute: 'fallC^' } },
    ] },
    { name: '流水', bpm: 104, sections: [
      { name: 'bridge', bars: 2, level: 0.55, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', bass: 'bassR2', pulse: 'sway2', kit: 'roll', glint: 'stars' } },
      { name: 'stream', bars: 8, level: 0.82, kind: 'peak', chords: '1 6 2 5 1 6 4 1',
        play: { pad: 'padBar', bass: ['bassR3', 'bassR4'], pulse: 'sway', kit: ['deep', 'deep2'], zith: ['hookA', 'fallB', 'hookB', 'turnD'], flute: ['ansA^', 'catchB^', 'ansB', 'catchA~^'], bow: ['counter', 'counter2'], /* [audio] 6d */ chime: 'stars2' } },
      { name: 'fuller', bars: 8, level: 0.9, kind: 'peak', chords: '4 5 6 3 4 5 1 1',
        play: { pad: 'padHalf', bass: ['bassR4', 'bassR3~'], pulse: 'sway2~', kit: ['deep2', 'deep~'], zith: ['run', 'fallB@1', 'run~', 'turnD'], flute: ['fallB^', 'catchA^', 'fallC^', 'turnD^'], bow: ['counter2', 'counter~'], bell: [null, null, null, 'toll4'] },
        last: { kit: 'fill' } },
      { name: 'breath', bars: 2, level: 0.15, kind: 'break', chords: '6 5',
        play: { pad: 'padBar*0.7', pulse: 'swayS*0.6', chime: [null, 'toll*0.6'] } },
      { name: 'home', bars: 4, level: 0.4, kind: 'calm', chords: '1 6 4 1',
        play: { pad: 'padBar', bass: 'bassL', pulse: 'sway*0.7', bell: 'home', chime: 'stars', kit: [null, null, 'lilt*0.7', 'lilt2*0.7'] } },
      { name: 'flood', bars: 6, level: 1, kind: 'peak', chords: '1 6 2 5 4 1',
        play: { pad: 'padHalf', bass: ['bassR3', 'bassR4'], pulse: 'sway2', kit: ['deep2', 'stream2', 'deep~'], zith: ['hookA', 'hookB', 'run'], flute: ['ansA', 'ansB', 'turnD^'], /* [audio] 6d */ bow: ['counter', 'counter2', 'counter~'], ripple: [null, 'ripple2'], chime: 'stars2', bell: 'toll4' },
        last: { kit: 'fill' } },
      { name: 'lastleaf', bars: 2, level: 0.25, kind: 'calm', chords: '1 1',
        play: { pad: 'padBar', bass: 'bassW', zith: 'last', kit: 'lilt*0.6' },
        last: { bell: 'end', chime: 'endHi', glint: 'endHi', zith: null, kit: null, pad: 'padBar', bass: 'bassW' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
