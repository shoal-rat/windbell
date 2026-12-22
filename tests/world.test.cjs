/* WB.world tests: determinism, watertight rims, open-air content, arena flatness, resolve post-condition,
   flora partition invariance, lane clearance, world bounds, perf budgets. Run: node tests/world.test.cjs */
const assert = require('node:assert/strict');
const path = require('node:path');
const WB = require('./load.cjs');
const W = WB.world, M = WB.math;
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); if (!ok) fails++; };
const rnd = M.rng(12345);
const now = () => Number(process.hrtime.bigint()) / 1e6;

// ---------------------------------------------------------------- determinism: fresh load → identical samples
{
  const probe = (Wx) => { const o = {}, acc = []; for (const isl of Wx.islands) for (let i = 0; i < 12; i++) { const a = i * 0.7, r = (i / 12) * isl.rx; Wx.sample(isl, isl.x + Math.cos(a) * r, isl.z + Math.sin(a) * r, o); acc.push(o.m, o.top, o.bot); } return acc; };
  const A = probe(W);
  const root = path.join(__dirname, '..'), manifest = require(path.join(root, 'src/manifest.js'));
  const saved = globalThis.WB; globalThis.WB = {};
  for (const f of manifest.files.pure) { const p = require.resolve(path.join(root, f)); delete require.cache[p]; require(p); }
  const W2 = globalThis.WB.world; globalThis.WB = saved;
  const B = probe(W2);
  check('determinism: fresh load gives identical samples', A.length === B.length && A.every((x, i) => x === B[i]), `${A.length} values`);
  const fa = W.flora(W.get('island', 'bamboo'), -110, -90, -60, -40), fb = W2.flora(W2.get('island', 'bamboo'), -110, -90, -60, -40);
  check('determinism: flora identical', JSON.stringify(fa) === JSON.stringify(fb), `${fa.length} plants`);
  check('determinism: same content counts', W.islands.length === W2.islands.length && W.formations.length === W2.formations.length && W.bells.length === W2.bells.length);
}

// ---------------------------------------------------------------- fixed home layout (DESIGN §4.4)
{
  const want = { start: [0, 0, -174], bamboo: [-83, 6, -61], pond: [88, -4, -22], tower: [-62, 14, 62], gate: [16, 8, 136] };
  let ok = true; for (const id in want) { const i = W.get('island', id); ok = ok && i && i.x === want[id][0] && i.y === want[id][1] && i.z === want[id][2]; }
  const bells = { bamboo: [-80, 25, -61], pond: [86, 23, -22], tower: [-62, 64, 62] };
  for (const id in bells) { const b = W.get('bell', id); ok = ok && b && b.pos.x === bells[id][0] && b.pos.y === bells[id][1] && b.pos.z === bells[id][2]; }
  const g = W.get('gate', 'moongate'); ok = ok && g.trigger === 37 && g.leash === 420 && g.arena.r === 150;
  const sm = Math.hypot(W.spawn.pos.x, W.spawn.pos.y - 14, W.spawn.pos.z + 182);
  check('home layout fixed (ids, isles, bells, gate; spawn within 12 m of §4.4)', ok && sm <= 12, `spawn moved ${sm.toFixed(1)} m`);
}

// ---------------------------------------------------------------- watertight rim + top ≥ bot
{
  const o = {}; let worst = 0, inv = 0, n = 0;
  for (const isl of W.islands) {
    for (let k = 0; k < 64; k++) {
      const a = k / 64 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let lo = 0, hi = Math.max(isl.bounds.maxX - isl.x, isl.bounds.maxZ - isl.z) * 1.5;
      for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; W.sample(isl, isl.x + ca * mid, isl.z + sa * mid, o); if (o.m > 0) lo = mid; else hi = mid; }
      W.sample(isl, isl.x + ca * lo, isl.z + sa * lo, o); worst = Math.max(worst, o.top - o.bot); n++;
    }
    for (let i = 0; i < 200; i++) { const x = isl.bounds.minX + rnd() * (isl.bounds.maxX - isl.bounds.minX), z = isl.bounds.minZ + rnd() * (isl.bounds.maxZ - isl.bounds.minZ); W.sample(isl, x, z, o); if (o.m >= 0 && o.top < o.bot - 1e-9) inv++; }
  }
  check('watertight rim (top − bot at m→0)', worst < 0.05, `max gap ${worst.toFixed(4)} m over ${n} rim points`);
  check('top ≥ bot everywhere inside', inv === 0, `${inv} violations`);
}

// ---------------------------------------------------------------- open air: bells, notes, spawn
{
  for (const b of W.bells) {
    const p = b.pos;
    check(`bell ${b.id} open air (2 m clearance)`, !W.inside(p.x, p.y, p.z, 2));
    check(`bell ${b.id} reachable from 20 m above`, !W.blocked({ x: p.x, y: p.y + 20, z: p.z }, p));
  }
  let bad = []; for (const n of W.notes) if (W.inside(n.pos.x, n.pos.y, n.pos.z, 2)) bad.push(n.id);
  check('notes in open air (2 m clearance)', bad.length === 0, `${W.notes.length} notes ${bad.join(' ')}`);
  bad = []; for (const n of W.notes) if ([...n.text].length > 28) bad.push(n.id);
  check('note texts ≤ 28 characters', bad.length === 0, bad.join(' '));
  const s = W.spawn.pos;
  check('spawn in open air (2 m clearance)', !W.inside(s.x, s.y, s.z, 2));
  const sf = W.surface(s.x, s.z);
  check('spawn above a landing terrace', !!sf && sf.island.id === 'start' && s.y - sf.y > 4, sf ? `ground ${sf.y.toFixed(2)}` : 'no ground');
}

