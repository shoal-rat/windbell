/* WB.meshkit solids: box, lathe (cylinder, capsule), sphere, disc. Each returns MeshData with unit outward normals, CCW winding and UVs.
   Lathe-based shapes stand on y = 0 (axis +Y); box, sphere and disc are centred at the origin. Needs meshkit.js loaded first. */
(function (root) {
'use strict';
const WB = root.WB;
const MK = WB.meshkit;
const TAU = Math.PI * 2;
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crossv = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dotv = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------------------------------------------------------------- box
/** Centred box. o: size [w,h,d] | number (1) · bevel (m, 0 = sharp) · bevelSeg (3) · seg (1, face subdivisions) · color.
    Bevelled boxes are exact rounded boxes (smooth normals, no seams); sharp boxes keep per-face normals. */
function box(o = {}) {
  const s = o.size === undefined ? [1, 1, 1] : typeof o.size === 'number' ? [o.size, o.size, o.size] : o.size;
  const e = [s[0] / 2, s[1] / 2, s[2] / 2];
  const bv = Math.max(0, Math.min(o.bevel || 0, e[0] * 0.999, e[1] * 0.999, e[2] * 0.999));
  const bs = bv > 0 ? Math.max(1, o.bevelSeg || 3) : 0, fs = Math.max(1, o.seg || 1);
  const inner = [e[0] - bv, e[1] - bv, e[2] - bv];
  // per-axis sample coordinates on the cube surface (before rounding)
  const samples = (k) => {
    const out = [];
    for (let i = 0; i < bs; i++) { const ph = (Math.PI / 4) * (1 - i / bs); out.push(-inner[k] - bv * Math.tan(ph)); }
    for (let i = 0; i <= fs; i++) out.push(-inner[k] + (2 * inner[k]) * i / fs);
    for (let i = bs - 1; i >= 0; i--) { const ph = (Math.PI / 4) * (1 - i / bs); out.push(inner[k] + bv * Math.tan(ph)); }
    return out;
  };
  const S = [samples(0), samples(1), samples(2)];
  const faces = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]]; // [axis, sign, u, v]: u×v = sign·axis
  const b = MK.builder({ color: o.color });
  for (const [ax, sg, ua, va] of faces) {
    const us = S[ua], vs = S[va], base = b.count;
    for (let j = 0; j < vs.length; j++) for (let i = 0; i < us.length; i++) {
      const p = [0, 0, 0];
      p[ax] = sg * e[ax]; p[ua] = us[i]; p[va] = vs[j];
      let n = [0, 0, 0];
      if (bv > 0) {
        const c = [Math.max(-inner[0], Math.min(inner[0], p[0])), Math.max(-inner[1], Math.min(inner[1], p[1])), Math.max(-inner[2], Math.min(inner[2], p[2]))];
        n = norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
        p[0] = c[0] + n[0] * bv; p[1] = c[1] + n[1] * bv; p[2] = c[2] + n[2] * bv;
      } else n[ax] = sg;
      b.vertex(p, n, null, [(us[i] + e[ua]) / (2 * e[ua]) * s[ua], (vs[j] + e[va]) / (2 * e[va]) * s[va]]);
    }
    const W = us.length;
    for (let j = 0; j + 1 < vs.length; j++) for (let i = 0; i + 1 < W; i++) {
      const a = base + j * W + i;
      b.quad(a, a + 1, a + 1 + W, a + W);
    }
  }
  return b.build();
}

// ---------------------------------------------------------------- lathe
/** Revolve a profile [[r, y], …] (bottom → top, surface on the +r side) around +Y.
    o: seg (24) · crease (radians, 0.6; profile corners sharper than this keep split normals) · smooth (true → crease = PI)
    · caps (true: discs where an end has r > 0) · arc (TAU) · color · colorFn(t) → colour along the profile. */
