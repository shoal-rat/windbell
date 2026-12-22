/* WB.result — the card after every duel: one met in the world, one chosen at the stage door, a practised tune (docs/api/ui.md §result).
   [atlas] 6d made it one scroll; [door] 8q made it the card of a rhythm game: an open sheet in two halves.
   Left, the verdict: the rank stamped large into the paper, the points, how far ahead of or behind her own best run, what is missing to
   the next rank, a seal and a small rank for each movement, 连珠 / 无瑕, one line from the keeper.
   Right, 复盘 the looking back: this run over the best run with the piece's sections behind, the weakest stretch in one plain sentence,
   early ↔ late with the mean (and the calibration card when the whole run leans one way), the keeper's three requests.
   On a phone the halves are two pages (tabs). Without record.review (docs/api/score.md) the card is the verdict's plain part alone.
   A: show(record, {again?, practice?(i), whole?, another?, world?, calibrate?, tier?(id)}) → card element · isOpen() · close() · again() (what R does)
      record = sim.record ({track, keeper (id), mode, grades[3], miao, zhun, combo, encore?, review?, practice?}) + the shell's
      {title?, chart?, hits?, twist?, daily?: {streak}}
   Keys on the card: R once more · 1 2 3 practise that tune · Esc back to the isles; pad Y once more. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
const GR = { pass: 1, break: 2, harmony: 3 };
const LEAN = 25, LEAN_N = 60; // ms, answers: from here on the whole run leans one way
let card = null, cbs = null, chosen = false, timers = [], padRaf = 0;

function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
const reduced = () => (WB.ui && WB.ui.reduced ? WB.ui.reduced() : !!(root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
const sound = (n) => { if (WB.ui && WB.ui.sound) WB.ui.sound(n); };
const U = () => WB.scoreUi;

function keeperId(k) {
  const K = WB.duel && WB.duel.keepers;
  if (K && K[k]) return k;
  if (!k || !WB.atlas) return null;
  const all = WB.atlas.keepers(WB.atlas.view({}));
  const f = all.find((x) => x.name === k || String(k).indexOf(x.name) >= 0); return f ? f.who : null;
}
function titleOf(r) {
  if (r.title) return WB.text.name(r.title);
  const L = WB.library, e = L && L.find ? L.find(r.track) : null; if (e) return e.kind === 'file' ? e.title : WB.text.name(e.title);
  const P = WB.music && WB.music.get ? WB.music.get(r.track) : null; return WB.text.name(P && P.title);
}
function chartOf(r) {
  if (r.chart) return r.chart;
  try { const L = WB.library, c = L && L.chart ? L.chart(r.track) : null; if (c) return c; } catch (e) { /* below */ }
  try { return WB.music && WB.music.chart ? WB.music.chart(r.track) : null; } catch (e) { return null; }
}
function build() {
  if (card) return card;
  const stage = document.getElementById('stage') || document.body;
  const onClose = () => { clear(); if (!chosen) { chosen = true; const f = cbs && (cbs.world || cbs.another || cbs.again); if (f) f(); } };
  if (WB.ui && WB.ui.card) card = WB.ui.card('songresult', { kind: 'scroll', title: ' ', host: stage, onClose });
  else { // [atlas] until WB.ui.card
    card = h('div', 'wcard scroll'); card.id = 'songresult'; card.hidden = true; const pp = h('div', 'paper'); pp.appendChild(h('h2', 'wcard-title')); card.body = h('div', 'wcard-body'); pp.appendChild(card.body); card.appendChild(pp); stage.appendChild(card);
    card.open = () => { card.hidden = false; return card; }; card.close = () => { card.hidden = true; onClose(); return card; }; card.isOpen = () => !card.hidden;
  }
  card.classList.add('atl-result', 'dr-result');
  root.addEventListener('keydown', key, true);
  return card;
}
function clear() { for (const t of timers) clearTimeout(t); timers.length = 0; cancelAnimationFrame(padRaf); padRaf = 0; }
const isOpen = () => !!(card && !card.hidden && card.isOpen && card.isOpen());
/** One choice, once: the card goes and the shell does it. */
function go(k, arg) { if (chosen || !cbs || !cbs[k]) return false; chosen = true; sound('ui.pick'); const f = cbs[k]; card.close(true); f(arg); return true; }
function key(e) {
  if (!isOpen() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (WB.ui && WB.ui.top && WB.ui.top() !== card) return;
  const i = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : e.code === 'Digit3' ? 2 : -1;
  if ((e.code === 'KeyR' && go('again')) || (i >= 0 && go('practice', i))) { e.preventDefault(); e.stopImmediatePropagation(); }
}
/** Pad Y = once more (the kit's pad walk has no use for it). */
function padLoop() {
  let was = true;
  const f = () => { if (!isOpen()) return; let on = false; const G = root.navigator && navigator.getGamepads ? navigator.getGamepads() : []; for (const g of G) if (g && g.connected && g.buttons[3] && g.buttons[3].pressed) on = true; if (on && !was) { if (go('again')) return; } was = on; padRaf = requestAnimationFrame(f); };
  padRaf = requestAnimationFrame(f);
}

// ------------------------------------------------------------------ the left half: the verdict
function verdict(r, rv, o) {
  const box = h('section', 'dr-verdict'), S = U(), prac = o.prac >= 0;
  if (rv && S) {
    const top = h('div', 'dr-top'), st = h('div', 'dr-stamped r-' + rv.rank), px = 150;
    st.appendChild(S.stamp(rv.rank, px, { dent: true })); top.appendChild(st);
    const num = h('div', 'dr-num'), d = S.digits(7); d.classList.add('big'); num.setAttribute('aria-label', T('door.pts') + ' ' + S.pts(rv.pts)); num.appendChild(d); box._digits = d;
    const dl = h('p', 'dr-delta');
    if (prac) dl.append(h('span', '', T('door.prac.note')));
    else if (typeof rv.delta !== 'number') dl.append(h('b', 'dr-new first', T('door.new1')));
    else if (rv.isBest && rv.delta > 0) dl.append(h('b', 'dr-new', T('door.new')), h('span', 'num up', S.delta(rv.delta)));
    else if (rv.delta === 0) dl.append(h('span', '', T('door.same')));
    else dl.append(h('span', 'num down', S.delta(rv.delta)), h('span', 'was', T('door.best.line', S.pts(rv.pts - rv.delta))));
    num.appendChild(dl);
    num.appendChild(h('p', 'dr-rankname', S.rankName(rv.rank)));
    const nx = nextRank(rv); if (nx) num.appendChild(h('p', 'dr-nextrank', nx));
    const mk = h('div', 'dr-marks');
    if (rv.flawless) mk.appendChild(mark('door.flawless', 'gold')); else if (rv.full) mk.appendChild(mark('door.full', ''));
    if (mk.children.length) num.appendChild(mk);
    top.appendChild(num); box.appendChild(top);
  }
  // three movements: what became of her ring, and how each was played
  const seals = h('div', 'atl-rseals');
  for (let i = 0; i < 3; i++) {
    const s = h('div', 'atl-rs' + (prac && o.prac !== i ? ' off' : '')); s.appendChild(WB.atlas.kit.gradeSeal(o.grades[i], 54));
    const m = rv && rv.movements && rv.movements[i];
    if (m && m.rank && S && !(prac && o.prac !== i)) { const q = S.stamp(m.rank, 30, { seed: i }); q.classList.add('dr-mrank'); s.appendChild(q); }
    if (o.newSeal[i]) { const n = WB.atlas.kit.seal(T('result.new'), { size: 20, seed: 'new' + i }); n.classList.add('atl-new'); s.appendChild(n); }
    if (o.enc[i]) { const d = h('i', 'atl-dot'); d.title = T('result.encore'); s.appendChild(d); }
    s.appendChild(tuneName(o.K && o.K.songs && o.K.songs[i] ? WB.text.name(o.K.songs[i].name) : ''));
    if (m && m.pts > 0 && S && !(prac && o.prac !== i)) s.appendChild(h('small', 'num', S.pts(m.pts)));
    seals.appendChild(s);
  }
  box.appendChild(seals); box._slots = [...seals.children];
  const counts = h('div', 'atl-rcounts'), chain = rv && rv.chain ? rv.chain : r.combo, C = [['miao', r.miao, 'door.n.miao'], ['zhun', r.zhun, 'door.n.zhun'], ['combo', chain, rv ? 'door.chain' : 'result.combo']];
  if (typeof r.hits === 'number') C.push(['hit', r.hits, 'door.hit']);
  for (const [k, v, t] of C) { const s = h('span', 'c-' + k); s.append(h('b', 'num', String(v | 0)), h('i', '', T(t))); counts.appendChild(s); }
  box.appendChild(counts);
  return box;
}
/** [first15] 「初更」「萤雪回廊」: two pieces, so that a narrow column breaks between them and not inside a name. */
function tuneName(t) { const e = h('em'), z = t.indexOf('「'), d = t.indexOf(' · '); if (z > 0) e.append(h('span', '', t.slice(0, z)), h('span', '', t.slice(z))); else if (d > 0) e.append(h('span', '', t.slice(0, d + 2)), ' ', h('span', '', t.slice(d + 3))); else e.textContent = t; return e; }
function mark(k, cls) { const b = h('b', 'dr-mark ' + cls, T(k)); b.title = T(k + '.d'); return b; }
/** What the next rank asks for: a number to aim at (the reason to play it once more). */
function nextRank(rv) {
  const R = U().ranks(), i = R.findIndex((x) => x.id === rv.rank); if (i <= 0) return '';
  const n = R[i - 1], gap = n.min - rv.pts, nm = WB.text.lang && WB.text.lang() === 'en' ? U().rankName(n.id) : n.ch; if (gap <= 0) return n.clean ? T('door.next.clean', nm) : '';
  return T('door.next.rank', nm, U().pts(gap));
}

// ------------------------------------------------------------------ the right half: looking back
function review(r, rv, chart, o) {
  const S = U(), box = h('section', 'dr-review');
  box.appendChild(h('h3', '', T('door.review')));
  box.appendChild(S.curve(rv, chart, { practice: o.prac >= 0 ? o.prac : undefined }));
  const w = S.weakest(rv, chart); box.appendChild(h('p', 'dr-dip', w ? w.text : T(rv.acc < 0.4 ? 'door.dip.low' : 'door.dip.none')));
  let hits = 0; if (rv.hist) for (const v of rv.hist) hits += v;
  if (hits > 0) {
    box.appendChild(S.hist(rv));
    const m = Math.round(rv.meanMs || 0);
    if (Math.abs(m) > LEAN && hits >= LEAN_N && cbs.calibrate) { // the whole run leans: her ears are not at fault, the delay is
      const p = h('p', 'dr-cal'), b = h('button', 'wbtn', T('door.calib.go')); b.type = 'button'; b.id = 'res-calib'; b.onclick = () => { sound('ui.pick'); cbs.calibrate(); };
      p.append(h('span', '', T(m > 0 ? 'door.calib.late' : 'door.calib.early', Math.abs(m))), b); box.appendChild(p);
    }
  }
  if (o.who && o.prac < 0) { const a = S.asksRow(o.who, { list: rv.asks }); if (!a.hidden) box.appendChild(a); if (rv.asks && rv.asks.length === 3 && rv.asks.every((x) => x.done) && rv.asks.some((x) => x.new)) a.appendChild(h('p', 'dr-gift', T('door.paper'))); }
  box._weak = w ? w.song : -1;
  return box;
}

function show(r, on) {
  r = r || {}; cbs = on || {}; chosen = false;
  const c = build(); clear();
  const S = U(), rv = r.review && typeof r.review.pts === 'number' && S ? r.review : null;
  const pv = r.practice !== undefined && r.practice !== null ? r.practice : rv && rv.practice, prac = typeof pv === 'number' ? pv : pv && typeof pv.movement === 'number' ? pv.movement : -1;
  const who = keeperId(r.keeper), K = who && WB.duel ? WB.duel.keepers[who] : null;
  const name = who && WB.atlas ? WB.atlas.keeperName(who) : (r.keeper || '');
  const grades = [0, 1, 2].map((i) => (r.grades && GR[r.grades[i]] ? r.grades[i] : null));
  const enc = [0, 1, 2].map((i) => !!(r.encore && typeof r.encore[i] === 'number' && r.encore[i] >= 0.6));
  // what is new: against the snapshot the journal took when this duel began
  const snap = WB.journal && WB.journal.snapshot ? WB.journal.snapshot() : null;
  const before = prac < 0 && snap && snap.who === who ? snap : null;
  const newSeal = grades.map((g, i) => !!(g && before && GR[g] > (GR[before.grades[i]] || 0)));
  const firstHe = !!(before && !before.anyHe && grades.includes('harmony'));
  const firstMeet = !!(before && !before.met);
  // the card
  const chart = rv ? chartOf(r) : null;
  c.classList.toggle('plain', !rv); c.dataset.page = '1';
  const title = c.querySelector('.wcard-title'); if (title) title.textContent = titleOf(r) || T('songresult.eyebrow');
  c.body.textContent = ''; { const old = c.querySelector('.atl-rfig'); if (old) old.remove(); }
  if (who && WB.figure && WB.figure.has(who)) { const f = h('div', 'atl-rfig'); f.appendChild(WB.figure.person(who, { w: 118, h: 140 })); c.appendChild(f); } // [orch] 8 the keeper leans over the card
  const sub = h('p', 'atl-rk'); sub.append(h('span', '', WB.text.name(name)));
  if (S && r.mode) sub.appendChild(S.chip(r.mode, (rv && rv.level) || S.level(chart || chartOf(r), who || '', r.mode)));
  if (prac >= 0) sub.appendChild(h('span', 'dr-tag', T('door.prac.title', T('door.mv.' + (prac + 1)))));
  else if (r.daily) sub.appendChild(h('span', 'dr-tag red', T('door.daily')));
  if (r.twist && S) sub.appendChild(h('span', 'dr-tag', S.twistName(r.twist)));
  c.body.appendChild(sub);
  const o = { who, K, grades, enc, newSeal, prac };
  const V = verdict(r, rv, o), sheet = h('div', 'dr-sheet'); let R = null;
  // her line, or what she teaches (the first time), and what is new
  const he = grades.filter((g) => g === 'harmony').length, br = grades.filter((g) => g === 'break' || g === 'harmony').length;
  const line = he === 3 ? T('result.line.harmony') : (K && K.lines && K.lines.win && br) ? K.lines.win : br ? T('result.line.break') : T('result.line.pass');
  if (prac < 0 && S && S.won && who) S.won(who); // [first15] (the falls at this keeper are forgotten)
  const taught = prac < 0 && WB.folds && WB.folds.lesson ? WB.folds.lesson(who) : null; // [arts] what she teaches
  if (taught) V.appendChild(taught); else if (prac < 0) V.appendChild(h('p', 'atl-rline', WB.text.name(line)));
  const news = h('div', 'atl-rnew');
  const nw = (txt) => { const s = h('span'); s.append(WB.atlas.kit.seal(T('result.new'), { size: 18, seed: txt }), document.createTextNode(txt)); news.appendChild(s); };
  if (firstMeet) nw(T('result.newmeet'));
  if (firstHe) nw(T('result.firsthe'));
  else if (newSeal.some(Boolean) && before && before.grades.some(Boolean)) nw(T('result.better'));
  if (r.daily) nw(r.daily.streak > 1 ? T('door.daily.done', r.daily.streak) : T('door.daily.done1'));
  if (news.children.length) V.appendChild(news);
  sheet.appendChild(V);
  if (rv) { R = review(r, rv, chart, o); sheet.appendChild(R); }
  if (rv) c.body.appendChild(tabs(c));
  { const op = opened(r, chart); if (op) (R && !R.querySelector('.dr-cal') && !(root.matchMedia && matchMedia('(max-width:700px)').matches) ? R : V).appendChild(op); } // on the half that has room for it
  c.body.appendChild(sheet);
  c.body.appendChild(buttons(r, rv, R ? R._weak : -1, prac));
  if (rv) c.body.appendChild(h('p', 'dr-keys', T(WB.input && WB.input.device && WB.input.device() === 'pad' ? 'door.keys.pad' : firstWin(r, prac) ? 'door.keys.first' : 'door.keys')));
  c.open();
  const lead = c.body.querySelector('.menu-buttons .main'); if (lead) lead.focus({ preventScroll: true });
  padLoop(); stage(V, R, rv);
  return c;
}
/** On a phone the two halves are two pages. */
function tabs(c) {
  const t = h('div', 'dr-tabs'); t.setAttribute('role', 'tablist');
  ['door.verdict', 'door.review'].forEach((k, i) => { const b = h('button', i ? '' : 'on', T(k)); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(!i));
    b.onclick = () => { c.dataset.page = String(i + 1); for (const x of t.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); } sound('ui.page'); }; t.appendChild(b); });
  return t;
}
/** This run opened a harder sheet of the song: it lies there to be taken up at once. */
function opened(r, chart) {
  const S = U(), L = S && S.newlyOpen && cbs.tier ? S.newlyOpen(r.track, r.keeper) : []; if (!L.length) return null; const box = h('div', 'dr-opened');
  for (const t of L) { const b = h('button', 'dr-open'); b.type = 'button'; b.dataset.tier = t; b.append(S.chip(t, chart ? S.level(chart, r.keeper, t) : 0, { big: true }), h('span', '', T('door.opened')), h('i', '', T('door.opened.go'))); b.onclick = () => go('tier', t); box.appendChild(b); }
  return box;
}
function buttons(r, rv, weak, prac) {
  const btns = h('div', 'menu-buttons'), add = (k, text, main) => { if (!cbs[k]) return; const b = h('button', 'wbtn' + (main ? ' main' : ''), text); b.type = 'button'; b.id = 'res-' + k; b.onclick = () => go(k); btns.appendChild(b); };
  const onward = firstWin(r, prac); if (onward) add('world', T('result.on'), true); // [first15] the first win at a keeper: one press goes on with the journey, playing it again stands beside it
  add('again', T(prac >= 0 ? 'door.again.prac' : 'door.again'), !onward);
  if (prac >= 0) add('whole', T('door.whole'), false);
  if (cbs.practice) { // practise one tune: the weakest is pointed out
    const g = h('span', 'dr-prac'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', T('door.prac')); g.appendChild(h('i', '', T('door.prac')));
    for (let i = 0; i < 3; i++) { const b = h('button', i === weak ? 'weak' : i === prac ? 'on' : '', T('select.mv.' + (i + 1))); b.type = 'button'; b.dataset.i = String(i); b.setAttribute('aria-label', T('door.prac.n', T('door.mv.' + (i + 1))) + (i === weak ? ' · ' + T('door.prac.weak') : '')); b.title = b.getAttribute('aria-label'); b.onclick = () => go('practice', i); g.appendChild(b); }
    btns.appendChild(g);
  }
  add('another', T('result.another'), false);
  if (!onward) add('world', T('result.world'), !cbs.again);
  return btns;
}
/** [first15] Was this the win that taught her keeper's fold? (sim.arts.news = {id, from, to}, from 0 the first time) */
function firstWin(r, prac) { const s = WB.game && WB.game.sim ? WB.game.sim() : null, n = s && s.arts ? s.arts.news : null; return !!(prac < 0 && r.onward && cbs.world && n && !n.from); }
/** The order things land in: the wheels roll, the rank falls into the paper, the three seals, then what is new. Every button works from the first frame. */
function stage(V, R, rv) {
  const st = V.querySelector('.dr-stamped'), slots = V._slots, late = [V.querySelector('.dr-delta'), V.querySelector('.dr-marks'), V.querySelector('.dr-nextrank')].filter(Boolean), D = V._digits;
  if (reduced()) { if (D) D.set(rv.pts); if (st) st.classList.add('in'); for (const s of slots) s.classList.add('stamped'); for (const e of late) e.classList.add('in'); if (R) R.classList.add('in'); return; }
  const at = (ms, f) => timers.push(setTimeout(f, ms));
  let t = 260;
  if (rv) { at(160, () => D.set(rv.pts)); at(820, () => { st.classList.add('in'); sound('ui.seal'); if (card) { card.classList.remove('thud'); void card.offsetWidth; card.classList.add('thud'); } }); at(300, () => R.classList.add('in')); t = 1160; }
  slots.forEach((s, i) => at(t + i * (rv ? 170 : 420), () => { s.classList.add('stamped'); if (!s.classList.contains('off')) sound('ui.seal'); }));
  for (const e of late) at(1000, () => e.classList.add('in'));
}
WB.result = { show, isOpen, close: () => { if (card && card.close) { chosen = true; card.close(true); } }, again: () => isOpen() && go('again'), card: () => card };
})(typeof globalThis !== 'undefined' ? globalThis : this);
