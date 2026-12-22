/* WB.road — the journal's pages of the journey (owner: guide; docs/api/atlas.md): 路 one folded strip of six panels with the places as paper
   cut-outs, where she stands, 捎话 (who gave what to whom), a few totals; 衣 the papers of her cape as swatches and the traveller in the one
   she wears; 二十四番花信 for the page of the bells. The rules are WB.quest (src/sim/quest.js); nothing here changes one, a pin or a coat goes through it.
   A: page(sim, ro, store) · coat(sim, ro) · winds(sim, ro) → element (ro: from the title, look only) · swatch(paperId, px, {blank}) → svg ·
      css(c) (a paper's colour → #rrggbb) · canPin() · pinStation(sim, id) */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a), Q = () => WB.quest, W = () => WB.world;
const has = (k) => T(k) !== k;
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn('road', e); return d; } };
const sound = (n) => { if (WB.ui && WB.ui.sound) WB.ui.sound(n); };
const cn = (n) => (WB.atlas && WB.atlas.cn ? WB.atlas.cn(n) : String(n));
const whoOf = (npc) => { const n = npc && W().get('npc', npc); return n ? n.who : String(npc || '').split('.').pop(); };
const nameOf = (who) => (has('npc.' + who + '.name') ? T('npc.' + who + '.name') : WB.cast && WB.cast.name ? WB.cast.name(who) || who : who);

