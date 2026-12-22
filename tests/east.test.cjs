/* east (round 6a): 镜原 mirror · 霜晶原 frost · 广寒 moon — world data checks. Run: node tests/east.test.cjs */
'use strict';
const path = require('node:path'), cp = require('node:child_process');
const WB = require('./load.cjs');
const W = WB.world, M = WB.math, v = M.v;
let fails = 0, n = 0;
const check = (name, ok, info = '') => { n++; if (!ok) fails++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (info ? '  — ' + info : '')); };
const R3 = ['mirror', 'frost', 'moon'];
const mine = (x) => R3.includes(x.region);
const open = (p, pad) => !W.inside(p.x, p.y, p.z, pad);
const rnd = M.rng(0xea57);
const o = {};

// ---------------------------------------------------------------- determinism: a fresh process builds the same data
const fp = () => { const h = []; for (const i of W.islands.filter(mine)) { h.push(i.id, i.bounds.minX.toFixed(3)); const f = W.flora(i, i.bounds.minX, i.bounds.minZ, i.bounds.maxX, i.bounds.maxZ); h.push(f.length, f.length ? f[f.length >> 1].x.toFixed(4) : 0); h.push(W.props(i).length); }
  for (const b of W.bells.filter(mine)) h.push(b.id, b.pos.x.toFixed(3), b.pos.y.toFixed(3)); for (const q of W.npcs.filter(mine)) h.push(q.id, q.pos.y.toFixed(3)); return h.join('|'); };
const here = fp();
const there = cp.execFileSync(process.execPath, ['-e', `const WB=require(${JSON.stringify(path.join(__dirname, 'load.cjs'))});const W=WB.world,mine=(x)=>['mirror','frost','moon'].includes(x.region);const fp=${fp.toString()};process.stdout.write(fp())`]).toString();
check('determinism: a fresh load builds identical islands, flora, props, bells, npcs', here === there, `${here.length} chars`);

// ---------------------------------------------------------------- bells
const per = {}; for (const b of W.bells) if (mine(b)) per[b.region] = (per[b.region] || 0) + 1;
check('bells: mirror 2 · frost 2 · moon 0 (W.BELLS_PER)', per.mirror === 2 && per.frost === 2 && !per.moon && W.BELLS_PER.mirror === 2 && W.BELLS_PER.frost === 2, JSON.stringify(per));
let bad = [];
for (const b of W.bells.filter(mine)) {
  const p = b.pos; let ok = open(p, 0.8);
  let reach = false; for (let k = 0; k < 10 && !reach; k++) { const a = k * Math.PI / 4, up = k >= 8 ? (k === 8 ? 1 : -1) : 0.15; const q = { x: p.x + Math.cos(a) * 60 * (k < 8 ? 1 : 0), y: p.y + up * 60, z: p.z + Math.sin(a) * 60 * (k < 8 ? 1 : 0) }; if (!W.blocked(p, q, 1)) reach = true; }
  if (!ok || !reach) bad.push(b.id + (ok ? '' : ':solid') + (reach ? '' : ':shut'));
}
check('bells: in open air, reachable by a straight 60 m line', bad.length === 0, bad.join(' '));
{ // each bell sits where reaching it takes a thought: in the water under a torii lintel · under the tower cap · behind the fall · on the top tooth
  const t = W.get('bell', 'mirror.torii').pos, tw = W.get('bell', 'mirror.tower').pos, cv = W.get('bell', 'frost.cave').pos, th = W.get('bell', 'frost.tooth').pos;
  const fall = W.get('fall', 'frost.outlet'), tow = W.get('formation', 'mirror.tower'), rimY = W.get('island', 'frost').y;
  const nearTower = Math.hypot(tw.x - tow.path[0].x, tw.z - tow.path[0].z) < 22 && tw.y > tow.path[tow.path.length - 1].y - 16, nearFall = Math.hypot(cv.x - fall.from.x, cv.z - fall.from.z) < 120 && cv.y < rimY - 8;
  bad = W.bells.filter(mine).filter((b) => W.blocked(v(b.pos.x, b.pos.y + 20, b.pos.z), b.pos)).map((b) => b.id);
  check('bells: torii bell low between the posts · tower bell at the cap brim · cave bell under the rim line beside the fall · tooth bell over the highest rock · all open from 20 m above',
    t.y - W.MIRROR.level < 4.6 && nearTower && nearFall && th.y > 340 && bad.length === 0,
    `torii +${(t.y - W.MIRROR.level).toFixed(2)} m · tooth y ${th.y.toFixed(0)}`);
}

