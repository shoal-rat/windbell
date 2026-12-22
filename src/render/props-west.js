/* Prop kinds of 紫藤古桥 and 浮灯集 (owner town, round 8a: card models), registered through WB.props.register. All baked in
   world space per island unless noted; geometry is written into one accumulator per prop (WB.props.card.Acc).
   wisteria: westspan (cut-out rails, two-ink voussoir rings, vines) · westtrellis (posts, beams, laths; `tunnel` = hoops of
   strip) · westhall (the roofless hall: one torn sheet of wall, door frames, stumps) · westloom (织女's pavilion: lilac
   double roof, lit drum, gold threads, the loom and its cloth) · westlamppost (instanced, real light) · westrowlamp.
   lanterns: westhouse (the house family: cut windows with flaps, pasted beams, pleated roofs; tea house, tower, hanging
   house) · westlstring (lanterns on red thread across a lane) · westltree (灯树) · westlpole · westcovbridge (风雨桥) ·
   weststeps · westwall (pale stone card of a terrace riser, banners, vines, niches) · westpave (cream cut squares) ·
   westtea (tea tables and stools under the tree).
   Lanterns are emissive paper (MAT.lamp) with their own light ids; only the tea house, the lantern tree, the loom and two
   lamp posts make real lights, the rest of the town's light is drawn (WB.westGlow, end of the file). */
(function (root) {
'use strict';
const WB = root.WB, P = WB && WB.props, KIT = P && P.card;
if (!KIT) return;
const MAT = P.MAT, MA = WB.math, { C, Acc, RIM, rim, mixc, mulc, h2, MK, TAU, PK, ball, octa, umbrella, tassel, thread, LAMPS, lantern, pane, rail, stoneLamp, hip, gable, flower, FACE, fp, fquad, fbox, strip, wall, win, moonWin, noren, awning, poster, vine, plant, sign } = KIT;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const n2 = (x, z, s) => MA.noise2(x, z, s);
/** Fresh light id for a baked piece (never 1 or 2: baked batches retag those slots). */
function lightId(key) { let id = P._newLight(key); while (id > 0 && id < 3) id = P._newLight(key); return id; }
// town pieces go to per-sector buckets (one draw per sector, shadows in the first cascade only) instead of the island's
// baked batch (which would cast in every cascade); the island's `westflush` props hand them to WB.props._addBaked
const BUCKETS = new Map();
const NOSHADOW = { westlstring: 1, westltree: 1, westwall: 1, weststeps: 1, westlpole: 1, westpave: 1 };   // lanterns and riser faces cast nothing worth a pass
function bucket(p, ctx, A) {
  if (p.bucket === undefined) return A.out();
  const key = ctx.island.id; let B = BUCKETS.get(key); if (!B) BUCKETS.set(key, B = []);
  const i = p.bucket * 2 + (NOSHADOW[p.kind] ? 1 : 0);
  (B[i] || (B[i] = [])).push(A.outLod());
  return null;
}
P.register('westflush', {
  baked: true,
  build(p, mk, ctx) {
    const B = BUCKETS.get(ctx.island.id); if (!B) return null;
    const one = (i) => { const list = B[i]; if (list && list.length) P._addBaked(mergeLod(list), i % 2 ? -1 : p.shadow === undefined ? 0 : p.shadow, null); B[i] = null; };   // one bucket per flush prop: a merge per bake job
    if (p.only !== undefined) one(p.only); else B.forEach((l, i) => one(i));
    if (p.only === undefined || p.last) BUCKETS.delete(ctx.island.id);
    return null;
  },
});
/** Merge bucket pieces keeping their detail ranges: idx = [very far | far only | far and near | near only], mesh.lod = counts. */
function mergeLod(list) {
  let nv = 0; const tot = [0, 0, 0, 0];
  for (const m of list) { nv += m.pos.length / 3; for (let k = 0; k < 4; k++) tot[k] += m.lod[k]; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 4), uv = new Float32Array(nv * 2), idx = new Uint32Array(tot[0] + tot[1] + tot[2] + tot[3]);
  const o = [0, tot[0], tot[0] + tot[1], tot[0] + tot[1] + tot[2]];
  let v = 0;
  for (const m of list) {
    pos.set(m.pos, v * 3); nrm.set(m.nrm, v * 3); col.set(m.col, v * 4); uv.set(m.uv, v * 2);
    let s0 = 0; for (let k = 0; k < 4; k++) { for (let i = 0; i < m.lod[k]; i++) idx[o[k]++] = m.idx[s0 + i] + v; s0 += m.lod[k]; }
    v += m.pos.length / 3;
  }
  const m = MK().make(pos, nrm, col, uv, idx); m.lod = tot; return m;
}
const ground = (isl, x, z, dflt) => { const o = {}; WB.world.sample(isl, x, z, o); return o.m > 0 ? WB.fold.seat(isl, x, z, o.top) : dflt; };
/** Local → world (frame of A) for ground sampling. */
const toW = (A, x, z) => [A.ox + A.c * x + A.s * z, A.oz - A.s * x + A.c * z];

// ================================================================== 紫藤古桥
const WST = { a: mixc(C.white, C.lilac, 0.16), b: mixc(C.stone, C.lilac, 0.34), c: mixc(C.lilac, C.white, 0.25), d: C.lilacD };
// ------------------------------------------------------------------ westspan: one span of the bridge, card on card (baked)
P.register('westspan', {
  baked: true,
  build(p) {
    const S = WB.world.get('island', p.isl); if (!S || !S.span) return null;
    // local +x along the span: the frame maps +x → (cos y, −sin y), so yaw −rot gives (cos rot, sin rot) and local +z → (−sin rot, cos rot)
    const sp = S.span, A = Acc().frame(S.x, 0, S.z, -S.rot);
    const seed = p.seed || 1, Wd = sp.W, L = sp.L, deckAt = (x) => sp.deck - (sp.broken && x > 0 ? 0.5 * sstep(L - 4, L, x) : 0);
    const end = sp.broken ? L - 2.2 : L - 0.4, start = -L + 0.4;
    // rails: folded posts with a cut cap, open lattice between them; some gone near a break and here and there
    for (const sd of [-1, 1]) {
      const z = sd * (Wd - 0.22), n = Math.max(2, Math.round((end - start) / 2.3));
      for (let i = 0; i <= n; i++) {
        const x = start + (end - start) * i / n, gone = h2(i * 7 + (sd > 0 ? 3 : 0), seed, 11) < (sp.broken ? 0.06 + 0.5 * sstep(L - 9, L, x) : 0.04); if (gone) continue;
        const y0 = deckAt(x), hg = 1.12, lean = (h2(i, seed, 13) - 0.5) * 0.05;
        A.obox([x, y0 + hg / 2 - 0.1, z], [0.15, 0, 0], [lean, hg / 2, 0], [0, 0, 0.15], i & 1 ? WST.a : WST.b, 0.8);
        A.box(x, y0 + hg, z, 0.44, 0.1, 0.44, WST.c); octa(A, x, y0 + hg + 0.2, z, 0.15, 0.17, i & 1 ? C.lilacD : C.gold);
        if (i < n && h2(i * 5 + (sd > 0 ? 1 : 0), seed, 14) > (sp.broken ? 0.1 + 0.6 * sstep(L - 10, L, x) : 0.06)) {
          const ln = (end - start) / n, x0 = x + 0.16, x1 = x + ln - 0.16, y1 = deckAt(x + ln / 2);
          rail(A, [x0, y1 + 0.12, z], [x1, y1 + 0.12, z], 0.72, (i & 3) === 1 ? 7 : 6, 4, 0.36); A.box((x0 + x1) / 2, y1 + 0.88, z, ln - 0.2, 0.09, 0.2, WST.c);
        }
      }
      A.box((start + end) / 2, sp.deck - (sp.deck - S.y) - 0.14, sd * (Wd + 0.06), end - start + 0.6, 0.26, 0.16, WST.c);   // a pasted band along the face under the deck
    }
    // rings of cut wedges round every arch, two papers in turn, a gold key
    for (const Ar of sp.arches) {
      const soffit = (q) => S.y - 0.3 - Ar.rise * (1 - Math.sqrt(Math.max(0, 1 - q * q))), n = Math.max(9, Math.round(Math.PI * Ar.R / 1.15)) | 1;
      for (let i = 0; i < n; i++) {
        const a0 = Math.PI * (1 - i / n), a1 = Math.PI * (1 - (i + 1) / n), q0 = Math.cos(a0), q1 = Math.cos(a1), x0 = Ar.c + q0 * Ar.R, x1 = Ar.c + q1 * Ar.R;
        if (sp.broken && (x0 > L - 0.3 || x1 > L - 0.3) || x0 < -L + 0.2 || x1 > L - 0.2) continue;
        const y0 = soffit(q0), y1 = soffit(q1), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, tx = x1 - x0, ty = y1 - y0, tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl;   // outward from the opening (up, out)
        const key = i === Math.floor(n / 2), dep = key ? 1.05 : 0.8;
        for (const sd of [-1, 1]) A.obox([mx - nx * dep / 2, my - ny * dep / 2, sd * (Wd + 0.05)], [tx / 2 * 0.97, ty / 2 * 0.97, 0], [-nx * dep / 2, -ny * dep / 2, 0], [0, 0, 0.14], key ? C.gold : i & 1 ? WST.d : WST.a);
      }
    }
    // vines of cut leaves and blossom down the piers
    for (let i = 0; i <= sp.arches.length; i++) {
      const a = sp.arches[i - 1], b = sp.arches[i], x0 = a ? a.c + a.R : -L, x1 = b ? b.c - b.R : L, pc = (x0 + x1) / 2, pw = Math.max(1, (x1 - x0) / 2); if (sp.broken && x0 > L - 1) continue;
      for (const sd of [-1, 1]) { const F = { ox: 0, oz: sd * (Wd + 0.08), ux: sd, uz: 0, nx: 0, nz: sd, L }; for (let j = 0; j < 2; j++) vine(A, F, sd * (pc + (h2(j, pc, seed + 32) - 0.5) * pw * 1.5), sp.deck - 0.2, 3.5 + 5 * h2(j, pc, seed + 33), seed + j * 7 + i, C.lime, C.leafA, C.lilac); }
    }
    return A.out();
  },
});

// ------------------------------------------------------------------ westtrellis: posts, beams, laths (flat), or hoops of strip (tunnel)
P.register('westtrellis', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(0, 0, 0, 0), pts = p.pts, w = p.w || 4, h = p.h || 3, isl = ctx.island, post = C.white, wood = (i) => (i & 1 ? C.cedar : mixc(C.cedar, C.cream, 0.3));
    let idx = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
      const n = Math.max(1, Math.round(L / (p.tunnel ? 2.4 : 3.2)));
      for (let i = (k === 0 ? 0 : 1); i <= n; i++) {
        const t = i / n, cx = a.x + dx * t, cz = a.z + dz * t;
        const g = Math.min(ground(isl, cx + nx * w / 2, cz + nz * w / 2, p.y || 0), ground(isl, cx - nx * w / 2, cz - nz * w / 2, p.y || 0)), top = (p.tunnel ? g : ground(isl, cx, cz, g)) + h;
        if (p.tunnel) {                                     // a hoop: a half ellipse of folded strip, two feet in the deck
          const m = 8; let prev = null;
          for (let j = 0; j <= m; j++) { const a2 = Math.PI * j / m, ox = Math.cos(a2) * w / 2, oy = Math.sin(a2) * h, gy = ground(isl, cx + nx * ox, cz + nz * ox, g), q = [cx + nx * ox, Math.max(gy - 0.3, g + oy - (j === 0 || j === m ? 0.3 : 0)), cz + nz * ox]; if (prev) A.beam(prev, q, 0.2, 0.07, wood(idx + j)); prev = q; }
        } else {
          for (const sd of [-1, 1]) { const px = cx + nx * sd * w / 2, pz = cz + nz * sd * w / 2, gy = ground(isl, px, pz, g); A.tube([px, gy - 0.4, pz], [px, top, pz], 0.15, 0.13, 6, post, { col2: mixc(C.white, C.lilac, 0.4), ao: 0.8 }); A.box(px, gy + 0.12, pz, 0.5, 0.3, 0.5, WST.b); }
          A.beam([cx + nx * (w / 2 + 0.4), top + 0.05, cz + nz * (w / 2 + 0.4)], [cx - nx * (w / 2 + 0.4), top + 0.05, cz - nz * (w / 2 + 0.4)], 0.12, 0.24, wood(idx));
        }
        idx++;
      }
      const yA = ground(isl, a.x, a.z, 0) + h, yB = ground(isl, b.x, b.z, 0) + h;
      if (p.tunnel) { for (const f of [0.2, 0.5, 0.8]) { const a2 = Math.PI * f, ox = Math.cos(a2) * w / 2, oy = Math.sin(a2) * h; A.beam([a.x + nx * ox, ground(isl, a.x, a.z, 0) + oy, a.z + nz * ox], [b.x + nx * ox, ground(isl, b.x, b.z, 0) + oy, b.z + nz * ox], 0.12, 0.05, wood(k + 5)); } }
      else {
        for (const sd of [-1, 1]) A.beam([a.x + nx * sd * w / 2 - ux * 0.6, yA + 0.28, a.z + nz * sd * w / 2 - uz * 0.6], [b.x + nx * sd * w / 2 + ux * 0.6, yB + 0.28, b.z + nz * sd * w / 2 + uz * 0.6], 0.12, 0.26, wood(k + 9));
        const nj = Math.max(2, Math.round(L / 1.3)); for (let j = 0; j <= nj; j++) { const t = j / nj, x = a.x + dx * t, z = a.z + dz * t, y = yA + (yB - yA) * t + 0.45; A.beam([x + nx * (w / 2 + 0.2), y, z + nz * (w / 2 + 0.2)], [x - nx * (w / 2 + 0.2), y, z - nz * (w / 2 + 0.2)], 0.18, 0.05, wood(j + 13)); }
      }
    }
    return A.out();
  },
});