// ================================================================== the papers: a small sheet, its print, one corner turned
const css = (c) => { if (typeof c === 'string') { if (c[0] === '#') return c; const S = WB.colour && (WB.colour.STAGE || {})[c] || WB.colour && (WB.colour.MADE || {})[c]; return Array.isArray(S) ? css(S) : '#d8cbb2'; } return Array.isArray(c) && WB.colour ? WB.colour.hex(c) : '#d8cbb2'; };
const p = (d, f) => '<path d="' + d + '" fill="' + f + '"/>', ln = (d, c, w) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + (w || 3) + '" stroke-linecap="round" stroke-linejoin="round"/>';
const dot = (x, y, r, f) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>';
const ring = (n, fn) => { let o = ''; for (let i = 0; i < n; i++) o += '<g transform="rotate(' + (i * 360 / n) + ')">' + fn(i) + '</g>'; return o; };
/** one print, about 34 units across, around 0,0 · a the ink, b the second ink */
const PRINT = {
  own: (a, b) => p('M-12 6C-11-7-6-13 0-13S11-7 12 6L15 10H-15Z', a) + p('M-3 11h6v9l-3-3-3 3Z', b),
  leaf: (a, b) => p('M0-16 4-7 13-10 9-1 16 4 6 6 2 15 0 9-2 15-6 6-16 4-9-1-13-10-4-7Z', a) + ln('M0 8V-6M-5 1 0-1 5 1', b, 1.6),
  twig: (a, b) => ln('M-14 12C-6 6 2-2 13-13M-4 4-13-2M3-3 13 3', a, 3.2) + dot(-14, -3, 3.4, b) + dot(14, 4, 3.4, b) + dot(14, -14, 3, b),
  frost: (a, b) => ring(6, () => ln('M0-3V-16M-4.5-12 0-8 4.5-12', a, 2.4)) + dot(0, 0, 2.6, b),
  card: (a, b) => p('M-13-9 11-11 13 9-11 11Z', a) + ln('M-8-4 7-5M-7 0 8-1', b, 1.8) + p('M4 3 9 2.6 9.4 7 4.4 7.4Z', b),
  drug: (a, b) => p('M-8-2C-13-16-7-19-4-6-3-19 4-18 2-5 9-3 10 8 1 11-8 12-12 4-8-2Z', a) + dot(3, 1, 1.7, b) + ln('M12-10 8 13', b, 3.4),
  flower: (a, b) => ring(4, () => p('M0-2C-7-6-5-15 0-15S7-6 0-2Z', a)) + dot(0, 0, 3.2, b),
  arrow: (a, b) => ln('M-13 13 13-13', a, 3) + p('M-15 15-15 7-7 0-7 7 0 7-7 15Z', b),
  xianyue: (a, b) => p('M-7-10H7L11 0 7 10H-7L-11 0Z', a) + p('M-5-14H5V-10H-5ZM-4 10H4V14H-4Z', b) + ln('M-3-9-5 0-3 9M3-9 5 0 3 9', b, 1.4),
  fengbo: (a, b) => ln('M-15 6C-4 12 12 8 12-3 12-13-2-14-4-5-5 1 4 4 6-1', a, 3.2) + ln('M-13 13C-4 17 6 16 12 12', b, 2.4),
  shangui: (a, b) => p('M0-15C8-11 8-3 0 1-8-3-8-11 0-15Z', a) + p('M-2 2C-6-4-14-3-16 4-10 9-4 8-2 2Z', a) + p('M2 2C6-4 14-3 16 4 10 9 4 8 2 2Z', a) + ln('M0 1C1 8 4 12 9 14', b, 2.2),
  zhinu: (a, b) => ln('M-15 7C-16-3-7-6-4 0-3-12 12-12 10-1 17-2 17 8 11 8H-6', a, 3) + ln('M-1 2C2-2 7 0 5 4', b, 2.2),
  huxian: (a, b) => p('M0-17C2-9 13-5 9 6 7 14-7 14-9 6-12-3-3-6 0-17Z', a) + p('M0-3C1 1 5 3 3 7 1 10-4 9-4 5-5 2-1 1 0-3Z', b),
  qingnu: (a, b) => ring(6, () => p('M0-2-4-9 0-16 4-9Z', a)) + ring(6, () => '<g transform="rotate(30)">' + p('M-1.4-4H1.4V-10H-1.4Z', b) + '</g>'),
  houyi: (a, b) => dot(0, 0, 7.5, a) + ring(8, () => p('M-2.6-10 0-16 2.6-10Z', b)),
  all: (a, b) => ring(5, (i) => p('M0-1C-8-5-7-15 0-13 7-15 8-5 0-1Z', i % 2 ? b : a)) + dot(0, 0, 2.8, '#fff6dc'),
};
/** prints that take the whole sheet (100 × 100) */
const SHEET = {
  rope: (a, b) => { let o = ''; for (let i = -1; i < 7; i++) o += ln('M' + (i * 20 - 10) + ' 104 ' + (i * 20 + 50) + ' -4', a, 4.4) + ln('M' + (i * 20 - 10) + ' -4 ' + (i * 20 + 50) + ' 104', b, 2.4); return o; },
  thread: (a, b) => ln('M-4 74C18 40 34 96 50 60S74 18 58 26 66 72 104 30', a, 5) + dot(58, 26, 4.4, b),
  pearl: (a, b) => dot(50, 34, 15, a) + ln('M18 62C28 56 40 56 50 62S72 68 82 62M8 76C22 70 36 70 50 76S78 82 92 76M26 90C34 86 42 86 50 90S66 94 74 90', b, 3.4),
  tiye: (a, b) => ln('M-4 24C16 14 34 34 54 24S88 14 104 24M-4 50C16 40 34 60 54 50S88 40 104 50M-4 76C16 66 34 86 54 76S88 66 104 76', b, 3.4) + '<g transform="translate(34 47) rotate(24) scale(.92)">' + PRINT.leaf(a, '#fff3dd') + '</g><g transform="translate(74 75) rotate(-30) scale(.62)">' + PRINT.leaf(a, '#fff3dd') + '</g>',
  jingwei: (a, b) => ln('M-4 70C8 58 18 58 25 70 33 58 43 58 50 70 58 58 68 58 75 70 83 58 93 58 104 70M-4 88C8 76 18 76 25 88 33 76 43 76 50 88 58 76 68 76 75 88 83 76 93 76 104 88', b, 4) + p('M24 26 36 20 44 30 38 40 25 38Z', a) + p('M62 40 71 33 80 40 76 50 64 50Z', a) + p('M66 12 74 10 78 18 70 22Z', a),
  change: (a, b) => { let o = ''; const moon = (x, y, k) => dot(x, y, 12, a) + (k ? dot(x + k, y - 1, 11.6, 'BASE') : ''); [[24, 26, 6], [58, 22, 0], [80, 50, -6], [50, 56, 9], [22, 66, 0], [62, 84, -9]].forEach((q) => { o += moon(...q); }); return o + dot(36, 44, 2.2, b) + dot(72, 32, 2.2, b) + dot(38, 86, 2.2, b); },
};
const AT = [[25, 25, -12], [75, 27, 10], [50, 51, -4], [24, 77, 14], [77, 77, -10]];
const dyes = (id) => { const P = Q() && Q().PAPERS && Q().PAPERS.find((x) => x.id === id), c = P && P.c || [[0.95, 0.024, 88], [0.61, 0.2, 31], [0.44, 0.125, 264]]; return [css(c[0]), css(c[1]), css(c[2] || c[1])]; };
function swatch(id, px, o) {
  const [base, a, b] = dyes(id), blank = o && o.blank; let art = '';
  if (!blank) { if (SHEET[id]) art = SHEET[id](a, b).replace(/BASE/g, base); else { const f = PRINT[id] || PRINT.own; for (const [x, y, r] of AT) art += '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(.92)">' + f(a, b) + '</g>'; } }
  const s = document.createElement('span'), cut = 'M4 6 96 3 97 72 74 97 3 95Z';
  s.innerHTML = '<svg class="sw' + (blank ? ' blank' : '') + '" viewBox="-3 -3 106 106" width="' + px + '" height="' + px + '" aria-hidden="true">' + (blank
    ? '<path d="' + cut + '" class="sw-none"/><path d="M97 72 74 97 77 74Z" class="sw-none"/>'
    : '<path d="' + cut + '" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><svg x="3" y="3" width="94" height="94" viewBox="3 3 94 94"><path d="' + cut + '" fill="' + base + '"/>' + art + '<path d="M4 6 96 3 4 95Z" fill="#fff" opacity=".10"/><path d="M97 72 74 97 97 97Z" fill="#fffdf4"/></svg><path d="M97 72 74 97 76 74Z" fill="' + a + '" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>') + '</svg>';
  return s.firstChild;
}

