/* WB.quest — the journey (docs/JOURNEY.md, contract docs/api/quest.md). Owner: quest. Pure: no DOM, no Math.random, no Date.
   One next step from the first second to the lantern fair, and it is READ from the world (bells rung, gates won, regions seen):
   an old save opens at its right step, any order of play works. What the world does not know is a flag in s.quest.flags.
   Also here: the ten errands and how each wants to be flown, who speaks when, the flowers of the bells, the papers,
   the fair, and the way round a rock to a target (`vx vy vz` of a target = where to fly now).
   Per step: a few numbers; the steps are read again only when the world changed. Nothing is allocated on the quiet path. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {}, W = WB.world, S = WB.sim;
if (!W || !S || !WB.text) return;
const { emit, tell } = S._, T = WB.text.t, hyp = Math.hypot;
const nameOf = (n) => (WB.text.name ? WB.text.name(n || '') : n || '');
const has = (k) => WB.text.table[k] !== undefined;

const Q = {
  thread: 8,                              // the thread shows 8 s
  line: 2.2, perZh: 0.09, perEn: 0.042,   // a line stands 2.2 s and a little for every character,
  see: 1.1, zhS: 6, enS: 3,               // [first15] but never shorter than it takes to read: 1.1 s, then 6 characters or 3 words a second (a third of the English lines left too early)
  warn: 0.35, warnCalm: 0.55, bump: 9, shake: 0.55, // a thing in hand trembles below this; a knock counts from 9 m/s and costs so much
  grace: 4,                               // a leaf is forgiven its first seconds out of the hand
  low: 110, glint: 6,                     // frost melts below 110 m; the pendant is hers within 6 m
  sit: 6, dusk: 0.86, fairIn: 30, fairSeat: 17, fairOut: 220,
  stay: 1.2,                              // a region takes over the tag after 1.2 s in it (not from inside a lane)
  navT: 0.4, navFar: 420, navNear: 150,   // the way round a rock is looked for this often, this near; from farther off only the next stretch counts
};

// ================================================================== the people who come and go: 弦月 after her duel, the fourteen guests
if (W.watch && !W.get('npc', 'home.xianyue')) W.addNpc({ id: 'home.xianyue', who: 'xianyue', region: 'home', island: 'gate', quest: 1, pos: W.watch.pos, yaw: W.watch.yaw, pose: W.watch.pose || 'stand' });
const FAIR = W.lanterns && W.lanterns.fair, GUEST = Object.create(null);
if (FAIR) for (const who of Object.keys(FAIR.seats)) {
  const q = FAIR.seats[who]; GUEST[who] = 1;
  if (!W.get('npc', 'fair.' + who)) W.addNpc({ id: 'fair.' + who, who, region: 'lanterns', island: 'lanterns.town', quest: 1, pos: q.pos, yaw: q.yaw, pose: q.pose, cup: q.cup, lines: ['fair.' + who] });
}

// ================================================================== the plan: six acts, twelve stations, their steps
const ACTS = [
  { id: 'wedge', stations: ['home'] }, { id: 'west', stations: ['pillars', 'ridge'] }, { id: 'south', stations: ['maple', 'wisteria'] },
  { id: 'east', stations: ['lanterns', 'terraces', 'mirror'] }, { id: 'north', stations: ['frost', 'vista', 'moon'] }, { id: 'coda', stations: ['fair'] },
];
const GATE = { home: 'moongate', pillars: 'pillarsgate', ridge: 'ridgegate', maple: 'maplegate', wisteria: 'wisteriagate', lanterns: 'lanternsgate', mirror: 'mirrorgate', frost: 'frostgate', vista: 'vistagate', moon: 'moonhall' };
/** Beside a step: somebody to meet, or the one thing only this place has (a wind path, a lamp row, rising air). done(s): she has been there. */
const LIT = (id) => (s) => s.lit.has(id), ASIDE = {
  'home.bamboo': { npc: 'home.xiang' }, 'home.tower': { npc: 'home.liezi' }, 'home.pond': { npc: 'home.luoshen' },
  'pillars.bells': { npc: 'pillars.fengbo' }, 'ridge.bells': { npc: 'ridge.shangui', done: LIT('ridge.spine') }, 'maple.bells': { npc: 'maple.tiye', done: LIT('maple.gorge') }, 'wisteria.bells': { npc: 'wisteria.zhinu', done: LIT('wisteria.arches') },
  'lanterns.bells': { npc: 'lanterns.huxian', done: LIT('lanterns.lanes') }, 'terraces.bells': { npc: 'terraces.niulang', done: LIT('terraces.skim') }, 'mirror.bells': { npc: 'mirror.jingwei', done: LIT('mirror.lamps') }, 'frost.bells': { npc: 'frost.qingnu' },
  'vista.bells': { npc: 'vista.houyi', done: LIT('vista.spiral') }, 'moon.gate': { npc: 'moon.yutu', done: (s) => s.seen.has('keeper:yutu') && s.seen.has('keeper:wugang') },
};
// and before a duel: her keeper is right there and says how it goes (done: they have met)
for (const r of ['pillars', 'ridge', 'maple', 'wisteria', 'lanterns', 'mirror', 'frost', 'vista']) { const npc = ASIDE[r + '.bells'].npc, who = npc.slice(r.length + 1); ASIDE[r + '.gate'] = { npc, done: (s) => s.seen.has('keeper:' + who) }; }
const BELLS = Object.create(null); for (const b of W.bells) (BELLS[b.region] || (BELLS[b.region] = [])).push(b);
const NONE = [], bellsOf = (id) => BELLS[id] || NONE;
const STAIR = W.lanes.find((l) => l.need === 'way.moonstair') || null, ROAD = W.lanes.find((l) => l.need === 'way.fair') || null; // up to the moon, and home from it
const STEP = Object.create(null), ALL = [], ST = Object.create(null), KEEPS = Object.create(null); // KEEPS: who → her gate

const put = (o, kind, id, name, x, y, z, r) => { o.kind = kind; o.id = id; o.name = name; o.x = x; o.y = y; o.z = z; o.r = r; return o; };
const atBell = (b, o) => put(o, 'bell', b.id, nameOf(b.name), b.pos.x, b.pos.y, b.pos.z, 9);
const personName = (who) => (has('npc.' + who + '.name') ? T('npc.' + who + '.name') : WB.cast && WB.cast.name ? WB.cast.name(who) || '' : '');
const atNpc = (n, o) => put(o, 'npc', n.id, personName(n.who), n.pos.x, n.pos.y + (WB.verbs ? WB.verbs.npcHead(n) : 1.45), n.pos.z, 13);
const atGate = (g, o) => put(o, 'gate', g.id, nameOf(g.name), g.arena.x, g.arena.y + Math.min(16, Math.max(6, (g.spawn ? g.spawn.y : g.arena.y) - g.arena.y)), g.arena.z, g.trigger);
const atCourse = (c, o) => put(o, 'course', c.id, nameOf(c.name) || T('quest.course', nameOf((W.get('region', c.region) || {}).name)), c.pts[0].x, c.pts[0].y, c.pts[0].z, c.r + 4);
const atRegion = (r, y, o) => put(o, 'place', r.id, nameOf(r.name), r.x, y, r.z, 60);

/** The unrung bell she should take next out of `list`: the nearest; the one already chosen is kept until another is clearly nearer. */
function pickBell(s, list) {
  const P = s.p.pos, q = s.quest; let best = null, bd = Infinity, keep = null, kd = Infinity;
  for (let i = 0; i < list.length; i++) {
    const b = list[i]; if (s.visited.has(b.id)) continue;
    const d = hyp(b.pos.x - P.x, b.pos.y - P.y, b.pos.z - P.z);
    if (b.id === q.bell) { keep = b; kd = d; }
    if (d < bd) { bd = d; best = b; }
  }
  if (keep && bd > kd * 0.6 - 10) return keep;
  if (best) q.bell = best.id;
  return best;
}
const rung = (s, list) => { let n = 0; for (let i = 0; i < list.length; i++) if (s.visited.has(list[i].id)) n++; return n; };