// ---------------------------------------------------------------- arena flatness
{
  const isl = W.get('island', 'gate'), o = {}; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 2000; i++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 21; W.sample(isl, 16 + Math.cos(a) * r, 136 + Math.sin(a) * r, o); lo = Math.min(lo, o.top); hi = Math.max(hi, o.top); }
  check('gate arena flat within ±0.3 m (r 21)', hi - lo <= 0.6 && Math.abs((hi + lo) / 2 - 13) < 0.3, `y ${lo.toFixed(3)}..${hi.toFixed(3)}`);
  const arch = W.get('formation', 'moonarch'), L = W.loft(arch);
  // opening: free line from the arena centre toward the moon passes under the arch
  const mo = M.unit(M.v(0.12, 0.42, 0.9)), a = M.v(16, 14, 136), b = M.add(a, M.mul(mo, 90));
  check('moon visible through the arch from the arena', !W.blocked(a, b), `loft length ${L.length.toFixed(1)} m`);
  let wmin = Infinity; for (let y = 13; y < 34; y += 3) { let l = 16, r = 16; while (!W.inside(l, y, 186) && l > -30) l -= 0.25; while (!W.inside(r, y, 186) && r < 60) r += 0.25; wmin = Math.min(wmin, r - l); }
  let h = 13; while (!W.inside(16, h, 186) && h < 120) h += 0.25;
  check('arch opening ≈ 30 m wide × 38 m high', wmin > 24 && wmin < 36 && h - 11.5 > 33 && h - 11.5 < 44, `width ${wmin.toFixed(1)} m (y 13..34) height ${(h - 11.5).toFixed(1)} m`);
}

// ---------------------------------------------------------------- resolve post-condition
{
  const out = {}; let bad = 0, hits = 0;
  const cand = W.islands.concat(W.formations.map((f) => ({ x: (f.bounds.minX + f.bounds.maxX) / 2, z: (f.bounds.minZ + f.bounds.maxZ) / 2, y: (f.bounds.minY + f.bounds.maxY) / 2, rx: (f.bounds.maxX - f.bounds.minX) / 2, depth: (f.bounds.maxY - f.bounds.minY) / 2 })));
  for (let i = 0; i < 20000; i++) {
    const c = cand[Math.floor(rnd() * cand.length)], R = (c.rx || 20) * 1.2;
    const p = { x: c.x + (rnd() * 2 - 1) * R, y: c.y + (rnd() * 2 - 1) * (c.depth || 40) * 1.1 + 4, z: c.z + (rnd() * 2 - 1) * R };
    const r = 0.5 + rnd() * 1.5; W.resolve(p, r, out); if (out.hit) hits++;
    if (W.inside(out.x, out.y, out.z)) bad++;
  }
  check('resolve: result never inside', bad === 0, `${bad} bad / 20000 (hits ${hits})`);
  const g = W.surface(-83, -61); W.resolve({ x: -83, y: g.y + 0.3, z: -61 }, 1, out);
  check('resolve: landing pushes straight up on gentle ground', out.floor && Math.abs(out.x + 83) < 1e-9 && Math.abs(out.y - (g.y + 1)) < 1e-6);
}

// ---------------------------------------------------------------- flora partition invariance + kinds
{
  const KINDS = new Set('sakura pine bamboo maple wisteria cedar willow birch bush fern reed lotus flower mushroom rock stump rice azalea ginkgo pampas log'.split(' '));
  let ok = true, total = 0, unknown = 0;
  const key = (p) => `${p.kind}|${p.x.toFixed(4)}|${p.z.toFixed(4)}`;
  for (const id of ['start', 'bamboo', 'pond', 'tower', 'gate']) {
    const isl = W.get('island', id), b = isl.bounds;
    const whole = W.flora(isl, b.minX, b.minZ, b.maxX, b.maxZ); total += whole.length;
    for (const p of whole) if (!KINDS.has(p.kind)) unknown++;
    const mx = b.minX + (b.maxX - b.minX) * 0.37, mz = b.minZ + (b.maxZ - b.minZ) * 0.61;
    const parts = [].concat(W.flora(isl, b.minX, b.minZ, mx, mz), W.flora(isl, mx, b.minZ, b.maxX, mz), W.flora(isl, b.minX, mz, mx, b.maxZ), W.flora(isl, mx, mz, b.maxX, b.maxZ));
    const A = whole.map(key).sort(), B = parts.map(key).sort();
    if (A.length !== B.length || A.some((x, i) => x !== B[i])) { ok = false; console.log('  partition mismatch', id, A.length, B.length); }
    if (JSON.stringify(whole) !== JSON.stringify(W.flora(isl, b.minX, b.minZ, b.maxX, b.maxZ))) { ok = false; console.log('  order unstable', id); }
  }
  check('flora: rect-partition invariant + order stable', ok, `${total} plants on home isles`);
  check('flora: kinds from the vocabulary', unknown === 0);
  const pond = W.get('island', 'pond'), pb = pond.bounds, fl = W.flora(pond, pb.minX, pb.minZ, pb.maxX, pb.maxZ);
  const cv = {}; let lotusOk = true; for (const p of fl) if (p.kind === 'lotus') { W.cover(pond, p.x, p.z, cv); if (cv.water < 0.9 || Math.abs(p.y - cv.waterY) > 1e-9) lotusOk = false; }
  check('flora: lotus float on pool water', lotusOk && fl.some((p) => p.kind === 'lotus'), `${fl.filter((p) => p.kind === 'lotus').length} lotus`);
  const bam = W.get('island', 'bamboo'), bb = bam.bounds, bf = W.flora(bam, bb.minX, bb.minZ, bb.maxX, bb.maxZ);
  check('flora: dense bamboo grove', bf.filter((p) => p.kind === 'bamboo').length > 800, `${bf.filter((p) => p.kind === 'bamboo').length} culms`);
}

// ---------------------------------------------------------------- cover sanity
{
  const o = {}; const pond = W.get('island', 'pond'), gate = W.get('island', 'gate');
  W.cover(pond, 84, -20, o); const water = o.water, wy = o.waterY;
  W.cover(gate, 16, 136, o); const pave = o.path;
  let sumOk = true; for (const isl of W.islands.slice(0, 40)) for (let i = 0; i < 30; i++) { W.cover(isl, isl.x + (rnd() - 0.5) * isl.rx, isl.z + (rnd() - 0.5) * isl.rz, o); const s = o.grass + o.path + o.rock + o.moss + o.sand + o.snow + o.water; if (Math.abs(s - 1) > 1e-6) sumOk = false; }
  check('cover: pool water + level, paved arena, weights sum to 1', water > 0.99 && wy === 6.2 && pave > 0.99 && sumOk, `water ${water.toFixed(2)} y ${wy} pave ${pave.toFixed(2)}`);
}

