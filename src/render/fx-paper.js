/* WB.fxPaper — cut paper in the air (owner: stage, round 8a). Everything a flight or a duel throws up is a CUT-OUT: flat facets
   with two printed tones, a thin ink line and a white border, drawn opaque (depth written, no blend, no texture). Two programs:
     cut-outs — one instanced draw per shape that is on screen: put(shape, x, y, z, size, main, second, o…) with the sheet's
                orientation in FP.Q (faceEye · alongEye · basis · spinX/Y/Z). size 1 = the body fills a hit radius of 1.
                Border ≥ 1.5 px and ink line ≥ 1 px whatever the distance; the reverse is undyed paper; a hinge bends the sheet
                along its crease (a petal flutters, a wing beats); `tear` leaves one ragged half or one of n pieces of it.
     ribbons  — one instanced draw: rib(a, b, …) flat strips folded along the middle: plain, "cut here" dashes that are cut
                open from one end, crêpe, a band with punched notes.
     facets   — one instanced draw: FP.pen, sheets that really FOLD (round 8q): triangles in a local frame that is hinged about its
                creases (push · hinge · tri / quad · pop), front and back in two papers, a pale cut edge only where the sheet ends,
                prints that lie on the sheet (waves, hemp leaf, checks, a leopard's spots, a hand). Figures: fx-arts.js, fx-journey.js.
   On top: `bit` (one pool of tumbling pieces: confetti, torn halves, spray), `wreath` (a ring to fly through), `pole` (a tall
   spiral of strips), `ringcut` (a thin cut ring), `pop` (a ring cut like a star), `sticker`.
   Colours are packed numbers: FP.col(name) of WB.colour.STAGE, FP.pack([r, g, b]) of anything linear.
   begin(frame) once per frame by the first module that updates, flush(pass) once in the transparent pass. No allocation per frame. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const TAU = Math.PI * 2, PK = WB.paperkit, SH = PK.shape;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ================================================================== colours: one float holds a linear colour (square-root coded, 8 bits each)
const pack = (c) => { const q = (v) => Math.round(Math.sqrt(clamp01(v)) * 255); return q(c[0]) * 65536 + q(c[1]) * 256 + q(c[2]); };
const NAMED = Object.create(null);
/** A colour of the table STAGE by name (cached). */
function col(name) { let v = NAMED[name]; if (v === undefined) { const c = WB.colour.stage[name]; v = NAMED[name] = c ? pack(c) : pack([0.8, 0.1, 0.8]); } return v; }
const has = (name) => !!WB.colour.stage[name];
/** An old light colour (HDR) as a paper: its hue, printed solid. */
function ofLight(r, g, b) { const m = Math.max(r, g, b, 1e-4); return pack([Math.pow(r / m, 1.7) * 0.8, Math.pow(g / m, 1.7) * 0.8, Math.pow(b / m, 1.7) * 0.8]); }

