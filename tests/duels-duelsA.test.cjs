/* duels-duelsA — the first ring of keepers after 弦月: 风伯 (gusts), 山鬼 (fog), 题叶人 (red leaves on the wake).
   Bot tables as assertions (docs/api/duels-duelsA.md). Default: her own piece only (≤ 60 s);
   DUEL_FULL=1 node tests/duels-duelsA.test.cjs — all three charts (her piece, practice-90, practice-150) and every profile.
   (a) dodge-only passes every song with ≤ 1 hit (山鬼: it sees only what the fog shows) · (b) the rhythm bot breaks every
   song, sooner than plain fire · (c) the bot that knows the answer beats the one that ignores the rule by ≥ 1.3× dps or
   half the hits · (d) idle falls within 25–50 s · (e) first bullets ≥ 3 s, nothing heavy reaches the traveller with
   < 0.6 s seen · (f) a step at the bullet cap ≤ 0.6 ms · (g) same inputs → same duel. */
const assert = require('node:assert');
const { performance } = require('node:perf_hooks');
const WB = require('./load.cjs');
const K = require('./duelkit.cjs');
const S = WB.sim, M = WB.math, D = WB.duel, { v } = M;
const FULL = process.env.DUEL_FULL === '1';
const ONLY = process.env.DUEL_ONLY ? process.env.DUEL_ONLY.split(',') : null; // [orch] DUEL_ONLY=zhinu,huxian: these keepers only (a failing keeper no longer hides the ones after her)
let groups = 0; const ok = (m) => { groups++; console.log('  ok', m); };
const t0 = Date.now();
// [duels] 7a an event tap on every step: 题叶人's seals and lines per run (first seal per movement, lines written per movement)
const step0 = S.step; let tap = null;
S.step = function (st, inp, dt) {
  step0(st, inp, dt); if (!tap || !st.duel) return;
  for (const e of st.events) {
    if (e === 'seal' && tap.seal[st.duel.song] === undefined) tap.seal[st.duel.song] = st.boss.time;
    else if (e.startsWith('line:')) tap.lines[st.duel.song] = (tap.lines[st.duel.song] || 0) + 1;
    else if (e === 'line.answer') tap.answer++;
  }
};
const tapped = (fn) => { tap = { seal: [], lines: [], answer: 0 }; const r = fn(); r.tap = tap; tap = null; return r; };

// ------------------------------------------------------------------ answer bots
/** 题叶人 — straight passes through her with U-turns (never a 风环: it drops the wind for 0.25 s as each turn begins), 4 s of focus-and-shoot after every third pass.
    circle: a full circle (a round 风环) before each slow spell, so the train goes home before the wind drops. */
function shuttle(circle, o = {}) {
  const trad = K.tradBot(o); let mode = 'run', t = 0, passes = 0, side = 1, near = false;
  return (s, i) => {
    const p = s.p, b = s.boss; if (!b || s.phase !== 'fight') return {};
    t += 1 / 60;
    const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, dy = b.pos.y - p.pos.y, h = Math.hypot(dx, dz) || 1;
    if (mode === 'slow') { if (t > 4) { mode = 'run'; t = 0; } return trad(s, i); }
    if (mode === 'circle') { if (t > 3.6) { mode = 'slow'; t = 0; } return heavyDodge(s, { forward: 1, look: 1, lookUp: M.clamp(-p.pitch * 4, -1, 1) }); }
    if (mode === 'turn') { if (t > 1.6) { mode = 'run'; t = 0; } return heavyDodge(s, { forward: 1, look: side, lookUp: M.clamp((M.clamp(dy / 30, -0.3, 0.3) - p.pitch) * 4, -1, 1) }); }
    if (h < 8) near = true;
    if (near && h > 35) { near = false; passes++; t = 0; side = -side; mode = passes % 3 === 0 ? (circle ? 'circle' : 'slow') : 'turn'; }
    if (t > 7) { t = 0; mode = 'turn'; side = -side; }
    const look = M.clamp(M.angDiff(Math.atan2(dx + b.vel.x * 0.5, dz + b.vel.z * 0.5), p.yaw) * 4, -1, 1);
    return heavyDodge(s, { forward: 1, look, lookUp: M.clamp((M.clamp(Math.atan2(dy, h), -0.5, 0.4) - p.pitch) * 4, -1, 1) });
  };
}
/** As the kit's flight bot: heavy bullets still hurt at wind speed — slip up or down out of their path, dash as a last resort. */
/** [duels] 7a A bot that refuses the 风环: when its head comes back within 9 m (XZ) and 12 m (Y) of its own wake older than
    0.8 s, it drops the wind for that step (the wake restarts, no ring can close). 6d's shuttle closed rings by accident on its
    U-turns and handed her train back — it was playing her rule, not ignoring it. */
