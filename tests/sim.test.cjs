/* WB.sim — one flight model (gears, 乘风, ground effect, focus lock), wake + loop, bells + bell waves, lanes, edge,
   gates, discovery, clock, save. Duel rules and the bots: tests/duel.test.cjs. Usage: node tests/sim.test.cjs */
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const WB = require('./load.cjs');
const S = WB.sim, W = WB.world, M = WB.math;
const { v, range, flat } = M;
const run = (s, sec, fn = () => ({})) => { for (let i = 0; i < Math.round(sec * 60); i++) S.step(s, fn(i), 1 / 60); };
const drain = (s) => { const e = s.events.slice(); s.events.length = 0; return e; };
const gate = W.gates[0], A = gate.arena;
const bell = (id) => W.get('bell', id);
const ring = (s, id) => { const p = s.p.pos; s.p.pos = { ...bell(id).pos }; S.step(s); s.p.pos = p; };
/** An open-sky point: far from every island, inside the barrier, outside every region. */
function openSky(y = 200) {
  for (let a = 0; a < 64; a++) {
    const r = 900, x = Math.sin(a * 0.7) * r, z = Math.cos(a * 0.7) * r;
    if (!W.islandsNear(x, z, 300, []).length && !W.regionAt(x, z)) return v(x, y, z);
  }
  throw new Error('no open sky found');
}
const windUp = (s, yaw = 0) => { s.p.yaw = yaw; s.p.pitch = 0; s.p.wind = 1; s.p.windOn = true; s.p.vel = v(Math.sin(yaw) * 46, 0, Math.cos(yaw) * 46); s.p.speed = 46; };
let n = 0; const ok = (name) => { n++; console.log('  ✓', name); };
const feel = [];

// ------------------------------------------------------------------ fly where you look
{
  const s = S.create();
  const sp = { ...W.spawn.pos };
  run(s, 4, () => ({ right: 1, forward: 1, up: 1 }));
  assert(s.p.pos.x > sp.x + 25 && s.p.pos.y > sp.y + 20 && s.p.pos.z > sp.z + 20, 'free flight in all three axes');
  const o = openSky(300);
  s.p.pos = { ...o }; s.p.vel = v(); s.p.yaw = 0; s.p.pitch = 0.4; run(s, 2, () => ({ forward: 1 }));
  const climb = s.p.pos.y - o.y; assert(climb > 15, 'forward with pitch up climbs: ' + climb.toFixed(1));
  s.p.pos = { ...o }; s.p.vel = v(); s.p.pitch = -0.4; run(s, 2, () => ({ forward: 1 })); assert(s.p.pos.y - o.y < -15, 'pitch down dives');
  s.p.pos = { ...o }; s.p.vel = v(); s.p.pitch = 0.4; run(s, 1, () => ({ right: 1 }));
  assert(Math.abs(s.p.pos.y - o.y) < 0.5 && s.p.pos.x - o.x > 15, 'strafe stays horizontal');
  ok(`fly where you look (climb ${climb.toFixed(1)} m in 2 s at pitch 0.4)`);
}

// ------------------------------------------------------------------ 乘风: gain, hold in gentle turns, bleed in sharp ones, drop on brake/focus, hysteresis
{
  const s = S.create(); const o = openSky(300);
  s.p.pos = { ...o }; s.p.pitch = 0; drain(s);
  let t = 0; while (!s.p.windOn && t < 5) { S.step(s, { forward: 1 }); t += 1 / 60; }
  feel.push(['standstill → windOn', t.toFixed(2) + ' s']);
  assert(t > 1.2 && t < 2.0, 'windOn after ~1.5 s: ' + t.toFixed(2));
  run(s, 1.5, () => ({ forward: 1 }));
  assert.equal(s.p.wind, 1); assert(s.p.speed > 44 && s.p.speed <= 46.01, 'wind top speed ~46: ' + s.p.speed.toFixed(1));
  let ev = drain(s); assert.equal(ev.filter((e) => e === 'wind.up').length, 1);
  // keyboard turn (1.95 rad/s) keeps the wind: a full circle at speed
  const c0 = { ...s.p.pos }; let maxD = 0;
  run(s, 3.3, () => { maxD = Math.max(maxD, flat(s.p.pos, c0)); return { forward: 1, look: 1 }; });
  assert.equal(s.p.wind, 1, 'no bleed below 2 rad/s'); assert(s.p.windOn);
  feel.push(['turning circle at wind speed', (maxD / 2).toFixed(1) + ' m radius (look 1.95 rad/s, no bleed)']);
  assert(maxD / 2 > 20 && maxD / 2 < 25, 'turning radius ≈ 20–25 m: ' + (maxD / 2).toFixed(1));
  // a sharp mouse turn bleeds
  run(s, 0.5, () => ({ forward: 1, mouseX: 18 }));
  assert(s.p.wind < 0.5, 'sharp turn (4.5 rad/s) bleeds: ' + s.p.wind.toFixed(2));
  // hysteresis: off only below 0.45
  s.p.wind = 0.5; s.p.windOn = true; S.step(s, { forward: 0.7 }); assert(s.p.windOn, 'still on at 0.5');
  run(s, 0.2, () => ({ forward: 0 })); assert(!s.p.windOn, 'brake drops it');
  ev = drain(s); assert(ev.includes('wind.down'));
  s.p.wind = 1; s.p.windOn = true; run(s, 0.65, () => ({ forward: 1, focus: true })); assert.equal(s.p.wind, 0, 'focus drops the wind within 0.6 s');
  assert(s.p.speed < 12, 'focus gear ~8.2 m/s');
  // graze wind
  const g = S.create(); g.p.wind = 0.3; S._.graze(g); assert(Math.abs(g.p.wind - 0.36) < 1e-9 && g.p.graze === 1, 'each graze +0.06 wind');
  ok(`乘风: on after ${t.toFixed(2)} s, holds through 1.95 rad/s turns, bleeds above 2, hysteresis 0.6/0.45`);
}

