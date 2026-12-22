/* fx — slot 'fx' (owner: stage, round 8a): what flies through a duel and what the wind of the open world looks like, all of it cut
   paper (WB.fxPaper: opaque, crisp, no glow bodies, no textures).
     bullets        s.enemy / s.friendly → WB.fxBullets (a cut-out per kind; its border turns vermilion within the beat)
     对消 cancels    s.pops through our own cursor: a bullet tears into two halves of itself (heavy: 5–7 pieces) as the true wave of
                    the strike (WB.feel.wave) reaches it · a pop ring cut like a star · chips · a punched dot flies home to her
     strikes        a crescent of layered paper sweeps, a sticker is stamped (妙 gold burst · 准 aqua round · 散 grey torn corner),
                    the wave is a thin cut ring that runs at its real speed; ≥ 4 in one strike: a rosette opens
     the traveller  two crêpe ribbons from the shoulders (length and wave tell the speed), a ring cut at her feet on the beat,
                    one little pinwheel per level of resonance, spray / blades / petals off what she skims, her wake as dashes
     the duel       loops, bell waves, columns, the keeper's clock, the torn rim of a hit; the rest is fx-duel.js
     wind ways      two strips of paper wound round every live lane, darts running along them
   Drives WB.fxAir (sky's), WB.fxWays, WB.fxDuel, and flushes WB.fxPaper. No per-frame allocation. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, FP = WB.fxPaper, F = FP.F, ID = FP.ID, smooth = FP.smooth, rnd = FP.rnd, C = FP.col;
const TAU = Math.PI * 2, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), NOARR = [], ZV = { x: 0, y: 0, z: 0 };
const WHITE = C('white'), RIBA = C('ribA'), RIBB = C('ribB'), WIND = C('wind'), WINDD = C('windD'), MIAO = C('miao'), MIAOD = C('miaoD'), ZHUN = C('zhun'), ZHUND = C('zhunD'), SAN = C('san'), SAND = C('sanD'), BELL = C('bell'), BELLD = C('bellD');
const packOf = (c) => FP.pack(WB.colour.lin(c)), WATER = packOf(WB.colour.GROUND.waterB), LEAFS = { maple: ['leaf', 'b_leaf', 'b_leafD'], home: ['bitpetal', 'b_petal', 'white'], wisteria: ['bitpetal', 'k_zhinu', 'white'] }, GRASS = packOf(WB.colour.LEAF.birch.m), GRASSD = packOf(WB.colour.LEAF.bamboo.d);
const hexPack = new Map(), hexCol = (h) => { let v = hexPack.get(h); if (v === undefined) { const q = [1, 3, 5].map((i) => Math.pow(parseInt(String(h).slice(i, i + 2), 16) / 255, 2.2)); v = FP.ofLight(q[0], q[1], q[2]); hexPack.set(h, v); } return v; };

// ------------------------------------------------------------------ kinds
const kindCache = new Map();
function kindInfo(name) {
  let k = kindCache.get(name);
  if (!k) { const B = WB.bullets, d = B ? B.kind(name) : null, KS = WB.fxBullets.KSHAPE, shape = d && KS[d.shape] !== undefined ? KS[d.shape] : KS[name] !== undefined ? KS[name] : B ? B.shapeIndex(name) : 0; k = { shape, w: d ? d.w : 0, st: WB.fxBullets.styleOf(name, shape) }; kindCache.set(name, k); }
  return k;
}
const seen = new WeakMap(); let seedN = 1; const seedOf = (o) => { let v = seen.get(o); if (v === undefined) { v = seedN++; seen.set(o, v); } return v; };

// ------------------------------------------------------------------ wind lanes sampled once (4 m steps): x y z · tangent · distance
const laneCache = new Map();
function laneSamples(lane) {
  let L = laneCache.get(lane.id); if (L) return L;
  const W = WB.world, out = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, t: 0, dist: 0 }, len = lane.length || 200, n = Math.max(8, Math.min(900, Math.ceil(len / 4))), a = new Float32Array((n + 1) * 7); let ok = typeof W.lanePoint === 'function';
  for (let i = 0; i <= n; i++) {
    const t = i / n; let x, y, z, tx, ty, tz;
    if (ok) { W.lanePoint(lane, t, out); x = out.x; y = out.y; z = out.z; tx = out.tx; ty = out.ty; tz = out.tz; if (!isFinite(x)) ok = false; }
    if (!ok) { const pts = lane.pts, f = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(f)), u = f - k, p0 = pts[k], p1 = pts[k + 1]; x = p0.x + (p1.x - p0.x) * u; y = p0.y + (p1.y - p0.y) * u; z = p0.z + (p1.z - p0.z) * u; tx = p1.x - p0.x; ty = p1.y - p0.y; tz = p1.z - p0.z; }
    const l = Math.hypot(tx, ty, tz) || 1, o = i * 7; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = tx / l; a[o + 4] = ty / l; a[o + 5] = tz / l; a[o + 6] = t * len;
  }
  L = { a, n, len, r: lane.r || 8, cx: 0, cy: 0, cz: 0, rad: 0 }; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i <= n; i++) for (let k = 0; k < 3; k++) { const v = a[i * 7 + k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  L.cx = (lo[0] + hi[0]) / 2; L.cy = (lo[1] + hi[1]) / 2; L.cz = (lo[2] + hi[2]) / 2; L.rad = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 10;
  laneCache.set(lane.id, L); return L;
}
function laneIsLive(S, s, lane) { if (S && typeof S.laneLive === 'function') { try { return !!S.laneLive(s, lane); } catch (e) { /* fall through */ } } return !!(s.visited && s.visited.has && s.visited.has(lane.a) && s.visited.has(lane.b)); }
/** A live way: two strips wound round its middle, a file of darts flying along it. */
function drawLane(L, inside, woven, low) {
  const a = L.a, T = F.t, A = woven ? BELL : WIND, B = woven ? WHITE : WHITE, R = L.r * 0.42;
  for (let i = 0, step = 1; i < L.n; i += step) { // [arts] 8r a long way too is a curve near by (4 m a piece), coarser far off; steps stay on even marks
    const o = i * 7, mx = a[o] - F.eye[0], my = a[o + 1] - F.eye[1], mz = a[o + 2] - F.eye[2], d = Math.hypot(mx, my, mz); step = d > 420 && !(i & 3) ? 4 : d > 160 && !(i & 1) ? 2 : 1; if (d > 1100 || (d > 20 && mx * F.fwd[0] + my * F.fwd[1] + mz * F.fwd[2] < -6)) continue;
    const q2 = Math.min(L.n, i + step) * 7, near = smooth(4, 12, d), e0 = Math.min(1, a[o + 6] / 24, (L.len - a[o + 6]) / 24), e1 = Math.min(1, a[q2 + 6] / 24, (L.len - a[q2 + 6]) / 24), hw = Math.max(0.2, d * F.px * 0.9) * near * (inside ? 0.7 : 1);
    for (let s = 0; s < (low ? 1 : 2); s++) {
      const pt = (k, ph, out) => { const tx = a[k + 3], ty = a[k + 4], tz = a[k + 5]; let ux = tz, uz = -tx; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; const vx = ty * uz, vy = tz * ux - tx * uz, vz = -ty * ux, an = a[k + 6] * 0.085 + ph - T * 0.5, ca = Math.cos(an), sa = Math.sin(an); TP[out + 3] = ux * ca + vx * sa; TP[out + 4] = vy * sa; TP[out + 5] = uz * ca + vz * sa; TP[out] = a[k] + TP[out + 3] * R; TP[out + 1] = a[k + 1] + TP[out + 4] * R; TP[out + 2] = a[k + 2] + TP[out + 5] * R; };
      pt(o, s * Math.PI, 0); pt(q2, s * Math.PI, 6); FP.rib(TP[0], TP[1], TP[2], hw * Math.max(0, e0), TP[6], TP[7], TP[8], hw * Math.max(0, e1), TP[3], TP[4], TP[5], a[o + 6], TP[9], TP[10], TP[11], a[q2 + 6], s ? B : A, s ? A : WINDD, 0.3, 0);
    }
  }
  const gap = 26, off = (T * 16) % gap;
  for (let u = off; u < L.len; u += gap) { const f = u / L.len * L.n, i = Math.min(L.n - 1, f | 0), k = f - i, o = i * 7, x = a[o] + (a[o + 7] - a[o]) * k, y = a[o + 1] + (a[o + 8] - a[o + 1]) * k, z = a[o + 2] + (a[o + 9] - a[o + 2]) * k, d = Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2]); if (d > 500) continue;
    FP.along(a[o + 3], a[o + 4], a[o + 5], 0, 1, 0); FP.spinY(0.5 * Math.sin(T * 2 + u)); FP.put(ID.shard, x, y, z, Math.max(0.42, d * F.px * 2.2) * smooth(4, 12, d) * Math.min(1, u / 20, (L.len - u) / 20), A, WHITE, 0.1, 0.4); }
}
const TP = new Float32Array(12);

