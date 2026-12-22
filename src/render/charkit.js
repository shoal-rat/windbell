/* WB.charkit — people as cut-out dolls (docs/api/actors.md). Owner: cast.
   A figure = a skeleton (17 body joints from the WB.cast build) + rigid extra bones (hat, props) + spring chains (hems, hair, ribbons),
   posed from sim state, and a DRAWING: flat pieces of coloured paper cut along the lines between those joints (the cutter D), laid on
   each other from back to front. There is no solid body: src/render/cards.js takes the picture of a figure from the side it is seen from
   and stands it in the world as a card with a white border.
   A new person: WB.charkit.define(id, {rig(K), draw(D, f, c), motion?(f, c, st, e), bind?}) in src/render/cast/<id>.js, colours in
   WB.colour.FOLK[id]. Pure (no GL): runs in Node. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const CO = WB.colour;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ================================================================== quaternions (x, y, z, w in arrays at offset)
function qmul(o, oi, a, ai, b, bi) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = rotate v (x,y,z) by q at qi. */
function qrot(o, q, qi, x, y, z) {
  const qx = q[qi], qy = q[qi + 1], qz = q[qi + 2], qw = q[qi + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx;
}
/** Euler → quat, order yaw (Y) · pitch (X) · roll (Z). */
function qeuler(o, oi, x, y, z) {
  const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
  // qy * qx
  const ax = cy * sx, ay = sy * cx, az = -sy * sx, aw = cy * cx;
  // * qz
  o[oi] = ax * cz + ay * sz; o[oi + 1] = ay * cz - ax * sz; o[oi + 2] = aw * sz + az * cz; o[oi + 3] = aw * cz - az * sz;
}
/** Shortest rotation taking unit a to unit b → o[oi..]. */
function qarc(o, oi, ax, ay, az, bx, by, bz) {
  const d = ax * bx + ay * by + az * bz;
  if (d < -0.9999) { o[oi] = 1; o[oi + 1] = 0; o[oi + 2] = 0; o[oi + 3] = 0; return; }
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, w = 1 + d, l = Math.hypot(cx, cy, cz, w);
  o[oi] = cx / l; o[oi + 1] = cy / l; o[oi + 2] = cz / l; o[oi + 3] = w / l;
}
function qslerp(o, oi, a, ai, b, bi, t) {
  let bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  let d = a[ai] * bx + a[ai + 1] * by + a[ai + 2] * bz + a[ai + 3] * bw;
  if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let k0 = 1 - t, k1 = t;
  if (d < 0.9995) { const th = Math.acos(d), s = Math.sin(th); k0 = Math.sin((1 - t) * th) / s; k1 = Math.sin(t * th) / s; }
  o[oi] = a[ai] * k0 + bx * k1; o[oi + 1] = a[ai + 1] * k0 + by * k1; o[oi + 2] = a[ai + 2] * k0 + bz * k1; o[oi + 3] = a[ai + 3] * k0 + bw * k1;
  const l = Math.hypot(o[oi], o[oi + 1], o[oi + 2], o[oi + 3]); o[oi] /= l; o[oi + 1] /= l; o[oi + 2] /= l; o[oi + 3] /= l;
}

// ================================================================== skeleton
const BODY = ['hips', 'spine', 'chest', 'neck', 'head', 'uarmR', 'farmR', 'handR', 'uarmL', 'farmL', 'handL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL'];
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
const TAIL = [1, 2, 3, 4, -1, 6, 7, -1, 9, 10, -1, 12, 13, -1, 15, 16, -1];
const NBODY = BODY.length;
const BI = {}; BODY.forEach((n, i) => { BI[n] = i; });
const FRAMEW = { slight: 1, lean: 1.06, sturdy: 1.2 };

/** Bind joints (figure-local, feet at y 0, +Z front, +X the figure's right). bind 'stand' | 'sit' (cross-legged). */
const PAPER_HEAD = 0.64;   // [paper] cut-out proportions: 6.2 heads tall reads as 4 (the build table keeps its numbers)
function skeleton(build, bind, joints) {
  if (joints) return skeletonCustom(build, joints); // [cast] animals: their own joint layout on the same 17 bones
  const h = build.h, H = h / (build.heads * PAPER_HEAD), fw = FRAMEW[build.frame] || 1;
  const J = new Float64Array(NBODY * 3), T = new Float64Array(NBODY * 3);
  const set = (n, x, y, z) => { const i = BI[n] * 3; J[i] = x; J[i + 1] = y; J[i + 2] = z; };
  const hipY = 0.52 * h, shY = h - 1.24 * H, sx = 0.6 * Math.min(H, 0.2 * h) * fw, hx = 0.068 * h * fw;
  const ua = 0.18 * h, fa = 0.15 * h, hand = 0.052 * h, armA = 0.16;
  const d = { h, H, fw, hipY, shY, sx, hx, ua, fa, hand,
    headC: [0, h - 0.5 * H, 0.004 * h], headR: [0.44 * H, 0.5 * H, 0.46 * H], neckR: 0.13 * H,
    waistY: hipY + 0.34 * (shY - hipY), chestY: hipY + 0.7 * (shY - hipY), sit: bind === 'sit' };
  let base = 0;
  if (bind === 'sit') { base = 0.12 * h - hipY; d.headC[1] += base; d.base = base; }
  set('hips', 0, hipY + base, 0); set('spine', 0, d.waistY + base, 0); set('chest', 0, d.chestY + base, 0);
  set('neck', 0, h - 1.16 * H + base, -0.01 * h); set('head', 0, h - 0.96 * H + base, 0);
  for (const s of [1, -1]) {
    const R = s > 0 ? 'R' : 'L', ax = Math.sin(armA) * s, ay = -Math.cos(armA);
    const sh = [s * sx, shY + base, -0.005 * h];
    set('uarm' + R, sh[0], sh[1], sh[2]);
    set('farm' + R, sh[0] + ax * ua, sh[1] + ay * ua, sh[2] - 0.01 * h);
    set('hand' + R, sh[0] + ax * (ua + fa), sh[1] + ay * (ua + fa), sh[2] + 0.004 * h);
    if (bind === 'sit') {
      set('thigh' + R, s * hx, 0.12 * h, 0);
      set('shin' + R, s * 0.2 * h, 0.065 * h, 0.17 * h);
      set('foot' + R, -s * 0.07 * h, 0.04 * h, 0.21 * h);
    } else {
      set('thigh' + R, s * hx, hipY, 0);
      set('shin' + R, s * hx * 0.92, 0.275 * h, 0.006 * h);
      set('foot' + R, s * hx * 0.86, 0.048 * h, -0.006 * h);
    }
  }
  // tails (end points) for weighting and collision
  for (let i = 0; i < NBODY; i++) {
    const t = TAIL[i];
    if (t >= 0) { T[i * 3] = J[t * 3]; T[i * 3 + 1] = J[t * 3 + 1]; T[i * 3 + 2] = J[t * 3 + 2]; }
  }
  const tail = (n, x, y, z) => { const i = BI[n] * 3; T[i] = J[i] + x; T[i + 1] = J[i + 1] + y; T[i + 2] = J[i + 2] + z; };
  tail('head', 0, H * 0.85, 0);
  for (const s of [1, -1]) {
    const R = s > 0 ? 'R' : 'L';
    tail('hand' + R, Math.sin(armA) * s * hand, -Math.cos(armA) * hand, 0.01 * h);
    if (bind === 'sit') tail('foot' + R, -s * 0.05 * h, -0.01 * h, 0.04 * h); else tail('foot' + R, 0, -0.035 * h, 0.07 * h);
  }
  // hips tail = spine joint; fine. Collision radii per body bone (m)
  const rad = new Float64Array(NBODY);
  rad[0] = 0.105 * h * fw; rad[1] = 0.085 * h * fw; rad[2] = 0.095 * h * fw; rad[3] = 0.04 * h; rad[4] = 0.55 * H;
  rad[11] = rad[14] = 0.05 * h * fw; rad[12] = rad[15] = 0.038 * h * fw;
  rad[5] = rad[8] = 0.03 * h; rad[6] = rad[9] = 0.028 * h;
  d.J = J; d.T = T; d.rad = rad;
  return d;
}

/** [cast] An animal's bind joints: joints(h) → {J: {bone: [x,y,z]} for all 17 body bones (hips = the root, +Z = the
    snout), T: {bone: tail} (optional; limb ends), rad: {bone: r} (collision), headC, headR}. Same bones, other meaning:
    uarm/farm/hand = a foreleg or a wing, thigh/shin/foot = a hind leg. */
function skeletonCustom(build, joints) {
  const h = build.h, j = joints(h, build), J = new Float64Array(NBODY * 3), T = new Float64Array(NBODY * 3), rad = new Float64Array(NBODY);
  for (let i = 0; i < NBODY; i++) { const p = j.J[BODY[i]]; if (!p) throw new Error('charkit: joints lack ' + BODY[i]); J[i * 3] = p[0]; J[i * 3 + 1] = p[1]; J[i * 3 + 2] = p[2]; }
  for (let i = 0; i < NBODY; i++) {
    const t = j.T && j.T[BODY[i]], k = TAIL[i];
    const q = t || (k >= 0 ? [J[k * 3], J[k * 3 + 1], J[k * 3 + 2]] : [J[i * 3], J[i * 3 + 1] - 0.05 * h, J[i * 3 + 2]]);
    T[i * 3] = q[0]; T[i * 3 + 1] = q[1]; T[i * 3 + 2] = q[2];
    rad[i] = (j.rad && j.rad[BODY[i]]) || 0.05 * h;
  }
  const hd = j.J.head;
  return { h, H: h / (build.heads || 4), fw: 1, hipY: J[1], shY: J[2 * 3 + 1], sx: 0.1 * h, hx: 0.05 * h, ua: 0.2 * h, fa: 0.2 * h, hand: 0.05 * h,
    headC: j.headC || [hd[0], hd[1], hd[2]], headR: j.headR || [0.08 * h, 0.08 * h, 0.08 * h], neckR: 0.05 * h, waistY: J[4], chestY: J[7], sit: false, J, T, rad, custom: true };
}

// ================================================================== runtime instance (pose, chains, skin rows)
/** fig = WB.charkit.instance(type): pose with fig.E (euler targets per body/extra bone), fig.root(x,y,z, yaw,pitch,roll). */
function instance(type) {
  const nb = type.nb;
  const f = {
    type, nb,
    E: new Float64Array(nb * 3),      // target euler per bone (x pitch, y yaw, z roll)
    C: new Float64Array(nb * 3),      // current euler (smoothed)
    Vj: new Float64Array(nb * 3), zeta: 0.62, // joint spring velocity, damping ratio (< 1: a little overshoot)
    rate: new Float64Array(nb).fill(12),
    L: new Float64Array(nb * 4), Wq: new Float64Array(nb * 4), Wp: new Float64Array(nb * 3),
    slot: new Float64Array(type.bones.length), // extra-bone slot blend 0 = parent, 1 = slots.alt
    rootP: new Float64Array(3), rootQ: new Float64Array([0, 0, 0, 1]), origin: [0, type.sk.hipY + (type.sk.J[1] - type.sk.hipY), 0],
    skin: new Float32Array(nb * 12),
    expr: 0, blink: 0, blinkT: 2, look: new Float64Array(2), lookT: new Float64Array(2), flash: 0, glow: 1, fade: 1,
    air: new Float64Array(3), vel: new Float64Array(3), prevRoot: new Float64Array(3), fresh: true, springs: true,
    scale: 1, bscale: new Float64Array(type.bones.length).fill(1), // 7b: whole-figure scale about the root (a keeper performing) · per extra bone (her halo)
    ry: 0, rp: 0, // the yaw and pitch the root was set to
    P: [], X: [], tmp: new Float64Array(4), q: new Float64Array(4), v3: new Float64Array(3),
  };
  f.origin = [0, type.sk.J[1], type.sk.J[2]];
  if (type.nameIdx.halo !== undefined) f.bscale[type.nameIdx.halo - NBODY] = 0.001; // 7b: the halo opens only while she performs
  for (const c of type.chains) { f.P.push(new Float64Array(c.pts.length * 3)); f.X.push(new Float64Array(c.pts.length * 3)); }
  f.ext = new Float64Array(type.chains.length).fill(1); f.floorY = -1e9;   // 8r: how far a strip is drawn out (1 = as cut) · the sheet she stands on: no hem below it
  f.spin = 0; f.sq = 1; f.now = false;                                      // 8r: read by WB.cards every frame: the card turned in its own plane · stretched (> 1) or squashed · take her picture at once
  for (let i = 0; i < nb; i++) { f.L[i * 4 + 3] = 1; f.Wq[i * 4 + 3] = 1; }
  return f;
}
const _v = new Float64Array(3), _q = new Float64Array(4), _q2 = new Float64Array(4);
/** Place the figure: origin (bind hips by default) at world (x,y,z), orientation yaw·pitch·roll. */
function setRoot(f, x, y, z, yaw, pitch, roll) {
  f.rootP[0] = x; f.rootP[1] = y; f.rootP[2] = z; f.ry = yaw || 0; f.rp = pitch || 0; qeuler(f.rootQ, 0, pitch || 0, yaw || 0, roll || 0);
}
/** Place with a roll about a body axis blended from forward (k 0, upright) to head-ward (k 1, lying along the flight). */
function setRootAxis(f, x, y, z, yaw, pitch, roll, k) {
  f.rootP[0] = x; f.rootP[1] = y; f.rootP[2] = z; f.ry = yaw || 0; f.rp = pitch || 0; qeuler(f.rootQ, 0, pitch || 0, yaw || 0, 0);
  const ay = k, az = 1 - k, l = Math.hypot(ay, az) || 1, s = Math.sin((roll || 0) / 2);
  _q2[0] = 0; _q2[1] = ay / l * s; _q2[2] = az / l * s; _q2[3] = Math.cos((roll || 0) / 2);
  qmul(f.rootQ, 0, f.rootQ, 0, _q2, 0);
}
/** Ease an extra bone's attachment slot toward v (0 own parent, 1 alt slot). */
function setSlot(f, name, v, rate, dt) {
  const i = f.type.nameIdx[name] - NBODY; if (!(i >= 0)) return 0;
  f.slot[i] += (v - f.slot[i]) * (1 - Math.exp(-rate * dt)); return f.slot[i];
}
/** Smooth euler toward targets, then forward kinematics, chains, skin rows. dt seconds. */
function pose(f, dt, env) {
  if (!(dt > 0)) dt = 0; // [cast] 8r a frame without time (pause, two frames with one time stamp) moves nothing
  const T = f.type, sk = T.sk, J = sk.J, nb = T.nb, NE = NBODY + T.bones.length;
  // joints follow their targets as damped springs (implicit, stable at any dt): a turn of the head or a raised arm
  // arrives with a little overshoot and settles, instead of easing in like a puppet
  const z = f.zeta;
  for (let i = 0; i < NE; i++) {
    const w = f.rate[i] * 1.35, den = 1 + 2 * z * w * dt + w * w * dt * dt;
    for (let a = 0; a < 3; a++) {
      const j = i * 3 + a;
      f.Vj[j] = (f.Vj[j] + dt * w * w * (f.E[j] - f.C[j])) / den;
      f.C[j] += f.Vj[j] * dt;
    }
    qeuler(f.L, i * 4, f.C[i * 3], f.C[i * 3 + 1], f.C[i * 3 + 2]);
  }
  // body FK
  for (let i = 0; i < NBODY; i++) {
    const p = PARENT[i];
    let ox, oy, oz;
    if (p < 0) { ox = J[0] - f.origin[0]; oy = J[1] - f.origin[1]; oz = J[2] - f.origin[2]; qrot(_v, f.rootQ, 0, ox, oy, oz); f.Wp[0] = f.rootP[0] + _v[0]; f.Wp[1] = f.rootP[1] + _v[1]; f.Wp[2] = f.rootP[2] + _v[2]; qmul(f.Wq, 0, f.rootQ, 0, f.L, 0); continue; }
    qrot(_v, f.Wq, p * 4, J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]);
    f.Wp[i * 3] = f.Wp[p * 3] + _v[0]; f.Wp[i * 3 + 1] = f.Wp[p * 3 + 1] + _v[1]; f.Wp[i * 3 + 2] = f.Wp[p * 3 + 2] + _v[2];
    qmul(f.Wq, i * 4, f.Wq, p * 4, f.L, i * 4);
  }
  // extra bones (optionally blended between two attachment slots)
  for (let e = 0; e < T.bones.length; e++) {
    const b = T.bones[e], i = NBODY + e;
    slotXf(f, b.parent, b.at, null, b.at, _q, _v);
    if (b.slots && f.slot[e] > 0) {
      const s = b.slots;
      slotXf(f, f.type.nameIdx[s.parent], s.at, s.rot, b.at, _q2, f.v3, true);
      const t = f.slot[e];
      qslerp(_q, 0, _q, 0, _q2, 0, t);
      _v[0] += (f.v3[0] - _v[0]) * t; _v[1] += (f.v3[1] - _v[1]) * t; _v[2] += (f.v3[2] - _v[2]) * t;
    }
    if (b.rot0) { qeuler(f.tmp, 0, b.rot0[0], b.rot0[1], b.rot0[2]); qmul(_q, 0, _q, 0, f.tmp, 0); }
    qmul(f.Wq, i * 4, _q, 0, f.L, i * 4);
    f.Wp[i * 3] = _v[0]; f.Wp[i * 3 + 1] = _v[1]; f.Wp[i * 3 + 2] = _v[2];
  }
  // skin rows for body + extras: R | p − R·bind
  for (let i = 0; i < NE; i++) {
    let bx, by, bz;
    if (i < NBODY) { bx = J[i * 3]; by = J[i * 3 + 1]; bz = J[i * 3 + 2]; } else { const a = T.bones[i - NBODY].at; bx = a[0]; by = a[1]; bz = a[2]; }
    writeSkin(f, i, f.Wq, i * 4, f.Wp[i * 3], f.Wp[i * 3 + 1], f.Wp[i * 3 + 2], bx, by, bz);
  }
  chains(f, dt, env);
  scaleRows(f);
  f.fresh = false;
}
/** 7b: an extra bone's own scale (about its joint; 0.001 = folded away, never 0: the normal must stay finite) and the
    whole figure's scale about the root — applied to the skin rows after FK and chains, so every drawn vertex follows. */
