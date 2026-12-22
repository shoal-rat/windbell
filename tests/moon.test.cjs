/* moon (round 6c): 广寒 — the composition from 望月台 as numbers, the stair, the figures. Run: node tests/moon.test.cjs */
'use strict';
const WB = require('./load.cjs');
const W = WB.world, o = {};
let fails = 0, n = 0;
const check = (name, ok, info = '') => { n++; if (!ok) fails++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (info ? '  — ' + info : '')); };
const DEG = 180 / Math.PI;
const ML = Math.hypot(0.12, 0.42, 0.9), MD = [0.12 / ML, 0.42 / ML, 0.9 / ML];      // the moon on the dome (sky-day.js MOON)
const SKY = WB.sky || null, R = ((SKY && SKY.MOON_RADIUS) || 0.034) * DEG;            // disc radius (sky.js MOON_RADIUS: render-side, 0.034 rad)
const mEl = Math.asin(MD[1]) * DEG, mAz = Math.atan2(MD[0], MD[2]) * DEG, limb = mEl - R;
const I = W.MOONISLE, Mo = W.MOON, isl = W.get('island', 'moon');
const near = [];
/** highest elevation of any land (terrain of every island) per azimuth across the disc band, from eye E */
function skyline(E) {
  let worst = -90;
  for (let da = -(R + 0.6); da <= R + 0.6; da += 0.3) {
    const az = (mAz + da) / DEG, hx = Math.sin(az), hz = Math.cos(az);
    for (let d = 15; d < 1100; d += 0.6) {
      const x = E.x + hx * d, z = E.z + hz * d; near.length = 0;
      for (const i of W.islandsNear(x, z, 0, near)) { W.sample(i, x, z, o); if (o.m > 0) worst = Math.max(worst, Math.atan2(o.top - E.y, d) * DEG); }
    }
  }
  return worst;
}
// ---------------------------------------------------------------- the picture from the lip: the moon clear above the island
const LIP = { x: 16, y: 203.5, z: 902 };
const s0 = skyline(LIP);
check('lip: land under the disc stays ≥ 1.5° below its lower limb', limb - s0 >= 1.5, `skyline ${s0.toFixed(2)}° · limb ${limb.toFixed(2)}° · margin ${(limb - s0).toFixed(2)}°`);
const TH = 40;   // the cassia's height (flora-moon.js CASSIA_H)
const dT = Math.hypot(I.tree.x - LIP.x, I.tree.z - LIP.z), eTop = Math.atan2(I.tree.y + TH - LIP.y, dT) * DEG, eGnd = Math.atan2(I.tree.y - LIP.y, dT) * DEG;
const aT = Math.atan2(I.tree.x - LIP.x, I.tree.z - LIP.z) * DEG;
check('lip: the cassia stands on the moon line and its crown reaches into the lower half of the disc', Math.abs(aT - mAz) < 0.5 && eTop > limb + 0.6 && eTop < mEl + 0.6 && eGnd < limb - 1.5,
  `az ${aT.toFixed(2)}° (moon ${mAz.toFixed(2)}°) · crown top ${eTop.toFixed(2)}° · root ${eGnd.toFixed(2)}° · disc ${limb.toFixed(2)}–${(mEl + R).toFixed(2)}°`);
// ---------------------------------------------------------------- and from the first third of the stair
const ms = W.get('lane', 'moonstair');
let worst = 99, at = '';
for (const t of [0.12, 0.2, 0.27, 0.34]) { W.lanePoint(ms, t, o); const E = { x: o.x, y: o.y, z: o.z }, s = skyline(E); if (limb - s < worst) { worst = limb - s; at = `t ${t} (${E.x.toFixed(0)}, ${E.y.toFixed(0)}, ${E.z.toFixed(0)})`; } }
check('stair, first third: the moon keeps clear of the skyline (≥ 1.5°)', worst >= 1.5, `least margin ${worst.toFixed(2)}° at ${at}`);
// ---------------------------------------------------------------- the stair ends on the rim
W.lanePoint(ms, 1, o); const end = { x: o.x, y: o.y, z: o.z }, g = W.surface(end.x, end.z, end.y + 1);
check('stair: ends over the bay of the south rim, 8–14 m over its ground', g && g.island && g.island.id === 'moon' && end.y - g.y >= 8 && end.y - g.y <= 14 && Math.hypot(end.x - I.bay.x, end.z - I.bay.z) < 6,
  g ? `${(end.y - g.y).toFixed(1)} m over ${g.island.id}` : 'over air');
