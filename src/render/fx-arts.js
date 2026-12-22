/* WB.fxArts — the folds in the air (owner: arts, round 8r). Whatever she has learned is ONE SHEET that opens along its creases, does its
   work and folds up or tears: lanterns that bite, a pinwheel, a leopard, a letter across the field, magpies on a string, a paper double,
   the bird with the pebble, six-petalled snow, bow and arrow, a round window cut into the sky, the bell. Same figures and papers as the
   book of folds (src/ui/folds.js SHAPE, colours STAGE f_<id>). Drawn with the folding pen of WB.fxPaper (FP.pen); no glow body, no sprite.
     FIG.<name>(open 0..1, …)   one figure in the frame the caller set with pen.at (size 1); used by fx-journey.js and dev/fx.html too
     update(frame)              reads s.duel.folds · s.duel.fold · s.arts.run / scout / mark / lampT · the events of the folds
     friend(f, sd, T) → drawn   a friendly paper with f.fold (the bullet it took, carried home)
     held(e, sd, T) → drawn     a bullet that a fold holds · pop(o, sty, thin) how: 'fold'
     demo(id, lv, sec)          dev: fold it in the running duel and step sec s · still = age of everything that an event threw (null: live)
   Levels: one sheet · two (a second layer, larger) · three (a third, gold edges). Opening 0.34 s, closing 0.26 s. No per-frame allocation. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const FP = WB.fxPaper, F = FP.F, ID = FP.ID, pen = FP.pen, C = FP.col, smooth = FP.smooth, rnd = FP.rnd;
const { tri, quad, push, pop, hinge, paper, move, stretch, mirror } = pen;
const TAU = Math.PI * 2, OPEN = 0.34, SHUT = 0.26, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const WHITE = C('white'), INK = C('ink'), GOLD = C('way'), WIND = C('wind'), WINDD = C('windD'), THREAD = C('f_thread');
const PAP = Object.create(null); for (const id of ['bell', 'lamp', 'wheel', 'leopard', 'letter', 'magpie', 'double', 'pebble', 'snow', 'arrow', 'moon', 'swallow', 'jade', 'lotus']) PAP[id] = { a: C('f_' + id), b: C('f_' + id + 'D'), i: FP.has('f_' + id + 'I') ? C('f_' + id + 'I') : INK };
/** The hand that opens a crease: from a to b of the opening, past its mark by 6 % and back. */
const st = (o, a, b) => { const u = clamp01((o - a) / (b - a)) - 1; return 1 + 2.3 * u * u * u + 1.3 * u * u; };
const rimOf = (lv) => (lv >= 2 ? GOLD : WHITE);
/** A frame: x along d, y as near to u as can be, z = x × y. */
function pose(x, y, z, dx, dy, dz, ux, uy, uz, s) {
  let l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let c = ux * dx + uy * dy + uz * dz; ux -= dx * c; uy -= dy * c; uz -= dz * c; l = Math.hypot(ux, uy, uz);
  if (l < 1e-3) { ux = -dy; uy = dx; uz = 0; l = Math.hypot(ux, uy); if (l < 1e-3) { ux = 0; uy = 0; uz = 1; l = 1; } } ux /= l; uy /= l; uz /= l;
  FP.basis(dx, dy, dz, ux, uy, uz, dy * uz - dz * uy, dz * ux - dx * uz, dx * uy - dy * ux); return pen.at(x, y, z, s);
}
/** A frame that looks at the eye: x to the RIGHT of the picture, y up, rolled. */
function facing(x, y, z, s, roll) { FP.faceEye(x, y, z, -(roll || 0)); return pen.at(x, y, z, s, true); }
/** A facet of one half of a sheet with two like halves: f = the half that was turned over (its corners run the other way, the front stays the front). */
function tri2(f, x0, y0, z0, x1, y1, z1, x2, y2, z2, e, t) { if (f) tri(x0, y0, z0, x2, y2, z2, x1, y1, z1, (e & 2) | (e & 1 ? 4 : 0) | (e & 4 ? 1 : 0), t); else tri(x0, y0, z0, x1, y1, z1, x2, y2, z2, e, t); }
const BELLY = [0.72, 0.5, -0.18, -0.62], BELLR = [0.16, 0.46, 0.6, 0.86];
const ground = () => { FP.Q[0] = FP.Q[1] = FP.Q[2] = 0; FP.Q[3] = 1; };

