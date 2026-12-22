/* WB.arts — 折谱, the book of folds: what the traveller has learned (docs/DESIGN.md §5.8). Two halves.
     the sheet — a square with the creases of a paper crane; its 20 crossings are ARTS of the four verbs (one corner each: 掠 拍 凝 环,
       the midlines between two corners belong to both). A crossing costs creases; creases are COUNTED from what the journey already
       holds (bells, notes, keepers, 和, lamp rows, courses), so an old save has them too and nothing but the list of ids is saved.
       The sheet can be smoothed out and folded anew at any time, for nothing.
     the folds — ten figures taught by the ten keepers (win = one sheet of paper; one movement in 和 = two; all three = three). One is
       worn; the charm key folds it for one 余音 in a duel, for nothing outside one (a small use in the world, with a pause between).
   The duel, the flight and the strike read `s.arts.mods` (all neutral without arts: fights are bit-identical then) and call the hooks
   below. Pure and deterministic; a step allocates nothing but the echoes it sends. API: docs/api/arts.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const W = WB.world, S = WB.sim, I = S._, T = WB.text.t;
const { emit, tell } = I;

// ------------------------------------------------------------------ the sheet
const A1 = 0.2929, B1 = 0.5858; // where the creases of a bird base cross (half the side of the square = 1)
const TREE = [
  // id, corner (0 掠 · 1 拍 · 2 凝 · 3 环; two for a midline), place, price, all of these first, one of these first, glyph
  { id: 'wing', b: [0], x: -A1, y: -A1, cost: 1, all: [], any: [], ch: '翼' },
  { id: 'clear', b: [1], x: A1, y: -A1, cost: 1, all: [], any: [], ch: '响' },
  { id: 'still', b: [2], x: A1, y: A1, cost: 1, all: [], any: [], ch: '睛' },
  { id: 'tail', b: [3], x: -A1, y: A1, cost: 1, all: [], any: [], ch: '尾' },
  { id: 'edge', b: [0], x: -B1, y: -B1, cost: 2, all: ['wing'], any: [], ch: '锋' },
  { id: 'again', b: [1], x: B1, y: -B1, cost: 2, all: ['clear'], any: [], ch: '叠' },
  { id: 'breath', b: [2], x: B1, y: B1, cost: 2, all: ['still'], any: [], ch: '息' },
  { id: 'petal', b: [3], x: -B1, y: B1, cost: 2, all: ['tail'], any: [], ch: '瓣' },
  { id: 'tread', b: [0, 1], x: 0, y: -B1, cost: 2, all: [], any: ['wing', 'clear'], ch: '踏' },
  { id: 'hum', b: [1, 2], x: B1, y: 0, cost: 2, all: [], any: ['clear', 'still'], ch: '聚' },
  { id: 'guard', b: [2, 3], x: 0, y: B1, cost: 2, all: [], any: ['still', 'tail'], ch: '甲' },
  { id: 'gale', b: [3, 0], x: -B1, y: 0, cost: 2, all: [], any: ['tail', 'wing'], ch: '顺' },
  { id: 'blade', b: [0, 1], x: 0, y: -1, cost: 3, all: ['tread'], any: [], ch: '刃' },
  { id: 'echo', b: [1, 2], x: 1, y: 0, cost: 3, all: ['hum'], any: [], ch: '回' },
  { id: 'bind', b: [2, 3], x: 0, y: 1, cost: 3, all: ['guard'], any: [], ch: '缠' },
  { id: 'chain', b: [3, 0], x: -1, y: 0, cost: 3, all: ['gale'], any: [], ch: '连' },
  { id: 'swan', b: [0], x: -1, y: -1, cost: 5, all: ['edge'], any: ['tread', 'gale'], ch: '鸿' },
  { id: 'full', b: [1], x: 1, y: -1, cost: 5, all: ['again'], any: ['tread', 'hum'], ch: '堂' },
  { id: 'fan', b: [2], x: 1, y: 1, cost: 5, all: ['breath'], any: ['hum', 'guard'], ch: '扇' },
  { id: 'bloom', b: [3], x: -1, y: 1, cost: 5, all: ['petal'], any: ['guard', 'gale'], ch: '阵' },
];
const NODE = Object.create(null); for (const n of TREE) NODE[n.id] = n;
/** What the arts change (numbers; the texts in src/game/text-arts.js say the same). */
const ART = {
  wing: { wind: 1.25 }, edge: { side: 16 }, swan: { swan: 1 },
  clear: { pulse: 1.1667 }, again: { again: 4 }, full: { harmony: 1.5 },
  still: { hit: 0.8 }, breath: { breath: 1.5 }, fan: { fan: 16 },
  tail: { wake: 1, loop: 60 }, petal: { petal: 1.3 }, bloom: { bloom: 4 },
  tread: { tread: 1 }, blade: { blade: 10 }, hum: { hum: 8 }, echo: { echo: 1.5 },
  guard: { guard: 2 }, bind: { bind: 2 }, gale: { gale: 1 }, chain: { chain: 1.6 },
};
const NEUTRAL = Object.freeze({ wind: 1, wake: 0, loop: 0, hit: 1, pulse: 1, echo: 1, petal: 1, harmony: 1, bind: 0, again: 0, hum: 0, blade: 0,
  breath: 1, fan: 0, swan: 0, side: 0, tread: 0, bloom: 0, guard: 0, gale: 0, chain: 1 });
