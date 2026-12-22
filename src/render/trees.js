/* Plant kinds of the world (owner: flora): every species is ONE paper craft (docs/api/paper.md §who), its colours from
   WB.colour.LEAF. Built with WB.paperkit through WB.flora.K's builder (docs/api/flora.md §kit); each builder takes the level of
   detail and folds less for 1 and 2: same skeleton, same papers, same silhouette.
   cherry folded balls, blossoms pinned on · maple folded balls or tiers of cut leaves · ginkgo pleated fans · cedar pleated umbrellas ·
   pine pleated pads · willow arching strips · birch white card, garlands of punched discs · bamboo rolled tubes, big creased leaves ·
   wisteria chains of folded petals · shrubs half balls and fans · ferns spine and pinnae · flowers pinwheels, tulips, cut-outs ·
   rocks crumpled card in the place's paper · logs rolled card with a printed spiral. */
(function (root) {
'use strict';
const WB = root.WB, F = WB.flora, PK = WB.paperkit, MA = WB.math, C = WB.colour, TAU = Math.PI * 2;
const LEAF = C.LEAF, lin = C.lin, clamp = MA.clamp;
const D = [1, 0, 0], M = [0, 1, 0], L = [0, 0, 1];   // weights of an individual's three papers
const wm = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DM = wm(D, M, 0.5), ML = wm(M, L, 0.5);

// ------------------------------------------------------------------ papers
/** Sets of three papers of a species: its written one, and one round each colour of `more` (dL dark step, dl light step, hues turned by hd / hl). */
const sets = (e, dL, dl, hd, hl) => [[e.d, e.m, e.l]].concat((e.more || []).map((m) => [[m[0] - dL, m[1] * 1.04, m[2] + hd], m, [Math.min(0.97, m[0] + dl), m[1] * 0.78, m[2] + hl]]));
const T = {
  sakura: sets(LEAF.sakura, 0.03, 0.06, -24, 6), maple: sets(LEAF.maple, 0.105, 0.115, -7, 15), ginkgo: sets(LEAF.ginkgo, 0.10, 0.06, -10, 8), birch: sets(LEAF.birch, 0.12, 0.07, 10, -8),
  willow: sets(LEAF.willow, 0.12, 0.09, 10, -10), cedar: sets(LEAF.cedar, 0.085, 0.085, 7, -9), pine: sets(LEAF.pine, 0.10, 0.10, 8, -12), wisteria: sets(LEAF.wisteria, 0.11, 0.12, -4, 8), shrub: sets(LEAF.shrub, 0.12, 0.10, 9, -11),
};
const BARK = lin(LEAF.bark.m), BARK_L = lin(LEAF.bark.l), WHITE = lin([0.955, 0.012, 95]), INK = lin([0.36, 0.03, 60]);
const GREEN = { d: lin(LEAF.shrub.d), m: lin(LEAF.shrub.m), l: lin(LEAF.shrub.l) }, BAM = { d: lin(LEAF.bamboo.d), m: lin(LEAF.bamboo.m), l: lin(LEAF.bamboo.l) };

// ------------------------------------------------------------------ building helpers
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const swayV = (y, H) => 0.95 * Math.pow(clamp(y / H, 0, 1.15), 1.6);
/** Point at t 0..1 on a polyline. */
const along = (P, t) => { const u = clamp(t, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(u)); return lerp(P[i], P[i + 1], u - i); };
/** A line from a to b that bows sideways and up by k (share of its length), n pieces. */
function bow(a, b, k, n, side = 0) {
  const o = [], d = add(b, a, -1), l = Math.hypot(d[0], d[1], d[2]), q = Math.hypot(d[0], d[2]) || 1, sx = -d[2] / q, sz = d[0] / q;
  for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * t) * l; o.push([a[0] + d[0] * t + sx * w * side, a[1] + d[1] * t + w * k, a[2] + d[2] * t + sz * w * side]); }
  return o;
}
/** Card stem or limb: a folded prism in its own colour (mat 0) or in weights (o.mat 1); fewer sides and pieces with the lod. */
function stem(B, pts, r0, r1, col, H, o = {}) {
  const l = B.lod, sides = (o.sides || [6, 4, 3])[l]; let P = pts;
  if (l === 1 && pts.length > 3) P = pts.filter((q, i) => i === 0 || i === pts.length - 1 || !(i & 1)); else if (l === 2) P = pts.length > 3 && !o.line ? [pts[0], pts[pts.length >> 1], pts[pts.length - 1]] : [pts[0], pts[pts.length - 1]];
  B.mat = o.mat || 0; B.lift = 0; B.thin = 0; B.clump = null; B.phase = 0; B.glow = 0; B.sway = (p) => swayV(p[1], H);
  PK.prism(B.out, P, r0, r1, sides, col, { twist: o.twist || 0 });
}
/** The next facets are one piece of paper: middle or hinge c, radius rad, on a plant H high; m its papers (1 the individual's), thin 0..0.5. */
function piece(B, c, rad, H, phase, thin = 0.3, m = 1, round = 0) { B.round = round; B.lift = 0; B.mat = m; B.thin = thin; B.glow = -(B.own || 0); B.clump = [c[0], c[1], c[2], rad]; B.sway = swayV(c[1], H); B.phase = phase; }
/** No piece: facets that sway with their height (weight w0 at the foot … w1 at height H). */
function loose(B, H, w1, phase, thin = 0.3, m = 1) { B.round = 0; B.lift = 0; B.mat = m; B.thin = thin; B.glow = 0; B.clump = null; B.phase = phase; B.sway = (p) => w1 * Math.pow(clamp(p[1] / H, 0, 1.3), 1.5); }

// ------------------------------------------------------------------ families: eight individuals of a tree, by age and site
const CLASSES = ['sapling', 'pole', 'stand', 'stand', 'open', 'open', 'ridge', 'giant'];
const LIFE = { sapling: [0.5, 0.62, 0.14, 0.45], pole: [0.84, 0.66, 0.28, 0.72], stand: [1.08, 0.88, 0.32, 1], open: [0.88, 1.2, 0.18, 1.1], ridge: [0.74, 1.05, 0.2, 0.85], giant: [1.36, 1.42, 0.22, 1.5] };   // height, width, bare share, number of pieces
function life(v, r) { const c = CLASSES[v], q = LIFE[c], j = () => 0.92 + 0.16 * r(); return { cls: c, h: q[0] * j(), w: q[1] * j(), base: q[2] * j(), n: q[3], lean: c === 'ridge' ? 0.3 + 0.12 * r() : 0.03 + 0.09 * r(), la: c === 'ridge' ? (r() - 0.5) * 0.5 : r() * TAU }; }
const TREE = { cat: 'tree', shadow: true, variants: 8, classes: CLASSES };
const reg = (kind, spec) => F.register(kind, spec);

/** Limbs from a fork to the pieces it carries: ends [point, radius] — first those that hang farthest out, so nothing floats (far trees keep only their trunk). */
function limbs(B, fork, ends, r0, col, H, k) {
  const L = ends.map((e) => [e[0], Math.hypot(e[0][0] - fork[0], e[0][2] - fork[2]) - e[1]]).sort((a, b) => b[1] - a[1]), n = Math.min(L.length, [k, k, 0][B.lod]);
  for (let i = 0; i < n; i++) if (i < 3 || L[i][1] > 0) stem(B, B.lod ? [fork, L[i][0]] : bow(fork, L[i][0], 0.08, 3, (i & 1 ? 1 : -1) * 0.07), r0 * 0.62, r0 * 0.22, col, H, { sides: [5, 3, 3] });
}
/** Folded balls on a short forked trunk: cherry (round clouds) and one build of maple (sharper, in storeys). o: {H, R, n, r0 trunk, rad, flat, spike, mix(i) three papers, foot (height of the lowest ball / H)} */
function ballTree(B, v, G, o) {
  const r = B.rnd('form'), l = B.lod, H = o.H * G.h, R = o.R * G.w, n = Math.max(3, Math.round(o.n * G.n)), lx = Math.cos(G.la) * G.lean, lz = Math.sin(G.la) * G.lean, a0 = r() * TAU;
  const fy = H * (0.26 + 0.4 * G.base), fork = [lx * fy * 1.2, fy, lz * fy * 1.2], balls = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0, a = a0 + i * 2.39996 + (r() - 0.5) * 0.4, q = R * Math.sqrt(t) * (0.86 + 0.24 * r()) * 0.78, y = H * (0.88 - (0.88 - o.foot) * Math.pow(t, 1.25)) + (r() - 0.5) * H * 0.08;
    const rad = o.rad * Math.sqrt(G.h * G.w) * (1.22 - 0.42 * t) * [1.12, 0.86, 0.66][(i * 2 + v) % 3] * (0.92 + 0.16 * r());
    balls.push({ c: [Math.cos(a) * q + lx * y * 1.3, y, Math.sin(a) * q + lz * y * 1.3], r: [rad * 1.06, rad * o.flat, rad * 1.06], a, i, spin: r() * TAU });
  }
  stem(B, [[0, -0.1, 0], [fork[0] * 0.2 + (r() - 0.5) * 0.12, fy * 0.5, fork[2] * 0.2 + (r() - 0.5) * 0.12], fork], o.r0 * (0.5 + 0.5 * G.h * G.w), o.r0 * 0.62, o.bark, H);
  limbs(B, fork, balls.map((b) => [add(b.c, [0, -b.r[1] * 0.5, 0]), b.r[0]]), o.r0, o.bark, H, 7);
  const list = l === 2 ? balls.slice().sort((p, q) => q.r[0] - p.r[0]).slice(0, 6) : balls;
  for (const b of list) {
    piece(B, b.c, b.r[0], H, (b.i * 0.37) % 1, o.thin || 0.3, 1, o.round || 0.25);
    const q = o.mix(b.i);
    const sheet = !o.under ? B.out : (a, e, c, ...w) => {   // [near] the sheets that look down are cut from the deep paper, those that look up never: a rose-lilac shade, not a grey one
      const h = ((a[1] + e[1] + c[1]) / 3 - b.c[1]) / b.r[1], k = h < -0.08 ? 0.85 : h < 0.25 ? 0.3 : 0, g = h > 0.3 ? 1 : 0;
      B.out(a, e, c, ...w.map((x) => { const y = [x[0] * (1 - k) + k, x[1] * (1 - k), x[2] * (1 - k), x[3]]; return g ? [y[0] * 0.15, y[1] + y[0] * 0.85, y[2], y[3]] : y; }));
    };
    if (l === 0) PK.ball(sheet, b.c, b.r, [q[0], q[1], q[2]], { spin: b.spin, spike: o.spike, tip: 0.06, ao: 0.76 });
    else if (l === 1) PK.ico(sheet, b.c, [b.r[0] * 1.06, b.r[1] * 1.06, b.r[2] * 1.06], q, { spin: b.spin });
    else PK.gem(sheet, b.c, [b.r[0] * 1.2, b.r[1] * 1.16, b.r[2] * 1.2], 5, q, { spin: b.spin });
  }
  return { balls, H, R, fork };
}

