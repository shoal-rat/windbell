/* Keeper 精卫 — the small bird of 《山海经·北山经》 who carries twigs and pebbles from the western hills to fill the sea, on
   镜原 where the water lies like a mirror. Light: feather · heavy: stone. The bent rule (DESIGN §5.6): she is too small and
   too fast to shoot — straight shots and skims do nothing while she flies; only a 风环 closed round her binds her, and
   while she is bound everything counts (homing 风花 and the echoes of a 拍 find her too). She drops stones; every stone
   has a twin in the mirror below it: the twin shows in the water first, then rises at you a beat after its stone.
   So the duel is a chase flown in loops with stones from above and below. The mirror gives the wind all over the
   arena (乘风 builds as if skimming water). She tires with the music: on calm sections and every few bars she rests on
   the air, slow — then even a shot can reach her. Each bind is a big moment: `payoff:jingwei:<damage taken while bound>`.
   Nothing reads her own piece's bar numbers: any chart.
   State for the picture / sound: s.duel.st {rest (1 resting), hx hy hz (her perch: she darts round it), water (the
   mirror's level), nt (twins waiting in the water), bindD (damage in this bind)}. Twins: bullets with e.twin (in the
   water while e.delay > 0). Events: `jingwei.rest` `jingwei.fly` `payoff:jingwei:<n>`. */
