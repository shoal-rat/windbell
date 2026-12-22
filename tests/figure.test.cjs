/* WB.figure tests: node tests/figure.test.cjs — every person of WB.cast and every animal of the journal has a clean small picture. */
const path = require('node:path'), assert = require('node:assert/strict');
const WB = require('./load.cjs'), man = require('../src/manifest.js');
WB.view = WB.view || { camera: { fov: 0.94, fwd: [0, 0, 1], up: [0, 1, 0] }, q: {}, addModule() {} };
for (const f of man.files.render.filter((f) => /paperkit|meshkit|charkit|cast\/|cards|actors|life-mesh/.test(f))) require(path.join(__dirname, '..', f));
require('../src/ui/figure.js');
const F = WB.figure; let n = 0;
const test = (name, f) => { try { f(); n++; console.log('  ✓ ' + name); } catch (e) { console.error('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1; } };
const clean = (q, id) => { assert.ok(q, id + ': no picture'); assert.ok(q.n > 20 && q.n < 6000, id + ': ' + q.n + ' triangles'); assert.equal(q.tri.length, q.n * 12); for (const v of q.tri) if (!Number.isFinite(v)) assert.fail(id + ': NaN'); for (let i = 0; i < q.n; i++) for (const k of [8, 9, 10]) assert.ok(q.tri[i * 12 + k] >= 0, id + ': negative colour'); assert.ok(q.x1 > q.x0 && q.y1 > q.y0, id); };
const ids = WB.cast.ids.filter((id) => WB.cast.get(id).role !== 'creature');
test('every person has a picture, her head inside it', () => { for (const id of ids) { const q = F.shape(id); clean(q, id); const [x, y, r] = q.head; assert.ok(x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1 && r > 0.03, id + ': head ' + q.head); } });
test('she faces the reader: her eyes are drawn (two dark irises near the head)', () => { for (const id of ids) { const q = F.shape(id), [x, y, r] = q.head; let dark = 0; for (let i = 0; i < q.n; i++) { const o = i * 12; if (q.tri[o + 11] < 0.5) continue; const l = q.tri[o + 8] + q.tri[o + 9] + q.tri[o + 10]; if (Math.abs(q.tri[o] - x) < r * 1.4 && Math.abs(q.tri[o + 1] - y) < r * 1.4 && l < 1.3) dark++; } assert.ok(dark >= 2, id + ': ' + dark); } });
test('every animal of the journal has a picture', () => { const kinds = WB.life.NAMES.slice(1).concat(['kun']).filter((k, i, a) => k && a.indexOf(k) === i); assert.ok(kinds.length >= 13); for (const k of kinds) { assert.ok(F.hasBeast(k), k); clean(F.fold(k), k); } });
test('a shape is made once and kept', () => { assert.equal(F.shape('xianyue'), F.shape('xianyue')); assert.equal(F.fold('deer'), F.fold('deer')); });
test('an unknown name gives nothing, never an exception', () => { assert.equal(F.has('nobody'), false); assert.equal(F.shape('nobody'), null); assert.equal(F.fold('nothing'), null); });
console.log('figure: ' + n + ' checks passed');
