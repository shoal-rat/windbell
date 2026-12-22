/* WB.select — the stage door 选曲台 (docs/DESIGN.md §6.9, docs/api/audio.md §WB.select · docs/api/atlas.md · docs/api/ui.md §door),
   the calibration card, and the hold-to-ask ring at a gate. [atlas] round 6d built the door; [ui2] round 7b gave it its second
   half: bringing her own music (a drop slip, the system picker, one slip per file that fills in as the piece is read, honest
   sentences for every outcome), the piece's picture (what the LEVEL will be), and a list that stays usable at sixty pieces
   (search by typing, sort, remove with a held press + undo, storage in words).
   Any piece (the game's own and anything the player adds) meets any keeper she has met: her rule and her patterns play to it.
   A: init({overlay, show(which|null), keepers() → [{id, name}], start(opts), back(), drop(files)})
      open({gate?, keeper?}) · close() · isOpen() · render() · result(r, on) (→ WB.result.show) · calibrate({done(ms), cancel()})
      calibrating() · busy() · hold(sim, dt) (WB.map.update calls it: the ring while focus is held near a gate)
      [ui2] add(files) (queue imports; what a drop and the picker call) · slips() → [{name, stage, progress, state, error, id}]
      · picture(id) (redraw the big picture for a piece) · flush() (do pending removals now)
   [door] 8q the door of a rhythm game: the day's song pinned over the list · every row with its level (for the keeper and the tier chosen
   now) and its best rank and points · sort by level and by rank · four tier tags under the picture (closed ones say what opens them, open
   ones show their own best run) · the picture draws how thickly the bullets of that tier come · one tune alone (练) · a twist for a piece
   already played through. Shared drawing and every number: WB.scoreUi (src/ui/score.js).
   opts handed to start: {track (library entry id), keeper, gate?, difficulty: 'easy'|'normal'|'hard'|'wild', sky:null|'night'|'day'|'dawn'|'dusk',
   practice?: 0–2, twist?: id, daily?: ymd}
   Library seam (play, round 7b): add(file, onp) may return a Promise<entry> (old) OR a job {id, name, progress, stage, cancel(),
   done: Promise<entry | {error}>}; every field is read defensively — a missing one shows the old card. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
const titleOf = (e) => (e.kind === 'file' ? e.title : WB.text.name(e.title)) || ''; // our own tunes have an English name; the player's keep theirs
const L = () => WB.library, U = () => WB.scoreUi;
const SKIES = [null, 'night', 'day', 'dawn', 'dusk'];
const SORTS = ['order', 'level', 'rank', 'last', 'tempo', 'len', 'name'];
const LAST_KEY = 'windbell.select.v1'; // [ui2] {last: {id: ms}} — when a piece was last taken to the arena (sort 最近)
let cb = null, el = {}, open = false, pick = null, opt = { keeper: 'xianyue', difficulty: 'normal', wish: 'normal', sky: null, gate: null, part: -1, twist: '', daily: 0 }, step = 1; // [door] wish: the tier she asked for; difficulty: what this piece has open at or under it · part: the one tune to practise (−1 = the whole song) · daily: the date when the day's song is chosen
let cal = null, ks = [], day = null;
let query = '', sortBy = 'order';
const slips = [];           // import slips, oldest first
const gone = new Map();     // id → {entry, timer} removed from view, really removed when the undo slip lapses
let running = null;         // the slip being imported now

function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
const NS = 'http://www.w3.org/2000/svg';
const s$ = (tag, attrs, cls) => { const e = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (cls) e.setAttribute('class', cls); return e; };
const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const ui = (n, o) => { if (WB.ui && WB.ui.sound && /^ui\./.test(n)) WB.ui.sound(n); else if (WB.audio && WB.audio.sfx) WB.audio.sfx(n, o); };
const narrow = () => !!(root.matchMedia && matchMedia('(max-width:700px),(max-height:520px)').matches); // [first15] a phone on its side has the two leaves too
const reduced = () => !!(WB.ui && WB.ui.reduced && WB.ui.reduced());
const lastAll = () => { try { const d = JSON.parse(root.localStorage.getItem(LAST_KEY) || '{}'); return d && d.last && typeof d.last === 'object' ? d.last : {}; } catch (e) { return {}; } };
const lastSet = (id) => { try { const l = lastAll(); l[id] = Date.now(); root.localStorage.setItem(LAST_KEY, JSON.stringify({ last: l })); } catch (e) { /* private mode */ } };

