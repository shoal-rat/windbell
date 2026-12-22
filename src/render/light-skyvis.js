/* WB.lightSky — the sky-visibility maps (owner: light), read by chunk `skyvis` (wbSkyVis, wbCrownKey, wbHorizonKey).
   One RGBA16F atlas 768×512 on global unit 9 (`uSkyVis`):
   · near map [0,512)² — 2 m texels (1024 m) round the camera, pushed ahead of the view: r crown/roof cover 0..1,
     g top·cover, b bottom·cover (world y, m), a solid·cover (roofs: no gaps). Fed from the flora slot's streamed tiles
     (WB.flora._rt: trees only, crown size from each kind's far spec) and W.props (shrine, pagoda, hut, tower roofs).
     Rebuilt on a back buffer over a few frames (≤ 2 ms each) when the window moves 64 m or the flora tiles change.
   · far map [512,768)×[0,256) — the whole world at 22 m: r terrain top (W.surface; cloud sea where no land), g sky
     openness at the surface (mean cos² of the horizon over 8 azimuths). Built once, a few rows per frame.
   Works on every tier (the only occlusion `low` gets). uRig[1] = origin x, z, 1/extent, valid (env.rigv[4..7]). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const NN = 512, FN = 256, AW = 768, AH = 512;
const params = { on: true, texel: 2, snap: 64, ahead: 260, aheadHigh: 380, msBudget: 2, rebuildEvery: 0.4 };
const FAR_R = 2816, FAR_T = 2 * FAR_R / FN;
// crown cover by kind (share of sky a crown blocks), and roofs
const DENSE = { cedar: 0.95, pine: 0.85, maple: 0.85, sakura: 0.8, bamboo: 0.9, birch: 0.6, ginkgo: 0.85, willow: 0.7, wisteria: 0.85 };
const ROOF = { shrine: [3.6, 5.5], pagoda: [5.5, 17], hut: [4.6, 4.6], tower: [5, 14] };

let g = null, tex = null, dummy = null;
const nearBuf = new Float32Array(NN * NN * 4), acc = new Float32Array(NN * NN * 4), wsum = new Float32Array(NN * NN), farBuf = new Float32Array(FN * FN * 4);
const farH = new Float32Array(FN * FN);
let farRow = 0, farDone = false, farOpenRow = 0, farUploaded = false;
const st = { valid: false, ox: 0, oz: 0, cx: NaN, cz: NaN, sig: -1, last: -1e9,
  job: null, trees: 0, roofs: 0, msBuild: 0, rebuilds: 0 };

function init(gg) {
  g = gg;
  tex = g.texture({ w: AW, h: AH, format: 'rgba16f', filter: 'linear', wrap: 'clamp' });
  dummy = g.texture({ w: 1, h: 1, format: 'rgba16f', filter: 'nearest', wrap: 'clamp', data: new Float32Array([0, 0, 0, 0]) });
  st.valid = false; st.cx = NaN; st.sig = -1; st.job = null;
  farRow = 0; farDone = false; farOpenRow = 0; farUploaded = false;
}
function texture() { return st.valid && tex ? tex : dummy; }

// ------------------------------------------------------------------ far map (static world)
function farStep(deadline) {
  const W = WB.world, cloud = (W && W.CLOUD_Y) || -54;
  while (!farDone && performance.now() < deadline) {
    if (farRow < FN) {
      const z = -FAR_R + (farRow + 0.5) * FAR_T;
      for (let i = 0; i < FN; i++) {
        const s = W && W.surface ? W.surface(-FAR_R + (i + 0.5) * FAR_T, z) : null;
        farH[farRow * FN + i] = s ? Math.max(s.y, cloud) : cloud;
      }
      farRow++;
    } else if (farOpenRow < FN) {
      const j = farOpenRow;
      for (let i = 0; i < FN; i++) {
        const h0 = farH[j * FN + i];
        let o = 0;
        for (let a = 0; a < 8; a++) {
          const dx = Math.cos(a * Math.PI / 4), dz = Math.sin(a * Math.PI / 4);
          let t = 0;
          for (let s = 1; s <= 16; s *= 2) {
            const ii = Math.round(i + dx * s), jj = Math.round(j + dz * s);
            if (ii < 0 || jj < 0 || ii >= FN || jj >= FN) break;
            const tn = (farH[jj * FN + ii] - h0) / (s * FAR_T);
            if (tn > t) t = tn;
          }
          o += 1 / (1 + t * t);                       // cos² of the horizon elevation
        }
        const k = (j * FN + i) * 4;
        farBuf[k] = h0; farBuf[k + 1] = o / 8; farBuf[k + 2] = 0; farBuf[k + 3] = 1;
      }
      farOpenRow++;
    } else farDone = true;
  }
  if (farDone && !farUploaded) { tex.upload(farBuf, NN, 0, FN, FN); farUploaded = true; }
}

// ------------------------------------------------------------------ near map
function splat(x, z, R, top, bot, cov, solid, ox, oz) {
  const T = params.texel, fx = (x - ox) / T - 0.5, fz = (z - oz) / T - 0.5, rt = R / T + 1;
  const i0 = Math.max(0, Math.floor(fx - rt)), i1 = Math.min(NN - 1, Math.ceil(fx + rt));
  const j0 = Math.max(0, Math.floor(fz - rt)), j1 = Math.min(NN - 1, Math.ceil(fz + rt));
  if (i0 > i1 || j0 > j1) return;
  const r0 = R / T * 0.55, r1 = R / T * 1.08 + 0.5;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const d = Math.hypot(i - fx, j - fz);
    if (d >= r1) continue;
    const u = d <= r0 ? 1 : 1 - (d - r0) / (r1 - r0), c = cov * u * u * (3 - 2 * u);
    const k = (j * NN + i) * 4;
    acc[k] = 1 - (1 - acc[k]) * (1 - c);              // union of covers
    acc[k + 1] += top * c; acc[k + 2] += bot * c; acc[k + 3] += solid * c; wsum[j * NN + i] += c;
  }
}
function startJob(cx, cz) {
  const E = NN * params.texel, ox = cx - E / 2, oz = cz - E / 2;
  acc.fill(0); wsum.fill(0);
  const list = [];
  const F = WB.flora, rt = F && F._rt;
  if (rt && rt.farr) for (const t of rt.farr) {
    if (!t || !t.ready || !t.groups || t.isl === undefined) continue;
    if (t.x0 > ox + E || t.x0 + 48 < ox || t.z0 > oz + E || t.z0 + 48 < oz) continue;
    for (const gr of t.groups) list.push(gr);
  }
  const roofs = [];
  const W = WB.world;
  if (W && W.islandsNear) {
    const isl = W.islandsNear(cx, cz, E * 0.75, []);
    for (const I of isl) { const P = W.props(I); for (const p of P) if (ROOF[p.kind] && p.x > ox && p.x < ox + E && p.z > oz && p.z < oz + E) roofs.push(p); }
  }
  st.job = { cx, cz, ox, oz, list, gi: 0, roofs, phase: 0, row: 0, trees: 0 };
}
function crownOf(kind) {
  const F = WB.flora, rt = F && F._rt, sp = F && F.specs && F.specs[kind];
  if (!sp || sp.cat !== 'tree') return null;
  const k = rt && rt.kinds && rt.kinds[kind], fs = k && k.farList && k.farList[0];
  if (fs && fs.rx) return { rx: fs.rx, top: fs.cy + fs.ry, bot: fs.cy - fs.ry, cov: DENSE[kind] || 0.8 };
  const c = sp.canopy || 2.4;
  return { rx: c, top: c * 2.6, bot: c * 1.0, cov: DENSE[kind] || 0.8 };
}
function jobStep(deadline) {
  const J = st.job;
  while (performance.now() < deadline) {
    if (J.phase === 0) {
      if (J.gi >= J.list.length) { J.phase = 1; continue; }
      const gr = J.list[J.gi++], cr = crownOf(gr.kind);
      if (!cr) continue;
      const a = gr.arr, w = gr.n ? Math.round(a.length / gr.n) : 8; // [orch] 8: x y z yaw scale … — as wide as the planting writes them (7 read across an array of 8 grew phantom crowns up to 60 m wide)
      for (let i = 0; i < gr.n; i++) {
        const o = i * w, s = a[o + 4];
        splat(a[o], a[o + 2], cr.rx * s, a[o + 1] + cr.top * s, a[o + 1] + cr.bot * s, cr.cov, 0, J.ox, J.oz);
      }
      J.trees += gr.n;
    } else if (J.phase === 1) {
      for (const p of J.roofs) { const R = ROOF[p.kind], s = p.s || 1; splat(p.x, p.z, R[0] * s, (p.y || 0) + R[1] * s, (p.y || 0) + R[1] * s * 0.6, 1, 1, J.ox, J.oz); }
      J.phase = 2;
    } else if (J.phase === 2) {      // resolve: cover, mean top/bottom × cover, solid share × cover
      const r1 = Math.min(NN, J.row + 64);
      for (let j = J.row; j < r1; j++) for (let i = 0; i < NN; i++) {
        const k = (j * NN + i) * 4, c = acc[k];
        if (c <= 0.002) { nearBuf[k] = 0; nearBuf[k + 1] = 0; nearBuf[k + 2] = 0; nearBuf[k + 3] = 0; continue; }
        const wtot = Math.max(wsum[j * NN + i], 1e-6), solid = Math.min(1, acc[k + 3] / wtot);
        nearBuf[k] = c; nearBuf[k + 1] = acc[k + 1] / wtot * c; nearBuf[k + 2] = acc[k + 2] / wtot * c; nearBuf[k + 3] = solid * c;
      }
      J.row = r1;
      if (J.row >= NN) J.phase = 3;
    } else {
      tex.upload(nearBuf, 0, 0, NN, NN);
      st.ox = J.ox; st.oz = J.oz; st.cx = J.cx; st.cz = J.cz; st.valid = true; st.trees = J.trees; st.roofs = J.roofs.length;
      st.rebuilds++; st.job = null;
      return;
    }
  }
}
/** Per frame (WB.view, after the modules' update): keep the maps current; fill env.rigv[4..7]. */
function update(frame) {
  if (!g || !tex) return;
  const t0 = performance.now(), deadline = t0 + params.msBudget;
  if (!farDone) { farStep(deadline + 2); frame.busy(1); }
  const e = frame.eye, f = frame.cam.fwd, fl = Math.hypot(f[0], f[2]) || 1;
  const W = WB.world, s = W && W.surface ? W.surface(e[0], e[2]) : null;
  const ahead = s && e[1] - s.y < 25 ? params.ahead : params.aheadHigh;
  const S = params.snap, cx = Math.round((e[0] + f[0] / fl * ahead) / S) * S, cz = Math.round((e[2] + f[2] / fl * ahead) / S) * S;
  // signature of the flora tiles that are ready (count + positions): new tiles → rebuild
  const rt = WB.flora && WB.flora._rt;
  let sig = 0;
  if (rt && rt.farr) for (const t of rt.farr) if (t && t.ready) sig = (sig + (t.x0 * 7 + t.z0 * 13 + (t.n || 0)) * 2654435761) % 4294967291;
  if (!st.job && (cx !== st.cx || cz !== st.cz || sig !== st.sig) && frame.time - st.last > params.rebuildEvery) {
    st.sig = sig; st.last = frame.time;
    startJob(cx, cz);
  }
  if (st.job) { jobStep(Math.max(deadline, performance.now() + 0.5)); if (st.job) frame.busy(1); }
  const r = frame.env.rigv;
  if (r) { r[4] = st.ox; r[5] = st.oz; r[6] = 1 / (NN * params.texel); r[7] = st.valid && farDone && params.on ? 1 : 0; }
  st.msBuild = st.msBuild * 0.9 + (performance.now() - t0) * 0.1;
}
function dispose() { if (tex) tex.dispose(); if (dummy) dummy.dispose(); tex = null; dummy = null; st.valid = false; }
WB.lightSky = { init, update, texture, dispose, params, stats: st, FAR_R };
})(typeof globalThis !== 'undefined' ? globalThis : this);