// ---------------------------------------------------------------- lanes clear terrain and formations by ≥ 4 m
{
  const o = {};
  for (const l of W.lanes) {
    let bad = 0, n = Math.ceil(l.length);
    for (let i = 0; i <= n; i++) { W.lanePoint(l, i / n, o); if (W.inside(o.x, o.y, o.z, 4)) bad++; }
    // [ways] bell lanes end at their bells; ways that open on a flag (鹊桥, 月阶) end within 20 m of their anchors
    const a = l.need ? l.ends[0] : W.get('bell', l.a).pos, b = l.need ? l.ends[1] : W.get('bell', l.b).pos, tol = l.need ? 20 : 1e-6;
    W.lanePoint(l, 0, o); const ea = Math.hypot(o.x - a.x, o.y - a.y, o.z - a.z) < tol ? 0 : 1;
    W.lanePoint(l, 1, o); const eb = Math.hypot(o.x - b.x, o.y - b.y, o.z - b.z) < tol ? 0 : 1;
    W.lanePoint(l, 0.5, o); const hl = Math.hypot(o.tx, o.tz) || 1, mid = { x: o.x + 3 * o.tz / hl, y: o.y + 2, z: o.z - 3 * o.tx / hl }; W.laneNearest(l, mid, o);
    const nOk = Math.abs(o.dist - Math.hypot(3, 2) * 0.99) < 1.2 && Math.abs(Math.hypot(o.tx, o.ty, o.tz) - 1) < 1e-9;
    check(`lane ${l.id} clear ≥ 4 m, ends at its bells`, bad === 0 && ea < 1e-6 && eb < 1e-6 && nOk, `${l.length.toFixed(0)} m, ${bad} close samples, nearest dist ${o.dist.toFixed(2)}`);
  }
}

// ---------------------------------------------------------------- regions + world bounds
{
  const ids = ['home', 'pillars', 'ridge', 'maple', 'wisteria', 'terraces', 'lanterns', 'mirror', 'frost', 'vista'];
  check('all DESIGN §4.3 regions registered', ids.every((id) => W.get('region', id)), `${W.regions.length} regions`);
  const lim = W.RADIUS - 60, out = [];
  const far = (x, z) => Math.hypot(x, z) > lim;
  for (const i of W.islands) { const b = i.bounds; if ([[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]].some(([x, z]) => far(x, z)) && Math.hypot(i.x, i.z) + Math.max(i.rx, i.rz) * 1.3 > lim) out.push(i.id); }
  for (const f of W.formations) for (const p of f.path) if (Math.hypot(p.x, p.z) + p.r * 1.3 > lim) out.push(f.id);
  for (const b of W.bells) if (far(b.pos.x, b.pos.z)) out.push(b.id);
  for (const n of W.notes) if (far(n.pos.x, n.pos.z)) out.push(n.id);
  for (const l of W.lanes) for (const p of l.pts) if (far(p.x, p.z)) out.push(l.id);
  check('all content inside RADIUS − 60', out.length === 0, out.slice(0, 6).join(' '));
  // islands do not overlap each other (rim discs, coarse)
  let ov = []; const o = {};
  for (let i = 0; i < W.islands.length; i++) for (let j = i + 1; j < W.islands.length; j++) {
    const A = W.islands[i], B = W.islands[j], d = Math.hypot(A.x - B.x, A.z - B.z);
    if (d > Math.max(A.bounds.maxX - A.x, A.bounds.maxZ - A.z) + Math.max(B.bounds.maxX - B.x, B.bounds.maxZ - B.z)) continue;
    if (Math.abs(A.y - B.y) > 40 + A.depth + B.depth) continue;
    // sample B's rim-plane points inside A: overlap if both solid slabs intersect
    let hit = false;
    for (let k = 0; k < 200 && !hit; k++) { const x = B.x + (rnd() * 2 - 1) * B.rx, z = B.z + (rnd() * 2 - 1) * B.rz; W.sample(B, x, z, o); if (o.m <= 0) continue; const bt = o.top, bb = o.bot; W.sample(A, x, z, o); if (o.m > 0 && o.bot < bt && o.top > bb) hit = true; }
    if (hit) ov.push(A.id + '/' + B.id);
  }
  check('no island inside another island', ov.length === 0, ov.slice(0, 6).join(' '));
}

// ---------------------------------------------------------------- outer world: pillars + stepping stones
{
  const caps = W.islands.filter((i) => i.region === 'pillars' && i.profile === 'mesa').length;
  const pf = W.formations.filter((f) => f.region === 'pillars');
  const bridges = pf.filter((f) => f.kind === 'arch');
  check('pillars: ≥ 36 capped pillars, natural bridges, 3 bells, 3 lanes, 3 notes', caps >= 36 && bridges.length >= 2 && W.bells.filter((b) => b.region === 'pillars').length === 3
    && W.lanes.filter((l) => l.id.startsWith('pillars.')).length === 3 && W.notes.filter((n) => n.region === 'pillars').length === 3, `${caps} pillars, ${bridges.length} bridges, ${pf.length} formations`);
  const bb = W.get('bell', 'pillars.bridge').pos, br = W.get('formation', 'pillars.bridge');
  let under = false; for (let y = bb.y + 2; y < bb.y + 30; y += 0.5) for (let dz = 0; dz <= 14; dz += 1) if (W.formationGap(br, bb.x, y, bb.z + dz) < 0) under = true;
  check('pillars: one bell hangs under a natural bridge', under);
  const st = W.islands.filter((i) => i.id.startsWith('stone.'));
  check('stones: ≤ 120 islets, r 8–30 m', st.length <= 120 && st.length > 40 && st.every((i) => Math.min(i.rx, i.rz) >= 8 * 0.85 - 1e-9 && Math.max(i.rx, i.rz) <= 30 * 1.15 + 1e-9), `${st.length} islets`);
  let worst = 0, where = '';
  for (const L of W.stoneLines) {
    const n = Math.ceil(Math.hypot(L.b.x - L.a.x, L.b.z - L.a.z) / 10);
    for (let i = 0; i <= n; i++) {
      const x = L.a.x + (L.b.x - L.a.x) * i / n, z = L.a.z + (L.b.z - L.a.z) * i / n;
      let best = Infinity; const so = {};
      for (const isl of W.islands) { const R = Math.max(isl.bounds.maxX - isl.x, isl.bounds.maxZ - isl.z); if (Math.hypot(isl.x - x, isl.z - z) - R > best) continue; W.sample(isl, x, z, so); best = Math.min(best, Math.max(0, -so.m)); }
      if (best > worst) { worst = best; where = L.region + '@' + i * 10 + 'm'; }
    }
  }
  check('stones: a landing spot at least every 220 m on every home→region and neighbour line', W.stoneLines.length >= 13 && worst <= 110, `max half-gap ${worst.toFixed(0)} m (${where})`);
}

