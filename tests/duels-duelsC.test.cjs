/* duelsC (round 6b): 青女 qingnu · 后羿 houyi · 嫦娥 change (the duet) — the bot tables as assertions.
   Default (≤ 60 s): each keeper on her own piece with every bot the criteria need.
   Full: DUEL_FULL=1 node tests/duels-duelsC.test.cjs — her piece, practice-90 and practice-150 (and practice-120).
   Criteria (brief): a dodge-only ≤ 1 hit · b rhythm breaks sooner than plain fire · c the answer beats ignoring the rule
   (≥ 1.3× dps or half the hits / misses) · d idle falls in 25–50 s (her piece) · e first bullets ≥ 3 s, heavy warning ≥ 0.6 s ·
   f a step ≤ 0.6 ms at the cap · g determinism. 后羿 and 嫦娥 bend b and d by design (see docs/api/duels-duelsC.md). */
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const WB = require('./load.cjs');
const K = require('./duelkit.cjs');
const S = WB.sim, M = WB.math, D = WB.duel;
const FULL = !!process.env.DUEL_FULL;
const TAU = Math.PI * 2;
// 嫦娥's gate waits for the arrival on 广寒 (gate.need 'moon.arrived'): every bot here has arrived
const create0 = S.create; S.create = (m) => { const s = create0(m); s.lit.add('moon.arrived'); return s; };

let n = 0; const ok = (name) => { n++; console.log('  ✓', name); };
const t0 = performance.now();

// ------------------------------------------------------------------ answer bots
/** 后羿: put the suns out — out along the ray through the corona's gap (where the gap will be), then commit inward through it
    in its plane; slip off locked arrow lines and heavy bullets vertically; between suns (and once all are out) the flight bot. */
function sunBot(o = {}) {
  const fb = K.figBot(o); let tk = -1, phase = 0, since = 0;
  return (s, i) => {
    const p = s.p, Dd = s.duel; if (!Dd || s.phase !== 'fight') return {};
    since += 1 / 60;
    if (tk >= 0 && (!Dd.bodies[tk].on || Dd.bodies[tk].tag !== 9 || (phase === 0 && since > 9))) tk = -1;
    if (tk < 0) { let best = 1e9; for (let k = 0; k < Dd.nb; k++) { const b = Dd.bodies[k]; if (!b.on || b.tag !== 9) continue; const d = Math.hypot(b.x - p.pos.x, b.y - p.pos.y, b.z - p.pos.z); if (d < best) { best = d; tk = k; } } phase = 0; since = 0; }
    if (tk < 0 || Dd.state !== 'play') return fb(s, i);
    const q = Dd.bodies[tk], R = q.ring; let g = null;
    if (q.ringUp) { const e = s.enemy.find((x) => x.guard && x.ob === tk); if (e) g = e.oa - TAU / (R.n + R.gap) * (R.gap + 1) / 2; }
    const d0 = Math.hypot(q.x - p.pos.x, q.z - p.pos.z);
    if (g === null) g = Math.atan2(p.pos.z - q.z, p.pos.x - q.x); else g += (R.w || 0) * Math.min(1.5, d0 / 46);
    const ux = Math.cos(g), uz = Math.sin(g); let tx, tz;
    if (phase === 0) { tx = q.x + ux * 48; tz = q.z + uz * 48; if (Math.hypot(tx - p.pos.x, tz - p.pos.z) < 16) { phase = 1; since = 0; } }
    else { tx = q.x + ux * 5.4; tz = q.z + uz * 5.4; if (since > 2.6) { phase = 0; tk = -1; } }
    const dx = tx - p.pos.x, dz = tz - p.pos.z, dy = q.y - p.pos.y, h = Math.hypot(dx, dz) || 1;
    const inp = { up: M.clamp(dy * 0.3, -1, 1), forward: 1, look: M.clamp(M.angDiff(Math.atan2(dx, dz), p.yaw) * 4, -1, 1), lookUp: M.clamp((M.clamp(Math.atan2(dy, h), -0.5, 0.45) - p.pitch) * 4, -1, 1), shoot: true };
    for (const w of s.warnings) { if (w.kind !== 'line' || !w.aim || w.locked === false) continue; const qx = p.pos.x - w.p.x, qy = p.pos.y - w.p.y, qz = p.pos.z - w.p.z, a = qx * w.aim.x + qy * w.aim.y + qz * w.aim.z, cy = qy - w.aim.y * a; if (a > 0 && Math.hypot(qx - w.aim.x * a, cy, qz - w.aim.z * a) < 4.5) inp.up = cy >= 0 ? 1 : -1; }
    let mu = 0, dang = 0;
    for (const e of s.enemy) {
      if (e.w !== 1 || e.grace > 0 || (e.ob === tk && phase === 1)) continue;
      const qx = e.p.x - p.pos.x, qy = e.p.y - p.pos.y, qz = e.p.z - p.pos.z; if (qx * qx + qy * qy + qz * qz > 2500) continue;
      const wx = e.vel.x - p.vel.x, wy = e.vel.y - p.vel.y, wz = e.vel.z - p.vel.z, w2 = wx * wx + wy * wy + wz * wz || 1, t = -(qx * wx + qy * wy + qz * wz) / w2; if (t < 0 || t > 0.5) continue;
      const cy = qy + wy * t, d = Math.hypot(qx + wx * t, cy, qz + wz * t); if (d < e.r + 1.8) { const k = (e.r + 2 - d) / (t + 0.1); dang += k; mu -= Math.sign(cy || 1) * k; }
    }
    if (dang > 0) inp.up = M.clamp(mu, -1, 1);
    if (dang > 12 && p.dash === 0) inp.dash = true;
    return inp;
  };
}
/** [duels] 7a 嫦娥's wind: ride the wind into her nearest light note ahead (within 55 m of her, while within 50 m of her), else
    fly the kit's figures (loops round her, skims); heavy notes are slipped as the flight bot does. */
