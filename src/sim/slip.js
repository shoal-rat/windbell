/* WB.slip — she passes round what stands, never through it. [orch] 8s (docs/api/sim.md §slip). Pure.
   Gate posts, stone lanterns, shrines, huts, parasols and trunks have no solids: a wall there would only stop the flight dead.
   So the way bends instead. For what lies on her line within SEE seconds, her line is led past its edge, a little every step; the beams of a gate
   lift her over or press her under, whichever is nearer; what she touches all the same she slides along; on a broad top (the roof of a shrine or a
   hut, a parasol) she stands. Shop counters are not in it yet: a row of them pushes both ways. The heading, the speed and what the player holds stay as they are.
   Not on a lane, not in a duel (an arena is clear by rule), not while she sits.
   A: step(s, ox, oy, oz, dt) after the frame's move (from o to s.p.pos) → true when it moved her · things() → {n, d} (NF numbers each) · at(x, z, f) */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {}, W = WB.world;
const H0 = 0.92, H1 = 0.82, HALF = 0.42;      // her feet below and her hat above p.pos, half her width
const SEE = 0.45, LAT = 16, CELL = 16, NF = 8, SLOW = 24, BROAD = 0.6;
/** Half the width and the top of a thing at scale 1. */
const POST = { lantern: [0.44, 2.3], mtoro: [0.46, 2.4], stele: [0.6, 1.9], shrine: [1.5, 3.2], hut: [2.1, 4.7], pagoda: [2.2, 9], post: [0.14, 2.6], icecrystal: [0.6, 2.6],
  saltrock: [0.7, 1.8], westlamppost: [0.16, 3.6], westlpole: [0.16, 5], mlamp: [0.3, 1.6] };
const GATE = { torii: [0.3, 1.8, 3.05, 4.62, 2.84], storii: [0.34, 1.7, 3.2, 4.8, 2.7] };   // a post, where it stands beside the middle, the beams from … to, half their length
const TRUNK = /tree|pine|maple|cedar|fir|ginkgo|birch|willow|cherry|sakura|plum|osmanthus|cassia|peach|camphor/;
let T = null, seen = null, tick = 1;
const wood = new Map();                       // cell → [x, z, r, y0, y1 …] of its trunks (looked up when she comes slowly)

function build() {
  const d = [], cells = new Map();
  const put = (kind, x, z, r, y0, y1, ax = 0, az = 0) => {
    const i = d.length / NF, m = r + 2; d.push(kind, x, z, r, y0, y1, ax, az);
    for (let cx = Math.floor((x - m) / CELL); cx <= Math.floor((x + m) / CELL); cx++) for (let cz = Math.floor((z - m) / CELL); cz <= Math.floor((z + m) / CELL); cz++) { const k = cx * 65536 + cz; let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(i); }
  };
  for (const isl of W.islands) for (const p of W.props(isl)) {
    const k = p.s || 1, b = POST[p.kind], g = GATE[p.kind], y = p.y === undefined ? 0 : p.y, c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0);
    if (b) put(0, p.x, p.z, b[0] * k, y - 0.6, y + b[1] * k);
    else if (g) { for (const e of [g[1] * k, -g[1] * k]) put(0, p.x + c * e, p.z - sn * e, g[0] * k, y - 0.6, y + g[3] * k); put(1, p.x, p.z, g[4] * k, y + g[2] * k, y + g[3] * k, c, -sn); }
  }
  if (WB.touch && WB.touch.seats) for (const q of WB.touch.seats()) {   // a seat's parasol: the pole behind her left shoulder, the paper over it
    if (q.y < -900) continue; const c = Math.cos(q.yaw), sn = Math.sin(q.yaw), at = (x, z) => [q.x + c * x + sn * z, q.z - sn * x + c * z];
    const a = at(-0.98, -0.62), b = at(-0.64, -0.40); put(0, a[0], a[1], 0.07, q.y - 0.3, q.y + 1.9); put(0, b[0], b[1], 1.3, q.y + 1.92, q.y + 2.46);
  }
  T = { n: d.length / NF, d: Float64Array.from(d), cells }; seen = new Int32Array(T.n);
}
const things = () => { if (!T) build(); return T; };
/** Every thing whose cell holds (x, z). */
function at(x, z, f) { const c = things().cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)); if (c) for (const i of c) f(i, T.d, i * NF); }
function trunks(x, y, z) {
  const k = Math.floor(x / CELL) * 65536 + Math.floor(z / CELL); let L = wood.get(k); if (L) return L;
  const g = W.surface(x, z, y + 3); if (!g || !g.island) return null;
  if (wood.size > 400) wood.clear();
  wood.set(k, L = []); const x0 = Math.floor(x / CELL) * CELL, z0 = Math.floor(z / CELL) * CELL;
  for (const f of W.flora(g.island, x0 - 1, z0 - 1, x0 + CELL + 1, z0 + CELL + 1)) if (TRUNK.test(f.kind)) L.push(f.x, f.z, 0.24 * f.s, f.y - 0.5, f.y + 3.2 * f.s);
  return L;
}

