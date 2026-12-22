/* The journey, flown by a bot that only follows the next step (docs/JOURNEY.md §8): from the first second to the lantern fair with the
   game's own input — look, press on, climb, brake, hold 凝 — wind lanes when they lie on the way, duels won by a hook. It says how long
   every act takes, the longest flight between two goals and every place where it hung. Then: the same by a bad pilot, ten errands one by one, the same journey with every word that lies on the way, and everything in any order.
   Run: node tests/journey.test.cjs [line|clumsy|errands|social|storm] [-v] — one part only, every leg printed. */
const assert = require('node:assert/strict');
const WB = require('./load.cjs');
const S = WB.sim, W = WB.world, Q = WB.quest, dt = 1 / 60;
const { clamp } = WB.math, hyp = Math.hypot, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const VERBOSE = process.argv.includes('-v'), ONLY = process.argv.slice(2).find((a) => !a.startsWith('-')), part = (n) => !ONLY || ONLY === n;

/** One traveller at the keys: flies toward (vx vy vz), looks where she goes, goes round what is in front of her; frost is carried high.
    bad: somebody who flies badly — looks 2.5 times a second, points up to 20° beside it, sees a rock at 35 m, turns slowly and stops every 18 s to look round. */
function pilot(s, bad) {
  const inp = { forward: 1, right: 0, up: 0, look: 0, lookUp: 0, focus: false, dash: false, shoot: false, bomb: false }; let P = s.p.pos; // (a lane ride makes a new object of it)
  const st = { side: 0, sideT: 0, over: 0, back: 0 };
  const free = (yaw, pitch, L) => { const c = Math.cos(pitch), dx = Math.sin(yaw) * c, dy = Math.sin(pitch), dz = Math.cos(yaw) * c; for (let t = 5; t <= L; t += 4) if (W.inside(P.x + dx * t, P.y + dy * t, P.z + dz * t, 1.8)) return t; return L + 1; };
  let n = 0, wantYaw = s.p.yaw, wantPitch = 0;
  return (t, near) => {
    P = s.p.pos; if (s.quest.carry && s.quest.carry.rule === 'high' && hyp(t.x - P.x, t.z - P.z) > 260 && t.vy < 175) t.vy = 175;
    const p = s.p, dx = t.vx - P.x, dy = t.vy - P.y, dz = t.vz - P.z, h = hyp(dx, dz), d = hyp(h, dy);
    if (n++ % (bad ? 24 : 6) === 0) { // she looks ten times a second
      let yaw = Math.atan2(dx, dz), pitch = clamp(Math.atan2(dy + (d > 220 ? 26 : 0), Math.max(h, 1)), -0.66, 0.45); const L = Math.min(d - 6, bad ? 35 : 62);
      if (L > 8 && free(yaw, pitch, L) <= L) { // something stands in the way: the nearest open direction, up before down, the side she chose before
        let best = null, bc = 1e9;
        for (let i = 0; i < 5; i++) for (let k = -6; k <= 6; k++) { const y = yaw + k * 0.26, q = clamp(pitch + [0, 0.24, 0.45, -0.3, 0.7][i], -0.66, 0.45), f = free(y, q, Math.min(L, 56)); const c = Math.abs(k) * 0.55 + Math.abs(q - pitch) * 1.1 + (st.side && Math.sign(k) === -st.side ? 1.2 : 0) + (f <= Math.min(L, 56) ? 6 - f * 0.05 : 0); if (c < bc) { bc = c; best = [y, q, Math.sign(k)]; } }
        yaw = best[0]; pitch = best[1]; if (best[2]) { st.side = best[2]; st.sideT = 2.5; }
      }
      const k = !bad ? 0 : d < 40 ? 0.35 : 1; wantYaw = yaw + k * (0.24 * Math.sin(n * 0.011) + 0.16 * Math.sin(n * 0.031 + 1)); wantPitch = pitch + k * 0.1 * Math.sin(n * 0.017 + 2);
    }
    if ((st.sideT -= dt) <= 0) st.side = 0;
    const ey = wrap(wantYaw - p.yaw), ep = wantPitch - p.pitch;
    const g = bad ? 0.7 : 1; inp.look = clamp(ey * (bad ? 1.7 : 3.2), -g, g); inp.lookUp = clamp(ep * (bad ? 2.2 : 4), -g, g); inp.focus = false; inp.dash = false; inp.up = 0; inp.right = 0;
    const turn = Math.abs(ey), slow = d < 60 && turn > 0.5 || turn > 1.3; inp.forward = slow ? (d < 26 ? -0.4 : 0.35) : 1;
    const steep = Math.atan2(Math.abs(dy), Math.max(h, 0.5)); // more than her nose can be lifted (0.46) or lowered (0.68): rise or sink on the spot, a little forward
    if (Math.abs(dy) > 7 && steep > (dy > 0 ? 0.5 : 0.72)) { const roof = dy > 0 && W.inside(P.x, P.y + 7, P.z, 1.8); if (!roof) { inp.up = Math.sign(dy); inp.forward = turn < 0.8 ? clamp(h / 90, 0, 0.7) : 0; } }
    if (p.lane && (p.vel.x * dx + p.vel.z * dz) < 0.25 * hyp(p.vel.x, p.vel.z) * h && h > 30) { if ((st.back += dt) > 0.5) inp.forward = -1; } else st.back = 0; // this lane leads away
    if (bad && n % 1080 > 910 && !p.lane) { inp.forward = inp.up = 0; inp.look = 0.4; }
    return inp;
  };
}
/** Hold 凝 before a person until she has said what she has to say; the slip is turned as a reader turns it. */
function talkTo(s, npc, sim) {
  const inp = { focus: true }; let t = 0; while (t < 40) { sim(inp); t += dt; if (s.quest.scene && s.quest.scene.t > 1.6) Q.next(s); if (t > 1 && !s.quest.scene) return true; if (!s.talk && t > 3) return false; } return false;
}
/** Plays until `until(s)`; ctl.detour(s) may name somebody to visit on the way. → the log */
function play(s, until, ctl = {}) {
  const log = { acts: [], legs: [], hung: [], t: 0, firstDuel: 0, noTarget: 0, lanes: 0, fights: 0, talks: 0 }; let P = s.p.pos;
  const drive = pilot(s, ctl.bad), o = {}; let act = s.quest.act, actT = 0, leg = null, still = 0, sx = P.x, sy = P.y, sz = P.z, stuckT = 0, hangFrom = null, leave = 0;
  const step = (inp) => { S.step(s, inp, dt); P = s.p.pos; log.t += dt; for (const e of s.events.splice(0)) { if (e.startsWith('quest.act:') || e === 'quest.act.end:coda') { log.acts.push([e.slice(e.indexOf(':') + 1), log.t]); } if (e.startsWith('lane.enter')) log.lanes++; if (ctl.event) ctl.event(e, s, log); } };
  while (log.t < (ctl.max || 3600) && !until(s)) {
    if (s.quest.scene && s.quest.scene.t > 2.4) Q.next(s); // she reads at her own pace and flies on
    if (s.phase === 'fight') { if (!log.firstDuel) log.firstDuel = log.t; log.fights++; const g = s.gate.id; for (let i = 0; i < 60; i++) step({}); s.duel = null; s.boss = null; s.enemy.length = 0; s.phase = 'win'; s.winTime = 4.6; s.won.add(g); s.wonGate = g; s.grades[g] = ['break', 'break', 'break']; for (let i = 0; i < 40; i++) step({}); leg = null; continue; }
    const extra = ctl.detour ? ctl.detour(s, o) : null, r = extra || Q.target(s, o), id = r ? (extra ? 'errand ' : '') + r.kind + ' ' + r.id : '-';
    if (!r) { log.noTarget += dt; step({}); continue; }
    if (!leg || leg.id !== id) { if (leg && leg.t > 0.5) log.legs.push(leg); leg = { id, t: 0, from: `${P.x | 0},${P.y | 0},${P.z | 0}`, d: hyp(r.x - P.x, r.z - P.z) }; }
    const d = hyp(r.x - P.x, r.y - P.y, r.z - P.z), cur = Q.current(s);
    // somebody to talk to: stop before her and hold 凝
    if (r.kind === 'npc' && d < 15) { const n = W.get('npc', r.id), away = wrap(Math.atan2(n.pos.x - P.x, n.pos.z - P.z) - s.p.yaw); if (Math.abs(away) < 1.2) { log.talks++; const ok = talkTo(s, n, step); leg.t += 1; if (ctl.met) ctl.met(s, n, ok); if (!ok) log.hung.push('no talk with ' + r.id); for (let i = 0; i < 20; i++) step({ forward: -1, up: 1 }); continue; } }
    if (cur && cur.id === 'fair.tree' && d < 9 && !extra) { step({}); leg.t += dt; continue; }
    step(drive(r)); leg.t += dt;
    // hung: she has not come 6 m further in 4 s
    if (hyp(P.x - sx, P.y - sy, P.z - sz) > 6) { sx = P.x; sy = P.y; sz = P.z; if (hangFrom && stuckT > 4) log.hung.push(`${stuckT.toFixed(0)} s at ${hangFrom} → ${id}`); stuckT = 0; hangFrom = null; } else { stuckT += dt; if (stuckT > 1) hangFrom = hangFrom || `${P.x | 0},${P.y | 0},${P.z | 0}`; if (stuckT > 20) { log.hung.push(`STUCK at ${hangFrom} → ${id}`); break; } }
    if (leg.t > (ctl.bad ? 400 : 200)) { log.hung.push(`LOST ${id} from ${leg.from}: now ${P.x | 0},${P.y | 0},${P.z | 0}`); break; }
  }
  if (leg) log.legs.push(leg); return log;
}
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function report(log) {
  const A = log.acts; for (let i = 0; i < A.length; i++) if (A[i][0] !== 'coda' || i < A.length - 1) console.log(`      ${A[i][0].padEnd(6)} begins ${mmss(A[i][1])}${A[i + 1] ? ', takes ' + mmss(A[i + 1][1] - A[i][1]) : ''}`);
  const L = [...log.legs].sort((a, b) => b.t - a.t).slice(0, 6); console.log('      longest flights: ' + L.map((l) => `${l.t.toFixed(0)} s to ${l.id} (${l.d.toFixed(0)} m)`).join(' · '));
  console.log(`      ${log.legs.length} legs · ${log.lanes} lane rides · ${log.fights} duels · ${log.talks} talks · first duel ${mmss(log.firstDuel)}`); if (log.hung.length) console.log('      hung: ' + log.hung.join(' | ')); if (VERBOSE) for (const l of log.legs) console.log(`        ${l.t.toFixed(1).padStart(6)} s  ${l.id}  ${l.d.toFixed(0)} m from ${l.from}`);
}

