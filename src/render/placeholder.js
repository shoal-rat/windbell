/* Stand-in render modules, one per slot, so the v0 loop is playable in 3D before round 2.
   Each registers with `fallback: true`: a real module for the same slot (sky, terrain, actors, fx)
   replaces it whenever it is added, before or after this file loads. Plain on purpose — do not polish.
   Also exports WB.placeholder geometry helpers (lathe, ellipsoid, merge, islandMeshJob, loftMesh). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, MT = WB.mat, MA = WB.math;
const TAU = Math.PI * 2;

// ================================================================== geometry helpers (CPU, MeshData)
/** Growable MeshData builder. */
function builder() {
  return { pos: [], nrm: [], col: [], idx: [],
    v(x, y, z, nx, ny, nz, r, g, b, a) { this.pos.push(x, y, z); this.nrm.push(nx, ny, nz); this.col.push(r, g, b, a); return this.pos.length / 3 - 1; },
    t(a, b, c) { this.idx.push(a, b, c); } };
}
/** Orient every triangle so its winding (CCW, right-handed cross) agrees with the vertex normals. */
function fixWinding(pos, nrm, idx) {
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const sx = nrm[a] + nrm[b] + nrm[c], sy = nrm[a + 1] + nrm[b + 1] + nrm[c + 1], sz = nrm[a + 2] + nrm[b + 2] + nrm[c + 2];
    if (nx * sx + ny * sy + nz * sz < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
}
function finish(B) {
  const pos = new Float32Array(B.pos), nrm = new Float32Array(B.nrm), col = new Float32Array(B.col), idx = new Uint32Array(B.idx);
  fixWinding(pos, nrm, idx);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { pos, nrm, col, idx, bounds: { min, max } };
}
/** Surface of revolution around +Y. prof: [[r, y], …] bottom → top. c: linear [r,g,b], ao 0..1. */
function lathe(B, prof, segs, c, ao, ox = 0, oy = 0, oz = 0) {
  const base = B.pos.length / 3;
  for (let i = 0; i < prof.length; i++) {
    const p0 = prof[Math.max(0, i - 1)], p1 = prof[Math.min(prof.length - 1, i + 1)];
    let dr = p1[0] - p0[0], dy = p1[1] - p0[1]; const l = Math.hypot(dr, dy) || 1; dr /= l; dy /= l;
    const nr = dy, ny = -dr;
    for (let j = 0; j <= segs; j++) {
      const a = j / segs * TAU, ca = Math.cos(a), sa = Math.sin(a);
      B.v(ox + prof[i][0] * ca, oy + prof[i][1], oz + prof[i][0] * sa, nr * ca, ny, nr * sa, c[0], c[1], c[2], ao);
    }
  }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < segs; j++) {
    const a = base + i * (segs + 1) + j, b = a + 1, d = a + segs + 1, e = d + 1;
    B.t(a, d, b); B.t(b, d, e);
  }
}
/** Ellipsoid centred at (ox,oy,oz). */
function ellipsoid(B, rx, ry, rz, ox, oy, oz, c, ao, segs = 18, rings = 12) {
  const base = B.pos.length / 3;
  for (let i = 0; i <= rings; i++) {
    const th = i / rings * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let j = 0; j <= segs; j++) {
      const ph = j / segs * TAU, x = st * Math.cos(ph), y = -ct, z = st * Math.sin(ph);
      const nx = x / rx, ny = y / ry, nz = z / rz, l = Math.hypot(nx, ny, nz) || 1;
      B.v(ox + x * rx, oy + y * ry, oz + z * rz, nx / l, ny / l, nz / l, c[0], c[1], c[2], ao * (0.8 + 0.2 * (1 - ct) / 2 + 0.0));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = base + i * (segs + 1) + j, b = a + 1, d = a + segs + 1, e = d + 1;
    B.t(a, d, b); B.t(b, d, e);
  }
}
const lin = (hex) => MA.srgb(hex);

// ------------------------------------------------------------------ island mesh (polar grid, built in steps)
const COVER = {
  grassD: lin('#1f3b3a'), grassL: lin('#4f8f79'), rockD: lin('#2f3346'), rockL: lin('#7c7f95'),
  path: lin('#8b8170'), moss: lin('#3d5a3c'), sand: lin('#a39a80'), snow: lin('#dfe6f2'), water: lin('#2b3d5e'),
};
/**
 * Returns a job: job.step(deadlineMs) → true when done; job.mesh → MeshData (top + underside, shared rim).
 * Vertex colour from W.cover, AO from height-field concavity (top) and depth (underside).
 */