// ================================================================== the figures
const LY = [-0.92, -0.5, 0, 0.5, 0.92], LR = [0.46, 0.88, 1.0, 0.88, 0.46];
function lampHalf(j0, H, W, cut, dark) {
  const n = 6; for (let j = j0; j < j0 + 2; j++) for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = a + TAU / n, r0 = LR[j] * W, r1 = LR[j + 1] * W, y0 = LY[j] * H, y1 = LY[j + 1] * H, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    quad(cb * r0, y0, sb * r0, ca * r0, y0, sa * r0, ca * r1, y1, sa * r1, cb * r1, y1, sb * r1, cut && j === j0 + (j0 ? 0 : 1) ? (j0 ? 1 : 4) : 0, (i & 1 ? 0.9 : 1.04) * (j === 1 || j === 2 ? 1 : 0.95) * dark);
  }
}
function collar(r, y0, y1, lid) {
  const n = 6; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + TAU / n, ca = Math.cos(a) * r, sa = Math.sin(a) * r, cb = Math.cos(b) * r, sb = Math.sin(b) * r;
    quad(cb, y0, sb, ca, y0, sa, ca, y1, sa, cb, y1, sb, 5, i & 1 ? 0.86 : 1, 1); if (lid) tri(0, y1, 0, cb, y1, sb, ca, y1, sa, 0, 0.94, 1); }
}
// parts of the figures (no function is made while a frame is drawn)
/** One leg: two sheets with a knee, and a paw. */
function leg(x, y, z, l1, l2, a1, a2, w, t) { push(); hinge(x, y, 0, 0, 0, 1, a1); quad(x - w, y + 0.06, z, x - w * 0.45, y - l1, z, x + w * 0.45, y - l1, z, x + w, y + 0.06, z, 10, t); push(); hinge(x, y - l1, 0, 0, 0, 1, a2); quad(x - w * 0.45, y - l1, z, x - w * 0.36, y - l1 - l2, z, x + w * 0.36, y - l1 - l2, z, x + w * 0.45, y - l1, z, 10, t * 0.94); tri(x - w * 0.36, y - l1 - l2, z, x + w * 1.1, y - l1 - l2 - 0.03, z, x + w * 0.36, y - l1 - l2 + 0.09, z, 7, t); pop(); pop(); }
function knotBand(cx, z, a, b, t, rim, R, r) { paper(a, b, rim, 0.035, 0.3); for (let k = 0; k < 4; k++) { const an = k * TAU / 4, bn = an + TAU / 4, zz = z + (k & 1 ? 0.05 : -0.05); quad(cx + Math.cos(an) * r, Math.sin(an) * r, zz, cx + Math.cos(an) * R, Math.sin(an) * R, zz, cx + Math.cos(bn) * R, Math.sin(bn) * R, zz, cx + Math.cos(bn) * r, Math.sin(bn) * r, zz, 10, (k === 0 || k === 3 ? 1 : 0.88) * t); } }
/** A quad of the double's half: the mirrored half keeps its front. */
function half4(flip, a, b, c, d, e, f, g, h, z, ed, t, s) { if (flip) quad(g, h, z, e, f, z, c, d, z, a, b, z, (ed & 1 ? 4 : 0) | (ed & 2) | (ed & 4 ? 1 : 0) | (ed & 8), t, s); else quad(a, b, z, c, d, z, e, f, z, g, h, z, ed, t, s); }
// one arm of the snow: its place and direction, then its facets (f: the left half)
let WX = 0, WY = 0, WC = 1, WS = 0;
function snowTri(f, x0, y0, x1, y1, x2, y2, z, e, t, sd) { if (f) tri(WX + WC * y0 - WS * (x0), WY + WS * y0 + WC * (x0), z, WX + WC * y1 - WS * (x1), WY + WS * y1 + WC * (x1), z, WX + WC * y2 - WS * (x2), WY + WS * y2 + WC * (x2), z, e, t, sd); else tri(WX + WC * y0 - WS * (-x0), WY + WS * y0 + WC * (-x0), z, WX + WC * y2 - WS * (-x2), WY + WS * y2 + WC * (-x2), z, WX + WC * y1 - WS * (-x1), WY + WS * y1 + WC * (-x1), z, (e & 2) | (e & 1 ? 4 : 0) | (e & 4 ? 1 : 0), t, sd); }
function snowArm(k, br) {
  const a = k * TAU / 6 + TAU / 12, off = br ? br * 0.55 : 0; WC = Math.cos(a); WS = Math.sin(a); WX = WC * off; WY = WS * off - br * br * 0.7;
  for (let s = -1; s <= 1; s += 2) { const f = s < 0;
    snowTri(f, 0, 0, 0.0, 1.0, 0.17, 0.32, 0.03, 2, f ? 1.03 : 0.9); snowTri(f, 0, 0, 0.17, 0.32, 0.12, 0.2, 0.03, 2, f ? 1.03 : 0.9); snowTri(f, 0.06, 0.38, 0.05, 0.54, 0.34, 0.88, 0, 2, f ? 1 : 0.88, 1); snowTri(f, 0.06, 0.38, 0.34, 0.88, 0.4, 0.66, 0, 6, f ? 0.94 : 0.82, 1); snowTri(f, 0.03, 0.72, 0.02, 0.82, 0.16, 1.0, 0, 6, f ? 1 : 0.88, 1); }
}
function bowSeg(fl, x0, y0, x1, y1, w0, w1, e, t) { for (let s = -1; s <= 1; s += 2) { const z0 = s * w0, z1 = s * w1, rev = (s > 0) !== fl; const k = s > 0 ? 1.04 : 0.86; if (rev) quad(x0, y0, 0, x0 - 0.13, y0, z0, x1 - 0.13, y1, z1, x1, y1, 0, 2 | (e ? 4 : 0), t * k); else quad(x1, y1, 0, x1 - 0.13, y1, z1, x0 - 0.13, y0, z0, x0, y0, 0, 2 | (e ? 1 : 0), t * k); } }
// a strip of the written sheet between two folds (cos and sin of its two edges)
let LC0 = 1, LS0 = 0, LC1 = 1, LS1 = 0;
function sheet4(y0, y1, d, e, sd, t, sg, rad, rad1, tp, h, wv, wv1, rx, rz) { const a0 = rad + tp * y0 / h - d, a1 = rad1 + tp * y0 / h - d, b0 = rad + tp * y1 / h - d, b1 = rad1 + tp * y1 / h - d; if (sg < 0) quad((aim.x * LC1 + rx * LS1) * a1, y0 + wv1, (aim.z * LC1 + rz * LS1) * a1, (aim.x * LC0 + rx * LS0) * a0, y0 + wv, (aim.z * LC0 + rz * LS0) * a0, (aim.x * LC0 + rx * LS0) * b0, y1 + wv, (aim.z * LC0 + rz * LS0) * b0, (aim.x * LC1 + rx * LS1) * b1, y1 + wv1, (aim.z * LC1 + rz * LS1) * b1, e, t, sd); else quad((aim.x * LC0 + rx * LS0) * a0, y0 + wv, (aim.z * LC0 + rz * LS0) * a0, (aim.x * LC1 + rx * LS1) * a1, y0 + wv1, (aim.z * LC1 + rz * LS1) * a1, (aim.x * LC1 + rx * LS1) * b1, y1 + wv1, (aim.z * LC1 + rz * LS1) * b1, (aim.x * LC0 + rx * LS0) * b0, y1 + wv, (aim.z * LC0 + rz * LS0) * b0, e, t, sd); }
const FIG = {
  /** A lantern pulled open like an accordion; mouth 0..1: its upper half lifts (toward +x) and the lit inside shows. */
  lamp(o, mouth, lv, sway) {
    const K = PAP.lamp, H = 0.1 + 0.9 * st(o, 0.1, 1), W = 0.6 + 0.4 * st(o, 0, 0.6); paper(K.a, K.b, rimOf(lv), 0.035, 0.85);
    lampHalf(0, H, W, mouth > 0.02, 1); collar(0.46 * W, -1.05 * H, -0.92 * H, false);
    push(); hinge(0, -1.05 * H, 0, 0, 0, 1, sway || 0); paper(K.b, K.a, rimOf(lv), 0.02, 0.5); quad(-0.1, -1.05 * H, 0, 0.1, -1.05 * H, 0, 0.13, -1.62 * H, 0.05, -0.13, -1.62 * H, 0.05, 4, 0.94); quad(0, -1.05 * H, -0.1, 0, -1.05 * H, 0.1, 0.05, -1.5 * H, 0.13, 0.05, -1.5 * H, -0.13, 4, 0.86); pop();
    push(); if (mouth > 0.02) hinge(-0.98 * W, 0, 0, 0, 0, 1, mouth * 1.2); paper(K.a, K.b, rimOf(lv), 0.035, 0.85); lampHalf(2, H, W, mouth > 0.02, 1); collar(0.46 * W, 0.92 * H, 1.06 * H, true); pop();
    if (lv > 0) { paper(K.b, K.a, rimOf(lv), 0.03, 0.6); const n = 12, r0 = 0.97 * W, r1 = (lv > 1 ? 1.42 : 1.3) * W, p = st(o, 0.5, 1); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + TAU / n, z0 = i & 1 ? 0.07 : -0.07, r2 = r0 + (r1 - r0) * p; quad(Math.cos(b) * r0, -z0, Math.sin(b) * r0, Math.cos(a) * r0, z0, Math.sin(a) * r0, Math.cos(a) * r2, z0, Math.sin(a) * r2, Math.cos(b) * r2, -z0, Math.sin(b) * r2, 4, i & 1 ? 0.88 : 1); } }
  },
  /** A pinwheel: a flat sheet cut toward its middle, then every second corner folded in. n vanes, +z its face. */
  wheel(o, n, lv, swap) {
    const K = PAP.wheel, d = TAU / n; paper(swap ? K.b : K.a, swap ? K.a : K.b, rimOf(lv), 0.03, 0.25); if (!swap) pen.print(1, K.i, 3.2);
    for (let k = 0; k < n; k++) {
      const a = k * d, b = a + d, qx = Math.cos(a), qy = Math.sin(a), px = Math.cos(b), py = Math.sin(b), mx = px / 2, my = py / 2, nx = (px + qx) / 2, ny = (py + qy) / 2, f = st(o, 0.2 + k / n * 0.45, 0.55 + k / n * 0.45);
      push(); hinge(0, 0, 0, qx, qy, 0, 0.16 * f); tri(0, 0, 0, qx, qy, 0, nx, ny, 0, 3, k & 1 ? 0.95 : 1.03); tri(0, 0, 0, nx, ny, 0, mx, my, 0, 4, 0.86);
      push(); hinge(mx, my, 0, nx - mx, ny - my, 0, 2.62 * f); tri(mx, my, 0, nx, ny, 0, px, py, 0, 6, 1); pop(); pop();
    }
    paper(swap ? K.a : WHITE, K.b, rimOf(lv), 0.02, 0.3); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, b = (i + 1) / 7 * TAU; tri(0, 0, 0.36, Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.3, Math.cos(b) * 0.12, Math.sin(b) * 0.12, 0.3, 2, i & 1 ? 0.92 : 1); }
  },
  /** A leopard of one spotted sheet: x its way, y up. g 0 gathered … 1 stretched. */
  leopard(o, g, lv, T) {
    const K = PAP.leopard, rim = rimOf(lv), sd = 0.24 * st(o, 0, 0.45), hd = st(o, 0.3, 0.8), lg = st(o, 0.4, 1), wag = Math.sin(T * 9) * 0.12;
    for (let m = 0; m < 2; m++) {
      push(); if (m) mirror(); const q = m ? 0.12 : 0, e = clamp01(g + q * (g < 0.5 ? 1 : -1));
      paper(K.a, K.b, rim, 0.022, 0.2).print(6, K.i, lv > 1 ? 1.5 : 1.9);
      quad(-0.4, -0.25, sd, 0.4, -0.175, sd, 0.15, 0.35, 0, -0.55, 0.25, 0, 1, 1.02); quad(-0.725, -0.42, sd * 0.9, -0.4, -0.25, sd, -0.55, 0.25, 0, -0.925, -0.02, sd * 0.35, 9, 0.93); quad(0.4, -0.175, sd, 0.85, 0.175, sd * 0.6, 0.55, 0.32, 0, 0.15, 0.35, 0, 1, 0.94);
      leg(-0.66, -0.26, sd * 0.92, 0.36, 0.44, 0.55 - 1.65 * e - (1 - lg) * 1.6, -1.15 + 1.15 * e, 0.2, 0.9); leg(0.5, -0.06, sd * 0.86, 0.34, 0.42, -0.35 + 1.55 * e + (1 - lg) * 1.4, 1.0 - 1.05 * e, 0.17, 0.95);
      push(); hinge(0.55, 0.28, 0, 0, 0, 1, (hd - 1) * 1.9 + 0.12 * (g - 0.5)); tri(0.5, 0.26, 0, 0.78, 0.4, 0.17, 0.675, 0.66, 0, 0, 1); tri(0.78, 0.4, 0.17, 1.1, 0.42, 0.03, 0.675, 0.66, 0, 0, 1.05); tri(0.5, 0.26, 0, 0.86, 0.14, 0.1, 0.78, 0.4, 0.17, 1, 0.9); tri(0.86, 0.14, 0.1, 1.1, 0.42, 0.03, 0.78, 0.4, 0.17, 1, 0.94);
      pen.print(0); tri(0.62, 0.6, 0.04, 0.8, 0.6, 0.08, 0.6, 0.9, 0.15, 7, 0.86); paper(K.i, K.i, K.i, 0.0, 0); tri(0.83, 0.45, 0.16, 0.93, 0.47, 0.115, 0.86, 0.52, 0.12, 0, 1); tri(1.0, 0.39, 0.09, 1.13, 0.42, 0.035, 1.03, 0.47, 0.05, 0, 1); pop();
      if (lv > 0) { paper(lv > 1 ? GOLD : THREAD, K.b, rim, 0.02, 0.3).print(2, K.b, 3.4); quad(-0.36, -0.06, sd * 0.66 + 0.035, 0.2, -0.01, sd * 0.7 + 0.035, 0.1, 0.362, 0.012, -0.42, 0.29, 0.012, 11, 1); }
      pop();
    }
    paper(K.a, K.a, rim, 0.02, 0.2).print(6, K.i, 1.9); let ax = -0.62, ay = 0.16, an = 2.75 + 0.3 * (1 - hd), wd = 0.075; for (let i = 0; i < 5; i++) { const nx = Math.cos(an), ny = Math.sin(an), l = 0.27 * hd + 0.02, bx = ax + nx * l, by = ay + ny * l, w1 = i === 4 ? 0.03 : wd * 0.94; quad(ax + ny * wd, ay - nx * wd, 0, ax - ny * wd, ay + nx * wd, 0, bx - ny * w1, by + nx * w1, 0, bx + ny * w1, by - nx * w1, 0, i === 4 ? 14 : 10, i & 1 ? 0.88 : 1); ax = bx; ay = by; wd = w1; an -= 0.42 + wag * (i + 1) * 0.5; }
  },
  /** The knot letter (方胜): two square bands pushed through each other; x right, y up. */
  knot(o, lv) {
    const K = PAP.letter, rim = rimOf(lv), u = st(o, 0, 1), R = 0.7, r = 0.34, dx = 0.34 * u;
    for (let m = -1; m <= 1; m += 2) { paper(m < 0 ? K.b : K.a, m < 0 ? K.b : K.a, rim, 0.02, 0.3); quad(m * dx + r + 0.02, 0, -0.1, m * dx, r + 0.02, -0.1, m * dx - r - 0.02, 0, -0.1, m * dx, -r - 0.02, -0.1, 0, 0.92); } /* (each band has a sheet of the other paper behind it: a sign that is read from afar) */ knotBand(-dx, 0, K.a, K.b, 1, rim, R, r); knotBand(dx, 0.02, K.b, K.a, 1, rim, R, r); paper(K.a, K.b, rim, 0.035, 0.3); quad(-dx + r, 0, 0.09, -dx + R, 0, 0.09, -dx, R, 0.09, -dx, r, 0.09, 10, 1);
  },
  /** The paper double: her outline cut from one sheet, folded down the middle. half −1 / +1: only one half (torn). */
  double(o, lv, half) {
    const K = PAP.double, rim = rimOf(lv), arm = st(o, 0.35, 0.8), hd = st(o, 0.55, 1), bk = st(o, 0, 0.5);
    for (let m = 0; m < 2; m++) {
      if (half && (half < 0) !== !!m) continue; push(); hinge(0, 0, 0, 0, 1, 0, m ? -0.26 - (1 - bk) * 2.7 : 0.26); if (m) { stretch(-1, 1, 1); } const flip = !!m;
      const tn = m ? 1 : 0.9, torn = half ? 8 : 0; paper(K.a, K.b, rim, 0.03, 0.35);
      half4(flip, 0, -0.974, 0.564, -0.974, 0.359, 0.36, 0, 0.564, 0, 7 | torn, tn); half4(flip, 0, -0.29, 0.455, -0.29, 0.405, -0.08, 0, -0.08, 0.02, 0, tn, 1); half4(flip, 0.0, -0.68, 0.19, -0.68, 0.11, -0.29, 0, -0.29, 0.03, 1, tn * 0.92, 1);
      push(); hinge(0.36, 0.36, 0, 0.1, 1, 0, -(1 - arm) * 2.8); half4(flip, 0.385, -0.1, 0.795, -0.36, 0.974, 0, 0.36, 0.36, 0, 7, tn * 0.95); pop();
      push(); hinge(0, 0.56, 0, 1, 0, 0, (1 - hd) * 2.7); half4(flip, 0, 0.55, 0.13, 0.55, 0.29, 0.72, 0, 0.86, 0, 2 | torn, tn); half4(flip, 0, 0.86, 0.29, 0.72, 0.29, 0.93, 0, 0.98, 0, 2, tn); half4(flip, 0, 0.9, 0.7, 0.86, 0.3, 1.08, 0, 1.4, 0.03, 7 | torn, tn * 1.03, 1); paper(INK, INK, INK, 0, 0); half4(flip, 0.09, 0.71, 0.18, 0.72, 0.17, 0.75, 0.09, 0.745, 0.02, 0, 1); pop();
      pop();
    }
  },
  /** A bird: x its way, y up. kind 0 swallow · 1 the pebble bird · 2 magpie. flap: wing angle. */
  bird(o, flap, kind, a, b, c, rim) {
    const wg = st(o, 0.35, 1), tl = st(o, 0.1, 0.7), hd = st(o, 0.25, 0.8), sw = kind === 0; rim = rim === undefined ? WHITE : rim;
    for (let m = 0; m < 2; m++) {
      push(); if (m) mirror(); const t = m ? 0.94 : 1; paper(a, b, rim, 0.022, 0.25);
      tri(-0.5, 0.02, 0, 0.04, 0.0, 0.19, 0, 0.15, 0, 0, t); tri(0, 0.15, 0, 0.04, 0.0, 0.19, 0.44, 0.1, 0, 0, t * 1.04); paper(b, a, rim, 0.022, 0.25); tri(0.16, -0.21, 0, 0.44, 0.1, 0, 0.04, 0.0, 0.19, 0, t); tri(-0.5, 0.02, 0, 0.16, -0.21, 0, 0.04, 0.0, 0.19, 0, t * 0.9);
      push(); hinge(0.4, 0.05, 0, 0, 0, 1, (1 - hd) * 1.8); paper(a, b, rim, 0.02, 0.25); tri(0.38, 0.1, 0, 0.56, 0.05, 0.13, 0.6, 0.23, 0, 0, t); tri(0.56, 0.05, 0.13, 0.76, 0.09, 0, 0.6, 0.23, 0, 0, t * 1.05); paper(kind === 1 ? WHITE : b, a, rim, 0.02, 0.25); tri(0.38, 0.1, 0, 0.5, -0.06, 0.02, 0.56, 0.05, 0.13, 0, t); tri(0.5, -0.06, 0.02, 0.76, 0.09, 0, 0.56, 0.05, 0.13, 0, t * 0.95);
      paper(c, c, c, 0, 0.2); tri(0.73, 0.05, 0.035, kind === 1 ? 1.02 : 0.93, 0.03, 0, 0.73, 0.13, 0.02, 0, 1); paper(INK, INK, INK, 0, 0); tri(0.6, 0.1, 0.125, 0.66, 0.1, 0.1, 0.63, 0.15, 0.085, 0, 1); pop();
      push(); hinge(0, 0.08, 0.1, 1, 0, 0, -flap - (1 - wg) * 1.5); paper(a, b, rim, 0.022, 0.25); const x1 = sw ? 0.3 : 0.34, x2 = sw ? -0.16 : -0.3; quad(-0.2, 0.08, 0.1, x2, 0.08, 0.72, x1, 0.08, 0.7, 0.3, 0.08, 0.1, 1, t);
      push(); hinge(0, 0.08, 0.71, 1, 0, 0, flap * 0.8 + (1 - wg) * 2.6); if (kind !== 0) paper(c, b, rim, 0.022, 0.25); if (sw) quad(x2, 0.08, 0.72, -0.72, 0.08, 1.62, -0.42, 0.08, 1.42, x1, 0.08, 0.7, 7, t * 0.92); else quad(x2, 0.08, 0.72, -0.34, 0.08, 1.24, 0.12, 0.08, 1.36, x1, 0.08, 0.7, 7, t * 0.96); pop(); pop();
      push(); hinge(-0.45, 0.02, 0, 0, 1, 0, (1 - tl) * 1.2); paper(a, b, rim, 0.02, 0.25); if (sw) quad(-0.46, 0.03, 0.0, -0.8, 0.03, 0.02, -1.45, 0.03, 0.36, -0.44, 0.03, 0.1, 7, t * 0.94); else if (kind === 1) { quad(-0.46, 0.03, 0, -1.0, 0.03, 0.0, -1.06, 0.03, 0.2, -0.44, 0.03, 0.08, 6, t * 0.92); paper(c, b, rim, 0.02, 0.25); tri(-0.7, 0.05, 0, -1.08, 0.05, 0.0, -1.0, 0.05, 0.12, 2, 1); } else quad(-0.46, 0.03, 0, -1.6, 0.03, 0.02, -1.5, 0.03, 0.16, -0.44, 0.03, 0.08, 6, t * 0.94); pop();
      pop();
    }
  },
  /** A pebble of folded paper, six-sided. */
  stone(a, b) { paper(a, b, WHITE, 0.02, 0.4); for (let i = 0; i < 6; i++) { const p = i / 6 * TAU, q = (i + 1) / 6 * TAU, k = i & 1 ? 0.92 : 1.04; tri(0.12, 0.66, 0, Math.cos(q) * 0.95, 0, Math.sin(q) * 0.8, Math.cos(p) * 0.95, 0, Math.sin(p) * 0.8, 0, k); tri(-0.1, -0.6, 0, Math.cos(p) * 0.95, 0, Math.sin(p) * 0.8, Math.cos(q) * 0.95, 0, Math.sin(q) * 0.8, 0, k * 0.8); } },
  /** Six-petalled snow, unfolded twice; +z its face. br 0..1: it breaks, the arms part. */
  snow(o, lv, br) {
    const K = PAP.snow, u1 = st(o, 0.05, 0.55), u2 = st(o, 0.45, 1), rim = rimOf(lv);
    paper(K.a, K.b, rim, 0.022, 0.35).print(2, WHITE, 0.55);
    snowArm(0, br); snowArm(1, br); push(); if (u1 < 0.999) { hingeLine(TAU / 3); hinge(0, 0, 0, HX, HY, 0, (1 - u1) * 3.0); } snowArm(2, br); snowArm(3, br); push(); if (u2 < 0.999) { hingeLine(TAU * 2 / 3); hinge(0, 0, 0, HX, HY, 0, -(1 - u2) * 3.0); } snowArm(4, br); snowArm(5, br); pop(); pop();
    if (!(br > 0.05)) { paper(WHITE, K.a, rim, 0.02, 0.4); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = (i + 1) / 6 * TAU; tri(0, 0, 0.1, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.05, Math.cos(b) * 0.25, Math.sin(b) * 0.25, 0.05, 2, i & 1 ? 0.92 : 1); } }
  },
  /** The bow: x the way it shoots, y up. d 0..1 drawn. Its string is laid by the caller (tips and nock → BOW). */
  bow(o, d, lv) {
    const K = PAP.arrow, rim = rimOf(lv), u = st(o, 0, 0.8);
    for (let m = 0; m < 2; m++) {
      push(); if (m) stretch(1, -1, 1); const w = 0.135, fl = !!m; paper(K.a, K.b, rim, 0.02, 0.3).print(8, K.b, 5);
      push(); hinge(0.5, 0, 0, 0, 0, 1, (1 - u) * 1.45); bowSeg(fl, 0.5, 0, 0.44, 0.34, w, w, 0, 1); push(); hinge(0.44, 0.34, 0, 0, 0, 1, (1 - u) * 1.5 + 0.12 * d); bowSeg(fl, 0.44, 0.34, 0.2, 0.74, w, w * 0.8, 0, 0.94); push(); hinge(0.2, 0.74, 0, 0, 0, 1, (1 - u) * 1.2 + 0.24 * d); bowSeg(fl, 0.2, 0.74, -0.1, 0.98, w * 0.8, w * 0.6, 0, 1); bowSeg(fl, -0.1, 0.98, -0.06, 1.12, w * 0.6, 0.02, 1, 0.9); pen.world(-0.1, 0.98, 0, m ? BOW.lo : BOW.hi); pop(); pop(); pop(); pop();
    }
    paper(GOLD, K.a, rim, 0.02, 0.4); for (let s = -1; s <= 1; s += 2) quad(0.53, -0.1 * s, 0, 0.44, -0.1 * s, s * 0.11, 0.44, 0.1 * s, s * 0.11, 0.53, 0.1 * s, 0, 5, s > 0 ? 1 : 0.88); pen.world(-0.1 - 0.62 * d * u, 0, 0, BOW.nock);
  },
  /** The arrow: x its way, tail at 0, tip at 1. */
  arrow(o, lv, fat) {
    const K = PAP.arrow, rim = rimOf(lv), u = st(o, 0.3, 1), w = 0.02 * (fat || 1); paper(K.b, K.a, rim, 0.012, 0.6);
    quad(0.04, -w, 0, 0.8 * u, -w, 0, 0.8 * u, w, 0, 0.04, w, 0, 5, 1); quad(0.04, 0, -w, 0.8 * u, 0, -w, 0.8 * u, 0, w, 0.04, 0, w, 5, 0.88);
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4, b = a + TAU / 4, r = 0.075 * (fat || 1), x = 0.78 * u; tri(1.02 * u, 0, 0, x, Math.cos(a) * r, Math.sin(a) * r, x, Math.cos(b) * r, Math.sin(b) * r, 2, k & 1 ? 0.84 : 1.05); }
    paper(K.a, WHITE, rim, 0.012, 0.4); for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.5, c = Math.cos(a) * 0.1 * (fat || 1), n = Math.sin(a) * 0.1 * (fat || 1), f = st(o, 0.4 + k * 0.12, 0.8 + k * 0.1); quad(0.0, c * f, n * f, 0.04, 0, 0, 0.27, 0, 0, 0.19, c * f, n * f, 13, k & 1 ? 0.88 : 1); }
  },
  /** The window cut into the sky: +z to her. left 0..1: how much of its time is left (a facet turns dark for every twelfth). */
  moon(o, lv, left) {
    const K = PAP.moon, rim = rimOf(lv), cut = st(o, 0, 0.35), lid = st(o, 0.22, 0.85), n = 12, dark = Math.round((1 - left) * n); paper(K.a, K.b, rim, 0.02, 0.5);
    for (let i = 0; i < n; i++) { if (i / n > cut) break; const a = TAU / 4 - i / n * TAU, b = a - TAU / n, r0 = 0.5, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), on = i < dark, k = i & 1, f = st(o, 0.4 + i * 0.035, 0.62 + i * 0.035), ri = r0 + (1 - r0) * (1 - f);
      quad(cb * ri, sb * ri, 0, cb, sb, -0.02, ca, sa, -0.02, ca * ri, sa * ri, 0, 2, on ? 0.95 - k * 0.1 : 1.02 - k * 0.08, on ? 1 : 0); }
    if (o > 0.5) { const f = st(o, 0.5, 1); paper(K.i, K.a, rim, 0.014, 0.5); for (let i = 0; i < 6; i++) { const a = TAU / 4 - i / 6 * TAU, b = a - TAU / 6, r = 0.5 * f; tri(0, 0, 0.06, Math.cos(b) * r, Math.sin(b) * r, 0.02, Math.cos(a) * r, Math.sin(a) * r, 0.02, 0, i & 1 ? 0.93 : 1.03); } paper(K.a, K.b, rim, 0.014, 0.6); for (let i = 0; i < 6; i++) { const a = TAU / 4 - i / 6 * TAU, b = a - TAU / 6, r = 0.27 * f; tri(0, 0, 0.1, Math.cos(b) * r, Math.sin(b) * r, 0.07, Math.cos(a) * r, Math.sin(a) * r, 0.07, 2, i & 1 ? 0.95 : 1.04); } }
    paper(WHITE, WHITE, rim, 0.03, 0.4); const w = lv > 1 ? 0.085 : 0.06; for (let i = 0; i < 24; i++) { if (i / 24 > cut) break; const a = TAU / 4 - i / 24 * TAU, b = a - TAU / 24; quad(Math.cos(b), Math.sin(b), 0.015, Math.cos(b) * (1 + w), Math.sin(b) * (1 + w), 0.03, Math.cos(a) * (1 + w), Math.sin(a) * (1 + w), 0.03, Math.cos(a), Math.sin(a), 0.015, 2, i & 1 ? 0.96 : 1); }
    push(); hinge(-1, 0, 0.02, 0, 1, 0, -2.45 * lid); paper(K.b, WHITE, rim, 0.02, 0.2).print(2, K.a, 0.32); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = a + TAU / 12; tri(0, 0, 0.04, Math.cos(a), Math.sin(a), 0.04, Math.cos(b), Math.sin(b), 0.04, 2, i & 1 ? 0.94 : 1.02); } pop();
    if (lv > 0) { paper(K.i, K.b, rim, 0.02, 0.4); const m = 8 + lv * 4, f = st(o, 0.6, 1); for (let i = 0; i < m; i++) { const a = i / m * TAU + 0.1, b = a + TAU / m * 0.5, c = (a + b) / 2; tri(Math.cos(a) * (1.06 + w), Math.sin(a) * (1.06 + w), 0, Math.cos(b) * (1.06 + w), Math.sin(b) * (1.06 + w), 0, Math.cos(c) * (1.06 + w + 0.16 * f), Math.sin(c) * (1.06 + w + 0.16 * f), 0, 7, 1); } }
  },
  /** The bell: pulled up out of a flat star; y up. */
  bell(o, lv, clap) {
    const K = PAP.bell, H = 0.06 + 0.94 * st(o, 0, 0.8), Y = BELLY, R = BELLR, n = 8; paper(K.a, K.b, rimOf(lv), 0.03, 0.4);
    for (let j = 0; j < 3; j++) { if (j === 1) pen.print(2, K.i, 3); else pen.print(0); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + TAU / n, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), r0 = R[j + 1], r1 = R[j], y0 = Y[j + 1] * H, y1 = Y[j] * H; quad(cb * r0, y0, sb * r0, ca * r0, y0, sa * r0, ca * r1, y1, sa * r1, cb * r1, y1, sb * r1, j === 2 ? 1 : 0, (i & 1 ? 0.9 : 1.04) * (j === 2 ? 1.04 : 1), j === 2 ? 1 : 0); } }
    for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + TAU / n; tri(0, 0.76 * H, 0, Math.cos(b) * 0.16, 0.72 * H, Math.sin(b) * 0.16, Math.cos(a) * 0.16, 0.72 * H, Math.sin(a) * 0.16, 0, 1); }
    paper(THREAD, K.b, WHITE, 0.02, 0.3); quad(-0.05, 0.74 * H, 0, 0.05, 0.74 * H, 0, 0.12, 0.98 * H, 0, -0.12, 0.98 * H, 0, 15, 1); push(); hinge(0, 0.4 * H, 0, 0, 0, 1, clap || 0); paper(K.b, K.a, WHITE, 0.02, 0.3); quad(-0.04, -0.62 * H, 0, 0.04, -0.62 * H, 0, 0.13, -1.12 * H, 0, -0.13, -1.12 * H, 0, 14, 0.94); pop();
  },
  /** A folding fan, 9 pleats: pivot at 0, opens upward round +y; +z its face. */
  fan(o, a, b, ink, rim, kind) {
    const n = 9, sp = 1.92 * st(o, 0, 1); for (let i = 0; i < n; i++) { const a0 = TAU / 4 + sp / 2 - sp * i / n, a1 = a0 - sp / n, am = (a0 + a1) / 2, z0 = i * 0.004, h = 0.045; paper(a, b, rim, 0.022, 0.3).print(kind || 1, ink, 3.4);
      for (let k = 0; k < 2; k++) { const u = k ? am : a0, v = k ? a1 : am, zu = z0 + (k ? h : 0), zv = z0 + (k ? 0 : h), cv = Math.cos(v), sv = Math.sin(v), cu = Math.cos(u), su = Math.sin(u); quad(cv * 0.36, sv * 0.36, zv, cv, sv, zv, cu, su, zu, cu * 0.36, su * 0.36, zu, 10, k ? 0.86 : 1.03); }
      paper(ink, ink, ink, 0, 0.1); const x4 = Math.cos(am) * 0.4, y4 = Math.sin(am) * 0.4, c = Math.cos(am) * 0.018, s = Math.sin(am) * 0.018; quad(-s, c, z0 + h, s, -c, z0 + h, x4 + s, y4 - c, z0 + h, x4 - s, y4 + c, z0 + h, 0, 1); }
  },
  /** A blossom of n folded petals, +y its axis; cup 0 flat … 1 upright; wide: half width of a petal; tip 0 point · 1 round · 2 notched. */
  flower(o, n, a, b, heart, rim, cup, wide, tip, len, ph) {
    for (let k = 0; k < n; k++) { const an = k / n * TAU + (ph || 0), f = st(o, 0.1 + 0.4 * k / n, 0.6 + 0.4 * k / n), up = 1.45 - (1.45 - cup) * f, c = Math.cos(an), s = Math.sin(an); push(); hinge(0, 0, 0, 0, 1, 0, -an); push(); hinge(0.08, 0, 0, 0, 0, 1, up); const w = wide, L = len || 1, t = k & 1 ? 0.95 : 1.03;
      paper(a, b, rim, 0.02, 0.35); for (let m = 0; m < 2; m++) { push(); if (m) mirror();
        const xm = 0.56 * L, xt = tip === 2 ? 0.86 * L : tip === 1 ? 0.96 * L : 1.0 * L, xs = tip === 0 ? 0.62 * L : 0.86 * L, ws = tip === 0 ? w : w * 0.72; tri(0.08, 0, 0, xm, 0.03, w, xm, -0.05, 0, 1, t * (m ? 0.9 : 1)); tri(xm, -0.05, 0, xm, 0.03, w, xs, 0.06, ws, 2, t * (m ? 0.92 : 1.02)); tri(xm, -0.05, 0, xs, 0.06, ws, xt, 0.06, 0, 2, t * (m ? 0.92 : 1.02)); pop(); }
      pop(); pop(); if (c === s) continue; }
    paper(heart, heart, rim, 0.015, 0.5); const h = 0.16 * st(o, 0.5, 1) + 0.01; for (let i = 0; i < 5; i++) { const p = i / 5 * TAU, q = p + TAU / 5; tri(0, h, 0, Math.cos(q) * 0.15, 0.03, Math.sin(q) * 0.15, Math.cos(p) * 0.15, 0.03, Math.sin(p) * 0.15, 2, i & 1 ? 0.9 : 1.04); }
  },
  /** One plate of paper armour: a folded shield, +z outward. */
  plate(o, a, b, rim) { const u = st(o, 0, 1); paper(a, b, rim, 0.05, 0.3).print(5, b, 5); for (let m = 0; m < 2; m++) { push(); if (m) stretch(-1, 1, 1); hinge(0, 0, 0.12, 0, 1, 0, (1 - u) * 1.4); tri2(m, 0, -0.6, 0.06, 0.46, -0.1, 0, 0, 0.1, 0.13, 1, m ? 0.88 : 1); tri2(m, 0, 0.1, 0.13, 0.46, -0.1, 0, 0.42, 0.5, 0, 2, m ? 0.92 : 1.04); tri2(m, 0, 0.1, 0.13, 0.42, 0.5, 0, 0, 0.6, 0.06, 2, m ? 0.9 : 1); pop(); } },
};
let HX = 1, HY = 0; const hingeLine = (a) => { HX = Math.cos(a); HY = Math.sin(a); };
const BOW = { hi: new Float64Array(3), lo: new Float64Array(3), nock: new Float64Array(3) };

