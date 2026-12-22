/* slot terrain — streamed islands and rock formations as a paper model (owner: terrain). API: docs/api/terrain.md.
   Far: every island has a small far mesh and every formation its one mesh (a pile of boards is cheap), merged into a few
   batches (1 km cells) that stay resident; a per-object fade table (RG8 texture) lets the batch hand each island over to its
   near pieces. Near: the whole island (mid) merged per 512 m cell, and 48 m tiles of its top at 2 LODs (1.5 / 3 m), built
   nearest-first on a frame budget (WB.terrainKit jobs), cross-faded with a blue-noise dither (no pops), LRU-evicted.
   Material: one shader for every piece (src/render/terrain-paper.js); shared lighting + fog. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view;

// ------------------------------------------------------------------ shader
const VS = `
#include <frame>
#include <palette>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec2 aUv;
uniform vec4 uFade;                 // x,y: blue-noise range shown [x,y) · z: 0 detail piece, 1 far batch, 2 mid batch
uniform highp sampler2D uFadeTex;   // per object id: R = f (near fade), G = g (detail fade)
out vec3 vR; out vec3 vP; centroid out vec3 vN; out vec4 vCov; out vec4 vX; centroid out vec4 vLit; centroid out float vPad; out float vQ; out float vWet;   // [near] vWet: metres above the pool beside it (detail pieces) · plain: vP vQ vCov vX feed derivatives · centroid: the rest
out vec3 vGa; out vec3 vGb; out vec3 vGc; out vec3 vGk; out vec3 vGq; out vec3 vGt;   // [paper] the region's sheets
flat out vec2 vRange; flat out vec2 vKR;
// fallen leaves per tree kind (terrain-mesh LITTER): 0 the place's dark sheet · maple · ginkgo · sakura · conifer · bamboo · birch · wisteria (src/gl/colour.js GROUND fall…)
const vec3 LIT[8] = vec3[8](vec3(0.0), ${['fallMaple', 'fallGinkgo', 'fallSakura', 'fallConifer', 'fallBamboo', 'fallBirch', 'fallWisteria'].map((k) => WB.colour.glsl(WB.colour.GROUND[k])).join(', ')});
void main() {
  vec2 range = uFade.xy;
  if (uFade.z > 0.5) {
    int id = int(aUv.y / 256.0);
    vec2 fg = texelFetch(uFadeTex, ivec2(id & 255, id >> 8), 0).rg;
    bool sp = wbShadowPass();
    if (uFade.z < 1.5) {                                   // far: [f, 1)
      if (fg.x >= (sp ? 0.5 : 0.996)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      range = vec2(fg.x, 1.0);
    } else {                                               // mid: [f·g, f) — the underside, which has no detail pieces: [0, f)
      // shadow: the near cascade takes detail pieces, the outer cascades take mid meshes for everything
      if (aUv.x < -10.5) fg.y = 0.0;
      bool off = sp ? (fg.x < 0.5 || (fg.y >= 0.5 && uPassInfo.y < 0.5)) : (fg.x * (1.0 - fg.y) <= 0.004);
      if (off) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      range = vec2(fg.x * fg.y, fg.x);
    }
  }
  vRange = range;
  // uv.x: tops = packed integer (sand 4 b · trodden 4 b · litter 4 b · litter colour 3 b · paddy 1 b); boards −1, steep ground −2, undersides −11 (terrain-mesh.js)
  float u = aUv.x, kind = 0.0, sand = 0.0, trod = 0.0, lit = 0.0, pad = 0.0; int hue = 0;
  if (u < -10.5) kind = 2.0; else if (u < -0.5) { kind = 1.0; hue = u < -1.5 ? 1 : 0; }   // hue 1: steep ground, boards of the place's leaves among the rock
  else {
    u = floor(u + 0.5);
    sand = mod(u, 16.0) / 15.0; u = floor(u / 16.0);
    trod = mod(u, 16.0) / 15.0; u = floor(u / 16.0);
    lit = mod(u, 16.0) / 15.0; u = floor(u / 16.0);
    hue = int(mod(u, 8.0)); pad = floor(u / 8.0);
  }
  float sy = mod(aUv.y, 256.0), farP = step(0.5, uFade.z) * step(0.5, fract(sy) / 0.999);   // far and mid pieces carry the paddy weight in the fraction
  vX = vec4(sand, trod, floor(sy) / 255.0, lit);
  vKR = vec2(kind, kind > 1.5 ? fract(floor(aUv.y / 256.0) * 0.618034) : float(hue));   // [ground] undersides: a number of the island's own
  // [land] 5b: tops of islands with paddies carry −1000 − q (paddy band coordinate) instead of snow
  vec4 cov = aCol; vQ = 0.0;
  if (kind < 0.5 && cov.a < -500.0) { vQ = -cov.a - 1000.0; cov.a = 0.0; }
  vec3 leaf = LIT[hue]; vPad = max(pad, farP); vWet = uFade.z > 0.5 || kind > 0.5 ? 1.0 : fract(sy) / 0.999 * 2.0 - 1.0;
  vP = aPos; vN = aNrm; vCov = cov; vR = aPos - uCamPos.xyz;   // [paper] camera-relative: exact derivatives near the eye
  vGa = vGb = vGc = vGk = vGq = vGt = vec3(0.0);
  if (!wbShadowPass()) { wbPaperGround(aPos.xz, vGa, vGb, vGc, vGk, vGq, vGt); if (hue == 0 || kind > 0.5) leaf = mix(vGc, vGa, 0.3); }
  vLit = vec4(leaf, 1.0) * (lit + 0.002);                          // weighted: at the border of a leaf sheet the bare ground beside it lends no colour
  gl_Position = uPassViewProj * vec4(aPos, 1.0);
}`;

const FS = WB.terrainPaper.FS;   // [paper] the sheets: src/render/terrain-paper.js

// ------------------------------------------------------------------ streaming state
// owner = island | formation. A formation has one mesh (stacked boards look the same from everywhere): far batch, always.
// An island has three levels, cross-faded by blue-noise ranges (no pops, no holes):
//   far  — tiny mesh, merged into 1 km batches, always resident              shows [f, 1)
//   mid  — whole island (cells 1.5..3 m, its underside once and for all near distances), merged per 512 m cell, streamed per cell   [f·g, f)
//   detail — 48 m tiles of the top at LOD 0/1 (1.5 / 3 m), streamed per piece                        [0, f·g)
// f, g per object live in an RG8 texture read by the batch vertex shader.
const TILE = 48;
const LODC = [1.5, 3];
const FAR_CELL = 1024, MID_CELL = 512, MID_CHUNK = 30000;     // verts per merged mid chunk
const FADE_S = 0.6, XFADE_S = 0.45;
const MAX_MESHES = 700;
const B = { tile0: 105, tiles: 170, near: 560, mid: 860 };   // m at high tier
const TIER_K = { low: 0.6, med: 0.8, high: 1, ultra: 1.3 };
const HYST = 1.12;

let g = null, P = null, PB = null, PF = null, PS = null;   // [ground] P: a sheet that stands fully there (no discard: the GPU shades each pixel once, whatever covers it later) · PB: the same with the banks of paddies close by (`BANK`), for the tiles of islands that have some · PF: pieces in a cross-fade · PS: shadow maps
let owners = [], pieces = [], farBatches = [], cells = [], fadeTex = null, fadeData = null, fadeDirty = true;
let farList = [], farIdx = 0, farDone = false;
let active = null;          // {far: owner, job} | {piece, lod, job} | {cell, job}
let meshCount = 0, frameNo = 0, anyFade = false;
let kTier = 1;
const fadeU = new Float32Array(4);
const statsT = { draws: 0, tris: 0, shadowDraws: 0, buildMs: 0, maxStepMs: 0, maxUploadMs: 0, meshes: 0, pending: 0 };
const EMPTY = { empty: true };

function boxDist(b, x, y, z) {
  const dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
function piece(owner, kind, b, nl) { return { owner, kind, b, m: new Array(nl).fill(null), lod: -1, prev: -1, t: 1, want: nl - 1, used: 0, x0: b[0], z0: b[2], trees: null }; }
function grow(b, o) { b[0] = Math.min(b[0], o[0]); b[1] = Math.min(b[1], o[1]); b[2] = Math.min(b[2], o[2]); b[3] = Math.max(b[3], o[3]); b[4] = Math.max(b[4], o[4]); b[5] = Math.max(b[5], o[5]); }

function scan() {
  const W = WB.world;
  owners = []; pieces = []; cells = [];
  const cmap = new Map();
  let id = 0;
  const cellOf = (o) => {
    const cx = Math.floor((o.b[0] + o.b[3]) * 0.5 / MID_CELL), cz = Math.floor((o.b[2] + o.b[5]) * 0.5 / MID_CELL), k = cx * 4096 + cz;
    let c = cmap.get(k);
    if (!c) { c = { members: [], b: o.b.slice(), state: 0, want: false, chunks: [], idx: 0, used: 0, fading: false }; cmap.set(k, c); cells.push(c); }
    c.members.push(o); grow(c.b, o.b); o.cell = c;
  };
  for (const isl of W.islands) {
    const bb = isl.bounds;
    const o = { kind: 'isl', obj: isl, id: id++, bank: isl.features.some((f) => f.type === 'paddies'), b: [bb.minX, bb.minY, bb.minZ, bb.maxX, bb.maxY, bb.maxZ], near: false, tw: false, f: 0, g: 0, tiles: [], far: null, cell: null };
    const nx = Math.ceil((bb.maxX - bb.minX) / TILE), nz = Math.ceil((bb.maxZ - bb.minZ) / TILE);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x0 = bb.minX + i * TILE, z0 = bb.minZ + j * TILE;
      const p = piece(o, 'tile', [x0, bb.minY, z0, x0 + TILE, bb.maxY, z0 + TILE], 2);
      o.tiles.push(p); pieces.push(p);
    }
    owners.push(o); cellOf(o);
  }
  for (const f of W.formations) {
    const bb = f.bounds;
    const o = { kind: 'form', obj: f, id: id++, bank: false, b: [bb.minX, bb.minY, bb.minZ, bb.maxX, bb.maxY, bb.maxZ], near: false, tw: false, f: 0, g: 0, tiles: [], far: null, cell: null };
    owners.push(o);
  }
  farList = owners.slice();
  farIdx = 0; farDone = false; farWait = farNow = farIt = null;
  fadeData = new Uint8Array(2 * 256 * Math.max(1, Math.ceil(owners.length / 256)));
}

function farJob(o) {
  const K = WB.terrainKit;
  if (o.kind !== 'isl') return K.stackJob(o.obj, o.id);
  const isl = o.obj, b = isl.bounds, ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ), cw = Math.max(2.5, Math.min(14, ext / 10)), c = cw > 9 ? 12 : cw > 4.5 ? 6 : 3;   // [paper] on the crease lattice (6 m): far facets are its nodes
  return K.tileJob(isl, b.minX, b.minZ, Math.ceil(ext / c), c, o.id, { skirts: false, trees: null, far: true, under: K.underCell(isl, true) });
}
const WIDE = { terraces: 1, mirror: 1, frost: 1 };   // the wide open ones without narrow paths: one crease cell of 6 m is enough beyond 170 m
function midJob(o) {
  const K = WB.terrainKit, isl = o.obj, b = isl.bounds, ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ), cw = Math.max(1.5, Math.min(4, ext / 40)), c = WIDE[isl.id] ? 6 : cw > 2.4 ? 3 : cw > 1.75 ? 2 : 1.5;   // [paper] on the crease lattice
  // [land] 5b: paddies on the mid mesh are flattened like the far one (bands drawn from vQ): sliced, 77 tiers at 4 m
  // cells would pass the mesher's vertex cap; a 1.2 m wall is ≤ 2 px beyond 170 m anyway
  return K.tileJob(isl, b.minX, b.minZ, Math.ceil(ext / c), c, o.id, { skirts: false, trees: null, far: true, under: K.underCell(isl, false), lip: true });
}
const PAD_C0 = 3, PQ5 = {};   // [paper] 2.4 → 3 m: on the crease lattice

function padTile(isl, x0, z0) {   // [land] 5c: any paddy in this tile (5×5 probe of W.paddyQ)
  if (!isl.features || !isl.features.some((f) => f.type === 'paddies')) return false;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { WB.world.paddyQ(isl, x0 + i * TILE / 4, z0 + j * TILE / 4, PQ5); if (PQ5.w > 0.05) return true; }
  return false;
}
function pieceJob(p, lod) {
  const K = WB.terrainKit, o = p.owner;
  // [land] 5c: paddy tiles slice at 3 m even near: the contour cut keeps every tread exact at any cell size (chord
  // sag < 4 cm), and the doubled cut vertices of a 1.5 m slice were 2.8× the vertices (terraces-paddy vertex-bound)
  if (p.pad === undefined) p.pad = padTile(o.obj, p.x0, p.z0);
  const c = p.pad && lod === 0 ? PAD_C0 : LODC[lod];
  return K.tileJob(o.obj, p.x0, p.z0, Math.round(TILE / c), c, 0, { skirts: true, trees: p.trees, treeSrc: p, slice: true });
}
/** Cell job: build every member's mid mesh, then merge them into ≤ MID_CHUNK-vertex chunks (one per step). */
function cellJob(c) {
  const K = WB.terrainKit, parts = [];
  let i = 0, sub = null, merging = false, group = [], gv = 0;
  const job = { done: false };
  job.step = (deadline) => {
    while (performance.now() < deadline) {
      if (!merging) {
        if (i >= c.members.length) { merging = true; i = 0; continue; }
        if (!sub) sub = midJob(c.members[i]);
        if (sub.step(deadline)) { if (sub.mesh) parts.push(sub.mesh); sub = null; i++; }
        continue;
      }
      // gather parts into a chunk; merge + upload one chunk per step
      while (i < parts.length && (gv === 0 || gv + parts[i].pos.length / 3 <= MID_CHUNK)) { group.push(parts[i]); gv += parts[i].pos.length / 3; i++; }
      if (group.length) {
        const m = K.merge(group), bd = m.bounds;
        c.chunks.push({ mesh: g.mesh(m), up: m.up, b: [bd.min[0], bd.min[1], bd.min[2], bd.max[0], bd.max[1], bd.max[2]] });
        group = []; gv = 0;
        if (i < parts.length) return false;          // next chunk in a later step
      }
      job.done = true; return true;
    }
    return false;
  };
  return job;
}
function disposeCell(c) { for (const ch of c.chunks) ch.mesh.dispose(); c.chunks = []; c.state = 0; }