function noRing(bot) {
  return (s, i) => {
    const o = bot(s, i), w = s.wake, N = w.x.length, P = s.p.pos;
    if (s.p.windOn) for (let k = 1; k < w.n; k++) { const j = (w.head - k + N) % N; if (s.clock - w.t[j] < 0.8) continue; const dx = w.x[j] - P.x, dz = w.z[j] - P.z; if (dx * dx + dz * dz < 81 && Math.abs(w.y[j] - P.y) < 12) { o.focus = true; o.forward = 0; break; } }
    return o;
  };
}
function heavyDodge(s, inp) {
  const p = s.p; let mu = 0, dang = 0;
  for (const e of s.enemy) {
    if (e.w !== 1 || e.grace > 0) continue;
    const qx = e.p.x - p.pos.x, qy = e.p.y - p.pos.y, qz = e.p.z - p.pos.z; if (qx * qx + qy * qy + qz * qz > 2500) continue;
    const wx = e.vel.x - p.vel.x, wy = e.vel.y - p.vel.y, wz = e.vel.z - p.vel.z, w2 = wx * wx + wy * wy + wz * wz || 1;
    const t = -(qx * wx + qy * wy + qz * wz) / w2; if (t < 0 || t > 0.6) continue;
    const cy = qy + wy * t, d = Math.hypot(qx + wx * t, cy, qz + wz * t);
    if (d < e.r + 0.49 + 1.4) { const k = (2 - d) / (t + 0.1); dang += k; mu += -Math.sign(cy || 1) * k; }
  }
  if (dang > 0) inp.up = M.clamp(mu, -1, 1);
  if (dang > 12 && p.dash === 0) inp.dash = true;
  return inp;
}
/** Watches a run: when bullets first exist (song time), and for every heavy bullet that comes within 3 m of the traveller,
    how long it had been seen (e.vis ≥ 0.5) by then. */
function watch(bot, rec) {
  return (s, i) => {
    if (s.phase === 'fight' && s.duel) {
      if (rec.first === null && s.enemy.length) rec.first = s.beat.t;
      const P = s.p.pos;
      for (const e of s.enemy) {
        if (e.age <= 1 / 60 + 1e-6) { e._sv = -1; e._rep = 0; }
        if (e._sv === -1 && !(e.vis < 0.5)) e._sv = e.age;
        if (e.w !== 1 || e.guard || e._rep) continue;
        if (Math.hypot(e.p.x - P.x, e.p.y - P.y, e.p.z - P.z) < 3) { e._rep = 1; const seen = e._sv >= 0 ? e.age - e._sv : 0; rec.heavy++; if (seen < rec.minSeen) rec.minSeen = seen; }
      }
    }
    return bot(s, i);
  };
}