if (part('line')) { // ---- the main line
  const s = S.create('normal'); const log = play(s, (q) => q.quest.flags.has('fair.tree') && !q.quest.scene);
  console.log(`  the main line, duels not counted: ${mmss(log.t)}`); report(log);
  assert.ok(s.quest.flags.has('fair.tree'), 'she sits under the lantern tree: ' + s.quest.step); assert.equal(s.visited.size, W.bells.length); assert.equal(s.won.size, W.gates.length);
  assert.ok(!log.hung.some((h) => /^(STUCK|LOST|2\d|1[5-9]) ?/.test(h)), 'nowhere held up'); assert.ok(log.noTarget < 3, 'always a goal: ' + log.noTarget.toFixed(1) + ' s without'); assert.ok(log.firstDuel > 0 && log.firstDuel <= 360, 'the first duel within six minutes');
  const long = Math.max(...log.legs.map((l) => l.t)); assert.ok(long <= 70, 'the longest flight to a next goal: ' + long.toFixed(0) + ' s');
  assert.equal(s.quest.err.arrow, 2, 'the arrow came to the moon with her');
}
if (part('clumsy')) { // ---- the main line once more, by somebody who flies badly
  const s = S.create('normal'), log = play(s, (q) => q.quest.flags.has('fair.tree') && !q.quest.scene, { bad: true });
  console.log(`  the same by somebody who flies badly: ${mmss(log.t)}`); report(log);
  assert.ok(s.quest.flags.has('fair.tree'), s.quest.step); assert.equal(s.won.size, W.gates.length); assert.ok(!log.hung.some((h) => /^(STUCK|LOST|2\d|1[5-9]) ?/.test(h)), 'nowhere held up'); assert.ok(Math.max(...log.legs.map((l) => l.t)) <= 100, 'no flight much over a minute and a half');
}
if (part('errands')) { // ---- ten errands, each from its giver to its receiver, the way it wants to be flown
  const rows = [];
  for (const e of Q.ERRANDS) {
    const s = S.create('normal'); Q.skipTo(s, 'none'); s.quest.err = {}; s.quest.carry = null; s.quest.hand.length = 0; s.quest.ver++; s.quest.flags.add('start'); const g = W.get('npc', e.from).pos, r = Math.max(1, hyp(g.x, g.z)); s.p.pos = { x: g.x - g.x / r * 120, y: g.y + 45, z: g.z - g.z / r * 120 }; S.step(s, {}, dt);
    assert.ok(Q.pin(s, { kind: 'errand', id: e.id }), e.id); let taken = 0, lost = 0, warned = 0;
    const log = play(s, (q) => q.quest.err[e.id] === 2, { max: 420, event(ev, q, L) { if (ev === 'errand.take:' + e.id) { if (!taken) taken = L.t; } if (ev === 'errand.lost:' + e.id) { lost++; Q.pin(q, { kind: 'errand', id: e.id }); } if (ev === 'errand.warn:' + e.id) warned++; if (ev === 'quest.pin:-' && q.quest.err[e.id] !== 2) Q.pin(q, { kind: 'errand', id: e.id }); } });
    rows.push([e.id, e.rule, log.t - taken, lost, warned, s.quest.err[e.id] === 2, log.hung]);
  }
  console.log('  errands, taken → delivered:'); for (const r of rows) console.log(`      ${r[0].padEnd(7)} ${r[1].padEnd(5)} ${r[2].toFixed(0).padStart(4)} s  ${r[5] ? 'delivered' : 'NOT DELIVERED'}${r[3] ? ' · lost ' + r[3] + '×' : ''}${r[4] ? ' · warned ' + r[4] + '×' : ''}${r[6].length ? ' · ' + r[6].join(' | ') : ''}`);
  for (const r of rows) { assert.ok(r[5], r[0] + ' arrives'); assert.ok(r[2] < 200, r[0] + ' within three minutes'); assert.ok(r[3] <= 1, r[0] + ' is not lost again and again'); }
}
if (part('social')) { // ---- the same journey by somebody who likes people: every word on the way that costs less than a minute
  const s = S.create('normal'); let next = 0; const far = (a, b) => hyp(a.x - b.x, a.z - b.z) / 44;
  const log = play(s, (q) => q.quest.flags.has('fair.tree') && !q.quest.scene, { max: 5400, detour(q) {
    if (q.quest.pin || q.clock < next || q.quest.scene) return null; next = q.clock + 1; const m = Q.target(q, {}), P = q.p.pos; if (!m) return null; let best = null, bc = 60;
    for (const e of Q.ERRANDS) { const o = {}; if (q.quest.err[e.id] === 1) { q.quest.pin = { kind: 'errand', id: e.id }; const r = Q.target(q, o); q.quest.pin = null; if (!r) continue; } else if (Q.available(q).includes(e.id)) { const n = W.get('npc', e.from); if (!Q.present(q, n)) continue; o.x = n.pos.x; o.z = n.pos.z; } else continue; const c = far(P, o) + far(o, m) - far(P, m); if (c < bc) { bc = c; best = e.id; } }
    if (best) Q.pin(q, { kind: 'errand', id: best }); return null; },
  met(q, n) { if (q.quest.pin && q.quest.pin.kind === 'errand') Q.pin(q, null); }, event(ev, q) { if (ev.startsWith('errand.found') && q.quest.pin) q.quest.pin = null; } });
  const done = Q.lamps(s); console.log(`  the same, with ${done} words delivered on the way: ${mmss(log.t)}`); report(log); assert.ok(s.quest.flags.has('fair.tree'), s.quest.step); assert.ok(done >= 5, 'most words lie on the way: ' + done);
}
if (part('storm')) { // ---- everything in any order: bells, duels, words, pins, losses, saves, flights (a fixed row of random numbers); after each thing there is a next step, and in the end nothing is left open
  const SKY = { x: 200, y: 420, z: -700 }, faults = []; let ops = 0;
  for (let seed = 1; seed <= 5; seed++) {
    let r = seed * 7919, s = S.create('normal'), flowers = 0; const rnd = () => (r = r * 48271 % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)], told = new Set(), last = [];
    const fail = (m) => faults.push(`journey ${seed}: ${m} (after ${last.slice(-4).join(' · ')})`);
    const at = (x, y, z) => { const p = s.p; p.pos = { x, y, z }; p.vel = { x: 0, y: 0, z: 0 }; p.lane = null; p.wind = 0; p.windOn = false; p.yaw = p.pitch = 0; };
    const go = (n, input = {}) => { for (let i = 0; i < n; i++) { S.step(s, input, dt);
      if (s.phase === 'fight') { s.phase = 'explore'; s.boss = s.gate = s.duel = s.focusTarget = null; s.enemy = []; s.friendly = []; s.warnings = []; at(SKY.x, SKY.y, SKY.z); } // (a gate she came too near to: she walks out again)
      for (const e of s.events.splice(0)) { if (/^(quest(\.station|\.act|\.act\.end)?|errand\.(done|new)|paper\.new):/.test(e)) { if (told.has(e)) fail('told twice ' + e); told.add(e); } if (e.startsWith('flower:') && +e.slice(7) !== ++flowers) fail(e + ' is not the next flower'); if (/undefined|NaN/.test(e)) fail(e); } } };
    const words = () => { for (let i = 0; i < 60 && (s.quest.scene || s.quest.want.length); i++) { if (s.quest.scene) Q.next(s); go(1); } };
    const meet = (id) => { const n = W.get('npc', id); if (!Q.present(s, n)) return false; at(n.pos.x, n.pos.y + 1.6, n.pos.z - 5); go(12, { focus: true }); words(); go(2); return true; };
    const sit = () => { const h = W.lanterns.fair.hers.pos; at(h.x, h.y + 1.5, h.z); go(60); };
    at(SKY.x, SKY.y, SKY.z); go(3);
    for (let k = 0; k < 90; k++, ops++) {
      const op = pick(['bell', 'bell', 'bell', 'gate', 'gate', 'see', 'talk', 'talk', 'talk', 'carry', 'carry', 'drop', 'pin', 'save', 'fly', 'moon', 'fair', 'course']); let w = '';
      if (op === 'bell') { const L = W.bells.filter((b) => !s.visited.has(b.id)); if (L.length) s.visited.add(w = pick(L).id); }
      else if (op === 'gate') { const L = W.gates.filter((g) => !s.won.has(g.id) && (g.id !== 'moonhall' || s.lit.has('moon.arrived'))); if (L.length) s.won.add(w = pick(L).id); }
      else if (op === 'see') s.seen.add(w = pick(W.regions).id); else if (op === 'talk') meet(w = pick(W.npcs).id); else if (op === 'course') s.lit.add(w = pick(W.courses).id);
      else if (op === 'carry') { const c = Q.second(s, {}); if (c) { w = c.id; if (c.kind === 'npc') meet(c.id); else { at(c.x, c.y, c.z); go(4); } } }
      else if (op === 'drop') { const e = Q.ERRANDS.find((q) => s.quest.err[q.id] === 1); if (e && rnd() < 0.5) Q.drop(s, w = e.id); }
      else if (op === 'pin') { const kind = pick(['gate', 'bell', 'npc', 'place', 'errand', 'course']), p = { kind, id: pick({ gate: W.gates, bell: W.bells, npc: W.npcs, place: W.regions, errand: Q.ERRANDS, course: W.courses }[kind]).id }; w = kind + ' ' + p.id; Q.pin(s, p); }
      else if (op === 'save') { const a = Q.save(s), d = JSON.parse(JSON.stringify(S.serialize(s))); s = S.create('normal', d); s.events.length = 0; const b = Q.save(s); for (const key of ['err', 'got', 'flowers', 'pin', 'wear']) assert.deepEqual(b[key], a[key], key); assert.deepEqual([...b.papers].sort(), [...a.papers].sort()); }
      else if (op === 'fly') { const R = pick(W.regions); w = R.id; at(R.x, 330, R.z); go(80); }
      else if (op === 'moon') { if (s.visited.size >= W.bells.length) { s.lit.add('way.moonstair'); s.lit.add(w = 'moon.arrived'); s.seen.add('moon'); } } else if (Q.fairOn(s)) sit();
      last.push(op + ' ' + w); go(3); words();
      const st = Q.current(s), o = Q.target(s, {}), n = o && o.kind === 'npc' && W.get('npc', o.id);
      if (!st || (!o && st.id !== 'free')) fail('no goal: ' + (st && st.id)); else if (st.station !== 'free' && st.done(s)) fail('asked for what is done: ' + st.id); if (n && !Q.present(s, n)) fail('sent to ' + o.id + ', who is not there'); if (!!s.quest.carry !== Q.ERRANDS.some((e) => s.quest.err[e.id] === 1)) fail('her hands');
    }
    for (const b of W.bells) s.visited.add(b.id); s.lit.add('moon.arrived'); for (const g of W.gates) s.won.add(g.id); at(SKY.x, SKY.y, SKY.z); go(3); words(); go(2); words(); let st;
    for (let i = 0; i < 80 && (st = Q.current(s)).id !== 'free'; i++) { // then only the next step, until there is none
      const o = Q.target(s, {}); if (st.id === 'free.asks') { s.asks = Object.assign({}, s.asks, { [W.get('gate', o.id).boss]: [true, true, true] }); s.quest.ver++; } else if (st.id === 'free.course') s.lit.add(o.id);
      else if (o.kind === 'npc') meet(o.id); else if (st.station === 'fair') { for (let j = 0; j < 8; j++) sit(); words(); } else { at(o.x, o.y, o.z); go(18); } // (a knot comes undone within a quarter of a second)
      go(2); if (st.station !== 'fair') at(SKY.x, SKY.y, SKY.z); go(2); words();
    }
    if (st.id !== 'free') fail('stuck at ' + st.id); if (Q.lamps(s) !== 10 || !s.quest.papers.has('all')) fail(Q.lamps(s) + ' words of ten'); for (const q of Q.STEPS) if (!q.done(s)) fail('left open: ' + q.id);
  }
  console.log(`  five journeys in any order, ${ops} things done: ${faults.length ? faults.length + ' faults' : 'always a next step, nothing told twice, ten words of ten, nothing left open'}`); assert.deepEqual(faults, []);
}
console.log('journey: ok');
