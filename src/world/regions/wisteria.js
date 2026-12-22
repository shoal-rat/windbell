/* Region: 紫藤古桥 (wisteria). Seven islets in a loose arc, strung on an old stone bridge of which three spans are gone.
   Real places and what we take from each (DESIGN §4.2; notes in docs/api/west.md):
   · Ashikaga's great wisteria — racemes 1–1.8 m long hanging from wide flat trellises at ≈ 2.5–3 m, violet, white and
     pale pink plants side by side, an old trunk that is a braid of stems; at night lit and doubled in still water.
   · Ta Prohm, Angkor — sandstone galleries held together by the roots that broke them, stone gone green, roofs fallen in.
   · Chinese multi-arch stone bridges (宝带桥, 十七孔桥) — round arches with voussoir rings, low parapets of posts and panels.
   Logic: the islets once stood in a lake and the bridge crossed it on piers; the lake drained into the cloud sea and the
   piers now hang in the air, ending in roots. Three spans are cut clean (a stroke from above, not a collapse — the notes
   say who). Wisteria planted on the bridge never learnt it was broken and keeps climbing toward the other side.
   Layout: I0 the bridgehead terrace (east; the 鹊桥 lands 50 m east of it) → I6 (west). Standing spans S01 S23 S56 and the
   arch over I3's pool; gone S12 S34 S45 (one broken stub at each gap). I3 pool + arch (bell under it), I4 the roofless
   hall with a giant braided wisteria through it, I5 the loom pavilion (织女) over a mirror pool, S56 a raceme tunnel
   (bell inside). Magic: the racemes glow softly at night. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v, T = (k) => root.WB.text.t(k);
const { smooth, hash2, noise2, fbm2 } = M;
const REG = W.get('region', 'wisteria');
const CX = REG.x, CZ = REG.z;

// ---------------------------------------------------------------- the bridge profile: one straight span (or a broken stub) as an island
// isl.span = {L (half length), W (half width), deck (world y), arches:[{c, R, rise}], pier (m a pier hangs below the springing),
//   abut (m of solid end at −x / +x), broken (0 | 1: the +x end is broken off at an arch crown)}. Local +x runs along the span.
// isl.y = deck − RIM (the rim plane: the side faces meet there); every arch crown sits CROWN under it, so top ≥ rim ≥ soffit.
// Where a span lies over one of its islets (span.on) its underside follows that islet's top, so the two never overlap in
// solid: the abutment slab rests on the causeway, whose ground is levelled at the rim plane (a step of RIM at each end).
const CROWN = 0.3, RIM = 0.6, so = {};
W.profile('westbridge', {
  shape(isl, lx, lz, out) {
    const S = isl.span, az = Math.abs(lz), s = isl.seed;
    let mL = S.L - Math.abs(lx);
    if (S.broken && lx > 0) mL += 1.1 * noise2(lz * 0.9 + 3.1, 0.5, s) + 0.6 * noise2(lz * 2.7, 1.7, s + 3) - 0.6;   // a jagged break
    const mW = S.W - az, m = Math.min(mW, mL);
    out.m = m;
    if (m <= 0) { out.h = 0; out.d = 0; return out; }
    const e = smooth(0, 0.42, m);
    // deck: level, a faint crown across, sagging a little toward a broken end
    let h = (S.deck - isl.y) - 0.06 * (az / S.W) * (az / S.W);
    if (S.broken && lx > 0) h -= 0.5 * smooth(S.L - 4, S.L, lx);
    out.h = h * e;
    // underside: arches (soffit) or piers / abutments hanging below the springing
    let d = -1;
    for (let i = 0; i < S.arches.length; i++) {
      const A = S.arches[i], q = (lx - A.c) / A.R;
      if (q > -1 && q < 1) { d = CROWN + A.rise * (1 - Math.sqrt(1 - q * q)); break; }
    }
    if (d < 0) {
      // nearest arch edge → pier coordinate u (0 at the face … 1 well inside), hanging bottom with a rounded keel across
      let face = 1e9, sp = CROWN + S.rise;
      for (let i = 0; i < S.arches.length; i++) { const A = S.arches[i]; face = Math.min(face, Math.abs(lx - A.c) - A.R); }
      const end = S.L - Math.abs(lx), abut = end < S.abut + 0.01;
      const u = smooth(0, abut ? 0.6 : 0.35, face), cz = Math.sqrt(Math.max(0, 1 - (az / S.W) * (az / S.W) * 0.85));
      const n = 0.82 + 0.3 * (0.5 + 0.5 * fbm2(lx * 0.12, lz * 0.3, 2, 2, 0.5, s + 7));
      const pier = (abut ? S.abutDepth : S.pier) * n;
      const pw = abut ? 3 : (S.pw * 0.5);
      d = sp + pier * u * Math.pow(cz, 0.8) * (0.55 + 0.45 * smooth(0, pw, face));
    }
    d *= e;
    if (S.on) for (let i = 0; i < S.on.length; i++) {
      const c = Math.cos(isl.rot), sn = Math.sin(isl.rot);
      W.sample(S.on[i], isl.x + lx * c - lz * sn, isl.z + lx * sn + lz * c, so);
      if (so.m > 0 && d > isl.y - so.top) { d = isl.y - so.top; if (-d > out.h) out.h = -d; }
    }
    out.d = d;
    return out;
  },
});
/** A span between world points a → b (x,z) with a level deck at y. n arches; ends `abut` m solid. stub: broken at the +x end. */
function span(id, a, b, deck, o = {}) {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), L = len / 2, rot = Math.atan2(dz, dx);
  const n = o.n || 2, pw = o.pw || 4.2, abut = o.abut || 5, Wd = o.W || 3.6;
  const arches = [];
  if (o.stub) {   // abutment at −x, one half arch out to the break at +x (the crown)
    const R = len - abut;
    arches.push({ c: L, R, rise: Math.min(R, o.rise || R) });
  } else {
    const R = (len - 2 * abut - (n - 1) * pw) / (2 * n);
    for (let i = 0; i < n; i++) arches.push({ c: -L + abut + R + i * (2 * R + pw), R, rise: o.rise ? Math.min(R, o.rise) : R });
  }
  const rise = Math.max(...arches.map((q) => q.rise));
  const centre = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const path = [{ x: a.x + (dx / len) * 1, z: a.z + (dz / len) * 1, y: deck }, { x: b.x - (dx / len) * (o.stub ? 4 : 1), z: b.z - (dz / len) * (o.stub ? 4 : 1), y: deck }];
  return W.addIsland({ id, region: 'wisteria', kind: o.stub ? 'bridge-stub' : 'bridge', x: centre.x, y: deck - RIM, z: centre.z, rx: L + 2, rz: Wd, rot,
    profile: 'westbridge', sq: 4, wob: 0, keels: [], depth: CROWN + rise + (o.pier || 22) + 4, rimH: 1.2, H: 0, hill: 0, lip: 2.4, rock: 'sandstone',
    span: { L, W: Wd, deck, arches, rise, pier: o.pier || 22, pw, abut, abutDepth: o.abutDepth || 9, broken: o.stub ? 1 : 0, on: o.on || null },
    features: [{ type: 'path', pts: path, w: Wd * 2 - 1.6, blend: 1, pave: true }],
    flora: o.flora || [], props: [] });
}