(function (root) {
'use strict';
const WB = root.WB;
const { clamp } = WB.math;
const V = WB.perform.voices, W = WB.world, emit = WB.sim._.emit;

WB.bullets.add('feather', { w: WB.bullets.LIGHT, r: 0.5, ttl: 7, color: '#f4f1ea', shape: 'feather' });

const J = {
  dart: 10,          // m: she darts round her perch, a new point on every beat
  dartSpeed: 34,     // m/s
  keep: 28,          // her perch keeps this far from the traveller (horizontal)
  perch: 4,          // m/s the perch wanders
  rest: 6,           // m/s while resting
  above: 7,          // m over the traveller
  riseMin: 14, riseMax: 28, show: 0.6, // a twin rises at 14–28 m/s after ≥ 0.6 s in the water
  build: 1.6,        // the mirror: 乘风 builds ×1.6 everywhere in the arena
  twinsPerStep: 12,
};
const PAY = []; for (let i = 0; i <= 400; i++) PAY.push('payoff:jingwei:' + i);

const h01 = (i, k) => { let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 7, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x27d4eb2f); x ^= x >>> 13; return (x >>> 0) / 4294967296; };

/** [play] A straight stone at most every `sec` seconds of song time (else `b`): teeth set by the clock, not by how loud a chart
    opens (a still traveller falls in 25–50 s on any chart). The count belongs to the performance (its ctx). */
function every(sec, a, b) { const last = new WeakMap(); return (c, x) => { const t = last.get(c); if (t === undefined || c.at - t >= sec || c.at < t) { const n = a(c, x); if (n) last.set(c, c.at); return n; } return b ? b(c, x) : 0; }; }

const rule = {
  rest: 3, lag: 1, loopRest: 0,
  start(c) {
    const b = c.boss.pos, M = W.MIRROR;
    c.st = { lr: 0, rest: 0, hx: b.x, hy: b.y, hz: b.z, tx: b.x, ty: b.y, tz: b.z, beat: -1, water: M ? M.level : 40.36, mx: M ? M.x : 0, mz: M ? M.z : 0, mr: M ? M.r : 0, nt: 0, bindD: 0, bound: 0, said: 0 };
    c.air.on = true; c.air.build = J.build;
  },
  song(c) { c.st.beat = -1; c.st.lr = 0; },
  /** [play] 填海 (movement 2): a closed 风环 stills the sea — she stops to rest where she is for one bar. */
  loop(c, L) {
    const R = c.duel.R, st = c.st, B = c.s.beat; if (!R.loopRest || c.boss.bound > 0) return;
    st.lr = R.loopRest * (B.meter || 4) * (B.len || 0.5); st.beat = -1;
    if (!(st.said & 2)) { st.said |= 2; c.say('still'); }
  },
  step(c, dt) {
    const st = c.st, s = c.s, B = s.beat, b = c.boss, P = c.p.pos, A = s.gate.arena, R = c.duel.R;
    // she tires with the music: calm or break sections, and one bar in every `rest`
    if (st.lr > 0) st.lr -= dt; // [play] 填海: she rests in the still water of a loop you closed
    const rest = B.kind === 'calm' || B.kind === 'break' || (R.rest > 0 && B.bar % R.rest === R.rest - 1) || st.lr > 0 ? 1 : 0;
    if (rest !== st.rest) { st.rest = rest; emit(s, rest ? 'jingwei.rest' : 'jingwei.fly'); if (rest && !(st.said & 1)) { st.said |= 1; c.say('rest'); } }
    // the perch wanders, keeping its distance; on each beat (flying) she darts to a new point round it
    const dx = P.x - st.hx, dz = P.z - st.hz, d = Math.hypot(dx, dz) || 1, radial = clamp((d - J.keep) * 0.6, -J.perch * 2, J.perch * 3);
    st.hx += (dx / d * radial - dz / d * J.perch) * dt; st.hz += (dz / d * radial + dx / d * J.perch) * dt;
    st.hy += clamp(P.y + J.above - st.hy, -6, 6) * dt;
    const rr = Math.hypot(st.hx - A.x, st.hz - A.z); if (rr > A.r - 20) { st.hx = A.x + (st.hx - A.x) * (A.r - 20) / rr; st.hz = A.z + (st.hz - A.z) * (A.r - 20) / rr; }
    st.hy = clamp(st.hy, A.y + 6, A.y + 60);
    if (B.i !== st.beat) {
      st.beat = B.i;
      const a = h01(B.i, 1) * 6.2832, r = rest ? 2 : J.dart * (0.5 + 0.5 * h01(B.i, 2));
      st.tx = st.hx + Math.cos(a) * r; st.tz = st.hz + Math.sin(a) * r; st.ty = st.hy + (h01(B.i, 3) - 0.5) * (rest ? 1 : 8);
    }
    // bound: the damage of this bind, told when it ends
    if (b.bound > 0) st.bound = 1;
    else if (st.bound) { st.bound = 0; emit(s, PAY[Math.min(400, Math.round(st.bindD))]); st.bindD = 0; }
    // twins: every fresh stone has one in the mirror below where it was dropped; it rises at the traveller a beat after it
    let n = 0; const E = s.enemy, L = B.len;
    for (let i = 0, m = E.length; i < m; i++) {
      const e = E[i];
      if (e.age !== 0 || e.kind !== 'stone' || e.twin || e.dead || e.guard) continue;
      if (n++ >= J.twinsPerStep) break;
      const x = e.p.x, z = e.p.z, y = st.water + 0.7;
      if (Math.hypot(x - st.mx, z - st.mz) > st.mr - 10 || !W.inside(x, st.water - 0.6, z)) continue; // no mirror under it: no twin
      const D2 = Math.hypot(P.x - x, P.y - y, P.z - z);
      let at = (e.at || B.t + 1) + L * R.lag, tau = at - B.t;
      while (D2 / Math.max(0.05, tau - J.show) > J.riseMax && tau < 8) { at += L; tau += L; }
      const sp = clamp(D2 / Math.max(0.05, tau - J.show), J.riseMin, J.riseMax);
      const t = WB.duel.spawnAt(s, 'stone', x, y, z, 0, 1, 0, 0, null);
      if (!t) break;
      // the twin keeps its stone's line: it will pass the traveller on the same side, as far off as the stone does
      const vl = Math.hypot(e.vel.x, e.vel.y, e.vel.z) || 1, ux = e.vel.x / vl, uy = e.vel.y / vl, uz = e.vel.z / vl;
      const qx = e.p.x - P.x, qy = e.p.y - P.y, qz = e.p.z - P.z, k = qx * ux + qy * uy + qz * uz;
      t.twin = true; t.delay = Math.max(J.show, tau - D2 / sp); t.vmax = sp; t.at = at; t.ttl = t.delay + 4.5;
      t.oa = qx - ux * k; t.ow = qy - uy * k; t.oy = qz - uz * k; // (a twin never orbits: these hold its offset)
      if (R.lag >= 1) { // [play] in the first two movements a twin is the mirror's echo, not a second shot: it rises 2.4 m to the side of its stone's line (the twins that meet you are the third's)
        let ol = Math.hypot(t.oa, t.ow, t.oy); if (ol < 0.3) { t.oa = -uz; t.ow = 0; t.oy = ux; ol = Math.hypot(t.oa, t.oy) || 1; }
        if (ol < 2.4) { const m = 2.4 / ol; t.oa *= m; t.ow *= m; t.oy *= m; }
      }
    }
    // twins whose time in the water is over rise toward the traveller (+ their stone's offset)
    for (let i = 0; i < E.length; i++) {
      const e = E[i];
      if (!e.twin || e.kind !== 'stone' || e.delay > 0 || e.vmax <= 0 || e.dead) continue;
      const tx = P.x + e.oa - e.p.x, ty = P.y + e.ow - e.p.y, tz = P.z + e.oy - e.p.z, l = Math.hypot(tx, ty, tz) || 1, k = e.vmax / l;
      e.vel.x = tx * k; e.vel.y = ty * k; e.vel.z = tz * k; e.vmax = 0;
    }
  },
  hurt(c, dmg, src) {
    const st = c.st, b = c.boss;
    if (b.bound > 0 || src === 'bind' || src === 'bomb' || src === 'petal' || src === 'echo' || (st.rest && src === 'shot')) {
      if (b.bound > 0 || src === 'bind') st.bindD += dmg;
      return dmg;
    }
    return 0; // too small and too fast: shots and skims miss
  },
};
/** Her flight: darting to the beat's point (fast), or drifting while she rests. */
function move(c, out) {
  const st = c.st, b = c.boss.pos, ex = st.tx - b.x, ey = st.ty - b.y, ez = st.tz - b.z, e = Math.hypot(ex, ey, ez) || 1;
  const sp = Math.min(st.rest ? J.rest : J.dartSpeed, e * 6);
  out.x = ex / e * sp; out.y = ey / e * sp; out.z = ez / e * sp;
}

const lift = { flutter: 1.5 };
const alt = (a, b) => (c, x) => (c.k & 1 ? b(c, x) : a(c, x)); // parts by the beat's parity (V.turn keeps a counter across duels)
const altBar = (a, b) => (c, x) => ((c.k >> 2) & 1 ? b(c, x) : a(c, x)); // a on every other bar
WB.duel.define('jingwei', {
  name: '镜原衔石 · 精卫',
  gate: 'mirrorgate',
  piece: 'jingwei', time: 0.74, bpm: 108, dur: 189,
  rule,
  lines: {
    greet: '精卫：海还没有填平。你要拦我，就先追上我。',
    bow: '精卫：……被圈住了。再衔一根就好。',
    win: '精卫：还差一根。你去西山的时候，替我看看那里的树。',
    rest: '精卫：（她在风里停了一停，翅膀慢下来。）',
    still: '精卫：（环里的水静下来了。她落下来，喘一口气。）', // [play]
  },
  songs: [
    {
      // 衔石: stones from above, their twins from the mirror a beat later; feathers around. She rests one bar in three.
      // Lesson: shots miss; ride the wind (the mirror gives it fast) and close a loop round her — then everything counts.
      name: '衔石「西山一枝」', color: '#d8483a', hp: 16, move,
      hint: '她太小太快。乘风绕她一圈，圈住了就打得中。',
      again: '乘风绕她一圈，或者等她歇翅的那一小节。', // [play]
      rule: { rest: 3, lag: 1 },
      voice: {
        low: V.strong(0.55, every(7.5, V.aimed('stone', { n: 1 }), V.aimed('stone', { n: 2, spread: 0.36, fixed: true }))), // [play] one straight at you at most every 7.5 s, else a pair either side
        mid: V.cone('feather', { n: 14, spread: 0.42, gapN: 7, gapW: 2, opt: lift }),
        high: V.string('feather', { n: 2, swing: 0.1, opt: lift }),
        sustain: V.curtain('feather', { cols: 7, rows: 4, spacing: 2.8, opt: lift }),
        peak: V.peak(V.both(V.aimed('stone', { n: 3, spread: 0.5 }), V.cone('feather', { n: 16, spread: 0.4, gapN: 8, gapW: 2, opt: lift })), { beats: 8, every: 4 }),
        calm: altBar(V.both(V.aimed('stone', { n: 2, spread: 0.36, fixed: true }), V.calm('feather', { n: 1, twice: false })), V.calm('feather', { n: 2, spread: 0.3 })), // even a quiet bar drops stones: every other one ([play] the quiet feathers fan wider)
      },
    },
    {
      // 填海: rings and walls of feathers press while the stones keep falling; she still rests one bar in three.
      // Lesson: the wind ploughs feathers; loop her inside the rings and the loop takes the feathers too (风花).
      name: '填海「一石一浪」', color: '#7fb6d8', hp: 15, move,
      hint: '画一个环，环里的水就静了，她会停下来歇翅。', // [play] 填海's own turn
      again: '画一个环，等她停下歇翅的那一小节。', // [play]
      rule: { rest: 3, lag: 1, loopRest: 1 }, // [play] she rests every third bar as before, and a loop you close stills the sea and she rests at its heart for a bar
      voice: {
        low: V.strong(0.5, every(8, V.aimed('stone', { n: 1 }), V.aimed('stone', { n: 2, spread: 0.3 }))), // [play] a straight stone at most every 8 s, else the pair
        mid: alt(V.ring('feather', { n: 22, lifts: [0.08], gapN: 11, gapW: 3, tele: false, opt: lift }), V.fan('feather', { n: 9, spread: 0.7, rows: [-0.1, 0.12], opt: lift })),
        high: V.string('feather', { n: 2, swing: 0.09 }),
        sustain: V.curtain('feather', { cols: 8, rows: 4, spacing: 2.6, opt: lift }),
        peak: V.peak(V.both(V.ring('stone', { n: 18, lifts: [-0.15], gapN: 6, gapW: 2 }), V.ring('feather', { n: 24, lifts: [0.15], gapN: 8, gapW: 2, tele: false, opt: lift })), { beats: 8, every: 4 }),
        calm: V.calm('feather', { n: 2 }),
      },
    },
    {
      // 精卫鸣: the mirror answers on the same beat — stone above, twin below, arriving together; she rests only one bar in
      // six. Lesson: fly the loop through the pincer; a bell wave shatters stone and twin alike; the shards are yours to gather.
      name: '精卫「镜中千石」', color: '#f4f1ea', hp: 18, columns: true, move,
      hint: '石头和倒影上下一起来，从中间的缝里飞过去。',
      again: '她歇翅时才打得中：乘风绕她一圈，圈住了什么都打得中。', // [play]
      rule: { rest: 6, lag: 0 },
      voice: {
        low: V.strong(0.45, V.aimed('stone', { n: 2, spread: 0.35 })),
        mid: alt(V.cone('feather', { n: 18, spread: 0.45, gapN: 9, gapW: 2, opt: lift }), V.fan('feather', { n: 11, spread: 0.8, rows: [-0.12, 0.13], opt: lift })),
        high: V.string('feather', { n: 3, swing: 0.08 }),
        sustain: V.curtain('feather', { cols: 9, rows: 4, spacing: 2.6, opt: lift }),
        peak: V.peak(V.both(V.ring('stone', { n: 24, lifts: [-0.2, 0.1], gapN: 6, gapW: 2 }), V.cone('feather', { n: 20, spread: 0.5, gapN: 10, gapW: 2, opt: lift })), { beats: 8, every: 4 }),
        calm: V.calm('feather', { n: 3 }),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
