/* 弦月 — the night-watch of the moon gate (WB.cast.xianyue), the bell spirit. Told apart by: long moon-silver hair tied low, a flared night-blue
   watch coat with a moon-white lining, a half-moon paper lantern on a pole (a real, flickering light). Colours: night indigo + moon white, accent lantern gold.
   Strikes on the beat, raises the lantern when a song starts, strains in the wind cage, bows when the duel is won. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep } = CK.math;
const lerp = (a, b, t) => a + (b - a) * t;
const _p = new Float64Array(3);
const POLE = [0.26, 0.05, 0.62]; // the pole from her hand to its tip (bind)
// one unit across: a half moon with its flat side up · a crescent · a bow of ribbon
const HALF = (() => { const o = [[-0.5, 0.3], [0.5, 0.3]]; for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; o.push([Math.cos(a) * 0.5, 0.3 - Math.sin(a) * 0.62]); } return o; })();
const MOON = [[0.1, 0.5], [-0.3, 0.42], [-0.5, 0.1], [-0.46, -0.24], [-0.2, -0.46], [0.12, -0.5], [-0.1, -0.24], [-0.16, 0], [-0.1, 0.26]];
const BOW = [[0, 0.08], [0.42, 0.3], [0.5, 0], [0.4, -0.24], [0.12, -0.08], [0.2, -0.6], [0.02, -0.2], [-0.16, -0.62], [-0.12, -0.08], [-0.4, -0.24], [-0.5, 0], [-0.42, 0.3]];

CK.define('xianyue', {
  rig(K) {
    const h = K.h, hd = K.J('handR'), g = [hd[0] + 0.006, hd[1] - 0.045, hd[2] + 0.01];
    K.robe({ n: 6, r0: [0.084 * h, 0.066 * h], r1: [0.2 * h, 0.16 * h], flare: 0.35 });
    K.hair(3, 0.66 * h, { w: 0.6, spread: 0.45, segs: 5, back: 0.06 });
    K.sleeve('R', 0.2 * h); K.sleeve('L', 0.23 * h);
    K.bone('pole', 'handR', g);
    K.tail('lantern', 'pole', [g[0] + POLE[0], g[1] + POLE[1], g[2] + POLE[2]], [0, -0.17, 0], 2, { stiff: 1.2, drag: 1.6, grav: 1, collide: 'none' });
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], back = -D.front, g = D.bindOf('pole');
    D.legs({ c: c.second, shoe: c.main_, z: zc - 0.06 });
    const E = D.robe(c.white, c.main, { fold: c.main_, t: 0.92 });
    if (back < 0) { D.begin(D.z + 0.001); D.pleats(c.white, E, [[0.5, 0.5, 0.07]], 0.02, 0.99); D.end(); }
    D.z = zc; const T = D.torso(c.main); D.begin(zc + 0.004); D.band(c.second, T, 0.72, 0.94); D.end(); D.begin(zc + 0.006); D.collar(c.white, { w: 0.03, under: c.second }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.white, lining: c.white });
    D.longHair(c, { tie: [c.main, 0.4], teeth: [4, 0.07] });
    // the lantern: a half moon of lit paper on its pole
    const q = D.chain('lantern'), e = q[2], hz = D.joint('handR')[2]; D.z = Math.max(hz, zc) + 0.12; D.rod(c.wood, 'pole', [g[0] - POLE[0] * 0.25, g[1] - POLE[1] * 0.25, g[2] - POLE[2] * 0.25], [g[0] + POLE[0], g[1] + POLE[1], g[2] + POLE[2]], 0.026);
    D.strip(c.main_, q, 0.012); const a = Math.atan2(e[0] - q[0][0], q[0][1] - e[1]); D.glow = 0.95; D.stamp(c.glow, HALF, [e[0], e[1] - 0.06], 0.36, a); D.glow = 0.55; D.begin(D.z + 0.001); for (const u of [-0.24, 0, 0.24]) D.ink(c.glow_, [[e[0] + u * 0.36, e[1] + 0.1 - 0.06], [e[0] + u * 0.3, e[1] - 0.19 + Math.abs(u) * 0.12]], 0.009, 0); D.end(); D.glow = 0;
    D.strip(c.white, [[e[0] - 0.19, e[1] + 0.045], [e[0] + 0.19, e[1] + 0.045]], 0.03, { k: 0 }); D.strip(c.red, [[e[0], e[1] - 0.23], [e[0] + Math.sin(a) * 0.02, e[1] - 0.36]], [0.018, 0.034], { k: 0 });
    D.z = zc + 0.3; D.head({ c, fringe: 'part', low: -0.62, vol: 1.13 });
    if (D.hv(-1.0) > 0) { const p = D.hp(-0.95, 0.62, 1.08); D.z = zc + 0.34; D.stamp(c.gold, MOON, p, 0.15, 0.4); }
    if (back > 0.4) { D.z = zc + 0.34; const p = D.hu(0, -0.35); D.stamp(c.main, BOW, p, 0.24, 0); }
  },
  motion(f, c, st, e) {
    const s = c.s, b = s && s.boss, dt = c.dt, t = c.t;
    const k = (r) => 1 - Math.exp(-r * dt);
    for (const ev of c.ev) {
      if (ev === 'burst') st.strike = 0.28;
      else if (ev.startsWith('song:')) st.raise = 1.8;
      else if (ev === 'hit' && b && b.hit > 0) st.hurt = 0.4;
      else if (ev.startsWith('skim:')) { st.skim = 1; st.skimS = (st.skimS || 1) * -1; } // a bullet skimmed close: she sways, the lantern swings
    }
    // the beat (feature-detected): a dip of the body on every beat, the clapper on every downbeat
    const B = s && s.beat && s.beat.on ? s.beat : null, pulse = B ? B.pulse || 0 : 0, down = B ? B.down || 0 : 0;
    if (down > 0.85 && (st.down || 0) <= 0.85 && !(st.strike > 0)) st.strike = 0.28;
    st.down = down; st.nod = 0.1 * down;
    st.skim = Math.max(0, (st.skim || 0) - dt * 1.4);
    st.strike = Math.max(0, (st.strike || 0) - dt); st.raise = Math.max(0, (st.raise || 0) - dt); st.hurt = Math.max(0, (st.hurt || 0) - dt);
    if (b && b.hit > 0) f.flash = Math.max(f.flash, 0.45 * Math.min(1, b.hit * 4));
    const bound = b && b.bound > 0 ? 1 : 0, won = s && s.phase === 'win' ? 1 : 0;
    st.bnd = lerp(st.bnd || 0, bound, k(6)); st.won = lerp(st.won || 0, won, k(2));
    // face the traveller
    const yaw = c.rel.yaw;
    st.yaw = st.yaw === undefined ? yaw : st.yaw + WB.actors.helpers.angDiff(yaw, st.yaw) * k(2.2);
    WB.actors.helpers.lookAt(f, c, st, st.yaw, 400, 0.25);
    const bob = Math.sin(t * 1.25) * 0.22, sway = Math.sin(t * 0.8);
    const skimW = st.skim * st.skim * Math.sin((1 - st.skim) * 9) * (st.skimS || 1);
    CK.setRoot(f, e.x, e.y + bob - 0.04 * pulse + WB.actors.helpers.rootLift(f), e.z, st.yaw, 0.04 * sway * (1 - st.bnd) + 0.03 * pulse, 0.03 * Math.sin(t * 0.6) + 0.22 * skimW);
    // floating legs under the coat
    WB.actors.helpers.floatLegs(f, t);
    // body: strain in the cage, bow when won
    const bnd = st.bnd, wonK = st.won;
    CK.aim(f, 'spine', lerp(0.02 * sway, -0.3, bnd) + wonK * 0.55 + 0.07 * pulse, 0, 0.06 * Math.sin(t * 7) * bnd - 0.12 * skimW, 6);
    CK.aim(f, 'chest', lerp(0, -0.2, bnd) + wonK * 0.25 + 0.05 * pulse, 0, -0.1 * skimW, 6);
    if (wonK > 0.3) CK.aim(f, 'head', 0.45 * wonK, 0, 0, 4);
    // right arm: lantern held out; raised high when a song begins
    const raise = sstep(0, 0.35, st.raise) * (1 - sstep(1.4, 1.8, 1.8 - st.raise) * 0) * (st.raise > 0 ? 1 : 0);
    const rx = lerp(lerp(-0.42, -2.55, raise), -0.9, bnd), rz = lerp(lerp(0.22, 0.3, raise), 0.9, bnd);
    CK.aim(f, 'uarmR', lerp(rx, -0.2, wonK), 0, lerp(rz, 0.05, wonK), 5);
    CK.aim(f, 'farmR', lerp(lerp(-0.55, -0.15, raise), -0.3, bnd), 0, 0, 5);
    CK.aim(f, 'handR', lerp(0.35, 0.0, raise), 0, 0, 5);
    // left arm: striker over the clapper, a quick strike on every beat
    const strike = st.strike > 0 ? Math.sin((0.28 - st.strike) / 0.28 * Math.PI) : 0;
    CK.aim(f, 'uarmL', lerp(lerp(-0.55, -0.35, strike), -0.9, bnd) + wonK * 0.3, 0, lerp(-0.25, -0.9, bnd), strike > 0 ? 22 : 7);
    CK.aim(f, 'farmL', lerp(lerp(-1.25, -0.45, strike), -0.3, bnd) - wonK * 0.4, 0.25, 0, strike > 0 ? 22 : 7);
    // hair and coat answer the cage wind
    f.air[0] = Math.sin(t * 2.7) * 6 * st.bnd + 9 * skimW; f.air[1] = 3 * st.bnd + 2 * pulse; f.air[2] = Math.cos(t * 2.3) * 6 * st.bnd;
    // the lantern is a real light, flickering a little
    const fl = 0.88 + 0.08 * Math.sin(t * 13.1) + 0.05 * Math.sin(t * 29.7 + 1.3) + 0.04 * Math.sin(t * 5.3);
    f.glow = fl;
    if (CK.chainPoint(f, 'lantern', -1, _p)) c.light(_p[0], _p[1] - 0.1, _p[2], 2.3 * fl, 1.35 * fl, 0.62 * fl, 26);
    f.expr = st.hurt > 0 ? CK.EXPR.wince : bnd > 0.5 ? CK.EXPR.strain : wonK > 0.5 ? CK.EXPR.serene : CK.EXPR.smile;
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
