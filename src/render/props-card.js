/* The card kit (owner town, round 8a) — how everything people built is made: card cut with a ruler and a knife, scored,
   folded, tabbed, printed in two inks, hung with red thread. WB.props.card, used by every props-*.js file. No GL.
     C            named papers (linear rgb) of the colour script, MADE (src/gl/colour.js)
     Acc()        an accumulator: frame (origin + yaw), tags (material, light, wind), detail levels, card primitives
     lantern(…)   accordion lanterns: 0 round · 1 long · 2 palace (six windows) · 3 fish · 4 lotus · 5 star
     slope / hip / gable   roofs: one accordion-pleated sheet per slope, pale cut eave, rolled ridge, corners turned up
     face kit     FACE fquad strip win …: walls with cut-out windows, pasted beam strips, posters, noren, awnings
   A sheet's rim is always pale (the cut edge): obox() finds the thin axis by itself. docs/api/props.md §card kit. */
(function (root) {
'use strict';
const WB = root.WB, P = WB && WB.props, MA = WB && WB.math;
if (!P || !P.register || !WB.colour) return;
const MAT = P.MAT, EMAX = P.EMAX, WMAX = P.WMAX, TAU = Math.PI * 2, C = WB.colour.made, PK = WB.paperkit;
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mulc = (a, k) => [Math.min(1, a[0] * k), Math.min(1, a[1] * k), Math.min(1, a[2] * k)];
const h2 = (a, b, s) => MA.hash2(a, b, s);
const MK = () => WB.meshkit;
const RIM = WB.colour.lin([0.955, 0.016, 92]);
/** The cut face of a sheet dyed c: mostly the white core of the card. */
const rim = (c, k) => mixc(c, RIM, k === undefined ? 0.66 : k);
const len = (v) => Math.hypot(v[0], v[1], v[2]);

// ------------------------------------------------------------------ accumulator
function Acc() {
  const A = { P: [], N: [], C: [], U: [], Iv: [], If: [], Ib: [], In: [], n: 0, ox: 0, oy: 0, oz: 0, c: 1, s: 0, u: 0, slot: 0, mat: 0, wind: 0, hook: null, base: 7, k: 7, uFn: null };
  /** Levels of detail — a mask of 1 very far (a massing) · 2 far · 4 near; the town's buckets draw one of them by distance
      (docs/api/props.md §LOD). lod(0) = the piece's base mask · lod(1) = far and very far · lod(2) = near only · lod(8 + m) = mask m. */
  const SINK = new Map();
  const sink = (m) => { let S = SINK.get(m); if (S) return S; const T = []; if (m & 1) T.push(A.Iv); if ((m & 6) === 6) T.push(A.Ib); else if (m & 2) T.push(A.If); else if (m & 4) T.push(A.In);
    S = T.length === 1 ? T[0] : { push(...a) { for (const t of T) t.push(...a); } }; SINK.set(m, S); return S; };
  A.lod = (k) => { const m = k === 0 ? A.base : k === 1 ? 3 : k === 2 ? 4 : k >= 8 ? k - 8 : k; A.k = m; A.I = sink(m); return A; };
  A.I = sink(7);
  A.frame = (x, y, z, yaw) => { A.ox = x; A.oy = y; A.oz = z; A.c = Math.cos(yaw || 0); A.s = Math.sin(yaw || 0); return A; };
  /** tag state: mat, slot (light id), emis, wind (m) or hook (local y: wind = depth below it) */
  A.tag = (mat, slot, emis, wind, hook) => { A.mat = mat; A.slot = slot || 0; A.u = A.slot + Math.min(0.99, Math.max(0, (emis || 0) * (mat === MAT.print ? P.PRINT_E : 1) / EMAX)); A.wind = wind || 0; A.hook = hook === undefined ? null : hook; return A; };
  A.em = (e) => { A.u = A.slot + Math.min(0.99, Math.max(0, e / EMAX)); return A; };
  A.v = (x, y, z, nx, ny, nz, col, ao) => {
    const c = A.c, s = A.s;
    A.P.push(A.ox + c * x + s * z, A.oy + y, A.oz - s * x + c * z);
    A.N.push(c * nx + s * nz, ny, -s * nx + c * nz);
    A.C.push(col[0], col[1], col[2], ao === undefined ? 1 : ao);
    const w = A.hook !== null ? Math.max(0, A.hook - y) + A.wind : A.wind;
    A.U.push(A.uFn ? A.uFn(x, y, z) : A.u, A.mat + Math.min(0.99, Math.max(0, w / WMAX)));
    return A.n++;
  };
  /** Oriented box: centre c, half axes a b e (vectors), one paper; its cut faces are pale: a sheet's rim, a strip's ends.
      aoBot: shade at the bottom · skip: bit mask of faces never seen (1 +a 2 −a 4 +b 8 −b 16 +e 32 −e). */
  A.obox = (c, a, b, e, col, aoBot, skip) => {
    const H = [len(a), len(b), len(e)], q0 = H.slice().sort((x, y) => x - y), sheet = q0[0] < 0.17 && q0[0] < 0.4 * q0[1], bar = !sheet && q0[2] > 2.4 * q0[1];
    const thin = sheet ? H.indexOf(q0[0]) : -1, lng = bar ? H.indexOf(q0[2]) : -1, axs = [[a, b, e], [b, e, a], [e, a, b]], rc = rim(col, sheet ? 0.62 : 0.5);
    for (let k = 0; k < 3; k++) {
      const [u, v, w] = axs[k], fc = (sheet && k !== thin) || k === lng ? rc : col, L = H[k] || 1;
      for (const sg of [1, -1]) {
        if (skip && (skip >> (k * 2 + (sg < 0 ? 1 : 0))) & 1) continue;
        const nx = u[0] / L * sg, ny = u[1] / L * sg, nz = u[2] / L * sg, q = [];
        for (const [sv, sw] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const px = c[0] + u[0] * sg + v[0] * sv + w[0] * sw, py = c[1] + u[1] * sg + v[1] * sv + w[1] * sw, pz = c[2] + u[2] * sg + v[2] * sv + w[2] * sw;
          const bot = (b === v ? sv : b === w ? sw : (b === u ? sg : 0)) < 0;
          q.push(A.v(px, py, pz, nx, ny, nz, fc, aoBot !== undefined && bot ? aoBot : 1));
        }
        const d = ((v[1] * w[2] - v[2] * w[1]) * u[0] + (v[2] * w[0] - v[0] * w[2]) * u[1] + (v[0] * w[1] - v[1] * w[0]) * u[2]) * sg;
        if (d > 0) A.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else A.I.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    }
    return A;
  };
  A.box = (x, y, z, sx, sy, sz, col, ry, aoBot, skip) => {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    return A.obox([x, y, z], [c * sx / 2, 0, -s * sx / 2], [0, sy / 2, 0], [s * sz / 2, 0, c * sz / 2], col, aoBot, skip);
  };
  /** A folded strip or square tube from p to q, w wide and h high (h vertical-ish). */
  A.beam = (p, q, w, h, col, aoBot) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = len(d) || 1e-6, t = [d[0] / L, d[1] / L, d[2] / L];
    let up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const sd = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], sl = len(sd);
    const sn = [sd[0] / sl, sd[1] / sl, sd[2] / sl];
    up = [sn[1] * t[2] - sn[2] * t[1], sn[2] * t[0] - sn[0] * t[2], sn[0] * t[1] - sn[1] * t[0]];
    return A.obox([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [d[0] / 2, d[1] / 2, d[2] / 2], up.map((x) => x * h / 2), sn.map((x) => x * w / 2), col, aoBot);
  };
  /** Folded tube from p to q: seg flat sides, alternate sides a shade apart, a pale cut end at q (and at p with o.both). */
  A.tube = (p, q, r0, r1, seg, col, o) => {
    o = o || {};
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = len(d) || 1e-6, t = d.map((x) => x / L), up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let R = [up[1] * t[2] - up[2] * t[1], up[2] * t[0] - up[0] * t[2], up[0] * t[1] - up[1] * t[0]]; const rl = len(R); R = R.map((x) => x / rl);
    const U = [t[1] * R[2] - t[2] * R[1], t[2] * R[0] - t[0] * R[2], t[0] * R[1] - t[1] * R[0]], sp = o.spin || 0, ring = (c, r) => { const g = []; for (let i = 0; i < seg; i++) { const a = sp + i / seg * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r; g.push([c[0] + R[0] * x + U[0] * y, c[1] + R[1] * x + U[1] * y, c[2] + R[2] * x + U[2] * y]); } return g; };
    const a = ring(p, r0), b = ring(q, r1), c2 = o.col2 || mulc(col, 0.9), rc = rim(col, 0.55), ab = o.ao === undefined ? 1 : o.ao;
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; A.quad(a[i], a[j], b[j], b[i], i & 1 ? c2 : col, [ab, ab, 1, 1]); }
    if (!o.open) for (let i = 1; i < seg - 1; i++) A.tri(b[0], b[i], b[i + 1], rc);
    if (o.both) for (let i = 1; i < seg - 1; i++) A.tri(a[0], a[i + 1], a[i], rc);
    return A;
  };
  A.quad = (a, b, c, d, col, aos) => {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];   // the diagonals: two corners may meet (a slope's tip)
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = len(n) || 1; n = n.map((x) => x / l);
    const i0 = A.v(a[0], a[1], a[2], n[0], n[1], n[2], col, aos ? aos[0] : 1), i1 = A.v(b[0], b[1], b[2], n[0], n[1], n[2], col, aos ? aos[1] : 1);
    const i2 = A.v(c[0], c[1], c[2], n[0], n[1], n[2], col, aos ? aos[2] : 1), i3 = A.v(d[0], d[1], d[2], n[0], n[1], n[2], col, aos ? aos[3] : 1);
    A.I.push(i0, i1, i2, i0, i2, i3); return A;
  };
  /** One sheet seen from both faces (back = its second paper). */
  A.quad2 = (a, b, c, d, col, back, aos) => { A.quad(a, b, c, d, col, aos); A.quad(d, c, b, a, back || mulc(col, 0.84), aos && [aos[3], aos[2], aos[1], aos[0]]); return A; };
  /** A quad whose front looks up (n.y > 0) whatever the order of its corners. */
  A.quadUp = (a, b, c, d, col, aos) => { const ny = (c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]); return ny >= 0 ? A.quad(a, b, c, d, col, aos) : A.quad(d, c, b, a, col, aos && [aos[3], aos[2], aos[1], aos[0]]); };
  A.tri = (a, b, c, col, aos) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = len(n) || 1; n = n.map((x) => x / l);
    A.I.push(A.v(a[0], a[1], a[2], n[0], n[1], n[2], col, aos && aos[0]), A.v(b[0], b[1], b[2], n[0], n[1], n[2], col, aos && aos[1]), A.v(c[0], c[1], c[2], n[0], n[1], n[2], col, aos && aos[2])); return A;
  };
  A.tri2 = (a, b, c, col, back, aos) => { A.tri(a, b, c, col, aos); A.tri(c, b, a, back || mulc(col, 0.84), aos && [aos[2], aos[1], aos[0]]); return A; };
  /** The out() of WB.paperkit shapes (cut, ball, tier, leaf, flower, strip), with the current tag; two: seen from both faces. */
  A.sheet = (two) => (a, b, c, ca, cb, cc) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = len(n) || 1; n = n.map((x) => x / l);
    A.I.push(A.v(a[0], a[1], a[2], n[0], n[1], n[2], ca, ca[3]), A.v(b[0], b[1], b[2], n[0], n[1], n[2], cb, cb[3]), A.v(c[0], c[1], c[2], n[0], n[1], n[2], cc, cc[3]));
    if (two) A.I.push(A.v(a[0], a[1], a[2], -n[0], -n[1], -n[2], mulc(ca, 0.86), ca[3]), A.v(c[0], c[1], c[2], -n[0], -n[1], -n[2], mulc(cc, 0.86), cc[3]), A.v(b[0], b[1], b[2], -n[0], -n[1], -n[2], mulc(cb, 0.86), cb[3]));
  };
  /** Append a mesh of the mesh kit, placed by (x,y,z) + yaw, colour override, uniform scale. */
  A.mesh = (m, x, y, z, ry, col, sc) => {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0), k = sc || 1, base = A.n, Pm = m.pos, Nm = m.nrm, Cm = m.col;
    for (let i = 0; i < Pm.length / 3; i++) {
      const px = Pm[i * 3] * k, py = Pm[i * 3 + 1] * k, pz = Pm[i * 3 + 2] * k, nx = Nm[i * 3], ny = Nm[i * 3 + 1], nz = Nm[i * 3 + 2];
      A.v(x + c * px + s * pz, y + py, z - s * px + c * pz, c * nx + s * nz, ny, -s * nx + c * nz, col || [Cm[i * 4], Cm[i * 4 + 1], Cm[i * 4 + 2]], Cm[i * 4 + 3]);
    }
    for (let i = 0; i < m.idx.length; i++) A.I.push(m.idx[i] + base);
    return A;
  };
  /** Folded surface of rings (lathe): rows [[r, y], …] top or bottom first, seg sides, colour or fn(row, side); two: also its inside. */
  A.rings = (x, y, z, rows, seg, col, o) => {
    o = o || {};
    const sp = o.spin || 0, pt = (r, i) => { const a = sp + i / seg * TAU; return [x + Math.cos(a) * r[0], y + r[1], z + Math.sin(a) * r[0]]; };
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) {
      const c = typeof col === 'function' ? col(j, i) : i & 1 ? mulc(col, 0.92) : col, a = pt(rows[j], i), b = pt(rows[j], i + 1), d = pt(rows[j + 1], i), e = pt(rows[j + 1], i + 1), up = rows[j + 1][1] >= rows[j][1];
      const q = up !== !!o.flip ? [b, a, d, e] : [a, b, e, d];
      if (rows[j][0] < 1e-4) { if (up !== !!o.flip) A.tri(a, d, e, c); else A.tri(a, e, d, c); } else if (rows[j + 1][0] < 1e-4) { if (up !== !!o.flip) A.tri(b, a, d, c); else A.tri(a, b, d, c); } else A.quad(q[0], q[1], q[2], q[3], c);
      if (o.two) A.quad(q[3], q[2], q[1], q[0], o.back || mulc(c, 0.8));
    }
    return A;
  };
  /** A flat polygon (n corners) in the horizontal plane, facing up. */
  A.disc = (x, y, z, r, seg, col, o) => { const sp = (o && o.spin) || 0, c = [x, y, z], p = (i) => { const a = sp - i / seg * TAU; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }; for (let i = 0; i < seg; i++) A.tri(c, p(i), p(i + 1), col); return A; };
  const mesh = (I, lod) => { const m = MK().make(new Float32Array(A.P), new Float32Array(A.N), new Float32Array(A.C), new Float32Array(A.U), new Uint32Array(I)); if (lod) m.lod = lod; return m; };
  /** With its detail ranges (town buckets). */
  A.outLod = () => mesh(A.Iv.concat(A.If, A.Ib, A.In), [A.Iv.length, A.If.length, A.Ib.length, A.In.length]);
  /** One mesh for every distance (instanced kinds, island batches): the near detail. */
  A.out = () => mesh(A.Ib.concat(A.In));
  return A;
}

