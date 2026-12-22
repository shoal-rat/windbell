/* 嫦娥 — the finale on 广寒 (嫦娥奔月, 吴刚伐桂, 玉兔捣药). Not a fight: a DUET (WB.duel duet mode). Nothing takes hp, nobody
   falls; each movement is graded by the share of her music the traveller answers in time (strikes on the beat, loops,
   grazes, ploughs, bell waves — and here: skims through her sleeves, skims of the island's instruments). Her bent rule
   (DESIGN §5.6): THE MOON TURNS. c.st.phase 0 (new) … 1 (full) follows the music: at new moon everything she sends is
   light, at full moon everything is heavy, between them the mix shifts — so the same phrase asks for the wind at one bar
   and for the bells and the strike at another. 广寒 has no bells: her mortar, the cassia and the hall are the instruments
   (bodies; a fast pass rings them: a bell wave from there, payoff:change:<n> with n = heavy notes it will break).
     movement 1 the moon waxes once, new → full, over the whole movement
     movement 2 it turns every eight bars (full · new · full …)
     movement 3 it follows the music itself: loud bars full, quiet bars new (any chart: its own energy)
   The piece ends with both of them on the last bell: she comes to the traveller's side; winning fires `finale` once.
   Pure, deterministic; nothing reads her piece's bar numbers.
   [duels] 7a THE PHASE DECIDES WHAT AN ANSWER IS. Full moon (phase ≥ 0.6): only a strike on the beat (拍: 妙 or 准 that
   takes a note of hers) answers. New moon (≤ 0.4): only the wind answers (riding the wind through her notes, a 风环 that takes
   them or closes round an instrument, a skim of her, a sleeve or an instrument). Between: each counts half. The wrong kind
   is no miss: it stays dull (`duet.dull`). A light note met on the wind within 6 m (the reach of a 准 shell) is the wind's
   plain answer. A graze, a shot, a bell wave is never an answer. Each beat holds at most one
   answer of each kind, weighted 1 / ½ / 0 by the moon at that moment; bar credit = min(ws, strikes/need) +
   min(1 − ws, winds/needW) with ws the bar's mean strike weight, need = meter/2 beats, needW = meter/4 (a skim comes
   again after 2 s, a ring takes ~4 s: the wind's gestures are longer than a beat), summed over a phrase of 4 bars (an
   answer may land in any bar of the phrase that asked for its kind) — so a perfect strike and a perfect
   wind fill a bar alike. A movement's share = Σ credit / (bars she sent notes in + hits). Movement 3's moon
   follows the RANK of the bar's energy within the movement (half its bars are louder than the median): any chart has
   as much new moon as full. Events `duet.answer:<strike|wind>` `duet.dull` `phase:<full|new>`; state + st {kind (1 full ·
   −1 new · 0 between), bars, credit, ns nw (this bar)}. */
