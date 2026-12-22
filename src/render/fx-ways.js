/* fx — the ways made visible (owner: stage, round 8a: paper). WB.fxWays, driven by the fx module: update(frame) from fx.update.
   Data and events: docs/api/world.md §drafts §lanes §gates, docs/api/sim.md (ways). Reads the world and the sim defensively.
     updrafts   W.drafts → a spiral of rising paper strips with pinwheels riding up it; close by, small pieces climb past the eye
     鹊桥       lane kind 'arc' → folded magpies in three papers, each at its own angle, size and wing phase, in a swaying band;
                near ones one by one, far ones fewer and larger; before it opens a few circle each end; bridge:magpie → they
                stream in from both ends; on the beat of a duel a crest of wing-beats runs along the arch
     月阶       lane kind 'stair' → white cards, folded shut like a book until she comes near: they fold out flat under her foot
     织风       s.weave recording → a thin thread back to the bell she left; weave:a:b → a shuttle runs the new lane
     barrier    s.barrier 0..1 → a net of cut strips with a blossom on every knot, on the world's wall near her
     gates      a ring of the keeper's own paper round the trigger, larger as she nears; gate.wait makes it jump
   Everything is a cut-out or a strip of WB.fxPaper (no draw of its own). No per-frame allocation. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const MA = WB.math, FP = WB.fxPaper, F = FP.F, ID = FP.ID, C = FP.col, smooth = FP.smooth, TAU = Math.PI * 2;
const MH = new Float32Array(512); for (let i = 0; i < 512; i++) MH[i] = MA.hash3(i, 11, 3, 77);
const WHITE = C('white'), WIND = C('wind'), WINDD = C('windD'), PALE = C('pale'), BELL = C('bell'), WAY = C('way'), WAYD = C('wayD'), CARD = C('card'), CARDD = C('cardD');
const MAGA = [C('mag0'), C('mag1'), C('mag2')], MAGB = [C('mag0D'), C('mag1D'), C('mag2D')], WHEEL = [[WAY, WAYD], [WHITE, WIND], [BELL, WHITE], [WAYD, WHITE], [WIND, WAY]];

let bird = null, steps = null, magpieT = -1, stairT = -1, weaveFx = null, weaveT = -1, items = 0;   // built from the lanes when first seen; view time of bridge:magpie / moonstair (−1 none, −2 long open)
const dK = new Float32Array(64), gateK = new Float32Array(32), LP = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1 };
function laneOf(kind) { const L = WB.world.lanes || []; for (let i = 0; i < L.length; i++) if (L[i].kind === kind) return L[i]; return null; }
function live(s, lane) { const S = WB.sim; if (!s || !lane) return false; if (S && typeof S.laneLive === 'function') { try { return !!S.laneLive(s, lane); } catch (e) { /* fall through */ } } return !!(lane.need && s.lit && s.lit.has(lane.need)); }