// ------------------------------------------------------------------ one keeper
const KEEPERS = {
  fengbo: { sight: 0, answer: () => K.windBot(), ignore: () => K.figBot(), an: 'rider (holds the upper wind, rides through him with the gust)', ig: 'flight (any way)', by: 'dps' }, // [play 8] the rider lives in the kit; it slips out of a line of sand while it runs
  shangui: { sight: 0.5, answer: () => K.beatPress(K.tradBot({ sight: 0.5 })), ignore: () => K.tradBot({ sight: 0.5 }), an: 'rhythm·fog (strikes open it)', ig: 'dodge·fog (shoots blind)', by: 'dps' },
  tiye: { sight: 0, answer: () => K.figBot(), ignore: () => noRing(shuttle(false)), an: 'flight (round loops write her lines)', ig: 'shuttle (straight passes, never a ring)', by: 'hits' },
};
const pctOf = (x) => x.songs.map((g) => (g.grade === 'pass' ? '–' : Math.round(g.time / g.len * 100) + '%')).join('/');
const summary = [];
for (const [id, KP] of Object.entries(KEEPERS)) {
  if (ONLY && !ONLY.includes(id)) continue;
  const all = id === 'tiye' || id === 'fengbo' ? [...K.charts(id).slice(0, 2), ['practice-120', K.chartOf('practice-120')], K.charts(id)[2]] : K.charts(id); // [duels] 7a 题叶人 also on practice-120 · [play 8] 风伯 too
  const gate = K.gateOf(id), charts = FULL ? all : all.slice(0, 1);
  assert(D.keepers[id] && gate && D.keepers[id].gate === gate.id, id + ': defined at her gate');
  for (const [cname, ch] of charts) {
    const run = (profile, extra) => tapped(() => K.play(Object.assign({ keeper: id, chart: ch, profile, sight: KP.sight }, extra || {})));
    const rec = { first: null, heavy: 0, minSeen: Infinity };
    const a = tapped(() => K.playDuel('normal', K.ribbonBot(watch(KP.sight ? K.tradBot({ sight: KP.sight }) : K.tradBot(), rec)), { gate, chart: ch }));
    const b = run('rhythm'), f = run('idle');
    const ans = tapped(() => K.playDuel('normal', K.ribbonBot(KP.answer()), { gate, chart: ch, bells: gate.bells })), ign = tapped(() => K.playDuel('normal', K.ribbonBot(KP.ignore()), { gate, chart: ch, bells: gate.bells })); // [play 8] (c) is judged on the ribbon: a rule must be worth learning for one who rides every 循音
    const rows = [['dodge', a], ['rhythm', b], ['idle', f], ['answer', ans], ['ignore', ign]];
    if (FULL) for (const pr of ['flight', 'allin', 'masher']) rows.push([pr, run(pr)]);
    console.log(`  ${id} · ${cname} (${ch.bpm} BPM, ${ch.dur.toFixed(0)} s):`);
    for (const [n, x] of rows) console.log('    ' + K.line(n, x));
    // (a)
    assert(a.end === 'win' && a.songs.length === 3 && a.songs.every((g) => g.hits <= 1) && a.hits <= 1, `${id}/${cname}: (a) dodge passes with ≤ 1 hit (${a.hits})`);
    // (b) — [duels] 7a 题叶人: nobody who ignores the train breaks a movement (by construction); her (b) is that the strike
    // wears the ring down to its first seal sooner than plain fire, in every movement
    if (id === 'tiye') {
      const sa = (j) => (a.tap.seal[j] === undefined ? Infinity : a.tap.seal[j]), sb = (j) => (b.tap.seal[j] === undefined ? Infinity : b.tap.seal[j]);
      assert(b.end === 'win' && b.songs.every((g) => g.grade === 'pass'), `${id}/${cname}: (b) rhythm never breaks her without the train (${pctOf(b)})`);
      for (let j = 0; j < 3; j++) assert(sb(j) < Infinity && sb(j) <= sa(j), `${id}/${cname}: (b) rhythm reaches seal 1 of movement ${j + 1} sooner than plain fire (${sb(j).toFixed(1)} vs ${sa(j).toFixed(1)} s)`);
      assert(ign.songs.every((g) => g.grade === 'pass') && !ign.tap.lines.some((x) => x > 0), `${id}/${cname}: the shuttle bot never breaks a movement (${ign.songs.map((g) => g.grade).join('/')}, lines ${ign.tap.lines.join('/')})`);
      if (cname === 'tiye') assert([0, 1, 2].every((j) => ans.tap.lines[j] === 3), `${id}/${cname}: the flight bot writes 3 lines in every movement (${ans.tap.lines.join('/')})`);
    } else {
      assert(b.end === 'win' && b.songs.every((g) => g.grade !== 'pass'), `${id}/${cname}: (b) rhythm breaks every song (${pctOf(b)})`);
      for (let j = 0; j < 3; j++) { const ga = a.songs[j], gb = b.songs[j]; assert(ga.grade === 'pass' || gb.time < ga.time, `${id}/${cname}: (b) rhythm breaks song ${j + 1} sooner than plain fire`); }
    }
    // (c)
    let ratio = ans.dps / Math.max(1e-6, ign.dps); const halfHits = ans.hits <= ign.hits / 2 && ign.hits >= 2;
    if (id === 'fengbo') { const q = { gate, chart: ch, bells: gate.bells }, x = K.meanRun(() => K.ribbonBot(KP.answer()), q), y = K.meanRun(() => K.ribbonBot(KP.ignore()), q); ratio = x.dps / Math.max(1e-6, y.dps); console.log(`    → (c) mean of three starts: ${x.dps.toFixed(1)} vs ${y.dps.toFixed(1)} dps ×${ratio.toFixed(2)}`); } // [play 8] his row swings ± 30 % with where one skim lands: judged on three starts
    assert(ratio >= 1.3 || halfHits, `${id}/${cname}: (c) the answer matters: ${KP.an} ${ans.dps.toFixed(1)} dps ${ans.hits} hits vs ${KP.ig} ${ign.dps.toFixed(1)} dps ${ign.hits} hits`);
    // (d)
    assert(f.end === 'fell' && f.fellAt >= 25 && f.fellAt <= 50, `${id}/${cname}: (d) idle falls in 25–50 s (${f.fellAt})`);
    // (e)
    assert(rec.first >= 3, `${id}/${cname}: (e) first bullets at ${rec.first} s`);
    assert(rec.heavy === 0 || rec.minSeen >= 0.6, `${id}/${cname}: (e) a heavy bullet reached her seen for only ${rec.minSeen.toFixed(2)} s`);
    if (id === 'tiye') summary.push(`tiye    ${cname.padEnd(12)} c row: flight ${ans.dps.toFixed(1)} dps ${ans.hits} hits, breaks ${pctOf(ans)} (${ans.songs.map((g) => g.time.toFixed(1)).join('/')} s), lines ${ans.tap.lines.map((x) => x || 0).join('/')} · shuttle ${ign.dps.toFixed(1)} dps ${ign.hits} hits, ${ign.songs.map((g) => g.grade).join('/')} · rhythm seal 1 at ${b.tap.seal.map((x) => x.toFixed(1)).join('/')} s vs dodge ${[0, 1, 2].map((j) => (a.tap.seal[j] === undefined ? '–' : a.tap.seal[j].toFixed(1))).join('/')} s`); // [duels] 7a
    summary.push(`${id.padEnd(7)} ${cname.padEnd(12)} a ${a.hits} hit · b ${pctOf(b)} ×${(b.dps / a.dps).toFixed(2)} · c ${ratio.toFixed(2)}× (${ans.hits}/${ign.hits} hits) · d ${f.fellAt.toFixed(1)} s · e first ${rec.first.toFixed(2)} s, heavy seen ≥ ${rec.heavy ? rec.minSeen.toFixed(2) : '—'} s (${rec.heavy})`);
  }
  ok(`${id}: (a)–(e) on ${charts.map((c) => c[0]).join(', ')}`);
}

