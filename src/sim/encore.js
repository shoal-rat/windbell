/* WB.encore — 循音, the encore (docs/DESIGN.md §5, docs/CONTRACT.md §combat, docs/api/duel.md §encore). Owner: play.
   When a movement breaks with ≥ ENC.minLeft s of its section left, the rest of the section is hers to play back: her melody
   (the onsets of the chart's leading voices, bands mid + high, ≤ 2 per beat, ≥ ½ beat apart) is laid on a RIBBON round her
   arena. A ghost rider flies the ribbon with the game's own flight model (S._.fly) a few seconds ahead of song time: where it
   is at a note's time is the note's place, where it is now is the BEAD. The keeper leads 1–2 beats ahead of the bead. Passing
   within ENC.reach of a note in its window gathers it, judged by the time error at the closest approach on the strike's scale.
   Nothing can hurt while it runs (WB.duel guards hurtPlayer). Pure, deterministic, no allocation per step (state made once
   per duel, typed arrays). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const M = WB.math, W = WB.world, S = WB.sim, I = S._, C = WB.chart;
const { emit, profiles } = I;
const { TAU, clamp, angDiff } = M;

// ------------------------------------------------------------------ numbers (tuned with tests/encore.test.cjs)
const ENC = {
  minLeft: 6,            // s of the section left at the break, else no encore
  leadIn: 1.8,           // s from the break to the first note (≥ 2 beats)
  tail: 0.35,            // s kept bare before the section's end
  notes: 256,            // capacity (x y z t per note)
  curve: 1024,           // ribbon samples (x y z t), one per ENC.sample s of song time
  sample: 0.1,
  reach: 5,              // m: pass a note this close to gather it
  win: 0.4,              // s: a note can be gathered this long before / after its time
  thr: 0.22,             // weakest onset that makes a note
  lead: 1.5,             // beats she flies ahead of the bead (0.55 … 1.2 s)
  rMin: 42, rMax: 108, h: 22, clear: 10, slope: 0.3, bend: 42, away: 14, // the circuit: radius, rise ±h, clearance (m), max slope, min bend radius, distance from where she stood
  top: 90,               // [score] m over the arena: the circuit stays under it (a fight has its own air: from 88 m she is held back, 110 m is out of her reach — ribbons at 115–135 m, and once at 498 m, were lost)
  look: 24,              // m the ghost looks ahead along the circuit
  fwd: 0.95, fwdBend: 0.2, // the ghost's throttle (wind holds at ≥ 0.5, builds at ≥ 0.9): slower through bends
  horizon: [3.5, 12],    // s the ghost runs ahead of song time: 2 bars + ½ s (and ≥ 17 beats, [duels] 7a) within these
  full: 0.8,             // share that mends a heart
  dot: 0.6,              // share that earns the gold dot under the seal (atlas)
  // [duels] 7a the way in: the ribbon's first `coneBeats` beats lie inside a cone of `cone` rad round her flight direction at
  // the break (the ghost's heading is held within coneYaw / conePitch of it), and the ghost never turns tighter than she can at
  // full wind (its turn and climb inputs × its speed / vFull: a yaw rate of FLY.look at full wind speed)
  coneBeats: 8, cone: 50 * Math.PI / 180, coneYaw: 0.78, conePitch: 0.42, vFull: 49.5,
  pathN: 16,             // [duels] 7a beat points of the ribbon ahead exposed for the drawing / camera (E.path: x y z tx ty tz each)
};
const EV = { start: 'encore', miao: 'enc:miao', zhun: 'enc:zhun', san: 'enc:san', full: 'encore.full' };
const EVEND = []; for (let i = 0; i <= 100; i++) EVEND.push('encore.end:' + i);

function newEnc() {
  return { on: false, t0: 0, t1: 0, n: 0, got: 0, miao: 0, zhun: 0, san: 0, cursor: 0, lead: 0, deg: 0, song: 0, share: 0, end: -1e9, known: 0,
    pts: new Float32Array(ENC.notes * 4), nd: new Float32Array(ENC.notes), nt: new Float32Array(ENC.notes), res: new Int8Array(ENC.notes), // res: 0 open · 1 miao · 2 zhun · 3 san · −1 missed
    curve: new Float32Array(ENC.curve * 4), nc: 0, bead: { x: 0, y: 0, z: 0 }, ahead: { x: 0, y: 0, z: 0 },
    cp: { top: 1e9, cx: 0, cz: 0, y0: 0, r0: 0, r1: 0, k: 2, ph: 0, h: 0, m: 1, ps: 0, dir: 1, th0: 0 },
    g: { s: null, n: 0, free: new Uint8Array(5), th: 0, t: 0, ox: 0, oy: 0, oz: 0, done: false, inp: { forward: 1, look: 0, lookUp: 0 }, y0: 0, p0: 0, tc: -1e9 }, ease: 0, px: 0, py: 0, pz: 0, pt: 0,
    path: new Float32Array(ENC.pathN * 6), pathN: 0, tan: { x: 0, y: 0, z: 1 }, bank: 0, yaw: 0 }; // [duels] 7a path: the next pathN beat points (x y z, unit tangent) · pathN: how many are laid · tan: the bead's tangent · bank (rad, + = roll right) and yaw her flight along the ribbon
}
function ghostState() {
  const p = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, hp: 1, inv: 0, charge: 0, graze: 0, dash: 0, dashLeft: 0,
    lastDir: { x: 0, y: 0, z: 1 }, wind: 0, windOn: false, low: 0, lane: null, speed: 0, floor: false, lock: false, yawRate: 0, ground: -1e9, relevel: 0, draft: null, lift: 0 };
  return { p, phase: 'encore', focusTarget: null, talk: null, events: [], effects: [], barrierCool: 1e9, note: '', noteTime: 0, duel: null };
}

// ------------------------------------------------------------------ the circuit: a closed star-shaped curve round the arena
/** Point of the circuit at angle th (radians, any winding) → out {x, y, z}. */
function cpt(cp, th, out) {
  const r = cp.r0 + cp.r1 * Math.sin(cp.k * th + cp.ph);
  out.x = cp.cx + Math.sin(th) * r; out.z = cp.cz + Math.cos(th) * r;
  out.y = cp.y0 + cp.h * Math.sin(cp.m * th + cp.ps);
  return out;
}
const q0 = { x: 0, y: 0, z: 0 }, q1 = { x: 0, y: 0, z: 0 }, q2 = { x: 0, y: 0, z: 0 };
const OFF = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7], [0.6, -0.6, 0], [-0.6, -0.6, 0], [0, -0.6, 0.6], [0, -0.6, -0.6]];
/** Is (x,y,z) at least c metres from terrain, formations and built solids (W.inside at the point and 28 points round it at c and 0.55 c)? */
function clearAt(x, y, z, c) {
  for (let i = 0; i < OFF.length; i++) { const o = OFF[i]; if (W.inside(x + o[0] * c, y + o[1] * c, z + o[2] * c)) return false; }
  for (let i = 1; i < OFF.length; i++) { const o = OFF[i], h = c * 0.55; if (W.inside(x + o[0] * h, y + o[1] * h, z + o[2] * h)) return false; } // a thin spire between the outer points
  if (y - c < W.FLOOR_Y + 2 || y + c > W.CEIL_Y - 30) return false;
  return true;
}
/** Does the circuit cp fit: clear of everything by c, gentle bends and slopes, ≥ ENC.away from (ax,ay,az)? way: the way in is free too. */
function fits(cp, ax, ay, az, c, way) {
  const N = 160;
  for (let i = 0; i < N; i++) {
    const th = i / N * TAU;
    cpt(cp, th - 0.03, q0); cpt(cp, th, q1); cpt(cp, th + 0.03, q2);
    if (!clearAt(q1.x, q1.y, q1.z, c)) return false;
    if (Math.hypot(q1.x - ax, q1.y - ay, q1.z - az) < ENC.away) return false;
    const ax1 = q1.x - q0.x, az1 = q1.z - q0.z, bx = q2.x - q1.x, bz = q2.z - q1.z, la = Math.hypot(ax1, az1), lb = Math.hypot(bx, bz);
    if (Math.abs(q2.y - q0.y) / (la + lb) > ENC.slope) return false;
    const turn = Math.abs(Math.atan2(ax1 * bz - az1 * bx, ax1 * bx + az1 * bz)); // horizontal turn over la+lb/2 of path
    if (turn > 1e-6 && (la + lb) * 0.5 / turn < ENC.bend) return false;
  }
  if (!way) return true;
  // the way in: from where she is to the circuit a little ahead (the ghost cuts across it)
  const th = Math.atan2(ax - cp.cx, az - cp.cz);
  for (let w = 0; w < 3; w++) {
    cpt(cp, th + cp.dir * (0.35 + w * 0.3), q1);
    for (let i = 1; i <= 8; i++) { const f = i / 8; if (!clearAt(ax + (q1.x - ax) * f, ay + (q1.y - ay) * f, az + (q1.z - az) * f, ENC.clear - 2)) return false; }
  }
  return true;
}
/** FNV-style mix of numbers → uint32 (the circuit's choice: keeper, movement, break time, where she was). */
function hashOf(str, a, b, c, d, e) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  for (const x of [a, b, c, d, e]) { h ^= (Math.round(x * 10) | 0); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function design(s, E, A) {
  const P = s.p.pos, cp = E.cp, D = s.duel;
  let h = hashOf(D.id, D.song, s.beat.t, P.x, P.y, P.z);
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return (h >>> 0) / 4294967296; };
  cp.cx = A.x; cp.cz = A.z; cp.top = A.y + ENC.top + 4;
  const th = Math.atan2(P.x - A.x, P.z - A.z), pr = Math.hypot(P.x - A.x, P.z - A.z);
  // the way round: the one her velocity already turns (tangential sign), else by the hash
  const tx = Math.cos(th), tz = -Math.sin(th), vt = s.p.vel.x * tx + s.p.vel.z * tz;
  cp.dir = Math.abs(vt) > 3 ? (vt > 0 ? 1 : -1) : rnd() < 0.5 ? 1 : -1;
  const rMax = Math.min(ENC.rMax, A.r - 4), pref = cp.dir, best = BEST;
  best.bad = 1e9; let seen = 0;
  for (let all = 0; all < 320; all++) { // [score] 160 as before; then without a free way in (she stands under an arch: nothing hurts here, the least touching way is taken); then closer to the rock
    if ((all === 160 || all === 256) && best.bad < 1e9) break;
    const tries = all < 160 ? all : 64 + all % 96, near = all >= 256 ? 5 : ENC.clear;
    if (tries >= 64) { const a = rnd() * TAU, r = 10 + rnd() * 24; cp.cx = A.x + Math.sin(a) * r; cp.cz = A.z + Math.cos(a) * r; } // [score] something stands in every circuit round the middle (弦月's arch): the centre steps aside
    const lift = tries < 8 ? 0 : ((tries & 63) >> 3) * 8; // higher and higher if the low ones meet the ground
    cp.dir = tries & 1 ? -pref : pref; // both ways round: her own way first
    cp.k = rnd() < 0.5 ? 2 : 3; cp.m = 1 + ((rnd() * 2) | 0); cp.ph = rnd() * TAU; cp.ps = rnd() * TAU;
    cp.r1 = cp.k === 2 ? 6 + rnd() * 12 : 5 + rnd() * 5; cp.r0 = clamp(clamp(pr, ENC.rMin + cp.r1, rMax - cp.r1) + (rnd() - 0.5) * 20, ENC.rMin + cp.r1, rMax - cp.r1);
    cp.h = cp.m === 1 ? 8 + rnd() * (ENC.h - 8) : 6 + rnd() * 6; // gentle: bends ≥ ENC.bend, slopes ≤ ENC.slope
    cp.y0 = Math.min(clamp(P.y + (rnd() < 0.5 ? 1 : -1) * (6 + rnd() * 8), A.y + 14 + cp.h, A.y + 70) + lift, A.y + ENC.top - cp.h); // [score] top
    if (!fits(cp, P.x, P.y, P.z, near, all < 160)) continue;
    const bad = wayIn(s, E);
    if (!bad) return true;
    if (bad < best.bad) { best.bad = bad; for (const k in cp) best[k] = cp[k]; }
    if (++seen >= 6 && best.bad < 8 || seen >= 14) break; // [score] the break is one frame: six that fit are choice enough (each costs ≈ 8000 looks at the rock)
  }
  if (best.bad < 1e9) { for (const k in cp) cp[k] = best[k]; return true; } // the least touching way in (nothing hurts in the encore anyway)
  // fallback: a plain high circle (rises above anything near the arena)
  cp.k = 2; cp.r1 = 6; cp.m = 1; cp.h = 8; cp.r0 = clamp(pr, ENC.rMin + 6, rMax - 6);
  for (let y = A.y + 40; y <= A.y + ENC.top - cp.h; y += 7) { cp.y0 = y; if (fits(cp, P.x, P.y, P.z, 3, false)) return true; } // [score] within her reach, or no ribbon at all
  return false;
}
const BEST = { bad: 0 };
/** Put the ghost where the traveller is, flying as she flies. */
function ghostFrom(s, E) {
  const g = E.g; if (!g.s) g.s = ghostState();
  const gp = g.s.p, p = s.p;
  gp.pos.x = p.pos.x; gp.pos.y = p.pos.y; gp.pos.z = p.pos.z; gp.vel.x = p.vel.x; gp.vel.y = p.vel.y; gp.vel.z = p.vel.z;
  gp.yaw = p.yaw; gp.pitch = p.pitch; gp.wind = p.wind; gp.windOn = p.windOn; gp.speed = p.speed; gp.low = 0; gp.relevel = 0; gp.lock = false; gp.dash = 0; gp.dashLeft = 0; gp.draft = null; gp.lift = 0; gp.yawRate = 0;
  g.th = Math.atan2(p.pos.x - E.cp.cx, p.pos.z - E.cp.cz); g.done = false; g.n = 0; g.free.fill(0); // [score] free: what the look ahead found
  // [duels] 7a her flight direction at the break (velocity; her facing when she is nearly still) and the cone's end in song time
  const sp = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
  g.y0 = sp > 3 ? Math.atan2(p.vel.x, p.vel.z) : p.yaw; g.p0 = sp > 3 ? Math.atan2(p.vel.y, Math.hypot(p.vel.x, p.vel.z)) : p.pitch;
  g.tc = E.t0 + ENC.coneBeats * (s.beat.len || 0.5); g.t = E.t0;
}
/** The ghost's way in from where she stood onto the circuit (5 s of the flight model): how often it comes within 7 m of anything. */
function wayIn(s, E) {
  ghostFrom(s, E);
  const gs = E.g.s, P = gs.p.pos; let bad = 0;
  const rate = s.beat.rate || 1;
  const steps = Math.max(300, Math.ceil(((E.g.tc - E.t0) / rate + 3) * 60)); // [duels] 7a past the cone's end and 3 s on
  for (let i = 0; i < steps; i++) {
    I.fly(gs, ghostInput(E), 1 / 60); gs.events.length = 0; gs.p.speed = Math.hypot(gs.p.vel.x, gs.p.vel.y, gs.p.vel.z); E.g.t += rate / 60; // [duels] 7a (the ghost's clock: the cone holds for its first beats)
    if (i % 3 === 2 && !clearAt(P.x, P.y, P.z, 7)) bad++;
  }
  return bad;
}

