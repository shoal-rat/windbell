/* WB.fold — the ground as one folded sheet (origami world, docs/api/paper.md). Pure: no DOM, no WebGL.
   Every island carries a crease pattern: a lattice of SIZE metres from its bounds corner, its nodes moved by a hash, each
   quad split along one diagonal. A facet is the plane through its three nodes; the terrain mesher puts every vertex of
   its grid on a facet (warp), so all LODs show the same creases, and whatever stands on the ground asks top() for the
   height of the sheet. The sheet never leaves the exact ground (W.sample) by more than TOL metres: walking, landing and
   every rule keep using the exact ground.
   Where the ground is too steep to walk (a quad of the lattice steeper than STEEP) it is no folded sheet but STACKED CARD, like an
   architect's contour model: level boards, each STRATA thick, whose edges follow the contour lines (boards, terr). The same strata
   run through a whole region: cliffs, pillars and the undersides of its islands are cut from the same pile. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const SIZE = 6, JIT = 0.25, TOL = 0.26, RELIEF = 0.2;   // m lattice · node jitter (share of SIZE) · m largest gap to the exact ground · m of extra relief on open meadow
const S = {}, C = {}, OUT = -1e9;
const STEEP = 1.2, ALPHA = 0.6;                    // rise per metre from which ground is stacked card · share of a board's thickness at which its edge cuts the slope
const hash = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** The lattice of an island (created on first use): node heights are sampled lazily. */
function sheet(isl) {
  if (isl._fold) return isl._fold;
  const b = isl.bounds, nx = Math.ceil((b.maxX - b.minX) / SIZE) + 3, nz = Math.ceil((b.maxZ - b.minZ) / SIZE) + 3;
  const seed = (isl.seed | 0) + 17, off = !!isl.features && isl.features.some((f) => f.type === 'mirror');
  const F = { x0: b.minX, z0: b.minZ, nx, nz, seed, off, h: new Float32Array(nx * nz).fill(NaN) };
  Object.defineProperty(isl, '_fold', { value: F, enumerable: false, configurable: true });
  return F;
}
const nodeX = (F, i, j) => F.x0 + (i + (hash(i, j, F.seed) - 0.5) * 2 * JIT) * SIZE;
const nodeZ = (F, i, j) => F.z0 + (j + (hash(i, j, F.seed + 1) - 0.5) * 2 * JIT) * SIZE;
/** Height of the sheet at a node, OUT where the island has no top there. */
function nodeH(isl, F, i, j) {
  if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return OUT;
  const k = j * F.nx + i, v = F.h[k];
  if (v === v) return v;
  const x = nodeX(F, i, j), z = nodeZ(F, i, j), W = WB.world;
  W.sample(isl, x, z, S);
  if (!(S.m > 0)) return (F.h[k] = OUT);
  const top = S.top;
  W.cover(isl, x, z, C);
  const open = Math.max(0, Math.min(1, C.grass + 0.5 * C.moss - 2 * C.path - 2 * C.water)) * Math.min(1, Math.max(0, S.m) / 6);
  return (F.h[k] = top + (hash(i, j, F.seed + 2) - 0.5) * 2 * RELIEF * open);
}
/** Which diagonal splits quad (i, j): 0 = (0,0)–(1,1), 1 = (1,0)–(0,1). Alternating (diamond folds), some turned by hash. */
const diag = (F, i, j) => ((i + j) & 1) ^ (hash(i, j, F.seed + 3) < 0.16 ? 1 : 0);
/**
 * Mesh vertex (x, z) of an undistorted grid → its place on the sheet. out: {x, z, h: facet height or OUT, d: diagonal of its quad}.
 * Grid lines every SIZE m map to creases; vertices between them stay on their facet's plane.
 */
