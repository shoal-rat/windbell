/* WB.atlas — what the chart and the journal know (pure: no DOM at load, Node-testable). [atlas] round 6d.
   Everything is derived from the save (a live sim or its serialized form) + WB.world + WB.duel + WB.library entries,
   and from ONE localStorage value `windbell.journal.v1` (the store) for facts the save does not keep:
   first-ring hour of each bell, the order slips were found, lines heard, time flown, islands already inked on the chart.
   A: view(simOrSave) · empty() · parse(str) · feed(store, sim, dt, playing) → changed · journal(view, store, entries?) · marks(view)
      hourName(t) · dayName(d) · keepers(view) · figures(view) · summary(view, store) · demo(level) → {save, store}
   The DOM helpers in `kit` touch `document` only when called (never in Node). docs/api/atlas.md */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const W = WB.world;
const T = (k, ...a) => (WB.text ? WB.text.t(k, ...a) : k);
const KEY = 'windbell.journal.v1', CHART_KEY = 'windbell.chart.v1';
const GRADE = { pass: 1, break: 2, harmony: 3 };
const better = (a, b) => ((GRADE[b] || 0) > (GRADE[a] || 0) ? b : a);

// ------------------------------------------------------------------ the save, normalised
const asSet = (x) => (x instanceof Set ? x : new Set(Array.isArray(x) ? x.filter((v) => typeof v === 'string') : []));
/** A live sim (Sets) or a serialized save (`S.serialize`) → one read-only shape. */
function view(s) {
  s = s || {};
  const live = s.visited instanceof Set;
  const seen = live ? s.seen : new Set([].concat(Array.isArray(s.regions) ? s.regions : [], Array.isArray(s.seen) ? s.seen : []));
  return {
    bells: live ? s.visited : asSet(s.bells), notes: live ? s.found : asSet(s.notes), seen: seen instanceof Set ? seen : new Set(),
    gates: live ? s.won : asSet(s.gates), grades: (s.grades && typeof s.grades === 'object') ? s.grades : {},
    lit: s.lit instanceof Set ? s.lit : asSet(s.lit), records: (s.records && typeof s.records === 'object') ? s.records : {},
    encores: (s.encores && typeof s.encores === 'object') ? s.encores : {}, // [play] round 6d: {gateId: [e0,e1,e2]} best share 0…1
    time: typeof s.time === 'number' ? s.time : 0, mode: s.mode || 'normal',
  };
}