// ---------------------------------------------------------------- people + gates
bad = [];
for (const q of W.npcs.filter(mine)) { const g = W.surface(q.pos.x, q.pos.z, q.pos.y + 0.5); if (!open({ x: q.pos.x, y: q.pos.y + 0.9, z: q.pos.z }, 0.3) || !g || q.pos.y - g.y > 0.6) bad.push(q.id); }
check('npcs: jingwei qingnu change wugang yutu stand on ground in open air', bad.length === 0 && ['jingwei', 'qingnu', 'change', 'wugang', 'yutu'].every((w) => W.npcs.some((q) => q.who === w && mine(q))), bad.join(' '));
{ // 精卫 flies 34 m out along her yaw and back: over the rim into open air, the way clear
  const j = W.get('npc', 'mirror.jingwei'), fx = Math.sin(j.yaw), fz = Math.cos(j.yaw), a = v(j.pos.x, j.pos.y + 1.2, j.pos.z), b = v(j.pos.x + fx * 34, j.pos.y + 3, j.pos.z + fz * 34);
  const below = W.surface(b.x, b.z, b.y);
  check('jingwei: her 34 m trip leaves the island over the rim (open path, nothing under its end)', !W.blocked(a, b, 0.4) && !below, below ? 'ground under the end' : '');
}
{ // every figure is seen from the approach at 30 m: some direction 30 m out and 3 m up has a clear line of sight to the chest
  bad = [];
  for (const q of W.npcs.filter(mine)) { const c = v(q.pos.x, q.pos.y + 1, q.pos.z); let seen = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, e = v(c.x + Math.cos(a) * 30, c.y + 3, c.z + Math.sin(a) * 30); if (open(e, 1) && !W.blocked(e, c, 0.1)) seen++; } if (seen < 4) bad.push(q.id + ':' + seen); }
  check('npcs: seen from ≥ 4 of 16 approach directions at 30 m', bad.length === 0, bad.join(' '));
}
bad = [];
for (const id of ['mirrorgate', 'frostgate']) {
  const g = W.get('gate', id), q = W.get('npc', g.npc), a = g.arena, sp = g.duelSpawn;
  if (!g || !q || q.gate !== id || q.who !== g.boss || g.id !== g.region + 'gate') { bad.push(id + ':ids'); continue; }
  if (g.trigger < 30 || g.trigger > 40 || a.r < 100 || a.r > 160 || g.leash < a.r + 200) bad.push(id + ':sizes');
  if (!sp || W.inside(sp.x, sp.y, sp.z, 4)) bad.push(id + ':spawn');
  if (Math.hypot(q.pos.x - a.x, q.pos.z - a.z) > a.r) bad.push(id + ':npc far');
  for (const b of W.bells) if (Math.hypot(b.pos.x - a.x, b.pos.z - a.z) < g.trigger + 12 && Math.abs(b.pos.y - a.y) < 90) bad.push(id + ':bell ' + b.id);
  if (!g.bells.length || !g.bells.every((b) => W.get('bell', b) && W.get('bell', b).region === g.region)) bad.push(id + ':bells');
  let hit = 0; for (let i = 0; i < 800; i++) { const r = Math.sqrt(rnd()) * a.r * 0.9, t = rnd() * Math.PI * 2, p = { x: a.x + Math.cos(t) * r, y: a.y + (rnd() - 0.5) * 40, z: a.z + Math.sin(t) * r }; if (!open(p, 2)) hit++; }
  if (hit) bad.push(id + ':arena ' + hit);
}
check('gates: mirrorgate 精卫 · frostgate 青女 (docs/api/world.md §gates sizes; arena clear 0.9 r × ±20 m)', bad.length === 0, bad.join(' '));