// ================================================================== 路
const canPin = (ro) => !ro && !!(Q() && Q().pin);
const samePin = (sim, k) => { const a = sim.quest && sim.quest.pin; return !!(a && k && a.kind === k.kind && a.id === k.id); };
/** What the red thread is tied to when she picks a station: its keeper's gate once she has been there and only the keeper is left, else the place. */
function stationPin(sim, id) {
  const S = Q().STATION(id); if (!S) return null;
  if (S.gate && sim.seen && sim.seen.has(id) && S.steps.every((s) => s.kind === 'duel' || safe(() => s.done(sim), true))) return { kind: 'gate', id: S.gate };
  return { kind: 'place', id: id === 'fair' ? 'lanterns.town' : id };
}
function pinStation(sim, id) { return togglePin(sim, stationPin(sim, id)); }
function togglePin(sim, k) {
  if (!Q() || !Q().pin || !sim || !sim.quest || !k) return false;
  const off = samePin(sim, k), ok = safe(() => Q().pin(sim, off ? null : k), false) !== false; sound(off || !ok ? 'ui.move' : 'ui.seal'); return ok && !off;
}
const walked = (sim, S) => S.steps.length > 0 && S.steps.every((s) => safe(() => s.done(sim), false));
const stName = (id) => (id === 'home' ? T('act.wedge.t') : id === 'fair' ? T('act.coda.t') : WB.text.name((W().get('region', id) || { name: id }).name));
function refresh(box, sim, ro, store) { const n = page(sim, ro, store), y = box.parentNode ? box.parentNode.scrollTop : 0, f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pin : ''; box.replaceWith(n); if (n.parentNode) n.parentNode.scrollTop = y; if (f) { const b = n.querySelector('[data-pin="' + f + '"]'); if (b) b.focus({ preventScroll: true }); } }

