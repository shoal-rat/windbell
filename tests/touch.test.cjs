/* WB.touch tests (round 8r, owner touch): what answers her and what does not. Each rule by itself, silence where the game wants silence,
   determinism, the save, the time of a step, and how often an ordinary flight is answered. Run: node tests/touch.test.cjs */
const WB = require('./load.cjs');
const W = WB.world, S = WB.sim, T = WB.touch, B = WB.beat;
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); if (!ok) fails++; };
const now = () => Number(process.hrtime.bigint()) / 1e6, DT = 1 / 60;
const fresh = () => { const s = S.create('normal'); for (const g of W.gates) s.won.add(g.id); for (const b of W.bells) s.visited.add(b.id); S.step(s, {}, DT); s.woven.length = 0; s.events.length = 0; s.time = 0.45; return s; };
const put = (s, x, y, z, yaw) => { const p = s.p; p.pos.x = x; p.pos.y = y; p.pos.z = z; p.vel = { x: 0, y: 0, z: 0 }; p.yaw = yaw || 0; p.pitch = 0; p.lane = null; p.speed = 0; };
/** Carry her along a straight line at speed v (the rules read only where she is and how fast): WB.touch alone, no flight model. */
function drag(s, a, b, v, inp) { const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.ceil(d / (v * DT)), p = s.p, out = []; put(s, a.x, a.y, a.z, Math.atan2(b.x - a.x, b.z - a.z)); s.touch.px = NaN; p.vel = { x: (b.x - a.x) / d * v, y: (b.y - a.y) / d * v, z: (b.z - a.z) / d * v }; p.speed = v;
  for (let i = 0; i <= n; i++) { p.pos.x = a.x + (b.x - a.x) * i / n; p.pos.y = a.y + (b.y - a.y) * i / n; p.pos.z = a.z + (b.z - a.z) * i / n; const q = W.surface(p.pos.x, p.pos.z, p.pos.y + 0.5); p.ground = q ? q.y : W.FLOOR_Y; s.clock += DT; s.events.length = 0; T.step(s, inp || {}, DT); for (const e of s.events) out.push(e); } return out; }
const deg = (L, k) => L.filter((e) => e.startsWith(k)).map((e) => +e.split(':')[1]);

// ---------------------------------------------------------------- what hangs in the world
const I = T.index();
{
  let bad = 0; for (let i = 0; i < I.n; i++) if (!Number.isFinite(I.x[i] + I.y[i] + I.z[i])) bad++;
  check('lamps are found where the world hangs them', I.n > 500 && !bad && I.gates.length >= 20 && I.groups.length > 20, `${I.n} lamps, ${I.groups.length} streets, ${I.gates.length} gates`);
}
const str = W.props(W.islands.find((i) => i.id === 'lanterns.town')).filter((p) => p.kind === 'westlstring').sort((a, b) => Math.hypot(b.to.x - b.x, b.to.z - b.z) - Math.hypot(a.to.x - a.x, a.to.z - a.z))[0];
const mid = { x: str.x, y: str.y - 0.9, z: str.z }, far = { x: str.to.x, y: str.to.y - 0.9, z: str.to.z };

