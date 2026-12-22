/* Keeper 织女 — the weaver of clouds at the loom of 紫藤古桥 (牛郎织女). Light: silk · heavy: shuttle.
   The bent rule (DESIGN §5.6): she weaves. Every shuttle she throws spins a thread behind it, from where she threw it to
   past where you were; the threads stay strung across the arena and drift slowly, a net that thickens round her. Touching
   a thread slowly is a hit; riding the wind through it breaks it — and breaking a thread stops what runs on it (the shuttle
   still spinning it, the shuttles sliding along it). From the second song shuttles also run along the threads already
   strung and leap off at the point nearest you ("梭子只认线走"); in the third she throws three at a time, the net grows
   faster than one flight can cut: a bell wave shatters the shuttles, and a cut thread falls apart into loose silk that a
   loop gathers into 风花. The stone arches of the broken bridge (40 m below) are gaps in every net: no thread is strung
   through an arch. Nothing reads her own piece's bar numbers: any chart weaves the same way.
   State for the picture / sound: s.duel.st {n (thread slots), a b l (Int16: knot bodies, link), spin (Float32: m still to
   spin, 0 = strung), dx dz (drift), run (threads cut in this wind run), cut (total), arches (n, x y z r)}.
   Links: kind 'silk' (L.tag 1 while spinning). Events: `payoff:zhinu:<n>` (threads cut in one wind run) · `zhinu.leap`. */
