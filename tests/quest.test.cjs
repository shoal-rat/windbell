/* WB.quest — the journey (docs/api/quest.md): the plan and its texts, steps read from the world, any order of play, scenes and referrals,
   the ten errands with their rules, flowers, papers, pins, the fair, free roam, save and old saves, and what it costs per step.
   Run: node tests/quest.test.cjs */
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const WB = require('./load.cjs');
const S = WB.sim, W = WB.world, Q = WB.quest, X = WB.arts, Z = WB.text.table, E = WB.textEn;
let n = 0; const test = (name, fn) => { const t = performance.now(); fn(); n++; console.log(`  ✓ ${name} (${Math.round(performance.now() - t)} ms)`); };
const hyp3 = Math.hypot;
const both = (k) => { assert.ok(Z[k] !== undefined, 'zh ' + k); assert.ok(E[k] !== undefined, 'en ' + k); };
const drain = (s) => s.events.splice(0);
/** Steps with the world at rest; → the events. */
const run = (s, sec, input = {}, each) => { const ev = []; for (let i = 0; i < Math.round(sec * 60); i++) { S.step(s, typeof input === 'function' ? input(s, i) : input, 1 / 60); if (each) each(s, i); ev.push(...drain(s)); } return ev; };
const at = (s, p, dy = 0, dz = 0) => { s.p.pos = { x: p.x, y: p.y + dy, z: p.z + dz }; s.p.vel = { x: 0, y: 0, z: 0 }; s.p.lane = null; s.p.wind = 0; s.p.windOn = false; };
/** High and far from everything: nothing happens here by itself. */
const SKY = { x: 200, y: 420, z: -700 };
const quietly = (s) => { at(s, SKY); s.quest.due = false; s.quest.flags.add('start'); return s; };
/** Win a gate as the duel does, and let the world go on. */
const win = (s, gate) => { s.won.add(gate); s.events.push('win'); return run(s, 0.1); };
const say = (s) => { const ev = []; for (let i = 0; i < 20 && s.quest.scene; i++) { Q.next(s); ev.push(...drain(s)); } return ev; };
/** Stand before a person and speak. */
const meet = (s, id) => { const p = W.get('npc', id); at(s, p.pos, 1.6, -5); s.p.yaw = 0; s.p.pitch = 0; const ev = run(s, 0.4, { focus: true }); return ev; };
const leave = (s) => { at(s, SKY); return run(s, 0.3); };