// ------------------------------------------------------------------ build
function build() {
  const ov = cb.overlay;
  const c = el.card = h('div', 'card select scrollcard atl-door'); c.id = 'select'; c.hidden = true; c.dataset.step = '1';
  c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', T('select.title'));
  const head = h('div', 'atl-dhead'); head.append(h('h2', '', T('select.title')), h('p', '', T('select.lead')));
  c.appendChild(head);
  const steps = h('div', 'atl-steps');
  // ---- step 1: the pieces, then the second half — bring your own
  const left = h('div', 'atl-col piece-col');
  const lh = h('div', 'sel-lhead'); lh.appendChild(h('h3', '', T('select.step.piece')));
  el.search = h('input', 'sel-search'); el.search.id = 'sel-search'; el.search.type = 'search'; el.search.placeholder = T('select.search');
  el.search.setAttribute('aria-label', T('select.search')); el.search.autocomplete = 'off'; el.search.spellcheck = false;
  el.search.addEventListener('input', () => { query = el.search.value.trim(); render(); });
  lh.appendChild(el.search); left.appendChild(lh);
  el.sort = h('div', 'seg sel-sort'); el.sort.setAttribute('role', 'radiogroup'); el.sort.setAttribute('aria-label', T('select.sort'));
  const sr = h('div', 'optrow sel-sortrow'); sr.append(h('i', '', T('select.sort')), el.sort); left.appendChild(sr);
  for (const [i, s] of SORTS.entries()) segBtn(el.sort, T('select.sort.' + s), () => sortBy === s, () => { sortBy = s; render(); }, i);
  el.daily = h('button', 'sel-daily'); el.daily.type = 'button'; el.daily.id = 'sel-daily'; el.daily.hidden = true; el.daily.onclick = () => { if (opt.daily && el.daily.classList.contains('on')) { if (narrow()) setStep(2); else start(); } else pickDaily(); }; left.appendChild(el.daily); // [door]
  el.list = h('div', 'pieces'); el.list.setAttribute('role', 'listbox'); el.list.setAttribute('aria-label', T('select.pieces'));
  left.appendChild(el.list);
  // the second half: a blank slip with a brush line; the whole window takes a drop too
  const half = el.half = h('section', 'sel-half'); half.setAttribute('aria-label', T('select.bring'));
  const slip = el.drop = h('div', 'sel-drop');
  slip.append(h('p', 'sel-drop-line', T('select.drop.line')));
  const row = h('div', 'sel-drop-row');
  el.add = h('button', 'wbtn sel-addbtn', T('select.add')); el.add.id = 'sel-add'; el.add.type = 'button';
  el.file = h('input'); el.file.type = 'file'; el.file.multiple = true; el.file.accept = 'audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm'; el.file.hidden = true; el.file.id = 'sel-file';
  row.append(el.add, h('span', 'drophint', T('select.drop')), el.file);
  slip.appendChild(row);
  slip.appendChild(h('p', 'atl-privacy', T('select.privacy'))); half.append(slip); // [door] one slip instead of a heading, a box and a note: the list is what one came for
  el.slips = h('div', 'sel-slips'); el.slips.setAttribute('aria-live', 'polite');
  el.undo = h('div', 'sel-undo'); el.undo.hidden = true;
  el.msg = h('p', 'libmsg'); el.msg.setAttribute('aria-live', 'polite');   // kept: the shell writes a load error here
  el.usage = h('p', 'sel-usage');
  half.append(el.slips, el.undo, el.msg, el.usage);
  left.appendChild(half);
  el.next = h('button', 'wbtn atl-stepbtn', T('select.next') + ' →'); el.next.type = 'button'; el.next.onclick = () => setStep(2);
  left.appendChild(el.next);
  // ---- step 2: what the level will be, then the keeper, difficulty, hour, 入场
  const right = h('div', 'atl-col keeper-col');
  el.pic = h('div', 'sel-pic'); el.pic.setAttribute('aria-live', 'polite');
  // [door] the four tiers of the chosen piece with the chosen keeper, each with its number and its best run
  el.tiers = h('div', 'sel-tiers'); el.tiers.setAttribute('role', 'radiogroup'); el.tiers.setAttribute('aria-label', T('door.tier'));
  el.tline = h('p', 'sel-tline'); el.tline.setAttribute('aria-live', 'polite');
  right.append(el.pic, el.tiers, el.tline);
  el.keepers = h('div', 'atl-keepers'); el.keepers.setAttribute('role', 'radiogroup'); el.keepers.setAttribute('aria-label', T('select.keeper'));
  el.who = h('div', 'atl-who'); el.who.setAttribute('aria-live', 'polite');
  right.append(el.who, el.keepers);
  el.part = seg(right, T('door.play')); el.part.parentNode.classList.add('sel-partrow');
  for (let i = -1; i < 3; i++) segBtn(el.part, i < 0 ? T('door.play.whole') : T('door.play.n', T('select.mv.' + (i + 1))), () => opt.part === i, () => { opt.part = i; if (i >= 0) undaily(); syncTwist(); }, i + 1);
  // a twist: one word at a time, its sentence beside it
  const tw = el.twrow = h('div', 'optrow sel-twrow'); tw.appendChild(h('i', '', T('door.twist'))); const cy = h('div', 'sel-cyc'); cy.setAttribute('role', 'group'); cy.setAttribute('aria-label', T('door.twist'));
  const turnTo = (d) => { const L0 = [''].concat(U() ? U().twists().map(U().twistId) : []), i = (L0.indexOf(opt.twist) + d + L0.length) % L0.length; opt.twist = L0[i]; undaily(); ui('ui.move', { degree: i }); syncTwist(); };
  const pv = h('button', 'cyc-b', '‹'), nx = h('button', 'cyc-b', '›'); pv.type = nx.type = 'button'; pv.setAttribute('aria-label', T('door.twist.prev')); nx.setAttribute('aria-label', T('door.twist.next')); pv.onclick = () => turnTo(-1); nx.onclick = () => turnTo(1);
  el.twname = h('b', ''); el.twline = h('span', 'cyc-line'); el.twline.setAttribute('aria-live', 'polite'); cy.append(pv, el.twname, nx); tw.append(cy, el.twline); el.twbtns = [pv, nx]; right.appendChild(tw);
  el.sky = seg(right, T('select.sky'));
  const go = h('div', 'atl-go');
  el.start = h('button', 'wbtn main', T('select.start')); el.start.id = 'sel-start'; el.start.type = 'button';
  el.back = h('button', 'wbtn', T('select.back')); el.back.id = 'sel-back'; el.back.type = 'button';
  el.prev = h('button', 'wbtn atl-stepbtn', '← ' + T('select.prev')); el.prev.type = 'button'; el.prev.onclick = () => setStep(1);
  go.append(el.start, el.prev, el.back);
  right.appendChild(go);
  steps.append(left, right); c.appendChild(steps);
  el.foot = h('p', 'atl-foot', T('door.foot')); c.appendChild(el.foot);
  ov.appendChild(c);
  el.add.onclick = () => { ui('ui.pick'); el.file.click(); };
  el.file.onchange = () => { const fl = el.file.files ? [...el.file.files] : []; el.file.value = ''; if (fl.length) add(fl); };
  el.start.onclick = start;
  el.back.onclick = () => { ui('ui.close'); close(); cb.back(); };
  for (const [i, s] of SKIES.entries()) segBtn(el.sky, s ? T('select.sky.' + s) : T('select.sky.own'), () => opt.sky === s, () => { opt.sky = s; }, i);

  // calibration card (same language: a string of bells to tap with)
  if (WB.ui && WB.ui.paperBg) WB.ui.paperBg(c, 'select'); // [ui] its cut sheet: drawn when the card has a size
  const k = el.calib = h('div', 'card calib atl-calib'); k.id = 'calib'; k.hidden = true;
  if (WB.ui && WB.ui.paperBg) WB.ui.paperBg(k, 'calib');
  k.innerHTML = '<h2></h2><p class="why"></p><p class="intro"></p><div class="dots"></div><div class="tapzone" tabindex="0"><b></b><em></em></div><div class="menu-buttons"></div>';
  k.querySelector('h2').textContent = T('calib.title'); k.querySelector('.why').textContent = T('calib.why'); k.querySelector('.intro').textContent = T('calib.body');
  el.dots = k.querySelector('.dots'); for (let i = 0; i < 20; i++) el.dots.appendChild(h('i', i < 4 ? 'pre' : ''));
  el.tap = k.querySelector('.tapzone'); el.tapCount = k.querySelector('.tapzone b'); el.tapMsg = k.querySelector('.tapzone em');
  const cancel = h('button', 'wbtn', T('calib.cancel')); cancel.id = 'calib-cancel'; cancel.type = 'button'; cancel.onclick = () => endCalib(false);
  k.querySelector('.menu-buttons').appendChild(cancel);
  el.tap.addEventListener('pointerdown', (e) => { e.preventDefault(); tapAt(e.timeStamp); });
  ov.appendChild(k);

  // keyboard: ↑↓ pieces, ←→ keepers, Enter starts, Esc backs out, letters search, Delete held removes (capture: before the game)
  root.addEventListener('keydown', (e) => {
    if (cal) {
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); endCalib(false); return; }
      if (!e.repeat && e.code !== 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); tapAt(e.timeStamp); }
      return;
    }
    if (!open) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const inSearch = e.target === el.search;
    if (e.code === 'Escape') {
      stop();
      if (inSearch && el.search.value) { el.search.value = ''; query = ''; render(); return; }
      if (narrow() && step === 2) setStep(1); else { close(); cb.back(); }
      return;
    }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      const items = [...el.list.querySelectorAll('.piece')]; if (!items.length) return;
      if (!inSearch && e.target && e.target.closest && e.target.closest('.seg,.sel-half,.atl-keepers,.atl-go,.sel-tiers,.sel-cyc')) return; // [ui2] those move focus their own way (pad / Tab)
      stop();
      let i = items.findIndex((b) => b.dataset.id === pick); i = (i + (e.code === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      choose(items[i].dataset.id, true);
      return;
    }
    if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !inSearch && !(e.target && e.target.closest && e.target.closest('.seg'))) {
      const dir = e.code === 'ArrowRight' ? 1 : -1, at = (q) => !!(e.target && e.target.closest && e.target.closest(q)); // [door] the tier: Shift + ← →, the tags themselves, the pad's shoulder keys (they arrive here as arrows)
      if (e.shiftKey || at('.sel-tiers') || shoulder()) { stop(); stepTier(dir); return; }
      if (at('.sel-cyc')) { stop(); el.twbtns[dir < 0 ? 0 : 1].click(); return; }
      const met = ks.filter((x) => x.met); if (!met.length) return;
      stop();
      let i = met.findIndex((x) => x.who === opt.keeper); i = (i + (e.code === 'ArrowRight' ? 1 : -1) + met.length) % met.length;
      setKeeper(met[i].who, true);
      return;
    }
    if ((e.code === 'Delete' || e.code === 'Backspace') && !inSearch && e.target && e.target.classList && e.target.classList.contains('piece')) {
      stop(); if (!e.repeat) holdStart(e.target); return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      const t = e.target;
      if (t && t.tagName === 'BUTTON' && !t.classList.contains('piece')) return; // a focused button does its own thing
      stop(); if (narrow() && step === 1) setStep(2); else start();
      return;
    }
    // [ui2] search by typing: a printable key while the list has focus goes to the search line
    if (!inSearch && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.target && e.target.closest && e.target.closest('.pieces')) {
      el.search.focus({ preventScroll: true });
    }
  }, true);
  root.addEventListener('keyup', (e) => { if (open && (e.code === 'Delete' || e.code === 'Backspace')) holdEnd(); }, true);
  // drop anywhere on the window
  let depth = 0;
  root.addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; document.body.classList.add('dropping'); e.preventDefault(); } });
  root.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) document.body.classList.remove('dropping'); });
  root.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  root.addEventListener('drop', (e) => {
    depth = 0; document.body.classList.remove('dropping');
    const fl = e.dataTransfer && e.dataTransfer.files; if (!fl || !fl.length) return;
    e.preventDefault();
    if (cb.drop) cb.drop(fl);
    if (!open) openCard({});
    add([...fl]);
  });
  if (L()) L().onstatus = showStatus;
}
const shoulder = () => { const G = root.navigator && navigator.getGamepads ? navigator.getGamepads() : []; for (const g of G) if (g && g.connected && ((g.buttons[4] && g.buttons[4].pressed) || (g.buttons[5] && g.buttons[5].pressed))) return true; return false; }; // [door]
const hasFiles = (e) => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
function seg(parent, label) {
  const row = h('div', 'optrow'); row.appendChild(h('i', '', label));
  const s = h('div', 'seg'); s.setAttribute('role', 'radiogroup'); s.setAttribute('aria-label', label); row.appendChild(s); parent.appendChild(row);
  return s;
}
function segBtn(s, text, on, set, i) {
  const b = h('button', '', text); b.type = 'button'; b.setAttribute('role', 'radio');
  b.onclick = () => { set(); ui('ui.move', { degree: i || 0 }); syncSeg(s); };
  b._on = on; s.appendChild(b); syncSeg(s);
  return b;
}
function syncSeg(s) { for (const b of s.children) { const on = !!(b._on && b._on()); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); } }
function setStep(n) { step = n; el.card.dataset.step = String(n); const f = n === 2 ? (el.keepers.querySelector('.atl-k.on') || el.start) : (el.list.querySelector('.piece.on') || el.add); if (f) f.focus({ preventScroll: true }); ui('ui.page'); }

