/* duelkit — the bots that play the keepers, as a library (owner: hooks). Any keeper test:
     const K = require('./duelkit.cjs');
     const rows = K.table('fengbo');                       // 6 profiles × 3 charts (her piece or practice-120, practice-90, practice-150)
     K.print('fengbo', rows);
     const r = K.play({ keeper: 'fengbo', chart: 'practice-120', profile: 'rhythm', sight: 0.5, use: { loop: false } });
   Profiles: dodge (focus, strafe, shoot) · rhythm (dodge + presses on the beat) · flight (wind, loops, skims, bell waves) ·
   allin (flight + presses on the beat) · masher (dodge + 8 random presses/s) · idle (nothing).
   opt.sight: the bot perceives only bullets with e.vis ≥ sight (and warnings with w.vis ≥ sight) — 0 = sees everything.
   opt.use: which answers it may use {shoot, strike, loop, skim, bell (ring the gate's bells first), dash, bomb} (all true but bomb).
   Result: {end 'win'|'fell'|'timeout', songs:[{grade, time, len, hits}], hits, falls, fellAt, dps, dmg (total), by {shot petal skim bind bomb echo …},
   play (s in play), count {miao zhun san}, harmony, maxRes, onbeat {}, state}. Deterministic. */
const WB = require('./load.cjs');
const S = WB.sim, W = WB.world, M = WB.math, D = WB.duel;
const { v } = M;

const bellPos = (id) => W.get('bell', id).pos;
/** Ring bell `id` as if flown through (the duel's bells must be rung to be instruments). */
function ring(s, id) { const p = s.p.pos, sp = s.p.speed; s.p.pos = { ...bellPos(id) }; s.p.speed = 0; S.step(s); s.p.pos = p; s.p.speed = sp; s.events.length = 0; }
const gateOf = (keeper) => W.gates.find((g) => g.boss === keeper) || null;
/** Bullets the bot can see. */
const sees = (e, sight) => !sight || e.vis === undefined || e.vis >= sight;

// ------------------------------------------------------------------ bots
/** Traditional play: focus lock, strafe-dodge by predicted closest approach, shoot. No figures (never rides the wind). */
function tradBot(opt = {}) {
  const H = opt.horizon || 0.9, margin = opt.margin || 0.9, sight = opt.sight || 0, use = opt.use || {};
  let wander = 0;
  return (s, i) => {
    const p = s.p, b = s.boss;
    if (!b || s.phase !== 'fight') return {};
    const A = s.gate.arena, tg = s.focusTarget || b.pos;
    const dx = tg.x - p.pos.x, dz = tg.z - p.pos.z, h = Math.hypot(dx, dz) || 1;
    const fx = dx / h, fz = dz / h, rx = fz, rz = -fx;
    let mr = 0, mu = 0, mf = 0, danger = 0;
    const hitR = 0.28;
    for (const e of s.enemy) {
      if (e.grace > 0 || !sees(e, sight)) continue;
      const qx = e.p.x - p.pos.x, qy = e.p.y - p.pos.y, qz = e.p.z - p.pos.z;
      if (qx * qx + qy * qy + qz * qz > 60 * 60) continue;
      const wx = e.vel.x - p.vel.x, wy = e.vel.y - p.vel.y, wz = e.vel.z - p.vel.z, w2 = wx * wx + wy * wy + wz * wz;
      if (w2 < 1e-6) continue;
      let t = -(qx * wx + qy * wy + qz * wz) / w2;
      if (e.orb > 0) t = 0;
      if (t < 0 || t > H) continue;
      const cx = qx + wx * t, cy = qy + wy * t, cz = qz + wz * t, d = Math.hypot(cx, cy, cz);
      const need = e.r + hitR + margin + (e.w === 1 ? 0.4 : 0);
      if (d >= need) continue;
      const k = (need - d) / need / (t + 0.12);
      danger += k;
      let ax = -cx, ay = -cy, az = -cz, al = d;
      if (al < 0.05) { ax = rx; ay = 0.3; az = rz; al = Math.hypot(ax, ay, az); } // dead centre: pick a side
      mr += k * (ax * rx + az * rz) / al; mu += k * ay / al; mf += k * (ax * fx + az * fz) / al;
    }
    // warning lines: leave the locked line sideways and in altitude
    for (const w of s.warnings || []) {
      if (w.kind !== 'line' || !w.aim || w.locked === false || (sight && w.vis !== undefined && w.vis < sight)) continue; // [score] a line that still follows her cannot be left: she waits for the lock (后羿)
      const qx = p.pos.x - w.p.x, qy = p.pos.y - w.p.y, qz = p.pos.z - w.p.z, a = qx * w.aim.x + qy * w.aim.y + qz * w.aim.z;
      const cx = qx - w.aim.x * a, cy = qy - w.aim.y * a, cz = qz - w.aim.z * a, d = Math.hypot(cx, cy, cz) || 0.01;
      if (a > 0 && d < 8) { const k = (8 - d) / 8 * 3; danger += k; mr += k * (cx * rx + cz * rz) / d; mu += k * (cy / d + 0.4 * Math.sign(cy || 1)); }
    }
    // stay in range and off the ground
    const want = opt.range || 30;
    mf += M.clamp((h - want) / 12, -1, 1) * 0.6;
    if (p.pos.y < A.y + 12) mu += 0.8;
    if (p.pos.y > A.y + 75) mu -= 0.8;
    wander += 1 / 60;
    if (danger < 0.2) { mr += Math.sin(wander * 0.9) * 0.35; mu += Math.sin(wander * 0.63) * 0.25; }
    const big = Math.max(Math.abs(mr), Math.abs(mu), Math.abs(mf), 1e-6), sc = Math.min(1, Math.max(0.35, big)) / big;
    const urgent = danger > (opt.cruiseAt || 2.5);
    const inp = { focus: !urgent, shoot: use.shoot !== false, right: mr * sc, up: mu * sc, forward: urgent ? 0 : mf * sc };
    if (danger > (opt.dashAt || 7) && p.dash === 0 && use.dash !== false) inp.dash = true;
    return inp;
  };
}