// ---------------------------------------------------------------- the islets
// [id, x, z, r, rim y, deck y at its abutments] — east (bridgehead) to west
const ISL = [
  ['wisteria.head', -1394, -1324, 21, 20.5, 24, '桥头'],
  ['wisteria.i1', -1490, -1392, 29, 19, 24, null],
  ['wisteria.i2', -1586, -1444, 25, 22, 27, null],
  ['wisteria.pool', -1683, -1474, 42, 21, 27, '镜藤'],
  ['wisteria.hall', -1784, -1440, 30, 22.5, 27, '无顶殿'],
  ['wisteria.loom', -1866, -1372, 35, 20.5, 25, '织云台'],
  ['wisteria.end', -1906, -1278, 24, 21.5, 25, '桥尾'],
];
const I = ISL.map(([id, x, z, r, y, deck, name]) => ({ id, x, z, r, y, deck, name }));
// where the bridge line meets each islet: toward the previous and the next islet (rim point, then 6 m inside)
const toward = (A, B, inset) => { const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz); return { x: A.x + dx / l * (A.r - inset), z: A.z + dz / l * (A.r - inset), ux: dx / l, uz: dz / l }; };
const ABUT = I.map((A, k) => ({ prev: k > 0 ? toward(A, I[k - 1], 6) : null, next: k < I.length - 1 ? toward(A, I[k + 1], 6) : null }));

// ---------------------------------------------------------------- props shared by builders below
const PROPS = I.map(() => []);
const FLORA = I.map(() => null);

// trellis lines (pergolas) per islet: [islet index, pts…, height]
const TRELLIS = [];
function trellis(k, pts, h, w) { TRELLIS.push({ k, pts, h, w: w || 4.2 }); PROPS[k].push({ kind: 'westtrellis', x: pts[0].x, z: pts[0].z, pts, h, w: w || 4.2, seed: TRELLIS.length * 17, clear: 0 }); }

// I0 bridgehead: a paved terrace at deck level, two lamp posts facing the 鹊桥's end, a stele
const head = I[0], AN = { x: -1340, y: 50, z: -1300 };   // F (ways): the 鹊桥 lands here — 40 m of open air round it
{
  const ux = (AN.x - head.x) / Math.hypot(AN.x - head.x, AN.z - head.z), uz = (AN.z - head.z) / Math.hypot(AN.x - head.x, AN.z - head.z);
  const yaw = Math.atan2(ux, uz);
  for (const s of [-1, 1]) PROPS[0].push({ clear: 1.2, kind: 'westlamppost', x: head.x + ux * 12 + uz * 3.6 * s, z: head.z + uz * 12 - ux * 3.6 * s, rot: yaw, s: 1, lit: 'always' });
  PROPS[0].push({ kind: 'stele', x: head.x - ux * 4 + uz * 6, z: head.z - uz * 4 - ux * 6, rot: yaw + 0.4, s: 0.9 });
}