function warp(isl, x, z, out) {
  const F = sheet(isl), u = (x - F.x0) / SIZE, v = (z - F.z0) / SIZE;
  const i = Math.floor(u + 1e-5), j = Math.floor(v + 1e-5), fu = Math.max(0, u - i), fv = Math.max(0, v - j), dg = diag(F, i, j);
  let a, b, c, ai, aj, bi, bj, ci, cj;
  if (!dg) {
    if (fu >= fv) { a = 1 - fu; b = fu - fv; c = fv; ai = i; aj = j; bi = i + 1; bj = j; ci = i + 1; cj = j + 1; }
    else { a = 1 - fv; b = fv - fu; c = fu; ai = i; aj = j; bi = i; bj = j + 1; ci = i + 1; cj = j + 1; }
  } else if (fu + fv <= 1) { a = 1 - fu - fv; b = fu; c = fv; ai = i; aj = j; bi = i + 1; bj = j; ci = i; cj = j + 1; }
  else { a = fu + fv - 1; b = 1 - fv; c = 1 - fu; ai = i + 1; aj = j + 1; bi = i + 1; bj = j; ci = i; cj = j + 1; }
  out.x = a * nodeX(F, ai, aj) + b * nodeX(F, bi, bj) + c * nodeX(F, ci, cj);
  out.z = a * nodeZ(F, ai, aj) + b * nodeZ(F, bi, bj) + c * nodeZ(F, ci, cj);
  out.d = dg;
  if (F.off) { out.h = OUT; return out; }
  const ha = a > 1e-6 ? nodeH(isl, F, ai, aj) : 0, hb = b > 1e-6 ? nodeH(isl, F, bi, bj) : 0, hc = c > 1e-6 ? nodeH(isl, F, ci, cj) : 0;
  out.h = ha <= OUT || hb <= OUT || hc <= OUT ? OUT : a * ha + b * hb + c * hc;
  return out;
}
/** Sheet height from the facet's plane h and the exact ground y (never further apart than TOL; k 0..1 = how much it folds). */
const settle = (h, y, k = 1) => (h <= OUT ? y : y + Math.max(-TOL, Math.min(TOL, h - y)) * k);
// ------------------------------------------------------------------ stacked card: the strata
const TH = [1.5, 2.3, 3.4, 5, 7], PILES = new Map(), Y0 = -420, Y1 = 900;
/** The pile of boards of a region at a thickness class (metres, mean): {z: board k lies between z[k] and z[k + 1], base}. Same for every caller. */
function pile(region, thick) {
  let c = 0; while (c < TH.length - 1 && thick > (TH[c] + TH[c + 1]) * 0.5) c++;
  const key = (region || '') + c; let P = PILES.get(key); if (P) return P;
  let rs = 7; for (const ch of region || '') rs = (rs * 31 + ch.charCodeAt(0)) | 0;
  const z = [Y0], base = TH[c]; for (let k = 0; z[k] < Y1; k++) z.push(z[k] + base * (0.62 + 0.86 * hash(k, c, rs)));
  P = { z: Float64Array.from(z), base }; PILES.set(key, P); return P;
}
/** Index of the board that holds level y. */
function boardAt(P, y) { let a = 0, b = P.z.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (P.z[m] <= y) a = m; else b = m - 1; } return a; }
/** Level of the stack where the plain slope has height y: the top of the highest board whose edge lies below y. */
function terr(P, y) { let k = boardAt(P, y); if (y <= P.z[k] + ALPHA * (P.z[k + 1] - P.z[k])) k--; return P.z[k + 1]; }
const topPile = (isl) => pile(isl.region, Math.min(7, Math.max(2.3, (isl.depth || 20) / 9)));
/** Is quad (i, j) of an island's lattice stacked card? (cached) Every corner on the island, the ground steeper than STEEP. */
function steep(isl, F, i, j) {
  if (F.off || i < 0 || j < 0 || i >= F.nx - 1 || j >= F.nz - 1) return false;
  if (!F.st) F.st = new Uint8Array(F.nx * F.nz);
  const k = j * F.nx + i; if (F.st[k]) return F.st[k] === 2;
  const a = nodeH(isl, F, i, j), b = nodeH(isl, F, i + 1, j), c = nodeH(isl, F, i, j + 1), d = nodeH(isl, F, i + 1, j + 1);
  let r = false;
  if (a > OUT && b > OUT && c > OUT && d > OUT) {                // the plane through the diagonals: mean rise of the quad at its true corners
    const x1 = nodeX(F, i + 1, j + 1) - nodeX(F, i, j), z1 = nodeZ(F, i + 1, j + 1) - nodeZ(F, i, j), x2 = nodeX(F, i, j + 1) - nodeX(F, i + 1, j), z2 = nodeZ(F, i, j + 1) - nodeZ(F, i + 1, j), D = x1 * z2 - z1 * x2;
    r = Math.hypot((d - a) * z2 - z1 * (c - b), x1 * (c - b) - (d - a) * x2) > STEEP * Math.abs(D);
  }
  F.st[k] = r ? 2 : 1; return r;
}
const P3 = new Float64Array(6);
function inTri(F, x, z, ai, aj, bi, bj, ci, cj, w) {
  const ax = nodeX(F, ai, aj), az = nodeZ(F, ai, aj), bx = nodeX(F, bi, bj), bz = nodeZ(F, bi, bj), cx = nodeX(F, ci, cj), cz = nodeZ(F, ci, cj);
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  w[0] = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d; w[1] = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; w[2] = 1 - w[0] - w[1];
  return w[0] >= -1e-6 && w[1] >= -1e-6 && w[2] >= -1e-6;
}
/** Height of the sheet under (x, z) given the exact ground y there (for roots, feet, bases). */
function top(isl, x, z, y) {
  const F = sheet(isl); if (F.off) return y;
  const i0 = Math.floor((x - F.x0) / SIZE), j0 = Math.floor((z - F.z0) / SIZE);
  for (let r = 0; r < 9; r++) {
    const q = r === 0 ? 4 : r <= 4 ? r - 1 : r, i = i0 + (q % 3) - 1, j = j0 + ((q / 3) | 0) - 1, dg = diag(F, i, j);
    const t1 = dg ? inTri(F, x, z, i, j, i + 1, j, i, j + 1, P3) : inTri(F, x, z, i, j, i + 1, j, i + 1, j + 1, P3);
    let h0, h1, h2;
    if (t1) { h0 = nodeH(isl, F, i, j); h1 = nodeH(isl, F, i + 1, j); h2 = dg ? nodeH(isl, F, i, j + 1) : nodeH(isl, F, i + 1, j + 1); }
    else if (dg ? inTri(F, x, z, i + 1, j + 1, i + 1, j, i, j + 1, P3) : inTri(F, x, z, i, j, i, j + 1, i + 1, j + 1, P3)) {
      if (dg) { h0 = nodeH(isl, F, i + 1, j + 1); h1 = nodeH(isl, F, i + 1, j); h2 = nodeH(isl, F, i, j + 1); }
      else { h0 = nodeH(isl, F, i, j); h1 = nodeH(isl, F, i, j + 1); h2 = nodeH(isl, F, i + 1, j + 1); }
    } else continue;
    if (h0 <= OUT || h1 <= OUT || h2 <= OUT) return y;
    if (steep(isl, F, i, j)) return terr(topPile(isl), P3[0] * h0 + P3[1] * h1 + P3[2] * h2);
    return settle(P3[0] * h0 + P3[1] * h1 + P3[2] * h2, y);
  }
  return y;
}
/** What to add to the height of a thing whose feet are at the exact height y so that it stands ON the paper: the sheet under (x, z) less the exact
    ground there. Whole while it touches the ground, gone a metre above it (a landing settles onto the sheet). 0 off the islands. */
function lift(x, z, y) {
  const s = WB.world.surface(x, z, y + 0.6); if (!s) return 0;
  const g = s.y, h = y - g; if (h > 1.1) return 0;
  const d = top(s.island, x, z, g) - g;
  return Math.max(-1.6, Math.min(1.6, d)) * (h < 0.15 ? 1 : (1.1 - h) / 0.95);
}
/** The sheet's height for a foot, post or wall at the exact ground y; steep ground (stacked card) keeps y: a stair or a rail follows the slope, not the boards. */
function seat(isl, x, z, y) { const t = top(isl, x, z, y); return Math.abs(t - y) <= TOL + 1e-3 ? t : y; }
WB.fold = { SIZE, TOL, OUT, ALPHA, sheet, warp, settle, top, lift, seat, pile, boardAt, terr, topPile, steep, nodeX, nodeZ, nodeH, diag, hash };
})(typeof globalThis !== 'undefined' ? globalThis : this);