// ---------------------------------------------------------------- a) lamps
{
  const s = fresh(), a = deg(drag(s, mid, far, 20), 'touch.lamp'); s.clock += 5; const b = deg(drag(s, far, mid, 20), 'touch.lamp');
  const up = (L) => L.length > 1 && L[L.length - 1] !== L[0] ? Math.sign(L[L.length - 1] - L[0]) : 0;
  check('a string of lanterns plays a run; the other way it runs the other way', a.length >= 4 && b.length >= 4 && up(a) === -up(b) && up(a) !== 0, a.join(' ') + ' | ' + b.join(' '));
  check('every lamp swings away from her', s.touch.nl >= 8 && [...s.touch.lamps].every(Number.isFinite));
  const c = drag(s, mid, far, 20), d = drag(s, far, mid, 20); check('the same lamp rests 1.5 s before it answers again', deg(c, 'touch.lamp').length < a.length || deg(d, 'touch.lamp').length < b.length, deg(c, 'touch.lamp').length + ' ' + deg(d, 'touch.lamp').length);
  const slow = fresh(); check('a lamp she drifts by at 3 m/s stays still', drag(slow, mid, far, 3).filter((e) => e.startsWith('touch.lamp')).length === 0);
  check('the contour stays inside two octaves and a half', Array.from({ length: 200 }, (_, k) => [T.contour(k, 1), T.contour(k, -1)]).flat().every((v) => v >= 0 && v <= 12 && Number.isInteger(v)), Array.from({ length: 16 }, (_, k) => T.contour(k, 1)).join(' '));
}
{ // eight in a row
  const L = W.props(W.islands.find((i) => i.id === 'lanterns.town')).filter((p) => p.kind === 'westlstring'), s = fresh(); let n = 0, st = 0;
  for (const p of L.slice(0, 40)) { const e = drag(s, { x: p.x, y: p.y - 0.9, z: p.z }, { x: p.to.x, y: p.to.y - 0.9, z: p.to.z }, 26); n += deg(e, 'touch.lamp').length; st += e.filter((q) => q.startsWith('touch.street')).length; }
  check('eight lamps in a row and the street answers, not with every lamp', st >= 1 && st < n / 8, `${n} lamps, ${st} streets`);
  check('the first street is told once', s.touch.told.has('touch.first.street'));
}

// ---------------------------------------------------------------- b) the strike
{
  const s = fresh(), ch = WB.chart.metronome ? WB.chart.metronome(120, 60) : null, C = s.touch.clap;
  const at = (press) => { s.bt.press = press; s.clock += 0.5; s.events.length = 0; put(s, 0, 12, -188); s.touch.px = NaN; T.step(s, {}, DT); s.bt.press = null; return s.events.filter((e) => e.startsWith('touch.clap')); };
  put(s, 0, 12, -188);
  const a = at('san'), r0 = C.r, b = at('zhun'), r1 = C.r, c = at('miao'), r2 = C.r, n0 = C.n; at(null);
  check('the strike runs out as a ring, wider on the beat', a[0] === 'touch.clap:0' && b[0] === 'touch.clap:1' && c[0] === 'touch.clap:2' && r0 === 14 && r1 === 22 && r2 === 22 && C.n === n0, [r0, r1, r2].join(' '));
  if (ch) { B.attach(s, ch, { t: 0 }); s.bt.mashUntil = s.beat.t + 5; at('san'); check('mashing makes a small ring', C.r === 7, String(C.r)); }
  const q = fresh(), l = { x: (mid.x + far.x) / 2, y: (mid.y + far.y) / 2, z: (mid.z + far.z) / 2 }; put(q, l.x, l.y, l.z); q.bt.press = 'miao'; q.touch.px = NaN; q.events.length = 0; q.clock += 1; T.step(q, {}, DT); check('lamps inside the ring flare', q.events.some((e) => e.startsWith('touch.glow')), q.events.join(' '));
}

// ---------------------------------------------------------------- c) crowns
{
  const isl = W.islands.find((i) => i.id === 'maple'), A = []; T.debug.treesOf(isl, -540, -1290, -480, -1230, A); const L = A.filter((q) => !q.low);
  const same = W.flora(isl, -540, -1290, -480, -1230).filter((f) => W.CROWN[f.kind] || f.kind === 'bamboo'); check('the trees she touches are the trees that are drawn', L.length === same.length && L.every((t, i) => t.x === same[i].x && t.z === same[i].z), L.length + ' ' + same.length);
  const t = L.find((q) => q.kind === 'maple') || L[0], s = fresh(), go = () => drag(s, { x: t.x - 12, y: t.y, z: t.z }, { x: t.x + 12, y: t.y, z: t.z }, 24).filter((e) => e.startsWith('touch.tree'));
  const a = go(), n = s.touch.crown.n, b = go(); check('a crown she flies through answers in its own kind', a.includes('touch.tree:' + t.kind), a.join(' ')); check('and rests three seconds', s.touch.crown.n === n || b.length <= a.length, b.join(' '));
  const h = fresh(), over = drag(h, { x: t.x - 12, y: t.y + t.h * 3 + 6, z: t.z }, { x: t.x + 12, y: t.y + t.h * 3 + 6, z: t.z }, 24).filter((e) => e.startsWith('touch.tree')); check('high over the crowns nothing answers', over.length === 0, over.join(' '));
}