/** Human-ish reaction: a bot that re-decides only every `every` steps (default 9 = 0.15 s) and holds its input between. */
function slowed(bot, every = 9) { let last = {}; return (s, i) => { if (i % every === 0) last = bot(s, i); const o = { ...last }; delete o.dash; if (i % every === 0 && last.dash) o.dash = true; return o; }; }

/** Figure play: ride the wind, circle her (风环 → bind + 风花), swing out the other way and cut straight back through
    her (掠击) while she is still bound, repeat. Dodges only heavy bullets (light ones are ploughed); shoots when the wind drops.
    use.loop false → no orbits (straight runs only) · use.skim false → orbits only. */
function figBot(opt = {}) {
  const R = opt.radius || 25, sight = opt.sight || 0, use = opt.use || {};
  const loops = use.loop !== false, skims = use.skim !== false;
  let mode = loops ? 'orbit' : 'out', since = 0, lastLoop = -1, dir = 1;
  return (s) => {
    const p = s.p, b = s.boss;
    if (!b || s.phase !== 'fight') return {};
    since += 1 / 60;
    const L = s.loops[s.loops.length - 1];
    const closed = !!L && L.t !== lastLoop; if (L) lastLoop = L.t;
    const tg = s.focusTarget || b.pos;
    const dx = tg.x - p.pos.x, dz = tg.z - p.pos.z, h = Math.hypot(dx, dz) || 1, dy = tg.y - p.pos.y;
    const lead = Math.min(1, h / 46), bear = Math.atan2(dx + b.vel.x * lead, dz + b.vel.z * lead);
    let look = 0, pitchDes = M.clamp(dy / 20, -0.35, 0.35);
    if (mode === 'orbit') {
      const tx = -dz / h * dir, tz = dx / h * dir, pull = M.clamp((h - R) / 10, -0.8, 0.8);
      look = M.clamp(M.angDiff(Math.atan2(tx + dx / h * pull, tz + dz / h * pull), p.yaw) * 4, -1, 1);
      if (skims && ((closed && since > 1.5) || since > 8)) { mode = 'out'; since = 0; }
    } else if (mode === 'out') {
      look = dir > 0 ? -1 : 1; // the orbit turns toward her; swing the other way (outer S-curve) until she is dead ahead
      if (since > 0.6 && Math.abs(M.angDiff(bear, p.yaw)) < 0.25) { mode = 'run'; since = 0; }
      if (since > 4) { mode = 'run'; since = 0; }
    } else if (mode === 'run') {
      let ax = dx + b.vel.x * lead, az = dz + b.vel.z * lead;
      // a guard ring is up: thread its gap (the open slot, where it will be when we arrive)
      const g = s.duel && s.duel.guardUp ? s.enemy.find((e) => e.guard) : null;
      if (g && h > 8) {
        const gapA = g.oa - Math.PI / 4 + g.ow * (h - 6) / 46, us = Math.atan2(-dz, -dx);
        if (Math.abs(M.angDiff(gapA, us)) < 1.2) { ax += Math.cos(gapA) * 5.5; az += Math.sin(gapA) * 5.5; }
      }
      look = M.clamp(M.angDiff(Math.atan2(ax, az), p.yaw) * 5, -1, 1);
      pitchDes = M.clamp(Math.atan2(dy + b.vel.y * lead, h), -0.6, 0.45);
      if (b.skimCool > 1.6 || since > 3.5) { mode = 'exit'; since = 0; }
    } else if (since > 0.5) { mode = loops ? 'orbit' : 'out'; since = 0; }
    const inp = { forward: 1, look, lookUp: M.clamp((pitchDes - p.pitch) * 4, -1, 1), shoot: use.shoot !== false };
    // heavy bullets still hurt: slip up or down out of their path, dash as a last resort
    let mu = 0, dang = 0;
    for (const e of s.enemy) {
      if (e.w !== 1 || e.grace > 0 || !sees(e, sight)) continue;
      const qx = e.p.x - p.pos.x, qy = e.p.y - p.pos.y, qz = e.p.z - p.pos.z;
      if (qx * qx + qy * qy + qz * qz > 50 * 50) continue;
      const wx = e.vel.x - p.vel.x, wy = e.vel.y - p.vel.y, wz = e.vel.z - p.vel.z, w2 = wx * wx + wy * wy + wz * wz || 1;
      const t = -(qx * wx + qy * wy + qz * wz) / w2; if (t < 0 || t > 0.6) continue;
      const cy = qy + wy * t, d = Math.hypot(qx + wx * t, cy, qz + wz * t);
      if (d < e.r + 0.49 + 1.4) { const k = (2 - d) / (t + 0.1); dang += k; mu += -Math.sign(cy || 1) * k; }
    }
    if (mode === 'run' && s.duel && s.duel.guardUp && h < 30) inp.up = M.clamp((dy + b.vel.y * lead * 0.5) * 0.8, -1, 1); // match her plane for the gap (Space / C)
    if (dang > 0) inp.up = M.clamp(mu, -1, 1);
    if (dang > 12 && p.dash === 0 && use.dash !== false) inp.dash = true;
    if (opt.trace) opt.trace.push(mode);
    return inp;
  };
}

