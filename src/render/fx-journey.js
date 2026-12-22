/* WB.fxJourney — the pictures of the journey (owner: arts, round 8r; contract docs/api/quest.md §in the world). All of it is cut and folded paper:
     the red thread    a narrow ribbon from her hand along a soft arc to the next place (≤ 400 m; round a rock by the waypoint vx vy vz), its paler
                       back shows where it turns; a folded swallow flies 26–36 m ahead of her along it. s.quest.thread > 0 (8 s); it leaves through her fingers
     the letter        方胜 turns over the head of whoever has a word for her (≤ 120 m), its two ends hang down
     the thing         hangs from her hand on a red thread and shows its state: the leaf is pulled away, frost shrinks and drips, the red thread runs
                       back, the packet tilts and spills, the cassia loses its blossoms (s.quest.carry {id, k})
     the hand-over     a thing flies from hand to hand; delivered it opens as a flower of its own paper; lost it folds itself into a swallow and goes home
     the flower        `flower:<n>`: the bell throws the n-th of the twenty-four (FLOWER: petals, colours, cup, width, tip, layers), then a shower of it
     the glint         where the pendant lies in the shallow water · the lamps: one on the fair's tree for every word delivered
   Drawn by WB.fxPaper / the figures of WB.fxArts, called once per frame by fx.js. Hidden in duels, endings and photo mode. No per-frame allocation.
   Dev: WB.fxJourney.demo(kind, n) — 'flower' n · 'done' id · 'lost' id · 'take' id · still = share 0..1 at which every thrown piece stands
   · snap = true: nothing eases in (for pictures). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {}, FP = WB.fxPaper, FA = WB.fxArts, CO = WB.colour; if (!FP || !FA) return;
const F = FP.F, ID = FP.ID, pen = FP.pen, C = FP.col, smooth = FP.smooth, rnd = FP.rnd, { FIG, PAP, pose, facing, ground, st } = FA, { tri, quad, push, pop, hinge, paper, move, stretch, mirror } = pen;
const TAU = Math.PI * 2, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), P3 = (c) => FP.pack(CO.lin(c));
const WHITE = C('white'), INK = C('ink'), GOLD = C('way'), RED = C('f_thread'), ROSE = P3([0.86, 0.075, 22]), LEAF = P3([0.56, 0.11, 145]), TWIG = P3([0.44, 0.06, 55]), FROST = P3([0.94, 0.03, 220]), FROSTD = P3([0.72, 0.09, 238]);
const HX = new Float64Array(3), T3 = new Float64Array(3);

// ================================================================== the twenty-four flowers: [petals, front, back, heart, cup 0..1.2, half width, tip 0 point 1 round 2 notched, layers, size, how many fly]
const D = [
  [5, [0.70, 0.17, 6], [0.90, 0.05, 10], [0.90, 0.14, 90], 0.22, 0.36, 1, 1, 1.0, 14], [7, [0.55, 0.20, 24], [0.68, 0.17, 20], [0.86, 0.15, 86], 0.42, 0.33, 1, 2, 1.2, 10], [6, [0.97, 0.012, 95], [0.90, 0.05, 110], [0.76, 0.17, 62], 0.2, 0.25, 0, 1, 1.0, 14],
  [4, [0.95, 0.03, 350], [0.66, 0.15, 345], [0.72, 0.13, 350], 0.35, 0.24, 0, 1, 0.7, 20], [5, [0.88, 0.10, 118], [0.74, 0.12, 128], [0.52, 0.15, 335], 0.55, 0.15, 0, 1, 1.1, 10], [5, [0.97, 0.010, 90], [0.90, 0.03, 130], [0.86, 0.15, 90], 0.3, 0.27, 1, 1, 0.66, 22],
  [6, [0.90, 0.17, 98], [0.80, 0.16, 82], [0.72, 0.15, 70], 0.18, 0.22, 1, 1, 0.8, 18], [5, [0.93, 0.045, 5], [0.86, 0.08, 5], [0.72, 0.15, 12], 0.25, 0.33, 2, 1, 0.95, 16], [8, [0.96, 0.02, 60], [0.74, 0.11, 340], [0.80, 0.12, 110], 1.0, 0.24, 1, 1, 1.25, 9],
  [4, [0.90, 0.18, 102], [0.84, 0.17, 92], [0.70, 0.13, 125], 0.2, 0.33, 1, 1, 0.62, 26], [5, [0.95, 0.03, 15], [0.72, 0.16, 18], [0.70, 0.17, 22], 0.2, 0.36, 1, 1, 0.95, 16], [5, [0.98, 0.008, 95], [0.93, 0.03, 120], [0.84, 0.12, 100], 0.22, 0.3, 1, 1, 0.7, 24],
  [5, [0.76, 0.15, 358], [0.88, 0.07, 355], [0.62, 0.19, 12], 0.28, 0.33, 0, 1, 1.0, 16], [6, [0.84, 0.17, 80], [0.74, 0.16, 66], [0.68, 0.15, 60], 0.4, 0.3, 2, 2, 0.9, 14], [5, [0.80, 0.12, 2], [0.93, 0.04, 5], [0.88, 0.15, 92], 0.16, 0.37, 2, 1, 1.05, 14],
  [5, [0.88, 0.08, 8], [0.62, 0.19, 14], [0.86, 0.14, 88], 0.5, 0.33, 1, 1, 0.95, 16], [5, [0.98, 0.006, 90], [0.94, 0.02, 130], [0.50, 0.15, 12], 0.2, 0.37, 1, 1, 0.95, 18], [6, [0.95, 0.02, 330], [0.58, 0.15, 335], [0.70, 0.10, 110], 0.95, 0.3, 1, 1, 1.3, 9],
  [5, [0.82, 0.08, 305], [0.66, 0.13, 302], [0.90, 0.10, 95], 0.75, 0.3, 1, 1, 1.05, 12], [3, [0.86, 0.10, 108], [0.76, 0.11, 118], [0.92, 0.08, 98], 0.9, 0.17, 0, 1, 0.5, 30], [9, [0.98, 0.006, 95], [0.95, 0.02, 110], [0.90, 0.04, 105], 0.5, 0.08, 0, 2, 0.66, 26],
  [9, [0.70, 0.18, 350], [0.86, 0.09, 352], [0.90, 0.15, 90], 0.34, 0.3, 2, 3, 1.4, 8], [6, [0.97, 0.018, 115], [0.90, 0.06, 125], [0.84, 0.13, 100], 0.36, 0.31, 1, 2, 1.0, 14], [5, [0.84, 0.07, 300], [0.92, 0.035, 305], [0.42, 0.14, 300], 0.14, 0.17, 1, 1, 0.8, 24],
];
const FLOWER = D.map((q) => ({ n: q[0], a: P3(q[1]), b: P3(q[2]), h: P3(q[3]), cup: q[4], w: q[5], tip: q[6], lay: q[7], s: q[8], k: q[9] }));
/** Flower q (1–24) in the frame the caller set, opened o; cup is raised by up while it is a bud. */
function blossom(q, o, up) { const f = FLOWER[(q - 1) % 24]; for (let l = 0; l < f.lay; l++) FIG.flower(clamp01(o * (1 + 0.25 * l) - 0.12 * l), f.n - (l === 2 ? 3 : 0), l & 1 ? f.b : f.a, l & 1 ? f.a : f.b, f.h, WHITE, Math.min(1.35, f.cup + 0.32 * l + (up || 0)), f.w * (1 - 0.12 * l), f.tip, 1 - 0.24 * l, l * 0.42); }