// ---------------------------------------------------------------- d) the ground
{
  const s = fresh(), kind = (x, z, up) => { const q = W.surface(x, z); put(s, x, (q ? q.y : W.FLOOR_Y) + (up || 1), z); s.p.ground = q ? q.y : W.FLOOR_Y; s.p.floor = false; T.debug.floorKind(s, s.touch); return s.touch.floor.kind; };
  check('what is under her: water, the mirror, the sea of cloud, the open air', kind(84, -17) === 'water' && kind(1500, 520) === 'water' && kind(300, -500) === 'cloud' && kind(0, -188, 20) === 'air', [kind(84, -17), kind(1500, 520), kind(300, -500), kind(0, -188, 20)].join(' '));
  let snow = null; for (let a = 0; a < 400 && !snow; a++) { const x = 520 + (a % 20 - 10) * 14, z = 1800 + ((a / 20 | 0) - 10) * 14; if (kind(x, z) === 'snow' && kind(x + 1.8, z) === 'snow' && kind(x + 3.6, z) === 'snow') snow = { x, z, y: W.surface(x, z).y }; }
  check('there is snow in the frost region', !!snow);
  if (snow) { const q = fresh(), y = snow.y + 1; let e = []; put(q, snow.x, y, snow.z); for (let i = 0; i < 120; i++) { const g = W.surface(q.p.pos.x, q.p.pos.z); q.p.pos.x += 0.06 * (i < 60 ? 1 : -1); q.p.pos.y = (g ? g.y : y) + 1; q.p.ground = g ? g.y : y; q.p.vel = { x: 3.6 * (i < 60 ? 1 : -1), y: 0, z: 0 }; q.p.speed = 3.6; q.clock += DT; q.events.length = 0; T.step(q, {}, DT); e.push(...q.events); }
    const st = e.filter((k) => k.startsWith('touch.step')), sn = st.filter((k) => /snow|sand/.test(k)).length; check('steps in the snow sound and leave prints', st.length >= 2 && sn >= 2 && q.touch.np >= sn * 2 - 1 && q.touch.np <= sn * 2 + 1, `${st.join(' ')}, ${q.touch.np} prints`); } // a print for every step of her legs (1.1 m), a sound for every other one
  const l = fresh(); put(l, 0, 20, -188); l.p.vel.y = -20; let land = []; for (let i = 0; i < 90; i++) { S.step(l, { up: -1 }, DT); land.push(...l.events.filter((e) => e.startsWith('touch.land'))); l.events.length = 0; } check('coming down out of the air is a landing, once', land.length === 1, land.join(' '));
  { const w = fresh(), q = W.surface(84, -17), e = []; put(w, 84, q.y + 9, -17); w.p.vel.y = -10; for (let i = 0; i < 120; i++) { S.step(w, { up: -1 }, DT); e.push(...w.events.filter((x) => x.startsWith('touch.land'))); w.events.length = 0; } check('she dips into the pond: one splash', e.length === 1 && e[0] === 'touch.land:water', e.join(' ')); }
}

// ---------------------------------------------------------------- e) gates
{
  const s = fresh(), g = I.gates.filter((q) => q.isl === 'start').sort((a, b) => a.z - b.z), z0 = g[0].z - 6, z1 = g[g.length - 1].z + 6, y = (z) => { let b = g[0]; for (const q of g) if (Math.abs(q.z - z) < Math.abs(b.z - z)) b = q; return b.y + 1.4; };
  const e = []; for (let i = 0; i < g.length; i++) e.push(...drag(s, { x: g[i].x, y: y(g[i].z), z: g[i].z - 1.8 }, { x: g[i].x, y: y(g[i].z), z: g[i].z + 1.8 }, 24)); const L = deg(e, 'touch.gate');
  check('every gate of the row rings once, each a step higher', L.length === g.length && L.every((d, i) => d === i), L.join(' ') + ` of ${g.length}, ${(z1 - z0).toFixed(0)} m`);
  const o = fresh(); check('beside a gate nothing rings', deg(drag(o, { x: g[0].x + 3, y: g[0].y + 1.4, z: g[0].z - 4 }, { x: g[0].x + 3, y: g[0].y + 1.4, z: g[0].z + 4 }, 24), 'touch.gate').length === 0);
}

