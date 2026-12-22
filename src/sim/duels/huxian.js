/* Keeper 狐仙 — the tea-house keeper of 浮灯集, the only one in the lantern town who shows her face (志怪小说里的狐仙).
   Light: foxfire · heavy: fox lantern. The bent rule (DESIGN §5.6): there are three of her over the roofs, and only one is
   true. The likenesses throw foxfire too — but theirs is illusion (e.fake): it does not hit, a bell wave, a 风环 closed
   round it, a 拍 or 摇铃 makes it vanish (payoff: the arena suddenly half empty). The tell, fair and learnable: only the
   true one throws real fire and her lanterns — watch who throws solid fire. Your lock holds a place, not a person: 凝
   locks the figure in front of you; shots, homing petals and skims that reach a likeness do nothing but make it laugh and
   dart away. From the second song the three vanish in a flicker of foxfire and stand again in each other's places (on the
   bar, every 8 bars, then 4): read the throws again. Diving down between the roofs of the town (≈ 55 m below) breaks
   her line of fire: the houses stop everything. Nothing reads her own piece's bar numbers.
   [play 8] The teeth — 「添灯油」: what lands on a likeness FEEDS her (EYE.fed of the blow comes back to her as hp: her lamps burn
   higher); the true one, held in the eye (the lock on her) for one bar, is FOUND: every false fire in the sky goes out, her
   likenesses throw nothing more, and she is open (×EYE.open) — until she flickers, or until nobody has looked at her for EYE.lose
   bars. A skim that lands on her or a 风环 that binds her finds her at once. She never stands in the middle at the start: the one
   you look at first is false, and says so.
   State for the picture / sound: s.duel.st {fig Int8[3] (slot → −1 her / body index), ts (her slot), aim (slot locked),
   cx cy cz (the centre of the three), real Float32[3] (s since each slot threw real fire), swapT, pay,
   eye (0…1: how far the look on the true one has gone), found (1 while she is known and open), fed (hp fed back this movement),
   fedT (s.clock of the last feeding), fedJ (the slot that was fed)}.
   Events: `huxian.swap` · `huxian.laugh` (a likeness was struck: it laughs, she is fed) · `huxian.found` ·
   `payoff:huxian:<n>` (phantoms gone in one move). */
