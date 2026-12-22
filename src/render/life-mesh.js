/* The bodies of the living world (owner cast) — WB.lifeMesh. ORIGAMI: every animal is folded from one or two sheets, 60–180 flat facets, one paper a facet.
   Pure builders, run once when slot `life` starts. Every kind is one group of a merged mesh, every part tagged so the vertex shader of life.js can turn it on its hinge:
     uv  = (group·16 + part, side −1|0|1)      piv = (hinge xyz, t along the part 0..1)
     col = the paper (linear), a = 1 crease lines · 0 none (prints)      ex = (thin radius m, coat, glow 0..1, reverse)
   coat 0 = the facet's own paper; > 0 = the paper of this one animal (iE of life.js) × coat (1 the sheet · < 1 its second tone).
   reverse 1 = a single sheet: its back shows white. Parts: 0 body · 1 neck + head · 2 wing / fore leg / side fin · 3 outer wing / hind leg · 4 tail
   · 5 legs (birds) / ears (beasts) / back fin · 6 antlers (stag only) · 7 throat (frog). Metres, +Z forward, +Y up, feet on y = 0; fish are centred. */
(function (root) {
'use strict';
const WB = root.WB, MK = WB.meshkit, M = WB.math, CO = WB.colour;
const TAU = Math.PI * 2;
const B = {}; for (const k in CO.BEAST) B[k] = CO.lin(CO.BEAST[k]);

const GROUP = { wader: 0, small: 1, paper: 2, deer: 3, fox: 4, hare: 5, squirrel: 6, cat: 7, koi: 8, frog: 9, kun: 10, egret: 11, leopard: 12, ox: 13, fly: 14, drag: 15 };

// ------------------------------------------------------------------ facets
/** A collector of flat triangles, each with its own three corners. */
function sheets() {
  const pos = [], nrm = [], col = [], uv = [], piv = [], ex = [];
  const S = { g: 0, part: 0, side: 0, piv: null, t: 0, thin: 0, glow: 0, two: 0, line: 1 };
  /** One facet. paint: [r, g, b] a fixed paper, or a number: the animal's own paper × that tone. */
  function tri(a, b, c, paint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return; nx /= l; ny /= l; nz /= l;
    const own = typeof paint === 'number', q = own ? [paint, paint, paint] : paint, pv = S.piv || [0, 0, 0];
    for (const p of [a, b, c]) {
      pos.push(p[0], p[1], p[2]); nrm.push(nx, ny, nz); col.push(q[0], q[1], q[2], S.line); uv.push(S.g * 16 + S.part, S.side);
      piv.push(pv[0], pv[1], pv[2], typeof S.t === 'function' ? S.t(p) : S.t); ex.push(S.thin, own ? paint : 0, S.glow, S.two);
    }
  }
  const quad = (a, b, c, d, paint, paint2) => { tri(a, b, c, paint); tri(a, c, d, paint2 === undefined ? paint : paint2); };
  /** Set the tags of what follows: {part, side, piv, t, thin, glow, two, line}; the group stays. */
  const as = (o) => { S.part = 0; S.side = 0; S.piv = null; S.t = 0; S.thin = 0; S.glow = 0; S.two = 0; S.line = 1; Object.assign(S, o); return A; };
  const A = { S, tri, quad, as,
    build() { const n = pos.length / 3, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
      const d = { pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), uv: new Float32Array(uv), piv: new Float32Array(piv), ex: new Float32Array(ex), idx }; d.bounds = MK.bounds(d); return d; } };
  /** A folded body: sections [z, x, yTop, yMid, yBot, xBot] from tail to head. top · side · belly = paints or functions (span, side) → paint. */
  A.hull = (sec, top, side, belly, cap) => {
    const f = (p, i, s) => (typeof p === 'function' ? p(i, s) : p), pt = (q, s) => [[0, q[2], q[0]], [s * q[1], q[3], q[0]], [s * q[5], q[4], q[0]]];
    for (let i = 0; i + 1 < sec.length; i++) for (const s of [1, -1]) {
      const p = pt(sec[i], s), q = pt(sec[i + 1], s), F = s > 0 ? quad : (a, b, c, d, u) => quad(d, c, b, a, u), alt = i & 1;
      const tp = f(top, i, s), sd = f(side, i, s); if (alt) { F(p[0], q[0], q[1], p[1], tp); F(p[1], q[1], q[2], p[2], sd); } else { F(q[0], q[1], p[1], p[0], tp); F(q[1], q[2], p[2], p[1], sd); }
      if (sec[i][5] + sec[i + 1][5] > 0.001) F(p[2], q[2], [0, q[2][1], q[2][2]], [0, p[2][1], p[2][2]], f(belly, i, s));
    }
    for (const [q, d] of [[sec[0], -1], [sec[sec.length - 1], 1]]) { const c = cap === undefined ? f(side, d < 0 ? 0 : sec.length - 2, 1) : cap; for (const s of [1, -1]) { const p = pt(q, s), m = [0, q[4], q[0]]; if (s * d > 0) { tri(p[0], p[2], p[1], c); tri(p[0], m, p[2], c); } else { tri(p[0], p[1], p[2], c); tri(p[0], p[2], m, c); } } }
    return A;
  };
  /** A strip folded once along its length, closed behind: path of [x, y, z, w, d]; the ridge looks along `fwd` (default +Z turned square to the path). paint (span, face 0 left | 1 right | 2 back). */
  A.rod = (path, paint, fwd) => {
    const f = (i, k) => (typeof paint === 'function' ? paint(i, k) : paint), R = [];
    for (let i = 0; i < path.length; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const F = fwd || [0, 0, 1]; let k = F[0] * tx + F[1] * ty + F[2] * tz, nx = F[0] - tx * k, ny = F[1] - ty * k, nz = F[2] - tz * k; let n = Math.hypot(nx, ny, nz); if (n < 0.05) { k = ty; nx = -tx * k; ny = 1 - ty * k; nz = -tz * k; n = Math.hypot(nx, ny, nz) || 1; } nx /= n; ny /= n; nz /= n;
      const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx, p = path[i], w = p[3], d = p[4] === undefined ? w : p[4];
      R.push([[p[0] + nx * d, p[1] + ny * d, p[2] + nz * d], [p[0] + sx * w - nx * d * 0.6, p[1] + sy * w - ny * d * 0.6, p[2] + sz * w - nz * d * 0.6], [p[0] - sx * w - nx * d * 0.6, p[1] - sy * w - ny * d * 0.6, p[2] - sz * w - nz * d * 0.6]]);
    }
    for (let i = 0; i + 1 < R.length; i++) { const p = R[i], q = R[i + 1]; quad(q[0], q[1], p[1], p[0], f(i, 1)); quad(q[2], q[0], p[0], p[2], f(i, 0)); quad(q[1], q[2], p[2], p[1], f(i, 2)); }
    const e = R[R.length - 1], g = R[0]; tri(e[0], e[2], e[1], f(R.length - 2, 1)); tri(g[0], g[1], g[2], f(0, 1)); return A;
  };
  /** A cut sheet pasted flat on the quad a b c d (outward winding) round (u, v), k of its size: diamond (n 4) or rounder. lift m above it. */
  A.patch = (a, b, c, d, u, v, k, paint, lift, n) => {
    const at = (s, t) => { const o = []; for (let i = 0; i < 3; i++) o.push((a[i] * (1 - s) + b[i] * s) * (1 - t) + (d[i] * (1 - s) + c[i] * s) * t); return o; };
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], m = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(m[0], m[1], m[2]) || 1, h = lift === undefined ? 0.004 : lift;
    const L1 = Math.hypot(e1[0], e1[1], e1[2]) || 1, L2 = Math.hypot(e2[0], e2[1], e2[2]) || 1, o = at(u, v), N = n || 4, P = []; for (let i = 0; i < N; i++) { const f = i / N * TAU, q = at(u + Math.cos(f) * k / L1, v + Math.sin(f) * k / L2); P.push([q[0] + m[0] / l * h, q[1] + m[1] / l * h, q[2] + m[2] / l * h]); }
    void o; const ln = S.line; S.line = 0; for (let i = 1; i + 1 < N; i++) tri(P[0], P[i], P[i + 1], paint); S.line = ln; return A;
  };
  return A;
}
const mir = (s, p) => [s * p[0], p[1], p[2]];
/** A single sheet given for the right side (+x), mirrored for −1 with its winding kept outward. */
function sheet(A, s, pts, paint) { for (let i = 1; i + 1 < pts.length; i++) { const c = Array.isArray(paint) && Array.isArray(paint[0]) || (Array.isArray(paint) && paint.length !== 3) ? paint[(i - 1) % paint.length] : paint; if (s > 0) A.tri(mir(s, pts[0]), mir(s, pts[i]), mir(s, pts[i + 1]), c); else A.tri(mir(s, pts[0]), mir(s, pts[i + 1]), mir(s, pts[i]), c); } }
/** Eyes: an ink lozenge with a white glint, one on each side of the head. */
function eyes(A, x, y, z, r, dz, paint) { for (const s of [1, -1]) { const p = (u, v, o) => [s * (x * 0.95 + o - 0.12 * v * r), y + v * r, z + u * r * (dz || 1)]; const ln = A.S.line; A.S.line = 0; const P = [p(-1, 0, 0), p(-0.3, 0.9, 0), p(0.8, 0.6, 0), p(1, -0.3, 0), p(0, -0.9, 0)]; for (let i = 1; i < 4; i++) s > 0 ? A.tri(P[0], P[i], P[i + 1], paint || B.eye) : A.tri(P[0], P[i + 1], P[i], paint || B.eye); const q = 0.05 * r + 0.001, G = [p(0.1, 0.55, q), p(0.65, 0.5, q), p(0.5, 0.05, q)]; s > 0 ? A.tri(G[0], G[1], G[2], B.koiW) : A.tri(G[0], G[2], G[1], B.koiW); A.S.line = ln; } }