/** One batch after the other, true when all are there. [ground] all at once was a frame of 50–130 ms, and she may be in the air by then. */
let farWait = null, farNow = null, farIt = null;
function buildFarBatches(deadline) {
  const K = WB.terrainKit;
  if (!farWait) {
  const map = new Map();
  for (const o of owners) {
    if (!o.far) continue;
    const cx = Math.floor((o.b[0] + o.b[3]) * 0.5 / FAR_CELL), cz = Math.floor((o.b[2] + o.b[5]) * 0.5 / FAR_CELL), k = cx * 4096 + cz;
    let l = map.get(k); if (!l) { l = []; l.batch = { mesh: null, up: 0, b: null, fading: false }; map.set(k, l); }
    l.push(o.far); o.batch = l.batch;
  }
  for (const b of farBatches) b.mesh.dispose();
  farBatches = []; farWait = Array.from(map.values());
  }
  while (farWait.length || farIt) {
    if (performance.now() >= deadline) return false;
    if (!farIt) { farNow = farWait.pop(); farIt = K.merging(farNow); }
    const r = farIt.next(); if (!r.done) continue;
    const list = farNow, m = r.value, bd = m.bounds; farIt = farNow = null;
    const F = list.batch; F.mesh = g.mesh(m); F.up = m.up; F.b = [bd.min[0], bd.min[1], bd.min[2], bd.max[0], bd.max[1], bd.max[2]]; farBatches.push(F);
  }
  farWait = null; for (const o of owners) o.far = null;
  return true;
}

