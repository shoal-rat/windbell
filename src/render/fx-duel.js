/* fx — the duel as a paper stage (owner: stage, round 8a). WB.fxDuel, driven by src/render/fx.js. docs/api/fx.md §duel.
   What a keeper bends (docs/api/duel.md §rules) made visible in her own papers (WB.colour.STAGE k_<id> · D second · F confetti):
     curtain    she enters between two strips of crêpe that part, cards slide in round her · a movement broken: the sky rains
                confetti in her colours for 1.5 s · victory: a rosette, a flight of paper cranes
     warnings   "cut here": dashes 0.6 m on, 0.4 m off along the line, the cone or the closing ring; a pair of scissors runs
                down them and what it has passed lies open: on the beat it is through
     bodies     ice (cracks tear it) · suns with their corona of fire strips and its gap · ink blots · eyes in the mist · knots
                · 嫦娥's sleeves, her instruments, the paper moon behind her
     links      a two-coloured thread, a knot running down it on the beat; cut: curls of it spring back
     air        strips that fly with the field, chips of sand, the next turn swept across in the lull
     mist       山鬼's sight: four standing sheets of cut cloud round the traveller, one behind the other; the wind tears holes
     循音       a broad printed band, holes punched along it, a flower on every note and a ring that closes on its beat
     the poem   题叶人: every character on its own card
   Gameplay geometry exact: what is drawn is where the sim says it is. Two small programs of our own (mist, poem), drawn only when
   they are on stage; all else is WB.fxPaper. No allocation per frame. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const FP = WB.fxPaper, F = FP.F, ID = FP.ID, C = FP.col, smooth = FP.smooth, rnd = FP.rnd, TAU = Math.PI * 2, clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const WHITE = C('white'), GOLD = C('miao'), GOLDD = C('miaoD'), AQUA = C('zhun'), CUT = C('cutline'), INK = C('ink'), DULL = C('san'), DULLD = C('sanD'), EMB = C('b_ember'), EMBD = C('b_emberD'), SHADE = C('shade');
const SIGN = { xianyue: ['moondisc', 'floret'], fengbo: ['fan', 'pinwheel'], shangui: ['ivy', 'cone'], tiye: ['leaf', 'note'], zhinu: ['shuttle', 'floret'], huxian: ['foxfire', 'lantern'], jingwei: ['wave', 'fish'], qingnu: ['snow', 'floret'], houyi: ['sun', 'ember'], change: ['floret', 'moondisc'] };   // on her cards and in her confetti · only in her confetti
const SILKN = FP.pack(WB.colour.lin([0.52, 0.085, 296])), SILKD = FP.pack(WB.colour.lin([0.80, 0.05, 290])); // [duelview] silk out of her reach, by night and by day
const KEEP = {};
function keep(id) { let k = KEEP[id]; if (!k) { const n = FP.has('k_' + id) ? id : 'xianyue'; k = KEEP[id] = { a: C('k_' + n), b: C('k_' + n + 'D'), f: C('k_' + n + 'F'), sign: ID[SIGN[n][0]], sign2: ID[SIGN[n][1]] }; } return k; }

let day = 0, T = 0, dt = 0, warnN = 0, lowQ = false, keeper = 'xianyue', K = keep('xianyue'), fight = false, sim = null, ms = 0;
const NBD = 64, bOn = new Uint8Array(NBD), bHp0 = new Float32Array(NBD), bBorn = new Float32Array(NBD), bX = new Float32Array(NBD * 4), bKind = new Array(NBD).fill('');
const NLK = 256, lOn = new Uint8Array(NLK), lP = new Float32Array(NLK * 6), MH = new Float32Array(512); for (let i = 0; i < 512; i++) { const h = Math.sin(i * 12.9898 + 4.1) * 43758.5453; MH[i] = h - Math.floor(h); }
const dEye = (x, y, z) => Math.hypot(x - F.eye[0], y - F.eye[1], z - F.eye[2]), NOARR = [];

// ================================================================== rings that open or close, petals that go home to her
const MM = 48, mm = new Float32Array(MM * 14); let nm = 0;
function moment(x, y, z, nx, ny, nz, R0, R1, half, life, a, b, dash) { if (nm >= MM) { mm.copyWithin(0, 14, nm * 14); nm--; } const o = nm++ * 14; mm[o] = x; mm[o + 1] = y; mm[o + 2] = z; mm[o + 3] = nx; mm[o + 4] = ny; mm[o + 5] = nz; mm[o + 6] = R0; mm[o + 7] = R1; mm[o + 8] = half; mm[o + 9] = 0; mm[o + 10] = life; mm[o + 11] = a; mm[o + 12] = b; mm[o + 13] = dash ? 1 : 0; }
const toEyeN = new Float32Array(3); function eyeN(x, y, z) { let a = F.eye[0] - x, b = F.eye[1] - y, c = F.eye[2] - z; const l = Math.hypot(a, b, c) || 1; toEyeN[0] = a / l; toEyeN[1] = b / l; toEyeN[2] = c / l; return toEyeN; }
function moments() {
  for (let i = 0; i < nm; i++) { const o = i * 14; mm[o + 9] += dt; const k = mm[o + 9] / mm[o + 10]; if (k >= 1) { nm--; mm.copyWithin(o, nm * 14, nm * 14 + 14); i--; continue; } const e = 1 - (1 - k) * (1 - k); let nx = mm[o + 3], ny = mm[o + 4], nz = mm[o + 5]; if (nx === 0 && ny === 0 && nz === 0) { const n = eyeN(mm[o], mm[o + 1], mm[o + 2]); nx = n[0]; ny = n[1]; nz = n[2]; } const l = Math.hypot(nx, ny, nz) || 1; FP.ringcut(mm[o], mm[o + 1], mm[o + 2], nx / l, ny / l, nz / l, mm[o + 6] + (mm[o + 7] - mm[o + 6]) * e, mm[o + 8] * (1 - k * k), mm[o + 11], mm[o + 12], 0.55, mm[o + 13] > 0); }
}
const HN = 96, hp = new Float32Array(HN * 11); let hn = 0;
function homing(x, y, z, vx, vy, vz, life, size, id, c) { if (hn >= HN) return; const o = hn++ * 11; hp[o] = x; hp[o + 1] = y; hp[o + 2] = z; hp[o + 3] = vx; hp[o + 4] = vy; hp[o + 5] = vz; hp[o + 6] = 0; hp[o + 7] = life; hp[o + 8] = size; hp[o + 9] = id; hp[o + 10] = c; }
function homes(b) {
  for (let i = 0; i < hn; i++) { const o = i * 11, t = hp[o + 6] += dt, k = t / hp[o + 7]; let gone = k >= 1; const dx = b ? b.x - hp[o] : 0, dy = b ? b.y - hp[o + 1] : 0, dz = b ? b.z - hp[o + 2] : 0, l = Math.hypot(dx, dy, dz) || 1; if (l < 1.2) gone = true; if (gone) { hn--; hp.copyWithin(o, hn * 11, hn * 11 + 11); i--; continue; }
    const v = 6 + 34 * k * k, q = Math.min(1, dt * 5); hp[o + 3] += (dx / l * v - dz / l * 6 - hp[o + 3]) * q; hp[o + 4] += (dy / l * v - hp[o + 4]) * q; hp[o + 5] += (dz / l * v + dx / l * 6 - hp[o + 5]) * q; const x = hp[o] += hp[o + 3] * dt, y = hp[o + 1] += hp[o + 4] * dt, z = hp[o + 2] += hp[o + 5] * dt; FP.tumble(i, t * 7 + i); FP.put(hp[o + 9], x, y, z, hp[o + 8] * Math.min(1, t * 8), hp[o + 10], WHITE, 0.4 * Math.sin(t * 9 + i), 0.5); }
}

// ================================================================== warnings: cut here
/** Dashes from a to b, `open` 0..1 already cut; never wider than 1.2 % of the picture's height near the eye. */
function cutline(ax, ay, az, bx, by, bz, half, open, a, style) {
  const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.min(lowQ ? 5 : 9, Math.max(2, Math.ceil(L / 9))), W = (x, y, z) => { const d = dEye(x, y, z); return Math.min(half, d * F.px * 7) * smooth(1.2, 4, d); }; let x0 = ax, y0 = ay, z0 = az, w0 = W(ax, ay, az);
  for (let i = 1; i <= n; i++) { const u = i / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, z = az + (bz - az) * u, w = W(x, y, z); if (w0 + w > 0.004) FP.rib(x0, y0, z0, w0, x, y, z, w, 0, 0, 0, (i - 1) / n * L, 0, 0, 0, u * L, a, WHITE, style + 0.6, open * L); x0 = x; y0 = y; z0 = z; w0 = w; }
}
function scissors(x, y, z, dx, dy, dz, s) { const d = dEye(x, y, z); FP.alongEye(dx, dy, dz, x, y, z); FP.put(ID.scissors, x, y, z, Math.min(Math.max(s, d * F.px * 13), d * 0.05), K.a, DULLD, 0, 0.6, 0, 0.72 + 0.38 * Math.abs(Math.sin(T * 13))); }
function warn(w, t) {
  if (!w || !w.p) return false; const vis = w.vis === undefined ? 1 : w.vis; if (vis < 0.2) return true;
  const fill = w.max ? clamp01(1 - w.time / w.max) : 0.5 + 0.5 * Math.sin(t * 6), kind = w.kind || 'line', px = w.p.x, py = w.p.y, pz = w.p.z;
  if (kind === 'line' && w.end) {
    const ex = w.end.x, ey = w.end.y, ez = w.end.z, dx = ex - px, dy = ey - py, dz = ez - pz;
    if (w.arrow && !w.locked) { cutline(px, py, pz, ex, ey, ez, 0.05 * vis, 0, EMBD, 2); return true; }       // 后羿: a thin file of dashes while it follows; the scissors come when it is locked
    const u = w.arrow ? fill : fill * fill; cutline(px, py, pz, ex, ey, ez, (w.arrow ? 0.1 : 0.085) * vis, u, CUT, 1); scissors(px + dx * u, py + dy * u, pz + dz * u, dx, dy, dz, 0.62); return true;
  }
  if (kind === 'cone' && w.end) {
    let dx = w.end.x - px, dy = w.end.y - py, dz = w.end.z - pz; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; const R = w.r || 4; let ux = dz, uz = -dx; const ul = Math.hypot(ux, uz); if (ul < 0.05) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; } const vx = dy * uz, vy = dz * ux - dx * uz, vz = -dy * ux, n = warnN > 2 || lowQ ? 3 : 4, f = fill * fill * (3 - 2 * fill), late = smooth(0.42, 0.58, fill);   // many hang in the air at once: until the last second only the ring she must leave
    if (late > 0.05) for (let k = 0; k < n; k++) { const a = t * 0.2 + k * TAU / n, ca = Math.cos(a) * R, sa = Math.sin(a) * R; cutline(px, py, pz, w.end.x + ux * ca + vx * sa, w.end.y + vy * sa, w.end.z + uz * ca + vz * sa, 0.05 * vis * late, f, CUT, 1); }
    FP.ringcut(w.end.x, w.end.y, w.end.z, -dx, -dy, -dz, R * (1 + 0.5 * (1 - late)), (0.035 + 0.04 * late) * vis, CUT, WHITE, 0.6, true); const d = L * f; if (late > 0.05) FP.ringcut(px + dx * d, py + dy * d, pz + dz * d, -dx, -dy, -dz, Math.max(0.3, R * f), 0.09 * vis * late, K.a, WHITE, 0.6); return true;
  }
  if (kind === 'sphere') { const r = (w.r || 4) * (1 + 1.6 * (1 - fill)), n = eyeN(px, py, pz); FP.ringcut(px, py, pz, n[0], n[1], n[2], r, 0.1 * vis, CUT, WHITE, 0.6, true); const a = t * 0.8; FP.ringcut(px, py, pz, Math.sin(a) * 0.75, 0.66, Math.cos(a) * 0.75, r * 0.98, 0.07 * vis, K.a, WHITE, 0.6, true); return true; }
  return false;
}