// ================================================================== updrafts
function drafts(frame, s, t, dt, low) {
  const D = WB.world.drafts; if (!D || !D.length) return; const p = s && s.p, E = F.eye;
  for (let i = 0; i < D.length && i < 64; i++) {
    const d = D[i], P = d.pos, r = d.r || 22, h = d.h || 140, v = d.v || 12, on = p && p.draft === d.id ? 1 : 0; dK[i] += (on - dK[i]) * Math.min(1, dt * 2.5);
    const cy = P.y + h * 0.5, dist = Math.hypot(P.x - E[0], cy - E[1], P.z - E[2]); if (dist > 1500 || !frame.cullSphere(P.x, cy, P.z, h * 0.55 + r)) continue;
    const k = dK[i], sp = MH[i * 7 & 511] < 0.5 ? -1 : 1, ns = low ? 5 : dist > 700 ? 6 : Math.min(11, 6 + Math.round(h / 60)), px = dist * F.px;
    for (let m = 0; m < ns; m++) {                   // the strips: pieces of a spiral, each on its own radius, tapering at both ends
      const h0 = MH[(m * 5 + i * 31) & 511], h1 = MH[(m * 7 + i * 13 + 1) & 511], life = h / (v * (0.8 + 0.5 * h1)), u = (t / life + (m + h0 * 0.6) / ns) % 1, rr = r * (0.42 + 0.46 * h1), arc = 1.9 + 0.9 * h0, climb = 18 + 14 * h1, a0 = h0 * TAU + sp * u * TAU * 1.5, fade = smooth(0, 0.08, u) * smooth(1, 0.86, u), hw = Math.max(1.0 + 0.6 * h0, px * 3) * fade * (1 + 0.3 * k), N = low ? 6 : 10;
      let ax = 0, ay = 0, az = 0, aw = 0, sx0 = 0, sz0 = 0;
      for (let j = 0; j <= N; j++) { const q = j / N, a = a0 + sp * arc * q, ca = Math.cos(a), sa = Math.sin(a), x = P.x + ca * rr, y = P.y + u * h + climb * (q - 0.5), z = P.z + sa * rr, de = Math.hypot(x - E[0], y - E[1], z - E[2]), w = Math.min(hw, de * 0.019) * Math.sin(Math.PI * (0.06 + 0.88 * q)) * smooth(3, 10, de); if (j) { FP.rib(ax, ay, az, aw, x, y, z, w, sx0 * 0.4, 1, sz0 * 0.4, 0, ca * 0.4, 1, sa * 0.4, 1, m % 3 === 1 ? WAY : WIND, m % 3 === 1 ? WAYD : m % 3 ? WINDD : WHITE, 0.35, 0); items++; } ax = x; ay = y; az = z; aw = w; sx0 = ca; sz0 = sa; }
    }
    const nw = low || dist > 600 ? 4 : 9;
    for (let m = 0; m < nw; m++) {                   // pinwheels riding up
      const h0 = MH[(m * 11 + i * 17 + 2) & 511], h1 = MH[(m * 3 + i * 23 + 5) & 511], u = (t * v * (0.6 + 0.3 * h1) / h + h0) % 1, a = h1 * TAU + sp * t * 0.5 + u * 5 * sp, rr = r * (0.2 + 0.55 * h0), x = P.x + Math.cos(a) * rr, y = P.y + u * h, z = P.z + Math.sin(a) * rr, de = Math.hypot(x - E[0], y - E[1], z - E[2]), q = WHEEL[(m + i) % 5];
      FP.faceEye(x, y, z, 0); FP.spinY(0.5 * Math.sin(t + m)); FP.spinX(0.3); FP.spinZ(t * (5 + 3 * h1) * sp); FP.put(ID.pinwheel, x, y, z, Math.min(Math.max(1.5 + 0.8 * h0, Math.min(de * F.px * 9, r * 0.22)), de * 0.06) * smooth(0, 0.1, u) * smooth(1, 0.85, u), q[0], q[1], 0, 0.4); items++;
    }
    if (Math.hypot(P.x - E[0], P.z - E[2]) < r + 90) {   // close by: slips and petals climb past the eye (world-fixed, wrapping in ±28 m of its height)
      const y0 = Math.max(P.y, E[1] - 28), y1 = Math.min(P.y + h, E[1] + 28), span = y1 - y0;
      if (span > 4) for (let m = 0; m < (low ? 14 : 34); m++) { const h0 = MH[(m * 9 + i * 7 + 3) & 511], h1 = MH[(m * 5 + i * 11 + 4) & 511], h2 = MH[(m * 13 + i * 3 + 6) & 511], y = y0 + (((h0 * 97 + t * v * (0.6 + 0.6 * h1) - y0) % span) + span) % span, a = h2 * TAU + sp * (y * 0.05 + t * 0.15), rr = r * (0.1 + 0.85 * Math.sqrt(h1)), x = P.x + Math.cos(a) * rr, z = P.z + Math.sin(a) * rr, de = Math.hypot(x - E[0], y - E[1], z - E[2]);
        FP.tumble(h0 * 6, t * (2 + 3 * h1) + m); FP.put(m % 4 === 0 ? ID.curl : m & 1 ? ID.bitpetal : ID.slip, x, y, z, Math.min(0.2 + 0.12 * h2, de * 0.03) * smooth(1, 4, de) * smooth(y0, y0 + 4, y) * smooth(y1, y1 - 4, y), m % 3 ? WIND : WAY, WHITE, 0.3, 0.4); items++; }
    }
  }
}

