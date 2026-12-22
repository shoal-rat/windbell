/* 循音 — the encore after a break (src/sim/encore.js, docs/api/duel.md §encore). Owner: play. Usage: node tests/encore.test.cjs
   Every keeper's own piece and the three practice charts: break each movement at a quarter of its section, then bots fly the
   ribbon with the game's own inputs (duelkit ribbonBot → WB.encore.steer, which reads only the drawn ribbon near the bead).
   ENC_TABLE=1 prints the full-duel table (all-in bot: encore seconds and notes gathered per second). */
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
const K = require('./duelkit.cjs');
const S = WB.sim, W = WB.world, D = WB.duel, E = WB.encore, M = WB.math;
let n = 0; const ok = (m) => { n++; console.log('  ok ' + m); };
const T0 = Date.now();

/** A duel of `keeper` on `chart`, movement j, broken at `at` of its section (share) with the traveller flying as given. */
function broken(keeper, chart, j, at, o = {}) {
  const gate = K.gateOf(keeper), A = gate.arena, s = S.create('normal');
  if (gate.need && s.lit) s.lit.add(gate.need);
  s.p.pos = M.v(A.x, A.y + 30, A.z - 32); s.p.yaw = 0; s.p.pitch = 0;
  S.startDuel(s, gate, { chart });
  const G = s.duel.chart.songs[j];
  D.selectSong(s, j, (G.t1 - G.t0) * at);
  if (s.duel.state !== 'play') { s.duel.state = 'play'; }
  const p = s.p; p.pos.x = A.x + (o.dx || 0); p.pos.y = A.y + 30; p.pos.z = A.z - 32; p.vel = M.v(0, 0, 34); p.yaw = 0; p.wind = 0.7; p.windOn = true; p.speed = 34;
  s.enemy.length = 0; s.events.length = 0;
  const went = D.forceBreak(s);
  return { s, went, enc: s.duel.enc, gate };
}
/** Fly the rest of the section with `bot`; → {n, got, miao, zhun, san, hits, hp0, hp1, minClear, maxLeash, events}. */
function ride(r, bot) {
  const s = r.s, Dd = s.duel, Ec = Dd.enc, hp0 = s.p.hp, A = r.gate.arena; let hits = 0, steps = 0;
  const ev = {};
  while (s.phase === 'fight' && Ec.on && steps < 120 * 60) {
    S.step(s, bot(s, steps++));
    for (const e of s.events) { if (e === 'hit') hits++; const k = e.split(':')[0]; ev[k] = (ev[k] || 0) + 1; }
    s.events.length = 0;
  }
  let minClear = Infinity, maxLeash = 0;
  for (let i = 0; i < Ec.nc; i++) {
    const x = Ec.curve[i * 4], y = Ec.curve[i * 4 + 1], z = Ec.curve[i * 4 + 2];
    maxLeash = Math.max(maxLeash, Math.hypot(x - A.x, z - A.z));
    if (!E.clearAt(x, y, z, 6)) minClear = Math.min(minClear, i);
  }
  return { n: Ec.n, got: Ec.got, miao: Ec.miao, zhun: Ec.zhun, san: Ec.san, hits, hp0, hp1: s.p.hp, clearBad: minClear, maxLeash, ev, enc: Ec };
}
const ribbon = (lag) => { const o = {}; return (s) => { E.steer(s, o, lag); return { forward: o.forward, look: o.look, lookUp: o.lookUp }; }; };
const idle = () => ({});

