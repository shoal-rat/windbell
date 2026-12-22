/* WB.ui — the interface kit (owner: ui). Pure DOM helpers, no game state. The language: 纸卡 · 贴纸 · 红绳 · 朱印
   (cream cards with a white rim, stickers, red thread, vermilion seals) — docs/api/ui.md. Everything drawn in code: no bitmaps, no web fonts.
   A: tokens() · el(tag, cls, text) · cap(control) · seal(text, o) · paper(ctx, w, h, seed, o) · paperBg(node, seed) · cutText(node, text) · card(id, o) · toast(text, o)
      sound(name) · reduced() · top() (the open card on top, or null) · stats {ms} */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const doc = root.document;
const NS = 'http://www.w3.org/2000/svg';

// ------------------------------------------------------------------ tokens
let tok = null;
const TOKS = { zq0: '--zq-0', zq1: '--zq-1', zq2: '--zq-2', jin: '--jin', jin2: '--jin-2', yin: '--yin', yin2: '--yin-2', qing: '--qing', zhu: '--zhu', brush: '--brush', serif: '--serif' };
const FALL = { zq0: '#e6d8ba', zq1: '#fdf7e8', zq2: '#f4ead3', jin: '#a9681a', jin2: '#27305f', yin: '#3b4066', yin2: '#6f6b88', qing: '#0b8075', zhu: '#d8412c',
  brush: '"Kaiti SC","STKaiti","KaiTi","BiauKai",serif', serif: '"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif' };
/** The resolved token values (cached; read once, never per frame). */
function tokens() {
  if (tok) return tok;
  tok = Object.assign({}, FALL);
  try { const cs = getComputedStyle(doc.documentElement); for (const k in TOKS) { const v = cs.getPropertyValue(TOKS[k]).trim(); if (v) tok[k] = v; } } catch (e) { /* defaults */ }
  return tok;
}

/** [orch] 9 A control as it is shown: a key cap with its letter, or a small mouse with the part that is meant in vermilion ('mL' 'mR' 'mM' 'mW' 'mV'). */
const MOUSE = { mL: ['mouse.L', '<path d="M6.5 13V11.5A7.5 8.5 0 0 1 14 3V13Z" class="on"/>'], mR: ['mouse.R', '<path d="M21.500 13V11.500A7.500 8.500 0 0 0 14 3V13Z" class="on"/>'],
  mM: ['mouse.M', '<rect x="11.6" y="5.600" width="4.800" height="8.400" rx="2.400" class="on"/>'], mW: ['mouse.W', '<rect x="12" y="6" width="4" height="7" rx="2" class="on"/><path d="M24.500 8.500l2.200-3 2.200 3M24.500 12.500l2.200 3 2.200-3" class="go"/>'],
  mV: ['mouse.V', '<path d="M2.600 12.200L-.4 15l3 2.800M25.400 12.200l3 2.800-3 2.800M11.300-.2L14-3l2.700 2.800M11.300 30.200L14 33l2.700-2.800" class="go"/>'] };
function cap(c, cls) {
  const m = MOUSE[c]; if (!m) return el('kbd', 'cap' + (cls ? ' ' + cls : ''), c);
  const e = el('i', 'mcap' + (cls ? ' ' + cls : '')); e.setAttribute('role', 'img'); e.setAttribute('aria-label', WB.text ? WB.text.t(m[0]) : c);
  e.innerHTML = '<svg viewBox="-3 -5 34 40" aria-hidden="true"><rect x="6.500" y="3" width="15" height="24" rx="7.500" class="b"/>' + m[1] + '<path d="M6.500 13H21.500" class="l"/></svg>'; return e;
}
function el(tag, cls, text) {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}