// ================================================================== shapes
// roles: 0 main · 1 second · 2 border (white → vermilion with heat) · 3 ink · 4 white paper · 5 main, deep · 6 main, pale · 7 second, deep · 8 main in front, second behind
const Z_INK = -0.018, Z_EDGE = -0.036;
const newMesh = () => ({ pos: [], nrm: [], col: [], uv: [], idx: [] });
function tri(M, a, b, c, role, tone, o) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; let l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return;
  if (!(o && o.solid) && n[2] < 0) l = -l; n = [n[0] / l, n[1] / l, n[2] / l];
  const hw = o && o.hw !== undefined ? o.hw : 1, base = M.pos.length / 3, u = o && o.u;
  [a, b, c].forEach((p, i) => { M.pos.push(p[0], p[1], p[2]); M.nrm.push(n[0], n[1], n[2]); M.col.push(role, tone, hw, u ? u[i][2] : 0); M.uv.push(u ? u[i][0] : 0, u ? u[i][1] : 0); });
  M.idx.push(base, base + 1, base + 2);
}
/** Outward mitre directions of a closed counter-clockwise outline. */
function mitres(O) {
  const n = O.length, N = O.map((p, i) => { const q = O[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  return O.map((p, i) => { const a = N[(i + n - 1) % n], b = N[i]; let mx = a[0] + b[0], my = a[1] + b[1]; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const k = 1 / Math.max(mx * a[0] + my * a[1], 0.5); return [mx * k, my * k]; });
}
/** The three rims round an outline: ink, white, (heavy) a second ink line outside. */
function rims(M, O, z, o) {
  const n = O.length, U = mitres(O), heavy = o.heavy, ink = o.ink !== false, hw = o.hw;
  const strip = (l0, l1, role, dz) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = O[i], q = O[j], P = [p[0], p[1], z(p[0], p[1]) + dz], Q = [q[0], q[1], z(q[0], q[1]) + dz], a = U[i], b = U[j];
    const k = (P2, u, la, Q2, v, lb, R2, w, lc) => { const base = M.pos.length / 3; [[P2, u, la], [Q2, v, lb], [R2, w, lc]].forEach(([s, t, l]) => { M.pos.push(s[0], s[1], s[2]); M.nrm.push(0, 0, 1); M.col.push(role, 1, hw === undefined ? 1 : hw, l); M.uv.push(t[0], t[1]); }); M.idx.push(base, base + 1, base + 2); };
    k(P, a, l0, P, a, l1, Q, b, l1); k(P, a, l0, Q, b, l1, Q, b, l0); } };
  if (ink) strip(0, 1, 3, Z_INK);
  strip(ink ? 1 : 0, 2, 2, Z_EDGE);
  if (heavy) strip(2, 3, 3, Z_EDGE * 1.6);
}
/** One cut sheet: a fan of facets from c0, folded along x = 0 (fold) and cupped (cup), with its rims. o.role(i, mx, my) / o.tone(i, mx, my) choose the paper of a facet. */
function plate(M, O, o = {}) {
  const f = o.fold || 0, cp = o.cup || 0, dz = o.dz || 0, c0 = o.c0 || [0, 0], n = O.length, rg = o.ridge || 0;
  const z = (x, y) => f * Math.abs(x) + cp * (x * x + y * y) + dz, A = [c0[0], c0[1], z(c0[0], c0[1]) + rg];
  for (let i = 0; i < n; i++) {
    const p = O[i], q = O[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    tri(M, A, [p[0], p[1], z(p[0], p[1])], [q[0], q[1], z(q[0], q[1])], o.role === undefined ? 0 : typeof o.role === 'function' ? o.role(i, mx, my) : o.role, typeof o.tone === 'function' ? o.tone(i, mx, my) : o.tone || (mx < 0 ? 1 : 0.84), { hw: o.hw });
  }
  if (o.rim !== false) rims(M, O, z, o);
}
/** A band along points (flat, z by zig): tones alternate; rims on both sides. */
function band(M, P, w, o = {}) {
  const n = P.length, L = [], R = [];
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = (typeof w === 'function' ? w(i / (n - 1)) : w) * 0.5, zz = (o.dz || 0) + (o.zig ? (i & 1 ? o.zig : -o.zig) : 0); L.push([P[i][0] - dy / l * h, P[i][1] + dx / l * h, zz]); R.push([P[i][0] + dy / l * h, P[i][1] - dx / l * h, zz]); }
  for (let i = 0; i + 1 < n; i++) { const r = typeof o.role === 'function' ? o.role(i) : o.role || 0, t = i & 1 ? 0.84 : 1; tri(M, R[i], R[i + 1], L[i + 1], r, t, o); tri(M, R[i], L[i + 1], L[i], r, t, o); }
  if (o.rim !== false) { const O = R.concat(L.slice().reverse()), zs = new Map(); O.forEach((p) => zs.set(p[0].toFixed(5) + p[1].toFixed(5), p[2])); rims(M, O, (x, y) => { const v = zs.get(x.toFixed(5) + y.toFixed(5)); return v === undefined ? o.dz || 0 : v; }, o); }
}
const sc = (O, k, dx = 0, dy = 0) => O.map((p) => [p[0] * k + dx, p[1] * k + dy]);
const mir = (H) => H.concat(H.slice(1, -1).reverse().map((p) => [-p[0], p[1]]));   // right half, foot → tip, both on the axis
const round = (n, r, dx = 0, dy = 0, a0 = 0) => { const o = []; for (let i = 0; i < n; i++) o.push([dx + Math.cos(a0 + i / n * TAU) * r, dy + Math.sin(a0 + i / n * TAU) * r]); return o; };
const polar = (per, H, rep) => { const o = []; for (let i = 0; i < rep; i++) for (const [a, r] of H) { const t = (i + a / per) / rep * TAU; o.push([Math.sin(-t) * r, Math.cos(t) * r]); } return o; };   // H: [share of the sector 0..per, r], CCW from +y
const rect = (w, h, dx = 0, dy = 0) => [[dx - w / 2, dy - h / 2], [dx + w / 2, dy - h / 2], [dx + w / 2, dy + h / 2], [dx - w / 2, dy + h / 2]];
const flat = (r, t) => ({ role: r, tone: t || 1, rim: false });

const DEF = {
  // ---- light bullets
  firefly(M) {   // a lamp-bug: pale wings spread from a dark shoulder, its tail a round striped lamp
    for (const s of [-1, 1]) { const o = [[s * 0.1, 0.4], [s * 0.74, 0.22], [s * 1.3, 0.48], [s * 1.38, 0.84], [s * 0.94, 1.0], [s * 0.3, 0.78]]; plate(M, s > 0 ? o : o.slice().reverse(), { role: 4, dz: -0.06, c0: [s * 0.76, 0.62], tone: s > 0 ? 0.88 : 1 }); }
    plate(M, round(12, 0.74, 0, -0.32), { c0: [0, -0.32], ridge: 0.1 }); plate(M, round(9, 0.36, 0, -0.42), { ...flat(4), dz: 0.13, c0: [0, -0.42] }); band(M, [[-0.62, -0.04], [0, -0.12], [0.62, -0.04]], 0.1, { ...flat(1), dz: 0.1 });
    plate(M, mir([[0, 0.12], [0.36, 0.24], [0.42, 0.56], [0.2, 0.9], [0, 0.98]]), { role: 1, rim: false, dz: 0.12, c0: [0, 0.54] }); for (const s of [-1, 1]) band(M, [[s * 0.08, 0.9], [s * 0.2, 1.14], [s * 0.42, 1.24]], 0.07, { ...flat(1), dz: 0.05 });
  },
  snow(M) {      // six-fold cut
    plate(M, polar(1, [[0, 1.14], [0.13, 0.84], [0.25, 0.94], [0.32, 0.58], [0.5, 0.36], [0.68, 0.58], [0.75, 0.94], [0.87, 0.84]], 6), { tone: (i) => (i % 8 < 4 ? 1 : 0.82), cup: 0.1 });
    plate(M, polar(1, [[0, 0.62], [0.5, 0.2]], 6), { ...flat(1), tone: (i) => (i & 1 ? 0.9 : 1), dz: 0.05 });
  },
  petal(M) {     // magnolia: broad, dark at the foot, its tip curled over
    const O = mir([[0, -1.02], [0.2, -0.86], [0.58, -0.3], [0.76, 0.24], [0.62, 0.7], [0.26, 0.98], [0, 1.08]]);
    plate(M, O, { fold: 0.3, cup: 0.12, role: 0, tone: (i, x) => (x < 0 ? 1 : 0.84) });
    plate(M, mir([[0, -0.98], [0.2, -0.72], [0.24, -0.3], [0, 0.34]]), { ...flat(1), fold: 0.3, cup: 0.12, dz: 0.03, tone: (i, x) => (x < 0 ? 1 : 0.86) });
    plate(M, mir([[0, 0.66], [0.34, 0.8], [0.26, 0.98], [0, 1.08]]), { ...flat(6), fold: 0.3, cup: 0.12, dz: 0.06, c0: [0, 0.9], tone: (i, x) => (x < 0 ? 1 : 0.9) });
  },
  leaf(M) {      // maple: seven slender lobes, each folded, with veins and a stalk
    const A = [2.36, 1.6, 0.8, 0, -0.8, -1.6, -2.36], len = [0.6, 0.92, 1.08, 1.18, 1.08, 0.92, 0.6], at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r], O = [at(2.86, 0.2)];
    A.forEach((a, i) => { O.push(at(a + 0.25, len[i] * 0.72), at(a, len[i]), at(a - 0.25, len[i] * 0.72)); O.push(i < 6 ? at((a + A[i + 1]) / 2, 0.52) : at(-2.86, 0.2)); });
    plate(M, [[-0.05, -0.1], [0.02, -1.08], [0.15, -1.06], [0.06, -0.1]], { role: 1, dz: -0.07, c0: [0.04, -0.6] });
    plate(M, O, { fold: 0.2, tone: (i) => (i % 4 === 0 || i % 4 === 1 ? 1 : 0.8) });
    for (let i = 1; i < 6; i++) band(M, [[0, -0.12], at(A[i], len[i] * 0.42), at(A[i], len[i] * 0.8)], (t) => 0.1 * (1 - t) + 0.02, { ...flat(1), dz: 0.1 });
  },
  ivy(M) {       // ivy: five blunt points, pale veins
    plate(M, [[-0.05, -0.3], [0.06, -1.06], [0.19, -1.02], [0.06, -0.3]], { role: 1, dz: -0.07, c0: [0.06, -0.7] });
    plate(M, mir([[0, -0.44], [0.34, -0.68], [0.76, -0.74], [0.64, -0.2], [1.0, 0.24], [0.46, 0.44], [0.24, 0.8], [0, 1.12]]), { fold: 0.22, c0: [0, -0.1], tone: (i, x) => (x < 0 ? (i & 1 ? 1 : 0.92) : (i & 1 ? 0.8 : 0.86)) });
    for (const t of [[0, 0.86], [0.72, 0.2], [-0.72, 0.2], [0.52, -0.52], [-0.52, -0.52]]) band(M, [[0, -0.36], [t[0] * 0.5, -0.36 + (t[1] + 0.36) * 0.52], t], (u) => 0.1 * (1 - u) + 0.02, { ...flat(1), dz: 0.14 });
  },
  willow(M) {    // a slip of a leaf, folded along its rib
    plate(M, mir([[0, -1.16], [0.24, -0.62], [0.42, 0], [0.28, 0.6], [0, 1.2]]), { fold: 0.34, tone: (i, x) => (x < 0 ? 1 : 0.8) }); band(M, [[0, -0.98], [0, 0], [0, 0.9]], (u) => 0.12 * (1 - u) + 0.03, { ...flat(1), dz: 0.05 });
  },
  paper(M) {     // a charm: a tall slip with cut corners, a seal, three strokes
    plate(M, [[-0.56, -1.12], [0.56, -1.12], [0.56, 0.86], [0.34, 1.12], [-0.34, 1.12], [-0.56, 0.86]], { fold: 0.1, tone: (i, x) => (x < 0 ? 1 : 0.9) });
    plate(M, rect(0.62, 0.52, 0, 0.56), { ...flat(1), dz: 0.09, c0: [0, 0.56] });
    plate(M, rect(0.2, 0.2, 0, 0.56), { ...flat(4), dz: 0.12, c0: [0, 0.56] });
    for (let k = 0; k < 3; k++) plate(M, [[-0.3, 0.0 - k * 0.34], [0.32, 0.08 - k * 0.34], [0.32, 0.2 - k * 0.34], [-0.3, 0.12 - k * 0.34]], { ...flat(1), tone: 0.86, dz: 0.09, c0: [0, 0.1 - k * 0.34] });
  },
  shard(M) {     // a folded dart
    plate(M, [[0, 1.28], [-0.72, -0.86], [0, -0.42], [0.72, -0.86]], { fold: 0.42, c0: [0, 0.1], role: (i, x) => (x < 0 ? 0 : 1) });
  },
  silk(M) { band(M, [[-1.12, -0.36], [-0.72, 0.18], [-0.24, 0.34], [0.24, -0.12], [0.7, -0.34], [1.12, 0.22]], 0.62, { role: (i) => (i & 1 ? 1 : 0), zig: 0.09 }); },
  feather(M) {
    plate(M, [[0, -1.32], [0.1, -0.92], [0.4, -0.66], [0.5, -0.28], [0.3, -0.16], [0.52, 0.02], [0.52, 0.5], [0.3, 0.98], [0, 1.24], [-0.26, 0.98], [-0.44, 0.5], [-0.46, -0.06], [-0.24, -0.22], [-0.42, -0.4], [-0.34, -0.72], [-0.1, -0.92]], { fold: 0.26, role: (i, x, y) => (y > 0.42 ? 1 : 0) });
    plate(M, [[-0.045, -1.3], [0.045, -1.3], [0.03, 0.9], [-0.03, 0.9]], { ...flat(4), dz: 0.05, c0: [0, 0] });
  },
  sand(M) { plate(M, [[0, -1.16], [0.8, 0], [0, 1.16], [-0.8, 0]], { ridge: 0.3, role: (i) => (i === 0 || i === 2 ? 0 : 1), tone: (i) => [1, 1, 0.8, 0.86][i] }); },
  foxfire(M) {   // a flame of three tongues
    plate(M, [[0, -0.98], [0.46, -0.84], [0.8, -0.42], [0.84, 0.06], [0.98, 0.62], [0.52, 0.34], [0.34, 0.62], [0.06, 1.32], [-0.22, 0.6], [-0.46, 0.36], [-0.88, 0.76], [-0.84, 0.02], [-0.78, -0.44], [-0.44, -0.84]], { c0: [0, -0.28], fold: 0.16, tone: (i) => (i & 1 ? 1 : 0.86) });
    plate(M, [[0, -0.78], [0.42, -0.46], [0.4, 0.02], [0.05, 0.62], [-0.36, 0.06], [-0.42, -0.46]], { ...flat(1), dz: 0.12, c0: [0, -0.3], tone: (i, x) => (x < 0 ? 1 : 0.9) });
  },
  floret(M) {    // osmanthus: four round petals
    plate(M, SH.scallop(4, 0.4, 4).map(([x, y]) => [x * 2.1, y * 2.1]), { cup: 0.2, tone: (i) => ((i >> 1) & 1 ? 0.86 : 1) });
    plate(M, round(8, 0.27), { ...flat(1), dz: 0.05 });
  },
  blossom(M) { plate(M, sc(SH.sakura(0.1), 2.15), { cup: 0.25, tone: (i) => (i % 6 < 3 ? 1 : 0.86) }); plate(M, SH.star(5, 0.4).map(([x, y]) => [x * 0.8, y * 0.8]), { ...flat(1), dz: 0.06 }); },
  wave(M) {      // the crest of a small wave: a curl and its scales
    plate(M, [[-1.1, -0.62], [1.02, -0.62], [1.1, -0.1], [0.86, 0.5], [0.36, 0.94], [-0.22, 1.0], [-0.62, 0.66], [-0.5, 0.26], [-0.1, 0.3], [0.02, 0.02], [-0.42, -0.2], [-0.9, -0.28]], { c0: [0.34, 0.0], tone: (i) => (i & 1 ? 0.88 : 1) });
    for (let k = 0; k < 3; k++) band(M, [0, 1, 2, 3, 4].map((j) => { const a = -0.25 + j * 0.42; return [0.34 + Math.cos(a) * (0.34 + k * 0.19) * 0.95, -0.36 + Math.sin(a) * (0.4 + k * 0.24)]; }), 0.075, { ...flat(4), dz: 0.05 });
  },
  fish(M) {      // seen from the side, swimming up
    plate(M, [[0, -0.5], [-0.5, -1.16], [0, -0.94], [0.5, -1.16]], { role: 1, dz: -0.06, c0: [0, -0.84], tone: (i) => (i & 1 ? 0.86 : 1) });
    plate(M, [[0.3, 0.5], [0.84, -0.06], [0.3, -0.24]], { role: 1, dz: -0.05, c0: [0.44, 0.06] });
    plate(M, mir([[0, -0.72], [0.24, -0.5], [0.46, 0], [0.4, 0.56], [0.16, 0.98], [0, 1.1]]), { fold: 0.16, c0: [0, 0.1], role: (i, x) => (x < 0 ? 6 : 0) });
    band(M, [[-0.4, 0.42], [-0.08, 0.32], [0.18, 0.36], [0.4, 0.48]], 0.08, { ...flat(4), dz: 0.12 }); plate(M, round(8, 0.1, 0.1, 0.68), { ...flat(3), dz: 0.12, c0: [0.1, 0.68] });
    for (let k = 0; k < 3; k++) band(M, [[-0.22, 0.12 - k * 0.24], [0.02, 0.02 - k * 0.24], [0.26, 0.12 - k * 0.24]], 0.06, { ...flat(4), dz: 0.12 });
  },
  fan(M) {       // a folding fan, seven ribs
    const O = [[0, -0.86]]; for (let i = 0; i <= 7; i++) { const a = 0.98 - i / 7 * 1.96; O.push([Math.sin(a) * 1.62, -0.86 + Math.cos(a) * 1.72]); }
    plate(M, O, { c0: [0, -0.2], tone: (i) => (i & 1 ? 0.84 : 1) });
    band(M, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = 0.94 - i / 7 * 1.88; return [Math.sin(a) * 1.18, -0.86 + Math.cos(a) * 1.24]; }), 0.2, { ...flat(1), dz: 0.03 });
    plate(M, round(6, 0.13, 0, -0.74), { ...flat(1), dz: 0.05, c0: [0, -0.74] });
  },
  // ---- heavy bullets (a second dark line outside the white)
  lantern(M) {
    const O = [[-0.46, -0.86], [0.46, -0.86], [0.9, -0.44], [0.98, 0], [0.9, 0.44], [0.46, 0.86], [-0.46, 0.86], [-0.9, 0.44], [-0.98, 0], [-0.9, -0.44]];
    rims(M, O, () => 0, { heavy: true });
    const gx = [-1, -0.62, -0.2, 0.2, 0.62, 1], ys = [-0.86, -0.44, 0, 0.44, 0.86], w = [0.46, 0.9, 0.98, 0.9, 0.46];   // five pleated gores
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const p = (gi, yj) => [gx[gi] * w[yj], ys[yj], (gi & 1 ? 0.16 : 0.02) * w[yj]]; const t = i & 1 ? 0.84 : 1.02; tri(M, p(i, j), p(i + 1, j), p(i + 1, j + 1), 0, t); tri(M, p(i, j), p(i + 1, j + 1), p(i, j + 1), 0, t); }
    plate(M, rect(1.06, 0.2, 0, 0.88), { ...flat(1), dz: 0.2, c0: [0, 0.88] }); plate(M, rect(1.06, 0.2, 0, -0.88), { ...flat(1), dz: 0.2, c0: [0, -0.88] });
    band(M, [[0, -0.98], [0, -1.24], [0, -1.5]], (t) => 0.16 + 0.22 * t, { role: 1, dz: -0.01 });
    const P = []; for (let i = 0; i <= 8; i++) { const a = 0.45 - i / 8 * 2.9; P.push([Math.cos(a) * 0.4 - 0.05, Math.sin(a) * 0.4 + 0.05]); } band(M, P, (t) => 0.03 + 0.3 * Math.sin(t * Math.PI), { ...flat(1), dz: 0.2 });   // a young moon
  },
  stone(M) { plate(M, [[0.2, -0.98], [0.78, -0.62], [1.0, 0.12], [0.6, 0.86], [-0.14, 1.0], [-0.84, 0.6], [-0.98, -0.2], [-0.5, -0.86]], { heavy: true, ridge: 0.45, c0: [-0.16, 0.2], role: (i) => (i === 4 || i === 5 ? 1 : 0), tone: (i) => [0.78, 0.72, 0.84, 1, 1.02, 0.92, 1.05, 0.88][i] }); },
  ice(M) { plate(M, [[0, -1.22], [0.66, -0.52], [0.7, 0.5], [0, 1.28], [-0.7, 0.5], [-0.66, -0.52]], { heavy: true, ridge: 0.4, c0: [-0.14, 0.16], role: (i) => (i === 3 || i === 4 ? 1 : 0), tone: (i) => [0.76, 0.86, 0.96, 1, 0.94, 0.84][i] }); },
  bead(M) {
    plate(M, SH.scallop(8, 0.16, 3).map(([x, y]) => [x * 2.02, y * 2.02]), { heavy: true, cup: 0.12, tone: (i) => ((i / 3 | 0) & 1 ? 0.84 : 1) });
    plate(M, SH.pinked(8, 0.26).map(([x, y]) => [x * 1.24, y * 1.24]), { ...flat(1), dz: 0.09 }); plate(M, round(7, 0.24), { ...flat(3), dz: 0.13 });
  },
  arrow(M) {
    plate(M, [[0, 1.55], [-0.56, 0.62], [0, 0.82], [0.56, 0.62]], { heavy: true, fold: 0.3, c0: [0, 0.95], role: 1 });
    band(M, [[0, 0.8], [0, 0.1], [0, -0.7], [0, -1.3]], 0.26, { heavy: true, role: 0 });
    plate(M, [[0, -0.72], [-0.46, -1.02], [-0.46, -1.5], [0, -1.2], [0.46, -1.5], [0.46, -1.02]], { heavy: true, fold: 0.2, c0: [0, -1.0], dz: 0.02, role: 1 });
  },
  ember(M) {     // a drop of fire: three papers one inside the other
    plate(M, [[0, -1.0], [0.52, -0.84], [0.86, -0.36], [0.8, 0.14], [0.44, 0.52], [0.5, 1.0], [0.08, 0.86], [-0.2, 1.38], [-0.36, 0.66], [-0.74, 0.26], [-0.86, -0.32], [-0.54, -0.84]], { heavy: true, c0: [0, -0.2], fold: 0.14, tone: (i) => (i & 1 ? 0.86 : 1) });
    plate(M, [[0, -0.84], [0.5, -0.5], [0.44, 0], [0.08, 0.42], [-0.16, 0.82], [-0.32, 0.18], [-0.52, -0.42]], { ...flat(1), dz: 0.12, c0: [0, -0.3], tone: (i, x) => (x < 0 ? 1 : 0.9) });
    plate(M, [[0, -0.74], [0.26, -0.5], [0.16, -0.12], [-0.06, 0.1], [-0.26, -0.4]], { ...flat(4), dz: 0.17, c0: [0, -0.42] });
  },
  sun(M) {       // a disc on a wheel of ray strips
    plate(M, SH.star(12, 0.7).map(([x, y]) => [x * 2.3, y * 2.3]), { heavy: true, role: 1, tone: (i) => (i & 1 ? 0.84 : 1) });
    plate(M, round(18, 0.72), { role: 0, dz: 0.08, tone: (i) => (i % 6 < 3 ? 1 : 0.9), ridge: 0.06 });
    plate(M, SH.star(8, 0.42).map(([x, y]) => [x * 0.74, y * 0.74]), { ...flat(1), dz: 0.18 });
  },
  hail(M) { plate(M, round(6, 1.02), { heavy: true, ridge: 0.3, tone: (i) => [1, 0.8, 0.9, 0.78, 0.96, 0.86][i] }); plate(M, SH.star(6, 0.36).map(([x, y]) => [x * 1.24, y * 1.24]), { ...flat(1), dz: 0.24, tone: (i) => (i & 1 ? 0.92 : 1) }); },
  cone(M) {      // a pine cone: four rows of scales
    const w = [0.5, 0.86, 0.98, 0.84, 0.5], ys = [-0.92, -0.46, 0.0, 0.46, 0.86], H = [[0, -1.12]]; for (let j = 0; j < 5; j++) H.push([w[j], ys[j]], [w[j] * 0.86, ys[j] + 0.16]); H.push([0, 1.22]);
    plate(M, mir(H), { heavy: true, fold: 0.12 });
    for (let j = 0; j < 4; j++) { const P = []; for (let i = 0; i <= 6; i++) P.push([(i / 3 - 1) * w[j + 1] * 0.86, ys[j] + 0.16 + (i & 1 ? 0.2 : 0)]); band(M, P, 0.13, { ...flat(1), dz: 0.16 }); }
  },
  ink(M) {       // a blot thrown on the sheet: blunt round fingers, two drops flung on from the longest
    const fg = [[0.32, 0.42], [1.26, 0.16], [2.06, 0.46], [2.98, 0.2], [3.86, 0.36], [4.74, 0.14], [5.5, 0.3]], O = [];   // angle, length
    for (const [a, l] of fg) for (const [d, k] of [[-0.36, 0.1], [-0.17, 0.66], [-0.08, 0.96], [0.09, 1], [0.19, 0.62], [0.36, 0.06]]) O.push([Math.cos(a + d) * (0.62 + l * k), Math.sin(a + d) * (0.62 + l * k)]);
    plate(M, O, { ink: false, tone: (i) => (i % 12 < 6 ? 0.9 : 1.1) });
    band(M, [[-0.42, 0.02], [-0.4, 0.2], [-0.27, 0.36], [-0.08, 0.43]], (t) => 0.04 + 0.1 * Math.sin(t * Math.PI), { ...flat(1), dz: 0.05 });
    plate(M, round(7, 0.12, 1.24, 0.42), { ink: false, c0: [1.24, 0.42], tone: 1 }); plate(M, round(7, 0.1, -0.62, 1.12), { ink: false, c0: [-0.62, 1.12], tone: 1 });
  },
  shuttle(M) {
    plate(M, [[0, -1.5], [0.4, -0.7], [0.52, 0], [0.4, 0.7], [0, 1.5], [-0.4, 0.7], [-0.52, 0], [-0.4, -0.7]], { heavy: true, fold: 0.3 });
    plate(M, [[-0.22, -0.56], [0.22, -0.56], [0.22, 0.56], [-0.22, 0.56]], { ...flat(4), dz: 0.12 }); plate(M, [[-0.13, -0.44], [0.13, -0.44], [0.13, 0.44], [-0.13, 0.44]], { ...flat(1), dz: 0.15, tone: (i) => (i & 1 ? 0.84 : 1) });
  },
  moondisc(M) { plate(M, round(20, 1.0), { heavy: true, tone: (i) => (i % 5 < 3 ? 1 : 0.94) }); const P = []; for (let i = 0; i <= 8; i++) { const a = 0.4 - i / 8 * 2.6; P.push([Math.cos(a) * 0.7, Math.sin(a) * 0.7]); } band(M, P, (t) => 0.04 + 0.36 * Math.sin(t * Math.PI), { ...flat(1), dz: 0.05 }); },
  // ---- hers
  needle(M) { plate(M, [[0, -0.9], [0.24, -0.3], [0.1, 1.5], [-0.1, 1.5], [-0.24, -0.3]].map(([x, y]) => [x, y]), { fold: 0.4, ink: false, role: (i, x) => (x < 0 ? 0 : 1) }); },
  note(M) { plate(M, round(10, 0.62, -0.2, -0.5).map(([x, y]) => [x + (y + 0.5) * 0.25, y]), { c0: [-0.2, -0.5] }); band(M, [[0.4, -0.4], [0.4, 0.3], [0.4, 1.1]], 0.15, { role: 0 }); plate(M, [[0.36, 1.18], [0.44, 0.66], [0.98, 0.2], [0.94, 0.74]], { role: 1, c0: [0.62, 0.72] }); },
  knot(M) {      // [arts] a letter folded into a knot (方胜): two square bands pushed through each other
    plate(M, [[0, -0.98], [0.34, -0.66], [0.66, -0.98], [1.34, 0], [0.66, 0.98], [0.34, 0.66], [0, 0.98]].concat([[-0.34, 0.66], [-0.66, 0.98], [-1.34, 0], [-0.66, -0.98], [-0.34, -0.66]]), { ink: false, rim: false, role: 4, dz: -0.05 });
    for (const [cx, role, dz] of [[-0.44, 0, 0], [0.44, 1, 0.02]]) for (let k = 0; k < 4; k++) { const a = k * TAU / 4, b = a + TAU / 4, c = Math.cos, n = Math.sin, z = dz + (k & 1 ? 0.03 : 0), O = [[cx + c(a) * 0.4, n(a) * 0.4, z], [cx + c(a) * 0.8, n(a) * 0.8, z], [cx + c(b) * 0.8, n(b) * 0.8, z], [cx + c(b) * 0.4, n(b) * 0.4, z]], t = k === 0 || k === 3 ? 1 : 0.86; tri(M, O[0], O[1], O[2], role, t); tri(M, O[0], O[2], O[3], role, t); }
    { const z = 0.09, O = [[-0.04, 0, z], [0.36, 0, z], [-0.44, 0.8, z], [-0.44, 0.4, z]]; tri(M, O[0], O[1], O[2], 0, 1); tri(M, O[0], O[2], O[3], 0, 1); }
  },
  // ---- loose paper
  disc(M) { plate(M, round(8, 1), { ink: false, rim: false, role: 8, tone: (i) => (i & 2 ? 0.92 : 1), cup: 0.1 }); },
  dot(M) { plate(M, round(9, 1), { ink: false, tone: 1 }); },
  slip(M) { for (let i = 0; i < 3; i++) { const z = (t) => 0.42 * t * t - 0.2, y0 = -1 + i * 2 / 3, y1 = y0 + 2 / 3; tri(M, [-0.42, y0, z(y0)], [0.42, y0, z(y0)], [0.42, y1, z(y1)], 8, [1, 0.9, 0.98][i]); tri(M, [-0.42, y0, z(y0)], [0.42, y1, z(y1)], [-0.42, y1, z(y1)], 8, [1, 0.9, 0.98][i]); } },
  chip(M) { tri(M, [-0.9, -0.6, 0], [0.9, -0.5, 0], [0, 1, 0], 8, 1); },
  bitpetal(M) { plate(M, mir([[0, -1], [0.6, -0.2], [0.58, 0.4], [0.24, 0.78], [0, 0.6]]), { fold: 0.35, rim: false, role: 8 }); },
  curl(M) { for (let i = 0; i < 6; i++) { const p = (t) => { const a = t * 3.4; return [0, Math.sin(a) * 0.62 + t * 1.1 - 0.55, (1 - Math.cos(a)) * 0.42 - 0.3]; }, a = p(i / 6), b = p((i + 1) / 6), h = 0.2; tri(M, [-h, a[1], a[2]], [h, a[1], a[2]], [h, b[1], b[2]], 8, i & 1 ? 0.88 : 1, { solid: true }); tri(M, [-h, a[1], a[2]], [h, b[1], b[2]], [-h, b[1], b[2]], 8, i & 1 ? 0.88 : 1, { solid: true }); } },
  spray(M) { plate(M, [[0, -1], [0.42, -0.1], [0.3, 0.5], [0, 1.2], [-0.3, 0.5], [-0.42, -0.1]], { fold: 0.3, rim: false, role: 8 }); },
  blade(M) { plate(M, [[0, -1], [0.18, -0.3], [0.12, 0.5], [0.02, 1.2], [-0.1, 0.5], [-0.18, -0.3]], { fold: 0.5, rim: false, role: 8 }); },
  // ---- things
  wpetal(M) {    // a petal of a wreath: foot on the hoop (y = 0), tip outward; two papers
    const O = mir([[0, -0.08], [0.22, 0.12], [0.36, 0.46], [0.27, 0.82], [0, 1.08]]);
    plate(M, O, { c0: [0, 0.42], fold: 0.42, ink: false, role: 8 });
    plate(M, mir([[0, 0.0], [0.09, 0.16], [0, 0.56]]), { ...flat(1), fold: 0.42, dz: 0.02, c0: [0, 0.2], tone: (i, x) => (x < 0 ? 1 : 0.86) });
  },
  wflag(M) { plate(M, [[-0.24, 0], [0.24, 0], [0.24, 0.98], [0, 0.72], [-0.24, 0.98]], { c0: [0, 0.36], fold: 0.3, ink: false, role: 8 }); },
  hoop(M) { const n = 56; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; arcSeg(M, A, B, 8, 8.72, 4); arcSeg(M, A, B, 8.72, 9.28, (i & 1) ? 0 : 6); arcSeg(M, A, B, 9.28, 10, 4); } },
  hoopdash(M) { const n = 48; for (let i = 0; i < n; i++) { if (i % 3 === 2) continue; const a = i / n * TAU, b = (i + 1) / n * TAU, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; arcSeg(M, A, B, 8, 8.7, 4); arcSeg(M, A, B, 8.7, 9.3, 0); arcSeg(M, A, B, 9.3, 10, 4); } },
  popstar(M) {   // a ring cut like a star
    const n = 12; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, b = (i + 1) / (n * 2) * TAU, r = (j) => (j & 1 ? 0.86 : 1.16), p = (t, q) => [Math.cos(t) * q, Math.sin(t) * q, 0];
      for (const [r0, r1, role] of [[0, 0.3, 4], [0.3, 0.72, 0], [0.72, 1, 4]]) { const at = (t, j, k) => { const o = r(j); return p(t, 0.78 + (o - 0.78) * k); }; tri(M, at(a, i, r0), at(a, i, r1), at(b, i + 1, r1), role, i & 1 ? 0.88 : 1); tri(M, at(a, i, r0), at(b, i + 1, r1), at(b, i + 1, r0), role, i & 1 ? 0.88 : 1); } }
  },
  crescent(M) {  // a strike: the edge of a sheet that sweeps — four sheets, each a step narrower, one fold in the middle
    const lay = (r0, r1, a0, role, dz) => { const n = 18; for (let i = 0; i < n; i++) { const w = (t) => Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.75), p = (j, k) => { const t = j / n, a = a0 * (2 * t - 1), r = r1 - (r1 - r0) * w(t) * k; return [Math.sin(a) * r, Math.cos(a) * r, dz]; }, tone = i < n / 2 ? 1 : 0.9; tri(M, p(i, 0), p(i, 1), p(i + 1, 1), role, tone); tri(M, p(i, 0), p(i + 1, 1), p(i + 1, 0), role, tone); } };
    lay(0.58, 1.0, 1.4, 4, 0); lay(0.64, 0.955, 1.26, 1, 0.03); lay(0.73, 0.94, 1.1, 0, 0.06); lay(0.84, 0.925, 0.86, 6, 0.09);
  },
  rosette(M) {   // a prize rosette: two pleated rounds, a heart, two tails
    for (const s of [-1, 1]) plate(M, [[s * 0.1, -0.3], [s * 0.62, -0.36], [s * 0.86, -1.6], [s * 0.56, -1.4], [s * 0.3, -1.66]].reduce((a, p) => (s > 0 ? a.unshift(p) : a.push(p), a), []), { ink: false, role: 1, dz: -0.08, c0: [s * 0.48, -0.86] });
    const ring = (r0, r1, n, role, dz) => { for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, b = (i + 1) / (n * 2) * TAU, zz = (j) => dz + (j & 1 ? 0.09 : 0), p = (t, r, j) => [Math.cos(t) * r, Math.sin(t) * r, zz(j)]; tri(M, p(a, r0, i), p(a, r1, i), p(b, r1, i + 1), role, i & 1 ? 0.84 : 1.02); tri(M, p(a, r0, i), p(b, r1, i + 1), p(b, r0, i + 1), role, i & 1 ? 0.84 : 1.02); } };
    ring(0.2, 1.06, 18, 4, 0); ring(0.2, 0.98, 18, 0, 0.04); ring(0.2, 0.68, 14, 4, 0.12); ring(0.1, 0.62, 14, 1, 0.16); plate(M, round(12, 0.32), { ...flat(4), dz: 0.3 }); plate(M, SH.star(5, 0.45).map(([x, y]) => [x * 0.5, y * 0.5]), { ...flat(1), dz: 0.34 });
  },
  pinwheel(M) { for (let k = 0; k < 4; k++) { const a = k * TAU / 4, r = (x, y, z) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]; tri(M, r(0, 0, 0.12), r(1, 0, 0), r(1, 0.62, 0.05), k & 1 ? 1 : 0, 1); tri(M, r(0, 0, 0.12), r(1, 0.62, 0.05), r(0.3, 0.42, 0.3), k & 1 ? 1 : 0, 0.8); } plate(M, round(8, 0.16), { ...flat(4), dz: 0.32 }); },
  crane(M) {     // the folded crane: body, neck, tail, two wings on the hinge
    const o0 = { solid: true, hw: 0 }, w = { solid: true, hw: 1 };
    const A = [0, -0.36, -0.1], B = [0, 0.36, -0.1], T = [0, 0.02, 0.3], Lw = [-0.24, 0, -0.02], Rw = [0.24, 0, -0.02];
    for (const s of [-1, 1]) { const W = s < 0 ? Lw : Rw; tri(M, A, W, T, 0, s < 0 ? 1 : 0.86, o0); tri(M, W, B, T, 0, s < 0 ? 0.94 : 0.8, o0); tri(M, [s * 0.1, 0.32, 0.02], [s * 0.1, -0.3, 0.02], [s * 1.3, -0.12, 0.05], 0, s < 0 ? 1 : 0.88, w); tri(M, [s * 0.1, 0.32, 0.02], [s * 1.3, -0.12, 0.05], [s * 0.66, 0.34, 0.12], 6, s < 0 ? 1 : 0.9, w); }
    for (const s of [-1, 1]) { tri(M, [0, 0.3, -0.1], [s * 0.1, 0.4, 0], [0, 1.02, 0.52], 0, s < 0 ? 1 : 0.84, o0); tri(M, [0, 1.02, 0.52], [s * 0.06, 0.96, 0.46], [0, 1.26, 0.34], 1, 1, o0); tri(M, [0, -0.3, -0.1], [s * 0.1, -0.4, 0], [0, -1.12, 0.42], 0, s < 0 ? 0.94 : 0.82, o0); }
  },
  magpie(M) {    // a folded magpie: dark back, white belly and shoulder, a long tail
    const o0 = { solid: true, hw: 0 }, w = { solid: true, hw: 1 };
    for (const s of [-1, 1]) {
      const t = s < 0 ? 1 : 0.84;
      tri(M, [0, 0.62, 0.02], [s * 0.22, 0.14, 0], [0, 0.06, 0.2], 0, t, o0); tri(M, [s * 0.22, 0.14, 0], [0, -0.42, 0.02], [0, 0.06, 0.2], 0, t * 0.92, o0); tri(M, [0, 0.62, 0.0], [s * 0.22, 0.14, -0.02], [0, 0.2, -0.05], 0, 1, o0); tri(M, [0, 0.2, -0.05], [s * 0.22, 0.14, -0.02], [0, -0.42, 0.0], 4, 0.98, o0);
      tri(M, [0, 0.5, 0.12], [s * 0.12, 0.62, 0.06], [0, 0.96, 0.05], 0, t, o0); tri(M, [s * 0.05, 0.82, 0.06], [0, 0.96, 0.05], [0, 1.16, 0.02], 3, 1, o0);
      tri(M, [0, -0.36, 0.03], [s * 0.1, -0.5, 0.03], [s * 0.15, -1.42, 0.08], 1, t, o0); tri(M, [0, -0.36, 0.03], [s * 0.15, -1.42, 0.08], [0, -1.6, 0.05], 1, t * 0.9, o0);
      tri(M, [s * 0.08, 0.38, 0.08], [s * 0.1, -0.2, 0.08], [s * 0.66, -0.06, 0.08], 0, t, w); tri(M, [s * 0.08, 0.38, 0.08], [s * 0.66, -0.06, 0.08], [s * 0.68, 0.46, 0.1], 0, t * 0.93, w); tri(M, [s * 0.68, 0.46, 0.1], [s * 0.66, -0.06, 0.08], [s * 1.36, 0.02, 0.05], 1, t, w); tri(M, [s * 0.2, 0.36, 0.1], [s * 0.22, 0.06, 0.1], [s * 0.5, 0.26, 0.11], 4, 1, w);
    }
  },
  card(M) {      // a step of white card, a printed line round it
    const O = []; for (let k = 0; k < 4; k++) { const sx = [1, -1, -1, 1][k], sy = [1, 1, -1, -1][k]; for (let j = 0; j < 3; j++) { const a = k * TAU / 4 + j / 2 * TAU / 4; O.push([sx * 0.86 + Math.cos(a) * 0.14, sy * 0.86 + Math.sin(a) * 0.14]); } }
    plate(M, O, { rim: false, role: 8, tone: (i, x, y) => (x + y > 0 ? 1 : 0.955) }); plate(M, sc(O, 0.86), { ...flat(1), dz: 0.012 }); plate(M, sc(O, 0.8), { rim: false, role: 0, dz: 0.022, tone: (i, x, y) => (x + y > 0 ? 1 : 0.955) });
    const n = O.length; for (let i = 0; i < n; i++) { const p = O[i], q = O[(i + 1) % n]; tri(M, [p[0], p[1], -0.09], [q[0], q[1], -0.09], [q[0], q[1], 0], 1, 0.94, { solid: true }); tri(M, [p[0], p[1], -0.09], [q[0], q[1], 0], [p[0], p[1], 0], 1, 0.94, { solid: true }); }
    plate(M, SH.scallop(6, 0.3, 3).map(([x, y]) => [x * 0.5, y * 0.5]), { ...flat(1), dz: 0.034 }); plate(M, round(10, 0.13), { ...flat(4), dz: 0.044 });
  },
  scissors(M) {  // a pair of scissors, points forward (+y): it runs down a line that is about to be cut
    for (const s of [-1, 1]) {
      const o = [[s * 0.1, 0.12], [s * 0.5, 1.28], [s * 0.16, 0.98], [s * -0.12, 0.2]]; plate(M, s > 0 ? o : o.slice().reverse(), { role: 1, dz: s * 0.02, c0: [s * 0.2, 0.62], tone: s > 0 ? 1 : 0.86 });
      const P = []; for (let i = 0; i <= 9; i++) { const a = i / 9 * TAU + 1.2; P.push([s * -0.42 + Math.cos(a) * 0.3, -0.62 + Math.sin(a) * 0.34]); } band(M, P, 0.17, { role: 0, dz: s * 0.02 });
      const q = [[s * 0.12, 0.2], [s * -0.1, 0.24], [s * -0.4, -0.3], [s * -0.2, -0.36]]; plate(M, s > 0 ? q : q.slice().reverse(), { role: 0, dz: s * 0.02, c0: [s * -0.14, -0.06], rim: false });
    }
    plate(M, round(6, 0.09, 0, 0.16), { ...flat(4), dz: 0.06, c0: [0, 0.16] });
  },
  dash(M) { for (let i = 0; i < 4; i++) { const w = (t) => 0.12 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) + 0.008, p = (t) => [0, -t, 0.05 * Math.sin(t * 6)], a = i / 4, b = (i + 1) / 4, A = p(a), B = p(b), wa = w(a), wb2 = w(b), t = i & 1 ? 0.9 : 1; tri(M, [0, A[1], A[2] + 0.03], [wa, A[1], A[2]], [wb2, B[1], B[2]], 0, t); tri(M, [0, A[1], A[2] + 0.03], [wb2, B[1], B[2]], [0, B[1], B[2] + 0.03], 0, t); tri(M, [0, A[1], A[2] + 0.03], [0, B[1], B[2] + 0.03], [-wb2, B[1], B[2]], 1, t); tri(M, [0, A[1], A[2] + 0.03], [-wb2, B[1], B[2]], [-wa, A[1], A[2]], 1, t); } },   // a speed strip: head at 0, tail at −y
  wisp(M) {      // a strip of wind: a long run with a slow bend, its end rolled into a curl (head at 0, body along −y; length 1)
    const P = []; for (let i = 0; i <= 7; i++) { const t = i / 7; P.push([0.02 * Math.sin(t * 5), -t * 0.8]); } const r0 = 0.085, cx = P[7][0] + r0, cy = -0.8; for (let i = 1; i <= 11; i++) { const a = Math.PI + i / 11 * 5.4, r = r0 * (1 - 0.62 * i / 11); P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    band(M, P, (t) => 0.052 * Math.min(1, 0.12 + t * 3.2) * (1 - 0.4 * t), { ...flat(1) }); band(M, P, (t) => 0.030 * Math.min(1, 0.06 + t * 3) * (1 - 0.4 * t), { ...flat(0), dz: 0.006 });
  },
  figure(M) {    // her silhouette from behind, one paper, five pieces laid over each other: legs, cape, head, brim, crown
    for (const x of [-0.17, 0.17]) plate(M, rect(0.2, 0.62, x, -0.88), { ink: false, dz: -0.03, c0: [x, -0.88], tone: 0.86 });
    plate(M, mir([[0, -0.5], [0.3, -0.62], [0.7, -0.5], [0.46, 0.14], [0.3, 0.46], [0, 0.54]]), { ink: false, c0: [0, 0], tone: (i, x) => (x < 0 ? 1 : 0.88) });
    plate(M, round(10, 0.21, 0, 0.62), { ink: false, dz: 0.03, c0: [0, 0.62], tone: 0.86 });
    plate(M, mir([[0, 0.7], [0.4, 0.72], [0.68, 0.84], [0.36, 0.94], [0, 0.96]]), { ink: false, dz: 0.06, c0: [0, 0.84], tone: (i, x) => (x < 0 ? 1 : 0.92) });
    plate(M, mir([[0, 0.9], [0.27, 0.92], [0.25, 1.14], [0.12, 1.24], [0, 1.24]]), { ink: false, dz: 0.09, c0: [0, 1.06], tone: (i, x) => (x < 0 ? 1 : 0.92) });
  },
  rim(M) {       // the torn edge of the picture (a hit): x = 0 the edge, teeth inward (−x); y −1 … 1
    const n = 26, j = (i, s) => { const v = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); }, e = (i, s, k) => -(0.05 + 0.1 * j(i, s) + 0.07 * Math.sin(i * 0.55 + s)) * k;
    for (let i = 0; i < n; i++) { const y0 = -1.05 + i / n * 2.1, y1 = -1.05 + (i + 1) / n * 2.1; for (const [k, role, dz, s] of [[1.35, 1, 0, 3], [1, 4, 0.004, 1]]) { const a = [0.3, y0, dz], b = [e(i, s, k), y0, dz], c = [e(i + 1, s, k), y1, dz], d = [0.3, y1, dz]; tri(M, a, b, c, role, i & 1 ? 0.96 : 1); tri(M, a, c, d, role, i & 1 ? 0.96 : 1); } }
  },
  // ---- stickers
  stmiao(M) { plate(M, SH.star(14, 0.72).map(([x, y]) => [x * 2, y * 2]), { tone: (i) => (i & 1 ? 0.88 : 1) }); plate(M, round(16, 0.56), { ...flat(1), dz: 0.03 }); plate(M, SH.star(5, 0.42).map(([x, y]) => [x * 0.86, y * 0.86]), { ...flat(4), dz: 0.05 }); },
  stzhun(M) { plate(M, round(20, 0.92), { tone: (i) => (i % 5 < 3 ? 1 : 0.92) }); for (let k = 0; k < 2; k++) { const P = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * TAU; P.push([Math.cos(a) * (0.62 - k * 0.3), Math.sin(a) * (0.62 - k * 0.3)]); } band(M, P, k ? 0.2 : 0.09, { ...flat(k ? 1 : 4), dz: 0.03 }); } },
  stsan(M) { plate(M, [[-0.9, -0.7], [0.2, -0.86], [0.12, -0.5], [0.42, -0.34], [0.3, 0], [0.66, 0.16], [0.6, 0.6], [-0.2, 0.84], [-0.86, 0.62]], { tone: (i) => (i & 1 ? 0.9 : 1), c0: [-0.3, 0] }); band(M, [[-0.6, 0.24], [-0.1, 0.12], [0.2, 0.3]], 0.1, { ...flat(1), dz: 0.03 }); band(M, [[-0.6, -0.12], [-0.1, -0.24]], 0.1, { ...flat(1), dz: 0.03 }); },
};
function arcSeg(M, A, B, l0, l1, role) {   // a piece of a cut ring: its width is given per instance (layers 8 … 10 = inner … outer edge)
  const base = M.pos.length / 3, v = (p, l) => { M.pos.push(p[0], p[1], 0); M.nrm.push(0, 0, 1); M.col.push(role, 1, 0, l); M.uv.push(p[0], p[1]); };
  v(A, l0); v(A, l1); v(B, l1); v(A, l0); v(B, l1); v(B, l0); for (let i = 0; i < 6; i++) M.idx.push(base + i);
}
const NAMES = Object.keys(DEF), ID = Object.create(null); NAMES.forEach((n, i) => { ID[n] = i; });

