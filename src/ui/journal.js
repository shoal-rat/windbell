/* WB.journal — 行记: the traveller's journal, a scroll with eight slips as tabs (路 铃 笺 人 灵 曲 折 衣).
   路 (WB.road, docs/api/quest.md): where she is on the main line, what she has promised, what is still open; the other pages:
   Also the hub that keeps `windbell.journal.v1` (WB.atlas store: first-ring hour, order found, lines heard, time flown, inked
   islands, endings seen) fed from the live sim a few times a second, and that starts the endings (WB.ending).
   No task list there: what she has is named, what she has not is an empty outline or a count, never a place or a direction.
   A: init() (self-inits on first use) · toggle(force?) → open · isOpen() · open(tab?) · close() · tick(sim, frame, dt) (WB.map.update calls it)
      store() · touch() (mark the store changed) · page(i) · metBefore(who) · dev.load('early'|'middle'|'late') (pictures; ?shot=1 never writes)
   docs/api/atlas.md */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
const A = () => WB.atlas, kit = () => WB.atlas.kit;
const TABS = ['bells', 'notes', 'people', 'creatures', 'music']; if (WB.folds && WB.arts) TABS.push('folds'); // [arts] the sixth slip: the book of folds
if (WB.road) { TABS.unshift('road'); TABS.push('coat'); } // [guide] 路 comes first: where she is and what she has promised; 衣 last: what she wears
const shot = () => /(?:^|[?&])shot=1(?:&|$)/.test(location.search);
let store = null, changed = false, savedAt = 0, el = null, open = false, tab = 0, lastToggle = 0;
let marked = false, prevBells = -1, prevMoon = null, metSet = new Set(), acc = 0, prevPhase = '', snap = null, lastSim = null; // [bugs] lastSim

function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
const sound = (n) => { if (WB.ui && WB.ui.sound) WB.ui.sound(n); else if (WB.audio && WB.audio.sfx) WB.audio.sfx(n === 'ui.open' || n === 'ui.pick' ? 'ui.confirm' : 'ui.move'); };

// ------------------------------------------------------------------ the store
function getStore() {
  if (store) return store;
  let raw = null; try { raw = shot() ? null : localStorage.getItem(A().KEY); } catch (e) { raw = null; }
  store = A().parse(raw);
  return store;
}
/** [bugs] After an import: the journal is read again from what was imported (the page's own copy went over it two seconds later). */
function reread() { store = null; changed = false; lastSim = null; }
function persist(now) {
  if (!changed || now - savedAt < 2000) return;
  savedAt = now; changed = false;
  if (shot()) return;
  try { localStorage.setItem(A().KEY, JSON.stringify(store)); } catch (e) { /* storage full: the journal keeps what the save knows */ }
}
/** Called by WB.map.update every frame; does its work 4× a second. */
function tick(sim, frame, dt) {
  acc += dt || 0;
  if (!sim || !sim.visited) return;
  if (sim !== lastSim) { lastSim = sim; prevBells = -1; prevMoon = null; prevPhase = ''; } // [bugs] another journey: a loaded one with every bell rung is no reason for the ending
  const st = getStore();
  const G = WB.game, state = G && G.state ? G.state() : 'playing';
  if (state === 'menu') return; // the title's own sim is not her journey (a fresh sim there must not wipe the journal)
  if (open && frame % 2 === 0) padJournal();
  if (frame % 15 !== 0) return;
  if (!marked) { marked = true; if (WB.ending && WB.ending.mark) WB.ending.mark(); }
  const playing = state === 'playing' && !sim.frozen;
  if (A().feed(st, sim, acc, playing)) changed = true;
  acc = 0;
  if (playing) changed = true; // time flown
  // who she had met before this fight (result scroll: 「初次相见」)
  if (sim.phase === 'explore') { metSet.clear(); for (const k of sim.seen) if (k.indexOf('keeper:') === 0) metSet.add(k.slice(7)); }
  if (sim.phase === 'fight' && prevPhase !== 'fight' && sim.gate && sim.gate.boss) { // what she had before this duel (result scroll: 「新」)
    const v = A().view(sim), all = A().keepers(v), kb = all.find((k) => k.who === sim.gate.boss);
    snap = { who: sim.gate.boss, grades: kb ? kb.best.grades.slice() : [null, null, null], encore: kb ? kb.best.encore.slice() : [false, false, false], met: metSet.has(sim.gate.boss), anyHe: all.some((k) => k.best.grades.includes('harmony')) };
  }
  prevPhase = sim.phase;
  // endings: the 24th bell, the duet on 广寒 — each once per save, only when it happens in play
  const nb = sim.visited.size, total = WB.world.bells.length, mh = sim.won.has('moonhall');
  if (state === 'playing' && !shot()) {
    if (prevBells >= 0 && prevBells < total && nb >= total && !st.ended.bells && WB.ending) { st.ended.bells = 1; changed = true; WB.ending.play('bells'); }
    if (prevMoon === false && mh && !st.ended.moon && WB.ending) { st.ended.moon = 1; changed = true; WB.ending.play('moon'); }
  }
  prevBells = nb; prevMoon = mh;
  persist(performance.now());
}
let hooked = false;
function hook() {
  if (hooked || !WB.game || !WB.game.on) return;
  hooked = true;
  WB.game.on((ev, sim) => { // [atlas] seam: WB.game.on (ui)
    if (ev === 'finale' && WB.ending && !shot()) { const st = getStore(); if (!st.ended.moon) { st.ended.moon = 1; changed = true; prevMoon = true; WB.ending.play('moon'); } }
  });
}