// ------------------------------------------------------------------ arcs of paper strip (the clock, sweeps)
function arc(cx, cy, cz, ux, uy, uz, vx, vy, vz, R, a0, a1, n, hw, a, b, style, p0) {
  let px = 0, py = 0, pz = 0;
  for (let i = 0; i <= n; i++) { const an = a0 + (a1 - a0) * i / n, ca = Math.cos(an), sa = Math.sin(an), rx = ux * ca + vx * sa, ry = uy * ca + vy * sa, rz = uz * ca + vz * sa, x = cx + rx * R, y = cy + ry * R, z = cz + rz * R;
    if (i) { const am = a0 + (a1 - a0) * (i - 1) / n, cb = Math.cos(am), sb = Math.sin(am); FP.rib(px, py, pz, hw, x, y, z, hw, ux * cb + vx * sb, uy * cb + vy * sb, uz * cb + vz * sb, Math.abs(am - a0) * R, rx, ry, rz, Math.abs(an - a0) * R, a, b, style, p0 || 0); } px = x; py = y; pz = z; }
}

// ------------------------------------------------------------------ state
const st = { songFlare: 0, hit: 0, hitSide: 1, bind: 0, echoRip: 0, surfT: 0, surf: 0, surfY: 0, sprayAcc: 0, shedAcc: 0, leafAcc: 0, reg: null, day: 0, nb: 0, cancels: 0, wT: -9, wx: 0, wy: 0, wz: 0, wv: 60, wr: 9, wk: 0, beat: 9, down: false, ribK: 0, crack: 0, yaw: 0 };
const loopSeen = new WeakSet(), coverOut = {}, SUN = { x: 0, y: 1, z: 0, elev: -1 };
function daylight(s) { if (WB.fx.dayOverride !== null) return WB.fx.dayOverride; const sky = WB.sky; if (sky && typeof sky.sun === 'function' && s) { try { sky.sun(s.time, SUN); return clamp01((SUN.elev + 0.04) / 0.3); } catch (e) { return 0; } } return 0; }
function songColor(S, s) { const b = s.boss; if (!b) return WIND; if (S && typeof S.songs === 'function') { try { const songs = S.songs(s), i = b.song !== undefined ? b.song : b.spell; if (songs && songs[i] && songs[i].color) return hexCol(songs[i].color); } catch (e) { /* old sim */ } } return WIND; }
function songTimeLeft(S, s) { const b = s.boss; if (!b || b.time === undefined) return 1; try { const songs = S.songs ? S.songs(s) : null, tot = songs && songs[b.song || 0] && songs[b.song || 0].time; if (tot) return clamp01(b.time / tot); } catch (e) { /* ignore */ } return clamp01(b.time / 80); }
const COLS = [];
function columnsOf(S, s) { if (S && typeof S.columns === 'function') { try { const c = S.columns(s); if (c) return c; } catch (e) { /* old sim */ } } COLS.length = 0; return COLS; }