const EARN = { bell: 1, notes: 3, keeper: 2, harmony: 1, row: 1, course: 1, errand: 1 /* [quest] */ }; // creases: per bell · one per 3 notes · per keeper won · per movement in 和 · per lamp row · per course
const HUM_MAX = 2, CHAIN = 8, GUARD_N = 8, ECHO_MAX = 40;

// ------------------------------------------------------------------ the folds (a list per level: 1, 2, 3 sheets)
const FOLDS = [
  { id: 'bell', keeper: null, ch: '铃' },
  { id: 'lamp', keeper: 'xianyue', ch: '灯', beats: [8, 10, 12], n: [7, 8, 9], r: 4.2, dmg: 11 },
  { id: 'wheel', keeper: 'fengbo', ch: '车', beats: [8, 10, 12], r: [16, 18, 20], dmg: 1.6, cap: [64, 76, 88], ahead: 13 },
  { id: 'leopard', keeper: 'shangui', ch: '豹', beats: [2, 2, 2], r: 7, dmg: [60, 75, 90], bind: [3, 4, 5] },
  { id: 'letter', keeper: 'tiye', ch: '笺', beats: [2, 2, 2], r: [34, 38, 42], dmg: 7, cap: [105, 120, 135] },
  { id: 'magpie', keeper: 'zhinu', ch: '鹊', beats: [16, 16, 16], n: [24, 28, 32], r: 26, dmg: 4 },
  { id: 'double', keeper: 'huxian', ch: '人', beats: [8, 12, 16], n: [1, 1, 2] },
  { id: 'pebble', keeper: 'jingwei', ch: '石', beats: [8, 12, 16] },
  { id: 'snow', keeper: 'qingnu', ch: '雪', beats: [4, 4, 4], r: [40, 44, 48], dmg: 5, cap: [90, 105, 120] },
  { id: 'arrow', keeper: 'houyi', ch: '箭', beats: [1, 1, 1], r: 4.5, v: 140, dmg: [160, 200, 240] },
  { id: 'moon', keeper: 'change', ch: '月', beats: [8, 12, 16], r: 1.4 },
];
const FOLD = Object.create(null), BY = Object.create(null); for (const f of FOLDS) { FOLD[f.id] = f; if (f.keeper) BY[f.keeper] = f; }
const CAST_INV = 0.8, ON_BEAT = 1.25; // folded on the beat: a quarter more of everything it does to her
const WORLD = { cool: 6, long: 20, lampT: 5, lampR: 34, lift: 1.4, liftV: 27, leap: 1.1, leapV: 66, shot: 1.5, shotV: 125, carry: 8, carryV: 62, snow: 60, moon: 5, moonD: 0.25, ahead: 34, near: 26, scoutT: 60, swap: 12 };
const gateOf = (keeper) => { for (const g of W.gates) if (g.boss === keeper) return g; return null; };

// ------------------------------------------------------------------ state
/** s.arts: {learned Set, worn, mods, cool (s until the world's use again), run, scout, mark, lampT, news} · a duel adds s.duel.folds, s.duel.fold */
function init(s) {
  s.arts = { learned: new Set(), worn: 'bell', mods: NEUTRAL, cool: 0, run: null, scout: null, mark: null, lampT: 0, news: null };
}
function remod(s) {
  const L = s.arts.learned; if (!L.size) { s.arts.mods = NEUTRAL; return; }
  const m = Object.assign({}, NEUTRAL); for (const id of L) if (ART[id]) Object.assign(m, ART[id]);
  s.arts.mods = m;
}
/** After bells, gates and grades are restored: unknown ids, arts without their creases and unpaid ones are dropped. */
function restore(s, d) {
  const a = d && d.arts; if (!a || typeof a !== 'object') return;
  const want = new Set(Array.isArray(a.learned) ? a.learned.filter((id) => typeof id === 'string' && NODE[id]) : []);
  for (let go = true; go;) { go = false; for (const n of TREE) if (want.has(n.id) && !s.arts.learned.has(n.id) && !why(s, n.id)) { s.arts.learned.add(n.id); go = true; } }
  if (typeof a.worn === 'string' && FOLD[a.worn] && owns(s, a.worn)) s.arts.worn = a.worn;
  remod(s);
}
const save = (s) => ({ learned: [...s.arts.learned], worn: s.arts.worn });

