/* WB.verbs — the three verbs outside duels (docs/DESIGN.md §4.5 §5.1 §5.7, docs/CONTRACT.md §explore):
   掠 lamp rows light when flown past · 环 a loop around a patch wakes bellflowers or gathers wisps · 径 a course of rings
   threaded in one ride of the wind · 凝 holding focus near a person (or a note) eases to a hover and they talk; lessons
   complete by doing the thing. One flag set `s.lit` (saved). Stepped from S.step in every phase. Pure + deterministic;
   the per-step path allocates nothing (strings are built only when something happens). API: docs/api/verbs.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const W = WB.world, S = WB.sim, I = S._, T = WB.text.t;
const { emit, tell } = I;

const VB = {
  lampR: 7, lampSpeed: 20,             // 掠: lamp lights within 7 m at ≥ 20 m/s
  deliverR: 9, deliverSpeed: 20,       // wisps delivered skimming past patch.to
  talkR: 16, noteR: 8, keepR: 22,      // 凝: start within 16 m (note 8 m) in the front half-space; kept to 22 m
  lineHold: 7,                         // a line stays up 7 s after focus is released
  doneR: 90,                           // the teacher says her done line when the lesson completes within 90 m
  windFull: 0.99, windSec: 3, lowMin: 0.6, lowSec: 2,
  head: { stand: 1.45, sit: 0.85, kneel: 0.95, float: 1.45 },
};

// ------------------------------------------------------------------ per-world caches (built once per registry entry)
const rowC = new WeakMap(), npcC = new WeakMap(), courseC = new WeakMap();
function rowCache(row) {
  let c = rowC.get(row);
  if (c) return c;
  if (row.pts.some((q) => q.y === undefined) && W.rowY) W.rowY(row);
  const n = row.pts.length, keys = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const q = row.pts[i], y = q.y === undefined ? 0 : q.y;
    keys.push(row.id + '.' + i);
    x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z);
  }
  const R = VB.lampR;
  c = { keys, n, x0: x0 - R, x1: x1 + R, y0: y0 - R, y1: y1 + R, z0: z0 - R, z1: z1 + R };
  rowC.set(row, c);
  return c;
}
/** Line keys of an npc: npc.lines, else the text table's npc.<who>.1, .2, … */
function npcCache(npc) {
  let c = npcC.get(npc);
  if (c) return c;
  let lines = Array.isArray(npc.lines) && npc.lines.length ? npc.lines.slice() : [];
  if (!lines.length) for (let k = 1; k < 20; k++) { const key = 'npc.' + npc.who + '.' + k; if (WB.text.table[key] === undefined) break; lines.push(key); }
  const done = 'npc.' + npc.who + '.done';
  c = { lines, done: WB.text.table[done] !== undefined ? done : null, head: VB.head[npc.pose] || 1.45, talkEv: 'talk:' + npc.id };
  npcC.set(npc, c);
  return c;
}
/** Ring normals (unit, along the course) and the event strings. */
function courseCache(co) {
  let c = courseC.get(co);
  if (c) return c;
  const n = co.pts.length, nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n), ev = [];
  for (let i = 0; i < n; i++) {
    const a = co.pts[Math.max(0, i - 1)], b = co.pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const l = Math.hypot(dx, dy, dz) || 1;
    nx[i] = dx / l; ny[i] = dy / l; nz[i] = dz / l; ev.push('ring:' + co.id + ':' + i);
  }
  c = { n, nx, ny, nz, ev };
  courseC.set(co, c);
  return c;
}
/** The course ring frame used by the renderer too: unit normal of ring i (writes out). */
function ringNormal(co, i, out) { const c = courseCache(co); out.x = c.nx[i]; out.y = c.ny[i]; out.z = c.nz[i]; return out; }

// ------------------------------------------------------------------ state
/** Adds the verb fields to a fresh sim state (S.create calls it). */
function init(s) {
  s.lit = new Set();
  s.wisps = null;            // {n, from (patch id), t}
  s.course = null;           // {id, i (next ring), t}
  s.talk = null;             // {npc (id|null), note (id|null), who, key (text key|null), text (note text|null), i, t, far}
  s.vb = { px: s.p.pos.x, py: s.p.pos.y, pz: s.p.pos.z, focusPrev: false, heard: new Set(), open: new Set(),
    windT: 0, lowT: 0, windOk: false, lowOk: false, ft: { x: 0, y: 0, z: 0 }, tgt: null, tgtNote: null, hold: 0 };
}
/** Restore `lit` from a save (strings only; unknown names are harmless). */
function restore(s, d) {
  if (!Array.isArray(d.lit)) return;
  for (let i = 0; i < d.lit.length && i < 8192; i++) { const x = d.lit[i]; if (typeof x === 'string' && x.length < 120) s.lit.add(x); }
}
function reward(s, r) {
  if (!r) return;
  if (r === 'charge') { s.p.charge = Math.min(3, s.p.charge + 1); return; }
  if (typeof r === 'string' && r.indexOf('note:') === 0) {
    const n = W.get('note', r.slice(5)); if (!n) return;
    s.found.add(n.id); tell(s, n.text, 8); emit(s, 'note:' + n.id);
  }
}
function flag(s, name) { if (s.lit.has(name)) return false; s.lit.add(name); return true; }

