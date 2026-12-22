/* [orch] 8r: nothing hangs inside anything. After every region has placed its things, the wreaths of the courses are moved by the least way (≤ 14 m)
   until the whole wreath, petals included, hangs in free air with a hand's breadth to spare. Pure and deterministic; a few ms at load.
   Loaded after all regions (src/manifest.js). The census over the whole world: tools/clip.cjs. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {}, W = WB.world;
const OUTER = 1.36, N = 20;                                          // the wreath's rim over its rule radius (fx-paper.js wreath: petals .29–.34 of R)
/** Points of the rim of ring k of a course (centre c) that lie in rock, ground or a built solid. */
function hits(co, k, c, pad) {
  const P = co.pts, a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], R = co.r * OUTER;
  let x = b.x - a.x, y = b.y - a.y, z = b.z - a.z; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
  const h = Math.hypot(x, z) || 1, rx = z / h, rz = -x / h, ux = y * rz, uy = z * rx - x * rz, uz = -y * rx; let n = 0;
  for (let i = 0; i < N; i++) { const q = i / N * Math.PI * 2, s = Math.sin(q) * R, o = Math.cos(q) * R; if (W.inside(c.x + rx * o + ux * s, c.y + uy * s, c.z + rz * o + uz * s, pad)) n++; }
  return n;
}
/** Move the wreaths of one course clear. Returns how many moved. */
function settle(co) {
  const pad = Math.min(0.9, co.r * 0.1); let moved = 0;
  for (let k = 0; k < co.pts.length; k++) {
    const p = co.pts[k], n0 = hits(co, k, p, pad); if (!n0) continue;
    const a = co.pts[Math.max(0, k - 1)], b = co.pts[Math.min(co.pts.length - 1, k + 1)], h = Math.hypot(b.x - a.x, b.z - a.z) || 1, rx = (b.z - a.z) / h, rz = -(b.x - a.x) / h;
    let best = null, bn = n0, bd = 0;
    for (let d = 0.75; d <= 14 && !(best && bn === 0); d += d < 3 ? 0.75 : 1.5) for (const [s, u] of [[0, 1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.9, 0.35], [-0.9, 0.35], [0, -1]]) {
      const c = { x: p.x + rx * s * d, y: p.y + u * d, z: p.z + rz * s * d }; if (W.inside(c.x, c.y, c.z, co.r * 0.6)) continue;
      if (k && W.blocked(co.pts[k - 1], c, 1) && !W.blocked(co.pts[k - 1], p, 1)) continue;
      const n = hits(co, k, c, pad); if (n < bn) { best = c; bn = n; bd = d; }
    }
    if (best) { p.x = best.x; p.y = best.y; p.z = best.z; moved++; p.moved = bd; }
  }
  return moved;
}
let n = 0; for (const co of W.courses) n += settle(co);
WB.clear = { hits, settle, moved: n, OUTER };
})(typeof globalThis !== 'undefined' ? globalThis : this);
