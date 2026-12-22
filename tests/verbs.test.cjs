/* WB.verbs — 掠 lamp rows, 环 patches (bellflowers, wisps), 径 courses, 凝 talk and lessons (docs/CONTRACT.md §explore).
   Everything is registered here, far out in open sky, so the world owner's data can grow freely. Usage: node tests/verbs.test.cjs */
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const WB = require('./load.cjs');
const S = WB.sim, W = WB.world, M = WB.math, VB = WB.verbs;
const { v } = M;
let n = 0; const ok = (name) => { n++; console.log('  ✓', name); };
const drain = (s) => { const e = s.events.slice(); s.events.length = 0; return e; };
const steps = (s, sec, fn = () => ({})) => { const ev = []; for (let i = 0; i < Math.round(sec * 60); i++) { S.step(s, fn(i)); ev.push(...drain(s)); } return ev; };
/** Open-sky anchors: far from islands and regions (ring of candidates at r = 1500). */
const spots = [];
for (let a = 0; a < 400 && spots.length < 8; a++) {
  const r = 1300 + (a % 5) * 220, x = Math.sin(a * 0.37) * r, z = Math.cos(a * 0.37) * r;
  if (!W.islandsNear(x, z, 260, []).length && spots.every((q) => Math.hypot(q.x - x, q.z - z) > 450)) spots.push(v(x, 200, z)); // [east] 260 m (was 320): with every region built only 4 spots kept 320 m from any island
}
assert(spots.length >= 6, 'open sky for the test fixtures');
const at = (s, P, yaw = 0, pitch = 0) => { s.p.pos = { ...P }; s.p.vel = v(); s.p.yaw = yaw; s.p.pitch = pitch; s.vb.px = P.x; s.vb.py = P.y; s.vb.pz = P.z; };
const windUp = (s, yaw = 0) => { s.p.yaw = yaw; s.p.pitch = 0; s.p.wind = 1; s.p.windOn = true; s.p.vel = v(Math.sin(yaw) * 46, 0, Math.cos(yaw) * 46); s.p.speed = 46; };

// ------------------------------------------------------------------ fixtures
const A0 = spots[0], ROW = W.addRow({ id: 't-row', region: 't', pts: [0, 1, 2, 3, 4].map((i) => ({ x: A0.x, y: A0.y, z: A0.z + i * 12 })), reward: 'charge' });
const A1 = spots[1], FLOWER = W.addPatch({ id: 't-flowers', region: 't', kind: 'bellflower', pos: v(A1.x + 23.5, A1.y, A1.z), r: 6, n: 14, reward: 'charge' });
const A2 = spots[2], WISP = W.addPatch({ id: 't-wisps', region: 't', kind: 'wisp', pos: v(A2.x + 23.5, A2.y, A2.z), n: 9, to: v(A2.x, A2.y, A2.z + 200) });
const A3 = spots[3], COURSE = W.addCourse({ id: 't-course', region: 't', pts: [0, 1, 2, 3].map((i) => v(A3.x, A3.y + i * 3, A3.z + 40 + i * 45)), r: 9, reward: 'charge' });
const A4 = spots[4];
W.addNote({ id: 't-note', region: 't', pos: v(A4.x + 400, A4.y, A4.z), text: '测试风笺：远处的字。' });
const NPC = W.addNpc({ id: 't-liezi', who: 'liezi', region: 't', pos: v(A4.x, A4.y - 1.45, A4.z + 10), pose: 'stand', lesson: 'wind' });
const A5 = spots[5];
W.addNpc({ id: 't-xiang', who: 'xiang', region: 't', pos: v(A5.x, A5.y - 1.45, A5.z + 10), lesson: 'loop' });
W.addNpc({ id: 't-luoshen', who: 'luoshen', region: 't', pos: v(A5.x + 200, A5.y - 1.45, A5.z + 10), lesson: 'wave' });