// ------------------------------------------------------------------ 凝 talk (before flight: it sets s.focusTarget, which the flight model locks onto)
function pre(s, input, dt) {
  const vb = s.vb, p = s.p, P = p.pos, focus = !!input.focus, press = focus && !vb.focusPrev;
  vb.focusPrev = focus;
  if (s.phase === 'fight') { s.talk = null; vb.tgt = vb.tgtNote = null; return; }
  if (s.talk) s.talk.t += dt;
  // keep the current partner while focus is held and they are within reach; otherwise look for one ahead
  let npc = vb.tgt, note = vb.tgtNote;
  if (npc && dist2(P, npc.pos.x, npc.pos.y + npcCache(npc).head, npc.pos.z) > VB.keepR * VB.keepR) npc = null;
  if (note && dist2(P, note.pos.x, note.pos.y, note.pos.z) > VB.keepR * VB.keepR) note = null;
  const old = press && npc && s.quest && !WB.quest.telling(s, npc) ? npc : null; if (old) npc = null; // [quest] a new press looks again: she may have turned to somebody else (at the fair fourteen sit together)
  if (focus && !npc && !note) {
    const cp = Math.cos(p.pitch), fx = Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = Math.cos(p.yaw) * cp;
    let best = Infinity;
    for (let i = 0; i < W.npcs.length; i++) {
      const n = W.npcs[i]; if (s.quest && !WB.quest.present(s, n)) continue; // [quest] not here now
      const hy = n.pos.y + npcCache(n).head, dx = n.pos.x - P.x, dy = hy - P.y, dz = n.pos.z - P.z, d = dx * dx + dy * dy + dz * dz;
      const dot = dx * fx + dy * fy + dz * fz; if (d >= VB.talkR * VB.talkR || dot <= 0) continue;
      const q = s.quest ? d * WB.quest.near(s, n, dot / Math.sqrt(d || 1)) : d; // [quest] among several: the one she looks at; one with something to say, or on the thread, counts as nearer
      if (q < best) { best = q; npc = n; }
    }
    if (!npc) npc = old;
    if (!npc) {
      best = VB.noteR * VB.noteR;
      for (let i = 0; i < W.notes.length; i++) {
        const n = W.notes[i], dx = n.pos.x - P.x, dy = n.pos.y - P.y, dz = n.pos.z - P.z, d = dx * dx + dy * dy + dz * dz;
        if (d < best && dx * fx + dy * fy + dz * fz > 0) { best = d; note = n; }
      }
    }
  }
  const was = vb.tgt || vb.tgtNote;
  vb.tgt = npc; vb.tgtNote = note;
  const ft = vb.ft;
  if (focus && (npc || note)) {
    if (npc) { ft.x = npc.pos.x; ft.y = npc.pos.y + npcCache(npc).head; ft.z = npc.pos.z; } else { ft.x = note.pos.x; ft.y = note.pos.y; ft.z = note.pos.z; }
    s.focusTarget = ft;
    vb.hold = 0;
    const T0 = s.talk;
    if (npc) {
      const c = npcCache(npc);
      if (!T0 || T0.npc !== npc.id) startTalk(s, npc);
      else if (press && was && !(s.quest && WB.quest.telling(s, npc))) nextLine(s, npc); // [quest] a story is told first
      if (c.lines.length || c.done) vb.heard.add(npc.id);
      if (npc.lesson && !s.lit.has('lesson.' + npc.lesson)) vb.open.add(npc.lesson);
    } else if (!T0 || T0.note !== note.id) {
      s.talk = { npc: null, note: note.id, who: null, key: null, text: note.text, i: 0, t: 0, far: false };
      if (!s.found.has(note.id)) { s.found.add(note.id); emit(s, 'note:' + note.id); }
    }
  } else if (s.talk) {
    // focus released: the line lingers, then fades; walking away ends it
    vb.hold += dt;
    const T0 = s.talk, n = T0.npc ? W.get('npc', T0.npc) : null, o = T0.note ? W.get('note', T0.note) : null, at = n ? n.pos : o ? o.pos : null;
    const far = !at || dist2(P, at.x, at.y, at.z) > (T0.far ? VB.doneR * VB.doneR : VB.keepR * VB.keepR);
    if (far || vb.hold > VB.lineHold) { s.talk = null; vb.tgt = vb.tgtNote = null; }
  }
}
function startTalk(s, npc) {
  const c = npcCache(npc), learnt = npc.lesson && s.lit.has('lesson.' + npc.lesson);
  const i = learnt && c.done ? -1 : 0;
  s.talk = { npc: npc.id, note: null, who: npc.who, key: i < 0 ? c.done : c.lines[0] || c.done, text: null, i, t: 0, far: false };
  emit(s, c.talkEv);
  if (S.discover) S.discover(s, 'keeper', npc.who); // [ways] everyone met goes in s.seen (journal, round 6b)
  if (s.quest) WB.quest.talk(s, npc); // [quest] what the journey has to say comes first
}
function nextLine(s, npc) {
  const c = npcCache(npc), T0 = s.talk, n = c.lines.length;
  if (s.quest && WB.quest.talk(s, npc, true)) return; // [quest] something of the journey has come up since
  if (!n) return;
  if (T0.story) { T0.story = 0; T0.i = n; } // [quest] after a story the usual lines begin at the first
  T0.i = T0.i + 1 >= n ? 0 : T0.i + 1; T0.key = c.lines[T0.i]; T0.t = 0; T0.far = false;
}
const dist2 = (P, x, y, z) => { const dx = P.x - x, dy = P.y - y, dz = P.z - z; return dx * dx + dy * dy + dz * dz; };

