/* WB.terrainKit — CPU meshers of the terrain slot (owner: terrain). Pure typed-array code, no GL. The world is a paper model
   (docs/api/paper.md): two crafts only —
   1 the folded sheet: the walkable top of an island, a grid laid on the creases of WB.fold, rim clipped along m = 0 by marching
     squares (bisected crossings), central-difference normals at a fixed 0.75 m step (identical across tiles and LODs), W.cover
     weights, baked occlusion; its cut rim is a pale band RIM metres high.
   2 stacked card: everything steep. Level boards (WB.fold.pile: the same strata through a whole region), cut along contour lines:
     stackTri — boards from one triangle of a height field (cliffs of the top, the whole underside of an island);
     ringStack — pillars, spires, granite: one polygon per board round the loft's axis, each board a little in or out;
     sliceStack — arches, boulders: the exact solid (W.formationGap) sliced at the middle of every board.
     So silhouettes are really stepped, walls are flat facets 3–10 m wide, and a face is 2 triangles however large it is.
   Every job is incremental: job.step(deadline) → true when done; job.mesh is MeshData (or null = empty).
   Vertex layout (read by the terrain shader):
     tops:   col = (rock outcrop, laid path, metres from the rim ≤ 60, snow — or −1000 − q on islands with paddies)
             uv.x = integer: sand 4 b · trodden 4 b · litter 4 b · litter colour 3 b · paddy 1 b
     boards: col = (thickness m, board index + height 0..1 in it, shade of the board above 0..1, material) · uv.x = −1, steep ground −2, undersides −11
             material: walls 0, 1 = lower edge open · ledges 0 card, 1 the place's sheets, 2 snow · 3 the cut rim of the top sheet
     uv.y = id·256 + round(ao·255) + 0.999·wet       (id = object index for the far batch fade table; wet: far and mid pieces the paddy weight, detail pieces the height above the pool beside, shoreOf) */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const MA = WB.math;
const TAU = Math.PI * 2;
const E = 0.75;            // normal step (m) — fixed, so every LOD and tile gets the same normal at a point
const VMAX = 150000;       // scratch capacity (vertices)
const RIM = 0.4;           // m, thickness of the top sheet where it is cut at the rim

// ------------------------------------------------------------------ scratch (shared: one job runs at a time)
const SP = new Float32Array(VMAX * 3), SN = new Float32Array(VMAX * 3), SC = new Float32Array(VMAX * 4), SU = new Float32Array(VMAX * 2);
const SI = new Uint32Array(VMAX * 6);
let nv = 0, ni = 0;
const bmin = [0, 0, 0], bmax = [0, 0, 0];
function resetOut() { nv = 0; ni = 0; bmin[0] = bmin[1] = bmin[2] = Infinity; bmax[0] = bmax[1] = bmax[2] = -Infinity; }
function vtx(x, y, z, nx, ny, nz, c0, c1, c2, c3, u0, u1) {
  if (nv >= VMAX) return VMAX - 1;
  const i = nv++, p = i * 3, c = i * 4, u = i * 2;
  SP[p] = x; SP[p + 1] = y; SP[p + 2] = z; SN[p] = nx; SN[p + 1] = ny; SN[p + 2] = nz;
  SC[c] = c0; SC[c + 1] = c1; SC[c + 2] = c2; SC[c + 3] = c3; SU[u] = u0; SU[u + 1] = u1;
  if (x < bmin[0]) bmin[0] = x; if (y < bmin[1]) bmin[1] = y; if (z < bmin[2]) bmin[2] = z;
  if (x > bmax[0]) bmax[0] = x; if (y > bmax[1]) bmax[1] = y; if (z > bmax[2]) bmax[2] = z;
  return i;
}
function copyVtx(i, y) { const p = i * 3, c = i * 4, u = i * 2; return vtx(SP[p], y, SP[p + 2], SN[p], SN[p + 1], SN[p + 2], SC[c], SC[c + 1], SC[c + 2], SC[c + 3], SU[u], SU[u + 1]); }
function tri(a, b, c) { if (ni + 3 > SI.length) return; SI[ni++] = a; SI[ni++] = b; SI[ni++] = c; }
/** Triangle wound so its right-handed normal points along (nx,ny,nz). */
function triTo(a, b, c, nx, ny, nz) {
  const ax = SP[b * 3] - SP[a * 3], ay = SP[b * 3 + 1] - SP[a * 3 + 1], az = SP[b * 3 + 2] - SP[a * 3 + 2];
  const bx = SP[c * 3] - SP[a * 3], by = SP[c * 3 + 1] - SP[a * 3 + 1], bz = SP[c * 3 + 2] - SP[a * 3 + 2];
  if ((ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz >= 0) tri(a, b, c); else tri(a, c, b);
}
/** Copy the scratch out into a MeshData (null when empty). */
function takeMesh() {
  if (!ni) return null;
  return { pos: SP.slice(0, nv * 3), nrm: SN.slice(0, nv * 3), col: SC.slice(0, nv * 4), uv: SU.slice(0, nv * 2),
    idx: nv < 65536 ? Uint16Array.from(SI.subarray(0, ni)) : SI.slice(0, ni), bounds: { min: bmin.slice(), max: bmax.slice() } };
}
const packY = (id, ao, wet) => id * 256 + Math.round(MA.clamp(ao, 0, 1) * 255) + 0.999 * MA.clamp(wet, 0, 1);
const smooth = (a, b, x) => { const t = MA.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ stacked card
const FO = WB.fold;
/** A wall: the segment a → b of a board's outline from y0 to y1, facing (nx, nz). o0 / o1: shade of the board above at a / b, low: its lower edge is open. */
function wall(ax, az, bx, bz, y0, y1, nx, nz, T, id, o0, o1, low, u0, uy) {
  const a = vtx(ax, y0, az, nx, 0, nz, T, id + 0.002, o0, low, u0, uy), b = vtx(bx, y0, bz, nx, 0, nz, T, id + 0.002, o1, low, u0, uy);
  const c = vtx(bx, y1, bz, nx, 0, nz, T, id + 0.998, o1, low, u0, uy), d = vtx(ax, y1, az, nx, 0, nz, T, id + 0.998, o0, low, u0, uy);
  triTo(a, b, c, nx, 0, nz); triTo(a, c, d, nx, 0, nz);
}
const LP = new Float64Array(24);
/** A ledge: the convex polygon LP (n points x, z) at height y, facing up (sg 1) or down (−1). */
function ledge(n, y, sg, T, id, over, mat, u0, uy) {
  const f = nv; for (let i = 0; i < n; i++) vtx(LP[i * 2], y, LP[i * 2 + 1], 0, sg, 0, T, id + (sg > 0 ? 0.998 : 0.002), over, mat, u0, uy);
  for (let i = 1; i < n - 1; i++) triTo(f, f + i, f + i + 1, 0, sg, 0);
}
// one triangle of a field v(x, z): corners + values
const TX = new Float64Array(3), TZ = new Float64Array(3), TV = new Float64Array(3), Q = new Float64Array(24);
/** The part of the triangle with a < v ≤ b → LP, returns its corner count. */
function clip(a, b) {
  let n = 0;
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, p = TV[i], q = TV[j];
    if (p > a) { Q[n * 3] = TX[i]; Q[n * 3 + 1] = TZ[i]; Q[n++ * 3 + 2] = p; }
    if ((p > a) !== (q > a)) { const t = (a - p) / (q - p); Q[n * 3] = TX[i] + (TX[j] - TX[i]) * t; Q[n * 3 + 1] = TZ[i] + (TZ[j] - TZ[i]) * t; Q[n++ * 3 + 2] = a; } }
  let m = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = Q[i * 3 + 2], q = Q[j * 3 + 2];
    if (p <= b) { LP[m * 2] = Q[i * 3]; LP[m++ * 2 + 1] = Q[i * 3 + 1]; }
    if ((p <= b) !== (q <= b)) { const t = (b - p) / (q - p); LP[m * 2] = Q[i * 3] + (Q[j * 3] - Q[i * 3]) * t; LP[m++ * 2 + 1] = Q[i * 3 + 1] + (Q[j * 3 + 1] - Q[i * 3 + 1]) * t; } }
  return m;
}
const bandOf = (cut, v) => { let a = -1, b = cut.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (cut[m] < v) a = m; else b = m - 1; } return a; };
/**
 * Boards from the triangle TX, TZ, TV. St = {lev, cut, id}: board k fills lev[k] … lev[k + 1] where v > cut[k]. sg 1: v is a height
 * (ground, boards step up), −1: v = −height (undersides, boards step down). ao(v) → occlusion, mat(k) → ledge material.
 */