// ================================================================== programs
const COMMON = `
#include <frame>
#include <fog>
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 unpk(float f) { vec3 c = floor(mod(vec3(f / 65536.0, f / 256.0, f), 256.0)) / 255.0; return c * c; }
/** A printed sheet in the air at P: colour c, l 0..1 how it faces the key, glow 0..1 its own light by night. Its shade is a deeper dye. */
vec3 sheetLit(vec3 c, float l, float glow, vec3 P) {
  float nt = wbNight(), m = max(max(c.r, c.g), max(c.b, 1e-3));
  vec3 deep = c * mix(vec3(1.0), c / m, 0.42);
  vec3 r = mix(deep * 0.66, c, l) * wbWhite() * mix(1.0, 0.74, nt);
  r *= mix(vec3(1.0), vec3(0.86, 0.95, 1.12), nt * (1.0 - glow) * 0.8);
  r += c * vec3(1.0, 0.86, 0.66) * glow * nt * wbGlowGain() * 0.55;
  return mix(r, wbFog(r, P), 0.85);
}
`;
const CUT_VS = COMMON + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;   // role, tone, hinge weight, rim layer
layout(location=3) in vec2 aUv;    // outward in the sheet
layout(location=4) in vec4 iA;     // xyz, size
layout(location=5) in vec4 iQ;     // orientation
layout(location=6) in vec4 iC;     // main, second (packed), hinge rad, glow
layout(location=7) in vec4 iD;     // heat of the border, squash x (or half width of a cut ring), tear code, -
flat out vec3 vC; flat out float vT; out vec2 vP; flat out vec3 vE;
void main() {
  vec3 toE = uCamPos.xyz - iA.xyz; float dist = max(length(toE), 0.3), s = max(iA.w, 1e-4);
  float px = dist / (uScreen.y * uProj[1][1] * 0.5) / s;                  // a pixel in shape units
  vec3 p = aPos, n = aNrm; float lay = aCol.w, sq = iD.y;
  if (lay > 7.5) { p.xy *= 1.0 + (lay - 9.0) * max(sq, px * 1.1); sq = 1.0; }
  else {
    float w1 = max(0.055, min(px, 0.14)), w2 = w1 + max(0.13, min(px * 1.6, 0.34)), w3 = w2 + max(0.075, min(px * 1.1, 0.2));
    p.xy += aUv * (lay < 0.5 ? 0.0 : lay < 1.5 ? w1 : lay < 2.5 ? w2 : w3);
    float h = iC.z * aCol.z, sg = p.x < 0.0 ? -1.0 : 1.0, ch = cos(h), sh = sin(h);
    p = vec3(p.x * ch - sg * p.z * sh, p.y, p.z * ch + abs(p.x) * sh); n = vec3(n.x * ch - sg * n.z * sh, n.y, n.z * ch + sg * n.x * sh);
  }
  vP = p.xy;
  p.x *= sq; n.x *= sq < 0.0 ? -1.0 : 1.0;
  vec3 P = iA.xyz + qrot(iQ, p * s), N = normalize(qrot(iQ, n));
  float fr = dot(N, uCamPos.xyz - P); bool front = fr >= 0.0; if (!front) N = -N;
  int role = int(aCol.x + 0.5);
  vec3 A = unpk(iC.x), B = unpk(iC.y), W = ${'${WHITE}'}, K = ${'${INK}'}, c;
  if (role == 0) c = front ? A : mix(A, W, 0.62);
  else if (role == 1) c = front ? B : mix(B, W, 0.62);
  else if (role == 2) c = mix(W, ${'${AIM}'}, clamp(iD.x, 0.0, 1.0)) * (1.0 + 0.6 * min(iD.x, 0.0));   // heat < 0: the border of a far bullet by night, dimmer
  else if (role == 3) c = K;
  else if (role == 4) c = W;
  else if (role == 5) c = A * 0.55;
  else if (role == 6) c = mix(A, W, 0.5);
  else if (role == 7) c = B * 0.55;
  else c = front ? A : B;
  c *= aCol.y;
  float l = smoothstep(-0.35, 0.6, dot(N, uKeyDir.xyz));
  if (role == 2 || role == 3) l = 0.55 + 0.45 * l;
  vC = sheetLit(c, l, iC.w * (role == 3 ? 0.0 : 1.0), P);
  vE = sheetLit(W, 0.9, iC.w, P);
  vT = iD.z;
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const CUT_FS = `
precision highp float;
flat in vec3 vC; flat in float vT; in vec2 vP; flat in vec3 vE;
out vec4 oColor;
float zig(float x) { return abs(fract(x) * 2.0 - 1.0) - 0.5; }
void main() {
  vec3 c = vC;
  if (vT != 0.0) {                                                        // torn: a half (|code| < 10) or piece k of n (code = 10 n + k + seed)
    float d;
    if (abs(vT) < 10.0) {
      float sd = sign(vT), a = fract(abs(vT)) * 6.2831853; vec2 e = vec2(cos(a), sin(a)); float q = dot(vP, vec2(-e.y, e.x));
      d = sd * (dot(vP, e) + zig(q * 1.7 + a) * 0.3 + zig(q * 4.3) * 0.12);
    } else {
      float n = floor(vT / 10.0), r = vT - n * 10.0, k = floor(r), sd = fract(r), a = fract(atan(vP.y, vP.x) / 6.2831853 + sd + zig(length(vP) * 2.1 + sd) * 0.05) * n - k;
      d = min(a, 1.0 - a) * 6.2831853 / n * length(vP);
    }
    if (d < 0.0) discard;
    if (d < 0.13) c = vE;
  }
  oColor = vec4(max(c, vec3(0.0)), 1.0);
}`;
const RIB_VS = COMMON + `
layout(location=0) in vec3 aPos;   // along 0..1, across −1..1, half (0 left, 1 right)
layout(location=4) in vec4 iA;     // a xyz, half width
layout(location=5) in vec4 iB;     // b xyz, half width
layout(location=6) in vec4 iC;     // side at a (0 = turned to the eye), u at a
layout(location=7) in vec4 iD;     // side at b, u at b
layout(location=8) in vec4 iE;     // main, second (packed), style + glow, p0
flat out vec3 vC; flat out vec3 vE; flat out vec4 vS; out vec3 vU; out vec3 vW;
void main() {
  float t = aPos.x; vec3 d = iB.xyz - iA.xyz; float L = length(d); d = L > 1e-5 ? d / L : vec3(0.0, 1.0, 0.0);
  vec3 P = mix(iA.xyz, iB.xyz, t), S = mix(iC.xyz, iD.xyz, t), toE = uCamPos.xyz - P; float dist = max(length(toE), 0.3);
  if (dot(S, S) < 1e-4) S = cross(toE, d);                            // its front to the eye
  S = dot(S, S) > 1e-8 ? normalize(S) : vec3(1.0, 0.0, 0.0);
  float style = floor(iE.z), glow = fract(iE.z), px = dist / (uScreen.y * uProj[1][1] * 0.5), w0 = mix(iA.w, iB.w, t), w = w0 > 0.0 ? max(w0, px * (style > 4.5 ? 0.5 : style > 0.5 && style < 2.5 ? 0.85 : 1.0)) : 0.0;   // style 5: a plain thread, half as thin as any other
  vec3 N = cross(d, S); N = dot(N, N) > 1e-8 ? normalize(N) : vec3(0.0, 1.0, 0.0);
  float fold = style < 0.5 || style > 2.5 ? 0.34 : 0.0;                   // a crease along the middle: two facets
  P += S * aPos.y * w + N * (1.0 - abs(aPos.y)) * w * fold;
  vec3 F = normalize(N + S * (aPos.z < 0.5 ? -1.0 : 1.0) * fold);
  bool front = dot(F, toE) >= 0.0; if (!front) F = -F;
  vec3 A = unpk(iE.x), B = unpk(iE.y), W = ${'${WHITE}'}, c = front ? A : B;
  c *= aPos.z < 0.5 ? 1.0 : (style > 0.5 && style < 2.5 ? 1.0 : 0.88);
  float l = smoothstep(-0.35, 0.6, dot(F, uKeyDir.xyz));
  vC = sheetLit(c, l, glow, P); vE = sheetLit(W, 0.35 + 0.65 * l, glow, P);
  vS = vec4(style, iE.w, w, px); vU = vec3(aPos.y, mix(iC.w, iD.w, t), w); vW = P;
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const RIB_FS = `
precision highp float;
flat in vec3 vC; flat in vec3 vE; flat in vec4 vS; in vec3 vU; in vec3 vW;
out vec4 oColor;
void main() {
  float v = abs(vU.x), u = vU.y, st = vS.x, w = max(vU.z, 1e-4), edge = clamp(max(0.02, vS.w * 1.1) / w, 0.1, 0.34);
  vec3 c = v > 1.0 - edge ? vE : vC;
  if (st > 0.5 && st < 1.5) {                                             // "cut here": 0.6 m printed, 0.4 m gap; what the blade has passed is an open slit
    if (u < vS.y) { if (v < 0.42) discard; c = vE; }
    else { if (fract(u) > 0.6) discard; c = v > 0.7 && w > vS.w * 3.2 ? vE : vC; }
  } else if (st > 1.5 && st < 2.5) {                                      // a way: long dashes with pointed ends
    float f = fract(u); if (abs(f - 0.36) + v * 0.05 > 0.36) discard; c = v > 0.6 ? vE : vC;
  } else if (st > 2.5 && st < 3.5) {                                      // crêpe: fine crimps across
    float k = smoothstep(0.02, 0.006, vS.w); c *= 1.0 - 0.13 * k * step(0.5, fract(u * 9.0));
  } else if (st > 3.5 && st < 4.5) {                                      // a printed band: dots punched along both edges, a note cut out of the middle every 1.7 m
    vec2 q = vec2((fract(u * 2.5) - 0.5) / 2.5, (v - 0.74) * w); if (length(q) < 0.055) discard; if (v > 0.52 && v < 0.57) c = vE;
    vec2 n = vec2((fract(u / 1.7) - 0.5) * 1.7, vU.x * w * (fract(u / 3.4) < 0.5 ? 1.0 : -1.0)); if (length((n - vec2(-0.06, -0.12)) * vec2(0.8, 1.15)) < 0.1 || (abs(n.x - 0.045) < 0.022 && n.y > -0.12 && n.y < 0.24) || (abs(n.x - 0.1) < 0.075 && abs(n.y - 0.2 + (n.x - 0.045) * 0.7) < 0.035)) discard;
  }
  oColor = vec4(max(c, vec3(0.0)), 1.0);
}`;

// ------------------------------------------------------------------ facets: one triangle of a folded sheet per instance
const FAC_VS = COMMON + `
layout(location=0) in vec3 aPos;   // the corner: 100, 010, 001
layout(location=4) in vec4 iA;     // a xyz, front paper
layout(location=5) in vec4 iB;     // b xyz, back paper
layout(location=6) in vec4 iC;     // c xyz, cut edges (1 ab, 2 bc, 4 ca) + 8 · print
layout(location=7) in vec4 iD;     // tone, glow, rim (m), ink of the print
layout(location=8) in vec4 iE;     // a, b on the sheet (m)
layout(location=9) in vec4 iF;     // c on the sheet, motifs per metre, paper of the rim
flat out vec3 vC; flat out vec3 vE; flat out vec3 vI; flat out vec3 vH; flat out vec4 vS; out vec3 vB; out vec2 vU;
void main() {
  vec3 a = iA.xyz, b = iB.xyz, c = iC.xyz, P = a * aPos.x + b * aPos.y + c * aPos.z, G = (a + b + c) / 3.0, n = cross(b - a, c - a); float ar = length(n); n = ar > 1e-9 ? n / ar : vec3(0.0, 1.0, 0.0);
  bool front = dot(n, uCamPos.xyz - G) >= 0.0; if (!front) n = -n;
  float l = smoothstep(-0.45, 0.7, dot(n, uKeyDir.xyz)), gl = iD.y, fl = floor(iC.w + 0.5);
  vC = sheetLit(unpk(front ? iA.w : iB.w) * iD.x, l, gl, G); vE = sheetLit(unpk(iF.w), 0.55 + 0.45 * l, gl, G); vI = sheetLit(unpk(iD.w) * iD.x, l, gl * 0.4, G);
  vH = ar / max(vec3(length(c - b), length(a - c), length(b - a)), vec3(1e-5));
  vS = vec4(mod(fl, 8.0), front || fl > 71.5 ? floor(fl / 8.0) : 0.0, iD.z, iF.z); vB = aPos; vU = iE.xy * aPos.x + iE.zw * aPos.y + iF.xy * aPos.z;
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const FAC_FS = `
#include <paper>
flat in vec3 vC; flat in vec3 vE; flat in vec3 vI; flat in vec3 vH; flat in vec4 vS; in vec3 vB; in vec2 vU;
out vec4 oColor;
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/** A leopard's rosettes, one a unit: a broken ring round a paler heart. */
float spots(vec2 p) { vec2 c = floor(p), f = fract(p) - 0.5 - 0.22 * (vec2(h2(c), h2(c + 7.1)) - 0.5); float r = length(f * vec2(1.0, 1.25)), a = atan(f.y, f.x) + h2(c + 3.7) * 6.28; return wbInk(abs(r - 0.23), 0.075, p) * step(0.32, abs(sin(a * 1.5))); }
/** A hand: signs of four strokes, one a unit, in columns. */
float hand(vec2 p) {
  vec2 c = floor(p), f = fract(p) - 0.5; float h = h2(c), k = 0.0; if (h > 0.93) return 0.0;
  for (int i = 0; i < 4; i++) { float a = fract(h * (7.3 + float(i) * 3.1)), b = fract(h * (13.7 + float(i) * 5.3)), an = (a > 0.45 ? 0.08 : 1.5) + (b - 0.5) * 0.8; vec2 q = f - vec2(a - 0.5, b - 0.5) * 0.52; q = vec2(cos(an) * q.x + sin(an) * q.y, cos(an) * q.y - sin(an) * q.x); if (abs(q.x) < 0.27) k = max(k, wbInk(abs(q.y), 0.055 + 0.03 * a, p)); }
  return k;
}
/** [arts] 8r a round window cut with scissors, radius 1, kind 9 leaves · 10 lozenges · 11 crescents: how far to the next hole (< 0 = in it). */
float window(vec2 p, int k) {
  float n = k == 9 ? 10.0 : k == 10 ? 12.0 : 8.0, r = length(p), a = atan(p.y, p.x) / 6.2831853 * n, s = abs(fract(a) - 0.5) / n * 6.2831853 * r, o = abs(fract(a + 0.5) - 0.5) / n * 6.2831853 * r, x = clamp((r - 0.6) / 0.27, 0.0, 1.0), y = clamp((r - 0.27) / 0.25, 0.0, 1.0);
  float d = k == 11 ? max(length(vec2(s, r - 0.73)) - 0.16, 0.115 - length(vec2(s, r - 0.8))) : max(s - (k == 9 ? 0.15 * sin(3.14159 * x) : 0.15 * (1.0 - abs(2.0 * x - 1.0))), max(0.6 - r, r - 0.87));
  float e = k == 11 ? length(vec2(o, r - 0.42)) - 0.085 : max(o - (k == 9 ? 0.082 * sin(3.14159 * y) : 0.075 * (1.0 - abs(2.0 * y - 1.0))), max(0.27 - r, r - 0.52));
  return min(min(d, e), length(vec2(o, r - 0.925)) - (k == 10 ? 0.02 : 0.028));
}
void main() {
  vec2 u = vU * vS.w; int pr = int(vS.y + 0.5); float hole = 1.0, m = 0.0; if (pr > 8) { hole = window(u, pr); if (hole < 0.0) discard; float r = length(u); m = max(wbInk(abs(r - 0.565), 0.012, u), wbInk(abs(r - 0.2), 0.03, u)); }
  else m = pr == 0 ? 0.0 : pr == 1 ? wbSeigaiha(u) : pr == 2 ? wbAsanoha(u) : pr == 3 ? wbShippo(u) : pr == 4 ? wbIchimatsu(u) : pr == 5 ? wbKikko(u) : pr == 6 ? spots(u) : pr == 7 ? hand(u) : wbInk(abs(fract(u.x) - 0.5), 0.06, u);
  vec3 w = wbSheet(vU * 0.9), c = mix(vC, vI, m) * (1.0 + (w.x - 0.5) * 0.12 + (w.z - 0.5) * 0.12);
  vec3 d = vB * vH, fw = max(fwidth(d), vec3(1e-5)), q = d / fw, wd = min(max(vS.z / fw, 1.25), vH / fw * 0.42), e = 1.0 - smoothstep(wd - 0.5, wd + 0.5, q); float ed = vS.x + 0.5;
  float k = 0.0; if (mod(ed, 2.0) > 1.0) k = max(k, e.z); if (mod(floor(ed / 2.0), 2.0) > 0.5) k = max(k, e.x); if (ed >= 4.0) k = max(k, e.y);
  if (pr > 8) { float f = max(length(fwidth(u)) * 0.7, 1e-4); k = max(k, 1.0 - smoothstep(0.013 - f, 0.013 + f, hole)); }
  oColor = vec4(max(mix(c, vE, k), vec3(0.0)), 1.0);
}`;

// ================================================================== instances
let facProg = null, facMesh = null, facInst = null; const FACMAX = 5600, FS = 24, fdata = new Float32Array(FACMAX * FS); let fn = 0;
let g = null, prog = null, ribProg = null, ribMesh = null, ribInst = null, built = false;
const S = NAMES.map((name) => ({ name, mesh: null, inst: null, data: null, n: 0, max: 0, tris: 0 }));
const RIBMAX = 4200; const rdata = new Float32Array(RIBMAX * 20); let rn = 0;
const Q = new Float32Array([0, 0, 0, 1]);
const F = { eye: new Float32Array(3), right: new Float32Array(3), up: new Float32Array(3), fwd: new Float32Array(3), t: 0, dt: 0, q: 2, low: false, px: 0.001, tan: 0.5, asp: 1.78, night: 0, frame: -1, pulse: 0, vel: new Float32Array(3) };
const stats = { draws: 0, tris: 0, cuts: 0, ribs: 0, facets: 0, bits: 0 };
function shapeOf(id) {
  const s = S[id];
  if (!s.mesh) {
    const M = newMesh(); DEF[s.name](M);
    s.max = s.name === 'magpie' ? 1600 : s.name === 'slip' || s.name === 'disc' || s.name === 'wpetal' ? 900 : s.name === 'bitpetal' || s.name === 'dash' || s.name === 'curl' || s.name === 'chip' ? 480 : 200;
    s.inst = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }, { loc: 7, size: 4 }], s.max);
    s.mesh = g.mesh({ pos: new Float32Array(M.pos), nrm: new Float32Array(M.nrm), col: new Float32Array(M.col), uv: new Float32Array(M.uv), idx: new Uint16Array(M.idx), bounds: { min: [-2, -2, -2], max: [2, 2, 2] } }, { instances: s.inst });
    s.data = new Float32Array(s.max * 16); s.tris = M.idx.length / 3;
  }
  return s;
}
// [duelview] 8s who is who in a duel: between the eye and the traveller (2.5 m round her at her depth) and between the eye and the keeper (2.2 m, times what she is
// drawn larger) nothing hangs: what is put there folds away. `CLEAR.own = true` round a call = this belongs there (a bullet, her strike, the point where she can be hurt).
const CLEAR = { n: 0, own: false, q: new Float64Array(12) }; // per person: direction from the eye, depth, inner and outer radius
function clearAt(x, y, z) {
  let k = 1; const a = x - F.eye[0], b = y - F.eye[1], c = z - F.eye[2], q = CLEAR.q;
  for (let i = 0; i < CLEAR.n; i++) { const o = i * 6, t = a * q[o] + b * q[o + 1] + c * q[o + 2], D = q[o + 3]; if (t > D - 0.5 || t < 0.2) continue; const off = Math.sqrt(Math.max(0, a * a + b * b + c * c - t * t)) * D / t; if (off < q[o + 5]) k = Math.min(k, smooth(q[o + 4], q[o + 5], off)); }
  return k < 0.06 ? 0 : k;
}
function clearZone(P, r0, r1) { const a = P.x - F.eye[0], b = P.y - F.eye[1], c = P.z - F.eye[2], d = Math.hypot(a, b, c), q = CLEAR.q; if (d < 1) return; const o = CLEAR.n++ * 6; q[o] = a / d; q[o + 1] = b / d; q[o + 2] = c / d; q[o + 3] = d; q[o + 4] = r0; q[o + 5] = r1; }
function clearSet(s) {
  CLEAR.n = 0; CLEAR.own = false; if (!s || s.phase !== 'fight' || !s.p) return; clearZone(s.p.pos, 0.9, 2.5); const b = s.boss && s.boss.pos;
  if (b) { const t = clamp01((Math.hypot(b.x - F.eye[0], b.y - F.eye[1], b.z - F.eye[2]) - 14) / 31), g = 1 + 1.2 * t * t * (3 - 2 * t); clearZone(b, 1.0 * g, 2.2 * g); }
}
/** One cut-out, oriented by FP.Q. id = FP.ID[name]; a, b packed colours; hinge rad; glow 0..1 by night; heat 0 white … 1 vermilion border; sq x scale (< 0 mirrors) or a cut ring's half width / size; tear code. */
function put(id, x, y, z, s, a, b, hinge = 0, glow = 0, heat = 0, sq = 1, tear = 0) {
  if (!g || !(s > 0)) return;
  if (CLEAR.n && !CLEAR.own && id !== ID.hoop && id !== ID.hoopdash) { s *= clearAt(x, y, z); if (!(s > 0)) return; } // [duelview] (a ring lies round them, not before them)
  const h = shapeOf(id); if (h.n >= h.max) return;
  const o = h.n++ * 16, d = h.data;
  d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = Q[0]; d[o + 5] = Q[1]; d[o + 6] = Q[2]; d[o + 7] = Q[3];
  d[o + 8] = a; d[o + 9] = b; d[o + 10] = hinge; d[o + 11] = glow; d[o + 12] = heat; d[o + 13] = sq; d[o + 14] = tear; d[o + 15] = 0;
}
/** One flat strip a → b. sa / sb: side vectors as three numbers each (0, 0, 0 = turned to the eye). style: 0 plain · 1 cut here · 2 way dashes · 3 crêpe · 4 punched band · 5 a thread (≥ 0.5 px half width); + glow (0..0.99). p0: how far (u) the blade has cut. */
function rib(ax, ay, az, wa, bx, by, bz, wb, sax, say, saz, ua, sbx, sby, sbz, ub, a, b, style, p0) {
  if (rn >= RIBMAX) return;
  if (CLEAR.n && !CLEAR.own) { const m = clearAt((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); wa *= Math.min(m, clearAt(ax, ay, az)); wb *= Math.min(m, clearAt(bx, by, bz)); if (!(wa > 0) && !(wb > 0)) return; } // [duelview]
  const o = rn++ * 20, d = rdata;
  d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = wa; d[o + 4] = bx; d[o + 5] = by; d[o + 6] = bz; d[o + 7] = wb;
  d[o + 8] = sax; d[o + 9] = say; d[o + 10] = saz; d[o + 11] = ua; d[o + 12] = sbx; d[o + 13] = sby; d[o + 14] = sbz; d[o + 15] = ub;
  d[o + 16] = a; d[o + 17] = b; d[o + 18] = style; d[o + 19] = p0 || 0;
}

// ================================================================== orientation (FP.Q)
function basis(xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  const tr = xx + yy + zz; let s;
  if (tr > 0) { s = Math.sqrt(tr + 1) * 2; Q[3] = s / 4; Q[0] = (yz - zy) / s; Q[1] = (zx - xz) / s; Q[2] = (xy - yx) / s; }
  else if (xx > yy && xx > zz) { s = Math.sqrt(1 + xx - yy - zz) * 2; Q[3] = (yz - zy) / s; Q[0] = s / 4; Q[1] = (yx + xy) / s; Q[2] = (zx + xz) / s; }
  else if (yy > zz) { s = Math.sqrt(1 + yy - xx - zz) * 2; Q[3] = (zx - xz) / s; Q[0] = (yx + xy) / s; Q[1] = s / 4; Q[2] = (zy + yz) / s; }
  else { s = Math.sqrt(1 + zz - xx - yy) * 2; Q[3] = (xy - yx) / s; Q[0] = (zx + xz) / s; Q[1] = (zy + yz) / s; Q[2] = s / 4; }
}
/** The sheet's face toward n (unit), its +y as near to `up` as can be. */
function face(nx, ny, nz, ux, uy, uz) {
  let xx = uy * nz - uz * ny, xy = uz * nx - ux * nz, xz = ux * ny - uy * nx, l = Math.hypot(xx, xy, xz);
  if (l < 1e-3) { xx = 0; xy = nz; xz = -ny; l = Math.hypot(xy, xz); if (l < 1e-3) { xx = 1; xy = 0; xz = 0; l = 1; } }
  xx /= l; xy /= l; xz /= l;
  basis(xx, xy, xz, ny * xz - nz * xy, nz * xx - nx * xz, nx * xy - ny * xx, nx, ny, nz);
}
/** Turned to the eye, rolled by `roll`. */
function faceEye(x, y, z, roll) {
  let nx = F.eye[0] - x, ny = F.eye[1] - y, nz = F.eye[2] - z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  face(nx, ny, nz, F.up[0], F.up[1], F.up[2]); if (roll) spinZ(roll);
}
/** The sheet's +y along (dx, dy, dz), its face as near to the eye as can be; what flies straight at the eye is laid over toward the picture so that it can be read. */
function alongEye(dx, dy, dz, x, y, z) {
  let nx = F.eye[0] - x, ny = F.eye[1] - y, nz = F.eye[2] - z; let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  const k = dx * nx + dy * ny + dz * nz; let yx = dx - nx * k * 0.8, yy = dy - ny * k * 0.8, yz = dz - nz * k * 0.8;
  l = Math.hypot(yx, yy, yz); if (l < 0.35) { const u = k > 0 ? -0.35 : 0.35; yx += F.up[0] * u; yy += F.up[1] * u; yz += F.up[2] * u; l = Math.hypot(yx, yy, yz) || 1; } yx /= l; yy /= l; yz /= l;
  const c = nx * yx + ny * yy + nz * yz; let zx = nx - yx * c, zy = ny - yy * c, zz = nz - yz * c; l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  basis(yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx, yx, yy, yz, zx, zy, zz);
}
/** +y along d (unit), face toward n where it is square to d. */
function along(dx, dy, dz, nx, ny, nz) {
  const c = nx * dx + ny * dy + nz * dz; let zx = nx - dx * c, zy = ny - dy * c, zz = nz - dz * c, l = Math.hypot(zx, zy, zz);
  if (l < 1e-3) { zx = dy; zy = -dx; zz = 0; l = Math.hypot(zx, zy); if (l < 1e-3) { zx = 1; zy = 0; l = 1; } } zx /= l; zy /= l; zz /= l;
  basis(dy * zz - dz * zy, dz * zx - dx * zz, dx * zy - dy * zx, dx, dy, dz, zx, zy, zz);
}
function spin(x, y, z, a) { const s = Math.sin(a / 2), w = Math.cos(a / 2), q0 = Q[0], q1 = Q[1], q2 = Q[2], q3 = Q[3]; x *= s; y *= s; z *= s; Q[0] = q3 * x + q0 * w + q1 * z - q2 * y; Q[1] = q3 * y - q0 * z + q1 * w + q2 * x; Q[2] = q3 * z + q0 * y - q1 * x + q2 * w; Q[3] = q3 * w - q0 * x - q1 * y - q2 * z; }
const spinX = (a) => spin(1, 0, 0, a), spinY = (a) => spin(0, 1, 0, a), spinZ = (a) => spin(0, 0, 1, a);
/** A free tumble: two turns of a loose sheet. */
function tumble(seed, a) { Q[0] = 0; Q[1] = Math.sin(seed * 3.1); Q[2] = 0; Q[3] = Math.cos(seed * 3.1); spin(0.6, 0.64, 0.48, a); spin(0.28, -0.6, 0.75, a * 0.37 + seed * 9); }

// ================================================================== the pen: a sheet folded crease by crease
// A frame (origin, three axes) hinges about any line of itself; what is drawn after push() + hinge() is the part of the sheet beyond that crease.
// FP.pen.at(x, y, z, size) takes the orientation of FP.Q (as put does: +z the face, +y up; mx mirrors x). Metres, right-handed: a corner order
// that runs counter-clockwise as seen shows the front paper.
const ML = 28, MT = new Float64Array(ML * 12), IS = new Uint8Array(ML + 1); let mo = 0, inv = false;
const PEN = { a: 0, b: 0, rim: 0, w: 0.03, glow: 0, print: 0, ink: 0, per: 1, k: 1, cut: false, off: false };
const TV = new Float64Array(9), TU = new Float64Array(6);
const pen = {
  P: PEN,
  /** front, back, the cut edge (a paper) and its width in metres. */
  paper(a, b, rim, w, glow) { PEN.a = a; PEN.b = b; PEN.rim = rim === undefined ? NAMED.white || col('white') : rim; PEN.w = w === undefined ? 0.03 : w; PEN.glow = glow || 0; PEN.print = 0; PEN.k = 1; return pen; },
  /** kind: 0 none · 1 waves · 2 hemp leaf · 3 seven treasures · 4 checks · 5 tortoise shell · 6 spots · 7 a hand · 8 stripes · 9 10 11 windows cut with scissors (radius 1 / per, holes on both sides); per = motifs a metre. */
  print(kind, ink, per) { PEN.print = F.low && kind < 9 ? 0 : kind; PEN.ink = ink || 0; PEN.per = per || 1; return pen; },
  at(x, y, z, s, mx) {
    PEN.cut = CLEAR.n > 0 && !CLEAR.own; if (PEN.cut) { const k = clearAt(x, y, z); if (k < 1) { s *= k; PEN.cut = false; } } PEN.off = !(s > 0); // [duelview]
    mo = 0; inv = !!mx; const q0 = Q[0], q1 = Q[1], q2 = Q[2], q3 = Q[3], sx = mx ? -s : s; MT[0] = x; MT[1] = y; MT[2] = z;
    MT[3] = (1 - 2 * (q1 * q1 + q2 * q2)) * sx; MT[4] = 2 * (q0 * q1 + q2 * q3) * sx; MT[5] = 2 * (q0 * q2 - q1 * q3) * sx;
    MT[6] = 2 * (q0 * q1 - q2 * q3) * s; MT[7] = (1 - 2 * (q0 * q0 + q2 * q2)) * s; MT[8] = 2 * (q1 * q2 + q0 * q3) * s;
    MT[9] = 2 * (q0 * q2 + q1 * q3) * s; MT[10] = 2 * (q1 * q2 - q0 * q3) * s; MT[11] = (1 - 2 * (q0 * q0 + q1 * q1)) * s; return pen;
  },
  push() { MT.copyWithin(mo + 12, mo, mo + 12); mo += 12; IS[mo / 12] = inv ? 1 : 0; return pen; },
  pop() { inv = IS[mo / 12] === 1; mo -= 12; return pen; }, // (a mirror ends with the fold it was made in)
  move(x, y, z) { for (let i = 0; i < 3; i++) MT[mo + i] += MT[mo + 3 + i] * x + MT[mo + 6 + i] * y + MT[mo + 9 + i] * z; return pen; },
  stretch(x, y, z) { for (let i = 0; i < 3; i++) { MT[mo + 3 + i] *= x; MT[mo + 6 + i] *= y; MT[mo + 9 + i] *= z; } return pen; },
  /** Fold everything drawn from here on about the line through (px, py, pz) along (dx, dy, dz) by an angle. */
  hinge(px, py, pz, dx, dy, dz, an) {
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const c = Math.cos(an), s = Math.sin(an), t = 1 - c;
    const r0 = c + dx * dx * t, r1 = dy * dx * t + dz * s, r2 = dz * dx * t - dy * s, r3 = dx * dy * t - dz * s, r4 = c + dy * dy * t, r5 = dz * dy * t + dx * s, r6 = dx * dz * t + dy * s, r7 = dy * dz * t - dx * s, r8 = c + dz * dz * t;
    const ox = px - (r0 * px + r3 * py + r6 * pz), oy = py - (r1 * px + r4 * py + r7 * pz), oz = pz - (r2 * px + r5 * py + r8 * pz);
    for (let i = 0; i < 3; i++) { const X = MT[mo + 3 + i], Y = MT[mo + 6 + i], Z = MT[mo + 9 + i]; MT[mo + i] += X * ox + Y * oy + Z * oz; MT[mo + 3 + i] = X * r0 + Y * r1 + Z * r2; MT[mo + 6 + i] = X * r3 + Y * r4 + Z * r5; MT[mo + 9 + i] = X * r6 + Y * r7 + Z * r8; }
    return pen;
  },
  /** The other side of a thing with two like sides: z → −z (pop ends it). */
  mirror() { for (let i = 9; i < 12; i++) MT[mo + i] = -MT[mo + i]; inv = !inv; return pen; },
  /** Where a point of the frame is in the world → out[0..2]. */
  world(x, y, z, out) { for (let i = 0; i < 3; i++) out[i] = MT[mo + i] + MT[mo + 3 + i] * x + MT[mo + 6 + i] * y + MT[mo + 9 + i] * z; return out; },
  /** One facet; e = which of its edges are cut (1 ab · 2 bc · 4 ca), t = tone of this facet, side 1 = drawn in the second paper. */
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, e, t, side) {
    if (fn >= FACMAX || !g || PEN.off) return; const o = fn++ * FS, d = fdata; if (inv) { let q = bx; bx = cx; cx = q; q = by; by = cy; cy = q; q = bz; bz = cz; cz = q; e = (e & 2) | (e & 1 ? 4 : 0) | (e & 4 ? 1 : 0); }
    const nx = Math.abs((by - ay) * (cz - az) - (bz - az) * (cy - ay)), ny = Math.abs((bz - az) * (cx - ax) - (bx - ax) * (cz - az)), nz = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)), s = Math.hypot(MT[mo + 6], MT[mo + 7], MT[mo + 8]);
    for (let i = 0; i < 3; i++) { const O = MT[mo + i], X = MT[mo + 3 + i], Y = MT[mo + 6 + i], Z = MT[mo + 9 + i]; d[o + i] = O + X * ax + Y * ay + Z * az; d[o + 4 + i] = O + X * bx + Y * by + Z * bz; d[o + 8 + i] = O + X * cx + Y * cy + Z * cz; }
    if (PEN.cut && clearAt((d[o] + d[o + 4] + d[o + 8]) / 3, (d[o + 1] + d[o + 5] + d[o + 9]) / 3, (d[o + 2] + d[o + 6] + d[o + 10]) / 3) < 0.4) { fn--; return; } // [duelview] a window in a large sheet
    d[o + 3] = side ? PEN.b : PEN.a; d[o + 7] = side ? PEN.a : PEN.b; d[o + 11] = e + (side ? 0 : 8 * PEN.print); d[o + 12] = t === undefined ? PEN.k : t * PEN.k; d[o + 13] = PEN.glow; d[o + 14] = PEN.w * s; d[o + 15] = PEN.ink;
    if (nz >= nx && nz >= ny) { d[o + 16] = ax * s; d[o + 17] = ay * s; d[o + 18] = bx * s; d[o + 19] = by * s; d[o + 20] = cx * s; d[o + 21] = cy * s; } else if (ny >= nx) { d[o + 16] = ax * s; d[o + 17] = az * s; d[o + 18] = bx * s; d[o + 19] = bz * s; d[o + 20] = cx * s; d[o + 21] = cz * s; } else { d[o + 16] = az * s; d[o + 17] = ay * s; d[o + 18] = bz * s; d[o + 19] = by * s; d[o + 20] = cz * s; d[o + 21] = cy * s; }
    d[o + 22] = PEN.per; d[o + 23] = PEN.rim;
  },
  /** Two facets a b c d; e: 1 ab · 2 bc · 4 cd · 8 da are cut. */
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, e, t, side) { pen.tri(ax, ay, az, bx, by, bz, cx, cy, cz, e & 3, t, side); pen.tri(ax, ay, az, cx, cy, cz, dx, dy, dz, (e & 4 ? 2 : 0) | (e & 8 ? 4 : 0), t, side); },
  /** A flat outline [[x, y] …] (counter-clockwise, star-shaped from its middle), all its edges cut. */
  flat(O, z, t, side) { let mx = 0, my = 0; const n = O.length; for (let i = 0; i < n; i++) { mx += O[i][0]; my += O[i][1]; } mx /= n; my /= n; for (let i = 0; i < n; i++) { const p = O[i], q = O[(i + 1) % n]; pen.tri(mx, my, z, p[0], p[1], z, q[0], q[1], z, 2, t, side); } },
};

