/* slot props — the common kinds of every island (owner town, round 8a: card models), built with the card kit WB.props.card.
   Instanced: torii · lantern (stone card, 4 hats) · paperlantern (stand; with `to` a baked string) · stele · shrine · pagoda ·
   hut · boat (a folded boat) · post (arena pole with streamers). Baked in world space, following the ground: bridge · fence ·
   flags · stairs. Local frame: stands on y = 0 (feet sink below it), faces +Z, s = 1. Registry: docs/api/props.md. */
(function (root) {
'use strict';
const WB = root.WB, P = WB.props, K = P.card, MA = WB.math;
if (!K) return;
const MAT = P.MAT, { C, Acc, RIM, rim, mixc, mulc, h2, TAU, PK, ball, octa, thread, pennant, line, zig, sweep, LAMPS, lantern, pane, rail, stoneLamp, hip, gable, flower, FACE, fp, fquad, fbox, strip, wall, win, poster, vine, plant } = K;
const FLAGS = [C.vermilion, C.lampCream, C.tileTeal, C.lampGold, C.lampRose];
const spot = (p, n, s) => Math.floor(h2(Math.round(p.x), Math.round(p.z), s) * n);   // an individual by its place

// ================================================================== torii: two folded posts, two cut beams, a rope with folded strips
P.register('torii', {
  build(p) {
    const A = Acc(), half = 1.8, big = (p.s || 1) >= 2, v = C.vermilion, v2 = mixc(C.vermilion, C.lampRed, 0.6), teal = C.tileTeal;
    for (const sx of [-1, 1]) {
      const x = sx * half, tilt = -sx * 0.09;
      A.rings(x, 0, 0, [[0.5, -0.5], [0.5, 0.1], [0.36, 0.26], [0, 0.26]], 8, (j, i) => (j === 1 ? rim(C.stoneCard, 0.5) : i & 1 ? C.stoneCardD : C.stoneCard));
      A.tube([x, 0.2, 0], [x + tilt * 0.17, 0.86, 0], 0.25, 0.245, 8, C.indigoL, { open: true }); A.tube([x + tilt * 0.17, 0.86, 0], [x + tilt * 0.18, 0.95, 0], 0.27, 0.27, 8, C.gold, { both: true });
      A.tag(MAT.card, 2, 0.12); A.tube([x + tilt * 0.18, 0.95, 0], [x + tilt, 4.16, 0], 0.235, 0.195, 8, v, { col2: v2, open: true }); A.tag(MAT.card);
      A.box(x + tilt * 0.8 + sx * 0.3, 3.32, 0, 0.1, 0.2, 0.34, C.gold);
    }
    sweep(A, 0, 0, half + 0.5, 3.19, 0.27, 0.075, 0, 2, v, { n: 2 });
    sweep(A, 0, 0, half + 0.86, 4.1, 0.25, 0.17, 0.34, 2.6, v, { n: 12 });
    sweep(A, 0, 0, half + 1.04, 4.36, 0.2, 0.25, 0.4, 2.6, teal, { n: 12, cut: 0.14, top: rim(teal, 0.35) });
    A.box(0, 3.78, 0, 0.2, 0.66, 0.13, v);
    if (big) { A.box(0, 3.76, 0.12, 0.72, 0.9, 0.05, C.indigoL); A.box(0, 3.76, 0.15, 0.58, 0.76, 0.04, C.cream); flower(A, [0, 3.76, 0.18], [0, 0, 1], 0.46, C.gold, 8, C.vermilion); }
    else { flower(A, [0, 3.78, 0.075], [0, 0, 1], 0.34, C.gold, 8); }
    // a rope of red and white under the tie beam, three folded strips
    const y0 = 3.12, at = (t) => [(-half + 0.16) + (half * 2 - 0.32) * t, y0 - 0.2 * 4 * t * (1 - t), 0.0]; A.tag(MAT.thread);
    for (let i = 0; i < 14; i++) A.beam(at(i / 14), at((i + 1) / 14), 0.085, 0.085, i & 1 ? C.white : C.thread);
    for (const t of [0.24, 0.5, 0.76]) { const q = at(t); zig(A, [q[0], q[1] - 0.04, 0], [0, 0, 1], 0.6, 0.16); }
    return A.out();
  },
  variant: (p) => ((p.s || 1) >= 2 ? 'big' : ''), foot: 1.9, blob: 2.6, blobK: 0.45, far: 600,
});

// ================================================================== stone lantern, four hats
const HATS = [C.tileTeal, C.roofPlum, C.vermilion, C.roofIndigo], hatOf = (p) => spot(p, 4, 5);
P.register('lantern', { build(p) { const A = Acc(), v = hatOf(p); stoneLamp(A, 0, 0, 0, 2.1, 0.6, { col: C.stoneCard, col2: mixc(C.stoneCard, C.stoneCardD, 0.7), hat: HATS[v], slot: 1, emis: 2.6, trim: [2, 4, 1, 3][v], pat: [2, 1, 0, 3][v] }); return A.out(); },
  variant: hatOf, lights: () => [[0, 1.33, 0, 9, 'stone']], foot: 0.42, blob: 1.15, blobK: 0.6, far: 260 });

// ================================================================== paper lanterns: on a bent stand (point) or strung on a line (to)
P.register('paperlantern', {
  build(p, mk, ctx) {
    if (!p.to) {
      const A = Acc(), h = p.yOff || 2.2, v = spot(p, 5, 6); let u = [-0.55, -h - 0.4, 0];
      if (h < 1) { for (let i = 0; i < 4; i++) { const g = i * TAU / 4 + 0.78, c = Math.cos(g), q = Math.sin(g); A.beam([c * 0.3, -h, q * 0.3], [c * 0.12, -h + 0.34, q * 0.12], 0.05, 0.06, C.cedar); } A.rings(0, -h + 0.3, 0, [[0.26, 0], [0.26, 0.06], [0, 0.06]], 8, C.straw); A.bare = true; lantern(A, 0, -h + 0.66, 0, 0.32, 0.56, [0, 4, 1][v % 3], LAMPS[v], 1); return A.out(); }   // set down on a deck
      A.box(-0.55, -h + 0.06, 0, 0.42, 0.3, 0.42, C.stoneCard); for (const q of [[-0.55, -h * 0.4, 0], [-0.52, 0.45, 0], [-0.36, 0.76, 0], [-0.06, 0.88, 0], [0.14, 0.82, 0]]) { A.tube(u, q, 0.05, 0.045, 6, C.cedar, { col2: C.timber }); u = q; }
      octa(A, 0.2, 0.8, 0, 0.07, 0.07, C.gold); lantern(A, 0, 0, 0, 0.32, 0.56, [0, 1, 2, 0, 4][v], LAMPS[v], 1, 0.86); return A.out();
    }
    const A = Acc().frame(0, 0, 0, 0), a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], L = Math.hypot(b[0] - a[0], b[2] - a[2]), at = line(A, a, b, 0.05 * L + 0.2, Math.max(6, Math.ceil(L / 1.6))), n = Math.max(1, Math.floor(L / 1.7)), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    for (let i = 1; i <= n; i++) { const q = at(i / (n + 1)), r = 0.24 * (p.s || 1), h = 0.44 * (p.s || 1), cy = q[1] - 0.14 - h / 2; lantern(A, q[0], cy, q[2], r, h, [0, 1, 5, 0, 4][i % 5], LAMPS[i % 8], 1, q[1], 3, yaw); ctx.lamp(q[0], cy, q[2], 7, 'paper'); }
    return A.out();
  },
  bakeIf: (p) => !!p.to, variant: (p) => Math.round((p.yOff || 2.2) * 10) + ':' + spot(p, 5, 6),
  lights: () => [[0, 0, 0, 8, 'paper']], foot: 0, blob: 0.7, blobK: 0.35, far: 220,
});

// ================================================================== stele: a slab of card on a base, a cut picture on its face
P.register('stele', {
  build(p) {
    const A = Acc(), v = spot(p, 6, 8), c = [C.stoneCard, C.mist, C.rose][v % 3], W = 0.46, H = 1.62, o = [];
    A.box(0, 0.02, 0, 1.3, 0.62, 0.8, C.stoneCardD, 0, 0.8); A.tag(MAT.print, 0, 6 + v % 5); A.box(0, 0.4, 0, 1.12, 0.16, 0.64, C.stoneCard); A.tag(MAT.card);
    for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; o.push([Math.cos(a) * W, H + Math.sin(a) * 0.24]); }
    const S = [[-W, 0.46], [W, 0.46], ...o], n = S.length, t = 0.12;
    for (const sg of [1, -1]) for (let i = 1; i + 1 < n; i++) { const q = [S[0], S[i], S[i + 1]].map((k) => [k[0], k[1], sg * t]); if (sg > 0) A.tri(q[0], q[1], q[2], c); else A.tri(q[2], q[1], q[0], mulc(c, 0.95)); }
    for (let i = 0; i < n; i++) { const a = S[i], b = S[(i + 1) % n]; A.quad([a[0], a[1], t], [a[0], a[1], -t], [b[0], b[1], -t], [b[0], b[1], t], rim(c, 0.7)); }
    poster(A, FACE(W, t).front, 0, 1.08, 0.72, 1.0, v, C.cream, [C.indigoL, C.tileTeal, C.plum][v % 3], v); flower(A, [0, 1.71, t], [0, 0, 1], 0.24, C.vermilion, 8);
    return A.out();
  }, variant: (p) => spot(p, 6, 8), foot: 0.55, blob: 1.2, far: 220,
});