// ------------------------------------------------------------------ a piece's energy as ink
function chartOf(e) { if (!e) return null; const lib = L(); return e.chart || (lib && lib.chart ? lib.chart(e.id) : null); }
/** ≤ K points of the energy curve (0..1), averaged per bucket; from entry.info.curve when play gives one. */
function curveOf(chart, info, K) {
  const src = (info && info.curve && info.curve.length ? info.curve : chart && chart.energy && chart.energy.length ? chart.energy : null);
  if (!src) return null;
  const n = src.length, out = new Array(K + 1);
  for (let k = 0; k <= K; k++) {
    const a = Math.floor(k / K * (n - 1)), b = Math.min(n - 1, a + Math.max(1, Math.floor(n / K)));
    let s = 0; for (let i = a; i <= b; i++) s += +src[i] || 0; out[k] = s / (b - a + 1);
  }
  return out;
}
function ridge(pts, w, hgt, pad) {
  const K = pts.length - 1, y = (v) => (hgt - pad - Math.max(0, Math.min(1, v)) * (hgt - 2 * pad)).toFixed(1);
  let d = 'M0,' + hgt + ' L0,' + y(pts[0]);
  for (let k = 1; k <= K; k++) { const x0 = ((k - 0.5) / K * w).toFixed(1); d += ' Q' + ((k - 1) / K * w).toFixed(1) + ',' + y(pts[k - 1]) + ' ' + x0 + ',' + y((pts[k - 1] + pts[k]) / 2); }
  d += ' L' + w + ',' + y(pts[K]) + ' L' + w + ',' + hgt + ' Z';
  return d;
}
function svgLine(chart) {
  const W = 132, H = 30, svg = s$('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', preserveAspectRatio: 'none' }, 'eline');
  const pts = curveOf(chart, null, 48);
  if (!pts) { svg.appendChild(s$('path', { d: `M0,${H - 3} L${W},${H - 3}` }, 'flat')); return svg; }
  for (const s of (chart.sections || [])) if (s.kind === 'peak') svg.appendChild(s$('rect', { x: (s.t0 / chart.dur * W).toFixed(1), y: 0, width: ((s.t1 - s.t0) / chart.dur * W).toFixed(1), height: H }, 'peak'));
  svg.appendChild(s$('path', { d: ridge(pts, W, H, 2) }));
  for (const s of (chart.songs || []).slice(1)) { const x = (s.t0 / chart.dur * W).toFixed(1); svg.appendChild(s$('path', { d: `M${x},${H - 1} L${x},${H - 7}` }, 'tick')); }
  return svg;
}
const KEYN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
function keyName(k) { if (!k || typeof k.tonic !== 'number') return ''; const n = KEYN[((k.tonic % 12) + 12) % 12]; return T(k.minor ? 'select.key.minor' : 'select.key.major', k.minor ? n.toLowerCase() : n); }
const tempoWords = (chart, bpm) => (U() ? U().tempoWords(chart, bpm) : T('select.bpm', Math.round(bpm || 0))); // [door] a range when it rises from tune to tune
/** One line of what to expect, made from the sections: where it is quiet, where it is fiercest, whether it breathes. */
function expectLine(chart) {
  const S = (chart && chart.sections) || [], dur = (chart && chart.dur) || 0;
  if (!S.length || !dur) return '';
  let pk = S[0]; for (const s of S) if ((s.level || 0) > (pk.level || 0)) pk = s;
  const mid = ((pk.t0 + pk.t1) / 2) / dur;
  const first = S[0].level || 0;
  const a = T(first < 0.4 ? 'select.exp.quiet' : first > 0.65 ? 'select.exp.hot' : 'select.exp.even');
  const b = T(mid < 0.34 ? 'select.exp.peak.early' : mid < 0.67 ? 'select.exp.peak.mid' : 'select.exp.peak.late');
  const br = S.some((s) => s.kind === 'break' && s.t0 > 0.1 * dur && s.t1 < 0.95 * dur);
  return br ? T('select.exp.join3', a, b, T('select.exp.breath')) : T('select.exp.join2', a, b);
}
// ------------------------------------------------------------------ [door] the picked piece is heard while she chooses
const QUIET_KEY = 'windbell.select.quiet';
let hearing = null, hearId = '', hearAt = 0, headN = 0, quiet = false; try { quiet = root.localStorage.getItem(QUIET_KEY) === '1'; } catch (e) { /* private mode */ }
/** Asked by the shell every frame: {id, at, loop} = what should sound while the door is open, null = leave the music alone. */
function heard() {
  if (!open || cal || quiet || !pick || !L()) { if (hearing) { hearing = null; head(); } hearId = ''; return null; }
  const now = performance.now();
  if (pick !== hearId) { hearId = pick; hearAt = now + (hearing ? 380 : 650); } // she only passes by: not yet
  if ((!hearing || hearing.id !== pick) && now > hearAt) { hearAt = now + 900; const e = L().find(pick), c = e && e.audio !== false ? chartOf(e) : null, g = c && U() ? U().stretch(c) : null; hearing = g && g.t1 - g.t0 > 4 ? { id: pick, at: g.t0, loop: g } : null; }
  if ((headN++ & 3) === 0) head();
  return hearing;
}
/** The thread over the hills: where the song is. */
function head() {
  if (!el.ph) return; const A = WB.audio, tr = hearing && A && A.track ? A.track() : null, on = !!(tr && tr.id === pick && A.playing()), t = on ? A.time() : -1;
  if (on !== el.ph.classList.contains('on')) el.ph.classList.toggle('on', on);
  if (on && t >= 0) el.ph.style.transform = 'translateX(' + (Math.min(1, t / (el.ph._dur || 1)) * 100).toFixed(2) + '%)';
}
function hearButton() {
  const b = h('button', 'sel-hear' + (quiet ? ' off' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(!quiet)); b.title = T(quiet ? 'door.hear.off' : 'door.hear.on');
  const v = s$('svg', { viewBox: '0 0 18 18', 'aria-hidden': 'true' }, ''); v.appendChild(s$('path', { d: 'M6.6 14.2A2.7 2.2 0 1 1 4.8 12.1V3.6L14.4 1.6V12A2.7 2.2 0 1 1 12.6 9.9V5.5L6.6 6.8z' }, '')); b.append(v, h('span', '', T('door.hear')));
  b.onclick = () => { quiet = !quiet; hearId = ''; try { if (quiet) root.localStorage.setItem(QUIET_KEY, '1'); else root.localStorage.removeItem(QUIET_KEY); } catch (e) { /* private mode */ } ui('ui.pick'); picture(pick); const n = el.pic.querySelector('.sel-hear'); if (n) n.focus({ preventScroll: true }); };
  return b;
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { const A = WB.audio; if (!hearing || !A) return; if (document.hidden) A.pause(); else A.resume(); });

/** The selected piece, large: its energy as a landscape, the three movements, the sections in the paper's marks, the facts. */
function picture(id) {
  const lib = L(); if (!el.pic || !lib) return;
  const e = id ? (lib.find ? lib.find(id) : null) : null;
  el.pic.textContent = '';
  if (!e) return;
  const chart = chartOf(e), info = e.info || null;
  const top = h('div', 'sel-pic-head'); top.append(h('b', 'sel-pic-title', titleOf(e)), h('span', 'sel-pic-badge', e.kind === 'file' ? e.badge || '' : ''), hearButton()); el.ph = null;
  el.pic.appendChild(top);
  const W = 440, H = 112, box = h('div', 'sel-pic-land');
  const svg = s$('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, 'sel-land');
  const pts = curveOf(chart, info, 110);
  if (!pts || !chart) {
    svg.appendChild(s$('path', { d: `M0,${H - 14} L${W},${H - 14}` }, 'flat'));
    box.appendChild(svg); box.appendChild(h('p', 'sel-pic-wait', T(e.kind === 'file' && !e.audio ? 'select.needfile' : 'select.first.long')));
    el.pic.appendChild(box);
    return;
  }
  const dur = chart.dur || (info && info.dur) || 1;
  // sections: a quiet wash under the ridge for each, height = its level (calm / build / peak / break read in the marks below)
  for (const s of (chart.sections || [])) {
    const x = s.t0 / dur * W, w = Math.max(1, (s.t1 - s.t0) / dur * W), lv = Math.max(0.05, Math.min(1, s.level || 0));
    svg.appendChild(s$('rect', { x: x.toFixed(1), y: (H - 12 - lv * (H - 26)).toFixed(1), width: w.toFixed(1), height: (lv * (H - 26)).toFixed(1) }, 'sec k-' + (s.kind || 'build')));
  }
  svg.appendChild(s$('path', { d: ridge(pts, W, H - 12, 6) }, 'ridge'));
  if (U() && U().levelSoon(chart, opt.keeper, opt.difficulty, true)) { // [door] in front of the hills: how thickly her bullets come at this tier (one scale for every piece: the top edge = 8 a second)
    const D = U().density(chart, opt.keeper, opt.difficulty, 88), bw = W / D.length; let sum = 0, top = 0, dd = '';
    D.forEach((v, i) => { sum += v; top = Math.max(top, v); const y = Math.min(1, v / 8) * (H - 22); if (y > 0.8) dd += `M${(i * bw + 0.7).toFixed(1)},${H - 11} v${(-y).toFixed(1)} h${(bw - 1.4).toFixed(1)} v${y.toFixed(1)}z`; });
    svg.appendChild(s$('path', { d: dd }, 'dens t-' + opt.difficulty)); svg._dens = [sum / D.length, top];
  }
  // the three movements: a brush tick between them
  const songs = chart.songs || [];
  for (const s of songs.slice(1)) { const x = (s.t0 / dur * W).toFixed(1); svg.appendChild(s$('path', { d: `M${x},4 L${x},${H - 10}` }, 'mv')); }
  box.appendChild(svg);
  // movement numerals and section marks as text (legible, scales with the root)
  const mvs = h('div', 'sel-mvs');
  songs.forEach((s, i) => { const m = h('span', '', T('select.mv.' + (i + 1))); m.style.left = ((s.t0 + s.t1) / 2 / dur * 100).toFixed(1) + '%'; mvs.appendChild(m); });
  const marks = h('div', 'sel-marks');
  for (const s of (chart.sections || [])) {
    if ((s.t1 - s.t0) / dur < 0.07) continue;
    const m = h('span', 'k-' + (s.kind || 'build'), T('select.sec.' + (s.kind || 'build')));
    m.style.left = ((s.t0 + s.t1) / 2 / dur * 100).toFixed(1) + '%'; marks.appendChild(m);
  }
  const ph = h('div', 'sel-phs'); ph.setAttribute('aria-hidden', 'true'); el.ph = h('i', 'sel-ph'); el.ph._dur = dur; ph.appendChild(el.ph); // [door]
  box.append(ph, mvs, marks);
  el.pic.appendChild(box);
  // the facts, in words
  const facts = h('p', 'sel-facts');
  const free = (info && info.free) || chart.free;
  const bpm = (info && info.bpm) || chart.bpm || e.bpm;
  const parts = [fmt(dur)];
  parts.push(free ? T('select.free.short') : tempoWords(chart, bpm));
  if (svg._dens && svg._dens[1] > 0) parts.push(T('door.dens', svg._dens[0].toFixed(1), svg._dens[1].toFixed(1))); // [door]
  const kn = keyName((info && info.key) || chart.key); if (kn) parts.push(kn);
  facts.textContent = parts.map((x) => String(x).replace(/ /g, '\u00a0')).join(' · '); // (a line breaks between two facts, not inside one)
  el.pic.appendChild(facts);
  const ex = expectLine(chart); if (ex) el.pic.appendChild(h('p', 'sel-expect', ex));
  if (free) el.pic.appendChild(h('p', 'sel-free', T('select.free.line')));
  if (e.cut) el.pic.appendChild(h('p', 'sel-note', T('select.err.long')));
  if (e.kept === false) el.pic.appendChild(h('p', 'sel-note', T('select.err.quota')));
}

// ------------------------------------------------------------------ the list
function gseal(g) { return WB.atlas && WB.atlas.kit ? WB.atlas.kit.gradeSeal(g, 20) : h('i', 'g-' + (g || 'none'), T('grade.' + (g || 'none'))); }
const groupOf = (e) => (e.kind === 'builtin' ? 0 : e.kind === 'embedded' ? 1 : 2);
function entries() {
  const lib = L(); if (!lib) return [];
  let items = lib.list().filter((e) => e.use !== 'ambient' && !gone.has(e.id));
  if (query) { const q = query.toLowerCase(); items = items.filter((e) => (e.title + ' ' + titleOf(e)).toLowerCase().includes(q) || String(e.badge || '').toLowerCase().includes(q)); }
  const order = (e) => (e.kind === 'builtin' ? (e.keeper ? 0 : 1) : e.kind === 'embedded' ? 2 : 3);
  const last = sortBy === 'last' ? lastAll() : null, S = U(), lv = (e) => { const c = chartOf(e); return (S && c && S.levelSoon(c, opt.keeper, opt.daily ? opt.difficulty : opt.wish)) || 99; }, bp = (e) => { const q = S ? S.bestOf(e.id) : null; return q ? q.pts : -1; }; // [door]
  const by = {
    order: (a, b) => order(a) - order(b),
    name: (a, b) => groupOf(a) - groupOf(b) || String(a.title).localeCompare(String(b.title), 'zh'),
    len: (a, b) => groupOf(a) - groupOf(b) || (a.dur || 0) - (b.dur || 0),
    tempo: (a, b) => groupOf(a) - groupOf(b) || (a.bpm || 0) - (b.bpm || 0),
    level: (a, b) => lv(a) - lv(b) || order(a) - order(b), rank: (a, b) => bp(b) - bp(a) || order(a) - order(b), // [door]
    last: (a, b) => (last[b.id] || 0) - (last[a.id] || 0) || order(a) - order(b),
  }[sortBy] || ((a, b) => order(a) - order(b));
  return items.map((e, i) => [e, i]).sort((x, y) => by(x[0], y[0]) || x[1] - y[1]).map((x) => x[0]);
}
function render() {
  const lib = L(); if (!lib || !el.list) return;
  const items = entries(), had = el.list.contains(document.activeElement);
  el.list.textContent = '';
  if (!items.length) el.list.appendChild(h('p', 'empty', T(query ? 'select.none' : 'select.empty')));
  if (!items.some((e) => e.id === pick) && !query) pick = (items.find((e) => e.keeper === opt.keeper) || items[0] || {}).id || null;
  else if (!items.some((e) => e.id === pick) && items.length) pick = items[0].id;
  const recs = U() ? U().records() : {}, GR = { pass: 1, break: 2, harmony: 3 };
  let group = -1;
  for (const e of items) {
    if (!FLAT[sortBy] && groupOf(e) !== group) { group = groupOf(e); el.list.appendChild(h('p', 'sel-group', T('select.group.' + group, items.filter((x) => groupOf(x) === group).length))); }
    const best = [0, 1, 2].map((i) => (e.best && e.best.grades ? e.best.grades[i] || null : null)); // the library's best ∪ the save's records of this piece
    for (const k in recs) if (k.split('|')[0] === e.id) for (let i = 0; i < 3; i++) { const g = recs[k].grades && recs[k].grades[i]; if (GR[g] > (GR[best[i]] || 0)) best[i] = g; }
    const b = h('button', 'piece k-' + e.kind); b.type = 'button'; b.dataset.id = e.id; b.setAttribute('role', 'option');
    const chart = chartOf(e), free = (e.info && e.info.free) || (chart && chart.free);
    const head = h('span', 'phead'); head.append(h('span', 'ptitle', titleOf(e))); if (e.kind !== 'builtin') head.appendChild(h('span', 'badge', e.badge));
    // [door] what a row says: how hard (for the keeper and tier chosen now) · which song, how long, how fast · its shape · how well so far
    const lv = h('span', 'plv num'); lv._c = chart; lv._id = e.id; b._lv = lv;
    const meta = [];
    if (e.dur) meta.push(fmt(e.dur));
    if (free) meta.push(T('select.free.short')); else if (e.bpm || (chart && chart.bpm)) meta.push(chart ? tempoWords(chart, chart.bpm) : T('select.bpm', Math.round(e.bpm)));
    if (e.kind === 'file' && !e.audio) meta.push(T('select.needfile'));
    if (!chart) meta.push(T('select.first'));
    const foot = h('span', 'pfoot'), top = U() ? U().bestOf(e.id) : null; foot.append(h('span', 'pmeta', meta.join(' · ')));
    const how = h('span', 'phow');
    if (best.some(Boolean)) { const g = h('span', 'pbest'); for (let i = 0; i < 3; i++) g.appendChild(gseal(best[i])); how.appendChild(g); }
    if (best.some(Boolean) || top) b.classList.add('played');
    if (top) { how.appendChild(h('span', 'ppts num', U().pts(top.pts))); const st = U().stamp(top.rank, 34); st.classList.add('pstamp'); b.append(lv, head, svgLine(chart), foot, how, st); } else b.append(lv, head, svgLine(chart), foot, how, h('i', 'pslot'));
    if (e.kind === 'file') { b.classList.add('removable'); b.title = T('select.remove.how'); b.appendChild(h('span', 'sel-holdfill')); }
    b.onclick = () => {
      if (b._held) { b._held = false; return; }
      if (pick === e.id && b.classList.contains('on')) { if (narrow()) setStep(2); else start(); } else choose(e.id, false);
    };
    if (e.kind === 'file') {
      b.addEventListener('pointerdown', (ev) => { if (ev.button === 0) holdStart(b); });
      for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, holdEnd);
      b.addEventListener('contextmenu', (ev) => ev.preventDefault());
    }
    el.list.appendChild(b);
  }
  if (!opt.daily) settle(); levels(); syncPick();
  if (had) { const f = el.list.querySelector('.piece.on') || el.list.querySelector('.piece'); if (f) f.focus({ preventScroll: true }); } // [door] a list drawn again keeps the keys where they were
  usage();
}
function syncPick() { for (const b of el.list.querySelectorAll('.piece')) { const on = b.dataset.id === pick; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; } if (!el.list.querySelector('.piece.on')) { const f = el.list.querySelector('.piece'); if (f) f.tabIndex = 0; } syncTiers(); syncTwist(); picture(pick); }
function choose(id, focus) {
  if (pick !== id) { undaily(); opt.part = -1; } pick = id; syncPick(); ui('ui.move', { degree: Math.max(0, [...el.list.querySelectorAll('.piece')].findIndex((b) => b.dataset.id === id)) });
  const b = el.list.querySelector(`.piece[data-id="${CSS.escape(id)}"]`); if (b) { if (focus) b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
}

// ------------------------------------------------------------------ remove: a held press (0.9 s), then an undo slip
let holdT = 0, holdB = null;
function holdStart(b) {
  holdEnd(); const id = b.dataset.id, lib = L(); const e = lib && lib.find ? lib.find(id) : null;
  if (!e || e.kind !== 'file') return;
  holdB = b; b.classList.add('holding');
  holdT = setTimeout(() => { b._held = true; b.classList.remove('holding'); holdB = null; removeLater(e); }, 900);
}
function holdEnd() { clearTimeout(holdT); holdT = 0; if (holdB) holdB.classList.remove('holding'); holdB = null; }
function removeLater(e) {
  ui('ui.close');
  const t = setTimeout(() => reallyRemove(e.id), 9000);
  gone.set(e.id, { entry: e, timer: t });
  if (pick === e.id) pick = null;
  render(); undoSlip();
  const f = el.list.querySelector('.piece.on') || el.search; if (f) f.focus({ preventScroll: true });
}
function reallyRemove(id) { const g = gone.get(id); if (!g) return; clearTimeout(g.timer); gone.delete(id); const lib = L(); if (lib && lib.remove) lib.remove(id); undoSlip(); if (open) render(); }
function undo() { let last = null; for (const [id, g] of gone) last = [id, g]; if (!last) return; clearTimeout(last[1].timer); gone.delete(last[0]); pick = last[0]; ui('ui.pick'); render(); undoSlip(); choose(pick, true); }
function undoSlip() {
  if (!el.undo) return;
  let last = null; for (const g of gone.values()) last = g;
  el.undo.textContent = ''; el.undo.hidden = !last;
  if (!last) return;
  el.undo.append(h('span', '', T('select.removed', last.entry.title)));
  const b = h('button', 'wbtn', T('select.undo')); b.type = 'button'; b.id = 'sel-undo'; b.onclick = undo; el.undo.appendChild(b);
}
function flush() { for (const id of [...gone.keys()]) reallyRemove(id); }

// ------------------------------------------------------------------ storage in words
let usageN = 0;
function bytesWords(n) { if (!(n > 0)) return T('select.bytes.0'); if (n < 1e6) return T('select.bytes.kb', Math.max(1, Math.round(n / 1e3))); if (n < 1e9) return T('select.bytes.mb', Math.round(n / 1e6)); return T('select.bytes.gb', (n / 1e9).toFixed(1)); }
function usage() {
  const lib = L(); if (!lib || !el.usage) return;
  const mine = lib.list().filter((e) => e.kind === 'file' && !gone.has(e.id));
  const n = ++usageN;
  const put = (used, quota) => {
    if (n !== usageN) return;
    if (!mine.length) { el.usage.textContent = ''; return; }
    let s = T('select.usage', mine.length, bytesWords(used));
    if (quota > 0) s += T('select.usage.free', bytesWords(Math.max(0, quota - used)));
    el.usage.textContent = s; { const p = el.list.querySelector('.piece.on'); if (p && open) p.scrollIntoView({ block: 'nearest' }); } // [door] the line takes room from the list: the picked row stays whole
  };
  const sum = mine.reduce((a, e) => a + (e.size || 0), 0);
  let u = null; try { u = lib.usage ? lib.usage() : null; } catch (e) { u = null; }
  Promise.resolve(u).then((r) => {
    const used = r && (r.bytes || r.used) ? +(r.bytes || r.used) : sum;
    if (r && r.quota) return put(used, +r.quota);
    if (navigator.storage && navigator.storage.estimate) return navigator.storage.estimate().then((q) => put(used, q && q.quota ? q.quota - (q.usage || 0) + used : 0), () => put(used, 0));
    put(used, 0);
  }, () => put(sum, 0));
}

// ------------------------------------------------------------------ [door] tiers, twists, the day's song
const FLAT = { last: 1, level: 1, rank: 1 };
const entryOf = (id) => (L() && L().find ? L().find(id) : null);
const isOpen = (t, id) => (!U() || (opt.daily && t === opt.difficulty && !id) ? true : U().opened(id || pick, opt.keeper, t)); // true | the sentence that says what opens it
const passed = () => !!U() && U().tiers().some((t) => U().best(pick, opt.keeper, t.id));
/** The tier she asked for, or the hardest one under it that this piece has open with this keeper. The day's song brings its own. */
function settle() { if (!U() || opt.daily) return; const L0 = U().tiers(); let i = Math.max(0, L0.findIndex((t) => t.id === opt.wish)); while (i > 0 && isOpen(L0[i].id) !== true) i--; if (L0[i]) opt.difficulty = L0[i].id; }
/** The number on every row: how hard that piece is with this keeper at the tier she asked for (hollow while it is closed there). */
function levels() {
  if (!U()) return; const t = opt.daily ? opt.difficulty : opt.wish;
  for (const b of el.list.querySelectorAll('.piece')) { const x = b._lv; if (!x) continue; const n = x._c ? U().levelSoon(x._c, opt.keeper, t) : 0, op = isOpen(t, x._id) === true; x.className = 'plv num t-' + t + (op ? '' : ' shut') + (n ? '' : ' wait'); x.textContent = n ? String(n) : '·'; x.setAttribute('aria-label', n ? T('door.level', n) : ''); }
}
/** One more number is known (WB.scoreUi works them out between frames): its row, its tag, the picture; the list again once all are there. */
function levelCame(c, k, t, n, left) {
  if (!open || k !== opt.keeper) return; const now = opt.daily ? opt.difficulty : opt.wish;
  if (t === now) for (const b of el.list.querySelectorAll('.piece')) if (b._lv && b._lv._c === c) { b._lv.textContent = String(n); b._lv.classList.remove('wait'); b._lv.setAttribute('aria-label', T('door.level', n)); }
  if (c === chartOf(entryOf(pick))) { const b = el.tiers.querySelector(`[data-tier="${t}"] .tt .num`); if (b) b.textContent = String(n); if (t === opt.difficulty) picture(pick); }
  if (day && c === chartOf(entryOf(day.track)) && k === day.keeper) { const i = el.daily.querySelector('.dr-chip'); if (i && !i.querySelector('i') && t === (day.tier || 'normal')) i.replaceWith(U().chip(t, n)); }
  if (!left && sortBy === 'level' && !el.card.contains(document.querySelector('.piece.holding'))) render();
}
function syncTiers() {
  const S = U(); if (!S || !el.tiers) return;
  settle(); const e = entryOf(pick), c = chartOf(e), had = el.tiers.contains(document.activeElement); el.tiers.textContent = '';
  S.tiers().forEach((t, i) => {
    const op = isOpen(t.id), on = t.id === opt.difficulty, q = S.best(pick, opt.keeper, t.id), lv = c ? S.levelSoon(c, opt.keeper, t.id, true) : 0;
    const b = h('button', 'sel-tier t-' + t.id + (on ? ' on' : '') + (op === true ? '' : ' shut')); b.type = 'button'; b.dataset.tier = t.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
    const a = h('span', 'tt'), f = h('span', 'tf'); a.append(h('b', '', t.ch), h('i', 'num', lv ? String(lv) : c ? '·' : '–'));
    if (op !== true) f.appendChild(h('span', '', T('door.need.' + t.id + '.s'))); else if (q && q.rank) f.append(S.stamp(q.rank, 24), h('span', 'num', S.pts(q.pts))); else f.append(h('i', 'pslot'), h('span', 'nt', T('door.none')));
    b.append(a, f); b.setAttribute('aria-label', [T('door.tier.' + t.id), lv ? T('door.level', lv) : '', op === true ? (q && q.rank ? S.rankName(q.rank) + ' ' + S.pts(q.pts) : T('door.first')) : op].filter(Boolean).join(' · ')); if (op !== true) b.setAttribute('aria-disabled', 'true');
    b.onclick = () => takeTier(t.id, i); el.tiers.appendChild(b); if (had && on) b.focus({ preventScroll: true });
  });
  tierLine(opt.difficulty);
}
function takeTier(id, i) {
  const op = isOpen(id); if (op !== true) { ui('ui.close'); tierLine(id); const b = el.tiers.querySelector(`[data-tier="${id}"]`); if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); } return; }
  undaily(); opt.wish = opt.difficulty = id; ui('ui.move', { degree: i }); if (sortBy === 'level') { render(); return; } levels(); syncTiers(); syncTwist(); picture(pick);
}
function stepTier(d) { if (!U()) return; const L0 = U().tiers(), i = L0.findIndex((t) => t.id === opt.difficulty) + d; if (i >= 0 && i < L0.length) takeTier(L0[i].id, i); }
function tierLine(id) {
  const S = U(), op = isOpen(id), q = S.best(pick, opt.keeper, id); el.tline.textContent = ''; el.tline.classList.toggle('shut', op !== true);
  if (op !== true) { el.tline.append(h('b', '', T('door.tier.' + id)), h('span', '', op)); return; }
  el.tline.append(h('b', '', T('door.tier.' + id)), h('span', '', T('door.tier.' + id + '.d')));
  el.tline.appendChild(q && q.pts ? h('span', 'tp num', T('door.best.line', S.pts(q.pts))) : h('span', 'tn', T('door.first'))); // on a phone the tag holds only the seal
  if (q && q.full) el.tline.appendChild(h('em', '', T('door.full'))); if (q && q.flawless) el.tline.appendChild(h('em', '', T('door.flawless')));
}
function syncTwist() {
  const S = U(), can = !!S && S.twists().length > 0 && passed() && opt.part < 0, days = !!opt.daily;
  if (!can && !days) opt.twist = '';
  el.twrow.hidden = !S || !S.twists().length; el.twrow.classList.toggle('shut', !can && !days); for (const b of el.twbtns) b.disabled = !can && !days;
  el.twname.textContent = opt.twist ? S.twistName(opt.twist) : T('door.twist.none'); el.twname.classList.toggle('on', !!opt.twist);
  el.twline.textContent = opt.twist ? S.twistLine(opt.twist) : can || days ? '' : T(opt.part >= 0 ? 'door.twist.part' : 'door.twist.need');
  syncSeg(el.part);
}
/** Any other choice than the day's own turns the day's song back into an ordinary piece. */
function undaily() { if (!opt.daily) return; opt.daily = 0; el.daily.classList.remove('on'); levels(); }
function pickDaily() {
  const d = day; if (!d || !entryOf(d.track)) return; ui('ui.pick');
  if (query) { query = ''; el.search.value = ''; }
  pick = d.track; opt.keeper = d.keeper; opt.difficulty = d.tier || 'normal'; opt.twist = U().twistId(d.twist) || ''; opt.part = -1; opt.daily = d.ymd; el.daily.classList.add('on');
  render(); syncKeeper(); const b = el.list.querySelector('.piece.on'); if (b) b.scrollIntoView({ block: 'nearest' });
}
/** 今日一曲: a leaf torn from a calendar, pinned over the list. */
function renderDaily() {
  const S = U(); day = S && S.daily ? S.daily(ks.filter((k) => k.met).map((k) => k.who)) : null; const e = day ? entryOf(day.track) : null; el.daily.hidden = !e; el.daily.textContent = ''; if (!e) return;
  const leaf = h('span', 'leaf'); leaf.append(h('i', 'mon', T('door.month.' + day.month)), h('b', 'num', String(day.day))); if (day.best && day.best.rank) { const st = S.stamp(day.best.rank, 30); st.classList.add('lst'); leaf.appendChild(st); }
  const w = h('span', 'dw'), l1 = h('span', 'd1'), l2 = h('span', 'd2'), who = ks.find((k) => k.who === day.keeper), c = chartOf(e), tn = S.twistName(day.twist);
  l1.append(h('i', '', T('door.daily'))); if (day.streak > 1) l1.append(h('em', '', T('door.daily.streak', day.streak)));
  l2.append(h('b', '', titleOf(e)), h('span', 'dk', who ? WB.text.name(who.name) : ''), S.chip(day.tier || 'normal', c ? S.levelSoon(c, day.keeper, day.tier || 'normal') : 0));
  const l3 = h('span', 'd3'), tl = S.twistLine(day.twist); if (tn) l3.append(h('span', 'tn', tn + (tl ? T('door.colon') : ''))); if (tl) l3.append(tl); w.append(l1, l2, l3); // (a low screen shows the sentence without its name)
  l1.append(day.done && day.best ? h('span', 'db num', S.pts(day.best.pts)) : h('span', 'db none', T('door.daily.open'))); el.daily.append(leaf, w);
  el.daily.classList.toggle('on', !!opt.daily); el.daily.classList.toggle('done', !!day.done);
}

