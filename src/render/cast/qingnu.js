/* 青女 — the lady who brings frost and snow (《淮南子·天文训》「青女乃出，以降霜雪」). Told apart by: hair to the ground, a crown of ice needles, a coat whose hem and sleeves are cut into
   icicles, cloudy breath in the cold. Colours: ice blue + snow white. Very still; when she opens her hand the frost runs over the ground. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const _p = new Float64Array(3);
const FLAKE = (() => { const o = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = (r, d) => o.push([Math.sin(a + d) * r, Math.cos(a + d) * r]); p(0.12, -0.5); p(0.3, -0.17); p(0.38, -0.36); p(0.5, 0); p(0.38, 0.36); p(0.3, 0.17); } return o; })(); // a snow crystal, one unit across

CK.define('qingnu', {
  rig(K) {
    const h = K.h; K.robe({ n: 6, r1: [0.22 * h, 0.2 * h], flare: 0.45 }); K.sleeve('R', 0.3 * h, { segs: 3 }); K.sleeve('L', 0.3 * h, { segs: 3 }); K.hair(5, 0.86 * h, { w: 0.85, spread: 0.7, segs: 6 });
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, sy = D.bindOf('uarmR')[1];
    D.legs({ c: c.white, shoe: c.second, z: zc - 0.06 });
    D.robe(c.second, c.main, { fold: c.white, t: 0.86, teeth: [6, 0.1] });
    D.z = zc; const T = D.torso(c.main); D.begin(zc + 0.004); D.band(c.white, T, 0.66, 0.94); D.band(c.second, T, 0.76, 0.84, 1); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.white, lining: c.second });
    // a white collar of snow over the shoulders
    D.z = zc + 0.1; { const E = D.tube(c.white, [['chest', 0, sy + 0.05 * h, 0, 0.045 * h, 0.04 * h], ['chest', 0, sy + 0.012 * h, 0, 0.12 * h, 0.075 * h], ['chest', 0, sy - 0.05 * h, 0.005 * h, 0.15 * h, 0.105 * h]], { k: 3 }); const a = D.on(E, 0, 1), b = D.on(E, 1, 1), n = 7; D.begin(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, w = 0.5 / n, p = (x, y) => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x - y]; D.poly(c.white, [p(u - w, -0.012), p(u + w, -0.012), p(u, 0.05 + 0.02 * (i & 1))]); } D.end(); if (back < 0.2) { const g = D.P('chest', 0, sy - 0.02 * h, 0.1 * h); D.z = zc + 0.11; D.glow = 0.5; D.stamp(c.second, FLAKE, g, 0.09, 0); D.glow = 0; } }
    { const q = D.cols('hair', D.f.type.hairs); D.z = zc + 0.05 + back * 0.2; D.begin(); const E = D.fall(c.hair, q, { w0: 0.05, teeth: [6, 0.09] }); D.pleats(c.hair_, E, [[0.5, 0.2, 0.04], [0.5, 0.42, 0.05], [0.5, 0.64, 0.05], [0.55, 0.88, 0.04]], 0.06, 0.95); D.end(); if (back > 0) { D.begin(); D.glow = 0.4; for (const [s, t, k] of [[0.3, 0.35, 0.1], [0.68, 0.52, 0.13], [0.42, 0.72, 0.1]]) D.stamp(c.second, FLAKE, D.on(E, s, t), k, s * 3, 1); D.glow = 0; D.end(); } }
    D.z = zc + 0.3; D.head({ c, fringe: 'hime', low: -0.9, vol: 1.09, browC: c.second });
    // the crown: ice needles
    D.z = zc + 0.33; D.headFrame(); D.glow = 0.25; for (const i of [-2, 2, -1, 1, 0]) { const u = i * 0.34, l = 0.92 - Math.abs(i) * 0.17, y = 0.98 - Math.abs(u) * 0.36; D.z += 0.001; D.poly(i & 1 ? c.white : c.second, [D.hu(u - 0.12, y), D.hu(u * 1.32 - 0.03, y + l), D.hu(u * 1.32 + 0.03, y + l), D.hu(u + 0.12, y)]); } D.glow = 0; D.z += 0.001; D.strip(c.white, [D.hu(-0.86, 0.56), D.hu(-0.46, 0.92), D.hu(0, 1.04), D.hu(0.46, 0.92), D.hu(0.86, 0.56)], 0.03, { k: 2 }); if (D.hv(0) > 0.2) { D.glow = 0.4; D.stamp(c.second, FLAKE, D.hp(0, 0.4), 0.05, 0, 1); D.glow = 0; }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt, s = c.s;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 14, follow: 0.7, expr: CK.EXPR.serene });
    if (!c.talk && st.near > 0.3) f.expr = CK.EXPR.neutral; // she opens her eyes when somebody comes
    const t = st.t, tk = st.tk;
    // scattering frost: both arms sweep out and up, the sleeves swing wide; on the downbeat if there is music
    const B = s && s.beat && s.beat.on ? s.beat : null;
    if (B && (B.down || 0) > 0.85 && !(st.sw > 0)) st.sw = 2.4;
    if (!B && (t % 9) < dt * 1.5 && !(st.sw > 0)) st.sw = 2.4;
    st.sw = Math.max(0, (st.sw || 0) - dt);
    const u = st.sw > 0 ? (2.4 - st.sw) / 2.4 : 0, sweep = Math.sin(u * Math.PI);
    for (const sd of [1, -1]) {
      const R = sd > 0 ? 'R' : 'L';
      CK.aim(f, 'uarm' + R, lerp(-0.25, -1.0, sweep) + (sd > 0 ? -0.35 * tk : 0), sd * lerp(0.1, 0.5, sweep), sd * lerp(0.12, 1.05, sweep), 3.5);
      CK.aim(f, 'farm' + R, lerp(-0.7, -0.2, sweep), sd * 0.2, 0, 3.5);
      CK.aim(f, 'hand' + R, 0, 0, sd * 0.3 * sweep, 3.5);
    }
    CK.aim(f, 'head', lerp(0.12, -0.15, sweep), 0, 0, 2);
    // a cold air of her own lifts the sleeves and hair a little as she sweeps
    f.air[0] += Math.sin(t * 0.4) * 1.2; f.air[1] += 0.4 + 3.5 * sweep; f.air[2] += Math.cos(t * 0.35) * 1.2;
    f.glow = 0.85 + 0.15 * Math.sin(t * 0.7) + 0.4 * sweep;
    if (e.d < 42) { const hc = f.type.sk.headC, hr = f.type.sk.headR; CK.bonePoint(f, 'head', hc[0], hc[1] + hr[1] * 0.5, hc[2] + hr[2], _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.32 * f.glow, 0.48 * f.glow, 0.72 * f.glow, 5.5); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