function page(sim, ro, store) {
  const A = Q(), box = h('div', 'rd'), q = sim && sim.quest;
  if (!A || !q) { box.appendChild(h('p', 'atl-empty', T('quest.home.rise'))); return box; }
  const cur = safe(() => A.current(sim), null), pin = q.pin, curSt = cur ? String(cur.id).split('.')[0] : '', live = canPin(ro);
  const again = () => refresh(box, sim, ro, store);
  // the strip
  const strip = h('div', 'rd-strip'); strip.setAttribute('role', 'list');
  A.ACTS.forEach((a, i) => {
    const done = a.stations.every((id) => walked(sim, A.STATION(id))), now = a.stations.includes(curSt);
    const pn = h('section', 'rd-p' + (i % 2 ? ' b' : '') + (done ? ' done' : '') + (now ? ' now' : '')); pn.setAttribute('role', 'listitem');
    const hd = h('div', 'rd-h'); hd.append(h('small', '', T('act.' + a.id)), h('b', '', T('act.' + a.id + '.t'))); pn.appendChild(hd);
    for (const id of a.stations) {
      const S = A.STATION(id), full = walked(sim, S), been = full || id === 'home' || !!(sim.seen && sim.seen.has(id)), on = id === curSt, k = live ? stationPin(sim, id) : null, tied = samePin(sim, k);
      const b = h(live ? 'button' : 'div', 'rd-s' + (been ? ' been' : '') + (on ? ' on' : '') + (tied ? ' tied' : '')); if (live) { b.type = 'button'; b.dataset.pin = 'st-' + id; b.setAttribute('aria-pressed', String(tied)); b.onclick = () => { togglePin(sim, k); again(); }; }
      const pic = h('i', 'rd-pic'); if (WB.flower) pic.appendChild(WB.flower.station(id, 56, { blank: !been })); if (full && WB.ui) { const s = WB.ui.seal(T('quest.seal.done'), { size: 20, tone: 'zhu' }); s.classList.add('rd-ok'); pic.appendChild(s); }
      const label = on ? T('road.here') : full ? T('road.walked') : been ? '' : T('road.ahead'); b.setAttribute('aria-label', stName(id) + (label ? '，' + label : '') + (tied ? '，' + T('road.pinned') : ''));
      b.append(pic, h('span', 'rd-n', stName(id))); if (on || tied) b.appendChild(h('small', 'rd-w', on ? T('road.here') : T('quest.pin'))); if (tied) b.appendChild(knot());
      pn.appendChild(b);
    }
    strip.appendChild(pn);
  });
  box.appendChild(strip);
  // where she stands
  const now = h('section', 'rd-now'), tx = h('div', 'rd-nowt'); const pl = WB.questUi ? WB.questUi.place(sim) : {};
  tx.appendChild(h('small', '', T('road.now') + (pl.act ? ' · ' + pl.act + ' ' + pl.title : '')));
  const c = cur && cur.count ? safe(() => cur.count(sim), null) : null; const l = h('p', '', cur ? T(cur.text) : T('road.free')); if (c && c[1] > 1) l.appendChild(h('i', 'rd-c', T('quest.count', c[0], c[1]))); tx.appendChild(l);
  if (cur && cur.aside && !(cur.aside.done && safe(() => cur.aside.done(sim), false))) { const w = whoOf(cur.aside.npc), as = h('div', 'rd-as'); if (WB.figure && WB.figure.has(w)) as.appendChild(WB.figure.person(w, { w: 40, h: 44 })); as.appendChild(h('span', '', T(cur.aside.text))); tx.appendChild(as); }
  now.appendChild(tx);
  if (pin && live) { const t = { x: 0, y: 0, z: 0, kind: '', id: '', name: '', r: 0 }; safe(() => A.target(sim, t)); const u = h('div', 'rd-pinned'); u.append(knot(), h('span', '', T('quest.pinned', t.name || ''))); const b = h('button', 'atl-btn', T('road.unpin')); b.type = 'button'; b.dataset.pin = 'none'; b.onclick = () => { safe(() => A.pin(sim, null)); sound('ui.move'); again(); }; u.appendChild(b); now.appendChild(u); }
  box.appendChild(now);
  // 捎话
  const hd = h('div', 'rd-hd'); hd.appendChild(h('h3', 'atl-rhead', T('quest.page.errands'))); if (live) hd.appendChild(h('small', 'rd-hint', T('road.hint'))); box.appendChild(hd);
  const open = safe(() => A.available(sim), []) || [], list = A.ERRANDS.filter((e) => q.err[e.id] || q.flags.has('new.' + e.id) || open.includes(e.id)); // what she has heard of
  const rank = (e) => (q.err[e.id] === 1 ? 0 : q.err[e.id] === 2 ? 2 : 1); list.sort((a, b) => rank(a) - rank(b)); // in her hands, still to fetch, delivered
  if (!list.length) box.appendChild(h('p', 'atl-empty', T('quest.page.errands.none')));
  const rows = h('div', 'rd-errs');
  for (const e of list) {
    const st = q.err[e.id] === 2 ? 'done' : q.err[e.id] === 1 ? 'carry' : 'ask', from = whoOf(e.from), tos = (Array.isArray(e.to) ? e.to : [e.to]).map(whoOf), got = (q.got && Array.isArray(q.got[e.id]) ? q.got[e.id] : []).map(whoOf);
    const row = h('article', 'rd-e ' + st), who = h('div', 'rd-who'), known = (w) => !!(sim.seen && sim.seen.has('keeper:' + w)) || st !== 'ask' || w === from || w === 'xianyue';
    const face = (w, dim) => { const f = h('i', dim ? 'dim' : ''); if (WB.figure && WB.figure.has(w)) f.appendChild(WB.figure.person(w, { w: tos.length > 1 && w !== from ? 38 : 50, h: tos.length > 1 && w !== from ? 44 : 58, shadow: !known(w), label: known(w) ? nameOf(w) : '' })); return f; };
    who.append(face(from), h('span', 'rd-arr', '→')); for (const w of tos) who.appendChild(face(w, tos.length > 1 && got.includes(w)));
    const t = h('div', 'rd-et'), hd = h('div', 'rd-eh'); hd.append(h('b', '', T('errand.' + e.id)), h('small', 'rd-st', T('road.err.' + st))); t.append(hd, h('p', '', T(st === 'carry' && e.id === 'pearl' && q.got.pearl ? 'errand.pearl.s2' : 'errand.' + e.id + '.s')));
    row.append(who, t);
    if (st !== 'done' && live) { const k = { kind: 'errand', id: e.id }, tied = samePin(sim, k), b = h('button', 'atl-btn' + (tied ? ' on' : ''), T(tied ? 'road.unpin' : 'road.pin')); b.type = 'button'; b.dataset.pin = 'er-' + e.id; b.setAttribute('aria-pressed', String(tied)); b.onclick = () => { togglePin(sim, k); again(); }; row.appendChild(b); }
    else if (st === 'done' && WB.ui) { const s = WB.ui.seal('达', { size: 30, tone: 'jin' }); s.classList.add('rd-dn'); row.appendChild(s); }
    rows.appendChild(row);
  }
  if (list.length) box.appendChild(rows);
  if (list.length && list.length < A.ERRANDS.length) box.appendChild(h('p', 'atl-count', T('road.err.unknown', cn(A.ERRANDS.length - list.length))));
  // totals
  const tot = h('p', 'rd-tot'), won = sim.won ? sim.won.size : 0, sent = Object.keys(q.err).filter((k) => q.err[k] === 2).length;
  for (const [k, a, b] of [['bells', sim.visited ? sim.visited.size : 0, W().bells.length], ['keepers', won, W().gates.length], ['words', sent, A.ERRANDS.length], ['papers', q.papers ? q.papers.size : 1, A.PAPERS.length]]) tot.appendChild(h('span', '', T('road.' + k, a, b)));
  box.appendChild(tot);
  if (store && store.ended && store.ended.curtain && WB.ending) { const b = h('button', 'atl-btn', T('curtain.again')); b.type = 'button'; b.onclick = () => { if (WB.journal) WB.journal.close(); WB.ending.play('curtain', { replay: true }); }; const r = h('div', 'atl-again'); r.appendChild(b); box.appendChild(r); }
  return box;
}
function knot() { const s = document.createElement('span'); s.innerHTML = '<svg class="rd-knot" viewBox="-12 -9 24 20" width="22" height="18" aria-hidden="true"><path d="M-1-1C-5-8-11-7-10-2-10 3-5 3-1 0M1-1C5-8 11-7 10-2 10 3 5 3 1 0M-1 1-6 9M1 1 6 9" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M-1-1C-5-8-11-7-10-2-10 3-5 3-1 0M1-1C5-8 11-7 10-2 10 3 5 3 1 0M-1 1-6 9M1 1 6 9" fill="none" stroke="#d8412c" stroke-width="2.6" stroke-linecap="round"/><circle r="2.6" fill="#d8412c"/></svg>'; return s.firstChild; }