// ------------------------------------------------------------------ creases
/** What the journey has earned: {bells, notes, keepers, harmony, rows, courses, all}. */
function tally(s) {
  let harmony = 0, rows = 0, courses = 0;
  for (const id in s.grades) for (const g of s.grades[id]) if (g === 'harmony') harmony++;
  if (s.lit && s.lit.size) { for (const r of W.rows) if (s.lit.has(r.id)) rows++; for (const c of W.courses) if (s.lit.has(c.id)) courses++; }
  const t = { bells: s.visited.size * EARN.bell, notes: Math.floor(s.found.size / EARN.notes), keepers: s.won.size * EARN.keeper, harmony: harmony * EARN.harmony, rows: rows * EARN.row, courses: courses * EARN.course, errands: s.quest ? WB.quest.lamps(s) * EARN.errand : 0 /* [quest] a word delivered */, all: 0 };
  t.all = t.bells + t.notes + t.keepers + t.harmony + t.rows + t.courses + t.errands; return t;
}
const spent = (s) => { let n = 0; for (const id of s.arts.learned) n += NODE[id].cost; return n; };
const free = (s) => tally(s).all - spent(s);
/** '' = can be folded now · 'learned' · 'need' (a crease before it is missing) · 'cost' */
function why(s, id) {
  const n = NODE[id], L = s.arts.learned; if (!n) return 'need';
  if (L.has(id)) return 'learned';
  for (const q of n.all) if (!L.has(q)) return 'need';
  if (n.any.length && !n.any.some((q) => L.has(q))) return 'need';
  return free(s) < n.cost ? 'cost' : '';
}
function learn(s, id) { if (why(s, id)) return false; s.arts.learned.add(id); remod(s); emit(s, 'art:' + id); return true; }
/** Smooth the sheet out: every crease comes back (never in a duel). */
function smooth(s) { if (s.phase === 'fight' || !s.arts.learned.size) return false; s.arts.learned.clear(); remod(s); emit(s, 'art.smooth'); return true; }
/** The cheapest art that can be folded now, or null (the badge on the journal). */
function ready(s) { const f = free(s); let best = null; for (const n of TREE) if (n.cost <= f && (!best || n.cost < best.cost) && !why(s, n.id)) best = n; return best; }

// ------------------------------------------------------------------ the folds she owns
/** 0 = not taught · 1 won · 2 one movement in 和 · 3 all three */
function level(s, id) {
  const f = FOLD[id]; if (!f) return 0; if (!f.keeper) return 1;
  const g = gateOf(f.keeper); if (!g || !s.won.has(g.id)) return 0;
  let h = 0; for (const q of s.grades[g.id] || []) if (q === 'harmony') h++;
  return h >= 3 ? 3 : h >= 1 ? 2 : 1;
}
const owns = (s, id) => level(s, id) > 0;
function wear(s, id) { if (!FOLD[id] || !owns(s, id) || s.arts.worn === id) return false; s.arts.worn = id; emit(s, 'fold.wear:' + id); return true; }
/** The next fold she owns (dir ±1) becomes the worn one. */
function next(s, dir) {
  const n = FOLDS.length; let i = Math.max(0, FOLDS.findIndex((f) => f.id === s.arts.worn));
  for (let k = 0; k < n; k++) { i = (i + (dir < 0 ? n - 1 : 1)) % n; if (owns(s, FOLDS[i].id)) return wear(s, FOLDS[i].id) ? FOLDS[i].id : null; }
  return null;
}

// ------------------------------------------------------------------ in a duel: hands
const beatLen = (s) => (s.beat && s.beat.on ? s.beat.len : 0.5);
function send(s, x, y, z, dmg, kind, tag) { // a paper that flies home to her
  const P = s.p.pos, ox = x - P.x, oy = y - P.y, oz = z - P.z, l = Math.hypot(ox, oy, oz) || 1, v = kind === 'petal' ? 6 : 14;
  s.friendly.push({ p: { x, y, z }, vel: { x: ox / l * v, y: oy / l * v + 4, z: oz / l * v }, ttl: 4, damage: dmg, kind, age: 0, miao: true, fold: tag || '' });
}
const open = (e) => !e.dead && !e.guard && !e.fake && !e.held && !(e.grace > 5);
/** Take a bullet out of the air (it is gone; s.pops tells the picture how: 'fold'). */
function take(s, e, cx, cy, cz) { WB.duel.pop(s, e, 'fold', cx, cy, cz); e.dead = true; s.duel.cancel++; }
/** Hold a bullet still and harmless until its fold lets it go. */
function hold(e, n) { e.held = n; e.vel.x = e.vel.y = e.vel.z = 0; e.acc = 0; e.grav = 0; e.turn = 0; e.flutter = 0; e.delay = 0; e.aim = 0; e.orb = 0; e.lk = -1; e.gid = 0; e.hard = false; e.grace = 99; e.ttl = 30; }
/** All that fold n held becomes echoes: total damage min(each × count, cap) × k. → count */
function letGo(s, n, each, cap, k, tag) {
  const E = s.enemy; let c = 0; for (let i = 0; i < E.length; i++) if (E[i].held === n && !E[i].dead) c++;
  if (!c) return 0;
  const dmg = Math.min(each * c, cap) * k / Math.min(c, ECHO_MAX); let m = 0;
  for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.held !== n || e.dead) continue; e.grace = 0; e.held = 0; if (m++ < ECHO_MAX) send(s, e.p.x, e.p.y, e.p.z, dmg, 'echo', tag); take(s, e, s.p.pos.x, s.p.pos.y, s.p.pos.z); }
  return c;
}
/** Everything within r of a point: light bullets go, heavy ones break. → count */
function clear(s, x, y, z, r) {
  const E = s.enemy; let n = 0;
  for (let i = 0; i < E.length; i++) {
    const e = E[i]; if (!open(e)) continue;
    const dx = e.p.x - x, dy = e.p.y - y, dz = e.p.z - z, R = r + e.r; if (dx * dx + dy * dy + dz * dz >= R * R) continue;
    if (e.w === 1) { WB.duel.pop(s, e, 'fold', x, y, z); WB.duel.shatter(e, x, y, z); s.duel.cancel++; } else take(s, e, x, y, z);
    n++;
  }
  return n;
}

