/* The folded paper of the air (fx-paper, fx-arts, fx-journey, fx-moments) without a GPU: a stub takes the instance buffers, the numbers are read back.
   Every fold opens from a flat sheet to its figure with finite corners, at three levels; a ring's sheet is whole, torn open in the middle, whole again;
   the 24 flowers of the bells differ; every big moment lives and ends. Usage: node tests/fx.test.cjs */
'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), root = path.join(__dirname, '..'), WB = require('./load.cjs'), M = require(path.join(root, 'src/manifest.js'));
WB.view = WB.view && WB.view.camera ? WB.view : { addModule() {}, module: () => null, camera: { right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, 1], fov: 1 }, size: () => ({ w: 1440, h: 810 }), page() {} };
for (const f of ['src/gl/colour.js', 'src/render/paperkit.js', 'src/render/fx-paper.js', 'src/render/fx-arts.js', 'src/render/fx-journey.js', 'src/render/fx-moments.js']) { assert.ok(M.files.render.includes(f) || Object.values(M.files).some((L) => L.includes(f)), f + ' is in the manifest'); require(path.join(root, f)); }
const FP = WB.fxPaper, FA = WB.fxArts, FJ = WB.fxJourney, FM = WB.fxMoments, { pen } = FP; let fac = null, n = 0; const ok = (m) => console.log(`  ✓ ${m}`);
const g = { counters: { draws: 0, tris: 0 }, state() {}, program: () => ({ use() {}, set() {} }), instances: (l, max) => ({ max, update(d, k) { this.data = d; this.n = k; }, dispose() {} }), mesh: (d, o) => ({ inst: o && o.instances, draw(k) { if (!d.idx && this.inst && this.inst.data && this.inst.data.length === 5600 * 24) { fac = this.inst.data; n = k; } }, dispose() {} }) };
FP.init(g); let ix = 0, t = 10;
const s = WB.sim.create('normal'); WB.game = WB.game || {}; WB.game.sim = () => s;
/** One frame: what `fn` puts → the facets as numbers. */
function frame(fn, dt = 1 / 60, eye = [0, 2, -10]) { t += dt; fac = null; n = 0; const f = { index: ++ix, time: t, dt, q: { index: 2, name: 'high' }, eye, width: 1440, height: 810, env: { night: 0 }, sim: s, events: [], ui: {}, addLight() {}, cullSphere: () => true }; FP.begin(f); fn(f); FP.flush(f); const d = fac ? fac.slice(0, n * 24) : new Float32Array(0); for (const v of d) assert.ok(Number.isFinite(v), 'a corner that is no number'); return d; }
const facets = (d) => d.length / 24, reach = (d) => { let r = 0; for (let o = 0; o < d.length; o += 24) for (const k of [0, 4, 8]) r = Math.max(r, Math.hypot(d[o + k], d[o + k + 1], d[o + k + 2])); return r; };