// ------------------------------------------------------------------ 对消: s.pops (docs/api/duel.md §pops), each where it happened, when the wave arrives
const QN = 192, QD = new Float32Array(QN * 8), QS = new Array(QN).fill(null); let qn = 0;     // x y z r heavy gold tDie -
const MN = 64, MO = new Float32Array(MN * 10); let mn = 0;                                       // home-flying dots: x0 y0 z0 cx cy cz t0 dur colour seed
let popCur = 0, popSim = null;
function wave(T) { const W = WB.feel && WB.feel.wave; if (W && W.t0 !== undefined && T - W.t0 >= -0.05 && T - W.t0 < 0.6) { st.wx = W.x; st.wy = W.y; st.wz = W.z; st.wT = W.t0; st.wv = W.v || 60; } return T - st.wT < 0.6; }
function tornAt(x, y, z, r, sty, heavy, gold, v) {
  FP.tear(sty.id, x, y, z, r, sty.a, sty.b, 0, 0, 0, heavy ? 5 + (rnd() * 3 | 0) : 2, (heavy ? 5.5 : 4.2) * (v || 1), heavy ? 0.8 : 0.62);
  if (gold >= 0 && (heavy || qn < 6 || rnd() < 0.5)) FP.popAt(x, y, z, Math.max(0.45, r * (heavy ? 2.1 : 1.6)), heavy ? 0.26 : 0.2, gold ? MIAO : ZHUN);
}
/** A dot of the bullet's paper flies to her along a curve and arrives on the next half beat. */
function home(x, y, z, c, T, B) {
  if (mn >= MN) return; let dur = 0.3; if (B && B.len > 0) { const hb = B.len / 2, ph = ((B.t % hb) + hb) % hb; dur = hb - ph; if (dur < 0.15) dur += hb; }
  const o = mn++ * 10, a = rnd() * TAU, sd = 2.5 + rnd() * 2.5; MO[o] = x; MO[o + 1] = y; MO[o + 2] = z; MO[o + 3] = x + Math.cos(a) * sd; MO[o + 4] = y + 1.5 + rnd() * 2; MO[o + 5] = z + Math.sin(a) * sd; MO[o + 6] = T; MO[o + 7] = dur; MO[o + 8] = c; MO[o + 9] = rnd();
}
function readPops(s, p, T, B) {
  const N = (WB.sim && WB.sim.POPN) || s.pops.length, seq = s.popSeq | 0;
  if (s !== popSim) { popSim = s; popCur = seq; } if (popCur > seq) popCur = 0;
  let k = Math.max(popCur, seq - N), struck = 0; const many = seq - k, thin = many > 24 ? 24 / many : 1;
  for (; k < seq; k++) {
    const o = s.pops[k & (N - 1)]; if (!o) continue; const x = o.x, y = o.y, z = o.z, r = o.r || 0.5, how = o.how, ki = kindInfo(o.kind), sty = ki.st, heavy = o.w ? 1 : 0; let dx = x - p.pos.x, dy = y - p.pos.y, dz = z - p.pos.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    if (how === 'miao' || how === 'zhun') {
      struck++; if (!wave(T)) { st.wT = T; st.wx = p.pos.x; st.wy = p.pos.y; st.wz = p.pos.z; st.wv = 60; }
      if (qn < QN) { const q = qn * 8; QS[qn++] = sty; QD[q] = x; QD[q + 1] = y; QD[q + 2] = z; QD[q + 3] = r; QD[q + 4] = heavy; QD[q + 5] = how === 'miao' ? 1 : 0; QD[q + 6] = st.wT + Math.min(0.18, Math.hypot(x - st.wx, y - st.wy, z - st.wz) / st.wv); }
    } else if (how === 'shot') { FP.tear(sty.id, x, y, z, r * 0.8, sty.a, sty.b, 0, 0, 0, 2, 3.5, 0.4); if (rnd() < thin) FP.confetti(x, y, z, 2, 7, -dx, -dy, -dz, 0.6, 0.07, 0.5, sty.a, WIND, WHITE); }
    else if (how === 'soak') { tornAt(x, y, z, r, sty, 1, -1, 0.8); FP.popAt(x, y, z, r * 2, 0.22, sty.b); }
    else if (how === 'bell') {   // swept by the bell's wave: petals carried on with it
      const n = Math.max(1, Math.round((heavy ? 4 : 3) * thin)); for (let m = 0; m < n; m++) FP.bit(ID.bitpetal, x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r, z + (rnd() - 0.5) * r, dx * 9 + (rnd() - 0.5) * 4, 1.5 + rnd() * 3, dz * 9 + (rnd() - 0.5) * 4, 0.13 + 0.05 * rnd(), 1.3 + rnd() * 0.8, m & 1 ? sty.a : BELL, WHITE, 1.4, 1.8, 1.4, 6); }
    else if (how === 'loop') { if (rnd() < Math.max(0.3, thin)) FP.popAt(x, y, z, r * 1.6, 0.3, WIND); FP.bit(sty.id, x, y, z, 0, 4.5, 0, r * 0.8, 0.5, sty.a, sty.b, 2, -1, 0, 12, 0, 0, 0.4, 1); }
    else if (how === 'bomb') { FP.tear(sty.id, x, y, z, r, sty.a, sty.b, dx * 13, dy * 13 + 1, dz * 13, 2, 4, 0.7); if (rnd() < thin * 2) FP.confetti(x, y, z, 2, 9, dx, dy + 0.2, dz, 0.5, 0.09, 0.8, sty.a, WIND, MIAO); }
    else if (how === 'fold' && WB.fxArts) WB.fxArts.pop(o, sty, thin); // [arts] taken by a fold
    else if (how === 'guard') { tornAt(x, y, z, r, sty, 1, 1, 1.4); if (rnd() < thin) FP.confetti(x, y, z, 6, 9, 0, 0, 0, 1, 0.1, 0.9, MIAO, MIAOD, WHITE); }
    else if (WB.fxDuel && WB.fxDuel.pop && WB.fxDuel.pop(o, thin)) { /* phantoms: the keeper's own */ }
    else FP.tear(sty.id, x, y, z, r, sty.a, sty.b, 0, 0, 0, heavy ? 5 : 2, 3.6, 0.5);
  }
  popCur = seq; return struck;
}
function stepCancels(p, T, B) {
  const R = WB.fxBullets.rec;
  for (let i = 0; i < qn; i++) {
    const q = i * 8, sty = QS[i], x = QD[q], y = QD[q + 1], z = QD[q + 2], r = QD[q + 3];
    if (T >= QD[q + 6]) {
      const heavy = QD[q + 4], gold = QD[q + 5]; tornAt(x, y, z, r, sty, heavy, gold); FP.confetti(x, y, z, heavy ? 9 : 6, heavy ? 8 : 6, 0, 0.15, 0, 1, heavy ? 0.12 : 0.085, 0.8, sty.a, sty.b, gold ? MIAO : ZHUN); home(x, y, z, sty.a, T, B);
      qn--; QS[i] = QS[qn]; QD.copyWithin(q, qn * 8, qn * 8 + 8); i--; continue;
    }
    R[0] = x; R[1] = y; R[2] = z; R[3] = r; R[4] = R[5] = R[6] = 0; R[7] = 25; R[11] = QD[q + 4]; R[12] = 1; R[13] = 9; R[14] = 0; R[15] = (i * 0.618) % 1; R[16] = 1; R[17] = 0; R[18] = 1; R[19] = 0; WB.fxBullets.style = sty; WB.fxBullets.commitStage();
  }
  for (let i = 0; i < mn; i++) {
    const o = i * 10, u = (T - MO[o + 6]) / MO[o + 7]; if (u >= 1 || u < 0) { mn--; MO.copyWithin(o, mn * 10, mn * 10 + 10); i--; continue; }
    const e = u * u * (3 - 2 * u), a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e, x = a * MO[o] + b * MO[o + 3] + c * p.pos.x, y = a * MO[o + 1] + b * MO[o + 4] + c * (p.pos.y + 0.3), z = a * MO[o + 2] + b * MO[o + 5] + c * p.pos.z;
    FP.tumble(MO[o + 9] * 6, T * 14 + i); FP.put(ID.disc, x, y, z, 0.12 * (1 - 0.35 * e), MO[o + 8], MIAO, 0, 0.8);
  }
  // the true wave: a thin cut ring that runs with it
  const age = T - st.wT; if (age >= 0 && age < 0.34) { const R1 = Math.min(st.wr, 0.6 + st.wv * age), k = age < 0.2 ? 1 : 1 - (age - 0.2) / 0.14; FP.ringcut(st.wx, st.wy, st.wz, 0, 1, 0, R1, 0.11 * k, st.wk ? MIAO : ZHUN, st.wk ? MIAOD : ZHUND, 0.5); }
}
/** [arts] 8r scraps that start on a ring round her in the picture and fly outward: the middle stays clear. */
function outward(p, n, r, v, size, ttl, a, b) { const x = p.pos.x, y = p.pos.y, z = p.pos.z, V = p.vel, a0 = rnd() * 6.28; if (F.low) n = n >> 1; for (let i = 0; i < n; i++) { const an = a0 + i / n * 6.283 + rnd() * 0.3, c = Math.cos(an), q = Math.sin(an), ox = F.right[0] * c + F.up[0] * q, oy = F.right[1] * c + F.up[1] * q, oz = F.right[2] * c + F.up[2] * q, w = v * (0.7 + 0.6 * rnd()); FP.bit(i & 1 ? ID.slip : ID.shard, x + ox * r, y + oy * r, z + oz * r, V.x * 0.8 + ox * w, V.y * 0.8 + oy * w, V.z * 0.8 + oz * w, size * (0.7 + 0.8 * rnd()), ttl * (0.7 + 0.5 * rnd()), i & 1 ? a : b, i & 1 ? b : a, 2.4, 3, 0.8, 8, 0, 0, 0.35); } }
/** Her strike: the edge of a sheet that sweeps, a sticker stamped beside her. */
function strike(k, p, T, vel) {
  const e = F.eye, x = p.pos.x, y = p.pos.y, z = p.pos.z; let nx = e[0] - x, ny = e[1] - y, nz = e[2] - z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  if (k < 2) {
    const sd = rnd() < 0.5 ? -1 : 1, tl = 0.55, ux = F.fwd[0] * 0.4 + F.up[0] * 0.5 + F.right[0] * sd * 0.7, uy = F.fwd[1] * 0.4 + F.up[1] * 0.5 + F.right[1] * sd * 0.7, uz = F.fwd[2] * 0.4 + F.up[2] * 0.5 + F.right[2] * sd * 0.7;
    FP.slash(x + nx * 1.1, y + 0.1 + ny * 1.1, z + nz * 1.1, k === 0 ? 2.7 : 2.1, k === 0 ? 0.22 : 0.17, k === 0 ? MIAO : ZHUN, k === 0 ? MIAOD : ZHUND, nx * tl + F.up[0] * 0.75, ny * tl + F.up[1] * 0.75, nz * tl + F.up[2] * 0.75, ux, uy, uz, sd * 1.9);
    st.wT = T; st.wx = x; st.wy = y; st.wz = z; st.wv = 60; st.wr = k === 0 ? 9 : 6; st.wk = k === 0 ? 1 : 0;
    if (k === 0) outward(p, 6, 1.5, 8, 0.085, 0.5, MIAO, WHITE); // [arts]
  } else FP.confetti(x + vel.x * 0.04, y, z + vel.z * 0.04, 4, 2.2, 0, -0.3, 0, 0.8, 0.08, 0.7, SAN, SAND, SAN, 4);
  const s = 0.95; FP.sticker(k === 0 ? 'miao' : k === 1 ? 'zhun' : 'san', x + F.right[0] * s + F.up[0] * 0.75, y + F.right[1] * s + F.up[1] * 0.75, z + F.right[2] * s + F.up[2] * 0.75, k === 0 ? 0.36 : 0.3);
}