// ------------------------------------------------------------------ cherry
reg('sakura', Object.assign({}, TREE, {
  tones: T.sakura, company: [{ kind: 'fallen.petal', n: 5, r0: 0.5, r1: 4.2, same: true }], nearMul: 1.5, canopy: 3.6, pick: 'drift', driftM: 30, driftMix: 0.9, wind: { amp: 0.16, freq: 0.3, rock: 0.05, trail: 0.2 },
  build(B, v) {
    const G = life(v, B.rnd('life')), z = B.rnd('cut'), l = B.lod, weep = v === 5;
    B.own = 0.42; const S = ballTree(B, v, G, { H: 6.0, R: 4.3, n: weep ? 6 : 9, r0: 0.24, rad: 1.42, flat: 0.86, spike: 1.2, foot: weep ? 0.62 : 0.44, thin: 0.5, round: 0.6, under: true, bark: BARK_L, mix: (i) => [[D, M, L], [M, L, M], [DM, M, ML]][i % 3] });
    if (weep) {   // the weeping one: folded strips of blossom hang from the balls
      const n = [22, 12, 7][l];
      for (let i = 0; i < n; i++) { const b = S.balls[i % S.balls.length], a = z() * TAU, p = [b.c[0] + Math.cos(a) * b.r[0] * 0.8, b.c[1] - b.r[1] * 0.25, b.c[2] + Math.sin(a) * b.r[2] * 0.8], len = Math.min(p[1] - 0.5, 1.5 + 1.7 * z());
        piece(B, p, len * 0.6, S.H, z(), 0.45); PK.strip(B.out, p, len, [0.34, 0.5, 0.8][l], [6, 3, 1][l], [Math.cos(a), 0, Math.sin(a)], 0.05, i % 3 ? M : D, L, [Math.cos(a) * 0.3, Math.sin(a) * 0.3]); }
    }
    if (l) return;
    for (let i = 0; i < Math.min(16, 6 + S.balls.length); i++) {   // single blossoms pinned on, each its own cut flower
      const b = S.balls[(i * 5 + 1) % S.balls.length], a = z() * TAU, e = 0.05 + 1.05 * z(), d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], p = [b.c[0] + d[0] * b.r[0] * 1.1, b.c[1] + d[1] * b.r[1] * 1.1, b.c[2] + d[2] * b.r[2] * 1.1];
      piece(B, b.c, b.r[0], S.H, (b.i * 0.37) % 1, 0.45); PK.flower(B.out, p, d, 0.30 + 0.16 * z(), 5, 0.22, [0.1, 0, 1.02], D, z() * TAU);
    }
    fallers(B, z, S.balls.map((b) => b.c), 5, 0.11, (o, p, s) => PK.leaf(o, add(p, [0, 0, -s]), [0, 0, 2 * s], [0, 1, 0], s * 1.5, 0.35, M, { belly: 0.6, tip: 0 }), S.H);
  },
}));

// ------------------------------------------------------------------ maple: folded balls (the young, the slim, one in the stand) or tilted tiers of big cut leaves
const MAPLE = PK.shape.maple(), MAPLE5 = PK.shape.maple5();
reg('maple', Object.assign({}, TREE, {
  tones: T.maple, company: [{ kind: 'fallen.maple', n: 6, r0: 0.4, r1: 4.2, same: true }], nearMul: 1.25, canopy: 3.2, pick: 'drift', driftM: 34, driftMix: 0.8, wind: { amp: 0.16, freq: 0.32, rock: 0.07, trail: 0.2 },
  build(B, v) {
    const G = life(v, B.rnd('life')), l = B.lod;
    if (v < 3) { ballTree(B, v, G, { H: 7.0, R: 3.3, n: 8, r0: 0.2, rad: 1.3, flat: 0.8, spike: 1.36, foot: 0.36, bark: BARK, mix: (i) => [[D, M, L], [M, D, M], [M, L, DM]][i % 3] }); return; }
    const r = B.rnd('form'), z = B.rnd('cut'), H = 7.2 * G.h, R = 3.5 * G.w, n = [0, 0, 0, 5, 4, 5, 4, 6][v], lx = Math.cos(G.la) * G.lean, lz = Math.sin(G.la) * G.lean, a0 = r() * TAU, pts = [];
    for (let i = 0; i <= 5; i++) { const t = i / 5, k = Math.sin(t * 5 + a0) * 0.16 * H * 0.2; pts.push([lx * H * t * t * 1.4 + Math.cos(a0) * k * t, H * 0.9 * t - 0.1 * (i === 0), lz * H * t * t * 1.4 + Math.sin(a0) * k * t]); }
    stem(B, pts, 0.2 * Math.sqrt(G.h * G.w), 0.05, BARK, H);
    const tiers = []; for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0, a = a0 + i * 2.5, k = R * (0.44 - 0.36 * t), s = along(pts, 0.46 + 0.52 * t); tiers.push({ c: [s[0] + Math.cos(a) * k, s[1] + 0.35, s[2] + Math.sin(a) * k], s, R: R * (0.8 - 0.36 * t) * (0.9 + 0.2 * r()), a, i }); }
    for (const q of tiers) {
      if (l < 2 && q.i < n - 1) stem(B, bow(add(q.s, [0, -0.5, 0]), q.c, 0.05, 2), 0.07, 0.03, BARK, H, { sides: [4, 3, 3] });
      const k = [8, 5, 2][l], tilt = [Math.cos(q.a) * 0.14, Math.sin(q.a) * 0.14];
      for (let j = 0; j < k; j++) {
        const b = q.a + j / k * TAU + (z() - 0.5) * 0.35, cb = Math.cos(b), sb = Math.sin(b), dy = -0.2 - 0.16 * z() - (tilt[0] * cb + tilt[1] * sb), sz = q.R * (l === 2 ? 1.75 : l ? 1.14 : 1.04) * (0.9 + 0.2 * z()), p = [q.c[0] + cb * q.R * (l === 2 ? 0.24 : 0.46), q.c[1] + dy * q.R * 0.42 + (j & 1 ? 0.09 : -0.03) * (l === 2 ? 2 : 1), q.c[2] + sb * q.R * (l === 2 ? 0.24 : 0.46)];
        piece(B, q.c, q.R, H, ((q.i * 3 + j) * 0.29) % 1, 0.45);
        PK.cut(B.out, l ? MAPLE5 : MAPLE, PK.place(p, [cb, dy, sb], [cb * 0.25, 1, sb * 0.25], sz), [[M, L, DM], [L, M, M], [D, M, ML]][q.i % 3][j % 3], { fold: -0.16, cup: -0.12, edge: 0.04, ao: 0.84 });
      }
      if (l < 2) { const b = q.a + 1.1; piece(B, q.c, q.R, H, (q.i * 0.41) % 1, 0.45); PK.cut(B.out, l ? MAPLE5 : MAPLE, PK.place([q.c[0], q.c[1] + 0.16, q.c[2]], [Math.cos(b), 0.08, Math.sin(b)], [0, 1, 0], q.R * 1.05), [L, M, ML][q.i % 3], { fold: -0.12, cup: -0.1, edge: 0.04, ao: 0.9 }); }
    }
    if (l === 0) fallers(B, z, tiers.map((q) => q.c), 5, 0.14, (o, p, s) => PK.cut(o, MAPLE5, PK.place(p, [0, 0, 1], [0, 1, 0], s), M, { fold: 0.2, edge: 0, ao: 1 }), H);
  },
}));
/** Single cut pieces that let go in the crown and see-saw down (paper 3 of the plant shader): from the places C, n of them, about s m. */
function fallers(B, z, places, n, s, draw, H) {
  for (let i = 0; i < n; i++) { const c = places[i % places.length], p = [c[0] + (z() - 0.5) * 2, c[1] - 0.3, c[2] + (z() - 0.5) * 2]; B.mat = 3; B.thin = 0.45; B.glow = 0; B.phase = z(); B.sway = 1; B.clump = [p[0], p[1], p[2], s]; draw(B.out, p, s * (0.8 + 0.5 * z())); }
  B.clump = null; B.mat = 1;
}

