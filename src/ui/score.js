/* WB.scoreUi — how a song played well LOOKS: rank stamps, tier chips, the curve of a run, early ↔ late, the three requests, the
   day's song (docs/api/ui.md §score · contract with the simulation: docs/api/score.md). Owner: door. Shared by the stage door
   (select.js), the result card (result.js), the song's ticket (rhythm.js) and the keeper's page (journal.js, guarded).
   Everything is drawn in code, on paper; no game state is kept here. Every field of WB.score is read defensively: while a part
   is missing its place stays empty and nothing breaks.
   A: stamp(rankId, px, o) → SVG · chip(tier, level, o) → element · asksRow(who, o) → element · tiers() · tier(id) · ranks() · rankOf(pts)
      level(chart, keeper, tier) → 1…15 | 0 (at once, may take 0.2 s) · levelSoon(chart, keeper, tier, first) → n | 0 + onlevel(chart, keeper, tier, n, left) later · levelStop() · density(chart, keeper, tier, n) → [per s] · opened(track, keeper, tier) → true | reason text
      records() · best(track, keeper, tier) → {pts, rank, chain, full, flawless, curve, grades} | null · asks(who) → [{text, done}]
      pts(n) '412 350' · delta(n) '+1 240' · ms(n) '晚 38 毫秒' · curve(review, chart, o) → element · hist(review, o) → element
      pauseRow(card, sim, go) (a paused duel's own buttons) · offer({track}) (the slip after a fall; R held 0.4 s = WB.game.restart('same'))
      weakest(review, chart) → {song, text} | null · daily() → {…} | null · dailyMark(review) · digits(n) → element with .set(v) · dev */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
const NS = 'http://www.w3.org/2000/svg';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
const s$ = (tag, attrs, cls) => { const e = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (cls) e.setAttribute('class', cls); return e; };
const S = () => WB.score || null;

// ------------------------------------------------------------------ ranks and tiers
const RANKS = [{ id: 'yi', ch: '逸', min: 980000, clean: true }, { id: 'shen', ch: '神', min: 940000 }, { id: 'jing', ch: '精', min: 860000 }, { id: 'neng', ch: '能', min: 720000 }, { id: 'xi', ch: '习', min: 0 }];
const TIERS = [{ id: 'easy', ch: '缓' }, { id: 'normal', ch: '平' }, { id: 'hard', ch: '急' }, { id: 'wild', ch: '狂' }];
const ranks = () => (S() && S().RANKS) || RANKS;
/** The tiers the simulation can play now (hard and wild once WB.sim.profiles has them). */
function tiers() { const P = (WB.sim && WB.sim.profiles) || {}; return ((S() && S().TIERS) || TIERS).filter((t) => P[t.id]); }
const tier = (id) => ((S() && S().TIERS) || TIERS).find((t) => t.id === id) || TIERS[1];
const rank = (id) => ranks().find((r) => r.id === id) || null;
function rankOf(p) { const R = ranks(); for (const r of R) if (p >= r.min && !r.clean) return r.id; return R[R.length - 1].id; }
const rankAt = (id) => { const R = ranks(), i = R.findIndex((r) => r.id === id); return i < 0 ? 0 : R.length - i; }; // 0 = none, 5 = 逸
const FIELD = { yi: '#d8412c', shen: '#d8412c', jing: '#23897f', neng: '#3c4a94', xi: '#6f6b88' };