// ================================================================== the things she carries
const EC = Object.create(null); // errand id → its paper {a, b, c}
const coat = (id) => { let e = EC[id]; if (!e) { const p = WB.quest && WB.quest.PAPER && WB.quest.PAPER[id], c = p && p.c; e = EC[id] = c ? { a: P3(c[0]), b: P3(c[1]), c: P3(c[2]) } : { a: ROSE, b: RED, c: GOLD }; } return e; };
/** A leaf of the wood: seven points of one folded sheet, +z its face, stem down. */
const LP = [[0, 1], [0.24, 0.52], [0.78, 0.66], [0.52, 0.16], [0.88, -0.14], [0.36, -0.2], [0.3, -0.56], [0, -0.36]];
function mapleLeaf(a, b, vein, bend) { for (let m = 0; m < 2; m++) { push(); if (m) mirrorX(); hinge(0, 0, 0, 0, 1, 0, -0.28 - 0.5 * bend); paper(a, b, WHITE, 0.035, 0.3); for (let i = 0; i < 7; i++) { const p = LP[i], q = LP[i + 1]; if (m) tri(0, 0, 0, p[0], p[1], 0, q[0], q[1], 0, 2, i & 1 ? 0.92 : 1.03); else tri(0, 0, 0, q[0], q[1], 0, p[0], p[1], 0, 2, i & 1 ? 0.88 : 0.98); } pop(); } paper(vein, vein, vein, 0, 0.1); quad(-0.02, -0.95, 0.02, 0.02, -0.95, 0.02, 0.03, -0.3, 0.02, -0.03, -0.3, 0.02, 0, 1); }
const mirrorX = () => stretch(-1, 1, 1);
/** A box of folded paper: half sizes, its lid by a band of the second colour. */
function packet(w, h, d, a, b, band) {
  paper(a, b, WHITE, 0.03, 0.3); quad(-w, -h, d, w, -h, d, w, h, d, -w, h, d, 0, 1.03); quad(w, -h, -d, -w, -h, -d, -w, h, -d, w, h, -d, 0, 0.9); quad(w, -h, d, w, -h, -d, w, h, -d, w, h, d, 0, 0.86); quad(-w, -h, -d, -w, -h, d, -w, h, d, -w, h, -d, 0, 0.94);
  tri(-w, h, d, w, h, d, 0, h * 1.5, 0, 0, 1.06); tri(w, h, d, w, h, -d, 0, h * 1.5, 0, 0, 0.94); tri(w, h, -d, -w, h, -d, 0, h * 1.5, 0, 0, 0.9); tri(-w, h, -d, -w, h, d, 0, h * 1.5, 0, 0, 1); paper(band, a, band, 0, 0.3); const e = 0.02; quad(-0.1, -h, d + e, 0.1, -h, d + e, 0.1, h, d + e, -0.1, h, d + e, 0, 1); quad(-w, -0.1, d + e, w, -0.1, d + e, w, 0.1, d + e, -w, 0.1, d + e, 0, 0.95); quad(w + e, -0.1, d, w + e, -0.1, -d, w + e, 0.1, -d, w + e, 0.1, d, 0, 0.86); quad(-w - e, -0.1, -d, -w - e, -0.1, d, -w - e, 0.1, d, -w - e, 0.1, -d, 0, 0.92);
}
/** The thing `id` at (x, y, z), radius s, turned by yaw; k 1..0 its state, T the clock, (wx, wz) where the wind of her flight pulls it. */
function thing(id, x, y, z, s, k, T, pull) {
  const K = coat(id), w = 1 - k;
  if (id === 'leaf') { facing(x, y, z, s * 1.1, 0.25 * Math.sin(T * 3.1) + w * 1.1 * Math.sin(T * 13)); push(); hinge(0, 0, 0, 1, 0, 0, -0.35 - 0.5 * w + (0.18 + 0.5 * w) * Math.sin(T * (6 + 12 * w))); mapleLeaf(K.a, K.b, K.c, 0.5 * Math.sin(T * 9) * (0.3 + w)); pen.paper(INK, INK, INK, 0, 0); for (let i = 0; i < 4; i++) quad(-0.2 + (i & 1) * 0.26, 0.42 - i * 0.17, 0.09, 0.0 + (i & 1) * 0.26, 0.42 - i * 0.17, 0.09, 0.0 + (i & 1) * 0.26, 0.47 - i * 0.17, 0.09, -0.2 + (i & 1) * 0.26, 0.47 - i * 0.17, 0.09, 0, 1); pop(); }
  else if (id === 'frost') { const q = s * (0.4 + 0.75 * k); facing(x, y, z, q, T * 0.5); FIG.snow(1, 0, 0); if (w > 0.06 && rnd() < w * 0.16) FP.bit(ID.chip, x, y - q * 0.8, z, 0, -1.2, 0, 0.05, 0.7, FROST, FROSTD, 0.4, 7, 0.4, 3); }
  else if (id === 'thread') { const q = s * (0.55 + 0.45 * k), sp = T * (w > 0.02 ? 14 : 1.2); pose(x, y, z, F.right[0], 0.15, F.right[2], 0, 1, 0, q); push(); hinge(0, 0, 0, 1, 0, 0, sp); const n = 6, r0 = 0.5 + 0.22 * k; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + TAU / n, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); paper(RED, K.b, WHITE, 0.02, 0.35).print(8, ROSE, 6); quad(-0.62, ca * r0, sa * r0, 0.62, ca * r0, sa * r0, 0.62, cb * r0, sb * r0, -0.62, cb * r0, sb * r0, 0, i & 1 ? 0.88 : 1.04, 1); paper(WHITE, GOLD, WHITE, 0.03, 0.3); for (let m = -1; m <= 1; m += 2) { if (m > 0) tri(0.66, 0, 0, 0.66, ca * 0.86, sa * 0.86, 0.66, cb * 0.86, sb * 0.86, 2, i & 1 ? 0.9 : 1); else tri(-0.66, 0, 0, -0.66, cb * 0.86, sb * 0.86, -0.66, ca * 0.86, sa * 0.86, 2, i & 1 ? 0.9 : 1); } } pop();
    let px = x, py = y, pz = z; const L = 1.2 + 13 * w, n1 = 9; for (let i = 1; i <= n1; i++) { const u = i / n1, nx = x + pull[0] * L * u + F.right[0] * 0.3 * Math.sin(u * 7 - T * 5) * u, ny = y + pull[1] * L * u - 0.8 * u * (1 - 0.6 * w) + 0.3 * Math.sin(u * 5 - T * 6) * u, nz = z + pull[2] * L * u + F.right[2] * 0.3 * Math.sin(u * 7 - T * 5) * u; FP.rib(px, py, pz, 0.018, nx, ny, nz, 0.016 * (1 - 0.6 * u), 0, 0, 0, (i - 1) * 0.3, 0, 0, 0, i * 0.3, RED, ROSE, 0.3, 0); px = nx; py = ny; pz = nz; } }
  else if (id === 'drug') { pose(x, y, z, F.right[0], 0, F.right[2], 0, 1, 0, s); push(); hinge(0, 0.5, 0, 0, 0, 1, 0.08 * Math.sin(T * 3) + w * 1.35 * Math.sign(Math.sin(T * 0.7) || 1)); packet(0.62, 0.46, 0.34, K.a, K.c, RED); pop(); if (w > 0.08 && rnd() < w * 0.3) FP.bit(ID.chip, x + (rnd() - 0.5) * 0.3, y, z, (rnd() - 0.5) * 0.4, -0.6, (rnd() - 0.5) * 0.4, 0.04, 0.8, WHITE, K.a, 0.6, 4, 0.5, 4); }
  else if (id === 'card') { facing(x, y, z, s * 0.95, 0.1 * Math.sin(T * 2.4)); push(); hinge(0, 0, 0, 0, 1, 0, 0.5 * Math.sin(T * 1.3)); paper(RED, K.b, WHITE, 0.035, 0.3).print(3, P3C.redD, 2.6); quad(-0.86, -0.56, 0, 0.86, -0.56, 0, 0.86, 0.56, 0, -0.86, 0.56, 0, 15, 1); paper(K.b, RED, WHITE, 0.03, 0.35); tri(-0.86, 0.56, 0.05, 0, -0.1, 0.05, 0.86, 0.56, 0.05, 3, 1.03); paper(RED, RED, WHITE, 0.03, 0.4); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = a + TAU / 6; tri(0, -0.08, 0.09, Math.cos(a) * 0.17, -0.08 + Math.sin(a) * 0.17, 0.08, Math.cos(b) * 0.17, -0.08 + Math.sin(b) * 0.17, 0.08, 2, i & 1 ? 0.88 : 1.05); } pop(); }
  else if (id === 'arrow') { pose(x - pull[0] * 0.3, y + 0.45, z - pull[2] * 0.3, 0.25 * F.right[0] + pull[0] * 0.3, -1, 0.25 * F.right[2] + pull[2] * 0.3, F.right[0], 0, F.right[2], s * 3.0); FIG.arrow(1, 0, 1.5); }
  else if (id === 'pearl') { facing(x, y, z, s * 0.8, 0.2 * Math.sin(T * 2)); push(); hinge(0, 0, 0, 0, 1, 0, 0.7 * Math.sin(T * 1.6)); jade(); pop(); FP.rib(x, y - s * 0.75, z, 0.04, x + pull[0] * 0.1, y - s * 1.7, z + pull[2] * 0.1, 0.07, 0, 0, 0, 0, 0, 0, 0, 1, RED, ROSE, 0.3, 0); }
  else if (id === 'rope') { for (let i = 0; i < 3; i++) { const t = 0.35 * Math.sin(T * 2.2) + i * 0.2; FP.ringcut(x, y - i * 0.03, z, F.fwd[0] * Math.cos(t) + F.right[0] * Math.sin(t), 0.25, F.fwd[2] * Math.cos(t) + F.right[2] * Math.sin(t), s * (0.78 - i * 0.1), s * 0.1, i & 1 ? K.b : K.a, K.c, 0.2); } FP.rib(x, y + s * 0.95, z, s * 0.12, x, y - s * 0.95, z, s * 0.12, 0, 0, 0, 0, 0, 0, 0, 1, K.c, K.b, 0.2, 0); }
  else { // twig · flower: a sprig with leaves or with blossoms that fall one by one
    const fl = id === 'flower', n = 5, hold = fl ? Math.round(1 + 4 * k) : n, sx = F.right[0], sz = F.right[2], t = 0.2 * Math.sin(T * 2.1) + (fl ? w * 0.4 * Math.sin(T * 11) : 0), ux = sx * Math.sin(t + 0.4), uy = Math.cos(t + 0.4), uz = sz * Math.sin(t + 0.4), L = s * 2.3; FP.rib(x - ux * L * 0.5, y - uy * L * 0.5, z - uz * L * 0.5, 0.032, x + ux * L * 0.5, y + uy * L * 0.5, z + uz * L * 0.5, 0.014, 0, 0, 0, 0, 0, 0, 0, 1, TWIG, WHITE, 0.2, 0);
    for (let i = 0; i < n; i++) { const u = (i + 0.7) / n - 0.5, sd = i & 1 ? 1 : -1, px = x + ux * L * u + sx * sd * s * 0.36 * uy, py = y + uy * L * u + s * 0.1 - sd * s * 0.2 * (ux * sx + uz * sz), pz = z + uz * L * u + sz * sd * s * 0.36 * uy; if (i < hold && fl) { FP.faceEye(px, py, pz, i + 0.2 * Math.sin(T * 3 + i)); FP.put(ID.blossom, px, py, pz, s * 0.44, GOLD, C('wayD'), 0.2 * Math.sin(T * 4 + i), 0.5); FP.faceEye(px, py - s * 0.2, pz, 2 + i); FP.put(ID.leaf, px - sx * sd * s * 0.2, py - s * 0.16, pz - sz * sd * s * 0.2, s * 0.3, LEAF, K.a, 0.2, 0.2); } else if (!fl) { FP.faceEye(px, py, pz, sd * (0.9 + 0.2 * Math.sin(T * 3 + i)) + 0.4); FP.put(ID.leaf, px, py, pz, s * 0.5, i % 3 === 1 ? K.b : LEAF, K.a, 0.3 * Math.sin(T * 4 + i), 0.25); } }
    if (fl && w > 0.05 && rnd() < w * 0.09) FP.bit(ID.petal, x, y, z, pull[0] * 3, -0.4, pull[2] * 3, 0.07, 1.4, GOLD, C('wayD'), 0.8, 2.2, 0.8, 5); }
}
const P3C = { redD: P3([0.50, 0.17, 26]), jade: P3([0.80, 0.085, 172]), jadeD: P3([0.62, 0.09, 178]), jadeW: P3([0.95, 0.03, 160]) };
/** The pendant: a pierced ring of jade paper, eight facets, +z its face. */
function jade() { paper(P3C.jade, P3C.jadeD, P3C.jadeW, 0.03, 0.6); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = a + TAU / 8, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); quad(ca * 0.34, sa * 0.34, 0.03, ca, sa, 0, cb, sb, 0, cb * 0.34, sb * 0.34, 0.03, 10, i & 1 ? 0.88 : 1.05); } paper(GOLD, WHITE, WHITE, 0.02, 0.6); quad(-0.13, 0.95, 0.03, 0.13, 0.95, 0.03, 0.09, 1.28, 0.02, -0.09, 1.28, 0.02, 14, 1); }

