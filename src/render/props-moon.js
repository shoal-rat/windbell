/* Props of 广寒 (owner town, round 8a: card models) through WB.props.register: a palace of silver-white card and azure prints, laid out
   like a pop-up spread, its windows lit pale gold. docs/api/moon.md.
   · mhall — 广寒宫 on a round altar of three printed tiers. Faces +Z. The front wall is cut by a round moon door (r 1.3) and the back
     between the rear columns is open over a low sill, so from the foot of the stair the real moon stands in the door (regions/moon.js
     lines the door up with the moon). Beside it the moon gate, behind it flat towers and cloud banks standing one behind another, a
     covered walk to the altar's rim. HD = the measures the region's solids use.
   · mstep stepping stones · mtoro low lamps · mmortar the rabbit's mortar · mherbs her herb garden · mlamp lamps on posts, five individuals
     (`light: 1` = a real light) whose ribbons rise instead of hang. */
(function (root) {
'use strict';
const WB = root.WB, P = WB.props, K = P && P.card;
if (!K) return;
const MAT = P.MAT, { C, Acc, RIM, rim, mixc, mulc, h2, TAU, PK, ball, octa, umbrella, thread, lantern, pane, rail, hip, gable, flower, FACE, fp, fquad, fbox, strip, wall, win, moonWin } = K;
const W = C.white, S = C.silver, AZ = C.azure, AD = C.azureD, G = C.gold, IA = C.iceA, IB = C.iceB, PALE = mixc(C.azure, C.white, 0.62);
const HD = { W2: 3.3, D2: 2.5, Hc: 3.4, door: 1.3, base: 2.1, gate: { x: -6.2, z: 1.0, h: 1.62, r: 1.36 } };   // half width, half depth, column height, door radius, floor height · gate: local centre, opening centre over the top tier, radius

/** A wall u0..u1 × v0..v1 of thickness t0..t1 on face F with a round opening (cu, cv, r): both faces, the cut of the opening in ringC. */
function holed(A, F, u0, u1, v0, v1, cu, cv, r, t0, t1, col, ringC, print) {
  const an = []; for (let i = 0; i < 32; i++) an.push(i / 32 * TAU); for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) an.push((Math.atan2(v - cv, u - cu) + TAU) % TAU); an.sort((a, b) => a - b);
  const out = (a) => { const c = Math.cos(a), s = Math.sin(a), tu = c > 1e-6 ? (u1 - cu) / c : c < -1e-6 ? (u0 - cu) / c : 1e9, tv = s > 1e-6 ? (v1 - cv) / s : s < -1e-6 ? (v0 - cv) / s : 1e9, t = Math.min(tu, tv); return [cu + c * t, cv + s * t]; }, inn = (a, k) => [cu + Math.cos(a) * r * (k || 1), cv + Math.sin(a) * r * (k || 1)], q = (p, t) => fp(F, p[0], p[1], t);
  for (let i = 0; i < an.length; i++) { const a = an[i], b = an[(i + 1) % an.length]; if (Math.abs(a - b) < 1e-5) continue; const oa = out(a), ob = out(b), ia = inn(a), ib = inn(b), ra = inn(a, 1.13), rb = inn(b, 1.13);
    A.tag(MAT.print, 0, print || 0); A.quad(q(ia, t1), q(oa, t1), q(ob, t1), q(ib, t1), col); A.quad(q(oa, t0), q(ia, t0), q(ib, t0), q(ob, t0), mulc(col, 0.96)); A.tag(MAT.card);
    A.quad(q(ia, t0), q(ia, t1), q(ib, t1), q(ib, t0), RIM); A.quad(q(ia, t1 + 0.04), q(ra, t1 + 0.04), q(rb, t1 + 0.04), q(ib, t1 + 0.04), i & 1 ? ringC : mulc(ringC, 0.94)); A.quad(q(ra, t0 - 0.04), q(ia, t0 - 0.04), q(ib, t0 - 0.04), q(rb, t0 - 0.04), ringC); }
}
/** A flat tower of the pop-up spread at (x, z), foot y: n storeys, w wide; each layer one sheet, a coloured sheet showing round it, round windows lit. */
function flatTower(A, x, y, z, w, n, c1, c2, seed) {
  let yy = y, ww = w; const sheet = (pts, dz, col) => { for (let i = 1; i + 1 < pts.length; i++) A.tri2([x + pts[0][0], pts[0][1], z + dz], [x + pts[i][0], pts[i][1], z + dz], [x + pts[i + 1][0], pts[i + 1][1], z + dz], col, mulc(col, 0.95)); };
  for (let k = 0; k < n; k++) { const h = 1.7 - 0.12 * k, r = ww * 0.5, e = r + 0.75, up = 0.34;
    for (const [g, dz, c, cr] of [[0.09, -0.05, c2, c2], [0, 0, c1, k & 1 ? IB : AZ]]) { sheet([[-r - g, yy], [r + g, yy], [r + g, yy + h], [-r - g, yy + h]], dz, c); sheet([[-e - g, yy + h - 0.06 + up - g], [-r * 0.9, yy + h - 0.08 - g], [r * 0.9, yy + h - 0.08 - g], [e + g, yy + h - 0.06 + up - g], [r * 0.62, yy + h + 0.72 + g], [-r * 0.62, yy + h + 0.72 + g]], dz + (g ? 0 : 0.05), cr); }
    A.tag(MAT.glow, 1, 0.85); for (const f of n - k > 2 && ww > 2 ? [-0.5, 0.5] : [0]) PK.cut(A.sheet(true), PK.shape.scallop(12, 0, 1), PK.place([x + f * r, yy + h * 0.5, z + 0.03], [0, 1, 0], [0, 0, 1], 0.62), C.lampCream, { edge: 0, ao: 1 }); A.tag(MAT.card);
    yy += h + 0.6; ww *= 0.74; }
  A.tube([x, yy, z], [x, yy + 0.9, z], 0.06, 0.02, 4, G); octa(A, x, yy + 0.95, z, 0.13, 0.18, G); void seed;
}
/** A bank of cut cloud standing on the ground: two sheets, white before azure. */
function cloudBank(A, x, y, z, w, seed) { const o = A.sheet(true), Sh = PK.shape; PK.cut(o, Sh.cloud(5, 0.42, seed + 3, 18), PK.place([x + w * 0.1, y - 0.1, z - 0.35], [0, 1, 0], [0, 0, 1], w * 1.06), PALE, { edge: 0.1, ao: 1, c0: [0, 0.02] }); PK.cut(o, Sh.cloud(4, 0.34, seed, 18), PK.place([x, y - 0.1, z], [0, 1, 0], [0, 0, 1], w), W, { edge: 0, ao: 0.96, c0: [0, 0.02] }); }

P.register('mhall', {
  build() {
    const A = Acc(), { W2, D2, Hc, door, base } = HD;
    // ---- the altar: three round tiers, a printed band on each, a petal ring laid on the top one
    [[10.6, 0.0, 0.7], [9.4, 0.7, 0.7], [8.4, 1.4, 0.7]].forEach(([r, y, h], k) => { A.tag(MAT.print, 0, 1 + k); A.rings(0, y, 0, [[r, -0.2], [r, h * 0.7]], 32, [mixc(PALE, IA, 0.4), PALE, mixc(PALE, W, 0.35)][k]); A.tag(MAT.card); A.rings(0, y, 0, [[r, h * 0.7], [r + 0.12, h * 0.72], [r + 0.12, h], [r - 0.28, h], [r - 0.42, h], [k < 2 ? r - 1.5 : r - 1.0, h]], 32, (j) => (j === 3 ? AZ : j === 1 ? RIM : W)); });
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, b = (i + 1) / 24 * TAU, m = (a + b) / 2, q = (g, r) => [Math.cos(g) * r, base, Math.sin(g) * r], c = i & 1 ? IA : mixc(IA, W, 0.55); A.quadUp(q(a, 7.4), q(b, 7.4), q(b, 6.2), q(a, 6.2), W); A.quadUp(q(a, 6.2), q(b, 6.2), q(m, 5.2), q(m, 5.21), W); A.quadUp([q(a, 6.2)[0], base + 0.01, q(a, 6.2)[2]], [q(m, 7.1)[0], base + 0.01, q(m, 7.1)[2]], [q(b, 6.2)[0], base + 0.01, q(b, 6.2)[2]], [q(m, 5.2)[0], base + 0.01, q(m, 5.2)[2]], c); }
    A.disc(0, base - 0.005, 0, 6.3, 24, S);
    for (let i = 0; i < 9; i++) { const z = 11.2 - i * 0.3, y = i * 0.235; A.box(0, y + 0.13, z - 0.28, 2.6, 0.26, 0.56, i & 1 ? PALE : W); }
    for (const sx of [-1, 1]) A.beam([sx * 1.5, 0.2, 11.4], [sx * 1.5, base + 0.35, 8.4], 0.36, 0.4, S);
    // ---- the platform and its open rails
    const PW = W2 + 1.05, PD = D2 + 1.05, y1 = base + 0.17; A.tag(MAT.print, 0, 6); A.box(0, base, 0, PW * 2, 0.34, PD * 2, PALE); A.tag(MAT.card); A.box(0, y1 + 0.0, 0, PW * 2 + 0.16, 0.08, PD * 2 + 0.16, W);
    { const e = [[-PW, PD], [-1.5, PD], null, [1.5, PD], [PW, PD], [PW, -PD], [-PW, -PD], [-PW, PD]]; for (let i = 0; i + 1 < e.length; i++) { const a = e[i], b = e[i + 1]; if (!a || !b) continue; rail(A, [a[0] * 0.97, y1 + 0.04, a[1] * 0.96], [b[0] * 0.97, y1 + 0.04, b[1] * 0.96], 0.56, 6, 7, 0.32); A.beam([a[0] * 0.97, y1 + 0.64, a[1] * 0.96], [b[0] * 0.97, y1 + 0.64, b[1] * 0.96], 0.12, 0.08, AZ); }
      for (const [x, z] of [[-PW, PD], [-1.5, PD], [1.5, PD], [PW, PD], [PW, 0], [-PW, 0], [PW, -PD], [0, -PD], [-PW, -PD]]) { A.box(x * 0.97, y1 + 0.4, z * 0.96, 0.18, 0.8, 0.18, W); octa(A, x * 0.97, y1 + 0.94, z * 0.96, 0.13, 0.16, G); } }
    // ---- columns with gold bands, printed architraves, stepped brackets
    const xs = [-W2, -1.55, 1.55, W2], yH = y1 + Hc, yB = yH + 1.07;
    for (const [x, z] of [...xs.map((x) => [x, D2]), ...xs.map((x) => [x, -D2]), [-W2, 0], [W2, 0]]) { A.rings(x, y1, z, [[0.36, 0], [0.36, 0.08], [0.24, 0.2], [0, 0.2]], 8, S); A.tube([x, y1 + 0.18, z], [x, yH, z], 0.2, 0.175, 8, W, { col2: S, open: true }); for (const y of [0.42, Hc - 0.5]) A.tube([x, y1 + y, z], [x, y1 + y + 0.12, z], 0.225, 0.225, 8, G, { both: true }); }
    const F = FACE(W2, D2); for (const f of ['front', 'back', 'left', 'right']) { const q = F[f]; A.tag(MAT.print, 0, 6); fbox(A, q, -q.L - 0.3, q.L + 0.3, yH - 0.36, yH, -0.1, 0.16, AZ); A.tag(MAT.card); fbox(A, q, -q.L - 0.4, q.L + 0.4, yH, yH + 0.1, -0.14, 0.26, G); fbox(A, q, -q.L - 1.1, q.L + 1.1, yB - 0.14, yB + 0.04, 1.0, 1.2, AZ);
      const n = f === 'front' || f === 'back' ? 6 : 4; for (let i = 0; i <= n; i++) { const u = -q.L + 2 * q.L * i / n; fbox(A, q, u - 0.2, u + 0.2, yH + 0.1, yH + 0.34, -0.1, 0.3, W); fbox(A, q, u - 0.42, u + 0.42, yH + 0.34, yH + 0.56, -0.05, 0.62, i & 1 ? IA : PALE); fbox(A, q, u - 0.12, u + 0.12, yH + 0.56, yH + 0.8, -0.05, 1.04, W); }
      A.tag(MAT.glow, 1, 0.5); fquad(A, q, -q.L, q.L, yH + 0.1, yB, 0, C.lampCream); A.tag(MAT.card); }   // the brackets stand before a lit sheet
    // ---- walls: the round door in the middle bay; tall windows lit pale gold in every other bay; the back's middle bay open
    { const q = F.front, V = [y1, yH - 0.36]; holed(A, q, -1.55 + 0.16, 1.55 - 0.16, V[0], V[1], 0, y1 + 1.45, door, -0.12, 0.1, W, G, 0);
      A.tag(MAT.glow, 1, 0.9); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, b = (i + 1) / 32 * TAU, c = (g, r, t) => fp(q, Math.cos(g) * r, y1 + 1.45 + Math.sin(g) * r, t); A.quad(c(a, door * 1.13, 0.05), c(a, door * 1.2, 0.05), c(b, door * 1.2, 0.05), c(b, door * 1.13, 0.05), C.lampCream); A.quad(c(a, door - 0.012, -0.05), c(a, door - 0.012, 0.05), c(b, door - 0.012, 0.05), c(b, door - 0.012, -0.05), C.lampCream); } A.tag(MAT.card);   // a line of light round the moon door
      for (const s of [-1, 1]) { const u = s * 2.42, H = [u - 0.55, u + 0.55, y1 + 0.7, y1 + 2.72]; wall(A, q, u - 0.88, u + 0.88, V[0], V[1], W, H, 0); win(A, q, H, { lid: 1, lit: 1.0, pat: 2, trim: 3, wall: W, cell: 0.36 }); A.tag(MAT.print, 0, 6); strip(A, q, u - 0.7, u + 0.7, y1 + 0.08, y1 + 0.56, 0.04, AZ); A.tag(MAT.card); }
      for (const f of ['left', 'right']) { const w = F[f]; for (const s of [-1, 1]) { const u = s * 1.25, H = [u - 0.72, u + 0.72, y1 + 0.8, y1 + 2.6]; wall(A, w, s < 0 ? -w.L : 0, s < 0 ? 0 : w.L, V[0], V[1], W, H, 0); win(A, w, H, { lid: 1, lit: 1.0, pat: s < 0 ? 1 : 3, trim: 3, wall: W, cell: 0.36 }); A.tag(MAT.print, 0, 6); strip(A, w, u - 0.95, u + 0.95, y1 + 0.08, y1 + 0.6, 0.04, AZ); A.tag(MAT.card); } }
      const b = F.back; for (const s of [-1, 1]) { const u = s * 2.42; wall(A, b, u - 0.88, u + 0.88, V[0], V[1], S, null, 0); moonWin(A, b, u, y1 + 1.8, 0.62, { lid: 1, lit: 1.0, pat: 2, trim: 3, ring: AZ }); fbox(A, F.back, u - 0.88, u + 0.88, V[0], V[1], -0.14, -0.1, PALE); } fbox(A, b, -1.55, 1.55, y1, y1 + 0.44, -0.12, 0.12, AZ); }
    A.disc(0, y1 + 0.05, 0, 2.4, 20, PALE);
    // ---- the roof: one azure pleated sheet per slope, pale ridges, curled ridge ends, bells at the corners
    const yr = yB + 0.02, top = hip(A, 0, yr, 0, W2 * 2, D2 * 2, 2.05, 0.95, 2.5, 2.0, AZ, { soffit: W, ridgeR: 0.2, thick: 0.1 });
    for (const sx of [-1, 1]) { const o = A.sheet(true); let u = [sx * 2.0, top + 0.1, 0]; for (const v of [[sx * 2.3, top + 0.6, 0], [sx * 2.16, top + 1.05, 0], [sx * 1.8, top + 1.16, 0], [sx * 1.62, top + 0.92, 0]]) { A.beam(u, v, 0.2, 0.26, G); u = v; } PK.leaf(o, [sx * 2.2, top + 0.2, 0], [sx * 0.7, 0.75, 0], [0, 0, 1], 0.5, 0.2, IA); for (const sz of [-1, 1]) { const q = [sx * (W2 + 1.95), yr + 0.75, sz * (D2 + 1.95)]; thread(A, q, [q[0], q[1] - 0.45, q[2]], 0.025, G); octa(A, q[0], q[1] - 0.6, q[2], 0.13, 0.18, G); } }
    ball(A, 0, top + 0.55, 0, 0.34, [G, C.lampCream, C.lampGold], 0.3);
    // ---- the spread: flat towers and cloud banks behind the hall, off the axis of the door
    flatTower(A, 5.0, base, -4.9, 2.6, 4, S, AD, 1); flatTower(A, -5.1, base, -5.0, 2.3, 3, W, AZ, 2); flatTower(A, 3.6, base, -6.5, 1.9, 5, IA, IB, 3); flatTower(A, -3.7, base, -6.6, 1.7, 4, PALE, AZ, 4);
    cloudBank(A, 5.6, base, -4.2, 3.4, 5); cloudBank(A, -5.8, base, -4.3, 3.2, 8); cloudBank(A, -3.0, base, -6.0, 2.0, 12); cloudBank(A, 3.1, base, -5.9, 2.0, 14);
    // ---- the moon gate: a thick white wall, a gold ring round the opening, faint light at its rim, a small azure roof
    { const Q = HD.gate, wW = 3.3, wH = 4.1, yb = base - 0.05, q = { ox: Q.x, oz: Q.z, ux: 1, uz: 0, nx: 0, nz: 1, L: wW / 2 };
      holed(A, q, -wW / 2, wW / 2, yb, yb + wH, 0, yb + Q.h, Q.r, -0.25, 0.25, W, AZ, 0); for (const s of [-1, 1]) A.quad(fp(q, s * wW / 2, yb, s * 0.25), fp(q, s * wW / 2, yb, -s * 0.25), fp(q, s * wW / 2, yb + wH, -s * 0.25), fp(q, s * wW / 2, yb + wH, s * 0.25), RIM);
      A.box(Q.x, base + 0.02, Q.z, wW + 0.3, 0.3, 0.85, PALE); A.tag(MAT.glow, 1, 0.6); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, b = (i + 1) / 24 * TAU, c = (g, t) => fp(q, Math.cos(g) * (Q.r - 0.015), yb + Q.h + Math.sin(g) * (Q.r - 0.015), t); A.quad(c(a, -0.06), c(a, 0.06), c(b, 0.06), c(b, -0.06), C.lampCream); } A.tag(MAT.card);
      hip(A, Q.x, yb + wH, Q.z, wW - 0.1, 0.7, 0.42, 0.22, 0.55, wW / 2 - 0.5, AZ, { soffit: W, pitch: 0.4, amp: 0.05 }); for (const s of [-1, 1]) for (const e of [-1, 1]) flower(A, fp(q, e * 1.32, yb + 3.55, s * 0.26), [0, 0, s], 0.5, AZ, 8, G); }
    // ---- the covered walk to the altar's rim
    { const x0 = PW + 0.15, x1 = 7.9, z0 = -0.2, hw = 1.0, hp = 2.7, n = 3, cx = (x0 + x1) / 2; A.box(cx, base + 0.03, z0, x1 - x0 + 0.4, 0.14, hw * 2 + 0.5, W); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; for (const s of [-1, 1]) A.tube([x, base, z0 + s * hw], [x, base + hp, z0 + s * hw], 0.12, 0.1, 6, W, { col2: S }); }
      for (const s of [-1, 1]) { A.box(cx, base + hp - 0.08, z0 + s * hw, x1 - x0 + 0.3, 0.2, 0.18, AZ); rail(A, [x0, base + 0.1, z0 + s * hw], [x1, base + 0.1, z0 + s * hw], 0.5, 7, 7, 0.34); } gable(A, cx, base + hp, z0, x1 - x0 + 0.4, hw * 2, 0.5, 0.25, 0.8, AZ, W, { flower: G }); A.cool = true; for (const f of [-0.5, 0.5]) lantern(A, cx + f * 1.7, base + 2.05, z0, 0.24, 0.42, 0, C.lampCream, 1, base + hp, 1.6); A.cool = false; }
    return A.out();
  }, lights: () => [[0, HD.base + 2.4, -0.4, 10, 'paper']], alwaysLit: true, foot: 6, blob: 0, far: 1400,
});
P.MHALL = HD;

