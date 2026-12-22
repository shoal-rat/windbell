/* 列子 — the recluse who rode the wind (《庄子·逍遥游》). Told apart by: he sits cross-legged on the air, all white, a topknot, long wind-blue
   ribbons that never hang still, and a swallow kite on a thread from his hand (seen from far off). Colours: white + wind blue, accent grey-green sash. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const lerp = (a, b, t) => a + (b - a) * t;
const SWALLOW = [[0, 0.3], [0.1, 0.2], [0.34, 0.26], [0.5, 0.1], [0.42, 0.02], [0.2, 0.02], [0.09, -0.12], [0.2, -0.4], [0.06, -0.26], [0, -0.16], [-0.06, -0.26], [-0.2, -0.4], [-0.09, -0.12], [-0.2, 0.02], [-0.42, 0.02], [-0.5, 0.1], [-0.34, 0.26], [-0.1, 0.2]];

CK.define('liezi', {
  bind: 'sit',
  rig(K) {
    const h = K.h, hp = K.J('hips'), ch = K.J('chest'), [cx, cy, cz] = K.sk.headC, [, ry, rz] = K.sk.headR;
    K.tail('beard', 'head', [cx, cy - ry * 0.86, cz + rz * 0.7], [0, -0.2, 0.01], 3, { stiff: 2, drag: 2, grav: 0.7, collide: 'none' });
    K.sleeve('R', 0.2 * h); K.sleeve('L', 0.2 * h);
    for (let i = 0; i < 3; i++) K.tail('wind' + i, 'chest', [(i - 1) * 0.1, ch[1] - 0.02, -0.07 * h], [(i - 1) * 0.35, 0.1 + 0.12 * (i === 1), -0.85], 7, { stiff: 0.35, drag: 2.4, grav: 0.12, collide: 'none' });
    const hd = K.J('handR'); K.tail('kite', 'handR', hd, [0.55, 1.35, -0.35], 6, { stiff: 0.5, drag: 0.5, grav: -0.9, air: 0.35, collide: 'none' });
    K.bone('lamp', 'hips', [0.36 * h, hp[1] + 0.05, 0.19 * h]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, hp = D.bindOf('hips');
    for (let i = 0; i < 3; i++) { D.z = zc - 0.2 + back * 0.3 + i * 0.01; D.strip(i === 1 ? c.second : c.wind, D.chain('wind' + i), [0.075, 0.085, 0.05], { cap: 3, k: 2 }); }
    // the lap: folded legs under the robe
    D.z = zc + 0.01; D.tube(c.wind, [['hips', 0, hp[1] + 0.02 * h, 0.03 * h, 0.2 * h, 0.17 * h], ['hips', 0, 0.045 * h, 0.05 * h, 0.33 * h, 0.27 * h], ['hips', 0, -0.012 * h, 0.05 * h, 0.27 * h, 0.22 * h]], { k: 4 });
    D.z = zc + 0.012; const L = D.tube(c.main, [['hips', 0, hp[1] + 0.09 * h, 0, 0.1 * h, 0.085 * h], ['hips', 0, hp[1] + 0.01 * h, 0.03 * h, 0.24 * h, 0.2 * h], ['hips', 0, 0.05 * h, 0.05 * h, 0.315 * h, 0.255 * h], ['hips', 0, 0.012 * h, 0.05 * h, 0.24 * h, 0.19 * h]], { k: 4 });
    D.begin(zc + 0.014); D.pleats(c.main_, L, [[0.46, 0.2, 0.04], [0.54, 0.8, 0.04], [0.5, 0.42, 0.03]], 0.2, 0.94); if (back < -0.2) { const a = D.P('hips', 0.1 * h, 0.03 * h, 0.27 * h), b = D.P('hips', -0.09 * h, 0.028 * h, 0.27 * h); D.disc(c.skin, a, 0.052 * h, 0.024 * h, 1); D.disc(c.skin, b, 0.05 * h, 0.024 * h, 1); } D.end();
    D.z = zc + 0.02; const T = D.torso(c.main); D.begin(zc + 0.024); D.band(c.second, T, 0.74, 0.98); D.end(); D.begin(zc + 0.026); D.collar(c.second, { w: 0.034, under: c.wind }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.wind, lining: c.wind, z: zc + 0.1 + D.face('chest', s === 'R' ? 1 : -1, 0, 0) * 0.08 });
    // head: a topknot with a wooden pin, a short beard
    D.z = zc + 0.29; D.headFrame(); { const a = D.hu(0, 1.18); D.rod2 = 0; D.disc(c.hair, a, 0.062 * h, 0.066 * h); D.ink(c.wood, [[a[0] - 0.085 * h, a[1] - 0.012 * h], [a[0] + 0.085 * h, a[1] + 0.012 * h]], 0.016); }
    D.z = zc + 0.3; D.head({ c, fringe: 'high', low: -0.42, vol: 1.05, open: 0.82, blush: 0, browC: c.hair, brow: 0.33, old: 0.6, strands: 0 });
    if (D.hv(0) > 0) { D.z = zc + 0.34; D.strip(c.hair_, D.chain('beard'), [0.07, 0.08, 0.05, 0.012], { cap: 2 }); const m = D.hp(0, -0.6, 1.02); for (const s of [1, -1]) D.ink(c.hair_, [[m[0], m[1]], [m[0] + s * 0.05, m[1] - 0.012], [m[0] + s * 0.075, m[1] - 0.05]], 0.014); }
    // the kite: a swallow of paper on a thread
    const k = D.chain('kite'), e = k[k.length - 1], p = k[k.length - 2]; D.z = zc + 0.4; D.ink(c.hair, k, 0.006, 2); const a = Math.atan2(-(e[0] - p[0]), e[1] - p[1]) * 0.5 + 0.12; D.begin(zc + 0.41); D.poly(c.wind, SWALLOW.map(([x, y]) => [e[0] + (x * Math.cos(a) - y * Math.sin(a)) * 0.62, e[1] + (x * Math.sin(a) + y * Math.cos(a)) * 0.62])); D.end();
    D.stamp(c.red, WB.paperkit.shape.star(4, 0.4), e, 0.16, a); for (const s of [1, -1]) D.strip(c.white, [[e[0] + s * 0.06, e[1] - 0.2], [e[0] + s * 0.1 + Math.sin(f.air[0]) * 0.03, e[1] - 0.34], [e[0] + s * 0.08, e[1] - 0.48]], 0.022, { cap: 3 });
  },
  motion(f, c, st, e) {
    const n = e.ref || {}, t = c.t, dt = c.dt, H = WB.actors.helpers;
    const baseYaw = n.yaw || 0;
    const body = H.lookAt(f, c, st, baseYaw, 20, 0.7);
    const bob = Math.sin(t * 0.9) * 0.025;
    CK.setRoot(f, e.x, e.y + 0.1 + H.rootLift(f) + bob, e.z, baseYaw + body * 0.5, 0, Math.sin(t * 0.5) * 0.02);
    const br = Math.sin(t * 1.1) * 0.03;
    CK.aim(f, 'chest', br, body * 0.3, 0); CK.aim(f, 'spine', 0.04 + br * 0.5, body * 0.2, 0);
    // hands resting on the knees; the right one lifts while he talks
    const talk = c.talk ? 1 : 0;
    st.tk = lerp(st.tk || 0, talk, 1 - Math.exp(-3 * dt));
    CK.aim(f, 'uarmR', lerp(-0.35, -0.75, st.tk), 0, 0.28, 4); CK.aim(f, 'farmR', lerp(-0.95, -1.5, st.tk) + Math.sin(t * 2.4) * 0.08 * st.tk, lerp(0, 0.4, st.tk), 0, 4);
    CK.aim(f, 'uarmL', -0.35, 0, -0.28, 4); CK.aim(f, 'farmL', -0.95, 0, 0, 4);
    CK.aim(f, 'handR', 0.2, 0, lerp(0, -0.5, st.tk)); CK.aim(f, 'handL', 0.2, 0, 0);
    // his own wind: turning slowly, gusting, always there
    const a = t * 0.23, g = 5.5 + 2.5 * Math.sin(t * 0.7) * Math.sin(t * 1.9);
    f.air[0] = Math.sin(a) * g; f.air[1] = 2.2 + Math.sin(t * 1.3); f.air[2] = Math.cos(a) * g;
    f.expr = c.talk ? H.talkMouth(c, st) : CK.EXPR.neutral;
    H.lamp(f, c, 'lamp', 0.05, 1.3, 0.72, 0.3, 7);
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