// ------------------------------------------------------------------ notes from the chart (any chart: the game's pieces and analysed music)
function pickNotes(s, E, t0, t1) {
  const ch = s.duel.chart, Ev = ch.events, a = { i: undefined };
  let n = 0, last = -1e9, lastS = 0;
  const gapMin = ch.free ? 0.25 : 0, room = (t1 - t0) / ENC.notes;
  for (let i = C.firstEvent(ch, t0); i < Ev.length && Ev[i].t < t1; i++) {
    const e = Ev[i]; if (e.band === 0 || e.s < ENC.thr) continue;
    const len = ch.free ? 0.5 : C.at(ch, e.t, a).len, gap = Math.max(gapMin, len * 0.5 - 1e-3, room);
    if (e.t - last < gap) { // too close: the stronger of the two stays (if it keeps its own distance from the one before)
      if (e.s > lastS && n > 0 && (n < 2 || e.t - E.pts[(n - 2) * 4 + 3] >= gap)) { E.pts[(n - 1) * 4 + 3] = e.t; last = e.t; lastS = e.s; }
      continue;
    }
    if (n >= ENC.notes) break;
    E.pts[n * 4 + 3] = e.t; last = e.t; lastS = e.s; n++;
  }
  for (let k = 0; k < n; k++) { E.pts[k * 4] = E.pts[k * 4 + 1] = E.pts[k * 4 + 2] = NaN; E.nd[k] = 1e9; E.nt[k] = 0; E.res[k] = 0; }
  return n;
}