// ------------------------------------------------------------------ ground effect (贴地生风): terrain, pool water, cloud crests
{
  const lowRun = (pos, yaw, sec = 1) => { const s = S.create(); s.p.pos = { ...pos }; windUp(s, yaw); s.p.pitch = -0.02; run(s, sec, () => ({ forward: 1 })); return s; };
  const isl = W.get('island', 'start'), g0 = W.surface(isl.x - 25, isl.z - 20);
  const grass = lowRun(v(isl.x - 30, g0.y + 1.6, isl.z - 20), Math.PI / 2, 0.8);
  assert(grass.p.low > 0.8, 'low over the top: ' + grass.p.low.toFixed(2));
  assert(grass.p.speed > 52, 'faster low: ' + grass.p.speed.toFixed(1));
  feel.push(['speed over grass at p.low 1', grass.p.speed.toFixed(1) + ' m/s (low ' + grass.p.low.toFixed(2) + ')']);
  const water = lowRun(v(77, 6.2 + 1.6, -22), Math.PI / 2, 0.3);
  assert(water.p.ground > 6 && water.p.low > 0.5, 'pool water counts as ground: ' + water.p.ground.toFixed(2));
  const o = openSky(W.FLOOR_Y + 2), cloud = lowRun(o, 0);
  assert(cloud.p.low > 0.5 && cloud.p.pos.y < W.FLOOR_Y + 4, 'cloud crests can be skimmed: y−F ' + (cloud.p.pos.y - W.FLOOR_Y).toFixed(2));
  const high = lowRun(openSky(200), 0); assert.equal(Math.round(high.p.low * 100), 0);
  // wind builds faster low
  const a = S.create(), ga = W.surface(isl.x - 40, isl.z - 20); a.p.pos = v(isl.x - 40, ga.y + 1.4, isl.z - 20); a.p.yaw = Math.PI / 2; a.p.pitch = 0;
  let ta = 0; while (!a.p.windOn && ta < 5) { S.step(a, { forward: 1 }); ta += 1 / 60; }
  assert(ta < 1.4, 'wind builds faster with ground effect: ' + ta.toFixed(2));
  ok(`ground effect: grass ${grass.p.speed.toFixed(1)} m/s, water ground ${water.p.ground.toFixed(1)}, cloud y−F ${(cloud.p.pos.y - W.FLOOR_Y).toFixed(1)}`);
}

// ------------------------------------------------------------------ wake + loop (explore emits loop:0)
{
  const s = S.create(); s.p.pos = openSky(250); windUp(s, 0); drain(s);
  let t = 0, loops = [];
  for (let i = 0; i < 60 * 7; i++) { S.step(s, { forward: 1, look: 1 }); t += 1 / 60; for (const e of drain(s)) if (e.startsWith('loop:')) loops.push([t, e]); }
  assert(loops.length >= 2 && loops[0][1] === 'loop:0', 'circles close loops: ' + loops.map((x) => x[1]).join());
  const per = loops[1][0] - loops[0][0];
  feel.push(['time to close a 22 m loop', per.toFixed(2) + ' s']);
  assert(per > 2.6 && per < 3.6, 'loop ≈ 3 s: ' + per.toFixed(2));
  const L = s.loops[s.loops.length - 1] || null;
  const w = s.wake; assert(w.n > 0 && w.n <= 160 && w.t.length === 160);
  // straight flight never closes; slow flight records nothing
  const st = S.create(); st.p.pos = openSky(250); windUp(st, 0); run(st, 4, () => ({ forward: 1 }));
  assert(!drain(st).some((e) => e.startsWith('loop')), 'straight: no loop');
  assert(st.wake.n > 0 && st.wake.n < 120, 'wake points live 4.5 s: ' + st.wake.n);
  run(st, 0.5, () => ({ forward: 0 })); assert.equal(st.wake.n, 0, 'wake clears when the wind drops');
  // the loop polygon and its volume
  const s2 = S.create(); s2.p.pos = openSky(250); windUp(s2, 0); let lp = null;
  for (let i = 0; i < 300 && !lp; i++) { S.step(s2, { forward: 1, look: 1 }); if (s2.loops.length) lp = s2.loops[0]; }
  assert(lp && lp.n > 20 && lp.r > 18 && lp.r < 27, 'loop r ' + (lp && lp.r.toFixed(1)));
  assert(S.inLoop(lp, lp.cx, lp.cy, lp.cz) && !S.inLoop(lp, lp.cx, lp.y1 + 1, lp.cz) && !S.inLoop(lp, lp.cx + 60, lp.cy, lp.cz));
  ok(`wake + loop: closes every ${per.toFixed(2)} s, loop r ${lp.r.toFixed(1)} m, volume y ${lp.y0.toFixed(0)}..${lp.y1.toFixed(0)}`);
}

// ------------------------------------------------------------------ focus lock in a duel: view eases onto her, strafe = orbit; shooting only below wind
{
  const s = S.create(); s.p.pos = v(A.x + 20, A.y + 30, A.z - 30); s.p.yaw = 2.5; s.p.pitch = 0.3; S.startDuel(s, gate);
  s.duel.wait = 1e9; s.boss.bound = 1e9; drain(s); // bound: she holds still for the measurement
  run(s, 1, () => ({ focus: true }));
  const b = s.boss.pos, want = Math.atan2(b.x - s.p.pos.x, b.z - s.p.pos.z);
  assert(Math.abs(M.angDiff(want, s.p.yaw)) < 0.05, 'view locked on her within 1 s'); assert(s.p.lock);
  const d0 = flat(s.p.pos, b), a0 = Math.atan2(s.p.pos.x - b.x, s.p.pos.z - b.z);
  run(s, 2, () => ({ focus: true, right: 1 }));
  const d1 = flat(s.p.pos, s.boss.pos), a1 = Math.atan2(s.p.pos.x - s.boss.pos.x, s.p.pos.z - s.boss.pos.z);
  assert(Math.abs(M.angDiff(a1, a0)) > 0.3, 'strafe orbits her'); assert(Math.abs(d1 - d0) < 6, 'orbit keeps distance: ' + d0.toFixed(1) + ' → ' + d1.toFixed(1));
  windUp(s, 0); drain(s); s.duel.fire = 0; S.step(s, { forward: 1, shoot: true });
  assert(!s.events.includes('shot'), 'no shooting while riding the wind');
  run(s, 0.45, () => ({ forward: 0 })); drain(s); S.step(s, { shoot: true }); assert(s.events.includes('shot'), 'shoots below wind');
  ok('focus lock: eases onto her, strafe = orbit; shots only below wind');
}

