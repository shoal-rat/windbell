/* terrain meshers (src/render/terrain-mesh.js): every island piece and every formation (a pile of boards) builds without NaN,
   with outward winding, its rim at y = isl.y, identical normals across tile borders and LODs, boards close to the exact
   rock (what she sees is what stops her), bounded step time, and deterministic bytes. Owner: terrain. */
const assert = require('node:assert');
const path = require('node:path');
const WB = require('./load.cjs');
require(path.join(__dirname, '../src/render/terrain-mesh.js'));
const W = WB.world, K = WB.terrainKit;

function run(job, slice = 4) {
  let maxStep = 0;
  while (!job.done) { const s = performance.now(); job.step(s + slice); maxStep = Math.max(maxStep, performance.now() - s); }
  return { mesh: job.mesh, maxStep };
}
/** Share of triangles whose winding agrees with their vertex normals (skirts are two-sided, so tiles < 100 %). */
function agree(m) {
  let ok = 0, tot = 0;
  const P = m.pos, N = m.nrm;
  for (let i = 0; i < m.idx.length; i += 3) {
    const a = m.idx[i] * 3, b = m.idx[i + 1] * 3, c = m.idx[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) < 1e-9) continue;
    tot++;
    if (nx * (N[a] + N[b] + N[c]) + ny * (N[a + 1] + N[b + 1] + N[c + 1]) + nz * (N[a + 2] + N[b + 2] + N[c + 2]) > 0) ok++;
  }
  return ok / Math.max(1, tot);
}
const finite = (m) => { for (const k of ['pos', 'nrm', 'col', 'uv']) for (const v of m[k]) if (!Number.isFinite(v)) return false; return true; };