(function (root) {
'use strict';
const WB = root.WB;
const V = WB.perform.voices, emit = WB.sim._.emit, B = WB.bullets;
/** Parts in turn by the beat's index (V.turn keeps its count across duels: a replay would not be the same duel). */
const alt = (...parts) => (c, x) => parts[c.k % parts.length](c, x);

B.add('osmanthus', { w: B.LIGHT, r: 0.55, ttl: 7.2, color: '#ffe9a8', shape: 'petal' });   // 桂花: what the new moon sends
B.add('jade', { w: B.HEAVY, r: 0.6, ttl: 7.2, color: '#dfe8ff', shape: 'bead' });          // 玉: what the full moon sends

const C = {
  cycle: 8,            // movement 2: bars per turn of the moon
  sleeve: 6.5, sleeveR: 1.6, sleeveW: 1.1,   // her two sleeves: arcs round her (radius, body radius, rad/s)
  rest: 4,             // s an instrument rests after ringing
  reach: 6,            // a note that comes within this many metres of the traveller and leaves again unanswered is missed
  sleeveAns: 2, skimAns: 2, ringAns: 2,       // answers counted for a skim of a sleeve / of her / for ringing an instrument
  last: 6,             // s before the end of the piece she comes to the traveller's side
  jadeMiss: 3,       // a jade note let through whole counts as this many missed notes (a statistic since 7a: st.missTot)
  full: 0.6, nw: 0.4,  // [duels] 7a phase ≥ full: only the strike answers · ≤ nw: only the wind · between: each half
  need: 0.5, needW: 0.25, // [duels] 7a a bar is answered when this share of its beats holds an answer of the right kind: strikes on half its beats (one a beat), the wind on a quarter (a skim takes 2 s to come again, a ring ~4 s: the wind's gestures are longer than a beat)
  phrase: 4,           // [duels] 7a bars are judged in phrases of 4: an answer may land in any bar of the phrase that asked for its kind
  liveR: 40,           // [duels] 7a a bar counts when a note of hers came within this many metres of the traveller
  hitBars: 1,          // [duels] 7a a hit costs one bar of the share
};
const EVA = ['duet.answer:strike', 'duet.answer:wind'], EVP = ['phase:new', '', 'phase:full']; // [duels] 7a
const PAY = []; for (let i = 0; i <= 96; i++) PAY.push('payoff:change:' + i);
const bell = WB.sim.BELL;

function phaseOf(c, i) {
  const s = c.s, Bt = s.beat, ch = c.duel.chart, G = ch.songs[i] || ch.songs[ch.songs.length - 1], st = c.st;
  if (i === 0) return Math.max(0, Math.min(1, (Bt.t - G.t0) / Math.max(1, G.t1 - G.t0)));
  if (i === 1) { const bars = (Bt.i + Bt.ph - ch.bar0) / ch.meter; return 0.5 + 0.5 * Math.cos(2 * Math.PI * bars / C.cycle); }
  // [duels] 7a the rank of this BAR's energy among the movement's bars (half louder than the median: full; half quieter: new)
  const e = barEnergy(ch, Bt.bar), R = st.rank, n = st.nr; if (!n) return 0.5;
  let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (R[m] < e) lo = m + 1; else hi = m; }
  let up = lo; while (up < n && R[up] === e) up++;
  return n > 1 ? Math.max(0, Math.min(1, ((lo + up - 1) / 2) / (n - 1))) : 0.5;
}
/** [duels] 7a The mean energy of bar `bar` (its beats in the chart). */
function barEnergy(ch, bar) {
  const m = ch.meter || 4, i0 = ch.bar0 + bar * m, n = ch.energy.length; let e = 0, k = 0;
  for (let i = i0; i < i0 + m; i++) if (i >= 0 && i < n) { e += ch.energy[i]; k++; }
  return k ? e / k : 0;
}
/** [duels] 7a An answer of kind 0 (strike) or 1 (wind): counted once per beat per kind by the moon's weight, else dull. */
function answer(c, kind) {
  const st = c.st, s = c.s, D = c.duel; if (D.state !== 'play') return;
  const w = kind === 0 ? (st.phase >= C.full ? 1 : st.phase <= C.nw ? 0 : 0.5) : (st.phase <= C.nw ? 1 : st.phase >= C.full ? 0 : 0.5);
  if (!w) { if (st.dullB !== s.beat.i) { st.dullB = s.beat.i; emit(s, 'duet.dull'); } return; }
  if (kind === 0) { if (st.sb === s.beat.i) return; st.sb = s.beat.i; st.ns += w; } else { if (st.wb === s.beat.i) return; st.wb = s.beat.i; st.nw += w; } // (weighted by the moon at that moment)
  emit(s, EVA[kind]);
}
/** [duels] 7a Close the bar in progress into its phrase: what its moon asked of each kind (its mean strike weight, sampled
    every step) and the answers it got. */
function closeBar(c) {
  const st = c.st;
  if (st.live && st.wn > 0) { st.pa += st.ws / st.wn; st.pn++; st.ps += st.ns; st.pw += st.nw; }
  st.ns = 0; st.nw = 0; st.ws = 0; st.wn = 0; st.live = 0;
}
/** [duels] 7a Close the phrase: credit = min(asked of the strike, strikes / need) + min(asked of the wind, winds / needW), in bars. */
function closePhrase(c) {
  const st = c.st, m = c.s.beat.meter || 4, need = Math.max(1, m * C.need), needW = Math.max(1, m * C.needW);
  if (st.pn) { st.credit += Math.min(st.pa, st.ps / need) + Math.min(st.pn - st.pa, st.pw / needW); st.bars += st.pn; }
  st.pa = 0; st.pn = 0; st.ps = 0; st.pw = 0;
}

const rule = {
  start(c) {
    const isl = WB.world.MOONISLE, A = c.s.gate.arena, y0 = A.y - 6;
    c.st = { phase: 0, ph: 0, lo: 0, hi: 1, missed: 0, missTot: 0, offered: 0, said: 0, rung: 0, sleeves: 0, done: false, anchor: -1, inst: [-1, -1, -1], rest: new Float64Array(3),
      kind: 0, bar: -1, bars: 0, credit: 0, ns: 0, nw: 0, ws: 0, wn: 0, live: 0, pa: 0, pn: 0, ps: 0, pw: 0, sb: -1, wb: -1, dullB: -1, pc: 0, rank: new Float32Array(1024), nr: 0 }; // [duels] 7a
    const a = c.body({ oc: -1, r: 0, draw: false, cover: false, bump: false, wave: 0, skim: 0, bomb: 0, shot: 0, tag: 20 });
    c.st.anchor = a ? a.i : -1;
    for (let k = 0; a && k < 2; k++) c.body({ oc: a.i, orb: C.sleeve, oa: k * Math.PI, ow: C.sleeveW, oy: 0, r: C.sleeveR, kind: 'osmanthus', draw: false, cover: false, bump: false, wave: 0, skim: 1, bomb: 0, shot: 0, tag: 21 });
    // the instruments: the mortar of 玉兔, the cassia of 吴刚, the jade hall (positions from the island: WB.world.MOONISLE)
    // [moon] 6c: each where it stands — the mortar by the west pools (isl.mortar), the cassia's crotch (isl.tree.y + 7), the hall on its terrace (isl.hallY)
    const spots = isl.mortar ? [[isl.mortar.x, isl.mortar.y + 1.5, isl.mortar.z, 2.6, 0, 'stone'], [isl.tree.x, isl.tree.y + 7, isl.tree.z, 7, 1, 'osmanthus'], [isl.hall.x, isl.hallY + 5, isl.hall.z, 6, 1, 'jade']]
      : [[isl.hall.x - 9, y0 + 1.5, isl.hall.z - 7, 2.6, 0, 'stone'], [isl.tree.x, y0 + 9, isl.tree.z, 5.5, 1, 'osmanthus'], [isl.hall.x, y0 + 6, isl.hall.z + 2, 6, 1, 'jade']];
    for (let k = 0; k < 3; k++) {
      const q = spots[k], b = c.body({ oc: -3, ocx: q[0], ocy: q[1], ocz: q[2], r: q[3], kind: q[5], draw: false, cover: !!q[4], bump: true, harm: false, wave: 0, skim: 1, bomb: 0, shot: 0, tag: 30 + k });
      c.st.inst[k] = b ? b.i : -1;
    }
  },
  song(c, i) {
    const st = c.st; st.missed = 0; st.bar = -1; st.bars = 0; st.credit = 0; st.ns = 0; st.nw = 0; st.ws = 0; st.wn = 0; st.live = 0; st.pa = 0; st.pn = 0; st.ps = 0; st.pw = 0; st.pc = c.s.popSeq; // [duels] 7a
    if (i !== 2) return;
    const ch = c.duel.chart, G = ch.songs[2] || ch.songs[ch.songs.length - 1], m = ch.meter || 4; let n = 0, last = -1e9;
    for (let k = 0; k < ch.beats.length && n < st.rank.length; k++) { const t = ch.beats[k]; if (t < G.t0 || t >= G.t1) continue; const bar = Math.floor((k - ch.bar0) / m); if (bar === last) continue; last = bar; st.rank[n++] = barEnergy(ch, bar); }
    st.nr = n; st.rank.subarray(0, n).sort(); // [duels] 7a movement 3: the moon by the rank of the bar's energy
  },
  step(c, dt) {
    const st = c.st, D = c.duel, i = D.song;
    const target = phaseOf(c, i);
    st.phase += (target - st.phase) * Math.min(1, dt * 3); // the moon eases into its phase
    // [duels] 7a the crossings, the bar's moon and its answers
    const kd = st.phase >= C.full ? 1 : st.phase <= C.nw ? -1 : st.kind === 1 && st.phase > 0.5 ? 1 : st.kind === -1 && st.phase < 0.5 ? -1 : 0;
    if (kd !== st.kind) { if (kd) emit(c.s, EVP[kd + 1]); st.kind = kd; }
    if (D.state === 'play') {
      const bar = c.s.beat.bar; if (bar !== st.bar) { if (st.bar >= 0) { closeBar(c); if (Math.floor(bar / C.phrase) !== Math.floor(st.bar / C.phrase)) closePhrase(c); } st.bar = bar; }
      st.ws += st.phase >= C.full ? 1 : st.phase <= C.nw ? 0 : 0.5; st.wn++;
      st.pc = c.s.popSeq; // (the pulse hook reads the pops made after this point in the step)
    }
    for (let k = 0; k < 3; k++) if (st.rest[k] > 0) st.rest[k] -= dt;
    // missed notes: came within reach of the traveller and left it again with no answer (not grazed, ploughed, struck, cancelled).
    // (e.lt is the link parameter, unused off a link: 0 = not yet near · 2 = near now · 3 = counted)
    const E = c.s.enemy, P = c.p.pos, R2 = C.reach * C.reach;
    if (D.state === 'play') for (let n = 0; n < E.length; n++) {
      const e = E[n]; if (e.dead || e.guard || e.lk >= 0 || e.lt === 3 || e.grace > 5) continue;
      const dx = e.p.x - P.x, dy = e.p.y - P.y, dz = e.p.z - P.z, d2 = dx * dx + dy * dy + dz * dz, near = d2 < R2;
      if (d2 < C.liveR * C.liveR) st.live = 1; // [duels] 7a this bar asked something
      if (near && e.w === 0 && c.p.windOn && !(e.u & 1)) { e.u |= 1; answer(c, 1); } // [duels] 7a a light note met on the wind within 6 m (as near as a 准 strike's shell): the wind took it
      if (near && e.lt === 0) { e.lt = 2; st.offered++; }
      else if (!near && e.lt === 2) { e.lt = 3; if (e.w === 1 || (!e.near && !e.swept)) { const m = e.w === 1 ? C.jadeMiss : 1; st.missed += m; st.missTot += m; } } // jade is answered only by striking or shooting it (it never leaves whole); grazing it is not answering
    }
    if (st.phase > 0.9 && !(st.said & 1)) { st.said |= 1; c.say('full'); }
    if (st.phase < 0.1 && (st.said & 1) && !(st.said & 2)) { st.said |= 2; c.say('new'); }
  },
  spawn(c, e) { // what she sends follows the moon: heavy with the share `phase`, a fixed golden-ratio sequence per note
    if (e.guard) return;
    const q = (Math.round(e.ph / 2.399) * 0.6180339887) % 1, heavy = q < c.st.phase;
    const P = c.p.pos, d = Math.hypot(e.p.x - P.x, e.p.y - P.y, e.p.z - P.z) - 2, v = Math.hypot(e.vel.x, e.vel.y, e.vel.z) + Math.hypot(c.p.vel.x, c.p.vel.y, c.p.vel.z); // closing speed
    const seen = d > 0.7 * v;                                           // jade only where it is seen ≥ 0.7 s before it can reach her
    if (heavy && seen && e.w === 0) c.remap(e, 'jade');
    else if ((!heavy || !seen) && e.w === 1) c.remap(e, 'osmanthus');   // (at her side, at the very end, she sends only blossom)
  },
  skim(c) { c.duel.duet.answered += C.skimAns; answer(c, 1); }, // [duels] 7a a skim of her: the wind
  pulse(c, kind) { // [duels] 7a a strike answers only when the traveller pressed it (not 和鸣's own downbeat pulse) and it took a note of hers
    const s = c.s, st = c.st, U = s.pops, N = U.length; if (s.bt.press !== kind) return;
    for (let k = Math.max(st.pc, s.popSeq - N); k < s.popSeq; k++) if (U[k & (N - 1)].how === kind) { answer(c, 0); break; }
    st.pc = s.popSeq;
  },
  loop(c, L) { // [duels] 7a a 风环 that takes her notes, or closes round an instrument, is the wind's answer
    let k = L.count > 0 ? 1 : 0; const st = c.st, B = c.bodies;
    for (let q = 0; q < 3 && !k; q++) { const i = st.inst[q]; if (i >= 0 && B[i].on && WB.sim.inLoop(L, B[i].x, B[i].y, B[i].z)) k = 1; }
    if (k) answer(c, 1);
  },
  grade(c, j, a, h) { closeBar(c); closePhrase(c); const st = c.st; return st.credit / Math.max(1, st.bars + C.hitBars * h); }, // [duels] 7a Σ bar credit / (bars she asked something in + hits)
  skimBody(c, b) {
    const st = c.st, s = c.s;
    if (b.tag === 21) { s.duel.duet.answered += C.sleeveAns; st.sleeves++; answer(c, 1); return; } // [duels] 7a a sleeve: the wind
    const k = b.tag - 30; if (k < 0 || k > 2 || st.rest[k] > 0) return;
    answer(c, 1); // [duels] 7a an instrument rung by a fast pass: the wind
    st.rest[k] = C.rest; st.rung++; s.duel.duet.answered += C.ringAns;
    const onb = WB.beat.onBeat(s, false); if (onb) { WB.beat.act(s, 1); emit(s, 'onbeat:bell'); }
    const max = bell.waveR * (onb ? WB.beat.BEAT.bellMul : 1);
    let n = 0; for (const e of s.enemy) if (e.w === 1 && !e.guard && Math.hypot(e.p.x - b.x, e.p.y - b.y, e.p.z - b.z) < max) n++;
    s.rings.push({ bell: 'moon.instrument', x: b.x, y: b.y, z: b.z, age: 0, r: 0, r0: 0, max });
    emit(s, PAY[Math.min(96, n)]);
    if (!(st.said & 4)) { st.said |= 4; c.say('ring'); }
  },
  end(c, how) { if (how === 'win' && !c.st.done) { c.st.done = true; emit(c.s, 'finale'); } },
};

// she circles the island, a little above it, turning toward the traveller; at the very end she comes to the traveller's side
function move(c, out) {
  const b = c.boss.pos, P = c.p.pos, D = c.duel, A = c.s.gate.arena, Mo = WB.world.MOON;
  const G = D.chart.songs[D.song], left = (D.song === D.chart.songs.length - 1 || D.song === 2) ? G.t1 - c.s.beat.t : 1e9;
  let tx, ty, tz;
  if (left < C.last) { tx = P.x + 3; ty = P.y + 0.5; tz = P.z; }
  else {
    const a = D.age * 0.11, r = 38;
    tx = Mo.x + Math.cos(a) * r; tz = Mo.z - 12 + Math.sin(a) * r; ty = A.y + 10 + Math.sin(D.age * 0.5) * 4;
    tx += (P.x - tx) * 0.2; tz += (P.z - tz) * 0.2;
  }
  const k = left < C.last ? 1.6 : 0.8;
  out.x = Math.max(-14, Math.min(14, (tx - b.x) * k)); out.y = Math.max(-8, Math.min(8, (ty - b.y) * k)); out.z = Math.max(-14, Math.min(14, (tz - b.z) * k));
}

const fl = { flutter: 1.1 }, fl2 = { flutter: 1.5 };
WB.duel.define('change', {
  name: '月宫 · 嫦娥',
  gate: 'moonhall',
  piece: 'change', time: 0.0, bpm: 84, dur: 213,
  duet: true,
  rule,
  lines: {
    greet: '嫦娥：你从那边来。我在这里看了很久的灯。陪我唱一支吧，不分输赢。',
    bow: '嫦娥：这一段，你都接住了。',
    win: '嫦娥：最后一声铃，我们一起听。去吧，替我看一眼人间的灯。',
    full: '嫦娥：月圆了，来的东西都重。敲一敲，它们就碎。',
    new: '嫦娥：月又缺了。轻的东西，乘风去接。',
    ring: '嫦娥：桂树也会响的。吴刚砍了一千年，才知道。',
  },
  songs: [
    {
      // 初弦「望乡」: the moon waxes once over the movement — first everything she sends is light (ride the wind, loop it),
      // by the end everything is heavy (strike on the beat, ring the instruments). The mix in between asks for both.
      name: '初弦「望乡」', color: '#ffe9a8', hp: 10, move,
      hint: '月还缺着，她送来的都是轻的：乘风迎上去，或者踩着拍子打回去。',
      voice: {
        low: V.strong(0.6, V.aimed('jade', { n: 2, spread: 0.3 })),
        mid: V.cone('osmanthus', { n: 12, spread: 0.45, gapN: 6, gapW: 2, opt: fl }),
        high: V.string('osmanthus', { n: 2, swing: 0.1, opt: fl }),
        sustain: V.curtain('osmanthus', { cols: 6, rows: 3, spacing: 2.8, opt: fl }),
        peak: V.peak(V.both(V.ring('jade', { n: 14, lifts: [0.1], gapN: 7, gapW: 2 }), V.cone('osmanthus', { n: 12, spread: 0.5, gapN: 6, gapW: 2, opt: fl })), { beats: 8, every: 4 }),
        calm: V.calm('osmanthus', { n: 2 }),
      },
    },
    {
      // 盈亏「捣药」: the moon turns every eight bars; her sleeves sweep arcs round her — skim through them.
      name: '盈亏「捣药」', color: '#dfe8ff', hp: 10, move,
      hint: '月圆时，敲响臼、桂树和殿；月缺时，乘风去接。',
      voice: {
        low: V.strong(0.55, V.ring('jade', { n: 16, lifts: [0.08], gapN: 8, gapW: 2 }), V.aimed('jade', { n: 2, spread: 0.3 })),
        mid: alt(V.fan('osmanthus', { n: 10, spread: 0.75, rows: [-0.1, 0.1], opt: fl }), V.cone('osmanthus', { n: 14, spread: 0.5, gapN: 7, gapW: 2, opt: fl2 })),
        high: V.string('osmanthus', { n: 3, swing: 0.09, opt: fl }),
        sustain: V.curtain('osmanthus', { cols: 7, rows: 3, spacing: 2.7, opt: fl }),
        peak: V.peak(V.both(V.ring('jade', { n: 18, lifts: [-0.05, 0.2], gapN: 6, gapW: 2 }), V.fan('osmanthus', { n: 12, spread: 0.85, rows: [-0.12, 0.12], opt: fl })), { beats: 8, every: 4 }),
        calm: V.calm('osmanthus', { n: 2 }),
      },
    },
    {
      // 既望「同归」: the moon follows the music — loud bars full, quiet bars new; the last bars bring her to your side.
      name: '既望「同归」', color: '#bcd0ff', hp: 10, move,
      hint: '月跟着曲子圆缺：响了就圆，静了就缺。听着它飞。',
      voice: {
        low: V.strong(0.5, V.ring('jade', { n: 18, lifts: [-0.1, 0.15], gapN: 6, gapW: 2 }), V.aimed('jade', { n: 3, spread: 0.35 })),
        mid: alt(V.cone('osmanthus', { n: 16, spread: 0.55, gapN: 8, gapW: 2, opt: fl }), V.fan('osmanthus', { n: 12, spread: 0.8, rows: [-0.12, 0.12], opt: fl2 })),
        high: V.string('osmanthus', { n: 3, swing: 0.08, opt: fl }),
        sustain: V.curtain('osmanthus', { cols: 8, rows: 3, spacing: 2.6, opt: fl }),
        peak: V.peak(V.both(V.ring('jade', { n: 24, lifts: [-0.15, 0.05, 0.25], gapN: 6, gapW: 2 }), V.cone('osmanthus', { n: 16, spread: 0.55, gapN: 8, gapW: 2, opt: fl })), { beats: 8, every: 4 }),
        calm: V.calm('osmanthus', { n: 3 }),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