// ------------------------------------------------------------------ ground stop + slide
{
  const s = S.create(); const isl = W.get('island', 'bamboo');
  s.p.pos = v(isl.x - 25, 60, isl.z); s.p.yaw = Math.PI / 2; s.p.pitch = -0.68;
  let floorSeen = false, minGap = Infinity, slideX = 0;
  for (let i = 0; i < 240; i++) {
    S.step(s, { forward: 1 });
    const g = W.surface(s.p.pos.x, s.p.pos.z);
    if (g) minGap = Math.min(minGap, s.p.pos.y - g.y);
    if (s.p.floor) { if (!floorSeen) slideX = s.p.pos.x; floorSeen = true; }
  }
  assert(floorSeen); assert(minGap >= 0.99 - 1e-6, 'never inside the ground: ' + minGap);
  assert(s.p.pos.x - slideX > 10 || !W.surface(s.p.pos.x, s.p.pos.z), 'slides along the surface');
  ok(`ground stop + slide (min gap ${minGap.toFixed(2)} m)`);
}

// ------------------------------------------------------------------ bells: first ring, ring again at speed (铃波)
{
  const s = S.create(); const at = S.bells[0]; drain(s);
  s.p.pos = { ...at.pos }; S.step(s);
  assert(s.visited.has(at.id)); assert.equal(s.p.charge, 2); assert(s.events.includes('bell:' + at.id)); assert.equal(s.rings.length, 1);
  run(s, 1); assert.equal(s.p.charge, 2, 'no stacking');
  drain(s); run(s, 9); assert.equal(s.rings.length, 0, 'the wave ends at 70 m');
  s.p.pos = v(at.pos.x, at.pos.y, at.pos.z - 30); windUp(s, 0); drain(s);
  run(s, 1.2, () => ({ forward: 1 }));
  assert(s.events.includes('bell.ring:' + at.id), 'passing at speed rings it again (explore too)');
  ok('bells: bell:<id> once, bell.ring:<id> at ≥ 30 m/s, wave 45 m/s to 70 m');
}

// ------------------------------------------------------------------ terrain stops bullets
{
  const s = S.create(); S.startDuel(s); s.duel.wait = 1e9;
  const isl = W.get('island', 'gate'), g = W.surface(isl.x + 20, isl.z + 10);
  const start = v(isl.x + 20, g.y + 0.5, isl.z + 10);
  WB.duel.spawn(s, 'firefly', start, 0, -1, 0, 60, {});
  s.friendly = [{ p: { ...start }, vel: v(0, -49, 0), ttl: 3, damage: 3.5, kind: 'shot' }];
  s.p.pos = v(A.x - 60, A.y + 50, A.z - 60); s.effects = [];
  S.step(s);
  assert.equal(s.enemy.length, 0); assert.equal(s.friendly.length, 0); assert(s.effects.length >= 2);
  ok('bullets stopped by terrain with sparks');
}

// ------------------------------------------------------------------ edge, floor, ceiling
{
  const s = S.create(); const R = W.RADIUS, a = 1.1;
  s.p.pos = v(Math.sin(a) * (R - 40), 200, Math.cos(a) * (R - 40)); s.p.yaw = a; s.p.pitch = 0; drain(s);
  let maxR = 0;
  run(s, 8, () => { maxR = Math.max(maxR, Math.hypot(s.p.pos.x, s.p.pos.z)); return { forward: 1 }; });
  const ev = drain(s).filter((e) => e === 'barrier').length;
  assert(maxR <= R + 1e-6); assert(ev >= 1 && ev <= 2);
  run(s, 3); assert(Math.hypot(s.p.pos.x, s.p.pos.z) < R - 20);
  const o = openSky(W.FLOOR_Y + 6); s.p.pos = { ...o }; s.p.vel = v(); s.p.pitch = 0;
  let minY = Infinity; run(s, 5, () => { minY = Math.min(minY, s.p.pos.y); return { up: -1 }; });
  assert(minY >= W.FLOOR_Y + 0.5, 'never through the cloud crests: ' + minY.toFixed(2));
  s.p.pos = v(o.x, W.CEIL_Y - 6, o.z); s.p.vel = v();
  let maxY = -Infinity; run(s, 5, () => { maxY = Math.max(maxY, s.p.pos.y); return { up: 1 }; });
  assert(maxY <= W.CEIL_Y);
  ok(`barrier ≤ ${R}; cloud floor min y−F ${(minY - W.FLOOR_Y).toFixed(2)}; ceiling`);
}

