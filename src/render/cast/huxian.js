/* 狐仙 — the one shopkeeper who shows herself in the lantern town (the fox spirits of the 志怪 tales). Told apart by: two fox ears, five russet tails with white tips spread like a
   fan behind her, a tea tray on her hand. Colours: russet + cream, accent red; a small cold foxfire drifts round her shoulders. She wipes a cup and offers it. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);

CK.define('huxian', {
  rig(K) {
    const h = K.h, hp = K.J('hips'), ch = K.J('chest'), hl = K.J('handL'), hr = K.J('handR'), [cx, cy, cz] = K.sk.headC, [rx, ry, rz] = K.sk.headR;
    K.robe({ n: 6, r1: [0.19 * h, 0.16 * h], flare: 0.4 }); K.sleeve('R', 0.12 * h); K.sleeve('L', 0.12 * h);
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.52; K.tail('tail' + i, 'hips', [(i - 2) * 0.02, hp[1] + 0.02, -0.07 * h], [Math.sin(a) * 0.68, Math.cos(a) * 0.62 + 0.04, -0.34], 5, { stiff: 2.6, drag: 1.4, grav: 0.1, collide: 'none' }); }
    K.tail('tassel', 'head', [cx - rx * 0.6, cy + ry * 0.7, cz - rz * 0.5], [-0.05, -0.2, -0.03], 3, { stiff: 1.4, drag: 1.8, grav: 0.8, collide: 'none' });
    K.bone('tray', 'handL', [hl[0], hl[1] - 0.02, hl[2]]);
    K.bone('rag', 'handR', [hr[0], hr[1] - 0.05, hr[2] + 0.02]);
    K.bone('fire', 'chest', [0, ch[1] + 0.08, 0]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, t = D.bindOf('tray'), F = D.bindOf('fire');
    for (const i of [0, 4, 1, 3, 2]) { const q = D.chain('tail' + i); D.z = zc - 0.2 + back * 0.36 - Math.abs(i - 2) * 0.004; D.begin(); D.strip(i & 1 ? c.main_ : c.main, q, [0.07, 0.15, 0.2, 0.19, 0.12, 0.01], { cap: 2, k: 3 }); const n = q.length, a = q[n - 2], b = q[n - 1], m = [(a[0] * 1.35 - b[0] * 0.35), (a[1] * 1.35 - b[1] * 0.35)]; D.strip(c.second, [m, a, b], [0.16, 0.125, 0.012], { cap: 2, k: 2, print: 1 }); D.end(); }
    D.legs({ c: c.red, shoe: c.red, z: zc - 0.06 });
    D.robe(c.red, c.second, { fold: c.second_, n: 4, t: 0.9 });
    D.z = zc; const T = D.torso(c.main, { hem: 0.075 * h, flare: 0.5 }); D.begin(zc + 0.002); D.band(c.red, T, 0.93, 1); D.end(); D.begin(zc + 0.004); D.band(c.second, T, 0.5, 0.62); if (D.near && back < 0.2) for (const u of [0.2, 0.34]) D.disc(c.gold, D.on(T, 0.5, u), 0.011, undefined, 1); D.end(); D.begin(zc + 0.006); D.collar(c.second, { w: 0.034, under: c.red }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.second, w: 0.95 });
    // the tray with one cup, the cloth
    { const p = D.P('tray', t[0], t[1], t[2]), q = D.P('tray', t[0], t[1] + 0.03, t[2]); void q; D.z = Math.max(D.joint('handL')[2], zc) + 0.12; D.disc(c.red, [p[0], p[1] + 0.03], 0.16, 0.036); D.disc(c.gold, [p[0], p[1] + 0.036], 0.13, 0.022, 1); D.z += 0.002; D.poly(c.jade, [[p[0] - 0.05, p[1] + 0.13], [p[0] + 0.05, p[1] + 0.13], [p[0] + 0.03, p[1] + 0.045], [p[0] - 0.03, p[1] + 0.045]]); D.ink(c.white, [[p[0], p[1] + 0.16], [p[0] + 0.018, p[1] + 0.2], [p[0] - 0.008, p[1] + 0.25]], 0.012); }
    { const p = D.joint('rag'); D.z = Math.max(p[2], zc) + 0.13; D.poly(c.white, [[p[0] - 0.05, p[1] + 0.03], [p[0] + 0.05, p[1] + 0.03], [p[0] + 0.035, p[1] - 0.09], [p[0], p[1] - 0.05], [p[0] - 0.045, p[1] - 0.1]]); }
    // foxfire
    { const p = D.P('fire', 0.4, F[1] + 0.16, 0.06); D.z = p[2] + (p[2] > zc ? 0.2 : -0.2); D.glow = 1; D.blob(c.fire, [[p[0], p[1] + 0.13], [p[0] + 0.035, p[1] + 0.03], [p[0] + 0.045, p[1] - 0.03], [p[0], p[1] - 0.07], [p[0] - 0.045, p[1] - 0.03], [p[0] - 0.03, p[1] + 0.03]]); D.disc(c.white, [p[0], p[1] - 0.025], 0.018, 0.026, 1); D.glow = 0; }
    // two buns low on the neck, ears
    D.z = zc + 0.28; D.headFrame(); for (const s of [1, -1]) D.disc(c.hair, D.hu(s * 0.86, -0.42), 0.045 * h, 0.045 * h);
    const w = 0.45 + 0.55 * Math.abs(D.front); for (const s of [1, -1]) { D.begin(zc + 0.29 + s * 0.0005); D.poly(c.main, [D.hu(s * 0.98 * w, 0.62), D.hu(s * 0.96 * w, 1.72), D.hu(s * 0.14 * w, 1.02)]); if (back < 0.3) D.poly(c.second, [D.hu(s * 0.86 * w, 0.8), D.hu(s * 0.87 * w, 1.42), D.hu(s * 0.38 * w, 1.0)], 1); D.end(); }
    D.z = zc + 0.3; D.head({ c, fringe: 'side', low: -0.6, vol: 1.08 });
    D.z = zc + 0.33; if (D.hv(-1.25) > -0.35) { const q = D.chain('tassel'), a = D.hp(-1.25, 0.6, 1.1, true); D.strip(c.red, [a, [a[0] + (q[1][0] - q[0][0]), a[1] - 0.09], [a[0] + (q[3][0] - q[0][0]), a[1] - 0.24]], [0.014, 0.022, 0.036], { k: 0 }); D.stamp(c.red, WB.paperkit.shape.plum(), a, 0.12, 0); D.disc(c.gold, a, 0.014, undefined, 1); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 16, follow: 0.9, expr: CK.EXPR.smile });
    const t = st.t, tk = st.tk, T = t % 9;
    // wiping the cup in slow circles; offering it when she speaks
    const wipe = (1 - tk) * sstep(0.5, 1.2, T) * (1 - sstep(6.5, 7.5, T));
    CK.aim(f, 'uarmL', lerp(-0.4, -0.75, tk), 0.25, -0.1, 4); CK.aim(f, 'farmL', lerp(-1.25, -1.05, tk), 0.55, 0, 4); CK.aim(f, 'handL', 0.1, 0, -0.25, 4);
    const wx = Math.sin(t * 4.2) * wipe, wz = Math.cos(t * 4.2) * wipe;
    CK.aim(f, 'uarmR', lerp(-0.45 + 0.06 * wz, -0.8, tk), lerp(-0.25 + 0.08 * wx, -0.1, tk), 0.15, 8);
    CK.aim(f, 'farmR', lerp(-1.35 + 0.15 * wz * (1 - tk), -1.1, tk), lerp(-0.55 + 0.1 * wx, 0.2, tk), 0, 8);
    CK.aim(f, 'tray', lerp(1.55, 1.8, tk) + 0.02 * Math.sin(t * 1.1), 0, 0.25, 4);
    if (st.near < 0.4 && wipe > 0.2) { CK.aim(f, 'head', 0.28, -0.12, 0.05, 3); f.look[1] = lerp(f.look[1], -0.6, k(3)); }
    // the foxfire circles her slowly and bobs
    CK.aim(f, 'fire', 0.12 * Math.sin(t * 0.8), t * 0.6, 0.1 * Math.sin(t * 1.1), 40);
    // the tail tip flicks when the traveller is near (she is pleased), lazily otherwise
    const fl = st.near > 0.5 ? Math.sin(t * 3.1) * 2.5 : Math.sin(t * 0.7) * 0.8;
    const ca = Math.cos(st.face), sa = Math.sin(st.face);
    f.air[0] += ca * fl; f.air[2] -= sa * fl;
    f.glow = 0.85 + 0.15 * Math.sin(t * 6.1) * Math.sin(t * 2.3);
    if (e.d < 42) { const a = f.type.bones[f.type.nameIdx.fire - CK.NBODY].at; CK.bonePoint(f, 'fire', 0.32, a[1] + 0.12, 0.05, _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.28 * f.glow, 0.42 * f.glow, 0.75 * f.glow, 4.5); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