// ---------------------------------------------------------------- 镜原: a level plain under water; the torii line; the tower
{
  const isl = W.get('island', 'mirror'), Mi = W.MIRROR; let lvl = 0, off = 0, cnt = 0;
  for (let i = 0; i < 3000; i++) { const x = isl.x + (rnd() - 0.5) * 560, z = isl.z + (rnd() - 0.5) * 480; W.cover(isl, x, z, o); if (o.m < 10) continue; cnt++; if (Math.abs(o.top - Mi.floor) < 0.005) lvl++; else if (o.top < Mi.floor - 0.01) off++; }
  check('mirror: ≥ 70 % of the plain is the level salt floor (y 40.30), nothing under it, water 6 cm over it', lvl / cnt > 0.7 && off === 0 && Math.abs(Mi.level - Mi.floor - 0.06) < 1e-6, `${(100 * lvl / cnt).toFixed(0)} % level, ${off} below`);
  const tor = W.props(isl).filter((p) => p.kind === 'storii'), vs = new Set(tor.map((p) => p.v));
  const toC = tor.map((p) => Math.hypot(p.x - Mi.x, p.z - Mi.z));
  check('mirror: 6 stone torii in a line to the centre, ≥ 4 different individuals, standing in the water', tor.length === 6 && vs.size >= 4 && toC.every((d, i) => i === 0 || d < toC[i - 1]) && tor.every((p) => p.y < Mi.level), `${vs.size} variants`);
  const lamps = W.rows.find((r) => r.id === 'mirror.lamps');
  check('mirror: a row of floating lanterns on the water', lamps && lamps.pts.length >= 8 && lamps.props.every((q) => q.kind === 'floatlamp'));
}
// ---------------------------------------------------------------- 霜晶原: crater, ice, outlet, course
{
  const isl = W.get('island', 'frost'), F = W.FROST; let ice = 0, cnt = 0, lake = 0;
  for (let i = 0; i < 1500; i++) { const r = Math.sqrt(rnd()) * F.rIce, t = rnd() * Math.PI * 2, x = F.x + Math.cos(t) * r, z = F.z + Math.sin(t) * r; W.cover(isl, x, z, o); cnt++; if (r > F.rLake + 2 && r < F.rIce - 6) { if (Math.abs(o.top - F.level) < 0.05) ice++; } else if (r < F.rLake - 2 && o.water > 0.99 && Math.abs(o.waterY - F.level) < 0.01) lake++; }
  check('frost: open water in the middle (pool at the ice level), an ice shelf round it', lake > 300 && ice > 300, `${lake} lake · ${ice} ice samples`);
  let ring = []; for (let k = 0; k < 48; k++) { const t = k / 48 * Math.PI * 2; W.sample(isl, F.x + Math.sin(t) * 132, F.z + Math.cos(t) * 132, o); ring.push(o.top); }
  const mx = Math.max(...ring), mn = Math.min(...ring);
  check('frost: a jagged crater rim (teeth to ≥ 340, the outlet gap ≤ 296)', mx >= 340 && mn <= 296, `rim ${mn.toFixed(0)}…${mx.toFixed(0)}`);
  const c = W.courses.find((q) => q.id === 'frost.rim'); bad = []; c.pts.forEach((p, i) => { if (!open(p, c.r * 0.7)) bad.push(i); });
  check('frost: 风径 round the rim, rings clear (0.7 r)', c.pts.length >= 10 && bad.length === 0, bad.join(' '));
  const fl = W.get('fall', 'frost.outlet');
  check('frost: the outlet falls into the cloud sea', fl && fl.kind === 'water' && fl.to.y <= W.CLOUD_Y + 1);
  const wx = W.weatherAt(F.x, 310, F.z);
  check('frost: snow in the air over the crater', wx.snow > 0.6, `snow ${wx.snow.toFixed(2)}`);
}
// ---------------------------------------------------------------- 广寒: the arrival, the tree, the three
{
  const Mo = W.MOON, isl = W.get('island', 'moon'), ms = W.get('lane', 'moonstair'), end = ms.pts[ms.pts.length - 1];
  const g = W.surface(end.x, end.z, end.y);
  let lanes = true; for (let t = 0.85; t <= 1.0001; t += 0.01) { W.lanePoint(ms, t, o); if (!open(o, 4)) lanes = false; }
  check('moon: 月阶 lands over the south rim in clear air (≥ 8 m over ground, last 15 % of the lane open by 4 m)', lanes && (!g || end.y - g.y >= 8) && Math.abs(isl.x - Mo.x) < 1e-9 && isl.y === Mo.y && Math.abs(isl.z - Mo.z) < 1e-9,
    g ? `${(end.y - g.y).toFixed(1)} m over ground` : 'over the rim');
  const fl = W.flora(isl, isl.bounds.minX, isl.bounds.minZ, isl.bounds.maxX, isl.bounds.maxZ), cas = fl.filter((p) => p.kind === 'cassia');
  check('moon: one great cassia; no bell, one gate (moonhall, after moon.arrived); 嫦娥 玉兔 吴刚', cas.length === 1 && !W.bells.some((b) => b.region === 'moon') && W.gates.filter((q) => q.region === 'moon').map((q) => q.id + ':' + q.need).join() === 'moonhall:moon.arrived' && W.npcs.filter((q) => q.region === 'moon').length === 3); // [duelsC] the duet's gate
  const wx = W.weatherAt(Mo.x, Mo.y + 8, Mo.z);
  check('moon: weather row with petals', wx.petals > 0.4, `petals ${wx.petals.toFixed(2)}`);
  bad = []; for (const q of W.npcs) for (const p of fl) if (p.kind !== 'cassia' && ['bush', 'flower', 'rock'].includes(p.kind) && Math.hypot(p.x - q.pos.x, p.z - q.pos.z) < 1.2 && q.region === 'moon') bad.push(q.id + ':' + p.kind);
  check('moon: figures stand clear of plants (1.2 m)', bad.length === 0, bad.join(' '));
}
// ---------------------------------------------------------------- clearances: trees off figures, notes and rows in open air
{
  bad = [];
  const TREES = new Set(['birch', 'rimebirch', 'cassia', 'pine']);
  for (const isl of W.islands.filter(mine)) for (const p of W.flora(isl, isl.bounds.minX, isl.bounds.minZ, isl.bounds.maxX, isl.bounds.maxZ)) {
    if (!TREES.has(p.kind)) continue;
    for (const q of W.npcs) if (mine(q) && Math.hypot(p.x - q.pos.x, p.z - q.pos.z) < (p.kind === 'cassia' ? 2.5 : 2)) bad.push(q.id + '@' + p.kind);
    for (const c of W.courses) if (mine(c)) for (const r of c.pts) if (Math.hypot(r.x - p.x, r.z - p.z) < c.r && r.y < p.y + 16 * p.s) bad.push('ring@' + p.kind);
  }
  for (const nt of W.notes.filter(mine)) if (!open(nt.pos, 0.6)) bad.push('note ' + nt.id);
  const nn = {}; for (const nt of W.notes.filter(mine)) nn[nt.region] = (nn[nt.region] || 0) + 1;
  check('clearances: trees 2 m off figures and out of rings; notes in open air; 3–5 notes per region', bad.length === 0 && nn.mirror >= 3 && nn.mirror <= 5 && nn.frost >= 3 && nn.frost <= 5, bad.slice(0, 6).join(' ') + ' ' + JSON.stringify(nn));
}
// ---------------------------------------------------------------- query timings over the new islands (contract: usable 50k×/frame)
{
  const pts = []; for (let i = 0; i < 20000; i++) { const R = W.get('region', R3[i % 3]); pts.push(v(R.x + (rnd() - 0.5) * R.r * 1.6, R.y + (rnd() - 0.3) * 90, R.z + (rnd() - 0.5) * R.r * 1.6)); }
  const out = { x: 0, y: 0, z: 0 }; let t0 = process.hrtime.bigint();
  for (const p of pts) W.surface(p.x, p.z); const tS = Number(process.hrtime.bigint() - t0) / 1e6; t0 = process.hrtime.bigint();
  for (const p of pts) W.inside(p.x, p.y, p.z, 0.5); const tI = Number(process.hrtime.bigint() - t0) / 1e6; t0 = process.hrtime.bigint();
  for (const p of pts) W.resolve(p, 0.6, out); const tR = Number(process.hrtime.bigint() - t0) / 1e6;
  let bad2 = 0; for (const p of pts) { W.resolve(p, 0.6, out); if (W.inside(out.x, out.y, out.z, 0.0)) bad2++; }
  check('queries: 2e4 surface / inside / resolve in the new regions (≤ 20 / 30 / 120 ms); resolve never leaves a point inside', tS < 20 && tI < 30 && tR < 120 && bad2 === 0,
    `${tS.toFixed(1)} / ${tI.toFixed(1)} / ${tR.toFixed(1)} ms, ${bad2} inside`);
}
console.log(fails ? `EAST FAIL (${fails}/${n})` : `EAST PASS (${n} checks)`);
if (fails) process.exitCode = 1;