// ------------------------------------------------------------------ westhall: the roofless hall — one long sheet of stone card, torn along the top
P.register('westhall', {
  baked: true,
  build(p) {
    const A = Acc().frame(p.x, p.y, p.z, p.rot || 0), hw = (p.w || 11) / 2, hd = (p.d || 15) / 2, seed = p.seed || 3;
    const wallH = (s) => 4.2 + 1.6 * n2(s * 0.35, 0.5, seed) + 1.2 * n2(s * 1.3, 2.5, seed + 1), out = mixc(C.white, C.lilac, 0.2), inn = mixc(C.stone, C.lilac, 0.3), th = 0.32, rc = rim(out, 0.8);
    const runs = [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd], [-hw, hd, -hw, -hd]];
    let s0 = 0;
    for (let r = 0; r < 4; r++) {
      const [ax, az, bx, bz] = runs[r], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz, nz = -ux;   // outward of a run walked counter-clockwise seen from below
      const door = r === 0 || r === 2, n = Math.round(L / 1.1), H = []; for (let i = 0; i <= n; i++) { let q = Math.max(0.7, wallH(s0 + L * i / n)); if (h2(i, r, seed + 3) < 0.1) q *= 0.4; H.push(q); }
      const at = (d, y, t) => [ax + ux * d + nx * t, y, az + uz * d + nz * t], sheet = (d0, d1, y0, a1, b1) => {   // out face, in face, torn rim
        for (const sg of [1, -1]) { A.tag(MAT.stone); A.uFn = (x, y, z) => -1 - (100 + (x - ax) * ux + (z - az) * uz); const t = sg * th / 2, c = sg > 0 ? out : inn; if (sg > 0) A.quad(at(d1, y0, t), at(d0, y0, t), at(d0, a1, t), at(d1, b1, t), c, [0.8, 0.8, 1, 1]); else A.quad(at(d0, y0, t), at(d1, y0, t), at(d1, b1, t), at(d0, a1, t), c, [0.8, 0.8, 1, 1]); A.uFn = null; A.tag(MAT.card); }
        A.quadUp(at(d0, a1, th / 2), at(d1, b1, th / 2), at(d1, b1, -th / 2), at(d0, a1, -th / 2), rc); };
      for (let i = 0; i < n; i++) {
        const d0 = L * i / n, d1 = L * (i + 1) / n, mid = (d0 + d1) / 2 - L / 2, a1 = H[i], b1 = H[i + 1]; if (door && Math.abs(mid) < 1.9) continue;
        if (!door && Math.abs(Math.abs(mid) - 3.5) < 0.9 && Math.min(a1, b1) > 3.3) { sheet(d0, d1, -0.3, 1.3, 1.3); sheet(d0, d1, 3.0, a1, b1); A.quad2(at(d0, 3.0, th / 2), at(d0, 3.0, -th / 2), at(d1, 3.0, -th / 2), at(d1, 3.0, th / 2), rc, rc); } else sheet(d0, d1, -0.3, a1, b1);
      }
      s0 += L;
    }
    for (const sz of [-1, 1]) { for (const sx of [-1, 1]) A.box(sx * 2.15, 1.9, sz * hd, 0.5, 4.4, 0.7, C.lilacD, 0, 0.8); A.box(0, 4.35, sz * hd, 5.2, 0.5, 0.8, C.lilac); A.box(0, 4.68, sz * hd, 5.7, 0.14, 1.0, C.white); flower(A, [0, 4.35, sz * (hd + 0.42)], [0, 0, sz], 0.7, C.gold, 8); }
    for (const [cx, cz, hh] of [[-hw + 2.6, -hd + 3.5, 2.6], [hw - 2.6, -hd + 3.5, 1.1], [-hw + 2.6, hd - 3.5, 1.6], [hw - 2.6, hd - 3.5, 3.4]]) { A.box(cx, 0.05, cz, 1.0, 0.3, 1.0, WST.b); A.tube([cx, 0.2, cz], [cx + 0.05, hh, cz], 0.42, 0.38, 8, C.white, { col2: C.lilac, ao: 0.85 }); }
    for (let i = 0; i < 6; i++) { const x = (h2(i, 1, seed + 6) - 0.5) * hw * 1.8, z = (h2(i, 2, seed + 6) - 0.5) * hd * 1.8; if (Math.hypot(x, z) < 3.5 || Math.abs(x) < 1.6) continue; A.box(x, 0.25, z, 1.0, 0.5, 0.7, i & 1 ? out : WST.c, h2(i, 3, seed + 6) * TAU, 0.8); }
    for (let r = 0; r < 4; r += 1) { const [ax, az, bx, bz] = runs[r], L = Math.hypot(bx - ax, bz - az), F = { ox: ax, oz: az, ux: -(bx - ax) / L, uz: -(bz - az) / L, nx: (bz - az) / L, nz: -(bx - ax) / L }; for (const f of [0.14, 0.86]) vine(A, { ox: F.ox + F.nx * th / 2, oz: F.oz + F.nz * th / 2, ux: F.ux, uz: F.uz, nx: F.nx, nz: F.nz }, -L * f, 3.4, 2.8, seed + r * 3 + f, C.lime, C.leafA, C.lilac); }
    return A.out();
  },
});

// ------------------------------------------------------------------ westloom: 织女's pavilion (open front, loom at her side, lamp): lilac card and gold thread
P.register('westloom', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(p.x, p.y, p.z, p.rot || 0), hx = 2.7, hz = 2.4, H = 3.1, gold = C.gold, lil = C.lilac, lilD = C.lilacD, wht = mixc(C.white, C.lilac, 0.1);
    A.tag(MAT.print, 0, 7); A.box(0, 0.0, 0, hx * 2 + 1.6, 0.05, hz * 2 + 1.6, mixc(C.white, C.lilac, 0.3)); A.tag(MAT.card);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * hx, z = sz * hz; A.box(x, 0.12, z, 0.62, 0.3, 0.62, C.white, 0, 0.8); A.tube([x, 0.25, z], [x, H + 0.4, z], 0.15, 0.13, 8, wht, { col2: lil }); for (const y of [0.42, H - 0.35]) A.tube([x, y, z], [x, y + 0.16, z], 0.18, 0.18, 8, gold, { both: true }); }
    // open rails at the back and the sides, a cut frieze hung under the beams on all four sides
    rail(A, [-hx + 0.15, 0.12, -hz], [hx - 0.15, 0.12, -hz], 0.72, 6, 4, 0.36); for (const sx of [-1, 1]) rail(A, [sx * hx, 0.12, -hz + 0.15], [sx * hx, 0.12, hz * 0.2], 0.72, 6, 4, 0.36);
    A.box(0, 0.88, -hz, hx * 2, 0.08, 0.16, lilD); for (const sx of [-1, 1]) A.box(sx * hx, 0.88, -hz * 0.4, 0.16, 0.08, hz * 1.2, lilD);
    for (const sz of [-1, 1]) { rail(A, [-hx + 0.15, H - 0.28, sz * hz], [hx - 0.15, H - 0.28, sz * hz], 0.5, 7, 4, 0.3); A.box(0, H + 0.34, sz * hz, hx * 2 + 0.7, 0.3, 0.16, lilD); }
    for (const sx of [-1, 1]) { rail(A, [sx * hx, H - 0.28, -hz + 0.15], [sx * hx, H - 0.28, hz - 0.15], 0.5, 7, 4, 0.3); A.box(sx * hx, H + 0.34, 0, 0.16, 0.3, hz * 2 + 0.7, lilD); }
    // double roof: a wide lilac skirt, a drum of lit windows, a small roof, a folded gold ball
    hip(A, 0, H + 0.5, 0, hx * 2, hz * 2, 1.2, 0.95, 1.75, 0.3, lil, { soffit: wht });
    { const F = FACE(1.15, 1.0), y0 = H + 1.75, y1 = H + 2.5; for (const f of ['front', 'back', 'left', 'right']) { const q = F[f]; wall(A, q, -q.L, q.L, y0, y1, wht, [-q.L + 0.16, q.L - 0.16, y0 + 0.1, y1 - 0.06]); win(A, q, [-q.L + 0.16, q.L - 0.16, y0 + 0.1, y1 - 0.06], { lid: 1, lit: 1.1, pat: 3, trim: 4, wall: wht, cell: 0.28 }); } }
    const yT = hip(A, 0, H + 2.5, 0, 2.3, 2.0, 0.85, 0.75, 1.5, 0.12, mixc(lil, lilD, 0.35), { soffit: wht, pitch: 0.56 });
    A.tube([0, yT, 0], [0, yT + 0.35, 0], 0.16, 0.08, 6, gold); ball(A, 0, yT + 0.62, 0, 0.3, [gold, C.lampGold, C.goldD], 0.3); octa(A, 0, yT + 1.05, 0, 0.09, 0.24, gold);
    // gold threads with cut stars and beads round the back and the sides
    for (let i = 0; i < 16; i++) { const u = (i + 0.5) / 16, side = u < 0.3 ? 0 : u < 0.7 ? 1 : 2, t = side === 0 ? u / 0.3 : side === 1 ? (u - 0.3) / 0.4 : (u - 0.7) / 0.3, x = side === 0 ? -hx - 0.85 : side === 1 ? -hx + 2 * hx * t : hx + 0.85, z = side === 1 ? -hz - 0.85 : side === 0 ? hz * 0.7 - 1.7 * hz * t : -hz + 1.7 * hz * t, l = 0.7 + 1.1 * h2(i, 3, 41), yy = H + 0.55;
      A.tag(MAT.thread, 0, 0, 0, yy); thread(A, [x, yy, z], [x, yy - l, z], 0.016, gold); octa(A, x, yy - l * 0.45, z, 0.05, 0.07, i % 2 ? gold : C.lampRose); A.tag(MAT.cloth, 0, 0, 0, yy); PK.cut(A.sheet(true), i % 3 ? PK.shape.star(5, 0.45) : PK.shape.sakura(), PK.place([x, yy - l - 0.14, z], [0, 1, 0], [side === 1 ? 0 : 1, 0, side === 1 ? 1 : 0], 0.3), i % 2 ? gold : C.lampCream, { edge: 0.2 }); A.tag(MAT.card); }
    // the loom at her right side, turned to face across: two uprights, beams, a warp of gold threads, the cloth growing under it
    const lx = 1.55, lz = -0.2;
    for (const sz of [-0.8, 0.8]) { A.box(lx, 0.85, lz + sz, 0.12, 1.7, 0.2, C.cedar); A.box(lx - 0.25, 0.3, lz + sz, 0.7, 0.1, 0.14, C.timber); }
    A.tube([lx, 1.64, lz - 0.95], [lx, 1.64, lz + 0.95], 0.09, 0.09, 6, C.timber, { both: true }); A.tube([lx - 0.5, 0.55, lz - 0.95], [lx - 0.5, 0.55, lz + 0.95], 0.08, 0.08, 6, C.timber, { both: true });
    for (let i = 0; i < 13; i++) { const z = lz - 0.66 + i * 0.11; thread(A, [lx - 0.02, 1.62, z], [lx - 0.48, 0.6, z], 0.014, i % 3 ? gold : C.white); }
    const cloth = [C.white, C.lilac, C.lampRose, C.gold, C.lilacD, C.white];
    for (let i = 0; i < 6; i++) { const z0 = lz - 0.66 + i * 0.22, z1 = z0 + 0.22, q = (t) => [lx - 0.5 + (0.02 - 0.5) * 0 + 0.24 * t - 0.02, 0.6 + 0.52 * t]; A.quad2([q(0)[0], q(0)[1], z0], [q(0)[0], q(0)[1], z1], [q(1)[0], q(1)[1], z1], [q(1)[0], q(1)[1], z0], cloth[i], mulc(cloth[i], 0.9)); }
    // the finished cloth: a long accordion of cloud silk that runs off the breast beam, over the floor and out of the pavilion
    { const P0 = [[lx - 0.54, 0.6], [lx - 0.74, 0.32], [lx - 0.95, 0.08]], n = 14; let a = null; for (let i = 0; i <= n + 2; i++) { const q = i < 3 ? [P0[i][0], P0[i][1], lz] : [lx - 0.95 - 0.9 * sstep(0, n, i - 2), 0.07 + (i & 1 ? 0.13 : 0), lz + (i - 2) * 0.33], w = 0.62; const dirz = i < 3 ? 0 : 1, l = dirz ? [q[0] - w, q[1], q[2]] : [q[0], q[1], q[2] - w], r = dirz ? [q[0] + w, q[1], q[2]] : [q[0], q[1], q[2] + w]; if (a) { const c = mixc(C.white, i & 1 ? C.lilac : C.lampRose, 0.35); A.quad2(a[0], a[1], r, l, c, c); } a = [l, r]; } }
    // the lamp: one round lantern under the roof, toward the back (her light, a real one)
    ctx.lamp(p.x - Math.sin(p.rot) * 0.8, p.y + H - 0.2, p.z - Math.cos(p.rot) * 0.8, 8, 'paper');
    lantern(A, 0, H - 0.3, -0.8, 0.34, 0.6, 0, C.lampGold, 1, H + 0.5);
    for (const sx of [-1, 1]) lantern(A, sx * (hx + 0.75), H - 0.05, hz + 0.7, 0.24, 0.44, 4, C.lampLilac, 1, H + 0.75);
    return A.out();
  },
});

