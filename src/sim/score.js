/* WB.score (simulation half) — playing a song well: offers and answers, chain, points, ranks, the review of a run, the best run's
   curve, levels, what opens a tier. Contract and numbers: docs/api/score.md. Owner: score. The screen half: src/ui/score.js.
   `WB.score` exists already (src/music/score.js: compile, parse …): this file ADDS to it.
   An OFFER = a grid point (beat; + half on hard; + quarter on wild; the notes themselves in free music) at which something of hers
   reaches the traveller, known for the whole piece from a dry walk of the performer (WB.perform.survey). An ANSWER = an on-beat act
   inside the window: strike 妙 1 / 准 0.6 · skim, loop, dash, bell, fold on the beat 1 · a light bullet of that offer shot down or
   pushed aside by the wind 0.3 (it holds the chain, it does not feed it). Pure, deterministic; a step allocates nothing. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const C = WB.chart, I = WB.sim._, P = WB.perform;
const { emit } = I;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ------------------------------------------------------------------ numbers (tables: docs/api/score.md)
const TIERS = [{ id: 'easy', ch: '缓' }, { id: 'normal', ch: '平' }, { id: 'hard', ch: '急' }, { id: 'wild', ch: '狂' }];
const RANKS = [{ id: 'yi', ch: '逸', min: 980000, clean: true }, { id: 'shen', ch: '神', min: 940000 }, { id: 'jing', ch: '精', min: 860000 }, { id: 'neng', ch: '能', min: 720000 }, { id: 'xi', ch: '习', min: 0 }];
const SC = {
  answer: 700000, chain: 200000, heart: 100000, hit: 0.2,  // points: answered · chain · untouched (each hit takes a fifth of it)
  miao: 1, zhun: 0.6, act: 1, held: 0.3,                   // what one answer is worth
  // a phrase = 8 offers in a row; a share a of it answered gives 1 − (1 − a)²: one missed beat in a phrase costs almost nothing, half a phrase a quarter
  phrase: 8,
  heat: 8,                                                 // the chain pays in full from the 8th answer in a row; a miss halves that, it does not empty it
  close: 0.05,                                             // s after the window before an offer counts as missed (a press is stamped with its own time)
  grid: { easy: 1, normal: 1, hard: 2, wild: 4 },          // offers per beat at most
  gap: { easy: 0.3, normal: 0.3, hard: 0.2, wild: 0.2 },   // s between two offers at least (beats first, then halves, then quarters)
  pair: { wild: 0.1 },                                     // on wild two may stand as close as this, as a pair with room on both sides (嗒嗒)
  freeGap: { easy: 0.5, normal: 0.42, hard: 0.26, wild: 0.18 },
  winGap: 0.36,                                            // fast streams: the 准 window ≤ this share of the gap to the next offer (妙 the same share of 准 as ever)
  settle: 16, extra: 3 * 256, encMax: 3, encLead: 2 /* bars: the way to the ribbon, its notes missed there cost nothing */,                   // offers before the first rank is said · room for the encores' notes · weight of one note at most
};
const NS = 64;

// ------------------------------------------------------------------ what a piece offers (memoised per chart, keeper and tier)
const memo = new WeakMap(), NONE = { t: new Float64Array(0), song: new Uint8Array(0), gap: new Float32Array(0), own: new Uint8Array(0), heavy: new Uint8Array(0), m: 0, arr: [], per: 0, peak: 0 };
const known = (x) => (SC.grid[x] ? x : 'normal');
/** {t[], song[], gap[], own[], heavy[], m, arr: arrivals' times, per: arrivals per s, peak: the busiest 8 s}. K: the keeper as this duel has her (tide). */
function offers(chart, keeper, tier, K) {
  if (!chart || !chart.beats || !WB.duel || !WB.duel.keepers || !WB.duel.keepers[keeper]) return NONE;
  tier = known(tier); const K0 = WB.duel.keepers[keeper]; if (!K) K = K0;
  let m = memo.get(chart); if (!m) { m = {}; memo.set(chart, m); }
  const key = keeper + '|' + tier + (K === K0 ? '' : '|tide'); if (m[key]) return m[key];
  const L = P.survey(chart, K, tier), sub = SC.grid[tier], cur = {}, seen = new Map(), arr = [];
  for (let i = 0; i < L.length; i += 4) {
    const at = L[i], a = C.at(chart, at, cur); arr.push(at);
    const j = chart.free ? 0 : Math.round(a.ph * sub - 0.01), t = chart.free ? at : a.i + 1 < chart.beats.length || a.i >= 0 ? at - a.ph * a.len + (j < 0 ? 0 : j) * a.len / sub : at;
    const lvl = chart.free ? 0 : (j % sub === 0 ? 0 : (j * 2) % sub === 0 ? 1 : 2), k = Math.round(t * 200);
    const o = seen.get(k) || seen.get(k - 1) || seen.get(k + 1); if (o) { o.heavy |= L[i + 1]; o.own &= L[i + 3]; o.lvl = Math.min(o.lvl, lvl); continue; }
    seen.set(k, { t, lvl, heavy: L[i + 1], own: L[i + 3], on: false });
  }
  const all = [...seen.values()].sort((x, y) => x.t - y.t), gap = (chart.free ? SC.freeGap : SC.gap)[tier], pair = chart.free ? 0 : SC.pair[tier] || 0, out = [];
  for (let lvl = 0; lvl < 3; lvl++) for (let i = 0; i < all.length; i++) { // beats first, then the halves and quarters that leave room
    const o = all[i]; if (o.lvl !== lvl) continue; let c = 0, q = null;
    for (let k = i - 1; k >= 0 && o.t - all[k].t < gap - 1e-3; k--) if (all[k].on) { c++; q = all[k]; }
    for (let k = i + 1; k < all.length && all[k].t - o.t < gap - 1e-3; k++) if (all[k].on) { c++; q = all[k]; }
    o.on = !c || (c === 1 && pair > 0 && !q.two && Math.abs(q.t - o.t) >= pair - 1e-3); if (o.on && c) { o.two = q.two = true; }
  }
  for (const o of all) if (o.on) out.push(o);
  arr.sort((x, y) => x - y); let na = 0; for (let i = 0; i < arr.length; i++) if (!i || arr[i] - arr[i - 1] > 0.02) arr[na++] = arr[i]; arr.length = na;
  let peak = 0; for (let i = 0, k = 0; i < na; i++) { while (arr[i] - arr[k] > 8) k++; peak = Math.max(peak, (i - k + 1) / 8); }
  const n = out.length, R = { t: new Float64Array(n), song: new Uint8Array(n), gap: new Float32Array(n), own: new Uint8Array(n), heavy: new Uint8Array(n), m: n, arr, per: na / Math.max(1, chart.dur), peak };
  for (let i = 0; i < n; i++) { const o = out[i]; R.t[i] = o.t; R.song[i] = C.songAt(chart, o.t); R.own[i] = o.own ? 1 : 0; R.heavy[i] = o.heavy ? 1 : 0; R.gap[i] = Math.min(i ? o.t - out[i - 1].t : 9, i + 1 < n ? out[i + 1].t - o.t : 9); }
  return (m[key] = R);
}
/** {n 1–15, per, peak, bpm}: how much reaches the traveller, how fast the hands must answer, and the tempo. Monotone in the tier. */
const LV = { a: -4.3, k: 2.7, ans: 1, per: 0.35, peak: 0.12, bpm: 0.005, tier: { easy: -1.4, normal: 0, hard: 0.4, wild: 1.4 },
  rule: { xianyue: -2.5, fengbo: 0.3, tiye: 0.7, houyi: 1, change: 1.2, zhinu: 0.9, huxian: 0.8, jingwei: 1 } }; // what her own rule asks on top (弦月 has none but the beat; set by how the person-like bot fared: docs/api/score.md)