// ------------------------------------------------------------------ birds
/** 丹顶鹤 / 白鹭: the classic fold standing up: a keel with the peak between the wings, the tail one long point, a strip neck; each wing one pointed sheet, creased down its middle and at the elbow. 1.45 m, 2.7 m across. */
function wader(A, white) {
  const W = white ? B.egret : B.crane, W2 = B.paper, K = white ? B.egret : B.craneTip, sh = [0.12, 1.08, 0.12];
  A.as({}).hull([[-0.34, 0.015, 1.12, 1.09, 1.05, 0], [-0.13, 0.12, 1.17, 1.02, 0.86, 0.02], [0.03, 0.15, 1.36, 1.04, 0.79, 0.02], [0.2, 0.115, 1.17, 1.05, 0.88, 0.02], [0.38, 0.02, 1.12, 1.09, 1.05, 0.01]], (i) => (i & 1 ? W : W2), (i) => (i & 1 ? W2 : W), W2);
  A.as({}).rod([[0, 1.07, -0.18, 0.08, 0.05], [0, 1.18, -0.5, 0.05, 0.034], [0, 1.34, -0.9, 0.002]], (i, k) => (i ? K : k ? W2 : W), [0, 1, 0]);
  const nb = [0, 1.06, 0.22], N = white ? [[0, 1.06, 0.25, 0.08], [0, 1.28, 0.36, 0.05], [0, 1.42, 0.3, 0.036], [0, 1.6, 0.36, 0.028]] : [[0, 1.06, 0.25, 0.09], [0, 1.3, 0.37, 0.058], [0, 1.48, 0.36, 0.042], [0, 1.62, 0.36, 0.032]];
  A.as({ part: 1, piv: nb, t: (p) => Math.max(0, Math.min(1, (p[1] - 1.06) / 0.54)), thin: 0.03 }).rod(N, (i, k) => (white || i === 0 || k === 2 ? W : K));
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.28, 0.006, 1.67, 1.655, 1.64, 0], [0.37, 0.042, 1.7, 1.65, 1.6, 0.015], [0.48, 0.016, 1.665, 1.645, 1.625, 0.008]], (i) => (white ? W : i ? B.crown : W), (i) => (white ? W : i ? K : W), W);
  A.as({ part: 1, piv: nb, t: 1, thin: 0.012 }).rod([[0, 1.645, 0.46, 0.018, 0.014], [0, 1.62, 0.74, 0.002]], white ? B.gold : B.beak, [0, 1, 0]);
  A.as({ part: 1, piv: nb, t: 1 }); eyes(A, 0.034, 1.655, 0.41, 0.014);
  for (const s of [1, -1]) {
    const y = sh[1], el = [s * 0.57, y, 0.12];
    A.as({ part: 2, side: s, piv: mir(s, sh), two: 1, t: (p) => Math.abs(p[0]) - 0.12 });
    sheet(A, s, [[0.08, y + 0.02, 0.32], [0.57, y + 0.07, 0.2], [0.57, y + 0.02, 0.0], [0.08, y, 0.0]], W); sheet(A, s, [[0.08, y, 0.0], [0.57, y + 0.02, 0.0], [0.57, y, -0.2], [0.08, y - 0.02, -0.34]], W2);
    A.as({ part: 3, side: s, piv: el, two: 1, t: (p) => Math.abs(p[0]) - 0.12 });
    sheet(A, s, [[0.57, y + 0.07, 0.2], [0.9, y + 0.06, 0.1], [0.9, y + 0.03, -0.05], [0.57, y + 0.02, 0.0]], W); sheet(A, s, [[0.57, y + 0.02, 0.0], [0.9, y + 0.03, -0.05], [0.9, y + 0.01, -0.17], [0.57, y, -0.2]], W2);
    sheet(A, s, [[0.9, y + 0.06, 0.1], [1.36, y + 0.05, -0.14], [0.9, y + 0.03, -0.05]], K); sheet(A, s, [[0.9, y + 0.03, -0.05], [1.36, y + 0.05, -0.14], [0.9, y + 0.01, -0.17]], K);
    const hip = [s * 0.07, 0.88, -0.02]; A.as({ part: 5, side: s, piv: hip, thin: 0.012, t: (p) => 1 - p[1] / 0.88 }).rod([[s * 0.07, 0.94, -0.02, 0.035], [s * 0.07, 0.5, 0.0, 0.014], [s * 0.07, 0.02, 0.02, 0.012]], (i) => (i ? B.leg : white ? B.leg : W2));
    A.as({ part: 5, side: s, piv: hip, t: 1 }); sheet(A, s, [[0.05, 0.012, -0.04], [0.03, 0.012, 0.16], [0.07, 0.016, 0.06], [0.115, 0.012, 0.15]], B.leg);
  }
}
/** Songbirds, the guide bird and the kite: a folded swallow. The sheet by its own paper, a pale breast, a forked tail. */
function small(A) {
  const sh = [0.022, 0.07, 0.02], y = sh[1], BR = B.blueB;
  A.as({}).hull([[-0.075, 0.006, 0.068, 0.062, 0.056, 0], [-0.03, 0.026, 0.084, 0.062, 0.04, 0.01], [0.025, 0.034, 0.093, 0.066, 0.036, 0.014], [0.06, 0.018, 0.092, 0.074, 0.05, 0.008]], (i) => (i & 1 ? 1 : 0.9), (i, s) => (i === 0 ? 0.8 : BR), BR);
  A.S.glow = 1; A.S.line = 0; A.patch([0, 0.04, 0.06], [0.03, 0.06, 0.03], [0.0, 0.08, 0.062], [-0.03, 0.06, 0.03], 0.5, 0.5, 0.012, BR, 0.004, 6);
  const nb = [0, 0.07, 0.04];
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.03, 0.008, 0.108, 0.094, 0.08, 0], [0.058, 0.027, 0.119, 0.094, 0.068, 0.01], [0.086, 0.01, 0.104, 0.092, 0.08, 0.004]], (i) => (i ? 1 : 0.88), (i) => (i ? BR : 0.88), BR);
  A.as({ part: 1, piv: nb, t: 1, thin: 0.004 }).rod([[0, 0.092, 0.082, 0.009, 0.007], [0, 0.087, 0.118, 0.001]], B.gold, [0, 1, 0]);
  A.as({ part: 1, piv: nb, t: 1 }); eyes(A, 0.0225, 0.1, 0.064, 0.0075);
  A.as({ part: 4, piv: [0, 0.062, -0.06], two: 1, t: (p) => Math.min(1, -(p[2] + 0.05) / 0.1) }); for (const s of [1, -1]) sheet(A, s, [[0, 0.066, -0.05], [0.014, 0.062, -0.055], [0.05, 0.066, -0.16], [0, 0.06, -0.105]], [1, 0.8]);
  for (const s of [1, -1]) {
    A.as({ part: 2, side: s, piv: mir(s, sh), two: 1, t: (p) => (Math.abs(p[0]) - 0.022) / 0.13 }); sheet(A, s, [[0.018, y, 0.046], [0.07, y + 0.008, 0.052], [0.07, y, -0.022], [0.018, y - 0.003, -0.034]], [1, 0.86]);
    A.as({ part: 3, side: s, piv: [s * 0.07, y, 0.02], two: 1, t: (p) => (Math.abs(p[0]) - 0.022) / 0.13 }); sheet(A, s, [[0.07, y + 0.008, 0.052], [0.158, y + 0.004, -0.03], [0.07, y + 0.002, 0.012]], 0.86); sheet(A, s, [[0.07, y + 0.002, 0.012], [0.158, y + 0.004, -0.03], [0.108, y, -0.034], [0.07, y, -0.022]], 0.68);
    const hip = [s * 0.012, 0.045, 0]; A.as({ part: 5, side: s, piv: hip, thin: 0.003, t: (p) => 1 - p[1] / 0.045 }).rod([[s * 0.012, 0.05, 0, 0.005], [s * 0.012, 0.001, 0.006, 0.003]], B.leg);
  }
}
/** 千纸鹤: the paper crane everybody knows. */
function paper(A) {
  A.as({}).hull([[-0.03, 0.022, 0.03, 0.0, -0.03, 0.004], [0.0, 0.034, 0.042, 0.002, -0.034, 0.005], [0.03, 0.022, 0.03, 0.0, -0.03, 0.004]], 1, 0.86, 0.8);
  A.as({}).rod([[0, 0.0, 0.02, 0.016, 0.012], [0, 0.085, 0.085, 0.006]], (i, k) => (k === 2 ? 0.8 : 1)).rod([[0, 0.085, 0.082, 0.007], [0, 0.066, 0.12, 0.001]], 0.84).rod([[0, 0.0, -0.02, 0.016, 0.012], [0, 0.1, -0.1, 0.001]], (i, k) => (k === 2 ? 0.8 : 0.94));
  for (const s of [1, -1]) { A.as({ part: 2, side: s, piv: [0, 0.022, 0], two: 1, t: 1 }); sheet(A, s, [[0, 0.036, 0.03], [0.15, 0.05, 0.004], [0, 0.03, 0]], 1); sheet(A, s, [[0, 0.03, 0], [0.15, 0.05, 0.004], [0, 0.036, -0.03]], 0.86); }
}
/** 蝴蝶: a card of two pages on one crease; groups of three tones by the animal's paper. The page flaps (part 2). */
function fly(A) {
  A.as({}).rod([[0, 0.004, -0.05, 0.006], [0, 0.006, 0.05, 0.006]], B.ink, [0, 1, 0]).rod([[0.004, 0.008, 0.05, 0.0025], [0.03, 0.02, 0.085, 0.001]], B.ink).rod([[-0.004, 0.008, 0.05, 0.0025], [-0.03, 0.02, 0.085, 0.001]], B.ink);
  for (const s of [1, -1]) { A.as({ part: 2, side: s, piv: [0, 0.006, 0], two: 1 }); sheet(A, s, [[0, 0.006, 0.02], [0.06, 0.012, 0.085], [0.13, 0.014, 0.08], [0.14, 0.012, 0.03], [0.07, 0.008, -0.008], [0, 0.006, -0.004]], [1, 1, 0.84, 0.84]); sheet(A, s, [[0, 0.006, -0.004], [0.075, 0.008, -0.01], [0.105, 0.01, -0.06], [0.06, 0.01, -0.1], [0, 0.006, -0.04]], [0.84, 0.72, 0.84]); A.S.line = 0; sheet(A, s, [[0.085, 0.0165, 0.058], [0.112, 0.0175, 0.06], [0.11, 0.0165, 0.036]], B.koiW); sheet(A, s, [[0.066, 0.0125, -0.05], [0.084, 0.0125, -0.054], [0.066, 0.0125, -0.076]], B.koiW); }
}