// ------------------------------------------------------------------ the ten folds: start(s, G, F, lv) and step(s, G, F, lv, dt, beat, half) → false when it is over
// G: {id, lv, n (what is left), b (beats alive), t (s), k (1.25 folded on the beat), x y z, u (its own 0…1), a (angle), got, no}
const START = {
  lamp(s, G, F, lv) { G.n = F.n[lv]; G.max = G.n; },
  wheel(s, G, F) { const b = s.boss.pos, d = Math.hypot(b.x - G.x, b.y - G.y, b.z - G.z) || 1, k = Math.min(F.ahead, d * 0.5) / d; G.x += (b.x - G.x) * k; G.y += (b.y - G.y) * k; G.z += (b.z - G.z) * k; },
  leopard(s, G) { G.x0 = G.x; G.y0 = G.y; G.z0 = G.z; },
  letter(s, G, F, lv) { G.n = holdAll(s, G, F.r[lv], false); G.max = G.n; },
  magpie(s, G, F, lv) { G.n = F.n[lv]; G.max = G.n; },
  double(s, G, F, lv) { G.n = F.n[lv]; },
  pebble() {},
  snow(s, G, F, lv) { G.n = holdAll(s, G, F.r[lv], true); G.max = G.n; },
  arrow(s, G) { G.fly = false; G.x0 = G.x; G.y0 = G.y; G.z0 = G.z; },
  moon() {},
};
function holdAll(s, G, r, heavy) {
  const E = s.enemy, R2 = r * r; let n = 0;
  for (let i = 0; i < E.length; i++) {
    const e = E[i]; if (!open(e) || (e.w === 1 && !heavy)) continue;
    const dx = e.p.x - G.x, dy = e.p.y - G.y, dz = e.p.z - G.z; if (dx * dx + dy * dy + dz * dz >= R2) continue;
    hold(e, G.no); n++;
  }
  return n;
}
const STEP = {
  // 折灯: lanterns walk round her; each takes one bullet of any weight that comes near and carries it home; the rest go home at the end
  lamp(s, G, F, lv, dt) {
    const P = s.p.pos, E = s.enemy; G.x = P.x; G.y = P.y; G.z = P.z; G.a += dt * 2.2;
    for (let i = 0; i < E.length && G.n > 0; i++) {
      const e = E[i]; if (!open(e)) continue;
      const dx = e.p.x - P.x, dy = e.p.y - P.y, dz = e.p.z - P.z, R = F.r + e.r; if (dx * dx + dy * dy + dz * dz >= R * R) continue;
      send(s, e.p.x, e.p.y, e.p.z, F.dmg * G.k, 'echo', 'lamp'); take(s, e, P.x, P.y, P.z); G.n--; G.got++; emit(s, 'fold.take:lamp');
    }
    if (G.n > 0 && G.b < F.beats[lv]) return true;
    for (let k = 0; k < G.n; k++) { const a = G.a + k / G.max * Math.PI * 2; send(s, P.x + Math.cos(a) * 3, P.y, P.z + Math.sin(a) * 3, F.dmg * 0.5 * G.k, 'echo', 'lamp'); }
    return false;
  },
  // 大风车: stands between them; what is light and comes into its wind turns to 风花; passing it fills the sails
  wheel(s, G, F, lv, dt) {
    const E = s.enemy, p = s.p, r = F.r[lv]; G.a += dt * 5; G.r = r;
    for (let i = 0; i < E.length; i++) {
      const e = E[i]; if (e.w !== 0 || !open(e) || e.hard) continue;
      const dx = e.p.x - G.x, dy = e.p.y - G.y, dz = e.p.z - G.z; if (dx * dx + dy * dy + dz * dz >= r * r) continue;
      if (G.got * F.dmg < F.cap[lv]) send(s, e.p.x, e.p.y, e.p.z, F.dmg * G.k, 'petal', 'wheel');
      take(s, e, G.x, G.y, G.z); G.got++;
    }
    if (Math.hypot(p.pos.x - G.x, p.pos.y - G.y, p.pos.z - G.z) < 11) p.wind = 1;
    return G.b < F.beats[lv];
  },
  // 折豹: one leap of two beats from hand to keeper; it breaks what is in its way and holds her down
  leopard(s, G, F, lv) {
    const b = s.boss.pos, u = Math.min(1, G.b / F.beats[lv]), h = Math.sin(u * Math.PI) * 5; G.u = u;
    const x = G.x0 + (b.x - G.x0) * u, y = G.y0 + (b.y - G.y0) * u + h, z = G.z0 + (b.z - G.z0) * u; G.vx = x - G.x; G.vy = y - G.y; G.vz = z - G.z; G.x = x; G.y = y; G.z = z;
    G.got += clear(s, x, y, z, F.r);
    if (u < 1) return true;
    const B = s.boss; if (s.duel.state === 'play') { B.bound = Math.max(B.bound, F.bind[lv]); B.bindCool = Math.max(B.bindCool, B.bound + 1.5); WB.duel.breakGuard(s, 'bomb'); WB.duel.hurtBoss(s, F.dmg[lv] * G.k, 'bomb'); emit(s, 'bind'); emit(s, 'fold.land:leopard'); }
    return false;
  },
  // 方胜: the light bullets round her fold themselves into letters, hang two beats, and on the next downbeat all go back to the sender
  letter(s, G, F, lv, dt, beat) {
    if (G.n === 0) return false;
    if (G.b < F.beats[lv] || !(beat && s.beat.inBar === 0) && G.b < F.beats[lv] + 4.5) return true;
    G.got = letGo(s, G.no, F.dmg, F.cap[lv], G.k, 'letter'); emit(s, 'fold.land:letter'); return false;
  },
  // 折鹊: on every eighth one magpie takes the nearest bullet, whatever it weighs, and sings a note of the scale
  magpie(s, G, F, lv, dt, beat, half) {
    const P = s.p.pos; G.x = P.x; G.y = P.y; G.z = P.z;
    if (half && G.n > 0) {
      const E = s.enemy; let best = null, bd = F.r * F.r;
      for (let i = 0; i < E.length; i++) { const e = E[i]; if (!open(e)) continue; const dx = e.p.x - P.x, dy = e.p.y - P.y, dz = e.p.z - P.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = e; } }
      if (best) { G.px = best.p.x; G.py = best.p.y; G.pz = best.p.z; send(s, G.px, G.py, G.pz, F.dmg * G.k, 'echo', 'magpie'); take(s, best, P.x, P.y, P.z); G.n--; G.got++; emit(s, 'fold.peck:' + (G.got % 10)); }
    }
    return G.n > 0 && G.b < F.beats[lv];
  },
  // 纸人: stands where it was folded; the next hit finds it instead of her, and she is standing in its place (WB.arts.shield)
  double(s, G, F, lv) { if (G.n <= 0) return false; s.duel.fold.double = G; return G.b < F.beats[lv]; },
  // 衔石: while the birds are out, strikes and loops carry heavy bullets off like light ones
  pebble(s, G, F, lv, dt) { const P = s.p.pos; G.x = P.x; G.y = P.y; G.z = P.z; G.a += dt * 1.6; s.duel.fold.heavy = true; return G.b < F.beats[lv]; },
  // 六出: every bullet near stops in the air; on the first downbeat after a bar they all crack at once
  snow(s, G, F, lv, dt, beat) {
    G.u = Math.min(1, G.t / 0.35);
    if (G.b < F.beats[lv] || !(beat && s.beat.inBar === 0) && G.b < F.beats[lv] + 4.5) return true;
    G.got = letGo(s, G.no, F.dmg, F.cap[lv], G.k, 'snow'); emit(s, 'fold.land:snow'); return false;
  },
  // 落日弓: drawn until the next downbeat (a beat at least), then one arrow through everything between them
  arrow(s, G, F, lv, dt, beat) {
    const b = s.boss.pos, P = s.p.pos;
    if (!G.fly) {
      G.x = P.x; G.y = P.y; G.z = P.z; G.u = Math.min(1, G.b);
      if (G.b < F.beats[lv] || !(beat && s.beat.inBar === 0) && G.b < F.beats[lv] + 4.5) return true;
      G.fly = true; emit(s, 'fold.loose');
    }
    const dx = b.x - G.x, dy = b.y - G.y, dz = b.z - G.z, d = Math.hypot(dx, dy, dz) || 1, go = Math.min(d, F.v * dt); G.vx = dx / d; G.vy = dy / d; G.vz = dz / d;
    const half = go * 0.5; clear(s, G.x + G.vx * half, G.y + G.vy * half, G.z + G.vz * half, F.r); G.x += G.vx * go; G.y += G.vy * go; G.z += G.vz * go;
    if (d - go > 1.5) return true;
    WB.duel.breakGuard(s, 'bomb'); WB.duel.hurtBoss(s, F.dmg[lv] * G.k * WB.beat.mul(s), 'bomb'); emit(s, 'fold.land:arrow'); return false;
  },
  // 满月: under it every answer on the beat is 妙, and wider
  moon(s, G, F, lv) { const P = s.p.pos; G.x = P.x; G.y = P.y; G.z = P.z; s.duel.fold.moon = F.r; return G.b < F.beats[lv]; },
};