// ------------------------------------------------------------------ 弦月's hash up to her first break (recorded before the encore existed)
{
  function run(profile, stopEv) {
    const gate = K.gateOf('xianyue'), A = gate.arena, s = S.create('normal');
    s.p.pos = M.v(A.x, A.y + 30, A.z - 32); s.p.yaw = 0; s.p.pitch = 0;
    const bot = K.PROFILES[profile]({ sight: 0, use: { shoot: true, strike: true, loop: true, skim: true, bell: true, dash: true } });
    S.startDuel(s, gate);
    let h = 0x811c9dc5; const mix = (x) => { h = Math.imul(h ^ (Math.round(x * 1000) | 0), 0x01000193) >>> 0; };
    for (let i = 0; i < 400 * 60; i++) {
      S.step(s, bot(s, i));
      mix(s.p.pos.x); mix(s.p.pos.y); mix(s.p.pos.z); mix(s.enemy.length); mix(s.friendly.length); mix(s.boss ? s.boss.hp : -1); mix(s.wake.n);
      for (const e of s.enemy) { mix(e.p.x); mix(e.p.y); mix(e.p.z); }
      if (s.events.some((e) => e.startsWith(stopEv))) return h.toString(16);
      s.events.length = 0;
    }
    return null;
  }
  assert.equal(run('rhythm', 'song.end:'), 'f0b26f87', '弦月 up to the first break (rhythm bot) is bit-identical'); // [play 7b] re-pinned (was 9f85993f): the level now follows the music (arrivals on what is heard, fills, the loud 8 bars)
  assert.equal(run('dodge', 'song.end:'), 'f0164943', '弦月 movement 1 under the dodge bot is bit-identical'); // [play 7b] re-pinned (was 7cc05856)
  ok('弦月 before the first break: f0b26f87 (rhythm) · f0164943 (dodge, end of movement 1) unchanged since 7b');
}

