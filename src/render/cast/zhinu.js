/* 织女 — the weaver of clouds (牛郎织女; 《古诗十九首》「纤纤擢素手，札札弄机杼」). Told apart by: the loom beam before her, a sheet of cloud cloth falling from it, bright threads rising
   from it into the sky higher than her head, a great silver shuttle pin. Colours: lilac + deep violet, silver, thread gold. The shuttle passes on every beat. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);
const CLOUD = [[-0.5, -0.2], [-0.42, 0.12], [-0.2, 0.1], [-0.12, 0.4], [0.14, 0.42], [0.22, 0.14], [0.42, 0.16], [0.5, -0.2]]; // one unit across: a cloud for the cloth

CK.define('zhinu', {
  rig(K) {
    const h = K.h, sp = K.J('spine'), by = sp[1] - 0.03 * h, bz = 0.245, hr = K.J('handR');
    K.robe({ n: 6, r1: [0.18 * h, 0.17 * h], flare: 0.5 }); K.sleeve('R', 0.16 * h); K.sleeve('L', 0.16 * h); K.hair(3, 0.44 * h, { w: 0.6, spread: 0.3 });
    K.bone('beam', 'hips', [0, by, bz]);
    for (let i = 0; i < 3; i++) K.tail('cloth' + i, 'beam', [(i - 1) * 0.2, by - 0.01, bz + 0.02], [(i - 1) * 0.02, -(by - 0.05), 0.06], 4, { stiff: 1.2, drag: 2.2, grav: 0.8, collide: 'legs' });
    for (let i = 0; i < 7; i++) K.tail('warp' + i, 'beam', [(i - 3) * 0.064, by + 0.012, bz + 0.02], [(i - 3) * 0.05, 1.15 + 0.12 * (i & 1), 0.02], 4, { stiff: 0.9, drag: 1.6, grav: -0.5, collide: 'none' });
    K.bone('shuttle', 'handR', [hr[0] + 0.01, hr[1] - 0.05, hr[2] + 0.03]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, B = D.bindOf('beam'), s0 = D.bindOf('shuttle'), fz = zc + (back < 0 ? 0.13 : -0.16);
    D.legs({ c: c.second, shoe: c.second, z: zc - 0.06 });
    D.robe(c.second, c.main, { fold: c.main_, t: 0.92 });
    D.z = zc; const T = D.torso(c.main); D.begin(zc + 0.004); D.band(c.second, T, 0.64, 0.94); D.band(c.silver, T, 0.76, 0.82, 1); D.end(); D.begin(zc + 0.006); D.collar(c.second, { w: 0.032, under: c.silver }); D.end();
    // the loom that is not there: beam, cloth, threads
    { D.begin(fz); const F = D.fall(c.silver, [D.chain('cloth0'), D.chain('cloth1'), D.chain('cloth2')], { w0: 0.03 }); for (const t of [0.2, 0.52, 0.84]) D.motif(c.main, F, 0.5, t, 0.62, 0.2, CLOUD); D.end(); }
    D.glow = 0.8; D.begin(fz + 0.002); for (let i = 0; i < 7; i++) D.strip(i & 1 ? c.thread : c.silver, D.chain('warp' + i), [0.016, 0.014, 0.01], { k: 2, print: 1 }); D.end(); D.glow = 0;
    D.z = fz + 0.01; D.rod(c.wood, 'beam', [-0.29, B[1], B[2]], [0.29, B[1], B[2]], 0.05, { k: 0, cap: 1, cap0: 1 }); for (const s of [1, -1]) D.disc(c.second, D.P('beam', s * 0.29, B[1], B[2]), 0.034, 0.046);
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.second, lining: c.silver });
    { const p = D.P('shuttle', s0[0], s0[1], s0[2]); D.z = Math.max(D.joint('handR')[2], zc) + 0.15; D.poly(c.thread, [[p[0] - 0.13, p[1]], [p[0] - 0.05, p[1] + 0.036], [p[0] + 0.05, p[1] + 0.036], [p[0] + 0.13, p[1]], [p[0] + 0.05, p[1] - 0.036], [p[0] - 0.05, p[1] - 0.036]]); D.disc(c.second, p, 0.034, 0.014, 1); }
    D.longHair(c, { tie: [c.thread, 0.24], teeth: [3, 0.06] });
    // hair coiled to one side, the silver shuttle pin through it
    D.z = zc + 0.28; D.headFrame(); D.disc(c.hair, D.hu(0.36, 1.12), 0.075 * h, 0.066 * h); D.disc(c.hair, D.hu(-0.34, 1.06), 0.058 * h, 0.052 * h);
    D.z = zc + 0.3; D.head({ c, fringe: 'part', low: -0.6, vol: 1.1 });
    { const a = D.hu(-0.75, 1.28), b = D.hu(1.1, 1.0), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dx = b[0] - a[0], dy = b[1] - a[1], k = 0.05 / Math.hypot(dx, dy); D.z = zc + 0.33; D.poly(c.silver, [a, [m[0] - dy * k * 0.6, m[1] + dx * k * 0.6], b, [m[0] + dy * k * 0.6, m[1] - dx * k * 0.6]]); D.disc(c.second, m, 0.012, undefined, 1); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt, s = c.s;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 12, follow: 0.4, expr: CK.EXPR.serene });
    if (!c.talk && st.near > 0.3) f.expr = CK.EXPR.smile; // she opens her eyes when somebody comes
    const t = st.t, tk = st.tk;
    // the shuttle passes across the warp, a throw on every beat (feature-detected), else a slow rhythm of her own
    const B = s && s.beat && s.beat.on ? s.beat : null;
    st.wp = (st.wp || 0) + dt * (B ? 1.0 : 0.55) * (1 - 0.8 * tk);
    const ph = st.wp % 2, side = ph < 1 ? sstep(0.1, 0.6, ph) : 1 - sstep(1.1, 1.6, ph);   // 0 right … 1 left
    const beat = B ? B.pulse || 0 : 0;
    CK.aim(f, 'uarmR', -0.75 - 0.1 * beat, lerp(0, -0.55, side), lerp(0.2, 0.05, side), 6);
    CK.aim(f, 'farmR', lerp(-0.8, -1.15, side), lerp(0.1, 0.7, side), 0, 6);
    CK.aim(f, 'uarmL', -0.7, lerp(0.2, 0.1, side), -0.15, 5); CK.aim(f, 'farmL', -0.85, 0.3, 0, 5);
    CK.aim(f, 'handR', -0.2, 0, 0.2); CK.aim(f, 'handL', -0.3, 0, -0.2);
    // the beater: the beam nods toward her at the end of each pass
    const beatK = Math.max(0, Math.sin(st.wp * Math.PI)) ** 6;
    CK.aim(f, 'beam', -0.06 * beatK, 0, 0.02 * Math.sin(t * 0.7), 8);
    CK.aim(f, 'chest', 0.08 + 0.04 * beatK, (side - 0.5) * 0.12, 0, 4);
    if (st.near < 0.4) { CK.aim(f, 'head', 0.3, (side - 0.5) * 0.3, 0, 3); f.look[1] = lerp(f.look[1], -0.7, k(3)); f.look[0] = lerp(f.look[0], (0.5 - side), k(3)); }
    // the warp drifts upward in a high, slow air of its own
    f.air[0] += Math.sin(t * 0.3) * 0.8; f.air[1] += 1.2; f.air[2] += Math.cos(t * 0.23) * 0.8;
    f.glow = 0.85 + 0.15 * Math.sin(t * 0.9) + 0.25 * beat;
    if (e.d < 42) { CK.bonePoint(f, 'beam', 0, f.type.bones[f.type.nameIdx.beam - CK.NBODY].at[1] + 0.5, f.type.bones[f.type.nameIdx.beam - CK.NBODY].at[2] + 0.1, _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.5 * f.glow, 0.5 * f.glow, 0.9 * f.glow, 5); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
