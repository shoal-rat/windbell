/* Five short songs, first heard in the trailer (docs/api/music.md §film). One thread runs through them: the world's tune
   (1 – 2 3 | 5 …). In 《无信》 it breaks off, 《乘风》 lifts it out of the clouds, 《灯会》 hands it to the lamps, 《十扇门》 hides it
   in the horns, 《捎到了》 says it to the end. One movement each. Our own compositions. */
(function (root) {
'use strict';
const WB = root.WB;
const KIT = (vel, poly = 14, pan = 0) => ({ inst: 'handdrum', stem: 'drums', scale: 'kit', vel, poly, pan });

// ------------------------------------------------------------ I 无信 · A 羽 · 72 BPM · 7 bars (23.3 s)
WB.music.add({
  id: 'wuxin', title: '无信', kind: 'practice', gain: -1, tail: 4, key: { tonic: 9, mode: 'yu' }, humanise: { ms: 9, vel: 0.08 },
  reverb: { t60: 4.4, damp: 4300 }, mix: { lead: { rev: 0.5 }, bells: { rev: 0.65, width: 1.4 }, base: { rev: 0.3 } },
  tracks: {
    wind:  { inst: 'sea', stem: 'base', scale: 'chord', base: 36, vel: 0.5, att: 2.2, rel: 2.6, poly: 3, hum: 0 },
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 52, vel: 0.5, att: 1.6, rel: 2.6, poly: 8 },
    low:   { inst: 'bowed', stem: 'base', scale: 'chord', base: 33, vel: 0.5, poly: 2, pan: -0.1 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 57, vel: 0.5, pan: -0.25, poly: 8 },
    arp:   { inst: 'zither', stem: 'lead', scale: 'chord', base: 57, vel: 0.42, pan: -0.3, poly: 10 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 69, vel: 0.62, pan: 0.12, poly: 3 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 81, vel: 0.42, pan: 0.35, poly: 10 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 57, vel: 0.5, pan: 0.3, poly: 3 },
    horn:  { inst: 'horn', stem: 'shine', scale: 'penta', base: 57, vel: 0.5, pan: -0.15, poly: 3 },
    kit:   KIT(0.55),
  },
  pats: {
    air: '1: 1', padBar: '1: c', padHalf: '2: c c', lone: '4: 1 . . . | . . 5, .', lone2: '4: . . 3 . | . 2 . .',
    ask: '4: 1 - 2 3 | 5 - - - | 3 - 2 .', drop: '8: . . 5 . . . . . | . . . . . 4 . .', drop2: '8: . . . . 1\' . . . | . . . . . . . .',
    rise: '4: 1 - 2 - | 3 - 5 -', riseH: '4: . . . . | 1 2 3 5', roll: '16: . . . . . . . . w . w . w w w w', roll2: '16: w w W w W w W W X X X X W+X . . .', heart: '4: g . . . ', arp: '8: 1 3 4 3 5 4 3 4',
  },
  movements: [{ name: '无信', bpm: 72, sections: [
    { name: 'still', bars: 2, level: 0.08, kind: 'calm', chords: '1s 1s', play: { wind: 'air', pad: 'padBar', zith: 'lone', chime: 'drop' } },
    { name: 'ask', bars: 3, level: 0.16, kind: 'calm', chords: '6 3 4', play: { wind: 'air', pad: 'padBar', low: 'air*0.7', flute: 'ask', zith: 'lone2', chime: 'drop2', kit: 'heart' } },
    { name: 'gather', bars: 2, level: 0.5, kind: 'build', chords: '6 7', play: { wind: 'air', pad: 'padHalf', low: 'air', bow: 'rise', horn: 'riseH', arp: 'arp', kit: ['roll', 'roll2'] } },
  ] }],
});

// ------------------------------------------------------------ II 乘风 · C 宫 · 132 BPM · 24 bars (43.6 s)
WB.music.add({
  id: 'chengfeng', title: '乘风', kind: 'practice', gain: -6.1, tail: 4, key: { tonic: 0, mode: 'gong' }, humanise: { ms: 5, vel: 0.06 },
  reverb: { t60: 2.4, damp: 6000 }, mix: { lead: { rev: 0.3 }, drums: { rev: 0.2, width: 1 }, bells: { rev: 0.45, width: 1.4 }, shine: { rev: 0.4, width: 1.3 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 55, vel: 0.5, att: 0.4, rel: 1.2, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 36, vel: 0.78, gate: 0.8, poly: 2 },
    run:   { inst: 'zither', stem: 'base', scale: 'chord', base: 60, vel: 0.46, pan: -0.35, poly: 12 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 72, vel: 0.78, pan: 0.05, poly: 3 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 72, vel: 0.56, pan: 0.3, poly: 8 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 60, vel: 0.7, pan: -0.1, poly: 4, ring: 1.4 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 84, vel: 0.46, pan: 0.4, poly: 12 },
    fl8:   { inst: 'flute', stem: 'shine', scale: 'penta', base: 84, vel: 0.44, pan: -0.25, poly: 3 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 60, vel: 0.55, pan: 0.35, poly: 3 },
    horn:  { inst: 'horn', stem: 'shine', scale: 'penta', base: 60, vel: 0.72, pan: -0.15, poly: 3 },
    hornC: { inst: 'horn', stem: 'shine', scale: 'chord', base: 53, vel: 0.36, pan: 0.2, poly: 4 },
    kit:   KIT(0.62),
  },
  pats: {
    padBar: '1: c', bassR: '16: 1 . . 1 . . 1 . 1 . . 1 . . 3 .', bassW: '1: 1', bassQ: '4: 1 1 1 1',
    arp: '16: 1 3 4 3 5 4 3 4 1 3 4 3 5 4 3 2', arp2: '16: 1 3 5 4 3 5 6 5 4 3 5 4 6 5 4 3', arpS: '8: 1 3 4 5 6 5 4 3',
    up1: '16: 1 2 3 4 5 1\' 2\' 3\' 4\' 3\' 2\' 1\' 5 4 3 2', up2: '8: . . . . 1 2 3 4 | 5 - - - - - . .',
    A: "8: 4, - 1 - 2 - 3 - | 2 - - 1 2 - 4, - | 3 - 2 1 5, - 1 - | 4, - - - - - . . | 5, - 1 - 2 - 3 - | 4 - - 3 2 - 1 - | 2 - 3 2 1 - 5, - | 2 - - - - - . .",
    B: "8: 3 - - 2 1 - 2 - | 4 - - - 2 - - - | 5 - 4 3 4 - 3 - | 4 - - - - - 3 2 | 1 - 2 3 5 - 4 - | 2 - - 3 4 - 2 - | 1' - - 5 4 - 3 - | 2 - 3 - 4 - 5 -",
    ansA: "16: . . . . . . . . . . . . . . . . | . . . . . . . . 1' 2' 3' 2' 1' 5 4 3 | . . . . . . . . . . . . . . . . | 1' . 5 . 4 . 3 . 4 . 5 . 1' . 2' .",
    cntS: '2: 5, 1 | 1 3 | 1 4, | 2 4,', cnt: "2: 3 1 | 2 4, | 1 5, | 4, - | 5, 1 | 1 3 | 5, 1 | 2 - ", cnt2: "2: 1' 5 | 4 2 | 3 1 | 4 3 | 5 4 | 2 4 | 3 5 | 4 2'",
    sky: "4: 1 - 2 3 | 5 - - - | 3 - 2 1 | 2 - - -", hold: '1: 1',
    toll: '4: 1 . . . | . . . . | . . . . | . . . .', spark: "8: . . 4 . . 1' . . | . 5 . . 3' . . .", spray: "16: 1 2 3 4 5 1' 2' 3' 4' 5' 4' 3' 2' 1' 5 4",
    drv: '16: K+W s s s H s s K s s K s H s s s', drv2: '16: K s s K H s s K s K K s H s t H', drv3: '16: K+W s H s H s K H s H K s H s H t',
    fill: '16: H . H . t t H t H H t t K+X X W W', open: '16: W+K . . . . . s . H . . . s . . . | W . . . . . s . H . . . x . x .', lift: '16: K+W s s s . s s K s s K s . s s s',
  },
  movements: [{ name: '乘风', bpm: 132, sections: [
    { name: 'lift', bars: 4, level: 0.7, kind: 'build', chords: '1 5 6 4', play: { pad: 'padBar', bass: 'bassR', run: 'arp', kit: ['lift', 'lift', 'drv', null], bell: 'toll', chime: ['spray', 'spark', 'spark'], fl8: [null, null, null], flute: [null, null, 'up2'], horn: [null, null, null] }, last: { kit: 'fill', chime: 'spray' } },
    { name: 'soar', bars: 8, level: 0.8, kind: 'peak', chords: '1 5 6 3 4 1 4 5', play: { pad: 'padBar', bass: 'bassR', run: ['arp', 'arp2'], kit: ['drv', 'drv2'], flute: 'A', zith: 'ansA', bow: 'cnt', chime: 'spark', bell: ['toll', 'toll'] } },
    { name: 'higher', bars: 8, level: 0.95, kind: 'peak', chords: '1 5 6 3 4 5 6 4/5', play: { pad: 'padBar', bass: 'bassR', run: ['arp2', 'arp'], kit: ['drv3', 'drv2'], flute: 'B', fl8: 'B', bow: 'cnt2', hornC: 'padBar', chime: ['spark', 'spray*0.7'], bell: 'toll' }, last: { kit: 'fill' } },
    { name: 'above', bars: 4, level: 0.6, kind: 'calm', chords: '4 6 1 5', play: { pad: 'padBar', bass: 'bassW', run: 'arpS', kit: 'open', horn: 'sky', bow: 'cntS', bell: 'toll', chime: 'spark' } },
  ] }],
});

// ------------------------------------------------------------ III 灯会 · F 宫 · 96 BPM, swung · 10 bars (25 s)
WB.music.add({
  id: 'denghui', title: '灯会', kind: 'practice', gain: -1.2, tail: 4, key: { tonic: 5, mode: 'gong' }, humanise: { ms: 7, vel: 0.08 }, swing: 0.2,
  reverb: { t60: 2.8, damp: 5200 }, mix: { lead: { rev: 0.32 }, bells: { rev: 0.5, width: 1.5 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 53, vel: 0.42, att: 0.6, rel: 1.6, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 29, vel: 0.62, gate: 0.6, poly: 2 },
    pluck: { inst: 'zither', stem: 'base', scale: 'chord', base: 57, vel: 0.5, pan: -0.3, poly: 8, damp: true, gate: 0.5 },
    lamp:  { inst: 'chime', stem: 'bells', scale: 'penta', base: 77, vel: 0.78, pan: 0.15, poly: 14 },
    glass: { inst: 'glass', stem: 'bells', scale: 'penta', base: 77, vel: 0.5, pan: -0.3, poly: 8 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 77, vel: 0.62, pan: 0.1, poly: 3 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 65, vel: 0.62, pan: 0.3, poly: 8 },
    voice: { inst: 'voice', stem: 'lead', scale: 'penta', base: 65, vel: 0.6, pan: -0.05, poly: 3 },
    kit:   KIT(0.5),
  },
  pats: {
    padBar: '1: c', oom: '4: 1 . 3 .', oom1: '1: 1', pah: '8: . 2 3 2 . 4 3 2', pahS: '8: 1 . 3 . 4 . 3 .',
    lamps: "8: 1 2 3 4 5 1' 2' 3' | 4' - . . . . . . | 5' 4' 3' 2' 1' 5 4 3 | 1 - . . . 4 5 1'",
    follow: "8: . . . . . . . . | . . 4 3 2 1 2 - | . . . . . . . . | . . 2 3 4 - . .",
    tune: "8: 4 - 5 4 3 - 1 - | 2 - 3 2 5, - - - | 1 - 2 3 4 - - -", hum: '4: 5 - 4 - | 3 - 2 - | 1 - - -', halo: "4: 1 . 4 . | 5 . 2 . | 1 . 3 1'", rings: "16: 1 . 3 . 4 . 1' . . . . . . . . .",
    walk: '8: h s g s t s g s', stamp: '16: K+W . . . s . s . h . . . s . s .',
  },
  movements: [{ name: '灯会', bpm: 96, sections: [
    { name: 'street', bars: 4, level: 0.4, kind: 'build', chords: '1 6 4 5', play: { pad: 'padBar', bass: 'oom', pluck: 'pah', lamp: 'lamps', zith: 'follow', kit: 'walk' } },
    { name: 'grass', bars: 3, level: 0.5, kind: 'build', chords: '1 6 4', play: { pad: 'padBar', bass: 'oom', pluck: 'pah', flute: 'tune', lamp: 'rings', kit: 'stamp' } },
    { name: 'sit', bars: 3, level: 0.16, kind: 'calm', chords: '4 6 1', play: { pad: 'padBar', bass: 'oom1', pluck: 'pahS*0.7', voice: 'hum', glass: 'halo' } },
  ] }],
});

// ------------------------------------------------------------ IV 十扇门 · E 羽 · 156 BPM · 34 bars (52.3 s)
WB.music.add({
  id: 'shishan', title: '十扇门', kind: 'duel', gain: -7.5, tail: 5, key: { tonic: 4, mode: 'yu' }, humanise: { ms: 3, vel: 0.05 },
  reverb: { t60: 2.2, damp: 4800 }, mix: { drums: { rev: 0.18, width: 1 }, lead: { rev: 0.28 }, shine: { rev: 0.35, width: 1.3 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 52, vel: 0.45, att: 0.3, rel: 0.8, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 28, vel: 0.85, gate: 0.75, poly: 2 },
    pulse: { inst: 'zither', stem: 'base', scale: 'chord', base: 52, vel: 0.5, pan: -0.3, poly: 8, damp: true, gate: 0.45 },
    horn:  { inst: 'horn', stem: 'base', scale: 'penta', base: 52, vel: 0.9, pan: 0.1, poly: 3 },
    war:   { inst: 'handdrum', stem: 'base', scale: 'kit', vel: 0.62, poly: 8 },
    kit:   KIT(0.6),
    reed:  { inst: 'reed', stem: 'lead', scale: 'penta', base: 76, vel: 0.72, pan: 0.05, poly: 3 },
    arrow: { inst: 'zither', stem: 'lead', scale: 'penta', base: 64, vel: 0.6, pan: 0.35, poly: 10 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 64, vel: 0.75, pan: -0.1, poly: 4, ring: 1.2 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 88, vel: 0.42, pan: 0.4, poly: 10 },
    glass: { inst: 'glass', stem: 'bells', scale: 'penta', base: 76, vel: 0.6, pan: 0.2, poly: 8 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 64, vel: 0.62, pan: 0.3, poly: 3 },
    fl8:   { inst: 'flute', stem: 'shine', scale: 'penta', base: 88, vel: 0.5, pan: -0.25, poly: 3 },
    horn2: { inst: 'horn', stem: 'shine', scale: 'penta', base: 64, vel: 0.55, pan: -0.3, poly: 3 },
  },
  pats: {
    padBar: '1: c', padHalf: '2: c c', b8: '8: 1 1 1 1 1 1 1 1', bG: '16: 1 . 1 1 . 1 1 . 1 . 1 1 . 3 4 .', bW: '1: 1', bPick: '16: 1 . . . . . 1 . 1 . . . . . . .',
    str: '16: 1 . 1 1 . 1 1 . 1 . 1 1 . 2 . 1', str2: '16: 1 1 2 1 1 3 1 1 2 1 1 3 1 1 4 3', strS: '16: 1 . . 1 . . 1 . . 1 . . 1 . 2 .',
    tick: '16: s . . . g . . . s . . . g . . .', tick2: '16: s . s g . s h . s . s g . s h .', tick3: '16: S s s h s s h s S s h s h s h h', build: '16: H h h h H h h h H h H h H H H H', stop: '16: W+K . X . X X . X . . . . . . . .',
    hit: '1: W', warA: '16: W+K . s X H . s . W . X s H . X s', warB: '16: W+K s s X H s s X W . X s H X W X', warC: '16: W+K s X s H s X W s X W s H X H X', fill: '16: X . X . W X W . X X W X W W W W',
    call: "8: 1 . 3 4 1' - - - | . . . . . . . . ", call2: "8: 4 . 5 1' 2' - 1' - | 4 - - - . . . .", callR: "8: . . . . 1' 5 4 3 | 1 - - - . . . .",
    L: "8: 1 - 3 4 5 - 4 3 | 4 - - 3 1 - - - | 3 - 4 5 1' - 5 4 | 5 - - - . . 4 5 | 1' - 2' 1' 5 - 4 - | 5 - 4 3 4 - - - | 3 - 1 3 4 - 5 - | 4 - - - - - . .",
    L2: "8: 1' - 2' 1' 5 - 4 - | 5 - 4 5 1' - - - | 2' - 1' 5 1' - 5 4 | 5 - - - 4 - 5 - | 1' - 5 1' 2' - 3' - | 4' - - - - - - -",
    ar: "16: 1 3 4 1' 3 4 1' 2' 4 1' 2' 4' 1' 4 3 1", ar2: "16: 4' 2' 1' 4 2' 1' 4 3 1' 4 3 1 4 3 1 4,", riser: "2: 1 - 3 - 4 - 5 -", riser2: "4: 1 3 4 5 | 1' 2' 3' 4'",
    toll: '1: 1', toll2: '2: 1 . ', rain: "8: 4 . 1' . 5 . 2' . ", ice: "4: 4 - 1' - | 5 - 3 - ", thump: '4: k . k .', cntG: "2: 1' 3 | 2 1' | 3 5 | 4 5 | 1' 2' | 5 3'", cnt: "2: 1' 5 | 4 5 | 3 1' | 5 3 | 1' 2' | 5 4 | 3 1 | 4 -",
    end: '1: 1',
  },
  movements: [{ name: '十扇门', bpm: 156, sections: [
    { name: 'pocket', bars: 8, level: 0.34, kind: 'build', chords: '1 1 6 6 4 4 5 5', play: { pad: [null, null, 'padBar', 'padBar'], bass: ['bPick', 'bPick', 'bG', 'bG'], pulse: ['strS', 'strS', 'str', 'str2'], kit: ['tick', 'tick', 'tick2', 'tick2', 'tick3', 'tick3', 'build'], bow: [null, null, null, null, 'riser'], chime: [null, null, 'rain*0.6'], arrow: [null, null, null, null, null, 'ar*0.7', 'ar', 'ar^'] }, last: { kit: 'stop', pulse: null, bass: null, arrow: null, pad: null, chime: null } },
    { name: 'gates', bars: 10, level: 0.85, kind: 'peak', chords: '1 6 7 1 4 6 7 5 6 7', play: { pad: 'padBar', bass: 'bG', pulse: 'str2', war: 'hit', kit: ['warA', 'warB'], horn: ['call', 'call2', 'callR', 'call', 'call2'], bell: 'toll', bow: [null, null, null, null, 'cntG'], horn2: [null, null, null, null, 'callR'] }, last: { kit: 'fill' } },
    { name: 'fight', bars: 8, level: 0.95, kind: 'peak', chords: '1 3 4 7 1 3 4 5', play: { pad: 'padHalf', bass: 'bG', pulse: 'str2', kit: ['warB', 'warC'], reed: 'L', fl8: 'L', horn: [null, null, null, null, 'call', 'callR'], arrow: ['ar', 'ar2'], bow: 'cnt', bell: 'toll2', chime: 'rain' }, last: { kit: 'fill' } },
    { name: 'held', bars: 2, level: 0.12, kind: 'break', chords: '6 6', play: { pad: 'padBar', glass: 'ice', kit: 'thump', bass: 'bW*0.6' } },
    { name: 'again', bars: 6, level: 1, kind: 'peak', chords: '1 3 4 7 6 5', play: { pad: 'padHalf', bass: 'b8', pulse: 'str2', war: 'hit', kit: ['warC', 'warB'], reed: 'L2', fl8: 'L2', horn: ['call', 'call2', 'callR'], horn2: ['callR', 'call', 'call2'], arrow: ['ar^', 'ar2^'], bow: 'cnt', bell: 'toll', chime: 'rain' }, last: { kit: 'fill' } },
  ] }],
});

// ------------------------------------------------------------ V 捎到了 · A 羽 → C 宫 · 88 BPM · 16 bars (43.6 s)
WB.music.add({
  id: 'shaodao', title: '捎到了', kind: 'practice', gain: -6.3, tail: 7, key: { tonic: 9, mode: 'yu' }, humanise: { ms: 7, vel: 0.07 },
  reverb: { t60: 3.4, damp: 5200 }, mix: { lead: { rev: 0.38 }, bells: { rev: 0.55, width: 1.4 }, drums: { rev: 0.26, width: 1.1 }, shine: { rev: 0.45, width: 1.3 } },
  tracks: {
    pad:   { inst: 'pad', stem: 'base', scale: 'chord', base: 55, vel: 0.55, att: 0.7, rel: 1.8, poly: 8 },
    bass:  { inst: 'sub', stem: 'base', scale: 'chord', base: 33, vel: 0.75, gate: 0.9, poly: 2 },
    arp:   { inst: 'zither', stem: 'base', scale: 'chord', base: 60, vel: 0.44, pan: -0.3, poly: 12 },
    zith:  { inst: 'zither', stem: 'lead', scale: 'penta', base: 69, vel: 0.7, pan: 0.1, poly: 8 },
    flute: { inst: 'flute', stem: 'lead', scale: 'penta', base: 81, vel: 0.62, pan: 0.05, poly: 3 },
    voice: { inst: 'voice', stem: 'lead', scale: 'penta', base: 69, vel: 0.72, pan: -0.1, poly: 3 },
    horn:  { inst: 'horn', stem: 'shine', scale: 'penta', base: 57, vel: 0.75, pan: -0.2, poly: 3 },
    hornC: { inst: 'horn', stem: 'shine', scale: 'chord', base: 53, vel: 0.36, pan: 0.25, poly: 4 },
    bow:   { inst: 'bowed', stem: 'shine', scale: 'penta', base: 69, vel: 0.6, pan: 0.35, poly: 3 },
    chime: { inst: 'chime', stem: 'bells', scale: 'penta', base: 81, vel: 0.5, pan: 0.35, poly: 14 },
    bell:  { inst: 'bell', stem: 'bells', scale: 'penta', base: 60, vel: 0.75, pan: -0.1, poly: 4, ring: 1.6 },
    glass: { inst: 'glass', stem: 'bells', scale: 'penta', base: 81, vel: 0.42, pan: -0.35, poly: 8 },
    kit:   KIT(0.62),
  },
  pats: {
    padBar: '1: c', bW: '1: 1', bH: '4: 1 . 1 3', bQ: '8: 1 . . 1 1 . 3 1', arpE: '8: 1 3 4 3 5 4 3 4', arpS: '16: 1 3 4 5 4 3 4 5 6 5 4 5 4 3 4 3', roll: '1: 1+2+3+4',
    T1: '4: 1 - 2 3 | 5 - - - | 3 - 2 1 | 2 - - -', T2: "4: 1 - 2 3 | 5 - 1' 5 | 3 - 2 - | 1 - - -", TE: '4: 1 - 2 3 | 5 - 3 - | 2 - - - | - - - -',
    un: "8: . . . . . . . . | . . 1' 5 3 5 3 2 | . . . . . . . . | . . 3 5 1' - 5 3", cnt: "2: 2' 1' | 5 2' | 3' 1' | 5 - | 1' 2' | 3' 5 | 1' 2' | 4 - ", cntE: "2: 1' 2' | 3' 5 | 4 5 | 5 -",
    stars: "8: . . 5 . . 1' . . | . 4 . . 5 . . .", river: "16: 1 2 3 5 1' 2' 3' 5' 3' 2' 1' 5 3 5 1' 5", toll: '1: 1', toll2: '4: 1 . . . | . . . .', toll5: '1: 4', last: "4: 2 . 5 . | 2' . . .",
    heart: '4: g . . .', big: '16: W+K . . s H . s . K . K s H . s s', big2: '16: W+K . s s H . s K . s K s H . t t', fill: '16: H . t . H t H t W . X . W X W W', end: '16: W+K . . . . . . . . . . . . . . .', soft: '16: W . . . . . . . x . . . . . . .',
  },
  movements: [{ name: '捎到了', bpm: 88, sections: [
    { name: 'letter', bars: 4, level: 0.22, kind: 'calm', chords: '6 3 4 3', play: { pad: 'padBar', bass: 'bW', arp: [null, null, 'arpE', 'arpE'], zith: 'T1', glass: [null, 'stars'], kit: [null, null, 'heart', 'fill*0.8'], chime: [null, null, 'stars'] } },
    { name: 'carry', bars: 8, level: 0.9, kind: 'peak', chords: '6 3 4 3 6 7 4/6 1', play: { pad: 'padBar', bass: 'bQ', arp: 'arpS', flute: ['T1', 'T2'], voice: ['T1', 'T2'], horn: ['T1', 'T2'], zith: 'un', hornC: 'padBar', bow: 'cnt', chime: ['river*0.7', 'stars'], bell: ['toll', null, 'toll', null], kit: ['big', 'big2'] }, last: { kit: 'fill' } },
    { name: 'home', bars: 4, level: 0.8, kind: 'peak', chords: '6 7 3 3', play: { pad: 'padBar', bass: ['bH', 'bH', 'bW', 'bW'], arp: ['arpS', 'arpS', 'arpE', 'arpE*0.6'], flute: 'TE', voice: 'TE', horn: 'TE', bow: 'cntE', hornC: ['padBar', 'padBar', 'padBar', null], chime: ['river', 'river', 'last', 'last'], bell: ['toll', 'toll5', 'toll2'], glass: [null, null, 'stars'], kit: ['big', 'fill', 'end', null] } },
  ] }],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
