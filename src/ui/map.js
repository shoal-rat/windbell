/* WB.map — the chart (群岛图) and the moon-window minimap, one drawing in two sizes. [atlas] round 6d, paper look round 8.
   A page of the book: a round window cut in kraft card over a sheet of aqua paper printed with 青海波; each island is built of
   three to five sheets in its region's own papers (WB.colour.REGIONS), one storey lighter than the other, with a white cut rim
   and a rock sheet under it; lanes are thread stitched between bells; what she has not seen lies under banks of paper cloud.
   Marks (DESIGN §4.5, `WB.atlas.marks`): rung bells, live lanes, met keepers' seals with their three movements, opened ways,
   found slips, figures met, lit rows / finished courses, the traveller's hat and her last minute of path. No arrows, no distances.
   Cost: islands are built once (idle slices) into small wash rasters + Path2D strokes; seen islands are baked into one world
   composite (whole view and minimap draw from it); the open chart keeps a static layer and redraws only on change, the moving
   things over it at ≤ 15 Hz; the minimap redraws at ≤ 10 Hz.
   A: GRID · explored · reveal(x,z,r) · isExplored · setExplored(bits) · init({mini,big,bigCanvas,close,miniClick}) · toggle(force?)
      isOpen() · update(sim, frame) · drawWorld(ctx,sim,cx,cz,scale,ox,oy,opts) (WB.flat) · islandImage(isl) · view · prefs() · stats()
   docs/api/atlas.md */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const W = WB.world, T = (k, ...a) => WB.text.t(k, ...a);
const AT = () => WB.atlas, K = () => WB.atlas.kit, P = () => WB.atlas.kit.tokens();
const GRID = 96, REVEAL = 260, R = W.RADIUS;
const explored = new Uint8Array(GRID * GRID);
let exploredGen = 0;
const CELL = () => (2 * R) / GRID;
const reduced = () => !!(root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

function cellIndex(x, z) {
  const c = CELL(), i = Math.floor((x + R) / c), j = Math.floor((z + R) / c);
  return i < 0 || j < 0 || i >= GRID || j >= GRID ? -1 : j * GRID + i;
}
function isExplored(x, z) { const k = cellIndex(x, z); return k >= 0 && explored[k] === 1; }
function reveal(x, z, r = REVEAL) {
  const c = CELL(), n = Math.ceil(r / c);
  const ci = Math.floor((x + R) / c), cj = Math.floor((z + R) / c);
  let changed = false;
  for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
    const mx = -R + (i + 0.5) * c, mz = -R + (j + 0.5) * c;
    if (Math.hypot(mx - x, mz - z) > r) continue;
    const k = j * GRID + i; if (!explored[k]) { explored[k] = 1; changed = true; }
  }
  if (changed) exploredGen++;
  return changed;
}
function setExplored(bits) {
  explored.fill(0); if (bits && bits.length === explored.length) explored.set(bits);
  exploredGen++; lastReveal.x = 1e9; lastReveal.z = 1e9; resetInk();
}

// ---------------------------------------------------------------- islands: wash raster + strokes, built once
const built = new Map();
const smp = {}, cov = {};
/** Marching squares on a scalar grid at `lvl` → segments appended to Path2D in world coords (x, −z). */
function contour(path, F, w, h, lvl, x0, z1, mpp, mask) {
  const P2 = (px, py) => [x0 + (px + 0.5) * mpp, -(z1 - (py + 0.5) * mpp)];
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const k = y * w + x;
    if (mask && (mask[k] < 0 && mask[k + 1] < 0 && mask[k + w] < 0 && mask[k + w + 1] < 0)) continue;
    const a = F[k] - lvl, b = F[k + 1] - lvl, c = F[k + w + 1] - lvl, d = F[k + w] - lvl;
    const idx = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const e = [];
    const lerp = (p, q, pa, pb) => { const t = pa / (pa - pb); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
    const A0 = P2(x, y), B0 = P2(x + 1, y), C0 = P2(x + 1, y + 1), D0 = P2(x, y + 1);
    const top = () => lerp(A0, B0, a, b), right = () => lerp(B0, C0, b, c), bot = () => lerp(D0, C0, d, c), left = () => lerp(A0, D0, a, d);
    switch (idx) {
      case 1: case 14: e.push(left(), bot()); break;
      case 2: case 13: e.push(bot(), right()); break;
      case 3: case 12: e.push(left(), right()); break;
      case 4: case 11: e.push(top(), right()); break;
      case 6: case 9: e.push(top(), bot()); break;
      case 7: case 8: e.push(left(), top()); break;
      case 5: e.push(left(), top(), bot(), right()); break;
      case 10: e.push(left(), bot(), top(), right()); break;
    }
    for (let i = 0; i < e.length; i += 2) { path.moveTo(e[i][0], e[i][1]); path.lineTo(e[i + 1][0], e[i + 1][1]); }
  }
}
const MARK_KINDS = { torii: 'torii', storii: 'torii', pagoda: 'pagoda', shrine: 'shrine', mhall: 'shrine', westhall: 'shrine', hut: 'hut', stele: 'stele' };
// [ui2] 7b: an island image is sampled a few rows at a time (`buildSome(isl, ms)` → image | null), so neither the minimap's first
// raster nor the idle baking holds a frame for the ≈ 15–30 ms one island's 12 k terrain samples take; buildIsland = all at once.
const building = new Map();
// what grows in each region, for the chart's little trees: [pine (a folded triangle) or crown, colour, its lit half]
const TREES = {
  home: [[0, '#e98fae', '#f7c3d2'], [1, '#3d9a72', '#7cc79a'], [0, '#6bb85f', '#a8dc8b'], [0, '#e98fae', '#f7c3d2']], pillars: [[1, '#3f9477', '#83c6a0'], [0, '#74b266', '#b1dc92']],
  ridge: [[1, '#2c7f78', '#6db5a4'], [1, '#3a7fa6', '#83b7d3']], maple: [[0, '#d9492f', '#f08a5d'], [0, '#eba02f', '#f8cf7c'], [0, '#d9492f', '#f08a5d']], wisteria: [[0, '#9a7cc8', '#c8b2e6'], [0, '#7bb865', '#b7de94']],
  terraces: [[0, '#5eae58', '#a5da83'], [1, '#3d9a72', '#7cc79a']], lanterns: [[0, '#a45487', '#d391b9'], [1, '#2f7f78', '#6db5a4']], mirror: null, frost: [[1, '#6fa0cf', '#b7d5ee'], [1, '#e9f3fa', '#ffffff']],
  vista: [[1, '#3d9a72', '#7cc79a']], moon: [[0, '#eebd4c', '#fbe39f']],
};
// an island's papers: its region's dark sheet, ground, light sheet and tips, one storey above the other; its rock and the liner under it
const PAPERS = new Map();
function papers(isl) {
  const id = isl.region || 'home'; let p = PAPERS.get(id); if (p) return p;
  const C = WB.colour, Q = C && (C.by[id] || C.by.home), rgb = (c) => C.lin(c).map((v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  if (!Q) { const f = [[120, 160, 120], [160, 195, 150], [205, 225, 180]]; p = { land: (u) => f[Math.round(u * 2)], rock: () => [214, 200, 178], water: [150, 208, 226], way: [240, 224, 190], snow: [250, 252, 254], base: '#a98f78' }; }
  else {
    const L = [C.mix(Q.c, Q.a, 0.45), Q.a, C.mix(Q.a, Q.b, 0.6), Q.b, C.mix(Q.b, [0.98, 0.01, 90], 0.6)].map(rgb), K0 = [C.mix(Q.k, Q.q, 0.35), Q.k, C.mix(Q.k, [0.97, 0.01, 90], 0.6)].map(rgb);
    p = { land: (u) => L[Math.round(u * 4)], rock: (u) => K0[Math.round(u * 2)], water: rgb([0.85, 0.075, 212]), way: rgb([0.93, 0.045, 85]), snow: rgb([0.98, 0.008, 220]), base: C.hex(Q.q) };
  }
  PAPERS.set(id, p); return p;
}
function buildIsland(isl) { return buildSome(isl, Infinity); }
function buildSome(isl, budget) {
  const done = built.get(isl);
  if (done) return done;
  let st = building.get(isl);
  if (!st) {
    const b = isl.bounds, span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const mpp = Math.max(1.2, span / 110);
    const w = Math.max(3, Math.ceil((b.maxX - b.minX) / mpp) + 2), h = Math.max(3, Math.ceil((b.maxZ - b.minZ) / mpp) + 2);
    st = { mpp, w, h, x0: b.minX - mpp, z1: b.maxZ + mpp, ms: new Float32Array(w * h), tops: new Float32Array(w * h), water: new Uint8Array(w * h), rock: new Float32Array(w * h), way: new Uint8Array(w * h), lo: Infinity, hi: -Infinity, py: 0 };
    building.set(isl, st);
  }
  const t0 = performance.now(), useCover = typeof W.cover === 'function';
  { const { mpp, w, h, x0, z1, ms, tops, water, rock, way } = st;
    while (st.py < h) {
      const py = st.py++;
      for (let px = 0; px < w; px++) {
        const x = x0 + (px + 0.5) * mpp, z = z1 - (py + 0.5) * mpp, k = py * w + px;
        W.sample(isl, x, z, smp); ms[k] = smp.m; tops[k] = smp.top;
        if (smp.m >= 0) {
          if (smp.top < st.lo) st.lo = smp.top; if (smp.top > st.hi) st.hi = smp.top;
          if (useCover) { try { W.cover(isl, x, z, cov); water[k] = (cov.water || 0) > 0.5 ? 1 : 0; rock[k] = cov.rock || 0; way[k] = (cov.path || 0) > 0.45 ? 1 : (cov.snow || 0) > 0.5 ? 2 : 0; } catch (e) { /* plain */ } }
        }
      }
      if ((py & 3) === 3 && performance.now() - t0 > budget) break;
    } }
  if (st.py < st.h) return null;
  building.delete(isl);
  const { mpp, w, h, x0, z1, ms, tops, water, rock, way } = st;
  let lo = st.lo, hi = st.hi, im;
  if (!(hi > lo)) { lo = 0; hi = 1; }
  { // pools only: a cell is water when most of its neighbours are (paddies and wet sand stay ground)
    const wm = water.slice();
    for (let py = 1; py < h - 1; py++) for (let px = 1; px < w - 1; px++) {
      const k = py * w + px; if (!wm[k]) continue;
      let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += wm[k + dy * w + dx];
      if (n < 7) water[k] = 0;
    }
  }
  const wsoft = new Float32Array(w * h); // soft pool edge: the share of water round each cell
  for (let py = 1; py < h - 1; py++) for (let px = 1; px < w - 1; px++) {
    const k = py * w + px; let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += water[k + dy * w + dx];
    wsoft[k] = n / 9;
  }
  for (let k = 0; k < ms.length; k++) if (ms[k] < 0) tops[k] = lo; // keep the storeys inside the coast
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  // storeys: one sheet per ≈ 16 m of height, three to five of them; a flat island keeps two
  const N = Math.max(2, Math.min(5, 1 + Math.ceil((hi - lo) / 16))), PP = papers(isl), H = hi - lo;
  const step = new Int8Array(w * h); for (let k = 0; k < step.length; k++) step[k] = Math.max(0, Math.min(N - 1, Math.floor((tops[k] - lo) / H * N))); // (a dead flat island has lo = hi)
  const coast = new Path2D(), form = new Path2D();
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const k = py * w + px, o = k * 4, m = ms[k];
    if (m < -mpp) { d[o + 3] = 0; continue; }
    const q = step[k], u = N > 1 ? q / (N - 1) : 0, land = way[k] === 1 ? PP.way : way[k] === 2 ? PP.snow : rock[k] > 0.5 ? PP.rock(u) : PP.land(u), wet = wsoft[k], wv = wet > 0.5 ? 1 : 0;
    const up = px > 0 && py > 0 ? step[k - w - 1] : q, dn = px < w - 1 && py < h - 1 ? step[k + w + 1] : q; // the light comes from the upper left
    const sh = up > q ? 0.84 : 1, li = wet > 0.3 && wet <= 0.5 ? 0.6 : dn < q && !wv ? 0.45 : 0;                                                      // the sheet above drops a shade, a cut edge is white
    for (let i = 0; i < 3; i++) { const c = land[i] + (PP.water[i] - land[i]) * wv; d[o + i] = Math.round((c + (255 - c) * li) * sh); }
    d[o + 3] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + m / mpp)));
  }
  g.putImageData(img, 0, 0);
  const base = document.createElement('canvas'); base.width = w; base.height = h; // the rock sheet under it: the same outline in the liner's colour
  { const b = base.getContext('2d'); b.drawImage(cv, 0, 0); b.globalCompositeOperation = 'source-in'; b.fillStyle = PP.base; b.fillRect(0, 0, w, h); }
  contour(coast, ms, w, h, 0, x0, z1, mpp, null);
  for (let q = 1; q < N; q++) contour(form, tops, w, h, lo + H * q / N, x0, z1, mpp, ms);
  // paper trees: a few stickers where the ground is grass (not a survey: it says what grows here)
  const trees = [], r = K().rng((isl.seed | 0) || isl.id.length * 977 + 13), want = Math.min(34, Math.round(w * h * mpp * mpp / 1500)), kinds = TREES[isl.region] || TREES.home;
  if (kinds) for (let i = 0; i < want * 4 && trees.length < want; i++) {
    const px = 1 + Math.floor(r() * (w - 2)), py = 1 + Math.floor(r() * (h - 2)), k = py * w + px, u = r();
    if (ms[k] < 5 || water[k] || way[k] || rock[k] > 0.4) continue;
    const x = x0 + (px + 0.5) * mpp, y = -(z1 - (py + 0.5) * mpp);
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < 11)) continue;
    const c = kinds[Math.floor(u * kinds.length)]; trees.push({ x, y, r: 4.4 + 2.4 * r(), c: c[1], l: c[2], pine: c[0] });
  }
  trees.sort((a, b) => a.y - b.y);
  const marks = [];
  for (const p of isl.props || []) { const mk = MARK_KINDS[p.kind]; if (mk && typeof p.x === 'number' && marks.length < 24) marks.push({ k: mk, x: p.x, z: p.z }); }
  im = { canvas: cv, base, x0, z1, mpp, w, h, coast, form, marks, trees, isl };
  built.set(isl, im);
  return im;
}
function islandImage(isl) { const im = buildIsland(isl); return { canvas: im.canvas, x0: im.x0, z1: im.z1, mpp: im.mpp, w: im.w, h: im.h }; }

