/* litter (owner: near): the small things on the ground, in Node (no GL): what they are made of and where they may lie.
   Loads the pure group, then colour, palette, paperkit, flora and litter against a stub view. Run: node tests/litter.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const WB = globalThis.WB = require('./load.cjs');
let mod = null, n = 0;
const V = WB.view = WB.view || {}; V.q = { index: 2 }; V.addModule = (m) => { if (m.slot === 'litter') mod = m; };
WB.glsl = WB.glsl || {};
for (const [k, f] of [['colour', 'gl/colour'], ['palette', 'gl/palette'], ['paperkit', 'render/paperkit'], ['flora', 'render/flora'], ['litter', 'render/litter']])
  if (!WB[k]) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), { filename: f });
const ok = (m) => console.log(`  ✓ ${++n}. ${m}`), W = WB.world, L = WB.litter, C = {};

// ---- what they are made of
const A = L._.buildAll(), byFirst = new Map();
for (const k in L.KIND) {
  const w = A.where[L.KIND[k].id]; assert(w.length >= 5, `${k}: ${w.length} individuals`);
  for (const [first, count] of w) { assert(count > 0 && count <= 64, `${k}: ${count} facets`); byFirst.set(first, k); }
}
for (const x of A.data) assert(Number.isFinite(x), 'a facet holds an invalid number');
assert(A.n < 3600, 'facets ' + A.n);
ok(`${Object.keys(L.KIND).length} kinds, at least five individuals each, ${A.n} facets`);

// ---- where they lie
mod.init({ texture: () => ({}), program: () => ({}), instances: () => ({ update() {} }), mesh: () => ({ draw() {} }), gl: { getExtension: () => null } });
const bed = (isl, ix, iz) => { const t = { isl, ix, iz, x0: ix * 8, z0: iz * 8 }; L._.fill(t); return t; };
const PLACES = { home: [9, -200], pond: [70, -24], pillars: [-1032, 751], ridge: [-1330, -240], maple: [-461, -1352], wisteria: [-1863, -1375], terraces: [875, -639], lanterns: [431, -1753], mirror: [1313, 439], frost: [480, 1665], vista: [16, 900], moon: [79, 1376] };
const rule = [...W.bells, ...W.gates.map((q) => q.arena), ...W.npcs].map((p) => p && (p.pos || p)).filter((p) => p && Number.isFinite(p.x)); assert(rule.length > 30, 'rule spots ' + rule.length);
const seen = new Set();
for (const name in PLACES) {
  const [x, z] = PLACES[name], s = W.surface(x, z, 1e9); assert(s && s.island, name + ': no ground'); const isl = s.island, kinds = new Set(); let things = 0, off = 0, m = 0;
  for (let j = -3; j < 3; j++) for (let i = -3; i < 3; i++) {
    const t = bed(isl, Math.floor(x / 8) + i, Math.floor(z / 8) + j); if (!t.data) continue; things += t.things;
    for (let q = 0; q < t.n; q++) {
      const o = q * 12, px = t.data[o], py = t.data[o + 1], pz = t.data[o + 2], k = byFirst.get(t.data[o + 5]); if (!k) continue;   // the second patch of a larger thing
      kinds.add(k); seen.add(k); W.cover(isl, px, pz, C);
      assert(C.m > 0.3, `${name}: ${k} beyond the rim (m ${C.m.toFixed(2)})`);
      assert(!(C.water > 0.02), `${name}: ${k} in the water`);
      const y = WB.fold.top(isl, px, pz, W.sample(isl, px, pz, {}).top); off += Math.abs(py - y); m++; assert(Math.abs(py - y) < 0.3, `${name}: ${k} floats ${(py - y).toFixed(2)} m`);
      for (const p of rule) if (Math.abs(p.y === undefined ? 0 : p.y - py) < 6) assert(Math.hypot(p.x - px, p.z - pz) > 1, `${name}: ${k} on a bell, a gate or a person`);
    }
  }
  assert(off / Math.max(m, 1) < 0.03, `${name}: ${(off / m).toFixed(3)} m off the sheet on average`);   // fold.top from the fast sample: a few cm at a crease
  assert(things > 60, `${name}: only ${things} things on 48 × 48 m`); assert(kinds.size >= 4, `${name}: only ${[...kinds]}`);
}
ok('twelve places: dry, on the sheet, off bells, gates and people, at least four kinds each');
assert(seen.size > 24, 'kinds in use ' + seen.size);
const isl = W.surface(9, -200, 1e9).island, a = bed(isl, 1, -25), b = bed(isl, 1, -25);
assert(a.n > 0 && a.n === b.n && a.data.every((v, i) => v === b.data[i]));
ok('the same bed twice: the same things');
console.log('litter tests passed');
