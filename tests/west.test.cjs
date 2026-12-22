/* west (round 6a): 紫藤古桥 wisteria · 浮灯集 lanterns — world data checks. Run: node tests/west.test.cjs */
'use strict';
const path = require('node:path'), cp = require('node:child_process');
const WB = require('./load.cjs');
const W = WB.world, M = WB.math;
let fails = 0, n = 0;
const check = (name, ok, info = '') => { n++; if (!ok) fails++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (info ? '  — ' + info : '')); };
const R2 = ['wisteria', 'lanterns'];
const mine = (x) => R2.includes(x.region);
const open = (p, pad) => !W.inside(p.x, p.y, p.z, pad);
const rnd = M.rng(0x3e57);
const o = {};

// ---------------------------------------------------------------- determinism: a fresh process builds the same data
const fp = () => { const h = []; for (const i of W.islands.filter(mine)) { h.push(i.id, i.bounds.minX.toFixed(3), i.bounds.maxY.toFixed(3)); const f = W.flora(i, i.bounds.minX, i.bounds.minZ, i.bounds.maxX, i.bounds.maxZ); h.push(f.length, f.length ? f[f.length >> 1].x.toFixed(4) : 0); const P = W.props(i); h.push(P.length, P.length ? P[P.length >> 1].x.toFixed(4) : 0); }
  for (const b of W.bells.filter(mine)) h.push(b.id, b.pos.x.toFixed(3), b.pos.y.toFixed(3)); for (const q of W.npcs.filter(mine)) h.push(q.id, q.pos.y.toFixed(3)); return h.join('|'); };
const here = fp();
const there = cp.execFileSync(process.execPath, ['-e', `const WB=require(${JSON.stringify(path.join(__dirname, 'load.cjs'))});const W=WB.world,mine=(x)=>['wisteria','lanterns'].includes(x.region);const fp=${fp.toString()};process.stdout.write(fp())`]).toString();
check('determinism: a fresh load builds identical islands, flora, props, bells, npcs', here === there, `${here.length} chars`);

// ---------------------------------------------------------------- bells: 2 + 2, open air, reachable along some clear line
const bells = W.bells.filter(mine);
check('bells: wisteria 2, lanterns 2', bells.filter((b) => b.region === 'wisteria').length === 2 && bells.filter((b) => b.region === 'lanterns').length === 2, bells.map((b) => b.id).join(' '));
const clearSeg = (a, b, pad, step = 1) => { const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), k = Math.max(2, Math.ceil(L / step)); for (let i = 0; i <= k; i++) { const t = i / k; if (W.inside(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, pad)) return false; } return true; };
const approaches = (p, R) => { let ways = 0; for (let i = 0; i < 16; i++) for (const dy of [-20, 0, 20]) { const a = i / 16 * Math.PI * 2; if (clearSeg(p, { x: p.x + Math.cos(a) * R, y: p.y + dy, z: p.z + Math.sin(a) * R }, 1.5)) ways++; } return ways; };
for (const b of bells) check(`bell ${b.id}: open air (2 m), ≥ 3 clear 40 m approaches`, open(b.pos, 2) && approaches(b.pos, 40) >= 3, `${approaches(b.pos, 40)} approaches`);
// the two that take a thought: the arch bell sits below the deck of the one whole arch, the tunnel bell under its trellis
{ const b = W.get('bell', 'wisteria.arch').pos, A = W.get('island', 'wisteria.arch'); check('wisteria.arch hangs below the whole arch\'s deck, a hand over its pool', b.y < A.span.deck - 2 && b.y - W.wisteria.pool.level < 6);
  const t = W.get('bell', 'wisteria.tunnel').pos, S = W.get('island', 'wisteria.s56'), tr = W.props(S).find((p) => p.kind === 'westtrellis' && p.tunnel);
  check('wisteria.tunnel hangs inside the raceme tunnel (under its hoops)', tr && t.y < S.span.deck + tr.h - 0.5 && t.y > S.span.deck + 1.5); }
{ const f = W.get('bell', 'lanterns.finial').pos, T = W.lanterns.tower; check('lanterns.finial crowns the highest roof (the summit tower)', Math.hypot(f.x - T.x, f.z - T.z) < 1 && W.lanterns.houses.every((h) => h.y < f.y - 8));
  const s = W.get('bell', 'lanterns.stilts').pos, isl = W.get('island', 'lanterns.town'); W.sample(isl, s.x, s.z, o); check('lanterns.stilts hangs outside the rim under the hanging house, below its floor', o.m < 0 && s.y < W.lanterns.Y(7) - 3); }