// ---------------------------------------------------------------- the island: highest land, outside the other discs
let mx = -1e9, other = -1e9;
for (let x = isl.bounds.minX; x < isl.bounds.maxX; x += 2) for (let z = isl.bounds.minZ; z < isl.bounds.maxZ; z += 2) { W.sample(isl, x, z, o); if (o.m > 0) mx = Math.max(mx, o.top); }
// [orch] 7a: an island's analytic bound is conservative (it adds every feature's height: 霜晶原 438 m against a real top of
// 352 m) and was NaN for islands with a crest, which this line used to skip — so the highest rivals were never compared.
// Islands whose bound comes within 40 m of the moon isle's top are sampled for their real top.
for (const i of W.islands) {
  if (i.region === 'moon') continue;
  const b = i.bounds; let top = b.maxY;
  if (!(top < mx - 40)) { top = -1e9; const st = Math.max(2, (b.maxX - b.minX) / 160); for (let x = b.minX; x < b.maxX; x += st) for (let z = b.minZ; z < b.maxZ; z += st) { W.sample(i, x, z, o); if (o.m > 0) top = Math.max(top, o.top); } }
  other = Math.max(other, top);
}
let clash = ''; for (const r of W.regions) if (r.id !== 'moon' && Math.hypot(Mo.x - r.x, Mo.z - r.z) < r.r + Mo.r + 10) clash += r.id + ' ';
check('island: the highest land of the world, clear of the other regions\' discs', mx > other && !clash, `top ${mx.toFixed(1)} vs others ${other.toFixed(1)} ${clash}`);
// ---------------------------------------------------------------- the three stand on ground; the mortar, the tree, the hall where the duet rings them
let bad = [];
for (const q of W.npcs.filter((x) => x.region === 'moon')) { W.sample(isl, q.pos.x, q.pos.z, o); if (!(o.m > 0.5) || Math.abs(q.pos.y - o.top) > 0.1) bad.push(q.id); }
check('figures: 嫦娥 玉兔 吴刚 stand on the island\'s ground', bad.length === 0 && W.npcs.filter((x) => x.region === 'moon').length === 3, bad.join(' '));
const ch = W.npcs.find((q) => q.id === 'moon.change'), lookA = Math.atan2(0 - ch.pos.x, -10 - ch.pos.z);
W.sample(isl, ch.pos.x + Math.sin(lookA) * 14, ch.pos.z + Math.cos(lookA) * 14, o);
check('嫦娥: at the south rim, the world below her (no land 14 m in front)', !(o.m > 0), '');
const fl = W.flora(isl, isl.bounds.minX, isl.bounds.minZ, isl.bounds.maxX, isl.bounds.maxZ), cas = fl.filter((p) => p.kind === 'cassia');
check('one cassia, at W.MOONISLE.tree; the osmanthus grove ≥ 5 trees', cas.length === 1 && Math.hypot(cas[0].x - I.tree.x, cas[0].z - I.tree.z) < 0.1 && fl.filter((p) => p.kind === 'osmanthus').length >= 5,
  `${fl.filter((p) => p.kind === 'osmanthus').length} osmanthus`);
const pr = W.props(isl), kinds = new Set(pr.map((p) => p.kind));
check('props: the hall, the mortar, the herb garden, lanterns (no props-east kinds)', ['mhall', 'mmortar', 'mherbs', 'mlamp'].every((k) => kinds.has(k)) && !['jadehall', 'mortar', 'moonlamp'].some((k) => kinds.has(k)), [...kinds].join(' '));
const wet = I.pools.filter((p) => { const c = W.cover(isl, p.x, p.z, {}); return c.water > 0.9; }).length;
check('rimstone pools hold water; falls spill over the rim to the cloud sea', wet === I.pools.length && W.falls.filter((f) => f.region === 'moon' && f.to.y <= W.CLOUD_Y + 1).length >= 3, `${wet}/${I.pools.length} wet`);
console.log(fails ? `MOON FAIL (${fails} of ${n})` : `MOON PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