// ================================================================== slab: a flat stone at the water, two sheets of heavy card, the upper one a hand smaller (its top at the prop's height)
P.register('slab', {
  build(p) {
    const A = Acc(), v = spot(p, 5, 8), n = 9, L = p.w || 1.25, at = (k, y) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, r = L * k * (0.86 + 0.2 * h2(i, v, 5)); o.push([Math.cos(a) * r * 1.2, y, Math.sin(a) * r]); } return o; };
    for (const [k0, k1, y0, y1, c] of [[1.12, 1.08, -0.7, -0.17, C.stoneCardD], [0.98, 0.94, -0.17, 0, C.stoneCard]]) {
      const a = at(k0, y0), b = at(k1, y1), m = [0, y1 + 0.004, 0];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; A.quad(a[i], b[i], b[j], a[j], mulc(c, i & 1 ? 0.86 : 0.94), [0.62, 1, 1, 0.62]); A.tri(m, b[j], b[i], mixc(c, C.white, i % 3 === 0 ? 0.16 : i % 3 === 1 ? 0.04 : 0.1)); }
    }
    return A.out();
  }, variant: (p) => spot(p, 5, 8), foot: 1.3, blob: 1.7, far: 220,
});

// ================================================================== shrine: cream walls, vermilion posts, lattice doors, a pleated jade roof
P.register('shrine', {
  build(p) {
    const A = Acc(), v = spot(p, 3, 9), w = 2.6, d = 2.0, y0 = 0.46, h = 2.0, F = FACE(w / 2, d / 2), roof = [C.tileTeal, C.roofPlum, C.jade][v], post = C.vermilion;
    A.tag(MAT.print, 0, 6 + v); A.box(0, -0.1, 0, w + 0.9, 0.86, d + 0.9, C.stoneCard, 0, 0.8); A.tag(MAT.card); A.box(0, 0.38, 0, w + 0.5, 0.14, d + 0.5, C.cedar); A.box(0, 0.02, d / 2 + 0.72, 1.4, 0.32, 0.5, C.stoneCard, 0, 0.8);
    for (const f of ['back', 'right', 'left']) { const q = F[f], H = [-0.42, 0.42, y0 + 0.75, y0 + 1.55]; wall(A, q, -q.L, q.L, y0, y0 + h, C.cream, H, 3); win(A, q, H, { lid: 1, lit: 0.8, pat: 2, trim: 1, wall: C.cream }); }
    { const q = F.front; wall(A, q, -q.L, q.L, y0, y0 + h, C.cream, [-w / 2 + 0.1, w / 2 - 0.1, y0 + 0.12, y0 + 1.72]); for (let i = -1; i <= 1; i++) win(A, q, [i * 0.82 - 0.39, i * 0.82 + 0.39, y0 + 0.12, y0 + 1.72], { lid: 1, lit: 1.0, pat: i ? 1 : 3, trim: 1, wall: C.cream, cell: 0.26, deep: 0.06 }); }
    for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [-w / 6, d / 2 + 0.03], [w / 6, d / 2 + 0.03]]) A.tube([x, y0, z], [x, y0 + h, z], 0.1, 0.095, 6, post, { col2: C.lampRed, open: true });
    for (const f of ['front', 'back', 'left', 'right']) { const q = F[f]; fbox(A, q, -q.L - 0.16, q.L + 0.16, y0 + h - 0.26, y0 + h - 0.08, 0, 0.12, post); fbox(A, q, -q.L - 0.1, q.L + 0.1, y0, y0 + 0.12, 0, 0.1, C.timber); }
    // the rope and its strips, the offering box, two small lanterns
    const yr = y0 + h - 0.3, at = (t) => [(-w / 2 - 0.05) + (w + 0.1) * t, yr - 0.2 * 4 * t * (1 - t), d / 2 + 0.16]; A.tag(MAT.thread); for (let i = 0; i < 12; i++) A.beam(at(i / 12), at((i + 1) / 12), 0.09, 0.09, i & 1 ? C.white : C.thread);
    for (const t of [0.2, 0.5, 0.8]) zig(A, [at(t)[0], at(t)[1] - 0.04, d / 2 + 0.17], [0, 0, 1], 0.5, 0.14);
    A.tag(MAT.board); A.box(0, 0.72, d / 2 + 0.5, 0.86, 0.46, 0.42, C.cedar); A.tag(MAT.card); A.box(0, 0.97, d / 2 + 0.5, 0.94, 0.06, 0.5, C.gold); for (const sx of [-1, 1]) lantern(A, sx * (w / 2 + 0.2), 1.72, d / 2 + 0.42, 0.19, 0.34, 0, C.lampRed, 1, 2.35, 2.4);
    gable(A, 0, y0 + h, 0, w + 0.2, d + 0.1, 0.8, 0.4, 1.25, roof, C.cream, { flower: C.vermilion });
    return A.out();
  }, variant: (p) => spot(p, 3, 9),
  lights: () => [[0, 1.4, 1.6, 6, 'paper']], alwaysLit: true, foot: 2.0, blob: 3.2, blobK: 0.5, far: 420,
});

