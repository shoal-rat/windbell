/* The generic robed person: any WB.cast id without its own file. Also the smallest example of a figure file: rig (bones, chains) + draw
   (the cut pieces) + motion. Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;

CK.define('generic', {
  rig(K) {
    const hl = K.J('handL');
    K.robe({ n: 6 }); K.sleeve('R'); K.sleeve('L');
    K.bone('lamp', 'handL', [hl[0], hl[1] - 0.14, hl[2] + 0.02]);
  },
  draw(D, f, c) {
    const h = D.h, zc = D.joint('chest')[2], l = D.bindOf('lamp');
    D.legs({ c: c.main_, shoe: c.hair, z: zc - 0.06 });
    D.robe(c.second, c.main, { fold: c.main_ });
    D.z = zc; const T = D.torso(c.main); D.begin(zc + 0.004); D.band(c.accent, T, 0.72, 0.9); D.end(); D.begin(zc + 0.006); D.collar(c.second, { under: c.white }); D.end();
    for (const s of ['R', 'L']) D.wide(s, c.main, { skin: c.skin, trim: c.second });
    D.z = D.joint('handL')[2] + 0.08; D.rod(c.wood, 'lamp', [l[0], l[1] + 0.12, l[2]], [l[0], l[1], l[2]], 0.012);
    D.glow = 0.9; D.disc(c.accent, D.joint('lamp'), 0.06 * h, 0.075 * h); D.glow = 0;
    D.z = zc + 0.29; D.disc(c.hair, D.hu(0, 1.1), 0, 0, 1); D.head({ c, fringe: 'part', low: -0.6 });
  },
  motion(f, c, st, e) {
    const H = WB.actors.helpers;
    if (e.kind === 'keeper') H.keeperMotion(f, c, st, e); else H.npcMotion(f, c, st, e);
    // the lamp: a pool of warm light at night, near (H.ownLight); by day only its paper glows
    H.lamp(f, c, 'lamp', 0, 1.15, 0.7, 0.34, 6);
  },
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