// ------------------------------------------------------------------ 掠 lamp rows: either direction, only at ≥ 20 m/s, all lit → row + reward
{
  const slow = S.create(); at(slow, v(A0.x + 3, A0.y, A0.z - 20));
  steps(slow, 4, () => { slow.p.vel = v(0, 0, 15); return { forward: 0.6 }; });
  assert.equal(slow.lit.size, 0, 'nothing lights below 20 m/s (speed ' + slow.p.speed.toFixed(1) + ')');
  for (const dir of [1, -1]) {
    const s = S.create(); const z0 = dir > 0 ? A0.z - 30 : A0.z + 80;
    at(s, v(A0.x + 4, A0.y + 2, z0), dir > 0 ? 0 : Math.PI); windUp(s, dir > 0 ? 0 : Math.PI);
    const c0 = s.p.charge, order = [];
    const ev = steps(s, 3, () => ({ forward: 1 }));
    for (const e of ev) if (e.startsWith('lit:')) order.push(+e.split('.').pop());
    assert.equal(order.length, 5, 'five lamps light: ' + ev.join(' '));
    assert.deepEqual(order, dir > 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0], 'they light in the order flown');
    assert(ev.includes('row:t-row') && s.lit.has('t-row') && s.p.charge === Math.min(3, c0 + 1), 'row complete + reward');
    assert.equal(ev.filter((e) => e === 'row:t-row').length, 1);
  }
  // cruise (26 m/s, no wind) is enough; 8 m to the side is not
  const c = S.create(); at(c, v(A0.x + 6, A0.y, A0.z - 20)); c.p.vel = v(0, 0, 26);
  steps(c, 1.2, () => ({ forward: 0.8 }));
  assert(c.lit.has('t-row.0') && !c.p.windOn, 'cruise lights a lamp');
  const far = S.create(); at(far, v(A0.x + 8, A0.y, A0.z - 20)); windUp(far, 0); steps(far, 2.5, () => ({ forward: 1 }));
  assert.equal(far.lit.size, 0, '8 m off: nothing');
  ok('掠 rows: lamps light in the order flown (both ways), cruise is enough, < 20 m/s or > 7 m off is not; row:<id> + charge');
}

// ------------------------------------------------------------------ 环 bellflowers: the loop must contain the patch
{
  const s = S.create(); at(s, A1); windUp(s, 0); const c0 = s.p.charge;
  const ev = steps(s, 4, () => ({ forward: 1, look: 1 }));
  assert(ev.some((e) => e.startsWith('loop:')), 'a loop closed');
  assert(ev.includes('patch:t-flowers') && s.lit.has('t-flowers') && s.p.charge === c0 + 1, 'the loop around it wakes it: ' + ev.join(' '));
  const again = steps(s, 4, () => ({ forward: 1, look: 1 }));
  assert(!again.includes('patch:t-flowers'), 'once');
  const miss = S.create(); at(miss, v(A1.x - 60, A1.y, A1.z)); windUp(miss, 0);
  const ev2 = steps(miss, 4, () => ({ forward: 1, look: 1 }));
  assert(ev2.some((e) => e.startsWith('loop:')) && !ev2.includes('patch:t-flowers'), 'a loop beside it does nothing');
  const hi = S.create(); at(hi, v(A1.x, A1.y + 30, A1.z)); windUp(hi, 0);
  const ev3 = steps(hi, 4, () => ({ forward: 1, look: 1 }));
  assert(ev3.some((e) => e.startsWith('loop:')) && !ev3.includes('patch:t-flowers'), 'a loop 30 m above does nothing (y outside the loop volume)');
  ok('环 bellflowers: a loop around wakes them (+reward, once); beside or 30 m above does not');
}

// ------------------------------------------------------------------ 环 wisps: follow, then deliver by skimming past `to`; lost on fall
{
  const s = S.create(); at(s, A2); windUp(s, 0);
  let ev = steps(s, 4, () => ({ forward: 1, look: 1 }));
  assert(ev.includes('wisp:9') && s.wisps && s.wisps.from === 't-wisps' && s.wisps.n === 9, 'wisps follow: ' + ev.join(' '));
  assert(!s.lit.has('t-wisps'), 'not delivered yet');
  // fly to `to` (straight north from A2, 200 m): aim and go
  at(s, v(A2.x, A2.y, A2.z + 120)); windUp(s, 0);
  ev = steps(s, 3, () => ({ forward: 1 }));
  assert(ev.includes('deliver:t-wisps') && s.lit.has('t-wisps') && !s.wisps, 'skimming past the mark delivers them');
  // a second traveller loses them in a fall
  const f = S.create(); at(f, A2); windUp(f, 0); steps(f, 4, () => ({ forward: 1, look: 1 }));
  assert(f.wisps); WB.duel.fall(f); assert.equal(f.wisps, null, 'a fall sends them home'); assert(!f.lit.has('t-wisps'));
  ok('环 wisps: loop → wisp:9, they follow; past the mark at speed → deliver:<id>; fall → back to the patch');
}