// ------------------------------------------------------------------ lanes
{
  let lane = W.lanes[0];
  if (!lane) {
    const a = bell('bamboo').pos, b = bell('tower').pos, mid = v((a.x + b.x) / 2 - 20, Math.max(a.y, b.y) + 14, (a.z + b.z) / 2);
    lane = W.addLane({ id: 'test-lane', a: 'bamboo', b: 'tower', pts: [a, mid, b], r: 8 });
  }
  const A0 = bell(lane.a).pos, B0 = bell(lane.b).pos;
  const s = S.create();
  s.p.pos = { ...A0 }; s.p.vel = v(); S.step(s); assert(!s.p.lane, 'one rung bell: lane not live');
  ring(s, lane.b); assert(S.laneLive(s, lane));
  // [first15] 8s: a lane no longer takes whoever only hangs beside a bell (she was 30 m away before she could hear a person out): she sets out along it
  const along = (at, to, off = 0) => Math.atan2(to.x - at.x, to.z - at.z) + off, A1 = S.lanePoint(lane, 0.03), B1 = S.lanePoint(lane, 0.97);
  s.p.pos = { ...A0 }; s.p.vel = v(); s.p.yaw = along(A0, A1); drain(s); for (let i = 0; i < 90; i++) { S.step(s); s.p.pos = { ...A0 }; } assert(!s.p.lane, 'standing still by a bell she is left alone');
  s.p.vel = v(); s.p.yaw = along(A0, A1, 1.6); S.step(s, { forward: 1 }); assert(!s.p.lane, 'nor when she sets out across it');
  s.p.pos = { ...A0 }; s.p.vel = v(); s.p.yaw = along(A0, A1); drain(s); S.step(s, { forward: 1 });
  assert(s.p.lane && s.p.lane.id === lane.id && s.p.lane.dir === 1, 'enters the live lane');
  let t = 0, maxSpeed = 0;
  while (s.p.lane && t < 20) { S.step(s, { forward: 1 }); t += 1 / 60; maxSpeed = Math.max(maxSpeed, s.p.speed); }
  const ev = drain(s);
  assert(!s.p.lane && ev.includes('lane.exit')); assert(range(s.p.pos, B0) < lane.r + 4);
  assert(maxSpeed > 90 && maxSpeed < 95.5); assert.equal(s.p.wind, 1); assert(s.p.windOn);
  s.p.pos = { ...B0 }; s.p.vel = v(); S.step(s); assert(!s.p.lane, 'cooldown');
  run(s, 1.6, () => { s.p.pos = { ...B0 }; s.p.vel = v(); s.p.yaw = along(B0, B1); return { forward: 1 }; });
  assert(s.p.lane && s.p.lane.dir === -1); S.step(s, { forward: -1 }); assert(!s.p.lane);
  const f = S.create(); ring(f, lane.a); ring(f, lane.b); f.p.pos = { ...A0 }; S.step(f, { focus: true }); assert(!f.p.lane);
  ok(`lane ride in ${t.toFixed(2)} s, max ${maxSpeed.toFixed(1)} m/s`);
}

// ------------------------------------------------------------------ gate trigger, leash, won gates
{
  const s = S.create(); s.p.pos = v(A.x, A.y + 13, A.z - 4); S.step(s); assert.equal(s.phase, 'fight'); assert(s.boss && s.duel);
  run(s, 3, () => ({ shoot: true })); s.p.hp = 2; drain(s);
  s.p.pos = v(A.x + gate.leash + 5, A.y + 30, A.z); S.step(s);
  assert.equal(s.phase, 'explore'); assert.equal(s.boss, null); assert.equal(s.enemy.length, 0);
  assert.equal(s.p.hp, S.profiles.normal.hp); assert(s.events.includes('retreat')); assert(!s.won.has(gate.id));
  const pre = S.create(); pre.won.add(gate.id); pre.p.pos = v(A.x, A.y + 13, A.z - 4); S.step(pre); assert.equal(pre.phase, 'explore');
  const high = S.create(); high.p.pos = v(A.x, A.y + 120, A.z); S.step(high); assert.equal(high.phase, 'explore');
  ok('gate trigger; leash retreat; won gates never re-trigger');
}

// ------------------------------------------------------------------ discovery
{
  let note = W.notes[0];
  if (!note) note = W.addNote({ id: 'test-note', region: 'home', pos: v(30, 40, -120), text: '测试风笺' });
  const s = S.create(); const ev = [];
  for (let k = 0; k < 2; k++) {
    s.p.pos = { ...W.spawn.pos }; S.step(s); ev.push(...drain(s));
    s.p.pos = { ...note.pos }; S.step(s); ev.push(...drain(s));
    if (k === 0) { assert.equal(s.note, note.text); assert.equal(s.noteTime, 8); }
    s.p.pos = openSky(200); S.step(s); ev.push(...drain(s));
  }
  const home = W.regionAt(W.spawn.pos.x, W.spawn.pos.z);
  assert.equal(ev.filter((e) => e === 'region:' + home.id).length, 1);
  assert.equal(ev.filter((e) => e === 'note:' + note.id).length, 1);
  ok('region and note discovery fire once');
}