/** 蜻蜓: a pleated red rod, a square head with two eyes, four long leaves that shiver. */
function drag(A) {
  const D = B.dragon, W = B.crane;
  A.as({}).hull([[-0.02, 0.008, 0.012, 0.0, -0.01, 0.003], [0.03, 0.014, 0.02, 0.002, -0.014, 0.005], [0.07, 0.01, 0.014, 0.0, -0.01, 0.003]], D, D, D);
  A.rod([[0, 0.002, -0.02, 0.007], [0, 0.006, -0.09, 0.005], [0, 0.0, -0.2, 0.0065], [0, -0.004, -0.23, 0.002]], (i, k) => (i === 1 ? B.gold : D), [0, 1, 0]);
  A.hull([[0.07, 0.016, 0.014, 0.0, -0.01, 0.006], [0.1, 0.02, 0.012, 0.002, -0.01, 0.006]], B.ink, D, D);
  for (const s of [1, -1]) for (const [z, l, sw, w] of [[0.05, 0.2, 0.05, 0.036], [0.012, 0.185, -0.035, 0.044]]) {
    A.as({ part: 2, side: s, piv: [s * 0.006, 0.014, z], two: 1, t: z > 0.03 ? 0 : 1 });
    sheet(A, s, [[0.004, 0.014, z + w * 0.2], [l * 0.55, 0.018, z + sw * 0.55 + w * 0.5], [l, 0.016, z + sw + w * 0.24], [l * 0.96, 0.015, z + sw - w * 0.4], [l * 0.45, 0.013, z + sw * 0.4 - w * 0.5]], [W, B.kunB, W]);
  }
}