// ------------------------------------------------------------------ the ghost rider: the game's flight model along the circuit
function ghostInput(E) {
  const G = E.g, gp = G.s.p, P = gp.pos, cp = E.cp, inp = G.inp;
  // its angle round the centre, unwound along the way it goes (the circuit is star-shaped: the polar angle is the parameter)
  const th = Math.atan2(P.x - cp.cx, P.z - cp.cz); G.th += angDiff(th, G.th);
  const r = Math.max(20, Math.hypot(P.x - cp.cx, P.z - cp.cz));
  cpt(cp, G.th + cp.dir * ENC.look / r, q0);
  const dx = q0.x - P.x, dy = q0.y - P.y, dz = q0.z - P.z, hd = Math.hypot(dx, dz) || 1;
  const look = clamp(angDiff(Math.atan2(dx, dz), gp.yaw) * 3, -1, 1);
  inp.look = look;
  inp.lookUp = clamp((clamp(Math.atan2(dy, hd), -0.6, 0.42) - gp.pitch) * 3, -1, 1) || 1e-4;
  inp.forward = ENC.fwd - ENC.fwdBend * Math.abs(look);
  // [duels] 7a the way in keeps to the cone round her flight at the break: aim no further off it than coneYaw / conePitch
  if (G.t < G.tc) {
    const dyaw = angDiff(Math.atan2(dx, dz), G.y0), cy = clamp(dyaw, -ENC.coneYaw, ENC.coneYaw), want = G.y0 + cy;
    inp.look = clamp(angDiff(want, gp.yaw) * 3, -1, 1);
    const wp = clamp(clamp(Math.atan2(dy, hd), -0.6, 0.42), G.p0 - ENC.conePitch, G.p0 + ENC.conePitch);
    inp.lookUp = clamp((wp - gp.pitch) * 3, -1, 1) || 1e-4;
    inp.forward = Math.max(inp.forward, ENC.fwd); // (straight on: no easing off in the way in)
  }
  // ground ahead (the way in from where she stood): climb over it
  G.n++;
  for (let k = 1; k <= 4; k++) { // look 0.35 … 1.4 s ahead: round it, over it, or under it
    if (G.free[k] && (G.n + k & 3)) continue; // [score] while a distance is free it is looked at every 4th step (0.7 m a step, the look is 11 m wide): the break lays 12 s of ribbon in one frame
    const fx = P.x + gp.vel.x * 0.35 * k, fy = P.y + gp.vel.y * 0.35 * k, fz = P.z + gp.vel.z * 0.35 * k;
    if (clearAt(fx, fy, fz, 11)) { G.free[k] = 1; continue; }
    G.free[k] = 0;
    const rx = Math.cos(gp.yaw) * 16, rz = -Math.sin(gp.yaw) * 16;
    const R = clearAt(fx + rx, fy, fz + rz, 9), L = clearAt(fx - rx, fy, fz - rz, 9); // round it (the turn is quicker than the climb), else over, else under
    if (R || L) inp.look = R && (!L || inp.look >= 0) ? 1 : -1;
    else inp.lookUp = clearAt(fx, fy + 14, fz, 9) || !clearAt(fx, fy - 14, fz, 9) ? 1 : -1;
    inp.forward = Math.min(inp.forward, 0.8); break;
  }
  { const m = clamp((cp.top - P.y) / 24, -0.4, 0.42); if (gp.pitch + 0.02 > m) inp.lookUp = Math.min(inp.lookUp, clamp((m - gp.pitch) * 3, -1, 1)); } // [score] nor higher than the fight's air carries her (climbing over the arch it once led to 135 m)
  // [duels] 7a never tighter than a full-wind turn: the turn and climb inputs scale with the ghost's speed against full wind
  const k = clamp(Math.hypot(gp.vel.x, gp.vel.y, gp.vel.z) / ENC.vFull, 0.25, 1);
  inp.look *= k; inp.lookUp = inp.lookUp * k || 1e-4;
  return inp;
}
function ghostStep(s, E, dt) {
  const G = E.g, gp = G.s.p, P = gp.pos, rate = s.beat.rate || 1;
  const ox = P.x, oy = P.y, oz = P.z, t0 = G.t;
  I.fly(G.s, ghostInput(E), dt); G.s.events.length = 0;
  gp.speed = Math.hypot(gp.vel.x, gp.vel.y, gp.vel.z);
  G.t += dt * rate;
  const t1 = G.t, span = t1 - t0 || 1;
  // ribbon samples every ENC.sample s of song time
  while (E.nc < ENC.curve) {
    const ts = E.t0 + E.nc * ENC.sample; if (ts > t1) break;
    const f = clamp((ts - t0) / span, 0, 1), o = E.nc * 4;
    E.curve[o] = ox + (P.x - ox) * f; E.curve[o + 1] = oy + (P.y - oy) * f; E.curve[o + 2] = oz + (P.z - oz) * f; E.curve[o + 3] = ts;
    E.nc++;
  }
  // notes whose time it passed: their places
  while (E.known < E.n && E.pts[E.known * 4 + 3] <= t1) {
    const o = E.known * 4, f = clamp((E.pts[o + 3] - t0) / span, 0, 1);
    E.pts[o] = ox + (P.x - ox) * f; E.pts[o + 1] = oy + (P.y - oy) * f; E.pts[o + 2] = oz + (P.z - oz) * f;
    E.known++;
  }
  if (G.t >= E.t1 + 0.5 || E.nc >= ENC.curve) G.done = true;
}
/** The ribbon at song time t → out (clamped to what the ghost has flown). */
function at(E, t, out) {
  if (!E.nc) { out.x = out.y = out.z = 0; return out; }
  const u = clamp((t - E.t0) / ENC.sample, 0, E.nc - 1), i = Math.min(E.nc - 2, Math.floor(u)), f = E.nc > 1 ? u - i : 0, o = Math.max(0, i) * 4;
  if (E.nc < 2) { out.x = E.curve[0]; out.y = E.curve[1]; out.z = E.curve[2]; return out; }
  out.x = E.curve[o] + (E.curve[o + 4] - E.curve[o]) * f; out.y = E.curve[o + 1] + (E.curve[o + 5] - E.curve[o + 1]) * f; out.z = E.curve[o + 2] + (E.curve[o + 6] - E.curve[o + 2]) * f;
  return out;
}
const horizon = (s) => { const B = s.beat; return clamp(Math.max(2 * B.meter * B.len + 0.5, (ENC.pathN + 1) * B.len + 0.2), ENC.horizon[0], ENC.horizon[1]); }; // [duels] 7a ≥ pathN + 1 beats: the drawing reads 16 beats ahead