// I3 pool islet: still water under a trellis; the bridge crosses it on the one whole arch
const POOL = { x: (ABUT[3].prev.x + ABUT[3].next.x) / 2, z: (ABUT[3].prev.z + ABUT[3].next.z) / 2, r: 12, level: 21.6 };
// the one whole arch: a round 'moon' arch over the pool (with its reflection a full circle), its deck above the causeway,
// reached by a flight of steps at each end
const AU = (() => { const dx = ABUT[3].next.x - ABUT[3].prev.x, dz = ABUT[3].next.z - ABUT[3].prev.z, l = Math.hypot(dx, dz); return { x: dx / l, z: dz / l }; })();
const AR = 9, AH = AR + 5.5, ADECK = POOL.level + AR + CROWN + RIM;

// I4 hall: roofless gallery — walls, door frames, fallen blocks; a giant braided wisteria grows from its floor
const HALL = { x: I[4].x + 1, z: I[4].z + 1, w: 11, d: 15 };

// I5 loom pavilion: open toward the east-north-east (where 牛郎 stands across the sky), a mirror pool before it
const LOOM_YAW = Math.atan2(2600, 530);                         // faces terraces (牛郎) across the southern sky
const LOOM = { x: I[5].x - 6, z: I[5].z - 5 };
const LPOOL = { x: LOOM.x + Math.sin(LOOM_YAW) * 15, z: LOOM.z + Math.cos(LOOM_YAW) * 15, r: 10, level: 21.4 };