// ------------------------------------------------------------------ clock + save
{
  const s = S.create(); assert.equal(s.time, 0.8); // [sky] CONTRACT §time: new games start just after sunset, a day = 1200 s
  run(s, 6); assert(Math.abs(s.time - (0.8 + 6 / 1200)) < 1e-9);
  s.frozen = true; const t0 = s.time, p0 = { ...s.p.pos }; run(s, 2, () => ({ forward: 1 }));
  assert.equal(s.time, t0); assert.deepEqual(s.p.pos, p0);
  s.frozen = false; s.time = 0.9999; run(s, 1); assert(s.time < 0.01);
  // [sky] a held hour (settings lock, a duel's own sky) is reached along the shortest way, without a jump, then held
  s.time = 0.9; s.timeLock = 'night'; run(s, 0.5); assert(s.time > 0.9 && s.time < 0.95);
  run(s, 12); assert.equal(s.time, 0); run(s, 2); assert.equal(s.time, 0);
  s.timeLock = 'day'; run(s, 1); assert(s.time > 0.05 && s.time < 0.1, String(s.time)); run(s, 30); assert.equal(s.time, 0.5);
  s.time = 0.52; run(s, 4); assert.equal(s.time, 0.5);           // just past the held hour: back a little, not a whole day
  s.timeLock = null; s.duel = { time: 0.77 }; run(s, 30); assert(Math.abs(s.time - 0.77) < 1e-9); s.duel = null;
  run(s, 12); assert(Math.abs(s.time - (0.77 + 12 / 1200)) < 1e-6);
  const a = S.create('easy'); ring(a, 'bamboo'); ring(a, 'pond'); a.won.add(gate.id); a.grades[gate.id] = ['harmony', 'pass', null];
  const o = openSky(150); a.p.pos = { ...o }; a.p.yaw = 1.2; a.p.pitch = -0.2; a.time = 0.73; a.p.graze = 17; a.p.charge = 2; a.p.hp = 4;
  S.step(a); a.seen.add('home');
  const save = JSON.parse(JSON.stringify(S.serialize(a)));
  assert.equal(save.v, 1); assert.deepEqual(Object.keys(save).sort(), ['arts', 'asks' /* [score] requests, wind paths */, 'bells', 'charge', 'courses', 'encores', 'gates', 'grades', 'graze', 'hp', 'lit', 'mode', 'notes', 'pitch', 'pos', 'quest' /* the journey */, 'records', 'regions', 'seen', 'time', 'touch' /* friends, seats, the small things she left (src/sim/touch.js) */, 'v', 'weaveSeq', 'woven', 'yaw'] /* [beat] records · [ways] seen weaveSeq woven */); // [play] encores: best encore share per gate (round 6d)
  const b = S.create(save.mode, save);
  assert.deepEqual(S.serialize(b), save, 'round trip');
  const old = { ...save }; delete old.grades; assert.deepEqual(S.create('normal', old).grades, {}, 'round-1 saves load');
  const junk = S.create('normal', { ...save, bells: ['bamboo', 'nope'], gates: ['ghost'], grades: { ghost: ['harmony'] }, pos: [A.x + 3, A.y + 10, A.z] });
  assert.deepEqual([...junk.visited], ['bamboo']); assert.deepEqual(junk.grades, {});
  assert(flat(junk.p.pos, A) >= gate.trigger);
  const isl = W.get('island', 'pond');
  const buried = S.create('normal', { ...save, pos: [isl.x, isl.y - 5, isl.z] });
  assert(!W.inside(buried.p.pos.x, buried.p.pos.y, buried.p.pos.z));
  ok('clock; save round trip with grades; unknown ids dropped; pos made safe');
}

// ------------------------------------------------------------------ determinism (explore) + perf
{
  const session = () => {
    const s = S.create('easy'); let h = 0x811c9dc5;
    const mix = (x) => { h = Math.imul(h ^ (Math.round(x * 1000) | 0), 0x01000193) >>> 0; };
    for (let i = 0; i < 30 * 60; i++) {
      S.step(s, { forward: 1, lookUp: i % 200 < 30 ? 1 : 0, look: i % 300 < 140 ? 0.9 : 0, dash: i % 400 === 0 });
      mix(s.p.pos.x); mix(s.p.pos.y); mix(s.p.pos.z); mix(s.p.wind); mix(s.wake.n); mix(s.loops.length);
    }
    return h;
  };
  const h1 = session(), h2 = session(); assert.equal(h1, h2);
  const s = S.create(); s.p.pos = openSky(250); const t0 = performance.now();
  run(s, 60, (i) => ({ forward: 1, look: i % 400 < 200 ? 1 : -0.3 }));
  const wall = performance.now() - t0;
  assert(wall < 600, 'explore sim too slow: ' + wall.toFixed(0));
  ok(`determinism ${h1.toString(16)}; 60 s of flight in ${wall.toFixed(0)} ms`);
}
// ------------------------------------------------------------------ [ways] a gate whose keeper has no duel yet: she waits, talks, nothing starts
{
  const kept = {}; for (const id in WB.duel.keepers) if (id !== 'xianyue') { kept[id] = WB.duel.keepers[id]; delete WB.duel.keepers[id]; } // [duelsC] round 6b defines every keeper: lift them off for this block (the waiting gate stays a mechanism), put back below
  const waiting = W.gates.filter((g) => !WB.duel.keepers[g.boss]);
  assert(waiting.length >= 4, 'four keepers wait at their gates: ' + waiting.map((g) => g.id));
  for (const g of waiting) {
    const s = S.create(), a = g.arena; assert.equal(g.spawn, null, g.id + ' spawn hidden while waiting'); assert(g.duelSpawn);
    s.p.pos = v(a.x + 5, a.y + 5, a.z + 5); drain(s); run(s, 0.5);
    let ev = drain(s); assert.equal(s.phase, 'explore', g.id + ' starts nothing'); assert.equal(ev.filter((e) => e === 'gate.wait:' + g.id).length, 1, g.id + ' gate.wait once');
    run(s, 0.5); assert(!drain(s).some((e) => e.startsWith('gate.wait')), 'no repeat while inside');
    WB.duel.startDuel(s, g); assert.equal(s.phase, 'explore', g.id + ' startDuel refuses a keeper without a definition');
    const n = W.get('npc', g.npc), hy = n.pos.y + WB.verbs.npcHead(n);   // 凝 talks to her
    s.p.pos = v(n.pos.x, hy, n.pos.z - 8); s.p.yaw = 0; s.p.pitch = 0; s.p.vel = v(); run(s, 0.6, () => ({ focus: true }));
    assert(s.talk && s.talk.npc === n.id, g.id + ' 凝 talks to the keeper (' + (s.talk && s.talk.npc) + ')');
    assert(s.seen.has('keeper:' + g.boss) && s.events.includes('discover:keeper:' + g.boss), 'met → seen keeper:' + g.boss);
    const sv = S.serialize(s); const r = S.create('normal', sv); assert(r.p.pos.x === r.p.pos.x, 'restore inside a waiting trigger is fine');
  }
  // once a keeper is defined the same gate is a duel (her spawn appears); a lane ride through it starts nothing
  const g = W.get('gate', 'pillarsgate'), K = WB.duel.keepers.xianyue;
  WB.duel.define('fengbo', { name: '风伯', gate: 'pillarsgate', lines: {}, songs: K.songs.map((x) => Object.assign({}, x)) });
  assert(g.spawn && g.spawn.x === g.duelSpawn.x && S.gateReady(g));
  const s = S.create(); s.p.pos = v(g.arena.x, g.arena.y, g.arena.z); s.p.lane = { id: W.lanes[0].id, t: 0, dir: 1, s: 0, v0: 40, age: 0, ox: 0, oy: 0 }; S.step(s, {}, 1 / 60);
  assert.equal(s.phase, 'explore', 'riding a lane through a trigger starts nothing');
  const s2 = S.create(); s2.p.pos = v(g.arena.x, g.arena.y, g.arena.z); run(s2, 0.2);
  assert.equal(s2.phase, 'fight'); assert.equal(s2.boss.id, 'fengbo'); assert(s2.seen.has('keeper:fengbo'));
  delete WB.duel.keepers.fengbo; assert.equal(g.spawn, null);
  ok(`gates: ${waiting.map((x) => x.id).join(' ')} wait (gate.wait once, 凝 talks, startDuel refuses); defined → duel`);
  Object.assign(WB.duel.keepers, kept); // [duelsC]
}

