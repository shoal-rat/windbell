/* Practice pieces at three tempi — each walks calm → build → peak → break → peak, so a keeper shows every pattern
   family, and loops back to its start. Our own compositions; each has its own motif. Owner: compose.
   practice-90 《晴川》 F 宫 · practice-120 《竹影》 E 羽 · practice-150 《流星》 G 羽 */
(function (root) {
'use strict';
const WB = root.WB;

const COMMON = {
  padBar: '1: c', padHalf: '2: c c', bassW: '1: 1', bassD: '8: 1 - - 1 . 1 3 -', bassR: '16: 1 . . 1 . . 1 . 1 . . 1 . 3 4 .', bassH: '4: 1 - 3 -',
  arpQ: '4: 1 3 4 3', arpE: '8: 1 3 4 3 2 3 4 3', osti: '16: 1 . 3 . 4 . 3 1 . 1 3 . 4 . 5 .',
  soft: '8: h . . g h . t .', mid: '16: H . s . g . s . h . s . t . s s', full: '16: K+H . s . H . s K . K s . H . s s',
  full2: '16: K+H . s b H . s K+b . K s b H . H+s s', drive: '16: K+H s s b H+b s K s K+b s s b H+b s H+t t',
  fill: '16: H . t . H t H . t t H t K . K K', tick: '4: b . p .',
  stars: '4: 5 . . . | . . 1\' . | . . . . | 4 . . .', stars2: '8: . . 5 . . 1\' . . | . 4 . . 5 . . .',
  shimmer: '16: 1 3 5 1\' 3 5 1\' 3 5 1\' 3\' 5\' 3\' 1\' 5 3', glimmer: '8: 1 3 5 1\' 5 3 1 3', toll: '1: 1',
};
const TRACKS = (o) => ({
  pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: o.low + 12, vel: 0.55, att: 0.6, rel: 1.2, poly: 8 },
  bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: o.low - 7, vel: 0.72, gate: 0.85, poly: 2 },
  pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: o.low + 19, vel: 0.42, damp: true, pan: -0.25, poly: 6, gate: 0.6 },
  kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.68, poly: 12 },
  lead:  { inst: o.leadInst, stem: 'lead', scale: 'penta', base: o.top, vel: 0.68, pan: 0.15, poly: 4 },
  riff:  { inst: 'zither', stem: 'lead', scale: 'penta', base: o.top - 12, vel: 0.6, pan: -0.3, poly: 8 },
  chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: o.top + 12, vel: 0.5, pan: 0.35, poly: 10 },
  bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: o.low + 24, vel: 0.55, pan: -0.1, poly: 3, ring: 1.3 },
  dbl:   { inst: 'flute', stem: 'shine', scale: 'penta', base: o.top + 12, vel: 0.4, pan: -0.2, poly: 3 },
  glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: o.top + 24, vel: 0.26, pan: -0.45, poly: 6, ring: 0.6 },
  bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: o.top - 12, vel: 0.48, pan: 0.35, poly: 3 },
});

function practice(o) {
  const b = o.bars; // [calm, build, peak, break, peak2]
  return {
    id: 'practice-' + o.bpm, title: o.title, kind: 'practice', loop: true, gain: o.gain,
    key: o.key, humanise: { ms: 5, vel: 0.06 }, swing: o.swing || 0,
    tracks: TRACKS(o), pats: Object.assign({}, COMMON, o.pats),
    movements: [{ name: o.title, bpm: o.bpm, sections: [
      { name: 'calm', bars: b[0], level: 0.25, kind: 'calm', chords: o.chA,
        play: { pad: 'padBar', bass: 'bassW', pulse: 'arpQ', kit: o.bpm > 130 ? 'tick' : null, chime: 'stars', riff: 'call' } },
      { name: 'build', bars: b[1], level: 0.55, kind: 'build', chords: o.chB,
        play: { pad: 'padBar', bass: 'bassD', pulse: 'arpE', kit: ['soft', 'mid'], lead: 'theme', chime: 'stars2', bow: [null, null, null, null, 'counter'] },
        last: { kit: 'fill' } },
      { name: 'peak', bars: b[2], level: 0.85, kind: 'peak', chords: o.chA,
        play: { pad: 'padHalf', bass: 'bassR', pulse: 'osti', kit: ['full', 'full2'], lead: ['theme', 'theme~'], riff: 'riff', dbl: [null, null, null, null, 'theme~'], glint: 'shimmer*0.6', bell: 'toll' },
        last: { kit: 'fill' } },
      { name: 'break', bars: b[3], level: 0.28, kind: 'break', chords: o.chC,
        play: { pad: 'padBar', pulse: 'arpQ*0.7', kit: 'tick', lead: 'hold', bell: 'toll', chime: 'stars' } },
      { name: 'peak2', bars: b[4], level: 0.95, kind: 'peak', chords: o.chA,
        play: { pad: 'padHalf', bass: 'bassR', pulse: 'osti~', kit: ['drive', 'full2'], lead: ['theme@1', 'theme~'], riff: 'riff~', dbl: ['theme@1', 'theme~'], bow: 'counter', glint: 'glimmer', chime: 'stars2~' },
        last: { kit: 'fill', lead: 'home', riff: 'home', dbl: 'home' } },
    ] }],
  };
}