function scaleRows(f) {
  const T = f.type, S = f.skin;
  for (let e = 0; e < T.bones.length; e++) {
    const k = f.bscale[e]; if (k === 1) continue;
    const i = NBODY + e, o = i * 12, px = f.Wp[i * 3], py = f.Wp[i * 3 + 1], pz = f.Wp[i * 3 + 2];
    for (let r = 0; r < 3; r++) { const q = o + r * 4, pv = r === 0 ? px : r === 1 ? py : pz; S[q] *= k; S[q + 1] *= k; S[q + 2] *= k; S[q + 3] = S[q + 3] * k + (1 - k) * pv; }
  }
  const k = f.scale; if (k === 1) return;
  const rx = f.rootP[0], ry = f.rootP[1], rz = f.rootP[2];
  for (let i = 0; i < f.nb; i++) {
    const o = i * 12;
    for (let r = 0; r < 3; r++) { const q = o + r * 4, pv = r === 0 ? rx : r === 1 ? ry : rz; S[q] *= k; S[q + 1] *= k; S[q + 2] *= k; S[q + 3] = S[q + 3] * k + (1 - k) * pv; }
  }
}
/** World transform of an attachment: parent bone world ∘ T(offset) ∘ R(rot); offset = at − bind(parent) (or explicit). */
function slotXf(f, parent, at, rot, bindAt, oq, ov, explicit) {
  const J = f.type.sk.J;
  let px, py, pz;
  if (parent < NBODY) { px = J[parent * 3]; py = J[parent * 3 + 1]; pz = J[parent * 3 + 2]; } else { const a = f.type.bones[parent - NBODY].at; px = a[0]; py = a[1]; pz = a[2]; }
  const ox = explicit ? at[0] : at[0] - px, oy = explicit ? at[1] : at[1] - py, oz = explicit ? at[2] : at[2] - pz;
  qrot(ov, f.Wq, parent * 4, ox, oy, oz);
  ov[0] += f.Wp[parent * 3]; ov[1] += f.Wp[parent * 3 + 1]; ov[2] += f.Wp[parent * 3 + 2];
  if (rot) { qeuler(f.tmp, 0, rot[0], rot[1], rot[2]); qmul(oq, 0, f.Wq, parent * 4, f.tmp, 0); } else { oq[0] = f.Wq[parent * 4]; oq[1] = f.Wq[parent * 4 + 1]; oq[2] = f.Wq[parent * 4 + 2]; oq[3] = f.Wq[parent * 4 + 3]; }
}
function writeSkin(f, i, q, qi, px, py, pz, bx, by, bz) {
  const x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3];
  const m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - w * z), m02 = 2 * (x * z + w * y);
  const m10 = 2 * (x * y + w * z), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - w * x);
  const m20 = 2 * (x * z - w * y), m21 = 2 * (y * z + w * x), m22 = 1 - 2 * (x * x + y * y);
  const o = i * 12, S = f.skin;
  S[o] = m00; S[o + 1] = m01; S[o + 2] = m02; S[o + 3] = px - (m00 * bx + m01 * by + m02 * bz);
  S[o + 4] = m10; S[o + 5] = m11; S[o + 6] = m12; S[o + 7] = py - (m10 * bx + m11 * by + m12 * bz);
  S[o + 8] = m20; S[o + 9] = m21; S[o + 10] = m22; S[o + 11] = pz - (m20 * bx + m21 * by + m22 * bz);
}
/** Map a bind point through bone b's current skin row → out. */
function xfBind(f, b, x, y, z, out) {
  const S = f.skin, o = b * 12;
  out[0] = S[o] * x + S[o + 1] * y + S[o + 2] * z + S[o + 3];
  out[1] = S[o + 4] * x + S[o + 5] * y + S[o + 6] * z + S[o + 7];
  out[2] = S[o + 8] * x + S[o + 9] * y + S[o + 10] * z + S[o + 11];
}
const _t = new Float64Array(3), _c = new Float64Array(3);
function chains(f, dt, env) {
  const T = f.type;
  // root velocity (for teleports and air)
  const jump = Math.hypot(f.rootP[0] - f.prevRoot[0], f.rootP[1] - f.prevRoot[1], f.rootP[2] - f.prevRoot[2]);
  const reset = f.fresh || jump > 12 || !f.springs;
  f.prevRoot[0] = f.rootP[0]; f.prevRoot[1] = f.rootP[1]; f.prevRoot[2] = f.rootP[2];
  const wx = (env && env.wx) || 0, wz = (env && env.wz) || 0, wt = (env && env.t) || 0;
  const steps = reset || dt === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(dt / (1 / 60))));
  const h = steps ? Math.min(dt, 0.1) / steps : 0;
  for (let ci = 0; ci < T.chains.length; ci++) {
    const c = T.chains[ci], P = f.P[ci], X = f.X[ci], n = c.pts.length, ex = f.ext[ci], a0 = c.pts[0], floor = f.floorY + 0.012;
    // targets = rigid attachment of bind points to the parent
    if (reset || P[n * 3 - 1] !== P[n * 3 - 1] || P[n * 3 - 3] !== P[n * 3 - 3]) { // (a strip that lost its numbers starts again where it hangs: it used to be gone for good)
      for (let k = 0; k < n; k++) { xfBind(f, c.parent, a0[0] + (c.pts[k][0] - a0[0]) * ex, a0[1] + (c.pts[k][1] - a0[1]) * ex, a0[2] + (c.pts[k][2] - a0[2]) * ex, _t); if (_t[1] < floor) _t[1] = floor; P[k * 3] = X[k * 3] = _t[0]; P[k * 3 + 1] = X[k * 3 + 1] = _t[1]; P[k * 3 + 2] = X[k * 3 + 2] = _t[2]; }
    } else {
      const gust = 0.6 + 0.4 * Math.sin(wt * 1.7 + ci * 1.3) * Math.sin(wt * 0.63 + ci);
      const ax = (wx * gust + f.air[0]) * c.air, ay = f.air[1] * c.air, az = (wz * gust + f.air[2]) * c.air;
      for (let s = 0; s < steps; s++) {
        xfBind(f, c.parent, c.pts[0][0], c.pts[0][1], c.pts[0][2], _t);
        X[0] = P[0] = _t[0]; X[1] = P[1] = _t[1]; X[2] = P[2] = _t[2];
        const ks = 1 - Math.exp(-c.stiff * h), drag = c.drag, g = 9.8 * c.grav;
        for (let k = 1; k < n; k++) {
          const i3 = k * 3;
          const vx = (P[i3] - X[i3]) / h, vy = (P[i3 + 1] - X[i3 + 1]) / h, vz = (P[i3 + 2] - X[i3 + 2]) / h;
          const flut = Math.sin(wt * 9 + k * 1.9 + ci * 2.3) * 0.35 * k / n;
          const fx = drag * (ax - vx) + flut * Math.hypot(ax - vx, az - vz) * 0.15, fy = drag * (ay - vy) - g, fz = drag * (az - vz);
          X[i3] = P[i3]; X[i3 + 1] = P[i3 + 1]; X[i3 + 2] = P[i3 + 2];
          P[i3] += vx * h * c.damp + fx * h * h; P[i3 + 1] += vy * h * c.damp + fy * h * h; P[i3 + 2] += vz * h * c.damp + fz * h * h;
          // shape memory toward the rigid pose
          xfBind(f, c.parent, a0[0] + (c.pts[k][0] - a0[0]) * ex, a0[1] + (c.pts[k][1] - a0[1]) * ex, a0[2] + (c.pts[k][2] - a0[2]) * ex, _t);
          const kk = ks * (1 - (k - 1) / n * 0.5);
          P[i3] += (_t[0] - P[i3]) * kk; P[i3 + 1] += (_t[1] - P[i3 + 1]) * kk; P[i3 + 2] += (_t[2] - P[i3 + 2]) * kk;
        }
        // collide with body spheres, then lengths (follow the leader)
        if (c.collide !== 'none') for (const sp of T.spheres) {
          if (c.collide === 'legs' ? !sp.legs && sp.b !== 0 : false) continue;
          const b = sp.b, J = T.sk.J, Tl = T.sk.T;
          xfBind(f, b, (J[b * 3] + Tl[b * 3]) / 2, (J[b * 3 + 1] + Tl[b * 3 + 1]) / 2, (J[b * 3 + 2] + Tl[b * 3 + 2]) / 2, _c);
          const r = sp.r * (c.collide === 'legs' ? 1.25 : 1.1);
          for (let k = 1; k < n; k++) {
            const i3 = k * 3, dx = P[i3] - _c[0], dy = P[i3 + 1] - _c[1], dz = P[i3 + 2] - _c[2], d = Math.hypot(dx, dy, dz);
            if (d < r && d > 1e-6) { const m = (r - d) / d; P[i3] += dx * m; P[i3 + 1] += dy * m; P[i3 + 2] += dz * m; }
          }
        }
        // [cast] 8r c.open = [at the waist, at the hem]: how far a coat may rise (cosine to the body's up axis). It opens like a bell and never turns over her head
        const op = c.open; let ux = 0, uy = 0, uz = 0, ox = 0, oy = 0, oz = 0;
        if (op) {
          xfBind(f, c.parent, a0[0], a0[1] + 1, a0[2], _c); ux = _c[0] - P[0]; uy = _c[1] - P[1]; uz = _c[2] - P[2];
          const r = Math.hypot(a0[0], a0[2]) || 1; xfBind(f, c.parent, a0[0] + a0[0] / r, a0[1], a0[2] + a0[2] / r, _c); ox = _c[0] - P[0]; oy = _c[1] - P[1]; oz = _c[2] - P[2];
        }
        for (let k = 1; k < n; k++) {
          const i3 = k * 3, j3 = i3 - 3, L = (c.len ? c.len[k] : segLen(c, k)) * ex;
          let dx = P[i3] - P[j3], dy = P[i3 + 1] - P[j3 + 1], dz = P[i3 + 2] - P[j3 + 2]; const d = Math.hypot(dx, dy, dz) || 1e-6;
          if (op) {
            const mu = op[0] + (op[1] - op[0]) * (n > 2 ? (k - 1) / (n - 2) : 0), q = (dx * ux + dy * uy + dz * uz) / d;
            if (q > mu) { const e = Math.min(1, (q - mu) * 1.5); let hx = dx / d - q * ux + ox * e, hy = dy / d - q * uy + oy * e, hz = dz / d - q * uz + oz * e; const w = Math.sqrt(1 - mu * mu) / (Math.hypot(hx, hy, hz) || 1); dx = (mu * ux + hx * w) * d; dy = (mu * uy + hy * w) * d; dz = (mu * uz + hz * w) * d; }
          }
          const m = L / d; P[i3] = P[j3] + dx * m; P[i3 + 1] = P[j3 + 1] + dy * m; P[i3 + 2] = P[j3 + 2] + dz * m;
          if (P[i3 + 1] < floor) P[i3 + 1] = floor;
        }
      }
    }
  }
}
function segLen(c, k) {
  if (!c.len) { c.len = new Float64Array(c.pts.length); for (let i = 1; i < c.pts.length; i++) c.len[i] = Math.hypot(c.pts[i][0] - c.pts[i - 1][0], c.pts[i][1] - c.pts[i - 1][1], c.pts[i][2] - c.pts[i - 1][2]); }
  return c.len[k];
}
/** World position of a chain joint (e.g. the lantern at the end of its cord). */
function chainPoint(f, name, k, out) {
  const T = f.type;
  const ci = T.chainIdx[name]; if (ci === undefined) return null;
  const P = f.P[ci], n = f.type.chains[ci].pts.length, j = k < 0 ? n + k : k;
  out[0] = P[j * 3]; out[1] = P[j * 3 + 1]; out[2] = P[j * 3 + 2];
  const ks = f.scale; if (ks !== 1) for (let a = 0; a < 3; a++) out[a] = f.rootP[a] + (out[a] - f.rootP[a]) * ks; // 7b
  return out;
}
/** World position of a bind-space point carried by bone (name). */
function bonePoint(f, name, x, y, z, out) { xfBind(f, f.type.nameIdx[name], x, y, z, out); return out; }
/** Set a bone's euler target (radians) and optional smoothing rate. */
function aim(f, name, x, y, z, rate) {
  const i = f.type.nameIdx[name]; if (i === undefined) return;
  f.E[i * 3] = x; f.E[i * 3 + 1] = y; f.E[i * 3 + 2] = z; if (rate) f.rate[i] = rate;
}