// ================================================================== small pieces of theatre
/** A crease torn in the air between two points: a zigzag slit that opens and shuts (k 0..1), paper a behind it. */
function rip(ax, ay, az, bx, by, bz, w, k, a, b) {
  const e = Math.sin(Math.PI * Math.pow(clamp01(k), 0.45)), n = 8; if (e <= 0.01) return; const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2; let nx = F.eye[0] - mx, ny = F.eye[1] - my, nz = F.eye[2] - mz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const L = Math.hypot(bx - ax, by - ay, bz - az) || 1, dx = (bx - ax) / L, dy = (by - ay) / L, dz = (bz - az) / L; let sx = dy * nz - dz * ny, sy = dz * nx - dx * nz, sz = dx * ny - dy * nx; const q = Math.hypot(sx, sy, sz) || 1; sx /= q; sy /= q; sz /= q; ground(); pen.at(mx, my, mz, 1); paper(a, b, WHITE, Math.max(0.05, w * 0.16), 0.5);
  let px = -dx * L / 2, py = -dy * L / 2, pz = -dz * L / 2, h0 = 0, h1 = 0; const run = Math.min(1, k * 5); for (let i = 1; i <= n; i++) { const u = i / n * run, en = Math.sin(Math.PI * i / n), g0 = w * e * en * (i & 1 ? 1.25 : 0.55), g1 = w * e * en * (i & 1 ? 0.5 : 1.2), cx = dx * L * (u - 0.5), cy = dy * L * (u - 0.5), cz = dz * L * (u - 0.5); quad(px - sx * h1, py - sy * h1, pz - sz * h1, cx - sx * g1, cy - sy * g1, cz - sz * g1, cx + sx * g0, cy + sy * g0, cz + sz * g0, px + sx * h0, py + sy * h0, pz + sz * h0, 5, i & 1 ? 0.94 : 1.03); px = cx; py = cy; pz = cz; h0 = g0; h1 = g1; }
}
/** A hole punched through the air: flaps bent forward along (nx, ny, nz), a torn collar round it. k 0..1 its age. */
function hole(x, y, z, nx, ny, nz, R, k, a, b, n) {
  const e = st(clamp01(k * 5), 0, 1) * (k > 0.7 ? 1 - smooth(0.7, 1, k) : 1), bend = 2.3 * st(clamp01(k * 4), 0, 1); if (e < 0.03 || Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2]) < 5.2 + R * 0.5) return; /* (never at the lens) */ n = n || 9; FP.face(nx, ny, nz, 0, 1, 0); pen.at(x, y, z, R * e); paper(a, b, WHITE, 0.035 / Math.max(R * e, 0.3), 0.4);
  for (let i = 0; i < n; i++) { const p = i / n * TAU, q = p + TAU / n, c0 = Math.cos(p), s0 = Math.sin(p), c1 = Math.cos(q), s1 = Math.sin(q), r1 = 1.07 + (i & 1 ? 0.13 : 0), r2 = 1.07 + (i & 1 ? 0 : 0.13), cm = Math.cos((p + q) / 2), sm = Math.sin((p + q) / 2); quad(c0, s0, 0, c0 * r2, s0 * r2, 0, c1 * r1, s1 * r1, 0, c1, s1, 0, 2, i & 1 ? 0.94 : 1); push(); hinge(c0, s0, 0, c1 - c0, s1 - s0, 0, bend + 0.25 * Math.sin(F.t * 17 + i)); tri(c0, s0, 0, c1, s1, 0, cm * 0.3, sm * 0.3, 0, 6, i & 1 ? 0.9 : 1.03); pop(); }
}
// short-lived pieces with a figure of their own (an event threw them)
const NP = 24, PCS = []; for (let i = 0; i < NP; i++) PCS.push({ on: false, kind: '', t: 0, dur: 1, x: 0, y: 0, z: 0, a: 0, b: 0, c: 0, s: 1, lv: 0, p: 0, q: 0 }); let pi = 0;
function piece(kind, dur, x, y, z, a, b, c, s, lv) { const p = PCS[pi = (pi + 1) % NP]; p.on = true; p.kind = kind; p.t = 0; p.dur = dur; p.x = x; p.y = y; p.z = z; p.a = a || 0; p.b = b || 0; p.c = c || 0; p.s = s || 1; p.lv = lv || 0; p.p = rnd(); p.q = 0; return p; }
const PLAY = {
  /** three claw marks where the leopard landed */
  claw(p, k) { const r = F.right, u = F.up; for (let i = -1; i <= 1; i++) { const ox = i * 0.9 * p.s, a = 2.3 * p.s, sh = i * 0.25; rip(p.x + r[0] * (ox - a * 0.35) + u[0] * (a + sh), p.y + r[1] * (ox - a * 0.35) + u[1] * (a + sh), p.z + r[2] * (ox - a * 0.35) + u[2] * (a + sh), p.x + r[0] * (ox + a * 0.35) - u[0] * (a - sh), p.y + r[1] * (ox + a * 0.35) - u[1] * (a - sh), p.z + r[2] * (ox + a * 0.35) - u[2] * (a - sh), 0.34 * p.s, clamp01(k * 1.15 - (i + 1) * 0.06), PAP.leopard.i, WHITE); } },
  hole(p, k) { hole(p.x, p.y, p.z, p.a, p.b, p.c, p.s, k, WHITE, p.lv > 1 ? GOLD : PAP.arrow.b, 9); },
  /** the double torn from hat to hem, its halves fall */
  torn(p, k, frame) { const e = p.t, f = PAP.double; for (let s = -1; s <= 1; s += 2) { const w = s * (0.12 + 1.5 * e), dy = 0.9 * e - 4.5 * e * e; facing(p.x + F.right[0] * w, p.y + dy, p.z + F.right[2] * w, p.s * (k > 0.8 ? 1 - (k - 0.8) * 4 : 1), s * (0.1 + e * 1.7)); push(); hinge(0, 0, 0, 0.3, 1, 0, Math.sin(e * 9 + s) * 0.5 * Math.min(1, e * 4)); FIG.double(1, p.lv, s); pop(); } if (!p.q) { p.q = 1; FP.confetti(p.x, p.y, p.z, 26, 9, p.a * 0.5, 0.3, p.c * 0.5, 0.9, 0.1, 1.1, f.a, f.b, WHITE); } },
  /** cranes fly up from where she was */
  cranes(p, k) { const n = F.low ? 7 : 12, e = 1 - Math.pow(1 - k, 1.6); for (let i = 0; i < n; i++) { const a = i / n * TAU + p.p * 6, r = 0.4 + e * (5 + (i % 3) * 2.2), y = p.y + e * (2.5 + (i % 4) * 1.6), dx = Math.cos(a + 0.7), dz = Math.sin(a + 0.7), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; FP.along(dx, 0.5, dz, 0, 1, 0); FP.put(ID.crane, x, y, z, 0.62 * smooth(0, 0.12, k) * (1 - smooth(0.78, 1, k)), i % 3 ? WHITE : GOLD, i % 3 ? PAP.lotus.a : WHITE, 0.75 * Math.sin(p.t * 17 + i * 1.3), 0.4); } },
  /** the fan breaks: its pleats fly */
  fanrip(p, k) { const e = p.t; for (let i = 0; i < 9; i++) { const an = TAU / 4 + 0.96 - i * 0.213, sp = 2.4 + (i % 3), w = (i - 4) * 0.16; facing(p.x + F.right[0] * (Math.cos(an) * e * sp + w) + p.a * e * 3, p.y + 0.9 + Math.sin(an) * e * sp - 5 * e * e, p.z + F.right[2] * (Math.cos(an) * e * sp + w) + p.c * e * 3, 1.2 * (1 - smooth(0.7, 1, k)), (i - 4) * 0.2 + e * (i & 1 ? 5 : -5)); paper(PAP.jade.a, PAP.jade.b, WHITE, 0.03, 0.3).print(1, PAP.jade.b, 3); quad(-0.09, 0, 0, 0.0, 0, 0.05, 0.0, 0.8, 0.05, -0.16, 0.8, 0, 13, 1); quad(0.0, 0, 0.05, 0.09, 0, 0, 0.16, 0.8, 0, 0.0, 0.8, 0.05, 7, 0.88); } },
  /** the bell she carries opens over her and swings twice */
  bell(p, k, frame) {
    const s = frame.sim, P = s.p.pos, t = p.t, o = clamp01(t / OPEN), c = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1, sw = Math.sin((t - 0.2) * 9.5) * 0.62 * Math.exp(-Math.max(0, t - 0.2) * 1.4) * (t > 0.2 ? 1 : 0); facing(P.x - F.right[0] * 1.75, P.y + 1.5, P.z - F.right[2] * 1.75, 0.95 * (0.5 + 0.5 * c), sw); push(); hinge(1, 0.9, 0, 1, 0, 0, 0.3); FIG.bell(Math.min(o, c), p.lv, -sw * 0.9); pop();
    for (let w = 0; w < 3; w++) { const u = (t - 0.22 - w * 0.33) / 0.62; if (u > 0 && u < 1) crests(p.x, p.y, p.z, 1.6 + (31 - w * 5) * (1 - Math.pow(1 - u, 1.7)), 34 - w * 4, 1.0 * (1 - u * 0.3) * smooth(0, 0.1, u) * (1 - smooth(0.75, 1, u)), PAP.bell.a, PAP.bell.b, w * 0.5, 0.24); }
  },
  /** a second wave behind the first (叠响 · 踏拍 · 三息) */
  wave(p, k) { crests(p.x, p.y, p.z, 1 + p.s * (1 - Math.pow(1 - k, 2)), 20, 0.5 * smooth(0, 0.12, k) * (1 - smooth(0.7, 1, k)), p.a, p.b, 0, 0.24); },
};
/** A ring of cut wave crests lying round a point: rolled scallops that run outward. */
function crests(x, y, z, R, n, h, a, b, ph, tilt = 0, stand = false) { // stand: each one on the ground as it is drawn under it · tilt: the far side rises, the near side sinks (a wave in the air is seen as a ring, not as a row of hills)
  const x0 = x, y0 = y, z0 = z;
  if (h < 0.02) return; if (F.low) n = Math.ceil(n * 0.7); for (let i = 0; i < n; i++) { const an = (i + ph) / n * TAU, c = Math.cos(an), s = Math.sin(an), px = x0 + c * R, pz = z0 + s * R, w = Math.min(TAU * R / n * 0.56, h * 2.2), near = smooth(2.5, 6, Math.hypot(px - F.eye[0], (y = y0 + tilt * R * (c * F.fwd[0] + s * F.fwd[2])) - F.eye[1], pz - F.eye[2])); if (near < 0.05) continue;
    if (stand) { const q = WB.world.surface(px, pz, y0 + 1.2); if (q && Math.abs(q.y - y0) < 1.6) y = q.y + 0.04 + (WB.ground ? WB.ground.lift(px, pz, q.y) : 0); }
    ground(); FP.basis(-s, 0, c, 0, 1, 0, -c, 0, -s); pen.at(px, y, pz, near); paper(a, b, WHITE, 0.05, 0.4); const hh = h * (i & 1 ? 0.8 : 1), lean = 0.35 * hh;
    tri(-w, -hh * 0.4, 0, 0, -hh * 0.35, 0, -w * 0.5, hh * 0.5, -lean, 4, 0.92); tri(0, -hh * 0.35, 0, w, -hh * 0.4, 0, w * 0.5, hh * 0.5, -lean, 2, 0.98); tri(0, -hh * 0.35, 0, w * 0.5, hh * 0.5, -lean, -w * 0.5, hh * 0.5, -lean, 0, 1.04); push(); hinge(-w * 0.5, hh * 0.5, -lean, 1, 0, 0, 0.9); tri(-w * 0.5, hh * 0.5, -lean, w * 0.5, hh * 0.5, -lean, 0, hh * 0.95, -lean, 6, 1.05); pop(); }
}

