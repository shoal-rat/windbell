/* Prop kinds of the far east (owner town, round 8a: card models): 镜原 mirror · 霜晶原 frost. Registry: docs/api/props.md.
   storii (the lake gates: coral card and white, standing in the film of water, 5 individuals) · saltrock (cut blocks and crusts of
   white card, 6) · floatlamp (a lamp on a folded raft, 5) · icecrystal (clusters of six-sided folded prisms of tracing paper, 6) ·
   icicle (a fringe of folded spikes under a rim, 6) · saltdrip (the same fringe in salt white). */
(function (root) {
'use strict';
const WB = root.WB, P = WB.props, K = P && P.card;
if (!K) return;
const MAT = P.MAT, { C, Acc, RIM, rim, mixc, mulc, h2, TAU, PK, octa, thread, zig, sweep, LAMPS, lantern, rail, flower } = K;

// ================================================================== storii: the lake gates
// 0 whole · 1 the cap torn off at one end · 2 short, old, thick · 3 leaning, a rope between the posts · 4 tall, slim, three beams
P.register('storii', {
  build(p) {
    const A = Acc(), v = (p.v | 0) % 5, H = [4.4, 4.2, 3.6, 4.1, 5.0][v], half = [1.75, 1.7, 1.55, 1.65, 1.85][v], pr = [0.27, 0.27, 0.34, 0.27, 0.23][v], lean = v === 3 ? 0.05 : 0, co = C.coral, co2 = C.coralD, wh = C.white, yaw = (y) => lean * y;
    for (const s of [-1, 1]) {
      const x = s * half, tilt = -s * 0.035, at = (y) => [x + (tilt + lean) * y, y, 0];
      A.rings(x, 0, 0, [[pr * 1.9, -0.4], [pr * 1.9, 0.1], [pr * 1.35, 0.24], [0, 0.24]], 8, (j, i) => (j === 1 ? RIM : i & 1 ? C.mist : wh));
      const B = [[0.2, 0.75, wh], [0.75, 0.86, C.gold], [0.86, H * 0.5, co], [H * 0.5, H * 0.5 + 0.12, wh], [H * 0.5 + 0.12, H, co]]; for (const [a, b, c] of B) A.tube(at(a), at(b), pr * (c === co ? 1 : 1.1) * (1 - a / H * 0.12), pr * (c === co ? 1 : 1.1) * (1 - b / H * 0.12), 8, c, { col2: c === co ? co2 : mulc(c, 0.92), open: c === co, both: c !== co });
    }
    const L = half + 1.05, lift = 0.32, cx = yaw(H);
    sweep(A, yaw(H * 0.78), 0, half + 0.5, H * 0.78 - 0.14, 0.27, 0.1, 0, 2, co, { n: 2 }); if (v === 4) sweep(A, yaw(H * 0.62), 0, half + 0.24, H * 0.62 - 0.1, 0.18, 0.08, 0, 2, wh, { n: 2 });
    if (v !== 1) { sweep(A, cx, 0, L, H - 0.02, 0.24, 0.17, lift, 2.5, co, { n: 12 }); sweep(A, cx, 0, L + 0.18, H + 0.23, 0.2, 0.26, lift * 1.12, 2.5, wh, { n: 12, cut: 0.14 }); }
    else { const s = L * 0.72; sweep(A, -(L - s) , 0, s, H - 0.02, 0.24, 0.17, 0.1, 2.5, co, { n: 10 }); sweep(A, -(L - s) - 0.06, 0, s, H + 0.23, 0.2, 0.26, 0.12, 2.5, wh, { n: 10, cut: 0.1 });   // torn: the white core shows in a ragged edge, the piece lies at its foot
      const xe = -(L - s) + s; for (let i = 0; i < 4; i++) { const y = H + 0.08 + i * 0.1; A.tri2([xe - 0.02, y - 0.06, 0.17], [xe + 0.14 + 0.1 * (i & 1), y, 0.05 - 0.05 * i], [xe - 0.02, y + 0.06, -0.17], RIM, RIM); } A.box(half + 0.95, 0.16, 0.8, 1.1, 0.24, 0.4, co, 0.5); A.box(half + 0.95, 0.31, 0.8, 1.2, 0.08, 0.5, wh, 0.5); }
    A.box(yaw(H * 0.9), H * 0.89, 0, 0.22, H * 0.2, 0.16, co); flower(A, [yaw(H * 0.9), H * 0.89, 0.09], [0, 0, 1], 0.42, C.gold, 8, wh);
    // hung from the tie beam: a string of white birds (精卫's), or a rope with folded strips
    const y0 = H * 0.78 - 0.16;
    if (v === 3) { const at = (t) => [-half + half * 2 * t + yaw(y0), y0 - 0.5 - 0.3 * 4 * t * (1 - t), 0]; A.tag(MAT.thread); for (let i = 0; i < 14; i++) A.beam(at(i / 14), at((i + 1) / 14), 0.09, 0.09, i & 1 ? wh : C.thread); for (const t of [0.3, 0.7]) zig(A, [at(t)[0], at(t)[1] - 0.04, 0], [0, 0, 1], 0.6, 0.16); }
    else for (let i = 0; i < 5; i++) { const x = (i - 2) * half * 0.36 + yaw(y0), l = 0.45 + 0.3 * h2(i, v, 5), q = [x, y0 - l, 0], w = i & 1 ? wh : C.aqua; A.tag(MAT.thread, 0, 0, 0, y0); thread(A, [x, y0, 0], q, 0.018); A.tag(MAT.cloth, 0, 0, 0, y0); A.tri2([x, q[1] + 0.02, 0.16], [x - 0.26, q[1] + 0.12, -0.02], [x, q[1], -0.1], w, C.mist); A.tri2([x, q[1] + 0.02, 0.16], [x, q[1], -0.1], [x + 0.26, q[1] + 0.12, -0.02], mulc(w, 0.94), C.mist); A.tri2([x - 0.06, q[1] + 0.03, -0.24], [x, q[1], -0.08], [x + 0.06, q[1] + 0.03, -0.24], w, w); A.tag(MAT.card); }
    for (const s of [-1, 1]) lantern(A, s * (half + 0.42) + yaw(y0), y0 - 0.56, 0, 0.2, 0.4, s > 0 ? 0 : 1, s > 0 ? C.lampOrange : C.lampCream, 1, y0, 2.2);   // two lamps outside the posts: the way through stays free
    return A.out();
  }, variant: (p) => (p.v | 0) % 5, lights: (p) => [[0, [4.4, 4.2, 3.6, 4.1, 5.0][(p.v | 0) % 5] * 0.66, 0.5, 9, 'paper']], alwaysLit: true, foot: 0, blob: 0, far: 700, shadowMax: 9,
});

// ================================================================== moonbridge: a humpbacked bridge of tracing paper over the ice lake, built like a
// lantern: pleated sheets over ribs, the light inside; its round openings close to full moons in the water (local x along it, y 0 = the ice)
/** A six-armed snow crystal cut from one sheet, hung at (x, y, z), its plane along x. */
function flake(A, x, y, z, r, c, c2) {
  const w = r * 0.07, bar = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d * w, (b[0] - a[0]) / d * w]; A.quad2([x + a[0] - n[0], y + a[1] - n[1], z], [x + b[0] - n[0], y + b[1] - n[1], z], [x + b[0] + n[0], y + b[1] + n[1], z], [x + a[0] + n[0], y + a[1] + n[1], z], c, c2); };
  for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + i / 6 * TAU, p = (k, da) => [Math.cos(a + (da || 0)) * r * k, Math.sin(a + (da || 0)) * r * k]; bar([0, 0], p(1)); for (const [k, l] of [[0.42, 0.3], [0.68, 0.24]]) for (const s of [-1, 1]) { const q = p(k), e = a + s * 1.0472; bar(q, [q[0] + Math.cos(e) * r * l, q[1] + Math.sin(e) * r * l]); } }
  flower(A, [x, y, z + 0.02], [0, 0, 1], r * 0.42, c2, 6, c); flower(A, [x, y, z - 0.02], [0, 0, -1], r * 0.42, c2, 6, c);
}
P.register('moonbridge', {
  build(p) {
    const A = Acc(), L = p.L || 61, R = 14.2, W = 2.2, S = 19, top = (s) => 0.3 + 16.4 * Math.exp(-((s / 30) ** 2)), SH = [mixc(C.iceA, C.white, 0.2), C.white, mixc(C.iceA, C.iceB, 0.35), C.white], V = [];
    const sheet = (a, b, c, d, k, e0, e1) => { for (const sg of [1, -1]) { const q = [a, b, c, d].map((v, j) => { A.em((j < 2 ? e0 : e1) * (k & 1 ? 0.82 : 1)); return A.v(v[0], v[1], sg * (W + v[2]), k & 1 ? 0.16 : -0.16, 0, sg, SH[k & 3], 0.25); }); if (sg > 0) A.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else A.I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } };
    // the fan round the great moon, then upright pleats down both tails, cut by two smaller moons each side
    A.tag(MAT.moonlamp, 1, 0.8); const n = 26, z = (i) => (i & 1 ? 0.16 : 0);
    for (let i = 0; i < n; i++) { const f = (j, o) => { const a = Math.PI * j / n, s = Math.cos(a) * (o ? S : R); return [s, o ? top(s) : Math.sin(a) * R, z(j)]; }; sheet(f(i + 1), f(i), f(i, 1), f(i + 1, 1), i, 1.0, 0.3); }
    const holes = [[27, 4.2, 8], [38.5, 2.1, 6]], brk = [R, S, 21]; for (const [c, r, m] of holes) { for (let i = 0; i <= m; i++) brk.push(c - Math.cos(Math.PI * i / m) * r); if (c < 30) brk.push(33, 35); } brk.push(43, 46, 50, 55, L);
    for (const sx of [-1, 1]) for (let i = 0; i + 1 < brk.length; i++) { const a = brk[i], b = brk[i + 1], m = (a + b) / 2, h = holes.find((q) => Math.abs(m - q[0]) < q[1]), lo = (s) => (h ? Math.sqrt(Math.max(0, h[1] * h[1] - (s - h[0]) ** 2)) : -0.5), hi = (s) => (m < S ? top(S) * (s - R) / (S - R) : top(s));
      const q = (s, y, k) => [sx * s, y, z(k + 1)], v = [q(a, lo(a), i), q(b, lo(b), i + 1), q(b, hi(b), i + 1), q(a, hi(a), i)]; if (sx > 0) sheet(v[0], v[1], v[2], v[3], i, 0.75, 0.3); else sheet(v[1], v[0], v[3], v[2], i, 0.75, 0.3); }
    // round every opening: a white ring pasted on both sheets, the lit under-side between them
    for (const [c, r, m, w] of [[0, R, 26, 0.55], ...[-1, 1].flatMap((s) => holes.map((h) => [s * h[0], h[1], 10, 0.3]))]) for (let i = 0; i < m; i++) {
      const q = (j, k, zz) => [c + Math.cos(Math.PI * j / m) * (r + k), Math.max(-0.4, Math.sin(Math.PI * j / m) * (r + k)), zz];
      A.tag(MAT.card); A.quad(q(i + 1, 0, W + 0.2), q(i, 0, W + 0.2), q(i, w, W + 0.2), q(i + 1, w, W + 0.2), i & 1 ? C.white : C.silver); A.quad(q(i, 0, -W - 0.2), q(i + 1, 0, -W - 0.2), q(i + 1, w, -W - 0.2), q(i, w, -W - 0.2), i & 1 ? C.white : C.silver);
      A.tag(MAT.moonlamp, 1, 1.5); const u = [q(i, 0, W + 0.2), q(i + 1, 0, W + 0.2), q(i + 1, 0, -W - 0.2), q(i, 0, -W - 0.2)], a = Math.PI * (i + 0.5) / m, id = u.map((v) => A.v(v[0], v[1], v[2], -Math.cos(a), -Math.sin(a), 0, C.iceA, 0.25)); A.I.push(id[0], id[1], id[2], id[0], id[2], id[3]); }
    // the deck: strips laid across, a printed band and a pale lip along both edges
    A.tag(MAT.card); const N = 44, at = (i) => -L + 2 * L * i / N;
    for (let i = 0; i < N; i++) { const a = at(i), b = at(i + 1), ya = top(a) + 0.1, yb = top(b) + 0.1, w = W + 0.45; A.quad([a, ya, w], [b, yb, w], [b, yb, -w], [a, ya, -w], [C.white, C.iceA, C.silver][i % 3]);
      A.tag(MAT.print, 0, 6 + (i >> 2) % 5); for (const s of [1, -1]) { const e = [[a, ya - 0.55, s * w], [b, yb - 0.55, s * w], [b, yb, s * w], [a, ya, s * w]]; A.quad2(...(s > 0 ? e : [e[1], e[0], e[3], e[2]]), i & 1 ? C.azure : mixc(C.azure, C.iceB, 0.4), C.iceB); } A.tag(MAT.card); }
    // rails: folded posts with amber buds, open lozenges between them; paper lamps at the ends, at the shoulders and on the crown
    const np = 27, ps = (i) => -L + 0.6 + (2 * L - 1.2) * i / (np - 1);
    for (const s of [1, -1]) for (let i = 0; i < np; i++) { const x = ps(i), y = top(x), zz = s * (W + 0.25), tall = i % 6 === 1; A.tube([x, y, zz], [x, y + (tall ? 2.3 : 1.15), zz], 0.1, 0.085, 6, tall ? C.azure : C.white, { col2: tall ? C.azureD : C.silver });
      if (!tall) octa(A, x, y + 1.3, zz, 0.15, 0.2, C.amber); else { A.beam([x, y + 2.25, zz], [x, y + 2.25, zz + s * 0.75], 0.08, 0.08, C.azure); lantern(A, x, y + 1.7, zz + s * 0.65, 0.27, 0.56, 1, C.lampGold, 1, y + 2.22, 3); }
      if (i + 1 < np) { const x1 = ps(i + 1), y1 = top(x1); rail(A, [x, y + 0.12, zz], [x1, y1 + 0.12, zz], 0.72, 6, 7, 0.5); A.beam([x, y + 1.0, zz], [x1, y1 + 1.0, zz], 0.13, 0.1, C.white); } }
    // in the great moon hangs a mobile of snow crystals on red thread
    for (const [x, l, r] of [[0, 4.6, 1.9], [-5.2, 3.4, 1.05], [5.0, 4.4, 1.2]]) { const y0 = Math.sqrt(R * R - x * x), y = y0 - l; A.tag(MAT.thread, 0, 0, 0, y0); thread(A, [x, y0, 0], [x, y + r, 0], 0.05); octa(A, x, y + r + 0.3, 0, 0.16, 0.22, C.gold); A.tag(MAT.cloth, 0, 0, 0, y0); flake(A, x, y, 0, r, C.white, C.azure); A.tag(MAT.card); }
    return A.out();
  }, variant: () => 0, lights: () => [[0, 7, 0, 16, 'paper'], [-42, 4, 0, 10, 'paper'], [42, 4, 0, 10, 'paper']], alwaysLit: true, foot: 0, blob: 0, far: 1600, shadowMax: 9,
});

