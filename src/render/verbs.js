/* slot verbs — what the three verbs touch outside duels (owner: stage; rules src/sim/verbs.js, docs/api/verbs.md). Round 8a: paper.
     风径 rings     a wreath of cut petals on a hoop (WB.fxPaper.wreath): gold faces, vermilion undersides; the next ring is larger,
                    turns faster, strips of paper are drawn through it and a file of darts leads on to the ring after; flown through,
                    its petals burst open and tumble on with her, the hoop snaps shut (on the beat bigger)
     patches        folded bellflowers (asleep: closed buds, dull · awake: open, printed bright), a cairn of folded stones or one culm
                    whose joints light up one by one, wisps = lamp-bugs of paper that string out behind her
     rows           a lit lamp hangs a line of dashes to the next unlit one
   Draws: opaque flowers 1 + culms 1 + cairns 1; everything in the air is a cut-out of the shared flush. Reads the sim defensively. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, MA = WB.math, W = WB.world, PK = WB.paperkit, FP = WB.fxPaper, FF = FP.F, ID = FP.ID, C = FP.col, smooth = FP.smooth;
const TAU = Math.PI * 2, WAY = C('way'), WAYD = C('wayD'), WHITE = C('white'), WIND = C('wind'), WINDD = C('windD'), PALE = C('pale'), BUG = C('b_firefly'), BUGD = C('b_fireflyD');

// ================================================================== the standing things: folded, lit by the rig
const LIT_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec2 aUv;    // x petal rim / printed part 0..1, y height fraction (bend weight / joint height)
layout(location=4) in vec4 aI0;    // xyz base, w rotY
layout(location=5) in vec4 aI1;    // x scale, y patch slot, z seed, w dist from patch centre (m)
uniform vec4 uState[48];           // per patch slot: x awake 0..1, y chime age s (99 = none), z breath phase
uniform float uKind;               // 0 flower · 1 culm · 2 cairn
uniform float uBellX;              // the bell's axis (mesh x)
out vec3 vP; flat out vec3 vN; out vec4 vCol; out vec2 vUv; flat out float vAwake; flat out float vChime;
void main() {
  vec4 st = uState[int(aI1.y + 0.5)];
  float awake = st.x, seed = aI1.z, t = uTime.x, w = aUv.y * aUv.y;
  vec3 p = aPos, n = aNrm;
  if (uKind < 0.5) {
    if (aUv.x > 0.0) { vec2 r = p.xz - vec2(uBellX, 0.0); p.xz += r * mix(-0.42, 0.75, awake) * aUv.x; p.y += awake * aUv.x * 0.016; }   // the five lobes fold open
    float sway = sin(t * (1.3 + seed * 0.6) + seed * 6.2831 + dot(aI0.xz, vec2(0.21, 0.17))) * 0.5 + 0.5;
    p.xz += uWind.xy * w * (0.05 + 0.07 * sway) * (0.35 + uWind.z); p.y -= w * 0.012 * sway;
  } else if (uKind < 1.5) p.xz += uWind.xy * w * (0.12 + 0.08 * sin(t * 0.9 + seed * 5.0)) * (0.4 + uWind.z);
  float c = cos(aI0.w), sn = sin(aI0.w);
  vec4 wp = vec4(aI0.xyz + vec3(c * p.x + sn * p.z, p.y, -sn * p.x + c * p.z) * aI1.x, 1.0);
  vP = wp.xyz; vN = vec3(c * n.x + sn * n.z, n.y, -sn * n.x + c * n.z); vCol = aCol; vUv = aUv; vAwake = awake;
  float ca = st.y - aI1.w / 7.0;                                        // the chime runs outward from the middle at 7 m/s
  vChime = uKind > 0.5 ? st.z : ca > 0.0 ? exp(-ca * ca * 22.0) : 0.0;
  gl_Position = uPassViewProj * wp;
}`;
const LIT_FS = `
#include <lighting>
#include <fog>
in vec3 vP; flat in vec3 vN; in vec4 vCol; in vec2 vUv; flat in float vAwake; flat in float vChime;
uniform float uKind;
out vec4 oColor;
void main() {
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), alb = vCol.rgb, em = vec3(0.0);
  vec3 lit = LIT_COL, sleep = SLEEP_COL;
  if (uKind < 0.5) {
    float bell = step(0.001, vUv.x);
    alb = mix(alb, mix(sleep, vCol.rgb, vAwake) * (gl_FrontFacing ? 1.0 : 0.86), bell); alb = mix(alb, vec3(0.93, 0.92, 0.88), vChime * 0.8);
    em = alb * bell * vAwake * wbNight() * 0.35;
  } else if (uKind < 1.5) {
    float seg = floor(vUv.y * 12.0), k = max(exp(-pow(seg - fract(vChime) * 15.0 + 1.5, 2.0) * 0.6) * 0.9, vAwake) * vUv.x;   // the printed joints light up one after the other
    alb = mix(alb, lit, k); em = lit * k * wbNight() * 0.5;
  } else { alb = mix(alb, lit, vUv.x * max(vAwake, 0.25)); em = lit * vUv.x * vAwake * wbNight() * 0.6; }
  oColor = vec4(wbFog(wbShade(alb, N, vP, vCol.a, em), vP), 1.0);
}`;
const lin = (c) => WB.colour.lin(c), LEAF = WB.colour.LEAF, MADE = WB.colour.MADE;
const newM = () => ({ pos: [], nrm: [], col: [], uv: [], idx: [] });
const done = (M, uv) => { const n = M.pos.length / 3, u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = uv(M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2], i); u[i * 2] = q[0]; u[i * 2 + 1] = q[1]; } return { pos: new Float32Array(M.pos), nrm: new Float32Array(M.nrm), col: new Float32Array(M.col), uv: u, idx: new Uint32Array(M.idx), bounds: { min: [-1, 0, -1], max: [1, 7, 1] } }; };
const BELLX = 0.115;
function flowerMesh() {   // a creased stem that hooks over, two leaves, a bell of five folded gores
  const M = newM(), out = PK.sheet(M), stem = lin(LEAF.cedar.l), H = 0.42, P = []; for (let i = 0; i <= 4; i++) { const a = i / 4 * 1.9 * 0.82; P.push([0.12 * (1 - Math.cos(a)), H * Math.sin(a) / Math.sin(1.9 * 0.82), 0]); }
  PK.prism(out, P, 0.009, 0.006, 3, stem); for (const s of [1, -1]) PK.leaf(out, [0, 0.01, 0], [0.09 * s, 0.17, 0.04], [0, 0, 1], 0.045, 0.5, lin(LEAF.shrub.m));
  const nStem = M.pos.length / 3, top = P[4], y1 = top[1] + 0.004, y0 = top[1] - 0.078, a = lin(WB.colour.STAGE.bell), b = lin(WB.colour.STAGE.pale);
  for (let i = 0; i < 5; i++) { const g = (k) => k / 10 * TAU, p = (an, r, y) => [BELLX + Math.cos(an) * r, y, Math.sin(an) * r], T = [BELLX, y1, 0], A = p(g(i * 2), 0.03, y1 - 0.02), B = p(g(i * 2 + 2), 0.03, y1 - 0.02), D = p(g(i * 2), 0.036, y0 + 0.012), E = p(g(i * 2 + 1), 0.05, y0), G = p(g(i * 2 + 2), 0.036, y0 + 0.012), c = (q, k) => [q[0] * k, q[1] * k, q[2] * k, 1];
    out(T, B, A, c(a, 0.9), c(a, 0.9), c(a, 0.9)); out(A, B, E, c(a, 1), c(a, 1), c(b, 1)); out(A, E, D, c(a, 0.86), c(b, 0.95), c(b, 0.95)); out(B, G, E, c(a, 0.92), c(b, 1), c(b, 1)); }
  return done(M, (x, y, z, i) => [i < nStem ? 0 : Math.max(0.001, (y1 - y) / (y1 - y0)), Math.max(0, Math.min(1, y / H))]);
}
function culmMesh() {     // twelve folded joints, five sides; a few leaves near the top
  const M = newM(), out = PK.sheet(M), H = 6.6, N = 12, c = lin(LEAF.culm.m), d = lin(LEAF.culm.d);
  for (let i = 0; i < N; i++) { const y = i / N * H, h = H / N; PK.prism(out, [[0, y, 0], [0, y + h * 0.08, 0]], 0.105, 0.1, 5, d, { twist: 0 }); PK.prism(out, [[0, y + h * 0.08, 0], [0, y + h, 0]], 0.088, 0.082, 5, c); }
  const n0 = M.pos.length / 3; for (let i = 0; i < 9; i++) { const a = i * 2.4, y = H * (0.74 + 0.028 * i), l = 0.6 + 0.12 * (i % 3); PK.leaf(out, [0, y, 0], [Math.cos(a) * l, -0.14, Math.sin(a) * l], [0, 1, 0], 0.15, 0.5, lin(i & 1 ? LEAF.bamboo.m : LEAF.bamboo.l)); }
  return done(M, (x, y, z, i) => { const f = (y / H * N) % 1; return [i < n0 && f > 0.1 && f < 0.98 ? 1 : 0, y / H]; });
}
function cairnMesh() {    // five folded stones, one bright chip on top
  const M = newM(), out = PK.sheet(M), S = [[0.42, 0.17], [0.34, 0.15], [0.27, 0.13], [0.2, 0.11], [0.13, 0.09]], pal = [MADE.stone, MADE.stoneD, WB.colour.REGIONS[0].k]; let y = 0, top = 0;
  S.forEach(([r, h], i) => { if (i === 4) top = M.pos.length / 3; PK.ball(out, [(i % 2 - 0.5) * 0.05, y + h * 0.9, (i % 3 - 1) * 0.035], [r, h, r * 0.9], [lin(pal[i % 3]), lin(pal[(i + 1) % 3]), lin(pal[(i + 2) % 3])], { spike: 1.02, spin: i * 1.3, tip: 0.1 }); y += h * 1.6; });
  return done(M, (x, yy, z, i) => [i >= top ? 1 : 0, 0]);
}

// ================================================================== state
const MAXF = 4096, MAXM = 64, SLOTS = 48;
let g = null, P = {}, mesh = {}, inst = {};
const fD = new Float32Array(MAXF * 8), cD = new Float32Array(MAXM * 8), kD = new Float32Array(MAXM * 8), uState = new Float32Array(SLOTS * 4);
let nf = 0, nc = 0, nk = 0, nr = 0, pulse = 0, down = 0;
const pc = new WeakMap();
function patchInfo(pa) {
  let c = pc.get(pa); if (c) return c;
  const rnd = MA.rng(MA.hashStr(pa.id) ^ 0x5bd1), base = surfY(pa.pos.x, pa.pos.z, pa.pos.y), flowers = [];
  if (pa.kind !== 'wisp') {
    const n = Math.min(240, Math.round((pa.n || 12) * 6)), r = pa.r || 8;
    for (let i = 0; i < n; i++) {   // drifts: clumps along a few soft lines
      const cl = Math.floor(rnd() * 5), ca = cl * 1.257 + rnd() * 0.4, cr = r * (0.25 + 0.6 * ((cl * 0.37) % 1)), a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.35, x = pa.pos.x + Math.cos(ca) * cr + Math.cos(a) * d, z = pa.pos.z + Math.sin(ca) * cr + Math.sin(a) * d, y = surfY(x, z, base + 4);
      if (Math.abs(y - base) > 3) continue; flowers.push(x, y - 0.04, z, rnd() * TAU, 1.9 + rnd() * 1.1, rnd(), Math.hypot(x - pa.pos.x, z - pa.pos.z));
    }
  }
  const mark = { x: pa.pos.x, y: base, z: pa.pos.z }; if (pa.kind !== 'wisp') { mark.x += (pa.r || 8) * 0.15; mark.y = surfY(mark.x, mark.z, base + 3); }
  c = { flowers, mark, awake: 0, chime: 99, wisp: [] }; pc.set(pa, c); return c;
}
function surfY(x, z, y) { const s = W.surface(x, z, y + 30); return s && Math.abs(s.y - y) < 40 ? s.y : y; }
// her trail (for the wisps): a point every 0.6 m, 96 deep
const TR = 96, trX = new Float32Array(TR), trY = new Float32Array(TR), trZ = new Float32Array(TR); let trHead = 0, trN = 0;
function trail(p) { const h = trHead; if (trN === 0 || Math.hypot(p.x - trX[h], p.y - trY[h], p.z - trZ[h]) > 0.6) { trHead = (trHead + 1) % TR; trX[trHead] = p.x; trY[trHead] = p.y; trZ[trHead] = p.z; if (trN < TR) trN++; } }
const tp = { x: 0, y: 0, z: 0 };
function behind(d, Q) {   // the point d metres back along her trail
  let acc = 0, ax = Q.x, ay = Q.y, az = Q.z;
  for (let i = 0; i < trN; i++) { const k = (trHead - i + TR) % TR, bx = trX[k], by = trY[k], bz = trZ[k], l = Math.hypot(bx - ax, by - ay, bz - az); if (acc + l >= d && l > 1e-4) { const f = (d - acc) / l; tp.x = ax + (bx - ax) * f; tp.y = ay + (by - ay) * f; tp.z = az + (bz - az) * f; return tp; } acc += l; ax = bx; ay = by; az = bz; }
  tp.x = ax; tp.y = ay; tp.z = az; return tp;
}
const courseFlash = new Map(), ringHit = new WeakMap(), rowKeys = new WeakMap();   // course id → time it was completed · course → time each ring was flown · row → its lamps' ids
let fightK = 0;                 // [orch] 7a: 0 exploring … 1 in a duel (eased): the 风径 rings are inert in a duel and fold away
const keysOf = (row) => { let k = rowKeys.get(row); if (!k) { k = row.pts.map((_, i) => row.id + '.' + i); rowKeys.set(row, k); } return k; };
const hitsOf = (co) => { let h = ringHit.get(co); if (!h || h.length !== co.pts.length) { h = new Float32Array(co.pts.length).fill(-99); ringHit.set(co, h); } return h; };
const nrm = { x: 0, y: 0, z: 0 }, nrm2 = { x: 0, y: 0, z: 0 }, fa = { x: 0, y: 0, z: 0 }, fb = { x: 0, y: 0, z: 0 };
function ringFrame(n) { const ux = Math.abs(n.y) > 0.95 ? 1 : 0, uy = ux ? 0 : 1; let ax = uy * n.z, ay = -ux * n.z, az = ux * n.y - uy * n.x; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; fa.x = ax; fa.y = ay; fa.z = az; fb.x = n.y * az - n.z * ay; fb.y = n.z * ax - n.x * az; fb.z = n.x * ay - n.y * ax; }

// ================================================================== events
function handleEvents(frame) {
  const ev = frame.events, s = frame.sim, t = frame.time;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]; if (typeof e !== 'string') continue;
    if (e.startsWith('patch:')) { const pa = W.get('patch', e.slice(6)); if (pa) { const c = patchInfo(pa); c.chime = 0; FP.confetti(c.mark.x, c.mark.y + 0.8, c.mark.z, 30, 7, 0, 0.7, 0, 0.8, 0.1, 1.6, C('bell'), PALE, WAY); } }
    else if (e.startsWith('ring:')) { const k = e.lastIndexOf(':'), co = W.get('course', e.slice(5, k)), ri = +e.slice(k + 1); if (co && co.pts[ri]) { hitsOf(co)[ri] = t; ringPass(co, ri, s, t); } }
    else if (e.startsWith('course:')) { courseFlash.set(e.slice(7), t); if (s && s.p) { const p = s.p.pos; FP.rosette(p.x + FF.up[0] * 1.8, p.y + FF.up[1] * 1.8, p.z + FF.up[2] * 1.8, 0.8, 1.4, WAYD, WAY); FP.confetti(p.x, p.y + 1, p.z, 70, 15, 0, 0.5, 0, 1, 0.12, 2, WAY, WAYD, WIND); } }
    else if (e.startsWith('deliver:')) { const pa = W.get('patch', e.slice(8)); if (pa && pa.to) FP.confetti(pa.to.x, pa.to.y, pa.to.z, 34, 8, 0, 0.5, 0, 1, 0.11, 1.6, BUG, BUGD, WAY); }
    else if (e.startsWith('lit:') && s) { const nm = e.slice(4), dot = nm.lastIndexOf('.'), row = W.get('row', nm.slice(0, dot)), q = row && row.pts[+nm.slice(dot + 1)]; if (q) { const y = q.y === undefined ? 0 : q.y; FP.popAt(q.x, y + 0.2, q.z, 1.1, 0.3, WAY); FP.confetti(q.x, y + 0.2, q.z, 12, 5, 0, 0.6, 0, 1, 0.08, 1.2, WAY, WAYD, WHITE); } }
  }
}
/** Flown through: the hoop snaps shut, its petals burst open and tumble on with her; on the beat bigger. */
function ringPass(co, i, s, t) {
  const q = co.pts[i], p = s && s.p, B = s && s.beat && s.beat.on ? s.beat : null, big = B ? (B.pulse || 0) > 0.55 : (i % 4 === 3); WB.verbs.ringNormal(co, i, nrm);
  const vx = p ? p.vel.x : nrm.x * 20, vy = p ? p.vel.y : 0, vz = p ? p.vel.z : nrm.z * 20;
  if (WB.fxMoments && p) { WB.fxMoments.passed(co, i, nrm, s, big); if (big) { const l = Math.hypot(vx, vy, vz) || 1; FP.wreathBurst(p.pos.x + vx / l * 1.5, p.pos.y + vy / l * 1.5, p.pos.z + vz / l * 1.5, vx / l, vy / l, vz / l, 2.3, WAY, WAYD, vx * 0.98, vy * 0.98, vz * 0.98, false); } return; } // [arts] 8r the tissue tears, its scraps fly on with her; on the beat a wreath opens round her
  FP.snap(q.x, q.y, q.z, nrm.x, nrm.y, nrm.z, co.r, WAYD, WAY); FP.wreathBurst(q.x, q.y, q.z, nrm.x, nrm.y, nrm.z, co.r * 0.9, WAY, WAYD, vx * 0.95, vy * 0.95, vz * 0.95, big);
  if (p) { const l = Math.hypot(vx, vy, vz) || 1; for (let k = 0; k < 2 + (big ? 1 : 0); k++) FP.popAt(p.pos.x + vx / l * (1.2 + k * 0.9), p.pos.y + vy / l * (1.2 + k * 0.9), p.pos.z + vz / l * (1.2 + k * 0.9), (big ? 1.7 : 1.25) - k * 0.3, 0.34, k & 1 ? WAYD : WAY, k * 0.06); }
}
/** Strips of paper drawn through a ring the way to fly it, let out behind. */
function drawnThrough(co, k, n, amount, t) {
  const p = co.pts[k], R = co.r; WB.verbs.ringNormal(co, k, nrm2); ringFrame(nrm2);
  for (let j = 0; j < n; j++) {
    const h = (j * 0.6180339 + k * 0.37) % 1, u = (t * (0.32 + 0.14 * h) + h * 3.7) % 1, z = (u * 2 - 1) * 2.4 * R, zn = u * 2 - 1, a = j * TAU / n + h + u * 1.5, rf = R * (0.62 + 0.7 * zn * zn), ca = Math.cos(a), sa = Math.sin(a);
    const x = p.x + (fa.x * ca + fb.x * sa) * rf + nrm2.x * z, y = p.y + (fa.y * ca + fb.y * sa) * rf + nrm2.y * z, zz = p.z + (fa.z * ca + fb.z * sa) * rf + nrm2.z * z, d = Math.hypot(x - FF.eye[0], y - FF.eye[1], zz - FF.eye[2]), s = R * 0.42 * Math.sin(Math.PI * u) * smooth(4, 11, d) * amount; if (s < 0.05) continue;
    const r1 = 1.4 * zn; let dx = nrm2.x + (fa.x * ca + fb.x * sa) * r1 * 0.5, dy = nrm2.y + (fa.y * ca + fb.y * sa) * r1 * 0.5, dz = nrm2.z + (fa.z * ca + fb.z * sa) * r1 * 0.5; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    FP.along(dx, dy, dz, FF.eye[0] - x, FF.eye[1] - y, FF.eye[2] - zz); FP.put(ID.dash, x, y, zz, s, j & 1 ? WHITE : WAY, j & 1 ? PALE : WAYD, 0, 0.4, 0, Math.max(1, d * FF.px * 11 / Math.max(s, 0.1)));
  }
}
/** A file of paper darts from the next ring to the one after it. */
function leadOn(co, k, t) {
  const a = co.pts[k], b = co.pts[k + 1], R = co.r; WB.verbs.ringNormal(co, k, nrm2); const n0x = nrm2.x, n0y = nrm2.y, n0z = nrm2.z; WB.verbs.ringNormal(co, k + 1, nrm2);
  const x0 = a.x + n0x * R * 0.4, y0 = a.y + n0y * R * 0.4, z0 = a.z + n0z * R * 0.4, x2 = b.x - nrm2.x * R * 0.4, y2 = b.y - nrm2.y * R * 0.4, z2 = b.z - nrm2.z * R * 0.4, len = Math.hypot(x2 - x0, y2 - y0, z2 - z0), cx = (x0 + x2) / 2 + (n0x - nrm2.x) * len * 0.12, cy = (y0 + y2) / 2 + (n0y - nrm2.y) * len * 0.12, cz = (z0 + z2) / 2 + (n0z - nrm2.z) * len * 0.12, N = Math.min(9, Math.max(4, Math.round(len / 9)));
  for (let i = 0; i < N; i++) { const u = (i / N + t * 9 / Math.max(len, 9)) % 1, v = 1 - u, x = v * v * x0 + 2 * v * u * cx + u * u * x2, y = v * v * y0 + 2 * v * u * cy + u * u * y2, z = v * v * z0 + 2 * v * u * cz + u * u * z2, dx = (cx - x0) * v + (x2 - cx) * u, dy = (cy - y0) * v + (y2 - cy) * u, dz = (cz - z0) * v + (z2 - cz) * u, l = Math.hypot(dx, dy, dz) || 1, d = Math.hypot(x - FF.eye[0], y - FF.eye[1], z - FF.eye[2]);
    FP.along(dx / l, dy / l, dz / l, 0, 1, 0); FP.spinY(0.6 * Math.sin(t * 2.4 + i * 1.9)); FP.put(ID.shard, x, y + 0.25 * Math.sin(t * 2 + i), z, Math.max(0.36, d * FF.px * 3) * Math.min(1, u * 8, v * 8) * smooth(3, 9, d), i & 1 ? WAY : WHITE, i & 1 ? WAYD : WAY, 0.12, 0.5); }
}

