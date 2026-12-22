/* 《雾中薜荔》 — 山鬼's duel, three movements = her three songs (DESIGN §4.10 §5.6 §6.2). Our own composition.
   D 羽 (D F G A C; chords from D aeolian). Fog you cannot see through: slow, a low bowed drone, a wordless voice that
   comes and goes, a sparse hand drum, muted plucks like footsteps. Motif 「山阿」 (degrees 4 5 1'~ 5 4 =
   A C D(slide) C A): someone on the mountain, looking back. I 披薜荔 66 BPM: the voice alone in the fog.
   II 云容容 80 BPM: the cloud rises — droplets of high zither, a bowed counter-line, the fog clears for a bell.
   III 乘赤豹 112 BPM: the leopard runs — a low galloping pulse under the same melody, the traveller's tune on bells,
   the run, and she is gone with one bell. Owner: composeA. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'shangui', title: '雾中薜荔', kind: 'duel', keeper: 'shangui', gain: -3.0, tail: 5,
  key: { tonic: 2, mode: 'yu' }, humanise: { ms: 8, vel: 0.08 },
  tracks: {
    sig:   { inst: 'zither', stem: 'base', scale: 'penta', base: 50, vel: 0.55, damp: true, gate: 0.95, pan: 0.15, poly: 4 },   // the motif in the base stem: heard before resonance
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 50, vel: 0.58, att: 1.2, rel: 1.6, poly: 8 },
    drone: { inst: 'bowed', stem: 'base', scale: 'penta', base: 38, vel: 0.62, att: 0.8, rel: 1.4, poly: 2, gate: 0.98 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.78, gate: 0.7, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 50, vel: 0.4, damp: true, pan: -0.25, poly: 6, gate: 0.55 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.66, poly: 12 },
    voice: { inst: 'voice', stem: 'lead', scale: 'penta', base: 62, vel: 0.86, pan: 0.05, poly: 2, att: 0.22, rel: 0.6 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 62, vel: 0.6, pan: -0.35, poly: 8 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 86, vel: 0.46, pan: 0.4, poly: 10 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 50, vel: 0.64, pan: -0.1, poly: 4, ring: 1.8 },
    drops: { inst: 'zither', stem: 'shine', scale: 'penta', base: 86, vel: 0.36, pan: 0.5, poly: 8 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 74, vel: 0.42, pan: -0.4, poly: 3, att: 0.5 },
    voice8:{ inst: 'voice', stem: 'shine', scale: 'penta', base: 74, vel: 0.46, pan: 0.35, poly: 2, att: 0.3, rel: 0.7 },
  },
  pats: {
    // --- the voice (8 bars of eighths per pattern pair); rests are part of the song: she comes and goes
    sigI: "4: 4 - 5 - | 1'~ - 5 - | 4 - - - | . . . . ",
    vA: "8: 4 - - - 5 - 1'~ - | - - - - 5 - 4 - | 2 - - - 1 - . . | . . . . . . . .",        // the motif
    vB: "8: 2 - 3 - 4 - - - | 3 - 2 - 1 - - - | - - - - . . . . | . . 5, - 1 - - -",
    vC: "8: 4 - 5 - 2' - 1' - | 5 - - - 4 - 3 - | 2 - - - 1 - - - | . . . . . . . .",
    vD: "8: 1' - 5 - 4 - 2 - | 3 - - - 2 - 1 - | 2 - - - - - - - | . . . . . . . .",
    vE: "8: 4 - 5 - 1'~ - 2' - | 3' - - - 2' - 1' - | 5 - 4 - 2' - 1' - | - - - - . . . .",    // the cry (II, III)
    vF: "8: 3' - 2' - 1' - 5 - | 4 - - - 2 - 4 - | 1 - - - - - - - | . . . . . . . .",
    hum: "4: 4 - - - | 5 - 1'~ - | 5 - 4 - | - - - -",                                       // the motif slow (end)
    ans: "8: . . . . . . . . | . . . . . . . . | . . . . 5, 1 2 4 | . . . . 3 2 1 .",           // zither, in the rests
    ans2: "8: . . . . . . . . | . . . . . . . . | . . . . 1 2 4 5 | . . . . 4 2 1 5,",
    // --- base
    padBar: '1: c', padHalf: '2: c c', drone2: '4: 1 - - - | - - - - ', drone5: '4: 1 - - - | 4, - - - ',
    bassW: '1: 1', bassI: '8: 1 - - - . . 1 3',
    gallop: '16: 1 . . 1 . . 1 . 1 . . 1 . . 3 .', gallop2: '16: 1 . . 1 . . 3 . 1 . . 4 . . 3 .',   // the leopard (3+3+2)
    steps: '4: 1 . 3 .', steps2: '4: 1 3 4 3', stepsE: '8: 1 . 3 4 . 3 2 3',
    // --- drums: sparse in the fog, the leopard's gallop in III (f = frame drum)
    fog1: '4: h . . . | . . g . ', fog2: '8: h . . g . . t . | . . g . h . . .',
    mist: '8: h . g . t . g . | h . g g t . . g', mist2: '16: h . . g . . t . h . g . t . g g',
    run: '16: F . . f . . F . f . . f . . F .', run2: '16: F . s f . s F . f s . f . s F s', run3: '16: F . h f . h F h f . h f H h F h',
    fill: '16: h . t . h t h . f . f . F f F .', roll: '16: f . . f . . f . f . . f . f f F .',
    // --- bells and shine
    stars: "4: 5 . . . | . . 1' . | . . . . | 4 . . .", stars2: "8: . . 5 . . 1' . . | . 4 . . 5 . . .",
    drip: "16: 1' . . . . . 4 . . . . . 5 . . . | . . 2' . . . . . 1' . . . . . . .", drip2: "16: 5 . . 1' . . 4 . . . 2' . . 1' . . | 5 . . 4 . . . . 1' . . 5 . . . .",
    rain: "16: 1' . 5 . 4 . 5 . 1' . 2' . 1' . 5 . | 4 . 2 . 4 . 5 . 4 . 2 . 1 . . .", rain2: "16: 2' . 1' . 5 . 1' . 2' . 3' . 2' . 1' . | 5 . 4 . 5 . 1' . 5 . 4 . 2 . . .",   // the cloud's droplets (II)
    counter: "4: 1' - - - | 5 - - - | 4 - 5 - | 4 - - - ", counter2: "4: 2' - 1' - | 5 - - - | 4 - - - | 2 - - - ",
    toll: '1: 1', toll4: '4: 1 . . . | . . . . | . . . . | . . . . ',
    home: "4: 1 - 2 3 | 5 - - - | 4 - 5 - | 4 - - - ",                      // the traveller's tune, then her motif's tail
    end: '1: 1', endHi: "1: 1'",
  },
  movements: [
    { name: '披薜荔', bpm: 66, sections: [
      { name: 'fog', bars: 4, level: 0.15, kind: 'calm', chords: '1 1 6 1',
        play: { pad: 'padBar', drone: 'drone2', pulse: ['steps*0.8', 'steps2*0.6', 'steps2*0.6', 'steps2*0.65'], sig: 'sigI', kit: 'fog1', chime: 'stars', bell: 'toll4' } }, // [audio] 6d: a soft pulse on every beat from bar 2 (the fog stays)
      { name: 'voice', bars: 8, level: 0.35, kind: 'calm', chords: '1 6 4 1 1 3 6 1',
        play: { pad: 'padBar', drone: 'drone2', pulse: 'steps2*0.75', bass: 'bassW', kit: 'fog2', voice: ['vA', 'vB'], zith: ['ans', 'ans2'], chime: 'stars2' } }, // [audio] 6d
      { name: 'thicken', bars: 4, level: 0.52, kind: 'build', chords: '4 4 1 6',
        play: { pad: 'padBar', drone: 'drone5', pulse: 'steps2', bass: 'bassI', kit: 'mist', voice: ['vC'], bow: 'counter', drops: 'drip*0.7', chime: 'stars' },
        last: { kit: 'fill' } },
    ] },
    { name: '云容容', bpm: 80, sections: [
      { name: 'bridge', bars: 2, level: 0.4, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.7', drone: 'drone2', kit: 'roll', pulse: 'steps2', drops: 'drip*0.6' } },
      { name: 'mist', bars: 8, level: 0.62, kind: 'build', chords: '1 6 4 1 3 4 4 1',
        play: { pad: 'padBar', drone: 'drone2', bass: 'bassI', pulse: 'stepsE', kit: ['mist', 'mist2'], voice: ['vD', 'vA@1'], zith: ['ans2', 'ans~'], drops: ['rain', 'drip2', 'rain2', 'drip~'], chime: 'stars2', bow: [null, null, null, null, 'counter2'] } },
      { name: 'clearing', bars: 2, level: 0.18, kind: 'break', chords: '4 4',
        play: { pad: 'padBar*0.7', drone: 'drone2*0.8', bell: 'toll4', chime: [null, 'stars*0.6'] } },
      { name: 'cloud', bars: 8, level: 0.8, kind: 'peak', chords: '1 6 4 4 1 3 6 1',
        play: { pad: 'padHalf', drone: 'drone5', bass: 'bassI', pulse: 'stepsE~', kit: ['mist2', 'mist2~'], voice: ['vE', 'vF'], voice8: [null, null, null, null, 'vF'], zith: ['ans', 'ans2'], drops: ['rain', 'rain2', 'rain~', 'rain2~'], bow: ['counter', 'counter2'], chime: 'stars2~', bell: [null, null, null, 'toll4'] },
        last: { kit: 'fill' } },
    ] },
    { name: '乘赤豹', bpm: 112, sections: [
      { name: 'bridge', bars: 2, level: 0.5, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', drone: 'drone2', bass: 'gallop', sig: 'sigI', kit: 'run' } },
      { name: 'leopard', bars: 8, level: 0.8, kind: 'peak', chords: '1 6 4 1 1 3 6 1',
        play: { pad: 'padBar', drone: 'drone2', bass: ['gallop', 'gallop2'], kit: ['run', 'run2'], voice: ['vA', 'vB'], zith: ['ans2', 'ans'], chime: 'stars2', bow: [null, null, null, null, 'counter'] } },
      { name: 'ridge', bars: 8, level: 0.88, kind: 'peak', chords: '4 4 1 6 4 4 6 1',
        play: { pad: 'padHalf', drone: 'drone5', bass: ['gallop2', 'gallop~'], kit: ['run2', 'run3'], voice: ['vC', 'vE'], voice8: ['vC', 'vE'], drops: 'drip2', bow: 'counter2', chime: 'stars~' },
        last: { kit: 'fill' } },
      { name: 'breath', bars: 2, level: 0.15, kind: 'break', chords: '1 1',
        play: { pad: 'padBar*0.7', drone: 'drone2*0.8', chime: [null, 'toll*0.6'] } },
      { name: 'home', bars: 4, level: 0.4, kind: 'calm', chords: '1 6 4 1',
        play: { pad: 'padBar', drone: 'drone2', bass: [null, null, 'gallop*0.6', 'gallop2*0.7'], pulse: 'steps', bell: 'home', chime: 'stars' } },
      { name: 'run', bars: 6, level: 1, kind: 'peak', chords: '1 3 4 4 6 1',
        play: { pad: 'padHalf', drone: 'drone5', bass: ['gallop', 'gallop2~'], kit: ['run3', 'run2~'], voice: ['vE', 'vF@1'], voice8: ['vE', 'vF@1'], zith: ['ans', 'ans2'], drops: ['drip', 'drip2~'], bow: 'counter', bell: 'toll4', chime: 'stars2' },
        last: { kit: 'fill' } },
      { name: 'gone', bars: 2, level: 0.25, kind: 'calm', chords: '1 1',
        play: { pad: 'padBar', drone: 'drone2', voice: 'hum', kit: 'fog1' },
        last: { bell: 'end', chime: 'endHi', drops: 'endHi', voice: null, kit: null, pad: 'padBar', drone: 'toll' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