// ------------------------------------------------------------------ the shoulder ribbons: her own path, folded
const HN = 64, HP = new Float32Array(HN * 4); let hh = 0, hn = 0;
/* [duelview] 8s they stay behind her outline: 2–3 m long however fast she is, thinner than her sleeve; what she wears colours them and her wake (WB.actors.trail), her own coat keeps the vermilion and gold of her scarf. */
let trId = 'own', trA = RIBA, trB = RIBB, trW = WIND;
function trailColours() { const q = WB.actors && WB.actors.trail ? WB.actors.trail() : null, id = q ? q.id : 'own'; if (id === trId) return; trId = id; if (id === 'own') { trA = RIBA; trB = RIBB; trW = WIND; } else { trA = trW = FP.pack(q.b); trB = FP.pack(q.a); } }
const ownSize = () => (WB.cards && WB.cards.grow && WB.actors && WB.actors.traveller ? WB.cards.grow(WB.actors.traveller) : 1);
function ribbons(p, vel, speed, dt, T, s) {
  trailColours(); const G = ownSize();
  const x = p.pos.x, y = p.pos.y, z = p.pos.z, o0 = ((hh - 1 + HN) % HN) * 4;
  if (hn && Math.hypot(x - HP[o0], y - HP[o0 + 1], z - HP[o0 + 2]) > 30) hn = 0;
  if (!hn || Math.hypot(x - HP[o0], y - HP[o0 + 1], z - HP[o0 + 2]) > 0.34) { const o = hh * 4; HP[o] = x; HP[o + 1] = y; HP[o + 2] = z; HP[o + 3] = T; hh = (hh + 1) % HN; hn = Math.min(HN, hn + 1); }
  st.ribK += (smooth(9, 26, speed) - st.ribK) * Math.min(1, dt * 4); if (st.ribK < 0.03 || hn < 4) return;
  let dy = (p.yaw || 0) - st.yaw; dy -= Math.round(dy / TAU) * TAU; st.yaw = p.yaw || 0; const turn = dt > 0 ? Math.min(1, Math.abs(dy) / dt / 2.6) : 0; if (turn > 0.75 && st.crack < 0.05) st.crack = 1; st.crack *= Math.exp(-dt / 0.28);
  const studs = s.phase === 'fight' && WB.feel ? WB.feel.streak || 0 : 0;
  const len = (1.3 + speed * 0.036) * st.ribK * (0.5 + 0.5 * G), seg = F.low ? 0.6 : 0.4, n = Math.min(26, Math.ceil(len / seg)), l = speed || 1, fx = vel.x / l, fy = vel.y / l, fz = vel.z / l; let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  for (let side = -1; side <= 1; side += 2) {
    let i0 = 1, acc = 0, ax = x, ay = y, az = z, ph = side > 0 ? 0 : 1.9, ox = 0, oy = 0, oz = 0, osx = 0, osy = 1, osz = 0, ow = 0;
    for (let k = 0; k <= n; k++) {
      const want = k * seg;   // walk back along the path she flew
      while (i0 <= hn && acc < want) { const o = ((hh - i0 + HN) % HN) * 4, d = Math.hypot(HP[o] - ax, HP[o + 1] - ay, HP[o + 2] - az); if (acc + d >= want && d > 1e-4) { const u = (want - acc) / d; ax += (HP[o] - ax) * u; ay += (HP[o + 1] - ay) * u; az += (HP[o + 2] - az) * u; acc = want; break; } acc += d; ax = HP[o]; ay = HP[o + 1]; az = HP[o + 2]; i0++; }
      if (acc < want - 1e-3) { ax -= fx * seg; ay -= fy * seg; az -= fz * seg; acc = want; }
      const u = k / n, am = (0.04 + 0.2 * u) * (1 + 1.6 * st.crack * Math.exp(-Math.pow((u - (1 - st.crack)) * 4, 2))), wv = Math.sin(k * 0.62 - T * (7 + speed * 0.16) + ph), wu = Math.cos(k * 0.47 - T * (6 + speed * 0.12) + ph * 2);
      const px = ax + rx * side * (0.2 + 0.1 * u) * G + rx * wv * am - fx * 0.1, py = ay + (0.34 - 0.2 * u) * G + wu * am * 0.8 - fy * 0.1, pz = az + rz * side * (0.2 + 0.1 * u) * G + rz * wv * am - fz * 0.1, tw = k * 0.3 + side * 0.9 + 0.7 * Math.sin(T * 3 + k * 0.4), ca = Math.cos(tw), sa = Math.sin(tw), sx = rx * ca, sy = sa, sz = rz * ca, w = 0.062 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12))) * (k === n ? 0.25 : 1);
      if (k) FP.rib(ox, oy, oz, ow, px, py, pz, w, osx, osy, osz, (k - 1) * seg, sx, sy, sz, k * seg, side > 0 ? trA : trB, side > 0 ? trB : trA, 3.5, 0);
      if (studs > 1 && k && k % 3 === 0) { FP.faceEye(px, py, pz, k); FP.put(ID.floret, px, py, pz, 0.1 + 0.03 * studs, MIAO, MIAOD, 0, 0.9); }   // a streak of 8 and more sews gold studs on them
      ox = px; oy = py; oz = pz; osx = sx; osy = sy; osz = sz; ow = w;
    }
  }
}
/** Her wake in a duel or on the wind: a file of small dashes, older ones thinner (a loop closes where it meets itself). */
function wakeDashes(s, p, T, fight) {
  const wk = s.wake; if (!wk || !(wk.n > 1) || !wk.t || !(fight || p.windOn)) return; const N = wk.t.length || 160, now = s.clock; let u = 0, px = 0, py = 0, pz = 0, on = false;
  for (let i = 0; i < wk.n; i++) {
    const j = ((wk.head - i) % N + N) % N, age = now - wk.t[j]; if (age > 4.5 || age < -0.01) break; const x = wk.x[j], y = wk.y[j], z = wk.z[j];
    if (on) { const d = Math.hypot(x - px, y - py, z - pz), dp = Math.hypot(x - p.pos.x, y - p.pos.y, z - p.pos.z), inv = age > 1 && dp < 25 ? 1 - dp / 25 : 0, k = 1 - age / 4.5, nk = smooth(3, 9, Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2])), w = (fight ? 0.035 + 0.05 * k + 0.12 * inv : 0.045 * k) * nk; if (u > (fight ? 2 : 6) && w > 0.01 && d < 20) FP.rib(px, py, pz, w, x, y, z, w, 0, 0, 0, u / 1.6, 0, 0, 0, (u + d) / 1.6, inv > 0.05 ? MIAO : trW, WHITE, 2.4, 0); u += d; }
    px = x; py = y; pz = z; on = true;
  }
}