// ================================================================== pagoda (高风台): square storeys, cut windows all round, a pleated roof on each
P.register('pagoda', {
  build(p) {
    const A = Acc(), tiers = Math.max(1, Math.min(7, p.tiers || 3)), w = 3.4; let y = 0.3;
    A.tag(MAT.print, 0, 1); A.box(0, -0.2, 0, w + 1.2, 1.0, w + 1.2, C.stoneCard, 0, 0.8); A.tag(MAT.card);
    for (let k = 0; k < tiers; k++) {
      const h = k === 0 ? 2.1 : 1.45, ww = w * (1 - 0.13 * k), F = FACE(ww / 2, ww / 2), col = k & 1 ? C.white : C.cream;
      for (const f of ['front', 'back', 'left', 'right']) { const q = F[f], a = ww * 0.3, H = [-a, a, y + h * 0.24, y + h * 0.82]; wall(A, q, -q.L, q.L, y, y + h, col, H, k === 0 ? 2 : 0); win(A, q, H, { lid: 1, lit: 1.9, pat: k % 4, trim: 1, wall: col, cell: 0.3 }); fbox(A, q, -q.L - 0.06, q.L + 0.06, y + h - 0.2, y + h - 0.04, 0, 0.08, C.vermilion); fbox(A, q, -q.L - 0.06, q.L + 0.06, y, y + 0.14, 0, 0.08, C.tileTeal); if (k && h) rail(A, fp(q, -q.L - 0.36, y + 0.03, 0.36), fp(q, q.L + 0.36, y + 0.03, 0.36), 0.42, 7, 1, 0.3); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) A.box(sx * ww / 2, y + h / 2, sz * ww / 2, 0.2, h, 0.2, C.vermilion);
      if (k) A.box(0, y, 0, ww + 0.8, 0.08, ww + 0.8, C.cedar);
      y += h; hip(A, 0, y - 0.05, 0, ww, ww, 1.0, 0.55, k === tiers - 1 ? 1.25 : 0.85, 0, [C.tileTeal, C.roofSlate, C.tileTeal, C.roofPlum][k % 4]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const q = ww / 2 + 0.92; thread(A, [sx * q, y + 0.42, sz * q], [sx * q, y + 0.12, sz * q], 0.02); octa(A, sx * q, y + 0.02, sz * q, 0.09, 0.13, C.gold); }
      y += k === tiers - 1 ? 1.1 : 0.5;
    }
    A.tube([0, y - 0.1, 0], [0, y + 1.7, 0], 0.08, 0.05, 6, C.gold); for (let i = 0; i < 5; i++) A.rings(0, y + 0.3 + i * 0.26, 0, [[0.0, 0.06], [0.24 - i * 0.03, 0], [0.0, -0.06]], 8, i & 1 ? C.vermilion : C.gold, { flip: false, two: true }); octa(A, 0, y + 1.85, 0, 0.13, 0.24, C.gold);
    return A.out();
  }, variant: (p) => p.tiers || 3,
  lights: (p) => [[0, 1.4, 0, 10, 'paper'], [0, 1.4 + 1.9 * Math.max(0, (p.tiers || 3) - 1), 0, 8, 'paper']], alwaysLit: true, foot: 2.4, blob: 3.6, far: 800,
});