function islandMeshJob(isl) {
  const W = WB.world, S = {}, C = {};
  const R0 = Math.max(isl.rx, isl.rz) * 1.4;
  const segs = Math.max(48, Math.min(220, Math.round(TAU * R0 / 2.6)));
  const rings = Math.max(16, Math.min(60, Math.round(R0 / 2)));
  const rim = new Float32Array(segs);
  const B = builder();
  const tops = [], bots = [];
  let stage = 0, ring = 0;
  const e = 1.2;
  const job = { isl, mesh: null, done: false };
  function rimAt(j) {
    const a = j / segs * TAU, ca = Math.cos(a), sa = Math.sin(a);
    let lo = 0, hi = R0;
    W.sample(isl, isl.x + ca * hi, isl.z + sa * hi, S);
    while (S.m >= 0 && hi < R0 * 4) { hi *= 1.3; W.sample(isl, isl.x + ca * hi, isl.z + sa * hi, S); }
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; W.sample(isl, isl.x + ca * m, isl.z + sa * m, S); if (S.m >= 0) lo = m; else hi = m; }
    return lo;
  }
  function vert(x, z, edge) {
    W.sample(isl, x, z, S);
    const top = edge ? isl.y + 0 : S.top, bot = edge ? isl.y : S.bot;
    const t = S.top, b = S.bot;
    W.sample(isl, x + e, z, S); const tx1 = S.m >= 0 ? S.top : isl.y, bx1 = S.m >= 0 ? S.bot : isl.y;
    W.sample(isl, x - e, z, S); const tx0 = S.m >= 0 ? S.top : isl.y, bx0 = S.m >= 0 ? S.bot : isl.y;
    W.sample(isl, x, z + e, S); const tz1 = S.m >= 0 ? S.top : isl.y, bz1 = S.m >= 0 ? S.bot : isl.y;
    W.sample(isl, x, z - e, S); const tz0 = S.m >= 0 ? S.top : isl.y, bz0 = S.m >= 0 ? S.bot : isl.y;
    // top
    let nx = -(tx1 - tx0) / (2 * e), ny = 1, nz = -(tz1 - tz0) / (2 * e), l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    const lap = (tx1 + tx0 + tz1 + tz0) * 0.25 - t;
    const aoT = Math.max(0.55, Math.min(1, 1 - Math.max(0, lap) * 0.35)) * (edge ? 0.85 : 1);
    W.cover(isl, x, z, C);
    const n1 = 0.5 + 0.5 * MA.fbm2(x * 0.045, z * 0.045, 3, 2, 0.5, isl.seed + 3), n2 = 0.5 + 0.5 * MA.noise2(x * 0.21, z * 0.21, isl.seed + 9);
    const slope = 1 - ny;
    const rockW = Math.min(1, C.rock + Math.max(0, slope - 0.35) * 2);
    let r = 0, g = 0, b2 = 0, wsum = 0;
    const add = (w, c) => { if (w <= 0) return; r += c[0] * w; g += c[1] * w; b2 += c[2] * w; wsum += w; };
    const gk = Math.min(1, n1 * 0.9 + n2 * 0.25);
    add(C.grass * (1 - rockW), [COVER.grassD[0] + (COVER.grassL[0] - COVER.grassD[0]) * gk, COVER.grassD[1] + (COVER.grassL[1] - COVER.grassD[1]) * gk, COVER.grassD[2] + (COVER.grassL[2] - COVER.grassD[2]) * gk]);
    const rk = 0.35 + 0.5 * n2;
    add(rockW, [COVER.rockD[0] + (COVER.rockL[0] - COVER.rockD[0]) * rk, COVER.rockD[1] + (COVER.rockL[1] - COVER.rockD[1]) * rk, COVER.rockD[2] + (COVER.rockL[2] - COVER.rockD[2]) * rk]);
    add(C.path, COVER.path); add(C.moss, COVER.moss); add(C.sand, COVER.sand); add(C.snow, COVER.snow); add(C.water, COVER.water);
    if (wsum <= 0) { r = COVER.grassD[0]; g = COVER.grassD[1]; b2 = COVER.grassD[2]; wsum = 1; }
    tops.push(B.v(x, top, z, nx, ny, nz, r / wsum, g / wsum, b2 / wsum, aoT));
    // underside: strata bands, darker with depth
    let ux = (bx1 - bx0) / (2 * e), uy = -1, uz = (bz1 - bz0) / (2 * e); l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    const depth01 = Math.min(1, (isl.y - b) / Math.max(1, isl.depth));
    const band = 0.5 + 0.5 * Math.sin(b * 0.55 + 3 * MA.noise2(x * 0.05, z * 0.05, isl.seed + 17));
    const k = 0.25 + 0.45 * band;
    const rc = COVER.rockD[0] + (COVER.rockL[0] - COVER.rockD[0]) * k, gc = COVER.rockD[1] + (COVER.rockL[1] - COVER.rockD[1]) * k, bc = COVER.rockD[2] + (COVER.rockL[2] - COVER.rockD[2]) * k;
    bots.push(B.v(x, bot, z, ux, uy, uz, rc, gc, bc, 0.95 - 0.4 * depth01));
  }
  job.step = (deadline) => {
    while (performance.now() < deadline) {
      if (stage === 0) { for (let j = 0; j < segs; j++) rim[j] = rimAt(j); stage = 1; continue; }
      if (stage === 1) {
        const t = ring / rings, f = 1 - Math.pow(1 - t, 1.6);
        for (let j = 0; j < segs; j++) {
          const a = j / segs * TAU, rr = rim[j] * (ring === rings ? 1 : f * 0.999);
          vert(isl.x + Math.cos(a) * rr, isl.z + Math.sin(a) * rr, ring === rings);
        }
        if (++ring > rings) stage = 2;
        continue;
      }
      if (stage === 2) {
        for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
          const j1 = (j + 1) % segs, a = i * segs + j, b = i * segs + j1, c = (i + 1) * segs + j, d = (i + 1) * segs + j1;
          B.t(tops[a], tops[c], tops[b]); B.t(tops[b], tops[c], tops[d]);
          B.t(bots[a], bots[b], bots[c]); B.t(bots[b], bots[d], bots[c]);
        }
        job.mesh = finish(B); job.done = true; return true;
      }
    }
    return false;
  };
  return job;
}
/** Tube mesh along W.loft(formation): rings around a Catmull-Rom path, capped. */
function loftMesh(f) {
  const L = WB.world.loft(f), P = L.path, B = builder();
  if (!P || P.length < 2) return null;
  let total = 0; for (let i = 1; i < P.length; i++) total += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z);
  const n = Math.max(6, Math.ceil(total / 2)), segs = 20;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n * (P.length - 1), k = Math.min(P.length - 2, Math.floor(u)), t = u - k;
    const p = MA.catmull(P[Math.max(0, k - 1)], P[k], P[k + 1], P[Math.min(P.length - 1, k + 2)], t);
    pts.push(p);
  }
  const rock = COVER.rockL, dark = COVER.rockD;
  let px = 1, py = 0, pz = 0; // previous normal for parallel transport
  const ringIdx = [];
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z; let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    // n = normalize(prev - t·(prev·t)); bin = t × n
    const d = px * tx + py * ty + pz * tz; let nx = px - tx * d, ny = py - ty * d, nz = pz - tz * d;
    l = Math.hypot(nx, ny, nz); if (l < 1e-4) { nx = Math.abs(ty) < 0.9 ? 0 : 1; ny = Math.abs(ty) < 0.9 ? 1 : 0; nz = 0; const d2 = nx * tx + ny * ty + nz * tz; nx -= tx * d2; ny -= ty * d2; nz -= tz * d2; l = Math.hypot(nx, ny, nz); }
    nx /= l; ny /= l; nz /= l; px = nx; py = ny; pz = nz;
    const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
    const row = [];
    for (let j = 0; j <= segs; j++) {
      const ang = j / segs * TAU, ca = Math.cos(ang), sa = Math.sin(ang);
      const r = L.radius(i / n, ang);
      const ox = nx * ca + bx * sa, oy = ny * ca + by * sa, oz = nz * ca + bz * sa;
      const p = pts[i], k = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(p.y * 0.5 + ang * 2));
      row.push(B.v(p.x + ox * r, p.y + oy * r, p.z + oz * r, ox, oy, oz, dark[0] + (rock[0] - dark[0]) * k, dark[1] + (rock[1] - dark[1]) * k, dark[2] + (rock[2] - dark[2]) * k, 0.9));
    }
    ringIdx.push(row);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < segs; j++) {
    const a = ringIdx[i][j], b = ringIdx[i][j + 1], c = ringIdx[i + 1][j], d = ringIdx[i + 1][j + 1];
    B.t(a, c, b); B.t(b, c, d);
  }
  for (const [i, s] of [[0, -1], [n, 1]]) {
    const p = pts[i], q = pts[i === 0 ? 1 : n - 1];
    let tx = (p.x - q.x) * 1, ty = p.y - q.y, tz = p.z - q.z; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    const cIdx = B.v(p.x, p.y, p.z, tx, ty, tz, dark[0], dark[1], dark[2], 0.8);
    const row = ringIdx[i];
    // cap ring vertices with the cap normal (separate verts → crisp edge)
    const capRow = row.map((vi) => B.v(B.pos[vi * 3], B.pos[vi * 3 + 1], B.pos[vi * 3 + 2], tx, ty, tz, dark[0], dark[1], dark[2], 0.8));
    for (let j = 0; j < segs; j++) B.t(cIdx, capRow[j], capRow[j + 1]);
    void s;
  }
  return finish(B);
}