// ================================================================== loose pieces: one pool for confetti, torn halves, spray, petals
const NB = 1100, B0 = 20, bd = new Float32Array(NB * B0); let nb = 0;
let rs = 0x51f15eed; const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
/** One loose piece. o: drag 1/s, grav m/s² (down), flut (m/s of side flutter), rate (tumble rad/s), tear, delay s, glow, mode 0 tumbling · 1 lies in the picture (halves: rolls, faces the eye) */
function bit(id, x, y, z, vx, vy, vz, size, ttl, a, b, drag = 1.6, grav = 2.4, flut = 0.8, rate = 6, tear = 0, delay = 0, glow = 0.25, mode = 0) {
  if (nb >= NB) { bd.copyWithin(0, B0 * 60, nb * B0); nb -= 60; }
  const o = nb++ * B0;
  bd[o] = x; bd[o + 1] = y; bd[o + 2] = z; bd[o + 3] = vx; bd[o + 4] = vy; bd[o + 5] = vz; bd[o + 6] = size; bd[o + 7] = -delay; bd[o + 8] = ttl; bd[o + 9] = id;
  bd[o + 10] = a; bd[o + 11] = b; bd[o + 12] = drag; bd[o + 13] = grav; bd[o + 14] = flut; bd[o + 15] = rate * (rnd() < 0.5 ? -1 : 1) * (0.7 + 0.6 * rnd()); bd[o + 16] = tear; bd[o + 17] = glow; bd[o + 18] = mode; bd[o + 19] = rnd(); return o;
}
function stepBits(dt) {
  let w = 0; const ex = F.eye[0], ey = F.eye[1], ez = F.eye[2], cap = F.px;
  for (let i = 0; i < nb; i++) {
    const o = i * B0; let t = bd[o + 7] + dt;
    if (t >= bd[o + 8]) continue;
    if (w !== i) bd.copyWithin(w * B0, o, o + B0);
    const q = w * B0; bd[q + 7] = t; w++;
    if (t < 0) continue;
    const dr = Math.exp(-bd[q + 12] * dt), sd = bd[q + 19];
    bd[q + 3] *= dr; bd[q + 4] = bd[q + 4] * dr - bd[q + 13] * dt; bd[q + 5] *= dr;
    const fl = bd[q + 14] * Math.sin(t * 5 + sd * 40), fz = bd[q + 14] * Math.cos(t * 4.3 + sd * 60);
    const x = bd[q] += (bd[q + 3] + fl) * dt, y = bd[q + 1] += bd[q + 4] * dt, z = bd[q + 2] += (bd[q + 5] + fz) * dt;
    const d = Math.hypot(x - ex, y - ey, z - ez); let s = bd[q + 6] * Math.min(1, t * 16 + 0.25) * smooth(0, 0.3, 1 - t / bd[q + 8]) * smooth(0.8, 3.5, d);
    s = Math.min(s, d * 0.055); if (s < d * cap * 0.35) continue;           // near the eye a piece never grows past 12 % of the picture's height
    if (bd[q + 18] > 0.5) { faceEye(x, y, z, sd * TAU + bd[q + 15] * t); spinX(Math.sin(t * 9 + sd * 8) * 0.7); } else tumble(sd * 6.3, sd * 20 + bd[q + 15] * t);
    put(bd[q + 9], x, y, z, s, bd[q + 10], bd[q + 11], bd[q + 18] > 0.5 ? 0 : 0.4 * Math.sin(t * 11 + sd * 30), bd[q + 17], 0, 1, bd[q + 16]);
  }
  nb = w;
}
/** The cut-out `id` of size r torn where it was: n = 2 two ragged halves of itself fly apart, n = 5 … 7 it breaks into pieces. (vx, vy, vz) its drift, v how hard. */
function tear(id, x, y, z, r, a, b, vx, vy, vz, n, v, ttl) {
  const roll = rnd() * TAU, sd = 0.02 + rnd() * 0.46; faceEye(x, y, z, roll); const qx = Q[0], qy = Q[1], qz = Q[2], qw = Q[3];
  for (let k = 0; k < n; k++) {
    const an = n === 2 ? sd * TAU + (k ? Math.PI : 0) : ((k + 0.5) / n - sd) * TAU, ex = Math.cos(an), ey = Math.sin(an);
    const tx = 2 * (-qz * ey), ty = 2 * (qz * ex), tz = 2 * (qx * ey - qy * ex);                        // Q rotates (ex, ey, 0)
    const wx = ex + qw * tx + (qy * tz - qz * ty), wy = ey + qw * ty + (qz * tx - qx * tz), wz = qw * tz + (qx * ty - qy * tx), sp = v * (0.8 + 0.4 * rnd()), off = n === 2 ? 0.04 : 0.1;
    const o = bit(id, x + wx * r * off, y + wy * r * off, z + wz * r * off, vx + wx * sp, vy + wy * sp + 1.2, vz + wz * sp, r, ttl * (0.85 + 0.3 * rnd()), a, b, 3.2, 9, 0, 0, n === 2 ? (k ? -sd : sd) : n * 10 + k + sd, 0, 0.5, 1);
    bd[o + 19] = roll / TAU; bd[o + 15] = (k & 1 ? 1 : -1) * (2.5 + 3 * rnd());
  }
}
const LOOSE = ['slip', 'disc', 'chip', 'bitpetal', 'curl'].map((n) => ID[n]);
/** n mixed pieces thrown from a point: speed v, about (dx, dy, dz) with spread 0..1, in up to three papers. */
function confetti(x, y, z, n, v, dx, dy, dz, spread, size, ttl, a, b, c, grav = 2.2) {
  if (F.low) n = Math.ceil(n * 0.55);
  for (let i = 0; i < n; i++) {
    let ux = rnd() * 2 - 1, uy = rnd() * 2 - 1, uz = rnd() * 2 - 1; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    const k = v * (0.45 + 0.75 * rnd()), p = i % 3 === 0 ? a : i % 3 === 1 ? b : c, id = LOOSE[(rnd() * 4.4) | 0];
    bit(id, x, y, z, (dx + ux * spread) * k, (dy + uy * spread) * k + 0.6, (dz + uz * spread) * k, size * (0.7 + 0.6 * rnd()), ttl * (0.6 + 0.7 * rnd()), p, i & 1 ? col('white') : p, 2.4, grav, 0.9, 8);
  }
}