// ================================================================== hut: printed boards, a straw roof pleated deep, a porch
P.register('hut', {
  build(p) {
    const A = Acc(), v = spot(p, 4, 10), w = 4.2, d = 3.2, y0 = 0.5, h = 2.2, F = FACE(w / 2, d / 2), wc = [C.wallCream, C.straw, C.rose, C.wallWhite][v], bd = [C.rose, C.wallCream, mixc(C.straw, C.lampOrange, 0.25), C.mauve][v], acc = [C.vermilion, C.indigoL, C.tileTeal, C.plum][v], beam = [C.cedar, C.walnut, C.timber, C.cedar][v];
    for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, -d / 2]]) A.box(x, 0, z, 0.5, 0.9, 0.5, C.stoneCard, 0, 0.8);
    A.box(0, 0.42, 0, w + 0.3, 0.14, d + 0.3, C.cedar); A.tag(MAT.board); A.box(0, 0.38, d / 2 + 0.55, w + 0.2, 0.1, 0.9, C.straw); A.tag(MAT.card); for (const sx of [-1, 1]) A.box(sx * w * 0.42, 0.12, d / 2 + 0.9, 0.12, 0.5, 0.12, beam); A.box(0, 0.1, d / 2 + 1.25, 1.2, 0.26, 0.4, C.stoneCard, 0, 0.8);
    { const q = F.front, a = 0.9; for (const sx of [-1, 1]) { const u0 = sx < 0 ? -q.L : a, u1 = sx < 0 ? -a : q.L, H = [u0 + 0.28, u1 - 0.28, y0 + 0.85, y0 + 1.6]; wall(A, q, u0, u1, y0, y0 + h, wc, H, 4 * (v & 1)); win(A, q, H, { lid: 1, lit: 0.9, pat: v, trim: 6, wall: wc, flap: acc, flapA: 0.6 }); }
      wall(A, q, -a, a, y0, y0 + h, wc, [-a, a, y0, y0 + 1.94]); win(A, q, [-a, a, y0 + 0.02, y0 + 1.94], { lid: 1, lit: 1.0, pat: 4, trim: 6, wall: wc, cell: 0.36, deep: 0.05 }); for (const sx of [-1, 1]) strip(A, q, sx * a - 0.08, sx * a + 0.08, y0, y0 + 2.0, 0.07, beam); strip(A, q, -a - 0.2, a + 0.2, y0 + 1.94, y0 + 2.1, 0.09, beam); }
    for (const f of ['back', 'left', 'right']) { const q = F[f]; A.tag(MAT.board); fquad(A, q, -q.L, q.L, y0, y0 + h, 0, bd, bd, 0.86, 1); A.tag(MAT.card); if (f !== 'back') { const H = [-0.45, 0.45, y0 + 0.9, y0 + 1.6]; fbox(A, q, H[0] - 0.12, H[1] + 0.12, H[2] - 0.12, H[3] + 0.12, 0, 0.05, beam); win(A, q, H, { lid: 1, lit: 0.8, pat: 1, trim: 6, wall: bd, deep: -0.07 }); } else vine(A, q, -0.8, y0 + h, 1.9, v + 3, C.leafA, C.leafB, C.lampRose); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) A.box(sx * w / 2, y0 + h / 2, sz * d / 2, 0.18, h, 0.18, beam);
    // the straw roof: pleats 12 cm deep, a rolled ridge bound with red
    hip(A, 0, y0 + h - 0.05, 0, w, d, 1.0, 0.18, 1.95, 1.05, mixc(C.straw, C.lampGold, 0.3), { pitch: 0.52, amp: 0.1, thick: 0.2, soffit: C.cedar, ridgeR: 0.22 }); for (const x of [-0.8, 0, 0.8]) A.tube([x - 0.06, y0 + h + 2.0, 0], [x + 0.06, y0 + h + 2.0, 0], 0.27, 0.27, 6, C.thread, { both: true, spin: 0.5 });
    // by the door: a string of dried corn, a pot, a basket
    for (const sx of [-1, 1]) for (let j = 0; j < 5; j++) octa(A, sx * (w / 2 - 0.12), y0 + 1.75 - j * 0.19, d / 2 + 0.16, 0.08, 0.11, j & 1 ? C.lampGold : C.lampOrange); plant(A, -w / 2 + 0.35, 0.43, d / 2 + 0.6, 0.8, v % 3, v); A.rings(w / 2 - 0.5, 0.43, d / 2 + 0.55, [[0.2, 0], [0.3, 0.26]], 8, C.cedar, { two: true }); for (let j = 0; j < 5; j++) octa(A, w / 2 - 0.5 + Math.cos(j * 2.4) * 0.13, 0.7, d / 2 + 0.55 + Math.sin(j * 2.4) * 0.13, 0.1, 0.09, [C.lampRed, C.lampOrange, C.leafB][v % 3]);
    return A.out();
  }, variant: (p) => spot(p, 4, 10), lights: () => [[0, 1.6, 1.0, 8, 'paper']], alwaysLit: true, foot: 2.4, blob: 3.6, far: 420,
});

