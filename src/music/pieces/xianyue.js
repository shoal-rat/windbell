/* 《月门更漏》 — 弦月's duel, three movements = her three songs (DESIGN §4.10 §6.2). Our own composition.
   D 羽 (D F G A C; chords from D aeolian). I 初更 96 BPM: lanterns are lit one by one — sparse plucks, the flute
   states the moon-gate theme, the zither answers, a hand drum walks in. II 三更 128 BPM: an ostinato and a
   driving kit with a hard downbeat (the pursuit, 「朱雀追月」), a 4-bar break, the last push.
   III 五更 148 BPM: full ensemble, the theme in octaves, one held breath, the final chorus, a ringing bell. Owner: compose. */
(function (root) {
'use strict';
const WB = root.WB;
const TH = '1 7 3 5 6 3 4/7 1';   // the harmony under the theme

const piece = {
  id: 'xianyue', title: '月门更漏', kind: 'duel', keeper: 'xianyue', gain: -6.2, tail: 5,
  key: { tonic: 2, mode: 'yu' }, humanise: { ms: 6, vel: 0.07 },
  tracks: {
    pad:    { inst: 'pad', stem: 'base', scale: 'chord', base: 50, vel: 0.6, att: 0.7, rel: 1.3, poly: 8 },
    bass:   { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.75, gate: 0.85, poly: 2 },
    pulse:  { inst: 'zither', stem: 'base', scale: 'chord', base: 57, vel: 0.42, damp: true, pan: -0.25, poly: 6, gate: 0.6 },
    kit:    { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.7, poly: 12 },
    flute:  { inst: 'flute', stem: 'lead', scale: 'penta', base: 74, vel: 0.68, pan: 0.15, poly: 3 },
    zith:   { inst: 'zither', stem: 'lead', scale: 'penta', base: 62, vel: 0.66, pan: -0.3, poly: 8 },
    chime:  { inst: 'chime', stem: 'bells', scale: 'penta', base: 86, vel: 0.5, pan: 0.35, poly: 10 },
    bell:   { inst: 'bell', stem: 'bells', scale: 'penta', base: 62, vel: 0.62, pan: -0.1, poly: 4, ring: 1.4 },
    flute8: { inst: 'flute', stem: 'shine', scale: 'penta', base: 86, vel: 0.42, pan: -0.2, poly: 3 },
    bow:    { inst: 'bowed', stem: 'shine', scale: 'penta', base: 62, vel: 0.5, pan: 0.35, poly: 3 },
    glint:  { inst: 'chime', stem: 'shine', scale: 'penta', base: 98, vel: 0.26, pan: -0.45, poly: 6, ring: 0.6 },
  },
  pats: {
    // --- the moon-gate theme (8 bars: call 1–4, answer 5–8) and its pieces
    themeA: '8: 4 - - 5 1\' - 5 4 | 3 - 4 - - - . . | 5 - 1\' 2\' 1\' - 5 4 | 4 - - - - - . .',
    themeB: '8: 4 - 5 1\' 2\' - 3\' 2\' | 1\' - 5 4 3 - 2 - | 3 - 4 5 4 - 3 2 | 1 - - - - - . .',
    themeB2: '8: 4 - 5 1\' 2\' - 3\' 2\' | 1\' - 5 4 3 - 2 - | 3 - 4 5 4 - 5 1\' | 2\' - - - 1\' - - -',
    answer: '8: . . . . . . . . | . . . . 5, 1 2 3 | . . . . . . . . | . . . . 3 2 1 5,',
    answer2: '8: . . . . . . . . | . . . . 2 3 4 5 | . . . . . . . . | . . . . 1\' 5 4 3',
    lantern: '8: 1~ . . . . . . . | . . 4 . . . . . | 5 . . . 4 . . . | 3~ . . . . . 2 .',
    // --- base
    padBar: '1: c', padHalf: '2: c c',
    bassW: '1: 1', bassI: '8: 1 - - - . . 1 3', bassD: '8: 1 - - 1 . 1 3 -', bassR: '16: 1 . . 1 . . 1 . 1 . . 1 . 3 4 .',
    arp: '8: 1 3 4 3 2 3 4 3', arpS: '4: 1 3 4 3',
    osti: '16: 1 . 3 . 4 . 3 1 . 1 3 . 4 . 5 .', osti2: '16: 1 . 3 4 . 3 1 . 2 . 3 4 . 3 2 .',
    // --- drums (kit letters: k low drum, h/t hand drum, g ghost, b/p 梆子, s shaker; UPPER = accent)
    hand1: '8: H . . g h . t .', hand2: '16: H . s . g . s . h . s . t . s s',
    k1: '16: K+H . s . h . s . K . s h t . s s',
    chase: '16: K+H . s . H . s K . K s . H . s s', chase2: '16: K+H . s b H . s K+b . K s b H . H+s s',
    drive: '16: K+H . s s H+b . s K K . s s H+b s H s', drive2: '16: K+H s s b H+b s K s K+b s s b H+b s H+t t',
    fill: '16: H . t . H t H . t t H t K . K K', tick: '4: b . p .', roll: '16: k . k . k k k . k k k k K . K .',
    // --- II: the pursuit
    run: '16: 1\' 5 4 5 1\' 5 4 3 4 3 2 3 4 5 1\' 2\'', run2: '16: 3\' 2\' 1\' 2\' 3\' 2\' 1\' 5 4 5 1\' 5 4 3 2 1',
    cry: '8: 2\' - - - 1\' - 5 - | 4 - - - - - . . | 5 - 1\' - 2\' - 3\' - | 2\' - - - - - . .',
    frag: '8: 4 - - 5 1\' - 5 4 | 3 - - - . . . .',
    hold: '4: 5 - - - | 4 - 3 - | 2 - - - | 1~ - - -',
    // --- bells and shine
    stars: '4: 5 . . . | . . 1\' . | . . . . | 4 . . .', stars2: '8: . . 5 . . 1\' . . | . 4 . . 5 . . .',
    toll: '1: 1', toll4: '4: 1 . . . | . . . . | 4, . . . | . . . .',
    shimmer: '16: 1 3 5 1\' 3 5 1\' 3 5 1\' 3\' 5\' 3\' 1\' 5 3', glimmer: '8: 1 3 5 1\' 5 3 1 3',
    counter: '4: 1\' - 5 - | 4 - - - | 5 - 4 - | 3 - - -', counter2: '4: 3 - 4 - | 5 - - - | 1\' - 2\' - | 1\' - - -',
    end: '1: 1', endHi: '1: 1\'', endK: '1: K+H',
  },
  movements: [
    { name: '初更', bpm: 96, sections: [
      { name: 'lanterns', bars: 4, level: 0.15, kind: 'calm', chords: '1s 1s 6 7',
        play: { pad: 'padBar', zith: 'lantern', bell: 'toll4', chime: 'stars' } },
      { name: 'theme', bars: 8, level: 0.3, kind: 'calm', chords: TH,
        play: { pad: 'padBar', bass: 'bassW', pulse: 'arpS', flute: ['themeA', 'themeB'], zith: ['answer', 'answer2'], chime: 'stars', glint: 'stars2', bow: [null, null, null, null, 'counter'] } },
      { name: 'drum', bars: 8, level: 0.5, kind: 'build', chords: TH,
        play: { pad: 'padBar', bass: 'bassI', pulse: 'arp', kit: 'hand1', zith: ['themeA', 'themeB'], flute: ['answer@2', 'answer2'], chime: 'stars~', flute8: [null, null, null, null, 'themeB'], glint: 'glimmer*0.6' } },
      { name: 'rise', bars: 6, level: 0.65, kind: 'build', chords: '6 7 1 1 6 7',
        play: { pad: 'padBar', bass: 'bassD', pulse: 'arp~', kit: 'hand2', flute: ['cry'], zith: 'answer2~', chime: 'stars2', flute8: 'cry', bow: 'counter2', glint: 'glimmer' },
        last: { kit: 'fill' } },
    ] },
    { name: '三更', bpm: 128, sections: [
      { name: 'bridge', bars: 2, level: 0.45, kind: 'build', chords: '1 1',
        play: { pulse: 'osti', kit: 'roll', bass: 'bassD' } },
      { name: 'pursuit', bars: 8, level: 0.62, kind: 'build', chords: '1 7 6 7',
        play: { pad: 'padBar', pulse: 'osti', bass: 'bassD', kit: 'chase', flute: ['frag', 'frag@1', 'frag~', 'frag@-1'], chime: 'stars2', glint: 'glimmer*0.5' } },
      { name: 'zhuque', bars: 8, level: 0.8, kind: 'peak', chords: '1 6 4 5 1 6 7 7',
        play: { pad: 'padHalf', pulse: 'osti2', bass: 'bassR', kit: 'chase2', zith: ['run', 'run2', 'run~', 'run2~'], flute: 'cry', bell: 'toll', flute8: [null, null, null, null, 'cry~'], glint: 'shimmer*0.7' },
        last: { kit: 'fill' } },
      { name: 'moon', bars: 8, level: 0.75, kind: 'peak', chords: '6 7 1 1 6 7 1 5q',
        play: { pad: 'padBar', pulse: 'osti~', bass: 'bassD', kit: 'chase~', flute: ['themeA', 'themeB2'], zith: ['answer2', 'answer'], chime: 'stars2~', bow: 'counter', glint: 'glimmer' } },
      { name: 'break', bars: 4, level: 0.3, kind: 'break', chords: '4 4 6 5q',
        play: { pad: 'padBar', pulse: 'arpS*0.7', kit: 'tick', flute: 'hold', bell: 'toll', chime: 'stars' } },
      { name: 'push', bars: 8, level: 0.92, kind: 'peak', chords: TH,
        play: { pad: 'padHalf', pulse: 'osti2~', bass: 'bassR', kit: ['drive', 'drive2'], flute: ['themeA', 'themeB'], zith: ['run', 'run2~'], flute8: ['themeA', 'themeB'], bell: 'toll', glint: 'shimmer*0.6', chime: 'stars2' },
        last: { kit: 'fill' } },
    ] },
    { name: '五更', bpm: 148, sections: [
      { name: 'bridge', bars: 2, level: 0.55, kind: 'build', chords: '6 7',
        play: { pulse: 'osti2', kit: 'roll', bass: 'bassR', chime: 'glimmer' } },
      { name: 'dawn', bars: 8, level: 0.82, kind: 'peak', chords: TH,
        play: { pad: 'padBar', pulse: 'osti', bass: 'bassR', kit: 'drive', flute: ['themeA', 'themeB'], zith: ['themeA', 'themeB'], flute8: ['themeA', 'themeB'], bow: ['counter', 'counter2'], chime: 'stars2', glint: 'shimmer*0.5' } },
      { name: 'call', bars: 8, level: 0.85, kind: 'peak', chords: '6 7 1 3 6 7 5q 5',
        play: { pad: 'padHalf', pulse: 'osti2', bass: 'bassD', kit: 'drive2', zith: ['run', 'run2'], flute: ['cry~'], flute8: [null, null, null, null, 'cry'], bell: 'toll', glint: 'glimmer' } },
      { name: 'turn', bars: 8, level: 0.68, kind: 'build', chords: '4 5 6 7 4 5 6 5q',
        play: { pad: 'padBar', pulse: 'arp', bass: 'bassI', kit: 'k1', flute: ['frag@2', 'frag@1', 'frag~', 'hold'], zith: ['answer2', 'answer~'], bow: 'counter2', chime: 'stars~' } },
      { name: 'climb', bars: 8, level: 0.9, kind: 'peak', chords: TH,
        play: { pad: 'padHalf', pulse: 'osti~', bass: 'bassR', kit: ['chase2', 'drive'], flute: ['themeA@1', 'themeB2'], zith: ['run~', 'run2'], flute8: ['themeA@1', 'themeB2'], bow: 'counter~', glint: 'shimmer*0.6', bell: 'toll' },
        last: { kit: 'fill' } },
      { name: 'breath', bars: 2, level: 0.22, kind: 'break', chords: '5q 5q',
        play: { pad: 'padBar', bell: 'toll', chime: 'stars2' } },
      { name: 'chorus', bars: 12, level: 1, kind: 'peak', chords: TH + ' 6 7 5q 1',
        play: { pad: 'padHalf', pulse: 'osti2', bass: 'bassR', kit: ['drive2', 'drive'], flute: ['themeA', 'themeB2', 'cry'], zith: ['themeA', 'themeB2', 'run'], flute8: ['themeA', 'themeB2', 'cry~'], bow: ['counter', 'counter2', 'counter~'], bell: 'toll', glint: 'shimmer*0.7', chime: 'stars2~' },
        last: { kit: 'fill' } },
      { name: 'dawnbell', bars: 4, level: 0.4, kind: 'calm', chords: '6 7 1 1',
        play: { pad: 'padBar', bass: 'bassW', zith: 'lantern', flute: [null, null, 'end^'], kit: [null, null, null, 'endK'] },
        last: { bell: 'end', chime: 'endHi', glint: 'endHi' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