// ---------------------------------------------------------------- which islands are inked (seen), and the world composite
const inkAt = new Map();   // isl → performance.now() when its ink-in began (pending until baked)
const baked = new Set();   // isl baked into the composite
let comp = null, cctx = null, CW = 2048, seenGen = -1, seenList = [], compGen = 0, chartGen = 0;
const INK_MS = 1100;
function islandSeen(isl) {
  if (isExplored(isl.x, isl.z)) return true;
  const rx = (isl.rx || 30) * 0.7, rz = (isl.rz || 30) * 0.7;
  return isExplored(isl.x + rx, isl.z) || isExplored(isl.x - rx, isl.z) || isExplored(isl.x, isl.z + rz) || isExplored(isl.x, isl.z - rz);
}
function resetInk() { inkAt.clear(); baked.clear(); queue.length = 0; seenGen = -1; if (cctx) cctx.clearRect(0, 0, CW, CW); compGen++; chartGen++; }
function ensureComp() {
  if (comp) return;
  CW = (root.matchMedia && matchMedia('(pointer:coarse)').matches) ? 1536 : 2048;
  comp = document.createElement('canvas'); comp.width = comp.height = CW; cctx = comp.getContext('2d');
}
function refreshSeen() {
  if (seenGen === exploredGen) return;
  seenGen = exploredGen; const n0 = seenList.length; seenList = [];
  for (const isl of W.islands) if (islandSeen(isl)) seenList.push(isl);
  if (seenList.length !== n0) chartGen++;
}
const queue = []; let idleOn = false;
/** Bake islands into the composite in idle time (built once each; ≈1 ms per island). */
function pump() {
  if (idleOn || !queue.length) return;
  idleOn = true;
  const run = (dl) => {
    idleOn = false;
    const t0 = performance.now(), forced = !dl || !dl.timeRemaining || dl.didTimeout;
    while (queue.length && (forced ? performance.now() - t0 < 3 : dl.timeRemaining() > 2)) { // [ui2] 7b: sample in slices, bake once built
      const isl = queue[0], left = forced ? 3 - (performance.now() - t0) : dl.timeRemaining() - 2;
      if (!buildSome(isl, Math.max(1, left))) break;
      bake(queue.shift());
    }
    if (queue.length) pump();
  };
  if (root.requestIdleCallback) root.requestIdleCallback(run, { timeout: 400 }); else setTimeout(run, 30);
}
function bake(isl) {
  if (baked.has(isl)) return;
  ensureComp();
  const k = CW / (2 * R), g = cctx;
  g.setTransform(k, 0, 0, k, R * k, R * k);
  drawIsland(g, isl, k, 1, true);
  g.setTransform(1, 0, 0, 1, 0, 0);
  baked.add(isl); inkAt.delete(isl); compGen++; chartGen++;
}
/** Islands seen: those already inked in the journal store are baked quietly; new ones ink in when next looked at. */
function syncInk(now, looking) {
  refreshSeen();
  const store = WB.journal && WB.journal.store ? WB.journal.store() : null;
  const known = store ? store.ink : null;
  for (const isl of seenList) {
    if (baked.has(isl) || queue.includes(isl)) continue;
    if (inkAt.has(isl)) { if (now - inkAt.get(isl) > INK_MS) { bake(isl); if (known && !known.includes(isl.id)) { known.push(isl.id); if (WB.journal.touch) WB.journal.touch(); } } continue; }
    if (!known || known.includes(isl.id) || reduced()) { queue.push(isl); if (known && !known.includes(isl.id)) known.push(isl.id); continue; }
    if (looking && open) { inkAt.set(isl, now); chartGen++; } // begins to ink in now that she looks at the chart
    else if (looking) queue.push(isl); // [ui2] 7b: the minimap alone takes it baked in idle slices (the ink-in was ≈ 4–7 ms a minimap draw for 12–15 islands)
  }
  pump();
}

