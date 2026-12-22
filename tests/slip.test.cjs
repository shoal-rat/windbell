/* WB.slip — she passes round posts, lanterns, shrines, counters, parasols and trunks, over or under the beams of a gate, and keeps her speed. */
const assert = require('node:assert/strict'), WB = require('./load.cjs'), W = WB.world, S = WB.slip;
const T = S.things(), NF = S.NF, DT = 1 / 60; let n = 0;
const ok = (m) => console.log(`  ok ${++n}. ${m}`);
const make = () => ({ phase: 'explore', p: { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, lane: null } });
/** Fly straight at thing i with a given miss, height above its foot and speed; returns how deep the body came into anything at the thing's own height. */
function run(i, miss, h, v, a) {
  const d = T.d, o = i * NF, s = make(), p = s.p, ux = Math.sin(a), uz = Math.cos(a), back = v * 0.7 + 3; let deep = 0, slow = 1, jump = 0;
  p.vel.x = ux * v; p.vel.z = uz * v; p.yaw = a; p.pos.x = d[o + 1] - ux * back + uz * miss; p.pos.z = d[o + 2] - uz * back - ux * miss; p.pos.y = h;
  for (let k = 0; k < (2 * back) / v / DT; k++) {
    const ox = p.pos.x, oy = p.pos.y, oz = p.pos.z; p.pos.x += p.vel.x * DT; p.pos.y += p.vel.y * DT; p.pos.z += p.vel.z * DT; S.step(s, ox, oy, oz, DT);
    const sp = Math.hypot(p.vel.x, p.vel.z) / v; slow = Math.min(slow, sp); jump = Math.max(jump, Math.hypot(p.pos.x - ox - p.vel.x * DT, p.pos.y - oy, p.pos.z - oz - p.vel.z * DT));
    if (d[o] === 0 && p.pos.y - S.H0 + 0.05 < d[o + 5] && p.pos.y + S.H1 - 0.05 > d[o + 4]) { // the way between two frames counts too
      const mx = p.pos.x - ox, mz = p.pos.z - oz, l2 = mx * mx + mz * mz || 1, t = Math.max(0, Math.min(1, ((d[o + 1] - ox) * mx + (d[o + 2] - oz) * mz) / l2)); deep = Math.max(deep, d[o + 3] - Math.hypot(ox + mx * t - d[o + 1], oz + mz * t - d[o + 2]));
    }
  }
  return { deep, slow, jump };
}
assert.ok(T.n > 250, `things ${T.n}`); ok(`${T.n} things without a wall of their own are known`);
{
  let worst = -9, at = '', slow = 1, runs = 0, jump = 0;
  for (let i = 0; i < T.n; i += 3) { const o = i * NF, d = T.d; if (d[o] !== 0) continue;
    for (const v of [3, 9, 20, 34, 46]) for (const miss of [0, 0.15, -0.4]) { const h = Math.max(d[o + 4] + 0.6 + S.H0, Math.min(d[o + 5] - 1.4, d[o + 4] + 1.6)), r = run(i, miss, h, v, (i * 0.7) % 6.28); runs++; if (r.deep > worst) { worst = r.deep; at = `${i} v ${v} miss ${miss} r ${d[o + 3].toFixed(2)}`; } if (v > 10) { slow = Math.min(slow, r.slow); jump = Math.max(jump, r.jump); } } }
  assert.ok(worst < 0.12, `her middle inside a thing by ${worst.toFixed(2)} m: ${at}`); assert.ok(slow > 0.999, `speed kept ${slow}`); ok(`${runs} straight flights at 3–46 m/s: never through (closest ${(-worst).toFixed(2)} m clear of the edge), no speed lost; biggest nudge in one step ${jump.toFixed(2)} m`);
}
{ // a gate: straight through its middle nothing changes; at the height of the beams she goes over or under
  let k = 0, bent = 0, hits = 0;
  for (let i = 0; i < T.n; i++) { const o = i * NF, d = T.d; if (d[o] !== 1) continue; k++; const a = Math.atan2(d[o + 7], -d[o + 6]);
    for (const v of [8, 30, 46]) for (const f of [-1.6, 0.2, 0.5, 0.8, 1.5]) { const s = make(), p = s.p, y = f < 0 ? d[o + 4] + f : d[o + 4] + (d[o + 5] - d[o + 4]) * f, ux = Math.sin(a), uz = Math.cos(a); p.vel.x = ux * v; p.vel.z = uz * v; p.pos.x = d[o + 1] - ux * v * 0.8; p.pos.z = d[o + 2] - uz * v * 0.8; p.pos.y = y; let side = 0;
      for (let q = 0; q < 1.4 / DT; q++) { const ox = p.pos.x, oy = p.pos.y, oz = p.pos.z; p.pos.x += p.vel.x * DT; p.pos.z += p.vel.z * DT; S.step(s, ox, oy, oz, DT); const b = (p.pos.x - d[o + 1]) * ux + (p.pos.z - d[o + 2]) * uz; side = Math.max(side, Math.abs((p.pos.x - d[o + 1]) * uz - (p.pos.z - d[o + 2]) * ux));
        if (Math.abs(b) < v * DT * 0.5 + 0.05 && p.pos.y - S.H0 + 0.06 < d[o + 5] && p.pos.y + S.H1 - 0.06 > d[o + 4]) hits++; }
      if (f < 0) bent = Math.max(bent, Math.abs(p.pos.y - y)); } }
  assert.ok(k >= 20, `gates ${k}`); assert.ok(hits <= k * 15 * 0.01, `through a beam ${hits} times`); ok(`${k} gates, ${k * 15} flights at 8–46 m/s: over or under the beams, ${hits} still clip one`);
}
{ // on foot: she can stand on a shrine's roof and slides off a lantern
  const d = T.d; let i = 0; while (!(d[i * NF] === 0 && d[i * NF + 3] > 1.2 && d[i * NF + 3] < 2)) i++; const o = i * NF, s = make(), p = s.p; p.pos.x = d[o + 1] + 0.3; p.pos.z = d[o + 2]; p.pos.y = d[o + 5] + 3;
  for (let q = 0; q < 120; q++) { const oy = p.pos.y; p.vel.y = Math.max(-9, p.vel.y - 20 * DT); p.pos.y += p.vel.y * DT; S.step(s, p.pos.x, oy, p.pos.z, DT); } assert.ok(Math.abs(p.pos.y - S.H0 - d[o + 5]) < 0.05, 'stands on the roof'); ok('she stands on the roof of a shrine');
}
{ // [bugs] a speed that is no number is left alone at once: the walk over the cells ahead would never end, and the page would stand still for good
  for (const bad of [NaN, Infinity, 1e7]) { const s = make(); s.p.pos.x = 3; s.p.vel.x = bad; assert.equal(S.step(s, 0, 5, 0, DT), false, `speed ${bad}`); } ok('a speed that is no number is left alone');
}
{ const s = WB.sim.create({}); s.p.pos.x = 0; s.p.pos.y = 5.4; s.p.pos.z = -178; s.p.vel.z = 40; let t = process.hrtime.bigint(); const N = 20000; for (let i = 0; i < N; i++) { s.p.pos.z = -178 + (i % 60); S.step(s, 0, 5.4, s.p.pos.z - 0.6, DT); } const us = Number(process.hrtime.bigint() - t) / 1000 / N; assert.ok(us < 12 * (process.env.WB_SLOW ? 4 : 1), `${us} µs`); ok(`a step in the gate tunnel ${us.toFixed(1)} µs`);
  t = process.hrtime.bigint(); let c = 0; for (const isl of W.islands.slice(0, 12)) { s.p.vel.z = 5; s.p.pos.x = isl.x; s.p.pos.z = isl.z; const g = W.surface(isl.x, isl.z, 900); if (!g) continue; s.p.pos.y = g.y + 1; S.step(s, isl.x, s.p.pos.y, isl.z - 0.1, DT); c++; } ok(`the trunks of a new square: ${(Number(process.hrtime.bigint() - t) / 1e6 / c).toFixed(2)} ms`); }
console.log(`SLIP PASS (${n} checks)`);