let stampN = 0;
/** The outline of a rank's seal: each rank has its own shape as well as its own colour. 120 × 120. */
function outline(id, r, g) { // g: how much larger (the dent round it)
  const P = [], c = 60, w = (a) => (r() - 0.5) * a;
  if (id === 'yi') for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2 - Math.PI / 2, q = Math.abs(Math.cos(2.5 * (a + Math.PI / 2))), R = 41 + 13 * Math.pow(q, 0.55) + g; P.push([c + Math.cos(a) * R + w(1), c + Math.sin(a) * R + w(1)]); } // a plum blossom
  else if (id === 'shen') for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, R = 52 + g; P.push([c + Math.cos(a) * R + w(2.4), c + Math.sin(a) * R + w(2.4)]); }
  else {
    const k = id === 'jing' ? 17 : 4, a = 10 - g, b = 110 + g, q = [[a + k, a], [b - k, a], [b, a + k], [b, b - k], [b - k, b], [a + k, b], [a, b - k], [a, a + k]];
    for (let i = 0; i < 8; i++) { const u = q[i], v = q[(i + 1) % 8], n = i % 2 ? 1 : 5; for (let j = 0; j < n; j++) P.push([u[0] + (v[0] - u[0]) * j / n + w(2.2), u[1] + (v[1] - u[1]) * j / n + w(2.2)]); }
  }
  return P.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('') + 'Z';
}
/** A rank as a stamped seal: one brush character in its own colour and shape. o = {dent: the paper gives under it, label: true → aria text}. */
function stamp(id, px, o) {
  o = o || {}; const R = rank(id), seed = WB.ui ? WB.ui.rng('rank' + id + (o.seed || '')) : Math.random, uid = 'drs' + (++stampN), col = FIELD[id] || FIELD.xi, hollow = id === 'xi';
  const svg = s$('svg', { viewBox: '0 0 120 120', width: px || 40, height: px || 40, role: 'img', 'aria-label': rankName(id) }, 'dr-stamp r-' + id);
  if (!R) return svg;
  const d = outline(id, WB.ui ? WB.ui.rng('rank' + id) : seed, 0);
  if (o.dent) { // the sheet pressed in round the seal: a shaded rim at the upper left, a lit one at the lower right
    const q = outline(id, WB.ui.rng('dent' + id), 5);
    svg.appendChild(s$('path', { d: q, fill: 'rgba(116,88,48,.16)' }));
    svg.appendChild(s$('path', { d: q, fill: 'none', stroke: '#fff', 'stroke-width': 3, transform: 'translate(1.6 1.8)', opacity: 0.95 }));
    svg.appendChild(s$('path', { d: q, fill: 'none', stroke: 'rgba(92,66,32,.3)', 'stroke-width': 2.4, transform: 'translate(-.8 -.9)' }));
  }
  const defs = s$('defs'), mask = s$('mask', { id: uid, maskUnits: 'userSpaceOnUse' }); mask.appendChild(s$('rect', { x: -10, y: -10, width: 140, height: 140, fill: '#fff' }));
  for (let i = 0; i < 16; i++) { const x = 8 + seed() * 104, y = 8 + seed() * 104; mask.appendChild(s$('ellipse', { cx: x.toFixed(1), cy: y.toFixed(1), rx: (0.5 + seed() * 2).toFixed(1), ry: (0.4 + seed() * 1.2).toFixed(1), fill: '#000', transform: 'rotate(' + (seed() * 180 | 0) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')' })); }
  defs.appendChild(mask); svg.appendChild(defs);
  const g = s$('g', { mask: 'url(#' + uid + ')' });
  g.appendChild(s$('path', hollow ? { d, fill: 'rgba(255,255,255,.55)', stroke: col, 'stroke-width': 6 } : { d, fill: col }));
  if (id === 'yi' || id === 'shen') g.appendChild(s$('path', { d, fill: 'none', stroke: id === 'yi' ? '#ffd37a' : '#ffe9d6', 'stroke-width': id === 'yi' ? 3.6 : 2.2, transform: 'translate(60 60) scale(.88) translate(-60 -60)' }));
  const t = s$('text', { x: 60, y: 62, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': id === 'yi' ? 62 : 72, fill: hollow ? col : id === 'yi' ? '#ffe9b4' : '#fff6e6', transform: 'rotate(' + ((seed() - 0.5) * 5).toFixed(1) + ' 60 60)' }, 'dr-ch'); t.textContent = R.ch;
  g.appendChild(t); svg.appendChild(g);
  return svg;
}
function rankName(id) { const n = T('door.rank.' + id); return n === 'door.rank.' + id ? '' : n; }

/** A tier and its number as one small paper tag. o = {closed: bool, big: bool, on: bool} */
function chip(id, lv, o) {
  o = o || {}; const t = tier(id), c = h('span', 'dr-chip t-' + t.id + (o.closed ? ' closed' : '') + (o.big ? ' big' : ''));
  c.append(h('b', '', t.ch)); if (lv > 0) c.append(h('i', 'num', String(lv)));
  const nm = T('door.tier.' + t.id); c.title = nm + (lv > 0 ? ' ' + lv : ''); return c;
}

// ------------------------------------------------------------------ levels, density, what is open
const memo = new Map();
const keyOf = (c, k, t) => c.id + '|' + (c.dur | 0) + '|' + k + '|' + t + '|' + (S() ? 1 : 0);
function level(chart, keeper, t) {
  if (!chart) return 0; const k = 'l' + keyOf(chart, keeper, t); if (memo.has(k)) return memo.get(k);
  let n = 0;
  try { const L = S() && S().level ? S().level(chart, keeper, t) : null; n = L ? clamp(Math.round(typeof L === 'number' ? L : L.n), 1, 15) : 0; } catch (e) { n = 0; }
  if (!n) { const d = density(chart, keeper, t, 48); let a = 0; for (const x of d) a += x / d.length; n = clamp(Math.round(1 + a * 2.6), 1, 15); }
  memo.set(k, n); return n;
}
/* A level costs a dry walk of her whole performance (20–300 ms the first time). The door asks for dozens: they are worked out one at a time
   between frames, the piece in hand first, and told to the listener; what is known comes back at once. */
const want = new Map(); let wantT = 0, wantNew = true; // wantNew: the card is still unrolling, the first walk waits for it
const known = (c, k, t) => (c ? memo.get('l' + keyOf(c, k, t)) || 0 : 0);
function levelSoon(c, k, t, first) {
  if (!c) return 0; const n = known(c, k, t); if (n) return n;
  const id = keyOf(c, k, t); if (!want.has(id) || first) { want.delete(id); want.set(id, { c, k, t, first: !!first }); }
  if (!wantT) { wantT = setTimeout(work, wantNew ? 260 : 24); wantNew = false; } return 0;
}
function work() {
  wantT = 0; let id = null; for (const [q, o] of want) { if (id === null) id = q; if (o.first) { id = q; break; } } if (id === null) return;
  const o = want.get(id); want.delete(id); const n = level(o.c, o.k, o.t); if (api.onlevel) api.onlevel(o.c, o.k, o.t, n, want.size); if (want.size && !wantT) wantT = setTimeout(work, 24);
}
/** Nobody looks at the door any more: what is still open is left. */
const levelStop = () => { want.clear(); clearTimeout(wantT); wantT = 0; wantNew = true; };
/** Arrivals per second in each of n equal pieces of the song. From WB.score.density when it is there, else read off the chart: beats that sound, + eighths (hard), + sixteenths (wild). */
function density(chart, keeper, t, n) {
  n = n || 96; const k = 'd' + n + keyOf(chart, keeper, t); if (memo.has(k)) return memo.get(k);
  let out = null; try { const D = S() && S().density ? S().density(chart, keeper, t, n) : null; if (D && D.length) out = Array.from(D); } catch (e) { out = null; }
  if (!out) {
    out = new Array(n).fill(0); const w = chart.dur / n, hit = new Set(), E = chart.events || [], grain = { easy: 1, normal: 1, hard: 2, wild: 4 }[t] || 1, keep = { easy: 0.62, normal: 0.85, hard: 1, wild: 1 }[t] || 1;
    for (const e of E) { if (e.sub % (4 / grain)) continue; const q = e.beat * 4 + e.sub; if (!hit.has(q)) { hit.add(q); out[clamp(Math.floor(e.t / w), 0, n - 1)] += keep / w; } }
  }
  memo.set(k, out); return out;
}
const tempoMemo = new Map();
/** The tempo of a piece as she plays it: {lo, hi} (it may rise from tune to tune) | null for free music. */
function tempo(chart) {
  if (!chart || !chart.beats || chart.free) return null; const k = chart.id + '|' + chart.dur; if (tempoMemo.has(k)) return tempoMemo.get(k);
  const v = (chart.songs || []).map((s) => { const d = []; let p = -1; for (const t of chart.beats) { if (t < s.t0) continue; if (t >= s.t1) break; if (p >= 0) d.push(t - p); p = t; } d.sort((x, y) => x - y); return d.length ? 60 / d[d.length >> 1] : 0; }).filter((x) => x > 0);
  const r = v.length ? { lo: Math.round(Math.min(...v)), hi: Math.round(Math.max(...v)) } : null; tempoMemo.set(k, r); return r;
}
/** '96–148 拍/分' | '120 拍/分' */
function tempoWords(chart, bpm) { const r = tempo(chart); return T('select.bpm', !r ? Math.round(bpm || 0) : r.hi - r.lo > 3 ? r.lo + '–' + r.hi : r.hi); }
/** The bars that stand for a piece: the first ones of its strongest stretch, twenty to thirty seconds, cut at bar lines. → {t0, t1} */
function stretch(c) {
  const B = c.beats || [], m = c.meter || 4, dur = c.dur || 60; let s = null;
  for (const x of c.sections || []) if (x.kind === 'peak' && x.t1 - x.t0 > 8 && (!s || x.level > s.level + 0.03)) s = x;
  const at = s ? s.t0 : dur * 0.35; if (c.free || B.length < 6 * m) return { t0: at, t1: Math.min(dur - 0.2, at + 26) };
  const o = WB.chart.at(c, at + 0.05, {}), i = o.i - o.inBar, bt = (k) => WB.chart.beatTime(c, k), a = bt(i); let n = 4 * m; while (bt(i + n + 4 * m) - a < 30 && bt(i + n + 4 * m) < dur - 0.3) n += 4 * m;
  return { t0: Math.max(0, a), t1: Math.min(dur - 0.05, bt(i + n)) };
}
const kept = { at: -1e9, sim: null };
/** The world she plays from: the running journey, on the title page the saved one. */
function world() {
  const G = WB.game; if (!G || !G.sim) return { records: {} };
  if (G.state && G.state() === 'menu' && WB.save) { const now = performance.now(); if (now - kept.at > 700) { kept.at = now; kept.sim = null; try { const p = WB.save.peek ? WB.save.peek() : WB.save.load(); kept.sim = (p && p.sim) || null; } catch (e) { /* no save */ } } if (kept.sim) return kept.sim; } // (read once for a whole list of rows)
  return G.sim() || { records: {} };
}
const records = () => world().records || {};
const recKey = (track, keeper, t) => String(track).slice(0, 80) + '|' + keeper + '|' + t;
function best(track, keeper, t) { const r = records()[recKey(track, keeper, t)]; if (!r) return null; const q = r.score || null; return { pts: q ? q.pts | 0 : 0, rank: q ? q.rank : null, chain: q ? q.chain | 0 : r.combo | 0, full: !!(q && q.full), flawless: !!(q && q.flawless), curve: q ? uncurve(q.curve) : null, grades: r.grades || [null, null, null], plays: r.plays | 0 }; }
/** The best of one piece over all keepers (and tiers): what its row in the list shows. */
function bestOf(track) { let b = null; const R = records(); for (const k in R) { const p = k.split('|'); if (p[0] !== String(track).slice(0, 80)) continue; const q = R[k].score; if (q && (!b || q.pts > b.pts)) b = { pts: q.pts | 0, rank: q.rank, keeper: p[1], tier: p[2] || 'normal', full: !!q.full, flawless: !!q.flawless }; } return b; }
function uncurve(c) { if (!c) return null; if (typeof c !== 'string') return Array.from(c); const o = []; for (let i = 0; i + 1 < c.length; i += 2) o.push(parseInt(c.substr(i, 2), 36) / 1295 * 1e6); return o.length ? o : null; }
/** true, or the plain sentence that says what opens this tier. */
function opened(track, keeper, t) {
  if (t === 'easy' || t === 'normal') return true;
  let r = true; try { if (S() && S().open) r = S().open(records(), track, keeper, t); } catch (e) { r = true; }
  if (r === true || r === undefined) return true;
  const k = r && r.need, s = k ? T(k, ...(r.args || [])) : ''; return s && s !== k ? s : T('door.need.' + t);
}

/* What is still closed when a song begins; the card says what this run has opened. */
let shutWas = null;
function markShut(track, keeper) { shutWas = { track, keeper, shut: tiers().map((t) => t.id).filter((t) => opened(track, keeper, t) !== true) }; }
const newlyOpen = (track, keeper) => dev.open || (shutWas && shutWas.track === track && shutWas.keeper === keeper ? shutWas.shut.filter((t) => opened(track, keeper, t) === true) : []);

// ------------------------------------------------------------------ numbers in words
const pts = (n) => { const s = String(Math.max(0, Math.round(n || 0))); return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
const delta = (n) => (n < 0 ? '−' : '+') + pts(Math.abs(Math.round(n)));
const ms = (n) => (Math.abs(n) < 3 ? T('door.even') : T(n < 0 ? 'door.early' : 'door.late', Math.round(Math.abs(n))));
/** Seven figures that roll like the wheels of a counter: .set(v) moves only the wheels that change (transform, no layout). */
function digits(n) {
  const e = h('span', 'dr-digits num'); e.setAttribute('aria-hidden', 'true'); const w = [], cur = [];
  for (let i = 0; i < n; i++) { const c = h('span', 'dr-dg'), r = h('span', 'dr-reel'); for (let k = 0; k < 10; k++) r.appendChild(h('i', '', String(k))); c.appendChild(r); if ((n - i) % 3 === 0 && i) c.classList.add('gap'); e.appendChild(c); w.push(r); cur.push(-1); }
  let was = -1;
  e.set = (v) => {
    v = Math.max(0, Math.round(v)); if (v === was) return; was = v; let q = v, lead = true;
    for (let i = n - 1; i >= 0; i--) { const g = q % 10; q = (q - g) / 10; if (cur[i] !== g) { cur[i] = g; w[i].style.transform = 'translate3d(0,' + -g * 10 + '%,0)'; } }
    for (let i = 0; i < n; i++) { if (cur[i] || i === n - 1) lead = false; if (w[i]._z !== lead) { w[i]._z = lead; w[i].parentNode.classList.toggle('z', lead); } }
  };
  e.set(0); return e;
}

// ------------------------------------------------------------------ the curve of a run
/** How well each 64th was played, 0…1 (−1 = nothing came). From review.share when the simulation gives it, else from the steps of the earned points. */
function shares(own, curve, other) {
  if (own && own.length) return Array.from(own);
  if (!curve || !curve.length) return null;
  const n = curve.length, g = new Array(n), q = other && other.length === n ? other : null; let up = true;
  for (let i = 1; i < n; i++) if (curve[i] < curve[i - 1] - 1) up = false;
  if (!up) { const m = Math.max(1, ...curve); return Array.from(curve, (v) => clamp(v / (m > 1.5 ? 1e6 : 1), 0, 1)); } // a projected pace, not a sum
  for (let i = 0; i < n; i++) g[i] = Math.max(0, curve[i] - (i ? curve[i - 1] : 0), q ? q[i] - (i ? q[i - 1] : 0) : 0);
  return g.map((_, i) => { let m = 0; for (let k = Math.max(0, i - 5); k <= Math.min(n - 1, i + 5); k++) m = Math.max(m, g[k]); const v = Math.max(0, curve[i] - (i ? curve[i - 1] : 0)); return m > 0 ? clamp(v / m, 0, 1) : -1; });
}
function smooth(a) { const n = a.length, o = new Array(n); let last = Math.max(0, a.find((v) => v >= 0) || 0); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -2; k <= 2; k++) { const v = a[i + k]; if (v === undefined || v < 0) continue; const q = 3 - Math.abs(k); s += v * q; w += q; } o[i] = last = w ? s / w : last; } return o; }
const CW = 460, CH = 120;
/** The line over the stretch where anything came (raw < 0 = nothing did): `foot` closes it down to the ground. null when nothing came at all. */
function line(raw, foot) {
  const n = raw.length; let i0 = 0, i1 = n - 1; while (i0 < n && !(raw[i0] >= 0)) i0++; while (i1 > i0 && !(raw[i1] >= 0)) i1--; if (i0 >= n) return null;
  const a = smooth(raw), X = (i) => (i + 0.5) / n * CW, Y = (v) => 8 + (1 - v) * (CH - 14), xa = i0 ? X(i0) - CW / n / 2 : 0, xb = i1 < n - 1 ? X(i1) + CW / n / 2 : CW, f = (v) => v.toFixed(1);
  let d = 'M' + f(xa) + ',' + (foot ? CH + ' L' + f(xa) + ',' : '') + f(Y(a[i0])); for (let i = i0 + 1; i <= i1; i++) d += ' Q' + f(X(i - 1)) + ',' + f(Y(a[i - 1])) + ' ' + f((X(i - 1) + X(i)) / 2) + ',' + f((Y(a[i - 1]) + Y(a[i])) / 2);
  return d + ' L' + f(xb) + ',' + f(Y(a[i1])) + (foot ? ' L' + f(xb) + ',' + CH + ' Z' : '');
}
/** The run over the piece: its sections as paper hills behind, the best run dashed, the weakest stretch hatched. o = {practice} */
function curve(rv, chart, o) {
  const box = h('div', 'dr-curve'), svg = s$('svg', { viewBox: '0 0 ' + CW + ' ' + CH, preserveAspectRatio: 'none', 'aria-hidden': 'true' }); o = o || {};
  const dur = (chart && chart.dur) || 1, X = (t) => clamp(t / dur, 0, 1) * CW;
  for (const s of (chart && chart.sections) || []) { const y = CH - (0.22 + 0.6 * (s.level || 0)) * CH * (s.kind === 'break' ? 0.55 : 1), a = X(s.t0), b = X(s.t1); svg.appendChild(s$('path', { d: `M${a.toFixed(1)},${CH} L${a.toFixed(1)},${(y + 6).toFixed(1)} Q${((a + b) / 2).toFixed(1)},${(y - 6).toFixed(1)} ${b.toFixed(1)},${(y + 6).toFixed(1)} L${b.toFixed(1)},${CH} Z`, 'vector-effect': 'non-scaling-stroke' }, 'sec k-' + (s.kind || 'build'))); }
  const mine = shares(rv.share, rv.curve, rv.best), old = shares(rv.shareBest, rv.best, rv.curve);
  const W = weakest(rv, chart);
  if (W && W.t1 > W.t0) svg.appendChild(s$('rect', { x: X(W.t0).toFixed(1), y: 0, width: Math.max(6, X(W.t1) - X(W.t0)).toFixed(1), height: CH }, 'dip'));
  for (const s of ((chart && chart.songs) || []).slice(1)) svg.appendChild(s$('path', { d: 'M' + X(s.t0).toFixed(1) + ',0 V' + CH, 'vector-effect': 'non-scaling-stroke' }, 'mv'));
  const lo = old && line(old), lm = mine && line(mine); if (lo) svg.appendChild(s$('path', { d: lo, 'vector-effect': 'non-scaling-stroke' }, 'old'));
  if (lm) { const g = s$('g', null, 'run'); g.appendChild(s$('path', { d: line(mine, true) }, 'area')); g.appendChild(s$('path', { d: lm, 'vector-effect': 'non-scaling-stroke' }, 'mine')); svg.appendChild(g); }
  box.appendChild(svg);
  const lb = h('div', 'dr-mvs'); ((chart && chart.songs) || []).forEach((s, i) => { const e = h('span', '', T('select.mv.' + (i + 1))); e.style.left = ((s.t0 + s.t1) / 2 / dur * 100).toFixed(1) + '%'; if (typeof o.practice === 'number' && o.practice !== i) e.classList.add('off'); lb.appendChild(e); });
  box.appendChild(lb);
  if (W && W.t1 > W.t0) { const f = h('b', 'dr-flag', T('door.dip.flag')); f.style.left = clamp((W.t0 + W.t1) / 2 / dur * 100, 5, 95).toFixed(1) + '%'; box.appendChild(f); }
  const lg = h('div', 'dr-legend'); lg.append(h('i', 'mine', T('door.curve.now'))); if (lo) lg.append(h('i', 'old', T('door.curve.best'))); box.appendChild(lg);
  return box;
}
/** The weakest stretch, in one plain sentence. */
function weakest(rv, chart) {
  const D = rv && rv.dip; if (!D || !chart || !chart.songs) return null;
  const n = 64, t0 = D.t0 !== undefined ? D.t0 : (D.from || 0) / n * chart.dur, t1 = D.t1 !== undefined ? D.t1 : ((D.to || 0) + 1) / n * chart.dur, m = (t0 + t1) / 2;
  let i = typeof D.song === 'number' ? D.song : 0; if (typeof D.song !== 'number') while (i < 2 && m >= chart.songs[i].t1) i++;
  const g = chart.songs[i], u = (m - g.t0) / Math.max(1, g.t1 - g.t0), part = T(u < 0.34 ? 'door.part.0' : u < 0.67 ? 'door.part.1' : 'door.part.2'), mv = T('door.mv.' + (i + 1)), mean = D.meanMs !== undefined ? D.meanMs : rv.meanMs;
  let text;
  if ((D.why === 'late' || D.why === 'early') && Math.abs(mean || 0) >= 3) text = T('door.dip.' + D.why, mv, part, Math.round(Math.abs(mean)));
  else text = T('door.dip.' + (D.why === 'hurt' ? 'hurt' : D.why === 'late' || D.why === 'early' ? D.why + '0' : D.n > 0 ? 'missedn' : 'missed'), mv, part, D.n || 0);
  return { song: i, t0, t1, text, why: D.why };
}
/** Early ↔ late: the answers in ten-millisecond steps, the 妙 window in gold, the mean as a red thread. */
function hist(rv) {
  const H = rv.hist || [], n = H.length || 41, box = h('div', 'dr-hist'), w = 260, ht = 54, svg = s$('svg', { viewBox: `0 0 ${w} ${ht}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const mid = (n - 1) / 2, X = (m) => (m / 10 + mid + 0.5) / n * w, top = Math.max(4, ...H), bw = w / n;
  svg.appendChild(s$('rect', { x: X(-55).toFixed(1), y: 0, width: (X(55) - X(-55)).toFixed(1), height: ht }, 'win'));
  for (let i = 0; i < n; i++) { const v = H[i] | 0; if (!v) continue; const y = Math.max(2.5, v / top * (ht - 8)), a = Math.abs(i - mid) * 10; svg.appendChild(s$('rect', { x: (i * bw + 0.6).toFixed(1), y: (ht - y).toFixed(1), width: (bw - 1.2).toFixed(1), height: y.toFixed(1), rx: 1.2 }, a <= 50 ? 'a' : a <= 110 ? 'b' : 'c')); }
  const mean = rv.meanMs || 0; svg.appendChild(s$('path', { d: `M${X(0).toFixed(1)},0 V${ht}`, 'vector-effect': 'non-scaling-stroke' }, 'zero'));
  if (rv.on || H.some((v) => v)) svg.appendChild(s$('path', { d: `M${X(clamp(mean, -195, 195)).toFixed(1)},0 V${ht}`, 'vector-effect': 'non-scaling-stroke' }, 'mean'));
  const ends = h('div', 'dr-ends'); ends.append(h('span', '', T('door.hist.early')), h('b', '', Math.abs(mean) < 3 ? T('door.mean0') : T('door.mean', ms(mean))), h('span', '', T('door.hist.late')));
  box.append(svg, ends); return box;
}

// ------------------------------------------------------------------ three requests
const askText = (k) => { const s = T(k); return s === k ? '' : s; };
function asks(who) {
  const A = S() && S().ASKS && S().ASKS[who]; if (!A) return null; let d = null;
  try { const w = world(), all = S().asks ? S().asks(w) : w.asks; d = all && all[who]; } catch (e) { d = null; }
  return A.map((a, i) => ({ id: a.id, text: askText(a.text || 'asks.' + who + '.' + (i + 1)), done: !!(d && d[i]) }));
}
/** Three lines with a box each, ticked when answered. o = {list: review.asks (what is new gets the 新 mark), title: bool} */
function asksRow(who, o) {
  o = o || {}; const L = o.list && o.list.length ? o.list.map((a) => ({ text: a.text ? (askText(a.text) || a.text) : askText('asks.' + who + '.' + ((a.i | 0) + 1)), done: !!a.done, fresh: !!a.new })) : asks(who), box = h('div', 'dr-asks');
  if (!L || !L.length) { box.hidden = true; return box; }
  if (o.title !== false) box.appendChild(h('h4', '', T('door.asks')));
  for (const a of L) { const p = h('p', 'dr-ask' + (a.done ? ' done' : '') + (a.fresh ? ' fresh' : '')); const b = h('i', 'dr-tick'); b.setAttribute('role', 'img'); b.setAttribute('aria-label', T(a.done ? 'door.ask.done' : 'door.ask.open')); p.append(b, h('span', '', a.text)); if (a.fresh && WB.ui) { const q = WB.ui.seal(T('result.new'), { size: 18, seed: 'ask' }); q.classList.add('dr-asknew'); p.appendChild(q); } box.appendChild(p); }
  return box;
}

// ------------------------------------------------------------------ the day's song (the date and the notebook are the screen's: windbell.daily.v1)
const DKEY = 'windbell.daily.v1';
const ymdOf = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const dstore = () => { try { const o = JSON.parse(root.localStorage.getItem(DKEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
let today = null, todayKey = '';
/** {ymd, date: '十二月廿二…', track, keeper, tier, twist, done, streak, best: {pts, rank}|null} | null (no WB.score, no pieces). */
function daily(met) {
  const F = S() && S().daily, L = WB.library; if (!F || !L) return null;
  const d = new Date(), ymd = ymdOf(d), tr = L.list().filter((e) => e.use !== 'ambient' && e.use !== 'cue' && e.audio !== false && (e.chart || e.kind === 'builtin')).map((e) => e.id), k = ymd + '|' + tr.length + '|' + (met || []).join();
  if (k !== todayKey) { // drawn once a day and kept: a piece added at noon does not change it
    todayKey = k; let q = null; try { q = JSON.parse(root.localStorage.getItem(DKEY + '.leaf') || 'null'); } catch (e) { q = null; }
    if (q && q.ymd === ymd && tr.includes(q.track)) today = q;
    else { try { today = F(ymd, { tracks: tr, met: met || ['xianyue'] }); if (today && L.status !== undefined) root.localStorage.setItem(DKEY + '.leaf', JSON.stringify({ ymd, track: today.track, keeper: today.keeper, tier: today.tier, twist: twistId(today.twist) })); } catch (e) { today = today || null; } }
  }
  if (!today) return null;
  const st = dstore(); let m = null; try { m = S().dailyMark ? S().dailyMark(st, ymd, null) : null; } catch (e) { m = null; }
  return Object.assign({}, today, { ymd, month: d.getMonth() + 1, day: d.getDate(), done: !!(m && m.done), streak: (m && m.streak) | 0, best: (m && m.best) || null });
}
function dailyMark(ymd, review) { if (!S() || !S().dailyMark || !review) return null; const st = dstore(); let r = null; try { r = S().dailyMark(st, ymd, review); root.localStorage.setItem(DKEY, JSON.stringify(st)); } catch (e) { return r; } return r; }
const twists = () => (S() && S().TWISTS) || [];
const twistId = (t) => (typeof t === 'string' ? t : t && t.id);
const twistName = (t) => { const id = twistId(t); if (!id) return ''; const s = T('door.twist.' + id); return s === 'door.twist.' + id ? (T('twist.' + id) === 'twist.' + id ? id : T('twist.' + id)) : s; };
const twistLine = (t) => { const id = twistId(t); if (!id) return ''; const s = T('door.twist.' + id + '.d'); return s === 'door.twist.' + id + '.d' ? '' : s; };

// ------------------------------------------------------------------ in a duel: the pause card's own row · R held · the slip after a fall
const titleOf = (track) => { const L = WB.library, e = L && L.find ? L.find(track) : null; if (e) return e.kind === 'file' ? e.title : WB.text.name(e.title); const m = WB.music && WB.music.get ? WB.music.get(track) : null; return m ? WB.text.name(m.title) : ''; };
const practised = (D) => { const p = D && D.practice; return typeof p === 'number' ? p : p && typeof p.movement === 'number' ? p.movement : -1; };
/** What a paused duel can do: the song so far, then 重打这一首 · 重打这一支 · 练这一支 · 换一首. go(kind) = WB.game.restart's kinds + 'other'. sim = null or no duel → the row goes. */
function pauseRow(card, sim, go) {
  const old = card.querySelector('.dr-prow'); if (old) old.remove();
  const D = sim && sim.phase === 'fight' ? sim.duel : null; card.classList.toggle('in-duel', !!D); if (!D) return null;
  const Q = sim.score, pr = practised(D), box = h('div', 'dr-prow'), hd = h('p', 'dr-phead'), who = WB.atlas ? WB.atlas.keeperName(D.id) : ''; if (Q && Q.rank) hd.appendChild(stamp(Q.rank, 46));
  const w = h('span', 'dr-pw'), l1 = h('span', 'l1'); l1.append(h('b', '', titleOf(D.track) || WB.text.name(D.chart && D.chart.title)), chip((Q && Q.tier) || sim.mode, (Q && Q.level) || level(D.chart, D.id, sim.mode))); w.appendChild(l1);
  w.appendChild(h('span', 'l2', [WB.text.name(who), T('door.mv.' + (D.song + 1)), Q ? pts(Q.pts) : ''].filter(Boolean).join(' · '))); hd.appendChild(w); box.appendChild(hd);
  const g = h('div', 'dr-pgrid'); for (const [k, t] of pr >= 0 ? [['same', 'door.again.prac'], ['whole', 'door.whole'], ['other', 'door.p.other']] : [['whole', 'door.p.whole'], ['song', 'door.p.song'], ['practice', 'door.p.prac'], ['other', 'door.p.other']]) { const b = h('button', 'wbtn', T(t)); b.type = 'button'; b.dataset.k = k; b.onclick = () => { if (WB.ui) WB.ui.sound('ui.pick'); go(k); }; g.appendChild(b); }
  box.append(g, h('p', 'dr-phint', T(onPad() ? 'door.p.hint.pad' : 'door.p.hint'))); card.insertBefore(box, card.querySelector('.menu-buttons')); return box;
}
const HOLD = 400; let slip = null, holdT = 0, offT = 0;
function slipBuild() {
  if (slip) return slip; slip = h('button', 'dr-hold'); slip.type = 'button'; slip.tabIndex = -1; { const w = h('span', 'w'); w.append(h('span', ''), h('small', '')); slip.append(h('kbd', 'cap', 'R'), w, h('i', 'bar')); }
  slip.onclick = () => { slipOff(); if (WB.game.restart) WB.game.restart('same'); }; (document.getElementById('hud') || document.body).appendChild(slip); return slip;
}
const words = (a, b) => { const w = slip.children[1]; w.children[0].textContent = a; w.children[1].textContent = b || ''; };
const onPad = () => !!(WB.input && WB.input.device && WB.input.device() === 'pad'), canR = () => { const G = WB.game; return !!(G && G.canRestart && G.canRestart() && !(G.held && G.held().length)); };
function holdOn() {
  slipBuild(); clearTimeout(offT); slip.children[0].textContent = onPad() ? 'L3 R3' : 'R'; if (!slip.classList.contains('offer')) words(T(onPad() ? 'door.hold.pad' : 'door.hold'));
  slip.classList.add('on', 'holding'); holdT = setTimeout(() => { const ok = canR(); slipOff(); if (ok) WB.game.restart('same'); }, HOLD); // [bugs] (paused while the key was held)
}
function holdOff() { if (!holdT) return; clearTimeout(holdT); holdT = 0; slip.classList.remove('holding'); offT = setTimeout(slipOff, slip.classList.contains('offer') ? 8000 : 700); }
/** The held R of a gamepad: both sticks pressed in for 0.4 s (asked by rhythm.js in a duel, a few times a second). */
let padWas = false;
function padHold() {
  if (!onPad() || !root.navigator || !navigator.getGamepads) return; let on = false; for (const g of navigator.getGamepads()) if (g && g.connected && g.buttons[10] && g.buttons[11] && g.buttons[10].pressed && g.buttons[11].pressed) on = true;
  if (on === padWas) return; padWas = on; if (on) { if (slip && slip.classList.contains('offer')) take('same'); else if (!holdT && canR()) holdOn(); } else holdOff();
}
function slipOff() { clearTimeout(offT); clearTimeout(holdT); holdT = 0; if (slip) slip.classList.remove('on', 'holding', 'offer'); if (ways) ways.classList.remove('on'); }
/** [first15] Falls in a row at one keeper. From the second on two more ways stand under the slip: 慢一点再打 (缓) and 只练这一支. Keys 1 and 2, ◀ ▶ on a pad, a tap. */
const downs = Object.create(null); let ways = null;
function waysFor(o) {
  if (!ways) { ways = h('div', 'f15-ways'); (document.getElementById('hud') || document.body).appendChild(ways); }
  ways.textContent = ''; const add = (k, key, pad, t, d) => { const b = h('button', ''); b.type = 'button'; b.tabIndex = -1; b.dataset.k = k; const w = h('span', 'w', T(t)); if (d) w.appendChild(h('small', '', T(d))); b.append(h('kbd', 'cap', onPad() ? pad : key), w); b.onclick = () => take(k); ways.appendChild(b); };
  if (o.difficulty !== 'easy') add('easy', '1', '◀', 'door.fall.easy'); add('practice', '2', '▶', 'door.fall.prac', 'door.fall.prac.d');
}
function take(k) { if (!canR()) return false; slipOff(); return !!WB.game.restart(k); }
/** ◀ ▶ of a pad while the ways stand (game.js asks before it changes the fold). */
function choose(dir) { if (!ways || !ways.classList.contains('on') || !onPad()) return false; const b = ways.querySelector(dir < 0 ? '[data-k=easy]' : '[data-k=practice]'); return b ? take(b.dataset.k) : false; }
/** How far this run has come, 0–0.99 of the song (of the one tune in practice); told each frame of a fight by rhythm.js, said on the slip after a fall. */
let got = 0; const farAt = Object.create(null);
function reached(B, D) { const c = B.chart; if (!c) return; const S = D && D.practice != null && c.songs ? c.songs[D.practice] : null, a = S ? S.t0 : 0, z = S ? S.t1 : c.dur; got = z > a ? Math.max(0, Math.min(0.99, (B.t - a) / (z - a))) : 0; }
/** She fell: for twelve seconds the same song is one key (or one tap) away. */
function offer(o) { if (typeof document === 'undefined') return; slipBuild(); clearTimeout(offT); slip.children[0].textContent = onPad() ? 'L3 R3' : 'R'; { const k = o.track + '|' + o.keeper + '|' + o.difficulty + '|' + (o.practice == null ? '' : o.practice), was = farAt[k] || 0, now = Math.round(got * 100); farAt[k] = Math.max(was, now); words(T('door.fall.again', titleOf(o.track)), now > 2 ? T(was && now > was ? 'door.fall.far' : 'door.fall.at', now) : ''); }
  const more = typeof o.practice !== 'number' && (downs[o.keeper] = (downs[o.keeper] | 0) + 1) > 1; if (more) waysFor(o); // [first15]
  offT = setTimeout(() => { if (!canR()) return; /* [bugs] she is on the title already */ slip.classList.add('on', 'offer'); if (more) ways.classList.add('on'); offT = setTimeout(slipOff, 12000); }, 1100); }
if (typeof document !== 'undefined' && root.addEventListener) {
  root.addEventListener('keydown', (e) => {
    if (e.repeat || holdT || e.ctrlKey || e.metaKey || e.altKey) return;
    if (ways && ways.classList.contains('on') && (e.code === 'Digit1' || e.code === 'Digit2')) { const b = ways.querySelector(e.code === 'Digit1' ? '[data-k=easy]' : '[data-k=practice]'); if (b && take(b.dataset.k)) e.preventDefault(); return; } // [first15]
    if (e.code !== 'KeyR' || !canR()) return;
    if (slip && slip.classList.contains('offer')) { take('same'); return; } // [first15] she lies on the grass and the slip asks: one press, nothing to hold
    holdOn();
  });
  root.addEventListener('keyup', (e) => { if (e.code === 'KeyR') holdOff(); });
  root.addEventListener('blur', () => { if (holdT) slipOff(); });
}

// ------------------------------------------------------------------ pictures: a prepared run, never saved
const dev = {
  /** A review as the simulation would write it. kind: 'good' | 'late' | 'first' | 'yi' | 'low'. */
  review(kind, chart) {
    const r = WB.ui.rng('rev' + kind), n = 64, q = { good: 0.93, late: 0.8, first: 0.77, yi: 1, low: 0.55 }[kind] || 0.9, mean = { good: -8, late: 38, first: 12, yi: 2, low: 21 }[kind] || 0, share = [], old = [], hi = new Array(41).fill(0), a = kind === 'yi' ? 99 : 29;
    for (let i = 0; i < n; i++) { const d = i >= a && i < a + 7 ? 0.42 : 0; share.push(clamp(q + (r() - 0.5) * (kind === 'yi' ? 0 : 0.24) - d, 0, 1)); old.push(clamp(q - 0.05 + (r() - 0.5) * 0.3 - (i > 48 ? 0.2 : 0), 0, 1)); }
    const N = 252, sd = kind === 'yi' ? 9 : 24; for (let i = 0; i < N; i++) { const g = (r() + r() + r() + r() - 2) * sd * 1.7 + mean; hi[clamp(Math.round(g / 10) + 20, 0, 40)]++; }
    const cum = (s) => { let c = 0; return s.map((v) => (c += v * 1e6 / n)); }, c = cum(share), b = cum(old), p = kind === 'yi' ? 1000000 : Math.round(c[n - 1]), G = { good: ['harmony', 'break', 'harmony'], late: ['harmony', 'pass', 'break'], first: ['break', 'pass', 'pass'], yi: ['harmony', 'harmony', 'harmony'], low: ['pass', 'pass', 'break'] }[kind];
    const rk = kind === 'yi' ? 'yi' : rankOf(p), dur = chart ? chart.dur : 180, has = kind !== 'first';
    return { pts: p, rank: rk, acc: p / 1e6, chain: kind === 'yi' ? N : 87, offers: N, full: kind === 'yi', flawless: kind === 'yi', early: 60, late: 90, on: N - 30, meanMs: mean, sdMs: sd, hist: hi, share, shareBest: has ? old : null, curve: c, best: has ? b : null, delta: has ? Math.round(p - b[n - 1]) : null, isBest: true, tier: kind === 'yi' ? 'wild' : 'hard',
      movements: G.map((g, i) => ({ pts: Math.round(p * (1 - 0.06 * (i === 1 ? 1 : 0))), rank: kind === 'yi' ? 'yi' : i === 1 ? rankOf(p - 90000) : rk, grade: g })),
      dip: kind === 'yi' ? null : { t0: a / n * dur, t1: (a + 7) / n * dur, why: kind === 'late' ? 'late' : 'missed', n: 9, meanMs: mean }, asks: [{ i: 0, text: 'door.dev.ask0', new: has, done: true }, { i: 1, text: 'door.dev.ask1', new: false, done: kind === 'yi' }, { i: 2, text: 'door.dev.ask2', new: false, done: false }] };
  },
  /** A duel standing still with a prepared ticket and chain. o = {who, song, at, pts, rank, delta, chain, err: [ms…], lesson: 0–3} */
  play(o) {
    const W = root.__wb, s = W.sim(); o = o || {}; WB.rhythm.dev.plain(!o.card); W.duel(o.who || 'houyi', o.song === undefined ? 1 : o.song, { at: o.at || 9 }); s.timeLock = null; if (o.time !== undefined) W.time(o.time);
    const f = { pts: 412350, pace: 905000, acc: 0.9, chain: 48, chainBest: 48, rank: 'jing', delta: 1240 }; for (const k in f) if (o[k] === undefined) o[k] = f[k];
    s.score = Object.assign(s.score || {}, { pts: o.pts, pace: o.pace, acc: o.acc, chain: o.chain, chainBest: o.chain, rank: o.rank, delta: o.delta }); dev.fixed = o;
    addEventListener('blur', () => { dev.fixed = null; if (s.duel) s.duel.lesson = null; WB.rhythm.dev.plain(false); W.hud(false); }, { once: true }); W.hud(true); return 1;
  },
  /** The first lesson half way: she has struck four times, `beat` answers are in. */
  lesson(o) {
    const n = o && o.beat !== undefined ? o.beat : 2; dev.play({ who: 'xianyue', song: 0, at: 1, time: 0.42, chain: 0, delta: null }); const s = root.__wb.sim(); s.duel.lesson = { phase: 'answer', dev: true };
    return new Promise((r) => setTimeout(() => { const L = WB.rhythm.dev.lesson; for (let i = 0; i < 4; i++) L(s, 'lesson.call:' + i); for (let i = 0; i < n; i++) L(s, 'lesson.answer:' + i + ':' + (i % 2 ? 'zhun' : 'miao')); setTimeout(() => r(1), 500); }, 500));
  },
  /** The result card over a prepared run. o = {who, page: 1|2, practice: 0–2, daily, twist, plain, track, open: [tiers this run opened]} */
  result(kind, o) {
    o = o || {}; const who = o.who || 'houyi', K = WB.duel.keepers[who], track = o.track || K.piece, chart = (WB.library.chart && WB.library.chart(track)) || WB.music.chart(track), rv = dev.review(kind, chart), no = () => {}, Q = (S() && S().ASKS && S().ASKS[who]) || []; rv.asks.forEach((a, i) => { if (Q[i]) a.text = Q[i].text; });
    const r = { track, keeper: who, mode: rv.tier, grades: rv.movements.map((m) => m.grade), miao: kind === 'yi' ? rv.offers : 171, zhun: kind === 'yi' ? 0 : 52, combo: rv.chain, hits: kind === 'yi' ? 0 : 3, review: o.plain ? null : rv, chart };
    if (typeof o.practice === 'number') { r.practice = rv.practice = o.practice; r.grades = r.grades.map((g, i) => (i === o.practice ? g : null)); rv.delta = null; rv.best = rv.shareBest = null; rv.share = rv.share.map((v, i) => { const t = (i + 0.5) / 64 * chart.dur, S = chart.songs[o.practice]; return t >= S.t0 && t < S.t1 ? v : -1; }); }
    if (o.daily) r.daily = { streak: 3 }; if (o.twist) r.twist = o.twist;
    dev.open = o.open || null; WB.game.mode('done'); WB.result.show(r, { again: no, practice: no, whole: no, another: no, world: no, calibrate: no, tier: no }); dev.open = null;
    if (o.page === 2) document.querySelectorAll('#songresult .dr-tabs button')[1].click();
    addEventListener('blur', () => { WB.result.close(); WB.game.mode('playing'); }, { once: true }); return 1;
  },
  /** The door as a traveller of some weeks finds it. o = {level: 'early'|'middle'|'late', pick, keeper, tier, daily, step: 2, sort, part, twist} */
  door(o) {
    o = o || {}; WB.journal.dev.load(o.level || 'middle'); const sim = WB.game.sim(); sim.frozen = true; sim.records = sim.records || {};
    const runs = o.level === 'early' ? [['xianyue', 'xianyue', 'normal', 768400, 'neng']] : [['xianyue', 'xianyue', 'normal', 951200, 'shen', 1], ['xianyue', 'xianyue', 'hard', 874020, 'jing'], ['fengbo', 'fengbo', 'normal', 881350, 'jing', 1], ['shangui', 'shangui', 'normal', 742100, 'neng'], ['tiye', 'tiye', 'normal', 1000000, 'yi', 1, 1], ['huxian', 'huxian', 'normal', 655800, 'xi'], ['xianyue', 'huxian', 'normal', 803900, 'neng']];
    for (const [t, k, m, p, r, full, flaw] of runs) sim.records[recKey(t, k, m)] = { grades: p > 940000 ? ['harmony', 'harmony', 'harmony'] : p > 860000 ? ['harmony', 'break', 'harmony'] : p > 720000 ? ['break', 'pass', 'pass'] : ['pass', 'pass', 'pass'], combo: 88, hits: 4, plays: 3, score: { pts: p, rank: r, chain: 88, full: !!full, flawless: !!flaw, curve: '' } };
    WB.game.mode('paused'); WB.select.open({}); const q = (x) => document.querySelector('#select ' + x), tap = (x) => { const e = q(x); if (e) e.click(); return !!e; };
    if (o.sort) for (const b of document.querySelectorAll('#select .sel-sort button')) if (b.textContent === T('select.sort.' + o.sort)) b.click();
    if (o.pick) { const b = q('.piece[data-id="' + o.pick + '"]'); if (b && !b.classList.contains('on')) b.click(); } if (o.keeper) tap('.atl-k[data-who="' + o.keeper + '"]'); if (o.tier) tap('.sel-tier[data-tier="' + o.tier + '"]'); if (o.daily) tap('.sel-daily');
    if (o.part) q('.sel-partrow').querySelectorAll('.seg button')[o.part].click(); for (let i = 0; i < (o.twist | 0); i++) document.querySelectorAll('#select .cyc-b')[1].click(); if (o.step === 2) document.querySelector('#select .piece-col .atl-stepbtn').click();
    if (document.activeElement) document.activeElement.blur(); addEventListener('blur', () => { WB.select.close(); WB.game.mode('playing'); }, { once: true }); return 1;
  },
  fixed: null, open: null,
};

const api = WB.scoreUi = { onlevel: null, choose, offering: () => !!(slip && slip.classList.contains('offer')), won: (who) => { downs[who] = 0; }, levelSoon, levelStop, known, stamp, chip, asksRow, asks, tiers, tier, ranks, rank, rankOf, rankAt, rankName, level, density, tempo, tempoWords, stretch, opened, markShut, newlyOpen, records, world, best, bestOf, pts, delta, ms, digits, curve, hist, weakest, daily, dailyMark, twists, twistId, twistName, twistLine, pauseRow, practised, reached, offer, offerOff: slipOff, padHold, dev };
})(typeof globalThis !== 'undefined' ? globalThis : this);