// ================================================================== the red thread
const NP = 56, PT = new Float64Array(NP * 3), CL = new Float64Array(NP), TH = { on: 0, u0: 0, u1: 0, n: 0, len: 0, tx: 0, ty: 0, tz: 0, vx: 0, vy: 0, vz: 0, has: false, sx: 0, sy: 0, sz: 0, sw: false, d: 0, kind: '', dx: 0, dy: 0, dz: 1 }, Q1 = {}, Q2 = {};
let np = 0;
function add(x, y, z) { if (np >= NP) return false; const o = np * 3; if (np) { const l = Math.hypot(x - PT[o - 3], y - PT[o - 2], z - PT[o - 1]); if (l < 0.02) return true; const c = CL[np - 1] + l; if (c > 400) { const u = (400 - CL[np - 1]) / l; PT[o] = PT[o - 3] + (x - PT[o - 3]) * u; PT[o + 1] = PT[o - 2] + (y - PT[o - 2]) * u; PT[o + 2] = PT[o - 1] + (z - PT[o - 1]) * u; CL[np++] = 400; return false; } CL[np] = c; } else CL[0] = 0; PT[o] = x; PT[o + 1] = y; PT[o + 2] = z; np++; return true; }
/** One soft arc A → B: it leaves along (ax ay az), arrives along (bx by bz), n steps, denser near A. */
function arc(x0, y0, z0, ax, ay, az, x1, y1, z1, bx, by, bz, n, lift, first) { const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 0.36; for (let i = first ? 0 : 1; i <= n; i++) { const u = first ? Math.pow(i / n, 1.7) : i / n, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; if (!add(a * x0 + b * (x0 + ax * l) + c * (x1 - bx * l) + d * x1, a * y0 + b * (y0 + ay * l + lift) + c * (y1 - by * l + lift) + d * y1, a * z0 + b * (z0 + az * l) + c * (z1 - bz * l) + d * z1)) return false; } return true; }
/** The point at arc length L of the thread → T3 (its direction in TH.dx…). */
function along(L) { let i = 1; while (i < np - 1 && CL[i] < L) i++; const o = i * 3, l = Math.max(1e-3, CL[i] - CL[i - 1]), u = clamp01((L - CL[i - 1]) / l); TH.dx = (PT[o] - PT[o - 3]) / l; TH.dy = (PT[o + 1] - PT[o - 2]) / l; TH.dz = (PT[o + 2] - PT[o - 1]) / l; T3[0] = PT[o - 3] + (PT[o] - PT[o - 3]) * u; T3[1] = PT[o - 2] + (PT[o + 1] - PT[o - 2]) * u; T3[2] = PT[o - 1] + (PT[o + 2] - PT[o - 1]) * u; }
function thread(s, T, dt, hidden) {
  const q = s.quest, P = s.p.pos, live = q && q.thread > 0 && !hidden && s.phase === 'explore';
  if (live) { const r = WB.quest.target(s, Q1); if (r) { TH.has = true; TH.tx = r.x; TH.ty = r.y; TH.tz = r.z; TH.vx = r.vx === undefined ? r.x : r.vx; TH.vy = r.vy === undefined ? r.y : r.vy; TH.vz = r.vz === undefined ? r.z : r.vz; } else TH.has = false; }
  if (live && TH.has) { TH.on += api.snap ? 3 : dt; TH.u0 = 0; TH.u1 = api.snap ? 1 : Math.min(1, TH.u1 + dt / 0.8); } else { TH.u0 = Math.min(1, TH.u0 + dt / 0.9); if (TH.u0 >= 1 || hidden) { TH.on = 0; TH.u1 = 0; TH.sw = false; return; } }
  if (TH.u1 <= 0 || !TH.has && TH.u1 <= 0) return;
  // the course: from her hand, past the waypoint, to the place
  const hx = HX[0], hy = HX[1], hz = HX[2], V = s.p.vel || P, sp = Math.hypot(V.x, V.y, V.z), wayp = Math.hypot(TH.vx - TH.tx, TH.vy - TH.ty, TH.vz - TH.tz) > 3; let ex = TH.tx - hx, ey = TH.ty - hy, ez = TH.tz - hz; const D0 = Math.hypot(ex, ey, ez) || 1; ex /= D0; ey /= D0; ez /= D0; let ax = TH.vx - hx, ay = TH.vy - hy, az = TH.vz - hz; const D1 = Math.hypot(ax, ay, az) || 1; ax /= D1; ay /= D1; az /= D1;
  const mix = 0.5 * smooth(4, 22, sp), yw = s.p.yaw || 0, fx = sp > 4 ? V.x / sp : Math.sin(yw), fy = sp > 4 ? V.y / sp : 0, fz = sp > 4 ? V.z / sp : Math.cos(yw); let gx = ax + fx * mix, gy = ay + fy * mix, gz = az + fz * mix; const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl; np = 0;
  const lift = Math.min(10, D1 * 0.05); if (wayp) { let tx = ax + ex, ty = ay + ey, tz = az + ez; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; if (arc(hx, hy, hz, gx, gy, gz, TH.vx, TH.vy, TH.vz, tx, ty, tz, 30, lift, true)) { let ux = TH.tx - TH.vx, uy = TH.ty - TH.vy, uz = TH.tz - TH.vz; const ul = Math.hypot(ux, uy, uz) || 1; arc(TH.vx, TH.vy, TH.vz, tx, ty, tz, TH.tx, TH.ty, TH.tz, ux / ul, uy / ul, uz / ul, 24, 0, false); } } else arc(hx, hy, hz, gx, gy, gz, TH.tx, TH.ty, TH.tz, ax, ay - 0.1, az, 48, lift, true);
  if (np < 2) return; const LEN = CL[np - 1]; TH.len = LEN;
  // the swallow keeps ahead of her on it; near the end it circles over the place
  const want = Math.min(LEN - 2, 31 + 5 * Math.sin(T * 0.7), 6 + TH.on * 55); let bx, by, bz, qx, qy, qz; if (LEN < 26) { const a = T * 1.9; bx = TH.tx + Math.cos(a) * 3.4; by = TH.ty + 2.2 + 0.5 * Math.sin(T * 1.3); bz = TH.tz + Math.sin(a) * 3.4; qx = -Math.sin(a); qy = 0.1 * Math.cos(T * 1.3); qz = Math.cos(a); } else { along(Math.max(0.5, want)); bx = T3[0]; by = T3[1] + 0.5 + 0.35 * Math.sin(T * 2.3); bz = T3[2]; qx = TH.dx; qy = TH.dy; qz = TH.dz; }
  if (!TH.sw) { TH.sw = true; TH.sx = api.snap ? bx : hx; TH.sy = api.snap ? by : hy; TH.sz = api.snap ? bz : hz; TH.qx = qx; TH.qy = qy; TH.qz = qz; } const f = 1 - Math.exp(-dt * 7), jump = Math.hypot(bx - TH.sx, by - TH.sy, bz - TH.sz) > 90; TH.sx += (bx - TH.sx) * (jump ? 1 : f); TH.sy += (by - TH.sy) * (jump ? 1 : f); TH.sz += (bz - TH.sz) * (jump ? 1 : f); const g = 1 - Math.exp(-dt * 6), ox = TH.qx; TH.qx += (qx - TH.qx) * g; TH.qy += (qy - TH.qy) * g; TH.qz += (qz - TH.qz) * g; const bank = Math.max(-0.9, Math.min(0.9, (TH.qx - ox) / Math.max(dt, 1e-3) * 0.6));
  const out = smooth(0.55, 1, TH.u0), kb = clamp01(TH.on / 0.35) * (1 - out), glide = Math.sin(T * 1.7) > 0.45; pose(TH.sx, TH.sy, TH.sz, TH.qx, TH.qy + 0.04, TH.qz, F.right[0] * bank - F.fwd[0] * 0.85, 1, F.right[2] * bank - F.fwd[2] * 0.85, 2.0 * (0.3 + 0.7 * kb)); if (kb > 0.03) FIG.bird(kb, glide ? 0.28 : 0.15 + 0.62 * Math.sin(T * 13), 0, PAP.swallow.a, PAP.swallow.b, RED, WHITE);
  // the ribbon: flat paper that turns over now and then; never thinner than two pixels
  const a0 = TH.u0 * TH.u0 * LEN, a1 = (TH.u1 * (2 - TH.u1)) * LEN; let px = 0, py = 0, pz = 0, pw = 0, has = false;
  for (let i = 0; i < np; i++) { let L = CL[i]; if (L < a0 && (i === np - 1 || CL[i + 1] <= a0)) continue; const cut = L < a0 ? a0 : L > a1 ? a1 : L; if (cut !== L) { along(cut); } else { const o = i * 3; T3[0] = PT[o]; T3[1] = PT[o + 1]; T3[2] = PT[o + 2]; }
    const wv = 0.34 * Math.sin(cut * 0.16 - T * 2.6) * Math.min(1, cut / 9) * Math.min(1, (LEN - cut) / 9 + 0.05), x = T3[0] + F.right[0] * wv, y = T3[1] + wv * 0.7, z = T3[2] + F.right[2] * wv, d = Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2]), tw = Math.cos(cut * 0.085 - T * 0.9), w = Math.max(0.05, d * F.px * 1.5) * (0.5 + 0.5 * Math.abs(tw)) * smooth(0.8, 3.2, d) * (cut >= 399 ? 0.2 : 1);
    if (has) FP.rib(px, py, pz, pw, x, y, z, w, 0, 0, 0, 0, 0, 0, 0, 1, tw > 0 ? RED : P3C.redD, tw > 0 ? RED : ROSE, 0.35, 0); has = true; px = x; py = y; pz = z; pw = w; if (cut === a1 && L >= a1) break; }
  if (LEN < 390 && TH.u1 >= 1 && TH.u0 <= 0) { const k = 0.9 + 0.12 * Math.sin(T * 3); facing(TH.tx, TH.ty + 0.6, TH.tz, Math.max(0.42, D0 * 0.008) * k, 0.3 * Math.sin(T * 1.2)); if (D0 > 12) FIG.knot(1, 0); }
}