// ---------------------------------------------------------------- courses, arenas, rows, lanes
for (const c of W.courses.filter(mine)) {
  // a leg is flyable if the straight line is clear, or a line bent up ≤ 24 m at its middle
  const leg = (a, b) => { if (clearSeg(a, b, 1.2)) return true; const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L;
    for (const sd of [0, 15, -15, 30, -30]) for (const dy of [0, 8, 16, 24, -10, -20]) { const m = { x: (a.x + b.x) / 2 + px * sd, y: (a.y + b.y) / 2 + dy, z: (a.z + b.z) / 2 + pz * sd }; if (clearSeg(a, m, 1.2) && clearSeg(m, b, 1.2)) return true; }
    return false; };
  const rp = c.r * 0.7;
  let bad = 0; for (let i = 0; i < c.pts.length; i++) { if (!open(c.pts[i], rp)) bad++; if (i && !leg(c.pts[i - 1], c.pts[i])) bad++; }
  check(`course ${c.id}: rings clear (0.7 r), legs flyable (1.2 m: straight, or bent once ≤ 30 m aside / 24 m up)`, bad === 0, `${c.pts.length} rings, ${bad} bad`);
}
for (const g of W.gates.filter(mine)) {
  const a = g.arena, np = W.get('npc', g.npc); let hit = 0;
  for (let i = 0; i < 400; i++) { const r = Math.sqrt(rnd()) * a.r, t = rnd() * Math.PI * 2; if (!open({ x: a.x + Math.cos(t) * r, y: a.y + (rnd() - 0.5) * 50, z: a.z + Math.sin(t) * r }, 2)) hit++; }
  check(`gate ${g.id}: arena open air, keeper within reach, spawn clear`, hit === 0 && Math.hypot(np.pos.x - a.x, np.pos.z - a.z) <= a.r && open(g.duelSpawn || g.spawn || a, 4), `${hit} solid samples`);
}
check('rows: wisteria 3 (parapet lamps) · lanterns 2 (strings across lanes)', W.rows.filter((r) => r.region === 'wisteria' && r.kind === 'westrowlamp').length === 3 && W.rows.filter((r) => r.region === 'lanterns' && r.kind === 'westlstring').length === 2);
check('notes: 3–5 per region', R2.every((r) => { const k = W.notes.filter((q) => q.region === r).length; return k >= 3 && k <= 5; }));

// ---------------------------------------------------------------- the 鹊桥 anchor keeps 40 m of open air, no prop in it
{ const AN = W.wisteria.anchor; let hit = 0; for (let i = 0; i < 800; i++) { const r = 40 * Math.cbrt(rnd()), t = rnd() * Math.PI * 2, u = rnd() * 2 - 1, s = Math.sqrt(1 - u * u); if (!open({ x: AN.x + r * s * Math.cos(t), y: AN.y + r * u, z: AN.z + r * s * Math.sin(t) }, 0)) hit++; }
  let props = 0; for (const isl of W.islands.filter(mine)) for (const p of W.props(isl)) if (Math.hypot(p.x - AN.x, p.y - AN.y, p.z - AN.z) < 40) props++;
  check('鹊桥 anchor (−1340, 50, −1300): 40 m of open air, no prop inside', hit === 0 && props === 0, `${hit} solid, ${props} props`); }