// ---------------------------------------------------------------- build the islets
const islFeatures = (k) => {
  const A = I[k], F = [], ab = ABUT[k];
  for (const P of [ab.prev, ab.next]) if (P) {
    F.push({ type: 'flat', x: P.x, z: P.z, r: 6.5, y: A.deck - RIM, blend: 5 });
  }
  // the bridge line across the islet: a paved causeway between its two abutments (or to the islet centre)
  const pts = [];
  if (ab.prev) pts.push({ x: ab.prev.x, z: ab.prev.z, y: A.deck - RIM });
  if (ab.prev && ab.next && k !== 3) pts.push({ x: A.x, z: A.z });   // I3: straight over the pool (the arch)
  if (ab.next) pts.push({ x: ab.next.x, z: ab.next.z, y: A.deck - RIM });
  if (pts.length === 1) pts.push({ x: A.x, z: A.z });
  F.push({ type: 'path', pts, w: 4.6, blend: 3, pave: true });
  return F;
};
const pools = { 3: POOL, 5: LPOOL };
const meadowFlora = (k, extra) => [
  // old wisteria trees by the water and the bridge, willows leaning over the rims, ferns and moss on the shady sides
  { kinds: [['wisteria', 0.7, 0], ['willow', 0.3, 1.2]], clump: 20, per100m2: 0.9, minDist: 6.5, cover: { path: [0, 0.05], water: [0, 0] }, slopeMax: 0.35, mMin: 3,
    ages: [[0.7, 0.95, 0.3], [1.0, 1.3, 0.5], [1.35, 1.6, 0.2]], seed: 101 + k, out: extra.out || [] },
  { kinds: [['azalea', 0.4], ['bush', 0.35], ['fern', 0.25]], per100m2: 1.6, minDist: 2.2, cover: { path: [0, 0.05], water: [0, 0] }, slopeMax: 0.45, mMin: 2, s: [0.5, 1.0], seed: 111 + k, patch: { scale: 14, threshold: -0.1, soft: 0.2 }, out: extra.out || [] },
  { kind: 'fern', per100m2: 3, minDist: 1.1, cover: { moss: [0.15, 1], water: [0, 0] }, slopeMax: 0.6, mMin: 1.2, s: [0.5, 1.0], seed: 121 + k },
  { kind: 'flower', per100m2: 4, minDist: 0.9, cover: { grass: [0.45, 1], path: [0, 0.03] }, slopeMax: 0.3, mMin: 2, patch: { scale: 9, threshold: 0.1, soft: 0.2 }, s: [0.5, 0.9], seed: 131 + k },
  { kind: 'reed', per100m2: 8, minDist: 0.8, cover: { water: [0, 0.3], sand: [0.05, 1] }, mMin: 1, s: [0.5, 0.9], seed: 141 + k },
  { kind: 'lotus', per100m2: 4, minDist: 1.6, cover: { water: [0.95, 1] }, onWater: true, mMin: 3, s: [0.6, 1.0], seed: 151 + k, patch: { scale: 8, threshold: 0.15 } },
  { kind: 'rock', per100m2: 0.8, minDist: 2.2, cover: { rock: [0.3, 1] }, mMin: 0.6, s: [0.5, 1.5], seed: 161 + k },
  { kind: 'mushroom', per100m2: 0.6, minDist: 1.4, cover: { moss: [0.2, 1], path: [0, 0.02] }, slopeMax: 0.4, mMin: 2, s: [0.5, 0.9], seed: 171 + k },
];
const ISLANDS = [];
for (let k = 0; k < I.length; k++) {
  const A = I[k], F = islFeatures(k), seed = (M.hashStr(A.id) & 0xffff);
  const out = [];
  if (pools[k]) { const P = pools[k]; F.push({ type: 'pool', x: P.x, z: P.z, r: P.r, level: P.level, rim: 1.2, depth: 1.0, blend: 4, wob: 0.16 }); out.push({ x: P.x, z: P.z, r: P.r + 1 }); }
  if (k === 3) for (const sg of [-1, 1]) F.push({ type: 'stairs', from: { x: POOL.x + AU.x * sg * (AH + 9), z: POOL.z + AU.z * sg * (AH + 9), y: A.deck - RIM }, to: { x: POOL.x + AU.x * sg * (AH - 0.5), z: POOL.z + AU.z * sg * (AH - 0.5), y: ADECK - RIM }, w: 5.2, steps: 9, blend: 1.5 });
  if (k === 0) { F.push({ type: 'flat', x: A.x, z: A.z, r: 12, y: A.deck - RIM, blend: 5, pave: true }); out.push({ x: A.x, z: A.z, r: 14 }); }
  if (k === 4) { F.push({ type: 'flat', x: HALL.x, z: HALL.z, r: 11, y: A.deck - 0.4, blend: 4, pave: true }); out.push({ x: HALL.x, z: HALL.z, r: 13 }); }
  if (k === 5) { F.push({ type: 'flat', x: LOOM.x, z: LOOM.z, r: 6.5, y: A.deck - 0.6, blend: 4, pave: true }); out.push({ x: LOOM.x, z: LOOM.z, r: 9 }, { x: (LOOM.x + LPOOL.x) / 2, z: (LOOM.z + LPOOL.z) / 2, r: 7 }); }
  ISLANDS.push(W.addIsland({ id: A.id, region: 'wisteria', name: A.name ? T('place.wisteria.' + A.id.split('.')[1]) : undefined, kind: 'islet', x: A.x, y: A.y, z: A.z, rx: A.r * (1 + 0.12 * (hash2(seed, 1, 3) - 0.5)), rz: A.r * (1 + 0.12 * (hash2(seed, 2, 3) - 0.5)),
    rot: hash2(seed, 3, 3) * 6.28, hill: 2.2 + 1.5 * hash2(seed, 4, 3), sq: 1.9, wob: 0.16, lobes: [{ a: hash2(seed, 5, 3) * 6.28, d: 0.55, r: 0.32 }], keels: 2 + (k % 2), depth: A.r * 1.25, strata: 4.5,
    features: F, flora: meadowFlora(k, { out }), props: PROPS[k] }));
}
// a small rock on the road from home with one old wisteria and a stone lantern that wakes with the arch bell
W.addIsland({ id: 'wisteria.rock', region: 'wisteria', kind: 'islet', x: -1497, y: 31, z: -1258, rx: 11, rz: 9, rot: 0.7, hill: 1.6, sq: 1.8, wob: 0.2, keels: 1, depth: 16,
  flora: [{ kind: 'wisteria', per100m2: 300, minDist: 5, in: [{ x: -1497, z: -1257, r: 3 }], mMin: 2, s: [1.3, 1.4], seed: 5 },
    { kind: 'fern', per100m2: 4, minDist: 1.1, mMin: 1, s: [0.5, 0.9] }, { kind: 'rock', per100m2: 2, minDist: 1.6, mMin: 0.5, s: [0.4, 1.0] }],
  props: [{ kind: 'lantern', x: -1492, z: -1262, rot: 2.2, s: 0.8, lit: 'bell:wisteria.arch' }] });
const isl = (k) => ISLANDS[k], o = {};
const topAt = (k, x, z) => (W.sample(ISLANDS[k], x, z, o), o.m > 0 ? o.top : -Infinity);

// ---------------------------------------------------------------- the bridge: standing spans, the arch over the pool, stubs where spans are gone
const SPANS = [];
function addSpan(id, ka, kb, o2) {
  const a = ABUT[ka].next, b = ABUT[kb].prev, deck = I[ka].deck;
  const S = span(id, a, b, deck, Object.assign({ on: [ISLANDS[ka], ISLANDS[kb]] }, o2)); SPANS.push(S); return S;
}
const S01 = addSpan('wisteria.s01', 0, 1, { n: 3, pier: 24 });
const S23 = addSpan('wisteria.s23', 2, 3, { n: 2, pier: 20 });
const S56 = addSpan('wisteria.s56', 5, 6, { n: 2, pier: 22 });
// I3: the one whole arch, low and wide over the still pool (segmental: 4 m over the water)
const ARCH = span('wisteria.arch', { x: POOL.x - AU.x * AH, z: POOL.z - AU.z * AH }, { x: POOL.x + AU.x * AH, z: POOL.z + AU.z * AH }, ADECK,
  { n: 1, abut: 5.5, rise: AR, pier: 2, abutDepth: 8, on: [ISLANDS[3]] });