// ================================================================== 衣
function fromOf(P, sim) {
  const [k, id] = String(P.src || '').split(':'), met = (w) => !!(sim.seen && sim.seen.has('keeper:' + w)) || (sim.won && WB.world.gates.some((g) => g.boss === w && sim.won.has(g.id)));
  if (k === 'errand') { const e = Q().ERRANDS.find((x) => x.id === id), known = sim.quest.err[id] || (e && met(whoOf(e.from))); return known ? T('paper.from.errand', T('errand.' + id)) : ''; }
  if (k === 'asks') return met(id) ? T('paper.from.asks', nameOf(id)) : '';
  return has('paper.from.' + k) ? T('paper.from.' + k) : '';
}
function coat(sim, ro) {
  const A = Q(), box = h('div', 'ct'), q = sim && sim.quest; if (!A || !A.PAPERS || !q) { box.appendChild(h('p', 'atl-empty', T('paper.lead'))); return box; }
  box.appendChild(h('p', 'atl-lead', T('paper.lead')));
  const flex = h('div', 'ct-flex'), her = h('div', 'ct-her'), pic = h('div', 'ct-pic'), nm = h('b', 'ct-name'), src = h('small', 'ct-src'); her.append(pic, nm, src);
  const grid = h('div', 'ct-grid'); grid.setAttribute('role', 'listbox'); grid.setAttribute('aria-label', T('paper.title'));
  const own = (id) => !!(q.papers && q.papers.has(id)) || id === 'own';
  let shown = '';
  const show = (id) => { if (shown === id) return; shown = id; const o = own(id), P = A.PAPERS.find((x) => x.id === id); pic.textContent = ''; pic.appendChild(WB.figure.person('traveller', { w: 190, h: 250, crop: 'full', coat: o ? dyes(id) : null, paper: o ? id : 'own', shadow: o ? '' : '#d9d0e2', view: 'back' }));
    nm.textContent = o ? T('paper.' + id) : T('paper.unknown'); src.textContent = q.wear === id ? T('paper.worn') : P ? fromOf(P, sim) : ''; };
  const mark = () => { for (const b of grid.children) { const w = b.dataset.id === q.wear; b.classList.toggle('worn', w); b.setAttribute('aria-selected', String(w)); } };
  for (const P of A.PAPERS) {
    const o = own(P.id), b = h('button', 'ct-s' + (o ? '' : ' none')); b.type = 'button'; b.dataset.id = P.id; b.setAttribute('role', 'option'); b.append(swatch(P.id, 66, { blank: !o }), h('span', '', o ? T('paper.' + P.id) : '·')); b.setAttribute('aria-label', o ? T('paper.' + P.id) : T('paper.unknown') + ' ' + fromOf(P, sim));
    b.onmouseenter = b.onfocus = () => show(P.id);
    b.onclick = () => { show(P.id); if (!o || ro) return; if (q.wear !== P.id) { safe(() => A.wear(sim, P.id)); sound('ui.fold'); } mark(); src.textContent = T('paper.worn'); };
    grid.appendChild(b);
  }
  flex.append(her, grid); box.appendChild(flex); mark(); show(q.wear || 'own');
  grid.onmouseleave = () => show(q.wear || 'own');
  const left = A.PAPERS.filter((P) => !own(P.id)).length; if (left) box.appendChild(h('p', 'atl-count', T('coat.left', cn(left))));
  return box;
}

