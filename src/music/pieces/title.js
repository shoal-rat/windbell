/* 《月门序》 — the menu piece: 弦月's moon-gate theme stated slowly (72 BPM, D 羽), bells and pad, one breath of zither.
   Reuses the theme patterns of 《月门更漏》 (pieces/xianyue.js). Loops. Owner: compose. */
(function (root) {
'use strict';
const WB = root.WB;
const X = WB.music.get('xianyue'), XP = X.pats;
WB.music.add({
  id: 'title', title: '月门序', kind: 'ambient', loop: true, gain: -4.55, /* [audio] 6d: ambient −20 LUFS */
  key: { tonic: 2, mode: 'yu' }, humanise: { ms: 10, vel: 0.08 },
  reverb: { t60: 3.2, damp: 4800 }, mix: { lead: { rev: 0.42 }, bells: { rev: 0.6, width: 1.4 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 50, vel: 0.58, att: 1.0, rel: 1.8, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.6, gate: 0.9, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 57, vel: 0.36, pan: -0.25, poly: 6 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.5, poly: 6 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 74, vel: 0.62, pan: 0.15, poly: 3 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 62, vel: 0.58, pan: -0.3, poly: 8 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 86, vel: 0.5, pan: 0.35, poly: 10 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 62, vel: 0.55, pan: -0.1, poly: 3, ring: 1.6 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 62, vel: 0.42, pan: 0.35, poly: 3 },
    glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: 98, vel: 0.24, pan: -0.45, poly: 6, ring: 0.8 },
  },
  pats: Object.assign({}, XP, { heart: '4: g . . .', arpQ: '4: 1 3 4 3' }),
  movements: [{ name: '序', bpm: 72, sections: [
    { name: 'gate', bars: 2, level: 0.15, kind: 'calm', chords: '1s 7', play: { pad: 'padBar', bell: 'toll', zith: 'lantern', chime: 'stars' } },
    { name: 'theme', bars: 8, level: 0.3, kind: 'build', chords: '1 7 3 5 6 3 4/7 1',
      play: { pad: 'padBar', bass: 'bassW', pulse: 'arpQ', kit: 'heart', flute: ['themeA', 'themeB'], zith: ['answer', 'answer2'], chime: 'stars2', bow: [null, null, null, null, 'counter'], glint: 'stars2*0.7' } },
    { name: 'close', bars: 4, level: 0.12, kind: 'calm', chords: '6 7 4 1', play: { pad: 'padBar', bass: 'bassW', pulse: 'arpQ*0.8', zith: 'lantern', chime: 'stars' },
      last: { bell: 'toll' } },
  ] }],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