// ------------------------------------------------------------------ 径 course: in order, inside r, without losing the wind
{
  const s = S.create(); at(s, v(A3.x + 2, A3.y, A3.z)); windUp(s, 0);
  const c0 = s.p.charge;
  let ev = steps(s, 5, () => ({ forward: 1, lookUp: s.p.pitch < 0.064 ? 0.3 : 0 }));
  const rings = ev.filter((e) => e.startsWith('ring:t-course:'));
  assert.deepEqual(rings, ['ring:t-course:0', 'ring:t-course:1', 'ring:t-course:2', 'ring:t-course:3'], 'four rings in order: ' + ev.join(' '));
  assert(ev.includes('course:t-course') && s.lit.has('t-course') && s.p.charge === c0 + 1 && !s.course, 'complete + reward');
  // losing the wind resets the run
  const r = S.create(); at(r, v(A3.x, A3.y, A3.z)); windUp(r, 0);
  ev = steps(r, 2.1, () => ({ forward: 1 }));
  assert(ev.includes('ring:t-course:0') && ev.includes('ring:t-course:1') && r.course && r.course.i === 2);
  ev = steps(r, 0.4, () => ({ forward: 0 }));
  assert(ev.includes('course.lost:t-course') && !r.course, 'wind lost → reset');
  // outside r (12 m to the side) never starts; skipping ring 0 never starts
  const o = S.create(); at(o, v(A3.x + 12, A3.y, A3.z)); windUp(o, 0); ev = steps(o, 5, () => ({ forward: 1 }));
  assert(!ev.some((e) => e.startsWith('ring:')), 'outside r');
  const k = S.create(); at(k, v(A3.x, A3.y + 3, A3.z + 60)); windUp(k, 0); ev = steps(k, 4, () => ({ forward: 1, lookUp: k.p.pitch < 0.064 ? 0.3 : 0 }));
  assert(!ev.includes('course:t-course') && !ev.some((e) => e.startsWith('ring:')), 'starting mid-course threads nothing: ' + ev.join(' '));
  // no wind (cruise): rings do not count
  const c = S.create(); at(c, v(A3.x, A3.y, A3.z)); c.p.vel = v(0, 0, 26); ev = steps(c, 1, () => { c.p.wind = 0; return { forward: 0.8 }; });
  assert(!ev.some((e) => e.startsWith('ring:')), 'cruise does not thread');
  ok('径 course: rings in order inside r while riding the wind → course:<id> + reward; wind lost → course.lost, reset');
}