function levelRaw(chart, keeper, tier) { const o = offers(chart, keeper, tier); return LV.a + LV.k * (LV.ans * o.m / Math.max(1, chart.dur) + LV.per * o.per + LV.peak * o.peak + LV.bpm * ((chart.bpm || 100) - 80)) + LV.tier[known(tier)] + (LV.rule[keeper] || 0); }
function level(chart, keeper, tier) {
  if (!chart) return { n: 1, per: 0, peak: 0, bpm: 0 };
  tier = known(tier); let n = 0;
  for (const q of TIERS) { n = clamp(Math.round(levelRaw(chart, keeper, q.id)), n ? n + 1 : 1, 15); if (q.id === tier) break; }
  const o = offers(chart, keeper, tier); return { n, per: o.per, peak: o.peak, bpm: chart.bpm || 0 };
}
/** Arrivals per second in each n-th of the piece. */
function density(chart, keeper, tier, n = 96) {
  const o = offers(chart, keeper, tier), out = new Array(n).fill(0), w = Math.max(1e-6, chart.dur / n);
  for (const t of o.arr) out[clamp(Math.floor(t / w), 0, n - 1)] += 1 / w;
  return out;
}

// ------------------------------------------------------------------ what opens a tier
const cut = (track) => String(track).slice(0, 80);
const keyOf = (track, keeper, tier) => cut(track) + '|' + keeper + '|' + tier;
const passed = (r) => !!(r && Array.isArray(r.grades) && r.grades[2]);
const OVER = { neng: 1, jing: 2, shen: 3, yi: 4 };
/** true, or {need: text key, args?}. hard: this piece passed with this keeper on normal or better (or 能 and up on normal, three pieces
    anywhere). wild: a 和 on it (normal or hard), or the last keeper's duet played to its end. easy and normal are always open. */
function open(records, track, keeper, tier) {
  if (tier === 'easy' || tier === 'normal') return true;
  const R = records || {}, a = R[keyOf(track, keeper, 'normal')], b = R[keyOf(track, keeper, 'hard')], c = R[keyOf(track, keeper, 'wild')];
  if (c && passed(c)) return true;
  if (tier === 'hard') {
    if (passed(a) || passed(b)) return true;
    let n = 0; for (const k in R) if (/\|(normal|hard|wild)$/.test(k) && R[k].score && OVER[R[k].score.rank]) n++;
    return n >= 3 ? true : { need: 'door.need.hard' };
  }
  const he = (r) => !!(r && Array.isArray(r.grades) && r.grades.indexOf('harmony') >= 0);
  if (he(a) || he(b)) return true;
  for (const k in R) if (/\|change\|/.test(k) && passed(R[k])) return true;
  return { need: 'door.need.wild' };
}

// ------------------------------------------------------------------ the curve in a save: 64 values, two base-36 digits each
function pack(curve) { let s = ''; for (let i = 0; i < NS; i++) { const v = clamp(Math.round(curve[i] / 1e6 * 1295), 0, 1295).toString(36); s += v.length < 2 ? '0' + v : v; } return s; }
function unpack(str) { if (typeof str !== 'string' || str.length !== NS * 2 || !/^[0-9a-z]+$/.test(str)) return null; const o = new Array(NS); for (let i = 0; i < NS; i++) o[i] = parseInt(str.substr(i * 2, 2), 36) / 1295 * 1e6; return o; }
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
function packShare(a) { let s = ''; for (let i = 0; i < NS; i++) s += a[i] < 0 ? '-' : B36[clamp(Math.round(a[i] * 35), 0, 35)]; return s; }
function unpackShare(str) { if (typeof str !== 'string' || str.length !== NS || !/^[0-9a-z-]+$/.test(str)) return null; const o = new Array(NS); for (let i = 0; i < NS; i++) o[i] = str[i] === '-' ? -1 : B36.indexOf(str[i]) / 35; return o; }
/** A saved best run, checked field by field (WB.sim restoreRecords); null when there is none. */
function sound(q) {
  if (!q || typeof q !== 'object' || !(q.pts >= 0)) return null;
  const c = unpack(q.curve); if (!c) return null;
  return { pts: clamp(Math.round(+q.pts), 0, 1e6), rank: rankOf(+q.pts, !!q.full), chain: Math.max(0, q.chain | 0), full: !!q.full, flawless: !!q.flawless, curve: q.curve, share: unpackShare(q.share) ? q.share : undefined };
}
function rankOf(pts, clean) { for (let i = 0; i < RANKS.length; i++) if (pts >= RANKS[i].min && (!RANKS[i].clean || clean)) return RANKS[i].id; return 'xi'; }
const rankN = (id) => { for (let i = 0; i < RANKS.length; i++) if (RANKS[i].id === id) return RANKS.length - 1 - i; return 0; };

