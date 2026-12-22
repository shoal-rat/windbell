/* 风伯 — the old man of the wind (风神的传说; the wind kept in a sack is folk image, not any one book). Told apart by: a patched wind sack as big as himself on his back, a wild
   white mane and beard that always stream, a fan of long feathers. Colours: grey-blue + cloud white, patches sky blue. He fans in big swings and every so often reaches back to
   loosen the sack: his own gust, his light. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);
const K_MOUTH_Y = (f) => f.type.sk.J[2 * 3 + 1] - 0.02 * f.type.sk.h + 0.41; // the sack's mouth (bind)

CK.define('fengbo', {
  rig(K) {
    const h = K.h, ch = K.J('chest'), hd = K.J('handR'), [cx, cy, cz] = K.sk.headC, [rx, ry, rz] = K.sk.headR;
    K.bone('sack', 'chest', [0, ch[1], -0.1]);
    for (let i = 0; i < 3; i++) K.tail('gust' + i, 'sack', [-0.1 + i * 0.03, ch[1] - 0.02 * h + 0.44, -0.21], [-0.2 + i * 0.2, 0.55, -0.25], 5, { stiff: 0.3, drag: 2.2, grav: -0.1, collide: 'none' });
    for (let i = 0; i < 5; i++) K.tail('mane' + i, 'head', [cx + (i - 2) * rx * 0.42, cy + ry * (0.5 - 0.12 * Math.abs(i - 2)), cz - rz * 0.72], [(i - 2) * 0.1, -0.08, -0.36], 3, { stiff: 1.0, drag: 2.4, grav: 0.2, collide: 'none' });
    for (let i = 0; i < 3; i++) K.tail('beard' + i, 'head', [cx + (i - 1) * rx * 0.42, cy - ry * 0.72, cz + rz * 0.72], [(i - 1) * 0.05, -0.27, 0.05], 3, { stiff: 1.2, drag: 2, grav: 0.5, collide: 'none' });
    K.bone('fan', 'handR', [hd[0] + 0.005, hd[1] - 0.04, hd[2] + 0.02]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, S = D.bindOf('sack'), g = D.bindOf('fan'), cy = S[1] - 0.02 * h, bz = zc - 0.05 + back * 0.4;
    // the sack: one big patched paper bag, its neck tied, wind leaking out
    const pt = (x, y) => { const p = D.P('sack', x, cy + y, -0.27); return [p[0], p[1], p[2]]; }, w = Math.max(0.72, Math.abs(D.front)), q = pt(0.02, 0), u = pt(0.02, 0.4), dx = u[0] - q[0], dy = u[1] - q[1], at = (x, y) => [q[0] + dx * y / 0.4 + x * w, q[1] + dy * y / 0.4];
    D.z = bz - 0.01; for (let i = 0; i < 3; i++) { D.glow = 0.35; D.strip(i === 1 ? c.white : c.patch, D.chain('gust' + i), [0.03, 0.06, 0.05, 0.02], { cap: 2, k: 2 }); D.glow = 0; }
    D.begin(bz); D.poly(c.sack, [at(-0.05, 0.36), at(-0.17, 0.52), at(-0.04, 0.47), at(0.04, 0.54), at(0.1, 0.47), at(0.2, 0.5), at(0.07, 0.36)]);
    D.blob(c.sack, [at(-0.06, 0.38), at(0.07, 0.38), at(0.3, 0.2), at(0.42, -0.06), at(0.34, -0.33), at(0.05, -0.43), at(-0.3, -0.36), at(-0.41, -0.08), at(-0.3, 0.2)]);
    D.poly(c.patch, [at(0.1, 0.12), at(0.31, 0.06), at(0.27, -0.14), at(0.07, -0.08)], 1); D.poly(c.second, [at(-0.3, -0.05), at(-0.13, -0.02), at(-0.1, -0.2), at(-0.28, -0.24)], 1); D.poly(c.patch, [at(-0.02, -0.24), at(0.13, -0.22), at(0.12, -0.36), at(-0.04, -0.37)], 1);
    if (D.near) { D.ink(c.sack_, [at(-0.02, 0.33), at(-0.09, 0.14), at(-0.1, 0.02)], 0.014); D.ink(c.sack_, [at(0.03, 0.33), at(0.05, 0.2)], 0.014); }
    D.strip(c.straw, [at(-0.075, 0.375), at(0.085, 0.385)], 0.045, { k: 0, print: 1 }); D.end();
    D.legs({ c: c.second, bind: c.white, shoe: c.straw, z: zc - 0.05, pin: c.straw, w: [0.105, 0.09, 0.062] });
    D.z = zc; const T = D.torso(c.main, { hem: 0.12 * h, flare: 0.6, wide: 1.06 }); D.begin(zc + 0.002); D.band(c.straw, T, 0.93, 1.0); D.end(); D.begin(zc + 0.004); D.band(c.second, T, 0.55, 0.66); D.end(); D.begin(zc + 0.006); D.collar(c.straw, { w: 0.03, under: c.white }); D.end();
    D.z = zc + 0.03; if (back < 0.4) { const a = D.P('chest', 0.12 * h, S[1] + 0.12 * h, 0.05 * h), b = D.P('spine', -0.09 * h, D.bindOf('spine')[1], 0.08 * h); D.strip(c.sack_, [a, b], 0.026, { k: 0 }); }
    for (const s of ['R', 'L']) D.arm(s, c.main, { bare: 1, skin: c.skin, pin: c.straw, w: [0.085, 0.06, 0.052] });
    // the fan: five long feathers
    { const o = D.P('fan', g[0], g[1], g[2]), e = D.P('fan', g[0] + 0.02, g[1] - 0.1, g[2] + 0.42), a0 = Math.atan2(e[1] - o[1], e[0] - o[0]), L = Math.max(0.34, Math.hypot(e[0] - o[0], e[1] - o[1])); D.z = Math.max(D.joint('handR')[2], zc) + 0.1;
      for (let i = 0; i < 5; i++) { const a = a0 + (i - 2) * 0.27, ca = Math.cos(a), sa = Math.sin(a), l = L * (1.05 - 0.05 * Math.abs(i - 2)), F = (x, y) => [o[0] + ca * x - sa * y, o[1] + sa * x + ca * y]; D.z += 0.001; D.blob(i & 1 ? c.patch : c.white, [F(0.04, -0.012), F(l * 0.55, -0.055), F(l * 0.92, -0.04), F(l, 0), F(l * 0.92, 0.04), F(l * 0.55, 0.055), F(0.04, 0.012)]); D.begin(); D.ink(c.second, [F(0.05, 0), F(l * 0.7, 0)], 0.012, 0); D.end(); }
      D.disc(c.straw, o, 0.035); }
    for (let i = 0; i < 5; i++) { D.z = zc + 0.24 + back * 0.1 + i * 0.001; D.strip(i & 1 ? c.hair_ : c.hair, D.chain('mane' + i), [0.13, 0.11, 0.075, 0.012], { cap: 2, k: 2 }); }
    D.z = zc + 0.3; D.head({ c, fringe: 'high', low: -0.35, vol: 1.12, old: 1, brow: 0.36, browC: c.hair, blush: 1, strands: 0, mouth: 0 });
    if (D.hv(0) > -0.1) { D.z = zc + 0.34; for (const i of [0, 2, 1]) { D.z += 0.001; D.strip(i === 1 ? c.hair : c.hair_, D.chain('beard' + i), [0.12, 0.11, 0.07, 0.014], { cap: 2, k: 2 }); } D.z += 0.002; const m = D.hp(0, -0.42, 1.04), k = D.HD.rx; D.begin(); for (const s of [1, -1]) D.blob(c.hair, [[m[0], m[1] + 0.2 * k], [m[0] + s * 0.4 * k, m[1] + 0.12 * k], [m[0] + s * 0.86 * k, m[1] - 0.24 * k], [m[0] + s * 0.4 * k, m[1] - 0.16 * k], [m[0], m[1] - 0.1 * k]]); D.end(); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt, s = c.s;
    H.base(f, c, st, e, { expr: CK.EXPR.smile, range: 24, follow: 1 });
    const t = st.t;
    // the beat (feature-detected) times his fan; without it, a slow swing of his own
    const B = s && s.beat && s.beat.on ? s.beat : null;
    const pulse = B ? B.pulse || 0 : 0;
    st.fp = (st.fp || 0) + dt * (B ? 2.2 : 1.6);
    const sw = Math.sin(st.fp * Math.PI) + 0.25 * pulse;
    // every ~11 s he reaches back over his shoulder and lets a little wind out of the sack
    const cyc = (t % 11) / 11, rel = sstep(0.7, 0.76, cyc) * (1 - sstep(0.9, 0.97, cyc)), tk = st.tk;
    CK.aim(f, 'uarmR', lerp(-0.45 + 0.3 * sw, -0.6, tk), 0.25 * sw, 0.55 + 0.25 * sw, 7); // the fan beats beside him, never before his face
    CK.aim(f, 'farmR', -0.75 - 0.3 * sw, 0.2, 0, 8); CK.aim(f, 'handR', 0.15 * sw, -0.6, 0.35 * sw, 9);
    CK.aim(f, 'uarmL', lerp(lerp(0.1, -2.6, rel), -0.6, tk * (1 - rel)), 0, lerp(-0.25, -0.35, rel), 4);
    CK.aim(f, 'farmL', lerp(-0.55, -1.5, rel), 0.3 * rel, 0, 4);
    CK.aim(f, 'sack', -0.06 * rel + 0.04 * Math.sin(t * 1.1), 0.05 * Math.sin(t * 0.7), 0.05 * Math.sin(t * 0.9 + 1), 3);
    CK.aim(f, 'head', -0.18 * rel, 0, 0.1 * rel, 4);
    CK.aim(f, 'spine', 0.08 + 0.05 * sw, 0, 0, 4); // a little stoop under the sack
    // his own wind: hair and beard always stream; a gust when the sack opens
    const a = t * 0.4;
    f.air[0] += 6 * Math.cos(a) + 7 * rel; f.air[1] += 1.5 + 6 * rel; f.air[2] += 6 * Math.sin(a);
    f.glow = 0.85 + 0.15 * Math.sin(t * 2.1) + 0.8 * rel + 0.3 * pulse;
    if (e.d < 42) { CK.bonePoint(f, 'sack', -0.1, K_MOUTH_Y(f), -0.21, _p); H.ownLight(c, _p[0], _p[1] + 0.05, _p[2], 0.2 * f.glow, 0.5 * f.glow, 0.45 * f.glow, 4.5); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