// ------------------------------------------------------------------ westlamppost: a tall lamp post (instanced, real light) · westrowlamp: a small one on the parapet, lit by its row flag
P.register('westlamppost', { build() { const A = Acc(); stoneLamp(A, 0, 0, 0, 3.5, 0.62, { col: C.white, col2: C.lilac, hat: C.lilacD, slot: 1, emis: 2.2, trim: 4, pat: 2 }); return A.out(); }, lights: () => [[0, 2.72, 0, 10, 'stone']], foot: 0.45, blob: 0.8, far: 500 });
P.register('westrowlamp', {
  baked: true,
  build(p, mk, ctx) { const id = lightId(P._litKey(p) || 'always'), A = Acc().frame(p.x, ground(ctx.island, p.x, p.z, p.y), p.z, p.rot || 0); stoneLamp(A, 0, 0, 0, 1.5, 0.42, { col: C.white, col2: C.lilac, hat: C.lilac, slot: id, emis: 2.4, trim: 4, pat: 2 }); return A.out(); },
});

// ================================================================== 浮灯集
// The house family, cut from card: walls in five papers (neighbours differ), windows and doors cut out with their flaps folded
// open, tissue in four lattices behind them, a few strips of warm brown pasted at the bay lines, a printed plinth, one pleated
// sheet per roof slope. Styles (lanterns.js `pickStyle`): shop · gallery · stilt · fire (stepped gables 马头墙) · plank (printed
// boards) · bay (an upper storey pushed out) + inn · tea · tower. Papers by p.wallc / p.roofc.
const WALLS = [C.wallCream, C.wallWhite, C.rose, C.mauve, C.straw], BEAMS = [C.timber, C.cedar, C.walnut, C.timber, C.cedar], ROOFS = [C.roofTeal, C.roofSlate, C.roofPlum, C.roofIndigo, C.roofMist];
const ACC = [C.vermilion, C.indigoL, C.jade, C.plum, C.tileTeal, C.lampOrange], TRIMI = [0, 6, 1, 0, 2, 4, 3], AWN = [[C.vermilion, C.cream], [C.indigoL, C.white], [C.lampGold, C.cream], [C.jade, C.cream], [C.lampRose, C.white]];
const GLOWQ = [];   // lamp pools and kettles queued by the builders → WB.westGlow (world space)
const glowPool = (A, x, y, z, r, I, id) => { const q = toW(A, x, z); GLOWQ.push(0, q[0], A.oy + y, q[1], r, I, id || 0); };
/** What a bare wall gets: a poster, a vine, a moon window, a scissor-cut flower, a string of dried persimmons. */
function deco(A, F, u, v0, v1, w, M, k, lid, lit) {
  const h = v1 - v0, r = M.r(400 + k), m = (v0 + v1) / 2; if (w < 1.2 || h < 1.6) return;
  if (r < 0.3) poster(A, F, u, m + 0.05, Math.min(1.15, w * 0.5), Math.min(1.5, h * 0.62), Math.floor(M.r(410 + k) * 6), [C.cream, C.mist, C.rose, C.straw][Math.floor(M.r(420 + k) * 4)], M.acc, k);
  else if (r < 0.52) { vine(A, F, u - w * 0.2, v1 - 0.1, h * 0.8, M.seed + k, C.leafA, C.leafB, M.r(430 + k) < 0.5 ? C.lampRose : null); if (w > 2) vine(A, F, u + w * 0.24, v1 - 0.1, h * 0.55, M.seed + k + 3, C.leafB, C.leafA, null); }
  else if (r < 0.74) moonWin(A, F, u, m, Math.min(0.72, w * 0.3, h * 0.36), { lid, lit, pat: 2 + (M.seed + k) % 2, trim: M.trim, ring: M.beam });
  else if (r < 0.88) flower(A, fp(F, u, m + 0.1, 0.03), [F.nx, 0, F.nz], Math.min(1.15, w * 0.5), M.acc, 8 + (M.seed % 3) * 2);
  else for (let i = 0; i < 3; i++) { const x = u + (i - 1) * 0.34; thread(A, fp(F, x, v1 - 0.12, 0.09), fp(F, x, v1 - 0.12 - h * 0.6, 0.09), 0.018); for (let j = 0; j < 5; j++) octa(A, ...fp(F, x, v1 - 0.3 - j * h * 0.12, 0.1), 0.085, 0.075, j & 1 ? C.lampOrange : C.lampRed); }
}
/** One storey of one face. kinds[i] ∈ plain win screen door board stall open. */
function storey(A, F, y0, h, kinds, M, o) {
  const L = F.L, nb = kinds.length, bw = 2 * L / nb, top = y0 + h, W = M.wall;
  for (let i = 0; i < nb; i++) {
    const u0 = -L + bw * i, u1 = u0 + bw, um = (u0 + u1) / 2, k = kinds[i], lit = o.lit ? o.lit(i) : 0, wo = { lid: o.lid, lit, trim: M.trim, wall: W };
    if (k === 'plain') { wall(A, F, u0, u1, y0, top, W, null, M.print); deco(A, F, um, y0 + (o.s ? 0.2 : 0.6), top - 0.25, bw, M, i + o.k, o.lid, lit); }
    else if (k === 'win') { const m = Math.max(0.46, bw * 0.23), H = [u0 + m, u1 - m, y0 + (o.s ? 0.75 : 0.98), top - 0.58]; wall(A, F, u0, u1, y0, top, W, H, M.print); win(A, F, H, Object.assign(wo, { pat: (M.pat + i) % 4, flap: M.r(20 + i + o.k) < 0.6 ? M.flap : null, flapA: 0.45 + 0.6 * M.r(26 + i + o.k) }));
      if ((A.k & 4) && o.front && M.r(35 + i + o.k) < 0.35) { A.lod(2); fbox(A, F, H[0] - 0.05, H[1] + 0.05, H[2] - 0.2, H[2] - 0.12, 0, 0.36, M.beam); for (let j = 0; j < 3; j++) plant(A, ...fp(F, H[0] + 0.2 + j * (H[1] - H[0] - 0.4) / 2, H[2] - 0.12, 0.2), 0.42, (j + M.seed) % 3, M.seed + j); A.lod(0); } }
    else if (k === 'screen') { const H = [u0 + 0.2, u1 - 0.2, y0 + 0.32, top - 0.5]; wall(A, F, u0, u1, y0, top, W, H, 0); win(A, F, H, Object.assign(wo, { pat: i & 1 ? 0 : M.pat, cell: 0.42, deep: 0.12 })); }
    else if (k === 'board') { A.tag(MAT.board); fquad(A, F, u0, u1, y0, top, 0, M.plank, M.plank, 0.86, 1); A.tag(MAT.card); if (bw > 1.6 && h > 2) { fbox(A, F, um - bw * 0.26, um + bw * 0.26, y0 + 0.95, top - 0.65, 0, 0.05, M.flap); A.lod(2); for (const f of [0.33, 0.66]) fbox(A, F, um - bw * 0.26, um + bw * 0.26, y0 + 0.95 + (h - 1.6) * f - 0.04, y0 + 0.95 + (h - 1.6) * f + 0.04, 0.05, 0.08, M.beam); A.lod(0); } }
    else if (k === 'door') {
      const H = [um - 0.68, um + 0.68, y0 + 0.02, y0 + 2.2]; wall(A, F, u0, u1, y0, top, W, H, M.print); win(A, F, H, Object.assign(wo, { pat: 4, cell: 0.34, deep: 0.16 }));
      for (const sg of [-1, 1]) strip(A, F, um + sg * 0.76 - 0.08, um + sg * 0.76 + 0.08, y0, y0 + 2.3, 0.06, M.beam); strip(A, F, um - 0.95, um + 0.95, y0 + 2.2, y0 + 2.36, 0.08, M.beam);
      const p0 = fp(F, um + 0.68, y0 + 0.03, 0.05), q0 = fp(F, um + 1.12, y0 + 0.03, 0.95); A.quad2(p0, q0, [q0[0], y0 + 2.12, q0[2]], [p0[0], y0 + 2.12, p0[2]], M.acc, rim(M.acc, 0.3));                                                         // the door leaf, folded open
      A.lod(2); noren(A, F, um - 0.66, um + 0.66, y0 + 2.2, 0.78, 0.12, M.acc2, C.cream); A.lod(0);
      if (lit > 0 && o.pool) { const q = fp(F, um, 0, 1.2); glowPool(A, q[0], y0 + 1.6, q[2], 3.6, 0.3, o.lid); }
    } else if (k === 'stall' || k === 'open') {
      const tea = k === 'open', H = [u0 + 0.16, u1 - 0.16, y0 + 0.02, y0 + 2.42], dp = tea ? 1.7 : 1.1; wall(A, F, u0, u1, y0, top, W, H, 0);
      const e = Math.max(lit, 0.5); A.lod(8 + 7); A.tag(MAT.glow, o.lid, e * 0.9); fquad(A, F, H[0], H[1], H[2], H[3], -dp, C.lampCream, C.lampGold, 0.7, 1); A.tag(MAT.card); A.lod(0);
      const c = mixc(C.straw, C.lampGold, 0.3), a0 = [H[0], H[2]], q = (u, v, t) => fp(F, u, v, t); void a0;
      A.quad(q(H[0], H[2], 0), q(H[0], H[2], -dp), q(H[0], H[3], -dp), q(H[0], H[3], 0), c); A.quad(q(H[1], H[2], -dp), q(H[1], H[2], 0), q(H[1], H[3], 0), q(H[1], H[3], -dp), c); A.quad(q(H[0], H[2], 0), q(H[1], H[2], 0), q(H[1], H[2], -dp), q(H[0], H[2], -dp), C.cedar); A.quad(q(H[0], H[3], -dp), q(H[1], H[3], -dp), q(H[1], H[3], 0), q(H[0], H[3], 0), mulc(c, 0.8));
      if (tea) { A.lod(2); fbox(A, F, H[0] + 0.3, H[0] + 0.36, H[2], H[3] - 0.5, -dp + 0.05, -dp + 0.6, C.timber); for (let j = 0; j < 3; j++) { fbox(A, F, H[0] + 0.1, H[1] - 0.1, y0 + 0.7 + j * 0.5, y0 + 0.75 + j * 0.5, -dp + 0.02, -dp + 0.4, C.cedar); for (let n = 0; n < 5; n++) octa(A, ...q(H[0] + 0.35 + n * (H[1] - H[0] - 0.7) / 4, y0 + 0.86 + j * 0.5, -dp + 0.2), 0.09, 0.11, [C.lampRed, C.tileTeal, C.lampGold, C.plum, C.white][(n + j) % 5]); } A.lod(0); if (o.pool) { const g = q(um, 0, 0.8); glowPool(A, g[0], y0 + 1.4, g[2], 5.0, 0.45, o.lid); } continue; }
      A.tag(MAT.print, 0, 6 + M.seed % 2); fbox(A, F, u0 + 0.1, u1 - 0.1, y0, y0 + 0.88, 0.2, 0.86, M.flap, 0.85); A.tag(MAT.card); fbox(A, F, u0 + 0.04, u1 - 0.04, y0 + 0.88, y0 + 0.94, 0.14, 0.94, C.cream);
      A.lod(2); { const g = q(um, 0, 0.54); goods(A, M.shop, g[0], y0 + 0.94, g[2], bw - 0.4, M.seed + i, o.lid, F); } A.lod(0);
      const aw = AWN[(M.seed + i) % 5]; awning(A, F, u0 + 0.05, u1 - 0.05, y0 + 2.75, y0 + 2.3, 1.35, aw[0], aw[1]);
      if (o.pool) { const g = q(um, 0, 1.0); glowPool(A, g[0], y0 + 2.0, g[2], 4.0, 0.3, o.lid); }
    }
  }
  // pasted card: a strip at every bay line, one under the eave, the printed plinth
  for (let i = 0; i <= nb; i++) { const u = -L + bw * i; strip(A, F, u - 0.08, u + 0.08, y0, top, 0.045, M.beam); }
  strip(A, F, -L - 0.05, L + 0.05, top - 0.2, top, 0.06, M.beam);
  if (!o.s && !kinds.includes('stall')) { A.tag(MAT.print, 0, M.plp); const g = kinds.includes('door') || kinds.includes('open') ? kinds.map((k, i) => [k, -L + bw * i, -L + bw * (i + 1)]).filter((q) => q[0] !== 'door' && q[0] !== 'open') : [['', -L - 0.05, L + 0.05]]; for (const q of g) strip(A, F, q[1], q[2], y0, y0 + 0.5, 0.07, M.plinth); A.tag(MAT.card); }
  else if (o.s && M.frieze) { A.tag(MAT.print, 0, 6 + (M.seed >> 2) % 5); strip(A, F, -L, L, top - 0.46, top - 0.2, 0.03, M.frieze); A.tag(MAT.card); }
}
P.register('westhouse', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(p.x, p.y, p.z, p.rot || 0), isl = ctx.island, seed = p.seed || 1, style = p.style || 'gallery';
    A.base = 6; A.lod(0);   // the house is far + near; its very-far self is a massing (below) + lit windows + the flat roof
    const r = (k) => h2(seed, k, 9311);
    const tower = p.type === 'T', st = p.st || 1, base = p.base !== undefined ? p.base : tower ? 0.5 : 0.25, hs = p.hs || [2.9, 2.7, 2.7];
    const w = p.w, d = p.d, hw = w / 2, hd = d / 2, pi = p.pal || 0, bays = Math.max(1, p.bays || 1), wc = p.wallc === undefined ? (pi + seed) % 5 : p.wallc, rc = p.roofc === undefined ? pi : p.roofc;
    const lid = lightId('always');
    const M = { wall: style === 'fire' ? C.white : tower ? C.white : WALLS[wc], beam: tower ? C.vermilion : BEAMS[(pi + (seed >> 3)) % 5], plank: [C.straw, mixc(C.cedar, C.cream, 0.35), C.mauve, mixc(C.cedar, C.straw, 0.5), C.mist][pi], flap: [C.roofMist, C.straw, C.lampRose, C.roofSlate, C.tileTeal][(pi + seed) % 5],
      acc: ACC[seed % 6], acc2: ACC[(seed + 2) % 6], trim: TRIMI[seed % 7], pat: seed % 4, print: r(8) < 0.5 ? 1 + (seed >> 1) % 5 : 0, plp: 6 + (seed >> 2) % 5, plinth: [C.roofMist, C.stoneCardD, C.tileTeal, C.roofSlate, C.stoneCard][(pi + 2) % 5], frieze: r(9) < 0.6 ? ACC[(seed + 1) % 6] : null, shop: p.shop, seed, r };
    const groundL = (x, z, dflt) => { const q = toW(A, x, z); return ground(isl, q[0], q[1], dflt + p.y) - p.y; };
    const litU = (k, f) => (lid && r(k) < f ? 1 : 0);
    // ---- base: a printed plinth (wall-backed), or a floor on card stilts over the drop, on stone footings
    const overZ = -hd + (p.over || 0);
    A.lod(8 + 7);
    if (p.over > 0) {
      A.box(0, -0.25, (overZ + hd) / 2, w + 0.2, 0.7, hd - overZ + 0.1, C.stoneCard, 0, 0.8);
      const cols = bays + 1, rows = p.hang ? 3 : 2;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const x = -hw + 0.2 + (w - 0.4) * i / (cols - 1), z = -hd + 0.25 + (overZ + 0.3 + hd - 0.25) * j / Math.max(1, rows - 1);
        let gy = groundL(x, z, -40), foot = [x, gy - 0.3, z];
        if (p.hang && gy < -18) { const L = p.hang; foot = [x, -L, z + L * 0.42]; gy = -L; }
        if (gy > -0.2) continue;
        A.beam([x, 0.05, z], foot, 0.26, 0.26, M.beam, 0.85);
        if (foot[2] === z) A.box(x, foot[1] + 0.15, z, 0.6, 0.5, 0.6, C.stoneCard, 0, 0.8);   // the leaning ones brace against the cliff
      }
      A.lod(8 + 7); A.box(0, -0.12, (-hd + overZ) / 2, w + 0.34, 0.2, overZ + hd + 0.24, C.cedar);
      if (lid && (p.hang || r(5) < 0.6)) { for (const f of [-0.5, 0.5]) lantern(A, f * (w - 1.2), -1.0, -hd + 0.4, 0.28, 0.5, (seed + (f > 0 ? 1 : 0)) % 2, LAMPS[Math.floor(r(6 + f * 2) * 8)], lid, -0.15); glowPool(A, 0, -1.6, -hd + 0.6, 4.5, 0.5, lid); }
    } else { A.tag(MAT.print, 0, tower ? 7 : 0); A.box(0, -0.35, 0, w + 0.3, 0.9 + base, d + 0.3, C.stoneCard, 0, 0.8); A.tag(MAT.card); }
    A.lod(0);
    // ---- storeys
    let y = base;
    const shrink = (s) => (tower ? s * 0.55 : 0), jet = style === 'bay' ? 0.55 : 0;
    for (let s = 0; s < st; s++) {
      const h = hs[s] || 2.7, sw = hw - shrink(s), sdB = hd - shrink(s), sdF = sdB + (s > 0 ? jet : 0), F = FACE(sw, sdF);
      F.back.oz = -sdB; F.right.oz = (sdF - sdB) / 2; F.left.oz = (sdF - sdB) / 2; F.right.L = F.left.L = (sdF + sdB) / 2;
      const front = [];
      for (let i = 0; i < bays; i++) {
        let k;
        if (tower) k = s === 0 && i === 0 ? 'door' : 'screen';
        else if (s === 0) k = p.tea ? (i === Math.floor(bays / 2) || i === Math.floor((bays - 1) / 2) ? 'open' : 'win') : p.shop && i !== (bays > 1 ? bays - 1 : -1) ? 'stall' : i === 0 ? 'door' : style === 'plank' ? 'board' : style === 'fire' ? 'plain' : 'win';
        else k = style === 'gallery' || style === 'inn' || p.tea ? 'screen' : style === 'plank' ? (r(20 + i + s * 5) < 0.5 ? 'win' : 'board') : style === 'fire' ? (i === Math.floor(bays / 2) ? 'win' : 'plain') : r(20 + i + s * 5) < 0.75 ? 'win' : 'plain';
        front.push(k);
      }
      if (style === 'fire' && s === 0 && !front.includes('door')) front[0] = 'door';
      const litF = (i) => (p.tea || tower ? 0.95 : litU(100 + i + s * 7, style === 'plank' ? 0.7 : 0.88) ? 0.7 + 0.3 * r(90 + i + s) : 0.22);
      storey(A, F.front, y, h, front, M, { lid, lit: litF, pool: s === 0 || style === 'gallery', s, k: s * 11, front: true });
      // the back: on a stilt slot it faces the drop (seen from below and afar): windows, many lit; wall-backed: papered
      { const open = p.over > 0 || tower || p.hang, bk = []; for (let i = 0; i < bays; i++) bk.push(style === 'plank' ? (r(133 + i + s) < 0.4 ? 'win' : 'board') : open && r(130 + i + s) < 0.65 ? 'win' : !open && r(135 + i + s) < 0.35 ? 'win' : 'plain');
        storey(A, F.back, y, h, bk, M, { lid: open ? lid : 0, lit: (i) => (open && litU(140 + i + s, 0.82) ? 0.65 + 0.35 * r(145 + i) : 0.4), pool: false, s, k: s * 11 + 40 }); }
      for (const sd of ['right', 'left']) { const nb = Math.max(2, Math.round(2 * F[sd].L / 2.6)), sk = []; for (let i = 0; i < nb; i++) sk.push(style === 'plank' && r(155 + i + s) < 0.6 ? 'board' : r(150 + s * 3 + i + (sd === 'left' ? 9 : 0)) < 0.5 ? 'win' : 'plain');
        storey(A, F[sd], y, h, sk, M, { lid, lit: (i) => (litU(160 + s + i, 0.8) ? 0.6 + 0.3 * r(165 + i + s) : 0.4), pool: false, s, k: s * 11 + (sd === 'left' ? 60 : 80) }); }
      { A.lod(8 + 1); for (const f of ['front', 'back', 'right', 'left']) { const L = F[f].L; fquad(A, F[f], -L, L, y, y + h, -0.13, style === 'plank' ? M.plank : M.wall); fquad(A, F[f], -L, L, y + h - 0.24, y + h, -0.12, M.beam); } A.lod(0); }   // the very-far massing (lit windows stand in it at every level)
      y += h;
      if (s < st - 1) {
        A.box(0, y + 0.05, jet / 2, sw * 2 + 0.4, 0.16, sdB * 2 + 0.4 + jet, M.beam);
        if (!tower && style !== 'fire' && (style === 'gallery' || style === 'inn' || p.tea || r(170 + s) < 0.5)) pent(A, sw, sdF + 0.1, y - 0.02, 0.9, ROOFS[rc]);
      }
      // the gallery: along the front on the upper storeys (gallery, inn, tea), on the drop side for stilt houses
      if (s >= 1 && (style === 'gallery' || style === 'inn' || p.tea || (style === 'stilt' && p.balc))) {
        const onDrop = style === 'stilt', gz = onDrop ? -sdB : sdF, sg = onDrop ? -1 : 1, gy = y - h + 0.05, dep = onDrop ? 1.1 : 0.95, zr = gz + sg * dep, nr = Math.max(1, Math.ceil(sw * 2 / 4.4));
        A.box(0, gy, gz + sg * dep / 2, sw * 2 + 0.3, 0.12, dep, C.cedar);
        for (let i = 0; i < nr; i++) { const a = -sw + 2 * sw * i / nr, b = -sw + 2 * sw * (i + 1) / nr; rail(A, [a, gy + 0.1, zr], [b, gy + 0.1, zr], 0.68, 6 + seed % 2, M.trim, 0.34); }
        A.box(0, gy + 0.82, zr, sw * 2 + 0.3, 0.08, 0.16, M.beam); for (const sx of [-1, 1]) rail(A, [sx * (sw + 0.08), gy + 0.1, gz], [sx * (sw + 0.08), gy + 0.1, zr], 0.68, 6 + seed % 2, M.trim, 0.34);
        for (let i = 0; i <= bays; i++) { const x = -sw + 2 * sw * i / bays; A.box(x, gy + h / 2, zr, 0.13, h, 0.13, M.beam); }
        if (lid) { for (let i = 0; i < bays; i++) { const x = -sw + 2 * sw * (i + 0.5) / bays; lantern(A, x, gy + h - 0.72, gz + sg * (dep - 0.05), 0.26, 0.46, [0, 1, 0, 5, 2][(i + s + seed) % 5], LAMPS[Math.floor(r(200 + i + s * 9) * 8)], lid, gy + h - 0.25); }
          glowPool(A, 0, gy + h - 1.0, gz + sg * (dep + 0.6), Math.max(4, sw + 2), 0.45, lid); }
      }
      if (tower && s < st - 1) {
        A.lod(8 + 7); hip(A, 0, y - 0.15, 0, sw * 2, sdB * 2, 0.95, 0.6, 0.9, 0, C.roofIndigo); A.lod(0);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) lantern(A, sx * (sw + 0.72), y - 0.75, sz * (sdB + 0.72), 0.28, 0.5, 0, C.lampOrange, lid, y - 0.1);
       
        y += 0.15;
      }
    }
    // ---- roof: 0 gable (悬山) · 1 hip / pyramid · 2 long-ridged hip with big swept corners; fire: gable between stepped 马头墙
    const rf = p.roof || 0, rcol = tower ? C.roofIndigo : ROOFS[rc], sw = hw - shrink(st - 1), sd = hd - shrink(st - 1), sdT = sd + jet / 2, cz = jet / 2, rise = p.rise || 1.8, ov = p.ov || 0.85;
    let ridge; A.lod(8 + 7);
    if (tower) ridge = hip(A, 0, y, 0, sw * 2, sd * 2, 1.05, 0.8, rise, 0, rcol);
    else if (style === 'fire') {
      ridge = gable(A, 0, y, cz, sw * 2 - 0.8, sdT * 2, 0.5, 0.0, rise, rcol, null);
      for (const sx of [-1, 1]) {   // stepped gable walls: one white card each side cut in three steps, slate copings with lifted ends
        const x = sx * (sw + 0.05), steps = [[sdT + 0.35, y + 0.6], [sdT * 0.55, y + rise * 0.62 + 0.4], [sdT * 0.18, y + rise + 0.55]];
        for (const [zh, tp] of steps) { A.box(x, (y - 0.1 + tp) / 2, cz, 0.3, tp - y + 0.1, zh * 2, C.white); A.box(x, tp + 0.08, cz, 0.6, 0.14, zh * 2 + 0.3, C.roofSlate); for (const sz of [-1, 1]) A.beam([x, tp + 0.1, cz + sz * (zh + 0.1)], [x, tp + 0.46, cz + sz * (zh + 0.42)], 0.4, 0.08, C.roofSlate); }
        flower(A, [x + sx * 0.17, y + rise * 0.45, cz], [sx, 0, 0], 0.9, M.acc, 10);
      }
    } else if (rf === 0) ridge = gable(A, 0, y, cz, sw * 2, sdT * 2, ov, 0.34, rise, rcol, M.wall, { flower: M.acc });
    else ridge = hip(A, 0, y, cz, sw * 2, sdT * 2, rf === 1 ? ov : ov + 0.1, rf === 1 ? 0.48 : 0.75, rise, rf === 1 ? Math.max(0, sw - sdT) : Math.max(0.6, sw - sdT * 0.45), rcol);
    A.lod(0);
    if (tower) { A.lod(8 + 7); A.tube([0, ridge - 0.1, 0], [0, ridge + 0.55, 0], 0.22, 0.1, 6, C.gold); ball(A, 0, ridge + 0.85, 0, 0.36, [C.gold, C.lampGold, C.goldD], 0.4); A.lod(0); octa(A, 0, ridge + 1.4, 0, 0.08, 0.34, C.gold); }
    // ---- signs: a picture on a bracket at the corner; the inn's tall banner
    if (p.sign || style === 'inn') { const sx = r(30) < 0.5 ? -1 : 1, Ff = FACE(hw, hd + (style === 'bay' ? 0 : 0.05)).front;
      if (style === 'inn') { A.tag(MAT.cloth, 0, 0, 0, base + 5.9); const x = sx * (hw + 0.35), z = hd + 0.7; A.quad2([x, base + 1.7, z - 0.35], [x, base + 1.7, z + 0.35], [x, base + 5.8, z + 0.35], [x, base + 5.8, z - 0.35], C.vermilion, C.vermilionD); A.tag(MAT.card); A.beam([sx * hw, base + 5.85, z], [x + sx * 0.1, base + 5.85, z], 0.08, 0.08, C.timber); A.beam([x, base + 5.85, z - 0.45], [x, base + 5.85, z + 0.45], 0.07, 0.07, C.gold); for (let i = 0; i < 3; i++) flower(A, [x + sx * 0.02, base + 5.1 - i * 1.15, z], [sx, 0, 0], 0.52, C.lampGold, 8, C.cream); }
      else sign(A, Ff, sx * (hw - 0.3), base + (hs[0] || 2.9) - 0.75 + (st > 1 ? 0.5 : 0.1), 0.82, seed % 4, [C.cream, C.lampGold, C.tileTeal, C.vermilion][seed % 4], [C.vermilion, C.plum, C.cream, C.cream][seed % 4], 0.8); }
    // ---- lanterns under the front eave (never two the same in a row) + their pool and far glow
    if (lid && !tower) {
      const n = Math.min(p.lan || 0, bays + 1), ey = base + (hs[0] || 2.9) - 0.1, ez = hd + (style === 'bay' ? 0.15 : 0.62);
      for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : -hw + 0.4 + (w - 0.8) * i / (n - 1); lantern(A, x, ey - 0.62, ez, 0.3 + 0.07 * r(60 + i), 0.54 + 0.14 * r(70 + i), r(55) < 0.12 ? 3 : [0, 1, 0, 2, 4, 1, 5][Math.floor(r(50 + i) * 7)], LAMPS[(Math.floor(r(40) * 8) + i * 3) % 8], lid, ey + 0.05); }
      if (n) { glowPool(A, 0, ey - 0.7, hd + 1.4, Math.max(4.5, hw + 2.5), 0.55 + 0.1 * n, lid); }
    }
    // ---- the tea house: big lanterns at the door, umbrellas and benches, a banner, the kettle and its steam (drawn by WB.westGlow)
    if (p.tea) {
      ctx.lamp(p.x + Math.sin(p.rot) * (hd + 1.2), p.y + base + 2.2, p.z + Math.cos(p.rot) * (hd + 1.2), 12, 'paper');
      for (const sx of [-1, 1]) lantern(A, sx * 1.7, base + 2.25, hd + 0.75, 0.46, 0.86, 1, C.lampOrange, ctx.light, base + 3.1);
      for (const sx of [-1, 1]) { umbrella(A, sx * (hw - 0.9), 2.75, hd + 2.3, 1.5, 0.55, sx < 0 ? C.lampRose : C.tileTeal, C.cream, { pole: 2.75, n: 14 }); A.box(sx * (hw - 0.9), 0.44, hd + 2.3, 1.7, 0.07, 0.5, C.cedar, 0.2 * sx); for (const q of [-0.6, 0.6]) A.box(sx * (hw - 0.9) + q, 0.2, hd + 2.3 + q * 0.2 * -sx, 0.07, 0.42, 0.42, C.timber); octa(A, sx * (hw - 0.9), 0.58, hd + 2.3, 0.1, 0.1, C.white); }
      A.tube([hw + 0.6, 0, hd + 0.4], [hw + 0.6, base + 5.6, hd + 0.4], 0.07, 0.05, 6, C.timber); A.tag(MAT.cloth, 0, 0, 0.1, base + 5.2); A.quad2([hw + 0.66, base + 2.6, hd + 0.4], [hw + 0.66, base + 2.6, hd + 1.35], [hw + 0.66, base + 5.1, hd + 1.35], [hw + 0.66, base + 5.1, hd + 0.4], C.tileTeal, C.roofMist); A.tag(MAT.card);
      A.rings(-hw + 0.9, base - 0.1, hd + 1.0, [[0.34, 0], [0.38, 0.7], [0.3, 0.72]], 6, C.earthRed); A.rings(-hw + 0.9, base + 0.62, hd + 1.0, [[0.12, 0], [0.3, 0.16], [0.28, 0.34], [0.1, 0.42], [0.0, 0.5]], 8, C.roofSlate); A.beam([-hw + 1.16, base + 0.84, hd + 1.0], [-hw + 1.4, base + 1.02, hd + 1.0], 0.06, 0.06, C.roofSlate);
      const q = toW(A, -hw + 0.9, hd + 1.0); GLOWQ.push(2, q[0], p.y + base + 1.25, q[1], 1, 1, ctx.light);
    }
    // street furniture at the door (near detail): 2–4 things of 12 kinds by hash; never on the drop side, never two the same
    if (!tower && !p.back) { A.lod(8 + 4); const Ff = FACE(hw, hd).front, n = 2 + Math.floor(r(300) * 3), used = new Set();
      for (let i = 0; i < n; i++) { let kd = Math.floor(r(310 + i) * 12); while (used.has(kd)) kd = (kd + 5) % 12; used.add(kd);
        const u = (i % 2 ? 1 : -1) * (hw * (0.25 + 0.6 * r(320 + i))), t = (p.shop ? 1.25 : 0.4) + 0.25 * r(330 + i), g = fp(Ff, u, 0, t), gy = groundL(g[0], g[2], base) - 0.02;
        if (Math.abs(gy - base) > 0.8) continue;
        street(A, kd, g[0], gy, g[2], seed * 7 + i, M); }
      A.lod(0); }
    return bucket(p, ctx, A);
  },
});
/** A pent eave (腰檐) over the face of the lower storey: one short pleated sheet on a strip. */
function pent(A, sw, z, y, dep, col) {
  const W2 = sw + 0.35, k = A.k; A.lod(8 + 7); KIT.slope(A, (u, v) => [(2 * u - 1) * W2, y - v * dep * 0.45, z + v * dep], W2 * 2, col, { flip: true, nv: 1, amp: 0.06 }); A.lod(8 + k);
  A.quad([-W2, y - dep * 0.45 - 0.05, z + dep], [-W2, y - 0.06, z], [W2, y - 0.06, z], [W2, y - dep * 0.45 - 0.05, z + dep], mixc(C.cedar, C.cream, 0.5), [1, 0.75, 0.75, 1]);
}
/** One piece of street furniture of kind kd at (x, y, z). */
function street(A, kd, x, y, z, seed, M) {
  const r = (k) => h2(seed, k, 517), c = [C.lampOrange, C.indigoL, C.lampRose, C.tileTeal, C.lampGold, C.plum][Math.floor(r(1) * 6)], a = r(2) * 1.2 - 0.6;
  if (kd === 0) { A.box(x, y + 0.44, z, 1.3, 0.06, 0.38, C.cedar, a * 0.4); for (const q of [-0.5, 0.5]) A.box(x + q, y + 0.21, z, 0.06, 0.42, 0.34, C.timber, a * 0.4); }                                   // bench
  else if (kd === 1) { A.rings(x, y, z, [[0.24, 0], [0.38, 0.3], [0.34, 0.6], [0.38, 0.66]], 8, C.tileTeal, { two: true, back: C.roofMist }); A.disc(x, y + 0.56, z, 0.33, 8, C.aqua); PK.flower(A.sheet(true), [x + 0.08, y + 0.58, z], [0, 1, 0], 0.16, 6, 0.5, C.lampRose, C.gold); }   // water tub, a lotus in it
  else if (kd === 2) for (let i = 0; i < 2 + Math.floor(r(3) * 2); i++) { const s = 0.46 + 0.1 * r(4 + i); A.tag(MAT.print, 0, 6 + (i + seed) % 5); A.box(x + 0.03 * i, y + 0.22 + i * 0.44, z, s, 0.42, s * 0.85, [C.straw, c, C.rose][i % 3], a + 0.3 * r(6 + i)); A.tag(MAT.card); }   // printed boxes
  else if (kd === 3) { umbrella(A, x, y + 0.72, z, 0.74, 0.34, c, C.cream, { n: 12, spin: a }); A.tube([x, y + 0.02, z], [x, y + 0.82, z], 0.02, 0.02, 4, C.cedar); }                                                                  // an open umbrella set down to dry
  else if (kd === 4) plant(A, x, y, z, 0.95, 0, seed);
  else if (kd === 5) { A.rings(x, y, z, [[0.17, 0], [0.2, 0.5]], 6, C.stoneCardD, { two: true }); for (let i = 0; i < 3; i++) { const b = i * 2.1 + a; A.tube([x, y + 0.1, z], [x + Math.cos(b) * 0.16, y + 0.95, z + Math.sin(b) * 0.16], 0.06, 0.015, 5, [c, C.lampRed, C.cream][i]); } }   // umbrella stand
  else if (kd === 6) { A.tube([x, y, z], [x, y + 1.15, z], 0.025, 0.02, 4, C.cedar); for (let i = 0; i < 6; i++) { const b = i / 6 * TAU, q = (s, t) => [x + Math.cos(b + t) * s, y + 1.15 + Math.sin(b + t) * s, z + 0.03 + (t ? 0.05 : 0)]; A.tri2([x, y + 1.15, z + 0.03], q(0.34, 0), q(0.24, 0.6), i & 1 ? C.cream : c, C.straw); } }   // pinwheel
  else if (kd === 7) for (let i = 0; i < 2; i++) { const q = x + (i - 0.5) * 0.5; A.rings(q, y, z, [[0.16, 0], [0.25, 0.24]], 7, C.straw, { two: true }); for (let j = 0; j < 5; j++) { const b = j * 2.4; octa(A, q + Math.cos(b) * 0.11 * (j ? 1 : 0), y + 0.22 + (j ? 0 : 0.07), z + Math.sin(b) * 0.11 * (j ? 1 : 0), 0.085, 0.085, i ? C.lampOrange : C.lampRed); } }   // baskets of fruit
  else if (kd === 8) plant(A, x, y, z, 0.9, 2, seed);
  else if (kd === 9) { for (const s of [-1, 1]) A.quad2([x - 0.32, y, z + s * 0.24], [x + 0.32, y, z + s * 0.24], [x + 0.3, y + 1.0, z], [x - 0.3, y + 1.0, z], s > 0 ? C.cream : C.straw, C.cedar); PK.cut(A.sheet(), [PK.shape.leaf(0.5, 0.5), PK.shape.ginkgo(), PK.shape.sakura(), PK.shape.star(6, 0.5)][seed % 4], PK.place([x, y + 0.55, z + 0.15], [0, 1, -0.24], [0, 0.2, 1], 0.46), c, { edge: 0.1, ao: 1 }); }   // folding sign with a picture
  else if (kd === 10) for (let i = 0; i < 3; i++) { const k = 0.8 + 0.5 * r(31 + i); A.rings(x - 0.28 + i * 0.28, y, z + 0.06 * (i % 2), [[0.1 * k, 0], [0.17 * k, 0.16 * k], [0.08 * k, 0.34 * k], [0.11 * k, 0.38 * k], [0.0, 0.36 * k]], 6, [C.indigoL, C.earthRed, C.jade, C.cream, C.plum][Math.floor(r(30 + i) * 5)]); }   // jars
  else plant(A, x, y, z, 1.05, 1, seed);
  void M;
}
/** Goods on a counter: 1 rolls of cloth-paper · 2 jars · 3 baskets of fruit · 4 lanterns for sale · 5 steamers of buns and the pot. */
function goods(A, kind, x, y, z, w, seed, lid, F) {
  const r = (k) => h2(seed, k, 771), ux = F.ux, uz = F.uz, along = (t, o) => [x + ux * t + F.nx * (o || 0), z + uz * t + F.nz * (o || 0)], pal = [C.lampRed, C.indigoL, C.lampGold, C.jade, C.lampRose, C.plum];
  if (kind === 1) for (let i = 0; i < 6; i++) { const q = along(-w / 2 + 0.2 + i * (w - 0.4) / 5), l = 0.3; A.tube([q[0] - F.nx * l, y + 0.09 + (i & 1) * 0.14, q[1] - F.nz * l], [q[0] + F.nx * l, y + 0.09 + (i & 1) * 0.14, q[1] + F.nz * l], 0.09, 0.09, 6, pal[(i + seed) % 6]); }
  else if (kind === 2) for (let i = 0; i < 4; i++) { const q = along(-w / 2 + 0.25 + i * (w - 0.5) / 3), k = 0.9 + 0.5 * r(i + 5); A.rings(q[0], y, q[1], [[0.1 * k, 0], [0.17 * k, 0.16 * k], [0.08 * k, 0.34 * k], [0.11 * k, 0.38 * k], [0.0, 0.36 * k]], 7, pal[(i * 2 + seed) % 6]); }
  else if (kind === 3) for (let i = 0; i < 3; i++) { const q = along(-w / 2 + 0.32 + i * (w - 0.64) / 2); A.rings(q[0], y, q[1], [[0.2, 0], [0.29, 0.17]], 8, C.straw, { two: true }); for (let j = 0; j < 7; j++) { const b = j * 2.4, k = j < 6 ? 0.15 : 0; octa(A, q[0] + Math.cos(b) * k, y + 0.17 + (j < 6 ? 0 : 0.11), q[1] + Math.sin(b) * k, 0.1, 0.095, [C.lampOrange, C.lampRed, C.lampGold][i]); } PK.leaf(A.sheet(true), [q[0], y + 0.34, q[1]], [0.12, 0.08, 0.05], [0, 1, 0], 0.09, 0.4, C.leafA); }
  else if (kind === 4) for (let i = 0; i < 4; i++) { const q = along(-w / 2 + 0.25 + i * (w - 0.5) / 3); lantern(A, q[0], y + 1.0, q[1], 0.2, 0.36, [0, 4, 1, 5][i], LAMPS[(i * 3 + seed) % 8], lid, y + 1.5); }
  else if (kind === 5) {
    for (let s = 0; s < 2; s++) { const q = along((s - 0.5) * 0.9); for (let i = 0; i < 3 - s; i++) A.rings(q[0], y + i * 0.17, q[1], [[0.33, 0], [0.33, 0.16], [0.3, 0.16]], 10, i & 1 ? C.straw : mixc(C.cedar, C.straw, 0.5)); const yt = y + (3 - s) * 0.17 - 0.04; for (let j = 0; j < 5; j++) { const b = j * 1.257; octa(A, q[0] + Math.cos(b) * 0.17, yt + 0.06, q[1] + Math.sin(b) * 0.17, 0.095, 0.09, C.white); } }
    const q = toW(A, x, z); GLOWQ.push(2, q[0], A.oy + y + 0.6, q[1], 1.2, 1, lid);
  }
}