// ------------------------------------------------------------------ one run
const evRank = {}, evChain = {}, evLost = {};
for (const r of RANKS) evRank[r.id] = 'score.rank:' + r.id;
const chainEv = (n) => evChain[n] || (evChain[n] = 'chain:' + n), lostEv = (n) => evLost[n] || (evLost[n] = 'chain.lost:' + n);
const isStep = (n) => n === 25 || n === 50 || (n >= 100 && n % 100 === 0);
/** Counts of what she did, for the three requests: [whole duel, movement 1, 2, 3] of each. */
const FACT = ['bump', 'dull', 'laugh', 'found', 'fog', 'close', 'bomb', 'fold', 'loop', 'bind', 'skim', 'body', 'ring', 'shot', 'glance', 'cancel', 'shatter', 'payoff', 'onbeat', 'hit', 'fake', 'miao', 'zhun', 'san', 'dash', 'plough', 'graze', 'clone', 'link', 'gust', 'crystal', 'train', 'sun', 'seal', 'line', 'wind', 'answer'];
const FI = {}; FACT.forEach((k, i) => { FI[k] = i * 4; });
/** A run begins (WB.duel.startDuel, after the movement is set). from = song time it starts at. */
function begin(s, from) {
  const D = s.duel, ch = D.chart, tier = known(s.mode), o = offers(ch, D.id, tier, D.K), n = o.m, cap = n + SC.extra, prac = D.practice === null || D.practice === undefined ? -1 : D.practice;
  const best = !D.twist && !D.from && prac < 0 && s.records ? (s.records[keyOf(D.track, D.id, s.mode)] || {}).score : null;
  const sc = s.score = {
    pts: 0, pace: 0, acc: 0, chain: 0, chainBest: 0, answered: 0, offered: 0, hurt: 0, full: true, flawless: true, rank: 'xi', delta: null,
    curve: new Float32Array(NS), off: new Int16Array(256), n: 0, tier, level: level(ch, D.id, tier).n, practice: prac < 0 ? null : prac, twist: D.twist || null,
    best: best ? unpack(best.curve) : null, bestShare: best ? unpackShare(best.share) : null, bestPts: best ? best.pts : 0,
    // offers: time, weight, value (−1 open), movement, gap to the nearest neighbour, came (something of it left her hand), held (a light bullet of it stopped), own (thrown by the rule's own queue)
    t: new Float64Array(cap), w: new Float32Array(cap), v: new Float32Array(cap).fill(-1), song: new Uint8Array(cap), gap: new Float32Array(cap), came: new Uint8Array(cap), held: new Uint8Array(cap), own: new Uint8Array(cap),
    m: 0, i: 0, N: 0, fine: tier === 'hard' || tier === 'wild' || !!ch.free, brk: new Uint8Array(3), enc: null, encI: 0, encW: 0, encFree: 0, pm: 0,
    // sums: per movement, answered-phrase points F, heat H, weight judged J, weight planned Nm · the phrase being played
    F: new Float64Array(3), H: new Float64Array(3), J: new Float64Array(3), A: new Float64Array(3), Nm: new Float64Array(3), hitM: new Uint8Array(3), okM: new Uint8Array(3).fill(1), pw: 0, pa: 0, pj: 0, heat: 0,
    // the 64 slices of the piece: weight offered, value, error sum and count, missed, hits
    sw: new Float32Array(NS), sv: new Float32Array(NS), se: new Float32Array(NS), sn: new Uint16Array(NS), sm: new Uint16Array(NS), sh: new Uint8Array(NS),
    hist: new Uint16Array(41), en: 0, es: 0, e2: 0, early: 0, late: 0, on: 0,
    top: -1, said: false, ahead: false, ev: 0, fact: new Int32Array(FACT.length * 4), lit: new Float64Array(12), pmax: new Int32Array(4), pmin: new Int32Array(4).fill(1e9), inst: 0, iced: 0, icedMax: 0,
  };
  const j0 = prac >= 0 ? prac : 0, t0 = from > 0 ? from : 0;
  for (let i = 0; i < n; i++) { const j = o.song[i]; if (o.t[i] < t0 + 0.3 || (prac >= 0 && j !== j0)) continue; const k = sc.m++; sc.t[k] = o.t[i]; sc.w[k] = 1; sc.song[k] = j; sc.gap[k] = o.gap[i]; sc.own[k] = o.own[i]; sc.Nm[j]++; sc.N++; }
  sc.ev = s.events.length;
  return sc;
}
/** Drop every offer that has not been judged of movement j (she broke: her song goes on without bullets) → the weight dropped. */
function dropRest(sc, j, t) { let w = 0; for (let i = sc.i; i < sc.m; i++) if (sc.v[i] < 0 && sc.song[i] === j && sc.t[i] > t) { w += sc.w[i]; sc.v[i] = 9; } sc.N -= w; sc.Nm[j] -= w; return w; }
/** The offers before song time t have not been (the lesson ran meanwhile). */
function skipTo(s, t) { const sc = s.score; if (!sc) return; for (let i = sc.i; i < sc.m; i++) if (sc.v[i] < 0 && sc.t[i] < t) { sc.N -= sc.w[i]; sc.Nm[sc.song[i]] -= sc.w[i]; sc.v[i] = 9; } }
const slot = (sc, s, t) => { const k = Math.floor(t / s.duel.chart.dur * NS); return k < 0 ? 0 : k > NS - 1 ? NS - 1 : k; };
const curveOf = (a) => 1 - (1 - a) * (1 - a);
function flush(sc, j) { if (sc.pj > 0) { sc.F[j] += sc.pj * curveOf(sc.pa / sc.pj); sc.pj = 0; sc.pa = 0; sc.pw = 0; } }
/** One offer judged: value v of weight w in movement j at song time t. kind 2 answered · 1 held · 0 missed */
function judge(s, sc, j, t, w, v, kind) {
  if (sc.pw && sc.pj && sc.pm !== j) flush(sc, sc.pm); sc.pm = j;
  sc.offered++; sc.J[j] += w; sc.A[j] += v * w; sc.pw++; sc.pj += w; sc.pa += v * w;
  if (sc.pw >= SC.phrase) flush(sc, j);
  const k = slot(sc, s, t); sc.sw[k] += w; sc.sv[k] += v * w;
  if (kind === 2) {
    sc.answered++; sc.chain++; if (sc.chain > sc.chainBest) sc.chainBest = sc.chain; if (sc.heat < SC.heat) sc.heat++;
    sc.H[j] += w * sc.heat / SC.heat; if (v < 1) sc.flawless = false;
    if (isStep(sc.chain)) emit(s, chainEv(sc.chain));
  } else {
    sc.flawless = false; sc.full = false; sc.okM[j] = 0;
    if (kind === 1) sc.H[j] += w * SC.held * sc.heat / SC.heat;
    else { if (sc.chain >= 25) emit(s, lostEv(sc.chain)); sc.chain = 0; sc.heat >>= 1; sc.sm[k]++; }
  }
}
function close(s, sc, i) { // an offer whose window has gone by
  if (sc.v[i] >= 0) return;
  if (sc.held[i]) { sc.v[i] = SC.held; judge(s, sc, sc.song[i], sc.t[i], sc.w[i], SC.held, 1); return; }
  if (!sc.came[i] && !sc.own[i]) { sc.v[i] = 9; sc.N -= sc.w[i]; sc.Nm[sc.song[i]] -= sc.w[i]; return; } // nothing of it left her hand: it costs nothing
  sc.v[i] = 0; judge(s, sc, sc.song[i], sc.t[i], sc.w[i], 0, 0);
}
/** Index of the open offer nearest to song time t within tol s, else −1. */
function near(sc, t, tol) {
  let b = -1, bd = tol;
  for (let i = sc.i; i < sc.m; i++) { const d = sc.t[i] - t; if (d > tol) break; if (sc.v[i] < 0 && Math.abs(d) <= bd) { bd = Math.abs(d); b = i; } }
  return b;
}
function answer(s, sc, i, v) { // the ones before it were passed over
  for (let k = sc.i; k < i; k++) if (sc.v[k] < 0 && sc.t[k] < sc.t[i] - 1e-6) close(s, sc, k);
  sc.v[i] = v; judge(s, sc, sc.song[i], sc.t[i], sc.w[i], v, 2);
}
/** The judge's grid on hard and wild and in free music (WB.beat.errorAt): the signed distance (s) from t to the nearest offer, its gap in sc.g. */
function errorTo(s, t) {
  const sc = s.score; if (!sc || !sc.fine) return 9;
  let bd = 9, e = 9, g = 9; for (let i = Math.max(0, sc.i - 2); i < sc.m; i++) { const d = t - sc.t[i]; if (d < -0.3) break; if (sc.v[i] === 9) continue; if (Math.abs(d) < bd) { bd = Math.abs(d); e = d; g = sc.gap[i]; } }
  sc.g = g; return e;
}
/** A press was judged (WB.beat.strike): kind, signed error e (s), its grid point g (song time). */
function strike(s, kind, e, g) {
  const sc = s.score; if (!sc || s.phase !== 'fight') return;
  const ms = Math.round(e * 1000), ae = Math.abs(ms);
  if (ae <= 205) { sc.off[sc.n++ & 255] = ms; sc.hist[clamp(Math.round(ms / 10) + 20, 0, 40)]++; const k = slot(sc, s, s.beat.t); sc.se[k] += ms; sc.sn[k]++; sc.en++; sc.es += ms; sc.e2 += ms * ms; if (kind === 'miao') sc.on++; else if (ms < 0) sc.early++; else sc.late++; }
  if (kind === 'san' || (s.duel.enc && s.duel.enc.on)) return;
  const i = near(sc, g, 0.03); if (i >= 0) answer(s, sc, i, kind === 'miao' ? SC.miao : SC.zhun);
}
/** Any other act on the beat (WB.beat.act): skim, loop, dash, bell, fold. */
function act(s) {
  const sc = s.score; if (!sc || s.phase !== 'fight' || (s.duel.enc && s.duel.enc.on)) return;
  const i = near(sc, s.beat.t, 0.11); if (i >= 0) answer(s, sc, i, SC.act);
}
/** Something of hers left her hand for song time `at` (WB.perform.fire). */
function came(s, at) { const sc = s.score; if (!sc) return; const i = nearAny(sc, at); if (i >= 0) sc.came[i] = 1; }
/** A light bullet meant for song time `at` was shot down or pushed aside by the wind. */
function held(s, at) { const sc = s.score; if (!sc || !(at > 0)) return; const i = nearAny(sc, at); if (i >= 0) sc.held[i] = 1; }
function nearAny(sc, t) { let b = -1, bd = 9; for (let i = Math.max(0, sc.i - 1); i < sc.m; i++) { const d = sc.t[i] - t; if (d > bd) break; if (Math.abs(d) < bd) { bd = Math.abs(d); b = i; } } return b >= 0 && bd <= Math.max(0.13, sc.gap[b] < 9 ? sc.gap[b] * 0.51 : 0.13) ? b : -1; }