function mk(station, name, kind, done, target, count) {
  const id = station + '.' + name, st = { id, act: ST[station].act, station, kind, text: 'quest.' + id, tag: 'quest.' + id + '.s', done, target };
  if (count) st.count = count;
  if (ASIDE[id]) st.aside = { npc: ASIDE[id].npc, text: 'quest.' + id + '.a', done: ASIDE[id].done || null };
  STEP[id] = st; ALL.push(st); ST[station].steps.push(st); return st;
}
const fl = (name) => (s) => s.quest.flags.has(name);
for (const a of ACTS) for (const id of a.stations) {
  const g = GATE[id] ? W.get('gate', GATE[id]) : null, who = g ? g.boss : id === 'terraces' ? 'niulang' : null, B = bellsOf(id), R = W.get('region', id);
  ST[id] = { id, act: a.id, gate: g ? g.id : null, who, steps: [] };
  if (g) KEEPS[g.boss] = g.id;
  if (id === 'home') {
    mk(id, 'rise', 'go', (s) => s.quest.flags.has('rise') || s.visited.size > 0 || s.won.size > 0, (s, o) => put(o, 'place', 'home.torii', '', 0, 13, -118, 16));
    for (const n of ['bamboo', 'tower', 'pond']) { const b = W.get('bell', n); if (b) mk(id, n, 'bells', (s) => s.visited.has(n), (s, o) => atBell(b, o)); }
  } else if (id === 'moon') {
    mk(id, 'stair', 'stair', (s) => s.lit.has('way.moonstair') || s.visited.size >= W.bells.length, (s, o) => { const b = pickBell(s, W.bells); return b ? atBell(b, o) : null; }, (s) => [s.visited.size, W.bells.length]);
    mk(id, 'climb', 'climb', (s) => s.lit.has('moon.arrived') || s.won.has('moonhall'), stairs);
  } else if (id === 'fair') {
    const t = FAIR && FAIR.tree, h = FAIR && FAIR.hers;
    if (t) { mk(id, 'go', 'go', fl('fair.go'), homeward); mk(id, 'tree', 'talk', fl('fair.tree'), (s, o) => put(o, 'place', 'fair.seat', T('quest.fair.tree.s'), h.pos.x, h.pos.y + 1.6, h.pos.z, 7)); }
  } else {
    mk(id, 'go', 'go', (s) => s.seen.has(id) || rung(s, B) > 0 || !!g && s.won.has(g.id), (s, o) => { const b = pickBell(s, B); return b ? put(o, 'place', id, nameOf(R.name), b.pos.x, b.pos.y, b.pos.z, 60) : g ? put(atGate(g, o), 'place', id, nameOf(R.name), o.x, o.y, o.z, 60) : atRegion(R, 90, o); });
    if (B.length) mk(id, 'bells', 'bells', (s) => rung(s, B) >= B.length, (s, o) => { const b = pickBell(s, B); return b ? atBell(b, o) : null; }, (s) => [rung(s, B), B.length]);
  }
  if (g) mk(id, 'gate', 'duel', (s) => s.won.has(g.id), (s, o) => atGate(g, o));
  if (id === 'terraces') { const n = W.get('npc', 'terraces.niulang'); mk(id, 'talk', 'talk', fl('terraces.talk'), (s, o) => atNpc(n, o)); }
}
/** The end of a station: its duel is won, its word is said. A bell left behind does not hold the story up (moon.stair asks for it). */
const passed = (s, id) => { const L = ST[id].steps, z = L[L.length - 1]; return !z || z.done(s); };
const firstOf = (s, id) => { const L = ST[id].steps; for (let i = 0; i < L.length; i++) if (!L[i].done(s)) return L[i]; return null; };

/** 月阶: she sees the moon as her goal, and is led along the stair: its foot from afar, a point a little ahead of her once she is on it. */
const sp = { x: 0, y: 0, z: 0 };
function stairs(s, o) {
  const P = s.p.pos, M0 = W.MOON; put(o, 'place', 'moon', nameOf((W.get('region', 'moon') || {}).name), 75, 381, 1343, 40);
  if (M0 && !STAIR) return put(o, 'place', 'moon', o.name, M0.x, M0.y + 14, M0.z - 30, 40);
  let bt = 0, bd = Infinity; for (let i = 0; i <= 40; i++) { S.lanePoint(STAIR, i / 40, sp); const d = hyp(sp.x - P.x, sp.y - P.y, sp.z - P.z); if (d < bd) { bd = d; bt = i / 40; } }
  S.lanePoint(STAIR, 1, sp); o.x = sp.x; o.y = sp.y; o.z = sp.z;
  S.lanePoint(STAIR, Math.min(1, bt + (bd < 26 ? 0.12 : 0.02)), sp); o.vx = sp.x; o.vy = sp.y; o.vz = sp.z; o.led = true; return o;
}

/** 归途: the free stool under the lantern tree; near the moon she is led onto the road that the winds have laid down to it. */
function homeward(s, o) {
  const P = s.p.pos, h = FAIR.hers.pos; put(o, 'place', 'fair', T('act.coda.t'), h.x, h.y + 4, h.z, 20);
  if (!ROAD || !s.lit.has('way.fair') || s.p.lane) return o;
  let bt = 0, bd = Infinity; for (let i = 0; i <= 8; i++) { S.lanePoint(ROAD, i * 0.02, sp); const d = hyp(sp.x - P.x, sp.y - P.y, sp.z - P.z); if (d < bd) { bd = d; bt = i * 0.02; } }
  if (bd > 300) return o;
  S.lanePoint(ROAD, bt + (bd < 22 ? 0.035 : 0), sp); o.vx = sp.x; o.vy = sp.y; o.vz = sp.z; o.led = clear(P.x, P.y, P.z, sp.x, sp.y, sp.z, 0); return o;
}

// ------------------------------------------------------------------ after the main line: something is always worth a flight
const FREE = {
  carry: { id: 'free.carry', kind: 'free', act: 'coda', station: 'free', text: 'quest.free.carry', tag: 'quest.free.carry.s', done: (s) => !s.quest.carry, target: (s, o) => second(s, o) },
  errand: { id: 'free.errand', kind: 'free', act: 'coda', station: 'free', text: 'quest.free.errand', tag: 'quest.free.errand.s', done: (s) => !s.quest.avail.length, target: (s, o) => { const e = ERRAND[s.quest.free.id], n = e && W.get('npc', e.from); return n ? atNpc(n, o) : null; } },
  course: { id: 'free.course', kind: 'free', act: 'coda', station: 'free', text: 'quest.free.course', tag: 'quest.free.course.s', done: () => false, target: (s, o) => { const c = W.get('course', s.quest.free.id); return c ? atCourse(c, o) : null; } },
  asks: { id: 'free.asks', kind: 'free', act: 'coda', station: 'free', text: 'quest.free.asks', tag: 'quest.free.asks.s', done: () => false, target: (s, o) => { const g = W.get('gate', s.quest.free.id); return g ? atGate(g, o) : null; } },
  none: { id: 'free', kind: 'free', act: 'coda', station: 'free', text: 'quest.free', tag: 'quest.free.s', done: () => false, target: () => null },
};
for (const k in FREE) STEP[FREE[k].id] = FREE[k];
/** The nearest unfinished thing of value: an errand in hand, somebody with a word for her, a course never flown, a keeper with open requests. */
function roam(s) {
  const q = s.quest, P = s.p.pos, F = q.free; if (q.carry) return FREE.carry;
  let best = null, id = '', bd = Infinity;
  const at = (step, key, p, k) => { const d = hyp(p.x - P.x, p.z - P.z) * k; if (d < bd) { bd = d; best = step; id = key; } }; // (called when the world changed, not per frame)
  for (const e of q.avail) at(FREE.errand, e, W.get('npc', ERRAND[e].from).pos, F.id === e ? 0.2 : 0.25); // (a word still to be carried comes before anything else, unless that is right here)
  for (const c of W.courses) if (!s.lit.has(c.id) && c.pts.length) at(FREE.course, c.id, c.pts[0], F.id === c.id ? 0.6 : 1);
  const A = WB.score && WB.score.asks ? WB.score.asks(s) : null;
  if (A) for (const g of W.gates) { const a = A[g.boss]; if (s.won.has(g.id) && a && a.some && a.some((x) => !x)) at(FREE.asks, g.id, g.arena, F.id === g.id ? 0.9 : 1.5); }
  F.id = id; return best || FREE.none;
}

