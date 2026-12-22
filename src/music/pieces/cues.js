/* Two cues (kind 'cue': short, non-loop stingers for world events; not songs — WB.music.cues() lists them, list() does
   not, they have no chart). A 羽 (A C D E G): the pitch set of both home pieces, so they sit on either. Our own
   compositions. Owner: composeB.
   magpie 《鹊桥》 — the bridge of birds opens: wing-flutters (shaker, 梆子, chime runs) rising into one long arch on
   the flute over a widening chord, ending on a bell. 96 BPM, 4 bars + ring ≈ 13 s.
   moonstair 《月阶》 — twenty-four bells answered: the game's bell motif 1 2 3 5 rung six times, each time a step
   higher (exactly 24 strikes), then one held chord and the low bell. 108 BPM, 4 bars + ring ≈ 13 s. */
(function (root) {
'use strict';
const WB = root.WB;
const KEY = { tonic: 9, mode: 'yu' };

WB.music.add({
  id: 'magpie', title: '鹊桥', kind: 'cue', gain: -3.8, tail: 3.5, key: KEY, humanise: { ms: 4, vel: 0.05 },
  reverb: { t60: 3, damp: 6500 }, mix: { bells: { rev: 0.55, width: 1.5 }, shine: { rev: 0.5, width: 1.5 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 55, vel: 0.5, att: 0.9, rel: 1.6, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.55, gate: 0.95, poly: 2 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.5, poly: 12 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 69, vel: 0.68, pan: 0.1, poly: 3 },
    wings: { inst: 'chime', stem: 'bells', scale: 'penta', base: 81, vel: 0.42, pan: 0.3, poly: 14, ring: 0.6 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 57, vel: 0.62, pan: -0.1, poly: 3, ring: 1.4 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 57, vel: 0.44, pan: -0.3, poly: 3 },
  },
  pats: {
    flap: '16: _s . s s _s s b s s s b s s b S b', flap2: '16: s s b s . s b . s . . s . . . .',
    rise: "16: 1 2 3 4 2 3 4 5 3 4 5 1' 4 5 1' 2'", rise2: "16: 3' . 2' . 5 . . . 4 . . . 2 . . .",
    arch: "4: 5, - 1 2 | 3 - 5 1' | 2' - - - | 1' - - -", under: '2: 1 - 3 -',
    padBar: '1: c', deep: '1: 1', end: '1: 1',
  },
  movements: [{ name: '鹊桥', bpm: 96, sections: [
    { name: 'flutter', bars: 1, level: 0.5, kind: 'build', chords: '6', play: { pad: 'padBar', kit: 'flap', wings: 'rise' } },
    { name: 'arch', bars: 3, level: 0.7, kind: 'peak', chords: '7 1 3', play: { pad: 'padBar', bass: 'deep', kit: ['flap2', null, null], wings: ['rise2', null, null], flute: 'arch@0', bow: 'under' },
      last: { bell: 'end' } },
  ] }],
});

WB.music.add({
  id: 'moonstair', title: '月阶', kind: 'cue', gain: -3.7, tail: 4, key: KEY, humanise: { ms: 3, vel: 0.04 },
  reverb: { t60: 3.4, damp: 6800 }, mix: { bells: { rev: 0.6, width: 1.5 }, shine: { rev: 0.55, width: 1.5 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 55, vel: 0.5, att: 1.2, rel: 1.8, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.5, gate: 0.95, poly: 2 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.45, poly: 6 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 81, vel: 0.5, pan: 0.1, poly: 3 },
    bells: { inst: 'chime', stem: 'bells', scale: 'penta', base: 69, vel: 0.56, pan: 0.2, poly: 24, ring: 1.1 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 57, vel: 0.64, pan: -0.1, poly: 3, ring: 1.6 },
    glass: { inst: 'glass', stem: 'shine', scale: 'penta', base: 81, vel: 0.36, pan: -0.35, poly: 12, ring: 1.2 },
  },
  pats: {
    // the bell motif (1 2 3 5) six times, a step higher each time: 24 strikes
    stair: '8: 1 2 3 5 2 3 4 6 | 3 4 5 7 4 5 6 8 | 5 6 7 9 6 7 8 10',
    echo: '8: 1 . . . 2 . . . | 3 . . . 4 . . . | 5 . . . 6 . . .',
    padBar: '1: c', deep: '1: 1', heart: '4: g . . .', top: "1: 1'", end: '1: 1',
  },
  movements: [{ name: '月阶', bpm: 108, sections: [
    { name: 'stair', bars: 3, level: 0.6, kind: 'build', chords: '1s 6 7', play: { pad: 'padBar', bass: 'deep', bells: 'stair', glass: 'echo', kit: 'heart' } },
    { name: 'moon', bars: 1, level: 0.5, kind: 'calm', chords: '3', play: { pad: 'padBar', bass: 'deep', flute: 'top', glass: 'top' }, last: { bell: 'end' } },
  ] }],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