function windBot(o = {}) {
  const fb = K.figBot(o);
  return (s, i) => {
    const p = s.p, b = s.boss; if (!b || s.phase !== 'fight') return {};
    const base = fb(s, i), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); let best = null, bd = 1e9;
    for (const e of s.enemy) { if (e.w !== 0 || e.guard || (e.u & 1)) continue; const dx = e.p.x - p.pos.x, dy = e.p.y - p.pos.y, dz = e.p.z - p.pos.z, d = Math.hypot(dx, dy, dz); if (d > 60 || d < 2) continue; const sc = d * (1.6 - (dx * fx + dz * fz) / d); if (sc < bd) { bd = sc; best = e; } }
    if (!best || Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) > 50 || Math.hypot(best.p.x - b.pos.x, best.p.z - b.pos.z) > 55) return base;
    const dx = best.p.x - p.pos.x, dz = best.p.z - p.pos.z, dy = best.p.y - p.pos.y, h = Math.hypot(dx, dz) || 1;
    const out = { forward: 1, shoot: base.shoot, look: M.clamp(M.angDiff(Math.atan2(dx, dz), p.yaw) * 4, -1, 1), lookUp: M.clamp((M.clamp(Math.atan2(dy, h), -0.5, 0.45) - p.pitch) * 4, -1, 1) };
    if (base.up !== undefined) out.up = base.up; if (base.dash) out.dash = true;
    return out;
  };
}
/** 嫦娥: follow the moon — full (phase ≥ 0.6): stay slow and strike on the beat (heavy notes shatter); otherwise ride the wind
    into her notes (and strike on the beat: between the phases both count half). [duels] 7a: was figBot below 0.5. */
function moonBot(o = {}) { const slow = K.beatPress(K.tradBot(o)), fast = K.beatPress(windBot(o)); return (s, i) => { const st = s.duel && s.duel.st, a = slow(s, i), b = fast(s, i); return st && st.phase >= 0.6 ? a : b; }; }