// ------------------------------------------------------------------ [play 8] bots that know a keeper's rule (shared by the tables)
/** A traveller who runs still slips out of a line of fire: heavy bullets always, light ones too while the wind is not up (windOn ploughs
    them). Sideways (`right`: her heading stays, she slides) and up or down, whichever side the nearest approach leaves free; a dash
    as a last resort against a heavy one. Looks 0.6 s ahead, like the flight bot; it never stops the run. */
function slip(s, inp, opt = {}) {
  const p = s.p, sight = opt.sight || 0; let mr = 0, mu = 0, dang = 0, hv = 0;
  const cy0 = Math.cos(p.yaw), sy0 = Math.sin(p.yaw), rx = cy0, rz = -sy0;
  for (const e of s.enemy) {
    if (e.grace > 0 || e.fake || (e.w !== 1 && p.windOn) || !sees(e, sight)) continue;
    const qx = e.p.x - p.pos.x, qy = e.p.y - p.pos.y, qz = e.p.z - p.pos.z;
    if (qx * qx + qy * qy + qz * qz > 50 * 50) continue;
    const wx = e.vel.x - p.vel.x, wy = e.vel.y - p.vel.y, wz = e.vel.z - p.vel.z, w2 = wx * wx + wy * wy + wz * wz || 1;
    const t = -(qx * wx + qy * wy + qz * wz) / w2; if (t < 0 || t > 0.6) continue;
    const cx = qx + wx * t, cy = qy + wy * t, cz = qz + wz * t, d = Math.hypot(cx, cy, cz), need = e.r + 0.49 + (e.w === 1 ? 1.4 : 0.7);
    if (d >= need) continue;
    const k = (need - d) / (t + 0.1); dang += k; if (e.w === 1) hv += k;
    const side = cx * rx + cz * rz; mu += -Math.sign(cy || 1) * k * (0.4 + Math.min(1, Math.abs(cy) / (d || 1))); mr += -Math.sign(side || 1) * k * (0.4 + Math.min(1, Math.abs(side) / (d || 1)));
  }
  if (dang > 0) { inp.up = M.clamp(mu, -1, 1); inp.right = M.clamp(mr, -1, 1); }
  if (hv > 12 && p.dash === 0) inp.dash = true;
  return inp;
}
/** 风伯 — holds the upper wind (占上风). A straight gust: on his windward side she locks, shoots and dodges (tradBot); in his lee or
    beside him she flies round to it in the wind gear; and as the gust runs out (it turns on the bar: s.duel.st.turnT) she rides it
    through him — a skim with the wind — so that the turn finds her on the new windward side. The whirl (song 3): she circles him the way
    it turns (loops that bind), swings out and cuts through him while he is bound. While she flies she slips sideways out of a line of sand (slip). */
