/* water (owner: water): surfaces built from W.cover and fall paths, in Node (no GL).
   Loads the pure group, then src/render/water.js + water-falls.js against a stub view. Run: node tests/water.test.cjs */
const assert = require('node:assert/strict');
const path = require('node:path');
const WB = require('./load.cjs');
WB.view = WB.view || {};                                  // stub: the module does not register without addModule
require(path.join(__dirname, '../src/render/water.js'));
require(path.join(__dirname, '../src/render/water-falls.js'));
const W = WB.world, WA = WB.water, F = WB.waterFalls;
let n = 0;
const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
const C = {};

// 1. every island with water gets a surface, islands without get none, and no sheet floats over dry low ground
const t0 = Date.now();
let wet = 0, dry = 0, verts = 0;
for (const isl of W.islands) {
  const m = WA.buildSync(isl);
  if (!m) { dry++; continue; }
  wet++;
  assert.ok(m.idx.length > 0 && m.idx.length % 3 === 0, isl.id + ': triangles');
  for (let i = 0; i < m.pos.length; i += 3) {
    const x = m.pos[i], L = m.pos[i + 1], z = m.pos[i + 2];
    W.cover(isl, x, z, C);
    const onWater = C.water > 0 && Math.abs(C.waterY - L) < 0.04;
    const underGround = C.m > 0 && C.top >= L - 0.05;            // at or under the ground: hidden or at the shore
    assert.ok(onWater || underGround, `${isl.id}: vertex ${x.toFixed(2)},${z.toFixed(2)} at ${L.toFixed(2)} floats (water ${C.water.toFixed(3)} waterY ${C.waterY.toFixed(2)} top ${C.top.toFixed(2)})`);
    verts++;
  }
  // winding: +Y faces up (CCW seen from above in right-handed maths: (b−a)×(c−a) has y > 0)
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = m.idx[t] * 3, b = m.idx[t + 1] * 3, c = m.idx[t + 2] * 3;
    const ux = m.pos[b] - m.pos[a], uz = m.pos[b + 2] - m.pos[a + 2], vx = m.pos[c] - m.pos[a], vz = m.pos[c + 2] - m.pos[a + 2];
    assert.ok(uz * vx - ux * vz > 0, isl.id + ': face up (triangle ' + t / 3 + ')');
  }
}
assert.ok(WA.buildSync(W.get('island', 'pond')), 'pond has water');
assert.equal(WA.buildSync(W.get('island', 'start')), null, 'start isle has none');
ok(`surfaces: ${wet} wet islands, ${dry} dry, ${verts} vertices checked (no floating water) in ${Date.now() - t0} ms`);

// 2. the pond surface holds exactly its six pool levels
const pond = WA.buildSync(W.get('island', 'pond'));
const levels = new Set(); for (let i = 1; i < pond.pos.length; i += 3) levels.add(pond.pos[i].toFixed(2));
const want = W.get('island', 'pond').features.filter((f) => f.type === 'pool').map((f) => f.level.toFixed(2));
assert.deepEqual([...levels].sort(), [...new Set(want)].sort());
ok(`pond: levels ${[...levels].join(' ')}, ${pond.idx.length / 3} tris, cell ${pond.cell} m`);

// 3. deterministic
const again = WA.buildSync(W.get('island', 'pond'));
assert.deepEqual(Array.from(again.pos), Array.from(pond.pos));
ok('deterministic rebuild');

// 4. falls: pond veils end in the next pool, the spill frays out over the cloud sea, nothing runs under the ground
const S = { m: 0, top: 0, bot: 0 };
for (const f of W.falls) {
  const tr = F.trace(f);
  assert.ok(tr.pts.length >= 2, f.id + ': path');
  for (const p of tr.pts) {
    for (const isl of tr.isls) { W.sample(isl, p.x, p.z, S); if (S.m > 0.3 && S.top <= p.y + 0.6) assert.ok(p.y >= S.top - 0.05, `${f.id}: point under ground`); }
  }
  if (/^pond\.\d$/.test(f.id)) assert.equal(tr.end, 'water', f.id + ' ends in a pool');
  if (f.id === 'pond.spill') { assert.equal(tr.end, 'cloud', 'spill reaches the cloud sea'); assert.ok(tr.pts[tr.pts.length - 1].y < W.CLOUD_Y + 4); }
}
ok(`falls: ${W.falls.length} traced (${W.falls.filter((f) => f.kind === 'cloud').length} cloud), all above ground`);
console.log('water tests passed');