// ================================================================== 捎话: ten errands
const nHome = {}; for (const n of W.npcs) if (!n.quest && !nHome[n.who]) nHome[n.who] = n.id;
nHome.xianyue = 'home.xianyue';
const won = (g) => (s) => s.won.has(g), moon = (s) => s.lit.has('moon.arrived') || s.won.has('moonhall');
const at = W.MIRROR && W.MIRROR.pendant ? W.MIRROR.pendant : { x: 1430, y: 40.5, z: 484 };
const ERRANDS = [
  { id: 'rope', from: 'home.liezi', to: 'pillars.fengbo', rule: 'free', need: won('moongate') },
  { id: 'leaf', from: 'maple.tiye', to: 'home.xiang', rule: 'wind', need: won('maplegate') },
  { id: 'twig', from: 'ridge.shangui', to: 'mirror.jingwei', rule: 'own', need: won('ridgegate') },
  { id: 'thread', from: 'wisteria.zhinu', to: 'terraces.niulang', rule: 'calm', need: won('wisteriagate') },
  { id: 'frost', from: 'frost.qingnu', to: 'maple.tiye', rule: 'high', need: won('frostgate') },
  { id: 'pearl', from: 'home.luoshen', to: 'home.luoshen', rule: 'find', need: (s) => s.visited.has('pond'), at },
  { id: 'card', from: 'lanterns.huxian', to: ['home.liezi', 'ridge.shangui', 'frost.qingnu'], rule: 'free', need: won('lanternsgate') },
  { id: 'drug', from: 'moon.yutu', to: 'terraces.niulang', rule: 'calm', need: moon },
  { id: 'flower', from: 'moon.wugang', to: 'home.xianyue', rule: 'calm', need: (s) => moon(s) && s.won.has('moongate') },
  { id: 'arrow', from: 'vista.houyi', to: 'moon.change', rule: 'free', need: won('vistagate') },
];
/** A keeper who stands right under her own arena (山鬼, 题叶人): the duel begins above her, not before her, so that one can talk to her first. */
for (const g of W.gates) { const n = W.get('npc', nHome[g.boss]); if (n && !n.quest && hyp(n.pos.x - g.arena.x, n.pos.z - g.arena.z) < g.trigger + 6 && n.pos.y < g.arena.y - 20) g.floor = n.pos.y + 15; }
const ERRAND = Object.create(null), DELICATE = { wind: 1, own: 1, calm: 1, high: 1 }, NEWS = {};
const keysOf = (base) => { const out = []; for (let i = 1; i < 9 && has(base + '.' + i); i++) out.push(base + '.' + i); return out; };
for (const e of ERRANDS) {
  ERRAND[e.id] = e; e.gift = e.id; NEWS[e.id] = 'new.' + e.id; e.giver = W.get('npc', e.from).who; e.takers = (Array.isArray(e.to) ? e.to : [e.to]).map((id) => (W.get('npc', id) || { who: id.split('.').pop() }).who);
  e.ask = keysOf('errand.' + e.id + '.ask'); e.ok = keysOf('errand.' + e.id + '.ok');
}
const holds = (s, id) => s.quest.err[id] === 1;
const delicateInHand = (s) => { for (let i = 0; i < ERRANDS.length; i++) if (DELICATE[ERRANDS[i].rule] && holds(s, ERRANDS[i].id)) return true; return false; };
/** Would this giver give it to her now? (one delicate thing at a time; at the fair they have come to sit, not to ask: there everybody has a line of their own) */
const offers = (s, e) => !s.quest.err[e.id] && !fairOn(s) && e.need(s) && !(DELICATE[e.rule] && delicateInHand(s));
const wants = (s, e, who) => holds(s, e.id) && e.takers.includes(who) && !(e.rule === 'find' && !s.quest.got[e.id]) && !(e.id === 'card' && s.quest.got.card.includes(nHome[who]));
function available(s) { return s.quest ? s.quest.avail : NONE; }
const moved = (s) => { const q = s.quest; hand(s); q.ver++; q.avail = ERRANDS.filter((e) => offers(s, e)).map((e) => e.id); }; // something changed hands

/** What the tags, the staff and the rule look at: the delicate thing first, else the latest one. */
function hand(s) {
  const q = s.quest, H = q.hand; let id = null;
  for (let i = H.length - 1; i >= 0; i--) { if (!holds(s, H[i])) { H.splice(i, 1); continue; } if (!id || (DELICATE[ERRAND[H[i]].rule] && !DELICATE[ERRAND[id].rule])) id = H[i]; }
  for (const e of ERRANDS) if (holds(s, e.id) && !H.includes(e.id)) { H.push(e.id); if (!id || DELICATE[e.rule]) id = e.id; }
  if (!id) q.carry = null;
  else if (!q.carry || q.carry.id !== id) q.carry = { id, k: 1, t: 0, warn: false, rule: ruleOf(s, id), rest: 0 };
  else q.carry.rule = ruleOf(s, id);
}
const ruleOf = (s, id) => { const e = ERRAND[id]; return e.rule === 'find' && s.quest.got[id] ? 'free' : e.rule; };
function take(s, id) {
  const q = s.quest, e = ERRAND[id]; if (!q || !e || q.err[id]) return false;
  q.err[id] = 1; q.flags.add('ask.' + id); q.flags.add(NEWS[id]); q.hand.push(id); moved(s); q.quiet = 0; emit(s, 'errand.take:' + id); return true;
}
function drop(s, id, why) {
  const q = s.quest; if (!q || q.err[id] !== 1) return false;
  delete q.err[id]; if (id === 'card') q.got.card.length = 0; else delete q.got[id]; moved(s); emit(s, 'errand.lost:' + id); return true;
}
/** Hand it over. An invitation is one of three; the third one makes the errand. → true when the errand is done */
function give(s, id, npc) {
  const q = s.quest, e = ERRAND[id]; if (!q || q.err[id] !== 1) return false;
  if (id === 'card') { const n = nHome[(W.get('npc', npc) || { who: '' }).who] || npc; if (!e.to.includes(n)) return false; if (!q.got.card.includes(n)) q.got.card.push(n); if (q.got.card.length < e.to.length) { q.ver++; return false; } }
  q.err[id] = 2; moved(s); q.quiet = 0; emit(s, 'errand.done:' + id); paper(s, e.gift); return true;
}
function carryStep(s, dt) {
  const q = s.quest, c = q.carry, p = s.p, dashed = p.dashLeft > q.dl; q.dl = p.dashLeft; const knock = q.bump; q.bump = 0;
  if (s.phase !== 'explore' || q.scene || s.talk) return;
  if (q.err.pearl === 1 && !q.got.pearl && hyp(p.pos.x - at.x, p.pos.y - at.y, p.pos.z - at.z) < Q.glint) { // the pendant is found whatever else she carries
    q.got.pearl = 1; if (c && c.id === 'pearl') c.rule = 'free'; q.ver++; q.quiet = 0; tell(s, T('errand.pearl.found'), 5); emit(s, 'errand.found:pearl');
  }
  if (!c) return; c.t += dt; let d = 0;
  if (c.rule === 'wind') { if (p.windOn || p.lane) d = dt / 1.5; else if (c.t > Q.grace) d = -dt / 5; }
  else if (c.rule === 'high') d = p.pos.y < Q.low ? -dt / 14 : dt / 6;
  else if (c.rule === 'calm') { const hits = (dashed ? 1 : 0) + (knock > Q.bump && !p.lane && c.rest < 0.7 ? 1 : 0); if (hits) { d = -Q.shake * hits; c.rest = 1; } else if (c.rest > 0) c.rest -= dt; else d = 0.1 * dt; } // two shocks within two seconds and it is gone
  else return;
  c.k = Math.min(1, c.k + d); const w = c.rule === 'calm' ? Q.warnCalm : Q.warn;
  if (c.k <= 0) { drop(s, c.id); return; }
  if (!c.warn && c.k < w) { c.warn = true; emit(s, 'errand.warn:' + c.id); } else if (c.warn && c.k > w + 0.15) c.warn = false;
}
/** A wind lane would take her. With the bird's twig in her hands it lets her go by (the moon stair is no wind lane). */
function refuse(s, lane) {
  const q = s.quest; if (!q || q.err.twig !== 1 || lane.need === 'way.moonstair') return false;
  if (s.clock - q.nolane > 7) { q.nolane = s.clock; emit(s, 'errand.nolane'); }
  return true;
}
/** The glint in the shallow water, while the pendant is looked for. */
function glint(s) { const q = s.quest; return q && q.err.pearl === 1 && !q.got.pearl ? at : null; }
const lamps = (s) => { let n = 0; if (s.quest) for (const e of ERRANDS) if (s.quest.err[e.id] === 2) n++; return n; };

