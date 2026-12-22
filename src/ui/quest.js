/* WB.questUi — the journey on the screen (owner: guide; contract docs/api/quest.md §guidance, language docs/api/ui.md).
   · the tag (top left): act seal · short text · count · a folded arrow that turns to the target · distance; it opens to the whole
     sentence + the aside for 6 s when the step changes, on T and when she comes back; a second small tag for what she carries
   · the slip a person speaks on (scene): portrait, name, one line, a turned corner = next (Enter · the focus key · click · tap · pad A)
   · the act's sheet (an act begins / is folded away) and 上回…接下来… when a journey goes on
   One thing at a time: scene > sheet > region title > toast > teaching slip. busy() is what the other pieces ask.
   A: init(hud) · update(sim, o) per frame · onEvent(ev, sim) · reset(sim, back) · thread(sim) (T) · next() → bool · focusEdge() ·
      busy() · later(fn) (a region title waits) · mode(v?) 'always' | 'need' | 'off' · knots(sim) → {on, x, z, on2, x2, z2} (compass) ·
      place(sim) → {act, step} words for the title · replay(list) */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
const has = (k) => { const v = WB.text.t(k); return !!v && v !== k; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const svg = (s) => { const b = document.createElement('span'); b.innerHTML = s; return b.firstElementChild; };
const MODES = ['always', 'need', 'off'], GKEY = 'windbell.guide.v1';
const OPEN_S = 6.5, LOST_S = 75, SHOT = !!(root.location && /(?:^|[?&])shot=1(?:&|$)/.test(root.location.search));

let d = null, cur = null, warned = false;
const tg = { x: 0, y: 0, z: 0, kind: '', id: '', name: '', r: 0 }, t2 = { x: 0, y: 0, z: 0, kind: '', id: '', name: '', r: 0 };
const kn = { on: false, x: 0, z: 0, on2: false, x2: 0, z2: 0, show: false };
// what is on the tag now
let key = '', openT = 0, wantOpen = false, openKey = '', doneT = 0, distKey = '', carryKey = '', stripK = -1, away = null, last = 0, qrb = -1, idleT = 0;
// scene · sheet
let sc = null, scI = -1, scEl = null, sheet = null, sheets = [], held = null, heldAt = 0, fresh = false;
// the "lost" help
let bestD = 1e9, bestT = 0, stepSeen = '', shownT = 0, topWas = null, curtainT = 0;

const quest = () => WB.quest || null;
const guard = (fn, d0) => { try { return fn(); } catch (e) { if (!warned) { warned = true; console.error('questUi', e); } return d0; } };

function mode(v) {
  if (v !== undefined && MODES.includes(v)) {
    cur = v; const s = WB.game && WB.game.settings && WB.game.settings(); if (s) s.guide = v;
    if (!SHOT) try { root.localStorage.setItem(GKEY, v); } catch (e) { /* no storage: this session only */ }
    key = ''; distKey = '';
  }
  if (cur === null) {
    const s = WB.game && WB.game.settings && WB.game.settings(); let m = s && s.guide;
    if (!MODES.includes(m)) { try { m = root.localStorage.getItem(GKEY); } catch (e) { m = null; } }
    cur = MODES.includes(m) ? m : 'need';
  }
  return cur;
}

const ARROW = '<svg class="qr-arrow" viewBox="-12 -12 24 24" aria-hidden="true"><path class="rim" d="M0-10 8 8 0 3.5-8 8Z"/><path d="M0-10 8 8 0 3.5Z" fill="#b83020"/><path d="M0-10-8 8 0 3.5Z" fill="#ea5a43"/></svg>';
const LETTER = '<svg class="qc-ic" viewBox="0 0 26 26" aria-hidden="true"><path class="rim" d="M13 2 24 13 13 24 2 13Z"/><path d="M13 2 24 13 13 24 2 13Z" fill="#fff9ec"/><path d="M13 2 24 13H13Z" fill="#f3d9b0"/><path d="M13 24 2 13h11Z" fill="#e9c48e"/><path d="M13 13 2 13 13 2Z" fill="#fdf0d6"/><path d="M8 8 18 18" stroke="#d8412c" stroke-width="2.4"/></svg>';

function init() {
  const hud = document.getElementById('hud'); if (!hud || d) return;
  d = { hud };
  // the tag
  d.road = el('div'); d.road.id = 'qroad'; d.road.className = 'away';
  d.tag = el('button', 'qr-tag'); d.tag.id = 'qtag'; d.tag.type = 'button'; d.tag.tabIndex = -1;
  d.seal = el('span', 'qr-seal'); d.text = el('b', 'qr-t'); d.count = el('i', 'qr-n'); d.arrow = svg(ARROW); d.dist = el('span', 'qr-d');
  d.cap = el('kbd', 'cap qr-k', 'T'); d.pull = el('i', 'qr-pull', '引');
  d.tag.append(d.seal, d.text, d.count, d.arrow, d.dist, d.cap, d.pull);
  d.tag.setAttribute('aria-label', T('quest.thread'));
  d.open = el('div', 'qr-open'); d.open.hidden = true; d.open.setAttribute('aria-live', 'polite');
  d.line = el('p', 'qr-line'); d.aside = el('div', 'qr-aside'); d.asideFig = el('span', 'qr-fig'); d.asideText = el('span'); d.aside.append(d.asideFig, d.asideText); d.open.append(d.line, d.aside);
  d.carry = el('div', 'qr-carry'); d.carry.hidden = true;
  d.cname = el('b'); d.cto = el('span', 'qc-to'); d.crule = el('small'); d.cstrip = el('i', 'qc-strip'); d.cbar = el('i'); d.cstrip.appendChild(d.cbar);
  d.cic = svg(LETTER); d.carry.append(d.cic, d.cname, d.cto, d.crule, d.cstrip);
  d.road.append(d.tag, d.open, d.carry); hud.appendChild(d.road);
  // the slip a person speaks on; the act's sheet stands in the same place
  d.scene = el('div', 'qs'); d.scene.id = 'qscene'; d.scene.hidden = true; d.scene.setAttribute('aria-live', 'polite');
  d.sfig = el('div', 'qs-fig'); d.sbody = el('div', 'qs-body'); d.sname = el('b', 'qs-name'); d.sline = el('p', 'qs-line'); d.sdots = el('i', 'qs-dots');
  d.snext = el('button', 'qs-next'); d.snext.type = 'button'; d.snext.tabIndex = -1; d.snext.setAttribute('aria-label', T('quest.next'));
  d.skey = el('kbd', 'cap qs-key', '↵'); d.sbody.append(d.sname, d.sline, d.sdots); d.scene.append(d.sfig, d.sbody, d.skey, d.snext); hud.appendChild(d.scene);
  d.sheet = el('div', 'qa'); d.sheet.id = 'qact'; d.sheet.hidden = true; d.sheet.setAttribute('aria-live', 'polite'); hud.appendChild(d.sheet);
  for (const n of [d.scene, d.sheet]) n.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); next(); });
  d.tag.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (WB.game && WB.game.sim) thread(WB.game.sim()); });
  root.addEventListener('keydown', (e) => {
    if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    if (e.repeat || !playing() || (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) return;
    if (next()) e.preventDefault();
  });
  root.addEventListener('resize', () => { qrb = -1; });
}
const playing = () => { const G = WB.game; return !G || !G.state || (G.state() === 'playing' && !(G.held && G.held().length)); };