// a small fixed hash → [0,1) stream
function rng(seed) {
  let h = 2166136261 >>> 0; const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return (h % 100000) / 100000; };
}
const reduced = () => !!(root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || (doc && doc.body && doc.body.classList.contains('calm'));

// ------------------------------------------------------------------ seal
let sealN = 0;
/** A seal drawn in code: an uneven border (fixed hash of the text) and 1–2 characters as carved strokes with wear.
    o = {shape:'square'|'round', size (px, default 40), tone:'zhu'|'jin'|'yin', hollow (朱文: red characters on paper; default
    白文: paper characters cut out of a red field)} → SVGSVGElement (class "seal-svg tone-<tone>"). */
function seal(text, o) {
  o = o || {};
  const t = String(text || '').slice(0, 2), shape = o.shape === 'round' ? 'round' : 'square', size = o.size || 40, tone = o.tone || 'zhu', hollow = !!o.hollow;
  const r = rng(t + shape + (o.seed || '')), id = 'wbs' + (++sealN);
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('class', 'seal-svg tone-' + tone + (hollow ? ' hollow' : '')); svg.setAttribute('aria-hidden', 'true');
  // uneven outline
  let d = '';
  if (shape === 'round') {
    const n = 28;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = 45 + (i < n ? (r() - 0.5) * 3.2 : 0); d += (i ? 'L' : 'M') + (50 + Math.cos(a) * rr).toFixed(1) + ' ' + (50 + Math.sin(a) * rr).toFixed(1); }
  } else {
    const c = [[6, 6], [94, 6], [94, 94], [6, 94]], pts = [];
    for (let k = 0; k < 4; k++) {
      const a = c[k], b = c[(k + 1) % 4];
      for (let j = 0; j < 5; j++) { const u = j / 5; pts.push([a[0] + (b[0] - a[0]) * u + (r() - 0.5) * 2.6, a[1] + (b[1] - a[1]) * u + (r() - 0.5) * 2.6]); }
    }
    d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  }
  d += 'Z';
  // wear: a few nicks in the field / strokes
  const defs = doc.createElementNS(NS, 'defs'), mask = doc.createElementNS(NS, 'mask');
  mask.setAttribute('id', id); mask.setAttribute('maskUnits', 'userSpaceOnUse');
  const all = doc.createElementNS(NS, 'rect'); all.setAttribute('x', '-5'); all.setAttribute('y', '-5'); all.setAttribute('width', '110'); all.setAttribute('height', '110'); all.setAttribute('fill', '#fff');
  mask.appendChild(all);
  for (let i = 0; i < 9; i++) {
    const n = doc.createElementNS(NS, 'ellipse');
    n.setAttribute('cx', (8 + r() * 84).toFixed(1)); n.setAttribute('cy', (8 + r() * 84).toFixed(1));
    n.setAttribute('rx', (0.6 + r() * 2.2).toFixed(1)); n.setAttribute('ry', (0.4 + r() * 1.4).toFixed(1)); n.setAttribute('fill', '#000');
    n.setAttribute('transform', 'rotate(' + (r() * 180).toFixed(0) + ' ' + n.getAttribute('cx') + ' ' + n.getAttribute('cy') + ')');
    mask.appendChild(n);
  }
  defs.appendChild(mask); svg.appendChild(defs);
  const g = doc.createElementNS(NS, 'g'); g.setAttribute('mask', 'url(#' + id + ')'); svg.appendChild(g);
  const field = doc.createElementNS(NS, 'path'); field.setAttribute('d', d); field.setAttribute('class', 'seal-field');
  g.appendChild(field);
  if (hollow) { const inner = doc.createElementNS(NS, 'path'); inner.setAttribute('d', d); inner.setAttribute('class', 'seal-rim'); inner.setAttribute('transform', 'translate(50 50) scale(.86) translate(-50 -50)'); g.appendChild(inner); }
  // characters: two stacked vertically (a seal reads top → bottom) or one large; strokes thickened by paint-order
  const two = t.length > 1, fs = two ? 40 : 62;
  for (let i = 0; i < t.length; i++) {
    const tx = doc.createElementNS(NS, 'text');
    tx.setAttribute('x', '50'); tx.setAttribute('y', two ? (i ? 81 : 41) : 53);
    tx.setAttribute('text-anchor', 'middle'); tx.setAttribute('dominant-baseline', 'central');
    tx.setAttribute('font-size', fs); tx.setAttribute('class', 'seal-ch');
    tx.setAttribute('transform', 'rotate(' + ((r() - 0.5) * 4).toFixed(1) + ' 50 ' + (two ? (i ? 72 : 30) : 50) + ')' + (two ? ' translate(0 ' + (i ? -9 : -7) + ')' : ''));
    tx.textContent = t[i];
    g.appendChild(tx);
  }
  return svg;
}

// ------------------------------------------------------------------ paper
// The interface is made of the book's own paper (docs/api/ui.md §paper): every card is a sheet cut by hand — white rim, cream
// face with one quiet print, a coloured sheet looking out from behind it, a strip of tape or a red thread that holds it.
const PM = 34, PL = 76;                         // css px of canvas round a sheet: its shadow, its tape, the sheet behind it (PL: round the first leaf, whose clouds reach further)
const BEHIND = ['#2f9c91', '#f0a83a', '#6f86cf', '#e2725b', '#9a83c9', '#4fa7cf'];   // the coloured sheets
const TAPES = [['#f6c14b', '#fbdc8c'], ['#7cc6bd', '#aadcd5'], ['#f0967f', '#f8bfae'], ['#a9b6ea', '#cbd3f4']];
/** A line cut with scissors: 1–5 straight snips that miss the ruler by ≤ amp px. */
function snip(p, x0, y0, x1, y1, r, amp) {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.max(1, Math.round(L / 110)), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  for (let i = 1; i <= n; i++) { const u = i / n, j = i < n ? (r() - 0.5) * 2 * amp : 0; p.lineTo(x0 + (x1 - x0) * u + nx * j, y0 + (y1 - y0) * u + ny * j); }
}
/** The outline of a cut card. c: corner radius, ear: the lower right corner is folded over by ear px, amp: how far the snips stray. */
function sheetPath(x, y, w, h, r, c, ear, amp) {
  const p = new root.Path2D(), e = ear || c;
  p.moveTo(x + c, y);
  snip(p, x + c, y, x + w - c, y, r, amp); p.quadraticCurveTo(x + w, y, x + w, y + c);
  snip(p, x + w, y + c, x + w, y + h - e, r, amp);
  if (ear) p.lineTo(x + w - e, y + h); else p.quadraticCurveTo(x + w, y + h, x + w - e, y + h);
  snip(p, x + w - e, y + h, x + c, y + h, r, amp); p.quadraticCurveTo(x, y + h, x, y + h - c);
  snip(p, x, y + h - c, x, y + c, r, amp); p.quadraticCurveTo(x, y, x + c, y);
  p.closePath(); return p;
}
/** The first leaf of the book: it fills one side of the screen, the edge towards the world is cut into clouds. off: how far the
    edge reaches; top: the edge is the upper one (a phone held upright), else the right one. */