// ================================================================== 花纸: what the cape and the wake are cut from. [cape, trim, accent], trail [head, tail]: [L, C, h] as in colour.js
const P = (id, src, c, motif, trail) => ({ id, name: 'paper.' + id, src, c, motif, trail });
const PAPERS = [
  P('own', 'own', [[0.95, 0.020, 85], [0.64, 0.170, 28], [0.42, 0.090, 262]], 'bell', [[0.97, 0.020, 90], [0.80, 0.080, 215]]),
  P('rope', 'errand:rope', [[0.90, 0.050, 84], [0.62, 0.090, 62], [0.48, 0.080, 40]], 'check', [[0.93, 0.050, 88], [0.74, 0.090, 66]]),
  P('leaf', 'errand:leaf', [[0.66, 0.180, 32], [0.90, 0.090, 90], [0.44, 0.110, 25]], 'leaf', [[0.86, 0.120, 75], [0.66, 0.180, 32]]),
  P('twig', 'errand:twig', [[0.70, 0.090, 158], [0.91, 0.070, 112], [0.46, 0.060, 60]], 'twig', [[0.90, 0.090, 120], [0.66, 0.090, 165]]),
  P('thread', 'errand:thread', [[0.96, 0.014, 60], [0.60, 0.200, 27], [0.60, 0.200, 27]], 'line', [[0.62, 0.200, 27], [0.94, 0.030, 40]]),
  P('frost', 'errand:frost', [[0.93, 0.030, 220], [0.74, 0.080, 235], [0.98, 0.006, 220]], 'snow', [[0.98, 0.010, 215], [0.80, 0.070, 232]]),
  P('pearl', 'errand:pearl', [[0.78, 0.080, 195], [0.95, 0.030, 170], [0.90, 0.090, 95]], 'wave', [[0.96, 0.040, 120], [0.76, 0.090, 200]]),
  P('card', 'errand:card', [[0.60, 0.190, 26], [0.86, 0.130, 88], [0.95, 0.020, 85]], 'card', [[0.90, 0.120, 88], [0.62, 0.190, 27]]),
  P('drug', 'errand:drug', [[0.91, 0.045, 150], [0.98, 0.006, 90], [0.68, 0.140, 12]], 'hare', [[0.97, 0.020, 130], [0.82, 0.080, 155]]),
  P('flower', 'errand:flower', [[0.52, 0.070, 160], [0.88, 0.150, 88], [0.95, 0.090, 95]], 'flower', [[0.92, 0.140, 90], [0.62, 0.080, 160]]),
  P('arrow', 'errand:arrow', [[0.94, 0.024, 72], [0.34, 0.030, 60], [0.62, 0.180, 34]], 'arrow', [[0.95, 0.030, 75], [0.62, 0.060, 60]]),
  P('xianyue', 'asks:xianyue', [[0.42, 0.090, 275], [0.88, 0.130, 88], [0.95, 0.060, 95]], 'lamp', [[0.93, 0.110, 90], [0.52, 0.110, 278]]),
  P('fengbo', 'asks:fengbo', [[0.76, 0.080, 225], [0.94, 0.030, 95], [0.60, 0.120, 48]], 'wind', [[0.95, 0.030, 200], [0.72, 0.100, 228]]),
  P('shangui', 'asks:shangui', [[0.58, 0.100, 158], [0.86, 0.110, 125], [0.60, 0.170, 5]], 'vine', [[0.88, 0.110, 130], [0.56, 0.100, 165]]),
  P('tiye', 'asks:tiye', [[0.90, 0.070, 78], [0.60, 0.180, 30], [0.40, 0.050, 40]], 'letter', [[0.92, 0.090, 82], [0.64, 0.180, 32]]),
  P('zhinu', 'asks:zhinu', [[0.72, 0.110, 308], [0.94, 0.040, 330], [0.86, 0.110, 90]], 'cloud', [[0.95, 0.050, 330], [0.70, 0.130, 305]]),
  P('huxian', 'asks:huxian', [[0.70, 0.170, 52], [0.96, 0.030, 85], [0.52, 0.170, 28]], 'fire', [[0.92, 0.120, 85], [0.68, 0.190, 45]]),
  P('jingwei', 'asks:jingwei', [[0.56, 0.110, 245], [0.95, 0.018, 220], [0.64, 0.190, 30]], 'sea', [[0.92, 0.050, 215], [0.54, 0.120, 248]]),
  P('qingnu', 'asks:qingnu', [[0.96, 0.014, 230], [0.66, 0.080, 245], [0.80, 0.080, 330]], 'six', [[0.99, 0.006, 230], [0.72, 0.090, 245]]),
  P('houyi', 'asks:houyi', [[0.36, 0.040, 45], [0.68, 0.190, 40], [0.90, 0.130, 90]], 'sun', [[0.92, 0.140, 88], [0.62, 0.200, 34]]),
  P('change', 'asks:change', [[0.90, 0.030, 285], [0.94, 0.090, 95], [0.62, 0.100, 285]], 'moon', [[0.97, 0.060, 98], [0.74, 0.090, 288]]),
  P('all', 'end', [[0.94, 0.030, 350], [0.80, 0.120, 145], [0.70, 0.160, 10]], 'winds', [[0.90, 0.090, 350], [0.86, 0.110, 135]]),
];
const PAPER = Object.create(null); for (const p of PAPERS) PAPER[p.id] = p;
function paper(s, id) { const q = s.quest; if (!PAPER[id] || q.papers.has(id)) return false; q.papers.add(id); emit(s, 'paper.new:' + id); return true; }
function wear(s, id) { const q = s.quest; if (!q || !q.papers.has(id) || q.wear === id) return false; q.wear = id; emit(s, 'paper.wear:' + id); return true; }

// ================================================================== who is where
const fairOn = (s) => { const f = s.quest && s.quest.flags; return !!f && f.has('fair.on') && !f.has('fair.over'); };
/** Is this person here now? (the picture and 凝 ask) — the guests sit at the fair or live at home, never both. */
function present(s, npc) {
  if (!npc) return true; const q = s && s.quest; if (!q) return !npc.quest;
  const f = fairOn(s);
  if (!npc.quest) return !(f && GUEST[npc.who]);
  if (npc.id === 'home.xianyue') return s.won.has('moongate') && !f && !(s.phase !== 'explore' && s.gate && s.gate.id === 'moongate');
  return f;
}
/** Where this person is now, whichever of the two entries is asked for; null = not to be met yet (弦月 before her duel). */
const homeOf = (s, id) => { const n = W.get('npc', id); if (!n) return null; const h = GUEST[n.who] ? W.get('npc', fairOn(s) ? 'fair.' + n.who : nHome[n.who]) || n : n; return h.id === 'home.xianyue' && !s.won.has('moongate') ? null : h; };

