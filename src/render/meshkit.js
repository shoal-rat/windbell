/* WB.meshkit — matrices, merging and the few solids that tools and dev pages still use (the paper world itself is cut and folded by
   paperkit.js, props-card.js and charkit.js). Output = MeshData (docs/CONTRACT.md §MeshData): {pos, nrm, col (linear rgb + a = AO), uv,
   idx, bounds}. Pure typed-array code: no DOM, no WebGL, no Math.random. Solids: meshkit-shapes.js. API: docs/api/meshkit.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const MK = WB.meshkit = WB.meshkit || {};

// ---------------------------------------------------------------- colour + small helpers
const colCache = new Map();
/** Colour input → linear [r,g,b(,a)]. Accepts '#rrggbb' (sRGB), 0xrrggbb, [r,g,b] / [r,g,b,a] (linear). */
function color(c) {
  if (c == null) return [1, 1, 1];
  if (typeof c === 'string' || typeof c === 'number') {
    let v = colCache.get(c);
    if (!v) {
      const hex = typeof c === 'number' ? '#' + (c >>> 0).toString(16).padStart(6, '0') : c;
      v = WB.math.srgb(hex);
      colCache.set(c, v);
    }
    return v;
  }
  return c;
}
const px = (p) => (p.x !== undefined ? p.x : p[0]);
const py = (p) => (p.y !== undefined ? p.y : p[1]);
const pz = (p) => (p.z !== undefined ? p.z : p[2]);