// ================================================================== events
const payN = (e) => { const v = +e.slice(e.lastIndexOf(':') + 1); return v > 0 ? v : 1; };
let rainT = -9, winT = -9, enterT = -9, wasFight = false, moonPh = 0.5, encRace0 = -9, encRaceA = 0, encRaceB = 0, encFull0 = -9, glanceT = -9;
const WINP = { x: 0, y: 0, z: 0 }, ENT = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
function onEvent(e, s) {
  const p = s.p.pos, b = s.boss && s.boss.pos;
  if (e.startsWith('payoff:')) payoff(payN(e), p, b);
  else if (e === 'glance' && b) glance(p, b);
  else if (e.startsWith('song.end:')) { if (!e.endsWith('pass')) { rainT = T + 1.5; rainNow(p, lowQ ? 50 : 130); if (b) { FP.rosette(b.x, b.y + 3.4, b.z, 1.7, 1.8, K.b, K.a, 0.1); FP.confetti(b.x, b.y, b.z, lowQ ? 24 : 60, 20, 0, 0.35, 0, 1, 0.2, 2, K.a, K.b, K.f); } } }
  else if (e === 'huxian.swap') swapFlicker(s);
  else if (e === 'train.close') moment(p.x, p.y, p.z, 0, 1, 0, 9, 9, 0.16, Math.max(0.4, (s.duel.st && s.duel.st.tl) || 0.5) * 2, K.a, WHITE);
  else if (e === 'finale' && b) { moment(b.x, b.y, b.z, 0, 1, 0, 8, 260, 2.4, 3.2, GOLD, WHITE); rainT = T + 2.4; FP.confetti(b.x, b.y + 4, b.z, lowQ ? 30 : 80, 24, 0, 0.3, 0, 1, 0.22, 2.6, K.a, K.b, K.f); }
  else if (e === 'onbeat:bell') bellRing(s, p);
  else if ((e === 'strike:miao' || e === 'strike:zhun') && keeper === 'change' && b) { const g = e === 'strike:miao', c = g ? GOLD : AQUA; for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6; homing(p.x + (b.x - p.x) * u * 0.15, p.y + (b.y - p.y) * u * 0.15, p.z + (b.z - p.z) * u * 0.15, 0, 3, 0, 1.2, 0.16, ID.floret, c); } moment(p.x, p.y, p.z, b.x - p.x, b.y - p.y, b.z - p.z, 0.8, 2.4, 0.1, 0.5, c, WHITE); }
  else if (e === 'bind' && keeper === 'jingwei' && b) moment(b.x, b.y, b.z, 0, 1, 0, 5, 3, 0.3, 1, C('wind'), WHITE);
  else if (e.startsWith('duet.') && keeper === 'change') {
    if (e.startsWith('duet.answer')) { const wind = e.endsWith('wind'); moment(p.x, p.y, p.z, 0, 1, 0, 0.8, wind ? 2.8 : 3.6, 0.13, 0.5, wind ? AQUA : GOLD, WHITE); FP.confetti(p.x, p.y, p.z, 8, 9, 0, 0.1, 0, 1, 0.09, 0.7, wind ? AQUA : GOLD, WHITE, K.b); } else FP.confetti(p.x, p.y, p.z, 5, 2, 0, -0.4, 0, 1, 0.1, 0.8, DULL, DULLD, DULL, 5);
  } else if (e.startsWith('phase:') && b) { const full = e === 'phase:full'; moment(b.x, b.y, b.z, 0, 0, 0, 3, 7, 0.22, 1, full ? GOLD : K.b, WHITE); FP.confetti(b.x, b.y, b.z, 24, 12, 0, 0.1, 0, 1, 0.14, 1.4, full ? GOLD : K.b, WHITE, K.a); }
  else if (keeper === 'tiye' && (e === 'line.answer' || (e.length === 6 && e.startsWith('line:')))) verseEv(e, b);
  else if (e === 'encore.full') { encFull0 = T; const E = s.duel.enc; if (E && E.bead) { FP.rosette(E.bead.x, E.bead.y + 1.6, E.bead.z, 1.2, 1.6, K.b, GOLD, 0.6); FP.confetti(E.bead.x, E.bead.y, E.bead.z, lowQ ? 20 : 50, 14, 0, 0.4, 0, 1, 0.15, 1.8, GOLD, K.a, K.f); } }
  else if (e.length <= 8 && e.startsWith('enc:')) encGather(s, e.charAt(4));
}
/** Confetti hung in the picture at once, more falling from above while rainT lasts. */
function rainNow(p, n) { for (let i = 0; i < n; i++) rainOne(p, 2 + rnd() * 13); }
const LOOSE = [ID.slip, ID.disc, ID.bitpetal, ID.curl, ID.slip];
function rainOne(p, h) { const f = 5 + rnd() * 26, r = (rnd() - 0.5) * (6 + f * 1.9), i = rnd(); FP.bit(i < 0.1 ? K.sign : i < 0.2 ? K.sign2 : LOOSE[(rnd() * 5) | 0], F.eye[0] + F.fwd[0] * f + F.right[0] * r, Math.max(p.y - 3, F.eye[1] + F.fwd[1] * f) + h, F.eye[2] + F.fwd[2] * f + F.right[2] * r, (rnd() - 0.5) * 2, -1.5 - rnd() * 2, (rnd() - 0.5) * 2, 0.2 + 0.16 * rnd() + f * 0.004, 2 + rnd() * 1.4, i < 0.4 ? K.a : i < 0.7 ? K.b : i < 0.9 ? K.f : GOLD, WHITE, 0.6, 2.2, 1.5, 6); }
function payoff(n, p, b) {
  const k = Math.min(1, Math.sqrt(n) / 6), N = Math.round((lowQ ? 6 : 10) + (lowQ ? 12 : 30) * k);
  if (keeper === 'tiye' && b) { for (let i = 0; i < N; i++) homing(p.x + (rnd() - 0.5) * 6, p.y + (rnd() - 0.5) * 3, p.z + (rnd() - 0.5) * 6, (rnd() - 0.5) * 6, 3 + rnd() * 3, (rnd() - 0.5) * 6, 1.1, 0.2 + 0.08 * rnd(), ID.leaf, rnd() < 0.5 ? K.a : K.b); return; }   // the train handed back: leaves stream to her
  const q = keeper === 'jingwei' && b ? b : p; FP.confetti(q.x, q.y, q.z, N, 10 + 9 * k, 0, 0.15, 0, 1, 0.12, 1, K.a, K.b, K.f); for (let i = 0; i < 4 + 8 * k; i++) { const a = rnd() * TAU, v = 6 + 6 * k; FP.bit(K.sign, q.x, q.y, q.z, Math.cos(a) * v, (rnd() - 0.2) * v, Math.sin(a) * v, 0.24 + 0.1 * rnd(), 1, K.a, K.b, 2, 2, 0.8, 6, 0, 0, 0.5); } moment(q.x, q.y, q.z, 0, 0, 0, 1, 3 + 8 * k, 0.16, 0.6, K.b, WHITE);
}
/** A shot that does nothing glances off her ward: dull chips and a piece of dashed ring. */
function glance(p, b) { if (T - glanceT < 0.12) return; glanceT = T; let dx = p.x - b.x, dy = p.y - b.y, dz = p.z - b.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; FP.confetti(b.x + dx * 1.6, b.y + dy * 1.6, b.z + dz * 1.6, 3, 5, dx, dy + 0.3, dz, 0.7, 0.07, 0.4, DULL, WHITE, DULL, 5); moment(b.x, b.y, b.z, dx, dy, dz, keeper === 'jingwei' ? 1.2 : 2.4, keeper === 'jingwei' ? 1.6 : 3.1, 0.07, 0.3, K.b, WHITE, 1); }
function swapFlicker(s) { const D = s.duel, st = D.st; if (!st || !st.fig) return; for (let j = 0; j < 3; j++) { const fi = st.fig[j], o = fi < 0 ? (s.boss && s.boss.pos) : D.bodies[fi]; if (!o) continue; for (let m = 0; m < (lowQ ? 4 : 8); m++) FP.bit(ID.foxfire, o.x + (rnd() - 0.5) * 1.2, o.y - 0.6 + rnd() * 1.6, o.z + (rnd() - 0.5) * 1.2, rnd() - 0.5, 2 + rnd(), rnd() - 0.5, 0.26, 0.7, K.a, WHITE, 1.5, -1, 0.5, 3, 0, 0, 0.8, 1); } }
function bellRing(s, p) { const D = s.duel, st = D.st; if (!st || !st.inst) return; let best = null, bd = 1e9; for (let k = 0; k < 3; k++) { const q = D.bodies[st.inst[k]]; if (!q || !q.on) continue; const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); if (d < bd) { bd = d; best = q; } } if (best) moment(best.x, best.y, best.z, 0, 1, 0, best.r + 1, best.r + 9, 0.3, 1.3, GOLD, WHITE); }
/** A phantom revealed (pop how 'fake'): it goes up in cold fox-fire. */
function pop(o, thin) { if (!o || o.how !== 'fake') return false; if (rnd() < Math.max(0.4, thin)) FP.bit(ID.foxfire, o.x, o.y, o.z, (rnd() - 0.5) * 2, 2 + rnd(), (rnd() - 0.5) * 2, 0.34, 0.75, K.a, WHITE, 1.6, -1.2, 0.5, 3, 0, 0, 0.8, 1); if (rnd() < thin) FP.confetti(o.x, o.y, o.z, 2, 3, 0, 0.3, 0, 1, 0.08, 0.6, K.a, WHITE, DULL); return true; }