// ================================================================== the folds that are open: one record each, outside the sim
const NR = 12, REC = []; for (let i = 0; i < NR; i++) REC.push({ on: false, id: '', G: null, lv: 0, t: 0, end: -1, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, n: 0, max: 0, a: 0, k: 0, world: false, gone: 0, seed: 0, hx: 0 });
function record(G, id, lv, world) { let r = null; for (const q of REC) { if (q.on && q.G === G) return q; if (!q.on && !r) r = q; } if (!r) r = REC[0]; r.on = true; r.id = id; r.G = G; r.lv = lv; r.t = 0; r.end = -1; r.world = !!world; r.gone = 0; r.k = 0; r.hx = 0; r.seed = rnd(); r.x = G.x || 0; r.y = G.y || 0; r.z = G.z || 0; return r; }
const aim = { x: 0, y: 0, z: 1, d: 30 };   // her → the keeper
const lampAt = (r, k, T, P, out) => { const G = r.G, a = (G ? G.a : r.a) + k / Math.max(1, r.max) * TAU, R = 3.5 + 0.25 * Math.sin(T * 1.7 + k * 2); out[0] = P.x + Math.cos(a) * R; out[1] = P.y + 0.4 + 0.3 * Math.sin(a * 2 + T) + 1.0 * (Math.cos(a) * F.fwd[0] + Math.sin(a) * F.fwd[2]); out[2] = P.z + Math.sin(a) * R; return a; };   // the ring leans: what passes between her and the eye passes low
/** Bird i of the string: two wings of birds that stand out from her shoulders (the pair at the tips flies first). side −1 / +1 is returned. */
const magAt = (i, n, T, P, out) => { const sd = i & 1 ? 1 : -1, j = i >> 1, col = j >> 1, row = j & 1, w = 1.35 + col * 0.66 + row * 0.3, f = Math.sin(T * 3.4 - col * 0.55) * (0.08 + col * 0.055), b = 0.12 * col * col * 0.35 + 0.3; out[0] = P.x + F.right[0] * sd * w - F.fwd[0] * b; out[1] = P.y + 0.75 + col * 0.33 - row * 0.52 + f; out[2] = P.z + F.right[2] * sd * w - F.fwd[2] * b; return sd; };
const TP = new Float64Array(3), TQ = new Float64Array(3);
const DRAW = {
  lamp(r, s, T, o, c) {
    const P = s.p.pos, G = r.G; if (!G) return; r.max = G.max; r.n = G.n; r.a = G.a; let left = 0; for (let k = 0; k < r.max; k++) if (!(r.gone >> k & 1)) left++; for (let k = 0; k < r.max && left > G.n; k++) if (!(r.gone >> k & 1)) { r.gone |= 1 << k; left--; }
    for (let k = 0; k < r.max; k++) { if (r.gone >> k & 1) continue; const a = lampAt(r, k, T, P, TP), up = st(clamp01((r.t - k * 0.02) / 0.3), 0, 1), near = r.hot === k ? 0.5 : 0.1 * Math.max(0, Math.sin(T * 3 + k * 2.1)); pose(TP[0], P.y - 0.9 + (TP[1] - P.y + 0.9) * up, TP[2], Math.cos(a), 0.12 * Math.sin(T * 2 + k), Math.sin(a), 0, 1, 0, (0.42 + 0.05 * r.lv) * (0.5 + 0.5 * up)); FIG.lamp(clamp01(o * 1.2 - k * 0.02), near, r.lv, 0.25 * Math.sin(T * 4 + k)); }
  },
  wheel(r, s, T, o, c) {
    const G = r.G, lv = r.lv, n = 4 + 2 * lv, B = s.beat && s.beat.on ? s.beat : null, k = Math.min(o, 1 - c), sz = 3.1 + 0.55 * lv, R = (G && G.r) || 16 + 2 * lv; let x = r.x + F.right[0] * 7.2, y = r.y - 0.2, z = r.z + F.right[2] * 7.2; if (r.world) { const P = s.p.pos; x = P.x; y = P.y - 2.0; z = P.z; } // (it lifts her: it stays under her feet, a little turned to the eye)
    if (G && !r.world) r.a = G.a; else r.a = (r.a || 0) + F.dt * 5 * (1 - c); /* (the run of the world has no angle of its own) */ const an = -r.a - 0.25 * (B ? B.pulse || 0 : 0), S0 = sz * (0.45 + 0.55 * st(k, 0, 0.5)); let nx = F.eye[0] - x, ny = F.eye[1] - y + 2, nz = F.eye[2] - z; const l = Math.hypot(nx, ny, nz) || 1; nx = nx / l - aim.x * 0.25 - F.right[0] * 0.45; ny = ny / l; nz = nz / l - aim.z * 0.25 - F.right[2] * 0.45; if (r.world) { nx = (F.eye[0] - x) / l * 0.55; ny = 1; nz = (F.eye[2] - z) / l * 0.55; } const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m;
    FP.face(nx, ny, nz, 0, 1, r.world ? 0.01 : 0); FP.spinZ(an); pen.at(x, y, z, S0); FIG.wheel(k, n, lv, false);
    if (lv > 0) { FP.face(nx, ny, nz, 0, 1, r.world ? 0.01 : 0); FP.spinZ(-an * 0.7); pen.at(x + nx * 0.34 * S0, y + ny * 0.34 * S0, z + nz * 0.34 * S0, S0 * 0.5); FIG.wheel(k, n, lv, true); }
    if (!r.world) { let y0 = y, q = 9; for (let i = 0; i < q; i++) { const y1 = y0 - 0.95; FP.rib(x - nx * 0.1, y0, z - nz * 0.1, 0.11 * k, x - nx * 0.1, y1, z - nz * 0.1, 0.11 * k, 0, 0, 0, 0, 0, 0, 0, 1, i & 1 ? PAP.wheel.b : WHITE, WHITE, 0.2, 0); y0 = y1; } }
    // its wind: strips of crêpe that leave the vanes and wind through the air it holds
    const ns = r.world ? 3 : 2 + lv, seg = F.low ? 9 : 14; for (let q = 0; q < ns; q++) { let ax = 0, ay = 0, az = 0, aw = 0; for (let i = 0; i <= seg; i++) { const u = i / seg, a = q / ns * TAU + u * 3.4 + r.a * 0.32, rr = S0 * 0.95 + (R * 0.92 - S0) * u * smooth(0.1, 1, k), px = r.world ? x + Math.cos(a) * rr * 0.35 : x - F.right[0] * 7.2 * u + (aim.z * Math.cos(a)) * rr, py = r.world ? y - 1 - u * 9 : y + 0.5 + Math.sin(a) * rr * 0.55, pz = r.world ? z + Math.sin(a) * rr * 0.35 : z - F.right[2] * 7.2 * u - (aim.x * Math.cos(a)) * rr, de = Math.hypot(px - F.eye[0], py - F.eye[1], pz - F.eye[2]), w = Math.min(0.2, de * 0.009) * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.05)) * k * smooth(5, 12, de); if (i) FP.rib(ax, ay, az, aw, px, py, pz, w, 0, 0, 0, (i - 1) * 1.2, 0, 0, 0, i * 1.2, q & 1 ? PAP.wheel.b : WHITE, PAP.wheel.a, 3.3, 0); ax = px; ay = py; az = pz; aw = w; } }
  },
  leopard(r, s, T, o, c) {
    const G = r.G; if (r.world) { const p = s.p, l = Math.hypot(p.vel.x, p.vel.z) || 1, g = 0.5 + 0.5 * Math.sin(r.t * 13), sz = 1.95 + 0.25 * r.lv; pose(p.pos.x + p.vel.x / l * 0.4, p.pos.y - 1.95 + 0.2 * Math.sin(r.t * 13), p.pos.z + p.vel.z / l * 0.2, p.vel.x / l, 0.1 * Math.cos(r.t * 13), p.vel.z / l, 0, 1, 0, sz * (0.3 + 0.7 * Math.min(o, 1 - c))); push(); hinge(0, 0, 0, 1, 0, 0, -0.34); hinge(0, 0, 0, 0, 1, 0, 0.62); FIG.leopard(Math.min(o, 1 - c), g, r.lv, T); pop(); return; }
    if (G) { r.k = G.u; if (Math.hypot(G.vx, G.vy, G.vz) > 1e-4) { r.dx = G.vx; r.dy = G.vy; r.dz = G.vz; } } const u = r.k, l = Math.hypot(r.dx, r.dy, r.dz) || 1; if (c >= 1) return;
    const g = u < 0.12 ? 0 : u < 0.35 ? smooth(0.12, 0.35, u) : u < 0.72 ? 1 : 1 - 0.9 * smooth(0.72, 1, u), sz = (2.8 + 0.4 * r.lv) * (0.42 + 0.58 * smooth(0, 0.25, u) + 1.1 * smooth(0.3, 1, u)) * (1 - 0.6 * c), lift = 1.5 * smooth(0, 0.18, u); /* [duelview] 8s 1.6 times larger */ pose(r.x, r.y + lift, r.z, r.dx / l, r.dy / l * 0.75, r.dz / l, 0, 1, 0, sz); push(); hinge(0, 0, 0, 1, 0, 0, -0.5 * (1 - u) - 0.12); hinge(0, 0, 0, 0, 1, 0, 0.42 * (1 - smooth(0.7, 1, u))); FIG.leopard(clamp01(r.t / 0.26) * (1 - c), g, r.lv, T); pop();
    if (G && u > 0.1) { const tx = r.x - r.dx / l * 2.4 * sz, ty = r.y + lift - r.dy / l * 2, tz = r.z - r.dz / l * 2.4 * sz; for (let i = -1; i <= 1; i++) FP.rib(tx + F.right[0] * i * 0.55, ty - 0.1 * i, tz + F.right[2] * i * 0.55, 0.09, tx + F.right[0] * i * 0.7 - r.dx / l * 4.5, ty - 0.1 * i - r.dy / l * 4.5, tz + F.right[2] * i * 0.7 - r.dz / l * 4.5, 0.0, 0, 0, 0, 0, 0, 0, 0, 1, i ? PAP.leopard.b : PAP.leopard.a, WHITE, 0.2, 0); }
  },
  letter(r, s, T, o, c) {
    if (r.world) return; const P = s.p.pos, G = r.G, lv = r.lv, K = PAP.letter, N = 5 + lv, R0 = 8.6, w0 = 1.75, h = 2.0 + 0.3 * lv, u0 = clamp01((r.t - 0.12) / 0.5), op = Math.min(u0, 1 - c), go = c * c * 0.8, cx = r.x + aim.x * aim.d * go, cz = r.z + aim.z * aim.d * go, cy = r.y - 3.3 + go * 5, rx = -aim.z, rz = aim.x;
    if (r.t < 0.3) { const e = clamp01(r.t / 0.16), kx = P.x + aim.x * R0 * e, kz = P.z + aim.z * R0 * e; facing(kx, P.y - 2.2 * e + 1.2 * Math.sin(e * 3), kz, 0.8 + 0.9 * e, r.t * 14); FIG.knot(1 - smooth(0.16, 0.3, r.t) * 0.9, lv); }
    if (op <= 0.01) return; ground(); pen.at(cx, cy, cz, 1);
    for (let sg = -1; sg <= 1; sg += 2) { let ph = 0, rad = R0 - 0.25, wv = 0.12 * Math.sin(T * 2.2); for (let i = 0; i < N; i++) { const u = st(op, i * 0.07, i * 0.07 + 0.6), ph1 = ph + w0 * (0.05 + 0.95 * u) / R0, zz = 0.22 + 0.55 * (1 - clamp01(u)), rad1 = R0 + (i & 1 ? -zz : zz), wv1 = 0.12 * Math.sin(T * 2.2 + (i + 1) * 0.8), tp = 0.55;
      const t = i & 1 ? 0.92 : 1.03; LC0 = Math.cos(ph); LS0 = Math.sin(ph) * sg; LC1 = Math.cos(ph1); LS1 = Math.sin(ph1) * sg;
      const end = i === N - 1 ? (sg < 0 ? 8 : 2) : 0; paper(K.b, K.a, rimOf(lv), 0.06, 0.45).print(i ? 7 : 0, K.i, 1.9); /* [duelview] 8s the two leaves straight before her are left blank: she stands before calm paper */ sheet4(0, h, 0, 5 | end, 0, t, sg, rad, rad1, tp, h, wv, wv1, rx, rz); pen.print(0); sheet4(0.0, 0.2, 0.03, 0, 1, t, sg, rad, rad1, tp, h, wv, wv1, rx, rz); sheet4(h - 0.2, h, 0.03, 0, 1, t, sg, rad, rad1, tp, h, wv, wv1, rx, rz); ph = ph1; rad = rad1; wv = wv1; } }
  },
  magpie(r, s, T, o, c) {
    const P = s.p.pos, G = r.G, n = r.world ? 10 : G ? G.max : r.max, left = r.world ? 10 : G ? G.n : 0; r.max = n; const K = PAP.magpie; if (r.world) { carried(r, s, T, Math.min(o, 1 - c)); return; }
    for (let i = 0; i < n; i++) { if (i >= left) continue; const e = clamp01((r.t - (i >> 1) * 0.02) / 0.26); if (e <= 0) continue; const k = st(e, 0, 1), sd = magAt(i, n, T, P, TP), x = P.x + (TP[0] - P.x) * k, y = P.y + (TP[1] - P.y) * k, z = P.z + (TP[2] - P.z) * k; FP.along(F.fwd[0] * 0.72 + F.right[0] * sd * 0.7, 0.34, F.fwd[2] * 0.72 + F.right[2] * sd * 0.7, -F.fwd[0] * 0.6, 0.8, -F.fwd[2] * 0.6); FP.put(ID.magpie, x, y, z, (0.47 + 0.03 * r.lv) * k, K.a, r.lv > 1 && (i >> 1) % 3 === 0 ? GOLD : K.b, 0.6 * Math.sin(T * 12 - (i >> 1) * 0.7) + 1.1 * (1 - k), 0.3);
      if (i >= 4) { magAt(i - 4, n, T, P, TQ); FP.rib(P.x + (TQ[0] - P.x) * k, P.y + (TQ[1] - P.y) * k - 0.05, P.z + (TQ[2] - P.z) * k, 0.016, x, y - 0.05, z, 0.016, 0, 0, 0, 0, 0, 0, 0, 1, THREAD, THREAD, 0.2, 0); } else FP.rib(P.x + F.right[0] * sd * 0.3, P.y + 0.3, P.z + F.right[2] * sd * 0.3, 0.016, x, y - 0.05, z, 0.016, 0, 0, 0, 0, 0, 0, 0, 1, THREAD, THREAD, 0.2, 0); }
  },
  double(r, s, T, o, c) {
    const lv = r.lv, G = r.G, n = G ? G.n : r.n || 1; if (G) r.n = G.n; const k = Math.min(o, 1 - c); if (k <= 0.01) return; const two = lv > 1 && n > 1; for (let i = 0; i < (two ? 2 : 1); i++) { const off = two ? (i - 0.5) * 2.0 : 0, x = r.x + F.right[0] * off, z = r.z + F.right[2] * off, y = r.y + 0.12 * Math.sin(T * 2.4 + i * 2); facing(x, y, z, 1.06, 0.06 * Math.sin(T * 1.9 + i)); FIG.double(k, lv, 0); if (lv > 0) { facing(x - F.fwd[0] * -0.12, y + 0.02, z - F.fwd[2] * -0.12, 1.2, 0.06 * Math.sin(T * 1.9 + i)); back(k); } }
  },
  pebble(r, s, T, o, c) {
    const P = s.p.pos, G = r.G, K = PAP.pebble, n = 1 + r.lv, k = Math.min(o, 1 - c); if (G) r.a = G.a; else r.a += F.dt * 1.6; r.k *= Math.exp(-F.dt * 5);
    for (let i = 0; i < n; i++) { const a = r.a * 1.4 + i / n * TAU, R = 2.7 + 2.6 * r.k * (0.6 + 0.4 * Math.sin(T * 20 + i * 2)), y = P.y + 0.9 + 0.5 * Math.sin(a * 2 + i), x = P.x + Math.cos(a) * R * k, z = P.z + Math.sin(a) * R * k, sz = 0.92 + 0.06 * r.lv; pose(x, y, z, -Math.sin(a), 0.14 * Math.cos(a * 2), Math.cos(a), 0, 1, 0, sz); push(); hinge(0, 0, 0, 1, 0, 0, 0.35); FIG.bird(k, 0.2 + 0.6 * Math.sin(T * 14 + i * 2), 1, K.a, K.b, K.i, rimOf(r.lv)); push(); move(1.16, -0.1, 0); stretch(0.24, 0.24, 0.24); FIG.stone(K.i, GOLD); pop(); pop();
      let qx = P.x, qy = P.y + 0.2, qz = P.z; for (let j = 1; j <= 5; j++) { const u = j / 5, sag = -0.5 * Math.sin(u * Math.PI), bx = P.x + (x - P.x) * u, by = P.y + 0.2 + (y - P.y - 0.2) * u + sag, bz = P.z + (z - P.z) * u; FP.rib(qx, qy, qz, 0.016, bx, by, bz, 0.016, 0, 0, 0, 0, 0, 0, 0, 1, THREAD, THREAD, 0.2, 0); qx = bx; qy = by; qz = bz; } }
  },
  snow(r, s, T, o, c) {
    const b = s.boss ? s.boss.pos : null, lv = r.lv, k = clamp01(r.t / 0.5), R = r.world ? 6 : 10 + 1.6 * lv; let x, y, z; if (b && !r.world) { let dx = b.x - F.eye[0], dy = b.y - F.eye[1], dz = b.z - F.eye[2]; const l = Math.hypot(dx, dy, dz) || 1; x = b.x + dx / l * 14; y = b.y + dy / l * 14 + 2.5; z = b.z + dz / l * 14; r.x = x; r.y = y; r.z = z; } else if (r.world) { const P = s.p.pos; x = P.x + F.fwd[0] * 16; y = P.y + 9; z = P.z + F.fwd[2] * 16; if (r.t > 1.5) { flakes(s, T); return; } } else { x = r.x; y = r.y; z = r.z; }
    facing(x, y, z, R * (0.6 + 0.4 * st(k, 0, 1)) * (1 + 0.2 * c), 0.1 * T); if (lv > 0) { push(); hinge(0, 0, 0, 0, 0, 1, 0.5236); move(0, 0, -0.06); stretch(1.18, 1.18, 1); FIG.snow(k, lv, c); pop(); } FIG.snow(k, lv, c * 0.9);
    if (r.t < 0.6 && !F.low && r.world) flakes(s, T);
  },
  arrow(r, s, T, o, c) {
    const P = s.p.pos, G = r.G, lv = r.lv, sz = 1.6 + 0.22 * lv; if (r.world) { const p = s.p, l = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1, L = 7 + lv; pose(p.pos.x - p.vel.x / l * L * 0.62, p.pos.y - p.vel.y / l * L * 0.62 - 0.5, p.pos.z - p.vel.z / l * L * 0.62, p.vel.x / l, p.vel.y / l, p.vel.z / l, 0, 1, 0, L); FIG.arrow(Math.min(o, 1 - c), lv, 1.3); if (r.t > r.hx) { r.hx += 0.2; piece('hole', 0.8, p.pos.x + p.vel.x * 0.12, p.pos.y + p.vel.y * 0.12 + 1.3, p.pos.z + p.vel.z * 0.12, p.vel.x / l, p.vel.y / l, p.vel.z / l, 3.7, lv); } return; } /* (wide and a little high: she and the eye behind her both go through) */
    const sx = F.right[0], sz2 = F.right[2], fly = G ? G.fly : true, bx = P.x + sx * 2.5 + aim.x * 0.6, by = P.y + 0.35, bz = P.z + sz2 * 2.5 + aim.z * 0.6, dx = aim.x * 0.62 - sx * 0.78, dy = aim.y * 0.62 + 0.2, dz = aim.z * 0.62 - sz2 * 0.78, d = G && !fly ? smooth(0.25, 1, G.u) : 0, snapT = fly ? r.end >= 0 ? 9 : r.p2 || 0 : 0; if (fly && G) r.p2 = (r.p2 || 0) + F.dt; else if (!fly) r.p2 = 0;
    const kb = fly ? 1 - smooth(0.12, 0.42, r.p2 + (r.end > 0 ? r.end : 0)) : o; if (kb > 0.02) { pose(bx, by, bz, dx, dy, dz, 0, 1, 0, sz * (0.5 + 0.5 * Math.min(1, kb * 1.4))); FIG.bow(kb, fly ? 0.25 * Math.sin(r.p2 * 50) * Math.exp(-r.p2 * 9) : d, lv); const H = BOW.hi, L = BOW.lo, N = BOW.nock; for (const E of [H, L]) FP.rib(E[0], E[1], E[2], 0.014, N[0], N[1], N[2], 0.014, 0, 0, 0, 0, 0, 0, 0, 1, WHITE, WHITE, 0.4, 0);
      if (!fly) { const l = Math.hypot(dx, dy, dz); pose(N[0], N[1], N[2], dx / l, dy / l, dz / l, 0, 1, 0, sz * 1.72); FIG.arrow(o, lv, 1.1); } }
    if (G && fly) { const e = clamp01(r.p2 / 0.12), l2 = 1 - e, L = 5.4 + 0.8 * lv, x = G.x + sx * 2.5 * l2, y = G.y + 0.4 * l2, z = G.z + sz2 * 2.5 * l2; pose(x - G.vx * L * 0.7, y - G.vy * L * 0.7, z - G.vz * L * 0.7, G.vx - sx * 0.35 * l2, G.vy, G.vz - sz2 * 0.35 * l2, 0, 1, 0, L); push(); hinge(0, 0, 0, 1, 0, 0, T * 9); FIG.arrow(1, lv, 1.25); pop(); r.dx = G.vx; r.dy = G.vy; r.dz = G.vz; const go = Math.hypot(G.x - P.x, G.y - P.y, G.z - P.z); if (go > r.hx + 3) { r.hx = Math.max(r.hx + 5.5, go - 2); piece('hole', 0.75, G.x, G.y, G.z, G.vx, G.vy, G.vz, 1.5 + 0.2 * lv, lv); } }
  },
  moon(r, s, T, o, c) {
    const b = s.boss ? s.boss.pos : null, lv = r.lv, G = r.G, BE = WB.arts && WB.arts.FOLD && WB.arts.FOLD.moon.beats[lv] || 8, k = Math.min(clamp01(r.t / 0.6), 1 - c), left = r.world ? 1 - clamp01(r.t / 5) : G ? 1 - clamp01(G.b / BE) : 0; let dx, dy, dz, D; if (b && !r.world) { dx = b.x - F.eye[0]; dy = b.y - F.eye[1]; dz = b.z - F.eye[2]; D = 52; } else { dx = F.fwd[0]; dy = 0.32; dz = F.fwd[2]; D = 170; } if (k <= 0.01) return; const h = Math.hypot(dx, dz) || 1, L = b && !r.world ? Math.hypot(dx, dy, dz) + D : D, top = Math.asin(Math.max(-1, Math.min(1, F.fwd[1]))) + 0.5 * (WB.view.camera.fov || 1), ra = Math.min((b && !r.world ? 12.5 + 1.6 * lv : 34) / L, Math.max(0.1, top * 0.46)), e = Math.max(-0.2, Math.min(Math.max(Math.atan2(dy, h), 0.1), top - ra * 1.16)); /* whole, in the sky, inside the picture: behind her, or higher or lower when the eye looks down or up */ dx = dx / h * Math.cos(e); dz = dz / h * Math.cos(e); dy = Math.sin(e); const R = ra * L * (0.8 + 0.2 * st(k, 0, 0.5));
    facing(F.eye[0] + dx * L, F.eye[1] + dy * L, F.eye[2] + dz * L, R, 0); FIG.moon(k, lv, left);
  },
};
/** A pale second sheet behind the double, her outline a step larger. */
function back(o) { const K = PAP.double, u = st(o, 0.4, 1); paper(K.b, K.a, WHITE, 0.03, 0.25); quad(-0.6 * u, -0.96, 0, 0.6 * u, -0.96, 0, 0.36 * u, 0.36, 0, -0.36 * u, 0.36, 0, 11, 0.95); tri(-0.66 * u, 0.86, 0, 0.66 * u, 0.86, 0, 0, 1.42, 0, 7, 1); }
const SC = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 1, t: 0, by: '' }; // the scout as it is drawn
/** Out in the world: ten magpies pull her along on threads. */
function carried(r, s, T, k) {
  const p = s.p, l = Math.hypot(p.vel.x, p.vel.y, p.vel.z), fx = l > 1 ? p.vel.x / l : Math.sin(p.yaw), fy = l > 1 ? p.vel.y / l : 0, fz = l > 1 ? p.vel.z / l : Math.cos(p.yaw), rx = fz, rz = -fx, K = PAP.magpie;
  for (let i = 0; i < 10; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : 2, col = i < 4 ? i - 1.5 : i < 7 ? i - 5 : i - 8, e = st(clamp01(k * 1.5 - i * 0.05), 0, 1), d = (2.6 + row * 1.25) * e, x = p.pos.x + fx * d + rx * col * 1.15 * e, y = p.pos.y + 1.7 + row * 0.35 + 0.18 * Math.sin(T * 3 + i * 1.4), z = p.pos.z + fz * d + rz * col * 1.15 * e; FP.along(fx, fy * 0.5 + 0.08, fz, 0, 1, 0); FP.put(ID.magpie, x, y, z, 0.52 * e, K.a, r.lv > 1 && i % 3 === 0 ? GOLD : K.b, 0.8 * Math.sin(T * 12 + i * 1.9), 0.3); FP.rib(p.pos.x + rx * col * 0.12, p.pos.y + 0.35, p.pos.z + rz * col * 0.12, 0.014, x - fx * 0.2, y - 0.06, z - fz * 0.2, 0.014, 0, 0, 0, 0, 0, 0, 0, 1, THREAD, THREAD, 0.2, 0); }
}
/** Cut flakes that fall round her while her snow lasts. */
let fallAcc = 0; function flakes(s, T) { const P = s.p.pos, v = s.p.vel; fallAcc += F.dt * (F.low ? 9 : 22); while (fallAcc >= 1) { fallAcc -= 1; const a = rnd() * TAU, d = 4 + 22 * Math.sqrt(rnd()); FP.bit(ID.snow, P.x + v.x * 0.9 + Math.cos(a) * d, P.y + 7 + rnd() * 5, P.z + v.z * 0.9 + Math.sin(a) * d, 0.6, -1.4, 0.4, 0.14 + 0.13 * rnd(), 4.5, rnd() < 0.6 ? WHITE : PAP.snow.a, PAP.snow.b, 0.1, 0.35, 1.3, 1.6, 0, 0, 0.4); } }

