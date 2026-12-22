/* WB.folds — 折谱 on paper: the journal's sixth slip, the little figure of the fold she carries (HUD, touch button), the slip that says
   what changed. The rules are WB.arts (src/sim/arts.js); nothing here changes one.
     page(sim, ro) → element for the journal (ro: from the title, look only) · icon(id, px, cls) → svg of a fold · crane(sim, px) ·
     tick(sim) (WB.hud, every frame: cheap) · onEvent(e, sim) (WB.game: art: fold.new: fold.up: fold.wear:) · change(sim, dir) (Q, the touch button)
   The sheet: a square with the creases of a crane, 32 facets; a facet is dyed when the crossing it belongs to is folded. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a), NS = 'http://www.w3.org/2000/svg';
const A = () => WB.arts;
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
const s = (tag, at, up) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (up) up.appendChild(e); return e; };
const sound = (n) => { if (WB.ui && WB.ui.sound) WB.ui.sound(n); };
/** The dyes of the four corners: [light side, deep side, ink on it]. 掠 aqua · 拍 vermilion · 凝 violet · 环 gold */
const DYE = [['#5cc3c0', '#2f9a9c', '#0e5257'], ['#f28b72', '#db5f4c', '#7c1f1a'], ['#a58fdb', '#7d68bd', '#3a2b73'], ['#f7c35a', '#e39e2f', '#6d4206']];
const WHITE = ['#fffdf4', '#ece7dc'];