// ================================================================== sky
const SKY_FS = `
#include <frame>
#include <noise>
#include <fog>
in vec2 vUv;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uBelow;
out vec4 oColor;
void main() {
  vec3 rd = wbViewRay(vUv);
  float h = rd.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
  col = mix(col, uBelow, smoothstep(0.0, -0.3, h));
  // stars
  vec3 sp = rd * 140.0, cell = floor(sp), hsh = wbHash33(cell);
  vec3 sc = cell + 0.15 + 0.7 * hsh;
  float sd = length(sp - sc);
  float star = step(0.93, wbHash13(cell + 7.0)) * smoothstep(0.22, 0.0, sd);
  float tw = 0.6 + 0.4 * sin(uTime.x * (1.5 + 3.0 * hsh.y) + hsh.z * 40.0);
  float bright = mix(0.35, 3.2, pow(hsh.x, 6.0));
  col += vec3(0.85, 0.9, 1.0) * star * tw * bright * smoothstep(-0.02, 0.18, h);
  // moon: halo + disc with limb darkening and soft maria
  vec3 L = uMoonDir.xyz;
  float ang = acos(clamp(dot(rd, L), -1.0, 1.0)), R = uMoonDir.w;
  col *= 1.0 - 0.85 * smoothstep(R * 3.0, R, ang);
  col += uMoonColor.rgb * (0.05 * exp(-ang * 2.5) + 0.16 * exp(-ang * 9.0) + 0.55 * exp(-max(ang - R, 0.0) * 40.0) * step(R, ang));
  if (ang < R * 1.02) {
    vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), L)), mu = cross(L, mr);
    vec2 q = vec2(dot(rd, mr), dot(rd, mu)) / sin(R);
    float r2 = dot(q, q), limb = sqrt(max(0.0, 1.0 - r2));
    float maria = wbFbm3(vec3(q * 2.6, 3.1), 4);
    vec3 disc = vec3(1.0, 0.97, 0.9) * 7.0 * (0.62 + 0.38 * limb) * (1.0 - 0.28 * smoothstep(0.45, 0.62, maria));
    col = mix(col, disc, smoothstep(R * 1.02, R * 0.985, ang));
  }
  // horizon haze matches the fog so far islands melt into the sky
  col = mix(col, wbFogColor(rd), 0.85 * (1.0 - smoothstep(0.0, 0.22, abs(h + 0.02))));
  oColor = vec4(col, 1.0);
}`;
function skyModule() {
  let g = null, P = null;
  const zen = lin('#0b1026'), hor = lin('#3a3f66').map((x) => x * 0.8), below = lin('#3b3a63').map((x) => x * 0.35);
  return {
    name: 'placeholder.sky', slot: 'sky', fallback: true,
    init(gg) {
      g = gg; P = g.program('ph.sky', WB.glsl.fullscreenVS, SKY_FS, { defines: { WB_FAR: true } });
      P.set('uZenith', zen); P.set('uHorizon', hor); P.set('uBelow', below);
      V.setEnv((env, frame) => { V.defaultEnv(env); void frame; });
    },
    sky() { P.use(); g.fullscreen(); },
    dispose() { V.setEnv(null); },
  };
}