// ================================================================== mstep · mtoro: a path of cut rounds, low lamps beside it
P.register('mstep', { build(p) { const A = Acc(), v = (p.v | 0) % 5, Sh = PK.shape; for (let i = 0; i < 5; i++) { const s = 1.0 + 0.4 * h2(i, v, 1), z = i * 0.78, x = (h2(i, v, 2) - 0.5) * 0.35 + Math.sin(i * 0.9 + v) * 0.18, a = h2(i, v, 3) * TAU; PK.cut(A.sheet(), [Sh.scallop(8, 0.12, 2), Sh.plum(), Sh.scallop(6, 0.1, 3)][(i + v) % 3], PK.place([x, 0.09, z], [Math.sin(a), 0, Math.cos(a)], [0, 1, 0], s), [W, PALE, S][(i + v) % 3], { edge: 0, thick: 0.12, ao: 0.98 }); } return A.out(); },
  variant: (p) => (p.v | 0) % 5, foot: 1.2, blob: 1.6, blobK: 0.3, far: 220 });
P.register('mtoro', { build(p) { const A = Acc(), v = (p.v | 0) % 5, legs = v % 2 ? 3 : 4, h = [0.55, 0.62, 0.5, 0.68, 0.58][v], r = 0.24; for (let i = 0; i < legs; i++) { const a = i / legs * TAU + 0.3; A.tube([Math.cos(a) * 0.3, -0.1, Math.sin(a) * 0.3], [Math.cos(a) * 0.2, h, Math.sin(a) * 0.2], 0.06, 0.06, 5, W, { col2: S }); } A.rings(0, h, 0, [[0.34, 0], [0.34, 0.07], [0, 0.07]], 6, S); A.tag(MAT.lattice, 1, 0.9); for (let i = 0; i < 6; i++) { const q = (k, y) => [Math.cos(k / 6 * TAU) * r, h + y, Math.sin(k / 6 * TAU) * r]; pane(A, q(i + 1, 0.07), q(i, 0.07), q(i, 0.36), q(i + 1, 0.36), 1, 2, [1, 2, 0][v % 3], 3); } A.tag(MAT.card); umbrella(A, 0, h + 0.68, 0, [0.62, 0.7, 0.55, 0.66, 0.6][v], 0.3, v % 2 ? AZ : W, v % 2 ? PALE : IA, { n: 8 }); octa(A, 0, h + 0.74, 0, 0.09, 0.12, G); return A.out(); },
  variant: (p) => (p.v | 0) % 5, lights: () => [], foot: 0.4, blob: 0.7, far: 260 });