// ================================================================== definitions
const defs = Object.create(null), types = new Map();
const EXPR = { neutral: 0, smile: 1, firm: 2, wince: 3, serene: 4, wonder: 5, strain: 6 };
/** A keeper's halo in a duel: a ring of her own cut ornaments behind her (bone 'halo', folded away outside a duel). */
const HALO = { xianyue: 'lantern', fengbo: 'wind', shangui: 'leaf', tiye: 'maple', zhinu: 'spindle', huxian: 'flame', jingwei: 'pebble', qingnu: 'frost', houyi: 'sun', change: 'moon' };
/** Register a person: {rig(K) bones and chains, draw(D, f, c) the cut pieces (c = her papers), motion?(f, c, st, e), bind? 'stand' | 'sit', build?, joints?}. */
function define(id, spec) { defs[id] = spec; types.clear(); return spec; }
/** One step into the shade, the hard second tone of a sheet: the same hue, deeper; white goes to a pale blue. */
const dusk = (c) => (c[1] < 0.022 ? [c[0] * 0.89, 0.034, 262] : [c[0] * 0.87 - 0.012, Math.min(0.2, c[1] * 1.06 + 0.01), c[2]]);
/** The papers of a person: WB.colour.FOLK[id] as linear colours; name_ = the same sheet one step into the shade. */
function pal(id) {
  const Q = CO.FOLK, all = Object.assign({}, Q.common, Q[id] || Q.generic), o = {};
  for (const k in all) { o[k] = CO.lin(all[k]); o[k + '_'] = CO.lin(dusk(all[k])); }
  return o;
}
/** One paper of colour.js and its second tone, for a figure in other papers: o[name], o[name_]. */
function dye(o, name, c) { o[name] = CO.lin(c); o[name + '_'] = CO.lin(dusk(c)); }
function kit(id, who) {
  const cast0 = WB.cast.get(who) || WB.cast.get('liezi'), spec = defs[id] || defs.generic;
  const cast = spec.build ? Object.assign({}, cast0, { build: spec.build }) : cast0;
  const sk = skeleton(cast.build, spec.bind || 'stand', spec.joints || null), h = cast.build.h;
  const bones = [], chains = [], nameIdx = Object.assign({}, BI);
  const J = (n) => { const i = nameIdx[n]; if (i === undefined) throw new Error('charkit: no bone ' + n); return i < NBODY ? [sk.J[i * 3], sk.J[i * 3 + 1], sk.J[i * 3 + 2]] : bones[i - NBODY].at.slice(); };
  const K = {
    id, who, cast, spec, sk, J, nameIdx, bones, chains, h, H: sk.H, hems: 0,
    /** Extra rigid bone: parent name, bind point; slots {parent, at (offset from the parent joint), rot}: a second place it can move to. */
    bone(name, parent, at, slots) { const b = { name, parent: nameIdx[parent], at: at.slice(), slots: slots || null, index: NBODY + bones.length }; bones.push(b); nameIdx[name] = b.index; return b.index; },
    /** Spring chain: pts bind points (first = anchor on the parent), opts {stiff, drag, grav, damp, collide 'body'|'legs'|'none', air}. */
    chain(name, parent, pts, o = {}) {
      const c = { name, parent: nameIdx[parent], pts: pts.map((p) => p.slice()), stiff: 3, drag: 2.5, grav: 1, damp: 0.985, collide: 'body', air: 1 };
      for (const k in o) if (o[k] !== undefined) c[k] = o[k];
      c.index = chains.length; chains.push(c); return c;
    },
    /** A chain of n segments from a along d (m). */
    tail(name, parent, a, d, n, o) { const p = []; for (let i = 0; i <= n; i++) p.push([a[0] + d[0] * i / n, a[1] + d[1] * i / n, a[2] + d[2] * i / n]); return K.chain(name, parent, p, o); },
    /** A skirt or robe: n chains round the legs from the waist to the floor (hem0 in front, then toward her right). o {n, top, bot, r0 [x, z], r1 [x, z], segs, stiff, drag, grav, parent}. */
    robe(o = {}) {
      const n = o.n || 6, y0 = o.top === undefined ? J('spine')[1] : o.top, y1 = o.bot === undefined ? 0.03 * h : o.bot, m = o.segs || 3, r0 = o.r0 || [0.072 * h * sk.fw, 0.058 * h * sk.fw], r1 = o.r1 || [0.15 * h, 0.125 * h];
      for (let i = 0; i < n; i++) { const a = i / n * TAU, p = [];
        for (let k = 0; k <= m; k++) { const t = k / m, e = o.flare ? t * (1 - o.flare) + t * t * o.flare : t; p.push([Math.sin(a) * (r0[0] + (r1[0] - r0[0]) * e), y0 + (y1 - y0) * t, Math.cos(a) * (r0[1] + (r1[1] - r0[1]) * e)]); }
        K.chain('hem' + i, o.parent || 'hips', p, { stiff: o.stiff === undefined ? 2.4 : o.stiff, drag: o.drag || 2, grav: o.grav === undefined ? 0.7 : o.grav, collide: 'legs' }); }
      K.hems = n;
    },
    /** The open mouth of a wide sleeve: a chain that hangs from the wrist. */
    sleeve(s, drop, o = {}) { const a = J('hand' + s), sd = s === 'R' ? 1 : -1; K.tail('slv' + s, 'farm' + s, a, [sd * 0.02, -(drop || 0.2 * h), -0.03], o.segs || 2, { stiff: o.stiff === undefined ? 1.0 : o.stiff, drag: o.drag || 2, grav: 1, collide: 'none' }); },
    /** Long hair: n chains side by side down the back of the head (hair0 … from her left to her right). */
    hair(n, len, o = {}) {
      const [cx, cy, cz] = sk.headC, [rx, ry, rz] = sk.headR, w = o.w === undefined ? 0.8 : o.w, m = o.segs || 4;
      for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, a = [cx + u * rx * w, cy - ry * 0.1, cz - rz * (0.95 - 0.35 * u * u)];
        K.tail('hair' + i, 'head', a, [u * rx * (o.spread || 0.1), -len * (1 - 0.12 * u * u), -(o.back || 0.02)], m, { stiff: o.stiff === undefined ? 1.6 : o.stiff, drag: o.drag || 1.8, grav: 0.9, collide: 'body' }); }
      K.hairs = n;
    },
  };
  return K;
}
/** A figure type (built at once: there is nothing to mesh). */
function get(id, who) {
  const key = id + '|' + who; let t = types.get(key); if (t) return t;
  const K = kit(id, who), spec = K.spec; if (spec.rig) spec.rig(K);
  if (HALO[who] && id === who) { const c = K.J('chest'); K.bone('halo', 'chest', [c[0], c[1] + (K.h < 0.8 ? 0.05 : 0.04 * K.h), c[2] - (K.h < 0.8 ? 0.12 : 0.2 * K.h)]); }
  t = { id, who, sk: K.sk, bones: K.bones, chains: K.chains, nb: NBODY + K.bones.length, hems: K.hems, hairs: K.hairs || 0, spec, cast: K.cast, nameIdx: K.nameIdx, chainIdx: {}, pal: pal(who === 'traveller' || CO.FOLK[who] ? who : id), spheres: [] };
  t.chains.forEach((c, i) => { t.chainIdx[c.name] = i; });
  for (const [b, legs] of [[0, 0], [2, 0], [4, 0], [11, 1], [12, 1], [14, 1], [15, 1], [1, 0]]) t.spheres.push({ b, r: K.sk.rad[b], legs });
  types.set(key, t); return t;
}