// ================================================================== saltrock: folded blocks
/** A folded boulder: an uneven ring, a smaller one above it, a flat top; every face its own shade. */
function boulder(A, x, y, z, rx, h, rz, n, seed, cols) {
  const at = (k, i) => { const a = (i % n) / n * TAU + h2(seed, i % n, 1) * 0.5, q = (0.78 + 0.34 * h2(seed, i % n, 2 + k)) * [1, 0.94, 0.62][k]; return [x + Math.cos(a) * rx * q, y + [-0.25, h * (0.42 + 0.2 * h2(seed, i % n, 7)), h * (0.86 + 0.14 * h2(seed, i % n, 8))][k], z + Math.sin(a) * rz * q]; }, top = [x, y + h, z];
  for (let i = 0; i < n; i++) { const c = cols[i % cols.length]; for (let k = 0; k < 2; k++) A.quad(at(k, i + 1), at(k, i), at(k + 1, i), at(k + 1, i + 1), k ? mixc(c, RIM, 0.25) : c, k ? null : [0.8, 0.8, 1, 1]); A.tri(top, at(2, i + 1), at(2, i), mixc(cols[(i + 1) % cols.length], RIM, 0.55)); }
}
const SALT = [C.white, C.silver, mixc(C.white, C.mist, 0.6)], ICE = [C.iceA, C.white, C.iceB];
P.register('saltrock', {
  build(p) {
    const A = Acc(), v = (p.v | 0) % 6;
    if (v === 3) for (let i = 0; i < 5; i++) { const row = i < 3 ? 0 : 1, c = [C.white, C.silver, C.mist][i % 3]; A.tag(MAT.print, 0, 6 + i % 5); A.box((i % 3) * 0.62 - 0.6 + row * 0.3, 0.12 + row * 0.3, (h2(i, 3, 9) - 0.5) * 0.12, 0.56, 0.3, 0.44, c, (h2(i, 4, 9) - 0.5) * 0.3); A.tag(MAT.card); }
    else if (v === 0) boulder(A, 0, 0, 0, 1.3, 0.34, 1.0, 8, 1, SALT); else if (v === 1) { boulder(A, -0.5, 0, 0, 0.9, 0.38, 0.8, 7, 2, SALT); boulder(A, 0.7, 0, 0.35, 0.68, 0.28, 0.6, 6, 3, SALT); }
    else if (v === 2) { boulder(A, 0, 0, 0, 1.05, 0.85, 0.95, 8, 4, SALT); boulder(A, 0.9, 0, 0.5, 0.4, 0.3, 0.4, 5, 5, SALT); } else if (v === 4) for (let i = 0; i < 4; i++) boulder(A, -1.05 + i * 0.7, 0, 0.1 * (i & 1), 0.5, 0.3 + 0.24 * h2(i, 1, 6), 0.42, 6, 6 + i, SALT);
    else { boulder(A, 0, 0, 0, 0.6, 1.4, 0.55, 6, 11, SALT); boulder(A, 0.55, 0, 0.3, 0.36, 0.5, 0.34, 5, 12, SALT); }
    return A.out();
  }, variant: (p) => (p.v | 0) % 6, foot: 0.9, blob: 0, far: 380,
});