// ================================================================== letters over heads
const WHO = { x: 0, y: 0, z: 0, h: 1.6 };
/** Where the head of npc n is (a figure that is drawn answers with its live place). */
function headOf(n) { const A = WB.actors, w = A && A.where ? A.where(n.who) : null; if (w && w.found && Math.hypot(w.x - n.pos.x, w.z - n.pos.z) < 12) { WHO.x = w.x; WHO.y = w.y; WHO.z = w.z; WHO.h = w.h || 1.6; } else { WHO.x = n.pos.x; WHO.y = n.pos.y; WHO.z = n.pos.z; WHO.h = n.pose === 'kneel' || n.pose === 'sit' ? 1.15 : 1.6; } return WHO; }
const LK = Object.create(null);
function letters(s, T, dt) {
  const L = WB.quest.available(s); if (!L) return;
  for (let i = 0; i < L.length; i++) {
    const e = byId[L[i]]; if (!e) continue; const n = e.n || (e.n = WB.world.get('npc', e.from)); if (!n || n.quest && WB.quest.present && !WB.quest.present(s, n)) continue; const h = headOf(n), dx = h.x - F.eye[0], dy = h.y - F.eye[1], dz = h.z - F.eye[2], d = Math.hypot(dx, dy, dz); if (d > 122) { LK[e.id] = 0; continue; }
    const k = LK[e.id] = Math.min(1, (LK[e.id] || 0) + (api.snap ? 1 : dt / 0.5)), o = Math.min(k, 1 - smooth(112, 122, d)), sz = Math.max(0.5, d * 0.025) * (0.4 + 0.6 * o), y = h.y + h.h + 0.35 + sz * 1.2 + 0.07 * Math.sin(T * 1.9 + i), f = T * 1.05 + i, an = f - 0.42 * Math.sin(2 * f); if (o < 0.03) continue;
    FP.face(Math.sin(an), 0.06, Math.cos(an), 0, 1, 0); pen.at(h.x, y, h.z, sz); FIG.knot(o, 0); // it dwells on its face and on its back, and turns quickly between
    if (d < 60) for (let m = -1; m <= 1; m += 2) { const x0 = h.x + Math.cos(an) * 0.16 * sz * m, z0 = h.z - Math.sin(an) * 0.16 * sz * m; FP.rib(x0, y - sz * 0.8, z0, 0.05 * sz, x0 + Math.cos(an) * 0.2 * sz * m + 0.05 * Math.sin(T * 3 + m), y - sz * 1.75, z0 - Math.sin(an) * 0.2 * sz * m, 0.09 * sz, 0, 0, 0, 0, 0, 0, 0, 1, RED, ROSE, 0.3, 0); }
  }
}
const byId = Object.create(null); if (WB.quest) for (const e of WB.quest.ERRANDS) byId[e.id] = { id: e.id, from: e.from, n: null };