// ================================================================== hers on the way home, and what a fold holds
const from = new WeakMap(); const GONE = { x: 0, y: 0, z: 0, d: 1e9 };
const recOf = (id) => { for (const r of REC) if (r.on && r.id === id && !r.world && r.end < 0) return r; return null; };
/** The place the paper left from (the lantern, the bird), once per friendly paper. */
function homeOf(f, T, s) {
  let q = from.get(f); if (q !== undefined) return q; q = null; const P = s.p.pos, r = recOf(f.fold);
  if (r && f.fold === 'lamp') { let best = -1, bd = 1e9; for (let k = 0; k < r.max; k++) { if (r.gone >> k & 1) continue; lampAt(r, k, T, P, TQ); const d = Math.hypot(TQ[0] - f.p.x, TQ[1] - f.p.y, TQ[2] - f.p.z); if (d < bd) { bd = d; best = k; } } if (best >= 0) { r.gone |= 1 << best; lampAt(r, best, T, P, TQ); q = { x: TQ[0] - f.p.x, y: TQ[1] - f.p.y, z: TQ[2] - f.p.z }; } }
  else if (r && f.fold === 'magpie') { const n = r.max, G = r.G; magAt(G ? G.n : 0, n, T, P, TQ); q = { x: TQ[0] - f.p.x, y: TQ[1] - f.p.y, z: TQ[2] - f.p.z }; }
  from.set(f, q); return q;
}
function friend(f, sd, T, s) {
  const id = f.fold, x0 = f.p.x, y0 = f.p.y, z0 = f.p.z, v = f.vel, l = Math.hypot(v.x, v.y, v.z) || 1, age = f.age || 0;
  if (id === 'lamp') { const q = homeOf(f, T, s), u = 1 - smooth(0, 0.16, age), x = x0 + (q ? q.x * u : 0), y = y0 + (q ? q.y * u : 0), z = z0 + (q ? q.z * u : 0), m = age < 0.12 ? 1 : age < 0.26 ? 1 - (age - 0.12) / 0.14 : 0; pose(x, y, z, -v.x / l, 0.3, -v.z / l, 0, 1, 0, 0.46); push(); hinge(0, 0, 0, 0, 0, 1, 0.3 * Math.sin(T * 9 + sd)); FIG.lamp(1, m, 0, 0.4); pop(); return true; }
  if (id === 'magpie') { const q = homeOf(f, T, s), u = 1 - smooth(0, 0.16, age); FP.along(v.x / l, v.y / l + 0.25, v.z / l, 0, 1, 0); FP.put(ID.magpie, x0 + (q ? q.x * u : 0), y0 + (q ? q.y * u : 0), z0 + (q ? q.z * u : 0), 0.52, PAP.magpie.a, PAP.magpie.b, 0.9 * Math.sin(T * 16 + sd), 0.35); if (age > 0.12) { FP.tumble(sd, T * 4); FP.put(ID.disc, x0 + v.x / l * 0.6, y0 + v.y / l * 0.6 - 0.12, z0 + v.z / l * 0.6, 0.17, GOLD, WHITE, 0, 0.6); } return true; }
  if (id === 'letter') { FP.alongEye(v.x, v.y, v.z, x0, y0, z0); FP.spinZ(T * 5 + sd); FP.put(ID.knot, x0, y0, z0, 0.5 * smooth(0, 0.1, age), PAP.letter.a, GOLD, 0, 0.4); return true; }
  if (id === 'snow') { FP.alongEye(v.x, v.y, v.z, x0, y0, z0); FP.spinZ(T * 6 + sd); FP.put(ID.snow, x0, y0, z0, 0.42, PAP.snow.a, PAP.snow.b, 0, 0.45); return true; }
  if (id === 'blade') { const a = v.x / l, b = v.y / l, c = v.z / l; FP.face(-a * 0.8, 0.6 - b * 0.8, -c * 0.8, a * 0.6, b * 0.6 + 0.8, c * 0.6); FP.spinY(0.3 * Math.sin(T * 6 + sd)); FP.put(ID.crescent, x0 - a * 0.8, y0, z0 - c * 0.8, 1.7 * smooth(0, 0.12, age), f.miao ? GOLD : WINDD, WHITE, 0, 0.6); return true; } // [duelview] 8s it stood edge-on to her: now it leans back and shows its bow
  if (id === 'wheel' || id === 'edge' || id === 'bloom') { FP.alongEye(v.x, v.y, v.z, x0, y0, z0); FP.spinY(T * 7 + sd); FP.put(id === 'edge' ? ID.needle : ID.bitpetal, x0, y0, z0, id === 'edge' ? 0.34 : 0.3, id === 'wheel' ? PAP.wheel.a : id === 'edge' ? WIND : PAP.lotus.a, id === 'wheel' ? PAP.wheel.b : WHITE, 0.3, 0.4); return true; }
  return false;
}
/** A bullet a fold holds: folded into a letter, or with a flake grown on it. → true: draw nothing else. */
const heldSize = (e, q) => { const d = Math.hypot(F.eye[0] - e.p.x, F.eye[1] - e.p.y, F.eye[2] - e.p.z); return Math.min(q, d * F.tan * 0.075) * smooth(1.5, 5, d); }; // [duelview] 8s never more than a ninth of the picture's height
function held(e, sd, T, s) {
  let id = ''; for (const G of (s.duel && s.duel.folds) || []) if (G.no === e.held) { id = G.id; if (id === 'letter') { const u = clamp01((G.t - 0.2 - ((sd * 0.618) % 1) * 0.16) / 0.2); if (u <= 0) return false; FP.faceEye(e.p.x, e.p.y, e.p.z, 0.25 * Math.sin(T * 2 + sd)); FP.put(ID.knot, e.p.x, e.p.y, e.p.z, heldSize(e, Math.max(0.5, e.r * 0.95)) * st(u, 0, 1), PAP.letter.a, GOLD, 0, 0.4); return true; } if (id === 'snow') { const u = st(clamp01((G.t - 0.1 - ((sd * 0.618) % 1) * 0.2) / 0.2), 0, 1); if (u > 0.01) { FP.faceEye(e.p.x, e.p.y, e.p.z, sd); const l = Math.hypot(F.eye[0] - e.p.x, F.eye[1] - e.p.y, F.eye[2] - e.p.z) || 1, w = Math.max(0.4, e.r) * 0.5; FP.put(ID.snow, e.p.x + (F.eye[0] - e.p.x) / l * w, e.p.y + (F.eye[1] - e.p.y) / l * w, e.p.z + (F.eye[2] - e.p.z) / l * w, heldSize(e, Math.max(0.42, e.r * 0.85)) * u, WHITE, PAP.snow.b, 0, 0.45); } return false; } }
  return false;
}
/** A bullet a fold took. */
function popFold(o, sty, thin) {
  const x = o.x, y = o.y, z = o.z, r = o.r || 0.5; if (rnd() < 0.25 + thin) FP.tear(sty.id, x, y, z, r * 0.9, sty.a, sty.b, 0, 0, 0, o.w ? 5 : 2, 3.4, 0.5); if (rnd() < thin) FP.confetti(x, y, z, 2, 5, 0, 0.2, 0, 1, 0.08, 0.6, sty.a, WHITE, sty.b);
}