// ================================================================== bodies
/** [duelview] 8s The true edge of a blot, once she is within 8 m of it: thin strips on a circle turned to the eye. Unlike a cut ring they fold away one by one before her and before the keeper. */
function inkEdge(x, y, z, R, half) {
  const n = lowQ ? 10 : 18, A = F.right, B = F.up; for (let i = 0; i < n; i++) { const a = (i + 0.22) / n * TAU, e = (i + 0.74) / n * TAU, ca = Math.cos(a) * R, sa = Math.sin(a) * R, ce = Math.cos(e) * R, se = Math.sin(e) * R; FP.rib(x + A[0] * ca + B[0] * sa, y + A[1] * ca + B[1] * sa, z + A[2] * ca + B[2] * sa, half, x + A[0] * ce + B[0] * se, y + A[1] * ce + B[1] * se, z + A[2] * ce + B[2] * se, half, 0, 0, 0, 0, 0, 0, 0, 1, C('b_ink'), WHITE, 0.3, 0); }
}
function bodies(s, D) {
  const P = s.p.pos, sight = D.sight && D.sight.on ? D.sight : null, VS = WB.duelStage, pulse = s.beat && s.beat.on ? s.beat.pulse || 0 : 0;
  for (let k = 0; k < D.nb && k < NBD; k++) {
    const b = D.bodies[k]; if (!b.on) { if (bOn[k]) { bOn[k] = 0; death(bKind[k], bX[k * 4], bX[k * 4 + 1], bX[k * 4 + 2], bX[k * 4 + 3]); } continue; }
    if (!bOn[k] || bKind[k] !== b.kind) { bOn[k] = 1; bBorn[k] = T; bKind[k] = b.kind; bHp0[k] = b.hp > 0 ? b.hp : 0; if (b.kind === 'ice') moment(b.x, b.y, b.z, 0, 1, 0, b.r * 0.6, b.r * 2, 0.12, 0.6, K.a, WHITE); if (b.kind === 'ink') moment(b.x, b.y, b.z, 0, 0, 0, b.r * 0.5, b.r * 1.6, 0.16, 0.5, C('b_ink'), WHITE); }
    bX[k * 4] = b.x; bX[k * 4 + 1] = b.y; bX[k * 4 + 2] = b.z; bX[k * 4 + 3] = b.r; const vis = sight ? VS.visAt(sight, P.x, P.y, P.z, b.x, b.y, b.z) : 1; if (vis < 0.3 && b.kind !== 'leopard') continue;
    const age = T - bBorn[k], grow = age < 0.3 ? 0.4 + 2.2 * age - 0.6 * Math.max(0, age - 0.24) : 1, kind = b.kind, tag = b.tag | 0, d = dEye(b.x, b.y, b.z);
    if (kind === 'ice') {                       // one great crystal and two leaning on it; struck, a tear opens through it
      const crack = b.hp > 0 && bHp0[k] > 0 ? clamp01(1 - b.hp / bHp0[k]) : 0, sway = 0.12 * Math.sin(T * 0.8 + k), sd = 0.06 + 0.3 * MH[k * 7 & 511], own = 1 - smooth(2.5, 5, Math.hypot(b.x - P.x, b.y - P.y, b.z - P.z) - b.r), br = b.r * own + Math.min(b.r, d * 0.058) * (1 - own); // [duelview] 8s its true size where she can stand behind it; beside the lens never more than about a sixth of the picture's height
      for (let m = 0; m < 3; m++) { FP.faceEye(b.x, b.y, b.z, sway + [0, 0.75, -0.8][m]); FP.spinY([0.2, -0.5, 0.5][m]); const r = br * [0.8, 0.52, 0.46][m] * grow, ox = [0, 0.42, -0.44][m] * br, oy = [0, -0.34, -0.38][m] * br, off = m === 0 ? crack * 0.16 * br : 0, x = b.x + F.right[0] * ox + F.up[0] * oy, y = b.y + F.right[1] * ox + F.up[1] * oy, z = b.z + F.right[2] * ox + F.up[2] * oy; if (off > 0.02) { FP.put(ID.ice, x + F.right[0] * off, y + off * 0.3, z + F.right[2] * off, r, K.a, WHITE, 0, 0.45, 0, 1, sd); FP.put(ID.ice, x - F.right[0] * off, y - off * 0.3, z - F.right[2] * off, r, K.a, WHITE, 0, 0.45, 0, 1, -sd); } else FP.put(ID.ice, x, y, z, r, m ? C('b_ice') : K.a, WHITE, 0, 0.45); }
    } else if (kind === 'sun' || tag === 9) { FP.faceEye(b.x, b.y, b.z, T * 0.35 + k); FP.put(ID.sun, b.x, b.y, b.z, b.r * grow * (1 + 0.05 * pulse), C('b_sun'), C('b_sunD'), 0, 1); }
    else if (kind === 'ink') {                  // a blot hanging where the drop fell; round the eye only its outline stays
      const near = clamp01((d - b.r * 1.2) / (b.r * 2)) * smooth(5, 11, d), r = Math.min(b.r * Math.min(1, 0.6 + age * 0.8), Math.max(0.5, d * 0.037)); /* [duelview] 8s no blot is higher than a ninth of the picture (its true edge is the dashed ring) · [arts] 8r no blot covers more than 3 % of the picture: near the eye its true edge is a dashed line, the blot itself stays small */ if (near < 1 || r < b.r * 0.9) { const R = b.r * Math.min(1, 0.6 + age * 0.8), hd = 1 - smooth(4, 8, Math.hypot(b.x - P.x, b.y - P.y, b.z - P.z) - R); if (hd > 0.02) inkEdge(b.x, b.y, b.z, R, 0.045 * hd); } if (near > 0.08) { FP.faceEye(b.x, b.y, b.z, k * 1.7 + 0.08 * Math.sin(T + k)); FP.put(ID.ink, b.x, b.y, b.z, r * near, C('b_ink'), C('b_inkD'), 0, 0.12); }
    } else if (kind === 'leopard') eyes(b.x, b.y + 0.3, b.z, 0.24, 0.15, GOLD, Math.sin(T * 0.9 + k) > 0.96);
    else if (kind === 'silk') { if (!b.draw) continue; FP.faceEye(b.x, b.y, b.z, T * 0.8 + k); FP.put(ID.floret, b.x, b.y, b.z, Math.max(0.3, d * F.px * 4) * (1 + 0.2 * Math.sin(T * 3.1 + k * 1.7)), WHITE, K.a, 0.1, 0.8); }
    else if (b.clone) continue;                  // 狐仙's likenesses: her figure is drawn by the actors
    else if (tag === 21) {                       // 嫦娥's sleeves: long ribbons from her to where they reach
      const B = s.boss && s.boss.pos; if (!B) continue; const n = lowQ ? 6 : 12; let px = B.x, py = B.y + 0.4, pz = B.z, pw = 0.12; for (let i = 1; i <= n; i++) { const u = i / n, w = Math.sin(u * Math.PI * 1.5 - T * 2.4 + k) * 0.9 * u, x = B.x + (b.x - B.x) * u, y = B.y + 0.4 + (b.y - B.y - 0.4) * u + w, z = B.z + (b.z - B.z) * u, hw = 0.12 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.1)); FP.rib(px, py, pz, pw, x, y, z, hw, 0.2, 1, 0.2, (i - 1) * 0.6, 0.2, 1, 0.2, i * 0.6, K.a, K.f, 3.6, 0); px = x; py = y; pz = z; pw = hw; } FP.faceEye(b.x, b.y, b.z, T); FP.put(ID.floret, b.x, b.y, b.z, 0.4, K.f, WHITE, 0.1, 0.7);
    } else if (tag >= 30 && tag <= 32) { if (d > 260) continue; const R = Math.min(b.r + 1.2, 7); FP.ringcut(b.x, b.y, b.z, 0, 1, 0, R, 0.06 + 0.1 * pulse, GOLD, WHITE, 0.6); instrument(b, tag, pulse); }
    else if (b.draw) { FP.faceEye(b.x, b.y, b.z, T * 0.6 + k); FP.put(ID.bead, b.x, b.y, b.z, b.r * grow, C('b_bead'), C('b_beadD'), 0, 0.6); }
  }
  for (let k = D.nb; k < NBD; k++) if (bOn[k]) { bOn[k] = 0; death(bKind[k], bX[k * 4], bX[k * 4 + 1], bX[k * 4 + 2], bX[k * 4 + 3]); }
}
/** Two cut-out eyes looking from the mist. */
function eyes(x, y, z, gap, r, c, shut) { for (let s = -1; s <= 1; s += 2) { const X = x + F.right[0] * gap * s, Z = z + F.right[2] * gap * s; FP.faceEye(X, y, Z, s * 0.45); FP.put(ID.dot, X, y, Z, Math.max(r, dEye(X, y, Z) * F.px * 3), c, INK, 0, 1, 0, 1.3); if (!shut) { FP.put(ID.dot, X + toEyeAt(X, y, Z, 0) * 0.06, y, Z + toEyeN[2] * 0.06, r * 0.45, INK, INK, 0, 0, 0, 0.5); } } }
const toEyeAt = (x, y, z, i) => eyeN(x, y, z)[i];
function instrument(b, tag, br) {
  if (tag === 30) { if (br > 0.92 && rnd() < 0.5) for (let m = 0; m < 3; m++) FP.bit(ID.disc, b.x + rnd() - 0.5, b.y + b.r * 0.3, b.z + rnd() - 0.5, (rnd() - 0.5) * 1.2, 2 + rnd(), (rnd() - 0.5) * 1.2, 0.12, 1.4, WHITE, K.f, 1.2, -0.2, 0.5, 4); }
  else { const n = lowQ ? 6 : tag === 31 ? 14 : 10; for (let m = 0; m < n; m++) { const h1 = MH[m * 13 & 511], h3 = MH[m * 41 & 511], r = tag === 31 ? b.r * (0.4 + 0.5 * h1) : b.r * 0.95, a = tag === 31 ? MH[m * 29 & 511] * TAU : m * TAU / n + 0.3, x = b.x + Math.cos(a) * r, y = b.y + (tag === 31 ? (h3 - 0.35) * b.r * 0.8 : -b.r * 0.15), z = b.z + Math.sin(a) * r; FP.faceEye(x, y, z, T * 0.5 + m); FP.put(tag === 31 ? ID.floret : ID.lantern, x, y, z, (tag === 31 ? 0.2 : 0.18) * (1 + 0.3 * br), tag === 31 ? GOLD : C('b_lantern'), tag === 31 ? WHITE : C('b_lanternD'), 0, 1); } if (tag === 31 && rnd() < dt * 3) FP.bit(ID.floret, b.x + (rnd() - 0.5) * b.r, b.y + rnd() * b.r * 0.4, b.z + (rnd() - 0.5) * b.r, 0.2, -0.8, 0.1, 0.13, 4, GOLD, WHITE, 0.4, 0.2, 0.6, 3); }
}
function death(kind, x, y, z, r) {
  if (kind === 'sun') { FP.tear(ID.sun, x, y, z, r, C('b_sun'), C('b_sunD'), 0, 0, 0, 7, 9, 0.9); FP.confetti(x, y, z, lowQ ? 16 : 40, 16, 0, 0.1, 0, 1, 0.16, 1.2, C('b_sun'), EMB, EMBD, 4); FP.popAt(x, y, z, r * 2.2, 0.32, EMB); }
  else if (kind === 'ice') { FP.tear(ID.ice, x, y, z, r * 0.9, K.a, WHITE, 0, 0, 0, 6, 7, 0.8); FP.confetti(x, y, z, 10, 9, 0, 0.1, 0, 1, 0.12, 0.9, K.a, WHITE, C('b_iceD'), 6); FP.popAt(x, y, z, r * 1.8, 0.25, C('b_iceD')); }
  else if (kind === 'ink') { FP.tear(ID.ink, x, y, z, r * 0.8, C('b_ink'), C('b_inkD'), 0, 0, 0, 5, 5, 0.6); FP.confetti(x, y, z, 8, 7, 0, 0, 0, 1, 0.1, 0.6, C('b_ink'), K.a, C('b_inkD'), 5); }
}
/** Jade bullets follow the moon: dark jade at new, pearl at full. */
const JADES = []; function jade() { const i = Math.round(clamp01(moonPh) * 6); if (!JADES[i]) { const J = WB.colour.stage.b_beadD, M = WB.colour.stage.k_changeD, W = WB.colour.stage.k_change, k = i / 6; JADES[i] = { id: ID.moondisc, a: FP.pack([0, 1, 2].map((q) => M[q] + (W[q] - M[q]) * k)), b: FP.pack([0, 1, 2].map((q) => J[q] * 0.5 + 0.5 * (k > 0.5 ? M[q] : W[q]))), fa: 0, fb: 0 }; JADES[i].fa = JADES[i].a; JADES[i].fb = JADES[i].b; } return JADES[i]; }