// ------------------------------------------------------------------ lessons
function learn(s, name) {
  s.vb.open.delete(name);
  if (!flag(s, 'lesson.' + name)) return;
  emit(s, 'lesson:' + name);
  // the teacher answers (the nearest npc with this lesson, within 90 m)
  let best = null, bd = VB.doneR * VB.doneR;
  for (let i = 0; i < W.npcs.length; i++) { const n = W.npcs[i]; if (n.lesson !== name) continue; const d = dist2(s.p.pos, n.pos.x, n.pos.y, n.pos.z); if (d < bd) { bd = d; best = n; } }
  if (best) { const c = npcCache(best); if (c.done) { s.talk = { npc: best.id, note: null, who: best.who, key: c.done, text: null, i: -1, t: 0, far: true }; s.vb.hold = 0; } }
}

// ------------------------------------------------------------------ step (after flight, bells and discovery)
function step(s, input, dt) {
  const vb = s.vb, p = s.p, P = p.pos, lit = s.lit;
  // ---- 掠 lamp rows
  const far = !!(s.arts && s.arts.lampT > 0); // [arts] 折灯 out in the world: lamps light from afar
  if (p.speed >= VB.lampSpeed || far) {
    const R = far ? WB.arts.WORLD.lampR : VB.lampR, R2 = R * R, pad = R - VB.lampR;
    for (let r = 0; r < W.rows.length; r++) {
      const row = W.rows[r];
      if (lit.has(row.id)) continue;
      const c = rowCache(row);
      if (P.x < c.x0 - pad || P.x > c.x1 + pad || P.y < c.y0 - pad || P.y > c.y1 + pad || P.z < c.z0 - pad || P.z > c.z1 + pad) continue;
      let changed = false;
      for (let i = 0; i < c.n; i++) {
        if (lit.has(c.keys[i])) continue;
        const q = row.pts[i];
        if (dist2(P, q.x, q.y === undefined ? 0 : q.y, q.z) < R2) { lit.add(c.keys[i]); emit(s, 'lit:' + c.keys[i]); changed = true; }
      }
      if (changed) {
        let all = true; for (let i = 0; i < c.n; i++) if (!lit.has(c.keys[i])) { all = false; break; }
        if (all) { lit.add(row.id); emit(s, 'row:' + row.id); reward(s, row.reward); }
      }
    }
  }
  // ---- wisps: deliver by skimming past patch.to
  const wi = s.wisps;
  if (wi) {
    wi.t += dt;
    const pa = W.get('patch', wi.from);
    if (!pa || !pa.to) s.wisps = null;
    else if (p.speed >= VB.deliverSpeed && dist2(P, pa.to.x, pa.to.y, pa.to.z) < VB.deliverR * VB.deliverR) {
      s.wisps = null; flag(s, pa.id); emit(s, 'deliver:' + pa.id); reward(s, pa.reward);
    }
  }
  // ---- 径 courses: thread ring planes inside r, in order, without losing the wind
  const C = s.course, Sc = WB.score && WB.score.courseStart ? WB.score : null; if (Sc && s.courseRun) Sc.courseStep(s, dt); // [score] every ring has its beat, every path a rank
  if (C && !p.windOn) { s.course = null; s.courseRun = null; emit(s, 'course.lost:' + C.id); }
  else if (p.windOn) {
    if (C) {
      C.t += dt;
      const co = W.get('course', C.id);
      if (!co) s.course = null;
      else if (threads(co, C.i, vb, P)) {
        const cc = courseCache(co); if (Sc) Sc.courseRing(s, co, C.i, C.t); // [score]
        emit(s, cc.ev[C.i]);
        if (++C.i >= cc.n) { s.course = null; if (Sc) Sc.courseEnd(s, co); /* [score] */ const first = flag(s, co.id); emit(s, 'course:' + co.id); if (first) reward(s, co.reward); }
      }
    } else {
      for (let k = 0; k < W.courses.length; k++) {
        const co = W.courses[k];
        if (co.pts.length && threads(co, 0, vb, P)) { s.course = { id: co.id, i: 1, t: 0 }; if (Sc) Sc.courseStart(s, co); /* [score] */ emit(s, courseCache(co).ev[0]); break; }
      }
    }
  }
  // ---- lesson: wind (full wind 3 s, low ≥ 0.6 for 2 s; each once, in any order)
  if (vb.open.size && vb.open.has('wind')) {
    vb.windT = p.wind >= VB.windFull ? vb.windT + dt : 0; if (vb.windT >= VB.windSec) vb.windOk = true;
    vb.lowT = p.low >= VB.lowMin ? vb.lowT + dt : 0; if (vb.lowT >= VB.lowSec) vb.lowOk = true;
    if (vb.windOk && vb.lowOk) learn(s, 'wind');
  }
  vb.px = P.x; vb.py = P.y; vb.pz = P.z;
}
/** Did this step's move (vb.p* → P) cross ring i's plane inside its radius? */
function threads(co, i, vb, P) {
  const c = courseCache(co), q = co.pts[i], r = co.pass || co.r;   // pass: a course whose wreaths are drawn smaller than the way through them (narrow lanes)
  const nx = c.nx[i], ny = c.ny[i], nz = c.nz[i];
  const a = (vb.px - q.x) * nx + (vb.py - q.y) * ny + (vb.pz - q.z) * nz, b = (P.x - q.x) * nx + (P.y - q.y) * ny + (P.z - q.z) * nz;
  if (!(a < 0 && b >= 0)) return false;
  const t = a / (a - b), x = vb.px + (P.x - vb.px) * t - q.x, y = vb.py + (P.y - vb.py) * t - q.y, z = vb.pz + (P.z - vb.pz) * t - q.z;
  return x * x + y * y + z * z < r * r;
}