// ================================================================== boat: a folded paper boat, printed with waves, a lantern at the bow
P.register('boat', {
  build() {
    const A = Acc(), Z = [-2.45, -1.7, -0.8, 0.5, 1.6, 2.45], W = [0.03, 0.46, 0.68, 0.68, 0.48, 0.03], T = [0.82, 0.54, 0.44, 0.44, 0.56, 0.9], B = [0.5, 0.0, -0.1, -0.1, 0.0, 0.56], WB2 = [0.01, 0.24, 0.4, 0.4, 0.26, 0.01];
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const a = [s * WB2[i], B[i], Z[i]], b = [s * WB2[i + 1], B[i + 1], Z[i + 1]], c = [s * W[i + 1], T[i + 1], Z[i + 1]], d = [s * W[i], T[i], Z[i]], c0 = i & 1 ? C.lampRose : mixc(C.lampRose, C.white, 0.25);
      A.tag(MAT.print, 0, 1); if (s > 0) A.quad(b, a, d, c, mixc(c0, C.vermilion, 0.35)); else A.quad(a, b, c, d, mixc(c0, C.vermilion, 0.35)); A.tag(MAT.card); if (s > 0) A.quad(a, b, c, d, C.cream, [0.75, 0.75, 1, 1]); else A.quad(b, a, d, c, C.cream, [0.75, 0.75, 1, 1]);
      A.beam([d[0], d[1] + 0.02, d[2]], [c[0], c[1] + 0.02, c[2]], 0.09, 0.07, C.white); if (s > 0) A.quadUp([-WB2[i], B[i] + 0.03, Z[i]], [WB2[i], B[i] + 0.03, Z[i]], [WB2[i + 1], B[i + 1] + 0.03, Z[i + 1]], [-WB2[i + 1], B[i + 1] + 0.03, Z[i + 1]], C.straw, [0.8, 0.8, 0.8, 0.8]);
    }
    for (const z of [-0.95, 0.55]) A.box(0, 0.36, z, 1.18, 0.06, 0.32, C.cedar); A.tube([-0.3, 0.5, -2.0], [0.28, 0.74, 2.5], 0.035, 0.03, 5, C.cedar);
    { let u = [0, 0.7, 2.2]; for (const q of [[0, 1.35, 2.3], [0, 1.68, 2.5], [0, 1.66, 2.72]]) { A.tube(u, q, 0.03, 0.026, 5, C.timber); u = q; } } lantern(A, 0, 1.18, 2.72, 0.22, 0.4, 0, C.lampOrange, 1, 1.66);
    for (let j = 0; j < 4; j++) octa(A, -0.2 + (j & 1) * 0.36, 0.12, -1.35 - (j >> 1) * 0.28, 0.13, 0.12, j % 3 ? C.lampOrange : C.lampRed);
    return A.out();
  }, lights: () => [[0, 1.18, 2.72, 7, 'paper']], alwaysLit: true, foot: 0, blob: 0, far: 260, flags: () => 1,
});