function leafPath(w, h, r, off, top) {
  if (top) { const q = new root.Path2D(); q.addPath(leafPath(h, w, r, off), new root.DOMMatrix([0, -1, 1, 0, 0, h])); return q; }   // the same leaf, a quarter turn to the left
  const p = new root.Path2D(), n = Math.max(4, Math.round(h / 96)), st = h / n;
  p.moveTo(-60, -60); p.lineTo(w + off, -60); p.lineTo(w + off, 0);
  let y = 0;
  for (let i = 0; i < n; i++) { const L = i === n - 1 ? h - y : st * (0.8 + 0.4 * r()), b = L * (0.34 + 0.2 * r()); p.bezierCurveTo(w + off + b, y + L * 0.06, w + off + b, y + L * 0.94, w + off, y + L); y += L; }
  p.lineTo(w + off, h + 60); p.lineTo(-60, h + 60); p.closePath(); return p;
}
/** Prints of the paper, drawn in the current stroke colour: seigaiha waves, 祥云 clouds. */
function waves(g, x, y, w, h, s) {
  for (let j = 0, yy = y + h; yy > y - s; yy -= s * 0.5, j++) for (let xx = x - s + (j % 2) * s; xx < x + w + s; xx += s * 2) for (let q = 1; q <= 3; q++) { g.beginPath(); g.arc(xx, yy, s * q / 3, Math.PI, Math.PI * 2); g.stroke(); }
}
function cloudlet(g, x, y, s, d) {   // one 祥云: a curl and two lobes over a flat foot
  g.beginPath(); g.moveTo(x - d * s * 2.1, y);
  g.bezierCurveTo(x - d * s * 2.5, y - s * 0.75, x - d * s * 1.2, y - s * 0.95, x - d * s, y - s * 0.55);
  g.bezierCurveTo(x - d * s * 0.9, y - s * 1.6, x + d * s * 0.7, y - s * 1.6, x + d * s * 0.75, y - s * 0.6);
  g.bezierCurveTo(x + d * s * 1.5, y - s * 1.05, x + d * s * 2.3, y - s * 0.55, x + d * s * 2, y);
  g.closePath(); g.stroke();
  g.beginPath(); g.arc(x - d * s * 0.1, y - s * 0.72, s * 0.34, 0.3, Math.PI * 1.75, d < 0); g.stroke();
}
function tape(g, x, y, L, a, r, i) {
  const t = TAPES[i % TAPES.length], H = 20;
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(-L / 2, -H / 2); g.lineTo(L / 2, -H / 2);
  for (let k = 0; k < 4; k++) g.lineTo(L / 2 + (k % 2 ? 0 : 3.5), -H / 2 + H * (k + 0.5) / 4);
  g.lineTo(L / 2, H / 2); g.lineTo(-L / 2, H / 2);
  for (let k = 0; k < 4; k++) g.lineTo(-L / 2 - (k % 2 ? 0 : 3.5), H / 2 - H * (k + 0.5) / 4);
  g.closePath(); g.globalAlpha = 0.93; g.fillStyle = t[0]; g.fill(); g.clip();
  g.strokeStyle = t[1]; g.lineWidth = 5; for (let u = -L / 2 - H; u < L / 2 + H; u += 14) { g.beginPath(); g.moveTo(u, H / 2 + 2); g.lineTo(u + H + 4, -H / 2 - 2); g.stroke(); }
  g.restore();
}
/** Draw one sheet on a 2D canvas of w × h css px plus PM round it (the context is scaled by `k` device px).
    o = {kind:'card'|'leaf'|'slip', rim px (white border), print:false}. Once per surface and size (≤ 4 ms), never per frame. */