// ================================================================== terrain
function terrainModule() {
  let g = null;
  const items = []; // {mesh, bounds, key}
  const jobs = [];
  const queued = new Set();
  const M4 = MT.mat4();
  function scan() {
    const W = WB.world;
    for (const isl of W.islands) if (!queued.has(isl)) { queued.add(isl); jobs.push(islandMeshJob(isl)); }
    for (const f of W.formations) if (!queued.has(f)) { queued.add(f); jobs.push({ formation: f, step() { this.mesh = loftMesh(f); this.done = true; return true; } }); }
  }
  function draw(P, pass) {
    P.set('uModel', M4); P.set('uTint', ONE_TINT);
    for (let i = 0; i < items.length; i++) {
      const b = items[i].mesh.bounds;
      if (b && !pass.cullBox(b.min[0], b.min[1], b.min[2], b.max[0], b.max[1], b.max[2])) continue;
      items[i].mesh.draw();
    }
  }
  return {
    name: 'placeholder.terrain', slot: 'terrain', fallback: true,
    init(gg) { g = gg; items.length = 0; jobs.length = 0; queued.clear(); scan(); }, // also re-run after context loss
    update(frame) {
      if (WB.world.islands.length + WB.world.formations.length > queued.size) scan();
      if (!jobs.length) return;
      // nearest first
      const ex = frame.eye[0], ez = frame.eye[2];
      let bi = 0, bd = Infinity;
      for (let i = 0; i < jobs.length; i++) { const o = jobs[i].isl || (jobs[i].formation.path[0]); const d = Math.hypot(o.x - ex, o.z - ez); if (d < bd) { bd = d; bi = i; } }
      const deadline = performance.now() + frame.q.buildMs;
      while (jobs.length && performance.now() < deadline) {
        const j = jobs[bi];
        if (j.step(deadline)) {
          jobs.splice(bi, 1); bi = 0;
          if (j.mesh) items.push({ mesh: g.mesh(j.mesh) });
        }
      }
      frame.busy(jobs.length);
    },
    shadow(pass) { draw(V.standard({ shadow: true }), pass); },
    opaque(pass) { draw(V.standard(), pass); },
    dispose() { for (const it of items) it.mesh.dispose(); items.length = 0; },
  };
}
const ONE_TINT = new Float32Array([1, 1, 1, 0]);