// ---------------------------------------------------------------- trust
{
  const s = fresh(); put(s, 0, 9, -192); for (let i = 0; i < 13 * 60; i++) S.step(s, {}, DT); const still = s.touch.trust; for (let i = 0; i < 60; i++) S.step(s, { forward: 1 }, DT);
  check('standing still she is trusted in twelve seconds, flying off she is not', still > 0.98 && s.touch.trust < still - 0.25, `${still.toFixed(2)} → ${s.touch.trust.toFixed(2)}`);
}

// ---------------------------------------------------------------- she sits
const sit = (s, sec, inp) => { const e = []; for (let i = 0; i < sec * 60; i++) { S.step(s, inp || { up: i < 60 ? -1 : 0 }, DT); e.push(...s.events); s.events.length = 0; } return e; };
const ground0 = (x, z) => { const s = fresh(), q = W.surface(x, z); put(s, x, q.y + 1.05, z); return s; };
{
  const s = ground0(3, -190); let e = sit(s, 0.35, { up: -1 }); check('down for a moment is not sitting', !s.touch.rest.on && !e.includes('touch.sit'));
  e = sit(s, 6); check('down held on the ground: she sits, and stays when the key is let go', s.touch.rest.on && s.touch.rest.k === 1 && e.includes('touch.sit'), e.filter((q) => /touch|seat/.test(q)).join(' '));
  const t0 = s.time; sit(s, 45); const d = (s.time - t0 + 1) % 1; check('a day passes in ninety seconds', d > 0.46 && d < 0.56, d.toFixed(3));
  s.timeLock = 'night'; s.time = 0; sit(s, 5); check('a held hour stays held', Math.min(s.time, 1 - s.time) < 0.01, s.time.toFixed(3)); s.timeLock = null;
  const y = s.p.pos.y; e = sit(s, 0.2, { forward: 1 }); check('any way to move is the way up, with a full wind', !s.touch.rest.on && s.p.wind > 0.9 && e.includes('touch.rise'), s.p.wind.toFixed(2) + ' ' + (s.p.pos.y - y).toFixed(2));
  const air = fresh(); put(air, 0, 40, -188); sit(air, 1.5, { up: -1 }); check('nobody sits in the air', !air.touch.rest.on || air.p.floor);
  const w = fresh(); put(w, 84, 7.2, -17); sit(w, 2, { up: -1 }); check('nobody sits in the water', !w.touch.rest.on);
}

