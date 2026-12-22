/* WB.life tests (round 6a, owner life): determinism, habitat rules, nobody inside rock or off an island after
   2000 steps, answers (flush, scatter, plop, the herd wheels), the 鲲 windows and its wind, first sights, step time.
   Run: node tests/life.test.cjs */
const WB = require('./load.cjs');
const W = WB.world, S = WB.sim, L = WB.life, K = L.KIND;
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); if (!ok) fails++; };
const now = () => Number(process.hrtime.bigint()) / 1e6;
const count = (s) => { const c = {}; const A = s.life; for (let i = 0; i < A.n; i++) if (A.kind[i]) c[L.NAMES[A.kind[i]]] = (c[L.NAMES[A.kind[i]]] || 0) + 1; return c; };
const snap = (s) => { const A = s.life, out = []; for (let i = 0; i < A.n; i++) if (A.kind[i]) out.push(A.kind[i], +A.x[i].toFixed(4), +A.y[i].toFixed(4), +A.z[i].toFixed(4), +A.yaw[i].toFixed(4)); return out.join(','); };
const path = (i) => ({ forward: 1, look: i % 700 < 350 ? 0.25 : -0.18, lookUp: i % 400 < 60 ? -0.3 : 0 });

// ---------------------------------------------------------------- determinism: same clock and path → same animals
{
  const a = S.create('normal'), b = S.create('normal');
  for (let i = 0; i < 900; i++) { S.step(a, path(i), 1 / 60); S.step(b, path(i), 1 / 60); }
  check('determinism: same path → same creatures', snap(a) === snap(b) && a.life.live > 20, `${a.life.live} alive`);
  // the same place holds the same animals: leave and come back
  const c = S.create('normal'); S.step(c, {}, 1 / 60); const first = JSON.stringify(count(c));
  c.p.pos.x = 920; c.p.pos.z = -820; c.p.pos.y = 60; S.step(c, {}, 1 / 60);
  c.p.pos.x = W.spawn.pos.x; c.p.pos.y = W.spawn.pos.y; c.p.pos.z = W.spawn.pos.z; S.step(c, {}, 1 / 60);
  const d = S.create('normal'); S.step(d, {}, 1 / 60);
  check('the same place holds the same animals (leave, come back)', JSON.stringify(count(c)).length > 2 && first === JSON.stringify(count(d)), first);
  check('nothing of life is saved', !('life' in S.serialize(c)));
}

// ---------------------------------------------------------------- habitat rules per region
{
  const at = (x, y, z) => { const s = S.create('normal'); s.p.pos.x = x; s.p.pos.y = y; s.p.pos.z = z; s.frozen = false; WB.life.step(s, 0); return count(s); };
  const home = at(0, 10, -150), maple = at(-500, 60, -1250), terr = at(920, 50, -820);
  check('home: deer, fox, koi, frogs, finches, paper cranes, bluebirds', home.deer > 0 && home.fox > 0 && home.koi > 0 && home.frog > 0 && home.finch > 0 && home.paper > 0 && home.bluebird === 3, JSON.stringify(home));
  check('maple: squirrels at the trees', maple.squirrel > 0, JSON.stringify(maple));
  check('terraces: egrets in the paddies, a cat on a roof', terr.egret > 0 && terr.cat > 0, JSON.stringify(terr));
  check('cranes: two flocks always', home.crane === 20);
  // habitat by rule: a new region with snow / mirror needs no edit here (fake cells are not built; the rules read W)
  const sk = L.debug.sites(); check('sites: a kettle per updraft, a bluebird per bell', sk.filter((x) => x.kind === K.kite).length === W.drafts.length && sk.filter((x) => x.kind === K.bluebird).length === W.bells.length, `${W.drafts.length} drafts`);
}