// ------------------------------------------------------------------ the keeper's clock: rim, sections, progress, a hand per bar, a stud per beat
function keeperClock(frame, S, s, boss, B) {
  const b = boss.pos, c = songColor(S, s); let nx = F.eye[0] - b.x, ny = F.eye[1] - b.y, nz = F.eye[2] - b.z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  let ux = -nz, uz = nx; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; const vx = -ny * uz, vy = nz * ux * -1 + nx * uz, vz = ny * ux, sg = vy < 0 ? -1 : 1, Vx = vx * sg, Vy = vy * sg, Vz = vz * sg;   // right of the picture, up
  const cx = b.x - nx * 2.5, cy = b.y - ny * 2.5 + 0.3, cz = b.z - nz * 2.5, R = 4.6 + st.songFlare * 1.2, ang = (f) => Math.PI / 2 - f * TAU, dk = smooth(4, 14, l);
  FP.ringcut(cx, cy, cz, nx, ny, nz, R, 0.075 * dk, c, WHITE, 0.6);
  const ch = B && B.chart;
  if (ch) {
    const j = boss.song !== undefined ? boss.song : 0, sq = ch.songs && ch.songs[j], t0 = sq ? sq.t0 : 0, t1 = sq ? sq.t1 : ch.dur, span = Math.max(1, t1 - t0), secs = ch.sections || NOARR;
    for (let i = 0; i < secs.length; i++) { const se = secs[i], a0 = Math.max(t0, se.t0), a1 = Math.min(t1, se.t1); if (a1 <= a0) continue; const f0 = (a0 - t0) / span, f1 = (a1 - t0) / span, now = B.t >= a0 && B.t < a1, done = B.t >= a1; arc(cx, cy, cz, ux, 0, uz, Vx, Vy, Vz, R * 0.86, ang(f0) - 0.03, ang(f1) + 0.03, Math.max(2, Math.ceil((f1 - f0) * 32)), (now ? 0.11 : 0.06) * dk, done ? c : now ? MIAO : WHITE, WHITE, 0.5); }
    const pf = clamp01((B.t - t0) / span); if (pf > 0.002) arc(cx, cy, cz, ux, 0, uz, Vx, Vy, Vz, R * 1.09, ang(pf), ang(0), Math.max(2, Math.ceil(pf * 40)), 0.09 * dk, MIAO, WHITE, 0.6);
    const m = Math.max(2, B.meter || ch.meter || 4), ha = ang(((B.inBar || 0) + (B.ph || 0)) / m), hc = Math.cos(ha), hs = Math.sin(ha), hx = ux * hc + Vx * hs, hy = Vy * hs, hz = uz * hc + Vz * hs;
    FP.rib(cx + hx * R * 0.9, cy + hy * R * 0.9, cz + hz * R * 0.9, 0.05 * dk, cx + hx * R * 1.17, cy + hy * R * 1.17, cz + hz * R * 1.17, 0.13 * dk, 0, 0, 0, 0, 0, 0, 0, 1, MIAO, WHITE, 0.6, 0);   // the hand: a short tongue of gold card on the rim
    for (let k = 0; k < m; k++) { const a = ang(k / m), ca = Math.cos(a), sa = Math.sin(a), on = k === (B.inBar | 0) ? (k === 0 ? B.down || 0 : B.pulse || 0) : 0, x = cx + (ux * ca + Vx * sa) * R + nx * 0.1, y = cy + Vy * sa * R + ny * 0.1, z = cz + (uz * ca + Vz * sa) * R + nz * 0.1; FP.faceEye(x, y, z, 0); FP.put(ID.dot, x, y, z, (k === 0 ? 0.21 : 0.15) * (1 + on * 0.9) * dk, k === 0 ? MIAO : c, WHITE, 0, 0.7); }
  } else { const tl = songTimeLeft(S, s); if (tl > 0.002) arc(cx, cy, cz, ux, 0, uz, Vx, Vy, Vz, R * 1.09, ang(tl), ang(0), Math.max(2, Math.ceil(tl * 40)), 0.09 * dk, MIAO, WHITE, 0.6); }
  if (st.echoRip > 0) FP.ringcut(cx, cy, cz, nx, ny, nz, R * (1 + (1 - st.echoRip) * 0.5), 0.12 * st.echoRip, MIAO, WHITE, 0.6);
}
function surfaceBelow(x, y, z) { const W = WB.world, r = W.surface(x, z, y + 2); return r ? Math.max(r.y, W.CLOUD_Y) : W.CLOUD_Y; }
function querySurface(pos) {
  const W = WB.world, r = W.surface(pos.x, pos.z, pos.y + 1);
  if (!r || r.y < W.CLOUD_Y + 3 || pos.y - r.y > 8) { st.surf = 2; st.surfY = r && pos.y - r.y <= 8 ? r.y : W.CLOUD_Y + 4; return; }
  st.surfY = r.y; st.surf = 0; if (r.island && W.cover) { W.cover(r.island, pos.x, pos.z, coverOut); if ((coverOut.water || 0) > 0.5) { st.surf = 1; if (coverOut.waterY !== undefined) st.surfY = coverOut.waterY; } }
}

