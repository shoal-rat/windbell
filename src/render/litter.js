/* slot litter — what lies about on the ground within ≈ 45 m of the eye: small hand-made paper things (owner: near). API: docs/api/flora.md §litter.
   Folded pebbles, clover, tufts, flowers on a wire, fallen petals and leaves, twigs, moss, mushrooms, acorns, feathers, printed scraps, salt
   cubes, cut snowflakes … in little compositions, not strewn evenly: more along the rim of a path, at the foot of trees, stones and walls and on
   the shore, some open sheet between. Which things: SETS, per place. Only drawn; no rule knows of them.
   One draw for everything: the facets of all individuals lie in a texture (8 texels a facet), an instance is a patch of up to 8 facets of
   one thing. As with the plants one corner of each facet is lit (flat varyings) and the cut edge is a pale line drawn in the facet's plane.
   A thing at the end of its reach lies flat in the page and hinges up as one comes nearer; loose ones hop when the traveller passes low and fast. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {}, V = WB.view;
if (!V || !V.addModule || !WB.flora || !WB.paperkit || !WB.world) return;
const W = WB.world, PK = WB.paperkit, MA = WB.math, C = WB.colour, K = WB.flora.K, TAU = Math.PI * 2;
const PATCH = 8, TEXW = 256, SETROW = 1;                         // facets of one instance · width of the facet texture · its first row: the papers
const BED = 8, GS = 2, NG = BED / GS + 1, CELLS = BED / GS, ST = 12;   // m of a bed · of its cover grid · floats per instance
const TIERS = [{ reach: 0.42, dens: 0.5, cap: 1400 }, { reach: 0.72, dens: 0.8, cap: 3600 }, { reach: 1, dens: 1, cap: 6000 }, { reach: 1.2, dens: 1, cap: 9000 }], REACH = 45;
const SHADOW_M = 13;

// ================================================================== papers
const PAPERS = [], BASE = {};
for (const k in C.LITTER) { BASE[k] = PAPERS.length; for (const s of C.LITTER[k]) PAPERS.push(s); }
for (const k in C.LEAF.flower) { BASE['f.' + k] = PAPERS.length; PAPERS.push(C.LEAF.flower[k]); }
C.LEAF.cap.forEach((s, i) => { if (!i) BASE.cap = PAPERS.length; PAPERS.push(s); });
const set = (n, i = 0) => BASE[n] + i;

// ================================================================== the things: build(B, v, r) in metres, y up, foot at the origin
const D = [1, 0, 0], M = [0, 1, 0], L = [0, 0, 1], ML = [0, 0.5, 0.5], DM = [0.5, 0.5, 0];
const KIND = Object.create(null), NAMES = [];
/** o: n individuals · s size × (toy scale: they must read from the chase camera) · set [paper sets] or {region: [sets]} · place 'k' (the ground's own paper instead) · reach m · hop 0..1 (loose) · sway m · lie 1 (never stands) · path: how much path it may lie on · min: least path (joints) */
function kind(name, o, build) { o.name = name; o.build = build; o.id = NAMES.length; o.n = o.n || 5; KIND[name] = o; NAMES.push(name); }
const pol = (a, r, y = 0) => [Math.cos(a) * r, y, Math.sin(a) * r];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** A lying leaf of two facets: foot c, heading a, length l, width w, ridge height f, tip up by t. */
function blade(B, c, a, l, w, f, t, col, col2) {
  const T = add(c, pol(a, l, t)), m = add(c, pol(a, l * 0.42, f + t * 0.15)), s = pol(a + Math.PI / 2, w / 2, -f * 0.7), P = add(m, s), Q = add(m, [-s[0], s[1], -s[2]]);
  B.out(c, P, T, col, col, col); B.out(c, T, Q, col2 || col, col2 || col, col2 || col);
}
/** A cut-out lying at c, turned by a, tipped by t on one side. */
function flat(B, line, c, a, s, col, o) { const t = o && o.tip || 0; PK.cut(B.out, line, PK.place(c, pol(a, 1), [Math.cos(a + 1.1) * t, 1, Math.sin(a + 1.1) * t], s), col, Object.assign({ edge: 0, ao: 0.86 }, o)); }
/** A folded stone: n sides, an upper face; light where it looks up. */
function stone(B, c, rx, h, rz, n, r, hi) {
  const lo = [], up = [], a0 = r() * TAU, lx = (r() - 0.5) * 0.3 * rx, lz = (r() - 0.5) * 0.3 * rz;
  for (let i = 0; i < n; i++) { const a = a0 + (i + (r() - 0.5) * 0.4) / n * TAU, k = 0.86 + 0.28 * r(), b = a + 0.2, q = 0.5 + 0.24 * r(); lo.push([c[0] + Math.cos(a) * rx * k, c[1] - 0.02, c[2] + Math.sin(a) * rz * k]); up.push([c[0] + lx + Math.cos(b) * rx * q, c[1] + h * (0.76 + 0.24 * r()), c[2] + lz + Math.sin(b) * rz * q]); }
  const side = (i) => (i % 3 === 0 ? D : i % 3 === 1 ? M : DM), ao = (k, v) => [k[0], k[1], k[2], v];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = side(i); B.out(lo[i], up[i], up[j], ao(q, 0.72), ao(q, 1), ao(q, 1)); B.out(lo[i], up[j], lo[j], ao(q, 0.72), ao(q, 1), ao(q, 0.72)); }
  for (let i = 1; i < n - 1; i++) B.out(up[0], up[i], up[i + 1], hi || (i & 1 ? L : ML), hi || (i & 1 ? L : ML), hi || (i & 1 ? L : ML));
}
/** A strip of card standing up from c: heading a, height h, width w, bent forward by b (rad) and curled at the tip; n pieces. */
function curl(B, c, a, h, w, b, n, c0, c1) {
  const F = pol(a, 1), S = pol(a + Math.PI / 2, w / 2); let p = c.slice(), an = 0.12, P = add(p, S), Q = add(p, [-S[0], 0, -S[2]]);
  for (let i = 1; i <= n; i++) {
    an += b / n * (0.5 + i / n); const l = h / n; p = [p[0] + F[0] * Math.sin(an) * l, p[1] + Math.cos(an) * l, p[2] + F[2] * Math.sin(an) * l];
    const k = i / n, col = [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k, 1], fo = [col[0], col[1], col[2], i === 1 ? 0.7 : 1];
    if (i === n) { B.out(P, Q, p, fo, fo, col); return; }
    const q = 1 - 0.3 * k, P2 = add(p, [S[0] * q, 0, S[2] * q]), Q2 = add(p, [-S[0] * q, 0, -S[2] * q]); B.out(P, Q, Q2, fo, fo, col); B.out(P, Q2, P2, fo, col, col); P = P2; Q = Q2;
  }
}
/** The wire of a flower: a thin strip in green with one leaf. → its top */
function wire(B, c, a, h, lean, leaf) {
  const T = add(c, pol(a, lean, h)), s = pol(a + 1.57, 0.011), m = B.mat; B.mat = 0;
  B.out(add(c, s), add(c, [-s[0], 0, -s[2]]), T, STEM, STEM, STEM);
  if (leaf) { const p = add(c, pol(a, lean * 0.35, h * 0.36)); blade(B, p, a + leaf, 0.13, 0.05, 0.012, 0.05, GREEN, GREEN2); }
  B.mat = m; return T;
}
const STEM = C.lin([0.60, 0.105, 146]), GREEN = C.lin([0.71, 0.125, 141]), GREEN2 = C.lin([0.62, 0.110, 149]), WHITE = C.lin([0.975, 0.010, 95]), SPOT = C.lin([0.965, 0.030, 88]), RED = C.lin(C.MADE.vermilion), INK = C.lin(C.MADE.indigo);

kind('pebble', { s: 1.35, n: 9, place: 'k', reach: 40, path: 0.75 }, (B, v, r) => {
  if (v < 4) { const s = [0.10, 0.15, 0.21, 0.28][v]; stone(B, [0, 0, 0], s, s * (0.55 + 0.25 * r()), s * (0.75 + 0.2 * r()), v < 2 ? 4 : 5, r); return; }
  if (v < 7) { const s = [0.17, 0.13, 0.2][v - 4]; stone(B, [0, 0, 0], s, s * 0.62, s * 0.8, 5, r); stone(B, pol(r() * TAU, s * 1.75), s * 0.58, s * 0.42, s * 0.5, 4, r); return; }
  let y = 0, s = v === 7 ? 0.23 : 0.18; for (let i = 0; i < (v === 7 ? 3 : 4); i++) { const h = s * (0.42 + 0.12 * r()); stone(B, [(r() - 0.5) * 0.05, y, (r() - 0.5) * 0.05], s, h, s * (0.74 + 0.2 * r()), i > 1 ? 4 : 5, r); y += h * 0.93; s *= 0.68; }   // a little cairn somebody piled up
});
kind('clover', { s: 1.9, n: 6, set: [set('clover'), set('clover', 1), set('clover', 2)], reach: 34, sway: 0.03 }, (B, v, r) => {
  for (let q = 0; q < (v < 2 ? 2 : 3); q++) {
    const n = v === 5 && q === 0 ? 4 : 3, a0 = r() * TAU, c = q ? pol(q * 2.3 + r(), 0.10 + 0.08 * r()) : [0, 0, 0], y = 0.09 + 0.10 * r(), R = 0.095 + 0.035 * r(), T = [c[0] * 1.35, y, c[2] * 1.35];
    B.mat = 0; const s = pol(a0, 0.008); B.out(add(c, s), add(c, [-s[0], 0, -s[2]]), T, STEM, STEM, STEM); B.mat = 1;
    for (let i = 0; i < n; i++) {   // three hearts, each creased, a pale chevron printed across
      const a = a0 + i / n * TAU, w = TAU / n * 0.44, N = add(T, pol(a, R * 0.80, 0.012)), P = add(T, pol(a - w, R, 0.03)), Q = add(T, pol(a + w, R, 0.03)), m = add(T, pol(a, R * 0.42, 0.004));
      B.out(T, P, N, DM, M, ML); B.out(T, N, Q, M, ML, M); B.clump = 1; B.out(add(m, [0, 0.006, 0]), add(m, pol(a - 1.3, R * 0.3, 0.018)), add(m, pol(a, R * 0.16, 0.012)), L, L, L); B.clump = 0;
    }
  }
});
kind('dock', { s: 1.7, n: 5, set: [set('dock'), set('dock', 1)], reach: 34, sway: 0.02 }, (B, v, r) => {
  const n = 5 + (v & 1), a0 = r() * TAU; for (let i = 0; i < n; i++) { const l = 0.17 + 0.12 * r(); blade(B, pol(a0 + i / n * TAU, 0.02, 0.012), a0 + i / n * TAU + (r() - 0.5) * 0.4, l, l * 0.5, 0.03, 0.03 + 0.07 * r(), i & 1 ? M : ML, i & 1 ? DM : M); }
  if (v > 1) { B.mat = 0; const T = [0.03, 0.26 + 0.08 * r(), 0.02]; B.out([0.008, 0, 0], [-0.008, 0, 0], T, STEM, STEM, STEM); B.mat = 1; const q = add(T, [0, 0.075, 0]); B.out(add(T, [0.018, -0.02, 0]), add(T, [-0.018, -0.02, 0]), q, L, L, L); B.out(add(T, [0, -0.02, 0.018]), add(T, [0, -0.02, -0.018]), q, ML, ML, ML); }
});
kind('tuft', { s: 1.5, n: 7, place: 't', reach: 42, sway: 0.09, path: 0.55 }, (B, v, r) => {   // five to nine strips cut from one sheet, curled over the scissors
  const n = 5 + (v % 4), h0 = [0.24, 0.32, 0.4, 0.28, 0.46, 0.36, 0.2][v]; for (let i = 0; i < n; i++) { const a = i / n * TAU + (r() - 0.5) * 0.7, h = h0 * (0.6 + 0.6 * r()); curl(B, pol(a, 0.03 + 0.05 * r()), a, h, 0.05 + 0.03 * r(), 0.7 + 1.1 * r(), 2, i & 1 ? D : DM, i % 3 ? M : L); }
});
const petals = (n, f) => (B, v, r) => {   // a flower on a wire: n petals round a heart
  const k = 1 + (v % 3 === 2 ? 1 : 0) + (v === 4 ? 1 : 0); for (let q = 0; q < k; q++) { const a = r() * TAU, T = wire(B, q ? pol(q * 2.4 + r(), 0.13 + 0.07 * r()) : [0, 0, 0], a, 0.17 + 0.17 * r(), 0.02 + 0.05 * r(), q ? 0 : 2.2); f(B, T, n, r, a); } };