function stackTri(St, sg, u0, id, ao, mat) {
  const { lev, cut } = St, k0 = bandOf(cut, Math.min(TV[0], TV[1], TV[2])), k1 = bandOf(cut, Math.max(TV[0], TV[1], TV[2]));
  if (k1 < 0) return;
  const dx1 = TX[1] - TX[0], dz1 = TZ[1] - TZ[0], dx2 = TX[2] - TX[0], dz2 = TZ[2] - TZ[0], dv1 = TV[1] - TV[0], dv2 = TV[2] - TV[0], det = dx1 * dz2 - dz1 * dx2;
  if (Math.abs(det) < 1e-6) return;
  let gx = -(dv1 * dz2 - dz1 * dv2) / det, gz = -(dx1 * dv2 - dv1 * dx2) / det; const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;   // toward lower v: outward
  for (let k = k0; k <= k1; k++) {
    if (k >= 0) { const m = clip(cut[k], k + 1 < cut.length ? cut[k + 1] : 1e9), T = Math.abs(lev[k + 1] - lev[k]);
      if (m > 2) ledge(m, sg * lev[k + 1], sg, T, St.id[k], 0, mat ? mat(k) : 0, u0, packY(id, ao(lev[k + 1]) * (sg > 0 ? 1 : 0.86), 0)); }
    if (k > k0) {
      const t = cut[k]; let n = 0;
      for (let i = 0; i < 3 && n < 2; i++) { const j = (i + 1) % 3, p = TV[i], q = TV[j]; if ((p > t) !== (q > t)) { const s = (t - p) / (q - p); LP[n * 2] = TX[i] + (TX[j] - TX[i]) * s; LP[n++ * 2 + 1] = TZ[i] + (TZ[j] - TZ[i]) * s; } }
      if (n === 2) { const y0 = sg > 0 ? lev[k] : -lev[k + 1], y1 = sg > 0 ? lev[k + 1] : -lev[k], sh = sg < 0 && k > 0 ? 1 : 0;
        const uy = packY(id, ao((lev[k] + lev[k + 1]) * 0.5), 0), T = y1 - y0; wall(LP[0], LP[1], LP[2], LP[3], y0, y1, gx, gz, T, St.id[k], sh, sh, sg < 0 ? 1 : 0, u0, uy);
        if (sg < 0 && FO.hash(St.id[k], 8, id) < 0.6) {                 // under an island the lower edge hangs down in folded points
          const l = Math.hypot(LP[2] - LP[0], LP[3] - LP[1]), h = Math.min(0.5 * T, 0.8 * l); if (h > 0.4) {
            const c = St.id[k] + 0.002, mx = (LP[0] + LP[2]) / 2 + gx * h * 0.12, mz = (LP[1] + LP[3]) / 2 + gz * h * 0.12;
            const a = vtx(LP[0], y0, LP[1], gx, 0, gz, T, c, 0, 1, u0, uy), b = vtx(LP[2], y0, LP[3], gx, 0, gz, T, c, 0, 1, u0, uy), d = vtx(mx, y0 - h, mz, gx, 0, gz, T, c, 0, 1, u0, uy); triTo(a, b, d, gx, 0, gz);
          }
        } }
    }
  }
}
/** The side of a stack where it meets a plain slope: walls between the steps and the straight edge a → b (v linear), (ox, oz) = away from the stack. */
function closeEdge(St, ax, az, va, bx, bz, vb, ox, oz, u0, uy) {
  if (va > vb) { let t = ax; ax = bx; bx = t; t = az; az = bz; bz = t; t = va; va = vb; vb = t; }
  if (vb - va < 0.05) return;
  const { lev, cut } = St, k0 = bandOf(cut, va), k1 = bandOf(cut, vb);
  for (let k = Math.max(0, k0); k <= k1; k++) {
    const Y = lev[k + 1], s0 = Math.max(0, (cut[k] - va) / (vb - va)), s1 = k + 1 < cut.length ? Math.min(1, (cut[k + 1] - va) / (vb - va)) : 1, sx = MA.clamp((Y - va) / (vb - va), s0, s1);
    for (let h = 0; h < 2; h++) {                                   // below the crossing the step stands over the slope, above it lies under it
      const p = h ? sx : s0, q = h ? s1 : sx; if (q - p < 1e-3) continue;
      const lp = va + (vb - va) * p + (h ? 0.12 : -0.4), lq = va + (vb - va) * q + (h ? 0.12 : -0.4), g = h ? -1 : 1;
      const x0 = ax + (bx - ax) * p, z0 = az + (bz - az) * p, x1 = ax + (bx - ax) * q, z1 = az + (bz - az) * q, T = lev[k + 1] - lev[k], c = St.id[k] + 0.5;
      const a = vtx(x0, Y, z0, ox * g, 0, oz * g, T, c, 0, 0, u0, uy), b = vtx(x1, Y, z1, ox * g, 0, oz * g, T, c, 0, 0, u0, uy), d = vtx(x1, lq, z1, ox * g, 0, oz * g, T, c, 0, 0, u0, uy), e = vtx(x0, lp, z0, ox * g, 0, oz * g, T, c, 0, 0, u0, uy);
      triTo(a, b, d, ox * g, 0, oz * g); triTo(a, d, e, ox * g, 0, oz * g);
    }
  }
}
/** The strata of the ground of an island as levels and cuts (ascending heights). */
function groundStack(isl) {
  if (isl._stackT) return isl._stackT;
  const P = FO.topPile(isl), lev = P.z, n = lev.length - 1, cut = new Float64Array(n), id = new Float64Array(n);
  for (let k = 0; k < n; k++) { cut[k] = lev[k] + FO.ALPHA * (lev[k + 1] - lev[k]); id[k] = k; }
  Object.defineProperty(isl, '_stackT', { value: { lev, cut, id }, configurable: true }); return isl._stackT;
}
/** The boards under an island, from its rim down (v = −height): the first stands out half a metre beyond the grass sheet. */
function underStack(isl) {
  if (isl._stackU) return isl._stackU;
  const P = FO.pile(isl.region, MA.clamp((isl.depth || 20) / 7, 1.5, 5)), y0 = isl.y - RIM, lev = [-y0], id = [], cut = [-isl.y - MA.clamp(isl.rmean * 0.012, 0.25, 0.7)], bot = isl.bounds.minY - 2;
  let k = FO.boardAt(P, y0); if (y0 - P.z[k] < P.base * 0.5) k--;
  for (; k > 0; k--) { lev.push(-P.z[k]); id.push(k); const j = lev.length - 1; if (P.z[k] < bot) break; cut.push(lev[j] + (P.z[k] - P.z[k - 1]) * (0.3 + 0.35 * FO.hash(k, 5, (isl.seed | 0) + 3))); }
  Object.defineProperty(isl, '_stackU', { value: { lev: Float64Array.from(lev), cut: Float64Array.from(cut.slice(0, id.length)), id: Float64Array.from(id) }, configurable: true }); return isl._stackU;
}

// ------------------------------------------------------------------ trees → litter, canopy occlusion
const TREE_R = { sakura: 3.4, pine: 3.0, cedar: 2.8, maple: 3.2, willow: 3.6, birch: 2.4, wisteria: 3.6, bamboo: 2.6, ginkgo: 3.4, azalea: 1.2, bush: 1.0, rock: 0.9, stump: 0.9 };
/** Litter colour index per tree kind (read by the terrain shader): 0 the place's dark sheet · 1 maple · 2 ginkgo · 3 sakura petals · 4 conifer needles · 5 bamboo · 6 birch, willow · 7 wisteria. */
const LITTER = { maple: 1, ginkgo: 2, sakura: 3, pine: 4, cedar: 4, bamboo: 5, birch: 6, willow: 0, wisteria: 7, azalea: 3, bush: 0, rock: 0, stump: 0 };
/** Flat list x,z,r,litter of canopy discs anchored in a rect (half-open, so rects can partition an area). */
function treesIn(isl, x0, z0, x1, z1) {
  const W = WB.world, out = [];
  if (!W.flora) return out;
  const list = W.flora(isl, x0, z0, x1, z1);
  for (const e of list) { const r = TREE_R[e.kind]; if (r) out.push(e.x, e.z, r * (e.s || 1), LITTER[e.kind] || 0); }
  return out;
}
const TS = 4;   // stride of a tree entry