function windBot(opt = {}) {
  const trad = tradBot(opt), ao = { x: 0, y: 0, z: 0 }; let mode = 'hold', since = 0, cyc = -1, dir = 1;
  return (s, i) => {
    const p = s.p, b = s.boss; if (!b || s.phase !== 'fight') return {};
    const st = s.duel.st; since += 1 / 60;
    if (!st) return trad(s, i);
    if (st.cyc !== cyc) { cyc = st.cyc; if (mode !== 'run') mode = 'hold'; }
    const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, dy = b.pos.y - p.pos.y, h = Math.hypot(dx, dz) || 1, left = st.turnT - s.beat.t;
    const lead = Math.min(1, h / Math.max(26, p.speed)), lx = dx + b.vel.x * lead, lz = dz + b.vel.z * lead, lh = Math.hypot(lx, lz) || 1, ldy = dy + b.vel.y * lead; // where he will be when she gets there
    let hx = lx / lh, hz = lz / lh, shoot = true;
    if (st.whirl) {
      if (st.lull || st.G < 2) return trad(s, i);
      D.airAt(s, p.pos.x, p.pos.y, p.pos.z, ao); const gl = Math.hypot(ao.x, ao.z) || 1, tx = -dz / h, tz = dx / h, sg = (tx * ao.x + tz * ao.z) / gl >= 0 ? 1 : -1, pull = M.clamp((h - 20) / 10, -0.8, 0.8);
      if (mode === 'orbit' && b.bound > 0 && b.skimCool <= 0) { mode = 'out'; since = 0; dir = sg; }
      if (mode === 'out' && ((since > 0.6 && Math.abs(M.angDiff(Math.atan2(lx, lz), p.yaw)) < 0.3) || since > 3.4)) { mode = 'run'; since = 0; }
      if (mode === 'run' && (since > 2.4 || b.skimCool > 1.5)) mode = 'orbit';
      if (mode === 'hold' || mode === 'round' || mode === 'next') mode = 'orbit';
      if (mode === 'orbit') { hx = tx * sg + dx / h * pull; hz = tz * sg + dz / h * pull; }
      if (mode === 'out') return slip(s, { forward: 1, look: dir > 0 ? -1 : 1, lookUp: M.clamp((M.clamp(dy / 20, -0.35, 0.35) - p.pitch) * 4, -1, 1), shoot }, opt); // swing out the other way until he is dead ahead
    } else {
      const up = (dx * st.gx + dz * st.gz) / h; // 1 = the wind blows from her to him
      if (mode === 'run') { if (since > 3.2 || (b.skimCool > 1 && h > 24 && up < 0)) { mode = 'hold'; since = 0; } }
      else if (st.G > 2 && up > 0.35 && left < h / 34 + (opt.early === undefined ? 1.4 : opt.early) && left > h / 34 + 0.5) { mode = 'run'; since = 0; }
      else if (st.G > 2 && up < 0.42) mode = left - Math.acos(M.clamp(up, -1, 1)) * h / 38 > 1.6 ? 'round' : 'next'; // time to go round and still use it? else wait where the next gust will come from
      else if ((mode === 'round' && up > 0.75) || (mode === 'next' && st.lull)) mode = 'hold';
      if (mode === 'hold' || (mode === 'run' && h < 3)) return trad(s, i);
      if (mode === 'round' || mode === 'next') { // round him to the windward side (or to where it will be after the turn), by the shorter way, ~26 m off
        const wx = mode === 'next' ? st.nx : st.gx, wz = mode === 'next' ? st.nz : st.gz;
        if (mode === 'next' && (dx * wx + dz * wz) / h > 0.85) return trad(s, i);
        const tx = -dz / h, tz = dx / h, sd = (wx * tx + wz * tz) > 0 ? -1 : 1, pull = M.clamp((h - 26) / 12, -0.8, 0.8);
        hx = tx * sd + dx / h * pull; hz = tz * sd + dz / h * pull;
      } else if (b.skimCool > 1 && up < 0) { hx = st.gx; hz = st.gz; } // through him: on with the gust
    }
    const look = M.clamp(M.angDiff(Math.atan2(hx, hz), p.yaw) * 4, -1, 1), pd = mode === 'run' ? M.clamp(Math.atan2(ldy, lh), -0.6, 0.5) : M.clamp(dy / 30, -0.3, 0.3);
    const inp = { forward: 1, look, lookUp: M.clamp((pd - p.pitch) * 4, -1, 1), shoot };
    return slip(s, inp, opt);
  };
}

/** 狐仙: the bot learns which of the three is true only by the tell — she threw real fire since the last flicker — then
    turns to her (focus released for a moment: the lock holds a place, not a person). fig: true for figBot (no lock: it
    steers at her instead of at whatever stands in its sights). */