// ================================================================== what hangs from her hand
const BOB = { x: 0, y: 0, z: 0, on: false, k: 0, id: '' }, PULL = new Float64Array(3), SEC = { x: 0, y: 0, z: 0, t: -9 };
/** Her left hand in the world → HX (a point beside her while her figure is not drawn). */
function hand(s) {
  const P = s.p.pos, A = WB.actors, e = A && A.traveller, f = e && e.fig, CK = WB.charkit; HX[0] = P.x - F.right[0] * 0.34; HX[1] = P.y - 0.12; HX[2] = P.z - F.right[2] * 0.34;
  if (f && CK && CK.bonePoint && f.type && f.type.nameIdx.handL !== undefined && f.skin) { const J = f.type.sk && f.type.sk.J, i = f.type.nameIdx.handL * 3; if (J) { CK.bonePoint(f, 'handL', J[i], J[i + 1], J[i + 2], T3); if (Math.hypot(T3[0] - P.x, T3[1] - P.y, T3[2] - P.z) < 3) { HX[0] = T3[0]; HX[1] = T3[1]; HX[2] = T3[2]; } } }
}
function carried(s, T, dt) {
  const c = s.quest && s.quest.carry, on = !!c && c.rule !== 'find' && s.phase === 'explore'; /* what is still to be found hangs from nobody's hand */ BOB.k += ((on ? 1 : 0) - BOB.k) * (api.snap ? 1 : Math.min(1, dt * 9)); if (on) BOB.id = c.id; if (BOB.k < 0.03 || !BOB.id) { BOB.on = false; return; }
  const V = s.p.vel || HX, k = on ? c.k : 0.6; let dx = -V.x * 0.045, dy = -1 - V.y * 0.03, dz = -V.z * 0.045; const w = 1 - k; if (BOB.id === 'leaf') { dx *= 1 + 2 * w; dz *= 1 + 2 * w; dy += 0.5 * w; } const l = Math.hypot(dx, dy, dz) || 1, L = 0.5; dx = HX[0] + dx / l * L; dy = HX[1] + dy / l * L; dz = HX[2] + dz / l * L;
  if (!BOB.on || Math.hypot(BOB.x - dx, BOB.y - dy, BOB.z - dz) > 6) { BOB.on = true; BOB.x = dx; BOB.y = dy; BOB.z = dz; } const f = 1 - Math.exp(-dt * 16); BOB.x += (dx - BOB.x) * f + Math.sin(T * 3.3) * 0.002; BOB.y += (dy - BOB.y) * f; BOB.z += (dz - BOB.z) * f + Math.cos(T * 2.7) * 0.002; // (what is hung behind a fast flight stays within a hand's breadth)
  const sp = Math.hypot(V.x, V.y, V.z); PULL[0] = sp > 1 ? -V.x / sp : -F.fwd[0] * 0.3; PULL[1] = sp > 1 ? -V.y / sp * 0.5 : -0.6; PULL[2] = sp > 1 ? -V.z / sp : -F.fwd[2] * 0.3; const shake = c && c.warn ? 0.03 * Math.sin(T * 38) : 0;
  FP.rib(HX[0], HX[1], HX[2], 0.014, BOB.x, BOB.y + 0.2, BOB.z, 0.014, 0, 0, 0, 0, 0, 0, 0, 1, RED, RED, 0.3, 0); thing(BOB.id, BOB.x + shake, BOB.y - 0.12, BOB.z + shake, 0.36 * BOB.k, k, T, PULL);
}