// ------------------------------------------------------------------ the keepers: ten seals, the unmet ones hollow (never hidden)
/** The title's slip 选曲 says what waits there today, in small letters: the day's song, how many days running, or that it has been played. */
function menu(b) {
  const lib = L(); if (!b || !U() || !lib) return; const day0 = () => {
    let d = null; try { d = U().daily(keeperList().filter((k) => k.met).map((k) => k.who)); } catch (e) { d = null; } if (!d) return; const en = WB.text.lang && WB.text.lang() === 'en', num = (n) => (en ? String(n) : n === 2 ? '两' : WB.questUi && WB.questUi.num ? WB.questUi.num(n) : String(n)), e = lib.find ? lib.find(d.track) : null, t = [...(e ? titleOf(e) : '')];
    b.textContent = ''; b.append(h('em', '', T('menu.select')), h('small', '', d.done ? (d.streak > 1 ? T('door.menu.done.n', num(d.streak)) : T('door.menu.done')) : d.streak ? T('door.menu.keep', num(d.streak)) : T('door.menu.today', t.length > 14 ? t.slice(0, 13).join('') + '…' : t.join('')))); b.classList.add('at');
  };
  Promise.resolve(lib.ready ? lib.ready() : 0).then(day0, day0); // her own pieces are in the draw: only when the list is whole
}
function keeperList() {
  const sim = U() && U().world ? U().world() : WB.game && WB.game.sim ? WB.game.sim() : null; // [door] on the title page: the journey that is kept, not the empty one behind the title
  const A = WB.atlas, all = A ? A.keepers(A.view(sim || {})) : [];
  const shell = cb.keepers ? cb.keepers() : [];
  for (const k of all) if (k.who === 'xianyue' || shell.some((x) => x.id === k.who)) k.met = true;
  for (const s of shell) if (!all.some((k) => k.who === s.id)) all.push({ who: s.id, name: s.name, met: true, songs: [], time: null, best: { grades: [null, null, null], encore: [false, false, false] } });
  return all;
}
function renderKeepers() {
  ks = keeperList();
  el.keepers.textContent = '';
  if (!ks.some((k) => k.who === opt.keeper && k.met)) opt.keeper = (ks.find((k) => k.met) || {}).who || 'xianyue';
  const kit = WB.atlas && WB.atlas.kit;
  for (const k of ks) {
    const b = h('button', 'atl-k' + (k.met ? '' : ' unmet')); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.who = k.who;
    const nm = [...(k.name || '')];
    if (WB.figure && WB.figure.has(k.who)) b.appendChild(WB.figure.person(k.who, { w: 48, h: 54, shadow: !k.met })); // [orch] 8 her picture; who has not been met is a shadow
    else if (kit) b.appendChild(k.met ? kit.seal(nm.length === 2 ? k.name : nm.slice(0, 2).join(''), { size: 40, seed: k.who }) : kit.seal('', { size: 40, hollow: true, tone: 'yin', seed: k.who }));
    b.appendChild(h('span', '', k.met ? WB.text.name(k.name) : T('select.keeper.unmet')));
    if (k.met) b.onclick = () => setKeeper(k.who, false);
    else { b.setAttribute('aria-disabled', 'true'); b.tabIndex = -1; b.setAttribute('aria-label', T('select.keeper.unmet')); }
    el.keepers.appendChild(b);
  }
  syncKeeper();
}
let askAt = -1; // [door] which of her requests stands in the line
function setKeeper(who, focus) {
  askAt = -1;
  if (opt.keeper !== who) undaily(); opt.keeper = who; syncKeeper(); if (sortBy === 'level') render(); else { settle(); levels(); syncTiers(); syncTwist(); picture(pick); } // [door] her patterns, her numbers
  ui('ui.move', { degree: ks.findIndex((k) => k.who === who) });
  if (focus) { const b = el.keepers.querySelector(`.atl-k[data-who="${who}"]`); if (b) b.focus({ preventScroll: true }); }
}
function syncKeeper() {
  for (const b of el.keepers.children) { const on = b.dataset.who === opt.keeper; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); if (!b.classList.contains('unmet')) b.tabIndex = on ? 0 : -1; }
  const k = ks.find((x) => x.who === opt.keeper);
  el.who.textContent = '';
  if (!k) return;
  const rule = T('journal.rule.' + k.who), known = rule.indexOf('journal.') !== 0 && k.fought, A = known && U() ? U().asks(k.who) : null; // [door] one line: her rule once she has been fought (before that the promise), and her three requests one after another in the same line
  if (!A || askAt >= A.length) askAt = -1;
  el.who.append(h('b', '', WB.text.name(k.name)), h('span', known ? 'krule' : 'lead', askAt >= 0 ? A[askAt].text : known ? rule : T('select.keeper.lead')));
  if (A && A.length) {
    const q = h('button', 'sel-asks', T('door.asks.s')); q.type = 'button'; A.forEach((a, i) => { const s = h('span', 'dr-ask' + (a.done ? ' done' : '') + (i === askAt ? ' at' : '')); s.appendChild(h('i', 'dr-tick')); q.appendChild(s); });
    q.title = A.map((a) => a.text).join('\n'); q.setAttribute('aria-label', T('door.asks') + ' · ' + A.map((a) => a.text + ' ' + T(a.done ? 'door.ask.done' : 'door.ask.open')).join(' · '));
    q.onclick = () => { askAt = askAt >= A.length - 1 ? -1 : askAt + 1; ui('ui.page'); syncKeeper(); const n = el.who.querySelector('.sel-asks'); if (n) n.focus({ preventScroll: true }); }; el.who.appendChild(q);
  }
  const own = el.sky.children[0];
  if (own) own.textContent = typeof k.time === 'number' ? T('select.keeper.hour', WB.atlas ? WB.atlas.hourName(k.time) : '') : T('select.sky.own');
}