// ------------------------------------------------------------------ in a duel: hooks
/** WB.duel.startDuel: s.duel.folds (what is open now) and s.duel.fold (what the arts keep track of). */
function start(s) {
  const f = BY[s.duel.id];
  s.duel.folds = [];
  s.duel.fold = { no: 0, heavy: false, moon: 1, double: null, lastI: -1e9, lastH: -1e9, run: 0, againT: -1, hum: 0, swan: false, fan: 0, fanUp: false, still: 0, fresh: false, chainT: -1e9,
    bloom: { on: false, loop: null, b: 0, n: 0 }, sh: { kind: '', x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, t: -1e9 }, lv0: f ? level(s, f.id) : 0 };
}
function song(s) { const X = s.duel.fold; if (!X) return; X.swan = false; X.hum = 0; X.run = 0; X.againT = -1; X.bloom.on = false; }
/** The charm key in a duel: true = a fold answered it (or none can now), false = ring the bell as ever. */
function cast(s) {
  const A = s.arts, D = s.duel, id = A && A.worn, F = FOLD[id], X = D && D.fold;
  if (!X || !F || id === 'bell' || !owns(s, id)) return false;
  if (D.state === 'afterglow' || (D.enc && D.enc.on)) return true;
  for (const G of D.folds) if (G.id === id) return true; // one of a kind at a time (nothing is spent)
  const p = s.p, P = p.pos, lv = level(s, id) - 1, q = WB.beat.onBeat(s, false);
  p.charge--; p.inv = Math.max(p.inv, CAST_INV);
  const G = { id, lv, no: ++X.no, t: 0, b: 0, k: q ? ON_BEAT : 1, x: P.x, y: P.y, z: P.z, x0: P.x, y0: P.y, z0: P.z, vx: 0, vy: 0, vz: 0, n: 0, max: 0, got: 0, u: 0, a: 0, r: 0, px: 0, py: 0, pz: 0, fly: false };
  START[id](s, G, F, lv); D.folds.push(G); emit(s, 'fold:' + id);
  if (q) { WB.beat.act(s, 1); emit(s, 'onbeat:fold'); }
  return true;
}
/** WB.duel.step, before the friendly papers fly. */
function step(s, dt, input) {
  const D = s.duel, X = D.fold; if (!X) return;
  const M = s.arts.mods, B = s.beat, L = D.folds, db = dt / beatLen(s);
  const half = B.on ? Math.floor((B.i + B.ph) * 2) : 0, beat = B.on && B.i !== X.lastI, h2 = half !== X.lastH; X.lastI = B.i; X.lastH = half;
  X.heavy = false; X.moon = 1; X.double = null;
  X.still = input.focus ? X.still + dt : 0;
  if (M.fan) { X.fan = Math.max(0, X.fan - db); X.fanUp = !!input.focus && X.still > 0.25 && X.fan <= 0; }
  if (L.length) {
    let n = 0;
    for (let i = 0; i < L.length; i++) { const G = L[i]; G.t += dt; G.b += db; if (D.state !== 'afterglow' && STEP[G.id](s, G, FOLD[G.id], G.lv, dt, beat, h2)) L[n++] = G; else { if (D.state === 'afterglow') letGo(s, G.no, 0, 0, 1, G.id); emit(s, 'fold.end:' + G.id); } if (s.phase !== 'fight') return; }
    L.length = n;
  }
  if (X.againT >= 0 && B.t >= X.againT) { X.againT = -1; WB.duel.pulse(s, 'miao'); emit(s, 'again'); } // 叠响
  if (X.bloom.on) { // 花阵: the flower stands in the loop and goes on gathering
    const F = X.bloom, E = s.enemy; F.b -= db; if (F.b <= 0) F.on = false;
    else for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.w !== 0 || !open(e) || e.hard || !S.inLoop(F.loop, e.p.x, e.p.y, e.p.z)) continue; if (F.n < ECHO_MAX) send(s, e.p.x, e.p.y, e.p.z, 2, 'petal', 'bloom'); take(s, e, F.loop.cx, F.loop.cy, F.loop.cz); F.n++; }
  }
}
/** A hit is about to land: true = something of paper took it (纸人 · 纸扇 · 惊鸿). */
function shield(s, x, y, z, dx, dy, dz) {
  const D = s.duel, X = D && D.fold; if (!X) return false;
  const M = s.arts.mods, p = s.p; let kind = '';
  if (X.double && X.double.n > 0) {
    const G = X.double; kind = 'double'; G.n--; p.pos.x = G.x; p.pos.y = G.y; p.pos.z = G.z; p.vel.x *= 0.2; p.vel.y *= 0.2; p.vel.z *= 0.2; s.wake.n = 0; p.inv = Math.max(p.inv, 1.2); if (G.n <= 0) X.double = null;
  } else if (X.fanUp) { kind = 'fan'; X.fanUp = false; X.fan = M.fan; p.inv = Math.max(p.inv, 0.6); }
  else if (M.swan && p.windOn && !X.swan) { kind = 'swan'; X.swan = true; p.inv = Math.max(p.inv, 1); p.wind = Math.min(p.wind, 0.62); }
  if (!kind) return false;
  const H = X.sh, l = Math.hypot(dx, dy, dz) || 1; H.kind = kind; H.x = x; H.y = y; H.z = z; H.dx = dx / l; H.dy = dy / l; H.dz = dz / l; H.t = s.clock;
  emit(s, 'shield:' + kind); return true;
}
/** A strike on the beat, before its pulse → the kind the pulse has. */
function press(s, kind) {
  const X = s.duel.fold; if (!X) return kind;
  const M = s.arts.mods, p = s.p, B = s.beat, k = X.moon > 1 ? 'miao' : kind;
  X.fresh = true;
  if (M.hum && p.combo > 0 && p.combo % M.hum === 0 && X.hum < HUM_MAX && p.charge < 3) { p.charge++; X.hum++; emit(s, 'hum'); }
  if (M.blade && p.windOn && s.duel.state === 'play') { const b = s.boss.pos, P = p.pos, dx = b.x - P.x, dy = b.y - P.y, dz = b.z - P.z, l = Math.hypot(dx, dy, dz) || 1; s.friendly.push({ p: { x: P.x + dx / l * 2, y: P.y + dy / l * 2, z: P.z + dz / l * 2 }, vel: { x: dx / l * 46, y: dy / l * 46, z: dz / l * 46 }, ttl: 4, damage: k === 'miao' ? M.blade : M.blade * 0.5, kind: 'echo', age: 0, miao: k === 'miao', fold: 'blade' }); emit(s, 'blade'); }
  if (M.again) { if (k === 'miao') { if (++X.run >= M.again) { X.run = 0; X.againT = B.t + B.len * 0.5; } } else X.run = 0; }
  return k;
}
/** The factor on a pulse's radius. */
function pulseR(s) {
  const X = s.duel.fold; if (!X) return 1;
  const M = s.arts.mods, B = s.beat; let r = M.pulse * X.moon;
  if (X.fresh) { X.fresh = false; if (M.breath > 1 && X.still >= B.meter * B.len) { r *= M.breath; X.still = 0; emit(s, 'breath'); } }
  return r;
}
/** 掠击 landed (onb: on the beat). */
function onSkim(s, onb) {
  const M = s.arts.mods; if (!s.duel.fold) return;
  if (M.side) {
    const b = s.boss.pos, E = s.enemy; let n = 0;
    for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.w !== 0 || !open(e) || e.hard) continue; const dx = e.p.x - b.x, dy = e.p.y - b.y, dz = e.p.z - b.z; if (dx * dx + dy * dy + dz * dz >= M.side * M.side) continue; if (n < 20) send(s, e.p.x, e.p.y, e.p.z, 2, 'petal', 'edge'); take(s, e, b.x, b.y, b.z); n++; }
    if (n) emit(s, 'side:' + n);
  }
  if (M.tread && onb) { WB.duel.pulse(s, 'miao'); emit(s, 'tread'); }
}
/** The factor on a loop's 风花 (叠瓣, 连环); called once per loop that gathered something. */
function loopMul(s) {
  const X = s.duel.fold; if (!X) return 1;
  const M = s.arts.mods, c = M.chain > 1 && s.clock - X.chainT < CHAIN ? M.chain : 1; X.chainT = s.clock; if (c > 1) emit(s, 'chain');
  return M.petal * c;
}
function onLoop(s, loop, count) {
  const X = s.duel.fold; if (!X) return;
  const M = s.arts.mods;
  if (M.guard && count >= GUARD_N) { s.p.inv = Math.max(s.p.inv, M.guard * beatLen(s)); emit(s, 'guard'); }
  if (M.gale) s.boss.skimCool = 0;
  if (M.bloom) { const F = X.bloom; F.on = true; F.loop = loop; F.b = M.bloom; F.n = 0; }
}
/** The track ended well: what she teaches (s.arts.news = {id, from, to} for the result page). */
function won(s, keeper) {
  const f = BY[keeper], X = s.duel && s.duel.fold; if (!f || !X) return;
  const to = level(s, f.id), from = X.lv0; s.arts.news = to > from ? { id: f.id, from, to } : null;
  if (!from && to) { emit(s, 'fold.new:' + f.id); if (s.arts.worn === 'bell') { s.arts.worn = f.id; emit(s, 'fold.wear:' + f.id); } } else if (to > from) emit(s, 'fold.up:' + f.id);
}