// ------------------------------------------------------------------ the store (windbell.journal.v1)
function empty() { return { v: 1, day: 0, lastT: -1, flown: 0, seq: 0, bells: {}, notes: [], lines: {}, ink: [], ended: { bells: 0, moon: 0, curtain: 0 }, run: 0 }; }
const FOLK = () => W.npcs.filter((n) => !n.quest); // [guide] the journey sets some of them down twice (under her gate, at the fair): each counts once
const fin = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
/** Tolerant: a missing, broken or foreign value gives an empty store; each field is checked on its own. */
function parse(str) {
  const o = empty();
  let d = null;
  try { d = typeof str === 'string' ? JSON.parse(str) : str; } catch (e) { d = null; }
  if (!d || typeof d !== 'object' || d.v !== 1) return o;
  o.day = Math.max(0, Math.floor(fin(d.day, 0))); o.lastT = fin(d.lastT, -1); o.flown = Math.max(0, fin(d.flown, 0)); o.seq = Math.max(0, Math.floor(fin(d.seq, 0)));
  o.run = Math.max(0, Math.floor(fin(d.run, 0)));
  if (d.bells && typeof d.bells === 'object') for (const id of Object.keys(d.bells).slice(0, 64)) {
    const b = d.bells[id]; if (!b || typeof b !== 'object' || (W && !W.get('bell', id))) continue;
    o.bells[id] = { d: Math.max(0, Math.floor(fin(b.d, 0))), t: Math.min(0.9999, Math.max(0, fin(b.t, 0))), n: Math.max(0, Math.floor(fin(b.n, 0))) };
  }
  if (Array.isArray(d.notes)) for (const id of d.notes.slice(0, 128)) if (typeof id === 'string' && (!W || W.get('note', id)) && !o.notes.includes(id)) o.notes.push(id);
  if (d.lines && typeof d.lines === 'object') for (const id of Object.keys(d.lines).slice(0, 64)) {
    const l = d.lines[id]; if (!l || typeof l !== 'object') continue;
    o.lines[id] = { n: Math.max(0, Math.min(16, Math.floor(fin(l.n, 0)))), done: !!l.done };
  }
  if (Array.isArray(d.ink)) for (const id of d.ink.slice(0, 512)) if (typeof id === 'string') o.ink.push(id);
  if (d.ended && typeof d.ended === 'object') { o.ended.bells = d.ended.bells ? 1 : 0; o.ended.moon = d.ended.moon ? 1 : 0; o.ended.curtain = d.ended.curtain ? 1 : 0; }
  return o;
}
/** Is this sim a fresh game (nothing found yet) while the store remembers an older one? Then the store starts over. */
function stale(store, sim) {
  return sim.visited.size === 0 && sim.found.size === 0 && (store.notes.length > 0 || Object.keys(store.bells).length > 0);
}
/** Called from the hub a few times a second. Notes what the save does not: first-ring hour, finding order, lines heard, time. */
function feed(store, sim, dt, playing) {
  if (!sim || !sim.visited) return false;
  let ch = false;
  if (stale(store, sim)) { const run = store.run + 1; Object.assign(store, empty()); store.run = run; ch = true; }
  const t = typeof sim.time === 'number' ? sim.time : 0;
  if (store.lastT >= 0 && t < store.lastT - 0.5) { store.day++; ch = true; }
  store.lastT = t;
  if (playing && dt > 0) store.flown += Math.min(dt, 1);
  for (const id of sim.visited) if (!store.bells[id]) { store.bells[id] = { d: store.day, t: Math.round(t * 1000) / 1000, n: ++store.seq }; ch = true; }
  if (store.notes.length !== sim.found.size) for (const id of sim.found) if (!store.notes.includes(id)) { store.notes.push(id); ch = true; }
  const tk = sim.talk;
  if (tk && tk.npc) {
    const l = store.lines[tk.npc] || (store.lines[tk.npc] = { n: 0, done: false });
    if (tk.i >= 0 && tk.i + 1 > l.n) { l.n = Math.min(16, tk.i + 1); ch = true; }
    if (tk.i < 0 && !l.done) { l.done = true; ch = true; }
  }
  return ch;
}

// ------------------------------------------------------------------ words for time
const HOURS = '子丑寅卯辰巳午未申酉戌亥', HOURS_EN = ['midnight', '2 am', '4 am', '6 am', '8 am', '10 am', 'noon', '2 pm', '4 pm', '6 pm', '8 pm', '10 pm'];
const EN = () => !!(WB.text && WB.text.lang && WB.text.lang() === 'en'); // English says hours, days and numbers its own way
/** sim.time (0 midnight … 0.5 noon) → the double-hour 子 … 亥 + 时. */
function hourName(t) { const h = (((t % 1) + 1) % 1) * 24, i = Math.floor(((h + 1) % 24) / 2); return EN() ? HOURS_EN[i] : HOURS[i] + '时'; }
const DIG = '〇一二三四五六七八九';
function cn(n) {
  n = Math.max(0, Math.floor(n)); if (EN()) return String(n);
  if (n <= 10) return n === 10 ? '十' : DIG[n];
  if (n < 20) return '十' + DIG[n % 10];
  if (n < 100) return DIG[Math.floor(n / 10)] + '十' + (n % 10 ? DIG[n % 10] : '');
  return String(n);
}
function dayName(d) { return EN() ? 'Day ' + ((d | 0) + 1) : '第' + cn((d | 0) + 1) + '日'; }