function upload(p, lod, md) {
  if (!md) { p.m[lod] = EMPTY; return; }
  p.m[lod] = g.mesh(md);
  meshCount++;
  const bd = md.bounds;
  if (p.lod < 0) { p.b[1] = bd.min[1] - 3; p.b[4] = bd.max[1] + 3; }
  if (meshCount > MAX_MESHES) evict();
}
function inUse(p, l) {
  const o = p.owner;
  if (o.tw && l === p.want) return true;
  return o.f > 0 && o.g > 0 && (l === p.lod || l === p.prev);
}
function evict() {
  let best = null, bl = -1, bu = Infinity;
  for (const p of pieces) {
    if (p.used >= bu) continue;
    for (let l = 0; l < p.m.length; l++) {
      const m = p.m[l];
      if (!m || m === EMPTY || inUse(p, l)) continue;
      best = p; bl = l; bu = p.used; break;
    }
  }
  if (!best) return;
  best.m[bl].dispose(); best.m[bl] = null; meshCount--;
  if (best.lod === bl) best.lod = -1;
  if (best.prev === bl) best.prev = -1;
}

// best candidate job gathered during the sweep
let best = null, bestScore = Infinity, bestLod = 0, pending = 0, warmList = null;
const SG = { m: 0, top: 0, bot: 0 };
function want(p, lod, score) {
  if (p.m[lod]) return;
  pending++;
  if (score < bestScore) { bestScore = score; best = p; bestLod = lod; }
}
/** Advance a detail piece's shown LOD toward p.want (cross-fade when visible). */
function settle(p, dt, fading) {
  const wm = p.m[p.want];
  if (wm && p.lod !== p.want) {
    if (p.lod < 0 || !p.m[p.lod] || p.m[p.lod] === EMPTY || wm === EMPTY || !fading) { p.lod = p.want; p.prev = -1; p.t = 1; }
    else { p.prev = p.lod; p.lod = p.want; p.t = 0; }
  }
  if (p.lod >= 0 && !p.m[p.lod]) p.lod = -1;
  if (p.lod < 0) for (let l = p.m.length - 1; l >= 0; l--) if (p.m[l]) { p.lod = l; break; }
  if (p.prev >= 0 && !p.m[p.prev]) p.prev = -1;
  if (p.t < 1) { p.t = Math.min(1, p.t + dt / XFADE_S); if (p.t >= 1) p.prev = -1; }
}
function setFadeTex(o) {
  const a = Math.round(o.f * 255), b = Math.round(o.g * 255), k = o.id * 2;
  if (fadeData[k] !== a || fadeData[k + 1] !== b) { fadeData[k] = a; fadeData[k + 1] = b; fadeDirty = true; }
}

