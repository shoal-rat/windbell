/* WB.paperkit — folded-paper shapes for every slot (origami world, docs/api/paper.md). Pure geometry: no GL.
   Every shape is flat facets with their own corners (no shared vertices, no smoothing): out(a, b, c, ca, cb, cc) receives one
   triangle — corners [x, y, z], corner colours [r, g, b, ao] (linear) — wound so its normal points out of the solid (or to the
   sheet's front). Designs: the 30-unit folded ball (each unit one paper: the rhombus across an edge), the pleated tier (firs),
   the pleated rosette (pine pads, lily pads, caps), the creased leaf, the folded flower, the accordion strip, the folded prism. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const TAU = Math.PI * 2;
const mulc = (c, k, ao) => [c[0] * k, c[1] * k, c[2] * k, ao === undefined ? 1 : ao];
const lite = (c, t, ao) => [c[0] + (0.86 - c[0]) * t, c[1] + (0.84 - c[1]) * t, c[2] + (0.8 - c[2]) * t, ao === undefined ? 1 : ao];   // toward the white of the sheet
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const axes = (d, up) => { const f = unit(d); let r = cross(up || [0, 1, 0], f); if (Math.hypot(r[0], r[1], r[2]) < 1e-3) r = cross([1, 0, 0], f); r = unit(r); return [r, unit(cross(f, r)), f]; };   // right, up, forward

// ------------------------------------------------------------------ the folded ball
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const E = new Map(), key = (a, b) => (a < b ? a * 16 + b : b * 16 + a), fe = F.map((f) => [0, 1, 2].map((k) => { const q = key(f[k], f[(k + 1) % 3]); if (!E.has(q)) E.set(q, E.size); return E.get(q); }));
  // three papers so that every pyramid shows all three (edge colouring, found once by backtracking)
  const col = new Array(E.size).fill(-1);
  const go = (i) => { if (i === fe.length) return true; const e = fe[i], P = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const p of P) { if ([0, 1, 2].some((k) => col[e[k]] >= 0 && col[e[k]] !== p[k])) continue; const old = e.map((q) => col[q]); e.forEach((q, k) => { col[q] = p[k]; }); if (go(i + 1)) return true; e.forEach((q, k) => { col[q] = old[k]; }); }
    return false; };
  go(0);
  return { V, F, fe, col };
})();
/** out, centre, radii [x, y, z], cols: 3 papers [r,g,b], o: {spin, spike (tip radius / base radius, 1.22 = the folded unit), tip (white at the tips 0..1), ao (shade in the grooves)} */
function ball(out, c, r, cols, o = {}) {
  const s = Math.sin(o.spin || 0), k = Math.cos(o.spin || 0), s2 = Math.sin((o.spin || 0) * 1.7 + 0.6), k2 = Math.cos((o.spin || 0) * 1.7 + 0.6);
  const sp = o.spike || 1.22, b0 = 1 / Math.max(1, sp * 0.97), t0 = sp * b0, tip = o.tip === undefined ? 0.16 : o.tip, g = o.ao === undefined ? 0.62 : o.ao;
  const at = (v, m) => { const x = k * v[0] + s * v[2], z0 = -s * v[0] + k * v[2], y = k2 * v[1] - s2 * z0, z = s2 * v[1] + k2 * z0; return [c[0] + x * r[0] * m, c[1] + y * r[1] * m, c[2] + z * r[2] * m]; };
  ICO.F.forEach((f, i) => {
    const A = ICO.V[f[0]], B = ICO.V[f[1]], C = ICO.V[f[2]], D = unit([A[0] + B[0] + C[0], A[1] + B[1] + C[1], A[2] + B[2] + C[2]]);
    const P = [at(A, b0), at(B, b0), at(C, b0)], T = at(D, t0);
    for (let e = 0; e < 3; e++) { const q = cols[ICO.col[ICO.fe[i][e]] % cols.length]; out(P[e], P[(e + 1) % 3], T, mulc(q, 1, g), mulc(q, 1, g), lite(q, tip, 1)); }
  });
}
/** Pleated tier (a paper umbrella: firs, caps). c = its top centre, R rim radius, h drop to the rim, n pleats, o: {r0 inner radius, dip (valley depth share .12), edge (white at the rim), spin, jag(i) → rim factor} */
function tier(out, c, R, h, n, col, o = {}) {
  const r0 = o.r0 === undefined ? R * 0.08 : o.r0, dip = o.dip === undefined ? 0.13 : o.dip, edge = o.edge === undefined ? 0.2 : o.edge, a0 = o.spin || 0, m = n * 2, rim = [], inn = [];
  for (let i = 0; i < m; i++) { const a = a0 + i / m * TAU, v = i & 1, j = o.jag ? o.jag(i >> 1) : 1, rr = R * (v ? 1 - dip : 1) * j, ri = r0 * (v ? 0.8 : 1);
    rim.push([c[0] + Math.cos(a) * rr, c[1] - h * (v ? 1 + dip * 0.55 : 1) * j, c[2] + Math.sin(a) * rr]); inn.push([c[0] + Math.cos(a) * ri, c[1] - (v ? h * 0.06 : 0), c[2] + Math.sin(a) * ri]); }
  const cv = col.length === 2 ? col : [col, mulc(col, 0.86)];
  for (let i = 0; i < m; i++) { const j = (i + 1) % m, q = cv[i & 1], hi = mulc(q, 0.8, 0.62), lo = lite(q, edge, 1), lv = lite(q, edge * 0.5, 0.84);
    const e0 = i & 1 ? lv : lo, e1 = i & 1 ? lo : lv;
    out(inn[i], inn[j], rim[j], hi, hi, e1); out(inn[i], rim[j], rim[i], hi, e1, e0); }
}
/** Pleated rosette (a round fan lying level): c centre, r [x, z], n pleats, hgt pleat height, dome centre lift, o: {edge, spin, tilt [x, z] slope} */
function rosette(out, c, r, n, hgt, dome, col, o = {}) {
  const m = n * 2, a0 = o.spin || 0, ring = [], edge = o.edge === undefined ? 0.2 : o.edge, tx = o.tilt ? o.tilt[0] : 0, tz = o.tilt ? o.tilt[1] : 0, cv = col.length === 2 ? col : [col, mulc(col, 0.86)];
  for (let i = 0; i < m; i++) { const a = a0 + i / m * TAU, v = i & 1, x = Math.cos(a) * r[0] * (v ? 0.93 : 1), z = Math.sin(a) * r[1] * (v ? 0.93 : 1); ring.push([c[0] + x, c[1] + (v ? -hgt : hgt) + x * tx + z * tz, c[2] + z]); }
  const C = [c[0], c[1] + dome, c[2]];
  for (let i = 0; i < m; i++) { const j = (i + 1) % m, q = cv[i & 1]; out(C, ring[j], ring[i], mulc(q, 0.84, 0.7), lite(q, i & 1 ? edge : edge * 0.4, 1), lite(q, i & 1 ? edge * 0.4 : edge, 1)); }
}
/** Creased leaf (a kite with one ridge): p foot, d direction (its length = the leaf's), up, w width, fold (ridge height / half width), o: {belly (0..1 where it is widest), back: second paper} */
function leaf(out, p, d, up, w, fold, col, o = {}) {
  const L = Math.hypot(d[0], d[1], d[2]), [R, U, F] = axes(d, up), b = (o.belly || 0.42) * L, h = w * 0.5, lift = -fold * h;
  const at = (x, y, z) => [p[0] + R[0] * x + U[0] * y + F[0] * z, p[1] + R[1] * x + U[1] * y + F[1] * z, p[2] + R[2] * x + U[2] * y + F[2] * z];
  const A = at(0, 0, 0), T = at(0, lift * 0.3, L), l = at(-h, lift, b), r = at(h, lift, b), c2 = o.back || mulc(col, 0.84), tp = o.tip === undefined ? 0.18 : o.tip;
  out(A, T, l, mulc(col, 0.86, 0.8), lite(col, tp), mulc(col, 1)); out(A, r, T, mulc(c2, 0.86, 0.8), mulc(c2, 1), lite(c2, tp));
}
/** Folded flower: n petals round axis d, radius r, cup (0 flat … 1 closed), col petals, heart centre */
function flower(out, p, d, r, n, cup, col, heart, spin = 0) {
  const [R, U, F] = axes(d), P = (a, q, h) => [p[0] + (R[0] * Math.cos(a) + U[0] * Math.sin(a)) * q + F[0] * h, p[1] + (R[1] * Math.cos(a) + U[1] * Math.sin(a)) * q + F[1] * h, p[2] + (R[2] * Math.cos(a) + U[2] * Math.sin(a)) * q + F[2] * h];
  const c2 = mulc(col, 0.88), hc = mulc(heart || col, 1, 0.85), cs = Math.cos(cup * 1.3), sn = Math.sin(cup * 1.3);
  for (let i = 0; i < n; i++) { const a = spin + i / n * TAU, w = Math.PI / n * 0.96, A = P(a, r * 0.08, 0), T = P(a, r * cs, r * sn), l = P(a - w, r * 0.62 * cs, r * (0.62 * sn + 0.14)), q = P(a + w, r * 0.62 * cs, r * (0.62 * sn + 0.14));
    out(A, l, T, hc, mulc(col, 1), lite(col, 0.25)); out(A, T, q, hc, lite(c2, 0.25), mulc(c2, 1)); }
}
/** Accordion strip hanging from p: length len, width w, n folds, dir the way it faces, zig fold depth (m), cols [top, bottom], sway tip offset [x, z] */
function strip(out, p, len, w, n, dir, zig, cTop, cBot, bend) {
  const [R, , F] = axes([dir[0], 0, dir[2]]), b = bend || [0, 0]; let a0 = null, b0 = null, c0 = null;
  for (let i = 0; i <= n; i++) { const t = i / n, z = (i & 1 ? 1 : -1) * zig, hw = w * 0.5 * (1 - 0.35 * t), x = p[0] + F[0] * z + b[0] * t * t, y = p[1] - len * t, q = p[2] + F[2] * z + b[1] * t * t;
    const a1 = [x - R[0] * hw, y, q - R[2] * hw], b1 = [x + R[0] * hw, y, q + R[2] * hw], c1 = [cTop[0] + (cBot[0] - cTop[0]) * t, cTop[1] + (cBot[1] - cTop[1]) * t, cTop[2] + (cBot[2] - cTop[2]) * t, 0.8 + 0.2 * t];
    if (i) { const k = i & 1 ? 1 : 0.86, u = mulc(c0, k, c0[3]), v = mulc(c1, k, c1[3]); out(a0, b0, b1, u, u, v); out(a0, b1, a1, u, v, v); }
    a0 = a1; b0 = b1; c0 = c1; }
}
/** Folded prism along pts (stems, limbs, posts): seg sides, r0 → r1; every side one flat strip, alternate sides a shade apart. */
function prism(out, pts, r0, r1, seg, col, o = {}) {
  const n = pts.length - 1, rings = [], tw = o.twist || 0; let ref = null;
  for (let i = 0; i <= n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], d = unit(sub(b, a)); let R = ref ? sub(ref, [d[0] * (ref[0] * d[0] + ref[1] * d[1] + ref[2] * d[2]), d[1] * (ref[0] * d[0] + ref[1] * d[1] + ref[2] * d[2]), d[2] * (ref[0] * d[0] + ref[1] * d[1] + ref[2] * d[2])]) : cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d); R = unit(R); ref = R; const U = cross(d, R), t = i / n, q = (o.radius ? o.radius(t) : 1) * (r0 + (r1 - r0) * t), ring = [];
    for (let s = 0; s < seg; s++) { const g = s / seg * TAU + tw * t; ring.push([pts[i][0] + (R[0] * Math.cos(g) + U[0] * Math.sin(g)) * q, pts[i][1] + (R[1] * Math.cos(g) + U[1] * Math.sin(g)) * q, pts[i][2] + (R[2] * Math.cos(g) + U[2] * Math.sin(g)) * q]); }
    rings.push(ring); }
  for (let i = 0; i < n; i++) for (let s = 0; s < seg; s++) { const e = (s + 1) % seg, k = (s + i) & 1 ? 0.9 : 1.06, a0 = 0.72 + 0.28 * Math.min(1, i / n * 3), c0 = mulc(col, k, a0), c1 = mulc(col, k, Math.min(1, a0 + 0.1)); out(rings[i][s], rings[i][e], rings[i + 1][e], c0, c0, c1); out(rings[i][s], rings[i + 1][e], rings[i + 1][s], c0, c1, c1); }
}
// ------------------------------------------------------------------ cut shapes: outlines [x, y][] round (0, 0), counter-clockwise, about 1 unit across, star-shaped seen from their centre
const TA = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
const shape = {
  /** a round with n scallops, depth k (share of the radius) */
  scallop(n = 9, k = 0.14, sub = 3) { const o = []; for (let i = 0; i < n; i++) for (let j = 0; j < sub; j++) { const u = j / sub; o.push(TA((i + u) / n * TAU, 0.5 * (1 - k + k * Math.sin(Math.PI * u)))); } return o; },
  /** a round cut with pinking shears */
  pinked(n = 12, k = 0.14) { const o = []; for (let i = 0; i < n * 2; i++) o.push(TA(i / (n * 2) * TAU, 0.5 * (i & 1 ? 1 - k : 1))); return o; },
  /** n-pointed star, inner radius k */
  star(n = 5, k = 0.45) { return shape.pinked(n, 1 - k); },
  /** five notched petals (cherry); tip deeper notch */
  sakura(notch = 0.1) { const o = []; for (let i = 0; i < 5; i++) { const a = (i + 0.25) / 5 * TAU, w = TAU / 5; o.push(TA(a - w * 0.5, 0.17), TA(a - w * 0.3, 0.43), TA(a - w * 0.1, 0.5), TA(a, 0.5 - notch), TA(a + w * 0.1, 0.5), TA(a + w * 0.3, 0.43)); } return o; },
  /** plum: five round petals */
  plum() { return shape.scallop(5, 0.42, 4); },
  /** maple: seven pointed lobes on a short foot at −y (the crease runs along y) */
  maple() { const L = [[-2.62, 0.3], [-2.2, 0.17], [-1.72, 0.44], [-1.34, 0.2], [-0.78, 0.55], [-0.36, 0.23], [0, 0.62], [0.36, 0.23], [0.78, 0.55], [1.34, 0.2], [1.72, 0.44], [2.2, 0.17], [2.62, 0.3], [Math.PI, 0.13]]; return L.map(([a, r]) => [Math.sin(-a) * r, Math.cos(a) * r]); },
  /** [flora] maple with five lobes (middle distance, 9 corners) */
  maple5() { const L = [[-1.9, 0.4], [-1.35, 0.2], [-0.8, 0.55], [-0.38, 0.24], [0, 0.62], [0.38, 0.24], [0.8, 0.55], [1.35, 0.2], [1.9, 0.4], [Math.PI, 0.16]]; return L.map(([a, r]) => [Math.sin(-a) * r, Math.cos(a) * r]); },
  /** ginkgo: a fan with a notch, foot at −y */
ginkgo() { const o = [[0, -0.5]]; for (let i = 0; i <= 8; i++) { const a = 0.98 - i / 8 * 1.96, r = i === 4 ? 0.66 : 0.92 + (i & 1 ? 0.05 : 0); o.push([Math.sin(a) * r, -0.5 + Math.cos(a) * r]); } return o; },
  /** a plain pointed leaf, width w, widest at b (0 foot … 1 tip) */
  leaf(w = 0.42, b = 0.42) { return [[0, -0.5], [w * 0.36, -0.5 + b * 0.45], [w * 0.5, -0.5 + b], [w * 0.34, -0.5 + b + (1 - b) * 0.5], [0, 0.5], [-w * 0.34, -0.5 + b + (1 - b) * 0.5], [-w * 0.5, -0.5 + b], [-w * 0.36, -0.5 + b * 0.45]]; },
  /** a cloud: flat foot at y = 0, n round bumps, highest near the middle; 1 wide, about k high; star-shaped from [0, 0.02] */
  cloud(n = 5, k = 0.5, seed = 0, pts = 34) {
    const h = (i) => { const v = Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); }, C = [], o = [];
    for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, r = k * (0.2 + 0.24 * (1 - u * u) + 0.1 * h(i)); C.push([u * (0.5 - k * 0.24), (k - r) * (1 - 0.86 * u * u) * (0.72 + 0.28 * h(i + 9)), r]); }
    for (let j = 0; j <= pts; j++) { const a = j / pts * Math.PI, dx = Math.cos(a), dy = Math.sin(a); let best = 0.06;
      for (const [x, y, r] of C) { const b = x * dx + (y - 0.02) * dy, d = b * b - (x * x + (y - 0.02) * (y - 0.02) - r * r); if (d > 0) best = Math.max(best, b + Math.sqrt(d)); }
      o.push([dx * best, 0.02 + dy * best]); }
    o[0][1] = 0; o[pts][1] = 0; return o; },
};
/** A place for a cut shape: origin p, up the sheet (outline +y) d, face n, size s → at(x, y, h) in metres. */
function place(p, d, n, s) { const [R, U, F] = axes(d, n); return (x, y, h) => [p[0] + (R[0] * x + F[0] * y) * s + U[0] * h * s, p[1] + (R[1] * x + F[1] * y) * s + U[1] * h * s, p[2] + (R[2] * x + F[2] * y) * s + U[2] * h * s]; }
/**
 * One cut-out: out, outline, at (place()), col, o: {fold (height of the outer parts per unit of |x|: a crease along y; < 0 folds down), cup (lift with the
 * radius²), thick (units; 0 = one sheet, both faces; > 0 = card with a pale rim), edge (0..1 paleness of the outer vertices), back (paper of the reverse
 * of a card), c0 [x, y] the centre the outline is star-shaped from, ao (shade at the centre)}. ≈ 1 triangle per outline point (+ 3 with thickness).
 */