// ================================================================== actors
function figureMesh(boss) {
  const B = builder();
  // Stand-ins for the two original characters (docs/DESIGN.md §4.10) until the actors module arrives:
  // 旅人 — indigo travel clothes, wide straw hat, teal scarf, a walking staff with a small wind bell;
  // 弦月 — night-blue watch coat with a moon-white hem, long silver hair, a paper lantern on a pole.
  const robe = lin(boss ? '#1e2a4a' : '#2f3e6b'), accent = lin(boss ? '#2b3a63' : '#3d4f86'), skin = lin(boss ? '#fcdbcf' : '#f6cbbd');
  const hair = lin(boss ? '#dfe4f5' : '#29243a'), trim = lin(boss ? '#e8ecff' : '#d9d2c0'), wood = lin('#6b5a4a'), teal = lin('#7dffe0');
  lathe(B, [[0.02, -1.0], [0.56, -0.98], [0.52, -0.7], [0.4, -0.3], [0.27, 0.05], [0.2, 0.22], [0.12, 0.3]], 20, robe, 0.9);
  lathe(B, [[0.57, -1.0], [0.6, -0.92], [0.57, -0.86]], 20, trim, 0.85);
  ellipsoid(B, 0.23, 0.24, 0.23, 0, 0.5, 0.0, skin, 1);
  ellipsoid(B, 0.27, 0.26, 0.25, 0, 0.55, -0.07, hair, 0.8);
  ellipsoid(B, boss ? 0.14 : 0.12, boss ? 0.62 : 0.34, 0.1, 0, boss ? 0.02 : 0.26, -0.22, hair, 0.75); // hair fall at the back
  ellipsoid(B, 0.1, 0.26, 0.1, 0.33, -0.02, 0.02, accent, 0.9); // sleeves
  ellipsoid(B, 0.1, 0.26, 0.1, -0.33, -0.02, 0.02, accent, 0.9);
  if (boss) {
    ellipsoid(B, 0.025, 0.78, 0.025, 0.52, 0.1, 0.12, wood, 0.9);          // lantern pole
    ellipsoid(B, 0.17, 0.21, 0.17, 0.52, 0.98, 0.12, lin('#ffb86b'), 1);   // paper lantern
    ellipsoid(B, 0.21, 0.035, 0.21, 0, 0.3, 0, trim, 0.9);                 // moon-white collar
  } else {
    lathe(B, [[0.03, 0.7], [0.66, 0.6], [0.68, 0.63], [0.36, 0.78], [0.0, 0.9]], 22, lin('#d8c48a'), 0.95); // wide straw hat
    ellipsoid(B, 0.2, 0.07, 0.2, 0, 0.3, 0, teal, 0.9);                    // scarf
    ellipsoid(B, 0.06, 0.05, 0.42, 0.09, 0.28, -0.46, teal, 0.9);          // scarf tail
    ellipsoid(B, 0.03, 0.72, 0.03, 0.22, 0.08, -0.24, wood, 0.9);          // staff on the back
    ellipsoid(B, 0.06, 0.07, 0.06, 0.22, 0.86, -0.24, teal, 1);            // its small wind bell
  }
  return finish(B);
}
function actorsModule() {
  let g = null, player = null, boss = null;
  const M = MT.mat4(), tint = new Float32Array(4), emis = new Float32Array(3);
  const boss3 = { x: 0, y: 0, z: 0 };
  function bossPose(frame) {
    const s = frame.sim; if (!s) return null;
    if (s.boss && s.phase !== 'win') { boss3.x = s.boss.pos.x; boss3.y = s.boss.pos.y; boss3.z = s.boss.pos.z; return boss3; }
    if (s.phase === 'explore') {
      const gt = WB.world.gates[0]; if (!gt) return null;
      boss3.x = gt.spawn.x; boss3.y = gt.spawn.y + Math.sin(frame.clock * 1.3) * 0.6; boss3.z = gt.spawn.z; return boss3;
    }
    return null;
  }
  function drawAll(P, frame, pass) {
    const s = frame.sim; if (!s) return;
    const p = s.p;
    const blink = p.inv > 0 && Math.floor(frame.clock * 22) % 2 === 0;
    if (!blink && pass.cullSphere(p.pos.x, p.pos.y, p.pos.z, 2)) {
      const sp = Math.hypot(p.vel.x, p.vel.z);
      MT.identity(M); MT.translate(M, M, p.pos.x, p.pos.y + Math.sin(frame.clock * 2.2) * 0.08, p.pos.z);
      MT.rotateY(M, M, p.yaw); MT.rotateX(M, M, Math.min(0.5, sp * 0.012));
      P.set('uModel', M); tint[0] = tint[1] = tint[2] = 1; tint[3] = 0; P.set('uTint', tint); emis.fill(0); P.set('uEmissive', emis);
      player.draw();
    }
    const b = bossPose(frame);
    if (b && pass.cullSphere(b.x, b.y, b.z, 4)) {
      const yaw = Math.atan2(p.pos.x - b.x, p.pos.z - b.z);
      MT.identity(M); MT.translate(M, M, b.x, b.y, b.z); MT.rotateY(M, M, yaw); MT.scale(M, M, 1.7, 1.7, 1.7);
      P.set('uModel', M);
      const hit = s.boss && s.boss.hit > 0;
      tint[0] = tint[1] = tint[2] = 1; tint[3] = hit ? 2.5 : 0.05; P.set('uTint', tint);
      emis[0] = 0.05; emis[1] = 0.04; emis[2] = 0.03; P.set('uEmissive', emis);
      boss.draw();
      emis.fill(0); P.set('uEmissive', emis);
    }
  }
  let lastFrame = null;
  return {
    name: 'placeholder.actors', slot: 'actors', fallback: true,
    init(gg) { g = gg; player = g.mesh(figureMesh(false)); boss = g.mesh(figureMesh(true)); },
    update(frame) {
      lastFrame = frame;
      const b = bossPose(frame);
      if (b) frame.addLight(b.x, b.y + 1, b.z, 2.0, 1.25, 0.6, 22); // her lantern
    },
    shadow(pass) { drawAll(V.standard({ shadow: true }), lastFrame, pass); },
    opaque(pass) { drawAll(V.standard(), lastFrame, pass); },
    dispose() { player.dispose(); boss.dispose(); },
  };
}

