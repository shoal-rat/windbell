/* slot touch — how the world answers the traveller, drawn (round 8r, owner touch). The rules and events: src/sim/touch.js; this file only reads s.touch.
     lamps    the last eight lamps she brushed swing away from her and flare: numbers for the pendulum branch of props.js (uTouch, uTouchOn);
              two fronts of light run over lamp paper: a street that answers, a clap
     clap     tabs cut into the ground stand up where the ring runs and lie down again (gold rim on the beat), what lies there hops; on water rings
     crowns   leaves of that very tree fly on with her and drift down; in the snow a load slides off
     pass     a curtain of leaves, blades or snow behind a low pass · landing · gates: their streamers fly · flowers: petals jump
     prints   dents of her feet in snow and sand, wet ones after water (one instanced draw, multiplied into the ground)
     seats    eleven round cushions, each under a parasol
     left     the seven small things she folds when she sits (paperkit sheets in the opaque and shadow passes: boat lamp wheel hare slip cat crane)
     hat      a butterfly that settles on her hat, fireflies round her
   Loose pieces go through WB.fxPaper (bit, pen). Everything sleeps when nothing answers: no draw, no loop over the world. API: WB.touch3d. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {}, V = WB.view, FP = WB.fxPaper, PK = WB.paperkit, W = WB.world, CO = WB.colour, T0 = WB.touch;
if (!V || !V.addModule || !FP || !PK || !T0) return;
const lift = (x, z, y) => (WB.ground || WB.fold).lift(x, z, y); // the sheet as it is drawn (cast/ground.js)
const F = FP.F, ID = FP.ID, pen = FP.pen, rnd = FP.rnd, TAU = Math.PI * 2, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = FP.smooth;
const P3 = (c) => FP.pack(CO.lin(c)), LEAF = CO.LEAF, GR = CO.GROUND, C = FP.col, WHITE = C('white'), GOLD = C('way'), VERM = C('wayD');

// ================================================================== papers
const two = (L) => L.map((q) => [P3(q[0]), P3(q[1])]);
/** What a crown throws: [shapes, pairs of papers]. */
const SHED = {
  sakura: [['blossom', 'petal', 'blossom'], two([[LEAF.sakura.l, LEAF.sakura.d], [LEAF.sakura.m, LEAF.sakura.l], [LEAF.sakura.l, LEAF.sakura.m]]), 0.155],
  maple: [['leaf', 'bitpetal', 'leaf'], two([[LEAF.maple.m, LEAF.maple.l], [LEAF.maple.d, LEAF.maple.m], [LEAF.maple.l, LEAF.maple.m]]), 0.17],
  ginkgo: [['fan', 'bitpetal', 'fan'], two([[LEAF.ginkgo.m, LEAF.ginkgo.l], [LEAF.ginkgo.d, LEAF.ginkgo.m], [LEAF.ginkgo.l, LEAF.ginkgo.d]]), 0.16],
  birch: [['bitpetal', 'willow', 'bitpetal'], two([[LEAF.birch.m, LEAF.birch.l], [LEAF.birch.d, LEAF.birch.m], [LEAF.birch.more[0], LEAF.birch.l]]), 0.13],
  willow: [['willow', 'blade', 'willow'], two([[LEAF.willow.m, LEAF.willow.l], [LEAF.willow.d, LEAF.willow.m], [LEAF.willow.l, LEAF.willow.d]]), 0.17],
  bamboo: [['willow', 'blade', 'willow'], two([[LEAF.bamboo.m, LEAF.bamboo.l], [LEAF.bamboo.d, LEAF.bamboo.m], [LEAF.bamboo.l, LEAF.bamboo.m]]), 0.19],
  cedar: [['willow', 'spray', 'blade'], two([[LEAF.cedar.m, LEAF.cedar.l], [LEAF.cedar.d, LEAF.cedar.m], [LEAF.cedar.l, LEAF.cedar.m]]), 0.17],
  pine: [['willow', 'blade', 'spray'], two([[LEAF.pine.m, LEAF.pine.l], [LEAF.pine.d, LEAF.pine.m], [LEAF.pine.l, LEAF.pine.m]]), 0.17],
  wisteria: [['petal', 'bitpetal', 'blossom'], two([[LEAF.wisteria.m, LEAF.wisteria.l], [LEAF.wisteria.d, LEAF.wisteria.m], [LEAF.wisteria.l, LEAF.wisteria.m]]), 0.13],
  cassia: [['floret', 'bitpetal', 'floret'], two([[LEAF.cassia.gold, LEAF.cassia.pale], [LEAF.cassia.pale, LEAF.cassia.gold], [LEAF.cassia.m, LEAF.cassia.l]]), 0.11],
  snow: [['snow', 'chip', 'bitpetal'], two([[GR.snow, GR.snowD], [GR.snow, GR.w0], [GR.snowD, GR.snow]]), 0.14],
  sand: [['chip', 'chip', 'bitpetal'], two([[GR.sand, GR.sandD], [GR.sandD, GR.sand], [GR.sand, GR.sandW1]]), 0.09],
  grass: [['blade', 'willow', 'blade'], two([[LEAF.bamboo.m, LEAF.bamboo.l], [LEAF.willow.m, LEAF.willow.l], [LEAF.birch.m, LEAF.birch.l]]), 0.14],
  flower: [['petal', 'bitpetal', 'blossom'], two([[LEAF.flower.pink[1], LEAF.flower.pink[2]], [LEAF.flower.white[1], LEAF.flower.lemon[1]], [LEAF.flower.lilac[1], LEAF.flower.lilac[2]]]), 0.12],
};
SHED.osmanthus = SHED.cassia; SHED.rimebirch = SHED.frostpine = SHED.snow; const shed = (k) => SHED[k] || (/birch/.test(k) ? SHED.birch : /pine|cedar/.test(k) ? SHED.pine : SHED.grass);
/** The tabs a clap cuts into a ground: [face, reverse]. */
const TAB = { grass: [P3(LEAF.birch.l), P3(LEAF.bamboo.m)], leaf: [P3(GR.fallMaple), P3(LEAF.maple.l)], snow: [P3(GR.snow), P3(GR.snowD)], sand: [P3(GR.sand), P3(GR.sandD)], stone: [P3(GR.paveA), P3(GR.paveB)], path: [P3(GR.trod), P3(GR.pathBase)], wood: [P3(GR.plankA), P3(GR.plankB)] };

// ================================================================== lamps: numbers for props.js
const lampU = new Float32Array(80).fill(-1), LIFE = 3.4; let lampN = 0;
function lampState(T, c) {
  lampN = 0; const A = T.lamps;
  for (let i = 0; i < 8; i++) { const o = i * T0.LS, a = c - A[o + 3], q = i * 4; if (!(a >= 0 && a < LIFE)) { lampU[q + 3] = -1; continue; } lampU[q] = A[o]; lampU[q + 1] = A[o + 1]; lampU[q + 2] = A[o + 2]; lampU[q + 3] = a; lampU[q + 32] = A[o + 4]; lampU[q + 33] = A[o + 5]; lampU[q + 34] = A[o + 6]; lampU[q + 35] = A[o + 7]; lampN = 1; }
  const X = T.street, K = T.clap, a = c - X.t, b = c - K.t; lampU[67] = lampU[71] = -1;
  if (a >= 0 && a < 5) { lampU[64] = X.x; lampU[65] = X.y; lampU[66] = X.z; lampU[67] = a * 24; lampU[72] = 75; lampU[73] = 1; lampU[74] = 13; lampU[75] = 14; lampN = 1; }
  if (b >= 0 && b < 1.7) { lampU[68] = K.x; lampU[69] = K.y; lampU[70] = K.z; lampU[71] = b * T0.K.clapV; lampU[76] = K.r; lampU[77] = K.on ? 1 : 0.6; lampU[78] = 9; lampU[79] = 10; lampN = 1; }
}