// ------------------------------------------------------------------ westlstring: lanterns on red thread across a lane (baked)
P.register('westlstring', {
  baked: true,
  build(p, mk, ctx) {
    const id = lightId(P._litKey(p) || 'always'), A = Acc().frame(0, 0, 0, 0), seed = p.seed || 1, isl = ctx.island;
    const a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], L = Math.hypot(b[0] - a[0], b[2] - a[2]), sag = 0.08 * L + 0.2, yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    A.lod(8 + 6); A.tag(MAT.thread, 0, 0, 0.02); for (let i = 0; i < 6; i++) thread(A, at(i / 6), at((i + 1) / 6), 0.035); A.tag(MAT.card);
    for (const q of [a, b]) { const g = ground(isl, q[0], q[2], q[1] - 5); A.tube([q[0], g - 0.3, q[2]], [q[0], q[1] + 0.35, q[2]], 0.085, 0.06, 6, C.cedar, { col2: C.vermilion }); A.lod(2); octa(A, q[0], q[1] + 0.46, q[2], 0.1, 0.13, C.gold); A.box(q[0], g + 0.1, q[2], 0.4, 0.3, 0.4, C.stoneCard); A.lod(8 + 6); }
    A.lod(8 + 7);
    const n = Math.max(2, Math.floor(L / 1.5)), set = [[0, 0, 1], [1, 0, 1], [0, 2, 0], [3, 0, 3], [0, 5, 0], [4, 0, 4], [0, 1, 5]][((seed % 7) + 7) % 7];
    for (let i = 1; i <= n; i++) {
      const q = at(i / (n + 1)), fm = set[i % 3], rr = 0.25 + 0.05 * h2(seed, i, 7), hh = fm === 1 ? 0.62 : fm === 3 ? 0.5 : 0.46;
      lantern(A, q[0], q[1] - 0.14 - hh / 2, q[2], rr, hh, fm, LAMPS[(i * 3 + ((seed % 8) + 8)) % 8], id, q[1], 3, yaw + (fm === 5 ? Math.PI / 2 : 0));
    }
    // the light it throws on the paving and the walls (a drawn pool, no real light) and its far glow
    { const m = at(0.5); GLOWQ.push(0, m[0], m[1] - 1.6, m[2], Math.max(6.5, L * 0.6), 0.45 + 0.04 * n, id); }
    return bucket(p, ctx, A);
  },
});