function lathe(profile, o = {}) {
  const seg = Math.max(3, o.seg || 24), arc = o.arc || TAU, full = Math.abs(arc - TAU) < 1e-9;
  const crease = o.smooth ? Math.PI : o.crease === undefined ? 0.6 : o.crease, caps = o.caps !== false;
  const pr = profile.map((p) => [Math.max(0, p[0]), p[1]]), n = pr.length;
  const b = MK.builder({ color: o.color });
  // segment normals in (r, y)
  const segN = [], segLen = [0];
  for (let i = 0; i + 1 < n; i++) {
    const dr = pr[i + 1][0] - pr[i][0], dy = pr[i + 1][1] - pr[i][1], l = Math.hypot(dr, dy) || 1;
    segN.push([dy / l, -dr / l]); segLen.push(segLen[i] + l);
  }
  const total = segLen[n - 1] || 1;
  const ring = (i, nn, shift) => { // seg+1 vertices
    const r = pr[i][0], y = pr[i][1], base = b.count, col = o.colorFn ? o.colorFn(segLen[i] / total) : null;
    for (let j = 0; j <= seg; j++) {
      const th = arc * j / seg, ta = th + (r < 1e-9 ? shift : 0), s = Math.sin(th), c = Math.cos(th);
      b.vertex([r * s, y, r * c], [nn[0] * Math.sin(ta), nn[1], nn[0] * Math.cos(ta)], col, [j / seg, segLen[i] / total]);
    }
    return base;
  };
  const dth = arc / seg;
  for (let s = 0; s + 1 < n; s++) {
    // normal at the segment's two ends
    const endN = (i, side) => {
      const own = segN[s], other = side === 0 ? segN[s - 1] : segN[s + 1];
      if (!other) return own;
      const d = own[0] * other[0] + own[1] * other[1];
      if (d < Math.cos(crease)) return own;
      const x = own[0] + other[0], y = own[1] + other[1], l = Math.hypot(x, y) || 1;
      return [x / l, y / l];
    };
    const r0 = ring(s, endN(s, 0), dth / 2), r1 = ring(s + 1, endN(s + 1, 1), -dth / 2);
    for (let j = 0; j < seg; j++) b.quad(r0 + j, r0 + j + 1, r1 + j + 1, r1 + j);
  }
  if (caps && full) {
    const cap = (i, up) => {
      const r = pr[i][0], y = pr[i][1];
      if (r < 1e-9) return;
      const ny = up ? 1 : -1, c = b.vertex([0, y, 0], [0, ny, 0], null, [0.5, 0.5]), base = b.count;
      for (let j = 0; j <= seg; j++) { const th = arc * j / seg, s = Math.sin(th), cc = Math.cos(th); b.vertex([r * s, y, r * cc], [0, ny, 0], null, [0.5 + 0.5 * s, 0.5 + 0.5 * cc]); }
      for (let j = 0; j < seg; j++) if (up) b.tri(c, base + j, base + j + 1); else b.tri(c, base + j + 1, base + j);
    };
    const goesUp = pr[n - 1][1] >= pr[0][1];
    cap(0, !goesUp); cap(n - 1, goesUp);
  }
  return b.build();
}
/** Frustum / cylinder standing on y = 0. o: r (0.5) · rTop · rBottom · h (1) · seg (24) · rings (1) · caps (true) · color. */
function cylinder(o = {}) {
  const r = o.r === undefined ? 0.5 : o.r, rb = o.rBottom === undefined ? r : o.rBottom, rt = o.rTop === undefined ? r : o.rTop;
  const h = o.h === undefined ? 1 : o.h, rings = Math.max(1, o.rings || 1), prof = [];
  for (let i = 0; i <= rings; i++) prof.push([rb + (rt - rb) * i / rings, h * i / rings]);
  return lathe(prof, { seg: o.seg, caps: o.caps, color: o.color, colorFn: o.colorFn });
}
/** Capsule standing on y = 0, total height h + 2r. o: r (0.25) · h (1, straight part) · seg (24) · rings (8 per cap) · color. */
function capsule(o = {}) {
  const r = o.r === undefined ? 0.25 : o.r, h = o.h === undefined ? 1 : o.h, k = Math.max(2, o.rings || 8), prof = [];
  for (let i = 0; i <= k; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * i / k; prof.push([r * Math.cos(a), r + r * Math.sin(a)]); }
  for (let i = 0; i <= k; i++) { const a = (Math.PI / 2) * i / k; prof.push([r * Math.cos(a), r + h + r * Math.sin(a)]); }
  return lathe(prof, { seg: o.seg, smooth: true, color: o.color, colorFn: o.colorFn });
}