// ------------------------------------------------------------------ small things of paper
/** Folded ball (30 units, 60 facets) or, far, an octahedron. */
function ball(A, x, y, z, r, cols, spin, spike) { PK.ball(A.sheet(), [x, y, z], [r, r, r], cols, { spin: spin || 0, spike: spike || 1.2 }); }
/** Eight-facet folded fruit / bud. */
function octa(A, x, y, z, r, h, col) {
  const q = [[x + r, y, z], [x, y, z + r], [x - r, y, z], [x, y, z - r]], tp = [x, y + h, z], bt = [x, y - h, z];
  for (let i = 0; i < 4; i++) { const c = i & 1 ? col : mulc(col, 0.9); A.tri(tp, q[(i + 1) % 4], q[i], c); A.tri(bt, q[i], q[(i + 1) % 4], mulc(c, 0.86)); }
}
/** Paper umbrella (pleated tier) with its stick. */
function umbrella(A, x, y, z, R, h, col, col2, o) {
  o = o || {}; const n = o.n || 12;
  PK.tier(A.sheet(true), [x, y, z], R, h, n, [[...col, 1], [...(col2 || mulc(col, 0.88)), 1]], { r0: 0.02, dip: 0.05, edge: 0.5, spin: o.spin || 0 });
  if (o.pole) A.tube([x, y - o.pole, z], [x, y + 0.12, z], 0.025, 0.02, 4, o.poleCol || C.cedar);
}
/** Tassel of cut strips under (x, y, z). */
function tassel(A, x, y, z, l, col, w) {
  w = w || l * 0.34; const k = mulc(col, 0.88);
  octa(A, x, y - 0.03, z, w * 0.36, w * 0.4, col);
  for (let i = 0; i < 2; i++) { const a = i * 1.5708 + 0.5, c = Math.cos(a) * w * 0.5, s = Math.sin(a) * w * 0.5; A.quad2([x - c * 0.5, y - 0.05, z - s * 0.5], [x + c * 0.5, y - 0.05, z + s * 0.5], [x + c, y - l, z + s], [x - c, y - l, z - s], i ? k : col, i ? col : k); }
}
/** Red thread from p to q (a thin square strip). */
function thread(A, p, q, w, col) { A.beam(p, q, w || 0.022, w || 0.022, col || C.thread); }