function update(frame) {
  frameNo++;
  const dt = Math.min(0.1, frame.dt || 0.016);
  const ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2];
  const t0 = performance.now(), TN = WB.turns, rush = !farDone || !TN || TN.rush(frame), deadline = t0 + (rush ? (TN ? TN.ms(frame) : frame.q.buildMs) - 1.2 : Math.min(frame.q.buildMs - 1.2, TN.SLICE));   // margin: a step may overrun by one row · [ground] in flight a turn is short, and only one module has it
  if (!farDone) {                                                          // start-up: far meshes, then far batches
    while (farIdx < farList.length && performance.now() < deadline) {
      const o = farList[farIdx];
      if (!active) active = { far: o, job: farJob(o) };
      if (active.job.step(deadline)) { o.far = active.job.mesh; active = null; farIdx++; }
    }
    if (farIdx >= farList.length && !active && buildFarBatches(deadline)) farDone = true;
    frame.busy(farList.length - farIdx + 1);
    statsT.buildMs = performance.now() - t0;
    return;
  }
  const viewDist = frame.q.viewDist;
  best = null; bestScore = Infinity; bestLod = 0; pending = 0;
  let bestCell = null, bestCellD = Infinity, fading = false, miss = 0, bare = 0, late = 0; // [orch] 8 miss: ground within 170 m that is wanted and not there yet
  // ---- mid cells: stream in by distance, drop when far and unused
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], d = boxDist(c.b, ex, ey, ez); c.fading = false;
    c.want = d < Math.min(viewDist, B.mid * kTier * (c.want ? HYST : 1));
    if (c.want && c.state !== 2) { pending++; if (d < 300) { miss++; if (d < 180) late++; if (d < 60) bare++; } if (c.state === 0 && d < bestCellD) { bestCellD = d; bestCell = c; } }
    if (c.state === 2 && !c.want && d > B.mid * kTier * 1.35) {
      let used = false; for (let k = 0; k < c.members.length; k++) if (c.members[k].f > 0) { used = true; break; }
      if (!used) disposeCell(c);
    }
  }
  // ---- owners
  anyFade = false; for (let i = 0; i < farBatches.length; i++) farBatches[i].fading = false;
  for (let i = 0; i < owners.length; i++) {
    const o = owners[i]; if (!o.cell) continue;                  // formations stay in the far batch
    const d = boxDist(o.b, ex, ey, ez);
    o.near = o.cell.state === 2 && d < Math.min(viewDist, B.near * kTier * (o.near ? HYST : 1));
    o.tw = o.near && d < B.tiles * kTier * (o.tw ? HYST : 1);
    let ready = o.tw;
    if (o.tw || o.g > 0) {
      for (let k = 0; k < o.tiles.length; k++) {
        const p = o.tiles[k];
        p.used = frameNo;
        const dp = boxDist(p.b, ex, ey, ez);
        p.want = dp < B.tile0 * kTier * (p.lod === 0 ? HYST : 1) ? 0 : 1;
        settle(p, dt, o.g > 0 && o.f > 0); if (p.prev >= 0) anyFade = true;
        if (p.lod < 0) { ready = false; if (o.tw && dp < 170) { miss++; if (dp < 150) { late++; if (dp < 25) bare++; } } }
        if (o.tw) want(p, p.want, p.lod < 0 ? -5e4 + d + dp * 0.01 : dp + (p.want > 0 ? 40 : 0));   // [ground] an island changes to its tiles when all are there: finish the nearest island first
      }
    }
    const f0 = o.f, g0 = o.g;
    o.f = o.near ? Math.min(1, o.f + dt / FADE_S) : Math.max(0, o.f - dt / FADE_S);
    o.g = o.tw && ready ? (o.f > 0 ? Math.min(1, o.g + dt / FADE_S) : 1) : Math.max(0, o.g - dt / FADE_S);
    if (o.f !== f0 || o.g !== g0) { setFadeTex(o); fading = true; }
    if (o.f > 0 && (o.f < 1 || (o.g > 0 && o.g < 1))) { anyFade = o.cell.fading = true; if (o.f < 1 && o.batch) o.batch.fading = true; }   // [ground] only these need the dithered program
  }
  statsT.near = miss === 0; // [orch] 8 the opening page waits for this
  if (TN) { TN.missing = bare > 0; TN.late = late > 0; }   // [ground] coarse ground under her nose: hurry
  // ---- build: the active job continues while wanted; cells first when nothing near is missing
  let maxStep = 0;
  const mine = !(active || best || (bestCell && bestCell.state === 0)) || rush || TN.mine(frame, 'terrain');
  while (mine && performance.now() < deadline) {
    if (active && active.piece) {
      const p = active.piece, o = p.owner;
      if (p.m[active.lod] !== null || !o.tw) { active = null; continue; }
    }
    if (!active) {
      if (best && (bestScore < 0 || !bestCell || bestScore < bestCellD - 150)) { active = { piece: best, lod: bestLod, job: pieceJob(best, bestLod) }; best = null; }
      else if (bestCell && bestCell.state === 0) { bestCell.state = 1; active = { cell: bestCell, job: cellJob(bestCell) }; bestCell = null; }
      else break;
    }
    const s = performance.now();
    const done = active.job.step(deadline);
    maxStep = Math.max(maxStep, performance.now() - s);
    if (done) {
      if (active.piece) {
        const u0 = performance.now(); upload(active.piece, active.lod, active.job.mesh);
        statsT.maxUploadMs = Math.max(statsT.maxUploadMs, performance.now() - u0);
      } else if (active.cell) active.cell.state = 2;
      active = null; pending = Math.max(1, pending - 1);          // still busy: the next frame starts its cross-fade
    }
  }
  // [ground] the world lays a coarse height grid over an island the first time anybody asks for it (2–28 ms at once): done here, one a frame, while nothing else wants the time
  if (!pending && !active) {
    if (!warmList) { const A = (i) => (i.bounds.maxX - i.bounds.minX) * (i.bounds.maxZ - i.bounds.minZ); warmList = WB.world.islands.filter((i) => !i._g && i.bounds).map((i) => [i, A(i)]).sort((a, b) => a[1] - b[1]); }
    const w = warmList.length ? warmList[warmList.length - 1] : null;               // the widest first, and those only on the title
    if (w && (rush || w[1] < 9000)) { warmList.pop(); if (!w[0]._g) WB.world.sampleFast(w[0], w[0].x, w[0].z, SG); }
  }
  if (active) pending = Math.max(pending, 1);
  if (fadeDirty && fadeTex) { fadeTex.upload(fadeData); fadeDirty = false; }
  if (fading) pending++;
  statsT.buildMs = performance.now() - t0; statsT.maxStepMs = Math.max(statsT.maxStepMs * 0.98, maxStep);
  statsT.pending = pending; statsT.meshes = meshCount;
  if (pending) frame.busy(pending);
}

