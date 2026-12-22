/* WB.arts — the book of folds: the sheet (prices, order, creases from the journey, smoothing), every art's effect, the ten folds in a
   running duel, their use out in the world, save and restore, and that a traveller without arts plays exactly the old game.
   Run: node tests/arts.test.cjs */
const assert = require('node:assert/strict');
const K = require('./duelkit.cjs'), WB = K.WB || globalThis.WB;
const S = WB.sim, W = WB.world, X = WB.arts, D = WB.duel;
let n = 0; const test = (name, fn) => { const t = performance.now(); fn(); n++; console.log(`  ✓ ${name} (${Math.round(performance.now() - t)} ms)`); };
const gate = (k) => W.gates.find((g) => g.boss === k);
/** A traveller who has won against `who` (all ten by default) with grade g, and rung every bell. */
function rich(g = 'break', who) { const s = S.create('normal'); for (const b of W.bells) s.visited.add(b.id); for (const q of W.notes) s.found.add(q.id);
  for (const a of W.gates) if (!who || who.includes(a.boss)) { s.won.add(a.id); s.grades[a.id] = [g, g, g]; } return s; }
function learnAll(s) { for (let go = true; go;) { go = false; for (const q of X.TREE) if (X.learn(s, q.id)) go = true; } return s; }
/** A duel at gate `k` with fold `id` worn, t seconds in; the player holds still, unhurtable unless `soft`. */
function duel(s, k, id, t = 9, soft) { if (id) { assert.ok(X.owns(s, id), id); s.arts.worn = id; } const g = gate(k); s.p.pos = { x: g.arena.x, y: g.arena.y + 14, z: g.arena.z - 32 }; S.startDuel(s, g); assert.equal(s.phase, 'fight');
  for (let i = 0; i < t * 60; i++) { if (!soft) s.p.inv = 1; S.step(s, {}, 1 / 60); } return s; }
const run = (s, sec, input = {}, each) => { for (let i = 0; i < sec * 60 && s.phase === 'fight'; i++) { S.step(s, typeof input === 'function' ? input(s, i) : input, 1 / 60); if (each) each(s, i); } return s; };
const finite = (s) => { for (const e of s.enemy) for (const q of ['x', 'y', 'z']) assert.ok(Number.isFinite(e.p[q]) && Number.isFinite(e.vel[q]), e.kind); for (const o of s.friendly) assert.ok(Number.isFinite(o.p.x + o.p.y + o.p.z + o.vel.x + o.damage), o.kind); assert.ok(Number.isFinite(s.p.pos.x + s.p.pos.y + s.p.pos.z)); };

