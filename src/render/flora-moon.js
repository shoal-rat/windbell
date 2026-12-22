/* Plant kinds of 广寒 (owner: flora) through WB.flora.register. One craft: dark-jade leaf cards laid like shingles over rounded masses,
   gold punched blossoms pinned on them (they carry a faint light of their own by night). Real places: docs/api/moon.md §study.
   · cassia — the one great sweet-osmanthus (桂) of the moon, 40 m high, 34 m across: five card stems out of one root plate; in the root,
     on the side where 吴刚 stands, his cut: a wedge into the pale core whose lips glow gold — it closes as fast as it is made.
   · osmanthus — the grove round it, 3–7 m: five individuals of the same craft. */
(function (root) {
'use strict';
const WB = root.WB, F = WB.flora, PK = WB.paperkit, C = WB.colour, TAU = Math.PI * 2;
if (!F || !F.register) return;
const lin = C.lin, E = C.LEAF.cassia, BARK = lin(E.bark), BARK_D = lin(E.barkD), GOLD = lin(E.gold), PALE = lin(E.pale), CORE = lin([0.93, 0.05, 82]);
const D = [1, 0, 0], M = [0, 1, 0], L = [0, 0, 1], ML = [0, 0.5, 0.5];
/** height of the great tree (tests/moon.test.cjs composes the picture from 望月台 with it) */
const CASSIA_H = 40, CUT_A = -1.728;   // rad: where 吴刚 stands, in the tree's own frame (W.npcs moon.wugang, W.flora's rot)
const set = (m) => [[m[0] - 0.10, m[1], m[2] + 8], m, [m[0] + 0.12, m[1] * 1.05, m[2] - 10]];
const tones = [[E.d, E.m, E.l]].concat(E.more.map(set));

/** One osmanthus. o: {H height, W crown radius, vr height share of the crown, stems, lean, R0 root radius, masses, leaves, blooms (per mass, near), len (leaf m), bloom (m), glow, cut} */
function osmanthus(B, o) {
  const l = B.lod, r = B.rnd('form'), z = B.rnd('cut'), H = o.H, Wc = o.W, Vc = Wc * (o.vr || 0.82), cy = H - Vc, lx = (o.lean || 0) * H * 0.4, R0 = o.R0;
  const sw = (y) => 0.7 * Math.pow(Math.max(0, y) / H, 1.6), plain = (m) => { B.mat = m; B.thin = 0; B.clump = null; B.glow = 0; B.phase = 0; B.sway = (p) => sw(p[1]); };
  plain(0);
  // root plate and stems: folded card
  const sides = o.stems > 1 ? [9, 6, 4][l] : [6, 4, 3][l];
  PK.prism(B.out, [[0, -0.8 * Math.min(1, R0), 0], [0, R0 * 0.5, 0], [0, R0 * 1.9, 0]], R0 * 1.5, R0 * 0.95, sides, BARK, { radius: (t) => (t < 0.1 ? 1.12 : 1) });
  const masses = [], NM = o.masses;
  for (let i = 0; i < NM; i++) { const t = (i + 0.5) / NM, ph = i * 2.39996 + r() * 0.3, el = Math.asin(1 - 1.62 * t), s = Wc * (0.36 + 0.08 * r()) * (1.1 - 0.2 * Math.max(0, Math.sin(el))); masses.push({ c: [lx + Math.cos(ph) * Math.cos(el) * Wc * 0.66, cy + Math.sin(el) * Vc * 0.62, Math.sin(ph) * Math.cos(el) * Wc * 0.66], r: [s, s * 0.8, s], i }); }
  for (let i = 0; i < o.stems; i++) {
    const a = CUT_A + 0.6 + i / o.stems * TAU + 0.3 * r(), q = o.stems > 1 ? 1 : 0, s0 = [Math.cos(a) * R0 * 0.45 * q, R0 * 1.5, Math.sin(a) * R0 * 0.45 * q], f = [Math.cos(a) * Wc * 0.4 * q + lx * 0.7, cy - Vc * 0.42, Math.sin(a) * Wc * 0.4 * q], m = [(s0[0] + f[0]) * 0.42, (s0[1] + f[1]) * 0.5, (s0[2] + f[2]) * 0.42], rs = R0 * (q ? 0.5 : 0.8);
    PK.prism(B.out, l === 2 ? [s0, f] : [s0, m, f], rs, rs * 0.55, [7, 4, 3][l], i & 1 ? BARK : BARK_D);
    if (l < 2) masses.map((b) => [b, (b.c[0] - f[0]) ** 2 + (b.c[2] - f[2]) ** 2 + 0.4 * (b.c[1] - f[1]) ** 2]).sort((p, g) => p[1] - g[1]).slice(0, l ? 1 : 2).forEach(([b]) => PK.prism(B.out, [f, [(f[0] + b.c[0]) * 0.5, Math.max(f[1], b.c[1]) - b.r[1] * 0.4, (f[2] + b.c[2]) * 0.5], b.c], rs * 0.5, rs * 0.2, l ? 3 : 5, BARK_D));
  }
  if (o.cut) {   // the wound: an axe's wedge seen from in front — a steep upper face and a flat lower one that meet in a line and run out to a point on one side; its floor glows; three chips lie below
    const ca = Math.cos(CUT_A), sa = Math.sin(CUT_A), y = 1.85, q = R0 * 1.17, at = (u, h, d) => [ca * (q + d) - sa * u, y + h, sa * (q + d) + ca * u];
    B.mat = 0; B.glow = 0.5; const A = at(-1.25, 1.0, 0.16), Bt = at(1.5, 0.05, 0.14), In = at(-1.0, -0.08, 0.04), Lo = at(-1.2, -0.42, 0.3), Mi = at(0.1, 0.5, 0.15);
    B.out(In, Mi, A, CORE, CORE, CORE); B.out(In, Bt, Mi, CORE, CORE, CORE); B.glow = 1.2; B.out(In, Lo, Bt, GOLD, GOLD, GOLD);
    B.glow = 0.3; for (let i = 0; i < 3; i++) { const u = -1.6 + 1.3 * i, d = 1.1 + 0.5 * (i & 1), c = at(u, 0.12 - y, d); B.out(c, at(u + 0.5, 0.1 - y, d + 0.2), at(u + 0.18, 0.42 - y, d + 0.1), CORE, CORE, CORE); } B.glow = 0;
  }
  const nL = [o.leaves, Math.round(o.leaves * 0.5), 0][l], nB = [o.blooms, Math.round(o.blooms * 0.6), 1][l], gk = [1, 1.4, 2.2][l];
  for (const b of masses) {
    const piece = (m, th, rd) => { B.mat = m; B.thin = th; B.round = rd; B.clump = b.cl || (b.cl = [b.c[0], b.c[1], b.c[2], b.r[0]]); B.sway = sw(b.c[1]); B.phase = (b.i * 0.37) % 1; };
    piece(1, 0.2, 0.35); B.glow = 0;
    if (l === 2) PK.gem(B.out, b.c, [b.r[0] * 1.14, b.r[1] * 1.14, b.r[2] * 1.14], 6, [D, M, L], { spin: b.i }); else if (l) PK.ico(B.out, b.c, b.r, [D, M, L], { spin: b.i }); else PK.ball(B.out, b.c, [b.r[0] * 0.92, b.r[1] * 0.92, b.r[2] * 0.92], [D, M, L], { spin: b.i, spike: 1.2, tip: 0.05, ao: 0.76 });
    piece(1, 0.35, 0);
    for (let i = 0; i < nL; i++) {   // leaf cards like shingles: foot on the unit, one crease, tip out and down
      const t = (i + 0.5) / nL, y = 0.95 - 1.35 * t, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + b.i, n = [Math.cos(a) * q, y, Math.sin(a) * q], ca = Math.cos(a), sa = Math.sin(a), out = 0.5 + 0.2 * z(), len = o.len * (l ? 1.3 : 1) * (0.8 + 0.4 * z()), d = [(ca * y + n[0] * out) * len, (-q + n[1] * out) * len, (sa * y + n[2] * out) * len], col = y > 0.3 ? (i % 3 ? L : ML) : (i % 3 ? M : L);
      PK.leaf(B.out, [b.c[0] + n[0] * b.r[0] * 0.9, b.c[1] + n[1] * b.r[1] * 0.9, b.c[2] + n[2] * b.r[2] * 0.9], y > 0.85 ? [ca * len, 0.1 * len, sa * len] : d, n, len * 0.5, 0.35, col, { belly: 0.42, tip: 0 });
    }
    piece(0, 0.45, 0); B.glow = o.glow;
    for (let i = 0; i < nB; i++) {   // punched blossoms, four round petals, in clusters of three: gold with a pale heart
      const a0 = z() * TAU, y0 = -0.3 + 1.2 * ((i + z()) / nB), s = o.bloom * gk * (0.85 + 0.4 * z());
      for (let j = 0; j < (l ? 1 : 3); j++) {
        const a = a0 + (j ? (j - 1.5) * 0.5 * o.bloom / o.near : 0), y = Math.min(0.97, y0 + (j ? 0.16 : 0) * o.bloom / o.near), q = Math.sqrt(Math.max(0.02, 1 - y * y)), n = [Math.cos(a) * q, y, Math.sin(a) * q], p = [b.c[0] + n[0] * b.r[0] * 1.16, b.c[1] + n[1] * b.r[1] * 1.16, b.c[2] + n[2] * b.r[2] * 1.16], k = s * (j ? 0.75 : 1);
        if (l) PK.disc(B.out, p, n, k * 0.9, 5, i & 1 ? GOLD : PALE, a); else PK.flower(B.out, p, n, k, 4, 0.14, (i + j) % 3 ? GOLD : PALE, PALE, a * 3);
      }
    }
    B.glow = 0;
  }
}
const CAS = { H: CASSIA_H, W: 17, vr: 1.0, stems: 5, lean: 0, R0: 2.8, masses: 17, leaves: 20, blooms: 5, len: 4.6, bloom: 1.05, near: 1.05, glow: 0.8, cut: true };
F.register('cassia', { cat: 'tree', variants: 1, shadow: true, canopy: 14, tones: [[E.d, E.m, E.l]], nearMul: 1.9, midMul: 2.6, shape: [0, 0, 0], cap: 4, edge: 0.06, noRing: true, wind: { amp: 0.16, freq: 0.16, rock: 0.02, trail: 0.05 }, build: (B) => osmanthus(B, CAS) });
F.CASSIA_H = CASSIA_H;
const OS = [
  { H: 4.2, W: 1.8, stems: 1, lean: 0.05, R0: 0.16, masses: 4 },     // young, one stem
  { H: 6.0, W: 2.8, stems: 3, lean: 0, R0: 0.3, masses: 7 },         // round prime, a few stems
  { H: 5.4, W: 2.4, stems: 2, lean: 0.12, R0: 0.26, masses: 6 },     // two stems
  { H: 5.0, W: 2.3, stems: 1, lean: 0.38, R0: 0.22, masses: 5 },     // leaning off the rim
  { H: 4.6, W: 3.1, stems: 4, lean: 0, R0: 0.34, masses: 8 },        // old, low, spreading
];
F.register('osmanthus', { cat: 'tree', variants: 5, shadow: true, canopy: 3, tones, shape: [0.12, 0.14, 0.04], wind: { amp: 0.1, freq: 0.3, rock: 0.04, trail: 0.15 },
  build: (B, v) => osmanthus(B, Object.assign({ leaves: 14, blooms: 3, len: 0.95, bloom: 0.22, near: 0.22, glow: 0.6 }, OS[v])) });
})(typeof globalThis !== 'undefined' ? globalThis : this);