/** Once per duel step, after everything else moved. */
function step(s, dt) {
  const sc = s.score, D = s.duel; if (!sc || !D) return;
  const t = s.beat.t, j = D.song, E = D.enc;
  tally(s, sc, dt);
  if (D.hits !== sc.hurt) { const h = D.hits - sc.hurt; sc.hurt = D.hits; sc.hitM[j] += h; sc.sh[slot(sc, s, t)] += h; }
  if (D.state === 'afterglow' && !sc.brk[j]) { // she broke: what was still to come of this movement is worth as much again in the notes of 循音
    sc.brk[j] = 1; const w = dropRest(sc, j, t);
    if (E && E.on && E.n > 0) { sc.enc = E; sc.encI = 0; sc.encFree = t + SC.encLead * D.chart.meter * s.beat.len; sc.encW = Math.min(SC.encMax, w / E.n); sc.N += sc.encW * E.n; sc.Nm[j] += sc.encW * E.n; }
  }
  if (sc.enc) { // the notes of the ribbon, in their order
    const Q = sc.enc; while (sc.encI < Q.n && Q.res[sc.encI] !== 0) { const r = Q.res[sc.encI], v = r === 1 ? SC.miao : r === 2 ? SC.zhun : r === 3 ? SC.held : 0; if (v === 0 && Q.pts[sc.encI * 4 + 3] < sc.encFree) { sc.N -= sc.encW; sc.Nm[j] -= sc.encW; sc.encI++; continue; } judge(s, sc, j, Q.pts[sc.encI * 4 + 3], sc.encW, v, r === 1 || r === 2 ? 2 : r === 3 ? 1 : 0); sc.encI++; }
    if (!Q.on) { const w = (Q.n - sc.encI) * sc.encW; sc.N -= w; sc.Nm[j] -= w; sc.enc = null; }
  }
  while (sc.i < sc.m && (sc.v[sc.i] >= 0 || sc.t[sc.i] + 0.11 + SC.close <= t)) { close(s, sc, sc.i); sc.i++; }
  sum(s, sc, t);
}
function sum(s, sc, t) {
  let F = sc.F[0] + sc.F[1] + sc.F[2], H = sc.H[0] + sc.H[1] + sc.H[2], J = sc.J[0] + sc.J[1] + sc.J[2], A = sc.A[0] + sc.A[1] + sc.A[2];
  const N = Math.max(1, sc.N), part = sc.pj > 0 ? sc.pj * curveOf(sc.pa / sc.pj) : 0; // pace: the phrase as it stands
  const live = sc.pj > 0 ? Math.max(sc.pj, SC.phrase * sc.pj / sc.pw) : 0, now = live > 0 ? live * curveOf(sc.pa / live) : 0; // pts: the rest of the phrase still to come
  const heart = SC.heart * Math.max(0, 1 - SC.hit * sc.hurt) * Math.min(1, 2 * A / Math.max(1, J)), full = (n) => Math.max(1, n - (SC.heat - 1) / 2); // the first seven answers of a run warm it up: a run without a miss is worth the whole
  sc.acc = J > 0 ? A / J : 0;
  sc.pts = SC.answer * Math.min(1, (F + now) / N) + SC.chain * Math.min(1, H / full(N)) + heart * Math.min(1, J / N);
  sc.pace = J > 0 ? SC.answer * Math.min(1, (F + part) / J) + SC.chain * Math.min(1, H / full(J)) + heart : 0;
  if (sc.offered >= SC.settle) {
    sc.rank = rankOf(sc.pace, sc.full); const r = rankN(sc.rank);
    if (sc.top < 0) sc.top = r; else if (r > sc.top) { sc.top = r; emit(s, evRank[sc.rank]); }
  } else sc.rank = rankOf(sc.pace, sc.full);
  const dur = s.duel.chart.dur, k = slot(sc, s, t); sc.curve[k] = sc.pts;
  if (sc.best && t > 0) { const x = t / dur * NS - 1, a = Math.floor(x), f = x - a, B = sc.best, lo = a < 0 ? 0 : B[Math.min(NS - 1, a)], hi = B[Math.min(NS - 1, Math.max(0, a + 1))]; sc.delta = Math.round(sc.pts - (lo + (hi - lo) * f)); if (!sc.ahead && t > dur / 3 && sc.delta > 0) { sc.ahead = true; emit(s, 'score.best'); } }
}
/** What happened since the last step, for the three requests (reads the events, touches nothing). */
const TWO = { 'skim.body': 'body', 'bell.ring': 'ring', bell: 'ring', 'link.break': 'link', 'duet.dull': 'dull', 'huxian.laugh': 'laugh', 'huxian.found': 'found', 'fog.open': 'fog', 'train.close': 'close' };
function tally(s, sc, dt) {
  const E = s.events, j = s.duel.song + 1, F = sc.fact; let i = sc.ev > E.length ? 0 : sc.ev;
  for (; i < E.length; i++) {
    const e = E[i], c = e.indexOf(':'), id = c < 0 ? e : e.slice(0, c); let k = TWO[id] || id, n = 1;
    if (id === 'strike') k = e.slice(7); else if (id === 'cancel' || id === 'shatter' || id === 'line') n = id === 'line' ? 1 : parseInt(e.slice(c + 1), 10) || 1; else if (id === 'fold.new' || id === 'fold.up') continue;
    const q = FI[k]; if (q === undefined) continue; F[q] += n; F[q + j] += n;
    if (id === 'payoff') { const v = parseInt(e.slice(e.lastIndexOf(':') + 1), 10) || 0; if (v > sc.pmax[0]) sc.pmax[0] = v; if (v > sc.pmax[j]) sc.pmax[j] = v; if (v < sc.pmin[0]) sc.pmin[0] = v; if (v < sc.pmin[j]) sc.pmin[j] = v; }
    else if (id === 'skim.body') { const b = s.duel.bodies[parseInt(e.slice(c + 1), 10) || 0]; if (b && b.tag >= 30 && b.tag < 40) sc.inst |= 1 << (b.tag - 30); } // the instruments of 广寒 carry the tags 30–32
  }
  sc.ev = E.length;
  // time shares: wind gear, slow and locked, near her (per movement: seconds of each)
  { const st = s.duel.st; if (st && st.frost !== undefined) { sc.iced = st.frost >= 5 ? sc.iced + dt : 0; if (sc.iced > sc.icedMax) sc.icedMax = sc.iced; } } // how long her sleeves stayed heavy (青女)
  const p = s.p, L = sc.lit, o = (j - 1) * 4; if (s.duel.state === 'play') { L[o] += dt; if (p.windOn) L[o + 1] += dt; if (p.lock) L[o + 2] += dt; }
}
const fact = (sc, k, j) => sc.fact[FI[k] + (j === undefined ? 0 : j + 1)];