// ------------------------------------------------------------------ beasts
/** Four strip legs, each with a crease at half height: pivots f (fore) and h (hind) for the right side; w the width at the top; two paints and the hoof. */
function legs(A, f, h, w0, w1, up, low, hoof, foot) {
  for (const s of [1, -1]) for (const [part, p, w] of [[2, f, w0], [3, h, w1]]) {
    const pv = [s * p[0], p[1], p[2]], k = p[1] * 0.5, n = foot;
    A.as({ part, side: s, piv: pv, thin: n * 0.7, t: (q) => 1 - q[1] / p[1] }).rod([[pv[0], p[1] * 1.08, p[2], w * 0.8, w * 1.35], [pv[0], k, p[2] + (part === 3 ? -0.02 : 0.004) * p[1], n * 1.25, n * 1.5], [pv[0], p[1] * 0.1, p[2], n, n]], (i, q) => (i ? low : q === 2 ? up * 0.86 || up : up));
    A.as({ part, side: s, piv: pv, thin: n * 0.7, t: 1 }).rod([[pv[0], p[1] * 0.1, p[2], n * 1.1, n * 1.1], [pv[0], 0.004, p[2] + n * 0.5, n * 1.5, n * 1.5]], hoof);
  }
}
/** 鹿: russet back, cream belly, white spots cut from another sheet, ears and antlers cut. Shoulder 1 m. */
function deer(A) {
  const C = B.deerB, D = B.deerD, sec = [[-0.54, 0.05, 1.02, 0.94, 0.82, 0.02], [-0.4, 0.15, 1.09, 0.93, 0.72, 0.05], [-0.04, 0.155, 1.0, 0.87, 0.68, 0.05], [0.3, 0.15, 1.1, 0.94, 0.68, 0.05], [0.47, 0.05, 1.1, 1.0, 0.86, 0.02]];
  A.as({}).hull(sec, (i) => (i & 1 ? 1 : 0.94), (i) => (i === 0 ? C : i & 1 ? 0.86 : 0.8), C);
  const T = (i, s) => [0, sec[i][2], sec[i][0]], R = (i, s) => [s * sec[i][1], sec[i][3], sec[i][0]]; A.S.line = 0;
  for (const s of [1, -1]) for (const [i, u, v, k] of [[1, 0.25, 0.4, 0.034], [1, 0.62, 0.3, 0.03], [1, 0.55, 0.75, 0.034], [1, 0.9, 0.62, 0.03], [2, 0.2, 0.32, 0.032], [2, 0.42, 0.72, 0.034], [2, 0.7, 0.42, 0.03], [2, 0.92, 0.75, 0.028], [3, 0.3, 0.45, 0.03]]) { const a = T(i, s), b = T(i + 1, s), c = R(i + 1, s), d = R(i, s); if (s > 0) A.patch(a, b, c, d, u, v, k, B.crane, 0.006, 5); else A.patch(b, a, d, c, 1 - u, v, k, B.crane, 0.006, 5); }
  const nb = [0, 1.02, 0.4];
  A.as({ part: 1, piv: nb, t: (p) => Math.max(0, Math.min(1, (p[1] - 1.0) / 0.4)) }).rod([[0, 0.94, 0.34, 0.12, 0.11], [0, 1.22, 0.55, 0.075, 0.075], [0, 1.45, 0.62, 0.06, 0.05]], (i, k) => (k === 2 ? 0.86 : i ? 1 : 0.94)); A.rod([[0, 0.96, 0.44, 0.05, 0.05], [0, 1.22, 0.625, 0.035, 0.014], [0, 1.36, 0.66, 0.02, 0.01]], C);
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.52, 0.03, 1.55, 1.5, 1.42, 0.015], [0.64, 0.085, 1.59, 1.5, 1.39, 0.03], [0.8, 0.05, 1.5, 1.43, 1.36, 0.025], [0.93, 0.024, 1.44, 1.405, 1.37, 0.012]], (i) => (i & 1 ? 1 : 0.94), (i) => (i === 2 ? C : 0.86), C, D);
  A.hull([[0.915, 0.027, 1.448, 1.42, 1.4, 0.012], [0.945, 0.014, 1.436, 1.418, 1.402, 0.006]], B.ink, B.ink, B.ink); eyes(A, 0.078, 1.5, 0.685, 0.03);
  for (const s of [1, -1]) {
    A.as({ part: 1, side: s, piv: nb, t: 1 }); sheet(A, s, [[0.045, 1.57, 0.6], [0.16, 1.6, 0.57], [0.3, 1.64, 0.5], [0.15, 1.7, 0.53]], [1, 0.86]); sheet(A, s, [[0.05, 1.575, 0.605], [0.13, 1.67, 0.555], [0.25, 1.645, 0.52], [0.15, 1.612, 0.585]], B.pink);
    A.as({ part: 6, side: s, piv: nb, t: 1, thin: 0.014 }); const L = (...p) => A.rod(p, (i, k) => (k === 2 ? B.deerD : B.antler), [0, 0, 1]);
    L([s * 0.04, 1.56, 0.6, 0.026], [s * 0.14, 1.74, 0.54, 0.024], [s * 0.26, 1.92, 0.5, 0.02], [s * 0.24, 2.12, 0.5, 0.004]); L([s * 0.12, 1.7, 0.55, 0.02], [s * 0.1, 1.86, 0.66, 0.004]); L([s * 0.22, 1.86, 0.51, 0.018], [s * 0.38, 1.99, 0.54, 0.004]); L([s * 0.255, 1.98, 0.5, 0.016], [s * 0.36, 2.12, 0.48, 0.004]);
  }
  A.as({ part: 4, piv: [0, 0.98, -0.52], two: 1, t: 1 }); for (const s of [1, -1]) sheet(A, s, [[0, 1.02, -0.52], [0.05, 0.93, -0.58], [0, 0.78, -0.6]], 0.86);
  A.as({ part: 4, piv: [0, 0.98, -0.52], t: 1 }); for (const s of [1, -1]) sheet(A, s, [[0, 0.99, -0.535], [0, 0.79, -0.59], [0.045, 0.92, -0.57]], B.crane);
  legs(A, [0.085, 0.86, 0.32], [0.1, 0.9, -0.38], 0.06, 0.085, 0.9, 0.8, D, 0.019);
}
/** 狐: an orange triangle of a face, big ears, a tail as long as the body with a white end. Shoulder 0.42 m. */
function fox(A) {
  const C = B.foxB, D = B.foxD, nb = [0, 0.42, 0.2];
  A.as({}).hull([[-0.33, 0.025, 0.43, 0.39, 0.33, 0.01], [-0.22, 0.09, 0.49, 0.38, 0.27, 0.03], [0.03, 0.08, 0.45, 0.37, 0.29, 0.03], [0.2, 0.09, 0.5, 0.4, 0.25, 0.03], [0.3, 0.03, 0.47, 0.42, 0.34, 0.01]], (i) => (i & 1 ? 1 : 0.92), (i) => (i === 3 ? C : 0.84), C);
  A.as({ part: 1, piv: nb, t: 0.5 }).rod([[0, 0.4, 0.18, 0.08, 0.075], [0, 0.55, 0.34, 0.055, 0.05]], (i, k) => (k === 2 ? 0.86 : C));
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.27, 0.05, 0.64, 0.58, 0.51, 0.03], [0.37, 0.125, 0.67, 0.58, 0.5, 0.04], [0.5, 0.045, 0.6, 0.54, 0.49, 0.02], [0.64, 0.012, 0.535, 0.52, 0.505, 0.006]], (i) => (i === 1 ? 1 : 0.92), (i) => (i === 0 ? 0.84 : C), C); A.hull([[0.625, 0.017, 0.548, 0.532, 0.518, 0.008], [0.655, 0.01, 0.542, 0.532, 0.522, 0.004]], B.ink, B.ink, B.ink); eyes(A, 0.092, 0.592, 0.42, 0.02);
  for (const s of [1, -1]) { A.as({ part: 5, side: s, piv: [s * 0.06, 0.64, 0.34], t: 1 }).rod([[s * 0.075, 0.63, 0.335, 0.05, 0.03], [s * 0.095, 0.74, 0.325, 0.03, 0.018], [s * 0.11, 0.84, 0.31, 0.002]], (i, k) => (i ? D : k === 2 ? 0.84 : C), [0, 0, 1]); }
  const tp = [0, 0.4, -0.3]; A.as({ part: 4, piv: tp, t: (p) => Math.min(1, (-0.3 - p[2]) / 0.6) }).rod([[0, 0.4, -0.28, 0.03, 0.03], [0, 0.4, -0.5, 0.085, 0.09], [0, 0.42, -0.74, 0.11, 0.12]], (i, k) => (k === 2 ? 0.84 : i ? 1 : 0.92), [0, 1, 0]).rod([[0, 0.42, -0.74, 0.111, 0.121], [0, 0.46, -0.9, 0.075, 0.08], [0, 0.5, -1.06, 0.002]], (i, k) => (k === 2 ? B.paper : C), [0, 1, 0]);
  legs(A, [0.05, 0.36, 0.2], [0.06, 0.36, -0.24], 0.035, 0.05, 0.92, D, D, 0.014);
}
/** 兔: white, ears as long as the head and body together. */
function hare(A) {
  const nb = [0, 0.25, 0.1], P = B.pink;
  A.as({}).hull([[-0.21, 0.03, 0.22, 0.17, 0.09, 0.015], [-0.11, 0.105, 0.32, 0.19, 0.05, 0.04], [0.04, 0.08, 0.29, 0.19, 0.08, 0.03], [0.14, 0.03, 0.27, 0.21, 0.15, 0.01]], (i) => (i & 1 ? 1 : 0.95), 0.9, 1);
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.06, 0.035, 0.36, 0.3, 0.23, 0.015], [0.14, 0.075, 0.39, 0.31, 0.23, 0.03], [0.26, 0.022, 0.33, 0.29, 0.25, 0.012]], (i) => (i ? 1 : 0.95), (i) => (i ? 1 : 0.9), 1, P); eyes(A, 0.062, 0.325, 0.185, 0.017);
  for (const s of [1, -1]) { const e = [s * 0.03, 0.37, 0.12]; A.as({ part: 5, side: s, piv: e, t: (p) => Math.min(1, (p[1] - 0.36) / 0.26) }).rod([[s * 0.03, 0.36, 0.12, 0.018, 0.01], [s * 0.055, 0.5, 0.09, 0.04, 0.012], [s * 0.06, 0.66, 0.04, 0.002]], (i, k) => (k === 2 ? 0.92 : P), [0, 0, 1]);
    const f = [s * 0.04, 0.15, 0.08]; A.as({ part: 2, side: s, piv: f, thin: 0.008, t: (p) => 1 - p[1] / 0.15 }).rod([[f[0], 0.18, 0.09, 0.03], [f[0], 0.075, 0.1, 0.016], [f[0], 0.005, 0.12, 0.018]], (i, k) => (k === 2 ? 0.88 : 1));
    const h = [s * 0.07, 0.16, -0.1]; A.as({ part: 3, side: s, piv: h, t: 0.3 }); sheet(A, s, [[0.1, 0.25, -0.12], [0.112, 0.15, 0.0], [0.1, 0.03, -0.06], [0.105, 0.08, -0.17]], [1, 0.9]); sheet(A, s, [[0.1, 0.25, -0.12], [0.105, 0.08, -0.17], [0.06, 0.15, -0.16]], 0.86);
    A.as({ part: 3, side: s, piv: h, t: 1 }).rod([[s * 0.085, 0.022, -0.16, 0.022, 0.018], [s * 0.085, 0.016, 0.03, 0.016, 0.014]], (i, k) => (k === 2 ? 0.88 : 1), [0, 1, 0]); }
  A.as({ part: 4, piv: [0, 0.2, -0.19], t: 1 }).hull([[-0.27, 0.01, 0.25, 0.23, 0.2, 0.005], [-0.23, 0.04, 0.27, 0.22, 0.17, 0.01], [-0.18, 0.02, 0.24, 0.21, 0.17, 0.005]], 1, 1, 1);
}
/** 松鼠: mostly tail. */
function squirrel(A) {
  const C = B.squirrelB, nb = [0, 0.11, 0.07];
  A.as({}).hull([[-0.1, 0.012, 0.1, 0.075, 0.045, 0.005], [-0.04, 0.045, 0.135, 0.08, 0.025, 0.014], [0.05, 0.032, 0.135, 0.09, 0.045, 0.01], [0.09, 0.012, 0.13, 0.105, 0.08, 0.004]], 1, (i) => (i === 2 ? C : 0.86), C);
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.06, 0.016, 0.17, 0.14, 0.11, 0.006], [0.105, 0.036, 0.185, 0.145, 0.108, 0.012], [0.165, 0.008, 0.145, 0.13, 0.115, 0.004]], 1, (i) => (i ? C : 0.86), C, B.ink); eyes(A, 0.03, 0.15, 0.127, 0.009);
  for (const s of [1, -1]) { A.as({ part: 1, piv: nb, t: 1 }).rod([[s * 0.02, 0.172, 0.095, 0.012, 0.007], [s * 0.032, 0.225, 0.085, 0.001]], (i, k) => (k === 2 ? 0.8 : 1));
    const f = [s * 0.025, 0.07, 0.06]; A.as({ part: 2, side: s, piv: f, thin: 0.004, t: (p) => 1 - p[1] / 0.07 }).rod([[f[0], 0.085, 0.06, 0.013], [f[0], 0.035, 0.07, 0.008], [f[0], 0.003, 0.078, 0.008]], 0.86);
    const h = [s * 0.03, 0.08, -0.05]; A.as({ part: 3, side: s, piv: h, t: 0.5 }); sheet(A, s, [[0.045, 0.11, -0.05], [0.05, 0.06, 0.0], [0.045, 0.004, -0.02], [0.045, 0.02, -0.08]], [1, 0.86]); }
  const tp = [0, 0.08, -0.09]; A.as({ part: 4, piv: tp, t: (p) => Math.min(1, p[1] / 0.3) }).rod([[0, 0.07, -0.09, 0.02, 0.018], [0, 0.13, -0.17, 0.052, 0.04], [0, 0.25, -0.17, 0.062, 0.05], [0, 0.33, -0.1, 0.045, 0.035], [0, 0.31, -0.03, 0.002]], (i, k) => (k === 2 ? 0.86 : i === 3 ? C : 1), [0, 0, -1]);
}
/** 猫 and 豹: one fold, two sizes. o: {spots, stripes, k scale, tail}. */
function cat(A, o) {
  const k = o.k, C = o.belly, nb = [0, 0.26 * k, 0.15 * k], q = (z, x, a, b, c, d) => [z * k, x * k, a * k, b * k, c * k, d * k];
  const sec = [q(-0.22, 0.03, 0.27, 0.23, 0.18, 0.012), q(-0.14, 0.072, 0.31, 0.23, 0.13, 0.025), q(0.02, 0.066, 0.28, 0.22, 0.14, 0.025), q(0.13, 0.075, 0.31, 0.24, 0.13, 0.025), q(0.2, 0.03, 0.31, 0.27, 0.2, 0.01)];
  A.as({}).hull(sec, (i) => (o.stripes && (i & 1) === 0 ? 0.72 : i & 1 ? 1 : 0.95), (i) => (i === 3 ? C : 0.86), C);
  const mark = (D) => { A.S.line = 0; for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const a = [0, sec[i][2], sec[i][0]], b = [0, sec[i + 1][2], sec[i + 1][0]], c = [s * sec[i + 1][1], sec[i + 1][3], sec[i + 1][0]], d = [s * sec[i][1], sec[i][3], sec[i][0]], c2 = [s * sec[i + 1][5], sec[i + 1][4], sec[i + 1][0]], d2 = [s * sec[i][5], sec[i][4], sec[i][0]]; const P = (u, v, r, low) => (low ? (s > 0 ? A.patch(d, c, c2, d2, u, v, r * k, D, 0.004 * k, 5) : A.patch(c, d, d2, c2, 1 - u, v, r * k, D, 0.004 * k, 5)) : (s > 0 ? A.patch(a, b, c, d, u, v, r * k, D, 0.004 * k, 5) : A.patch(b, a, d, c, 1 - u, v, r * k, D, 0.004 * k, 5))); if (i > 0 || k > 2) { P(0.28, 0.35, 0.013); P(0.66, 0.62, 0.014); P(0.75, 0.2, 0.01); } if (i < 3) { P(0.35, 0.3, 0.013, 1); P(0.78, 0.45, 0.011, 1); } } };
  if (o.spots) mark(o.spots);
  A.as({ part: 1, piv: nb, t: 0.6 }).rod([[0, 0.24 * k, 0.13 * k, 0.055 * k, 0.05 * k], [0, 0.33 * k, 0.21 * k, 0.045 * k, 0.04 * k]], (i, f) => (f === 2 ? 0.92 : C));
  A.as({ part: 1, piv: nb, t: 1 }).hull([q(0.14, 0.04, 0.4, 0.35, 0.29, 0.02), q(0.21, 0.082, 0.42, 0.35, 0.285, 0.03), q(0.28, 0.045, 0.375, 0.33, 0.29, 0.022), q(0.315, 0.018, 0.345, 0.325, 0.305, 0.01)], (i) => (i ? 1 : 0.94), (i) => (i ? C : 0.9), C, B.pink); eyes(A, 0.066 * k, 0.355 * k, 0.245 * k, 0.015 * k, 1, o.eye);
  for (const s of [1, -1]) A.as({ part: 5, side: s, piv: [s * 0.045 * k, 0.4 * k, 0.19 * k], t: 1 }).rod([[s * 0.048 * k, 0.395 * k, 0.19 * k, 0.032 * k, 0.018 * k], [s * (o.round ? 0.066 : 0.072) * k, (o.round ? 0.45 : 0.485) * k, 0.18 * k, (o.round ? 0.02 : 0.002) * k, 0.004 * k]], (i, f) => (f === 2 ? 0.86 : B.pink), [0, 0, 1]);
  const T = [[0, 0.25 * k, -0.2 * k, 0.022 * k], [0, 0.27 * k, -0.34 * k, 0.022 * k], [0, 0.38 * k, -0.43 * k, 0.021 * k], [0, 0.5 * k, -0.4 * k, 0.017 * k], [0, 0.55 * k, -0.33 * k, 0.004 * k]];
  A.as({ part: 4, piv: [0, 0.25 * k, -0.2 * k], thin: 0.012 * k, t: (p) => Math.min(1, Math.max(0, (p[1] / k - 0.24) / 0.3)) }).rod(T, (i, f) => (o.spots && i === 3 ? o.spots : f === 2 ? 0.86 : i & 1 && o.stripes ? 0.72 : 1), [0, 1, 0]);
  legs(A, [0.045 * k, 0.21 * k, 0.12 * k], [0.05 * k, 0.22 * k, -0.16 * k], 0.026 * k, 0.036 * k, 0.94, 0.9, C, 0.013 * k);
}
/** 牛: the old ox: slate blue-grey, wide horns, a red cord through the nose. Shoulder 1.35 m. */
function ox(A) {
  const L = B.oxB, nb = [0, 1.15, 0.72];
  A.as({}).hull([[-0.95, 0.1, 1.28, 1.12, 0.92, 0.05], [-0.78, 0.33, 1.4, 1.1, 0.7, 0.14], [-0.1, 0.38, 1.3, 1.0, 0.56, 0.16], [0.5, 0.36, 1.46, 1.08, 0.58, 0.14], [0.82, 0.13, 1.42, 1.2, 0.86, 0.06]], (i) => (i & 1 ? 1 : 0.92), (i) => (i & 1 ? 0.86 : 0.8), L);
  A.as({ part: 1, piv: nb, t: 0.4 }).rod([[0, 1.1, 0.7, 0.2, 0.2], [0, 1.2, 1.02, 0.14, 0.15]], (i, k) => (k === 2 ? 0.86 : 0.94), [0, 1, 0]);
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.9, 0.1, 1.42, 1.3, 1.14, 0.06], [1.02, 0.19, 1.45, 1.28, 1.06, 0.08], [1.26, 0.12, 1.24, 1.1, 0.96, 0.07], [1.46, 0.11, 1.08, 0.98, 0.88, 0.07]], (i) => (i & 1 ? 1 : 0.92), (i) => (i === 2 ? L : 0.86), L, B.pink); eyes(A, 0.17, 1.27, 1.12, 0.036);
  A.as({ part: 1, piv: nb, t: 1, thin: 0.012 }).rod([[0.115, 0.98, 1.44, 0.014], [0.07, 0.9, 1.5, 0.014], [-0.07, 0.9, 1.5, 0.014], [-0.115, 0.98, 1.44, 0.014]], B.crown);
  for (const s of [1, -1]) { A.as({ part: 1, piv: nb, t: 1 }).rod([[s * 0.1, 1.42, 1.0, 0.055, 0.045], [s * 0.42, 1.5, 0.98, 0.045, 0.036], [s * 0.6, 1.68, 1.02, 0.028, 0.024], [s * 0.58, 1.86, 1.1, 0.003]], (i, k) => (i === 2 ? B.koiW : k === 2 ? B.antler : B.horn), [0, 0, 1]);
    A.as({ part: 5, side: s, piv: [s * 0.17, 1.33, 0.96], t: 1 }); sheet(A, s, [[0.17, 1.36, 0.97], [0.3, 1.24, 0.94], [0.42, 1.24, 0.9], [0.32, 1.38, 0.93]], [0.92, 0.86]); sheet(A, s, [[0.18, 1.35, 0.985], [0.31, 1.37, 0.945], [0.39, 1.25, 0.92], [0.29, 1.26, 0.955]], B.pink); }
  A.as({ part: 4, piv: [0, 1.26, -0.94], thin: 0.02, t: (p) => Math.min(1, (1.26 - p[1]) / 0.7) }).rod([[0, 1.26, -0.93, 0.03], [0, 0.95, -1.04, 0.022], [0, 0.72, -1.04, 0.022]], 0.86).rod([[0, 0.74, -1.04, 0.03], [0, 0.6, -1.04, 0.055], [0, 0.42, -1.02, 0.004]], B.eye);
  legs(A, [0.22, 0.92, 0.5], [0.24, 0.95, -0.62], 0.12, 0.15, 0.92, 0.84, B.eye, 0.052);
}

