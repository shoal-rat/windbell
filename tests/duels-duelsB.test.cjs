/* The far keepers (round 6b, duelsB): 织女 zhinu · 狐仙 huxian · 精卫 jingwei — their bot tables as assertions.
   Default (≤ 60 s): each keeper on her own piece (or practice-120) with every bot. All three charts: DUEL_FULL=1 node tests/duels-duelsB.test.cjs
   One keeper: node tests/duels-duelsB.test.cjs zhinu · bots that know the rule live here (they wrap tests/duelkit.cjs). */
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const WB = require('./load.cjs');
const K = require('./duelkit.cjs');
const S = WB.sim, W = WB.world, D = WB.duel, M = WB.math;
const { foxAware } = K; // [play 8] lives in the kit now

// ------------------------------------------------------------------ bots that know a rule
/** Threads (links that harm) are dangers too: steer away from the segment nearest the traveller now and in 0.35 s. */
function linkAware(bot, opt = {}) {
  const margin = opt.margin || 1.6;
  return (s, i) => {
    const o = bot(s, i), Dd = s.duel;
    if (!Dd || !Dd.nl || s.phase !== 'fight' || s.p.windOn) return o;
    const p = s.p, P = p.pos, tg = s.focusTarget || s.boss.pos;
    const dx = tg.x - P.x, dz = tg.z - P.z, h = Math.hypot(dx, dz) || 1, fx = dx / h, fz = dz / h, rx = fz, rz = -fx;
    let mr = 0, mu = 0, mf = 0, dang = 0;
    for (let k = 0; k < Dd.nl; k++) {
      const L = Dd.links[k]; if (!L.on || !L.harm) continue;
      const A = Dd.bodies[L.a], B = Dd.bodies[L.b];
      for (let q = 0; q < 2; q++) {
        const tau = q * 0.35, px = P.x + p.vel.x * tau, py = P.y + p.vel.y * tau, pz = P.z + p.vel.z * tau;
        const ax = A.x + A.vx * tau, ay = A.y + A.vy * tau, az = A.z + A.vz * tau, bx = B.x + B.vx * tau, by = B.y + B.vy * tau, bz = B.z + B.vz * tau;
        const t = WB.duelStage.segT(ax, ay, az, bx, by, bz, px, py, pz);
        const cx = px - (ax + (bx - ax) * t), cy = py - (ay + (by - ay) * t), cz = pz - (az + (bz - az) * t), d = Math.hypot(cx, cy, cz) || 0.01;
        const need = L.r + 0.28 + margin; if (d >= need) continue;
        const w = (need - d) / need * (q ? 1 : 2.5); dang += w;
        mr += w * (cx * rx + cz * rz) / d; mu += w * cy / d; mf += w * (cx * fx + cz * fz) / d;
      }
    }
    if (dang > 0) {
      const big = Math.max(Math.abs(mr), Math.abs(mu), Math.abs(mf), 1e-6), sc = Math.min(1, big * 2) / big;
      const keep = dang > 1.5 ? 0.3 : 0.8; // near a thread it comes first; otherwise the bullets do
      o.right = M.clamp((o.right || 0) * keep + mr * sc, -1, 1); o.up = M.clamp((o.up || 0) * keep + mu * sc, -1, 1); o.forward = M.clamp((o.forward || 0) * keep + mf * sc, -1, 1);
    }
    return o;
  };
}

const extra = {
  dodgeF: () => foxAware(K.tradBot({})), rhythmF: () => K.beatPress(foxAware(K.tradBot({}))), flightF: () => foxAware(K.figBot({}), true), allinF: () => K.beatPress(foxAware(K.figBot({}), true)),
};
module.exports = { linkAware, foxAware, extra };
if (require.main !== module) return;

// ------------------------------------------------------------------ the tables
const FULL = !!process.env.DUEL_FULL, ONLY = process.argv[2] || '';
const trad = () => K.tradBot({});
/** Per keeper: the bots of each row. dodge = the dodge-only bot that sees what the rule lets a player see; blind = the
    bot that ignores the rule; aware = the bot that knows the answer (compared with blind in c). */
const KEEPERS = {
  zhinu: { dodge: () => linkAware(trad()), rhythm: () => K.beatPress(linkAware(trad())), flight: () => K.figBot({}), allin: () => K.beatPress(K.figBot({})), masher: () => K.masher(linkAware(trad())),
    blind: trad, aware: () => linkAware(trad()), c: 'hits' },
  huxian: { dodge: () => foxAware(trad()), rhythm: () => K.beatPress(foxAware(trad())), flight: () => foxAware(K.figBot({}), true), allin: () => K.beatPress(foxAware(K.figBot({}), true)), masher: () => K.masher(foxAware(trad())),
    blind: trad, aware: () => foxAware(trad()), c: 'dps' },
  jingwei: { dodge: trad, rhythm: () => K.beatPress(trad()), flight: () => K.figBot({}), allin: () => K.beatPress(K.figBot({})), masher: () => K.masher(trad()),
    blind: trad, aware: () => K.figBot({}), c: 'dps' },
};
const FLIERS = { flight: 1, allin: 1, aware: 1 };

