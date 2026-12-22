/* 旅人 — the player: a wind-bell courier who folds paper (docs/api/actors.md). She is seen from behind most of the time, so she is designed from the back:
   a wide pale hat with a bite torn out of its brim and a patch of blue letter paper, a long vermilion ribbon · a white coat that is a letter: its indigo shoulder flap closes with
   a vermilion seal, one tail long and one short, a hemp-leaf border at the hem, vermilion inside · sleeves pleated like folding fans that open into wings · a satchel of
   letters on her right hip with one slip always sticking out, a small gold wind bell at the left · two scarf strips folded like an accordion that draw out behind her at speed.
   Everything between the poses is a spring: she arrives a little too far and settles, like stiff paper. The papers of the coat change (WB.actors.dress). Owner: cast. */
(function (root) {
'use strict';
const WB = root.WB, CK = WB.charkit;
const { sstep, clamp } = CK.math;
const TAU = Math.PI * 2, PI = Math.PI, NB = CK.NBODY;
const lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => a - Math.round(a / TAU) * TAU;
const _c = new Float64Array(3);
// prints, one unit across, +y up
const BELL = [[-0.5, -0.4], [-0.4, -0.18], [-0.36, 0.12], [-0.2, 0.38], [0, 0.46], [0.2, 0.38], [0.36, 0.12], [0.4, -0.18], [0.5, -0.4], [0.24, -0.34], [0, -0.44], [-0.24, -0.34]];
const SPARK = [[0, 0.5], [0.1, 0.1], [0.5, 0], [0.1, -0.1], [0, -0.5], [-0.1, -0.1], [-0.5, 0], [-0.1, 0.1]];

// ------------------------------------------------------------------ what is printed on the paper of the coat (WB.quest.PAPERS[].motif)
const SH = WB.paperkit && WB.paperkit.shape, sh = (k, ...a) => (SH && SH[k] ? SH[k](...a) : SPARK);
const HARE = [[0, -0.42], [0.3, -0.32], [0.38, -0.06], [0.26, 0.12], [0.3, 0.5], [0.16, 0.52], [0.03, 0.16], [-0.03, 0.16], [-0.16, 0.52], [-0.3, 0.5], [-0.26, 0.12], [-0.38, -0.06], [-0.3, -0.32]];
const ARROW = [[0, 0.5], [0.22, 0.12], [0.06, 0.16], [0.06, -0.22], [0.2, -0.36], [0.2, -0.5], [0, -0.34], [-0.2, -0.5], [-0.2, -0.36], [-0.06, -0.22], [-0.06, 0.16], [-0.22, 0.12]];
const FLAME = [[0, -0.5], [0.26, -0.36], [0.32, -0.08], [0.18, 0.16], [0.14, 0.02], [0.02, 0.5], [-0.2, 0.18], [-0.34, -0.1], [-0.26, -0.36]], LAMP = [[0, -0.42], [0.2, -0.38], [0.36, -0.12], [0.36, 0.12], [0.2, 0.38], [0, 0.42], [-0.2, 0.38], [-0.36, 0.12], [-0.36, -0.12], [-0.2, -0.38]];
const STONE = [[0.44, -0.12], [0.3, 0.3], [-0.12, 0.38], [-0.46, 0.08], [-0.3, -0.32], [0.14, -0.36]], RECT = [[-0.32, -0.44], [0.32, -0.44], [0.32, 0.44], [-0.32, 0.44]], WIDE = [[-0.5, -0.3], [0.5, -0.3], [0.5, 0.3], [-0.5, 0.3]];
const one = (o, size, ink, o2, ink2, k2, rot) => (D, c, p, i) => { const a = (rot || 0) * (i & 1 ? 1 : -1); D.stamp(c[ink], o, p, size, a, 1); if (o2) D.stamp(c[ink2], o2, p, size * k2, a, 1); };
const PRINT = {
  bell: one(BELL, 0.066, 'print'), leaf: one(sh('maple5'), 0.092, 'print', null, '', 0, 0.5), snow: one(sh('star', 6, 0.3), 0.092, 'print', sh('star', 6, 0.5), 'cape', 0.36), hare: one(HARE, 0.09, 'print'), flower: one(sh('sakura'), 0.09, 'print', sh('scallop', 5, 0.2, 2), 'red', 0.3, 0.4), arrow: one(ARROW, 0.11, 'print', null, '', 0, 0.35),
  lamp: one(LAMP, 0.09, 'red', RECT, 'print', 0.4), card: one(RECT, 0.092, 'print', sh('star', 5, 0.45), 'red', 0.42, 0.3), letter: (D, c, p, i) => { D.stamp(c.red, WIDE, p, 0.1, 0.2, 1); D.ink(c.cape, [[p[0] - 0.036, p[1] + 0.012], [p[0] + 0.004, p[1] - 0.006], [p[0] + 0.036, p[1] + 0.026]], 0.008, 0); },
  cloud: one(sh('cloud', 3, 0.5, 2, 12), 0.11, 'print'), fire: one(FLAME, 0.1, 'print', FLAME, 'red', 0.5), sea: one(STONE, 0.07, 'print', null, '', 0, 0.7), six: one(sh('star', 6, 0.55), 0.09, 'print', sh('star', 6, 0.55), 'cape', 0.5), sun: one(sh('pinked', 9, 0.3), 0.1, 'print', sh('scallop', 6, 0.05, 1), 'red', 0.55),
  moon: (D, c, p, i) => { D.disc(c.red, p, 0.04, undefined, 1); if (i % 3) D.disc(c.cape, [p[0] + (i % 3 - 1.5) * 0.05, p[1] + 0.006], 0.036, undefined, 1); }, wave: (D, c, p) => { for (const [r, k] of [[0.05, 'print'], [0.037, 'cape'], [0.024, 'print'], [0.011, 'cape']]) D.disc(c[k], p, r, undefined, 1); },
  twig: (D, c, p, i) => { const m = i & 1 ? 1 : -1; D.ink(c.print, [[p[0] - 0.03 * m, p[1] - 0.05], [p[0], p[1]], [p[0] + 0.034 * m, p[1] + 0.05]], 0.009, 0); for (const [x, y, a] of [[0.028, -0.012, -1.2], [-0.024, 0.016, 0.8], [0.05, 0.045, -0.9]]) D.stamp(c.red, sh('leaf', 0.5), [p[0] + x * m, p[1] + y], 0.046, a * m, 1); },
  wind: (D, c, p, i) => { const L = []; for (let k = 0; k <= 7; k++) { const a = k / 7 * 5 - 0.6, r = 0.01 + 0.0065 * k; L.push([p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r]); } L.push([p[0] - 0.075, p[1] - 0.045]); D.ink(c.print, L, 0.011, 0); }, vine: (D, c, p, i) => { D.ink(c.print, [[p[0] - 0.02, p[1] - 0.085], [p[0] + 0.02, p[1] - 0.03], [p[0] - 0.018, p[1] + 0.03], [p[0] + 0.02, p[1] + 0.085]], 0.01, 0); D.stamp(c.red, sh('leaf', 0.6), [p[0] + 0.04, p[1] - 0.02], 0.05, -1.1, 1); D.stamp(c.red, sh('leaf', 0.6), [p[0] - 0.038, p[1] + 0.04], 0.05, 1.1, 1); },
  winds: (D, c, p, i) => { const a = i * 0.9; D.stamp(c[i % 3 === 1 ? 'red' : 'print'], sh('leaf', 0.5), p, 0.075, a, 1); D.stamp(c[i % 3 ? 'print' : 'red'], sh('leaf', 0.5), [p[0] + 0.035, p[1] + 0.03], 0.05, a + 1.2, 1); },
};
const T2 = [0.24, 0.5, 0.7];
/** The prints of the coat's tails: one to a fold, the rows set off; check and line run round the coat. */
const printCoat = (D, c, P, dirs, motif) => {
  if (motif === 'check') { for (const i of dirs) { for (const [a, b] of [[0.2, 0.25], [0.52, 0.57]]) D.quad(P.at(i, 0, a), P.at(i, 0, b), P.at(i, 1, b), P.at(i, 1, a), c.print, 1); for (const u of [0.3]) for (let k = 0; k < 2; k++) D.quad(P.at(i, u, k * 0.38), P.at(i, u, (k + 1) * 0.38), P.at(i, u + 0.1, (k + 1) * 0.38), P.at(i, u + 0.1, k * 0.38), c.print, 1); } return; }
  if (motif === 'line') { for (const i of dirs) { const a = 0.36 + 0.045 * Math.sin(i * 1.7), b = 0.36 + 0.045 * Math.sin((i + 1) * 1.7); D.quad(P.at(i, 0, a), P.at(i, 0, a + 0.03), P.at(i, 1, b + 0.03), P.at(i, 1, b), c.print, 1); } return; }
  const q = PRINT[motif] || PRINT.bell; for (const i of dirs) for (let r = 0; r < T2.length; r++) if ((i + r) & 1) q(D, c, P.at(i, 0.5, T2[r]), i + r);
};
// ================================================================== the skeleton's extras
const AZ = [40, 90, 135, 180, 225, 270, 320].map((d) => d * PI / 180), LEN = [0.34, 0.37, 0.44, 0.56, 0.68, 0.62, 0.44];   // the coat's tails: chains round her from the right front over the back to the left front (m below the sash)
const R = 0.43, CROWN = 0.15, BITE = -1.83;   // the brim (m), its crown, where the bite is (azimuth round the hat)
const RIM = (() => { const o = [], bite = [[-0.3, 1.01], [-0.2, 0.9], [-0.13, 0.94], [-0.03, 0.74], [0.05, 0.83], [0.12, 0.79], [0.2, 0.93], [0.29, 1.0]]; for (let i = 0; i < 40; i++) { const a = -PI + i / 40 * TAU; if (Math.abs(wrap(a - BITE)) > 0.31) o.push([a, 1 + 0.012 * Math.sin(a * 5 + 1)]); } for (const [d, r] of bite) o.push([BITE + d, r]); return o.sort((p, q) => p[0] - q[0]); })();
const NF = 6;   // pleats of a sleeve
/** The brim folded to a dart (a dive): how far out the sheet reaches at azimuth a. */
const DART = (() => { const T = [0, 1.42], B = [0.98, -0.78], N = [0, -0.42]; return (a) => { a = Math.abs(wrap(a)); const ux = Math.sin(a), uy = Math.cos(a), P = a < Math.atan2(B[0], B[1]) ? T : B, Q = P === T ? B : N, ex = Q[0] - P[0], ey = Q[1] - P[1]; return (P[0] * ey - P[1] * ex) / (ux * ey - uy * ex || 1e-6); }; })();

const hatParts = (D, c, f, z, back) => {
  const a = D.bindOf('hat'), O = D.P('hat', a[0], a[1], a[2]), A = D.P('hat', a[0], a[1] + 0.2, a[2]), ud = D.face('hat', 0, 1, 0), th = Math.atan2(D.face('hat', 1, 0, 0), D.face('hat', 0, 0, 1)), near = D.near;
  let ux = A[0] - O[0], uy = A[1] - O[1]; const l = Math.hypot(ux, uy); if (l < 0.03) { ux = 0; uy = 1; } else { ux /= l; uy /= l; }
  const under = ud < -0.3, m = Math.max(0.2 + 0.07 * back, Math.abs(ud) * 0.97), ct = Math.sqrt(Math.max(0.05, 1 - ud * ud)), at = (x, y) => [O[0] + uy * x + ux * y, O[1] - ux * x + uy * y];
  const dart = f.dart || 0, H = 0.075 * ct * (1 - 0.5 * dart), pt = (az, r) => { if (dart > 0.01) r *= lerp(1, DART(az), dart); return pq(az, r); }, pq = (az, r) => at(-Math.sin(az - th) * r * R, (1 - r) * H - Math.cos(az - th) * m * r * R * (under ? -1 : 1));
  D.z = z; D.begin(); const top = at(0, H), n = RIM.length, B = RIM.map(([q, r]) => pt(q, r)); const paper = under ? c.hat_ : c.hat, fold = under ? c.hat : c.hat_;
  for (let i = 0; i < n; i++) { const p = B[i], q = B[(i + 1) % n]; D.tri(top[0], top[1], p[0], p[1], q[0], q[1], paper); }
  const W = 15; for (let i = 0; i < W; i++) { const s = i / W * TAU, p = pt(s, 0.95), q = pt(s + PI / W * 0.95, 0.95); if (Math.abs(wrap(s + 0.1 - BITE)) < 0.36) { const p2 = pt(s, 0.7), q2 = pt(s + PI / W * 0.95, 0.7); D.tri(top[0], top[1], p2[0], p2[1], q2[0], q2[1], fold, 1); } else D.tri(top[0], top[1], p[0], p[1], q[0], q[1], fold, 1); }
  if (dart > 0.4) { const q = [0.0, 0.7, 1.4, 2.2, 2.6, PI].map((a) => pt(-a, 0.985)); D.poly(under ? c.hat : c.hat_, [top, ...q], 1); } // the far half of the dart lies in shade
  // the line of ink round the brim, and the patch of letter paper that mends it
  if (near) { const L = []; for (let i = 0; i <= 22; i++) { const s = BITE + 0.36 + (TAU - 0.72) * i / 22; L.push(pt(s, 0.9)); } D.ink(c.print, L, 0.011, 0); }
  { const s = 2.5, q = [pt(s - 0.2, 0.6), pt(s + 0.2, 0.58), pt(s + 0.19, 0.93), pt(s - 0.17, 0.95)]; D.poly(c.patch, q, 1); if (near) { D.ink(c.white, [D.lerp(q[0], q[3], 0.12), D.lerp(q[0], q[3], 0.42)], 0.008, 0); D.ink(c.white, [D.lerp(q[0], q[3], 0.6), D.lerp(q[0], q[3], 0.9)], 0.008, 0); D.ink(c.white, [D.lerp(q[1], q[2], 0.12), D.lerp(q[1], q[2], 0.42)], 0.008, 0); D.ink(c.white, [D.lerp(q[1], q[2], 0.6), D.lerp(q[1], q[2], 0.9)], 0.008, 0); } }
  D.end();
  if (!under) { // the crown: a low drum with a flat top, the ribbon round its foot
    D.z = z + 0.004; D.begin(); const y0 = H * 0.62, y1 = y0 + 0.115 * ct, r0 = CROWN, r1 = CROWN * 0.86, C0 = at(0, y0), C1 = at(0, y1);
    { const N = 5, side = [], ring = (q, r, y) => at(-Math.sin(q - th) * r, y - Math.cos(q - th) * m * r); // five folds up to a small flat top
      for (let i = 0; i < N * 2; i++) { const q0 = (i - 0.5) / (N * 2) * TAU, q1 = (i + 0.5) / (N * 2) * TAU, nn = Math.cos((q0 + q1) / 2 - th); if (nn < -0.25 - m * 0.4 && m < 0.75) continue; side.push([nn, q0, q1, i & 1]); }
      side.sort((p, q) => p[0] - q[0]); const y1 = y0 + 0.07 * ct, y2 = y0 + 0.125 * ct; for (const [, q0, q1, odd] of side) { const col = odd ? c.hat_ : c.hat; D.quad(ring(q0, r0, y0), ring(q1, r0, y0), ring(q1, r0 * 0.86, y1), ring(q0, r0 * 0.86, y1), col); D.quad(ring(q0, r0 * 0.86, y1), ring(q1, r0 * 0.86, y1), ring(q1, r0 * 0.36, y2), ring(q0, r0 * 0.36, y2), col); }
      D.disc(c.hat, at(0, y2), r0 * 0.38, r0 * 0.38 * m, 0, uy, -ux); }
    const L = [], full = m > 0.6 ? PI : PI * 0.5; for (let i = 0; i <= 14; i++) { const s = lerp(-full, full, i / 14); L.push(at(Math.sin(s) * r0 * 1.02, y0 + 0.022 * ct - Math.cos(s) * r0 * m * 1.02)); } D.strip(c.red, L, 0.042 + 0.012 * ct, { k: 0, print: 0 });
    D.end();
    // its knot and the long end that falls over the brim
    const rb = D.chain('ribbon'), k0 = pt(2.86, 0.36), k1 = pt(2.8, 0.74), seen = Math.cos(2.8 - th); D.z = seen > -0.15 ? z + 0.006 : z - 0.62; // (from the front it hangs behind her)
   
    if (seen > -0.15) { D.strip(c.red, [k0, k1, rb[0], rb[1], rb[2], rb[3], rb[4]], [0.05, 0.05, 0.045, 0.05, 0.058, 0.062], { cap: 3, k: 2 }); D.begin(); const d = 0.052; D.blob(c.red, [k0, [k0[0] - d, k0[1] + d * 0.75], [k0[0] - d * 1.5, k0[1] + d * 0.1], [k0[0] - d * 0.8, k0[1] - d * 0.35]], 0, 2); D.blob(c.red, [k0, [k0[0] + d, k0[1] + d * 0.75], [k0[0] + d * 1.5, k0[1] + d * 0.1], [k0[0] + d * 0.8, k0[1] - d * 0.35]], 0, 2); D.disc(c.red_, k0, 0.02, undefined, 1); D.end(); }
    else D.strip(c.red, [rb[0], rb[1], rb[2], rb[3], rb[4]], [0.045, 0.05, 0.06], { cap: 3 });
  }
  return { th, m };
};

/** A leg: a wide trouser caught above the calf, a pale gaiter with two cords, a boot with a light sole. */
const leg = (D, c, s, zc) => {
  const h = D.h, A = D.joint('thigh' + s), B = D.joint('shin' + s), C = D.joint('foot' + s), T = D.tailOf('foot' + s), out = D.face('chest', s === 'R' ? 1 : -1, 0, 0), L = D.lerp;
  D.begin(zc - 0.05 + out * 0.03 + Math.max(0, B[2] - zc - 0.15) * 1.2);
  const dx = T[0] - C[0], dy = T[1] - C[1], l = Math.hypot(dx, dy) || 1e-6, len = Math.max(l, 0.036 * h) + 0.03 * h, X = dx / l, Y = dy / l; let nx = -Y, ny = X; const up = (B[0] - C[0]) * nx + (B[1] - C[1]) * ny; if (up < 0) { nx = -nx; ny = -ny; }
  const q = (u, v) => [C[0] + X * u + nx * v, C[1] + Y * u + ny * v];
  D.blob(c.sole, [q(-0.036 * h, -0.004), q(-0.034 * h, -0.036 * h), q(len * 0.55, -0.04 * h), q(len * 1.02, -0.03 * h), q(len * 1.02, -0.004)], 0, 2);
  D.blob(c.shoe, [q(-0.034 * h, 0.034 * h), q(-0.036 * h, -0.022 * h), q(len * 0.55, -0.026 * h), q(len * 1.0, -0.018 * h), q(len * 0.98, 0.014 * h), q(len * 0.42, 0.036 * h)], 0, 2);
  D.strip(c.shoe, [L(B, C, 0.66), L(B, C, 1.02)], [0.07 * h, 0.062 * h], { cap0: 0, k: 0 }); D.strip(c.sock, [L(B, C, 0.6), L(B, C, 0.7)], 0.08 * h, { k: 0 });
  D.strip(c.sock, [L(B, C, 0.2), L(B, C, 0.62)], [0.068 * h, 0.06 * h], { k: 0 });
  if (D.near) for (const t of [0.4, 0.5]) D.strip(c.red, [L(B, C, t), L(B, C, t + 0.035)], 0.064 * h, { k: 0, print: 1 });
  D.strip(c.pants, [A, L(A, B, 0.6), B, L(B, C, 0.26)], [0.098 * h, 0.112 * h, 0.106 * h, 0.076 * h], { cap: 0, k: 2 });
  D.strip(c.pants_, [L(A, B, 0.55), L(B, C, 0.22)], [0.006 * h, 0.018 * h], { print: 1, k: 0 });
  D.end();
};

/** A sleeve pleated like a folding fan between her arm and her flank. w 0 shut … 1 open. */
const fan = (D, c, s, w, outside, z) => {
  const h = D.h, S = D.joint('uarm' + s), C = D.joint('hand' + s), H = D.P('hips', (s === 'R' ? 1 : -1) * 0.09 * h, D.bindOf('hips')[1], 0), Q = D.lerp(S, H, 0.1), L = D.lerp;
  const ax = C[0] - Q[0], ay = C[1] - Q[1], bx = H[0] - Q[0], by = H[1] - Q[1], ra = Math.max(0.2 * h, Math.hypot(ax, ay)), a0 = Math.atan2(ay, ax); let d = wrap(Math.atan2(by, bx) - a0); if (Math.abs(d) < 0.12) return;
  d *= Math.min(1.12, w) * 0.94; if (Math.abs(d) < 0.16) return; const rb = 0.36 * h, E = [];
  for (let i = 0; i <= NF * 2; i++) { const t = i / (NF * 2), a = a0 + d * t, r = lerp(ra * 1.0, rb, t * t * (3 - 2 * t) * 0.85) * (i & 1 ? 0.955 : 1.02); E.push([Q[0] + Math.cos(a) * r, Q[1] + Math.sin(a) * r]); }
  const p0 = outside ? c.cape : c.red, p1 = outside ? c.cape_ : c.red_, b0 = outside ? c.print : c.cape, b1 = outside ? c.print_ : c.cape_, e0 = outside ? c.red : c.cape;
  D.begin(z);
  for (let i = 0; i < NF * 2; i++) D.tri(Q[0], Q[1], E[i][0], E[i][1], E[i + 1][0], E[i + 1][1], i & 1 ? p1 : p0);
  for (let i = 0; i < NF * 2; i++) { const p = E[i], q = E[i + 1]; if (outside) D.quad(L(Q, p, 0.72), L(Q, p, 0.92), L(Q, q, 0.92), L(Q, q, 0.72), i & 1 ? b1 : b0, 1); D.quad(L(Q, p, outside ? 0.955 : 0.93), p, q, L(Q, q, outside ? 0.955 : 0.93), outside ? e0 : i & 1 ? b1 : b0, 1); }
  if (D.near && outside) for (let i = 1; i < NF * 2; i += 2) { const p = L(Q, E[i], 0.835); D.disc(c.cape, p, 0.0199, undefined, 1); D.disc(b0, p, 0.011, undefined, 1); } // rings of water on the border
  D.end();
};

// ================================================================== poses: [pitch, yaw, roll] per joint; lean of the whole body, the sleeves' fans (right, left), the draw of the scarf
const BONES = ['spine', 'chest', 'neck', 'head', 'uarmR', 'farmR', 'handR', 'uarmL', 'farmL', 'handL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL', 'hat'], NBO = BONES.length, X = NBO * 3, NP = X + 4;
const LEAN = X, WR = X + 1, WL = X + 2, EXT = X + 3;
const pose = (o) => { const a = new Float64Array(NP); BONES.forEach((b, i) => { const v = o[b]; if (v) for (let k = 0; k < 3; k++) a[i * 3 + k] = v[k] || 0; }); a[LEAN] = o.lean || 0; a[WR] = o.w ? o.w[0] : 0; a[WL] = o.w ? o.w[1] : 0; a[EXT] = o.ext || 0.6; return a; };
const PO = {
  stand: pose({ spine: [0.02, 0, 0.03], chest: [-0.03, 0, -0.04], uarmR: [0.05, 0, 0.1], farmR: [-0.32, 0, 0], uarmL: [0.08, 0, -0.2], farmL: [-0.75, 0, 0.5], thighR: [0, 0, 0.05], thighL: [-0.1, 0, -0.1], shinL: [0.16, 0, 0], footL: [-0.02, 0, 0] }),
  hover: pose({ lean: 0.05, spine: [0.04, 0, 0], chest: [-0.08, 0, 0], uarmR: [0.1, 0, 0.42], farmR: [-0.3, 0, 0.12], uarmL: [0.1, 0, -0.42], farmL: [-0.3, 0, -0.12], thighR: [-0.42, 0, 0.1], shinR: [0.95, 0, -0.06], footR: [0.55, 0, 0], thighL: [0.02, 0, -0.05], shinL: [0.2, 0, 0.04], footL: [0.6, 0, 0], w: [0.42, 0.42], ext: 0.7 }),
  cruise: pose({ lean: 0.72, chest: [-0.12, 0, 0], neck: [-0.2, 0, 0], head: [-0.24, 0, 0], uarmR: [0.42, 0, 0.86], farmR: [-0.12, 0, 0.1], uarmL: [0.42, 0, -0.86], farmL: [-0.12, 0, -0.1], thighR: [0.16, 0, 0.05], shinR: [0.4, 0, 0], footR: [0.8, 0, 0], thighL: [0.32, 0, -0.03], shinL: [0.24, 0, 0], footL: [0.85, 0, 0], hat: [-0.1, 0, 0], w: [0.86, 0.86], ext: 1.2 }),
  wind: pose({ lean: 1.32, spine: [-0.08, 0, 0], chest: [-0.12, 0, 0], neck: [-0.32, 0, 0], head: [-0.5, 0, 0], uarmR: [0.26, 0, 1.34], farmR: [-0.05, 0, 0.12], handR: [0, 0, 0.2], uarmL: [0.26, 0, -1.34], farmL: [-0.05, 0, -0.12], handL: [0, 0, -0.2], thighR: [0.12, 0, 0.07], shinR: [0.12, 0, 0], footR: [0.95, 0, 0], thighL: [0.16, 0, -0.07], shinL: [0.18, 0, 0], footL: [1.0, 0, 0], hat: [-0.2, 0, 0], w: [1, 1], ext: 2.1 }),
  dive: pose({ lean: 1.42, chest: [0.02, 0, 0], neck: [-0.26, 0, 0], head: [-0.42, 0, 0], uarmR: [0.1, 0, 2.5], farmR: [0, 0, 0.62], handR: [0, 0, 0.5], uarmL: [0.4, 0, -0.16], farmL: [-0.02, 0, 0.04], thighR: [0.04, 0, -0.06], shinR: [0.03, 0, 0], footR: [1.1, 0, 0], thighL: [0.06, 0, 0.06], shinL: [0.03, 0, 0], footL: [1.1, 0, 0], hat: [-0.3, 0, 0], w: [0, 0], ext: 2.4 }),
  climb: pose({ lean: 0.42, chest: [-0.16, 0, 0], neck: [-0.22, 0, 0], head: [-0.3, 0, 0], uarmR: [0, 0, 2.55], farmR: [0, 0, 0.12], uarmL: [0.35, 0, -0.72], farmL: [-0.1, 0, -0.1], thighR: [0.1, 0, 0.03], shinR: [0.25, 0, 0], footR: [0.95, 0, 0], thighL: [-0.62, 0, -0.06], shinL: [1.25, 0, 0], footL: [0.7, 0, 0], hat: [-0.12, 0, 0], w: [0.55, 0.72], ext: 1.5 }),
  sink: pose({ lean: -0.04, chest: [-0.06, 0, 0], head: [0.16, 0, 0], uarmR: [0, 0, 2.02], farmR: [0, 0, 0.3], uarmL: [0, 0, -2.02], farmL: [0, 0, -0.3], thighR: [-0.24, 0, 0.12], shinR: [0.42, 0, 0], footR: [0.7, 0, 0], thighL: [-0.05, 0, -0.12], shinL: [0.2, 0, 0], footL: [0.75, 0, 0], w: [1.05, 1.05], ext: 0.9 }),
  brake: pose({ lean: -0.36, spine: [-0.06, 0, 0], chest: [-0.12, 0, 0], neck: [0.1, 0, 0], head: [0.16, 0, 0], uarmR: [-0.3, 0, 1.92], farmR: [-0.12, 0, 0.42], uarmL: [-0.3, 0, -1.92], farmL: [-0.12, 0, -0.42], thighR: [-0.86, 0, 0.2], shinR: [0.62, 0, 0], footR: [-0.25, 0, 0], thighL: [-0.6, 0, -0.2], shinL: [0.42, 0, 0], footL: [-0.25, 0, 0], hat: [0.16, 0, 0], w: [1.1, 1.1], ext: 1.0 }),
  sit: pose({ lean: 0.0, spine: [0.02, 0, 0], chest: [-0.03, 0, 0], head: [0.06, 0, 0], uarmR: [-0.62, 0, 0.3], farmR: [-1.75, 0, -0.35], uarmL: [-0.5, 0, -0.34], farmL: [-0.62, 0, 0.1], thighR: [-1.38, 0, 0.72], shinR: [1.62, 0, -1.3], footR: [0.5, 0, 0], thighL: [-1.34, 0, -0.72], shinL: [1.62, 0, 1.3], footL: [0.5, 0, 0], w: [0.12, 0.3], ext: 0.72 }),
  crouch: pose({ lean: 0.2, spine: [0.3, 0, 0], chest: [0.2, 0, 0], neck: [-0.2, 0, 0], head: [-0.22, 0, 0], uarmR: [0.62, 0, 0.5], farmR: [-0.3, 0, 0], uarmL: [0.62, 0, -0.5], farmL: [-0.3, 0, 0], thighR: [-1.28, 0, 0.3], shinR: [1.85, 0, 0], footR: [-0.5, 0, 0], thighL: [-1.12, 0, -0.3], shinL: [1.75, 0, 0], footL: [-0.5, 0, 0], w: [0.3, 0.3], ext: 0.6 }),
  knee: pose({ lean: 0.05, spine: [0.28, 0, 0.04], chest: [0.16, 0, 0], neck: [-0.1, 0, 0], head: [0.02, 0, 0], uarmR: [-0.3, 0, 0.32], farmR: [-0.1, 0, 0], uarmL: [0.5, 0, -1.15], farmL: [-0.2, 0, -0.1], thighR: [0.12, 0, 0.12], shinR: [1.62, 0, 0], footR: [0.95, 0, 0], thighL: [-1.42, 0, -0.3], shinL: [1.5, 0, 0.12], footL: [0, 0, 0], hat: [0.14, 0, 0], w: [0.2, 0.9], ext: 0.8 }),
  hit: pose({ lean: -0.3, spine: [0.3, 0, 0.08], chest: [0.22, 0, 0], neck: [0.12, 0, 0], head: [0.2, 0, 0.14], uarmR: [-0.9, 0, 0.7], farmR: [-1.3, 0, -0.2], uarmL: [-0.7, 0, -1.0], farmL: [-1.0, 0, 0.2], thighR: [-0.8, 0, 0.18], shinR: [1.2, 0, 0], footR: [0.4, 0, 0], thighL: [-0.4, 0, -0.24], shinL: [0.8, 0, 0], footL: [0.5, 0, 0], hat: [-0.4, 0, 0.1], w: [0.5, 0.7], ext: 0.9 }),
  tuck: pose({ lean: 1.2, spine: [0.3, 0, 0], chest: [0.25, 0, 0], neck: [-0.1, 0, 0], head: [-0.1, 0, 0], uarmR: [0.35, 0, 0.12], farmR: [-0.3, 0, 0], uarmL: [0.35, 0, -0.12], farmL: [-0.3, 0, 0], thighR: [-0.5, 0, 0], shinR: [1.0, 0, 0], footR: [0.9, 0, 0], thighL: [-0.4, 0, 0], shinL: [0.9, 0, 0], footL: [0.9, 0, 0], w: [0, 0], ext: 1.7 }),
  star: pose({ lean: 0.9, chest: [-0.22, 0, 0], neck: [-0.3, 0, 0], head: [-0.36, 0, 0], uarmR: [0, 0, 1.95], farmR: [0, 0, 0.12], uarmL: [0, 0, -1.95], farmL: [0, 0, -0.12], thighR: [0.05, 0, 0.42], shinR: [0.05, 0, 0], footR: [0.9, 0, 0], thighL: [0.05, 0, -0.42], shinL: [0.05, 0, 0], footL: [0.9, 0, 0], hat: [-0.2, 0, 0], w: [1.12, 1.12], ext: 1.7 }),
  answer: pose({ lean: 0.1, chest: [-0.12, 0, 0], neck: [-0.1, 0, 0], head: [-0.22, 0, 0.06], uarmR: [0.1, 0, 0.5], farmR: [-0.3, 0, 0.1], uarmL: [-0.2, 0, -2.5], farmL: [-0.2, 0, -0.1], thighR: [-0.5, 0, 0.1], shinR: [1.05, 0, 0], footR: [0.6, 0, 0], thighL: [0.05, 0, -0.04], shinL: [0.12, 0, 0], footL: [0.7, 0, 0], w: [0.5, 0.95], ext: 0.8 }),
  rest: pose({ lean: -0.06, spine: [0.12, 0, 0], chest: [0.08, 0, 0], neck: [-0.06, 0, 0], head: [-0.1, 0, 0], uarmR: [-0.95, 0, 0.2], farmR: [-0.62, 0, -0.42], uarmL: [-0.95, 0, -0.2], farmL: [-0.62, 0, 0.42], thighR: [-2.12, 0, 0.1], shinR: [1.78, 0, 0.02], footR: [0.36, 0, 0], thighL: [-2.02, 0, -0.12], shinL: [1.7, 0, -0.02], footL: [0.36, 0, 0], w: [0, 0], ext: 0.5 }), // [touch] 8r she sits on the ground, her hands round her knees
  look: pose({ uarmR: [0.1, 0, 0.5], farmR: [-0.4, 0, 0.5], uarmL: [-0.35, 0, -0.5], farmL: [-2.35, 0, 0], thighR: [0, 0, 0.05], thighL: [-0.1, 0, -0.1], shinL: [0.16, 0, 0], w: [0, 0], ext: 0.6 }), // a hand at the brim
};
// arms of a stroke on the beat: [bone, gather xyz, through xyz] for the right hand; the left is its mirror
const STROKE = [['uarmR', [0.35, 0, 0.15], [-0.35, 0, 2.05]], ['farmR', [-0.9, 0, -0.2], [-0.05, 0, 0.12]], ['handR', [0, 0, -0.3], [0, 0, 0.35]]];
const Q0 = new Float64Array(NP), IDX = {}; BONES.forEach((b, i) => { IDX[b] = i * 3; });
const mix = (P, w) => { if (w > 0.002) { if (w > 1) w = 1; for (let i = 0; i < NP; i++) Q0[i] += (P[i] - Q0[i]) * w; } };
const add = (b, x, y, z) => { const i = IDX[b]; Q0[i] += x; Q0[i + 1] += y; Q0[i + 2] += z; };
/** A damped spring on a number: st[k] toward to; w rad/s, z damping (< 1: a little too far, then back). */
const spring = (st, k, to, w, z, dt) => { const v = k + '$'; if (!Number.isFinite(st[k])) { st[k] = to; st[v] = 0; } if (!Number.isFinite(st[v])) st[v] = 0; const den = 1 + 2 * z * w * dt + w * w * dt * dt; st[v] = (st[v] + dt * w * w * (to - st[k])) / den; st[k] += st[v] * dt; return st[k]; };

/** What her eyes go to: the nearest unrung bell (45 m), person (24 m); else null. Looked for twice a second. */
const SEE = { x: 0, y: 0, z: 0, d: 0, on: false };
const see = (s, P) => {
  const W = WB.world; SEE.on = false; let best = 1; if (!W || !W.bells || !s || !s.visited) return;
  for (const b of W.bells) { if (s.visited.has(b.id)) continue; const d = Math.hypot(b.pos.x - P.x, b.pos.y - P.y, b.pos.z - P.z) / 45; if (d < best) { best = d; SEE.x = b.pos.x; SEE.y = b.pos.y; SEE.z = b.pos.z; SEE.on = true; } }
  for (const n of W.npcs || []) { const d = Math.hypot(n.pos.x - P.x, n.pos.y - P.y, n.pos.z - P.z) / 24; if (d < best && !(n.quest && WB.quest && WB.quest.present && !WB.quest.present(s, n))) { best = d; SEE.x = n.pos.x; SEE.y = n.pos.y + 1.4; SEE.z = n.pos.z; SEE.on = true; } }
};

function motion(f, c, st, e) {
  const p = c.p, dt = c.dt, t = c.t, s = c.s, stage = !!p.stage, k = (r) => 1 - Math.exp(-r * dt);
  if (!st.o) { st.o = 1; const sk = f.type.sk; f.origin[1] = sk.headC[1] - 0.1 * sk.headR[1] - 0.35; f.origin[2] = 0; st.sole = -0.93; st.off = 0; st.idle = 0; st.airT = 0; st.side = 1; st.pd = 9; }
  const vx = p.vel ? p.vel.x : 0, vy = p.vel ? p.vel.y : 0, vz = p.vel ? p.vel.z : 0, hv = Math.hypot(vx, vz), sp = Math.hypot(hv, vy), fight = !!(s && s.phase === 'fight'), lift = (e && e.lf) || 0;
  f.lifeT = t; f.fast = false;
  // ---- the ground under her, and whether she stands on it
  const gy = stage ? (p.pin && p.pin.stand ? p.pos.y - 1.0 : -1e9) : p.floor ? p.pos.y - 1.0 : p.ground === undefined ? -1e9 : p.ground, over = p.pos.y - gy - 1.0, was = st.gnd;
  st.gnd = over < (was ? 0.5 : 0.22) && sp < (was ? 11.5 : 9.5) && !p.lane && !p.windOn;
  if (st.gnd && !was) { if (st.airT > 0.3 && st.peakV > 3.5) { st.land = 0; st.sq$ = -Math.min(5, 1.6 + st.peakV * 0.16); } st.airT = 0; }
  if (!st.gnd && was && st.leapGap === undefined) { st.leap = 0; st.sq$ = -2.2; }
  if (!st.gnd) { st.airT += dt; st.peakV = Math.max((st.peakV || 0) * Math.exp(-3 * dt), sp); } else st.peakV = 0;
  st.g = lerp(st.g === undefined ? (st.gnd ? 1 : 0) : st.g, st.gnd ? 1 : 0, k(st.gnd ? 16 : 22)); const g = st.g;
  // ---- events
  for (const ev of c.ev) {
    if (ev === 'hit') { st.hit = 0.6; f.flash = 0.85; f.now = true; st.sq$ = -3; }
    else if (ev === 'dash') { st.dash = 0; st.whirl = 0; st.whS = (st.yr || 0) >= 0 ? -1 : 1; st.whT = 0.34; st.sq$ = 2.5; f.now = true; }
    else if (ev.startsWith('strike:')) { st.str = 0; st.strK = ev.charCodeAt(7) === 109 ? 1 : ev.charCodeAt(7) === 122 ? 0.8 : 0.55; st.side = -st.side; f.now = true; if (st.strK === 1) st.smile = 0.9; }
    else if (ev.startsWith('ring:')) { st.star = 0; st.smile = 1.1; if (p.windOn && !(st.whirl !== undefined)) { st.whirl = 0; st.whS = (st.yr || 0) >= 0 ? -1 : 1; st.whT = 0.62; } }
    else if (ev.startsWith('loop')) { st.star = 0; st.smile = 0.8; }
    else if (ev.startsWith('bell:') || ev.startsWith('bell.ring:')) { st.ans = 0; st.smile = 1.6; st.gl = 1; }
    else if (ev === 'win' || ev.startsWith('errand.done')) { st.joy = 0; st.smile = 2.5; }
    else if (ev.startsWith('paper.wear')) { st.sq$ = 2; st.gl = 1; st.star = 0.2; f.now = true; }
  }
  if (p.dashLeft > 0 && st.dash === undefined) st.dash = 0;
  if (p.pin) { if (p.pin.dash !== undefined) st.dash = p.pin.dash; if (p.pin.ring) st.ans = 0.35; if (p.pin.star) st.star = 0.2; if (p.pin.str !== undefined) st.str = p.pin.str; if (p.pin.knee) st.land = 0.2; if (p.pin.hit) st.hit = 0.45; if (p.pin.stand) st.g = 1; } // a held pose (WB.actors.parade)
  for (const [q, T] of TM) if (st[q] !== undefined) { st[q] += dt; if (st[q] > T) st[q] = undefined; else if (q !== 'joy' && q !== 'ans') f.fast = true; }
  st.hit = Math.max(0, (st.hit || 0) - dt); st.smile = Math.max(0, (st.smile || 0) - dt); st.gl = Math.max(0, (st.gl || 0) - dt * 0.9);
  // ---- which way she faces: where she looks; without a fight she turns round to where she goes (backwards = toward the camera)
  const foc = st.foc = lerp(st.foc || 0, (c.focus || p.focus) && !(p.pin) ? 1 : p.pin && p.focus ? 1 : 0, k(8)), lock = !!p.lock || !!(s && s.talk);
  let want = 0; if (hv > 1.6 && !stage && !lock) { want = wrap(Math.atan2(vx, vz) - p.yaw); if (Math.abs(want) < 0.16) want = 0; if (fight) want = clamp(want, -0.6, 0.6); st.hold = 0.9; } else if ((st.hold = (st.hold || 0) - dt) > 0 && !lock && g < 0.5) want = st.want || 0; st.want = want;
  // standing still for a while: she looks about, then turns half round to the one who is looking at her
  const RS = s && s.touch && !stage && s.touch.rest && s.touch.rest.on ? s.touch.rest : null, sitK = st.sitK = lerp(st.sitK || 0, RS ? 1 : 0, k(RS ? 5 : 11)); st.sitUp = lerp(st.sitUp || 0, RS && RS.seat >= 0 ? 0.15 : 0, k(5)); // [touch] 8r (sitUp: on a cushion)
  const still = sp < 1 && !foc && !fight && !stage && !(s && s.talk) && st.hit <= 0 && !RS; st.idle = still ? st.idle + dt : 0; let hx = 0, hy = 0, brim = 0, cam = 0;
  if (st.idle > 3.6) { const u = (st.idle - 3.6) % 17, bump = (a, b) => sstep(a, a + 0.35, u) * (1 - sstep(b - 0.4, b, u)); hy = 0.95 * bump(0, 1.7) - 0.95 * bump(1.9, 3.6); hx = -0.12 * bump(0, 3.6); cam = bump(5.4, 9.6); brim = bump(6.6, 9.0) + bump(12, 14); hy += 0.5 * bump(12, 14); }
  const eye = c.frame && c.frame.eye, toCam = eye ? Math.atan2(eye[0] - p.pos.x, eye[2] - p.pos.z) : p.yaw + PI; if (cam > 0.01) want += wrap(toCam - p.yaw - want + (st.turnS || (st.turnS = 1)) * -0.62) * (cam > 0.4 ? 1 : 0);
  if (stage) want = 0; if (RS) want = wrap(RS.yaw - p.yaw); st.off += clamp(wrap(want - st.off), -2.9, 2.9) * k(cam > 0 ? 7 : 11); const yaw = p.yaw + st.off;
  // ---- turning (she banks into it), climbing, braking
  if (st.yaw === undefined) st.yaw = yaw; const dy = wrap(yaw - st.yaw); st.yaw = yaw; st.yr = p.pin && p.pin.yr ? p.pin.yr : lerp(st.yr || 0, dt > 0 ? clamp(dy / dt, -6, 6) : 0, k(6));
  const th = sp > 3 ? Math.atan2(vy, Math.max(hv, 0.01)) : 0, mv = st.mv = lerp(st.mv || 0, sstep(3, 17, hv), k(8)), wnd = st.wnd = lerp(st.wnd || 0, p.windOn || p.lane ? clamp(p.lane ? 1 : p.wind, 0.7, 1) : 0, k(5));
  const dive = st.dv = lerp(st.dv || 0, sstep(-0.34, -0.58, th) * sstep(17, 30, sp) * sstep(6, 14, hv), k(7)), clb = st.cl = lerp(st.cl || 0, sstep(0.24, 0.5, th) * sstep(9, 20, sp), k(6));
  const sink = st.sk = lerp(st.sk || 0, sstep(-2.5, -9, vy) * (1 - sstep(5, 15, hv)), k(7)), rise = st.rs = lerp(st.rs || 0, sstep(2.5, 9, vy) * (1 - sstep(5, 15, hv)), k(7));
  const dec = dt > 0 && st.sp !== undefined ? (st.sp - sp) / dt : 0; st.sp = sp; const bw = clamp((dec - 10) / 26, 0, 1) * sstep(4, 14, sp + dec * 0.1); st.brk = lerp(st.brk || 0, bw, k(bw > (st.brk || 0) ? 22 : 3.2)); if (p.pin && p.pin.brk) st.brk = 1; const brk = st.brk * (1 - g);
  // ---- the pose, layer by layer
  const air = 1 - g; Q0.set(PO.hover); mix(PO.sink, sink); mix(PO.climb, rise * 0.9); mix(PO.cruise, mv); mix(PO.wind, wnd); mix(PO.climb, clb); mix(PO.dive, dive * (1 - brk));
  const yb = clamp(st.yr / 1.6, -1, 1) * Math.max(mv, wnd) * (1 - dive); // banking: the outer sleeve opens, the inner arm folds in
  if (Math.abs(yb) > 0.02) { const o = Math.abs(yb), r = yb > 0 ? 'R' : 'L', l = yb > 0 ? 'L' : 'R', sg = yb > 0 ? 1 : -1; Q0[IDX['uarm' + r] + 2] -= sg * 0.42 * o; Q0[IDX['farm' + r]] -= 0.5 * o; Q0[IDX['uarm' + l] + 2] -= sg * 0.36 * o; Q0[yb > 0 ? WR : WL] -= 0.38 * o; Q0[yb > 0 ? WL : WR] += 0.14 * o; add('spine', 0, 0, -0.12 * yb); add('chest', 0, 0.15 * yb, -0.1 * yb); add('thighR', 0, 0, -0.12 * yb); add('thighL', 0, 0, -0.12 * yb); }
  mix(PO.brake, brk); mix(PO.sit, foc * air * (1 - 0.55 * sstep(5, 9, sp)));
  // on the ground: standing, walking, running
  let bobY = 0; if (g > 0.01) {
    mix(PO.stand, g); const run = sstep(0.8, 3, hv) * g, big = sstep(3, 9, hv); st.ph = ((st.ph || 0) + hv * dt / lerp(1.15, 2.7, big) * TAU) % (TAU * 64);
    if (run > 0.01) { const a = Math.sin(st.ph), b = Math.cos(st.ph), A = lerp(0.55, 0.95, big), K = lerp(0.75, 1.5, big); f.fast = true;
      for (const [q, m, n] of [['R', a, b], ['L', -a, -b]]) { const i = IDX['thigh' + q], j = IDX['shin' + q], u = IDX['uarm' + q], v = IDX['farm' + q], w = IDX['foot' + q]; Q0[i] = lerp(Q0[i], -m * A - 0.12 * big, run); Q0[j] = lerp(Q0[j], 0.14 + K * Math.max(0, n), run); Q0[w] = lerp(Q0[w], 0.35 * Math.max(0, n), run); Q0[u] = lerp(Q0[u], m * A * 0.9, run); Q0[u + 2] = lerp(Q0[u + 2], (q === 'R' ? 1 : -1) * lerp(0.16, 0.5, big), run); Q0[v] = lerp(Q0[v], -0.5 - 0.5 * big, run); }
      Q0[LEAN] += (0.1 + 0.26 * big) * run; bobY = Math.abs(Math.sin(st.ph)) * lerp(0.03, 0.09, big) * run; add('chest', 0, a * 0.18 * run, 0); add('spine', 0, 0, b * 0.05 * run); Q0[EXT] = lerp(Q0[EXT], 1.0, big * run); }
  }
  const o1 = (v, a, b, x, y) => (v === undefined ? 0 : sstep(a, b, v) * (1 - sstep(x, y, v)));
  mix(PO.crouch, o1(st.leap, 0, 0.05, 0.08, 0.17)); mix(PO.knee, o1(st.land, 0, 0.07, 0.3, 0.72) * Math.max(g, 0.4)); mix(PO.tuck, o1(st.dash, 0, 0.05, 0.16, 0.36)); mix(PO.star, o1(st.star, 0, 0.09, 0.4, 0.85) * (1 - g) + 0.6 * o1(st.star, 0, 0.09, 0.4, 0.85) * g);
  mix(PO.answer, o1(st.ans, 0, 0.14, 0.75, 1.3)); mix(PO.sink, o1(st.joy, 0, 0.12, 1.1, 1.7)); mix(PO.look, brim * 0.9); mix(PO.rest, sitK); // [touch]
  // the stroke on the beat: gathered for two frames, through, and the sleeve snaps open like a fan
  if (st.str !== undefined) { const u = st.str, R0 = st.side > 0, ga = u < 0.03 ? u / 0.03 : 0, go = u < 0.03 ? 0 : (1 - sstep(0.16, 0.4, u)) * (st.strK || 1); for (const [b, G, T] of STROKE) { const i = IDX[R0 ? b : b.replace('R', 'L')], m = R0 ? 1 : -1; for (let a = 0; a < 3; a++) { const q = a === 0 ? 1 : m; Q0[i + a] = lerp(lerp(Q0[i + a], G[a] * q, ga), T[a] * q, go); } } add('spine', 0, 0, -0.16 * go * st.side); add('chest', -0.1 * go, 0.35 * go * st.side, -0.14 * go * st.side); if (u >= 0.03 && !st.snapD) { st.snapD = true; st[R0 ? 'wR' : 'wL'] = 1.05; st[R0 ? 'wR$' : 'wL$'] = 5; st.sq$ = (st.sq$ || 0) + 1.6 * (st.strK || 1); f.now = true; } Q0[R0 ? WR : WL] = lerp(Q0[R0 ? WR : WL], 1.1, go); } else st.snapD = false;
  mix(PO.hit, sstep(0, 0.12, st.hit) * 0.95);
  // breath, the quiet movement of standing and floating
  const calm = (1 - Math.max(mv, wnd)) * (1 - brk), br = Math.sin(t * 1.7), sw = Math.sin(t * 1.15); add('chest', 0.025 * br * calm, 0, 0); add('uarmR', 0, 0, 0.05 * br * calm * air); add('uarmL', 0, 0, -0.05 * br * calm * air); add('thighR', 0.06 * sw * calm * air, 0, 0); add('thighL', -0.06 * sw * calm * air, 0, 0); add('shinL', 0.05 * sw * calm * air, 0, 0);
  // beside a wall, a trunk of stone or a post the arm and the sleeve on that side are drawn in: the card never cuts into what she passes (one side a frame)
  if (!stage && !p.pin && WB.world && WB.world.inside) { const R1 = (st.wq = !st.wq), m = R1 ? 1 : -1, x = Math.cos(yaw) * m, z = -Math.sin(yaw) * m, hit = WB.world.inside(p.pos.x + x * 1.15, p.pos.y + 0.1, p.pos.z + z * 1.15, 0.12) ? 1 : WB.world.inside(p.pos.x + x * 0.75, p.pos.y + 0.1, p.pos.z + z * 0.75, 0.1) ? 1 : 0; st[R1 ? 'tR' : 'tL'] = hit;
    for (const q of ['R', 'L']) { const w = st['n' + q] = lerp(st['n' + q] || 0, st['t' + q] || 0, k(10)); if (w < 0.01) continue; Q0[q === 'R' ? WR : WL] *= 1 - w; for (const b of ['uarm', 'farm', 'hand']) for (let a = 0, i = IDX[b + q]; a < 3; a++) Q0[i + a] = lerp(Q0[i + a], PO.stand[i + a], w); } }
  // ---- the head: counter the lean, into the turn; then whatever is worth looking at
  st.seeT = (st.seeT || 0) - dt; if (st.seeT < 0) { st.seeT = 0.5; see(s, p.pos); st.sx = SEE.x; st.sy = SEE.y; st.sz = SEE.z; st.son = SEE.on; }
  let ly = clamp(st.yr * 0.24, -0.55, 0.55) * (1 - foc) + hy, lx = 0, le = 0; if (cam > 0.3 && eye) { ly = wrap(toCam - yaw); lx = -Math.atan2(eye[1] - p.pos.y - 0.35, Math.hypot(eye[0] - p.pos.x, eye[2] - p.pos.z)) * 0.6; le = 1; } else if (st.son && st.idle < 3.6 && !stage && st.hit <= 0) { const ax = st.sx - p.pos.x, ay = st.sy - p.pos.y - 0.3, az = st.sz - p.pos.z, a = wrap(Math.atan2(ax, az) - yaw), w = 1 - sstep(1.7, 2.3, Math.abs(a)); ly = lerp(ly, clamp(a, -1.15, 1.15), w * 0.9); lx = -clamp(Math.atan2(ay, Math.hypot(ax, az)), -0.6, 0.7) * w * 0.6; le = w; }
  st.ly = lerp(st.ly || 0, ly, k(9)); st.lx = lerp(st.lx || 0, lx, k(9)); add('neck', st.lx * 0.35 + hx * 0.4, st.ly * 0.35, 0); add('head', st.lx * 0.65 + hx * 0.6, st.ly * 0.65, 0);
  f.look[0] = lerp(f.look[0], clamp(ly * 0.9 + st.yr * 0.2, -1, 1), k(12)); f.look[1] = lerp(f.look[1], clamp(-lx * 1.4 + th * 0.4, -1, 1), k(12));
  for (let i = 0; i < NBO; i++) CK.aim(f, BONES[i], Q0[i * 3], Q0[i * 3 + 1], Q0[i * 3 + 2], i > 9 ? 13 : 14); if (st.str !== undefined || st.dash !== undefined || st.hit > 0.4 || st.land !== undefined && st.land < 0.1) { for (const b of FASTB) f.rate[f.type.nameIdx[b]] = 27; }
  // ---- sleeves and scarf: springs of their own (stiff paper overshoots, an accordion bounces)
  const flap = 0.05 * Math.sin(t * 7.3) * wnd; f.wingR = Math.max(0, spring(st, 'wR', Q0[WR] + flap, 17, 0.42, dt)); f.wingL = Math.max(0, spring(st, 'wL', Q0[WL] - flap, 17, 0.42, dt));
  const ex = Math.max(0.5, spring(st, 'xs', Q0[EXT] * (1 + 0.12 * clamp((sp - 46) / 40, 0, 1)), 7, 0.45, dt)), ci = f.type.chainIdx; f.ext[ci.scarf0] = ex; f.ext[ci.scarf1] = ex * (0.96 + 0.05 * Math.sin(t * 3.1));
  if (stage) { f.air[0] = -vx; f.air[1] = -vy; f.air[2] = -vz; } else if (brk > 0.05) { f.air[0] = vx * 0.5 * brk; f.air[1] = 5 * brk; f.air[2] = vz * 0.5 * brk; } else { f.air[0] = 0; f.air[1] = 0; f.air[2] = 0; }
  // ---- her place: lean, bank (the card turns in its own plane), stretch and squash, feet on the sheet
  const lean = st.lean = lerp(st.lean === undefined ? Q0[LEAN] : st.lean, Q0[LEAN] - (1 - clb) * (1 - dive) * clamp(th, -0.6, 0.6) * 0.5 * Math.max(mv, wnd) * (1 - foc), k(st.dash !== undefined ? 20 : 8));
  const bank = spring(st, 'bk', clamp(-st.yr * lerp(0.2, 0.42, wnd), -0.85, 0.85) * Math.max(mv, wnd) * (1 - foc * 0.8), 9, 0.55, dt), str = st.whirl === undefined ? 0 : st.whS * TAU * (1 - Math.pow(1 - Math.min(1, st.whirl / st.whT), 2.4)); if (st.whirl !== undefined && st.whirl > st.whT) st.whirl = undefined;
  f.dart = clamp(spring(st, 'dt', dive * (1 - brk) > 0.55 ? 1 : 0, 15, 0.5, dt), 0, 1.15); f.spin = bank + (st.hit > 0 ? 0.25 * Math.sin(st.hit * 26) * st.hit : 0); f.whirl = str; if (Math.abs(st.yr) > 1.2) f.fast = true;
  spring(st, 'sq', 1, 21, 0.3, dt); f.sq = clamp(st.sq + (st.leap !== undefined ? 0.1 * o1(st.leap, 0.1, 0.16, 0.2, 0.42) : 0), 0.78, 1.2);
  const bob = (Math.sin(t * 2.1) * 0.055 + Math.sin(t * 1.3 + 1) * 0.03) * calm * air, yAir = p.pos.y + lift + bob; f.floorY = g > 0.4 ? gy + lift : foc > 0.6 && sp < 9 ? p.pos.y + lift - 0.33 : -1e9;
  if (g > 0.01) { let low = 1e9; for (let i = 0; i < 2; i++) { const n = i ? 'footL' : 'footR', T = f.type.sk.T, J = f.type.sk.J, b = f.type.nameIdx[n] * 3; CK.bonePoint(f, n, T[b], T[b + 1] - 0.02, T[b + 2], _c); low = Math.min(low, _c[1]); CK.bonePoint(f, n, J[b], J[b + 1] - 0.074, J[b + 2] - 0.03, _c); low = Math.min(low, _c[1]); const m = f.type.nameIdx[i ? 'shinL' : 'shinR'] * 3; CK.bonePoint(f, i ? 'shinL' : 'shinR', J[m], J[m + 1] - 0.06, J[m + 2] + 0.03, _c); low = Math.min(low, _c[1]); } if (!f.fresh) st.sole = lerp(st.sole, clamp(low - f.rootP[1], -1.1, -0.3), k(30)); }
  const y = lerp(yAir, gy + lift + (st.sitUp || 0) - st.sole + bobY, g > 0.99 ? 1 : g);
  CK.setRoot(f, p.pos.x, y, p.pos.z, yaw, lean, 0);
  // ---- the face
  f.sqY = g > 0.5 ? st.sole : 0;
  f.expr = st.hit > 0 ? CK.EXPR.wince : st.smile > 0 || cam > 0.4 ? CK.EXPR.smile : c.talk || (s && s.talk) ? CK.EXPR.smile : dive > 0.5 || (foc > 0.5 && fight) || fight ? CK.EXPR.firm : wnd > 0.75 ? CK.EXPR.smile : CK.EXPR.neutral;
  f.flash = Math.max(f.flash, p.inv > 0.9 && st.hit > 0 ? 0.6 : 0);
  // ---- the bell at her belt: it breathes, swells on the beat, flashes when she answers a bell; by night it is a small light
  const B = s && s.beat && s.beat.on ? s.beat : null, bp = B ? B.pulse || 0 : 0; f.glint = clamp(Math.max(st.gl, bp > 0.9 ? 0.55 : 0, Math.sin(t * 0.9) > 0.985 ? 0.6 : 0), 0, 1); f.slip = brk + 0.4 * wnd;
  if (CK.chainPoint(f, 'charm', -1, _c)) { const gl = 0.9 + 0.1 * Math.sin(t * 2.3) + 0.25 * bp + 0.6 * st.gl; f.glow = gl; const nt = c.frame && c.frame.env && c.frame.env.night !== undefined ? c.frame.env.night : 1; if (nt > 0.05) c.light(_c[0], _c[1], _c[2], 0.5 * gl * nt, 0.34 * gl * nt, 0.15 * gl * nt, 2.8); }
}
const TM = [['leap', 0.5], ['land', 0.8], ['dash', 0.4], ['str', 0.42], ['star', 0.9], ['ans', 1.35], ['joy', 1.8], ['whirl', 0.9]], FASTB = ['uarmR', 'farmR', 'uarmL', 'farmL', 'thighR', 'shinR', 'thighL', 'shinL', 'spine', 'chest'];

CK.define('traveller', {
  rig(K) {
    const h = K.h, sk = K.sk, [cx, cy, cz] = sk.headC, [rx, ry, rz] = sk.headR, w = K.J('spine')[1] - 0.012, sy = K.J('uarmR')[1];
    const ha = [cx, cy + ry * 0.5, cz - 0.012]; K.bone('hat', 'head', ha);
    K.tail('ribbon', 'hat', [ha[0] + 0.1, ha[1] - 0.012, ha[2] - 0.41], [0.05, -0.36, -0.06], 4, { stiff: 1.6, drag: 1.7, grav: 0.8, collide: 'none' });
    for (let i = 0; i < AZ.length; i++) { const s = Math.sin(AZ[i]), z = Math.cos(AZ[i]), p = []; for (let k = 0; k <= 4; k++) { const t = k / 4, e = t * 0.75 + t * t * 0.25, L = LEN[i], g = L / 0.6; p.push([s * (0.118 + 0.27 * e * g), w - L * t, z * (0.088 + 0.22 * e * g)]); } K.chain('cape' + i, 'hips', p, { open: [-0.16, -0.62], stiff: 1.5, drag: 2.1, grav: 0.8, collide: 'legs' }); }
    K.tail('flap', 'chest', [0.0, sy + 0.02, -0.088], [0.035, -0.29, -0.05], 2, { stiff: 4.5, drag: 1.4, grav: 0.8, collide: 'body' });
    for (const [k, L, x, a] of [[0, 1.0, -0.26, -0.05], [1, 0.82, -0.1, -0.015]]) K.tail('scarf' + k, 'chest', [a, sy + 0.075, -0.075], [x * L, -L * 0.94, -0.1 * L], 6, { stiff: 0.55, drag: 2.0, grav: 0.7, collide: 'body' });
    K.tail('charm', 'hips', [-0.15, w - 0.035, -0.065], [-0.03, -0.2, -0.01], 3, { stiff: 1.6, drag: 1.2, grav: 1, collide: 'none' });
    K.tail('bag', 'hips', [0.155, w - 0.02, -0.02], [0.065, -0.2, -0.01], 2, { stiff: 3.2, drag: 1.0, grav: 1, collide: 'none' });
    for (const s of [1, -1]) K.tail(s > 0 ? 'lockR' : 'lockL', 'head', [s * rx * 0.93, cy - 0.01, cz + rz * 0.42], [s * 0.012, s > 0 ? -0.17 : -0.24, 0], 2, { stiff: 2.6, drag: 1.6, grav: 0.8, collide: 'none' });
    K.tail('nape', 'head', [0, cy - ry * 0.4, cz - rz * 0.95], [0, -0.2, -0.02], 2, { stiff: 2.4, drag: 1.7, grav: 0.8, collide: 'none' });
  },
  draw(D, f, c) {
    const h = D.h, J = D.bindOf, near = D.near, front = D.front, back = -front, side = D.face('chest', 1, 0, 0), zc = D.joint('chest')[2], zh = D.joint('hips')[2], L = D.lerp, out = back > 0.05 || Math.abs(front) < 0.3;
    leg(D, c, 'R', zc); leg(D, c, 'L', zc);
    // ---- the coat below the sash: folded panels, white outside, vermilion inside, one tail long
    const q = D.cols('cape', AZ.length), P = D.panels(q, { out: c.cape, shade: c.cape_, inn: c.red, innS: c.red_, z: zh, zFar: zc - 0.22, zNear: zc + 0.015 }), dirs = [];
    D.begin(zc + 0.0155);
    for (let i = 0; i < P.n; i++) { if (!P.near(i)) continue; const dk = P.dark(i), T = (a, b, col) => { for (let k = 0; k < 2; k++) { const t0 = lerp(a, b, k / 2), t1 = lerp(a, b, (k + 1) / 2); D.quad(P.at(i, 0, t0), P.at(i, 0, t1), P.at(i, 1, t1), P.at(i, 1, t0), col, 1); } };
      T(0.845, 1.0, dk ? c.print_ : c.print); T(0.812, 0.83, c.red);
      if (near) { const m = P.at(i, 0.5, 0.922); for (let k = 0; k < 6; k++) { const a = k * PI / 3 + 0.5, x = Math.cos(a) * 0.041, y = Math.sin(a) * 0.041, nx = -y * 0.22, ny = x * 0.22; D.tri(m[0], m[1], m[0] + x * 0.5 + nx, m[1] + y * 0.5 + ny, m[0] + x, m[1] + y, c.cape, 1); D.tri(m[0], m[1], m[0] + x, m[1] + y, m[0] + x * 0.5 - nx, m[1] + y * 0.5 - ny, c.cape, 1); } }
      dirs.push(i); }
    if (near && dirs.length) printCoat(D, c, P, dirs, f.motif || 'bell');
    D.end();
    // ---- the coat above it: white, its collar indigo, a mid-blue jacket under it, the vermilion sash
    D.z = zc; const T = D.torso(c.cape, { wide: 1.04 });
    if (front > 0.1) { const sy = J('uarmR')[1], zf = 0.075 * h; D.begin(zc + 0.004); D.poly(c.jacket, [D.P('chest', 0.045, sy + 0.05, 0.04), D.P('chest', -0.045, sy + 0.05, 0.04), D.P('spine', -0.035, J('spine')[1], zf), D.P('spine', 0.055, J('spine')[1], zf)], 1); D.end();
      D.begin(zc + 0.12); for (const s of [1, -1]) D.poly(c.print, [D.P('chest', s * 0.035, sy + 0.06, 0.03), D.P('chest', s * 0.15, sy + 0.03, 0.015), D.P('chest', s * 0.105, sy - 0.05, 0.07), D.P('chest', s * 0.02, sy - 0.09, 0.09)]); D.end(); }
    D.begin(zc + 0.05); D.band(c.red, T, 0.6, 0.79, 0, -0.03, 1.03); D.band(c.red_, T, 0.755, 0.79, 1, -0.03, 1.03); D.end();
    // ---- arms and the fans of the sleeves
    for (const s of ['R', 'L']) {
      const A = D.joint('uarm' + s), B = D.joint('farm' + s), C = D.joint('hand' + s), za = (A[2] + B[2] + C[2]) / 3 + 0.03, w = (s === 'R' ? f.wingR : f.wingL) || 0;
      if (w > 0.05) fan(D, c, s, w, back > -0.12, za - 0.03);
      D.begin(za); D.hand(s, c.skin, 1.12); D.strip(c.jacket, [A, B], [0.066 * h, 0.06 * h], { cap0: 1, cap: 1 }); D.strip(c.jacket, [B, L(B, C, 0.8)], [0.06 * h, 0.05 * h], { cap0: 1 });
      const m0 = L(B, C, 0.4), m1 = L(B, C, 1.0), dx = m1[0] - m0[0], dy = m1[1] - m0[1], l = Math.hypot(dx, dy) || 1; D.disc(c.red, m1, 0.047 * h, 0.017 * h, 0, -dy / l, dx / l); D.hand(s, c.skin, 1.12); D.strip(c.cape, [m0, m1], [0.058 * h, 0.094 * h], { k: 0 }); D.strip(c.print, [L(m0, m1, 0.66), L(m0, m1, 0.9)], [0.08 * h, 0.09 * h], { k: 0, print: 1 });
      if (near) for (let k = -1; k <= 1; k++) { const p = L(m0, m1, 0.78), x = p[0] - dy / l * k * 0.026 * h, y = p[1] + dx / l * k * 0.026 * h; D.disc(c.cape, [x, y], 0.0075 * h, undefined, 1); }
      D.strip(c.cape, [A, L(A, B, 0.62)], [0.082 * h, 0.088 * h], { cap0: 1 }); D.strip(c.print, [L(A, B, 0.5), L(A, B, 0.6)], 0.089 * h, { k: 0, print: 1 }); D.end();
    }
    // ---- the flap of the letter on her shoulders, and its seal
    if (back > -0.35) {
      const sy = J('uarmR')[1], t = D.chain('flap'), a = D.P('chest', -0.182, sy + 0.012, -0.03), b = D.P('chest', 0.182, sy + 0.012, -0.03), n = D.P('chest', 0, sy + 0.075, -0.05), e = t[2], m = t[1], z = zc + 0.1 + 0.03 * back;
      D.begin(z); D.poly(c.print, [a, D.P('chest', -0.07, sy + 0.065, -0.05), n, D.P('chest', 0.07, sy + 0.065, -0.05), b, [L(b, e, 0.5)[0] + 0.012, L(b, e, 0.5)[1] - 0.012], e, [L(a, e, 0.5)[0] - 0.012, L(a, e, 0.5)[1] - 0.012]]);
      const inn = (p, k) => L(p, [m[0], m[1] + 0.05], k); D.ink(c.cape, [inn(a, 0.13), inn(e, 0.2)], 0.011, 0); D.ink(c.cape, [inn(b, 0.13), inn(e, 0.2)], 0.011, 0); D.end();
      const s0 = L(m, e, 0.72); D.begin(z + 0.002); D.disc(c.red, s0, 0.056 * Math.max(0.5, back + 0.35), 0.056); D.disc(c.red_, s0, 0.044 * Math.max(0.5, back + 0.35), 0.044, 1); if (near) D.stamp(c.cape, BELL, s0, 0.056, 0, 1, Math.max(0.5, back + 0.35)); D.end();
    }
    // ---- the satchel on her right hip: the letters stand in it, one always too long
    { const b = D.chain('bag'), sd = side, zb = sd > -0.2 ? zc + 0.115 : zc - 0.24, wd = 0.075 + 0.055 * Math.abs(sd), dx = b[2][0] - b[0][0], dy = b[2][1] - b[0][1], l = Math.hypot(dx, dy) || 1, X = dx / l, Y = dy / l, at = (u, v) => [b[2][0] - Y * u + X * v, b[2][1] + X * u + Y * v];
      const fl = 0.02 * Math.sin((f.lifeT || 0) * 5.3) + (f.slip || 0) * 0.05;
      D.begin(zb - 0.001); D.poly(c.white, [at(-wd * 0.55, 0), at(-wd * 0.7 - fl, -0.2), at(-wd * 0.05 - fl, -0.215), at(wd * 0.1, 0)]); D.disc(c.red, L(at(-wd * 0.4 - fl, -0.2), at(-wd * 0.3, 0), 0.25), 0.014, undefined, 1); D.end();
      D.begin(zb - 0.0005); D.poly(c.patch, [at(wd * 0.1, 0), at(wd * 0.2, -0.125), at(wd * 0.8, -0.115), at(wd * 0.7, 0)]); D.end();
      D.begin(zb); D.strip(c.bag_, [L(b[0], b[1], 0.1), at(0, -0.06)], 0.03, { k: 0 }); D.poly(c.bag, [at(-wd, -0.062), at(-wd * 0.98, 0.05), at(-wd * 0.8, 0.075), at(wd * 0.8, 0.075), at(wd * 0.98, 0.05), at(wd, -0.062)]); D.poly(c.bag_, [at(-wd * 1.04, -0.068), at(-wd * 1.02, -0.006), at(0, 0.026), at(wd * 1.02, -0.006), at(wd * 1.04, -0.068)], 1); D.disc(c.gold, at(0, 0.02), 0.015, undefined, 1); D.end(); }
    // ---- the wind bell at her left hip: cord, bell, the slip that catches the wind
    { const b = D.chain('charm'), z = side < 0.35 ? zc + 0.13 : zc - 0.2, e = b[2], g = b[3], dx = b[3][0] - b[1][0], dy = b[3][1] - b[1][1], a = Math.atan2(dx, -dy); D.begin(z); D.strip(c.red, [b[0], b[1], e], 0.014, { k: 0 });
      const s = [e[0] + Math.sin(a) * 0.11, e[1] - Math.cos(a) * 0.11], s2 = [e[0] + Math.sin(a * 1.5) * 0.19, e[1] - Math.cos(a * 1.5) * 0.19]; D.strip(c.white, [s, s2], 0.034, { k: 0 }); D.strip(c.red, [L(s, s2, 0.6), L(s, s2, 0.8)], 0.034, { k: 0, print: 1 }); D.end();
      D.begin(z + 0.001); D.glow = 0.22; D.stamp(c.gold, BELL, [e[0] + Math.sin(a) * 0.035, e[1] - Math.cos(a) * 0.035], 0.125, a); D.glow = 0; D.disc(c.gold_, [e[0] + Math.sin(a) * 0.075, e[1] - Math.cos(a) * 0.075], 0.018, undefined, 1); D.end(); void g;
      if (f.glint > 0.05) { D.begin(z + 0.002); D.glow = 0.6; D.stamp(c.white, SPARK, [e[0] - 0.03, e[1] - 0.0], 0.26 * f.glint, 0.3, 1); D.glow = 0; D.end(); } }
    // ---- the scarf: a loop, two strips folded like an accordion
    const zk = zc + 0.3, zs = zc + 0.02 + back * 0.2; for (const k of [1, 0]) { const e = f.ext[f.type.chainIdx['scarf' + k]], b = D.chain('scarf' + k), t = Math.min(1, Math.max(0, (e - 0.6) / 0.8)), sp = Math.max(0, e - 0.75), lt = f.lifeT || 0; for (let i = 1; i < b.length; i++) { const u = i / (b.length - 1); b[i][0] += sp * u * ((k ? 0.2 : -0.13) + 0.06 * Math.sin(lt * 8.5 - i * 1.25 + k * 1.9)); b[i][1] += sp * u * 0.025 * Math.sin(lt * 7 - i * 1.6 + k); } D.z = zs - k * 0.004; D.begin();
      const E = D.strip(c.red, b, [0.05, 0.062, 0.076, 0.09], { cap: 3 }); const n = 11, w = lerp(0.052, 0.03, t); for (let i = 1; i < n; i++) { const u = i / n * 0.86; D.band(c.red_, E, u, u + w, 1); } D.band(c.cape, E, 0.885, 0.925, 1); D.band(c.cape, E, 0.945, 0.96, 1); D.end(); }
    { const ny = J('neck')[1], bs = back > 0 ? -1 : 1; D.z = zk + 0.012; D.strip(c.red, [D.P('chest', 0.085 * h, ny - 0.006 * h, 0), D.P('chest', 0.02 * h, ny - 0.034 * h, 0.075 * h * bs), D.P('chest', -0.085 * h, ny - 0.002 * h, 0)], [0.05 * h, 0.066 * h, 0.05 * h], { cap: 1, cap0: 1 }); }
    // ---- hair that moves, face, hat
    const { rx, ry } = D.headFrame(), nq = D.chain('nape'), rest = D.P('head', 0, f.type.sk.headC[1] - f.type.sk.headR[1] * 0.4 - 0.2, f.type.sk.headC[2] - f.type.sk.headR[2] * 0.95 - 0.02), swx = clamp(nq[2][0] - rest[0], -0.12, 0.12), swy = clamp(nq[2][1] - rest[1], -0.04, 0.1);
    if (back > -0.5) { D.begin(back > 0.1 ? zk + 0.026 : zk - 0.03); const Z = [], n = 7; Z.push(D.hu(-0.98, 0.2)); for (let i = 0; i < n; i++) { const x = -1 + (i + 0.5) / n * 2, p = D.hu(x * 1.05, -1.0 - 0.16 * (1 - x * x) - (i % 3 === 1 ? 0.12 : 0)), q0 = D.hu(-1 + (i + 1) / n * 2, -0.8); Z.push([p[0] + swx, p[1] + swy]); if (i < n - 1) Z.push([q0[0] + swx * 0.6, q0[1] + swy * 0.6]); } Z.push(D.hu(0.98, 0.2)); D.poly(c.hair, Z); for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.55; D.strip(c.hair_, [D.hu(x, -0.35), [D.hu(x * 1.05, -0.92)[0] + swx, D.hu(x * 1.05, -0.92)[1] + swy]], [0.012, 0.022], { print: 1, k: 0 }); } D.end(); }
    D.z = zk; D.head({ c, fringe: 'side', low: -0.72, vol: 1.08, open: 1.1, brow: 0.4, blush: 1 });
    if (front > 0.15 && near) { const p = D.hp(-0.62, -0.42), a = 0.5; D.begin(zk + 0.03); D.strip(c.hat, [[p[0] - 0.024 * Math.cos(a), p[1] - 0.024 * Math.sin(a)], [p[0] + 0.024 * Math.cos(a), p[1] + 0.024 * Math.sin(a)]], 0.02, { k: 0, print: 1 }); D.end(); } // a paper cut, mended with paper
    for (const s of ['R', 'L']) { const b = D.chain('lock' + s), v = D.face('head', s === 'R' ? 1 : -1, 0, 0) + D.face('head', 0, 0, 1) * 0.6; D.z = v > -0.1 ? zk + 0.035 : zk - 0.02; if (v < -0.75) continue; D.strip(c.hair, [b[0], b[1], b[2]], [0.05, 0.05, 0.012], { cap0: 1, k: 3 }); }
    hatParts(D, c, f, zc + 0.36, Math.max(0, back));
  },
  motion,
});
WB.traveller = { BELL, SPARK, R, PRINT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