// ---------------------------------------------------------------- round 3: people, things to do, new regions
{
  const o = {}, open = (p, pad) => !W.inside(p.x, p.y, p.z, pad);
  // registries
  const npcIds = ['liezi', 'xiang', 'luoshen', 'shangui', 'tiye', 'niulang', 'houyi'];
  check('npcs: the seven of this round, cast ids, lines are text keys', npcIds.every((w) => W.npcs.some((n) => n.who === w)) && W.npcs.every((n) => WB.cast.get(n.who) && (n.lines || []).every((k) => WB.text.t(k) !== k)),
    `${W.npcs.length} npcs`);
  const lessons = W.npcs.filter((n) => n.lesson).map((n) => n.who + ':' + n.lesson).sort().join(' ');
  check('npcs: mentors teach wind / loop / wave', lessons === 'liezi:wind luoshen:wave xiang:loop', lessons);
  let bad = [];
  const onBridge = (n) => n.island && W.props(W.get('island', n.island)).some((q) => q.kind === 'bridge' && M.segT && (() => { const t = M.sat(((n.pos.x - q.x) * (q.to.x - q.x) + (n.pos.z - q.z) * (q.to.z - q.z)) / ((q.to.x - q.x) ** 2 + (q.to.z - q.z) ** 2)); return Math.hypot(q.x + (q.to.x - q.x) * t - n.pos.x, q.z + (q.to.z - q.z) * t - n.pos.z) < 1.2 && Math.abs(q.y + (q.to.y - q.y) * t - n.pos.y) < 0.4; })());
  for (const n of W.npcs) { const g = W.surface(n.pos.x, n.pos.z, n.pos.y + 0.5); if (!open({ x: n.pos.x, y: n.pos.y + 0.9, z: n.pos.z }, 0.3) || !((g && n.pos.y - g.y < 0.6) || n.pose === 'float' || onBridge(n))) bad.push(n.id); }
  check('npcs: standing in open air on ground (or afloat)', bad.length === 0, bad.join(' '));
  bad = [];
  for (const n of W.npcs) if (n.arena) {   // [ways] arenas still only reserved (牛郎 has no gate)
    const a = n.arena; let hit = 0;
    for (let i = 0; i < 600; i++) { const r = Math.sqrt(rnd()) * a.r, t = rnd() * Math.PI * 2, p = { x: a.x + Math.cos(t) * r, y: a.y + (rnd() - 0.5) * 50, z: a.z + Math.sin(t) * r }; if (!open(p, 2)) hit++; }
    if (hit || a.r < 60 || Math.hypot(a.x - n.pos.x, a.z - n.pos.z) > 420) bad.push(n.id + ':' + hit);
  }
  check('npcs: reserved arenas have ≥ 120 m of clear air', bad.length === 0, bad.join(' '));
  // [ways] gates: one per keeper of a built region, the pattern of docs/api/world.md §gates
  bad = [];
  for (const g of W.gates) {
    if (g.id === 'moongate') continue;
    const n = W.get('npc', g.npc), sp = g.duelSpawn, a = g.arena;
    if ((g.id !== g.region + 'gate' && g.id !== 'moonhall') || !WB.cast.get(g.boss) || !n || n.who !== g.boss || n.gate !== g.id) bad.push(g.id + ':ids'); // [duelsC] 广寒's gate is moonhall (moongate is 弦月's)
    if (g.trigger < 30 || g.trigger > 40 || a.r < 100 || a.r > 160 || g.leash < a.r + 200) bad.push(g.id + ':sizes');
    if (!sp || W.inside(sp.x, sp.y, sp.z, 4)) bad.push(g.id + ':spawn');
    if (Math.hypot(n.pos.x - a.x, n.pos.z - a.z) > a.r) bad.push(g.id + ':npc far');
    for (const b of W.bells) if (Math.hypot(b.pos.x - a.x, b.pos.z - a.z) < g.trigger + 12 && Math.abs(b.pos.y - a.y) < 90) bad.push(g.id + ':bell ' + b.id);
    if ((!g.bells.length && g.id !== 'moonhall') || !g.bells.every((id) => W.get('bell', id) && W.get('bell', id).region === g.region)) bad.push(g.id + ':bells'); // [duelsC] 广寒 has no bells (its instruments are bodies)
  }
  const gl = W.gates.map((g) => g.id).sort().join(' ');
  check('gates: 风伯 山鬼 题叶人 后羿 wait at <region>gate (npc = keeper, trigger 30–40, arena 100–160, no bell within trigger + 12)',
    bad.length === 0 && ['maplegate', 'moongate', 'pillarsgate', 'ridgegate', 'vistagate'].every((id) => gl.split(' ').includes(id)), bad.join(' ') || gl);   // [west] round 6a: new regions add <region>gate (same pattern, checked above)
  { const g = W.get('gate', 'vistagate'), a = g.arena; let hit = 0;   // the open sky before the moon is open
    for (let i = 0; i < 600; i++) { const r = Math.sqrt(rnd()) * a.r, t = rnd() * Math.PI * 2, p = { x: a.x + Math.cos(t) * r, y: a.y + (rnd() - 0.5) * 50, z: a.z + Math.sin(t) * r }; if (!open(p, 2)) hit++; }
    check('gates: 后羿 arena is open sky', hit === 0, `${hit} solid samples`); }
  // rows: every lamp on its ground, in open air, ids unique per lamp
  bad = []; let lamps = 0;
  for (const r of W.rows) r.pts.forEach((p, i) => { lamps++; const g = W.surface(p.x, p.z, p.y); if (!(p.y > -1e9) || !g || p.y - g.y > 3 || !open(p, 0.3) || r.props[i].lit !== 'flag:' + r.id + '.' + i) bad.push(r.id + '.' + i); });
  check('rows: lamps sit on ground, in open air, lit by their flag', bad.length === 0 && W.rows.length >= 8, `${W.rows.length} rows, ${lamps} lamps ${bad.slice(0, 5).join(' ')}`);
  const rowProps = W.rows.every((r) => r.props.every((q) => W.islands.some((isl) => (isl.props || []).includes(q))));
  check('rows: every lamp prop is on an island', rowProps);
  // patches + courses
  bad = []; for (const p of W.patches) if (!open(p.pos, 0.5) || (p.to && !open(p.to, 0.5))) bad.push(p.id);
  const wisp = W.patches.find((p) => p.kind === 'wisp');
  const toLamp = wisp && W.props(W.get('island', 'bamboo')).some((q) => q.lit === 'flag:' + wisp.id && Math.hypot(q.x - wisp.to.x, q.z - wisp.to.z) < 3);
  check('patches: open air; the wisp patch (mark bamboo) leads to an unlit jetty lantern', bad.length === 0 && wisp && wisp.mark === 'bamboo' && toLamp, `${W.patches.length} patches ${bad.join(' ')}`);
  bad = []; let rings = 0;
  for (const c of W.courses) c.pts.forEach((q, i) => { rings++; if (!open(q, c.r * 0.7)) bad.push(c.id + '.' + i); });
  const rewarded = [].concat(W.rows, W.patches, W.courses).filter((x) => x.reward).length, all = W.rows.length + W.patches.length + W.courses.length;
  check('courses: rings clear of rock (0.7 r)', bad.length === 0 && W.courses.length >= 5, `${W.courses.length} courses, ${rings} rings ${bad.join(' ')}`);
  check('rewards: about a third of rows, patches and courses', rewarded / all > 0.25 && rewarded / all < 0.5, `${rewarded}/${all}`);
  const refs = [].concat(W.rows, W.patches, W.courses).filter((x) => x.reward && x.reward.startsWith('note:')).every((x) => W.get('note', x.reward.slice(5)));
  check('rewards: note rewards name real notes', refs);
  // bells: reachable from open air (some 60 m straight line in one of 10 directions, or a lane)
  bad = [];
  for (const b of W.bells) {
    const p = b.pos; let ok = W.lanes.some((l) => l.a === b.id || l.b === b.id);
    for (let k = 0; k < 10 && !ok; k++) { const a = k * Math.PI / 4, up = k >= 8 ? (k === 8 ? 1 : -1) : 0.25; const q = { x: p.x + Math.cos(a) * 60 * (k < 8 ? 1 : 0), y: p.y + up * 60, z: p.z + Math.sin(a) * 60 * (k < 8 ? 1 : 0) }; if (!W.blocked(p, q, 1) ) ok = true; }
    if (!ok) bad.push(b.id);
  }
  check('bells: every bell reachable (open straight line or a lane)', bad.length === 0, bad.join(' '));
  const per = {}; for (const b of W.bells) per[b.region] = (per[b.region] || 0) + 1;
  // [ways] bells per region = DESIGN §4.3 for every region that has its own (24 once every region is built)
  const built = ['home', 'pillars', 'ridge', 'maple', 'terraces', 'vista'];
  check('bells: per region as DESIGN §4.3 (built regions, and any region that has bells)', built.every((r) => per[r] === W.BELLS_PER[r]) && Object.keys(per).every((r) => per[r] === W.BELLS_PER[r])
    && Object.values(W.BELLS_PER).reduce((a, b) => a + b, 0) === W.BELLS_TOTAL && W.BELLS_TOTAL === 24, JSON.stringify(per));
  { // [ways] round-6a moves: 飞来石's bell hangs in its shadow, far down the pillar; the hamlet bell hangs low among the huts
    const f = W.get('bell', 'ridge.flyrock').pos, rock = W.get('formation', 'ridge.flyrock'), h = W.get('bell', 'terraces.hamlet').pos, g = W.surface(h.x, h.z, h.y);
    check('bells: 飞来石 bell ≥ 80 m under its rock; hamlet bell ≤ 8 m over the threshing floor', rock.bounds.minY - f.y > 80 && g && h.y - g.y < 8, `${(rock.bounds.minY - f.y).toFixed(0)} m · ${(h.y - g.y).toFixed(1)} m`); }
  const notes = {}; for (const n of W.notes) notes[n.region] = (notes[n.region] || 0) + 1;
  check('notes: 3 per new region', ['ridge', 'maple', 'terraces', 'vista'].every((r) => notes[r] >= 3), JSON.stringify(notes));
  check('falls: 3–5 cloud falls on the ridge, the maple stream leaves as a fall', W.falls.filter((f) => f.region === 'ridge' && f.kind === 'cloud').length >= 3 && W.falls.some((f) => f.id === 'maple.lip' && f.to.y <= W.CLOUD_Y + 1));
  // paddies: level treads with water just above the floor, bunds, many levels, grid ≈ exact (collision)
  const isl = W.get('island', 'terraces'), b = isl.bounds, cv = {}, levels = new Set();
  let wet = 0, offLevel = 0, gridErr = 0, n = 0;
  for (let i = 0; i < 6000; i++) {
    const x = b.minX + rnd() * (b.maxX - b.minX), z = b.minZ + rnd() * (b.maxZ - b.minZ);
    W.cover(isl, x, z, cv); if (cv.m <= 2) continue;
    n++;
    if (cv.water > 0.99) { wet++; levels.add(cv.waterY.toFixed(2)); if (Math.abs(cv.waterY - cv.top - 0.12) > 0.02) offLevel++; W.sampleFast(isl, x, z, o); gridErr = Math.max(gridErr, Math.abs(o.top - cv.top)); }
  }
  check('paddies: flooded treads, water 0.12 m over a level floor', wet > n * 0.25 && offLevel === 0, `${wet}/${n} wet, ${offLevel} off level`);
  check('paddies: ≥ 32 tread levels on 云梯田 (round 7b: fewer, broader steps)', levels.size >= 32, `${levels.size} levels`);
  { // treads wide enough for the mesh and the eye, walls low (round 5b): median band (bund + floor + wall) ≥ 3.8 m along five transects down the slope
    const bands = []; let prevL = null, start = null;
    for (const dx of [-100, -40, 8, 60, 100]) { prevL = null; start = null;
      for (let z = isl.z + 250; z > isl.z - 250; z -= 0.25) { W.cover(isl, isl.x + dx, z, cv); if (cv.m <= 2 || !(cv.water > 0.99)) continue;
        if (prevL === null || Math.abs(cv.waterY - prevL) > 0.01) { if (start !== null && Math.abs(cv.waterY - prevL) < 4) bands.push(start - z); start = z; prevL = cv.waterY; } } }
    bands.sort((a, b2) => a - b2);
    const med = bands[bands.length >> 1];
    check('paddies: median tread band ≥ 6 m, p10 ≥ 3.5 m (round 7b)', med >= 6 && bands[Math.floor(bands.length * 0.1)] >= 3.5, `median ${med.toFixed(1)} m, p10 ${bands[Math.floor(bands.length * 0.1)].toFixed(1)} m over ${bands.length} treads`);
  }
  check('paddies: query grid within 0.6 m of the exact treads (collision)', gridErr < 0.6, `max ${gridErr.toFixed(2)} m`);
  const rice = W.flora(isl, b.minX, b.minZ, b.maxX, b.maxZ).filter((p) => p.kind === 'rice');
  let riceOk = rice.length > 200; for (const p of rice) { W.cover(isl, p.x, p.z, cv); if (cv.water < 0.9 || Math.abs(p.y - cv.waterY) > 1e-9) riceOk = false; }
  check('paddies: rice stands in the water', riceOk, `${rice.length} plants`);
  // skylines: the four regions differ in height profile (spine, split bank, slope, table)
  const prof = (rid) => { const ys = []; for (const i of W.islands) if (i.region === rid && !i.id.startsWith('stone.')) { gridOf(i); ys.push(i.bounds.maxY); } return ys; };
  function gridOf(i) { W.surface(i.x, i.z); return i; }
  const rTop = Math.max(...prof('ridge')), mTop = Math.max(...prof('maple')), tTop = Math.max(...prof('terraces')), vTop = Math.max(...prof('vista'));
  check('skylines: ridge peaks ≥ 230 · terraces ≥ 235 · vista ~200 · maple banks ≤ 130', rTop >= 230 && tTop >= 235 && Math.abs(vTop - 202) < 8 && mTop <= 130, `ridge ${rTop.toFixed(0)} terraces ${tTop.toFixed(0)} vista ${vTop.toFixed(0)} maple ${mTop.toFixed(0)}`);
  const newIsl = W.islands.filter((i) => ['ridge', 'maple', 'terraces', 'vista'].includes(i.region)).length;
  check('cost: island count stays within the budget (≤ 240)', W.islands.length <= 240, `${W.islands.length} islands (${newIsl} in the new regions)`);
}