/** One run; the dodge run also watches every heavy bullet: s from its first visible moment to reaching the traveller. */
function run(keeper, chart, row, watch) {
  const gate = K.gateOf(keeper), make = KEEPERS[keeper][row] || (row === 'idle' ? () => K.idleBot : null);
  let bot = make();
  const w = { minWarn: Infinity, first: Infinity };
  if (watch) {
    const seen = new Map(), inner = bot;
    bot = (s, i) => {
      const B = s.beat, P = s.p.pos;
      if (s.phase === 'fight' && s.enemy.length && w.first === Infinity) w.first = B.t;
      for (const e of s.enemy) {
        let q = seen.get(e); if (!q || e.age < q.age) { q = { t0: B.t, age: e.age, done: false }; seen.set(e, q); }
        q.age = e.age;
        if (q.done || e.w !== 1 || e.fake || e.grace > 0 || e.guard) continue;
        if (Math.hypot(e.p.x - P.x, e.p.y - P.y, e.p.z - P.z) < e.r + 0.49 + 2) { q.done = true; w.minWarn = Math.min(w.minWarn, B.t - q.t0); }
      }
      return inner(s, i);
    };
  }
  const r = K.playDuel('normal', row === 'idle' ? bot : K.ribbonBot(bot), { gate, chart, bells: FLIERS[row] ? gate.bells.slice() : [] }); // [play 8] every bot rides the ribbon in 循音: (c) is judged for a player who rides
  r.watch = w; return r;
}
const broke = (g) => g.grade === 'break' || g.grade === 'harmony';
const fmt = (x) => (x === Infinity ? '∞' : x.toFixed(2));
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('    ✗ ' + msg); } };

