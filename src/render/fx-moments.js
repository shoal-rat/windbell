/* WB.fxMoments — the big moments of flight and duel (owner: arts, round 8r). Each has three beats: before (paper bends), the hit (a tear, a
   held breath of the camera: feel.js), after (scraps, flaps that flutter for a second). Few, large, opaque, folded; the traveller stays clear.
     hoop()         a ring is a hoop with one sheet of printed tissue stretched over it: it is drawn toward her in the last 0.18 s, tears from the
                    point where she goes through into ten flaps that curl outward and flutter, 8 s later it unrolls again. Called by verbs.js per ring
     loop           her own 环 when it closes: the same sheet, stretched and burst upward
     air cards      from ≈ 38 m/s on, and in a dive: at most four long feathers of paper unroll in the outer fifth of the picture and peel past
     wings          from ≈ 40 m/s on (whole at 48, a gold edge from 54) she draws two folded sheets behind her shoulders, like the wings of a paper dart
     pleats         out of a dive: a fan of pleats opens under her feet, the page below ripples
     cloud          through a hung cloud: it opens like a double page along a zigzag, its halves swing, cloud paper flies
     crests         low over water or the sea of cloud: two rows of cut scallops stand up beside her way and lie down again
     landing · leap a ring of torn strips and scallops runs out (in), petals hop, the standing world nods
     blow           a 妙 or 准 that costs a keeper paper: a cut star behind her, three to seven seals fly from the point of impact
     print          the last blow, and a 妙 that ends a movement: the picture is a two-colour cut for 3–4 frames (figures ink, all behind the keeper her
                    colour) — never with reduced motion or low flash, ≥ 0.6 s apart
   Everything goes through WB.fxPaper (facets of FP.pen, FP.bit); only the print has a program of its own. No per-frame allocation.
   Dev: WB.fxMoments.demo(kind) — 'cloud' 'land' 'leap' 'pleats' 'print' 'loop' 'blow' 'hoop' 'air' 'fresh' (a clean stage: all folded away, the ground under her looked up) · hold = seconds: the pieces stand at that age. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {}, FP = WB.fxPaper, FA = WB.fxArts, CO = WB.colour, V = WB.view; if (!FP || !FA) return;
const F = FP.F, ID = FP.ID, pen = FP.pen, C = FP.col, smooth = FP.smooth, rnd = FP.rnd, { st, ground, FIG } = FA, { tri, quad, push, pop, hinge, paper, stretch } = pen;
const TAU = Math.PI * 2, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), P3 = (c) => FP.pack(CO.lin(c)), hsh = (i) => { const q = Math.sin(i * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };
const CLOUDB = P3([0.80, 0.075, 236]), CLOUDC = P3([0.90, 0.040, 228]), DUST = P3([0.86, 0.045, 88]), WHITE = C('white'), GOLD = C('way'), VERM = C('wayD'), WIND = C('wind'), WINDD = C('windD'), PALE = C('pale'), INK = C('ink');
// the prints of the tissue: [sheet, its other side, ink, print kind, motifs per hoop radius]
const TISSUE = [
  [[0.905, 0.075, 68], [0.70, 0.165, 38], [0.70, 0.160, 42], 1, 5], [[0.855, 0.078, 222], [0.60, 0.120, 245], [0.60, 0.120, 238], 3, 4], [[0.870, 0.085, 6], [0.66, 0.175, 10], [0.68, 0.160, 10], 2, 4.5],
  [[0.880, 0.095, 146], [0.60, 0.115, 160], [0.62, 0.115, 154], 5, 5], [[0.850, 0.078, 302], [0.58, 0.125, 300], [0.60, 0.120, 300], 4, 5], [[0.925, 0.120, 96], [0.70, 0.150, 58], [0.72, 0.150, 66], 8, 6],
].map((q) => ({ a: P3(q[0]), b: P3(q[1]), i: P3(q[2]), k: q[3], per: q[4] }));
const TORN = 8, NSEC = 10, tear = new WeakMap(), TS = 6; // course → per ring [x, y of the tear in the hoop's plane, the way she went (±1), on the beat, when, her side of it in the last frame]
const tearOf = (co) => { let a = tear.get(co); if (!a || a.length !== co.pts.length * TS) { a = new Float64Array(co.pts.length * TS); /* (double: a time rounded up to a float would lie after the clock, and the tear be taken for one of a clock set back) */ for (let i = 0; i < co.pts.length; i++) { a[i * TS + 2] = 1; a[i * TS + 4] = -99; } tear.set(co, a); } return a; };
const hashOf = (id) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h; };
let ax = 1, ay = 0, az = 0, bx = 0, by = 1, bz = 0;
function plane(nx, ny, nz) { const u = Math.abs(ny) > 0.95 ? 1 : 0, v = u ? 0 : 1; ax = v * nz; ay = -u * nz; az = u * ny - v * nx; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; bx = ny * az - nz * ay; by = nz * ax - nx * az; bz = nx * ay - ny * ax; }
/** The sheet itself in the hoop's frame (radius 1, +z = the way of the course). open 0 whole … 1 torn; age s since the tear; bulge −1..1 along z. */
const W3 = [0, 0, 0]; let scale = 1;
function sheet(S, cx, cy, sg, gold, open, age, bulge, seed, clear, cut) {
  paper(S.a, S.b, gold ? GOLD : WHITE, 0.035, 0.35); if (cut) pen.print(cut, S.i, 1 / Math.max(0.1, scale)); else pen.print(S.k, S.i, S.per); const low = F.low, n = low ? 7 : NSEC, R = 0.965, m = 0.46, whole = open < 0.02, z1 = bulge * 0.6 * 0.34, z2 = bulge * 0.34;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + 0.3, a1 = a0 + TAU / n, x0 = Math.cos(a0) * R, y0 = Math.sin(a0) * R, x1 = Math.cos(a1) * R, y1 = Math.sin(a1) * R, mx0 = x0 + (cx - x0) * m, my0 = y0 + (cy - y0) * m, mx1 = x1 + (cx - x1) * m, my1 = y1 + (cy - y1) * m, h = hsh(i + seed), t = i & 1 ? 0.94 : 1.03; if (clear) { pen.world((x0 + x1) / 2, (y0 + y1) / 2, 0, W3); if (Math.hypot(W3[0] - F.eye[0], W3[1] - F.eye[1], W3[2] - F.eye[2]) < clear) continue; } // (a flap at the lens is left out: she and the way stay clear)
    push(); if (!whole) { const fl = Math.exp(-age * 1.5) * 0.34 * Math.sin(age * 19 + i * 1.7) + 0.07 * Math.sin(F.t * 5 + i * 2.3), th = sg * (open * (1.5 + 0.62 * h) + fl * open); hinge(x0, y0, 0, x1 - x0, y1 - y0, 0, th); }
    quad(x1, y1, 0, x0, y0, 0, mx0, my0, z1, mx1, my1, z1, whole ? 0 : 10, t); // (its printed side looks at whoever comes)
    if (!whole) hinge(mx0, my0, z1, mx1 - mx0, my1 - my0, 0, sg * open * (0.75 + 0.6 * h));
    tri(mx1, my1, z1, mx0, my0, z1, cx, cy, z2, whole ? 0 : 6, t * 0.97); pop();
  }
}
/** One ring of a 风径. since: s since it was flown (99 = whole), d its distance from the eye, k0 0..1 folded away … there, bare: its petals are not drawn now, so the hoop itself is drawn here (it rings and quivers). → since, as she really passed. */
function hoop(co, k, nrm, since, d, k0, s, bare) {
  const p = co.pts[k], a = tearOf(co), o = k * TS, S = TISSUE[(co.tissue === undefined ? (co.tissue = hashOf(co.id) % TISSUE.length) : co.tissue)], R = co.r * 0.97, far = 1 - smooth(150, 190, d); if (k0 * far < 0.03) return since;
  { const P = s && s.p, x = P ? P.pos.x - p.x : 0, y = P ? P.pos.y - p.y : 0, z = P ? P.pos.z - p.z : 9, h = x * nrm.x + y * nrm.y + z * nrm.z, h0 = a[o + 5], v = P ? P.vel.x * nrm.x + P.vel.y * nrm.y + P.vel.z * nrm.z : 0; a[o + 5] = h; if (P && F.t - a[o + 4] > TORN + 0.9 && x * x + y * y + z * z - h * h < R * R * 1.04 && (h * h0 < 0 && Math.abs(h - h0) < 6 || h * v < 0 && Math.abs(h) < 0.7 + Math.abs(v) * 0.012)) { passed(co, k, nrm, s, false); const C1 = s.course; if (k && !(C1 && C1.id === co.id && C1.i === k) && WB.feel && WB.feel.bump) WB.feel.bump(0.5); } /* (at the touch, before the paper could hide her; a ring that is not her next one has no event of its own) */ if (F.t < a[o + 4]) a[o + 4] = -99; since = Math.min(since, F.t - a[o + 4]); if (api.hold !== null && since < 90) since = Math.min(since, api.hold); } // whichever way and in whatever order: who goes through paper tears it
  let open = 0, bulge = 0.12 * Math.sin(F.t * 1.6 + k), wob = 0, age = since, P = s && s.p; if (since < TORN) { open = 1 - Math.exp(-since * 15); wob = 0.16 * Math.exp(-since * 3.2) * Math.sin(since * 34); } else if (since < TORN + 0.9) { const u = (since - TORN) / 0.9; open = 1 - st(u, 0, 1); age = 9; }
  plane(nrm.x, nrm.y, nrm.z); if (open < 0.02 && P) { const x = P.pos.x - p.x, y = P.pos.y - p.y, z = P.pos.z - p.z, h = x * nrm.x + y * nrm.y + z * nrm.z, v = P.vel.x * nrm.x + P.vel.y * nrm.y + P.vel.z * nrm.z, tt = Math.abs(v) > 4 ? -h / v : 9, qx = (x * ax + y * ay + z * az) / R, qy = (x * bx + y * by + z * bz) / R; if (tt > 0 && tt < 0.18 && qx * qx + qy * qy < 1.1) { bulge = -Math.sign(v) * Math.min(smooth(0.18, 0, tt), Math.max(0, Math.abs(h) - 1.1) / (0.34 * R)); a[o] = Math.max(-0.5, Math.min(0.5, qx)); a[o + 1] = Math.max(-0.5, Math.min(0.5, qy)); } }
  const c = Math.cos(wob), n = Math.sin(wob), nx = nrm.x * c + bx * n, ny = nrm.y * c + by * n, nz = nrm.z * c + bz * n, ux = bx * c - nrm.x * n, uy = by * c - nrm.y * n, uz = bz * c - nrm.z * n; FP.basis(ax, ay, az, ux, uy, uz, nx, ny, nz); scale = R * (0.3 + 0.7 * k0) * (0.2 + 0.8 * far); if (bare || since < 1.6) { FP.face(nx, ny, nz, ux, uy, uz); FP.put(ID.hoop, p.x, p.y, p.z, scale * 1.03, S.b, WHITE, 0, 0.45, 0, Math.max(0.02, 1.2 * d * F.px / R)); FP.basis(ax, ay, az, ux, uy, uz, nx, ny, nz); } pen.at(p.x, p.y, p.z, scale); sheet(S, a[o], a[o + 1], a[o + 2] || 1, a[o + 3] > 0.5, open, age, bulge, k * 7, since < 0.5 ? 0 : 6, 9 + (co.tissue + k) % 3); return since;
}
/** She goes through ring k of course co: where, which way, on the beat or not; scraps fly on with her. */
function passed(co, k, nrm, s, big) {
  const P = s && s.p, a = tearOf(co), o = k * TS, p = co.pts[k], R = co.r, again = F.t - a[o + 4] < 0.4 && F.t >= a[o + 4]; if (!P) return; if (again) { if (big) a[o + 3] = 1; return; } a[o + 4] = F.t; plane(nrm.x, nrm.y, nrm.z); const V3 = P.vel, x = P.pos.x - p.x, y = P.pos.y - p.y, z = P.pos.z - p.z, sg = V3.x * nrm.x + V3.y * nrm.y + V3.z * nrm.z >= 0 ? 1 : -1;
  a[o] = Math.max(-0.5, Math.min(0.5, (x * ax + y * ay + z * az) / R)); a[o + 1] = Math.max(-0.5, Math.min(0.5, (x * bx + y * by + z * bz) / R)); a[o + 2] = sg; a[o + 3] = big ? 1 : 0; const S = TISSUE[co.tissue || 0], n = F.low ? 10 : big ? 38 : 26;
  for (let i = 0; i < n; i++) { const an = rnd() * TAU, r = R * (0.3 + 0.55 * rnd()), c = Math.cos(an), q = Math.sin(an), ox = ax * c + bx * q, oy = ay * c + by * q, oz = az * c + bz * q, v = 0.7 + 0.42 * rnd(), w = 3 + 5 * rnd(), gd = big && i % 4 === 0; FP.bit(i % 3 === 0 ? ID.paper : i % 3 === 1 ? ID.shard : ID.slip, p.x + ox * r, p.y + oy * r, p.z + oz * r, V3.x * v + ox * w, V3.y * v + oy * w + 1.2, V3.z * v + oz * w, 0.13 + 0.2 * rnd(), 1.1 + 0.9 * rnd(), gd ? GOLD : i & 1 ? S.a : S.b, i & 1 ? S.b : S.a, 1.5, 2.6, 1.3, 5 + 4 * rnd(), 0, 0, 0.3, 0); }
}