function paper(ctx, w, h, seed, o) {
  o = o || {};
  const T0 = tokens(), r = rng(seed || 'paper'), k = o.k || 1, kind = o.kind || 'card', rim = o.rim || 7, g = ctx, pm = kind === 'leaf' ? PL : PM;
  const cast = (blur, dy, a) => { g.shadowColor = 'rgba(44,36,66,' + a + ')'; g.shadowBlur = blur * k; g.shadowOffsetY = dy * k; g.shadowOffsetX = 0; }, flat = () => { g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0; };
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.setTransform(k, 0, 0, k, pm * k, pm * k);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const pick = Math.floor(r() * BEHIND.length);
  let face;
  if (kind === 'leaf') {                        // three sheets, each cut into clouds: sky, coral, cream
    const cols = ['#5fb4d8', '#f29a7e', '#fff'], off = [16, -5, -25], up = !!o.top;
    for (let i = 0; i < 3; i++) { const q = rng(seed + i), p = leafPath(w, h, q, off[i], up); cast(14, 3, 0.3); g.fillStyle = '#fff'; g.fill(p); flat(); if (i < 2) { g.save(); g.clip(p); g.translate(up ? 0 : -5, up ? 5 : 0); g.fillStyle = cols[i]; g.fill(p); g.restore(); } else { face = new root.Path2D(); face.addPath(p, new root.DOMMatrix().translate(up ? 0 : -rim, up ? rim : 0)); } }
  } else {
    const ear = kind === 'card' && w > 260 && h > 160 ? 26 : 0, c = kind === 'slip' ? 12 : 9;
    if (w > 240 && h > 130) {                   // the coloured sheet behind, a little askew
      g.save(); g.translate(w / 2, h / 2); g.rotate((r() < 0.5 ? -1 : 1) * Math.min(0.016, 7 / Math.max(w, h))); g.translate(-w / 2, -h / 2);
      const q = sheetPath(-5, -4, w + 10, h + 9, r, c, 0, 1.6); cast(20, 9, 0.3); g.fillStyle = '#fff'; g.fill(q); flat();
      g.fillStyle = BEHIND[pick]; g.fill(sheetPath(-1.5, -0.5, w + 3, h + 2, r, c - 2, 0, 1.2)); g.restore();
    }
    const out = sheetPath(0, 0, w, h, r, c, ear, 1.4); cast(9, 3, 0.32); g.fillStyle = '#fff'; g.fill(out); flat();
    face = sheetPath(rim, rim, w - 2 * rim, h - 2 * rim, r, Math.max(3, c - 4), Math.max(0, ear - 4), 1);
  }
  g.save(); g.clip(face); g.fillStyle = T0.zq1; g.fillRect(-80, -80, w + 180, h + 160);
  if (o.print !== false) {
    g.strokeStyle = T0.zq0; g.lineWidth = 1.3;
    const s = Math.max(16, Math.min(30, w / 16)), hh = Math.min(h * 0.24, s * 3.2);
    g.globalAlpha = 0.5; waves(g, 0, h - hh, w, hh, s);
    const fade = g.createLinearGradient(0, h - hh - s, 0, h - s * 0.6); fade.addColorStop(0, T0.zq1); fade.addColorStop(1, T0.zq1 + '00'); g.globalAlpha = 1; g.fillStyle = fade; g.fillRect(-60, h - hh - s * 2, w + 160, hh + s * 2);
    if (w > 300 && kind === 'card') { g.globalAlpha = 0.6; cloudlet(g, w - 74, rim + 44, 15, 1); if (h > 420) cloudlet(g, w - 128, rim + 74, 10, -1); }
  }
  // the pulp: a few long pale and dark fibres (no grain)
  const n = Math.min(260, Math.round(w * h / 2600)); g.lineWidth = 0.8;
  for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, a = r() * Math.PI, L = 7 + r() * 17; g.globalAlpha = 0.16 + 0.2 * r(); g.strokeStyle = r() < 0.55 ? '#ffffff' : T0.zq0; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 5, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 5, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
  g.restore();
  if (kind === 'card') {
    const ear = w > 260 && h > 160 ? 26 : 0;
    if (ear) { const p = new root.Path2D(); p.moveTo(w - ear, h); p.lineTo(w - ear + 1.5, h - ear + 1.5); p.lineTo(w, h - ear); p.closePath(); cast(5, 1, 0.35); g.fillStyle = '#fff'; g.fill(p); flat(); g.fillStyle = BEHIND[pick]; const q = new root.Path2D(); q.moveTo(w - ear + 2.5, h - 4.5); q.lineTo(w - ear + 4, h - ear + 4); q.lineTo(w - 4.5, h - ear + 2.5); q.closePath(); g.fill(q); }
    if (o.tape !== false && w > 200) { const L = Math.min(110, w * 0.26); cast(3, 1, 0.22); tape(g, w * (0.5 + (r() - 0.5) * 0.12), -1, L, (r() - 0.5) * 0.07, r, pick); flat(); }
  } else if (kind === 'slip') {                 // a tag: a ringed hole and the thread it hangs on
    g.fillStyle = T0.zhu; g.beginPath(); g.arc(w / 2, 17, 7, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, 17, 4, 0, 7); g.fill();
    g.strokeStyle = T0.zhu; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 17); g.quadraticCurveTo(w / 2 + 4, -4, w / 2 - 2, -PM); g.stroke();
  }
  g.restore();
}
/** Put a drawn sheet behind `node` (a canvas child reaching PM px beyond it, class "paper-cv"). It is drawn at the node's own size
    and again when that size changes (ResizeObserver): content may come and go. o as in paper(). */