// ---------------------------------------------------------------- what she leaves
{
  const made = (s) => { const e = sit(s, 6); return e.filter((q) => q.startsWith('touch.fold')).map((q) => q.slice(11)); };
  const day = ground0(3, -190), a = made(day); check('after four seconds her hands have folded one thing', a.length === 1 && day.touch.left.length === 1 && a[0] === day.touch.left[0].k, a.join(' '));
  sit(day, 20); check('one thing for one sitting', day.touch.left.length === 1);
  const n = ground0(3, -190); n.time = 0.95; const b = made(n); check('by night a lamp', b[0] === 'lamp', b.join(' '));
  let shore = null; for (let i = 0; i < 720 && !shore; i++) { const an = i * 0.5, r = 8 + i * 0.08, x = 84 + Math.sin(an) * r, z = -17 + Math.cos(an) * r, q = W.surface(x, z); if (!q) continue; const s = ground0(x, z); S.step(s, { up: -1 }, DT); if (s.touch.floor.kind !== 'water' && T.debug.choose(s, s.touch) === 'boat') shore = s; }
  check('there is a place by the pond where she folds a boat', !!shore);
  if (shore) { const c = made(shore), o = shore.touch.left[0], x = o && o.x, z = o && o.z; sit(shore, 12); check('the boat floats out on the water', c[0] === 'boat' && o.w === 1 && Math.hypot(o.x - x, o.z - z) > 0.4, `${c} ${o ? Math.hypot(o.x - x, o.z - z).toFixed(2) : ''} m`); const q = W.surface(o.x, o.z, o.y + 1), cv = W.cover(q.island, o.x, o.z, {}); check('and stays on it', cv.water > 0.5 && Math.abs(cv.waterY - o.y) < 0.1); }
  // she comes by again
  const o = day.touch.left[0]; put(day, o.x + 40, o.y + 6, o.z); day.touch.px = NaN; sit(day, 0.5, {}); put(day, o.x + 3, o.y + 2, o.z); const e = sit(day, 0.5, {}); check('what she left answers when she comes by again', e.includes('touch.left:' + o.k), e.filter((q) => /touch/.test(q)).join(' '));
  const e2 = sit(day, 6, {}); check('once, until she has been away', !e2.some((q) => q.startsWith('touch.left')));
  // the save
  const sv = JSON.parse(JSON.stringify(S.serialize(day))), r = S.create('normal', sv); check('the save keeps it', r.touch.left.length === 1 && r.touch.left[0].k === o.k && Math.abs(r.touch.left[0].x - o.x) < 0.02 && [...r.touch.told].join() === [...day.touch.told].join(), JSON.stringify(sv.touch).slice(0, 120));
  delete sv.touch; const old = S.create('normal', sv); check('an old save loads', old.touch.left.length === 0 && old.touch.friends.size === 0);
  sv.touch = { friends: ['fox', 7, 'x y'], told: 'no', left: [['boat', 1, 2, 3, 0, 1], ['bomb', 1, 2, 3, 0, 0], ['cat', 1, null, 3, 0, 0], 5], seats: {} }; const j = S.create('normal', sv); check('a broken one costs nothing', j.touch.left.length === 1 && j.touch.friends.size === 1);
  const many = fresh(); for (let i = 0; i < 40; i++) { put(many, i * 3, 9, -190); many.p.ground = 8; many.touch.floor.y = 8; many.touch.floor.kind = 'grass'; T.debug.fold(many, many.touch); } check('twenty-four at most, the oldest goes first', many.touch.left.length === 24);
  // a clap moves it on
  const m = ground0(3, -190); made(m); const q = m.touch.left[0], x0 = q.x, z0 = q.z; m.bt.press = 'miao'; m.clock += 1; T.step(m, {}, DT); m.bt.press = null; for (let i = 0; i < 60; i++) { m.clock += DT; T.step(m, {}, DT); } check('a clap moves it on a step', q.w === 2 || Math.hypot(q.x - x0, q.z - z0) > 0.5, `${q.k} ${Math.hypot(q.x - x0, q.z - z0).toFixed(2)} m`);
}

// ---------------------------------------------------------------- silence
{
  const quiet = (name, prep) => { const s = fresh(); s.touch.rest.on = true; s.touch.rest.k = 1; prep(s); s.bt.press = 'miao'; const e = drag(s, mid, far, 24).filter((q) => /^(touch\.(?!rise)|friend|seat)/.test(q)); check('silent in ' + name, e.length === 0 && !s.touch.rest.on, e.slice(0, 4).join(' ')); };
  quiet('a duel', (s) => { s.phase = 'fight'; }); quiet('a lane', (s) => { Object.defineProperty(s.p, 'lane', { get: () => ({ id: 'x' }), set() {}, configurable: true }); }); // (put() lets go of a lane)
  quiet('a wind course', (s) => { s.course = { id: 'x', i: 1, t: 0 }; }); quiet('a talk', (s) => { s.talk = { npc: 'x' }; }); quiet('an encore', (s) => { s.duel = { enc: { on: true } }; });
}

