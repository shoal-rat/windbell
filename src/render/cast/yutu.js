/* 玉兔 — the white rabbit that pounds the elixir on the moon (汉乐府「白兔长跪捣药虾蟆丸」). Told apart by: two ears as long as the body, all white, a jade mortar and a pestle taller than itself,
   a small red waistcoat. Colours: white + pink, jade. The ears turn to you before the head does; it stops pounding to look. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep, clamp } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);

CK.define('yutu', {
  joints() {
    const k = 1.5, J = { hips: [0, 0.12, -0.02], spine: [0, 0.2, 0], chest: [0, 0.28, 0.02], neck: [0, 0.34, 0.03], head: [0, 0.37, 0.035] }, T = { head: [0, 0.55, 0.05] };
    for (const s of [1, -1]) { const R = s > 0 ? 'R' : 'L';
      J['uarm' + R] = [s * 0.06, 0.31, 0.05]; J['farm' + R] = [s * 0.065, 0.25, 0.08]; J['hand' + R] = [s * 0.055, 0.2, 0.11]; T['hand' + R] = [s * 0.055, 0.18, 0.13];
      J['thigh' + R] = [s * 0.055, 0.12, -0.02]; J['shin' + R] = [s * 0.07, 0.08, 0.05]; J['foot' + R] = [s * 0.07, 0.025, -0.02]; T['foot' + R] = [s * 0.07, 0.01, 0.1]; }
    for (const o of [J, T]) for (const n in o) for (let i = 0; i < 3; i++) o[n][i] *= k;
    return { J, T, rad: { hips: 0.12, spine: 0.1, chest: 0.09, neck: 0.05, head: 0.12 }, headC: [0, 0.44 * k, 0.055 * k], headR: [0.105 * k, 0.095 * k, 0.1 * k] };
  },
  rig(K) {
    const hr = K.J('handR'); for (const s of [1, -1]) K.bone(s > 0 ? 'earR' : 'earL', 'head', [s * 0.07, 0.76, 0.06]);
    K.bone('mortar', 'hips', [0, 0.18, 0.27]);
    K.bone('pestle', 'handR', [hr[0] - 0.08, hr[1], hr[2] + 0.03]);
  },
  draw(D, f, c) {
    const zc = D.joint('chest')[2], back = -D.front, m = D.bindOf('mortar'), p0 = D.bindOf('pestle');
    // ears first: they are the silhouette
    for (const s of ['R', 'L']) { const d = s === 'R' ? 1 : -1, e = D.bindOf('ear' + s), a = D.P('ear' + s, e[0], e[1] - 0.02, e[2]), b = D.P('ear' + s, e[0] + d * 0.02, e[1] + 0.2, e[2] - 0.02), t = D.P('ear' + s, e[0] + d * 0.055, e[1] + 0.4, e[2] - 0.05); D.z = zc + 0.27 + a[2] * 0.02; D.begin(); D.strip(c.main, [a, b, t], [0.085, 0.13, 0.05], { cap: 2, k: 3 }); if (back < 0.35) D.strip(c.pink, [D.lerp(a, b, 0.3), b, D.lerp(b, t, 0.72)], [0.036, 0.064, 0.02], { cap: 2, k: 3, print: 1 }); D.end(); }
    // tail, haunches, body
    { const q = D.P('hips', 0, 0.17, -0.2); D.z = zc - 0.06 + back * 0.2; D.disc(c.main, q, 0.065); }
    D.z = zc; D.tube(c.main, [['chest', 0, 0.5, 0.03, 0.08, 0.075], ['chest', 0, 0.4, 0.02, 0.115, 0.105], ['hips', 0, 0.2, -0.01, 0.155, 0.15], ['hips', 0, 0.06, -0.01, 0.135, 0.13], ['hips', 0, 0.01, 0, 0.09, 0.09]], { k: 4 });
    { const V = D.tube(0, [['chest', 0, 0.485, 0.03, 0.09, 0.083], ['chest', 0, 0.4, 0.02, 0.124, 0.112], ['hips', 0, 0.255, 0, 0.155, 0.145]], { k: 3 }); D.begin(zc + 0.004); D.band(c.red, V, 0.0, 1, 0, -0.01, 1.01); D.band(c.gold, V, 0.9, 1, 1, -0.01, 1.01); if (back < 0.2) D.strip(c.main, [D.P('chest', 0, 0.49, 0.12), D.P('chest', 0, 0.38, 0.14), D.P('hips', 0, 0.25, 0.155)], [0.02, 0.05, 0.085], { k: 0, print: 1 }); D.end(); }
    for (const s of ['R', 'L']) { const d = s === 'R' ? 1 : -1, a = D.P('hips', d * 0.12, 0.12, 0.03), b = D.P('hips', d * 0.125, 0.025, 0.14); D.z = zc + 0.03 + D.face('hips', d, 0, 0.6) * 0.06; D.disc(c.main, a, 0.085, 0.092); D.strip(c.main, [[a[0], b[1]], b], 0.05, { k: 0, cap: 1, cap0: 1 }); }
    // the mortar and the pestle
    { const q = D.P('mortar', m[0], m[1], m[2]), z = zc + (back < 0 ? 0.12 : -0.14); D.z = z; const R = D.joint('handR'), L = D.joint('handL'), hx = (R[0] + L[0]) / 2, hy = (R[1] + L[1]) / 2, tx = q[0] - hx, ty = q[1] - 0.02 - hy, tl = Math.hypot(tx, ty) || 1, a = [hx + tx * 0.92, hy + ty * 0.92], b = [hx - tx / tl * 0.3, hy - ty / tl * 0.3]; void p0; D.strip(c.wood, [a, b], [0.05, 0.042], { k: 0, cap: 1, cap0: 1 }); D.disc(c.wood, b, 0.036, 0.04);
      D.z = z + 0.003; D.poly(c.jade, [[q[0] - 0.13, q[1] + 0.05], [q[0] + 0.13, q[1] + 0.05], [q[0] + 0.1, q[1] - 0.09], [q[0] + 0.045, q[1] - 0.12], [q[0] + 0.075, q[1] - 0.18], [q[0] - 0.075, q[1] - 0.18], [q[0] - 0.045, q[1] - 0.12], [q[0] - 0.1, q[1] - 0.09]]); D.begin(); D.glow = 0.5 * D.f.glow; D.strip(c.jade_, [[q[0] - 0.13, q[1] + 0.04], [q[0] + 0.13, q[1] + 0.04]], 0.03, { k: 0, print: 1 }); D.stamp(c.white, WB.paperkit.shape.plum(), [q[0], q[1] - 0.03], 0.07, 0, 1); D.glow = 0; D.end(); }
    for (const s of ['R', 'L']) { const A = D.joint('uarm' + s), B = D.joint('farm' + s), C = D.joint('hand' + s); D.z = zc + (back < 0 ? 0.15 : -0.02) + (s === 'R' ? 0.001 : 0); D.strip(c.main, [A, B, C], [0.075, 0.07, 0.066], { cap: 1, cap0: 1 }); }
    // the head: the family's face on a rabbit
    D.z = zc + 0.3; D.headFrame(); { const C = D.HD.C; D.disc(c.main, C, D.HD.rx * 1.06, D.HD.ry * 1.04, 0, D.HD.uy, -D.HD.ux); }
    D.head({ c, bald: 1, blush: 1, brow: 0, wideset: 0.5, mouth: 0 });
    if (D.hv(0) > 0.05) { D.begin(zc + 0.34); const n = D.hp(0, -0.24, 1.03), w = 0.016; D.poly(c.pink, [[n[0] - w, n[1] + w * 0.7], [n[0] + w, n[1] + w * 0.7], [n[0], n[1] - w]], 1); D.ink(c.ink, [[n[0] - 0.032, n[1] - 0.026], [n[0] - 0.014, n[1] - 0.036], [n[0], n[1] - 0.018], [n[0] + 0.014, n[1] - 0.036], [n[0] + 0.032, n[1] - 0.026]], 0.008); D.end(); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt, s = c.s, n = e.ref || {};
    const k = (r) => 1 - Math.exp(-r * dt);
    const t = c.t + e.seed * 9, yaw = n.yaw || 0;
    // pounding: on the beat if there is music, a steady 1.3 s otherwise; it stops to look when the traveller is close
    const near = c.rel.dist < 10 ? 1 : 0;
    st.lk = lerp(st.lk || 0, near, k(near ? 2.5 : 0.8));
    const B = s && s.beat && s.beat.on ? s.beat : null;
    st.pp = (st.pp || 0) + dt * (B ? 1.0 : 0.77) * (1 - st.lk);
    const ph = st.pp % 1, up = sstep(0.0, 0.55, ph) * (1 - sstep(0.62, 0.72, ph));
    CK.aim(f, 'uarmR', -0.9 - 0.9 * up, -0.2, 0.05, 12); CK.aim(f, 'farmR', -0.5 + 0.4 * up, 0, 0, 12);
    CK.aim(f, 'uarmL', -0.9 - 0.85 * up, 0.3, -0.05, 12); CK.aim(f, 'farmL', -0.55 + 0.35 * up, 0.2, 0, 12);
    CK.aim(f, 'spine', 0.15 - 0.15 * up - 0.1 * st.lk, 0, 0, 8); CK.aim(f, 'chest', 0.1 - 0.12 * up, 0, 0, 8);
    if (ph > 0.7 && (st.hit || 0) < Math.floor(st.pp) + 1 && st.lk < 0.5) st.hit = Math.floor(st.pp) + 1;
    // ears first, then the head
    const rel = clamp(H.angDiff(c.rel.yaw, yaw), -1.2, 1.2) * st.lk;
    CK.aim(f, 'earR', -0.35 * st.lk + 0.08 * Math.sin(t * 1.3), 0.4 * rel, -0.12 + 0.2 * (1 - st.lk) * Math.sin(t * 0.7), 14);
    CK.aim(f, 'earL', -0.35 * st.lk + 0.08 * Math.sin(t * 1.1 + 1), 0.4 * rel, 0.12 - 0.2 * (1 - st.lk) * Math.sin(t * 0.6), 14);
    CK.aim(f, 'neck', 0.25 * (1 - st.lk) * (0.6 + 0.4 * up), rel * 0.4, 0, 6);
    CK.aim(f, 'head', 0.15 * (1 - st.lk) + 0.03 * Math.sin(t * 13) * st.lk, rel * 0.6, 0, st.lk > 0.5 ? 20 : 6); // the nose twitches while it looks
    CK.setRoot(f, e.x, e.y + H.rootLift(f), e.z, yaw, 0, 0);
    f.glow = 0.85 + 0.15 * Math.sin(t * 1.9) + 0.3 * (1 - sstep(0.7, 0.95, ph)) * sstep(0.62, 0.7, ph);
    if (e.d < 42) { CK.bonePoint(f, 'mortar', 0, 0.1, 0.17, _p); H.ownLight(c, _p[0], _p[1] + 0.05, _p[2], 0.35 * f.glow, 0.65 * f.glow, 0.42 * f.glow, 3.5); }
    H.contact(e, e.x, e.y, e.z, 0.6);
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
