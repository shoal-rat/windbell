/* 后羿 — the archer who shot down nine suns (《淮南子·本经训》). Told apart by: a red and gold bow taller than he is, broad shoulders under a sun-disc breastplate, long red headband,
   one arrow left in the quiver. Colours: vermilion + gold on dark brown. He looks up at the moon; his hand goes to the last arrow and falls back. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);

CK.define('houyi', {
  rig(K) {
    const h = K.h, ch = K.J('chest'), hl = K.J('handL'), [cx, cy, cz] = K.sk.headC, [rx, ry, rz] = K.sk.headR;
    for (const s of [1, -1]) K.tail('tie' + (s > 0 ? 'R' : 'L'), 'head', [cx + s * rx * 0.25, cy + ry * 0.4, cz - rz * 1.0], [s * 0.1, -0.24, -0.38], 5, { stiff: 0.7, drag: 1.8, grav: 0.35, collide: 'none' });
    for (const s of [1, -1]) K.tail('sash' + (s > 0 ? 'R' : 'L'), 'hips', [-0.05 + s * 0.02, K.J('spine')[1] - 0.02, 0.09 * h], [s * 0.05 - 0.04, -0.3 * h, 0.05], 3, { stiff: 1.4, drag: 2, grav: 0.8, collide: 'legs' });
    K.bone('quiver', 'chest', [0.02, ch[1] - 0.06, -0.15]);
    K.bone('bow', 'handL', [hl[0] + 0.01, hl[1] - 0.045, hl[2] + 0.02]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, q = D.bindOf('quiver'), g = D.bindOf('bow'), sy = D.bindOf('uarmR')[1];
    // quiver with the last arrow
    D.z = zc - 0.06 + back * 0.24; const Q = (x, y) => D.P('quiver', q[0] + x, q[1] + y, q[2]); { const d = [0.42, 0.9], n = [0.9, -0.42], at = (u, v) => Q(d[0] * u + n[0] * v, d[1] * u + n[1] * v); D.strip(c.wood, [at(0.1, 0), at(0.52, 0)], 0.016, { k: 0 }); D.glow = 0.3; D.poly(c.gold, [at(0.38, 0), at(0.44, 0.055), at(0.6, 0.055), at(0.54, 0), at(0.6, -0.055), at(0.44, -0.055)]); D.glow = 0; D.poly(c.second, [at(-0.24, 0.05), at(0.24, 0.075), at(0.24, -0.075), at(-0.24, -0.05)]); D.begin(); D.strip(c.gold, [at(0.19, 0.074), at(0.19, -0.074)], 0.045, { k: 0, print: 1 }); D.strip(c.gold, [at(-0.17, 0.056), at(-0.17, -0.056)], 0.03, { k: 0, print: 1 }); D.end(); }
    D.legs({ c: c.second, bind: c.cream, shoe: c.main, z: zc - 0.05, w: [0.11, 0.095, 0.066], pin: c.gold });
    D.z = zc; const T = D.torso(c.main, { hem: 0.15 * h, flare: 0.7, wide: 1.12 }); D.begin(zc + 0.002); D.band(c.gold, T, 0.93, 1); D.end(); D.begin(zc + 0.004); D.band(c.second, T, 0.52, 0.64); D.end(); D.begin(zc + 0.006); D.collar(c.cream, { w: 0.034, under: c.white }); D.end();
    if (back < 0.35) { D.z = zc + 0.008; for (const s of ['R', 'L']) D.strip(c.gold, D.chain('sash' + s), 0.045, { cap: 3 }); const p = D.P('chest', 0, sy - 0.1 * h, 0.075 * h), k = Math.max(0.3, D.front); D.z = zc + 0.012; D.disc(c.gold, p, 0.062 * k, 0.062); D.begin(); D.disc(c.main, p, 0.026 * k, 0.026, 1); D.end(); }
    for (const s of ['R', 'L']) D.arm(s, c.main, { skin: c.skin, bare: 1, pin: c.gold, w: [0.084, 0.064, 0.056] });
    for (const s of ['R', 'L']) { const d = s === 'R' ? 1 : -1, p = D.P('uarm' + s, D.bindOf('uarm' + s)[0] + d * 0.012, D.bindOf('uarm' + s)[1] + 0.012, 0), B = D.joint('farm' + s), C = D.joint('hand' + s); D.z = (p[2] + B[2]) / 2 + 0.05; D.disc(c.gold, p, 0.062 * h, 0.05 * h); D.begin(); D.disc(c.second, p, 0.026 * h, 0.02 * h, 1); D.end(); D.z = (B[2] + C[2]) / 2 + 0.05; D.strip(c.second, [D.lerp(B, C, 0.5), D.lerp(B, C, 0.92)], [0.07 * h, 0.062 * h], { k: 0 }); }
    // the great bow: taller than he is
    { const b = (y, z) => D.P('bow', g[0], g[1] + y, g[2] + z), p = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1, a = Math.abs(u); p.push(b(u * 1.06 + 0.16, 0.06 - 0.3 * u * u + (a > 0.86 ? (a - 0.86) * 1.5 : 0))); } D.z = Math.max(D.joint('handL')[2], zc) + 0.1; D.ink(c.cream, [p[1], p[13]], 0.012, 0); D.z += 0.002; D.strip(c.main, p, [0.03, 0.06, 0.075, 0.06, 0.03], { k: 2, cap: 1, cap0: 1 }); D.begin(); for (const i of [2, 5, 9, 12]) D.strip(c.gold, [D.lerp(p[i], p[i + 1], 0.2), D.lerp(p[i], p[i + 1], 0.8)], 0.075, { k: 0, print: 1 }); D.strip(c.second, [p[6], p[8]], 0.08, { k: 0, print: 1 }); D.end(); }
    D.z = zc + 0.26 + back * 0.1; for (const s of ['R', 'L']) D.strip(c.main, D.chain('tie' + s), [0.05, 0.06, 0.05], { cap: 3, k: 2 });
    D.z = zc + 0.28; D.headFrame(); D.blob(c.hair, [D.hu(-0.3, 0.9), D.hu(-0.44, 1.3), D.hu(-0.1, 1.66), D.hu(0.34, 1.6), D.hu(0.42, 1.2), D.hu(0.3, 0.9)]); D.strip(c.gold, [D.hu(-0.36, 1.06), D.hu(0.36, 1.06)], 0.036, { k: 0 });
    D.z = zc + 0.3; D.head({ c, fringe: 'side', low: -0.5, vol: 1.08, open: 0.8, browC: c.hair, brow: 0.27, blush: 0 });
    D.begin(zc + 0.33); if (D.hv(0) > -0.75) { const p = []; for (let i = 0; i <= 8; i++) p.push(D.hp((i / 8 - 0.5) * 2.9, 0.52, 1.06, true)); D.strip(c.main, p, 0.042, { k: 0 }); } else D.strip(c.main, [D.hu(-1.06, 0.34), D.hu(0, 0.42), D.hu(1.06, 0.34)], 0.042, { k: 2 }); D.end(); if (D.hv(0) > 0.1) { D.z = zc + 0.332; D.disc(c.gold, D.hp(0, 0.52, 1.07), 0.026); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 7, follow: 1.2, still: true });
    const t = st.t, T = t % 15, touch = sstep(9, 10, T) * (1 - sstep(12, 13, T)), tk = st.tk;
    // weight on the right leg, the bow grounded at his left; he looks up at the moon
    CK.aim(f, 'hips', 0, 0, 0.03); CK.aim(f, 'thighL', -0.06, 0, -0.08); CK.aim(f, 'shinL', 0.12, 0, 0);
    CK.aim(f, 'uarmL', 0.0, 0, -0.32, 3); CK.aim(f, 'farmL', -0.2, 0.2, 0, 3); CK.aim(f, 'handL', 0, 0.3, 0.3, 3);
    // the right hand rises to the last arrow's fletching over his shoulder, then falls back
    CK.aim(f, 'uarmR', lerp(lerp(0.05, -2.4, touch), -0.7, tk * (1 - touch)), 0, lerp(0.12, 0.35, touch), 3);
    CK.aim(f, 'farmR', lerp(-0.3, -1.4, touch), 0, 0, 3);
    if (st.near < 0.3) { CK.aim(f, 'head', -0.38 + 0.05 * Math.sin(t * 0.21), 0.06 * Math.sin(t * 0.11), 0, 1.5); f.look[1] = lerp(f.look[1], 0.7, k(1.5)); f.look[0] = lerp(f.look[0], 0, k(1.5)); }
    if (!c.talk) f.expr = st.near > 0.5 ? CK.EXPR.firm : CK.EXPR.neutral;
    // the gold feather breathes like an ember
    f.glow = 0.85 + 0.1 * Math.sin(t * 1.3) + 0.05 * Math.sin(t * 3.7);
    if (e.d < 42) { const hc = f.type.sk.headC, hr = f.type.sk.headR; CK.bonePoint(f, 'head', hc[0] + 0.06, hc[1] + hr[1] * 1.25, hc[2] - hr[2] * 0.3, _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.9 * f.glow, 0.55 * f.glow, 0.2 * f.glow, 4); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
