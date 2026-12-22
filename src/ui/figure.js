/* WB.figure — the people and the animals of the book as small cut-outs for the cards of the interface (journal, 选曲台, result, speech).
   The pieces are the world's own: people from WB.charkit.cut (the drawing their card in the world is taken from), animals from the folded
   sheets of WB.lifeMesh, laid on a 2D canvas with a white cut edge. No GL, no bitmap, nothing kept twice.
     person(who, o) · beast(kind, o) → <canvas class="fig …"> of o.w × o.h CSS px, drawn one per frame when it comes into the document;
       o.crop 'bust' (head and shoulders out of a dyed window) | 'full' · o.shadow = only the outline, nobody knows them yet · o.label · o.cls
     has(who) · hasBeast(kind) · shape(who) / fold(kind) → {n, tri (12 numbers each, as WB.charkit.emit), x0 y0 x1 y1, head}  (pure, tests) */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const TAU = Math.PI * 2;
const srgb = (x) => { x = x <= 0 ? 0 : x >= 1 ? 1 : x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; return Math.round(x * 255); };
const css = (r, g, b) => 'rgb(' + srgb(r) + ',' + srgb(g) + ',' + srgb(b) + ')';

// ------------------------------------------------------------------ people
const people = new Map(), beasts = new Map();
const has = (who) => !!(WB.charkit && WB.charkit.defs && WB.charkit.defs[who]);
/** The figure standing at ease, looking a little to the side, 1.6 s after she came to rest; her pieces from slightly left of the front. */
function shape(who, o) {
  const view = o && o.view === 'back' ? 'back' : '', coat = o && o.coat ? o.coat : null, paper = who === 'traveller' && o && o.paper ? o.paper : '', slot = who + (view ? '|' + view : '') + (coat ? '|' + coat.join() : '') + (paper ? '|' + paper : ''); // [guide] her back shows the cape; coat = [cape, trim, print] of the paper she wears (css colours)
  if (people.has(slot)) return people.get(slot);
  let q = null;
  if (has(who)) {
    const CK = WB.charkit, T = CK.get(who, who), f = CK.instance(T), H = WB.actors && WB.actors.helpers, st = {}, env = { t: 0, wx: 0.5, wz: 0.2 }, none = () => 0;
    const e = { kind: 'npc', ref: { id: who, who, pose: 'stand', yaw: 0 }, x: 0, y: 0, z: 0, d: 6, seed: 0.3, st, fig: f };
    const c = { dt: 1 / 30, t: 0, s: null, frame: null, ev: [], p: { vel: { x: 0, y: 0, z: 0 }, pos: { x: 0, y: 0, z: 6 }, speed: 0 }, e, fig: f, focus: false, talk: false, near: 0, tp: { x: 1.2, y: 1.2, z: 6 }, low: false, light: none, ripple: none, rel: { yaw: 0.2, pitch: 0, dist: 6 } };
    CK.setRoot(f, 0, T.sk.J[1], 0, 0, 0, 0);
    let moves = true;
    for (let i = 0; i < 48; i++) {
      env.t = c.t = i / 30;
      if (moves && H) { try { if (T.spec.motion && who !== 'traveller') T.spec.motion(f, c, st, e); else H.npcMotion(f, c, st, e); } catch (err) { moves = false; CK.setRoot(f, 0, T.sk.J[1], 0, 0, 0, 0); } }
      f.blink = 0; CK.pose(f, 1 / 30, env);
    }
    if (Math.abs(f.rp || 0) > 0.35) { const g = CK.instance(T); CK.setRoot(g, 0, T.sk.J[1], 0, 0, 0, 0); for (let i = 0; i < 40; i++) CK.pose(g, 1 / 30, env); Object.assign(f, g); } // who lies along her flight stands up for her picture
    if (CK.EXPR && CK.EXPR.smile) f.expr = CK.EXPR.smile;
    if (paper && WB.actors && WB.actors.dress) WB.actors.dress(paper, f); // [cast] 8r the paper she wears with its own print
    // the reader stands 18° beside where her FACE looks
    const i = f.type.nameIdx.head, J = T.sk.J, p = CK.bonePoint(f, 'head', J[i * 3], J[i * 3 + 1], J[i * 3 + 2], [0, 0, 0]), v = CK.bonePoint(f, 'head', J[i * 3], J[i * 3 + 1], J[i * 3 + 2] + 1, [0, 0, 0]), r = T.sk.rad[i];
    const az = Math.atan2(v[0] - p[0], v[2] - p[2]) + (view ? Math.PI - 0.42 : 0.32), b = dressed(T, coat, () => CK.cut(f, az, 0, true)), box = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }, tri = new Float32Array(6000 * 12), n = CK.emit(tri, 0, 0, 0, 1, 0, 0, 6000);
    if (n > 20 && Number.isFinite(box.x0)) {
      const hx = -(p[0] - f.rootP[0]) * Math.cos(az) + (p[2] - f.rootP[2]) * Math.sin(az), hy = p[1] - f.rootP[1] + r * 0.6; let wide = r;
      for (let t = 0; t < n * 12; t += 12) if (tri[t + 11] > 0.5) for (let k = 0; k < 6; k += 2) if (tri[t + k + 1] > hy - r * 0.2) wide = Math.max(wide, Math.abs(tri[t + k] - hx)); // hat, ears, parasol: how far they reach at the height of her face
      let top = -1e9; for (let t = 0; t < n * 12; t += 12) top = Math.max(top, tri[t + 1], tri[t + 3], tri[t + 5]);
      q = Object.assign(box, { n, tri: tri.slice(0, n * 12), head: [hx, hy, r], wide, over: top > box.y1 + 0.05 }); // [guide] over: something of hers goes on upwards out of the picture (the threads of the loom)
    }
  }
  people.set(slot, q); return q;
}
/** Draw her in another paper: the cape, its hem and the scarf, the print on it. Only for this picture; her own palette is put back. */
function dressed(T, coat, draw) {
  if (!coat) return draw();
  const keep = T.pal, un = (s) => { const n = parseInt(s.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; }, dim = (c) => c.map((v) => v * 0.68);
  const [cape, trim, print] = coat.map(un); T.pal = Object.assign({}, keep, { cape, cape_: dim(cape), red: trim, red_: dim(trim), print, print_: dim(print) });
  try { return draw(); } finally { T.pal = keep; }
}

// ------------------------------------------------------------------ animals
const POSE = { crane: ['wader', 'crane'], egret: ['egret', 'crane'], bluebird: ['small', 'blue'], finch: ['small', 'finch'], kite: ['small', 'sparrow'], paper: ['paper', 'gold'], deer: ['deer', 'deer'], fox: ['fox', 'fox'],
  hare: ['hare', 'hare'], squirrel: ['squirrel', 'squirrel'], cat: ['cat', 'catO'], koi: ['koi', 'koi', 0.95], frog: ['frog', 'frog', 0.5], kun: ['kun', 'crane', 0.28] };
let herd = null, whale = null;
const hasBeast = (kind) => !!(WB.lifeMesh && POSE[kind]);
/** The folded sheets of one kind from three quarters, each facet one flat tone by its own slope, painted from far to near. */
function fold(kind) {
  if (beasts.has(kind)) return beasts.get(kind);
  let q = null; const LM = WB.lifeMesh, P = POSE[kind];
  if (LM && P) {
    const m = kind === 'kun' ? whale || (whale = LM.kun()) : herd || (herd = LM.creatures()), g = LM.GROUP[P[0]], own = LM.paper[P[1]] || [0.8, 0.8, 0.8];
    const az = P[2] !== undefined && kind !== 'kun' ? 0.9 : 1.05, el = P[2] === undefined ? 0.16 : P[2], sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el), F = [];
    // the eye stands at azimuth az (0 = before its nose), el above it: x to the right of the picture, y up, d toward the eye
    const X = (i) => m.pos[i * 3] * ca - m.pos[i * 3 + 2] * sa, Y = (i) => -(m.pos[i * 3] * sa + m.pos[i * 3 + 2] * ca) * se + m.pos[i * 3 + 1] * ce, Z = (i) => (m.pos[i * 3] * sa + m.pos[i * 3 + 2] * ca) * ce + m.pos[i * 3 + 1] * se;
    const box = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    for (let t = 0; t < m.idx.length; t += 3) {
      const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2]; if (Math.floor(m.uv[a * 2] / 16 + 1e-4) !== g) continue;
      const nx = m.nrm[a * 3], ny = m.nrm[a * 3 + 1], nz = m.nrm[a * 3 + 2], face = (nx * sa + nz * ca) * ce + ny * se, back = face < 0; if (back && !m.ex[a * 4 + 3]) continue;
      const s = back ? -1 : 1, up = ny * s, side = (nx * ca - nz * sa) * s, tone = Math.max(0.62, Math.min(1.12, 0.86 + 0.2 * up - 0.16 * side)), coat = m.ex[a * 4 + 1], w = m.col[a * 4 + 0];
      let r = coat > 0.01 ? own[0] * coat : w, gg = coat > 0.01 ? own[1] * coat : m.col[a * 4 + 1], bb = coat > 0.01 ? own[2] * coat : m.col[a * 4 + 2]; if (back) { r = 0.84 + 0.1 * r; gg = 0.82 + 0.1 * gg; bb = 0.78 + 0.1 * bb; }
      F.push([(Z(a) + Z(b) + Z(c)) / 3, X(a), Y(a), X(b), Y(b), X(c), Y(c), Math.sqrt(r * tone), Math.sqrt(gg * tone), Math.sqrt(bb * tone)]);
      for (const i of [a, b, c]) { box.x0 = Math.min(box.x0, X(i)); box.x1 = Math.max(box.x1, X(i)); box.y0 = Math.min(box.y0, Y(i)); box.y1 = Math.max(box.y1, Y(i)); }
    }
    F.sort((u, v) => u[0] - v[0]);
    const tri = new Float32Array(F.length * 12); F.forEach((v, i) => { tri.set([v[1], v[2], v[3], v[4], v[5], v[6], 0, 1, v[7], v[8], v[9], 1], i * 12); });
    if (F.length > 8) q = Object.assign(box, { n: F.length, tri, head: null });
  }
  beasts.set(kind, q); return q;
}