/** A pennant cut from cloth-paper, hung by its top edge at p along the unit direction d (horizontal), w wide, h long: form 0 triangle ·
    1 swallow-tail · 2 fish. Two papers: the sheet and a band under its top edge. Tag (cloth, hook) is set here. */
function pennant(A, p, d, w, h, form, col, col2) {
  const y = p[1], at = (u, v, t) => [p[0] + d[0] * u * w - d[2] * (t || 0), y - v * h, p[2] + d[2] * u * w + d[0] * (t || 0)], b = mulc(col, 0.88);
  A.tag(MAT.cloth, 0, 0, 0, y);
  const q2 = (a, b2, c, e, k) => A.quad2(a, b2, c, e, k, mulc(k, 0.88));
  if (form === 0) { q2(at(-0.42, 0.22), at(0.42, 0.22), at(0.5, 0), at(-0.5, 0), col2); A.tri2(at(-0.42, 0.22), at(0, 1), at(0, 0.22), col, b); A.tri2(at(0, 0.22), at(0, 1), at(0.42, 0.22), mulc(col, 0.93), b); }
  else if (form === 1) { q2(at(-0.5, 0.16), at(0.5, 0.16), at(0.5, 0), at(-0.5, 0), col2); A.quad2(at(-0.5, 1), at(0, 0.72), at(0, 0.16), at(-0.5, 0.16), col, b); A.quad2(at(0, 0.72), at(0.5, 1), at(0.5, 0.16), at(0, 0.16), mulc(col, 0.93), b); }
  else { const m = [at(0, 0.02), at(-0.46, 0.34), at(0, 0.74), at(0.46, 0.34)]; A.tri2(m[0], m[1], m[2], col, b); A.tri2(m[0], m[2], m[3], mulc(col, 0.93), b); A.tri2(at(0, 0.68), at(-0.4, 1), at(0, 0.88), col2, col2); A.tri2(at(0, 0.68), at(0, 0.88), at(0.4, 1), col2, col2); }
  A.tag(MAT.card);
}
/** Red thread sagging from a to b in n strips; at(t) gives its points. */
function line(A, a, b, sag, n, w, col) {
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  A.tag(MAT.thread); for (let i = 0; i < n; i++) thread(A, at(i / n), at((i + 1) / n), w || 0.035, col); A.tag(MAT.card); return at;
}
/** Folded lightning strip (垂) hanging from p, facing dir, l long. */
function zig(A, p, dir, l, w, col) { A.tag(MAT.cloth, 0, 0, 0, p[1]); PK.strip(A.sheet(true), p, l, w, 4, dir, w * 0.32, [...(col || RIM), 1], [...(col || RIM), 1]); A.tag(MAT.card); }
/** A beam of folded card along x (centre cx, cz), its foot at y and rising by lift·|x/hl|^pw toward the ends, th high, 2·dz deep. */
function sweep(A, cx, cz, hl, y, th, dz, lift, pw, col, o) {
  o = o || {}; const n = o.n || 10, f = (x) => y + lift * Math.pow(Math.abs(x) / hl, pw), cut = o.cut || 0, top = o.top || rim(col, 0.5), bk = mulc(col, 0.8), X = (i) => -hl + 2 * hl * i / n, T = (i) => X(i) + (i === 0 ? -cut : i === n ? cut : 0);
  for (let i = 0; i < n; i++) { const x0 = X(i), x1 = X(i + 1), a = f(x0), b = f(x1), t0 = T(i), t1 = T(i + 1), c = i & 1 ? mulc(col, 0.95) : col, q = (x, yy, z) => [cx + x, yy, cz + z];
    A.quad(q(x0, a, dz), q(x1, b, dz), q(t1, b + th, dz), q(t0, a + th, dz), c); A.quad(q(x1, b, -dz), q(x0, a, -dz), q(t0, a + th, -dz), q(t1, b + th, -dz), c);
    A.quad(q(t0, a + th, dz), q(t1, b + th, dz), q(t1, b + th, -dz), q(t0, a + th, -dz), top); A.quad(q(x0, a, -dz), q(x1, b, -dz), q(x1, b, dz), q(x0, a, dz), bk);
    if (i === 0) A.quad(q(x0, a, -dz), q(x0, a, dz), q(t0, a + th, dz), q(t0, a + th, -dz), rim(col, 0.6)); if (i === n - 1) A.quad(q(x1, b, dz), q(x1, b, -dz), q(t1, b + th, -dz), q(t1, b + th, dz), rim(col, 0.6)); }
}

// ------------------------------------------------------------------ lanterns
const LAMPS = [C.lampOrange, C.lampGold, C.lampRose, C.lampRed, C.lampOrange, C.lampCream, C.lampGold, C.lampOrange];
const body = (form, t) => (form === 1 ? 0.66 + 0.34 * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.5) : Math.pow(Math.sin(Math.PI * (0.1 + 0.8 * t)), 0.75));
/** A lantern centred at (x, y, z), radius r, height h, hung on red thread from hookY; col = its paper, id = its light, emis 3 = the
    town's level. A.cool = true: moonlit paper (MAT.moonlamp). Near: pleated body, card collars, tassel; far: the body; very far: eight facets. */