// ================================================================== the ring of a clap: tabs cut into the ground
const NR = 10, NT = 72, RG = [0, 1].map(() => ({ t: -99, x: 0, y: 0, z: 0, r: 0, on: 0, kind: 'grass', done: 0, H: new Float32Array(NR * NT), n: new Uint8Array(NR), seed: 0 })); let rgi = 0;
const STEP = 2.2, LIVE = 0.62;
function clapAt(K, T) {
  const R = RG[rgi ^= 1]; R.t = F.t; R.x = K.x; R.y = K.y; R.z = K.z; R.r = K.r; R.on = K.on; R.done = 0; R.seed = K.n; const g = W.surface(K.x, K.z, K.y + 0.6), k = T.floor.kind; R.kind = TAB[k] ? k : W.regionAt(K.x, K.z) && W.regionAt(K.x, K.z).id === 'frost' ? 'snow' : 'grass';
  if (!g || K.y - g.y > 9) R.r = 0;
  if (WB.water && WB.water.addRing && (k === 'water' || k === 'cloud')) { WB.water.addRing(K.x, K.z, 0.07, 7, 1.6, 3.2); WB.water.addRing(K.x, K.z, 0.05, 4.5, 1.1, 3.6); }
  if (k === 'water' || k === 'cloud') R.r = 0;
}
/** Row k: where its tabs stand (once, when the front gets there), and what lies there hops. */
function row(R, k) {
  const r = (k + 0.8) * STEP, n = Math.min(NT, Math.round(TAU * r / (F.low ? 3 : 1.7))), S = shed(R.kind); R.n[k] = n;
  for (let i = 0; i < n; i++) {
    const a = (i + (k & 1) * 0.5 + 0.22 * Math.sin(i * 7.3 + k)) / n * TAU, x = R.x + Math.sin(a) * r, z = R.z + Math.cos(a) * r, g = W.surface(x, z, R.y + 3.5); let y = NaN;
    if (g && Math.abs(g.y - R.y) < 9) y = g.y + lift(x, z, g.y) + 0.02; R.H[k * NT + i] = y;
    if (y === y && (i + k) % (F.low ? 7 : 4) === 0) { const c = S[1][(i + k) % 3], v = 1.6 + 1.6 * rnd(); FP.bit(ID[S[0][(i * 5 + k) % 3]], x, y + 0.1, z, Math.sin(a) * v, 2.2 + 2 * rnd(), Math.cos(a) * v, S[2] * (0.8 + 0.6 * rnd()), 1.5 + rnd(), c[0], c[1], 1.6, 3.6, 0.7, 7); }
  }
}
function ring(R) {
  const t = R.hold > 0 ? R.hold : F.t - R.t, V0 = T0.K.clapV; if (!(R.r > 0) || t < 0 || t > R.r / V0 + LIVE + 0.2) return; const P = TAB[R.kind] || TAB.grass, gold = R.on > 0;
  for (let k = 0; k < NR; k++) {
    const r = (k + 0.8) * STEP; if (r > R.r) break; const a = t - r / V0; if (a < 0) break; if (k >= R.done) { row(R, k); R.done = k + 1; } if (a > LIVE + 0.1) continue;
    const up = a < 0.09 ? smooth(0, 0.09, a) : Math.exp(-(a - 0.09) * 4.2) * (0.72 + 0.28 * Math.cos((a - 0.09) * 21)), th = 1.32 * up; if (th < 0.03) continue;
    const n = R.n[k], h0 = 0.5 + 0.34 * r / R.r; pen.paper(P[0], P[1], gold ? GOLD : WHITE, gold ? 0.045 : 0.022, 0.2);
    for (let i = 0; i < n; i++) {
      const y = R.H[k * NT + i]; if (!(y === y)) continue; const an = (i + (k & 1) * 0.5 + 0.22 * Math.sin(i * 7.3 + k)) / n * TAU, dx = Math.sin(an), dz = Math.cos(an), h = h0 * (0.8 + 0.4 * ((i * 0.618) % 1)), w = 0.3 + 0.12 * ((i * 0.381) % 1);
      FP.basis(dz, 0, -dx, 0, 1, 0, dx, 0, dz); pen.at(R.x + dx * r, y, R.z + dz * r, 1); pen.hinge(0, 0, 0, 1, 0, 0, -th);
      if (R.kind === 'grass' || R.kind === 'leaf') { const l = ((i * 0.739) % 1 - 0.5) * 0.3, m = 0.52 * w; pen.tri(-1.5 * m, 0, 0, -0.35 * m, 0, 0, -1.25 * m + l, 0.05, h * 0.68, 6, 0.92, 0); pen.tri(-0.5 * m, 0, 0, 0.6 * m, 0, 0, 0.05 * m + l, 0.07, h * 0.96, 6, 1, 0); pen.tri(0.4 * m, 0, 0, 1.5 * m, 0, 0, 1.2 * m + l, 0.05, h * 0.58, 6, 0.86, 0); } // three blades of a cut fringe
      else { pen.tri(-w, 0, 0, w, 0, 0, w * 0.62, 0, h * 0.72, 2, 1, 0); pen.tri(-w, 0, 0, w * 0.62, 0, h * 0.72, -w * 0.62, 0, h * 0.72, 4, 0.94, 0); pen.tri(-w * 0.62, 0, h * 0.72, w * 0.62, 0, h * 0.72, 0, 0.03, h, 6, 0.98, 0); }
    }
  }
}

// ================================================================== what flies up
/** n pieces of kind k thrown from (x, y, z) ± r with her way (vx, vy, vz) in them. */
/** How much of her speed the pieces take along: at full wind most of it, or they would be behind the eye before they are seen. */
const carry = (v) => 0.42 + 0.46 * smooth(14, 44, v);
function throwUp(k, n, x, y, z, r, vx, vy, vz, up, wild, ttl, grav, flut, size, drag = 1.5) {
  const S = shed(k); if (F.low) n = Math.ceil(n * 0.45); else if (F.q === 1) n = Math.ceil(n * 0.7);
  for (let i = 0; i < n; i++) {
    const c = S[1][(rnd() * 3) | 0], q = 0.45 + 0.75 * rnd(), a = rnd() * TAU, s = Math.sqrt(rnd()) * r, w = wild * (0.4 + rnd());
    FP.bit(ID[S[0][(rnd() * 3) | 0]], x + Math.cos(a) * s, y + (rnd() - 0.5) * r * 0.9, z + Math.sin(a) * s, vx * q + Math.cos(a) * w, vy * q + up * (0.35 + rnd()), vz * q + Math.sin(a) * w, S[2] * size * (0.75 + 0.6 * rnd()), ttl * (0.7 + 0.5 * rnd()), c[0], c[1], drag, grav, flut, 5, 0, 0.1 * rnd());
  }
}
function crownShed(X, s) {
  const p = s.p, v = p.vel, near = 0.62, x = X.x + (p.pos.x - X.x) * near, y = X.y + (p.pos.y - X.y) * near, z = X.z + (p.pos.z - X.z) * near, r = Math.min(X.r, 2.6), k = carry(X.v), ld = X.v * 0.12;
  const n = X.kind === 'bamboo' ? 9 : F.t - lastCrown < 0.6 ? 16 : 36; lastCrown = F.t;
  if (X.snow) { throwUp('snow', n, x, y, z, r, v.x * 0.22, v.y * 0.2, v.z * 0.22, 1, 1.4, 3, 2.6, 0.5, 1.1); for (let i = 0; i < (F.low ? 3 : 7); i++) { const a = rnd() * TAU, q = X.r * 0.7 * Math.sqrt(rnd()); FP.bit(ID.chip, X.x + Math.cos(a) * q, X.y - X.h * 0.2, X.z + Math.sin(a) * q, Math.cos(a) * 0.6, -0.4, Math.sin(a) * 0.6, 0.34 + 0.2 * rnd(), 2.2, SHED.snow[1][0][0], SHED.snow[1][0][1], 0.7, 6.5, 0.1, 1.6, 0, 0.1 + 0.25 * rnd()); } }
  else throwUp(X.kind, n, x + X.dx * ld, y, z + X.dz * ld, r, v.x * k, v.y * k * 0.7, v.z * k, 1.4, 1.2 + X.v * 0.045, 4.8, 1.5, 1.05, 1.1, X.v > 18 ? 1.05 : 1.5);
}
let lastCrown = -9;
/** The curtain behind a low pass: so many pieces a metre. */
let trailD = 0;
function curtain(T, s, dt) {
  const X = T.pass, k = X.kind; if (X.k < 0.05 || k === 'water' || k === 'cloud') { trailD = 0; return; } const p = s.p, P = p.pos, v = p.vel, h = Math.hypot(v.x, v.z) || 1, fx = v.x / h, fz = v.z / h;
  let kind = k === 'leaf' ? T.crown.kind && s.clock - T.crown.t < 20 && !T.crown.snow ? T.crown.kind : leafHere(T, P) : k === 'path' ? 'sand' : k; if (kind === 'bamboo') kind = 'grass';
  trailD += h * dt; const each = (k === 'leaf' ? 0.42 : k === 'snow' ? 0.55 : k === 'grass' ? 1.15 : 0.9) * (F.low ? 2.4 : F.q === 1 ? 1.4 : 1) * (h > 30 ? 1.35 : 1); let n = 0; const fast = smooth(20, 44, h), y = T.floor.y + lift(P.x, P.z, T.floor.y);
  while (trailD > each && n < 6) { trailD -= each; n++; const S = shed(kind), sd = rnd() < 0.5 ? -1 : 1, q = 0.35 + (0.9 + 1.3 * fast) * rnd(), c = S[1][(rnd() * 3) | 0], u = rnd() * h * dt - fast * 5 * rnd(), kv = 0.2 + fast * (0.35 + 0.45 * rnd());
    FP.bit(ID[S[0][(rnd() * 3) | 0]], P.x - fx * (0.9 + u) + fz * sd * q, y + 0.12, P.z - fz * (0.9 + u) - fx * sd * q, v.x * kv + fz * sd * (0.8 + (1.4 + 2.2 * fast) * rnd()), (k === 'leaf' ? 3.4 : 2.3) * (0.6 + 0.7 * rnd()) * (0.5 + 0.5 * X.k), v.z * kv - fx * sd * (0.8 + (1.4 + 2.2 * fast) * rnd()), S[2] * (k === 'leaf' ? 1.05 : 0.8) * (0.8 + 0.6 * rnd()), 1.8 + 1.3 * rnd(), c[0], c[1], 1.5 - 0.4 * fast, k === 'leaf' ? 2.6 : 3.4, 0.9, 7); }
}
function leafHere(T, P) { const c = T0.K.tile, i0 = Math.floor(P.x / c), j0 = Math.floor(P.z / c); let b = 'maple', bd = 1e9; for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const L = T.tiles.get((i + 4096) * 8192 + (j + 4096)); if (L) for (const f of L) if (!f.low && f.kind !== 'bamboo') { const d = (f.x - P.x) ** 2 + (f.z - P.z) ** 2; if (d < bd) { bd = d; b = f.kind; } } } return b; }
/** Through a gate: the white streamers of its rope tear loose a little and fly after her. */
function gateFlies(X) {
  const g = T0.index().gates[X.i]; if (!g) return; for (let i = 0; i < (F.low ? 5 : 11); i++) { const u = (i + 0.5) / 11 * 2 - 1, x = g.x + g.c * u * g.w * 0.92, z = g.z - g.n * u * g.w * 0.92; FP.bit(i % 3 ? ID.slip : ID.wflag, x, g.y + g.h * 0.86, z, X.dx * (5 + 4 * rnd()), 1.2 + 1.6 * rnd(), X.dz * (5 + 4 * rnd()), 0.15 + 0.07 * rnd(), 2.2 + rnd(), WHITE, i % 3 ? WHITE : VERM, 1.7, 2.2, 1.1, 8); }
}

