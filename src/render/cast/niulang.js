/* 牛郎 — the cowherd (牛郎织女). Told apart by: a carrying pole across his shoulder with a basket at each end, a wide pointed hat on his back, rolled trousers and bare shins;
   the old ox beside him (an animal: life-mesh.js). Colours: straw + indigo. He looks across the cloud sea; now and then he lays a hand on the ox's neck.
   His light: a small lantern under the pole. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);

CK.define('niulang', {
  rig(K) {
    const h = K.h, ch = K.J('chest'), sh = K.J('uarmR'), hl = K.J('handL'), p = [sh[0] - 0.035, K.sk.shY + 0.035, 0];
    K.bone('hat', 'chest', [0.01, ch[1] - 0.06 * h, -0.19]);
    K.bone('pole', 'chest', p);
    for (const s of [1, -1]) K.tail(s > 0 ? 'bskF' : 'bskB', 'pole', [p[0] + s * 0.34, p[1] - 0.012, p[2] + s * 0.62], [0, -0.5, 0], 3, { stiff: 1.6, drag: 1.8, grav: 1, collide: 'none' });
    K.tail('lamp', 'pole', [p[0] + 0.24, p[1] - 0.012, p[2] + 0.44], [0, -0.2, 0], 2, { stiff: 1.4, drag: 1.6, grav: 1, collide: 'none' });
    K.tail('rope', 'handL', [hl[0], hl[1] - 0.04, hl[2]], [0.3, -0.25, 0.25], 5, { stiff: 0.8, drag: 2, grav: 0.7, collide: 'none' });
    for (const s of [1, -1]) K.tail('tie' + (s > 0 ? 'R' : 'L'), 'head', [s * 0.02, K.sk.headC[1] + K.sk.headR[1] * 1.0, -0.07], [s * 0.05, -0.12, -0.12], 2, { stiff: 1, drag: 2, grav: 0.5, collide: 'none' });
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, p = D.bindOf('pole'), H = D.bindOf('hat');
    D.legs({ c: c.second, bind: c.skin, shoe: c.wood, z: zc - 0.05, pin: c.hemp, w: [0.1, 0.092, 0.054] });
    D.z = zc; const T = D.torso(c.hemp, { hem: 0.11 * h, flare: 0.45 }); D.begin(zc + 0.002); D.band(c.second, T, 0.95, 1); D.end(); D.begin(zc + 0.004); D.band(c.red, T, 0.56, 0.66); D.end(); D.begin(zc + 0.006); D.collar(c.second, { w: 0.032, under: c.white }); D.end();
    D.z = zc + 0.02 + back * 0.22; const at = D.cone('hat', H, [0, 0.22, -0.975], 0.27, 0.17, c.main, c.main_, { min: 0.3, n: 9 }); D.ring(c.second, at, 0.5, 0.045);
    if (back < 0.2) { D.z = zc + 0.012; D.strip(c.second, [D.P('chest', 0.1 * h, D.bindOf('uarmR')[1], 0.05 * h), D.P('chest', 0, D.bindOf('chest')[1] - 0.02 * h, 0.075 * h), D.P('chest', -0.1 * h, D.bindOf('uarmL')[1], 0.05 * h)], 0.014); }
    for (const s of ['R', 'L']) D.arm(s, c.hemp, { skin: c.skin, cuff: c.second, pin: c.wood });
    D.z = zc + 0.05; D.strip(c.wood, D.chain('rope'), 0.018, { cap: 1 });
    // the carrying pole, a basket at each end
    const e = 1.06, A = D.P('pole', p[0] + 0.34 * e, p[1] - 0.012, p[2] + 0.62 * e), M = D.P('pole', p[0], p[1] + 0.03, p[2]), B = D.P('pole', p[0] - 0.34 * e, p[1] - 0.012, p[2] - 0.62 * e);
    for (const [n, q0] of [['bskF', A], ['bskB', B]]) { const q = D.chain(n), t = q[q.length - 1], z = zc + Math.max(-0.14, Math.min(0.22, (q0[2] - zc) * 0.5)); D.z = z; for (const s of [1, -1]) D.strip(c.wood, [q[0], [t[0] + s * 0.14, t[1] + 0.1]], 0.012, { k: 0 });
      if (n === 'bskF') { for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) D.poly(c.green, [[t[0] + a * 0.1 - 0.022, t[1] + 0.08], [t[0] + a * 0.24, t[1] + 0.3 - Math.abs(a) * 0.06], [t[0] + a * 0.1 + 0.022, t[1] + 0.08]]); } else D.disc(c.red, [t[0] - 0.05, t[1] + 0.14], 0.075), D.disc(c.gold, [t[0] + 0.07, t[1] + 0.13], 0.066);
      D.z = z + 0.004; D.begin(); D.poly(c.main, [[t[0] - 0.17, t[1] + 0.12], [t[0] + 0.17, t[1] + 0.12], [t[0] + 0.13, t[1] - 0.1], [t[0] - 0.13, t[1] - 0.1]]); for (const y of [0.045, -0.03]) D.strip(c.main_, [[t[0] - 0.15, t[1] + y], [t[0] + 0.15, t[1] + y]], 0.016, { k: 0, print: 1 }); D.strip(c.second, [[t[0] - 0.175, t[1] + 0.12], [t[0] + 0.175, t[1] + 0.12]], 0.036, { k: 0 }); D.end(); }
    D.z = zc + 0.24; D.strip(c.wood, [A, M, B], [0.028, 0.044, 0.028], { k: 3, cap: 1, cap0: 1 });
    { const q = D.chain('lamp'), t = q[2]; D.z = zc + 0.25; D.strip(c.wood, q, 0.01); D.glow = 0.85; D.disc(c.gold, [t[0], t[1] - 0.05], 0.058, 0.07); D.glow = 0; D.strip(c.red, [[t[0] - 0.035, t[1] + 0.016], [t[0] + 0.035, t[1] + 0.016]], 0.018, { k: 0 }); }
    D.z = zc + 0.28; for (const s of ['R', 'L']) D.strip(c.red, D.chain('tie' + s), 0.034, { cap: 3 }); D.headFrame(); D.disc(c.hair, D.hu(0, 1.12), 0.05 * h, 0.05 * h); D.strip(c.red, [D.hu(-0.36, 0.96), D.hu(0.36, 0.96)], 0.03, { k: 0 });
    D.z = zc + 0.3; D.head({ c, fringe: 'cut', low: -0.45, vol: 1.06, open: 0.92, browC: c.hair, brow: 0.3 });
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 12, follow: 0.6 });
    const t = st.t, T = t % 17, pat = sstep(11, 12, T) * (1 - sstep(14.5, 15.5, T)), tk = st.tk;
    // right hand on the pole in front; left hand low with the rope, reaching to the ox's neck now and then
    CK.aim(f, 'uarmR', -0.75 + 0.03 * Math.sin(t * 0.8), 0.15, 0.55, 4); CK.aim(f, 'farmR', -1.55, 0.2, 0, 4); CK.aim(f, 'handR', -0.4, 0.2, 0, 4);
    CK.aim(f, 'uarmL', lerp(lerp(0.05, -0.55, pat), -0.5, tk * (1 - pat)), 0, lerp(-0.08, -0.85, pat), 3);
    CK.aim(f, 'farmL', lerp(-0.45, -0.25, pat), 0, 0, 3);
    CK.aim(f, 'pole', 0.03 * Math.sin(t * 0.9), 0, 0, 3);
    // he looks across the cloud sea; toward the ox when he pats it
    if (st.near < 0.4) { CK.aim(f, 'head', lerp(-0.12, 0.1, pat), lerp(0.08 * Math.sin(t * 0.13), -0.7, pat), 0, 2.5); f.look[0] = lerp(f.look[0], -0.6 * pat, k(2)); f.look[1] = lerp(f.look[1], 0.15 * (1 - pat), k(2)); }
    if (!c.talk) f.expr = pat > 0.5 ? CK.EXPR.smile : CK.EXPR.neutral;
    f.glow = 0.9 + 0.06 * Math.sin(t * 11.3) + 0.04 * Math.sin(t * 27.1);
    if (e.d < 42 && CK.chainPoint(f, 'lamp', -1, _p)) H.ownLight(c, _p[0], _p[1] - 0.06, _p[2], 1.1 * f.glow, 0.68 * f.glow, 0.32 * f.glow, 6);
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