// ------------------------------------------------------------------ who is who
function gateOf(who) { return W.gates.find((g) => g.boss === who) || null; }
function keeperName(who) {
  const c = WB.cast && WB.cast.get ? WB.cast.get(who) : null;
  if (c && c.name) return c.name;
  const K = WB.duel && WB.duel.keepers && WB.duel.keepers[who];
  const n = T('npc.' + who + '.name');
  return n !== 'npc.' + who + '.name' ? n : K ? String(K.name).split('·').pop().trim() : who;
}
function recordsOf(v, pred) { const out = []; for (const k of Object.keys(v.records)) { const p = k.split('|'); if (pred(p[0], p[1], p[2])) out.push({ track: p[0], keeper: p[1], mode: p[2], r: v.records[k] }); } return out; }
/** The keeper's best per movement (save grades of her gate ∪ every record with her) + best counts. */
function keeperBest(v, who) {
  const g = gateOf(who), grades = [null, null, null];
  const gg = g && v.grades[g.id]; if (Array.isArray(gg)) for (let i = 0; i < 3; i++) grades[i] = better(grades[i], gg[i]);
  let miao = 0, zhun = 0, combo = 0, plays = 0;
  for (const x of recordsOf(v, (tr, k) => k === who)) {
    for (let i = 0; i < 3; i++) grades[i] = better(grades[i], x.r.grades && x.r.grades[i]);
    miao = Math.max(miao, x.r.miao | 0); zhun = Math.max(zhun, x.r.zhun | 0); combo = Math.max(combo, x.r.combo | 0); plays += x.r.plays | 0;
  }
  const enc = (g && Array.isArray(v.encores[g.id])) ? v.encores[g.id].slice(0, 3).map((e) => (typeof e === 'number' && e >= 0.6)) : [false, false, false];
  return { grades, miao, zhun, combo, plays, encore: enc };
}
/** A bell's name as the traveller would say it (`journal.bell.<id>`), else the world's. */
function bellName(b) { const k = 'journal.bell.' + b.id, t = T(k); return t !== k ? t : (b.name || ''); }
const met = (v, who) => {
  const g = gateOf(who);
  return v.seen.has('keeper:' + who) || (g && (v.gates.has(g.id) || (Array.isArray(v.grades[g.id]) && v.grades[g.id].some(Boolean)))) || recordsOf(v, (tr, k) => k === who).length > 0;
};
/** The ten keepers in gate order: {who, gate, name, met, fought, rule (seen), piece, songs[3] names, best}. */
function keepers(v) {
  return W.gates.map((g) => {
    const who = g.boss, K = WB.duel && WB.duel.keepers ? WB.duel.keepers[who] : null, best = keeperBest(v, who);
    const fought = best.grades.some(Boolean) || best.plays > 0 || v.gates.has(g.id);
    return { who, gate: g.id, region: g.region, gateName: g.name, name: keeperName(who), met: !!met(v, who), fought, piece: K ? K.piece : who,
      songs: K && K.songs ? K.songs.map((s) => s.name) : [], time: K ? K.time : null, best };
  });
}
/** The 15 figures of W.npcs (+ 弦月, who keeps the moon gate without an npc). */
function figures(v, store) {
  const out = [];
  const lineOf = (npc) => (WB.verbs && WB.verbs.npcLines ? WB.verbs.npcLines(npc) : (npc.lines || []));
  for (const n of FOLK()) {
    const isMet = v.seen.has('keeper:' + n.who) || (n.gate && met(v, n.who));
    const heard = (store && store.lines[n.id]) || { n: 0, done: false };
    let lines = [];
    try { lines = lineOf(n).slice(0, heard.n).map((k) => (k.indexOf(' ') < 0 && k.indexOf('.') > 0 ? T(k) : k)); } catch (e) { lines = []; }
    if (heard.done) { const dk = 'npc.' + n.who + '.done', dt = T(dk); if (dt !== dk) lines.push(dt); }
    out.push({ id: n.id, who: n.who, region: n.region, name: keeperName(n.who), met: !!isMet, keeper: !!n.gate, lines });
  }
  const xm = met(v, 'xianyue');
  out.splice(3, 0, { id: 'home.xianyue', who: 'xianyue', region: 'home', name: keeperName('xianyue'), met: !!xm, keeper: true, lines: [] });
  return out;
}