// ---------------------------------------------------------------- [8a] the animals are folded sheets: few flat facets, whole normals, small birds find a roof
{
  const path = require('node:path'), manifest = require(path.join(__dirname, '../src/manifest.js'));
  for (const f of manifest.files.render.filter((q) => /render\/(meshkit[^/]*|life-mesh)\.js$/.test(q))) require(path.join(__dirname, '..', f));
  const LM = WB.lifeMesh, d = LM.creatures(), kd = LM.kun(), per = {}; let bad = 0;
  for (const m of [d, kd]) for (let i = 0; i < m.pos.length / 3; i++) {
    const l = Math.hypot(m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]); if (!(Math.abs(l - 1) < 1e-3) || !Number.isFinite(m.pos[i * 3] + m.pos[i * 3 + 1] + m.pos[i * 3 + 2] + m.piv[i * 4])) bad++;
    if (i % 3 === 0) { const g = Math.floor(m.uv[i * 2] / 16 + 0.01); per[g] = (per[g] || 0) + 1; }
  }
  const names = Object.keys(LM.GROUP), miss = names.filter((n) => !per[LM.GROUP[n]]), many = names.filter((n) => per[LM.GROUP[n]] > (n === 'kun' ? 900 : 480));
  check('every animal is folded from few facets', bad === 0 && !miss.length && !many.length, names.map((n) => n + ' ' + per[LM.GROUP[n]]).join(' ') + (miss.length ? ' missing ' + miss : '') + (many.length ? ' too many ' + many : '') + (bad ? ' bad ' + bad : ''));
  const R = L.roofs(); check('ridges for the sparrows, also in the town', R.length > 40 && R.every((r) => Number.isFinite(r.x + r.y + r.z + r.rot + r.half)), R.length + ' roofs');
}

// ---------------------------------------------------------------- 2000 steps: nobody inside rock, ground animals on their island
{
  const s = S.create('normal');
  let bad = [], off = [];
  for (let i = 0; i < 2000; i++) {
    S.step(s, path(i), 1 / 60);
    if (i % 50 !== 49) continue;
    const A = s.life, o = {};
    for (let j = 0; j < A.n; j++) {
      const k = A.kind[j]; if (!k || A.vis[j] < 0.5) continue;
      if (k === K.koi || k === K.frog) continue; // under / on the water
      if (W.inside(A.x[j], A.y[j] + 0.25, A.z[j], 0)) bad.push(L.NAMES[k] + '@' + A.x[j].toFixed(0) + ',' + A.y[j].toFixed(1) + ',' + A.z[j].toFixed(0) + ' m' + A.mood[j] + '/' + A.groups[A.grp[j]].mood);
      if (!L.FLYER[k] && k !== K.cat) {
        const g = A.groups[A.grp[j]]; W.sampleFast(g.isl, A.x[j], A.z[j], o);
        if (!(o.m >= 1.5) || Math.abs(o.top - A.y[j]) > 1.2 && !(k === K.squirrel && A.aux[j] > 0)) off.push(L.NAMES[k] + ' m ' + (o.m || 0).toFixed(1));
      }
    }
  }
  check('2000 steps: nobody inside solid', bad.length === 0, bad.slice(0, 5).join(' '));
  check('2000 steps: ground animals on their island, feet on the ground', off.length === 0, off.slice(0, 5).join(' '));
}