// ---------------------------------------------------------------- composition (round 5, owner land): woods composed like woods, nothing in the way
{
  const TREES = new Set(['sakura', 'pine', 'bamboo', 'maple', 'wisteria', 'cedar', 'willow', 'birch', 'ginkgo']);
  const cv = {};
  const all = (isl) => W.flora(isl, isl.bounds.minX, isl.bounds.minZ, isl.bounds.maxX, isl.bounds.maxZ);
  const maple = W.get('island', 'maple'), mf = all(maple), mt = mf.filter((p) => TREES.has(p.kind));
  const kinds = new Set(mt.map((p) => p.kind)), ms = mf.filter((p) => p.kind === 'maple' && p.s > 0.6).map((p) => p.s).sort((a, b) => a - b);
  check('maple: a mixed wood (≥ 4 tree kinds, maples of every age)', kinds.size >= 4 && ms[Math.floor(ms.length * 0.1)] < 0.75 && ms[Math.floor(ms.length * 0.9)] > 1.15,
    `${[...kinds].join(' ')} · maple s p10 ${ms[Math.floor(ms.length * 0.1)].toFixed(2)} p90 ${ms[Math.floor(ms.length * 0.9)].toFixed(2)}`);
  // glades: share of open bank (gentle, dry, unpaved) with no tree trunk within 7 m
  const grid = new Map(); for (const p of mt) { const k = Math.floor(p.x / 8) + ',' + Math.floor(p.z / 8); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  const near = (x, z, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of grid.get((Math.floor(x / 8) + i) + ',' + (Math.floor(z / 8) + j)) || []) if (Math.hypot(p.x - x, p.z - z) < d) return true; return false; };
  let open = 0, n = 0;
  for (let k = 0; k < 3000; k++) {
    const x = maple.bounds.minX + rnd() * (maple.bounds.maxX - maple.bounds.minX), z = maple.bounds.minZ + rnd() * (maple.bounds.maxZ - maple.bounds.minZ);
    W.cover(maple, x, z, cv); if (cv.m < 6 || cv.slope > 0.3 || cv.water > 0 || cv.path > 0.05 || cv.top > 100) continue;
    n++; if (!near(x, z, 7)) open++;
  }
  check('maple: clearings and glades between the stands (15–55 % of open bank)', open / n > 0.15 && open / n < 0.55, `${(100 * open / n).toFixed(0)} % of ${n}`);
  const und = mf.filter((p) => p.kind === 'azalea' || p.kind === 'stump' || p.kind === 'mushroom');
  const undIn = und.filter((p) => near(p.x, p.z, 9)).length;
  check('maple: understory grows under the canopy', undIn / und.length > 0.6, `${undIn}/${und.length} within 9 m of a tree`);
  // nothing in the way: trunks off paths, out of course rings, arenas and the spawn
  let bad = [];
  const regs = new Set(['home', 'maple', 'ridge', 'terraces', 'vista', 'pillars']);
  const arenas = W.npcs.filter((q) => q.arena).map((q) => q.arena);   // clear air kept for future gates (the moon gate's arena spans the home isles by design)
  for (const g of W.gates) if (g.id !== 'moongate') arenas.push({ x: g.arena.x, z: g.arena.z, r: g.trigger, y: g.duelSpawn.y + 4, rY: 16 });   // [ways] the keeper's own air
  for (const isl of W.islands) {
    if (!regs.has(isl.region)) continue;
    for (const p of all(isl)) {
      if (!TREES.has(p.kind)) continue;
      const top = p.y + 14 * p.s;
      W.cover(isl, p.x, p.z, cv); if (cv.path > 0.3) bad.push(p.kind + '@path ' + isl.id);
      for (const c of W.courses) for (const r of c.pts) if (Math.hypot(r.x - p.x, r.z - p.z) < (c.r || 9) * 0.8 && r.y < top && r.y > p.y - 2) bad.push(p.kind + '@ring ' + c.id);
      for (const a of arenas) if (Math.hypot(a.x - p.x, a.z - p.z) < a.r && top > a.y - (a.rY || a.r) && p.y < a.y + (a.rY || a.r)) bad.push(p.kind + '@arena');
      if (Math.hypot(p.x - W.spawn.pos.x, p.z - W.spawn.pos.z) < 6) bad.push(p.kind + '@spawn');
    }
  }
  check('flora: no trunk on a path, in a course ring, an arena or the spawn', bad.length === 0, bad.length ? bad.slice(0, 6).join(', ') + ` (${bad.length})` : '');
  { // round 5b: fallen logs lie in the maple and home stands, off paths and out of course rings
    let logs = 0; const badL = [];
    for (const isl of W.islands) {
      if (isl.region !== 'maple' && isl.region !== 'home') continue;
      for (const p of all(isl)) {
        if (p.kind !== 'log') continue;
        logs++;
        W.cover(isl, p.x, p.z, cv); if (cv.path > 0.1) badL.push('path ' + isl.id);
        for (const c of W.courses) for (const r of c.pts) if (Math.hypot(r.x - p.x, r.z - p.z) < (c.r || 9) && Math.abs(r.y - p.y) < 12) badL.push('ring ' + c.id);
      }
    }
    check('flora: fallen logs in the maple and home woods, off paths and rings', logs >= 20 && badL.length === 0, `${logs} logs${badL.length ? ', ' + badL.slice(0, 4).join(', ') : ''}`);
  }
  const t0 = performance.now(); for (let k = 0; k < 3; k++) all(maple); const ms3 = (performance.now() - t0) / 3;
  check('perf: W.flora of the whole maple island < 700 ms', ms3 < 700, `${ms3.toFixed(0)} ms, ${mf.length} plants`);
}