function cut(out, outline, at, col, o = {}) {
  const f = o.fold || 0, cp = o.cup || 0, th = o.thick || 0, c0 = o.c0 || [0, 0], e = o.edge === undefined ? 0.2 : o.edge, z = (x, y) => f * Math.abs(x) + cp * (x * x + y * y);
  const cc = mulc(col, 0.92, o.ao === undefined ? 0.8 : o.ao), ce = lite(col, e, 1), n = outline.length, A = at(c0[0], c0[1], z(c0[0], c0[1])), B = th ? at(c0[0], c0[1], z(c0[0], c0[1]) - th) : null, bk = o.back || col, rim = lite(col, 0.6, 0.95);
  for (let i = 0; i < n; i++) { const p = outline[i], q = outline[(i + 1) % n], P = at(p[0], p[1], z(p[0], p[1])), Q = at(q[0], q[1], z(q[0], q[1]));
    out(A, P, Q, cc, ce, ce);
    if (th) { const P2 = at(p[0], p[1], z(p[0], p[1]) - th), Q2 = at(q[0], q[1], z(q[0], q[1]) - th); out(B, Q2, P2, mulc(bk, 0.85, 0.7), mulc(bk, 0.95, 0.85), mulc(bk, 0.95, 0.85)); out(P2, Q2, Q, rim, rim, rim); out(P2, Q, P, rim, rim, rim); } }
}
// ------------------------------------------------------------------ [flora] more folds: fans, gems, discs, spirals, fringe, crumpled blocks
/** Pleated fan: p foot, d its middle direction, n its face, R radius, ang opening (rad), k pleats (2 facets each), cols [ridge, valley], o: {pleat (fold height / R), notch (radius share of the valleys), bowl (lift of the rim / R)} */
function fan(out, p, d, n, R, ang, k, cols, o = {}) {
  const [X, U, F] = axes(d, n), m = k * 2, pl = (o.pleat === undefined ? 0.07 : o.pleat) * R, nt = o.notch || 0.93, bw = (o.bowl || 0) * R, rim = [];
  for (let i = 0; i <= m; i++) { const a = (i / m - 0.5) * ang, v = i & 1, r = R * (v ? 1 : nt), h = (v ? pl : -pl) + bw, x = Math.sin(a) * r, z = Math.cos(a) * r; rim.push([p[0] + X[0] * x + F[0] * z + U[0] * h, p[1] + X[1] * x + F[1] * z + U[1] * h, p[2] + X[2] * x + F[2] * z + U[2] * h]); }
  for (let i = 0; i < m; i++) { const q = cols[(i & 1) % cols.length]; out(p, rim[i], rim[i + 1], mulc(q, 0.94, 0.74), mulc(q, 1, 1), mulc(q, 1, 1)); }
}
/** Folded gem (a ball with few folds): an apex, a ring of n, a foot → 2 n facets; papers cols [dark, main, light]: light on top, dark below. o: {spin, h (height share of the ring), foot (depth share)} */
function gem(out, c, r, n, cols, o = {}) {
  const a0 = o.spin || 0, h = o.h === undefined ? 0.1 : o.h, ring = [], A = [c[0], c[1] + r[1], c[2]], B = [c[0], c[1] - r[1] * (o.foot || 0.92), c[2]];
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, k = i & 1 ? 0.95 : 1.04; ring.push([c[0] + Math.cos(a) * r[0] * k, c[1] + r[1] * (h + (i & 1 ? 0.14 : -0.1)), c[2] + Math.sin(a) * r[2] * k]); }
  for (let i = 0; i < n; i++) { const P = ring[i], Q = ring[(i + 1) % n]; out(A, Q, P, mulc(cols[i & 1 ? 2 : 1], 1, 1), mulc(cols[i & 1 ? 2 : 1], 1, 0.96), mulc(cols[i & 1 ? 2 : 1], 1, 0.96)); out(B, P, Q, mulc(cols[0], 1, 0.8), mulc(cols[i % 3 ? 0 : 1], 1, 0.96), mulc(cols[i % 3 ? 0 : 1], 1, 0.96)); }
}
/** The ball with 20 plain faces (middle distance); papers by height: light above, main, dark below. */
function ico(out, c, r, cols, o = {}) {
  const s = Math.sin(o.spin || 0), k = Math.cos(o.spin || 0), at = (v) => [c[0] + (k * v[0] + s * v[2]) * r[0], c[1] + v[1] * r[1], c[2] + (-s * v[0] + k * v[2]) * r[2]];
  ICO.F.forEach((f, i) => { const y = (ICO.V[f[0]][1] + ICO.V[f[1]][1] + ICO.V[f[2]][1]) / 3, q = cols[y > 0.42 ? (i & 1 ? 2 : 1) : y > -0.3 ? (i & 1 ? 1 : 0) : 0], w = mulc(q, 1, 1); out(at(ICO.V[f[0]]), at(ICO.V[f[1]]), at(ICO.V[f[2]]), w, w, w); });
}
/** A punched disc: middle p, face n, radius r, k corners (k − 2 facets). */
function disc(out, p, n, r, k, col, spin = 0) {
  const [X, U] = axes(n), c = mulc(col, 1, 1), q = (i) => { const a = spin + i / k * TAU; return [p[0] + (X[0] * Math.cos(a) + U[0] * Math.sin(a)) * r, p[1] + (X[1] * Math.cos(a) + U[1] * Math.sin(a)) * r, p[2] + (X[2] * Math.cos(a) + U[2] * Math.sin(a)) * r]; }, A = q(0);
  for (let i = 1; i < k - 1; i++) out(A, q(i), q(i + 1), c, c, c);
}
/** A printed or rolled spiral on a disc: middle p, face n, outer radius r, turns, line width w, k pieces (2 facets each). */
function spiral(out, p, n, r, turns, w, k, col) {
  const [X, U, F] = axes(n), c = mulc(col, 1, 1), at = (t, d) => { const a = t * turns * TAU, q = r * (1 - 0.86 * t) + d; return [p[0] + (X[0] * Math.cos(a) + U[0] * Math.sin(a)) * q + F[0] * 0.012, p[1] + (X[1] * Math.cos(a) + U[1] * Math.sin(a)) * q + F[1] * 0.012, p[2] + (X[2] * Math.cos(a) + U[2] * Math.sin(a)) * q + F[2] * 0.012]; };
  for (let i = 0; i < k; i++) { const a = at(i / k, 0), b = at(i / k, -w), d = at((i + 1) / k, 0), e = at((i + 1) / k, -w); out(a, b, e, c, c, c); out(a, e, d, c, c, c); }
}
/** A strip of card cut into a fringe: at(u) its foot line, f(u) the horizontal way its blades bend, h height, n blades, cols [body, tip], o: {band share uncut, bend (rad), jag(i) → height factor, low: 1 = two facets a blade less} */
function fringe(out, at, f, h, n, cols, o = {}) {
  const bd = o.band === undefined ? 0.3 : o.band, bend = o.bend === undefined ? 0.85 : o.bend, B = mulc(cols[0], 0.92, 0.8), C = mulc(cols[0], 1, 1), T = mulc(cols[1], 1, 1);
  for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n, um = (u0 + u1) / 2, a = at(u0), b = at(u1), g = f(um), j = h * (o.jag ? o.jag(i) : 1), hb = h * bd, l1 = (j - hb) * 0.46, l2 = (j - hb) * 0.6, s1 = Math.sin(bend * 0.4), k1 = Math.cos(bend * 0.4), s2 = Math.sin(bend), k2 = Math.cos(bend);
    const A = [a[0] + g[0] * hb * 0.12, a[1] + hb, a[2] + g[2] * hb * 0.12], D = [b[0] + g[0] * hb * 0.12, b[1] + hb, b[2] + g[2] * hb * 0.12], q = 0.13;
    if (hb > 0) { out(a, b, D, B, B, C); out(a, D, A, B, C, C); }
    const M = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2, (A[2] + D[2]) / 2];
    if (o.low) { out(A, D, [M[0] + g[0] * (l1 * s1 + l2 * s2), M[1] + l1 * k1 + l2 * k2, M[2] + g[2] * (l1 * s1 + l2 * s2)], T, T, T); continue; }
    const E = [A[0] + (D[0] - A[0]) * q + g[0] * l1 * s1, A[1] + l1 * k1, A[2] + (D[2] - A[2]) * q + g[2] * l1 * s1], G = [D[0] - (D[0] - A[0]) * q + g[0] * l1 * s1, D[1] + l1 * k1, D[2] - (D[2] - A[2]) * q + g[2] * l1 * s1];
    out(A, D, G, C, C, C); out(A, G, E, C, C, C);
    out(E, G, [M[0] + g[0] * (l1 * s1 + l2 * s2), M[1] + l1 * k1 + l2 * k2, M[2] + g[2] * (l1 * s1 + l2 * s2)], T, T, T);
  }
}
/** A crumpled block standing on the ground: r [x, y, z] half widths and height, n sides (≈ 3 n + 2 facets), rnd, cols [dark, main, light]: light where a facet looks up, dark where it looks down or away. */
function crumple(out, r, n, rnd, cols) {
  const lo = [], hi = [], a0 = rnd() * TAU, lx = (rnd() - 0.5) * 0.5, lz = (rnd() - 0.5) * 0.5;
  for (let i = 0; i < n; i++) { const a = a0 + (i + (rnd() - 0.5) * 0.55) / n * TAU, k = 0.82 + 0.36 * rnd(); lo.push([Math.cos(a) * r[0] * k, -0.12 * r[1], Math.sin(a) * r[2] * k]); const b = a + (rnd() - 0.5) * 0.5 + Math.PI / n * 0.7, q = 0.42 + 0.34 * rnd(); hi.push([Math.cos(b) * r[0] * q + lx * r[0], r[1] * (0.6 + 0.4 * rnd()), Math.sin(b) * r[2] * q + lz * r[2]]); }
  const T = [lx * r[0] * 1.1, r[1] * (0.86 + 0.26 * rnd()), lz * r[2] * 1.1];
  const put = (a, b, c) => { const N = unit(cross(sub(b, a), sub(c, a))), y = Math.abs(N[1]), q = y > 0.62 ? 2 : y > 0.28 ? 1 : 0, w = q === 1 && rnd() < 0.3 ? 2 : q; out(a, b, c, mulc(cols[w], 1, a[1] < 0 ? 0.8 : 1), mulc(cols[w], 1, b[1] < 0 ? 0.8 : 1), mulc(cols[w], 1, c[1] < 0 ? 0.8 : 1)); };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (rnd() < 0.5) { put(lo[i], hi[i], hi[j]); put(lo[i], hi[j], lo[j]); } else { put(lo[i], hi[i], lo[j]); put(hi[i], hi[j], lo[j]); } put(hi[i], T, hi[j]); }
}
/** out() that appends to plain arrays {pos, nrm, col, uv, idx} (uv = metres on the facet's own plane): for meshes outside the flora slot. */
function sheet(M) {
  return (a, b, c, ca, cb, cc) => {
    const e1 = sub(b, a), e2 = sub(c, a), n = unit(cross(e1, e2)), T = unit(e1), B = cross(n, T), base = M.pos.length / 3, off = base * 0.37 % 3.2;
    [[a, ca], [b, cb], [c, cc]].forEach(([p, q]) => { const d = sub(p, a); M.pos.push(p[0], p[1], p[2]); M.nrm.push(n[0], n[1], n[2]); M.col.push(q[0], q[1], q[2], q[3] === undefined ? 1 : q[3]); M.uv.push(d[0] * T[0] + d[1] * T[1] + d[2] * T[2] + off, d[0] * B[0] + d[1] * B[1] + d[2] * B[2] + off * 1.7); });
    M.idx.push(base, base + 1, base + 2);
  };
}
WB.paperkit = { ball, tier, rosette, leaf, flower, strip, prism, shape, place, cut, sheet, lite, mulc, axes, ICO, /* [flora] */ fan, gem, ico, disc, spiral, fringe, crumple };
})(typeof globalThis !== 'undefined' ? globalThis : this);