kind('daisy', { s: 1.6, n: 6, set: { home: [set('f.white')], ridge: [set('f.white'), set('f.sky')], terraces: [set('f.white'), set('f.lemon')], vista: [set('f.white'), set('f.lemon')], maple: [set('f.gold')], lanterns: [set('f.pink')], _: [set('f.white')] }, reach: 34, sway: 0.05 }, petals(7, (B, T, n, r) => {
  const R = 0.062 + 0.018 * r(), a0 = r() * TAU; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; B.out(T, add(T, pol(a - 0.36, R, 0.014)), add(T, pol(a + 0.30, R, 0.014)), M, i & 1 ? M : L, i & 1 ? M : L); } const y = [T[0], T[1] + 0.018, T[2]]; for (let i = 0; i < 2; i++) B.out(add(y, pol(a0 + i * 3.14, 0.024)), add(y, pol(a0 + 1.57 + i * 3.14, 0.024)), add(y, pol(a0 + 3.14 + i * 3.14, 0.024)), D, D, D); }));
kind('wheel', { s: 1.35, n: 6, set: { home: [set('f.pink'), set('f.vermilion'), set('f.lemon')], maple: [set('f.crimson')], wisteria: [set('f.lilac'), set('f.sky')], lanterns: [set('f.vermilion'), set('f.lilac')], _: [set('f.pink'), set('f.sky')] }, reach: 34, sway: 0.05 }, petals(5, (B, T, n, r, h) => {   // a pinwheel folded from one square
  const R = 0.085 + 0.02 * r(), k = 4 + (r() < 0.4 ? 1 : 0), F = pol(h, 0.6, 0.8), X = pol(h + 1.57, 1), Y = [F[1] * X[2], F[2] * X[0] - F[0] * X[2], -F[1] * X[0]], at = (a, q, z) => [T[0] + (X[0] * Math.cos(a) + Y[0] * Math.sin(a)) * q + F[0] * z, T[1] + (X[1] * Math.cos(a) + Y[1] * Math.sin(a)) * q + F[1] * z, T[2] + (X[2] * Math.cos(a) + Y[2] * Math.sin(a)) * q + F[2] * z];
  for (let i = 0; i < k; i++) { const a = i / k * TAU, w = TAU / k; B.out(at(0, 0, 0.01), at(a, R, 0), at(a + w * 0.55, R * 0.72, 0.03), M, M, M); B.out(at(0, 0, 0.014), at(a + w * 0.55, R * 0.72, 0.03), at(a + w * 0.3, R * 0.3, 0.035), L, L, L); } }));
kind('five', { s: 1.55, n: 6, set: { home: [set('f.sky'), set('f.pink')], wisteria: [set('f.lilac'), set('f.white')], ridge: [set('f.crimson')], pillars: [set('f.lilac'), set('f.crimson')], terraces: [set('f.sky')], moon: [set('f.gold'), set('f.white')], vista: [set('f.gold')], _: [set('f.sky'), set('f.lilac')] }, reach: 34, sway: 0.05 }, petals(5, (B, T, n, r) => {
  const R = 0.075 + 0.02 * r(), a0 = r() * TAU; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, t = add(T, pol(a, R, 0.012)), p = add(T, pol(a - 0.5, R * 0.72, 0.032)), q = add(T, pol(a + 0.5, R * 0.72, 0.032)); B.out(T, p, t, D, M, M); B.out(T, t, q, D, L, L); } }));
kind('umbel', { s: 1.35, n: 5, set: { _: [set('f.white'), set('f.lemon')], wisteria: [set('f.lilac'), set('f.white')], frost: [set('cold', 1)] }, reach: 36, sway: 0.07 }, (B, v, r) => {
  const a = r() * TAU, T = wire(B, [0, 0, 0], a, 0.28 + 0.14 * r(), 0.05, 2.4), n = 5 + (v & 1); for (let i = 0; i < n; i++) { const b = i / n * TAU, t = add(T, pol(b, 0.075 + 0.02 * r(), 0.055)); B.mat = 0; B.out(T, add(T, [0.006, 0, 0.006]), t, STEM, STEM, STEM); B.mat = 1; const s = 0.03 + 0.012 * r(); B.out(add(t, pol(b, s)), add(t, pol(b + 2.1, s)), add(t, pol(b + 4.2, s)), i & 1 ? M : L, L, L); B.out(add(t, pol(b + 1.05, s, 0.006)), add(t, pol(b + 3.14, s, 0.006)), add(t, pol(b + 5.2, s, 0.006)), L, L, L); } });
kind('petal', { s: 1.7, n: 7, set: { home: [set('petal')], wisteria: [set('petal', 1)], ridge: [set('petal', 2)], moon: [set('petal', 3)], maple: [set('petal', 3)], lanterns: [set('petal'), set('petal', 1)], frost: [set('petal', 4)], _: [set('petal')] }, reach: 30, hop: 1, lie: 1, path: 1 }, (B, v, r) => {   // petals that came down: flat, one corner up
  const n = 2 + (v % 3); for (let i = 0; i < n; i++) { const c = i ? pol(i * 2.3 + r() * 1.2, 0.12 + 0.2 * r(), 0.02) : [0, 0.02, 0]; blade(B, c, r() * TAU, 0.075 + 0.04 * r(), 0.07 + 0.02 * r(), 0.012, r() < 0.6 ? 0.045 : 0.012, i & 1 ? M : L, i & 1 ? ML : M); } });
kind('blossom', { s: 1.6, n: 5, set: { home: [set('petal')], ridge: [set('petal', 2)], wisteria: [set('petal', 1)], moon: [set('petal', 3)], lanterns: [set('petal', 2)], _: [set('petal')] }, reach: 32, hop: 0.7, path: 1 }, (B, v, r) => {   // a whole flower that fell on its face or its back
  const R = 0.085 + 0.03 * r(), t = pol(r() * TAU, 0.35); PK.flower(B.out, [0, 0.035, 0], [t[0], 1, t[2]], R, 5, 0.25 + 0.3 * r(), M, D, r() * TAU); });
kind('mleaf', { s: 1.3, n: 8, set: { _: [set('fall'), set('fall', 1), set('fall', 2), set('fall', 3)] }, reach: 38, hop: 0.8, lie: 1, path: 1 }, (B, v, r) => {   // a maple leaf, creased along the middle, some with a corner up
  flat(B, v < 5 ? PK.shape.maple() : PK.shape.maple5(), [0, 0.025, 0], r() * TAU, 0.24 + 0.14 * r(), v & 1 ? M : ML, { fold: v % 3 ? 0.14 : -0.16, tip: 0.12 + 0.3 * r() }); if (v > 5) flat(B, PK.shape.maple5(), pol(r() * TAU, 0.2, 0.05), r() * TAU, 0.2, D, { fold: 0.12, tip: 0.25 }); });
kind('gleaf', { s: 1.45, n: 5, set: { _: [set('fall', 4)] }, reach: 34, hop: 0.9, lie: 1, path: 1 }, (B, v, r) => { const k = 1 + (v & 1); for (let i = 0; i < k; i++) PK.fan(B.out, i ? pol(r() * TAU, 0.16, 0.03) : [0, 0.02, 0], pol(r() * TAU, 1, 0.08), [0.1, 1, 0.1], 0.13 + 0.04 * r(), 1.7, 4, [M, L], { pleat: 0.09 }); });
kind('bleaf', { s: 1.45, n: 6, set: { _: [set('sere'), set('sere', 1), set('sere', 2)] }, reach: 32, hop: 0.8, lie: 1, path: 1 }, (B, v, r) => { const n = 3 + (v % 3); for (let i = 0; i < n; i++) blade(B, i ? pol(i * 2.1 + r(), 0.1 + 0.16 * r(), 0.02) : [0, 0.03, 0], r() * TAU, 0.16 + 0.14 * r(), 0.035 + 0.02 * r(), 0.012, 0.04 * r(), i & 1 ? M : ML, i & 1 ? DM : M); });
kind('twig', { s: 1.4, n: 5, set: { _: [set('wood')], pillars: [set('wood'), set('wood', 1)], frost: [set('wood', 2)], mirror: [set('wood', 2)] }, reach: 38, path: 0.6 }, (B, v, r) => {   // a sheet rolled tight, a fork glued on
  const a = r() * TAU, l = 0.3 + 0.22 * r(), A = pol(a, -l, 0.025), Bq = pol(a + 0.16, l * 0.1, 0.06), E = pol(a, l, 0.03); PK.prism(B.out, [A, Bq, E], 0.026, 0.013, 3, M); if (v) PK.prism(B.out, [Bq, add(Bq, pol(a + (v & 1 ? 0.8 : -0.9), l * 0.6, 0.05))], 0.015, 0.007, 3, ML); });
kind('moss', { s: 1.6, n: 6, set: { _: [set('moss'), set('moss', 2)], ridge: [set('moss', 1), set('moss')], frost: [set('moss', 1)] }, reach: 38 }, (B, v, r) => {   // a torn cushion of two sheets, the rim fluffed up
  const m = 9, R = 0.22 + 0.16 * r(), ex = 0.7 + 0.3 * r(), a0 = r() * TAU, P = (i, q, y) => { const a = a0 + i / m * TAU, k = q * (0.84 + 0.3 * Math.sin(i * 2.39 + v)); return [Math.cos(a) * R * k, y, Math.sin(a) * R * k * ex]; };
  const T = [0, 0.075 + 0.03 * r(), 0]; for (let i = 0; i < m; i++) { const p = P(i, 1, 0.0), q = P(i + 1, 1, 0.0), u = P(i, 0.62, 0.052), w = P(i + 1, 0.62, 0.052); B.out(p, P(i + 0.5, 0.7, 0.06), q, D, M, DM); if (i % 2 === 0) B.out(T, u, w, L, ML, ML); else B.out(T, u, w, ML, M, M); } });
