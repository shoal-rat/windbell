/* Region: 浮灯集 (lanterns). One steep island, a town of houses stacked on 6 terraces round a summit, lit every night.
   Real places and what we take from each (DESIGN §4.2; notes in docs/api/west.md):
   · Jiufen (九份) — a hill town of narrow lanes along the contours tied by one steep stair straight down the slope;
     red lanterns strung over the lanes; tea houses with balconies over the drop; roofs seen from above as a roofscape.
   · Fenghuang (凤凰古城) — 吊脚楼: houses standing on the edge on tall timber stilts over the drop below; retaining
     walls of stone under every terrace; covered bridges (风雨桥).
   · Hoi An — lanterns of many colours and shapes under the eaves, shop fronts open to the street with goods on display.
   Logic: a market for travellers of the sky, built ring above ring round a rock. The travellers stopped coming; the town
   keeps its lanterns lit for them. The approach face (north, toward home) has all six terraces; the back is a sheer
   cliff with pines and a few houses that hang no lamps. One stair runs straight up the front; a gully cuts the east
   side under a covered bridge; the square on the third terrace holds the great lantern tree and the tea house, the
   only open door, where 狐仙 keeps shop. */
(function (root) {
'use strict';
const W = root.WB.world, M = root.WB.math, v = M.v, T = (k) => root.WB.text.t(k);
const { smooth, hash2, noise2, fbm2 } = M;
const REG = W.get('region', 'lanterns');
const C = { x: REG.x, z: REG.z, y: 10 };
const S = { x: C.x, z: C.z - 28 };                              // the summit (all rings are round it)
const B0 = [22, 37.5, 53, 68.5, 84, 99.5, 115];                // inner radius of tread k (k = 1..7; tread 0 = the summit)
const RISE = 8, HB = 7, SEED = 4242;
/** Level of tread k above the rim plane (k 0 the summit … 6 the lowest lane, 7 the quay). */
const LV = (k) => (k <= 6 ? HB + (6 - k) * RISE : HB - 4.5);
/** Radius of boundary k (1..7) at angle ph (ph = 0 toward +z, the approach face). */
const bnd = (k, ph) => B0[k - 1] + 2.4 * noise2(Math.cos(ph) * 1.6 + k * 2.3, Math.sin(ph) * 1.6 - k * 1.1, SEED);
const rimR = (ph) => (80 + 40 * (0.5 + 0.5 * Math.cos(ph))) * (1 + 0.045 * noise2(Math.cos(ph) * 2.2, Math.sin(ph) * 2.2, SEED + 9));
// the gully down the east side (a covered bridge crosses it on tread 3)
const KEELS = [[30, 40, 18, 95], [-38, 25, 15, 80], [8, -30, 22, 120], [-20, 70, 12, 60], [52, -5, 13, 70]];
const GPH = 0.95, GU = { x: Math.sin(GPH), z: Math.cos(GPH) }, GW = 12, GD = 20;
const gullyAt = (x, z) => { const dx = x - S.x, dz = z - S.z, al = dx * GU.x + dz * GU.z, la = dx * GU.z - dz * GU.x; const q = Math.abs(la) / GW; return q < 1 ? GD * smooth(40, 52, al) * (1 - q * q) * (1 - q * q) : 0; };

W.profile('westtown', {
  shape(isl, lx, lz, out) {
    const x = isl.x + lx, z = isl.z + lz, dx = x - S.x, dz = z - S.z;
    const rho = Math.hypot(dx, dz), ph = Math.atan2(dx, dz), m = rimR(ph) - rho;
    out.m = m;
    if (m <= 0) { out.h = 0; out.d = 0; return out; }
    let h = LV(0) + 4.5 * Math.max(0, 1 - (rho / 19) * (rho / 19));
    for (let k = 1; k <= 7; k++) { const b = bnd(k, ph); h -= (LV(k - 1) - LV(k)) * smooth(b - 1.3, b + 0.9, rho); }
    h -= gullyAt(x, z);
    // the rock under the town: a hanging mountain root, deepest under the summit, cut into spurs and gullies
    const rg = 1 - Math.abs(noise2(dx * 0.045, dz * 0.045, SEED + 5)), rg2 = 1 - Math.abs(noise2(dx * 0.11 + 7, dz * 0.11, SEED + 6));
    let d = 60 * (1 - Math.exp(-m / 24)) * (0.55 + 0.5 * rg * rg + 0.15 * rg2);
    d += 70 * Math.exp(-(rho * rho) / (46 * 46)) * (0.7 + 0.3 * rg);
    for (const [kx, kz, kr, kd] of KEELS) { const ex = dx - kx, ez = dz - kz; d = Math.max(d, kd * Math.exp(-(ex * ex + ez * ez) / (kr * kr)) * smooth(0, 14, m)); }
    d *= smooth(0, 5, m);
    h *= smooth(0, 2.2, m);
    if (h < -0.5 * d) h = -0.5 * d;
    out.h = h; out.d = d;
    return out;
  },
});

// ---------------------------------------------------------------- layout helpers (world coordinates)
const at = (rho, ph) => ({ x: S.x + Math.sin(ph) * rho, z: S.z + Math.cos(ph) * rho });
const Y = (k) => C.y + LV(k);
// the stair: one flight up each riser, a little zigzag (Jiufen's 豎崎路)
const STAIR = (k) => 0.05 * (k % 2 ? 1 : -1);
// the square on tread 3, west of the stair; the tea house backs into the cut on its inner side
const SQ = Object.assign(at(63, -0.55), { r: 15, ph: -0.55, rho: 63 });
const TEA = Object.assign(at(51.2, -0.55), { ph: -0.55 });
// the covered bridge crosses the gully on tread 3
const CB = { rho: (bnd(3, GPH) + bnd(4, GPH)) / 2 + 0.5 };

const F = [];
// lanes: paved paths along each tread, in short arcs (each feature stays local)
for (let k = 1; k <= 7; k++) {
  let arc = [];
  const flush = () => { if (arc.length > 1) F.push({ type: 'path', pts: arc, w: k === 7 ? 5 : 4.4, blend: 2.5, pave: true }); arc = []; };
  for (let ph = -Math.PI; ph <= Math.PI + 1e-9; ph += 0.07) {
    const b = bnd(k, ph), R = rimR(ph), ok = k < 7 ? R > b + 9 : R > b + 3;
    const r = k < 7 ? (b + Math.min(bnd(k + 1, ph), R - 2) + 1) / 2 : (b + R) / 2;
    if (!ok) { flush(); continue; }
    arc.push(at(r, ph));
    if (arc.length >= 7) { const last = arc[arc.length - 1]; flush(); arc.push(last); }
  }
  flush();
}
// the stair flights (one per riser) and the summit stair
for (let k = 1; k <= 7; k++) {
  const ph = STAIR(k), b = bnd(k, ph);
  F.push({ type: 'stairs', from: Object.assign(at(b + 4.6, ph), { y: Y(k) }), to: Object.assign(at(b - 3.6, ph), { y: Y(k - 1) }), w: 3.4, steps: k === 7 ? 6 : 14, blend: 1.2 });
}
F.push({ type: 'flat', x: SQ.x, z: SQ.z, r: SQ.r, y: Y(3), blend: 3, wob: 0.06, pave: true });
F.push({ type: 'flat', x: S.x, z: S.z, r: 11, y: C.y + LV(0) + 3.2, blend: 4, pave: true });
// a garden pool on the back terrace (the moon in it)
const POND = Object.assign(at(44, Math.PI - 0.4), { r: 5.5, level: Y(2) - 0.25 });
F.push({ type: 'pool', x: POND.x, z: POND.z, r: POND.r, level: POND.level, rim: 0.8, depth: 0.7, blend: 2.5, wob: 0.2 });

// ---------------------------------------------------------------- the houses: one parametric family (props-west.js `westhouse`)
// Slots along every riser k (between tread k−1 above and tread k below): type 'A' stands on tread k−1's outer edge on
// stilts down the wall (faces the upper lane), type 'B' stands on tread k with its back to the wall (faces the lower
// lane, its roof at the upper lane's feet). Width by bays; storeys, roof form, balcony, sign, shop, wear and palette by
// position hash; never two neighbours alike.
const HOUSES = [], PROPS = [], skip = [];
const blocked = (x, z, r) => skip.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r);
skip.push({ x: SQ.x, z: SQ.z, r: SQ.r + 1.5 });
for (let k = 1; k <= 7; k++) { const ph = STAIR(k), b = bnd(k, ph); for (let t = -4; t <= 5; t += 1.5) skip.push(Object.assign(at(b + t, ph), { r: 2.6 })); }
for (let al = 38; al < 125; al += 3) skip.push({ x: S.x + GU.x * al, z: S.z + GU.z * al, r: GW - 1 });
const sig = (h) => h.bays + '|' + h.st + '|' + h.roof + '|' + h.pal + '|' + (h.style || '');
// [west] round 6c: styles — A (stilt slot, the drop behind): stilt · gallery · plank · bay; B (wall-backed): shop · gallery · fire (马头墙 plaster) · plank · bay
const pickStyle = (H, u, u2) => { if (H.back) return u < 0.55 ? 'plank' : 'fire'; const L = H.type === 'A' ? [['stilt', 0.4], ['gallery', 0.25], ['bay', 0.2], ['plank', 0.15]] : [['shop', 0.3], ['gallery', 0.2], ['fire', 0.2], ['bay', 0.15], ['plank', 0.15]]; let acc = 0; for (const [k, wt] of L) { acc += wt; if (u < acc) return k; } void u2; return L[0][0]; };
for (let k = 1; k <= 6; k++) {
  let ph = -2.05, prev = null, prevType = '', run = 0;
  const lim = k <= 3 ? 2.05 : 2.4;
  while (ph < lim) {
    const b = bnd(k, ph), hs = hash2(Math.round(ph * 100), k, SEED);
    const bays = 1 + Math.floor(hash2(k * 31, Math.round(ph * 100), SEED + 1) * 3), w = bays * 2.7 + 0.9;
    const dph = (w + 0.5 + 1.6 * hash2(k, Math.round(ph * 100), SEED + 2)) / b;
    const phc = ph + dph / 2;
    ph += dph;
    const rimOk = rimR(phc) > bnd(k, phc) + 9;
    if (!rimOk) { prev = null; continue; }
    let type = hs < 0.5 ? 'A' : 'B';
    if (type === prevType && run >= 2) type = type === 'A' ? 'B' : 'A';
    // a wall-backed house needs a lane of ≥ 6 m in front of it on its own tread; else it becomes a stilt house above
    if (type === 'B' && Math.min(k < 6 ? bnd(k + 1, phc) : 1e9, rimR(phc) - 2) - bnd(k, phc) < 13.5) type = 'A';
    if (type === 'A' && rimR(phc) < bnd(k, phc) + 4) { prev = null; continue; }
    const bb = bnd(k, phc), D = type === 'A' ? 5.2 : 5.6, over = type === 'A' ? 1.6 : 0;
    const rc = type === 'A' ? bb - D / 2 + over - 0.4 : bb + 0.7 + D / 2;
    const p = at(rc, phc);
    if (blocked(p.x, p.z, w / 2)) { prev = null; prevType = ''; continue; }
    if (hash2(k * 7, Math.round(phc * 100), SEED + 3) < (Math.abs(phc) > 1.6 ? 0.45 : 0.1)) { prev = null; continue; }   // a gap: a tree, a view
    run = type === prevType ? run + 1 : 1; prevType = type;
    const r = (n) => hash2(k * 13 + n, Math.round(phc * 1000), SEED + 10 + n);
    const out = { x: Math.sin(phc), z: Math.cos(phc) };          // outward
    const yaw = type === 'A' ? Math.atan2(-out.x, -out.z) : Math.atan2(out.x, out.z);
    const H = { kind: 'westhouse', x: p.x, z: p.z, y: Y(type === 'A' ? k - 1 : k), rot: yaw, type, k, w, d: D, over, bays,
      st: type === 'A' ? 1 + (r(1) < 0.55 ? 1 : 0) : 1 + (r(1) < 0.4 ? 1 : 0),
      roof: Math.floor(r(2) * 3), pal: Math.floor(r(3) * 5), balc: r(4) < 0.5 ? 1 : 0, sign: r(5) < 0.55 ? 1 : 0,
      shop: r(6) < 0.6 ? 1 + Math.floor(r(7) * 4) : 0, wear: r(8), lan: 2 + Math.floor(r(9) * 3), back: Math.abs(phc) > 1.75 ? 1 : 0, seed: Math.floor(r(10) * 9973), clear: 0 };
    // [west] round 6c: a style per house (the family of six, docs/api/west.md §houses) — by hash, by the slot's type
    H.style = pickStyle(H, r(11), r(12));
    if (H.style === 'fire') { H.roof = 0; H.st = 2; }
    if (H.style === 'stilt') { H.st = Math.max(2, H.st); H.balc = 1; }
    if (H.style === 'gallery') { H.st = 2; H.balc = 1; }
    if (H.style === 'shop') { H.st = 1; H.shop = H.shop || 1 + Math.floor(r(7) * 4); }
    if (H.style === 'plank') { H.shop = 0; H.sign = r(5) < 0.3 ? 1 : 0; }
    if (H.back) { H.lan = 0; H.shop = 0; H.sign = 0; }
    if (prev && prev.style === H.style && prev.st === H.st) H.roof = (prev.roof + 1) % 3;
    if (prev && sig(prev) === sig(H)) H.roof = (H.roof + 1) % 3;
    if (prev && sig(prev) === sig(H)) H.pal = (H.pal + 1) % 5;
    if (H.style === 'fire') H.roof = 0;
    { const a = Math.floor(r(13) * 4), b = [0, 1, 4, 0, 2, 1, 3, 4][Math.floor(r(14) * 8)]; H.wallc = prev ? (prev.wallc + 1 + a) % 5 : a; H.roofc = prev && prev.roofc === b ? (b + 1) % 5 : b; }   // [town] 8a: a house's wall paper and roof sheet: never its neighbour's
    HOUSES.push(H); prev = H;
  }
}
// the steaming pot: on the first shop of tread 2 near the stair (the town's kitchen, still warm)
{ let best = null; for (const H of HOUSES) if (H.k === 2 && H.shop && H.type === 'B' && (!best || Math.abs(Math.atan2(H.x - S.x, H.z - S.z)) < Math.abs(Math.atan2(best.x - S.x, best.z - S.z)))) best = H; if (best) best.shop = 5; }
// the tea house (the only open door), the summit tower (bell on its finial), the stilt house over the rim (bell under it)
const teaYaw = Math.atan2(Math.sin(TEA.ph), Math.cos(TEA.ph));
HOUSES.push({ kind: 'westhouse', x: TEA.x, z: TEA.z, y: Y(3), rot: teaYaw, type: 'B', k: 3, w: 11.5, d: 7, over: 0, bays: 4, st: 2, roof: 2, pal: 0, balc: 1, sign: 1, shop: 0, tea: 1, wear: 0.3, lan: 4, seed: 77, clear: 0, lit: 'always' });
const TOWER = { x: S.x, z: S.z, y: C.y + LV(0) + 3.2 };
HOUSES.push({ kind: 'westhouse', x: TOWER.x, z: TOWER.z, y: TOWER.y, rot: 0, type: 'T', k: 0, w: 7.2, d: 7.2, over: 0, bays: 2, st: 3, roof: 1, pal: 1, balc: 1, sign: 0, shop: 0, wear: 0.5, lan: 4, seed: 501, clear: 0 });
const HANG_PH = 0.32, HANG = at(rimR(0.32) + 0.3, HANG_PH);
HOUSES.push({ kind: 'westhouse', x: HANG.x, z: HANG.z, y: Y(7) + 0.2, rot: Math.atan2(-Math.sin(HANG_PH), -Math.cos(HANG_PH)), type: 'A', k: 7, w: 8.3, d: 6.5, over: 5.0, hang: 14, bays: 3, st: 2, roof: 2, pal: 3, balc: 1, sign: 0, shop: 0, wear: 0.7, lan: 2, seed: 909, clear: 0 });
// [west] round 6c: the inn (three storeys, galleries) — the widest wall-backed house of lanes 4–5 nearest the stair
{ let best = null; for (const H of HOUSES) if ((H.k === 4 || H.k === 5) && H.type === 'B' && H.bays === 3 && !H.back) { const ph = Math.atan2(H.x - S.x, H.z - S.z); if (!best || Math.abs(ph - 0.35) < Math.abs(Math.atan2(best.x - S.x, best.z - S.z) - 0.35)) best = H; }
  if (best) Object.assign(best, { style: 'inn', st: 3, roof: 2, balc: 1, sign: 1, shop: 0, lan: 4, pal: 1 }); }
const TEAH = HOUSES.find((H) => H.tea); if (TEAH) TEAH.style = 'tea';
for (const H of HOUSES) { if (H.type === 'T') H.style = 'tower'; if (H.hang) H.style = 'stilt'; }
/** [west] round 6c: the heights of a house (shared by the builder and the solids): base, storey heights, eave, roof rise and overhang. */
function dims(H) {
  const tower = H.type === 'T', st = H.st || 1, base = tower ? 0.5 : 0.25, hs = [];
  for (let i = 0; i < st; i++) hs.push(tower ? 3.0 : H.style === 'inn' ? [3.1, 2.75, 2.6][i] : i === 0 ? (H.shop || H.tea ? 3.1 : 2.9) : 2.7);
  let eave = base; for (let i = 0; i < st; i++) eave += hs[i] + (tower && i < st - 1 ? 0.15 : 0);
  const rr = hash2(H.seed || 1, 3, 9311), rf = H.roof || 0;
  H.base = base; H.hs = hs; H.eave = eave;
  H.rise = tower ? 3.6 : rf === 0 ? 1.7 + 0.3 * rr : rf === 1 ? 1.8 + 0.3 * rr : 2.0 + 0.3 * rr;
  H.ov = tower ? 1.0 : rf === 2 ? 0.95 : 0.85;
  return H;
}
const SOLIDS = [];
for (const H of HOUSES) {
  dims(H); H.clear = Math.hypot(H.w, H.d) / 2 + 0.3; PROPS.push(H);
  const tower = H.type === 'T', sh = tower ? 0.55 * (H.st - 1) : 0, hw = H.w / 2 - sh, hd = H.d / 2 - sh, n = 'lanterns.h' + SOLIDS.length;
  const y0 = H.over > 0 ? H.y - 0.45 : H.y - 1.2;
  SOLIDS.push({ id: n + '.body', box: { x: H.x, z: H.z, y0, y1: H.y + H.eave, hx: H.w / 2 + 0.12, hz: H.d / 2 + 0.12, rot: H.rot } });
  const ex = hw + H.ov * 0.75, ez = hd + H.ov * 0.75;
  SOLIDS.push({ id: n + '.eave', box: { x: H.x, z: H.z, y0: H.y + H.eave - 0.35, y1: H.y + H.eave + H.rise * 0.45, hx: ex, hz: ez, rot: H.rot } });
  const gable = !tower && H.roof === 0;
  SOLIDS.push({ id: n + '.ridge', box: { x: H.x, z: H.z, y0: H.y + H.eave + H.rise * 0.45, y1: H.y + H.eave + (tower ? H.rise * 0.6 : H.rise + 0.25), hx: gable ? ex : Math.max(0.9, hw * 0.6), hz: Math.max(0.9, ez * 0.45), rot: H.rot } });
  if (H.style === 'fire') for (const sx of [-1, 1]) SOLIDS.push({ id: n + '.fw' + sx, box: { x: H.x + Math.cos(H.rot) * sx * (H.w / 2), z: H.z - Math.sin(H.rot) * sx * (H.w / 2), y0: H.y + H.eave, y1: H.y + H.eave + H.rise + 0.9, hx: 0.3, hz: H.d / 2 + 0.3, rot: H.rot } });
}
// the shrine of the back garden (a small hall with the three unlit stone lanterns round it)
{ const q = at(40, Math.PI + 0.25); PROPS.push({ kind: 'shrine', x: q.x, z: q.z, rot: Math.PI + 0.25, s: 1.25, clear: 2.5 }); }
// the summit tower's finial (world y): roof top of a 3-storey tower on the summit flat
const FINIAL_Y = TOWER.y + 0.5 + 3 * 3.0 + 3.6 + 1.6;

// ---------------------------------------------------------------- lanterns: strings across the lanes, the lantern tree, pools of light
const laneR = (k, ph) => ({ a: bnd(k, ph) + 5.6, b: (k < 7 ? bnd(k + 1, ph) : rimR(ph)) - 4.4 });
const STRINGS = [];
function strings(k, ph0, ph1, step, row) {
  const pts = [];
  for (let ph = ph0; ph <= ph1 + 1e-9; ph += step / ((bnd(k, ph) + 8))) {
    if (rimR(ph) < bnd(k, ph) + 10) continue;
    const L = laneR(k, ph), a = at(L.a, ph), b = at(L.b, ph), mid = at((L.a + L.b) / 2, ph);
    if (blocked(mid.x, mid.z, 1)) continue;
    const y = Y(k) + 4.9 + 0.5 * hash2(k, Math.round(ph * 100), 7);
    pts.push({ x: mid.x, z: mid.z, y: y - 0.9, a: { x: a.x, y, z: a.z }, b: { x: b.x, y: y - 0.2, z: b.z }, ph });
  }
  if (!row) for (const q of pts) STRINGS.push({ kind: 'westlstring', x: q.a.x, y: q.a.y, z: q.a.z, to: q.b, seed: Math.round(q.ph * 1000) + k * 7, lit: 'always', clear: 0 });
  return pts;
}
for (let k = 1; k <= 6; k++) strings(k, -1.95, 1.95, k <= 3 ? 13 : 16, false);
// two rows (掠: skim the strings alight): lane 2 west of the stair, lane 5 east of it
const ROWS = [['lanterns.lane2', 2, -1.25, -0.2, 'charge'], ['lanterns.lane5', 5, 0.18, 0.7, undefined]];
const rowDefs = ROWS.map(([id, k, a, b, reward]) => ({ id, k, pts: strings(k, a, b, 7.5, true), reward }));
// the lantern tree in the square (灯树) — a real light pools under it; the tea house has the other
PROPS.push({ kind: 'westltree', x: SQ.x + Math.sin(SQ.ph) * 3, z: SQ.z + Math.cos(SQ.ph) * 3, y: Y(3), h: 13, seed: 3, lit: 'always', clear: 3.5 });
SOLIDS.push({ id: 'lanterns.tree', cyl: { x: SQ.x + Math.sin(SQ.ph) * 3, z: SQ.z + Math.cos(SQ.ph) * 3, y0: Y(3) - 0.5, y1: Y(3) + 14.2, r: 3.3 } });   // [west] the lantern tree is solid
// three wide pools of light (real lamps hung low over the stair landings): lane 1, lane 5, the quay
for (const [k, dph] of [[1, 0.2], [5, -0.14], [7, 0.12]]) { const ph = STAIR(k) + dph, L = laneR(k, ph), p = at(k === 7 ? bnd(7, ph) + 3 : (L.a + L.b) / 2 - 1.5, ph); PROPS.push({ kind: 'westlpole', x: p.x, z: p.z, rot: Math.atan2(Math.sin(ph), Math.cos(ph)), pool: 1, lit: 'always', clear: 1 }); }
// the covered bridge over the gully on tread 3 (风雨桥): deck at the lane, roofed
{ const ph = GPH, c = at(CB.rho, ph), t = { x: Math.cos(ph), z: -Math.sin(ph) };   // tangent of the ring (across the gully)
  PROPS.push({ kind: 'westcovbridge', x: c.x - t.x * (GW + 2), z: c.z - t.z * (GW + 2), y: Y(3), to: { x: c.x + t.x * (GW + 2), y: Y(3), z: c.z + t.z * (GW + 2) }, w: 3.4, seed: 5, clear: 0 });
  // [west] solid deck and roof; between them (2.6 m) and under the deck the gully stays open
  const rot = Math.atan2(t.x, t.z) - Math.PI / 2, hx = GW + 2.5;
  SOLIDS.push({ id: 'lanterns.cb.deck', box: { x: c.x, z: c.z, y0: Y(3) - 1.15, y1: Y(3) + 0.05, hx, hz: 2.1, rot } });
  SOLIDS.push({ id: 'lanterns.cb.roof', box: { x: c.x, z: c.z, y0: Y(3) + 2.65, y1: Y(3) + 5.4, hx, hz: 2.6, rot } }); }
// stone treads on the stair flights (props `stairs`: kerbs and steps over the terrain's ramp)
for (let k = 1; k <= 7; k++) { const ph = STAIR(k), b = bnd(k, ph), a = at(b + 4.6, ph), t = at(b - 3.6, ph); PROPS.push({ kind: 'weststeps', x: a.x, z: a.z, y: Y(k), to: { x: t.x, y: Y(k - 1), z: t.z }, w: 3.4, steps: k === 7 ? 6 : 14, clear: 2 }); }
for (const q of STRINGS) PROPS.push(q);
// the back gardens: three old stone lanterns that nobody lights (and where foxes come out: life reads 'lantern' props here)
for (const [rho, ph] of [[44, Math.PI - 0.15], [49, Math.PI + 0.5], [30, Math.PI - 0.9]]) { const q = at(rho, ph); PROPS.push({ kind: 'lantern', x: q.x, z: q.z, rot: ph, s: 0.85, clear: 1.3 }); }
// the masonry faces of the risers (westwall), in arcs between the stair, the square and the gully
for (let k = 1; k <= 7; k++) {
  let ph0 = null;
  for (let ph = -Math.PI; ph <= Math.PI + 1e-9; ph += 0.015) {
    const b = bnd(k, ph), p = at(b + 0.6, ph), ok = rimR(ph) > b + 2.5 && Math.abs(ph - STAIR(k)) > 2.1 / b && Math.hypot(p.x - SQ.x, p.z - SQ.z) > SQ.r + 2.5 && gullyAt(p.x, p.z) < 0.3;
    if (ok && ph0 === null) ph0 = ph;
    if ((!ok || ph + 0.015 > Math.PI) && ph0 !== null) { if (ph - ph0 > 0.04) { const q = at(b, ph0); PROPS.push({ kind: 'westwall', x: q.x, z: q.z, k, ph0, ph1: ph - (ok ? 0 : 0.015), clear: 0 }); } ph0 = null; }
  }
}

for (const [a0, a1, up] of [[1.72, 2.3, 1], [2.92, 3.54, 1], [-2.0, 0.86, 0]]) PROPS.push({ kind: 'westwall', x: SQ.x, z: SQ.z, k: 3, sq: 1, up, ph0: a0, ph1: a1, clear: 0 });   // [town] 8a: the cut round the square (beside the tea house) and the bank below it
for (const q of SOLIDS) W.addSolid(Object.assign({ region: 'lanterns' }, q));   // [west] round 6c: houses, roofs, the tree, the covered bridge

// ---------------------------------------------------------------- the island
const FLORA = [
  // the back: pines on the cliff terraces, bamboo by the pond; the front: a few old trees between houses (sakura, maple, a camphor-like broadleaf)
  { kinds: [['pine', 0.7, 0], ['maple', 0.3, 1.3]], clump: 18, per100m2: 0.9, minDist: 5, cover: { path: [0, 0.04], water: [0, 0] }, slopeMax: 0.5, mMin: 2.5, seed: 21,
    ages: [[0.6, 0.85, 0.3], [0.95, 1.2, 0.5], [1.25, 1.45, 0.2]], in: [{ x: S.x, z: S.z - 60, r: 70 }], out: [{ x: S.x, z: S.z, r: 14 }] },
  { kinds: [['sakura', 0.5, 0], ['maple', 0.5, 1]], clump: 16, per100m2: 0.22, minDist: 9, cover: { path: [0, 0.03], water: [0, 0] }, slopeMax: 0.35, mMin: 3, seed: 23,
    ages: [[0.7, 0.9, 0.4], [1.0, 1.2, 0.6]], out: [{ x: S.x, z: S.z, r: 14 }, { x: SQ.x, z: SQ.z, r: SQ.r + 2 }] },
  { kind: 'bamboo', per100m2: 3, minDist: 2.2, in: [{ x: POND.x, z: POND.z, r: 12 }], cover: { path: [0, 0.03], water: [0, 0] }, mMin: 2, s: [0.7, 1], seed: 25 },
  { kinds: [['bush', 0.5], ['fern', 0.5]], per100m2: 1.4, minDist: 1.8, cover: { path: [0, 0.04], water: [0, 0] }, slopeMax: 0.7, mMin: 1, s: [0.5, 0.9], seed: 27, patch: { scale: 12, threshold: 0 } },
  { kind: 'fern', per100m2: 3, minDist: 1.1, cover: { moss: [0.2, 1], path: [0, 0.03] }, mMin: 1, s: [0.4, 0.8], seed: 29 },
  { kind: 'flower', per100m2: 2, minDist: 1, cover: { grass: [0.4, 1], path: [0, 0.03] }, slopeMax: 0.3, mMin: 1.5, s: [0.4, 0.8], seed: 31, patch: { scale: 10, threshold: 0.2 } },
  { kind: 'lotus', per100m2: 6, minDist: 1.4, cover: { water: [0.95, 1] }, onWater: true, mMin: 1, s: [0.5, 0.9], seed: 33 },
  { kind: 'rock', per100m2: 0.5, minDist: 2.5, cover: { rock: [0.4, 1] }, mMin: 0.6, s: [0.5, 1.4], seed: 35 },
];
const TOWN = W.addIsland({ id: 'lanterns.town', region: 'lanterns', name: T('place.lanterns.town'), kind: 'town', x: C.x, y: C.y, z: C.z, rx: 112, rz: 112, rot: 0,
  profile: 'westtown', sq: 3, wob: 0.06, keels: [], depth: 100, H: LV(0) + 8, hill: 0, rimH: 0, lip: 2, rock: 'karst', features: F, flora: FLORA, props: PROPS });
const o = {};
const topAt = (x, z) => (W.sample(TOWN, x, z, o), o.m > 0 ? o.top : -Infinity);

// ---------------------------------------------------------------- bells
// 1 — on the finial of the summit tower, the highest roof of the town
W.addBell({ id: 'lanterns.finial', region: 'lanterns', island: 'lanterns.town', name: '浮灯集', pos: v(TOWER.x, FINIAL_Y + 1.5, TOWER.z) });
// 2 — among the stilts of the house that hangs over the rim, under its floor, over the cloud sea: reached from below
{ const out = { x: Math.sin(HANG_PH), z: Math.cos(HANG_PH) };
  W.addBell({ id: 'lanterns.stilts', region: 'lanterns', island: 'lanterns.town', name: '浮灯集', pos: v(HANG.x + out.x * 5.4, Y(7) - 6, HANG.z + out.z * 5.4) }); }
const bp = (id) => W.get('bell', id).pos;
W.addLane({ id: 'lanterns.stilts-finial', a: 'lanterns.stilts', b: 'lanterns.finial', r: 8, pts: [bp('lanterns.stilts'),
  v(HANG.x + Math.sin(HANG_PH) * 30, Y(7) - 2, HANG.z + Math.cos(HANG_PH) * 30), v(S.x + Math.sin(0.25) * 120, Y(2) + 40, S.z + Math.cos(0.25) * 120), v(S.x + 30, FINIAL_Y + 18, S.z + 40), bp('lanterns.finial')] });

// ---------------------------------------------------------------- 狐仙 at the tea house door, her gate above the roofs
{ const out = { x: Math.sin(TEA.ph), z: Math.cos(TEA.ph) }, n = { x: TEA.x + out.x * 6.8, z: TEA.z + out.z * 6.8 }; // [cast] 8a: out in the lane, clear of the two door lanterns (was 4.4: a white blaze)
  W.addNpc({ id: 'lanterns.huxian', who: 'huxian', region: 'lanterns', island: 'lanterns.town', pos: v(n.x, topAt(n.x, n.z) + 0.02, n.z), yaw: teaYaw, pose: 'stand', gate: 'lanternsgate' });
  const A = { x: S.x + Math.sin(-0.25) * 95, y: C.y + LV(0) + 62, z: S.z + Math.cos(-0.25) * 95 };
  W.addGate({ id: 'lanternsgate', name: T('place.lanterns.gate'), boss: 'huxian', region: 'lanterns', arena: { x: A.x, y: A.y, z: A.z, r: 130 }, trigger: 34, leash: 400,
    spawn: v(A.x, A.y + 6, A.z), bells: ['lanterns.finial', 'lanterns.stilts'], npc: 'lanterns.huxian' }); }

// ---------------------------------------------------------------- [look] 8b: the tables under the lantern tree, and who sits where at the fair (coda)
/* Six low tables stand in the square all year with nobody at them; on the night of the fair every stool is taken but one. The people themselves are quest's entries: one
   W.addNpc({ id: 'fair.' + who, who, region: 'lanterns', island: 'lanterns.town', pos, yaw, pose, cup }) for each of FAIR.seats (who → {pos, yaw, pose: 'sit' | 'stand', cup: 1}); `hers` = the free stool. */
const FAIR = { tree: { x: SQ.x + Math.sin(SQ.ph) * 3, y: Y(3), z: SQ.z + Math.cos(SQ.ph) * 3 }, tables: [], seats: {}, hers: null };
{ // [angle round the tree (deg from outward), distance, [[who | null (hers), angle at the table]]]: 牛郎 sits at 织女's right hand, 后羿 and 嫦娥 at neighbouring tables, 青女 a little apart
  const SET = [[35, 8.3, [['xianyue', -78], [null, 0], ['liezi', 78]]], [88, 8.3, [['xiang', -50], ['luoshen', 50]]], [140, 8.0, [['niulang', -52], ['zhinu', 52]]], [220, 8.0, [['tiye', -52], ['shangui', 52]]],
    [270, 8.3, [['fengbo', -50], ['houyi', 50]]], [322, 8.3, [['change', -50], ['jingwei', 50]]], [297, 11.4, [['qingnu', 0]]]];
  const T = FAIR.tree, D2 = Math.PI / 180; let n = 0;
  for (const [deg, R, who] of SET) {
    const a = SQ.ph + deg * D2, tx = T.x + Math.sin(a) * R, tz = T.z + Math.cos(a) * R, tb = { x: tx, z: tz, y: topAt(tx, tz), rot: a, n: n++, stools: [], small: who.length < 2 ? 1 : 0 };
    for (const [id, off] of who) {
      const b = a + off * D2, r = tb.small ? 0.92 : 1.22, x = tx + Math.sin(b) * r, z = tz + Math.cos(b) * r, st = { pos: v(x, topAt(x, z) + 0.09, z), yaw: Math.atan2(tx - x, tz - z), pose: 'sit', cup: 1 };
      tb.stools.push([x, z]); if (id) FAIR.seats[id] = st; else FAIR.hers = st;
    }
    FAIR.tables.push(tb); TOWN.props.push({ kind: 'westtea', x: tx, z: tz, y: tb.y, rot: a, v: tb.n, small: tb.small, stools: tb.stools, lit: 'always', clear: 0 });
  }
  { const a = SQ.ph + Math.PI, x = T.x + Math.sin(a) * 6.3, z = T.z + Math.cos(a) * 6.3; FAIR.seats.huxian = { pos: v(x, topAt(x, z) + 0.09, z), yaw: SQ.ph, pose: 'stand', cup: 1 }; }   // the hostess on her feet, a tray in her hands
}

// ---------------------------------------------------------------- rows, a wisp patch, a 风径, notes
for (const R of rowDefs) {
  const row = W.addRow({ id: R.id, region: 'lanterns', island: 'lanterns.town', kind: 'westlstring', pts: R.pts.map((q) => ({ x: q.x, y: Y(R.k) + 2.8, z: q.z })), s: 1, reward: R.reward });
  row.props.forEach((q, i) => { const P = R.pts[i]; TOWN.props.push(Object.assign(q, { x: P.a.x, y: P.a.y, z: P.a.z, to: P.b, seed: 900 + i * 13 + R.k, clear: 0 })); });
}
// [west] round 6c: the paving — worn flags of every lane (in arcs of ≤ 0.45 rad, one bake job each) and the square's rings
for (let k = 1; k <= 7; k++) { let ph0 = null;
  for (let ph = -2.6; ph <= 2.6 + 1e-9; ph += 0.03) { const ok = (k < 7 ? Math.min(bnd(k + 1, ph), rimR(ph) - 1) : rimR(ph) - 0.6) - bnd(k, ph) > 7.5 && Math.abs(ph - STAIR(k)) > 2.4 / bnd(k, ph) && Math.hypot(at(bnd(k, ph) + 7, ph).x - SQ.x, at(bnd(k, ph) + 7, ph).z - SQ.z) > SQ.r + 1 && gullyAt(at(bnd(k, ph) + 7, ph).x, at(bnd(k, ph) + 7, ph).z) < 0.3;
    if (ok && ph0 === null) ph0 = ph;
    if (ph0 !== null && (!ok || ph - ph0 >= 0.3 || ph + 0.03 > 2.6)) { if (ph - ph0 > 0.05) { const m = at(bnd(k, (ph0 + ph) / 2) + 7, (ph0 + ph) / 2); TOWN.props.push({ kind: 'westpave', x: m.x, z: m.z, k, ph0, ph1: ph, a: k === 7 ? 1.0 : 4.6, b: k === 7 ? 0.4 : 3.2, seed: k * 100 + Math.round(ph0 * 100), clear: 0 }); } ph0 = ok ? ph : null; }
  } }
{ const tr = { x: SQ.x + Math.sin(SQ.ph) * 3, z: SQ.z + Math.cos(SQ.ph) * 3 }; TOWN.props.push({ kind: 'westpave', sq: 1, x: SQ.x, z: SQ.z, tx: tr.x, tz: tr.z, seed: 3, clear: 0 }); }
// town pieces in three sectors (one draw each); `westflush` (last) hands them over
// [look2] 7a: 12 sectors × 3 bands (≤ 34 m · ≤ 62 m · beyond) → 36 cells: each its own bucket, its near detail drawn by distance (props LOD)
const NCELL = 36, SECT = (x, z) => { const ph = Math.atan2(x - S.x, z - S.z), rr = Math.hypot(x - S.x, z - S.z); return Math.min(11, Math.max(0, Math.floor((ph + Math.PI) / (2 * Math.PI) * 12))) * 3 + (rr > 62 ? 2 : rr > 34 ? 1 : 0); };   // [look2] 12 sectors × 3 bands
for (const q of TOWN.props) if (/^west(house|lstring|ltree|covbridge|wall|steps|lpole|pave|tea)$/.test(q.kind)) q.bucket = q.kind === 'westwall' && !q.sq ? SECT(...(() => { const m = at(bnd(q.k, (q.ph0 + q.ph1) / 2), (q.ph0 + q.ph1) / 2); return [m.x, m.z]; })()) : SECT(q.x, q.z);
for (let i = 0; i < NCELL * 2; i++) TOWN.props.push({ kind: 'westflush', x: S.x, z: S.z, shadow: 0, clear: 0, only: i, last: i === NCELL * 2 - 1 });   // [look2] 7a: one per cell × (casting, not)   // [west] 6c: one merge per job
TOWN._props = null;
{ const p = at(52, Math.PI + 0.35); W.addPatch({ id: 'lanterns.wisp', region: 'lanterns', island: 'lanterns.town', kind: 'wisp', pos: v(p.x, topAt(p.x, p.z) + 2.2, p.z), r: 9, n: 12 }); }
// through lane 4 from the west, over the stair, along lane 4 to the gully, down the gully under the covered bridge, out
{ // [west] round 6c: the rings sit in the middle of the free air of the lane (houses are solid now), every 0.13 rad
  let prevR = 0;
  const lp = (k, ph, dy) => { const y = Y(k) + (dy || 3.0), runs = []; let r0 = -1; const ra = bnd(k, ph) + 0.5, rb = (k < 7 ? bnd(k + 1, ph) : rimR(ph)) - 0.5;
    for (let r = ra; r <= rb + 0.25; r += 0.25) { const q = at(r, ph), ok = r <= rb && !W.inside(q.x, y, q.z, 2.3); if (ok && r0 < 0) r0 = r; if (!ok && r0 >= 0) { runs.push([r0, r - 0.25]); r0 = -1; } }
    let best = null; for (const R of runs) { const m = (R[0] + R[1]) / 2, sc = (R[1] - R[0]) - (prevR ? Math.abs(m - prevR) * 0.8 : 0); if (!best || sc > best[1]) best = [m, sc]; }
    const rr = best ? best[0] : (laneR(k, ph).a + laneR(k, ph).b) / 2; prevR = rr; const p = at(rr, ph); return v(p.x, y, p.z); };
  const lane4 = []; let lastPh = 0;
  for (let ph = -0.36; ph <= 0.6 + 1e-6; ph += 0.08) { const q = lp(4, ph);
    if (lane4.length && W.blocked(lane4[lane4.length - 1], q, 1.3)) { prevR = 0; const m = lp(4, (ph + lastPh) / 2); if (!W.inside(m.x, m.y, m.z, 2.3)) lane4.push(m); }
    if (!W.inside(q.x, q.y, q.z, 2.3)) { lane4.push(q); lastPh = ph; } }
  const g = (rho, y) => v(S.x + GU.x * rho, y, S.z + GU.z * rho);
  W.addCourse({ id: 'lanterns.lanes', region: 'lanterns', r: 2.2, pass: 3.4, reward: 'charge', pts: [lane4[0], lane4[3], v(502, Y(4) + 6.2, -1754), v(525, Y(4) + 2.4, -1763.5), v(535, Y(4) - 1.3, -1773), g(bnd(5, GPH) + 2, Y(5) - 2), g(rimR(GPH) + 14, Y(6) - 6)] }); }   // [score] 8r seven rings a rider at full wind can really thread (sixteen asked for bends of 3–9 m): in the lane, over the eaves, round its corner into the gully
W.addNote({ id: 'lanterns.quay', region: 'lanterns', pos: (() => { const p = at(bnd(7, 0.12) + 2.5, 0.12); return v(p.x, Y(7) + 2, p.z); })(), text: T('note.lanterns.quay'), draft: true });
W.addNote({ id: 'lanterns.tree', region: 'lanterns', pos: v(SQ.x - Math.sin(SQ.ph) * 4 + Math.cos(SQ.ph) * 6, Y(3) + 2.2, SQ.z - Math.cos(SQ.ph) * 4 - Math.sin(SQ.ph) * 6), text: T('note.lanterns.tree'), draft: true });
W.addNote({ id: 'lanterns.stilt', region: 'lanterns', pos: (() => { const p = at(rimR(HANG_PH) - 6, HANG_PH + 0.12); return v(p.x, topAt(p.x, p.z) + 2.2, p.z); })(), text: T('note.lanterns.stilt'), draft: true });
W.addNote({ id: 'lanterns.back', region: 'lanterns', pos: (() => { const p = at(47, Math.PI - 0.1); return v(p.x, topAt(p.x, p.z) + 2.2, p.z); })(), text: T('note.lanterns.back'), draft: true });
W.lanterns = { fair: FAIR, solids: SOLIDS.map((q) => q.id), dims, summit: S, square: SQ, tea: TEA, tower: TOWER, hang: HANG, houses: HOUSES, strings: STRINGS.length, rows: rowDefs.map((R) => R.id), LV, bnd, rimR, Y };
// ---------------------------------------------------------------- [quest] 归途: once 嫦娥's duel is won (flag way.fair) the winds she brought back carry her home: out of 广寒, down over every
// island she started from, slowly past the first torii, and into the square with the lantern tree
W.addLane({ id: 'fairway', kind: 'road', need: 'way.fair', a: null, b: null, r: 12, speed: 98, slow: { t: 0.5, w: 0.032, v: 38 },
  pts: [v(116, 390, 1384), v(124, 390, 1340), v(150, 372, 1236), v(168, 330, 1040), v(130, 262, 760), v(60, 190, 460), v(16, 120, 170), v(4, 62, -50), v(1, 36, -160), v(6, 38, -250), v(60, 62, -480), v(190, 86, -860), v(330, 92, -1260), v(424, 82, -1560), v(446, 56, -1738)],
  ends: [{ x: 116, y: 390, z: 1384, region: 'moon' }, { x: 446, y: 56, z: -1738, region: 'lanterns' }] });
})(typeof globalThis !== 'undefined' ? globalThis : this);