function setFade(Pr, lo, hi, kind) { fadeU[0] = lo; fadeU[1] = hi; fadeU[2] = kind; fadeU[3] = 0; Pr.set('uFade', fadeU); }
function bankNear() { for (let i = 0; i < owners.length; i++) { const o = owners[i]; if (o.bank && o.f > 0 && o.g > 0) return true; } return false; }
function drawPiece(Pr, pass, p, lo, hi, shadow, part) {
  if (p.lod < 0 || hi <= lo) return;
  if (part < 2 && (part === 1) !== (hi < 0.999 || p.prev >= 0)) return;
  const b = p.b;
  if (!pass.cullBox(b[0], b[1], b[2], b[3], b[4], b[5])) return;
  const cur = p.m[p.lod];
  if (shadow) { if (cur && cur !== EMPTY) { setFade(Pr, 0, 1, 0); cur.draw(); } return; }
  if (p.prev >= 0 && p.t < 1) {
    const pm = p.m[p.prev], mid = lo + (hi - lo) * p.t;
    if (pm && pm !== EMPTY) { setFade(Pr, mid, hi, 0); pm.draw(); }
    if (cur && cur !== EMPTY) { setFade(Pr, lo, Math.min(1, mid + 0.006), 0); cur.draw(); }
  } else if (cur && cur !== EMPTY) { setFade(Pr, lo, hi, 0); cur.draw(); }
}
/** part 0: pieces that stand fully there · 1: pieces in a cross-fade (dithered) · 2: all (shadow maps: a piece casts or it does not) */
/** part 0 what stands (bank true: only the near tiles of islands with paddies, false: all the rest) · 1 what fades · 2 shadows. */
function draw(Pr, pass, shadow, part, bank) {
  if (!farDone) return;
  Pr.use();
  Pr.tex('uFadeTex', fadeTex);
  const c0 = g.counters.draws, t0 = g.counters.tris;
  // near to far: what lies nearer hides the rest (the dither discards, so the depth test has to do it)
  for (let i = 0; i < owners.length; i++) {
    // [orch] the split exactly as the shader reads it (8-bit f and g), + one step of overlap: a value between the two showed the sky through the ground
    const o = owners[i], sp8 = Math.round(o.f * 255) * Math.round(o.g * 255) / 65025, split = sp8 <= 0 ? 0 : Math.min(1, sp8 + 0.006);
    if (split <= 0 || (part === 0 && o.bank !== bank)) continue;
    if (shadow && (o.f < 0.5 || o.g < 0.5 || pass.cascade > 0)) continue;
    for (let k = 0; k < o.tiles.length; k++) drawPiece(Pr, pass, o.tiles[k], 0, split, shadow, part);
  }
  if (!bank) setFade(Pr, 0, 1, 2);
  if (!bank) for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.state !== 2 || (part < 2 && (part === 1) !== c.fading)) continue;
    for (let k = 0; k < c.chunks.length; k++) { const F = c.chunks[k], b = F.b; if (pass.cullBox(b[0], b[1], b[2], b[3], b[4], b[5])) F.mesh.draw(undefined, shadow ? F.up : undefined); }
  }
  if (!bank) setFade(Pr, 0, 1, 1);                                   // the shadow pass leaves the undersides out: the sheet above them casts the same shape
  if (!bank) for (let i = 0; i < farBatches.length; i++) {
    const F = farBatches[i], b = F.b; if (part < 2 && (part === 1) !== F.fading) continue;
    if (pass.cullBox(b[0], b[1], b[2], b[3], b[4], b[5])) F.mesh.draw(undefined, shadow ? F.up : undefined);
  }
  if (shadow) statsT.shadowDraws += g.counters.draws - c0;
  else { statsT.draws += g.counters.draws - c0; statsT.tris += g.counters.tris - t0; }
}