// ================================================================== arena post: a tall banded pole, a ring of thread, paper streamers
P.register('post', {
  build(p) {
    const A = Acc(), v = spot(p, 3, 12), H = 2.2 + (p.h || 2.4) * 1.6, a = [C.vermilion, C.tileTeal, C.lampGold][v], b = C.lampCream, n = Math.round(H / 0.62), ry = 0.2 + H - 0.55;
    A.rings(0, 0, 0, [[0.42, -0.45], [0.42, 0.12], [0.3, 0.26], [0, 0.26]], 8, (j, i) => (j === 1 ? rim(C.stoneCard, 0.5) : i & 1 ? C.stoneCardD : C.stoneCard));
    for (let i = 0; i < n; i++) { const y = 0.2 + H * i / n, y2 = 0.2 + H * (i + 1) / n, r = (q) => 0.15 - 0.035 * q; A.tube([0, y, 0], [0, y2, 0], r(i / n), r((i + 1) / n), 6, i & 1 ? b : a, { open: true }); }
    A.rings(0, 0.2 + H, 0, [[0.19, -0.02], [0.19, 0.08], [0, 0.1]], 6, C.gold); octa(A, 0, 0.45 + H, 0, 0.13, 0.17, C.gold);
    for (let i = 0; i < 8; i++) { const q = (k) => [Math.cos(k / 8 * TAU) * 0.2, ry, Math.sin(k / 8 * TAU) * 0.2]; A.beam(q(i), q(i + 1), 0.07, 0.07, i & 1 ? C.white : C.thread); }
    for (let i = 0; i < 4; i++) { const g = i * TAU / 4 + 0.4, c = Math.cos(g), s = Math.sin(g), l = 1.0 + (i % 2) * 0.4; if (i & 1) zig(A, [c * 0.23, ry - 0.04, s * 0.23], [c, 0, s], l * 0.72, 0.16); else { A.tag(MAT.cloth, 0, 0, 0, ry); A.quad2([c * 0.23 + s * 0.07, ry - l, s * 0.23 - c * 0.07], [c * 0.23 - s * 0.07, ry - l, s * 0.23 + c * 0.07], [c * 0.23 - s * 0.06, ry - 0.03, s * 0.23 + c * 0.06], [c * 0.23 + s * 0.06, ry - 0.03, s * 0.23 - c * 0.06], a, C.lampCream); A.tag(MAT.card); } }
    return A.out();
  }, variant: (p) => Math.round((p.h || 2.4) * 10) + ':' + spot(p, 3, 12), foot: 0.35, blob: 0.9, far: 300, shadowMax: 1,
});