// ================================================================== floatlamp: a lamp on a folded raft
P.register('floatlamp', {
  build(p) {
    const A = Acc(), v = (p.v | 0) % 5, c = [C.lampRose, C.lampCream, C.lampOrange, C.lampGold, C.lampLilac][v], w = 0.36, r = [C.leafB, C.white, C.coral, C.aqua, C.leafA][v];
    if (v === 0 || v === 4) { PK.rosette(A.sheet(true), [0, 0.05, 0], [0.55, 0.55], 9, 0.025, 0.03, r, { edge: 0.4 }); lantern(A, 0, 0.32, 0, 0.36, 0.5, 4, c, 1, undefined, 2.6); }
    else { for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.785, b = a + TAU / 4, q = (g, s, y) => [Math.cos(g) * s, y, Math.sin(g) * s]; A.quad2(q(b, w, 0.02), q(a, w, 0.02), q(a, w * 1.5, 0.2), q(b, w * 1.5, 0.2), i & 1 ? r : mulc(r, 0.92), RIM); } A.box(0, 0.03, 0, w * 1.4, 0.03, w * 1.4, C.cream); lantern(A, 0, 0.36, 0, 0.23, 0.44, [0, 0, 2, 1][v], c, 1, undefined, 2.4); }
    return A.out();
  }, variant: (p) => (p.v | 0) % 5, lights: () => [[0, 0.32, 0, 6.5, 'paper']], foot: 0, blob: 0, far: 400,
});