// ------------------------------------------------------------------ westltree: the great lantern tree (灯树) of the square
P.register('westltree', {
  baked: true,
  build(p, mk, ctx) {
    ctx.lamp(p.x, p.y + 6.5, p.z, 22, 'paper');   // its light pools over the square (one real light)
    const A = Acc().frame(p.x, p.y, p.z, 0), H = p.h || 13, id = ctx.light;
    A.tag(MAT.print, 0, 6); A.rings(0, -0.3, 0, [[1.9, 0], [1.9, 0.7], [1.55, 0.72], [1.55, 1.05], [0, 1.05]], 8, (j, i) => (j & 1 ? C.white : i & 1 ? C.stoneCard : C.stoneCardD)); A.tag(MAT.card);
    A.tube([0, 0.7, 0], [0, H * 0.55, 0], 0.46, 0.34, 8, C.vermilion, { col2: C.lampRed }); A.tube([0, H * 0.55, 0], [0, H + 0.1, 0], 0.34, 0.2, 8, C.vermilion, { col2: C.lampRed });
    const tiers = [[3.6, 3.5, 8], [5.6, 3.0, 10], [7.6, 2.5, 10], [9.6, 1.95, 8], [11.4, 1.35, 6]];
    for (const [ty, R, n] of tiers) {
      A.lod(8 + 6);
      for (let i = 0; i < n; i++) {   // a curled strip of card for every branch: out, up, and a lantern at the curl
        const a = (i + (ty % 2) * 0.5) / n * TAU, cx = Math.cos(a), cz = Math.sin(a), q = (s, y) => [cx * R * s, ty + y, cz * R * s]; let u = q(0.06, 0); for (const [s, y] of [[0.4, 0.06], [0.75, 0.3], [1, 0.62], [1.08, 0.86]]) { const v = q(s, y); A.beam(u, v, 0.06, 0.2, i & 1 ? C.vermilion : C.gold); u = v; }
      }
      A.lod(8 + 7);
      for (let i = 0; i < n; i++) { const a = (i + (ty % 2) * 0.5) / n * TAU, cx = Math.cos(a), cz = Math.sin(a), k = i + Math.round(ty);
        lantern(A, cx * R, ty + 0.02, cz * R, 0.34, 0.6, k % 4 === 0 ? 1 : 0, LAMPS[k % 8], id, ty + 0.6); lantern(A, cx * R * 0.6, ty - 0.2, cz * R * 0.6, 0.25, 0.44, k % 3 === 0 ? 2 : 1, LAMPS[(k + 3) % 8], id, ty + 0.2);
        if (i % 2 === 0) lantern(A, cx * R * 0.82, ty - 0.62, cz * R * 0.82, 0.24, 0.42, i % 4 === 0 ? 4 : 5, i % 4 === 0 ? C.lampRose : C.lampGold, id, ty + 0.35, 3, -a + Math.PI / 2); }
      A.lod(8 + 6); A.tube([0, ty - 0.1, 0], [0, ty + 0.12, 0], 0.56, 0.5, 8, C.gold, { both: true });
    }
    A.lod(8 + 7); lantern(A, 0, H + 0.95, 0, 0.72, 1.3, 0, C.lampOrange, id, H + 1.9); A.lod(8 + 6); PK.cut(A.sheet(true), PK.shape.star(8, 0.45), PK.place([0, H + 2.05, 0], [0, 1, 0], [1, 0, 0.6], 0.9), C.gold, { edge: 0.3 });
   
    return bucket(p, ctx, A);
  },
});