// ------------------------------------------------------------------ out in the world: the same key, a small use of the worn fold
function nearest(s, list, has) { const P = s.p.pos; let best = null, bd = Infinity; for (const o of list) { if (has(o)) continue; const q = o.pos || (o.pts && o.pts[0]); if (!q) continue; const d = (q.x - P.x) ** 2 + (((q.y || 0) - P.y) * 1.3) ** 2 + (q.z - P.z) ** 2; if (d < bd) { bd = d; best = o; } } return best; }
const SCOUT = {
  bell: (s) => { const b = nearest(s, W.bells, (o) => s.visited.has(o.id)); return b ? { kind: 'bell', id: b.id, at: b.pos } : null; },
  letter: (s) => { const n = nearest(s, W.notes, (o) => s.found.has(o.id)); return n ? { kind: 'note', id: n.id, at: n.pos } : null; },
  pebble: (s) => { const c = nearest(s, W.courses, (o) => s.lit.has(o.id)); return c ? { kind: 'course', id: c.id, at: c.pts[0] } : null; },
};
function scout(s, id) {
  const q = (SCOUT[id] || SCOUT.bell)(s) || SCOUT.bell(s) || SCOUT.letter(s) || SCOUT.pebble(s); if (!q) { tell(s, T('fold.world.none'), 4); return false; }
  const P = s.p.pos, y = Math.sin(s.p.yaw), c = Math.cos(s.p.yaw);
  s.arts.scout = { kind: q.kind, id: q.id, tx: q.at.x, ty: (q.at.y || 0) + 1, tz: q.at.z, x: P.x + y * 3, y: P.y + 1, z: P.z + c * 3, vx: y * 20, vy: 6, vz: c * 20, t: 0, by: id };
  tell(s, T('fold.world.' + q.kind), 4); return true;
}
function castWorld(s) {
  const A = s.arts, p = s.p, P = p.pos, id = A.worn; let cool = WORLD.cool;
  if (p.lane) return;
  if (id === 'lamp') A.lampT = WORLD.lampT;
  else if (id === 'wheel') { A.run = { id, t: 0, dur: WORLD.lift, x: P.x, y: P.y - 2, z: P.z, dx: 0, dy: 1, dz: 0 }; p.wind = 1; }
  else if (id === 'leopard' || id === 'arrow') { const flat = id === 'leopard', cp = flat ? 1 : Math.cos(p.pitch); A.run = { id, t: 0, dur: flat ? WORLD.leap : WORLD.shot, x: P.x, y: P.y, z: P.z, dx: Math.sin(p.yaw) * cp, dy: flat ? 0.05 : Math.sin(p.pitch), dz: Math.cos(p.yaw) * cp }; p.wind = 1; if (!flat) cool = 10; }
  else if (id === 'magpie') { A.run = { id, t: 0, dur: WORLD.carry, x: P.x, y: P.y, z: P.z, dx: 0, dy: 0, dz: 0 }; p.wind = 1; cool = 14; }
  else if (id === 'double') {
    const m = A.mark; if (m && Math.hypot(m.x - P.x, m.y - P.y, m.z - P.z) > WORLD.swap) { emit(s, 'fold.back'); P.x = m.x; P.y = m.y; P.z = m.z; p.yaw = m.yaw; p.vel.x = p.vel.y = p.vel.z = 0; s.wake.n = 0; A.mark = null; } else { A.mark = { x: P.x, y: P.y, z: P.z, yaw: p.yaw }; tell(s, T('fold.world.mark'), 4); }
    cool = 2;
  } else if (id === 'snow') { A.run = { id, t: 0, dur: WORLD.snow, x: P.x, y: P.y, z: P.z, dx: 0, dy: 0, dz: 0 }; cool = WORLD.long; }
  else if (id === 'moon') { if (s.timeLock) { tell(s, T('fold.world.held'), 4); return; } A.run = { id, t: 0, dur: WORLD.moon, x: P.x, y: P.y, z: P.z, dx: 0, dy: 0, dz: 0 }; cool = WORLD.long; }
  else if (!scout(s, id)) return;
  A.cool = cool; emit(s, 'world:' + id);
}
/** S.step, after flight and discovery, in every phase. */
function world(s, input, dt) {
  const A = s.arts, p = s.p, P = p.pos;
  A.cool = Math.max(0, A.cool - dt); A.lampT = Math.max(0, A.lampT - dt);
  const R = A.run;
  if (R) {
    R.t += dt; const u = R.t / R.dur;
    if (u >= 1 || (s.phase === 'fight' && R.id !== 'snow') || p.lane) { A.run = null; emit(s, 'world.end:' + R.id); }
    else if (R.id === 'wheel') { if (p.vel.y < WORLD.liftV) p.vel.y = WORLD.liftV; p.wind = 1; }
    else if (R.id === 'leopard' || R.id === 'arrow') { const v = (R.id === 'arrow' ? WORLD.shotV : WORLD.leapV) * (u < 0.75 ? 1 : 1 - (u - 0.75) * 2); p.vel.x = R.dx * v; p.vel.y = R.dy * v; p.vel.z = R.dz * v; p.wind = 1; p.inv = Math.max(p.inv, 0.1); }
    else if (R.id === 'magpie') { p.wind = 1; const h = Math.hypot(p.vel.x, p.vel.z); if (h > 20 && h < WORLD.carryV) { p.vel.x *= WORLD.carryV / h; p.vel.z *= WORLD.carryV / h; } }
    else if (R.id === 'moon') { s.time += WORLD.moonD * dt / R.dur; if (s.time >= 1) s.time -= 1; }
  }
  const Q = A.scout;
  if (Q) { // the paper swallow keeps ahead of her on the way there; near the place it circles, then lands
    Q.t += dt; const dx = Q.tx - P.x, dy = Q.ty - P.y, dz = Q.tz - P.z, d = Math.hypot(dx, dy, dz) || 1, a = Math.min(d, WORLD.ahead), near = d < WORLD.ahead + 6;
    let gx = P.x + dx / d * a, gy = P.y + dy / d * a + 2.5, gz = P.z + dz / d * a; if (near) { gx = Q.tx + Math.cos(Q.t * 2.6) * 5; gy = Q.ty + 3; gz = Q.tz + Math.sin(Q.t * 2.6) * 5; }
    const k = Math.min(1, dt * 3.2), lim = 72; let vx = (gx - Q.x) * 2.4, vy = (gy - Q.y) * 2.4, vz = (gz - Q.z) * 2.4; const l = Math.hypot(vx, vy, vz); if (l > lim) { vx *= lim / l; vy *= lim / l; vz *= lim / l; }
    Q.vx += (vx - Q.vx) * k; Q.vy += (vy - Q.vy) * k; Q.vz += (vz - Q.vz) * k; Q.x += Q.vx * dt; Q.y += Q.vy * dt; Q.z += Q.vz * dt;
    if (d < 9 || Q.t > WORLD.scoutT || s.phase === 'fight') { A.scout = null; emit(s, 'scout.end'); }
  }
  if (input.bomb && s.phase === 'explore' && A.cool <= 0) castWorld(s);
}
/** 顺风 out in the world too: a closed loop fills the sails (WB.verbs.onLoop calls it). */
function loopWind(s) { if (s.arts && s.arts.mods.gale) s.p.wind = 1; }

WB.arts = { TREE, NODE, ART, NEUTRAL, EARN, FOLDS, FOLD, BY, WORLD, init, restore, save, tally, spent, free, why, learn, smooth, ready, level, owns, wear, next,
  start, song, cast, step, shield, press, pulseR, onSkim, loopMul, onLoop, won, world, loopWind, gateOf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