// ------------------------------------------------------------------ lifecycle (WB.duel calls start / step / end)
/** At a break (WB.duel.breakSong): the encore begins if the section has ≥ ENC.minLeft s left. → true if it runs. */
function start(s) {
  const D = s.duel, B = s.beat; if (!D || D.duet) return false;
  const G = D.chart.songs[D.song], left = G.t1 - B.t;
  if (!(left >= ENC.minLeft)) return false;
  const E = D.enc || (D.enc = newEnc());
  const A = s.gate.arena;
  E.t0 = B.t; E.t1 = G.t1; E.song = D.song; E.got = E.miao = E.zhun = E.san = 0; E.cursor = 0; E.share = 0; E.known = 0; E.nc = 0; E.deg = 0;
  E.n = pickNotes(s, E, B.t + Math.max(ENC.leadIn, 2 * B.len), G.t1 - ENC.tail);
  E.lead = clamp(ENC.lead * B.len, 0.55, 1.2);
  design(s, E, A);
  // the ghost starts where she is, as she flies
  ghostFrom(s, E); const g = E.g, p = s.p; g.t = B.t;
  const H = horizon(s), dt = 1 / 60;
  while (!g.done && g.t < B.t + H) ghostStep(s, E, dt);
  E.ease = 0; E.px = p.pos.x; E.py = p.pos.y; E.pz = p.pos.z; E.pt = B.t;
  at(E, B.t, E.bead);
  E.on = true; E.end = -1e9;
  E.px = p.pos.x; E.py = p.pos.y; E.pz = p.pos.z; expose(s, E, B.t); // [duels] 7a
  emit(s, EV.start);
  return true;
}
/** Judge one gathered note: s.judge like a strike, counts, the run, 共鸣. */
function gather(s, E, k, err) {
  const BT = WB.beat, w = BT.windows ? BT.windows(s.beat.len) : null, ae = Math.abs(err), bt = s.bt, p = s.p;
  const wm = w ? w.miao : 0.05, wz = w ? w.zhun : 0.11;
  const kind = ae <= wm ? 'miao' : ae <= wz ? 'zhun' : 'san';
  E.res[k] = kind === 'miao' ? 1 : kind === 'zhun' ? 2 : 3; E.got++; E[kind]++; E.deg = k;
  bt.count[kind]++;
  if (kind !== 'san') { p.combo++; if (p.combo > p.comboMax) p.comboMax = p.combo; BT.act(s, kind === 'miao' ? 2 : 1); }
  const J = bt.judge; J.kind = kind; J.err = err; J.t = s.clock; s.judge = J;
  emit(s, EV[kind]);
}
/** Once per duel step while it runs (after the traveller has moved). */
function step(s, dt) {
  const D = s.duel, E = D && D.enc; if (!E || !E.on) return;
  const B = s.beat, p = s.p, P = p.pos, t = B.t;
  if (t >= E.t1) { end(s); return; }
  // the ghost stays a horizon ahead
  const H = horizon(s);
  for (let i = 0; i < 4 && !E.g.done && E.g.t < t + H; i++) ghostStep(s, E, dt);
  at(E, t, E.bead);
  // 和鸣 does not run out while she plays (a long clean encore carries her into the next movement)
  if (p.harmony > 0) p.harmony += dt; s.bt.autoPulse = false;
  // notes: closest approach of this step's path, inside each note's window
  const ox = E.px, oy = E.py, oz = E.pz, ot = E.pt, sx = P.x - ox, sy = P.y - oy, sz = P.z - oz, sl = sx * sx + sy * sy + sz * sz || 1e-9;
  for (let k = E.cursor; k < E.known; k++) {
    const o = k * 4, nt = E.pts[o + 3];
    if (nt - ENC.win > t) break;
    if (E.res[k] !== 0) { if (k === E.cursor) E.cursor++; continue; }
    const qx = E.pts[o] - ox, qy = E.pts[o + 1] - oy, qz = E.pts[o + 2] - oz;
    const f = clamp((qx * sx + qy * sy + qz * sz) / sl, 0, 1), cx = qx - sx * f, cy = qy - sy * f, cz = qz - sz * f, d = Math.sqrt(cx * cx + cy * cy + cz * cz);
    const tc = ot + (t - ot) * f;
    if (tc >= nt - ENC.win && d < E.nd[k]) { E.nd[k] = d; E.nt[k] = tc; }
    // passed its closest point within reach (moving away now), or its window is over
    const passed = E.nd[k] <= ENC.reach && f < 1 - 1e-6; // the closest point lies inside this step: she is moving away now
    if (passed || t > nt + ENC.win) {
      if (E.nd[k] <= ENC.reach && Math.abs(E.nt[k] - nt) <= ENC.win) gather(s, E, k, E.nt[k] - nt); else E.res[k] = -1;
    }
    if (E.res[k] !== 0 && k === E.cursor) E.cursor++;
  }
  E.px = P.x; E.py = P.y; E.pz = P.z; E.pt = t;
  expose(s, E, t);
  // she leads: 1–2 beats ahead of the bead, easing in from where she stood
  const b = s.boss;
  if (b) {
    at(E, t + E.lead, E.ahead);
    E.ease = Math.min(1, E.ease + dt / 1.6);
    const k = Math.min(1, dt * (1 + 9 * E.ease * E.ease));
    b.pos.x += (E.ahead.x - b.pos.x) * k; b.pos.y += (E.ahead.y + 1.5 - b.pos.y) * k; b.pos.z += (E.ahead.z - b.pos.z) * k;
  }
}
/** [duels] 7a For the drawing and the camera (no allocation): the next ENC.pathN beat points of the ribbon with unit tangents
    (E.path, E.pathN laid so far: up to what the ghost has flown and the section's end), the bead's tangent (E.tan), and the
    keeper's flight a lead ahead: her heading E.yaw (atan2(x, z), as p.yaw) and the bank E.bank (rad, + rolls right) a
    coordinated turn at her speed and turn rate would hold. */
