/* 洛神 — the spirit of the Luo river (曹植《洛神赋》, Wei-Jin dress). Told apart by: two high loops of hair, a long ribbon that arches over her head, a skirt whose hem
   ends in pointed streamers (杂裾垂髾). Colours: aqua + gold on white. Walks a slow circuit on the surface of the top pool: each step leaves a ring of ripples. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const _p = new Float64Array(3);

CK.define('luoshen', {
  rig(K) {
    const h = K.h, hp = K.J('hips'), ch = K.J('chest');
    K.robe({ n: 6, r1: [0.17 * h, 0.14 * h], flare: 0.4 }); K.sleeve('R', 0.22 * h); K.sleeve('L', 0.22 * h); K.hair(2, 0.34 * h, { w: 0.5, segs: 3 });
    for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * TAU + 0.3; K.tail('streamer' + i, 'hips', [Math.sin(a) * 0.08 * h, hp[1], Math.cos(a) * 0.065 * h], [Math.sin(a) * 0.16, -0.34 * h, Math.cos(a) * 0.14], 3, { stiff: 1.2, drag: 2.2, grav: 0.35, collide: 'legs' }); }
    for (const s of [1, -1]) K.tail('ribbon' + (s > 0 ? 'R' : 'L'), 'chest', [s * 0.24 * h, ch[1] + 0.12 * h, -0.08 * h], [s * 0.2, -0.75, -0.5], 6, { stiff: 0.35, drag: 1.6, grav: 0.02, collide: 'body' });
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, cy = D.bindOf('chest')[1], t = D.f.glow;
    // the ribbon: an arch behind her head, two long ends
    D.z = zc - 0.12 + back * 0.1; const arch = []; for (let i = 0; i <= 12; i++) { const a = (i / 12 - 0.5) * 3.7; arch.push(D.P('chest', Math.sin(a) * 0.3 * h * (1 + 0.06 * Math.sin(i * 1.9 + t * 4)), cy + 0.22 * h + Math.cos(a) * 0.36 * h, -0.13 * h)); }
    D.strip(c.main, arch, [0.05, 0.075, 0.09, 0.075, 0.05], { k: 2 }); for (const s of ['R', 'L']) { const q = D.chain('ribbon' + s); q[0] = arch[s === 'R' ? 12 : 0]; D.strip(c.main, q, [0.05, 0.07, 0.05], { cap: 3, k: 2 }); }
    D.legs({ c: c.skin_, shoe: c.gold, z: zc - 0.06, w: [0.07, 0.06, 0.05] });
    D.robe(c.gold, c.second, { fold: c.second_, n: 3, t: 0.95 });
    for (let i = 0; i < 5; i++) { const q = D.chain('streamer' + i); D.z = q[0][2] * 0.3 + zc - 0.012; D.strip(i & 1 ? c.pale : c.main, q, [0.075 * h, 0.05 * h, 0.008 * h], { cap: 2 }); }
    D.z = zc; const T = D.torso(c.pale, { hem: 0.03 * h, flare: 0.3 }); D.begin(zc + 0.004); D.band(c.gold, T, 0.52, 0.68); D.end(); D.begin(zc + 0.006); D.collar(c.main, { w: 0.03, under: c.gold }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.pale, { skin: c.skin, trim: c.gold, lining: c.main });
    D.longHair(c, { teeth: [3, 0.05] });
    D.z = zc + 0.28; D.headFrame(); for (const s of [1, -1]) { const p = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU, x = s * 0.5 + Math.sin(a) * 0.42 * (0.45 + 0.55 * Math.abs(Math.cos(D.HD.th))), y = 1.42 - Math.cos(a) * 0.55; p.push(D.hu(x, y)); } D.strip(c.hair, p, 0.036 * h, { k: 0 }); }
    D.z = zc + 0.3; D.head({ c, fringe: 'part', low: -0.6, vol: 1.08 });
    D.z = zc + 0.33; { const p = D.hu(0, 0.98); D.stamp(c.gold, WB.paperkit.shape.ginkgo(), p, 0.15, 0); if (D.hv(0) > 0.2) D.disc(c.red, D.hp(0, 0.34), 0.011, undefined, 1); }
  },
  motion(f, c, st, e) {
    const n = e.ref || {}, t = c.t, dt = c.dt, H = WB.actors.helpers;
    const k = (r) => 1 - Math.exp(-r * dt);
    // a slow circuit on the water around npc.pos; she stops and turns when the traveller is close or speaks to her
    const kp = e.kind === 'keeper', stop = c.talk || !kp && c.rel.dist < 7 || (n.radius !== undefined && n.radius < 0.01) ? 1 : 0;
    st.go = lerp(st.go === undefined ? 1 : st.go, 1 - stop, k(1.5));
    const R = kp ? 0.3 : n.radius || 3.2, w = 0.16; // [duelview] 8s in a duel she glides on the spot the rules give her: what is aimed at is what is seen
    st.ang = (st.ang === undefined ? e.seed * TAU : st.ang) + w * st.go * dt;
    // [orch] 8t somebody is there: she glides in to her spot, where the words, the camera and the arrow point (not onto a traveller who stands on it)
    const taken = !n.pos || Math.hypot(c.tp.x - n.pos.x, c.tp.z - n.pos.z) < 1.8, want = stop && !kp && !taken ? Math.min(R, 0.05) : R;
    st.R = st.R === undefined ? R : lerp(st.R, want, k(want < R ? 1.3 : 0.5));
    const x = (n.pos ? n.pos.x : e.x) + Math.sin(st.ang) * st.R, z = (n.pos ? n.pos.z : e.z) + Math.cos(st.ang) * st.R, y = n.pos && !kp ? n.pos.y : e.y;
    e.x = x; e.z = z;
    const heading = R < 0.01 ? n.yaw || 0 : st.ang + Math.PI / 2; // R≈0: gallery stand-in, stays facing front
    const dx = c.tp.x - x, dz = c.tp.z - z;
    c.rel.yaw = Math.atan2(dx, dz); c.rel.dist = Math.hypot(dx, c.tp.y - y, dz);
    st.face = st.face === undefined ? heading : st.face + H.angDiff(lerp(heading, heading + H.angDiff(c.rel.yaw, heading), kp ? 1 : stop), st.face) * k(kp ? 3 : 1.8);
    const body = H.lookAt(f, c, st, st.face, 20, 0.6);
    // walking: gliding steps, feet just touching the water
    st.ph = (st.ph || 0) + dt * 2.4 * st.go;
    const sw = Math.sin(st.ph) * st.go, lift = Math.abs(Math.cos(st.ph)) * 0.02 * st.go;
    CK.setRoot(f, x, y + H.rootLift(f) + 0.01 + lift + Math.sin(t * 1.3) * 0.006, z, st.face + body * 0.4, 0.04 * st.go, sw * 0.03);
    CK.aim(f, 'thighR', -0.32 * sw, 0, 0.02, 10); CK.aim(f, 'thighL', 0.32 * sw, 0, -0.02, 10);
    CK.aim(f, 'shinR', 0.08 + 0.4 * Math.max(0, -Math.cos(st.ph)) * st.go, 0, 0, 10); CK.aim(f, 'shinL', 0.08 + 0.4 * Math.max(0, Math.cos(st.ph)) * st.go, 0, 0, 10);
    CK.aim(f, 'footR', 0.25 * st.go, 0, 0); CK.aim(f, 'footL', 0.25 * st.go, 0, 0);
    CK.aim(f, 'spine', 0, -sw * 0.06, 0); CK.aim(f, 'chest', Math.sin(t * 1.3) * 0.02, sw * 0.08 + body * 0.3, 0);
    // arms float a little away from the body, sleeves and ribbons trailing
    st.tk = lerp(st.tk || 0, c.talk ? 1 : 0, k(3));
    CK.aim(f, 'uarmR', 0.12 * sw - 0.25 * st.tk, 0, 0.32 + 0.04 * Math.sin(t * 0.9), 4); CK.aim(f, 'farmR', -0.45 - 0.7 * st.tk, 0.2 * st.tk, 0, 4);
    CK.aim(f, 'uarmL', -0.12 * sw, 0, -0.32 - 0.04 * Math.sin(t * 0.9 + 1), 4); CK.aim(f, 'farmL', -0.45, 0, 0, 4);
    CK.aim(f, 'handR', 0, 0, -0.3 * st.tk); CK.aim(f, 'handL', 0.1, 0, 0.2);
    // ribbons rise in the air she walks through
    f.air[0] = Math.sin(t * 0.37) * 1.2; f.air[1] = 0.9; f.air[2] = Math.cos(t * 0.29) * 1.2;
    // each step leaves a ring on the water
    const stepN = Math.floor(st.ph / Math.PI);
    if (st.go > 0.3 && stepN !== st.lastStep) {
      st.lastStep = stepN;
      const side = stepN % 2 ? 1 : -1, fx = Math.cos(st.face) * 0.09 * side, fz = -Math.sin(st.face) * 0.09 * side;
      c.ripple(x + fx, y, z + fz, 0.8, 0.9);
    }
    if (!st.idle || t - st.idle > 2.6) { st.idle = t; if (st.go < 0.3) c.ripple(x, y, z, 1.3, 0.5); }
    f.expr = c.talk ? H.talkMouth(c, st) : stop ? CK.EXPR.smile : CK.EXPR.neutral;
    H.contact(e, x, y, z, f.type.sk.h);
    if (e.d < 90) { const hc = f.type.sk.headC, hr = f.type.sk.headR; CK.bonePoint(f, 'head', hc[0], hc[1] + hr[1] * 1.3, hc[2] + hr[2] * 1.2, _p); f.glow = 0.9 + 0.1 * Math.sin(t * 0.8); H.ownLight(c, _p[0], _p[1], _p[2], 0.42 * f.glow, 0.48 * f.glow, 0.62 * f.glow, 5); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
