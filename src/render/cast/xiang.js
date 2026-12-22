/* 湘夫人 — a lady of Chu waiting on a jetty (《九歌·湘夫人》, the spotted-bamboo legend). Told apart by: a wide scalloped parasol of pearl and jade, a narrow
   robe with a dark border winding round it, black hair to the waist with orchids (杜若). Colours: jade + pearl, accent orchid. Looks over the water rather than at you,
   until you come close. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);

CK.define('xiang', {
  rig(K) {
    const h = K.h, sp = K.J('spine'), hd = K.J('handR');
    K.robe({ n: 6, r1: [0.15 * h, 0.16 * h], flare: 0.55 }); K.hair(3, 0.5 * h, { w: 0.72, spread: 0.12, segs: 4 }); K.sleeve('R', 0.17 * h); K.sleeve('L', 0.17 * h);
    K.tail('pendant', 'hips', [-0.03, sp[1] - 0.03, 0.09 * h], [0, -0.24, 0.02], 2, { stiff: 2, drag: 2.5, grav: 1, collide: 'legs' });
    K.tail('lantern', 'hips', [-0.11 * h, sp[1] - 0.03, 0.05 * h], [-0.02, -0.17, 0.03], 2, { stiff: 1.6, drag: 1.8, grav: 1, collide: 'legs' });
    K.bone('flute', 'handR', [hd[0], hd[1] - 0.045, hd[2] + 0.01]);
    K.bone('shade', 'chest', [0.075 * h, K.J('chest')[1], 0.1 * h]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, sh = D.bindOf('shade');
    D.legs({ c: c.second, shoe: c.second, z: zc - 0.06 });
    const E = D.robe(c.second, c.main, { fold: c.main_, n: 2, t: 0.93 });
    D.begin(D.z + 0.001); D.strip(c.second, back < 0 ? [D.on(E, 0.02, 0.2), D.on(E, 0.5, 0.42), D.on(E, 0.98, 0.56)] : [D.on(E, 0.02, 0.56), D.on(E, 0.5, 0.7), D.on(E, 0.98, 0.76)], 0.05 * h, { print: 1 }); D.end();
    D.z = zc; const T = D.torso(c.main); D.begin(zc + 0.004); D.band(c.pearl, T, 0.72, 0.96); D.band(c.orchid, T, 0.8, 0.87, 1); D.end(); D.begin(zc + 0.006); D.collar(c.second, { w: 0.032, under: c.pearl }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.second, lining: c.pearl });
    D.longHair(c, { tie: [c.orchid, 0.62] });
    if (back < 0.3) { D.z = zc + 0.03; const p = D.chain('pendant'); D.strip(c.pearl, p, 0.022); D.disc(c.main_, p[1], 0.026); D.disc(c.pearl, p[1], 0.01, undefined, 1); D.strip(c.orchid, [p[2], [p[2][0], p[2][1] - 0.07]], [0.02, 0.04], { k: 0 }); }
    { const q = D.chain('lantern'), e = q[2]; D.z = D.P('hips', -0.11 * h, 0.5 * h, 0.05 * h)[2] + 0.05; D.strip(c.second, q, 0.008); D.glow = 0.7; D.disc(c.gold, e, 0.042, 0.052); D.glow = 0; }
    // the parasol over her shoulder
    const a = [sh[0], sh[1] - 0.12 * h, sh[2]], d = [0.12, 0.96, -0.24], L = 0.62 * h, b = [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L];
    D.z = zc + 0.06 - back * 0.1; D.rod(c.wood, 'shade', a, [a[0] + d[0] * (L + 0.1), a[1] + d[1] * (L + 0.1), a[2] + d[2] * (L + 0.1)], 0.02);
    D.z = zc + 0.36; D.cone('shade', b, d, 0.35 * h, 0.1 * h, c.pearl, c.main, { min: 0.3, n: 10, scallop: 0.1, panels: 1, up: 1 });
    D.z = zc + 0.3; D.head({ c, fringe: 'part', low: -0.7, vol: 1.09 });
    for (const [u, v, s] of [[1.15, 0.5, 0.12], [1.35, 0.16, 0.09], [-1.2, 0.42, 0.1]]) if (D.hv(u) > -0.25) { D.z = zc + 0.33; const p = D.hp(u, v, 1.06, true); D.stamp(c.orchid, WB.paperkit.shape.plum(), p, s, u); D.disc(c.pearl, p, s * 0.14, undefined, 1); }
  },
  motion(f, c, st, e) {
    const n = e.ref || {}, t = c.t, dt = c.dt, H = WB.actors.helpers;
    const baseYaw = n.yaw || 0;
    const body = H.lookAt(f, c, st, baseYaw, 20, 0.9);
    CK.setRoot(f, e.x, e.y + H.rootLift(f), e.z, baseYaw + body * 0.55, 0, 0);
    const br = Math.sin(t * 1.2) * 0.025, sway = Math.sin(t * 0.45) * 0.03;
    CK.aim(f, 'chest', br, body * 0.35, 0); CK.aim(f, 'spine', br * 0.4, body * 0.25, sway);
    CK.aim(f, 'hips', 0, 0, -sway * 0.6);
    // flute held at the waist, left hand lightly over the right; a gesture while talking
    st.tk = lerp(st.tk || 0, c.talk ? 1 : 0, 1 - Math.exp(-3 * dt));
    CK.aim(f, 'uarmR', lerp(-0.25, -0.5, st.tk), 0, 0.12, 4); CK.aim(f, 'farmR', lerp(-1.05, -1.4, st.tk), lerp(-0.55, -0.2, st.tk), 0, 4); CK.aim(f, 'handR', 0, -0.25, 0.4);
    CK.aim(f, 'uarmL', -0.28, 0, -0.06, 4); CK.aim(f, 'farmL', -1.0 + Math.sin(t * 0.7) * 0.03, 0.55, 0, 4);
    CK.aim(f, 'thighR', 0, 0, 0.01); CK.aim(f, 'thighL', -0.05, 0, -0.01); CK.aim(f, 'shinL', 0.1, 0, 0);
    f.expr = c.talk ? H.talkMouth(c, st) : CK.EXPR.neutral;
    // eyes rest over the water unless she is looking at you
    if (st.near < 0.3) { f.look[0] = lerp(f.look[0], Math.sin(t * 0.21) * 0.35, 1 - Math.exp(-2 * dt)); f.look[1] = lerp(f.look[1], -0.2, 1 - Math.exp(-2 * dt)); }
    H.contact(e, e.x, e.y, e.z, f.type.sk.h);
    if (e.d < 90 && CK.chainPoint(f, 'lantern', -1, _p)) { const fl = 0.9 + 0.06 * Math.sin(t * 9.7) + 0.04 * Math.sin(t * 23.3); f.glow = fl; H.ownLight(c, _p[0], _p[1] - 0.06, _p[2], 1.25 * fl, 0.78 * fl, 0.4 * fl, 7); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