// ------------------------------------------------------------------ one run with the rule's own counters (events, first bullet, warnings)
const step0 = S.step;
let tap = null;
S.step = function (s, inp, dt) {
  step0(s, inp, dt);
  if (!tap) return;
  for (const e of s.events) { const k = e.replace(/:\d+$/, ''); tap.ev[k] = (tap.ev[k] || 0) + 1; if (e.startsWith('payoff:')) tap.pay.push(+e.split(':')[2]); }
  const Dd = s.duel; if (!Dd || s.phase !== 'fight') return;
  if (tap.first === null && s.enemy.some((e) => !e.guard)) tap.first = s.beat.t;
  if (Dd.st) { tap.st = Dd.st; if (Dd.st.frost !== undefined) tap.frost = Math.max(tap.frost, Dd.st.frost); }
  // heavy bullets reaching the traveller: how long they were visible (age), and every arrow line shown before its arrow
  const P = s.p.pos;
  for (const e of s.enemy) if (e.w === 1 && !e.guard && e.kind !== 'suarrow' && !e.fake) { const d = Math.hypot(e.p.x - P.x, e.p.y - P.y, e.p.z - P.z); if (d < e.r + 2.5 && e.age < tap.heavyAge) tap.heavyAge = e.age; }
  for (const w of s.warnings) if (w.arrow) { if (!tap.seen.has(w)) tap.seen.set(w, s.beat.t); else if (w.at !== tap.seenAt.get(w)) tap.seen.set(w, s.beat.t); tap.seenAt.set(w, w.at); }
  for (const [w, t] of tap.seen) if (!s.warnings.includes(w)) { tap.lineMin = Math.min(tap.lineMin, w.at - t); tap.seen.delete(w); }
};
function run(keeper, chart, name, bot, opt) {
  tap = { ev: {}, pay: [], first: null, st: null, frost: 0, heavyAge: Infinity, lineMin: Infinity, seen: new Map(), seenAt: new Map() };
  const gate = K.gateOf(keeper), ch = K.chartOf(chart);
  const r = bot ? K.playDuel('normal', K.ribbonBot(bot), { gate, chart: ch, bells: [] }) : K.play(Object.assign({ keeper, chart: ch, profile: name.split('·')[0] }, opt || {}));
  r.tap = tap; tap = null; r.name = name;
  return r;
}
const brk = (g) => g === 'break' || g === 'harmony';
const pf = (x) => x.toFixed(1);

// ------------------------------------------------------------------ the tables
const ONLY = process.env.DUEL_ONLY ? process.env.DUEL_ONLY.split(',') : null; // [duels] 7a DUEL_ONLY=houyi,change: only those tables
const CH = (k) => (ONLY && !ONLY.includes(k) ? [] : FULL ? [k, 'practice-120', 'practice-90', 'practice-150'] : [k]);
const rows = [];
function table(keeper, chart, extra) {
  const out = {};
  for (const pr of ['dodge', 'rhythm', 'flight', 'allin', 'idle']) out[pr] = run(keeper, chart, pr);
  for (const [nm, b, o] of extra) out[nm] = run(keeper, chart, nm, b && b(), o);
  console.log(`  ${keeper} · ${chart} (${out.dodge.chart.bpm} BPM, ${out.dodge.chart.dur.toFixed(0)} s):`);
  for (const k in out) { const r = out[k]; console.log('    ' + K.line(k, r) + (r.tap.pay.length ? `  payoffs ${r.tap.pay.length} (Σn ${r.tap.pay.reduce((a, b) => a + b, 0)})` : '') + (r.tap.frost ? ` frost≤${pf(r.tap.frost)}` : '') + (r.tap.ev.bump ? ` bumps ${r.tap.ev.bump}` : '')); }
  rows.push({ keeper, chart, out });
  return out;
}
const mine = (c, k) => c === k; // her own piece: the idle criterion is asserted there (practice charts: reported)

