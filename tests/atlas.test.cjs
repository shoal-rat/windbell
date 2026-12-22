/* WB.atlas — what the chart and the journal 行记 know (pure). docs/api/atlas.md. Usage: node tests/atlas.test.cjs */
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
const A = WB.atlas, W = WB.world, S = WB.sim;
let n = 0; const ok = (name) => { n++; console.log('  ✓', name); };
const t0 = Date.now();

// a synthetic save: 4 bells, 3 slips, 2 figures, 2 creatures, one keeper's seals
const save = { v: 1, mode: 'normal', bells: ['bamboo', 'pond', 'tower', 'pillars.crown'], notes: [W.notes[0].id, W.notes[1].id, W.notes[5].id], regions: ['home', 'pillars'],
  gates: ['moongate'], grades: { moongate: ['harmony', 'break', null] }, lit: [], records: {}, seen: ['keeper:liezi', 'keeper:xiang', 'creature:crane', 'creature:koi'],
  pos: [0, 20, -100], time: 0.1 };
const st = A.empty();
st.notes = [W.notes[5].id, W.notes[0].id]; st.bells.pond = { d: 2, t: 0.5, n: 1 };
const v = A.view(save), j = A.journal(v, st, []);

// bells: exactly the rung ones, unrung only as a count in a seen region
const rung = [].concat(...j.bells.map((b) => b.rung.map((x) => x.id)));
assert.deepEqual(rung.sort(), save.bells.slice().sort(), 'rung bells listed');
assert.equal(j.bells.find((b) => b.region === 'pillars').unrung, W.bells.filter((b) => b.region === 'pillars').length - 1);
assert.ok(!j.bells.some((b) => b.region === 'ridge'), 'an unseen region with no bell rung is not listed');
assert.equal(j.bells.find((b) => b.region === 'home').rung.find((x) => x.id === 'pond').when, '第三日 · 午时', 'first-ring hour from the store');
ok('铃: the rung bells (with day · hour from the store), unrung ones only as a count');

// notes: found ones in the order found, blanks counted per seen region
const found = [].concat(...j.notes.map((r) => r.found.map((x) => x.id)));
assert.deepEqual(found.slice().sort(), save.notes.slice().sort());
const home = j.notes.find((r) => r.region === W.notes[5].region);
if (W.notes[5].region === W.notes[0].region) assert.equal(home.found[0].id, W.notes[5].id, 'order found kept');
assert.ok(j.notes.every((r) => r.blank === W.notes.filter((q) => q.region === r.region).length - r.found.length));
ok('笺: found slips in the order found; the rest of a seen region as blank slips');

// figures + keepers
const who = j.people.map((p) => p.who).sort();
assert.deepEqual(who, ['liezi', 'xiang', 'xianyue'], 'figures met: ' + who);
const xy = j.people.find((p) => p.who === 'xianyue');
assert.deepEqual(xy.best.grades, ['harmony', 'break', null]); assert.ok(xy.rule.length > 4 && xy.src.length > 4);
assert.ok(j.people.find((p) => p.who === 'liezi').src.includes('《'), 'source text named');
ok('人: met figures + keeper with her seals, rule (seen) and source text');

// creatures
assert.deepEqual(j.creatures.filter((c) => c.seen).map((c) => c.kind).sort(), ['crane', 'koi']);
assert.ok(j.creatures.filter((c) => !c.seen).every((c) => c.name === '' && c.line === ''), 'unseen kinds have no names');
ok('灵: seen kinds named, the rest nameless outlines');

// music: the keeper's piece heard (grades without records)
assert.ok(j.music.some((m) => m.id === 'xianyue' && m.best[0] === 'harmony'));
ok('曲: pieces heard with best seals');

// empty save → empty-but-valid pages
const e = A.journal(A.view({}), A.empty(), []);
assert.deepEqual([e.bells.length, e.notes.length, e.people.length, e.music.length], [0, 0, 0, 0]);
assert.equal(e.creatures.filter((c) => c.seen).length, 0); assert.ok(e.creatures.length >= 13);
const fresh = A.journal(A.view(S.create('normal')), A.empty(), []);
assert.equal(fresh.people.length, 0); assert.equal(fresh.bells.length, 0);
ok('empty save (and a fresh sim) → empty, valid pages');