// ================================================================== links (织女's silk)
function links(s, D) {
  const P = s.p.pos, sight = D.sight && D.sight.on ? D.sight : null, VS = WB.duelStage, B = s.beat && s.beat.on ? s.beat : null; let budget = lowQ ? 200 : 460;
  for (let i = 0; i < D.nl && i < NLK; i++) {
    const L = D.links[i]; if (!L.on) { if (lOn[i]) { lOn[i] = 0; snapped(i); } continue; }
    const a = D.bodies[L.a], b = D.bodies[L.b], o = i * 6; lOn[i] = 1; lP[o] = a.x; lP[o + 1] = a.y; lP[o + 2] = a.z; lP[o + 3] = b.x; lP[o + 4] = b.y; lP[o + 5] = b.z; if (budget <= 0) continue;
    if (sight && Math.max(VS.visAt(sight, P.x, P.y, P.z, a.x, a.y, a.z), VS.visAt(sight, P.x, P.y, P.z, b.x, b.y, b.z)) < 0.3) continue; const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.min(lowQ ? 4 : 10, Math.max(3, Math.ceil(len / 5))), dn = Math.min(dEye(a.x, a.y, a.z), dEye(b.x, b.y, b.z), dEye((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)), u0 = clamp01(((P.x - a.x) * (b.x - a.x) + (P.y - a.y) * (b.y - a.y) + (P.z - a.z) * (b.z - a.z)) / Math.max(1e-3, len * len)), dm = Math.hypot(a.x + (b.x - a.x) * u0 - P.x, a.y + (b.y - a.y) * u0 - P.y, a.z + (b.z - a.z) * u0 - P.z), far = smooth(9, 24, dm), sag = (Math.min(0.45, 0.012 * len) * (1 - far) + Math.min(5.5, 0.07 * len) * far) * (0.6 + 0.8 * MH[i * 11 & 511]); if (far > 0.45 && i % (far >= 1 ? 4 : 2) || dn > 150 && far >= 1) continue; /* [arts] 8r 织女's silk: a thread within reach of her is always drawn, taut and clear (it can hurt); the others hang in a curve, thin and white, one in two and further off one in four */ const hot = dm < 6.5, ct = hot ? WHITE : F.night > 0.5 ? SILKN : SILKD, gl = hot ? 0.6 : 5.1; let px = a.x, py = a.y, pz = a.z; // [duelview] 8s bright and white is only the thread she is about to touch; the others half as thin, in the tone of the air
    for (let j = 1; j <= n; j++, budget--) { const u = j / n, hang = Math.sin(Math.PI * u), x = a.x + (b.x - a.x) * u + 0.14 * hang * Math.sin(u * 8 + T * 1.7 + i), y = a.y + (b.y - a.y) * u - sag * hang, z = a.z + (b.z - a.z) * u + 0.14 * hang * Math.cos(u * 7 + T * 1.4 + i), de = dEye(x, y, z), w = (hot ? Math.min(0.03, de * F.px * 1.3) : Math.min(0.013, de * F.px * 0.55)) * smooth(1, 4, de); FP.rib(px, py, pz, w, x, y, z, w, 0, 0, 0, 0, 0, 0, 0, 1, hot && i % 3 === 0 ? K.a : ct, ct, gl, 0); px = x; py = y; pz = z; }
    if (B && i < 64 && (hot || far < 0.5 && i % 2 === 0)) { const u = (((B.t / (B.len || 0.5)) + i * 0.37) % 1 + 1) % 1, e = u * u, x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e, z = a.z + (b.z - a.z) * e; FP.faceEye(x, y, z, T * 3 + i); FP.put(ID.floret, x, y, z, Math.max(0.15, dEye(x, y, z) * F.px * 2.6), K.f, WHITE, 0.1, 0.7); }   // a knot runs each thread once a beat, landing on it
    if (L.tag === 1) { FP.alongEye(b.x - a.x, b.y - a.y, b.z - a.z, b.x, b.y, b.z); FP.put(ID.shuttle, b.x, b.y, b.z, 0.3, C('b_shuttle'), C('b_shuttleD'), 0, 0.7); }   // still spinning
  }
  for (let i = D.nl; i < NLK; i++) if (lOn[i]) { lOn[i] = 0; snapped(i); }
}
function snapped(i) { const o = i * 6, n = lowQ ? 3 : 6; for (let m = 0; m < n; m++) { const u = (m + 0.5) / n, sg = u < 0.5 ? -1 : 1, q = 0.9 * sg * Math.abs(u - 0.5), dx = lP[o + 3] - lP[o], dy = lP[o + 4] - lP[o + 1], dz = lP[o + 5] - lP[o + 2]; FP.bit(ID.curl, lP[o] + dx * u, lP[o + 1] + dy * u, lP[o + 2] + dz * u, dx * q + rnd() - 0.5, dy * q - 1, dz * q + rnd() - 0.5, 0.2, 0.7, m & 1 ? K.a : K.f, WHITE, 3, 4, 0.8, 9); } }

// ================================================================== what the stage adds to bullets
const FL3 = new Float32Array(3);
function besideBullets(s, D) {
  const En = s.enemy || NOARR, P = s.p.pos, water = keeper === 'jingwei' && D.st ? D.st.water : null; let arcs = 0, twins = 0, riders = 0;
  for (let i = 0; i < En.length; i++) {
    const e = En[i]; if (!e || e.dead || !e.p) continue;
    if (e.guard && e.ob >= 0 && e.orb > 0 && arcs < (lowQ ? 40 : 110)) { const q = D.bodies[e.ob]; if (q && q.on && q.ring && (q.kind === 'sun' || q.tag === 9)) { const R = q.ring, half = Math.PI / ((R.n || 7) + (R.gap || 1)), cy = e.p.y; let ax = q.x + Math.cos(e.oa - half) * e.orb, az = q.z + Math.sin(e.oa - half) * e.orb; for (let m = 1; m <= 2; m++) { const a = e.oa - half + half * m, bx = q.x + Math.cos(a) * e.orb, bz = q.z + Math.sin(a) * e.orb; FP.rib(ax, cy, az, 0.2, bx, cy, bz, 0.2, 0, 1, 0, 0, 0, 1, 0, 1, (i + m) & 1 ? EMB : EMBD, EMB, 0.8, 0); ax = bx; az = bz; arcs++; } } }   // 后羿's corona: half a slot each way → the gap shows exactly
    if (keeper === 'houyi' && e.kind === 'suarrow' && riders < 40 && e.vel) { const v = e.vel, sp = Math.hypot(v.x, v.y, v.z) || 1; FL3[0] = v.x / sp; FL3[1] = v.y / sp; FL3[2] = v.z / sp; for (let m = 0; m < 2; m++) { FP.alongEye(v.x, v.y, v.z, e.p.x, e.p.y, e.p.z); FP.put(ID.dash, e.p.x - FL3[0] * 0.8, e.p.y - FL3[1] * 0.8 + (m - 0.5) * 0.2, e.p.z - FL3[2] * 0.8, Math.min(4, sp * 0.1, dEye(e.p.x, e.p.y, e.p.z) * 0.2) * (m ? 0.7 : 1), m ? EMBD : EMB, EMB, 0, 1, 0, m ? 0.5 : 0.7); } riders++; }
    if (keeper === 'shangui' && e.w === 1 && e.vis !== undefined && e.vis < 0.5 && riders < 40) { const cm = clamp01(1 - (Math.hypot(e.p.x - P.x, e.p.y - P.y, e.p.z - P.z) - 40) / 60); if (cm > 0.05) { eyes(e.p.x, e.p.y, e.p.z, 0.3 * cm, 0.16 * cm, GOLD, true); riders++; } }   // a heavy one in the mist: two sparks that grow as it comes
    if (e.lk !== undefined && e.lk >= 0 && riders < 40) { FP.faceEye(e.p.x, e.p.y, e.p.z, T * 4); FP.put(ID.floret, e.p.x, e.p.y + 0.5, e.p.z, 0.16, K.f, WHITE, 0, 0.8); riders++; }
    if (water !== null && e.twin && e.delay > 0 && twins < 48) { FP.ringcut(e.p.x, water + 0.06, e.p.z, 0, 1, 0, 0.8 + e.delay * 2.4, 0.08, CUT, WHITE, 0.6, true); twins++; }   // 精卫: the twin waits in the mirror; a ring closes where they meet
  }
  if (keeper === 'tiye' && D.st && D.st.tn > 0 && s.wake && s.wake.n > 2) { const wk = s.wake, N = wk.x.length, n = Math.min(wk.n, 6 + D.st.tn * 2, 60); let px = P.x, py = P.y, pz = P.z; for (let i = 2; i < n; i += 2) { const j = ((wk.head - i) % N + N) % N, x = wk.x[j], y = wk.y[j], z = wk.z[j], w = 0.05 * (1 - i / n) + 0.01; FP.rib(px, py, pz, w, x, y, z, w, 0, 0, 0, 0, 0, 0, 0, 1, K.a, WHITE, 0.6, 0); px = x; py = y; pz = z; } }   // 题叶人: a thread of her red along the wake the train follows
}

// ================================================================== 题叶人's poem: every character on its own card
// The movement's four lines rasterised at its start from the system's kai / song face into one canvas (8 × 8 cells of 128 px; CJK one character a cell, other scripts one word);
// a character = a card with a white edge that flips in when it is written, right to left; the fourth line on gold. One instanced draw (≤ 40 cards).
const VZ_N = 40, vzData = new Float32Array(VZ_N * 12), vzT0 = new Float64Array(4), vzLen = new Int8Array(4), vzCell = new Int8Array(32); let g = null, vzN = 0, vzKey = '', vzTex = null, vzProg = null, vzMesh = null, vzInst = null, vzCan = null, vzMv = -1, vzShine = -9, vzRM = false, vzOn = false;
const VZ_VS = `
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aA;   // anchor (her), unit floor (m)
layout(location=5) in vec4 aB;   // offset in units (right, up), cell, hand (0 ink, 1 gold)
layout(location=6) in vec4 aC;   // flip 0..1.1, tilt, lift, -
out vec2 vUv; out vec2 vQ; flat out float vHand; flat out vec3 vP;
void main() {
  float dist = max(length(uCamPos.xyz - aA.xyz), 0.5), u = max(aA.w, 46.0 / (uScreen.y * uProj[1][1] * 0.5) * dist);   // a card ≥ 46 px wherever she is
  vec3 R = normalize(vec3(uView[0][0], 0.0, uView[2][0]) + vec3(1e-4, 0.0, 0.0)); float c = cos(aC.y), s = sin(aC.y);
  vec2 q = aPos.xy * 0.47 * vec2(clamp(aC.x, 0.02, 1.2), 1.0); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  vec3 P = aA.xyz + R * (aB.x + q.x) * u + vec3(0.0, (aB.y + q.y + aC.z) * u, 0.0);
  vUv = (vec2(mod(aB.z, 8.0), floor(aB.z / 8.0)) + vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5)) / 8.0; vQ = aPos.xy; vHand = aB.w; vP = P;
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const VZ_FS = `
uniform sampler2D uAtlas;
in vec2 vUv; in vec2 vQ; flat in float vHand; flat in vec3 vP;
out vec4 oColor;
void main() {
  vec2 a = abs(vQ); float m = max(a.x, a.y); if (a.x + a.y > 1.82) discard;
  float gl = smoothstep(0.35, 0.65, texture(uAtlas, vUv).a); bool gold = vHand > 0.5;
  vec3 card = gold ? GOLD_C : CARD_C, ink = gold ? INK_C : RED_C, c = m > 0.9 ? WHITE_C : m > 0.84 ? ink : mix(card, ink, gl);
  oColor = vec4(sheetLit(c, 0.95, 0.75, vP), 1.0);
}`;
function vzGlyphs(str) { const out = []; if (/[\u3400-\u9fff]/.test(str)) { for (const ch of str) if (/[\u3400-\u9fff]/.test(ch)) out.push(ch); } else for (const w of str.split(/\s+/)) if (w) out.push(w); return out.slice(0, 8); }
function vzBuild(mv) {
  const TX = WB.text && WB.text.t; if (!TX || typeof document === 'undefined') return false; const L = [0, 1, 2, 3].map((k) => vzGlyphs(String(TX('duel.tiye.verse.' + mv + '.' + k) || ''))), key = mv + '|' + L.map((x) => x.join(' ')).join('/'); if (key === vzKey && vzTex) return true; vzKey = key;
  if (!vzCan) vzCan = document.createElement('canvas'); vzCan.width = vzCan.height = 1024; const cx = vzCan.getContext('2d'); cx.clearRect(0, 0, 1024, 1024); cx.fillStyle = 'white'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; const KAI = '"Kaiti SC","STKaiti","KaiTi","BiauKai","AR PL UKai CN",serif', SONG = '"Songti SC","STSong","SimSun","Noto Serif CJK SC","Source Han Serif SC",serif'; let c = 0;
  for (let k = 0; k < 4; k++) { vzLen[k] = L[k].length; for (let i = 0; i < L[k].length && c < 32; i++, c++) { const w = L[k][i], x = (c % 8) * 128 + 64, y = Math.floor(c / 8) * 128 + 66; let fs = 96; cx.font = 'bold ' + fs + 'px ' + (k === 3 ? SONG : KAI); const m = cx.measureText(w).width; if (m > 104) { fs = Math.floor(fs * 104 / m); cx.font = 'bold ' + fs + 'px ' + (k === 3 ? SONG : KAI); } cx.fillText(w, x, y); vzCell[k * 8 + i] = c; } }
  if (vzTex) vzTex.dispose(); vzTex = g.textureFromCanvas(vzCan, { format: 'rgba8', wrap: 'clamp', filter: 'linear', mips: true, aniso: 1 }); return true;
}
function verse(s, D) {
  vzN = 0; vzOn = false; const st = D.st, b = s.boss && s.boss.pos; if (!st || !b) return; const mv = (st.mv | 0) % 3;
  if (mv !== vzMv) { vzMv = mv; vzT0.fill(-1e9); vzShine = -9; if (!vzBuild(mv)) return; } else if (!vzTex && !vzBuild(mv)) return;
  for (let k = 0; k < 4; k++) if ((st.lines & (1 << k)) && vzT0[k] < -1e8) vzT0[k] = T - 60;   // already written (a load)
  for (let k = 0; k < 4; k++) { if (vzT0[k] < -1e8) continue; for (let i = 0; i < vzLen[k] && vzN < VZ_N; i++) { const tc = T - vzT0[k] - 0.3 - i * 0.2; if (tc <= 0) continue; const f = vzRM ? 1 : clamp01(tc / 0.3), flip = vzRM ? 1 : f < 1 ? f * (1 + 0.5 * Math.sin(f * Math.PI)) : 1, wv = vzRM ? 0 : Math.exp(-Math.pow((T - vzShine - 0.3 - (3 - k) * 0.12 - i * 0.05) / 0.12, 2)) * 0.35, o = vzN++ * 12; vzData[o] = b.x; vzData[o + 1] = b.y + 1.0; vzData[o + 2] = b.z; vzData[o + 3] = 1.15; vzData[o + 4] = 2.6 + (3 - k) * 1.12; vzData[o + 5] = 2.4 - i * 1.04; vzData[o + 6] = vzCell[k * 8 + i]; vzData[o + 7] = k === 3 ? 1 : 0; vzData[o + 8] = flip; vzData[o + 9] = (MH[(k * 8 + i) * 5 & 511] - 0.5) * 0.16; vzData[o + 10] = wv; vzData[o + 11] = 0; } }
  vzOn = vzN > 0;
}
function verseEv(e, b) { if (e === 'line.answer') { vzT0[3] = T; vzShine = T + 1.4; if (b) moment(b.x, b.y, b.z, 0, 0, 0, 2, 6, 0.2, 0.9, GOLD, WHITE); return; } const k = +e.charAt(5); if (!(k >= 0 && k < 3)) return; vzT0[k] = T; if (b) moment(b.x, b.y, b.z, 0, 0, 0, 2, 5, 0.16, 0.8, K.a, WHITE); }
/** Her three seals, the gold edge and the flame of the brush, the pips that count what the next line needs. */
function tiyeMarks(s, D) {
  const st = D.st, b = s.boss && s.boss.pos, P = s.p.pos; if (!st || !b) return; const R = 3.2;
  for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + (k - 1) * 0.62, x = b.x + F.right[0] * Math.cos(a) * R, y = b.y + 0.3 + Math.sin(a) * R, z = b.z + F.right[2] * Math.cos(a) * R, done = (st.lines >> k) & 1, next = k === st.seal, h = 0.34 * (next && st.wait ? 1 + 0.18 * Math.sin(T * 7) : next ? 1.05 : 0.85); FP.faceEye(x, y, z, (k - 1) * -0.18); FP.put(ID.card, x, y, z, h, done ? GOLD : next ? K.a : DULL, done ? GOLDD : WHITE, 0, 0.6); }
  const En = s.enemy || NOARR; let hx = 0, hy = 0, hz = 0, hd = 1e9, nt = 0; for (let i = 0; i < En.length; i++) { const e = En[i]; if (!e || !e.tr || e.dead || e.kind !== 'redleaf') continue; nt++; const q = (e.p.x - P.x) ** 2 + (e.p.y - P.y) ** 2 + (e.p.z - P.z) ** 2; if (q < hd) { hd = q; hx = e.p.x; hy = e.p.y; hz = e.p.z; } if (st.ready && nt <= 40 && (nt & 1)) { FP.faceEye(e.p.x, e.p.y, e.p.z, T * 2 + nt); FP.put(ID.floret, e.p.x, e.p.y + 0.55, e.p.z, 0.14, GOLD, WHITE, 0, 0.8); } }
  if (nt > 0) { FP.faceEye(hx, hy + 0.7, hz, 0.12 * Math.sin(T * 9)); FP.put(ID.ember, hx, hy + 0.7, hz, 0.28 * (0.9 + 0.12 * Math.sin(T * 21)), EMB, GOLD, 0, 1); }
  // [duelview] 8s how many leaves the next line still needs: a half ring of small leaves on the air at her feet, before her; folded away nearer than 5 m to the eye
  if (!st.ready && st.seal < 3 && st.need > 0) { const n = Math.min(st.need, 12), fill = (st.tn || 0) / (st.need / n), l = Math.hypot(F.fwd[0], F.fwd[2]) || 1, fx = F.fwd[0] / l, fz = F.fwd[2] / l; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * 2.5, x = P.x + (F.right[0] * Math.sin(a) + fx * Math.cos(a) * 0.5) * 1.7, y = P.y - 1.1, z = P.z + (F.right[2] * Math.sin(a) + fz * Math.cos(a) * 0.5) * 1.7, on = fill - i > 0.5, k = smooth(5, 7.5, dEye(x, y, z)); if (k < 0.05) continue; FP.faceEye(x, y, z, a * 0.6); FP.put(on ? ID.leaf : ID.dot, x, y, z, (on ? 0.14 : 0.06) * k, on ? K.a : DULL, on ? K.b : WHITE, 0, 0.7); } }
}

// ================================================================== the air (风伯 and any keeper whose air is on)
const AIRO = { x: 0, y: 0, z: 0, build: 1, calm: false };
function strip(x, y, z, dx, dy, dz, L, a, b, wide) { const d = dEye(x, y, z); FP.alongEye(dx, dy, dz, x, y, z); FP.put(ID.dash, x, y, z, Math.min(L, d * 0.28) * smooth(1.5, 6, d), a, b, 0, 0.35, 0, Math.max(wide, d * F.px * 9 / Math.max(L, 0.2))); }
function air(s, D) {
  const A = D.air; if (!A || !A.on) return; const P = s.p.pos, st = D.st || {}, VS = WB.duelStage, n = lowQ ? 14 : 34, frost = keeper === 'qingnu';
  for (let i = 0; i < n; i++) {                   // strips that fly with the field: they bend with the push
    const h1 = MH[i * 3 & 511], h2 = MH[(i * 3 + 1) & 511], h3 = MH[(i * 3 + 2) & 511], ph = ((T / (1.6 + h1) + h2) % 1 + 1) % 1, sc = i < n * 0.5 ? 40 : 100; let x = P.x + (h1 - 0.5) * sc, y = P.y + (h2 - 0.5) * sc * 0.33, z = P.z + (h3 - 0.5) * sc; VS.airAt(A, x, y, z, AIRO); const sp = Math.hypot(AIRO.x, AIRO.y, AIRO.z); if (sp < 1 || AIRO.calm) continue;
    x += AIRO.x * (ph - 0.5) * 2.5; y += AIRO.y * (ph - 0.5) * 2.5 + 0.5 * Math.sin(T * 3 + i); z += AIRO.z * (ph - 0.5) * 2.5; const k = Math.sin(ph * Math.PI); strip(x, y, z, AIRO.x, AIRO.y, AIRO.z, (0.9 + 0.13 * sp) * k * (frost ? 0.7 : 1), i & 1 ? WHITE : K.a, i & 1 ? K.a : WHITE, 0.45);
    if (keeper === 'fengbo' && (i & 1)) { FP.tumble(h1 * 6, T * 9 + i); FP.put(ID.chip, x + h3 - 0.5, y - 0.6, z + h2 - 0.5, 0.11 * k, K.b, WHITE, 0, 0.3); }   // sand carried in it
  }
  if (keeper !== 'fengbo') return;
  if (st.lull && st.nx !== undefined) {           // the lull: the next turn swept across the arena before it bites, dust hanging in the still air
    const ga = s.gate && s.gate.arena, cx = ga ? ga.x : P.x, cz = ga ? ga.z : P.z, R = ga ? ga.r : 60, sw = (T * 0.7) % 1, ox = st.nx * R * (2 * sw - 1), oz = st.nz * R * (2 * sw - 1); for (let m = -5; m <= 5; m++) { const x = cx + ox - st.nz * m * 9, z = cz + oz + st.nx * m * 9, y = P.y + (MH[(m + 7) * 5 & 511] - 0.5) * 12; cutline(x - st.nx * 5, y, z - st.nz * 5, x + st.nx * 5, y, z + st.nz * 5, 0.1 * Math.sin(sw * Math.PI), 0, K.a, 2); }
    for (let m = 0; m < (lowQ ? 6 : 14); m++) { const a = MH[m * 17 & 511] * TAU, r = 4 + 18 * MH[m * 29 & 511]; FP.tumble(m, T * 0.8 + m); FP.put(ID.chip, P.x + Math.cos(a) * r, P.y + (MH[m * 31 & 511] - 0.5) * 8 + 0.3 * Math.sin(T + m), P.z + Math.sin(a) * r, 0.1, K.b, WHITE, 0, 0.3); } }
  for (let k = 0; k < A.calmN; k++) { if (A.cr[k] <= 0) continue; for (let m = 0; m < (lowQ ? 2 : 6); m++) { const a = MH[(k * 7 + m) * 11 & 511] * TAU, r = A.cr[k] * Math.sqrt(MH[(k * 7 + m) * 13 & 511]); FP.tumble(m + k, T * 0.7 + m); FP.put(m & 1 ? ID.chip : ID.disc, A.cx[k] + Math.cos(a) * r, P.y + (MH[(k + m) * 19 & 511] - 0.5) * 14 + 0.4 * Math.sin(T * 0.6 + m), A.cz[k] + Math.sin(a) * r, 0.11, m & 1 ? K.b : WHITE, WHITE, 0, 0.3); } }
  if (st.whirl && s.boss) { const B = s.boss.pos, n2 = lowQ ? 8 : 18; for (let m = 0; m < n2; m++) { const a = (m / n2) * TAU + T * 0.9 * st.whirl, r = 32 + (MH[m * 5 & 511] - 0.5) * 6; strip(B.x + Math.cos(a) * r, B.y + (MH[m * 9 & 511] - 0.5) * 10, B.z + Math.sin(a) * r, -Math.sin(a) * st.whirl, 0, Math.cos(a) * st.whirl, 4.5, m & 1 ? WHITE : K.a, K.a, 0.5); } }
}

// ================================================================== per keeper: the extra she shows
const TAILN = 20, tail = new Float32Array(TAILN * 3); let tailH = 0, tailN = 0, tailT = 0, phaseSet = false;
function keeperExtras(s, D) {
  const st = D.st || {}, b = s.boss && s.boss.pos, P = s.p.pos; if (!b) return;
  if (keeper === 'jingwei') {                     // two streamers behind the bird; resting, a gold ring says now
    tailT += dt; if (tailT > 0.03) { tailT = 0; const o = tailH * 3; tail[o] = b.x; tail[o + 1] = b.y; tail[o + 2] = b.z; tailH = (tailH + 1) % TAILN; tailN = Math.min(TAILN, tailN + 1); }
    FP.CLEAR.own = true; for (let q = 0; q < 2; q++) { let pj = (tailH - 1 + TAILN) % TAILN; for (let i = 1; i < tailN; i++) { const j = (tailH - 1 - i + TAILN * 2) % TAILN, u = i / tailN, w = 0.1 * (1 - u) + 0.015, oy = (q - 0.5) * 0.3 * u + 0.12 * Math.sin(T * 9 + i * 0.7 + q * 2) * u; FP.rib(tail[pj * 3], tail[pj * 3 + 1] + oy, tail[pj * 3 + 2], w, tail[j * 3], tail[j * 3 + 1] + oy, tail[j * 3 + 2], w * 0.95, 0, 1, 0, 0, 0, 1, 0, 1, q ? K.b : K.a, WHITE, 0.5, 0); pj = j; } } FP.CLEAR.own = false;
    if (st.rest) { const n = eyeN(b.x, b.y, b.z); FP.ringcut(b.x, b.y, b.z, n[0], n[1], n[2], 1.6 + 0.15 * Math.sin(T * 5), 0.1, GOLD, WHITE, 0.8); } if (s.boss.bound > 0) FP.ringcut(b.x, b.y, b.z, 0.2, 1, 0.1, 2.6, 0.16, C('wind'), WHITE, 0.6);
  } else if (keeper === 'qingnu') {               // frost on the traveller: cut flakes settle round hat and sleeves (st.frost 0..8)
    const f = clamp01((st.frost || 0) / 8), n = f > 0.05 ? Math.round(3 + 9 * f) : 0; for (let m = 0; m < n; m++) { const a = MH[m * 23 & 511] * TAU + T * 0.4, r = 0.55 + 0.25 * MH[m * 41 & 511], x = P.x + Math.cos(a) * r, y = P.y + (m & 1 ? 0.75 : 0.2) + (MH[m * 7 & 511] - 0.5) * 0.3, z = P.z + Math.sin(a) * r; FP.faceEye(x, y, z, T + m); FP.put(ID.snow, x, y, z, 0.085 + 0.05 * f, WHITE, K.a, 0, 0.6); }
  } else if (keeper === 'huxian' && st.fig && st.real) { for (let j = 0; j < 3; j++) { const r = st.real[j]; if (!(r < 0.45)) continue; const fi = st.fig[j], o = fi < 0 ? b : D.bodies[fi]; if (!o) continue; const k = 1 - r / 0.45; FP.faceEye(o.x, o.y + 1.5, o.z, 0.15 * Math.sin(T * 9)); FP.put(ID.foxfire, o.x, o.y + 1.5 + r, o.z, 0.42 * k, C('b_foxfire'), C('b_foxfireD'), 0, 1); } }   // the tell her file defines and nothing more: real fire left here
  else if (keeper === 'change') {                 // the paper moon behind her: a dark disc slides off it as it waxes
    const ph = clamp01(st.phase || 0), n = eyeN(b.x, b.y + 0.35, b.z), R = 3.1, x = b.x - n[0] * 1.6, y = b.y + 0.35 - n[1] * 1.6, z = b.z - n[2] * 1.6; moonPh = ph; FP.faceEye(x, y, z, 0.2); FP.put(ID.moondisc, x, y, z, R, K.a, C('k_changeF'), 0, 0.9);
    if (ph < 0.97) { const sh = R * 2 * ph, X = x + F.right[0] * sh + n[0] * 0.25, Y = y + n[1] * 0.25 + 0.12 * sh, Z = z + F.right[2] * sh + n[2] * 0.25; FP.faceEye(X, Y, Z, 0); FP.put(ID.disc, X, Y, Z, R * 0.97 * (1 - ph * ph * 0.75), K.b, K.b, 0, 0.1); }
    if (WB.sky && typeof WB.sky.moonPhase === 'function') { WB.sky.moonPhase(ph); phaseSet = true; }
  } else if (keeper === 'shangui' && !st.seen) eyes(b.x, b.y + 0.62, b.z, 0.13, 0.085, C('b_ember'), Math.sin(T * 0.7 + 1.3) > 0.97);   // unseen she is two points watching from the mist
}

// ================================================================== 循音: the band, its notes, the head (src/sim/encore.js; docs/api/duel.md §encore)
const ENCC = {}, A0 = { x: 0, y: 0, z: 0 }, A1 = { x: 0, y: 0, z: 0 }; let encGone = -1;
/** The song's ribbon: one of her three papers that is deep enough to hold a white hole. */
function encColor(j) { const key = keeper + j; let c = ENCC[key]; if (c === undefined) { const S = WB.colour.STAGE, L = ['k_' + keeper, 'k_' + keeper + 'D', 'k_' + keeper + 'F'].filter((n) => S[n] && S[n][0] < 0.88); c = ENCC[key] = L.length ? C(L[(j | 0) % L.length]) : GOLD; } return c; }
function encore(s, D) {
  const E = D.enc; if (!E) return; if (!E.on) { if (E.end !== encGone) { encGone = E.end; encLeft(s, E); } return; }
  const B = s.beat, t = B.t, len = B.len || 0.5, bars = 2 * (B.meter || 4) * len, c = encColor(E.song), step = lowQ ? 2 : 1, i0 = Math.max(0, Math.floor((t - E.t0) / 0.1)), i1 = Math.min(E.nc - 1, Math.ceil((t + bars - E.t0) / 0.1)), full = clamp01((T - encFull0) / 1.4), on = T - encFull0 < 2.2, cv = E.curve; let u0 = i0 * 0.4, S = false, sx = 0, sy = 1, sz = 0, w0 = 0;
  for (let i = i0; i + step <= i1; i += step) {   // the band unrolls ahead of the beat; its width turns slowly round its line
    const o = i * 4, q = (i + step) * 4, ax = cv[o], ay = cv[o + 1], az = cv[o + 2], bx = cv[q], by = cv[q + 1], bz = cv[q + 2], tm = cv[q + 3], u = (tm - t) / bars; if (u > 1) break; let tx = bx - ax, ty = by - ay, tz = bz - az; const l = Math.hypot(tx, ty, tz); if (!(l > 1e-3)) continue; tx /= l; ty /= l; tz /= l; const d = dEye(bx, by, bz), n = eyeN(bx, by, bz), k = n[0] * tx + n[1] * ty + n[2] * tz;
    let nx = n[0] - tx * k, ny = n[1] - ty * k, nz = n[2] - tz * k; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl; const ex = tz * ny - ty * nz, ey = tx * nz - tz * nx, ez = ty * nx - tx * ny, a = 0.55 * Math.sin(tm * 0.9 + E.song), ca = Math.cos(a), sa = Math.sin(a), Sx = ex * ca + nx * sa, Sy = ey * ca + ny * sa, Sz = ez * ca + nz * sa;
    const flare = on ? 0.5 * Math.exp(-Math.pow((u - (1 - full)) * 6, 2)) : 0, w = Math.max(d * F.px * 2, Math.min(0.62, d * 0.05)) * smooth(1, 0.88, u) * smooth(1.5, 6, d) * smooth(190, 140, d) * (1 + flare); if (S) FP.rib(ax, ay, az, w0, bx, by, bz, w, sx, sy, sz, u0, Sx, Sy, Sz, u0 + l, flare > 0.15 ? GOLD : c, WHITE, 4.6, 0); u0 += l; S = true; sx = Sx; sy = Sy; sz = Sz; w0 = w;
  }
  if (dt > 0 && rnd() < dt * 24) { WB.encore.at(E, t - 0.1, A0); FP.bit(ID.disc, A0.x, A0.y, A0.z, (rnd() - 0.5) * 3, 1, (rnd() - 0.5) * 3, 0.09, 1.2, rnd() < 0.5 ? c : GOLD, WHITE, 1.2, 2.4, 0.8, 6); }   // the punched rounds fall behind her
  let nx3 = 0;
  for (let k = E.cursor; k < E.known; k++) {      // a flower on every note, a ring that closes onto it on its beat (妙 is when they meet)
    const o = k * 4, nt = E.pts[o + 3]; if (nt > t + bars) break; const r = E.res[k]; if (r > 0) continue; const x = E.pts[o], y = E.pts[o + 1], z = E.pts[o + 2], d = dEye(x, y, z), fade = (r < 0 ? clamp01(1 - (t - nt - 0.4) / 0.6) : 1) * smooth(185, 150, d) * smooth(1, 3, d); if (fade <= 0.02) continue;
    const next = r === 0 && nt >= t - 0.05 && nx3 < 3 ? ++nx3 : 0, lit = nt <= t + E.lead, w = (nt - t) / len; FP.faceEye(x, y, z, T * (next ? 1.6 : 0.5) + k); FP.put(ID.blossom, x, y, z, Math.max(next ? 0.5 : 0.36, d * F.px * (next ? 8 : 5)) * fade, r < 0 ? DULL : lit || next ? GOLD : SHADE, r < 0 ? DULLD : GOLDD, 0.15, 0.9);
    if (w > -0.25 && w < 2 && r === 0) { const cl = clamp01(w / 2), n = eyeN(x, y, z); FP.ringcut(x, y, z, n[0], n[1], n[2], 0.62 + 2.3 * cl, Math.max(0.07, d * F.px * 1.6) * fade, cl < 0.1 ? GOLDD : c, WHITE, 0.8); }
  }
  const rk = (T - encRace0) / 0.4; if (rk >= 0 && rk < 1) { const tt = encRaceA + (encRaceB - encRaceA) * rk; WB.encore.at(E, tt, A0); WB.encore.at(E, tt + 0.05, A1); const dx = A1.x - A0.x, dy = A1.y - A0.y, dz = A1.z - A0.z, l = Math.hypot(dx, dy, dz) || 1; FP.ringcut(A0.x, A0.y, A0.z, dx / l, dy / l, dz / l, 1.1, 0.13 * (1 - rk * 0.5), GOLD, GOLDD, 0.8); }
  const h = E.bead; WB.encore.at(E, t + 0.1, A0); WB.encore.at(E, t + 0.2, A1); FP.alongEye(A1.x - A0.x, A1.y - A0.y, A1.z - A0.z, h.x, h.y, h.z); { const P = s.p.pos, k = smooth(0.8, 5, Math.hypot(h.x - P.x, h.y - P.y, h.z - P.z)); FP.put(ID.shard, h.x, h.y, h.z, 0.17 + 0.3 * k, GOLD, GOLDD, 0.1, 1); }   // a folded dart leads along it, small once she has caught up
}
/** A gathered note (enc:miao|zhun|san), clearly not a cancelled bullet's pop. */
function encGather(s, kind) {
  const E = s.duel && s.duel.enc; if (!E) return; const k = E.deg, o = k * 4, x = E.pts[o], y = E.pts[o + 1], z = E.pts[o + 2], c = encColor(E.song); if (!(x === x)) return; if (kind === 's') { FP.tear(ID.blossom, x, y, z, 0.4, DULL, DULLD, 0, -1, 0, 2, 2, 0.8); return; }
  let tx = 0, ty = 0, tz = 1; if (k + 1 < E.known) { tx = E.pts[o + 4] - x; ty = E.pts[o + 5] - y; tz = E.pts[o + 6] - z; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; } const m = kind === 'm', n = m ? (lowQ ? 7 : 14) : 5;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a), v = m ? 7 : 4; FP.bit(ID.bitpetal, x, y, z, (tx * 0.9 + (F.right[0] * ca + F.up[0] * sa) * 0.8) * v, (ty * 0.9 + (F.right[1] * ca + F.up[1] * sa) * 0.8) * v, (tz * 0.9 + (F.right[2] * ca + F.up[2] * sa) * 0.8) * v, m ? 0.2 : 0.15, 0.9, i & 1 ? GOLD : c, WHITE, 2, 1.5, 0.8, 6); }
  moment(x, y, z, tx, ty, tz, 0.6, m ? 2.6 : 1.5, 0.12, 0.42, m ? GOLD : AQUA, WHITE); if (m && k + 1 < E.known) { encRace0 = T; encRaceA = E.pts[o + 3]; encRaceB = E.pts[o + 7]; }
}
function encLeft(s, E) { if (!s.boss) return; const c = encColor(E.song), t = s.beat.t; let n = 0; for (let k = E.cursor; k < E.known && n < (lowQ ? 10 : 24); k++) { if (E.pts[k * 4 + 3] < t - 0.5) continue; homing(E.pts[k * 4], E.pts[k * 4 + 1], E.pts[k * 4 + 2], (rnd() - 0.5) * 2, 1 + rnd(), (rnd() - 0.5) * 2, 1.8, 0.24, ID.blossom, c); n++; } }

// ================================================================== curtain, rain, cranes, the edge of the stage
function stagecraft(s, D) {
  const b = s.boss && s.boss.pos, P = s.p.pos, ga = s.gate && s.gate.arena, e0 = T - enterT;
  if (b && e0 < 4.2) {                            // she enters: a crêpe curtain falls before the stage and parts, then her cards slide in and fan out behind her
    if (e0 < 1.7) { const E = ENT, rx = E.rx, rz = E.rz, k = smooth(0.36, 1.6, e0), fold = 1 - 0.8 * k, hang = 31 * smooth(0, 0.26, e0) * (1 + 0.04 * Math.sin(Math.PI * Math.min(1, e0 / 0.36))), top = E.y + 15, hw = 1.24 * fold + 0.14; for (let sd = -1; sd <= 1; sd += 2) for (let j = 0; j < 9; j++) { const off = sd * (1.2 + j * 2.36 * fold + 31 * k * k), pull = (0.3 * Math.sin(T * 4.5 + j * 0.9) - sd * 3.2) * 4 * k * (1 - k); let px = E.x + rx * off, py = top, pz = E.z + rz * off; const x0 = px, z0 = pz; for (let m = 1; m <= 3; m++) { const u = m / 3, X = x0 + rx * pull * u * u, Y = top - hang * u, Z = z0 + rz * pull * u * u; FP.rib(px, py, pz, hw, X, Y, Z, hw, -rx, 0, -rz, (m - 1) * 5, -rx, 0, -rz, m * 5, [K.a, K.f, K.b][j % 3], K.f, 3.5, 0); px = X; py = Y; pz = Z; } } }
    const n = eyeN(b.x, b.y, b.z); let rx = -n[2], rz = n[0]; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    for (let j = 0; j < 5; j++) { const t0 = 1.5 + j * 0.1, u = clamp01((e0 - t0) / 0.4), a = Math.PI / 2 + (j - 2) * 0.5, sl = (1 - u) * (1 - u) * 16 * (j < 2 ? -1 : 1), out = smooth(4.2, 3.7, e0) * u, R = 3.7 + 0.35 * Math.sin(u * Math.PI), x = b.x - n[0] * 1.4 + rx * (-Math.cos(a) * R + sl), y = b.y + 0.4 + Math.sin(a) * R, z = b.z - n[2] * 1.4 + rz * (-Math.cos(a) * R + sl); if (out <= 0.02) continue; FP.faceEye(x, y, z, (j - 2) * -0.5 + (1 - u) * 2); FP.put(ID.card, x, y, z, 0.9 * out, j & 1 ? K.b : K.a, j & 1 ? K.a : K.b, (1 - out) * 1.2, 0.5, 0, 0.72); FP.put(K.sign, x + n[0] * 0.12, y, z + n[2] * 0.12, 0.42 * out, WHITE, j & 1 ? K.a : K.b, 0, 0.6); }
  }
  if (T < rainT && dt > 0) { const n = dt * (lowQ ? 50 : 130); for (let i = 0; i < n; i++) if (i + rnd() < n) rainOne(P, 8 + rnd() * 6); }
  if (!ga) return;
  // the edge of the stage: dashes along the leash where she nears it, a deeper row of them as she is about to leave
  const leash = s.gate.leash || ga.r * 1.6, dx = P.x - ga.x, dz = P.z - ga.z, near = smooth(leash * 0.72, leash * 0.97, Math.hypot(dx, dz)); if (near > 0.03) { const a0 = Math.atan2(dz, dx); for (let r = -1; r <= 1; r++) for (let i = -7; i < 7; i++) { const a = a0 + i * 7 / leash, b1 = a0 + (i + 1) * 7 / leash, w = 0.3 * near * (1 - Math.abs(i + 0.5) / 7.5), y = P.y + r * 5 + 0.6 * Math.sin(T * 1.4 + i); FP.rib(ga.x + Math.cos(a) * leash, y, ga.z + Math.sin(a) * leash, w, ga.x + Math.cos(b1) * leash, y, ga.z + Math.sin(b1) * leash, w, 0, 1, 0, i * 2 + T, 0, 1, 0, i * 2 + 2 + T, CUT, WHITE, 2.6, 0); } }
  if (D.state === 'afterglow' && s.beat && s.beat.on && s.beat.pulse > 0.95 && rnd() < 0.7) for (let m = 0; m < (lowQ ? 2 : 5); m++) { const a = rnd() * TAU, r = 3 + rnd() * 26; FP.bit(m & 1 ? (m & 2 ? K.sign2 : K.sign) : ID.bitpetal, P.x + Math.cos(a) * r, P.y + 8 + rnd() * 10, P.z + Math.sin(a) * r, 0, -1.1, 0, 0.22, 3.5, rnd() < 0.5 ? K.a : K.b, WHITE, 0.2, 0.1, 1, 3); }   // 余韵: her papers fall in time
}
/** Victory: cranes rise round the traveller, confetti in the keeper's colours. */
function victory(s) {
  const e = T - winT; if (e > 6 || !s || !s.p) return; const P = s.p.pos; if (e < 2.6 && dt > 0) { const n = dt * (lowQ ? 30 : 70); for (let i = 0; i < n; i++) if (i + rnd() < n) rainOne(P, 7 + rnd() * 7); }
  for (let i = 0; i < 9; i++) { const u = clamp01((e - i * 0.12) / 4.6); if (u <= 0 || u >= 1) continue; const a = i * 2.4 + u * 4.2, R = 2.2 + 9 * u, x = WINP.x + Math.cos(a) * R, y = WINP.y - 1 + 17 * u * u + 2 * u, z = WINP.z + Math.sin(a) * R; FP.along(-Math.sin(a) * 0.85, 0.5, Math.cos(a) * 0.85, -Math.cos(a) * 0.4, 1, -Math.sin(a) * 0.4); FP.put(ID.crane, x, y, z, 0.75 * smooth(0, 0.1, u) * smooth(1, 0.85, u), i % 3 === 0 ? WHITE : i % 3 === 1 ? K.a : GOLD, i % 3 === 0 ? K.b : WHITE, 0.2 + 0.6 * Math.sin(T * 7 + i), 0.6); }
}

// ================================================================== 山鬼's mist: four standing sheets of cut cloud round the traveller (one mesh, one draw, opaque)
const MIST_VS = `
layout(location=0) in vec3 aPos;   // turn 0..1, height 0..1, sheet 0..3
uniform vec4 uP;                   // traveller xyz, radius of the first sheet
uniform vec4 uB;                   // base top y, foot y, -, -
out vec3 vW; flat out float vK;
void main() { float a = aPos.x * 6.2831853, r = uP.w * (1.0 + aPos.z * 0.62) + aPos.z * aPos.z * 6.0; vec3 P = vec3(uP.x + cos(a) * r, mix(uB.y, uB.x + 26.0 + aPos.z * 15.0, aPos.y), uP.z + sin(a) * r); vW = P; vK = aPos.z; gl_Position = uPassViewProj * vec4(P, 1.0); }`;
const MIST_FS = `
uniform vec4 uB; uniform vec4 uH[16];
in vec3 vW; flat in float vK;
out vec4 oColor;
/** Round cloud heads by world place: two families on a slow swell. */
float heads(vec2 p, float k, float j) { return 4.4 * abs(sin(p.x * 0.15 + k * 1.9 + j * 2.1 + uTime.x * 0.03)) + 3.8 * abs(sin(p.y * 0.17 + k * 2.7 - j * 1.3 - uTime.x * 0.025)) + 3.0 * sin((p.x + p.y) * 0.031 + k + j * 1.7); }
void main() {
  float top = uB.x + vK * 13.0, e = top + heads(vW.xz, vK, 0.0) - vW.y; if (e < 0.0) discard;   // the scalloped upper edge
  float lay = 0.0, sh = 0.0;
  for (int j = 1; j < 7; j++) { float f = float(j), u = top - f * 9.0 + heads(vW.xz, vK, f) - vW.y; if (u > 0.0) { lay = f; e = u; sh = 0.0; } else if (u > -0.9) sh = 1.0; }   // lower sheets lie in front, each throws a narrow shade
  vec3 ro = uCamPos.xyz, rd = normalize(vW - ro);
  for (int i = 0; i < 16; i++) { vec4 H = uH[i]; if (H.w <= 0.0) continue; vec3 oc = H.xyz - ro; float tc = dot(oc, rd); if (tc < 0.0) continue; vec3 d = oc - rd * tc; float b = length(d), an = atan(d.y, d.x + d.z), rr = H.w * (0.92 + 0.08 * abs(fract(an * 2.2) * 2.0 - 1.0) + 0.05 * abs(fract(an * 5.1 + 0.3) * 2.0 - 1.0)); if (b < rr) discard; e = min(e, (b - rr) * 1.4); }
  vec3 c = mix(MIST_B, MIST_A, clamp(0.5 + 0.13 * lay - 0.2 * vK + 0.1 * mod(lay, 2.0), 0.0, 1.0)) * (1.0 - 0.13 * sh);
  float ln = e / 1.5; if (abs(ln - 1.4) < 0.045 || abs(ln - 1.75) < 0.03) c *= 0.9;                 // two printed lines follow each edge
  if (e < 0.3 + 0.1 * vK) c = MIST_W;
  oColor = vec4(sheetLit(c, 0.62, 0.12, vW), 1.0);
}`;
const uP = new Float32Array(4), uB = new Float32Array(4), uH = new Float32Array(64), holeT0 = new Float32Array(16).fill(-9), holeHt = new Float32Array(16); let mist = null, mistMesh = null, mistOn = false;
function sight(s, D) {
  const S = D.sight, ga = s.gate && s.gate.arena, P = s.p.pos; if (!S || !S.on || !isFinite(S.range) || !ga) return; mistOn = true; uP[0] = P.x; uP[1] = P.y; uP[2] = P.z; uP[3] = S.range + Math.max(4, (S.soft || 10) * 0.6); uB[0] = Math.max(ga.y + 8, P.y + 9); uB[1] = Math.min(ga.y, P.y) - 90;
  for (let k = 0; k < 16; k++) { const o = k * 4, on = k < S.n && S.ht[k] > 0; if (on && S.ht[k] > holeHt[k] + 0.05) { holeT0[k] = T; FP.confetti(S.hx[k], S.hy[k], S.hz[k], 14, 16, 0, 0.1, 0, 1, 0.3, 1.2, WHITE, C('mistA'), WHITE); } holeHt[k] = on ? S.ht[k] : 0; const q = on ? clamp01((T - holeT0[k]) / 0.3) : 0; uH[o] = S.hx[k]; uH[o + 1] = S.hy[k]; uH[o + 2] = S.hz[k]; uH[o + 3] = on ? S.hr[k] * q * (1 + 0.25 * Math.sin(q * Math.PI)) * Math.min(1, S.ht[k] / 0.6) : 0; }
}
function mistGeo() { const N = 72, pos = [], idx = []; for (let k = 0; k < 4; k++) for (let i = 0; i <= N; i++) { pos.push(i / N, 0, k, i / N, 1, k); if (i < N) { const b = (k * (N + 1) + i) * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); } } return { pos: new Float32Array(pos), idx: new Uint16Array(idx), bounds: { min: [-1, -1, -1], max: [1, 1, 1] } }; }
const ST_ON = { blend: 'off', depthTest: true, depthWrite: true, depthFunc: 'less', cull: 'none' }, ST_BACK = { blend: 'premul', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none' };

// ================================================================== module API
WB.fxDuel = {
  keep, jade, warn, pop,
  init(gg) {
    g = gg; const X = WB.colour, S = X.STAGE, fill = (q) => q.split('MIST_A').join(X.glsl(S.mistA)).split('MIST_B').join(X.glsl(S.mistB)).split('MIST_W').join(X.glsl(S.white)).split('GOLD_C').join(X.glsl(S.miao)).split('CARD_C').join(X.glsl(S.card)).split('WHITE_C').join(X.glsl(S.white)).split('INK_C').join(X.glsl(S.ink)).split('RED_C').join(X.glsl(S.k_tiye));
    mist = g.program('fx.mist', FP.GLSL + MIST_VS, FP.GLSL + fill(MIST_FS)); mistMesh = g.mesh(mistGeo()); vzProg = g.program('fx.verse', FP.GLSL + VZ_VS, FP.GLSL + fill(VZ_FS));
    vzInst = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], VZ_N); vzMesh = g.mesh({ pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]), bounds: { min: [-1, -1, 0], max: [1, 1, 0] } }, { instances: vzInst });
    vzTex = null; vzKey = ''; vzMv = -1; try { vzRM = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { vzRM = false; } nm = hn = 0; bOn.fill(0); lOn.fill(0); wasFight = false; rainT = winT = enterT = -9;
  },
  /** fx.js calls this at the head of its frame. */
  begin(frame, dayK) { day = dayK || 0; T = frame.time; dt = Math.min(0.1, frame.dt || 0); lowQ = !!(frame.q && frame.q.index === 0); sim = frame.sim; fight = !!(sim && sim.phase === 'fight' && sim.duel); warnN = sim && sim.warnings ? sim.warnings.length : 0; if (sim && sim.gate && sim.gate.boss) { keeper = sim.gate.boss; K = keep(keeper); } },
  update(frame) {
    const t0 = performance.now(), s = frame.sim, D = fight ? s.duel : null, ev = frame.events; mistOn = false; if (D && s.p) {
      if (!wasFight) { const t = s.beat && s.beat.on ? s.beat.t : 0; if (t < 2.5) { enterT = T; const P = s.p.pos, b = s.boss && s.boss.pos; let dx = b ? b.x - P.x : 0, dz = b ? b.z - P.z : 0, l = Math.hypot(dx, dz); if (l < 6) { dx = F.fwd[0]; dz = F.fwd[2]; l = Math.hypot(dx, dz) || 1; } dx /= l; dz /= l; ENT.x = P.x + dx * 20; ENT.y = P.y; ENT.z = P.z + dz * 20; ENT.rx = dz; ENT.rz = -dx; } }
      for (let i = 0; i < ev.length; i++) if (typeof ev[i] === 'string') onEvent(ev[i], s); bodies(s, D); links(s, D); besideBullets(s, D); air(s, D); keeperExtras(s, D); sight(s, D); stagecraft(s, D); encore(s, D); if (keeper === 'tiye') { tiyeMarks(s, D); verse(s, D); } else vzOn = false;
    } else { if (phaseSet && WB.sky && typeof WB.sky.moonPhase === 'function') WB.sky.moonPhase(null); phaseSet = false; tailN = 0; vzOn = false; vzMv = -1; if (wasFight) { bOn.fill(0); lOn.fill(0); } }
    if (s && s.p) for (let i = 0; i < ev.length; i++) if (ev[i] === 'win') { winT = T; const p = s.p.pos; WINP.x = p.x; WINP.y = p.y; WINP.z = p.z; FP.rosette(p.x + F.up[0] * 2.6, p.y + 2.6, p.z + F.up[2] * 2.6, 1.15, 3.2, GOLDD, GOLD, 0.2); rainNow(p, lowQ ? 30 : 70); }
    victory(s); wasFight = !!D; homes(s && s.boss ? s.boss.pos : null); moments(); ms = ms * 0.95 + (performance.now() - t0) * 0.05;
  },
  /** Mist and poem (their own programs), opaque, from fx.transparent. */
  draw() { if (!mistOn && !vzOn) return; g.state(ST_ON); if (mistOn && !WB.fxDuel.skipVol) { mist.use(); mist.set('uP', uP); mist.set('uB', uB); mist.set('uH', uH); mistMesh.draw(); } if (vzOn && vzTex && vzN > 0) { vzInst.update(vzData, vzN); vzProg.use(); vzProg.tex('uAtlas', vzTex); vzMesh.draw(vzN); } g.state(ST_BACK); },
  stats: () => ({ rings: nm, homes: hn, mist: mistOn ? 1 : 0, verse: vzN, ms: +ms.toFixed(3) }),
  dispose() { if (mistMesh) { mistMesh.dispose(); mistMesh = null; } if (vzMesh) { vzMesh.dispose(); vzInst.dispose(); vzMesh = null; } if (vzTex) { vzTex.dispose(); vzTex = null; } },
  skipVol: false,
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