// ---------------------------------------------------------------- perf budgets
{
  const N = 100000, pts = new Float64Array(N * 3);
  for (let i = 0; i < N; i++) { const c = W.islands[i % W.islands.length]; pts[i * 3] = c.x + (rnd() * 2 - 1) * c.rx * 1.2; pts[i * 3 + 1] = c.y + (rnd() * 2 - 1) * 30; pts[i * 3 + 2] = c.z + (rnd() * 2 - 1) * c.rz * 1.2; }
  for (let i = 0; i < N; i++) W.surface(pts[i * 3], pts[i * 3 + 2]); // warm grids
  let t = now(); let acc = 0;
  for (let i = 0; i < N; i++) { const s = W.surface(pts[i * 3], pts[i * 3 + 2]); if (s) acc += s.y; }
  const tS = now() - t;
  t = now(); for (let i = 0; i < N; i++) if (W.inside(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2])) acc++;
  const tI = now() - t;
  const isl = W.get('island', 'bamboo'), o = {};
  t = now(); for (let i = 0; i < N; i++) { W.sample(isl, isl.x + ((i % 316) / 316 - 0.5) * 140, isl.z + (Math.floor(i / 316) / 316 - 0.5) * 140, o); acc += o.top; }
  const tX = now() - t;
  t = now(); const out = {}; for (let i = 0; i < N; i++) { const p = { x: pts[i * 3], y: pts[i * 3 + 1], z: pts[i * 3 + 2] }; W.resolve(p, 1, out); }
  const tR = now() - t;
  console.log(`  perf: 1e5 surface ${tS.toFixed(1)} ms · inside ${tI.toFixed(1)} ms · exact sample ${tX.toFixed(1)} ms · resolve ${tR.toFixed(1)} ms (chk ${acc.toFixed(0)})`);
  check('perf: 1e5 W.surface < 120 ms', tS < 120, `${tS.toFixed(1)} ms`);
  check('perf: 1e5 W.inside < 60 ms', tI < 60, `${tI.toFixed(1)} ms`);
  check('perf: 1e5 exact W.sample < 400 ms', tX < 400, `${tX.toFixed(1)} ms`);
}