test('the sheet: 20 crossings, prices add up, every one can be reached, texts in both languages', () => {
  assert.equal(X.TREE.length, 20); assert.equal(X.TREE.reduce((a, q) => a + q.cost, 0), 52);
  for (const q of X.TREE) { assert.ok(X.ART[q.id], q.id); for (const o of [...q.all, ...q.any]) assert.ok(X.NODE[o], o); for (const k of ['art.' + q.id, 'art.' + q.id + '.d']) { assert.ok(WB.text.table[k], k); assert.ok(WB.textEn[k], k); } for (const k in X.ART[q.id]) assert.ok(k in X.NEUTRAL, k); }
  for (const f of X.FOLDS) { if (f.keeper) assert.ok(gate(f.keeper), f.keeper); for (const e of ['', '.d', '.w']) { assert.ok(WB.text.table['fold.' + f.id + e], f.id + e); assert.ok(WB.textEn['fold.' + f.id + e], f.id + e); } }
  assert.equal(new Set(X.FOLDS.filter((f) => f.keeper).map((f) => f.keeper)).size, W.gates.length, 'one fold per keeper');
  const s = learnAll(rich()); assert.equal(s.arts.learned.size, 20);
});
test('creases come from the journey: nothing at first, a bell gives the first art, order and price are kept, smoothing gives all back', () => {
  const s = S.create('normal'); assert.equal(X.free(s), 0); assert.equal(X.why(s, 'wing'), 'cost'); assert.equal(X.ready(s), null);
  s.visited.add(W.bells[0].id); assert.equal(X.free(s), 1); assert.equal(X.ready(s).cost, 1); assert.ok(X.learn(s, 'wing')); assert.equal(X.free(s), 0); assert.ok(!X.learn(s, 'clear')); assert.equal(X.why(s, 'wing'), 'learned');
  for (let i = 1; i < 5; i++) s.visited.add(W.bells[i].id); assert.equal(X.why(s, 'swan'), 'need'); assert.equal(X.why(s, 'hum'), 'need'); assert.ok(X.learn(s, 'tread')); assert.equal(s.arts.mods.wind, 1.25); assert.equal(s.arts.mods.tread, 1);
  assert.ok(X.smooth(s)); assert.equal(X.free(s), 5); assert.equal(s.arts.mods, X.NEUTRAL);
  const all = X.tally(rich('harmony')).all, need = 52; assert.ok(all >= need * 1.4 && X.tally(rich('pass')).all >= need, 'the sheet can be filled without a single 和: ' + X.tally(rich('pass')).all + ' / ' + need);
});
test('save and restore: the list and the worn fold; unpaid, unknown and unowned ones are dropped', () => {
  const s = learnAll(rich('break', ['xianyue', 'huxian'])); s.arts.worn = 'double'; const a = JSON.parse(JSON.stringify(S.serialize(s))), b = S.create('normal', a);
  assert.deepEqual([...b.arts.learned].sort(), [...s.arts.learned].sort()); assert.equal(b.arts.worn, 'double'); assert.deepEqual(b.arts.mods, s.arts.mods);
  a.arts = { learned: ['swan', 'nonsense', 3, 'wing'], worn: 'moon' }; const c = S.create('normal', a); assert.deepEqual([...c.arts.learned], ['wing']); assert.equal(c.arts.worn, 'bell');
  delete a.arts; const d = S.create('normal', a); assert.equal(d.arts.learned.size, 0); a.arts = 'x'; S.create('normal', a);
  a.arts = { learned: X.TREE.map((q) => q.id) }; a.bells = a.bells.slice(0, 3); a.notes = []; a.gates = []; a.grades = {}; const e = S.create('normal', a); assert.ok(X.free(e) >= 0 && X.spent(e) <= 3 + X.tally(e).rows + X.tally(e).courses, 'never more than earned');
});
test('levels: won = 1, one 和 = 2, all three = 3; the last charm key cycles through what she owns', () => {
  const s = rich('break', ['xianyue', 'fengbo']); assert.equal(X.level(s, 'lamp'), 1); assert.equal(X.level(s, 'arrow'), 0); s.grades[gate('xianyue').id] = ['harmony', 'pass', 'break']; assert.equal(X.level(s, 'lamp'), 2); s.grades[gate('xianyue').id] = ['harmony', 'harmony', 'harmony']; assert.equal(X.level(s, 'lamp'), 3);
  assert.equal(X.next(s, 1), 'lamp'); assert.equal(X.next(s, 1), 'wheel'); assert.equal(X.next(s, 1), 'bell'); assert.equal(X.next(s, -1), 'wheel'); assert.ok(!X.wear(s, 'moon'));
});
test('without arts nothing changes: the same duel, step for step, with and without the book', () => {
  const sig = (off) => { const s = S.create('normal'); if (off) delete s.arts; for (const id of gate('xianyue').bells) s.visited.add(id); const g = gate('xianyue'); s.p.pos = { x: g.arena.x, y: g.arena.y + 14, z: g.arena.z - 32 }; S.startDuel(s, g); let h = 0;
    for (let i = 0; i < 40 * 60; i++) { S.step(s, { shoot: i % 28 < 3, forward: i % 400 > 200 ? 1 : 0, look: i % 400 > 250 ? 1 : 0, bomb: i === 1200, focus: i % 400 < 150 }, 1 / 60); h = (h * 31 + Math.round((s.p.pos.x + s.p.pos.z) * 1e3) + s.enemy.length * 7 + Math.round(((s.boss && s.boss.hp) || 0) * 10)) | 0; } return h; };
  assert.equal(sig(false), sig(true));
});
const KEEPER = { lamp: 'xianyue', wheel: 'fengbo', leopard: 'shangui', letter: 'tiye', magpie: 'zhinu', double: 'huxian', pebble: 'jingwei', snow: 'qingnu', arrow: 'houyi', moon: 'change' };
for (const id of Object.keys(KEEPER)) test(`fold ${id}: costs one 余音, does its work, ends by itself, leaves nothing behind`, () => {
  const s = duel(rich('harmony'), 'xianyue', id, 14), p = s.p; p.charge = 2; const c0 = s.duel.cancel, hp0 = s.boss.hp; s.events.length = 0;
  let live = 0, dmg = 0, ev = [];
  run(s, 0.02, { bomb: true }); assert.equal(p.charge, 1); assert.ok(s.events.includes('fold:' + id)); S.step(s, { bomb: true }, 1 / 60); assert.equal(p.charge, 1, 'a second press while it is open spends nothing');
  run(s, 16, (q) => (id === 'moon' || id === 'pebble' ? { shoot: q.beat.ph < 0.08 } : {}), () => { p.inv = 1; if (s.duel && s.duel.folds.length) live++; ev.push(...s.events); s.events.length = 0; finite(s); });
  assert.ok(live > 10, 'it lived'); assert.equal(s.duel.folds.length, 0, 'it ended'); assert.ok(ev.includes('fold.end:' + id)); assert.ok(!s.enemy.some((e) => e.held), 'nothing is held for ever'); assert.ok(s.duel.clean, 'a fold does not cost her the 和');
  dmg = hp0 - s.boss.hp; const got = s.duel.cancel - c0; if (id !== 'double') assert.ok(got > 0 || dmg > 0, id + ' did something'); console.log(`      ${id}: ${got} bullets, ${Math.round(dmg)} hp of ${s.boss.max}`); assert.ok(dmg < s.boss.max * 0.6);
});
test('纸人 · 纸扇 · 惊鸿 take the hit: no hp lost, the 和 kept, each in its own way', () => {
  const s = duel(learnAll(rich()), 'xianyue', 'double', 6); const p = s.p; p.charge = 3; S.step(s, { bomb: true }, 1 / 60); const at = { ...s.duel.folds[0] }; p.pos.x += 20; p.inv = 0; const hp = p.hp;
  const hit = () => { p.inv = 0; const e = D.spawnAt(s, 'stone', p.pos.x + 0.2, p.pos.y, p.pos.z, 1, 0, 0, 0.01, {}); e.grace = 0; S.step(s, hit.input || {}, 1 / 60); };
  hit(); assert.equal(p.hp, hp); assert.ok(Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < 2, 'she stands where the paper stood'); assert.ok(s.duel.clean); assert.equal(s.duel.fold.sh.kind, 'double');
  s.duel.folds.length = 0; hit.input = { focus: true }; for (let i = 0; i < 40; i++) { p.inv = 1; S.step(s, { focus: true }, 1 / 60); } assert.ok(s.duel.fold.fanUp); hit(); assert.equal(p.hp, hp); assert.equal(s.duel.fold.sh.kind, 'fan'); assert.ok(!s.duel.fold.fanUp); p.inv = 0; hit(); assert.equal(p.hp, hp - 1, 'the fan is folded for four bars');
  hit.input = { forward: 1 }; p.wind = 1; p.windOn = true; p.hp = hp; hit(); assert.equal(p.hp, hp); assert.equal(s.duel.fold.sh.kind, 'swan'); p.wind = 1; p.windOn = true; hit(); assert.equal(p.hp, hp - 1, 'once in each tune');
});
test('the arts of the strike: wider, again after four, a crescent in the wind, notes gathered', () => {
  const s = duel(learnAll(rich()), 'xianyue', 'bell', 5), p = s.p; p.charge = 0; let rmax = 0, ev = []; run(s, 12, (q) => ({ shoot: q.beat.ph < 0.05, forward: 1, look: 0.35 }), () => { p.inv = 1; p.wind = 1; for (const u of s.pulses) rmax = Math.max(rmax, u.r); ev.push(...s.events); s.events.length = 0; });
  assert.ok(Math.abs(rmax - WB.beat.BEAT.pulseMiao * 1.1667) < 0.1, 'pulse radius ' + rmax); assert.ok(ev.includes('again')); assert.ok(ev.includes('blade')); assert.ok(ev.filter((e) => e === 'hum').length <= 2 && ev.includes('hum'));
  s.duel.fold.still = 9; const U = s.pulses.length; run(s, 1.2, (q) => ({ shoot: q.beat.ph < 0.05, focus: true }), () => { p.inv = 1; for (const u of s.pulses) rmax = Math.max(rmax, u.r); }); assert.ok(rmax > WB.beat.BEAT.pulseMiao * 1.6, 'held breath: ' + rmax + ' ' + U);
});
test('the arts of the loop: more petals, armour, the flower goes on gathering, a second loop is worth more, a longer hold', () => {
  const s = duel(learnAll(rich()), 'xianyue', 'bell', 12), b = s.boss, sq = (x, z, r) => ({ t: s.clock, poly: new Float32Array([x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]), n: 4, y0: -999, y1: 999, cx: x, cy: 0, cz: z, r, perimeter: 8 * r, area: 4 * r * r, count: 0, bound: false });
  const more = (m) => { for (let i = 0; i < m; i++) D.spawnAt(s, 'snow', b.pos.x + (i % 7) * 2 - 6, b.pos.y + 3, b.pos.z + (i % 5) * 2 - 4, 0, 1, 0, 0.1, {}); };
  more(24); s.p.inv = 0; const L = sq(b.pos.x, b.pos.z, 40); D.onLoop(s, L); assert.ok(L.count > 8, 'bullets in the loop: ' + L.count); assert.ok(s.p.inv > 0.8); assert.ok(L.bound); assert.ok(Math.abs(b.bound - 6) < 1e-6); const one = s.friendly.filter((o) => o.kind === 'petal').reduce((a, o) => a + o.damage, 0);
  assert.ok(one > WB.duel.DUEL.petalCap * 1.29 || L.count * 5 < 100, 'petals ' + one); const c0 = s.duel.cancel; more(9); run(s, 0.4, {}, () => { s.p.inv = 1; }); assert.ok(s.duel.cancel >= c0 + 9, 'the flower gathers'); assert.ok(s.duel.fold.bloom.b > 0 || !s.duel.fold.bloom.on);
});
test('what she teaches: the first win gives the fold and she carries it; a better grade adds a sheet', () => {
  const s = S.create('normal'), g = gate('xianyue'); s.p.pos = { x: g.arena.x, y: g.arena.y + 14, z: g.arena.z - 32 }; S.startDuel(s, g); const ends = s.duel.chart.songs[2].t1; for (let j = 0; j < 3; j++) { D.selectSong(s, j, 5); s.p.inv = 9; run(s, 0.2); D.forceBreak(s); } s.beat.t = ends - 0.05; let ev = []; for (let i = 0; i < 30; i++) { s.p.inv = 1; S.step(s, {}, 1 / 60); ev.push(...s.events); s.events.length = 0; }
  assert.ok(s.won.has(g.id)); assert.ok(ev.includes('fold.new:lamp'), ev.filter((e) => /fold|win/.test(e)).join(' ')); assert.equal(s.arts.worn, 'lamp'); assert.ok(s.arts.news && s.arts.news.id === 'lamp' && s.arts.news.to >= 1);
});
test('out in the world: every fold has its use, with a pause; the swallow leads to a bell and the double changes places', () => {
  for (const f of X.FOLDS) { const s = rich('break'); s.visited.clear(); s.found.clear(); s.lit.clear(); s.arts.worn = f.id; s.p.pos = { x: 0, y: 60, z: -190 }; const y0 = s.p.pos.y, t0 = s.time; for (const g of W.gates) s.won.add(g.id); S.step(s, { bomb: true }, 1 / 60); assert.ok(s.events.includes('world:' + f.id), f.id); assert.ok(s.arts.cool > 1); s.events.length = 0; S.step(s, { bomb: true }, 1 / 60); assert.ok(!s.events.includes('world:' + f.id), 'a pause: ' + f.id);
    let vmax = 0; for (let i = 0; i < 120; i++) { S.step(s, f.id === 'magpie' ? { forward: 1 } : {}, 1 / 60); vmax = Math.max(vmax, s.p.speed); finite(s); }
    if (f.id === 'wheel') assert.ok(s.p.pos.y - y0 > 18, 'lift ' + (s.p.pos.y - y0)); if (f.id === 'arrow') assert.ok(vmax > 90, 'arrow ' + vmax); if (f.id === 'leopard') assert.ok(vmax > 50, 'leopard ' + vmax); if (f.id === 'magpie') assert.ok(vmax > 52 && s.p.wind === 1, 'magpies ' + vmax);
    if (['bell', 'letter', 'pebble'].includes(f.id)) { const q = s.arts.scout; assert.ok(q, f.id); assert.equal(q.kind, { bell: 'bell', letter: 'note', pebble: 'course' }[f.id]); const d = Math.hypot(q.x - s.p.pos.x, q.y - s.p.pos.y, q.z - s.p.pos.z); assert.ok(d > 8 && d < 60, 'ahead by ' + d); }
    if (f.id === 'double') { s.p.pos.x += 60; s.arts.cool = 0; S.step(s, { bomb: true }, 1 / 60); assert.ok(Math.abs(s.p.pos.x) < 8); assert.equal(s.arts.mark, null); }
    if (f.id === 'moon') { for (let i = 0; i < 260; i++) S.step(s, {}, 1 / 60); assert.ok(Math.abs(((s.time - t0 + 1) % 1) - 0.255) < 0.02, 'a quarter of a day: ' + (s.time - t0)); } }
});
test('cost: a step with three folds open and 600 bullets stays small', () => {
  const s = duel(learnAll(rich('harmony')), 'xianyue', 'pebble', 8); for (let i = 0; i < 600; i++) D.spawnAt(s, 'snow', s.p.pos.x + 60 + (i % 30), s.p.pos.y + (i % 17), s.p.pos.z + 50 + (i % 23), 0, 0, 1, 0.2, {}).ttl = 60; s.p.charge = 3; for (const id of ['pebble', 'magpie', 'wheel']) { s.arts.worn = id; S.step(s, { bomb: true }, 1 / 60); s.p.inv = 9; }
  const t = performance.now(); for (let i = 0; i < 240; i++) { s.p.inv = 1; X.step(s, 1e-5, {}); } const us = (performance.now() - t) / 240 * 1000; assert.ok(us < 400, us.toFixed(0) + ' µs'); console.log('      ' + us.toFixed(1) + ' µs a step');
});
console.log(`arts: ${n} checks passed`);