// ================================================================== 二十四番花信 (the head of the page of the bells)
function winds(sim) {
  const q = sim && sim.quest, box = h('section', 'wd'); if (!WB.flower) return box;
  const came = q && Array.isArray(q.flowers) ? q.flowers : sim && sim.visited ? [...sim.visited] : [];
  box.append(h('h3', 'atl-rhead', T('winds.title')), h('p', 'atl-lead', T('winds.lead')));
  const grid = h('div', 'wd-grid'), say = h('p', 'wd-say'); say.setAttribute('aria-live', 'polite');
  const tell = (n) => { const id = came[n - 1]; say.textContent = ''; const num = WB.questUi ? WB.questUi.num(n) : n; if (!id) { say.append(h('b', '', T('winds.n', num)), h('span', '', T('winds.none'))); return; }
    const b = W().get('bell', id); say.append(h('b', '', T('flower.' + n)), h('span', '', T('flower.' + n + '.d')), h('small', '', T('winds.by', b ? WB.text.name(WB.atlas && WB.atlas.bellName ? WB.atlas.bellName(b) : b.name) : ''))); };
  for (let n = 1; n <= 24; n++) {
    const on = n <= came.length, b = h('button', 'wd-f' + (on ? ' on' : '')); b.type = 'button'; b.append(WB.flower(n, 50, { blank: !on }), h('span', '', on ? T('flower.' + n) : String(n)));
    b.setAttribute('aria-label', on ? T('flower.' + n) + '，' + T('flower.' + n + '.d') : T('winds.n', n) + '，' + T('winds.none')); b.onclick = b.onmouseenter = b.onfocus = () => { tell(n); for (const c of grid.children) c.classList.toggle('sel', c === b); }; grid.appendChild(b);
  }
  box.append(grid, say); tell(Math.max(1, came.length)); return box;
}

WB.road = { page, coat, winds, swatch, css, dyes, canPin, pinStation, togglePin, stationPin, samePin, knot, stName, whoOf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