// ------------------------------------------------------------------ DOM
function build() {
  if (el) return;
  const stage = document.getElementById('stage') || document.body;
  const onClose = () => { if (!open) return; open = false; if (WB.game && WB.game.pauseFor) WB.game.pauseFor('journal', false); };
  if (WB.ui && WB.ui.card) el = WB.ui.card('jscroll', { kind: 'scroll', title: T('journal.title'), host: stage, onClose }); // [atlas] the kit's scroll: Esc, focus, unroll
  else { // [atlas] until WB.ui.card
    el = h('section', 'wcard scroll'); el.id = 'jscroll'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', T('journal.title'));
    const pp = h('div', 'paper'); pp.appendChild(h('h2', 'wcard-title', T('journal.title'))); el.body = h('div', 'wcard-body'); pp.appendChild(el.body); el.appendChild(pp); stage.appendChild(el);
    el.open = () => { el.hidden = false; return el; }; el.close = () => { el.hidden = true; onClose(); return el; };
  }
  el.classList.add('atl-journal');
  const head = h('div', 'atl-jhead');
  const tabs = h('div', 'atl-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', T('journal.title'));
  TABS.forEach((t, i) => {
    const b = h('button', 'atl-tab'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.i = i; b.id = 'jtab-' + t;
    b.appendChild(h('i', 'cord')); b.appendChild(h('span', '', T('journal.tab.' + t))); if (WB.text.table['journal.name.' + t]) { b.title = T('journal.name.' + t); b.setAttribute('aria-label', b.title); } // [guide]
    b.onclick = () => { page(i); sound('ui.page'); };
    tabs.appendChild(b);
  });
  head.appendChild(tabs); head.appendChild(h('b', 'atl-jname')); // [guide] what the open page is called
  const close = h('button', 'atl-close', '✕'); close.type = 'button'; close.setAttribute('aria-label', T('journal.close')); close.title = T('journal.close'); close.onclick = () => toggle(false);
  head.appendChild(close);
  const body = h('div', 'atl-page'); body.setAttribute('role', 'tabpanel'); body.tabIndex = 0; body.id = 'journal-page';
  const foot = h('p', 'atl-keys', T('journal.keys'));
  el.body.append(head, body, foot);
  root.addEventListener('keydown', onKey, true);
}
function onKey(e) {
  if (!open) return; // J opens it through ui's input (WB.game → WB.journal.toggle)
  const c = e.code; let used = true;
  if (c === 'KeyK' && !e.repeat && TABS.includes('folds')) { if (TABS[tab] === 'folds') toggle(false); else { page(TABS.indexOf('folds')); sound('ui.page'); } } // [arts]
  else if (c === 'Escape' || (c === 'KeyJ' && !e.repeat)) toggle(false); // (the kit closes the top card on Esc before this runs)
  else if (c.startsWith('Arrow') && walkPage(c.slice(5).toLowerCase())) { /* [guide] the focus moved inside the page */ }
  else if (c === 'ArrowLeft') { page((tab + TABS.length - 1) % TABS.length); sound('ui.page'); }
  else if (c === 'ArrowRight') { page((tab + 1) % TABS.length); sound('ui.page'); }
  else if (c === 'ArrowDown' || c === 'ArrowUp') { const b = el.querySelector('.atl-page'); b.scrollBy({ top: (c === 'ArrowDown' ? 1 : -1) * 90, behavior: reduced() ? 'auto' : 'smooth' }); }
  else if (c === 'Tab' || c === 'Enter' || c === 'Space') used = false; // focus walks the buttons
  else if (/^Key[WASDZXCEQ]$|^Shift|^Space$/.test(c)) { /* swallowed: the game does not fly while she reads */ }
  else used = false;
  if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
}
/** [guide] Pages with things to press (路 铃 折 衣): ↓ goes in from the tabs, the arrows walk from one to the next, ↑ from the first row goes
    back to the tabs. → false: nothing there, the key turns the page or scrolls. The shoulder buttons of a pad always turn the page. */
function walkPage(d) {
  const body = el.querySelector('.atl-page'), a = document.activeElement, inside = a && a !== body && body.contains(a);
  if (!inside && d !== 'down') return false;
  const gp = (d === 'left' || d === 'right') && navigator.getGamepads ? navigator.getGamepads() : []; for (const p of gp) if (p && p.buttons && ((p.buttons[4] && p.buttons[4].pressed) || (p.buttons[5] && p.buttons[5].pressed))) return false;
  const list = [...body.querySelectorAll('button:not([disabled]),[tabindex="0"]')].filter((n) => n.offsetParent && n !== a); if (!list.length) return false;
  let best = null, bd = 1e9; const top = body.getBoundingClientRect().top;
  if (!inside) { for (const n of list) if (n.getBoundingClientRect().bottom > top + 8) { best = n; break; } } // the first one in sight
  else {
    const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (const n of list) {
      const q = n.getBoundingClientRect(), dx = q.left + q.width / 2 - x, dy = q.top + q.height / 2 - y, side = Math.abs(dy) < Math.max(26, r.height * 0.6);
      if (!(d === 'down' ? dy > 6 && !side || dy > r.height * 0.7 : d === 'up' ? dy < -r.height * 0.7 || dy < -6 && !side : side && (d === 'right' ? dx > 5 : dx < -5))) continue;
      const m = d === 'down' || d === 'up' ? Math.abs(dy) * 2 + Math.abs(dx) : Math.abs(dx) + Math.abs(dy) * 3; if (m < bd) { bd = m; best = n; }
    }
    if (!best && d === 'up') { if (body.scrollTop > 4) return false; best = el.querySelector('.atl-tab.on'); }
    if (best && (d === 'down' || d === 'up') && Math.abs(best.getBoundingClientRect().top - r.top) > body.clientHeight * 0.9) return false; // far below: read what lies between first
  }
  if (!best) return false;
  best.focus({ preventScroll: true }); if (body.contains(best)) best.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); sound('ui.move'); return true;
}
const isTyping = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); };
const reduced = () => !!(root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let padPrev = 0;
function padJournal() {
  const gp = navigator.getGamepads ? navigator.getGamepads() : null; if (!gp) return;
  const kitPad = !!(WB.ui && WB.ui.padNav); // [ui2] 7b: the kit walks every card (tabs, B); only the right stick's scroll stays here
  for (const p of gp) {
    if (!p || !p.buttons) continue;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const bits = (b(14) ? 1 : 0) | (b(15) ? 2 : 0) | (b(4) ? 4 : 0) | (b(5) ? 8 : 0) | (b(1) ? 16 : 0);
    const edge = bits & ~padPrev; padPrev = bits;
    if (!kitPad) { if (edge & 5) page((tab + TABS.length - 1) % TABS.length); if (edge & 10) page((tab + 1) % TABS.length); if (edge & 16) toggle(false); }
    const ay = p.axes && Math.abs(p.axes[3] || p.axes[1] || 0) > 0.2 ? (p.axes[3] || p.axes[1]) : 0;
    if (ay) el.querySelector('.atl-page').scrollBy({ top: ay * 14 });
    break;
  }
}
function toggle(force) {
  const now = performance.now();
  const next = force === undefined ? !open : !!force;
  if (next === open) return open;
  if (force === undefined && now - lastToggle < 60) return open; // two bindings of J in one key press: once
  lastToggle = now;
  build(); hook();
  if (next) {
    if (WB.map && WB.map.isOpen && WB.map.isOpen()) WB.map.toggle(false); if (WB.teach && WB.teach.done) WB.teach.done('journal'); // [guide]
    if (WB.game && WB.game.pauseFor) WB.game.pauseFor('journal');
    try { page(tab); } catch (e) { console.error('journal', e); } /* [bugs] a leaf that cannot be drawn must not leave the world standing still behind a book that never opened */ el.open(); open = true;
    const t = el.querySelector('.atl-tab.on'); if (t) t.focus({ preventScroll: true });
  } else el.close(); // onClose: open = false, the world released
  return open;
}

// ------------------------------------------------------------------ pages
function page(i) {
  build(); tab = Math.max(0, Math.min(TABS.length - 1, i | 0));
  for (const b of el.querySelectorAll('.atl-tab')) { const on = Number(b.dataset.i) === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
  const body = el.querySelector('.atl-page'); body.textContent = ''; body.scrollTop = 0;
  { const nm = el.querySelector('.atl-jname'), k = 'journal.name.' + TABS[tab]; if (nm) nm.textContent = WB.text.table[k] ? T(k) : ''; if (nm && nm.textContent) body.appendChild(h('p', 'atl-jtop', nm.textContent)); } // [guide] (on a narrow English page the name stands on the page itself: a tab is one Chinese character)
  const G = WB.game; let sim = G && G.sim ? G.sim() : null;
  if (G && G.state && G.state() === 'menu' && WB.save && WB.save.load) { const sv = WB.save.load(); sim = sv && sv.sim ? sv.sim : null; } // from the title: the saved journey
  const ro = !!(G && G.state && G.state() === 'menu'), name = TABS[tab]; // [guide] the pages by name; from the title the journey is read out of the save
  const way = (name === 'road' || name === 'coat' || name === 'bells' || name === 'folds') && WB.road ? (ro && WB.questUi ? WB.questUi.fromSave(WB.save.load()) : sim) : null;
  if (name === 'folds') body.appendChild(WB.folds.page(way || (ro ? null : sim), ro)); // [arts] (from the title the save itself is no journey yet)
  else if (name === 'road') body.appendChild(WB.road.page(way, ro, getStore()));
  else if (name === 'coat') body.appendChild(WB.road.coat(way, ro));
  else {
    if (name === 'bells' && WB.road && way && way.quest) body.appendChild(WB.road.winds(way));
    const data = A().journal(A().view(sim || {}), getStore());
    body.appendChild({ bells: pageBells, notes: pageNotes, people: pagePeople, creatures: pageCreatures, music: pageMusic }[name](data));
    if (name === 'notes' && WB.touch) body.appendChild(seatRow(sim)); // [touch]
  }
  body.classList.toggle('folds', name === 'folds');
  body.setAttribute('aria-labelledby', 'jtab-' + TABS[tab]);
  return tab;
}
const NS = 'http://www.w3.org/2000/svg';
function svgEl(vb, w, hgt, d, cls) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('width', w); s.setAttribute('height', hgt); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  for (const p of [].concat(d)) { const e = document.createElementNS(NS, 'path'); e.setAttribute('d', p); s.appendChild(e); }
  return s;
}
const BELL = ['M12 2 V6', 'M5.5 18 C5 9 7.5 6.2 12 6.2 C16.5 6.2 19 9 18.5 18 L20.5 20.5 H3.5 Z', 'M12 21.5 a1.6 1.6 0 1 0 0.01 0'];
function bellIcon(rung) { return svgEl('0 0 24 26', 22, 24, BELL, 'atl-bell' + (rung ? ' rung' : '')); }
function lead(key) { return h('p', 'atl-lead', T(key)); }
function regionHead(name) { return h('h3', 'atl-rhead', name); }
function pageBells(d) {
  const f = document.createDocumentFragment();
  f.appendChild(verbs()); // [ui2] 7b: the four verbs, with the same key caps the lessons used
  f.appendChild(lead('journal.bells.lead'));
  if (!d.bells.length) f.appendChild(h('p', 'atl-empty', T('journal.bells.none')));
  for (const r of d.bells) {
    const sec = h('section', 'atl-bellrow');
    sec.appendChild(regionHead(WB.text.name(r.name)));
    const cord = h('div', 'atl-cord');
    for (const b of r.rung) { const it = h('div', 'atl-b'); it.append(bellIcon(true), h('b', '', b.name), h('small', '', b.when)); cord.appendChild(it); }
    for (let i = 0; i < r.unrung; i++) { const it = h('div', 'atl-b empty'); it.appendChild(bellIcon(false)); cord.appendChild(it); }
    sec.appendChild(cord);
    if (r.unrung) sec.appendChild(h('p', 'atl-count', T('journal.bells.unrung', A().cn(r.unrung))));
    f.appendChild(sec);
  }
  if (d.unseenRegions) f.appendChild(h('p', 'atl-count', T('journal.bells.unseen', A().cn(d.unseenRegions))));
  const st = getStore();
  if (st.ended.bells || st.ended.moon) {
    const row = h('div', 'atl-again');
    if (st.ended.bells) { const b = h('button', 'atl-btn', T('journal.ending.again')); b.type = 'button'; b.onclick = () => { toggle(false); WB.ending.play('bells', { replay: true }); }; row.appendChild(b); }
    if (st.ended.moon) { const b = h('button', 'atl-btn', T('journal.ending.moon')); b.type = 'button'; b.onclick = () => { toggle(false); WB.ending.play('moon', { replay: true }); }; row.appendChild(b); }
    f.appendChild(row);
  }
  return f;
}
/** [ui2] 掠 环 凝 拍 — what the whole game is flown with, in the device's own controls (keys / pad / touch). */
function verbs() {
  const dev = WB.input && WB.input.device ? WB.input.device() : 'key';
  const V = [['skim', { key: ['W'], mouse: ['mV'], pad: ['L'], touch: ['摇杆'] }], ['loop', { key: ['W', 'A'], mouse: ['mV'], pad: ['L'], touch: ['摇杆'] }], ['focus', { key: ['Shift'], mouse: ['mR'], pad: ['LT'], touch: ['慢'] }], ['strike', { key: ['Z'], mouse: ['mL'], pad: ['RT'], touch: ['射'] }]];
  const sec = h('section', 'atl-verbs'); sec.setAttribute('aria-label', T('journal.verbs'));
  sec.appendChild(h('h3', 'atl-rhead', T('journal.verbs')));
  const g = h('div', 'atl-verbgrid');
  for (const [id, c] of V) {
    const row = h('div', 'atl-verb');
    row.appendChild(h('b', '', T('journal.verb.' + id)));
    const keys = h('span', 'keys');
    for (const k of c[dev] || c.key) keys.appendChild(dev === 'key' || dev === 'mouse' ? WB.ui.cap(k) : h('i', 'padb', k));
    row.appendChild(keys);
    row.appendChild(h('p', '', T('journal.verb.' + id + '.how')));
    g.appendChild(row);
  }
  sec.appendChild(g);
  return sec;
}
function pageNotes(d) {
  const f = document.createDocumentFragment();
  f.appendChild(lead('journal.notes.lead'));
  if (!d.notes.length) f.appendChild(h('p', 'atl-empty', T('journal.notes.none')));
  for (const r of d.notes) {
    const sec = h('section', 'atl-noterow'); sec.appendChild(regionHead(WB.text.name(r.name)));
    const row = h('div', 'atl-slips');
    r.found.forEach((n, i) => { const s = h('div', 'atl-slip-v'); s.style.setProperty('--tilt', (((n.id.length * 7 + i * 3) % 5) - 2) * 0.5 + 'deg'); s.appendChild(h('p', '', WB.text.name(n.text))); row.appendChild(s); });
    for (let i = 0; i < r.blank; i++) { const s = h('div', 'atl-slip-v blank'); s.setAttribute('aria-label', T('journal.notes.blank')); row.appendChild(s); }
    sec.appendChild(row); f.appendChild(sec);
  }
  return f;
}
/** [touch] 8r 坐过的地方: a slip for every red parasol she has sat under, with the sentence of that view; the others are blank. */
function seatRow(sim) {
  const got = new Set((sim && sim.touch && sim.touch.seats) || []), L = WB.touch.seats(), sec = h('section', 'atl-noterow'), row = h('div', 'atl-slips'); sec.appendChild(regionHead(T('journal.seats')));
  L.forEach((q, i) => { const on = got.has(q.id), s = h('div', 'atl-slip-v' + (on ? '' : ' blank')); if (on) { s.style.setProperty('--tilt', (((i * 3 + 1) % 5) - 2) * 0.5 + 'deg'); s.appendChild(h('p', '', T('touch.seat.' + q.id))); } else s.setAttribute('aria-label', T('journal.seats.blank')); row.appendChild(s); });
  sec.appendChild(row); const left = L.length - L.filter((q) => got.has(q.id)).length; if (left) sec.appendChild(h('p', 'atl-count', T('journal.seats.left', A().cn(left)))); return sec;
}
function sealName(name) { const c = [...name]; return c.length === 2 ? name : c.slice(0, 2).join(''); }
function gradeRow(p) {
  const row = h('div', 'atl-moves');
  p.songs.forEach((nm, i) => {
    const it = h('div', 'atl-mv' + (p.best.encore[i] ? ' enc' : ''));
    it.append(kit().gradeSeal(p.best.grades[i], 26), h('span', '', WB.text.name(nm)));
    if (p.best.encore[i]) { const dot = h('i', 'atl-dot'); dot.title = T('select.encore'); it.appendChild(dot); }
    row.appendChild(it);
  });
  return row;
}
const kit2 = (id) => { if (WB.ui && WB.ui.sound) WB.ui.sound(id); };
/** [first15] From her page straight to the stage door with her chosen (as 凝 before her gate does): the journal folds, the world waits. */
function toDoor(who) {
  const G = WB.game, gate = WB.world.gates.find((g) => g.boss === who); if (!G || !WB.select || !gate) return;
  toggle(false); if (G.state && G.state() === 'playing' && G.mode) G.mode('paused');
  WB.select.open({ gate: gate.id, keeper: who });
}
function pagePeople(d) {
  const f = document.createDocumentFragment();
  f.appendChild(lead('journal.people.lead'));
  if (!d.people.length) f.appendChild(h('p', 'atl-empty', T('journal.people.none')));
  for (const p of d.people) {
    const card = h('article', 'atl-person' + (p.keeper ? ' keeper' : ''));
    const sl = h('div', 'atl-pseal'), fig = WB.figure && WB.figure.has(p.who); if (fig) sl.appendChild(WB.figure.person(p.who, { w: 92, h: 108 })); // [orch] 8 her picture, the seal at its corner
    sl.appendChild(kit().seal(sealName(p.name), { size: fig ? 28 : 44, own: true })); card.appendChild(sl);
    const tx = h('div', 'atl-ptext');
    tx.appendChild(h('h3', '', WB.text.name(p.name)));
    if (p.src) tx.appendChild(h('p', 'atl-src', p.src));
    if (p.keeper) {
      if (p.piece) tx.appendChild(h('p', 'atl-piece', T('journal.people.piece', '「' + p.piece + '」')));
      if (p.fought) {
        if (p.rule) { const r = h('p', 'atl-rule'); r.append(h('b', '', T('journal.people.rule')), document.createTextNode(p.rule)); tx.appendChild(r); }
        tx.appendChild(gradeRow(p));
        tx.appendChild(h('p', 'atl-counts', T('journal.people.counts', p.best.miao, p.best.zhun, p.best.combo)));
      } else tx.appendChild(h('p', 'atl-count', T('journal.people.notyet')));
      if (WB.folds && WB.folds.taught) { const g = WB.folds.taught(p.who); if (g) tx.appendChild(g); } // [arts] the fold she taught
      if (p.fought) { // [first15] what she would still like to hear, and the door to her
        if (WB.scoreUi && WB.scoreUi.asksRow) { const a = WB.scoreUi.asksRow(p.who); if (a && !a.hidden) tx.appendChild(a); }
        const b = h('button', 'atl-btn f15-go', T('journal.people.play', WB.text.name(p.name))); b.type = 'button'; b.onclick = () => { kit2('ui.pick'); toDoor(p.who); }; tx.appendChild(b);
      }
    }
    if (p.lines.length) {
      const q = h('ul', 'atl-lines'); q.setAttribute('aria-label', T('journal.people.heard'));
      for (const l of p.lines) q.appendChild(h('li', '', l));
      tx.appendChild(q);
    }
    card.appendChild(tx); f.appendChild(card);
  }
  if (d.peopleLeft) f.appendChild(h('p', 'atl-count', T('journal.people.left', A().cn(d.peopleLeft))));
  return f;
}
const FEATHER = ['M4 22 C10 16 16 9 20 2', 'M20 2 C21 8 18 15 9 18 C11 12 15 7 20 2', 'M14 9 L11 8 M12 13 L9 12'];
const PAW = ['M12 21 C8 21 6.5 18 8 15.5 C9.3 13.4 14.7 13.4 16 15.5 C17.5 18 16 21 12 21 Z', 'M7 11.5 a1.8 2.2 0 1 0 0.01 0', 'M11 9 a1.8 2.2 0 1 0 0.01 0', 'M14.5 9 a1.8 2.2 0 1 0 0.01 0', 'M18 11.5 a1.8 2.2 0 1 0 0.01 0'];
const RIPPLE = ['M3 12 C6 9.5 9 9.5 12 12 C15 14.5 18 14.5 21 12', 'M5 17 C7.5 15.3 10 15.3 12 17 C14 18.7 16.5 18.7 19 17', 'M7 7 C9 5.6 11 5.6 12.5 7'];
const WATERY = { koi: 1, frog: 1, kun: 1 };
function pageCreatures(d) {
  const f = document.createDocumentFragment();
  f.appendChild(lead('journal.creatures.lead'));
  const grid = h('div', 'atl-crgrid');
  let left = 0;
  for (const c of d.creatures) {
    const it = h('div', 'atl-cr' + (c.seen ? ' seen' : ''));
    const fig = WB.figure && WB.figure.hasBeast(c.kind); if (fig) it.appendChild(WB.figure.beast(c.kind, { w: 128, h: 74, shadow: !c.seen })); // [orch] 8
    if (c.seen) { it.append(h('b', '', c.name), h('p', '', c.line)); }
    else { left++; if (!fig) it.appendChild(svgEl('0 0 24 24', 40, 40, WATERY[c.kind] ? RIPPLE : c.fly ? FEATHER : PAW, 'atl-shadow')); }
    grid.appendChild(it);
  }
  f.appendChild(grid);
  if (left) f.appendChild(h('p', 'atl-count', T('journal.creatures.left', A().cn(left))));
  return f;
}
const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function pageMusic(d) {
  const f = document.createDocumentFragment();
  f.appendChild(lead('journal.music.lead'));
  if (!d.music.length) f.appendChild(h('p', 'atl-empty', T('journal.music.none')));
  for (const m of d.music) {
    const row = h('article', 'atl-piece-row');
    const head = h('div', 'atl-pt'); head.append(h('h3', '', WB.text.name(m.title))); if (m.badge) head.appendChild(h('span', 'atl-badge', m.badge));
    const meta = [];
    if (m.dur) meta.push(fmt(m.dur));
    if (m.free) meta.push(T('select.free')); else if (m.bpm) meta.push(T('select.bpm', Math.round(m.bpm)));
    if (m.keepers.length) meta.push(T('journal.music.with', m.keepers.map(WB.text.name).join(WB.text.lang() === 'en' ? ', ' : '、')));
    row.append(head, h('p', 'atl-meta', meta.join(' · ')));
    const seals = h('div', 'atl-moves small');
    for (let i = 0; i < 3; i++) seals.appendChild(kit().gradeSeal(m.best[i], 20));
    row.appendChild(seals);
    f.appendChild(row);
  }
  return f;
}

// ------------------------------------------------------------------ pictures: a prepared save, never written
const dev = {
  load(level) {
    const d = A().demo(level), G = WB.game;
    if (!G) return false;
    G.begin('normal', { mode: 'normal', sim: d.save, explored: null });
    const sim = G.sim();
    if (d.save.encores) sim.encores = d.save.encores;
    for (const isl of WB.world.islands) if (d.regions.includes(isl.region)) WB.map.reveal(isl.x, isl.z, 300);
    store = d.store; store.lastT = sim.time; prevBells = sim.visited.size; prevMoon = sim.won.has('moonhall');
    if (WB.map.setExplored) { const bits = WB.map.explored.slice(); WB.map.setExplored(bits); }
    if (WB.map.redraw) WB.map.redraw();
    if (WB.arts && sim.arts) { // [arts] a sheet as far as a traveller of this stage would have folded it
      const X = WB.arts, want = { early: ['wing', 'clear'], middle: ['wing', 'clear', 'tread', 'tail', 'gale', 'again', 'still'] }[level] || X.TREE.map((n) => n.id);
      for (let go = true; go;) { go = false; for (const id of want) if (X.learn(sim, id)) go = true; }
      const own = X.FOLDS.filter((f) => f.keeper && X.level(sim, f.id) > 0); if (own.length) X.wear(sim, own[own.length >> 1].id); sim.events.length = 0;
    }
    if (WB.quest && sim.quest) { // [guide] and the words she would have carried by then, the papers she got for them
      const q = sim.quest, all = WB.quest.ERRANDS.map((e) => e.id), done = { early: [], middle: ['rope', 'leaf'] }[level] || all; for (const id of done) { q.err[id] = 2; q.papers.add(id); }
      if (level === 'middle') { q.err.twig = 1; for (const w of ['fengbo', 'shangui', 'tiye']) q.papers.add(w); q.wear = 'leaf'; } else if (done === all) { for (const P of WB.quest.PAPERS) q.papers.add(P.id); q.wear = 'zhinu'; }
      q.ver++;
    }
    return { bells: sim.visited.size, notes: sim.found.size, seen: sim.seen.size };
  },
  store: (o) => { store = o; return store; },
  snap: (o) => { snap = o; return snap; },
  /** Pictures (tools/tour.json `atlas-*`): set up a named state. chart-<early|middle|late>-<fit|mid|near> · mini-<level> ·
      journal-<tab>-<level> · door-<fresh|late>[-import] · result-<first|plain> · ending-<bells|moon>-<mid|scroll> → Promise */
  scene(name) {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    if (WB.ending && WB.ending.active()) WB.ending.end();
    if (WB.result && WB.result.isOpen()) WB.result.close();
    if (open) toggle(false);
    if (WB.map.isOpen()) WB.map.toggle(false);
    if (WB.select.isOpen()) WB.select.close();
    const [kind, a, b, c] = String(name).split('-'), G = WB.game, W = WB.world;
    const lvl = (x) => (x === 'fresh' ? null : x || 'late');
    const L = lvl(kind === 'door' ? a : kind === 'journal' ? b : kind === 'result' ? 'middle' : kind === 'ending' ? 'late' : a);
    if (L) { dev.load(L); WB.map.warm(); } else { G.begin('normal'); store = A().empty(); }
    WB.game.sim().frozen = true;
    if (window.__wb) __wb.hud(kind === 'mini');
    if (kind === 'chart') {
      WB.map.toggle(true);
      if (b === 'near') { WB.map.centre(); WB.map.view.s = 2.6; } else if (b === 'all') { WB.map.fit(); WB.map.fit(); } // [ui2] 7b: fit / mid open on what she knows (the chart's own opening)
      return sleep(900).then(() => 1);
    }
    if (kind === 'mini') { if (window.__wb) __wb.hud(true); return sleep(900).then(() => 1); }
    if (kind === 'journal') { tab = Math.max(0, TABS.indexOf(a)); if (WB.folds) WB.folds.pick(c === 'fold' ? { fold: WB.game.sim().arts.worn } : c ? { art: c } : null); toggle(true); return sleep(700).then(() => 1); }
    if (kind === 'door') {
      G.mode('paused'); WB.select.open({});
      if (b === 'import' && WB.library && WB.library.onstatus) WB.library.onstatus({ busy: true, progress: 0.46, stage: 'analyse', title: '夜航船', message: '', error: false });
      return sleep(900).then(() => 1);
    }
    if (kind === 'result') {
      const first = a === 'first', who = 'jingwei';
      snap = first ? { who, grades: [null, null, null], encore: [false, false, false], met: false, anyHe: false } : { who, grades: ['pass', 'break', 'harmony'], encore: [false, false, false], met: true, anyHe: true };
      G.mode('done'); if (WB.game.sim().arts) WB.game.sim().arts.news = first ? { id: 'pebble', from: 0, to: 1 } : null; // [arts]
      WB.result.show({ track: 'jingwei', keeper: who, grades: first ? ['harmony', 'break', 'pass'] : ['pass', 'pass', 'break'], miao: first ? 61 : 23, zhun: first ? 20 : 31, combo: first ? 48 : 17, encore: first ? [0.74, 0.3, 0] : [0, 0, 0] }, { again() {}, another() {}, world() {} });
      return sleep(2600).then(() => 1);
    }
    if (kind === 'ending' && a === 'curtain') { // [guide] 谢幕, at the lantern tree
      const f = W.lanterns && W.lanterns.fair, h = f && f.hers; if (h && window.__wb) { __wb.tp(h.pos.x, h.pos.y + 1.2, h.pos.z, h.yaw || 0, 0); __wb.time(0.95); }
      WB.ending.play('curtain', { replay: true }); if (b === 'scroll') WB.ending.skip(); return sleep(4200).then(() => 1);
    }
    if (kind === 'ending') {
      const g = a === 'moon' ? W.gates.find((q) => q.id === 'moonhall') : null;
      if (g && window.__wb) { const q = g.arena; __wb.tp(q.x, q.y + 24, q.z, 0, 0); __wb.time(0.02); }
      else if (window.__wb) { const b = W.bells.find((q) => q.id === 'tower') || W.bells[0]; __wb.tp(b.pos.x - 30, b.pos.y + 14, b.pos.z - 30, 0.8, 0); }
      WB.ending.play(a === 'moon' ? 'moon' : 'bells', { replay: true });
      if (b === 'scroll') { WB.ending.skip(); return sleep(4200).then(() => 1); }
      return sleep(a === 'moon' ? 4000 : 7000).then(() => 1);
    }
    return Promise.resolve(0);
  },
};

WB.journal = { init: build, toggle, reread, isOpen: () => open, open: (t) => { if (typeof t === 'string') tab = Math.max(0, TABS.indexOf(t)); else if (typeof t === 'number') tab = t; return toggle(true); },
  close: () => toggle(false), tick, store: getStore, touch: () => { changed = true; }, snapshot: () => snap, page, metBefore: (who) => metSet.has(who), TABS, dev };
})(typeof globalThis !== 'undefined' ? globalThis : this);