// ================================================================== 鹊桥
const PER = [0.7, 1.35, 1.9, 2.1], BF = 12, BLK = 48;
/** Birds strewn in a swaying band (dense along its middle), sorted along the arch: x y z · direction · back · size · phase · u */
function buildBirds(lane, q) {
  const W = WB.world, len = lane.length || 2400, N = Math.round(len * PER[q] / BLK) * BLK, a = new Float32Array(N * BF), nb = N / BLK, blk = new Float32Array(nb * 4), H = (i, k) => MH[(i * k + (i >> 9) * 7 + k * 3) & 511];
  for (let i = 0; i < N; i++) {
    const h0 = H(i, 3), h1 = H(i, 7), h2 = H(i, 11), h3 = H(i, 13), h4 = H(i, 17), h5 = H(i, 5), u = Math.min(1, (i + h0 * 1.8) / N), m = u * len; W.lanePoint(lane, u, LP); let sx = LP.tz, sz = -LP.tx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
    const ac = (h1 + h2 - 1) * 6 + 1.5 * Math.sin(m / 37) + 0.8 * Math.sin(m / 16 + 1), o = i * BF, yaw = Math.atan2(LP.tx, LP.tz) + (h3 < 0.16 ? Math.PI : 0) + (h4 - 0.5) * 1.9, pt = (h5 - 0.42) * 0.8, ro = (h2 - 0.5) * 1.1, cp = Math.cos(pt), dx = Math.sin(yaw) * cp, dy = Math.sin(pt), dz = Math.cos(yaw) * cp;
    a[o] = LP.x + sx * ac; a[o + 1] = LP.y - 2.9 - 0.06 * ac * ac - h3 * h3 * 2.6 + 0.5 * Math.sin(m / 23); a[o + 2] = LP.z + sz * ac; a[o + 3] = dx; a[o + 4] = dy; a[o + 5] = dz; a[o + 6] = Math.cos(yaw) * Math.sin(ro); a[o + 7] = Math.cos(ro); a[o + 8] = -Math.sin(yaw) * Math.sin(ro); a[o + 9] = 1.05 + 0.85 * h4 * h4 + 0.25 * h1; a[o + 10] = h5; a[o + 11] = u;
  }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let b = 0; b < nb; b++) { const o = (b * BLK + (BLK >> 1)) * BF; for (let k = 0; k < 3; k++) { blk[b * 4 + k] = a[o + k]; lo[k] = Math.min(lo[k], a[o + k]); hi[k] = Math.max(hi[k], a[o + k]); } blk[b * 4 + 3] = b; }
  return { lane, q, len, N, nb, a, blk, cx: (lo[0] + hi[0]) / 2, cy: (lo[1] + hi[1]) / 2, cz: (lo[2] + hi[2]) / 2, rad: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 20 };
}
function oneBird(x, y, z, dx, dy, dz, ux, uy, uz, size, ph, t, flap, c) { FP.along(dx, dy, dz, ux, uy, uz); FP.put(ID.magpie, x, y, z, size, MAGA[c], MAGB[c], 0.12 + (0.5 + 0.25 * flap) * Math.sin(t * (5 + 3.5 * ((ph * 5) % 1)) * Math.min(1 + flap * 0.4, 1.8) + ph * 40), 0.3, 0, ph < 0.5 ? 1 : -1); items++; }
function magpie(frame, s, t) {
  const lane = laneOf('arc'), E = F.eye, q = frame.q.index; if (!lane) return; if (!bird || bird.lane !== lane || bird.q !== q) bird = buildBirds(lane, q);
  const open = live(s, lane), ends = lane.ends || []; if (open && magpieT < 0) magpieT = -2;
  for (let e = 0; e < ends.length && e < 2; e++) {   // a few circle each end
    const en = ends[e]; if (Math.hypot(en.x - E[0], en.y + 15 - E[1], en.z - E[2]) > 900 || !frame.cullSphere(en.x, en.y + 18, en.z, 34)) continue;
    for (let i = 0; i < 12; i++) { const h = MH[(e * 37 + i * 3) & 511], h2 = MH[(e * 41 + i * 5 + 7) & 511], dir = h2 < 0.5 ? -1 : 1, R = 9 + h2 * 16, a = t * (0.26 + 0.12 * h) * dir + i * 2.1, x = en.x + Math.cos(a) * R, y = en.y + 9 + h * 17 + Math.sin(t * 0.7 + i) * 1.5, z = en.z + Math.sin(a) * R, d = Math.hypot(x - E[0], y - E[1], z - E[2]); oneBird(x, y, z, -Math.sin(a) * dir, 0.1 * Math.cos(t * 0.7 + i), Math.cos(a) * dir, -Math.cos(a) * 0.4, 1, -Math.sin(a) * 0.4, Math.max(0.85 + 0.4 * h, d * F.px * 5), h2, t, 0.4, i % 3); }
  }
  if (!open || Math.hypot(bird.cx - E[0], bird.cy - E[1], bird.cz - E[2]) - bird.rad > 3200 || !frame.cullSphere(bird.cx, bird.cy, bird.cz, bird.rad)) return;
  const since = magpieT === -2 ? 1e4 : t - magpieT, B = s.beat && s.beat.on && s.beat.len > 0 ? s.beat : null, amp = B ? 1 : 0.3, clock = B ? s.beat.t / B.len : t * 0.35, pp = s.p && s.p.pos, a = bird.a, near = q === 0 ? 34 : 58, cap = q === 0 ? 420 : q === 1 ? 900 : 1500; let n = 0;
  for (let b = 0; b < bird.nb && n < cap; b++) {
    const bx = bird.blk[b * 4] - E[0], by = bird.blk[b * 4 + 1] - E[1], bz = bird.blk[b * 4 + 2] - E[2], bd = Math.hypot(bx, by, bz); if (bx * F.fwd[0] + by * F.fwd[1] + bz * F.fwd[2] < -14 || bd > 2600) continue;
    const lv = Math.max(0, Math.log2(Math.max(1, bd / near))), L = Math.min(5, lv | 0), fr = L === 5 ? 0 : lv - L, st = 1 << L, grow = Math.pow(2, Math.min(lv, 5) * 0.58);   // far away fewer and larger: every second bird shrinks out as the next step comes near
    for (let i = b * BLK; i < (b + 1) * BLK && n < cap; i += st) {
      const o = i * BF, u = a[o + 11], ph = a[o + 10], odd = (i / st) & 1 ? 1 - smooth(0.35, 1, fr) : 1; if (odd < 0.05) continue; let k = 1; if (since < 9) { const tau = 0.3 + 3.2 * (1 - Math.abs(u - 0.5) * 2) + ph * 0.6; k = smooth(tau, tau + 1.6, since); if (k < 0.02) continue; }
      const f = ((clock - u * bird.len / 90) % 1 + 1) % 1, cw = Math.min(f, 1 - f) * 9, crest = Math.exp(-cw * cw) * amp; let x = a[o] + 0.18 * Math.sin(t * 0.9 + ph * 20) + 0.9 * Math.sin(t * 0.35 + u * bird.len / 60), y = a[o + 1] + crest * 0.7 + 0.12 * Math.sin(t * 1.3 + ph * 9) - (1 - k) * 60, z = a[o + 2] + 0.18 * Math.cos(t * 0.8 + ph * 17), flap = 0.25 + 1.6 * crest;
      if (pp && bd < 30) { const dx = x - pp.x, dz = z - pp.z, dip = Math.exp(-(dx * dx + dz * dz) / 7) * smooth(7, 1, Math.abs(y - pp.y)); y -= dip * 0.55; flap += dip * 2; }   // under a footstep they dip and recover
      oneBird(x, y, z, a[o + 3], a[o + 4], a[o + 5], a[o + 6], a[o + 7], a[o + 8], a[o + 9] * grow * odd * k, ph, t, flap, (i / st) % 3 | 0); n++;
    }
  }
}