// ------------------------------------------------------------------ import: one slip per file, a queue, honest outcomes
const STAGES = ['decode', 'analyse', 'store'];
const stageOf = (s) => (s === 'read' || s === 'decode' ? 'decode' : s === 'analyse' ? 'analyse' : s === 'store' || s === 'done' ? 'store' : 'decode');
function add(files) {
  const fl = [].concat(files || []).filter(Boolean);
  for (const f of fl) slips.push(makeSlip({ file: f, name: String(f.name || T('lib.untitled')).replace(/\.[a-z0-9]{1,5}$/i, '') || T('lib.untitled') }));
  pump();
}
function makeSlip(o) {
  const s = Object.assign({ stage: 'wait', progress: 0, state: 'wait', error: null, id: null, job: null, cancelled: false, t0: 0, bpmShown: false }, o);
  const d = s.el = h('div', 'sel-slip'); d.dataset.state = 'wait';
  const top = h('div', 'sel-slip-head'); top.append(h('b', 'sel-slip-name', s.name), s.tempo = h('span', 'sel-slip-tempo'));
  const W = 300, H = 44, svg = s.svg = s$('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, 'sel-slip-land');
  s.walk = s$('path', { d: `M0,${H - 4} L${W},${H - 4}` }, 'walk'); svg.appendChild(s.walk);
  s.brush = s$('circle', { cx: 0, cy: H - 4, r: 2.5 }, 'brush'); svg.appendChild(s.brush);
  const st = s.stages = h('p', 'sel-stages');
  for (const k of STAGES) st.appendChild(h('span', 'st-' + k, T('select.stage.' + k)));
  s.line = h('p', 'sel-slip-line');
  const btn = s.btn = h('button', 'wbtn sel-slip-btn', T('select.cancel')); btn.type = 'button'; btn.onclick = () => slipButton(s);
  d.append(top, svg, st, s.line, btn);
  if (el.slips) el.slips.appendChild(d);
  paintSlip(s);
  return s;
}
function paintSlip(s) {
  const d = s.el; if (!d) return;
  d.dataset.state = s.state;
  const cur = STAGES.indexOf(stageOf(s.stage));
  STAGES.forEach((k, i) => { const e = s.stages.children[i]; e.classList.toggle('on', s.state === 'run' && i === cur); e.classList.toggle('done', s.state === 'done' || (s.state === 'run' && i < cur)); });
  // the brush walks the piece while it is read (left → right), the line it leaves stays level until the curve is known
  const W = 300, H = 44, x = Math.max(0, Math.min(1, s.state === 'run' ? (cur === 0 ? 0.08 * s.progress : s.progress) : s.state === 'done' ? 1 : 0)) * W;
  if (s.state === 'run' || s.state === 'wait') { s.walk.setAttribute('d', `M0,${H - 4} L${x.toFixed(1)},${H - 4}`); s.brush.setAttribute('cx', x.toFixed(1)); }
  if (s.state === 'wait') s.line.textContent = T('select.wait');
  else if (s.state === 'run') s.line.textContent = T('select.stage.' + stageOf(s.stage) + '.line', Math.round(100 * s.progress));
}
function slipButton(s) {
  if (s.state === 'wait' || s.state === 'run') { cancelSlip(s); return; }
  // done / error: fold the slip away
  dropSlip(s);
}
function dropSlip(s) { const i = slips.indexOf(s); if (i >= 0) slips.splice(i, 1); if (s.el) s.el.remove(); s.el = null; }
function cancelSlip(s) {
  s.cancelled = true; ui('ui.close');
  if (s.state === 'wait') { finishSlip(s, { error: 'cancelled' }); return; }
  if (s.job && typeof s.job.cancel === 'function') { try { s.job.cancel(); } catch (e) { /* the job ends anyway */ } }
  finishSlip(s, { error: 'cancelled' });
}
function pump() {
  if (running) return;
  const s = slips.find((x) => x.state === 'wait'); if (!s) return;
  const lib = L(); if (!lib || !lib.add) { finishSlip(s, { error: 'decode' }); return; }
  running = s; s.state = 'run'; s.stage = 'decode'; s.t0 = performance.now(); paintSlip(s); if (s.el && s.el.scrollIntoView) s.el.scrollIntoView({ block: 'nearest' });
  const before = new Set(lib.list().map((e) => e.id));
  const onp = (p, stage) => { if (running !== s || s.cancelled) return; s.progress = +p || 0; if (stage) s.stage = stage; paintSlip(s); };
  let r;
  try { r = lib.add(s.file, onp); } catch (e) { r = Promise.reject(e); }
  const isJob = !!(r && r.done && typeof r.done.then === 'function'); // [orch] 8: the job also answers then(), so ask for its `done`
  s.job = isJob ? r : null;
  if (isJob) { const poll = () => { if (running !== s || s.cancelled) return; if (typeof r.progress === 'number') s.progress = r.progress; if (r.stage) s.stage = r.stage; paintSlip(s); requestAnimationFrame(poll); }; requestAnimationFrame(poll); }
  const p = isJob ? r.done : r;
  Promise.resolve(p).then((out) => {
    if (s.cancelled) { if (out && out.id && !before.has(out.id) && !out.error && lib.remove) lib.remove(out.id); return; } // the old library cannot stop: undo what it stored
    if (!out || out.error) finishSlip(s, { error: (out && out.error) || 'decode' });
    else finishSlip(s, { entry: out, known: before.has(out.id) });
  }, (e) => { if (!s.cancelled) finishSlip(s, { error: codeOf(e) }); });
}
/** Map an old-library rejection (a sentence) back to its code. */
function codeOf(e) {
  if (e && e.code) return e.code; // [orch] 8: the library says which one
  const m = e && e.message ? e.message : '';
  for (const k of ['decode', 'big', 'long', 'short', 'silent', 'quota']) if (m && m === T('lib.err.' + k)) return k;
  if (/cancel/i.test(m)) return 'cancelled';
  return 'decode';
}
function finishSlip(s, o) {
  if (running === s) running = null;
  s.state = o.error ? 'err' : 'done'; s.error = o.error || null;
  if (s.error === 'cancelled') { dropSlip(s); setTimeout(pump, 0); return; }
  paintSlip(s);
  s.btn.textContent = T('select.fold');
  if (o.error) {
    s.line.textContent = T('select.err.' + o.error) === 'select.err.' + o.error ? T('select.err.decode') : T('select.err.' + o.error);
    ui('ui.close');
  } else {
    const e = o.entry, chart = chartOf(e) || e.chart, info = e.info || null;
    s.id = e.id;
    // the curve draws itself, sections take their heights, the tempo appears
    const W = 300, H = 44, pts = curveOf(chart, info, 60);
    s.walk.remove(); s.brush.remove();
    if (chart && chart.sections) for (const q of chart.sections) {
      const x = q.t0 / chart.dur * W, w = Math.max(1, (q.t1 - q.t0) / chart.dur * W), lv = Math.max(0.05, Math.min(1, q.level || 0));
      const r = s$('rect', { x: x.toFixed(1), y: (H - lv * (H - 6)).toFixed(1), width: w.toFixed(1), height: (lv * (H - 6)).toFixed(1) }, 'sec k-' + (q.kind || 'build'));
      s.svg.appendChild(r);
    }
    if (pts) { const path = s$('path', { d: ridge(pts, W, H, 3), pathLength: 1 }, 'ridge draw'); s.svg.appendChild(path); }
    const free = (info && info.free) || (chart && chart.free);
    s.tempo.textContent = (e.dur || (chart && chart.dur) ? fmt(e.dur || chart.dur) + ' · ' : '') + (free ? T('select.free.short') : T('select.bpm', Math.round((info && info.bpm) || (chart && chart.bpm) || e.bpm || 0)));
    const lines = [T(o.known ? 'select.known' : 'select.added')];
    if (free) lines.push(T('select.free.line'));
    if (e.cut) lines.push(T('select.err.long'));
    if (e.kept === false || e.audio === false) lines.push(T('select.err.quota'));
    s.line.textContent = lines.join(' ');
    ui('ui.pick');
    if (open) { pick = e.id; query = ''; if (el.search) el.search.value = ''; render(); choose(e.id, !el.card.contains(document.activeElement) || document.activeElement === document.body); }
    // a clean slip folds itself after a while; one that says something stays until she folds it
    if (lines.length === 1) setTimeout(() => { if (s.el && s.state === 'done') { s.el.classList.add('fold'); setTimeout(() => dropSlip(s), reduced() ? 0 : 400); } }, 6000);
  }
  setTimeout(pump, 0);
}
/** The library's own status (the dev scene, or an import started elsewhere): shown as a slip when none of ours is running. */
let ext = null;
function showStatus(s) {
  if (!el.slips || !s) return;
  if (s.busy && !running) {
    if (!ext) { ext = makeSlip({ name: s.title || T('lib.untitled'), file: null }); ext.ext = true; }
    ext.state = 'run'; ext.stage = s.stage || 'analyse'; ext.progress = +s.progress || 0; ext.btn.hidden = true; paintSlip(ext);
  } else if (!s.busy && ext) { dropSlip(ext); ext = null; }
  el.start.disabled = !!(s.busy && !running);
}

// ------------------------------------------------------------------ open / close / start
function openCard(o) {
  o = o || {};
  opt.gate = o.gate !== undefined ? o.gate : null;
  const last = L() ? L().prefs() : {};
  if (o.keeper) opt.keeper = o.keeper; else if (last.keeper) opt.keeper = last.keeper;
  if (last.difficulty) opt.wish = opt.difficulty = last.difficulty; opt.part = -1; opt.twist = ''; opt.daily = 0; // [door]
  if (last.sky !== undefined) opt.sky = last.sky;
  if (!pick && last.track) pick = last.track;
  open = true; if (U()) U().onlevel = levelCame; cb.show('select');
  el.msg.textContent = ''; el.msg.classList.remove('err'); el.foot.textContent = T(WB.input && WB.input.device && WB.input.device() === 'pad' ? 'door.foot.pad' : 'door.foot'); // [door]
  renderKeepers(); renderDaily(); syncSeg(el.part); syncSeg(el.sky); syncSeg(el.sort); render(); showStatus(L() ? L().status : null);
  el.card.classList.toggle('sel-first', !(L() && L().list().some((e) => e.kind === 'file')));
  step = 1; el.card.dataset.step = '1';
  if (L()) L().ready().then(() => { if (open) { renderDaily(); render(); el.card.classList.toggle('sel-first', !L().list().some((e) => e.kind === 'file')); } });
  const b = el.list.querySelector('.piece.on') || el.start; b.focus({ preventScroll: true });
}
function close() { if (!open) return; open = false; if (U() && U().levelStop) U().levelStop(); el.card.hidden = true; holdEnd(); flush(); }
function start() {
  if (!pick) return;
  const e = L().find(pick);
  if (e && e.kind === 'file' && !e.audio) { el.msg.textContent = T('lib.err.missing', e.title); el.msg.classList.add('err'); el.file.click(); return; }
  ui('ui.pick');
  const o = { track: pick, keeper: opt.keeper, gate: opt.gate, difficulty: opt.difficulty, sky: opt.sky };
  if (opt.part >= 0) o.practice = opt.part; else { if (opt.twist) o.twist = opt.twist; if (opt.daily) o.daily = opt.daily; } // [door]
  L().prefs({ track: pick, keeper: opt.keeper, difficulty: opt.wish, sky: opt.sky });
  lastSet(pick);
  cb.start(o);
}

// ------------------------------------------------------------------ at a gate: hold 凝 → a ring fills round the aim point
let ring = null, ringFg = null, ringCap = null, held = 0, ringShown = false;
const RING_C = 2 * Math.PI * 26;
function hold(sim, dt) {
  const G = WB.game, I = WB.input, S = WB.sim, W = WB.world;
  let near = false;
  if (G && G.state && G.state() === 'playing' && sim && sim.phase === 'explore' && !sim.talk && I && I.focusHeld && I.focusHeld() && !(G.held && G.held().length)) {
    const p = sim.p.pos;
    for (const q of W.gates) {
      if (S.gateReady && !S.gateReady(q)) continue;
      const d = Math.hypot(p.x - q.arena.x, p.z - q.arena.z);
      if (d > q.trigger && d < q.trigger + 45 && Math.abs(p.y - q.arena.y) < 90) { near = true; break; }
    }
  }
  held = near ? held + dt : 0;
  const show = near && held > 0.15;
  if (show && !ring) {
    ring = s$('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' }, 'atl-holdring');
    const bg = s$('circle', { cx: 32, cy: 32, r: 26 }, 'bg');
    ringFg = s$('circle', { cx: 32, cy: 32, r: 26, 'stroke-dasharray': RING_C.toFixed(1) }, 'fg');
    ring.append(bg, ringFg);
    ringCap = h('p', 'atl-holdcap', T('select.hold'));
    const st = document.getElementById('stage') || document.body; st.append(ring, ringCap);
  }
  if (ring && show !== ringShown) { ringShown = show; ring.style.display = show ? '' : 'none'; ringCap.style.display = show ? '' : 'none'; }
  if (show) ringFg.setAttribute('stroke-dashoffset', (RING_C * (1 - Math.min(1, held / 1.3))).toFixed(1));
}