(function (root) {
'use strict';
const WB = root.WB;
const { clamp } = WB.math;
const V = WB.perform.voices, emit = WB.sim._.emit;

WB.bullets.add('foxfire', { w: WB.bullets.LIGHT, r: 0.5, ttl: 7, color: '#ffb36b', shape: 'foxfire' });
WB.bullets.add('foxlantern', { w: WB.bullets.HEAVY, r: 0.64, ttl: 7.2, color: '#ff7a4d', shape: 'lantern' });

const H = {
  gap: 13,          // m between the three figures (a row across the traveller's view)
  keep: 30,         // the row keeps this far from the traveller
  glide: 26,        // m/s the figures glide to their places (a likeness that laughs darts faster)
  laughCool: 0.8,   // s, one laugh at a time
  payGap: 0.35,     // a run of vanishing phantoms ends after 0.35 s
};
// [play 8] fed: the share of a blow on a likeness that comes back to her as hp · skim: what a skim through a likeness is worth to her ·
// bars: of looking that find her · lose: bars without a look until she is lost again · open: what a hit on the found one is worth
const EYE = { fed: 0.35, skim: 40, bars: 1, lose: 4, open: 1.25 };
const TURNS = [2, 2, 1, 2, 1, 1, 2, 1]; // how far her slot moves at each flicker (2 → 1 → 0 → 1 → 0 → 1 …): all three places, never the same twice in a row
const PAY = []; for (let i = 0; i <= 200; i++) PAY.push('payoff:huxian:' + i);
const F = { x: 0, y: 0, z: 0 };

/** Slot j's place: a row across the traveller's view of the centre (j = 0, 1, 2), the middle one a little higher. */
function slotPos(st, P, j, out) {
  let dx = st.cx - P.x, dz = st.cz - P.z; const h = Math.hypot(dx, dz) || 1; dx /= h; dz /= h;
  const o = (j - 1) * H.gap;
  out.x = st.cx + dz * o; out.z = st.cz - dx * o; out.y = st.cy + (j === 1 ? 2.5 : -1);
  return out;
}
/** The figure in slot j: x,y,z. */
function figAt(c, j) { const f = c.st.fig[j]; return f < 0 ? c.boss.pos : c.bodies[f]; }

/** Swap places: the three flicker out and stand again in a new order (her slot moves by k = 1 or 2). */
function swap(c, k) {
  const st = c.st, a = st.fig[0], b = st.fig[1], d = st.fig[2];
  if (k === 1) { st.fig[0] = d; st.fig[1] = a; st.fig[2] = b; } else { st.fig[0] = b; st.fig[1] = d; st.fig[2] = a; }
  for (let j = 0; j < 3; j++) { if (st.fig[j] < 0) st.ts = j; st.real[j] = 99; }
  st.found = 0; st.eye = 0; if (!(st.said & 4)) { st.said |= 4; c.say('swap'); } // [play 8] a flicker: nobody knows her any more
  const P = c.p.pos;
  for (let j = 0; j < 3; j++) { slotPos(st, P, j, F); const f = st.fig[j]; if (f < 0) { c.boss.pos.x = F.x; c.boss.pos.y = F.y; c.boss.pos.z = F.z; } else { const q = c.bodies[f]; q.ocx = q.x = F.x; q.ocy = q.y = F.y; q.ocz = q.z = F.z; } }
  st.swapT = 0; emit(c.s, 'huxian.swap');
}
function laugh(c, q) {
  const st = c.st; if (st.laughT > 0) return;
  st.laughT = H.laughCool; emit(c.s, 'huxian.laugh');
  if (!(st.said & 1) && c.duel.state === 'play') { st.said |= 1; c.say('laugh'); } // [play 8] (not over her greeting)
  // the likeness darts into the other likeness's place (the true one stays where she is)
  let a = -1, b = -1; for (let j = 0; j < 3; j++) if (st.fig[j] >= 0) { if (a < 0) a = j; else b = j; }
  const t = st.fig[a]; st.fig[a] = st.fig[b]; st.fig[b] = t; st.real[a] = st.real[b] = 99;
}

/** [play 8] A blow of `dmg` landed on a likeness: her lamps are fed. */
function feed(c, q, dmg) {
  const st = c.st, b = c.boss, D = c.duel; if (D.state !== 'play') return;
  const x = Math.min(b.max - b.hp, dmg * EYE.fed); st.fedT = c.s.clock; for (let j = 0; j < 3; j++) if (st.fig[j] === q.i) st.fedJ = j;
  if (x > 0) { b.hp += x; st.fed += x; D.dmg.fed = (D.dmg.fed || 0) - x; }
}
/** [play 8] The true one is known: the false fires go out, she stands open. */
function find(c) {
  const st = c.st, E = c.s.enemy; st.eye = 1; if (st.found || c.duel.state !== 'play') return;
  st.found = 1; emit(c.s, 'huxian.found');
  for (let i = 0; i < E.length; i++) if (E[i].fake && !E[i].dead) c.cancel(E[i], 'fake');
  if (!(st.said & 8)) { st.said |= 8; c.say('found'); }
}
/** [play] A straight lantern at most every `sec` s of song time (else `b`): the teeth follow the clock, not how loud a chart opens. */
function every(sec, a, b) { const last = new WeakMap(); return (c, x) => { const t = last.get(c); if (t === undefined || c.at - t >= sec || c.at < t) { const n = a(c, x); if (n) last.set(c, c.at); return n; } return b ? b(c, x) : 0; }; }

const rule = {
  every: 0, fakes: 2,
  start(c) {
    const b = c.boss.pos;
    c.st = { fig: new Int8Array([0, 0, -1]), ts: 2, aim: 1, eye: 0, found: 0, fed: 0, fedT: -1e9, fedJ: -1, // [play 8] (she stands on the right: the one in the middle is false)
       cx: b.x, cy: b.y, cz: b.z, ang: 0, real: new Float32Array([99, 99, 99]), swapT: 0, laughT: 0,
      thr: 0, cur: c.s.popSeq, pay: 0, payT: 0, said: 0, bar: -1, rot: 0 };
    const st = c.st;
    for (const j of [0, 1]) { const q = c.body({ oc: -3, ocx: b.x, ocy: b.y, ocz: b.z, x: b.x, y: b.y, z: b.z, r: 1.2, kind: 'ember', clone: true, draw: true, cover: false, bump: false, wave: 0, skim: 1, bomb: 0, shot: 0 }); st.fig[j] = q ? q.i : 0; }
  },
  song(c, i) { const st = c.st; st.bar = -1; st.found = 0; st.eye = 0; st.fed = 0; }, // [play 8] (the line `swap` now comes with the first flicker: here the hint covered it)
  step(c, dt) {
    const st = c.st, s = c.s, p = c.p, P = p.pos, b = c.boss, R = c.duel.R, A = s.gate.arena;
    st.laughT = Math.max(0, st.laughT - dt); st.swapT += dt;
    for (let j = 0; j < 3; j++) st.real[j] += dt;
    // the centre of the three keeps its distance and drifts round the traveller (still while she is bound or bowing)
    if (b.bound <= 0 && c.duel.state !== 'afterglow') {
      const dx = P.x - st.cx, dz = P.z - st.cz, d = Math.hypot(dx, dz) || 1, radial = clamp((d - H.keep) * 0.8, -10, 13), orb = 4 + Math.sin(c.duel.age * 0.5) * 3;
      st.cx += (dx / d * radial - dz / d * orb) * dt; st.cz += (dz / d * radial + dx / d * orb) * dt;
      st.cy += clamp((P.y + 5 - st.cy) * 1.1, -8, 8) * dt;
      const r = Math.hypot(st.cx - A.x, st.cz - A.z); if (r > A.r - 15) { st.cx = A.x + (st.cx - A.x) * (A.r - 15) / r; st.cz = A.z + (st.cz - A.z) * (A.r - 15) / r; }
      st.cy = clamp(st.cy, A.y + 6, A.y + 66);
    }
    // the likenesses glide to their places (her own motion is song.move)
    for (let j = 0; j < 3; j++) {
      const f = st.fig[j]; if (f < 0) continue; const q = c.bodies[f]; if (!q.on) continue;
      slotPos(st, P, j, F); const ex = F.x - q.ocx, ey = F.y - q.ocy, ez = F.z - q.ocz, e = Math.hypot(ex, ey, ez), k = Math.min(1, H.glide * 1.4 * dt / (e || 1));
      q.ocx += ex * k; q.ocy += ey * k; q.ocz += ez * k;
    }
    // the shuffle: on a bar line every `every` bars (songs 2–3)
    const B = s.beat;
    if (R.every && c.duel.state === 'play' && B.bar !== st.bar) { st.bar = B.bar; if (B.bar > 0 && B.bar % R.every === 0 && st.swapT > 2) swap(c, TURNS[st.rot++ % TURNS.length]); } // [play 8] every slot in its turn (it used to be two of the three)
    // your lock holds a place: while not locked, the figure nearest your view is the one you aim at
    if (!p.lock) {
      const cp = Math.cos(p.pitch), fx = Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = Math.cos(p.yaw) * cp;
      let best = st.aim, bd = -2;
      for (let j = 0; j < 3; j++) { const q = figAt(c, j), x = q.x - P.x, y = q.y - P.y, z = q.z - P.z, l = Math.hypot(x, y, z) || 1, d = (x * fx + y * fy + z * fz) / l + (j === st.aim ? 0.01 : 0); if (d > bd) { bd = d; best = j; } }
      st.aim = best;
    }
    c.aimAt(st.fig[st.aim] < 0 ? -1 : st.fig[st.aim]);
    { // [play 8] the look: a bar of it on the true one finds her; without it she is forgotten in EYE.lose bars
      const bar = (B.meter || 4) * (B.len || 0.5), on = p.lock && st.aim === st.ts && c.duel.state === 'play';
      st.eye = clamp(st.eye + (on ? dt / (bar * EYE.bars) : -dt / (bar * EYE.lose)), 0, 1);
      if (st.eye >= 1 && !st.found) find(c); else if (st.eye <= 0) st.found = 0;
    }
    // fresh throws: one in `fakes` is hers (real); the others are a likeness's foxfire — illusion, thrown from where it stands
    const E = s.enemy; let fresh = false;
    for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.age === 0 && !e.dead && !e.guard) { fresh = true; break; } }
    if (fresh) {
      const n = st.thr++, real = n % R.fakes === 0, j = real ? st.ts : (st.ts + 1 + ((n / R.fakes | 0) & 1)) % 3, q = figAt(c, j);
      let anyLight = false;
      if (!real && st.found) { // [play 8] her likenesses are found out: their throws come to nothing
        for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.age === 0 && !e.dead && !e.guard && e.w === 0) { e.dead = true; anyLight = true; } }
      } else if (!real) {
        // turn the throw round the likeness so it is aimed at the traveller from there (rings stay rings, fans stay fans)
        const a0 = Math.atan2(P.x - b.pos.x, P.z - b.pos.z), a1 = Math.atan2(P.x - q.x, P.z - q.z), da = a1 - a0, cs = Math.cos(da), sn = Math.sin(da);
        for (let i = 0; i < E.length; i++) {
          const e = E[i]; if (e.age !== 0 || e.dead || e.guard || e.w !== 0) continue; // lanterns are always real (and always hers)
          const rx = e.p.x - b.pos.x, rz = e.p.z - b.pos.z;
          e.p.x = q.x + rx * cs + rz * sn; e.p.y = e.p.y - b.pos.y + q.y; e.p.z = q.z - rx * sn + rz * cs;
          const vx = e.vel.x; e.vel.x = vx * cs + e.vel.z * sn; e.vel.z = -vx * sn + e.vel.z * cs;
          e.fake = true; e.gid = 0; anyLight = true;
        }
      }
      if (real || !anyLight) st.real[st.ts] = 0; // the tell: real fire leaves her hands
    }
    // payoff: phantoms that vanished in one move (a bell wave, a loop, a 拍, 摇铃)
    const pops = s.pops, N = pops.length, seq = s.popSeq; let got = 0;
    if (st.cur > seq) st.cur = 0;
    for (let k = Math.max(st.cur, seq - N); k < seq; k++) if (pops[k & (N - 1)].how === 'fake') got++;
    st.cur = seq;
    if (got) { st.pay += got; st.payT = 0; } else if (st.pay && (st.payT += dt) > H.payGap) { if (st.pay >= 3) { emit(s, PAY[Math.min(200, st.pay)]); if (!(st.said & 2)) { st.said |= 2; c.say('bare'); } } st.pay = 0; }
  },
  clone(c, q, o) { feed(c, q, o && o.damage ? o.damage : 1); laugh(c, q); }, // [play 8] feed
  skimBody(c, q) { if (q.clone) { feed(c, q, EYE.skim); laugh(c, q); } },
  hurt(c, dmg, src) { return c.st.found && src !== 'bomb' && src !== 'skim' && src !== 'bind' ? dmg * EYE.open : dmg; }, // [play 8] what is aimed at her; a skim is its own proof
  skim(c) { find(c); },
  loop(c, loop) { if (loop.bound) find(c); },
};
/** Her own motion: to her place in the row (after a flicker she already stands there). */
function move(c, out) {
  const st = c.st; slotPos(st, c.p.pos, st.ts, F);
  const b = c.boss.pos, ex = F.x - b.x, ey = F.y - b.y, ez = F.z - b.z, e = Math.hypot(ex, ey, ez) || 1, sp = Math.min(H.glide, e * 4);
  out.x = ex / e * sp; out.y = ey / e * sp; out.z = ez / e * sp;
}

