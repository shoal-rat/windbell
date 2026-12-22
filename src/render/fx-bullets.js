/* WB.fxBullets — what is thrown in a duel, each kind the paper cut-out of the thing it is (owner: stage, round 8a).
   One record per thing (FB.rec, 20 floats) → commit() → one cut-out of WB.fxPaper. A kind = a shape + two papers of the colour
   table STAGE (b_<kind>, b_<kind>D); every cut-out has one ink line and a white border, a heavy one a second dark line outside and a
   slow pulse on the beat; the border of a bullet that lands within the beat turns vermilion. The body of the drawing fills the
   hit radius (size 1 = r). No light volumes, no translucency: what is near the lens is drawn small, what is told apart is told
   apart by shape. Record: x y z r · vx vy vz shape · cr cg cb heavy · age ttl swept seed(+2 = a phantom) · arrive(−1, 0..1) hard scale aux */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const FP = WB.fxPaper, F = FP.F, ID = FP.ID, smooth = FP.smooth, TAU = Math.PI * 2;
// draw ids (kept from the first renderer: WB.bullets.DRAW and the keepers' stages use them)
const SH = { firefly: 0, snow: 1, petal: 2, leaf: 3, paper: 4, shard: 5, silk: 6, feather: 7, lantern: 8, stone: 9, ice: 10, bead: 11, arrow: 12, ember: 13, sun: 14, needle: 20, blossom: 21, echo: 22, note: 23, flower: 24, pip: 25,
  puff: 26, sand: 27, hail: 28, cone: 29, ink: 30, shuttle: 31, foxfire: 32, trainleaf: 33, pool: 34, ivy: 35, willow: 36, moondisc: 37, floret: 38 };
const KSHAPE = { sand: SH.sand, hail: SH.hail, cone: SH.cone, ink: SH.ink, shuttle: SH.shuttle, foxfire: SH.foxfire, osmanthus: SH.floret, jade: SH.moondisc, ivy: SH.ivy, windleaf: SH.willow };
const CUT = { 22: 'crane', 23: 'note', 24: 'blossom', 25: 'dot', 26: 'dot', 33: 'leaf', 34: 'ink', 37: 'moondisc', 38: 'floret' };
const NAME = []; for (const k in SH) NAME[SH[k]] = k;
const cutOf = (s) => ID[CUT[s] || NAME[s] || 'dot'];
// how a cut-out moves: 0 flutters down · 1 turns like a wheel · 2 flies nose first · 3 hangs upright and sways · 4 a flame (tail along the flight) · 5 tumbles slowly
const MOVE = { 0: 3, 1: 1, 2: 0, 3: 0, 4: 3, 5: 2, 6: 2, 7: 2, 8: 3, 9: 5, 10: 5, 11: 1, 12: 2, 13: 4, 14: 1, 20: 2, 21: 0, 22: 2, 23: 3, 24: 0, 25: 3, 26: 3, 27: 5, 28: 1, 29: 5, 30: 2, 31: 2, 32: 4, 33: 0, 34: 1, 35: 0, 36: 2, 37: 1, 38: 1 };
const GLOW = { 0: 0.9, 8: 1, 13: 1, 14: 1, 32: 1, 25: 0.8, 21: 0.5, 22: 0.7, 20: 0.7 };

