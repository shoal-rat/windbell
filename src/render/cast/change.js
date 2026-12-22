/* 嫦娥 — the lady of the moon (「嫦娥应悔偷灵药，碧海青天夜夜心」 is the mood, not a costume). Told apart by: moon white from head to hem, a high coil with a crescent behind it,
   sleeves long enough to trail, azure ribbons that float UPWARD as if there were less weight here. Colours: moon white + azure, accent pale gold. She stands at the edge and looks
   down at the world she left; she turns to you late and briefly. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);
const CRESCENT = (() => { const o = []; for (let i = 0; i <= 18; i++) { const a = -2.35 + 4.7 * i / 18; o.push([Math.sin(a) * 0.5, -Math.cos(a) * 0.5 + 0.02]); } for (let i = 18; i >= 0; i--) { const a = -2.35 + 4.7 * i / 18; o.push([Math.sin(a) * 0.4, -Math.cos(a) * 0.4 + 0.12]); } return o; })(); // one unit across, horns up

CK.define('change', {
  rig(K) {
    const h = K.h, [cx, cy, cz] = K.sk.headC, [rx, ry, rz] = K.sk.headR, sy = K.J('spine')[1], ch = K.J('chest');
    K.robe({ n: 6, r1: [0.18 * h, 0.17 * h], flare: 0.5 }); K.sleeve('R', 0.36 * h, { stiff: 0.7, segs: 3 }); K.sleeve('L', 0.36 * h, { stiff: 0.7, segs: 3 }); K.hair(3, 0.42 * h, { w: 0.6 });
    for (const s of [1, -1]) { const R = s > 0 ? 'R' : 'L';
      K.tail('rib' + R, 'head', [cx + s * rx * 0.3, cy + ry * 1.2, cz - rz * 0.4], [s * 0.16, -0.62, -0.18], 5, { stiff: 0.8, drag: 1.6, grav: 0.5, collide: 'none' });
      K.tail('sashU' + R, 'hips', [s * 0.05 * h, sy, -0.03 * h], [s * 0.55, 0.55, -0.12], 6, { stiff: 0.55, drag: 1.2, grav: -0.35, collide: 'body' });
      K.tail('shawl' + R, 'chest', [s * K.sk.sx, ch[1] + 0.1 * h, -0.05 * h], [s * 0.42, -0.35, -0.3], 6, { stiff: 0.35, drag: 1.4, grav: 0.0, collide: 'body' }); }
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front;
    for (const s of ['R', 'L']) { D.z = zc - 0.1 + back * 0.05; D.strip(c.azure, D.chain('sashU' + s), [0.06, 0.085, 0.05], { cap: 3, k: 2 }); D.z = zc - 0.09 + back * 0.05; D.strip(c.second, D.chain('shawl' + s), [0.07, 0.09, 0.05], { cap: 3, k: 2 }); }
    D.legs({ c: c.azure, shoe: c.azure_, z: zc - 0.06 });
    D.robe(c.azure, c.main, { fold: c.second, t: 0.9 });
    D.z = zc; const T = D.torso(c.main); D.begin(zc + 0.004); D.band(c.azure, T, 0.6, 0.94); D.band(c.gold, T, 0.74, 0.8, 1); D.end(); D.begin(zc + 0.006); D.collar(c.azure, { w: 0.03, under: c.second }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.azure, lining: c.second, w: 1.05 });
    D.longHair(c, { teeth: [3, 0.06], tie: [c.azure, 0.3] });
    // the crescent behind the coil, the coil, two ribbons from it
    D.z = zc + 0.26 + back * 0.09; D.headFrame(); { const m = D.hu(0, 0.86), k = 0.52; D.glow = 0.12; D.poly(c.gold, CRESCENT.map(([x, y]) => [m[0] + x * k * (0.4 + 0.6 * Math.abs(D.front)), m[1] + y * k])); D.glow = 0; }
    D.z = zc + 0.28; for (const s of ['R', 'L']) D.strip(c.azure, D.chain('rib' + s), 0.04, { cap: 3 });
    D.blob(c.hair, [D.hu(-0.42, 0.8), D.hu(-0.5, 1.25), D.hu(-0.2, 1.62), D.hu(0.24, 1.6), D.hu(0.5, 1.22), D.hu(0.42, 0.8)]); D.z = zc + 0.285; { const a = D.hu(-0.46, 1.16), b = D.hu(0.46, 1.16); D.strip(c.gold, [a, b], 0.022, { k: 0 }); }
    D.z = zc + 0.3; D.head({ c, fringe: 'part', low: -0.62, vol: 1.08 });
    if (D.hv(0) > 0.3) { D.z = zc + 0.33; D.disc(c.azure, D.hp(0, 0.36), 0.012, 0.018, 1); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 6, follow: 0.5, expr: CK.EXPR.serene });
    const t = st.t, tk = st.tk, T = t % 19, lift = sstep(12, 13.5, T) * (1 - sstep(16, 17.5, T));
    // she looks down at the world; once in a while a sleeve rises to her face
    CK.aim(f, 'uarmR', lerp(lerp(0.0, -1.1, lift), -0.45, tk), 0.2 * lift, lerp(0.14, 0.2, lift), 2.5); CK.aim(f, 'farmR', lerp(-0.35, -1.7, lift), 0, 0, 2.5);
    CK.aim(f, 'uarmL', -0.1, 0.1, -0.16, 2.5); CK.aim(f, 'farmL', -0.9, 0.5, 0, 2.5);
    if (st.near < 0.3) { CK.aim(f, 'head', 0.4 + 0.1 * lift, 0.1 * Math.sin(t * 0.07), 0.04, 1.2); f.look[1] = lerp(f.look[1], -0.9, k(1.2)); f.look[0] = lerp(f.look[0], 0.15 * Math.sin(t * 0.13), k(1.2)); }
    f.expr = c.talk ? f.expr : lift > 0.5 ? CK.EXPR.serene : CK.EXPR.neutral;
    // less weight here: everything that hangs from her lifts in a slow air from below
    f.air[0] += Math.sin(t * 0.21) * 0.7; f.air[1] += 0.7 + 0.3 * Math.sin(t * 0.5); f.air[2] += Math.cos(t * 0.17) * 0.7;
    CK.aim(f, 'hips', 0, 0, 0, 2);
    f.glow = 0.9 + 0.1 * Math.sin(t * 0.6);
    if (e.d < 42) { const hc = f.type.sk.headC, hr = f.type.sk.headR; CK.bonePoint(f, 'head', hc[0], hc[1] + hr[1] * 1.0, hc[2] + hr[2] * 0.9, _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.45 * f.glow, 0.5 * f.glow, 0.68 * f.glow, 6); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