// ---------------------------------------------------------------- determinism, time, how often
const wander = (s, x, z, h, sec, R) => { let n = 0; for (let i = 0; i < sec * 60; i++) {
  const P = s.p.pos, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); let look = 0.35 * Math.sin(i / 97) + 0.25 * Math.sin(i / 41 + 1); if (d > R) { const e = Math.atan2(dx, dz) - s.p.yaw; look = Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 1.5)); }
  const q = W.surface(P.x + s.p.vel.x * 0.4, P.z + s.p.vel.z * 0.4), gy = Math.max(q ? q.y : W.FLOOR_Y, s.p.ground), e = gy + h * (1 + 0.5 * Math.sin(i / 160)) - P.y; s.p.pitch *= 0.9; s.events.length = 0; S.step(s, { forward: 1, look, up: Math.max(-1, Math.min(1, e * 0.25)) }, DT); for (const ev of s.events) if (/^touch/.test(ev)) n = (n * 31 + ev.length + ev.charCodeAt(ev.length - 1)) % 1000003; } return n; };
{
  const a = ground0(0, -150), b = ground0(0, -150); const ha = wander(a, 0, -150, 5, 20, 60), hb = wander(b, 0, -150, 5, 20, 60); check('the same flight, the same answers', ha === hb && a.touch.answers === b.touch.answers && a.p.pos.x === b.p.pos.x, `${a.touch.answers} answers`);
}
{
  // the time of a step: the middle half of all steps (a step that the machine interrupts says nothing about the rule)
  const D = []; const st = T.step; T.step = (s, i, d) => { const a = now(); st(s, i, d); D.push(now() - a); };
  const out = []; for (const [name, x, z, h, R] of [['home', 0, -150, 4, 70], ['maple', -500, -1250, 7, 90], ['lanterns', 470, -1790, 6, 60]]) { const s = ground0(x, z); s.p.pos.y += h; s.touch.answers = 0; wander(s, x, z, h, 40, R); out.push([name, s.touch.answers / 40 * 60]); }
  T.step = st; const per = out.map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' · '); D.sort((a, b) => a - b); const mid = D.slice(D.length >> 2, (D.length * 3) >> 2).reduce((a, b) => a + b, 0) / (D.length / 2);
  check('an ordinary flight is answered often enough to notice, never a rattle', out.every(([, v]) => v >= 4 && v <= 45), per + ' a minute');
  check('a step costs ≤ 0.08 ms', mid <= 0.08, `${mid.toFixed(4)} ms, one in twenty over ${D[(D.length * 0.95) | 0].toFixed(3)}`);
}

