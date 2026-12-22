/* Keeper 风伯 — the old man of the wind, who lets the gusts out of his sack among the columns of 千柱林 (风神传说).
   Light: sand, wind-leaf · heavy: hail. The bent rule (DESIGN §5.6): the arena has gusts that turn on the bar — with the
   gust the traveller is fast and the wind builds at once, against it she crawls and it hardly builds; light bullets go
   with it; in the lull before each turn (and in the lee of the columns) the wind cannot be ridden at all. The columns are
   cover from hail (terrain stops heavy bullets) and their lee is a calm. Every number reads the beat clock (bars, beats) —
   never his own piece's bar numbers: any chart.
   [play 8] The teeth — 「占上风」, hold the upper wind: what flies WITH the wind lands, what flies AGAINST it is blown back.
   On his windward side (the gust blows from her to him) her notes land with the gust behind them (×UP.hi); from his lee they
   are blown back (×UP.lo, the event `glance`). The gust turns 135° on the bar, so the side must be won again and again — and
   the way to win it is to ride: carried with the gust through him she stands in his lee, and when the wind turns that lee is
   the new windward side (45° off). A rider's way is open: the sand before her is turned round by the gust and flies with her.
   In the third movement the wind has no side, it goes round him: there it is her own flight that must go with it.
   State for the picture / sound: s.duel.st {gx, gz (where the gust blows, unit), G (m/s now), lull (1 in the lull),
   nx, nz (the next gust, known through the lull), whirl (song 3: ±1 the way it turns round him), cyc,
   up (−1…1: how much the wind is with her now: 1 = she holds the upper wind, −1 = she stands in his lee; 0 in the lull),
   hold (1 while she holds it), turnT (song time the gust turns next), open (bullets her ride has turned round, running count)}.
   Events: `gust:<cyc>` (a turn) · `gust.lull` · `gust.up` (she has taken the upper wind; once per gust) ·
   `payoff:fengbo:<speed>` (a skim ridden with the gust, m/s) · `glance` (a note blown back). */