const watched = new root.WeakMap();
const RO = root.ResizeObserver ? new root.ResizeObserver((es) => { for (const e of es) { const f = watched.get(e.target); if (f) f(); } }) : null;
function paperBg(node, seed, w, h, o) {
  let cv = node.querySelector(':scope > canvas.paper-cv');
  if (!cv) { cv = el('canvas', 'paper-cv'); cv.setAttribute('aria-hidden', 'true'); node.insertBefore(cv, node.firstChild); }
  let W0 = 0, H0 = 0; const pm = o && o.kind === 'leaf' ? PL : PM;
  const draw = () => {
    const W = node.offsetWidth || Math.round(w || 0), H = node.offsetHeight || Math.round(h || 0);
    if (W < 24 || H < 24 || (Math.abs(W - W0) < 2 && Math.abs(H - H0) < 2)) return;
    W0 = W; H0 = H;
    const k = Math.min(2, root.devicePixelRatio || 1, 2600 / (Math.max(W, H) + 2 * pm));
    cv.width = Math.round((W + 2 * pm) * k); cv.height = Math.round((H + 2 * pm) * k);
    cv.style.cssText = `left:${-pm - node.clientLeft}px;top:${-pm - node.clientTop}px;width:${W + 2 * pm}px;height:${H + 2 * pm}px`;
    paper(cv.getContext('2d'), W, H, seed, Object.assign({ k, top: W > (root.innerWidth || 0) * 0.9 }, o));
  };
  draw();
  if (RO && !watched.has(node)) { watched.set(node, draw); RO.observe(node); }
  return cv;
}
const TILE = ['#d8412c', '#e8982a', '#23897f', '#3c4a94', '#8b6bb5', '#c4557a'];
/** Write `text` into `node` as letters cut from coloured paper, one tile a character (Latin: one strip a word). The text itself stays readable. */
function cutText(node, text, seed) {
  node.textContent = ''; const str = String(text || ''), r = rng(str + (seed || '')), latin = /[A-Za-z]/.test(str), parts = latin ? str.split(/\s+/) : [...str];
  const s0 = Math.floor(r() * TILE.length);
  parts.forEach((t, i) => {
    if (latin && i) node.appendChild(doc.createTextNode(' '));
    const e = el('span', 'cutch' + (latin ? ' word' : ''), t); e.style.setProperty('--c', TILE[(s0 + i) % TILE.length]); e.style.setProperty('--a', ((r() - 0.5) * (latin ? 4 : 9)).toFixed(1) + 'deg'); e.style.setProperty('--i', i); node.appendChild(e);
  });
}