// ------------------------------------------------------------------ [play 8] (h) the teeth of 风伯's rule: rhythm with the answer vs rhythm without
if (!ONLY || ONLY.includes('fengbo')) {
  for (const r of K.teeth('fengbo', FULL ? ['fengbo', 'practice-90', 'practice-120', 'practice-150'] : ['fengbo'])) {
    console.log(`  fengbo · ${r.chart}: the upper wind ×${r.gain.toFixed(2)} (three starts: ${r.dps[0].toFixed(1)} vs ${r.dps[1].toFixed(1)} dps, worst ×${r.worst.toFixed(2)}; breaks ${pctOf(r.a)} vs ${pctOf(r.b)}) · told after ${r.tell.toFixed(1)} s · hits ${r.hits}, unseen ${r.unseen}`);
    summary.push(`fengbo  ${r.chart.padEnd(12)} h upper wind ×${r.gain.toFixed(2)} (target 1.3) · told ${r.tell.toFixed(1)} s · unseen hits ${r.unseen}`);
    assert(r.gain >= 1.3, `fengbo/${r.chart}: (h) the upper wind ×${r.gain.toFixed(2)}`); assert(r.tell <= 20, `fengbo/${r.chart}: (h) told after ${r.tell} s`); assert.equal(r.unseen, 0, `fengbo/${r.chart}: (h) hit by a bullet seen < 0.45 s`);
  }
  // his gust lasts whole bars, fixed for the movement: on his own piece the third movement (4.5 bars of 144 BPM asked for) turned 100 times in 7b
  const s = S.create('normal'), g = K.gateOf('fengbo'), bot = K.tradBot(), n = [0, 0, 0]; s.p.pos = v(g.arena.x, g.arena.y + 30, g.arena.z - 32); S.startDuel(s, g);
  while (s.phase === 'fight') { S.step(s, bot(s, 0)); if (!s.duel) break; s.p.hp = 5; for (const e of s.events) if (e.startsWith('gust:')) n[s.boss.song]++; s.events.length = 0; }
  assert(n.every((x) => x >= 4 && x <= 20), 'gusts per movement ' + n); summary.push(`fengbo  gusts per movement ${n.join('/')}`);
  ok('(h) 风伯: the upper wind has teeth, is told, is fair; gusts per movement ' + n.join('/'));
}