const t00 = performance.now();
for (const keeper of Object.keys(KEEPERS)) {
  if (ONLY && keeper !== ONLY) continue;
  const charts = FULL ? [...K.charts(keeper), ['practice-120', K.chartOf('practice-120')]] : K.charts(keeper).slice(0, 1); // [play 8] + practice-120
  for (const [cname, ch] of charts) {
    console.log(`  ${keeper} · ${cname} (${ch.bpm} BPM, ${ch.dur.toFixed(0)} s):`);
    const R = {};
    for (const row of ['dodge', 'rhythm', 'flight', 'allin', 'masher', 'idle', 'blind']) {
      R[row] = run(keeper, ch, row, row === 'dodge');
      console.log('    ' + K.line(row, R[row]));
    }
    R.aware = keeper === 'jingwei' ? R.flight : R.dodge;
    const d = R.dodge, rh = R.rhythm, a = R.aware, bl = R.blind;
    // (a) the dodge-only bot passes every song with ≤ 1 hit
    check(d.end === 'win' && d.hits <= 1, `(a) dodge-only: ${d.end}, ${d.hits} hits`);
    // (b) the rhythm bot breaks every song, sooner than plain fire
    rh.songs.forEach((g, j) => { const q = d.songs[j]; check(broke(g) && (!q || !broke(q) || g.time < q.time), `(b) song ${j + 1}: rhythm ${g.grade} at ${g.time.toFixed(0)} s, plain ${q ? q.grade + ' ' + q.time.toFixed(0) : '–'}`); });
    // (c) the rule matters: knowing the answer gives ≥ 1.3× the damage rate, or half the hits
    const cr = KEEPERS[keeper].c === 'hits' ? `hits ${a.hits} vs ${bl.hits}${bl.falls ? ' (fell)' : ''}` : `dps ${a.dps.toFixed(1)} vs ${bl.dps.toFixed(1)} (×${(a.dps / Math.max(0.1, bl.dps)).toFixed(2)})`;
    check(KEEPERS[keeper].c === 'hits' ? bl.hits >= 2 && a.hits * 2 <= bl.hits : a.dps >= 1.3 * bl.dps, '(c) ' + cr);
    // (d) idle falls (target 25–50 s; tolerance 12–60 s on the dense practice charts)
    const fell = R.idle.fellAt;
    check(fell !== null && fell >= 12 && fell <= 60, `(d) idle fell at ${fell}`);
    // (e) first bullets ≥ 3 s, heavy ones visible ≥ 0.6 s before they pass within 2 m of her
    check(d.watch.first >= 3 && d.watch.minWarn >= 0.6, `(e) first ${fmt(d.watch.first)} s, heavy warning ≥ ${fmt(d.watch.minWarn)} s`);
    console.log(`    → (c) ${cr} · (d) idle ${fell === null ? 'survived' : 'fell at ' + fell.toFixed(1) + ' s'}${fell >= 25 && fell <= 50 ? '' : ' (target 25–50)'} · (e) first ${fmt(d.watch.first)} s, heavy warning ≥ ${fmt(d.watch.minWarn)} s`);
  }
  // (f) a duel step at the bullet cap (her rule's stage full) ≤ 0.6 ms (median of 120; shared machine: assert ≤ 1.5)
  {
    const gate = K.gateOf(keeper), s = S.create('normal'), A = gate.arena;
    s.p.pos = M.v(A.x, A.y + 30, A.z - 32); S.startDuel(s, gate, { chart: K.chartOf('practice-120') }); D.selectSong(s, 2, 2);
    const bot = KEEPERS[keeper].dodge();
    for (let i = 0; i < 480 && s.phase === 'fight'; i++) { S.step(s, bot(s, i)); s.events.length = 0; }
    const kinds = { zhinu: ['silk', 'shuttle'], huxian: ['foxfire', 'foxlantern'], jingwei: ['feather', 'stone'] }[keeper];
    const fill = () => { let k = 0; while (s.enemy.length < D.DUEL.cap) { const a = k * 2.399, y = (k % 13) / 13 - 0.5; D.spawnAt(s, kinds[k & 1], s.boss.pos.x, s.boss.pos.y, s.boss.pos.z, Math.cos(a), y, Math.sin(a), 6 + (k % 7), null); k++; } };
    const ts = [];
    for (let i = 0; i < 120 && s.phase === 'fight'; i++) { fill(); s.p.inv = 9; s.p.hp = 5; const t0 = performance.now(); S.step(s, { focus: true, shoot: true }); ts.push(performance.now() - t0); s.events.length = 0; }
    ts.sort((x, y) => x - y);
    const med = ts[ts.length >> 1], Dd = s.duel; let nl = 0, nb = 0; if (Dd) { for (let i = 0; i < Dd.nl; i++) nl += Dd.links[i].on ? 1 : 0; for (let i = 0; i < Dd.nb; i++) nb += Dd.bodies[i].on ? 1 : 0; }
    console.log(`  ${keeper} · (f) step at the cap (${s.enemy.length} bullets, ${nb} bodies, ${nl} threads): median ${med.toFixed(3)} ms`);
    check(med <= 1.5 * (process.env.WB_SLOW ? 3 : 1), `(f) median ${med.toFixed(3)} ms`);
  }
  // (g) same inputs → same duel (twice in one process: no state kept across duels)
  {
    const ch = K.chartOf('practice-120'), sig = () => { const r = run(keeper, ch, 'allin'); const p = r.state.p.pos; return [r.dmg.toFixed(4), r.hits, p.x.toFixed(4), p.y.toFixed(4), p.z.toFixed(4)].join(','); };
    const a = sig(), b = sig();
    console.log(`  ${keeper} · (g) determinism: ${a === b ? 'same' : 'DIFFERENT ' + a + ' / ' + b}`);
    check(a === b, '(g) determinism');
  }
}
// [play 8] (h) the teeth of 狐仙's rule: rhythm that reads who is true vs the same bot that does not
if (!ONLY || ONLY === 'huxian') for (const r of K.teeth('huxian', FULL ? ['huxian', 'practice-90', 'practice-120', 'practice-150'] : ['huxian'])) {
  console.log(`  huxian · ${r.chart}: the true one ×${r.gain.toFixed(2)} (three starts: ${r.dps[0].toFixed(1)} vs ${r.dps[1].toFixed(1)} dps, worst ×${r.worst.toFixed(2)}) · told after ${r.tell.toFixed(1)} s · hits ${r.hits}, unseen ${r.unseen}`);
  check(r.gain >= 1.3, `(h) huxian ${r.chart} ×${r.gain.toFixed(2)}`); check(r.tell <= 20, `(h) told after ${r.tell} s`); check(r.unseen === 0, `(h) ${r.unseen} hits by a bullet seen < 0.45 s`);
}
// the payoff events fire once per move, the rule's own events are there
{
  const count = (keeper, row, pre) => {
    const gate = K.gateOf(keeper), bot = KEEPERS[keeper][row](), ev = {};
    const wrap = (s, i) => { if (!s.events.hooked) { s.events.hooked = 1; s.events.push = function (e) { if (e.startsWith(pre)) ev[e.split(':')[0] + ':' + e.split(':')[1]] = (ev[e.split(':')[0] + ':' + e.split(':')[1]] || 0) + 1; return Array.prototype.push.call(this, e); }; } return bot(s, i); };
    K.playDuel('normal', wrap, { gate, chart: K.chartOf('practice-120'), bells: gate.bells.slice(), seconds: 120 });
    return ev;
  };
  for (const [k, pre] of [['zhinu', 'payoff'], ['huxian', 'payoff'], ['jingwei', 'payoff']]) {
    if (ONLY && k !== ONLY) continue;
    const ev = count(k, 'allin', pre); console.log(`  ${k} · payoff events (allin, 120 s): ${JSON.stringify(ev)}`);
    check((ev['payoff:' + k] || 0) >= 1, `payoff:${k} fired`);
  }
}
console.log(`  duelsB: ${((performance.now() - t00) / 1000).toFixed(1)} s${FULL ? '' : ' — all three charts: DUEL_FULL=1 node tests/duels-duelsB.test.cjs [keeper]'}`);
assert.equal(fails, 0, fails + ' checks failed');