// ------------------------------------------------------------------ every keeper's piece + the three practice charts
const KEEPERS = Object.keys(D.keepers).filter((k) => !D.keepers[k].duet);
const CASES = KEEPERS.map((k) => [k, K.charts(k)[0][1], k]).concat(['practice-90', 'practice-120', 'practice-150'].map((c, i) => [KEEPERS[i], K.chartOf(c), c]));
const rows = []; let cone = 0, tightest = Infinity, exposed = 0; // [duels] 7a
for (const [keeper, chart, name] of CASES) {
  let N = 0, G = 0, MZ = 0;
  const lagRows = [];
  for (let j = 0; j < 3; j++) {
    const r = broken(keeper, chart, j, 0.25);
    assert(r.went && r.enc && r.enc.on, `${name} m${j}: an encore runs`);
    const B = r.s.beat, len = r.s.duel.chart.free ? 0.5 : B.len;
    assert(r.enc.n > 0 && r.enc.n <= E.ENC.notes, `${name} m${j}: ${r.enc.n} notes (1…256)`);
    for (let k = 1; k < r.enc.n; k++) assert(r.enc.pts[k * 4 + 3] - r.enc.pts[(k - 1) * 4 + 3] >= Math.min(0.25, len * 0.5) - 2e-3 - (r.s.duel.chart.free ? 0 : 0.02), `${name} m${j}: notes ≥ ½ beat apart`);
    const len0 = r.s.beat.len, t00 = r.enc.t0;
    const x = ride(r, ribbon(0));
    assert.equal(x.clearBad, Infinity, `${name} m${j}: the ribbon keeps 6 m from everything (sample ${x.clearBad})`);
    { // [duels] 7a the way in: 8 beats inside a 50° cone round her flight at the break (+z here), never tighter than a full-wind turn
      const Ec = x.enc, q = { x: 0, y: 0, z: 0 }, q0 = E.at(Ec, t00, { x: 0, y: 0, z: 0 }); let a8 = 0, r0 = Infinity;
      for (let b = 1; b <= 8; b++) { E.at(Ec, t00 + b * len0, q); const dx = q.x - q0.x, dy = q.y - q0.y, dz = q.z - q0.z, l = Math.hypot(dx, dy, dz); if (l > 1) a8 = Math.max(a8, Math.acos(Math.max(-1, Math.min(1, dz / l)))); }
      for (let i = 3; i + 3 < Ec.nc; i++) {
        const P = (k) => [Ec.curve[k * 4], Ec.curve[k * 4 + 1], Ec.curve[k * 4 + 2]], a = P(i - 3), b = P(i), c = P(i + 3);
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
        const ab = Math.hypot(...u), bc = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), ca = Math.hypot(...w); if (cr > 1e-3 && ab > 2) r0 = Math.min(r0, ab * bc * ca / (4 * cr));
      }
      assert(a8 <= E.ENC.cone, `${name} m${j}: the ribbon's first 8 beats leave the 50° cone (${(a8 * 180 / Math.PI).toFixed(0)}°)`);
      assert(r0 >= 46 / 1.95 - 0.5, `${name} m${j}: the ribbon turns tighter than a full-wind turn (${r0.toFixed(1)} m)`);
      cone = Math.max(cone, a8); tightest = Math.min(tightest, r0);
    }
    assert(x.maxLeash < r.gate.leash - 20, `${name} m${j}: the ribbon stays inside the leash`);
    assert(x.hits === 0 && x.hp1 >= x.hp0, `${name} m${j}: nothing hurts in the encore`);
    N += x.n; G += x.got; MZ += x.miao + x.zhun;
    if (j === 1) { // the ±0.3 s riders and the idle traveller, on one movement each
      for (const lag of [0.3, -0.3]) { const y = ride(broken(keeper, chart, j, 0.25), ribbon(lag)); lagRows.push(y); }
      const z = ride(broken(keeper, chart, j, 0.25), idle);
      assert(z.got === 0 && z.hits === 0 && z.hp1 === z.hp0, `${name}: idle gathers nothing and loses nothing (got ${z.got})`);
    }
  }
  const share = G / N, clean = MZ / Math.max(1, G);
  for (const y of lagRows) assert(y.san > y.miao + y.zhun, `${name}: a ±0.3 s rider gathers mostly 散 (${y.miao}/${y.zhun}/${y.san})`);
  assert(share >= 0.85 && clean >= 0.7, `${name}: the ribbon bot gathers ${(share * 100).toFixed(0)} %, ${(clean * 100).toFixed(0)} % 妙/准`);
  rows.push(`${name.padEnd(13)} notes ${String(N).padStart(4)} · ribbon ${(share * 100).toFixed(0)} % (${(clean * 100).toFixed(0)} % 妙/准) · +0.3 s ${lagRows[0].miao}/${lagRows[0].zhun}/${lagRows[0].san} · −0.3 s ${lagRows[1].miao}/${lagRows[1].zhun}/${lagRows[1].san} (妙/准/散)`);
}
ok('ribbon ≥ 85 % with ≥ 70 % 妙/准, ±0.3 s mostly 散, idle nothing, no hp lost, 6 m clear, inside the leash, ≤ 256 notes ½ beat apart — ' + CASES.length + ' charts × 3 movements');
ok(`the way in: 8 beats within ${(cone * 180 / Math.PI).toFixed(0)}° of her flight (≤ 50°), tightest turn ${tightest.toFixed(1)} m (full wind 23.6 m)`); // [duels] 7a
{ // [duels] 7a what the drawing and the camera read: 16 beat points with unit tangents, the bead's tangent, her bank and heading
  const r = broken('xianyue', K.charts('xianyue')[0][1], 1, 0.25), s = r.s, Ec = r.enc, bot = ribbon(0); let maxN = 0, unit = true, fin = true, banks = 0;
  for (let i = 0; i < 300 && Ec.on; i++) { S.step(s, bot(s, i)); s.events.length = 0; maxN = Math.max(maxN, Ec.pathN);
    for (let k = 0; k < Ec.pathN; k++) { const o = k * 6; if (Math.abs(Math.hypot(Ec.path[o + 3], Ec.path[o + 4], Ec.path[o + 5]) - 1) > 1e-3) unit = false; }
    if (!Number.isFinite(Ec.bank) || !Number.isFinite(Ec.yaw) || Math.abs(Math.hypot(Ec.tan.x, Ec.tan.y, Ec.tan.z) - 1) > 1e-3) fin = false; if (Math.abs(Ec.bank) > 0.05) banks++; }
  assert(Ec.path instanceof Float32Array && Ec.path.length === 16 * 6 && maxN === 16 && unit && fin && banks > 0, `encore exposure: path ${maxN} points, unit ${unit}, finite ${fin}, banked steps ${banks}`);
  ok(`exposed: path 16 beat points (x y z + unit tangent), bead tangent, bank (banked ${banks} of 300 steps), heading`);
}