function lantern(A, x, y, z, r, h, form, col, id, hookY, emis, yaw) {
  const k0 = A.k, E = Math.min(7.6, (emis === undefined ? 3 : emis) * 0.92), ry = yaw || 0, cy = Math.cos(ry), sy = Math.sin(ry), at = (px, py, pz) => [x + cy * px + sy * pz, y + py, z - sy * px + cy * pz];
  const np = Math.max(5, Math.round(h / 0.085)), glow = (t) => E * (0.62 + 0.46 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))));
  const shell = (seg, rows, f) => {
    const g = []; for (let j = 0; j <= rows; j++) { const t = j / rows, R = r * body(f, t); A.em(glow(t)); for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, c = Math.cos(a), s = Math.sin(a), p = at(c * R, (t - 0.5) * h, s * R); g.push(A.v(p[0], p[1], p[2], c, 0, s, col, t * np)); } }
    const W = seg + 1; for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = g[j * W + i], b = g[j * W + i + 1], c = g[(j + 1) * W + i + 1], d = g[(j + 1) * W + i]; A.I.push(b, a, d, b, d, c); }
  };
  const lampTag = () => A.tag(A.cool ? MAT.moonlamp : MAT.lamp, id, E, 0, hookY), card = () => A.tag(MAT.card, 0, 0, 0, hookY), near = k0 & 4, far = k0 & 2;
  const collars = (rr, c) => { card(); for (const sg of [-1, 1]) A.tube(at(0, sg * h * 0.47, 0), at(0, sg * h * 0.56, 0), rr, rr * 0.92, 6, c); };
  if (near) {
    A.lod(8 + (far && form > 1 ? 6 : 4));
    if (form <= 1) { A.lod(8 + 4); lampTag(); shell(10, form === 1 ? 6 : 6, form); collars(r * (form === 1 ? 0.6 : 0.44), C.gold); }
    else if (form === 2) {                                                   // palace lantern: six cut windows, a hat with turned-up corners
      A.tag(MAT.lattice, id, E * 0.85, 0, hookY);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = (i + 1) / 6 * TAU, R = r * 0.86, p = at(Math.cos(a) * R, -h * 0.42, Math.sin(a) * R), q = at(Math.cos(b) * R, -h * 0.42, Math.sin(b) * R); pane(A, q, p, [p[0], p[1] + h * 0.84, p[2]], [q[0], q[1] + h * 0.84, q[2]], 2, 3, i % 2 ? 2 : 1, 1); }
      card();
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = (i + 1) / 6 * TAU, m = (a + b) / 2, R = r * 1.24, tp = at(0, h * 0.62, 0), pa = at(Math.cos(a) * R, h * 0.47, Math.sin(a) * R), pb = at(Math.cos(b) * R, h * 0.47, Math.sin(b) * R), pm = at(Math.cos(m) * R * 0.84, h * 0.4, Math.sin(m) * R * 0.84); const hc = A.cool ? C.azure : C.lampRed, hu = A.cool ? C.azureD : C.vermilionD; A.tri2(tp, pm, pa, hc, hu); A.tri2(tp, pb, pm, mulc(hc, 0.9), hu); }
      A.tube(at(0, -h * 0.5, 0), at(0, -h * 0.41, 0), r * 0.7, r * 0.92, 6, C.gold);
    } else if (form === 3) {                                                 // fish: five folded sections, tail and fins
      lampTag(); const S = [[1.02, 0.02, 0.02], [0.8, 0.26, 0.2], [0.35, 0.44, 0.3], [-0.2, 0.36, 0.24], [-0.62, 0.15, 0.1]], L = h * 1.05, ring = S.map((q) => [at(q[0] * L, q[1] * h, 0), at(q[0] * L, 0, q[2] * h), at(q[0] * L, -q[1] * h, 0), at(q[0] * L, 0, -q[2] * h)]);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = (i + 1) % 4, c = i === 0 || i === 3 ? col : mixc(col, C.lampCream, 0.6), a = ring[j][i], b = ring[j][k], d = ring[j + 1][k], e = ring[j + 1][i]; A.em(E * (j === 1 || j === 2 ? 1.05 : 0.8)); A.quad(b, a, e, d, c, [j * 2.5, j * 2.5, j * 2.5 + 2.5, j * 2.5 + 2.5]); }
      const t0 = at(-0.6 * L, 0, 0); A.em(E * 0.7); A.tri2(t0, at(-1.15 * L, 0.42 * h, 0), at(-0.9 * L, 0.02 * h, 0), col, col); A.tri2(t0, at(-0.9 * L, -0.02 * h, 0), at(-1.15 * L, -0.42 * h, 0), col, col); A.tri2(at(0.45 * L, 0.42 * h, 0), at(-0.1 * L, 0.66 * h, 0), at(-0.2 * L, 0.34 * h, 0), col, col);
      card(); for (const sg of [-1, 1]) octa(A, ...at(0.72 * L, 0.06 * h, sg * 0.21 * h), 0.05 * h, 0.05 * h, C.ink);
    } else if (form === 4) {                                                 // lotus: two rings of folded petals round a lit heart
      lampTag(); const o2 = A.sheet(true); for (const [n, R, up, w, k, c] of [[8, 1.15, 0.35, 0.62, 0.72, col], [6, 0.72, 0.72, 0.6, 1.05, mixc(col, C.lampCream, 0.55)]]) { A.em(E * k); for (let i = 0; i < n; i++) { const a = (i + (n === 6 ? 0.5 : 0)) / n * TAU, p = at(Math.cos(a) * r * 0.16, -h * 0.34, Math.sin(a) * r * 0.16), q = at(Math.cos(a) * r * R, -h * 0.34 + h * up * 1.1, Math.sin(a) * r * R); PK.leaf(o2, p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], [0, 1, 0], r * w, 0.45, c, { belly: 0.55 }); } }
      A.em(E * 1.2); octa(A, x, y - h * 0.05, z, r * 0.24, h * 0.22, C.lampGold);
    } else {                                                                 // star: five points, folded along every ray
      lampTag(); const R = Math.max(r, h * 0.5) * 1.25, O = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i / 10 * TAU, q = i & 1 ? R * 0.46 : R; O.push(at(Math.cos(a) * q, Math.sin(a) * q, 0)); }
      for (const sg of [1, -1]) { const c0 = at(0, 0, sg * R * 0.34); for (let i = 0; i < 10; i++) { const j = (i + 1) % 10, cc = i & 1 ? col : mixc(col, C.lampCream, 0.35), i0 = (A.em(E * 1.15), A.v(c0[0], c0[1], c0[2], 0, 0, sg, cc, 0)); A.em(E * 0.7); const i1 = A.v(O[i][0], O[i][1], O[i][2], 0, 0, sg, cc, 0), i2 = A.v(O[j][0], O[j][1], O[j][2], 0, 0, sg, cc, 0); if (sg > 0) A.I.push(i0, i1, i2); else A.I.push(i0, i2, i1); } }
    }
    A.lod(8 + 4); card();
    if (form !== 3 && !A.bare) tassel(A, x, y - h * (form === 5 ? 0.62 : 0.56), z, Math.max(0.16, h * 0.42), form === 2 ? C.gold : C.thread, r * 0.42);
    if (hookY !== undefined) thread(A, [x, y + h * 0.5, z], [x, hookY, z], 0.018);
  }
  if (far && !(near && form > 1)) { A.lod(8 + 2); lampTag(); if (form > 1) A.em(E); shell(6, 3, form === 1 || form === 2 ? 1 : 0); }
  if (k0 & 1) { A.lod(8 + 1); A.tag(A.cool ? MAT.moonlamp : MAT.lamp, id, E * 1.25, 0, hookY); octa(A, x, y, z, r, h * 0.5, col); }
  A.lod(8 + k0); A.tag(MAT.card);
}

// ------------------------------------------------------------------ cut-out windows (MAT.lattice: the shader cuts the lattice out of one quad)
/** Papers of the lattice, by index (the shader has the same table: props.js TRIMS). */
const TRIMS = P.TRIMS;
/** A lit or unlit window pane a b c d (counter-clockwise seen from outside, a = lower left): nu × nv cells of pattern pat (0 staggered squares ·
    1 lozenges · 2 rings · 3 tortoise shell · 4 slats · 5 plain frame · 6 open rail, lozenges · 7 open rail, squares), trim = index of its paper. */
function pane(A, a, b, c, d, nu, nv, pat, trim) {
  nu = Math.max(1, Math.min(15, Math.round(nu))); nv = Math.max(1, Math.min(15, Math.round(nv)));
  const code = pat + nu * 8 + nv * 128 + trim * 2048, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = len(n) || 1; n = n.map((x) => x / l);
  const p = (q, i, j) => A.v(q[0], q[1], q[2], n[0], n[1], n[2], [i, j, code], 1), i0 = p(a, 0, 0), i1 = p(b, nu, 0), i2 = p(c, nu, nv), i3 = p(d, 0, nv);
  A.I.push(i0, i1, i2, i0, i2, i3);
}

/** An open rail: a cut lattice standing from a to b (its foot), h high, seen from both faces. pat 6 | 7. */
function rail(A, a, b, h, pat, trim, cell) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), nu = L / (cell || 0.36), nv = Math.max(1, h / (cell || 0.36)), n = Math.max(1, Math.ceil(nu / 15)), at = (t, y) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t];
  A.tag(MAT.lattice); for (let i = 0; i < n; i++) { const s = i / n, e = (i + 1) / n; pane(A, at(s, 0), at(e, 0), at(e, h), at(s, h), nu / n, nv, pat, trim); pane(A, at(e, 0), at(s, 0), at(s, h), at(e, h), nu / n, nv, pat, trim); }
  A.tag(MAT.card);
}
/** A stone lantern as a card model, H high to the knob, its light box w wide: foot, folded shaft, table, four cut windows, a pleated hat.
    o: {col, col2, hat, slot, emis, pat, trim} */