/** The run is over (WB.duel trackEnd, after s.record was made and kept): record.review, and the best run in s.records. */
function finish(s) {
  const sc = s.score, r = s.record, D = s.duel; if (!sc || !r) return null;
  for (; sc.i < sc.m; sc.i++) if (sc.v[sc.i] < 0) { if (sc.t[sc.i] <= s.beat.t + 0.05) close(s, sc, sc.i); else { sc.v[sc.i] = 9; sc.N -= sc.w[sc.i]; sc.Nm[sc.song[sc.i]] -= sc.w[sc.i]; } }
  if (sc.pj > 0) flush(sc, sc.pm);
  sc.N = Math.max(0, sc.J[0] + sc.J[1] + sc.J[2]);
  sum(s, sc, s.beat.t);
  const pts = Math.round(sc.pts), clean = sc.full && sc.offered > 0, rank = rankOf(pts, clean), heart = SC.heart * Math.max(0, 1 - SC.hit * sc.hurt) * Math.min(1, 2 * sc.acc), N = Math.max(1, sc.N);
  // the curve of the card: points earned by the end of each 64th (never falls, ends at pts): answers and chain by where they were won, the untouched share laid evenly under it
  const curve = new Array(NS); { let run = 0, W = 0; const base = pts - heart; let tot = 0; for (let k = 0; k < NS; k++) tot += sc.sv[k]; for (let k = 0; k < NS; k++) { run += sc.sv[k]; W += sc.sw[k]; curve[k] = Math.round(base * (tot > 0 ? run / tot : 0) + heart * Math.min(1, W / N)); } curve[NS - 1] = pts; }
  const share = new Array(NS); for (let k = 0; k < NS; k++) share[k] = sc.sw[k] > 0 ? Math.round(sc.sv[k] / sc.sw[k] * 1000) / 1000 : -1;
  const mean = sc.en ? sc.es / sc.en : 0, sd = sc.en ? Math.sqrt(Math.max(0, sc.e2 / sc.en - mean * mean)) : 0;
  const movements = []; for (let j = 0; j < 3; j++) { if (sc.practice !== null && j !== sc.practice) { movements.push({ pts: 0, rank: 'xi', grade: null }); continue; } const n = Math.max(1, sc.J[j]), mp = sc.J[j] > 0 ? Math.round(SC.answer * Math.min(1, sc.F[j] / n) + SC.chain * Math.min(1, sc.H[j] / Math.max(1, n - (j ? 0 : (SC.heat - 1) / 2))) + SC.heart * Math.max(0, 1 - SC.hit * sc.hitM[j]) * Math.min(1, 2 * sc.A[j] / n)) : 0; movements.push({ pts: mp, rank: rankOf(mp, !!sc.okM[j]), grade: r.grades[j] || null }); }
  const rec = s.records && r.practice === undefined && !r.twist && !r.from ? s.records[keyOf(r.track, r.keeper, r.mode)] : null, was = rec && rec.score ? rec.score : null, isBest = !!rec && (!was || pts > was.pts);
  const rv = { pts, rank, acc: Math.round(sc.acc * 1e4) / 1e4, chain: sc.chainBest, offers: sc.offered, answered: sc.answered, full: clean, flawless: clean && sc.flawless, early: sc.early, late: sc.late, on: sc.on, meanMs: Math.round(mean * 10) / 10, sdMs: Math.round(sd * 10) / 10, hits: sc.hurt,
    hist: Array.from(sc.hist), curve, best: was ? unpack(was.curve) : null, share, shareBest: was ? unpackShare(was.share) : null, delta: was ? pts - was.pts : null, isBest, movements, dip: dip(s, sc, share), asks: [], tier: sc.tier, level: sc.level, twist: sc.twist, practice: sc.practice };
  r.review = rv;
  if (WB.score.settleAsks) rv.asks = WB.score.settleAsks(s, r, sc); // the three requests (below)
  if (isBest) rec.score = { pts, rank, chain: rv.chain, full: rv.full, flawless: rv.flawless, curve: pack(curve), share: packShare(share) };
  return rv;
}
/** The stretch that fell behind: the weakest 4/64 with enough in it, and why. null when the run was even. */
function dip(s, sc, share) {
  const dur = s.duel.chart.dur, W = 4; let bi = -1, bs = 9, bw = 0;
  for (let k = 0; k + W <= NS; k++) { let w = 0, v = 0; for (let q = k; q < k + W; q++) { w += sc.sw[q]; v += sc.sv[q]; } if (w >= 6 && v / w < bs - 1e-6) { bs = v / w; bi = k; bw = w; } }
  if (bi < 0 || bs > Math.min(0.9, sc.acc - 0.05)) return null;
  let e = 0, n = 0, miss = 0, h = 0, off = 0; for (let q = bi; q < bi + W; q++) { e += sc.se[q]; n += sc.sn[q]; miss += sc.sm[q]; h += sc.sh[q]; }
  const mean = n ? e / n : 0; off = Math.max(0, bw * (1 - bs) - miss); // what was lost by lateness, not by silence
  const why = h > 0 && miss >= 2 && h * 4 >= miss ? 'hurt' : miss >= off || n < 3 || Math.abs(mean) < 12 ? (h > 0 && miss < 2 ? 'hurt' : 'missed') : mean > 0 ? 'late' : 'early';
  const t0 = bi / NS * dur, t1 = (bi + W) / NS * dur;
  return { t0, t1, from: bi, to: bi + W, why, meanMs: Math.round(mean * 10) / 10, song: C.songAt(s.duel.chart, (t0 + t1) / 2), n: miss, hits: h, share: Math.round(bs * 1000) / 1000 };
}