// ------------------------------------------------------------------ [ways] updrafts: lift at the core, fading out, feeding the wind
{
  const d = W.get('draft', 'pillars.gap'), P = d.pos, s = S.create();
  const hover = (x, z, y0, sec) => { s.p.pos = v(x, y0, z); s.p.vel = v(); s.p.wind = 0.3; s.p.windOn = false; drain(s); run(s, sec); return s.p.pos.y - y0; };
  const core = hover(P.x, P.z, 20, 2), ev = drain(s), w = s.p.wind;
  const edge = hover(P.x + d.r * 0.8, P.z, 20, 2), out = hover(P.x + d.r * 1.3, P.z, 20, 2);
  s.p.pos = v(P.x, P.y + d.h - 2, P.z); s.p.vel = v(); run(s, 3); const top = s.p.pos.y;
  assert(core > 15 && edge > 0.5 && edge < core * 0.5 && Math.abs(out) < 0.5, `lift core ${core.toFixed(1)} · 0.8 r ${edge.toFixed(1)} · outside ${out.toFixed(2)}`);
  assert(top < P.y + d.h + 4, 'the column fades at its top: ' + (top - P.y - d.h).toFixed(1));
  assert(w > 0.3, 'hovering in the column, the wind grows: ' + w.toFixed(2));
  const s2 = S.create(); s2.p.pos = v(P.x + 200, 300, P.z); s2.p.wind = 0.3; run(s2, 1); assert(s2.p.wind < 0.3, 'out of it, idle wind drains');
  assert(s.events.length >= 0 && ev.includes('draft:pillars.gap'), 'draft:<id> on entry');
  assert.equal(S.create().p.draft, null);
  ok(`updraft: hover rises ${core.toFixed(1)} m in 2 s at the core, ${edge.toFixed(1)} at 0.8 r, 0 outside; wind 0.3 → ${w.toFixed(2)}`);
  feel.push(['updraft rise (hover, core, 2 s)', core.toFixed(1) + ' m']);
}