// ================================================================== pieces thrown by an event
const NF = 8, FL = []; for (let i = 0; i < NF; i++) FL.push({ on: false, kind: '', t: 0, dur: 1, x: 0, y: 0, z: 0, bx: 0, by: 0, bz: 0, n: 1, id: '', seed: 0, R: 1 }); let fi = 0;
function fling(kind, dur, x, y, z, n, id) { const p = FL[fi = (fi + 1) % NF]; p.on = true; p.kind = kind; p.t = 0; p.dur = dur; p.x = x; p.y = y; p.z = z; p.n = n || 1; p.id = id || ''; p.seed = (rnd() * 1000) | 0; p.shed = false; return p; }
const h1 = (i, s) => { const q = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return q - Math.floor(q); };
const PLAY = {
  /** The bell's flower: one great blossom opens on it, holds, and lets its petals go; small ones fly out and sail down. */
  flower(p, k) {
    const f = FLOWER[(p.n - 1) % 24], t = p.t, o = clamp01(t / 0.6), gone = smooth(1.9, 2.6, t), R = 2.3 * f.s ** 0.5; if (t < 2.7) { FP.faceEye(p.x, p.y, p.z, 0); const e = F.eye; let nx = e[0] - p.x, ny = e[1] - p.y, nz = e[2] - p.z; const l = Math.hypot(nx, ny, nz) || 1; pose(p.x + nx / l * 1.1, p.y + 0.4 + ny / l * 1.1, p.z + nz / l * 1.1, F.right[0], F.right[1], F.right[2], nx / l * 0.86 + F.up[0] * 0.5, ny / l * 0.86 + F.up[1] * 0.5, nz / l * 0.86 + F.up[2] * 0.5, R * (1 - 0.85 * gone)); push(); hinge(0, 0, 0, 0, 1, 0, t * 0.35 + (1 - st(o, 0, 1)) * 1.6); blossom(p.n, o, 0); pop(); }
    if (!p.shed && t > 0.25) { p.shed = true; const low = F.low, m = low ? 18 : 46; for (let i = 0; i < m; i++) { const a = rnd() * TAU, v = 3 + 6 * rnd(); FP.bit(i % 5 === 4 ? ID.leaf : f.tip === 0 ? ID.leaf : ID.petal, p.x, p.y + 0.4, p.z, Math.cos(a) * v, 2.5 + 5 * rnd(), Math.sin(a) * v, 0.13 + 0.12 * rnd(), 3 + 2 * rnd(), i % 5 === 4 ? LEAF : i & 1 ? f.a : f.b, i & 1 ? f.b : f.a, 1.5, p.n === 21 ? 0.25 : 1.6, 1.1, 3 + 3 * rnd(), 0, 0.3 * rnd(), 0.3, 0); } }
    const n = F.low ? Math.ceil(f.k * 0.4) : f.k; for (let i = 0; i < n; i++) { const b = t - 0.18 - 0.025 * i; if (b <= 0) continue; const a = i / n * TAU + p.seed, v = 4.2 + 3.4 * h1(i, p.seed), up = 4.6 + 3.6 * h1(i + 40, p.seed), dr = (1 - Math.exp(-1.15 * b)) / 1.15, life = 3.6 + 1.2 * h1(i + 80, p.seed), out = 1 - smooth(life - 0.5, life, b); if (out <= 0.02) continue; const g = p.n === 21 ? 0.7 : 1, x = p.x + Math.cos(a) * v * dr + 0.35 * Math.sin(b * 2.4 + i) * Math.min(1, b), y = p.y + 0.5 + up * dr - g * (b > 0.4 ? 1.5 * (b - 0.4) : 0), z = p.z + Math.sin(a) * v * dr + 0.35 * Math.cos(b * 2.1 + i) * Math.min(1, b); const tl = 0.75 * Math.sin(b * 1.7 + i * 2.1), tm = 0.7 * Math.cos(b * 1.4 + i); pose(x, y, z, Math.cos(b * 1.6 + i), tl * 0.5, Math.sin(b * 1.6 + i), tl, 1, tm, (0.55 + 0.3 * h1(i + 7, p.seed)) * f.s * out * (0.4 + 0.6 * clamp01(b / 0.3))); blossom(p.n, clamp01(b / 0.5), 0.25 * Math.max(0, -Math.sin(b * 1.7))); }
  },
  /** From hand to hand: up in a small arch, turning once. */
  give(p, k) { const u = k * k * (3 - 2 * k), x = p.x + (p.bx - p.x) * u, y = p.y + (p.by - p.y) * u + 1.1 * Math.sin(Math.PI * u), z = p.z + (p.bz - p.z) * u; PULL[0] = 0; PULL[1] = -0.4; PULL[2] = 0; thing(p.id, x, y, z, 0.3 * (1 + 0.25 * Math.sin(Math.PI * u)), 1, F.t + p.seed, PULL); },
  /** Delivered: it opens over the receiver as a flower of its own paper. */
  done(p, k) { const K = coat(p.id), o = clamp01(p.t / 0.45), c = smooth(0.8, 1, k); ground(); FP.spinY(p.t * 0.9 + p.seed); pen.at(p.x, p.y + 0.3 * st(o, 0, 1), p.z, 0.85 * (1 - 0.7 * c)); FIG.flower(o * (1 - c), 8, K.a, K.b, K.c, WHITE, 0.35 + 0.5 * c, 0.27, 0, 1, 0); FIG.flower(clamp01(o * 1.3 - 0.3) * (1 - c), 8, K.b, K.a, K.c, WHITE, 0.8 + 0.3 * c, 0.2, 0, 0.62, 0.4); },
  /** Lost: it folds itself into a bird and flies home. */
  home(p, k) { const u = k * k, dx = p.bx - p.x, dy = p.by - p.y, dz = p.bz - p.z, l = Math.hypot(dx, dy, dz) || 1, L = 60 * u, x = p.x + dx / l * L + 1.2 * Math.sin(k * 9) * (1 - k), y = p.y + dy / l * L + 5 * k, z = p.z + dz / l * L, K = coat(p.id); pose(x, y, z, dx / l + 0.4 * Math.cos(k * 9), 0.35, dz / l, 0, 1, 0, 0.62 * smooth(0, 0.12, k) * (1 - smooth(0.85, 1, k))); FIG.bird(clamp01(k * 4), 0.15 + 0.65 * Math.sin(p.t * 17), 0, K.a, K.b, RED, WHITE); },
  /** The pendant is lifted out of the water: rings of cut water stand up round it. */
  found(p, k) { const o = clamp01(k * 3); for (let i = 0; i < 2; i++) { const u = clamp01(k * 1.5 - i * 0.22); if (u > 0 && u < 1) FA.crests(p.x, p.y - 0.1, p.z, 0.6 + 3.4 * u, 9 + i * 4, 0.8 * (1 - u) + 0.1, C('wind'), C('windD'), i); } facing(p.x, p.y + 1.5 * st(o, 0, 1), p.z, 0.6, p.t * 1.4); jade(); },
};