// ------------------------------------------------------------------ pond
/** 锦鲤: seen from above: a long lozenge, patches of the fish's own second paper, a tail of three pleats. */
function koi(A) {
  const W = B.koiW, tz = (p) => Math.max(0, Math.min(1, (0.27 - p[2]) / 0.54)), at = { t: tz }, W2 = B.crane;
  A.as(at).hull([[-0.24, 0.012, 0.022, 0.0, -0.022, 0.004], [-0.13, 0.044, 0.048, 0.01, -0.04, 0.012], [0.0, 0.066, 0.062, 0.014, -0.05, 0.018], [0.13, 0.062, 0.062, 0.012, -0.044, 0.018], [0.22, 0.04, 0.044, 0.006, -0.028, 0.012], [0.285, 0.014, 0.018, 0.0, -0.012, 0.005]], (i, s) => (i === 0 ? 1 : i === 1 ? (s > 0 ? W : 1) : i === 2 ? (s > 0 ? 1 : W) : i === 3 ? 1 : W), (i, s) => (i === 2 && s > 0 ? 0.9 : i === 1 && s < 0 ? 0.9 : W2), W);
  A.as(at); eyes(A, 0.034, 0.02, 0.235, 0.011);
  A.as({ t: tz }).rod([[0.012, -0.002, 0.28, 0.003], [0.036, -0.02, 0.32, 0.001]], W).rod([[-0.012, -0.002, 0.28, 0.003], [-0.036, -0.02, 0.32, 0.001]], W);
  A.as({ part: 4, piv: [0, 0, 0.27], t: tz, two: 1 }); for (const s of [1, -1]) sheet(A, s, [[0, 0.02, -0.22], [0.09, 0.012, -0.44], [0.05, 0.02, -0.41], [0, 0.0, -0.34]], [1, W]); A.tri([0, 0.02, -0.21], [0, 0.085, -0.4], [0, -0.05, -0.36], 0.86);
  A.as({ part: 5, piv: [0, 0, 0.27], t: tz, two: 1 }); A.tri([0, 0.06, 0.08], [0, 0.1, -0.02], [0, 0.052, -0.12], 0.86);
  for (const s of [1, -1]) { A.as({ part: 2, side: s, piv: [s * 0.05, -0.01, 0.14], t: 0.2, two: 1 }); sheet(A, s, [[0.05, -0.008, 0.16], [0.16, -0.02, 0.1], [0.14, -0.022, 0.04], [0.052, -0.012, 0.1]], [W, 0.9]); A.as({ part: 2, side: s, piv: [s * 0.045, -0.01, -0.08], t: 0.62, two: 1 }); sheet(A, s, [[0.04, -0.01, -0.07], [0.1, -0.018, -0.13], [0.036, -0.012, -0.13]], W); }
}
/** 蛙: a leaping toy frog. */
function frog(A) {
  const C = B.frogB, nb = [0, 0.035, 0.03];
  A.as({}).hull([[-0.05, 0.016, 0.03, 0.022, 0.012, 0.01], [-0.012, 0.042, 0.056, 0.03, 0.006, 0.022], [0.03, 0.038, 0.058, 0.032, 0.008, 0.02], [0.046, 0.02, 0.05, 0.034, 0.014, 0.01]], (i) => (i & 1 ? 1 : 0.9), 0.82, C);
  A.as({ part: 1, piv: nb, t: 1 }).hull([[0.022, 0.034, 0.062, 0.044, 0.026, 0.02], [0.05, 0.036, 0.06, 0.04, 0.024, 0.02], [0.078, 0.008, 0.044, 0.036, 0.028, 0.004]], 1, (i) => (i ? C : 0.86), C);
  for (const s of [1, -1]) { A.as({ part: 1, piv: nb, t: 1 }).hull([[0.03, 0.001, 0.07, 0.066, 0.06, 0], [0.042, 0.012, 0.08, 0.066, 0.056, 0.004], [0.054, 0.002, 0.07, 0.064, 0.058, 0]].map((q) => q), C, C, C); void s; }
  for (const s of [1, -1]) { A.as({ part: 1, piv: nb, t: 1, line: 0 }); const c = [s * 0.024, 0.068, 0.044]; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = (i + 1) / 6 * TAU, p = (f) => [c[0] + s * 0.009, c[1] + Math.sin(f) * 0.013, c[2] + Math.cos(f) * 0.013]; s > 0 ? A.tri([c[0] + s * 0.013, c[1], c[2]], p(b), p(a), i % 6 < 3 ? B.koiW : B.koiW) : A.tri([c[0] + s * 0.013, c[1], c[2]], p(a), p(b), B.koiW); } eyes(A, 0.0378, 0.068, 0.046, 0.007);
    const f = [s * 0.03, 0.03, 0.03]; A.as({ part: 2, side: s, piv: f, thin: 0.003, t: 1 }).rod([[f[0], 0.032, 0.03, 0.01], [s * 0.05, 0.015, 0.04, 0.007], [s * 0.052, 0.002, 0.066, 0.009]], 0.9);
    const h = [s * 0.032, 0.025, -0.03]; A.as({ part: 3, side: s, piv: h, t: 0.5 }).rod([[s * 0.03, 0.026, -0.03, 0.014], [s * 0.066, 0.03, 0.01, 0.012], [s * 0.06, 0.006, -0.035, 0.008], [s * 0.076, 0.003, 0.016, 0.011]], (i, k) => (k === 2 ? 0.82 : 1), [0, 1, 0]); }
  A.as({ part: 7, piv: [0, 0.022, 0.05], t: 1 }).hull([[0.03, 0.02, 0.03, 0.022, 0.01, 0.01], [0.066, 0.01, 0.03, 0.022, 0.014, 0.005]], C, C, C);
}