// ------------------------------------------------------------------ 凝 talk: focus near a person → hover, target, lines advance per press
{
  const s = S.create(); at(s, v(A4.x, A4.y, A4.z)); s.p.vel = v(0, 0, 26);
  let ev = steps(s, 1.2, () => ({ focus: true }));
  assert(ev.includes('talk:t-liezi'), 'talk starts: ' + ev.join(' '));
  assert(s.talk && s.talk.npc === 't-liezi' && s.talk.key === 'npc.liezi.1' && s.talk.i === 0);
  assert(s.focusTarget && Math.abs(s.focusTarget.y - (NPC.pos.y + 1.45)) < 1e-6 && s.p.lock, 'focus target = her head; locked');
  steps(s, 2.5, () => ({ focus: true }));
  const fd = Math.hypot(s.p.pos.x - NPC.pos.x, s.p.pos.y + 0.35 - (NPC.pos.y + 1.45), s.p.pos.z - NPC.pos.z);
  assert(s.p.speed < 0.6 && Math.abs(fd - 4.5) < 0.6, 'eases to a hover 4.5 m from her face: ' + fd.toFixed(2) + ' m, ' + s.p.speed.toFixed(2) + ' m/s');
  assert(Math.abs(M.angDiff(0, s.p.yaw)) < 0.05, 'faces her');
  steps(s, 0.2, () => ({})); steps(s, 0.2, () => ({ focus: true }));
  assert.equal(s.talk.key, 'npc.liezi.2', 'a second press: next line');
  steps(s, 0.2, () => ({})); steps(s, 0.2, () => ({ focus: true })); steps(s, 0.2, () => ({})); steps(s, 0.2, () => ({ focus: true }));
  assert.equal(s.talk.key, 'npc.liezi.4');
  steps(s, 0.2, () => ({})); steps(s, 0.2, () => ({ focus: true })); assert.equal(s.talk.key, 'npc.liezi.1', 'lines wrap');
  // released: the line lingers ~7 s, then goes; the lock ends at once
  steps(s, 1, () => ({})); assert(s.talk && !s.p.lock && !s.focusTarget);
  steps(s, 7, () => ({})); assert.equal(s.talk, null, 'line fades after release');
  // behind her back (she is behind the traveller) → no talk; too far → no talk
  const b = S.create(); at(b, v(A4.x, A4.y, A4.z + 18), 0); steps(b, 0.5, () => ({ focus: true })); assert.equal(b.talk, null, 'behind: nothing');
  const f = S.create(); at(f, v(A4.x, A4.y, A4.z - 12), 0); steps(f, 0.5, () => ({ focus: true })); assert.equal(f.talk, null, '22 m: nothing');
  // notes: within 8 m ahead
  const nn = S.create(); at(nn, v(A4.x + 400, A4.y, A4.z - 6), 0); ev = steps(nn, 0.4, () => ({ focus: true }));
  assert(nn.talk && nn.talk.note === 't-note' && nn.talk.text && nn.found.has('t-note') && ev.includes('note:t-note'), 'a note reads aloud');
  // in a duel focus belongs to the keeper
  const d = S.create(); d.p.pos = v(W.gates[0].arena.x, W.gates[0].arena.y + 30, W.gates[0].arena.z - 30); S.startDuel(d, W.gates[0]);
  steps(d, 0.2, () => ({ focus: true })); assert.equal(d.talk, null); assert(d.focusTarget === d.duel.pos);
  ok('凝 talk: hover, target = head, lines advance per press and wrap; line lingers 7 s; front 16 m only; notes 8 m; not in duels');
}

// ------------------------------------------------------------------ lessons: by doing, after hearing the teacher; done line
{
  // wind: not before talking
  const pre = S.create(); at(pre, v(W.FLOOR_Y + 0 + A4.x + 300, W.FLOOR_Y + 1.6, A4.z)); windUp(pre, 0); steps(pre, 5, () => ({ forward: 1 }));
  assert(!pre.lit.has('lesson.wind'), 'not learnt without the teacher');
  const s = S.create(); at(s, v(A4.x, A4.y, A4.z)); steps(s, 0.5, () => ({ focus: true }));
  assert(s.vb.open.has('wind'));
  // ride over the cloud crests at full wind
  at(s, v(A4.x + 300, W.FLOOR_Y + 1.6, A4.z)); windUp(s, 0);
  let ev = steps(s, 2.5, () => ({ forward: 1 }));
  assert(!ev.includes('lesson:wind'), 'not yet: 2.5 s');
  ev = steps(s, 1.5, () => ({ forward: 1 }));
  assert(ev.includes('lesson:wind') && s.lit.has('lesson.wind'), 'wind lesson after 3 s full wind + 2 s low');
  // far from her (300 m): no done line now; next talk opens with it
  assert(!s.talk || s.talk.npc !== 't-liezi');
  at(s, v(A4.x, A4.y, A4.z)); steps(s, 0.5, () => ({ focus: true }));
  assert.equal(s.talk.key, 'npc.liezi.done', 'she greets the learnt lesson');
  // loop lesson: near her the done line comes at once
  const l = S.create(); at(l, v(A5.x, A5.y, A5.z)); steps(l, 0.5, () => ({ focus: true }));
  windUp(l, 0); ev = steps(l, 4, () => ({ forward: 1, look: 1 }));
  assert(ev.includes('lesson:loop') && l.talk && l.talk.key === 'npc.xiang.done' && l.talk.far, 'loop lesson + done line within 90 m: ' + ev.join(' '));
  // wave lesson: ring a rung bell again
  const w = S.create(); at(w, v(A5.x + 200, A5.y, A5.z)); steps(w, 0.5, () => ({ focus: true }));
  const bell = W.bells[0]; w.visited.add(bell.id); at(w, v(bell.pos.x, bell.pos.y, bell.pos.z - 30)); windUp(w, 0);
  ev = steps(w, 1.2, () => ({ forward: 1 }));
  assert(ev.includes('bell.ring:' + bell.id) && ev.includes('lesson:wave') && w.lit.has('lesson.wave'), 'wave lesson');
  ok('lessons: wind (3 s full + 2 s low) · loop · wave, only after hearing the teacher; lesson:<id>, flag, done line');
}