// ================================================================== the cutter D: flat pieces between the joints
/* cut(f, az, el, near) draws figure f as seen from azimuth az (world yaw of the direction from her to the eye), the picture tilted by el, into triangles
   on her own plane: x to the right of the picture, y up, metres, (0, 0) = her root. Every shape is a PIECE of paper with a depth key (D.z): pieces are
   laid from back to front, each drops a short hard shade on what lies under it and shows a pale cut edge. Shapes made with print = 1 are printed on the
   piece they belong to (no shade, no edge); begin(z) … end() glues several shapes into one piece.
   Points are [x, y, depth]; colours linear [r, g, b] from her papers. D.glow > 0: lit from inside. */
const TMAX = 7000, TRI = new Float32Array(TMAX * 12), PMAX = 700, PZ = new Float64Array(PMAX), PA = new Int32Array(PMAX), PB = new Int32Array(PMAX), ORD = new Int32Array(PMAX);
let nt = 0, np = 0, open = false;
const RING = []; for (let i = 0; i < 2048; i++) RING.push(new Float64Array(3)); let ri = 0;
let F_ = null, S_ = null, NI = null, TY = null, ks = 1, ox = 0, oy = 0, oz = 0, Rx = 1, Rz = 0, Ux = 0, Uy = 1, Uz = 0, Dx = 0, Dy = 0, Dz = 1;
const D = { z: 0, glow: 0, alpha: 1, near: true, az: 0, el: 0, box: { x0: 0, x1: 0, y0: 0, y1: 0, n: 0, pieces: 0 } };
function put(x, y, z) { const q = RING[ri]; ri = (ri + 1) & 2047; q[0] = x * Rx + z * Rz; q[1] = x * Ux + y * Uy + z * Uz; q[2] = x * Dx + y * Dy + z * Dz; return q; }
/** A bind point carried by bone b → its place in the picture. */
function P(b, x, y, z) {
  const o = (typeof b === 'number' ? b : NI[b]) * 12;
  return put((S_[o] * x + S_[o + 1] * y + S_[o + 2] * z + S_[o + 3] - ox) / ks, (S_[o + 4] * x + S_[o + 5] * y + S_[o + 6] * z + S_[o + 7] - oy) / ks, (S_[o + 8] * x + S_[o + 9] * y + S_[o + 10] * z + S_[o + 11] - oz) / ks);
}
/** How much a direction of bone b faces the eye (−1 … 1). */
function face(b, x, y, z) { const o = (typeof b === 'number' ? b : NI[b]) * 12; return ((S_[o] * x + S_[o + 1] * y + S_[o + 2] * z) * Dx + (S_[o + 4] * x + S_[o + 5] * y + S_[o + 6] * z) * Dy + (S_[o + 8] * x + S_[o + 9] * y + S_[o + 10] * z) * Dz) / ks; }
function bindOf(n) { const i = NI[n]; if (i >= NBODY) return TY.bones[i - NBODY].at; const J = TY.sk.J; return [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]]; }
function joint(n, dx, dy, dz) { const a = bindOf(n); return P(n, a[0] + (dx || 0), a[1] + (dy || 0), a[2] + (dz || 0)); }
function tailOf(n) { const i = NI[n], T = TY.sk.T; return P(i, T[i * 3], T[i * 3 + 1], T[i * 3 + 2]); }
/** The joints of a spring chain, in the picture. */
function chainPts(name) { const ci = TY.chainIdx[name]; if (ci === undefined) return null; const A = F_.P[ci], o = []; for (let k = 0; k < A.length; k += 3) o.push(put(A[k] - ox, A[k + 1] - oy, A[k + 2] - oz)); return o; }
function begin(z) { if (open) end(); if (np >= PMAX) np = PMAX - 1; if (z !== undefined) D.z = z; PZ[np] = D.z + np * 1e-6; PA[np] = nt; open = true; }
function end() { if (!open) return; PB[np] = nt; np++; open = false; }
const box = D.box;
function tri(ax, ay, bx, by, cx, cy, c, print) { if (!c) return;
  if (nt >= TMAX) return; const o = nt++ * 12;
  TRI[o] = ax; TRI[o + 1] = ay; TRI[o + 2] = bx; TRI[o + 3] = by; TRI[o + 4] = cx; TRI[o + 5] = cy; TRI[o + 6] = c[0]; TRI[o + 7] = c[1]; TRI[o + 8] = c[2]; TRI[o + 9] = D.glow; TRI[o + 10] = D.alpha; TRI[o + 11] = print ? 0 : 1;
  if (print) return;
  if (ax < box.x0) box.x0 = ax; if (ax > box.x1) box.x1 = ax; if (bx < box.x0) box.x0 = bx; if (bx > box.x1) box.x1 = bx; if (cx < box.x0) box.x0 = cx; if (cx > box.x1) box.x1 = cx;
  if (ay < box.y0) box.y0 = ay; if (ay > box.y1) box.y1 = ay; if (by < box.y0) box.y0 = by; if (by > box.y1) box.y1 = by; if (cy < box.y0) box.y0 = cy; if (cy > box.y1) box.y1 = cy;
}
const IX = new Int32Array(512);
/** Any simple outline (ear clipping). */
function poly(c, pts, print) {
  let n = pts.length; if (n < 3) return; if (n > 500) n = 500;
  let A = 0; for (let i = 0, j = n - 1; i < n; j = i++) A += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  if (Math.abs(A) < 1e-8) return;
  const own = !open; if (own) begin();
  for (let i = 0; i < n; i++) IX[i] = A > 0 ? i : n - 1 - i;
  let m = n, i = 0, guard = 0;
  while (m > 3 && guard <= m) {
    const ia = (i + m - 1) % m, ib = i % m, ic = (i + 1) % m, a = pts[IX[ia]], b = pts[IX[ib]], d = pts[IX[ic]];
    let ear = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 1e-12;
    if (ear) for (let j = 0; j < m; j++) {
      if (j === ia || j === ib || j === ic) continue; const q = pts[IX[j]];
      if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0 && (d[0] - b[0]) * (q[1] - b[1]) - (d[1] - b[1]) * (q[0] - b[0]) > 0 && (a[0] - d[0]) * (q[1] - d[1]) - (a[1] - d[1]) * (q[0] - d[0]) > 0) { ear = false; break; }
    }
    if (ear) { tri(a[0], a[1], b[0], b[1], d[0], d[1], c, print); for (let j = ib; j < m - 1; j++) IX[j] = IX[j + 1]; m--; guard = 0; if (i >= m) i = 0; } else { i = (i + 1) % m; guard++; }
  }
  for (let j = 1; j < m - 1; j++) { const a = pts[IX[0]], b = pts[IX[j]], d = pts[IX[j + 1]]; tri(a[0], a[1], b[0], b[1], d[0], d[1], c, print); }
  if (own) end();
}
/** Catmull–Rom through the points: the round cut of a pair of scissors (k steps between two points). */
function sm(p, closed, k) {
  k = k || 3; const n = p.length, o = [], m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = closed ? p[(i + n - 1) % n] : p[Math.max(0, i - 1)], b = p[i], c = p[(i + 1) % n], d = closed ? p[(i + 2) % n] : p[Math.min(n - 1, i + 2)];
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t;
      o.push([0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3), 0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3)]); }
  }
  if (!closed) o.push([p[n - 1][0], p[n - 1][1]]);
  return o;
}
const blob = (c, pts, print, k) => poly(c, sm(pts, true, k), print);
/** An ellipse: half sizes a (along the direction dx, dy; default across the picture) and b. */
function disc(c, p, a, b, print, dx, dy) {
  if (b === undefined) b = a; if (dx === undefined) { dx = 1; dy = 0; }
  const n = Math.max(a, b) < 0.02 ? 9 : D.near ? 20 : 14, own = !open; if (own) begin(); let px = 0, py = 0;
  for (let i = 0; i <= n; i++) { const t = i / n * TAU, u = Math.cos(t) * a, v = Math.sin(t) * b, x = p[0] + dx * u - dy * v, y = p[1] + dy * u + dx * v; if (i) tri(p[0], p[1], px, py, x, y, c, print); px = x; py = y; }
  if (own) end();
}
/** A cut shape (outline about one unit across, star-shaped from its centre: WB.paperkit.shape) at p, size s, turned by rot (0 = its own up). flat: squeeze across (1 = none). */
function stamp(c, outline, p, s, rot, print, flat) {
  const cr = Math.cos(rot || 0) * s, sr = Math.sin(rot || 0) * s, n = outline.length, own = !open, fl = flat === undefined ? 1 : flat; if (own) begin(); let px = 0, py = 0;
  for (let i = 0; i <= n; i++) { const q = outline[i % n], u = q[0] * fl, x = p[0] + u * cr - q[1] * sr, y = p[1] + u * sr + q[1] * cr; if (i) tri(p[0], p[1], px, py, x, y, c, print); px = x; py = y; }
  if (own) end();
}
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t];
const wAt = (w, t) => { if (typeof w === 'number') return w; if (typeof w === 'function') return w(t); const f = t * (w.length - 1), i = Math.min(w.length - 2, Math.floor(f)); return w[i] + (w[i + 1] - w[i]) * (f - i); };
function quad(a, b, c2, d, c, print) { tri(a[0], a[1], b[0], b[1], c2[0], c2[1], c, print); tri(a[0], a[1], c2[0], c2[1], d[0], d[1], c, print); }
/** A strip of paper along points. w: width, [widths] or w(t). o {k (steps of smoothing, 0 = straight), cap 0 flat · 1 round · 2 pointed · 3 swallow-tail, cap0, print}. Returns its edges {L, R}. */
function strip(c, pts0, w, o) {
  o = o || {}; const pts = o.k === 0 || pts0.length < 3 ? pts0 : sm(pts0, false, o.k || 3), n = pts.length, pr = o.print; if (n < 2) return null;
  const own = !open; if (own) begin(); const E = { L: [], R: [] }; let tx = 0, ty = -1;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); if (l > 1e-5) { tx = x / l; ty = y / l; }
    const h = wAt(w, i / (n - 1)) / 2, q = pts[i]; E.L.push([q[0] - ty * h, q[1] + tx * h]); E.R.push([q[0] + ty * h, q[1] - tx * h]);
    if (i) quad(E.L[i - 1], E.L[i], E.R[i], E.R[i - 1], c, pr);
    if (i === 0 && o.cap0) { const r = h; for (let j = 0; j < 5; j++) { const t0 = Math.PI * (j / 5 - 0.5), t1 = Math.PI * ((j + 1) / 5 - 0.5); tri(q[0], q[1], q[0] - tx * Math.cos(t0) * r - ty * Math.sin(t0) * r, q[1] - ty * Math.cos(t0) * r + tx * Math.sin(t0) * r, q[0] - tx * Math.cos(t1) * r - ty * Math.sin(t1) * r, q[1] - ty * Math.cos(t1) * r + tx * Math.sin(t1) * r, c, pr); } }
    if (i === n - 1 && o.cap) {
      if (o.cap === 1) for (let j = 0; j < 5; j++) { const t0 = Math.PI * (j / 5 - 0.5), t1 = Math.PI * ((j + 1) / 5 - 0.5); tri(q[0], q[1], q[0] + tx * Math.cos(t0) * h - ty * Math.sin(t0) * h, q[1] + ty * Math.cos(t0) * h + tx * Math.sin(t0) * h, q[0] + tx * Math.cos(t1) * h - ty * Math.sin(t1) * h, q[1] + ty * Math.cos(t1) * h + tx * Math.sin(t1) * h, c, pr); }
      else if (o.cap === 2) tri(E.L[i][0], E.L[i][1], E.R[i][0], E.R[i][1], q[0] + tx * h * 2.2, q[1] + ty * h * 2.2, c, pr);
      else { const d = h * 1.5; tri(E.L[i][0], E.L[i][1], q[0], q[1], E.L[i][0] + tx * d, E.L[i][1] + ty * d, c, pr); tri(E.R[i][0], E.R[i][1], q[0], q[1], E.R[i][0] + tx * d, E.R[i][1] + ty * d, c, pr); }
    }
  }
  if (own) end(); return E;
}
/** A line of ink. */
const ink = (c, pts, w, k) => strip(c, pts, w, { print: 1, k: k === undefined ? 3 : k, cap: 1, cap0: 1 });
/** A sheet round the body seen as its outline: levels [bone, x, y, z (bind centre), rx, rz (half sizes)] from top to bottom. Returns its edges {L (right in the picture), R (left)}. */
function tube(c, lv, o) {
  o = o || {}; const n = lv.length, C = [], E = { L: [], R: [] }; let tx = 0, ty = -1;
  for (const l of lv) C.push(P(l[0], l[1], l[2], l[3]));
  for (let i = 0; i < n; i++) {
    const l = lv[i], a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], d = Math.hypot(x, y); if (d > 0.01) { tx = x / d; ty = y / d; }
    const p = P(l[0], l[1] + l[4], l[2], l[3]), q = P(l[0], l[1], l[2], l[3] + l[5]), nx = -ty, ny = tx, w = Math.hypot((p[0] - C[i][0]) * nx + (p[1] - C[i][1]) * ny, (q[0] - C[i][0]) * nx + (q[1] - C[i][1]) * ny);
    E.L.push([C[i][0] + nx * w, C[i][1] + ny * w]); E.R.push([C[i][0] - nx * w, C[i][1] - ny * w]);
  }
  if (o.k !== 0 && n > 2) { E.L = sm(E.L, false, o.k || 3); E.R = sm(E.R, false, o.k || 3); }
  if (c) band(c, E, 0, 1, o.print);
  return E;
}
/** A point on a sheet with edges E: s across (0 its L edge … 1 its R edge), t along. */
function on(E, s, t) {
  const m = E.L.length - 1, f = clamp(t, 0, 1) * m, i = Math.min(m - 1, Math.floor(f)), u = f - i, a = E.L[i], b = E.L[i + 1], c = E.R[i], d = E.R[i + 1];
  const lx = a[0] + (b[0] - a[0]) * u, ly = a[1] + (b[1] - a[1]) * u, qx = c[0] + (d[0] - c[0]) * u, qy = c[1] + (d[1] - c[1]) * u; return [lx + (qx - lx) * s, ly + (qy - ly) * s];
}
/** A band cut across a sheet from t0 to t1 (whole width, or s0 … s1). */
function band(c, E, t0, t1, print, s0, s1) {
  const m = E.L.length - 1, own = !open; if (s0 === undefined) { s0 = 0; s1 = 1; } if (own) begin();
  let a = on(E, s0, t0), b = on(E, s1, t0);
  for (let i = Math.floor(t0 * m) + 1; ; i++) { const t = Math.min(t1, i / m), p = on(E, s0, t), q = on(E, s1, t); quad(a, p, q, b, c, print); a = p; b = q; if (t >= t1) break; }
  if (own) end();
}
/** A shape printed on a sheet: outline (one unit across) at (s, t), ds and dt = its size as a share of the width and the length. */
function motif(c, E, s, t, ds, dt, outline) {
  const n = outline.length, own = !open, m = on(E, s, t); if (own) begin(); let p = null;
  for (let i = 0; i <= n; i++) { const q = outline[i % n], u = on(E, s + q[0] * ds, t - q[1] * dt); if (p) tri(m[0], m[1], p[0], p[1], u[0], u[1], c, 1); p = u; }
  if (own) end();
}
/** Pleats: hard wedges of the second tone, from (s0, t0) opening to the hem. list of [s0, s1, width share]. */
function pleats(c, E, list, t0, t1) { for (const [a, b, w] of list) { const p = on(E, a, t0), q = on(E, b - w / 2, t1), r = on(E, b + w / 2, t1); tri(p[0], p[1], q[0], q[1], r[0], r[1], c, 1); } }
/** A hanging sheet made of chains side by side (robe, cape, long hair): cols [chain][joint] points. o {t cut length 0..1, half (only the side toward the eye makes the hem line: closed robes), teeth [n, depth m], w0 least half width}. Returns its edges. */
function fall(c, cols, o) {
  o = o || {}; const m = cols[0].length, n = cols.length, C = [], E = { L: [], R: [] }, T1 = o.t === undefined ? 1 : o.t; let tx = 0, ty = -1;
  for (let k = 0; k < m; k++) { let x = 0, y = 0, z = 0; for (const q of cols) { x += q[k][0]; y += q[k][1]; z += q[k][2]; } C.push([x / n, y / n, z / n]); }
  for (let k = 0; k < m; k++) {
    const a = C[Math.max(0, k - 1)], b = C[Math.min(m - 1, k + 1)], x = b[0] - a[0], y = b[1] - a[1], d = Math.hypot(x, y); if (d > 0.01) { tx = x / d; ty = y / d; }
    let lo = 1e9, hi = -1e9; const nx = -ty, ny = tx; for (const q of cols) { const s = (q[k][0] - C[k][0]) * nx + (q[k][1] - C[k][1]) * ny; if (s < lo) lo = s; if (s > hi) hi = s; }
    const w0 = wAt(o.w0 || 0.02, k / (m - 1)); if (hi - lo < w0 * 2) { const md = (hi + lo) / 2; hi = md + w0; lo = md - w0; }
    E.L.push([C[k][0] + nx * hi, C[k][1] + ny * hi]); E.R.push([C[k][0] + nx * lo, C[k][1] + ny * lo]);
  }
  if (m > 2) { E.L = sm(E.L, false, 2); E.R = sm(E.R, false, 2); }
  const own = !open; if (own) begin();
  if (T1 < 1) { const M = E.L.length - 1, L = [], R = []; for (let i = 0; i <= M; i++) { L.push(on(E, 0, i / M * T1)); R.push(on(E, 1, i / M * T1)); } E.L = L; E.R = R; }
  band(c, E, 0, 1);
  // the hem line: where the chains end
  const a = E.L[E.L.length - 1], b = E.R[E.R.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-6, ux = dx / l, uy = dy / l, f = T1 * (m - 1), i0 = Math.min(m - 2, Math.floor(f)), u = f - i0, H = [];
  for (const q of cols) { const p = lerp2(q[i0], q[i0 + 1], u); if (o.half && p[2] < C[m - 1][2] - 0.01) continue; const s = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy; if (s > l * 0.06 && s < l * 0.94) H.push([s, p]); }
  H.sort((p, q) => p[0] - q[0]);
  let line = [a]; for (const q of H) line.push(q[1]); line.push(b); if (line.length > 2) line = sm(line, false, 3);
  if (o.teeth) { const N = o.teeth[0], d = o.teeth[1], gx = -uy, gy = ux, sg = gx * tx + gy * ty > 0 ? 1 : -1, z = []; const at = (s) => { const f2 = s * (line.length - 1), j = Math.min(line.length - 2, Math.floor(f2)); return lerp2(line[j], line[j + 1], f2 - j); };
    for (let j = 0; j < N; j++) { const p = at(j / N), q = at((j + 0.5) / N); z.push(p, [q[0] + gx * d * sg, q[1] + gy * d * sg]); } z.push(b); line = z; }
  if (line.length > 2) { const mid = lerp2(a, b, 0.5), top = on(E, 0.5, 0.8); for (let j = 0; j < line.length - 1; j++) tri(top[0], top[1], line[j][0], line[j][1], line[j + 1][0], line[j + 1][1], c); void mid; }
  E.hem = line; if (own) end(); return E;
}
/** 8r A folded coat: panels between chains side by side round the body (index rising from her right over the back to her left), white outside, another paper inside: each
    panel shows the side it turns to the eye. o {out, shade (out one step darker, for panels turned to the right), inn, innS, zFar, zNear (keys of the far and the near half), z (the
    depth that parts them)}. Returns {n, at(i, u, t) a point of panel i (u across, t down), out(i) it shows its outside and lies near, end(i) z key}. */
function panels(q, o) {
  const n = q.length - 1, m = q[0].length, far = [], near = [], info = [];
  for (let i = 0; i < n; i++) {
    const a = q[i][0], b = q[i + 1][0], c = q[i + 1][m - 1], d = q[i][m - 1]; let z = 0; for (let k = 0; k < m; k++) z += q[i][k][2] + q[i + 1][k][2]; z /= 2 * m;
    const ux = (b[0] + c[0] - a[0] - d[0]) / 2, uy = (b[1] + c[1] - a[1] - d[1]) / 2, uz = (b[2] + c[2] - a[2] - d[2]) / 2, vx = (c[0] + d[0] - a[0] - b[0]) / 2, vy = (c[1] + d[1] - a[1] - b[1]) / 2, vz = (c[2] + d[2] - a[2] - b[2]) / 2;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1; info.push({ z, nx: nx / l, nz: nz / l, near: z >= o.z }); (z >= o.z ? near : far).push(i);
  }
  const lay = (L, key) => { if (!L.length) return; begin(key); for (const i of L) { const I = info[i], dark = I.nx > 0.3; for (let k = 0; k < m - 1; k++) { const a = q[i][k], b = q[i + 1][k], c = q[i + 1][k + 1], d = q[i][k + 1], s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) + (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]); quad(a, b, c, d, s > 0 ? (dark ? o.shade : o.out) : dark ? o.innS || o.inn : o.inn); } } end(); };
  lay(far, o.zFar); lay(near, o.zNear);
  const at = (i, u, t) => { const f = clamp(t, 0, 1) * (m - 1), k = Math.min(m - 2, Math.floor(f)), v = f - k, a = q[i][k], b = q[i + 1][k], c = q[i + 1][k + 1], d = q[i][k + 1], x0 = a[0] + (d[0] - a[0]) * v, y0 = a[1] + (d[1] - a[1]) * v, x1 = b[0] + (c[0] - b[0]) * v, y1 = b[1] + (c[1] - b[1]) * v; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]; };
  return { n, at, near: (i) => info[i].near && info[i].nz > 0.05, dark: (i) => info[i].nx > 0.3, key: o.zNear };
}
const cols = (name, n) => { const o = []; for (let i = 0; i < n; i++) o.push(chainPts(name + i)); return o; };