kind('cap', { s: 1.7, n: 6, set: { _: [set('cap'), set('cap', 1)], pillars: [set('cap', 1), set('cap', 2)], frost: [set('cap', 2)], moon: [set('cap', 2)] }, reach: 38 }, (B, v, r) => {
  const n = 1 + (v % 3); for (let i = 0; i < n; i++) { const c = i ? pol(i * 2.2 + r(), 0.10 + 0.04 * r()) : [0, 0, 0], h = (0.10 + 0.09 * r()) * (i ? 0.7 : 1), R = h * (0.62 + 0.3 * r()), T = [c[0] + (r() - 0.5) * 0.03, h, c[2]];
    B.mat = 0; PK.prism(B.out, [c, [T[0], h * 0.92, T[2]]], R * 0.24, R * 0.17, 3, SPOT); B.mat = 1; const m = 6; for (let k = 0; k < m; k++) { const a = k / m * TAU, b = (k + 1) / m * TAU, A = add(T, [0, R * 0.55, 0]); B.out(A, add(T, pol(b, R, -0.01)), add(T, pol(a, R, -0.01)), k & 1 ? M : ML, k & 1 ? M : ML, k & 1 ? M : ML); }
    B.mat = 0; const e = pol(r() * TAU, R * 0.45, R * 0.36), s = R * 0.17; B.out(add(T, add(e, [s, 0.004, 0])), add(T, add(e, [-s * 0.6, 0.008, s])), add(T, add(e, [-s * 0.6, 0.008, -s])), SPOT, SPOT, SPOT); B.mat = 1; } });
kind('acorn', { s: 1.7, n: 5, set: { _: [set('nut'), set('nut', 1)] }, reach: 26, path: 0.8 }, (B, v, r) => { const n = 1 + (v % 3); for (let i = 0; i < n; i++) { const c = i ? pol(i * 2 + r(), 0.10 + 0.05 * r(), 0.032) : [0, 0.032, 0], a = r() * TAU, R = 0.034 + 0.008 * r(), at = (t, q, h) => { const u = [Math.cos(a), 0, Math.sin(a)], w = [-u[2] * Math.cos(t), Math.sin(t), u[0] * Math.cos(t)]; return [c[0] + u[0] * h + w[0] * q, c[1] + w[1] * q, c[2] + u[2] * h + w[2] * q]; };
  for (let k = 0; k < 4; k++) { const t = k / 4 * TAU, s = (k + 1) / 4 * TAU; B.out(at(t, R, 0), at(s, R, 0), at(0, 0, R * 2.1), k & 1 ? M : ML, k & 1 ? M : ML, L); B.out(at(t, R * 1.2, 0), at(s, R * 1.2, 0), at(0, 0, -R * 0.8), D, D, D); } } });
kind('cone', { s: 1.4, n: 5, set: { _: [set('nut'), set('wood')] }, reach: 30, path: 0.8 }, (B, v, r) => { const h = 0.13 + 0.06 * r(), t = pol(r() * TAU, v > 2 ? 0.05 : 0); for (let q = 0; q < 3; q++) { const y = h * (0.05 + q * 0.27), R = h * (0.44 - 0.12 * q), m = 5; for (let k = 0; k < m; k++) { const a = (k + q * 0.5) / m * TAU, b = a + TAU / m; B.out([t[0] * q, y + h * 0.42, t[2] * q], add([t[0] * q, y, t[2] * q], pol(b, R)), add([t[0] * q, y, t[2] * q], pol(a, R)), q === 2 ? L : k & 1 ? M : DM, k & 1 ? M : DM, k & 1 ? M : D); } } });
kind('feather', { s: 1.4, n: 6, set: { _: [set('plume'), set('plume', 1), set('plume', 2)] }, reach: 34, hop: 1, lie: 1, path: 1 }, (B, v, r) => { const a = r() * TAU, l = 0.26 + 0.12 * r(), w = 0.055 + 0.02 * r(); for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 3; i++) { const u = 0.14 + i * 0.27, A = pol(a, l * u, 0.02 + 0.10 * u * u), E = pol(a, l * Math.min(1, u + 0.36), 0.02 + 0.10 * (u + 0.33) * (u + 0.33)), S = pol(a + s * 1.57, w * (1 - i * 0.18), 0); B.out(A, add(pol(a, l * (u + 0.20), 0.03 + 0.10 * u * u), S), E, i === 2 ? D : s > 0 ? L : M, i === 2 ? D : s > 0 ? L : M, i === 2 ? D : s > 0 ? L : M); }
  B.mat = 0; B.out([0, 0.02, 0], pol(a + 0.1, l * 0.2, 0.024), pol(a - 0.1, l * 0.2, 0.024), WHITE, WHITE, WHITE); B.mat = 1; });
kind('scrap', { s: 1.45, n: 7, set: { _: [set('print'), set('print', 1), set('print', 2)] }, reach: 34, hop: 1, lie: 1, path: 1 }, (B, v, r) => {   // a torn piece of printed letter paper
  const a = r() * TAU, w = 0.10 + 0.05 * r(), l = 0.13 + 0.08 * r(), X = pol(a, 1), Z = pol(a + 1.57, 1), at = (x, z, y) => [X[0] * x + Z[0] * z, y, X[2] * x + Z[2] * z], t = 0.05 + 0.07 * r();
  const P = at(-w, -l, 0.02), Q = at(w, -l * 0.86, 0.025), R = at(w * 0.86, l * 0.8, 0.03), S = at(-w * 0.8, l, t), m1 = at(0.02, l * 0.35, 0.028); B.out(P, Q, m1, M, M, M); B.out(Q, R, m1, M, M, L); B.out(R, S, m1, L, L, L); B.out(S, P, m1, M, M, L);
  const y = 0.034; for (let i = 0; i < 2; i++) { const z = -l * (0.55 - i * 0.42), e = w * (0.6 - 0.25 * i); B.out(at(-w * 0.62, z, y), at(e, z, y), at(e, z + 0.016, y), D, D, D); B.out(at(-w * 0.62, z, y), at(e, z + 0.016, y), at(-w * 0.62, z + 0.016, y), D, D, D); } });
kind('slip', { s: 1.45, n: 5, set: { _: [set('print', 3), set('print', 1)] }, reach: 38, hop: 0.6, lie: 1, path: 1 }, (B, v, r) => {   // a wish slip that came off its string · a fan somebody dropped
  if (v > 2) { PK.fan(B.out, [0, 0.02, 0], pol(r() * TAU, 1, 0.05), [0.12, 1, 0.05], 0.27, 2.3, 6, [M, L], { pleat: 0.07 }); return; }
  const a = r() * TAU, X = pol(a, 1), Z = pol(a + 1.57, 1), at = (x, z, y) => [X[0] * x + Z[0] * z, y, X[2] * x + Z[2] * z], l = 0.2, w = 0.05; B.out(at(-w, -l, 0.02), at(w, -l, 0.02), at(w, l * 0.3, 0.03), M, M, M); B.out(at(-w, -l, 0.02), at(w, l * 0.3, 0.03), at(-w, l * 0.3, 0.03), M, M, M); B.out(at(-w, l * 0.3, 0.03), at(w, l * 0.3, 0.03), at(w, l, 0.09), M, M, L); B.out(at(-w, l * 0.3, 0.03), at(w, l, 0.09), at(-w, l, 0.09), M, L, L);
  B.mat = 0; B.out(at(0, l, 0.09), at(0.012, l, 0.09), at(0.09, l * 1.7, 0.02), RED, RED, RED); B.out(at(0, l, 0.09), at(0.012, l, 0.09), at(-0.05, l * 1.8, 0.02), RED, RED, RED); B.mat = 1; });
kind('chip', { s: 1.4, n: 6, place: 'k', reach: 38, path: 0.8 }, (B, v, r) => { const n = 2 + (v % 2); for (let i = 0; i < n; i++) { const c = i ? pol(i * 2.2 + r(), 0.16 + 0.1 * r()) : [0, 0, 0], s = (0.16 - 0.03 * i) * (0.8 + 0.5 * r()), h = 0.045 + 0.05 * r(), a = r() * TAU, P = [0, 1, 2, 3].map((k) => add(c, pol(a + k * 1.45 + r() * 0.5, s * (0.6 + 0.5 * r()), h))); const g = (p) => [p[0] * 1, -0.01, p[2] * 1];   // flat splinters of card, a pale face up
  B.out(P[0], P[1], P[2], L, L, L); B.out(P[0], P[2], P[3], ML, ML, ML); for (let k = 0; k < 3; k++) { B.out(P[k], P[k + 1], g(P[k]), k & 1 ? D : M, k & 1 ? D : M, D); } } });
