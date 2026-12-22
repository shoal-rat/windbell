/* 精卫 — a girl in the shape of a bird that carries twigs to fill the sea (《山海经·北山经》「其状如乌，文首，白喙，赤足」). Told apart by: small as a child, a feather cloak whose two sides are
   her wings, dark outside and white within, a striped hood with a white beak, bare red feet, a twig with an ember at its end. Colours: night blue-black + white, vermilion.
   She flies out over the rim, lets the twig fall and comes back: again and again. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep, clamp } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const _p = new Float64Array(3);
const OUT = 34, CYC = 16; // m flown out over the rim · s per trip

/** [duelview] 8s In her duel (and while she waits at her gate) the bird is where the rules say she is: no trips out to sea. She beats her wings, leans into the way she flies, keeps her face to the traveller. */
function duelMotion(f, c, st, e) {
  const H = WB.actors.helpers, dt = Math.max(1e-3, c.dt), t = c.t + e.seed * 20, k = (r) => 1 - Math.exp(-r * dt), jump = st.kx === undefined || Math.abs(e.x - st.kx) + Math.abs(e.z - st.kz) > 12;
  const vx = jump || !c.dt ? 0 : (e.x - st.kx) / dt, vz = jump || !c.dt ? 0 : (e.z - st.kz) / dt; st.kx = e.x; st.kz = e.z; st.vx = lerp(st.vx || 0, vx, k(5)); st.vz = lerp(st.vz || 0, vz, k(5));
  const sp = Math.hypot(st.vx, st.vz), q = sstep(3, 16, sp), face = c.rel.yaw, dir = sp > 1 ? Math.atan2(st.vx, st.vz) : face, want = face + clamp(H.angDiff(dir, face), -1.3, 1.3) * 0.75 * q;
  st.h = st.h === undefined || jump ? face : st.h + H.angDiff(want, st.h) * k(6); const side = (st.vx * Math.cos(st.h) - st.vz * Math.sin(st.h)) / 16;
  const sc = f.scale || 1, flap = Math.sin(t * 13), beat = 0.6 + 0.4 * Math.sin(t * 1.7);
  st.fl = 1; e.mid = true; CK.setRoot(f, e.x, e.y + 1 - 0.42 * sc - 0.05 * flap, e.z, st.h, 0.30 + 0.35 * q, clamp(-side, -0.6, 0.6)); // (her middle on the keeper's point: the rules' ring lies round her)
  for (const s of [1, -1]) { const R = s > 0 ? 'R' : 'L'; CK.aim(f, 'uarm' + R, 0, 0, s * (0.12 + 0.62 * flap * beat), 30); CK.aim(f, 'farm' + R, 0, -s * 0.15 * flap, s * 0.24 * flap, 30); CK.aim(f, 'hand' + R, 0, s * 0.1, s * 0.3 * flap, 30); CK.aim(f, 'thigh' + R, 0.9, 0, 0, 10); CK.aim(f, 'shin' + R, 0.8, 0, 0, 10); }
  CK.aim(f, 'neck', -0.5, 0, 0, 12); CK.aim(f, 'head', -0.12, clamp(H.angDiff(face, st.h), -1.1, 1.1) * 0.7, 0, 12);
  f.slot[f.type.nameIdx.twig - CK.NBODY] = 1; f.air[0] = f.air[1] = f.air[2] = 0;
}
CK.define('jingwei', {
  joints() {
    const J = { hips: [0, 0.3, 0], spine: [0, 0.37, 0], chest: [0, 0.44, 0.01], neck: [0, 0.52, 0.01], head: [0, 0.56, 0.015] }, T = { head: [0, 0.8, 0.02] };
    for (const s of [1, -1]) { const R = s > 0 ? 'R' : 'L';
      J['uarm' + R] = [s * 0.07, 0.495, 0]; J['farm' + R] = [s * 0.25, 0.5, -0.01]; J['hand' + R] = [s * 0.44, 0.495, -0.02]; T['hand' + R] = [s * 0.62, 0.48, -0.03];
      J['thigh' + R] = [s * 0.04, 0.29, 0]; J['shin' + R] = [s * 0.042, 0.16, 0.005]; J['foot' + R] = [s * 0.042, 0.03, 0]; T['foot' + R] = [s * 0.045, 0.0, 0.06]; }
    return { J, T, rad: { hips: 0.07, spine: 0.065, chest: 0.065, neck: 0.03, head: 0.1 }, headC: [0, 0.68, 0.02], headR: [0.125, 0.13, 0.12] };
  },
  rig(K) { K.bone('twig', 'head', [0, 0.6, 0.17], { parent: 'chest', at: [0, 0.02, 0.06], rot: [0, 0, 0] }); },
  draw(D, f, c) {
    const zc = D.joint('chest')[2], back = -D.front, t = D.bindOf('twig'), fl = Math.min(1, Math.abs(D.f.fly || 0));
    // legs: red feet
    for (const s of ['R', 'L']) { const a = D.joint('thigh' + s), b = D.joint('shin' + s), e = D.joint('foot' + s), p = D.tailOf('foot' + s); D.z = zc - 0.06; D.strip(c.accent, [a, b, e], 0.034); const dx = p[0] - e[0]; for (const u of [-1, 0, 1]) D.strip(c.accent, [e, [e[0] + dx + u * 0.035, e[1] - 0.035]], [0.026, 0.014], { cap: 1 }); }
    // the tail of the cloak
    { const a = D.P('hips', 0, 0.36, -0.05), b = D.P('hips', 0, 0.12, -0.24 - 0.12 * fl), dx = b[0] - a[0], dy = b[1] - a[1]; D.z = zc - 0.05 + back * 0.09; for (const u of [-1, 1, 0]) { const w = 0.1 + 0.05 * Math.abs(D.front); D.z += 0.001; D.poly(u ? c.main : c.second, [[a[0] - 0.05, a[1]], [a[0] + 0.05, a[1]], [b[0] + u * w + 0.05, b[1] + Math.abs(u) * 0.03], [b[0] + u * w * 1.1 + dx * 0.12, b[1] - 0.05 + dy * 0.05], [b[0] + u * w - 0.05, b[1] + Math.abs(u) * 0.03]]); } }
    // the white dress
    D.z = zc; const E = D.tube(c.white, [['chest', 0, 0.5, 0, 0.055, 0.045], ['chest', 0, 0.42, 0.005, 0.085, 0.075], ['hips', 0, 0.3, 0.005, 0.125, 0.115], ['hips', 0, 0.19, 0.005, 0.165, 0.15]], { k: 3 }); D.begin(zc + 0.002); D.band(c.accent, E, 0.3, 0.42); D.band(c.second, E, 0.88, 0.99); D.end();
    // wings: the cloak's two sides, feathers fanned from the arm
    for (const s of ['R', 'L']) { const A = D.joint('uarm' + s), B = D.joint('farm' + s), C = D.joint('hand' + s), T = D.tailOf('hand' + s), d = s === 'R' ? 1 : -1, z = (A[2] + B[2] + C[2] + T[2]) / 4, dn = D.P('uarm' + s, d * 0.12, 0.2, -0.05), dl = [dn[0] - A[0], dn[1] - A[1]], l = Math.hypot(dl[0], dl[1]) || 1, g = [dl[0] / l, dl[1] / l], ins = D.face('uarm' + s, 0, 0, 1) > 0;
      D.z = zc + (z - zc) * 0.6 + (fl > 0.5 ? 0 : 0.05); const pts = [A, B, C, T], n = 7; for (let i = n - 1; i >= 0; i--) { const u = i / (n - 1) * 3, j = Math.min(2, Math.floor(u)), v = u - j, p = [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * v, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * v], L = 0.3 - 0.05 * Math.abs(u - 1.6), ox = (T[0] - A[0]), oy = (T[1] - A[1]), ol = Math.hypot(ox, oy) || 1, q = [p[0] + g[0] * L * (1 - u * 0.2) + ox / ol * u * 0.075, p[1] + g[1] * L * (1 - u * 0.2) + oy / ol * u * 0.075]; D.z += 0.0005; D.begin(); D.strip(ins ? c.white : i & 1 ? c.second : c.main, [p, q], [0.085, 0.075], { k: 0, cap: 2, cap0: 1 }); D.strip(ins ? c.second : c.white, [[p[0] + (q[0] - p[0]) * 0.86, p[1] + (q[1] - p[1]) * 0.86], q], [0.07, 0.066], { k: 0, cap: 2, print: 1 }); D.end(); }
      D.z += 0.001; D.strip(ins ? c.second : c.main, [A, B, C, T], [0.09, 0.1, 0.085, 0.03], { cap: 2, cap0: 1 }); }
    D.z = zc + 0.14; { const n = D.P('chest', 0, 0.5, 0.05); if (back < 0.4) { D.disc(c.accent, n, 0.02); D.strip(c.accent, [n, [n[0] - 0.03, n[1] - 0.08]], [0.012, 0.022], { k: 0 }); D.strip(c.accent, [n, [n[0] + 0.03, n[1] - 0.085]], [0.012, 0.022], { k: 0 }); } }
    // the hood: a bird's head over hers, striped, with a white beak above the fringe
    D.z = zc + 0.28; D.headFrame(); { const p = []; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, x = Math.sin(a), y = Math.cos(a); p.push(D.hu(x * 1.24, y < 0 ? Math.max(-1.02, y * 1.2) : y * 1.3)); } D.poly(c.main, p); }
    D.z = zc + 0.3; D.head({ c, fringe: 'cut', low: -0.8, vol: 1.04, wideset: 0.46 });
    { const cap = [], N = 12; D.begin(zc + 0.33); for (let i = 0; i <= N; i++) cap.push(D.hp((i / N - 0.5) * 3.4, 0.56 + 0.12 * Math.cos((i / N - 0.5) * 3), 1.16, true)); for (let i = 0; i <= 10; i++) { const a = (0.5 - i / 10) * Math.PI * 1.02; cap.push(D.hu(Math.sin(a) * 1.24, Math.cos(a) * 1.3 + 0.03)); } D.poly(c.main, back > 0.75 ? [] : cap);
      for (const u of [-0.95, -0.5, 0.5, 0.95]) if (D.hv(u) > 0) D.strip(c.white, [D.hp(u, 0.74, 1.2), D.hp(u * 0.8, 1.02, 1.2), D.hp(u * 0.5, 1.2, 1.1)], [0.03, 0.026, 0.008], { print: 1, cap: 2, cap0: 1 });
      D.end(); if (D.hv(0) > -0.3) { D.z = zc + 0.34; const a = D.hp(-0.24, 0.74, 1.18), b = D.hp(0.24, 0.74, 1.18), e = D.hp(0, 0.5, 1.72), m = D.hp(0, 1.0, 1.2); D.poly(c.beak, [a, m, b, e]); D.poly(c.white, [m, b, e], 1); for (const s of [1, -1]) if (D.hv(s * 0.72) > 0) { const q = D.hp(s * 0.72, 0.92, 1.2); D.disc(c.white, q, 0.021, undefined, 1); D.disc(c.ink, q, 0.011, undefined, 1); } } }
    if (back > 0) { D.begin(zc + 0.335); for (const u of [-0.5, 0, 0.5]) D.strip(c.white, [D.hu(u * 1.1, 0.95 - Math.abs(u) * 0.3), D.hu(u * 1.5, 0.1)], [0.026, 0.01], { cap: 2, print: 1 }); D.end(); }
    // the twig, its end smouldering
    { const a = D.P('twig', t[0] - 0.2, t[1] - 0.03, t[2]), b = D.P('twig', t[0] + 0.16, t[1] + 0.02, t[2] + 0.02); D.z = zc + 0.37; D.strip(c.wood, [a, b], 0.018, { k: 0, cap: 1, cap0: 1 }); const m = [(a[0] + b[0]) / 2 + 0.03, (a[1] + b[1]) / 2]; D.strip(c.wood, [m, [m[0] + 0.05, m[1] + 0.06]], 0.012, { k: 0, cap: 1 }); D.glow = 1; D.disc(c.gold, a, 0.024, 0.024); D.disc(c.accent, a, 0.013, undefined, 1); D.glow = 0; }
  },
  motion(f, c, st, e) {
    if (e.kind === 'keeper') { duelMotion(f, c, st, e); return; } // [duelview] 8s
    const H = WB.actors.helpers, dt = c.dt, n = e.ref || {};
    const k = (r) => 1 - Math.exp(-r * dt);
    const t = c.t + e.seed * 20, stage = e.kind === 'stage';
    const px = n.pos ? n.pos.x : e.x, py = n.pos ? n.pos.y : e.y, pz = n.pos ? n.pos.z : e.z, yaw = n.yaw || 0;
    // the trip: perch and pick up a twig (0–4 s) · out over the rim (4–9.5) · let it fall, turn (9.5–10.5) · back (10.5–15) · land
    // she stays on her perch while the traveller is within 15 m, and starts her first trip only after a rest
    if (!stage) { const near = Math.hypot(c.tp.x - px, c.tp.y - py, c.tp.z - pz) < 15, q = st.T === undefined ? 0 : st.T; st.T = q < 3.7 && near ? Math.min(3.6, q + dt) : q + dt; if (st.T >= CYC) st.T -= CYC, st.trip = (st.trip || 0) + 1; }
    const T = stage ? (t % 6 < 3 ? 2 : 7) : st.T;
    const out = sstep(4, 9.5, T) * (1 - sstep(10.5, 15, T)), fly = T > 3.8 && T < 15.4 ? 1 : 0;
    const ti = f.type.nameIdx.twig - CK.NBODY;
    if (T < 2.6) f.slot[ti] = 1; else if (T < 10) f.slot[ti] = 0; else f.slot[ti] = 1; // picked up at 2.6 s, let go at 10 s
    if (T >= 10 && (st.drop || 0) < Math.floor(t / CYC) + 1 && !stage) { st.drop = Math.floor(t / CYC) + 1; }
    const fx = Math.sin(yaw), fz = Math.cos(yaw), side = Math.sin(T * 0.4) * 3 * out;
    const d = OUT * out, alt = fly ? 1.2 + 3 * Math.sin(Math.min(1, out * 1.3) * Math.PI) - 2.5 * sstep(0.7, 1, out) : 0;
    const x = stage ? px : px + fx * d + fz * side, z = stage ? pz : pz + fz * d - fx * side, y = (stage ? py + 0.9 * (T > 3 ? 1 : 0) : py + alt);
    // heading along the path (out, then back), hopping and looking about while perched
    const vx = x - (st.px === undefined ? x : st.px), vz = z - (st.pz === undefined ? z : st.pz);
    st.px = x; st.pz = z;
    const sp = Math.hypot(vx, vz) / Math.max(dt, 1e-3);
    let head = st.h === undefined ? yaw : st.h;
    if (sp > 0.5) head += H.angDiff(Math.atan2(vx, vz), head) * k(5); else if (!fly) head += c.rel.dist < 16 ? H.angDiff(c.rel.yaw + 0.25 * Math.sin(t * 0.7), head) * k(3) : H.angDiff(yaw + Math.PI + 0.6 * Math.sin(t * 0.7), head) * k(2); // she looks out to sea, and turns to whoever comes near
    st.h = head;
    e.x = x; e.y = y; e.z = z;
    const dx = c.tp.x - x, dz = c.tp.z - z;
    c.rel.yaw = Math.atan2(dx, dz); c.rel.dist = Math.hypot(dx, c.tp.y - y, dz); c.rel.pitch = Math.atan2(c.tp.y - y, Math.hypot(dx, dz));
    const hop = fly ? 0 : Math.max(0, Math.sin(t * 5.3)) ** 8 * 0.05 * (T < 2.6 ? 1 : 0.3);
    const bank = fly ? clamp(Math.cos(T * 0.4) * 0.5 * out, -0.5, 0.5) : 0;
    CK.setRoot(f, x, y + hop, z, head, fly ? 0.75 : 0.06, bank);
    // wings: a quick beat in flight (glides on the way out), folded on the perch
    st.fl = lerp(st.fl || 0, fly, k(6));
    const flap = Math.sin(t * 17) * (T > 6 && T < 9 ? 0.35 : 1);
    for (const s of [1, -1]) {
      const R = s > 0 ? 'R' : 'L';
      CK.aim(f, 'uarm' + R, 0, lerp(s * 1.2, 0, st.fl), lerp(-s * 0.55, s * 0.75 * flap, st.fl), 30);
      CK.aim(f, 'farm' + R, 0, lerp(-s * 2.5, -s * 0.15 * flap, st.fl), lerp(0, s * 0.2 * flap, st.fl), 30);
      CK.aim(f, 'hand' + R, 0, lerp(s * 2.3, s * 0.1, st.fl), lerp(0, s * 0.3 * flap, st.fl), 30);
      CK.aim(f, 'thigh' + R, lerp(0, 0.9, st.fl), 0, 0, 10); CK.aim(f, 'shin' + R, lerp(0, 0.8, st.fl), 0, 0, 10);
    }
    // the head: quick looks; down to the ground to pick the twig; toward the traveller when near
    const peck = T > 1.8 && T < 2.6 ? 1 : 0;
    const rel = !fly && c.rel.dist < 8 ? clamp(H.angDiff(c.rel.yaw, head), -1.4, 1.4) : 0;
    const jerk = Math.floor(t * 1.7) % 3 - 1;
    CK.aim(f, 'neck', 0.9 * peck - 0.75 * st.fl, rel * 0.4 + 0.3 * jerk * (1 - st.fl) * (rel ? 0 : 1), 0, 25);
    CK.aim(f, 'head', 0.5 * peck, rel * 0.6, 0.25 * jerk * (1 - st.fl), 25);
    f.air[0] = 0; f.air[1] = 0; f.air[2] = 0;
    f.glow = 0.75 + 0.25 * Math.sin(t * 7.3) * Math.sin(t * 2.9);
    if (e.d < 42 && f.slot[ti] < 0.5) { CK.bonePoint(f, 'twig', -0.07, 0.248, 0.185, _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.9 * f.glow, 0.4 * f.glow, 0.12 * f.glow, 3); }
    if (!fly) H.contact(e, x, py, z, 0.5);
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