// ================================================================== pieces that live for a second
const NM = 14, PC = []; for (let i = 0; i < NM; i++) PC.push({ on: false, kind: '', t: 0, dur: 1, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, s: 1, a: 0, b: 0, seed: 0, L: null }); let pi = 0;
function piece(kind, dur, x, y, z, dx, dy, dz, s, a, b) { const p = PC[pi = (pi + 1) % NM]; p.on = true; p.kind = kind; p.t = 0; p.dur = dur; p.x = x; p.y = y; p.z = z; p.dx = dx; p.dy = dy; p.dz = dz; p.s = s; p.a = a; p.b = b; p.seed = (rnd() * 997) | 0; return p; }
const ZIG = [0.09, -0.11, 0.12, -0.10, 0.11, -0.09];
const PLAY = {
  /** The double page of a cloud: two leaves with a zigzag between them and three round heads each, hinged at their outer edges. +z = her way. */
  cloud(p, k, T) {
    const t = p.t, op = st(clamp01((t - 0.06) / 0.5), 0, 1), shut = smooth(0.58, 1, k), g = Math.min(1, t / 0.07); let hx = p.dz, hz = -p.dx; const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l; // (right of her way, level)
    FP.basis(hx, 0, hz, p.dy * hz, p.dz * hx - p.dx * hz, -p.dy * hx, p.dx, p.dy, p.dz); pen.at(p.x, p.y + p.s * 0.25 * shut, p.z, p.s * (1 - 0.75 * shut) * (0.7 + 0.3 * g)); const H = 0.6;
    for (let L = 0; L < 2; L++) for (let m = -1; m <= 1; m += 2) {
      push(); if (L) { pen.move(0, 0.07, 0.14); } hinge(m * 1.0, 0, 0, 0, 1, 0, m * (op * (1.0 - 0.2 * L) + 0.16 * Math.exp(-t * 2.2) * Math.sin(t * 15) * op)); if (L) { stretch(1.1, 1.08, 1); } paper(L ? p.b : p.a, L ? p.a : p.b, WHITE, 0.022, 0.5); pen.print(1, L ? CLOUDC : CLOUDB, L ? 0.42 : 0.6);
      for (let j = 0; j < 5; j++) { const y0 = -H + j / 5 * 2 * H, y1 = y0 + 2 * H / 5, z0 = ZIG[j], z1 = ZIG[j + 1], e = m * 0.72, q = j & 1 ? 0.96 : 1.02, ed = (j === 0 ? 1 : 0) | (j === 4 ? 4 : 0); if (m > 0) quad(z0, y0, 0, e, y0, 0, e, y1, 0, z1, y1, 0, ed | 8, q); else quad(e, y0, 0, z0, y0, 0, z1, y1, 0, e, y1, 0, ed | 2, q); }
      for (let b = 0; b < 3; b++) { const cy = (b - 1) * 0.4, r = b === 1 ? 0.34 : 0.27, n = F.low ? 4 : 6; for (let i = 0; i < n; i++) { const a0 = -Math.PI / 2 + i / n * Math.PI, a1 = a0 + Math.PI / n, x0 = m * (0.72 + Math.cos(a0) * r), y0 = cy + Math.sin(a0) * r, x1 = m * (0.72 + Math.cos(a1) * r), y1 = cy + Math.sin(a1) * r, zz = b === 1 ? 0.02 : 0; if (m > 0) tri(m * 0.72, cy, zz, x0, y0, zz, x1, y1, zz, 2, b === 1 ? 1.04 : 0.98); else tri(m * 0.72, cy, zz, x1, y1, zz, x0, y0, zz, 2, b === 1 ? 1.04 : 0.98); } }
      pop(); }
  },
  /** Out of the dive: nine pleats open under her, stand, and fold away behind. */
  pleats(p, k, T, s) { const P = s && s.p ? s.p.pos : p, o = Math.min(clamp01(p.t / 0.16), 1 - smooth(0.62, 1, k)), x = P.x, y = P.y - 0.75, z = P.z, fx = p.dx, fz = p.dz; if (o < 0.03) return; faceDown(-fz, 0, fx, -fx * 0.45, -0.89, -fz * 0.45); pen.at(x, y, z, 2.9 * (0.7 + 0.3 * o)); push(); hinge(0, 0, 0, 0, 1, 0, Math.PI); FIG.fan(o, WHITE, WIND, WINDD, WHITE, 1); pop(); },
  /** The page takes her weight: scallops run outward, strips flip up. out −1: they run in and lift her. */
  land(p, k, T) { const u = p.s < 0 ? 1 - k : k, R = 0.7 + 3.0 * Math.abs(p.s) * (1 - Math.pow(1 - u, 2.2)), h = 0.62 * Math.abs(p.s) * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.14)); FA.crests(p.x, p.y + 0.05, p.z, R, 11, h, p.a, p.b, 0, 0, p.dx > 0); FA.crests(p.x, p.y + 0.02, p.z, R * 0.6, 8, h * 0.6, p.b, p.a, 0.5, 0, p.dx > 0); }, // (dx 1: on land)
  /** Behind a struck keeper: a star of eleven torn rays, two sheets, it opens in 60 ms, turns a little and folds from the tips. */
  star(p, k, T) { const o = Math.min(1, p.t / 0.06) * (1 - smooth(0.55, 1, k)); if (o < 0.04) return; for (let L = 0; L < 2; L++) { FP.faceEye(p.x + F.fwd[0] * 0.25 * (1 - L), p.y + F.fwd[1] * 0.25 * (1 - L), p.z + F.fwd[2] * 0.25 * (1 - L), p.seed + (L ? 0.14 : -0.1) * k + L * 0.28); pen.at(p.x + F.fwd[0] * 0.25 * (1 - L), p.y + F.fwd[1] * 0.25 * (1 - L), p.z + F.fwd[2] * 0.25 * (1 - L), p.s * (L ? 0.74 : 1.1)); paper(L ? WHITE : p.a, p.b, L ? p.a : WHITE, 0.05, 0.4); const n = F.low ? 7 : 11; for (let i = 0; i < n; i++) { const a0 = i / n * TAU, h = (i & 1 ? 1 : 0.68) * (0.9 + 0.2 * hsh(i + p.seed)) * o, w = Math.PI / n * 0.98, r0 = 0.36 * (0.5 + 0.5 * o); push(); hinge(0, 0, 0, Math.cos(a0 + 1.5708), Math.sin(a0 + 1.5708), 0, 0.22 * (1 - o)); tri(0, 0, 0, Math.cos(a0 - w) * r0, Math.sin(a0 - w) * r0, 0, Math.cos(a0) * h, Math.sin(a0) * h, 0, 2, 1.03); tri(0, 0, 0, Math.cos(a0) * h, Math.sin(a0) * h, 0, Math.cos(a0 + w) * r0, Math.sin(a0 + w) * r0, 0, 2, 0.93); pop(); } } },
  /** A closed 环: the sheet stretched in it bursts upward. */
  loop(p, k, T) { const t = p.t, open = t < 0.12 ? 0 : 1 - Math.exp(-(t - 0.12) * 11), S = TISSUE[1]; FP.basis(1, 0, 0, 0, 0, -1, 0, 1, 0); scale = p.s * smooth(0, 0.08, t) * (1 - 0.5 * smooth(0.6, 1, k)); if (scale < 0.1) return; pen.at(p.x, p.y, p.z, scale); sheet(S, 0, 0, 1, true, open * (1 - 0.2 * k), Math.max(0, t - 0.12), t < 0.12 ? -smooth(0, 0.12, t) : 0, p.seed, 7.5, 9); },
};
function faceDown(xx, xy, xz, yx, yy, yz) { const l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l; FP.basis(xx, xy, xz, yx, yy, yz, xy * yz - xz * yy, xz * yx - xx * yz, xx * yy - xy * yx); }