SPANS.push(ARCH);
// stubs: the gaps S12, S34, S45 — one broken end at each, reaching out ≈ 13 m past the rim
function stub(id, k, kTo, len) {
  const A = ABUT[k][kTo > k ? 'next' : 'prev'], b = { x: A.x + A.ux * len, z: A.z + A.uz * len };
  const S = span(id, A, b, I[k].deck, { stub: true, abut: 6, pier: 14, on: [ISLANDS[k]] }); SPANS.push(S); return S;
}
stub('wisteria.s12', 1, 2, 20);
stub('wisteria.s34', 4, 3, 18);
stub('wisteria.s45', 5, 4, 19);
// dressed stone of every span (parapets, voussoir rings, roots down the piers) is one baked prop per span
for (const S of SPANS) S.props.push({ kind: 'westspan', x: S.x, z: S.z, y: S.span.deck, isl: S.id, clear: 0, seed: S.seed });

// ---------------------------------------------------------------- set pieces on the islets
// I3: a trellis over the pool's far side (the flowers double in the water)
{ const A = I[3], ux = Math.cos(S23.rot), uz = Math.sin(S23.rot), px = -uz, pz = ux;   // along / across the bridge line
  const c = { x: POOL.x + px * 14, z: POOL.z + pz * 14 };
  trellis(3, [{ x: c.x - ux * 13, z: c.z - uz * 13 }, { x: c.x + ux * 1, z: c.z + uz * 1 + 1.5 }, { x: c.x + ux * 14, z: c.z + uz * 14 }], 3.0, 4.6); void A; }
// I1: an old trellis walk from the bridge into the islet, a few posts down
{ const A = I[1]; trellis(1, [{ x: A.x + 8, z: A.z + 6 }, { x: A.x - 4, z: A.z + 9 }, { x: A.x - 14, z: A.z + 3 }], 2.8, 4.0); }
// I6: the bridge end: a small shrine under a trellis looking west, where the bridge was meant to go on
{ const A = I[6]; trellis(6, [{ x: A.x - 2, z: A.z - 4 }, { x: A.x - 9, z: A.z + 7 }], 2.7, 3.8);
  PROPS[6].push({ kind: 'shrine', x: A.x - 7, z: A.z + 2, rot: -Math.PI / 2 - 0.3, s: 0.7, clear: 3 }); }
// I4: the roofless hall (walls, door frames on the bridge axis, fallen blocks); a giant braided wisteria grows from its floor
const HALL_ROT = Math.atan2(I[5].x - I[3].x, I[5].z - I[3].z);
PROPS[4].push({ kind: 'westhall', x: HALL.x, z: HALL.z, y: I[4].deck - 0.4, rot: HALL_ROT, w: HALL.w, d: HALL.d, clear: 0, seed: 404 });
// I5: the loom pavilion (open toward 牛郎's side), her bench inside, a lamp under the roof
PROPS[5].push({ kind: 'westloom', x: LOOM.x, z: LOOM.z, y: I[5].deck - 0.6, rot: LOOM_YAW, clear: 4.5, lit: 'always' });
for (const k of [0, 1, 2, 3, 4, 5, 6]) isl(k)._props = null;