// ================================================================== the glint and the lamps
/** A star of four points cut from jade paper: first a line, then the sides open; it shuts the same way. */
function wink(o) { push(); stretch(clamp01(o * 2 - 1) * 0.94 + 0.06, clamp01(o * 2), 1); paper(P3C.jade, P3C.jadeD, WHITE, 0.05, 0.7); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = a + TAU / 8, r = i & 1 ? 0.27 : 1, q = i & 1 ? 1 : 0.27; tri(0, 0, 0.14, Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * q, Math.sin(b) * q, 0, 2, i & 1 ? 0.8 : 1.06); } pop(); }
/** Where the pendant lies: rings of cut water run out from it, the jade shows through, a star winks over it every 1.7 s (seen from 420 m). */
function glint(s, T) {
  const g = WB.quest.glint ? WB.quest.glint(s) : null; if (!g) return; const d = Math.hypot(g.x - F.eye[0], g.y - F.eye[1], g.z - F.eye[2]); if (d > 420) return;
  for (let i = 0; i < 2; i++) { const u = (T * 0.4 + i * 0.5) % 1; FP.ringcut(g.x, g.y - 0.06, g.z, 0, 1, 0, 0.6 + (2.6 + d * 0.014) * u, (0.17 + d * 0.0022) * (1 - u), i ? WHITE : P3C.jadeD, P3C.jade, 0.7); }
  const r = Math.max(0.4, d * 0.008); facing(g.x, g.y + 0.25 + r * 0.8, g.z, r, 0.3 * Math.sin(T * 0.9)); jade(); // it stands in the shallow water, clear of the waves
  const u = (T * 0.59) % 1, o = Math.min(smooth(0, 0.16, u), 1 - smooth(0.52, 0.7, u)), sz = Math.max(0.62, d * 0.024); if (o > 0.03) { facing(g.x, g.y + 0.5 + r * 2 + sz * 1.05, g.z, sz, 0.16 * Math.sin(T * 0.8)); wink(o); }
}
let LT = null;
function lamps(s, T) {
  const W = WB.world, t = LT || (LT = W.lanterns && W.lanterns.fair && W.lanterns.fair.tree); if (!t || !WB.quest.lamps || !(WB.quest.lamps(s) > 0)) return; const d = Math.hypot(t.x - F.eye[0], t.y + 5 - F.eye[1], t.z - F.eye[2]); if (d > 320) return; const E = WB.quest.ERRANDS, far = d > 70;
  for (let i = 0; i < E.length; i++) { if (s.quest.err[E[i].id] !== 2) continue; const K = coat(E[i].id), a = (i * 3 % 10) / 10 * TAU + 0.35, R = 3.75, top = 6.4, hy = 3.7 + 1.25 * h1(i, 3), sw = 0.05 * Math.sin(T * 1.3 + i * 1.7), x = t.x + Math.cos(a) * (R + sw), y = t.y + hy, z = t.z + Math.sin(a) * (R + sw), sz = 0.62;
    FP.rib(t.x + Math.cos(a) * 3.2, t.y + top, t.z + Math.sin(a) * 3.2, 0.022, x, y + sz * 1.05, z, 0.022, 0, 0, 0, 0, 0, 0, 0, 1, RED, RED, 0.3, 0); if (far) { FP.faceEye(x, y, z, sw); FP.put(ID.lantern, x, y, z, sz * 1.15, K.a, K.b, 0, 1); continue; }
    pose(x, y, z, Math.cos(a + T * 0.22), sw, Math.sin(a + T * 0.22), 0, 1, 0, sz); LAMPK.a = K.a; LAMPK.b = K.b; bigLamp(LAMPK.a, LAMPK.b); PULL[0] = 0; PULL[1] = -0.3; PULL[2] = 0; if (d < 34) thing(E[i].id, x, y - sz * 2.1, z, 0.24, 1, T * 0.6 + i, PULL); }
}
const LAMPK = { a: 0, b: 0 }, LY = [-0.92, -0.45, 0.45, 0.92], LR = [0.42, 0.96, 0.96, 0.42];
/** A round lamp of eight sheets, lit from within; y up. */
function bigLamp(a, b) { const n = 8; paper(a, b, WHITE, 0.03, 1); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const p = i / n * TAU, q = p + TAU / n, cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q); quad(cq * LR[j], LY[j], sq * LR[j], cp * LR[j], LY[j], sp * LR[j], cp * LR[j + 1], LY[j + 1], sp * LR[j + 1], cq * LR[j + 1], LY[j + 1], sq * LR[j + 1], j === 1 ? 0 : 0, (i & 1 ? 0.9 : 1.04) * (j === 1 ? 1 : 0.93)); } paper(b, a, WHITE, 0.02, 0.6); for (let i = 0; i < n; i += 1) { const p = i / n * TAU, q = p + TAU / n; for (let m = 0; m < 2; m++) { const y0 = m ? 0.92 : -1.08, y1 = m ? 1.08 : -0.92; quad(Math.cos(q) * 0.42, y0, Math.sin(q) * 0.42, Math.cos(p) * 0.42, y0, Math.sin(p) * 0.42, Math.cos(p) * 0.42, y1, Math.sin(p) * 0.42, Math.cos(q) * 0.42, y1, Math.sin(q) * 0.42, 5, i & 1 ? 0.86 : 1); } } quad(-0.12, -1.7, 0, 0.12, -1.7, 0, 0.07, -1.08, 0, -0.07, -1.08, 0, 11, 1); }