// ------------------------------------------------------------------ ginkgo: pleated fans in whorls up a straight stem
reg('ginkgo', Object.assign({}, TREE, {
  tones: T.ginkgo, company: [{ kind: 'fallen.ginkgo', n: 6, r0: 0.4, r1: 3.6, same: true }], nearMul: 1.5, canopy: 2.8, wind: { amp: 0.2, freq: 0.3, rock: 0.07, trail: 0.2 },
  build(B, v) {
    const G = life(v, B.rnd('life')), r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, H = 12.5 * G.h, R = 3.0 * Math.pow(G.w, 0.8), y0 = H * (0.14 + 0.4 * G.base), lx = Math.cos(G.la) * G.lean * 0.6, lz = Math.sin(G.la) * G.lean * 0.6, pts = []; B.own = 0.42;
    for (let i = 0; i <= 4; i++) { const t = i / 4; pts.push([lx * H * t * t, H * 0.95 * t - (i ? 0 : 0.1), lz * H * t * t]); }
    stem(B, pts, 0.26 * Math.sqrt(G.h * G.w), 0.05, BARK_L, H);
    const nW = Math.max(3, Math.round([6.5, 5, 3][l] * (0.55 + 0.45 * G.n))), a0 = r() * TAU;
    for (let i = 0; i < nW; i++) {
      const t = (i + 0.35) / nW, y = y0 + (H - y0) * t * 0.93, prof = Math.pow(Math.sin(Math.PI * (0.2 + 0.72 * t)), 0.75), s = along(pts, y / (H * 0.95)), k = [i === nW - 1 ? 3 : 5, i === nW - 1 ? 3 : 4, 3][l];
      for (let j = 0; j < k; j++) {
        const a = a0 + i * 1.1 + j / k * TAU + (z() - 0.5) * 0.4, e = 0.1 + 0.95 * t * t + 0.2 * z(), ce = Math.cos(e), se = Math.sin(e), d = [Math.cos(a) * ce, se, Math.sin(a) * ce], f = [-Math.cos(a) * se, ce, -Math.sin(a) * se], q = R * prof * (0.86 + 0.26 * z()) * (l === 2 ? 1.12 : 1), p = add(s, d, 0.12);
        piece(B, p, q * 0.8, H, ((i * 3 + j) * 0.31) % 1, 0.45);
        PK.fan(B.out, p, d, f, q, [2.3, 2.4, 2.5][l], [5, 3, 1][l], [[L, M], [M, DM], [ML, M]][(i + j) % 3], { pleat: 0.06, notch: 0.94, bowl: 0.1 });
      }
    }
    if (l === 0) fallers(B, z, [[0, H * 0.7, 0], [1, H * 0.5, 0.6]], 5, 0.14, (o, p, s) => PK.fan(o, p, [0, 0, 1], [0, 1, 0], s, 2, 2, [M, L], {}), H);
  },
}));

// ------------------------------------------------------------------ birch: white card stems with printed dashes, garlands of punched discs
const birchBuild = (B, v) => { B.own = 0.3;
  const G = life(v, B.rnd('life')), r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, H = 10.5 * G.h, nS = [1, 1, 2, 1, 3, 2, 2, 3][v], R = 1.9 * G.w;
  for (let k = 0; k < nS; k++) {
    const a = G.la + k / nS * TAU + r() * 0.5, ln = nS > 1 ? 0.1 + 0.1 * r() + G.lean * 0.4 : G.lean * 1.2, h = H * (k ? 0.72 + 0.2 * r() : 1), cx = Math.cos(a), cz = Math.sin(a), pts = [], r0 = (0.1 + 0.05 * G.h) * (k ? 0.85 : 1);
    for (let i = 0; i <= 5; i++) { const t = i / 5, q = ln * h * Math.pow(t, 1.4) + (nS > 1 ? 0.14 : 0); pts.push([cx * q + Math.sin(t * 6 + a) * 0.08 * h * 0.1, h * t - (i ? 0 : 0.1), cz * q]); }
    stem(B, pts, r0, 0.03, WHITE, H);
    if (l < 2) { const n = l ? 5 : 11; loose(B, H, 0, 0, 0, 0); B.sway = (p) => swayV(p[1], H);   // printed dashes, a little in front of the card
      for (let i = 0; i < n; i++) { const t = 0.05 + 0.8 * (i + 0.5 * z()) / n, c = along(pts, t), q = z() * TAU, rr = (r0 + (0.03 - r0) * t) * 1.06, w = rr * (0.5 + 0.35 * z()), hh = 0.022 + 0.026 * z(), n0 = [Math.cos(q), 0, Math.sin(q)], s = [-n0[2] * w, 0, n0[0] * w], P = (u, y) => [c[0] + n0[0] * rr + s[0] * u, c[1] + y, c[2] + n0[2] * rr + s[2] * u]; B.out(P(-1, -hh), P(1, -hh), P(1, hh), INK, INK, INK); B.out(P(-1, -hh), P(1, hh), P(-1, hh), INK, INK, INK); } }
    const nT = Math.round([13, 11, 7][l] * (0.55 + 0.45 * G.n) * (k ? 0.62 : 1)), a0 = r() * TAU;
    for (let i = 0; i < nT; i++) {
      const t = 0.34 + 0.64 * (i + 0.4) / nT, c = along(pts, t), a = a0 + i * 2.4 + (z() - 0.5) * 0.5, q = R * (1.12 - 0.78 * t) * (0.8 + 0.4 * z()), drop = 0.9 + 1.3 * z() * (1.2 - t), nD = [5, 4, 2][l], ca = Math.cos(a), sa = Math.sin(a);
      const at = (u) => [c[0] + ca * q * Math.pow(u, 0.75), c[1] + 0.35 * Math.sin(u * 2.4) - drop * u * u * u, c[2] + sa * q * Math.pow(u, 0.75)];
      piece(B, c, q, H, z(), 0.4);
      if (!l) { let p0 = at(0); for (let j = 1; j <= 3; j++) { const p1 = at(j / 3), w = 0.016; B.mat = 0; B.out([p0[0] - sa * w, p0[1], p0[2] + ca * w], [p0[0] + sa * w, p0[1], p0[2] - ca * w], p1, WHITE, WHITE, WHITE); p0 = p1; } B.mat = 1; }
      for (let j = 0; j < nD; j++) { const u = 0.3 + 0.72 * (j + 0.5) / nD, p = at(u), s = ([0.40, 0.50, 0.92][l]) * (1.15 - 0.45 * u) * (0.85 + 0.35 * z()), b = a + (z() - 0.5) * 2.2, e = (z() - 0.35) * 1.1; PK.disc(B.out, [p[0], p[1] - s * 0.7, p[2]], [Math.cos(b) * Math.cos(e), Math.sin(e), Math.sin(b) * Math.cos(e)], s, [8, 6, 5][l], [M, L, M, D, ML][(i + j * 2) % 5], z() * TAU); }
    }
  }
  if (l === 0) fallers(B, z, [[0.4, H * 0.7, 0], [-0.5, H * 0.55, 0.5]], 4, 0.09, (o, p, s) => PK.disc(o, p, [0, 1, 0], s, 6, L, 0), H);
};
reg('birch', Object.assign({}, TREE, { tones: T.birch, company: [{ kind: 'fallen.birch', n: 4, r0: 0.4, r1: 3, same: true }], nearMul: 1.1, canopy: 2, wind: { amp: 0.24, freq: 0.4, rock: 0.09, trail: 0.25 }, build: birchBuild }));

