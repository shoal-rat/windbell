/* Keeper 后羿 — the archer who shot down nine suns (后羿射日; the vermilion bow 彤弓, the white arrows 素矰). He waits on
   the lip of 望月台 looking at the moon; his duel is flown in the open sky in front of it, with nothing to hide behind but
   the suns. No light bullets: ARROWS and SUNS. Bent rule (DESIGN §5.6):
     · an arrow is the fastest thing in the game (80 m/s) and always announces itself: an aiming line that follows the
       traveller, then holds still (locked) ≥ 0.75 s before the arrow arrives — leave the line. Arrows are hard (no strike,
       no shot stops them); a bell wave or 摇铃 breaks them; a sun takes them.
     · suns circle the arena (3 / 6 / 9 in the three songs): each is a body with a burning corona (a ring of hard embers
       with a gap). Skimming through the gap (or threading the corona from above or below) puts the sun out: he loses a
       share of the song (0.75 · hp / suns) — payoff:houyi:<suns still burning>. Arrows also fly FROM the suns: with every
       sun gone he has fewer bows and less time. Shots only chip him (× 0.35): the duel is won by flying.
   Sunfire (heavy, slow, big, telegraphed) is his other kind: a 妙 strike, a bell wave or six shots break it into shards.
   Pure, deterministic; the arrow queue is preallocated (no allocation per step). Nothing reads his own piece's bars. */