// ================================================================== what people say
/** The station she is sent to after `from`: the next one in story order; then the bells that are left; then the moon. → [key, args|null] */
function refer(s, from) {
  for (const a of ACTS) for (const id of a.stations) if (id !== 'home' && id !== 'moon' && id !== 'fair' && id !== from && !passed(s, id)) return ['to.' + id, null];
  const n = W.bells.length - s.visited.size;
  return n > 0 ? ['to.bells', [WB.text.lang && WB.text.lang() === 'en' ? n : cn(n)]] : s.won.has('moonhall') ? null : ['to.moon', null];
}
const DIG = '零一二三四五六七八九十';
const cn = (n) => (n <= 10 ? (n === 2 ? '两' : DIG[n]) : n < 20 ? '十' + DIG[n - 10] : '二十' + (n > 20 ? DIG[n - 20] : ''));
/** What this person has to say of the journey when a talk begins; null = the usual lines. A question only: nothing changes. */
function linesFor(s, npc) {
  const q = s.quest; if (!q || !npc) return null; const who = npc.who;
  for (const e of ERRANDS) if (wants(s, e, who)) return { kind: 'ok', keys: e.id === 'card' ? ['errand.card.ok.' + who] : e.ok, errand: e.id };
  if (who === 'niulang' && !q.flags.has('terraces.talk') && rung(s, bellsOf('terraces')) >= bellsOf('terraces').length) { const r = refer(s, 'terraces'); return { kind: 'ok', keys: r ? ['win.niulang.1', 'win.niulang.2', r[0]] : ['win.niulang.1', 'win.niulang.2'], args: r && r[1], flag: 'terraces.talk' }; }
  for (const e of ERRANDS) if (e.giver === who && offers(s, e)) return { kind: 'ask', keys: q.flags.has('ask.' + e.id) ? [e.id === 'thread' ? e.ask[0] : e.ask[e.ask.length - 1]] : e.ask, errand: e.id }; // (asked again: only how it wants to be flown)
  if (npc.quest && npc.id !== 'home.xianyue') return null; // (at the fair everyone has a line of their own)
  if (q.after !== who && delicateInHand(s)) for (const e of ERRANDS) if (e.giver === who && !q.err[e.id] && DELICATE[e.rule] && e.need(s)) return { kind: 'after', keys: ['errand.full'] }; // one delicate thing at a time, and they say so
  if (who === 'huxian' && q.err.card === 2 && !q.flags.has('card.back')) return { kind: 'after', keys: ['errand.card.back'], flag: 'card.back' };
  if (KEEPS[who] && s.won.has(KEEPS[who]) && has('npc.' + who + '.after') && q.after !== who) return { kind: 'after', keys: ['npc.' + who + '.after'] };
  return null;
}
/** verbs.js picks among the people within reach before her (cos: how straight she looks at this one). One she came for, or who has something to say, counts as nearer. */
function near(s, npc, cos) {
  const q = s.quest, p = q.pin, w = cos === undefined ? 1 : 1 + 3 * (1 - cos); if (p && (p.id === npc.id || (p.kind === 'errand' && ERRAND[p.id] && (q.err[p.id] === 1 ? ERRAND[p.id].takers.includes(npc.who) && !(p.id === 'card' && q.got.card.includes(nHome[npc.who])) : ERRAND[p.id].giver === npc.who)))) return 0.12 * w;
  const L = linesFor(s, npc); return L && L.kind !== 'after' ? 0.3 * w : w;
}
/** verbs.js: a talk has begun (s.talk is set), or goes on (again). Lines of the journey come first and run as a scene; an after-word takes the
    first line's place. → true when a scene begins */
function talk(s, npc, again) {
  const q = s.quest; if (!q) return false; if (npc.id.indexOf('fair.') === 0) q.chat.add(npc.who);
  if (q.scene) return false; const L = linesFor(s, npc); if (!L || !L.keys.length || (again && L.kind === 'after')) return false;
  s.talk.key = L.keys[0]; s.talk.story = 1; s.talk.t = 0;
  if (L.kind === 'after') { if (L.flag) q.flags.add(L.flag); q.after = npc.who; return false; }
  scene(s, npc.who, npc.id, L.keys, L.kind, L); return true;
}
/** Is 凝's key turning the lines of a story now? Then the usual lines wait. */
const telling = (s, npc) => !!(s.quest && s.quest.scene && s.quest.scene.npc === npc.id);
function hold(k, args) { const en = WB.text.lang && WB.text.lang() === 'en', t = args ? T(k, ...args) : T(k); return Math.max(Q.line + t.length * (en ? Q.perEn : Q.perZh), Q.see + (en ? t.split(/\s+/).length / Q.enS : (t.match(/[\u3400-\u9fff]/g) || '').length / Q.zhS)); }
function scene(s, who, npc, keys, kind, L) {
  const args = (L && L.args) || null;
  s.quest.scene = { who, npc: npc || null, keys, args, i: 0, t: 0, kind, hold: hold(keys[0], args), errand: (L && L.errand) || null, give: (L && L.give) || null, take: (L && L.take) || null, flag: (L && L.flag) || null };
  s.quest.quiet = 0; emit(s, 'quest.scene:' + (who || '-'));
}
/** The next line, or the end of the scene (what was promised in it happens then). */
function next(s) {
  const q = s.quest, c = q && q.scene; if (!c) return false;
  if (++c.i < c.keys.length) { c.t = 0; c.hold = hold(c.keys[c.i], c.args); if (c.npc && s.talk && s.talk.npc === c.npc) { s.talk.key = c.keys[c.i]; s.talk.t = 0; } emit(s, 'quest.line'); return true; }
  close(s); return true;
}
function close(s) {
  const q = s.quest, c = q.scene; if (!c) return; q.scene = null; q.ver++;
  if (c.flag) q.flags.add(c.flag);
  if (c.kind === 'ask' && c.errand) take(s, c.errand); else if (c.kind === 'ok' && c.errand) give(s, c.errand, c.npc);
  if (c.take) take(s, c.take); if (c.give) give(s, c.give, c.npc);
  emit(s, 'quest.scene.end');
  if (c.npc && s.talk && s.talk.npc === c.npc && s.phase === 'explore') talk(s, W.get('npc', c.npc), true); // they are still talking: her last words after the duel, then the thing she waits for, then what she asks
}
/** After a duel: her last words, 后羿's arrow and its arrival, and where to go. */
function winScene(s, gate) {
  const g = W.get('gate', gate), who = g.boss, q = s.quest, L = { flag: 'told.' + gate }; let keys = keysOf('win.' + who);
  if (who === 'houyi' && !q.err.arrow) { keys = keys.concat(ERRAND.arrow.ask); L.take = 'arrow'; }
  if (who === 'change' && holds(s, 'arrow')) { keys = keys.slice(0, 1).concat(ERRAND.arrow.ok, keys.slice(1)); L.give = 'arrow'; }
  const st = Object.keys(GATE).find((k) => GATE[k] === gate), r = who === 'change' ? null : refer(s, st); if (r) { keys = keys.concat(r[0]); L.args = r[1]; }
  if (!keys.length) { q.flags.add(L.flag); return; }
  scene(s, who, nHome[who] || null, keys, 'win', L);
}

// ================================================================== the next step
/** The step the story asks for: the fair when it is on, else the first station not yet passed; its bells first, then its duel. */
function story(s) {
  if (fairOn(s) && !s.quest.flags.has('fair.tree')) return firstOf(s, 'fair');
  for (const a of ACTS) for (const id of a.stations) if (id !== 'fair' && !passed(s, id)) return firstOf(s, id);
  if (!s.quest.flags.has('fair.tree') && s.won.has('moonhall') && ST.fair.steps.length) return firstOf(s, 'fair');
  return roam(s);
}
function compute(s) {
  const q = s.quest, st = story(s), id = q.reg;
  if (id && ST[id] && id !== 'fair' && st.station !== id && !(fairOn(s) && !q.flags.has('fair.tree')) && !(id === 'moon' && !s.lit.has('moon.arrived'))) { const here = firstOf(s, id); if (here && here.id !== 'moon.stair') return here; }
  return st;
}
function current(s) { const q = s.quest; if (!q || s.phase === 'fight') return null; return q.cur || (q.cur = compute(s)); }

