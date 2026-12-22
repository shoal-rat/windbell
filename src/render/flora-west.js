/* Plant kinds of 紫藤古桥 (owner: flora) through WB.flora.register: the wisteria that people led over beams. The craft is the
   wisteria's (trees.js): lime leaf pads (pleated rosettes), chains of folded petals hanging from them.
   · wistveil — one bay of a trellis roof (its origin on the beams, chains below) · wistdrape — a bundle over the edge of the bridge. */
(function (root) {
'use strict';
const WB = root.WB, F = WB.flora, TAU = Math.PI * 2;
if (!F || !F.register || !F.chain) return;
const E = WB.colour.LEAF.wisteria, tones = [[E.d, E.m, E.l], [[0.55, 0.150, 293], [0.68, 0.130, 298], [0.86, 0.060, 308]], [[0.79, 0.060, 306], [0.91, 0.026, 312], [0.975, 0.008, 90]], [[0.70, 0.110, 338], [0.83, 0.075, 340], [0.94, 0.028, 345]]];
const chains = (B, n, z, at, len, w, H) => { for (let i = 0; i < n; i++) { const p = at(i); F.chain(B, p, len(i), w, H, B.lod, z()); } };
F.register('wistveil', { cat: 'tree', variants: 4, shadow: true, tones, canopy: 2.6, noRing: true, nearMul: 0.8, midMul: 0.8, shape: [0.12, 0.1, 0], wind: { amp: 0.1, freq: 0.32, rock: 0.1, trail: 0.35 },
  build(B, v) {
    const r = B.rnd('form'), z = B.rnd('cut'), l = B.lod, P = [];
    for (let i = 0; i < 5; i++) { const a = i * 2.4 + v, q = i ? 1.05 + 0.4 * r() : 0; P.push([Math.cos(a) * q, 0.1 + 0.12 * r(), Math.sin(a) * q]); }
    P.forEach((p, i) => { if (l < 2 || i < 3) F.limePad(B, p, (l === 2 ? 1.6 : 1.1) * (0.85 + 0.3 * r()), (l === 2 ? 1.5 : 1.0) * (0.85 + 0.3 * r()), 3, l, (i * 0.37) % 1, i); });
    chains(B, [17, 10, 6][l], z, (i) => { const p = P[i % 5], a = z() * TAU, q = 1.05 * Math.sqrt(z()); return [p[0] + Math.cos(a) * q, p[1] - 0.03, p[2] + Math.sin(a) * q]; }, () => 0.8 + 1.0 * z(), [0.17, 0.2, 0.32][l], 3);
  } });
F.register('wistdrape', { cat: 'tree', variants: 4, shadow: false, tones, canopy: 1.2, noRing: true, nearMul: 0.7, midMul: 0.7, shape: [0.15, 0.2, 0], wind: { amp: 0.1, freq: 0.36, rock: 0.1, trail: 0.3 },
  build(B, v) {
    const z = B.rnd('cut'), l = B.lod;
    F.limePad(B, [0, 0.1, 0], 0.9, 0.8, 2, l, 0.2, 0); if (l < 2) { F.limePad(B, [0.55, 0.02, 0.35], 0.62, 0.55, 2, l, 0.5, 1); F.limePad(B, [-0.5, 0.0, 0.3 - 0.2 * v], 0.5, 0.5, 2, l, 0.8, 0); }
    chains(B, [12, 7, 4][l], z, () => { const a = z() * TAU, q = 0.3 + 0.62 * Math.sqrt(z()); return [Math.cos(a) * q, 0.0, Math.sin(a) * q]; }, (i) => (i % 3 === 0 ? 1.8 + z() * 1.4 : 0.8 + z() * 0.8), [0.17, 0.2, 0.32][l], 2);
  } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