// ================================================================== the butterfly on her hat, the fireflies round her
const bug = [], MB = 9; for (let i = 0; i < MB; i++) bug.push({ x: 0, y: 0, z: 0, on: false }); let flyK = 0; const HAT = { x: 0, y: 0, z: 0 };
const HP = [0, 0, 0];
/** The crown of her hat, from her figure as it is posed (WB.actors.traveller). */
function hatTop(s, out) {
  const A = WB.actors, P = s.p.pos, k = s.touch.rest.k, f = A && A.traveller && A.traveller.fig, CK = WB.charkit;
  if (f && CK && CK.bonePoint && f.type && f.type.nameIdx && f.type.nameIdx.hat !== undefined) { const i = f.type.nameIdx.hat - CK.NBODY, a = i >= 0 && f.type.bones && f.type.bones[i] ? f.type.bones[i].at : null; if (!a) return hatGuess(P, k, out); CK.bonePoint(f, 'hat', a[0], a[1] + 0.15, a[2], HP); if (Math.abs(HP[0] - P.x) + Math.abs(HP[1] - P.y) + Math.abs(HP[2] - P.z) < 6) { out.x = HP[0]; out.y = HP[1]; out.z = HP[2]; return out; } }
  return hatGuess(P, k, out);
}
function hatGuess(P, k, out) { out.x = P.x; out.y = P.y + 0.74 - 0.52 * k; out.z = P.z; return out; }
const BFLY = [P3(CO.TOUCH.fly), P3(CO.TOUCH.flyD), P3(CO.TOUCH.flyI)];
function butterfly(s, T, t) {
  const k = T.hat.fly; flyK += (k - flyK) * Math.min(1, F.dt * 3); if (flyK < 0.02) return; const h = hatTop(s, HAT), sit = smooth(0.72, 0.98, flyK), w = 1 - sit, yaw = s.p.yaw + 0.7 + w * t * 1.6;
  const x = h.x + Math.sin(t * 1.7) * 1.3 * w, y = h.y + 0.035 + w * (0.9 + 0.35 * Math.sin(t * 2.9)), z = h.z + Math.cos(t * 1.37) * 1.3 * w, op = sit > 0.9 ? 0.75 + 0.62 * Math.sin(t * 1.3) * Math.sin(t * 0.41) : 0.55 + 0.8 * Math.sin(t * 17);
  const c = Math.cos(yaw), n = Math.sin(yaw), s0 = 0.19 * smooth(0.02, 0.3, flyK); FP.basis(c, 0, -n, 0, 1, 0, n, 0, c); pen.paper(BFLY[0], BFLY[1], WHITE, 0.05, 0.4); // x right · y up · z forward
  for (const sd of [1, -1]) { pen.at(x, y, z, s0, sd < 0); pen.hinge(0, 0, 0, 0, 0, 1, Math.max(-0.1, op)); pen.tri(0, 0.03, 0.18, 1.0, 0, 0.92, 0.22, 0, 1.02, 6, 1, 0); pen.tri(0, 0.03, 0.18, 0.92, 0, 0.08, 1.0, 0, 0.92, 2, 0.94, 0); pen.tri(0, 0.03, -0.1, 0.62, 0, -0.72, 0.78, 0, -0.06, 7, 0.9, 1); }
  pen.paper(BFLY[2], BFLY[2], BFLY[2], 0, 0); pen.at(x, y, z, s0); pen.tri(-0.07, 0.05, 0.5, 0.07, 0.05, 0.5, 0, 0.05, -0.55, 0, 1, 0); pen.tri(-0.02, 0.06, 0.5, 0.02, 0.06, 0.5, -0.26, 0.16, 0.95, 0, 1, 0); pen.tri(-0.02, 0.06, 0.5, 0.02, 0.06, 0.5, 0.26, 0.16, 0.95, 0, 1, 0);
}
const BUG = C('b_firefly'), BUGD = C('b_fireflyD');
function fireflies(s, T, t, frame) {
  const k = T.hat.glow; if (k < 0.02) { if (bug[0].on) for (const b of bug) b.on = false; return; } const P = s.p.pos, n = F.low ? 5 : MB;
  for (let i = 0; i < n; i++) {
    const b = bug[i], ph = i * 2.399, r = 1.1 + 0.16 * i + 5 * (1 - k), a = t * (0.22 + 0.05 * (i % 3)) * (i & 1 ? 1 : -1) + ph, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, y = P.y - 0.35 + 0.5 * Math.sin(t * 0.7 + ph * 2) + 0.12 * i;
    if (!b.on) { b.on = true; b.x = P.x + Math.cos(ph) * 9; b.y = P.y + 1.5; b.z = P.z + Math.sin(ph) * 9; } const e = Math.min(1, F.dt * 0.9); b.x += (x - b.x) * e; b.y += (y - b.y) * e; b.z += (z - b.z) * e;
    const d = Math.hypot(b.x - F.eye[0], b.y - F.eye[1], b.z - F.eye[2]), bl = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.9 + ph * 3), 2); FP.faceEye(b.x, b.y, b.z, 0.35 * Math.sin(t * 1.7 + ph)); FP.put(ID.firefly, b.x, b.y, b.z, Math.max(0.078, d * F.px * 3) * smooth(0, 0.3, k) * smooth(0.8, 2, d), BUG, i & 1 ? BUGD : WHITE, 0.55 * Math.sin(t * 15 + i), bl);
  }
  frame.addLight(P.x, P.y + 0.3, P.z, 0.55 * k, 0.5 * k, 0.16 * k, 5);
}