/** Everything that follows from the world as it is now. quiet = a loaded journey: note it, say nothing. */
function evaluate(s, quiet) {
  const q = s.quest, out = q.out, f = q.flags;
  for (const id of s.visited) if (!q.flowers.includes(id)) { q.flowers.push(id); q.quiet = 0; if (!quiet) emit(s, 'flower:' + q.flowers.length); }
  for (const g of s.won) if (!q.won.has(g)) { q.won.add(g); q.quiet = 0; if (W.get('gate', g)) { if (quiet) f.add('told.' + g); else if (!f.has('told.' + g)) q.want.push(g); } }
  for (let i = 0; i < ALL.length; i++) { const st = ALL[i]; if (!q.done.has(st.id) && st.done(s)) { q.done.add(st.id); q.quiet = 0; if (!quiet) out.push('quest:' + st.id); } }
  for (const a of ACTS) {
    let all = a.stations.length > 0;
    for (const id of a.stations) { if (!passed(s, id) || !ST[id].steps.length) all = false; else if (!q.stations.has(id) && !firstOf(s, id)) { q.stations.add(id); if (!quiet) out.push('quest.station:' + id); } }
    if (all && !f.has('end.' + a.id)) { f.add('end.' + a.id); if (!quiet) out.push('quest.act.end:' + a.id); }
  }
  q.avail = ERRANDS.filter((e) => offers(s, e)).map((e) => e.id);
  for (const e of ERRANDS) if (!q.err[e.id] && !f.has(NEWS[e.id]) && e.need(s)) { f.add(NEWS[e.id]); if (!quiet) out.push('errand.new:' + e.id); }
  const st0 = story(s), st = q.cur = compute(s), begun = (a) => a.stations.some((id) => { const L = ST[id].steps; for (let i = L[0] && L[0].kind === 'go' ? 1 : 0; i < L.length; i++) if (L[i].count ? L[i].kind === 'bells' && L[i].count(s)[0] > 0 : L[i].done(s)) return true; return false; });
  for (const a of ACTS) if (!f.has('act.' + a.id) && (st0.act === a.id && st0.station !== 'free' || begun(a))) { f.add('act.' + a.id); if (!quiet) out.push('quest.act:' + a.id); }
  if (st.id !== q.step) { q.step = st.id; if (!quiet) out.push('quest.next:' + st.id); }
  q.act = st.act;
}
const sig = (s) => s.visited.size + 32 * (s.won.size + 16 * (s.lit.size + 16384 * (s.seen.size + 2048 * s.quest.ver)));

// ================================================================== where to: target, pins, the way round a rock
/** Is the straight way from a to b free (the last `stop` metres are the thing's own surroundings)? */
function clear(ax, ay, az, bx, by, bz, stop) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = hyp(dx, dy, dz), n = Math.ceil((L - stop) / 3); if (n <= 0) return true;
  for (let i = 1; i <= n; i++) { const t = i * 3 / L; if (t >= 1) break; if (W.inside(ax + dx * t, ay + dy * t, az + dz * t, 1.6)) return false; }
  return true;
}
const APP = new Map(), OUT = [46, 105, 190]; let stamp = 0;
/** Open points round a place: on the free straight lines out of it, 46, 105 and 190 m away. Found once, when the place is first hidden from her, `n` directions
    at a time (none given: all), so that no frame waits for it. → {a: points, done} */
function approaches(key, x, y, z, n) {
  let e = APP.get(key); if (!e) APP.set(key, e = { a: [], i: 0, pass: 0, done: false }); const a = e.a;
  for (let k = n || Infinity; k > 0 && !e.done; k--) {
    const pass = e.pass, N = pass ? 420 : 60, i = e.i++; if (e.i >= N) { e.i = 0; e.pass++; } // (somebody in a hall, a bell in a cave: a finer look for the door)
    const dy = 1 - 1.55 * (i + 0.5) / N, r = Math.sqrt(Math.max(0, 1 - dy * dy)), th = i * 2.399963, dx = Math.cos(th) * r, dz = Math.sin(th) * r; let L = 200;
    for (let t = 4; t <= 200; t += t < 40 ? 2 : 3) if (W.inside(x + dx * t, y + dy * t, z + dz * t, pass > 1 ? 1.2 : pass ? 1.65 : 2.2)) { L = t - 7; break; }
    for (const R of OUT) { const d = Math.min(L, R), py = y + dy * d; if (d < 22 || py < W.FLOOR_Y + 8 || py > W.CEIL_Y - 12) break; a.push({ x: x + dx * d, y: py, z: z + dz * d, d, n: 0 }); if (d < R) break; }
    if (e.i === 0 && (e.pass > 2 || a.length >= 6)) e.done = true;
  }
  return e;
}
/** Fills o.vx vy vz: the thing itself when the way is free, else the open point beside it that brings her there soonest; nothing in sight: up. */
function nav(s, o) {
  if (o.led) { o.led = false; return o; }
  const N = s.quest.nav, P = s.p.pos, d = hyp(o.x - P.x, o.y - P.y, o.z - P.z);
  if (N.key !== o.id || s.clock - N.t > Q.navT || s.clock < N.t) {
    const same = N.key === o.id && N.on && !N.up, k = d > Q.navFar ? Q.navNear / d : 1; N.key = o.id; N.t = s.clock; N.on = N.up = false; // (from afar only the first stretch of the way is looked at)
    if (d > 14 && !clear(P.x, P.y, P.z, P.x + (o.x - P.x) * k, P.y + (o.y - P.y) * k, P.z + (o.z - P.z) * k, k < 1 ? 0 : 7)) {
      if (same && hyp(N.x - P.x, N.y - P.y, N.z - P.z) > 14 && clear(P.x, P.y, P.z, N.x, N.y, N.z, 2)) N.on = true;
      else if (k < 1) N.up = true;
      else {
        const e = approaches(o.kind + ':' + o.id, o.x, o.y, o.z, 10), A = e.a; stamp++; if (!e.done) { N.t = -9; o.vx = o.x; o.vy = o.y; o.vz = o.z; return o; } // still looking: straight on until then
        for (let tries = 0; tries < 9 && !N.on; tries++) {
          let q = null, bc = Infinity; for (let i = 0; i < A.length; i++) { const a = A[i]; if (a.n === stamp) continue; const c = hyp(a.x - P.x, a.y - P.y, a.z - P.z) + a.d; if (c < bc) { bc = c; q = a; } }
          if (!q) break; q.n = stamp; if (clear(P.x, P.y, P.z, q.x, q.y, q.z, 2)) { N.on = true; N.x = q.x; N.y = q.y; N.z = q.z; }
        }
        N.up = !N.on;
      }
      if (N.up) { // nothing open in sight: up the wall; under an overhang first back from it
        const h = hyp(o.x - P.x, o.z - P.z) || 1, ux = (o.x - P.x) / h, uz = (o.z - P.z) / h, roof = W.inside(P.x, P.y + 14, P.z, 1.6), b = roof ? -46 : 2;
        N.on = true; N.x = P.x + ux * b; N.y = Math.min(W.CEIL_Y - 12, P.y + (roof ? 6 : 70)); N.z = P.z + uz * b;
      }
    }
  }
  if (N.on && hyp(N.x - P.x, N.y - P.y, N.z - P.z) < 12) { N.on = false; N.t = -9; }
  if (N.on) { o.vx = N.x; o.vy = N.y; o.vz = N.z; } else { o.vx = o.x; o.vy = o.y; o.vz = o.z; }
  return o;
}
/** The place of a pin; null when its thing is done or unknown. */
function pinned(s, p, o) {
  if (p.kind === 'errand') { const e = ERRAND[p.id]; if (!e || s.quest.err[e.id] === 2) return null; if (s.quest.err[e.id] === 1) return whereTo(s, e, o); if (!e.need(s)) return null; const n = homeOf(s, e.from); return n ? atNpc(n, o) : null; }
  if (p.kind === 'gate') { const g = W.get('gate', p.id); return g ? atGate(g, o) : null; }
  if (p.kind === 'bell') { const b = W.get('bell', p.id); return b ? atBell(b, o) : null; }
  if (p.kind === 'npc') { const n = homeOf(s, p.id); return n ? atNpc(n, o) : null; }
  if (p.kind === 'course') { const c = W.get('course', p.id); return c && c.pts.length ? atCourse(c, o) : null; }
  const r = W.get('region', p.id); if (r) { const g = GATE[r.id] && W.get('gate', GATE[r.id]); return g ? put(atGate(g, o), 'place', r.id, nameOf(r.name), o.x, o.y, o.z, Math.min(150, r.r * 0.6)) : atRegion(r, 90, o); }
  const n = W.get('note', p.id); if (n) return put(o, 'place', n.id, '', n.pos.x, n.pos.y, n.pos.z, 8);
  const l = W.get('island', p.id); return l ? put(o, 'place', l.id, nameOf(l.name), l.x, (l.y || 0) + 30, l.z, 40) : null;
}
/** The red thread is tied to a thing of her own choice (null: untied). */
function pin(s, p) {
  const q = s.quest; if (!q) return false; let n = null;
  if (p && p.kind && p.id !== undefined) { n = { kind: String(p.kind), id: String(p.id) }; if (!pinned(s, n, {})) return false; }
  if (!n && !q.pin) return false;
  q.pin = n; q.quiet = 0; q.nav.key = ''; emit(s, 'quest.pin:' + (n ? n.id : '-')); return true;
}
const pt = {};
/** She is there, or it is done: the knot comes undone. */
function pinStep(s) {
  const q = s.quest, p = q.pin, o = pinned(s, p, pt), P = s.p.pos;
  const there = o && hyp(o.x - P.x, (o.y - P.y) * (p.kind === 'gate' || p.kind === 'place' ? 0.3 : 1), o.z - P.z) < o.r + 3;
  if (!o || (p.kind === 'gate' && s.won.has(p.id) && there) || (there && p.kind !== 'gate' && (p.kind !== 'errand' || (!q.err[p.id] && !offers(s, ERRAND[p.id]))))) pin(s, null); // (a word that cannot be given now: her hands are full, or it is the evening of the fair)
}
function target(s, o) {
  o = o || {}; const q = s.quest; if (!q || s.phase === 'fight') return null; o.led = false;
  if (q.pin) { const r = pinned(s, q.pin, o); if (r) return nav(s, r); }
  const st = current(s), r = st ? st.target(s, o) : null; return r ? nav(s, r) : null;
}
function whereTo(s, e, o) {
  if (e.rule === 'find' && !s.quest.got[e.id]) return put(o, 'glint', 'glint', T('errand.' + e.id + '.at'), e.at.x, e.at.y, e.at.z, Q.glint);
  const P = s.p.pos; let best = null, bd = Infinity;
  for (const id of Array.isArray(e.to) ? e.to : [e.to]) { if (e.id === 'card' && s.quest.got.card.includes(id)) continue; const n = homeOf(s, id); if (!n) continue; const d = hyp(n.pos.x - P.x, n.pos.z - P.z); if (d < bd) { bd = d; best = n; } }
  return best ? atNpc(best, o) : null;
}
/** Where the thing in her hands wants to go. */
function second(s, o) { o = o || {}; const c = s.quest && s.quest.carry; if (!c) return null; const r = whereTo(s, ERRAND[c.id], o); if (r) { r.vx = r.x; r.vy = r.y; r.vz = r.z; } return r; }
function thread(s) { const q = s.quest; if (!q) return false; const was = q.thread > 0; q.thread = Q.thread; if (!was) emit(s, 'thread.on'); return true; }