// ------------------------------------------------------------------ the merged creature mesh
function creatures() {
  const A = sheets(), on = (g, f) => { A.S.g = GROUP[g]; f(); };
  on('wader', () => wader(A, false)); on('egret', () => wader(A, true)); on('small', () => small(A)); on('paper', () => paper(A)); on('fly', () => fly(A)); on('drag', () => drag(A));
  on('deer', () => deer(A)); on('fox', () => fox(A)); on('hare', () => hare(A)); on('squirrel', () => squirrel(A));
  on('cat', () => cat(A, { k: 1, belly: B.crane, stripes: 1 })); on('leopard', () => cat(A, { k: 2.9, belly: B.leopardB, spots: B.leopardD, round: 1 })); on('ox', () => ox(A));
  on('koi', () => koi(A)); on('frog', () => frog(A));
  return A.build();
}

// ------------------------------------------------------------------ 鲲: 150 m of folded indigo paper
/* A paper fish as long as an island: eight sections, so it bends at seven creases; the wave print lies on the back (col.a 0.5 = print), pleats run along the pale belly;
   side fins and tail are fans of pleats (part 2 and 4: t2 = place across the fan in ex.x, opened by the shader; at the leap the side fins grow into the wings of 鹏);
   on the back a green fold of land with pines and a red shrine; the eye is a folded crescent. */