/** The interface forgets what it showed: a new journey (back = false) or one that goes on (back = true). */
function reset(sim, back) {
  key = ''; openKey = ''; openT = 0; wantOpen = false; doneT = 0; curtainT = 0; carryKey = ''; distKey = ''; stripK = -1; sheets = []; held = null; sc = null; scI = -1; bestD = 1e9; bestT = 0; stepSeen = ''; shownT = 0; blown.length = 0; // [bugs] blown: a flower that still waited to be said was told again with the first bell of the next journey
  fresh = !back; due = !!(sim && sim.quest && sim.quest.due);
  if (!d) return;
  d.scene.hidden = true; d.sheet.hidden = true; sheet = null; d.open.hidden = true; d.carry.hidden = true; d.road.classList.remove('done');
  if (back && quest() && sim && sim.quest) sheets.push({ kind: 'back' });
  wantOpen = !!(sim && sim.quest);
}

// ---------------------------------------------------------------- the queue: one thing at a time
const freeOf = (sim) => sim.phase === 'explore' || (sim.phase === 'win' && !!(sim.record && sim.record.shown));
const busy = () => !!(d && (due || !d.scene.hidden || !d.sheet.hidden || (sheets.length && !waiting)));
/** [first15] One voice at a time on the left: the sentence under the tag waits for the slip that hangs there, and the next slip waits for the sentence. */
const speaking = (now) => !!(d && wasFree && !away && playing() && mode() !== 'off' && (openT > 0.3 || (!now && wantOpen && doneT <= 0 && key))); // now: only while it stands there
let openFor = 0; const blown = []; // flowers that came while somebody was speaking: said together
let due = false;     // the opening lines are about to be spoken
let waiting = false; // sheets are due but cannot open now (a duel, a card): nobody else has to wait for them
/** A region title waits its turn; only the last one is kept (she has left the others). */
function later(fn) { if (due || (sc && sc.kind === 'start')) return; held = fn; heldAt = performance.now(); } // (the opening says where she is)