// ---------------------------------------------------------------- answers
{
  // a fast low pass over a finch flock flushes it (event flush:finch), the birds rise
  const s = S.create('normal'); S.step(s, {}, 1 / 60);
  const A = s.life; let g = A.groups.find((q) => !q.dead && q.kind === K.finch);
  check('finch flock exists near spawn', !!g);
  if (g) {
    const y0 = A.y[g.slots[0]];
    s.p.pos.x = g.x - 30; s.p.pos.z = g.z; s.p.pos.y = g.y + 3; s.p.yaw = Math.PI / 2; s.p.pitch = 0; s.p.wind = 1; s.p.vel.x = 50;
    let fl = false; for (let i = 0; i < 90; i++) { S.step(s, { forward: 1 }, 1 / 60); if (s.events.some((e) => e === 'flush:finch')) fl = true; }
    check('a fast low pass flushes the finches', fl && g.mood >= 2 && A.y[g.slots[0]] > y0 + 2, `rose ${(A.y[g.slots[0]] - y0).toFixed(1)} m`);
  }
  // the deer herd wheels together: same flee direction, all move away
  const s2 = S.create('normal'); s2.p.pos.x = 0; s2.p.pos.y = 30; s2.p.pos.z = -150; L.step(s2, 0);
  const B = s2.life, h = B.groups.find((q) => !q.dead && q.kind === K.deer);
  check('a deer herd near home', !!h);
  if (h) {
    const c0 = h.slots.map((i) => [B.x[i], B.z[i]]);
    s2.p.pos.x = h.x - 18; s2.p.pos.z = h.z; s2.p.pos.y = h.y + 2; s2.frozen = false;
    for (let i = 0; i < 120; i++) S.step(s2, { forward: 0 }, 1 / 60);
    const moved = h.slots.map((i, j) => Math.hypot(B.x[i] - c0[j][0], B.z[i] - c0[j][1]));
    check('the herd bounds away together (flush:deer, every deer moved)', s2.events.includes('flush:deer') && moved.every((m) => m > 3), moved.map((m) => m.toFixed(1)).join(' '));
  }
  // koi scatter from a skim, frogs plop
  const s3 = S.create('normal'); L.step(s3, 0);
  const C = s3.life, k = C.groups.find((q) => !q.dead && q.kind === K.koi), f = C.groups.find((q) => !q.dead && q.kind === K.frog);
  if (k) { s3.p.pos.x = k.x; s3.p.pos.z = k.z - 6; s3.p.pos.y = k.y + 2; s3.p.vel.z = 30; s3.p.speed = 30; for (let i = 0; i < 20; i++) S.step(s3, { forward: 1 }, 1 / 60); }
  check('koi scatter from a skim', s3.events.includes('flush:koi'));
  if (f) { s3.p.pos.x = f.x; s3.p.pos.z = f.z - 5; s3.p.pos.y = f.y + 2; for (let i = 0; i < 80; i++) S.step(s3, {}, 1 / 60); }
  check('frogs plop into the water', s3.events.includes('flush:frog') && f && f.slots.some((i) => C.vis[i] < 0.5));
}

// ---------------------------------------------------------------- bluebird: leads toward the bell, never into rock; gone once the bell rang
{
  const s = S.create('normal'); const b = W.get('bell', 'pond');
  s.p.pos.x = b.pos.x; s.p.pos.y = b.pos.y + 40; s.p.pos.z = b.pos.z - 150; L.step(s, 0);
  const A = s.life, g = A.siteOn.get('bell:pond'); const i = g.slots[0];
  let d0 = null, ok = true;
  for (let st = 0; st < 600; st++) {
    // the traveller follows the bird
    const P = s.p.pos, dx = A.x[i] - P.x, dy = A.y[i] - P.y, dz = A.z[i] - P.z, d = Math.hypot(dx, dy, dz);
    P.x += dx / d * Math.min(d, 0.5); P.y += dy / d * Math.min(d, 0.5); P.z += dz / d * Math.min(d, 0.5);
    S.step(s, {}, 1 / 60);
    if (W.inside(A.x[i], A.y[i], A.z[i], 0)) ok = false;
    if (d0 === null) d0 = Math.hypot(A.x[i] - b.pos.x, A.z[i] - b.pos.z);
  }
  check('following the bluebird brings her to the bell (she rings it)', ok && s.visited.has('pond'));
  s.visited.add('pond'); for (let st = 0; st < 60 * 14; st++) S.step(s, {}, 1 / 60);
  check('the bell rang: the bluebird flies off', !A.siteOn.get('bell:pond') || A.siteOn.get('bell:pond').dead);
}