// ------------------------------------------------------------------ the body in pieces
/** A closed jacket: shoulders to hips, o {hem (m below the hip joint), flare, waist, wide}. */
function torso(c, o) {
  o = o || {}; const sk = TY.sk, h = sk.h, fw = sk.fw, sy = bindOf('uarmR')[1], cy = bindOf('chest')[1], wy = bindOf('spine')[1], hy = bindOf('hips')[1], w = o.wide || 1;
  const lv = [['chest', 0, sy + 0.022 * h, -0.004 * h, sk.sx * 0.5, 0.03 * h], ['chest', 0, sy - 0.012 * h, 0, sk.sx * 1.12 * w, 0.055 * h], ['chest', 0, cy, 0, 0.092 * h * fw * w, 0.066 * h * fw], ['spine', 0, wy, 0, (o.waist || 0.074) * h * fw * w, 0.058 * h * fw]];
  if (o.hem !== undefined) { lv.push(['hips', 0, hy, 0, 0.088 * h * fw * w * (1 + (o.flare || 0.1) * 0.5), 0.07 * h * fw * (1 + (o.flare || 0.1) * 0.5)], ['hips', 0, hy - o.hem, 0, 0.092 * h * fw * w * (1 + (o.flare || 0.1)), 0.076 * h * fw * (1 + (o.flare || 0.1))]); }
  else lv.push(['hips', 0, hy + 0.01 * h, 0, 0.08 * h * fw * w, 0.064 * h * fw]);
  return tube(c, lv, { k: 2 });
}
/** The crossed collar (right side under, left over) as two strips on the front of the chest; c the band, under the paper seen in the V. */
function collar(c, o) {
  o = o || {}; const f = face('chest', 0, 0, 1); if (f < 0.12) return; const sk = TY.sk, h = sk.h, ny = bindOf('neck')[1] - 0.012 * h, wy = o.y === undefined ? bindOf('spine')[1] + 0.02 * h : o.y, z = 0.058 * h * sk.fw, w = (o.w || 0.026) * h, x = 0.048 * h, my = (ny + wy) / 2 + 0.01 * h;
  if (o.under) poly(o.under, [P('chest', x, ny + 0.01 * h, 0.01 * h), P('chest', -x, ny + 0.01 * h, 0.01 * h), P('chest', 0.004 * h, my - 0.01 * h, z)], 1);
  strip(c, [P('chest', x, ny + 0.014 * h, 0.012 * h), P('chest', x * 0.75, ny - 0.03 * h, z * 0.8), P('chest', -x * 0.15, my - 0.012 * h, z * 1.05)], w, { print: 1 });
  strip(c, [P('chest', -x, ny + 0.014 * h, 0.012 * h), P('chest', -x * 0.75, ny - 0.03 * h, z * 0.8), P('chest', x * 0.35, my - 0.02 * h, z * 1.05), P('spine', x * 1.25, wy, z * 0.9)], w, { print: 1 });
}
/** A mitten with a thumb at the end of an arm. */
function hand(s, c, k) {
  const h = TY.sk.h, a = joint('hand' + s), b = tailOf('hand' + s); let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); if (l < 0.006) { dx = 0; dy = -1; } else { dx /= l; dy /= l; }
  const q = 0.052 * h * (k || 1), th = (face('chest', 0, 0, 1) >= 0 ? 1 : -1) * (s === 'R' ? 1 : -1), at = (u, v) => [a[0] + dx * u * q - dy * v * q, a[1] + dy * u * q + dx * v * q];
  const own = !open; if (own) begin(); blob(c, [at(-0.35, -0.34), at(0.35, -0.48), at(0.95, -0.36), at(1.18, 0.02), at(0.95, 0.4), at(0.3, 0.46), at(-0.35, 0.34)], 0, 2);
  strip(c, [at(0.12, 0.3 * th), at(0.5, 0.72 * th), at(0.84, 0.74 * th)], [0.3 * q, 0.32 * q, 0.24 * q], { cap: 1, k: 2 }); if (own) end();
}
/** An arm of two cut strips with a pin at the elbow, a hand at the end. o {w [shoulder, elbow, wrist] share of h, skin, bare (the forearm is skin), cuff colour, z}. */
function arm(s, c, o) {
  o = o || {}; const h = TY.sk.h, A = joint('uarm' + s), B = joint('farm' + s), C = joint('hand' + s), w = o.w || [0.062, 0.056, 0.05];
  begin(o.z !== undefined ? o.z : (A[2] + B[2] + C[2]) / 3 + 0.03 + (o.dz || 0));
  if (o.hand !== 0) hand(s, o.skin, o.hand);
  const e = lerp2(B, C, 0.96);
  if (o.bare) { strip(o.skin, [B, e], [w[1] * h * 0.8, w[2] * h * 0.72], { cap0: 1 }); strip(c, [A, lerp2(A, B, 1.12)], [w[0] * h, w[1] * h * 1.15], { cap0: 1 }); }
  else { strip(c, [B, e], [w[1] * h, w[2] * h], { cap0: 1 }); strip(c, [A, B], [w[0] * h, w[1] * h], { cap0: 1, cap: 1 }); if (o.cuff) strip(o.cuff, [lerp2(B, C, 0.8), lerp2(B, C, 0.99)], w[2] * h * 1.1, { print: 1 }); }
  if (D.near && o.pin) disc(o.pin, B, 0.0085 * h, undefined, 1);
  end();
}
/** A wide sleeve (chain slv<s>): a hanging panel from shoulder to wrist, open at the hand. o {skin, trim colour at the mouth, w, lining}. */
function wide(s, c, o) {
  o = o || {}; const h = TY.sk.h, A = joint('uarm' + s), B = joint('farm' + s), C = joint('hand' + s), S = chainPts('slv' + s), T = S[S.length - 1], w = o.w || 1;
  const drop = Math.hypot(T[0] - C[0], T[1] - C[1]) || 1e-6, gx = (T[0] - C[0]) / drop, gy = (T[1] - C[1]) / drop; let ux = C[0] - B[0], uy = C[1] - B[1]; const l = Math.hypot(ux, uy);
  if (l < 0.045 * h) { ux = gx; uy = gy; } else { ux /= l; uy /= l; }
  // the open end: from the wrist's upper edge down along the hang of the sleeve
  let vx = -uy, vy = ux, pv = gx * vx + gy * vy; if (Math.abs(pv) < 0.3 ? vx * (C[0] - joint('chest')[0]) < 0 : pv < 0) { vx = -vx; vy = -vy; pv = -pv; }
  const al = Math.max(0, gx * ux + gy * uy) * drop, wd = Math.max(0.105 * h * w, Math.abs(pv) * drop), W0 = 0.058 * h * w, W1 = 0.066 * h * w, up = 0.044 * h * w;
  const p0 = [C[0] + ux * 0.012 * h - vx * up, C[1] + uy * 0.012 * h - vy * up], p1 = [C[0] + ux * (0.02 * h + al) + vx * wd, C[1] + uy * (0.02 * h + al) + vy * wd], el = [B[0] + vx * W1, B[1] + vy * W1];
  begin(o.z !== undefined ? o.z : (A[2] + B[2] + C[2]) / 3 + 0.035);
  const lining = o.lining || o.trim, md = lerp2(p0, p1, 0.55); if (lining) { poly(lining, sm([p0, [md[0] + ux * 0.036 * h, md[1] + uy * 0.036 * h], p1, lerp2(p0, p1, 0.5)], true, 3)); }
  if (o.hand !== 0) hand(s, o.skin, o.hand);
  strip(c, [A, B], [W0, W1], { cap0: 1, cap: 1 }); poly(c, [[B[0] - vx * W1 * 0.95, B[1] - vy * W1 * 0.95], p0, p1, lerp2(el, p1, 0.42), el]);
  if (o.trim) { const k = 0.015 * h, q0 = [p0[0] - ux * k, p0[1] - uy * k], q1 = [p1[0] - ux * k * 0.6, p1[1] - uy * k * 0.6]; strip(o.trim, [q0, q1], 0.028 * h, { k: 0, print: 1 }); }
  if (D.near && c !== 0 && o.fold !== 0) ink(o.trim || c, [lerp2(B, p1, 0.2), lerp2(B, p1, 0.72)], 0.007 * h, 0);
  end();
}
/** Both legs, far one first: strips with a pin at the knee, shoes. o {c, w [hip, knee, ankle], shoe, bind (calf cloth), sock, bare}. */
function legs(o) {
  const h = TY.sk.h, w = o.w || [0.082, 0.07, 0.06];
  for (const s of ['R', 'L']) {
    const A = joint('thigh' + s), B = joint('shin' + s), C = joint('foot' + s), T = tailOf('foot' + s), out = face('chest', s === 'R' ? 1 : -1, 0, 0);
    const lap = F_.seat && TY.hems > 0, fw = lap ? 0 : Math.max(0, B[2] - joint('chest')[2] - 0.2) * 1.2; begin((o.z !== undefined ? o.z : joint('chest')[2] - 0.05) + out * 0.02 + fw);
    const dx = T[0] - C[0], dy = T[1] - C[1], l = Math.hypot(dx, dy) || 1e-6, k = 0.05 * h;
    // the shoe: a rounded wedge from heel to toe, short when it points at the eye
    const sx = dx / l, len = Math.max(l, 0.03 * h) + 0.02 * h, up = 0.03 * h;
    if (o.shoe) { const q = (u, v) => [C[0] + dx / l * u - dy / l * v, C[1] + dy / l * u + dx / l * v]; void sx; blob(o.shoe, [q(-0.028 * h, up), q(-0.03 * h, -0.024 * h), q(len * 0.6, -0.028 * h), q(len, -0.02 * h), q(len * 0.98, 0.008 * h), q(len * 0.45, up * 0.9)], 0, 2); }
    if (lap) { end(); continue; }   // seated in a robe: only the shoes show under it
    strip(o.bind || o.c, [lerp2(B, C, 0.1), lerp2(B, C, 1.0)], [w[1] * h * (o.bind ? 0.86 : 1), w[2] * h], { cap0: 1 });
    strip(o.c, [A, B, lerp2(B, C, o.bind ? 0.28 : 0.05)], [w[0] * h, w[1] * h * 1.02, w[1] * h * (o.bind ? 1.06 : 0.9)], { cap: 1, k: 2 });
    if (o.sock) strip(o.sock, [lerp2(B, C, 0.8), C], w[2] * h * 1.02, { print: 1 });
    if (D.near && o.pin) disc(o.pin, B, 0.0085 * h, undefined, 1);
    end(); void k;
  }
}