// ------------------------------------------------------------------ willow: a dome of round-ended strips that arch over and hang to the hem
reg('willow', Object.assign({}, TREE, {
  tones: T.willow, canopy: 3.4, wind: { amp: 0.34, freq: 0.34, rock: 0.12, trail: 0.4 },
  build(B, v) {
    const G = life(v, B.rnd('life')), r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, H = 7.4 * Math.pow(G.h, 0.8), R = 3.5 * G.w, lx = Math.cos(G.la) * G.lean, lz = Math.sin(G.la) * G.lean, top = [lx * H * 1.3, H * 0.86, lz * H * 1.3];
    stem(B, [[0, -0.1, 0], [lx * H * 0.2 + 0.1, H * 0.25, lz * H * 0.2], [lx * H * 0.7, H * 0.55, lz * H * 0.7], top], 0.3 * Math.sqrt(G.h * G.w), 0.12, BARK_L, H);
    const n = [40, 24, 12][l], a0 = r() * TAU, sg = [7, 4, 2][l], dome = [top[0], top[1] + H * 0.17, top[2]];
    piece(B, top, R * 0.5, H, 0.3, 0.3);   // the low dome: two pleated caps, one over the other
    PK.tier(B.out, dome, R * 0.74, H * 0.13, [11, 7, 5][l], [ML, M], { r0: 0.05, dip: 0.05, edge: 0, spin: a0 });
    if (l < 2) PK.tier(B.out, [dome[0], dome[1] + 0.06, dome[2]], R * 0.44, H * 0.055, [8, 5, 3][l], [L, ML], { r0: 0.03, dip: 0.05, edge: 0, spin: a0 + 0.4 });
    for (let i = 0; i < n; i++) {
      const up = i % 4 === 3, a = a0 + i * 2.39996, ca = Math.cos(a), sa = Math.sin(a), q = R * (up ? 0.6 : 0.98) * (0.84 + 0.3 * z()), hem = up ? H * (0.36 + 0.16 * z()) : 0.35 + H * 0.3 * z() * z(), w0 = [0.21, 0.31, 0.62][l] * (0.8 + 0.4 * z()) * Math.sqrt(G.w), y0 = dome[1] - H * (up ? 0.03 : 0.07), curl = (z() < 0.5 ? -1 : 1) * (0.14 + 0.2 * z()), tw = z() * 6;
      const at = (u) => { const g = Math.min(1, u * 1.7), k = 0.25 + 0.75 * (1 - (1 - g) * (1 - g)), t = Math.max(0, (u - 0.2) / 0.8), c = Math.max(0, u - 0.72) / 0.28, x = q * k + curl * c * c * 1.6 + 0.07 * Math.sin(t * 7 + tw) * t, y = y0 - H * 0.05 * g - (y0 - hem) * Math.pow(t, 1.25) + 0.12 * c * c * c, sd = 0.09 * Math.sin(t * 5 + tw) * t; return [top[0] + ca * x - sa * sd, y, top[2] + sa * x + ca * sd]; };
      const col = up ? (i % 8 === 3 ? L : ML) : [M, DM, M, ML, M, ML][i % 6], wd = (u) => w0 * (0.55 + 0.45 * Math.min(1, u * 3)) * (1 - 0.3 * u);
      B.mat = 1; B.thin = 0.45; B.clump = null; B.glow = 0; B.phase = z();
      let pa = null, pb = null;
      for (let j = 0; j <= sg; j++) {
        const u = j / sg, p = at(u), w = wd(u), A = [p[0] - sa * w, p[1], p[2] + ca * w], E = [p[0] + sa * w, p[1], p[2] - ca * w];
        if (j) stripQuad(B, pa, pb, E, A, 0.35 + 0.75 * ((j - 1) / sg) ** 1.5, 0.35 + 0.75 * (j / sg) ** 1.5, col, 1);
        pa = A; pb = E;
      }
      const e0 = at(1), w = wd(1); B.sway = 1.1; B.out(pa, pb, [e0[0] + ca * curl * 0.3, e0[1] - w * 0.7, e0[2] + sa * curl * 0.3], col, col, col);
    }
  },
}));
/** A piece of a hanging strip: corners a b (upper, weight w0) and c d (lower, weight w1), so neighbours share their edge while it sways. */
function stripQuad(B, a, b, c, d, w0, w1, col, ao) { const q = [col[0], col[1], col[2], ao], e = [col[0], col[1], col[2], 1]; B.sway = (p) => (p === a || p === b ? w0 : w1); B.out(a, b, c, q, q, e); B.out(a, c, d, q, e, e); }

// ------------------------------------------------------------------ cedar: pleated paper umbrellas on a pole, each from its own green, a dark skirt under it
reg('cedar', Object.assign({}, TREE, {
  edge: 0.04, tones: T.cedar, company: [{ kind: 'moss', n: 2.4, r0: 0.55, r1: 2 }], canopy: 2.6, shape: [0.12, 0.14, 0.02], nearMul: 0.85, wind: { amp: 0.24, freq: 0.24, rock: 0.03, trail: 0.15 },
  build(B, v) {
    const G = life(v, B.rnd('life')), r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, H = 20 * Math.pow(G.h, 0.85), Rm = ({ sapling: 1.3, pole: 1.6, stand: 2.0, open: 2.7, ridge: 2.1, giant: 3.2 })[G.cls] * (0.92 + 0.16 * r()), umb = v === 3, y0 = H * (umb ? 0.56 : ({ sapling: 0.05, pole: 0.2, stand: 0.27 + 0.08 * r(), open: 0.08, ridge: 0.16, giant: 0.22 })[G.cls]), lx = Math.cos(G.la) * G.lean * 0.25, lz = Math.sin(G.la) * G.lean * 0.25;
    const at = (y) => [lx * y * y / H, y, lz * y * y / H], r0 = 0.3 * Math.sqrt(G.h) * (G.cls === 'giant' ? 1.5 : 1);
    stem(B, l === 2 ? [at(-0.1), at(y0 + H * 0.2)] : [at(-0.1), at(H * 0.3), at(H * 0.6), at(H * 0.9)], r0, r0 * 0.4, BARK_L, H, { line: 1 });
    const span = H - y0, nT = clamp(Math.round(span / (1.35 + 0.5 * Math.sqrt(G.h))), 3, l === 2 ? 4 : 11), pl = [9, 6, 4][l], papers = [M, DM, ML, M, wm(M, L, 0.75), wm(M, L, 0.3)], foot = G.cls === 'sapling' ? 0.62 : 0.95;   // [ground] foot: no skirt hangs lower than this, whatever the tier under it would like
    for (let i = 0; i < nT; i++) {
      const t = i / nT, y = y0 + span * Math.pow(t, 0.95), dr = span / nT * (1.55 + 0.25 * z()), c = at(Math.min(H, y + dr)), R = (0.42 + Rm * (umb ? 2.1 : 1.5) * Math.pow(1 - t, 0.85)) * (0.9 + 0.2 * z()), g = papers[(i + v) % papers.length], sp = z() * TAU, jag = (k) => 0.93 + 0.14 * MA.hash2(k, i, 77 + v);
      piece(B, [c[0], y + dr * 0.5, c[2]], R, H, (i * 0.23) % 1, 0.3);
      if (l < 2) PK.tier(B.out, [c[0], y + dr * 0.86, c[2]], R * 1.05, Math.min(dr * 1.12, (y + dr * 0.86 - foot) / 1.14), pl, [PK.mulc(D, 0.8), PK.mulc(D, 0.7)], { r0: 0.1, dip: 0.12, edge: 0, spin: sp + 0.3, jag });
      PK.tier(B.out, [c[0], y + dr, c[2]], R, Math.min(dr, (y + dr - foot - 0.28) / 1.14), pl, [g, PK.mulc(g, 0.86)], { r0: Math.min(0.3, R * 0.14), dip: 0.14, edge: 0.05, spin: sp, jag });
    }
    const e = at(H); piece(B, [e[0], H - 0.6, e[2]], 0.6, H, 0.5, 0.15); PK.tier(B.out, [e[0], H + 0.75, e[2]], 0.55, 1.8, l ? 3 : 5, [L, ML], { r0: 0.02, dip: 0.14, edge: 0.05, spin: 1 });
  },
}));

// ------------------------------------------------------------------ pine: a bent card trunk carrying a few wide pleated pads, light on top
reg('pine', Object.assign({}, TREE, {
  tones: T.pine, company: [{ kind: 'moss', n: 1.6, r0: 0.5, r1: 1.8 }], canopy: 3, shape: [0.14, 0.12, 0.03], windRot: 0.6, wind: { amp: 0.16, freq: 0.26, rock: 0.045, trail: 0.15 },
  build(B, v) {
    const G = life(v, B.rnd('life')), r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, H = 9.2 * G.h, R = 3.7 * G.w, a0 = G.la, ln = G.lean + 0.1, N = 6, pts = [], k0 = 0.5 + r(); B.own = 0.2;
    for (let i = 0; i <= N; i++) { const t = i / N, w = Math.sin(t * Math.PI * (1.4 + 0.5 * k0)) * 0.1 * H, x = ln * H * Math.pow(t, 1.5); pts.push([Math.cos(a0) * x - Math.sin(a0) * w, H * 0.93 * t - (i ? 0 : 0.1), Math.sin(a0) * x + Math.cos(a0) * w]); }
    stem(B, pts, 0.26 * Math.sqrt(G.h * G.w), 0.09, BARK, H);
    const n = [2, 3, 5, 6, 5, 6, 4, 7][v];
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 1, s = along(pts, 0.42 + 0.58 * t), a = a0 + 1.3 + i * 2.5 + (r() - 0.5) * 0.6, k = R * (1 - t) * (0.62 + 0.3 * r()), rx = R * (0.62 - 0.12 * t) * (0.82 + 0.36 * r()) * (i === n - 1 ? 1.12 : 1), rz = rx * (0.72 + 0.2 * r()), c = [s[0] + Math.cos(a) * k, s[1] + 0.25 + (1 - t) * 0.35, s[2] + Math.sin(a) * k], sp = r() * TAU, tl = [Math.cos(a) * -0.05, Math.sin(a) * -0.05];
      if (l < 2 && k > 0.4) stem(B, bow(add(s, [0, -0.35, 0]), c, 0.06, 2), 0.1, 0.05, BARK, H, { sides: [4, 3, 3] });
      piece(B, c, rx * 0.8, H, (i * 0.29) % 1, 0.3);
      const up = 0.3 + 0.2 * rx;   // the pad has a body: from the side it is a flat cloud, not a line
      if (l === 2) { PK.gem(B.out, [c[0], c[1] + up * 0.3, c[2]], [rx * 1.05, up * 0.95, rz * 1.05], 5, [DM, M, L], { spin: sp }); continue; }
      PK.rosette(B.out, [c[0], c[1] - 0.1, c[2]], [rx, rz], l ? 5 : 9, 0.1, -0.26, [DM, D], { spin: sp, edge: 0, tilt: tl });
      PK.rosette(B.out, [c[0], c[1] + 0.02, c[2]], [rx * 1.02, rz * 1.02], l ? 6 : 9, 0.12, up, [M, DM], { spin: sp, edge: 0.05, tilt: tl });
      if (rx > 0.9) { const q = 0.6; PK.rosette(B.out, [c[0] - Math.cos(a) * rx * 0.14, c[1] + up * 0.62, c[2] - Math.sin(a) * rz * 0.14], [rx * q, rz * q], l ? 4 : 7, 0.1, up * 0.72, [L, ML], { spin: sp + 1, edge: 0.05, tilt: tl }); }
    }
  },
}));