// ---------------------------------------------------------------- the eleven seats
{
  const L = T.seats(), regs = new Set(); let bad = ''; for (const q of L) regs.add(q.id); check('one seat a region, eleven', L.length === 11 && regs.size === 11 && L.every((q) => W.regionAt(q.x, q.z).id === q.id && q.y > -100 && WB.text.t('touch.seat.' + q.id) !== 'touch.seat.' + q.id));
  { // [touch] 8s what looking at all eleven taught: flat and dry, nothing stands on a cushion, before her, or where the eye goes (restView: 4.6 m behind her, past her right shoulder)
    const R = { rock: [0.75, 0.8], bush: [0.95, 0.85], azalea: [0.8, 0.75] }; let out = ''; // half width, height at s = 1
    for (const q of L) { const isl = W.surface(q.x, q.z, q.y + 0.5).island, y = q.y, a = q.yaw - 0.34, ex = q.x - Math.sin(a) * 4.6, ez = q.z - Math.cos(a) * 4.6;
      for (let i = 0; i < 12; i++) { const g = W.surface(q.x + 0.7 * Math.cos(i * 0.5236), q.z + 0.7 * Math.sin(i * 0.5236), y + 1.2); if (!g || Math.abs(g.y - y) > 0.3) { out += ` ${q.id}: uneven`; break; } }
      const c = W.cover(isl, q.x, q.z, {}); if (q.id !== 'mirror' && c.water > 0.05 && c.waterY > c.top) out += ` ${q.id}: wet`;
      if (W.blocked({ x: q.x, y: y + 1.4, z: q.z }, { x: ex, y: y + 1.4, z: ez }, 0.3)) out += ` ${q.id}: a wall behind her`;
      for (const f of W.flora(isl, q.x - 7, q.z - 7, q.x + 7, q.z + 7)) { const k = R[f.kind], r = k ? k[0] * f.s : W.CROWN[f.kind] ? 0.3 * f.s : 0, top = f.y - y + (k ? k[1] * f.s : 9); if (!r) continue; const dx = f.x - ex, dz = f.z - ez, al = dx * Math.sin(a) + dz * Math.cos(a), la = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
        if (Math.hypot(f.x - q.x, f.z - q.z) < r + 0.7 || (top > 0.7 && Math.hypot(dx, dz) < r + 0.35) || (al > 0 && al < 4.6 && la < r + 0.4 && top > 1.4 - 0.27 * al)) out += ` ${q.id}: ${f.kind} ${f.x.toFixed(1)} ${f.z.toFixed(1)}`; } }
    check('every seat is flat and dry, and nothing hides her or the eye', !out, out);
  }
  { // [touch] 8s the cushion is told while she still hovers beside it, not from far off or high above
    const told = (off, dy) => { const s = fresh(), q = L[0]; put(s, q.x + off, q.y + dy, q.z); for (let i = 0; i < 30; i++) { S.step(s, {}, DT); s.events.length = 0; } return s.touch.told.has('touch.first.seat'); };
    check('hovering beside a cushion tells of it', told(1.9, 2.4) && !told(9, 2.4) && !told(1, 9));
  }
  for (const q of L) {
    const s = fresh(); s.time = 0.4; put(s, q.x + 1.2, q.y + 1.05, q.z - 0.9); s.p.yaw = q.yaw + 1; const e = []; for (let i = 0; i < 60 * 9; i++) { S.step(s, { up: i < 50 ? -1 : 0 }, DT); e.push(...s.events); s.events.length = 0; }
    const P = s.p.pos, off = Math.hypot(P.x - q.x, P.z - q.z), dy = Math.atan2(Math.sin(s.p.yaw - q.yaw), Math.cos(s.p.yaw - q.yaw)); if (!s.touch.rest.on || off > 0.25 || Math.abs(dy) > 0.06 || !e.includes('seat:' + q.id) || !s.touch.seats.has(q.id) || !e.some((x) => x.startsWith('touch.fold'))) bad += ` ${q.id} (on ${s.touch.rest.on} off ${off.toFixed(2)} turn ${dy.toFixed(2)} ${s.phase})`;
    const e2 = []; for (let i = 0; i < 40; i++) { S.step(s, { forward: 1 }, DT); e2.push(...s.events); s.events.length = 0; } if (s.touch.rest.on || !e2.includes('touch.rise')) bad += ` ${q.id} (does not get up)`;
    const r = S.create('normal', S.serialize(s)); if (!r.touch.seats.has(q.id)) bad += ` ${q.id} (not saved)`;
  }
  check('she can sit down on each, it turns her to its view, is told once, saved', !bad, bad);
  { const q = L[0], s = fresh(); put(s, q.x + 1, q.y + 1.05, q.z); for (let i = 0; i < 90; i++) { S.step(s, { up: i < 50 ? -1 : 0 }, DT); s.events.length = 0; } const on = s.touch.rest.on, g = W.surface(24, -180, 1e4); put(s, 24, g.y + 1.05, -180); for (let i = 0; i < 60; i++) { S.step(s, {}, DT); s.events.length = 0; }
    check('a journey ends the sitting: the cushion does not draw her back', on && !s.touch.rest.on && Math.hypot(s.p.pos.x - 24, s.p.pos.z + 180) < 1.5, `${s.p.pos.x.toFixed(1)} ${s.p.pos.z.toFixed(1)}`); }
  { const q = L.find((c) => c.id === 'frost'), s = fresh(); s.time = 0.45; put(s, q.x, q.y + 1.05, q.z); const e = []; for (let i = 0; i < 60 * 30; i++) { S.step(s, { up: i < 50 ? -1 : 0 }, DT); e.push(...s.events); s.events.length = 0; } check('no butterfly and no firefly in the frost', s.touch.rest.on && !e.includes('friend:butterfly') && !e.includes('friend:firefly'), e.filter((x) => x.startsWith('friend')).join(' ')); }
}