function stoneLamp(A, x, y, z, H, w, o) {
  const c1 = o.col, c2 = o.col2 || mulc(c1, 0.86), yb = H - w * 1.75, yt = yb + w * 0.92, r = w * 0.7;
  A.tag(MAT.card); A.rings(x, y, z, [[w * 0.95, -0.12], [w * 0.95, H * 0.07], [w * 0.7, H * 0.075], [w * 0.6, H * 0.14], [0, H * 0.14]], 6, (j, i) => (j === 1 || j === 3 ? rim(c1, 0.5) : i & 1 ? c2 : c1));
  A.tube([x, y + H * 0.12, z], [x, y + yb - w * 0.2, z], w * 0.3, w * 0.24, 6, c1, { col2: c2 });
  A.rings(x, y, z, [[w * 0.26, yb - w * 0.22], [r * 1.12, yb - w * 0.07], [r * 1.12, yb], [0, yb]], 6, (j, i) => (j === 1 ? rim(c1, 0.6) : i & 1 ? c2 : c1));
  const q = (i, yy) => { const a = Math.PI / 4 + i * Math.PI / 2; return [x + Math.cos(a) * r, y + yy, z + Math.sin(a) * r]; };
  A.tag(MAT.lattice, o.slot, o.emis); for (let i = 0; i < 4; i++) pane(A, q(i + 1, yb), q(i, yb), q(i, yt), q(i + 1, yt), 2, 2, o.pat === undefined ? 0 : o.pat, o.trim || 0);
  A.tag(MAT.card); PK.tier(A.sheet(true), [x, y + yt + w * 0.5, z], w * 1.22, w * 0.52, 8, [[...(o.hat || c2), 1], [...mulc(o.hat || c2, 0.88), 1]], { r0: 0.03, dip: 0.07, edge: 0.55 });
  octa(A, x, y + yt + w * 0.62, z, w * 0.16, w * 0.22, o.knob || C.gold);
}

// ------------------------------------------------------------------ roofs: one accordion-pleated sheet per slope
const prof = (v) => 1 - Math.pow(1 - v, 1.55);                               // 0 at the ridge … 1 at the eave (hollow, like a real sweep)
const ROWX = (x) => -1 - (64 + x), ROWZ = (x, y, z) => -1 - (64 + z);        // the pleat coordinate for the far roof (uv.x < 0)
/** A pleated slope: S(u, v) → its smooth surface (u 0..1 along the eave, v 0 ridge … 1 eave), w the eave's length, row = ROWX | ROWZ (far). */
function slope(A, S, w, col, o) {
  o = o || {};
  const k0 = A.k, n = Math.max(3, Math.round(w / (o.pitch || 0.68))) * 2, amp = o.amp === undefined ? 0.085 : o.amp, nv = o.nv || 2, c1 = mulc(col, 1.06), c2 = mulc(col, 0.88), rc = rim(col, 0.72), th = o.thick || 0.07;
  const at = (i, v) => { const q = S(i / n, v); return [q[0], q[1] + (i & 1 ? -amp : amp) * (0.3 + 0.7 * v), q[2]]; };
  A.tag(MAT.card);
  if (k0 & 6) {
    A.lod(8 + (k0 & 6));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < nv; j++) { const v0 = j / nv, v1 = (j + 1) / nv, c = i & 1 ? c2 : c1, e0 = mixc(c, RIM, 0.05 * v0), e1 = mixc(c, RIM, 0.05 * v1); void e1; A.quadUp(at(i, v0), at(i + 1, v0), at(i + 1, v1), at(i, v1), e0, [0.86 + 0.14 * v0, 0.86 + 0.14 * v0, 0.86 + 0.14 * v1, 0.86 + 0.14 * v1]); }
      const a = at(i, 1), b = at(i + 1, 1), a2 = [a[0], a[1] - th, a[2]], b2 = [b[0], b[1] - th, b[2]];
      if (o.flip) A.quad(a2, b2, b, a, rc); else A.quad(b2, a2, a, b, rc);     // the eave's cut edge
    }
  }
  if (k0 & 1) { A.lod(8 + 1); A.tag(MAT.roof); A.uFn = o.row || ROWX; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) A.quadUp(S(i / 2, j / 2), S((i + 1) / 2, j / 2), S((i + 1) / 2, (j + 1) / 2), S(i / 2, (j + 1) / 2), col); A.uFn = null; A.tag(MAT.card); }
  A.lod(8 + k0);
}
/** The under-side of an eave: from the wall's top (inn(u)) out to the eave, following its lifted corners, dn below the sheet (under the valleys of the pleats). */
const UU = [0, 0.05, 0.15, 0.5, 0.85, 0.95, 1];
function under(A, S, inn, dn, col) {
  for (let i = 0; i < 6; i++) { const a = S(UU[i], 1), b = S(UU[i + 1], 1), c = inn(UU[i + 1]), d = inn(UU[i]); a[1] -= dn; b[1] -= dn;
    if ((c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]) >= 0) A.quad(d, c, b, a, col, [0.7, 0.7, 1, 1]); else A.quad(a, b, c, d, col, [1, 1, 0.7, 0.7]); }
}
/** The rolled ridge: a tube of card with pale ends. */
function roll(A, p, q, r, col) { A.tube(p, q, r, r, 6, mixc(col, RIM, 0.16), { both: true, spin: 0.5 }); }
/** Hipped roof over w × d (local x × z), eaves at y, overhang ov, corners lifted by lift, rise to the ridge, ridge half length rl (0 = pyramid). */
function hip(A, cx, y, cz, w, d, ov, lift, rise, rl, col, o) {
  o = o || {};
  const W2 = w / 2 + ov, D2 = d / 2 + ov, Wt = Math.min(rl, W2 - 0.2), yR = y + rise, k0 = A.k, sof = o.soffit || mixc(C.cedar, C.cream, 0.5);
  const fz = (sz) => (u, v) => { const e = 2 * u - 1, hl = Wt + (W2 - Wt) * v; return [cx + e * hl, yR - rise * prof(v) + lift * Math.pow(Math.abs(e), 4) * v * v, cz + sz * D2 * v]; };
  const fx = (sx) => (u, v) => { const e = 2 * u - 1; return [cx + sx * (Wt + (W2 - Wt) * v), yR - rise * prof(v) + lift * Math.pow(Math.abs(e), 4) * v * v, cz + e * D2 * v]; };
  for (const s of [-1, 1]) { slope(A, fz(s), W2 * 2, col, Object.assign({ flip: s > 0, row: ROWX }, o)); slope(A, fx(s), D2 * 2, mulc(col, 0.97), Object.assign({ flip: s < 0, row: ROWZ }, o)); }
  A.tag(MAT.card);
  if (k0 & 6) {
    A.lod(8 + (k0 & 6));
    // the under-side, from the wall out to the eave; hips and ridge rolled, corners folded up to a point
    const wi = [w / 2, d / 2], yi = y - 0.06, dn = 0.05 + (o.amp === undefined ? 0.085 : o.amp);
    for (const s of [-1, 1]) { under(A, fz(s), (u) => [cx + (2 * u - 1) * wi[0], yi, cz + s * wi[1]], dn, sof); under(A, fx(s), (u) => [cx + s * wi[0], yi, cz + (2 * u - 1) * wi[1]], dn, sof); }
    const hr = o.hipR || Math.min(0.1, W2 * 0.05), hc = mixc(col, RIM, 0.22);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const f = fz(sz), u = sx > 0 ? 1 : 0; let p = f(u, 0.02); for (const v of [0.35, 0.7, 1]) { const q = f(u, v), up = 0.1; A.tube([p[0], p[1] + up, p[2]], [q[0], q[1] + up, q[2]], hr, hr, 5, hc, { open: v < 1 }); p = q; }
      const L = Math.min(0.55, W2 * 0.3), t = [p[0] + sx * L * 0.42, p[1] + L * 0.75, p[2] + sz * L * 0.42]; A.tri2([p[0] - sx * L, p[1] + 0.02, p[2]], [p[0], p[1] + 0.02, p[2] - sz * L], t, rim(col, 0.45), col); }
    if (rl > 0.05) roll(A, [cx - Wt - 0.12, yR + 0.1, cz], [cx + Wt + 0.12, yR + 0.1, cz], o.ridgeR || 0.15, col);
    A.lod(8 + k0);
  }
  return yR;
}
/** Gabled roof (two sheets over a ridge); its end walls in gableC with a cut flower. */
function gable(A, cx, y, cz, w, d, ov, lift, rise, col, gableC, o) {
  o = o || {};
  const W2 = w / 2 + ov * 0.7, D2 = d / 2 + ov, yR = y + rise, k0 = A.k, sof = mixc(C.cedar, C.cream, 0.5);
  const f = (sz) => (u, v) => { const e = 2 * u - 1; return [cx + e * W2, yR - rise * prof(v) + lift * Math.pow(Math.abs(e), 6) * (0.3 + 0.7 * v * v), cz + sz * D2 * v]; };
  for (const s of [-1, 1]) slope(A, f(s), W2 * 2, s > 0 ? col : mulc(col, 0.97), { flip: s > 0, row: ROWX });
  A.tag(MAT.card);
  if (k0 & 6) {
    A.lod(8 + (k0 & 6));
    for (const s of [-1, 1]) under(A, f(s), (u) => [cx + (2 * u - 1) * W2, y - 0.06, cz + s * d / 2], 0.135, sof);
    roll(A, [cx - W2 - 0.08, yR + 0.1, cz], [cx + W2 + 0.08, yR + 0.1, cz], 0.15, col);
    // barge boards along the verges, folded tips at the ridge
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const S = f(sz), u = sx > 0 ? 1 : 0; let p = S(u, 0); for (const v of [0.35, 0.7, 1]) { const q = S(u, v), a = [p[0], p[1] - 0.26, p[2]], b = [q[0], q[1] - 0.26, q[2]]; if (sx * sz > 0) A.quad2(b, a, [p[0], p[1] + 0.1, p[2]], [q[0], q[1] + 0.1, q[2]], rim(col, 0.5), col); else A.quad2(a, b, [q[0], q[1] + 0.1, q[2]], [p[0], p[1] + 0.1, p[2]], rim(col, 0.5), col); p = q; } }
    for (const sx of [-1, 1]) A.tri2([cx + sx * (W2 - 0.15), yR + 0.2, cz - 0.12], [cx + sx * (W2 - 0.15), yR + 0.2, cz + 0.12], [cx + sx * (W2 + 0.4), yR + 0.72, cz], rim(col, 0.4), col);
    A.lod(8 + k0);
  }
  if (gableC) { A.lod(8 + (k0 & 6 ? k0 | 1 : k0)); for (const sx of [-1, 1]) { const x = cx + sx * w / 2; if (sx > 0) A.tri([x, y, cz + d / 2], [x, y, cz - d / 2], [x, yR - 0.05, cz], gableC); else A.tri([x, y, cz - d / 2], [x, y, cz + d / 2], [x, yR - 0.05, cz], gableC); }
    A.lod(8 + (k0 & 6 || 6)); if (d > 3) for (const sx of [-1, 1]) flower(A, [cx + sx * (w / 2 + 0.03), y + rise * 0.38, cz], [sx, 0, 0], Math.min(0.95, rise * 0.5), o.flower || C.lampRose, 8); A.lod(8 + k0); }
  return yR;
}
/** A scissor-cut round pasted on a wall at p, facing n: a scalloped disc and a star on it. */
function flower(A, p, n, s, col, pts, col2) {
  const at = PK.place(p, [0, 1, 0], n, s), at2 = PK.place([p[0] + n[0] * 0.03, p[1] + n[1] * 0.03, p[2] + n[2] * 0.03], [0, 1, 0], n, s * 0.62), o = A.sheet();
  PK.cut(o, PK.shape.scallop(pts || 8, 0.2, 2), at, col, { edge: 0.12, ao: 1 }); PK.cut(o, PK.shape.star(pts || 8, 0.5), at2, col2 || RIM, { edge: 0, ao: 1 });
}