// ---------------------------------------------------------------- drawing primitives (world transform: x → x, z → −z)
function drawIsland(g, isl, s, alpha, forComp) {
  const im = buildIsland(isl), px = 1 / s, w = im.w * im.mpp, h = im.h * im.mpp, thick = Math.max(3 * px, Math.min(9, 0.02 * w));
  g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.lineCap = g.lineJoin = 'round';
  // the shade it drops on the sea, the rock sheet, the white cut rim, then the sheets
  g.globalAlpha = alpha * 0.2; g.drawImage(im.base, im.x0 + thick * 0.5, -im.z1 + thick * 2.2, w, h); g.globalAlpha = alpha;
  g.drawImage(im.base, im.x0, -im.z1 + thick, w, h);
  g.strokeStyle = '#fff'; g.lineWidth = (forComp ? 4.4 : 5) * px; g.stroke(im.coast);
  g.drawImage(im.canvas, im.x0, -im.z1, w, h);
  if (!forComp && s > 0.7) { g.strokeStyle = 'rgba(44,40,80,0.2)'; g.lineWidth = 1.6 * px; g.translate(0.9 * px, 1.4 * px); g.stroke(im.form); g.translate(-0.9 * px, -1.4 * px); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.3 * px; g.stroke(im.form); }
  if (!forComp && s > 0.55 && im.trees.length) treeMarks(g, im.trees, s);
  if (s > 1.1 && !forComp && im.marks.length) propMarks(g, im.marks, s);
  g.globalAlpha = 1;
}
/** Little paper trees: a white rim, the colour, the half that faces the light. */
function treeMarks(g, list, s) {
  const px = 1 / s;
  const shape = (t, q) => { g.beginPath(); if (t.pine) { g.moveTo(t.x, t.y - 1.5 * t.r - q); g.lineTo(t.x + 0.95 * t.r + q, t.y + 0.7 * t.r + q * 0.6); g.lineTo(t.x - 0.95 * t.r - q, t.y + 0.7 * t.r + q * 0.6); g.closePath(); } else g.arc(t.x, t.y, t.r + q, 0, Math.PI * 2); };
  for (const t of list) {
    g.fillStyle = 'rgba(44,40,80,0.16)'; g.beginPath(); g.ellipse(t.x + 0.25 * t.r, t.y + 0.75 * t.r, t.r * 1.1, t.r * 0.45, 0, 0, 7); g.fill();
    shape(t, 1.7 * px); g.fillStyle = '#fff'; g.fill(); shape(t, 0); g.fillStyle = t.c; g.fill();
    g.beginPath(); if (t.pine) { g.moveTo(t.x, t.y - 1.5 * t.r); g.lineTo(t.x, t.y + 0.7 * t.r); g.lineTo(t.x - 0.95 * t.r, t.y + 0.7 * t.r); g.closePath(); } else { g.arc(t.x, t.y, t.r, Math.PI * 0.75, Math.PI * 1.75); g.closePath(); }
    g.fillStyle = t.l; g.fill();
  }
}
/** Its tallest things as tiny stickers (world transform): a torii, a pagoda, a hall, a hut, a stele. */
function propMarks(g, list, s) {
  const pal = P(), u = 1.25 / s, p = new Path2D(); // ≈ one screen px
  const seg = (...a) => { p.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]); };
  for (const m of list) {
    const x = m.x, y = -m.z;
    if (m.k === 'torii') { seg(x - 4.4 * u, y - 4 * u, x + 4.4 * u, y - 4 * u); seg(x - 3 * u, y - 1.6 * u, x + 3 * u, y - 1.6 * u); seg(x - 2.4 * u, y - 4 * u, x - 2.4 * u, y + 3.4 * u); seg(x + 2.4 * u, y - 4 * u, x + 2.4 * u, y + 3.4 * u); }
    else if (m.k === 'pagoda') { for (let i = 0; i < 3; i++) { const w2 = (3.8 - i) * u, yy = y + (2.4 - i * 2.8) * u; seg(x - w2, yy, x + w2, yy); } seg(x, y + 3 * u, x, y - 6 * u); }
    else if (m.k === 'shrine' || m.k === 'hut') { const w2 = (m.k === 'shrine' ? 4.4 : 3.4) * u; seg(x - w2, y, x, y - w2 * 0.8, x + w2, y); seg(x - w2 * 0.6, y, x - w2 * 0.6, y + w2 * 0.7, x + w2 * 0.6, y + w2 * 0.7, x + w2 * 0.6, y); }
    else if (m.k === 'stele') seg(x, y - 3 * u, x, y + 2 * u);
  }
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 4 * u; g.stroke(p); g.strokeStyle = pal.zhu; g.lineWidth = 1.5 * u; g.stroke(p);
}
/** A small paper bell. fill: rung (coloured), else a white one with an ink line: seen, not yet rung. */
function bellGlyph(g, x, y, r, col, fill) {
  const pal = P(), p = new Path2D();
  p.moveTo(x - r * 0.78, y + r * 0.62); p.bezierCurveTo(x - r * 0.72, y - r * 1.25, x + r * 0.72, y - r * 1.25, x + r * 0.78, y + r * 0.62); p.closePath();
  g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(3, r * 0.75); g.stroke(p);
  g.beginPath(); g.arc(x, y + r * 0.95, r * 0.42, 0, 7); g.fillStyle = '#fff'; g.fill();
  g.fillStyle = fill ? col : '#fff'; g.fill(p);
  if (!fill) { g.strokeStyle = pal['jin-2']; g.lineWidth = Math.max(1.2, r * 0.2); g.stroke(p); } else { g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x - r * 0.62, y + r * 0.12, r * 1.24, r * 0.2); }
  g.beginPath(); g.arc(x, y + r * 0.95, r * 0.24, 0, 7); g.fillStyle = pal.zhu; g.fill();
}
/** A seal pressed on the chart, on its own white sticker. hollow: a place for one. */
function sealGlyph(g, x, y, r, ch, hollow, round, col, paperCol) {
  const shape = (q) => { g.beginPath(); if (round) g.arc(x, y, q, 0, Math.PI * 2); else g.rect(x - q, y - q, 2 * q, 2 * q); };
  g.lineJoin = 'round';
  shape(r + Math.max(1.6, r * 0.22)); g.fillStyle = '#fff'; g.fill();
  if (hollow) { shape(r); g.setLineDash([3, 2.4]); g.strokeStyle = col; g.lineWidth = Math.max(1.3, r * 0.14); g.stroke(); g.setLineDash([]); }
  else { shape(r); g.fillStyle = col; g.fill(); }
  if (ch && r >= 6.5) { g.fillStyle = hollow ? col : '#fff6e6'; g.font = `600 ${Math.round(r * 1.5)}px "Kaiti SC","STKaiti","KaiTi","BiauKai",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x, y + r * 0.06); }
}
/** Letters cut out with a white rim. */
function cutLabel(g, text, x, y, col, rim) { g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = rim; g.strokeText(text, x, y); g.fillStyle = col; g.fillText(text, x, y); }
const GCOL = (pal, gr) => (gr === 'pass' ? '#7f8fcf' : gr === 'harmony' ? '#e8982a' : pal.zhu);

// ---------------------------------------------------------------- the chart drawing (shared by big map and minimap)
const camS = { cx: 0, cz: 0, s: 1, ox: 0, oy: 0, rot: 0, w: 0, h: 0, k: 1 };
function toScreen(x, z, out) {
  const dx = (x - camS.cx) * camS.s, dy = -(z - camS.cz) * camS.s;
  if (camS.rot) { const c = Math.cos(camS.rot), s = Math.sin(camS.rot); out.x = camS.ox + dx * c - dy * s; out.y = camS.oy + dx * s + dy * c; }
  else { out.x = camS.ox + dx; out.y = camS.oy + dy; }
  return out;
}
function worldTf(g) { g.setTransform(1, 0, 0, 1, 0, 0); g.translate(camS.ox, camS.oy); if (camS.rot) g.rotate(camS.rot); g.scale(camS.s, camS.s); g.translate(-camS.cx, camS.cz); }
const scr = { x: 0, y: 0 }, scr2 = { x: 0, y: 0 };
const pats = new Map(); // ctx → {paper: the sea sheet, cloud: pale curls on it, curl: the print on the cloud banks, card: the kraft card round the window}
function patterns(g) {
  let p = pats.get(g);
  if (!p) { p = { paper: g.createPattern(K().paperTile(1), 'repeat'), cloud: g.createPattern(K().cloudTile(), 'repeat'), curl: g.createPattern(K().cloudTile(1), 'repeat'), card: g.createPattern(K().paperTile(2), 'repeat') }; pats.set(g, p); }
  return p;
}
function paperAndClouds(g, mini) {
  const pt = patterns(g);
  const { w, h, s, k } = camS;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const DM = root.DOMMatrix;
  if (DM && pt.paper.setTransform) pt.paper.setTransform(new DM().translate(-(camS.cx * s) % 256, (camS.cz * s) % 256));
  g.fillStyle = pt.paper; g.fillRect(0, 0, w, h);
  // the sea of clouds: world-anchored 云纹; one tile spans 2^n m, two octaves blended so its size on screen stays ≈ 560 px
  if (DM && pt.cloud.setTransform) {
    const lg = Math.log2(560 * k / s), lo = Math.floor(lg), f = lg - lo;
    for (let j = 0; j < 2; j++) {
      const a = j ? f : 1 - f; if (a < 0.04) continue;
      const Wt = Math.pow(2, lo + j);
      pt.cloud.setTransform(new DM().translate(camS.ox, camS.oy).rotate(camS.rot * 180 / Math.PI).scale(s).translate(-camS.cx, camS.cz).scale(Wt / 512));
      g.globalAlpha = a * (mini ? 0.8 : 1); g.fillStyle = pt.cloud; g.fillRect(0, 0, w, h);
    }
    g.globalAlpha = 1;
  }
}
/** The round window: everything beyond the barrier is the kraft card the chart is mounted on; its cut edge is white, a red thread runs round it. */
function barrier(g, mini) {
  const pal = P(), px = 1 / camS.s, k = camS.k, far = Math.hypot(camS.w, camS.h) / camS.s;
  if (Math.hypot(camS.cx, camS.cz) + far / 2 < R) return; // the edge is out of sight
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.strokeStyle = 'rgba(44,40,80,0.16)'; g.lineWidth = 20 * k * px; g.stroke();
  g.beginPath(); g.rect(camS.cx - far, -camS.cz - far, 2 * far, 2 * far); g.arc(0, 0, R, 0, Math.PI * 2, true);
  g.fillStyle = pal['zq-0']; g.fill('evenodd');
  if (!mini) { const pt = patterns(g); g.save(); g.clip('evenodd'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.4; g.fillStyle = pt.card; g.fillRect(0, 0, camS.w, camS.h); g.restore(); worldTf(g); }
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.strokeStyle = '#fff'; g.lineWidth = 9 * k * px; g.stroke();
  if (mini) return;
  g.beginPath(); g.arc(0, 0, R + 15 * k * px, 0, Math.PI * 2); g.strokeStyle = pal.zhu; g.lineWidth = 2 * k * px; g.setLineDash([9 * k * px, 6 * k * px]); g.stroke(); g.setLineDash([]);
}
/** A thread stitched into the chart: a white casing, then coloured stitches. */
function thread(g, pts, col, lw, on, gap) { const k = camS.k; lanePath(g, pts); g.setLineDash([]); g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = (lw + 2.4 / camS.s) * k; g.stroke(); g.setLineDash([on * k, gap * k]); g.strokeStyle = col; g.lineWidth = lw * k; g.stroke(); g.setLineDash([]); }
function lanePath(g, pts) { g.beginPath(); g.moveTo(pts[0].x, -pts[0].z); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, -pts[i].z); }
// ---------------------------------------------------------------- the unknown lies under banks of paper cloud
// Three sheets, each cut in scallops, further from what she knows with every storey. The outlines are built in world
// coordinates only when the explored cells change; drawing them is three fills with a flat dropped shade.
let bank = null, bankGen = -1;
function banks() {
  if (bank && bankGen === exploredGen) return bank;
  const c = CELL(), n = GRID, D = new Float32Array(n * n), r = K().rng(7117);
  // distance to the known in cells (two chamfer passes)
  for (let k = 0; k < D.length; k++) D[k] = explored[k] === 1 ? 0 : 99;
  const at = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? 99 : D[j * n + i]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; D[k] = Math.min(D[k], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.41, at(i + 1, j - 1) + 1.41); }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; D[k] = Math.min(D[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.41, at(i - 1, j + 1) + 1.41); }
  const X = (i) => -R + i * c, sheet = (lv, big) => {
    const p = new Path2D();
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        if (at(i, j) < lv + 0.7) continue;
        let e = i; while (e < n && at(e, j) >= lv + 0.7) e++;
        p.rect(X(i) - 1, -X(j) - c - 1, (e - i) * c + 2, c + 2); i = e;
      }
      for (let i = (j * 2) % 3; i < n; i += 2) { const q = at(i, j); if (q < lv + 0.5 || q > lv + 1.9) continue; const rr = c * (big + 0.75 * r()), x = X(i + 0.5) + (r() - 0.5) * c * 0.7, y = -X(j + 0.5) + (r() - 0.5) * c * 0.7; p.moveTo(x + rr, y); p.arc(x, y, rr, 0, Math.PI * 2); }
    }
    return p;
  };
  bankGen = exploredGen;
  return (bank = [sheet(0.6, 0.95), sheet(2.6, 1.05), sheet(5.4, 1.2)]);
}
function fogLayer(g) {
  const B = banks(), px = camS.k / camS.s, col = ['#ffffff', '#eaf5f9', '#d6eaf2'], pt = patterns(g), DM = root.DOMMatrix;
  g.save(); g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
  for (let i = 0; i < 3; i++) {
    g.translate(0, 4 * px); g.fillStyle = 'rgba(48,96,130,0.2)'; g.fill(B[i]); g.translate(0, -4 * px);
    g.fillStyle = col[i]; g.fill(B[i]);
  }
  if (DM && pt.curl.setTransform) { // 祥云 printed on the furthest sheet, anchored to the world
    const Wt = Math.pow(2, Math.round(Math.log2(620 * camS.k / camS.s)));
    pt.curl.setTransform(new DM().translate(173, 97).scale(Wt / 512)); g.save(); g.clip(B[1]); g.fillStyle = pt.curl; g.fillRect(-R, -R, 2 * R, 2 * R); g.restore();
  }
  g.restore();
}
// bells she has heard (a bell rings far: ≈ 450 m) and bells she has seen (≈ 150 m, unrung): kept in the journal's store
const HEAR = 450, SEE = 150;
let earAt = 0, earGen = 0;
function earStore() { const st = WB.journal && WB.journal.store ? WB.journal.store() : null; if (!st) return null; if (!st.heard || typeof st.heard !== 'object') st.heard = {}; if (!Array.isArray(st.seenBells)) st.seenBells = []; return st; }
function earStep(sim, now) {
  if (now - earAt < 500) return; earAt = now;
  const st = earStore(); if (!st) return;
  const P0 = sim.p.pos; let ch = false;
  for (const b of W.bells) {
    if (sim.visited.has(b.id)) continue;
    const d = Math.hypot(b.pos.x - P0.x, b.pos.z - P0.z);
    if (d < HEAR && !st.heard[b.id]) { st.heard[b.id] = [Math.round(P0.x), Math.round(P0.z)]; ch = true; }
    if (d < SEE && Math.abs(b.pos.y - P0.y) < 160 && !st.seenBells.includes(b.id)) { st.seenBells.push(b.id); ch = true; }
  }
  if (ch) { earGen++; chartGen++; markSig = ''; if (WB.journal.touch) WB.journal.touch(); }
}
function earMarks(sim, out) {
  const st = earStore(); if (!st || !sim) return;
  for (const b of W.bells) {
    if (sim.visited.has(b.id)) continue;
    if (st.seenBells.includes(b.id)) out.push({ k: 'bellseen', id: b.id, x: b.pos.x, z: b.pos.z, name: AT().bellName ? AT().bellName(b) : '' });
    else if (st.heard[b.id]) { const h = st.heard[b.id]; out.push({ k: 'bellheard', id: b.id, x: h[0], z: h[1], a: Math.atan2(b.pos.x - h[0], b.pos.z - h[1]) }); }
  }
}
/** Everything that does not move: paper, clouds, islands, barrier, labels, marks. */
function drawStatic(g, opt) {
  const pal = P(), s = camS.s, px = 1 / s, mini = !!opt.mini, now = opt.now;
  paperAndClouds(g, mini);
  worldTf(g);
  // islands: from the composite when it is at least as fine as the screen, else each island in vector
  const css = s / camS.k, big = mini ? 1 : 1 + 0.95 * Math.max(0, Math.min(1, (0.34 - css) / 0.22));
  const compFine = big <= 1.02 && s <= (CW / (2 * R)) * 1.25;
  if (comp && compFine) { g.imageSmoothingEnabled = true; g.drawImage(comp, -R, -R, 2 * R, 2 * R); }
  const vw = camS.w / s, vh = camS.h / s, rad = Math.hypot(vw, vh) / 2 + 20;
  if (!compFine) for (const isl of seenList) {
    if (!baked.has(isl)) continue; // inking in (the moving layer draws it) or still queued (next pass)
    if (Math.hypot(isl.x - camS.cx, isl.z - camS.cz) > rad + Math.max(isl.rx || 40, isl.rz || 40) * 1.6) continue;
    if (big > 1.02) { g.save(); g.translate(isl.x, -isl.z); g.scale(big, big); g.translate(-isl.x, isl.z); drawIsland(g, isl, s * big, 1, false); g.restore(); }
    else drawIsland(g, isl, s, 1, false);
  }
  // formations (pillars, spires) as ink points at closer zoom
  if (s > 0.35 && !mini) {
    g.fillStyle = '#d9b98f'; g.strokeStyle = '#fff'; g.lineWidth = 2.6 * px;
    for (const f of W.formations || []) {
      if (f.kind !== 'spire' && f.kind !== 'pillar' && f.kind !== 'boulder') continue;
      const q = f.path && f.path[f.path.length - 1]; if (!q || !isExplored(q.x, q.z)) continue;
      if (Math.abs(q.x - camS.cx) > vw && Math.abs(q.z - camS.cz) > vh) continue;
      const rr = Math.max(1.6 * px, (q.r || 4) * 0.8);
      g.beginPath(); g.arc(q.x, -q.z, rr, 0, Math.PI * 2); g.stroke(); g.fill();
    }
  }
  if (!mini) fogLayer(g); // [ui2]
  barrier(g, mini);
  const marks = opt.marks || [];
  // lanes, ways and courses as stitched thread, rows as gold stickers
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const m of marks) {
    if (m.k === 'lane') { thread(g, m.lane.pts, '#23897f', (mini ? 2.2 : 2.4) * px, 7 * px, 4.5 * px); }          // a wind between two bells: teal thread
    else if (m.k === 'way') { thread(g, m.lane.pts, pal.zhu, 2 * px, 3 * px, 6 * px); }                             // a way she may take: vermilion stitches
    else if (m.k === 'row' && !mini) { // a lit 灯路: its lamps as small gold stickers
      const rr = Math.max(2 * px, 1.2);
      for (const q of m.pts) { g.beginPath(); g.arc(q.x, -q.z, rr, 0, Math.PI * 2); g.strokeStyle = '#fff'; g.lineWidth = 2.4 * px; g.stroke(); g.fillStyle = '#f0a83a'; g.fill(); }
    } else if (m.k === 'course' && !mini) thread(g, m.pts, '#e8982a', 2.2 * px, 5 * px, 4 * px); // a finished 风径: gold stitches through its rings
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const k = camS.k;
  // labels: region names (vertical brush) once seen, island names closer in; never more than ~12 at once
  if (!mini) labels(g, opt);
  // marks in screen space
  const bellR = (mini ? 4.6 : Math.max(5.6, Math.min(9.5, 4 + s * 6 / k))) * k;
  for (const m of marks) {
    if (m.k === 'note') {
      toScreen(m.x, m.z, scr); if (off(scr, 10)) continue;
      const hgt = (mini ? 5 : 8.5) * k, wd = hgt * 0.46, a = ((m.id.length * 37) % 9 - 4) * 0.05;
      g.save(); g.translate(scr.x, scr.y); g.rotate(a);
      g.fillStyle = '#fff'; g.fillRect(-wd / 2 - 1.6 * k, -hgt / 2 - 1.6 * k, wd + 3.2 * k, hgt + 3.2 * k); g.fillStyle = '#8b6bb5'; g.fillRect(-wd / 2, -hgt / 2, wd, hgt);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -hgt * 0.3, Math.max(0.7, wd * 0.22), 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (m.k === 'npc' && !mini) {
      toScreen(m.x, m.z, scr); if (off(scr, 16)) continue;
      g.beginPath(); g.arc(scr.x, scr.y, 4.6 * k, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(scr.x, scr.y, 2.9 * k, 0, Math.PI * 2); g.fillStyle = '#d9638a'; g.fill();
      if (s > 0.7) { g.font = `${14 * k}px "Kaiti SC","STKaiti","KaiTi",serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; cutLabel(g, m.name.slice(0, 1), scr.x + 7 * k, scr.y, pal['jin-2'], 3.4 * k); }
    }
  }
  for (const m of marks) {
    if (m.k === 'bell') { toScreen(m.x, m.z, scr); if (off(scr, 10)) continue; bellGlyph(g, scr.x, scr.y, bellR, '#23897f', true); }
    else if (m.k === 'bellseen') { toScreen(m.x, m.z, scr); if (off(scr, 10)) continue; bellGlyph(g, scr.x, scr.y, bellR, pal['jin-2'], false); } // [ui2] seen, not yet rung: hollow
    else if (m.k === 'bellheard') { // [ui2] heard from here: three arcs of sound opening towards it
      toScreen(m.x, m.z, scr); if (off(scr, 40)) continue;
      const dir = Math.atan2(Math.cos(m.a), Math.sin(m.a)) - camS.rot, step = (mini ? 4 : 7) * k;
      g.lineCap = 'round';
      for (let i = 1; i <= 3; i++) for (let q = 0; q < 2; q++) { g.strokeStyle = q ? '#23897f' : '#fff'; g.lineWidth = (q ? 1.9 : 4.4) * k; g.beginPath(); g.arc(scr.x, scr.y, step * (i + 0.6), -dir - 0.42, -dir + 0.42); g.stroke(); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(scr.x, scr.y, 4 * k, 0, Math.PI * 2); g.fill(); g.fillStyle = '#23897f'; g.beginPath(); g.arc(scr.x, scr.y, 2.2 * k, 0, Math.PI * 2); g.fill();
    }
  }
  for (const m of marks) {
    if (m.k !== 'gate') continue;
    toScreen(m.x, m.z, scr); if (off(scr, 30)) continue;
    const tiny = s / k < 0.076, r = (mini ? 5.5 : s / k > 0.3 ? 11 : tiny ? 7 : 9) * k;
    sealGlyph(g, scr.x, scr.y, r, m.name.slice(0, 1), !m.won, false, pal.zhu, pal['zq-0']);
    if (mini || tiny) continue; // the three grades come with the slip there
    const pr = (s / k > 0.3 ? 5.6 : 4) * k;
    for (let i = 0; i < 3; i++) {
      const gr = m.best.grades[i], x = scr.x + r + pr * 1.6 + i * pr * 2.5, y = scr.y + r * 0.35;
      sealGlyph(g, x, y, pr, gr ? T('grade.' + gr) : '', !gr, gr === 'harmony', gr ? GCOL(pal, gr) : pal['yin-2'], pal['zq-0']);
      if (m.best.encore[i]) { g.fillStyle = '#e8982a'; g.beginPath(); g.arc(x, y + pr + 3.6 * k, 1.8 * k, 0, Math.PI * 2); g.fill(); }
    }
  }
  // the end seal: after the 24th bell the chart carries a small gold seal
  const st = WB.journal && WB.journal.store ? WB.journal.store() : null;
  if (!mini && st && st.ended.bells) sealGlyph(g, camS.w - 112 * k, camS.h - 46 * k, 11 * k, T('ending.seal'), false, false, '#e8982a', pal['zq-0']);
  if (!mini) rose(g, camS.w - 58 * k, camS.h - 70 * k, 30 * k);
}
const off = (p, m) => p.x < -m || p.y < -m || p.x > camS.w + m || p.y > camS.h + m;
const labelCand = [];
function labels(g, opt) {
  const pal = P(), k = camS.k, s = camS.s, sim = opt.sim;
  labelCand.length = 0; stamps.length = 0;
  for (const r of W.regions) {
    if (!(sim && sim.seen && sim.seen.has(r.id))) continue;
    toScreen(r.x, r.z, scr); if (off(scr, 60)) continue;
    labelCand.push({ pri: 0, kind: 'region', id: r.id, text: WB.text.name(r.name), x: scr.x, y: scr.y, r: r.r * s });
  }
  if (s > 0.42) for (const isl of W.islands) {
    if (!isl.name || !islandSeen(isl)) continue;
    const regionName = (W.get('region', isl.region) || {}).name; if (isl.name === regionName) continue;
    toScreen(isl.x, isl.z - (isl.rz || 40) * 0.9, scr); if (off(scr, 20)) continue;
    labelCand.push({ pri: 1 + Math.hypot(scr.x - camS.w / 2, scr.y - camS.h / 2) / 1e4, kind: 'island', text: WB.text.name(isl.name), x: scr.x, y: scr.y });
  }
  labelCand.sort((a, b) => a.pri - b.pri);
  const n = Math.min(14, labelCand.length), boxes = [];
  for (const m of opt.marks || []) if (m.k === 'gate') { toScreen(m.x, m.z, scr); const t = s / k < 0.076; boxes.push([scr.x - 11 * k, scr.y - 11 * k, scr.x + (t ? 11 : 50) * k, scr.y + 12 * k]); }
  const free = (b) => boxes.every((q) => b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3]);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const L = labelCand[i];
    if (L.kind === 'region') {
      const fs = Math.round(Math.max(13, Math.min(32, 14.5 + (s / k - 0.067) * 240, 19 + s / k * 10)) * k);
      g.font = `600 ${fs}px "Kaiti SC","STKaiti","KaiTi","BiauKai",serif`; 
      const ch = [...L.text], vert = !/[A-Za-z]/.test(L.text), hgt = vert ? ch.length * fs * 1.08 : fs, wd = vert ? fs : g.measureText(L.text).width;
      // tried in turn: left of the place, right of it, further out, above, below
      const gx = Math.min(L.r * 0.8, 150 * k) + wd / 2 + 6 * k, gy = Math.min(L.r * 0.7, 120 * k) + hgt / 2 + 6 * k, tries = [[-gx, 0], [gx, 0], [-gx, -hgt * 0.5], [gx, -hgt * 0.5], [-gx, hgt * 0.5], [gx, hgt * 0.5], [-gx - fs * 1.4, 0], [gx + fs * 1.4, 0], [0, -gy], [0, gy]];
      let at = tries[0], bx = null; const foot = (WB.quest && sim && sim.quest ? 21 : 2) * k; // [guide] room for the stamp; first the spots that no other place lies nearer to, then any free one
      const astray = (x, y, t) => { const own = Math.hypot(t[0], t[1]) - L.r * 0.8; for (const M of labelCand) if (M.kind === 'region' && M !== L && Math.hypot(M.x - x, M.y - y) - M.r * 0.8 < own) return true; return false; };
      for (let pass = 0; pass < 2 && !bx; pass++) for (const t of tries) { const x = L.x + t[0], y = L.y + t[1], b = [x - wd / 2 - 3 * k, y - hgt / 2 - 2 * k, x + wd / 2 + 3 * k, y + hgt / 2 + foot]; if (free(b) && (pass || !astray(x, y, t))) { at = t; bx = b; break; } }
      const X = L.x + at[0], Y = L.y + at[1]; boxes.push(bx || [X - wd / 2, Y - hgt / 2, X + wd / 2, Y + hgt / 2]);
      if (vert) ch.forEach((c, j) => cutLabel(g, c, X, Y - hgt / 2 + (j + 0.5) * fs * 1.08, pal.zhu, Math.max(4, fs * 0.26))); else cutLabel(g, L.text, X, Y, pal.zhu, Math.max(4, fs * 0.26));
      stamp(g, L.id, X, Y + hgt / 2 + 12 * k, 8 * k, sim); // [guide]
    } else {
      const fs = Math.round(14 * k);
      g.font = `600 ${fs}px "Songti SC","STSong","Noto Serif CJK SC",serif`;
      { const wd = g.measureText(L.text).width / 2 + 3 * k, b = [L.x - wd, L.y - 9 * k, L.x + wd, L.y + 9 * k]; if (free(b)) { boxes.push(b); cutLabel(g, L.text, L.x, L.y, pal['jin-2'], 4.4 * k); } }
    }
  }
}
// ---------------------------------------------------------------- [guide] the journey on the chart: a stamp under the name of each place, the red thread from her
// to where she is going, a knot on what she tied it to. Rules and places come from WB.quest; no journey (tests, old saves without it): nothing is drawn.
const stamps = []; // {id, x, y, r} on the static sheet, in canvas px: they can be picked like any mark
const goal = { x: 0, y: 0, z: 0, kind: '', id: '', name: '', r: 0 }, goal2 = { x: 0, y: 0, z: 0, kind: '', id: '', name: '', r: 0 };
let goalOn = false, goal2On = false, goalAt = -1;
function goals(sim, now) { // four times a second: where the thread ends
  if (now - goalAt < 250 && goalAt >= 0) return; goalAt = now;
  const J = WB.quest, q = sim && sim.quest; goalOn = goal2On = false; if (!J || !q || sim.phase === 'fight') return;
  try { goal.name = ''; goalOn = !!J.target(sim, goal); if (q.carry) { goal2.name = ''; goal2On = !!J.second(sim, goal2); } } catch (e) { goalOn = goal2On = false; }
}
function stamp(g, id, x, y, r, sim) {
  const J = WB.quest, S = J && sim && sim.quest && J.STATION ? J.STATION(id) : null; if (!S || !S.steps.length) return;
  const pal = P(); let done = true; for (const st of S.steps) { try { if (!st.done(sim)) { done = false; break; } } catch (e) { done = false; } }
  sealGlyph(g, x, y, r, T(done ? 'quest.seal.done' : 'quest.seal.' + S.act), !done, false, pal.zhu, pal['zq-0']); stamps.push({ k: 'station', id, x, y, r: r * 1.4, done });
}
function bow(g, x, y, r, col) { // the knot
  const p = new Path2D(); p.moveTo(x, y); p.bezierCurveTo(x - r * 0.5, y - r * 1.3, x - r * 1.6, y - r, x - r * 1.5, y); p.bezierCurveTo(x - r * 1.4, y + r * 0.8, x - r * 0.5, y + r * 0.5, x, y);
  p.bezierCurveTo(x + r * 0.5, y - r * 1.3, x + r * 1.6, y - r, x + r * 1.5, y); p.bezierCurveTo(x + r * 1.4, y + r * 0.8, x + r * 0.5, y + r * 0.5, x, y); p.moveTo(x, y); p.lineTo(x - r * 0.8, y + r * 1.5); p.moveTo(x, y); p.lineTo(x + r * 0.8, y + r * 1.5);
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = r * 1.15; g.stroke(p); g.strokeStyle = col; g.lineWidth = r * 0.46; g.stroke(p); g.beginPath(); g.arc(x, y, r * 0.44, 0, 7); g.fillStyle = col; g.fill();
}
function cordTo(g, p0, t, col, w, r, name) { // a slack thread; its end stays on the sheet when the place is off it
  toScreen(t.x, t.z, scr2); const k = camS.k, m = 16 * k, W0 = camS.w, H0 = camS.h, round = camS.rim, dx = scr2.x - p0.x, dy = scr2.y - p0.y; let u = 1;
  if (round) { const R0 = W0 / 2 - 13 * k, L = Math.hypot(scr2.x - W0 / 2, scr2.y - H0 / 2); if (L > R0) u = R0 / L; }
  else { if (scr2.x < m) u = Math.min(u, (p0.x - m) / Math.max(1, -dx)); else if (scr2.x > W0 - m) u = Math.min(u, (W0 - m - p0.x) / Math.max(1, dx)); if (scr2.y < m) u = Math.min(u, (p0.y - m) / Math.max(1, -dy)); else if (scr2.y > H0 - m) u = Math.min(u, (H0 - m - p0.y) / Math.max(1, dy)); }
  const x = p0.x + dx * Math.max(0, u), y = p0.y + dy * Math.max(0, u), L = Math.hypot(x - p0.x, y - p0.y); if (L < r * 2.4) return;
  const sag = Math.min(34 * k, L * 0.12), q = new Path2D(); q.moveTo(p0.x, p0.y); q.quadraticCurveTo((p0.x + x) / 2, (p0.y + y) / 2 + sag, x, y);
  g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = w * 2.6; g.stroke(q); g.strokeStyle = col; g.lineWidth = w; g.stroke(q); bow(g, x, y, r, col);
  if (name) { const fs = Math.round(15 * k); g.font = `600 ${fs}px "Kaiti SC","STKaiti","KaiTi","BiauKai",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const hw = g.measureText(name).width / 2 + 6 * k; cutLabel(g, name, Math.max(hw, Math.min(W0 - hw, x)), y + (y > H0 - 60 * k ? -1 : 1) * (r * 1.5 + fs * 0.9), P().zhu, 5 * k); }
}
function journeyThread(g, opt) {
  const sim = opt.sim; if (!sim || !sim.p) return; goals(sim, opt.now); if (!goalOn && !goal2On) return;
  const k = camS.k, mini = !!opt.mini; toScreen(sim.p.pos.x, sim.p.pos.z, scr); const x = scr.x, y = scr.y, p0 = { x, y };
  if (goal2On) cordTo(g, p0, goal2, '#e79a86', (mini ? 1.5 : 1.8) * k, (mini ? 3.2 : 5) * k, '');
  let named = mini; if (!mini) for (const L of labelCand) if (L.text === goal.name) named = true; // the sheet says that name already
  if (goalOn) cordTo(g, p0, goal, '#d8412c', (mini ? 1.9 : 2.4) * k, (mini ? 4 : 6.4) * k, named ? '' : goal.name);
}
/** What a mark can be tied to. */
const PIN = { bell: 'bell', bellseen: 'bell', bellheard: 'bell', gate: 'gate', npc: 'npc', course: 'course', station: 'place' };
function pinOf(m) { if (!m || !PIN[m.k] || !WB.quest || !WB.quest.pin || !lastSim || !lastSim.quest) return null; return m.k === 'station' && WB.road ? WB.road.stationPin(lastSim, m.id) : { kind: PIN[m.k], id: m.id }; }
function tie(m) { const p = pinOf(m); if (!p) return false; WB.road.togglePin(lastSim, p); goalAt = -1; dirty = true; slipEl._m = null; return true; }

/** The wind-bell rose: north is a small bell hung on the longest ray (our own design). */
function rose(g, x, y, r) {
  const pal = P(), k = camS.k;
  g.save(); g.translate(x, y); g.rotate(camS.rot);
  g.beginPath(); g.arc(0, 2 * k, r * 1.12, 0, Math.PI * 2); g.fillStyle = 'rgba(44,36,66,0.18)'; g.fill();
  g.beginPath(); g.arc(0, 0, r * 1.12, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(0, 0, r * 1.0, 0, Math.PI * 2); g.fillStyle = pal['zq-1']; g.fill();
  // a pinwheel star: eight folded points, each half light and half dark
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, L = i % 2 ? r * 0.58 : r * 0.9, b = Math.PI / 8, w2 = r * 0.24, main = i % 2 === 0;
    for (let q = -1; q <= 1; q += 2) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * L, -Math.cos(a) * L); g.lineTo(Math.sin(a + q * b) * w2, -Math.cos(a + q * b) * w2); g.closePath(); g.fillStyle = main ? (i === 0 ? (q < 0 ? '#ec7a62' : pal.zhu) : (q < 0 ? '#5a68b4' : pal['jin-2'])) : (q < 0 ? '#f8cf86' : '#f0a83a'); g.fill(); }
  }
  g.beginPath(); g.arc(0, 0, r * 0.13, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
  g.rotate(-camS.rot);
  g.font = `600 ${Math.round(17 * k)}px "Kaiti SC","STKaiti","KaiTi",serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  cutLabel(g, T('hud.compass.n'), Math.sin(camS.rot) * r * 1.42, -Math.cos(camS.rot) * r * 1.42, pal.zhu, 4.5 * k);
  g.restore();
}
/** What moves: islands inking in, lane pulses (downwind), her trail and her hat. */
function drawMoving(g, opt) {
  const pal = P(), s = camS.s, px = 1 / s, now = opt.now, mini = !!opt.mini, k = camS.k;
  worldTf(g);
  let builds = 0; // [ui2] 7b: at most one island's ink is BUILT per frame (the first raster was ≈ 96 ms of them at once)
  for (const [isl, t0] of inkAt) {
    const u = Math.max(0, Math.min(1, (now - t0) / INK_MS)); opt.anim = true;
    if (Math.hypot(isl.x - camS.cx, isl.z - camS.cz) > Math.hypot(camS.w, camS.h) / s) continue;
    if (!built.has(isl)) { inkAt.set(isl, now); if (builds++ > 0 || !buildSome(isl, 2.5)) continue; } // [ui2] sampled across frames; the ink-in starts once it is built
    const rr = Math.max(isl.rx || 40, isl.rz || 40) * (0.2 + 1.3 * u);
    g.save(); g.beginPath(); g.arc(isl.x, -isl.z, rr, 0, Math.PI * 2); g.clip();
    drawIsland(g, isl, s, 0.25 + 0.75 * u, false); g.restore();
  }
  // lane pulses: a brighter bead travelling downwind along each live lane, slow
  if (!reduced() && opt.marks) {
    g.lineCap = 'round';
    for (const m of opt.marks) {
      if (m.k !== 'lane') continue;
      const L = laneLen(m.lane); if (!L) continue;
      const ph = ((now / 1000) / (L.len / 22) + L.seed) % 1, u = L.down ? ph : 1 - ph;
      lanePt(m.lane, L, u, scr2);
      g.beginPath(); g.arc(scr2.x, -scr2.z, (mini ? 3.4 : 4.6) * px * k, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(scr2.x, -scr2.z, (mini ? 2 : 2.8) * px * k, 0, Math.PI * 2); g.fillStyle = '#23897f'; g.fill();
      opt.anim = true;
    }
  }
  // the trail of her last minute
  const n = trail.n; g.lineCap = 'round';
  for (let i = 1; i < n; i++) {
    const a = (trail.i - n + i - 1 + TRAIL) % TRAIL, b = (a + 1) % TRAIL;
    if (i % 3 === 0) continue; g.strokeStyle = K().hexA(pal.zhu, 0.25 + 0.65 * i / n); g.lineWidth = 2.2 * px * k;
    g.beginPath(); g.moveTo(trail.x[a], -trail.z[a]); g.lineTo(trail.x[b], -trail.z[b]); g.stroke();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const sim = opt.sim;
  journeyThread(g, opt); // [guide]
  if (!mini && aimOn) { g.beginPath(); g.arc(camS.w / 2, camS.h / 2, 15 * k, 0, Math.PI * 2); g.strokeStyle = '#fff'; g.lineWidth = 5 * k; g.stroke(); g.strokeStyle = pal.zhu; g.lineWidth = 2 * k; g.stroke(); } // [guide] keys and pad pick what is in this ring
  if (sim && sim.p) hat(g, sim.p.pos.x, sim.p.pos.z, sim.p.yaw, (mini ? 4.2 : 5.5) * k);
}
function hat(g, x, z, yaw, r) { // her straw hat from above: a gold sticker, a vermilion point where she looks
  const pal = P(); toScreen(x, z, scr);
  const a = yaw + camS.rot, fx = Math.sin(a), fy = -Math.cos(a), R1 = r * 1.35, p = new Path2D();
  p.moveTo(scr.x + fx * R1 * 2, scr.y + fy * R1 * 2); p.lineTo(scr.x + fy * R1 * 0.72 + fx * R1 * 0.8, scr.y - fx * R1 * 0.72 + fy * R1 * 0.8); p.lineTo(scr.x - fy * R1 * 0.72 + fx * R1 * 0.8, scr.y + fx * R1 * 0.72 + fy * R1 * 0.8); p.closePath();
  g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = r * 0.9; g.stroke(p); g.beginPath(); g.arc(scr.x, scr.y, R1 + r * 0.45, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
  g.fillStyle = pal.zhu; g.fill(p);
  g.beginPath(); g.arc(scr.x, scr.y, R1, 0, Math.PI * 2); g.fillStyle = '#f0a83a'; g.fill();
  g.beginPath(); g.arc(scr.x, scr.y, R1 * 0.5, 0, Math.PI * 2); g.fillStyle = '#f8cf86'; g.fill(); g.strokeStyle = '#a9681a'; g.lineWidth = Math.max(1, r * 0.16); g.stroke();
}
const laneCache = new Map();
function laneLen(l) {
  let c = laneCache.get(l);
  if (c && c.pts === l.pts) return c;
  const pts = l.pts, cum = new Float32Array(pts.length); let len = 0;
  for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); cum[i] = len; }
  const dx = pts[pts.length - 1].x - pts[0].x, dz = pts[pts.length - 1].z - pts[0].z;
  c = { pts, cum, len, down: dx * 0.8 + dz * 0.6 >= 0, seed: (l.id.length * 0.137) % 1 };
  laneCache.set(l, c); return c;
}
function lanePt(l, c, u, out) {
  const d = u * c.len, pts = l.pts; let i = 1;
  while (i < pts.length - 1 && c.cum[i] < d) i++;
  const a = c.cum[i - 1], b = c.cum[i], t = b > a ? (d - a) / (b - a) : 0;
  out.x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t; out.z = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t;
  return out;
}

// ---------------------------------------------------------------- her trail (last minute, sampled every 0.5 s)
const TRAIL = 120, trail = { x: new Float32Array(TRAIL), z: new Float32Array(TRAIL), i: 0, n: 0, at: 0 };
function trailStep(sim, now) {
  if (now - trail.at < 500) return;
  trail.at = now;
  const p = sim.p.pos;
  const last = (trail.i - 1 + TRAIL) % TRAIL;
  if (trail.n && Math.hypot(trail.x[last] - p.x, trail.z[last] - p.z) > 400) trail.n = 0; // a teleport cuts the thread
  trail.x[trail.i] = p.x; trail.z[trail.i] = p.z; trail.i = (trail.i + 1) % TRAIL; trail.n = Math.min(TRAIL, trail.n + 1);
}

// ---------------------------------------------------------------- marks cache (recomputed when the save's contents change)
let marks = [], markSig = '';
function sigOf(sim) {
  const enc = sim.encores ? Object.keys(sim.encores).length : 0;
  return earGen + '|' + sim.visited.size + '|' + sim.found.size + '|' + sim.seen.size + '|' + sim.won.size + '|' + (sim.lit ? sim.lit.size : 0) + '|' + Object.keys(sim.grades).length + '|' + (sim.records ? Object.keys(sim.records).length : 0) + '|' + enc + '|' + (W.lanes ? W.lanes.length : 0);
}
function refreshMarks(sim) {
  const sg = sigOf(sim);
  if (sg === markSig) return false;
  markSig = sg; marks = AT().marks(AT().view(sim)); earMarks(sim, marks); chartGen++; return true; // [ui2] + heard / seen bells
}

// ---------------------------------------------------------------- DOM: minimap + full map
let mini = null, mctx = null, big = null, bigCanvas = null, bctx = null, open = false;
let stat = null, sctx = null, staticKey = '', lastSim = null, slipEl = null, legendEl = null, headBtn = null;
const view = { cx: 0, cz: 0, s: 0.5 }, dpr = () => Math.min(2, root.devicePixelRatio || 1);
const prefsObj = { heading: false };
const cost = { mini: 0, miniN: 0, big: 0, bigN: 0, stat: 0, statN: 0 };
let miniAt = 0, bigAt = 0, dirty = true, sizeW = 0, sizeH = 0, needSize = true;
function loadPrefs() { try { const o = JSON.parse(localStorage.getItem(AT().CHART_KEY) || '{}'); prefsObj.heading = !!(o && o.heading); } catch (e) { /* defaults */ } }
function savePrefs() { try { if (!/shot=1/.test(location.search)) localStorage.setItem(AT().CHART_KEY, JSON.stringify(prefsObj)); } catch (e) { /* ignore */ } }

function fitScale() { const k = dpr(); return Math.min(sizeW, sizeH) / (2 * R * 1.06) / k; }
function clampView() {
  const f = fitScale();
  view.s = Math.max(f * 0.9, Math.min(8, view.s));
  const r = Math.hypot(view.cx, view.cz); if (r > R) { view.cx *= R / r; view.cz *= R / r; }
}
function measure() {
  if (!bigCanvas) return;
  const r = bigCanvas.getBoundingClientRect(), k = dpr(); // read only when opened or resized
  sizeW = Math.max(2, Math.round(r.width * k)); sizeH = Math.max(2, Math.round(r.height * k));
  if (bigCanvas.width !== sizeW || bigCanvas.height !== sizeH) { bigCanvas.width = sizeW; bigCanvas.height = sizeH; }
  if (!stat) { stat = document.createElement('canvas'); sctx = stat.getContext('2d'); }
  if (stat.width !== sizeW || stat.height !== sizeH) { stat.width = sizeW; stat.height = sizeH; }
  needSize = false; dirty = true;
}
function drawBig(sim, now) {
  if (!open || !bigCanvas || !sim) return;
  if (needSize) measure();
  const k = dpr();
  Object.assign(camS, { cx: view.cx, cz: view.cz, s: view.s * k, ox: sizeW / 2, oy: sizeH / 2, rot: 0, w: sizeW, h: sizeH, k, rim: false });
  const key = exploredGen + ',' + view.cx.toFixed(1) + ',' + view.cz.toFixed(1) + ',' + view.s.toFixed(4) + ',' + markSig + ',' + compGen + ',' + seenList.length + ',' + sizeW + 'x' + sizeH;
  const t0 = performance.now();
  const opt = { sim, marks, now, mini: false, anim: false };
  if (key !== staticKey || dirty) { staticKey = key; dirty = false; drawStatic(sctx, opt); cost.stat += performance.now() - t0; cost.statN++; }
  bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.drawImage(stat, 0, 0);
  drawMoving(bctx, opt); lastAnim = opt.anim;
  cost.big += performance.now() - t0; cost.bigN++;
}
function drawMini(sim, now) {
  if (!mini || mini.hidden || !sim || !sim.p) return;
  const t0 = performance.now();
  const k = dpr(), w = mini.width, h = mini.height;
  if (w < 4) return;
  // the minimap shows ~340 m to the rim: the nearest island and bell-lane read; nothing drawn smaller than 2 px
  const s = (w / 2) / 340;
  Object.assign(camS, { cx: sim.p.pos.x, cz: sim.p.pos.z, s, ox: w / 2, oy: h / 2, rot: prefsObj.heading ? -sim.p.yaw : 0, w, h, k: w / 136, rim: true });
  const g = mctx;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
  g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 0.5, 0, Math.PI * 2); g.clip();
  const opt = { sim, marks, now, mini: true, anim: false };
  drawStatic(g, opt); drawMoving(g, opt);
  g.restore();
  const pal = P();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = 'rgba(44,40,80,0.2)'; g.lineWidth = 3 * k; g.beginPath(); g.arc(w / 2, h / 2 + 1.5 * k, w / 2, 0, Math.PI * 2); g.stroke(); // the window's inner shade
  // north on the rim (moves with heading-up)
  const a = camS.rot, nx = w / 2 + Math.sin(a) * (w / 2 - 9 * camS.k), ny = h / 2 - Math.cos(a) * (h / 2 - 9 * camS.k);
  g.font = `600 ${Math.max(13, Math.round(13 * camS.k))}px "Kaiti SC","STKaiti","KaiTi",serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.beginPath(); g.arc(nx, ny, 9 * camS.k, 0, Math.PI * 2); g.fill();
  g.fillStyle = pal.zhu; g.fillText(T('hud.compass.n'), nx, ny + 0.5);
  cost.mini += performance.now() - t0; cost.miniN++;
}
function sizeMini() {
  if (!mini) return;
  const r = mini.getBoundingClientRect(), k = dpr(), w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k));
  if (mini.width !== w || mini.height !== h) { mini.width = w; mini.height = h; }
}

// ---------------------------------------------------------------- slips (hover / tap), legend, keys, pointer, gamepad
function hit(cx, cy) {
  const k = dpr(), x = cx * k, y = cy * k; let best = null, bd = 16 * k;
  Object.assign(camS, { cx: view.cx, cz: view.cz, s: view.s * k, ox: sizeW / 2, oy: sizeH / 2, rot: 0, w: sizeW, h: sizeH, k });
  for (const m of marks) {
    if (m.x === undefined) continue;
    toScreen(m.x, m.z, scr); const d = Math.hypot(scr.x - x, scr.y - y);
    if (d < bd) { bd = d; best = m; }
  }
  for (const m of stamps) { const d = Math.hypot(m.x - x, m.y - y); if (d < Math.min(bd, 18 * k)) { bd = d; best = m; } } // [guide]
  if (!best && lastSim) { toScreen(lastSim.p.pos.x, lastSim.p.pos.z, scr); if (Math.hypot(scr.x - x, scr.y - y) < 14 * k) best = { k: 'you' }; }
  return best;
}
// [guide] keys and pad: what lies in the ring at the middle of the sheet
let aimOn = false;
function aim() { aimOn = true; const m = hit(sizeW / dpr() / 2, sizeH / dpr() / 2); showSlip(m && m.k !== 'you' ? m : null, sizeW / dpr() / 2 + 12, sizeH / dpr() / 2); return m; }
/** Enter, pad A: tie the thread to what the ring holds; nothing there: back to her. */
function confirm() { const m = hit(sizeW / dpr() / 2, sizeH / dpr() / 2); if (m && tie(m)) { aim(); return; } centreOnHer(); showSlip(null); aimOn = false; }
function slipFor(m) {
  const st = WB.journal && WB.journal.store ? WB.journal.store() : null;
  const box = document.createElement('div');
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  if (m.k === 'bell') {
    const s = st && st.bells[m.id];
    box.append(h('b', '', m.name || T('hud.bell')), h('span', '', s ? T('map.slip.rang', AT().dayName(s.d) + ' · ' + AT().hourName(s.t)) : T('map.slip.unknown')));
  } else if (m.k === 'gate') {
    box.append(h('b', '', WB.text.name(m.name)), h('span', '', WB.text.name(m.gateName) + ' · ' + T(m.won ? 'map.slip.won' : 'map.slip.met')));
    const row = h('span', 'mv');
    m.songs.forEach((nm, i) => { const it = h('i', ''); it.append(AT().kit.gradeSeal(m.best.grades[i], 18), h('em', '', nm)); if (m.best.encore[i]) it.classList.add('enc'); row.appendChild(it); });
    box.appendChild(row);
  } else if (m.k === 'note') box.append(h('q', '', m.text));
  else if (m.k === 'npc') box.append(h('b', '', WB.text.name(m.name)), h('span', '', T('map.slip.met')));
  else if (m.k === 'you') box.append(h('span', '', T('map.slip.you')));
  else if (m.k === 'station') { const S = WB.quest.STATION(m.id), c = S.steps.find((q) => { try { return !q.done(lastSim); } catch (e) { return false; } }); box.append(h('b', '', WB.road ? WB.road.stName(m.id) : m.id), h('span', '', c ? T(c.text) : T('road.walked'))); } // [guide]
  else if (m.k === 'bellseen') box.append(h('b', '', m.name || T('hud.bell')), h('span', '', T('map.slip.silent'))); // [guide]
  else if (m.k === 'bellheard') box.append(h('span', '', T('map.slip.heard')));
  else return null;
  const pin = pinOf(m); if (pin) { const tied = WB.road && WB.road.samePin(lastSim, pin), t = h('span', 'pin' + (tied ? ' on' : ''), T(tied ? 'map.slip.untie' : 'map.slip.tie')); if (WB.road) t.prepend(WB.road.knot()); box.append(t); }
  return box;
}
function showSlip(m, cx, cy) {
  if (!slipEl) return;
  if (!m) { slipEl.hidden = true; slipEl._m = null; return; }
  if (slipEl._m === m && !slipEl.hidden) return;
  const c = slipFor(m); if (!c) { slipEl.hidden = true; return; }
  slipEl.textContent = ''; slipEl.append(...c.childNodes); slipEl._m = m; slipEl.hidden = false;
  const W2 = sizeW / dpr(), H2 = sizeH / dpr();
  slipEl.style.left = Math.min(W2 - 250, Math.max(8, cx + 14)) + 'px'; slipEl.style.top = Math.min(H2 - 160, Math.max(8, cy - 20)) + 'px';
  if (WB.ui && WB.ui.sound) WB.ui.sound('ui.move');
}
function zoomAt(f, cx, cy) {
  const k = dpr(), x = cx === undefined ? 0 : cx * k - sizeW / 2, y = cy === undefined ? 0 : cy * k - sizeH / 2;
  const s0 = view.s * k; const wx = view.cx + x / s0, wz = view.cz - y / s0;
  view.s *= f; clampView();
  const s1 = view.s * k; view.cx = wx - x / s1; view.cz = wz + y / s1; clampView();
}
function centreOnHer() { if (lastSim) { view.cx = lastSim.p.pos.x; view.cz = lastSim.p.pos.z; } }
function fitAll() { view.cx = 0; view.cz = 0; view.s = fitScale(); }
/** [ui2] 7b: fit to what she knows (explored cells, rung bells, her place) plus a margin of the unknown; again → the whole ring. */
function knownBox() {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0; const c = CELL();
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) if (explored[j * GRID + i] === 1) { const x = -R + (i + 0.5) * c, z = -R + (j + 0.5) * c; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; n++; }
  if (lastSim && lastSim.p) { const p = lastSim.p.pos; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); n++; }
  goalAt = -1; goals(lastSim, 0); if (goalOn) { x0 = Math.min(x0, goal.x); x1 = Math.max(x1, goal.x); z0 = Math.min(z0, goal.z); z1 = Math.max(z1, goal.z); } // [guide] the chart opens on where she is going as well
  return n ? { x0, x1, z0, z1 } : null;
}
function fitKnown() {
  if (needSize) measure();
  const b = knownBox(); if (!b) { fitAll(); return; }
  const mx = Math.max(320, 0.35 * (b.x1 - b.x0)), mz = Math.max(320, 0.35 * (b.z1 - b.z0));
  const w = b.x1 - b.x0 + 2 * mx, d = b.z1 - b.z0 + 2 * mz, k = dpr();
  view.cx = (b.x0 + b.x1) / 2; view.cz = (b.z0 + b.z1) / 2;
  view.s = Math.min(sizeW / k / w, sizeH / k / d);
  clampView();
}
let fitWhole = false;
function fit() { fitWhole = !fitWhole && Math.abs(view.s - knownS) < 1e-6; if (fitWhole) fitAll(); else { fitKnown(); knownS = view.s; } }
let knownS = -1;
function onKey(e) {
  if (!open) return;
  const c = e.code, step = 0.12 * Math.min(sizeW, sizeH) / dpr() / view.s;
  let used = true;
  if (c === 'ArrowLeft') view.cx -= step; else if (c === 'ArrowRight') view.cx += step;
  else if (c === 'ArrowUp') view.cz += step; else if (c === 'ArrowDown') view.cz -= step;
  else if (c === 'Equal' || c === 'NumpadAdd' || e.key === '+') zoomAt(1.25); else if (c === 'Minus' || c === 'NumpadSubtract' || e.key === '-') zoomAt(0.8);
  else if (c === 'Digit0' || c === 'Numpad0') fit(); else if (c === 'Enter' || c === 'NumpadEnter') { if (e.target && e.target.closest && e.target.closest('button')) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) confirm(); return; } // [guide]
  else used = false;
  if (used) { e.preventDefault(); e.stopImmediatePropagation(); clampView(); if (c.indexOf('Arrow') === 0) aim(); else showSlip(null); }
}
let padAt = 0, padA = true;
function pad(dt) {
  const gp = navigator.getGamepads ? navigator.getGamepads() : null; if (!gp) return;
  for (const p of gp) {
    if (!p || !p.axes || p.axes.length < 4) continue;
    const ax = Math.abs(p.axes[0]) > 0.18 ? p.axes[0] : 0, ay = Math.abs(p.axes[1]) > 0.18 ? p.axes[1] : 0, zy = Math.abs(p.axes[3]) > 0.25 ? p.axes[3] : 0;
    if (ax || ay) { const sp = 700 * dt / view.s; view.cx += ax * sp; view.cz -= ay * sp; clampView(); aim(); }
    { const a = !!(p.buttons && p.buttons[0] && p.buttons[0].pressed); if (a && !padA) confirm(); padA = a; } // [guide]
    if (zy) zoomAt(Math.exp(-zy * dt * 2));
    if (p.buttons && p.buttons[1] && p.buttons[1].pressed && performance.now() - padAt > 300) { padAt = performance.now(); toggle(false); }
    break;
  }
}
function build() {
  const head = big.querySelector('.bigmap-head');
  big.classList.add('atl-chart');
  if (head) {
    for (const n of [...head.childNodes]) if (n.id !== 'mapclose') n.remove();
    const title = document.createElement('h3'); title.className = 'atl-vtitle'; title.textContent = T('map.title');
    const row = document.createElement('div'); row.className = 'atl-maprow';
    const lg = document.createElement('button'); lg.type = 'button'; lg.className = 'atl-btn'; lg.textContent = T('map.legend.show');
    headBtn = document.createElement('button'); headBtn.type = 'button'; headBtn.className = 'atl-btn';
    const fitB = document.createElement('button'); fitB.type = 'button'; fitB.className = 'atl-btn'; fitB.textContent = T('map.fit');
    const here = document.createElement('button'); here.type = 'button'; here.className = 'atl-btn'; here.textContent = T('map.here');
    row.append(lg, fitB, here, headBtn);
    legendEl = document.createElement('div'); legendEl.className = 'atl-legend'; legendEl.hidden = true;
    for (const k of ['map.legend.1', 'map.legend.2', 'map.legend.3'].concat(WB.quest ? ['map.legend.4'] : [])) { const p = document.createElement('p'); p.textContent = T(k); legendEl.appendChild(p); }
    const keys = document.createElement('p'); keys.className = 'atl-keys'; keys.textContent = T('map.keys');
    head.prepend(title); head.append(row, legendEl, keys);
    const close = head.querySelector('#mapclose'); if (close) { close.textContent = '✕'; close.setAttribute('aria-label', T('map.close')); close.title = T('map.close'); close.className = 'atl-close'; big.appendChild(close); }
    lg.onclick = () => { legendEl.hidden = !legendEl.hidden; };
    fitB.onclick = () => { fit(); };
    here.onclick = () => { centreOnHer(); };
    const syncHead = () => { headBtn.textContent = T(prefsObj.heading ? 'map.heading.up' : 'map.heading.north'); headBtn.setAttribute('aria-pressed', String(prefsObj.heading)); };
    headBtn.onclick = () => { prefsObj.heading = !prefsObj.heading; savePrefs(); syncHead(); miniAt = 0; };
    syncHead();
  }
  slipEl = document.createElement('div'); slipEl.className = 'atl-slip'; slipEl.hidden = true; slipEl.setAttribute('role', 'status'); big.appendChild(slipEl);
}
function toggle(force) {
  const next = force === undefined ? !open : !!force;
  if (next === open) return open;
  open = next;
  if (big) big.hidden = !open;
  if (open) {
    needSize = true; dirty = true; inkCheck = 0;
    if (lastSim) { measure(); fitKnown(); knownS = view.s; fitWhole = false; } // [ui2] 7b: opens on what she knows
    if (WB.ui && WB.ui.sound) WB.ui.sound('ui.open');
    aimOn = false; padA = true; goalAt = -1; // [guide]
  } else { showSlip(null); if (legendEl) legendEl.hidden = true; if (WB.ui && WB.ui.sound) WB.ui.sound('ui.close'); }
  return open;
}
function init(o) {
  mini = o.mini; mctx = mini && mini.getContext('2d');
  big = o.big; bigCanvas = o.bigCanvas; bctx = bigCanvas && bigCanvas.getContext('2d');
  loadPrefs();
  if (o.close) o.close.addEventListener('click', () => toggle(false));
  if (mini && o.miniClick) mini.parentNode.addEventListener('click', o.miniClick);
  root.addEventListener('resize', () => { needSize = true; miniSized = false; });
  root.addEventListener('keydown', onKey, true);
  if (!bigCanvas) return;
  build();
  bigCanvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); showSlip(null); }, { passive: false });
  const pts = new Map(); let pinch = null, moved = 0;
  bigCanvas.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; try { bigCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } pinch = pts.size === 2 ? { d: dist2(pts) } : null; });
  bigCanvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') showSlip(hit(e.offsetX, e.offsetY), e.offsetX, e.offsetY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 1) { view.cx -= dx / view.s; view.cz += dy / view.s; }
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2 && pinch) { const d = dist2(pts); zoomAt(d / (pinch.d || d)); pinch.d = d; }
    clampView(); if (moved > 6) showSlip(null);
  });
  bigCanvas.addEventListener('pointerup', (e) => { if (pts.size === 1 && moved < 6) { const m = hit(e.offsetX, e.offsetY); aimOn = false; if (m) tie(m); showSlip(m, e.offsetX, e.offsetY); } pts.delete(e.pointerId); pinch = null; }); // [guide] a click ties the thread, a second one unties it
  bigCanvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = null; });
}
function dist2(pts) { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }

// [ui2] 7b: the minimap's first raster, one piece a turn: the paper and cloud tiles, the composite canvas, then the draw
let warmStep = 0;
function warmMini() {
  if (warmStep === 0 && mctx) { K().paperTile(1); }
  else if (warmStep === 1 && mctx) { K().cloudTile(); patterns(mctx); }
  else if (warmStep === 2) { ensureComp(); if (!miniSized && mini) { sizeMini(); miniSized = mini.width > 4; } }
  warmStep++;
}
const lastReveal = { x: 1e9, z: 1e9 };
let miniSized = false, lastNow = 0, inkCheck = 0, looking = false, hudEl = null, lastAnim = true, drawnGen = -1;
const lastV = { s: 0, cx: 0, cz: 0, px: 0, pz: 0, yaw: 0 };
function miniShown() {
  if (!mini) return false;
  if (!hudEl) hudEl = mini.closest('#hud') || mini.parentNode;
  return !(hudEl && hudEl.hidden) && !document.body.classList.contains('shot') && !(mini.parentNode && mini.parentNode.dataset && mini.parentNode.dataset.dim === 'hide');
}
function update(sim, frame) {
  lastSim = sim;
  if (!sim || !sim.p) return;
  const now = performance.now(), dt = lastNow ? Math.min(0.25, (now - lastNow) / 1000) : 0; lastNow = now;
  const p = sim.p.pos;
  if (Math.hypot(p.x - lastReveal.x, p.z - lastReveal.z) > 12) { reveal(p.x, p.z); lastReveal.x = p.x; lastReveal.z = p.z; }
  trailStep(sim, now);
  earStep(sim, now); // [ui2]
  if (WB.journal && WB.journal.tick) WB.journal.tick(sim, frame, dt);
  if (WB.select && WB.select.hold) WB.select.hold(sim, dt);
  if (frame % 30 === 0 || (open && frame % 6 === 0)) refreshMarks(sim);
  if (now - inkCheck > (inkAt.size ? 100 : 500)) { inkCheck = now; looking = open || miniShown(); syncInk(now, looking); }
  if (open) {
    pad(dt);
    const moved = view.s !== lastV.s || view.cx !== lastV.cx || view.cz !== lastV.cz || Math.abs(p.x - lastV.px) + Math.abs(p.z - lastV.pz) > 0.5 / Math.max(0.05, view.s) || sim.p.yaw !== lastV.yaw;
    if (needSize || dirty || moved || drawnGen !== chartGen || (lastAnim && now - bigAt > (inkAt.size ? 33 : 66))) {
      bigAt = now; drawnGen = chartGen; Object.assign(lastV, { s: view.s, cx: view.cx, cz: view.cz, px: p.x, pz: p.z, yaw: sim.p.yaw });
      drawBig(sim, now);
    }
  } else if (now - miniAt > 100 && looking) {
    miniAt = now;
    if (warmStep < 3) { warmMini(); return; } // [ui2] 7b: the minimap's first raster spread over frames
    if (!miniSized && mini) { sizeMini(); miniSized = mini.width > 4; }
    drawMini(sim, now);
  }
}

/** The old top-down call (WB.flat): the same chart round (cx, cz) at `scale` px/m. */
function drawWorld(g, sim, cx, cz, s, ox, oy, opts) {
  opts = opts || {};
  refreshSeen(); if (sim && sim.visited) refreshMarks(sim);
  Object.assign(camS, { cx, cz, s, ox, oy, rot: 0, w: g.canvas.width, h: g.canvas.height, k: Math.min(2, root.devicePixelRatio || 1), rim: false });
  for (const isl of seenList) if (!baked.has(isl) && !queue.includes(isl)) queue.push(isl);
  pump();
  const o = { sim, marks, now: performance.now(), mini: !opts.labels, anim: false };
  drawStatic(g, o); drawMoving(g, o);
}

WB.map = { GRID, REVEAL, explored, reveal, isExplored, setExplored, init, toggle, isOpen: () => open, update, drawWorld, islandImage, view,
  prefs: () => prefsObj, stats: () => ({ mini: cost.miniN ? cost.mini / cost.miniN : 0, big: cost.bigN ? cost.big / cost.bigN : 0, stat: cost.statN ? cost.stat / cost.statN : 0, n: [cost.miniN, cost.bigN, cost.statN], built: built.size, baked: baked.size, pending: inkAt.size, queue: queue.length, reset() { for (const k in cost) cost[k] = 0; } }),
  fit, centre: centreOnHer, redraw: () => { dirty = true; miniAt = 0; chartGen++; },
  /** pictures and tests: bake every seen island now (≈ 0.3 s once), no ink-in */
  warm() { refreshSeen(); for (const isl of seenList) if (!baked.has(isl)) bake(isl); queue.length = 0; inkAt.clear(); chartGen++; return baked.size; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
