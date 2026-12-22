/* 山鬼 — the mountain spirit (《九歌·山鬼》「被薜荔兮带女萝」「被石兰兮带杜衡，折芳馨兮遗所思」). Told apart by: a dress and cape cut into leaf teeth, moss-green hair to the knee
   with a crown of mountain flowers, bare feet, a glowing orchid branch as long as her arm; her spotted leopard keeps near (an animal: life-mesh.js). Colours: leaf green + flower pink.
   She looks into the fog, lifts the orchids to her face and holds them out when she speaks. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const _p = new Float64Array(3);
/** One leaf from its stalk p to its tip q, w wide, with a midrib. */
function leaf(D, c, rib, p, q, w) { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1e-6, nx = -dy / l * w * 0.5, ny = dx / l * w * 0.5, at = (t, k) => [p[0] + dx * t + nx * k, p[1] + dy * t + ny * k]; D.poly(c, [at(0, 0.25), at(0.3, 1), at(0.62, 0.8), at(1, 0), at(0.62, -0.8), at(0.3, -1), at(0, -0.25)]); if (rib) D.poly(rib, [at(0.05, 0.1), at(0.9, 0), at(0.05, -0.1)], 1); }

CK.define('shangui', {
  rig(K) {
    const h = K.h, hp = K.J('hips'), hd = K.J('handR');
    K.robe({ n: 6, bot: 0.17 * h, r1: [0.2 * h, 0.18 * h], flare: 0.45 }); K.hair(4, 0.6 * h, { w: 0.95, spread: 0.55, segs: 5 });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; K.tail('dodder' + i, 'hips', [Math.sin(a) * 0.09 * h, hp[1] + 0.05 * h, Math.cos(a) * 0.075 * h], [Math.sin(a) * 0.12, -0.27 * h, Math.cos(a) * 0.1], 3, { stiff: 1.5, drag: 2, grav: 0.7, collide: 'legs' }); }
    K.bone('sprig', 'handR', [hd[0], hd[1] - 0.05, hd[2] + 0.015]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, g = D.bindOf('sprig'), sy = D.bindOf('uarmR')[1];
    D.legs({ c: c.skin, shoe: c.skin, z: zc - 0.06, w: [0.075, 0.062, 0.048] });
    D.robe(c.second, c.main, { fold: c.main_, n: 2, t: 0.86, teeth: [7, 0.13] });
    for (let i = 0; i < 4; i++) { const q = D.chain('dodder' + i); D.z = zc - 0.01 + q[0][2] * 0.2; D.strip(c.vine, q, [0.022, 0.03, 0.012], { cap: 2 }); }
    D.z = zc; const T = D.torso(c.main); D.begin(zc + 0.004); D.band(c.vine, T, 0.74, 0.9); D.end();
    for (const s of ['R', 'L']) D.arm(s, c.main, { bare: 1, skin: c.skin, w: [0.06, 0.05, 0.044] });
    // the cape of leaves over the shoulders
    D.z = zc + 0.1; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.35, x = Math.sin(a), z = Math.cos(a); if (D.face('chest', x, 0, z) < -0.25) continue; const p = D.P('chest', x * 0.115 * h, sy - 0.005 * h, z * 0.06 * h), q = D.P('chest', x * 0.2 * h, sy - 0.095 * h, z * 0.12 * h); D.z += 0.001; leaf(D, i & 1 ? c.second : c.main, i & 1 ? c.main : c.second, p, q, 0.075 * h); }
    { const q = D.cols('hair', D.f.type.hairs); D.z = zc + 0.03 + back * 0.2; D.begin(); const E = D.fall(c.hair, q, { w0: 0.05, teeth: [6, 0.07] }); D.pleats(c.hair_, E, [[0.5, 0.25, 0.05], [0.5, 0.6, 0.06], [0.55, 0.88, 0.04]], 0.08, 0.9); D.end();
      if (back > -0.3) for (const [s, t] of [[0.3, 0.3], [0.7, 0.5], [0.4, 0.7]]) { D.begin(); const p = D.on(E, s, t); leaf(D, c.vine, 0, p, [p[0] + 0.05, p[1] - 0.09], 0.05); D.end(); } }
    D.z = zc + 0.3; D.head({ c, fringe: 'side', low: -0.75, vol: 1.12, browC: c.hair });
    D.z = zc + 0.33; for (let i = 0; i < 9; i++) { const u = (i - 4) * 0.68; if (D.hv(u) < -0.1) continue; const p = D.hp(u, 0.62, 1.1, true); if (i & 1) leaf(D, c.main, 0, [p[0], p[1] - 0.02], [p[0] + Math.sin(u + D.HD.th) * 0.05, p[1] + 0.09], 0.05); else { D.stamp(i % 4 ? c.white : c.flower, WB.paperkit.shape.plum(), p, 0.105, u); D.disc(c.gold, p, 0.013, undefined, 1); } D.z += 0.001; }
    // the orchid branch
    { const L = (x, y, z) => D.P('sprig', g[0] + x, g[1] + y, g[2] + z), q = [L(0, -0.06, -0.03), L(0, 0.14, 0.05), L(0.03, 0.34, 0.14), L(0.05, 0.5, 0.28)]; D.z = Math.max(D.joint('handR')[2], zc) + 0.1; D.strip(c.second, q, [0.022, 0.018, 0.012], { k: 3 }); for (const [a, b, s] of [[q[0], q[1], 1], [q[0], q[1], -1]]) leaf(D, c.main, 0, a, [b[0] + s * 0.14, b[1] + 0.03], 0.05);
      D.glow = 0.45; for (const [p, s, k] of [[q[1], 0.13, 0], [q[2], 0.16, 1], [q[3], 0.13, 2], [[(q[1][0] + q[2][0]) / 2 + 0.08, (q[1][1] + q[2][1]) / 2], 0.11, 3]]) { D.z += 0.001; D.stamp(k & 1 ? c.white : c.flower, WB.paperkit.shape.plum(), p, s, k); D.disc(c.vine, p, s * 0.16, undefined, 1); } D.glow = 0; }
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers, dt = c.dt;
    const k = (r) => 1 - Math.exp(-r * dt);
    H.base(f, c, st, e, { range: 16, follow: 0.6 });
    const t = st.t, sit = st.pose === 'sit' || st.pose === 'kneel';
    // she looks into the fog, lifts the orchids to her face now and then, and holds them out when she speaks
    const cyc = (t % 14) / 14, smell = sstep(0.55, 0.62, cyc) * (1 - sstep(0.78, 0.86, cyc));
    const tk = st.tk;
    CK.aim(f, 'uarmR', lerp(lerp(-0.45, -1.05, smell), -0.95, tk), 0.1, 0.18, 4);
    CK.aim(f, 'farmR', lerp(lerp(-0.85, -1.9, smell), -0.55, tk), lerp(-0.2, -0.6, smell), 0, 4);
    CK.aim(f, 'handR', lerp(0.2, -0.2, tk), 0, 0, 4);
    if (sit) { CK.aim(f, 'uarmL', -0.25, 0, -0.35, 3); CK.aim(f, 'farmL', -0.35, 0, 0, 3); CK.aim(f, 'handL', -0.4, 0, -0.3, 3); }
    else { CK.aim(f, 'uarmL', 0.05, 0, -0.12, 3); CK.aim(f, 'farmL', -0.4, 0, 0, 3); }
    if (smell > 0.3 && st.near < 0.5) { CK.aim(f, 'head', 0.25, 0.25, 0.1, 3); f.expr = CK.EXPR.serene; }
    else if (!c.talk && st.near < 0.3) { f.look[0] = lerp(f.look[0], Math.sin(t * 0.17) * 0.6, k(1.5)); f.look[1] = lerp(f.look[1], -0.1, k(1.5)); }
    // her own mountain wind in the hair and the girdle
    f.air[0] += Math.sin(t * 0.31) * 1.6; f.air[1] += 0.4; f.air[2] += Math.cos(t * 0.23) * 1.6;
    f.glow = 0.9 + 0.1 * Math.sin(t * 1.7) + 0.25 * smell;
    if (e.d < 42) { const b = f.type.bones[f.type.nameIdx.sprig - CK.NBODY].at; CK.bonePoint(f, 'sprig', b[0] + 0.02, b[1] + 0.24, b[2] + 0.06, _p); H.ownLight(c, _p[0], _p[1], _p[2], 0.42 * f.glow, 0.7 * f.glow, 0.45 * f.glow, 5); }
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