const q15 = (v) => Math.round(MA.clamp(v, 0, 1) * 15);
const packTop = (sand, trod, litter, hue, pad) => q15(sand) + 16 * (q15(trod) + 16 * (q15(litter) + 16 * (hue + 8 * (pad ? 1 : 0))));


// ------------------------------------------------------------------ island piece
const S = { m: 0, top: 0, bot: 0, h: 0, d: 0 }, C = {}, PQ = { q: 0, w: 0, f: null };
const SQ = new Float32Array(VMAX), SW = new Float32Array(VMAX);          // paddy band coordinate + weight per vertex
const NA = new Float32Array(VMAX * 3);                                    // face-normal accumulators (sliced paddies)
/**
 * Island piece job. isl, rect origin x0,z0, n cells of size c per side, id (far batch index),
 * opts {skirts:bool, trees:Float32Array|null, treeSrc?, slice?:bool (cut paddies along their contours), far?:bool
 * (paddies flattened to the slope they were cut into), under?: cell size of the underside (m; 0 / absent = top only), lip?: its first board follows the rim closely}.
 */
function tileJob(isl, x0, z0, n, c, id, opts) {
  const W = WB.world, N = n + 1, NN = N * N;
  const gm = new Float32Array(NN), vt = new Int32Array(NN).fill(-1);
  // [paper] every grid vertex sits on the folded sheet: gpx, gpz its place, gh the height of its facet's plane, gd the quad's diagonal
  const gpx = new Float32Array(NN), gpz = new Float32Array(NN), gh = new Float32Array(NN), gd = new Uint8Array(NN), FW = {};
  const eH = new Int32Array(N * n).fill(-1), eV = new Int32Array(N * n).fill(-1); // rim crossings: H(i,j) = j*n+i, V(i,j) = i*n+j
  let trees = opts.trees ? Float32Array.from(opts.trees) : null;
  const treeSrc = opts.treeSrc || null, skirt = opts.skirts ? c * 1.1 + 0.6 : 0;
  const treeAcc = treeSrc ? [] : null;
  let tq = 0;
  const depth = Math.max(4, isl.depth || 20), snowY = isl.snowY !== undefined ? isl.snowY : 430;
  const hasPad = isl.features.some((f) => f.type === 'paddies');
  const slice = hasPad && !!opts.slice, flatPad = hasPad && !!opts.far;
  let pf = null;
  if (hasPad) { W.paddyQ(isl, isl.x, isl.z, PQ); pf = PQ.f; }
  const pLip = pf ? pf.lip || 0.12 : 0, pWall = pf ? pf.wall || 0.2 : 0;
  // cuts per band: riser top / bund start, bund crest, bund foot, riser foot (coarse pieces: riser only)
  const ISO = !pf ? [] : c <= 1.6 ? [0, pLip * 0.5, pLip, 1 - pWall] : [0, 1 - pWall];
  const xing = slice ? new Map() : null;
  // ---- stacked card: the steep quads of the lattice (6 m; far pieces: their own cells of 12 m)
  const F = FO.sheet(isl), cT = Math.max(FO.SIZE, c), r6 = Math.round(cT / FO.SIZE), nT = Math.round(n * c / cT), i0 = Math.round((x0 - F.x0) / FO.SIZE), j0 = Math.round((z0 - F.z0) / FO.SIZE);
  const lattice = Math.abs(cT / c - Math.round(cT / c)) < 1e-6 && Math.abs(i0 * FO.SIZE + F.x0 - x0) < 1e-3 && !F.off;
  const card = lattice ? new Uint8Array((nT + 1) * (nT + 1)) : null, nq = Math.round(cT / c);
  const isCard = (I, J) => { let k = 0; for (let b = 0; b < r6; b++) for (let a = 0; a < r6; a++) if (FO.steep(isl, F, i0 + I * r6 + a, j0 + J * r6 + b)) k++; if (k * 2 <= r6 * r6) return false;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) if (FO.nodeH(isl, F, i0 + (I + a) * r6, j0 + (J + b) * r6) <= FO.OUT) return false; return true; };
  const cardOf = (i, j) => card !== null && card[Math.floor(j / nq) * (nT + 1) + Math.floor(i / nq)] === 1;
  const UB = packY(id, 0.95, 0), aoTop = () => 0.95, matTop = (k) => (F.z0 !== undefined && k >= 0 && groundStack(isl).lev[k + 1] > snowY ? 2 : FO.hash(k, 9, (isl.seed | 0) + 5) < 0.72 ? 1 : 0);
  // canopy discs binned on a 6 m grid over the padded rect (radius ≤ ~6 m → 3×3 cells per lookup)
  const BC = 6, bx0 = x0 - 8, bz0 = z0 - 8, BN = Math.ceil((n * c + 16) / BC);
  let binStart = null, binItem = null;
  function binTrees() {
    if (!trees || !trees.length) return;
    const cnt = new Int32Array(BN * BN + 1), m = trees.length / TS, cellOf = new Int32Array(m);
    for (let t = 0; t < m; t++) {
      const ci = Math.min(BN - 1, Math.max(0, Math.floor((trees[t * TS] - bx0) / BC))), cj = Math.min(BN - 1, Math.max(0, Math.floor((trees[t * TS + 1] - bz0) / BC)));
      cellOf[t] = cj * BN + ci; cnt[cellOf[t] + 1]++;
    }
    for (let k = 0; k < BN * BN; k++) cnt[k + 1] += cnt[k];
    binStart = cnt; binItem = new Int32Array(m);
    const fill = cnt.slice(0, BN * BN);
    for (let t = 0; t < m; t++) binItem[fill[cellOf[t]]++] = t;
  }
  if (trees) binTrees();
  let stage = treeSrc && !trees ? -1 : 0, row = 0, col = 0;
  const job = { done: false, mesh: null, cost: 0 };
  resetOut();
  let any = false;
  const hueW = new Float32Array(8);

  /** Top height used for this mesh: exact, or (far meshes) the slope the paddies were cut into. */
  function topAt(x, z) {
    W.sample(isl, x, z, S);
    if (!flatPad || S.m <= 0) return S.top;
    W.paddyQ(isl, x, z, PQ);
    if (PQ.w <= 0) return S.top;
    const raw = (pf.y0 || 0) + PQ.q * (pf.step || 3);
    return S.top + (raw - S.top) * PQ.w;
  }
  /** [near] Detail pieces: metres above the pool beside it, −1..1 → 0..1 (1: no pool near). */
  const shores = opts.far ? [] : isl.features.filter((f) => f.type === 'pool' && f.level !== undefined).map((f) => ({ x: f.x, z: f.z, level: f.level, R: f.r * 1.25 + 9 }))
    .filter((f) => f.x + f.R > x0 - 4 && f.x - f.R < x0 + n * c + 4 && f.z + f.R > z0 - 4 && f.z - f.R < z0 + n * c + 4);   // the few this tile can touch
  function shoreOf(x, z, y) {
    let v = 1; for (let i = 0; i < shores.length; i++) { const f = shores[i], R = f.R, dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2), h = MA.clamp(0.5 + (y - f.level) * 0.5, 0, 1); v = Math.min(v, h + (1 - h) * smooth(R - 6, R, d)); } }
    return v;
  }
  /** Emit the top vertex at (x,z) (inside, or on the rim when rim = true). */
  function vattr(x, z, rim, fh) {
    const exact = rim ? isl.y : topAt(x, z);                    // the concavity below is read from the exact ground
    let top = exact;
    const tx1 = topAt(x + E, z), tx0 = topAt(x - E, z), tz1 = topAt(x, z + E), tz0 = topAt(x, z - E);
    let nx = -(tx1 - tx0) / (2 * E), ny = 1, nz = -(tz1 - tz0) / (2 * E), l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const R = 3; let st = 0;                                      // concavity at 3 m: valleys, terrace feet, crevices
    W.sample(isl, x + R, z, S); st += S.m > 0 ? S.top : top;
    W.sample(isl, x - R, z, S); st += S.m > 0 ? S.top : top;
    W.sample(isl, x, z + R, S); st += S.m > 0 ? S.top : top;
    W.sample(isl, x, z - R, S); st += S.m > 0 ? S.top : top;
    const lapT = st * 0.25 - top;
    W.cover(isl, x, z, C);
    const m = rim ? 0 : C.m;
    if (!rim && fh !== undefined && fh > FO.OUT) {              // [paper] onto the facet's plane (paddies keep their exact treads)
      let kf = 1; if (hasPad) { W.paddyQ(isl, x, z, PQ); kf = 1 - Math.min(1, PQ.w * 4); }
      top = FO.settle(fh, exact, kf);
    }
    // canopy discs: a sheet of fallen leaves in the colour of the tree above, a little shade
    let under = 0, litter = 0;
    if (binStart) {
      hueW.fill(0);
      const ci = Math.floor((x - bx0) / BC), cj = Math.floor((z - bz0) / BC);
      for (let jj = Math.max(0, cj - 1); jj <= Math.min(BN - 1, cj + 1); jj++) for (let ii = Math.max(0, ci - 1); ii <= Math.min(BN - 1, ci + 1); ii++) {
        const cb = jj * BN + ii;
        for (let e = binStart[cb]; e < binStart[cb + 1]; e++) {
          const k = binItem[e] * TS, dx = x - trees[k], dz = z - trees[k + 1], r = trees[k + 2], d2 = dx * dx + dz * dz;
          if (d2 < r * r) { const q = 1 - d2 / (r * r); under += q * q; }
          const rl = r * 1.5;                                   // leaves fall wider than the crown
          if (d2 < rl * rl) { const q = 1 - d2 / (rl * rl); litter += q; hueW[trees[k + 3]] += q; }
        }
      }
    }
    under = Math.min(1, under);
    let hue = 0; for (let k = 1; k < 8; k++) if (hueW[k] > hueW[hue]) hue = k;
    litter = Math.min(1, smooth(0.05, 0.9, litter)) * (C.grass + C.moss);
    let aoT = 1 - MA.clamp(lapT * 0.2, 0, 0.36);
    aoT *= 1 - 0.14 * smooth(0.1, 0.9, under);
    let padW = 0;
    if (hasPad) { W.paddyQ(isl, x, z, PQ); padW = rim ? 0 : PQ.w; }
    // rock lying open on gentle ground: the cover's rock without what slope and rim already say (both are cut by the shader)
    const outc = Math.max(0, C.rock - smooth(0.12, 0.3, C.slope) - (1 - smooth(0.4, 3.4, m)));
    const trod = Math.min(1, Math.max(C.path - C.pave, C.path * (1 - C.path) * 3.4));   // an unpaved corridor, the shoulders of a laid path
    const ti = vtx(x, top, z, nx, ny, nz, outc, C.pave, Math.min(60, m), hasPad ? -1000 - PQ.q : C.snow,   // [land] 5b: paddy band coordinate
      packTop(C.sand + C.water * (1 - padW), trod, litter, hue, padW > 0.5), packY(id, aoT, opts.far ? padW : shoreOf(x, z, top)));
    if (hasPad) { SQ[ti] = rim ? NaN : PQ.q; SW[ti] = padW; }
    any = true;
    return ti;
  }
  /** Rim crossing on the grid edge from inside point (ax,az) to outside point (bx,bz): bisection on exact m. */
  function crossing(ax, az, bx, bz) {
    let lo = 0, hi = 1;
    for (let k = 0; k < 12; k++) { const t = (lo + hi) * 0.5; W.sample(isl, ax + (bx - ax) * t, az + (bz - az) * t, S); if (S.m > 0) lo = t; else hi = t; }
    const t = (lo + hi) * 0.5;
    return vattr(ax + (bx - ax) * t, az + (bz - az) * t, true);
  }
  // polygon scratch for one cell (≤ 8 entries)
  const poly = new Int32Array(8), pmask = new Int32Array(8);
  function edgeVertex(k, i, j) {
    // edge k of cell (i,j): 0 bottom (i,j)-(i+1,j) · 1 right (i+1,j)-(i+1,j+1) · 2 top (i+1,j+1)-(i,j+1) · 3 left (i,j+1)-(i,j)
    let ai, aj, bi, bj, arr, ix;
    if (k === 0) { ai = i; aj = j; bi = i + 1; bj = j; arr = eH; ix = j * n + i; }
    else if (k === 1) { ai = i + 1; aj = j; bi = i + 1; bj = j + 1; arr = eV; ix = (i + 1) * n + j; }
    else if (k === 2) { ai = i + 1; aj = j + 1; bi = i; bj = j + 1; arr = eH; ix = (j + 1) * n + i; }
    else { ai = i; aj = j + 1; bi = i; bj = j; arr = eV; ix = i * n + j; }
    if (arr[ix] >= 0) return arr[ix];
    const ain = gm[aj * N + ai] > 0;
    const kA = ain ? aj * N + ai : bj * N + bi, kB = ain ? bj * N + bi : aj * N + ai;
    return (arr[ix] = crossing(gpx[kA], gpz[kA], gpx[kB], gpz[kB]));   // [paper] between the sheet's vertices
  }
  // ---- paddies: polygons cut along the contour iso-lines of the band coordinate q (bund crest, bund foot, riser
  // foot, riser top), so every tread is a flat polygon bounded by its own contour at any cell size. Vertices on a
  // cut are doubled (one per side) and take face normals: treads stay level, walls stay crisp.
  const CP = [], CM = [], BP = [], BM = [];        // current / below polygons: vertex index + side mask
  function addNormal(a, b, cc) {
    const ax = SP[b * 3] - SP[a * 3], ay = SP[b * 3 + 1] - SP[a * 3 + 1], az = SP[b * 3 + 2] - SP[a * 3 + 2];
    const bx = SP[cc * 3] - SP[a * 3], by = SP[cc * 3 + 1] - SP[a * 3 + 1], bz = SP[cc * 3 + 2] - SP[a * 3 + 2];
    let fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
    if (fy < 0) { fx = -fx; fy = -fy; fz = -fz; }
    if (SW[a] > 0) { NA[a * 3] += fx; NA[a * 3 + 1] += fy; NA[a * 3 + 2] += fz; }
    if (SW[b] > 0) { NA[b * 3] += fx; NA[b * 3 + 1] += fy; NA[b * 3 + 2] += fz; }
    if (SW[cc] > 0) { NA[cc * 3] += fx; NA[cc * 3 + 1] += fy; NA[cc * 3 + 2] += fz; }
  }
  function fanTop(P, len) {
    for (let k = 1; k < len - 1; k++) { tri(P[0], P[k + 1], P[k]); if (slice) addNormal(P[0], P[k + 1], P[k]); }
  }
  /** Crossing of iso value t on the edge a→b (q(a) < t ≤ q(b) or reverse): two vertices (below side, above side). */
  const xr = [0, 0];
  function isoCross(a, b, t, key) {
    if (key >= 0) { const hit = xing.get(key); if (hit !== undefined) { xr[0] = hit; xr[1] = hit + 1; return xr; } }
    const ax = SP[a * 3], az = SP[a * 3 + 2], bx = SP[b * 3], bz = SP[b * 3 + 2];
    let qa = SQ[a] - t, qb = SQ[b] - t, ta = 0, tb = 1, side = 0;
    // Illinois regula falsi on the exact band coordinate
    let u = qa / (qa - qb);
    for (let it = 0; it < 5; it++) {
      u = ta - qa * (tb - ta) / (qb - qa);
      W.paddyQ(isl, ax + (bx - ax) * u, az + (bz - az) * u, PQ);
      const qu = PQ.q - t;
      if (Math.abs(qu) < 2e-4) break;
      if ((qu < 0) === (qa < 0)) { ta = u; qa = qu; if (side === -1) qb *= 0.5; side = -1; } else { tb = u; qb = qu; if (side === 1) qa *= 0.5; side = 1; }
    }
    const x = ax + (bx - ax) * u, z = az + (bz - az) * u;
    const v0 = cutVertex(x, z, a, b, u, t), v1 = cutVertex(x, z, a, b, u, t);
    if (key >= 0) xing.set(key, v0);
    xr[0] = v0; xr[1] = v1; return xr;
  }
  /** A vertex on a contour cut: exact height, attributes interpolated along the edge (cheap: no stencils). */
  function cutVertex(x, z, a, b, u, t) {
    W.sample(isl, x, z, S);
    const ia = a * 4, ib = b * 4, ua = a * 2, ub = b * 2;
    const L = (A, B) => A + (B - A) * u;
    const ya = SU[ua + 1] % 256, yb = SU[ub + 1] % 256;
    const ti = vtx(x, S.top, z, 0, 1, 0, L(SC[ia], SC[ib]), L(SC[ia + 1], SC[ib + 1]), L(SC[ia + 2], SC[ib + 2]), -1000 - t,   // exact band coordinate on the cut
      u < 0.5 ? SU[ua] : SU[ub], packY(id, Math.min(Math.floor(ya), Math.floor(yb)) / 255, MA.clamp(L(ya % 1, yb % 1) / 0.999, 0, 1)));
    SQ[ti] = t; SW[ti] = Math.max(SW[a], SW[b], 1e-3);
    NA[ti * 3] = NA[ti * 3 + 1] = NA[ti * 3 + 2] = 0;
    any = true;
    return ti;
  }
  const SIDE_KEY = (i, j, s) => s === 0 ? (j * n + i) * 2 : s === 1 ? ((i + 1) * n + j) * 2 + 1 : s === 2 ? ((j + 1) * n + i) * 2 : (i * n + j) * 2 + 1;
  function slicePoly(np, i, j) {
    let qmin = Infinity, qmax = -Infinity, wsum = 0;
    let rimV = false;
    for (let k = 0; k < np; k++) { const q = SQ[poly[k]]; if (q === q) { qmin = Math.min(qmin, q); qmax = Math.max(qmax, q); } else rimV = true; wsum += SW[poly[k]]; }
    CP.length = 0; CM.length = 0;
    for (let k = 0; k < np; k++) { CP.push(poly[k]); CM.push(pmask[k]); }
    if (rimV || !(wsum > 0) || !(qmax > qmin)) { fanTop(CP, CP.length); return; }
    for (let K = Math.floor(qmin); K <= qmax; K++) for (let f = 0; f < ISO.length; f++) {
      const t = K + ISO[f];
      if (t <= qmin || t >= qmax) continue;
      // split CP at t: BP = part with q < t (final), CP = part with q ≥ t
      BP.length = 0; BM.length = 0;
      const AP = [], AM = [];
      const len = CP.length;
      for (let e = 0; e < len; e++) {
        const a = CP[e], b = CP[(e + 1) % len], ma = CM[e], mb = CM[(e + 1) % len];
        const qa = SQ[a], qb = SQ[b];
        if (qa < t) { BP.push(a); BM.push(ma); } else { AP.push(a); AM.push(ma); }
        if ((qa < t) !== (qb < t)) {
          const common = ma & mb;
          let side = -1; for (let s = 0; s < 4; s++) if (common & (1 << s)) { side = s; break; }
          const key = side >= 0 ? (SIDE_KEY(i, j, side) * 4096 + (K + 1024)) * 4 + f : -1;
          const r = qa < qb ? isoCross(a, b, t, key) : isoCross(b, a, t, key);
          const vb = r[0], va = r[1];                      // below copy, above copy
          const msk = side >= 0 ? 1 << side : 0;
          BP.push(vb); BM.push(msk); AP.push(va); AM.push(msk);
        }
      }
      if (BP.length >= 3) fanTop(BP, BP.length);
      CP.length = 0; CM.length = 0;
      for (let k = 0; k < AP.length; k++) { CP.push(AP[k]); CM.push(AM[k]); }
      if (CP.length < 3) return;
    }
    if (CP.length >= 3) fanTop(CP, CP.length);
  }
  const CORNER_MASK = [1 | 8, 1 | 2, 2 | 4, 4 | 8];
  /** The cut rim of the top sheet between two rim vertices (a → b, the island on the side of (cx, cz)). */
  function rimBand(a, b, cx, cz) {
    const ax = SP[a * 3], az = SP[a * 3 + 2], bx = SP[b * 3], bz = SP[b * 3 + 2]; let nx = bz - az, nz = ax - bx; const l = Math.hypot(nx, nz); if (l < 1e-4) return; nx /= l; nz /= l;
    if ((ax - cx) * nx + (az - cz) * nz < 0) { nx = -nx; nz = -nz; }
    wall(ax, az, bx, bz, isl.y - RIM, isl.y, nx, nz, RIM, 0, 0, 0, 3, -1, UB);
  }
  function cell(i, j) {
    const k0 = j * N + i, k1 = k0 + 1, k2 = k0 + N + 1, k3 = k0 + N;
    const m0 = gm[k0] > 0, m1 = gm[k1] > 0, m2 = gm[k2] > 0, m3 = gm[k3] > 0;
    if (!m0 && !m1 && !m2 && !m3) return;
    if (cardOf(i, j)) return;                                    // steep: stacked card (stage 4)
    let np = 0, leave = -1, enter = -1, leave2 = -1, enter2 = -1;
    const ins = [m0, m1, m2, m3], ks = [k0, k1, k2, k3];
    for (let k = 0; k < 4; k++) {
      if (ins[k]) { pmask[np] = CORNER_MASK[k]; poly[np++] = vt[ks[k]]; }
      if (ins[k] !== ins[(k + 1) & 3]) { const e = edgeVertex(k, i, j); pmask[np] = 1 << k; poly[np++] = e;
        if (ins[k]) { if (leave < 0) leave = e; else leave2 = e; } else if (leave < 0) enter2 = e; else if (enter < 0) enter = e; else enter2 = e; }
    }
    if (leave >= 0) { const cx = (gpx[k0] * m0 + gpx[k1] * m1 + gpx[k2] * m2 + gpx[k3] * m3) / (m0 + m1 + m2 + m3), cz = (gpz[k0] * m0 + gpz[k1] * m1 + gpz[k2] * m2 + gpz[k3] * m3) / (m0 + m1 + m2 + m3);
      if (enter < 0) enter = enter2; rimBand(leave, enter, cx, cz); if (leave2 >= 0 && enter2 >= 0 && enter2 !== enter) rimBand(leave2, enter2, cx, cz); }
    if (np === 4 && gd[k0]) {                                    // [paper] this quad folds along its other diagonal
      const p0 = poly[0], q0 = pmask[0]; for (let k = 0; k < 3; k++) { poly[k] = poly[k + 1]; pmask[k] = pmask[k + 1]; } poly[3] = p0; pmask[3] = q0;
    }
    // corners in order are clockwise seen from +Y → reverse fan for the top
    if (slice) slicePoly(np, i, j);
    else for (let k = 1; k < np - 1; k++) tri(poly[0], poly[k + 1], poly[k]);
  }
  // ---- one steep quad of the lattice as boards; open sides toward plain ground are closed
  const QX = new Float64Array(4), QZ = new Float64Array(4), QH = new Float64Array(4);
  function cardQuad(I, J) {
    const St = groundStack(isl), a = i0 + I * r6, b = j0 + J * r6, dg = r6 === 1 ? FO.diag(F, a, b) : (I + J) & 1;
    for (let q = 0; q < 4; q++) { const ni = a + (q & 1) * r6, nj = b + (q >> 1) * r6; QX[q] = FO.nodeX(F, ni, nj); QZ[q] = FO.nodeZ(F, ni, nj); QH[q] = FO.nodeH(isl, F, ni, nj); }
    const T = dg ? [[0, 1, 2], [3, 1, 2]] : [[0, 1, 3], [0, 2, 3]];
    for (const t of T) { for (let q = 0; q < 3; q++) { TX[q] = QX[t[q]]; TZ[q] = QZ[t[q]]; TV[q] = QH[t[q]]; } stackTri(St, 1, -2, id, aoTop, matTop); }
    const side = (p, q, I2, J2) => { if (I2 >= 0 && J2 >= 0 && I2 < nT && J2 < nT ? card[J2 * (nT + 1) + I2] : isCard(I2, J2)) return;
      let ox = QZ[q] - QZ[p], oz = QX[p] - QX[q]; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l; const mx = (QX[0] + QX[1] + QX[2] + QX[3]) / 4, mz = (QZ[0] + QZ[1] + QZ[2] + QZ[3]) / 4;
      if ((QX[p] - mx) * ox + (QZ[p] - mz) * oz < 0) { ox = -ox; oz = -oz; }
      closeEdge(St, QX[p], QZ[p], QH[p], QX[q], QZ[q], QH[q], ox, oz, -2, UB); };
    side(0, 1, I, J - 1); side(1, 3, I + 1, J); side(2, 3, I, J + 1); side(0, 2, I - 1, J);
    any = true;
  }
  // ---- the underside: a height field on its own coarse lattice, cut into boards
  const cu = opts.under || 0, bd = isl.bounds, un = cu ? Math.ceil((bd.maxX - bd.minX) / cu) + 2 : 0, um = cu ? Math.ceil((bd.maxZ - bd.minZ) / cu) + 2 : 0;
  const ux = cu ? new Float64Array((un + 1) * (um + 1)) : null, uz = cu ? new Float64Array(ux.length) : null, uv = cu ? new Float64Array(ux.length) : null, ut = cu ? new Float64Array(ux.length) : null;
  // [ground] the outline of the first board, seen from close by (opts.lip): on a wide island the lattice is 19–25 m, its chords left a slit metres wide between
  // the ground sheet and the lip, with the sea of cloud in it. A triangle across the rim is cut into LN × LN on the exact underside; an edge that a neighbour
  // may hold straight stays straight (both ask only its two ends).
  const LN = opts.lip && cu > 8.5 ? Math.ceil(cu / 5) : 1, lv = new Float64Array((LN + 1) * (LN + 1)), lx = new Float64Array(lv.length), lz = new Float64Array(lv.length), lt = new Float64Array(lv.length), rimV = -isl.y + 0.2, topY = isl.y - RIM + 0.2;
  function underRow(j) {
    for (let i = 0; i <= un; i++) { const k = j * (un + 1) + i, x = bd.minX - cu + (i + (FO.hash(i, j, F.seed + 21) - 0.5) * 0.5) * cu, z = bd.minZ - cu + (j + (FO.hash(i, j, F.seed + 22) - 0.5) * 0.5) * cu;
      W.sample(isl, x, z, S); ux[k] = x; uz[k] = z; uv[k] = S.m > 0 ? -S.bot : -isl.y + S.m; ut[k] = S.m > 0 ? S.top : isl.y; }
  }
  const aoU = (v) => 1 - 0.42 * Math.pow(MA.clamp((v + isl.y) / depth, 0, 1), 0.7);
  /** The lip of the first board, seen from above: as far in under the ground sheet as that lies over it (top = its lowest point here). */
  function lip(St, out0, top) { const m = clip(out0, opts.lip && top > topY ? 1e9 : -isl.y + 0.6); if (m > 2) ledge(m, -St.lev[0], 1, 1, St.id[0], 0, 0, -11, UB); }
  function rimTri(St, A, B, C1, out0) {
    const e = (p, q) => Math.min(uv[p], uv[q]) < rimV && Math.max(uv[p], uv[q]) > out0, ab = e(A, B), bc = e(B, C1), ca = e(C1, A), n1 = LN + 1;
    for (let v = 0; v <= LN; v++) for (let u = 0; u + v <= LN; u++) {
      const w = LN - u - v, k = v * n1 + u, a = w / LN, b = u / LN, c = v / LN, x = ux[A] * a + ux[B] * b + ux[C1] * c, z = uz[A] * a + uz[B] * b + uz[C1] * c, on = (u === 0 ? 1 : 0) + (v === 0 ? 1 : 0) + (w === 0 ? 1 : 0);
      lx[k] = x; lz[k] = z;
      if (on === 0 || (on === 1 && (v === 0 ? ab : w === 0 ? bc : ca))) { W.sample(isl, x, z, S); lv[k] = S.m > 0 ? -S.bot : -isl.y + S.m; lt[k] = S.m > 0 ? S.top : isl.y; } else { lv[k] = uv[A] * a + uv[B] * b + uv[C1] * c; lt[k] = ut[A] * a + ut[B] * b + ut[C1] * c; }
    }
    for (let v = 0; v < LN; v++) for (let u = 0; u + v < LN; u++) for (let h = 0; h < (u + v < LN - 1 ? 2 : 1); h++) {
      const p = v * n1 + u, k0 = h ? p + 1 : p, k1 = h ? p + n1 + 1 : p + 1, k2 = p + n1; if (Math.max(lv[k0], lv[k1], lv[k2]) <= out0) continue;
      TX[0] = lx[k0]; TZ[0] = lz[k0]; TV[0] = lv[k0]; TX[1] = lx[k1]; TZ[1] = lz[k1]; TV[1] = lv[k1]; TX[2] = lx[k2]; TZ[2] = lz[k2]; TV[2] = lv[k2];
      stackTri(St, -1, -11, id, aoU, null); lip(St, out0, Math.min(lt[k0], lt[k1], lt[k2]));
    }
  }
  function underCells(j) {
    const St = underStack(isl), out0 = St.cut[0];
    for (let i = 0; i < un; i++) {
      const k = j * (un + 1) + i, K = [k, k + 1, k + un + 1, k + un + 2]; if (Math.max(uv[K[0]], uv[K[1]], uv[K[2]], uv[K[3]]) <= out0) continue;
      const T = (i + j) & 1 ? [[0, 1, 2], [3, 1, 2]] : [[0, 1, 3], [0, 2, 3]];
      for (const t of T) {
        const A = K[t[0]], B = K[t[1]], C1 = K[t[2]], lo = Math.min(uv[A], uv[B], uv[C1]);
        if (LN > 1 && lo < rimV && Math.max(uv[A], uv[B], uv[C1]) > out0) { rimTri(St, A, B, C1, out0); continue; }
        TX[0] = ux[A]; TZ[0] = uz[A]; TV[0] = uv[A]; TX[1] = ux[B]; TZ[1] = uz[B]; TV[1] = uv[B]; TX[2] = ux[C1]; TZ[2] = uz[C1]; TV[2] = uv[C1];
        stackTri(St, -1, -11, id, aoU, null);
        if (lo < rimV) lip(St, out0, Math.min(ut[A], ut[B], ut[C1]));
      }
    }
    any = true;
  }
  /** Skirt along one border segment between surface vertices a and b. */
  function skirtSeg(a, b) {
    const ta = copyVtx(a, SP[a * 3 + 1] - skirt), tb = copyVtx(b, SP[b * 3 + 1] - skirt);
    tri(a, b, tb); tri(a, tb, ta); tri(a, tb, b); tri(a, ta, tb);
  }
  /** Walk one border: points p(s) for s = 0..n (grid indices), emitting segments between surface vertices. */
  function border(side) {
    let prev = -1;
    for (let s = 0; s <= n; s++) {
      let i, j; if (side === 0) { i = s; j = 0; } else if (side === 1) { i = n; j = s; } else if (side === 2) { i = s; j = n; } else { i = 0; j = s; }
      const k = j * N + i, inside = gm[k] > 0;
      if (s > 0) {
        let pi, pj; if (side === 0) { pi = s - 1; pj = 0; } else if (side === 1) { pi = n; pj = s - 1; } else if (side === 2) { pi = s - 1; pj = n; } else { pi = 0; pj = s - 1; }
        if (cardOf(side === 1 ? n - 1 : pi, side === 2 ? n - 1 : pj)) { prev = inside ? vt[k] : -1; continue; }   // stacked card closes its own sides
        const pin = gm[pj * N + pi] > 0;
        if (pin !== inside) {
          const ix = side === 0 || side === 2 ? j * n + (s - 1) : i * n + (s - 1);
          const ev = side === 0 || side === 2 ? eH[ix] : eV[ix];
          if (ev >= 0) { if (prev >= 0) skirtSeg(prev, ev); prev = ev; }
          if (!inside) prev = -1;
        }
      }
      if (inside) { if (prev >= 0) skirtSeg(prev, vt[k]); prev = vt[k]; }
    }
  }
  job.step = (deadline) => {
    const now = () => performance.now();
    while (now() < deadline) {
      if (stage === -1) {                                          // canopy discs, one sixteenth of the padded rect per step
        const span = (n * c + 12) / 4, qx = x0 - 6 + (tq & 3) * span, qz = z0 - 6 + (tq >> 2) * span;   // 6 m pad, exact partition
        const l = treesIn(isl, qx, qz, qx + span, qz + span);
        for (let k = 0; k < l.length; k++) treeAcc.push(l[k]);
        if (++tq >= 16) { trees = new Float32Array(treeAcc); treeSrc.trees = trees; binTrees(); stage = 0; }
        continue;
      }
      if (stage === 0) {                                           // sample the grid, a row at a time
        for (let i = 0; i < N; i++) {
          const k = row * N + i;
          FO.warp(isl, x0 + i * c, z0 + row * c, FW); gpx[k] = FW.x; gpz[k] = FW.z; gh[k] = FW.h; gd[k] = FW.d;   // [paper]
          W.sample(isl, gpx[k], gpz[k], S);
          gm[k] = S.m;
        }
        if (++row >= N) { stage = card ? 0.5 : 1; row = 0; }
        continue;
      }
      if (stage === 0.5) { for (let I = 0; I < nT; I++) if (isCard(I, row)) card[row * (nT + 1) + I] = 1; if (++row >= nT) { stage = 1; row = 0; } continue; }   // which quads are too steep to be a sheet
      if (stage === 1) {                                           // inside vertices, ≤ 12 at a time (none in the middle of stacked card)
        const e = Math.min(N, col + 12);
        for (; col < e; col++) { const k = row * N + col; if (!(gm[k] > 0)) continue;
          if (card && col > 0 && row > 0 && col < n && row < n && cardOf(col - 1, row - 1) && cardOf(col, row - 1) && cardOf(col - 1, row) && cardOf(col, row)) continue;
          const v = vt[k] = vattr(gpx[k], gpz[k], false, gh[k]); if (slice) NA[v * 3] = NA[v * 3 + 1] = NA[v * 3 + 2] = 0; }
        if (col < N) continue;
        col = 0;
        if (++row >= N) { stage = 2; row = 0; }
        continue;
      }
      if (stage === 2) {                                           // cells (marching squares), a row (sliced: ≤ 24 cells) at a time
        const e = slice ? Math.min(n, col + 24) : n;
        for (; col < e; col++) cell(col, row);
        if (col < n) continue;
        col = 0;
        if (++row >= n) {
          stage = 3;
          if (slice) for (let v = 0; v < nv; v++) {                // paddy vertices: face normals (level treads, crisp walls)
            if (!(SW[v] > 0) || SU[v * 2] < 0) continue;
            const ax = NA[v * 3], ay = NA[v * 3 + 1], az = NA[v * 3 + 2], l = Math.hypot(ax, ay, az);
            if (l > 1e-9 && ay > 0) { SN[v * 3] = ax / l; SN[v * 3 + 1] = ay / l; SN[v * 3 + 2] = az / l; }
          }
        }
        continue;
      }
      if (stage === 3) { if (skirt > 0 && any) for (let s = 0; s < 4; s++) border(s); stage = 4; row = 0; continue; }
      if (stage === 4) {                                           // steep ground, a row of the lattice at a time
        if (card) for (let I = 0; I < nT; I++) if (card[row * (nT + 1) + I]) cardQuad(I, row);
        if (!card || ++row >= nT) { job.up = ni; stage = cu ? 5 : 7; row = 0; }
        continue;
      }
      if (stage === 5) { underRow(row); if (++row > um) { stage = 6; row = 0; } continue; }
      if (stage === 6) { underCells(row); if (++row >= um) stage = 7; continue; }
      job.mesh = takeMesh(); if (job.mesh) job.mesh.up = job.up; job.done = true; return true;   // up: indices before the underside's (all that casts a shadow)
    }
    return false;
  };
  return job;
}