// ---------------------------------------------------------------- [ways] drafts, 鹊桥 / 月阶 data, weather
{
  // updrafts: in a region, inside the barrier, the column's core line in open air from base to top, a lift profile
  let bad = [];
  for (const d of W.drafts) {
    if (!W.get('region', d.region) || Math.hypot(d.pos.x, d.pos.z) + d.r > W.RADIUS - 100 || d.r < 8 || d.h < 60 || d.v < 6 || d.v > 16) bad.push(d.id + ':shape');
    for (let y = d.pos.y; y <= d.pos.y + d.h; y += 4) if (W.inside(d.pos.x, y, d.pos.z, 2)) { bad.push(d.id + ':solid@' + y.toFixed(0)); break; }
  }
  const by = {}; for (const d of W.drafts) by[d.region] = (by[d.region] || 0) + 1;
  check('drafts: open columns where the world earns them (pillars ≥ 3, ridge, maple, terraces, vista)', bad.length === 0 && by.pillars >= 3 && by.ridge >= 2 && by.maple >= 1 && by.terraces >= 1 && by.vista >= 1, bad.join(' ') || JSON.stringify(by));
  const d = W.drafts[0], o = {}, q = (x, y, z) => W.draftAt(x, y, z, o).k;
  const core = q(d.pos.x, d.pos.y + d.h * 0.3, d.pos.z), half = q(d.pos.x + d.r * 0.5, d.pos.y + d.h * 0.3, d.pos.z), rim = q(d.pos.x + d.r * 1.01, d.pos.y + d.h * 0.3, d.pos.z);
  const high = q(d.pos.x, d.pos.y + d.h * 0.9, d.pos.z), over = q(d.pos.x, d.pos.y + d.h + 1, d.pos.z);
  check('drafts: W.draftAt strongest at the core, 0 at the rim and over the top, fading near the top', core === 1 && half > 0.3 && half < 0.7 && rim === 0 && high > 0 && high < 0.5 && over === 0 && W.draftAt(d.pos.x, d.pos.y + 10, d.pos.z, o).draft === d,
    `core ${core} half ${half.toFixed(2)} top ${high.toFixed(2)}`);
  // 鹊桥: wide, high arc across the southern sky between 云梯田 and 紫藤古桥; 月阶: from the vista terrace to 广寒 (F)
  const mg = W.get('lane', 'magpie'), ms = W.get('lane', 'moonstair'); let top = -1e9, south = 0;
  for (let i = 0; i <= 100; i++) { W.lanePoint(mg, i / 100, o); top = Math.max(top, o.y); }
  W.lanePoint(mg, 0.5, o); south = o.z < (mg.ends[0].z + mg.ends[1].z) / 2 - 250;
  check('magpie: flag way.magpie, r ≥ 14, crown ≥ 400 m bowed ≥ 250 m south of the chord, slow at the crown, ends in terraces + wisteria',
    mg.need === 'way.magpie' && mg.r >= 14 && top >= 400 && south && mg.slow && mg.slow.v < 50 && mg.ends[0].region === 'terraces' && mg.ends[1].region === 'wisteria' && W.regionAt(mg.ends[1].x, mg.ends[1].z).id === 'wisteria',
    `${mg.length.toFixed(0)} m, crown y ${top.toFixed(0)}`);
  W.lanePoint(ms, 0, o); const s0 = { ...o }; W.lanePoint(ms, 1, o);
  // [moon] 6c: 广寒 moved onto the lip's moon line (W.MOON 79, 362, 1376); the stair ends over the bay in its south rim
  check('moonstair: flag way.moonstair; starts over (16, 200, 900), ends over 广寒 (79, 362, 1376) south bay; through the torii past the bell',
    ms.need === 'way.moonstair' && Math.hypot(s0.x - 16, s0.z - 900) < 1 && s0.y - 200 > 3 && s0.y - 200 < 8 && W.MOON.x === 79 && W.MOON.y === 362 && W.MOON.z === 1376
    && Math.hypot(o.x - W.MOONISLE.bay.x, o.z - W.MOONISLE.bay.z) < 15 && o.y > W.MOON.y + 8 && W.laneNearest(ms, W.get('bell', 'vista').pos, {}).dist < 6, `end ${o.x.toFixed(0)} ${o.y.toFixed(0)} ${o.z.toFixed(0)}`);
  // weather: values 0..1, the right thing in the right place, rims blend without a jump, no allocation with out
  const w = { wind: { x: 0, z: 0 } }, at = (id, dy) => { const R = W.get('region', id); return W.weatherAt(R.x, (R.y || 0) + dy, R.z, w); };
  const ok01 = (x) => x >= 0 && x <= 1;
  const rf = at('ridge', 100).fog, fs = at('frost', 120).snow, ml = at('maple', 30).leaves, hp = at('home', 20).petals, tm = at('terraces', -40).mist;
  const open = W.weatherAt(1200, 300, -2200, w), wr = w === W.weatherAt(0, 0, 0, w);
  let jump = 0, prev = null, all = true;
  const R = W.get('region', 'ridge');
  for (let d = 0; d <= R.r + 200; d += 5) { W.weatherAt(R.x + d, 150, R.z, w); if (prev !== null) jump = Math.max(jump, Math.abs(w.fog - prev)); prev = w.fog; all = all && [w.fog, w.snow, w.leaves, w.petals, w.mist].every(ok01); }
  check('weather: ridge fog · frost snow · maple leaves · home petals · terraces mist; open sky clear; rims blend (Δ per 5 m ≤ 0.08); out reused',
    rf > 0.6 && fs > 0.6 && ml > 0.5 && hp > 0.3 && tm > 0.4 && open.fog === 0 && open.snow === 0 && jump <= 0.08 && all && wr,
    `fog ${rf.toFixed(2)} snow ${fs.toFixed(2)} leaves ${ml.toFixed(2)} petals ${hp.toFixed(2)} mist ${tm.toFixed(2)} max step ${jump.toFixed(3)}`);
  const t0 = now(); for (let i = 0; i < 1e5; i++) W.weatherAt(-1500 + (i % 300), 150, -250 + (i % 77), w); const tw = now() - t0;
  check('weather: 1e5 W.weatherAt < 60 ms', tw < 60, `${tw.toFixed(1)} ms`);
}

console.log(`islands ${W.islands.length} · formations ${W.formations.length} · bells ${W.bells.length} · lanes ${W.lanes.length} · notes ${W.notes.length} · falls ${W.falls.length} · regions ${W.regions.length}`);
if (fails) { console.log(`${fails} world checks failed`); process.exit(1); }
console.log('WORLD PASS');