// ------------------------------------------------------------------ the page turns
/** [orch] 8: a sheet as tall as the window, both upright edges cut into clouds. */
function turnSheet(col, seed, W, H) {
  const NS = 'http://www.w3.org/2000/svg', r = rng('turn' + seed), s = doc.createElementNS(NS, 'svg'), u = Math.max(0.7, Math.min(W, H) / 900);
  const edge = (x, y0, y1) => { let d = '', y = y0; const dir = y1 > y0 ? 1 : -1; while ((y1 - y) * dir > 0) { const h = (46 + 92 * r()) * u; y += h * dir; d += 'A' + (h * 0.52).toFixed(1) + ' ' + (h * 0.56).toFixed(1) + ' 0 0 0 ' + (x + (r() - 0.5) * 34 * u).toFixed(1) + ' ' + y.toFixed(1); } return d; };
  const m = 110 * u, w = W + 2 * m;
  s.setAttribute('width', w); s.setAttribute('height', H + 40); s.setAttribute('viewBox', '0 -20 ' + w + ' ' + (H + 40)); s.style.left = -m + 'px'; s.style.top = '-20px';
  const d = 'M' + m * 0.6 + ' -60' + edge(m * 0.6, -60, H + 60) + 'L' + (w - m * 0.6) + ' ' + (H + 60) + edge(w - m * 0.6, H + 60, -60) + 'Z';
  for (const [f, k, o] of [['#2c2442', 7, 0.1], ['#2c2442', 3, 0.14], [col, 0, 1]]) { const p = doc.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', f); p.setAttribute('opacity', o); if (k) { p.setAttribute('stroke', f); p.setAttribute('stroke-width', k * 4 * u); p.setAttribute('stroke-linejoin', 'round'); } else { p.setAttribute('stroke', '#fff'); p.setAttribute('stroke-width', 7 * u); } s.appendChild(p); }
  return s;
}
let turning = null;
/** [orch] 8: a page turns: three cut sheets sweep over the picture, `mid()` changes the world behind them (may return a promise),
    then they sweep on and `open()` runs as the first of the new picture shows. o = {mid, open, cols: [2 colours], title, covered
    (the page is already down: a fall, the first page), soft (clicks pass)} → Promise. One at a time: a second page waits until the first has turned. */
function turn(o) {
  o = o || {};
  const run = async () => {
    const W = root.innerWidth, H = root.innerHeight, rm = reduced(), n = el('div'); n.id = 'pageturn'; n.setAttribute('aria-hidden', 'true'); if (o.soft) n.className = 'soft';
    const cols = (o.cols || ['#2f8f7c', '#8fc65a']).slice(0, 2).concat(tokens().zq1), sh = cols.map((c, i) => { const q = el('div', 'pt'); q.appendChild(turnSheet(c, i + (o.seed || ''), W, H)); n.appendChild(q); return q; });
    if (o.title) { const b = el('b', 'pt-name'); cutText(b, o.title, 'turn'); sh[2].appendChild(b); }
    doc.body.appendChild(n); if (!o.covered) sound('page.cover');
    const slide = (q, a, b, ms, wait, ease) => (rm ? q.animate([{ opacity: a === 0 ? 1 : 0 }, { opacity: b === 0 ? 1 : 0 }], { duration: 180, fill: 'both' }) : q.animate([{ transform: 'translate3d(' + a + 'px,0,0)' }, { transform: 'translate3d(' + b + 'px,0,0)' }], { duration: ms, delay: wait, easing: ease, fill: 'both' })).finished;
    let err = null; const t0 = performance.now(), D = W + 330;
    try {
      if (!o.covered) await Promise.all(sh.map((q, i) => slide(q, D, 0, 400, i * 75, 'cubic-bezier(.33,.0,.2,1)')));
      if (o.mid) await o.mid();
    } catch (e) { err = e; }
    const least = (o.title ? 1250 : o.covered ? 260 : 620) - (performance.now() - t0); if (least > 0) await new Promise((f) => setTimeout(f, least));
    sound('page.open'); if (o.open && !err) { try { o.open(); } catch (e) { err = e; } }
    try { await Promise.all(sh.map((q, i) => slide(q, 0, -D, 520, (2 - i) * 85, 'cubic-bezier(.5,.0,.4,1)'))); } catch (e) { /* cancelled */ }
    n.remove(); turning = null; if (err) throw err;
  };
  if (turning) { const next = () => turn(o); return turning.then(next, next); }
  turning = run(); return turning;
}

// ------------------------------------------------------------------ sound
function sound(name) {
  const A = WB.audio;
  try { if (A && A.ready && A.ready() && A.sfx) A.sfx(name); } catch (e) { /* silent */ }
}

// ------------------------------------------------------------------ cards
const stack = [];   // open cards, the last one on top
const FOCUSABLE = 'button:not([disabled]):not([hidden]),[href],input:not([disabled]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])';
function focusables(n) { return [...n.querySelectorAll(FOCUSABLE)].filter((e) => !e.closest('[hidden]') && e.getClientRects().length); }
/** A card in #overlay. o = {kind:'scroll'|'slip', title, modal (default true), onClose(), host}. The returned element has
    .body (fill it), open(), close(), isOpen(). Esc closes the top card; focus is trapped while open; pointer lock released. */
function card(id, o) {
  o = o || {};
  let c = doc.getElementById(id);
  if (!c) {
    c = el('div', 'wcard ' + (o.kind === 'slip' ? 'slip' : 'scroll')); c.id = id; c.hidden = true;
    c.setAttribute('role', o.modal === false ? 'region' : 'dialog'); if (o.modal !== false) c.setAttribute('aria-modal', 'true');
    const paperEl = el('div', 'paper'); c.appendChild(paperEl);
    if (o.kind !== 'slip') { c.appendChild(el('i', 'roller top')); c.appendChild(el('i', 'roller bot')); } else c.appendChild(el('i', 'cord'));
    if (o.title) { const h = el('h2', 'wcard-title', o.title); paperEl.appendChild(h); c.setAttribute('aria-label', o.title); }
    c.body = el('div', 'wcard-body'); paperEl.appendChild(c.body);
    (o.host || doc.getElementById('overlay') || doc.body).appendChild(c);
  }
  c._o = o;
  c.open = () => {
    if (!c.hidden && stack.includes(c)) return c;
    c._from = doc.activeElement;
    c.hidden = false; c.classList.remove('rolling'); c.classList.add('unroll');
    paperBg(c, id, 0, 0, { kind: c._o.kind === 'slip' ? 'slip' : 'card' });
    const i = stack.indexOf(c); if (i >= 0) stack.splice(i, 1); stack.push(c);
    if (WB.input && WB.input.unlock) WB.input.unlock();
    const f = focusables(c); if (f.length) f[0].focus({ preventScroll: true });
    sound('ui.open');
    return c;
  };
  c.close = (quiet) => {
    const i = stack.indexOf(c); if (i >= 0) stack.splice(i, 1);
    if (c.hidden) return c;
    c.classList.remove('unroll');
    if (reduced()) c.hidden = true;
    else { c.classList.add('rolling'); setTimeout(() => { if (c.classList.contains('rolling')) { c.hidden = true; c.classList.remove('rolling'); } }, 200); }
    if (!quiet) sound('ui.close');
    if (c._o.onClose) try { c._o.onClose(); } catch (e) { console.error(e); }
    return c;
  };
  c.isOpen = () => !c.hidden && stack.includes(c);
  return c;
}
function top() { for (let i = stack.length - 1; i >= 0; i--) { if (stack[i].hidden) stack.splice(i, 1); else return stack[i]; } return null; }
if (doc) {
  // Esc closes the top card (capture: before the game's own Esc), Tab stays inside a modal card
  root.addEventListener('keydown', (e) => {
    const c = top(); if (!c) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); c.close(); return; }
    if (e.key === 'Tab' && c.getAttribute('aria-modal') === 'true') {
      const f = focusables(c); if (!f.length) return;
      const i = f.indexOf(doc.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
    }
  }, true);
}