// ================================================================== the arts of the tree
const AR = { fan: 0, guard: -1, bloomK: 0, harm: 0, fx: 0, fy: 0, fz: 0, fr: 8 };
function arts(s, T, dt) {
  const X = s.duel && s.duel.fold, P = s.p.pos, B = s.beat && s.beat.on ? s.beat : null; const fight = s.phase === 'fight';
  // 纸扇: she is still and it stands open over her shoulder
  AR.fan += ((fight && X && X.fanUp ? 1 : 0) - AR.fan) * Math.min(1, dt * 14); if (AR.fan > 0.03) { const J = PAP.jade; facing(P.x + F.right[0] * 0.75, P.y + 0.15, P.z + F.right[2] * 0.75, 1.35, -0.5 + 0.05 * Math.sin(T * 2)); push(); move(0, 0, -0.5); FIG.fan(AR.fan, J.a, J.b, J.b, WHITE, 1); pop(); }
  // 纸甲: folded plates close round her
  if (AR.guard >= 0) { AR.guard += dt; const k = AR.guard, D = 1.1; if (k > D) AR.guard = -1; else for (let i = 0; i < 9; i++) { const row = i % 3, a = Math.floor(i / 3) / 3 * TAU + row * 0.7 + T * 0.9, o = clamp01((k - i * 0.02) / 0.2) * (1 - smooth(D - 0.25, D, k)), R = 1.25 + 0.4 * (1 - o), x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R, y = P.y - 0.75 + row * 0.72; if (o < 0.03) continue; FP.face(Math.cos(a), 0.12, Math.sin(a), 0, 1, 0); pen.at(x, y, z, 0.62 * (0.4 + 0.6 * o)); FIG.plate(o, PAP.jade.a, PAP.jade.b, GOLD); } }
  // 花阵: the flower that stands in the loop
  const FB = X && X.bloom, on = !!(fight && FB && FB.on && FB.loop); AR.bloomK += ((on ? 1 : 0) - AR.bloomK) * Math.min(1, dt * (on ? 7 : 9)); if (on) { AR.fx = FB.loop.cx; AR.fy = FB.loop.cy !== undefined ? FB.loop.cy : (FB.loop.y0 + FB.loop.y1) / 2; AR.fz = FB.loop.cz; AR.fr = Math.min(12, FB.loop.r || 9); }
  if (AR.bloomK > 0.03) { const K = PAP.lotus, R = AR.fr * 0.55, pu = B ? B.pulse || 0 : 0; ground(); FP.spinY(T * 0.35); pen.at(AR.fx, AR.fy - 2.2, AR.fz, R); FIG.flower(AR.bloomK, 9, K.a, K.b, GOLD, WHITE, 0.62 - 0.12 * pu, 0.26, 0, 1, 0); FIG.flower(clamp01(AR.bloomK * 1.2 - 0.2), 7, K.b, K.a, GOLD, WHITE, 1.0 - 0.15 * pu, 0.2, 0, 0.62, 0.4); }
  // 和鸣: a lotus of twelve sheets opens under her feet and beats time
  const har = s.p.harmony > 0 && s.phase !== 'lose' ? 1 : 0; AR.harm += (har - AR.harm) * Math.min(1, dt * (har ? 5 : 8)); if (AR.harm > 0.03) { const pu = B ? B.pulse || 0 : 0; ground(); FP.spinY(T * 0.5); pen.at(P.x, P.y - 1.92, P.z, 1.8 + 0.18 * pu); /* [duelview] 8s its tips stay under her soles, also when the eye looks up: she is whole */ FIG.flower(AR.harm, 8, GOLD, WHITE, C('miaoD'), WHITE, 0.34 - 0.1 * pu, 0.27, 0, 1, 0); FIG.flower(AR.harm, 8, C('f_lampD'), GOLD, GOLD, WHITE, 0.8 - 0.12 * pu, 0.2, 0, 0.6, 0.39); }
}

