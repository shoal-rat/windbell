/* 《九日》 — 后羿's duel, three movements = his three songs (DESIGN §4.10 §5.6 §6). Our own composition. Owner: composeB.
   F 羽 (F A♭ B♭ C E♭; chords from F aeolian). The archer: war drums, brass-like calls, the hardest and most direct
   piece. His motif is a figure of nine strokes on the war drums; every time it returns it has lost one stroke —
   nine suns, then eight … and the last return is a single stroke: the one sun he left in the sky. Above it the
   horn's call F B♭ C F (1 3 4 1'), a bow drawn and loosed. Both live in the `base` stem (tracks `sun`, `horn`),
   so they are heard from the first bar of a duel, before resonance brings in the other stems.
   I 引弓 120 BPM: nine strokes, then the call alone; the march and the bowstring; the first volley.
   II 九日 138: suns falling one by one — drums at full war, arrows (plucked runs) in the high register; a short
   eclipse where five strokes sound in the dark; the great volley.
   III 落 156: the barrage; a still bar where the traveller's tune rings on a bell; the last stand with the call in
   octaves; the call slows, one stroke, one bell. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'houyi', title: '九日', kind: 'duel', keeper: 'houyi', gain: -5.7, tail: 5,
  key: { tonic: 5, mode: 'yu' }, humanise: { ms: 4, vel: 0.05 },
  reverb: { t60: 2.4, damp: 4600 },
  mix: { drums: { rev: 0.18, width: 0.9 }, lead: { rev: 0.32 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 53, vel: 0.45, att: 0.8, rel: 1.2, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 29, vel: 0.8, gate: 0.8, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 53, vel: 0.42, pan: -0.25, poly: 6, damp: true, gate: 0.45 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.54, poly: 14 },
    sun:   { inst: 'handdrum', stem: 'base', scale: 'kit', vel: 0.6, poly: 6 },
    horn:  { inst: 'horn', stem: 'base', scale: 'penta', base: 53, vel: 0.85, pan: 0.1, poly: 3 },
    arrow: { inst: 'zither', stem: 'lead', scale: 'penta', base: 65, vel: 0.56, pan: -0.3, poly: 8 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 65, vel: 0.75, pan: -0.1, poly: 4, ring: 1.3 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 89, vel: 0.44, pan: 0.35, poly: 8 },
    horn2: { inst: 'horn', stem: 'shine', scale: 'penta', base: 65, vel: 0.5, pan: -0.25, poly: 3 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 53, vel: 0.48, pan: 0.35, poly: 3 },
    glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: 101, vel: 0.24, pan: -0.45, poly: 6, ring: 0.6 },
  },
  pats: {
    // --- the nine suns: one stroke fewer at every return (W low war drum, X high war drum)
    sun9: '16: W . X . W . X X . W . X . W W .', sun8: '16: W . X . W . X X . W . X . W . .',
    sun7: '16: W . X . W . X . . W . X . W . .', sun6: '16: W . X . W . X . . W . . . W . .',
    sun5: '16: W . . . W . X . . W . . . W . .', sun4: '16: W . . . W . . . . W . . . W . .',
    sun3: '16: W . . . W . . . . W . . . . . .', sun2: '16: W . . . . . . . . W . . . . . .',
    sun1: '16: W . . . . . . . . . . . . . . .',
    // --- drums
    march: '16: W . s . H . s . W . W . H . s s', march2: '16: W . s . H . s X W . W . H . X s',
    war: '16: W . s X H . s . W . X s H . X s', war2: '16: W s s X H s s X W . X s H X W X',
    fill: '16: X . X . W X W . X X W X W W W W', roll: '16: w . w . w w w . w w w w W . W .',
    // --- the call and the song of the bow
    call: "8: 1 . 3 4 1' - - - | . . . . . . . .", call2: "8: 4 . 5 1' 2' - 1' - | 4 - - - . . . .",
    answer: "8: . . . . 1' 5 4 3 | 1 - - - . . . .", callSlow: "4: 1 - 3 4 | 1' - - - | 4 - 3 - | 1 - - -",
    theme: "8: 1 - 3 4 1' - - - | 2' - 1' 5 4 - - - | 4 - 5 1' 2' - 4' - | 3' - - - - - . . | 1' - 5 4 5 - 4 3 | 1 - 3 - 4 - - - | 5 - 4 3 4 - 5 4 | 1 - - - - - . .",
    longH: "2: 1' - 4 -",
    // --- arrows (plucked runs, high)
    arrows: "16: 4 . 1' . 4 1' 2' . 4 . 1' . 2' 4' 2' .", arrows2: "16: 1' 2' 4' . 1' 2' 4' . 2' 4' 5' . 4' 2' 1' .",
    // --- base
    padBar: '1: c', padLong: '2: c -', drone: '2: 1 -', bassM: '8: 1 . 1 . 1 . 1 .', bassD: '16: 1 . 1 1 . 1 1 . 1 . 1 1 . 3 4 .',
    string: '16: 1 . 1 . 2 . 1 . 1 . 1 . 3 . 2 .', string2: '16: 1 1 . 1 1 . 1 . 1 1 . 1 2 . 3 .',
    bowUp: '2: 1 - 2 - 3 - 4 -', bowUp2: "2: 3 - 4 - 5 - 1' -",
    // --- bells
    toll: '1: 1', toll2: '2: 1 .', sparks: "8: . 4 . . 1' . . . | . . 2' . . 4 . .", spray: "16: 1' 4 2' 1' 4' 2' 1' 4 1' 2' 4' 5' 4' 2' 1' 4",
    home: '4: 1 - 2 3 | 5 - - - | 3 - 2 1 | 2 - - -',   // the world's tune (home-night `theme`), quoted once
    end: '1: 1', endHi: "1: 1'",
  },
  movements: [
    { name: '引弓', bpm: 120, sections: [
      { name: 'draw', bars: 4, level: 0.2, kind: 'calm', chords: '1 1 6 7',
        play: { pad: 'padLong', bass: 'drone', sun: ['sun9', null, null, null], horn: [null, 'call', null, 'call2'] } },
      { name: 'aim', bars: 8, level: 0.5, kind: 'build', chords: '1 6 7 1 4 5 6 7',
        play: { pad: 'padBar', bass: 'bassM', pulse: 'string', kit: ['march', 'march2'], horn: ['call', 'answer', 'call2', 'answer'], bow: 'bowUp', chime: 'sparks' } },
      { name: 'loose', bars: 10, level: 0.75, kind: 'peak', chords: '1 7 6 7 4 5 6 7 1 1',
        play: { pad: 'padBar', bass: 'bassD', pulse: 'string2', kit: ['war', 'march2'], horn: 'theme', horn2: [null, null, null, null, 'call2', 'answer'], bell: 'toll' },
        last: { kit: null, sun: 'sun8' } },
      { name: 'breath', bars: 2, level: 0.3, kind: 'break', chords: '5q 5q',
        play: { pad: 'padLong', bass: 'drone', horn: 'longH', bell: 'toll2' } },
    ] },
    { name: '九日', bpm: 138, sections: [
      { name: 'bridge', bars: 2, level: 0.5, kind: 'build', chords: '1 1',
        play: { sun: ['sun7', null], kit: [null, 'roll'], bass: 'bassM', pulse: 'string' } },
      { name: 'suns', bars: 8, level: 0.82, kind: 'peak', chords: '1 6 7 1 4 5 6 7',
        play: { pad: 'padBar', bass: 'bassD', pulse: 'string2', kit: ['war2', 'war'], horn: 'theme', horn2: [null, null, null, null, 'theme'], arrow: ['arrows2', 'arrows'], glint: 'spray*0.6' },
        last: { kit: null, sun: 'sun6' } },
      { name: 'glare', bars: 8, level: 0.64, kind: 'build', chords: '6 7 1 1 6 7 4 5',
        play: { pad: 'padBar', bass: 'bassM', pulse: 'string', kit: ['march2', 'march~'], horn: ['call2', 'answer', 'call', 'answer~'], bow: ['bowUp', 'bowUp2'], chime: 'sparks' } },
      { name: 'eclipse', bars: 4, level: 0.22, kind: 'break', chords: '6 6 4 5q',
        play: { pad: 'padLong', bass: 'drone', sun: ['sun5', null, null, null], horn2: [null, 'longH'] } },
      { name: 'volley', bars: 10, level: 0.92, kind: 'peak', chords: '1 7 6 7 4 5 6 7 5q 5',
        play: { pad: 'padBar', bass: 'bassD', pulse: 'string2', kit: ['war2', 'war~'], horn: ['theme'], horn2: ['call2', 'answer'], arrow: ['arrows', 'arrows2~'], bell: 'toll', glint: 'spray*0.6', bow: 'bowUp2' },
        last: { kit: 'fill' } },
    ] },
    { name: '落', bpm: 156, sections: [
      { name: 'bridge', bars: 2, level: 0.55, kind: 'build', chords: '6 7',
        play: { sun: ['sun4', null], kit: [null, 'roll'], bass: 'bassM', pulse: 'string2', chime: 'sparks' } },
      { name: 'barrage', bars: 8, level: 0.9, kind: 'peak', chords: '1 6 7 1 4 5 6 7',
        play: { pad: 'padBar', bass: 'bassD', pulse: 'string2', kit: ['war2', 'war2~'], horn: 'theme', horn2: 'theme', arrow: ['arrows2', null], bell: 'toll2' },
        last: { kit: null, sun: 'sun3' } },
      { name: 'still', bars: 4, level: 0.24, kind: 'calm', chords: '6 7 1 1',
        play: { pad: 'padLong', bass: 'drone', bell: 'home' } },
      { name: 'stand', bars: 12, level: 1, kind: 'peak', chords: '1 7 6 7 4 5 6 7 1 6 5q 5',
        play: { pad: 'padBar', bass: 'bassD', pulse: 'string2', kit: ['war2', 'war', 'war2~'], horn: ['theme', 'call2~'], horn2: ['theme', 'call2'], arrow: ['arrows2', null, null], bow: 'bowUp2', bell: 'toll' },
        last: { kit: null, sun: 'sun2' } },
      { name: 'onesun', bars: 4, level: 0.36, kind: 'calm', chords: '6 7 1 1',
        play: { pad: 'padBar', bass: 'drone', horn: 'callSlow', sun: [null, null, null, 'sun1'] },
        last: { bell: 'end', chime: 'endHi' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