// ------------------------------------------------------------------ result: one scroll for every duel (WB.result)
function result(r, on) { if (WB.result && WB.result.show) return WB.result.show(r, on); }

// ------------------------------------------------------------------ latency calibration (16 taps against a click)
function calibrate(o) {
  const A = WB.audio; if (!A || !A.init()) { if (o && o.cancel) o.cancel(); return false; }
  const ctx = A.context(), chart = WB.chart.metronome(100, 24, { id: 'calibration', title: T('calib.title') });
  cal = { o: o || {}, chart, errs: [], n: 0, raf: 0, startT: chart.beats[4] - 0.3, endT: chart.beats[21] + 0.4, prev: A.offset() };
  A.play({ id: 'calibration', title: chart.title, kind: 'builtin', chart, source: L().clickBuffer(chart, ctx) }, { at: 0, fade: 0.15 });
  cb.show('calib');
  for (const d of el.dots.children) d.classList.remove('on', 'hit');
  el.tapCount.textContent = T('calib.count', 0); el.tapMsg.textContent = A.enabled() ? '' : T('calib.needsound');
  el.tap.focus({ preventScroll: true });
  const loop = () => {
    if (!cal) return;
    const t = A.time(), a = WB.chart.at(chart, t, {});
    [...el.dots.children].forEach((d, i) => d.classList.toggle('on', a.i === i && a.ph < 0.35));
    if (t > cal.endT || cal.n >= 16) { endCalib(true); return; }
    cal.raf = requestAnimationFrame(loop);
  };
  cal.raf = requestAnimationFrame(loop);
  return true;
}
function tapAt(ms) {
  if (!cal) return;
  const A = WB.audio, raw = A.songTimeOf(ms) + A.offset() / 1000;  // heard time without the current calibration
  if (raw < cal.startT || cal.n >= 16) return;
  const e = WB.chart.error(cal.chart, raw);
  cal.errs.push(e); cal.n++;
  const i = WB.chart.at(cal.chart, raw - e + 0.001, {}).i;
  const d = el.dots.children[i]; if (d) d.classList.add('hit');
  el.tapCount.textContent = T('calib.count', cal.n);
}
function endCalib(ok) {
  if (!cal) return;
  const c = cal; cal = null; cancelAnimationFrame(c.raf);
  if (WB.audio) WB.audio.stop(0.2);
  if (ok && c.errs.length >= 8) {
    const s = c.errs.slice().sort((a, b) => a - b), m = s.length & 1 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
    const ms = Math.round(m * 1000);
    el.tapMsg.textContent = T('calib.done', ms);
    el.calib.hidden = true;
    if (c.o.done) c.o.done(ms);
  } else {
    if (ok) el.tapMsg.textContent = T('calib.fail');
    el.calib.hidden = true;
    if (c.o.cancel) c.o.cancel(ok ? 'few' : 'cancel');
  }
}

function init(o) { cb = o; build(); }
WB.select = { init, open: openCard, close, isOpen: () => open, heard, menu, result, calibrate, calibrating: () => !!cal, busy: () => !!running || !!(L() && L().status && L().status.busy), render: () => open && render(), hold,
  add, flush, picture, slips: () => slips.map((s) => ({ name: s.name, stage: stageOf(s.stage), progress: s.progress, state: s.state, error: s.error, id: s.id })) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