// ------------------------------------------------------------------ westlpole: a post with one big lantern on an arm (no real light: a drawn pool)
P.register('westlpole', {
  baked: true,
  build(p, mk, ctx) {
    const A = Acc().frame(p.x, ground(ctx.island, p.x, p.z, p.y || 0), p.z, p.rot || 0), id = lightId('always');
    A.lod(8 + 6); A.box(0, 0.1, 0, 0.7, 0.4, 0.7, C.stoneCard, 0, 0.8); A.tube([0, 0.2, 0], [0, 4.9, 0], 0.13, 0.1, 6, C.vermilion, { col2: C.lampRed }); octa(A, 0, 5.05, 0, 0.16, 0.2, C.gold);
    { let u = [0, 4.0, 0]; for (const v of [[0.5, 4.45, 0], [1.0, 4.75, 0], [1.45, 4.8, 0], [1.62, 4.62, 0]]) { A.beam(u, v, 0.07, 0.18, C.gold); u = v; } }
    A.lod(8 + 7); lantern(A, 1.25, 3.85, 0, 0.42, 0.86, 1, C.lampOrange, id, 4.76);
    glowPool(A, 1.25, 3.4, 0, 7.5, 0.9, id);
    return bucket(p, ctx, A);
  },
});

// ------------------------------------------------------------------ [look] westtea: a low tea table under the lantern tree and its drum stools (p.stools: [x, z] world), laid for guests who have not come yet
const TEA = [['rose', 'cream'], ['azure', 'white'], ['lampGold', 'wallWhite'], ['coral', 'cream'], ['lampLilac', 'white'], ['leafB', 'cream'], ['iceA', 'white']];
P.register('westtea', {
  baked: true,
  build(p, mk, ctx) {
    const T = TEA[(p.v | 0) % TEA.length], c = C[T[0]] || C.rose, w = C[T[1]] || C.cream, cd = mixc(c, C.walnut, 0.28), y = p.y + 0.08, A = Acc().frame(p.x, y, p.z, p.rot || 0), k = p.small ? 0.72 : 1;
    // the table: a drum of card with cut windows, a wide top, a printed ring on it
    A.lod(8 + 6); A.rings(0, 0, 0, [[0.4 * k, 0], [0.44 * k, 0.05], [0.33 * k, 0.09], [0.33 * k, 0.4], [0.62 * k, 0.45], [0.62 * k, 0.5]], 10, (j, i) => (j === 0 || j === 4 ? cd : j === 2 ? (i & 1 ? w : c) : j === 1 ? w : cd));
    A.disc(0, 0.5, 0, 0.62 * k, 10, w); A.lod(8 + 4); A.disc(0, 0.504, 0, 0.5 * k, 10, c); A.disc(0, 0.508, 0, 0.44 * k, 10, w);
    // a pot with a spout and a strip for a handle, a cup in front of every stool
    { const px = 0.06, pz = -0.05; A.rings(px, 0.51, pz, [[0.07, 0], [0.115, 0.05], [0.105, 0.12], [0.05, 0.16], [0.02, 0.165], [0.025, 0.195], [0, 0.205]], 8, (j, i) => (j > 3 ? C.gold : i & 1 ? c : mixc(c, C.white, 0.35))); A.beam([px + 0.1, 0.57, pz], [px + 0.19, 0.66, pz], 0.026, 0.03, cd); let u = [px - 0.09, 0.63, pz]; for (const v of [[px - 0.17, 0.66, pz], [px - 0.18, 0.59, pz], [px - 0.1, 0.55, pz]]) { A.beam(u, v, 0.03, 0.016, cd); u = v; } }
    for (const q of p.stools || []) {
      const dx = q[0] - p.x, dz = q[1] - p.z, l = Math.hypot(dx, dz) || 1, lx = A.c * dx - A.s * dz, lz = A.s * dx + A.c * dz, r = 0.42 * k;
      A.lod(8 + 4); A.rings(lx / l * r, 0.51, lz / l * r, [[0.028, 0], [0.05, 0.06]], 7, (j, i) => (i & 1 ? C.white : C.silver), { two: 1 });
      A.lod(8 + 6); A.rings(lx, 0, lz, [[0.17, 0], [0.225, 0.09], [0.235, 0.17], [0.225, 0.25], [0.18, 0.33]], 8, (j, i) => (j === 0 || j === 3 ? cd : i & 1 ? w : c)); A.disc(lx, 0.33, lz, 0.18, 8, mixc(w, c, 0.25));
    }
    return bucket(p, ctx, A);
  },
});

// ------------------------------------------------------------------ westcovbridge: a roofed bridge (风雨桥) over the gully
P.register('westcovbridge', {
  baked: true,
  build(p, mk, ctx) {
    const a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz) - Math.PI / 2;
    const A = Acc().frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, yaw), w = p.w || 3.4, hl = L / 2, hw = w / 2, id = lightId('always');
    A.lod(8 + 7);   // local +x runs along the bridge
    A.box(0, -0.3, 0, L + 1, 0.4, w + 0.4, C.cedar); A.tag(MAT.board); A.uFn = (x) => -1 - (64 + x); A.quadUp([-hl - 0.3, -0.02, -hw], [hl + 0.3, -0.02, -hw], [hl + 0.3, -0.02, hw], [-hl - 0.3, -0.02, hw], C.straw); A.uFn = null; A.tag(MAT.card);
    for (const sz of [-1, 1]) A.box(0, -0.8, sz * (hw - 0.3), L + 1.6, 0.5, 0.3, C.timber);
    const n = Math.max(3, Math.round(L / 2.3)); A.lod(8 + 6);
    for (let i = 0; i <= n; i++) { const x = -hl + L * i / n; for (const sz of [-1, 1]) { A.tube([x, -0.1, sz * hw], [x, 2.75, sz * hw], 0.12, 0.11, 6, C.vermilion, { col2: C.lampRed }); if (i < n) { rail(A, [x + 0.12, 0.05, sz * hw], [x + L / n - 0.12, 0.05, sz * hw], 0.78, i & 1 ? 7 : 6, 6, 0.36); A.box(x + L / n / 2, 0.88, sz * hw, L / n, 0.08, 0.18, C.cedar); rail(A, [x + 0.12, 2.2, sz * hw], [x + L / n - 0.12, 2.2, sz * hw], 0.4, 7, 1, 0.3); } } }
    A.lod(8 + 7); gable(A, 0, 2.75, 0, L + 0.4, w, 0.75, 0.5, 1.3, C.tileTeal, C.cream);
    { const F = FACE(1.25, hw * 0.82); for (const f of ['front', 'back', 'left', 'right']) { const q = F[f], H = [-q.L + 0.2, q.L - 0.2, 3.35, 4.15]; wall(A, q, -q.L, q.L, 3.0, 4.3, C.white, H); win(A, q, H, { lid: id, lit: 0.8, pat: 3, trim: 1, wall: C.white }); } }
    hip(A, 0, 4.25, 0, 2.6, w * 0.86, 0.75, 0.6, 1.4, 0, C.roofPlum); A.tube([0, 5.6, 0], [0, 5.9, 0], 0.14, 0.08, 6, C.gold); ball(A, 0, 6.08, 0, 0.22, [C.gold, C.lampGold, C.goldD], 0.2);
    for (const sx of [-1, 0, 1]) lantern(A, sx * hl * 0.6, 2.05, 0, 0.3, 0.54, sx ? 0 : 2, sx ? C.lampOrange : C.lampRose, id, 2.75);
    glowPool(A, 0, 1.6, 0, hl + 2, 0.5, id);
    return bucket(p, ctx, A);
  },
});