// ------------------------------------------------------------------ the journal (行记): five pages, plain data
function libEntries(entries) {
  if (Array.isArray(entries)) return entries;
  try { return WB.library && WB.library.list ? WB.library.list() : []; } catch (e) { return []; }
}
function journal(v, store, entries) {
  store = store || empty();
  const regions = W.regions.filter((r) => r.id !== 'moon' || v.seen.has('moon'));
  // 铃 — bells by region; unrung ones only as a count, and only in a region she has seen
  const bells = [];
  for (const r of W.regions) {
    const list = W.bells.filter((b) => b.region === r.id); if (!list.length) continue;
    const seen = v.seen.has(r.id), rung = list.filter((b) => v.bells.has(b.id));
    if (!seen && !rung.length) continue;
    rung.sort((a, b) => ((store.bells[a.id] || {}).n || 1e9) - ((store.bells[b.id] || {}).n || 1e9));
    bells.push({ region: r.id, name: r.name, rung: rung.map((b) => { const s = store.bells[b.id]; return { id: b.id, name: bellName(b), when: s ? dayName(s.d) + ' · ' + hourName(s.t) : '' }; }), unrung: list.length - rung.length });
  }
  const unseenRegions = W.regions.filter((r) => r.id !== 'moon' && !v.seen.has(r.id)).length;
  // 笺 — slips found, in the order found, by region; a seen region's unfound ones as blank slips
  const notes = [];
  const order = (id) => { const i = store.notes.indexOf(id); return i < 0 ? 1e6 : i; };
  for (const r of regions) {
    const list = W.notes.filter((n) => n.region === r.id); if (!list.length) continue;
    const found = list.filter((n) => v.notes.has(n.id)).sort((a, b) => order(a.id) - order(b.id));
    if (!v.seen.has(r.id) && !found.length) continue;
    notes.push({ region: r.id, name: r.name, found: found.map((n) => ({ id: n.id, text: n.text })), blank: list.length - found.length });
  }
  // 人 — figures met and keepers
  const ks = keepers(v), byWho = {};
  for (const k of ks) byWho[k.who] = k;
  const people = figures(v, store).filter((f) => f.met).map((f) => {
    const k = byWho[f.who];
    const src = T('journal.src.' + f.who);
    const o = { id: f.id, who: f.who, name: f.name, region: f.region, src: src === 'journal.src.' + f.who ? '' : src, lines: f.lines, keeper: !!k };
    if (k) {
      const P = WB.music && WB.music.get ? WB.music.get(k.piece) : null;
      Object.assign(o, { piece: (P && P.title) || '', rule: k.fought ? T('journal.rule.' + f.who) : '', songs: k.songs, best: k.best, fought: k.fought });
    }
    return o;
  });
  const peopleLeft = figures(v, store).filter((f) => !f.met).length;
  // 灵 — creatures seen; the rest as outlines
  const kinds = (WB.life && WB.life.NAMES ? WB.life.NAMES.slice(1) : []).concat(['kun']).filter((k, i, a) => k && a.indexOf(k) === i);
  const creatures = kinds.map((k) => ({ kind: k, seen: v.seen.has('creature:' + k), name: v.seen.has('creature:' + k) ? T('life.' + k) : '', line: v.seen.has('creature:' + k) ? T('life.seen.' + k) : '', fly: !!(WB.life && WB.life.FLYER && WB.life.KIND && WB.life.FLYER[WB.life.KIND[k]]) || k === 'kun' }));
  // 曲 — every piece heard
  const music = [];
  const ent = libEntries(entries), seenTrack = {};
  const recs = recordsOf(v, () => true);
  const add = (id, title, dur, bpm, free, kind, badge) => {
    if (seenTrack[id]) return seenTrack[id];
    const o = seenTrack[id] = { id, title: title || id, dur: dur || 0, bpm: bpm || 0, free: !!free, kind: kind || 'builtin', badge: badge || '', keepers: [], best: [null, null, null], plays: 0 };
    music.push(o); return o;
  };
  for (const x of recs) {
    const e = ent.find((q) => q.id === x.track), P = !e && WB.music && WB.music.get ? WB.music.get(x.track) : null;
    const o = add(x.track, e ? e.title : P ? P.title : x.track, e ? e.dur : 0, e ? e.bpm : 0, false, e ? e.kind : 'builtin', e ? e.badge : '');
    const kn = keeperName(x.keeper); if (o.keepers.indexOf(kn) < 0) o.keepers.push(kn);
    for (let i = 0; i < 3; i++) o.best[i] = better(o.best[i], x.r.grades && x.r.grades[i]);
    o.plays += x.r.plays | 0;
  }
  for (const k of ks) if (k.fought && !recs.some((x) => x.keeper === k.who)) { // a duel in the world before records existed
    const e = ent.find((q) => q.id === k.piece), P = WB.music && WB.music.get ? WB.music.get(k.piece) : null;
    const o = add(k.piece, e ? e.title : P ? P.title : k.piece, e ? e.dur : 0, e ? e.bpm : 0, false, 'builtin', e ? e.badge : '');
    if (o.keepers.indexOf(k.name) < 0) o.keepers.push(k.name);
    for (let i = 0; i < 3; i++) o.best[i] = better(o.best[i], k.best.grades[i]);
  }
  for (const e of ent) if (e.best && e.best.plays > 0) { const o = add(e.id, e.title, e.dur, e.bpm, e.chart && e.chart.free, e.kind, e.badge); for (let i = 0; i < 3; i++) o.best[i] = better(o.best[i], e.best.grades && e.best.grades[i]); }
  for (const o of music) { const e = ent.find((q) => q.id === o.id); if (e) { o.dur = o.dur || e.dur || 0; o.bpm = o.bpm || e.bpm || 0; o.badge = o.badge || e.badge || ''; o.kind = e.kind || o.kind; } }
  return { bells, unseenRegions, notes, people, peopleLeft, creatures, music };
}