(function (root) {
'use strict';
const WB = root.WB;
const { clamp } = WB.math;
const V = WB.perform.voices, W = WB.world, E = WB.sim._.emit;

WB.bullets.add('sand', { w: WB.bullets.LIGHT, r: 0.45, ttl: 7, color: '#ead39c', shape: 'sand' });
WB.bullets.add('windleaf', { w: WB.bullets.LIGHT, r: 0.6, ttl: 7, color: '#c6dc8c', shape: 'leaf' });
WB.bullets.add('hail', { w: WB.bullets.HEAVY, r: 0.6, ttl: 7, color: '#dcefff', shape: 'hail' });

const TURN = 2.356;          // each gust blows 135° round from the last: learnable, never the same twice in a row
const SHARE = 0.5;           // light bullets drift with half the gust
const SLOW = 0.45;           // a traveller not riding the wind feels this share of it (focus is 8 m/s: the gust nudges, never carries)
const LEE = 9, LEE_R = 8;    // the calm behind a column: centre r + 9 m downwind, radius 8 m
// [play 8] the upper wind: what a hit is worth by `up` (from: ≤ this it is worth lo, to: ≥ this it is worth hi); `w0 w1`: in the
// whirl, her speed along the wind (m/s) where it starts to count and where it is hers (drifting with it is not riding it)
const UP = { hi: 1.2, lo: 0.3, from: -0.5, to: 0.35, w0: 6, w1: 14, whirlLo: 0.6, skim: 0.5, skimRide: 0.55 };
const WAY = { ahead: 11, side: 2.6, along: 17, out: 9, ride: 0.5, speed: 15 }; // the sand before a rider: turned round to fly with her
const alt = (a, b) => (c, x) => (c.k & 1 ? b(c, x) : a(c, x)); // parts by the beat's parity (deterministic, no closure counter)

// columns that stand in the hall at the arena's height (cached per gate)
const colCache = Object.create(null);
function columnsOf(gate) {
  if (colCache[gate.id]) return colCache[gate.id];
  const A = gate.arena, xs = [], zs = [], rs = [];
  for (const f of W.formations) {
    if (f.kind !== 'pillar' && f.kind !== 'spire') continue;
    const P = f.path; if (!P || P.length < 2) continue;
    if (Math.hypot(P[0].x - A.x, P[0].z - A.z) > A.r + 20 || P[P.length - 1].y < A.y) continue;
    let r = P[P.length - 1].r;
    for (let i = 0; i + 1 < P.length; i++) if (P[i].y <= A.y && P[i + 1].y >= A.y) { const t = (A.y - P[i].y) / (P[i + 1].y - P[i].y || 1); r = P[i].r + (P[i + 1].r - P[i].r) * t; break; }
    xs.push(P[0].x); zs.push(P[0].z); rs.push(r);
  }
  return (colCache[gate.id] = { n: xs.length, x: Float32Array.from(xs), z: Float32Array.from(zs), r: Float32Array.from(rs) });
}

/** The rule: gust on the bar (spec.rule); song.rule sets {G (m/s), sec (≈ seconds a gust lasts, rounded to whole bars), whirl}. */
const rule = {
  G: 9, sec: 7, whirl: 0,
  start(c) {
    c.st = { gx: 1, gz: 0, G: 0, lull: 1, nx: 1, nz: 0, whirl: 0, cyc: -1, a: 0.6, cols: columnsOf(c.s.gate), lee: new Int8Array(3), ride: 0, said: 0,
      up: 0, hold: 0, turnT: 0, open: 0, x: 0, told: 0, bars: 2, bar0: 0, taken: 0 }; // [play 8]
    c.air.on = true;
  },
  /** [play 8] A gust lasts R.sec ≈ whole bars of this movement, counted from its first bar and FIXED for the movement: asked again
      every step, 4.5 bars (his third song at 144 BPM) rounded to 4 and to 5 in turn and the wind turned 100 times, not 9. Never less
      than two bars: one bar at 90 BPM is a beat of lull, a beat of rise and 1.3 s of wind — nothing to ride. */
  song(c, i) {
    const st = c.st, ch = c.duel.chart, G = ch.songs[i], C = WB.chart, B = c.s.beat; st.cyc = -1; st.said = 0; st.up = 0; st.hold = 0;
    const k0 = C.at(ch, G.t0 + 1e-3, {}).i, k1 = C.at(ch, G.t1 - 1e-3, {}).i, bar = (G.t1 - G.t0) / Math.max(1, k1 - k0 + 1) * (ch.meter || 4);
    st.bars = Math.max(2, Math.round((c.duel.R.sec || 6) / bar)); st.bar0 = Math.max(0, B.bar);
  },
  step(c, dt) {
    const st = c.st, R = c.duel.R, s = c.s, B = s.beat, A = s.gate.arena, p = c.p, b = c.boss.pos, air = c.air;
    const meter = B.meter || 4, bars = st.bars; // a gust lasts ~R.sec, in whole bars of this music
    const bar = Math.max(0, B.bar - st.bar0), cyc = Math.floor(bar / bars), u = (bar - cyc * bars) * meter + B.inBar + B.ph; // beats into this gust
    if (cyc !== st.cyc) { // the turn: a new gust 135° round (song 3: the whirl round him flips)
      st.cyc = cyc; st.a += TURN; st.whirl = R.whirl ? (cyc & 1 ? -1 : 1) : 0;
      st.gx = Math.cos(st.a); st.gz = Math.sin(st.a); st.nx = Math.cos(st.a + TURN); st.nz = Math.sin(st.a + TURN);
      E(c.s, 'gust:' + (cyc & 7)); st.taken = 0;
    }
    st.turnT = B.t + (bars * meter - u) * (B.len || 0.5); // [play 8]
    const lull = u < 1 ? 1 : 0, ramp = lull ? 0 : Math.min(1, u - 1); // one beat of lull, one beat to rise, then full
    if (lull && !st.lull) E(c.s, 'gust.lull');
    st.lull = lull; st.G = R.G * ramp;
    const k = p.windOn ? 1 : SLOW;
    air.drift = SHARE / k;
    if (R.whirl) { // song 3: the wind turns round him — six gusts in a ring, tangential (a loop ridden with it is a loop round him)
      air.x = air.y = air.z = 0;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.0472, cx = Math.cos(a), cz = Math.sin(a), g = st.G * k * st.whirl;
        c.gust(i, b.x + cx * 32, b.y, b.z + cz * 32, 30, -cz * g, 0, cx * g);
      }
    } else { air.x = st.gx * st.G * k; air.z = st.gz * st.G * k; air.y = 0; }
    // the lull: no wind anywhere in the hall; otherwise the lee of the three columns nearest the traveller
    c.calm(0, A.x, A.z, lull && !R.whirl ? A.r + 90 : 0); // (the whirl only falls still and turns: a loop ridden through the flip survives)
    const C = st.cols, P = p.pos; let n = 0;
    for (let i = 0; i < C.n && n < 3; i++) {
      const dx = C.x[i] - P.x, dz = C.z[i] - P.z;
      if (dx * dx + dz * dz > 70 * 70) continue;
      let wx = st.gx, wz = st.gz;
      if (R.whirl) { const ex = C.x[i] - b.x, ez = C.z[i] - b.z, el = Math.hypot(ex, ez) || 1; wx = -ez / el * st.whirl; wz = ex / el * st.whirl; }
      c.calm(1 + n, C.x[i] + wx * (C.r[i] + LEE), C.z[i] + wz * (C.r[i] + LEE), st.G > 1 ? LEE_R : 0); n++;
    }
    for (; n < 3; n++) c.calm(1 + n, 0, 0, 0);
    // with the gust the wind builds at once; against it, hardly
    const sp = p.speed > 1 ? p.speed : 1, ax = c.airAt(P.x, P.y, P.z, st.o || (st.o = { x: 0, y: 0, z: 0 })), al = Math.hypot(ax.x, ax.z);
    const dot = al > 0.5 ? (p.vel.x * ax.x + p.vel.z * ax.z) / (sp * al) : 0;
    air.build = st.G > 1 ? clamp(1 + 1.4 * dot, 0.35, 2.4) : 1;
    st.ride = dot;
    { // [play 8] how much the wind is with her: her side of him — in the whirl, her own flight along it
      const dx = b.x - P.x, dz = b.z - P.z, h = Math.hypot(dx, dz) || 1, blow = st.G > 1;
      if (R.whirl) { const w = al > 0.5 ? (p.vel.x * ax.x + p.vel.z * ax.z) / al : 0; st.x = clamp((w - UP.w0) / (UP.w1 - UP.w0), 0, 1); st.up = blow ? clamp(w / 24, -1, 1) : 0; }
      else { st.up = blow ? (dx * st.gx + dz * st.gz) / h : 0; st.x = clamp((st.up - UP.from) / (UP.to - UP.from), 0, 1); }
      const h0 = st.hold; st.hold = blow && st.x >= (h0 ? 0.7 : 1) ? 1 : 0;
      if (st.hold && !h0 && !st.taken) { st.taken = 1; E(s, 'gust.up'); }
      if (blow && dot >= WAY.ride && p.speed >= WAY.speed) part(c, st, ax.x / al, ax.z / al);
    }
    if (p.windOn && dot < -0.35) p.wind = Math.max(0, p.wind - dt * 0.55 * -dot * st.G / 12); // a headwind tears the wind gear away
    // he leans into his own gust: carried with it, slower against it (default distance-keeping + a share of the wind)
  },
  // a loop round him binds him only when it is ridden with the whirl (against it the wind tears the loop open)
  // a loop closed against the whirl: the wind tears it — its 风花 carry a quarter
  loop(c, loop) {
    if (!c.st.whirl || c.st.ride >= 0.2 || !loop.count) return;
    const F = c.s.friendly; for (let i = F.length - 1; i >= 0 && F[i].kind === 'petal' && F[i].age === 0; i--) F[i].damage *= 0.25;
  },
  // and a skim carries the gust's weight: ×1.3 ridden with it, a quarter against it
  hurt(c, dmg, src) {
    const st = c.st;
    if (src === 'bind' && st.whirl && st.ride < 0.2) return 0;
    if (src === 'skim' && st.G > 1) return dmg * clamp(UP.skim + UP.skimRide * st.ride, 0.25, 1.1);
    if (st.G > 1 && src !== 'bind' && src !== 'bomb' && src !== 'skim') { // [play 8] with the wind it lands, against it it is blown back
      const lo = st.whirl ? UP.whirlLo : UP.lo, f = lo + (UP.hi - lo) * st.x;
      if (src === 'shot' && st.x === 0 && !(st.told & 1)) { st.told |= 1; c.say('back'); }
      return dmg * f;
    }
    return dmg;
  },
  skim(c, dmg) {
    const st = c.st; if (st.G < 1 || st.ride < 0.5) return;
    const p = c.p, b = c.boss, rs = Math.round(Math.hypot(p.vel.x - b.vel.x, p.vel.y - b.vel.y, p.vel.z - b.vel.z));
    E(c.s, 'payoff:fengbo:' + rs);
    if (!st.said) { st.said = 1; c.say('ride'); }
  },
};

/** [play 8] The sand before a rider: a light bullet in her way (≤ WAY.ahead m ahead, ≤ WAY.side m off her line) is turned round by the
    gust she rides: it leaves its volley and flies with her, aside. */
function part(c, st, gx, gz) {
  const s = c.s, p = c.p, P = p.pos, V3 = p.vel, sp = p.speed, fx = V3.x / sp, fy = V3.y / sp, fz = V3.z / sp, E3 = s.enemy;
  for (let i = 0; i < E3.length; i++) {
    const e = E3[i]; if (e.w !== 0 || e.dead || e.guard || e.grace > 0) continue;
    const x = e.p.x - P.x, y = e.p.y - P.y, z = e.p.z - P.z, a = x * fx + y * fy + z * fz;
    if (a < 0.5 || a > WAY.ahead) continue;
    let ox = x - fx * a, oy = y - fy * a, oz = z - fz * a; const d = Math.sqrt(ox * ox + oy * oy + oz * oz);
    if (d > WAY.side || e.vel.x * gx + e.vel.z * gz > WAY.along * 0.8) continue; // beside her way, or already going with it
    if (d > 0.05) { ox /= d; oy /= d; oz /= d; } else { const k = i & 1 ? 1 : -1; ox = -gz * k; oy = 0; oz = gx * k; }
    e.vel.x = gx * WAY.along + ox * WAY.out; e.vel.y = oy * WAY.out; e.vel.z = gz * WAY.along + oz * WAY.out;
    e.gid = 0; e.acc = 0; st.open++;
  }
}
/** He drifts with his gust (default distance-keeping, plus 0.35 of the wind where he stands). */
function move(c, out) {
  const b = c.boss.pos, P = c.p.pos, dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const st = c.st, radial = clamp((d - 30) * 0.87, -11, 15), orbit = 4 + Math.sin(c.t * 0.6) * 3, calm = c.p.windOn ? 0.4 : 1;
  out.x = (ux * radial - uz * orbit) * calm; out.z = (uz * radial + ux * orbit) * calm;
  out.y = clamp((P.y + 5 + Math.sin(c.t * 0.8) * 4 - b.y) * 1.1, -8, 8);
  if (st && !st.whirl) { out.x += st.gx * st.G * 0.35; out.z += st.gz * st.G * 0.35; }
}
/** Song 3: he stands in the eye of his whirl — a slow drift back toward the hall's middle, level with the traveller. */
function eye(c, out) {
  const b = c.boss.pos, A = c.s.gate.arena, P = c.p.pos;
  out.x = clamp((A.x - b.x) * 0.15, -3, 3) + Math.sin(c.t * 0.3) * 1.5; out.z = clamp((A.z - b.z) * 0.15, -3, 3) + Math.cos(c.t * 0.3) * 1.5;
  out.y = clamp((P.y + 2 - b.y) * 0.8, -6, 6);
}

const drift = { flutter: 0.8 };
const everyOther = (a, b) => (c, x) => (((c.k / (c.chart.meter || 4)) | 0) & 1 ? a(c, x) : b(c, x)); // by bar parity
const quiet = (kind, n) => everyOther(V.calm(kind, { n }), V.curtain('sand', { cols: 6, rows: 3, spacing: 3.2, opt: drift })); // quiet bars: a veil of sand that shows the gust

WB.duel.define('fengbo', {
  name: '千柱林放风人 · 风伯',
  gate: 'pillarsgate',
  piece: 'fengbo', time: 0.42, bpm: 126, dur: 181,
  rule,
  lines: {
    greet: '风伯：哈！来得正好，袋口刚松开。站稳了——站不稳也不要紧，跟着风走。',
    bow: '风伯：好小子，这一口风叫你骑走了。',
    win: '风伯：袋子空了！三口风都叫你骑过一遍。走吧，往后顺风。',
    ride: '风伯：对喽，顺着吹，一步当三步！',
    back: '风伯：逆风还想打着我？全给你吹回去！先占住上风口。', // [play 8] the first note of hers he blows back
  },
  songs: [
    {
      // 一袋: the gust alone. One wind across the hall, turning every four bars; a lull of one beat before each turn.
      // Light sand and leaves blow with it; one slow hailstone on the strong lows. Lesson: wait for the turn, ride it.
      name: '一袋「过堂风」', color: '#e8d6a2', hp: 17.5,
      hint: '站在上风打：顺风才打得中，逆风全被吹回来。', // [play 8]
      rule: { G: 12, sec: 7.5 }, move,
      voice: {
        low: V.strong(0.75, V.aimed('hail', { n: 1 })),
        mid: alt(V.cone('sand', { n: 16, spread: 0.5, gapN: 8, gapW: 2, opt: drift }), V.fan('windleaf', { n: 8, spread: 0.8, rows: [-0.1, 0.1] })),
        high: V.string('sand', { n: 2, swing: 0.12 }), // a pair either side of where you are: stand still and it passes
        sustain: V.curtain('sand', { cols: 7, rows: 4, spacing: 2.8, opt: drift }),
        peak: V.peak(V.both(V.cone('sand', { n: 20, spread: 0.6, gapN: 10, gapW: 2, opt: drift }), V.aimed('hail', { n: 2, spread: 0.2 })), { beats: 8, every: 2 }),
        calm: V.calm('windleaf', { n: 2 }),
      },
    },
    {
      // 二袋: the gust turns every two bars and is stronger; hail comes in telegraphed lines (the ordinary pressure) —
      // a column between you and him takes the whole line. Lesson: hide from the hail behind a column, then leave its lee
      // (a calm) on the next gust and skim him downwind.
      name: '二袋「穿林雹」', color: '#bfe3ff', hp: 18.5,
      hint: '风一换向，就从他身边穿过去，又是上风。冰雹来了，躲到石柱后面。', // [play 8]
      rule: { G: 14, sec: 3.8 }, move,
      voice: {
        low: V.strong(0.6, V.line('hail', { n: 21, size: 3 })),
        mid: V.ring('sand', { n: 18, lifts: [0.1], gapN: 18, gapW: 3, tele: false, opt: drift }),
        high: V.string('windleaf', { n: 3, swing: 0.08 }),
        sustain: V.curtain('sand', { cols: 8, rows: 4, spacing: 2.6, opt: drift }),
        peak: V.peak(V.both(V.line('hail', { n: 21, size: 3 }), V.ring('sand', { n: 24, lifts: [-0.1, 0.22], gapN: 8, gapW: 2, tele: false, opt: drift })), { beats: 8, every: 4 }),
        calm: quiet('sand', 2),
      },
    },
    {
      // 三袋: the wind turns round him — a whirl that flips its way every two bars. Ridden with the whirl, a circle round him
      // builds the wind at once and closes a 风环 that binds him; against it the traveller crawls. Sand spirals out of the
      // whirl; hail rings on the strong lows. The peak of the piece.
      name: '三袋「旋地风」', color: '#ffd88a', hp: 18,
      hint: '风绕着他转。跟着风转就打得中，顺风绕一圈能圈住他。', // [play 8]
      rule: { G: 15, sec: 7.5, whirl: 1 }, move: eye,
      voice: {
        low: V.strong(0.55, V.ring('hail', { n: 40, lifts: [-0.3, 0.3], gapN: 8, gapW: 2, nMin: 12 })),
        mid: V.fan('sand', { n: 10, spread: 0.8, rows: [-0.12, 0.12], opt: drift }),
        high: V.string('sand', { n: 4, swing: 0.07 }),
        sustain: V.curtain('windleaf', { cols: 9, rows: 4, spacing: 2.6 }),
        peak: V.peak(V.both(V.ring('hail', { n: 48, lifts: [-0.3, 0.05, 0.4], gapN: 8, gapW: 1, nMin: 12 }), V.cone('sand', { n: 20, spread: 0.7, gapN: 10, gapW: 2, opt: drift })), { beats: 8, every: 4 }),
        calm: quiet('windleaf', 3),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