// ================================================================== icecrystal: six-sided prisms of tracing paper round a tall one, a faint light low inside
P.register('icecrystal', {
  build(p) {
    const A = Acc(), v = (p.v | 0) % 6, n = [3, 5, 7, 4, 6, 9][v], tall = [1.6, 2.2, 1.4, 2.8, 1.9, 1.2][v], s = 900 + v * 17;
    for (let i = 0; i < n; i++) {
      const main = i === 0, L = main ? tall : tall * (0.35 + 0.5 * h2(i, s, 1)), r = (main ? 0.2 : 0.1 + 0.08 * h2(i, s, 2)) * (0.7 + 0.25 * tall), a = (i + h2(i, s, 3) * 0.6) * 2.4, tl = main ? 0.06 : 0.25 + 0.5 * h2(i, s, 4), off = main ? 0 : 0.14 + 0.22 * h2(i, s, 5), d = [Math.cos(a) * Math.sin(tl), Math.cos(tl), Math.sin(a) * Math.sin(tl)], b = [Math.cos(a) * off, 0, Math.sin(a) * off], at = (t) => [b[0] + d[0] * L * t, b[1] + d[1] * L * t, b[2] + d[2] * L * t], c1 = ICE[i % 3], c2 = ICE[(i + 1) % 3];
      A.tag(MAT.card, 2, 0.5); A.tube(at(-0.2), at(0.3), r, r, 6, c1, { col2: c2, open: true }); A.tag(MAT.card, 2, 0.22); A.tube(at(0.3), at(0.76), r, r, 6, c1, { col2: c2, open: true }); A.tag(MAT.card, 2, 0.1); A.tube(at(0.76), at(1), r, r * 0.05, 6, mixc(c1, RIM, 0.5), { col2: mixc(c2, RIM, 0.35), open: true });
    }
    return A.out();
  }, variant: (p) => (p.v | 0) % 6, flags: () => 2, foot: 0.35, blob: 0.9, blobK: 0.35, far: 420,
});