// ================================================================== state
/** A fresh journey. S.create calls it with fresh = true for a new game: the three opening lines are due. */
function init(s, fresh) {
  s.quest = { flags: new Set(), err: {}, got: { card: [] }, carry: null, pin: null, flowers: [], papers: new Set(['own']), wear: 'own', step: '', act: 'wedge', scene: null, thread: 0, quiet: 0,
    // not saved
    ver: 0, sig: -1, cur: null, out: [], want: [], done: new Set(), stations: new Set(), won: new Set(), avail: [], hand: [], chat: new Set(), free: { id: '' }, bell: '', after: '', nav: { key: '', t: -9, on: false, up: false, x: 0, y: 0, z: 0 },
    reg: '', regNow: '', regT: 0, regC: 0, dl: 0, bump: 0, nolane: -99, sit: 0, due: !!fresh, roamT: 0 };
  if (fresh) { s.note = ''; s.noteTime = 0; } // the opening is told by the slips
  else s.quest.flags.add('start');
  return s.quest;
}
const strs = (a, n) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.length < 80).slice(0, n) : []);
/** d = the whole save. Without d.quest (an older save) the journey is read off the world, without a word. */
function restore(s, d) {
  const q = s.quest, o = d && d.quest && typeof d.quest === 'object' ? d.quest : null; if (!q) return; q.due = false; q.flags.clear();
  if (o) {
    for (const f of strs(o.flags, 200)) q.flags.add(f);
    if (o.err && typeof o.err === 'object') for (const e of ERRANDS) if (o.err[e.id] === 1 || o.err[e.id] === 2) q.err[e.id] = o.err[e.id];
    if (o.got && typeof o.got === 'object') { q.got.card = strs(o.got.card, 3).filter((id) => ERRAND.card.to.includes(id)); if (o.got.pearl) q.got.pearl = 1; }
    for (const id of strs(o.flowers, 64)) if (s.visited.has(id) && !q.flowers.includes(id)) q.flowers.push(id);
    for (const id of strs(o.papers, 64)) if (PAPER[id]) q.papers.add(id);
    if (typeof o.wear === 'string' && q.papers.has(o.wear)) q.wear = o.wear;
    if (o.pin && typeof o.pin === 'object') { const p = { kind: String(o.pin.kind), id: String(o.pin.id) }; if (pinned(s, p, {})) q.pin = p; }
    hand(s); if (q.carry && Array.isArray(o.carry) && q.carry.id !== o.carry[0] && q.hand.includes(o.carry[0])) { q.hand.push(...q.hand.splice(q.hand.indexOf(o.carry[0]), 1)); hand(s); } // [bugs] of two things the one that was in her hand is in her hand again
    if (q.carry && Array.isArray(o.carry) && o.carry[0] === q.carry.id && Number.isFinite(o.carry[1])) q.carry.k = Math.min(1, Math.max(0.2, o.carry[1]));
  } else {
    if (s.visited.size || s.won.size) q.flags.add('rise');
    if (rung(s, bellsOf('terraces')) >= bellsOf('terraces').length && s.seen.has('keeper:niulang')) q.flags.add('terraces.talk');
  }
  if (o && !q.flags.has('start') && !s.visited.size) q.due = true; else q.flags.add('start'); // (saved before the first word was said)
  if (s.won.has('moonhall') && !q.flags.has('fair.over') && (!o || q.flags.has('told.moonhall'))) q.flags.add(q.flags.has('fair.tree') ? 'fair.over' : 'fair.on'); // (whoever saved among the guests finds them gone home)
  const want = o ? [...s.won].filter((g) => !q.flags.has('told.' + g) && W.get('gate', g)) : [];
  if (s.won.has('moonhall')) s.lit.add('way.fair');
  evaluate(s, true); for (const g of want) { q.flags.delete('told.' + g); q.want.push(g); } // her last words were still to come when the game was closed
  q.out.length = 0; q.sig = sig(s);
}
function save(s) {
  const q = s.quest; if (q.sig < 0 && (s.visited.size || s.won.size)) { q.due = false; q.flags.add('start'); evaluate(s, true); q.out.length = 0; q.sig = sig(s); } // (a world filled from outside that has not taken a step: read it first)
  const err = {}; for (const e of ERRANDS) if (q.err[e.id]) err[e.id] = q.err[e.id]; // [bugs] always in one order: a journey saved twice is the same file
  return { flags: [...q.flags], err, got: Object.assign({}, q.got, { card: q.got.card.slice() }), carry: q.carry ? [q.carry.id, Math.round(q.carry.k * 100) / 100] : null,
    pin: q.pin ? { kind: q.pin.kind, id: q.pin.id } : null, flowers: q.flowers.slice(), papers: [...q.papers], wear: q.wear };
}