// ------------------------------------------------------------------ [ways] 织风: a ride on the wind between two rung bells becomes a lane
{
  const path = (ids, mids) => [bell(ids[0]).pos].concat(mids.map(([x, y, z]) => v(x, y, z)), [bell(ids[1]).pos]);
  /** Fly a polyline at 46 m/s with the wind up; cut = [from, to] seconds where the wind is lost. */
  const ride = (s, pts, cut) => {
    let i = 1, t = 0; const q = v(pts[0].x, pts[0].y, pts[0].z);
    while (i < pts.length) {
      const b = pts[i], dx = b.x - q.x, dy = b.y - q.y, dz = b.z - q.z, l = Math.hypot(dx, dy, dz), st = 46 / 60;
      if (l < st) { i++; continue; }
      q.x += dx / l * st; q.y += dy / l * st; q.z += dz / l * st; t += 1 / 60;
      const lost = cut && t > cut[0] && t < cut[1];
      s.p.pos = v(q.x, q.y, q.z); s.p.vel = v(dx / l * 46, dy / l * 46, dz / l * 46); s.p.yaw = Math.atan2(dx, dz); s.p.pitch = 0;
      s.p.wind = lost ? 0 : 1; s.p.windOn = !lost; s.laneAny = 1;
      S.step(s, { forward: lost ? 0 : 1 }, 1 / 60);
    }
  };
  const twelve = ['bamboo', 'pond', 'tower', 'pillars.crown', 'pillars.bridge', 'pillars.floor', 'ridge.fall', 'ridge.crevice', 'ridge.flyrock', 'maple.bridge', 'maple.fall', 'vista'];
  const P1 = path(['tower', 'pillars.crown'], [[-62, 150, 140], [-600, 330, 520], [-1090, 330, 890]]);
  const s = S.create(); for (const id of twelve.slice(0, 11)) s.visited.add(id);
  ride(s, P1); assert.equal(s.woven.length, 0, 'below 12 bells nothing is woven');
  s.visited.add('vista'); run(s, 0.05); drain(s);
  assert(s.lit.has('weave.open'), 'weave.open at 12');
  ride(s, P1);
  const ev = drain(s); assert(ev.includes('weave:tower:pillars.crown'), 'weave event: ' + ev.filter((e) => e.startsWith('weave')));
  const L = s.woven[0]; assert(L && L.kind === 'woven' && L.length >= 150 && S.laneLive(s, L) && W.lanes.includes(L), 'woven lane live, mirrored into W.lanes');
  const o = {}; W.lanePoint(L, 0, o); assert(range(o, bell('tower').pos) < 1e-6); W.lanePoint(L, 1, o); assert(range(o, bell('pillars.crown').pos) < 1e-6);
  // a broken ride (wind lost on the way) weaves nothing; a short ride (< 150 m) weaves nothing
  const s2 = S.create(); for (const id of twelve) s2.visited.add(id); s2.wayN = 12;
  ride(s2, P1, [6, 6.5]); assert.equal(s2.woven.length, 0, 'losing the wind breaks the weave');
  ride(s2, path(['tower', 'bamboo'], [])); assert.equal(s2.woven.length, 0, 'a ride under 150 m weaves nothing');
  // the woven lane can be ridden
  const s3 = S.create('normal', S.serialize(s)); assert.equal(s3.woven.length, 1); const L3 = s3.woven[0];
  W.lanePoint(L3, 0.3, o); s3.p.pos = v(o.x, o.y, o.z); s3.p.vel = v(o.tx * 40, o.ty * 40, o.tz * 40); s3.p.yaw = Math.atan2(o.tx, o.tz); windUp(s3, s3.p.yaw); s3.p.vel = v(o.tx * 46, o.ty * 46, o.tz * 46);
  S.step(s3, { forward: 1 }); assert(s3.p.lane && s3.p.lane.id === L3.id, 'enter the woven lane'); run(s3, 1, () => ({ forward: 1 })); assert(s3.p.lane && s3.p.speed > 80, 'ride it at lane speed');
  assert.deepEqual([L3.a, L3.b], ['tower', 'pillars.crown']); assert(s3.seen.size === s.seen.size, 'seen round-trips');
  // ≤ 8 woven lanes, the oldest replaced; a save with junk woven entries loads what is sound
  const sv = S.serialize(s); const extra = [];
  const others = twelve.filter((id) => id !== 'tower' && id !== 'pillars.crown');
  for (let k = 0; k < 9; k++) extra.push({ a: others[k], b: others[k + 1], pts: [[0, 300, k * 10], [10, 300, k * 10], [20, 300, k * 10]] });
  sv.woven = extra.concat([{ a: 'nope', b: 'tower', pts: [[0, 0, 0], [1, 1, 1]] }, { a: 'tower', b: 'pond', pts: [[0, NaN, 0], [1, 1, 1]] }, null]);
  const s4 = S.create('normal', sv); assert.equal(s4.woven.length, 8, 'junk dropped, the last 8 sound kept'); s4.visited = new Set(twelve); s4.wayN = 12;
  assert.equal(new Set(s4.woven.map((l) => l.id)).size, 8, 'restored ids unique');
  const first = s4.woven[0].id; ride(s4, P1); assert.equal(s4.woven.length, 8, '≤ 8'); assert(!s4.woven.some((l) => l.id === first), 'the oldest replaced');
  const ids = new Set(W.lanes.map((l) => l.id)); assert.equal(ids.size, W.lanes.length, 'lane ids unique in W.lanes');
  S.create(); assert(!W.lanes.some((l) => l.kind === 'woven'), 'a new game clears the mirror');
  ok(`织风: ${L.length.toFixed(0)} m lane from ${L.pts.length} points; broken / short rides weave nothing; ≤ 8, oldest replaced; saved`);
}

// ------------------------------------------------------------------ [ways] discovery, the barrier, old saves
{
  const s = S.create(); drain(s);
  const isl = W.islands.find((i) => i.name && i.region === 'ridge'); s.p.pos = v(isl.x, isl.bounds.maxY + 30, isl.z); run(s, 0.1);
  assert(s.seen.has('place:' + isl.id) && s.events.includes('discover:place:' + isl.id), 'named place discovered');
  assert(s.events.includes('discover:region:ridge'));
  const nt = W.notes[0]; s.p.pos = v(nt.pos.x, nt.pos.y, nt.pos.z); run(s, 0.05); assert(s.seen.has('note:' + nt.id), 'note in seen');
  assert.equal(S.discover(s, 'creature', 'crane'), true); assert.equal(S.discover(s, 'creature', 'crane'), false); assert(s.events.includes('discover:creature:crane'));
  const r = S.create('normal', S.serialize(s)); assert(r.seen.has('creature:crane') && r.seen.has('place:' + isl.id) && r.seen.has('ridge'), 'seen saved');
  // barrier: eases toward rung / 24; a loaded world starts at its value
  const b = S.create(); for (const x of W.bells.slice(0, 12)) b.visited.add(x.id); run(b, 0.5); const mid = b.barrier; run(b, 20);
  assert(mid > 0 && mid < 0.45 && Math.abs(b.barrier - 0.5) < 0.01, `barrier ${mid.toFixed(2)} → ${b.barrier.toFixed(3)}`);
  assert(Math.abs(S.create('normal', S.serialize(b)).barrier - 0.5) < 1e-9);
  // a round-5 save (no seen / woven / weaveSeq) loads with defaults
  const old = { v: 1, mode: 'normal', bells: ['bamboo'], notes: [], regions: ['home'], gates: [], grades: {}, pos: [0, 30, -100], yaw: 0, pitch: 0, time: 0.5, graze: 0, charge: 1, hp: 5, lit: ['home.corridor.0'], records: {} };
  const o = S.create('normal', old); assert(o.woven.length === 0 && o.weaveSeq === 0 && o.seen.has('home') && o.visited.has('bamboo') && o.lit.has('home.corridor.0'));
  run(o, 0.1);
  ok(`discovery: place · region · note · creature · keeper in s.seen (saved); barrier eases ${mid.toFixed(2)} → 0.50; a round-5 save loads`);
}