function foxAware(bot, fig) {
  return (s, i) => {
    const Dd = s.duel, st = Dd && Dd.id === 'huxian' ? Dd.st : null;
    const known = st && st.real[st.ts] < st.swapT;
    if (!known || s.phase !== 'fight') return bot(s, i);
    if (fig) { const ft = s.focusTarget; s.focusTarget = s.boss.pos; const o = bot(s, i); s.focusTarget = ft; return o; }
    if (st.aim === st.ts) return bot(s, i);
    const o = bot(s, i), p = s.p, b = s.boss.pos;
    o.focus = false; o.look = M.clamp(M.angDiff(Math.atan2(b.x - p.pos.x, b.z - p.pos.z), p.yaw) * 6, -1, 1);
    o.lookUp = M.clamp((Math.atan2(b.y - p.pos.y, Math.hypot(b.x - p.pos.x, b.z - p.pos.z)) - p.pitch) * 4, -1, 1);
    return o;
  };
}

/** The teeth of a rule (docs/api/duel.md §teeth): the rhythm bot with the keeper's answer against the same bot without it, both on
    the ribbon in 循音. → [{chart, gain (dps ÷ dps), a, b, unseen (hits by a bullet seen < 0.45 s), hits, tell (s of the first movement
    until an event or a line tells the rule to the one who ignores it)}] */
const TEETH = {
  fengbo: { answer: () => beatPress(windBot()), without: () => beatPress(tradBot()), tell: ['glance'], bells: true },
  huxian: { answer: () => beatPress(foxAware(tradBot())), without: () => beatPress(tradBot()), tell: ['huxian.laugh'] },
};
const STARTS = [0, 8, -8];
/** dps of a bot over the three starts (mean), with the first run for its other numbers. make() → a fresh bot. */
function meanRun(make, opt) {
  const gate = opt.gate, A = gate.arena; let first = null, sum = 0;
  for (const dx of STARTS) { const r = playDuel('normal', make(), Object.assign({}, opt, { at: v(A.x + dx, A.y + 30, A.z - 32) })); if (!first) first = r; sum += r.dps; }
  return { first, dps: sum / STARTS.length };
}
function teeth(keeper, names) {
  const Q = TEETH[keeper], gate = gateOf(keeper), out = []; let at = null;
  for (const cn of names) {
    const chart = chartOf(cn), rec = { unseen: 0, hits: 0, tell: Infinity };
    const one = (bot, bells, told) => {
      const seen = new Map(), near = [];
      return playDuel('normal', ribbonBot((s, i) => {
        if (!s.events.tap) { s.events.tap = true; s.events.push = function (e) { // (the array lives as long as the duel's state)
          if (told && rec.tell === Infinity && Q.tell.includes(e) && s.duel && s.duel.state === 'play') rec.tell = s.boss.time;
          if (e === 'hit') { rec.hits++; const H = s.lastHit; let bd = 4, sv = 1; for (const q of near) { const d = Math.hypot(q[0] - H.x, q[1] - H.y, q[2] - H.z); if (d < bd) { bd = d; sv = q[3]; } } if (sv < 0.45) rec.unseen++; }
          return Array.prototype.push.call(this, e);
        }; }
        near.length = 0; const P = s.p.pos;
        for (const e of s.enemy) { let q = seen.get(e); if (!q || e.age < q.age) { q = { age: 0, t0: null }; seen.set(e, q); } q.age = e.age; if (q.t0 === null && !(e.vis < 0.5)) q.t0 = s.clock; if (Math.hypot(e.p.x - P.x, e.p.y - P.y, e.p.z - P.z) < 9) near.push([e.p.x + e.vel.x / 60, e.p.y + e.vel.y / 60, e.p.z + e.vel.z / 60, q.t0 === null ? 0 : s.clock - q.t0]); }
        return bot(s, i);
      }), { gate, chart, at, bells: bells ? gate.bells.slice() : [] });
    };
    // three starts (hers, 8 m to either side): one run of a bot swings ± 30 % on where a skim lands; the mean does not
    let a = null, b = null, sa = 0, sb = 0, worst = Infinity;
    for (const dx of STARTS) { at = v(gate.arena.x + dx, gate.arena.y + 30, gate.arena.z - 32); const x = one(Q.answer(), Q.bells, false), y = one(Q.without(), false, true); if (!a) { a = x; b = y; } sa += x.dps; sb += y.dps; worst = Math.min(worst, x.dps / Math.max(0.1, y.dps)); }
    out.push({ chart: cn, gain: sa / Math.max(0.1, sb), worst, a, b, dps: [sa / STARTS.length, sb / STARTS.length], unseen: rec.unseen, hits: rec.hits, tell: rec.tell });
  }
  return out;
}
/** Song-time rng for bots (deterministic). */
function lcg(seed) { let r = seed >>> 0 || 1; return () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; }; }
/** Fresh presses on the beat (± jitter s): release in the step before a beat, press in the step that crosses it, stamped with
    strikeT (what the shell sends from the key's timestamp). Holds fire between presses unless hold === false. */