const flick = { flutter: 1.3 };
const alt = (a, b) => (c, x) => (c.k & 1 ? b(c, x) : a(c, x)); // parts by the beat's parity (V.turn keeps a counter across duels)
const altBar = (a, b) => (c, x) => ((c.k >> 2) & 1 ? b(c, x) : a(c, x)); // a on every other bar
WB.duel.define('huxian', {
  name: '浮灯茶楼 · 狐仙',
  gate: 'lanternsgate',
  piece: 'huxian', time: 0.86, bpm: 116, dur: 186,
  rule,
  lines: {
    greet: '狐仙：客人来晚了，茶都凉了。我们三个，你先敬哪一位？',
    bow: '狐仙：呵，认得出来么。这一杯我先干了。',
    win: '狐仙：茶钱免了。下回来，记得走正门。',
    laugh: '狐仙（另一个）：嘻——打错人啦，多谢你替她添灯油。', // [play 8]
    swap: '狐仙：灯一晃，人就换了位置。看清楚是谁手里的火是真的。',
    bare: '狐仙：哎呀，满天的火，一半都散了。',
    found: '狐仙：别这么盯着人看……假灯都叫你看灭了。', // [play 8]
  },
  songs: [
    {
      // 一盏: three of her in a row; the likenesses throw foxfire that is only illusion. Lesson: find the one whose fire
      // is solid (she alone throws lanterns), aim at her; or ring a bell / close a loop and watch half the sky go out.
      name: '一盏「灯下三影」', color: '#ffb36b', hp: 21,
      hint: '扔灯笼的那个才是真的。按住凝神盯住她，假的全灭。', // [play 8]
      rule: { every: 12, fakes: 2 }, move,
      voice: {
        low: V.strong(0.6, every(6, V.aimed('foxlantern', { n: 1 }), V.aimed('foxlantern', { n: 2, spread: 0.36, fixed: true }))), // [play] one straight at her at most every 6 s, else a pair either side
        mid: V.cone('foxfire', { n: 16, spread: 0.42, gapN: 8, gapW: 2, opt: flick }),
        high: V.string('foxfire', { n: 2, swing: 0.1, opt: flick }),
        sustain: V.curtain('foxfire', { cols: 7, rows: 4, spacing: 2.8, opt: flick }),
        peak: V.peak(V.both(V.cone('foxfire', { n: 20, spread: 0.38, gapN: 10, gapW: 2, opt: flick }), V.aimed('foxlantern', { n: 3, spread: 0.3 })), { beats: 8, every: 2 }),
        calm: V.calm('foxfire', { n: 2 }),
      },
    },
    {
      // 三更换盏: rings of lanterns (real, hers) and a flicker every 8 bars — the three stand in each other's places and
      // the lock you held is on a stranger. Lesson: read the throws again after every flicker; a bell wave clears the lie.
      name: '换盏「灯影换人」', color: '#ff7a4d', hp: 22,
      hint: '灯一晃，三个人换了位置。重新认出她，凝神盯住。', // [play 8]
      rule: { every: 8, fakes: 2 }, move,
      voice: {
        low: V.strong(0.55, every(6, V.aimed('foxlantern', { n: 1 }), V.ring('foxlantern', { n: 30, lifts: [0.06], gapN: 10, gapW: 2 }))), // [play] a straight lantern at most every 6 s among the rings
        mid: alt(V.cone('foxfire', { n: 16, spread: 0.45, gapN: 8, gapW: 2, opt: flick }), V.fan('foxfire', { n: 9, spread: 0.7, rows: [-0.1, 0.12], opt: flick })),
        high: V.string('foxfire', { n: 2, swing: 0.09 }),
        sustain: V.curtain('foxfire', { cols: 8, rows: 4, spacing: 2.6, opt: flick }),
        peak: V.peak(V.both(V.ring('foxlantern', { n: 36, lifts: [-0.12, 0.18], gapN: 9, gapW: 2 }), V.cone('foxfire', { n: 18, spread: 0.4, gapN: 9, gapW: 2, opt: flick })), { beats: 8, every: 4 }),
        calm: V.calm('foxfire', { n: 2 }),
      },
    },
    {
      // 百灯夜: two throws in three are illusion and the three flicker every 4 bars; the sky is full and two thirds of it
      // lies. The payoff of the duel: a bell wave or a loop and the arena is suddenly a third as full.
      name: '散席「百灯夜宴」', color: '#ffd0a0', hp: 21.5, columns: true,
      hint: '满天狐火，多半是假的。找扔灯笼的那个，凝神盯住她。', // [play 8]
      rule: { every: 4, fakes: 3 }, move,
      voice: {
        low: V.strong(0.5, V.ring('foxlantern', { n: 36, lifts: [-0.2, 0.15], gapN: 9, gapW: 2 })),
        mid: alt(V.fan('foxfire', { n: 12, spread: 0.8, rows: [-0.12, 0.13], opt: flick }), V.cone('foxfire', { n: 20, spread: 0.5, gapN: 10, gapW: 2, opt: flick })),
        high: V.string('foxfire', { n: 4, swing: 0.07 }),
        sustain: V.curtain('foxfire', { cols: 9, rows: 4, spacing: 2.6, opt: flick }),
        peak: V.peak(V.both(V.sphere('foxfire', { n: 40 }), V.ring('foxlantern', { n: 40, lifts: [-0.2, 0.05, 0.3], gapN: 8, gapW: 2 })), { beats: 8, every: 4 }),
        calm: V.calm('foxfire', { n: 3 }),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