// ------------------------------------------------------------------ the payoffs fire (once per move)
{
  const count = (id, bot) => {
    const g = K.gateOf(id), s = S.create('normal'); s.p.pos = v(g.arena.x, g.arena.y + 30, g.arena.z - 32); S.startDuel(s, g, { chart: K.chartOf('practice-120') });
    const c = {}; for (let i = 0; i < 60 * 70 && s.phase === 'fight'; i++) { S.step(s, bot(s, i)); for (const e of s.events) if (e.startsWith('payoff:') || e === 'fog.heavy' || e.startsWith('gust:') || e === 'train.close' || e.startsWith('fog.open')) { const k = e.startsWith('gust:') ? 'gust' : e.split(':').slice(0, 2).join(':'); c[k] = (c[k] || 0) + 1; } s.events.length = 0; }
    return c;
  };
  const fb = count('fengbo', K.windBot()), sg = Object.assign(count('shangui', K.tradBot({ sight: 0.5 })), count('shangui', K.beatPress(K.figBot()))), ty = count('tiye', K.figBot());
  console.log('  events: fengbo', JSON.stringify(fb), '· shangui', JSON.stringify(sg), '· tiye', JSON.stringify(ty));
  assert(fb['payoff:fengbo'] > 0 && fb.gust > 5, 'fengbo: gusts turn and a skim with the gust pays off');
  assert(sg['payoff:shangui'] > 0 && sg['fog.heavy'] > 0 && sg['fog.open:miao'] > 0, 'shangui: clearings pay off, heavy cones are heard');
  assert(ty['payoff:tiye'] > 0, 'tiye: a loop hands the train back');
  ok('payoff events fire');
}

// ------------------------------------------------------------------ (f) perf at the bullet cap, (g) determinism
for (const id of Object.keys(KEEPERS)) {
  if (ONLY && !ONLY.includes(id)) continue;
  const g = K.gateOf(id), A = g.arena, s = S.create('normal');
  s.p.pos = v(A.x, A.y + 30, A.z - 32); S.startDuel(s, g, { chart: K.chartOf('practice-120') });
  D.selectSong(s, 2, 2); s.duel.state = 'play';
  for (let i = 0; i < 90; i++) S.step(s, { forward: 1, look: 0.6 }); // the wind up, a wake, the rule's state warm
  const kinds = { fengbo: ['sand', 'hail', 'windleaf'], shangui: ['ivy', 'pinecone', 'ivy'], tiye: ['redleaf', 'ink', 'redleaf'] }[id];
  const each = [];
  for (let k = 0; k < 120; k++) {
    s.enemy.length = 0; const P = s.p.pos;
    for (let i = 0; i < 1150; i++) { const a = i * 0.137, r = 10 + (i % 60); const e = D.spawn(s, kinds[i % 3], v(P.x + Math.cos(a) * r, P.y - 10 + (i % 30), P.z + Math.sin(a) * r), Math.cos(i), -0.2, Math.sin(i), 12); if (e && id === 'tiye' && i % 4 === 0) e.tr = 1; }
    s.p.hp = 99; s.p.inv = 0; s.boss.hp = 9999;
    const t = performance.now(); S.step(s, { forward: 1, look: 0.6 }); each.push(performance.now() - t);
    if (s.phase !== 'fight') break;
  }
  each.sort((x, y) => x - y); const per = each[each.length >> 1];
  console.log(`  ${id}: step at the cap (1150 bullets, rule live) median ${per.toFixed(3)} ms`);
  summary.push(`${id.padEnd(7)} f step at the cap ${per.toFixed(3)} ms`);
  assert(per <= 0.6 * (process.env.WB_SLOW ? 3 : 1.6), `${id}: (f) step ${per.toFixed(3)} ms`); // (1.6× slack: a shared machine; the table reports the median)
}
ok('(f) perf at the cap');
for (const id of Object.keys(KEEPERS)) {
  if (ONLY && !ONLY.includes(id)) continue;
  const hash = () => {
    const g = K.gateOf(id), bot = K.beatPress(K.figBot()); let h = 0x811c9dc5;
    const mix = (x) => { h = Math.imul(h ^ (Math.round(x * 1000) | 0), 0x01000193) >>> 0; };
    const s = S.create('normal'); s.p.pos = v(g.arena.x, g.arena.y + 30, g.arena.z - 32); S.startDuel(s, g, { chart: K.chartOf('practice-120') });
    for (let i = 0; i < 60 * 40 && s.phase === 'fight'; i++) { S.step(s, bot(s, i)); mix(s.p.pos.x); mix(s.p.pos.z); mix(s.enemy.length); mix(s.boss ? s.boss.hp : -1); mix(s.duel ? s.duel.nb : 0); }
    return h;
  };
  const h1 = hash(), h2 = hash(); assert.equal(h1, h2, id + ': determinism'); summary.push(`${id.padEnd(7)} g hash ${h1.toString(16)}`);
}
ok('(g) determinism');

console.log('  table:'); for (const l of summary) console.log('    ' + l);
if (!FULL) console.log('  (all three charts and every profile: DUEL_FULL=1 node tests/duels-duelsA.test.cjs)');
console.log(`DUELS-A PASS (${groups} groups, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