function beatPress(bot, opt = {}) {
  const jit = opt.jitter === undefined ? 0.02 : opt.jitter, rnd = lcg(opt.seed || 12345);
  return (s, i) => {
    const o = bot(s, i), B = s.beat; if (!B.on || s.phase !== 'fight') return o;
    const t1 = B.t + B.rate / 60, t2 = t1 + B.rate / 60, nb = B.next;
    if (nb <= t1 + 1e-9) { o.shoot = true; o.strikeT = nb + (rnd() * 2 - 1) * jit; }
    else if (nb <= t2 + 1e-9 || opt.hold === false) o.shoot = false;
    return o;
  };
}
/** Random presses at `rate` per second (one-step taps), movement from `bot`. */
function masher(bot, rate = 8, seed = 77) {
  const rnd = lcg(seed), q = rate / 60 / (1 - rate / 60); let prev = false;
  return (s, i) => { const o = bot(s, i); const press = !prev && rnd() < q; o.shoot = press; prev = press; return o; };
}
// ------------------------------------------------------------------ [score] the players of the points table (docs/api/score.md)
/** Answers the offers of s.score by striking: each within ± jitter s of its own time, a `share` of them (seeded), fire held in between
    unless hold === false. late: her offsets lean by this much (s). Flies as `bot` does; in 循音 it follows the ribbon. */
function offerPress(bot, opt = {}) {
  const jit = opt.jitter === undefined ? 0.02 : opt.jitter, share = opt.share === undefined ? 1 : opt.share, lean = opt.late || 0, rnd = lcg(opt.seed || 4711);
  let cur = -1, aim = 0, sc0 = null, take = true;
  return (s, i) => {
    const o = bot(s, i), sc = s.score, B = s.beat; if (!sc || s.phase !== 'fight' || (s.duel.enc && s.duel.enc.on)) return o;
    if (sc !== sc0) { sc0 = sc; cur = -1; }
    const t1 = B.t + B.rate / 60, t2 = t1 + 2 * B.rate / 60;
    let k = cur; const next = () => { k = Math.max(k + 1, sc.i); while (k < sc.m && (sc.v[k] >= 0 || sc.t[k] < B.t - 0.02)) k++; cur = k; take = rnd() < share; aim = k < sc.m ? sc.t[k] + lean + (rnd() * 2 - 1) * jit : 1e9; };
    if (cur < 0 || (cur < sc.m && sc.v[cur] === 9)) next();
    if (cur >= sc.m) return o;
    if (!take) { if (sc.t[cur] < t1) next(); if (!take) return o; }
    if (aim <= t1 + 1e-9) { o.shoot = true; o.strikeT = aim; next(); }
    else if (aim <= t2 + 1e-9 || opt.hold === false) o.shoot = false;
    return o;
  };
}
/** The hands and eyes of a person: what the bot decides reaches the world `lag` steps later. */
function delayed(bot, lag = 15) { const q = []; return (s, i) => { q.push({ ...bot(s, i) }); return q.length > lag ? q.shift() : {}; }; }
/** Presses every `every` s, whatever the music does. */
function metroMash(bot, every = 0.12) { let t = 0, prev = false; return (s, i) => { const o = bot(s, i); t += 1 / 60; if (prev) { o.shoot = false; prev = false; } else if (t >= every) { t -= every; o.shoot = true; prev = true; } else o.shoot = false; return o; }; }
/** all妙 · rhythm · human · masher · still — the five players. base: how they fly (default: the traditional bot). */
const PLAYERS = {
  allmiao: (o = {}) => ribbonBot(offerPress(o.base || tradBot(o), { jitter: 0.02, seed: o.seed })),
  rhythm: (o = {}) => ribbonBot(offerPress(o.base || tradBot(o), { jitter: 0.045, share: 0.85, seed: o.seed })),
  human: (o = {}) => { const p = offerPress((s, i) => mv(s, i), { jitter: 0.06, share: 0.7, seed: o.seed }), mv = delayed(o.base || tradBot(o), 15); return ribbonBot(p, 0.06); },
  masher: (o = {}) => metroMash(o.base || tradBot(o), 0.12),
  still: () => idleBot,
};
const idleBot = () => ({});
/** [play] The encore: `base` until an encore runs, then it flies the ribbon with the game's inputs (WB.encore.steer reads only
    the drawn ribbon from the bead to 0.6 s past it) `lag` s behind the bead (negative: ahead). */
function ribbonBot(base, lag = 0) {
  const o = {};
  return (s, i) => { const E = s.duel && s.duel.enc; if (E && E.on) { WB.encore.steer(s, o, lag); return { forward: o.forward, look: o.look, lookUp: o.lookUp }; } return base(s, i); };
}

