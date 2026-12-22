/* Keeper 题叶人 — the Tang palace lady of the red-leaf poem (唐人"红叶题诗"), who writes a line on each maple leaf and
   lets the stream carry it away. Her duel is flown in the gorge of 枫火谷 over her pool: rock walls on both sides, the
   stream below (fly low along it: ground effect, more speed). Light: red leaves · heavy: ink drops.
   The bent rule (DESIGN §5.6): her red leaves follow the traveller's wake. A leaf the traveller ploughs aside while riding
   the wind does not fly off — it falls in behind her and follows (a train along the wake: the faster she flies the longer
   it grows); when the wind drops the whole train rings her by the next beat and closes on the one after (strike it, dash, ride again). A closed 风环
   hands the whole train back as 风花, the more the better (payoff). The train weighs: 0.3 m/s of drag per leaf (≤ 16)
   and the wind builds 1/(1 + n/25) as fast behind n leaves — carry it too long and speed itself runs out. Ink drops fall and, past their beat, spread into slow
   pools in the air: leaves gather in them, the traveller is slowed and loses the wind inside, a skim at speed bursts one
   (its gathered leaves join the train). Every number reads the beat clock — never her own piece's bar numbers: any chart.
   State for the picture / sound: s.duel.st {tn (leaves in the train now), close (1 while it closes in), ta (song time it lands), pools};
   a train leaf has e.tr = 1. Events: `train:<n>` (every 10th leaf joining) · `train.close` · `payoff:tiye:<n>` (leaves
   handed back by one loop) · bodies of kind 'ink' are the pools (body.break:skim when burst).
   [duels] 7a 「题叶成诗」: each movement is a quatrain and the train is the brush. Lines 1–3 are hers: three SEALS on her
   ring at 2/3, 1/3 and 0 of its hp. Shots, strikes, skims and petals wear the ring only down to the next unwritten seal (the
   surplus is lost; at the seal she is not hurt at all). A seal is broken — the line WRITTEN — only when a closed 风环 hands
   back a train of ≥ `need` leaves (6 / 22 / 48); early, it writes the line in advance (the ring drops to that seal). The
   leaves beyond `need` stay 风花 for the next segment. A written line: she rests one bar (no births). The third line breaks
   her; the fourth is the ANSWER, written by 和鸣 (no hit). A traveller who ignores the train wears one third of the ring and
   passes by time. State + st {need seal (next unwritten line 0…3) wait (1 at an unwritten seal) ready (1 while tn ≥ need)
   lines (bit mask)}; events `seal` `line:<k>` `line.answer`; text `duel.tiye.verse.<movement>.<line>` `duel.tiye.hint.*`. */