// ---------------------------------------------------------------- nothing planted inside a path: trees off the lanes and decks; houses off the lane centres
{ let bad = 0, trees = 0;
  const hall = W.wisteria.hall;   // the one tree meant to stand on paving: the great wisteria through the hall floor
  for (const isl of W.islands.filter(mine)) { for (const f of W.flora(isl, isl.bounds.minX, isl.bounds.minZ, isl.bounds.maxX, isl.bounds.maxZ)) { if (!/^(wisteria|willow|pine|maple|sakura|cedar)$/.test(f.kind) || Math.hypot(f.x - hall.x, f.z - hall.z) < 4) continue; trees++; W.cover(isl, f.x, f.z, o); if (o.path > 0.5) bad++; } }
  check('no tree stands on a paved lane, causeway or deck', bad === 0, `${trees} trees, ${bad} on paths`); }
{ const L = W.lanterns, S = L.summit; let bad = 0;
  const lanePts = []; for (let k = 1; k <= 6; k++) for (let ph = -2; ph <= 2; ph += 0.02) { const b = L.bnd(k, ph), R = L.rimR(ph); if (R < b + 10) continue; const rr = (b + Math.min(L.bnd(k + 1, ph), R - 2) + 1) / 2; lanePts.push({ x: S.x + Math.sin(ph) * rr, z: S.z + Math.cos(ph) * rr }); }
  for (const h of L.houses) { if (h.type === 'T') continue; const c = Math.cos(h.rot), s = Math.sin(h.rot); for (const q of lanePts) { const dx = q.x - h.x, dz = q.z - h.z, lx = c * dx - s * dz, lz = s * dx + c * dz; if (Math.abs(lx) < h.w / 2 - 0.2 && Math.abs(lz) < h.d / 2 - 0.2) { bad++; break; } } }
  check('no house stands on a lane centre line (lanes stay ≥ 3 m clear)', bad === 0, `${L.houses.length} houses, ${bad} on lanes`); }

// ---------------------------------------------------------------- the house family: parametric, no two neighbours alike
{ const H = W.lanterns.houses.filter((h) => h.type === 'A' || h.type === 'B'), sig = (h) => [h.bays, h.st, h.roof, h.pal].join('|');
  let same = 0; for (let i = 1; i < H.length; i++) if (H[i].k === H[i - 1].k && sig(H[i]) === sig(H[i - 1])) same++;
  const kinds = new Set(H.map(sig)).size;
  check('houses: ≥ 80, ≥ 12 distinct forms, never two alike side by side, both stilt (A) and wall-backed (B)', H.length >= 80 && kinds >= 12 && same === 0 && H.some((h) => h.type === 'A') && H.some((h) => h.type === 'B'), `${H.length} houses, ${kinds} forms, ${same} alike pairs`);
  check('town: 5–7 terraces with houses, one tea house, one tower, one hanging house', new Set(H.map((h) => h.k)).size >= 5 && W.lanterns.houses.filter((h) => h.tea).length === 1 && W.lanterns.houses.filter((h) => h.hang).length === 1); }

// ---------------------------------------------------------------- real lights: ≤ 6 per region (each a lamp that the view may light)
{ const real = { lanternpost: 0 }, cnt = (r) => { let k = 0; for (const isl of W.islands.filter((i) => i.region === r)) for (const p of W.props(isl)) { if (p.kind === 'westlamppost' || p.kind === 'westloom' || p.kind === 'westltree' || (p.kind === 'lantern' && p.lit) || (p.kind === 'westhouse' && p.tea)) k++; } return k; };
  void real; check('real lights: ≤ 6 per region (lamp posts, the loom, the lantern tree, the tea house, lit stone lanterns)', cnt('wisteria') <= 6 && cnt('lanterns') <= 6, `wisteria ${cnt('wisteria')} · lanterns ${cnt('lanterns')}`); }