// ------------------------------------------------------------------ < 6 s left: no ribbon · the duet: no encore
{
  const gate = K.gateOf('xianyue'), s = S.create('normal'), A = gate.arena;
  s.p.pos = M.v(A.x, A.y + 30, A.z - 32); S.startDuel(s, gate);
  const G = s.duel.chart.songs[0]; D.selectSong(s, 0, G.t1 - G.t0 - 5); s.duel.state = 'play';
  assert(D.forceBreak(s) && !(s.duel.enc && s.duel.enc.on) && s.events.indexOf('encore') < 0, 'a break with 5 s left makes no ribbon');
  const c = K.gateOf('change'), s2 = S.create('normal'); s2.lit && s2.lit.add(c.need); s2.p.pos = M.v(c.arena.x, c.arena.y + 30, c.arena.z - 32); S.startDuel(s2, c);
  assert(s2.duel && !D.forceBreak(s2) && !s2.duel.enc, 'the duet with 嫦娥 has no break and no encore');
  ok('< 6 s left → no encore · the duet → none');
}

// ------------------------------------------------------------------ what it gives: 共鸣, the heart, the record, the save
{
  const r = broken('xianyue', K.charts('xianyue')[0][1], 0, 0.25), s = r.s; s.p.hp = 3; s.p.res = 0; s.p.resT = 0;
  const x = ride(r, ribbon(0));
  assert(x.got / x.n >= 0.8 && s.p.hp === 4 && x.ev['encore.full'] === 1, 'a share ≥ 0.8 mends one heart (' + s.p.hp + ')');
  assert(s.p.res >= 3 || s.p.harmony > 0, 'a clean encore builds 共鸣 (level ' + s.p.res + ')');
  assert(s.encores[r.gate.id][0] >= 0.8 && s.duel.encS[0] >= 0.8, 'the share is kept per gate and movement');
  assert(x.ev['enc'] >= x.got && x.ev['encore.end'] === 1, 'events enc:* per note and encore.end:<pct>');
  const save = JSON.parse(JSON.stringify(S.serialize(s)));
  const back = S.create('normal', save);
  assert.deepEqual(back.encores[r.gate.id], s.encores[r.gate.id], 'encores survive a save');
  delete save.encores; const old = S.create('normal', save);
  assert(old.encores && typeof old.encores === 'object' && !old.encores[r.gate.id], 'a save from before this round loads (no encores)');
  const bad = S.create('normal', Object.assign({}, save, { encores: { moongate: ['x', 2, -1], nowhere: [1, 1, 1] } }));
  assert.deepEqual(bad.encores.moongate, [0, 1, 0]); assert(!bad.encores.nowhere, 'unknown gates are dropped');
  ok('share ≥ 0.8 → +1 heart · 共鸣 ' + s.p.res + ' · encores saved, old saves load');
}

// ------------------------------------------------------------------ step cost while it runs (the ghost + notes)
{
  const r = broken('xianyue', K.charts('xianyue')[0][1], 2, 0.25), s = r.s, bot = ribbon(0); const each = [];
  const { performance } = require('node:perf_hooks');
  for (let i = 0; i < 600; i++) { const inp = bot(s, i); const t = performance.now(); WB.encore.step(s, 1 / 60); each.push(performance.now() - t); S.step(s, inp); }
  each.sort((a, b) => a - b);
  console.log(`  encore step: median ${each[300].toFixed(4)} ms, lower quartile ${each[150].toFixed(4)} ms`);
  assert(each[150] < 0.05 * (process.env.WB_SLOW ? 4 : 1), 'the encore costs < 0.05 ms a step');
  ok('encore step ' + each[300].toFixed(4) + ' ms');
}