// ------------------------------------------------------------------ hooks called by the sim and the duel
/** A 风环 closed (any phase): bellflowers wake, wisps gather; lesson loop. */
function onLoop(s, loop) {
  if (s.arts) WB.arts.loopWind(s); // [arts] 顺风
  for (let i = 0; i < W.patches.length; i++) {
    const pa = W.patches[i];
    if (s.lit.has(pa.id) || !S.inLoop(loop, pa.pos.x, pa.pos.y, pa.pos.z)) continue;
    if (pa.kind === 'wisp') {
      if (s.wisps && s.wisps.from === pa.id) continue;
      s.wisps = { n: pa.n, from: pa.id, t: 0 }; emit(s, 'wisp:' + pa.n);
    } else { flag(s, pa.id); emit(s, 'patch:' + pa.id); reward(s, pa.reward); }
  }
  if (s.vb.open.has('loop')) learn(s, 'loop');
}
/** A rung bell rang again (铃波). */
function onWave(s) { if (s.vb.open.has('wave')) learn(s, 'wave'); }
/** hp 0 in a duel: wisps return to their patch, the course run ends. */
function onFall(s) { s.wisps = null; s.course = null; s.courseRun = null; }

/** Per-region tallies for the map: {bells:[a,b], rows:[c,d], patches:[e,f], courses:[g,h]}. Allocates (UI only). */
function tally(s, region) {
  const t = { bells: [0, 0], rows: [0, 0], patches: [0, 0], courses: [0, 0] };
  for (const b of W.bells) if (b.region === region) { t.bells[1]++; if (s.visited.has(b.id)) t.bells[0]++; }
  for (const r of W.rows) if (r.region === region) { t.rows[1]++; if (s.lit.has(r.id)) t.rows[0]++; }
  for (const p of W.patches) if (p.region === region) { t.patches[1]++; if (s.lit.has(p.id)) t.patches[0]++; }
  for (const c of W.courses) if (c.region === region) { t.courses[1]++; if (s.lit.has(c.id)) t.courses[0]++; }
  return t;
}

WB.verbs = { VB, init, restore, pre, step, onLoop, onWave, onFall, tally, ringNormal, npcLines: (npc) => npcCache(npc).lines, npcHead: (npc) => npcCache(npc).head };
})(typeof globalThis !== 'undefined' ? globalThis : this);