// ---- 青女
for (const ch of CH('qingnu')) {
  const T = table('qingnu', ch, FULL ? [['flight·fight', null, { ribbon: false }], ['allin·fight', null, { ribbon: false }]] : []), d = T.dodge, r = T.rhythm;
  assert(d.end === 'win' && d.hits <= 1, `qingnu ${ch} a: dodge ${d.end} hits ${d.hits}`);
  for (let j = 0; j < 3; j++) assert(brk(r.songs[j].grade) ? (!brk(d.songs[j].grade) || r.songs[j].time < d.songs[j].time) : (!brk(d.songs[j].grade) && !mine(ch, 'qingnu') && r.dps > d.dps), `qingnu ${ch} b: rhythm song ${j} ${r.songs[j].grade} ${pf(r.songs[j].time)} vs dodge ${d.songs[j].grade} ${pf(d.songs[j].time)}`); // a 24 s practice movement is too short to break at the slow gear: there the strike must still answer more
  // [play 8] (c) on the ribbon again, as every keeper's: what crosses into a movement no longer does the strike's work (at most 2 bars of
  // 和鸣, and its own downbeat pulse shakes no frost off). The ·fight rows (nobody rides) are printed beside them.
  // three starts (hers, 8 m to either side): one run swings ± 40 % with where the first cut lands; the mean is the rule's worth
  const q3 = { gate: K.gateOf('qingnu'), chart: K.chartOf(ch), bells: [] }, cA = K.meanRun(() => K.ribbonBot(K.beatPress(K.figBot())), q3), cF = K.meanRun(() => K.ribbonBot(K.figBot()), q3);
  assert(cA.dps >= 1.3 * cF.dps, `qingnu ${ch} c: frost — the strike that shakes it off (allin ${pf(cA.dps)}) vs ploughing on (flight ${pf(cF.dps)})`);
  if (mine(ch, 'qingnu')) assert(T.idle.fellAt >= 25 && T.idle.fellAt <= 50, `qingnu d: idle fell at ${T.idle.fellAt}`);
  assert(d.tap.first >= 3 && d.tap.heavyAge >= 0.6, `qingnu ${ch} e: first ${d.tap.first} heavy ${d.tap.heavyAge}`);
  assert(T.flight.tap.ev['payoff:qingnu'] > 0 && T.flight.tap.st.made > 0, `qingnu ${ch}: crystals made and scattered (payoff)`);
  ok(`青女 ${ch}: a dodge ${d.hits} hits · b rhythm breaks ${r.songs.map((g) => g.grade[0] + Math.round(g.time / g.len * 100)).join('/')} · c allin/flight ×${(cA.dps / cF.dps).toFixed(2)} (frost, on the ribbon)${T['allin·fight'] ? ' · nobody rides ×' + (T['allin·fight'].dps / T['flight·fight'].dps).toFixed(2) : ''} · idle ${T.idle.fellAt ? pf(T.idle.fellAt) + ' s' : '–'} · first ${pf(d.tap.first)} s, heavy seen ≥ ${pf(d.tap.heavyAge)} s · crystals ${T.flight.tap.st.made}, scattered by moves ×${T.flight.tap.ev['payoff:qingnu']}`);
}
// ---- 后羿
for (const ch of CH('houyi')) {
  const T = table('houyi', ch, [['suns', () => sunBot()], ['suns+beat', () => K.beatPress(sunBot())]]), d = T.dodge, r = T.rhythm;
  assert(d.end === 'win' && d.hits <= 1, `houyi ${ch} a: dodge ${d.end} hits ${d.hits}`);
  assert(r.dps > d.dps && r.hits <= 1, `houyi ${ch} b: rhythm ${pf(r.dps)} vs dodge ${pf(d.dps)} (shots only chip: neither breaks him; the strike still answers more)`);
  assert(T.suns.dps >= 1.3 * T.flight.dps || T.suns.hits * 2 <= T.flight.hits, `houyi ${ch} c: suns ${pf(T.suns.dps)} vs flight ${pf(T.flight.dps)}`);
  assert(T['suns+beat'].dps >= 1.3 * T.allin.dps || T['suns+beat'].hits * 2 <= T.allin.hits, `houyi ${ch} c: suns+beat ${pf(T['suns+beat'].dps)} vs allin ${pf(T.allin.dps)}`);
  if (mine(ch, 'houyi')) assert(T.idle.fellAt >= 25 && T.idle.fellAt <= 50, `houyi d: idle fell at ${T.idle.fellAt}`);
  assert(d.tap.first >= 3 && d.tap.heavyAge >= 0.6 && d.tap.lineMin >= 0.75, `houyi ${ch} e: first ${d.tap.first} sunfire ${d.tap.heavyAge} arrow lines ≥ ${d.tap.lineMin}`);
  assert(T.suns.tap.pay.length >= 3, `houyi ${ch}: suns put out ${T.suns.tap.pay.length}`);
  ok(`后羿 ${ch}: a dodge ${d.hits} hits · b rhythm ${pf(r.dps)} > dodge ${pf(d.dps)} dps · c suns ×${(T.suns.dps / T.flight.dps).toFixed(2)} flight, +beat ×${(T['suns+beat'].dps / T.allin.dps).toFixed(2)} allin · suns out ${T.suns.tap.pay.length} (${T.suns.tap.pay.join(' ')}) · idle ${T.idle.fellAt ? pf(T.idle.fellAt) + ' s' : '–'} · arrow lines ≥ ${d.tap.lineMin.toFixed(2)} s, sunfire seen ≥ ${pf(d.tap.heavyAge)} s`);
}
// ---- 嫦娥 (duet)
for (const ch of CH('change')) {
  const T = table('change', ch, [['moon', () => moonBot()], ['wind', () => windBot()]]), d = T.dodge, r = T.rhythm, R = (x) => x.duet.ratio;
  assert(d.end === 'win' && d.falls === 0 && T.idle.falls === 0 && T.idle.end === 'win', `change ${ch}: nobody falls`);
  assert(d.hits <= 1, `change ${ch} a: dodge hits ${d.hits}`);
  for (let j = 0; j < 3; j++) assert(R(r)[j] > R(d)[j], `change ${ch} b: rhythm answers more (song ${j} ${R(r)[j].toFixed(2)} vs ${R(d)[j].toFixed(2)})`);
  const miss = (x) => x.tap.st.missTot;
  const avg = (x) => (R(x)[0] + R(x)[1] + R(x)[2]) / 3;
  // [duels] 7a c: the phase decides what an answer is — the phase bot leads the plain rhythm bot and the wind-only bot by ≥ 0.05
  // in every movement, neither of them reaches 0.85 anywhere, the phase bot reaches 0.85 in all three; doing both at once (allin)
  // still answers less than following the moon
  for (let j = 0; j < 3; j++) {
    assert(R(T.moon)[j] >= R(r)[j] + 0.05 && R(T.moon)[j] >= R(T.wind)[j] + 0.05, `change ${ch} c: movement ${j + 1}: moon ${R(T.moon)[j].toFixed(2)} vs rhythm ${R(r)[j].toFixed(2)} / wind ${R(T.wind)[j].toFixed(2)}`);
    assert(R(r)[j] < 0.85 && R(T.wind)[j] < 0.85 && R(T.flight)[j] < 0.85, `change ${ch} c: movement ${j + 1}: one kind alone reaches 0.85 (rhythm ${R(r)[j].toFixed(2)} wind ${R(T.wind)[j].toFixed(2)} flight ${R(T.flight)[j].toFixed(2)})`);
    assert(R(T.moon)[j] >= 0.85, `change ${ch} c: movement ${j + 1}: the moon bot ${R(T.moon)[j].toFixed(2)} < 0.85`);
  }
  assert(avg(T.moon) > avg(T.allin), `change ${ch} c: following the moon (${avg(T.moon).toFixed(2)}) vs doing both always (${avg(T.allin).toFixed(2)})`);
  for (let j = 0; j < 3; j++) assert(R(T.idle)[j] < (mine(ch, 'change') ? 0.6 : 0.75), `change ${ch} d: idle answers too much (${R(T.idle)[j].toFixed(2)})`);
  assert(d.tap.first >= 3 && d.tap.heavyAge >= 0.6, `change ${ch} e: first ${d.tap.first} heavy ${d.tap.heavyAge}`);
  assert(d.tap.ev.finale === 1 && T.flight.tap.ev.finale === 1, `change ${ch}: finale once`);
  assert(T.flight.tap.pay.length > 0, `change ${ch}: instruments rung (payoff:change)`);
  ok(`嫦娥 ${ch}: share answered — idle ${R(T.idle).map((x) => x.toFixed(2)).join('/')} · dodge ${R(d).map((x) => x.toFixed(2)).join('/')} · rhythm ${R(r).map((x) => x.toFixed(2)).join('/')} · wind ${R(T.wind).map((x) => x.toFixed(2)).join('/')} · flight ${R(T.flight).map((x) => x.toFixed(2)).join('/')} · allin ${R(T.allin).map((x) => x.toFixed(2)).join('/')} · moon ${R(T.moon).map((x) => x.toFixed(2)).join('/')} (misses ${miss(T.moon)} vs allin ${miss(T.allin)}) · answers ${T.moon.tap.ev['duet.answer:strike'] || 0} strike / ${T.moon.tap.ev['duet.answer:wind'] || 0} wind, dull ${T.moon.tap.ev['duet.dull'] || 0} · instruments rung ${T.flight.tap.pay.length} · finale once`);
}