// ------------------------------------------------------------------ the chart's marks (DESIGN §4.5: where she has been, what rang)
function marks(v) {
  const out = [];
  for (const b of W.bells) if (v.bells.has(b.id)) out.push({ k: 'bell', id: b.id, x: b.pos.x, z: b.pos.z, name: bellName(b), region: b.region });
  for (const l of W.lanes) {
    if (!l.pts || l.pts.length < 2) continue;
    const kind = l.kind || 'bell';
    if (kind === 'bell' && v.bells.has(l.a) && v.bells.has(l.b)) out.push({ k: 'lane', id: l.id, lane: l });
    else if ((kind === 'arc' || kind === 'stair' || kind === 'road') && l.need && v.lit.has(l.need)) out.push({ k: 'way', id: l.id, lane: l });
    else if (kind === 'woven') out.push({ k: 'lane', id: l.id, lane: l, woven: true });
  }
  for (const k of keepers(v)) if (k.met) { const g = W.get('gate', k.gate); out.push({ k: 'gate', id: g.id, who: k.who, x: g.arena.x, z: g.arena.z, name: k.name, won: v.gates.has(g.id), best: k.best, songs: k.songs, gateName: k.gateName }); }
  for (const n of W.notes) if (v.notes.has(n.id)) out.push({ k: 'note', id: n.id, x: n.pos.x, z: n.pos.z, text: n.text, region: n.region });
  for (const n of FOLK()) if (!n.gate && v.seen.has('keeper:' + n.who)) out.push({ k: 'npc', id: n.id, who: n.who, x: n.pos.x, z: n.pos.z, name: keeperName(n.who) });
  for (const r of W.rows || []) if (v.lit.has(r.id) && r.pts && r.pts.length) out.push({ k: 'row', id: r.id, pts: r.pts });
  for (const c of W.courses || []) if (v.lit.has(c.id) && c.pts && c.pts.length) out.push({ k: 'course', id: c.id, pts: c.pts });
  return out;
}

// ------------------------------------------------------------------ the journey in a few plain numbers (ending)
function summary(v, store) {
  const ks = keepers(v);
  let he = 0, po = 0, gu = 0;
  for (const k of ks) for (const g of k.best.grades) { if (g === 'harmony') he++; else if (g === 'break') po++; else if (g === 'pass') gu++; }
  return { minutes: Math.round((store ? store.flown : 0) / 60), days: (store ? store.day : 0) + 1, bells: v.bells.size, bellsAll: W.bells.length, notes: v.notes.size, notesAll: W.notes.length,
    people: figures(v, store).filter((f) => f.met).length, peopleAll: FOLK().length + 1, keepersWon: ks.filter((k) => v.gates.has(k.gate)).length, he, po, gu };
}