// ================================================================== mmortar · mherbs
P.register('mmortar', { build() { const A = Acc(); A.tag(MAT.print, 0, 6); A.rings(0, 0, 0, [[0.58, -0.2], [0.58, 0.1], [0.36, 0.26], [0.36, 0.42], [0.6, 0.78]], 8, (j, i) => (i & 1 ? PALE : W)); A.tag(MAT.card); A.rings(0, 0, 0, [[0.6, 0.78], [0.47, 0.8], [0.36, 0.56], [0, 0.54]], 8, (j) => (j === 0 ? RIM : IA)); A.tube([0, 0.55, 0], [0.5, 1.85, 0.12], 0.075, 0.075, 6, G, { col2: C.goldD, both: true }); A.tube([0.36, 1.48, 0.086], [0.56, 2.0, 0.134], 0.13, 0.13, 6, W, { col2: S, both: true }); for (let i = 0; i < 6; i++) { const a = i * 1.05; PK.leaf(A.sheet(true), [Math.cos(a) * 0.08, 0.58, Math.sin(a) * 0.08], [Math.cos(a) * 0.24, 0.16, Math.sin(a) * 0.24], [0, 1, 0], 0.14, 0.4, i & 1 ? C.leafA : C.leafB); } return A.out(); }, foot: 0.6, blob: 1.0, far: 260 });
P.register('mherbs', { build() { const A = Acc(), Rr = 2.0, kz = 0.8;
  for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; A.box(Math.cos(a) * Rr, 0.1, Math.sin(a) * Rr * kz, 0.16, 0.34, 0.5, i & 1 ? W : PALE, -a); } { const n = 22; for (let i = 0; i < n; i++) { const q = (k) => [Math.cos(k / n * TAU) * (Rr - 0.06), 0.1, Math.sin(k / n * TAU) * (Rr - 0.06) * kz]; A.tri([0, 0.12, 0], q(i + 1), q(i), i & 1 ? C.mauve : mixc(C.mauve, C.rose, 0.5)); } }
  const o = A.sheet(true); let k = 0; for (let row = -2; row <= 2; row++) for (let c = -3; c <= 3; c++) { const x = c * 0.5 + (row & 1) * 0.25, z = row * 0.44; if ((x * x) / (Rr * Rr) + (z * z) / (Rr * Rr * 0.64) > 0.62) continue; const kd = ((row * 7 + c * 3 + 11) * 2654435761 >>> 0) % 5, g = [C.leafA, C.leafB, C.jade, C.lime, C.aqua][kd]; k++;
    if (kd === 0) ball(A, x, 0.24, z, 0.17, [g, C.leafB, mixc(g, W, 0.3)], k); else if (kd === 3) { for (let i = 0; i < 3; i++) A.tube([x + (i - 1) * 0.09, 0.1, z], [x + (i - 1) * 0.14, 0.52 - 0.06 * i, z + 0.05 * (i - 1)], 0.02, 0.012, 4, g); for (let i = 0; i < 3; i++) PK.flower(o, [x + (i - 1) * 0.14, 0.53 - 0.06 * i, z + 0.05 * (i - 1)], [0, 1, 0.3], 0.1, 5, 0.4, [C.lampCream, C.lilac, C.lampGold][i], G); }
    else { for (let i = 0; i < 6; i++) { const a = i * 1.05 + k, e = kd === 2 ? 0.34 : 0.2; PK.leaf(o, [x, 0.1, z], [Math.cos(a) * 0.17, e, Math.sin(a) * 0.17], [Math.cos(a), 0.5, Math.sin(a)], 0.1, 0.4, i & 1 ? g : mixc(g, W, 0.25)); } if (kd === 4) PK.flower(o, [x, 0.4, z], [0, 1, 0.2], 0.13, 6, 0.3, C.lilac, G); } }
  return A.out(); }, foot: 2.0, blob: 2.4, blobK: 0.35, far: 160 });

