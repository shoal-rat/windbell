/* WB.ground — the ground as it is DRAWN, for whoever stands on it (docs/api/actors.md). No DOM, no WebGL.
   WB.fold.top() answers for one point: the facet's plane, at most TOL from the exact ground there. The near mesh does so only at its vertices, every 1.5 m,
   and runs straight between them: on a carved path that climbs, beside a bank or a step, the two are up to 0.25 m apart (a fox cub stood in the paving to
   its knees). Vertex heights are kept per island and filled when first asked for. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const GN = 4, GM = 6 / GN, OUTG = -1e9, _gs = {}, _gw = {}, _b3 = [0, 0, 0];
function gridOf(isl) {
  if (isl._drawn !== undefined) return isl._drawn;
  const F = WB.fold.sheet(isl), plain = !F.off && !(isl.features || []).some((f) => f.type === 'paddies') && WB.fold.SIZE === 6;
  const G = plain ? { F, n: F.nx * GN + 1, m: F.nz * GN + 1, h: null } : null; if (G) G.h = new Float32Array(G.n * G.m).fill(NaN);
  Object.defineProperty(isl, '_drawn', { value: G, enumerable: false, configurable: true }); return G;
}
function gridH(isl, G, i, j) {
  if (i < 0 || j < 0 || i >= G.n || j >= G.m) return OUTG; const k = j * G.n + i, v = G.h[k]; if (v === v) return v;
  WB.fold.warp(isl, G.F.x0 + i * GM, G.F.z0 + j * GM, _gw); WB.world.sample(isl, _gw.x, _gw.z, _gs);
  return (G.h[k] = _gs.m > 0 && _gw.h > WB.fold.OUT ? WB.fold.settle(_gw.h, _gs.top) : OUTG);
}
function bary(F, x, z, ai, aj, bi, bj, ci, cj) {
  const Q = WB.fold, ax = Q.nodeX(F, ai, aj), az = Q.nodeZ(F, ai, aj), bx = Q.nodeX(F, bi, bj), bz = Q.nodeZ(F, bi, bj), cx = Q.nodeX(F, ci, cj), cz = Q.nodeZ(F, ci, cj), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; _b3[0] = a; _b3[1] = b; _b3[2] = 1 - a - b;
  return a >= -1e-6 && b >= -1e-6 && _b3[2] >= -1e-6;
}
/** Height of the drawn sheet at (x, z) on island isl, where the exact ground is y. */
function drawnTop(isl, x, z, y) {
  const Q = WB.fold, G = gridOf(isl); if (!G) return Q.top(isl, x, z, y);
  const F = G.F, i0 = Math.floor((x - F.x0) / 6), j0 = Math.floor((z - F.z0) / 6);
  for (let r = 0; r < 9; r++) {
    const q = r === 0 ? 4 : r <= 4 ? r - 1 : r, i = i0 + (q % 3) - 1, j = j0 + ((q / 3) | 0) - 1, dg = Q.diag(F, i, j); let fu, fv;
    if (dg ? bary(F, x, z, i, j, i + 1, j, i, j + 1) : bary(F, x, z, i, j, i + 1, j, i + 1, j + 1)) { fv = _b3[2]; fu = dg ? _b3[1] : _b3[1] + fv; }
    else if (dg ? bary(F, x, z, i + 1, j + 1, i + 1, j, i, j + 1) : bary(F, x, z, i, j, i, j + 1, i + 1, j + 1)) { fu = dg ? 1 - _b3[2] : _b3[2]; fv = dg ? 1 - _b3[1] : _b3[1] + fu; }
    else continue;
    if (Q.steep(isl, F, i, j)) return Q.top(isl, x, z, y);
    const gu = Math.max(0, Math.min(GN - 1e-6, fu * GN)), gv = Math.max(0, Math.min(GN - 1e-6, fv * GN)), a = Math.floor(gu), b = Math.floor(gv), u = gu - a, v = gv - b, I = i * GN + a, J = j * GN + b;
    let h0, h1, h2, w0, w1, w2;
    if (!dg) { h0 = gridH(isl, G, I, J); h2 = gridH(isl, G, I + 1, J + 1); if (u >= v) { w0 = 1 - u; w1 = u - v; w2 = v; h1 = gridH(isl, G, I + 1, J); } else { w0 = 1 - v; w1 = v - u; w2 = u; h1 = gridH(isl, G, I, J + 1); } }
    else { h1 = gridH(isl, G, I + 1, J); h2 = gridH(isl, G, I, J + 1); if (u + v <= 1) { w0 = 1 - u - v; w1 = u; w2 = v; h0 = gridH(isl, G, I, J); } else { w0 = u + v - 1; w1 = 1 - v; w2 = 1 - u; h0 = gridH(isl, G, I + 1, J + 1); } }
    if (h0 <= OUTG || h1 <= OUTG || h2 <= OUTG) return Q.top(isl, x, z, y);
    return w0 * h0 + w1 * h1 + w2 * h2;
  }
  return y;
}
/** What to add to the height of a thing whose feet are at the exact height y so that it stands on the paper as it is drawn (cf. WB.fold.lift). */
function lift(x, z, y) {
  const s = WB.world.surface(x, z, y + 0.6); if (!s) return 0; const g = s.y, h = y - g; if (h > 1.1) return 0; if (!s.island) return WB.fold.lift(x, z, y);
  let d = drawnTop(s.island, x, z, g) - g; if (s.island.region === 'lanterns' && Math.abs(d) > 0.3) d = 0;   // [orch] 8t the terraces of the town are paved to their very edge: the slabs lie on the exact ground (WB.fold.seat) and carry her, not the boards of the bank below (she stood in the paving to her neck)
  return Math.max(-1.6, Math.min(1.6, d)) * (h < 0.15 ? 1 : (1.1 - h) / 0.95);
}
WB.ground = { top: drawnTop, lift };
})(typeof globalThis !== 'undefined' ? globalThis : this);