// ---------------------------------------------------------------- query timings in the new regions
{ const pts = []; for (let i = 0; i < 20000; i++) { const r = R2[i & 1], g = W.get('region', r), a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * g.r; pts.push({ x: g.x + Math.cos(a) * d, y: (r === 'lanterns' ? 10 : 20) + (rnd() - 0.3) * 80, z: g.z + Math.sin(a) * d }); }
  let t0 = performance.now(); for (const p of pts) W.surface(p.x, p.z, p.y); const tS = performance.now() - t0;
  t0 = performance.now(); for (const p of pts) W.inside(p.x, p.y, p.z, 1); const tI = performance.now() - t0;
  const out = {}; let bad = 0; t0 = performance.now(); for (const p of pts) W.resolve(p, 0.6, out); const tR = performance.now() - t0;
  for (const p of pts.slice(0, 2000)) { W.resolve(p, 0.6, out); if (W.inside(out.x, out.y, out.z, 0)) bad++; }
  check('queries: 2e4 surface / inside / resolve in the new regions (≤ 25 / 35 / 140 ms); resolve never leaves a point inside', tS < 25 && tI < 35 && tR < 140 && bad === 0, `${tS.toFixed(1)} / ${tI.toFixed(1)} / ${tR.toFixed(1)} ms, ${bad} inside`); }