// ================================================================== composites
const nearK = (d, a, b) => smooth(a, b, d);
/** A ring to fly through: petals (or pennants) on a hoop. n unit normal, R radius, a face paper, b underside and hoop, o: turn rad, open 0..1 (0 shut), flag, size (petal length / R), glow. */
function wreath(x, y, z, nx, ny, nz, R, a, b, turn, open, flag, size, glow, pulse) {
  const ex = F.eye[0] - x, ey = F.eye[1] - y, ez = F.eye[2] - z, d = Math.hypot(ex, ey, ez), px = d * F.px; if (open <= 0.01) return;
  const RR = R * (0.25 + 0.75 * open); if (d > 40 && ex * F.fwd[0] + ey * F.fwd[1] + ez * F.fwd[2] > RR + 10) return;
  if (d - RR > 2) { face(nx, ny, nz, 0, 1, 0); put(ID.hoop, x, y, z, RR, b, a, 0, glow, 0, Math.max(flag ? 0.026 : 0.02, 1.1 * px / RR) * smooth(5, 14, d)); }
  const n = d > 420 || F.low ? 14 : R < 5 ? 18 : 24, Ls = Math.max(size * R, px * 4.5) * open;
  let xx, xy, xz; if (Math.abs(ny) > 0.93) { xx = 1; xy = 0; xz = 0; } else { xx = nz; xy = 0; xz = -nx; } const c = xx * nx + xy * ny + xz * nz; xx -= nx * c; xy -= ny * c; xz -= nz * c; const l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = ny * xz - nz * xy, yy = nz * xx - nx * xz, yz = nx * xy - ny * xx, id = flag ? ID.wflag : ID.wpetal;
  for (let i = 0; i < n; i++) {
    const an = turn + i / n * TAU, ca = Math.cos(an), sa = Math.sin(an), ox = xx * ca + yx * sa, oy = xy * ca + yy * sa, oz = xz * ca + yz * sa;
    const px0 = x + ox * RR, py0 = y + oy * RR, pz0 = z + oz * RR, de = Math.hypot(px0 - F.eye[0], py0 - F.eye[1], pz0 - F.eye[2]), kk = smooth(3.5, 9, de); if (kk < 0.03) continue;
    const s = Ls * kk * (i & 1 ? 0.76 : 1) * (1 + 0.16 * pulse);
    const lean = i & 1 ? 0.5 : -0.25, cx = Math.cos(lean), sx = Math.sin(lean);   // two rows, one leaning forward, one back
    along(ox * cx + nx * sx, oy * cx + ny * sx, oz * cx + nz * sx, nx, ny, nz); spinY((i & 1 ? 0.55 : -0.45) + 0.16 * Math.sin(F.t * 2.3 + i * 1.7));
    put(id, px0, py0, pz0, s, i & 1 ? b : a, i & 1 ? a : b, 0.16 * Math.sin(F.t * 3.1 + i * 2.4) + 0.1, glow);   // the second row shows the other paper
  }
}
/** The petals of a wreath burst open and tumble on with the wind (vx, vy, vz); on the beat bigger. */
function wreathBurst(x, y, z, nx, ny, nz, R, a, b, vx, vy, vz, big) {
  const n = F.low ? 12 : big ? 30 : 22; let xx = nz, xy = 0, xz = -nx; const l = Math.hypot(xx, xz); if (l < 0.2) { xx = 1; xz = 0; } else { xx /= l; xz /= l; }
  const yx = ny * xz - nz * xy, yy = nz * xx - nx * xz, yz = nx * xy - ny * xx;
  for (let i = 0; i < n; i++) {
    const an = i / n * TAU, ca = Math.cos(an), sa = Math.sin(an), ox = xx * ca + yx * sa, oy = xy * ca + yy * sa, oz = xz * ca + yz * sa, k = (big ? 7 : 4) * (0.6 + 0.8 * rnd()), f = 0.8 + 0.35 * rnd();
    bit(i % 5 === 4 ? ID.slip : ID.bitpetal, x + ox * R, y + oy * R, z + oz * R, vx * f - ox * k * 0.4 + (rnd() - 0.5) * 5, vy * f - oy * k * 0.4 + 2.5 * rnd(), vz * f - oz * k * 0.4 + (rnd() - 0.5) * 5, (0.05 + 0.02 * rnd()) * R + 0.12, 1.1 + 0.9 * rnd(), i & 1 ? a : b, i & 1 ? b : a, 0.9, 1.6, 1.6, 7);
  }
}
/** A thin cut ring (beat pulses, waves, gates). half: half width in metres (≥ 1.1 px). */
function ringcut(x, y, z, nx, ny, nz, R, half, a, b, glow, dashed) {
  const ex = F.eye[0] - x, ey = F.eye[1] - y, ez = F.eye[2] - z, d = Math.hypot(ex, ey, ez); if (!(R > 0.02) || half <= 0.002) return; if (ex * nx + ey * ny + ez * nz < 0) { nx = -nx; ny = -ny; nz = -nz; }   // its printed side to the eye
  face(nx, ny, nz, 0, 1, 0); put(dashed ? ID.hoopdash : ID.hoop, x, y, z, R, a, b, 0, glow, 0, Math.min(half, Math.max(0.02, Math.abs(d - R) * 0.03)) / R);
}
/** A tall ribbon pole: pale strips climbing round an axis (ux, uy, uz), H metres, seen from far. */
function pole(x, y, z, ux, uy, uz, H, rb, rt, a, b, seed, glow, k = 1) {
  const d = Math.hypot(F.eye[0] - x, 0, F.eye[2] - z), px = d * F.px; let sx = uy, sy = -ux, sz = 0, l = Math.hypot(sx, sy); if (l < 1e-3) { sx = 1; sy = 0; l = 1; } sx /= l; sy /= l; const tx = uy * sz - uz * sy, ty = uz * sx - ux * sz, tz = ux * sy - uy * sx;
  const wide = rb > 3, n = d < 160 ? 40 : d < 400 ? 26 : 16, turns = Math.min(H / 9, d < 160 ? 6 : 4), r0 = Math.max(rb, px * 2.2), r1 = Math.max(Math.min(rt, rb * 1.8), px * 2.2), thin = wide ? 1 : 1 - 0.72 * smooth(180, 520, d), hw0 = Math.max(H / Math.max(turns, 1) * 0.1 * thin, px * (wide ? 1.2 : 1)) * k; // [arts] 8r a ribbon is a full one only near its bell; far off a thin thread of paper
  if (!wide) {   // the staff, striped like a paper straw; it starts above what it marks
    const m = d < 160 ? 16 : d < 400 ? 10 : 6, hw = Math.max(Math.min(0.16, rb * 0.12), px * 0.9), h0 = Math.min(H * 0.12, 4);
    for (let i = 0; i < m; i++) { const q0 = h0 + (H - h0) * i / m, q1 = h0 + (H - h0) * (i + 1) / m, nk = d < 14 ? Math.max(0.3, smooth(3, 10, d)) : 1; rib(x + ux * q0, y + uy * q0, z + uz * q0, hw * nk * (1 - 0.5 * i / m), x + ux * q1, y + uy * q1, z + uz * q1, hw * nk * (1 - 0.5 * (i + 1) / m), 0, 0, 0, 0, 0, 0, 0, 1, i & 1 ? a : b, b, 0 + glow, 0); }
  }
  for (let s = 0; s < (wide ? 2 : 1); s++) for (let i = 0; i < n; i++) {
    const u0 = (i + (F.t * 0.35 + seed) % 1) / n, u1 = u0 + 1 / n; if (u1 > 1) continue;
    const pt = (u, o) => { const an = u * turns * TAU + s * Math.PI + seed * 6 + F.t * 0.25, r = r0 + (r1 - r0) * u, ca = Math.cos(an), sa = Math.sin(an); PT[o] = x + ux * H * u + (sx * ca + tx * sa) * r; PT[o + 1] = y + uy * H * u + (sy * ca + ty * sa) * r; PT[o + 2] = z + uz * H * u + (sz * ca + tz * sa) * r; };
    pt(u0, 0); pt(u1, 3); const w = (u, o) => hw0 * smooth(0, 0.08, u) * smooth(1, 0.5, u) * (d < 26 ? smooth(4.5, 13, Math.hypot(PT[o] - F.eye[0], PT[o + 1] - F.eye[1], PT[o + 2] - F.eye[2])) : 1), wa = w(u0, 0), wb = w(u1, 3); if (wa + wb < 0.01 && d < 26) continue; // [duelview] 8s the sign of a bell is read from afar: right at the bell its ribbon does not hang before the lens
    rib(PT[0], PT[1], PT[2], wa, PT[3], PT[4], PT[5], wb, ux, uy, uz, u0 * H, ux, uy, uz, u1 * H, s ? b : a, s ? a : b, 0 + glow, 0);
  }
}
const PT = new Float32Array(6);
/** A ring cut like a star, turned to the eye: opens k 0..1 and is gone. */
function pop(x, y, z, R, k, a, roll, glow) { if (k >= 1) return; R = Math.min(R, Math.hypot(F.eye[0] - x, F.eye[1] - y, F.eye[2] - z) * 0.08); const e = 1 - Math.pow(1 - k, 3); faceEye(x, y, z, roll + e * 0.5); put(ID.popstar, x, y, z, R * (0.35 + 0.65 * e) * (k > 0.7 ? 1 - (k - 0.7) / 0.3 * 0.9 : 1), a, a, 0, glow); }