// ------------------------------------------------------------------ 三问: three requests of every keeper
/* Each is about HOW, none needs luck; the words are in src/game/text-score.js (asks.<keeper>.<n>). A check reads the finished record:
   r.did.<fact> = [whole, movement 1, 2, 3] (FACT) · r.pay = {max, min}[4] (the numbers of payoff events) · r.review · r.wind[3] (share of the
   movement in the wind) · r.iced (longest stretch with heavy sleeves, s) · r.inst (bits: instruments of 广寒 rung) · r.okM[3] (no beat missed) */
const any = (a, f) => f(a[1]) || f(a[2]) || f(a[3]), quiet = (r) => r.did.bomb[0] === 0 && r.did.fold[0] === 0;
const whole1 = (r) => r.review.movements.some((m, j) => m.pts > 0 && r.okM[j]); // one tune without a missed beat
const ASKS = {
  xianyue: [quiet, (r) => any(r.did.miao, (n) => n >= 60), (r) => r.did.skim[2] >= 2],
  fengbo: [(r) => r.did.glance[0] <= 15, (r) => r.did.skim[0] >= 5, whole1],
  shangui: [(r) => any(r.did.fog, (n) => n >= 20), (r) => r.did.loop[0] >= 3, (r) => r.did.hit[0] === 0],
  tiye: [(r) => any(r.did.line, (n) => n >= 3), (r) => r.pay.max[0] >= 20, (r) => r.okM[2]],
  qingnu: [(r) => r.iced <= 3 && r.wind.some((w) => w >= 0.3), (r) => r.pay.max[0] >= 3, (r) => r.review.acc >= 0.9],
  houyi: [(r) => r.did.payoff[0] > 0 && r.pay.min[0] === 0, (r) => r.did.hit[0] === 0, (r) => r.review.early <= 8 && r.review.acc >= 0.4], // (a duel really played: an idle or a hammering hand answers nothing)
  change: [(r) => r.did.dull[0] <= 20, (r) => r.inst === 7, (r) => r.did.skim[0] >= 3],
  zhinu: [(r) => r.pay.max[0] >= 5, (r) => r.did.shatter[0] >= 20, (r) => [1, 2, 3].some((j) => r.did.hit[j] === 0 && r.grades[j - 1])],
  huxian: [(r) => r.did.laugh[0] <= 12, (r) => r.did.found[0] >= 3, quiet],
  jingwei: [(r) => r.did.bind[0] >= 4, (r) => r.did.hit[3] === 0, (r) => r.review.chain >= 50],
};
for (const k in ASKS) ASKS[k] = ASKS[k].map((check, i) => ({ id: k + '.' + (i + 1), text: 'asks.' + k + '.' + (i + 1), check, keeper: k, i }));
/** {<keeper>: [bool, bool, bool]} of a running or saved sim, all ten keepers (a view, filled again at every call; the save holds only what was
    answered). Read by the door and the journey. */
const viewC = new WeakMap(), NOASKS = {};
function asks(sim) {
  const a = sim && sim.asks && typeof sim.asks === 'object' ? sim.asks : NOASKS; let v = viewC.get(a); if (!v) { v = {}; for (const k in ASKS) v[k] = [false, false, false]; viewC.set(a, v); }
  for (const k in ASKS) { const q = a[k], w = v[k]; for (let i = 0; i < 3; i++) w[i] = !!(q && q[i] === true); } return v;
}
/** A run of the whole piece is over: what of the three did it answer → record.review.asks; new ones are kept and said (asks:<keeper>:<i>, asks.done:<keeper>). */
function settleAsks(s, r, sc) {
  const L = ASKS[r.keeper]; if (!L) return [];
  const did = {}; FACT.forEach((k, i) => { did[k] = [sc.fact[i * 4], sc.fact[i * 4 + 1], sc.fact[i * 4 + 2], sc.fact[i * 4 + 3]]; });
  const x = Object.assign({}, r, { did, pay: { max: Array.from(sc.pmax), min: Array.from(sc.pmin) }, okM: [0, 1, 2].map((j) => !!sc.okM[j] && sc.J[j] > 0), wind: [0, 1, 2].map((j) => (sc.lit[j * 4] > 5 ? sc.lit[j * 4 + 1] / sc.lit[j * 4] : 0)), iced: sc.icedMax, inst: sc.inst });
  if (!s.asks) s.asks = {}; const st = asks(s)[r.keeper].slice(), had = st[0] && st[1] && st[2], count = sc.practice === null && !(s.duel && s.duel.from > 0), out = [];
  for (let i = 0; i < 3; i++) { let ok = false; try { ok = count && !!L[i].check(x); } catch (e) { ok = false; } const fresh = ok && !st[i]; if (fresh) { st[i] = true; s.asks[r.keeper] = st; emit(s, 'asks:' + r.keeper + ':' + i); } out.push({ i, id: L[i].id, text: L[i].text, new: fresh, done: st[i], now: ok }); }
  if (!had && st[0] && st[1] && st[2]) emit(s, 'asks.done:' + r.keeper);
  r.did = did; return out;
}
function restoreAsks(s, d) { s.asks = {}; if (d && typeof d === 'object') for (const k in ASKS) if (Array.isArray(d[k]) && (d[k][0] === true || d[k][1] === true || d[k][2] === true)) s.asks[k] = [d[k][0] === true, d[k][1] === true, d[k][2] === true]; }

/** Best runs of the wind paths, checked: {<course id>: {rank, t}}. */
function restoreCourses(s, d) { s.courses = {}; if (d && typeof d === 'object') for (const k of Object.keys(d).slice(0, 64)) { const q = d[k]; if (k.length < 60 && q && RANKS.some((r) => r.id === q.rank) && q.t >= 0) s.courses[k] = { rank: q.rank, t: +q.t }; } }

// ------------------------------------------------------------------ 风径: a path of rings is a short tune
/* Every ring has its beat: the moment a rider at full wind passes it who came from the ring before on the smooth line (46 m/s, faster low over
   the ground as in flight). ±90 ms is on the beat. s.courseRun = {id, i (next ring), n, t, due (run time of the next ring's beat), beats, on
   (was the last ring on the beat), err (s), best, rank (once done), left (s it is still shown after the end)}; the rank is the share of rings on
   the beat; best run per path in s.courses {<id>: {rank, t}}. The flight itself (rings in order, wind never lost) is judged in verbs.js. */
