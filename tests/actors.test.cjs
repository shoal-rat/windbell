/* WB.charkit + cast tests: node tests/actors.test.cjs — every figure has its own drawing, is cut into a clean flat picture from all sides,
   poses without NaN, keeps its springs attached; the townsfolk are taken once and stay. */
const path = require('node:path');
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
const manifest = require(path.join(__dirname, '../src/manifest.js'));
const need = /paperkit|meshkit|charkit|cast\/|cards/;
WB.view = WB.view || { camera: { fov: 0.94, fwd: [0, 0, 1], up: [0, 1, 0] }, q: {}, addModule() {} };
for (const f of manifest.files.render.filter((f) => need.test(f))) require(path.join(__dirname, '..', f));
const CK = WB.charkit;
let passed = 0;
function test(name, fn) { try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1; } }

// round 6a: every WB.cast id has its own definition (鲲 is a creature of the cloud sea, not a figure)
const ids = WB.cast.ids.filter((id) => WB.cast.get(id).role !== 'creature');
test('every WB.cast id has its own definition', () => { assert.ok(ids.length >= 17); for (const id of ids) assert.ok(CK.defs[id], id); assert.ok(CK.defs.generic); });
test('every WB.cast id has its own papers', () => { for (const id of ids) { const q = WB.colour.FOLK[id]; assert.ok(q && Object.keys(q).length >= 2, id); } });

