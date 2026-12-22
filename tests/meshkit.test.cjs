/* WB.meshkit tests: node tests/meshkit.test.cjs. Round 8a (paper): the kit is matrices, merging, simplify and five plain solids; the
   builders nobody uses any more (loft, extrude, weld, normals, AO, warp, blob, sdf, …) are gone and their tests with them. */
const path = require('node:path');
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
const manifest = require(path.join(__dirname, '../src/manifest.js'));
for (const f of manifest.files.render.filter((q) => /src\/render\/meshkit[^/]*\.js$/.test(q))) require(path.join(__dirname, '..', f));
const MK = WB.meshkit;
const now = () => Number(process.hrtime.bigint()) / 1e6;
let passed = 0;
const perf = [];
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1; }
}

// ---- helpers
const tris = (m) => m.idx.length / 3, verts = (m) => m.pos.length / 3;
/** Signed volume (divergence theorem): > 0 ⇔ outward winding of a closed mesh; every face's cross product and the vertex normals. */
function faces(m, fn) {
  const P = m.pos, I = m.idx;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), w = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    fn(a, b, c, [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
  }
}
function volume(m) { let v = 0; const P = m.pos; faces(m, (a, b, c, n) => { v += P[a] * n[0] + P[a + 1] * n[1] + P[a + 2] * n[2]; }); return v / 6; }
/** Every edge of a closed mesh is used twice, once each way (positions compared at 0.01 mm). */
function openEdges(m) {
  const key = (v) => [0, 1, 2].map((k) => Math.round(m.pos[v * 3 + k] * 1e5) || 0).join(), E = new Map(); let bad = 0;
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = key(m.idx[t + k]), b = key(m.idx[t + (k + 1) % 3]); if (a !== b) E.set(a + '>' + b, (E.get(a + '>' + b) || 0) + 1); }
  for (const [e, n] of E) { const [a, b] = e.split('>'); if (n !== (E.get(b + '>' + a) || 0)) bad++; }
  return bad;
}
function basic(name, m, o = {}) {
  const nv = verts(m), N = m.nrm;
  assert.ok(nv >= 3 && tris(m) >= 1 && m.idx.length % 3 === 0, name + ' counts');
  assert.ok(N.length === nv * 3 && m.col.length === nv * 4 && m.uv.length === nv * 2, name + ' lengths');
  for (const k of ['pos', 'nrm', 'col', 'uv']) for (const x of m[k]) assert.ok(Number.isFinite(x), name + ' finite ' + k);
  for (let v = 0; v < nv; v++) { assert.ok(Math.abs(Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) - 1) < 1e-3, name + ' unit normals'); assert.ok(m.col[v * 4 + 3] >= 0 && m.col[v * 4 + 3] <= 1, name + ' ao range'); }
  for (const i of m.idx) assert.ok(i < nv, name + ' index range');
  let against = 0; faces(m, (a, b, c, n) => { assert.ok(Math.hypot(...n) > 0, name + ' degenerate triangle'); for (const v of [a, b, c]) if (n[0] * N[v] + n[1] * N[v + 1] + n[2] * N[v + 2] <= 0) against++; });
  if (!o.skipAgree) assert.equal(against, 0, name + ' vertex normals agree with faces');
  if (o.closed) { assert.equal(openEdges(m), 0, name + ' closed, wound one way'); assert.ok(volume(m) > 0, name + ' outward'); }
  if (o.vol !== undefined) { const v = volume(m); assert.ok(Math.abs(v - o.vol) / o.vol < (o.tol || 0.03), `${name} volume ${v.toFixed(4)} vs ${o.vol.toFixed(4)}`); }
}
const same = (a, b) => { for (const k of ['pos', 'nrm', 'col', 'uv', 'idx']) assert.ok(Buffer.from(a[k].buffer).equals(Buffer.from(b[k].buffer)), 'bytes differ in ' + k); };