// ================================================================== air: cards at the rim, wings, crests
/* [duelview] 8s: at most four long feathers of paper (low 2), 9–16 m by 0.4–0.7 m, folded along a ridge, one printed line. Each flies with the wind at 0.6 of
   her speed and lies beside her way, so that it stands in the outer fifth of the picture: every point of it has no width before it is there (it unrolls from its near
   end), none within 5 m of the lens, none before a ring, none in the left 45 % × lower 35 % where the slips are read. By night they take the violet of the sky. */
const NA = 4, NS = 7, AC = []; for (let i = 0; i < NA; i++) AC.push({ on: false, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, dx: 0, dy: 0, dz: 1, L: 10, w: 1, t: 0, life: 2, k: 0, hid: 0, hr: false, hk: 1, W: new Float32Array(NS) });
const WP = [0.02, 0.6, 0.94, 1, 0.82, 0.46, 0.02], SEAT = [0.86, 0.16, -0.88, 0.40, 0.70, 0.86, -0.52, 0.93]; // width along a feather · where its middle stands (half pictures from the point she flies to) when it is ZC metres off
const ZC = 9.5, AFRONT = [0.955, 0.018, 236], ABACK = [0.80, 0.085, 236], ALINE = [0.70, 0.105, 238], NFRONT = [0.50, 0.105, 296], NBACK = [0.38, 0.115, 288], NLINE = [0.63, 0.110, 304]; let aNight = -1, aF = 0, aB = 0, aL = 0;
function airPaper() { const n = Math.round(F.night * 12) / 12; if (n === aNight) return; aNight = n; const m = (d, k) => { const a = CO.lin(d), b = CO.lin(k); return FP.pack([a[0] + (b[0] - a[0]) * n, a[1] + (b[1] - a[1]) * n, a[2] + (b[2] - a[2]) * n]); }; aF = m(AFRONT, NFRONT); aB = m(ABACK, NBACK); aL = m(ALINE, NLINE); }
/** How much of its width a feather has at a point of the world: 0 in the middle of the picture, near the lens and where the slips stand. */
function rimAt(x, y, z) {
  const e = F.eye, a = x - e[0], b = y - e[1], c = z - e[2], zf = a * F.fwd[0] + b * F.fwd[1] + c * F.fwd[2]; if (zf < 0.8) return Math.hypot(a, b, c) > 5 ? 1 : 0;
  const u = (a * F.right[0] + b * F.right[1] + c * F.right[2]) / (zf * F.tan * F.asp), v = (a * F.up[0] + b * F.up[1] + c * F.up[2]) / (zf * F.tan), k = smooth(0.61, 0.76, Math.max(Math.abs(u), Math.abs(v))) * smooth(5.2, 7.5, Math.hypot(a, b, c));
  return k <= 0 ? 0 : k * (u < 0.06 ? smooth(-0.22, -0.06, v) : smooth(-0.5, -0.3, v));
}
const QP = [0, 0]; // a point in the picture, in half heights; → its depth (≥ 1 m)
function inPicture(x, y, z) { const e = F.eye, a = x - e[0], b = y - e[1], d = z - e[2], zf = Math.max(1, a * F.fwd[0] + b * F.fwd[1] + d * F.fwd[2]); QP[0] = (a * F.right[0] + b * F.right[1] + d * F.right[2]) / (zf * F.tan); QP[1] = (a * F.up[0] + b * F.up[1] + d * F.up[2]) / (zf * F.tan); return zf; }
/** Does a feather lie before a ring (nearer than 120 m ahead) in the picture? */
function beforeRing(c) {
  const e = F.eye, h = c.L * 0.5; inPicture(c.x - c.dx * h, c.y - c.dy * h, c.z - c.dz * h); const x0 = QP[0], y0 = QP[1]; inPicture(c.x + c.dx * h, c.y + c.dy * h, c.z + c.dz * h); const dx = QP[0] - x0, dy = QP[1] - y0, l2 = dx * dx + dy * dy || 1, L = WB.world.courses;
  for (let i = 0; i < L.length; i++) { const co = L[i]; for (let j = 0; j < co.pts.length; j++) { const p = co.pts[j]; if (Math.abs(p.x - e[0]) > 120 || Math.abs(p.z - e[2]) > 120 || Math.abs(p.y - e[1]) > 120 || (p.x - e[0]) * F.fwd[0] + (p.y - e[1]) * F.fwd[1] + (p.z - e[2]) * F.fwd[2] < 6) continue; const zf = inPicture(p.x, p.y, p.z), u = Math.max(0, Math.min(1, ((QP[0] - x0) * dx + (QP[1] - y0) * dy) / l2)); if (Math.hypot(QP[0] - x0 - dx * u, QP[1] - y0 - dy * u) < co.r * 1.3 / (zf * F.tan) + 0.06) return true; } }
  return false;
}
/** Feather i starts z metres ahead of the eye, along (vx, vy, vz). */
function seat(c, i, z, vx, vy, vz, j1, j2) {
  const e = F.eye, rt = F.right, up = F.up, hx = (SEAT[i * 2] + 0.10 * j1) * F.tan * F.asp * ZC, hy = (SEAT[i * 2 + 1] + 0.12 * j2) * F.tan * ZC, q = Math.hypot(hx, hy) || 1; c.x = e[0] + vx * z + rt[0] * hx + up[0] * hy; c.y = e[1] + vy * z + rt[1] * hx + up[1] * hy; c.z = e[2] + vz * z + rt[2] * hx + up[2] * hy;
  c.nx = -(rt[0] * hx + up[0] * hy) / q; c.ny = -(rt[1] * hx + up[1] * hy) / q; c.nz = -(rt[2] * hx + up[2] * hy) / q; c.dx = vx; c.dy = vy; c.dz = vz; c.t = 0; c.on = true; c.hid = 0; c.hk = 1;
}
function airCards(s, p, sp, dt, frozen, amount) {
  const e = F.eye, fw = F.fwd, want = Math.round((F.low ? 2 : NA) * amount); let live = 0; for (let i = 0; i < NA; i++) if (AC[i].on) live++; const vx = p.vel.x / (sp || 1), vy = p.vel.y / (sp || 1), vz = p.vel.z / (sp || 1); if (!live && !want && !api.air) return; airPaper();
  for (let i = 0; i < NA; i++) {
    const c = AC[i]; if (api.air) { seat(c, i, ZC + 1.5 * (i & 1), vx, vy, vz, 0, 0); c.L = 10 + 1.8 * i; c.w = 0.24 + 0.03 * i; c.t = 0.5; c.life = 1e9; }
    if (c.on && !frozen) { c.t += dt; c.x += p.vel.x * 0.62 * dt; c.y += p.vel.y * 0.62 * dt; c.z += p.vel.z * 0.62 * dt; } if (c.on) { const zf = (c.x - e[0]) * fw[0] + (c.y - e[1]) * fw[1] + (c.z - e[2]) * fw[2]; if (zf < -c.L * 0.5 || c.t > c.life) { c.on = false; live--; } }
    if (!c.on && live < want && (!F.low || i < 2) && !frozen && rnd() < dt * 5) { seat(c, i, 21 + 6 * rnd(), vx, vy, vz, rnd() * 2 - 1, rnd() * 2 - 1); c.L = 10 + 6 * rnd(); c.w = 0.24 + 0.11 * rnd(); c.life = 3; c.k = (rnd() * 97) | 0; live++; }
    if (!c.on) continue; c.hid -= Math.max(dt, 0.001); if (c.hid <= 0) { c.hid = 0.12; c.hr = beforeRing(c); if (c.t < 0.02 || api.air) c.hk = c.hr ? 0 : 1; } c.hk += ((c.hr ? 0 : 1) - c.hk) * Math.min(1, dt * 14);
    const o = Math.min(clamp01(c.t / 0.2), clamp01((c.life - c.t) / 0.3)) * (0.5 + 0.5 * amount) * c.hk; if (o < 0.04) continue; let any = 0;
    for (let j = 0; j < NS; j++) { const h = (j / (NS - 1) - 0.5) * c.L; any = Math.max(any, c.W[j] = WP[j] * c.w * o * rimAt(c.x + c.dx * h, c.y + c.dy * h, c.z + c.dz * h)); } if (any < 0.02) continue;
    FP.along(c.dx, c.dy, c.dz, c.nx - fw[0] * 0.55, c.ny - fw[1] * 0.55, c.nz - fw[2] * 0.55); pen.at(c.x, c.y, c.z, 1); // (its face leans a little to her)
    const wh = c.k % 3 !== 1, A = wh ? aF : aB, Bk = wh ? aB : aF, per = 1 / (c.w * 0.92); let yy = -0.5 * c.L, z0 = 0.05 * c.L; const st1 = c.L / (NS - 1);
    for (let j = 0; j < NS - 1; j++) { const w0 = c.W[j], w1 = c.W[j + 1], u = (j + 1) / (NS - 1) * 2 - 1, z1 = 0.05 * c.L * u * u + 0.10 * Math.sin(F.t * 3.4 + c.k + j), y1 = yy + st1, h0 = w0 * 0.42, h1 = w1 * 0.42; if (w0 + w1 > 0.01) { paper(A, Bk, aL, 0.028, 0.35); if (wh) pen.print(8, aL, per); quad(0, yy, z0 + h0, w0, yy, z0, w1, y1, z1, 0, y1, z1 + h1, 2, 1.03); paper(A, Bk, aL, 0.028, 0.35); quad(-w0, yy, z0, 0, yy, z0 + h0, 0, y1, z1 + h1, -w1, y1, z1, 8, 0.9); } yy = y1; z0 = z1; }
  }
}
let wing = 0;
function wings(p, sp, dt) {
  if (sp < 2) { wing = 0; return; } const want = p.lane || sp < 30 ? 0 : smooth(39, 48, sp); wing += (want - wing) * Math.min(1, dt * (want > wing ? 6 : 4)); if (wing < 0.03) return; const o = st(wing, 0, 1), P = p.pos, fx = p.vel.x / sp, fy = p.vel.y / sp, fz = p.vel.z / sp, full = sp > 54; let rx = F.right[0], ry = F.right[1], rz = F.right[2]; const c = rx * fx + ry * fy + rz * fz; rx -= fx * c; ry -= fy * c; rz -= fz * c; const l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l; // right, her way made square to it, up = way × right
  const ux = fy * rz - fz * ry, uy = fz * rx - fx * rz, uz = fx * ry - fy * rx; FP.basis(rx, ry, rz, ux, uy, uz, fx, fy, fz); pen.at(P.x, P.y, P.z, 1); const fl = 0.05 * Math.sin(F.t * 24), d = 0.34 * o;
  const G = WB.cards && WB.cards.grow && WB.actors && WB.actors.traveller ? WB.cards.grow(WB.actors.traveller) : 1; stretch(G, G, G); for (let m = -1; // [duelview] 8s two narrow sheets no wider than her own arms, as large as she is drawn
    m <= 1; m += 2) { paper(WHITE, WIND, full ? GOLD : PALE, 0.035, 0.35).print(1, WIND, 2.6); push(); hinge(m * 0.36, 0.12, 0, 0, 0, 1, m * (d + fl));
    FA.tri2(m < 0, m * 0.36, 0.16, 0.30, m * (0.36 + 0.34 * o), -0.18, -1.05, m * 0.34, -0.36, -0.80, 6, 0.86); FA.tri2(m < 0, m * 0.36, 0.16, 0.30, m * (0.36 + 0.92 * o), 0.02, -0.92, m * (0.36 + 0.34 * o), -0.18, -1.05, 3, 1.04); pop(); }
}
const NC = 36, CR = []; for (let i = 0; i < NC; i++) CR.push({ on: false, x: 0, y: 0, z: 0, ox: 0, oz: 0, vx: 0, vz: 1, t: 0, s: 1, k: 0 }); let ci = 0, crAcc = 0, surfT = 0, surf = 0, surfY = 0; const cov = { water: 0, waterY: 0 };
/** What lies under her: 0 ground · 1 water · 2 the sea of cloud. */
function surfaceOf(P) { const W = WB.world, q = W.surface(P.x, P.z, P.y + 0.5), M = W.MIRROR; if (!q || q.y < W.FLOOR_Y - 1) { surf = 2; surfY = W.FLOOR_Y; return; } surf = 0; surfY = q.y; if (M && Math.hypot(P.x - M.x, P.z - M.z) < M.r && q.y < M.level + 0.4) { surf = 1; surfY = M.level; return; } if (q.island && W.cover) { cov.water = 0; W.cover(q.island, P.x, P.z, cov); if (cov.water > 0.3 && cov.waterY >= q.y - 0.3) { surf = 1; surfY = cov.waterY; } } }
/** One round head of a cut wave: a fan of four over its foot at (x, 0). */
function lobe(x, r, h, z, t) { let px = x + r, py = -0.12; for (let i = 1; i <= 4; i++) { const a = Math.PI * i / 4, qx = x + Math.cos(a) * r, qy = i === 4 ? -0.12 : Math.sin(a) * h; tri(x, -0.12, z, px, py, z, qx, qy, z, 2, t * (i & 1 ? 1 : 0.96)); px = qx; py = qy; } }
function crestRows(s, p, sp, dt, frozen) {
  const P = p.pos, low = p.low || 0; surfT -= dt; if (low > 0.05 && surfT <= 0) { surfT = 0.12; surfaceOf(P); }
  if (!frozen && low > 0.25 && sp > 20 && surf) { crAcc += dt * sp; const step = surf === 2 ? 3.4 : 2.5; while (crAcc > step) { crAcc -= step; const vx = p.vel.x / sp, vz = p.vel.z / sp; for (let m = -1; m <= 1; m += 2) { const c = CR[ci = (ci + 1) % NC], off = (surf === 2 ? 2.6 : 1.7) + 0.5 * rnd(); c.on = true; c.t = -0.03 * rnd(); c.x = P.x + vx * sp * 0.16 + vz * m * off; c.z = P.z + vz * sp * 0.16 - vx * m * off; c.y = surf === 2 ? Math.max(surfY, P.y - 7) : surfY; c.ox = vz * m; c.oz = -vx * m; c.vx = vx; c.vz = vz; c.s = (surf === 2 ? 1.7 : 1.15) * (0.75 + 0.5 * rnd()) * (0.5 + 0.5 * low) * Math.min(1.3, sp / 42); c.k = surf; } } }
  for (let i = 0; i < NC; i++) { const c = CR[i]; if (!c.on) continue; if (!frozen) c.t += dt; const u = c.t / 0.7; if (u >= 1) { c.on = false; continue; } if (u <= 0) continue; const h = c.s * Math.sin(Math.PI * Math.pow(u, 0.6)), w = c.s * (0.75 + 0.35 * u), x = c.x + c.ox * 1.4 * u, z = c.z + c.oz * 1.4 * u, near = smooth(2, 5, Math.hypot(x - F.eye[0], c.y - F.eye[1], z - F.eye[2])); if (near < 0.05 || h < 0.03) continue; // it stands up, leans outward, lies down
    let nx = -0.76 * c.vx - 0.65 * c.ox, nz = -0.76 * c.vz - 0.65 * c.oz; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl; FP.basis(nz, 0, -nx, 0, 1, 0, nx, 0, nz); pen.at(x, c.y, z, near); // (like the two arms of a bow wave: seen from behind each shows its face)
    push(); hinge(0, 0, 0, 1, 0, 0, -0.5 - 0.7 * u); const B = c.k === 2 ? CLOUDB : WIND; paper(WHITE, B, WHITE, 0.05, 0.3); lobe(-w * 0.74, w * 0.5, h * 0.62, -0.05, 0.94); lobe(w * 0.74, w * 0.5, h * 0.7, -0.05, 0.98); lobe(0, w * 0.66, h, 0, 1.02); paper(B, WHITE, WHITE, 0.035, 0.3); if (!F.low) lobe(-w * 0.42, w * 0.4, h * 0.44, 0.05, 1); lobe(w * 0.36, w * 0.46, h * 0.52, 0.07, 0.97); pop(); }
}