const e0 = { x: 0, y: 0, z: 0 }, e1 = { x: 0, y: 0, z: 0 }, e2 = { x: 0, y: 0, z: 0 };
function tangentAt(E, t, out) {
  at(E, t - 0.05, e0); at(E, t + 0.05, e1);
  const x = e1.x - e0.x, y = e1.y - e0.y, z = e1.z - e0.z, l = Math.sqrt(x * x + y * y + z * z);
  if (l > 1e-6) { out.x = x / l; out.y = y / l; out.z = z / l; }
  return l / 0.1;
}
const tg = { x: 0, y: 0, z: 1 };
function expose(s, E, t) {
  const ch = s.duel.chart, B = s.beat, P = E.path, tMax = Math.min(E.t1, E.t0 + (E.nc - 1) * ENC.sample);
  let n = 0;
  for (let k = 1; k <= ENC.pathN; k++) {
    const tb = C.beatTime(ch, B.i + k); if (!(tb <= tMax)) break;
    at(E, tb, e2); tangentAt(E, tb, tg);
    const o = n * 6; P[o] = e2.x; P[o + 1] = e2.y; P[o + 2] = e2.z; P[o + 3] = tg.x; P[o + 4] = tg.y; P[o + 5] = tg.z; n++;
  }
  E.pathN = n;
  tangentAt(E, t, E.tan);
  // her flight a lead ahead: heading and the bank of a coordinated turn (tan bank = v · yaw rate / g)
  const tl = t + E.lead, v = tangentAt(E, tl, tg), ya = Math.atan2(tg.x, tg.z);
  tangentAt(E, tl + 0.15, e2); const yb = Math.atan2(e2.x, e2.z), rate = angDiff(yb, ya) / 0.15;
  E.yaw = ya; E.bank = clamp(Math.atan(v * rate / 9.81), -1.1, 1.1);
}
/** The section is over (or the duel leaves): the notes left dissolve (drawn), the share is kept. */
function end(s) {
  const D = s.duel, E = D && D.enc; if (!E || !E.on) return;
  E.on = false; E.end = s.clock;
  for (let k = E.cursor; k < E.n; k++) if (E.res[k] === 0) E.res[k] = -1;
  const share = E.n ? E.got / E.n : 0; E.share = share;
  const j = E.song, gid = s.gate.id;
  if (D.encS) D.encS[j] = Math.max(D.encS[j] || 0, share);
  const R = s.encores || (s.encores = {}), a = R[gid] || (R[gid] = [0, 0, 0]);
  if (share > (a[j] || 0)) a[j] = Math.round(share * 1000) / 1000;
  if (share >= ENC.full && !D.mended[j]) { D.mended[j] = true; const max = profiles[s.mode].hp; if (s.p.hp < max) s.p.hp++; emit(s, EV.full); }
  emit(s, EVEND[clamp(Math.round(share * 100), 0, 100)]);
}