function kun() {
  const A = sheets(); A.S.g = GROUP.kun; const tz = (p) => (75 - p[2]) / 150, base = { t: tz, piv: [0, 0, 75] };
  const S = [[-72, 1.6, 3.6, 0.4, -3, 0.8], [-54, 5, 6.5, 1, -5.5, 2], [-34, 9.5, 10.5, 1.4, -8.5, 4], [-12, 13.5, 14, 1.6, -11, 6], [12, 15.5, 15.4, 1.4, -12.4, 7], [35, 14.8, 14.2, 0.6, -12, 7], [55, 11.5, 10.6, -0.6, -9.6, 5.6], [70, 5.4, 5.2, -1.6, -5.6, 2.6]];
  // the back in two folds a side: a ridge sheet and a shoulder sheet, both printed
  for (const q of S) { q[1] *= 1.18; q[5] *= 1.18; q[2] *= 1.1; q[4] *= 1.1; }
  const mid = (q) => [q[0], q[1] * 0.62, q[2] * 0.72 + q[3] * 0.28 + q[1] * 0.06];
  A.as(Object.assign({}, base, { line: 0.5 })); for (let i = 0; i + 1 < S.length; i++) for (const s of [1, -1]) { const a = S[i], b = S[i + 1], ma = mid(a), mb = mid(b), T0 = [0, a[2], a[0]], T1 = [0, b[2], b[0]], M0 = [s * ma[1], ma[2], ma[0]], M1 = [s * mb[1], mb[2], mb[0]], R0 = [s * a[1], a[3], a[0]], R1 = [s * b[1], b[3], b[0]]; const F = s > 0 ? A.quad : (p, q, r, t, c) => A.quad(t, r, q, p, c); F(T0, T1, M1, M0, i & 1 ? B.kun : B.kunD); F(M0, M1, R1, R0, i & 1 ? B.fin : B.kun); }
  // flank and pleated belly
  A.as(base); for (let i = 0; i + 1 < S.length; i++) for (const s of [1, -1]) { const a = S[i], b = S[i + 1], F = s > 0 ? A.quad : (p, q, r, t, c) => A.quad(t, r, q, p, c); const n = i >= 2 ? 4 : 2, at = (q, u) => [s * (q[1] + (q[5] * 0.2 - q[1]) * u), q[3] + (q[4] - q[3]) * Math.pow(u, 0.75) - (Math.round(u * n) & 1 ? 0.7 : 0) * (i >= 2 ? 1 : 0), q[0]]; for (let k = 0; k < n; k++) F(at(a, k / n), at(b, k / n), at(b, (k + 1) / n), at(a, (k + 1) / n), k === 0 ? B.kunP : k & 1 ? B.kunB : B.crane); F(at(a, 1), at(b, 1), [0, b[4], b[0]], [0, a[4], a[0]], B.kunB); }
  // the brow: a blunt folded snout, a smiling mouth crease
  { const q = S[7], t = [0, 0.6, 75.5]; for (const s of [1, -1]) { const T0 = [0, q[2], q[0]], m = mid(q), M0 = [s * m[1], m[2], q[0]], R0 = [s * q[1], q[3], q[0]], B0 = [s * q[5], q[4], q[0]], C0 = [0, q[4], q[0]], F = s > 0 ? A.tri : (a, b, c, p) => A.tri(a, c, b, p); F(T0, t, M0, B.kun); F(M0, t, R0, B.fin); F(R0, t, B0, B.kunB); F(B0, t, C0, B.crane); } }
  for (const s of [1, -1]) {
    const F = s > 0 ? A.tri : (a, b, c, p) => A.tri(a, c, b, p), X = (z, y) => { let i = 0; while (i < S.length - 2 && S[i + 1][0] < z) i++; const a = S[i], b = S[i + 1], v = (z - a[0]) / (b[0] - a[0]), x = a[1] + (b[1] - a[1]) * v, ym = a[3] + (b[3] - a[3]) * v; return s * (x - Math.abs(y - ym) * 0.42 + 0.5); }, p = (z, y, o) => [X(z, y) + s * (o || 0), y, z];
    // the eye: white almond, ink, glint, and a lid folded down over it: it smiles
    A.as(Object.assign({}, base, { line: 0 })); const E = (n, r, rz, y0, z0, o, c) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; F(p(z0, y0, o), p(z0 + Math.sin(b) * rz, y0 + Math.cos(b) * r, o), p(z0 + Math.sin(a) * rz, y0 + Math.cos(a) * r, o), c); } };
    E(10, 2.6, 3.4, 2.4, 52, 0.25, B.crane); E(10, 1.9, 1.9, 2.1, 52.6, 0.5, B.kunD); E(6, 0.6, 0.6, 2.9, 53.3, 0.8, B.crane);
    F(p(48, 2.4, 1), p(52.6, 6.2, 1), p(52.2, 3.9, 1), B.kun); F(p(52.2, 3.9, 1), p(52.6, 6.2, 1), p(56.6, 2.9, 1), B.fin); F(p(48.4, 0.6, 0.9), p(52.3, -0.7, 0.9), p(56, 0.9, 0.9), B.kunP);
    for (const [a, b] of [[[72, -1.8], [64, -3.4]], [[64, -3.4], [56, -3.1]], [[56, -3.1], [50.5, -1.2]]]) { F(p(a[0], a[1] + 0.32, 0.5), p(a[0], a[1] - 0.32, 0.5), p(b[0], b[1] - 0.2, 0.5), B.kunD); F(p(a[0], a[1] + 0.32, 0.5), p(b[0], b[1] - 0.2, 0.5), p(b[0], b[1] + 0.25, 0.5), B.kunD); }
    // side fins: nine pleats from one root; ex.x carries the place across the fan 0 … 1, piv the root
    const root = [s * 14.5, -3, 34], n = 9; A.as({ part: 2, side: s, piv: root, t: tz(root) }); for (let i = 0; i < n; i++) { const e = (k, L) => { const u = k / n, a = 0.05 + u * 1.75, l = (L || 1) * (46 - 20 * Math.abs(u - 0.3)); return [s * (14.5 + Math.cos(a) * l), -3 + (k & 1 ? 1.9 : -1.3) * (L || 1), 34 - Math.sin(a) * l]; }; const F4 = s > 0 ? A.quad : (a, b, c, d, q) => A.quad(d, c, b, a, q); const r0 = e(i, 0.1), r1 = e(i + 1, 0.1); F4(r0, e(i, 0.84), e(i + 1, 0.84), r1, i & 1 ? B.fin : B.kun); F4(e(i, 0.84), e(i, 1), e(i + 1, 1), e(i + 1, 0.84), i & 1 ? B.kunB : B.kunP); }
  }
  // the tail: two fans in a V, so that it is a fan from the side and from above
  for (const s of [1, -1]) for (const v of [1, -1]) { const root = [0, 0.6, -70], n = 5; A.as({ part: 4, side: s, piv: [0, 0, 75], t: tz }); const e = (k, L) => { const u = k / n, a = 0.16 + u * 0.92, l = (v > 0 ? 34 : 25) * (1 - 0.18 * u) * L, up = Math.sin(a) * l; return [s * (up * 0.62 + (k & 1 ? 1.1 : 0)), root[1] + v * up * 0.8, root[2] - Math.cos(a) * l]; }; for (let i = 0; i < n; i++) { A.quad(e(i, 0.05), e(i, 0.82), e(i + 1, 0.82), e(i + 1, 0.05), i & 1 ? B.fin : B.kun); A.quad(e(i, 0.82), e(i, 1), e(i + 1, 1), e(i + 1, 0.82), i & 1 ? B.kunB : B.kunP); } }
  // the back fin: a low comb of pleats
  A.as({ part: 5, piv: [0, 0, 75], t: tz }); for (let i = 0; i < 6; i++) { const z0 = -22 - i * 5, z1 = z0 - 5, y = (z) => 15.4 + (z + 12) * 0.18 + (z < -34 ? (z + 34) * 0.03 : 0), h = (k) => 6.5 * Math.sin((k + 0.6) / 7 * Math.PI) + 1, x = (k) => (k & 1 ? 0.7 : -0.7); A.quad([x(i), y(z0) - 1, z0], [x(i), y(z0) + h(i), z0 - 3], [x(i + 1), y(z1) + h(i + 1), z1 - 3], [x(i + 1), y(z1) - 1, z1], i & 1 ? B.fin : B.kunP); }
  // an island on its back: a green fold, three pines, a red shrine under the biggest
  const GR = CO.lin(CO.LEAF && CO.LEAF.broad ? CO.LEAF.broad : [0.72, 0.15, 138]), PINE = CO.lin([0.50, 0.10, 160]), PINE2 = CO.lin([0.58, 0.12, 155]), GRASS = CO.lin([0.76, 0.16, 132]), GRASS2 = CO.lin([0.69, 0.15, 136]), TRUNK = CO.lin([0.55, 0.07, 55]), SOIL = CO.lin([0.80, 0.06, 80]); void GR;
  const cone = (x, y, z, r, h, n, c, c2, ph) => { for (let i = 0; i < n; i++) { const a = (i + (ph || 0)) / n * TAU, b = (i + 1 + (ph || 0)) / n * TAU; A.tri([x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], [x, y + h, z], i & 1 ? c : c2); } };
  A.as(base); { const n = 11, rim = [], low = [], top = [0, 19.7, 12]; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = 1 + 0.12 * Math.sin(i * 2.7); rim.push([Math.sin(a) * 6.4 * k, 17.9 - Math.abs(Math.sin(a)) * 1.6, 12 + Math.cos(a) * 15 * k]); low.push([Math.sin(a) * 7.6 * k, 14.2 - Math.abs(Math.sin(a)) * 2.6, 12 + Math.cos(a) * 16.5 * k]); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; A.tri(top, rim[i], rim[j], i & 1 ? GRASS : GRASS2); A.quad(rim[i], low[i], low[j], rim[j], SOIL); } }
  for (const [x, z, k] of [[1.2, 19, 1.25], [-2.6, 5, 0.85], [2.4, 1.5, 0.68]]) { const y = 18.2 + (z > 12 ? 0.2 : 0); A.rod([[x, y - 1, z, 0.6 * k], [x, y + 4 * k, z, 0.45 * k]], TRUNK); for (let i = 0; i < 4; i++) cone(x, y + (2.4 + i * 2.3) * k, z, (4.6 - i * 0.95) * k, 3.5 * k, 7, PINE, PINE2, i * 0.5); }
  { const x = -1.4, y = 18.9, z = 12.5, w = 1.7, h = 2.3, R = B.crown, W = B.crane, C = [[-w, -w], [w, -w], [w, w], [-w, w]]; for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; A.quad([x + b[0], y - 0.6, z + b[1]], [x + a[0], y - 0.6, z + a[1]], [x + a[0], y + h, z + a[1]], [x + b[0], y + h, z + b[1]], i & 1 ? W : R); } const e = w * 1.7, t = y + h + 2; A.quad([x - e, y + h, z - e], [x - e * 0.9, t, z], [x + e * 0.9, t, z], [x + e, y + h, z - e], B.kunD); A.quad([x + e, y + h, z + e], [x + e * 0.9, t, z], [x - e * 0.9, t, z], [x - e, y + h, z + e], B.kun); A.tri([x - e, y + h, z + e], [x - e * 0.9, t, z], [x - e, y + h, z - e], W); A.tri([x + e, y + h, z - e], [x + e * 0.9, t, z], [x + e, y + h, z + e], W); // gate
    for (const q of [-1.7, 1.7]) A.rod([[x + q, y - 0.6, z + 5, 0.24], [x + q, y + 3, z + 5, 0.24]], R); A.rod([[x - 2.6, y + 3.1, z + 5, 0.26], [x + 2.6, y + 3.1, z + 5, 0.26]], R); A.rod([[x - 2, y + 2.2, z + 5, 0.18], [x + 2, y + 2.2, z + 5, 0.18]], R); }
  return A.build();
}