// flora on the spans and the trellises: wisteria mats on every trellis top, curtains down the parapets, grass and fern in the joints
const lineOf = (pts) => pts.map((p) => ({ x: p.x, z: p.z }));
for (const t of TRELLIS) {
  const L = isl(t.k).flora;
  L.unshift({ kind: 'wistveil', per100m2: 40, minDist: 2.4, near: [{ pts: lineOf(t.pts), d: t.w * 0.35 }], yOff: t.h + 0.15, mMin: 0.5, cover: { water: [0, 0.2] }, s: [0.85, 1.2], seed: 7 + t.seed },
    { kind: 'wistveil', per100m2: 40, minDist: 2.4, near: [{ pts: lineOf(t.pts), d: t.w * 0.35 }], yOff: t.h + 0.35, mMin: 0.5, cover: { water: [0, 0.2] }, s: [0.75, 1.05], seed: 19 + t.seed });
  // no trees on the trellis walk itself
  for (const l of L) if (l.kinds && l.kinds[0][0] === 'wisteria') (l.away = l.away || []).push({ pts: lineOf(t.pts), d: t.w * 0.5 + 3 });
}
// the giant braided wisteria of the hall (the one tree that grew through the floor): placed exactly by an `in` disc
isl(4).flora.unshift({ kind: 'wisteria', per100m2: 500, minDist: 6, in: [{ x: HALL.x, z: HALL.z, r: 3.2 }], mMin: 2, s: [2.1, 2.2], cover: {}, seed: 3 });
for (const l of isl(4).flora) if (l.kinds && l.kinds[0][0] === 'wisteria') (l.out = l.out || []).push({ x: HALL.x, z: HALL.z, r: 16 });
// spans: deck plants and curtains of racemes down both faces
for (const S of SPANS) {
  const c = Math.cos(S.rot), sn = Math.sin(S.rot), Lh = S.span.L, Wd = S.span.W - 0.5;
  const edge = (side) => [{ x: S.x - c * Lh - sn * Wd * side, z: S.z - sn * Lh + c * Wd * side }, { x: S.x + c * Lh - sn * Wd * side, z: S.z + sn * Lh + c * Wd * side }];
  S.flora.push(
    { kind: 'wistdrape', per100m2: 26, minDist: 3.2, near: [{ pts: edge(1), d: 0.6 }, { pts: edge(-1), d: 0.6 }], yOff: 0.9, mMin: 0.2, cover: {}, s: [0.8, 1.25], patch: { scale: 16, threshold: -0.25 }, seed: 31 },
    { kind: 'fern', per100m2: 5, minDist: 1.2, cover: { rock: [0, 0.8] }, mMin: 0.6, s: [0.4, 0.8], seed: 33 },
    { kind: 'flower', per100m2: 4, minDist: 1, cover: { grass: [0.3, 1] }, mMin: 1.2, s: [0.4, 0.8], seed: 35, patch: { scale: 7, threshold: 0.1 } },
    { kind: 'bush', per100m2: 0.6, minDist: 3, cover: { pave: [0, 0.6] }, mMin: 0.6, s: [0.4, 0.7], seed: 37 });
}
// S56: the raceme tunnel — a pergola along the whole span, thick with wisteria (the second bell hangs inside it)
{ const S = S56, c = Math.cos(S.rot), sn = Math.sin(S.rot), Lh = S.span.L - 2;
  const pts = [{ x: S.x - c * Lh, z: S.z - sn * Lh }, { x: S.x + c * Lh, z: S.z + sn * Lh }];
  S.props.push({ kind: 'westtrellis', x: pts[0].x, z: pts[0].z, pts, h: 5.4, w: 6.2, seed: 77, tunnel: true, clear: 0 });
  S.flora.unshift(
    { kind: 'wistveil', per100m2: 60, minDist: 2.2, near: [{ pts, d: 2.4 }], yOff: 5.5, mMin: 0.2, cover: {}, s: [0.95, 1.25], seed: 41 },
    { kind: 'wistveil', per100m2: 60, minDist: 2.2, near: [{ pts, d: 2.4 }], yOff: 5.7, mMin: 0.2, cover: {}, s: [0.8, 1.1], seed: 43 });
  S._props = null; }
for (const S of SPANS) S._props = null;

// ---------------------------------------------------------------- bells
// 1 — at the mouth of the one whole arch, a hand above the pool: you skim the water under the arch to reach it
const AC = Math.cos(ARCH.rot), AS = Math.sin(ARCH.rot);
W.addBell({ id: 'wisteria.arch', region: 'wisteria', island: 'wisteria.pool', name: '紫藤古桥', pos: v(ARCH.x - AS * (ARCH.span.W + 4.4), POOL.level + 4.6, ARCH.z + AC * (ARCH.span.W + 4.4)) });
// 2 — inside the raceme tunnel on S56, halfway along: seen from outside only as a glow through the flowers
W.addBell({ id: 'wisteria.tunnel', region: 'wisteria', island: 'wisteria.s56', name: '紫藤古桥', pos: v(S56.x, S56.span.deck + 4.3, S56.z) });
const bp = (id) => W.get('bell', id).pos;
W.addLane({ id: 'wisteria.arch-tunnel', a: 'wisteria.arch', b: 'wisteria.tunnel', r: 8, pts: [bp('wisteria.arch'), v(ARCH.x - AS * 20, 40, ARCH.z + AC * 20), v(I[4].x - 10, 58, I[4].z + 34), v(I[5].x + 30, 52, I[5].z + 30), v(S56.x + Math.sin(S56.rot) * 30 - Math.cos(S56.rot) * 34, 34, S56.z - Math.cos(S56.rot) * 30 - Math.sin(S56.rot) * 34),
  v(S56.x - Math.cos(S56.rot) * (S56.span.L + 18), S56.span.deck + 4.6, S56.z - Math.sin(S56.rot) * (S56.span.L + 18)), v(S56.x - Math.cos(S56.rot) * 12, S56.span.deck + 4.5, S56.z - Math.sin(S56.rot) * 12), bp('wisteria.tunnel')] });

