/* WB.flower — the twenty-four flower winds and the places of the journey as small folded paper cut-outs (owner: guide). SVG drawn in code.
     WB.flower(n, px, o) → <svg class="flo"> of flower n (1–24, the order of the old list) · o.blank = a place still empty (a bud's outline)
     WB.flower.station(id, px, o) → <svg class="flo sta"> of a station (home pillars ridge maple wisteria lanterns terraces mirror frost vista moon fair)
     WB.flower.parts(n) / .place(id) → [[d, fill, stroke?, width?] …] in a square of 100 (pure, tests) · COUNT
   Every petal is one sheet with a crease down its middle: the left half in the light, the right half in the shade. White cut edge round the whole. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const PI = Math.PI, r1 = (v) => Math.round(v * 10) / 10;

// ================================================================== sheets
/** One petal from (x, y), pointing at angle a (0 = up, clockwise), L long, W half wide; c = [lit half, shaded half]. */
function petal(x, y, a, L, W, kind, c, r0) {
  const s = Math.sin(a), k = Math.cos(a), o = r0 || 0, q = (u, v) => r1(x + u * k + (v + o) * s) + ' ' + r1(y + u * s - (v + o) * k);
  const half = (g) => {
    switch (kind) {
      case 'heart': return `M${q(0, 0)}C${q(g * W * 0.5, L * 0.08)} ${q(g * W * 1.55, L * 0.72)} ${q(g * W * 0.72, L * 0.98)}Q${q(g * W * 0.3, L * 1.07)} ${q(0, L * 0.85)}Z`;
      case 'point': return `M${q(0, 0)}C${q(g * W * 1.15, L * 0.22)} ${q(g * W * 1.15, L * 0.62)} ${q(0, L)}Z`;
      case 'spoon': return `M${q(0, 0)}C${q(g * W * 0.1, L * 0.36)} ${q(g * W * 1.6, L * 0.72)} ${q(g * W * 0.4, L * 0.98)}L${q(0, L * 0.95)}Z`;
      case 'peach': return `M${q(0, 0)}C${q(g * W * 0.6, L * 0.1)} ${q(g * W * 1.5, L * 0.68)} ${q(0, L)}Z`;
      case 'strap': return `M${q(0, 0)}L${q(g * W * 0.8, L * 0.14)}L${q(g * W, L * 0.72)}L${q(0, L)}Z`;
      default: return `M${q(0, 0)}C${q(g * W * 0.75, L * 0.1)} ${q(g * W * 1.42, L * 0.88)} ${q(g * W * 0.34, L * 0.99)}L${q(0, L * 0.965)}Z`; // round
    }
  };
  return [[half(-1), c[0]], [half(1), c[1]]];
}
const ring = (n, a0, f) => { const o = []; for (let i = 0; i < n; i++) o.push(...f(a0 + i / n * 2 * PI, i)); return o; };
const dot = (x, y, r, c) => [[`M${r1(x - r)} ${r1(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, c]];
const line = (d, c, w) => [[d, 'none', c, w]];
const poly = (c, ...p) => { let d = 'M'; for (let i = 0; i < p.length; i += 2) d += (i ? 'L' : '') + r1(p[i]) + ' ' + r1(p[i + 1]); return [[d + 'Z', c]]; };
/** Threads with a grain at the end, all round. */
const stamens = (x, y, n, r, thread, grain, g, a0) => { let d = ''; const o = []; for (let i = 0; i < n; i++) { const a = (a0 || 0.2) + i / n * 2 * PI, R = r * (i % 2 ? 0.78 : 1), X = x + Math.sin(a) * R, Y = y - Math.cos(a) * R; d += `M${r1(x)} ${r1(y)}L${r1(X)} ${r1(Y)}`; o.push(...dot(X, Y, g || 1.9, grain)); } return line(d, thread, 1.3).concat(o); };
const bloom = (x, y, n, L, W, kind, c, a0) => ring(n, a0 || 0, (a) => petal(x, y, a, L, W, kind, c));
const LEAF = ['#8fcb84', '#4f9d68'], DARK = ['#5fa873', '#37805a'], TWIG = '#8a5b46', WHITE = ['#ffffff', '#dde5ee'], CREAM = ['#fffdf2', '#e9dfc6'];
const leaf = (x, y, a, L, W, c) => petal(x, y, a, L, W, 'point', c || LEAF);

// ================================================================== the flowers
const F = [
  // 1 plum: five round rose petals and a crown of grains
  () => [...line('M2 90Q24 84 38 68M20 82L14 64', TWIG, 4), ...dot(13, 60, 6, '#d9486d'), ...bloom(52, 49, 5, 41, 20, 'round', ['#f9a9bf', '#e77591']), ...stamens(52, 49, 12, 17, '#fff4dc', '#f3a92e'), ...dot(52, 49, 4.5, '#c8385c')],
  // 2 camellia: red, thick, a brush of gold in the middle
  () => [...leaf(50, 54, 2.2, 48, 13, DARK), ...leaf(50, 54, -2.3, 48, 13, DARK), ...bloom(50, 48, 6, 42, 22, 'round', ['#ea5644', '#c53430']), ...bloom(50, 48, 5, 28, 17, 'round', ['#f47c66', '#dc4a3f'], 0.5), ...dot(50, 48, 11, '#f5b93e'), ...ring(8, 0.2, (a) => dot(50 + Math.sin(a) * 9, 48 - Math.cos(a) * 9, 2.3, '#fff0b8'))],
  // 3 narcissus: six white points, a gold cup
  () => [...bloom(50, 50, 3, 45, 15, 'point', WHITE, 0.52), ...bloom(50, 50, 3, 45, 15, 'point', WHITE, 1.57), ...ring(8, 0, (a) => dot(50 + Math.sin(a) * 12, 50 - Math.cos(a) * 12, 4.2, '#f9b92f')), ...dot(50, 50, 13, '#f9b92f'), ...dot(50, 50, 8.5, '#dd8420'), ...stamens(50, 50, 5, 5, '#ffe9a8', '#fff3c9', 1.6)],
  // 4 daphne: a posy of small four-pointed stars in a ruff of leaves
  () => { const o = ring(8, 0.2, (a) => leaf(50, 50, a, 47, 10, DARK)); for (const [x, y] of [[50, 24], [73, 38], [71, 64], [50, 76], [28, 63], [27, 37], [50, 50]]) o.push(...bloom(x, y, 4, 14, 7, 'point', ['#fdeaf2', '#eea6c6'], 0.78), ...dot(x, y, 2.8, '#c55388')); return o; },
  // 5 orchid: grass, and one pale green flower with a spotted lip
  () => [...line('M44 98Q18 66 6 26M48 98Q40 58 28 12M52 98Q74 74 95 62M50 98Q82 60 90 30', '#5aa56b', 3.6), ...line('M50 98Q50 70 54 46', '#9cba62', 2.6), ...petal(54, 42, 0, 37, 7, 'point', ['#eef5b8', '#bcd077']), ...petal(54, 42, 1.95, 38, 7, 'point', ['#eef5b8', '#bcd077']), ...petal(54, 42, -1.95, 38, 7, 'point', ['#eef5b8', '#bcd077']), ...petal(54, 42, 0.62, 24, 7, 'point', ['#f7fad2', '#d3e08f']), ...petal(54, 42, -0.62, 24, 7, 'point', ['#f7fad2', '#d3e08f']), ...petal(54, 42, PI, 21, 10, 'round', ['#fffaf0', '#f0dccb']), ...dot(51, 52, 1.8, '#c23a44'), ...dot(57.5, 53, 1.8, '#c23a44'), ...dot(54, 58, 1.8, '#c23a44'), ...dot(54, 42, 3, '#f3d25a')],
  // 6 sweetleaf: small white flowers, threads longer than the petals
  () => { const o = [...line('M6 94Q44 70 92 12', TWIG, 3.6), ...leaf(26, 80, -0.5, 32, 9, DARK), ...leaf(64, 48, 1.9, 34, 9, DARK), ...leaf(82, 26, 2.5, 30, 8, DARK)]; for (const [x, y] of [[36, 48], [62, 26], [62, 68]]) o.push(...bloom(x, y, 5, 18, 9, 'round', WHITE, 0.3), ...stamens(x, y, 12, 19, '#f3eed2', '#f3c338', 1.6)); return o; },
  // 7 winter jasmine: six yellow petals on a green whip
  () => [...line('M4 24Q48 14 72 60T96 98', '#6aa85e', 3.4), ...leaf(82, 74, 1.2, 19, 5), ...leaf(80, 72, 2.2, 17, 5), ...leaf(20, 21, -0.4, 16, 5), ...petal(16, 22, 2.9, 22, 5, 'round', ['#f08a4c', '#cf5d36']), ...bloom(50, 50, 6, 38, 13, 'round', ['#ffe36a', '#f0b929'], 0.2), ...dot(50, 50, 6, '#e59a24'), ...dot(50, 50, 2.4, '#fff1b8')],
  // 8 cherry: two on long stalks, petals with a nick
  () => [...line('M10 8L92 14', TWIG, 5), ...line('M48 12Q40 30 32 58M52 12Q64 28 70 50', '#8aa24e', 2.4), ...leaf(82, 13, 2.8, 26, 8, ['#d9a36a', '#b67a4a']), ...bloom(32, 62, 5, 28, 15, 'heart', ['#fff3f6', '#f4bdcd'], 0.2), ...stamens(32, 62, 9, 12, '#fff', '#f0a83a', 1.7), ...dot(32, 62, 3, '#cf4a70'), ...bloom(71, 52, 5, 25, 13, 'heart', ['#fff3f6', '#f4bdcd'], 0.7), ...stamens(71, 52, 9, 11, '#fff', '#f0a83a', 1.6), ...dot(71, 52, 2.8, '#cf4a70')],
  // 9 magnolia bud: upright, out of a furry sheath, purple at the foot
  () => [...line('M50 100V72M50 92Q30 88 18 74', TWIG, 5), ...petal(17, 76, -0.4, 22, 8, 'point', ['#c9c6ae', '#9a987f']), ...petal(50, 76, -0.36, 60, 15, 'point', ['#fdeaf1', '#eebfd3']), ...petal(50, 76, 0.36, 60, 15, 'point', ['#fdeaf1', '#e6a9c4']), ...petal(50, 78, 0, 72, 17, 'point', ['#ffffff', '#f5d3df']), ...petal(50, 78, 0, 27, 9, 'point', ['#cf79a8', '#a94f86']), ...petal(50, 84, -0.7, 27, 8, 'point', ['#cfccb4', '#9f9d84']), ...petal(50, 84, 0.7, 27, 8, 'point', ['#bdb99f', '#8c8a72'])],
  // 10 rapeseed: four yellow petals in a cross
  () => [...line('M50 100Q48 74 50 50M49 82Q34 84 24 74M50 76Q66 82 77 72', '#6fae5a', 3), ...bloom(24, 70, 4, 17, 9, 'round', ['#ffe45c', '#f0bd1f'], 0.6), ...dot(24, 70, 2.6, '#8fae3c'), ...bloom(78, 68, 4, 17, 9, 'round', ['#ffe45c', '#f0bd1f'], 0.2), ...dot(78, 68, 2.6, '#8fae3c'), ...bloom(50, 38, 4, 36, 19, 'round', ['#ffe866', '#f2c222'], 0.78), ...stamens(50, 38, 6, 13, '#cddc72', '#e58f1f', 2.2), ...dot(50, 38, 4, '#8fae3c'), ...dot(36, 88, 3, '#a8c65a')],
  // 11 apricot: near white, red sepals between the petals
  () => [...line('M2 88Q22 82 40 64', TWIG, 4), ...ring(5, 0.63, (a) => petal(51, 49, a, 38, 8, 'point', ['#dd5a4e', '#b83a37'])), ...bloom(51, 49, 5, 42, 20, 'round', ['#fffaf7', '#f7cfc9']), ...stamens(51, 49, 13, 20, '#fff', '#efb03c', 1.9), ...dot(51, 49, 5, '#c8433f')],
  // 12 white plum: three together, green in the middle
  () => { const o = [...line('M50 100V56', TWIG, 4), ...leaf(48, 86, -1.1, 34, 9), ...leaf(52, 86, 1.1, 34, 9)]; for (const [x, y, a] of [[30, 58, 0.1], [71, 56, 0.5], [50, 28, 0.3]]) o.push(...ring(5, a + 0.63, (b) => leaf(x, y, b, 18, 5)), ...bloom(x, y, 5, 24, 11, 'spoon', WHITE, a), ...stamens(x, y, 8, 13, '#fff', '#f4c846', 1.6), ...dot(x, y, 3.2, '#9cc46a')); return o; },
  // 13 peach: pink with a point, dark in the middle, thin leaves
  () => [...leaf(50, 52, 2.05, 50, 8), ...leaf(50, 52, -2.05, 50, 8), ...leaf(50, 52, 2.6, 44, 7, DARK), ...bloom(50, 47, 5, 42, 21, 'peach', ['#ffa8c0', '#f0709a']), ...bloom(50, 47, 5, 19, 10, 'peach', ['#ee5f8b', '#d03e6e']), ...stamens(50, 47, 10, 19, '#ffe1ea', '#a92350', 1.9)],
  // 14 kerria: a round gold pompon among notched leaves
  () => [...line('M6 98Q26 74 50 50', '#6aa85e', 3), ...leaf(26, 78, -0.7, 34, 10), ...leaf(30, 74, 2.2, 34, 10), ...leaf(62, 42, 0.8, 40, 10), ...bloom(52, 46, 9, 39, 14, 'spoon', ['#ffd24a', '#efa21d']), ...bloom(52, 46, 7, 28, 12, 'spoon', ['#ffdd6c', '#f5b02c'], 0.4), ...bloom(52, 46, 5, 17, 9, 'spoon', ['#ffe994', '#fac24a'], 0.1)],
  // 15 briar rose: five hearts, white at the foot, a gold ring
  () => [...leaf(50, 52, 2.4, 49, 11, DARK), ...leaf(50, 52, -2.4, 49, 11, DARK), ...bloom(50, 47, 5, 43, 24, 'heart', ['#fbb0c8', '#ea789f']), ...bloom(50, 47, 5, 19, 10, 'round', ['#fff6f8', '#fbd9e4']), ...stamens(50, 47, 16, 14, '#ffeeb5', '#f1a52a', 2), ...dot(50, 47, 4, '#d9c25a')],
  // 16 crab apple: hanging on red stalks, buds like drops
  () => [...line('M6 10L94 6', TWIG, 5), ...leaf(80, 8, 2.4, 28, 9), ...leaf(20, 10, -2.6, 24, 8), ...line('M46 9Q42 24 46 50M50 9Q70 20 78 40M42 9Q26 18 21 40', '#c4465a', 2.4), ...petal(78, 38, PI, 23, 11, 'peach', ['#ec5a80', '#c73560']), ...petal(20, 38, PI, 21, 10, 'peach', ['#ec5a80', '#c73560']), ...bloom(47, 66, 5, 31, 16, 'round', ['#ffeaf0', '#f59ab4'], 0.3), ...stamens(47, 66, 10, 13, '#fff', '#f2b33a', 1.8), ...dot(47, 66, 3, '#d2486f')],
  // 17 pear: white, with dark grains
  () => [...leaf(50, 50, 1.0, 50, 12), ...leaf(50, 50, -1.2, 50, 12), ...leaf(50, 50, 3.0, 50, 12), ...bloom(50, 50, 5, 41, 20, 'round', WHITE), ...stamens(50, 50, 11, 19, '#e9f0dc', '#7b2a4d', 2.5), ...dot(50, 50, 4.6, '#a9c86a')],
  // 18 magnolia: a goblet, purple without, white within
  () => [...line('M50 100V78', TWIG, 5), ...petal(50, 78, -0.78, 56, 14, 'peach', ['#fff7fb', '#f0d3e4']), ...petal(50, 78, 0.78, 56, 14, 'peach', ['#fff7fb', '#eac6dc']), ...petal(50, 78, -0.2, 66, 16, 'peach', ['#fff3f9', '#eed0e2']), ...petal(50, 78, 0.24, 66, 16, 'peach', ['#fff3f9', '#eed0e2']), ...petal(50, 80, -0.48, 54, 15, 'peach', ['#d58cc4', '#b465a6']), ...petal(50, 80, 0.48, 54, 15, 'peach', ['#c97ab8', '#a35597']), ...petal(50, 82, 0, 56, 17, 'peach', ['#dc9acd', '#bb6dae']), ...petal(50, 88, -0.9, 18, 6, 'point', DARK), ...petal(50, 88, 0.9, 18, 6, 'point', DARK)],
  // 19 paulownia: lilac bells on a stalk
  () => { const bell = (x, y, s, a) => { const c = Math.cos(a), n = Math.sin(a), p = (u, v) => [x + (u * c - v * n) * s, y + (u * n + v * c) * s], T = (col, ...q) => { const o = []; for (let i = 0; i < q.length; i += 2) o.push(...p(q[i], q[i + 1])); return poly(col, ...o); };
    return [...T('#8f6a4c', -5, -3, 5, -3, 7, 5, -7, 5), ...T('#d9c0ee', -7, 4, 0, 4, 0, 32, -13, 30), ...T('#b48fd8', 7, 4, 0, 4, 0, 32, 13, 30), ...T('#e9d8f6', -13, 30, 0, 32, -5, 42, -16, 38), ...T('#c9a9e4', 13, 30, 0, 32, 5, 42, 16, 38), ...T('#fff3cf', -4, 32, 4, 32, 0, 40)]; };
    return [...line('M50 2V30M50 8Q30 12 22 22M50 8Q70 12 78 20', TWIG, 4), ...bell(22, 26, 1.05, 0.18), ...bell(78, 24, 1.05, -0.18), ...bell(50, 38, 1.35, 0)]; },
  // 20 wheat: an ear, its small grains hanging out
  () => { const o = [...line('M50 100V20', '#a9b34e', 3)]; for (let i = 0; i < 6; i++) { const y = 74 - i * 10.5; o.push(...line(`M50 ${y}L${24 + i * 1.5} ${y - 34}M50 ${y}L${76 - i * 1.5} ${y - 34}`, '#dcc36a', 1.4), ...petal(49, y, -0.62, 23, 7, 'point', ['#f1da7c', '#d2b04a']), ...petal(51, y, 0.62, 23, 7, 'point', ['#e8cd66', '#bf9a38']), ...dot(33 + (i % 2) * 3, y - 6, 2.3, '#fff3b0'), ...dot(67 - (i % 2) * 3, y - 6, 2.3, '#fff3b0')); } o.push(...petal(50, 14, 0, 14, 5, 'point', ['#f1da7c', '#d2b04a']), ...petal(50, 98, -1.0, 40, 5, 'point', LEAF)); return o; },
  // 21 willow: catkins, and down on the wind
  () => { const o = [...line('M8 4Q46 10 50 40M26 6Q74 14 78 34', '#8aa24e', 3), ...leaf(30, 9, 2.7, 34, 5), ...leaf(64, 17, 0.7, 28, 5)], cat = (x, y, n) => { for (let i = 0; i < n; i++) { const w = 9 * Math.sin((i + 0.8) / (n + 0.4) * PI); o.push(...petal(x, y + i * 6, -2.0, w + 4, 3.6, 'point', ['#eef0a4', '#c9d267']), ...petal(x, y + i * 6, 2.0, w + 4, 3.6, 'point', ['#dfe384', '#b3bf4e'])); } }; cat(50, 38, 9); cat(78, 32, 6);
    for (const [x, y, r] of [[22, 58, 11], [30, 86, 8], [86, 88, 9]]) o.push(...ring(7, 0.2, (a) => line(`M${x} ${y}L${r1(x + Math.sin(a) * r)} ${r1(y - Math.cos(a) * r)}`, '#ffffff', 2.4)), ...ring(7, 0.2, (a) => line(`M${x} ${y}L${r1(x + Math.sin(a) * r)} ${r1(y - Math.cos(a) * r)}`, '#c9d6e2', 1)), ...dot(x, y, 2, '#c9a25c')); return o; },
  // 22 peony: sheet over sheet of crimson
  () => [...leaf(50, 54, 2.1, 48, 13, DARK), ...leaf(50, 54, -2.1, 48, 13, DARK), ...bloom(50, 48, 8, 44, 19, 'heart', ['#d8386a', '#ad2050']), ...bloom(50, 48, 7, 35, 17, 'heart', ['#e8547f', '#c22f5f'], 0.35), ...bloom(50, 48, 6, 26, 14, 'heart', ['#f47c9d', '#d9446f'], 0.1), ...bloom(50, 48, 5, 16, 10, 'heart', ['#fda9bf', '#ea6b8e'], 0.5), ...stamens(50, 48, 7, 6, '#ffe7a5', '#f7bd3f', 1.9)],
  // 23 bramble rose: white over white, a thorny stem
  () => [...line('M50 100V60M50 88L58 82M50 78L42 72', '#6b9a58', 3.6), ...leaf(50, 92, -1.2, 40, 11, DARK), ...leaf(50, 92, 1.2, 40, 11, DARK), ...bloom(50, 44, 5, 42, 23, 'heart', CREAM), ...bloom(50, 44, 5, 31, 18, 'heart', ['#ffffff', '#f1e8d2'], 0.63), ...bloom(50, 44, 5, 20, 13, 'heart', CREAM, 0.2), ...stamens(50, 44, 8, 7, '#ffe9a6', '#efae34', 1.8)],
  // 24 chinaberry: small lilac stars, dark in the throat
  () => { const o = [...line('M50 100Q50 70 50 44M50 78Q34 72 26 54M50 78Q68 72 75 52M50 60Q38 44 36 28M50 60Q62 44 66 24', '#7d9a55', 2.4), ...leaf(50, 96, -1.1, 34, 8), ...leaf(50, 96, 1.1, 34, 8)]; for (const [x, y, a] of [[25, 54, 0.2], [76, 51, 0.5], [50, 47, 0], [35, 25, 0.4], [67, 22, 0.1]]) o.push(...bloom(x, y, 5, 18, 5, 'strap', ['#efe2fb', '#bb99e2'], a), ...dot(x, y, 4, '#5b2a7d'), ...dot(x, y, 1.6, '#f7cf55')); return o; },
];

// ================================================================== the places
const cloud = (y, c) => [[`M4 ${y + 14}c-3-10 12-14 17-6 3-13 23-13 26-1 8-7 21-3 20 5 9-5 20 0 18 8-1 6-7 7-12 7H12c-5 0-8-6-8-13z`, c || '#ffffff']];
const P = {
  home: () => [...dot(50, 40, 32, '#fbe3a0'), [`M50 8a32 32 0 0 1 0 64Z`, '#f3cc72'], ...poly('#e8553f', 24, 34, 32, 34, 30, 92, 21, 92), ...poly('#bf3a2c', 68, 34, 76, 34, 79, 92, 70, 92), ...poly('#e8553f', 15, 46, 50, 46, 50, 53, 15, 53), ...poly('#c9402f', 50, 46, 85, 46, 85, 53, 50, 53), ...poly('#3b3358', 6, 20, 50, 25, 50, 31, 9, 27), ...poly('#2b2546', 94, 20, 50, 25, 50, 31, 91, 27), ...poly('#e8553f', 13, 28, 50, 31, 50, 38, 15, 35), ...poly('#bf3a2c', 87, 28, 50, 31, 50, 38, 85, 35), ...poly('#f0a83a', 46, 38, 54, 38, 54, 46, 46, 46)],
  pillars: () => { const o = [], col = (x, w, y) => { for (let i = 0, q = y; q < 88; i++, q += 13) { const d = (i % 2) * 2; o.push(...poly(i % 2 ? '#edcfa0' : '#f6dfb4', x - d, q, x + w / 2, q, x + w / 2, q + 13, x - d, q + 13), ...poly(i % 2 ? '#cfa56f' : '#ddb884', x + w / 2, q, x + w + d, q, x + w + d, q + 13, x + w / 2, q + 13)); } o.push(...poly('#8fcb84', x - 4, y, x + w / 2, y - 9, x + w / 2, y), ...poly('#4f9d68', x + w + 4, y, x + w / 2, y - 9, x + w / 2, y)); }; col(14, 18, 44); col(68, 17, 34); col(38, 22, 14); return o.concat(cloud(80)); },
  ridge: () => [...cloud(70, '#d9e8ee'), ...poly('#8a5b46', 46, 80, 54, 80, 55, 97, 45, 97), ...[[58, 86, 34], [38, 64, 28], [18, 42, 21]].flatMap(([a, b, w]) => [...poly('#5fae9b', 50, a - 16, 50, b, 50 - w, b), ...poly('#2f7f78', 50, a - 16, 50, b, 50 + w, b)]), ...cloud(76)],
  maple: () => { const R = [[0, 46], [0.36, 22], [0.78, 42], [1.12, 20], [1.62, 40], [1.95, 18], [2.5, 24], [2.95, 9]], L = [], Q = []; for (const [a, r] of R) { L.push(50 - Math.sin(a) * r, 50 - Math.cos(a) * r); Q.push(50 + Math.sin(a) * r, 50 - Math.cos(a) * r); } return [...line('M50 58Q51 80 58 98', '#b83a2a', 4), ...poly('#ee6a48', 50, 56, ...L), ...poly('#c93f2e', 50, 56, ...Q), ...line('M50 58V10M50 56L22 24M50 56L78 24M50 58L14 54M50 58L86 54', '#f9b18a', 1.4)]; },
  wisteria: () => { const o = [...poly('#d9cfe2', 0, 64, 50, 52, 50, 62, 0, 74), ...poly('#b9adc8', 100, 64, 50, 52, 50, 62, 100, 74), [`M6 74L6 96L20 96Q20 80 34 78Q48 80 48 96L52 96Q52 80 66 78Q80 80 80 96L94 96L94 74L50 62Z`, '#c9bdd6']]; for (const [x, n] of [[14, 5], [32, 7], [52, 5], [70, 8], [88, 5]]) for (let i = 0; i < n; i++) { const w = 8 * (1 - i / (n + 1)); o.push(...petal(x, 2 + i * 6, PI - 0.5, 9, w * 0.7, 'round', ['#cdb0ec', '#a884d6']), ...petal(x, 2 + i * 6, PI + 0.5, 9, w * 0.7, 'round', ['#e3d0f7', '#bd9be2'])); } o.push(...line('M2 3Q50 8 98 2', '#6aa85e', 4)); return o; },
  lanterns: () => { const o = [...line('M50 0V14', '#8a5b46', 3), ...poly('#f0a83a', 36, 12, 64, 12, 68, 21, 32, 21)]; for (let i = 0; i < 6; i++) { const t = (k) => 32 + 6 * k, m = (k) => 12 + 12.67 * k, c = ['#e8553f', '#f27a5f', '#f58d6e', '#e8553f', '#cf4433', '#b53528'][i]; o.push(...poly(c, t(i), 21, t(i + 1), 21, m(i + 1), 46, m(i), 46), ...poly(c, m(i), 46, m(i + 1), 46, t(i + 1), 71, t(i), 71)); } return [...o, ...poly('#f0a83a', 32, 71, 68, 71, 64, 79, 36, 79), ...poly('#d8412c', 46, 79, 50, 79, 50, 99, 43, 99), ...poly('#f0a83a', 50, 79, 54, 79, 57, 99, 50, 99)]; },
  terraces: () => { const o = []; for (let i = 0; i < 5; i++) { const y = 18 + i * 16, x = 34 - i * 8, w = 66 - i * 14; o.push([`M${x} ${y + 6}Q${x + 40} ${y - 8} 100 ${y - 4 + i}L100 100L${x - 8} 100Z`, ['#a8d889', '#86c777', '#6ab56b', '#51a064', '#3f8c5e'][i]], [`M${x + 6} ${y + 7}Q${x + 42} ${y - 5} 100 ${y}L100 ${y + 6}Q${x + 44} ${y + 2} ${x + 8} ${y + 12}Z`, w > 0 ? '#bfe6ee' : '#bfe6ee']); } return o; },
  mirror: () => [...poly('#bfe3ee', 2, 74, 98, 74, 90, 88, 10, 88), ...poly('#8fc6dc', 18, 80, 82, 80, 76, 86, 24, 86), ...poly('#3f63ad', 48, 44, 22, 8, 40, 14, 62, 38), ...poly('#6f93d8', 48, 44, 22, 8, 12, 24, 36, 48), ...poly('#ffffff', 36, 48, 62, 38, 72, 46, 52, 60), ...poly('#4f74c0', 62, 38, 72, 46, 52, 60, 40, 47), ...poly('#e8553f', 66, 40, 78, 32, 82, 42, 72, 47), ...poly('#f0a83a', 81, 36, 94, 41, 81, 42), ...poly('#2f4d92', 36, 48, 8, 60, 20, 62, 12, 70, 42, 58), ...line('M88 34L96 50', '#8a5b46', 3)],
  frost: () => { const o = []; for (let k = 0; k < 6; k++) { const a = k * PI / 3, s = Math.sin(a), c = Math.cos(a), q = (u, v) => [50 + u * c + v * s, 50 + u * s - v * c]; o.push(...poly('#e6f6fd', ...q(0, 0), ...q(-7, 14), ...q(0, 47)), ...poly('#8fc2e2', ...q(0, 0), ...q(7, 14), ...q(0, 47)), ...poly('#bfe0f2', ...q(0, 20), ...q(-15, 36), ...q(-11, 40), ...q(0, 30)), ...poly('#6fa6d2', ...q(0, 20), ...q(15, 36), ...q(11, 40), ...q(0, 30))); } return [...o, ...dot(50, 50, 7, '#ffffff')]; },
  vista: () => [...dot(66, 34, 24, '#fbe9b4'), ...line('M30 8Q88 50 30 92', '#8f3a2a', 7), ...line('M30 8Q88 50 30 92', '#d9543f', 3.4), ...line('M30 8L18 50L30 92', '#fffdf4', 1.8), ...line('M30 8L18 50L30 92', '#6f6b88', 0.8), ...line('M10 50H86', '#8a5b46', 3), ...poly('#f0a83a', 82, 43, 97, 50, 82, 50), ...poly('#cf8420', 82, 57, 97, 50, 82, 50), ...poly('#ffffff', 4, 42, 16, 42, 24, 50, 12, 50), ...poly('#d9dfe8', 4, 58, 16, 58, 24, 50, 12, 50)],
  moon: () => [...dot(50, 48, 42, '#fdeebb'), ['M50 6a42 42 0 0 1 0 84Q74 70 74 48T50 6Z', '#f2d383'], ...line('M46 84Q44 62 52 40M49 60L36 46M51 52L64 40', '#8a5b46', 4), ...dot(34, 42, 11, '#6fb06c'), ...dot(66, 36, 12, '#4f9d68'), ...dot(51, 28, 13, '#86c777'), ...dot(46, 27, 2, '#f7bd3f'), ...dot(57, 32, 2, '#f7bd3f'), ...dot(32, 40, 2, '#f7bd3f'), ...dot(68, 34, 2, '#f7bd3f'), ...poly('#e9d9a2', 14, 84, 86, 84, 78, 94, 22, 94)],
  fair: () => { const o = [...line('M50 98V22M50 70Q30 64 22 46M50 70Q70 64 78 46M50 50Q36 44 34 28M50 50Q64 44 66 28', '#8a5b46', 5)]; for (const [x, y, c] of [[22, 44, 0], [78, 44, 1], [34, 24, 1], [66, 24, 0], [50, 14, 1], [36, 62, 1], [64, 62, 0]]) { const K = c ? ['#ffd675', '#f0a83a'] : ['#f27a5f', '#d8412c']; o.push(...poly(K[0], x - 5, y - 8, x, y - 8, x, y + 9, x - 5, y + 9, x - 9, y), ...poly(K[1], x + 5, y - 8, x, y - 8, x, y + 9, x + 5, y + 9, x + 9, y)); } return [...o, ...poly('#cfe5a5', 14, 92, 86, 92, 78, 99, 22, 99)]; },
};

// ================================================================== the picture
const memo = new Map();
const parts = (n) => F[Math.max(1, Math.min(24, n | 0)) - 1](), place = (id) => (P[id] || P.home)();
function markup(key, get) {
  let m = memo.get(key); if (m) return m;
  const L = get(), fills = L.filter((e) => e[1] !== 'none').map((e) => e[0]).join(''), lines = L.filter((e) => e[1] === 'none');
  m = `<path class="fl-cut" d="${fills}"/>` + lines.map((e) => `<path class="fl-cutl" d="${e[0]}" stroke-width="${e[3] + 6}"/>`).join('') + L.map((e) => (e[1] === 'none' ? `<path d="${e[0]}" fill="none" stroke="${e[2]}" stroke-width="${e[3]}" stroke-linecap="round"/>` : `<path d="${e[0]}" fill="${e[1]}"/>`)).join('');
  memo.set(key, m); return m;
}
const BUD = '<path class="fl-none" d="M50 90C28 78 26 44 50 14C74 44 72 78 50 90ZM50 90V14M34 62Q18 56 14 40M66 62Q82 56 86 40"/>';
function svg(inner, px, cls, o) {
  const t = root.document.createElement('span'); t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-7 -7 114 114" width="${px}" height="${px}" class="flo${cls}"${o && o.label ? ` role="img" aria-label="${String(o.label).replace(/["<&]/g, '')}"` : ' aria-hidden="true"'}>${inner}</svg>`;
  return t.firstChild;
}
const flower = (n, px, o) => svg(o && o.blank ? BUD : markup('f' + n, () => parts(n)), px || 44, o && o.blank ? ' blank' : '', o);
flower.station = (id, px, o) => svg(markup('p' + id, () => place(id)), px || 64, ' sta' + (o && o.blank ? ' blank' : ''), o);
flower.parts = parts; flower.place = place; flower.COUNT = F.length; flower.PLACES = Object.keys(P);
WB.flower = flower;
})(typeof globalThis !== 'undefined' ? globalThis : this);