// ================================================================== mlamp: five lamps on posts, their ribbons rise
P.register('mlamp', { build(p) {
  const A = Acc(), v = (p.v | 0) % 5, H = [1.5, 1.9, 1.25, 2.2, 1.7][v], f = [0, 2, 4, 1, 5][v], c = [C.lampCream, C.iceA, C.lampLilac, C.lampCream, C.lampGold][v], h = [0.46, 0.52, 0.5, 0.66, 0.5][v], yl = H + 0.12 + h / 2;
  A.rings(0, 0, 0, [[0.28, -0.2], [0.28, 0.1], [0.14, 0.2], [0, 0.2]], 6, (j) => (j === 1 ? RIM : S)); A.tube([0, 0.18, 0], [0, H, 0], 0.075, 0.055, 6, W, { col2: PALE }); A.tube([0, H * 0.62, 0], [0, H * 0.62 + 0.08, 0], 0.1, 0.1, 6, G, { both: true }); PK.rosette(A.sheet(true), [0, H + 0.02, 0], [0.24, 0.24], 7, 0.02, 0.02, AZ, { edge: 0.5 });
  A.cool = true; lantern(A, 0, yl, 0, 0.27, h, f, c, 1, undefined, 2.0); A.cool = false;
  for (let i = 0; i < 2 + (v & 1); i++) { const a = i * 2.3 + v, L = 0.8 + 0.4 * h2(i, v, 4), y0 = yl + h * 0.5, cc = [IA, C.lampCream, C.lilac][i % 3], dx = -Math.sin(a) * 0.045, dz = Math.cos(a) * 0.045, q = (t) => [Math.cos(a) * (0.05 + 0.26 * t) + 0.05 * Math.sin(t * 5), y0 + t * L, Math.sin(a) * (0.05 + 0.26 * t)]; A.tag(MAT.cloth, 0, 0, 0.06); for (let j = 0; j < 4; j++) { const u = q(j / 4), w = q((j + 1) / 4); A.quad2([u[0] - dx, u[1], u[2] - dz], [u[0] + dx, u[1], u[2] + dz], [w[0] + dx, w[1], w[2] + dz], [w[0] - dx, w[1], w[2] - dz], cc, mixc(cc, W, 0.4)); } A.tag(MAT.card); }
  return A.out(); }, variant: (p) => (p.v | 0) % 5, lights: (p) => (p.light ? [[0, 1.75, 0, 7, 'paper']] : []), foot: 0.2, blob: 0.55, far: 520 });
void rim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