// ---- core
test('builder quad/tri/build', () => {
  const b = MK.builder({ color: '#7c7f95' }), up = [0, 1, 0];
  const a = b.vertex([0, 0, 0], up), c = b.vertex({ x: 1, y: 0, z: 0 }, up), d = b.vertex([1, 0, 1], up), e = b.vertex([0, 0, 1], up);
  b.quad(a, e, d, c);
  b.tri(a, a, c); // degenerate → dropped
  const m = b.build();
  assert.equal(tris(m), 2);
  assert.ok(Math.abs(m.col[0] - WB.math.srgb('#7c7f95')[0]) < 1e-6 && m.col[3] === 1, 'colour + AO=1');
  basic('builder', m);
});
test('append with transform + mirror keeps outward winding', () => {
  const box = MK.box({ size: [1, 2, 3] }), b = MK.builder();
  b.append(box, MK.m4.translate(5, 0, 0));
  b.append(box, MK.m4.mul(MK.m4.translate(-5, 0, 0), MK.m4.scale(-1, 1, 1)), '#c9504f');
  const m = b.build();
  basic('mirror', m, { closed: true, vol: 12 });
  assert.ok(m.bounds.max[0] > 5.4 && m.bounds.min[0] < -5.4);
});
test('m4.compose + transform rotates normals', () => {
  basic('compose', MK.transform(MK.box(), MK.m4.compose([0, 1, 0], [0, Math.PI / 4, 0], 2)), { closed: true, vol: 8 });
});
test('merge: every part once, in order', () => {
  const a = MK.box(), b = MK.sphere({ detail: 1 }), m = MK.merge([a, null, b]);
  assert.equal(tris(m), tris(a) + tris(b)); basic('merge', m, { closed: true });
  same(m, MK.merge(a, b));
});
test('colorize: set, colour input as hex or linear', () => {
  const c = MK.colorize(MK.box(), (p) => (p.x > 0 ? '#c9504f' : [0, 1, 0]), { mode: 'set' });
  basic('colorize', c, { closed: true });
  let red = 0, green = 0; for (let v = 0; v < verts(c); v++) { if (c.col[v * 4 + 1] === 1) green++; else if (Math.abs(c.col[v * 4] - WB.math.srgb('#c9504f')[0]) < 1e-6) red++; }
  assert.ok(red === 12 && green === 12, `${red} / ${green}`);
});

// ---- solids
test('box, cylinder, capsule, lathe, disc', () => {
  basic('box', MK.box({ size: [2, 1, 3] }), { closed: true, vol: 6 });
  basic('bevel box', MK.box({ size: [2, 1, 1], bevel: 0.2, bevelSeg: 3 }), { closed: true, vol: 1.9, tol: 0.05 });
  basic('cylinder', MK.cylinder({ r: 0.5, h: 2, seg: 48 }), { closed: true, vol: Math.PI * 0.25 * 2 * 0.9971, tol: 0.01 });
  basic('capsule', MK.capsule({ r: 0.3, h: 1, seg: 32, rings: 8 }), { closed: true, vol: Math.PI * 0.09 * 1 + 4 / 3 * Math.PI * 0.027, tol: 0.02 });
  basic('lathe vase', MK.lathe([[0, 0], [0.4, 0], [0.5, 0.3], [0.25, 0.8], [0.3, 1], [0, 1]], { seg: 32 }), { closed: true });
  const d = MK.disc({ r: 2, seg: 24, rings: 2 }); basic('disc', d); for (let v = 0; v < verts(d); v++) assert.ok(d.nrm[v * 3 + 1] === 1 && d.pos[v * 3 + 1] === 0);
});
test('sphere (icosphere)', () => {
  const s = MK.sphere({ r: 2, detail: 4 });
  basic('sphere', s, { closed: true, vol: 4 / 3 * Math.PI * 8, tol: 0.01 });
  for (let v = 0; v < verts(s); v++) assert.ok(Math.abs(Math.hypot(s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]) - 2) < 1e-5);
  let maxU = 0; for (let i = 0; i < s.uv.length; i += 2) maxU = Math.max(maxU, s.uv[i]);
  assert.ok(maxU > 1 && maxU <= 1.5, 'seam vertices duplicated with u+1');
});

// ---- LOD
test('simplify reduces tris and keeps bounds', () => {
  const ball = MK.sphere({ r: 1, detail: 4 }), T = tris(ball), d = Math.hypot(...ball.bounds.max.map((x, k) => x - ball.bounds.min[k]));
  for (const ratio of [0.5, 0.25, 0.1]) {
    const t0 = now(), s = MK.simplify(ball, ratio), dt = now() - t0, n = tris(s);
    perf.push(`simplify ${T} → ${n} tris (ratio ${ratio}): ${dt.toFixed(0)} ms`);
    assert.ok(n < T && n <= T * ratio * 1.15 && n >= T * ratio * 0.4, `ratio ${ratio}: ${n} of ${T}`);
    basic('simplify ' + ratio, s, { skipAgree: true });
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(s.bounds.min[k] - ball.bounds.min[k]) < 0.08 * d && Math.abs(s.bounds.max[k] - ball.bounds.max[k]) < 0.08 * d, 'bounds kept');
  }
});
test('determinism: same input → same bytes', () => {
  const mk = () => MK.simplify(MK.merge(MK.sphere({ r: 1, detail: 2 }), MK.capsule({ r: 0.2, h: 2 }), MK.box({ size: 0.7, bevel: 0.05 })), 0.5);
  same(mk(), mk());
});

for (const p of perf) console.log('perf: ' + p);
console.log(process.exitCode ? 'meshkit: FAILED' : `meshkit: ${passed} tests passed`);