// ------------------------------------------------------------------ the picture
/** Lay shape q on ctx: k px per metre, (cx, cy) of the shape at (px, py) of the canvas. o {border px, shadow (css colour: the outline only)}. */
function lay(ctx, q, k, cx, cy, px, py, o) {
  const T = q.tri, X = (x) => px + (x - cx) * k, Y = (y) => py - (y - cy) * k, path = (i) => { const a = i * 12; ctx.moveTo(X(T[a]), Y(T[a + 1])); ctx.lineTo(X(T[a + 2]), Y(T[a + 3])); ctx.lineTo(X(T[a + 4]), Y(T[a + 5])); ctx.closePath(); };
  ctx.lineJoin = 'round';
  // the sheet it is cut from: every piece grown by the border, white, with one soft shade under it
  ctx.beginPath(); for (let i = 0; i < q.n; i++) if (T[i * 12 + 11] > 0.5) path(i);
  if (o.shadow) { ctx.fillStyle = ctx.strokeStyle = o.shadow; ctx.lineWidth = 1.2; ctx.fill(); ctx.stroke(); return; }
  if (o.border > 0) { ctx.save(); ctx.shadowColor = 'rgba(44,36,66,.28)'; ctx.shadowBlur = o.border; ctx.shadowOffsetY = o.border * 0.55; ctx.fillStyle = ctx.strokeStyle = '#fffdf6'; ctx.lineWidth = o.border * 2; ctx.stroke(); ctx.restore(); ctx.fillStyle = '#fffdf6'; ctx.fill(); }
  let last = '';
  for (let i = 0; i < q.n;) { // runs of one colour become one path: fewer calls, no seams inside a piece
    const a = i * 12, kind = T[a + 11], col = kind > 0.5 ? css(T[a + 8] * T[a + 8], T[a + 9] * T[a + 9], T[a + 10] * T[a + 10]) : 'rgba(30,22,48,' + T[a + 7].toFixed(2) + ')';
    ctx.beginPath(); let j = i;
    do { path(j); j++; } while (j < q.n && T[j * 12 + 11] === kind && T[j * 12 + 8] === T[a + 8] && T[j * 12 + 9] === T[a + 9] && T[j * 12 + 10] === T[a + 10]);
    if (col !== last) { ctx.fillStyle = ctx.strokeStyle = last = col; }
    ctx.fill('nonzero'); if (kind > 0.5) { ctx.lineWidth = 0.7; ctx.stroke(); }
    i = j;
  }
}
/** Head and shoulders leaning out of a dyed window with a white rim; without a window the whole figure. */
function paint(cv, q, o) {
  const dpr = Math.min(2.5, Math.max(1, root.devicePixelRatio || 1)), w = o.w, h = o.h; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d'); if (!ctx || !q) return; ctx.scale(dpr, dpr);
  const shade = o.shadow ? (typeof o.shadow === 'string' ? o.shadow : '#cfc9d8') : '', bd = o.border === undefined ? Math.max(1.5, h * 0.028) : o.border;
  if (o.crop === 'bust' && q.head) {
    const m = 3, top = h * 0.2, r = Math.min(w, h) * 0.16, X = m, Y = top, W = w - 2 * m, HH = h - top - m - 1, box = (g) => { ctx.beginPath(); const x = X + g, y = Y + g, ww = W - 2 * g, hh = HH - 2 * g, rr = Math.max(1, r - g); ctx.moveTo(x + rr, y); ctx.arcTo(x + ww, y, x + ww, y + hh, rr); ctx.arcTo(x + ww, y + hh, x, y + hh, rr); ctx.arcTo(x, y + hh, x, y, rr); ctx.arcTo(x, y, x + ww, y, rr); ctx.closePath(); };
    if (!shade) { ctx.save(); ctx.shadowColor = 'rgba(44,36,66,.26)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.5; ctx.fillStyle = '#fffdf6'; box(0); ctx.fill(); ctx.restore(); box(2.2); ctx.fillStyle = o.dye || '#a9d8e4'; ctx.fill(); }
    else { box(1); ctx.setLineDash([4, 3.5]); ctx.lineWidth = 1.3; ctx.strokeStyle = shade; ctx.stroke(); ctx.setLineDash([]); }
    const k0 = (h * 0.5) / (q.head[2] * 2.35), cx = q.head[0], cy = q.head[1], fit = Math.min((h * 0.47 - bd - 2) / (q.y1 - cy), (w / 2 - bd - 1) / q.wide), k = Math.max((q.y1 - cy > 4 * q.head[2] ? 0.45 : 0.74) * k0, Math.min(k0, fit)), out = k <= fit + 1e-6; // (a hare's ears are allowed to make its head small)
    ctx.save(); // hat and ears lean out over the rim; what is too large for that (a parasol, a loom's threads) stays inside the window
    if (out) { ctx.beginPath(); ctx.rect(0, 0, w, top + r); ctx.rect(X + 2.2, top + r, W - 4.4, HH - 2.2 - r); } else box(2.2);
    ctx.clip(); lay(ctx, q, k, cx, cy, w / 2, h * (out ? 0.47 : 0.53), { border: bd, shadow: shade }); ctx.restore();
    return;
  }
  const pad = bd + 2, k = Math.min((w - 2 * pad) / Math.max(1e-3, q.x1 - q.x0), (h - 2 * pad) / Math.max(1e-3, q.y1 - q.y0)) * (q.over ? 0.88 : 1);
  lay(ctx, q, k, (q.x0 + q.x1) / 2, q.y0, w / 2, h - pad, { border: bd, shadow: shade });
  if (q.over) { const g = ctx.createLinearGradient(0, 0, 0, h * 0.15); g.addColorStop(0, '#000'); g.addColorStop(0.15, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h * 0.15); ctx.globalCompositeOperation = 'source-over'; } // [guide] … and fades there instead of being cut
}
// one picture a frame, so that a page of twenty never holds the game up
const queue = []; let busy = false;
function run() { const j = queue.shift(); if (j) { try { j(); } catch (e) { console.warn('figure', e); } } if (queue.length) root.requestAnimationFrame(run); else busy = false; }
function later(f) { queue.push(f); if (!busy) { busy = true; root.requestAnimationFrame(run); } }
function canvas(get, o) {
  const cv = root.document.createElement('canvas'); cv.className = 'fig' + (o.cls ? ' ' + o.cls : ''); cv.style.width = o.w + 'px'; cv.style.height = o.h + 'px';
  if (o.label) { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', o.label); } else cv.setAttribute('aria-hidden', 'true');
  later(() => paint(cv, get(), o)); return cv;
}
const dyeOf = (who) => { const Q = WB.colour && WB.colour.FOLK && WB.colour.FOLK[who], L = Q && (Q.second || Q.main); if (!L || !Array.isArray(L)) return ''; const c = WB.colour.lin([Math.max(0.78, Math.min(0.9, L[0] + 0.28)), Math.min(0.09, (L[1] || 0) * 0.75 + 0.02), L[2] || 230]); return css(c[0], c[1], c[2]); };
const person = (who, o) => canvas(() => shape(who, o), Object.assign({ w: 60, h: 72, crop: 'bust', dye: dyeOf(who) }, o));
const beast = (kind, o) => canvas(() => fold(kind), Object.assign({ w: 96, h: 70 }, o));

WB.figure = { person, beast, has, hasBeast, shape, fold, paint, lay };
})(typeof globalThis !== 'undefined' ? globalThis : this);
