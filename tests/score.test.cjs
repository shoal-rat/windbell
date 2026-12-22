/* WB.score — the duel as a rhythm game: points, ranks, tiers, the run's record, requests, the first lesson, the day's song, wind paths.
   docs/api/score.md. Node only. Usage: node tests/score.test.cjs   (SCORE_FULL=1: every keeper and player on normal, rhythm on hard and wild)
   The players are bots (tests/duelkit.cjs PLAYERS): allmiao ±20 ms · rhythm ±45 ms, 85 % · human ±60 ms, 70 %, 250 ms late · masher · still. */
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const WB = require('./load.cjs'), K = require('./duelkit.cjs');
const S = WB.sim, Sc = WB.score, W = WB.world, M = WB.math, IDS = Object.keys(WB.duel.keepers), FULL = !!process.env.SCORE_FULL;
WB.life.step = () => {}; // the sky's traffic is not this test's business
let n = 0; const ok = (name) => { n++; console.log('  ✓', name); };
const play = (id, who, mode, extra) => K.playDuel(mode || 'normal', typeof who === 'function' ? who() : K.PLAYERS[who](), Object.assign({ keeper: id, chart: K.charts(id)[0][1] }, extra || {}));
const { linkAware } = require('./duels-duelsB.test.cjs'), base = (id) => (id === 'zhinu' ? { base: linkAware(K.tradBot({})) } : {}); // one who sees her threads
const RN = { yi: 5, shen: 4, jing: 3, neng: 2, xi: 1 }, rk = (r) => (r.record ? RN[r.record.review.rank] : 0), line = (r) => (r.record ? r.record.review.rank + ' ' + Math.round(r.record.review.pts / 1000) + (r.hits ? ' h' + r.hits : '') : 'fell');