// ================================================================== fx (bullets, rings, beams, bells, markers, lanes)
const SPRITE_VS = `
#include <frame>
layout(location=0) in vec3 aPos;      // quad corner (-1..1, -1..1, 0)
layout(location=4) in vec4 aPR;       // xyz centre, w radius (m)
layout(location=5) in vec4 aColor;    // rgb linear, a opacity
layout(location=6) in vec4 aPar;      // x shape (0 orb 1 ring 2 glow 3 diamond 4 flat ring), y intensity, z min radius px, w thickness
out vec2 vQ; out vec4 vColor; out vec4 vPar; out float vDist; out float vRad;
void main() {
  float shape = aPar.x;
  float halo = shape < 0.5 ? 1.8 : 1.0;
  vec4 cv = uView * vec4(aPR.xyz, 1.0);
  float dist = max(-cv.z, 0.1);
  float pxPerM = uScreen.y * uProj[1][1] * 0.5 / dist;
  float r = max(aPR.w, aPar.z / pxPerM) * halo;
  vQ = aPos.xy; vColor = aColor; vPar = aPar; vDist = dist; vRad = r;
  if (shape > 3.5) {
    vec3 wp = aPR.xyz + vec3(aPos.x * r, 0.0, aPos.y * r);
    vec4 v2 = uView * vec4(wp, 1.0); vDist = max(-v2.z, 0.1);
    gl_Position = uPassViewProj * vec4(wp, 1.0);
  } else {
    cv.xy += aPos.xy * r;
    gl_Position = uProj * cv;
  }
}`;
const SPRITE_FS = `
#include <frame>
#include <depth>
#include <textures>
in vec2 vQ; in vec4 vColor; in vec4 vPar; in float vDist; in float vRad;
out vec4 oColor;
void main() {
  float d = length(vQ), shape = vPar.x, I = vPar.y;
  float scene = wbLinearDepth(texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r);
  float soft = clamp((scene - vDist) / max(vRad * 0.6, 0.3), 0.0, 1.0);
  vec3 c = vColor.rgb; float a = 0.0; vec3 o = vec3(0.0);
  if (shape < 0.5) {            // bullet orb: dark outline, coloured body, hot core, halo
    float b = 1.0 / 1.8;
    float body = smoothstep(b, b * 0.9, d);
    float rim = smoothstep(b * 1.22, b * 1.08, d) * (1.0 - body);
    float core = smoothstep(b * 0.55, 0.0, d - b * 0.12 * 0.0);
    float glow = exp(-max(d - b, 0.0) * 9.0) * (1.0 - body) * step(d, 1.0);
    o = c * body * 1.6 + mix(c, vec3(1.0), 0.75) * core * I + c * glow * 0.55;
    a = body * 0.95 + rim * 0.7;
  } else if (shape < 1.5) {     // camera-facing ring
    float w = max(vPar.w, 0.04);
    float ring = smoothstep(w, 0.0, abs(d - 0.86));
    o = c * ring * I; a = ring * 0.25;
  } else if (shape < 2.5) {     // soft glow dot
    o = c * exp(-d * d * 7.0) * I;
  } else if (shape < 3.5) {     // diamond marker
    float m = abs(vQ.x) * 1.3 + abs(vQ.y);
    float body = smoothstep(0.72, 0.62, m);
    o = c * body * I + c * exp(-m * 4.0) * 0.3 * I; a = body * 0.5;
  } else {                      // ring lying flat in XZ
    float w = max(vPar.w, 0.02);
    float ring = smoothstep(w, 0.0, abs(d - 0.9));
    o = c * ring * I; a = ring * 0.2;
  }
  float k = vColor.a * soft;
  if (k * (dot(o, vec3(1.0)) + a) < 0.002) discard;
  oColor = vec4(o * k, a * k);
}`;
const BEAM_VS = `
#include <frame>
layout(location=0) in vec3 aPos;      // x 0..1 along, y -1..1 across
layout(location=4) in vec4 aA;        // xyz start, w width (m)
layout(location=5) in vec4 aB;        // xyz end, w min width (px)
layout(location=6) in vec4 aColor;    // rgb, a opacity
layout(location=7) in vec4 aPar;      // x style (0 glow, 1 dashed), y intensity, z dash phase, w dash length (m)
out vec2 vQ; out vec4 vColor; out vec4 vPar; out float vDist; out float vLen; out float vW;
void main() {
  vec3 A = (uView * vec4(aA.xyz, 1.0)).xyz, B = (uView * vec4(aB.xyz, 1.0)).xyz;
  float n = -uCamPos.w;
  float len = length(aB.xyz - aA.xyz);
  float t0 = 0.0, t1 = 1.0;
  if (A.z > n && B.z > n) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (A.z > n) t0 = (n - A.z) / (B.z - A.z);
  if (B.z > n) t1 = (n - A.z) / (B.z - A.z);
  vec3 P0 = mix(A, B, t0), P1 = mix(A, B, t1);
  float t = mix(t0, t1, aPos.x);
  vec3 P = mix(P0, P1, aPos.x);
  vec2 dir = P1.xy / -P1.z - P0.xy / -P0.z;
  dir = length(dir) > 1e-6 ? normalize(dir) : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float dist = max(-P.z, 0.1);
  float pxPerM = uScreen.y * uProj[1][1] * 0.5 / dist;
  float w = max(aA.w, aB.w / pxPerM);
  P.xy += perp * aPos.y * w;
  vQ = vec2(t * len, aPos.y); vColor = aColor; vPar = aPar; vDist = dist; vLen = len; vW = w;
  gl_Position = uProj * vec4(P, 1.0);
}`;
const BEAM_FS = `
#include <frame>
#include <depth>
#include <textures>
in vec2 vQ; in vec4 vColor; in vec4 vPar; in float vDist; in float vLen; in float vW;
out vec4 oColor;
void main() {
  float across = exp(-vQ.y * vQ.y * 3.5);
  float core = exp(-vQ.y * vQ.y * 30.0);
  float dash = 1.0;
  if (vPar.x > 0.5) dash = step(0.5, fract((vQ.x - vPar.z) / max(vPar.w, 0.1)));
  float scene = wbLinearDepth(texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r);
  float soft = clamp((scene - vDist) / max(vW, 0.3), 0.0, 1.0);
  float k = vColor.a * dash * soft;
  vec3 o = (vColor.rgb * across + mix(vColor.rgb, vec3(1.0), 0.6) * core) * vPar.y * k;
  oColor = vec4(o, across * 0.15 * k);
}`;
const QUAD = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), bounds: { min: [-1, -1, 0], max: [1, 1, 0] } };
const STRIP = { pos: new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), bounds: { min: [0, -1, 0], max: [1, 1, 0] } };