// ================================================================== the frame
const LBD = new Float32Array(3), LBI = new Int32Array(3), FBENV = { eye: null, q: null, time: 0, threat: false, pulse: 0, down: 0 };
function collect(frame) {
  const s = frame.sim, dt = frame.dt, T = frame.time, q = frame.q, FB = WB.fxBullets, p = s && s.p, B = s && s.beat && s.beat.on ? s.beat : null, fight = !!(s && s.phase === 'fight'); st.nb = 0;
  st.day = daylight(s); FBENV.eye = frame.eye; FBENV.p = s && s.p ? s.p.pos : null; FBENV.q = q; FBENV.time = T; FBENV.threat = fight; FBENV.pulse = B ? B.pulse || 0 : 0; FBENV.down = B ? B.down || 0 : 0; FB.begin(FBENV);
  if (WB.fxDuel) WB.fxDuel.begin(frame, st.day);
  if (!s || !p) return;
  const S = WB.sim, W = WB.world, vel = p.vel || ZV, speed = p.speed !== undefined ? p.speed : Math.hypot(vel.x, vel.y, vel.z), low = p.low || 0, x = p.pos.x, y = p.pos.y, z = p.pos.z, harmony = p.harmony > 0 ? 1 : 0;
  // ---- events
  const ev = frame.events;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]; if (typeof e !== 'string') continue;
    if (e.startsWith('strike:')) { const c = e.charCodeAt(7); strike(c === 109 ? 0 : c === 122 ? 1 : 2, p, T, vel); }
    else if (e.startsWith('cancel:')) { const n = parseInt(e.slice(7), 10) || 1; st.cancels = n; if (n >= 4) { const k = Math.min(1, n / 16); outward(p, 6 + Math.round(10 * k), 1.7, 9 + 4 * k, 0.1, 0.7, MIAO, MIAOD); if (n >= 7) { const sx = 2.7, sy = 1.5; FP.rosette(x - F.right[0] * sx + F.up[0] * sy, y - F.right[1] * sx + F.up[1] * sy, z - F.right[2] * sx + F.up[2] * sy, 0.36 + 0.16 * k, 0.55, MIAOD, MIAO, 0.08); } } } // [arts] 8r fewer, away from her, shorter
    else if (e.startsWith('song:')) { st.songFlare = 1; if (s.boss) FP.confetti(s.boss.pos.x, s.boss.pos.y, s.boss.pos.z, 30, 14, 0, 0.3, 0, 1, 0.16, 1.4, songColor(S, s), WHITE, MIAO); }
    else if (e.startsWith('skim')) { const b = s.boss; if (b) { const l = Math.hypot(vel.x, vel.y, vel.z) || 1; FP.slash(b.pos.x, b.pos.y, b.pos.z, 4.2, 0.26, ZHUN, ZHUND, 0.12, 1, 0.1, vel.x / l, vel.y / l, vel.z / l, 2.2); FP.confetti(b.pos.x, b.pos.y, b.pos.z, 16, 14, vel.x / l * 0.8, 0.2, vel.z / l * 0.8, 0.8, 0.11, 0.9, ZHUN, WHITE, MIAO); } }
    else if (e === 'bomb') { FP.confetti(x, y + 1.5, z, 34, 20, 0, 0.15, 0, 1, 0.14, 1.3, WIND, MIAO, BELL); if (!WB.fxArts) { st.bomb = 0; st.bx = x; st.by = y; st.bz = z; } } // [arts] the bell itself and its waves: WB.fxArts
    else if (e === 'bind') { if (s.boss) { st.bind = 1; FP.snap(s.boss.pos.x, s.boss.pos.y, s.boss.pos.z, 0, 1, 0, 7, WIND, WHITE); } }
    else if (e === 'hit') { st.hit = 1; st.hitSide = rnd() < 0.5 ? -1 : 1; FP.confetti(x, y, z, 12, 7, 0, 0.3, 0, 1, 0.09, 0.8, WHITE, MIAOD, WHITE, 5); }
    else if (e === 'graze') FP.confetti(x, y, z, 3, 5, 0, 0.2, 0, 1, 0.05, 0.4, MIAO, WHITE, MIAO);
    else if (e.startsWith('echo:')) st.echoRip = 1;
    else if (e.startsWith('bar:') && harmony) { st.scene = 0; st.sx = x; st.sy = y; st.sz = z; }
  }
  st.songFlare = Math.max(0, st.songFlare - dt / 1.2); st.bind = Math.max(0, st.bind - dt / 0.5); st.echoRip = Math.max(0, st.echoRip - dt / 0.6);
  if (st.bomb >= 0) { st.bomb += dt / 0.5; const D = WB.duel && WB.duel.DUEL, br = (D && D.bombR) || 31, k = st.bomb; if (k < 1.15) FP.ringcut(st.bx, st.by, st.bz, 0, 1, 0, 2 + Math.min(1, k) * br, 0.42 * (k < 0.85 ? 1 : (1.15 - k) / 0.3), WIND, WHITE, 0.6); else st.bomb = -1; }
  if (st.scene >= 0) { st.scene += dt / 2.2; if (st.scene < 1) FP.ringcut(st.sx, st.sy, st.sz, 0, 1, 0, 4 + st.scene * 150, (0.2 + st.scene * 0.8) * (1 - st.scene), MIAO, WHITE, 0.6); else st.scene = -1; }
  if (st.hit > 0) {   // the picture torn from one side for 200 ms: a white rim, no red
    st.hit = Math.max(0, st.hit - dt / 0.24); const c = V.camera, h = Math.tan((c.fov || 1) / 2), a = frame.width / Math.max(1, frame.height), u = 1 - st.hit, k = u < 0.2 ? u / 0.2 : Math.pow(1 - (u - 0.2) / 0.8, 0.7), sd = st.hitSide, o = h * (a + 0.16 - 0.24 * k * 0.9), fl = WB.feel && WB.feel.settings ? 0.5 + 0.5 * WB.feel.settings.flash : 1;
    if (k > 0.02) { FP.basis(F.right[0] * sd, F.right[1] * sd, F.right[2] * sd, F.up[0] * sd, F.up[1] * sd, F.up[2] * sd, F.fwd[0], F.fwd[1], F.fwd[2]); FP.put(ID.rim, F.eye[0] + F.fwd[0] + F.right[0] * sd * o, F.eye[1] + F.fwd[1] + F.right[1] * sd * o, F.eye[2] + F.fwd[2] + F.right[2] * sd * o, h * 1.05 * fl, WHITE, SAND, 0, 0.5); }
  }

  // ---- enemy bullets
  const enemy = s.enemy || NOARR, R = FB.rec, blen = B ? B.len || 0.5 : 0.5, bt = B ? B.t : 0; let nL = 0; LBD.fill(1e9); const lights = q.index === 0 ? 0 : q.index === 1 ? 2 : 3;
  for (let i = 0; i < enemy.length; i++) {
    const e = enemy[i]; if (!e || !e.p || e.dead || e.alive === false) continue; const k = kindInfo(e.kind), w = e.w !== undefined ? e.w : k.w, v = e.vel || vel, sd = seedOf(e), calm = e.grace > 2; let arrive = -1;   // calm: the movement is broken, what is left are petals that harm nobody
    if (e.held && WB.fxArts && WB.fxArts.held(e, sd, T, s)) continue; // [arts]
    if (B && e.at > 0 && !calm) { const da = e.at - bt; if (da > -0.12 && da < blen) arrive = Math.pow(1 - Math.max(0, da) / blen, 2); }
    R[0] = e.p.x; R[1] = e.p.y; R[2] = e.p.z; R[3] = e.r || 0.5; R[4] = v.x; R[5] = v.y; R[6] = v.z; R[7] = k.shape; R[11] = w ? 1 : 0; R[12] = e.age !== undefined ? e.age : 1; R[13] = e.ttl !== undefined ? e.ttl : 9;
    R[14] = e.swept ? (e.grace !== undefined ? Math.min(1, e.grace) : 1) : 0; R[15] = ((sd * 0.6180339) % 1) + (e.fake ? 2 : 0); R[16] = arrive; R[17] = e.hard || e.guard ? 1 : 0; R[18] = calm ? 0.55 : 1; R[19] = 0;
    FB.vis = e.vis !== undefined ? e.vis : -1; FB.style = e.kind === 'jade' && WB.fxDuel && WB.fxDuel.jade ? WB.fxDuel.jade() : k.st; FB.commit(1); st.nb++;
    if (lights && k.shape === 8 && !e.fake) { const d = Math.hypot(e.p.x - F.eye[0], e.p.y - F.eye[1], e.p.z - F.eye[2]); if (d < LBD[lights - 1]) { let j = lights - 1; while (j > 0 && LBD[j - 1] > d) { LBD[j] = LBD[j - 1]; LBI[j] = LBI[j - 1]; j--; } LBD[j] = d; LBI[j] = i; nL = Math.min(lights, nL + 1); } }
  }
  for (let j = 0; j < nL; j++) { const e = enemy[LBI[j]]; frame.addLight(e.p.x, e.p.y, e.p.z, 1.9, 1.1, 0.4, 9 + (e.r || 0.6) * 6); }
  if (s.pops) readPops(s, p, T, B); stepCancels(p, T, B);

  // ---- hers: needles, petals of the wind, cranes that carry the echoes back
  const fr = s.friendly || NOARR;
  for (let i = 0; i < fr.length; i++) {
    const f = fr[i]; if (!f || !f.p) continue; const v = f.vel || vel, sd = seedOf(f); if (f.fold && WB.fxArts && WB.fxArts.friend(f, sd, T, s)) continue; R[0] = f.p.x; R[1] = f.p.y; R[2] = f.p.z; R[4] = v.x; R[5] = v.y; R[6] = v.z; R[11] = 0; R[12] = Math.max(f.age !== undefined ? f.age : 1, 0.1); R[13] = f.ttl !== undefined ? f.ttl : 3; R[14] = 0; R[15] = (sd * 0.618) % 1; R[16] = -1; R[17] = 0; R[18] = 0.3 + 0.7 * smooth(1, 6, Math.hypot(f.p.x - x, f.p.y - y, f.p.z - z)); R[19] = 0;   // small as it leaves her hand
    if (f.kind === 'petal') { R[3] = 0.4; R[7] = 21; FB.style = HERS.petal; } else if (f.kind === 'echo' || f.kind === 'note') { R[3] = 0.5; R[7] = 22; FB.style = (f.damage || 0) >= 4 || f.miao ? HERS.gold : HERS.aqua; } else { R[3] = 0.32; R[7] = 20; FB.style = HERS.needle; } FB.commitStage();
  }

  // ---- the traveller: focus, the beat at her feet, resonance, ribbons, wake
  const focus = !!((frame.ui && frame.ui.focus) || p.focus);
  if (focus && fight) { const D = WB.duel && WB.duel.DUEL; let nx = F.eye[0] - x, ny = F.eye[1] - y, nz = F.eye[2] - z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; FP.ringcut(x, y, z, nx, ny, nz, (D && D.grazeR) || 1.9, 0.035, WIND, WHITE, 0.6, true); FP.faceEye(x + nx, y + ny, z + nz, T); FP.CLEAR.own = true; FP.put(ID.dot, x + nx, y + ny, z + nz, (D && D.hitFocus) || 0.28, MIAOD, WHITE, 0, 0.9); FP.CLEAR.own = false; }
  if (B && fight) { if ((B.pulse || 0) > 0.93 && st.beat > 0.12) { st.beat = 0; st.down = (B.down || 0) > 0.8; } st.beat += dt; const k = st.beat / 0.3; if (k < 1) { const e = 1 - Math.pow(1 - k, 2); FP.ringcut(x, y - 0.95, z, 0, 1, 0, (st.down ? 1.55 : 1.1) * (0.45 + 0.55 * e), 0.05 * (1 - k * k), st.down ? MIAO : ZHUN, WHITE, 0.6); } }
  const res = harmony ? 4 : Math.max(0, Math.min(4, p.res | 0));
  for (let L = 0; L < res; L++) { const a = T * (0.9 + 0.1 * L) + L * TAU / Math.max(res, 1), r = 1.15 + 0.1 * (B ? B.pulse || 0 : 0), px = x + Math.cos(a) * r, py = y + 0.25 + 0.25 * Math.sin(a * 2 + L), pz = z + Math.sin(a) * r; FP.faceEye(px, py, pz, T * 5 + L); FP.put(ID.pinwheel, px, py, pz, 0.17 * (1 + 0.35 * (B ? B.pulse || 0 : 0)), [MIAO, ZHUN, BELL, MIAOD][L], WHITE, 0, 0.7); }
  FP.CLEAR.own = true; if (s.phase !== 'lose' && !(frame.ui && frame.ui.photo && speed < 1)) ribbons(p, vel, speed, dt, T, s); FP.CLEAR.own = false; // [duelview] her own ribbons are part of her
  wakeDashes(s, p, T, fight);

  // ---- loops of wind: the ribbon she drew closes, petals rise out of it
  const loops = s.loops || NOARR;
  for (let i = 0; i < loops.length; i++) {
    const L = loops[i]; if (!L || !L.poly) continue; let age = s.clock - (L.t || 0); if (!(age >= 0 && age <= 2)) age = 0; if (age > 1.2) continue;
    const k = age / 1.2, sc = 1 - k * k * 0.9, n = L.n || (L.poly.length >> 1), cy = L.cy !== undefined ? L.cy : (L.y0 + L.y1) / 2, hw = 0.34 * (1 - k) * (k < 0.08 ? k / 0.08 : 1); let u = 0;
    if (!loopSeen.has(L)) { loopSeen.add(L); const rad = L.r || 20; for (let m = 0; m < (q.index === 0 ? 14 : 34); m++) { const a = rnd() * TAU, r0 = rad * Math.sqrt(rnd()); FP.bit(m % 3 ? ID.bitpetal : ID.curl, L.cx + Math.cos(a) * r0, cy + (rnd() - 0.5) * 4, L.cz + Math.sin(a) * r0, -Math.sin(a) * 4, 4 + rnd() * 6, Math.cos(a) * 4, 0.24 + 0.1 * rnd(), 1.5, m & 1 ? WIND : C('b_petal'), WHITE, 1, 1.5, 1.5, 5, 0, rnd() * 0.2); } }
    for (let m = 0; m < n; m++) { const m2 = (m + 1) % n, ax = L.cx + (L.poly[m * 2] - L.cx) * sc, az = L.cz + (L.poly[m * 2 + 1] - L.cz) * sc, bx = L.cx + (L.poly[m2 * 2] - L.cx) * sc, bz = L.cz + (L.poly[m2 * 2 + 1] - L.cz) * sc, l = Math.hypot(bx - ax, bz - az); FP.rib(ax, cy, az, hw, bx, cy, bz, hw, 0, 1, 0, u, 0, 1, 0, u + l, WIND, MIAO, 3.6, 0); u += l; }
    if (L.bound && s.boss) st.bind = Math.max(st.bind, 1 - k);
  }
  if (s.boss && (st.bind > 0 || s.boss.bound > 0)) { const b = s.boss.pos, kb = Math.max(st.bind, Math.min(1, s.boss.bound || 0)); for (let m = 0; m < 3; m++) { const a = T * 1.3 + m * 2.1; FP.ringcut(b.x, b.y + (m - 1) * 0.7, b.z, 0.35 * Math.sin(a), 1, 0.35 * Math.cos(a), 2.6 - 0.3 * Math.abs(m - 1), 0.12 * kb, WIND, MIAO, 0.6); } }

  // ---- bell waves, columns
  const rings = s.rings || NOARR;
  for (let i = 0; i < rings.length; i++) { const G = rings[i]; if (!G) continue; const max = G.max || 70, k = Math.min(1, G.r / max), hw = (0.12 + 0.5 * k) * (1 - k) + 0.02; FP.ringcut(G.x, G.y, G.z, 0, 1, 0, Math.max(0.4, G.r), hw, BELL, WHITE, 0.6); const sy = surfaceBelow(G.x, G.y, G.z), dy = G.y - sy; if (G.r > Math.abs(dy)) FP.ringcut(G.x, sy + 0.5, G.z, 0, 1, 0, Math.sqrt(G.r * G.r - dy * dy), hw * 0.8, WHITE, BELL, 0.5); if (i < 2 && k < 0.5 && dt > 0 && rnd() < dt * 26) { const a = rnd() * TAU; FP.bit(ID.floret, G.x + Math.cos(a) * G.r, G.y, G.z + Math.sin(a) * G.r, Math.cos(a) * 14, 3, Math.sin(a) * 14, 0.24, 1.2, BELL, BELLD, 1.6, 2, 1, 5); } }
  const cols = fight || (s.boss && s.phase !== 'explore') ? columnsOf(S, s) : null;
  if (cols) for (let i = 0; i < cols.length; i++) { const b = cols[i].pos || cols[i], y0 = Math.min(b.y, s.gate && s.gate.arena ? s.gate.arena.y : b.y) - 30; FP.pole(b.x, y0, b.z, 0, 1, 0, 90, 6.5, 3.2, BELL, WHITE, i * 0.37, 0.5, 0.5); }

  const boss = s.boss; if (boss && s.phase !== 'win' && boss.pos) { FP.CLEAR.own = true; keeperClock(frame, S, s, boss, B); FP.CLEAR.own = false; frame.addLight(boss.pos.x, boss.pos.y, boss.pos.z, 0.9, 0.8, 0.65, 16); }
  // ---- warnings and small shocks
  const warns = s.warnings || NOARR; if (WB.fxDuel) { for (let i = 0; i < warns.length; i++) WB.fxDuel.warn(warns[i], T); if (s.warning && !(warns.length && warns[0] === s.warning)) WB.fxDuel.warn(s.warning, T); }
  const fxs = s.effects || NOARR; for (let i = 0; i < fxs.length; i++) { const f = fxs[i]; if (!f || !f.p) continue; const k = f.max ? 1 - f.life / f.max : 0, r = Math.max(0.35, (f.r || 1) * 0.6); if ((f.r || 1) > 2.5 && Math.hypot(f.p.x - x, f.p.y - y, f.p.z - z) < 9) continue; FP.pop(f.p.x, f.p.y, f.p.z, Math.min(r, 2), Math.min(0.99, k), f.color ? hexCol(f.color) : WIND, i, 0.5); }   // what starts at her own place (dash, bomb, strike) has its own paper

  // ---- live wind ways
  const inLane = p.lane ? p.lane.id : null;
  for (let i = 0; i < W.lanes.length; i++) { const lane = W.lanes[i]; if (!laneIsLive(S, s, lane)) continue; const inside = inLane === lane.id; if ((lane.kind === 'arc' || lane.kind === 'stair') && !inside) continue; const L = laneSamples(lane); if (!frame.cullSphere(L.cx, L.cy, L.cz, L.rad) || Math.hypot(L.cx - F.eye[0], L.cy - F.eye[1], L.cz - F.eye[2]) - L.rad > q.viewDist) continue; drawLane(L, inside, lane.kind === 'woven', q.index === 0); }

  // ---- what her passage throws up
  if (speed > 1 && s.phase !== 'lose' && dt > 0) {
    const vx = vel.x / speed, vy = vel.y / speed, vz = vel.z / speed;
    st.shedAcc += dt * (p.windOn ? 3 + 5 * (p.wind || 0) : speed > 30 ? 2 : 0) * (q.index === 0 ? 0.5 : 1);
    while (st.shedAcc >= 1) { st.shedAcc -= 1; FP.bit(rnd() < 0.5 ? ID.disc : ID.slip, x - vx * 1.4 + (rnd() - 0.5) * 0.8, y + 0.3 - vy + (rnd() - 0.5) * 0.6, z - vz * 1.4 + (rnd() - 0.5) * 0.8, vel.x * 0.22, vel.y * 0.2 + 0.4, vel.z * 0.22, 0.05 + 0.035 * rnd(), 1.1, rnd() < 0.5 ? RIBA : RIBB, WHITE, 1.2, 1.2, 1, 7); }
    if (low > 0 && speed >= 18) {
      st.surfT -= dt; if (st.surfT <= 0) { st.surfT = 0.2; querySurface(p.pos); const rg = W.regionAt(x, z); st.reg = LEAFS[rg ? rg.id : ''] || null; }
      st.sprayAcc += dt * low * speed * (WB.fxMoments ? (st.surf === 1 ? 0.55 : st.surf === 2 ? 0.2 : 0.7) : st.surf === 1 ? 1.5 : st.surf === 2 ? 0.5 : 0.7) /* [arts] over water and cloud the rows of cut crests do it (fx-moments) */ * (q.index === 0 ? 0.5 : 1); const sy = st.surf !== 2 && p.ground !== undefined && isFinite(p.ground) ? p.ground : st.surfY;
      while (st.sprayAcc >= 1) {
        st.sprayAcc -= 1; const sd = rnd() < 0.5 ? -1 : 1, ux = -vz * sd, uz = vx * sd, bx = x - vx * (1 + rnd() * 2) + ux * rnd() * 1.4, bz = z - vz * (1 + rnd() * 2) + uz * rnd() * 1.4;
        if (st.surf === 1) FP.bit(ID.spray, bx, sy + 0.15, bz, ux * 4.5 + vel.x * 0.35 + (rnd() - 0.5) * 2, 4 + rnd() * 5, uz * 4.5 + vel.z * 0.35 + (rnd() - 0.5) * 2, 0.16 + 0.12 * rnd(), 0.8, WHITE, WATER, 0.8, 14, 0, 3, 0, 0, 0.3, 1);
        else if (st.surf === 2) FP.bit(ID.bitpetal, bx, sy + 1 + rnd(), bz, ux * 3 + vel.x * 0.2, 1.5 + rnd() * 2, uz * 3 + vel.z * 0.2, 0.3 + 0.2 * rnd(), 1, WHITE, C('shade'), 1.4, 2, 0.6, 4);
        else if (st.reg && rnd() < 0.55) { const L = st.reg; FP.bit(ID[L[0]], bx, sy + 0.3, bz, ux * 2.5 + vel.x * 0.4, 3.5 + rnd() * 4, uz * 2.5 + vel.z * 0.4, L[0] === 'leaf' ? 0.15 : 0.13, 1.5 + rnd(), C(L[1]), C(L[2]), 1.2, 2.4, 1.6, 6); }
        else FP.bit(ID.blade, bx, sy + 0.2, bz, ux * 3 + vel.x * 0.25, 3 + rnd() * 3, uz * 3 + vel.z * 0.25, 0.2 + 0.1 * rnd(), 0.8, GRASS, GRASSD, 1.2, 9, 0.4, 6);
      }
    }
  }
}
st.bomb = -1; st.scene = -1; st.bx = st.by = st.bz = st.sx = st.sy = st.sz = 0;
const HERS = { needle: { id: ID.needle, a: MIAO, b: WHITE }, gold: { id: ID.crane, a: MIAO, b: MIAOD }, aqua: { id: ID.crane, a: WHITE, b: ZHUN }, petal: { id: ID.blossom, a: C('b_petal'), b: MIAO } };