// ================================================================== 月阶
function buildSteps(lane) {   // a card every 4.6 m, a landing every 14th
  const W = WB.world, N = Math.max(8, Math.min(160, Math.round((lane.length || 540) / 4.6))), a = new Float32Array(N * 8); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < N; i++) { const u = (i + 0.5) / N; W.lanePoint(lane, u, LP); const o = i * 8, yaw = Math.atan2(LP.tx, LP.tz) + (MH[(i * 7 + 2) & 511] - 0.5) * 0.12; a[o] = LP.x; a[o + 1] = LP.y - 1.0; a[o + 2] = LP.z; a[o + 3] = Math.sin(yaw); a[o + 4] = Math.cos(yaw); a[o + 5] = 2.3 + 0.55 * MH[(i * 5) & 511]; a[o + 6] = u; a[o + 7] = i % 14 === 7 ? 1 : 0; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[o + k]); hi[k] = Math.max(hi[k], a[o + k]); } }
  return { lane, N, a, cx: (lo[0] + hi[0]) / 2, cy: (lo[1] + hi[1]) / 2, cz: (lo[2] + hi[2]) / 2, rad: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 10 };
}
function stair(frame, s, t) {
  const lane = laneOf('stair'); if (!lane) return; if (!steps || steps.lane !== lane) steps = buildSteps(lane); if (!live(s, lane)) return; if (stairT < 0) stairT = -2;
  const E = F.eye; if (Math.hypot(steps.cx - E[0], steps.cy - E[1], steps.cz - E[2]) - steps.rad > 2600 || !frame.cullSphere(steps.cx, steps.cy, steps.cz, steps.rad)) return;
  const P = s.p && s.p.pos, a = steps.a, since = stairT === -2 ? 1e4 : t - stairT;
  for (let i = 0; i < steps.N; i++) {
    const o = i * 8, x = a[o], y = a[o + 1], z = a[o + 2], u = a[o + 6], on = since > 9 ? 1 : smooth(u * 5, u * 5 + 0.9, since); if (on < 0.03) continue; const de = Math.hypot(x - E[0], y - E[1], z - E[2]), dp = P ? Math.hypot(P.x - x, P.y - y, P.z - z) : 1e9; if (de > 1600 || (de > 500 && (i & 1))) continue;
    const k = 1 - smooth(13, 30, dp), e = k < 1 ? k + 0.16 * Math.sin(k * Math.PI) : 1, open = e * on, sway = (1 - k) * 0.12, hinge = (1 - open) * 1.05 + 0.02 * Math.sin(t * 2 + i), big = de > 500 ? 1.7 : 1;
    FP.along(a[o + 3], 0, a[o + 4], sway * Math.sin(t * 0.9 + i * 0.7), 1, sway * Math.cos(t * 0.8 + i)); FP.put(ID.card, x, y + (1 - k) * 0.25 * Math.sin(t * 1.1 + i * 0.6), z, 1.5 * on * (0.86 + 0.14 * k) * big, CARD, CARDD, hinge, 0.55, 0, a[o + 5] / 1.5); items++;
    if (a[o + 7] && de < 420) for (let m = 0; m < 6; m++) { const an = m / 6 * TAU + t * 0.25, X = x + Math.cos(an) * 4.4, Z = z + Math.sin(an) * 4.4, Y = y + 0.4 + 0.3 * Math.sin(t * 1.3 + m * 2); FP.faceEye(X, Y, Z, t * 0.6 + m); FP.put(ID.floret, X, Y, Z, 0.42 * on * smooth(1.5, 5, Math.hypot(X - E[0], Y - E[1], Z - E[2])), m & 1 ? PALE : CARD, m & 1 ? WAY : CARDD, 0.1, 0.6); items++; }
  }
}