// ------------------------------------------------------------------ bamboo: rolled tubes with a pale ring at every node, a few big creased leaves
reg('bamboo', {
  cat: 'tree', shadow: true, variants: 8, tones: LEAF.culm.sets, pick: 'drift', driftM: 12, driftMix: 0.3, canopy: 1.1, noRing: true, edgeLean: true, windRot: 0.9, shape: [0.06, 0.16, 0.012], nearMul: 0.72, midMul: 0.75, farEvery: 1, farS: 1.02,
  wind: { amp: 0.5, freq: 0.26, rock: 0.11, trail: 0.2 },
  build(B, v) {
    const r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, H = [8.5, 10.5, 12, 13, 14.5, 15.5, 11, 17][v] * (0.95 + 0.1 * r()), r0 = [0.055, 0.062, 0.072, 0.07, 0.08, 0.075, 0.058, 0.086][v], bend = H * (0.05 + 0.1 * r()), nN = Math.round(H / 1.25), at = (t) => [bend * Math.pow(t, 2.4), H * t - 0.1, 0.02 * H * Math.sin(t * 3 + v)], rad = (t) => r0 * (1 - 0.5 * t);
    B.own = 0.36; B.mat = 1; B.thin = 0; B.clump = null; B.phase = 0; B.glow = 0; B.sway = (p) => swayV(p[1], H);
    const sides = [6, 4, 3][l], step = l === 2 ? nN : l === 1 ? 2 : 1;
    for (let i = 0; i < nN; i += step) { const t0 = i / nN, t1 = Math.min(1, (i + step) / nN); PK.prism(B.out, [at(t0), at(t1)], rad(t0), rad(t1), sides, l ? M : [M, M, ML][i % 3]); }
    if (l < 2) for (let i = 1; i < nN; i += 1) { if (l === 1 && i > nN * 0.7) break; const t = i / nN, c = at(t), h = l ? 0.07 : 0.05, q = rad(t) * (l ? 1.3 : 1.2); PK.prism(B.out, [[c[0], c[1] - h, c[2]], [c[0], c[1] + h, c[2]]], q, q, sides, [0, 0, 1.12]); }
    // leaves: a spray at the arching tip and at a few nodes below it, 3–4 big ones each, some only cut strips; [near] of the clump's own papers, light at the tip, deep below: groups from above
    const LV = [[0, 0.15, 0.95], [0, 0.45, 0.62], [0, 0.9, 0.2], M, [0.35, 0.68, 0], [0.6, 0.42, 0]], sprays = [[1, 4], [0.92, 4], [0.84, 4], [0.75, 3], [0.65, 3], [0.54, 2]].slice(0, [6, 5, 3][l] - (v === 0 ? 1 : 0));
    sprays.forEach(([t, k], i) => {
      const c = at(t), a = i * 2.4 + v, n = l === 2 ? 3 : k + (l ? 0 : 1);
      if (l < 2 && i) { const e = [c[0] + Math.cos(a) * 0.4, c[1] + 0.22, c[2] + Math.sin(a) * 0.4]; stem(B, [c, e], 0.022, 0.012, BAM.d, H, { sides: [3, 3, 3], line: 1 }); c[0] = e[0]; c[1] = e[1]; c[2] = e[2]; }
      for (let j = 0; j < n; j++) {
        const b = a + (j / n - 0.5) * (i ? 3.4 : TAU) + (z() - 0.5) * 0.5, e = -0.15 - 0.75 * z(), cut = l === 0 && j === n - 1, len = (cut ? 1.55 : 1.0 + 0.55 * z()) * [1, 1.15, 1.9][l] * (0.8 + H / 60), w = cut ? 0.12 : len * (l === 2 ? 0.42 : 0.31);
        piece(B, c, len * 0.8, H, z(), 0.5, 1);
        const d = [Math.cos(b) * Math.cos(e) * len, Math.sin(e) * len, Math.sin(b) * Math.cos(e) * len], q = LV[Math.min(5, i + (j & 1))]; PK.leaf(B.out, c, d, [0, 1, 0], w, 0.5, q, { belly: 0.36, back: PK.mulc(q, 0.9), tip: 0 });
      }
    });
  },
});

// ------------------------------------------------------------------ wisteria: lime pads on a twisted stem, chains of folded petals hanging from them
/** One chain: folded petals (open four-sided folds) one under the other, dark buds to white tips or the other way round. */
function chain(B, p, len, w, H, l, ph) {
  piece(B, p, len * 0.7, H, ph, 0.45);
  if (l === 2) { const a = ph * TAU, c = Math.cos(a) * w * 1.2, s = Math.sin(a) * w * 1.2, m = [p[0], p[1] - len * 0.32, p[2]], e = [p[0], p[1] - len, p[2]]; B.out([p[0], p[1], p[2]], [m[0] - c, m[1], m[2] - s], [m[0] + c, m[1], m[2] + s], M, M, M); B.out([m[0] - c, m[1], m[2] - s], e, [m[0] + c, m[1], m[2] + s], ML, L, ML); return; }
  const n = l ? 3 : 6, sd = l ? 3 : 4, papers = l ? [M, ML, L] : [D, M, M, ML, L, L];
  let y = p[1];
  for (let i = 0; i < n; i++) { const t = i / n, q = w * (1.05 - 0.72 * t) * (l ? 1.25 : 1), h = len / n * 1.45 * (1 - 0.2 * t), a = ph * 5 + i * 0.7, top = [p[0], y, p[2]], ring = []; for (let k = 0; k < sd; k++) ring.push([p[0] + Math.cos(a + k / sd * TAU) * q, y - h, p[2] + Math.sin(a + k / sd * TAU) * q]); for (let k = 0; k < sd; k++) { const c = papers[i], e = [c[0], c[1], c[2], k & 1 ? 0.92 : 1]; B.out(top, ring[(k + 1) % sd], ring[k], [c[0], c[1], c[2], 0.8], e, e); } y -= len / n; }
}
const LIME = [lin([0.66, 0.11, 138]), lin([0.80, 0.125, 126]), lin([0.89, 0.11, 116])];
/** Leaf pads (pleated rosettes) in lime. */
function pad(B, c, rx, rz, H, l, ph, k = 0) { piece(B, c, rx * 0.8, H, ph, 0.3, 0); PK.rosette(B.out, c, [rx, rz], [8, 5, 3][l], 0.07, 0.22, [LIME[1 + (k & 1)], LIME[k & 1]], { spin: ph * 9, edge: 0.05 }); }
F.chain = chain; F.limePad = pad;
reg('wisteria', {
  cat: 'tree', shadow: true, variants: 6, tones: T.wisteria, canopy: 3, wind: { amp: 0.14, freq: 0.32, rock: 0.09, trail: 0.4 },
  build(B, v) {
    const r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, H = [3.6, 4.2, 4.8, 5.4, 4.0, 6.2][v], R = [1.9, 2.6, 2.4, 3.1, 3.3, 3.4][v], la = r() * TAU, ln = 0.1 + 0.25 * r(), top = [Math.cos(la) * ln * H, H * 0.92, Math.sin(la) * ln * H];
    for (let k = 0; k < (l === 2 ? 1 : 2); k++) { const P = []; for (let i = 0; i <= 5; i++) { const t = i / 5, a = k * Math.PI + t * 5.5, q = 0.16 * (1 - 0.4 * t); P.push([top[0] * t * t + Math.cos(a) * q, top[1] * t - (i ? 0 : 0.1), top[2] * t * t + Math.sin(a) * q]); } stem(B, P, 0.12, 0.07, BARK_L, H, { sides: [5, 3, 3] }); }
    const nP = [4, 5, 5, 6, 6, 7][v], pads = [];
    for (let i = 0; i < nP; i++) { const a = la + i * 2.4, q = i ? R * (0.42 + 0.22 * r()) : 0, rx = R * (i ? 0.46 : 0.58) * (0.85 + 0.3 * r()); pads.push({ c: [top[0] + Math.cos(a) * q, top[1] + (i ? -0.1 - 0.4 * r() : 0.25), top[2] + Math.sin(a) * q], rx, rz: rx * (0.8 + 0.2 * r()) }); }
    pads.forEach((p, i) => { if (l < 2 || i < 4) pad(B, p.c, p.rx * (l === 2 ? 1.25 : 1), p.rz * (l === 2 ? 1.25 : 1), H, l, (i * 0.37) % 1, i); });
    const nC = Math.round([22, 15, 8][l] * R / 2.6);
    for (let i = 0; i < nC; i++) { const p = pads[i % nP], a = z() * TAU, q = 0.35 + 0.6 * Math.sqrt(z()), len = (1.0 + 1.2 * z()) * (H / 4.6), c = [p.c[0] + Math.cos(a) * p.rx * q, p.c[1] - 0.04, p.c[2] + Math.sin(a) * p.rz * q]; chain(B, c, Math.min(len, c[1] - 0.5), [0.2, 0.24, 0.36][l], H, l, z()); }
  },
});