// ================================================================== baked: bridge, fence, flags, stairs (world space, follow the ground)
function groundY(isl, x, z, dflt) { const o = {}; WB.world.sample(isl, x, z, o); return o.m > 0 ? WB.fold.seat(isl, x, z, o.top) : dflt; }
function along(a, b) { const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1; return { L, fx: dx / L, fz: dz / L, rx: dz / L, rz: -dx / L, yaw: Math.atan2(dx, dz) }; }
// bridge: folded planks, red thread between banded posts, pennants
P.register('bridge', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(0, 0, 0, 0), a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], F = along(a, b), w = p.w || 2, sag = p.piles ? 0 : Math.min(0.6, F.L * 0.025), seed = Math.floor(p.x * 13 + p.z * 7);
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], off = (q, s, y) => [q[0] + F.rx * s, q[1] + (y || 0), q[2] + F.rz * s];
    const n = Math.max(2, Math.round(F.L / 0.5)); for (let i = 0; i < n; i++) { const q = at((i + 0.5) / n), k = h2(i, seed, 3); A.box(q[0], q[1] - 0.05, q[2], w * (0.97 + 0.07 * k), 0.09, F.L / n - 0.05, [C.straw, mixc(C.cedar, C.cream, 0.45), mixc(C.cedar, C.straw, 0.6)][Math.floor(k * 3)], F.yaw + (k - 0.5) * 0.02); }
    for (const s of [-0.36, 0.36]) for (let i = 0; i < 6; i++) A.beam(off(at(i / 6), s * w, -0.2), off(at((i + 1) / 6), s * w, -0.2), 0.12, 0.2, C.timber);
    const np = Math.max(2, Math.round(F.L / 2.4) + 1); let prev = null;
    for (let i = 0; i < np; i++) { const q = at(i / (np - 1)), now = [];
      for (let k = 0; k < 2; k++) { const s = (k ? 1 : -1) * (w / 2 + 0.08), x = q[0] + F.rx * s, z = q[2] + F.rz * s, top = q[1] + 1.0, gy = groundY(ctx.island, x, z, q[1]), y0 = p.piles ? Math.min(q[1] - 2.6, gy - 0.4) : q[1] - 0.24;
        A.tube([x, y0, z], [x, q[1] + 0.1, z], 0.085, 0.085, 6, C.cedar, { open: true }); A.tube([x, q[1] + 0.1, z], [x, top, z], 0.08, 0.07, 6, C.vermilion, { col2: C.lampRed }); octa(A, x, top + 0.12, z, 0.1, 0.12, C.gold); now.push([x, top - 0.06, z]);
        if (prev) { const u = prev[k], v = now[k]; line(A, u, v, 0.14, 3, 0.05); line(A, [u[0], u[1] - 0.42, u[2]], [v[0], v[1] - 0.42, v[2]], 0.12, 3, 0.04); if ((i + k) & 1) for (const t of [0.3, 0.7]) pennant(A, [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t - 0.13, u[2] + (v[2] - u[2]) * t], [F.fx, 0, F.fz], 0.3, 0.38, (i + k) % 3, FLAGS[(i + k * 2 + (t > 0.5 ? 1 : 0)) % 5], C.white); } }
      prev = now; }
    return A.out();
  },
});
// fence: cut pickets on two strips, tied with red thread
P.register('fence', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(0, 0, 0, 0), a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], F = along(a, b), seed = Math.floor(p.x * 31 + p.z * 17), yAt = (t) => groundY(ctx.island, a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, a[1] + (b[1] - a[1]) * t), q = (t, y, o) => [a[0] + (b[0] - a[0]) * t + F.rx * (o || 0), yAt(t) + y, a[2] + (b[2] - a[2]) * t + F.rz * (o || 0)];
    A.tube([a[0], yAt(0) - 0.35, a[2]], [a[0], yAt(0) + 1.22, a[2]], 0.08, 0.07, 6, C.cedar); octa(A, a[0], yAt(0) + 1.32, a[2], 0.1, 0.12, C.lampRed);
    for (const y of [0.36, 0.84]) for (let i = 0; i < 3; i++) A.beam(q(i / 3, y), q((i + 1) / 3, y), 0.05, 0.1, C.cedar);
    const n = Math.max(3, Math.round(F.L / 0.36)); for (let i = 1; i < n; i++) { const t = i / n, h = 0.98 + 0.14 * (i % 2) + 0.05 * h2(i, seed, 4), c = [C.cream, C.leafB, C.cream, C.straw][i % 4], hw = 0.085 / F.L, o = i & 1 ? 0.045 : -0.045, l = q(t - hw, -0.15, o), r = q(t + hw, -0.15, o), y1 = yAt(t) + h, l1 = [l[0], y1 - 0.1, l[2]], r1 = [r[0], y1 - 0.1, r[2]], m = [(l[0] + r[0]) / 2, y1 + 0.02, (l[2] + r[2]) / 2]; A.quad2(l, r, r1, l1, c, mulc(c, 0.93), [0.8, 0.8, 1, 1]); A.tri2(l1, r1, m, rim(c, 0.5), rim(c, 0.4)); }
    return A.out();
  },
});
// flags: a red line between two poles, big cut pennants in the place's papers
const PLACE = { home: [C.lampRose, C.leafB, C.lampCream, C.vermilion], terraces: [C.vermilion, C.lampGold, C.azure, C.white], vista: [C.lampGold, C.jade, C.white, C.lampRose] };
P.register('flags', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(0, 0, 0, 0), a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], F = along(a, b), pal = PLACE[ctx.island.region] || FLAGS;
    for (const q of [a, b]) { const gy = groundY(ctx.island, q[0], q[2], q[1] - (p.yOff || 3)), n = Math.max(3, Math.round((q[1] + 0.6 - gy) / 0.8)); A.box(q[0], gy + 0.08, q[2], 0.5, 0.4, 0.5, C.stoneCard, 0.4, 0.8); for (let i = 0; i < n; i++) A.tube([q[0], gy + (q[1] + 0.6 - gy) * i / n, q[2]], [q[0], gy + (q[1] + 0.6 - gy) * (i + 1) / n, q[2]], 0.085, 0.08, 6, i & 1 ? C.lampCream : pal[0], { open: i < n - 1 }); octa(A, q[0], q[1] + 0.74, q[2], 0.13, 0.17, C.gold); ctx.blob(q[0], gy, q[2], 0.6, 0.45, 0.6); }
    const at = line(A, a, b, 0.04 * F.L + 0.15, Math.max(6, Math.ceil(F.L / 1.2)), 0.045), n = Math.max(3, Math.floor(F.L / 0.62));
    for (let i = 1; i < n; i++) { const w = 0.42 + 0.1 * (i % 3), q = at(i / n); pennant(A, [q[0], q[1] - 0.02, q[2]], [F.fx, 0, F.fz], w, w * 1.28, i % 3, pal[i % pal.length], pal[(i + 2) % pal.length]); }
    return A.out();
  },
});
// stairs: every tread one folded sheet over the stairs feature, printed risers, two pale kerbs
P.register('stairs', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(0, 0, 0, 0), a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], F = along(a, b), w = p.w || 4, n = p.steps || 8, run = F.L / n, g = (t, s) => groundY(ctx.island, a[0] + (b[0] - a[0]) * t + F.rx * s, a[2] + (b[2] - a[2]) * t + F.rz * s, a[1] + (b[1] - a[1]) * t), inks = [C.lampRose, C.tileTeal, C.lampGold];
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = g(t, 0) + 0.06; A.tag(MAT.print, 0, 6 + i % 3); A.box(x, y - 0.24, z, w, 0.4, run * 1.01, mixc(inks[i % 3], C.cream, 0.55), F.yaw); A.tag(MAT.card); A.box(x, y - 0.03, z, w + 0.06, 0.07, run * 1.08, i & 1 ? C.paving : mixc(C.paving, C.white, 0.5), F.yaw); }
    for (const s of [-1, 1]) for (let i = 0; i < n; i += 2) { const t0 = i / n, t1 = Math.min(1, (i + 2) / n), o = s * (w / 2 + 0.22), q = (t) => [a[0] + (b[0] - a[0]) * t + F.rx * o, g(t, o) + 0.12, a[2] + (b[2] - a[2]) * t + F.rz * o]; A.beam(q(t0), q(t1), 0.36, 0.5, (i >> 1) & 1 ? C.stoneCard : mixc(C.stoneCard, C.white, 0.4)); }
    return A.out();
  },
});
void ball; void pane; void RIM;
})(typeof globalThis !== 'undefined' ? globalThis : this);