// ---------------------------------------------------------------- mat4 (column-major Float32Array(16))
const m4 = {
  identity() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  translate(x, y, z) { const m = m4.identity(); if (Array.isArray(x)) { z = x[2]; y = x[1]; x = x[0]; } m[12] = x; m[13] = y; m[14] = z; return m; },
  scale(x, y = x, z = x) { const m = m4.identity(); if (Array.isArray(x)) { z = x[2]; y = x[1]; x = x[0]; } m[0] = x; m[5] = y; m[10] = z; return m; },
  rotX(a) { const m = m4.identity(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  rotY(a) { const m = m4.identity(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rotZ(a) { const m = m4.identity(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  /** a·b (apply b first). Any number of args: mul(a,b,c) = a·b·c. */
  mul(...ms) {
    let r = ms[0];
    for (let k = 1; k < ms.length; k++) {
      const a = r, b = ms[k], o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) {
        o[c * 4 + rr] = a[rr] * b[c * 4] + a[4 + rr] * b[c * 4 + 1] + a[8 + rr] * b[c * 4 + 2] + a[12 + rr] * b[c * 4 + 3];
      }
      r = o;
    }
    return r;
  },
  /** T · Ry(yaw) · Rx(pitch) · Rz(roll) · S. rot = [pitch, yaw, roll] radians (x, y, z), s number | [x,y,z]. */
  compose(t = [0, 0, 0], rot = [0, 0, 0], s = 1) {
    const sc = typeof s === 'number' ? m4.scale(s) : m4.scale(s[0], s[1], s[2]);
    return m4.mul(m4.translate(t[0], t[1], t[2]), m4.rotY(rot[1] || 0), m4.rotX(rot[0] || 0), m4.rotZ(rot[2] || 0), sc);
  },
};

// ---------------------------------------------------------------- mesh object
function bounds(mesh) {
  const p = mesh.pos, n = p.length / 3;
  if (!n) return { min: [0, 0, 0], max: [0, 0, 0] };
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = p[i * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  return { min: mn, max: mx };
}
function make(pos, nrm, col, uv, idx) {
  const m = { pos, nrm, col, uv, idx, bounds: null };
  m.bounds = bounds(m);
  return m;
}
function clone(m) {
  return make(new Float32Array(m.pos), new Float32Array(m.nrm), new Float32Array(m.col),
    m.uv ? new Float32Array(m.uv) : new Float32Array(m.pos.length / 3 * 2), new Uint32Array(m.idx));
}
const diag = (b) => Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);

/** Drops degenerate triangles + unreferenced vertices, normalizes normals (zero → +Y), recomputes bounds. */
function finalize(m) {
  const P = m.pos, I = m.idx, nv = P.length / 3;
  const d = diag(bounds(m)) || 1, minCross = 1e-10 * d * d;
  const keep = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (a === b || b === c || a === c || a >= nv || b >= nv || c >= nv) continue;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const cr = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (!(cr > minCross)) continue; // also rejects NaN
    keep.push(a, b, c);
  }
  const remap = new Int32Array(nv).fill(-1);
  let n = 0;
  for (let i = 0; i < keep.length; i++) if (remap[keep[i]] < 0) remap[keep[i]] = n++;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 4), uv = new Float32Array(n * 2);
  const N = m.nrm, C = m.col, U = m.uv;
  for (let i = 0; i < nv; i++) {
    const j = remap[i];
    if (j < 0) continue;
    pos[j * 3] = P[i * 3]; pos[j * 3 + 1] = P[i * 3 + 1]; pos[j * 3 + 2] = P[i * 3 + 2];
    let x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2];
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-12 && l === l) { x /= l; y /= l; z /= l; } else { x = 0; y = 1; z = 0; }
    nrm[j * 3] = x; nrm[j * 3 + 1] = y; nrm[j * 3 + 2] = z;
    for (let k = 0; k < 4; k++) col[j * 4 + k] = C[i * 4 + k];
    if (U) { uv[j * 2] = U[i * 2]; uv[j * 2 + 1] = U[i * 2 + 1]; }
  }
  const idx = new Uint32Array(keep.length);
  for (let i = 0; i < keep.length; i++) idx[i] = remap[keep[i]];
  return make(pos, nrm, col, uv, idx);
}

// ---------------------------------------------------------------- builder
/** Incremental mesh builder. vertex(pos, nrm?, col?, uv?) → index; tri/quad take CCW (front-facing) indices. */
function builder(opts = {}) {
  const P = [], N = [], C = [], U = [], I = [];
  const dc = color(opts.color);
  let n = 0;
  const b = {
    vertex(p, nr, c, uv) {
      P.push(px(p), py(p), pz(p));
      if (nr) N.push(px(nr), py(nr), pz(nr)); else N.push(0, 0, 0);
      const cc = c == null ? dc : color(c);
      C.push(cc[0], cc[1], cc[2], cc.length > 3 ? cc[3] : 1);
      if (uv) U.push(uv[0], uv[1]); else U.push(0, 0);
      return n++;
    },
    tri(a, bb, c) { I.push(a, bb, c); return b; },
    /** a,b,c,d counter-clockwise seen from the front. */
    quad(a, bb, c, d) { I.push(a, bb, c, a, c, d); return b; },
    /** Append a MeshData, optionally transformed (column-major mat4) and tinted (rgb multiply). */
    append(mesh, mat, tint) {
      const src = mat ? transform(mesh, mat) : mesh, base = n, t = tint == null ? null : color(tint);
      const sp = src.pos, sn = src.nrm, sc = src.col, su = src.uv, vn = sp.length / 3;
      for (let i = 0; i < vn; i++) {
        P.push(sp[i * 3], sp[i * 3 + 1], sp[i * 3 + 2]); N.push(sn[i * 3], sn[i * 3 + 1], sn[i * 3 + 2]);
        if (t) C.push(sc[i * 4] * t[0], sc[i * 4 + 1] * t[1], sc[i * 4 + 2] * t[2], sc[i * 4 + 3]);
        else C.push(sc[i * 4], sc[i * 4 + 1], sc[i * 4 + 2], sc[i * 4 + 3]);
        U.push(su ? su[i * 2] : 0, su ? su[i * 2 + 1] : 0);
      }
      for (let i = 0; i < src.idx.length; i++) I.push(src.idx[i] + base);
      n += vn;
      return b;
    },
    get count() { return n; },
    /** → MeshData: degenerate triangles and unused vertices dropped, unit normals. */
    build() { return finalize(make(new Float32Array(P), new Float32Array(N), new Float32Array(C), new Float32Array(U), new Uint32Array(I))); },
  };
  return b;
}

// ---------------------------------------------------------------- operations
/** New mesh transformed by a column-major mat4; normals by the cofactor matrix; mirrored transforms flip winding. */
function transform(mesh, m) {
  const out = clone(mesh), P = out.pos, N = out.nrm, n = P.length / 3;
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], k = m[10];
  // cofactor (= det · inverse-transpose)
  const c00 = e * k - f * h, c01 = -(d * k - f * g), c02 = d * h - e * g;
  const c10 = -(b * k - c * h), c11 = a * k - c * g, c12 = -(a * h - b * g);
  const c20 = b * f - c * e, c21 = -(a * f - c * d), c22 = a * e - b * d;
  const det = a * c00 + b * c01 + c * c02, sg = det < 0 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    P[i * 3] = a * x + b * y + c * z + m[12]; P[i * 3 + 1] = d * x + e * y + f * z + m[13]; P[i * 3 + 2] = g * x + h * y + k * z + m[14];
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    const ox = (c00 * nx + c01 * ny + c02 * nz) * sg, oy = (c10 * nx + c11 * ny + c12 * nz) * sg, oz = (c20 * nx + c21 * ny + c22 * nz) * sg;
    const l = Math.hypot(ox, oy, oz) || 1;
    N[i * 3] = ox / l; N[i * 3 + 1] = oy / l; N[i * 3 + 2] = oz / l;
  }
  if (det < 0) for (let t = 0; t < out.idx.length; t += 3) { const s = out.idx[t + 1]; out.idx[t + 1] = out.idx[t + 2]; out.idx[t + 2] = s; }
  out.bounds = bounds(out);
  return out;
}
/** merge(a, b, …) or merge([a, b, …]) → one mesh. */
function merge(...list) {
  if (list.length === 1 && Array.isArray(list[0])) list = list[0];
  const b = builder();
  for (const m of list) if (m) b.append(m);
  return b.build();
}