const CR = { pulse: 0.55, speed: 46, low: 8, lowH: 4, lowFull: 1.5, win: 0.09, keep: 6, cut: 0.985, marks: [['yi', 1], ['shen', 0.8], ['jing', 0.6], ['neng', 0.35], ['xi', 0]] };
const legsC = new WeakMap(), evPath = new Map();
/** Paths whose straight line runs through stone (the arches, the rim, the lanes): the shortest free line round it, measured once (s per leg). */
const LEGS = { 'wisteria.arches': [0, 2.62, 1.94, 2.59, 2.48, 2.75, 1.55], 'frost.rim': [0, 1.49, 1.56, 0.78, 1.86, 2.29, 0.66, 1.87, 1.72, 1.09, 1.72], 'lanterns.lanes': [0, 0.13, 0.15, 0.13, 0.13, 0.14, 0.32, 0.19, 0.13, 0.13, 0.12, 0.08, 0.6, 0.28, 0.59, 0.92] };
/** Seconds from ring i−1 to ring i for that rider: Float32Array(n), [0] = 0. */
function courseLegs(co) {
  let L = legsC.get(co); if (L) return L; const P = co.pts, n = P.length, W = WB.world; L = new Float32Array(n);
  if (LEGS[co.id] && LEGS[co.id].length === n) { for (let i = 1; i < n; i++) L[i] = LEGS[co.id][i] * CR.cut; legsC.set(co, L); return L; }
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 1; i < n; i++) {
    const a = P[Math.max(0, i - 2)], b = P[i - 1], c = P[i], d = P[Math.min(n - 1, i + 1)]; let x = b.x, y = b.y, z = b.z, T = 0;
    for (let k = 1; k <= 16; k++) {
      const t = k / 16, X = cr(a.x, b.x, c.x, d.x, t), Y = cr(a.y, b.y, c.y, d.y, t), Z = cr(a.z, b.z, c.z, d.z, t), sf = W.surface(X, Z, Y + 0.5), h = Y - Math.max(W.FLOOR_Y, sf ? sf.y : -1e9);
      T += Math.hypot(X - x, Y - y, Z - z) / (CR.speed + CR.low * clamp((CR.lowH - h) / (CR.lowH - CR.lowFull), 0, 1)); x = X; y = Y; z = Z;
    }
    L[i] = T * CR.cut; // she may cut the corner inside the rings
  }
  legsC.set(co, L); return L;
}
function courseStart(s, co) { s.courseRun = { id: co.id, i: 1, n: co.pts.length, t: 0, t0: 0, k: 0, due: courseLegs(co)[1] || 0, beats: 0, on: false, err: 0, best: (s.courses && s.courses[co.id]) || null, rank: null, left: 0 }; }
/** Ring i threaded at run time t. */
function courseRing(s, co, i, t) { const r = s.courseRun, L = courseLegs(co); if (!r || r.id !== co.id) return; r.err = t - r.t0 - L[i]; r.on = Math.abs(r.err) <= CR.win; if (r.on) r.beats++; r.t0 = r.t = t; r.k = 0; r.i = i + 1; r.due = t + (L[i + 1] || 0); }
function courseEnd(s, co) {
  const r = s.courseRun; if (!r || r.id !== co.id) return; const share = r.beats / Math.max(1, r.n - 1), rank = CR.marks.find((m) => share >= m[1] - 1e-6)[0], N = (id) => RANKS.length - RANKS.findIndex((q) => q.id === id);
  const old = s.courses[co.id], better = !old || N(rank) > N(old.rank) || (rank === old.rank && r.t < old.t); if (better) s.courses[co.id] = { rank, t: Math.round(r.t * 100) / 100 };
  r.rank = rank; r.left = CR.keep; const key = co.id + ':' + rank; if (!evPath.has(key)) evPath.set(key, 'course.rank:' + key); emit(s, evPath.get(key));
  const reg = WB.world.get('region', co.region), T = WB.text; I.tell(s, T.t(old && better && rank !== old.rank ? 'score.course.best' : 'score.course.done', reg && T.name ? T.name(reg.name) : co.id, T.t('door.rank.' + rank), r.beats, r.n - 1), 5);
}
/** Once per step out in the world. While a path runs it keeps time: each stretch is cut into even beats (≈ CR.pulse s), and the last one
    ('course.beat:1') is the moment of the next ring. k = beats of this stretch heard so far. */
function courseStep(s, dt) {
  const r = s.courseRun; if (!r) return; if (r.rank) { if ((r.left -= dt) <= 0) s.courseRun = null; return; }
  const C = s.course, leg = r.due - r.t; if (!C || !(leg > 0.35)) return; // (rings a few metres apart are their own beat)
  const n = Math.max(1, Math.round(leg / CR.pulse)), k = Math.floor((C.t + dt - r.t) / leg * n + 1e-6);
  if (k > r.k && k <= n) { r.k = k; emit(s, k === n ? 'course.beat:1' : 'course.beat:0'); }
}

// ------------------------------------------------------------------ 一问一答: 弦月's first duel opens with it
/* She strikes four on the beat, the traveller answers four. Two good rounds or three tries, then her song goes on from the next bar.
   s.duel.lesson = {phase 'call' | 'answer' | 'done', n (round 0–2), got[4] (0 open · 1 妙 · 2 准 · 3 散 · −1 missed), good, k (index of
   the first beat of the running bar), i (next stroke), tn (song time of the next stroke), skipped}. Nothing flies meanwhile. */
