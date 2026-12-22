/* WB.camera tests: node tests/camera.test.cjs — who is where on the picture (docs/api/camera.md): the keeper under 凝, the lean without it, tight places,
   the upright phone, her shade while she floats. Pure: a sim, the camera, a projection; no page. */
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
require('../src/render/camera.js');
const C = WB.camera, W = WB.world, S = WB.sim, DEG = 180 / Math.PI;
let passed = 0;
function test(name, fn) { try { fn(); passed++; } catch (e) { console.error('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1; } }
const rig = () => ({ eye: [0, 0, 0], fwd: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], yaw: 0, pitch: 0, roll: 0, fov: 1 });
/** A point on the picture: x −1 … 1 to the right, y −1 … 1 upward, z metres in front of the eye. */
function on(cam, P, asp) { const e = cam.eye, X = P.x - e[0], Y = P.y - e[1], Z = P.z - e[2], d = (v) => X * v[0] + Y * v[1] + Z * v[2], z = d(cam.fwd), T = Math.tan(cam.fov / 2) * Math.max(0.05, z); return { x: d(cam.right) / T / asp, y: d(cam.up) / T, z }; }
function duel(id, w, h) {
  const g = W.gates.find((q) => q.boss === id), s = S.create('normal'), p = s.p; s.lit.add('moon.arrived'); Object.assign(p.pos, { x: g.arena.x, y: g.arena.y + 30, z: g.arena.z - 25 }); const sp = g.spawn || g.arena; p.yaw = Math.atan2(sp.x - p.pos.x, sp.z - p.pos.z); S.startDuel(s, g);
  const st = C.create(), cam = rig(); let i = 0; return { s, p, st, cam, asp: w / h, step(inp) { p.inv = 1; S.step(s, inp || {}, 1 / 60); s.events.length = 0; C.update(st, s, {}, 1 / 60, cam, { time: i / 60, index: i++, dt: 1 / 60, sim: s, events: [], width: w, height: h }); } };
}
test('under 凝 the keeper stands in the upper half, she herself in the lower third, never one before the other', () => {
  for (const id of ['xianyue', 'zhinu', 'tiye']) { const d = duel(id, 1440, 810); let n = 0, up = 0, low = 0, lap = 0;
    for (let i = 0; i < 900 && d.s.phase === 'fight'; i++) { d.step({ focus: true, right: Math.sin(i / 90) > 0 ? 1 : -1, up: Math.sin(i / 140) > 0.6 ? 0.6 : 0 }); if (i < 120) continue; const K = on(d.cam, d.s.focusTarget || d.s.boss.pos, d.asp), P = on(d.cam, d.p.pos, d.asp); n++; if (K.z > 1 && Math.abs(K.x) < 0.8 && K.y > -0.02 && K.y < 0.85) up++; if (P.y < -0.3 && P.y > -0.86 && Math.abs(P.x) < 0.6) low++; if (Math.abs(K.x - P.x) < 0.14 && K.y - P.y < 0.35) lap++; }
    assert.ok(n > 300 && up / n > 0.9, id + ': the keeper in the upper half ' + (up / n).toFixed(2)); assert.ok(low / n > 0.95, id + ': her own place ' + (low / n).toFixed(2)); assert.ok(lap / n < 0.05, id + ': one before the other ' + (lap / n).toFixed(2)); }
});
test('without 凝 the view leans toward a keeper at the rim, ≤ 26°, ≤ 70°/s, and lets go when the player steers', () => {
  const d = duel('xianyue', 1440, 810), p = d.p; for (let i = 0; i < 60; i++) d.step({}); const b = d.s.boss.pos; let most = 0, fast = 0, last = 0;
  p.yaw = Math.atan2(b.x - p.pos.x, b.z - p.pos.z) - 1.0; d.step({}); for (let i = 0; i < 150; i++) { d.step({}); most = Math.max(most, Math.hypot(d.st.lean, d.st.leanp)); fast = Math.max(fast, Math.abs(d.st.lean - last) * 60); last = d.st.lean; }
  assert.ok(most > 0.12 && most <= C.LEAN.max + 0.02, 'leans ' + (most * DEG).toFixed(1) + '°'); assert.ok(fast <= C.LEAN.speed * 1.05, (fast * DEG).toFixed(0) + '°/s'); assert.equal(Math.sign(d.st.lean), 1);
  const from = Math.abs(d.st.lean); for (let i = 0; i < 30; i++) d.step({ look: -1 }); assert.ok(Math.abs(d.st.lean) < from * 0.3, 'let go: ' + (d.st.lean * DEG).toFixed(1) + '°');
});
test('on an upright phone she stands above the thumbs, the keeper above her', () => {
  const d = duel('xianyue', 390, 844); let n = 0, a = 0, k = 0; for (let i = 0; i < 420; i++) { d.step({ focus: true, right: Math.sin(i / 90) > 0 ? 1 : -1 }); if (i < 120) continue; n++; const P = (1 - on(d.cam, d.p.pos, d.asp).y) / 2, K = (1 - on(d.cam, d.s.boss.pos, d.asp).y) / 2; if (P > 0.68 && P < 0.81) a++; if (K > 0.18 && K < 0.46) k++; }
  assert.ok(a / n > 0.95, 'she at 72–80 % of the height: ' + (a / n).toFixed(2)); assert.ok(k / n > 0.9, 'the keeper at 20–45 %: ' + (k / n).toFixed(2));
});
test('in tight places the eye is never in a wall and she stays on the picture', () => {
  for (const [n, x, y, z, yaw] of [['bridge', -1000, 157, 741, -1.1], ['cave', 542.8, 249, 1940.6, 0], ['lane', 467.3, 58.1, -1802.4, 1.05], ['stilts', 518.8, 6.5, -1716.3, 0], ['vine', -1888, 28, -1322, 1.2], ['crevice', -1469.5, 220.9, -208.3, 0]]) {
    const s = S.create('normal'), p = s.p, st = C.create(), cam = rig(); Object.assign(p.pos, { x, y, z }); p.vel = { x: 0, y: 0, z: 0 }; p.yaw = yaw; p.pitch = 0;
    for (let i = 0; i < 150; i++) { C.update(st, s, {}, 1 / 60, cam, { time: i / 60, index: i, dt: 1 / 60, sim: s, events: [], width: 1440, height: 810 }); if (i < 20) continue; const P = on(cam, p.pos, 1.78); assert.ok(!W.inside(cam.eye[0], cam.eye[1], cam.eye[2], 0.02), n + ': the eye in a wall'); assert.ok(P.z > 0.6 && Math.abs(P.x) < 0.95 && Math.abs(P.y) < 0.97, n + ': she is off the picture'); }
  }
});
test('floating low she sees her own shade on the ground', () => {
  const g = { y: W.surface(4, -172, 60).y }; for (const up of [1.7, 2.4, 3]) { const s = S.create('normal'), p = s.p, st = C.create(), cam = rig(); Object.assign(p.pos, { x: 4, y: g.y + up, z: -172 }); p.vel = { x: 0, y: 0, z: 0 }; p.yaw = 0.5; p.pitch = 0; p.ground = g.y;
    for (let i = 0; i < 300; i++) C.update(st, s, {}, 1 / 60, cam, { time: i / 60, index: i, dt: 1 / 60, sim: s, events: [], width: 1440, height: 810 }); const q = on(cam, { x: 4, y: g.y, z: -172 }, 1.78); assert.ok(q.z > 1 && q.y > -0.98 && Math.abs(q.x) < 0.9, up + ' m up: the shade at ' + q.y.toFixed(2)); }
});
console.log(`camera: ${passed} passed`);