// ================================================================== icicle · saltdrip: a fringe of folded spikes under a lip
function fringe(v, salt) {
  const A = Acc(), n = 9 + 2 * v, span = 1.5 + 0.45 * v, s = (salt ? 1300 : 1100) + v * 13, Lm = (1.4 + 0.5 * v) * (0.8 + 0.4 * h2(1, s, 1)), ph = h2(2, s, 1) * TAU, pal = salt ? SALT : ICE;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), x = (u - 0.5) * span + (h2(i, s, 2) - 0.5) * 0.1, z = (h2(i, s, 3) - 0.5) * 0.3, L = Math.max(0.3, Lm * Math.max(0.14, 0.5 + 0.35 * Math.sin(u * 3.3 + ph) + 0.25 * Math.sin(u * 8.1 + ph * 2)) * (0.5 + 0.7 * h2(i, s, 4))), r = 0.05 + 0.045 * L, c = pal[i % 3];
    A.tube([x, 0.08, z], [x, -L * 0.45, z], r, r * 0.72, 4, c, { col2: mulc(c, 0.9), open: true, spin: i }); A.tube([x, -L * 0.45, z], [x, -L, z], r * 0.72, 0.004, 4, mixc(c, RIM, 0.4), { col2: c, open: true, spin: i });
  }
  A.box(0, 0.1, 0, span + 0.3, 0.12, 0.5, salt ? C.silver : C.white); return A.out();
}
P.register('icicle', { build: (p) => fringe((p.v | 0) % 6, false), variant: (p) => (p.v | 0) % 6, foot: 0, blob: 0, far: 300, shadowMax: 1 });
P.register('saltdrip', { build: (p) => fringe((p.v | 0) % 6, true), variant: (p) => (p.v | 0) % 6, foot: 0, blob: 0, far: 380, shadowMax: 1 });
void rim; void octa; void LAMPS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