// ================================================================== small plants
const SM = { cat: 'small' };
/** Half a ball or gem standing on the ground (facets under the ground are left out). */
function halfBall(B, c, r, cols, spin, l) { const o = B.out, y0 = c[1] - r[1] * 0.25; B.out = (a, b, d, x, y, z) => { if ((a[1] + b[1] + d[1]) / 3 > y0) o(a, b, d, x, y, z); }; if (l) PK.gem(B.out, [c[0], c[1] - r[1] * 0.2, c[2]], [r[0] * 1.05, r[1] * 1.15, r[2] * 1.05], 6, cols, { spin, h: 0.0 }); else PK.ball(B.out, c, r, cols, { spin, spike: 1.2, tip: 0.05, ao: 0.76 }); B.out = o; }
reg('bush', Object.assign({}, SM, {
  variants: 6, tones: T.shrub, shadow: true, dist: 0.42, shape: [0.2, 0.22, 0.02], wind: { amp: 0.05, freq: 0.5, rock: 0.05, trail: 0.4 },
  build(B, v, l) {
    const z = B.rnd('cut'), H = 1.3;
    if (v < 4) { const n = [1, 2, 3, 3][v]; for (let i = 0; i < n; i++) { const a = i * 2.3 + v, q = i ? 0.75 : 0, s = (i ? 0.62 : 0.95) * (0.88 + 0.24 * z()), c = [Math.cos(a) * q, s * 0.28, Math.sin(a) * q]; piece(B, [c[0], 0, c[2]], s, H, z(), 0.25); halfBall(B, c, [s, s * 0.86, s], [[D, M, L], [DM, M, ML], [M, L, M]][i % 3], z() * 6, l); } return; }
    const n = l ? 3 : 5; for (let i = 0; i < n; i++) { const a = i / n * TAU + v, e = 0.75 + 0.35 * z(), ca = Math.cos(a), sa = Math.sin(a), R = 1.05 + 0.3 * z(), p = [ca * 0.12, -0.04, sa * 0.12]; piece(B, p, R * 0.7, H, z(), 0.4); PK.fan(B.out, p, [ca * Math.cos(e), Math.sin(e), sa * Math.cos(e)], [ca * Math.sin(e), -Math.cos(e), sa * Math.sin(e)], R, 2.1, l ? 2 : 4, [[M, D], [L, M], [ML, DM]][i % 3], { pleat: 0.07 }); }
  },
}));
const AZ = LEAF.flower;
reg('azalea', Object.assign({}, SM, {
  variants: 5, tones: [AZ.crimson, AZ.pink, AZ.white, AZ.crimson], pick: 'drift', driftM: 12, shadow: true, dist: 0.42, shape: [0.2, 0.2, 0.02], wind: { amp: 0.04, freq: 0.5, rock: 0.04, trail: 0.4 },
  build(B, v, l) {
    const z = B.rnd('cut'), n = 1 + (v % 3);
    for (let i = 0; i < n; i++) {
      const a = i * 2.2 + v, q = i ? 0.62 : 0, s = (i ? 0.55 : 0.82) * (0.9 + 0.2 * z()), c = [Math.cos(a) * q, s * 0.22, Math.sin(a) * q]; piece(B, [c[0], 0, c[2]], s, 1, z(), 0.25, 0); halfBall(B, c, [s, s * 0.8, s], [GREEN.d, GREEN.m, GREEN.l], z() * 6, l);
      const k = l ? 5 : 11; for (let j = 0; j < k; j++) { const b = j * 2.4 + z(), e = 0.25 + 1.2 * ((j + 0.5) / k), d = [Math.cos(b) * Math.cos(e), Math.sin(e), Math.sin(b) * Math.cos(e)]; B.mat = 1; PK.flower(B.out, [c[0] + d[0] * s * 0.95, c[1] + d[1] * s * 0.82, c[2] + d[2] * s * 0.95], d, (l ? 0.3 : 0.2) * (0.85 + 0.3 * z()), 5, 0.25, j % 3 ? M : L, D, z() * 6); }
    }
  },
}));
reg('fern', Object.assign({}, SM, {
  variants: 5, tones: T.shrub, dist: 0.3, wind: { amp: 0.06, freq: 0.6, rock: 0.09, trail: 0.7 },
  build(B, v, l) {
    const z = B.rnd('cut'), n = (l ? 5 : 7) + (v % 2), S = 0.95 + 0.1 * v;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + v + (z() - 0.5) * 0.4, ca = Math.cos(a), sa = Math.sin(a), len = S * (0.75 + 0.4 * z()), up = 0.6 + 0.35 * z(), at = (u) => [ca * len * u * (0.45 + 0.55 * u), len * up * Math.sin(u * 2.35) * 0.85, sa * len * u * (0.45 + 0.55 * u)], col = [M, L, DM][i % 3], np = l ? 3 : 7;
      piece(B, [0, 0, 0], len * 0.7, 1, z(), 0.45);
      for (let j = 0; j < np; j++) {   // one card, folded along the spine, its two edges cut into teeth
        const u0 = 0.1 + 0.9 * j / np, u1 = 0.1 + 0.9 * (j + 1) / np, p = at(u0), q = at(u1), w = len * 0.3 * Math.sin(0.55 + (u0 + u1) * 1.22), f = w * 0.55;
        for (const s of [-1, 1]) { const t = [(p[0] + q[0]) / 2 - sa * w * s + ca * f, (p[1] + q[1]) / 2 - w * 0.22, (p[2] + q[2]) / 2 + ca * w * s + sa * f], c = s < 0 ? PK.mulc(col, 0.84) : col; B.out(p, q, t, c, c, c); }
      }
      if (!l) { const p = at(0), q = at(0.12), w = 0.014; B.out([p[0] - sa * w, -0.03, p[2] + ca * w], [p[0] + sa * w, -0.03, p[2] - ca * w], q, L, L, L); }
    }
  },
}));
// flowers: pinwheels, folded tulips, five-petal cut-outs on stem strips; a drift is one colour (spec.sets: the few colours of each place)
reg('flower', Object.assign({}, SM, {
  variants: 6, tones: [AZ.white, AZ.pink, AZ.lemon, AZ.sky, AZ.vermilion, AZ.lilac, AZ.crimson, AZ.gold], pick: 'drift', driftM: 11, driftMix: 0.12, dist: 0.32, shape: [0.15, 0.25, 0.04], wind: { amp: 0.09, freq: 0.7, rock: 0.05, trail: 1.1 },
  sets: { home: [1, 0, 2], pillars: [4, 0, 7], ridge: [6, 0], maple: [3, 0], wisteria: [5, 0, 2], terraces: [2, 0, 4], lanterns: [5, 0, 4], mirror: [4, 0], frost: [3, 0], vista: [0, 7], moon: [7, 0] },
  build(B, v, l) {
    const z = B.rnd('cut'), n = l ? 2 : 3 + (v % 2), type = v >> 1;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + v, q = i ? 0.22 + 0.24 * z() : 0.03, h = (0.42 + 0.3 * z()) * (type === 1 ? 0.85 : 1), x = Math.cos(a) * q, y = Math.sin(a) * q, tx = x * 1.5 + 0.05 * z(), ty = y * 1.5, b = z() * TAU, c = Math.cos(b) * 0.018, s = Math.sin(b) * 0.018, top = [tx, h, ty], ph = z();
      loose(B, 0.6, 1, ph, 0.35, 0); B.out([x - c, -0.03, y - s], [x + c, -0.03, y + s], top, GREEN.m, GREEN.m, GREEN.m);
      if (!l) { const e = b + 1.5; PK.leaf(B.out, [x, 0, y], [Math.cos(e) * 0.27, 0.2, Math.sin(e) * 0.27], [0, 1, 0], 0.1, 0.4, i & 1 ? GREEN.m : GREEN.l, { tip: 0 }); }
      B.mat = 1; B.thin = 0.45; B.sway = Math.pow(h / 0.6, 1.5); B.clump = [top[0], top[1], top[2], 0.2];
      const face = [Math.cos(b) * 0.55, 0.8, Math.sin(b) * 0.55], sz = (type === 1 ? 0.175 : 0.215) * (0.85 + 0.35 * z()) * (l ? 1.2 : 1);
      if (type === 0) { // pinwheel: four corners of a square turned in to the middle
        const f = [Math.cos(b) * 0.85, 0.5, Math.sin(b) * 0.85], at = PK.place(add(top, f, 0.03), [0, 1, 0.01], f, sz * 1.25);
        for (let k = 0; k < 4; k++) { const g = k / 4 * TAU, g2 = g + TAU / 8, o = at(0, 0, 0.1), p1 = at(Math.cos(g) * 1, Math.sin(g) * 1, 0), p2 = at(Math.cos(g2) * 0.72, Math.sin(g2) * 0.72, 0.42), p3 = at(Math.cos(g + TAU / 4) * 0.22, Math.sin(g + TAU / 4) * 0.22, 0); B.out(o, p1, p2, M, M, M); if (!l) B.out(o, p1, p3, L, L, L); }
      } else if (type === 1) { // tulip: a cup of three folded petals and one behind
        const k = l ? 3 : 4; for (let j = 0; j < k; j++) { const g = b + j / k * TAU, w = TAU / k * 0.62, R = sz * 0.72, P = (e, u, y2) => [top[0] + Math.cos(e) * R * u, top[1] + y2 * sz * 1.9, top[2] + Math.sin(e) * R * u], t = P(g, 1.05, 1); B.out(P(g, 0.1, -0.12), P(g - w, 0.95, 0.45), t, M, M, M); B.out(P(g, 0.1, -0.12), t, P(g + w, 0.95, 0.45), j & 1 ? L : ML, L, ML); }
      } else PK.flower(B.out, top, face, sz * 1.1, 5, 0.18, i & 1 ? L : M, D, b);
    }
  },
}));
const REED = [LEAF.reed.d, LEAF.reed.m, LEAF.reed.l].map(lin), CATT = lin([0.52, 0.07, 48]);
/** An arching strip of paper from p: length len, heading a, start slope e (rad from upright), width w, k pieces, bend per length. */
function blade(B, p, len, a, e, w, k, bend, col, H) {
  const ca = Math.cos(a), sa = Math.sin(a), sx = -sa * w, sz = ca * w; let q = p, g = e; const wt = (y) => Math.pow(clamp(y / H, 0, 1.2), 1.4);
  for (let i = 0; i < k; i++) { const s = len / k, n = [q[0] + ca * Math.sin(g) * s, q[1] + Math.cos(g) * s, q[2] + sa * Math.sin(g) * s], w0 = 1 - i / k * 0.45, w1 = 1 - (i + 1) / k * 0.45, c = i & 1 ? PK.mulc(col, 0.94) : col; B.sway = (y) => wt(y[1]);
    if (i === k - 1) B.out([q[0] - sx * w0, q[1], q[2] - sz * w0], [q[0] + sx * w0, q[1], q[2] + sz * w0], n, c, c, c);
    else { const A = [q[0] - sx * w0, q[1], q[2] - sz * w0], E = [q[0] + sx * w0, q[1], q[2] + sz * w0], G = [n[0] + sx * w1, n[1], n[2] + sz * w1], J = [n[0] - sx * w1, n[1], n[2] - sz * w1]; B.out(A, E, G, c, c, c); B.out(A, G, J, c, c, c); }
    q = n; g += bend / k; }
  return q;
}
reg('reed', Object.assign({}, SM, {
  variants: 4, dist: 0.42, wind: { amp: 0.2, freq: 0.5, rock: 0.05, trail: 0.9 },
  build(B, v, l) {
    const z = B.rnd('cut'), n = l ? 4 : 8, H = 1.9;
    for (let i = 0; i < n; i++) { const a = i * 2.4 + v, q = 0.32 * Math.sqrt(z()); loose(B, H, 1, z(), 0.4, 0); blade(B, [Math.cos(a) * q, -0.15, Math.sin(a) * q], 1.3 + 0.75 * z(), a + (z() - 0.5), 0.05 + 0.16 * z(), l ? 0.055 : 0.036, l ? 2 : 3, 0.55 + 0.6 * z(), REED[i % 3], H); }
    for (let i = 0; i < (l ? 1 : 1 + v % 3); i++) { const a = i * 2 + v, x = Math.cos(a) * 0.16, y = Math.sin(a) * 0.16, h = 1.5 + 0.4 * z(); loose(B, H, 1, z(), 0, 0); PK.prism(B.out, [[x, -0.1, y], [x * 1.3, h, y * 1.3]], 0.014, 0.01, 3, REED[1]); PK.prism(B.out, [[x * 1.3, h - 0.02, y * 1.3], [x * 1.34, h + 0.34, y * 1.34]], 0.045, 0.04, l ? 4 : 6, CATT); }
  },
}));
const LILY = [lin([0.55, 0.095, 160]), lin([0.68, 0.11, 152]), lin([0.79, 0.11, 140])];
reg('lotus', Object.assign({}, SM, {
  variants: 4, tones: [AZ.lotus, AZ.white, AZ.lotus], pick: 'drift', driftM: 16, dist: 0.5, wind: { amp: 0.03, freq: 0.3, rock: 0.025, trail: 0.4 },
  build(B, v, l) {
    const z = B.rnd('cut'), n = 3 + (v % 3);
    for (let i = 0; i < n; i++) { // round leaves with a cut, some raised on stems
      const a = i * 2.4 + v, q = i ? 0.55 + 0.45 * z() : 0.1, R = 0.36 + 0.24 * z(), hi = i % 3 === 1 ? 0.25 + 0.2 * z() : 0.03, c = [Math.cos(a) * q, hi, Math.sin(a) * q], k = l ? 6 : 10, s0 = z() * TAU; piece(B, c, R, 1, z(), 0.4, 0);
      let p0 = null; for (let j = 0; j <= k; j++) { const b = s0 + (0.04 + 0.92 * j / k) * TAU, p1 = [c[0] + Math.cos(b) * R, c[1] + R * (0.08 + (j & 1 ? 0.07 : 0)) + (hi > 0.1 ? R * 0.12 : 0), c[2] + Math.sin(b) * R], g = LILY[(j & 1) + (i & 1)]; if (p0) B.out(c, p0, p1, PK.mulc(g, 0.94, 0.85), PK.mulc(g, 1, 1), PK.mulc(g, 1, 1)); p0 = p1; }
      if (hi > 0.1) { loose(B, 1, 0.3, 0, 0, 0); PK.prism(B.out, [[c[0], -0.2, c[2]], c], 0.018, 0.014, 3, LILY[1]); }
    }
    if (v < 3) for (let i = 0; i < (v === 1 ? 2 : 1); i++) { const a = v + i * 2.6, c = [Math.cos(a) * 0.42, 0.34 + 0.16 * i, Math.sin(a) * 0.42], cup = i ? 0.95 : 0.55; loose(B, 1, 0.3, 0, 0, 0); PK.prism(B.out, [[c[0], -0.2, c[2]], c], 0.018, 0.014, 3, LILY[1]); piece(B, c, 0.25, 1, z(), 0.45); PK.flower(B.out, c, [0, 1, 0], 0.3, l ? 5 : 8, cup, M, D, z()); if (!l) PK.flower(B.out, add(c, [0, 0.02, 0]), [0, 1, 0], 0.22, 6, cup + 0.3, L, D, 0.4); }
  },
}));
reg('mushroom', Object.assign({}, SM, {
  variants: 5, tones: LEAF.cap, dist: 0.26, wind: { amp: 0, freq: 0, rock: 0, trail: 0 },
  build(B, v, l) {
    const z = B.rnd('cut'), n = l ? 2 : 2 + (v % 3); B.sway = 0;
    for (let i = 0; i < n; i++) { const a = i * 2.2 + v, q = i ? 0.16 + 0.14 * z() : 0, h = (i ? 0.16 : 0.3) * (0.8 + 0.5 * z()), R = h * (0.75 + 0.3 * z()), c = [Math.cos(a) * q, h, Math.sin(a) * q]; B.mat = 0; B.thin = 0; B.clump = null; PK.prism(B.out, [[c[0], -0.04, c[2]], [c[0] + 0.01, h, c[2]]], R * 0.26, R * 0.18, l ? 3 : 5, WHITE); B.mat = 1; B.thin = 0.3; PK.tier(B.out, [c[0], h + R * 0.45, c[2]], R, R * 0.62, l ? 3 : 6, [M, DM], { r0: R * 0.12, dip: 0.1, edge: 0.05, spin: z() * 6 }); }
  },
}));