// ------------------------------------------------------------------ weststeps: one stair flight of the town: folded treads between two kerbs
P.register('weststeps', {
  baked: true,
  build(p, mk, ctx) {
    const a = [p.x, p.y, p.z], b = [p.to.x, p.to.y, p.to.z], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), n = p.steps || 12, w = p.w || 3.4;
    const A = Acc().frame(a[0], a[1], a[2], Math.atan2(dx, dz)), rise = (b[1] - a[1]) / n, run = L / n, hw = w / 2;
    A.lod(8 + 7);
    for (let i = 0; i < n; i++) {   // one zig-zag sheet: a printed riser, a cream tread with a pale lip
      const z = run * i, y = rise * i, y1 = y + rise, tc = i & 1 ? C.paving : mixc(C.paving, C.pavingD, 0.6), rk = [C.tileTeal, C.lampRose, C.roofMist, C.lampGold][i % 4];
      A.quad([hw, y - 0.02, z], [-hw, y - 0.02, z], [-hw, y1, z], [hw, y1, z], mixc(rk, C.cream, 0.45), [0.8, 0.8, 1, 1]); A.quadUp([-hw, y1, z - 0.05], [hw, y1, z - 0.05], [hw, y1, z + run + 0.02], [-hw, y1, z + run + 0.02], tc);
      A.lod(8 + 4); A.quad([hw, y1 - 0.05, z - 0.05], [-hw, y1 - 0.05, z - 0.05], [-hw, y1, z - 0.05], [hw, y1, z - 0.05], RIM); A.lod(8 + 7);
    }
    for (const sx of [-1, 1]) { A.beam([sx * (hw + 0.18), 0.2, -0.2], [sx * (hw + 0.18), b[1] - a[1] + 0.25, L + 0.2], 0.34, 0.45, C.stoneCard); for (const [y, z] of [[0.55, -0.1], [b[1] - a[1] + 0.55, L + 0.1]]) { A.box(sx * (hw + 0.18), y, z, 0.5, 0.9, 0.5, C.stoneCard, 0, 0.85); A.lod(8 + 6); octa(A, sx * (hw + 0.18), y + 0.66, z, 0.2, 0.24, C.lampRed); A.lod(8 + 7); } }
    return bucket(p, ctx, A);
  },
});

// ------------------------------------------------------------------ westwall: the face of a terrace riser: pale stone card, piers, banners, vines, lit niches, a coping
P.register('westwall', {
  baked: true,
  build(p, mk, ctx) {
    const T = WB.world.lanterns; if (!T) return null;
    if (p.sq) {   // the cut round the square and the bank below it: a battered facing of stone card laid on the slope, a pale coping at its upper edge
      const B = Acc().frame(0, 0, 0, 0), isl = ctx.island, G = (x, z) => ground(isl, x, z, -1e4), Q = T.square, n = Math.max(2, Math.round((p.ph1 - p.ph0) * Q.r / 2)), rr = [15.05, 15.9, 16.8, 17.7, 18.7], cs = [C.stoneCard, mixc(C.stoneCard, C.rose, 0.3), mixc(C.stoneCard, C.mist, 0.4)];
      const at = (i, j) => { const a = p.ph0 + (p.ph1 - p.ph0) * i / n, g = (r) => G(Q.x + Math.sin(a) * r, Q.z + Math.cos(a) * r), r = rr[j], y = Math.max(g(r), g(r + 0.45), g(r - 0.45)); return [Q.x + Math.sin(a) * r, (y > -1e3 ? y : p.y || 0) + 0.12, Q.z + Math.cos(a) * r]; };
      for (let i = 0; i < n; i++) { const c = cs[(i >> 1) % 3]; for (let j = 0; j < 4; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], flat = Math.abs(q[0][1] - q[3][1]) + Math.abs(q[1][1] - q[2][1]) < 0.5; B.lod(8 + 7); if (!flat) { B.tag(MAT.stone); B.uFn = (x, y, z) => -1 - (1000 + Math.atan2(x - Q.x, z - Q.z) * Q.r); B.quadUp(q[0], q[1], q[2], q[3], c); B.uFn = null; B.tag(MAT.card); } }
        const e = p.up ? 4 : 0, a = at(i, e), b = at(i + 1, e); B.lod(8 + 6); B.beam([a[0], a[1] + 0.08, a[2]], [b[0], b[1] + 0.08, b[2]], 0.5, 0.26, i & 1 ? C.paving : C.white); }
      return bucket(p, ctx, B);
    }
    const A = Acc().frame(0, 0, 0, 0), k = p.k, S = T.summit, y0 = T.Y(k) - 0.4, y1 = T.Y(k - 1) + 0.04;
    const R = (ph) => T.bnd(k, ph) + 0.98, pt = (ph, rr) => [S.x + Math.sin(ph) * rr, S.z + Math.cos(ph) * rr], cA = [C.stoneCard, mixc(C.stoneCard, C.rose, 0.35), mixc(C.stoneCard, C.mist, 0.45)][k % 3];
    let ph = p.ph0, dist = 0, next = 2.2 + 3 * h2(k, Math.round(p.ph0 * 99), 3), nd = 0;
    while (ph < p.ph1) {
      const rho = R(ph), len = 2.2, ph2 = Math.min(p.ph1, ph + len / rho), a = pt(ph, R(ph)), b = pt(ph2, R(ph2)), hd = Math.abs(Math.round(ph * 997));
      A.lod(8 + 7); A.tag(MAT.stone); A.uFn = (x, y, z) => -1 - (1000 + Math.atan2(x - S.x, z - S.z) * rho);
      A.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1 - 0.03, b[1]], [a[0], y1 - 0.03, a[1]], cA, [0.8, 0.8, 1, 1]); A.uFn = null; A.tag(MAT.card);
      const ai = pt(ph, T.bnd(k, ph) - 1.7), bi = pt(ph2, T.bnd(k, ph2) - 1.7), ao = pt(ph, R(ph) + 0.16), bo = pt(ph2, R(ph2) + 0.16);   // coping: a slab that steps out over the face, its cut edge pale
      A.quadUp([ao[0], y1, ao[1]], [ai[0], y1, ai[1]], [bi[0], y1, bi[1]], [bo[0], y1, bo[1]], hd & 1 ? C.paving : C.pavingD); A.quad([ao[0], y1 - 0.24, ao[1]], [bo[0], y1 - 0.24, bo[1]], [bo[0], y1, bo[1]], [ao[0], y1, ao[1]], RIM); A.quad([a[0], y1 - 0.24, a[1]], [b[0], y1 - 0.24, b[1]], [bo[0], y1 - 0.24, bo[1]], [ao[0], y1 - 0.24, ao[1]], C.stoneCardD);
      dist += len;
      if (dist >= next && ph2 < p.ph1 - 1.4 / rho) {
        next = dist + 4.2 + 2.6 * h2(hd, k, 5); const m = (ph + ph2) / 2, q = pt(m, (R(ph) + R(ph2)) / 2 + 0.02), F = { ox: q[0], oz: q[1], ux: Math.cos(m), uz: -Math.sin(m), nx: Math.sin(m), nz: Math.cos(m), L: 1 }, u = Math.floor(h2(hd, k, 7) * 5), acc = ACC[(nd++ + k) % 6];
        A.lod(8 + 6);
        if (u === 0) { A.tag(MAT.card); const l = 4.4, c = h2(hd, 2, 9) < 0.5 ? C.cream : C.straw; A.quad2(fp(F, -0.6, y1 - 0.4 - l, 0.12), fp(F, 0.6, y1 - 0.4 - l, 0.12), fp(F, 0.6, y1 - 0.4, 0.12), fp(F, -0.6, y1 - 0.4, 0.12), acc); A.quad(fp(F, -0.46, y1 - 0.4 - l * 0.96, 0.13), fp(F, 0.46, y1 - 0.4 - l * 0.96, 0.13), fp(F, 0.46, y1 - 0.62, 0.13), fp(F, -0.46, y1 - 0.62, 0.13), c); for (let i = 0; i < 3; i++) PK.cut(A.sheet(), [PK.shape.sakura(), PK.shape.star(8, 0.5), PK.shape.scallop(8, 0.18, 2)][(hd + i) % 3], PK.place(fp(F, 0, y1 - 1.3 - i * 1.25, 0.15), [0, 1, 0], [F.nx, 0, F.nz], 0.74), i & 1 ? C.gold : acc, { edge: 0.1, ao: 1 }); A.tag(MAT.card); A.beam(fp(F, -0.7, y1 - 0.38, 0.12), fp(F, 0.7, y1 - 0.38, 0.12), 0.07, 0.09, C.gold); }
        else if (u === 1 || u === 4) { for (let i = 0; i < 3; i++) vine(A, F, (i - 1) * 0.55, y1 - 0.1, 2.4 + 3.4 * h2(hd, i, 11), hd + i, C.leafA, C.leafB, i === 1 ? C.lampRose : null); }
        else if (u === 2) flower(A, fp(F, 0, (y0 + y1) / 2 + 0.6, 0.04), [F.nx, 0, F.nz], 2.3, acc, 12, C.cream);
        else { const id = lightId('always'), H = [-0.5, 0.5, y0 + 2.2, y0 + 3.6]; win(A, F, H, { lid: id, lit: 1.1, pat: 5, trim: 0, wall: cA, deep: -0.05, cell: 0.5 }); for (const sg of [-1, 1]) strip(A, F, sg * 0.58 - 0.09, sg * 0.58 + 0.09, y0 + 2.1, y0 + 3.7, 0.12, C.white); strip(A, F, -0.74, 0.74, y0 + 3.6, y0 + 3.82, 0.16, C.white); strip(A, F, -0.7, 0.7, y0 + 1.98, y0 + 2.2, 0.2, C.white); A.lod(8 + 7); lantern(A, ...fp(F, 0, y0 + 2.8, 0.3), 0.26, 0.46, 4, LAMPS[nd % 8], id, y0 + 3.6); const g = fp(F, 0, 0, 1.2); GLOWQ.push(0, g[0], y0 + 2.6, g[2], 5, 0.5, id, 1, g[0], y0 + 2.8, g[2], 1.0, 0.9, id); }
      } else if ((Math.round(dist / len) + k) % 5 === 0) { A.lod(8 + 7); const m = ph2, q = pt(m, R(ph2)), F = { ox: q[0], oz: q[1], ux: Math.cos(m), uz: -Math.sin(m), nx: Math.sin(m), nz: Math.cos(m) }; fbox(A, F, -0.36, 0.36, y0, y1 - 0.24, 0, 0.24, mixc(cA, C.white, 0.4)); }   // a pier of folded card
      ph = ph2;
    }
    return bucket(p, ctx, A);
  },
});
// ------------------------------------------------------------------ westpave: the paving of the lanes and the square: cream card cut in squares (baked, no shadow)
P.register('westpave', {
  baked: true,
  build(p, mk, ctx) {
    const T = WB.world.lanterns; if (!T) return null;
    const A = Acc().frame(0, 0, 0, 0), isl = ctx.island, S = T.summit, seed = (p.seed || 1) * 31 + 7, G = (x, z) => ground(isl, x, z, -1e4);
    const pt = (ph, rr) => [S.x + Math.sin(ph) * rr, S.z + Math.cos(ph) * rr], bedC = mixc(C.pavingD, C.stoneCardD, 0.55);
    const lay = (q, lift, col) => { const ys = q.map(([x, z]) => G(x, z)); if (Math.min(...ys) < -1e3 || Math.max(...ys) - Math.min(...ys) > 0.8) return;   // a slab that would climb the bank beside the lane is not laid
      const v = q.map(([x, z], i) => [x, ys[i] + lift, z]); A.quadUp(v[0], v[1], v[2], v[3], col); };
    const tone = (a, b) => { const h = h2(a, b, seed); return (a + b) & 1 ? mixc(C.paving, C.pavingD, 0.3 + 0.35 * h) : mixc(C.wallWhite, C.wallCream, 0.3 + 0.5 * h); };
    if (p.sq) {   // rings round the lantern tree: every fourth one printed in the town's teal and rose
      const Cc = T.square, tx = p.tx, tz = p.tz, R0 = 2.1, R1 = Cc.r - 0.6, ring = 1.25, arc = (r0, r1, a0, a1) => [[tx + Math.cos(a0) * r0, tz + Math.sin(a0) * r0], [tx + Math.cos(a0) * r1, tz + Math.sin(a0) * r1], [tx + Math.cos(a1) * r1, tz + Math.sin(a1) * r1], [tx + Math.cos(a1) * r0, tz + Math.sin(a1) * r0]];
      let ri = 0;
      for (let r0 = R0; r0 < R1 - 0.3; r0 += ring, ri++) {
        const r1 = Math.min(R1, r0 + ring), n = Math.max(8, Math.round(TAU * (r0 + r1) / 2 / 1.35)) & ~1, acc = ri % 4 === 2, off = (ri % 2) * Math.PI / n, g = 0.02;
        A.lod(8 + 7); for (let j = 0; j < n; j++) { const a0 = off + TAU * j / n + g / r0, a1 = off + TAU * (j + 1) / n - g / r0; lay(arc(r0 + g, r1 - g, a0, a1), 0.08, acc ? (j & 1 ? mixc(C.tileTeal, C.cream, 0.55) : mixc(C.lampRose, C.cream, 0.62)) : tone(ri, j)); }
        A.lod(8 + 6); for (let j = 0; j < 28; j++) lay(arc(r0, r1, TAU * j / 28, TAU * (j + 1) / 28), 0.045, bedC);
      }
      A.lod(8 + 7); for (let j = 0; j < 48; j++) lay(arc(R1, R1 + 0.4, TAU * j / 48, TAU * (j + 1) / 48), 0.1, j & 1 ? C.tileTeal : C.cream);
      return bucket(p, ctx, A);
    }
    const k = p.k, inner = (ph) => T.bnd(k, ph) + p.a, outer = (ph) => (k < 7 ? Math.min(T.bnd(k + 1, ph), T.rimR(ph) - 1) : T.rimR(ph) - 0.6) - p.b;
    let ph = p.ph0, row = 0;
    while (ph < p.ph1) {
      const rm = (inner(ph) + outer(ph)) / 2, ph2 = ph + Math.min(p.ph1 - ph, 1.3 / rm), i0 = inner(ph), o0 = outer(ph), i1 = inner(ph2), o1 = outer(ph2), W0 = o0 - i0, W1 = o1 - i1;
      if (W0 > 1.2 && W1 > 1.2) {
        const n = Math.max(1, Math.round((W0 + W1) / 2 / 1.3)), g = 0.02;
        A.lod(8 + 3); lay([pt(ph, i0), pt(ph, o0), pt(ph2, o1), pt(ph2, i1)], 0.08, tone(row, 0));
        A.lod(8 + 4); lay([pt(ph, i0 - 0.03), pt(ph, o0 + 0.03), pt(ph2, o1 + 0.03), pt(ph2, i1 - 0.03)], 0.045, bedC);
        for (let j = 0; j < n; j++) { const f0 = j / n, f1 = (j + 1) / n; lay([pt(ph + g / rm, i0 + W0 * f0 + g), pt(ph + g / rm, i0 + W0 * f1 - g), pt(ph2 - g / rm, i1 + W1 * f1 - g), pt(ph2 - g / rm, i1 + W1 * f0 + g)], 0.08, tone(row, j)); }
        A.lod(8 + 6); for (const sg of [0, 1]) { const a0 = sg ? o0 + 0.03 : i0 - 0.33, a1 = sg ? o1 + 0.03 : i1 - 0.33; lay([pt(ph, a0), pt(ph, a0 + 0.3), pt(ph2, a1 + 0.3), pt(ph2, a1)], 0.1, row & 1 ? C.tileTeal : C.cream); }   // a two-ink border along both edges
      }
      ph = ph2; row++;
    }
    return bucket(p, ctx, A);
  },
});