// ------------------------------------------------------------------ [ways] perf: explore with drafts, weaving and discovery on
{
  const s = S.create(); for (const b of W.bells) s.visited.add(b.id); s.wayN = s.visited.size;
  const d = W.get('draft', 'pillars.gap'); s.p.pos = v(d.pos.x, 40, d.pos.z); windUp(s, 0);
  const t0 = performance.now(); run(s, 30, (i) => ({ forward: 1, look: i % 300 < 150 ? 0.6 : -0.6 })); const per = (performance.now() - t0) / (30 * 60);
  assert(per < 0.05 * (process.env.WB_SLOW ? 4 : 1), 'explore step with ways ' + per.toFixed(4) + ' ms');
  ok(`explore step with drafts + 织风 + discovery: ${(per * 1000).toFixed(1)} µs`);
}

// ------------------------------------------------------------------ [ways] 鹊桥 and 月阶 (test bells stand in for the four unbuilt regions; last: they stay registered)
{
  const s = S.create(); for (const id of ['terraces.sluice', 'terraces.hamlet', 'terraces.lip']) s.visited.add(id); run(s, 0.05);
  assert(!s.lit.has('way.magpie'), 'no 紫藤古桥 bells yet: the bridge waits');
  // [orch] stand-ins only for bells a region does not have yet (the region builders add the real ones)
  const add = (region, k, x, y, z) => { if (W.bells.filter((b) => b.region === region).length < W.BELLS_PER[region]) W.addBell({ id: 'test.' + region + k, region, island: null, name: 'test', pos: v(x, y, z) }); };
  add('wisteria', 0, -1650, 120, -1350); add('wisteria', 1, -1600, 120, -1400);
  add('lanterns', 0, 480, 120, -1800); add('lanterns', 1, 520, 120, -1760); add('mirror', 0, 1550, 120, 520); add('mirror', 1, 1500, 120, 560);
  add('frost', 0, 520, 400, 1750); add('frost', 1, 560, 400, 1700);
  assert.equal(W.bells.length, 24); assert.equal(S.bells.length, 24, 'S.bells counts 24');
  const wis = W.bells.filter((b) => b.region === 'wisteria').map((b) => b.id); assert.equal(wis.length, 2, 'two 紫藤古桥 bells');
  const m = S.create(); for (const id of ['terraces.sluice', 'terraces.hamlet', 'terraces.lip', wis[0]]) m.visited.add(id); run(m, 0.05);
  assert(!m.lit.has('way.magpie')); m.visited.add(wis[1]); drain(m); run(m, 0.05);
  let ev = drain(m); assert(m.lit.has('way.magpie') && ev.includes('bridge:magpie') && ev.filter((e) => e === 'bridge:magpie').length === 1, 'bridge:magpie once');
  const mg = W.get('lane', 'magpie'); assert(S.laneLive(m, mg) && !S.laneLive(S.create(), mg));
  const r = S.create('normal', S.serialize(m)); assert(r.lit.has('way.magpie') && S.laneLive(r, mg), '鹊桥 saved'); run(r, 0.1); assert(!r.events.includes('bridge:magpie'), 'no repeat after load');
  // ride it: slow at the crown so the view can be taken in
  const o = {}; W.lanePoint(mg, 0.02, o); m.p.pos = v(o.x, o.y, o.z); windUp(m, Math.atan2(o.tx, o.tz)); m.p.vel = v(o.tx * 46, o.ty * 46, o.tz * 46); S.step(m, { forward: 1 });
  assert(m.p.lane && m.p.lane.id === 'magpie', 'enter 鹊桥');
  let vmin = 1e9, vmax = 0; for (let i = 0; i < 60 * 60 && m.p.lane; i++) { S.step(m, { forward: 1 }); if (m.p.lane && m.p.lane.age > 1) { vmin = Math.min(vmin, m.p.speed); vmax = Math.max(vmax, m.p.speed); } }
  assert(vmin < 40 && vmax > 80, `pace ${vmin.toFixed(0)}…${vmax.toFixed(0)} m/s`);
  // 月阶: all 24 → the stair opens; ride it to 广寒 → moon.arrived
  const z = S.create(); for (const b of W.bells) z.visited.add(b.id); z.visited.delete('vista'); run(z, 0.05); assert(!z.lit.has('way.moonstair'), '23 of 24: closed');
  z.visited.add('vista'); drain(z); run(z, 0.05); ev = drain(z); assert(z.lit.has('way.moonstair') && ev.includes('moonstair'), 'moonstair opens at 24');
  const ms = W.get('lane', 'moonstair'); W.lanePoint(ms, 0, o); z.p.pos = v(o.x, o.y, o.z - 3); windUp(z, 0); S.step(z, { forward: 1 });
  assert(z.p.lane && z.p.lane.id === 'moonstair', 'enter 月阶 from the terrace');
  for (let i = 0; i < 30 * 60 && !z.lit.has('moon.arrived'); i++) S.step(z, { forward: 1 });
  assert(z.lit.has('moon.arrived') && z.events.includes('arrive:moon') && z.seen.has('place:moon'), 'arrive:moon');
  const zr = S.create('normal', S.serialize(z)); assert(zr.lit.has('moon.arrived') && zr.lit.has('way.moonstair'));
  // the debug / prepared-save hook
  const h = S.create(); assert.equal(S.openWay(h, 'moonstair'), true); assert.equal(S.openWay(h, 'moonstair'), false); assert(S.laneLive(h, ms));
  ok(`鹊桥 at wisteria + terraces (pace ${vmin.toFixed(0)}…${vmax.toFixed(0)} m/s, ${mg.length.toFixed(0)} m); 月阶 at 24 → arrive:moon; saved`);
}
console.log('  feel:'); for (const [k, x] of feel) console.log('   ', k.padEnd(30), x);
console.log(`SIM PASS (${n} groups)`);