// ---------------------------------------------------------------- sphere
/** Icosphere centred at the origin. o: r (1) · detail (3 → 1280 tris; each +1 ×4) · color. UV: equirectangular, seam split. */
function sphere(o = {}) {
  const r = o.r === undefined ? 1 : o.r, detail = o.detail === undefined ? 3 : o.detail;
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let d = 0; d < detail; d++) {
    const cache = new Map(), nf = [];
    const mid = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let j = cache.get(k); if (j === undefined) { j = V.length; V.push(norm([(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2])); cache.set(k, j); } return j; };
    for (const [a, b, c] of F) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    F = nf;
  }
  const bld = MK.builder({ color: o.color });
  const uvOf = (p) => [0.5 + Math.atan2(p[0], p[2]) / TAU, 0.5 + Math.asin(Math.max(-1, Math.min(1, p[1]))) / Math.PI];
  const base = V.map((p) => bld.vertex([p[0] * r, p[1] * r, p[2] * r], p, null, uvOf(p)));
  const wrapped = new Map(); // vertex → copy with u + 1
  const wrap = (i) => { let j = wrapped.get(i); if (j === undefined) { const p = V[i], uv = uvOf(p); j = bld.vertex([p[0] * r, p[1] * r, p[2] * r], p, null, [uv[0] + 1, uv[1]]); wrapped.set(i, j); } return j; };
  for (let [a, b, c] of F) {
    // orient outward
    const n = crossv([V[b][0] - V[a][0], V[b][1] - V[a][1], V[b][2] - V[a][2]], [V[c][0] - V[a][0], V[c][1] - V[a][1], V[c][2] - V[a][2]]);
    if (dotv(n, V[a]) < 0) { const s = b; b = c; c = s; }
    const us = [uvOf(V[a])[0], uvOf(V[b])[0], uvOf(V[c])[0]];
    const mx = Math.max(us[0], us[1], us[2]);
    const fix = (i, u) => (mx - u > 0.5 ? wrap(i) : base[i]);
    bld.tri(fix(a, us[0]), fix(b, us[1]), fix(c, us[2]));
  }
  return bld.build();
}

// ---------------------------------------------------------------- disc
/** Flat disc / annulus at y = 0 facing +Y. o: r (1) · rIn (0) · seg (32) · rings (1) · color. */
function disc(o = {}) {
  const r = o.r === undefined ? 1 : o.r, rIn = o.rIn || 0, seg = o.seg || 32, rings = Math.max(1, o.rings || 1);
  const b = MK.builder({ color: o.color }), up = [0, 1, 0];
  const rowR = []; for (let i = 0; i <= rings; i++) rowR.push(rIn + (r - rIn) * i / rings);
  const start = rIn > 0 ? 0 : 1;
  let center = -1;
  if (!(rIn > 0)) center = b.vertex([0, 0, 0], up, null, [0.5, 0.5]);
  const rowBase = [];
  for (let i = start; i <= rings; i++) {
    rowBase[i] = b.count;
    for (let j = 0; j <= seg; j++) { const th = TAU * j / seg, s = Math.sin(th), c = Math.cos(th), rr = rowR[i]; b.vertex([rr * s, 0, rr * c], up, null, [0.5 + 0.5 * s * rr / r, 0.5 + 0.5 * c * rr / r]); }
  }
  for (let i = start; i <= rings; i++) for (let j = 0; j < seg; j++) {
    if (i === 0) continue;
    if (i === 1 && center >= 0) { b.tri(center, rowBase[1] + j, rowBase[1] + j + 1); continue; }
    const a = rowBase[i - 1] + j, o2 = rowBase[i] + j;
    b.quad(a, o2, o2 + 1, a + 1);
  }
  return b.build();
}

Object.assign(MK, { box, lathe, cylinder, capsule, sphere, disc });
})(typeof globalThis !== 'undefined' ? globalThis : this);
