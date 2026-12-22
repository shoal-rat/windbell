/* Keeper 青女 — the goddess who brings frost and snow (《淮南子·天文训》「青女乃出，以降霜雪」). She stands on the frozen
   crater lake of 霜晶原 and scatters frost. Light: snow · heavy: ice. Her bent rule (DESIGN §5.6): ICE DOES NOT PASS —
   an ice bullet that has flown its course stops and stays in the air as a crystal (a body: cover from everything behind it,
   an obstacle to fly round — a bump costs the wind, not hp). The arena fills and the traveller shapes it: a bell wave
   clears crystals, a skim through a cluster scatters it (payoff:qingnu:<n>, n crystals in one move). Snow ploughed aside
   while riding leaves FROST on her (c.st.frost 0…8): with frost the wind builds slowly (air.build) and a
   cut through her lands light ([play 8] 1 − 0.08·frost); a clean stretch of flight or a strike on the beat shakes it off. The crater is the arena: the open water steams (an updraft over the lake,
   where crystals melt fast), the ice shelf is the floor. Nothing here reads her own piece's bars: any chart is a duel.
   [duels] 7a event `crystal` when a crystal sets; its body index is s.duel.st.last (several in one step: one event each). */
(function (root) {
'use strict';
const WB = root.WB;
const V = WB.perform.voices, emit = WB.sim._.emit;
/** Parts in turn by the beat's index (V.turn keeps its count across duels: a replay would not be the same duel). */
const alt = (...parts) => (c, x) => parts[c.k % parts.length](c, x);

// a crystal is a body of kind 'ice' (tag 7): the stage draws it in the ice colour (WB.duelStage colours by kind name)

const Q = {
  stopAfter: 0.25,  // s after its appointment an ice bullet stops: just past the traveller (debris round the air she flies)
  stopBefore: [0.55, 0.55, 0.6], every: [2, 3, 3], // … but one ice in `every` stops this long BEFORE it: between her and you
  near: 5, far: 17, // it stops only between 5 and 17 m from the traveller (ice thrown at her; the rest flies on) · [duels] 7a 14 → 17: a fast rider's ice set too seldom (practice-90 flight: 1 crystal)
  r: 1.5, hp: 5,    // crystal radius (body; bump = traveller radius 1 m more) · shots it stops before it breaks
  scatter: 9,       // a skim through a crystal scatters every crystal within this many metres of it
  frostMax: 8, frostK: 0.35, buildMin: -0.8, clean: 2, thaw: 1.5,  // frost: +1 per snow ploughed · build 1 − 0.19·frost (≥ −0.5: heavy frost drains the wind) · 1.2 s without snow → thaws 2.5/s
  steamR: 40, steamTop: 372, steamUp: 7, melt: 3,   // the open water: an updraft of 7 m/s, crystals over it melt 3× faster
  blunt: 0.08,      // [play 8] frost on her sleeves blunts the cut-through: a skim deals 1 − 0.08·frost (8 frost: ×0.36). Full wind out of a 循音 is no way round the frost
  payGap: 0.45,     // crystals breaking within this many seconds of each other are one move
};
const PAY = []; for (let i = 0; i <= 64; i++) PAY.push('payoff:qingnu:' + i);

function crystal(c, x, y, z, life) {
  return c.body({ x, y, z, r: Q.r, kind: 'ice', life, cover: true, bump: true, harm: false, wave: 2, skim: 2, bomb: 2, shot: 2, hp: Q.hp, tag: 7 });
}

const rule = {
  start(c) {
    c.st = { frost: 0, clean: 0, n: 0, cap: 12, life: 16, every: 2, before: 0.55, pay: 0, payT: 0, said: 0, made: 0, broke: 0, last: -1 }; // [duels] 7a last: body index of the crystal set most recently (event `crystal`)
    const A = c.s.gate.arena, a = c.air;
    a.on = true; a.build = 1;
    c.gust(0, A.x, 300, A.z, 70, 0, Q.steamUp, 0); // the steam over the open water (full inside 35 m, fading to 70 m)
  },
  song(c, i) { const st = c.st; st.cap = [12, 18, 26][i] || 26; st.life = [16, 14, 12][i] || 12; st.every = Q.every[i] || 3; st.before = Q.stopBefore[i] || 0.6; },
  step(c, dt) {
    const st = c.st, s = c.s, P = c.p.pos, A = s.gate.arena, bt = s.beat.t, E = s.enemy;
    // frost: every snow ploughed aside in the last step (grace still exactly the plough's) settles on her sleeves
    let got = 0; const cx = Math.sin(s.p.yaw), cz = Math.cos(s.p.yaw);
    for (let i = 0; i < E.length; i++) {
      const e = E[i]; if (e.dead) continue;
      if (e.kind === 'snow') { if (e.swept && e.grace === WB.duel.DUEL.ploughGrace) got++; continue; }
      if (e.kind !== 'ice' || e.guard || st.n >= st.cap || e.at <= 0) continue;
      const early = Math.round(e.ph / 2.399) % st.every === 0;   // (e.ph = spawn sequence × 2.399: a fixed, deterministic share)
      if (bt < e.at + (early ? -st.before : Q.stopAfter)) continue;
      const dx = e.p.x - P.x, dy = e.p.y - P.y, dz = e.p.z - P.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < Q.near * Q.near || d2 > Q.far * Q.far) continue;               // never on top of her, never far off
      const bx = dx + cx * 12.5, bz = dz + cz * 12.5, by = dy - 4.3;            // nor where the chase camera hangs (12.5 m back, 4.3 up)
      if (bx * bx + by * by + bz * bz < 30) continue;
      if (Math.hypot(e.p.x - A.x, e.p.z - A.z) > A.r || e.p.y < A.y - 30) continue; // only inside the crater's air
      const b = crystal(c, e.p.x, e.p.y, e.p.z, st.life);
      if (!b) break;
      c.cancel(e, 'rule'); st.n++; st.made++; st.last = b.i; emit(s, 'crystal'); // [duels] 7a the sim says when a crystal sets (fxduel / audio read st.last = its body index)
    }
    if (got) { st.frost = Math.min(Q.frostMax, st.frost + got); st.clean = 0; if (st.frost >= Q.frostMax && !(st.said & 1)) { st.said |= 1; c.say('frost'); } }
    else if ((st.clean += dt) > Q.clean) st.frost = Math.max(0, st.frost - Q.thaw * dt);
    c.air.build = Math.max(Q.buildMin, 1 - Q.frostK * st.frost);
    // crystals over the steaming water melt fast
    for (let k = 0; k < c.duel.nb; k++) { const b = c.bodies[k]; if (b.on && b.tag === 7 && b.y < Q.steamTop && Math.hypot(b.x - A.x, b.z - A.z) < Q.steamR) b.life -= (Q.melt - 1) * dt; }
    // payoff: crystals broken by one move (a bell wave's shell, a skim through a cluster, 摇铃) → one event
    if (st.pay && (st.payT += dt) > Q.payGap) { emit(s, PAY[Math.min(64, st.pay)]); if (!(st.said & 2)) { st.said |= 2; c.say('clear'); } st.pay = 0; }
  },
  skimBody(c, b) { // a skim through one crystal scatters its whole cluster
    if (b.tag !== 7) return;
    for (let k = 0; k < c.duel.nb; k++) { const q = c.bodies[k]; if (q !== b && q.on && q.tag === 7 && Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < Q.scatter) c.unbody(q, 'skim'); }
  },
  broke(c, b, how, ringOnly) {
    if (ringOnly || b.tag !== 7) return;
    const st = c.st; st.n = Math.max(0, st.n - 1);
    if (how === 'skim' || how === 'wave' || how === 'bomb') { st.pay++; st.payT = 0; st.broke++; }
  },
  hurt(c, dmg, src) { return src === 'skim' ? dmg * (1 - Q.blunt * Math.min(Q.frostMax, c.st.frost)) : dmg; }, // [play 8] a frosted sleeve cuts light
  pulse(c, kind, r, auto) { if (auto) return; c.st.frost = 0; c.st.clean = 0; }, // a strike on the beat shakes the frost off · [play 8] hers, not 和鸣's own downbeat pulse
};

const fl = { flutter: 1.3 }, fl2 = { flutter: 1.7 };
WB.duel.define('qingnu', {
  name: '司霜神女 · 青女',
  gate: 'frostgate',
  piece: 'qingnu', time: 0.04, bpm: 96, dur: 199,
  rule,
  lines: {
    greet: '青女：霜要落在夜里最静的时候。陪我把这一季的霜撒完。',
    bow: '青女：这一阵霜，散了。',
    win: '青女：霜落尽了。湖面上留着你的影子，明年秋天我还认得。',
    frost: '青女：袖子沉了吧？雪沾多了，风来得慢，撞过来也轻。',
    clear: '青女：冰也会碎的。你倒比我先知道。',
  },
  songs: [
    {
      // 初降: ice aimed at you stops behind you; a few crystals, much air. Lesson: the ice stays — hide behind it, fly round it.
      name: '初降「霜信」', color: '#bfe6ff', hp: 21,
      hint: '停在半空的冰能挡雪：躲到冰晶背后去。',
      voice: {
        low: V.strong(0.55, V.aimed('ice', { n: 3, spread: 0.32 })),
        mid: V.cone('snow', { n: 16, spread: 0.42, gapN: 8, gapW: 2, opt: fl }),
        high: V.string('snow', { n: 3, swing: 0.09, opt: fl }),
        sustain: V.curtain('snow', { cols: 6, rows: 3, spacing: 2.8, opt: fl }),
        peak: V.peak(V.both(V.ring('ice', { n: 14, lifts: [0.08], gapN: 7, gapW: 2 }), V.cone('snow', { n: 14, spread: 0.5, gapN: 7, gapW: 2, opt: fl })), { beats: 8, every: 4 }),
        calm: V.calm('snow', { n: 2 }),
      },
    },
    {
      // 中降: snow in fans and walls (the ordinary pressure) — ploughing it at wind speed piles frost on her: strike on the beat.
      name: '中降「沾衣」', color: '#e6f3ff', hp: 22,
      hint: '袖子沾了霜，风就起得慢。踩着拍子拍一下，把霜抖掉。',
      voice: {
        low: V.strong(0.55, V.line('ice', { n: 13, size: 3 }), V.aimed('ice', { n: 2, spread: 0.25 })),
        mid: alt(V.fan('snow', { n: 12, spread: 0.8, rows: [-0.1, 0.1], opt: fl }), V.cone('snow', { n: 18, spread: 0.55, gapN: 9, gapW: 2, opt: fl2 })),
        high: V.string('snow', { n: 3, swing: 0.09, opt: fl }),
        sustain: V.curtain('snow', { cols: 8, rows: 4, spacing: 2.6, opt: fl }),
        peak: V.peak(V.both(V.line('ice', { n: 13, size: 3 }), V.fan('snow', { n: 14, spread: 0.9, rows: [-0.14, 0.14], opt: fl })), { beats: 8, every: 4 }),
        calm: V.calm('snow', { n: 2 }),
      },
    },
    {
      // 霜降: rings of ice, and every third ice now stops BEFORE it reaches you — a wall of crystals grows between you and her;
      // it shields you from her snow and from nothing she cannot see round. Open it: a bell wave, or a skim through the thick of it.
      name: '霜降「千晶」', color: '#9fd8ff', hp: 23,
      hint: '冰结成墙了。掠过风铃震碎它，或者乘风穿过去。',
      voice: {
        low: V.strong(0.5, V.ring('ice', { n: 30, lifts: [-0.15, 0.2], gapN: 6, gapW: 2, nMin: 10 })),
        mid: alt(V.cone('snow', { n: 18, spread: 0.6, gapN: 9, gapW: 2, opt: fl }), V.fan('snow', { n: 12, spread: 0.85, rows: [-0.12, 0.12], opt: fl2 })),
        high: V.string('snow', { n: 3, swing: 0.08, opt: fl }),
        sustain: V.curtain('snow', { cols: 8, rows: 4, spacing: 2.6, opt: fl }),
        peak: V.peak(V.both(V.ring('ice', { n: 36, lifts: [-0.2, 0.05, 0.3], gapN: 6, gapW: 2, nMin: 12 }), V.cone('snow', { n: 18, spread: 0.6, gapN: 9, gapW: 2, opt: fl })), { beats: 8, every: 4 }),
        calm: V.calm('snow', { n: 3 }),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