// ------------------------------------------------------------------ one duel
/** Play one duel (the whole track) from a gate with a bot. opt = {gate|keeper, bells, seconds, chart, at (start point), life}.
    [play 8] The creatures of the place (WB.life) stand still meanwhile: they touch nothing of a duel (duel.test §life: the same result to
    the last bit) and cost 5–30× the duel itself — the full tables of three files ran 5–10 minutes for their sake. opt.life: let them live. */
function playDuel(mode, bot, opt = {}) {
  const L = WB.life, step = L && L.step; if (!L || opt.life) return playOne(mode, bot, opt);
  L.step = still0; try { return playOne(mode, bot, opt); } finally { L.step = step; }
}
const still0 = () => {};
function playOne(mode, bot, opt) {
  const gate = opt.gate || (opt.keeper ? gateOf(opt.keeper) : W.gates[0]), A = gate.arena;
  const s = S.create(mode);
  for (const id of opt.bells || []) ring(s, id);
  s.p.pos = opt.at ? { ...opt.at } : v(A.x, A.y + 30, A.z - 32); s.p.yaw = 0; s.p.pitch = 0;
  if (gate.need && s.lit) s.lit.add(gate.need); // [orch] a gate that waits for a flag (moonhall: moon.arrived)
  { const o = opt.chart ? { chart: opt.chart } : {}; for (const k of ['practice', 'from', 'twist', 'lesson']) if (opt[k] !== undefined) o[k] = opt[k]; S.startDuel(s, gate, o); } // [score] the duel's options pass through
  if (!s.duel) throw new Error('no duel at ' + gate.id + ' (keeper defined? traveller inside the leash?)');
  const D0 = s.duel, ch = D0.chart;
  const out = { songs: [], falls: 0, hits: 0, end: null, chart: ch, maxRes: 0, harmony: 0, play: 0, dmg: 0, fellAt: null, onbeat: {}, enc: [], encHits: 0, encHp: 0 }; // [play] enc: one row per encore
  let hitsAt = 0;
  const limit = (opt.seconds || ch.dur + 6) * 60;
  for (let i = 0; i < limit; i++) {
    const inp = bot(s, i), hp0 = s.p.hp, encOn = !!(D0.enc && D0.enc.on);
    S.step(s, inp);
    if (encOn && s.p.hp < hp0) out.encHp += hp0 - s.p.hp; // [play] hp lost while the encore ran
    if (s.phase === 'fight' && D0.state === 'play') out.play += 1 / 60;
    out.maxRes = Math.max(out.maxRes, s.p.res || 0);
    for (const e of s.events) {
      if (e === 'hit') { out.hits++; if (encOn) out.encHits++; }
      if (e === 'encore') out.enc.push({ song: D0.song, t0: s.beat.t, t1: D0.enc.t1, n: D0.enc.n, got: 0, miao: 0, zhun: 0, san: 0, share: 0 }); // [play]
      if (e.startsWith('encore.end:')) { const r = out.enc[out.enc.length - 1], E = D0.enc; r.got = E.got; r.miao = E.miao; r.zhun = E.zhun; r.san = E.san; r.share = E.share; r.secs = E.t1 - r.t0; }
      if (e === 'harmony') out.harmony++;
      if (e.startsWith('onbeat:')) out.onbeat[e.slice(7)] = (out.onbeat[e.slice(7)] || 0) + 1;
      if (e === 'fall') { out.falls++; out.fellAt = s.beat.t; }
      if (e.startsWith('song.end:')) {
        const j = out.songs.length, G = ch.songs[j];
        out.songs.push({ song: j, grade: e.split(':')[1], time: D0.songT[j], len: G.t1 - G.t0, hits: out.hits - hitsAt });
        hitsAt = out.hits;
      }
    }
    s.events.length = 0;
    if (s.phase !== 'fight') { out.end = s.phase === 'win' ? 'win' : 'fell'; break; }
  }
  if (!out.end) out.end = 'timeout';
  out.by = { ...D0.dmg };
  out.dmg = Object.values(D0.dmg).reduce((a, x) => a + x, 0); out.dps = out.dmg / Math.max(1, out.play);
  out.count = { ...s.bt.count }; out.combo = s.p.comboMax; out.record = s.record;
  out.duet = D0.duet ? { ratio: D0.duet.ratio.slice(), answered: D0.duet.answered } : null;
  out.state = s;
  return out;
}