// ================================================================== WB.westGlow — the town's drawn light (round 6c)
// No real lights: pools of lamplight drawn as screen-space decals (the scene's depth → the lit surface, its facing, a
// falloff, times the paper's own colour read back from the scene; none by day), and the steam of the kettles (curls of tracing paper, lit warm
// near the lamp). From far the town is lit by its windows and lanterns alone: no soft glow in the air [orch] 8s.
// Builders queue entries in GLOWQ [kind, x, y, z, r, I, lightId] (kind 0 pool · 2 steam emitter). One draw per program.
const V = WB.view, GLOWC = WB.colour.lamp([0.83, 0.16, 70], 0.6);   // the lamps' light of the colour script
if (V && V.addModule) {
  const MAXP = 160, MAXS = 512;
  const GL = { n: 0, pool: [], steam: [], lev: null };
  let g = null, poolI = null, sprI = null, poolMesh = null, sprMesh = null, nP = 0, nS = 0;
  const poolData = new Float32Array(MAXP * 8), sprData = new Float32Array(MAXS * 12);
  const pick = { n: 0, i: new Int32Array(MAXP), d: new Float32Array(MAXP) };
  const QUADM = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), bounds: { min: [-1, -1, 0], max: [1, 1, 0] } };
  const POOL_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aB;     // xyz lamp, w radius
layout(location=5) in vec4 aK;     // rgb light (HDR), w unused
out vec4 vB; out vec4 vK;
void main() {
  vB = aB; vK = aK;
  vec4 cv = uView * vec4(aB.xyz, 1.0);
  cv.xy += aPos.xy * aB.w * 1.1;
  cv.z = min(cv.z + aB.w * 1.1, -uCamPos.w * 1.5);   // toward the camera, never behind the near plane
  gl_Position = uProj * cv;
}`;
  const POOL_FS = `
#include <frame>
#include <textures>
#include <fog>
in vec4 vB; in vec4 vK;
out vec4 oColor;
void main() {
  float d01 = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r;
  if (d01 >= 1.0) discard;
  vec3 P = wbWorldPos(gl_FragCoord.xy * uScreen.zw, d01);
  vec3 L = vB.xyz - P; float d = length(L), q = d / vB.w;
  if (q >= 1.0) discard;
  vec3 Nn = cross(dFdx(P), dFdy(P)); float ln = length(Nn);
  vec3 N = ln > 1e-8 ? Nn / ln : vec3(0.0, 1.0, 0.0);
  if (dot(N, uCamPos.xyz - P) < 0.0) N = -N;
  float lam = max(dot(N, L / max(d, 1e-3)), 0.0) * 0.85 + 0.15;
  float att = (1.0 - q * q); att *= att;
  att *= 0.3 + 0.35 / (1.0 + d * d * 0.1);           // closer to the lamp: brighter (a pool, not a flat disc)
  // what the lamp falls on: the paper's own colour, read back from the scene (its light divided out). A red scarf stays red under a lamp.
  vec3 al = texelFetch(uSceneColor, ivec2(gl_FragCoord.xy), 0).rgb / max(0.8 * uSkyAmb.rgb + 0.3 * uGroundAmb.rgb + 0.12 * uMoonColor.rgb, vec3(1e-3));
  float m = max(al.r, max(al.g, al.b)); al *= mix(0.40, 0.95, smoothstep(0.05, 1.0, m)) / max(m, 1e-3);
  vec3 o = vK.rgb * al * (1.5 * att * lam * (1.0 - wbFogAmount(P)) * wbGlowGain() * wbNight());
  oColor = vec4(o / (1.0 + 0.35 * dot(o, vec3(0.3, 0.6, 0.1))), 0.0);   // two lamps side by side do not burn the paper white
}`;
  const SPR_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aS;     // xyz, w radius (m)
layout(location=5) in vec4 aC;     // r 1 / how far it is folded open, g its turn, a opacity
layout(location=6) in vec4 aP;     // w warm share
out vec2 vQ; out vec4 vC; out vec4 vP2;
void main() {
  vQ = aPos.xy; vC = aC; vP2 = aP;
  vec4 cv = uView * vec4(aS.xyz, 1.0);
  cv.xy += aPos.xy * aS.w;
  gl_Position = uProj * cv;
}`;
  const SPR_FS = `
#include <frame>
in vec2 vQ; in vec4 vC; in vec4 vP2;
out vec4 oColor;
void main() {
  // steam: a curl cut from tracing paper (8r), its rim paler, one spiral printed on it; the lamp's warmth near the kettle
  float sd = vC.g, cs = cos(sd), sn = sin(sd); vec2 q = mat2(cs, sn, -sn, cs) * vQ * vec2(vC.r, 1.0);
  float d = min(length(q - vec2(-0.34, -0.10)) - 0.36, min(length(q - vec2(0.32, -0.16)) - 0.32, length(q - vec2(0.02, 0.18)) - 0.46));
  float fw = max(fwidth(d), 1e-3), a = smoothstep(0.7 * fw, -0.7 * fw, d); if (a < 0.01) discard;
  float rim = smoothstep(-0.10 - fw, -0.06, d); vec2 c = q - vec2(0.02, 0.16); float rr = length(c), sp = abs(fract(atan(c.y, c.x) / 6.2832 - rr * 2.6) - 0.5);
  float ln = smoothstep(0.42 - fw, 0.45, sp) * step(rr, 0.36) * (1.0 - smoothstep(0.05, 0.12, fw));
  vec3 lit = 0.62 * (uSkyAmb.rgb + uGroundAmb.rgb) + 0.20 * uMoonColor.rgb + vec3(1.0, 0.62, 0.34) * vP2.w * 0.35 * wbGlowGain();
  a *= vC.a * (0.62 + 0.30 * rim + 0.18 * ln);
  oColor = vec4(lit * 0.66 * a, a);
}`;
  const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function absorb() {
    while (GL.n < GLOWQ.length) {
      const o = GL.n, kd = GLOWQ[o], e = { x: GLOWQ[o + 1], y: GLOWQ[o + 2], z: GLOWQ[o + 3], r: GLOWQ[o + 4], I: GLOWQ[o + 5], id: GLOWQ[o + 6], ph: ((GLOWQ[o + 1] * 7.13 + GLOWQ[o + 3] * 3.7) % 6.283) };
      (kd === 0 ? GL.pool : GL.steam).push(e); GL.n += 7;
    }
  }
  const lvl = (id) => (GL.lev && id ? GL.lev[id] : 1);
  const flick = (t, ph) => 0.9 + 0.06 * Math.sin(t * 9.7 + ph * 5.1) + 0.04 * Math.sin(t * 15.3 + ph * 2.3);
  const spr = (x, y, z, r, cr, cg, cb, a, shape, minPx, fall, warm) => { if (nS >= MAXS) return; const o = nS++ * 12; sprData[o] = x; sprData[o + 1] = y; sprData[o + 2] = z; sprData[o + 3] = r; sprData[o + 4] = cr; sprData[o + 5] = cg; sprData[o + 6] = cb; sprData[o + 7] = a; sprData[o + 8] = shape; sprData[o + 9] = minPx; sprData[o + 10] = fall; sprData[o + 11] = warm; };
  WB.westGlow = { gain: 1, _dbg: { pool: true, spr: true }, _state: () => ({ pools: GL.pool.length, steam: GL.steam.length, drawnPools: nP, drawnSprites: nS }) };
  V.addModule({
    name: 'westglow', slot: 'westglow', order: 23,
    init(gg) {
      g = gg; GL.lev = WB.props && WB.props._state ? WB.props._state().levels : null;
      poolI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], MAXP); sprI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], MAXS);
      poolMesh = g.mesh(QUADM, { instances: poolI }); sprMesh = g.mesh(QUADM, { instances: sprI });
      g.program('westglow.pool', POOL_VS, POOL_FS); g.program('westglow.spr', SPR_VS, SPR_FS);
    },
    update(frame) {
      if (GL.n < GLOWQ.length) absorb();
      nP = 0; nS = 0;
      if (!GL.pool.length && !GL.steam.length) return;
      if (!GL.lev && WB.props && WB.props._state) GL.lev = WB.props._state().levels;
      const ex = frame.eye[0], ey = frame.eye[1], ez = frame.eye[2], t = frame.time, maxP = frame.q.index === 0 ? 6 : frame.q.index === 1 ? 24 : 48;   // [look2] 7a: pools are additive full-screen-ish quads (no HSR): few on low
      const poolD = frame.q.index === 0 ? 60 : frame.q.index === 1 ? 120 : 200;   // [look2] 7a: no lamp pools beyond 60 m on low (the far glows carry the light there)
      // pools: the nearest visible ones
      pick.n = 0;
      const night = frame.env.sky[14];   // by day the lamps do not light the walls: no pools at all
      if (night > 0.02) for (let i = 0; i < GL.pool.length; i++) {
        const e = GL.pool[i], dx = e.x - ex, dy = e.y - ey, dz = e.z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > poolD || !frame.cullSphere(e.x, e.y, e.z, e.r)) continue;
        if (pick.n < maxP) { pick.i[pick.n] = i; pick.d[pick.n] = d; pick.n++; }
        else { let wi = 0; for (let k = 1; k < maxP; k++) if (pick.d[k] > pick.d[wi]) wi = k; if (d < pick.d[wi]) { pick.i[wi] = i; pick.d[wi] = d; } }
      }
      for (let k = 0; k < pick.n; k++) {
        const e = GL.pool[pick.i[k]], lv = lvl(e.id); if (lv <= 0.001) continue;
        const f = WB.westGlow.gain * flick(t, e.ph) * Math.min(1.6, lv) * e.I * 0.35 * 7.0 * 1.8 * (1 - sst(poolD * 0.65, poolD, pick.d[k])), o = nP++ * 8;   // [town] 7b: × 1.8, r × 1.2: a lamp's pool outshines a moonlit wall
        poolData[o] = e.x; poolData[o + 1] = e.y; poolData[o + 2] = e.z; poolData[o + 3] = e.r * 1.2; poolData[o + 4] = GLOWC[0] * f; poolData[o + 5] = GLOWC[1] * f; poolData[o + 6] = GLOWC[2] * f; poolData[o + 7] = 0;
      }
      // steam: five cut curls per kettle, rising 3.4 m, drifting down the wind; each folds open over the spout and folds shut at the top
      const wd = frame.env && frame.env.windDir ? frame.env.windDir : null, wx = wd ? wd[0] : 0.8, wz = wd ? wd[1] : 0.6;
      for (const e of GL.steam) {
        const dx = e.x - ex, dz = e.z - ez; if (dx * dx + dz * dz > 160 * 160 || !frame.cullSphere(e.x, e.y + 1.5, e.z, 3)) continue;
        for (let k = 0; k < 5; k++) { const u = (t * 0.17 + k / 5 + e.ph * 0.1) % 1, rise = 0.1 + u * 3.4, drift = u * u * 1.6 + 0.12 * Math.sin(t * 0.7 + k * 2.1), op = sst(0, 0.16, u) * (1 - sst(0.72, 1, u));
          spr(e.x + wx * drift, e.y + rise, e.z + wz * drift, 0.24 + 0.46 * u, 1 / Math.max(op, 0.04), 0.35 * Math.sin(t * 0.5 + k * 1.7), 0, 0.85 * Math.min(1, e.I * 1.2), 1, 0, 2.4, Math.max(0, 1 - u * 1.6)); }
      }
      if (nP) poolI.update(poolData, nP);
      if (nS) sprI.update(sprData, nS);
    },
    transparent(pass) {
      void pass;
      const D = WB.westGlow._dbg;   // [look2] 7a: cost toggles
      if (nP && D.pool) { g.state({ blend: 'add', depthTest: false, depthWrite: false, cull: 'none' }); g.program('westglow.pool', POOL_VS, POOL_FS).use(); poolMesh.draw(nP); }
      if (nS && D.spr) { g.state({ blend: 'premul', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none' }); g.program('westglow.spr', SPR_VS, SPR_FS).use(); sprMesh.draw(nS); }
    },
    dispose() { if (poolMesh) { poolMesh.dispose(); sprMesh.dispose(); poolI.dispose(); sprI.dispose(); } poolMesh = null; },
  });
}
})(typeof globalThis !== 'undefined' ? globalThis : this);