/** The way home from the moon (the lane of kind 'road', open once 嫦娥 is won): a string of paper lamps on either side of the wind, one every 22 m, each in the coat of one of the ten errands. */
let RD = null; const RP = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, t: 0, dist: 0 };
function road(s, T) {
  if (RD === null) { const W = WB.world, L = W.lanePoint && W.lanes ? W.lanes.find((l) => l.kind === 'road') : null; RD = false; if (L) { const n = Math.max(4, Math.round((L.length || 3600) / 22)), a = new Float32Array((n + 1) * 3); for (let i = 0; i <= n; i++) { W.lanePoint(L, i / n, RP); const l = Math.hypot(RP.tx, RP.tz) || 1, sd = (i & 1 ? 7.5 : -7.5) / l; a[i * 3] = RP.x + RP.tz * sd; a[i * 3 + 1] = RP.y + 2.4; a[i * 3 + 2] = RP.z - RP.tx * sd; } RD = { n, a, need: L.need }; } }
  if (!RD || !s.lit || !s.lit.has(RD.need)) return; const A = RD.a, E = WB.quest.ERRANDS, far = F.low ? 140 : 240;
  for (let i = 0; i <= RD.n; i++) { const o = i * 3, x = A[o], y = A[o + 1], z = A[o + 2], ex = x - F.eye[0], ey = y - F.eye[1], ez = z - F.eye[2], d = Math.hypot(ex, ey, ez); if (d > far || ex * F.fwd[0] + ey * F.fwd[1] + ez * F.fwd[2] < -30) continue; const k = 1 - smooth(far - 40, far, d), K = coat(E[i % E.length].id), sw = 0.07 * Math.sin(T * 1.4 + i * 1.9), w = Math.max(0.03, d * F.px * 0.8) * k;
    if (i + 2 <= RD.n) { const q = o + 6; let ax = x, ay = y, az = z; for (let m = 1; m <= 6; m++) { const u = m / 6, bx = x + (A[q] - x) * u, by = y + (A[q + 1] - y) * u - 3.4 * 4 * u * (1 - u), bz = z + (A[q + 2] - z) * u; FP.rib(ax, ay, az, w, bx, by, bz, w, 0, 0, 0, 0, 0, 0, 0, 1, RED, RED, 0.3, 0); ax = bx; ay = by; az = bz; } }
    const sz = 0.95 * k, ly = y - 0.5 - sz * 1.05; if (d > 55 || F.low) { FP.faceEye(x, ly, z, sw); FP.put(ID.lantern, x, ly, z, sz * 1.15, K.a, K.b, 0, 1); continue; } if (d < 4) continue; pose(x, ly, z, Math.cos(i + T * 0.2), sw, Math.sin(i + T * 0.2), 0, 1, 0, sz); bigLamp(K.a, K.b); }
}

// ================================================================== events, the frame
function onEvent(e, s) {
  const c = e.charCodeAt(0), P = s.p.pos;
  if (c === 102 && e.startsWith('flower:')) { const n = +e.slice(7), id = s.quest && s.quest.flowers[n - 1], b = id && WB.world.get('bell', id); if (b && n > 0) fling('flower', 5.2, b.pos.x, b.pos.y, b.pos.z, n); else if (n > 0) fling('flower', 5.2, P.x + F.fwd[0] * 7, P.y + 1.5, P.z + F.fwd[2] * 7, n); return; }
  if (c !== 101 || !e.startsWith('errand.')) return; const i = e.indexOf(':'), id = i > 0 ? e.slice(i + 1) : '', k = e.slice(7, i < 0 ? 99 : i), g = byId[id];
  if (k === 'take' && g) { const n = g.n || (g.n = WB.world.get('npc', g.from)); if (!n) return; const h = headOf(n), p = fling('give', 0.6, h.x, h.y + h.h * 0.7, h.z, 1, id); p.bx = HX[0]; p.by = HX[1] - 0.4; p.bz = HX[2]; BOB.k = 0; LK[id] = 0; }
  else if (k === 'done' && g) { const near = F.t - SEC.t < 3, x = near ? SEC.x : P.x + F.fwd[0] * 2, y = near ? SEC.y + 1.1 : P.y + 0.6, z = near ? SEC.z : P.z + F.fwd[2] * 2, p = fling('give', 0.55, HX[0], HX[1] - 0.4, HX[2], 1, id); p.bx = x; p.by = y; p.bz = z; const q = fling('done', 2.2, x, y + 0.9, z, 1, id); q.t = -0.5; const K = coat(id); FP.confetti(x, y + 0.9, z, F.low ? 10 : 24, 5, 0, 0.6, 0, 1, 0.09, 1.8, K.a, K.b, K.c, 2.4); }
  else if (k === 'lost' && g) { const n = g.n || (g.n = WB.world.get('npc', g.from)), p = fling('home', 1.7, HX[0], HX[1] - 0.3, HX[2], 1, id); p.bx = n ? n.pos.x : P.x; p.by = n ? n.pos.y : P.y + 9; p.bz = n ? n.pos.z : P.z + 60; }
  else if (k === 'warn') { const K = coat(id); for (let m = 0; m < 4; m++) FP.bit(ID.shard, BOB.x, BOB.y, BOB.z, (rnd() - 0.5) * 2, 1 + rnd(), (rnd() - 0.5) * 2, 0.06, 0.8, K.a, K.b, 1, 5, 0.6, 5); }
  else if (k === 'found') { const g2 = WB.quest.ERRANDS.find((x) => x.id === 'pearl').at; fling('found', 1.1, g2.x, g2.y, g2.z, 1, id); }
}
const api = {
  FLOWER, blossom, thing, jade, still: null, snap: false, TH, FL,
  update(frame) {
    const s = frame.sim; if (!s || !s.p || !s.p.pos || !WB.quest) return; const T = F.t, dt = F.dt, q = s.quest, ui = frame.ui || {}, photo = !!ui.photo || !!ui.menu; hand(s);
    const ev = frame.events; if (ev) for (let i = 0; i < ev.length; i++) if (typeof ev[i] === 'string') onEvent(ev[i], s);
    if (q) { thread(s, T, dt, photo); if (s.phase === 'explore' && !ui.menu) { if (!photo) letters(s, T, dt); carried(s, T, dt); if (q.carry) { const r = WB.quest.second(s, Q2); if (r) { SEC.x = r.x; SEC.y = r.y; SEC.z = r.z; SEC.t = T; } } glint(s, T); lamps(s, T); road(s, T); } }
    for (let i = 0; i < NF; i++) { const p = FL[i]; if (!p.on) continue; if (api.still !== null) p.t = api.still * p.dur; else p.t += dt; if (p.t < 0) continue; const k = p.t / p.dur; if (k >= 1) { p.on = false; continue; } PLAY[p.kind](p, k); }
  },
  /** Dev (stops and dev/fx.html): throw a piece without the journey. */
  demo(kind, n) { const s = WB.game.sim(), P = s.p.pos, yw = s.p.yaw || 0; if (kind === 'flower') { fling('flower', 5.2, P.x + Math.sin(yw) * 9, P.y + 1.6, P.z + Math.cos(yw) * 9, n); return true; } if (kind === 'thread') return WB.quest.thread(s); s.events.push('errand.' + kind + ':' + n); return true; },
  clear() { api.snap = false; api.still = null; for (const p of FL) p.on = false; TH.on = 0; TH.u1 = 0; TH.sw = false; BOB.k = 0; },
};
WB.fxJourney = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