// what lies round the feet of trees (spec.company): big cut leaves flat on the ground, in the papers of their tree; moss = low pleated cushions
const LIES = { variants: 4, dist: 0.3, shape: [0.1, 0, 0], wind: { amp: 0, freq: 0, rock: 0, trail: 0 } };
const lies = (kind, tones, draw) => reg(kind, Object.assign({}, SM, LIES, { tones, build(B, v, l) { const z = B.rnd('cut'), n = 2 + (v % 3); B.mat = 1; B.thin = 0.3; B.clump = null; B.sway = 0; for (let i = 0; i < n; i++) { const a = i * 2.4 + v, q = 0.12 + 0.3 * Math.sqrt(z()) * (i ? 1 : 0), b = z() * TAU, at = (s, tl) => PK.place([Math.cos(a) * q, 0.05 + 0.02 * i, Math.sin(a) * q], [Math.cos(b), tl, Math.sin(b)], [0.1 - 0.2 * z(), 1, 0.1 - 0.2 * z()], s); draw(B.out, at, 0.85 + 0.4 * z(), [M, L, D, ML][(i + v) % 4], l); } } }));
lies('fallen.maple', T.maple, (o, at, k, c, l) => PK.cut(o, l ? MAPLE5 : MAPLE, at(0.22 * k, 0.05), c, { fold: 0.16, cup: -0.1, edge: 0.05, ao: 0.95 }));
lies('fallen.ginkgo', T.ginkgo, (o, at, k, c, l) => { const p = at(1, 0.05), q = p(0, 0, 0), d = p(0, 1, 0), n = p(0, 0, 1); PK.fan(o, q, add(d, q, -1), add(n, q, -1), 0.24 * k, 2.1, l ? 1 : 3, [c, L], { pleat: 0.08 }); });
lies('fallen.petal', T.sakura, (o, at, k, c, l) => { const p = at(1, 0.05), q = p(0, 0, 0), n = p(0, 0, 1); if (l) PK.disc(o, q, add(n, q, -1), 0.12 * k, 5, c, 0); else PK.flower(o, q, add(n, q, -1), 0.14 * k, 5, 0.1, c, D, k * 7); });
lies('fallen.birch', T.birch, (o, at, k, c) => { const p = at(1, 0.05), q = p(0, 0, 0), n = p(0, 0, 1); PK.disc(o, q, add(n, q, -1), 0.1 * k, 6, c, k * 5); });
const MOSS = [[[0.56, 0.095, 150], [0.67, 0.115, 142], [0.78, 0.120, 128]], [[0.60, 0.100, 140], [0.72, 0.120, 130], [0.82, 0.115, 118]]];
reg('moss', Object.assign({}, SM, LIES, { variants: 3, tones: MOSS, build(B, v, l) { const z = B.rnd('cut'), n = 2 + v; B.mat = 1; B.thin = 0; B.clump = null; B.sway = 0; for (let i = 0; i < n; i++) { const a = i * 2.3 + v, q = i ? 0.42 : 0, R = (i ? 0.22 : 0.38) * (0.85 + 0.35 * z()); PK.rosette(B.out, [Math.cos(a) * q, 0.0, Math.sin(a) * q], [R, R * 0.86], l ? 4 : 7, 0.05, 0.5, i & 1 ? [L, M] : [M, D], { spin: z() * 6, edge: 0.05 }); } } }));

