/* 《狐灯茶话》 — 狐仙's duel, three movements = her three songs (DESIGN §4.10 §5.6 §6.2). Our own composition.
   B 羽 (B D E F♯ A; chords from B aeolian). True and false: a swung tea-house tune on a plucked lead, and every
   phrase is answered a bar late by an echo that is not quite the same (one note bent — the false bullet); false
   endings that stop dead on the wrong chord and start again; the true cadence (sus4 → B) comes only at the very
   end. Motif 「狐步」 (degrees 5 4 5 2' 1' = A F♯ A D B): a step, a hop, landing on the tonic sideways.
   I 茶楼 100 BPM: the teahouse, one echo. II 幻灯 116 BPM: the lanterns multiply — two echoes, high and low.
   III 真身 132 BPM: three voices (her three selves), the traveller's tune on bells, one last trick, then the true
   cadence and a bell. Owner: composeA. */
(function (root) {
'use strict';
const WB = root.WB;

// a 1-bar call → 'call | rest' (the voice) and 'rest | call' (its echo, a bar late)
const REST = ' . . . . . . . . . . . . . . . . ';
const call = (c) => '16: ' + c + ' |' + REST, late = (c) => '16:' + REST + '| ' + c;
const C = {
  c1: "5 . 4 5 . . 2' . 1' . . . 4 . 5 .",          // the motif
  c2: "1' . 2' 1' . 5 . 4 5 . . . 2 . . .",
  c3: "4 . 5 . 1' 2' . 1' 5 . 4 . 2 . 1 .",
  c4: "2' . . 3' 2' . 1' . 5 . . 4 5 . . .",
  c5: "1' 2' 1' 5 4 5 4 2 1 2 4 5 1' . 2' .",
  c6: "5 4 2 4 5 1' 5 4 2' 1' 5 4 5 . . .",
};
const pats = {
  // --- base: oom-pah on a muted zither, sub bass
  padBar: '1: c', padHalf: '2: c c', bassW: '1: 1', bass: '4: 1 . 3 .', bassS: '16: 1 . . 1 . . 3 . 1 . . 3 . 4 3 .', bassS2: '16: 1 . . 1 . 3 . . 1 . 3 4 . . 3 .', bassT: '16: 1 . 1 . 3 . 1 . 1 . 1 . 4 . 3 .', bassT2: '16: 1 . 1 3 . 1 . 3 1 . 1 . 4 3 . 1',   // III: her true weight
  oom: '8: 1 . c . 3 . c .', oom2: '16: 1 . . . c . . c 3 . . . c . c .', oomS: '4: 1 c 3 c',
  // --- drums: teahouse clappers (b/p), hand drum, shaker; swung sixteenths
  tea: '16: H . b p . b H . . b p . H . b .', tea2: '16: H . b p . b H s . b p s H . b p',
  run: '16: K+H . b p s b H s K . p s H b s p', run2: '16: K+H s b p s b H s K+p s p b H s H+b s',
  fill: '16: b p b p H . t . H t H t K . K .', roll: '16: p . b . p . b . p b p b P . B .',
  stop: '4: K+H+B . . .', knock: '4: . . . . | . . . . | . . . . | b . p .',
  // --- lead phrases (the voice + its late echo) and a fast run
  stopL: "4: 1'+5 . . .", stopL2: "4: 2'+5 . . .",
  // --- bells and shine
  stars: "4: 5 . . . | . . 1' . | . . . . | 4 . . .", stars2: "16: . . 5 . . . 1' . . . . . 4 . . . | . . . . 5 . . . . . 2' . . . . .",
  lamps: "16: 1' . 5 . 2' . 1' . 4' . 2' . 1' . 5 .", counter: "4: 1' - 5 - | 4 - - - | 2 - 4 - | 5 - - - ", counter2: "4: 4 - 5 - | 1' - 2' - | 3' - 2' - | 1' - - - ",
  toll: '1: 1', toll4: '4: 1 . . . | . . . . | . . . . | . . . . ',
  home: "4: 1 - 2 3 | 5 - - - | 4 - 5 - | 2' - 1' - ",                  // the traveller's tune, answered by her motif's end
  cad: "4: 4 - 5 - | 1' - - - ", end: '1: 1', endHi: "1: 1'",
};
for (const k of Object.keys(C)) { pats[k] = call(C[k]); pats[k + 'e'] = late(C[k]); }

const piece = {
  id: 'huxian', title: '狐灯茶话', kind: 'duel', keeper: 'huxian', gain: -4.9, tail: 5,
  key: { tonic: 11, mode: 'yu' }, humanise: { ms: 6, vel: 0.08 },
  tracks: {
    sig:   { inst: 'zither', stem: 'base', scale: 'penta', base: 59, vel: 0.55, damp: true, gate: 0.95, pan: 0.15, poly: 4 },   // the motif in the base stem: heard before resonance
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 50, vel: 0.52, att: 0.6, rel: 1.0, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 35, vel: 0.76, gate: 0.7, poly: 2 },
    oom:   { inst: 'zither', stem: 'base', scale: 'chord', base: 50, vel: 0.44, damp: true, pan: -0.2, poly: 8, gate: 0.45 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.72, poly: 14 },
    lead:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 59, vel: 0.74, pan: 0.05, poly: 8 },
    echo:  { inst: 'zither', stem: 'shine', scale: 'penta', base: 71, vel: 0.46, pan: 0.55, poly: 8 },
    echo2: { inst: 'flute', stem: 'lead', scale: 'penta', base: 71, vel: 0.5, pan: -0.55, poly: 3 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 83, vel: 0.46, pan: 0.4, poly: 12 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 59, vel: 0.6, pan: -0.1, poly: 4, ring: 1.5 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 59, vel: 0.44, pan: -0.35, poly: 3, att: 0.3 },
    glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: 95, vel: 0.26, pan: -0.5, poly: 8, ring: 0.6 },
  },
  pats,
  movements: [
    { name: '茶楼', bpm: 100, swing: 0.28, sections: [
      { name: 'door', bars: 4, level: 0.18, kind: 'calm', chords: '1 6 4 5q',
        play: { pad: 'padBar', bass: 'bassW', oom: 'oomS*0.8', sig: ['c1', null, null], kit: 'knock', lead: [null, null, 'c1'], echo: [null, null, 'c1e~'] } },
      { name: 'tea', bars: 8, level: 0.4, kind: 'calm', chords: '1 6 3 7 1 6 4 5q',
        play: { pad: 'padBar', bass: 'bass', oom: 'oom', kit: 'tea', lead: ['c1', 'c2', 'c3', 'c4'], echo: ['c1e~', 'c2e~', 'c3e~', 'c4e~'], chime: 'stars' } },
      { name: 'gossip', bars: 7, level: 0.6, kind: 'build', chords: '4 5 1 6 4 7 5q',
        play: { pad: 'padBar', bass: 'bassS', oom: 'oom2', kit: ['tea2', 'tea'], lead: ['c3', 'c5', 'c2', 'c6'], echo: ['c3e~', 'c5e~', 'c2e~', 'c6e~'], bow: [null, null, null, 'counter'], chime: 'stars2' } },
      { name: 'rush', bars: 4, level: 0.72, kind: 'peak', chords: '1 6 4 5q',
        play: { pad: 'padHalf', bass: 'bassS2', oom: 'oom2~', kit: ['run', 'run2'], lead: ['c5', 'c6@1'], echo: ['c5e~', 'c6e~'], echo2: ['c5e@2', 'c6e~'], glint: 'stars' } },
      { name: 'false', bars: 1, level: 0.22, kind: 'break', chords: '6',
        play: { pad: 'padBar*0.6', kit: 'stop', lead: 'stopL', chime: 'toll' } },
    ] },
    { name: '幻灯', bpm: 116, swing: 0.22, sections: [
      { name: 'bridge', bars: 2, level: 0.45, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', bass: 'bassS', oom: 'oom2', sig: 'c1', kit: 'roll' } },
      { name: 'lanterns', bars: 8, level: 0.68, kind: 'build', chords: '1 6 3 7 1 6 4 5q',
        play: { pad: 'padBar', bass: 'bass', oom: 'oom', kit: ['tea2', 'tea2~'], lead: ['c2', 'c4', 'c1', 'c6'], echo: ['c2e~', 'c4e~', 'c1e~', 'c6e~'], echo2: ['c2e@-1', 'c4e~', 'c1e@2', 'c6e~'], chime: 'lamps*0.7', glint: 'stars2' } },
      { name: 'whirl', bars: 7, level: 0.85, kind: 'peak', chords: '4 5 1 6 4 5 5q',
        play: { pad: 'padHalf', bass: 'bassS2', oom: 'oom2~', kit: ['run', 'run2'], lead: ['c5', 'c3', 'c6', 'c5~'], echo: ['c5e~', 'c3e~', 'c6e~', 'c5e~'], echo2: ['c5e@1', 'c3e~', 'c6e~', 'c5e@-1'], chime: 'lamps', bow: 'counter2', glint: 'stars' } },
      { name: 'false', bars: 1, level: 0.22, kind: 'break', chords: '4',
        play: { pad: 'padBar*0.6', kit: 'stop', lead: 'stopL2', chime: 'toll' } },
      { name: 'aside', bars: 4, level: 0.35, kind: 'calm', chords: '1 6 4 5q',
        play: { pad: 'padBar', bass: 'bassW', oom: 'oomS', kit: 'knock', lead: ['c1', 'c4'], echo: ['c1e~', 'c4e~'] } },
      { name: 'again', bars: 7, level: 0.8, kind: 'peak', chords: '1 6 3 7 4 5 5q',
        play: { pad: 'padHalf', bass: 'bassS', oom: 'oom2', kit: ['run2', 'tea2'], lead: ['c6', 'c2', 'c5', 'c3'], echo: ['c6e~', 'c2e~', 'c5e~', 'c3e~'], echo2: ['c6e~', 'c2e@1', 'c5e~', 'c3e~'], chime: 'stars2', bow: 'counter', glint: 'lamps*0.5' } },
      { name: 'false', bars: 1, level: 0.2, kind: 'break', chords: '6',
        play: { pad: 'padBar*0.6', kit: 'stop', lead: 'stopL', chime: 'toll' } },
    ] },
    { name: '真身', bpm: 132, swing: 0.16, sections: [
      { name: 'bridge', bars: 2, level: 0.55, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', bass: 'bassS2', oom: 'oom2', kit: 'roll', glint: 'stars' } },
      { name: 'three', bars: 8, level: 0.82, kind: 'peak', chords: '1 6 3 7 1 6 4 5q',
        play: { pad: 'padHalf', bass: ['bassT', 'bassT2'], oom: 'oom2', kit: ['run', 'run2'], lead: ['c1', 'c2', 'c3', 'c4'], echo: ['c1e~', 'c2e~', 'c3e~', 'c4e~'], echo2: ['c1e@2', 'c2e~', 'c3e@-1', 'c4e~'], bow: ['counter', 'counter2'], chime: 'stars2' } },
      { name: 'true', bars: 8, level: 0.9, kind: 'peak', chords: '4 5 1 6 4 5 6 5q',
        play: { pad: 'padHalf', bass: ['bassT2', 'bassT~'], oom: 'oom2~', kit: ['run2', 'run~'], lead: ['c5', 'c6', 'c5~', 'c6~'], echo: ['c5e~', 'c6e~', 'c5e~', 'c6e~'], echo2: ['c5e', 'c6e', 'c5e~', 'c6e~'], chime: 'lamps', bow: 'counter2~', glint: 'stars2', bell: [null, null, null, 'toll4'] },
        last: { kit: 'fill' } },
      { name: 'breath', bars: 2, level: 0.15, kind: 'break', chords: '6 6',
        play: { pad: 'padBar*0.7', oom: 'oomS*0.6', chime: [null, 'toll*0.6'] } },
      { name: 'home', bars: 4, level: 0.4, kind: 'calm', chords: '1 6 4 1',
        play: { pad: 'padBar', bass: 'bass', oom: 'oomS', bell: 'home', chime: 'stars', kit: [null, 'knock*0.8', 'tea*0.7', 'tea2*0.7'] } },
      { name: 'finale', bars: 7, level: 1, kind: 'peak', chords: '1 6 3 7 4 5 5q',
        play: { pad: 'padHalf', bass: ['bassT', 'bassT2'], oom: 'oom2', kit: ['run2', 'run', 'run2~'], lead: ['c6', 'c5', 'c1', 'c5~'], echo: ['c6e~', 'c5e~', 'c1e~', 'c5e~'], echo2: ['c6e@1', 'c5e~', 'c1e@2', 'c5e~'], chime: 'lamps', bow: ['counter', 'counter2'], glint: 'stars2', bell: 'toll4' } },
      { name: 'false', bars: 1, level: 0.22, kind: 'break', chords: '6',
        play: { pad: 'padBar*0.6', kit: 'stop', lead: 'stopL', chime: 'toll' } },
      { name: 'cadence', bars: 2, level: 0.3, kind: 'calm', chords: '5q 1',
        play: { pad: 'padBar', bass: 'bassW', oom: 'oomS*0.8', lead: 'cad', kit: 'knock' },
        last: { bell: 'end', chime: 'endHi', glint: 'endHi', lead: 'endHi', oom: null, kit: null, pad: 'padBar', bass: 'bassW' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