// ------------------------------------------------------------------ the older assembler (life-wind.js: flag lines, pinwheels, noren, waterwheels)
const lin = (h) => M.srgb(h);
/** A collector of tagged meshkit parts → one MeshData with uv/piv/ex (same tags as above). */
function asm() {
  const parts = [];
  return {
    add(mesh, o) { parts.push({ mesh, o }); return this; },
    build() {
      let n = 0, ni = 0; for (const { mesh } of parts) { n += mesh.pos.length / 3; ni += mesh.idx.length; }
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 4), uv = new Float32Array(n * 2), piv = new Float32Array(n * 4), ex = new Float32Array(n * 4), idx = new Uint32Array(ni);
      let v = 0, k = 0; const P = { x: 0, y: 0, z: 0 }, N = { x: 0, y: 0, z: 0 };
      for (const { mesh, o } of parts) {
        const m = mesh.pos.length / 3, pv = o.piv || [0, 0, 0]; for (let i = 0; i < mesh.idx.length; i++) idx[k++] = mesh.idx[i] + v;
        for (let i = 0; i < m; i++) {
          const j = v + i; P.x = mesh.pos[i * 3]; P.y = mesh.pos[i * 3 + 1]; P.z = mesh.pos[i * 3 + 2]; N.x = mesh.nrm[i * 3]; N.y = mesh.nrm[i * 3 + 1]; N.z = mesh.nrm[i * 3 + 2];
          pos[j * 3] = P.x; pos[j * 3 + 1] = P.y; pos[j * 3 + 2] = P.z; nrm[j * 3] = N.x; nrm[j * 3 + 1] = N.y; nrm[j * 3 + 2] = N.z;
          const c = typeof o.col === 'function' ? o.col(P, N) : Array.isArray(o.col) ? o.col : lin(o.col || '#808080'); col[j * 4] = c[0]; col[j * 4 + 1] = c[1]; col[j * 4 + 2] = c[2]; col[j * 4 + 3] = 1;
          uv[j * 2] = o.g * 16 + (o.part || 0); uv[j * 2 + 1] = o.side || 0; piv[j * 4] = pv[0]; piv[j * 4 + 1] = pv[1]; piv[j * 4 + 2] = pv[2]; piv[j * 4 + 3] = typeof o.t === 'function' ? o.t(P) : (o.t || 0);
          ex[j * 4] = o.thin || 0; ex[j * 4 + 1] = typeof o.coat === 'function' ? o.coat(P, N) : (o.coat === undefined ? 1 : o.coat); ex[j * 4 + 2] = typeof o.glow === 'function' ? o.glow(P, N) : (o.glow || 0); ex[j * 4 + 3] = o.fin || 0;
        }
        v += m;
      }
      const data = { pos, nrm, col, uv, idx, piv, ex }; data.bounds = MK.bounds(data); return data;
    },
  };
}
const ell = (rx, ry, rz, x, y, z, det = 1) => MK.transform(MK.transform(MK.sphere({ r: 1, detail: det }), MK.m4.scale(rx, ry, rz)), MK.m4.translate(x, y, z));

WB.lifeMesh = { GROUP, paper: B, creatures, kun, sheets, asm, ell };
})(typeof globalThis !== 'undefined' ? globalThis : this);