// ---------------------------------------------------------------- the 鲲: windows, open sky above a breach, wind along its back
{
  const k = {}; let back = 0, leap = 0, under = 0, clearBad = 0, firstLeap = -1;
  for (let t = 0; t < 2400; t += 0.5) {
    L.kunAt(t, k);
    if (k.out > 0.9) { leap++; if (firstLeap < 0) firstLeap = t; } else if (k.out > 0.1) back++; else under++;
    if (k.out > 0.1 && W.islandsNear(k.x, k.z, 120, []).length) clearBad++;
  }
  check('鲲: mostly a shadow under the clouds, sometimes its back, rarely a leap', under > back && back > leap && leap > 0, `under ${under} back ${back} leap ${leap} (first leap t ${firstLeap})`);
  check('鲲: it breaks the cloud only where open sky is above', clearBad === 0);
  { // [cast] 8r 鹏: where the whole way is open the bird goes on from the height of the leap, in one smooth line
    let bird = 0, near = 0, fast = 0, top = 0, px = null; for (let t = 0; t < 4000; t += 0.1) { L.kunAt(t, k); if (k.bird > 0.5) bird++; if (k.bird > 0 && W.islandsNear(k.x, k.z, 120, []).length) near++; if (px && k.out > 0) fast = Math.max(fast, Math.hypot(k.x - px[0], k.y - px[1], k.z - px[2]) / 0.1); top = Math.max(top, k.y); px = [k.x, k.y, k.z]; }
    check('鹏: it rises out of some leaps, far from every island, without a jump', bird > 100 && near === 0 && fast < 60 && top > 150, `${(bird / 10).toFixed(0)} s in 4000, highest ${top.toFixed(0)} m, fastest ${fast.toFixed(0)} m/s`);
  }
  const s = S.create('normal'); L.debug.kun = { x: 600, z: 600, yaw: 0, out: 0.36 }; L.step(s, 0);
  const K2 = s.life.kun; s.p.pos.x = K2.x; s.p.pos.z = K2.z - 30; s.p.pos.y = K2.y + 12 + 3; s.p.vel.z = 30; s.p.speed = 30; s.p.wind = 0.2;
  let rode = false; for (let i = 0; i < 60; i++) { S.step(s, { forward: 1 }, 1 / 60); s.p.pos.y = K2.y + 12 + 3; if (s.events.includes('kun.ride')) rode = true; }
  L.debug.kun = null;
  check('skimming along its back gives wind (kun.ride)', rode && s.p.wind > 0.6, `wind ${s.p.wind.toFixed(2)}`);
}

// ---------------------------------------------------------------- first sight goes through ways' discovery
{
  const s = S.create('normal'); L.step(s, 0);
  const A = s.life, g = A.groups.find((q) => !q.dead && q.kind === K.fox), i = g.slots[0];
  s.p.pos.x = A.x[i]; s.p.pos.z = A.z[i] - 12; s.p.pos.y = A.y[i] + 2; s.p.yaw = 0; s.p.pitch = -0.1;
  for (let j = 0; j < 400; j++) S.step(s, {}, 1 / 60);
  check('first sight: discover:creature:fox, kept in s.seen and saved', s.seen.has('creature:fox') && S.serialize(s).seen.includes('creature:fox'));
}

{ // [cast] 8r beasts of the land keep out of the water: at rest and while they run
  const o = {}, K = L.KIND, land = new Set([K.deer, K.fox, K.hare]); let n = 0, wet = 0, deep = 0;
  for (const I of W.islands.filter((q) => q.region === 'frost' || q.region === 'maple' || q.region === 'terraces')) {
    const s = S.create('normal'), top = W.surface(I.x, I.z, 3000); if (!top) continue; s.phase = 'explore'; Object.assign(s.p.pos, { x: I.x, y: top.y + 20, z: I.z }); L.step(s, 0); L.step(s, 0.1);
    const g = s.life.groups.find((q) => q && !q.dead && land.has(q.kind) && q.slots.length); if (!g) continue;
    for (let f = 0; f < 240; f++) { Object.assign(s.p.pos, { x: g.x + 3, y: g.y + 1.4, z: g.z + 2 }); s.p.vel.x = 6; L.step(s, 1 / 30); if (f % 20) continue;
      for (const q of s.life.groups) if (q && !q.dead && q.isl && land.has(q.kind)) for (const i of q.slots) { W.cover(q.isl, s.life.x[i], s.life.z[i], o); const d = o.water > 0.45 ? o.waterY - s.life.y[i] : 0; n++; if (d > 0.2) wet++; deep = Math.max(deep, d); } }
  }
  check('deer, foxes and hares never stand under a sheet of water', n > 1000 && wet === 0, `${n} samples, ${wet} wet, deepest ${deep.toFixed(2)} m`);
}
// ---------------------------------------------------------------- step time (≤ 0.15 ms per step, cells once warm)
{
  const s = S.create('normal');
  for (let i = 0; i < 600; i++) S.step(s, path(i), 1 / 60); // warm: world grids, first cells
  let tl = 0, n = 0;
  for (let i = 600; i < 2400; i++) { S.step(s, path(i), 1 / 60); const t0 = now(); L.step(s, 1 / 60); tl += now() - t0; n++; }
  check('life step ≤ 0.15 ms (mean, flying)', tl / n <= 0.15, `${(tl / n * 1000).toFixed(1)} µs/step, ${s.life.live} alive`);
}

console.log(fails ? `${fails} FAILED` : 'all life tests passed');
process.exit(fails ? 1 : 0);