// ================================================================== the module
let g = null; const cost = { ms: 0, draws: 0, tris: 0 }, uBeat = new Float32Array(4);
V.addModule({
  name: 'fx', slot: 'fx',
  init(gg) { g = gg; FP.init(g); laneCache.clear(); qn = mn = hn = 0; WB.fxBullets.init(g); if (WB.fxAir) WB.fxAir.init(g); if (WB.fxWays) WB.fxWays.init(g); if (WB.fxDuel) WB.fxDuel.init(g); if (WB.fxMoments) WB.fxMoments.init(g); },
  update(frame) {
    const t0 = performance.now(), s = frame.sim, B = s && s.beat && s.beat.on ? s.beat : null; WB.fxLight.begin(frame);
    uBeat[0] = B ? B.pulse || 0 : 0; uBeat[1] = B ? B.down || 0 : 0; uBeat[2] = s && s.p && s.p.harmony > 0 ? Math.min(1, s.p.harmony) : 0; collect(frame); uBeat[3] = st.day;
    if (WB.fxDuel) WB.fxDuel.update(frame); if (WB.fxArts) WB.fxArts.update(frame); if (WB.fxJourney) WB.fxJourney.update(frame); if (WB.fxMoments) WB.fxMoments.update(frame); /* [arts] */ if (WB.fxAir) WB.fxAir.update(frame); if (WB.fxWays) WB.fxWays.update(frame);
    cost.ms = cost.ms * 0.95 + (performance.now() - t0) * 0.05;
  },
  transparent(pass) {
    if (WB.fx.skip) return; const d0 = g.counters.draws, t0 = g.counters.tris;
    FP.flush(pass.frame);                                    // every cut-out of the frame (a no-op when verbs drew them already)
    if (WB.fxDuel) WB.fxDuel.draw(); if (WB.fxAir && !WB.fx.skipAir) WB.fxAir.draw(uBeat); if (WB.fxMoments) WB.fxMoments.drawPrint(); // [arts] the two-colour print of a last blow lies over everything
    cost.draws = g.counters.draws - d0; cost.tris = g.counters.tris - t0;
  },
  dispose() { FP.dispose(); if (WB.fxMoments) WB.fxMoments.dispose(); if (WB.fxAir) WB.fxAir.dispose(); if (WB.fxWays) WB.fxWays.dispose(); if (WB.fxDuel) WB.fxDuel.dispose(); },
});
WB.fx = {
  dayOverride: null, skip: false,
  /** Dev: ms of this slot per frame — frames drawn with and without it, synced by a 1-pixel read. */
  bench(drawFn, n = 30) {
    const gl = V.g.gl, px = new Uint8Array(4), run = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < n; i++) { drawFn(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t0) / n; };
    run(); WB.fx.skip = false; const on = run(); WB.fx.skip = true; const off = run(); WB.fx.skip = false; const on2 = run(); return { on: +((on + on2) / 2).toFixed(2), off: +off.toFixed(2), fx: +(((on + on2) / 2) - off).toFixed(2) };
  },
  stats: () => { const c = FP.stats(); return { draws: cost.draws + c.draws, tris: cost.tris + c.tris, cpuMs: +cost.ms.toFixed(3), bullets: st.nb, cuts: c.cuts, ribs: c.ribs, bits: c.bits, day: +st.day.toFixed(2), air: WB.fxAir ? WB.fxAir.count() : 0 }; },
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