kind('thyme', { s: 1.6, n: 5, set: { _: [set('moss', 2), set('moss')] }, reach: 36 }, (B, v, r) => { const R = 0.17 + 0.08 * r(), m = 7; for (let i = 0; i < m; i++) { const a = i / m * TAU, b = (i + 1) / m * TAU; B.out([0, 0.07, 0], pol(b, R * (0.86 + 0.2 * (i & 1)), 0), pol(a, R * (0.86 + 0.2 * (i & 1)), 0), ML, i & 1 ? M : DM, i & 1 ? M : DM); } B.mat = 0; const F = C.lin(C.LEAF.flower[v & 1 ? 'lilac' : 'crimson'][1]), G = C.lin(C.LEAF.flower[v & 1 ? 'lilac' : 'pink'][2]); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = R * 0.85 * Math.sqrt((i + 0.5) / 9), p = pol(a, q, 0.09 - 0.05 * q / R), s = 0.022; B.out(add(p, [s, 0, 0]), add(p, [-s * 0.6, 0.004, s]), add(p, [-s * 0.6, 0.004, -s]), i & 1 ? F : G, i & 1 ? F : G, i & 1 ? F : G); } B.mat = 1; });
kind('frond', { s: 1.5, n: 5, set: { _: [set('clover', 1), set('dock', 1)], maple: [set('sere', 1), set('sere')] }, reach: 38, sway: 0.05 }, (B, v, r) => { const a = r() * TAU, l = 0.36 + 0.2 * r(), q = (t) => pol(a, l * Math.sin(t * 1.35) * 0.75, l * (0.86 * Math.sin(t * 2.0))); for (let i = 0; i < 6; i++) { const t = 0.16 + i * 0.13, p = q(t), w = 0.15 * (1.05 - t); for (let s = -1; s <= 1; s += 2) { const e = add(p, pol(a + s * 1.2, w, 0.02)); B.out(p, e, q(t + 0.12), i & 1 ? M : ML, L, M); } } B.mat = 0; B.out([0.008, 0, 0], [-0.008, 0, 0.004], q(0.5), STEM, STEM, STEM); B.mat = 1; });
kind('straw', { s: 1.5, n: 5, set: { _: [set('straw'), set('straw', 1)] }, reach: 32, hop: 0.6, lie: 1, path: 1 }, (B, v, r) => { const a0 = r() * TAU, n = 4; for (let i = 0; i < n; i++) { const a = a0 + (r() - 0.5) * 1.5, c = pol(r() * TAU, 0.07, 0.015 + i * 0.012), E = pol(a, 0.2 + 0.12 * r(), 0.01), s = pol(a + 1.57, 0.011), A = add(c, [-E[0], 0, -E[2]]), Z = add(c, E); B.out(add(A, s), add(A, [-s[0], 0, -s[2]]), add(Z, s), i & 1 ? M : L, i & 1 ? M : L, L); B.out(add(A, [-s[0], 0, -s[2]]), add(Z, [-s[0], 0, -s[2]]), add(Z, s), i & 1 ? M : L, L, L); } });
kind('clod', { s: 1.45, n: 5, set: { _: [set('clod'), set('clod', 1)] }, reach: 34 }, (B, v, r) => { stone(B, [0, 0, 0], 0.13 + 0.06 * r(), 0.08, 0.11, 4, r); if (v & 1) stone(B, pol(r() * TAU, 0.24), 0.07, 0.05, 0.06, 4, r); });
kind('weed', { s: 1.5, n: 6, set: { _: [set('clover'), set('dock'), set('clover', 2)] }, reach: 26, min: 0.55, path: 1 }, (B, v, r) => { const n = 4 + (v % 3), a0 = r() * TAU; for (let i = 0; i < n; i++) blade(B, [0, 0.01, 0], a0 + i / n * TAU + r() * 0.4, 0.075 + 0.06 * r(), 0.035, 0.012, 0.03 + 0.05 * r(), i & 1 ? M : ML, i & 1 ? DM : M); });
kind('salt', { s: 1.6, n: 7, set: { _: [set('salt'), set('salt', 1)] }, reach: 42, path: 1 }, (B, v, r) => {   // cubes folded from white card, grown into each other
  const n = 1 + (v % 4); for (let i = 0; i < n; i++) { const s = (i ? 0.6 : 1) * (0.10 + 0.06 * r()), a = r() * TAU, c = i ? pol(i * 2 + r(), 0.13 + 0.03 * i, -0.02) : [0, -0.02, 0], tl = i & 1 ? 0.3 : 0.06, X = pol(a, s, tl * s), Z = pol(a + 1.57, s, -tl * 0.4 * s), Y = [-tl * s * 0.8, s * 1.7, tl * s * 0.4], q = (x, y, z) => [c[0] + X[0] * x + Y[0] * y + Z[0] * z, c[1] + X[1] * x + Y[1] * y + Z[1] * z, c[2] + X[2] * x + Y[2] * y + Z[2] * z], f = (A, Bq, Cq, Dq, k) => { B.out(A, Bq, Cq, k, k, k); B.out(A, Cq, Dq, k, k, k); };
    f(q(-1, 1, -1), q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), L); f(q(-1, 0, -1), q(-1, 1, -1), q(1, 1, -1), q(1, 0, -1), M); f(q(1, 0, -1), q(1, 1, -1), q(1, 1, 1), q(1, 0, 1), D); f(q(1, 0, 1), q(1, 1, 1), q(-1, 1, 1), q(-1, 0, 1), ML); f(q(-1, 0, 1), q(-1, 1, 1), q(-1, 1, -1), q(-1, 0, -1), DM); } });
kind('flake', { s: 1.9, n: 6, set: { _: [set('ice'), set('ice', 1), set('ice', 2)] }, reach: 36, hop: 0.9, lie: 1, path: 1 }, (B, v, r) => { const R = 0.11 + 0.06 * r(), t = 0.03 + 0.10 * r(), b = r() * TAU, y = (p) => [p[0], 0.014 + (p[0] * Math.cos(b) + p[2] * Math.sin(b)) * t + R * t, p[2]]; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; B.out([0, 0.014 + R * t, 0], y(pol(a - 0.16, R * 0.55)), y(pol(a, R)), i & 1 ? M : L, L, L); B.out([0, 0.014 + R * t, 0], y(pol(a, R)), y(pol(a + 0.16, R * 0.55)), M, L, L); const p = pol(a, R * 0.62); B.out(y(p), y(add(p, pol(a + 0.95, R * 0.34))), y(add(p, pol(a - 0.95, R * 0.34))), L, L, L); } });
kind('ice', { s: 1.8, n: 6, set: { _: [set('ice'), set('ice', 1), set('ice', 2)] }, reach: 40, path: 1 }, (B, v, r) => { const n = 2 + (v % 3); for (let i = 0; i < n; i++) { const c = i ? pol(i * 2.1 + r(), 0.10 + 0.06 * r()) : [0, 0, 0], h = (0.12 + 0.16 * r()) * (i ? 0.65 : 1), w = 0.045 + 0.03 * r(), T = add(c, pol(r() * TAU, h * 0.4, h)), a = r() * TAU, P = [0, 1, 2, 3].map((k) => add(c, pol(a + k * 1.57, w, -0.01))); for (let k = 0; k < 4; k++) B.out(P[k], T, P[(k + 1) % 4], [D, M, L, ML][k], L, [D, M, L, ML][k]); } });
kind('stalk', { s: 1.6, n: 5, set: { _: [set('cold'), set('straw')], frost: [set('cold', 1), set('cold')], moon: [set('salt')] }, reach: 38, sway: 0.08 }, (B, v, r) => { const n = 4 + (v % 3); for (let i = 0; i < n; i++) { const a = r() * TAU, h = 0.22 + 0.24 * r(), c = pol(r() * TAU, 0.05), T = add(c, pol(a, h * 0.3, h)), s = pol(a + 1.57, 0.011); B.out(add(c, s), add(c, [-s[0], 0, -s[2]]), T, D, D, M); if (i % 2 === 0) { const e = add(T, pol(a, 0.05, 0.06)); B.out(add(T, pol(a + 1.57, 0.024)), add(T, pol(a - 1.57, 0.024)), e, L, L, L); B.out(add(T, [0, -0.01, 0]), add(T, pol(a, 0.03, 0.05)), e, ML, ML, ML); } } });
kind('puff', { s: 1.6, n: 5, set: { _: [set('petal', 4), set('salt')] }, reach: 36, sway: 0.05, path: 1 }, (B, v, r) => { const k = 1 + (v & 1); for (let q = 0; q < k; q++) { const a = r() * TAU, T = wire(B, q ? pol(r() * TAU, 0.12) : [0, 0, 0], a, 0.22 + 0.12 * r(), 0.03, 2), R = 0.055 + 0.015 * r(); for (let i = 0; i < 7; i++) { const b = i * 2.4, y = 1 - i / 3.2, s = Math.sqrt(Math.max(0, 1 - y * y)), p = add(T, [Math.cos(b) * s * R, y * R + R * 0.7, Math.sin(b) * s * R]), o = 0.02; B.out(add(T, [0, R * 0.7, 0]), add(p, pol(b + 1.57, o)), add(p, pol(b - 1.57, o)), D, i & 1 ? L : M, L); } } });
kind('plume', { s: 1.5, n: 5, set: { _: [set('salt'), set('petal', 4)], vista: [set('petal', 4), set('straw')] }, reach: 42, sway: 0.12, path: 1 }, (B, v, r) => { const n = 3 + (v % 2); for (let i = 0; i < n; i++) { const a = r() * TAU, h = 0.4 + 0.22 * r(), c = pol(r() * TAU, 0.05), T = add(c, pol(a, h * 0.22, h)); B.mat = 0; const s = pol(a + 1.57, 0.01); B.out(add(c, s), add(c, [-s[0], 0, -s[2]]), T, STEM, STEM, GREEN); B.mat = 1; for (let k = -1; k <= 1; k++) B.out(add(T, pol(a, -0.03, -0.12)), add(T, pol(a + k * 0.7, 0.07, 0.03)), add(T, pol(a + k * 0.5, 0.16, 0.10 - 0.02 * Math.abs(k))), k ? M : L, L, L); } });
kind('ripple', { s: 2.2, n: 5, place: 'b', reach: 34, lie: 1 }, (B, v, r) => { const a = r() * 0.5, l = 0.3 + 0.2 * r(), n = 4; let P = null; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, w = 0.05 * (1 - u * u) + 0.012, x = u * l, z = 0.07 * Math.sin(u * 2 + v), p = [x, 0.005, z - w], q = [x, 0.045 * (1 - u * u) + 0.012, z], s = [x, 0.005, z + w * 0.7]; if (P) { B.out(P[0], q, p, M, L, M); B.out(P[0], P[1], q, M, L, L); if (i !== 1 && i !== n) B.out(P[1], P[2], s, D, D, D); } P = [p, q, s]; } });
kind('shell', { s: 1.7, n: 6, set: { _: [set('shell'), set('shell', 1), set('shell', 2)] }, reach: 32, path: 1 }, (B, v, r) => { const n = 1 + (v % 2); for (let i = 0; i < n; i++) PK.fan(B.out, i ? pol(r() * TAU, 0.14, 0.02) : [0, 0.015, 0], pol(r() * TAU, 1, 0.22), [0, 1, 0.1], 0.075 + 0.035 * r(), 2.1, 3 + (v % 2), [M, L], { pleat: 0.16, bowl: 0.12 }); });