// ------------------------------------------------------------------ toasts (风笺 slips at the side)
let slips = null; const queue = []; let gate = null, pollT = 0;
function slipHost() {
  if (slips && slips.isConnected) return slips;
  slips = doc.getElementById('slips');
  if (!slips) { slips = el('div'); slips.id = 'slips'; slips.setAttribute('aria-live', 'polite'); (doc.getElementById('hud') || doc.body).appendChild(slips); }
  return slips;
}
function pump() {
  pollT = 0;
  if (!queue.length) return;
  const host = slipHost();
  if (host.children.length || (!queue[0][1].now && gate && gate())) { pollT = setTimeout(pump, 400); return; }
  const n = queue.shift(); show(n[0], n[1]);
}
/** How long a line is read: Chinese 6 characters, English 3 words a second, and 0.8 s to notice it. */
const readS = (t) => { t = String(t || ''); const z = (t.match(/[\u3400-\u9fff]/g) || []).length; return 0.8 + (z ? z / 6 : t.split(/\s+/).filter(Boolean).length / 3); };
/** [first15] Small news gives way: of those that wait the oldest is forgotten when there are more than two. What carries `keep` never is
    (a word to carry, a flower, a paper, the state of a save): it may only be said more briefly. */
function trim() { let n = 0; for (const q of queue) if (!q[1].keep) n++; for (let i = 0; n > 2 && i < queue.length; i++) if (!queue[i][1].keep) { queue.splice(i--, 1); n--; } }
/** A 风笺 slip at the side with `text` (brush hand). o = {seal: 1–2 chars, tone, hold: s (default 3.6; never shorter than it takes to read),
    cls, key (replace the line of a slip with the same key, shown or waiting), sub: a small second line, join: as key, but only for one that still waits, onShow: called when it is put up, keep: never dropped, now: it goes
    first and does not ask the gate}. One slip at a time. → the slip element when shown now, else null. */
function toast(text, o) {
  o = o || {};
  const host = slipHost();
  if (o.key) { const same = host.querySelector('.slip-t[data-key="' + o.key + '"]:not(.out)'); if (same) { same.querySelector('.slip-line').textContent = text; return same; } }
  if (o.key || o.join) { const w = queue.find((q) => (o.key && q[1].key === o.key) || (o.join && q[1].join === o.join)); if (w) { w[0] = text; w[1] = o; return null; } }
  if (host.children.length || (!o.now && (queue.length || (gate && gate())))) { if (o.now) queue.unshift([text, o]); else queue.push([text, o]); trim(); if (!pollT) pollT = setTimeout(pump, 400); return null; }
  return show(text, o);
}
function show(text, o) {
  const host = slipHost();
  const s = el('div', 'slip-t' + (o.cls ? ' ' + o.cls : '')); if (o.key) s.dataset.key = o.key;
  s.appendChild(el('i', 'cord'));
  if (o.seal) s.appendChild(seal(o.seal, { size: 24, tone: o.tone || 'zhu', shape: o.shape }));
  s.appendChild(el('span', 'slip-line', text));
  if (o.sub) s.appendChild(el('small', 'slip-sub', o.sub));
  host.appendChild(s); if (o.onShow) o.onShow();
  sound('ui.toast');
  const need = readS(text + (o.sub ? ' ' + o.sub : '')), hold = Math.max(1.6, need, queue.length > 1 ? 0 : o.hold || 3.6) * 1000; // [first15] with more behind it, it stands just as long as it is read
  setTimeout(() => {
    s.classList.add('out');
    setTimeout(() => { if (s.parentNode) s.parentNode.removeChild(s); if (queue.length && !pollT) pollT = setTimeout(pump, 260); }, reduced() ? 10 : 320);
  }, hold);
  return s;
}
/** fn() → true while slips must wait (e.g. a duel's first bars, the sim's own line showing). */
function toastGate(fn) { gate = typeof fn === 'function' ? fn : null; }
function clearToasts() { queue.length = 0; const h = slipHost(); h.textContent = ''; }
/** [first15] tests: what stands and what waits. */
const toasts = () => ({ shown: slips ? [...slips.children].map((n) => n.textContent) : [], waiting: queue.map((q) => q[0]) });