// ---------------------------------------------------------------- the animals come when she is quiet
{
  const L = WB.life, near = (s, k) => { let m = 99; for (const g of s.life.groups) if (!g.dead && L.NAMES[g.kind] === k) for (const i of g.slots) m = Math.min(m, Math.hypot(s.life.x[i] - s.p.pos.x, s.life.z[i] - s.p.pos.z)); return m; };
  const quiet = (k, x, z, sec, look) => { const s = ground0(x, z); s.p.yaw = look || 0; L.step(s, 0); const e = []; let min = 99, bad = 0; for (let i = 0; i < sec * 60; i++) { S.step(s, { up: i < 60 ? -1 : 0 }, DT); e.push(...s.events); s.events.length = 0; if (i % 20 === 0) min = Math.min(min, near(s, k)); if (!Number.isFinite(s.p.pos.x)) bad++; } return { s, e, min, bad }; };
  const fox = quiet('fox', -1.3, -145, 40, 0.4); check('a fox sits down at her side', fox.e.includes('friend:fox') && fox.min < 2.4, fox.min.toFixed(1) + ' m'); check('the first of a kind is told once', fox.e.filter((q) => q === 'friend:fox').length === 1 && fox.s.touch.told.size >= 1);
  const e2 = []; for (let i = 0; i < 90; i++) { S.step(fox.s, { forward: 1, up: 0.4 }, DT); e2.push(...fox.s.events); fox.s.events.length = 0; } check('and watches her go', !e2.includes('flush:fox'), e2.filter((q) => /flush/.test(q)).join(' '));
  const koi = quiet('koi', 84, -4.2, 14); check('fish gather where she sits by the water', koi.min < 5, koi.min.toFixed(1) + ' m, ' + koi.e.filter((q) => /friend/.test(q)).join(' '));
  const s = ground0(-1.3, -160); L.step(s, 0); const e = []; for (let i = 0; i < 60; i++) { S.step(s, {}, DT); e.push(...s.events); s.events.length = 0; } check('she who comes down in the middle of them still scares them', e.includes('flush:fox'));
}

// ---------------------------------------------------------------- the picture while she sits (src/render/camera.js restView)
{
  require('../src/render/camera.js'); const C = WB.camera; let bad = '', most = 0;
  for (const [w, h, ids] of [[1440, 810, ['home', 'maple', 'lanterns']], [390, 844, T.seats().map((q) => q.id)], [844, 390, ['mirror']]]) for (const id of ids) {
    globalThis.innerWidth = w; globalThis.innerHeight = h; const q = T.seats().find((c) => c.id === id), s = fresh(); put(s, q.x + 0.5, q.y + 1.05, q.z - 0.5); s.p.yaw = q.yaw + 0.9;
    const st = C.create(), cam = { eye: [0, 0, 0], fwd: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], fov: 0.94 }, last = [0, 0, 0]; let jump = 0;
    for (let i = 0; i < 60 * 5; i++) { S.step(s, { up: i < 60 ? -1 : 0 }, DT); s.events.length = 0; C.update(st, s, {}, DT, cam, null); if (i > 2) jump = Math.max(jump, Math.hypot(cam.eye[0] - last[0], cam.eye[1] - last[1], cam.eye[2] - last[2])); last[0] = cam.eye[0]; last[1] = cam.eye[1]; last[2] = cam.eye[2]; }
    const at = (dy) => { const v = [s.p.pos.x - cam.eye[0], s.p.pos.y + dy - cam.eye[1], s.p.pos.z - cam.eye[2]], dot = (a) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2], z = dot(cam.fwd), k = Math.tan(cam.fov / 2); return [0.5 + 0.5 * dot(cam.right) / z / k / (w / h), 0.5 - 0.5 * dot(cam.up) / z / k]; }, foot = at(-1), hat = at(0.05);
    const g = W.surface(cam.eye[0], cam.eye[2], cam.eye[1] + 1), third = Math.min(foot[0], 1 - foot[0]); most = Math.max(most, jump); if (!s.touch.rest.on || third < 0.22 || third > 0.42 || foot[1] > 0.95 || hat[1] < 0.45 || jump > 0.4 || (g && cam.eye[1] < g.y + 0.5)) bad += ` ${id} ${w}x${h}: x ${foot[0].toFixed(2)} feet ${foot[1].toFixed(2)} hat ${hat[1].toFixed(2)} step ${jump.toFixed(2)}`;
  }
  check('while she sits: a third from the edge on every screen, the eye above the ground, no jump', !bad, bad || `fastest ${most.toFixed(2)} m a frame`); delete globalThis.innerWidth; delete globalThis.innerHeight;
}

console.log(fails ? `${fails} failed` : 'touch: all passed');
process.exit(fails ? 1 : 0);