// ------------------------------------------------------------------ save: lit round-trips; old saves load
{
  const s = S.create(); s.lit.add('t-row.0'); s.lit.add('t-row'); s.lit.add('lesson.loop');
  const save = JSON.parse(JSON.stringify(S.serialize(s)));
  assert.deepEqual(save.lit.slice().sort(), ['lesson.loop', 't-row', 't-row.0']);
  const b = S.create('normal', save); assert.deepEqual([...b.lit].sort(), ['lesson.loop', 't-row', 't-row.0']);
  const old = { ...save }; delete old.lit; assert.equal(S.create('normal', old).lit.size, 0, 'round-2 saves load');
  const junk = S.create('normal', { ...save, lit: [3, null, 'ok', { a: 1 }] }); assert.deepEqual([...junk.lit], ['ok']);
  ok('save: lit round-trips, old saves load, junk dropped');
}

// ------------------------------------------------------------------ determinism + perf (40 rows, 40 patches, 20 courses)
{
  const base = spots[6] || spots[5];
  for (let i = 0; i < 40; i++) W.addRow({ id: 'p-row' + i, region: 'p', pts: [0, 1, 2, 3, 4, 5].map((k) => ({ x: base.x + i * 9 - 180, y: base.y, z: base.z + k * 10 })) });
  for (let i = 0; i < 40; i++) W.addPatch({ id: 'p-pa' + i, region: 'p', kind: i % 2 ? 'wisp' : 'bellflower', pos: v(base.x + i * 7, base.y, base.z - 40), to: v(base.x, base.y, base.z + 300) });
  for (let i = 0; i < 20; i++) W.addCourse({ id: 'p-co' + i, region: 'p', pts: [0, 1, 2, 3, 4].map((k) => v(base.x + i * 15 - 150, base.y + k, base.z - 60 + k * 30)) });
  const session = () => {
    const s = S.create(); at(s, v(base.x - 200, base.y, base.z + 20)); windUp(s, Math.PI / 2);
    let h = 0;
    for (let i = 0; i < 1200; i++) { S.step(s, { forward: 1, look: i < 480 ? 0 : 1, focus: i % 500 > 490 }); for (const e of s.events) for (let k = 0; k < e.length; k++) h = (h * 31 + e.charCodeAt(k)) >>> 0; s.events.length = 0; }
    return [h, s.lit.size];
  };
  const a = session(), b = session(); assert.deepEqual(a, b); assert(a[1] >= 40, 'the session lit lamps: ' + a[1]);
  const s = S.create(); at(s, v(base.x - 100, base.y, base.z - 80)); windUp(s, 0.5);
  const inp = { forward: 1, look: 0.3 }, times = [];
  for (let k = 0; k < 40; k++) {
    const t = performance.now();
    for (let i = 0; i < 200; i++) { VB.pre(s, inp, 1 / 60); VB.step(s, inp, 1 / 60); s.p.pos.x += 0.5; }
    times.push((performance.now() - t) / 200);
  }
  times.sort((x, y) => x - y);
  const per = times[20];
  console.log(`  perf: verbs pre+step ${(per * 1000).toFixed(2)} µs per step (40 rows, ${W.patches.length} patches, ${W.courses.length} courses)`);
  assert(per < 0.05 * (process.env.WB_SLOW ? 4 : 1), 'over budget: ' + per.toFixed(4) + ' ms');
  ok(`determinism (${a[1]} flags); perf ${(per * 1000).toFixed(1)} µs/step`);
}
console.log(`VERBS PASS (${n} groups)`);