// ------------------------------------------------------------------ short-lived things drawn by age: pops, stickers, crescents, rosettes, snapping hoops
const NT = 64, tk = new Float32Array(NT * 18); let nt = 0;
const POP = 0, STICK = 1, SLASH = 2, ROSE = 3, SNAP = 4;
function thing(kind, x, y, z, size, ttl, a, b, nx, ny, nz, id, p, delay, glow) {
  if (nt >= NT) { tk.copyWithin(0, 18, nt * 18); nt--; }
  const o = nt++ * 18; tk[o] = kind; tk[o + 1] = x; tk[o + 2] = y; tk[o + 3] = z; tk[o + 4] = size; tk[o + 5] = -(delay || 0); tk[o + 6] = ttl; tk[o + 7] = a; tk[o + 8] = b; tk[o + 9] = nx || 0; tk[o + 10] = ny || 0; tk[o + 11] = nz || 0; tk[o + 12] = id || 0; tk[o + 13] = p || 0; tk[o + 14] = rnd(); tk[o + 15] = glow === undefined ? 0.4 : glow;
}
const popAt = (x, y, z, R, ttl, a, delay) => thing(POP, x, y, z, R, ttl, a, a, 0, 0, 0, 0, 0, delay);
/** 妙 / 准 / 散: a sticker stamped at a spot: 1.25 → 1 in 90 ms, gone after 450 ms. */
function sticker(kind, x, y, z, size) { const m = kind === 'miao', h = kind === 'zhun'; thing(STICK, x, y, z, size, m ? 0.5 : h ? 0.42 : 0.4, col(m ? 'miao' : h ? 'zhun' : 'san'), col(m ? 'miaoD' : h ? 'zhunD' : 'sanD'), 0, 0, 0, m ? ID.stmiao : h ? ID.stzhun : ID.stsan); }
/** A strike: a crescent of layered paper that sweeps round (nx, ny, nz) through `arc` radians in ttl. up: where its middle points at half time. */
function slash(x, y, z, R, ttl, a, b, nx, ny, nz, ux, uy, uz, arc) { thing(SLASH, x, y, z, R, ttl, a, b, nx, ny, nz, 0, arc); const o = (nt - 1) * 18; tk[o + 15] = ux; tk[o + 16] = uy; tk[o + 17] = uz; }
const rosette = (x, y, z, size, ttl, a, b, delay) => thing(ROSE, x, y, z, size, ttl, a, b, 0, 0, 0, ID.rosette, 0, delay);
const snap = (x, y, z, nx, ny, nz, R, a, b) => thing(SNAP, x, y, z, R, 0.26, a, b, nx, ny, nz);
function stepThings(dt) {
  let w = 0;
  for (let i = 0; i < nt; i++) {
    const o = i * 18, t = WB.fxPaper.hold === null ? tk[o + 5] + dt : tk[o + 6] * WB.fxPaper.hold; if (t >= tk[o + 6]) continue;
    if (w !== i) tk.copyWithin(w * 18, o, o + 18); const q = w * 18; w++; tk[q + 5] = t; if (t < 0) continue;
    const k = t / tk[q + 6], x = tk[q + 1], y = tk[q + 2], z = tk[q + 3], s0 = tk[q + 4], a = tk[q + 7], b = tk[q + 8], d = Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2]), nk = smooth(1.5, 5, d), sd = tk[q + 14];
    if (tk[q] === POP) pop(x, y, z, Math.min(s0, d * 0.16) * nk, k, a, sd * 6, 0.4);
    else if (tk[q] === STICK) { const s = s0 * (t < 0.09 ? 1.25 - 0.25 * t / 0.09 : 1) * (k > 0.72 ? 1 - smooth(0.72, 1, k) : 1) * nk; faceEye(x, y, z, (sd - 0.5) * 0.5); put(tk[q + 12], x, y + (k > 0.72 ? (k - 0.72) * 0.8 : 0), z, Math.min(s, d * 0.05), a, b, 0, 0.5, 0, -1); }
    else if (tk[q] === SLASH) { const e = 1 - Math.pow(1 - k, 2.2), an = (e - 0.5) * tk[q + 13]; face(tk[q + 9], tk[q + 10], tk[q + 11], tk[q + 15], tk[q + 16], tk[q + 17]); spinZ(-an); CLEAR.own = true; put(ID.crescent, x, y, z, s0 * (0.72 + 0.28 * e) * (k > 0.75 ? 1 + (k - 0.75) * 0.5 : 1), a, b, 0, 0.5, 0, 1, 0); CLEAR.own = false; }
    else if (tk[q] === ROSE) { const e = k < 0.2 ? smooth(0, 0.2, k) * 1.14 : k < 0.3 ? 1.14 - 0.14 * (k - 0.2) * 10 : k > 0.82 ? 1 - smooth(0.82, 1, k) : 1; faceEye(x, y, z, Math.sin(t * 1.6 + sd * 6) * 0.12); put(ID.rosette, x, y, z, s0 * e, a, b, 0, 0.45, 0, -1); }
    else { const e = k < 0.25 ? 1 + 0.12 * Math.sin(k / 0.25 * Math.PI) : Math.max(0, 1 - Math.pow((k - 0.25) / 0.75, 2)); ringcut(x, y, z, tk[q + 9], tk[q + 10], tk[q + 11], s0 * e, 0.1, a, b, 0.4); }
  }
  nt = w;
}