// ------------------------------------------------------------------ the head: a flat face that turns inside its hair
/* Points of the face lie on an ellipsoid at (a, b) = azimuth from her own front (+ to her right), height angle; a point that has gone behind the edge stays
   on the edge, so one drawing serves every side: front, three-quarter, profile, and from behind only hair is left. */
const FRINGE = { // the edge of the hair over the forehead, from her right temple to her left: [a / temple, b]
  cut: [[1, -0.25], [0.92, 0.16], [0.7, 0.05], [0.5, 0.33], [0.24, 0.13], [0.04, 0.42], [-0.2, 0.16], [-0.46, 0.35], [-0.66, 0.06], [-0.92, 0.18], [-1, -0.25]],
  part: [[1, -0.55], [0.93, -0.05], [0.72, 0.26], [0.4, 0.52], [0.05, 0.8], [-0.05, 0.8], [-0.4, 0.52], [-0.72, 0.26], [-0.93, -0.05], [-1, -0.55]],
  side: [[1, -0.3], [0.9, 0.18], [0.55, 0.62], [0.4, 0.66], [0.1, 0.36], [-0.3, 0.17], [-0.62, 0.05], [-0.9, -0.1], [-1, -0.45]],
  high: [[1, 0.02], [0.82, 0.46], [0.45, 0.66], [0, 0.72], [-0.45, 0.66], [-0.82, 0.46], [-1, 0.02]],
  hime: [[1, -0.7], [0.88, -0.6], [0.84, 0.17], [0.45, 0.22], [0, 0.24], [-0.45, 0.22], [-0.84, 0.17], [-0.88, -0.6], [-1, -0.7]],
};
const JAW = [[-1, -0.2], [-0.93, -0.52], [-0.66, -0.94], [-0.24, -1.3], [0.24, -1.3], [0.66, -0.94], [0.93, -0.52], [1, -0.2]], TEMPLE = 1.14;
const HD = { C: null, ux: 0, uy: 1, th: 0, rx: 0, ry: 0, rz: 0 };
/** Head frame of this picture (call once before head points are used; head() does). */
function headFrame() {
  const sk = TY.sk, [cx, cy, cz] = sk.headC, [rx, ry, rz] = sk.headR, C = P('head', cx, cy, cz), t = P('head', cx, cy + ry, cz); HD.C = [C[0], C[1], C[2]]; HD.rx = rx; HD.ry = ry; HD.rz = rz;
  const l = Math.hypot(t[0] - C[0], t[1] - C[1]); if (l > 0.02) { HD.ux = (t[0] - C[0]) / l; HD.uy = (t[1] - C[1]) / l; } else { HD.ux = 0; HD.uy = 1; }
  HD.th = Math.atan2(face('head', 1, 0, 0), face('head', 0, 0, 1)); // where the eye stands round her head: 0 in front, ±π behind
  return HD;
}
/** A point of the head: azimuth a, height angle b, k × the radius. keep: it stays on the visible edge when it goes behind. */
function hp(a, b, k, keep) {
  if (keep) a = clamp(a - HD.th, -Math.PI / 2, Math.PI / 2) + HD.th;
  const sk = TY.sk, c = sk.headC, r = sk.headR; k = k || 1; const cb = Math.cos(b) * k; return P('head', c[0] + r[0] * Math.sin(a) * cb, c[1] + r[1] * Math.sin(b) * k, c[2] + r[2] * Math.cos(a) * cb);
}
/** How far a point of the head is turned to the eye (1 full, ≤ 0 hidden). */
const hv = (a) => { let d = a - HD.th; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.cos(d); };
/** Picture point at (x, y) in head units (rx across, ry up along her own up). */
const hu = (x, y) => [HD.C[0] + HD.uy * x * HD.rx + HD.ux * y * HD.ry, HD.C[1] - HD.ux * x * HD.rx + HD.uy * y * HD.ry];
/** o {c papers with skin, hair, eye, lip; fringe, low (how far the hair reaches down, −1 … 0 of the head), vol, blush, old, brow, open (eye size), cut (strands)}. Draws neck, head, hair, face at key D.z. */
function head(o) {
  const c = o.c, f = F_, ex = Math.round(f.expr || 0), near = D.near; headFrame(); const { rx, ry } = HD, back = 0.5 - 0.5 * Math.cos(HD.th), sideS = -Math.sin(HD.th); // sideS > 0: she looks to the right of the picture
  // neck
  begin(D.z - 0.02); { const n = joint('neck'), b = hu(0, -0.6); strip(c.skin_, [[n[0], n[1] - 0.02], b], 0.34 * rx * 2 * 0.62, { k: 0 }); } end();
  const low = (o.low === undefined ? -0.72 : o.low) * (1 - back) + Math.min(-0.62, o.low === undefined ? -0.72 : o.low) * back, vol = o.vol || 1.1, sh = -sideS * 0.13;
  begin(D.z + 0.02);
  disc(c.skin, HD.C, rx * 0.97, ry * 0.98, 0, HD.uy, -HD.ux);
  if (!o.bald) { // the hair: one sheet from crown to nape
    const p = []; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, x = Math.sin(a), y = Math.cos(a), yy = y < 0 ? Math.max(y * 1.05, low - 0.02 * (i & 1)) : y; p.push(hu(x * vol * (y < 0 && y < low ? 0.96 : 1) + sh, yy * (y > 0 ? 1.02 + (vol - 1) * 0.9 : 1) + (y > 0 ? 0.03 : 0))); }
    poly(c.hair, sm(p, true, 2)); }
  // the face
  const T = o.temple || TEMPLE, m = []; for (const [a, b] of FRINGE[o.fringe || 'cut']) m.push(hp(a * T, b, 1, true)); for (const [a, b] of JAW) m.push(hp(a * T, b, 1.0, true));
  if (Math.abs(HD.th) < 2.5) poly(c.skin, m, 1);
  // strands: two or three cuts in the second tone
  if (!o.bald && o.strands !== 0) { const n = back > 0.5 ? 3 : 2; for (let i = 0; i < n; i++) { const u = back > 0.5 ? (i - 1) * 0.5 : (i ? -0.62 : 0.62), y0 = 0.96 - Math.abs(u) * 0.22, y1 = back > 0.5 ? Math.max(low * 0.86, -0.86) : 0.52 - 0.1 * i; strip(c.hair_, [hu(u * 0.35 + sh, y0), hu(u * 0.8 + sh, (y0 + y1) * 0.55), hu(u * 0.98 + sh, y1)], [0.02 * rx, 0.12 * rx, 0.03 * rx], { print: 1 }); } }
  if (Math.abs(HD.th) < 2.1) {
    if (Math.abs(sideS) > 0.55) { const q = hp(0, -0.3, 1.12), a = hp(0, -0.12, 0.98, true), b = hp(0, -0.44, 0.98, true); if (hv(0) > -0.35) poly(c.skin, [a, q, b]); } // the nose, only in profile
    for (const s of [1, -1]) {
      const a = s * (o.wideset || 0.43), v = hv(a); if (v > 0.1) eye(o, c, a, v, s, ex, near, f);
      const bl = hv(s * 0.8); if (o.blush !== 0 && bl > 0.15) { const q = hp(s * 0.76, -0.5); D.alpha = 0.5; disc(c.blush, q, rx * 0.17 * (0.4 + 0.6 * bl), ry * 0.085, 1, HD.uy, -HD.ux); D.alpha = 1; }
    }
    const mv = hv(0); if (mv > 0.05 && o.mouth !== 0) mouth(c, mv, ex);
  }
  end();
}
function eye(o, c, a, v, s, ex, near, f) {
  const { rx, ry } = HD, e = hp(a + clamp(f.look[0], -1, 1) * -0.03, -0.13), sx = 0.4 + 0.6 * v, w = 0.165 * rx * sx, k = o.open || 1, X = HD.uy, Y = -HD.ux, out = -s; // out: outward across the picture
  const at = (x, y) => [e[0] + X * x * w - Y * y * ry, e[1] + Y * x * w + X * y * ry];
  const lash = c.ink, shut = ex === EXPR.serene || ex === EXPR.wince || f.blink > 0.02, big = ex === EXPR.wonder ? 1.14 : ex === EXPR.firm || ex === EXPR.strain ? 0.88 : 1, hh = 0.235 * ry * k * big;
  if (shut) { const u = ex === EXPR.wince ? -1 : 1; ink(lash, [at(-1.05, 0.02 * u), at(0, -0.075 * u), at(1.05, 0.02 * u)], 0.052 * ry); if (ex !== EXPR.wince) ink(lash, [at(out * 0.95, 0.01), at(out * 1.4, 0.05)], 0.036 * ry); }
  else {
    disc(lash, e, w, hh, 1, X, Y); disc(c.eye, at(0, -hh / ry * 0.36), w * 0.74, hh * 0.5, 1, X, Y);
    ink(lash, [at(-out * 0.85, hh / ry * 0.72), at(out * 0.35, hh / ry * 1.06), at(out * 1.32, hh / ry * 0.74)], 0.05 * ry);
    disc(c.white, at(-0.32, hh / ry * 0.38), w * 0.34, hh * 0.24, 1); if (near) disc(c.white, at(0.36, -hh / ry * 0.42), w * 0.17, hh * 0.11, 1);
  }
  // the brow: a short stroke that carries the mood
  const t = ex === EXPR.firm || ex === EXPR.strain ? -0.06 : ex === EXPR.wince ? 0.07 : 0.01, up = (o.brow || 0.36) + (ex === EXPR.wonder ? 0.05 : 0), b = o.old ? 0.075 : 0.034; const bc = o.browC || c.hair_;
  ink(bc, [at(-out * 0.9, up + t), at(0, up + 0.035), at(out * 1.05, up - t * 0.5 - 0.01)], b * ry);
}
function mouth(c, v, ex) {
  const { rx, ry } = HD, m = hp(0, -0.66), w = 0.2 * rx * (0.35 + 0.65 * v), X = HD.uy, Y = -HD.ux, at = (x, y) => [m[0] + X * x * w - Y * y * ry, m[1] + Y * x * w + X * y * ry], L = c.lip;
  if (ex === EXPR.wonder) disc(L, at(0, 0), w * 0.42, 0.075 * ry, 1, X, Y);
  else if (ex === EXPR.strain) blob(L, [at(-0.7, 0.04), at(0.7, 0.04), at(0.55, -0.07), at(-0.55, -0.07)], 1, 2);
  else if (ex === EXPR.firm) ink(L, [at(-0.55, 0), at(0.55, 0)], 0.034 * ry);
  else if (ex === EXPR.wince) ink(L, [at(-0.7, -0.03), at(-0.2, 0.02), at(0.25, -0.02), at(0.7, 0.02)], 0.034 * ry);
  else { const k = ex === EXPR.smile ? 1 : 0.62; ink(L, [at(-0.95 * k, 0.03), at(0, -0.045 * (0.6 + k * 0.6)), at(0.95 * k, 0.03)], 0.036 * ry); }
}