// ------------------------------------------------------------------ formations: a pile of boards
/** Loft parameter t and axis of a formation at height y (its path climbs). */
function axisAt(L, y, o) {
  const P = L.path, n = P.length; let k = 0; while (k < n - 2 && P[k + 1].y < y) k++;
  const a = P[k], b = P[k + 1], u = MA.clamp((y - a.y) / ((b.y - a.y) || 1), 0, 1);
  o.x = a.x + (b.x - a.x) * u; o.z = a.z + (b.z - a.z) * u; o.t = L.ts[k] + (L.ts[k + 1] - L.ts[k]) * u; o.f = L.frames[k]; return o;
}
/** One polygon per board round the axis (pillars, spires, granite), each a little in or out of the exact wall. */
function ringStack(f, id) {
  const W = WB.world, L = W.loft(f), P = L.path, n = P.length, K = f._K || {}, sd = (f.seed | 0) + 11, rmax = Math.max(...L.r);
  const y0 = Math.max(P[0].y, W.CLOUD_Y - 50), y1 = P[n - 1].y, PL = FO.pile(f.region, MA.clamp(Math.max(rmax * 0.45, L.length / 36), 1.5, 7)), cutK = K.cut || null;
  const seg = K.poly ? K.poly * 2 : MA.clamp(Math.round(TAU * rmax / 9), 6, 11), amp = K.poly ? rmax * 0.05 : MA.clamp(rmax * 0.075, 0.12, 1.1);
  const lev = [y0], ids = []; let k = FO.boardAt(PL, y0);
  for (; ; k++) { const top = PL.z[k + 1]; ids.push(k); if (top >= y1 - PL.base * 0.35) { lev.push(y1); break; } lev.push(top); }
  const N = ids.length, X = new Float64Array(N * seg), Z = new Float64Array(N * seg), R = new Float64Array(N * seg), o = {}, capY = f.island ? y1 : 1e9;
  let row = 0, stage = 0; const job = { done: false, mesh: null };
  resetOut();
  const cy = (x, z, y) => (cutK ? Math.min(y, W.cutY(cutK, x, z)) : y);
  function ring(i) {
    const a0 = lev[i], T = lev[i + 1] - a0, off = (FO.hash(ids[i], 3, sd) - 0.62) * 2 * amp;
    for (let j = 0; j < seg; j++) {
      const a = K.poly ? K.polyA + (j + 0.5) / seg * TAU : (j + (FO.hash(j, 1, sd) - 0.5) * 0.55 + (FO.hash(ids[i], 7, sd) - 0.5) * 0.18) / seg * TAU, ca = Math.cos(a), sa = Math.sin(a); let r = 0;
      for (const q of [0.2, 0.8]) { axisAt(L, a0 + T * q, o); const F0 = o.f; r += 0.5 * L.radius(o.t, Math.atan2(ca * F0.bx + sa * F0.bz, ca * F0.nx + sa * F0.nz)); }
      r = Math.max(0.3, r + off + (FO.hash(ids[i], j + 20, sd) - 0.5) * amp * 0.9);
      axisAt(L, a0 + T * 0.5, o); const q = i * seg + j; R[q] = r; X[q] = o.x + ca * r; Z[q] = o.z + sa * r;
    }
  }
  function emit(i) {
    const a0 = lev[i], a1 = lev[i + 1], T = a1 - a0, uy = packY(id, MA.clamp(0.62 + 0.38 * smooth(0, 9, capY - a0), 0, 1) * (0.8 + 0.2 * smooth(W.CLOUD_Y - 20, W.CLOUD_Y + 50, a0)), 0);
    axisAt(L, (a0 + a1) * 0.5, o); const mx = o.x, mz = o.z, mat = FO.hash(ids[i], 9, sd) < 0.3 ? 1 : 0;
    for (let j = 0; j < seg; j++) {
      const q = (j + 1) % seg, A = i * seg + j, B = i * seg + q, up = i + 1 < N ? seg : 0, dn = i > 0 ? seg : 0;
      let nx = Z[B] - Z[A], nz = X[A] - X[B]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if ((X[A] - mx) * nx + (Z[A] - mz) * nz < 0) { nx = -nx; nz = -nz; }
      const yt = cutK ? Math.min(cy(X[A], Z[A], a1), cy(X[B], Z[B], a1)) : a1;
      if (yt - a0 > 0.05) wall(X[A], Z[A], X[B], Z[B], a0, yt, nx, nz, T, ids[i], up && R[A + up] > R[A] + 0.05 ? 1 : 0, up && R[B + up] > R[B] + 0.05 ? 1 : 0, dn && (R[A - dn] < R[A] || R[B - dn] < R[B]) ? 1 : 0, -1, uy);
      if (up) {                                                    // between this board's outline and the next one's: a ledge up, an overhang down, or both
        if (yt < a1 - 0.05) continue;
        const da = R[A + up] - R[A], db = R[B + up] - R[B]; LP[0] = X[A]; LP[1] = Z[A]; LP[2] = X[B]; LP[3] = Z[B]; LP[4] = X[B + up]; LP[5] = Z[B + up]; LP[6] = X[A + up]; LP[7] = Z[A + up];
        if (da < 0 || db < 0) ledge(4, a1, 1, T, ids[i], 0, mat, -1, uy);
        if (da > 0 || db > 0) ledge(4, a1, -1, T, ids[i + 1], 0, 0, -1, packY(id, 0.7, 0));
      }
    }
  }
  function cap() {
    const i = N - 1, c = vtx(o.x, cy(o.x, o.z, y1), o.z, 0, 1, 0, 2, ids[i] + 0.998, 0, 0, -1, UBf), first = nv, m = cutK ? [cutK.nx, cutK.ny, cutK.nz] : [0, 1, 0];
    SN[c * 3] = m[0]; SN[c * 3 + 1] = m[1]; SN[c * 3 + 2] = m[2];
    for (let j = 0; j < seg; j++) { const q = i * seg + j; vtx(X[q], cy(X[q], Z[q], y1), Z[q], m[0], m[1], m[2], 2, ids[i] + 0.998, 0, 0, -1, UBf); }
    for (let j = 0; j < seg; j++) triTo(c, first + j, first + (j + 1) % seg, 0, 1, 0);
  }
  const UBf = packY(id, 0.95, 0);
  job.step = (deadline) => {
    while (performance.now() < deadline) {
      if (stage === 0) { ring(row); if (++row >= N) { stage = 1; row = 0; } continue; }
      if (stage === 1) { emit(row); if (++row >= N) stage = 2; continue; }
      axisAt(L, y1, o); cap(); job.mesh = takeMesh(); job.done = true; return true;
    }
    return false;
  };
  return job;
}
/** The exact solid of an arch or a boulder, sliced at the middle of every board: marching squares on W.formationGap. */
function sliceStack(f, id) {
  const W = WB.world, L = W.loft(f), b = f.bounds, sd = (f.seed | 0) + 11, rmax = Math.max(...L.r), arch = f.kind === 'arch', P = L.path, n = P.length;
  const PL = FO.pile(f.region, MA.clamp(rmax * 0.45, 1.5, 5)), cs = MA.clamp(rmax * 0.5, 1, 4), y0 = Math.max(b.minY, W.CLOUD_Y - 60);
  const th = arch ? Math.atan2(P[n - 1].z - P[0].z, P[n - 1].x - P[0].x) : FO.hash(1, 2, sd) * TAU, ct = Math.cos(th), st = Math.sin(th), cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  let ex = 0, ez = 0; for (const p of P) for (const s of [-1, 1]) { const x = p.x - cx, z = p.z - cz, r = p.r === undefined ? rmax * 1.35 : p.r * 1.35; ex = Math.max(ex, s * (x * ct + z * st) + r); ez = Math.max(ez, s * (-x * st + z * ct) + r); }
  const nx = Math.ceil(ex * 2 / cs) + 2, nz = Math.ceil(ez * 2 / cs) + 2, M = (nx + 1) * (nz + 1), gx = new Float64Array(M), gz = new Float64Array(M);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = (i - nx / 2 + (FO.hash(i, j, sd) - 0.5) * 0.4) * cs, v = (j - nz / 2 + (FO.hash(i, j, sd + 1) - 0.5) * 0.4) * cs, k = j * (nx + 1) + i; gx[k] = cx + u * ct - v * st; gz[k] = cz + u * st + v * ct; }
  const lev = [], ids = []; for (let k = FO.boardAt(PL, y0); PL.z[k] < b.maxY; k++) { lev.push(PL.z[k]); ids.push(k); } lev.push(PL.z[ids[ids.length - 1] + 1]);
  const N = ids.length, G = []; let row = 0, stage = 0; const job = { done: false, mesh: null };
  resetOut();
  const at = (i, k) => (i < 0 || i >= N ? 1 : G[i][k]);
  function emit(i) {
    const g = G[i], a0 = lev[i], a1 = lev[i + 1], T = a1 - a0, uy = packY(id, 0.92, 0), dn = packY(id, 0.7, 0), mat = FO.hash(ids[i], 9, sd) < 0.35 ? 1 : 0;
    for (let j = 0; j < nz; j++) for (let q = 0; q < nx; q++) {
      const k = j * (nx + 1) + q, T4 = (q + j) & 1 ? [[k, k + 1, k + nx + 1], [k + nx + 2, k + 1, k + nx + 1]] : [[k, k + 1, k + nx + 2], [k, k + nx + 1, k + nx + 2]];
      for (const t of T4) {
        const a = g[t[0]], c = g[t[1]], d = g[t[2]]; if (a >= 0 && c >= 0 && d >= 0) continue;
        for (let e = 0; e < 3; e++) { TX[e] = gx[t[e]]; TZ[e] = gz[t[e]]; TV[e] = -g[t[e]]; }
        const m = clip(0, 1e9); if (m < 3) continue;
        if (!(at(i + 1, t[0]) < 0 && at(i + 1, t[1]) < 0 && at(i + 1, t[2]) < 0)) ledge(m, a1, 1, T, ids[i], 0, mat, -1, uy);
        if (!(at(i - 1, t[0]) < 0 && at(i - 1, t[1]) < 0 && at(i - 1, t[2]) < 0)) ledge(m, a0, -1, T, ids[i], 0, 0, -1, dn);
        if (a < 0 && c < 0 && d < 0) continue;
        let w = 0; for (let e = 0; e < 3 && w < 2; e++) { const h = (e + 1) % 3, p = TV[e], r = TV[h]; if ((p > 0) !== (r > 0)) { const s = p / (p - r); LP[w * 2] = TX[e] + (TX[h] - TX[e]) * s; LP[w++ * 2 + 1] = TZ[e] + (TZ[h] - TZ[e]) * s; } }
        if (w < 2) continue;
        let ox = LP[3] - LP[1], oz = LP[0] - LP[2]; const l = Math.hypot(ox, oz); if (l < 1e-3) continue; ox /= l; oz /= l;
        let s = 0; for (let e = 0; e < 3; e++) s += (TV[e] > 0 ? -1 : 1) * ((TX[e] - LP[0]) * ox + (TZ[e] - LP[1]) * oz); if (s < 0) { ox = -ox; oz = -oz; }
        const tu = Math.min(at(i + 1, t[0]), at(i + 1, t[1]), at(i + 1, t[2])), td = Math.min(at(i - 1, t[0]), at(i - 1, t[1]), at(i - 1, t[2])), g0 = Math.min(a, c, d);
        const sh = tu < g0 - 0.1 ? 1 : 0; wall(LP[0], LP[1], LP[2], LP[3], a0, a1, ox, oz, T, ids[i], sh, sh, td > g0 + 0.1 ? 1 : 0, -1, uy);
      }
    }
  }
  job.step = (deadline) => {
    while (performance.now() < deadline) {
      if (stage === 0) { const g = new Float32Array(M), y = (lev[row] + lev[row + 1]) * 0.5; for (let k = 0; k < M; k++) g[k] = Math.max(-9, Math.min(9, W.formationGap(f, gx[k], y, gz[k]))); G.push(g); if (++row >= N) { stage = 1; row = 0; } continue; }
      if (stage === 1) { emit(row); if (++row >= N) stage = 2; continue; }
      job.mesh = takeMesh(); job.done = true; return true;
    }
    return false;
  };
  return job;
}
/** The mesh of a formation (one level of detail: a pile of boards is cheap and must look the same from everywhere). */
function stackJob(f, id) {
  const P = WB.world.loft(f).path, up = P[P.length - 1].y - P[0].y, side = Math.hypot(P[P.length - 1].x - P[0].x, P[P.length - 1].z - P[0].z);
  return f.kind === 'arch' || f.kind === 'boulder' || up < side * 1.2 ? sliceStack(f, id) : ringStack(f, id);
}
/** Cell size of an island's underside: near (mid mesh) and far. */
function underCell(isl, far) {
  const b = isl.bounds, ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  return far ? Math.max(MA.clamp(ext / 5.5, 3.5, 17), ext / 24) : Math.max(MA.clamp(ext / 9, 2.2, 8), ext / 34);
}