let checks = 0;
// ---- islands: far, mid, tiles
for (const id of ['start', 'bamboo', 'pond', 'tower', 'gate']) {
  const isl = W.get('island', id), b = isl.bounds;
  const ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  const whole = run(K.tileJob(isl, b.minX, b.minZ, Math.ceil(ext / 4), 4, 7, {})).mesh;
  assert(whole && finite(whole), id + ' whole mesh');
  assert(agree(whole) > 0.995, id + ' whole winding ' + agree(whole));
  // rim: vertices at y == isl.y exist and every one of them has m ≈ 0
  let rim = 0; const S = {};
  for (let i = 0; i < whole.pos.length; i += 3) if (Math.abs(whole.pos[i + 1] - isl.y) < 1e-4) {
    W.sample(isl, whole.pos[i], whole.pos[i + 2], S); if (Math.abs(S.m) < 0.05) rim++;
  }
  assert(rim > 20, id + ' rim vertices ' + rim);
  // the far-batch id is packed into uv.y
  assert.strictEqual(Math.floor(whole.uv[1] / 256), 7, id + ' id packing');
  for (const [c, n] of [[1.5, 32], [3, 16]]) {
    const r = run(K.tileJob(isl, b.minX + 48, b.minZ + 48, n, c, 0, { skirts: true, treeSrc: {} }));
    if (!r.mesh) continue;
    assert(finite(r.mesh), id + ' tile finite');
    assert(agree(r.mesh) > 0.8, id + ' tile winding');
    assert(r.maxStep < 12 * (process.env.WB_SLOW ? 4 : 1), id + ' tile step ' + r.maxStep.toFixed(1) + ' ms');
    checks++;
  }
}
// ---- normals at a shared point are identical across tiles and LODs (fixed 0.75 m central differences)
{
  const isl = W.get('island', 'bamboo'), b = isl.bounds, x = b.minX + 96, z = b.minZ + 96;
  const A = run(K.tileJob(isl, x - 48, z - 48, 32, 1.5, 0, { skirts: false })).mesh, Bm = run(K.tileJob(isl, x, z, 16, 3, 0, { skirts: false })).mesh;
  const find = (m) => { for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i] - x) < 1e-3 && Math.abs(m.pos[i + 2] - z) < 1e-3 && m.nrm[i + 1] > 0) return i; return -1; };
  const ia = find(A), ib = find(Bm);
  if (ia >= 0 && ib >= 0) {
    for (let k = 0; k < 3; k++) assert(Math.abs(A.nrm[ia + k] - Bm.nrm[ib + k]) < 1e-5, 'shared normal');
    assert(Math.abs(A.pos[ia + 1] - Bm.pos[ib + 1]) < 1e-5, 'shared height');
    checks++;
  }
}
// ---- formations: one mesh each (round 8a: a pile of boards at every distance; loftJob and its LODs are gone)
for (const f of W.formations) {
  const r = run(K.stackJob(f, 3)), m = r.mesh, id = f.id;
  assert(m && finite(m), id + ' stack');
  assert(agree(m) > 0.97, id + ' winding ' + agree(m));
  assert(r.maxStep < 12 * (process.env.WB_SLOW ? 4 : 1), id + ' step ' + r.maxStep.toFixed(1));
  let sum = 0, n = 0;                                                     // boards stand in and out of the exact wall, never away from it
  for (let v = 0; v < m.pos.length; v += 3 * 7) { n++; sum += Math.abs(W.formationGap(f, m.pos[v], m.pos[v + 1], m.pos[v + 2])); }
  assert(sum / n < 1.6, `${id} (${f.kind}): boards ${(sum / n).toFixed(2)} m from the rock on average`);
  checks++;
}
let farTris = 0;
const t0 = performance.now();
for (const isl of W.islands) {
  const b = isl.bounds, ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ), cw = Math.max(2.5, Math.min(14, ext / 10)), c = cw > 9 ? 12 : cw > 4.5 ? 6 : 3;   // as terrain.js farJob
  const m = run(K.tileJob(isl, b.minX, b.minZ, Math.ceil(ext / c), c, 0, { far: true, under: K.underCell(isl, true) })).mesh;
  assert(m, 'far mesh of ' + isl.id); farTris += m.idx.length / 3;
}
for (const f of W.formations) farTris += run(K.stackJob(f, 0)).mesh.idx.length / 3;
const farMs = performance.now() - t0;
// ---- [land] 7a: every normal of every island mid mesh is finite and unit (round 6d's NaN pixels at 镜原 were the shader's)
{
  let bad = 0;
  for (const isl of W.islands) {
    const b = isl.bounds, ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ), cw = Math.max(1.5, Math.min(4, ext / 40)), c = /^(terraces|mirror|frost)$/.test(isl.id) ? 6 : cw > 2.4 ? 3 : cw > 1.75 ? 2 : 1.5;   // as terrain.js midJob
    const m = run(K.tileJob(isl, b.minX, b.minZ, Math.ceil(ext / c), c, 1, { far: true, under: K.underCell(isl, false), lip: true })).mesh;
    assert(m.pos.length / 3 < 149000, isl.id + ' mid mesh near the vertex cap: ' + m.pos.length / 3);
    if (m) for (let v = 0; v < m.nrm.length; v += 3) { const l = Math.hypot(m.nrm[v], m.nrm[v + 1], m.nrm[v + 2]); if (!(Math.abs(l - 1) < 1e-3)) bad++; }
  }
  assert.strictEqual(bad, 0, 'mid mesh normals finite and unit'); checks++;
}
// ---- [ground] 8s: the rim is closed: from above no slit between the ground sheet and the ledge of the first board under it (it was open along half of all rims)
for (const id of ['frost', 'start']) {
  const isl = W.get('island', id), b = isl.bounds, ext = Math.max(b.maxX - b.minX, b.maxZ - b.minZ), c = id === 'frost' ? 6 : 3, st = ext / 60, H = new Map(), S = { m: 0, top: 0, bot: 0, h: 0, d: 0 };
  const m = run(K.tileJob(isl, b.minX, b.minZ, Math.ceil(ext / c), c, 1, { far: true, under: K.underCell(isl, false), lip: true })).mesh, P = m.pos;
  for (let i = m.up; i < m.idx.length; i += 3) {                      // ledges of the underside that face up, in a 4 m grid
    if (m.nrm[m.idx[i] * 3 + 1] < 0.9) continue;
    const A = []; for (let k = 0; k < 3; k++) A.push(P[m.idx[i + k] * 3], P[m.idx[i + k] * 3 + 2]);
    for (let x = Math.floor(Math.min(A[0], A[2], A[4]) / 4); x <= Math.max(A[0], A[2], A[4]) / 4; x++) for (let z = Math.floor(Math.min(A[1], A[3], A[5]) / 4); z <= Math.max(A[1], A[3], A[5]) / 4; z++) { const k = x + ',' + z; if (!H.has(k)) H.set(k, []); H.get(k).push(A); }
  }
  const covered = (x, z) => (H.get(Math.floor(x / 4) + ',' + Math.floor(z / 4)) || []).some((A) => {
    const a = (x - A[2]) * (A[1] - A[3]) - (A[0] - A[2]) * (z - A[3]), e = (x - A[4]) * (A[3] - A[5]) - (A[2] - A[4]) * (z - A[5]), f = (x - A[0]) * (A[5] - A[1]) - (A[4] - A[0]) * (z - A[1]);
    return !((a < 0 || e < 0 || f < 0) && (a > 0 || e > 0 || f > 0));
  });
  const M = (x, z) => { W.sample(isl, x, z, S); return S.m; };
  let rim = 0, slit = 0;
  for (let z = b.minZ; z <= b.maxZ; z += st) for (let x = b.minX - 1, was = M(x, z), now; x <= b.maxX + 1; x += st, was = now) {
    now = M(x + st, z); if (now > 0 === was > 0) continue;
    let p = x, q = x + st; for (let k = 0; k < 12; k++) { const h = (p + q) / 2; if (M(h, z) > 0 === was > 0) p = h; else q = h; }
    const gx = M(p + 0.2, z) - M(p - 0.2, z), gz = M(p, z + 0.2) - M(p, z - 0.2), l = Math.hypot(gx, gz) || 1, on = (d) => covered(p - gx / l * d, z - gz / l * d);
    rim++; if (!on(0.08) && [0.25, 0.5, 0.8, 1.2, 1.7, 2.4, 3.2].some(on)) slit++;
  }
  assert(rim > 60 && slit <= rim * 0.03, `${id}: the sea shows through a slit at ${slit} of ${rim} places of the rim`); checks++;
}
// ---- [ground] 8s: turns (src/render/turns.js): one builder a frame in flight, nobody starves, a bald lawn has every second frame, a missing ground lets everybody build
{
  require(path.join(__dirname, '../src/render/turns.js'));
  const T = WB.turns, who = ['terrain', 'water', 'flora', 'litter'], n = { terrain: 0, water: 0, flora: 0, litter: 0 }, fr = { index: 0, sim: { frozen: false }, ui: {} };
  const fly = (frames) => { let most = 0; for (const k of who) n[k] = 0; for (let i = 0; i < frames; i++) { fr.index++; let c = 0; for (const k of who) if (T.mine(fr, k)) { n[k]++; c++; } if (i) most = Math.max(most, c); } return most; };
  T.late = T.missing = T.bald = false; assert.strictEqual(fly(400), 1, 'one builder a frame'); for (const k of who) assert(n[k] >= 40, k + ' built in ' + n[k] + ' of 400 frames');
  T.late = true; fly(400); assert(n.terrain >= 290 && n.flora >= 20, 'late ground goes first: ' + JSON.stringify(n));
  T.bald = true; fly(400); assert(n.flora >= 195 && n.terrain >= 95, 'a bald lawn has every second frame: ' + JSON.stringify(n));
  T.missing = true; assert.strictEqual(fly(10), 4, 'ground missing under her: everybody builds'); T.late = T.missing = T.bald = false; checks += 4;
}
// ---- determinism
{
  const isl = W.get('island', 'pond'), b = isl.bounds;
  const a = run(K.tileJob(isl, b.minX, b.minZ, 16, 3, 0, { skirts: true, treeSrc: {} })).mesh, c = run(K.tileJob(isl, b.minX, b.minZ, 16, 3, 0, { skirts: true, treeSrc: {} })).mesh;
  assert.deepStrictEqual(Buffer.from(a.pos.buffer), Buffer.from(c.pos.buffer), 'deterministic');
  checks++;
}
console.log(`terrain: ${checks} checks ok · far set ${farTris} tris in ${farMs.toFixed(0)} ms (${W.islands.length} islands, ${W.formations.length} formations)`);