// ------------------------------------------------------------------ prepared saves for pictures and tests (never written by ?shot=1)
function demo(level) {
  const L = { early: 0, middle: 1, late: 2 }[level] | 0;
  const regionsBy = [['home', 'pillars'], ['home', 'pillars', 'ridge', 'maple', 'terraces', 'wisteria'], W.regions.map((r) => r.id)][L];
  const bells = W.bells.filter((b) => regionsBy.includes(b.region)).filter((b, i) => L === 2 || i % 4 !== 3 || b.region === 'home').map((b) => b.id);
  const notes = W.notes.filter((n, i) => regionsBy.includes(n.region) && (L === 2 ? i % 7 !== 6 : i % 2 === 0)).map((n) => n.id);
  const seen = regionsBy.slice();
  for (const n of FOLK()) if (regionsBy.includes(n.region) && (L > 0 || n.region === 'home')) seen.push('keeper:' + n.who);
  if (L > 0) seen.push('keeper:xianyue');
  const ck = WB.life && WB.life.NAMES ? WB.life.NAMES.slice(1) : [];
  ck.slice(0, [3, 8, 12][L]).forEach((k) => seen.push('creature:' + k));
  if (L === 2) seen.push('creature:kun', 'moon', 'place:moon');
  const gates = [], grades = {}, records = {};
  const G = ['pass', 'break', 'harmony'];
  W.gates.forEach((g, i) => {
    if (!regionsBy.includes(g.region) || (L === 0 && i > 0) || (L < 2 && g.region === 'moon')) return;
    if (L === 0) { grades[g.id] = ['break', 'pass', null]; return; }
    gates.push(g.id);
    grades[g.id] = [G[(i + 2) % 3], G[(i + 1) % 3], G[(i * 2 + L) % 3]];
    const K = WB.duel && WB.duel.keepers[g.boss];
    if (K) records[K.piece + '|' + g.boss + '|normal'] = { grades: grades[g.id].slice(), miao: 40 + i * 7, zhun: 18 + i * 3, san: 2, combo: 24 + i * 5, plays: 1 + (i % 3), n: i + 1 };
  });
  const lit = [];
  if (L > 0) { lit.push('home.corridor', 'home.descent', 'lesson.wind', 'lesson.loop'); }
  if (L === 2) { lit.push('way.magpie', 'way.moonstair', 'moon.arrived', 'maple.rim', 'ridge.spine', 'terraces.skim', 'vista.spiral'); }
  const spawn = W.spawn.pos;
  const pos = [[spawn.x, 30, spawn.z + 40], [-900, 180, 400], [60, 260, 700]][L];
  const save = { v: 1, mode: 'normal', bells, notes, regions: regionsBy.slice(), gates, grades, pos, yaw: 0, pitch: 0, time: [0.02, 0.31, 0.82][L], graze: 0, charge: 1, hp: 5,
    lit, records, seen: seen.filter((k) => k.indexOf(':') > 0), weaveSeq: 0, woven: [] };
  if (L === 2) save.encores = { moongate: [0.8, 0.4, 0.7], pillarsgate: [0.65, 0.66, 0.2] };
  const store = empty();
  store.day = [0, 3, 11][L]; store.flown = [9, 74, 262][L] * 60;
  bells.forEach((id, i) => { store.bells[id] = { d: Math.floor(i * (store.day + 1) / Math.max(1, bells.length)), t: ((i * 0.137) + 0.05) % 1, n: i + 1 }; });
  store.seq = bells.length; store.notes = notes.slice();
  for (const n of FOLK()) if (seen.includes('keeper:' + n.who)) store.lines[n.id] = { n: [1, 3, 4][L], done: L === 2 && !n.gate };
  for (const isl of W.islands) if (regionsBy.includes(isl.region)) store.ink.push(isl.id);
  return { save, store, regions: regionsBy };
}