// ------------------------------------------------------------------ her halo in a duel
const SHP = () => WB.paperkit.shape;
let haloShapes = null;
const HALOS = {
  lantern: { n: 8, s: 0.26, c: ['glow', 'gold'], glow: 1 }, wind: { n: 7, s: 0.42, c: ['main', 'white'] }, leaf: { n: 11, s: 0.36, c: ['main', 'second'] }, maple: { n: 11, s: 0.34, c: ['main', 'gold'] }, spindle: { n: 9, s: 0.34, c: ['white', 'main'] },
  flame: { n: 9, s: 0.38, c: ['main', 'white'], glow: 0.4 }, pebble: { n: 9, s: 0.22, c: ['white', 'accent'] }, frost: { n: 6, s: 0.44, c: ['white', 'main'] }, sun: { n: 9, s: 0.26, c: ['gold', 'main'], glow: 0.6 }, moon: { n: 7, s: 0.2, c: ['gold', 'white'], glow: 0.4 } };
function halo(style, c) {
  const i = NI.halo; if (i === undefined) return; const k = F_.bscale[i - NBODY]; if (k < 0.04) return;
  if (!haloShapes) { const S = SHP(); haloShapes = { lantern: [[-0.2, -0.5], [0.2, -0.5], [0.42, -0.25], [0.42, 0.25], [0.2, 0.5], [-0.2, 0.5], [-0.42, 0.25], [-0.42, -0.25]], wind: [[-0.1, -0.5], [0.32, -0.2], [0.3, 0.2], [-0.1, 0.5], [0.08, 0.12], [0.02, -0.15]], leaf: S.leaf(0.62), maple: S.maple(), spindle: S.leaf(0.3), flame: [[0, -0.5], [0.28, -0.26], [0.26, 0.02], [0.08, 0.18], [0.1, 0.5], [-0.16, 0.2], [-0.3, -0.06], [-0.24, -0.32]], pebble: S.scallop(5, 0.1, 3), frost: S.star(6, 0.3), sun: S.pinked(10, 0.26), moon: S.star(5, 0.45) }; }
  const h = TY.sk.h, a0 = TY.bones[i - NBODY].at, R = h < 0.8 ? 0.55 : 0.62 * h, q = (a, r) => P(i, a0[0] + Math.sin(a) * r, a0[1] + Math.cos(a) * r, a0[2]), o = HALOS[style], u = R * k, pts = [];
  D.z = q(0, 0)[2] - 0.02; const ring = c.gold, turn = q(0, R), m = q(0, 0), rot = Math.atan2(-(turn[0] - m[0]), turn[1] - m[1]);
  for (let j = 0; j <= 24; j++) pts.push(q(j / 24 * TAU, R)); strip(style === 'moon' ? c.gold : ring, pts, 0.035 * u, { k: 0 });
  if (style === 'moon') { const e = []; for (let j = 0; j <= 16; j++) e.push(q(-2.3 + 4.6 * j / 16, R * 1.02)); for (let j = 16; j >= 0; j--) { const a = -2.3 + 4.6 * j / 16, b = q(a, R * 0.8), z = q(0, R * 0.17); e.push([b[0] + z[0] - m[0], b[1] + z[1] - m[1]]); } poly(c.gold, e); }
  if (style === 'frost') for (let j = 0; j < 6; j++) strip(c.white, [q(j / 6 * TAU, R * 0.2), q(j / 6 * TAU, R)], [0.05 * u, 0.09 * u], { k: 0 });
  D.glow = o.glow || 0;
  for (let j = 0; j < o.n; j++) { const a = j / o.n * TAU, p = q(a, R); stamp(c[o.c[j % 2]] || c.main, haloShapes[style], p, o.s * u * (style === 'sun' && j === 0 ? 1.7 : 1), rot - a); }
  D.glow = 0;
}

// ------------------------------------------------------------------ one picture
/** Draw figure f as seen from azimuth az, the picture tilted by el (rad), near = with the small prints. Returns D.box {x0, x1, y0, y1 (m round her root), n triangles, pieces}. */
function cut(f, az, el, near) {
  const T = f.type; F_ = f; TY = T; S_ = f.skin; NI = T.nameIdx; ks = f.scale || 1; ox = f.rootP[0]; oy = f.rootP[1]; oz = f.rootP[2];
  const sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el || 0), ce = Math.cos(el || 0);
  Rx = -ca; Rz = sa; Ux = -sa * se; Uy = ce; Uz = -ca * se; Dx = sa * ce; Dy = se; Dz = ca * ce;
  nt = 0; np = 0; open = false; ri = 0; D.z = 0; D.glow = 0; D.alpha = 1; D.near = near !== false; D.az = az; D.el = el || 0; D.f = f; D.h = T.sk.h; D.front = face('chest', 0, 0, 1);
  box.x0 = box.y0 = 1e9; box.x1 = box.y1 = -1e9;
  if (HALO[T.who]) halo(HALO[T.who], T.pal);
  (T.spec.draw || defs.generic.draw)(D, f, f.pal || T.pal); if (f.cup) cup(f, f.pal || T.pal); // f.pal: a figure in other papers (the traveller's coat)
  end(); box.n = nt; box.pieces = np; return box;
}
const SHX = 0.012, SHY = -0.02, EDGE = 0.005, SHADE = 0.17;
/** Write the last picture into out from triangle `at` on: 12 numbers each (x0 y0 x1 y1 · x2 y2 glow alpha · r g b (square root of the paper) kind 1 paper, 0 shade), place = (p − (cx, cy)) · k + (px, py). Returns the next free triangle. */
function emit(out, at, cx, cy, k, px, py, max) {
  for (let i = 0; i < np; i++) { let j = i - 1; const z = PZ[i]; while (j >= 0 && PZ[ORD[j]] > z) { ORD[j + 1] = ORD[j]; j--; } ORD[j + 1] = i; }
  const X = px - cx * k, Y = py - cy * k, near = D.near; let n = at;
  for (let q = 0; q < np; q++) {
    const p = ORD[q], a = PA[p], b = PB[p];
    for (let pass = near ? 0 : 0; pass < 3; pass++) {
      if (pass === 1 && !near) continue;
      const dx = X + (pass === 0 ? SHX * k : pass === 1 ? -EDGE * k : 0), dy = Y + (pass === 0 ? SHY * k : pass === 1 ? EDGE * k : 0);
      for (let t = a; t < b; t++) {
        const o = t * 12; if (pass < 2 && TRI[o + 11] < 0.5) continue; if (n >= max) return n; const w = n++ * 12;
        out[w] = TRI[o] * k + dx; out[w + 1] = TRI[o + 1] * k + dy; out[w + 2] = TRI[o + 2] * k + dx; out[w + 3] = TRI[o + 3] * k + dy; out[w + 4] = TRI[o + 4] * k + dx; out[w + 5] = TRI[o + 5] * k + dy;
        if (pass === 0) { out[w + 6] = 0; out[w + 7] = SHADE; out[w + 8] = 0; out[w + 9] = 0; out[w + 10] = 0.02; out[w + 11] = 0; }
        else { const e = pass === 1 ? 0.5 : 0; out[w + 6] = TRI[o + 9]; out[w + 7] = TRI[o + 10]; out[w + 8] = Math.sqrt(TRI[o + 6] + (1 - TRI[o + 6]) * e); out[w + 9] = Math.sqrt(TRI[o + 7] + (0.98 - TRI[o + 7]) * e); out[w + 10] = Math.sqrt(TRI[o + 8] + (0.94 - TRI[o + 8]) * e); out[w + 11] = 1; }
      }
    }
  }
  return n;
}