// ------------------------------------------------------------------ f: one step at the cap (1150 bullets, her bodies alive) · g: determinism
for (const keeper of ['qingnu', 'houyi', 'change']) {
  const gate = K.gateOf(keeper), s = S.create('normal'), A = gate.arena;
  s.p.pos = { x: A.x, y: A.y + 30, z: A.z - 32 }; S.startDuel(s, gate, { chart: K.chartOf('practice-120') });
  const bot = K.beatPress(K.figBot());
  for (let i = 0; i < 60 * 30; i++) { if (s.boss) s.boss.hp = Math.max(s.boss.hp, 50); S.step(s, bot(s, i)); s.events.length = 0; } // [play 7b] she stays up: 30 s of all-in used to end 青女's fight, and the 'step at the cap' timed the koi of an empty crater (0.69 ms)
  const Dd = s.duel; let k = 0; assert(Dd && s.phase === 'fight', `${keeper} f: still in the fight when timed`);
  if (keeper === 'qingnu') for (let q = 0; q < 26; q++) Dd.ctx.body({ x: Dd.pos.x + Math.cos(q) * 14, y: Dd.pos.y + (q % 5) * 3 - 6, z: Dd.pos.z + Math.sin(q) * 14, r: 1.5, kind: 'ice', cover: true, bump: true, shot: 2, hp: 5, tag: 7 }); // a full arena of crystals
  while (s.enemy.length < D.DUEL.cap) { const a = k * 2.399, y = Math.sin(k * 0.7) * 0.4; D.spawnAt(s, k & 1 ? 'snow' : 'stone', Dd.pos.x, Dd.pos.y, Dd.pos.z, Math.cos(a), y, Math.sin(a), 6 + (k % 7)); k++; }
  const save = JSON.stringify(s.p.pos), times = [];
  for (let i = 0; i < 120; i++) { s.boss.hp = Math.max(s.boss.hp, 50); const t = performance.now(); S.step(s, { forward: 1 }); times.push(performance.now() - t); s.events.length = 0; while (s.enemy.length < D.DUEL.cap - 40) D.spawnAt(s, 'snow', Dd.pos.x, Dd.pos.y, Dd.pos.z, Math.cos(k), 0, Math.sin(k++), 8); }
  times.sort((a, b) => a - b); const med = times[60]; assert(s.duel && s.phase === 'fight', `${keeper} f: the fight lasted the timing`);
  // [play 7b] the same steps with the creatures of the place (WB.life) left out: what the duel itself costs
  const lifeStep = WB.life.step, t2 = []; WB.life.step = () => {};
  try { for (let i = 0; i < 120; i++) { s.boss.hp = Math.max(s.boss.hp, 50); const t = performance.now(); S.step(s, { forward: 1 }); t2.push(performance.now() - t); s.events.length = 0; while (s.enemy.length < D.DUEL.cap - 40) D.spawnAt(s, 'snow', Dd.pos.x, Dd.pos.y, Dd.pos.z, Math.cos(k), 0, Math.sin(k++), 8); } } finally { WB.life.step = lifeStep; }
  t2.sort((a, b) => a - b); const own = t2[60];
  assert(med < 1.2 * (process.env.WB_SLOW ? 3 : 1), `${keeper} f: step ${med.toFixed(3)} ms at the cap`); // budget 0.6 ms on a quiet machine; 2× tolerance for a loaded one
  assert(own < 1.0 * (process.env.WB_SLOW ? 3 : 1), `${keeper} f: the duel's own step ${own.toFixed(3)} ms (budget 0.5)`);
  ok(`${keeper} f: one step at ${D.DUEL.cap} bullets + ${Dd.nb} bodies: median ${med.toFixed(3)} ms (budget 0.6) · without the place's creatures ${own.toFixed(3)} ms (budget 0.5)`);
}
{
  const hash = (keeper) => {
    const gate = K.gateOf(keeper), bot = K.beatPress(sunBot()), s = S.create('normal'), A = gate.arena; let h = 2166136261;
    s.p.pos = { x: A.x, y: A.y + 30, z: A.z - 32 }; S.startDuel(s, gate, { chart: K.chartOf('practice-120') });
    for (let i = 0; i < 60 * 40 && s.phase === 'fight'; i++) { S.step(s, bot(s, i)); for (const e of s.events) for (let c = 0; c < e.length; c++) h = Math.imul(h ^ e.charCodeAt(c), 16777619); s.events.length = 0; h = Math.imul(h ^ Math.round(s.p.pos.x * 100) ^ s.enemy.length, 16777619); }
    return h >>> 0;
  };
  for (const keeper of ['qingnu', 'houyi', 'change']) { const a = hash(keeper), b = hash(keeper); assert.equal(a, b, keeper + ' g: determinism'); }
  ok('g: same inputs → same duel (qingnu houyi change, 40 s with the sun bot + strikes)');
}

console.log(`duels-duelsC: ${n} checks passed in ${((performance.now() - t0) / 1000).toFixed(1)} s${FULL ? '' : ' (her own piece; all charts: DUEL_FULL=1 node tests/duels-duelsC.test.cjs)'}`);