// ================================================================== frame
function init(gg) {
  if (built && g === gg) return; g = gg; built = true;
  const C = WB.colour, fill = (s) => s.split('${WHITE}').join(C.glsl(C.STAGE.white)).split('${INK}').join(C.glsl(C.STAGE.ink)).split('${AIM}').join(C.glsl(C.STAGE.aim));
  prog = g.program('fx.cut', fill(CUT_VS), CUT_FS); ribProg = g.program('fx.ribbon', fill(RIB_VS), RIB_FS);
  ribInst = g.instances([4, 5, 6, 7, 8].map((loc) => ({ loc, size: 4 })), RIBMAX);
  ribMesh = g.mesh({ pos: new Float32Array([0, -1, 0, 0, 0, 0, 1, 0, 0, 0, -1, 0, 1, 0, 0, 1, -1, 0, 0, 0, 1, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 1]), idx: new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), bounds: { min: [0, -1, 0], max: [1, 1, 1] } }, { instances: ribInst });
  facProg = g.program('fx.facet', FAC_VS, FAC_FS); facInst = g.instances([4, 5, 6, 7, 8, 9].map((loc) => ({ loc, size: 4 })), FACMAX); facMesh = g.mesh({ pos: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), bounds: { min: [0, 0, 0], max: [1, 1, 1] } }, { instances: facInst });
  for (const s of S) { s.mesh = null; s.inst = null; s.n = 0; } nb = 0; nt = 0; rn = 0; fn = 0; F.frame = -1;
}
/** First call of a frame: clears the lists, reads the eye, steps the loose pieces. */
function begin(frame) {
  if (!frame || frame.index === F.frame) return; F.frame = frame.index;
  for (const s of S) s.n = 0; rn = 0; fn = 0;
  const c = WB.view && WB.view.camera; F.eye[0] = frame.eye[0]; F.eye[1] = frame.eye[1]; F.eye[2] = frame.eye[2];
  if (c) { F.right.set(c.right); F.up.set(c.up); F.fwd.set(c.fwd); }
  F.t = frame.time || 0; F.dt = Math.min(0.1, Math.max(0, frame.dt || 0)); F.q = frame.q ? frame.q.index : 2; F.low = F.q === 0;
  F.tan = Math.tan((c && c.fov ? c.fov : 1) / 2); F.asp = Math.max(1, frame.width || 1280) / Math.max(1, frame.height || 720); // [duelview] 8s
  F.px = 2 * F.tan / Math.max(1, frame.height || 720); F.night = frame.env && frame.env.night ? frame.env.night : 0;
  const B = frame.sim && frame.sim.beat; F.pulse = B && B.on ? B.pulse || 0 : 0; clearSet(frame.sim); // [duelview]
  if (g) { stepBits(F.dt); stepThings(F.dt); }
}
const ST = { blend: 'off', depthTest: true, depthWrite: true, depthFunc: 'less', cull: 'none', offset: null };
const BACK = { blend: 'premul', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none', offset: null };
let flushed = -1;
/** Draw everything once per frame (transparent pass). */
function flush(frame) {
  const idx = frame && frame.index !== undefined ? frame.index : F.frame; if (!g || flushed === idx && F.frame === flushed) return; flushed = F.frame;
  const d0 = g.counters.draws, t0 = g.counters.tris; let cuts = 0, on = false;
  g.state(ST);
  for (const s of S) { if (!s.n) continue; if (!on) { prog.use(); on = true; } s.inst.update(s.data, s.n); s.mesh.draw(s.n); cuts += s.n; }
  if (rn) { ribInst.update(rdata, rn); ribProg.use(); ribMesh.draw(rn); }
  if (fn) { facInst.update(fdata, fn); facProg.use(); facMesh.draw(fn); }
  g.state(BACK);
  stats.draws = g.counters.draws - d0; stats.tris = g.counters.tris - t0; stats.cuts = cuts; stats.ribs = rn; stats.facets = fn; stats.bits = nb;
}
function dispose() { for (const s of S) { if (s.mesh) { s.mesh.dispose(); s.inst.dispose(); } s.mesh = s.inst = s.data = null; } if (ribMesh) { ribMesh.dispose(); ribInst.dispose(); facMesh.dispose(); facInst.dispose(); } ribMesh = ribInst = facMesh = facInst = null; built = false; g = null; }

WB.fxPaper = {
  hold: null, // [duelview] dev: a share of its life at which every short-lived thing stands (for a picture)
  GLSL: COMMON, ID, NAMES, F, Q, CLEAR, clearAt, pen, pack, col, has, ofLight, put, rib, basis, face, faceEye, alongEye, along, spin, spinX, spinY, spinZ, tumble, bit, tear, confetti, wreath, wreathBurst, ringcut, pole, pop, popAt, sticker, slash, rosette, snap, nearK, smooth, rnd,
  init, begin, flush, dispose, stats: () => stats, clear() { nb = 0; nt = 0; }, DEF, newMesh,
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
