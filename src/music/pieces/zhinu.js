/* 《云锦机杼》 — 织女's duel, three movements = her three songs (DESIGN §4.10 §5.6 §6.2). Our own composition.
   E♭ 宫 (E♭ F G B♭ C; chords from E♭ major). Weaving: two plucked voices interlock like warp and weft — one climbs
   the chord on the even sixteenths while the other falls on the odd ones, so they cross in the middle of every
   bar — over a shuttle rhythm on wood (3+3+2, high and low block thrown back and forth). Motif 「穿梭」 (degrees
   1 4 3 5 4 = E♭ B♭ G C B♭): the shuttle's zig-zag. I 理丝 112 BPM: threads laid out low. II 穿梭 126 BPM: the
   threads cross high, the shuttle drives. III 云锦 138 BPM: the cloth widens into a starry peak — the Milky Way she
   weaves — the traveller's tune on bells, and one bell to cut the thread. Owner: composeA. */
(function (root) {
'use strict';
const WB = root.WB;

const piece = {
  id: 'zhinu', title: '云锦机杼', kind: 'duel', keeper: 'zhinu', gain: -5.2, tail: 5,
  key: { tonic: 3, mode: 'gong' }, humanise: { ms: 5, vel: 0.07 },
  tracks: {
    sig:   { inst: 'zither', stem: 'base', scale: 'penta', base: 63, vel: 0.5, damp: true, gate: 0.95, pan: 0.15, poly: 4 },   // the motif in the base stem: heard before resonance
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 51, vel: 0.56, att: 0.8, rel: 1.2, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 34, vel: 0.76, gate: 0.8, poly: 2 },
    warp:  { inst: 'zither', stem: 'base', scale: 'chord', base: 51, vel: 0.46, pan: -0.5, poly: 10, gate: 0.9 },
    kit:   { inst: 'handdrum', stem: 'drums', scale: 'kit', vel: 0.7, poly: 14 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 75, vel: 0.66, pan: 0.1, poly: 3 },
    weft:  { inst: 'zither', stem: 'lead', scale: 'chord', base: 58, vel: 0.44, pan: 0.5, poly: 10, damp: true, gate: 0.7 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 87, vel: 0.46, pan: 0.4, poly: 12 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 63, vel: 0.6, pan: -0.1, poly: 4, ring: 1.5 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 63, vel: 0.46, pan: -0.35, poly: 3, att: 0.4 },
    flute8:{ inst: 'flute', stem: 'shine', scale: 'penta', base: 87, vel: 0.4, pan: -0.2, poly: 3 },
    glint: { inst: 'chime', stem: 'shine', scale: 'penta', base: 99, vel: 0.26, pan: -0.5, poly: 8, ring: 0.7 },
  },
  pats: {
    // --- the flute's song over the loom (8 bars of eighths per pair)
    mA: "8: 1 - 4 - 3 - 5 - | 4 - - - - - . . | 3 - 5 - 1' - 2' - | 1' - - - 5 - - -",       // the motif first
    mB: "8: 4 - 5 - 1' - 3' - | 2' - - - 1' - 5 - | 4 - 3 - 2 - 3 - | 1 - - - - - . .",
    mC: "8: 3' - - 2' 1' - 5 - | 1' - 2' - 3' - - - | 5' - - - 3' - 2' - | 1' - - - - - . .",
    mD: "8: 1' - 4' - 3' - 5' - | 4' - - - 3' - 2' - | 1' - 5 - 4 - 5 - | 3 - - - - - . .",
    sigI: "8: 1 - 4 - 3 - 5 - | 4 - - - - - . . | . . . . . . . . | . . . . . . . .",
    // [audio] 6d: III turns — the starry peak: new wide-leaping lines over a progression that starts on vi
    mE: "8: 5 - 1' - 3' - - 2' | 1' - 5 - 3' - - - | 2' - 1' - 5 - 3 - | 5 - - - - - . .",
    mF: "8: 1' - - 5 3' - - 2' | 1' - 2' - 5' - - - | 3' - 2' - 1' - 2' - | 1' - - - - - . .",
    mot: "8: 1 - 4 - 3 - 5 - | 4 - - - - - - - ",
    // --- warp (climbs, even sixteenths) and weft (falls, odd sixteenths): chord tones 1–7 across two octaves
    up: '16: 1 . 2 . 3 . 4 . 5 . 6 . 7 . 6 .', up2: '16: 1 . 3 . 2 . 4 . 3 . 5 . 4 . 6 .', upS: '8: 1 2 3 4 5 4 3 2',
    down: '16: . 7 . 6 . 5 . 4 . 3 . 2 . 1 . 2', down2: '16: . 6 . 4 . 5 . 3 . 4 . 2 . 3 . 1', downS: '8: 6 5 4 3 2 3 4 5',
    // --- base
    padBar: '1: c', padHalf: '2: c c', bassW: '1: 1', bassI: '8: 1 - - - . . 1 3', bassD: '8: 1 - - 1 . 1 3 -', bassR: '16: 1 . . 1 . . 1 . 1 . . 1 . 3 4 .',
    // --- the shuttle on wood (b high, p low) and drums
    shut: '16: b . . p . . b . p . . b . . p .', shut2: '16: b . . p . . b . p . . b . p b p .', shutS: '8: b . . p . . b .',
    loom: '16: H . . p . . h . p . . b H . p .', loom2: '16: K+H . . p . . h . K+p . . b H . p s',
    drive: '16: K+H s . p s . h s K+p s . b H s p s', drive2: '16: K+H s b p s b H s K+p s b b H s H+p s',
    fill: '16: b p b p H . t t H t H . K . K K', roll: '16: p . . p . . p . b . b . b b B .',
    // --- bells and shine
    stars: "4: 5 . . . | . . 1' . | . . . . | 4 . . .", stars2: "8: . . 5 . . 1' . . | . 4 . . 5 . . .",
    river: "16: 1 3 5 1' 3' 5 1' 3 5 1' 3' 5' 3' 1' 5 3", river2: "16: 5' 3' 1' 5 3' 1' 5 4 5 1' 3' 1' 5 4 3 1",
    counter: "4: 3' - - - | 2' - 1' - | 5 - - - | 4 - - - ", counter2: "4: 1' - 2' - | 3' - - - | 2' - 1' - | 5 - - - ",
    toll: '1: 1', toll4: '4: 1 . . . | . . . . | . . . . | . . . . ',
    home: "4: 1 - 2 3 | 5 - - - | 4 - 3 - | 4 - - - ",                       // the traveller's tune, then the shuttle's turn
    end: '1: 1', endHi: "1: 1'",
  },
  movements: [
    { name: '理丝', bpm: 112, sections: [
      { name: 'loom', bars: 4, level: 0.18, kind: 'calm', chords: '1 4 6 5',
        play: { pad: 'padBar', bass: 'bassW', warp: 'upS*0.8', sig: 'sigI', kit: 'shutS', chime: 'stars' } },
      { name: 'threads', bars: 8, level: 0.4, kind: 'calm', chords: '1 4 6 5 1 4 2 5',
        play: { pad: 'padBar', bass: 'bassW', warp: 'upS', weft: 'downS', kit: 'shut', flute: ['mA', 'mB'], chime: 'stars2' } },
      { name: 'pattern', bars: 8, level: 0.58, kind: 'build', chords: '6 3 4 1 6 3 4 5',
        play: { pad: 'padBar', bass: 'bassI', warp: ['up', 'up2'], weft: ['down', 'down2'], kit: ['shut2', 'loom'], flute: ['mB@1', 'mA'], chime: 'stars', bow: [null, null, null, null, 'counter'] } },
      { name: 'tighten', bars: 6, level: 0.66, kind: 'build', chords: '4 5 6 3 4 5',
        play: { pad: 'padHalf', bass: 'bassD', warp: 'up2~', weft: 'down2~', kit: 'loom', flute: ['mot', 'mot@1', 'mot@2'], chime: 'stars2', glint: 'stars*0.6' },
        last: { kit: 'fill' } },
    ] },
    { name: '穿梭', bpm: 126, sections: [
      { name: 'bridge', bars: 2, level: 0.45, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', bass: 'bassD', kit: 'roll', warp: 'up', sig: 'mot@1' } },
      { name: 'cross', bars: 8, level: 0.68, kind: 'build', chords: '1 4 6 5 1 4 2 5',
        play: { pad: 'padBar', bass: 'bassD', warp: ['up^', 'up2^'], weft: ['down^', 'down2^'], kit: ['shut2', 'shut2~'], flute: ['mA^', 'mB'], chime: 'stars2', glint: 'stars' } },
      { name: 'knot', bars: 2, level: 0.18, kind: 'break', chords: '6 6',
        play: { pad: 'padBar*0.7', warp: 'upS*0.6', bell: 'toll4' } },
      { name: 'shuttle', bars: 8, level: 0.84, kind: 'peak', chords: '1 6 4 5 1 6 2 5',
        play: { pad: 'padHalf', bass: 'bassR', warp: ['up^', 'up2~^'], weft: ['down^', 'down2~^'], kit: ['drive', 'drive2'], flute: ['mC', 'mB'], flute8: [null, null, null, null, 'mB'], chime: 'river*0.7', glint: 'stars2', bell: [null, null, null, 'toll4'] },
        last: { kit: 'fill' } },
      { name: 'weave', bars: 8, level: 0.76, kind: 'peak', chords: '6 3 4 1 6 3 4 5',
        play: { pad: 'padBar', bass: 'bassI', warp: ['up2^', 'up^'], weft: ['down2', 'down~'], kit: ['loom2', 'shut2'], flute: ['mD', 'mA@2'], bow: ['counter', 'counter2'], chime: 'stars2~', glint: 'stars' } },
      { name: 'ease', bars: 4, level: 0.4, kind: 'calm', chords: '4 5 6 5',
        play: { pad: 'padBar', bass: 'bassW', warp: 'upS', kit: 'shutS', flute: 'mot', chime: 'stars' } },
    ] },
    { name: '云锦', bpm: 138, sections: [
      { name: 'bridge', bars: 2, level: 0.55, kind: 'build', chords: '1 1',
        play: { pad: 'padBar*0.6', bass: 'bassR', kit: 'roll', warp: 'up^', weft: 'down' } },
      { name: 'unfold', bars: 8, level: 0.82, kind: 'peak', chords: '6 4 1 5 6 4 2 3', // [audio] 6d: harmony turns (vi first), new lines
        play: { pad: 'padHalf', bass: 'bassR', warp: ['up', 'up2'], weft: ['down', 'down2'], kit: ['drive', 'loom2'], flute: ['mE', 'mF'], flute8: ['mE', 'mF'], bow: ['counter', 'counter2'], chime: 'stars2', glint: 'river*0.5' } },
      { name: 'river', bars: 8, level: 0.9, kind: 'peak', chords: '4 1 5 6 4 1 2 5', // [audio] 6d
        play: { pad: 'padHalf', bass: ['bassR', 'bassD'], warp: ['up2^', 'up~'], weft: ['down2', 'down~'], kit: ['drive2', 'drive'], flute: ['mF', 'mD'], flute8: [null, null, null, null, 'mD'], chime: ['river', 'river2'], glint: 'stars2', bell: [null, null, null, 'toll4'] },
        last: { kit: 'fill' } },
      { name: 'breath', bars: 2, level: 0.15, kind: 'break', chords: '4 5',
        play: { pad: 'padBar*0.7', warp: 'upS*0.5', chime: [null, 'toll*0.6'] } },
      { name: 'home', bars: 4, level: 0.4, kind: 'calm', chords: '1 6 4 5',
        play: { pad: 'padBar', bass: 'bassW', warp: 'upS*0.8', kit: [null, 'shutS*0.7', 'shut*0.7', 'shut2*0.7'], bell: 'home', chime: 'stars' } },
      { name: 'galaxy', bars: 10, level: 1, kind: 'peak', chords: '6 4 1 5 6 4 1 3 4 5', // [audio] 6d: the starry peak
        play: { pad: 'padHalf', bass: ['bassR', 'bassR~'], warp: ['up^', 'up2^', 'up~^'], weft: ['down', 'down2', 'down~'], kit: ['drive2', 'drive', 'drive2~'], flute: ['mE', 'mF', 'mot@2'], flute8: ['mE', 'mF', 'mot@2'], bow: ['counter2', 'counter', 'counter~'], chime: ['river2', 'river'], glint: 'stars2', bell: 'toll4' },
        last: { kit: 'fill' } },
      { name: 'cut', bars: 2, level: 0.25, kind: 'calm', chords: '1 1',
        play: { pad: 'padBar', bass: 'bassW', warp: 'upS*0.7', flute: 'mot', kit: 'shutS*0.7' },
        last: { bell: 'end', chime: 'endHi', glint: 'endHi', warp: null, flute: null, kit: null, pad: 'padBar', bass: 'bassW' } },
    ] },
  ],
};
WB.music.add(piece);
})(typeof globalThis !== 'undefined' ? globalThis : this);