function quality(q) { const k = kTier; kTier = TIER_K[q.name] || 1; if (P && (k < 0.7) !== (kTier < 0.7)) compile(fsNow); }
/** [east] world constants of the far east regions → shader defines (absent → the code is compiled out). */
function eastDefines() {
  const W = WB.world, d = {}, f = (x) => Number(x).toFixed(3), Mi = W.MIRROR, Fr = W.FROST;
  if (Mi) d.EAST_MIRROR = `vec4(${f(Mi.x)}, ${f(Mi.z)}, ${f(Mi.r)}, ${f(Mi.level)})`;
  if (Fr) {
    const R = W.get('region', 'frost'), w = { x: 0, z: 0 }; W.weatherAt(R.x, Fr.level, R.z, { wind: w }); const l = Math.hypot(w.x, w.z) || 1;
    d.EAST_FROST = `vec4(${f(Fr.x)}, ${f(Fr.z)}, ${f(Fr.rIce)}, ${f(Fr.level)})`; d.EAST_FROST_L = f(Fr.rLake);
    d.EAST_WIND = `vec2(${f(w.x / l)}, ${f(w.z / l)})`;
  }
  return d;
}
let PD = null, skipDraw = false, fsNow = FS;
function compile(fs) {
  fsNow = fs;
  const low = kTier < 0.7;                                                                             // low tier: no prints, no corrugation
  P = g.program('terrain', VS, fs, { defines: Object.assign({ SHADOW: false, LOW: low }, PD) });
  PB = low ? P : g.program('terrain', VS, fs, { defines: Object.assign({ SHADOW: false, LOW: low, BANK: true }, PD) });
  PF = g.program('terrain', VS, fs, { defines: Object.assign({ SHADOW: false, LOW: low, FADE: true, BANK: !low }, PD) });
  PS = g.program('terrain', VS, fs, { defines: Object.assign({ SHADOW: true }, PD) });
  for (const p of [P, PB, PF]) p.set('uBounce', WB.palette.cloudL.map((v) => v * 0.7));
}