// ================================================================== what belongs where. A line: weight | kind:least-most:spread (m)[:scale] … ; @ = the leaf of the nearest tree
const SETS = {
  home: { leaf: 'petal',
    open: ['3|tuft:1-2:.35 clover:2-4:.6 daisy:1-3:.7', '3|clover:3-6:.7 petal:1-3:1', '2|dock:1-2:.5 tuft:1-1:.4 pebble:1-2:.7', '2|daisy:3-6:.75 clover:1-2:.5', '2|wheel:2-4:.6 tuft:1-2:.4', '2|five:3-5:.6 clover:1-2:.5', '1|feather:1-1:.2 clover:1-3:.6', '1|umbel:2-3:.5 dock:1-1:.4', '1|scrap:1-1:.1 clover:1-2:.6'],
    rim: ['4|pebble:2-4:.5 tuft:1-2:.5', '2|tuft:2-3:.55 daisy:1-3:.6', '2|pebble:1-2:.35 clover:2-3:.6 @:1-2:.8', '1|dock:1-2:.4 pebble:1-3:.6'],
    foot: ['3|@:3-6:1.1 tuft:1-2:.6 pebble:1-2:.7', '3|moss:1-2:.5 cap:1-2:.55 @:2-3:1', '2|twig:1-2:.6 clover:2-3:.7 @:2-4:1', '1|acorn:1-2:.5 moss:1-1:.3 @:2-3:.9'],
    shore: ['3|pebble:2-5:.7 shell:1-2:.7', '2|twig:1-1:.2:1.2 pebble:1-3:.7', '2|pebble:3-5:.8', '1|shell:2-3:.6 feather:1-1:.4'],
    stone: ['2|pebble:2-3:.6 moss:1-2:.5', '2|tuft:1-3:.6 moss:1-1:.4', '1|cap:1-2:.4 clover:2-3:.6'], pave: ['3|weed:1-3:.6', '2|@:2-3:.9', '1|weed:1-1:.2 pebble:1-1:.4:.7'], card: ['2|pebble:1-3:.6 thyme:1-1:.4', '1|moss:1-2:.5'] },
  pillars: { leaf: 'bleaf',
    open: ['3|thyme:1-3:.6 chip:1-2:.7', '2|tuft:1-3:.5 five:2-3:.6', '2|chip:1-3:.7 pebble:1-2:.6', '1|twig:1-1:.2 thyme:1-2:.6', '1|five:3-5:.6 tuft:1-1:.4'],
    rim: ['3|chip:2-3:.6 thyme:1-1:.5', '2|pebble:2-4:.5 tuft:1-1:.4'], foot: ['3|twig:1-2:.6 cone:1-2:.7 @:1-2:.9', '2|cap:1-3:.6 moss:1-1:.4', '1|chip:1-2:.6 cone:1-2:.6'], shore: ['2|pebble:2-4:.6', '1|chip:2-3:.7'],
    stone: ['3|chip:2-4:.8 pebble:1-2:.6', '2|thyme:1-2:.6 chip:1-2:.6'], pave: ['2|weed:1-2:.5', '1|chip:1-1:.3:.7'], card: ['3|chip:2-3:.7 pebble:1-2:.6', '2|thyme:1-2:.6 pebble:1-1:.4'] },
  ridge: { leaf: 'cone',
    open: ['3|moss:1-3:.7 frond:1-2:.6', '2|frond:2-3:.6 clover:1-2:.5', '2|moss:1-2:.5 cap:1-3:.6', '2|blossom:1-3:.9 moss:1-1:.4', '1|daisy:2-4:.6 moss:1-1:.4', '1|feather:1-1:.2 moss:1-2:.6'],
    rim: ['3|pebble:2-4:.5 moss:1-2:.5', '2|frond:1-3:.6 pebble:1-2:.5'], foot: ['4|moss:2-3:.7 cap:1-2:.6 @:1-2:.8', '3|@:2-3:.9 twig:1-2:.6 frond:1-1:.5', '1|petal:3-5:1 blossom:1-3:.9'], shore: ['2|pebble:2-5:.7', '2|moss:1-2:.5 pebble:1-3:.6'],
    stone: ['3|moss:2-3:.7 frond:1-1:.5', '2|cap:1-3:.6 moss:1-2:.5'], pave: ['2|weed:1-3:.6', '1|moss:1-1:.2:.6'], card: ['3|moss:1-3:.7', '1|pebble:1-3:.6'] },
  maple: { leaf: 'mleaf',
    open: ['4|mleaf:4-7:.9 mleaf:1-2:.7:1.35', '3|mleaf:3-6:.8:.8 tuft:1-2:.5', '2|gleaf:2-4:.8 mleaf:2-4:.8', '1|acorn:1-2:.5 mleaf:3-5:.8', '1|cap:1-3:.6 mleaf:2-4:.8', '1|twig:1-1:.2 mleaf:3-6:.9'],
    rim: ['4|mleaf:4-7:1 pebble:1-2:.6', '2|pebble:2-3:.5 tuft:1-2:.5 mleaf:2-4:.8'], foot: ['5|mleaf:7-11:1.3', '2|@:4-6:1.1 acorn:1-2:.6 cap:1-2:.6', '1|twig:1-2:.7 @:3-5:1'], shore: ['3|pebble:2-4:.7 mleaf:1-3:.9', '1|twig:1-1:.2 pebble:1-3:.7'],
    stone: ['3|mleaf:3-5:1 pebble:1-2:.6', '1|cap:1-3:.6 mleaf:1-2:.7'], pave: ['4|mleaf:2-4:1', '1|weed:1-2:.5'], card: ['3|mleaf:2-4:.9 pebble:1-1:.4', '1|pebble:1-3:.6'] },
  wisteria: { leaf: 'petal',
    open: ['3|petal:3-6:1 clover:1-2:.6', '2|five:2-4:.6 clover:2-3:.6', '2|blossom:1-3:.8 petal:2-4:1', '1|umbel:2-3:.6 tuft:1-1:.4', '1|dock:1-2:.5 petal:1-3:.8', '1|wheel:2-4:.6 clover:1-2:.5'],
    rim: ['3|petal:3-5:1 pebble:1-3:.6', '2|pebble:2-4:.5 tuft:1-2:.5'], foot: ['5|petal:5-8:1.3 blossom:1-2:.9', '2|acorn:1-3:.6:1.3 @:3-5:1', '1|moss:1-2:.6 @:2-4:1'], shore: ['3|pebble:2-4:.7 petal:1-3:.9', '1|shell:1-2:.6 pebble:1-2:.6'],
    stone: ['2|moss:1-2:.6 petal:2-3:.9', '2|pebble:2-3:.6 five:1-3:.6'], pave: ['3|petal:2-5:1', '1|weed:1-3:.6'], card: ['2|pebble:1-3:.6 petal:1-3:.8', '1|moss:1-2:.6'] },
  terraces: { leaf: 'bleaf',
    open: ['3|straw:1-3:.7 clover:1-2:.6', '2|dock:1-2:.5 clod:1-2:.6', '2|tuft:1-3:.5 five:1-3:.6', '2|daisy:2-4:.7 clover:1-2:.5', '1|umbel:1-3:.5 dock:1-1:.4', '1|feather:1-1:.2 straw:1-1:.5'],
    rim: ['3|clod:1-3:.6 tuft:1-2:.5', '2|pebble:2-3:.5 straw:1-2:.6'], foot: ['3|@:2-4:.9 twig:1-1:.5 tuft:1-2:.6', '1|cone:1-3:.7 moss:1-1:.5'], shore: ['3|clod:1-3:.6 straw:1-2:.6', '1|pebble:2-3:.6'], bund: ['3|straw:1-2:.5 clod:1-1:.4', '2|tuft:1-1:.3 dock:1-1:.4', '1|five:1-2:.4'],
    stone: ['2|pebble:1-3:.6 tuft:1-2:.5'], pave: ['2|straw:1-2:.6', '1|weed:1-2:.5'], card: ['2|clod:1-3:.6', '1|pebble:1-2:.6'] },
  lanterns: { leaf: 'gleaf',
    open: ['3|scrap:1-1:.2 tuft:1-2:.5 clover:1-2:.6', '2|slip:1-1:.2 clover:2-3:.6', '2|wheel:2-3:.6 dock:1-1:.4', '2|gleaf:2-4:.9'], rim: ['3|tuft:1-3:.5 pebble:1-3:.6', '2|scrap:1-1:.3 dock:1-2:.5', '1|slip:1-1:.2 weed:1-2:.5'], foot: ['3|@:3-6:1.1 tuft:1-1:.5', '1|slip:1-1:.5 @:2-3:.9'], shore: ['2|pebble:2-4:.7'],
    stone: ['2|weed:1-3:.6 pebble:1-2:.6'], pave: ['5|weed:1-3:.7', '2|scrap:1-1:.4 weed:1-1:.6', '1|slip:1-1:.4', '1|petal:1-3:.9', '1|straw:1-1:.4'], card: ['1|pebble:1-3:.6 weed:1-2:.6'] },
  mirror: { leaf: 'shell', any: ['4|salt:1-3:.7', '3|salt:2-4:.8 pebble:1-1:.7', '1|shell:1-2:.6 salt:1-1:.4', '1|feather:1-1:.2', '1|twig:1-1:.2:1.2 salt:1-2:.7'], shore: ['4|salt:2-4:.8', '2|shell:1-3:.7 salt:1-2:.6'], rim: ['3|salt:2-4:.7'], pave: ['1|salt:1-1:.3:.6'] },
  frost: { leaf: 'flake', any: ['3|flake:2-4:.9 ice:1-1:.5', '2|ice:2-3:.6:1.2 flake:1-1:.7', '2|stalk:1-3:.5 flake:1-2:.7', '1|feather:1-1:.2 flake:1-3:.8', '1|pebble:1-3:.6 ice:1-1:.5'], shore: ['3|ice:2-4:.8 pebble:1-2:.6', '1|flake:2-3:.8'], rim: ['3|pebble:1-3:.6 ice:1-2:.6', '2|stalk:1-2:.5 pebble:1-2:.5'], pave: ['2|flake:1-2:.7', '1|ice:1-1:.4:.7'], foot: ['3|flake:2-4:1 twig:1-1:.5', '2|cap:1-2:.5 stalk:1-2:.6'] },
  vista: { leaf: 'bleaf',
    open: ['3|puff:2-4:.7 tuft:1-1:.4', '2|plume:1-3:.6', '2|daisy:2-5:.7 clover:1-2:.5', '1|five:3-5:.6', '1|feather:1-2:.6 puff:1-1:.4'], rim: ['3|pebble:2-4:.5 plume:1-1:.4', '2|tuft:1-2:.5 puff:1-2:.6'], foot: ['2|@:2-4:.9 cone:1-2:.6', '1|moss:1-2:.6'], stone: ['2|pebble:2-3:.6 plume:1-2:.6'], pave: ['4|weed:2-4:.8', '2|plume:1-2:.7 puff:1-2:.6', '2|gleaf:2-3:1 weed:1-1:.4', '1|feather:1-2:.6 weed:1-2:.5', '1|slip:1-1:.4 plume:1-1:.6'], card: ['2|pebble:1-3:.6 thyme:1-1:.5'], shore: ['2|pebble:2-4:.6'] },
  moon: { leaf: 'petal',
    open: ['3|petal:3-5:1 ripple:1-2:.8', '3|ripple:1-3:.9', '2|five:2-4:.6 petal:1-3:.9', '1|plume:1-2:.5 ripple:1-1:.5', '1|blossom:1-3:.8'], rim: ['3|pebble:1-3:.5 petal:2-3:.9', '1|ripple:1-2:.7'], foot: ['5|petal:6-10:1.6 blossom:1-3:1.1', '1|cap:1-2:.5 petal:3-5:1'], shore: ['2|pebble:2-3:.6'], stone: ['2|pebble:1-3:.6 petal:1-3:.8'], pave: ['3|petal:3-5:1.1', '1|weed:1-3:.6', '1|blossom:1-2:.7 petal:1-2:.9', '1|plume:1-2:.6'], card: ['2|ripple:1-3:.8', '2|pebble:1-3:.6', '1|petal:2-4:1'] },
};
const LUSH = { maple: 1.8, frost: 1.9, mirror: 0.42, vista: 1.6, moon: 1.4, wisteria: 1.2, ridge: 1.1, terraces: 1.6 };   // how thickly it lies there
const TREELEAF = { maple: 'mleaf', ginkgo: 'gleaf', sakura: 'petal', bamboo: 'bleaf', willow: 'bleaf', cedar: 'cone', pine: 'cone', birch: 'gleaf', wisteria: 'petal', wistveil: 'petal', wistdrape: 'petal', cassia: 'petal', osmanthus: 'petal', rimebirch: 'flake' };
for (const id in SETS) for (const k in SETS[id]) if (k !== 'leaf') {
  let tot = 0; const L = SETS[id][k].map((s) => { const [w, list] = s.split('|'); tot += +w; return { w: +w, items: list.split(' ').map((q) => { const [kd, n, sp, sc] = q.split(':'), [a, b] = n.split('-').map(Number); return { kd, a, b, sp: +sp, sc: sc ? +sc : 1 }; }) }; }); L.tot = tot; SETS[id][k] = L;
}