// ================================================================== the frame
function onEvent(e, s) {
  const p = s.p, P = p.pos, D = s.duel, X = D && D.fold, lvOf = (id) => (WB.arts ? Math.max(0, WB.arts.level(s, id) - 1) : 0);
  if (e === 'bomb') { piece('bell', 1.25, P.x, P.y, P.z, 0, 0, 0, 1, 0); return true; }
  if (e === 'fold.land:leopard') { const b = s.boss && s.boss.pos; if (b) { const lv = lvOf('leopard'), K = PAP.leopard; piece('claw', 0.75, b.x + (P.x - b.x) / aim.d * 1.6, b.y + 0.2, b.z + (P.z - b.z) / aim.d * 1.6, 0, 0, 0, 1 + 0.15 * lv, lv); FP.confetti(b.x, b.y, b.z, 34, 13, -aim.x * 0.4, 0.5, -aim.z * 0.4, 1, 0.16, 1.3, K.a, K.b, K.i); } }
  else if (e === 'fold.land:arrow') { const b = s.boss && s.boss.pos; if (b) { const lv = lvOf('arrow'), K = PAP.arrow; piece('hole', 0.95, b.x + aim.x * 1.5, b.y, b.z + aim.z * 1.5, aim.x, aim.y, aim.z, 2.9 + 0.4 * lv, lv); FP.confetti(b.x, b.y, b.z, 40, 17, aim.x * 0.9, 0.3, aim.z * 0.9, 0.8, 0.17, 1.4, K.a, K.b, WHITE); } }
  else if (e === 'fold.land:snow') { const b = s.boss && s.boss.pos; for (let i = 0; i < (F.low ? 14 : 34); i++) { const a = rnd() * TAU, d = 3 + rnd() * 11, c = b || P; FP.bit(ID.snow, c.x + Math.cos(a) * d - aim.x * 6, c.y + 4 + rnd() * 9, c.z + Math.sin(a) * d - aim.z * 6, Math.cos(a) * 2, -1.5, Math.sin(a) * 2, 0.24 + 0.24 * rnd(), 2.2 + rnd(), WHITE, PAP.snow.b, 0.4, 1.4, 1.5, 2.4, 0, rnd() * 0.2, 0.45); } }
  else if (e === 'fold.land:letter') FP.confetti(P.x + aim.x * 6, P.y - 1.5, P.z + aim.z * 6, 18, 8, aim.x, 0.4, aim.z, 0.8, 0.12, 1, PAP.letter.a, PAP.letter.b, WHITE);
  else if (e === 'fold.loose') { const r = recOf('arrow'); if (r) r.p2 = 0; }
  else if (e.startsWith('shield:')) { const H = X && X.sh, k = e.slice(7); if (H) { if (k === 'double') piece('torn', 1.0, H.x, H.y, H.z, H.dx, 0, H.dz, 1.06, lvOf('double')); else if (k === 'fan') { piece('fanrip', 0.9, H.x, H.y, H.z, H.dx, 0, H.dz, 1, 0); AR.fan = 0; } else { piece('cranes', 1.25, H.x, H.y, H.z, 0, 0, 0, 1, 0); FP.confetti(H.x, H.y, H.z, 20, 8, 0, 0.6, 0, 1, 0.1, 1.2, WHITE, PAP.lotus.a, GOLD); } } }
  else if (e === 'again') { piece('wave', 0.36, P.x, P.y - 0.2, P.z, GOLD, WHITE, 0, 10.5, 0); } // [duelview] 8s gold like the first wave (it was the red of what hurts)
  else if (e === 'breath') { piece('wave', 0.5, P.x, P.y - 0.4, P.z, PAP.jade.a, PAP.jade.b, 0, 13, 0); }
  else if (e === 'tread') { piece('wave', 0.34, P.x, P.y - 0.9, P.z, WIND, WHITE, 0, 8, 0); }
  else if (e === 'guard') AR.guard = 0;
  else if (e === 'hum') FP.rosette(P.x + F.right[0] * 0.9, P.y + 1.1, P.z + F.right[2] * 0.9, 0.3, 0.6, PAP.bell.a, PAP.bell.b, 0);
  else if (e === 'chain') { for (let i = 0; i < 3; i++) FP.snap(P.x, P.y - 0.5 + i * 0.5, P.z, 0.3 * (i - 1), 1, 0.2, 2.6 + i * 0.5, i & 1 ? GOLD : WIND, WHITE); }
  else if (e.startsWith('side:') && s.boss) { const b = s.boss.pos, v = p.vel, l = Math.hypot(v.x, v.y, v.z) || 1; const ex = F.eye[0] - b.x, ey = F.eye[1] - b.y, ez = F.eye[2] - b.z, d = Math.hypot(ex, ey, ez) || 1, g = (WB.cards && WB.cards.grow ? WB.cards.grow({ kind: 'keeper', d }) : 1) * 1.15, u = 1 / Math.hypot(ex / d, ey / d + 0.5, ez / d), nx = ex / d * u, ny = (ey / d + 0.5) * u, nz = ez / d * u; FP.slash(b.x, b.y, b.z, 4.6 * g, 0.36, GOLD, WHITE, nx, ny, nz, v.x / l, v.y / l + 0.4, v.z / l, 2.7); FP.slash(b.x, b.y + 0.4, b.z, 3.7 * g, 0.42, WHITE, WINDD, nx, ny, nz, -v.x / l, 0.6 - v.y / l, -v.z / l, 2.4); } // [duelview] 8s it faces her and is as large as the keeper is drawn
  else if (e.startsWith('fold.take:')) { /* the lantern itself tells it */ }
  else if (e.startsWith('strike:')) { const r = recOf('pebble'); if (r && !e.endsWith('san')) r.k = 1; }
  else if (e === 'fold.back') { piece('cranes', 1, P.x, P.y, P.z, 0, 0, 0, 1, 0); }
  return false;
}
const api = {
  FIG, PAP, pose, facing, ground, st, tri2, rip, hole, crests, piece, friend, held, pop: popFold, onEvent, still: null, REC, PCS, OPEN,
  update(frame) {
    const s = frame.sim, T = F.t, dt = api.still === null ? F.dt : 0; if (!s || !s.p || !WB.arts) return; const P = s.p.pos, fight = s.phase === 'fight', L = fight && s.duel && s.duel.folds ? s.duel.folds : null, R = s.arts && s.arts.run;
    if (s.boss && s.boss.pos) { const b = s.boss.pos, dx = b.x - P.x, dy = b.y - P.y, dz = b.z - P.z, l = Math.hypot(dx, dy, dz) || 1, h = Math.hypot(dx, dz) || 1; aim.x = dx / h; aim.y = dy / l; aim.z = dz / h; aim.d = l; } else { aim.x = Math.sin(s.p.yaw || 0); aim.y = 0; aim.z = Math.cos(s.p.yaw || 0); aim.d = 30; }
    const ev = frame.events; for (let i = 0; i < ev.length; i++) if (typeof ev[i] === 'string') onEvent(ev[i], s);
    if (L) for (let i = 0; i < L.length; i++) { const G = L[i], r = record(G, G.id, G.lv, false); r.t = G.t; if (G.id !== 'letter' && G.id !== 'snow' && G.id !== 'moon') { r.x = G.x; r.y = G.y; r.z = G.z; } }
    if (R) { const r = record(R, R.id, WB.arts.level ? Math.max(0, WB.arts.level(s, R.id) - 1) : 0, true); r.t = R.t; }
    for (const r of REC) { if (!r.on) continue; let live = r.G === R && !!R; if (!live && L) for (let i = 0; i < L.length; i++) if (L[i] === r.G) live = true; if (!live) { if (r.end < 0) { r.end = 0; } r.G = null; r.end += dt; r.t += dt; if (r.end > SHUT) { r.on = false; continue; } } const D = DRAW[r.id]; if (D) D(r, s, T, clamp01(r.t / OPEN), r.end < 0 ? 0 : clamp01(r.end / SHUT)); }
    if (s.arts) { // out in the world: the swallow that leads, the double that waits, the lamp that lights from afar
      const M = s.arts.mark, Q0 = s.arts.scout; if (Q0) { const Q = SC, far = Math.hypot(Q0.x - s.p.pos.x, Q0.y - s.p.pos.y, Q0.z - s.p.pos.z), sd = Math.min(5, far * 0.16); Q.x = Q0.x + F.right[0] * sd; Q.y = Q0.y + Math.min(6, far * 0.15); Q.z = Q0.z + F.right[2] * sd; Q.vx = Q0.vx; Q.vy = Q0.vy; Q.vz = Q0.vz; Q.t = Q0.t; Q.by = Q0.by; /* (it flies a little beside and above its way: behind her hat nobody would see it) */ const l = Math.hypot(Q.vx, Q.vy, Q.vz) || 1, k = clamp01(Q.t / 0.4), de = Math.hypot(Q.x - F.eye[0], Q.y - F.eye[1], Q.z - F.eye[2]), sz = Math.max(1.9, Math.min(8, de * 0.08)); { const tx = -Q.vx / l, ty = -Q.vy / l, tz = -Q.vz / l, w0 = Math.max(0.05, de * F.px * 2); let ax = Q.x + tx * sz * 0.5, ay = Q.y + ty * sz * 0.5, az = Q.z + tz * sz * 0.5; for (let i = 1; i <= 9; i++) { const u = i / 9, q = sz * (0.5 + 3.4 * u), sw = sz * 0.3 * u * Math.sin(u * 7 - T * 9), bx = Q.x + tx * q + F.right[0] * sw, by = Q.y + ty * q - sz * 0.5 * u * u + sw * 0.4, bz = Q.z + tz * q + F.right[2] * sw; FP.rib(ax, ay, az, w0 * (1.1 - 0.5 * (u - 1 / 9)), bx, by, bz, w0 * (1.1 - 0.5 * u), 0, 0, 0, 0, 0, 0, 0, 1, THREAD, THREAD, 0.3, 0); ax = bx; ay = by; az = bz; } } const nd = Q.vy / l + 0.66; /* (nose up: from behind she sees its back and both wings) */ if (Q.by === 'pebble') { pose(Q.x, Q.y, Q.z, Q.vx / l, nd, Q.vz / l, 0, 1, 0, sz); FIG.bird(k, 0.15 + 0.6 * Math.sin(T * 13), 1, PAP.pebble.a, PAP.pebble.b, PAP.pebble.i, WHITE); push(); move(1.16, -0.1, 0); stretch(0.24, 0.24, 0.24); FIG.stone(PAP.pebble.i, GOLD); pop(); } else { pose(Q.x, Q.y, Q.z, Q.vx / l, nd, Q.vz / l, 0, 1, 0, sz); FIG.bird(k, 0.12 + 0.55 * Math.sin(T * 12), 0, PAP.swallow.a, PAP.swallow.b, INK, WHITE); if (Q.by === 'letter') { push(); move(0.1, -0.36, 0); stretch(0.3, 0.3, 0.3); FIG.knot(1, 0); pop(); } } }
      if (M && !fight) { const d = Math.hypot(M.x - F.eye[0], M.y - F.eye[1], M.z - F.eye[2]); if (d < 700) { facing(M.x, M.y + 0.05 * Math.sin(T * 2), M.z, 1.06, 0.07 * Math.sin(T * 1.7)); FIG.double(1, 0, 0); } }
      if (s.arts.lampT > 0 && !fight) { const k = Math.min(1, s.arts.lampT / 0.35, (5 - s.arts.lampT) / 0.34), a = T * 0.9; for (let i = 0; i < 3; i++) { const b = a + i * TAU / 3; pose(P.x + Math.cos(b) * 2.1, P.y + 1.5 + 0.25 * Math.sin(T * 2 + i), P.z + Math.sin(b) * 2.1, Math.cos(b), 0, Math.sin(b), 0, 1, 0, 0.44); FIG.lamp(clamp01(k), 0, 1, 0.3 * Math.sin(T * 3 + i)); } if (frame.addLight) frame.addLight(P.x, P.y + 1.6, P.z, 1.7, 1.0, 0.45, 22); }
    }
    for (const p of PCS) { if (!p.on) continue; if (api.still !== null) p.t = api.still * p.dur; else p.t += F.dt; const k = p.t / p.dur; if (k >= 1) { p.on = false; continue; } PLAY[p.kind](p, k, frame); }
    arts(s, T, F.dt);
  },
  /** Dev: the fold `id` at level lv (0..2) folded in the running duel, then `sec` s of it. n bullets of the piece are what the chart throws. */
  demo(id, lv, sec, opt) {
    const s = WB.game.sim(), A = WB.arts, f = A.FOLD[id], g = f && f.keeper ? A.gateOf(f.keeper) : null, fr = s.frozen; if (g) { s.won.add(g.id); s.grades[g.id] = lv > 1 ? ['harmony', 'harmony', 'harmony'] : lv > 0 ? ['harmony'] : []; } s.arts.worn = id; s.p.charge = 3; s.arts.cool = 0; s.frozen = false;
    const inp = Object.assign({ focus: false }, opt && opt.input), go = (n, b) => { for (let i = 0; i < n; i++) { if (s.phase === 'fight') s.p.inv = Math.max(s.p.inv, 1); WB.sim.step(s, Object.assign({}, inp, b && !i ? { bomb: true } : null), 1 / 60); } }; const ok = s.phase === 'fight' ? A.cast(s) : (go(1, true), !!(s.arts.run || s.arts.scout || s.arts.mark || s.arts.lampT)); if (s.phase === 'fight' && id === 'bell') go(1, true); const n0 = s.events.length; go(Math.round((sec || 0) * 60)); s.frozen = fr; { const b = s.boss && s.boss.pos, P = s.p.pos; if (b) { const dx = b.x - P.x, dy = b.y - P.y, dz = b.z - P.z; s.p.yaw = Math.atan2(dx, dz); s.p.pitch = 0.5 * Math.asin(dy / (Math.hypot(dx, dy, dz) || 1)); } if (WB.view && WB.view.snapCamera) WB.view.snapCamera(); } return ok + ' ' + s.events.slice(n0 > 4 ? n0 - 4 : 0).filter((e) => /fold|shield|world/.test(e)).join(' ');
  },
  clear() { api.still = null; AR.fan = 0; AR.guard = -1; AR.bloomK = 0; for (const r of REC) r.on = false; for (const p of PCS) p.on = false; },
};
WB.fxArts = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