/** Merge MeshData list into one (Uint32 indices): all undersides behind everything else, out.up = where they start. */
function merge(list) { const it = merging(list); let r; do r = it.next(); while (!r.done); return r.value; }
/** [ground] The same in steps of one part (the far batches: 60–130 ms at once). */
function* merging(list) {
  let V = 0, I = 0; for (const m of list) { V += m.pos.length / 3; I += m.idx.length; }
  const out = { pos: new Float32Array(V * 3), nrm: new Float32Array(V * 3), col: new Float32Array(V * 4), uv: new Float32Array(V * 2), idx: new Uint32Array(I),
    bounds: { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] } };
  let v = 0, i = 0, w = 0; for (const m of list) w += m.up === undefined ? m.idx.length : m.up; out.up = w;
  for (const m of list) {
    const up = m.up === undefined ? m.idx.length : m.up;
    out.pos.set(m.pos, v * 3); out.nrm.set(m.nrm, v * 3); out.col.set(m.col, v * 4); out.uv.set(m.uv, v * 2);
    for (let k = 0; k < up; k++) out.idx[i++] = m.idx[k] + v;
    for (let k = up; k < m.idx.length; k++) out.idx[w++] = m.idx[k] + v;
    for (let a = 0; a < 3; a++) { out.bounds.min[a] = Math.min(out.bounds.min[a], m.bounds.min[a]); out.bounds.max[a] = Math.max(out.bounds.max[a], m.bounds.max[a]); }
    v += m.pos.length / 3; yield 0;
  }
  return out;
}

WB.terrainKit = { tileJob, stackJob, underCell, treesIn, merge, merging, TREE_R, LITTER };
})(typeof globalThis !== 'undefined' ? globalThis : this);
