/* 题叶人 — a Tang palace lady by a stream (the Tang story of a poem written on a red leaf and set on the palace water). Told apart by: a tall Tang bun with a gold comb, a maple-red
   skirt tied above the breast, a red leaf as big as a fan held up before her, more leaves turning about her. Colours: maple red + cream, accent gold.
   She writes a line on the leaf, sets it on the water, watches it drift away, then takes the next one. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep, clamp } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);
const DRIFT = 0.75; // m: the leaf's reach from the hips when it is on the water

CK.define('tiye', {
  rig(K) {
    const h = K.h, hr = K.J('handR'), hl = K.J('handL'), ch = K.J('chest'), hp = K.J('hips');
    K.robe({ n: 6, r0: [0.1 * h, 0.082 * h], r1: [0.22 * h, 0.19 * h], flare: 0.35 }); K.sleeve('R', 0.11 * h); K.sleeve('L', 0.11 * h);
    for (const s of [1, -1]) { const R = s > 0 ? 'R' : 'L'; K.tail('band' + R, 'chest', [s * 0.02, ch[1] + 0.02 * h, 0.1 * h], [s * 0.05, -0.36 * h, 0.04], 4, { stiff: 1.4, drag: 2, grav: 0.6, collide: 'legs' }); K.tail('pibo' + R, 'chest', [s * 0.13 * h, ch[1] + 0.03 * h, -0.05 * h], [s * 0.2, -0.5 * h, -0.1], 5, { stiff: 0.6, drag: 1.8, grav: 0.35, collide: 'body' }); }
    K.bone('brush', 'handR', [hr[0], hr[1] - 0.045, hr[2] + 0.02]);
    K.bone('drift', 'hips', hp);
    K.bone('leaf', 'handL', [hl[0] + 0.03, hl[1] - 0.05, hl[2] + 0.03], { parent: 'drift', at: [0, 0, DRIFT], rot: [Math.PI / 2, 0, 0] });
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, b = D.bindOf('brush'), l = D.bindOf('leaf'), low = D.f.type.nameIdx.leaf;
    for (const s of ['R', 'L']) { D.z = zc - 0.09 + back * 0.12; D.strip(c.gold, D.chain('pibo' + s), [0.05, 0.07, 0.04], { cap: 3, k: 2 }); }
    D.legs({ c: c.second, shoe: c.gold, z: zc - 0.06 });
    D.z = zc - 0.004; const T = D.torso(c.second); D.begin(zc + 0.003); D.band(c.main, T, 0.3, 1); D.band(c.gold, T, 0.3, 0.42, 1); D.end();
    D.robe(c.gold, c.main, { fold: c.main_, n: 3, t: 0.95, z: zc - 0.001 });
    if (back < 0.3) for (const s of ['R', 'L']) { D.z = zc + 0.01; D.strip(c.gold, D.chain('band' + s), 0.026, { cap: 3 }); }
    D.begin(zc + 0.008); D.collar(c.main, { w: 0.022, under: c.skin }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.second, { skin: c.skin, trim: c.main });
    // the leaf she writes on (as big as a fan) and the brush
    { const p = D.P('leaf', l[0], l[1], l[2]), a = D.P('leaf', l[0] + 0.1, l[1], l[2]), u = D.P('leaf', l[0], l[1] + 0.02, l[2] + 0.1), hz = D.joint('handL')[2]; void a; void low; const rot = Math.atan2(u[0] - p[0], u[1] - p[1]) * -0.35; D.z = Math.max(hz, zc) + 0.13; D.stamp(c.main, WB.paperkit.shape.maple(), [p[0], p[1] + 0.09], 0.42, rot); D.begin(); D.glow = 0.4; for (let i = 0; i < 3; i++) D.ink(c.second, [[p[0] - 0.05 + i * 0.045, p[1] + 0.15], [p[0] - 0.052 + i * 0.045, p[1] + 0.06 - (i & 1) * 0.02]], 0.014, 0); D.glow = 0; D.end(); }
    { const o = [b[0], b[1], b[2]]; D.z = Math.max(D.joint('handR')[2], zc) + 0.16; D.rod(c.wood, 'brush', [o[0] + 0.03, o[1] + 0.15, o[2] - 0.05], [o[0] - 0.012, o[1] - 0.07, o[2] + 0.045], 0.018); D.glow = 0.7; D.disc(c.gold, D.P('brush', o[0] - 0.02, o[1] - 0.11, o[2] + 0.06), 0.018, 0.028); D.glow = 0; }
    // the tall bun, a gold comb, two leaves behind the ear
    D.z = zc + 0.28; D.headFrame(); D.blob(c.hair, [D.hu(-0.5, 0.7), D.hu(-0.66, 1.2), D.hu(-0.36, 1.78), D.hu(0.16, 1.92), D.hu(0.56, 1.6), D.hu(0.6, 1.1), D.hu(0.5, 0.7)]);
    D.begin(zc + 0.284); D.poly(c.gold, [D.hu(-0.36, 1.06), D.hu(-0.3, 1.3), D.hu(0, 1.4), D.hu(0.3, 1.3), D.hu(0.36, 1.06)]); D.end();
    D.z = zc + 0.3; D.head({ c, fringe: 'high', low: -0.55, vol: 1.12 });
    D.z = zc + 0.33; if (D.hv(1.1) > -0.2) D.stamp(c.main, WB.paperkit.shape.maple(), D.hp(1.15, 0.55, 1.08, true), 0.15, -0.5); if (D.hv(0) > 0.2) { D.begin(); for (const s of [1, -1]) D.disc(c.main, D.hp(s * 0.12, 0.42), 0.008, 0.014, 1); D.end(); }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 14, follow: 0.5, expr: CK.EXPR.serene });
    if (!c.talk && st.near > 0.3) f.expr = CK.EXPR.smile; // she opens her eyes when somebody comes
    const t = st.t, low = st.pose === 'kneel' || st.pose === 'sit';
    // the cycle: write (0–6 s) · set the leaf down (6–7.5) · watch it drift (7.5–11.5) · take the next (11.5–13)
    const T = t % 13, tk = st.tk, li = f.type.nameIdx.leaf - CK.NBODY;
    const write = T < 6 ? 1 : 0, place = sstep(6, 7.2, T) * (1 - sstep(11.5, 12.2, T)), take = sstep(11.3, 11.8, T) * (1 - sstep(12.2, 13, T));
    if (T < 11.5) CK.setSlot(f, 'leaf', T > 6.6 ? 1 : 0, 3.2, dt); else f.slot[li] = 0; // back in her hand: a new leaf from the sheaf
    const drift = sstep(7.2, 11.5, T);
    // the drift bone carries the leaf along the water (kneeling) or off on the air (standing)
    const drop = low ? 0.32 : -0.25;
    CK.aim(f, 'drift', Math.asin(clamp(drop / DRIFT, -0.9, 0.9)) + (low ? 0.25 : -0.35) * drift, (low ? -1.1 : 0.8) * drift, 0, 20);
    if (place > 0.5 && !st.rip && low) { st.rip = 1; const a = f.type.bones[f.type.nameIdx.leaf - CK.NBODY]; CK.bonePoint(f, 'leaf', a.at[0], a.at[1], a.at[2], _p); c.ripple(_p[0], _p[1] - 0.03, _p[2], 0.7, 0.8); }
    if (T < 6) st.rip = 0;
    const lean = place * (1 - drift) * (1 - tk);
    CK.aim(f, 'spine', 0.08 + 0.3 * lean, 0, 0, 3); CK.aim(f, 'chest', 0.12 + 0.2 * lean + 0.08 * write, 0, 0, 3);
    // writing: the leaf held up in the left hand, the brush moving in short strokes
    const stroke = Math.sin(t * 5.3) * 0.06 + Math.sin(t * 2.1) * 0.05;
    CK.aim(f, 'uarmL', lerp(lerp(-0.55, -0.9, lean), 0.05, take), 0.2, -0.15, 4);
    CK.aim(f, 'farmL', lerp(lerp(-1.45, -0.6, lean), -0.9, take), lerp(0.6, 0.2, lean), 0, 4);
    CK.aim(f, 'handL', -0.3, 0, 0.3, 4);
    CK.aim(f, 'uarmR', lerp(-0.6 + stroke * write, -0.85, tk), 0.15, 0.12, 6);
    CK.aim(f, 'farmR', lerp(-1.5 + stroke * 2 * write, -1.1, tk), lerp(-0.35, 0.3, tk), 0, 8);
    CK.aim(f, 'handR', 0.3 + stroke * write, 0, 0.2, 8);
    // she watches the leaf go, then looks at the traveller only if they are close
    if (drift > 0.1 && st.near < 0.5) { CK.aim(f, 'head', 0.35, (low ? -0.6 : 0.4) * drift, 0, 2.5); f.look[0] = lerp(f.look[0], (low ? -0.8 : 0.6) * drift, k(2)); f.look[1] = lerp(f.look[1], -0.5, k(2)); }
    else if (write && st.near < 0.5) { CK.aim(f, 'head', 0.4, 0.1, 0, 3); f.look[1] = lerp(f.look[1], -0.8, k(3)); f.look[0] = lerp(f.look[0], 0.2, k(3)); }
    f.glow = 0.9 + 0.1 * Math.sin(t * 3.1);
    if (e.d < 42) { const a = f.type.bones[f.type.nameIdx.brush - CK.NBODY].at; CK.bonePoint(f, 'brush', a[0] - 0.02, a[1] - 0.12, a[2] + 0.06, _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.9 * f.glow, 0.62 * f.glow, 0.28 * f.glow, 4); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
