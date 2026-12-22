/* 吴刚 — the man who must cut the cassia on the moon, whose cuts heal at once (《酉阳杂俎·天咫》). Told apart by: an axe with a head as wide as his chest, thick bare arms, a knotted
   white headcloth, a round beard, a red cassia bundle of firewood on his back. Colours: brown + straw gold, white cloth. He rests on the axe; every quarter minute one slow swing.
   Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;

CK.define('wugang', {
  rig(K) {
    const h = K.h, sp = K.J('spine'), hr = K.J('handR'), [cx, cy, cz] = K.sk.headC, [rx, ry, rz] = K.sk.headR;
    for (const s of [1, -1]) K.tail('band' + (s > 0 ? 'R' : 'L'), 'head', [cx + rx * 0.7, cy + ry * 0.72, cz - rz * 0.5], [0.1, -0.05 - 0.06 * s, -0.08], 3, { stiff: 1.2, drag: 2, grav: 0.5, collide: 'none' });
    K.tail('beard', 'head', [cx, cy - ry * 0.78, cz + rz * 0.6], [0, -0.13, 0.03], 2, { stiff: 2, drag: 2, grav: 0.6, collide: 'none' });
    K.bone('axe', 'handR', [hr[0], hr[1] - 0.05, hr[2] + 0.02]);
    K.bone('lamp', 'hips', [-0.13 * h, sp[1] - 0.17, 0.04 * h]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, g = D.bindOf('axe'), l = D.bindOf('lamp'), cy = D.bindOf('chest')[1];
    // the bundle of cassia wood on his back
    D.z = zc - 0.1 + back * 0.3; for (let i = 0; i < 5; i++) { const y = cy - 0.1 + (i % 3) * 0.075 + (i > 2 ? 0.035 : 0), x = 0.3 - 0.03 * (i % 2), z = -0.2 - (i > 2 ? 0.06 : 0), a = D.P('chest', -x, y - 0.02 * (i & 1), z), b = D.P('chest', x, y + 0.03 * (i & 1), z); D.z += 0.001; D.strip(i & 1 ? c.second : c.wood, [a, b], 0.07, { k: 0, cap: 1, cap0: 1 }); if (Math.abs(D.front) > 0.4) { D.begin(); D.disc(c.cloth, b, 0.022, 0.026, 1); D.disc(c.cloth, a, 0.022, 0.026, 1); D.end(); } }
    D.legs({ c: c.second, bind: c.cloth, shoe: c.hair, z: zc - 0.05, w: [0.118, 0.1, 0.07], pin: c.main });
    D.z = zc; const T = D.torso(c.main, { hem: 0.12 * h, flare: 0.5, wide: 1.2 }); D.begin(zc + 0.002); D.band(c.second, T, 0.93, 1); D.end(); D.begin(zc + 0.004); D.band(c.cloth, T, 0.54, 0.66); D.end(); D.begin(zc + 0.006); D.collar(c.second, { w: 0.036, under: c.skin }); D.end();
    if (back < 0.3) { const p = D.P('hips', 0.06 * h, D.bindOf('hips')[1] + 0.02 * h, 0.1 * h); D.z = zc + 0.012; D.poly(c.red, [[p[0] - 0.045, p[1] + 0.045], [p[0] + 0.045, p[1] + 0.045], [p[0] + 0.045, p[1] - 0.045], [p[0] - 0.045, p[1] - 0.045]]); D.begin(); D.stamp(c.second, WB.paperkit.shape.star(4, 0.4), p, 0.07, 0, 1); D.end(); }
    for (const s of ['R', 'L']) D.arm(s, c.main, { bare: 1, skin: c.skin, pin: c.hair, w: [0.1, 0.082, 0.072], hand: 1.15 });
    { const p = D.joint('lamp'); void l; D.z = p[2] + 0.06; D.glow = 0.85; D.disc(c.gold, p, 0.045, 0.058); D.glow = 0; D.strip(c.hair, [[p[0] - 0.03, p[1] + 0.055], [p[0] + 0.03, p[1] + 0.055]], 0.018, { k: 0 }); }
    // the axe: haft and a head as wide as his chest
    { const A = (y, z) => D.P('axe', g[0], g[1] - z, g[2] + y), top = A(-0.76, 0.02), but = A(0.16, 0), dx = but[0] - top[0], dy = but[1] - top[1], L = Math.hypot(dx, dy) || 1, u = [dx / L, dy / L], b1 = A(-0.7, 0.3), vx = b1[0] - top[0], vy = b1[1] - top[1], vl = Math.hypot(vx, vy); let n = [-u[1], u[0]]; if (n[0] * vx + n[1] * vy < 0) n = [-n[0], -n[1]]; const k = Math.max(0.55, Math.min(1, vl / 0.3)), at = (s, t) => [top[0] + u[0] * s + n[0] * t * k, top[1] + u[1] * s + n[1] * t * k];
      D.z = Math.max(D.joint('handR')[2], zc) + 0.12; D.strip(c.wood, [but, at(-0.05, 0)], 0.05, { k: 0, cap: 1, cap0: 1 }); D.z += 0.002; D.begin(); D.poly(c.iron, [at(-0.03, -0.075), at(0.15, -0.075), at(0.16, 0.06), at(0.3, 0.27), at(0.13, 0.33), at(-0.05, 0.33), at(-0.2, 0.27), at(-0.04, 0.06)]); D.poly(c.white, [at(0.3, 0.27), at(0.13, 0.33), at(-0.05, 0.33), at(-0.2, 0.27), at(-0.05, 0.285), at(0.13, 0.285)], 1); D.strip(c.red, [at(0.06, -0.072), at(0.06, 0.05)], 0.04, { k: 0, print: 1 }); D.end(); }
    for (const s of ['R', 'L']) { D.z = Math.max(D.joint('hand' + s)[2], zc) + 0.13; if (s === 'L' || back < 0.5) D.hand(s, c.skin, 1.1); }
    // headcloth, beard
    D.z = zc + 0.3; D.head({ c, fringe: 'high', low: -0.35, vol: 1.06, open: 0.78, browC: c.hair, brow: 0.27, blush: 1, strands: 0 });
    D.z = zc + 0.33; for (const s of ['R', 'L']) D.strip(c.cloth, D.chain('band' + s), [0.03, 0.055, 0.05], { cap: 3 }); { const p = []; for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * Math.PI * 1.04; p.push(D.hu(Math.sin(a) * 1.1, Math.cos(a) * 1.13)); } if (D.hv(0) > -0.6) for (let i = 8; i >= 0; i--) p.push(D.hp((i / 8 - 0.5) * 2.8, 0.44 + 0.08 * Math.cos((i / 8 - 0.5) * 2.8), 1.08, true)); else p.push(D.hu(1.08, 0.1), D.hu(0, 0.0), D.hu(-1.08, 0.1)); D.begin(); D.poly(c.cloth, p); D.end(); D.begin(); D.strip(c.cloth_, [D.hu(-0.9, 0.62), D.hu(-0.1, 0.86), D.hu(0.86, 0.6)], 0.016, { print: 1 }); D.end(); }
    if (D.hv(0) > -0.1) { const q = D.chain('beard'), p = []; for (const [a, b] of [[-1.25, -0.3], [-0.8, -0.44], [-0.3, -0.52], [0.3, -0.52], [0.8, -0.44], [1.25, -0.3]]) p.push(D.hp(a, b, 1.03, true)); const m = D.hp(0, -0.9, 1.0), e = q[2]; p.push(D.hp(1.0, -0.86, 1.02, true), [m[0] + 0.05, m[1] - 0.05], [e[0], Math.min(e[1], m[1] - 0.08)], [m[0] - 0.05, m[1] - 0.05], D.hp(-1.0, -0.86, 1.02, true)); D.begin(zc + 0.335); D.poly(c.hair, p); const w = D.hp(0, -0.62, 1.05); D.ink(c.lip, [[w[0] - 0.024, w[1]], [w[0], w[1] - 0.01], [w[0] + 0.024, w[1]]], 0.012); D.end(); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt, s = c.s;
    H.base(f, c, st, e, { range: 9, follow: 0.6, still: true });
    const t = st.t, tk = st.tk;
    // resting on the axe (both hands on the butt, the head on the ground before him); every ~16 s one slow swing,
    // timed so the blow lands on a downbeat when there is music
    const B = s && s.beat && s.beat.on ? s.beat : null;
    if (!(st.sw > 0) && (B ? (B.down || 0) > 0.85 && (t - (st.last || -99)) > 12 : (t % 16) < dt * 1.5)) { st.sw = 3.2; st.last = t; }
    st.sw = Math.max(0, (st.sw || 0) - dt);
    const u = st.sw > 0 ? (3.2 - st.sw) / 3.2 : 0;
    const raise = sstep(0.0, 0.55, u) * (1 - sstep(0.6, 0.68, u)), chop = sstep(0.6, 0.68, u) * (1 - sstep(0.85, 1, u));
    const rest = 1 - Math.max(raise, chop);
    CK.aim(f, 'uarmR', lerp(lerp(-0.55, -2.7, raise), -1.0, chop) + 0.02 * Math.sin(t * 0.9), lerp(0.25, -0.2, raise), lerp(0.05, 0.45, raise), raise > 0 ? 3 : 10);
    CK.aim(f, 'farmR', lerp(lerp(-0.75, -1.2, raise), -0.25, chop), 0.2, 0, raise > 0 ? 3 : 10);
    CK.aim(f, 'handR', lerp(-0.4, 0.5, raise) - 0.6 * chop, 0, 0, raise > 0 ? 3 : 10);
    CK.aim(f, 'uarmL', lerp(lerp(-0.6, -2.4, raise), -0.9, chop), lerp(-0.45, 0.2, raise), -0.05, raise > 0 ? 3 : 9);
    CK.aim(f, 'farmL', lerp(lerp(-0.8, -1.3, raise), -0.35, chop), -0.3, 0, raise > 0 ? 3 : 9);
    CK.aim(f, 'spine', 0.12 * rest - 0.1 * raise + 0.35 * chop, 0.15 * raise, 0, 4);
    CK.aim(f, 'chest', 0.08 * rest - 0.08 * raise + 0.15 * chop, 0.1 * raise, 0, 4);
    if (st.near < 0.4) CK.aim(f, 'head', 0.05 + 0.2 * chop, 0, 0, 3);
    if (!c.talk) f.expr = raise > 0.3 ? CK.EXPR.firm : chop > 0.3 ? CK.EXPR.strain : CK.EXPR.neutral;
    void tk;
    H.lamp(f, c, 'lamp', 0, 1.0, 0.66, 0.34, 5);
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