/** Next line / close the sheet. → true if there was something to turn. */
function next() {
  if (!d) return false;
  const s = WB.game && WB.game.sim ? WB.game.sim() : null, A = quest();
  if (!d.scene.hidden && sc && s && A && A.next) { guard(() => A.next(s)); if (WB.ui) WB.ui.sound('ui.page'); scene(s, true); return true; }
  if (sheet && !d.sheet.hidden) { closeSheet(); return true; }
  return false;
}

// ---------------------------------------------------------------- the slip of a scene
function speaker(who, station) {
  d.sfig.textContent = '';
  if (who && WB.figure && WB.figure.has(who)) { const touch = document.body.classList.contains('touch'); d.sfig.appendChild(WB.figure.person(who, { w: touch ? 92 : 128, h: touch ? 104 : 146 })); d.sfig.className = 'qs-fig'; }
  else { d.sfig.className = 'qs-fig pic'; if (WB.flower && WB.flower.station) d.sfig.appendChild(WB.flower.station(station, document.body.classList.contains('touch') ? 76 : 104)); }
}
function nameOf(who) { return who && has('npc.' + who + '.name') ? T('npc.' + who + '.name') : who && WB.cast && WB.cast.name ? WB.cast.name(who) || '' : ''; }
function scene(sim, now) {
  const s = sim.quest && freeOf(sim) && !away ? sim.quest.scene : null;
  if (!s) {
    if (!d.scene.hidden && !d.scene.classList.contains('out')) { const n = d.scene; n.classList.add('out'); setTimeout(() => { n.classList.remove('out'); if (!sc) n.hidden = true; }, WB.ui.reduced() ? 10 : 220); if (openT <= 0) wantOpen = true; }
    sc = null; scI = -1; return;
  }
  if (!d.sheet.hidden) return; // the sheet closes first
  if (s !== sc) {
    sc = s; scI = -1; d.scene.classList.remove('out'); d.scene.hidden = false;
    const who = s.who || (s.npc && WB.world.get('npc', s.npc) || {}).who || '';
    speaker(who, s.kind === 'end' ? 'fair' : 'home');
    const nm = nameOf(who); d.sname.textContent = nm || (s.kind === 'start' ? T('act.wedge') + ' · ' + T('act.wedge.t') : s.kind === 'end' ? T('act.coda.t') : '');
    d.scene.dataset.kind = s.kind || ''; d.scene.style.animation = 'none'; void d.scene.offsetWidth; d.scene.style.animation = '';
    if (WB.ui) WB.ui.sound('ui.open');
  }
  const i = s.i | 0, n = s.keys ? s.keys.length : 0;
  if (i !== scI && i < n) {
    scI = i; qrb = -1; const a = s.args; d.sline.textContent = Array.isArray(a) ? T(s.keys[i], ...a) : T(s.keys[i]);
    d.sdots.textContent = ''; if (n > 1) for (let k = 0; k < n; k++) d.sdots.appendChild(el('i', k === i ? 'on' : k < i ? 'past' : ''));
    d.scene.classList.toggle('last', i >= n - 1);
    const dv = WB.input && WB.input.device ? WB.input.device() : 'key'; if (dv === 'mouse') d.skey.replaceChildren(WB.ui.cap('mL')); else d.skey.textContent = dv === 'pad' ? 'A' : '↵'; d.skey.classList.toggle('bare', dv === 'mouse'); d.skey.hidden = dv === 'touch' || document.body.classList.contains('touch');
    if (!WB.ui.reduced() && d.sline.animate) d.sline.animate([{ opacity: 0, transform: 'translateX(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }
}

// ---------------------------------------------------------------- the act's sheet: folds open, stands, folds away
const actOf = (id) => { const A = quest(); return A && A.ACTS ? A.ACTS.find((a) => a.id === id) : null; };
function pics(box, act, size, walked) {
  const a = actOf(act); if (!a || !WB.flower || !WB.flower.station) return;
  for (const s of a.stations) { const n = el('i', walked && !walked(s) ? 'blank' : ''); n.appendChild(WB.flower.station(s, size)); box.appendChild(n); }
}
function openSheet(it, sim) {
  const n = d.sheet; n.textContent = ''; n.className = 'qa k-' + it.kind; let hold = 4.8;
  if (it.kind === 'back') {
    const pl = place(sim), where = pl.where;
    const box = el('div', 'qa-body'); box.append(el('small', 'qa-act', T('quest.back', where)), el('p', 'qa-line', pl.step ? T('quest.back.next', pl.step) : T('quest.free')));
    const p = el('div', 'qa-pics'); const st = pl.station; if (st && WB.flower && WB.flower.station) { const i = el('i'); i.appendChild(WB.flower.station(st, 74)); p.appendChild(i); }
    n.append(p, box); hold = 5.6;
  } else {
    const end = it.kind === 'end', box = el('div', 'qa-body'), h = el('div', 'qa-head');
    h.append(el('small', 'qa-act', T('act.' + it.id)), el('b', 'qa-title', T('act.' + it.id + '.t')));
    box.append(h, el('p', 'qa-line', end ? T('act.done') : T('act.' + it.id + '.d')));
    const p = el('div', 'qa-pics'); pics(p, it.id, 74, null);
    n.append(p, box);
    if (end) { hold = 3; const s = WB.ui.seal(T('quest.seal.done'), { size: 44, tone: 'zhu' }); s.classList.add('qa-stamp'); n.appendChild(s); }
  }
  n.hidden = false; n.style.animation = 'none'; void n.offsetWidth; n.style.animation = '';
  sheet = { it, t: still ? 1e9 : hold * pace() }; if (WB.ui) WB.ui.sound('ui.open');
}
function closeSheet() {
  if (!sheet) return; const n = d.sheet, was = sheet; sheet = null; n.classList.add('out');
  setTimeout(() => { if (!sheet) { n.hidden = true; n.classList.remove('out'); } }, WB.ui.reduced() ? 10 : 260);
  if (was.it.kind !== 'end') wantOpen = true;
}

/** The words for "where the journey stands" of a live or a restored sim: {act, title, step, where, station}. */
function place(sim) {
  const A = quest(), o = { act: '', title: '', step: '', where: '', station: '' }; if (!A || !sim || !sim.quest) return o;
  return guard(() => {
    const q = sim.quest, st = A.current(sim), act = q.act || (st && st.act) || 'wedge';
    if (has('act.' + act)) { o.act = T('act.' + act); o.title = T('act.' + act + '.t'); }
    const id = st ? String(st.id) : String(q.step || ''); o.station = id.split('.')[0] || 'home'; if (!A.STATION(o.station)) o.station = 'fair';
    if (st && st.tag) { o.step = T(st.tag); const c = st.count ? st.count(sim) : null; if (c && c[1] > 1) o.step += ' ' + T('quest.count', c[0], c[1]); }
    const P = sim.p && sim.p.pos; o.where = (P && WB.world.placeName && WB.text.name(WB.world.placeName(P.x, P.z))) || sim.way || T('place.open');
    return o;
  }, o);
}

/** A saved journey as the quest module wants to see it (nothing runs: the title only reads where it stands). */
function fromSave(sv) {
  const o = sv && sv.sim, A = quest(); if (!o || !A || !A.restore) return null;
  const S = (a) => new Set(Array.isArray(a) ? a : []), pos = Array.isArray(o.pos) ? o.pos : [0, 0, 0];
  const sim = { visited: S(o.bells), found: S(o.notes), won: S(o.gates), seen: S(o.seen), lit: S(o.lit), regions: S(o.regions), grades: o.grades || {}, encores: o.encores || {}, records: o.records || {}, phase: 'explore', events: [], time: 0, clock: 0, talk: null, note: '',
    p: { pos: { x: +pos[0] || 0, y: +pos[1] || 0, z: +pos[2] || 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0 }, quest: null };
  return guard(() => { A.init(sim); A.restore(sim, o); const F = WB.arts; if (F && F.init && F.restore) { F.init(sim); F.restore(sim, o); } return sim.quest ? sim : null; }, null); // [orch] the folds too: their page opens from the title
}
/** The title's 继续 slip: the act and the step beside it, in small letters. */
function menu(b, sv) {
  const sim = fromSave(sv), pl = sim ? place(sim) : null, st = pl ? String(pl.step || '').split(' · ').pop() : '', words = pl && pl.act ? T('menu.at', pl.act, st && st.length <= 22 ? st : pl.title) : ''; // (whom, not where and whom: the slip hangs in one line)
  b.textContent = ''; b.appendChild(el('em', '', T('menu.continue'))); b.classList.toggle('at', !!words); if (words) b.appendChild(el('small', '', words));
}

// ---------------------------------------------------------------- the tag
const SQ = (sim, t) => { const P = sim.p.pos; return Math.hypot(t.x - P.x, t.y - P.y, t.z - P.z); };
function distText(m) { return m >= 1000 ? T('quest.dist.km', (m / 1000).toFixed(1)) : T('quest.dist', m < 100 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 10) * 10); }
const pace = () => (WB.text.lang && WB.text.lang() === 'en' ? 1.45 : 1); // an English line has three times the letters and is read twice as fast
function open(s) { openT = s || OPEN_S * pace(); openFor = 0; wantOpen = false; openKey = ''; if (d) d.open.classList.remove('out'); }
function thread(sim) {
  const A = quest(); if (!d || !A || !sim || !sim.quest || sim.phase !== 'explore') return false;
  if (sim.quest.thread > 0.6 && openT > 0.5 && mode() !== 'always') { openT = 0.01; return true; } // a second press folds the sentence away
  guard(() => A.thread(sim)); key = ''; open(); if (WB.ui) WB.ui.sound('ui.pick');
  if (WB.teach && WB.teach.done) WB.teach.done('thread');
  return true;
}
function sealFor(act, pinned) {
  const ch = pinned ? T('quest.seal.pin') : has('act.' + act + '.t') ? WB.text.t('quest.seal.' + act) : '路';
  d.seal.textContent = ''; d.seal.appendChild(WB.ui.seal(ch, { size: 21, tone: pinned ? 'jin' : 'zhu' }));
}
function tag(sim) {
  const A = quest(), q = sim.quest, st = guard(() => A.current(sim), null), pin = q.pin;
  tg.name = ''; tg.r = 0; const t = guard(() => A.target(sim, tg), null) || null;
  kn.on = !!t; if (t) { const led = Number.isFinite(t.vx); kn.x = led ? t.vx : t.x; kn.z = led ? t.vz : t.z; } // round a rock when the straight way is barred
  if (doneT > 0) return; // the finished step is still being stamped
  const c = !pin && st && st.count ? guard(() => st.count(sim), null) : null, k = (pin ? 'p:' + pin.kind + pin.id : st ? st.id : '-') + (c ? ':' + c[0] + '/' + c[1] : '');
  if (k !== key) {
    const was = key; key = k;
    sealFor(q.act || 'wedge', !!pin);
    let tx = pin ? (t && t.name) || T('quest.pinned', '') : st ? T(st.tag) : T('quest.free.s'); if (tx.length > 13 && root.innerWidth <= 480) tx = tx.split(' · ').pop().replace(/^Bells? of /, ''); // a narrow page: whom, without where
    d.text.textContent = tx;
    d.count.textContent = c && c[1] > 1 ? T('quest.count', c[0], c[1]) : ''; d.count.hidden = !(c && c[1] > 1);
    if (was && c && d.count.animate && !WB.ui.reduced()) d.count.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.6,1)' });
    distKey = '';
  }
  // the sentence and the aside
  if (openT > 0 && openKey !== k) {
    const was = openKey && d.line.textContent; openKey = k; qrb = -1; d.cap.textContent = WB.input && WB.input.device && WB.input.device() === 'pad' ? '▼' : 'T'; // (the slip changes its height)
    d.line.textContent = pin ? T('quest.pinned', (t && t.name) || '') : st ? T(st.text) : T('quest.free');
    const as = !pin && st && st.aside && !(st.aside.done && guard(() => st.aside.done(sim), false)) ? st.aside : null; d.aside.hidden = !as; // (the person worth hearing has been heard)
    if (as) { const n = as.npc && WB.world.get('npc', as.npc), who = n ? n.who : as.npc && String(as.npc).split('.').pop(); d.asideFig.textContent = ''; if (who && WB.figure && WB.figure.has(who)) d.asideFig.appendChild(WB.figure.person(who, { w: 40, h: 44 })); d.asideText.textContent = T(as.text); }
    if (was !== d.line.textContent) openT = Math.max(openT, Math.min(11, 1.6 + (d.line.textContent.length + (as ? d.asideText.textContent.length : 0)) * (pace() > 1 ? 0.055 : 0.15))); // it stands as long as it takes to read
  }
  const m = t ? SQ(sim, t) : 0, up = t ? t.y - sim.p.pos.y : 0, steep = t && Math.abs(up) > 22 && Math.abs(up) > 0.55 * Math.hypot(t.x - sim.p.pos.x, t.z - sim.p.pos.z);
  const dk = t ? (m <= Math.min(t.r || 14, 26) ? T('quest.here') : distText(m) + (steep ? (up > 0 ? ' ↑' : ' ↓') : '')) : ''; // ↑ ↓: it hangs well above or below her
  if (dk !== distKey) { distKey = dk; d.dist.textContent = dk; d.arrow.style.display = t && m > Math.min(t.r || 14, 26) ? '' : 'none'; }
}
function carry(sim) {
  const A = quest(), c = sim.quest.carry;
  if (!c) { if (!d.carry.hidden) { d.carry.hidden = true; qrb = -1; } carryKey = ''; kn.on2 = false; return; }
  t2.name = ''; const t = guard(() => A.second(sim, t2), null) || null; kn.on2 = !!t; if (t) { kn.x2 = t.x; kn.z2 = t.z; }
  const E = A.ERRANDS ? A.ERRANDS.find((e) => e.id === c.id) : null, rule = c.rule || (E ? E.rule : 'free'); // (what was to be found has been found: from there on it is only carried)
  if (carryKey !== c.id + rule) {
    carryKey = c.id + rule; d.cname.textContent = T('errand.' + c.id); d.crule.textContent = T('errand.rule.' + rule); d.cstrip.hidden = rule === 'free' || rule === 'find'; d.carry.dataset.rule = rule; d.carry.hidden = false; stripK = -1; qrb = -1;
    d.carry.style.animation = 'none'; void d.carry.offsetWidth; d.carry.style.animation = '';
  }
  const to = t ? (t.name || '') + ' · ' + distText(SQ(sim, t)) : ''; if (d.cto.textContent !== to) d.cto.textContent = to;
}
function strip(c) { // the paper strip shortens with the condition; it trembles at the warning
  const k = Math.round(Math.max(0, Math.min(1, c.k === undefined ? 1 : c.k)) * 40) / 40;
  if (k !== stripK) { stripK = k; d.cbar.style.transform = 'scaleX(' + k + ')'; }
  if (d.carry.classList.contains('warn') !== !!c.warn) d.carry.classList.toggle('warn', !!c.warn);
}

/** She has flown on for a long time and gets no nearer: the thread shows by itself, once, and waits another while. */
function lost(sim, dt, t) {
  const q = sim.quest; if (!t) return;
  const m = SQ(sim, t), id = key;
  if (id !== stepSeen) { stepSeen = id; bestD = m; bestT = 0; shownT = 0; }
  if (m < bestD - 12) { bestD = m; bestT = 0; } else bestT += dt;
  const p = sim.p, sp = typeof p.speed === 'number' ? p.speed : 0; idleT = sp < 2 ? idleT + dt : 0; shownT += dt;
  const quiet = typeof q.quiet === 'number' ? q.quiet : bestT;
  if (mode() === 'need' && quiet > LOST_S && bestT > 25 && shownT > LOST_S && idleT < 8 && !sim.talk) { shownT = 0; bestT = 0; bestD = m; guard(() => quest().thread(sim)); open(); }
}

// ---------------------------------------------------------------- per frame (≤ 0.05 ms: words change on events and four times a second)
let wasFree = true;
/** A duel begins: a toast that still hangs there goes at once (those that wait come after the duel). */
function hush() { for (const n of document.querySelectorAll('#slips .slip-t:not(.out)')) { n.classList.add('out'); setTimeout(() => n.remove(), WB.ui.reduced() ? 10 : 340); } }
function update(sim, o) {
  if (!d) return;
  const q = sim && sim.quest, A = quest(), now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (!q || !A) { if (away !== true) { away = true; d.road.classList.add('away'); } kn.on = kn.on2 = false; return; }
  const f = o && o.frame | 0, free = freeOf(sim);
  if (free !== wasFree) { wasFree = free; if (!free) hush(); }
  if (f % 6 === 0) {
    const hide = !!((WB.ui.top && WB.ui.top()) || (WB.map && WB.map.isOpen && WB.map.isOpen()) || document.body.classList.contains('atl-ending') || document.body.classList.contains('photo') || (WB.ui.turning && WB.ui.turning()) || document.getElementById('boot'));
    if (hide !== away) away = hide;
  }
  if (away && q.scene) q.scene.t = 0; // nobody speaks behind a card, the chart or a turning page: the line begins again when she can be seen
  waiting = !free || !!away; due = !!q.due && free; scene(sim);
  if (sheet) { if (!away && free) sheet.t -= dt; if (sheet.t <= 0) closeSheet(); }
  else if (sheets.length && free && !away && d.scene.hidden && d.sheet.hidden && !q.scene) openSheet(sheets.shift(), sim);
  else if (held && !busy() && free && !away) { const fn = held; held = null; if (now - heldAt < 30000) fn(); }
  // the tag
  if (doneT > 0) { doneT -= dt; if (doneT <= 0) { d.road.classList.remove('done'); key = ''; } }
  if (f % 15 === 0 || !key || (openT > 0 && openKey !== key)) { if (free) { tag(sim); carry(sim); } else kn.on = kn.on2 = false; }
  if (q.carry && f % 4 === 0) strip(q.carry);
  const nowBusy = busy(); if (d.hud.classList.contains('qbusy') !== nowBusy) d.hud.classList.toggle('qbusy', nowBusy);
  const quietScreen = !nowBusy && !sim.talk && !(WB.ui.toasting && WB.ui.toasting()) && !(WB.hud && ((WB.hud.noteShown && WB.hud.noteShown()) || (WB.hud.titleShown && WB.hud.titleShown())));
  if (wantOpen && doneT <= 0 && free && !away && quietScreen && key) { if (mode() === 'off') wantOpen = false; else open(); }
  if (openT > 0 && free && !away) { openT -= dt; openFor += dt; if (openT > 0.3 && WB.hud && WB.hud.noteShown && WB.hud.noteShown()) { if (openFor < 3) wantOpen = true; openT = 0.01; } } // [first15] the world answers her (a letter found, a wall of wind): the sentence steps back, and comes again if it was hardly there
  const on = openT > 0 && free && !away && !busy();
  if (on === d.open.hidden) {
    if (on) { d.open.hidden = false; d.open.classList.remove('out'); qrb = -1; }
    else if (!d.open.classList.contains('out')) { const n = d.open; n.classList.add('out'); setTimeout(() => { if (n.classList.contains('out')) { n.hidden = true; n.classList.remove('out'); qrb = -1; } }, WB.ui.reduced() ? 10 : 200); }
  }
  if (curtainT > 0 && free && !away && !nowBusy && !sim.talk) { curtainT -= dt; if (curtainT <= 0) curtain(); }
  const m = mode(), show = free && !away && d.scene.hidden && !sheet && key !== '' && (m !== 'off' || openT > 0 || !!q.carry);
  if (d.road.classList.contains('away') === show) d.road.classList.toggle('away', !show);
  if (d.road.classList.contains('open') !== on) { d.road.classList.toggle('open', on); d.hud.classList.toggle('qopen', on); }
  if (d.road.classList.contains('only') !== (m === 'off' && openT <= 0)) d.road.classList.toggle('only', m === 'off' && openT <= 0);
  if (d.road.classList.contains('pulled') !== q.thread > 0) d.road.classList.toggle('pulled', q.thread > 0);
  kn.show = show && (m === 'always' || openT > 0 || q.thread > 0);
  if (show && kn.on && f % 4 === 0) { // the arrow: where to turn, seen from the camera
    const cam = o.camera, yaw = cam ? cam.yaw : sim.p.yaw, P = sim.p.pos, a = Math.atan2(kn.x - P.x, kn.z - P.z) - yaw;
    d.arrow.style.transform = 'rotate(' + (Math.atan2(Math.sin(a), Math.cos(a))).toFixed(2) + 'rad)';
  }
  if (free && !away && kn.on && !busy()) lost(sim, dt, tg);
  if (m === 'always' && show && kn.on && !(q.thread > 0.4)) guard(() => A.thread(sim));
  // the side column starts under the open tag; on a phone under the slip as well (layout boxes: the folding does not count)
  const top = !d.scene.hidden ? d.scene : !d.sheet.hidden ? d.sheet : null;
  if (top !== topWas) { topWas = top; qrb = -1; }
  if (qrb < 0 && (show || top)) { const n = top && top.offsetTop < root.innerHeight * 0.42 ? top : show ? d.road : null; qrb = n ? n.offsetTop + n.offsetHeight : 0; d.hud.style.setProperty('--qr-b', qrb + 'px'); }
  // a flower opens on the toast that names it
  if (f % 4 === 0 && WB.flower) { const s = document.querySelector('#slips .qfl:not(.has)'); if (s) { s.classList.add('has'); const n = +(/qfl-(\d+)/.exec(s.className) || [])[1]; if (n) s.insertBefore(WB.flower(n, 44), s.querySelector('.slip-line')); } }
}

/** The last card, once per journey (the store remembers it; the page 路 replays it). */
function curtain() {
  curtainT = 0; const J = WB.journal, st = J && J.store ? J.store() : null; if (!WB.ending || !WB.ending.play || (st && st.ended.curtain)) return;
  if (st) { st.ended.curtain = 1; J.touch(); } WB.ending.play('curtain');
}

// ---------------------------------------------------------------- what the journey says
function onEvent(ev, sim) {
  if (!d || !sim || !sim.quest) return;
  const s = String(ev), i = s.indexOf(':'), id = i < 0 ? s : s.slice(0, i), arg = i < 0 ? '' : s.slice(i + 1);
  switch (id) {
    case 'quest': if (arg === 'fair.tree') curtainT = 3.5; // 谢幕 once she has sat down and nobody is speaking
      if (key && !d.road.classList.contains('away')) { doneT = 1.05; d.road.classList.add('done'); } wantOpen = true; return;
    case 'quest.next': case 'quest.pin': if (doneT <= 0) key = ''; wantOpen = true; bestD = 1e9; return;
    case 'quest.act': if (!(arg === 'wedge')) sheets.push({ kind: 'act', id: arg }); return; // the opening lines carry the wedge's name themselves
    case 'quest.act.end': sheets.push({ kind: 'end', id: arg }); return;
    case 'errand.new': toast('errand.new', arg, '托', 'from'); return;
    case 'errand.take': carryKey = ''; toast('errand.take', arg, '捎'); return;
    case 'errand.done': toast('errand.done', arg, '达'); return;
    case 'errand.lost': if (has('errand.' + arg + '.lost')) { loud(); WB.ui.toast(T('errand.' + arg + '.lost'), { seal: '还', tone: 'zhu', hold: 4.2 * pace(), keep: true, now: true }); } else toast('errand.lost', arg, '还'); return; // (each comes to grief in its own way)
    case 'errand.nolane': WB.ui.toast(T('errand.nolane'), { seal: '自', key: 'nolane', hold: 3, now: true }); return;
    case 'paper.new': loud(); WB.ui.toast(T('paper.new', T('paper.' + arg)), { seal: '衣', tone: 'jin', hold: 4, keep: true }); return;
    case 'flower': { const n = +arg; loud(); // [first15] what a rung bell is good for in a duel is said in a duel (teach: bellwave)
      if (n < 1) return; blown.push(n); const one = blown.length === 1, room = !busy() && !sim.talk && !(WB.hud && ((WB.hud.noteShown && WB.hud.noteShown()) || (WB.hud.titleShown && WB.hud.titleShown()))); if (room && openT > 0.3) openT = 0.01; // the bell answers first; then the sentence says where to
      WB.ui.toast(one ? T('flower.toast', num(n), T('flower.' + n)) : T('flower.some', num(blown.length), blown.map((i) => T('flower.' + i)).join(' · ')), { hold: 3.8 * pace(), cls: 'qfl qfl-' + n, sub: one ? T('flower.' + n + '.d') : '', keep: true, join: 'flower', now: room, onShow: () => { blown.length = 0; } }); return; }
    case 'song.start': case 'start': openT = 0; return;
  }
}
const num = (n) => (WB.text.lang && WB.text.lang() === 'en' ? n : '一二三四五六七八九十'.split('')[n - 1] || (n < 20 ? '十' + '一二三四五六七八九'[n - 11] : n === 20 ? '二十' : '二十' + '一二三四五六七八九'[n - 21]));
const loud = () => { if (WB.hud && WB.hud.loud) WB.hud.loud(); }; // the small sightings make room
function toast(k, id, seal, by) {
  loud();
  const E = WB.quest && WB.quest.ERRANDS && WB.quest.ERRANDS.find((e) => e.id === id);
  const n = by === 'from' && E ? (WB.world.get('npc', E.from) || {}).who : '';
  WB.ui.toast(T(k, by === 'from' ? nameOf(n) : T('errand.' + id)), { seal, tone: k === 'errand.done' ? 'jin' : 'zhu', hold: 3.8 * pace(), keep: true });
}

// ---------------------------------------------------------------- pictures: tools/tour.json `guide-*`
let still = false; // the act's sheet stands until it is put away
const dev = {
  /** A new journey, everything before the step `id` done, she stands at o.p [x, y, z, yaw] at the hour o.t. o: f(sim, quest) more to set ·
      touch: with the buttons of a phone · back: 上回… · open: the sentence stands · thread: the red thread lies in the air. The next stop's `blur` puts the interface away. → 1 */
  at(id, o) {
    o = o || {}; const G = WB.game, H = root.__wb, A = quest(); if (!G || !A || !H) return 0;
    if (WB.ending && WB.ending.active && WB.ending.active()) WB.ending.end(); if (WB.journal && WB.journal.isOpen()) WB.journal.toggle(false); if (WB.map.isOpen()) WB.map.toggle(false);
    G.begin('normal'); const s = G.sim(), p = o.p || [0, 40, -150, 0]; if (id) A.skipTo(s, id); s.quest.due = false; s.quest.scene = null;
    H.tp(p[0], p[1], p[2], p[3] || 0, p[4] || 0); H.time(o.t === undefined ? 0.36 : o.t); if (WB.view && WB.view.snapCamera) WB.view.snapCamera();
    document.body.classList.toggle('touch', !!o.touch); H.hud(true); if (WB.hud && WB.hud.reset) WB.hud.reset(); reset(s, !!o.back); s.noteTime = 0; s.frozen = true; still = true; if (o.f) o.f(s, s.quest);
    wantOpen = false; if (o.open) open(1e9); if (o.thread) A.thread(s);
    root.addEventListener('blur', () => { still = false; openT = 0; H.hud(false); document.body.classList.remove('touch'); reset(null, false); }, { once: true });
    return 1;
  },
  /** The sheet of an act: kind act | end. */
  act: (id, kind) => { sheets.length = 0; sheets.push({ kind: kind || 'act', id }); return 1; },
  /** Who speaks: her words and whom she sends her to, as they come after that gate is won; i = the line. */
  won(gate, i) { const s = WB.game.sim(), A = quest(), fr = s.frozen; s.frozen = false; s.won.add(gate); s.quest.quiet = 0; for (let k = 0; k < 400 && !s.quest.scene; k++) WB.sim.step(s, {}, 1 / 60); for (let k = 0; k < (i | 0); k++) A.next(s); s.frozen = fr; s.events.length = 0; return s.quest.scene ? 1 : 0; },
};

WB.questUi = { dev, init, update, onEvent, reset, thread, next, focusEdge: next, busy, speaking, later, mode, MODES, place, menu, fromSave, distText, nameOf, num,
  knots: () => kn, fresh: () => fresh, state: () => ({ key, open: openT > 0, scene: !!(d && !d.scene.hidden), sheet: sheet ? sheet.it.kind + (sheet.it.id ? ':' + sheet.it.id : '') : '', carry: carryKey, waiting: sheets.length }) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
