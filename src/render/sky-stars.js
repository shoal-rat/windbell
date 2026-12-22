/* sky-stars (owner: sky) — what is pricked and stitched into the night sheet, as data (pure until bake(g)).
   The map of the sky is p = rd.xz / (1 + rd.y) (stereographic: horizon = the unit circle, zenith = 0; shapes keep their form).
   Two small lookup maps, one texel read per pixel each, so the dome and its reflection on the salt lake show the same sky:
   · stars  (RGBA32F): the star nearest to each texel — p.x, p.y, angular radius (rad), code = kind + 8·hue + seed (fraction)
     kind 0 needle prick · 1 punched dot · 2 four-pointed cut star · 3 six-pointed · 4 gold fleck; hue 0 warm white 1 blue 2 gold 3 rose
   · stitch (RGBA32F): the thread nearest to each texel — a.xy, b.xy (p), 0 = none
   The river of heaven is the great circle LON 0 (rising at azimuth AZ0) … π, highest between; lat > 0 is the moon's side. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const D2R = Math.PI / 180, N = 320, EXT = 1.16;
const AZ0 = 55 * D2R, INC = 45.9 * D2R;
const dir = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const E1 = dir(AZ0, 0), E2 = dir(AZ0 - Math.PI / 2, INC), NB = unit(cross(E1, E2));
/** A direction by river coordinates (degrees): along it from where it rises, across it (+ = the moon's side). */
const river = (lon, lat) => { const c = Math.cos(lat * D2R), a = Math.cos(lon * D2R) * c, b = Math.sin(lon * D2R) * c, s = Math.sin(lat * D2R); return [0, 1, 2].map((i) => E1[i] * a + E2[i] * b + NB[i] * s); };

// ---- seven figures of the Chinese sky. at: centre (az, el) or river (lon, lat) · s: [x right, y up (degrees), radius (°), hue, points] · l: stitched pairs
const FIG = [
  { id: '北斗', at: dir(-27 * D2R, 24 * D2R), s: [[11.6, 4.4, 0.56, 0, 6], [10.8, -1.2, 0.46, 0, 4], [4.4, -2.6, 0.44, 1, 4], [3.0, 1.9, 0.38, 0, 4], [-2.4, 3.0, 0.52, 0, 4], [-6.9, 4.7, 0.48, 1, 6], [-12.0, 2.0, 0.54, 0, 4]],
    l: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  { id: '织女', at: river(66, -13), s: [[0, 1.9, 0.72, 1, 6], [-2.3, -1.6, 0.36, 0, 4], [2.2, -1.9, 0.36, 0, 4]], l: [[0, 1], [0, 2], [1, 2]] },
  { id: '河鼓', at: river(36, 10.5), s: [[-3.0, 1.5, 0.38, 0, 4], [0, 0, 0.66, 2, 6], [3.0, -1.5, 0.38, 0, 4]], l: [[0, 1], [1, 2]] },
  { id: '天津', at: river(92, 0.5), s: [[-9, 1.0, 0.42, 0, 4], [-6, -1.8, 0.36, 1, 4], [-2.3, -2.8, 0.4, 0, 4], [1.6, -2.7, 0.36, 0, 4], [5.2, -1.4, 0.4, 1, 4], [8.6, 1.4, 0.42, 0, 4], [3.6, 2.6, 0.4, 0, 4], [-0.4, 3.6, 0.62, 0, 6], [-5, 3.0, 0.38, 0, 4]],
    l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 0]] },
  { id: '参宿', at: dir(99 * D2R, 23 * D2R), s: [[-4.4, 7.6, 0.64, 3, 6], [4.2, 6.8, 0.48, 1, 4], [-2.0, -0.5, 0.4, 0, 4], [0, 0, 0.4, 0, 4], [2.0, 0.5, 0.4, 0, 4], [-3.6, -7.6, 0.46, 0, 4], [4.6, -7.4, 0.64, 1, 6], [-0.3, -2.9, 0.26, 0, 4], [-0.4, -4.4, 0.26, 0, 4]],
    l: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [3, 7], [7, 8]] },
  { id: '心宿', at: dir(196 * D2R, 25 * D2R), s: [[-7.2, 6.6, 0.42, 0, 4], [-4.6, 4.4, 0.7, 3, 6], [-3.0, 1.4, 0.42, 0, 4], [-3.4, -2.4, 0.36, 0, 4], [-2.4, -6.0, 0.38, 1, 4], [0.8, -8.4, 0.36, 0, 4], [4.8, -8.6, 0.38, 0, 4], [7.8, -6.4, 0.36, 1, 4], [7.6, -3.4, 0.48, 0, 4], [5.6, -2.6, 0.32, 0, 4]],
    l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]] },
  { id: '昴宿', at: dir(146 * D2R, 33 * D2R), s: [[0, 0, 0.5, 0, 6], [2.1, 1.0, 0.36, 1, 4], [2.0, -1.2, 0.34, 1, 4], [-1.7, 1.5, 0.36, 1, 4], [-2.3, -0.7, 0.34, 0, 4], [-0.8, -2.2, 0.32, 1, 4], [4.4, 0.2, 0.3, 0, 4]], l: [[3, 0], [0, 1], [1, 2], [2, 0], [0, 4], [4, 5], [1, 6]] },
];
const MOON = unit([0.12, 0.42, 0.90]);
const toP = (d) => [d[0] / (1 + d[1]), d[2] / (1 + d[1])];