// ================================================================== step (the last thing in S.step)
/** From emit: only what cannot be read off the world. */
function onEvent(s, ev) { if (ev.charCodeAt(0) === 97 && ev.indexOf('asks.done:') === 0 && s.quest) { s.quest.inbox = ev.slice(10); s.quest.ver++; } } // 'a…': a keeper's three requests are answered
const calm = (s) => s.phase === 'explore' || (s.phase === 'win' && !!(s.record && s.record.shown) && s.winTime > 2.6);
function step(s, input, dt) {
  const q = s.quest; if (!q) return; const p = s.p, P = p.pos, f = q.flags;
  // ---- the thread, the quiet, the spoken line
  if (q.thread > 0 && (q.thread -= dt) <= 0) { q.thread = 0; emit(s, 'thread.off'); }
  if (s.phase === 'explore') q.quiet += dt;
  const c = q.scene;
  if (c) { if (s.phase === 'fight') close(s); else if (s.phase === 'explore' || calm(s)) { c.t += dt; if (c.t >= c.hold) next(s); } }
  if (!s.talk) q.after = '';
  // ---- the opening
  if (q.due) {
    const sp0 = W.spawn.pos, away = hyp(P.x - sp0.x, P.z - sp0.z);
    if (s.phase !== 'explore') { /* a song played from the title before the first step: the opening waits for her */ }
    else if (away > 40 || s.visited.size) { q.due = false; f.add('start'); }
    else if (s.clock > 0.9) { q.due = false; f.add('start'); scene(s, null, null, ['quest.start.1', 'quest.start.2', 'quest.start.3'], 'start', null); }
  }
  if (!f.has('rise') && s.visited.size === 0 && hyp(P.x - W.spawn.pos.x, P.z - W.spawn.pos.z) > 70) { f.add('rise'); q.ver++; }
  // ---- where she is: a region takes the tag over after a moment in it, never from inside a wind lane
  if ((q.regC -= dt) <= 0) {
    q.regC = 0.25; const r = W.regionAt(P.x, P.z), id = r ? r.id : '';
    if (id !== q.regNow) { q.regNow = id; q.regT = 0; } else q.regT += 0.25;
    if (id !== q.reg && (!id || (q.regT >= Q.stay && !p.lane))) { q.reg = id; q.ver++; }
    if (q.pin) pinStep(s);
    if (q.cur && q.cur.station === 'free' && (q.roamT += 0.25) > 8) { q.roamT = 0; q.ver++; } // free roam: the nearest thing changes as she flies
  }
  carryStep(s, dt);
  if (f.has('fair.on') && !f.has('fair.over')) fairStep(s, dt);
  // ---- the world changed: what follows from it
  const g = sig(s); if (g !== q.sig) { evaluate(s, false); q.sig = g; if (q.inbox) { const who = q.inbox; q.inbox = ''; paper(s, who); } }
  // ---- who speaks next, then what there is to tell
  if (q.scene || q.due || !calm(s)) return;
  if (q.want.length) { if (!s.talk || (s.talk.npc && s.talk.npc === nHome[W.get('gate', q.want[0]).boss])) winScene(s, q.want.shift()); return; } // (not over somebody else's words)
  if (s.won.has('moonhall') && !f.has('fair.on') && f.has('told.moonhall')) { f.add('fair.on'); s.lit.add('way.fair'); q.ver++; return; }
  if (q.out.length && s.phase === 'explore') { for (let i = 0; i < q.out.length; i++) emit(s, q.out[i]); q.out.length = 0; }
}
/** 灯会: she comes, she sits among them a while or has a word with three of them, and one by one they go home. */
function fairStep(s, dt) {
  const q = s.quest, f = q.flags, t = FAIR.tree, P = s.p.pos, d = hyp(P.x - t.x, P.z - t.z), h = Math.abs(P.y - t.y), hour = s.time;
  if (S.heldTime(s) === null) { if (hour > 0.1 && hour < 0.22) s.time = Math.max(0.1, hour - dt * 0.03); else if (hour >= 0.22 && hour < Q.dusk) s.time = Math.min(Q.dusk, hour + dt * 0.02); } // it is an evening: the night waits until the tea is drunk (sitting down makes the hours run, touch.js), and a day runs on to its dusk
  if (!f.has('fair.go')) { if (d < Q.fairIn && h < 26) { f.add('fair.go'); q.ver++; } return; }
  if (!f.has('fair.tree')) {
    if (d < Q.fairSeat && h < 15 && !q.scene) q.sit += dt;
    if ((q.sit >= Q.sit || q.chat.size >= 3) && !q.scene && !s.talk) { f.add('fair.tree'); q.ver++; const n = lamps(s); scene(s, null, null, [n ? 'fair.lamps' : 'fair.lamps.0', 'fair.end'], 'end', { args: [n] }); paper(s, 'all'); }
    return;
  }
  if (d > Q.fairOut) { f.add('fair.over'); q.ver++; }
}

// ================================================================== for the page 路, the pictures, the tests
function progress(s) {
  const st = current(s) || STEP[s.quest.step], S1 = st && ST[st.station], L = S1 ? S1.steps : NONE;
  return { act: s.quest.act, station: st ? st.station : '', steps: [L.reduce((n, x) => n + (x.done(s) ? 1 : 0), 0), L.length], errands: [lamps(s), ERRANDS.length],
    acts: ACTS.map((a) => ({ id: a.id, done: a.stations.reduce((n, id) => n + (ST[id].steps.length && passed(s, id) ? 1 : 0), 0), of: a.stations.length })) };
}
/** Pictures and tests: the world as it is when everything before `id` (a station or a step) has been done, in silence. */
function skipTo(s, id) {
  const q = s.quest, [station, name] = String(id).split('.');
  for (const a of ACTS) for (const k of a.stations) {
    for (const st of ST[k].steps) {
      if (k === station && (!name || st.id === id)) { q.due = false; q.scene = null; q.want.length = 0; f(); evaluate(s, true); q.want.length = q.out.length = 0; q.sig = sig(s); q.bell = ''; return s; }
      if (st.kind === 'go' && W.get('region', k)) s.seen.add(k); if (st.id === 'home.rise') q.flags.add('rise');
      if (k === 'home' && st.kind === 'bells') s.visited.add(st.id.slice(5)); else if (st.kind === 'bells') for (const b of bellsOf(k)) s.visited.add(b.id);
      if (st.kind === 'stair') { for (const b of W.bells) s.visited.add(b.id); s.lit.add('way.moonstair'); s.lit.add('way.magpie'); }
      if (st.kind === 'climb') s.lit.add('moon.arrived'); if (st.kind === 'duel') s.won.add(ST[k].gate);
      if (st.id === 'terraces.talk' || k === 'fair') q.flags.add(st.id === 'terraces.talk' ? st.id : 'fair.' + st.id.slice(5));
    }
  }
  function f() { for (const g of s.won) q.flags.add('told.' + g); if (s.won.has('moonhall')) { q.flags.add('fair.on'); s.lit.add('way.fair'); if (!q.err.arrow) q.err.arrow = 2; } hand(s); }
  f(); q.due = false; if (q.flags.has('fair.tree')) q.flags.add('fair.over'); evaluate(s, true); q.want.length = q.out.length = 0; q.sig = sig(s); return s;
}

/** Pictures: the world before `id` (see skipTo), until the returned function is called. */
function stage(s, id) {
  const was = { visited: s.visited, won: s.won, lit: s.lit, seen: s.seen, quest: s.quest, talk: null }; s.visited = new Set(); s.won = new Set(); s.lit = new Set(); s.seen = new Set(s.seen);
  init(s, false); skipTo(s, id); return () => { Object.assign(s, was); };
}

WB.quest = { Q, ACTS, STATION: (id) => ST[id] || null, STEP, STEPS: ALL, ERRANDS, PAPERS, PAPER, init, restore, save, step, onEvent, current, target, second, pin, thread, next, take, drop, give, available, linesFor, talk, telling, near, refuse,
  present, fairOn, lamps, glint, refer, progress, wear, passed, skipTo, stage, clear, approaches };
})(typeof globalThis !== 'undefined' ? globalThis : this);