// ================================================================== the figures: facets [paper, tone, points…] in a square of 100 (y down)
// papers: a, b = the two sides of its sheet · w white · k ink · tone 0 (light) … 3 (deep)
const mix = (c, t) => { const n = parseInt(c.slice(1), 16), f = [1.06, 1, 0.88, 0.76][t], q = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${q(n >> 16)},${q((n >> 8) & 255)},${q(n & 255)})`; };
const rot = (pts, a, cx = 50, cy = 50) => { const c = Math.cos(a), n = Math.sin(a), o = []; for (let i = 0; i < pts.length; i += 2) o.push(cx + pts[i] * c - pts[i + 1] * n, cy + pts[i] * n + pts[i + 1] * c); return o; };
const poly = (cx, cy, r, n, a0 = 0) => { const o = []; for (let i = 0; i < n; i++) o.push(cx + Math.cos(a0 + i / n * 2 * Math.PI) * r, cy + Math.sin(a0 + i / n * 2 * Math.PI) * r); return o; };
const PAPER = { bell: ['#e6a02e', '#fff1c9'], lamp: ['#ee6f55', '#ffd87a'], wheel: ['#57b6c9', '#f6b64c'], leopard: ['#ee9a3d', '#5a3a2c'], letter: ['#d9546a', '#ffe3d2'], magpie: ['#35509e', '#8fd0e6'], double: ['#f7efe0', '#d95a4c'],
  pebble: ['#4f9fd0', '#f0b04a'], snow: ['#a9d9ee', '#6f9fd4'], arrow: ['#d9543f', '#f3b543'], moon: ['#fbe6a4', '#d8b765'], swallow: ['#3f6fae', '#f2f4ff'] };
const SHAPE = {
  bell() { return [['a', 3, 50, 8, 41, 16, 50, 23], ['a', 1, 50, 8, 59, 16, 50, 23], ['a', 2, 50, 20, 31, 32, 23, 74, 50, 80], ['a', 0, 50, 20, 69, 32, 77, 74, 50, 80], ['b', 2, 23, 74, 13, 85, 50, 92, 50, 80], ['b', 0, 77, 74, 87, 85, 50, 92, 50, 80], ['a', 3, 43, 91, 57, 91, 50, 99]]; },
  lamp() { const F = [['b', 2, 39, 11, 61, 11, 65, 20, 35, 20]]; for (let i = 0; i < 5; i++) { const t = (k) => 35 + 6 * k, m = (k) => 14 + 14.4 * k, q = [1, 0, 1, 2, 3][i]; F.push(['a', q, t(i), 20, t(i + 1), 20, m(i + 1), 48, m(i), 48], ['a', Math.min(3, q + 1), m(i), 48, m(i + 1), 48, t(i + 1), 76, t(i), 76]); } F.push(['b', 2, 35, 76, 65, 76, 61, 84, 39, 84], ['b', 1, 46, 84, 54, 84, 53, 98, 47, 98]); return F; },
  wheel() { const F = [['b', 3, 48.5, 50, 51.5, 50, 52, 99, 48, 99]]; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; F.push(['a', k % 2, ...rot([0, 0, -3, -43, 31, -31], a)], ['b', k % 2 + 1, ...rot([0, 0, 31, -31, 21, -5], a)]); } F.push(['b', 0, ...poly(50, 50, 6, 8, 0.39)]); return F; },
  leopard() { return [['a', 3, 14, 56, 28, 45, 9, 37, 3, 17, 9, 16, 15, 33], ['a', 3, 66, 62, 80, 58, 84, 82, 77, 82], ['a', 3, 24, 60, 36, 64, 33, 86, 26, 88], ['a', 0, 56, 41, 66, 62, 34, 65, 28, 45], ['a', 1, 28, 45, 34, 65, 21, 75, 13, 57], ['a', 1, 72, 43, 84, 48, 66, 62, 56, 41], ['a', 2, 21, 75, 34, 65, 27, 84, 9, 95, 7, 90], ['a', 2, 66, 62, 84, 48, 96, 66, 90, 70, 79, 60], ['a', 0, 77, 29, 94, 38, 84, 49, 71, 44], ['a', 2, 75, 32, 73, 20, 83, 30], ['b', 1, 90, 36, 96, 39, 90, 42],
    ...[[42, 50], [53, 53], [35, 56], [61, 48], [47, 59]].map(([x, y]) => ['b', 1, x - 3, y, x, y - 2.6, x + 3, y, x, y + 2.6]), ['b', 1, 80, 36, 83, 35, 82, 38]]; },
  letter() { const F = [], band = (cx, p, order) => { const R = 34, r = 19, O = [[cx, 50 - R], [cx + R, 50], [cx, 50 + R], [cx - R, 50]], N = [[cx, 50 - r], [cx + r, 50], [cx, 50 + r], [cx - r, 50]]; for (const k of order) { const j = (k + 1) % 4; F.push([p, [0, 2, 3, 1][k], ...O[k], ...O[j], ...N[j], ...N[k]]); } }; band(34, 'a', [0, 1, 2, 3]); band(66, 'b', [0, 1, 2, 3]); { const cx = 34, R = 34, r = 19; F.push(['a', 0, cx + 7.5, 50 - R + 7.5, cx + R, 50, cx + r, 50, cx, 50 - r]); } return F; },
  magpie() { return [['a', 3, 30, 52, 41, 60, 8, 84, 3, 75], ['a', 2, 30, 52, 3, 75, 10, 63], ['b', 1, 50, 41, 43, 20, 20, 13, 37, 45], ['a', 1, 62, 45, 41, 60, 30, 52, 50, 40], ['w', 0, 62, 45, 53, 60, 41, 60], ['b', 0, 50, 41, 60, 38, 77, 6, 43, 20], ['a', 2, 62, 45, 75, 40, 68, 33, 57, 38], ['k', 0, 75, 40, 88, 42, 72, 45]]; },
  double() { return [['a', 1, 36, 38, 12, 52, 19, 66, 35, 56], ['a', 2, 64, 38, 88, 52, 81, 66, 65, 56], ['a', 1, 50, 30, 36, 38, 28, 90, 50, 90], ['a', 2, 50, 30, 64, 38, 72, 90, 50, 90], ['b', 1, 34, 55, 66, 55, 67.5, 63, 32.5, 63], ['b', 2, 46, 63, 54, 63, 57, 78, 43, 78], ['a', 0, ...poly(50, 19, 11.5, 8, 0.39)], ['b', 1, 44, 21, 48, 21, 46, 23.5], ['b', 1, 52, 21, 56, 21, 54, 23.5]]; },
  pebble() { return [['a', 3, 28, 50, 42, 62, 10, 74, 18, 60], ['a', 2, 38, 48, 29, 21, 9, 18, 25, 46], ['a', 0, 30, 49, 58, 40, 66, 52, 43, 62], ['a', 1, 43, 46, 58, 40, 41, 8, 29, 21], ['w', 1, 58, 52, 66, 52, 43, 62], ['a', 1, 58, 40, 71, 37, 75, 48, 66, 52], ['b', 1, 71, 37, 88, 47, 75, 48], ['b', 0, 84, 55, 95, 62, 84, 68], ['b', 2, 95, 62, 92, 76, 84, 68], ['b', 3, 92, 76, 77, 77, 84, 68], ['b', 1, 77, 77, 73, 64, 84, 68], ['b', 1, 73, 64, 84, 55, 84, 68]]; },
  snow() { const F = []; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; F.push(['b', 0, ...rot([0, -24, 14, -40, 17, -31, 5, -17], a)], ['b', 1, ...rot([0, -24, -14, -40, -17, -31, -5, -17], a)], ['a', 0, ...rot([0, 0, 7, -14, 0, -46], a)], ['a', 2, ...rot([0, 0, -7, -14, 0, -46], a)]); } F.push(['w', 0, ...poly(50, 50, 8, 6, Math.PI / 6)]); return F; },
  arrow() { const F = [['k', 0, 41, 10, 24, 49, 41, 90, 39, 90, 21.5, 49, 39, 10]], P = [[38, 7, 46, 4], [57, 25, 66, 23], [63, 50, 73, 50], [57, 75, 66, 77], [38, 93, 46, 96]]; for (let i = 0; i < 4; i++) F.push(['a', [0, 1, 2, 3][i], ...P[i], P[i + 1][2], P[i + 1][3], P[i + 1][0], P[i + 1][1]]); F.push(['b', 1, 14, 47.5, 82, 47.5, 82, 50, 14, 50], ['b', 3, 14, 50, 82, 50, 82, 52.5, 14, 52.5], ['b', 0, 79, 37, 98, 50, 79, 50], ['b', 2, 79, 50, 98, 50, 79, 63], ['a', 0, 5, 40, 17, 40, 27, 50, 14, 50], ['a', 2, 14, 50, 27, 50, 17, 60, 5, 60]); return F; },
  moon() { const F = [], O = poly(50, 50, 43, 12, 0.26), I = poly(46, 54, 21, 6, 0.26); for (let i = 0; i < 12; i++) { const j = (i + 1) % 12, k = (i >> 1) % 6; F.push(['a', [1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 1, 1][i], O[i * 2], O[i * 2 + 1], O[j * 2], O[j * 2 + 1], I[(i % 2 ? (k + 1) % 6 : k) * 2], I[(i % 2 ? (k + 1) % 6 : k) * 2 + 1]]); if (!(i % 2)) { const m = (k + 1) % 6; F.push(['b', [0, 1, 1, 0, 0, 0][k], O[j * 2], O[j * 2 + 1], I[m * 2], I[m * 2 + 1], I[k * 2], I[k * 2 + 1]]); } } F.push(['a', 0, ...I]); return F; },
  swallow() { return [['a', 3, 34, 54, 44, 62, 6, 88, 18, 70, 2, 70], ['a', 2, 50, 44, 34, 20, 8, 12, 34, 52], ['a', 1, 34, 52, 62, 38, 68, 48, 44, 62], ['b', 0, 68, 48, 56, 60, 44, 62], ['a', 0, 48, 45, 62, 38, 92, 4, 52, 16], ['a', 2, 62, 38, 76, 35, 68, 48], ['k', 0, 76, 35, 88, 38, 74, 41]]; },
};
/** A fold as an svg: a white cut edge, then its facets. o.shadow: only the outline (nobody has taught it yet). */
function icon(id, px, cls, o) {
  const F = (SHAPE[id] || SHAPE.bell)(), C = PAPER[id] || PAPER.bell, v = s('svg', { viewBox: '-5 -5 110 110', width: px, height: px, class: 'fold-ic' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
  const d = (f) => { let q = 'M'; for (let i = 2; i < f.length; i += 2) q += (i > 2 ? 'L' : '') + f[i].toFixed(1) + ' ' + f[i + 1].toFixed(1); return q + 'Z'; }, all = F.map(d).join('');
  if (o && o.shadow) { s('path', { d: all, class: 'fold-none' }, v); return v; }
  s('path', { d: all, class: 'fold-cut' }, v);
  for (const f of F) { const c = f[0] === 'w' ? mix('#fffdf6', f[1]) : f[0] === 'k' ? '#33285a' : mix(C[f[0] === 'a' ? 0 : 1], f[1]); s('path', { d: d(f), fill: c, stroke: c, 'stroke-width': 0.6, 'stroke-linejoin': 'round' }, v); }
  return v;
}
// ================================================================== the crane: it stands up as the corners are folded
// [corner (−1 the body), tone, points…] in 200 × 150; a wing = 掠 · the other = 拍 · neck and head = 凝 · tail = 环
const CRANE = [[1, 1, 98, 84, 74, 72, 60, 6], [1, 2, 98, 84, 60, 6, 96, 40], [3, 1, 62, 92, 84, 78, 14, 34], [3, 3, 62, 92, 14, 34, 70, 100], [-1, 1, 62, 92, 84, 78, 104, 118], [-1, 0, 84, 78, 122, 76, 104, 118], [-1, 2, 122, 76, 140, 92, 104, 118],
  [2, 0, 122, 76, 140, 92, 172, 40], [2, 2, 140, 92, 176, 46, 172, 40], [2, 1, 172, 40, 176, 46, 196, 58], [0, 0, 104, 82, 88, 76, 150, 2], [0, 2, 104, 82, 150, 2, 128, 62], [0, 1, 104, 82, 128, 62, 122, 78]];
function crane(sim, px) {
  const v = s('svg', { viewBox: '0 -6 206 132', width: px, height: Math.round(px * 0.64), class: 'fold-crane', role: 'img' }), L = sim && sim.arts ? sim.arts.learned : new Set(), K = [0, 0, 0, 0], N = [0, 0, 0, 0];
  for (const n of A().TREE) for (const b of n.b) { N[b]++; if (L.has(n.id)) K[b]++; }
  v.setAttribute('aria-label', L.size + ' / ' + A().TREE.length);
  s('path', { d: CRANE.map((f) => 'M' + f.slice(2).join(' ') + 'Z').join(''), class: 'fold-cut' }, v);
  for (const f of CRANE) {
    const b = f[0], k = b < 0 ? L.size / 20 : K[b] / N[b], pts = f.slice(2).join(' '), up = k > 0;
    s('polygon', { points: pts, fill: mix(WHITE[0], f[1]), class: 'cr-paper' }, v);
    if (up) s('polygon', { points: pts, fill: b < 0 ? mix('#f4e3bd', f[1]) : mix(DYE[b][0], f[1]), 'fill-opacity': (0.25 + 0.75 * k).toFixed(2), class: 'cr-dye' }, v);
    s('polygon', { points: pts, class: 'cr-line' + (k >= 1 ? ' done' : up ? ' up' : '') }, v);
  }
  return v;
}

// ================================================================== the sheet
const A1 = 0.2929, B1 = 0.5858, CORNER = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; // 掠 拍 凝 环, clockwise from the upper left
/** 32 facets: per corner, on both sides of its diagonal: [corner, id of the crossing that dyes it, tone, x y x y x y]. */
function facets() {
  const out = [], T0 = A().TREE, own = (b, c) => T0.find((n) => n.b.length === 1 && n.b[0] === b && n.cost === c).id, mid = (b, c, k) => T0.find((n) => n.b.length === 2 && n.cost === k && n.b.includes(b) && n.b.includes(c)).id;
  for (let b = 0; b < 4; b++) for (let e = 0; e < 2; e++) {
    const [cx, cy] = CORNER[b], along = e ? [cx, 0] : [0, cy], c = (b + ([0, 2].includes(b) ? (e ? 3 : 1) : (e ? 1 : 3))) % 4, V = [along[0] * B1, along[1] * B1], E = along, a = [cx * A1, cy * A1], o = [cx * B1, cy * B1], K = [cx, cy];
    out.push([b, own(b, 1), e, 0, 0, ...a, ...V], [b, own(b, 2), 1 - e, ...a, ...o, ...V], [b, own(b, 5), e, ...o, ...K, ...V], [b, mid(b, c, 3), 1 - e, ...V, ...K, ...E]);
  }
  return out;
}
/** Creases: [mountain 1 | valley 0, x y x y, the crossing at its far end]. */
function creases() {
  const out = []; for (let b = 0; b < 4; b++) {
    const [cx, cy] = CORNER[b], n = (k) => A().TREE.find((q) => q.b.length === 1 && q.b[0] === b && q.cost === k).id;
    out.push([1, 0, 0, cx * A1, cy * A1, n(1)], [1, cx * A1, cy * A1, cx * B1, cy * B1, n(2)], [1, cx * B1, cy * B1, cx, cy, n(5)]);
    for (const V of [[0, cy * B1], [cx * B1, 0]]) { const m = A().TREE.find((q) => Math.abs(q.x - V[0]) < 1e-6 && Math.abs(q.y - V[1]) < 1e-6).id; out.push([0, cx * A1, cy * A1, ...V, m], [1, ...V, cx, cy, n(5)], [0, cx * B1, cy * B1, ...V, n(2)]); }
  }
  for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const m = A().TREE.find((q) => q.cost === 2 && Math.abs(q.x - x * B1) < 1e-6 && Math.abs(q.y - y * B1) < 1e-6).id, e = A().TREE.find((q) => q.x === x && q.y === y).id; out.push([0, 0, 0, x * B1, y * B1, m], [0, x * B1, y * B1, x, y, e]); }
  return out;
}
let picked = null; // the crossing or the fold the slip on the right speaks of: {art} | {fold}
function sheet(sim, ro, redraw) {
  const L = sim.arts.learned, wrap = h('div', 'fold-sheet'), v = s('svg', { viewBox: '-1.13 -1.13 2.26 2.26', class: 'fold-svg', 'aria-hidden': 'true' });
  s('rect', { x: -1, y: -1, width: 2, height: 2, class: 'fs-edge' }, v);
  for (const f of facets()) { const on = L.has(f[1]); s('polygon', { points: f.slice(3).map((q) => q.toFixed(4)).join(' '), fill: on ? DYE[f[0]][f[2]] : WHITE[f[2]], class: on ? 'on' : '' }, v); }
  for (const c of creases()) s('line', { x1: c[1], y1: c[2], x2: c[3], y2: c[4], class: (c[0] ? 'mt' : 'vl') + (L.has(c[5]) ? ' on' : '') }, v);
  wrap.appendChild(v);
  CORNER.forEach(([x, y], b) => { const t = h('b', 'fold-corner', T('folds.corner.' + b)); t.style.left = 50 + x * 49.4 + '%'; t.style.top = 50 + y * 49.4 + '%'; t.style.setProperty('--dye', DYE[b][1]); t.dataset.c = b; wrap.appendChild(t); });
  for (const n of A().TREE) {
    const st = L.has(n.id) ? 'on' : A().why(sim, n.id) === 'need' ? 'far' : A().why(sim, n.id) === 'cost' ? 'dear' : 'open', b = h('button', 'fold-n ' + st + (picked && picked.art === n.id ? ' sel' : '') + (n.b.length > 1 ? ' mid' : '') + (n.cost === 5 ? ' cap' : ''));
    b.type = 'button'; b.dataset.id = n.id; b.style.left = 50 + n.x * 44.25 + '%'; b.style.top = 50 + n.y * 44.25 + '%'; b.style.setProperty('--a', DYE[n.b[0]][1]); b.style.setProperty('--b', DYE[n.b[n.b.length - 1]][1]); b.style.setProperty('--ink', DYE[n.b[0]][2]);
    b.appendChild(h('span', '', n.ch)); b.setAttribute('aria-label', T('art.' + n.id) + '. ' + T('art.' + n.id + '.d') + ' ' + stateText(sim, n)); b.setAttribute('aria-pressed', String(L.has(n.id)));
    b.onclick = () => { const again = picked && picked.art === n.id; picked = { art: n.id }; if (again && !ro && !A().why(sim, n.id)) fold(sim, n.id); else sound('ui.move'); redraw(n.id); };
    wrap.appendChild(b);
  }
  return wrap;
}
const stateText = (sim, n) => { const w = A().why(sim, n.id); return w === 'learned' ? T('folds.done') : w === 'need' ? T('folds.need') : w === 'cost' ? T('folds.cost', n.cost) : T('folds.fold', n.cost); };
function fold(sim, id) { if (A().learn(sim, id)) { sound('ui.fold'); return true; } sound('ui.no'); return false; }

// ================================================================== the slip on the right, and the folds
function slip(sim, ro, redraw) {
  const box = h('div', 'fold-slip'); box.setAttribute('aria-live', 'polite');
  if (picked && picked.fold) {
    const id = picked.fold, f = A().FOLD[id], lv = A().level(sim, id), own = lv > 0;
    const top = h('div', 'fold-top'); top.appendChild(icon(id, 96, '', { shadow: !own })); const tx = h('div', ''); tx.appendChild(h('h3', '', T('fold.' + id)));
    const who = f.keeper && WB.duel && WB.duel.keepers[f.keeper] ? WB.text.name(WB.duel.keepers[f.keeper].name) : '';
    tx.appendChild(h('p', 'fold-by', !f.keeper ? T('folds.own') : own ? T('folds.from', who) : T('folds.unknown'))); if (own && f.keeper) { const q = h('p', 'fold-lv'); q.setAttribute('aria-label', T('folds.sheets', lv)); for (let i = 0; i < 3; i++) q.appendChild(h('i', i < lv ? 'on' : '')); tx.appendChild(q); }
    top.appendChild(tx); box.appendChild(top);
    for (const [k, l] of [['.d', 'folds.in.duel'], ['.w', 'folds.in.world']]) { const p = h('p', 'fold-d'); p.append(h('b', '', T(l)), document.createTextNode(T('fold.' + id + k))); box.appendChild(p); }
    if (own) { const worn = sim.arts.worn === id, b = h('button', 'atl-btn fold-do', worn ? T('folds.worn') : T('folds.wear')); b.type = 'button'; b.disabled = worn || ro; b.onclick = () => { if (A().wear(sim, id)) sound('ui.fold'); redraw(); }; box.appendChild(b); }
    return box;
  }
  const n = picked && picked.art && A().NODE[picked.art];
  const c = h('div', 'fold-top'); c.appendChild(crane(sim, 124)); box.appendChild(c);
  if (!n) { box.appendChild(h('p', 'fold-d', T('folds.lead'))); return box; }
  const w = A().why(sim, n.id), hd = h('h3', '', T('art.' + n.id)); hd.style.color = DYE[n.b[0]][2]; hd.appendChild(h('small', '', n.b.map((b) => T('folds.corner.' + b)).join(' · '))); box.appendChild(hd);
  box.appendChild(h('p', 'fold-d', T('art.' + n.id + '.d')));
  const b = h('button', 'atl-btn fold-do', stateText(sim, n)); b.type = 'button'; b.disabled = !!w || ro; b.onclick = () => { fold(sim, n.id); redraw(n.id); }; box.appendChild(b);
  return box;
}
function figures(sim, ro, redraw) {
  const sec = h('section', 'fold-figs'); sec.appendChild(h('h3', 'atl-rhead', T('folds.figures')));
  const g = h('div', 'fold-grid');
  for (const f of A().FOLDS) {
    const lv = A().level(sim, f.id), own = lv > 0, b = h('button', 'fold-f' + (own ? ' own' : '') + (sim.arts.worn === f.id ? ' worn' : '') + (picked && picked.fold === f.id ? ' sel' : '')); b.type = 'button'; b.dataset.id = f.id;
    b.appendChild(icon(f.id, 40, '', { shadow: !own })); b.title = own ? T('fold.' + f.id) : T('folds.unknown'); if (own && f.keeper) { const q = h('i', 'fold-lv'); for (let i = 0; i < 3; i++) q.appendChild(h('i', i < lv ? 'on' : '')); b.appendChild(q); }
    b.setAttribute('aria-label', (own ? T('fold.' + f.id) : T('folds.unknown')) + (sim.arts.worn === f.id ? '. ' + T('folds.worn') : ''));
    b.onclick = () => { const again = picked && picked.fold === f.id; picked = { fold: f.id }; if (again && own && !ro && A().wear(sim, f.id)) sound('ui.fold'); else sound('ui.move'); redraw('f:' + f.id); };
    g.appendChild(b);
  }
  sec.appendChild(g); sec.appendChild(h('p', 'fold-note', T('folds.figures.lead'))); return sec;
}
/** The whole page (journal tab). It redraws itself; the caller only puts it in. */
function page(sim, ro) {
  const el = h('div', 'fold-page');
  if (!sim || !sim.arts) { el.appendChild(h('p', 'atl-empty', T('folds.lead'))); return el; }
  if (!picked) { const r = A().ready(sim); picked = r ? { art: r.id } : null; }
  const draw = (focus) => {
    const y = el.closest('.atl-page') ? el.closest('.atl-page').scrollTop : 0, t = A().tally(sim), free = A().free(sim); el.textContent = '';
    const bar = h('div', 'fold-bar'); bar.appendChild(h('b', 'fold-free' + (free > 0 ? ' some' : ''), free > 0 ? T('folds.free', free) : T('folds.free.0'))); bar.appendChild(h('span', 'fold-earn', T('folds.earn', t.bells, t.notes, t.keepers, t.harmony, t.rows, t.courses, t.errands || 0)));
    if (sim.arts.learned.size && !ro) bar.appendChild(smoothBtn(sim, draw));
    const two = h('div', 'fold-two'), side = h('div', 'fold-side'); side.append(slip(sim, ro, draw), figures(sim, ro, draw)); two.append(sheet(sim, ro, draw), side); el.append(bar, two);
    if (el.closest('.atl-page')) el.closest('.atl-page').scrollTop = y;
    if (typeof focus === 'string') { const q = focus.startsWith('f:') ? el.querySelector('.fold-f[data-id="' + focus.slice(2) + '"]') : el.querySelector('.fold-n[data-id="' + focus + '"]'); if (q) q.focus({ preventScroll: true }); }
  };
  draw(); return el;
}
function smoothBtn(sim, draw) {
  const b = h('button', 'atl-btn fold-smooth', T('folds.smooth')); b.type = 'button'; b.title = T('folds.smooth.how'); b.disabled = sim.phase === 'fight'; if (b.disabled) b.title = T('folds.smooth.fight');
  let to = 0; const stop = () => { clearTimeout(to); b.classList.remove('hold'); }, go = () => { if (b.disabled) return; b.classList.add('hold'); clearTimeout(to); to = setTimeout(() => { stop(); if (A().smooth(sim)) { picked = null; sound('ui.page'); draw(); } }, 900); };
  b.addEventListener('pointerdown', go); for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(e, stop);
  b.addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) go(); }); b.addEventListener('keyup', stop); b.onclick = () => { if (WB.ui && WB.ui.toast) WB.ui.toast(T('folds.smooth.how')); };
  return b;
}

// ================================================================== on the way: what she carries, what is new
let now = null, shown = '', readyT = 0, readyId = null, touchBtn = null;
function build() {
  const v = document.getElementById('vitals'); if (!v || now) return;
  now = h('div', 'fold-now'); now.id = 'foldnow'; now.setAttribute('role', 'img'); now.hidden = true; v.appendChild(now);
  touchBtn = document.querySelector('#touch [data-tap=bomb]');
  if (touchBtn && touchBtn.parentNode) { const b = h('button', 'fold-swap'); b.type = 'button'; b.setAttribute('aria-label', T('folds.next')); b.textContent = '⟳'; b.hidden = true; b.addEventListener('pointerdown', (e) => { e.preventDefault(); const G = WB.game, q = G && G.sim ? G.sim() : null; if (q) change(q, 1); }); touchBtn.parentNode.appendChild(b); touchBtn.swap = b; }
}
/** Every frame from the HUD: redraws only when the worn fold changed; four times a second it looks whether something can be folded. */
function tick(sim, dt) {
  if (!sim || !sim.arts || !A()) return; build(); if (!now) return;
  const id = sim.arts.worn, own = sim.won.size > 0;
  if (id + own !== shown) {
    shown = id + own; now.textContent = ''; now.hidden = !own; now.appendChild(icon(id, 34)); now.setAttribute('aria-label', T('folds.worn') + ' ' + T('fold.' + id));
    if (touchBtn) { touchBtn.textContent = A().FOLD[id].ch; if (touchBtn.swap) touchBtn.swap.hidden = !own; }
  }
  const cool = sim.phase !== 'fight' && sim.arts.cool > 0; if (now.classList.contains('cool') !== cool) now.classList.toggle('cool', cool);
  if ((readyT -= dt || 0) <= 0) { readyT = 0.5; const r = sim.phase === 'explore' ? A().ready(sim) : null; readyId = r ? r.id : null; const j = document.querySelector('[data-journal],#journalbtn,#jbtn'); if (j) j.classList.toggle('new', !!readyId); }
}
/** Q (or the small touch button): the next fold she owns; a slip says which. */
function change(sim, dir) { if (!sim || !sim.arts) return; const id = A().next(sim, dir || 1); if (id) { sound('ui.fold'); say(id, T('folds.worn'), T('fold.' + id)); } }
let card = null, cardT = 0;
function say(id, small, big) {
  if (!card) { card = h('div', 'fold-say'); card.id = 'foldsay'; card.setAttribute('role', 'status'); (document.getElementById('stage') || document.body).appendChild(card); }
  card.textContent = ''; card.appendChild(icon(id, 72)); const t = h('div', ''); t.append(h('small', '', small), h('b', '', big)); card.appendChild(t); card.classList.remove('on'); void card.offsetWidth; card.classList.add('on'); clearTimeout(cardT); cardT = setTimeout(() => card.classList.remove('on'), 2600);
}
function onEvent(e, sim) {
  if (e.startsWith('fold.new:') || e.startsWith('fold.up:')) { const id = e.slice(e.indexOf(':') + 1); if (A().FOLD[id]) say(id, T(e.startsWith('fold.new:') ? 'result.fold.new' : 'result.fold.up'), T('fold.' + id)); return true; }
  return e.startsWith('art:') || e.startsWith('art.smooth') || e.startsWith('fold.wear:'); // true = worth saving
}
/** Under her picture among the people: the fold she taught and its sheets. */
function taught(who) {
  const sim = WB.game && WB.game.sim ? WB.game.sim() : null, f = A() && A().BY[who]; if (!f || !sim || !sim.arts) return null;
  const lv = A().level(sim, f.id); if (!lv) return null;
  const p = h('p', 'fold-taught'); p.appendChild(icon(f.id, 30)); p.appendChild(h('b', '', T('fold.' + f.id))); const q = h('i', 'fold-lv'); for (let i = 0; i < 3; i++) q.appendChild(h('i', i < lv ? 'on' : '')); p.appendChild(q); return p;
}
/** On the result card: what this duel taught (s.arts.news), said once. */
function lesson(who) {
  const sim = WB.game && WB.game.sim ? WB.game.sim() : null, n = sim && sim.arts ? sim.arts.news : null; if (!n || !A().FOLD[n.id] || (who && A().FOLD[n.id].keeper !== who)) return null;
  const b = h('div', 'fold-lesson'); b.appendChild(icon(n.id, 74)); const t = h('div', ''); t.append(h('small', '', T(n.from ? 'result.fold.up' : 'result.fold.new')), h('b', '', T('fold.' + n.id)), h('p', '', T('fold.' + n.id + '.d')));
  const q = h('i', 'fold-lv'); for (let i = 0; i < 3; i++) q.appendChild(h('i', i < n.to ? 'on' : '')); t.appendChild(q); b.appendChild(t); return b;
}
WB.folds = { taught, lesson, page, icon, crane, tick, change, say, onEvent, ready: () => readyId, pick: (q) => { picked = q; }, SHAPE, facets, creases, DYE };
})(typeof globalThis !== 'undefined' ? globalThis : this);