WB.music.add(practice({
  bpm: 90, gain: -4.6, title: '晴川', key: { tonic: 5, mode: 'gong' }, low: 41, top: 77, leadInst: 'flute', bars: [4, 6, 8, 4, 6], swing: 0.1,
  chA: '1 1 6 5 3 6 4/5 1', chB: '1 4 6 5', chC: '4 4 2 5',
  pats: {
    theme: '8: 1 - 2 3 5 - 3 2 | 1 - - - 5, - 1 - | 2 - 3 5 1\' - 5 3 | 2 - - - - - . . | 3 - 5 1\' 2\' - 1\' 5 | 3 - 5 - 2 - 3 - | 1 - 2 3 2 - 1 5, | 1 - - - - - . .',
    call: '4: 1 . . 3 | 5 . . . | 2 . 3 . | 5, . . .',
    riff: '16: 1 3 5 3 1\' 5 3 5 2 3 5 3 2\' 1\' 5 3',
    counter: '4: 5 - 3 - | 2 - - - | 3 - 5 - | 1\' - - -',
    hold: '4: 3 - - - | 2 - 1 - | 5, - - - | 1 - - -',
    home: '1: 1',
  },
}));

WB.music.add(practice({
  bpm: 120, gain: -4.3, title: '竹影', key: { tonic: 4, mode: 'yu' }, low: 40, top: 76, leadInst: 'zither', bars: [4, 8, 10, 4, 10],
  chA: '1 6 7 1 4 6 5 1', chB: '1 3 4 5q', chC: '6 6 4 5q',
  pats: {
    theme: '16: 1 . . 2 . . 3 . 4 . . 3 . 2 . . | 1 . . . . . 5, . 1 . 2 . 3 . . . | 4 . . 5 . . 1\' . 2\' . . 1\' . 5 . . | 4 . . . 3 . . . . . . . 2 . 3 .',
    call: '8: 1 . . 3 . . 4 . | 3 . . . . . . .',
    riff: '16: 1\' . 5 4 . 5 1\' . 2\' . 1\' 5 . 4 5 .',
    counter: '2: 5 4 | 3 - | 4 5 | 1\' -',
    hold: '4: 4 - - - | 3 - 2 - | 1 - - - | 5, - - -',
    home: '1: 1',
  },
}));

WB.music.add(practice({
  bpm: 150, gain: -6.2, title: '流星', key: { tonic: 7, mode: 'yu' }, low: 43, top: 79, leadInst: 'flute', bars: [6, 10, 12, 4, 12],
  chA: '1 6 7 1 6 7 5 1', chB: '4 5 6 7', chC: '6 4 5q 5q',
  pats: {
    theme: '8: 1 1 3 4 5 4 3 1 | 2 - 1 - 5, - 1 - | 1 1 3 4 5 1\' 2\' 1\' | 5 - - - 4 - 3 -',
    call: '4: 1 . 3 . | 4 . . . | 5 . 4 . | 3 . . .',
    riff: '16: 1 3 4 5 1\' 5 4 3 1 3 4 5 2\' 1\' 5 4',
    counter: '2: 1\' 5 | 4 3 | 5 - | 4 -',
    hold: '4: 5 - - - | 4 - 3 - | 2 - - - | 1 - - -',
    home: '1: 1',
  },
}));
})(typeof globalThis !== 'undefined' ? globalThis : this);