function build() {
  const rng = WB.math.rng(20417), stars = [], lines = [], cell = new Map(), CS = 0.03;
  const reach = (k, r) => (k === 0 ? r * 2 : k === 4 ? r * 1.6 : k === 1 ? r * 2.9 : r * 1.55);   // rad: how far a star is drawn (its glow)
  /** Put a star at direction d if nothing is in its way. */
  function put(d, kind, r, hue, force) {
    if (d[1] < -0.12) return false;
    const p = toP(d), s = 1 / (1 + d[1]), R = reach(kind, r) * s, cx = Math.floor(p[0] / CS), cy = Math.floor(p[1] / CS);
    if (!force) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const o of cell.get((cx + i) * 4096 + cy + j) || []) if (Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < o.R + R + 0.0105) return false;
    const st = { d, p, R, r, code: kind + 8 * hue + 0.02 + 0.95 * rng() };
    stars.push(st); const key = cx * 4096 + cy; if (!cell.has(key)) cell.set(key, []); cell.get(key).push(st); return true;
  }
  for (const F of FIG) {
    const f = unit(F.at), R = unit(cross([0, 1, 0], f)), U = cross(f, R);
    const at = F.s.map(([x, y]) => unit([0, 1, 2].map((i) => f[i] + R[i] * Math.tan(x * D2R) + U[i] * Math.tan(y * D2R))));
    F.s.forEach((q, i) => put(at[i], q[4] === 6 ? 3 : 2, q[2] * D2R, q[3], true));
    for (const [a, b] of F.l) {                                   // the thread starts clear of both stars
      const A = at[a], B = at[b], L = Math.acos(Math.min(1, dot(A, B))), ga = (F.s[a][2] * 1.05 + 0.25) * D2R / L, gb = (F.s[b][2] * 1.05 + 0.25) * D2R / L;
      if (ga + gb > 0.85) continue;
      const m = (t) => unit([0, 1, 2].map((i) => A[i] + (B[i] - A[i]) * t));
      lines.push([m(ga), m(1 - gb)]);
    }
  }
  const any = () => { for (;;) { const z = -0.06 + 1.06 * rng(), a = rng() * 6.2832, c = Math.sqrt(Math.max(0, 1 - z * z)); const d = [Math.sin(a) * c, z, Math.cos(a) * c]; if (dot(d, MOON) < 0.9955) return d; } };
  const near = () => { const lat = (rng() + rng() + rng() - 1.5) * 13; return river(rng() * 184 - 2, lat); };   // in the river
  let n = 0; for (let i = 0; i < 900 && n < 62; i++) if (put(i % 5 < 3 ? near() : any(), rng() < 0.62 ? 2 : 3, (0.27 + 0.24 * rng() * rng()) * D2R, [0, 0, 0, 1, 1, 2][Math.floor(rng() * 6)])) n++;
  n = 0; for (let i = 0; i < 6000 && n < 520; i++) if (put(i % 5 < 3 ? near() : any(), 1, (0.085 + 0.085 * rng() * rng()) * D2R, [0, 0, 0, 1, 1, 2][Math.floor(rng() * 6)])) n++;
  n = 0; for (let i = 0; i < 3000 && n < 130; i++) if (put(near(), 4, (0.09 + 0.07 * rng()) * D2R, 2)) n++;
  n = 0; for (let i = 0; i < 9000 && n < 2300; i++) if (put(i % 2 ? near() : any(), 0, (0.036 + 0.05 * rng() * rng()) * D2R, [0, 0, 1, 1, 2][Math.floor(rng() * 5)])) n++;
  return { stars, lines };
}
/** The two maps as GL textures. */
function bake(g) {
  const S = build(), A = new Float32Array(N * N * 4), B = new Float32Array(N * N * 4), best = new Float32Array(N * N).fill(1e9), h = 2 * EXT / N, diag = h * 0.72;
  const ix = (v) => Math.floor((v / (2 * EXT) + 0.5) * N), at = (i) => ((i + 0.5) / N - 0.5) * 2 * EXT;
  for (const s of S.stars) {
    const R = s.R + diag;
    for (let j = Math.max(0, ix(s.p[1] - R)); j <= Math.min(N - 1, ix(s.p[1] + R)); j++) for (let i = Math.max(0, ix(s.p[0] - R)); i <= Math.min(N - 1, ix(s.p[0] + R)); i++) {
      const d = Math.hypot(at(i) - s.p[0], at(j) - s.p[1]) - s.R, o = j * N + i;
      if (d > diag || d > best[o]) continue;
      best[o] = d; A[o * 4] = s.p[0]; A[o * 4 + 1] = s.p[1]; A[o * 4 + 2] = s.r; A[o * 4 + 3] = s.code;
    }
  }
  best.fill(1e9);
  for (const [da, db] of S.lines) {
    const a = toP(da), b = toP(db), R = 0.006 + diag, ex = b[0] - a[0], ey = b[1] - a[1], ee = ex * ex + ey * ey || 1e-9;
    for (let j = Math.max(0, ix(Math.min(a[1], b[1]) - R)); j <= Math.min(N - 1, ix(Math.max(a[1], b[1]) + R)); j++) for (let i = Math.max(0, ix(Math.min(a[0], b[0]) - R)); i <= Math.min(N - 1, ix(Math.max(a[0], b[0]) + R)); i++) {
      const x = at(i) - a[0], y = at(j) - a[1], t = Math.min(1, Math.max(0, (x * ex + y * ey) / ee)), d = Math.hypot(x - ex * t, y - ey * t), o = j * N + i;
      if (d > R || d > best[o]) continue;
      best[o] = d; B[o * 4] = a[0]; B[o * 4 + 1] = a[1]; B[o * 4 + 2] = b[0]; B[o * 4 + 3] = b[1];
    }
  }
  const tex = (data) => g.texture({ w: N, h: N, format: 'rgba32f', data, filter: 'nearest', wrap: 'clamp' });
  return { stars: tex(A), stitch: tex(B), count: S.stars.length };
}
WB.skyStars = { N, EXT, E1, E2, NB, FIG, river, build, bake };
})(typeof globalThis !== 'undefined' ? globalThis : this);