// ------------------------------------------------------------------ faces of a house: u along the wall, v up, t out of it
const FACE = (hw, hd) => ({ front: { ox: 0, oz: hd, ux: 1, uz: 0, nx: 0, nz: 1, L: hw }, back: { ox: 0, oz: -hd, ux: -1, uz: 0, nx: 0, nz: -1, L: hw },
  right: { ox: hw, oz: 0, ux: 0, uz: -1, nx: 1, nz: 0, L: hd }, left: { ox: -hw, oz: 0, ux: 0, uz: 1, nx: -1, nz: 0, L: hd } });
const fp = (F, u, v, t) => [F.ox + F.ux * u + F.nx * t, v, F.oz + F.uz * u + F.nz * t];
function fquad(A, F, u0, u1, v0, v1, t, cb, ct, ao0, ao1) {
  const a = fp(F, u0, v0, t), b = fp(F, u1, v0, t), c = fp(F, u1, v1, t), d = fp(F, u0, v1, t), nx = F.nx, nz = F.nz, o0 = ao0 === undefined ? 1 : ao0, o1 = ao1 === undefined ? 1 : ao1;
  const i0 = A.v(a[0], a[1], a[2], nx, 0, nz, cb, o0), i1 = A.v(b[0], b[1], b[2], nx, 0, nz, cb, o0), i2 = A.v(c[0], c[1], c[2], nx, 0, nz, ct || cb, o1), i3 = A.v(d[0], d[1], d[2], nx, 0, nz, ct || cb, o1);
  A.I.push(i0, i1, i2, i0, i2, i3);
}
function fbox(A, F, u0, u1, v0, v1, t0, t1, col, aoBot) {
  A.obox(fp(F, (u0 + u1) / 2, (v0 + v1) / 2, (t0 + t1) / 2), [F.ux * (u1 - u0) / 2, 0, F.uz * (u1 - u0) / 2], [0, (v1 - v0) / 2, 0], [F.nx * (t1 - t0) / 2, 0, F.nz * (t1 - t0) / 2], col, aoBot, 32);
}
/** A strip of card pasted on the wall: its face at every distance, its cut edges near. */
function strip(A, F, u0, u1, v0, v1, t, col) {
  fquad(A, F, u0, u1, v0, v1, t, col); const k = A.k; if (!(k & 4)) return;
  A.lod(8 + 4); const rc = rim(col, 0.5), tall = v1 - v0 > u1 - u0;
  if (tall) { A.quad(fp(F, u0, v0, 0), fp(F, u0, v0, t), fp(F, u0, v1, t), fp(F, u0, v1, 0), rc); A.quad(fp(F, u1, v0, t), fp(F, u1, v0, 0), fp(F, u1, v1, 0), fp(F, u1, v1, t), rc); }
  else { A.quad(fp(F, u0, v1, t), fp(F, u1, v1, t), fp(F, u1, v1, 0), fp(F, u0, v1, 0), rc); A.quad(fp(F, u0, v0, 0), fp(F, u1, v0, 0), fp(F, u1, v0, t), fp(F, u0, v0, t), mulc(col, 0.8)); }
  A.lod(8 + k);
}
/** Wall panel u0..u1 × v0..v1 with one opening [a, b, c, d] = u0 u1 v0 v1 (or none). */
function wall(A, F, u0, u1, v0, v1, col, hole, print) {
  A.tag(MAT.print, 0, print || 0); const q = (a, b, c, d) => { if (b - a > 1e-3 && d - c > 1e-3) fquad(A, F, a, b, c, d, 0, col, col, c <= v0 + 1e-3 ? 0.84 : 1, 1); };
  if (!hole) q(u0, u1, v0, v1); else { q(u0, u1, v0, hole[2]); q(u0, u1, hole[3], v1); q(u0, hole[0], hole[2], hole[3]); q(hole[1], u1, hole[2], hole[3]); }
  A.tag(MAT.card);
}
/** A cut-out window: tissue and lattice 9 cm behind the wall, the pale cut of the wall round it, and (flap) the cut flaps folded open like shutters. */
function win(A, F, h, o) {
  const [u0, u1, v0, v1] = h, t = -(o.deep || 0.09), k = A.k, cell = o.cell || 0.36;
  A.lod(8 + (k & 6 ? 7 : k));
  A.tag(MAT.lattice, o.lit > 0 ? o.lid : 0, o.lit || 0);
  pane(A, fp(F, u0, v0, t), fp(F, u1, v0, t), fp(F, u1, v1, t), fp(F, u0, v1, t), (u1 - u0) / cell, (v1 - v0) / cell, o.pat || 0, o.trim || 0);
  A.tag(MAT.card);
  if (k & 4) { A.lod(8 + 4); const rc = rim(o.wall, 0.55), dk = mulc(rc, 0.82);
    A.quad(fp(F, u0, v0, t), fp(F, u0, v1, t), fp(F, u0, v1, 0), fp(F, u0, v0, 0), rc); A.quad(fp(F, u1, v1, t), fp(F, u1, v0, t), fp(F, u1, v0, 0), fp(F, u1, v1, 0), rc);
    A.quad(fp(F, u0, v0, 0), fp(F, u1, v0, 0), fp(F, u1, v0, t), fp(F, u0, v0, t), rc); A.quad(fp(F, u0, v1, t), fp(F, u1, v1, t), fp(F, u1, v1, 0), fp(F, u0, v1, 0), dk); }
  if (o.flap && (k & 6)) { A.lod(8 + (k & 6)); const w = Math.min(0.62, (u1 - u0) * 0.5), an = o.flapA || 0.7, c = Math.cos(an) * w, s = Math.sin(an) * w;
    for (const sg of [-1, 1]) { const e = sg < 0 ? u0 : u1, p0 = fp(F, e, v0, 0.01), p1 = fp(F, e, v1, 0.01), q0 = fp(F, e + sg * c, v0, 0.01 + s), q1 = fp(F, e + sg * c, v1, 0.01 + s); if (sg > 0) A.quad2(p0, q0, q1, p1, o.flap, rim(o.wall, 0.2)); else A.quad2(q0, p0, p1, q1, o.flap, rim(o.wall, 0.2)); } }
  A.lod(8 + k);
}
/** A round moon window pasted on the wall: a pane and a ring of card. */
function moonWin(A, F, u, v, r, o) {
  const k = A.k, n = 12, p = (rr, i, t) => { const a = i / n * TAU; return fp(F, u + Math.cos(a) * rr, v + Math.sin(a) * rr, t); };
  A.lod(8 + (k & 6 ? 7 : k)); A.tag(MAT.lattice, o.lit > 0 ? o.lid : 0, o.lit || 0); const q = r * 0.74; pane(A, fp(F, u - q, v - q, 0.02), fp(F, u + q, v - q, 0.02), fp(F, u + q, v + q, 0.02), fp(F, u - q, v + q, 0.02), 3, 3, o.pat || 2, o.trim || 0);
  A.tag(MAT.card); A.lod(8 + (k & 6 || k)); const c = o.ring, sq = (i) => { const a = i / n * TAU, m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return fp(F, u + Math.cos(a) / m * q * 0.98, v + Math.sin(a) / m * q * 0.98, 0.05); };
  for (let i = 0; i < n; i++) { A.quad(sq(i), p(r, i, 0.05), p(r, i + 1, 0.05), sq(i + 1), i & 1 ? c : mulc(c, 0.94)); if (k & 4) A.quad(p(r, i, 0.05), p(r, i, 0), p(r, i + 1, 0), p(r, i + 1, 0.05), rim(c, 0.6)); }
  A.lod(8 + k);
}
/** Noren: cut cloth-paper under a lintel, split, two inks, a printed round on it. */
function noren(A, F, u0, u1, v, l, t, col, col2) {
  const n = Math.max(2, Math.round((u1 - u0) / 0.48)), w = (u1 - u0) / n; A.tag(MAT.cloth, 0, 0, 0, v);
  for (let j = 0; j < n; j++) { const a = u0 + w * j + 0.02, b = u0 + w * (j + 1) - 0.02, L = l * (j % 2 ? 0.94 : 1); A.quad2(fp(F, a, v - L, t), fp(F, b, v - L, t), fp(F, b, v, t), fp(F, a, v, t), col, mulc(col, 0.85)); A.quad(fp(F, a, v - L, t + 0.006), fp(F, b, v - L, t + 0.006), fp(F, b, v - L + 0.1, t + 0.006), fp(F, a, v - L + 0.1, t + 0.006), col2); }
  const m = (u0 + u1) / 2, r = Math.min(0.3, l * 0.3), c = fp(F, m, v - l * 0.5, t + 0.012); PK.cut(A.sheet(true), PK.shape.scallop(8, 0.14, 2), PK.place(c, [0, 1, 0], [F.nx, 0, F.nz], r * 2), col2, { edge: 0, ao: 1 });
  A.tag(MAT.card);
}
/** Awning: a folded strip in two papers from the wall (v0) out to depth dep (v1). */
function awning(A, F, u0, u1, v0, v1, dep, c1, c2) {
  const n = Math.max(4, Math.round((u1 - u0) / 0.42)), w = (u1 - u0) / n; A.tag(MAT.card);
  for (let j = 0; j < n; j++) { const a = u0 + w * j, b = a + w, y = (i) => (i & 1 ? -0.05 : 0.05), c = j & 1 ? c2 : c1; A.quad2(fp(F, a, v1 + y(j), dep), fp(F, b, v1 + y(j + 1), dep), fp(F, b, v0 + y(j + 1), 0.03), fp(F, a, v0 + y(j), 0.03), c, mulc(c, 0.8));
    const m = (a + b) / 2; A.tri2(fp(F, a, v1 + y(j), dep), fp(F, m, v1 - 0.24, dep + 0.02), fp(F, b, v1 + y(j + 1), dep), c, mulc(c, 0.8)); }
}
/** A poster: card, a pale frame, a cut picture (0 sun and hills · 1 fish · 2 blossom · 3 moon and cloud · 4 teapot-round · 5 leaf). */
function poster(A, F, u, v, w, h, pic, paper, ink, seed) {
  const n = [F.nx, 0, F.nz], c = (du, dv, t) => fp(F, u + du, v + dv, t), at = (du, dv, s, t, d) => PK.place(c(du, dv, t || 0.05), d || [0, 1, 0], n, s), o = A.sheet(true), S = PK.shape;
  fbox(A, F, u - w / 2, u + w / 2, v - h / 2, v + h / 2, 0, 0.03, RIM); fquad(A, F, u - w * 0.42, u + w * 0.42, v - h * 0.44, v + h * 0.44, 0.036, paper);
  const s = Math.min(w, h);
  if (pic === 0) { PK.cut(o, S.scallop(12, 0, 1), at(w * 0.12, h * 0.16, s * 0.42), C.lampRed, { edge: 0, ao: 1 }); for (let i = 0; i < 2; i++) { const x = (i - 0.5) * w * 0.34; A.tri(c(x - w * 0.24, -h * 0.4, 0.06 + i * 0.01), c(x + w * 0.24, -h * 0.4, 0.06 + i * 0.01), c(x, -h * (0.02 + 0.1 * i), 0.06 + i * 0.01), i ? ink : mixc(ink, RIM, 0.35)); } }
  else if (pic === 1) for (let i = 0; i < 2; i++) { const y = (i - 0.5) * h * 0.36, d = i ? -1 : 1; PK.cut(o, S.leaf(0.4, 0.6), at(0, y, s * 0.62, 0.05, [F.ux * d, 0.12, F.uz * d]), i ? ink : C.lampRed, { edge: 0.1, ao: 1 }); A.tri(c(-d * s * 0.26, y, 0.052), c(-d * s * 0.44, y + (d > 0 ? s * 0.13 : -s * 0.13), 0.052), c(-d * s * 0.44, y - (d > 0 ? s * 0.13 : -s * 0.13), 0.052), i ? ink : C.lampRed); }
  else if (pic === 2) { PK.cut(o, S.sakura(), at(0, h * 0.1, s * 0.62), C.lampRose, { edge: 0.3, ao: 0.9 }); PK.cut(o, S.leaf(0.36, 0.5), at(-w * 0.12, -h * 0.26, s * 0.4, 0.05, [F.ux * -0.6, 0.6, F.uz * -0.6]), C.jade, { edge: 0.1, ao: 1 }); PK.cut(o, S.leaf(0.36, 0.5), at(w * 0.14, -h * 0.28, s * 0.36, 0.05, [F.ux * 0.6, 0.6, F.uz * 0.6]), C.jade, { edge: 0.1, ao: 1 }); }
  else if (pic === 3) { PK.cut(o, S.scallop(12, 0, 1), at(0, h * 0.14, s * 0.5), C.lampGold, { edge: 0, ao: 1 }); PK.cut(o, S.cloud(4, 0.42, seed || 1, 14), at(-w * 0.02, -h * 0.2, s * 0.8), RIM, { edge: 0, ao: 1, c0: [0, 0.1] }); }
  else if (pic === 4) { PK.cut(o, S.scallop(7, 0.1, 2), at(0, 0, s * 0.62), ink, { edge: 0.1, ao: 1 }); PK.cut(o, S.scallop(10, 0, 1), at(0, 0, s * 0.3, 0.06), paper, { edge: 0, ao: 1 }); }
  else { PK.cut(o, S.ginkgo(), at(0, 0, s * 0.62), C.lampGold, { edge: 0.15, ao: 1, c0: [0, 0.05] }); PK.cut(o, S.maple(), at(w * 0.16, -h * 0.26, s * 0.4, 0.06, [F.ux * 0.4, 0.9, F.uz * 0.4]), C.lampRed, { edge: 0.1, ao: 1 }); }
}
/** A climbing vine of cut leaves down the wall from v1, l long. */
function vine(A, F, u, v1, l, seed, c1, c2, bloom) {
  const o = A.sheet(true), n = Math.max(3, Math.round(l / 0.42)); let x = u;
  A.tag(MAT.card);
  for (let i = 0; i < n; i++) { const x2 = u + 0.22 * Math.sin(i * 1.1 + seed), y = v1 - l * i / n, y2 = v1 - l * (i + 1) / n; A.quad(fp(F, x2 - 0.018, y2, 0.03), fp(F, x2 + 0.018, y2, 0.03), fp(F, x + 0.018, y, 0.03), fp(F, x - 0.018, y, 0.03), C.vine);
    const sg = i & 1 ? 1 : -1, r = h2(seed, i, 71), p = fp(F, x, y, 0.04), L = 0.4 + 0.16 * r; PK.leaf(o, p, [F.ux * sg * L + F.nx * 0.1, -0.12 - 0.1 * r, F.uz * sg * L + F.nz * 0.1], [F.nx, 0.2, F.nz], L * 0.62, 0.35, r < 0.5 ? c1 : c2);
    if (bloom && i % 3 === 1) PK.cut(A.sheet(), PK.shape.plum(), PK.place(fp(F, x - sg * 0.1, y - 0.06, 0.09), [0, 1, 0], [F.nx, 0.1, F.nz], 0.2), bloom, { edge: 0.35, cup: 0.3, ao: 0.8 });
    x = x2; }
}
/** Folded pot with a plant: kind 0 pointed leaves · 1 folded-ball tree · 2 flowers. */
function plant(A, x, y, z, s, kind, seed) {
  const pots = [C.earthRed, C.tileTeal, C.indigoL, C.stone], pc = pots[Math.floor(h2(seed, 1, 5) * 4)];
  A.rings(x, y, z, [[0.17 * s, 0], [0.24 * s, 0.3 * s], [0.27 * s, 0.31 * s], [0.27 * s, 0.37 * s], [0.0, 0.33 * s]], 7, (j, i) => (j === 2 ? rim(pc, 0.4) : j === 3 ? C.earthD : i & 1 ? mulc(pc, 0.9) : pc));
  const o = A.sheet(true), y0 = y + 0.33 * s;
  if (kind === 0) for (let i = 0; i < 7; i++) { const a = i * 2.4 + seed, e = 0.5 + 0.35 * h2(seed, i, 6); PK.leaf(o, [x, y0, z], [Math.cos(a) * 0.3 * s, e * 0.8 * s, Math.sin(a) * 0.3 * s], [Math.cos(a), 0.4, Math.sin(a)], 0.15 * s, 0.4, i % 3 ? C.leafA : C.leafB); }
  else if (kind === 1) { A.tube([x, y0, z], [x, y0 + 0.5 * s, z], 0.03 * s, 0.025 * s, 4, C.cedar); ball(A, x, y0 + 0.72 * s, z, 0.3 * s, [C.leafA, C.leafB, mixc(C.leafA, C.leafB, 0.5)], seed); }
  else for (let i = 0; i < 5; i++) { const a = i * 2.4 + seed, q = [x + Math.cos(a) * 0.16 * s, y0 + (0.28 + 0.22 * h2(seed, i, 8)) * s, z + Math.sin(a) * 0.16 * s]; A.beam([x, y0 - 0.02, z], q, 0.015, 0.015, C.leafA); PK.flower(o, q, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.15 * s, 5, 0.3, [C.lampRose, C.lampRed, C.lampGold, C.white][(i + Math.floor(seed)) % 4], C.gold); }
}
/** A picture sign hung from a bracket: round | gourd | fan | lantern shape, a cut picture in the second ink. */
function sign(A, F, u, v, s, kind, col, ink, reach) {
  const S = PK.shape, t = reach || 0.75, p = fp(F, u, v, t), side = [F.ux, 0, F.uz], o = A.sheet();
  A.beam(fp(F, u, v + s * 0.66, 0), fp(F, u, v + s * 0.66, t + s * 0.5), 0.05, 0.05, C.timber); for (const d of [-0.2, 0.2]) thread(A, fp(F, u, v + s * 0.4, t + d * s), fp(F, u, v + s * 0.66, t + d * s), 0.02);
  const outl = kind === 0 ? S.scallop(14, 0, 1) : kind === 1 ? S.scallop(6, 0.16, 3) : kind === 2 ? S.plum() : S.scallop(10, 0.1, 2), pics = [S.leaf(0.5, 0.5), S.star(6, 0.45), S.ginkgo(), S.maple()];
  for (const sg of [1, -1]) { const n = [side[0] * sg, 0, side[2] * sg], q = [p[0] + n[0] * 0.03, p[1], p[2] + n[2] * 0.03]; PK.cut(o, outl, PK.place(q, [0, 1, 0], n, s), col, { edge: 0.05, ao: 1 }); PK.cut(o, pics[kind % 4], PK.place([q[0] + n[0] * 0.02, q[1], q[2] + n[2] * 0.02], [0, 1, 0], n, s * 0.62), ink, { edge: 0.1, ao: 1 }); }
  const m = outl.length; for (let i = 0; i < m; i++) { const a = outl[i], b = outl[(i + 1) % m], g = (q, d) => [p[0] + (F.nx * -q[0]) * s + side[0] * d, p[1] + q[1] * s, p[2] + (F.nz * -q[0]) * s + side[2] * d]; A.quad2(g(a, 0.03), g(b, 0.03), g(b, -0.03), g(a, -0.03), rim(col, 0.6), rim(col, 0.6)); }
}

P.card = { C, Acc, RIM, rim, mixc, mulc, h2, MK, TAU, PK, ball, octa, umbrella, tassel, thread, pennant, line, zig, sweep, LAMPS, lantern, pane, rail, stoneLamp, TRIMS, prof, slope, hip, gable, roll, flower, FACE, fp, fquad, fbox, strip, wall, win, moonWin, noren, awning, poster, vine, plant, sign };
})(typeof globalThis !== 'undefined' ? globalThis : this);