// ------------------------------------------------------------------ [ui2] the pad through every card (round 7b)
// When no flight is under way (a card is up, the title, a pause), a standard pad walks the focus: d-pad / left stick ↑↓←→
// are sent as arrow keys to the focused control (the card's own keys run first), and move the focus in visual order when
// nothing took them; A presses, B is Esc, X held is Delete held (the door's remove), LB / RB are ← / → for tabbed cards.
const pn = { prev: [], rep: 0, dir: '', on: false };
const VISIBLE_CARD = '#overlay > .card:not([hidden]), #overlay > .wcard:not([hidden]), #menu:not([hidden])';
function padRoot() {
  const c = top(); if (c) return c;
  const all = [...doc.querySelectorAll(VISIBLE_CARD)].filter((n) => n.getClientRects().length);
  return all.length ? all[all.length - 1] : null;
}
function sendKey(code, key, type) {
  const t = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : (padRoot() || doc.body);
  const ev = new KeyboardEvent(type || 'keydown', { key, code, bubbles: true, cancelable: true });
  t.dispatchEvent(ev); return ev.defaultPrevented;
}
function moveFocus(r, d) {
  const f = focusables(r); if (!f.length) return;
  const a = doc.activeElement, i = f.indexOf(a);
  if (i < 0) { f[0].focus({ preventScroll: false }); return; }
  // visual order: the nearest control in that direction (rows for ↑↓, within ±row for ←→)
  const ra = a.getBoundingClientRect(), cx = ra.left + ra.width / 2, cy = ra.top + ra.height / 2;
  let best = null, bd = 1e9;
  for (const e of f) {
    if (e === a) continue;
    const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, dx = x - cx, dy = y - cy;
    const ok = d === 'down' ? dy > 4 : d === 'up' ? dy < -4 : d === 'right' ? dx > 4 && Math.abs(dy) < Math.max(24, ra.height) : dx < -4 && Math.abs(dy) < Math.max(24, ra.height);
    if (!ok) continue;
    const dist = d === 'up' || d === 'down' ? Math.abs(dy) * 3 + Math.abs(dx) : Math.abs(dx) + Math.abs(dy) * 3;
    if (dist < bd) { bd = dist; best = e; }
  }
  if (!best) best = f[(i + (d === 'down' || d === 'right' ? 1 : f.length - 1)) % f.length];
  best.focus({ preventScroll: false }); if (best.scrollIntoView) best.scrollIntoView({ block: 'nearest' });
  sound('ui.move');
}
/** Call once a frame (the shell does). flying = the world takes the pad now. */
function padNav(dt, flying) {
  const gp = root.navigator && navigator.getGamepads ? navigator.getGamepads() : null;
  let g = null; if (gp) for (const p of gp) if (p && p.connected && p.mapping === 'standard') { g = p; break; }
  const r = !g || flying ? null : padRoot();
  if (!r) { pn.prev.length = 0; pn.dir = ''; if (pn.on && doc.body) { doc.body.classList.remove('padnav'); pn.on = false; } return; }
  const B = (i) => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.5));
  const was = pn.prev.slice(); const now = []; for (let i = 0; i < 16; i++) now[i] = B(i);
  pn.prev = now;
  const edge = (i) => now[i] && !was[i] && was.length; // no edge on the first frame a card is up (the press that opened it)
  const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
  const dir = now[12] || ay < -0.6 ? 'up' : now[13] || ay > 0.6 ? 'down' : now[14] || ax < -0.6 ? 'left' : now[15] || ax > 0.6 ? 'right' : '';
  const mark = () => { if (!pn.on) { doc.body.classList.add('padnav'); pn.on = true; } if (WB.input && WB.input.device && doc.body) doc.body.dataset.device = 'pad'; };
  if (dir !== pn.dir) { pn.dir = dir; pn.rep = 0.38; if (dir) step(dir); }
  else if (dir) { pn.rep -= dt; if (pn.rep <= 0) { pn.rep = 0.11; step(dir); } }
  function step(d) {
    mark();
    const K = { up: ['ArrowUp', 'ArrowUp'], down: ['ArrowDown', 'ArrowDown'], left: ['ArrowLeft', 'ArrowLeft'], right: ['ArrowRight', 'ArrowRight'] }[d];
    const a = doc.activeElement;
    if (!a || a === doc.body || !r.contains(a)) { const f = focusables(r); if (f.length) f[0].focus(); return; }
    const isRange = a.tagName === 'INPUT' && a.type === 'range';
    if (isRange && (d === 'left' || d === 'right')) { const st = +a.step || 1; a.value = String(+a.value + (d === 'right' ? st : -st)); a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (a.tagName === 'SELECT' && (d === 'left' || d === 'right')) { const n = a.options.length; a.selectedIndex = (a.selectedIndex + (d === 'right' ? 1 : n - 1)) % n; a.dispatchEvent(new Event('change', { bubbles: true })); return; } // [orch] 9
    if (sendKey(K[0], K[1])) return;
    moveFocus(r, d);
  }
  if (edge(0)) { mark(); const a = doc.activeElement; if (a && a !== doc.body && r.contains(a)) { if (a.tagName === 'INPUT' && a.type === 'checkbox') a.click(); else if (!sendKey('Enter', 'Enter') && a.click) a.click(); } else { const f = focusables(r); if (f.length) f[0].focus(); } }
  if (edge(1)) { mark(); sendKey('Escape', 'Escape'); }
  if (edge(2)) { mark(); sendKey('Delete', 'Delete'); } else if (!now[2] && was[2]) sendKey('Delete', 'Delete', 'keyup');
  if (edge(4)) { mark(); sendKey('ArrowLeft', 'ArrowLeft'); }
  if (edge(5)) { mark(); sendKey('ArrowRight', 'ArrowRight'); }
}
if (doc) root.addEventListener('pointerdown', () => { if (pn.on) { doc.body.classList.remove('padnav'); pn.on = false; } }, true);

WB.ui = { cap, readS, toasts, toasting: () => !!(slips && slips.children.length), turn, turning: () => !!turning, tokens, el, seal, paper, paperBg, cutText, waves, cloudlet, card, toast, toastGate, clearToasts, sound, reduced, top, rng, stack: () => stack.slice(), padNav };
})(typeof globalThis !== 'undefined' ? globalThis : this);