// ================================================================== the thread of 织风 · the net at the edge of the world · the keepers' rings
function weave(s, t) {
  const w = s && s.weave, P = s && s.p && s.p.pos;
  if (w && w.from && w.n > 0 && P) { const n = w.n, step = Math.max(1, Math.ceil(n / 48)); let px = P.x, py = P.y + 0.4, pz = P.z, j = 0; for (let i = n - 1; i >= 0; i -= step) { const x = w.x[i], y = w.y[i], z = w.z[i]; FP.rib(px, py, pz, 0.028, x, y, z, 0.028, 0, 0, 0, 0, 0, 0, 0, 1, j & 1 ? WAYD : WAY, WHITE, 0.5, 0); items++; if (j % 6 === 3) { FP.faceEye(x, y, z, t + j); FP.put(ID.floret, x, y, z, 0.24, BELL, WAY, 0.2, 0.6); } px = x; py = y; pz = z; j++; if (i > 0 && i - step < 0) i = step; } }
  if (weaveFx && weaveT >= 0) { const a = t - weaveT; if (a > 3) { weaveFx = null; return; } WB.world.lanePoint(weaveFx, Math.min(1, a / 2.4), LP); const d = Math.hypot(LP.x - F.eye[0], LP.y - F.eye[1], LP.z - F.eye[2]); FP.alongEye(LP.tx, LP.ty, LP.tz, LP.x, LP.y, LP.z); FP.spinY(t * 6); FP.put(ID.shuttle, LP.x, LP.y, LP.z, Math.max(1.1, d * F.px * 9) * smooth(3, 2.4, a), C('b_shuttle'), C('b_shuttleD'), 0, 0.6); items++; if (F.dt > 0 && a < 2.4) FP.confetti(LP.x, LP.y, LP.z, 2, 4, 0, 0.3, 0, 1, 0.14, 1.3, WAY, BELL, WHITE); }
}
function barrier(s, t) {
  const W = WB.world, P = s && s.p && s.p.pos; if (!P) return; const R = W.RADIUS || 2600, near = smooth(R - 480, R - 70, Math.hypot(P.x, P.z)); if (near < 0.01) return;
  const I = near * (0.3 + 0.7 * (s.barrier !== undefined ? s.barrier : 0.3)), th = Math.atan2(P.z, P.x), at = (ss, dy, o) => { const an = th + ss / R; NP[o] = Math.cos(an) * R; NP[o + 1] = P.y + dy; NP[o + 2] = Math.sin(an) * R; };
  for (let f = 0; f < 2; f++) for (let j = -5; j <= 5; j++) {   // two families of strips lean across each other, held by blossoms where they cross
    const off = j * 26 + (f ? 1 : -1) * ((t * 1.5) % 26), sl = f ? 0.62 : -0.62;
    for (let k = 0; k < 8; k++) { const y0 = (k - 4) * 15, y1 = y0 + 15, s0 = off + sl * y0, s1 = off + sl * y1, w = (q, y) => 0.36 * I * Math.max(0, 1 - Math.hypot(q, y) / 92); at(s0, y0, 0); at(s1, y1, 3); const wa = w(s0, y0), wb = w(s1, y1); if (wa + wb < 0.02) continue; const d = Math.hypot(NP[0] - F.eye[0], NP[1] - F.eye[1], NP[2] - F.eye[2]), nk = smooth(5, 16, d); FP.rib(NP[0], NP[1], NP[2], wa * nk, NP[3], NP[4], NP[5], wb * nk, 0, 0, 0, 0, 0, 0, 0, 1, f ? BELL : PALE, WHITE, 0.6, 0); items++;
      if (!f && !(k & 1)) { FP.faceEye(NP[0], NP[1], NP[2], t * 0.4 + j); FP.put(ID.floret, NP[0], NP[1], NP[2], wa * 5 * nk, WHITE, BELL, 0.1, 0.7); } }
  }
}
const NP = new Float32Array(6), gateY = new Map();
function gates(frame, s, t, dt, low) {
  const W = WB.world, G = W.gates || [], S = WB.sim, E = F.eye; if (!S || typeof S.gateReady !== 'function') return;
  for (let i = 0; i < G.length && i < 32; i++) {
    const gt = G[i], a = gt.arena; if (!a) continue; gateK[i] = Math.max(0, gateK[i] - dt / 1.6); if ((s && s.won && s.won.has && s.won.has(gt.id)) || (s && s.phase !== 'explore')) continue; const d = Math.hypot(a.x - E[0], a.y - E[1], a.z - E[2]); if (d > 420) continue;
    let y = gateY.get(gt.id); if (y === undefined) { const gs = W.surface(a.x, a.z, a.y + 20), sy = gt.spawn ? gt.spawn.y : a.y; y = gs && gs.y > a.y - 50 ? gs.y + 1.8 : Math.min(a.y, sy) - 2; gateY.set(gt.id, y); }   // on the ground where there is one, else level with her
    const R = gt.trigger || 34; if (!frame.cullSphere(a.x, y, a.z, R + 6)) continue; const near = 1 - smooth(R * 0.8, R + 160, Math.hypot(a.x - E[0], a.z - E[2])), KP = WB.fxDuel.keep(gt.boss), A = KP.a, B = KP.b, id = KP.sign, n = low ? 16 : 26, jump = gateK[i] > 0 ? Math.sin(Math.PI * Math.min(1, (1 - gateK[i]) * 1.6)) : 0;
    for (let m = 0; m < n; m++) { const h0 = MH[(m * 7 + i * 3) & 511], an = (m + 0.4 * h0) / n * TAU + t * 0.035, x = a.x + Math.cos(an) * R, z = a.z + Math.sin(an) * R, yy = y + 0.5 * Math.sin(t * 0.9 + m * 1.7) + jump * (1.5 + 2.5 * h0), de = Math.hypot(x - E[0], yy - E[1], z - E[2]); FP.faceEye(x, yy, z, t * (0.5 + 0.4 * h0) * (m & 1 ? 1 : -1) + m + jump * 5); FP.spinY(0.5 * Math.sin(t * 1.2 + m)); FP.put(id, x, yy, z, Math.min(Math.max((0.24 + 0.3 * near) * (0.8 + 0.5 * h0), de * F.px * 3.2), de * 0.03) * (1 + 0.6 * jump) * smooth(1.5, 5, de), m & 1 ? B : A, m & 1 ? A : B, 0.2 * Math.sin(t * 3 + m), 0.55); items++; }
    if (near > 0.05) for (let m = 0; m < 8; m++) { const h0 = MH[(m * 11 + i * 5) & 511], u = (t / (7 + 5 * h0) + h0) % 1, an = MH[(m * 13 + i) & 511] * TAU + t * 0.04, x = a.x + Math.cos(an) * R, yy = y + u * 9, z = a.z + Math.sin(an) * R; FP.tumble(m, t * 2 + m); FP.put(ID.bitpetal, x, yy, z, 0.19 * Math.sin(Math.PI * u) * near, A, WHITE, 0.3, 0.5); items++; }
  }
}
function events(frame, s) {
  const ev = frame.events; if (!ev) return;
  for (let i = 0; i < ev.length; i++) { const e = ev[i]; if (typeof e !== 'string') continue;
    if (e === 'bridge:magpie') magpieT = frame.time; else if (e === 'moonstair') stairT = frame.time;
    else if (e.startsWith('weave:') && s && s.woven && s.woven.length) { const L = s.woven[s.woven.length - 1]; if (L && L.pts && L.pts.length > 1) { weaveFx = L; weaveT = frame.time; } }
    else if (e.startsWith('gate.wait:')) { const id = e.slice(10), G = WB.world.gates || []; for (let k = 0; k < G.length && k < 32; k++) if (G[k].id === id) gateK[k] = 1; } }
}
WB.fxWays = {
  init() { bird = steps = null; magpieT = stairT = weaveT = -1; weaveFx = null; dK.fill(0); gateK.fill(0); },
  update(frame) {
    items = 0; if (WB.fxWays.off) return; const s = frame.sim, t = frame.time, dt = Math.min(frame.dt, 0.05), low = frame.q.index === 0;   // off: dev switch (cost A/B)
    events(frame, s); drafts(frame, s, t, dt, low); if (!s) return; magpie(frame, s, t); stair(frame, s, t); weave(s, t); barrier(s, t); gates(frame, s, t, dt, low);
  },
  stats: () => ({ items }), dispose() { bird = steps = null; },
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