// ---------------------------------------------------------------- 织女 at her loom, and her gate over the water
{
  const n = { x: LOOM.x - Math.sin(LOOM_YAW) * 0.6, z: LOOM.z - Math.cos(LOOM_YAW) * 0.6 };
  W.addNpc({ id: 'wisteria.zhinu', who: 'zhinu', region: 'wisteria', island: 'wisteria.loom', pos: v(n.x, topAt(5, n.x, n.z) + 0.02, n.z), yaw: LOOM_YAW, pose: 'stand', gate: 'wisteriagate' }); // [cast] 8a: stands at the upright loom
  // the arena: the open air east of the loom isle, over the mirror pool and out over the broken gap toward the hall
  const A = { x: I[5].x + Math.sin(LOOM_YAW) * 70, y: 68, z: I[5].z + Math.cos(LOOM_YAW) * 70 };
  W.addGate({ id: 'wisteriagate', name: T('place.wisteria.gate'), boss: 'zhinu', region: 'wisteria', arena: { x: A.x, y: A.y, z: A.z, r: 120 }, trigger: 34, leash: 380,
    spawn: v(A.x, A.y + 6, A.z), bells: ['wisteria.arch', 'wisteria.tunnel'], npc: 'wisteria.zhinu' });
}

// ---------------------------------------------------------------- lamps along the standing spans (掠: skim them alight), a patch, a course, notes
for (const [S, id, reward] of [[S01, 'wisteria.s01', 'charge'], [S23, 'wisteria.s23', undefined], [S56, 'wisteria.s56', undefined]]) {
  const c = Math.cos(S.rot), sn = Math.sin(S.rot), Lh = S.span.L - 3, Wd = S.span.W - 0.45, pts = [];
  const n = Math.max(3, Math.round(2 * Lh / 11));
  for (let i = 0; i <= n; i++) { const t = -Lh + 2 * Lh * i / n, side = i % 2 ? 1 : -1; pts.push({ x: S.x + c * t - sn * Wd * side, z: S.z + sn * t + c * Wd * side, rot: S.rot }); }
  const row = W.addRow({ id: 'wisteria.row.' + id.split('.')[1], region: 'wisteria', island: S.id, kind: 'westrowlamp', pts, s: 1, reward });
  for (const q of row.props) S.props.push(Object.assign(q, { clear: 0.5 }));
  W.rowY(row); S._props = null;
}
{ const A = I[2]; W.addPatch({ id: 'wisteria.bf', region: 'wisteria', island: 'wisteria.i2', kind: 'bellflower', pos: v(A.x - 4, topAt(2, A.x - 4, A.z + 6) + 1.4, A.z + 6), r: 7, n: 14 }); }
// 风径 through the arches: S01's middle arch, the S12 gap, under the pool arch's side, the S34 gap, the S45 gap, S56's arch
const archPt = (S, i, dy) => { const A = S.span.arches[i], c = Math.cos(S.rot), sn = Math.sin(S.rot); return v(S.x + c * A.c, S.span.deck - RIM - CROWN - A.rise + Math.min(3, Math.max(1, A.R - 6.2)) + (dy || 0), S.z + sn * A.c); };   // in the arch, a little over the springing
const gapPt = (ka, kb, y) => { const a = I[ka], b = I[kb]; return v((a.x + b.x) / 2, y, (a.z + b.z) / 2); };
W.addCourse({ id: 'wisteria.arches', region: 'wisteria', r: 8, pts: [archPt(S01, 1), gapPt(1, 2, 21), archPt(S23, 0), gapPt(3, 4, 22), gapPt(4, 5, 19), archPt(S56, 1), v(I[6].x - 30, 34, I[6].z + 20)] });
W.addNote({ id: 'wisteria.head', region: 'wisteria', pos: v(head.x - 3, I[0].deck + 2.6, head.z + 4), text: T('note.wisteria.head'), draft: true });
W.addNote({ id: 'wisteria.cut', region: 'wisteria', pos: v(W.get('island', 'wisteria.s34').x, I[4].deck + 2.2, W.get('island', 'wisteria.s34').z), text: T('note.wisteria.cut'), draft: true });
W.addNote({ id: 'wisteria.hall', region: 'wisteria', pos: v(HALL.x - Math.sin(HALL_ROT) * 4.4, I[4].deck + 2.4, HALL.z - Math.cos(HALL_ROT) * 4.4),   // [west] 6c: on the hall's axis, clear of its (now solid) walls
   text: T('note.wisteria.hall'), draft: true });