// ================================================================== the things she leaves
const VSL = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;     // paper, shade in the fold
layout(location=3) in vec2 aUv;      // x part: 0 still · 1 turns about z (the wheel) · 2 hangs · 3 a wing · 4 glows · y the wing's side or 1 thin sheet
layout(location=4) in vec4 aI0;      // xyz, yaw
layout(location=5) in vec4 aI1;      // size · s since it was folded (99 = long ago) · s since it answered · seed
uniform float uKind;                 // THINGS: 0 boat 1 lamp 2 wheel 3 hare 4 slip 5 cat 6 crane
out vec3 vP; flat out vec3 vN; out vec4 vCol; flat out vec2 vKind;
void turn(inout vec3 p, inout vec3 n, vec3 pv, vec3 ax, float a) { float c = cos(a), s = sin(a); vec3 d = p - pv; p = pv + d * c + cross(ax, d) * s + ax * dot(ax, d) * (1.0 - c); n = n * c + cross(ax, n) * s + ax * dot(ax, n) * (1.0 - c); }
void main() {
  vec3 p = aPos, n = aNrm; float t = uTime.x, part = floor(aUv.x + 0.5), born = aI1.y, ans = aI1.z, sd = aI1.w, k = exp(-ans * 1.7) * step(0.0, ans);
  if (part == 1.0) turn(p, n, vec3(0.0, 0.80, 0.0), vec3(0.0, 0.0, 1.0), -t * (0.5 + 1.5 * uWind.z) - sd * 6.0 - 9.0 * (1.0 - exp(-ans * 1.1)) * step(ans, 20.0));
  if (part == 3.0) turn(p, n, vec3(0.0, 0.17, 0.0), vec3(0.0, 0.0, 1.0), aUv.y * (0.10 * sin(t * 1.3 + sd * 6.0) + 0.7 * k * sin(ans * 17.0)));
  float sway = 0.12 * sin(t * 1.4 + sd * 6.0) + 0.05 * sin(t * 2.3 + sd * 9.0) + 0.7 * k * sin(ans * 6.0);
  if (part == 2.0) { turn(p, n, vec3(0.0), vec3(1.0, 0.0, 0.0), sway + 0.15 * uWind.z); turn(p, n, vec3(0.0), vec3(0.0, 1.0, 0.0), 0.5 * sin(t * 0.9 + sd * 5.0)); }
  // it stands up out of the sheet when it has just been folded: past the mark and back, twice
  float u = clamp((born - 0.05) / 0.9, 0.0, 1.0), grow = born > 20.0 ? 1.0 : 1.0 - exp(-7.0 * u) * cos(11.0 * u); p.y *= mix(0.06, 1.0, grow); p.xz *= mix(1.25, 1.0, smoothstep(0.0, 0.6, u));
  if (uKind > 2.5 && uKind < 6.5 && uKind != 4.0) { float hop = abs(sin(min(ans * 6.3, 6.2832))) * step(ans, 1.0); p.y += 0.16 * hop; turn(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), 0.16 * k * sin(ans * 13.0)); }
  float c = cos(aI0.w), s = sin(aI0.w); vec3 base = aI0.xyz;
  if (uKind < 0.5 || (uKind < 1.5 && sd < 0.0)) { float r = 0.07 * sin(t * 1.1 + sd * 6.0) + 0.3 * k * sin(ans * 7.0), q = 0.05 * sin(t * 0.83 + sd * 9.0); turn(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), r); turn(p, n, vec3(0.0), vec3(1.0, 0.0, 0.0), q); base.y += 0.035 * sin(t * 1.3 + sd * 4.0) - 0.03; }
  vec3 wp = base + aI1.x * vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vP = wp; vN = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z); vCol = aCol; vKind = vec2(part, k);
  gl_Position = uPassViewProj * vec4(wp, 1.0);
}`;
const FSL = `
#ifdef SHADOW
out vec4 oColor; void main() { oColor = vec4(0.0); }
#else
#include <lighting>
#include <fog>
#include <paper>
in vec3 vP; flat in vec3 vN; in vec4 vCol; flat in vec2 vKind;
out vec4 oColor;
void main() {
  vec3 N = normalize(vN), alb = wbDye(vCol.rgb, wbSheet(wbPaperUV(vP, N) * 1.4)), em = vec3(0.0); float nt = 1.0 - wbDay();
  if (vKind.x == 4.0) em = alb * vec3(1.25, 0.86, 0.46) * (wbGlowGain() * (0.9 + 0.1 * sin(uTime.x * 6.1)) * mix(0.10 + 0.5 * vKind.y, 1.35 + 1.1 * vKind.y, nt));
  oColor = vec4(wbFog(wbShadePaper(alb, N, vP, vCol.a, 0.35, vec3(0.0)) + em, vP), 1.0);
}
#endif`;
const newM = () => ({ pos: [], nrm: [], col: [], uv: [], idx: [] }), L3 = (c) => CO.lin(c);
/** One thing: build(out, part) draws with PK sheets; part(p, side) marks what follows. */
function thing(build) {
  const M = newM(), out = PK.sheet(M), uv = []; let P = 0, S = 0; build((a, b, c, ca, cb, cc) => { const n = M.pos.length / 3; out(a, b, c, ca, cb || ca, cc || ca); for (let i = n; i < M.pos.length / 3; i++) uv.push(P, S); }, (p, s) => { P = p; S = s || 0; });
  return { pos: new Float32Array(M.pos), nrm: new Float32Array(M.nrm), col: new Float32Array(M.col), uv: new Float32Array(uv), idx: new Uint16Array(M.idx) };
}
const co = (c, k, ao) => [c[0] * k, c[1] * k, c[2] * k, ao === undefined ? 1 : ao], pale = (c, t, ao) => PK.lite(c, t, ao);
/** A sheet with two faces and a cut edge: a b c d in order, front f, reverse b; w thickness. */
function sheet(out, Q, f, r, w = 0.012, tone = 1) {
  const n = (() => { const a = Q[0], b = Q[1], c = Q[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(q[0], q[1], q[2]) || 1; return [q[0] / l * w, q[1] / l * w, q[2] / l * w]; })(), B = Q.map((p) => [p[0] - n[0], p[1] - n[1], p[2] - n[2]]), a = co(f, tone), b = co(r, 0.96 * tone, 0.92), e = pale(f, 0.7);
  for (let i = 1; i < Q.length - 1; i++) { out(Q[0], Q[i], Q[i + 1], a); out(B[0], B[i + 1], B[i], b); }
  for (let i = 0; i < Q.length; i++) { const j = (i + 1) % Q.length; out(Q[i], B[i], B[j], e); out(Q[i], B[j], Q[j], e); }
}
const TC = CO.TOUCH, [cream, vermilion, azure, gold, orange, coral, snowW, snowB, wood, jade, ink, tabby, tabbyD] = ['cream', 'vermilion', 'azure', 'gold', 'orange', 'coral', 'snow', 'snowD', 'wood', 'jade', 'ink', 'tabby', 'tabbyD'].map((k) => L3(TC[k]));
const BUILD = {
  // a boat of one sheet: two walls that meet at bow and stern, its peak between them; white outside, printed red inside
  boat(o) {
    for (const s of [1, -1]) {
      const bow = [0, 0.36, 0.62], st = [0, 0.36, -0.62], kf = [0, 0, 0.30], kb = [0, 0, -0.30], g = [0.24 * s, 0.24, 0], c = [0.13 * s, 0.02, 0], f = (a, b, d, t, ao) => (s > 0 ? o(a, b, d, co(cream, t, ao)) : o(a, d, b, co(cream, t, ao)));
      f(bow, g, kf, 1); f(kf, g, c, 0.97, 0.92); f(kf, c, kb, 0.9, 0.8); f(c, g, kb, 0.95, 0.92); f(kb, g, st, 0.99);
      const i = (a, b, d, q, ao) => (s > 0 ? o(a, d, b, co(q, 1, ao)) : o(a, b, d, co(q, 1, ao))), h = [0.215 * s, 0.228, 0]; i([0, 0.348, 0.57], h, [0, 0.09, 0.2], coral, 0.8); i(h, [0, 0.348, -0.57], [0, 0.09, -0.2], coral, 0.8); i([0, 0.09, 0.2], h, [0, 0.09, -0.2], coral, 0.62);
      const top = [0, 0.52, 0], pk = (a, b, d, t) => (s > 0 ? o(a, b, d, co(cream, t)) : o(a, d, b, co(cream, t))); pk(top, [0.15 * s, 0.19, 0], [0, 0.15, 0.25], 1); pk(top, [0, 0.15, -0.25], [0.15 * s, 0.19, 0], 0.93);
      sheet(o, s > 0 ? [[0.245, 0.235, 0], [0, 0.36, 0.63], [0, 0.32, 0.60], [0.235, 0.195, 0]] : [[-0.245, 0.235, 0], [-0.235, 0.195, 0], [0, 0.32, 0.60], [0, 0.36, 0.63]], vermilion, vermilion, 0.01); sheet(o, s > 0 ? [[0.245, 0.235, 0], [0.235, 0.195, 0], [0, 0.32, -0.60], [0, 0.36, -0.63]] : [[-0.245, 0.235, 0], [0, 0.36, -0.63], [0, 0.32, -0.60], [-0.235, 0.195, 0]], vermilion, vermilion, 0.01);
    }
  },
  // a small night lamp: a square foot of card, four leaning panes with a cut window frame, a folded rim, a flame inside
  lamp(o, part) {
    const b = 0.21, t = 0.16, y0 = 0.06, y1 = 0.50, q = (r, y, i) => { const a = i * Math.PI / 2 + Math.PI / 4; return [Math.cos(a) * r * 1.414, y, Math.sin(a) * r * 1.414]; };
    sheet(o, [0, 3, 2, 1].map((i) => q(0.30, 0.045, i)), wood, wood, 0.045);
    for (let i = 0; i < 4; i++) { const A = q(b, y0, i), B = q(b, y0, i + 1), D = q(t, y1, i + 1), E = q(t, y1, i), m = (u, v) => [0, 1, 2].map((k) => (A[k] * (1 - u) + B[k] * u) * (1 - v) + (E[k] * (1 - u) + D[k] * u) * v), mid = m(0.5, 0.52); mid[0] *= 0.93; mid[2] *= 0.93;
      part(4); o(A, E, mid, co(gold, 1)); o(E, D, mid, co(cream, 1)); o(D, B, mid, co(gold, 0.94)); o(B, A, mid, co(orange, 1));
      part(0); const w = 1.03, bar = (u0, v0, u1, v1, u2, v2, u3, v3) => { const z = (u, v) => { const p = m(u, v); return [p[0] * w, p[1], p[2] * w]; }; sheet(o, [z(u0, v0), z(u3, v3), z(u2, v2), z(u1, v1)], vermilion, vermilion, 0.012); }; bar(-0.03, 0, 0.07, 0, 0.07, 1, -0.03, 1); bar(0.93, 0, 1.03, 0, 1.03, 1, 0.93, 1); bar(0.07, 0, 0.93, 0, 0.93, 0.08, 0.07, 0.08); bar(0.07, 0.91, 0.93, 0.91, 0.93, 1.02, 0.07, 1.02); }
    part(4); PK.gem(o, [0, 0.5, 0], [0.09, 0.03, 0.09], 4, [orange, gold, cream].map((c) => c.slice(0, 3)), {});
    part(0); PK.leaf(o, [0, 0.54, -0.1], [0, 0.10, 0.2], [0, 0, -1], 0.03, 0.2, vermilion);
  },
  // a pinwheel on a stick: four vanes folded in from the corners of one square, a second colour on their reverse
  wheel(o, part) {
    PK.prism(o, [[0, -0.05, -0.03], [0, 0.45, -0.03], [0, 0.84, -0.03]], 0.016, 0.012, 4, wood); part(1); const R = 0.34, c = [0, 0.80, 0];
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3, D = (an, r, z) => [c[0] + Math.cos(an) * r, c[1] + Math.sin(an) * r, z], P = D(a, R, 0.01), E = D(a + 0.785, R * 0.72, 0.13), H = D(a + 0.4, 0.03, 0.10), M = D(a + 1.25, R * 0.62, 0.02), O = [c[0], c[1], 0.0], f = [vermilion, gold, azure, jade][i], b = [cream, coral, cream, gold][i];
      sheet(o, [O, P, E], f, b, 0.008); sheet(o, [H, P, E], b, f, 0.008, 0.98); sheet(o, [O, E, M], f, b, 0.008, 0.9); }
    PK.gem(o, [c[0], c[1], 0.12], [0.035, 0.035, 0.03], 5, [vermilion, vermilion, gold], {});
  },
  // a snow hare: crouched, one folded wedge of a back, a head, two ears laid back
  hare(o) {
    const T = (a, b, c, k, ao) => o(a, b, c, co(snowW, k, ao)), U = (a, b, c, k, ao) => o(a, b, c, co(snowB, k, ao)); const top = [0, 0.33, -0.06], ch = [0, 0.16, 0.25], tail = [0, 0.13, -0.36], nose = [0, 0.27, 0.42], br = [0, 0.37, 0.25];
    for (const s of [1, -1]) { const f = (a, b, c, k, ao, q) => (s > 0 ? (q ? U : T)(a, b, c, k, ao) : (q ? U : T)(a, c, b, k, ao)), hip = [0.19 * s, 0.10, -0.17], sh = [0.13 * s, 0.10, 0.17], fb = [0.17 * s, 0, -0.24], ff = [0.12 * s, 0, 0.24], cheek = [0.085 * s, 0.26, 0.28];
      f(top, hip, tail, 1); f(top, sh, hip, 0.97); f(top, br, sh, 0.99); f(tail, hip, fb, 0.93, 0.85, 1); f(hip, sh, ff, 0.96, 0.85); f(hip, ff, fb, 0.92, 0.72, 1); f(br, cheek, sh, 0.96); f(br, nose, cheek, 1); f(nose, ch, cheek, 0.93, 0.85, 1); f(cheek, ch, sh, 0.92, 0.8, 1); f(sh, ch, ff, 0.95, 0.8);
      const e0 = [0.03 * s, 0.355, 0.24], e1 = [0.09 * s, 0.345, 0.19]; sheet(o, s > 0 ? [e0, e1, [0.14, 0.56, 0.0], [0.07, 0.58, 0.02]] : [e0, [-0.07, 0.58, 0.02], [-0.14, 0.56, 0.0], e1], snowW, coral, 0.012); f([0.088 * s, 0.30, 0.31], [0.070 * s, 0.325, 0.33], [0.060 * s, 0.295, 0.36], 1, 1); o([0.0865 * s, 0.300, 0.305], [0.068 * s, 0.320, 0.332], [0.072 * s, 0.292, 0.345], co(ink, 1)); o([0.0865 * s, 0.300, 0.305], [0.072 * s, 0.292, 0.345], [0.068 * s, 0.320, 0.332], co(ink, 1)); }
    PK.ball(o, [0, 0.16, -0.38], [0.055, 0.055, 0.055], [snowW, snowW, snowB], { ao: 0.9 });
  },
  // a slip on a thread, tied to the branch: a wish, three strokes on it, a small knot under it
  slip(o, part) {
    part(2); sheet(o, [[-0.006, 0, 0], [-0.006, -0.24, 0], [0.006, -0.24, 0], [0.006, 0, 0]], vermilion, vermilion, 0.01); const w = 0.085, f = vermilion, Q = (y0, y1, z0, z1, k) => sheet(o, [[-w, y0, z0], [-w, y1, z1], [w, y1, z1], [w, y0, z0]], f, cream, 0.009, k); Q(-0.24, -0.45, 0, 0.018, 1); Q(-0.45, -0.66, 0.018, 0, 0.93); Q(-0.66, -0.84, 0, 0.02, 1);
    for (const [y, h] of [[-0.35, 0.05], [-0.46, 0.035], [-0.58, 0.06]]) o([-h, y, 0.027], [h, y - 0.045, 0.027], [h * 0.9, y + 0.0, 0.027], co(gold, 1)); sheet(o, [[-0.04, -0.21, 0.01], [0, -0.17, 0.01], [0.04, -0.21, 0.01], [0, -0.25, 0.01]].reverse(), gold, gold, 0.012);
  },
  // a sitting cat of three folds: a tall wedge, a head with two ears, a strip of a tail; stripes are glued on
  cat(o) {
    const nk = [0, 0.47, 0.03], ch = [0, 0.13, 0.20], bk = [0, 0.13, -0.25];
    for (const s of [1, -1]) { const f = (a, b, c, q, k, ao) => (s > 0 ? o(a, b, c, co(q, k, ao)) : o(a, c, b, co(q, k, ao))), hip = [0.18 * s, 0.0, -0.18], pw = [0.10 * s, 0, 0.20], sh = [0.125 * s, 0.29, 0.05];
      f(nk, hip, bk, tabby, 0.98); f(nk, sh, hip, tabby, 1); f(bk, hip, [0, 0, -0.22], tabbyD, 0.95, 0.8); f(nk, ch, sh, cream, 1); f(sh, ch, pw, cream, 0.95, 0.85); f(sh, pw, hip, tabby, 0.93, 0.8); f(ch, [0, 0, 0.2], pw, cream, 0.9, 0.75);
      const Y = -0.085, br = [0, 0.60 + Y, 0.06], tp = [0.08 * s, 0.57 + Y, 0.05], ck = [0.135 * s, 0.47 + Y, 0.07], ns = [0, 0.475 + Y, 0.215], jn = [0, 0.385 + Y, 0.14], bh = [0, 0.46 + Y, -0.09]; f(br, ns, tp, tabby, 1); f(tp, ns, ck, tabby, 0.97); f(ck, ns, jn, cream, 1); f(br, tp, bh, tabby, 0.95); f(tp, ck, bh, tabby, 0.92); f(ck, jn, bh, tabbyD, 0.9, 0.75);
      sheet(o, s > 0 ? [[0.03, 0.585 + Y, 0.065], [0.115, 0.53 + Y, 0.06], [0.11, 0.71 + Y, 0.03]] : [[-0.03, 0.585 + Y, 0.065], [-0.11, 0.71 + Y, 0.03], [-0.115, 0.53 + Y, 0.06]], tabby, coral, 0.014); f([0.045 * s, 0.527 + Y, 0.155], [0.090 * s, 0.520 + Y, 0.118], [0.066 * s, 0.492 + Y, 0.150], ink, 1);
      f([0.075 * s, 0.40, -0.012], [0.132 * s, 0.20, -0.055], [0.10 * s, 0.26, -0.10], tabbyD, 1); f([0.095 * s, 0.26, -0.035], [0.160 * s, 0.07, -0.13], [0.13 * s, 0.12, -0.16], tabbyD, 1); }
    PK.strip && sheet(o, [[0.02, 0.03, -0.24], [0.24, 0.03, -0.20], [0.30, 0.035, 0.0], [0.24, 0.035, 0.0], [0.19, 0.03, -0.14], [0.02, 0.03, -0.17]].reverse(), tabby, tabbyD, 0.03); sheet(o, [[0.30, 0.036, 0.0], [0.24, 0.036, 0.0], [0.235, 0.036, 0.09], [0.275, 0.036, 0.10]], cream, cream, 0.031);
  },
  // the crane: body, neck and tail of narrow double sheets, two wings on their creases
  crane(o, part) {
    for (const s of [1, -1]) { const f = (a, b, c, k, ao, q) => (s > 0 ? o(a, b, c, co(q || cream, k, ao)) : o(a, c, b, co(q || cream, k, ao))), r = [0.115 * s, 0.10, 0], t = [0, 0.25, 0], F0 = [0, 0.05, 0.17], B0 = [0, 0.05, -0.17];
      f(t, F0, r, 1); f(t, r, B0, 0.95); f(r, F0, [0, 0, 0], 0.88, 0.7); f(r, [0, 0, 0], B0, 0.86, 0.7);
      f([0, 0.13, 0.12], [0, 0.50, 0.40], [0.035 * s, 0.07, 0.14], 0.98); f([0, 0.50, 0.40], [0, 0.42, 0.40], [0.035 * s, 0.07, 0.14], 0.93); f([0, 0.50, 0.40], [0.022 * s, 0.435, 0.45], [0, 0.42, 0.40], 1, 1, vermilion); f([0, 0.50, 0.40], [0, 0.40, 0.56], [0.022 * s, 0.435, 0.45], 1, 1, vermilion); f([0, 0.12, -0.12], [0.035 * s, 0.07, -0.14], [0, 0.46, -0.48], 0.97);
      part(3, s); const w = (Q, k) => sheet(o, s > 0 ? Q : Q.map((p) => [-p[0], p[1], p[2]]).reverse(), cream, azure, 0.012, k); w([[0.01, 0.17, 0.17], [0.27, 0.30, 0.15], [0.29, 0.31, -0.03], [0.01, 0.18, -0.17]], 1); w([[0.27, 0.30, 0.15], [0.57, 0.54, -0.05], [0.29, 0.31, -0.03]], 0.94); part(0); }
  },
};
/** A seat of the world: a round cushion of twelve gores on a mat, a paper parasol leaning over it from behind, a small lamp under its rim. z = the way it looks. */
BUILD.seat = (o, part) => {
  const N = 12, at = (r, y, i, n = N, ox = 0, oz = 0) => { const a = i / n * TAU; return [ox + Math.cos(a) * r, y, oz + Math.sin(a) * r]; }, indigo = L3(TC.indigo), ring = (n, f) => { for (let i = 0; i < n; i++) f(i, i + 1); };
  sheet(o, Array.from({ length: N }, (_, i) => at(0.68, 0.035, -i - 0.5)), cream, wood, 0.03);
  ring(N, (i, j) => { const c = i & 1 ? indigo : azure, m = [0, 0.135, 0], p0 = at(0.33, 0.185, i), p1 = at(0.33, 0.185, j), q0 = at(0.475, 0.115, i), q1 = at(0.475, 0.115, j), r0 = at(0.41, 0.036, i), r1 = at(0.41, 0.036, j); o(m, p1, p0, co(c, 1, 0.9), co(c, 1), co(c, 1)); o(p0, p1, q1, co(c, 0.97)); o(p0, q1, q0, co(c, 0.97)); o(q0, q1, r1, co(gold, 0.95), co(gold, 0.95), co(gold, 0.8, 0.6)); o(q0, r1, r0, co(gold, 0.95), co(gold, 0.8, 0.6), co(gold, 0.8, 0.6)); });
  PK.gem(o, [0, 0.15, 0], [0.05, 0.03, 0.05], 6, [gold, gold, cream], {});
  const X = -0.98, Z = -0.62, lx = 0.34, lz = 0.22, H = 2.34, G = 16; PK.prism(o, [[X, 0, Z], [X + lx * 0.5, H * 0.5, Z + lz * 0.5], [X + lx, H, Z + lz]], 0.028, 0.02, 6, wood);
  const ax = X + lx, az = Z + lz, P = (r, i) => { const a = i / G * TAU, y = H + 0.06 - 0.36 * r / 1.36 - (i & 1 ? 0.05 * r : 0), x = Math.cos(a) * r, z = Math.sin(a) * r; return [ax + x, y - 0.13 * (x * 0.8 + z * 0.55), az + z]; };
  ring(G, (i, j) => { const e = i & 1 ? 0.9 : 1, tip = [ax, H + 0.08, az]; o(tip, P(0.62, j), P(0.62, i), co(vermilion, e)); o(tip, P(0.62, i), P(0.62, j), co(coral, 0.8 * e, 0.7));
    for (const [a, b, c, d] of [[0.62, 0.84, cream, cream], [0.84, 1.36, vermilion, coral]]) { o(P(a, i), P(a, j), P(b, j), co(c, e)); o(P(a, i), P(b, j), P(b, i), co(c, e)); o(P(a, i), P(b, j), P(a, j), co(d, 0.8 * e, 0.7)); o(P(a, i), P(b, i), P(b, j), co(d, 0.8 * e, 0.75)); }
    const u = P(1.36, i), v = P(1.36, j), dn = (q) => [q[0], q[1] - 0.05, q[2]]; o(u, v, dn(v), co(gold, 1)); o(u, dn(v), dn(u), co(gold, 1)); o(u, dn(v), v, co(gold, 0.85)); o(u, dn(u), dn(v), co(gold, 0.85)); });
  PK.gem(o, [ax, H + 0.12, az], [0.05, 0.07, 0.05], 6, [gold, gold, wood], {});
  const h = P(1.2, 1), L = [h[0], h[1] - 0.36, h[2]]; sheet(o, [[h[0] - 0.006, h[1], h[2]], [h[0] - 0.006, h[1] - 0.24, h[2]], [h[0] + 0.006, h[1] - 0.24, h[2]], [h[0] + 0.006, h[1], h[2]]], wood, wood, 0.008); part(4); PK.gem(o, L, [0.105, 0.135, 0.105], 8, [gold, cream, orange], {}); part(0);
};
const SIZE = { boat: 0.95, lamp: 0.95, wheel: 1.05, hare: 1.05, slip: 1.0, cat: 1.0, crane: 0.85 }, SEEN = 190;
const NTH = 26, mesh = {}, inst = {}, cntL = {}, shaL = {}, dat = new Float32Array(NTH * 8), KINDS = T0.THINGS.concat('seat'), sdat = new Float32Array(11 * 8); let g = null;
function seatState(frame) {
  const L = T0.seats(), E = F.eye; let n = 0, ns = 0; cntL.seat = shaL.seat = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < L.length; i++) {
    const o = L[i], dx = o.x - E[0], dy = o.y - E[1], dz = o.z - E[2], d2 = dx * dx + dy * dy + dz * dz, near = d2 < 45 * 45; if ((pass === 0) !== near || d2 > 420 * 420 || o.y < -900) continue; if (!frame.cullSphere(o.x, o.y + 1.2, o.z, 2.4) && !near) continue;
    const q = n++ * 8, d = Math.sqrt(d2); sdat[q] = o.x; sdat[q + 1] = o.y + (o.lift === undefined ? (o.lift = lift(o.x, o.z, o.y)) : o.lift) + 0.01; sdat[q + 2] = o.z; sdat[q + 3] = o.yaw; sdat[q + 4] = 1 + 0.6 * smooth(40, 260, d); sdat[q + 5] = sdat[q + 6] = 99; sdat[q + 7] = 0.5; if (near) ns = n;
    if (near && F.night > 0.25 && d < 40) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); frame.addLight(o.x + c * 0.45 + s * 0.1, o.y + 1.65, o.z - s * 0.45 + c * 0.1, 1.9 * F.night, 1.2 * F.night, 0.5 * F.night, 6.5); }
  }
  cntL.seat = n; shaL.seat = ns; if (n) inst.seat.update(sdat, n);
}
function leftState(s, T, frame) {
  for (const k of T0.THINGS) cntL[k] = shaL[k] = 0; if (!T.left.length) return; let lights = 0; const E = F.eye;
  for (const k of T0.THINGS) {
    let n = 0, ns = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < T.left.length && n < NTH; i++) { // the near ones first: they cast a shadow
      const o = T.left[i]; if (o.k !== k) continue; const d = Math.hypot(o.x - E[0], o.y - E[1], o.z - E[2]), near = d < 34; if ((pass === 0) !== near || d > SEEN) continue; if (pass && !frame.cullSphere(o.x, o.y + 0.3, o.z, 1)) continue;
      const q = n * 8, rise = o.w === 0 ? lift(o.x, o.z, o.y) : 0, big = 1 + 0.5 * smooth(18, 70, d), born = o.born ? s.clock - o.born : 99; dat[q] = o.x; dat[q + 1] = o.y + rise; dat[q + 2] = o.z; dat[q + 3] = k === 'wheel' ? Math.atan2(-frame.env.windDir[0], -frame.env.windDir[1]) : o.yaw; dat[q + 4] = SIZE[k] * big; dat[q + 5] = Math.min(99, Math.max(0, born)); dat[q + 6] = Math.min(99, Math.max(0, s.clock - o.t)); const sd = 0.05 + ((o.id * 0.618) % 0.9); dat[q + 7] = o.w === 1 ? -sd : sd; n++; if (near) ns = n;
      if (k === 'lamp' && d < 60 && lights < 2 && F.night > 0.25) { lights++; const f = F.night * (0.9 + 0.1 * Math.sin(F.t * 5 + o.id)); frame.addLight(o.x, o.y + 0.45, o.z, 2.4 * f, 1.5 * f, 0.62 * f, 7); }
    }
    cntL[k] = n; shaL[k] = ns; if (n) inst[k].update(dat, n);
  }
}
function drawLeft(shadow) {
  let on = null; for (let i = 0; i < KINDS.length; i++) { const k = KINDS[i], n = shadow ? shaL[k] : cntL[k]; if (!n) continue; if (!on) { on = g.program('touch.left', VSL, FSL, { defines: { SHADOW: shadow } }); on.use(); g.state({ cull: 'none' }); } on.set('uKind', i); mesh[k].draw(n); }
  if (on) g.state(g.OPAQUE);
}