(function (root) {
'use strict';
const WB = root.WB;
const V = WB.perform.voices, CH = WB.chart, emit = WB.sim._.emit;
/** Parts in turn by the beat's index (V.turn keeps its count across duels: a replay would not be the same duel). */
const alt = (...parts) => (c, x) => parts[c.k % parts.length](c, x);
const B = WB.bullets;

B.add('suarrow', { w: B.HEAVY, r: 0.4, ttl: 3, color: '#f6f0dc', shape: 'arrow' });   // 素矰: white-fletched
B.add('sunfire', { w: B.HEAVY, r: 0.95, ttl: 7.5, color: '#ffb347', shape: 'sun' });  // a mote of a sun, slow and big
B.add('corona', { w: B.HEAVY, r: 0.5, ttl: 1e9, color: '#ff7a3a', shape: 'ember' });  // the burning ring round a sun

const H = {
  speed: 80,          // m/s, the fastest thing in the game
  show: 1.5,          // s before arrival the aiming line appears (it follows the traveller) …
  lock: 0.8,          // … s before arrival it holds still: from here she has this long to leave it
  N: 24,              // arrows planned / aiming at once
  sunR: 2.0, coronaR: 8, orbit: 58, heights: [-6, 10, 24],
  suns: [3, 6, 9], gap: [3, 3, 2], spin: [0.4, 0.6, 0.85], drift: [0.05, 0.08, 0.11],
  share: 0.9,         // putting every sun of a song out takes this share of his hp
  chip: 0.35,         // shots only chip him
  shield: 0.85,       // while suns burn, everything but a sun going out reaches him × (1 − 0.85 · burning / lit)
  perBar: [2, 2, 3],  // arrow volleys a bar at most (his peak's volley from the suns aside)
  draw: 0.7,          // [duels] 7a × his speed while a line of his own is locked (he steadies the draw; the line slid 1–4 m off a still traveller and practice-90 let her live 50.7 s)
};
const PAY = []; for (let i = 0; i <= 9; i++) PAY.push('payoff:houyi:' + i);

// ------------------------------------------------------------------ the arrow queue: plan → aim (line follows) → lock → loose
// (per duel, in c.st: q = {at, st, src, off} typed arrays + W, its warning objects — made once in rule.start)
function newWarn() { return { kind: 'line', p: { x: 0, y: 0, z: 0 }, end: { x: 0, y: 0, z: 0 }, r: 1.1, time: 1, max: 1, at: 0, aim: { x: 0, y: 0, z: 1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, arrow: true, locked: false, vis: 1 }; }
const O = { x: 0, y: 0, z: 0 }, DIR = { x: 0, y: 0, z: 1 }, OPT = { hard: true, at: 0 };

function unwarn(s, st, i) { const w = st.W[i], L = s.warnings, j = L.indexOf(w); if (j >= 0) L.splice(j, 1); }
function originOf(c, i, out) {
  const k = c.st.q.src[i], b = k >= 0 ? c.bodies[k] : null;
  const o = b && b.on && b.tag === 9 ? b : c.boss.pos; out.x = o.x; out.y = o.y; out.z = o.z; return out;
}
/** Aim line i from its origin at the traveller (sideways offset off metres); locked: keep the direction. */
function aimLine(c, i, w, locked) {
  originOf(c, i, w.p);
  const P = c.p.pos, R = w.right;
  if (!locked) {
    let fx = P.x - w.p.x, fy = P.y - w.p.y, fz = P.z - w.p.z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const off = c.st.q.off[i]; fx += rx * off / l; fz += rz * off / l; const l2 = Math.hypot(fx, fy, fz) || 1;
    w.aim.x = fx / l2; w.aim.y = fy / l2; w.aim.z = fz / l2; R.x = rx; R.y = 0; R.z = rz;
    w.up.x = w.aim.y * rz; w.up.y = w.aim.z * rx - w.aim.x * rz; w.up.z = -w.aim.y * rx;
  }
  w.end.x = w.p.x + w.aim.x * 140; w.end.y = w.p.y + w.aim.y * 140; w.end.z = w.p.z + w.aim.z * 140;
}
/** Plan an arrow arriving at song time `at`, from source k (−1 him, else a sun body), off m beside the aim. → 1 | 0 */
function plan(c, at, k, off) {
  const s = c.s, D = s.duel, ch = D.chart, j = CH.songAt(ch, at), G = ch.songs[j];
  const from = j === 0 ? G.t0 + 4.6 : G.t0 + ch.meter * (60 / ch.bpm);
  if (c.dry) return at >= from && at < G.t1 - 0.05 ? c.foresee('suarrow', 'line', at, H.speed) : 0; // [play 8] the scout: what his hand will draw
  if (!(at >= from && at < G.t1 - 0.05) || D.broken[j] || at - s.beat.t < H.lock + 0.1) return 0;
  const Q = D.st.q;
  for (let i = 0; i < H.N; i++) if (!Q.st[i]) { Q.st[i] = 1; Q.at[i] = at; Q.src[i] = k; Q.off[i] = off || 0; return 1; }
  return 0;
}
/** Voice part: n arrows from him on this event (spread m apart sideways), at most one volley a beat and `perBar` a bar. */
function arrows(n, spread) {
  return (c) => {
    const st = c.dry ? (c.mem.arrows || (c.mem.arrows = { lastK: -1, bar: -1, inBar: 0 })) : c.s.duel.st; if (!st || st.lastK === c.k) return 0; // [play 8] c.dry: the scout counts for itself
    const bar = Math.floor(c.k / c.chart.meter); if (bar !== st.bar) { st.bar = bar; st.inBar = 0; }
    if (st.inBar >= (H.perBar[c.index] || 2)) return 0;
    st.lastK = c.k; st.inBar++;
    let got = 0; for (let q = 0; q < n; q++) got += plan(c, c.at + q * c.len / 4, -1, (q - (n - 1) / 2) * (spread || 0));
    return got;
  };
}
/** Peak part: one arrow from every sun still burning (a sixteenth apart), and one from him. */
function suns() {
  return (c) => {
    if (c.dry) return plan(c, c.at, -1, 0); // [play 8]
    const D = c.s.duel; if (!D.st) return 0;
    let got = plan(c, c.at, -1, 0), q = 1;
    for (let k = 0; k < D.nb; k++) { const b = D.bodies[k]; if (b.on && b.tag === 9) got += plan(c, c.at + (q++) * c.len / 4, k, 0); }
    return got;
  };
}

function clearQ(c) { const st = c.st, Q = st && st.q; if (!Q) return; for (let i = 0; i < H.N; i++) if (Q.st[i]) { if (Q.st[i] >= 2) unwarn(c.s, st, i); Q.st[i] = 0; } }
function lightSuns(c, i) {
  const st = c.st, A = c.s.gate.arena, n = H.suns[i] || 9;
  for (let k = 0; k < c.duel.nb; k++) { const b = c.bodies[k]; if (b.on && b.tag === 9) WB.duel.killBody(c.s, k, 'quiet'); }
  st.left = 0; st.n = n;
  for (let k = 0; k < n; k++) {
    const b = c.body({ oc: -3, ocx: A.x, ocy: A.y, ocz: A.z, orb: H.orbit, oa: k * Math.PI * 2 / n + i * 0.3, ow: H.drift[i] * (k & 1 ? 1 : 0.8), oy: H.heights[k % 3],
      r: H.sunR, kind: 'sun', tag: 9, cover: true, bump: true, harm: true, wave: 1, skim: 2, bomb: 1, shot: 0, ringDown: 0.5 + k * 0.15,
      ring: { kind: 'corona', n: 12 - H.gap[i], gap: H.gap[i], r: H.coronaR, w: H.spin[i] * (k & 1 ? -1 : 1), y: 0, back: 5 } });
    if (b) st.left++;
  }
}

/** [duels] 7a He moves as every keeper does (~29 m off, an orbiting drift, above the traveller) — but while a line of his own
    is locked on a traveller off the wind he steadies the draw (× H.draw): the line he shows slides less before the arrow flies it. */
function move(c, out) {
  const b = c.boss.pos, P = c.p.pos, D = c.duel, dx = P.x - b.x, dz = P.z - b.z, dist = Math.hypot(dx, dz) || 1, ux = dx / dist, uz = dz / dist;
  const radial = Math.max(-11, Math.min(15, (dist - 29) * 0.87)), orbit = 4.2 + Math.sin(D.age * 0.6) * 3.2, calm = c.p.windOn ? 0.35 : 1, k = c.st && c.st.draw && !c.p.windOn ? H.draw : 1;
  out.x = (ux * radial - uz * orbit) * calm * k; out.z = (uz * radial + ux * orbit) * calm * k;
  out.y = Math.max(-8, Math.min(8, (P.y + 6 + Math.sin(D.age * 0.8) * 4 - b.y) * 1.1)) * k;
}
const rule = {
  start(c) {
    const W = []; for (let i = 0; i < H.N; i++) W.push(newWarn());
    c.st = { lastK: -1, bar: -1, inBar: 0, left: 0, n: 0, out: 0, loosed: 0, said: 0, W, q: { at: new Float64Array(H.N), st: new Uint8Array(H.N), src: new Int8Array(H.N), off: new Float64Array(H.N) } };
  },
  song(c, i) { lightSuns(c, i); },
  step(c, dt) {
    const s = c.s, bt = s.beat.t, P = c.p.pos, Q = c.st.q, WARN = c.st.W;
    let draw = 0; for (let i = 0; i < H.N; i++) if (Q.st[i] === 3 && Q.src[i] < 0) { draw = 1; break; } c.st.draw = draw; // [duels] 7a
    for (let i = 0; i < H.N; i++) {
      const sti = Q.st[i]; if (!sti) continue;
      const at = Q.at[i], w = WARN[i];
      if (sti === 1 && bt >= at - H.show) { // the line appears and follows her
        Q.st[i] = 2; w.at = at; w.time = w.max = H.show; w.locked = false; s.warnings.push(w);
      }
      if (Q.st[i] === 2) { aimLine(c, i, w, false); if (bt >= at - H.lock) { Q.st[i] = 3; w.locked = true; originOf(c, i, w.p); } }
      if (Q.st[i] === 3) {
        aimLine(c, i, w, true);
        const d = (P.x - w.p.x) * w.aim.x + (P.y - w.p.y) * w.aim.y + (P.z - w.p.z) * w.aim.z;        // her distance along the line
        if (bt >= at - Math.max(0.05, d) / H.speed) {                                                  // loose: it meets her distance on the beat
          O.x = w.p.x; O.y = w.p.y; O.z = w.p.z; DIR.x = w.aim.x; DIR.y = w.aim.y; DIR.z = w.aim.z; OPT.at = at;
          if (Q.src[i] >= 0) { O.x += DIR.x * (H.sunR + 0.6); O.y += DIR.y * (H.sunR + 0.6); O.z += DIR.z * (H.sunR + 0.6); } // out of its own sun
          c.fire('suarrow', O, DIR, H.speed, OPT);
          unwarn(s, c.st, i); Q.st[i] = 0; c.st.loosed++; emit(s, 'burst');
        }
      }
    }
  },
  hurt(c, dmg, src) { if (src === 'sun') return dmg; const st = c.st, k = 1 - H.shield * st.left / Math.max(1, st.n); return (src === 'shot' ? dmg * H.chip : dmg) * k; },
  broke(c, b, how, ringOnly) {
    if (b.tag !== 9 || ringOnly || how === 'quiet') return;
    const st = c.st; st.left = Math.max(0, st.left - 1); st.out++;
    if (c.duel.state === 'play') c.damage(H.share * c.boss.max / Math.max(1, st.n), 'sun');
    emit(c.s, PAY[st.left]);
    if (!(st.said & 1)) { st.said |= 1; c.say('sun'); }
    if (!st.left && !(st.said & 2)) { st.said |= 2; c.say('dark'); }
  },
  songEnd(c) { clearQ(c); },
  end(c) { clearQ(c); },
};

WB.duel.define('houyi', {
  name: '射日者 · 后羿',
  gate: 'vistagate',
  piece: 'houyi', time: 0.97, bpm: 138, dur: 155,
  rule,
  lines: {
    greet: '后羿：箭来之前，先有一道线。看见线，就别站在线上。',
    bow: '后羿：好。这一壶箭，算我输了。',
    win: '后羿：太阳都落了，天还是这么亮——是月亮。去吧，路在你脚下。',
    sun: '后羿：日晕有缺口。我当年也是从那里下的手。',
    dark: '后羿：一个都不剩了。我的弓，藏不住了。',
  },
  songs: [
    {
      // 一壶「三日」: three suns, wide gaps, a single arrow on the strong lows; sunfire in slow aimed knots.
      // Lesson: the line comes first — leave it; then fly into a corona through its gap.
      name: '一壶「三日」', color: '#ffcf7a', hp: 15, move,
      hint: '线停住，箭就来：离开那条线。从日晕的缺口掠进去，太阳就灭。',
      again: '掠进日晕的缺口，太阳就灭。', // [play] the answer, said again when shots keep glancing off
      voice: {
        low: V.strong(0.55, arrows(1, 0)),
        mid: V.aimed('sunfire', { n: 3, spread: 0.45 }),
        high: V.strong(0.85, arrows(1, 0)),
        sustain: V.ring('sunfire', { n: 10, lifts: [0.05], gapN: 5, gapW: 2 }),
        peak: V.peak(suns(), { beats: 8, every: 4 }),
        calm: arrows(1, 0),
      },
    },
    {
      // 二壶「六日」: six suns that spin faster; arrows in pairs a sixteenth apart; rings of sunfire between them.
      name: '二壶「六日」', color: '#ff9a4a', hp: 17, move,
      hint: '箭成双地来，站到两道线中间。等日晕的缺口转到面前，再掠进去。',
      again: '等缺口转到面前，乘风掠进去，太阳就灭。', // [play]
      voice: {
        low: V.strong(0.5, arrows(2, 3.2), arrows(1, 0)),
        mid: alt(V.aimed('sunfire', { n: 4, spread: 0.55 }), V.ring('sunfire', { n: 14, lifts: [0.08], gapN: 7, gapW: 2 })),
        high: V.strong(0.8, arrows(1, 0)),
        sustain: V.ring('sunfire', { n: 14, lifts: [-0.05, 0.15], gapN: 7, gapW: 2 }),
        peak: V.peak(suns(), { beats: 8, every: 2 }),
        calm: arrows(1, 0),
      },
    },
    {
      // 九壶「九日」: all nine suns, each a bow — the peak looses an arrow from every sun still burning. Put them out and
      // his volleys shrink to one; leave them and the sky is all lines.
      name: '九壶「九日」', color: '#ff6a3a', hp: 19, move,
      hint: '九个太阳都是他的弓。掠进缺口灭掉一个，就少一支箭。', // [play] names the action
      again: '掠进日晕的缺口，太阳一个一个灭。', // [play]
      voice: {
        low: V.strong(0.5, arrows(3, 3), arrows(1, 0)),
        mid: alt(V.ring('sunfire', { n: 16, lifts: [0.05], gapN: 8, gapW: 2 }), V.aimed('sunfire', { n: 5, spread: 0.6 })),
        high: V.strong(0.75, arrows(1, 0)),
        sustain: V.ring('sunfire', { n: 18, lifts: [-0.1, 0.18], gapN: 6, gapW: 2 }),
        peak: V.peak(suns(), { beats: 8, every: 2 }),
        calm: arrows(1, 0),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