// ================================================================== what has just happened: landing, leap, pull-out, a cloud in the way
const PS = { floor: true, floorT: 1, airT: 0, vy: 0, dive: 0, pull: 0, cloud: null, cloudT: 0, gap: 0, x: 0, y: 0, z: 0, ok: false };
const ripple = (x, z, k) => { if (V && V.page && !(WB.feel && WB.feel.settings.reduced)) V.page({ x, z, ripple: k }); };
function dust(P, y, n, v, up) { for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd() * 0.3, c = Math.cos(a), q = Math.sin(a), pet = i % 3 === 0; if (up) FP.bit(pet ? ID.petal : ID.slip, P.x + c * 2, y + 0.1, P.z + q * 2, -c * v * 0.6 + PS.lx, 3.5 + 2.5 * rnd(), -q * v * 0.6 + PS.lz, 0.1 + 0.06 * rnd(), 0.9, pet ? C('b_petal') : WHITE, PALE, 1.4, 5, 0.8, 5); else FP.bit(pet ? ID.petal : ID.slip, P.x + c * 0.5, y + 0.12, P.z + q * 0.5, c * v * (0.8 + 0.5 * rnd()), pet ? 3.4 + 1.5 * rnd() : 0.9 + rnd(), q * v * (0.8 + 0.5 * rnd()), 0.1 + 0.07 * rnd(), pet ? 1.3 : 0.75, pet ? C('b_petal') : i & 1 ? WHITE : DUST, PALE, 2.6, pet ? 5 : 3, 0.7, 5); } }
PS.lx = PS.lz = 0;
function watch(s, p, sp, dt) {
  const P = p.pos, vy = p.vel.y, jump = PS.ok && Math.hypot(P.x - PS.x, P.y - PS.y, P.z - PS.z) > 20 + 140 * dt; PS.x = P.x; PS.y = P.y; PS.z = P.z; PS.ok = true; if (jump) { PS.floor = !!p.floor; PS.airT = 0; PS.dive = 0; PS.vy = 0; PS.cloud = null; return; }
  const fl = !!p.floor; PS.lx = p.vel.x * 0.4; PS.lz = p.vel.z * 0.4;
  if (fl && !PS.floor && PS.airT > 0.4) { const v = Math.max(-PS.vy, sp * 0.25); if (v > 3) { surfaceOf(P); const g = p.ground !== undefined ? p.ground : P.y - 1, k = Math.min(1, v / 16), wet = surf === 1; piece('land', 0.7, P.x, Math.max(g, P.y - 1.4), P.z, wet ? 0 : 1, 1, 0, 0.55 + 0.6 * k, wet ? WIND : WHITE, wet ? WHITE : DUST); dust(P, Math.max(g, P.y - 1.2), F.low ? 8 : Math.round(12 + 14 * k), 4 + 4 * k, false); if (k > 0.4) ripple(P.x, P.z, 0.05 + 0.07 * k); if (WB.feel && WB.feel.bump) WB.feel.bump(k); } }
  if (!fl && PS.floor && PS.floorT > 0.15 && vy > 2) { const g = p.ground !== undefined ? p.ground : P.y - 1; piece('land', 0.5, P.x, Math.max(g, P.y - 1.6), P.z, 1, 1, 0, -0.75, WHITE, WIND); dust(P, Math.max(g, P.y - 1.4), F.low ? 6 : 14, 5, true); }
  if (fl) { PS.airT = 0; PS.floorT += dt; } else { PS.airT += dt; PS.floorT = 0; } PS.floor = fl; PS.vy = vy;
  PS.pull -= dt; if (vy < -15) PS.dive += dt; else { if (PS.dive > 0.35 && vy > -7 && sp > 26 && PS.pull <= 0) { PS.pull = 1.6; const h = Math.hypot(p.vel.x, p.vel.z) || 1; piece('pleats', 0.85, P.x, P.y, P.z, p.vel.x / h, 0, p.vel.z / h, 1, WHITE, WIND); surfaceOf(P); const below = P.y - surfY; if (below < 60) { ripple(P.x, P.z, 0.2 * (1 - below / 90)); if (surf && below < 26) { piece('land', 1.1, P.x, surfY, P.z, 0, 1, 0, 2.6, WHITE, WIND); } } if (WB.feel && WB.feel.bump) WB.feel.bump(0.7); } if (vy > -7) PS.dive = 0; }
  // a hung cloud right ahead: it is a page, and she goes through it
  PS.gap -= dt; if (PS.gap <= 0 && sp > 14 && s.phase === 'explore') { const ST = WB.skyCumulus && WB.skyCumulus.stage; PS.cloudT -= dt; if (ST && PS.cloudT <= 0) { PS.cloudT = 0.05; const x = P.x + p.vel.x * 0.24, y = P.y + p.vel.y * 0.24, z = P.z + p.vel.z * 0.24; let inside = false; for (let i = 0; i < ST.length; i++) { const c = ST[i], dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > c.w * c.w * 0.5 || y < c.y - 2 || y > c.y + c.w * 0.62 * c.hs) continue; inside = true; if (PS.cloud === c) { PS.gap = 0.3; break; } PS.cloud = c; PS.gap = 3; cloudBreak(x, y, z, p, sp, Math.min(12, c.w * 0.3)); break; } if (!inside) PS.cloud = null; } }
}
function cloudBreak(x, y, z, p, sp, size) { piece('cloud', 1.5, x, y, z, p.vel.x / sp, p.vel.y / sp, p.vel.z / sp, size, WHITE, CLOUDB); const n = F.low ? 10 : 30, v = p.vel; for (let i = 0; i < n; i++) { const a = rnd() * TAU, r = 1.4 + size * 0.5 * rnd(), ox = F.right[0] * Math.cos(a) + F.up[0] * Math.sin(a), oy = F.right[1] * Math.cos(a) + F.up[1] * Math.sin(a), oz = F.right[2] * Math.cos(a) + F.up[2] * Math.sin(a), k = 0.35 + 0.5 * rnd(); FP.bit(i % 3 ? ID.fan : ID.paper, x + ox * r, y + oy * r, z + oz * r, v.x * k + ox * 5, v.y * k + oy * 5, v.z * k + oz * 5, 0.24 + 0.34 * rnd(), 1.5 + rnd(), i % 4 ? WHITE : CLOUDC, CLOUDB, 1.3, 1.4, 1.2, 3 + 3 * rnd(), 0, 0.14, 0.25, 0); } if (WB.feel && WB.feel.bump) WB.feel.bump(0.5); }