// ------------------------------------------------------------------ the kit: tokens, paper, cloud pattern, seals (DOM only when called)
const PAL = { 'zq-0': '#e6d8ba', 'zq-1': '#fdf7e8', 'zq-2': '#f4ead3', jin: '#a9681a', 'jin-2': '#27305f', yin: '#3b4066', 'yin-2': '#6f6b88', qing: '#0b8075', zhu: '#d8412c' };
let tokCache = null;
/** CSS custom properties of :root (`--zq-0` … `--zhu`), read once; the header values when a token is missing. */
function tokens() {
  if (tokCache) return tokCache;
  const o = Object.assign({}, PAL);
  try {
    if (WB.ui && WB.ui.tokens) { const t = WB.ui.tokens(); for (const k in PAL) { const x = t && (t[k.replace('-', '')] || t[k]); if (x) o[k] = String(x).trim(); } }
    else if (root.getComputedStyle && root.document) { const cs = getComputedStyle(document.documentElement); for (const k in PAL) { const x = cs.getPropertyValue('--' + k).trim(); if (x) o[k] = x; } }
  } catch (e) { /* defaults */ }
  return (tokCache = o);
}
function rng(seed) { let a = (seed >>> 0) || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 100000) / 100000; }; }
function hexA(hex, a) { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
const tiles = {};
/** Printed paper (256 px, seamless). seed 1: the aqua sheet of the chart, printed with 青海波; 2: the same print to lay on kraft card (transparent ground). */
function paperTile(seed) {
  seed = seed | 0;
  if (tiles['p' + seed]) return tiles['p' + seed];
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), P = tokens(), r = rng(9173 + seed * 31), sea = seed !== 2, s = 32;
  if (sea) { g.fillStyle = '#a9d8e4'; g.fillRect(0, 0, N, N); }
  g.strokeStyle = sea ? '#bde3ec' : '#d3c19b'; g.lineWidth = 1.7; g.lineCap = 'round';
  for (let j = -1; j * s * 0.5 < N + s; j++) for (let x = (j & 1) * s - s; x < N + 2 * s; x += 2 * s) for (let q = 1; q <= 3; q++) { g.beginPath(); g.arc(x, j * s * 0.5 + s * 0.5, s * q / 3 - 1, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); }
  // a few long fibres, wrapped at the edges
  for (let i = 0; i < 46; i++) {
    const x = r() * N, y = r() * N, a = r() * Math.PI, L = 10 + r() * 24, bend = (r() - 0.5) * 8;
    g.strokeStyle = hexA(r() < 0.6 ? '#ffffff' : sea ? '#7fbfd2' : P['yin-2'], sea ? 0.32 : 0.14); g.lineWidth = 0.9;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const x0 = x + dx, y0 = y + dy; if (x0 < -40 || y0 < -40 || x0 > N + 40 || y0 > N + 40) continue;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a) * L / 2 - Math.sin(a) * bend, y0 + Math.sin(a) * L / 2 + Math.cos(a) * bend, x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); g.stroke();
    }
  }
  return (tiles['p' + seed] = c);
}
/** 云纹 tile (512 px, transparent): curled cloud scrolls. kind 0: white, on the sea sheet; 1: pale blue, on the banks of paper cloud. */
function cloudTile(kind) {
  const key = 'cloud' + (kind | 0);
  if (tiles[key]) return tiles[key];
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), r = rng(4421 + (kind | 0) * 77), ink = kind ? '#9cc9da' : '#ffffff', al = kind ? 0.6 : 0.42;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const curl = (x, y, s, dir) => { // one 卷云: a spiral head and a long tail that thins
    g.beginPath();
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = dir * (t * Math.PI * 2.6), rr = s * (0.12 + 0.88 * t); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.72; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    const ex = x + Math.cos(dir * Math.PI * 2.6) * s, ey = y + Math.sin(dir * Math.PI * 2.6) * s * 0.72;
    g.bezierCurveTo(ex + dir * s * 0.8, ey + s * 0.5, ex + dir * s * 2.2, ey + s * 0.2, ex + dir * s * 3.4, ey + s * 0.55);
    g.stroke();
  };
  const spots = [];
  for (let i = 0; i < 9; i++) {
    let x, y, ok = false;
    for (let k = 0; k < 30 && !ok; k++) { x = 90 + r() * (N - 180); y = 40 + r() * (N - 80); ok = spots.every((q) => Math.hypot(q[0] - x, q[1] - y) > 130); }
    if (!ok) continue; spots.push([x, y]);
    const s = 14 + r() * 13, dir = r() < 0.5 ? 1 : -1;
    g.strokeStyle = hexA(ink, al); g.lineWidth = 2.6; curl(x, y, s, dir); g.lineWidth = 2; curl(x + dir * s * 1.6, y + s * 0.9, s * 0.62, -dir);
  }
  return (tiles[key] = c);
}
/** A seal drawn in code (SVG): square or round, uneven edge, one or two characters.
    opts {shape:'square'|'round', size px, hollow, color, seed, white (白文: paper text on ink; default) } // [atlas] until WB.ui.seal */
