/* WB.duelStage — the stage a keeper's rule bends (docs/DESIGN.md §5.6; API docs/api/duel.md §rules). Owner: hooks.
   One stage per duel, created by WB.duel.startDuel (s.duel.air · sight · bodies · links), plain numbers and typed arrays,
   nothing saved, nothing allocated per step:
     air     a push on the traveller (uniform + gust spheres), a factor on how fast the wind builds, calm zones where it
             cannot be ridden; light bullets drift with it (sim.js fly() reads airAt)
     sight   beyond `range` bullets and warnings fade out (e.vis 0…1); holes open it for a while (bell waves, the wake)
     bodies  spheres that stay in the arena: cover, bump, break; orbit a centre; carry a ring of hard bullets with a gap
     links   segments between bodies: wind breaks them, slow contact hurts; bullets can travel along them
   Pure, deterministic, DOM-free. WB.duel (src/sim/duel.js) calls these; keeper rules reach them through the ctx. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const CAP = { bodies: 64, links: 256, gusts: 16, calms: 8, holes: 16 };

// ------------------------------------------------------------------ air
function newAir() {
  const G = CAP.gusts, Cn = CAP.calms;
  return { on: false, x: 0, y: 0, z: 0, build: 1, drift: 1, n: 0, gx: new Float32Array(G), gy: new Float32Array(G), gz: new Float32Array(G), gr: new Float32Array(G),
    gvx: new Float32Array(G), gvy: new Float32Array(G), gvz: new Float32Array(G), calmN: 0, cx: new Float32Array(Cn), cz: new Float32Array(Cn), cr: new Float32Array(Cn) };
}
/** Air velocity at (x,y,z) → out {x, y, z, build, calm}. Gust k: sphere at g? radius gr, full inside 0.5·r, fading to 0 at r. */
function airAt(A, x, y, z, out) {
  let vx = A.x, vy = A.y, vz = A.z;
  for (let k = 0; k < A.n; k++) {
    const dx = x - A.gx[k], dy = y - A.gy[k], dz = z - A.gz[k], r = A.gr[k], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r) continue;
    const q = Math.sqrt(d2) / r, f = q < 0.5 ? 1 : 2 - 2 * q;
    vx += A.gvx[k] * f; vy += A.gvy[k] * f; vz += A.gvz[k] * f;
  }
  let calm = false;
  for (let k = 0; k < A.calmN; k++) { const dx = x - A.cx[k], dz = z - A.cz[k]; if (dx * dx + dz * dz < A.cr[k] * A.cr[k]) { calm = true; break; } }
  out.x = vx; out.y = vy; out.z = vz; out.build = A.build; out.calm = calm;
  return out;
}
function setGust(A, k, x, y, z, r, vx, vy, vz) {
  if (k < 0 || k >= CAP.gusts) return;
  A.gx[k] = x; A.gy[k] = y; A.gz[k] = z; A.gr[k] = r; A.gvx[k] = vx; A.gvy[k] = vy; A.gvz[k] = vz;
  if (k >= A.n) A.n = k + 1; A.on = true;
}
function setCalm(A, k, x, z, r) { if (k < 0 || k >= CAP.calms) return; A.cx[k] = x; A.cz[k] = z; A.cr[k] = r; if (k >= A.calmN) A.calmN = k + 1; A.on = true; }

// ------------------------------------------------------------------ sight
function newSight() { const H = CAP.holes; return { on: false, range: Infinity, soft: 10, n: 0, hx: new Float32Array(H), hy: new Float32Array(H), hz: new Float32Array(H), hr: new Float32Array(H), ht: new Float32Array(H) }; }
/** Open a hole of radius r at (x,y,z) for sec seconds (the oldest is replaced when all 16 are open). */
function openSight(V, x, y, z, r, sec) {
  let k = -1, low = Infinity;
  for (let i = 0; i < CAP.holes; i++) { if (V.ht[i] <= 0) { k = i; break; } if (V.ht[i] < low) { low = V.ht[i]; k = i; } }
  V.hx[k] = x; V.hy[k] = y; V.hz[k] = z; V.hr[k] = r; V.ht[k] = sec; if (k >= V.n) V.n = k + 1;
}
/** Visibility 0…1 of a point seen from (px,py,pz): 1 within range, fading over `soft` m; 1 inside an open hole (soft 4 m rim). */
function visAt(V, px, py, pz, x, y, z) {
  if (!V.on) return 1;
  const dx = x - px, dy = y - py, dz = z - pz, d2 = dx * dx + dy * dy + dz * dz;
  if (d2 <= V.range * V.range) return 1;
  const d = Math.sqrt(d2);
  let v = d >= V.range + V.soft ? 0 : 1 - (d - V.range) / V.soft;
  if (v >= 1) return 1;
  for (let k = 0; k < V.n; k++) {
    if (V.ht[k] <= 0) continue;
    const hx = x - V.hx[k], hy = y - V.hy[k], hz = z - V.hz[k], hd = Math.sqrt(hx * hx + hy * hy + hz * hz), r = V.hr[k];
    if (hd >= r + 4) continue;
    const h = (hd <= r ? 1 : 1 - (hd - r) / 4) * Math.min(1, V.ht[k] / 0.6); // a hole closes over its last 0.6 s
    if (h > v) { v = h; if (v >= 1) return 1; }
  }
  return v;
}

// ------------------------------------------------------------------ bodies
/** A body. Breakers (wave skim bomb shot): 0 nothing · 1 its ring breaks · 2 the body breaks. oc: −2 free · −1 the keeper · k body k. */
function newBody(i) {
  return { i, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 2, hp: 1, life: 1e9, age: 0, kind: 'ice', tag: 0, draw: true,
    cover: true, bump: true, harm: false, clone: false, wave: 2, skim: 2, bomb: 2, shot: 0, cool: 0,
    oc: -2, ocx: 0, ocy: 0, ocz: 0, orb: 0, oa: 0, ow: 0, oy: 0, ring: null, ringUp: false, ringDown: 0 };
}
const BODY_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'r', 'hp', 'life', 'kind', 'tag', 'draw', 'cover', 'bump', 'harm', 'clone', 'wave', 'skim', 'bomb', 'shot', 'oc', 'ocx', 'ocy', 'ocz', 'orb', 'oa', 'ow', 'oy', 'ring'];
function resetBody(b) { const z = newBody(b.i); for (const k in z) b[k] = z[k]; }

// ------------------------------------------------------------------ links
function newLink(i) { return { i, on: false, a: -1, b: -1, r: 0.6, kind: 'silk', tag: 0, harm: true }; }

// ------------------------------------------------------------------ the stage of one duel
function create() {
  const bodies = [], links = [];
  for (let i = 0; i < CAP.bodies; i++) bodies.push(newBody(i));
  for (let i = 0; i < CAP.links; i++) links.push(newLink(i));
  return { air: newAir(), sight: newSight(), bodies, nb: 0, links, nl: 0 };
}
/** Segment distance helper: closest point parameter of p on a→b. */
function segT(ax, ay, az, bx, by, bz, px, py, pz) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, l2 = ux * ux + uy * uy + uz * uz;
  if (l2 < 1e-9) return 0;
  const t = ((px - ax) * ux + (py - ay) * uy + (pz - az) * uz) / l2;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

WB.duelStage = { CAP, create, newAir, airAt, setGust, setCalm, newSight, openSight, visAt, newBody, resetBody, BODY_KEYS, newLink, segT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