// broken store values are ignored
for (const bad of [null, '', '{', '[]', '{"v":2}', '{"v":1,"bells":7,"notes":{"x":1},"lines":"no","flown":"NaN"}', '{"v":1,"bells":{"nope":{"d":1}},"notes":["nope",3]}']) {
  const s = A.parse(bad);
  assert.deepEqual(Object.keys(s.bells), []); assert.deepEqual(s.notes, []); assert.equal(s.flown, 0);
}
const good = A.parse(JSON.stringify(Object.assign(A.empty(), { day: 3, bells: { pond: { d: 1, t: 0.25, n: 1 } }, notes: [W.notes[2].id] })));
assert.equal(good.day, 3); assert.equal(good.bells.pond.t, 0.25); assert.equal(good.notes[0], W.notes[2].id);
ok('windbell.journal.v1: broken / foreign values ignored, a good one read back');

// chart marks follow DESIGN §4.5: no unrung bell, no unfound slip, lanes only between rung bells
const m = A.marks(v);
assert.ok(m.filter((x) => x.k === 'bell').every((x) => save.bells.includes(x.id)) && m.filter((x) => x.k === 'bell').length === 4, 'bells = rung');
assert.ok(m.filter((x) => x.k === 'note').every((x) => save.notes.includes(x.id)) && m.filter((x) => x.k === 'note').length === 3, 'notes = found');
for (const l of m.filter((x) => x.k === 'lane' && !x.woven)) assert.ok(save.bells.includes(l.lane.a) && save.bells.includes(l.lane.b), 'lane ' + l.id);
assert.equal(m.filter((x) => x.k === 'lane').length, 3, 'the three home lanes');
assert.ok(!m.some((x) => x.k === 'way'), 'no way before it opened');
assert.deepEqual(m.filter((x) => x.k === 'gate').map((x) => x.who), ['xianyue']);
assert.deepEqual(m.filter((x) => x.k === 'npc').map((x) => x.who).sort(), ['liezi', 'xiang']);
const late = A.demo('late'), ml = A.marks(A.view(late.save));
assert.equal(ml.filter((x) => x.k === 'way').length, 2, '鹊桥 + 月阶 once open'); assert.equal(ml.filter((x) => x.k === 'bell').length, 24);
ok('chart marks: rung bells, found slips, live lanes, met keepers and figures only');

// feed: first-ring hour, order found, lines heard, day count, fresh game resets
const sim = S.create('normal'), fs = A.empty();
sim.time = 0.9; A.feed(fs, sim, 0.5, true);
sim.visited.add('bamboo'); sim.found.add(W.notes[3].id); sim.time = 0.95;
assert.ok(A.feed(fs, sim, 0.5, true));
sim.time = 0.05; sim.found.add(W.notes[1].id); A.feed(fs, sim, 0.5, true);
assert.equal(fs.day, 1); assert.equal(fs.bells.bamboo.d, 0); assert.equal(fs.bells.bamboo.t, 0.95);
assert.deepEqual(fs.notes, [W.notes[3].id, W.notes[1].id]); assert.equal(fs.flown, 1.5);
sim.talk = { npc: 'home.liezi', i: 2 }; A.feed(fs, sim, 0, false); sim.talk = { npc: 'home.liezi', i: -1 }; A.feed(fs, sim, 0, false);
assert.deepEqual(fs.lines['home.liezi'], { n: 3, done: true });
const s2 = S.create('normal'); A.feed(fs, s2, 0, true);
assert.deepEqual(fs.notes, []); assert.equal(fs.run, 1);
ok('feed: hour of the first ring, order found, lines heard, days, a fresh game starts a fresh journal');

// encore dots (play's save field, may be absent)
const ve = A.view(Object.assign({}, save, { encores: { moongate: [0.7, 0.2, 0.61] } }));
assert.deepEqual(A.keepers(ve)[0].best.encore, [true, false, true]);
assert.deepEqual(A.keepers(v)[0].best.encore, [false, false, false]);
ok('encore ≥ 0.6 → a dot under that movement (absent field → none)');

// summary + words
const su = A.summary(A.view(late.save), late.store);
assert.equal(su.bells, 24); assert.ok(su.minutes > 0 && su.people > 10);
assert.equal(A.hourName(0), '子时'); assert.equal(A.hourName(0.5), '午时'); assert.equal(A.dayName(0), '第一日'); assert.equal(A.cn(21), '二十一');
ok('summary for the ending + time words');
console.log(`atlas: ${n} checks passed (${Date.now() - t0} ms)`);