function seal(text, o) {
  o = o || {};
  if (WB.ui && WB.ui.seal && !o.own) { try { const n = WB.ui.seal(text, o); if (n && n.nodeType) return n; } catch (e) { /* ours */ } }
  const NS = 'http://www.w3.org/2000/svg', P = tokens(), size = o.size || 28, col = o.color || P.zhu;
  const r = rng(o.seed || [...String(text)].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 40 40'); svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('class', 'atl-seal' + (o.hollow ? ' hollow' : '') + (o.cls ? ' ' + o.cls : '')); svg.setAttribute('aria-hidden', 'true');
  const pts = [];
  if (o.shape === 'round') for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, rr = 17.2 + (r() - 0.5) * 1.6; pts.push([20 + Math.cos(a) * rr, 20 + Math.sin(a) * rr]); }
  else { const e = (v) => v + (r() - 0.5) * 1.5; const k = 3.2; for (const [x, y] of [[k, k], [14, k], [26, k], [40 - k, k], [40 - k, 14], [40 - k, 26], [40 - k, 40 - k], [26, 40 - k], [14, 40 - k], [k, 40 - k], [k, 26], [k, 14]]) pts.push([e(x), e(y)]); }
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z');
  if (o.hollow) { path.setAttribute('fill', 'none'); path.setAttribute('stroke', col); path.setAttribute('stroke-width', '1.6'); path.setAttribute('stroke-dasharray', o.dash ? '3 2.4' : 'none'); }
  else path.setAttribute('fill', col);
  svg.appendChild(path);
  const chars = [...String(text || '')].slice(0, 2);
  if (chars.length) {
    const tx = document.createElementNS(NS, 'text');
    tx.setAttribute('x', '20'); tx.setAttribute('text-anchor', 'middle'); tx.setAttribute('font-family', '"Kaiti SC","STKaiti","KaiTi","BiauKai",serif');
    tx.setAttribute('fill', o.hollow ? col : (o.ink || P['zq-0']));
    if (chars.length === 1) { tx.setAttribute('y', '28.5'); tx.setAttribute('font-size', '25'); tx.textContent = chars[0]; }
    else { tx.setAttribute('y', '19'); tx.setAttribute('font-size', '15.5'); tx.textContent = chars[0]; const t2 = tx.cloneNode(); t2.setAttribute('y', '35'); t2.textContent = chars[1]; svg.appendChild(t2); }
    svg.appendChild(tx);
  }
  return svg;
}
/** The grade's seal: 过 · 破 · 和 (DESIGN §5.5), or a hollow place when there is none. */
function gradeSeal(g, size, extra) {
  const ch = g ? T('grade.' + g) : '';
  const P = tokens();
  if (WB.ui && WB.ui.seal) {
    try { const n = WB.ui.seal(ch, { size: size || 22, shape: g === 'harmony' ? 'round' : 'square', tone: g === 'pass' || !g ? 'yin' : 'zhu', hollow: !g, seed: 'g' + (g || 'none') }); n.classList.add('g-' + (g || 'none')); return n; } catch (e) { /* ours */ }
  }
  return seal(ch, Object.assign({ size: size || 22, shape: g === 'harmony' ? 'round' : 'square', hollow: !g, dash: !g, color: g ? (g === 'pass' ? P['yin-2'] : P.zhu) : P['yin-2'], cls: 'g-' + (g || 'none'), own: true }, extra || {}));
}
function load(storage) { try { return parse(storage && storage.getItem(KEY)); } catch (e) { return empty(); } }

WB.atlas = { KEY, CHART_KEY, GRADE, better, view, empty, parse, feed, stale, journal, marks, keepers, figures, summary, demo, hourName, dayName, cn, keeperName, bellName, load,
  kit: { tokens, paperTile, cloudTile, seal, gradeSeal, rng, hexA } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