// ---------------------------------------------------------------- colour
/** fn(p, n) → [r,g,b] linear (or hex). o.mode: 'set' (default) | 'mul'. Alpha (AO) kept. */
function colorize(mesh, fn, o = {}) {
  const out = clone(mesh), P = out.pos, N = out.nrm, C = out.col, mul = o.mode === 'mul';
  const p = { x: 0, y: 0, z: 0 }, n = { x: 0, y: 0, z: 0 };
  for (let v = 0; v < P.length / 3; v++) {
    p.x = P[v * 3]; p.y = P[v * 3 + 1]; p.z = P[v * 3 + 2]; n.x = N[v * 3]; n.y = N[v * 3 + 1]; n.z = N[v * 3 + 2];
    const c = color(fn(p, n));
    for (let k = 0; k < 3; k++) C[v * 4 + k] = mul ? C[v * 4 + k] * c[k] : c[k];
  }
  return out;
}

// ---------------------------------------------------------------- LOD
/** Vertex-clustering simplification to ≈ ratio × triangles (0 < ratio ≤ 1). Positions are shared per cell (no
    cracks); attributes split by normal octant so hard creases roughly survive. o.cell (m) forces a cell size. */
function simplify(mesh, ratio, o = {}) {
  const T = mesh.idx.length / 3;
  if (ratio >= 1 || T < 8) return clone(mesh);
  const target = Math.max(4, Math.floor(T * ratio)), b = mesh.bounds || bounds(mesh), dg = diag(b) || 1;
  if (o.cell) return cluster(mesh, o.cell, true);
  let lo = dg / 2000, hi = dg / 1.5, best = null;
  for (let it = 0; it < 14; it++) {
    const mid = Math.sqrt(lo * hi), n = cluster(mesh, mid, false);
    if (n > target) lo = mid; else { hi = mid; best = mid; }
  }
  return cluster(mesh, best || hi, true);
}
function cluster(m, cell, emit) {
  const P = m.pos, N = m.nrm, C = m.col, U = m.uv, I = m.idx, nv = P.length / 3, b = m.bounds || bounds(m);
  const cellOf = new Int32Array(nv), cmap = new Map();
  let nc = 0;
  for (let v = 0; v < nv; v++) {
    const ix = Math.floor((P[v * 3] - b.min[0]) / cell), iy = Math.floor((P[v * 3 + 1] - b.min[1]) / cell), iz = Math.floor((P[v * 3 + 2] - b.min[2]) / cell);
    const k = (ix * 4096 + iy) * 4096 + iz;
    let c = cmap.get(k);
    if (c === undefined) { c = nc++; cmap.set(k, c); }
    cellOf[v] = c;
  }
  const tris = [], seen = new Set();
  for (let t = 0; t < I.length; t += 3) {
    const a = cellOf[I[t]], bb = cellOf[I[t + 1]], c = cellOf[I[t + 2]];
    if (a === bb || bb === c || a === c) continue;
    if (!emit) { tris.push(t); continue; }
    tris.push(t);
  }
  if (!emit) {
    for (const t of tris) { const a = cellOf[I[t]], bb = cellOf[I[t + 1]], c = cellOf[I[t + 2]]; seen.add(keyTri(a, bb, c)); }
    return seen.size;
  }
  // shared cluster positions: mean
  const cp = new Float64Array(nc * 3), cn = new Float64Array(nc);
  for (let v = 0; v < nv; v++) { const c = cellOf[v]; cp[c * 3] += P[v * 3]; cp[c * 3 + 1] += P[v * 3 + 1]; cp[c * 3 + 2] += P[v * 3 + 2]; cn[c]++; }
  // output vertices: (cell, normal octant)
  const oct = (v) => (N[v * 3] >= 0 ? 1 : 0) | (N[v * 3 + 1] >= 0 ? 2 : 0) | (N[v * 3 + 2] >= 0 ? 4 : 0);
  const omap = new Map(), acc = [];
  const outOf = new Int32Array(nv);
  for (let v = 0; v < nv; v++) {
    const k = cellOf[v] * 8 + oct(v);
    let j = omap.get(k);
    if (j === undefined) { j = acc.length / 11; omap.set(k, j); acc.push(cellOf[v], 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); }
    const q = j * 11; // [cell, n×3, col×4, uv×2, count]
    for (let i = 0; i < 3; i++) acc[q + 1 + i] += N[v * 3 + i];
    for (let i = 0; i < 4; i++) acc[q + 4 + i] += C[v * 4 + i];
    if (U) { acc[q + 8] += U[v * 2]; acc[q + 9] += U[v * 2 + 1]; }
    acc[q + 10]++;
    outOf[v] = j;
  }
  const n = acc.length / 11, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 4), uv = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) {
    const q = j * 11, c = acc[q], w = acc[q + 10];
    for (let i = 0; i < 3; i++) { pos[j * 3 + i] = cp[c * 3 + i] / cn[c]; nrm[j * 3 + i] = acc[q + 1 + i]; }
    for (let i = 0; i < 4; i++) col[j * 4 + i] = acc[q + 4 + i] / w;
    uv[j * 2] = acc[q + 8] / w; uv[j * 2 + 1] = acc[q + 9] / w;
  }
  const idx = [];
  for (const t of tris) {
    const a = cellOf[I[t]], bb = cellOf[I[t + 1]], c = cellOf[I[t + 2]], k = keyTri(a, bb, c);
    if (seen.has(k)) continue;
    seen.add(k);
    idx.push(outOf[I[t]], outOf[I[t + 1]], outOf[I[t + 2]]);
  }
  return finalize(make(pos, nrm, col, uv, new Uint32Array(idx)));
}
function keyTri(a, b, c) { // orientation-preserving canonical rotation
  if (a < b && a < c) return a + ',' + b + ',' + c;
  if (b < c) return b + ',' + c + ',' + a;
  return c + ',' + a + ',' + b;
}

Object.assign(MK, { color, m4, builder, make, clone, finalize, bounds, transform, merge, colorize, simplify });
})(typeof globalThis !== 'undefined' ? globalThis : this);