// ------------------------------------------------------------------ loose stones and dead wood
reg('rock', Object.assign({}, SM, {   // crumpled card in the rock paper of the place (spec.place 'k')
  variants: 8, place: 'k', shadow: true, dist: 0.9, shape: [0.22, 0.25, 0], wind: { amp: 0, freq: 0, rock: 0, trail: 0 },
  build(B, v, l) {
    const r = B.rnd('form'); B.mat = 2; B.thin = 0; B.clump = null; B.sway = 0;
    const big = [[0.75, 0.6, 0.62], [0.95, 0.5, 0.7], [0.6, 0.85, 0.55], [0.7, 0.55, 0.7], [1.05, 0.42, 0.85], [0.55, 0.7, 0.5], [0.85, 0.72, 0.65], [0.62, 0.46, 0.58]][v]; PK.crumple(B.out, big, l ? 4 : 5 + (v % 2), r, [D, M, L]);
    if (v % 3 === 0) { const o = B.out, a = r() * TAU, dx = Math.cos(a) * 0.95, dz = Math.sin(a) * 0.95, m = (p) => [p[0] + dx, p[1], p[2] + dz]; PK.crumple((p, q, s, x, y, z) => o(m(p), m(q), m(s), x, y, z), [0.32, 0.28, 0.3], 4, r, [D, M, L]); }
  },
}));
const ROLL = [LEAF.roll.d, LEAF.roll.m, LEAF.roll.l].map(lin), CUT = lin(LEAF.roll.cut), RING = lin(LEAF.roll.ring);
/** The end of a roll of card: a pale disc with the printed spiral. */
function rollEnd(B, c, n, r, l) { PK.disc(B.out, c, n, r, l ? 6 : 9, CUT, 0.2); if (!l) PK.spiral(B.out, c, n, r * 0.93, 2.6, r * 0.13, 15, RING); }
reg('log', Object.assign({}, SM, {
  company: [{ kind: 'moss', n: 2.4, r0: 0.6, r1: 1.8 }], variants: 4, shadow: true, dist: 0.6, shape: [0.14, 0.12, 0], wind: { amp: 0, freq: 0, rock: 0, trail: 0 },
  build(B, v, l) {
    const z = B.rnd('cut'), len = [3.4, 4.4, 2.6, 5.2][v], R = [0.3, 0.27, 0.36, 0.24][v], a = [-len / 2, R * 0.82, 0], b = [len / 2, R * 0.86, 0.1]; B.mat = 0; B.thin = 0; B.clump = null; B.sway = 0;
    PK.prism(B.out, [a, lerp(a, b, 0.5), b], R, R * 0.92, l ? 6 : 9, ROLL[1]); rollEnd(B, a, [-1, 0, 0], R, l); rollEnd(B, b, [1, 0, 0.02], R * 0.92, l);
    if (v !== 2) { const p = lerp(a, b, 0.3 + 0.3 * z()), e = [p[0] + 0.35, p[1] + R + 0.5, p[2] + 0.2]; PK.prism(B.out, [p, e], R * 0.34, R * 0.26, l ? 4 : 6, ROLL[2]); rollEnd(B, e, [0.35, 0.9, 0.2], R * 0.26, 1); }
    // a few caps and leaves on it: this roll has lain here for a while
    if (!l) for (let i = 0; i < 3; i++) { const p = lerp(a, b, 0.2 + 0.28 * i + 0.1 * z()); PK.tier(B.out, [p[0], R * 1.9, p[2] + (z() - 0.5) * 0.2], 0.13 + 0.06 * z(), 0.08, 5, [GREEN.l, GREEN.m], { r0: 0.02, spin: z() }); }
  },
}));
reg('stump', Object.assign({}, SM, {
  company: [{ kind: 'moss', n: 2.4, r0: 0.55, r1: 1.1 }], variants: 3, shadow: true, dist: 0.5, wind: { amp: 0, freq: 0, rock: 0, trail: 0 },
  build(B, v, l) {
    const R = [0.42, 0.34, 0.5][v], h = [0.42, 0.62, 0.34][v]; B.mat = 0; B.thin = 0; B.clump = null; B.sway = 0;
    PK.prism(B.out, [[0, -0.1, 0], [0, h * 0.35, 0], [0.02, h, 0.01]], R * 1.25, R, l ? 6 : 9, ROLL[1], { radius: (t) => (t < 0.1 ? 1.12 : 1) }); rollEnd(B, [0.02, h, 0.01], [0.02, 1, 0.03], R, l);
    if (!l) PK.leaf(B.out, [R * 0.9, h, 0], [0.2, 0.28, 0.06], [0, 1, 0], 0.12, 0.4, GREEN.l, { tip: 0 });
  },
}));
const PLUME = [lin([0.82, 0.075, 78]), lin([0.915, 0.05, 86]), lin([0.965, 0.022, 92])];
reg('pampas', Object.assign({}, SM, {
  variants: 4, dist: 0.5, wind: { amp: 0.26, freq: 0.42, rock: 0.08, trail: 0.9 },
  build(B, v, l) {
    const z = B.rnd('cut'), H = 2, n = l ? 3 : 6, k = l ? 2 : 3 + (v % 3);
    for (let i = 0; i < n; i++) { const a = i / n * TAU + v; loose(B, H, 0.8, z(), 0.4, 0); blade(B, [Math.cos(a) * 0.08, -0.05, Math.sin(a) * 0.08], 1.0 + 0.5 * z(), a, 0.25 + 0.25 * z(), l ? 0.05 : 0.03, l ? 2 : 3, 1.3, REED[i % 3], H); }
    for (let i = 0; i < k; i++) { const a = i / k * TAU + v * 2 + z(), h = 1.35 + 0.5 * z(), x = Math.cos(a), y = Math.sin(a), p = [x * 0.3, h, y * 0.3]; loose(B, H, 0.8, 0.1 * i, 0.3, 0); PK.prism(B.out, [[0, -0.05, 0], [x * 0.12, h * 0.6, y * 0.12], p], 0.018, 0.012, 3, REED[2]); piece(B, p, 0.5, H, 0.1 * i + 0.2, 0.5, 0); B.lift = 0.5; B.sway = 0.8 * Math.pow(h / H, 1.5);
      const len = 0.8 + 0.25 * z(), sx = -y, sz = x;
      for (let j = 0; j < (l ? 1 : 3); j++) { const o = j ? (j - 1.5) * 0.5 : 0, e = len * (j ? 0.8 : 1); PK.leaf(B.out, add(p, [0, 0.04 * j, 0]), [(x * 0.62 + sx * o) * e, e * (j ? 0.62 : 0.72), (y * 0.62 + sz * o) * e], [-x * 0.5, 1, -y * 0.5], l ? 0.26 : 0.17, 0.45, PLUME[[1, 2, 0][j]], { belly: 0.42, back: PLUME[[2, 1, 1][j]], tip: 0 }); }
    }
  },
}));
// rice: rows of low fringe along the contour; a field (one water level) is cut from one paper
const RI = LEAF.rice;
reg('rice', Object.assign({}, SM, {
  variants: 2, tones: RI, pick: 'field', dist: 0.42, snap: 1.24, contour: true, shape: [0, 0.12, 0], nearMul: 0.5, wind: { amp: 0.07, freq: 0.6, rock: 0.04, trail: 0.9 },
  build(B, v, l) {
    const z = B.rnd('cut'), rows = l ? 3 : 4, H = 0.62; loose(B, H, 1, 0.2, 0.45, 1); B.lift = 0.55; B.glow = -0.35;
    for (let i = 0; i < rows; i++) { const w = (i + 0.5) / rows * 2.48 - 1.24, len = 3.9 - 0.9 * z(), x0 = -len / 2 + (z() - 0.5) * 0.5, n = l ? 9 : 19; B.phase = (i * 0.17) % 1; const J = []; for (let j = 0; j < n; j++) J.push(0.8 + 0.45 * z());
      PK.fringe(B.out, (u) => [x0 + u * len, -0.04, w + (i & 1 ? 0.03 : -0.03)], () => [0.1, 0, i & 1 ? 1 : 0.9], H * (l ? 1 : 0.92), n, [i & 1 ? M : ML, L], { band: l ? 0 : 0.18, bend: 0.7, jag: (j) => J[j], low: 1 }); }
  },
}));
})(typeof globalThis !== 'undefined' ? globalThis : this);
