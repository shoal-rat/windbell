/* Keeper 山鬼 — the mountain spirit of 《九歌·山鬼》: clad in fig-vine, riding a red leopard, half gone into the fog of
   北垭's saddle between two sentences. Light: ivy (薜荔叶) · heavy: pine cones. The bent rule (DESIGN §5.6): fog — what is
   further than `range` from the traveller is not seen (e.vis, docs/api/duel.md §rules 3), and she herself is only hurt
   while she is seen ("你看不见我的时候，我看得见你"). The traveller makes her own visibility: a strike on the beat is her
   hand-bell and blows the fog back for a breath, a closed 风环 clears a room for seconds, a bell wave clears its whole
   reach, and the wake tears a lane while she rides the wind. She comes and goes: a few seconds out in the fog, a few
   seconds close; her leopard runs ahead and waits where she will come in. Fair fog: a heavy cone launched out of sight
   is heard (`fog.heavy`), and nothing heavy reaches the traveller with less than 0.6 s inside the clear air.
   Every number reads the beat clock — never her own piece's bar numbers: any chart.
   State for the picture / sound: s.duel.st {seen (0/1: she is in sight), near (0/1: she is coming in), lb (the leopard's
   body index), hx, hz (direction of the last heavy heard, unit)}. Events: `fog.heavy` · `fog.open:<how>` (miao zhun loop
   wave) · `payoff:shangui:<n>` (a clearing that showed n hidden things). */