// ================================================================== prints
const VSP = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
layout(location=4) in vec4 aI0;      // xyz yaw
layout(location=5) in vec4 aI1;      // kind 0 snow 1 sand 2 wet · how much of it is left · size · slope along
out vec4 vC; flat out float vK;
void main() { float c = cos(aI0.w), s = sin(aI0.w); vec3 p = aPos * aI1.z, wp = aI0.xyz + vec3(c * p.x + s * p.z, p.y + aI1.w * p.z, -s * p.x + c * p.z); vC = vec4(aCol.rgb, aI1.y); vK = aI1.x; gl_Position = uPassViewProj * vec4(wp, 1.0); }`;
const FSP = `
#include <frame>
in vec4 vC; flat in float vK;
out vec4 oColor;
void main() { vec3 m = vK < 0.5 ? mix(vec3(0.38, 0.50, 0.76), vec3(0.66, 0.76, 0.93), vC.r) : vK < 1.5 ? mix(vec3(0.50, 0.40, 0.31), vec3(0.76, 0.68, 0.58), vC.r) : vec3(0.72, 0.75, 0.80); oColor = vec4(mix(vec3(1.0), m, vC.a), 1.0); }`;
/** The sole of a folded shoe, dented into the sheet: toe and heel, the far wall of the dent in the shade. */
function soleMesh() {
  const M = newM(), out = PK.sheet(M), put = (O) => { let x = 0, z = 0; for (const p of O) { x += p[0]; z += p[1]; } x /= O.length; z /= O.length; for (let i = 0; i < O.length; i++) { const p = O[i], q = O[(i + 1) % O.length], w = (p[0] + q[0]) / 2 - x > 0.004 ? 1 : 0; out([x, 0, z], [q[0], 0, q[1]], [p[0], 0, p[1]], [w, 0, 0, 1], [w, 0, 0, 1], [w, 0, 0, 1]); } };
  put([[-0.05, 0.0], [-0.062, 0.09], [-0.03, 0.17], [0.025, 0.17], [0.055, 0.09], [0.045, 0.0]]); put([[-0.04, -0.13], [-0.042, -0.05], [0.04, -0.05], [0.038, -0.13], [0, -0.155]]);
  return { pos: new Float32Array(M.pos), nrm: new Float32Array(M.nrm), col: new Float32Array(M.col), idx: new Uint16Array(M.idx) };
}
let printN = 0, printSeen = -1; const pd = new Float32Array(64 * 8);
function printState(s, T) {
  printN = 0; if (F.low || !T.np) return; const A = T.prints, E = F.eye, L = T0.K.printLife;
  for (let i = Math.max(0, T.np - T0.NP); i < T.np; i++) { const o = (i % T0.NP) * T0.PS, a = s.clock - A[o + 5], life = A[o + 4] > 1.5 ? 9 : L; if (!(a >= 0 && a < life)) continue; const d = Math.hypot(A[o] - E[0], A[o + 1] - E[1], A[o + 2] - E[2]); if (d > 42) continue; const q = printN++ * 8, x = A[o], z = A[o + 2], y = A[o + 1]; pd[q] = x; pd[q + 1] = y + lift(x, z, y) + 0.022; pd[q + 2] = z; pd[q + 3] = A[o + 3]; pd[q + 4] = A[o + 4]; pd[q + 5] = 0.9 * smooth(0, 0.35, (life - a) / life) * (1 - smooth(26, 42, d)); pd[q + 6] = 1.4; pd[q + 7] = 0; }
  if (printN) inst.print.update(pd, printN);
}

// ================================================================== the frame
let last = null; const seen = { clap: 0, crown: 0, land: 0, gate: 0, bloom: 0, street: 0 }, cost = { ms: 0 }; let restOn = false;
function shell(on) { if (on === restOn || typeof document === 'undefined' || !document.body) return; restOn = on; document.body.classList.toggle('tch-rest', on); }
function update(frame) {
  const s = frame.sim, T = s && s.touch; lampN = 0; printN = 0; if (!T) { shell(false); return; } const t0 = performance.now(); FP.begin(frame);
  if (T !== last) { last = T; seen.clap = T.clap.n; seen.crown = T.crown.n; seen.land = T.land.n; seen.gate = T.gate.n; seen.bloom = T.bloom.n; seen.street = T.street.n; for (const R of RG) R.r = 0; }
  const quiet = s.phase !== 'explore'; lampState(T, s.clock); groundState(s, T);
  if (seen.clap !== T.clap.n) { seen.clap = T.clap.n; if (!quiet) clapAt(T.clap, T); }
  if (seen.crown !== T.crown.n) { seen.crown = T.crown.n; if (!quiet) crownShed(T.crown, s); }
  if (seen.land !== T.land.n) { seen.land = T.land.n; const X = T.land, k = X.kind; if (!quiet && (k === 'leaf' || k === 'snow' || k === 'sand' || k === 'grass')) throwUp(k === 'leaf' ? leafHere(T, s.p.pos) : k, k === 'grass' ? 4 : k === 'leaf' ? 14 : 8, X.x, X.y + 0.2, X.z, 0.7, 0, 0, 0, 2.6, 2.2, 1.9, 3.6, 0.7, 0.8); /* the ring of a landing is fx-moments.js: here only what lies on that ground */ }
  if (seen.gate !== T.gate.n) { seen.gate = T.gate.n; if (!quiet) gateFlies(T.gate); }
  if (seen.bloom !== T.bloom.n) { seen.bloom = T.bloom.n; const X = T.bloom; if (!quiet) throwUp('flower', 5, X.x, X.y + 0.45, X.z, 0.3, s.p.vel.x * 0.14, 0, s.p.vel.z * 0.14, 1.9, 0.9, 1.8, 2.4, 0.8, 0.9); }
  if (demoing) demoStep(s); ring(RG[0]); ring(RG[1]); if (!quiet) { curtain(T, s, F.dt); butterfly(s, T, F.t); fireflies(s, T, F.t, frame); }
  // the lamp she brushed last lights the wall beside it
  if (lampN && F.night > 0.2) { const o = ((T.nl - 1 + 8) % 8), a = lampU[o * 4 + 3]; if (T.nl && a >= 0 && a < 1.6) { const k = Math.exp(-a * 2.2) * F.night; frame.addLight(lampU[o * 4], lampU[o * 4 + 1], lampU[o * 4 + 2], 1.3 * k, 0.8 * k, 0.36 * k, 6.5); } }
  printState(s, T); leftState(s, T, frame); seatState(frame); shell(T.rest.k > 0.35 && T.rest.on);
  cost.ms = cost.ms * 0.95 + (performance.now() - t0) * 0.05;
}
V.addModule({
  name: 'touch', slot: 'touch', order: 47,
  init(gg) {
    g = gg; FP.init(g); const L4 = () => [{ loc: 4, size: 4 }, { loc: 5, size: 4 }];
    for (const k of KINDS) { inst[k] = g.instances(L4(), NTH); mesh[k] = g.mesh(thing(BUILD[k]), { instances: inst[k] }); cntL[k] = shaL[k] = 0; }
    inst.print = g.instances(L4(), 64); mesh.print = g.mesh(soleMesh(), { instances: inst.print });
    for (const sh of [false, true]) g.program('touch.left', VSL, FSL, { defines: { SHADOW: sh } }); g.program('touch.print', VSP, FSP); T0.index(); last = null; // compiled and counted while the title stands
  },
  update,
  shadow(pass) { if (pass.cascade === 0) drawLeft(true); },
  opaque() { drawLeft(false); },
  transparent(pass) {
    if (printN) { const P = g.program('touch.print', VSP, FSP); P.use(); g.state({ blend: 'mul', depthWrite: false, depthTest: true, cull: 'none' }); mesh.print.draw(printN); g.state({ blend: 'premul', depthWrite: false }); }
    FP.flush(pass.frame);
  },
  dispose() { for (const k in mesh) { mesh[k].dispose(); delete mesh[k]; } for (const k in inst) { inst[k].dispose(); delete inst[k]; } },
});
/** Dev and tour: 'run' {sec, inp, first: {inp, sec}} runs the rules on without drawing · 'lamps' {n} the nearest n in a held swing · 'clap' {on, at: s after it, held} ·
    'crown' {kind, every s} · 'pass' {kind, every s} about her, 'off'. */
let demoing = null;
function demo(kind, o = {}) {
  const s = V.frame && V.frame.sim || WB.game && WB.game.sim(), T = s && s.touch; demoing = null; if (!T || kind === 'off') { for (const R of RG) R.hold = 0; return; } const P = s.p.pos;
  if (kind === 'clap') { Object.assign(T.clap, { x: P.x, y: P.y, z: P.z, on: o.on === undefined ? 2 : o.on, r: o.on === 0 ? 14 : 22, t: s.clock }); T0.debug.floorKind(s, T); clapAt(T.clap, T); RG[rgi].hold = o.at || 0.35; }
  if (kind === 'run') { const A = o.first, q = W.surface(P.x, P.z, 1e4), ice = s.frozen; s.frozen = false; if (q && !o.air) P.y = q.y + 1.05; if (A) for (let i = 0; i < (A.sec || 1) * 60; i++) { WB.sim.step(s, A.inp || {}, 1 / 60); s.events.length = 0; } for (let i = 0; i < (o.sec || 1) * 60; i++) { WB.sim.step(s, o.inp || {}, 1 / 60); s.events.length = 0; } s.frozen = ice; if (V.snapCamera) V.snapCamera(); }
  if (kind === 'things') { // all that her hands fold, in a row at home, seen from 5 m
    const G = (x, z) => W.surface(x, z, 400).y; T.left.length = 0; T0.THINGS.forEach((k, i) => { const x = 20 + i * 1.05, z = -174 + Math.sin(i * 1.7) * 0.25; T.left.push({ k, x, y: G(x, z) + (k === 'slip' ? 1.05 : 0), z, yaw: Math.PI + 0.5 - (i % 3) * 0.35, w: k === 'slip' ? 2 : 0, born: 0, t: -99, n: 0, away: false, vx: 0, vz: 0, hop: 0, hx: 0, hy: 0, hz: 0, id: i + 1 }); });
    WB.actors.lookFrom(23.2, G(23.2, -179) + 1.5, -178.6, 23.2, G(23.2, -174) + 0.35, -174, 50);
  }
  if (kind === 'lamps') { const I = T0.index(), L = []; for (let i = 0; i < I.n; i++) { const d = Math.hypot(I.x[i] - P.x, I.y[i] - P.y, I.z[i] - P.z); if (d < 26) L.push([d, i]); } L.sort((a, b) => a[0] - b[0]); demoing = { lamps: L.slice(0, Math.min(8, o.n || 6)).map((q) => q[1]), every: 0, t: -9 }; }
  if (kind === 'pass') demoing = { pass: o.kind || 'leaf', every: 0, t: -9 };
  if (kind === 'crown') demoing = { kind: o.kind || 'maple', every: o.every || 0.9, t: -9, snow: o.snow ? 1 : 0, v: o.v || 26 };
}
function demoStep(s) {
  const D = demoing; if (!D || F.t - D.t < D.every) return; D.t = F.t; const P = s.p.pos, y = s.p.yaw, T = s.touch;
  if (D.lamps) { const I = T0.index(); D.lamps.forEach((a, i) => { const q = i * T0.LS, A = T.lamps; A[q] = I.x[a]; A[q + 1] = I.y[a]; A[q + 2] = I.z[a]; A[q + 3] = s.clock - 0.26 - 0.17 * i; { const m = i & 1 ? 1.15 : -1.15, l = Math.hypot(1, m); A[q + 4] = (Math.sin(y) + Math.cos(y) * m) / l; A[q + 5] = (Math.cos(y) - Math.sin(y) * m) / l; } A[q + 6] = 1; A[q + 7] = I.kind[a]; }); T.nl = 1; return; }
  if (D.pass) { T.pass.on = true; T.pass.k = 1; T.pass.kind = D.pass; const v = s.p.vel, k = [v.x, v.z]; v.x = Math.sin(y) * 26; v.z = Math.cos(y) * 26; T.floor.y = W.surface(P.x, P.z, P.y + 1).y; curtain(T, s, Math.max(F.dt, 1 / 60)); v.x = k[0]; v.z = k[1]; return; }
  lastCrown = -9; const v = s.p.vel, k = [v.x, v.y, v.z]; v.x = Math.sin(y) * D.v; v.z = Math.cos(y) * D.v; crownShed({ x: P.x, y: P.y + 0.3, z: P.z, r: 2.6, h: 2, kind: D.kind, v: D.v, snow: D.snow, dx: Math.sin(y), dz: Math.cos(y) }, s); v.x = k[0]; v.y = k[1]; v.z = k[2]; }
/** For props.js: P is a program in use. */
/** For flora.js and litter.js: the ring of a clap (uClap) and the crown that shivers (uShake). */
const clapU = new Float32Array(8), shakeU = new Float32Array(8);
function groundState(s, T) {
  const K = T.clap, a = RG[rgi].hold > 0 ? RG[rgi].hold : s.clock - K.t, r = a * T0.K.clapV; clapU[3] = a >= 0 && K.n && r < K.r + 7 ? r : -1;
  if (clapU[3] > 0) { clapU[0] = K.x; clapU[1] = K.y; clapU[2] = K.z; clapU[4] = 3.4; clapU[5] = (K.on ? 1 : 0.7) * (1 - 0.35 * Math.min(1, r / K.r)); clapU[6] = K.r; }
  const X = T.crown, b = s.clock - X.t; shakeU[3] = 0; if (X.n && b >= 0 && b < 3.2) { shakeU[0] = X.x; shakeU[1] = X.z; shakeU[2] = b; shakeU[3] = Math.min(1.2, 0.5 + X.v / 40); shakeU[4] = X.dx; shakeU[5] = X.dz; }
}
function clapUniforms(P) { P.set('uClap', clapU); P.set('uShake', shakeU); }
function lampUniforms(P) { P.set('uTouchOn', lampN); if (lampN) P.set('uTouch', lampU); }
WB.touch3d = { demo, lampUniforms, clapUniforms, lampU, get lampN() { return lampN; }, BUILD, SHED, hatTop, stats: () => ({ ms: +cost.ms.toFixed(3), prints: printN, left: last ? last.left.length : 0 }) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