// ================================================================== facets → texture
/** Every individual of every kind built once: its facets one after another in `data`; where[kind][v] = [first facet, facets]. Cut edges (an edge only one facet has) as in flora.js. */
function buildAll() {
  const F = [], where = [];
  for (const nm of NAMES) {
    const kd = KIND[nm], w = [];
    for (let v = 0; v < kd.n; v++) {
      const B = K.builder('litter.' + nm, v, 0); B.mat = kd.place ? 2 : 1; B.thin = 0.3; kd.build(B, v, B.rnd('f'));
      const edges = new Map(), q = (p) => Math.round(p[0] * 700) + ',' + Math.round(p[1] * 700) + ',' + Math.round(p[2] * 700), first = F.length; let H = 0.05;
      for (const t of B.tri) { t.k = [0, 1, 2].map((i) => { const a = q(t.p[i]), b = q(t.p[(i + 1) % 3]); return a < b ? a + '|' + b : b + '|' + a; }); for (const e of t.k) edges.set(e, (edges.get(e) || 0) + 1); for (const p of t.p) H = Math.max(H, p[1]); }
      for (const t of B.tri) {
        const uv = facetUV(t.n), Q = t.p.map(uv), cut = [];
        if (!t.cl) for (let k = 0; k < 3; k++) if (edges.get(t.k[k]) === 1) { const a = Q[k], b = Q[(k + 1) % 3], c = Q[(k + 2) % 3], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.012) continue; let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; if ((c[0] - a[0]) * nx + (c[1] - a[1]) * ny < 0) { nx = -nx; ny = -ny; } cut.push([l, nx, ny, nx * a[0] + ny * a[1]]); }
        cut.sort((a, b) => b[0] - a[0]);
        const o = []; for (let k = 0; k < 3; k++) o.push(t.p[k][0], t.p[k][1], t.p[k][2], Math.round(MA.clamp(t.ao[k], 0, 1) * 63) + 0.96 * MA.clamp(t.p[k][1] / H, 0, 1));
        o.push(t.c[0], t.c[1], t.c[2], t.mat, t.n[0], t.n[1], t.n[2], t.th);
        for (let k = 0; k < 2; k++) o.push(...(cut[k] ? cut[k].slice(1) : [0, 0, -1000]), 0);
        o.push(kd.reach || 34, kd.hop || 0, kd.sway || 0, kd.lie ? 1 : 0); F.push(o);
      }
      w.push([first, F.length - first]);
    }
    where.push(w);
  }
  const rows = SETROW + Math.ceil(F.length * 8 / TEXW), data = new Float32Array(rows * TEXW * 4);
  PAPERS.forEach((s, i) => s.forEach((c, j) => data.set(C.lin(c), (i * 3 + j) * 4)));
  F.forEach((o, i) => data.set(o, (SETROW * TEXW + i * 8) * 4));
  return { data, rows, where, n: F.length };
}
/** The facet's own axes, the formula of wbPaperUV (chunk paper). */
function facetUV(n) {
  const a = Math.abs(n[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0]; let tx = a[1] * n[2] - a[2] * n[1], ty = a[2] * n[0] - a[0] * n[2], tz = a[0] * n[1] - a[1] * n[0]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
  const bx = n[1] * tz - n[2] * ty, by = n[2] * tx - n[0] * tz, bz = n[0] * ty - n[1] * tx; return (p) => [p[0] * tx + p[1] * ty + p[2] * tz, p[0] * bx + p[1] * by + p[2] * bz];
}

// ================================================================== shaders
const VS = `
#include <frame>
#include <textures>
#include <florawind>
#include <floratrail>
#ifndef SHADOW
#include <lighting>
#include <fog>
#endif
layout(location=0) in vec4 aPos;    // facet of the patch, corner
layout(location=4) in vec4 iA;      // x y z rot
layout(location=5) in vec4 iB;      // scale · first facet · how many of this patch · seed
layout(location=6) in vec4 iC;      // slope of the ground x z · the place's paper (24 bit) · paper set
uniform highp sampler2D uLit;       // row 0 the papers, three texels a set; then 8 texels a facet: three corners (w: shade in the fold + height), paper, normal, two cut edges, how it behaves
uniform vec4 uLitter;               // x reach by tier · y the corner that is lit · z width of the cut edge (m)
#ifndef SHADOW
flat out vec3 vLit; flat out vec3 vPale; flat out vec3 vFogI; flat out vec3 vNo; flat out vec3 vE0; flat out vec3 vE1; flat out float vS;
centroid out vec4 vObj;
#endif
vec4 facet(int i) { return texelFetch(uLit, ivec2(i & 255, i >> 8), 0); }
vec3 wbUn24(float f) { vec3 c = vec3(floor(f / 65536.0), mod(floor(f / 256.0), 256.0), mod(f, 256.0)) / 255.0; return c * c; }
void main() {
#ifndef SHADOW
  vLit = vPale = vFogI = vNo = vE0 = vE1 = vec3(0.0); vS = 1.0; vObj = vec4(0.0);
#endif
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (aPos.x >= iB.z - 0.5) return;
  int base = 256 + (int(iB.y + 0.5) + int(aPos.x + 0.5)) * 8, cn = int(aPos.y + 0.5);
  vec4 q = facet(base + cn), h = facet(base + 7);
  float d = length(uCamPos.xyz - iA.xyz), R = h.x * uLitter.x * (0.86 + 0.14 * fract(iB.w * 7.7)), u = clamp((R - d) / (R * 0.2), 0.0, 1.0);
  if (u <= 0.0) return;
  float s = iB.x, hy = fract(q.w) / 0.96, c = cos(iA.w), sn = sin(iA.w), tm = uTime.x, t = clamp((u - 0.25) / 0.75, 0.0, 1.0);
  // far off it lies flat in the page; nearer it hinges up at its foot and quivers
  float a = h.w > 0.5 ? 0.0 : 1.5 * exp(-4.2 * t) * cos(6.2 * t) * (1.0 - t * t);
  vec3 p = q.xyz * s * smoothstep(0.0, 0.3, u);
  p = vec3(p.x, abs(p.y * cos(a)) + 0.004, p.z + p.y * sin(a));
  p = vec3(c * p.x + sn * p.z, p.y, -sn * p.x + c * p.z);
  if (uPop.w != 0.0) p = wbPage(p, iA.xyz, iB.w);
  p.y += dot(p.xz, iC.xy);
  vec3 wp = iA.xyz + p;
  if (h.y > 0.0 || h.z > 0.0) {
    vec3 tr = wbTrail(iA.xyz); float ph = iB.w * 6.2831;
    if (h.y > 0.0 && tr.z > 0.02) {                     // loose: the draught of a low pass throws it up, it flutters down again
      float k = tr.z * h.y * (0.3 + 0.7 * fract(iB.w * 13.1)) * mix(smoothstep(0.8, 6.0, uPlayer.w), 1.0, smoothstep(2.0, 4.5, length(uPlayer.xz - iA.xz))), an = 5.0 * k * sin(tm * 7.0 + ph); vec3 ax = vec3(cos(ph), 0.0, sin(ph));
      wp = iA.xyz + p * cos(an) + cross(ax, p) * sin(an) + ax * (dot(ax, p) * (1.0 - cos(an)));
      wp += vec3(tr.x, 0.0, tr.y) * (k * 1.1) + vec3(0.0, k * (0.55 + 0.3 * sin(tm * 5.0 + ph)), 0.0);
    }
    if (h.z > 0.0) {
      float gust = wbGust(iA.xz); vec2 w = uWind.xy * uWind.z * (0.25 + 1.3 * gust) + vec2(sin(tm * 5.3 + ph), cos(tm * 4.7 + ph * 1.7)) * 0.22 * (0.3 + gust) * (0.4 + uWind.z);
      wp.xz += (w * h.z + tr.xy * 0.18) * hy * hy * s;
    }
  }
#ifndef SHADOW
  vec4 nt = facet(base + 4); vec3 n0 = nt.xyz;
  vNo = n0; vE0 = facet(base + 5).xyz; vE1 = facet(base + 6).xyz; vS = s; vObj = vec4(q.xyz, floor(q.w) / 63.0 * mix(0.80, 1.0, smoothstep(0.0, 0.10, q.y * s)));
  if (abs(aPos.y - uLitter.y) < 0.5) {
    vec4 cl = facet(base + 3); vec3 alb = cl.rgb;
    if (cl.a > 1.5) { vec3 m3 = wbUn24(iC.z); float gy = dot(m3, vec3(0.3333)); vec3 d3 = mix(m3, m3 * m3 / max(gy, 0.02), 0.5) * 0.62, l3 = mix(m3, vec3(0.93, 0.92, 0.89), 0.42); alb = d3 * cl.r + m3 * cl.g + l3 * cl.b; }
    else if (cl.a > 0.5) { int k = int(iC.w + 0.5) * 3; alb = facet(k).rgb * cl.r + facet(k + 1).rgb * cl.g + facet(k + 2).rgb * cl.b; }
    alb = clamp(alb * (0.94 + 0.12 * fract(iB.w * 5.3)), 0.0, 0.94);
    vec3 n = vec3(c * n0.x + sn * n0.z, n0.y, -sn * n0.x + c * n0.z); n = vec3(n.x - iC.x * n.y, n.y, n.z - iC.y * n.y);
    float nl2 = dot(n, n); n = nl2 > 1e-12 ? n * inversesqrt(nl2) : vec3(0.0, 1.0, 0.0);
    if (dot(n, uCamPos.xyz - wp) < 0.0) n = -n;                         // a sheet has two faces
    if (n.y < 0.0 && h.w > 0.5) n.y = -n.y;
    vec3 Ps = iA.xyz + vec3(0.0, 0.08, 0.0) + p * 0.5;
    vec3 c3 = wbShadePaper(alb * 0.97 + 0.008, n, Ps, 1.0, nt.w, vec3(0.0));
    const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
    vec3 pale = mix(alb, vec3(0.93, 0.915, 0.875), 0.58) * (dot(c3, LW) / max(dot(alb, LW), 0.02));
    vFogI = wbFog(vec3(0.0), wp); vec3 fk = wbFog(vec3(1.0), wp) - vFogI; vLit = c3 * fk; vPale = pale * fk;
  }
#endif
  gl_Position = uPassViewProj * vec4(wp, 1.0);
}`;
const FS = `
#include <paper>
#ifndef SHADOW
flat in vec3 vLit; flat in vec3 vPale; flat in vec3 vFogI; flat in vec3 vNo; flat in vec3 vE0; flat in vec3 vE1; flat in float vS;
centroid in vec4 vObj;
uniform vec4 uLitter;
#endif
out vec4 oColor;
vec3 wbSafe(vec3 c) { return vec3(c.x > 0.0 ? min(c.x, 64.0) : 0.0, c.y > 0.0 ? min(c.y, 64.0) : 0.0, c.z > 0.0 ? min(c.z, 64.0) : 0.0); }
void main() {
#ifdef SHADOW
  oColor = vec4(0.0);
#else
  vec2 uv = wbPaperUV(vObj.xyz, vNo) * vS;
  float e = min(dot(vE0.xy, uv) - vE0.z * vS, dot(vE1.xy, uv) - vE1.z * vS), fw = length(vec2(dFdx(e), dFdy(e))) + 1e-5, w = uLitter.z;
  float k = (1.0 - smoothstep(w - 0.5 * fw, w + 0.5 * fw, e)) * (1.0 - smoothstep(w * 0.9, w * 2.6, fw));
  vec3 t = wbSheet(uv * 1.6 + vNo.xz * 1.7);
  float m = (1.0 + (t.x - 0.5) * 0.36 + t.y * 0.08) * (1.0 + (t.z - 0.5) * 0.24);
  oColor = vec4(wbSafe(mix(wbSafe(vLit) * (m * clamp(vObj.w, 0.0, 1.0)), wbSafe(vPale), k * 0.85) + wbSafe(vFogI)), 1.0);
#endif
}`;

// ================================================================== beds: 8 m squares of an island's top, filled once
const beds = new Map(), queue = []; let live = [], g = null, tex = null, mesh = null, I = null, stage = null, where = null, pv = null, facets = 0;
const at = { x: 1e9, y: 0, z: 1e9, t: -9 }, skip = { all: false, shadow: false, hold: false };
const st = { things: 0, patches: 0, tris: 0, beds: 0, msBuild: 0, msDraw: 0, worst: 0 };
const _isl = [], cv = {}, sm = {}, uL = new Float32Array(4), pap = [0, 0, 0];
/** Fast integer hash → [0, 1): the place decides, always the same. */
function hq(a, b, c) { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x2545f491); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const pack24 = (r, gg, b) => Math.round(Math.sqrt(MA.clamp(r, 0, 1)) * 255) * 65536 + Math.round(Math.sqrt(MA.clamp(gg, 0, 1)) * 255) * 256 + Math.round(Math.sqrt(MA.clamp(b, 0, 1)) * 255);
let spots = null; const folk = [];   // folk: x z of the people, they stand IN the litter with 1.1 m free round them
/** Places where nothing may lie: bells, gates, the rings of the courses (3 m squares and their neighbours). */
function ruleSpots() { spots = new Set(); const put = (p) => { if (!p) return; const i = Math.floor(p.x / 3), j = Math.floor(p.z / 3); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) spots.add((i + a) * 65536 + j + b); }; for (const b of W.bells) put(b.pos || b); for (const q of W.gates) { put(q.arena); put(q.spawn || q.pos); } folk.length = 0; for (const n of W.npcs) if (n.pos) folk.push(n.pos.x, n.pos.z); for (const c of W.courses) for (const p of c.pts || c.rings || []) put(p.x !== undefined ? p : p.pos); }
const NEARP = { torii: 1.4, lantern: 0.55, paperlantern: 0.5, stele: 0.9, shrine: 2.2, pagoda: 4.4, hut: 3.6, post: 0.3, boat: 1.6, bench: 0.8 };
const regionOf = (isl) => { let r = isl.region; if (r === 'stones' && isl.id) r = isl.id.split('.')[1]; return SETS[r] ? r : 'home'; };
const Gr = {}; for (const k of ['grass', 'moss', 'path', 'pave', 'sand', 'snow', 'rock', 'water', 'paddy', 'm']) Gr[k] = new Float32Array(NG * NG);
const near = [];   // things a bed reads: x z r kind(0 tree 1 stone 2 prop) leaf
function fill(t) {
  const isl = t.isl, x0 = t.x0, z0 = t.z0, rid = regionOf(isl), SET = SETS[rid], seed = (isl.seed | 0) + 911, tier = TIERS[V.q.index | 0] || TIERS[2];
  t.done = true; t.n = 0; t.data = null;
  let any = false;
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
    const k = j * NG + i, x = x0 + i * GS, z = z0 + j * GS; W.sampleFast(isl, x, z, sm);
    if (!(sm.m > -3)) { for (const q in Gr) Gr[q][k] = 0; Gr.m[k] = -9; continue; }
    W.cover(isl, x, z, cv); for (const q in Gr) Gr[q][k] = cv[q]; any = any || cv.m > 0.5;
  }
  if (!any) return;
  const val = (F, x, z) => { const u = MA.clamp((x - x0) / GS, 0, NG - 1.001), v = MA.clamp((z - z0) / GS, 0, NG - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NG + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + NG] * (1 - a) + F[k + NG + 1] * a) * b; };
  // ---- what stands there: trees, stones, logs (from the plants' own tile), props, walls
  near.length = 0;
  const fr = WB.flora._rt, ft = fr && fr.ftiles.get(isl.id + '|' + Math.floor(x0 / 48) + '|' + Math.floor(z0 / 48));
  if (ft && ft.groups) for (const gr of ft.groups) {
    const sp = WB.flora.specs[gr.kind], tree = sp && sp.cat === 'tree', stoneK = gr.kind === 'rock' || gr.kind === 'log' || gr.kind === 'stump'; if (!tree && !stoneK) continue;
    const o8 = gr.arr.length / gr.n; for (let i = 0; i < gr.n; i++) { const o = i * o8, x = gr.arr[o], z = gr.arr[o + 2]; if (x > x0 - 2.5 && x < x0 + BED + 2.5 && z > z0 - 2.5 && z < z0 + BED + 2.5) near.push(x, z, (tree ? 0.3 : 0.55) * gr.arr[o + 4], tree ? 0 : 1, tree ? TREELEAF[gr.kind] || SET.leaf : 0); }
  }
  for (const p of W.props(isl)) {
    let px = p.x, pz = p.z, r = (NEARP[p.kind] !== undefined ? NEARP[p.kind] : p.clear !== undefined ? p.clear * 0.85 : 0.7) * (p.s || 1);
    if (p.to) { const ax = p.to.x - p.x, az = p.to.z - p.z, l2 = ax * ax + az * az || 1, h = MA.clamp(((x0 + BED / 2 - p.x) * ax + (z0 + BED / 2 - p.z) * az) / l2, 0, 1); px = p.x + ax * h; pz = p.z + az * h; r = (p.w || 0.4) * 0.5 + 0.2; if (Math.hypot(ax, az) > 14) { px = 1e9; } }
    if (Math.abs(px - x0 - BED / 2) < BED / 2 + r + 1.5 && Math.abs(pz - z0 - BED / 2) < BED / 2 + r + 1.5) near.push(px, pz, r, 2, 0);
  }
  for (let i = 0; i < folk.length; i += 2) if (Math.abs(folk[i] - x0 - BED / 2) < BED / 2 + 2.6 && Math.abs(folk[i + 1] - z0 - BED / 2) < BED / 2 + 2.6) near.push(folk[i], folk[i + 1], 1.1, 2, 0);
  const forms = W.formationsNear(x0 + BED / 2, z0 + BED / 2, BED * 0.8, []), out = [];
  const put = (kd, x, z, y, rot, sc, sx, sz, sd) => {
    const w = where[kd.id], v = Math.min(kd.n - 1, Math.floor(hq(sd, 5, 1) * kd.n)), f = w[v];
    let ps = 0, pc = 0; if (kd.place) { WB.palette.paperAt(x, z, kd.place, pap); pc = pack24(pap[0], pap[1], pap[2]); } else { const S = Array.isArray(kd.set) ? kd.set : kd.set[rid] || kd.set._, u = MA.clamp(0.5 + 0.7 * MA.noise2(x / 9, z / 9, 131 + kd.id) + (hq(sd, 6, 1) - 0.5) * (S.length > 3 ? 1.1 : 0.5), 0, 0.999); ps = S[Math.floor(u * S.length)]; }
    out.push([kd.reach, x, y, z, rot, sc, f[0], f[1], hq(sd, 7, 1), sx, sz, pc, ps]);
  };
  for (let cj = 0; cj < CELLS; cj++) for (let ci = 0; ci < CELLS; ci++) {
    const gi = t.ix * CELLS + ci, gj = t.iz * CELLS + cj, sd = (hq(gi, gj, seed) * 1048576) | 0, x = x0 + (ci + 0.1 + 0.8 * hq(sd, 1, 1)) * GS, z = z0 + (cj + 0.1 + 0.8 * hq(sd, 2, 1)) * GS;
    if (!(val(Gr.m, x, z) > 0.8) || spots.has(Math.floor(x / 3) * 65536 + Math.floor(z / 3))) continue;
    const k = cj * NG + ci, wet = Math.max(Gr.water[k], Gr.water[k + 1], Gr.water[k + NG], Gr.water[k + NG + 1]), padd = Math.max(Gr.paddy[k], Gr.paddy[k + 1], Gr.paddy[k + NG], Gr.paddy[k + NG + 1]), pa = val(Gr.path, x, z), pMax = Math.max(Gr.path[k], Gr.path[k + 1], Gr.path[k + NG], Gr.path[k + NG + 1]), pMin = Math.min(Gr.path[k], Gr.path[k + 1], Gr.path[k + NG], Gr.path[k + NG + 1]);
    let type, p, leaf = SET.leaf, cx = x, cz = z;
    if (padd > 0.05) { type = 'bund'; p = 0.45; } else if (wet > 0.05 || val(Gr.sand, x, z) > 0.3) { type = 'shore'; p = 0.62; } else if (pMin > 0.7) { type = 'pave'; p = val(Gr.pave, x, z) > 0.5 ? 0.42 : 0.26; } else if (pMax > 0.25) { type = 'rim'; p = 0.9; }
    else if (val(Gr.rock, x, z) > 0.55) { type = 'card'; p = 0.34; }
    else { const n = 0.75 * MA.noise2(x * 0.055, z * 0.055, 211) + 0.4 * MA.noise2(x * 0.17, z * 0.17, 212); type = 'open'; p = 0.34 + 0.5 * MA.smooth(-0.15, 0.4, n); }
    let ok = true;
    for (let i = 0; i < near.length && ok; i += 5) { const dx = x - near[i], dz = z - near[i + 1], d = Math.hypot(dx, dz), r = near[i + 2]; if (d < r + 0.05 && near[i + 3] === 2) ok = false; else if (d < r + 1.9 && type !== 'pave' && type !== 'shore' && type !== 'bund') { if (near[i + 3] === 0) { type = 'foot'; p = 0.88; leaf = near[i + 4]; } else if (type !== 'foot') { type = 'stone'; p = 0.8; } } }
    if (!ok) continue;
    W.sampleFast(isl, x, z, sm); const y0 = sm.top;
    for (const f of forms) { const gap = W.formationGap(f, x, y0 + 0.5, z); if (gap < 0.2) { ok = false; break; } if (gap < 1.7 && type !== 'pave') { type = 'stone'; p = 0.85; } }
    if (!ok || hq(sd, 3, 1) > p * tier.dens * (LUSH[rid] || 1)) continue;
    // ---- the ground it lies on: one plane for the little composition
    const e = 0.5, hx = top(isl, x + e, z) - top(isl, x - e, z), hz = top(isl, x, z + e) - top(isl, x, z - e), sx = hx / (2 * e), sz = hz / (2 * e);
    if (sx * sx + sz * sz > 1.1) continue;
    const R = SET[type] || SET.any || SET.open; if (!R) continue;
    let u = hq(sd, 4, 1) * R.tot, rec = R[0]; for (const q of R) { u -= q.w; if (u < 0) { rec = q; break; } }
    let c = 0;
    for (const it of rec.items) {
      const kd = KIND[it.kd === '@' ? leaf : it.kd], n = Math.round((it.a + Math.floor(hq(sd, 8 + c, 2) * (it.b - it.a + 1))) * (0.6 + 0.4 * tier.dens));
      for (let q = 0; q < n; q++) {
        const s2 = (hq(sd, c * 31 + q, 3) * 1048576) | 0, a = hq(s2, 1, 4) * TAU, r = it.sp * 1.35 * Math.sqrt(hq(s2, 2, 4)) * (kd.hop ? 1.15 : 1), px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
        if (px < x0 - 0.4 || pz < z0 - 0.4 || px > x0 + BED + 0.4 || pz > z0 + BED + 0.4 || !(val(Gr.m, px, pz) > 0.5)) continue;
        const pw = val(Gr.path, px, pz); if (pw > (kd.path === undefined ? 0.42 : kd.path) || (kd.min && pw < kd.min)) continue;
        if (wet > 0 || val(Gr.water, px, pz) > 0) { W.cover(isl, px, pz, cv); if (cv.water > 0.004 || cv.m < 0.5) continue; }
        let hit = false; for (let i = 0; i < near.length; i += 5) if (Math.hypot(px - near[i], pz - near[i + 1]) < near[i + 2] * (near[i + 3] === 0 ? 0.8 : 1)) { hit = true; break; } if (hit) continue;
        W.sample(isl, px, pz, sm); put(kd, px, pz, WB.fold.top(isl, px, pz, sm.top), hq(s2, 3, 4) * TAU, kd.s * it.sc * (0.78 + 0.5 * hq(s2, 4, 4)), sx, sz, s2);
      }
      c++;
    }
  }
  if (!out.length) return;
  out.sort((a, b) => b[0] - a[0]);                                  // the far-reaching ones first: a bed far away shows a prefix
  let np = 0; for (const o of out) np += Math.ceil(o[7] / PATCH);
  const A = t.data = new Float32Array(np * ST), Rr = t.reach = new Float32Array(np); let y0 = 1e9, y1 = -1e9, q = 0;
  for (const o of out) { if (o[2] < y0) y0 = o[2]; if (o[2] > y1) y1 = o[2]; for (let f = 0; f < o[7]; f += PATCH) { const b = q * ST; A[b] = o[1]; A[b + 1] = o[2]; A[b + 2] = o[3]; A[b + 3] = o[4]; A[b + 4] = o[5]; A[b + 5] = o[6] + f; A[b + 6] = Math.min(PATCH, o[7] - f); A[b + 7] = o[8]; A[b + 8] = o[9]; A[b + 9] = o[10]; A[b + 10] = o[11]; A[b + 11] = o[12]; Rr[q++] = o[0]; } }
  t.n = np; t.y0 = y0; t.y1 = y1 + 0.6; t.things = out.length;
}
/** Height of the creased sheet: what lies there lies ON it. */
function top(isl, x, z) { W.sampleFast(isl, x, z, sm); return WB.fold.top(isl, x, z, sm.top); }
const boxD = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - BED), Math.max(t.z0 - z, 0, z - t.z0 - BED));
function scan(ex, ey, ez, R) {
  _isl.length = 0; W.islandsNear(ex, ez, R, _isl);
  for (const isl of _isl) {
    const b = isl.bounds; if (ey > b.maxY + R || ey < isl.y - R - 30) continue;
    const i0 = Math.floor(Math.max(b.minX, ex - R) / BED), i1 = Math.floor(Math.min(b.maxX, ex + R) / BED), j0 = Math.floor(Math.max(b.minZ, ez - R) / BED), j1 = Math.floor(Math.min(b.maxZ, ez + R) / BED);
    for (let iz = j0; iz <= j1; iz++) for (let ix = i0; ix <= i1; ix++) {
      const key = isl.id + '|' + ix + '|' + iz; if (beds.has(key)) continue;
      const t = { key, isl, ix, iz, x0: ix * BED, z0: iz * BED, d: 0, done: false, n: 0, y0: 0, y1: 0, born: -9 }; if (boxD(t, ex, ez) > R) continue;
      beds.set(key, t); queue.push(t);
    }
  }
  for (const [k, t] of beds) if (boxD(t, ex, ez) > R * 1.35 + BED) beds.delete(k);
  live = Array.from(beds.values());
}
function update(frame) {
  const tier = TIERS[frame.q.index | 0] || TIERS[2], ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2], R = REACH * tier.reach, t0 = performance.now();
  if (!skip.hold && (Math.abs(ex - at.x) + Math.abs(ez - at.z) + 0.5 * Math.abs(ey - at.y) > 3 || frame.time - at.t > 3 || frame.time < at.t)) { scan(ex, ey, ez, R + 2); at.x = ex; at.y = ey; at.z = ez; at.t = frame.time; for (const t of live) t.d = boxD(t, ex, ez); live.sort((a, b) => a.d - b.d); queue.sort((a, b) => a.d - b.d); }
  const fr = WB.flora._rt; let wait = 0; const mine = !queue.length || !WB.turns || WB.turns.mine(frame, 'litter');   // [ground] one builder a frame
  for (let i = 0; mine && i < queue.length && performance.now() - t0 < 0.9;) {
    const t = queue[i]; if (beds.get(t.key) !== t) { queue.splice(i, 1); continue; }
    const key = t.isl.id + '|' + Math.floor(t.x0 / 48) + '|' + Math.floor(t.z0 / 48), ft = fr && fr.ftiles.get(key);
    if (fr && fr.ready && ft && !ft.ready) { i++; if (++wait > 24) break; continue; }       // the plants of this place are not known yet
    const b0 = performance.now(); fill(t); t.born = frame.time; st.worst = Math.max(st.worst * 0.999, performance.now() - b0); queue.splice(i, 1);
  }
  if (queue.length) frame.busy(queue.length);
  const t1 = performance.now();
  // ---- what is in view, near to far
  let n = 0, things = 0; st.nSh = 0; const cap = tier.cap;
  for (let q = 0; q < live.length && n < cap; q++) {
    const t = live[q]; if (!t.n) continue;
    const dy = Math.max(t.y0 - ey, 0, ey - t.y1), d = Math.hypot(boxD(t, ex, ez), dy); if (d > R) continue;
    if (!frame.cullBox(t.x0 - 0.6, t.y0 - 0.2, t.z0 - 0.6, t.x0 + BED + 0.6, t.y1, t.z0 + BED + 0.6)) continue;
    const A = t.data, Rr = t.reach, need = d / tier.reach; let m = t.n; if (Rr[m - 1] < need) { m = 0; while (m < t.n && Rr[m] >= need) m++; }
    m = Math.min(m, cap - n); for (let i = 0, a = 0, b = n * ST, e = m * ST; a < e; a++, b++) stage[b] = A[a];
    const age = (frame.time - t.born) / 0.45; if (age >= 0 && age < 1) { const k = MA.smooth(0, 1, age); for (let b = n * ST + 4, e = (n + m) * ST; b < e; b += ST) stage[b] *= k; }   // a bed that came late (fast flight) grows in
    n += m; things += t.things; if (d < SHADOW_M) st.nSh = n;
  }
  if (n) I.update(stage, n);
  st.patches = n; st.things = things; st.tris = n * PATCH; st.beds = beds.size; st.msBuild = st.msBuild * 0.9 + (t1 - t0) * 0.1; st.msDraw = st.msDraw * 0.9 + (performance.now() - t1) * 0.1;
  uL[0] = tier.reach; uL[1] = pv ? 0 : 2; uL[2] = 0.0065; uL[3] = 0;
}
const PAPER = { cull: 'none' };
function draw(shadow, n) {
  const P = g.program('litter', VS, FS, { defines: { SHADOW: shadow } }), rt = WB.flora._rt;
  P.use(); P.tex('uLit', tex); P.set('uLitter', uL); if (WB.touch3d) WB.touch3d.clapUniforms(P); P.set('uTrail', rt.trail); P.set('uTrailInfo', rt.trailInfo); P.set('uTrailBox', rt.trailBox);
  g.state(PAPER); mesh.draw(n); g.state(g.OPAQUE);
}