// ================================================================== the print: two colours for two frames
const PR = { n: 0, last: -9, miao: -9, zhun: -9, col: new Float32Array(3), ink: new Float32Array(3), z: 0, flip: 0 }; let g = null, prog = null, mesh = null, failed = false;
const PV = `
#include <frame>
layout(location=0) in vec2 aPos; uniform float uZ; void main() { gl_Position = vec4(aPos, uZ, 1.0); }`;
const PF = `
#include <frame>
#include <lighting>
uniform vec3 uC; out vec4 oColor; void main() { oColor = vec4(uC * wbWhite(), 1.0); }`;
const FARS = { blend: 'off', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none' }, NEARS = { blend: 'off', depthTest: true, depthWrite: false, depthFunc: 'greater', cull: 'none' };
function print(s, frames) { const S = WB.feel ? WB.feel.settings : null; if (S && (S.reduced || S.calm || S.flash < 0.5) || F.t - PR.last < 0.6 || F.low) return false; PR.last = F.t; PR.n = frames || 3; const id = s.boss && s.boss.id, st2 = CO.stage, a = id && st2['k_' + id] ? st2['k_' + id] : st2.way, d = st2.ink; let l = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; const q = l < 0.32 ? 0.32 / Math.max(l, 0.03) : 1; for (let i = 0; i < 3; i++) { PR.col[i] = Math.min(1, a[i] * q); PR.ink[i] = d[i]; } return true; }
/** After the cut-outs of the frame (fx.js): paint all that is farther than the keeper her colour, all that is nearer ink. */
function drawPrint() {
  if (PR.n <= 0) return; const s = PR.s, b = s && s.boss && s.boss.pos, vp = V.camera && V.camera.viewProj; PR.n--; if (!b || !vp || failed) return;
  if (!prog) { try { prog = g.program('fx.print', PV, PF); mesh = g.mesh({ pos: new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), bounds: { min: [-1, -1, -1], max: [1, 1, 1] } }); } catch (e) { failed = true; if (root.console) root.console.warn('[fxMoments] print off', e && e.message); return; } }
  const x = b.x + F.fwd[0] * 1.6, y = b.y + F.fwd[1] * 1.6, z = b.z + F.fwd[2] * 1.6, w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; if (w < 0.5) return; const zc = (vp[2] * x + vp[6] * y + vp[10] * z + vp[14]) / w; prog.use(); prog.set('uZ', zc); g.state(FARS); prog.set('uC', PR.col); mesh.draw(); g.state(NEARS); prog.set('uC', PR.ink); mesh.draw();
}