// ------------------------------------------------------------------ a steering hand for bots and the debug autopilot (reads only what is drawn)
/** Inputs that fly the ribbon `lag` s behind the bead (negative: ahead). Reads the ribbon from the bead to 0.6 s past it. */
const sp0 = { x: 0, y: 0, z: 0 }, sp1 = { x: 0, y: 0, z: 0 };
function steer(s, out, lag) {
  const D = s.duel, E = D && D.enc; out.forward = 0; out.look = 0; out.lookUp = 0; if (!E || !E.on) return out;
  const p = s.p, P = p.pos, t = s.beat.t - (lag || 0);
  at(E, t, sp0); at(E, t + 0.42, sp1);
  const dx = sp1.x - P.x, dy = sp1.y - P.y, dz = sp1.z - P.z, hd = Math.hypot(dx, dz) || 1;
  out.look = clamp(angDiff(Math.atan2(dx, dz), p.yaw) * 3.2, -1, 1);
  out.lookUp = clamp((clamp(Math.atan2(dy, hd), -0.6, 0.42) - p.pitch) * 3, -1, 1) || 1e-4;
  // along the way: behind the bead → full, ahead → ease off (never under 0.55: the wind holds)
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), along = (sp0.x - P.x) * fx + (sp0.z - P.z) * fz;
  out.forward = clamp(0.95 + along * 0.06, 0.55, 1);
  return out;
}

WB.encore = { ENC, start, step, end, at, steer, clearAt, cpt, _: { BEST } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