// ================================================================== per frame
function update(frame) {
  const t0 = performance.now(), s = frame.sim, q = frame.q, dt = frame.dt, t = frame.time, E = frame.V.camera.eye; nf = nc = nk = nr = 0; FP.begin(frame);
  const Bt = s && s.beat && s.beat.on ? s.beat : null; pulse = Bt ? Bt.pulse || 0 : 0; down = Bt ? Bt.down || 0 : 0;
  handleEvents(frame); const Q = s && s.p ? s.p.pos : null; if (Q) trail(Q);
  const lit = s && s.lit, low = q.name === 'low', viewR = low ? 220 : 380, dens = low ? 0.5 : q.name === 'med' ? 0.8 : 1;
  // ---- patches
  let slot = 0, lights = 0;
  for (let i = 0; i < W.patches.length; i++) {
    const pa = W.patches[i], c = patchInfo(pa), m = c.mark, d = Math.hypot(m.x - E[0], m.z - E[2]), on = !!(lit && lit.has(pa.id)), wisp = pa.kind === 'wisp', lead = !!(s && s.wisps && s.wisps.from === pa.id);
    c.awake += ((on ? 1 : 0) - c.awake) * Math.min(1, dt * (on ? 1.4 : 4)); c.chime += dt;
    const seen = d <= viewR + (pa.r || 8) && frame.cullSphere(m.x, m.y + 2, m.z, (pa.r || 8) + 7) && slot < SLOTS;
    if (wisp) { wisps(pa, c, s, Q, dt, t, seen); const w0 = c.wisp[0]; if (w0 && lights < 4 && (lead || (seen && d < 160))) { frame.addLight(w0.x, w0.y, w0.z, 0.9, 0.8, 0.35, 7); lights++; } }
    if (!seen) continue;
    const so = slot * 4; uState[so] = c.awake; uState[so + 1] = c.chime; uState[so + 2] = t * 0.22 + i * 0.37;
    const Fl = c.flowers, keep = dens * (d < 90 ? 1 : d < 180 ? 0.6 : 0.35);
    for (let k = 0, j = 0; k < Fl.length && nf < MAXF; k += 7, j++) { if (((j * 0.6180339) % 1) > keep) continue; const o = nf * 8; fD[o] = Fl[k]; fD[o + 1] = Fl[k + 1]; fD[o + 2] = Fl[k + 2]; fD[o + 3] = Fl[k + 3]; fD[o + 4] = Fl[k + 4]; fD[o + 5] = slot; fD[o + 6] = Fl[k + 5]; fD[o + 7] = Fl[k + 6]; nf++; }
    const bam = pa.mark === 'bamboo', arr = bam ? cD : kD, n = bam ? nc : nk;
    if (n < MAXM) { const o = n * 8; arr[o] = m.x; arr[o + 1] = m.y - 0.05; arr[o + 2] = m.z; arr[o + 3] = MA.hashStr(pa.id) % 628 / 100; arr[o + 4] = bam ? 1 : 1.9; arr[o + 5] = slot; arr[o + 6] = 0.3; arr[o + 7] = 0; if (bam) nc++; else nk++; }
    if (c.awake > 0.05 && lights < 4 && d < 200) { const k = c.awake; frame.addLight(m.x, m.y + (bam ? 3 : 1.4), m.z, 1.0 * k, 0.85 * k, 1.1 * k, bam ? 14 : 12); lights++; }
    if (!wisp && c.awake > 0.05 && d < 120) for (let k = 0; k < 6; k++) { const u = (t * 0.14 + k * 0.6180339) % 1, a = k * 2.4 + t * 0.05, rr = (pa.r || 8) * 0.8 * Math.sqrt((k * 0.37) % 1), x = m.x + Math.cos(a) * rr, y = m.y + 0.6 + u * 3.2, z = m.z + Math.sin(a) * rr; FP.tumble(k, t * 2 + k); FP.put(ID.bitpetal, x, y, z, 0.075 * Math.sin(u * Math.PI) * c.awake, C('bell'), PALE, 0.3, 0.7); }
    slot++;
  }
  // ---- 风径 rings. [orch] 7a: in a duel the verbs sleep: the rings fold away within half a second
  fightK += ((s && s.phase !== 'explore' || frame.ui && frame.ui.photo ? 1 : 0) - fightK) * (s && s.phase === 'win' ? 1 : 0.1); // [arts] 8r nor do they stand in an ending or a photograph
  if (fightK < 0.002) fightK = 0;
  let nt = 0;
  for (let i = 0; i < W.courses.length && fightK < 0.98; i++) {
    const co = W.courses[i], run = s && s.course && s.course.id === co.id ? s.course : null, flown = !!(lit && lit.has(co.id)), ft = courseFlash.has(co.id) ? t - courseFlash.get(co.id) : 99, flash = ft < 1.2 ? Math.exp(-ft * 2.6) : 0, hits = hitsOf(co);
    for (let k = 0; k < co.pts.length; k++) {
      const p = co.pts[k], dx = p.x - E[0], dy = p.y - E[1], dz = p.z - E[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > 900 * 900 || !frame.cullSphere(p.x, p.y, p.z, co.r * 3.2)) continue;
      let since = t - hits[k]; WB.verbs.ringNormal(co, k, nrm); if (WB.fxMoments && nt < 9 && d2 < 190 * 190) { nt++; since = WB.fxMoments.hoop(co, k, nrm, since, Math.sqrt(d2), 1 - fightK, s, !!run && k < run.i); } // [arts] 8r the sheet of tissue in the hoop: whole, drawn toward her, torn, whole again
      if ((run && k < run.i) || since < 1.6) continue;   // flown this run: its petals are folded away until the run ends
      const next = run ? k === run.i : k === 0, ahead = run ? k - run.i : k, d = Math.sqrt(d2), open = (1 - fightK) * smooth(1.6, 2.2, since) * (1 + 0.25 * flash);
      const face = flown && !run ? PALE : WAY, back = flown && !run ? C('bell') : WAYD; nr++;
      FP.wreath(p.x, p.y, p.z, nrm.x, nrm.y, nrm.z, co.r * (next ? 1 + 0.03 * Math.sin(t * 4) : 0.96), face, back, (next ? 0.85 : 0.22) * t * (k & 1 ? -1 : 1) + k, open, !next && !flown, (next ? 0.25 : 0.19) * (0.7 + 0.3 * smooth(2.5, 7, co.r)), 0.5, next ? pulse : 0);
      if (ahead >= 0 && ahead <= 1 && d < 220) drawnThrough(co, k, low ? 4 : ahead ? 5 : 8, (ahead ? 0.7 : 1) * (1 - fightK), t);
      if (next && d < 300) { const L = (1 + 0.3 * pulse) * (1 - fightK) * FF.night; if (L > 0.05) frame.addLight(p.x, p.y, p.z, 1.2 * L, 0.8 * L, 0.35 * L, co.r * 2.4); if (k + 1 < co.pts.length && d < 170 && fightK < 0.5) leadOn(co, k, t); }
    }
  }
  // ---- a lit lamp → the next unlit one of its row, when she is within 40 m
  if (Q && lit) { let threads = 0;
    for (let i = 0; i < W.rows.length && threads < 4; i++) { const row = W.rows[i]; if (lit.has(row.id)) continue; const keys = keysOf(row);
      for (let k = 0; k < row.pts.length && threads < 4; k++) { if (!lit.has(keys[k])) continue;
        for (let jj = 0; jj < 2; jj++) { const j = jj ? k - 1 : k + 1, b = row.pts[j]; if (!b || lit.has(keys[j])) continue; const a = row.pts[k], ay = a.y === undefined ? 0 : a.y, by = b.y === undefined ? 0 : b.y; if (Math.hypot(a.x - Q.x, ay - Q.y, a.z - Q.z) > 40) continue; thread(a.x, ay + 0.2, a.z, b.x, by + 0.2, b.z, t); threads++; } } } }
  inst.f.update(fD, nf); inst.c.update(cD, nc); inst.k.update(kD, nk); cost.ms = cost.ms * 0.95 + (performance.now() - t0) * 0.05;
}
/** A line of little pennants between two lamps, one dart running along it. */
function thread(ax, ay, az, bx, by, bz, t) {
  const len = Math.hypot(bx - ax, by - ay, bz - az), n = Math.min(24, Math.max(8, Math.round(len / 0.9))), dx = (bx - ax) / len, dz = (bz - az) / len; let px = ax, py = ay, pz = az;
  for (let i = 1; i <= n; i++) { const u = i / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u - Math.sin(u * Math.PI) * 0.6, z = az + (bz - az) * u; FP.rib(px, py, pz, 0.016, x, y, z, 0.016, 0, 0, 0, 0, 0, 0, 0, 1, WHITE, WHITE, 0.4, 0);
    if (i < n) { FP.along(0.12 * Math.sin(t * 3 + i), -1, 0.12 * Math.cos(t * 2.6 + i), -dz, 0, dx); FP.put(ID.wflag, x, y, z, 0.3, i & 1 ? WAY : WAYD, WHITE, 0.2 * Math.sin(t * 4 + i * 1.3), 0.6); } px = x; py = y; pz = z; }
  const u = (t * 0.45) % 1, x = ax + (bx - ax) * u, y = ay + (by - ay) * u - Math.sin(u * Math.PI) * 0.6 + 0.12, z = az + (bz - az) * u; FP.along(dx, 0, dz, 0, 1, 0); FP.put(ID.shard, x, y, z, 0.2 * Math.min(1, u * 8, (1 - u) * 8), WIND, WINDD, 0.1, 0.8);
}
/** Lamp-bugs of one patch: idle round the mark (curious when she is near), strung out behind her once taken, settled at `to` once delivered. */
function wisps(pa, c, s, Q, dt, t, visible) {
  const n = Math.min(24, pa.n || 9), W0 = c.wisp, follow = !!(s && s.wisps && s.wisps.from === pa.id), done1 = !!(s && s.lit && s.lit.has(pa.id)); while (W0.length < n) W0.push({ x: c.mark.x, y: c.mark.y + 1.5, z: c.mark.z });
  const near = Q && !follow ? Math.hypot(Q.x - c.mark.x, Q.y - c.mark.y, Q.z - c.mark.z) : 1e9, curious = near < 16 ? 1 - near / 16 : 0;
  for (let i = 0; i < n; i++) {
    const w = W0[i], ph = i * 2.399 + pa.pos.x * 0.01; let tx, ty, tz, rate;
    if (follow && Q) { const b = behind(2.6 + i * 1.5, Q), sw = 0.7 + i * 0.12; tx = b.x + Math.sin(t * 1.3 + ph) * sw; ty = b.y + 0.4 + Math.sin(t * 1.9 + ph * 1.3) * sw * 0.7; tz = b.z + Math.cos(t * 1.1 + ph) * sw; rate = 4.5 - i * 0.12; }
    else { const at = done1 && pa.to ? pa.to : null, cx = at ? at.x : c.mark.x, cy = at ? at.y : c.mark.y + 1.6, cz = at ? at.z : c.mark.z, r = 1.6 + (i % 4) * 0.7, a = t * (0.25 + (i % 3) * 0.08) + ph, dart = Math.pow(Math.max(0, Math.sin(t * 0.7 + ph * 3.1)), 12) * 1.6;
      tx = cx + Math.cos(a) * (r + dart); ty = cy + Math.sin(t * 0.9 + ph) * 0.8 + (i % 5) * 0.35 + dart * 0.5; tz = cz + Math.sin(a) * (r + dart); rate = 1.6 + dart; if (curious > 0 && Q) { const k = curious * (0.35 + 0.25 * Math.sin(t * 1.7 + ph)); tx += (Q.x - tx) * k; ty += (Q.y + 0.5 - ty) * k; tz += (Q.z - tz) * k; } }
    const k = Math.min(1, dt * rate); w.x += (tx - w.x) * k; w.y += (ty - w.y) * k; w.z += (tz - w.z) * k; if (!visible && !follow) continue;
    const d = Math.hypot(w.x - FF.eye[0], w.y - FF.eye[1], w.z - FF.eye[2]); if (d > 320) continue;
    FP.faceEye(w.x, w.y, w.z, 0.35 * Math.sin(t * 1.7 + ph)); FP.spinY(0.4 * Math.sin(t * 2.3 + ph)); FP.put(ID.firefly, w.x, w.y, w.z, Math.max(0.17 + 0.03 * (i % 3), d * FF.px * 3) * (1 + 0.12 * pulse) * smooth(1, 3, d), BUG, i & 1 ? BUGD : WHITE, 0.55 * Math.sin(t * 24 + ph), 1);
  }
}