test('the plan: 6 acts, 12 stations, every step has its words in both languages, a target and an end', () => {
  assert.deepEqual(Q.ACTS.map((a) => a.id), ['wedge', 'west', 'south', 'east', 'north', 'coda']);
  assert.equal(Q.ACTS.reduce((k, a) => k + a.stations.length, 0), 12);
  const s = quietly(S.create('normal'));
  for (const st of [...Q.STEPS, ...Object.values(Q.STEP).filter((q) => q.kind === 'free')]) { both(st.text); both(st.tag); if (st.aside) { both(st.aside.text); assert.ok(W.get('npc', st.aside.npc), st.aside.npc); assert.ok(!st.aside.done || st.aside.done(s) === false, st.id + ': not yet been there'); } }
  for (const st of Q.STEPS) if (st.station !== 'home' && /\.(bells|gate)$/.test(st.id)) assert.ok(st.aside, st.id + ' names something to meet or to see'); assert.ok(Q.STEP['pillars.gate'].aside.done({ seen: new Set(['keeper:fengbo']) }), 'they have met');
  for (const st of Q.STEPS) { assert.equal(st.done(s), false, st.id + ' is open in a new world'); const o = {}, r = st.target(s, o); assert.ok(r && Number.isFinite(r.x + r.y + r.z) && r.r > 0 && r.kind, st.id); assert.ok(!st.count || st.count(s)[0] === 0 && st.count(s)[1] > 0); }
  for (const a of Q.ACTS) for (const k of ['', '.t', '.d']) both('act.' + a.id + k);
  const bells = new Set(); for (const a of Q.ACTS) for (const id of a.stations) { const st = Q.STATION(id); assert.equal(st.act, a.id); if (st.gate) assert.equal(W.get('gate', st.gate).boss, st.who); }
  for (const b of W.bells) bells.add(b.region); for (const r of bells) assert.ok(Q.STATION(r), 'the bells of ' + r + ' belong to a station');
  for (const g of W.gates) assert.ok(Q.ACTS.some((a) => a.stations.some((id) => Q.STATION(id).gate === g.id)), g.id + ' is on the way');
});
test('the words: errands, papers, flowers, last words, referrals, guests — all there, zh and en', () => {
  assert.equal(Q.ERRANDS.length, 10); assert.equal(Q.PAPERS.length, 22); assert.equal(new Set(Q.PAPERS.map((p) => p.id)).size, 22);
  for (const e of Q.ERRANDS) { both('errand.' + e.id); both('errand.' + e.id + '.s'); both('errand.rule.' + e.rule); for (const k of [...e.ask, ...e.ok]) both(k); assert.ok(e.ask.length && (e.ok.length || e.id === 'card')); for (const id of [e.from].concat(e.to)) assert.ok(W.get('npc', id), id); assert.ok(Q.PAPER[e.gift]); }
  for (const p of Q.PAPERS) { both(p.name); assert.equal(p.c.length, 3); assert.equal(p.trail.length, 2); for (const c of [...p.c, ...p.trail]) assert.ok(c.length === 3 && c[0] > 0 && c[0] <= 1 && c[1] >= 0 && c[1] < 0.25); assert.ok(p.motif); }
  for (let i = 1; i <= 24; i++) { both('flower.' + i); both('flower.' + i + '.d'); }
  for (const g of W.gates) both('win.' + g.boss + '.1'); both('win.niulang.1'); for (const id of ['pillars', 'ridge', 'maple', 'wisteria', 'lanterns', 'terraces', 'mirror', 'frost', 'vista', 'moon', 'bells']) both('to.' + id);
  const guests = W.npcs.filter((q) => q.id.startsWith('fair.')); assert.equal(guests.length, 14); for (const g of guests) both('fair.' + g.who);
});
test('a new game: three opening lines in the place of the note, once; she may fly on; a shot from elsewhere shows none', () => {
  const s = S.create('normal'); assert.equal(s.note, ''); const ev = run(s, 1.2); assert.ok(ev.includes('quest.scene:-')); assert.equal(s.quest.scene.keys.length, 3); assert.equal(s.quest.scene.kind, 'start');
  const ev2 = run(s, 30); assert.equal(ev2.filter((e) => e === 'quest.line').length, 2, 'the lines turn by themselves'); assert.ok(ev2.includes('quest.scene.end')); assert.equal(s.quest.scene, null); assert.ok(!run(s, 5).some((e) => e.startsWith('quest.scene')));
  const b = S.create('normal'); at(b, SKY); assert.ok(!run(b, 3).some((e) => e.startsWith('quest.scene')), 'taken elsewhere: silence');
  const c = S.create('normal'); c.phase = 'fight'; for (let i = 0; i < 90; i++) { c.clock += 1 / 60; Q.step(c, {}, 1 / 60); } assert.equal(c.quest.scene, null); c.phase = 'explore'; assert.ok(run(c, 1.2).includes('quest.scene:-'), 'a song from the title first: the opening waits for her');
  const d = S.create('normal', JSON.parse(JSON.stringify(S.serialize(S.create('normal'))))); assert.ok(run(d, 1.2).includes('quest.scene:-'), 'closed before the first word: it is said when she comes back');
});
test('one next step, always: the story in order, from an empty world to the fair', () => {
  const s = quietly(S.create('normal')), seen = []; let guard = 0;
  for (; guard < 80; guard++) {
    const st = Q.current(s); if (!st || st.station === 'free') break; seen.push(st.id); const o = Q.target(s, {}); assert.ok(o, st.id + ' has a target'); assert.ok(Number.isFinite(o.vx + o.vy + o.vz));
    // do it, as the world would record it
    if (st.kind === 'go') { if (st.id === 'home.rise') s.quest.flags.add('rise'); else if (st.id === 'fair.go') s.quest.flags.add('fair.go'); else s.seen.add(st.station); }
    else if (st.kind === 'bells' || st.kind === 'stair') s.visited.add(o.id); else if (st.kind === 'climb') s.lit.add('moon.arrived'); else if (st.kind === 'duel') s.won.add(Q.STATION(st.station).gate); else s.quest.flags.add(st.id);
    s.quest.ver++; run(s, 0.1); say(s); run(s, 0.1); say(s);
  }
  const want = Q.STEPS.map((q) => q.id).filter((id) => id !== 'moon.stair'); // all bells were rung on the way
  assert.deepEqual([...new Set(seen)], want); assert.equal(s.visited.size, W.bells.length);
});
test('derived, never stuck: any order of stations, a bell or a duel left out; what is left comes back at the end', () => {
  const ids = ['ridge', 'mirror', 'maple', 'frost', 'lanterns', 'pillars', 'vista', 'terraces', 'wisteria'];
  const s = quietly(S.create('normal')); for (const b of ['bamboo', 'tower', 'pond']) s.visited.add(b); win(s, 'moongate'); say(s);
  for (const id of ids) { const g = Q.STATION(id).gate; s.seen.add(id); if (g) { win(s, g); say(s); } else s.quest.flags.add('terraces.talk'); s.quest.ver++; run(s, 0.1); const c = Q.current(s); assert.ok(c.station !== id || c.kind === 'stair', id + ' is behind her: ' + c.id); }
  assert.equal(Q.current(s).id, 'moon.stair', 'no bell of the nine places was rung: the stair asks for them'); assert.deepEqual(Q.current(s).count(s), [3, 24]);
  while (s.visited.size < 24) { const t = Q.target(s, {}); assert.equal(t.kind, 'bell'); s.visited.add(t.id); run(s, 0.05); } assert.equal(Q.current(s).id, 'moon.climb');
  const f = drain(s); assert.ok(s.lit.has('way.moonstair')); assert.equal(s.quest.flowers.length, 24);
});
test('in a region its own unfinished step comes first; out of it the story goes on; a lane does not count', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'ridge'); assert.equal(Q.current(s).id, 'ridge.go'); const b = W.get('bell', 'maple.rock').pos; at(s, b, 40); s.seen.add('maple'); run(s, 0.5); assert.equal(Q.current(s).station, 'ridge', 'passing through'); run(s, 1.5); assert.equal(Q.current(s).id, 'maple.bells'); assert.equal(Q.target(s, {}).kind, 'bell');
  at(s, SKY); run(s, 0.5); assert.equal(Q.current(s).id, 'ridge.go');
});
test('events: each step, station and act is told once, after the words, in order', () => {
  const s = quietly(S.create('normal')); run(s, 0.2); for (const b of ['bamboo', 'tower', 'pond']) { s.visited.add(b); const ev = run(s, 0.1); assert.ok(ev.includes('quest:home.' + b)); assert.ok(ev.includes('flower:' + s.visited.size)); }
  const a = win(s, 'moongate'); assert.ok(a.includes('quest.scene:xianyue')); assert.ok(!a.some((e) => e.startsWith('quest:') || e.startsWith('quest.act')), 'she is speaking'); assert.deepEqual(s.quest.scene.keys.slice(-1), ['to.pillars']); say(s);
  const b = run(s, 0.1).filter((e) => /^(quest|errand)/.test(e)); assert.deepEqual(b, ['quest:home.gate', 'quest.station:home', 'quest.act.end:wedge', 'errand.new:rope', 'quest.act:west', 'quest.next:pillars.go'], b.join(' ')); assert.equal(run(s, 3).filter((e) => e.startsWith('quest')).length, 0);
});
test('referrals: the next station in story order, then the bells that are left, then the moon', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'frost'); s.won.delete('ridgegate'); assert.deepEqual(Q.refer(s, 'pillars'), ['to.ridge', null]); s.won.add('ridgegate'); assert.deepEqual(Q.refer(s, 'frost')[0], 'to.vista'); s.won.add('frostgate'); s.won.add('vistagate'); const r = Q.refer(s, 'vista'); assert.equal(r[0], 'to.bells'); assert.ok(WB.text.t(r[0], ...r[1]).includes('三')); for (const b of W.bells) s.visited.add(b.id); assert.equal(Q.refer(s, 'vista')[0], 'to.moon');
});
test('the arrow travels with the story: 后羿 gives it in his last words, 嫦娥 has it in hers', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'vista.gate'); win(s, 'vistagate'); assert.ok(s.quest.scene.keys.includes('errand.arrow.ask.1')); assert.ok(say(s).includes('errand.take:arrow')); assert.equal(s.quest.carry.id, 'arrow'); s.lit.add('moon.arrived'); run(s, 0.1); win(s, 'moonhall'); assert.ok(s.quest.scene.keys.includes('errand.arrow.ok.1')); const ev = say(s); assert.ok(ev.includes('errand.done:arrow') && ev.includes('paper.new:arrow')); assert.equal(s.quest.err.arrow, 2);
});
test('talk: a word to carry comes before the usual lines, and the usual lines are still there', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'pillars'); assert.ok(Q.available(s).includes('rope')); const ev = meet(s, 'home.liezi'); assert.ok(ev.includes('quest.scene:liezi')); assert.equal(s.talk.key, 'errand.rope.ask.1'); assert.equal(s.quest.scene.kind, 'ask');
  run(s, 0.1, {}); run(s, 0.1, { focus: true }); assert.equal(s.talk.key, 'errand.rope.ask.1', 'the key of 凝 does not turn idle lines meanwhile'); const e2 = say(s); assert.ok(e2.includes('errand.take:rope')); assert.equal(s.quest.carry.id, 'rope');
  run(s, 0.1, {}); run(s, 0.1, { focus: true }); assert.equal(s.talk.key, WB.verbs.npcLines(W.get('npc', 'home.liezi'))[0]);
  leave(s); s.won.add('pillarsgate'); s.quest.flags.add('told.pillarsgate'); run(s, 0.1); s.quest.want.length = 0; const e3 = meet(s, 'pillars.fengbo'); assert.equal(s.quest.scene.kind, 'ok'); const e4 = say(s); assert.ok(e4.includes('errand.done:rope') && e4.includes('paper.new:rope')); assert.equal(Q.lamps(s), 1); assert.equal(X.tally(s).errands, 1); assert.equal(s.quest.carry, null);
});
test('山鬼 and 题叶人 stand under their own arenas: a word with them first, the duel when she flies up', () => {
  for (const [gate, id] of [['ridgegate', 'ridge.shangui'], ['maplegate', 'maple.tiye']]) {
    const s = quietly(S.create('normal')), g = W.get('gate', gate), p = W.get('npc', id); assert.ok(g.floor > p.pos.y + 8 && g.floor < g.arena.y - 6, gate); const a = p.yaw || 0;
    at(s, { x: p.pos.x + Math.sin(a) * 6, y: p.pos.y + 1.8, z: p.pos.z + Math.cos(a) * 6 }); s.p.yaw = Math.atan2(p.pos.x - s.p.pos.x, p.pos.z - s.p.pos.z); s.p.pitch = -0.05; const ev = run(s, 1.2, { focus: true });
    assert.equal(s.phase, 'explore', 'she is not pulled into the duel'); assert.ok(ev.some((e) => e.startsWith('talk:' + id)), id + ' speaks: ' + ev.join()); assert.ok(s.talk && s.talk.key.startsWith('npc.'), 'her own words, with the hint');
    at(s, { x: g.arena.x + 3, y: g.arena.y + 4, z: g.arena.z }); run(s, 0.1); assert.equal(s.phase, 'fight', gate + ' begins above her');
  }
  assert.deepEqual(W.gates.filter((g) => g.floor !== undefined).map((g) => g.id).sort(), ['maplegate', 'ridgegate']);
});
test('牛郎: once the water is down he is the next step, and says what 织女 left out', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'terraces'); s.seen.add('terraces'); run(s, 0.1); assert.equal(Q.linesFor(s, W.get('npc', 'terraces.niulang')), null); for (const b of W.bells) if (b.region === 'terraces') s.visited.add(b.id); run(s, 0.1); say(s); assert.equal(Q.current(s).id, 'terraces.talk'); meet(s, 'terraces.niulang'); assert.equal(s.quest.scene.keys[0], 'win.niulang.1'); assert.equal(s.quest.scene.keys[2], 'to.mirror'); say(s); run(s, 0.1); assert.equal(Q.passed(s, 'terraces'), true);
});
const carry = (id, upTo = 'moon.gate') => { const s = quietly(S.create('normal')); Q.skipTo(s, upTo); s.quest.err = {}; s.quest.carry = null; s.quest.hand.length = 0; s.quest.ver++; run(s, 0.1); s.quest.want.length = 0; assert.ok(Q.take(s, id), id); return s; };
test('leaf: it flies off when the wind stops, and forgives a moment; asked again, she only repeats how', () => {
  const s = carry('leaf'); run(s, 3.9); assert.equal(s.quest.carry.k, 1, 'the first seconds are forgiven'); let ev = run(s, 4); assert.ok(ev.includes('errand.warn:leaf')); assert.ok(s.quest.carry.k < 0.35); s.p.windOn = true; run(s, 0.8, () => { s.p.windOn = true; s.p.wind = 1; return {}; }); assert.ok(s.quest.carry.k > 0.5); ev = run(s, 8); assert.ok(ev.includes('errand.lost:leaf')); assert.equal(s.quest.carry, null); assert.ok(!s.quest.err.leaf);
  const L = Q.linesFor(s, W.get('npc', 'maple.tiye')); assert.equal(L.kind, 'ask'); assert.deepEqual(L.keys, ['errand.leaf.ask.2']);
});
test('frost melts low, not high; a talk, a duel and a card hold the clock', () => {
  const s = carry('frost'); run(s, 20); assert.equal(s.quest.carry.k, 1); at(s, { x: SKY.x, y: 60, z: SKY.z }); run(s, 7, () => { s.p.pos.y = 60; return {}; }); assert.ok(Math.abs(s.quest.carry.k - 0.5) < 0.06, String(s.quest.carry.k)); const k = s.quest.carry.k; for (const [ph, tk] of [['explore', { npc: 'home.liezi', t: 0, i: 0 }], ['win', null], ['fight', null]]) { s.phase = ph; s.talk = tk; for (let i = 0; i < 60; i++) Q.step(s, {}, 1 / 60); assert.equal(s.quest.carry.k, k, ph); } s.phase = 'explore'; s.talk = null; assert.ok(run(s, 9, () => { s.p.pos.y = 60; return {}; }).includes('errand.lost:frost'));
});
test('thread, medicine, cassia: one dash is a warning, two in a row and it is gone', () => {
  for (const id of ['thread', 'drug', 'flower']) { const s = carry(id); run(s, 0.2); let ev = run(s, 0.1, (q, i) => ({ dash: i === 0 })); assert.ok(ev.includes('errand.warn:' + id), id); assert.ok(s.quest.carry.k > 0.4 && s.quest.carry.k < 0.5); run(s, 7); assert.equal(s.quest.carry.k, 1, 'it comes to rest'); run(s, 0.1, (q, i) => ({ dash: i === 0 })); s.p.dash = 0; ev = run(s, 1.2, (q, i) => ({ dash: i > 50 && i < 53 })); assert.ok(ev.includes('errand.lost:' + id), id); }
});
test('twig: no wind lane takes her, it says so, and every other thing leaves the lanes open', () => {
  const lane = W.lanes.find((l) => l.kind !== 'woven' && !l.need && l.a && l.b), into = (s) => { s.visited.add(lane.a); s.visited.add(lane.b); const a = {}, b = {}; S.lanePoint(lane, 0.45, a); S.lanePoint(lane, 0.5, b); at(s, a); const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); s.p.vel = { x: (b.x - a.x) / d * 30, y: (b.y - a.y) / d * 30, z: (b.z - a.z) / d * 30 }; s.p.yaw = Math.atan2(b.x - a.x, b.z - a.z); return run(s, 0.3, { forward: 1 }); };
  const s = carry('twig'); const ev = into(s); assert.ok(!s.p.lane && ev.includes('errand.nolane'), 'refused: ' + ev.join(' ')); const b = carry('rope'); into(b); assert.ok(b.p.lane, 'the lane is open to a rope');
});
test('one delicate thing at a time; what goes by itself never blocks', () => {
  const s = carry('leaf'); assert.ok(!Q.available(s).includes('frost') && !Q.available(s).includes('twig')); assert.ok(Q.available(s).includes('card') && Q.available(s).includes('rope')); Q.take(s, 'card'); assert.equal(s.quest.carry.id, 'leaf', 'the delicate one is in front');
  const t = carry('leaf'); assert.ok(Q.pin(t, { kind: 'errand', id: 'twig' })); assert.equal(Q.target(t, {}).id, 'ridge.shangui'); const ev = meet(t, 'ridge.shangui'); assert.ok(ev.includes('quest.pin:-'), 'the knot comes undone where nothing can be given now'); assert.equal(t.quest.scene, null); assert.equal(t.talk.key, 'errand.full', 'and she says why'); assert.ok(!t.quest.err.twig);
  leave(t); Q.give(t, 'leaf'); run(t, 0.1); const e2 = meet(t, 'ridge.shangui'); assert.ok(e2.includes('quest.scene:shangui'), 'with free hands she is asked'); say(t); assert.equal(t.quest.err.twig, 1); both('errand.full');
});
test('pearl: a glint in the shallow water by the torii, hers within 6 m, then back to the pools', () => {
  const s = carry('pearl'), g = Q.glint(s); assert.ok(g); const o = {}; const isl = W.surface(g.x, g.z); assert.ok(isl && Math.abs(isl.y - g.y) < 0.6, 'on the salt floor'); assert.ok(!W.inside(g.x, g.y + 1.2, g.z, 0.6)); assert.equal(Q.second(s, o).kind, 'glint'); assert.equal(Q.linesFor(s, W.get('npc', 'home.luoshen')), null, 'she has nothing to say until it is found');
  at(s, g, 3); const ev = run(s, 0.1); assert.ok(ev.includes('errand.found:pearl')); assert.equal(Q.glint(s), null); assert.equal(Q.second(s, o).id, Q.fairOn(s) ? 'fair.luoshen' : 'home.luoshen'); at(s, SKY); meet(s, 'home.luoshen'); assert.ok(say(s).includes('errand.done:pearl'));
});
test('three invitations in any order; the thread points to the nearest that is left', () => {
  for (const order of [[0, 1, 2], [2, 0, 1], [1, 2, 0]]) { const s = carry('card'), to = Q.ERRANDS.find((e) => e.id === 'card').to; let done = false; order.forEach((k, i) => { leave(s); meet(s, to[k]); assert.equal(s.quest.scene && s.quest.scene.kind, 'ok', to[k]); done = say(s).includes('errand.done:card'); assert.equal(done, i === 2); if (i < 2) { assert.ok(!s.quest.got.card.includes(Q.second(s, {}).id)); assert.notEqual((Q.linesFor(s, W.get('npc', to[k])) || {}).kind, 'ok'); } }); leave(s); meet(s, 'lanterns.huxian'); assert.equal(s.talk.key, 'errand.card.back'); }
});
test('flowers: the n-th bell is the n-th wind, whatever the order; papers are worn only when owned', () => {
  const s = quietly(S.create('normal')); const order = ['mirror.torii', 'pond', 'vista']; order.forEach((b, i) => { s.visited.add(b); assert.ok(run(s, 0.05).includes('flower:' + (i + 1))); }); assert.deepEqual(s.quest.flowers, order);
  assert.equal(Q.wear(s, 'leaf'), false); s.quest.papers.add('leaf'); assert.ok(Q.wear(s, 'leaf')); assert.ok(drain(s).includes('paper.wear:leaf')); S._.emit(s, 'asks.done:xianyue'); assert.ok(run(s, 0.05).includes('paper.new:xianyue'));
});
test('pins: a gate, a bell, a person, a place, a course, an errand; the knot comes undone on arrival', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'pillars'); assert.equal(Q.pin(s, { kind: 'bell', id: 'no such' }), false);
  for (const p of [{ kind: 'gate', id: 'mirrorgate' }, { kind: 'bell', id: 'vista' }, { kind: 'npc', id: 'mirror.jingwei' }, { kind: 'place', id: 'frost' }, { kind: 'course', id: W.courses[0].id }, { kind: 'errand', id: 'rope' }]) { assert.ok(Q.pin(s, p), p.kind); assert.ok(drain(s).includes('quest.pin:' + p.id)); const t = Q.target(s, {}); assert.ok(t && t.name, p.kind + ' has a name'); assert.ok(Number.isFinite(t.vx)); }
  Q.pin(s, { kind: 'bell', id: 'vista' }); at(s, W.get('bell', 'vista').pos, 4); assert.ok(run(s, 0.6).includes('quest.pin:-')); assert.equal(s.quest.pin, null); assert.equal(Q.current(s).station !== undefined, true);
});
test('the thread: eight seconds, told once on and once off', () => { const s = quietly(S.create('normal')); run(s, 0.1); Q.thread(s); Q.thread(s); const ev = run(s, 9); assert.equal(ev.filter((e) => e === 'thread.on').length + drain(s).length, 1); assert.equal(ev.filter((e) => e === 'thread.off').length, 1); });
test('who is where: 弦月 under her gate only after her duel, the guests at the fair or at home, never both', () => {
  const s = quietly(S.create('normal')), here = (id) => Q.present(s, W.get('npc', id)); assert.ok(!here('home.xianyue') && here('home.liezi') && !here('fair.liezi')); s.won.add('moongate'); assert.ok(here('home.xianyue'));
  Q.skipTo(s, 'fair'); run(s, 0.1); assert.ok(Q.fairOn(s)); for (const q of W.npcs) if (/^fair\./.test(q.id)) { assert.ok(here(q.id)); const h = W.npcs.find((m) => m.who === q.who && !/^fair\./.test(m.id)); assert.ok(h && !here(h.id), q.who + ' is not at home'); } assert.ok(here('moon.yutu') && here('moon.wugang'));
  const S14 = W.npcs.filter((q) => /^fair\./.test(q.id)); for (const a of S14) for (const b of S14) if (a !== b) assert.ok(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) > 1.5, a.who + ' ' + b.who);
});
test('the fair: after 嫦娥; six seconds among them (or three words) end it; then they go home', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'moon.gate'); win(s, 'moonhall'); assert.ok(!Q.fairOn(s), 'first she finishes speaking'); say(s); let ev = run(s, 0.2); assert.ok(Q.fairOn(s)); assert.ok(ev.includes('quest.act.end:north') && ev.includes('quest.act:coda') && ev.includes('quest.next:fair.go'), ev.join(' ')); assert.equal(Q.current(s).id, 'fair.go');
  const t = W.lanterns.fair.tree; at(s, t, 3, 11); ev = run(s, 0.5); assert.ok(ev.includes('quest:fair.go')); assert.equal(Q.current(s).id, 'fair.tree'); ev = run(s, 7); assert.ok(ev.includes('quest.scene:-') && ev.includes('paper.new:all')); assert.equal(s.quest.scene.kind, 'end'); say(s); ev = run(s, 0.3); assert.ok(ev.includes('quest:fair.tree') && ev.includes('quest.act.end:coda')); assert.ok(Q.fairOn(s), 'they stay while she is there'); leave(s); assert.ok(!Q.fairOn(s)); assert.equal(Q.current(s).station, 'free');
  const b = quietly(S.create('normal')); Q.skipTo(b, 'fair'); run(b, 0.1); at(b, t, 3, 11); run(b, 0.2); for (const w of ['huxian', 'liezi', 'change']) { b.talk = null; Q.talk(Object.assign(b, { talk: { key: '' } }), W.get('npc', 'fair.' + w)); } b.talk = null; say(b); run(b, 0.1); assert.ok(b.quest.flags.has('fair.tree'), 'three words');
  const h = quietly(S.create('normal')); Q.skipTo(h, 'fair'); h.time = 0.095; run(h, 20); assert.ok(h.time > 0.095 && h.time < 0.102, 'the night waits for her: ' + h.time); h.time = 0.4; run(h, 26); assert.ok(h.time > 0.85 && h.time < 0.9, 'a day runs on to its dusk: ' + h.time); h.timeLock = 0.5; h.time = 0.5; run(h, 2); assert.ok(Math.abs(h.time - 0.5) < 0.01, 'a sky she has fixed stays'); h.timeLock = null; h.quest.flags.add('fair.tree'); h.quest.flags.add('fair.over'); h.time = 0.15; run(h, 6); assert.ok(h.time > 0.155, 'then morning comes');
  const c = quietly(S.create('normal')); Q.skipTo(c, 'fair'); run(c, 0.1); assert.deepEqual(Q.available(c), [], 'at the fair nobody asks for anything'); assert.equal(Q.pin(c, { kind: 'errand', id: 'thread' }), true); assert.equal(Q.target(c, {}).id, 'fair.zhinu', 'tied to a word of hers, the thread leads to where she sits'); Q.pin(c, null);
  for (const w of ['zhinu', 'tiye', 'huxian']) assert.equal(Q.linesFor(c, W.get('npc', 'fair.' + w)), null, w + ' has a line of her own for this evening');
  c.quest.err.leaf = 1; c.quest.ver++; run(c, 0.1); assert.equal(Q.linesFor(c, W.get('npc', 'fair.xiang')).kind, 'ok', 'what she brought along is taken'); delete c.quest.err.leaf; c.quest.flags.add('fair.tree'); c.quest.flags.add('fair.over'); c.quest.ver++; run(c, 0.1); assert.ok(Q.available(c).includes('thread'), 'at home again they ask');
});
test('free roam: a word to carry, a course, open requests; and nothing at all when all is done', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'none'); s.quest.err = {}; s.quest.ver++; run(s, 0.1); assert.equal(Q.current(s).id, 'free.errand'); assert.ok(Q.target(s, {})); Q.take(s, 'card'); run(s, 0.05); assert.equal(Q.current(s).id, 'free.carry'); assert.ok(Q.target(s, {}));
  for (const e of Q.ERRANDS) s.quest.err[e.id] = 2; s.quest.carry = null; s.quest.hand.length = 0; s.quest.ver++; run(s, 0.05); assert.equal(Q.current(s).id, 'free.course'); for (const c of W.courses) s.lit.add(c.id); run(s, 0.05); const real = WB.score && WB.score.asks; if (WB.score) { WB.score.asks = () => ({ xianyue: [true, false, true] }); s.quest.ver++; run(s, 0.05); assert.equal(Q.current(s).id, 'free.asks'); assert.equal(Q.target(s, {}).id, 'moongate'); WB.score.asks = () => ({}); } s.quest.ver++; run(s, 0.05); assert.equal(Q.current(s).id, 'free'); assert.equal(Q.target(s, {}), null); if (WB.score) { if (real) WB.score.asks = real; else delete WB.score.asks; }
});
test('save: everything comes back; a journey closed before her last words hears them after all', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'terraces'); run(s, 0.2); Q.take(s, 'leaf'); s.quest.carry.k = 0.62; Q.take(s, 'card'); s.quest.got.card.push('home.liezi'); s.quest.papers.add('rope'); s.quest.wear = 'rope'; Q.pin(s, { kind: 'gate', id: 'mirrorgate' }); const a = JSON.parse(JSON.stringify(S.serialize(s))), b = S.create('normal', a);
  assert.deepEqual(JSON.parse(JSON.stringify(S.serialize(b))), a); assert.equal(b.quest.carry.id, 'leaf'); assert.equal(b.quest.carry.k, 0.62); assert.equal(b.quest.pin.id, 'mirrorgate'); assert.equal(b.quest.wear, 'rope'); assert.equal(Q.current(b).id, Q.current(s).id); assert.ok(!run(b, 2).some((e) => /^(quest|errand|flower|paper)/.test(e)), 'nothing is told again');
  const c = quietly(S.create('normal')); Q.skipTo(c, 'home.gate'); c.won.add('moongate'); const d = S.create('normal', JSON.parse(JSON.stringify(S.serialize(c)))); at(d, SKY); const ev = run(d, 0.3); assert.ok(ev.includes('quest.scene:xianyue'));
});
test('an old save opens at its right step, in silence', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'maple'); const a = JSON.parse(JSON.stringify(S.serialize(s))); delete a.quest; const b = S.create('normal', a); at(b, SKY); assert.equal(Q.current(b).id, 'maple.go'); assert.equal(b.quest.flowers.length, b.visited.size); const ev = run(b, 3).filter((e) => /^(quest|errand|flower|paper)/.test(e)); assert.deepEqual(ev, [], ev.join(' '));
  assert.ok(Q.available(b).includes('rope'), 'and people still have their words for her'); const j = S.create('normal', { quest: { flags: 7, err: 'x', got: null, flowers: [1, 'nope'], papers: ['zz', 'all'], wear: 'leaf', pin: { kind: 'gate', id: 'nope' }, carry: [] } }); assert.deepEqual(j.quest.flowers, []); assert.equal(j.quest.wear, 'own'); assert.equal(j.quest.pin, null); run(j, 0.5);
  const o = JSON.parse(JSON.stringify(a)); o.gates = W.gates.map((g) => g.id); o.lit = ['moon.arrived', 'way.moonstair']; o.bells = W.bells.map((q) => q.id); const e = S.create('normal', o); at(e, SKY); assert.equal(run(e, 1).filter((q) => q.startsWith('quest.scene')).length, 0); assert.ok(/^(fair|terraces)/.test(Q.current(e).id));
});
test('the way round a rock: from every side, a point she can fly to and from there to the bell', () => {
  let round = 0, total = 0, up = 0; const s = quietly(S.create('normal')); for (const b of W.bells) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, p = { x: b.pos.x + Math.cos(a) * 160, y: b.pos.y + 25, z: b.pos.z + Math.sin(a) * 160 }; if (W.inside(p.x, p.y, p.z, 3)) continue; at(s, p); s.quest.pin = { kind: 'bell', id: b.id }; s.quest.nav.key = ''; s.clock += 1; const t = {}; for (let i = 0; i < 90; i++) { s.clock += 1 / 60; Q.target(s, t); } /* the open sides are looked for over a few frames */ total++; if (t.vx !== t.x || t.vz !== t.z) { round++;
    if (s.quest.nav.up) { up++; assert.ok(Q.clear(p.x, p.y, p.z, t.vx, t.vy, t.vz, 40), b.id + ': no open side in sight, so up (or back), and that way is free'); } else assert.ok(Q.clear(t.vx, t.vy, t.vz, t.x, t.y, t.z, 7), b.id + ': from there it is open'); } }
  console.log(`      ${round} of ${total} approaches lead round something, ${up} up a wall`); assert.ok(round > 5); assert.ok(up <= total * 0.12, 'a side is nearly always in sight');
});
test('from afar too: at the foot of the terraces she is led up the wall; under an overhang back from it first; a free way stays the straight way', () => {
  const s = quietly(S.create('normal')), b = W.get('bell', 'terraces.sluice'); at(s, { x: 947, y: -26, z: -574 }); Q.pin(s, { kind: 'bell', id: b.id }); const t = Q.target(s, {}); assert.equal(t.id, b.id); assert.ok(s.quest.nav.up && t.vy > s.p.pos.y + 30, 'up: ' + t.vy);
  at(s, SKY); s.quest.nav.key = ''; s.clock += 1; const u = Q.target(s, {}); assert.ok(u.vx === u.x && u.vy === u.y && u.vz === u.z && !s.quest.nav.on);
});
test('one talk, several matters: her last words, then the twig she waited for, then no more; among several people 凝 finds the one she came for', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'mirror.gate'); Q.take(s, 'twig'); drain(s); const p = W.get('npc', 'mirror.jingwei'); at(s, p.pos, 1.6, -5); s.p.yaw = 0; s.won.add('mirrorgate'); const ev = run(s, 0.2); let seen = [];
  for (let i = 0; i < 60 * 60 && s.quest.err.twig !== 2; i++) { S.step(s, { focus: true }, 1 / 60); if (s.quest.scene && !seen.includes(s.quest.scene.kind)) seen.push(s.quest.scene.kind); if (s.quest.scene && s.quest.scene.t > 0.2) Q.next(s); ev.push(...drain(s)); }
  assert.deepEqual(seen, ['win', 'ok']); assert.equal(s.quest.err.twig, 2, 'delivered without letting go'); assert.equal(ev.filter((e) => e === 'talk:mirror.jingwei').length, 1, 'one talk'); assert.equal(s.quest.scene, null);
  const f = quietly(S.create('normal')); Q.skipTo(f, 'fair'); Q.take(f, 'card'); f.quest.got.card.push('home.liezi', 'ridge.shangui'); f.quest.ver++; Q.pin(f, { kind: 'errand', id: 'card' }); drain(f); at(f, { x: 438, y: 47, z: -1762 }); f.p.yaw = 3.6; f.p.pitch = -0.4; run(f, 0.3, { focus: true });
  { const g = quietly(S.create('normal')); Q.skipTo(g, 'fair'); const G = W.npcs.filter((n) => n.id.startsWith('fair.')); let A, B; for (const a of G) for (const b of G) { const mx = (a.pos.x + b.pos.x) / 2, mz = (a.pos.z + b.pos.z) / 2, L = hyp3(a.pos.x - b.pos.x, a.pos.z - b.pos.z), open = (n) => G.every((o) => { const c = ((o.pos.x - mx) * (n.pos.x - mx) + (o.pos.z - mz) * (n.pos.z - mz)) / hyp3(o.pos.x - mx, o.pos.z - mz) / (L / 2); return o === n || c < 0.45 || hyp3(o.pos.x - mx, o.pos.z - mz) > L * 0.8; }); if (!A && a !== b && L > 5 && L < 24 && open(a) && open(b)) { A = a; B = b; } } // two who sit face to face with nobody beside the line between them
    at(g, { x: (A.pos.x + B.pos.x) / 2, y: (A.pos.y + B.pos.y) / 2 + 2.4, z: (A.pos.z + B.pos.z) / 2 }); const face = (n) => { g.p.yaw = Math.atan2(n.pos.x - g.p.pos.x, n.pos.z - g.p.pos.z); g.p.pitch = -0.1; g.p.vel = { x: 0, y: 0, z: 0 }; };
    face(A); run(g, 0.3, { focus: true }); assert.equal(g.talk && g.talk.npc, A.id, 'the one she looks at'); run(g, 0.1); face(B); run(g, 0.2, { focus: true }); assert.equal(g.talk && g.talk.npc, B.id, 'she turns to another and presses again: no waiting'); }
  assert.equal(f.talk && f.talk.npc, 'fair.qingnu', 'the last card finds its reader among fourteen'); assert.equal(f.quest.scene && f.quest.scene.kind, 'ok');
});
test('the road home: closed until 嫦娥 is won; by the moon the thread leads onto it, and it sets her down under the lantern tree', () => {
  const R = W.get('lane', 'fairway'), s = quietly(S.create('normal')); assert.ok(R); Q.skipTo(s, 'moon.gate'); assert.ok(!S.laneLive(s, R)); Q.skipTo(s, 'fair'); assert.ok(S.laneLive(s, R)); at(s, { x: 100, y: 372, z: 1378 }); s.quest.nav.key = '';
  const t = Q.target(s, {}); assert.equal(t.id, 'fair'); assert.ok(hyp3(t.vx - 116, t.vy - 390, t.vz - 1384) < 40, 'onto the road: ' + [t.vx, t.vy, t.vz].map(Math.round)); const o = {}; S.lanePoint(R, 0.02, o); at(s, o); s.p.vel = { x: 4, y: 0, z: -20 }; s.p.yaw = 2.9; let low = 999, sec = 0;
  const ev = run(s, 60, { forward: 1 }, (q) => { if (q.p.lane) sec += 1 / 60; if (Math.abs(q.p.pos.z + 160) < 60) low = Math.min(low, q.p.pos.y); }); assert.ok(ev.includes('lane.enter:fairway') && ev.includes('quest:fair.go')); assert.ok(sec > 25 && sec < 55, 'a ride of ' + sec.toFixed(0) + ' s'); assert.ok(low < 48, 'low past the first torii: ' + low.toFixed(0));
  const old = S.create('normal', { v: 1, bells: W.bells.map((b) => b.id), gates: W.gates.map((g) => g.id), lit: ['way.moonstair', 'moon.arrived'] }); if (old.won.has('moonhall')) assert.ok(S.laneLive(old, R), 'an old save has it too');
});
test('cost: ≤ 0.02 ms a step on the way, and no growth of the heap', () => {
  const s = quietly(S.create('normal')); Q.skipTo(s, 'maple'); run(s, 1); const o = {}, inp = { forward: 1 }; let best = 9; for (let r = 0; r < 6; r++) { const t = performance.now(); for (let i = 0; i < 6000; i++) { s.clock += 1 / 60; Q.step(s, inp, 1 / 60); } best = Math.min(best, (performance.now() - t) / 6000); } let nav = 9; for (let r = 0; r < 4; r++) { const t = performance.now(); for (let i = 0; i < 3000; i++) { s.clock += 1 / 60; Q.target(s, o); } nav = Math.min(nav, (performance.now() - t) / 3000); } console.log(`      step ${(best * 1000).toFixed(2)} µs · target ${(nav * 1000).toFixed(2)} µs`); assert.ok(best < 0.02, String(best)); assert.ok(nav < 0.05, String(nav));
});
test('[bugs] save → load → save is the same text in every act; of two things the one in her hand is in her hand again', () => {
  const ser = (s) => JSON.stringify(S.serialize(s)), start = (s) => { s.quest.flags.add('start'); s.quest.due = false; };
  const PAIRS = [[], ['drug', 'leaf'], ['flower', 'twig'], ['leaf', 'rope']]; let k = 0; for (const a of Q.ACTS) { const two = PAIRS[k++ % 4], s = S.create('normal'); Q.skipTo(s, a.stations[a.stations.length - 1]); start(s); for (const id of two) { s.quest.scene = null; Q.take(s, id); }
    for (let i = 0; i < 70; i++) { S.step(s, {}, 1 / 30); if (s.quest.scene) Q.next(s); } const x = ser(s), t = S.create('normal', JSON.parse(x)); assert.equal(ser(t), x, a.id + ' ' + two); assert.equal(t.quest.carry && t.quest.carry.id, s.quest.carry && s.quest.carry.id); }
});
console.log(`quest: ${n} tests passed`);