V.addModule({
  name: 'litter', slot: 'litter', order: 31,
  init(gg) {
    g = gg; const A = buildAll(); where = A.where; facets = A.n; ruleSpots();
    tex = g.texture({ w: TEXW, h: A.rows, format: 'rgba32f', data: A.data, filter: 'nearest', wrap: 'clamp', mips: false });
    const cap = TIERS[3].cap; I = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], cap); stage = new Float32Array(cap * ST);
    const p4 = new Float32Array(PATCH * 12), idx = new Uint16Array(PATCH * 3); for (let i = 0; i < PATCH * 3; i++) { p4[i * 4] = Math.floor(i / 3); p4[i * 4 + 1] = i % 3; idx[i] = i; }
    mesh = g.mesh({ pos4: p4, idx }, { instances: I }); pv = g.gl.getExtension('WEBGL_provoking_vertex');
    for (const sh of [false, true]) g.program('litter', VS, FS, { defines: { SHADOW: sh } });   // compiled while the title stands, not at the first meadow
    beds.clear(); queue.length = 0; live = []; at.x = 1e9; st.patches = st.nSh = 0;
  },
  quality() { beds.clear(); queue.length = 0; live = []; at.x = 1e9; st.patches = st.nSh = 0; },
  update(frame) { if (skip.all) { st.patches = st.nSh = 0; return; } update(frame); },
  shadow(pass) { if (pass.cascade === 0 && st.nSh && !skip.shadow) draw(true, st.nSh); },
  opaque() { if (!st.patches) return; if (pv) pv.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL); draw(false, st.patches); if (pv) pv.provokingVertexWEBGL(pv.LAST_VERTEX_CONVENTION_WEBGL); },
  dispose() { if (mesh) mesh.dispose(); if (I) I.dispose(); if (tex) tex.dispose(); mesh = I = tex = null; beds.clear(); queue.length = 0; live = []; },
});
/** Dev: every individual of every kind in rows on the lawn at x, z (a row a kind). */
function gallery(x, z, only) {
  const isl = W.surface(x, z, 1e9).island, out = []; let row = 0;
  for (const nm of only || NAMES) { const kd = KIND[nm]; for (let v = 0; v < kd.n; v++) { const w = where[kd.id][v], S = kd.place ? null : Array.isArray(kd.set) ? kd.set : Object.values(kd.set).flat(), X = x + (row % 4) * 9 + v * 0.95, Z = z + Math.floor(row / 4) * 1.1; if (!S) WB.palette.paperAt(X, Z, kd.place, pap); for (let f = 0; f < w[1]; f += PATCH) out.push(X, top(isl, X, Z), Z, v, kd.s, w[0] + f, Math.min(PATCH, w[1] - f), (v + 0.5) / kd.n, 0, 0, S ? 0 : pack24(pap[0], pap[1], pap[2]), S ? S[v % S.length] : 0); } row++; }
  beds.clear(); queue.length = 0; const t = { key: 'gallery', isl, x0: x, z0: z, d: 0, done: true, born: -9, n: out.length / ST, data: new Float32Array(out), reach: new Float32Array(out.length / ST).fill(99), y0: -1e3, y1: 1e3, things: 0 }; beds.set(t.key, t); live = [t]; at.x = Infinity; skip.hold = true; return NAMES;
}
WB.litter = { gallery, stats: () => Object.assign({ facets }, st), KIND, SETS, skip, _: { buildAll, fill, beds, VS, FS } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