V.addModule({
  name: 'terrain', slot: 'terrain',
  init(gg) {
    g = gg;
    // [land] 5b: paddy band fractions from the world data (every paddies feature shares them; tests/terrain checks)
    let pf = null; for (const isl of WB.world.islands) { for (const f of isl.features) if (f.type === 'paddies') { pf = f; break; } if (pf) break; }
    const pd = { PADDY_LIP: ((pf && pf.lip) || 0.12).toFixed(4), PADDY_WALL: ((pf && pf.wall) || 0.2).toFixed(4) };
    Object.assign(pd, eastDefines());   // [east] 镜原 salt floor · 霜晶原 ice and wind-laid snow (world constants)
    PD = pd; kTier = TIER_K[V.q.name] || 1; compile(FS);
    farBatches = []; active = null; meshCount = 0;
    scan();                                  // fresh state (also after a context loss: old handles are dead)
    fadeTex = g.texture({ w: 256, h: fadeData.length / 512, format: 'rg8', filter: 'nearest', wrap: 'clamp', mips: false });
    fadeTex.upload(fadeData); fadeDirty = false;
    quality(V.q);
  },
  quality,
  update(frame) { statsT.shadowDraws = 0; update(frame); if (frame.env.bounce) { P.set('uBounce', frame.env.bounce); PB.set('uBounce', frame.env.bounce); PF.set('uBounce', frame.env.bounce); } }, // [sky] bounce of the hour
  shadow(pass) { if (!skipDraw) draw(PS, pass, true, 2, false); },
  opaque(pass) { if (skipDraw) return; statsT.draws = statsT.tris = 0; draw(P, pass, false, 0, false); if (bankNear()) draw(PB, pass, false, 0, true); if (anyFade) draw(PF, pass, false, 1, false); },   // [ground] what stands first, then what fades
  dispose() {
    for (const b of farBatches) b.mesh.dispose();
    for (const c of cells) disposeCell(c);
    for (const p of pieces) for (let l = 0; l < p.m.length; l++) { const m = p.m[l]; if (m && m !== EMPTY) m.dispose(); p.m[l] = null; }
    farBatches = []; meshCount = 0; active = null;
    if (fadeTex) fadeTex.dispose();
  },
});

/** Debug/report: terrain-only numbers of the last frame (draws/tris = opaque pass, shadowDraws = all cascades). */
WB.terrain = {
  stats: () => Object.assign({}, statsT, { owners: owners.length, farBatches: farBatches.length,
    midCells: cells.filter((c) => c.state === 2).length, midChunks: cells.reduce((n, c) => n + c.chunks.length, 0),
    near: owners.filter((o) => o.f > 0).length, detail: owners.filter((o) => o.g > 0).length }),
  /** Dev-only same-page A/B (tools/cost.mjs --togglefile): `ab(fn)` recompiles the program from fn(FS source),
      `ab(null)` restores it; `skip(true)` leaves terrain out of the frame (its in-page cost). */
  ab: (fn) => { compile(fn ? fn(FS) : FS); return 1; },
  skip: (v) => { skipDraw = !!v; return 1; },
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