const cases = [...ids.map((id) => [id, id]), ['generic', 'liezi']], TRI = new Float32Array(4000 * 12);
for (const [id, who] of cases) {
  const T = CK.get(id, who);
  // [8a] figures are flat cut-outs now: the pins on the solid meshes (triangles of the hi / lo build, skin weights, baked occlusion in the
  // face, albedo per vertex) are replaced by pins on the picture: size, piece count, flat papers
  test(id + '/' + who + ' is a clean flat picture from eight sides', () => {
    const f = CK.instance(T), h = T.sk.h; CK.setRoot(f, 0, T.sk.J[1], 0, 0, 0, 0); for (let i = 0; i < 40; i++) CK.pose(f, 1 / 30, { wx: 0, wz: 0, t: i / 30 });
    for (let q = 0; q < 8; q++) {
      const b = CK.cut(f, q * Math.PI / 4, 0, true); assert.ok(b.n >= 90 && b.n <= 1400, 'cut triangles ' + b.n + ' from ' + q);
      assert.ok(b.y1 - b.y0 > h * 0.7 && b.y1 - b.y0 < Math.max(4.6, h * 3) && b.x1 - b.x0 < Math.max(5, h * 3.4), 'size ' + (b.x1 - b.x0).toFixed(2) + ' × ' + (b.y1 - b.y0).toFixed(2));
      const n = CK.emit(TRI, 0, 0, 0, 1, 0, 0, 4000), papers = new Set(); assert.ok(n > b.n && n <= 3600, 'drawn ' + n);
      for (let i = 0; i < n; i++) { for (let k = 0; k < 12; k++) assert.ok(Number.isFinite(TRI[i * 12 + k]), 'NaN in triangle ' + i); if (TRI[i * 12 + 11] === 1) papers.add([8, 9, 10].map((k) => TRI[i * 12 + k].toFixed(2)).join()); }
      assert.ok(papers.size >= 5 && papers.size <= 60, 'flat tones ' + papers.size);
    }
  });
  test(id + '/' + who + ' poses and runs its springs without NaN', () => {
    const f = CK.instance(T), env = { wx: 3, wz: 1, t: 0 };
    for (let i = 0; i < 240; i++) {
      env.t = i / 60;
      CK.setRoot(f, Math.sin(i * 0.05) * 20, 30, i * 0.4, i * 0.01, 0, 0);
      CK.aim(f, 'uarmR', -1.2 * Math.sin(i * 0.1), 0, 0.3);
      CK.pose(f, 1 / 60, env);
    }
    for (let i = 0; i < f.skin.length; i++) assert.ok(Number.isFinite(f.skin[i]), 'skin NaN at ' + i);
    // spring chains stay attached (root jump resets them, no explosion)
    for (let c = 0; c < T.chains.length; c++) { const p = CK.chainPoint(f, T.chains[c].name, 1, [0, 0, 0]); if (p) assert.ok(Math.hypot(p[0] - f.rootP[0], p[1] - f.rootP[1], p[2] - f.rootP[2]) < 6, T.chains[c].name); }
  });
}
test('joint springs settle (overshoot, then rest at the target)', () => {
  const f = CK.instance(CK.get('traveller', 'traveller')), i = f.type.nameIdx.head * 3;
  let peak = 0;
  for (let k = 0; k < 120; k++) { CK.aim(f, 'head', 0, 0.8, 0, 8); CK.pose(f, 1 / 60, null); peak = Math.max(peak, f.C[i + 1]); }
  assert.ok(peak > 0.8 && peak < 0.95, 'peak ' + peak); assert.ok(Math.abs(f.C[i + 1] - 0.8) < 0.01, 'rest ' + f.C[i + 1]);
});
test('every expression is there', () => { assert.ok(Object.keys(CK.EXPR).length >= 5); });
test('the traveller is made to be seen from behind: hat, cape and charm at her back', () => {
  const t = CK.get('traveller', 'traveller'); assert.ok(t.nameIdx.hat !== undefined); for (const n of ['scarf0', 'scarf1', 'charm', 'cape2']) assert.ok(t.chainIdx[n] !== undefined, n);
  const z = (n) => t.chains[t.chainIdx[n]].pts[0][2]; assert.ok(z('charm') < -0.05 && z('cape2') < -0.05, 'charm ' + z('charm') + ' cape ' + z('cape2'));
  // from behind she is light against the ground: the cape's cream covers more than her dark papers
  const f = CK.instance(t); CK.setRoot(f, 0, t.sk.J[1], 0, 0, 0, 0); for (let i = 0; i < 40; i++) CK.pose(f, 1 / 30, { wx: 0, wz: 0, t: i / 30 });
  const N = 120, M = new Float32Array(N * N).fill(-1), b = CK.cut(f, Math.PI, 0, false), k = N / Math.max(b.x1 - b.x0, b.y1 - b.y0), n = CK.emit(TRI, 0, b.x0, b.y0, k, 0, 0, 4000); let light = 0, dark = 0;
  for (let i = 0; i < n; i++) { // painted in the drawing order: what the eye sees
    const o = i * 12; if (TRI[o + 11] !== 1) continue; const [x0, y0, x1, y1, x2, y2] = TRI.subarray(o, o + 6), ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!ar) continue;
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2))); y <= Math.min(N - 1, Math.max(y0, y1, y2)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2))); x <= Math.min(N - 1, Math.max(x0, x1, x2)); x++) {
      const u = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / ar, v = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / ar; if (u >= 0 && v >= 0 && u + v <= 1) M[y * N + x] = TRI[o + 9] ** 2; }
  }
  for (const y of M) if (y > 0.35) light++; else if (y >= 0 && y < 0.12) dark++;
  assert.ok(light > dark, `light ${light} dark ${dark} px`);
});
test('townsfolk: ten types in three views, each with a trade of its own', () => {
  const F = WB.folk; assert.ok(F.N >= 8 && F.N <= 10 && F.TRADE.every((i) => i >= 0 && i < F.N));
  for (const id of F.TYPES) { const f = F.figure(id); for (let v = 0; v < 3; v++) { const b = CK.cut(f, v * Math.PI / 2, 0, true); assert.ok(b.n > 60 && b.x1 > b.x0 && b.y1 - b.y0 > 0.8, id + ' view ' + v); } }
});
// ---- [cast] 8r
test('a frame without time breaks nothing; a strip that lost its numbers starts again', () => {
  const t = CK.get('traveller', 'traveller'), f = CK.instance(t), env = { wx: 0.3, wz: 0.1, t: 0 }, p = [0, 0, 0], ok = () => t.chains.every((c) => CK.chainPoint(f, c.name, -1, p) && p.every(Number.isFinite));
  CK.setRoot(f, 0, t.sk.J[1], 0, 0, 0, 0); for (let i = 0; i < 10; i++) CK.pose(f, 1 / 60, env);
  for (const dt of [0, -0.01, NaN, 5]) { CK.pose(f, dt, env); assert.ok(ok(), 'dt ' + dt); }
  f.air[0] = NaN; CK.pose(f, 1 / 60, env); f.air[0] = 0; CK.pose(f, 1 / 60, env); assert.ok(ok(), 'after a lost number');
});
test('feet stand on the ground as it is drawn (WB.ground), not on the facet alone', () => {
  const W = WB.world, G = WB.ground; assert.ok(G && G.lift); let far = 0, n = 0;
  for (const m of W.npcs) { const a = G.lift(m.pos.x, m.pos.z, m.pos.y), b = WB.fold.lift(m.pos.x, m.pos.z, m.pos.y); assert.ok(Number.isFinite(a) && Math.abs(a - b) < 0.7, m.id); n++; if (Math.abs(a - b) > 0.05) far++; }
  assert.ok(n > 20 && far < n / 3, far + ' of ' + n);
  const isl = W.get('island', 'start'), s = W.surface(-0.91, -171.88, 6), d = G.top(isl, -0.91, -171.88, s.y) - s.y; assert.ok(d > 0.4 && d < 0.6, 'the climbing path by the first gate: ' + d.toFixed(2)); // a fox cub sat in the paving there
});
test('townsfolk stand on their lanes: nobody in the hill, a wall, a counter; shop keepers behind theirs', () => {
  require('../src/render/life-mesh.js'); require('../src/render/life.js'); const W = WB.world, F = WB.lifeView.folkPlace(), town = W.islands.find((i) => i.id === 'lanterns.town'), shops = W.props(town).filter((p) => p.kind === 'westhouse' && p.shop > 0), n = [0, 0, 0, 0];
  const counter = (x, z, y) => shops.some((q) => { const dx = x - q.x, dz = z - q.z, c = Math.cos(q.rot), s = Math.sin(q.rot), v = s * dx + c * dz - q.d / 2; return Math.abs(q.y - y) < 2 && Math.abs(c * dx - s * dz) < q.w / 2 && v > -0.02 && v < 1.0; });
  for (const f of F) { n[f.kind]++; for (let k = 0; k <= (f.kind === 1 ? 10 : 0); k++) { const x = f.ax + (f.bx - f.ax) * k / 10, z = f.az + (f.bz - f.az) * k / 10; assert.ok(!counter(x, z, f.y), 'in a counter ' + f.kind + ' ' + x.toFixed(1) + ' ' + z.toFixed(1)); if (f.fix) continue; const g = W.surface(x, z, f.y + 1.5); assert.ok(g && Math.abs(g.y - f.y) < 0.7 && !W.inside(x, g.y + 0.9, z, 0.2), 'kind ' + f.kind + ' at ' + x.toFixed(1) + ' ' + z.toFixed(1)); } }
  assert.ok(n[0] >= 8 && n[1] >= 12, n.join(' '));
});
test('a new direction turns the card like a page, and nobody lies across the lens', () => {
  const T = WB.cards && WB.cards.turnOf; if (!T) return; const e = (d) => ({ kind: 'npc', d, open: 1 });
  assert.strictEqual(T(e(9), { res: 0, turn: 0, dir: 1 }), 0); assert.ok(T(e(9), { res: 0, turn: 0.75, dir: 1 }) > 0.7 && T(e(9), { res: 0, turn: 0.25, dir: 1 }) < -0.7, 'the page turn');
  assert.ok(T(e(2.2), { res: 0, turn: 0, dir: 1 }) > 0.9 && T(e(1.5), { res: 0, turn: 0, dir: 1 }) > 9 && T({ kind: 'traveller', d: 2.4, open: 1 }, { res: 0, turn: 0, dir: 1 }) === 0);
});
// [duelview] 8s: outside a duel the traveller now grows too (1 up to 8 m, 1.55 from 15 m on: at full wind she carries the picture); in a duel she never does, as before
test('a keeper far away is drawn larger; the traveller too, but never in a duel', () => {
  const g = WB.cards && WB.cards.grow; if (!g) return; const k = (d) => g({ kind: 'keeper', d }), t = (d, free) => g({ kind: 'traveller', d }, free);
  assert.ok(Math.abs(k(10) - 1) < 1e-6 && Math.abs(k(60) - 2.2) < 1e-6 && k(30) > k(20) && k(20) > 1);
  for (const d of [3, 8, 14, 60]) assert.strictEqual(t(d, 0), 1); assert.ok(t(7, 1) === 1 && Math.abs(t(16, 1) - 1.55) < 1e-6 && t(12, 1) > 1.1 && t(12, 1) < 1.5);
});
// [duelview] 8s: 精卫 flew her errand out to sea (34 m) in the middle of her own duel, the ring and the rules stayed behind
test('in a duel every keeper is drawn where the rules say she is, her face to the traveller', () => {
  const H = { angDiff: (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)) }, actors = path.join(__dirname, '../src/render/actors.js'); if (!WB.actors) { try { require(actors); } catch (e) { WB.actors = { helpers: H }; } }
  for (const id of Object.keys(WB.duel.keepers)) {
    const f = CK.instance(CK.get(id, id)), boss = { id, pos: { x: 0, y: 50, z: 40 }, hp: 1, hit: 0, bound: 0 }, p = { pos: { x: 0, y: 50, z: 0 }, vel: { x: 0, y: 0, z: 0 } }, s = { phase: 'fight', boss, p, duel: {}, events: [] };
    const st = {}, e = { id: 'k', who: id, kind: 'keeper', ref: boss, st, seed: 0.37, x: 0, y: 49, z: 40, d: 42, fig: f }, c = { dt: 1 / 60, t: 0, s, frame: {}, ev: [], p, e, fig: f, tp: p.pos, rel: { yaw: Math.PI, pitch: 0, dist: 40 }, light() {}, ripple() {}, low: false }; let far = 0, away = 0;
    for (let i = 0; i < 1500; i++) {
      const a = i / 120; e.x = boss.pos.x = 10 * Math.sin(a); e.z = boss.pos.z = 40 + 6 * Math.cos(a * 1.3); e.y = 49; c.t = i / 60; c.rel.yaw = Math.atan2(-e.x, -e.z); f.scale = 2.1;
      f.type.spec.motion(f, c, st, e); CK.pose(f, 1 / 60, { wx: 0, wz: 0, t: i / 60 }); if (i < 60) continue; far = Math.max(far, Math.hypot(f.rootP[0] - boss.pos.x, f.rootP[2] - boss.pos.z)); away = Math.max(away, Math.abs(H.angDiff(f.ry, c.rel.yaw)));
    }
    assert.ok(far < 0.6, id + ' is drawn ' + far.toFixed(1) + ' m beside her place'); assert.ok(away < 1.6, id + ' turns her back');
  }
});
console.log(`actors: ${passed} passed`);