W.addNote({ id: 'wisteria.loom', region: 'wisteria', pos: v(LOOM.x + 8, I[5].deck + 2, LOOM.z - 6), text: T('note.wisteria.loom'), draft: true });
W.addNote({ id: 'wisteria.vine', region: 'wisteria', pos: (() => { const S = W.get('island', 'wisteria.s12'), c = Math.cos(S.rot), sn = Math.sin(S.rot); return v(S.x + c * (S.span.L + 4), S.span.deck + 1.2, S.z + sn * (S.span.L + 4)); })(), text: T('note.wisteria.vine'), draft: true });
// the pool on I3 spills over the south rim: a thin fall into the cloud sea, and the spray's rising air beside it
{ const A = I[3], dx = POOL.x - A.x, dz = POOL.z - A.z; let ux = Math.sin(S23.rot), uz = -Math.cos(S23.rot); if (ux * (CX - A.x) + uz * (CZ - A.z) > 0) { ux = -ux; uz = -uz; }   // away from the region centre
  let r = POOL.r; for (; r < 80; r += 0.5) { W.sample(isl(3), POOL.x + ux * r, POOL.z + uz * r, o); if (o.m <= 0) break; }
  void dx; void dz;
  const lip = { x: POOL.x + ux * r, z: POOL.z + uz * r };
  W.addFall({ id: 'wisteria.spill', region: 'wisteria', kind: 'water', from: v(POOL.x + ux * (POOL.r + 0.5), POOL.level, POOL.z + uz * (POOL.r + 0.5)), to: v(lip.x + ux * 18, W.CLOUD_Y, lip.z + uz * 18), width: 2.4 });
  W.addDraft({ id: 'wisteria.spill', region: 'wisteria', pos: v(lip.x + ux * 24, W.FLOOR_Y, lip.z + uz * 24), r: 14, h: 100, v: 10 });
}
// [west] round 6c: built solids (W.addSolid) — the hall's walls, the loom's roof and posts, lamp posts, trellis posts.
// The spans themselves (arches, piers) are terrain already: the arch openings and the broken gaps stay open air. Parapets
// (1 m rails, the row lamps sit on them) stay fly-through.
const SOLIDS = [];
{ const put = (id, q) => SOLIDS.push(W.addSolid(Object.assign({ id: 'wisteria.' + id, region: 'wisteria' }, q)));
  { const c = Math.cos(HALL_ROT), sn = Math.sin(HALL_ROT), y = I[4].deck - 0.4, hw = HALL.w / 2, hd = HALL.d / 2;
    const box = (id, lx, lz, hx, hz, y0, y1) => put('hall.' + id, { box: { x: HALL.x + c * lx + sn * lz, z: HALL.z - sn * lx + c * lz, y0, y1, hx, hz, rot: HALL_ROT } });
    for (const sz of [-1, 1]) { for (const sx of [-1, 1]) box('d' + sz + sx, sx * (hw + 2.3) / 2, sz * hd, (hw + 0.6 - 2.0) / 2, 0.5, y - 0.6, y + 4.3); box('lintel' + sz, 0, sz * hd, 2.6, 0.55, y + 4.05, y + 4.7); }
    for (const sx of [-1, 1]) box('side' + sx, sx * hw, 0, 0.5, hd + 0.5, y - 0.6, y + 4.3); }
  { const c = Math.cos(LOOM_YAW), sn = Math.sin(LOOM_YAW), y = I[5].deck - 0.6;
    put('loom.roof', { box: { x: LOOM.x, z: LOOM.z, y0: y + 3.15, y1: y + 5.4, hx: 3.75, hz: 3.45, rot: LOOM_YAW } });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('loom.post' + sx + sz, { cyl: { x: LOOM.x + c * sx * 2.7 + sn * sz * 2.4, z: LOOM.z - sn * sx * 2.7 + c * sz * 2.4, y0: y - 0.3, y1: y + 3.4, r: 0.3 } }); }
  for (const p of PROPS[0]) if (p.kind === 'westlamppost') put('lamp' + SOLIDS.length, { cyl: { x: p.x, z: p.z, y0: topAt(0, p.x, p.z) - 0.3, y1: topAt(0, p.x, p.z) + 3.6, r: 0.45 } });
  TRELLIS.forEach((t, ti) => { for (let k = 0; k + 1 < t.pts.length; k++) { const a = t.pts[k], b = t.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, n = Math.max(1, Math.round(L / 3.2));
    for (let i = k === 0 ? 0 : 1; i <= n; i++) for (const sd of [-1, 1]) { const px = a.x + dx * i / n + nx * sd * t.w / 2, pz = a.z + dz * i / n + nz * sd * t.w / 2, g = topAt(t.k, px, pz); if (g > -1e9 && !W.bells.some((b) => b.region === 'wisteria' && Math.hypot(b.pos.x - px, b.pos.z - pz) < 9)) put('tr' + ti + '.' + k + '.' + i + sd, { cyl: { x: px, z: pz, y0: g - 0.4, y1: g + t.h + 0.5, r: 0.3 } }); } } }); }
W.wisteria = { solids: SOLIDS.map((q) => q.id), islets: I.map((A) => A.id), spans: SPANS.map((S) => S.id), trellis: TRELLIS, pool: POOL, loomPool: LPOOL, hall: HALL, loom: LOOM, anchor: AN };
})(typeof globalThis !== 'undefined' ? globalThis : this);
