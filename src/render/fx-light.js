/* WB.fxLight — small bright things in the air, for any render module (verbs, bells, the mirror lake, ways, duels). Since round 8a
   they are cut paper: this file only turns the old calls (a colour of light and a size) into cut-outs of WB.fxPaper:
     ring  → a thin cut ring · shaft → a tall spiral of paper strips (a pole seen from 700 m) · seg → one thin strip ·
     dot   → a punched dot, or a chip that tumbles.
   A light's colour becomes a printed paper of the same hue; its strength becomes size. begin(frame) by the first module of a
   frame (idempotent), flush(pass) in the transparent pass (draws every cut-out of the frame once). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const FP = WB.fxPaper, F = FP.F, ID = FP.ID;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
let frameId = -1; const n = { rings: 0, shafts: 0, segs: 0, dots: 0 };
const white = FP.col('white');
const dist = (x, y, z) => Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2]);

function begin(frame) { FP.begin(frame); if (frame && frame.index !== frameId) { frameId = frame.index; n.rings = n.shafts = n.segs = n.dots = 0; } }
/** A cut ring round (nx, ny, nz): w = its width m; the strength of (r, g, b) fades it by thinning. age ≥ 0: it was flown through `age` s ago and snaps shut. */
function ring(x, y, z, nx, ny, nz, R, w, r, g, b, flash, seed, age) {
  const I = clamp01(Math.max(r, g, b) * 2.2); if (I < 0.04 || !(R > 0)) return; const l = Math.hypot(nx, ny, nz) || 1, d = Math.abs(dist(x, y, z) - R);
  const k = age >= 0 ? Math.max(0, 1 - age * 4) : 1; if (k <= 0) return; n.rings++;
  FP.ringcut(x, y, z, nx / l, ny / l, nz / l, R * k, Math.min(0.32, 0.05 + w * 0.22) * I * FP.smooth(1.5, 7, d), FP.ofLight(r, g, b), white, 0.4);
}
/** A pole of strips from (x, y, z) along (ux, uy, uz)·H; rb, rt radii at foot and head. */
function shaft(x, y, z, ux, uy, uz, H, rb, rt, r, g, b, fall, seed) {
  const I = clamp01(Math.max(r, g, b) * 1.6); if (I < 0.03) return; n.shafts++;
  FP.pole(x, y, z, ux, uy, uz, H, rb, rt, FP.ofLight(r, g, b), white, seed || 0, 0.45, 0.45 + 0.55 * I);
}
/** One thin strip a (head) → b (tail); s = its half width m; never longer than maxPx on the screen. */
function seg(ax, ay, az, bx, by, bz, s, r, g, b, tail, hot, maxPx) {
  const I = clamp01(Math.max(r, g, b) * 1.4); if (I < 0.04) return; const d = dist(ax, ay, az), px = d * F.px, nk = FP.smooth(1.2, 5, d); if (nk <= 0) return;
  if (maxPx > 0) { const L = Math.hypot(bx - ax, by - ay, bz - az), k = Math.min(1, maxPx * px / Math.max(L, 1e-4)); bx = ax + (bx - ax) * k; by = ay + (by - ay) * k; bz = az + (bz - az) * k; }
  const w = Math.min(Math.max(s * 0.8, px * 0.8) * (0.35 + 0.65 * I), d * 0.006 + 0.02) * nk, c = FP.ofLight(r, g, b); n.segs++;
  FP.rib(ax, ay, az, w, bx, by, bz, w * Math.max(tail === undefined ? 0.3 : tail, 0.12), 0, 0, 0, 0, 0, 0, 0, 1, c, white, 0.4, 0);
}
/** A punched dot (s m; above 0.25 m it hangs facing the eye). Larger than half a metre it was the glow round a lamp: paper has none. */
function dot(x, y, z, s, r, g, b) {
  const I = clamp01(Math.max(r, g, b) * 1.3); if (I < 0.05 || s > 0.5) return; const d = dist(x, y, z), nk = FP.smooth(1.5, 6, d); if (nk <= 0) return; n.dots++;
  const c = FP.ofLight(r, g, b), q = Math.min(Math.max(s * 1.15, d * F.px * 1.3) * (0.4 + 0.6 * I) * nk, d * 0.02 + 0.02), a = F.t * 2.6 + (x * 1.7 + z * 2.3 + y) % 6.28;
  if (s > 0.25) { FP.faceEye(x, y, z, a * 0.2); FP.put(ID.dot, x, y, z, q, c, c, 0, 0.7); } else { FP.tumble(x * 0.37 + z * 0.61, a); FP.put(ID.disc, x, y, z, q, c, white, 0, 0.7); }
}
WB.fxLight = {
  init: (gg) => FP.init(gg), begin, ring, shaft, seg, dot, flush: (frame) => FP.flush(frame), dispose: () => FP.dispose(),
  count: () => n.rings + n.shafts + n.segs + n.dots, stats: () => Object.assign({ n: n.rings + n.shafts + n.segs + n.dots, draws: FP.stats().draws, tris: FP.stats().tris }, n),
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