// ---------------------------------------------------------------- round 6c: the town and the bridge are solid — a bot flies them at 46 m/s
{ const S = WB.sim, sol = W.solids.filter(mine);
  check('solids: town (houses, roofs, the tree, the covered bridge) and bridge (hall walls, loom, posts) registered', W.lanterns.solids.length >= 300 && W.wisteria.solids.length >= 20 && sol.length === W.lanterns.solids.length + W.wisteria.solids.length, `${W.lanterns.solids.length} + ${W.wisteria.solids.length}`);
  { const h = W.lanterns.houses.find((q) => q.style === 'gallery'); check('a house body is solid to points and to bullets (W.inside), the air of its lane is not', W.inside(h.x, h.y + 1.5, h.z) && !W.inside(h.x + Math.sin(h.rot) * (h.d / 2 + 2.5), h.y + 1.5, h.z + Math.cos(h.rot) * (h.d / 2 + 2.5))); }
  // the bot: aims at each waypoint in turn (yaw/pitch set straight), forward held, wind held full (46 m/s; +8 with ground effect)
  const fly = (pts, dt, tmax, r) => { const s = S.create(); const p = s.p; Object.assign(p.pos, pts[0]); p.wind = 1; p.windOn = true; let i = 1, t = 0, cross = 0, inside = 0, slow = 0, slowMax = 0, vmin = 1e9, bumps = 0;
    const d0 = { x: pts[1].x - pts[0].x, y: pts[1].y - pts[0].y, z: pts[1].z - pts[0].z }, L0 = Math.hypot(d0.x, d0.y, d0.z); p.vel.x = d0.x / L0 * 46; p.vel.y = d0.y / L0 * 46; p.vel.z = d0.z / L0 * 46;
    while (i < pts.length && t < tmax) { const q = pts[i], dx = q.x - p.pos.x, dy = q.y - p.pos.y, dz = q.z - p.pos.z, h = Math.hypot(dx, dz);
      const pv = pts[i - 1], past = (p.pos.x - q.x) * (q.x - pv.x) + (p.pos.y - q.y) * (q.y - pv.y) + (p.pos.z - q.z) * (q.z - pv.z) > 0;
      if (Math.hypot(h, dy) < (r || 4) || (past && Math.hypot(h, dy) < 10)) { i++; continue; }
      p.yaw = Math.atan2(dx, dz); p.pitch = Math.max(-0.68, Math.min(0.46, Math.atan2(dy, h))); p.wind = 1; p.windOn = true;
      const a = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; S.step(s, { forward: 1 }, dt); t += dt;
      if (W.solidSweep(a.x, a.y, a.z, p.pos.x, p.pos.y, p.pos.z, 0) <= 1) cross++;
      for (const Q of sol) { if (p.pos.y < Q.y0 || p.pos.y > Q.y1) continue; const lx = Q.c * (p.pos.x - Q.x) - Q.s * (p.pos.z - Q.z), lz = Q.s * (p.pos.x - Q.x) + Q.c * (p.pos.z - Q.z); if (Q.cyl ? Math.hypot(p.pos.x - Q.x, p.pos.z - Q.z) < Q.r : Math.abs(lx) < Q.hx && Math.abs(lz) < Q.hz) inside++; }
      const sp = Math.hypot(p.vel.x, p.vel.y, p.vel.z); vmin = Math.min(vmin, sp); if (sp < 6) { slow += dt; slowMax = Math.max(slowMax, slow); } else slow = 0; if (s.events.includes('wind.down')) bumps++; s.events.length = 0; }
    return { done: i >= pts.length, i, n: pts.length, pos: p.pos, t, cross, inside, slowMax, vmin, bumps }; };
  const fmt = (R) => `${R.done ? 'through' : 'STOPPED at waypoint ' + R.i + '/' + R.n + ' (' + [R.pos.x, R.pos.y, R.pos.z].map((q) => q.toFixed(1)) + ')'} in ${R.t.toFixed(1)} s, ${R.cross} crossings, ${R.inside} inside, longest stall ${R.slowMax.toFixed(2)} s`;
  const ok = (R) => R.done && R.cross === 0 && R.inside === 0 && R.slowMax < 0.5;
  const lane = W.get('course', 'lanterns.lanes').pts;
  for (const dt of [1 / 60, 0.05]) { const R = fly(lane, dt, 30, dt > 0.03 ? 4.5 : 3.5); check(`bot threads lane 4 and the gully under the covered bridge (dt ${dt.toFixed(3)}): no wall crossed, never inside, never stuck`, ok(R), fmt(R)); }
  // under the hanging house: along the rim beneath its floor, between the stilts' line and the rock, past the stilts bell
  { const L = W.lanterns, Hh = L.hang, ph = Math.atan2(Hh.x - L.summit.x, Hh.z - L.summit.z), R0 = L.rimR(ph) + 3.2, y = L.Y(7) - 3.5;
    const at = (a, rr, yy) => ({ x: L.summit.x + Math.sin(a) * rr, y: yy, z: L.summit.z + Math.cos(a) * rr });
    const R = fly([at(ph - 0.35, R0 + 30, y + 6), at(ph - 0.12, R0, y), at(ph, R0, y), at(ph + 0.12, R0, y), at(ph + 0.35, R0 + 30, y + 6)], 1 / 60, 20, 3.5);
    const B = W.get('bell', 'lanterns.stilts').pos, Hb = W.solids.find((q) => /\.body$/.test(q.id) && Math.hypot(q.x - Hh.x, q.z - Hh.z) < 0.01);
    check('bot flies under the hanging house\'s floor (the stilts stay open air)', ok(R) && y < Hb.y0, fmt(R) + ` · floor ${Hb.y0.toFixed(1)} · flight y ${y.toFixed(1)} · bell ${B.y.toFixed(1)}`); }
  // into a wall at 46 m/s, 45°: slides on (no stall, no tunnel), the hard bump costs the wind
  { const h = W.lanterns.houses.find((q) => q.type === 'B' && q.st === 2 && !q.back && q.w > 8), fx = Math.sin(h.rot), fz = Math.cos(h.rot), tx = Math.cos(h.rot), tz = -Math.sin(h.rot), y = h.y + 2;
    for (const dt of [1 / 60, 0.05]) {
      const s = S.create(), p = s.p; p.pos.x = h.x + fx * (h.d / 2 + 6) - tx * 6; p.pos.y = y; p.pos.z = h.z + fz * (h.d / 2 + 6) - tz * 6; p.wind = 1; p.windOn = true; p.yaw = Math.atan2(-fx + tx, -fz + tz); p.pitch = 0; p.vel.x = (-fx + tx) / Math.SQRT2 * 46; p.vel.z = (-fz + tz) / Math.SQRT2 * 46;
      let cross = 0, minW = 1, tang = 0, minF = 1e9; for (let k = 0; k < Math.round(0.45 / dt); k++) { const a = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; S.step(s, { forward: 1 }, dt); if (W.solidSweep(a.x, a.y, a.z, p.pos.x, p.pos.y, p.pos.z, 0) <= 1) cross++; minW = Math.min(minW, p.wind); tang = p.vel.x * tx + p.vel.z * tz; if (Math.abs((p.pos.x - h.x) * tx + (p.pos.z - h.z) * tz) < h.w / 2 - 0.3) minF = Math.min(minF, (p.pos.x - h.x) * fx + (p.pos.z - h.z) * fz); }
      const lzF = h.d / 2 + 0.12 + 0.95, front = minF;
      check(`bot rams a house front at 46 m/s, 45° (dt ${dt.toFixed(3)}): stays in front, slides on, the bump costs the wind`, cross === 0 && front >= lzF - 0.05 && front < lzF + 0.3 && tang > 12 && minW <= 0.5, `closest ${front.toFixed(2)} (contact ${lzF.toFixed(2)}) · along ${tang.toFixed(1)} m/s · wind ≥ ${minW.toFixed(2)} · ${cross} crossings`); } }
  // the bridge: the arches course (through the whole arches and the three broken gaps)
  const bend = (pts) => { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (!clearSeg(a, b, 1.2)) { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L; let got = null;
    for (const sd of [0, 15, -15, 30, -30]) { for (const dy of [0, 8, 16, 24, -10, -20]) { const m = { x: (a.x + b.x) / 2 + px * sd, y: (a.y + b.y) / 2 + dy, z: (a.z + b.z) / 2 + pz * sd }; if (clearSeg(a, m, 1.2) && clearSeg(m, b, 1.2)) { got = m; break; } } if (got) break; }
    if (got) out.push(got); } out.push(b); } return out; };   // the same once-bent legs the course check accepts
  { const R = fly(bend(W.get('course', 'wisteria.arches').pts), 1 / 60, 40, 5); check('bot flies the bridge course (arches + the broken gaps) at 46 m/s', ok(R), fmt(R)); }
  // the cost of a step's solid queries in the town (sweep + resolve), per step
  { const pts = []; const g = W.get('region', 'lanterns'); for (let i = 0; i < 20000; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 110; pts.push({ x: W.lanterns.summit.x + Math.cos(a) * d, y: 15 + rnd() * 60, z: W.lanterns.summit.z + Math.sin(a) * d }); } void g;
    const out = {}; let t0 = performance.now(); for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; W.solidSweep(p.x, p.y, p.z, p.x + (q.x - p.x) * 0.02, p.y + (q.y - p.y) * 0.02, p.z + (q.z - p.z) * 0.02, 1); W.resolve(p, 1, out); } const per = (performance.now() - t0) / pts.length;
    t0 = performance.now(); for (const p of pts) W.resolve(p, 1, out); const base = (performance.now() - t0) / pts.length;
    check('solid queries per flight step in the town ≤ 0.02 ms (sweep + resolve)', per <= 0.02, `${(per * 1000).toFixed(2)} µs per step (resolve alone ${(base * 1000).toFixed(2)} µs)`); }
}
console.log(fails ? `WEST FAIL (${fails}/${n})` : `WEST PASS (${n} checks)`);
if (fails) process.exitCode = 1;