// ------------------------------------------------------------------ 1 the offers of a chart: same every time, thicker with every tier, never closer than a hand
{
  const ch = K.charts('xianyue')[0][1], c = Sc.offers(ch, 'xianyue', 'normal'); assert(c && c.m > 100 && c.t.length === c.m, 'offers'); for (let i = 1; i < c.m; i++) assert(c.t[i] > c.t[i - 1], 'in order'); assert(Sc.offers(ch, 'xianyue', 'normal') === c, 'made once');
  let last = 0; const row = [];
  for (const t of ['easy', 'normal', 'hard', 'wild']) { const lv = Sc.level(ch, 'xianyue', t).n, d = Sc.density(ch, 'xianyue', t); assert(lv >= last, 'level never falls with the tier: ' + t + ' ' + lv); last = lv; row.push(t + ' ' + lv); assert(lv >= 1 && lv <= 15 && d, t); }
  let min = 99; for (const id of IDS) { const l = Sc.level(K.charts(id)[0][1], id, 'normal').n; min = Math.min(min, l); assert(l >= 1 && l <= 12, id + ' ' + l); }
  assert(min <= 3, 'one keeper is gentle'); ok('offers and levels: ' + row.join(' · '));
}
// ------------------------------------------------------------------ 2 the bands: a better player gets a better rank, nobody gets one by hammering
{
  const list = FULL ? IDS : ['fengbo', 'shangui', 'jingwei'], falls = { zhinu: 1 }; // 织女: a hand 250 ms late is caught by her threads (falls at 141 s on normal, comes through on hard)
  for (const id of list) {
    const r = {}; for (const k of ['allmiao', 'rhythm', 'human', 'masher', 'still']) r[k] = play(id, () => K.PLAYERS[k](base(id)));
    console.log('   ' + id.padEnd(9), Object.keys(r).map((k) => k + ' ' + line(r[k])).join(' · '));
    assert(r.allmiao.record && r.allmiao.record.review.pts >= 980000, id + ': all 妙 ≥ 980 000'); assert(rk(r.allmiao) >= 4, id + ': all 妙 逸 or 神');
    assert(rk(r.rhythm) >= 3 && rk(r.rhythm) <= rk(r.allmiao), id + ': rhythm 精 or 神'); assert((falls[id] && !r.human.record) || rk(r.human) >= 2 && rk(r.human) <= 3 && rk(r.human) <= rk(r.rhythm), id + ': human 能 or 精');
    assert(rk(r.masher) < 2, id + ': hammering is no rank'); assert(!r.still.record || r.still.record.review.pts < 100000, id + ': standing still is worth nothing');
  }
  ok('bands on normal (' + list.length + ' keepers × 5 players)');
}
// ------------------------------------------------------------------ 3 harder tiers: the same player gets through, with fewer hearts
{
  const list = FULL ? IDS : ['shangui', 'jingwei']; let fell = 0;
  for (const t of ['hard', 'wild']) for (const id of list) { const r = play(id, () => K.PLAYERS.rhythm(base(id)), t); console.log('   ' + t.padEnd(5), id.padEnd(9), line(r)); if (t === 'hard') assert(r.record, id + ' hard survives'); else if (!r.record) fell++; }
  assert(fell <= Math.ceil(list.length / 3), 'wild falls ≤ 1 in 3: ' + fell); assert.equal(S.profiles.hard.hp, 5); assert.equal(S.profiles.wild.hp, 4); assert(S.profiles.wild.velocity <= 1.1 + 1e-9);
  ok('hard and wild can be survived by a player who keeps the beat');
}
// ------------------------------------------------------------------ 4 the record, its best run, a save round trip, the same duel twice
{
  const a = play('shangui', 'rhythm'), b = play('shangui', 'rhythm'), R = a.record.review; assert.deepEqual(R, b.record.review, 'the same input is the same run');
  assert(R.curve.length === 64 && R.share.length === 64 && R.hist.length === 41 && R.movements.length === 3 && R.isBest && R.asks.length === 3, 'review');
  for (let i = 1; i < 64; i++) assert(R.curve[i] >= R.curve[i - 1], 'the curve only climbs'); assert(Math.abs(R.curve[63] - R.pts) < 9000, 'and ends at the points');
  assert.equal(R.hist.reduce((x, y) => x + y, 0) > 50, true); const key = Object.keys(a.state.records)[0], st = a.state.records[key].score; assert(st && st.pts === R.pts, 'kept');
  const r2 = S.create('normal', JSON.parse(JSON.stringify(S.serialize(a.state)))); assert.deepEqual(r2.records[key].score, st); assert.deepEqual(r2.asks, a.state.asks); assert.deepEqual(r2.courses, a.state.courses);
  const bad = JSON.parse(JSON.stringify(S.serialize(a.state))); bad.records[key].score = { pts: 'x', curve: 3 }; bad.asks = { shangui: 7, nobody: [1] }; bad.courses = { a: { rank: 'no' }, 'ridge.spine': { rank: 'shen', t: 15 } };
  const r3 = S.create('normal', bad); assert(!r3.records[key] || !r3.records[key].score || r3.records[key].score.pts >= 0); assert.deepEqual(Sc.asks(r3).shangui, [false, false, false]); assert(!r3.asks.nobody && !r3.courses.a && r3.courses['ridge.spine'].rank === 'shen');
  ok('one run = one review; best kept, saved, read back; a broken save is read without harm');
}
// ------------------------------------------------------------------ 5 three requests of every keeper
{
  let c = 0; for (const id of IDS) { assert.equal(Sc.ASKS[id].length, 3, id); for (const q of Sc.ASKS[id]) { c++; const zh = WB.text.table[q.text]; assert(zh && zh.length > 4, q.text); assert(!WB.textEn || WB.textEn[q.text], 'en ' + q.text); } }
  const r = play('jingwei', () => K.PLAYERS.allmiao({ base: K.figBot() })), A = r.record.review.asks; assert(A.filter((q) => q.now).length >= 2, 'a good rider answers at least two of 精卫: ' + JSON.stringify(A));
  const s = r.state; assert(s.asks.jingwei.filter(Boolean).length === A.filter((q) => q.done).length); assert.deepEqual(Sc.asks({ asks: { jingwei: [true] } }).jingwei, [true, false, false]);
  const p = play('jingwei', 'allmiao', 'normal', { practice: 1 }); assert(!Sc.asks(p.state).jingwei.some(Boolean), 'a practised movement answers nothing');
  ok(c + ' requests, words in both languages; answered in a whole run, not in practice');
}
// ------------------------------------------------------------------ 6 弦月's first duel: four strokes and four answers
{
  const go = (how, sec, prep) => {
    const g = K.gateOf('xianyue'), A = g.arena, s = S.create('normal'); s.p.pos = M.v(A.x, A.y + 30, A.z - 33); s.p.vel = M.v(0, 0, 26); if (prep) prep(s); const ev = []; let hurt = 0;
    for (let i = 0; i < sec * 60; i++) { const D = s.duel, L = D && D.lesson, o = {}; if (!D) o.forward = 1; else if (L && L.phase !== 'done') { if (how === 'good' && L.phase === 'answer') for (let q = 0; q < 4; q++) { const tb = D.chart.beats[L.k + q] + 0.02; if (tb > s.beat.t && tb <= s.beat.t + 1 / 60 + 1e-9) { o.shoot = true; o.strikeT = tb; } } if (how === 'bell' && s.beat.t > 3) o.bomb = true; if (how === 'fly') o.forward = 1; }
      S.step(s, o); for (const e of s.events) { if (/^lesson/.test(e)) ev.push(e); if (e === 'hit') hurt++; if (L && L.phase !== 'done') assert(s.enemy.length === 0, 'nothing flies while she teaches'); } s.events.length = 0; if (ev.includes('lesson.done')) break; }
    return { s, ev, hurt };
  };
  const a = go('good', 20); assert(a.ev.filter((e) => /answer:\d:miao/.test(e)).length === 8 && a.ev.includes('lesson.done') && a.s.beat.t < 13, 'two good rounds: ' + a.s.beat.t.toFixed(1) + ' s'); assert(a.s.lit.has('lesson.beat') && a.hurt === 0);
  const b = go('none', 25); assert(b.ev.filter((e) => /answer:\d:miss/.test(e)).length === 12 && b.s.beat.t < 18, 'three tries, then her song all the same');
  const c = go('bell', 10); assert(c.ev.includes('lesson.done') && c.s.beat.t < 3.2 && c.s.p.charge === 1, 'the bell key leaves the lesson and costs no charge'); assert(go('fly', 10).s.beat.t < 6, 'or she simply flies off');
  assert(!go('good', 4, (s) => s.lit.add('lesson.beat')).ev.length, 'never again'); const d = play('xianyue', 'still', 'normal', { seconds: 5 }); assert(!d.state.duel || !d.state.duel.lesson, 'only at the gate: a song from the door starts at once');
  ok('the first lesson: ' + a.s.beat.t.toFixed(1) + ' s when answered, ' + b.s.beat.t.toFixed(1) + ' s at most');
}
// ------------------------------------------------------------------ 7 again, one movement, the six folds of the day
{
  const r = play('fengbo', 'allmiao', 'normal', { practice: 1 }); assert(r.record && r.record.practice === 1 && r.record.review.practice === 1 && !Object.keys(r.state.records).length && !r.state.won.size, 'practice keeps nothing');
  for (const q of Sc.TWISTS) { const t = play('fengbo', 'rhythm', 'normal', { twist: q.id }); assert(t.record && t.record.twist === q.id && !(Object.values(t.state.records)[0] || {}).score, q.id); assert(WB.text.table[q.name] || !WB.text.table['door.rank.yi'], q.id); }
  const s = r.state; s.lastDuel = { gate: K.gateOf('fengbo').id, o: {} }; const t0 = performance.now(), ok1 = WB.duel.retry(s); assert(ok1 && s.duel && s.duel.state === 'intro' && performance.now() - t0 < 500, 'again at once');
  ok('retry, practice, ' + Sc.TWISTS.length + ' twists');
}
// ------------------------------------------------------------------ 8 今日一曲
{
  const o = { tracks: ['xianyue', 'fengbo', 'mine'], met: ['xianyue', 'fengbo', 'tiye'] }; assert.deepEqual(Sc.daily(20261222, o), Sc.daily(20261222, { tracks: o.tracks.slice().reverse(), met: o.met.slice().reverse() }), 'the shelf order does not matter');
  let same = 0, days = [20261228, 20261229, 20261230, 20261231, 20270101, 20270102]; const seen = new Set(); for (let i = 0; i < days.length; i++) { const d = Sc.daily(days[i], o); assert(o.tracks.includes(d.track) && o.met.includes(d.keeper) && Sc.TWISTS.some((q) => q.id === d.twist)); seen.add(d.twist + d.track + d.keeper); if (i && Sc.daily(days[i - 1], o).keeper === d.keeper) same++; }
  assert(seen.size >= 5, 'days differ'); assert.equal(same, 0, 'never the same keeper two days running'); const st = {}; for (const d of days) Sc.dailyMark(st, d, { pts: 900000, rank: 'jing' });
  assert.equal(Sc.dailyMark(st, 20270102, null).streak, 6, 'a run of days over the new year'); assert.equal(Sc.dailyMark(st, 20270103, null).streak, 6, 'not broken before the day is over'); assert.equal(Sc.dailyMark(st, 20270104, null).streak, 0); assert.equal(Sc.dailyMark(st, 20270102, { pts: 5, rank: 'xi' }).best.pts, 900000);
  assert(Sc.daily(20261222, {}).keeper === 'xianyue'); ok('the day’s song: the same for everybody with the same shelf, a streak over the new year');
}
// ------------------------------------------------------------------ 9 风径
{
  const co = W.get('course', 'ridge.spine'), L = Sc.courseLegs(co), T = L.reduce((x, y) => x + y, 0); for (const c of W.courses) { const t = Sc.courseLegs(c).reduce((x, y) => x + y, 0); assert(t > 1.5 && t < 25, c.id + ' one try ' + t.toFixed(1) + ' s'); }
  const s = S.create('normal'), fly = (late) => { Sc.courseStart(s, co); let t = 0; for (let i = 1; i < co.pts.length; i++) { t += L[i] + (i <= late ? 0.2 : 0.03); Sc.courseRing(s, co, i, t); } Sc.courseEnd(s, co); return s.courseRun; };
  { // the path keeps time: every stretch ends in the ring's own beat
    const q = S.create('normal'); q.course = { id: co.id, i: 1, t: 0 }; Sc.courseStart(q, co); let due = 0, tick = 0;
    for (let i = 1; i < co.pts.length; i++) { const at = q.courseRun.due; while (q.course.t < at - 1e-9) { Sc.courseStep(q, 1 / 60); q.course.t += 1 / 60; } for (const e of q.events) { if (e === 'course.beat:1') due++; if (e === 'course.beat:0') tick++; } q.events.length = 0; Sc.courseRing(q, co, i, q.course.t); }
    assert.equal(due, co.pts.length - 1, 'one accent a ring'); assert(tick >= due, 'and beats before it');
  }
  assert.equal(fly(3).rank, 'neng'); assert.equal(fly(0).rank, 'yi'); fly(2); assert(s.courses['ridge.spine'].rank === 'yi', 'the best run stays'); assert(s.events.includes('course.rank:ridge.spine:yi') && s.note, 'said'); ok('wind paths: every ring on its beat = 逸; ' + co.id + ' ' + T.toFixed(1) + ' s');
}
// ------------------------------------------------------------------ 10 the step costs nothing
{
  const r = play('fengbo', 'rhythm', 'normal', { seconds: 60 }), s = r.state; let ms = 0; if (s.score && s.duel) { const t0 = performance.now(); for (let i = 0; i < 20000; i++) Sc.step(s, 0); ms = (performance.now() - t0) / 20000; } assert(ms < 0.05 * (process.env.WB_SLOW ? 4 : 1), 'score step ' + ms); ok('score step ' + (ms * 1000).toFixed(1) + ' µs');
}
console.log('SCORE PASS (' + n + ' groups)');