// ================================================================== module
const cost = { ms: 0, draws: 0, tris: 0 }, ST_TWO = { cull: 'none' }, ST_BACK = { cull: 'back' };
V.addModule({
  name: 'verbs', slot: 'verbs', order: 46,
  init(gg) {
    g = gg; P.lit = g.program('verbs.lit', LIT_VS, LIT_FS.replace('LIT_COL', WB.colour.glsl(WB.colour.STAGE.b_firefly)).replace('SLEEP_COL', WB.colour.glsl(WB.colour.STAGE.shade)));
    const L4 = [{ loc: 4, size: 4 }, { loc: 5, size: 4 }]; inst.f = g.instances(L4, MAXF); inst.c = g.instances(L4.map((a) => ({ ...a })), MAXM); inst.k = g.instances(L4.map((a) => ({ ...a })), MAXM);
    mesh.f = g.mesh(flowerMesh(), { instances: inst.f }); mesh.c = g.mesh(culmMesh(), { instances: inst.c }); mesh.k = g.mesh(cairnMesh(), { instances: inst.k }); FP.init(g); trN = 0;
  },
  update,
  opaque() {
    const d0 = g.counters.draws, t0 = g.counters.tris; if (nf + nc + nk) { P.lit.use(); P.lit.set('uState', uState); P.lit.set('uBellX', BELLX); g.state(ST_TWO); if (nf) { P.lit.set('uKind', 0); mesh.f.draw(nf); } if (nc) { P.lit.set('uKind', 1); mesh.c.draw(nc); } if (nk) { P.lit.set('uKind', 2); mesh.k.draw(nk); } g.state(ST_BACK); }
    cost.draws = g.counters.draws - d0; cost.tris = g.counters.tris - t0;
  },
  transparent(pass) { FP.flush(pass.frame); },
  dispose() { for (const k in mesh) mesh[k].dispose(); for (const k in inst) inst[k].dispose(); },
});
WB.verbsView = { stats: () => ({ draws: cost.draws, tris: cost.tris, cpuMs: +cost.ms.toFixed(3), flowers: nf, marks: nc + nk, rings: nr }) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