/** A blow that lands on a keeper: a cut star behind her, three seals fly from the point of impact (weight k 0..1). */
let hp0 = -1, hpId = '', blowT = -9;
function blow(b, k, gold) {
  if (F.t - blowT < 0.28) return; blowT = F.t; if (WB.actors && WB.actors.struck) WB.actors.struck(gold ? 0.6 + 0.4 * k : 0.35 + 0.3 * k); const x = b.pos.x, y = b.pos.y, z = b.pos.z, d = Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2]); if (d > 160) return; const q = 2.5 + 0.03 * d, a = gold ? GOLD : C('zhun'), c = gold ? VERM : C('zhunD'); piece('star', 0.42, x + F.fwd[0] * 1.8, y + 1.1 + F.fwd[1] * 1.8, z + F.fwd[2] * 1.8, 0, 1, 0, q * (1 + 0.7 * k), a, c);
  for (let i = 0; i < 3 + 4 * k; i++) { const an = rnd() * TAU, co = Math.cos(an), si = Math.sin(an), v = 7 + 6 * rnd(); FP.bit(i % 3 ? ID.slip : gold ? ID.stmiao : ID.stzhun, x + (F.right[0] * co + F.up[0] * si) * 1.9, y + (F.right[1] * co + F.up[1] * si) * 1.9, z + (F.right[2] * co + F.up[2] * si) * 1.9, (F.right[0] * co + F.up[0] * si) * v, (F.right[1] * co + F.up[1] * si) * v + 2, (F.right[2] * co + F.up[2] * si) * v, (i % 3 ? 0.13 : 0.24) + 0.002 * d, 0.75, i & 1 ? a : c, WHITE, 1.8, 6, 0.5, 6, 0, 0, 0.4); }
}
function onEvent(e, s, p) {
  const c = e.charCodeAt(0);
  if (c === 115 && e === 'strike:miao') PR.miao = F.t; else if (c === 115 && e === 'strike:zhun') PR.zhun = F.t;                                        // 's…'
  else if ((c === 115 && (e.startsWith('song.end:') || e.startsWith('song:')) || e === 'lull') && s.boss && F.t - PR.miao < 0.45) print(s, 3);
  else if (e === 'win' && s.boss) print(s, 4);
  else if (c === 108 && e.startsWith('loop:')) { const L = s.loops && s.loops[s.loops.length - 1]; if (L && L.cx !== undefined) piece('loop', 1.0, L.cx, (L.cy !== undefined ? L.cy : (L.y0 + L.y1) / 2) + 0.3, L.cz, 0, 1, 0, Math.min(11, (L.r || 8) * 0.8), WHITE, WIND); }
}
const api = {
  TISSUE, hoop, passed, sheet, drawPrint, print, airCards, hold: null, air: 0, AC, PC, CR, PS, off: false,
  init(gg) { g = gg; prog = mesh = null; failed = false; PR.n = 0; for (const p of PC) p.on = false; for (const c of AC) c.on = false; for (const c of CR) c.on = false; },
  dispose() { if (mesh && mesh.dispose) mesh.dispose(); prog = mesh = null; },
  update(frame) {
    const s = frame.sim, p = s && s.p, ui = frame.ui || {}; PR.s = s; if (!p || api.off || ui.menu) return; const dt = F.dt, frozen = !!s.frozen, sp = Math.hypot(p.vel.x, p.vel.y, p.vel.z), ev = frame.events; if (ev) for (let i = 0; i < ev.length; i++) if (typeof ev[i] === 'string') onEvent(ev[i], s, p);
    { const b = s.phase === 'fight' && s.boss; if (b && b.hp !== undefined) { if (b.id !== hpId || b.hp > hp0) { hpId = b.id; hp0 = b.hp; } else if (b.hp < hp0 - 0.5 && F.t - Math.max(PR.miao, PR.zhun) < 0.5) { blow(b, clamp01((hp0 - b.hp) / 60), PR.miao >= PR.zhun); hp0 = b.hp; } else hp0 = Math.min(hp0, b.hp + 0.5); } }
    if (!frozen && dt > 0 && s.phase !== 'lose') watch(s, p, sp, dt);
    if (!ui.photo) { const calm = WB.feel && WB.feel.settings.reduced ? 0.35 : 1, rush = WB.feel ? WB.feel.rush : smooth(28, 48, sp), dive = smooth(-12, -26, p.vel.y), fight = s.phase === 'fight'; if (sp > 3) airCards(s, p, sp, dt, frozen || api.air, (fight ? 0.35 : 1) * calm * Math.max(smooth(0.5, 1, rush), dive)); if (!fight && s.phase === 'explore') { wings(p, sp, dt); } }
    crestRows(s, p, sp, dt, frozen);
    for (let i = 0; i < NM; i++) { const q = PC[i]; if (!q.on) continue; if (api.hold !== null) q.t = Math.min(api.hold, q.dur * 0.98); else if (dt > 0) q.t += dt; const k = q.t / q.dur; if (k >= 1) { q.on = false; continue; } PLAY[q.kind](q, k, F.t, s); }
  },
  /** s since the sheet of ring k was torn (99 = whole). */
  torn(co, k) { const a = tearOf(co)[k * TS + 4], u = F.t - a; return a < -9 || u < 0 || u > TORN + 0.9 ? 99 : u; },
  /** Dev: everything folded away, nothing held. */
  clear() { api.hold = null; wing = 0; api.air = 0; PR.n = 0; for (const p of PC) p.on = false; for (const c of AC) c.on = false; for (const c of CR) c.on = false; },
  demo(kind, id, ri) { const s = WB.game.sim(), p = s.p, P = p.pos, yw = p.yaw || 0, fx = Math.sin(yw), fz = Math.cos(yw);
    if (kind === 'fresh') { const q = WB.world.surface(P.x, P.z, P.y + 0.5); p.ground = q ? Math.max(WB.world.FLOOR_Y, q.y) : WB.world.FLOOR_Y; p.floor = false; for (const M of [WB.fxJourney, WB.fxArts, api]) if (M && M.clear) M.clear(); return +p.ground.toFixed(2); } // (a stop that comes after another: the frozen sim still has the ground of the place before)
    if (kind === 'print') { if (V && V.snapCamera) V.snapCamera(); PR.last = -9; return print(s, 600); }
    if (kind === 'blow') { blowT = -9; if (s.boss) blow(s.boss, 0.7, true); if (V && V.snapCamera) V.snapCamera(); return !!s.boss; }
    if (kind === 'hoop') { const co = WB.world.courses.find((c) => c.id === id) || WB.world.courses[0], i = ri || 2, q = co.pts[i], n = {}; WB.verbs.ringNormal(co, i, n); __wb.tp(q.x + n.x * 1.6 + 0.5, q.y + n.y * 1.6, q.z + n.z * 1.6, Math.atan2(n.x, n.z), Math.asin(Math.max(-1, Math.min(1, n.y)))); p.vel = { x: n.x * 42, y: n.y * 42, z: n.z * 42 }; WB.view.snapCamera(); s.events.push('ring:' + co.id + ':' + i); return co.id + ' ' + i; }
    if (kind === 'air') { api.air = 1; p.vel = { x: fx * 52, y: -8, z: fz * 52 }; return true; } if (kind === 'cloud') { piece('cloud', 1.5, P.x + fx * 5, P.y, P.z + fz * 5, fx, 0, fz, 9, WHITE, CLOUDB); return true; } if (kind === 'loop') { piece('loop', 1, P.x, P.y, P.z, 0, 1, 0, 8, WHITE, WIND); return true; } if (kind === 'pleats') { piece('pleats', 0.85, P.x, P.y, P.z, fx, 0, fz, 1, WHITE, WIND); return true; } const q0 = WB.world.surface(P.x, P.z, P.y + 0.5), g0 = q0 && P.y - q0.y < 40 ? q0.y : P.y - 1; piece('land', 0.7, P.x, Math.max(g0, P.y - 1.4), P.z, 1, 1, 0, kind === 'leap' ? -0.8 : 1, WHITE, DUST); dust(P, Math.max(g0, P.y - 1.3), 20, 6, kind === 'leap'); return true; },
};
WB.fxMoments = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