/** A shallow cone of paper seen from anywhere (straw hat, parasol): brim centre a and axis d (unit) in the frame of a bone, brim radius r, height hgt (m). c the paper, c2 the second tone of its folds.
    o {min (least visible tilt), n folds, scallop, inside (paper of the underside), up (never show the underside)}. Returns at(x, y): a point in units of r on it (y up the axis). */
function cone(bone, a, d, r, hgt, c, c2, o) {
  o = o || {}; const O = P(bone, a[0], a[1], a[2]), A = P(bone, a[0] + d[0] * 0.2, a[1] + d[1] * 0.2, a[2] + d[2] * 0.2); let ud = face(bone, d[0], d[1], d[2]); if (o.up && ud < 0) ud = 0;
  let ux = A[0] - O[0], uy = A[1] - O[1]; const l = Math.hypot(ux, uy); if (l < 0.03) { ux = 0; uy = 1; } else { ux /= l; uy /= l; }
  const m = Math.max(o.min || 0.24, Math.abs(ud) * 0.97), hc = hgt / r * Math.sqrt(Math.max(0.04, 1 - ud * ud)), under = ud < -0.24, n = o.n || 9, top = hc + m * 0.1, wide = Math.abs(ud) > 0.55;
  const at = (x, y) => [O[0] + uy * x * r + ux * y * r, O[1] - ux * x * r + uy * y * r], rim = (f, k) => at(Math.sin(f) * (k || 1), -Math.cos(f) * m * (k || 1));
  const own = !open; if (own) begin(); const N = o.scallop ? n * 4 : 26, B = []; for (let i = 0; i < N; i++) { const f = i / N * TAU, k = o.scallop ? 1 - o.scallop * (0.5 - 0.5 * Math.cos(f * n)) : 1; B.push(rim(f, k)); }
  poly(under ? o.inside || c2 : c, B);
  if (!under) poly(c, sm([at(-0.93, m * 0.28), at(-0.55, m * 0.3 + hc * 0.36), at(-0.2, top * 0.88), at(0, top), at(0.2, top * 0.88), at(0.55, m * 0.3 + hc * 0.36), at(0.93, m * 0.28), at(0, -m * 0.4)], true, 3));
  const ap = under ? at(0, 0) : at(0, top * 0.94);
  if (o.panels) { for (let i = 0; i < n; i++) { const f0 = (i + 0.0) / n * TAU, f1 = (i + 0.5) / n * TAU; if (!under && !wide && (Math.cos(f0) < -0.2 || Math.cos(f1) < -0.2)) continue; const p = rim(f0, 0.98), q = rim((f0 + f1) / 2, 0.98), w = rim(f1, 0.98); tri(ap[0], ap[1], p[0], p[1], q[0], q[1], under ? c : c2, 1); tri(ap[0], ap[1], q[0], q[1], w[0], w[1], under ? c : c2, 1); } }
  else for (let i = 0; i < n; i++) { const f = wide || under ? i / n * TAU : (i / (n - 1) - 0.5) * Math.PI * 0.96, q = rim(f - 0.028, 0.97), w = rim(f + 0.028, 0.97); tri(ap[0], ap[1], q[0], q[1], w[0], w[1], under ? c : c2, 1); }
  if (own) end(); at.m = m; at.hc = hc; at.wide = wide; at.under = under; return at;
}
/** The ring round a cone at share k of its radius (a hat band). */
function ring(c, at, k, w) { if (at.under) return; const p = [], n = 16; for (let i = 0; i <= n; i++) { const f = at.wide ? i / n * TAU : (i / n - 0.5) * Math.PI * 1.02; p.push(at(Math.sin(f) * k, at.hc * (1 - k) * 0.86 + at.m * 0.04 - Math.cos(f) * at.m * k)); } strip(c, p, w, { k: 0 }); }
/** A flat plate fixed to a bone: bind points [x, y, z][]. */
const plate = (c, bone, pts, print, k) => { const q = pts.map((p) => P(bone, p[0], p[1], p[2])); poly(c, k ? sm(q, true, k) : q, print); };
/** A straight rod between two bind points of a bone. */
const rod = (c, bone, a, b, w, o) => strip(c, [P(bone, a[0], a[1], a[2]), P(bone, b[0], b[1], b[2])], w, o || { k: 0, cap: 1, cap0: 1 });
/** A small cup in the hand f.cup ('R' | 'L'): guests at the fair. */
function cup(f, c) {
  const a = joint('hand' + f.cup), b = tailOf('hand' + f.cup), x = a[0] + (b[0] - a[0]) * 0.9, y = a[1] + (b[1] - a[1]) * 0.9 + 0.012, w = 0.05; begin(Math.max(a[2], joint('chest')[2]) + 0.17);
  poly(c.white, [[x - w * 0.62, y - 0.035], [x + w * 0.62, y - 0.035], [x + w, y + 0.045], [x - w, y + 0.045]]); poly(c.accent || c.red || c.main, [[x - w * 0.86, y + 0.016], [x - w * 0.76, y - 0.004], [x + w * 0.76, y - 0.004], [x + w * 0.86, y + 0.016]], 1); end();
}
/** A robe of two sheets on the hem chains: the border sheet, the main sheet a little shorter. o {t, z, fold (pleat tone), n pleats, teeth}. */
/** The hull of round places [x, y, r] in the picture, counter-clockwise. */
function hull(L) {
  const p = []; for (const q of L) for (let i = 0; i < 12; i++) p.push([q[0] + Math.cos(i / 12 * TAU) * q[2], q[1] + Math.sin(i / 12 * TAU) * q[2]]); p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (P) => { const o = []; for (const q of P) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= 1e-9) o.pop(); o.push(q); } o.pop(); return o; };
  return half(p).concat(half(p.slice().reverse()));
}
/** 8r A robe on somebody who SITS (f.seat): one sheet from the waist over the seat and the knees down to the ankles, a fold where it breaks at the knees. The chains of the standing robe are left out. */
function seatRobe(border, main, o) {
  const h = TY.sk.h, w = joint('spine'), p = joint('hips'), kr = joint('shinR'), kl = joint('shinL'), ar = joint('footR'), al = joint('footL'), z = o.z === undefined ? joint('chest')[2] - 0.02 : o.z, back = face('hips', 0, 0, 1) < 0;
  const at = (up, r) => hull([[w[0], w[1], 0.075 * h], [p[0], p[1], 0.115 * h], [p[0], p[1] - 0.12 * h, 0.105 * h], [kr[0], kr[1], 0.075 * h], [kl[0], kl[1], 0.075 * h], [ar[0], ar[1] + up, r], [al[0], al[1] + up, r]]);
  const B = at(0.035 * h, 0.075 * h), M = at(0.085 * h, 0.078 * h); if (border) { begin(z); poly(border, B); end(); } begin(z + 0.002); poly(main, border ? M : B);
  const E = { L: [], R: [] }, Q = border ? M : B; let y0 = 1e9, y1 = -1e9; for (const q of Q) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  for (let i = 0; i <= 8; i++) { const y = y1 + (y0 - y1) * (0.02 + 0.96 * i / 8); let a = 1e9, b = -1e9; for (let k = 0; k < Q.length; k++) { const u = Q[k], v = Q[(k + 1) % Q.length]; if ((u[1] - y) * (v[1] - y) <= 0 && u[1] !== v[1]) { const x = u[0] + (v[0] - u[0]) * (y - u[1]) / (v[1] - u[1]); a = Math.min(a, x); b = Math.max(b, x); } } E.L.push([b, y]); E.R.push([a, y]); }
  if (o.fold) { const ky = Math.max(kr[1], kl[1]) + 0.045 * h, cx = (kr[0] + kl[0]) / 2, hx = (ar[0] + al[0]) / 2; if (!back) { ink(o.fold, [[cx - 0.1 * h, ky - 0.02 * h], [cx, ky], [cx + 0.1 * h, ky - 0.02 * h]], 0.012 * h); for (const s of [-0.05, 0.035]) strip(o.fold, [[cx + s * h, ky - 0.03 * h], [hx + s * h * 1.7, Math.min(ar[1], al[1]) + 0.02 * h]], [0.006 * h, 0.024 * h], { print: 1, k: 0 }); } else for (const s of [-0.05, 0.04]) strip(o.fold, [[p[0] + s * h * 0.6, p[1] - 0.02 * h], [p[0] + s * h * 1.5, p[1] - 0.2 * h]], [0.006 * h, 0.022 * h], { print: 1, k: 0 }); }
  end(); return E;
}
function robe(border, main, o) {
  if (F_.seat) return seatRobe(border, main, o || {});
  o = o || {}; const q = cols('hem', TY.hems), z = o.z === undefined ? joint('chest')[2] - 0.02 : o.z; D.z = z; if (border) fall(border, q, { half: true, w0: 0.05, teeth: o.teeth });
  D.z = z + 0.002; begin(); const E = fall(main, q, { half: true, t: border ? o.t || 0.91 : 1, w0: 0.05, teeth: border ? null : o.teeth });
  if (o.fold) { const n = o.n || 3; for (let i = 0; i < n; i++) { const u = (i + 1) / (n + 1); pleats(o.fold, E, [[0.5 + (u - 0.5) * 0.45, u, 0.055]], 0.12, 0.995); } }
  end(); return E;
}
/** Long hair on the chains hair0 …: one sheet with two or three cuts. o {len cut 0..1, teeth, tie [colour, t]}. */
function longHair(c, o) {
  o = o || {}; const q = cols('hair', TY.hairs); D.z = joint('chest')[2] + 0.03 - D.front * 0.2; begin(); const E = fall(c.hair, q, { w0: o.w0 || 0.05, teeth: o.teeth === undefined ? [5, 0.05] : o.teeth });
  pleats(c.hair_, E, [[0.5, 0.3, 0.05], [0.5, 0.62, 0.06], [0.55, 0.85, 0.04]], 0.08, 0.94); end(); if (o.tie) { begin(); band(o.tie[0], E, o.tie[1], o.tie[1] + 0.07, 0, -0.06, 1.06); end(); } return E;
}
Object.assign(D, { P, face, joint, tailOf, bindOf, chain: chainPts, cols, begin, end, tri, poly, blob, sm, disc, stamp, strip, ink, tube, on, band, motif, pleats, fall, panels, lerp: lerp2, torso, collar, hand, arm, wide, legs, head, headFrame, hp, hv, hu, HD, quad, cone, ring, plate, rod, robe, longHair });

WB.charkit = { define, defs, get, types, instance, setRoot, setRootAxis, setSlot, pose, aim, chainPoint, bonePoint, cut, emit, pal, dye, skeleton, EXPR, HALO, BODY, NBODY, D, math: { qeuler, qmul, qrot, qarc, qslerp, sstep, clamp } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