(function (root) {
'use strict';
const WB = root.WB;
const W = WB.world, V = WB.perform.voices, emit = WB.sim._.emit;

WB.bullets.add('silk', { w: WB.bullets.LIGHT, r: 0.45, ttl: 7, color: '#eee6ff', shape: 'silk' });
WB.bullets.add('shuttle', { w: WB.bullets.HEAVY, r: 0.55, ttl: 6.5, color: '#b99cf2', shape: 'shuttle' });

const Z = {
  slots: 30,          // threads at once (2 knots each: ≤ 60 of the 64 bodies)
  knotR: 0.3, threadR: 0.35,
  far: 30,            // a thread is spun this far past where the traveller was
  drift: 1.1,         // m/s, the net drifts (its direction turns with each song)
  sag: 0.25,          // m/s, threads sink slowly
  leapMin: 6, leapMax: 30, leapSpeed: 18, rideSpeed: 22, rideLead: 0.8, // a riding shuttle needs ≥ 0.8 s on the thread before it leaps
  loose: 5,           // light silk left by a cut thread (song.rule.loose)
  payGap: 0.8,        // a wind run ends 0.8 s after its last cut
};
const PAY = []; for (let i = 0; i <= 32; i++) PAY.push('payoff:zhinu:' + i);
const LOOSE = { flutter: 1.4, grace: 0.35 };
const tmp = { x: 0, y: 0, z: 0 };

// the arches of the broken bridge near the gate (cached): spheres where no thread can be strung
const archCache = Object.create(null);
function archesOf(gate) {
  if (archCache[gate.id]) return archCache[gate.id];
  const A = gate.arena, xs = [], ys = [], zs = [], rs = [];
  for (const isl of W.islands) {
    const S = isl.span; if (!S || !S.arches || isl.region !== gate.region) continue;
    const c = Math.cos(isl.rot), sn = Math.sin(isl.rot);
    for (const q of S.arches) {
      const x = isl.x + q.c * c, z = isl.z + q.c * sn;
      if (Math.hypot(x - A.x, z - A.z) > A.r + 80) continue;
      xs.push(x); ys.push(S.deck - 0.3 - q.rise * 0.55); zs.push(z); rs.push(Math.min(q.R, q.rise) * 0.85);
    }
  }
  return (archCache[gate.id] = { n: xs.length, x: Float32Array.from(xs), y: Float32Array.from(ys), z: Float32Array.from(zs), r: Float32Array.from(rs) });
}
function throughArch(ar, A, Q) {
  for (let k = 0; k < ar.n; k++) {
    const t = WB.duelStage.segT(A.x, A.y, A.z, Q.x, Q.y, Q.z, ar.x[k], ar.y[k], ar.z[k]);
    const dx = A.x + (Q.x - A.x) * t - ar.x[k], dy = A.y + (Q.y - A.y) * t - ar.y[k], dz = A.z + (Q.z - A.z) * t - ar.z[k];
    if (dx * dx + dy * dy + dz * dz < ar.r[k] * ar.r[k]) return true;
  }
  return false;
}

/** A free slot of the thread table, or −1. */
function freeSlot(st) { for (let i = 0; i < Z.slots; i++) if (st.l[i] < 0) return i; return -1; }

/** Spin a thread behind shuttle e: a knot where it was thrown, a knot that flies with it, a silk link between. */
function spin(c, e) {
  const st = c.st, i = freeSlot(st); if (i < 0) return false;
  const R = c.duel.R, life = (R && R.life) || 10;
  const A = c.body({ x: e.p.x, y: e.p.y, z: e.p.z, vx: st.dx, vy: -Z.sag, vz: st.dz, r: Z.knotR, kind: 'silk', life, draw: true, cover: false, bump: false, wave: 0, skim: 0, bomb: 2, shot: 0 });
  if (!A) return false;
  const B = c.body({ x: e.p.x, y: e.p.y, z: e.p.z, vx: e.vel.x, vy: e.vel.y, vz: e.vel.z, r: Z.knotR, kind: 'silk', life, draw: true, cover: false, bump: false, wave: 0, skim: 0, bomb: 2, shot: 0 });
  if (!B) { c.unbody(A, 'quiet'); return false; }
  const L = c.link(A, B, { r: Z.threadR, kind: 'silk', tag: 1 });
  if (!L) { c.unbody(A, 'quiet'); c.unbody(B, 'quiet'); return false; }
  const P = c.p.pos;
  st.a[i] = A.i; st.b[i] = B.i; st.l[i] = L.i;
  st.spin[i] = Math.hypot(P.x - e.p.x, P.y - e.p.y, P.z - e.p.z) + Z.far;
  e.gid = 0; // the shuttle keeps the speed it was launched with: the knot flies with it
  return true;
}

/** Put shuttle e on the strung thread whose nearest point is closest to the traveller (far end first). false: none fits. */
function ride(c, e) {
  const st = c.st, P = c.p.pos, Bd = c.bodies; let best = -1, bd = Z.leapMax;
  for (let i = 0; i < Z.slots; i++) {
    if (st.l[i] < 0 || st.spin[i] > 0) continue;
    const A = Bd[st.a[i]], Q = Bd[st.b[i]];
    const t = WB.duelStage.segT(A.x, A.y, A.z, Q.x, Q.y, Q.z, P.x, P.y, P.z);
    const d = Math.hypot(A.x + (Q.x - A.x) * t - P.x, A.y + (Q.y - A.y) * t - P.y, A.z + (Q.z - A.z) * t - P.z);
    const len = Math.hypot(Q.x - A.x, Q.y - A.y, Q.z - A.z), run = Math.max(t, 1 - t) * len; // from the far end to the nearest point
    if (d < Z.leapMin || d >= bd || run < Z.rideSpeed * Z.rideLead) continue;
    best = i; bd = d;
  }
  if (best < 0) return false;
  const A = Bd[st.a[best]], Q = Bd[st.b[best]];
  const t = WB.duelStage.segT(A.x, A.y, A.z, Q.x, Q.y, Q.z, P.x, P.y, P.z);
  c.onLink(e, st.l[best], Z.rideSpeed, t > 0.5 ? 1 : -1);
  return true;
}

const rule = {
  life: 10, ride: 0, loose: 0,
  start(c) {
    const n = Z.slots;
    c.st = { n, a: new Int16Array(n).fill(-1), b: new Int16Array(n).fill(-1), l: new Int16Array(n).fill(-1), spin: new Float32Array(n),
      dx: 0, dz: 0, run: 0, runT: 0, cut: 0, cnt: 0, said: 0, tick: 0, arches: archesOf(c.s.gate) };
    rule.song(c, 0);
  },
  song(c, i) {
    const st = c.st, a = 0.7 + i * 2.2, dr = (c.duel.R && c.duel.R.drift) || Z.drift; // the net drifts a new way each song
    st.dx = Math.cos(a) * dr; st.dz = Math.sin(a) * dr;
    if (i === 2) c.say('weave');
  },
  step(c, dt) {
    const st = c.st, s = c.s, E = s.enemy, Bd = c.bodies, Ln = c.links, R = c.duel.R, P = c.p.pos;
    // fresh shuttles: spin a thread, or (songs 2–3) run along one that is already strung
    for (let i = 0; i < E.length; i++) {
      const e = E[i];
      if (e.kind !== 'shuttle' || e.age > 0 || e.lk >= 0 || e.dead || e.twin) continue;
      if (R.ride && (st.cnt++ % R.ride) === 0 && ride(c, e)) continue;
      spin(c, e);
    }
    // the table: drop dead threads; spinning ends fly with their shuttle until spun out or they touch stone
    const ar = st.arches, check = (++st.tick & 7) === 0;
    for (let i = 0; i < Z.slots; i++) {
      const li = st.l[i]; if (li < 0) continue;
      const L = Ln[li], A = Bd[st.a[i]], Q = Bd[st.b[i]];
      if (!L.on || !A.on || !Q.on) { st.l[i] = -1; continue; }
      if (st.spin[i] > 0) {
        st.spin[i] -= Math.hypot(Q.vx, Q.vy, Q.vz) * dt;
        if (st.spin[i] <= 0 || W.inside(Q.x, Q.y, Q.z)) { st.spin[i] = 0; Q.vx = st.dx; Q.vy = -Z.sag; Q.vz = st.dz; L.tag = 0; }
      }
      if (check && ar.n && throughArch(ar, A, Q)) c.unlink(L, 'arch'); // the arches are gaps in every net
    }
    // shuttles running on a thread leap off at the point nearest the traveller
    for (let i = 0; i < E.length; i++) {
      const e = E[i]; if (e.lk < 0 || e.kind !== 'shuttle' || e.dead) continue;
      const L = Ln[e.lk]; if (!L.on) continue;
      const A = Bd[L.a], Q = Bd[L.b], t = WB.duelStage.segT(A.x, A.y, A.z, Q.x, Q.y, Q.z, P.x, P.y, P.z);
      if ((e.ls > 0 && e.lt >= t) || (e.ls < 0 && e.lt <= t)) {
        e.lk = -1; tmp.x = P.x - e.p.x; tmp.y = P.y - e.p.y; tmp.z = P.z - e.p.z;
        const d = Math.hypot(tmp.x, tmp.y, tmp.z) || 1, k = Z.leapSpeed / d;
        e.vel.x = tmp.x * k; e.vel.y = tmp.y * k; e.vel.z = tmp.z * k; e.ttl = Math.min(e.ttl, 3);
        emit(s, 'zhinu.leap');
      }
    }
    // payoff: the threads one wind run broke
    if (st.run && ((st.runT += dt) > Z.payGap || !c.p.windOn)) { emit(s, PAY[Math.min(32, st.run)]); st.run = 0; }
  },
  cut(c, L, how) {
    const st = c.st, s = c.s, E = s.enemy;
    // what ran on it stops: shuttles sliding on it, and the shuttle still spinning it
    let spinning = -1;
    for (let i = 0; i < Z.slots; i++) if (st.l[i] === L.i) { spinning = st.spin[i] > 0 ? st.b[i] : -1; st.l[i] = -1; break; }
    const Q = spinning >= 0 ? c.bodies[spinning] : null;
    for (let i = 0; i < E.length; i++) {
      const e = E[i]; if (e.dead || e.kind !== 'shuttle') continue;
      if (e.lk === L.i) { c.cancel(e, 'rule'); continue; }
      if (Q && Math.abs(e.p.x - Q.x) + Math.abs(e.p.y - Q.y) + Math.abs(e.p.z - Q.z) < 2.5) c.cancel(e, 'rule');
    }
    if (how === 'wind') { st.run++; st.runT = 0; st.cut++; if (!(st.said & 1)) { st.said |= 1; c.say('cut'); } }
    // song 3: a cut thread falls apart into loose silk (a loop gathers it)
    const n = c.duel.R.loose | 0;
    if (n && how !== 'arch' && s.enemy.length < 1000) {
      const A = c.bodies[L.a], B = c.bodies[L.b];
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, ph = (st.cnt + k) * 2.399;
        WB.duel.spawnAt(s, 'silk', A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, A.z + (B.z - A.z) * t, Math.cos(ph), -0.4, Math.sin(ph), 2.2, LOOSE);
      }
    }
  },
  end(c) { const st = c.st; if (st) st.l.fill(-1); },
};

const flutter = { flutter: 1.1 };
const alt = (a, b) => (c, x) => (c.k & 1 ? b(c, x) : a(c, x)); // parts by the beat's parity (V.turn keeps a counter across duels)
const altBar = (a, b) => (c, x) => ((c.k >> 2) & 3 ? b(c, x) : a(c, x)); // a on every fourth bar
WB.duel.define('zhinu', {
  name: '紫藤织云 · 织女',
  gate: 'wisteriagate',
  piece: 'zhinu', time: 0.9, bpm: 126, dur: 184,
  rule,
  lines: {
    greet: '织女：来得正好，经线刚刚挂上。你从网里飞过来，还是从网外绕过来？',
    bow: '织女：这一匹，断了几根线。不要紧，再接上就是。',
    win: '织女：织完了。剩下的线，留着搭桥用——替我看看对岸的灯。',
    cut: '织女：乘着风撞过来么……断得干净。',
    weave: '织女：一夜要织满一匹。你剪得快，我织得更快。',
  },
  songs: [
    {
      // 起经: one shuttle on the strong lows, each spins a thread across; light silk cones and strings around it.
      // Lesson: a thread hurts if you touch it slowly; ride the wind through it and it breaks (and the shuttle on it stops).
      name: '起经「月下抛梭」', color: '#b79cf0', hp: 20,
      hint: '梭子身后留着一根丝。慢慢碰会被缠住，乘风撞过去就断。',
      rule: { life: 10, ride: 0, loose: 0, drift: 0.5 },
      voice: {
        low: V.strong(0.55, V.aimed('shuttle', { n: 2, spread: 0.14, fixed: true })), // two threads bracket her: still is safe, drifting is not
        mid: V.cone('silk', { n: 14, spread: 0.4, gapN: 7, gapW: 2, opt: flutter }),
        high: V.strong(0.7, V.string('silk', { n: 3, swing: 0.1, opt: flutter }), V.string('silk', { n: 2, swing: 0.1, opt: flutter })),
        sustain: V.curtain('silk', { cols: 7, rows: 4, spacing: 2.8, opt: flutter }),
        peak: V.peak(V.both(V.aimed('shuttle', { n: 3, spread: 0.6 }), V.cone('silk', { n: 16, spread: 0.45, gapN: 8, gapW: 2, opt: flutter })), { beats: 8, every: 4 }),
        calm: altBar(V.both(V.aimed('shuttle', { n: 2, spread: 0.14, fixed: true }), V.calm('silk', { n: 1, twice: false })), V.calm('silk', { n: 2, twice: false })), // even a quiet bar weaves: every fourth one throws a pair
      },
    },
    {
      // 穿纬: rings of silk press from every side while shuttles run along the threads already strung and leap off at you.
      // Lesson: read the thread to know where the shuttle goes; the wind clears silk and thread in one run.
      name: '穿纬「梭影成网」', color: '#8fb4ff', hp: 21,
      hint: '梭子顺着丝跑，再扑向你。乘风撞断那根丝，梭子就停。',
      rule: { life: 11, ride: 2, loose: 0, drift: 0.9 },
      voice: {
        low: V.strong(0.5, V.aimed('shuttle', { n: 1 })),
        mid: V.ring('silk', { n: 22, lifts: [0.08], gapN: 11, gapW: 3, tele: false, opt: flutter }),
        high: V.string('silk', { n: 3, swing: 0.08 }),
        sustain: V.curtain('silk', { cols: 8, rows: 4, spacing: 2.6, opt: flutter }),
        peak: V.peak(V.both(V.aimed('shuttle', { n: 3, spread: 0.7 }), V.ring('silk', { n: 26, lifts: [-0.1, 0.2], gapN: 9, gapW: 2, tele: false, opt: flutter })), { beats: 8, every: 4 }),
        calm: V.calm('silk', { n: 2 }),
      },
    },
    {
      // 织成: three shuttles at a time; the net grows faster than one flight can cut. Bells shatter shuttles; a cut thread
      // falls apart into loose silk — loop it into 风花. The whole art: wind cuts, bell shatters, loop gathers.
      name: '织成「一夜云锦」', color: '#f0c2ff', hp: 22, columns: true,
      hint: '掠过风铃，震碎梭子；绕一圈，把断丝收成风花。',
      rule: { life: 13, ride: 2, loose: Z.loose, drift: 1.2 },
      voice: {
        low: V.strong(0.45, V.aimed('shuttle', { n: 3, spread: 0.75 })),
        mid: alt(V.fan('silk', { n: 10, spread: 0.8, rows: [-0.12, 0.13], opt: flutter }), V.cone('silk', { n: 16, spread: 0.5, gapN: 8, gapW: 2, opt: flutter })),
        high: V.string('silk', { n: 4, swing: 0.07 }),
        sustain: V.curtain('silk', { cols: 9, rows: 4, spacing: 2.6, opt: flutter }),
        peak: V.peak(V.both(V.aimed('shuttle', { n: 5, spread: 1.2 }), V.ring('silk', { n: 28, lifts: [-0.12, 0.18], gapN: 7, gapW: 2, tele: false, opt: flutter })), { beats: 8, every: 4 }),
        calm: V.calm('silk', { n: 3 }),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