// ------------------------------------------------------------------ profiles, charts, tables
const PROFILES = {
  dodge: (o) => tradBot(o),
  rhythm: (o) => (o.use.strike === false ? tradBot(o) : beatPress(tradBot(o))),
  flight: (o) => figBot(o),
  allin: (o) => (o.use.strike === false ? figBot(o) : beatPress(figBot(o))),
  masher: (o) => masher(tradBot(o)),
  idle: () => idleBot,
  ribbon: (o) => ribbonBot(PROFILES.allin(o), o.lag || 0), // [play] all-in, and in the encore it flies the ribbon
};
const PROFILE_ORDER = ['dodge', 'rhythm', 'flight', 'allin', 'masher', 'idle'];
/** A chart by id: a piece from WB.music, practice-*, or a chart object as is. */
function chartOf(id) {
  if (id && typeof id === 'object') return id;
  const c = WB.music && WB.music.chart ? WB.music.chart(id) : null;
  if (!c) throw new Error('no chart ' + id);
  return c;
}
/** The three charts every keeper test plays: her own piece when WB.music has it (else practice-120), practice-90, practice-150. */
function charts(keeper) {
  const K = D.keepers[keeper], own = K && K.piece && WB.music && WB.music.chart ? WB.music.chart(K.piece) : null;
  return [[own ? K.piece : 'practice-120', own || chartOf('practice-120')], ['practice-90', chartOf('practice-90')], ['practice-150', chartOf('practice-150')]];
}
/** One bot run. o = {keeper, chart (id or object), profile, mode 'normal', sight 0, use {}, seconds, at}. */
function play(o) {
  const use = Object.assign({ shoot: true, strike: true, loop: true, skim: true, bell: true, dash: true }, o.use || {});
  const gate = gateOf(o.keeper); if (!gate) throw new Error('no gate for ' + o.keeper);
  const bo = { sight: o.sight || 0, use, lag: o.lag || 0 };
  const raw = PROFILES[o.profile || 'dodge'](bo), pr = o.profile || 'dodge';
  const bot = pr === 'idle' || pr === 'ribbon' || o.ribbon === false ? raw : ribbonBot(raw, bo.lag); // [play 7b] every table bot rides the ribbon in 循音 (the encore), as a player would
  const bells = use.bell && (o.profile === 'flight' || o.profile === 'allin' || o.profile === 'ribbon') ? gate.bells.slice() : [];
  return playDuel(o.mode || 'normal', bot, { gate, chart: chartOf(o.chart || charts(o.keeper)[0][1]), bells, seconds: o.seconds, at: o.at });
}
/** Every profile on every chart (o: {profiles, charts [[name, chart]], sight, use, mode}). → [{chart, profile, r}] */
function table(keeper, o = {}) {
  const rows = [];
  for (const [cname, ch] of o.charts || charts(keeper)) for (const pr of o.profiles || PROFILE_ORDER) rows.push({ chart: cname, profile: pr, r: play(Object.assign({}, o, { keeper, chart: ch, profile: pr })) });
  return rows;
}
const pct = (x) => x.songs.map((g) => (g.grade === 'pass' ? '–' : Math.round(g.time / g.len * 100) + '%')).join('/');
/** One line per run: end, grades, where she broke, hits, dps, damage by source, resonance. */
function line(name, x) {
  const by = Object.entries(x.by).filter(([, d]) => d > 0.5).map(([k, d]) => k + ' ' + Math.round(d)).join(' ');
  return `${name.padEnd(8)} ${x.end.padEnd(7)} ${x.songs.map((g) => g.grade).join('/').padEnd(22)} at ${pct(x).padEnd(12)} hits ${String(x.hits).padEnd(3)} dps ${x.dps.toFixed(1).padStart(5)} 共鸣≤${x.maxRes} 和鸣×${x.harmony} 妙${x.count.miao} 准${x.count.zhun} 散${x.count.san}  [${by}]${x.falls ? ' fell at ' + x.fellAt.toFixed(1) + ' s' : ''}${x.duet ? ' duet ' + x.duet.ratio.map((r) => r.toFixed(2)).join('/') : ''}`;
}
function print(keeper, rows) {
  let last = '';
  for (const { chart, profile, r } of rows) {
    if (chart !== last) { last = chart; console.log(`  ${keeper} · ${chart} (${r.chart.bpm} BPM, ${r.chart.dur.toFixed(0)} s):`); }
    console.log('    ' + line(profile, r));
  }
}

module.exports = { offerPress, delayed, metroMash, PLAYERS, /* [score] */ slip, windBot, foxAware, teeth, meanRun, TEETH, tradBot, figBot, slowed, beatPress, masher, idleBot, ribbonBot, lcg, playDuel, play, table, print, line, charts, chartOf, gateOf, ring, PROFILES, PROFILE_ORDER, sees };
if (require.main === module) { // node tests/duelkit.cjs <keeper> [profile] — a quick table
  const k = process.argv[2] || 'xianyue', pr = process.argv[3];
  print(k, table(k, pr ? { profiles: [pr] } : {}));
}