let moved = false;
/** One upright thing: led past, stood on, or slid along. m = the length of this frame's way (what was passed in it is still answered). */
function post(p, x, z, r, y0, y1, ux, uz, v, m, dt, i) {
  const P = p.pos, rx = x - P.x, rz = z - P.z, R = r + HALF, along = rx * ux + rz * uz, side = rx * uz - rz * ux;
  if (v > 0.5 && along > -m && along < v * SEE + R && Math.abs(side) < R) {
    const t = Math.max(0, along - R * 0.6) / v, y = P.y + p.vel.y * t;
    if (y - H0 < y1 && y + H1 > y0) {
      if (r > BROAD && y - H0 > y1 - 0.8) { P.y += (y1 + H0 - y) * Math.min(1, dt / Math.max(t, dt)); moved = true; return; }
      const need = R - Math.abs(side), w = Math.min(need, Math.max(need * dt / Math.max(t, dt), 0), along > R ? LAT * dt : need), sg = side > 1e-3 ? -1 : side < -1e-3 ? 1 : i & 1 ? 1 : -1;
      P.x += uz * sg * w; P.z -= ux * sg * w; moved = true;
    }
  }
  const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz);
  if (d < R && P.y - H0 < y1 && P.y + H1 > y0) {
    if (r > BROAD && P.y - H0 > y1 - 0.8) { P.y = y1 + H0; if (p.vel.y < 0) p.vel.y = 0; p.floor = true; moved = true; return; }
    const nx = d > 1e-4 ? dx / d : uz, nz = d > 1e-4 ? dz / d : -ux; P.x = x + nx * R; P.z = z + nz * R; moved = true;
    if (v < 8) { const vn = p.vel.x * nx + p.vel.z * nz; if (vn < 0) { p.vel.x -= nx * vn; p.vel.z -= nz * vn; } }   // on foot: along it; in flight the way was bent already and the speed stays
  }
}
/** The beams of a gate, its middle at (x, z), lying along (ax, az): over or under, whichever is nearer. */
function beam(p, x, z, half, y0, y1, ax, az, dt) {
  const P = p.pos, rx = P.x - x, rz = P.z - z, across = rx * az - rz * ax, vn = p.vel.x * az - p.vel.z * ax;
  let t = 0; if (Math.abs(across) > 0.45) { if (Math.abs(vn) < 0.3) return; t = -across / vn; if (t < -dt || t > SEE) return; t = Math.max(0, t - 0.3 / Math.abs(vn)); }
  const u = rx * ax + rz * az + (p.vel.x * ax + p.vel.z * az) * t; if (Math.abs(u) > half + 0.3) return;
  const y = P.y + p.vel.y * t, lo = y0 - H1, hi = y1 + H0; if (y <= lo || y >= hi) return;
  const up = hi - y < y - lo, need = up ? hi - y : lo - y; P.y += need * Math.min(1, dt / Math.max(t, dt)); moved = true;
  if (t <= dt) { if (up && p.vel.y < 0) p.vel.y = 0; else if (!up && p.vel.y > 0) p.vel.y = 0; }
}
function step(s, ox, oy, oz, dt) {
  const p = s.p, P = p.pos; moved = false;
  if (p.lane || s.phase === 'fight' || dt <= 0 || (s.touch && s.touch.rest && s.touch.rest.on)) return false;
  if (!T) build();
  const v = Math.hypot(p.vel.x, p.vel.z), ux = v > 1e-3 ? p.vel.x / v : Math.sin(p.yaw), uz = v > 1e-3 ? p.vel.z / v : Math.cos(p.yaw), m = Math.min(2, Math.hypot(P.x - ox, P.z - oz)), far = v * SEE + 1; tick++;
  if (!(far < 2000 && m >= 0)) return false; // [bugs] a speed that is no number would walk the cells below for ever: the page would stand still for good
  for (let q = -m; ; q = Math.min(far, q + CELL * 0.5)) {
    const c = T.cells.get(Math.floor((P.x + ux * q) / CELL) * 65536 + Math.floor((P.z + uz * q) / CELL));
    if (c) for (let k = 0; k < c.length; k++) { const i = c[k]; if (seen[i] === tick) continue; seen[i] = tick; const o = i * NF, d = T.d;
      if (d[o + 5] < P.y - 40 || d[o + 4] > P.y + 40) continue;
      if (d[o] === 0) post(p, d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], ux, uz, v, m, dt, i); else beam(p, d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], d[o + 6], d[o + 7], dt); }
    if (q >= far) break;
  }
  if (v < SLOW) { const L = trunks(P.x, P.y, P.z); if (L) for (let i = 0; i < L.length; i += 5) post(p, L[i], L[i + 1], L[i + 2], L[i + 3], L[i + 4], ux, uz, v, m, dt, i / 5); }
  return moved;
}
WB.slip = { step, things, at, NF, HALF, H0, H1, _build: build };
})(typeof globalThis !== 'undefined' ? globalThis : this);