const LS = { flag: 'lesson.beat', from: 1.6, need: 2, tries: 3, good: 3, lead: 0.06, far: 110 };
const evCall = ['lesson.call:0', 'lesson.call:1', 'lesson.call:2', 'lesson.call:3'], QN = { miao: 1, zhun: 2, san: 3, miss: -1 };
const evAns = [0, 1, 2, 3].map((i) => ({ miao: 'lesson.answer:' + i + ':miao', zhun: 'lesson.answer:' + i + ':zhun', san: 'lesson.answer:' + i + ':san', miss: 'lesson.answer:' + i + ':miss' }));
const say = (s, key, t) => I.tell(s, WB.text.t(key), t);
/** Is this duel the one that opens with the lesson? (the world's gate asks for it: startDuel {lesson: true}) */
function lessonFor(s, o) { return !!(o && o.lesson && s.duel && s.duel.id === 'xianyue' && s.duel.practice === null && !s.duel.from && !s.duel.twist && s.lit && !s.lit.has(LS.flag) && !s.won.has('moongate') && !s.duel.chart.free && s.duel.chart.meter >= 4); }
function lessonStart(s) {
  const c = s.duel.chart, m = c.meter; let k = 0; while (k < c.beats.length && (c.beats[k] < LS.from || (((k - c.bar0) % m) + m) % m !== 0)) k++;
  s.duel.lesson = { phase: 'call', n: 0, got: new Int8Array(4), good: 0, k, i: 0, tn: c.beats[k], skipped: false, said: 0 };
  say(s, 'score.lesson.call', 5); // in place of her greeting: the four strokes begin in 1.6 s, and this must be read before them
}
function lessonEnd(s, skipped) {
  const D = s.duel, L = D.lesson, c = D.chart, B = s.beat, G = c.songs[0]; if (L.phase === 'done') return;
  L.phase = 'done'; L.skipped = !!skipped; s.lit.add(LS.flag);
  let k = 0; while (k < c.beats.length - 1 && (c.beats[k] <= B.t + 0.02 || (((k - c.bar0) % c.meter) + c.meter) % c.meter !== 0)) k++;
  const t1 = c.beats[k]; L.t1 = t1; P.seek(s, Math.max(0, t1 - 1e-3)); skipTo(s, t1 + 0.2);
  { const b = s.boss, left = clamp((G.t1 - t1) / Math.max(1, G.t1 - G.t0 - WB.duel.DUEL.intro), 0.2, 1); b.max = Math.max(1, Math.round(b.max * left)); b.hp = b.max; } // what the lesson took of her song is not asked back
  if (!skipped) { D.teach = Math.max(D.teach, 1); L.word = L.good >= LS.need ? 'score.lesson.done' : 'score.lesson.later'; say(s, L.word, 5); } // (the song's own hint waits for it: duel.js)
  emit(s, 'lesson.done');
}
/** Once per duel step while it runs → true while the song waits for it. */
function lesson(s, input) {
  const D = s.duel, L = D.lesson, c = D.chart, t = s.beat.t; if (!L || L.phase === 'done') return false;
  const p = s.p.pos, b = s.boss.pos;
  if (input.bomb || Math.hypot(p.x - b.x, p.z - b.z) > LS.far) { lessonEnd(s, true); return false; } // she would rather fly
  const beat = (i) => c.beats[Math.min(c.beats.length - 1, L.k + i)];
  if (L.phase === 'call') {
    if (L.said !== L.n * 2 && t >= beat(0) - 0.5) { L.said = L.n * 2; say(s, 'score.lesson.again', 4); }
    while (L.i < 4 && t >= beat(L.i) - LS.lead) { L.tn = beat(L.i); emit(s, evCall[L.i]); L.i++; }
    if (L.i >= 4 && t >= beat(3) + 0.15) { L.phase = 'answer'; L.k += c.meter; L.i = 0; L.got.fill(0); L.tn = beat(0); say(s, 'score.lesson.answer', 3); }
    return true;
  }
  const J = s.bt.press, W = WB.beat.windows(s.beat.len), wz = W.zhun;
  if (J && J !== 'none') { // which of the four was meant: the nearest one still open
    const g = s.bt.gridT; let q = -1, bd = 0.5 * s.beat.len; for (let i = 0; i < 4; i++) { const d = Math.abs(beat(i) - (J === 'san' ? t : g)); if (L.got[i] === 0 && d < bd) { bd = d; q = i; } }
    if (q >= 0) { const v = J === 'san' ? 'san' : bd < 0.02 ? J : 'san'; L.got[q] = QN[v]; emit(s, evAns[q][v]); }
  }
  const shut = Math.max(wz + 0.03, Math.min(0.3, 0.45 * s.beat.len)); // a late one is heard as late, not as missing
  for (let i = 0; i < 4; i++) if (L.got[i] === 0 && t > beat(i) + shut) { L.got[i] = -1; emit(s, evAns[i].miss); }
  while (L.i < 3 && t > beat(L.i)) L.i++; L.tn = beat(L.i);
  if (t > beat(3) + shut) {
    let n = 0; for (let i = 0; i < 4; i++) if (L.got[i] === 1 || L.got[i] === 2) n++;
    if (n >= LS.good) L.good++; L.n++;
    if (L.good >= LS.need || L.n >= LS.tries) { lessonEnd(s, false); return false; }
    L.phase = 'call'; L.k += c.meter; L.i = 0; L.tn = beat(0);
  }
  return true;
}

// ------------------------------------------------------------------ 今日一曲: the day's song and its twist
const TWISTS = ['mirror', 'swift', 'bare', 'dusk', 'echo', 'tide'].map((id) => ({ id, name: 'door.twist.' + id, line: 'door.twist.' + id + '.d' }));
const twist = (id) => TWISTS.find((q) => q.id === id) || null;
function hash(n) { let x = (n | 0) ^ 0x5bd1e995; x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x = Math.imul(x ^ (x >>> 12), 0x297a2d39); return (x ^ (x >>> 15)) >>> 0; }
/** The day's song: the same for one date and one shelf. o = {tracks: ids (own pieces and the player's), met: keeper ids}. Two days running
    never bring the same keeper; the tier is 平, on every fourth day 急. */
function daily(ymd, o) {
  const T = (o && o.tracks && o.tracks.length ? o.tracks : ['xianyue']).slice().sort(), K = (o && o.met && o.met.length ? o.met : ['xianyue']).slice().sort();
  const day = dayN(ymd), h = hash(day * 7919), nk = K.length; let k = 0; if (nk > 1) for (let d = 1; d <= day; d++) k = (k + 1 + hash(d * 7919) % (nk - 1)) % nk; // walked from day to day: never the same keeper twice running (≈ 10 000 steps, 0.1 ms)
  const keeper = K[k]; let tw = TWISTS[(h >>> 12) % TWISTS.length].id; if (tw === 'tide' && keeper === 'change') tw = 'mirror';
  return { key: ymd, track: T[(h >>> 5) % T.length], keeper, tier: day % 4 === 0 ? 'hard' : 'normal', twist: tw };
}
/** Days since 2000-01-01 of a date written 20261222 (Gregorian; no clock is read). */
function dayN(ymd) { let y = Math.floor(ymd / 10000), m = Math.floor(ymd / 100) % 100; const d = ymd % 100; if (m <= 2) { y--; m += 12; } return 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + Math.floor((153 * (m - 3) + 2) / 5) + d - 730426; }
/** The player's calendar of played days (the caller keeps `store`): marks ymd as played when a review is given. → {done, streak, best: {pts, rank}|null} */
function dailyMark(store, ymd, review) {
  const st = store && typeof store === 'object' ? store : {}; const days = st.days && typeof st.days === 'object' ? st.days : (st.days = {});
  if (review && review.pts >= 0) { const b = days[ymd]; if (!b || !(b.pts >= review.pts)) days[ymd] = { pts: Math.round(review.pts), rank: review.rank }; const ks = Object.keys(days).sort(); while (ks.length > 400) delete days[ks.shift()]; }
  const set = {}; for (const k in days) set[dayN(+k)] = 1; let n = 0, d = dayN(ymd); if (!set[d]) d--; while (set[d]) { n++; d--; }
  return { done: !!days[ymd], streak: n, best: days[ymd] || null };
}

WB.score = Object.assign(WB.score || {}, { ASKS, asks, settleAsks, restoreAsks, restoreCourses, CR, courseLegs, courseStart, courseRing, courseEnd, courseStep, lessonFor, lessonStart, lesson, LS, TWISTS, twist, daily, dailyMark, dayN, TIERS, RANKS, SC, FACT, offers, level, density, open, rankOf, rankN, keyOf, pack, unpack, packShare, unpackShare, sound, begin, step, strike, act, came, held, errorTo, skipTo, finish, fact });
})(typeof globalThis !== 'undefined' ? globalThis : this);