// ------------------------------------------------------------------ the hint again: a shoot-only bot vs 后羿 hears the answer
{
  const gate = K.gateOf('houyi'), A = gate.arena, s = S.create('normal'); s.p.pos = M.v(A.x, A.y + 30, A.z - 32);
  if (gate.need && s.lit) s.lit.add(gate.need);
  S.startDuel(s, gate); const bot = K.tradBot({}); let fg = null, fh = null; const grades = [];
  for (let i = 0; i < 400 * 60 && s.phase === 'fight'; i++) {
    S.step(s, bot(s, i));
    for (const e of s.events) { if (e === 'glance' && fg === null) fg = s.beat.t; if (e === 'hint' && fg !== null && fh === null) fh = s.beat.t; if (e.startsWith('song.end:')) grades.push(e.slice(9)); }
    s.events.length = 0;
  }
  assert(s.phase === 'win' && grades.length === 3, 'shoot-only vs 后羿 passes all three movements (' + s.phase + ' ' + grades.join('/') + ')');
  assert(fg !== null && fh !== null && fh - fg <= 15, `the answer is said again within 15 s of the first turned shot (${fg} → ${fh})`);
  ok(`shoot-only vs 后羿: ${grades.join('/')} · first turned shot ${fg.toFixed(1)} s → 「${WB.duel.keepers.houyi.songs[0].again}」 at ${fh.toFixed(1)} s`);
}

// ------------------------------------------------------------------ [score] 8r the ribbon stays where a fight's own air can carry her
{ // breaks under and beside 弦月's arch, high up and low: once 4 of 12 ribbons went to 110–498 m over the arena (the lid is at 88 m) and nobody could follow
  let rides = 0, top = 0, got = 0, all = 0;
  for (const [id, j] of [['xianyue', 0], ['xianyue', 2], ['fengbo', 1], ['shangui', 0]]) for (const [a, r, h] of [[0, 30, 30], [5.2, 20, 76]]) {
    const gate = K.gateOf(id), A = gate.arena, s = S.create('normal'), p = s.p, o = {}; p.pos = M.v(A.x, A.y + 30, A.z - 32); S.startDuel(s, gate, { chart: K.charts(id)[0][1] });
    const G = s.duel.chart.songs[j]; D.selectSong(s, j, (G.t1 - G.t0) * 0.35); s.duel.state = 'play'; const y = a + 1.7;
    p.pos.x = A.x + Math.sin(a) * r; p.pos.y = A.y + h; p.pos.z = A.z + Math.cos(a) * r; p.vel = M.v(Math.sin(y) * 34, 0, Math.cos(y) * 34); p.yaw = y; p.wind = 0.7; p.windOn = true; p.speed = 34; s.enemy.length = 0;
    assert(D.forceBreak(s) && s.duel.enc.on, id + ': a ribbon'); const e = s.duel.enc;
    for (let k = 0; k < 7200 && s.phase === 'fight' && e.on; k++) { top = Math.max(top, e.bead.y - A.y); E.steer(s, o, 0); S.step(s, { forward: o.forward, look: o.look, lookUp: o.lookUp }); s.events.length = 0; }
    assert(e.got >= 0.9 * e.n, `${id} movement ${j + 1}, from ${h} m: ${e.got} of ${e.n}`); rides++; got += e.got; all += e.n;
  }
  assert(top <= E.ENC.top + 6, 'highest point ' + top.toFixed(0) + ' m'); ok(`within reach: ${rides} rides from hard places, ${got} of ${all} notes, never over ${top.toFixed(0)} m`);
}

for (const r of rows) console.log('   ' + r);
if (process.env.ENC_TABLE) {
  console.log('  all-in bot, full duel, own piece: encore seconds → notes gathered per second');
  for (const k of KEEPERS) {
    const r = K.play({ keeper: k, profile: 'ribbon' });
    console.log(`   ${k.padEnd(8)} ${r.songs.map((g) => g.grade).join('/').padEnd(24)} ` + r.enc.map((e) => `m${e.song} ${(e.secs || 0).toFixed(1)} s ${e.got}/${e.n} (${((e.got) / Math.max(1, e.secs)).toFixed(2)}/s)`).join(' · '));
  }
}
console.log(`ENCORE PASS (${n} groups, ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