(function (root) {
'use strict';
const WB = root.WB;
const { clamp } = WB.math;
const V = WB.perform.voices, E = WB.sim._.emit, tell = WB.sim._.tell, TX = WB.text.t;
const LINE = ['line:0', 'line:1', 'line:2'], VERSE = [0, 1, 2].map((j) => [0, 1, 2, 3].map((k) => 'duel.tiye.verse.' + j + '.' + k)); // [duels] 7a (no string building in a step)
/** [duels] 7a the hp of seal k on a ring of `max`: 2/3, 1/3, then a hair above 0 (hp 0 is the break, only a written line gives it). */
const sealHp = (max, k) => (k < 2 ? max * (2 - k) / 3 : max * 1e-3);

WB.bullets.add('redleaf', { w: WB.bullets.LIGHT, r: 0.6, ttl: 7, color: '#e2452f', shape: 'leaf' });
WB.bullets.add('ink', { w: WB.bullets.HEAVY, r: 0.55, ttl: 6, color: '#2c2433', shape: 'ink' });

const T = { slot0: 4, slots: 44, pull: 4, vmax: 80, keep: 2.2, close: 11, closeTtl: 4.5, per: 4, perCap: 200, petals: 24,
  ringR: 9, drag: 0.3, dragMax: 16, buildK: 25, poolR: 4.5, poolLife: 7, poolMax: 6, poolDrag: 2.5, poolWind: 1.3, poolAfter: 0.3 };

const rule = {
  catchR: 0, close: 11,
  start(c) { c.st = { tn: 0, seq: 0, close: 0, ta: 0, tl: 0.5, pools: 0, o: { x: 0, y: 0, z: 0, t: 0 }, said: 0,
    need: 6, seal: 0, wait: 0, ready: 0, lines: 0, waitT: 0, hs: 0, rs: 0, mv: 0 }; }, // [duels] 7a the poem
  song(c, i) { const st = c.st; st.close = 0; st.need = c.duel.R.need || 6; st.seal = 0; st.wait = 0; st.ready = 0; st.lines = 0; st.waitT = 0; st.hs = 0; st.mv = i | 0; }, // [duels] 7a
  hurt(c, dmg) { return c.st.wait ? 0 : dmg; }, // [duels] 7a at an unwritten seal she is not hurt (the floor in the core keeps the surplus off)
  songEnd(c, j, grade) { const st = c.st; c.duel.floor = 0; st.wait = 0; if (grade === 'harmony' && st.seal >= 3) { st.lines |= 8; E(c.s, 'line.answer'); tell(c.s, TX(VERSE[j % 3][3]), 5); } }, // [duels] 7a the fourth line: 和鸣
  spawn(c, e) { e.tr = 0; },
  step(c, dt) {
    const st = c.st, R = c.duel.R, s = c.s, p = c.p, P = p.pos, En = s.enemy, o = st.o, riding = p.windOn, wind = riding && s.wake.n > T.slot0 + 2; // (a fresh wake after a loop: they hold)
    const catchR2 = R.catchR * R.catchR, closeV = R.close || T.close, t = s.beat.t;
    if (!riding && st.tn > 0 && !st.close) { st.close = 1; st.ta = s.beat.next + s.beat.len; st.tl = s.beat.len; E(s, 'train.close'); } // a ring by the next beat, landing on the one after
    if (riding) st.close = 0;
    let tn = 0;
    for (let i = 0; i < En.length; i++) {
      const e = En[i]; if (e.dead) continue;
      if (e.kind === 'ink') { // past its beat an ink drop spreads into a pool
        if (e.at > 0 && t > e.at + T.poolAfter) { // (six pools at most: past that a drop just soaks away)
          const b = st.pools < T.poolMax ? c.body({ x: e.p.x, y: e.p.y, z: e.p.z, r: T.poolR, kind: 'ink', life: T.poolLife, cover: false, bump: false, wave: 2, skim: 2, bomb: 2, shot: 0 }) : null;
          if (b) st.pools++;
          c.cancel(e, 'rule');
        }
        continue;
      }
      if (e.kind !== 'redleaf' || e.guard) continue;
      if (!e.tr) { // joins the train: ploughed aside while riding — or (song 3) anywhere near the wake
        let join = wind && e.swept && e.grace > 0;
        if (!join && catchR2 > 0 && wind) { for (let k = 2; k < 12 && !join; k += 3) if (c.wakePoint(k, o)) { const dx = e.p.x - o.x, dy = e.p.y - o.y, dz = e.p.z - o.z; join = dx * dx + dy * dy + dz * dz < catchR2; } }
        if (!join) continue;
        e.tr = 1; e.swept = true; e.gid = 0; e.at = 0; e.acc = 0; e.turn = 0; e.delay = 0; e.flutter = 0.6; e.ph = st.seq++; // (at 0: no beat of its own now)
        if (st.seq % 10 === 0) E(s, 'train:' + st.seq);
      }
      tn++;
      if (wind) { // follow the wake: each leaf keeps its own place along it (2 m apart)
        const k = T.slot0 + (e.ph | 0) % T.slots;
        if (c.wakePoint(Math.min(k, s.wake.n - 1), o)) {
          let vx = (o.x - e.p.x) * T.pull, vy = (o.y - e.p.y) * T.pull, vz = (o.z - e.p.z) * T.pull; const l = Math.hypot(vx, vy, vz);
          if (l > T.vmax) { vx *= T.vmax / l; vy *= T.vmax / l; vz *= T.vmax / l; }
          e.vel.x = vx; e.vel.y = vy; e.vel.z = vz; e.grace = Math.max(e.grace, 0.3);
        }
        if (e.ttl < T.keep) e.ttl = T.keep;
      } else if (riding) { if (e.ttl < T.keep) e.ttl = T.keep; // the wake is starting again: they wait for it
      } else if (t < st.ta + st.tl * 0.25) { // (they close a sixteenth apart: one dash does not cover them all) the wind dropped: the train rings her (9 m out, its own bearing each), then closes on one beat
        const rem = st.ta + (((e.ph | 0) % 4) - 1.5) * st.tl * 0.16 - t, ring = rem > st.tl, a = (e.ph | 0) * 2.39996, el = (((e.ph | 0) * 7) % 9 - 4) * 0.16;
        const tx = ring ? P.x + Math.cos(a) * Math.cos(el) * T.ringR : P.x, ty = ring ? P.y + Math.sin(el) * T.ringR : P.y, tz = ring ? P.z + Math.sin(a) * Math.cos(el) * T.ringR : P.z;
        const dx = tx - e.p.x, dy = ty - e.p.y, dz = tz - e.p.z, d = Math.hypot(dx, dy, dz) || 1, v = clamp(d / Math.max(0.05, ring ? rem - st.tl : rem), ring ? 4 : closeV, 70);
        e.vel.x = dx / d * v; e.vel.y = dy / d * v; e.vel.z = dz / d * v;
        if (e.ttl > T.closeTtl) e.ttl = T.closeTtl;
        if (e.grace > 0) e.grace = 0; // (the following grace ends the moment they turn on her)
      } else if (e.ttl > 1.2) e.ttl = 1.2; // past that beat the ones that missed fly on and fade
    }
    st.tn = tn;
    // the train weighs on the wake: it drags her back (up to 16 m/s) and the wind builds slower behind a long one
    const air = c.air, drag = Math.min(tn * T.drag, T.dragMax), sp = p.speed > 1 ? p.speed : 1;
    air.on = true; air.drift = 0; air.x = -p.vel.x / sp * drag; air.y = 0; air.z = -p.vel.z / sp * drag; air.build = 1 / (1 + tn / T.buildK);
    // ink pools: leaves slow and gather in them; the traveller inside loses the wind
    let np = 0;
    for (let k = 0; k < c.duel.nb; k++) {
      const q = c.bodies[k]; if (!q.on || q.kind !== 'ink') continue;
      np++;
      const r2 = q.r * q.r, f = Math.max(0, 1 - T.poolDrag * dt);
      for (let i = 0; i < En.length; i++) { const e = En[i]; if (e.w || e.tr) continue; const dx = e.p.x - q.x, dy = e.p.y - q.y, dz = e.p.z - q.z; if (dx * dx + dy * dy + dz * dz < r2) { e.vel.x *= f; e.vel.y *= f; e.vel.z *= f; e.gid = 0; } }
      const dx = P.x - q.x, dy = P.y - q.y, dz = P.z - q.z;
      if (dx * dx + dy * dy + dz * dz < (q.r + 1) * (q.r + 1)) p.wind = Math.max(0, p.wind - T.poolWind * dt);
    }
    st.pools = np;
    // [duels] 7a the poem: the ring stands at the next unwritten seal until a train of ≥ need writes the line
    const D = c.duel, b = c.boss;
    st.ready = tn >= st.need ? 1 : 0;
    if (D.state === 'play' && st.seal < 3) {
      const f = sealHp(b.max, st.seal); D.floor = f;
      if (b.hp <= f + 1e-6) { if (!st.wait) { st.wait = 1; st.waitT = 0; E(s, 'seal'); } st.waitT += dt; } else st.wait = 0;
      if (st.wait && !st.hs && st.waitT >= 4 && tn < st.need) { st.hs = 1; tell(s, TX('duel.tiye.hint.seal'), 5); }
      if (st.ready && !st.rs) { st.rs = 1; tell(s, TX('duel.tiye.hint.ready'), 4); }
    }
  },
  broke(c, b, how) { // a pool burst by a skim: the leaves gathered in it fall in behind her
    if (b.kind !== 'ink' || how !== 'skim') return;
    const En = c.s.enemy, r2 = (b.r + 2) * (b.r + 2);
    for (let i = 0; i < En.length; i++) { const e = En[i]; if (e.kind !== 'redleaf' || e.tr) continue; const dx = e.p.x - b.x, dy = e.p.y - b.y, dz = e.p.z - b.z; if (dx * dx + dy * dy + dz * dz < r2) { e.tr = 1; e.swept = true; e.gid = 0; e.ph = c.st.seq++; } }
  },
  loop(c, L) { // a round loop hands back the train that rides it (taken inside it, or on or near the ring): ≥ need leaves write the next line; the rest are 风花, 4 each (≤ 200)
    const st = c.st, s = c.s, En = s.enemy, F = s.friendly, D = c.duel, b = c.boss;
    let m = 0;
    for (let i = 0; i < En.length; i++) { const e = En[i]; if (e.tr && !e.dead && e.kind === 'redleaf' && onRing(e, L)) m++; }
    const n = m + (L.train || 0); // [duels] 7a only train leaves count (a loop through her loose leaves writes nothing)
    let use = 0;
    if (D.state === 'play' && st.seal < 3 && n >= st.need) { // [duels] 7a a line is written: early, the ring drops to its seal
      use = st.need; const k = st.seal, to = k < 2 ? sealHp(b.max, k) : 0;
      if (b.hp > to) { D.dmg.line = (D.dmg.line || 0) + (b.hp - to); b.hp = to; }
      st.lines |= 1 << k; st.seal = k + 1; st.wait = 0; st.waitT = 0; st.hs = 0; D.floor = st.seal < 3 ? sealHp(b.max, st.seal) : 0;
      D.hush = s.beat.t + (s.beat.meter || 4) * s.beat.len; b.hit = 0.2;
      E(s, LINE[k]); tell(s, TX(VERSE[st.mv % 3][k]), 5);
    }
    if (m) {
      const left = Math.max(0, n - use), dmg = Math.min(Math.min(left, m) * T.per, T.perCap), np = dmg > 0 ? Math.min(m, T.petals) : 0; let k = 0;
      for (let i = 0; i < En.length; i++) {
        const e = En[i]; if (!e.tr || e.dead || e.kind !== 'redleaf' || !onRing(e, L)) continue;
        if (k < np) { F.push({ p: { x: e.p.x, y: e.p.y, z: e.p.z }, vel: { x: e.vel.x * 0.1, y: 7, z: e.vel.z * 0.1 }, ttl: 4, damage: dmg / np, kind: 'petal', age: 0 }); k++; }
        c.cancel(e, 'loop');
      }
    }
    if (n >= 6) { E(s, 'payoff:tiye:' + n); if (!st.said && n >= 20) { st.said = 1; c.say('back'); } }
    st.close = 0;
  },
};

/** A train leaf on a closed ring: within its radius + 8 m of its centre (XZ), within its heights ± 6 m. A round loop
    gathers its own train (it trails along the ring); a long thin teardrop leaves most of a straight train behind. */
const onRing = (e, L) => { const dx = e.p.x - L.cx, dz = e.p.z - L.cz, R = L.r + 8; return dx * dx + dz * dz < R * R && e.p.y > L.y0 - 6 && e.p.y < L.y1 + 6; };
/** She keeps to the gorge: ~28 m off, level with the traveller but never far above the rims (arena.y + 30). */
function move(c, out) {
  const b = c.boss.pos, P = c.p.pos, A = c.s.gate.arena, dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const radial = clamp((d - 28) * 0.87, -11, 14), orbit = 4 + Math.sin(c.t * 0.55) * 3, calm = c.p.windOn ? 0.4 : 1;
  out.x = (ux * radial - uz * orbit) * calm; out.z = (uz * radial + ux * orbit) * calm;
  out.y = clamp((Math.min(P.y + 4, A.y + 30) - b.y) * 1.1, -8, 8);
}

const drift = { flutter: 1.3 };
const everyOther = (a, b) => (c, x) => (((c.k / (c.chart.meter || 4)) | 0) & 1 ? a(c, x) : b(c, x)); // by bar parity
const quiet = (n) => everyOther(V.calm('redleaf', { n, twice: n > 1 }), V.curtain('redleaf', { cols: 6, rows: 3, spacing: 3.2, opt: drift })); // quiet bars: a slow drift of leaves to gather

WB.duel.define('tiye', {
  name: '枫火谷题叶人 · 题叶人',
  gate: 'maplegate',
  piece: 'tiye', time: 0.7, bpm: 88, dur: 196,
  rule,
  lines: {
    greet: '题叶人：这些叶子上都写了字。你若肯带它们走一程，就飞快一点。',
    bow: '题叶人：这一叶写完了。你读到了吗？',
    win: '题叶人：一谷的叶子都送出去了。谢谢你，顺水的人。',
    back: '题叶人：都还回来了……字一个也没有少。',
  },
  songs: [
    {
      // 一叶: the train alone. Red leaves in cones and strings; ride through them and they follow, slow down and they close
      // in; a loop gives them all back. A rare ink drop on the strong lows. Lesson: speed gathers, the loop returns.
      name: '一叶「随水去」', color: '#ef5a3c', hp: 15,
      hint: '撞开的红叶会跟着你。画一个环，整串都还给她。',
      rule: { catchR: 7, close: 13, need: 6 }, move,
      voice: {
        low: V.strong(0.75, V.aimed('ink', { n: 1 })),
        mid: V.cone('redleaf', { n: 16, spread: 0.5, gapN: 8, gapW: 2, opt: drift }),
        high: V.string('redleaf', { n: 2, swing: 0.12 }),
        sustain: V.curtain('redleaf', { cols: 7, rows: 4, spacing: 2.8, opt: drift }),
        peak: V.peak(V.both(V.cone('redleaf', { n: 22, spread: 0.6, gapN: 11, gapW: 2, opt: drift }), V.aimed('ink', { n: 2, spread: 0.2 })), { beats: 8, every: 2 }),
        calm: quiet(1),
      },
    },
    {
      // 二叶: ink. Telegraphed lines of ink drops (the ordinary pressure) that spread into pools past their beat; leaves gather
      // in the pools and the traveller is slowed inside one. Lesson: keep out of the ink, or burst a pool at full speed.
      name: '二叶「墨未干」', color: '#6a4f7a', hp: 16,
      hint: '墨团里飞不快。绕开它，或者乘风一口气冲散。',
      rule: { catchR: 9, close: 15, need: 22 }, move,
      voice: {
        low: V.strong(0.6, V.line('ink', { n: 17, size: 3 })),
        mid: V.fan('redleaf', { n: 9, spread: 0.8, rows: [-0.1, 0.1], opt: drift }),
        high: V.string('redleaf', { n: 3, swing: 0.09 }),
        sustain: V.curtain('redleaf', { cols: 8, rows: 4, spacing: 2.6, opt: drift }),
        peak: V.peak(V.both(V.line('ink', { n: 17, size: 3 }), V.cone('redleaf', { n: 24, spread: 0.6, gapN: 8, gapW: 2, opt: drift })), { beats: 8, every: 4 }),
        calm: quiet(2),
      },
    },
    {
      // 三叶: the whole gorge. Every red leaf near the wake falls in behind her (not only the ones she ploughs): the train
      // grows twice as fast and closes in faster when she slows; ink comes in rings. The peak of the piece, and its payoff —
      // a loop that hands back a gorge of leaves.
      name: '三叶「一谷红」', color: '#ff8a3c', hp: 17,
      hint: '整谷的叶子都追着你。别停，攒满一串，绕一大圈还给她。',
      rule: { catchR: 10, close: 18, need: 48 }, move,
      voice: {
        low: V.strong(0.55, V.ring('ink', { n: 30, lifts: [-0.2, 0.25], gapN: 8, gapW: 2, nMin: 10 })),
        mid: V.cone('redleaf', { n: 20, spread: 0.55, gapN: 10, gapW: 2, opt: drift }),
        high: V.string('redleaf', { n: 4, swing: 0.07 }),
        sustain: V.curtain('redleaf', { cols: 9, rows: 4, spacing: 2.6, opt: drift }),
        peak: V.peak(V.both(V.ring('ink', { n: 36, lifts: [-0.25, 0.05, 0.35], gapN: 8, gapW: 1, nMin: 12 }), V.fan('redleaf', { n: 12, spread: 0.9, rows: [-0.14, 0.14] })), { beats: 8, every: 4 }),
        calm: quiet(3),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