(function (root) {
'use strict';
const WB = root.WB;
const { clamp } = WB.math;
const V = WB.perform.voices, ST = WB.duelStage, E = WB.sim._.emit;

WB.bullets.add('ivy', { w: WB.bullets.LIGHT, r: 0.55, ttl: 7.4, color: '#6fae5f', shape: 'leaf' });
WB.bullets.add('pinecone', { w: WB.bullets.HEAVY, r: 0.66, ttl: 7, color: '#b07a45', shape: 'cone' });

const SEEN = 0.5;
const HOLE = { miao: 70, zhun: 52, miaoT: 1.6, zhunT: 0.9, loopR: 30, loopMin: 52, loopT: 7, wakeR: 10, wakeT: 2.5, wakeEvery: 0.2 };

/** How many unseen bullets lie within r of (x,y,z) — what a clearing is about to show. */
function hidden(c, x, y, z, r) {
  const En = c.s.enemy, r2 = r * r; let n = 0;
  for (let i = 0; i < En.length; i++) { const e = En[i]; if (e.vis >= SEEN || e.dead) continue; const dx = e.p.x - x, dy = e.p.y - y, dz = e.p.z - z; if (dx * dx + dy * dy + dz * dz < r2) n++; }
  return n;
}
function clear(c, how, x, y, z, r, sec) {
  const n = hidden(c, x, y, z, r);
  c.openSight(x, y, z, r, sec);
  E(c.s, 'fog.open:' + how);
  if (n >= 3 && how !== 'zhun') E(c.s, 'payoff:shangui:' + n);
  if (!c.st.said && how === 'loop') { c.st.said = 1; c.say('clear'); }
}

const rule = {
  range: 40, far: 5, near: 3,
  start(c) {
    c.st = { seen: 0, near: 0, lb: -1, hx: 0, hz: 0, wk: 0, heard: 0, said: 0, o: { x: 0, y: 0, z: 0, t: 0 }, tx: 0, tz: 0, rain: new Float64Array(8), rainN: new Int8Array(8), rainK: new Int32Array(8) };
    const lp = c.body({ oc: -2, x: c.boss.pos.x, y: c.boss.pos.y - 2, z: c.boss.pos.z, r: 1.3, kind: 'leopard', cover: false, bump: false, wave: 0, skim: 0, bomb: 0 });
    c.st.lb = lp ? lp.i : -1;
  },
  song(c) { c.st.rain.fill(0); const R = c.duel.R; c.sight.on = true; c.sight.range = R.range; c.sight.soft = 10; },
  step(c, dt) {
    const st = c.st, R = c.duel.R, s = c.s, B = s.beat, P = c.p.pos, b = c.boss.pos, sight = c.sight;
    sight.on = true; sight.range = R.range; st.heard = 0;
    // she comes and goes: `far` seconds out in the fog, `near` seconds close (in whole bars of this music)
    const bl = (B.meter || 4) * (B.len || 0.5), nf = Math.max(1, Math.round(R.far / bl)), nn = Math.max(1, Math.round(R.near / bl));
    const u = Math.max(0, B.bar) % (nf + nn), near = u >= nf ? 1 : 0;
    if (near !== st.near) {
      st.near = near;
      if (!near) { // she leaves: the leopard runs to where she will come in next — across from where she was
        const dx = b.x - P.x, dz = b.z - P.z, d = Math.hypot(dx, dz) || 1;
        st.tx = P.x - dz / d * 24; st.tz = P.z + dx / d * 24;
      }
    }
    const L = st.lb >= 0 ? c.bodies[st.lb] : null;
    if (L && L.on) { // the leopard: with her while she is close; otherwise it runs ahead (14 m/s) and waits, eyes on the traveller
      const tx = near ? b.x : st.tx, ty = near ? b.y - 2 : P.y, tz = near ? b.z : st.tz;
      const dx = tx - L.x, dy = ty - L.y, dz = tz - L.z, d = Math.hypot(dx, dy, dz), sp = Math.min(near ? 40 : 14, d * 3);
      L.vx = d > 0.1 ? dx / d * sp : 0; L.vy = d > 0.1 ? dy / d * sp : 0; L.vz = d > 0.1 ? dz / d * sp : 0;
    }
    st.seen = ST.visAt(sight, P.x, P.y, P.z, b.x, b.y, b.z) >= SEEN ? 1 : 0;
    rainStep(c);
    // the wake tears a lane in the fog while she rides the wind
    if (c.p.windOn && (st.wk -= dt) <= 0 && c.wakePoint(6, st.o)) { st.wk = HOLE.wakeEvery; c.openSight(st.o.x, st.o.y, st.o.z, HOLE.wakeR, HOLE.wakeT); }
  },
  spawn(c, e) { // a heavy cone thrown from out of sight is heard
    if (e.w !== 1 || c.st.heard) return;
    const P = c.p.pos;
    if (ST.visAt(c.sight, P.x, P.y, P.z, e.p.x, e.p.y, e.p.z) >= SEEN) return;
    c.st.heard = 1; const dx = e.p.x - P.x, dz = e.p.z - P.z, d = Math.hypot(dx, dz) || 1; c.st.hx = dx / d; c.st.hz = dz / d;
    E(c.s, 'fog.heavy');
  },
  pulse(c, kind, r, auto) { if (auto) return; const P = c.p.pos; clear(c, kind, P.x, P.y, P.z, kind === 'miao' ? HOLE.miao : HOLE.zhun, kind === 'miao' ? HOLE.miaoT : HOLE.zhunT); },
  loop(c, L) { clear(c, 'loop', L.cx, L.cy, L.cz, Math.max(HOLE.loopMin, L.r + HOLE.loopR), HOLE.loopT); },
  wave(c, R) { clear(c, 'wave', R.x, R.y, R.z, R.max, 4); },
  // only what she can be seen in reaches her: shots, echoes and 风花 fired into the fog are lost (a bind or 摇铃 always lands)
  hurt(c, dmg, src) { return c.st.seen || src === 'bind' || src === 'bomb' ? dmg : 0; },
};

/** Keeps `near` ? 22 m : 16 m past the fog's edge from the traveller, drifting round her, a little above. */
function move(c, out) {
  const b = c.boss.pos, P = c.p.pos, dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const st = c.st, R = c.duel.R, want = st && st.near ? 22 : (R ? R.range : 40) + 16, radial = clamp((d - want) * 0.9, -14, 16), orbit = 5 + Math.sin(c.t * 0.5) * 3;
  const calm = c.p.windOn ? 0.5 : 1;
  out.x = (ux * radial - uz * orbit) * calm; out.z = (uz * radial + ux * orbit) * calm;
  out.y = clamp((P.y + 5 + Math.sin(c.t * 0.7) * 3 - b.y) * 1.1, -8, 8);
}

/** 雷填填: cones fall out of the fog over the traveller — planned like any wave (they land on the beat), released by the
    rule 2 s before (34 m up, 17 m/s²), never straight down on her (2.5–7 m off). */
const FALL = 2.0, rainOpt = { grav: 17 };
function rain(n) {
  return (c) => {
    if (c.dry) return c.foresee('pinecone', 'rain', c.at, 0, FALL) ? n : 0; // [play 8] the scout
    const st = c.s.duel && c.s.duel.st; if (!st || !st.rain || c.s.duel.state !== 'play') return 0;
    for (let i = 0; i < 8; i++) if (!(st.rain[i] > 0)) { st.rain[i] = c.at; st.rainN[i] = n; st.rainK[i] = c.k; return n; }
    return 0;
  };
}
function rainStep(c) {
  const st = c.st, t = c.s.beat.t, P = c.p.pos;
  for (let q = 0; q < 8; q++) {
    if (!(st.rain[q] > 0) || t < st.rain[q] - FALL) continue;
    const n = st.rainN[q], k = st.rainK[q]; st.rain[q] = 0;
    for (let i = 0; i < n; i++) {
      const a = k * 2.4 + i * 6.283 / n, r = 2.5 + ((k * 7 + i * 3) % 5) * 1.1;
      c.fire('pinecone', { x: P.x + Math.cos(a) * r, y: P.y + 34, z: P.z + Math.sin(a) * r }, DOWN, 0.5, rainOpt);
    }
  }
}
const DOWN = { x: 0, y: -1, z: 0 };
const drift = { flutter: 1.1 };
const everyOther = (a, b) => (c, x) => (((c.k / (c.chart.meter || 4)) | 0) & 1 ? a(c, x) : b(c, x)); // by bar parity
const rainOn = (min, part, other) => (c, ev) => (ev && ev.s >= min && (c.k & 1) ? part(c, ev) : other(c, ev));

WB.duel.define('shangui', {
  name: '雾垭山中人 · 山鬼',
  gate: 'ridgegate',
  piece: 'shangui', time: 0.2, bpm: 80, dur: 192,
  rule,
  lines: {
    greet: '山鬼：雾起了。你看不见我也不要紧——我一直看得见你。',
    bow: '山鬼：被你看清了。这一折，就算你的。',
    win: '山鬼：雾散了，垭口的风会记得你。豹子也记得。',
    clear: '山鬼：哦，你会自己开一间屋子了。',
  },
  songs: [
    {
      // 一折: the fog alone, kind. Ivy in cones and strings, a slow cone now and then; she drifts out past the fog's edge and
      // comes back. Lesson: in the fog your shots are lost — strike on the beat to blow it back, or close in while she is near.
      name: '一折「披薜荔」', color: '#8fcf7a', hp: 15,
      hint: '雾里看不见就打不着。踩着拍子拍一下，雾就退开。',
      again: '乘风吹开雾，看见她才打得着。', // [play]
      rule: { range: 46, far: 5, near: 3.5 }, move,
      voice: {
        low: V.strong(0.75, V.aimed('pinecone', { n: 1 })),
        mid: V.cone('ivy', { n: 16, spread: 0.5, gapN: 8, gapW: 2, opt: drift }),
        high: V.strong(0.8, V.string('ivy', { n: 3, swing: 0.1 }), V.string('ivy', { n: 2, swing: 0.12 })), // only a strong note aims straight at you
        sustain: V.curtain('ivy', { cols: 7, rows: 4, spacing: 2.8, opt: drift }),
        peak: V.peak(V.both(V.cone('ivy', { n: 20, spread: 0.6, gapN: 10, gapW: 2, opt: drift }), V.aimed('pinecone', { n: 2, spread: 0.2 })), { beats: 8, every: 2 }),
        calm: everyOther(V.calm('ivy', { n: 1, twice: false }), V.curtain('ivy', { cols: 6, rows: 3, spacing: 3.2, opt: drift })), // a leaf straight at you on every other quiet bar: standing still in the fog is not safe
      },
    },
    {
      // 二折: thicker fog and rings of pine cones out of it (telegraphed, heard before they are seen). Lesson: a 风环 clears
      // a room for seconds — fight inside it; or ride the wind and let the wake tear a lane toward her.
      name: '二折「乘赤豹」', color: '#d9714f', hp: 16,
      hint: '松果从雾里来。乘风画一个环，雾里就空出一间屋子。',
      again: '乘风画一个环吹开雾，看见她才打得着。', // [play]
      rule: { range: 40, far: 4.5, near: 3 }, move,
      voice: {
        low: V.strong(0.6, V.ring('pinecone', { n: 22, lifts: [0.08], gapN: 7, gapW: 2, nMin: 8 })),
        mid: V.fan('ivy', { n: 8, spread: 0.8, rows: [-0.1, 0.1], opt: drift }),
        high: V.string('ivy', { n: 3, swing: 0.09 }),
        sustain: V.curtain('ivy', { cols: 8, rows: 4, spacing: 2.6, opt: drift }),
        peak: V.peak(V.both(V.ring('pinecone', { n: 30, lifts: [-0.15, 0.2], gapN: 8, gapW: 2, nMin: 10 }), V.cone('ivy', { n: 18, spread: 0.6, gapN: 9, gapW: 2, opt: drift })), { beats: 8, every: 4 }),
        calm: V.calm('ivy', { n: 2 }),
      },
    },
    {
      // 三折: the storm — the fog closes to 30 m, she comes and goes faster, and on the strong lows cones fall out of the
      // grey over you (never straight down on you). The peak of the piece. Lesson: keep your own light — strikes and loops.
      name: '三折「雷填填」', color: '#9aa7c8', hp: 17,
      hint: '雾压到眼前了。一直拍，一直画环，给自己留一片亮。',
      again: '踩着拍子拍开雾，或者乘风撕开一条路：看见她才打得着。', // [play]
      rule: { range: 30, far: 3.5, near: 2.5 }, move,
      voice: {
        low: rainOn(0.6, rain(4), V.strong(0.6, V.aimed('pinecone', { n: 2, spread: 0.25 }))),
        mid: V.cone('ivy', { n: 18, spread: 0.55, gapN: 9, gapW: 2, opt: drift }),
        high: V.string('ivy', { n: 4, swing: 0.07 }),
        sustain: V.curtain('ivy', { cols: 9, rows: 4, spacing: 2.6, opt: drift }),
        peak: V.peak(V.both(V.ring('pinecone', { n: 36, lifts: [-0.2, 0.05, 0.3], gapN: 8, gapW: 2, nMin: 12 }), V.fan('ivy', { n: 10, spread: 0.9, rows: [-0.12, 0.12] })), { beats: 8, every: 4 }),
        calm: V.calm('ivy', { n: 3 }),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