const mixTo = (c, w, k) => FP.pack([c[0] + (w[0] - c[0]) * k, c[1] + (w[1] - c[1]) * k, c[2] + (w[2] - c[2]) * k]);
const WHITE = WB.colour.stage.white, STY = Object.create(null), FARN = WB.colour.lin([0.40, 0.085, 285]);
/** The papers of a kind: {id, a, b, fa, fb (a phantom's: the same, washed out)}; name of WB.bullets.kinds, or of a shape. */
function style(name, shape) {
  const key = name + '|' + shape; let s = STY[key]; if (s) return s;
  const S = WB.colour.stage, q = S['b_' + name] ? 'b_' + name : name === 'guardlantern' ? 'b_lantern' : name === 'pinecone' ? 'b_cone' : S['b_' + NAME[shape]] ? 'b_' + NAME[shape] : null, a = q ? S[q] : [0.6, 0.3, 0.3], b = q ? S[q + 'D'] : [0.9, 0.8, 0.5];
  s = STY[key] = { id: cutOf(shape), a: FP.pack(a), b: FP.pack(b), fa: mixTo(a, WHITE, 0.62), fb: mixTo(b, WHITE, 0.62), pa: [0.13, 0.26].map((k) => mixTo(a, WHITE, k)), pb: [0.13, 0.26].map((k) => mixTo(b, WHITE, k)), na: [0.16, 0.32].map((k) => mixTo(a, FARN, k)), nb: [0.16, 0.32].map((k) => mixTo(b, FARN, k)) }; // [duelview] p by day, n by night: what is still beyond her, two steps paler
  return s;
}
const rec = new Float32Array(20), BODY = 1, HALO = 2, TRAIL = 4;
let KB = false, kx = 0, ky = 0, kz = 0; // [arts] 8r the keeper: within 3 m of her a bullet is still folding up out of her sleeve, small: her silhouette stays readable
let ENV = null, n = 0, pulse = 0, inFight = false, dP = 0, lx = 0, ly = 0, lz = 0;
const FB = {
  SH, KSHAPE, rec, BODY, HALO, TRAIL, vis: -1, style: null, styleOf: style, cutOf,
  init() { n = 0; },
  /** env: {eye, q, time, threat (a duel runs), pulse, down} */
  begin(env) { ENV = env; n = 0; const P = env.p; dP = 0; if (P) { lx = P.x - F.eye[0]; ly = P.y - F.eye[1]; lz = P.z - F.eye[2]; dP = Math.hypot(lx, ly, lz) || 1; lx /= dP; ly /= dP; lz /= dP; } pulse = env.pulse || 0; inFight = !!env.threat; { const s = WB.game && WB.game.sim && WB.game.sim(), b = inFight && s && s.boss && s.boss.pos; KB = !!b; if (b) { kx = b.x; ky = b.y; kz = b.z; } } FB.vis = -1; FB.style = null; },
  /** Draw FB.rec. FB.style (set before, cleared here) chooses the papers; without it the record's colour does. */
  commit(mask) {
    const st = FB.style; FB.style = null; let v = FB.vis; FB.vis = -1; if (mask === HALO) return;   // a lone light is nothing in paper
    if (v >= 0 && v < 0.06) return; draw(st, v < 0 ? 1 : v);
  },
  commitStage() { const st = FB.style; FB.style = null; FB.vis = -1; draw(st, 1); },
  counts: () => n,
};
function draw(st, vis) {
  const x = rec[0], y = rec[1], z = rec[2], shape = rec[7] | 0, heavy = rec[11] > 0.5, age = rec[12], ttl = rec[13], swept = rec[14], fake = rec[15] >= 2, seed = fake ? rec[15] - 2 : rec[15], arrive = rec[16];
  const dx = x - F.eye[0], dy = y - F.eye[1], dz = z - F.eye[2], d = Math.hypot(dx, dy, dz); if (d > 700 || (d > 6 && dx * F.fwd[0] + dy * F.fwd[1] + dz * F.fwd[2] < -2)) return;
  // it unfolds in 140 ms with a little too much, and folds away at the end of its life
  const born = age < 0.2 ? smooth(0, 0.13, age) * (1 + 0.22 * Math.sin(Math.PI * Math.min(1, age / 0.2))) : 1;
  let s = rec[3] * rec[18] * born * smooth(0, 0.22, ttl) * (0.35 + 0.65 * vis); if (heavy) s *= 1 + 0.09 * pulse;
  if (inFight) s = Math.max(s, Math.min(d, 150) * F.px * 3.6 * born * vis);
  // [duelview] 8s a bullet takes at most a ninth of the picture's height (its rims are a third of it); only within reach of her (4.6 → 2.4 m) it has its true size
  const big = 0.012 + d * 0.095, ninth = d * F.tan * 0.084, reach = dP > 0 ? 1 - smooth(2.4, 4.6, Math.hypot(dx - lx * dP, dy - ly * dP, dz - lz * dP)) : 0; s = Math.min(s, ninth + (Math.max(big, ninth) - ninth) * reach) * smooth(1.2, 4.5, d);
  if (dP > 0 && d < dP) { // between the eye and her: only what is about to hit her is whole there, all else folds small within 2.5 m of her in the picture
    const tq = dx * lx + dy * ly + dz * lz, off = Math.sqrt(Math.max(0, d * d - tq * tq)) / Math.max(tq, 0.3) * dP; if (off < 2.6 && tq < dP - 0.4) { const rx = lx * dP - dx, ry = ly * dP - dy, rz = lz * dP - dz, v2 = rec[4] * rec[4] + rec[5] * rec[5] + rec[6] * rec[6], ca = v2 > 0.5 ? (rx * rec[4] + ry * rec[5] + rz * rec[6]) / v2 : -1; if (!(ca > 0 && ca < 1.8 && Math.hypot(rx - rec[4] * ca, ry - rec[5] * ca, rz - rec[6] * ca) < 1.3 + rec[3])) s *= 0.2 + 0.8 * smooth(1.0, 2.6, off); }
  }
  if (KB) { const k = Math.hypot(x - kx, y - ky, z - kz); if (k < 3.4) s *= 0.25 + 0.75 * smooth(1.2, 3.4, k); }
  if (s < 0.01) return;
  const t = F.t, w = seed * TAU, sg = seed > 0.5 ? 1 : -1, vx = rec[4], vy = rec[5], vz = rec[6], sp = Math.hypot(vx, vy, vz); let hinge = 0, sq = 1;
  const mv = MOVE[shape] === undefined ? 3 : MOVE[shape], fast = 1 + swept * 1.6;
  if (mv === 0) { FP.faceEye(x, y, z, w + sg * (t * 1.15 * fast + 0.5 * Math.sin(t * 1.7 + w))); FP.spinX(0.62 * Math.sin(t * 2.9 * fast + w * 3)); FP.spinY(0.55 * Math.sin(t * 2.2 * fast + w * 5)); hinge = 0.12 + 0.3 * Math.sin(t * 5.2 * fast + w * 2); }
  else if (mv === 1) { FP.faceEye(x, y, z, w + sg * t * (shape === 14 ? 0.7 : 1.5) * fast); FP.spinX(0.3 * Math.sin(t * 1.9 + w)); }
  else if (mv === 2) { if (sp > 0.6) FP.alongEye(vx, vy, vz, x, y, z); else FP.faceEye(x, y, z, 0.5 * Math.sin(t + w)); FP.spinY((shape === 12 ? 0.9 * Math.sin(t * 7 + w) : shape === 5 ? 0.5 * Math.sin(t * 5 + w) : 0.42 * Math.sin(t * 3.4 + w))); if (shape === 22) hinge = 0.35 + 0.6 * Math.sin(t * 11 + w); else if (shape === 7) FP.spinZ(0.22 * Math.sin(t * 3.1 + w)); else if (shape === 6) { FP.spinZ(0.5 + 0.3 * Math.sin(t * 4 + w)); sq = 1 + 0.12 * Math.sin(t * 9 + w); } }
  else if (mv === 3) { FP.faceEye(x, y, z, 0.2 * Math.sin(t * 1.9 + w)); FP.spinY(0.5 * Math.sin(t * 2.3 + w * 2)); if (shape === 0) { hinge = 0.35 * Math.sin(t * 21 + w); } else if (shape === 4) hinge = 0.3 * Math.sin(t * 4.1 + w); if (shape === 23) sq = -1; }
  else if (mv === 4) { if (sp > 3) FP.alongEye(-vx, -vy, -vz, x, y, z); else FP.faceEye(x, y, z, 0); FP.spinZ(0.14 * Math.sin(t * 13 + w)); sq = 1 + 0.1 * Math.sin(t * 17 + w * 2); }
  else { FP.faceEye(x, y, z, w + sg * t * 0.8 * fast); FP.spinX(0.4 * Math.sin(t * 1.3 + w)); FP.spinY(0.4 * Math.cos(t * 1.1 + w)); }
  let a, b, id, dim = 0; if (st) { id = st.id; a = fake ? st.fa : st.a; b = fake ? st.fb : st.b; if (!fake && inFight && dP > 0 && st.pa && arrive <= 0.05) { const f = d - dP; if (f > 3) { const j = f > 9 ? 1 : 0, n = F.night > 0.5; a = n ? st.na[j] : st.pa[j]; b = n ? st.nb[j] : st.pb[j]; if (n) dim = j ? -0.5 : -0.25; } } } else { id = cutOf(shape); a = FP.ofLight(rec[8], rec[9], rec[10]); b = FP.col('white'); }
  const heat = arrive > 0 ? smooth(0.02, 0.45, arrive) : 0;
  if (heat > 0) s *= 1 + 0.1 * heat;
  FP.CLEAR.own = true; FP.put(id, x, y, z, s, a, b, hinge, (GLOW[shape] || 0.45) * (fake ? 0.4 : 1), heat > 0 ? heat : dim, sq, 0); FP.CLEAR.own = false; n++; // [duelview] bullets keep their own rule (above)
  if (shape === 31 && sp > 2 && d < 160) {   // the shuttle draws its thread
    const L = Math.min(5, sp * 0.22) / sp; FP.rib(x, y, z, 0.045, x - vx * L, y - vy * L + 0.25 * Math.sin(t * 6 + w), z - vz * L, 0.02, 0, 0, 0, 0, 0, 0, 0, 1, b, b, 0.5, 0);
  } else if ((shape === 13 || shape === 32) && sp > 6 && d < 120) {   // a flame leaves two sparks of its paper
    for (let k = 1; k < 3; k++) { const L = (k * 0.062 + 0.02 * Math.sin(t * 9 + w + k)), q = s * (0.42 - k * 0.12); FP.faceEye(x, y, z, t * 5 + k + w); FP.put(ID.chip, x - vx * L, y - vy * L, z - vz * L, q, k & 1 ? b : a, a, 0, 0.8); }
  }
}
WB.fxBullets = FB;
})(typeof globalThis !== 'undefined' ? globalThis : this);