function bellMesh() {
  const B = builder();
  const bronze = [0.9, 0.9, 0.9];
  lathe(B, [[0.0, -0.95], [0.75, -0.95], [0.72, -0.8], [0.55, -0.5], [0.46, -0.05], [0.4, 0.25], [0.22, 0.42], [0.0, 0.46]], 20, bronze, 0.95);
  ellipsoid(B, 0.16, 0.16, 0.16, 0, -1.08, 0, bronze, 1, 10, 6);
  return finish(B);
}
function fxModule() {
  let g = null, sprP = null, beamP = null, quad = null, strip = null, sprI = null, beamI = null, bell = null;
  const MAXS = 4096, MAXB = 2048;
  const sd = new Float32Array(MAXS * 12), bd = new Float32Array(MAXB * 16);
  let ns = 0, nb = 0;
  const colors = new Map();
  const col = (hex) => { let c = colors.get(hex); if (!c) { c = MA.srgb(hex.slice(0, 7)); colors.set(hex, c); } return c; };
  const M = MT.mat4(), tint = new Float32Array(4), emis = new Float32Array(3);
  const LIT = lin('#82ffdb'), UNLIT = lin('#e4b4fa'), CYAN = lin('#7dffe0'), MARK = lin('#d6d3ee'), PINK = lin('#ff84be');
  const WARN = lin('#ff496c'), WARN2 = lin('#ffb4ba'), COL = lin('#79ffdf'), SHOT = lin('#fff3b6');
  function sprite(x, y, z, r, c, a, shape, I, minPx, thick) {
    if (ns >= MAXS) return;
    const o = ns++ * 12;
    sd[o] = x; sd[o + 1] = y; sd[o + 2] = z; sd[o + 3] = r;
    sd[o + 4] = c[0]; sd[o + 5] = c[1]; sd[o + 6] = c[2]; sd[o + 7] = a;
    sd[o + 8] = shape; sd[o + 9] = I; sd[o + 10] = minPx; sd[o + 11] = thick;
  }
  function beam(ax, ay, az, bx, by, bz, w, minPx, c, a, I, dashed, phase, dashLen) {
    if (nb >= MAXB) return;
    const o = nb++ * 16;
    bd[o] = ax; bd[o + 1] = ay; bd[o + 2] = az; bd[o + 3] = w; bd[o + 4] = bx; bd[o + 5] = by; bd[o + 6] = bz; bd[o + 7] = minPx;
    bd[o + 8] = c[0]; bd[o + 9] = c[1]; bd[o + 10] = c[2]; bd[o + 11] = a; bd[o + 12] = dashed ? 1 : 0; bd[o + 13] = I; bd[o + 14] = phase; bd[o + 15] = dashLen;
  }
  function flatRing(x, y, z, r, c, a, I, segs, w) {
    let px = x + r, pz = z;
    for (let i = 1; i <= segs; i++) { const t = i / segs * TAU, nx = x + Math.cos(t) * r, nz = z + Math.sin(t) * r; beam(px, y, pz, nx, y, nz, w, 1.2, c, a, I, false, 0, 1); px = nx; pz = nz; }
  }
  let lastFrame = null;
  function bellY(b, t) { return b.pos.y + Math.sin(t * 2 + b.pos.x) * 0.42; }
  function collect(frame) {
    ns = 0; nb = 0;
    const s = frame.sim; if (!s) return;
    const W = WB.world, t = frame.clock, fight = s.phase === 'fight', p = s.p;
    // bells: string, ring, column lanes in the final spell
    const armed = fight && s.boss && s.boss.spell === 2;
    for (const b of W.bells) {
      const lit = s.visited && s.visited.has(b.id), c = lit ? LIT : UNLIT, y = bellY(b, t);
      if (Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) > 900) continue;
      beam(b.pos.x, y + 6, b.pos.z, b.pos.x, y + 0.5, b.pos.z, 0.05, 1.0, c, 0.6, 0.8, false, 0, 1);
      sprite(b.pos.x, y - 0.8, b.pos.z, 2.35, c, 0.8, 4, lit ? 2.2 : 1.0, 2, 0.03);
      if (lit) sprite(b.pos.x, y - 0.6, b.pos.z, 3.2, c, 0.7, 2, 0.9, 3, 0);
      if (armed && lit && s.gate && s.gate.bells.indexOf(b.id) >= 0) {
        const y0 = Math.min(b.pos.y, s.gate.arena.y) - 30, y1 = b.pos.y + 60;
        for (let k = 0; k < 7; k++) flatRing(b.pos.x, y0 + (y1 - y0) * (k + 0.5) / 7 + Math.sin(t * 1.5 + k) * 0.6, b.pos.z, 6.5, COL, 0.55, 1.4, 28, 0.08);
        for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + t * 0.2, x = b.pos.x + 6.5 * Math.cos(a), z = b.pos.z + 6.5 * Math.sin(a); beam(x, y0, z, x, y1, z, 0.06, 1.0, COL, 0.35, 1.0, false, 0, 1); }
      }
    }
    // live wind lanes: flowing dotted ribbons
    for (const ln of W.lanes) {
      if (!(s.visited && s.visited.has(ln.a) && s.visited.has(ln.b))) continue;
      const pts = ln.pts; let acc = (t * 9) % 5;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        for (; acc < L; acc += 5) { const u = acc / L; sprite(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u, 0.55, CYAN, 0.9, 2, 2.2, 2, 0); }
        acc -= L;
      }
    }
    // path markers spawn → gate while exploring
    if (s.phase === 'explore' && W.gates[0]) {
      const a = W.spawn.pos, gt = W.gates[0].arena, dx = gt.x - a.x, dz = gt.z - a.z, L = Math.hypot(dx, dz);
      for (let d = 34, i = 0; d < L - 50; d += 16, i++) {
        const u = d / L, x = a.x + dx * u + Math.sin(i * 0.48) * 7, z = a.z + dz * u;
        const y = a.y + (gt.y + 4 - a.y) * u + 2 + Math.sin(i * 0.36 + t) * 1.2;
        sprite(x, y, z, 0.6, MARK, 0.8, 3, 1.1, 3, 0);
      }
    }
    // boss orbiting orbs
    const bp = s.boss && s.phase !== 'win' ? s.boss.pos : (s.phase === 'explore' && W.gates[0] ? W.gates[0].spawn : null);
    if (bp) for (let i = 0; i < 7; i++) {
      const a = i * TAU / 7 + t * 0.74;
      sprite(bp.x + Math.cos(a) * 2.7, bp.y + Math.sin(a * 2 + t) * 0.5 + 0.3, bp.z + Math.sin(a) * 2.7, 0.2, PINK, 1, 0, 2.5, 1.5, 0);
    }
    // spell-2 warning line
    if (s.warning) {
      const w = s.warning;
      beam(w.p.x, w.p.y, w.p.z, w.end.x, w.end.y, w.end.z, 1.6, 4, WARN, 0.5, 0.9, false, 0, 1);
      beam(w.p.x, w.p.y, w.p.z, w.end.x, w.end.y, w.end.z, 0.12, 1.5, WARN2, 1, 2.0, false, 0, 1);
    }
    // bullets and shots
    for (const e of s.enemy) sprite(e.p.x, e.p.y, e.p.z, e.r, col(e.color), 1, 0, 4.0, 2.2, 0);
    for (const f of s.friendly) sprite(f.p.x, f.p.y, f.p.z, 0.22, SHOT, 1, 0, 3.0, 1.3, 0);
    // effect rings
    for (const f of s.effects) {
      const k = f.life / f.max;
      sprite(f.p.x, f.p.y, f.p.z, Math.max(0.5, f.r * (1 - k)), col(f.color), k, 1, 2.2, 2, 0.05);
    }
  }
  function drawBells(P, frame, pass) {
    const s = frame && frame.sim; if (!s) return;
    for (const b of WB.world.bells) {
      const y = bellY(b, frame.clock);
      if (!pass.cullSphere(b.pos.x, y, b.pos.z, 1.5)) continue;
      const lit = s.visited && s.visited.has(b.id), c = lit ? LIT : UNLIT;
      MT.identity(M); MT.translate(M, M, b.pos.x, y, b.pos.z); MT.rotateY(M, M, frame.clock * 0.4);
      P.set('uModel', M);
      tint[0] = c[0]; tint[1] = c[1]; tint[2] = c[2]; tint[3] = lit ? 1.8 : 0.25; P.set('uTint', tint);
      b && bell.draw();
    }
  }
  return {
    name: 'placeholder.fx', slot: 'fx', fallback: true,
    init(gg) {
      g = gg;
      sprP = g.program('ph.sprite', SPRITE_VS, SPRITE_FS); beamP = g.program('ph.beam', BEAM_VS, BEAM_FS);
      sprI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], MAXS);
      beamI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }, { loc: 7, size: 4 }], MAXB);
      quad = g.mesh(QUAD, { instances: sprI }); strip = g.mesh(STRIP, { instances: beamI });
      bell = g.mesh(bellMesh());
    },
    update(frame) {
      lastFrame = frame;
      collect(frame);
      sprI.update(sd, ns); beamI.update(bd, nb);
      const s = frame.sim;
      if (s) for (const b of WB.world.bells) if (s.visited && s.visited.has(b.id)) frame.addLight(b.pos.x, bellY(b, frame.clock) - 1, b.pos.z, 0.5, 1.6, 1.3, 18);
    },
    shadow(pass) { const P = V.standard({ shadow: true }); drawBells(P, lastFrame, pass); },
    opaque(pass) {
      const P = V.standard(); drawBells(P, lastFrame, pass);
      emis.fill(0); P.set('uEmissive', emis); tint[0] = tint[1] = tint[2] = 1; tint[3] = 0; P.set('uTint', tint);
    },
    transparent() {
      if (nb) { beamP.use(); strip.draw(nb); }
      if (ns) { sprP.use(); quad.draw(ns); }
    },
    dispose() { quad.dispose(); strip.dispose(); sprI.dispose(); beamI.dispose(); bell.dispose(); },
  };
}

V.addModule(skyModule());
V.addModule(terrainModule());
V.addModule(actorsModule());
V.addModule(fxModule());

WB.placeholder = { builder, finish, fixWinding, lathe, ellipsoid, islandMeshJob, loftMesh, figureMesh };
})(typeof globalThis !== 'undefined' ? globalThis : this);