{ // ---- the folds
  const F = FA.FIG, draw = { lamp: (o, l) => F.lamp(o, 0.4, l, 0), wheel: (o, l) => F.wheel(o, 4 + 2 * l, l, false), leopard: (o, l) => F.leopard(o, 0.5, l, 1), knot: (o, l) => F.knot(o, l), double: (o, l) => F.double(o, l, 0), snow: (o, l) => F.snow(o, l, 0), bow: (o, l) => F.bow(o, 0.5, l), arrow: (o, l) => F.arrow(o, l, 1), moon: (o, l) => F.moon(o, l, 0.6), bell: (o, l) => F.bell(o, l, 0) }; let most = 0;
  for (const [id, fn] of Object.entries(draw)) for (let l = 0; l < 3; l++) { let last = 0; for (const o of [0, 0.15, 0.5, 0.85, 1]) { const d = frame(() => { FA.pose(0, 0, 0, 0, 0, 1, 0, 1, 0, 1); fn(o, l); }); last = facets(d); most = Math.max(most, last); assert.ok(reach(d) < 4, `${id} ${l} at ${o} stays a figure (${reach(d).toFixed(1)})`); } assert.ok(last >= 4 && last <= 260, `${id} ${l}: ${last} facets`); }
  ok(`ten figures × 3 levels × 5 moments of folding: finite, ≤ ${most} facets each`);
}
{ // ---- a mirror ends with the fold it was made in
  const W = FP.col('white'), G = FP.col('way'), near = (a, b) => Math.abs(a - b) < 1e-5; const d = frame(() => { FA.pose(0, 0, 0, 1, 0, 0, 0, 1, 0, 1); pen.paper(W, G); pen.push(); pen.mirror(); pen.tri(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1); pen.pop(); pen.tri(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1); });
  assert.equal(facets(d), 2); assert.ok(near(d[5], 1) && near(d[8], 1), 'inside the mirror the corners turn round, so the front stays the front'); assert.ok(near(d[24 + 4], 1) && near(d[24 + 9], 1) && d[24 + 3] === d[3], 'after pop they keep their order'); ok('pop ends a mirror');
}
{ // ---- a ring's sheet
  const co = { id: 'test', r: 9, pts: [{ x: 0, y: 0, z: 0 }] }, nrm = { x: 0, y: 0, z: 1 }, P = s.p; P.pos.x = 0.5; P.pos.y = 0.4; P.pos.z = -60; P.vel.x = 0; P.vel.y = 0; P.vel.z = 42; const put = (since) => frame(() => FM.hoop(co, 0, nrm, since, 20, 1, s, false));
  /** facets that still close the way: a corner nearer than 3.2 m to the axis, flat in the ring */
  const shut = (d) => { let k = 0; for (let o = 0; o < d.length; o += 24) for (const c of [0, 4, 8]) if (Math.hypot(d[o + c], d[o + c + 1]) < 3.2 && Math.abs(d[o + c + 2]) < 2.5) { k++; break; } return k; };
  const whole = put(99); assert.ok(facets(whole) >= 24 && shut(whole) >= 8, 'whole: the sheet closes the ring'); P.pos.z = -4; const drawn = put(99); let zmin = 0; for (let o = 0; o < drawn.length; o += 24) for (const c of [2, 6, 10]) zmin = Math.min(zmin, drawn[o + c]); assert.ok(zmin < -0.9, 'just before she comes it is drawn toward her: ' + zmin.toFixed(2));
  P.pos.z = 0.4; put(99); assert.ok(FM.torn(co, 0) < 1, 'through the plane of the ring: torn, whoever counts the rings'); for (let i = 0; i < 24; i++) put(99); const torn = put(99); assert.equal(shut(torn), 0, 'after 0.4 s the way is open'); assert.ok(reach(torn) < 20, 'and the flaps hang on the hoop');
  P.pos.z = 80; for (let i = 0; i < 10; i++) frame(() => FM.hoop(co, 0, nrm, 99, 20, 1, s, false), 1); const again = put(99); assert.ok(FM.torn(co, 0) === 99 && shut(again) >= 8, 'whole again after 9 s');
  for (let i = 0; i < 40; i++) { t += 9.3 + i * 0.0173; const sg = i & 1 ? 1 : -1; P.vel.z = 40 * sg; P.pos.z = -0.4 * sg; put(99); P.pos.z = 0.3 * sg; put(99); P.pos.z = 1 * sg; put(99); assert.ok(FM.torn(co, 0) < 0.1, 'torn at any time of the clock, from either side: ' + t.toFixed(3)); }
  ok('a ring: whole, drawn toward her, torn open in the middle, whole again');
}
{ // ---- the flowers of the bells
  const L = FJ.FLOWER; assert.equal(L.length, 24); const seen = new Set(); for (let i = 1; i <= 24; i++) { const q = L[i - 1]; seen.add([q.n, q.a, q.b, q.s].join()); const d = frame(() => { FA.pose(0, 0, 0, 1, 0, 0, 0, 1, 0, 1); FJ.blossom(i, 1, 0); }); assert.ok(facets(d) >= 5 && facets(d) < 420, 'a flower of ' + facets(d)); } assert.equal(seen.size, 24, 'no two alike'); ok('24 flowers, no two alike');
}
{ // ---- the folds out in the world, and the crests beside a low flight: finite from the first frame to the last, near her, under a ceiling
  s.phase = 'explore'; const P = s.p; let most = 0; for (const id of WB.arts.IDS || Object.keys(WB.arts.FOLD)) { FA.clear(); s.arts.cool = 0; s.arts.run = s.arts.scout = null; s.arts.worn = id; Object.assign(P.pos, { x: 0, y: 78, z: -330 }); Object.assign(P.vel, { x: 0, y: 0, z: 16 }); s.events.length = 0; WB.arts.world(s, { bomb: true }, 1 / 60); let k = 0, seen = 0; for (let i = 0; i < 90; i++) { if (i) WB.sim.step(s, {}, 1 / 60); const c = facets(frame((f) => { f.events = s.events.splice(0); FA.update(f); }, 1 / 60, [P.pos.x, P.pos.y + 2, P.pos.z - 8])); k = Math.max(k, c); const q = FP.stats(); seen = Math.max(seen, q.facets + q.cuts); } most = Math.max(most, k); assert.ok(k < 900, `${id} in the world: ${k} facets`); assert.ok(seen > 5, `${id} is seen in the world: ${seen} pieces`); }
  const M = WB.world.MIRROR; FA.clear(); FM.clear(); let on = 0, top = 0; for (let i = 0; i < 80; i++) { Object.assign(P.pos, { x: M.x - 60 + i * 0.7, y: M.level + 1.6, z: M.z }); Object.assign(P.vel, { x: 42, y: 0, z: 0 }); P.low = 1; top = Math.max(top, facets(frame((f) => FM.update(f), 1 / 60, [P.pos.x - 8, P.pos.y + 2, P.pos.z]))); on = Math.max(on, FM.CR.filter((c) => c.on).length); } assert.ok(on > 8 && top < 1100, `two rows of crests: ${on}, ${top} facets`); FM.clear(); s.lit.add('way.fair'); Object.assign(P.pos, { x: 24, y: 48, z: -342 }); const CM = WB.view.camera, f0 = CM.fwd; CM.fwd = [0.2, 0.1, -0.97]; const lamps = facets(frame((f) => FJ.update(f), 1 / 60, [22, 51, -332])); CM.fwd = f0; s.lit.delete('way.fair'); assert.ok(lamps > 60 && lamps < 900, 'lamps along the way home: ' + lamps); ok(`ten folds in the world ≤ ${most} facets, ${on} crests beside a skim ≤ ${top}`);
}
{ // ---- the big moments
  s.phase = 'explore'; for (const kind of ['cloud', 'land', 'leap', 'pleats', 'loop']) { FM.clear(); FM.demo(kind); let most = 0, frames = 0; while (FM.PC.some((p) => p.on) && frames < 200) { most = Math.max(most, facets(frame((f) => FM.update(f)))); frames++; } assert.ok(most > 10 && frames > 20 && frames < 120, `${kind}: ${most} facets, ${frames} frames`); }
  WB.feel = { rush: 0, settings: { reduced: true, flash: 1 }, bump() {} }; assert.equal(FM.print(s), false, 'no print with reduced motion'); WB.feel.settings = { flash: 0.3 }; assert.equal(FM.print(s), false, 'nor with little flash'); FM.clear(); WB.feel.settings = { flash: 1 }; t += 2; frame(() => {}); assert.equal(FM.print(s), true); assert.equal(FM.print(s), false, 'and never twice within 0.6 s'); ok('five moments live and end; the print keeps its limits');
}
console.log('FX PASS');
