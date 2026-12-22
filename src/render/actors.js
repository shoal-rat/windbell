/* Render slot `actors` — the people (docs/api/actors.md). Owner: cast.
   Who: the traveller at s.p, the keeper of a duel at s.boss (WB.cast id), keepers waiting at their gate while
   exploring, every W.npcs entry (and WB.actors.stage in the gallery). Motion is procedural from sim state only:
   a figure's own `motion(fig, c)` (src/render/cast/<id>.js) or the generic drivers below. The picture is a paper card
   (WB.cards: every card of the frame is one instanced draw, in the opaque pass and in shadow cascade 0) + one instanced
   draw for the contact shade and the rings on water. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view, CK = WB.charkit;
const MAXDIST = 700, TAU = Math.PI * 2, KEEPER_FEET = 1.0; // keeper sim points are body centres
const { sstep, clamp } = CK.math; // (lerp: beside guestMotion)

// ------------------------------------------------------------------ live figures
const live = new Map(); // key → entry {key, id, who, kind, ref, fig, card, seen, x, y, z, d, st}
const order = [];        // entries drawn this frame (nearest first, ≤ MAXDRAW)
const MAXDRAW = 25;
const want = [];
let quality = null, g = null;
const env = { wx: 0, wz: 0, t: 0 };
const marks = [];        // contact shadows / ripples {x,y,z,r,a,kind,age,life}
const A = { stage: null, live, order, marks, stats: { figures: 0, tris: 0, draws: 0, shadowDraws: 0 } };

function defId(who) { return CK.defs[who] ? who : 'generic'; }
function entry(key, who, kind, ref) {
  let e = live.get(key);
  if (!e || e.who !== who) {
    e = { key, id: defId(who), who, kind, ref, fig: null, seen: 0, x: 0, y: 0, z: 0, d: 0, st: {}, row: -1, seed: hash(key) };
    live.set(key, e);
  }
  e.kind = kind; e.ref = ref;
  return e;
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

// ------------------------------------------------------------------ the module
const SHADOW_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aA;   // xyz centre, w radius
layout(location=5) in vec4 aB;   // x kind (0 shade under a figure, 1 ring, 2 spot under a foot), y strength, z ring phase 0..1 (a shade: 0 standing, 1 floating), w depth of the shade over its width
layout(location=6) in vec4 aC;   // xy fall of the ground (dy per m in x and z), zw its long axis (the picture plane)
out vec2 vQ; out vec4 vB;
void main() {
  vQ = aPos.xy; vB = aB;
  vec2 o = (aC.zw * aPos.x + vec2(-aC.w, aC.z) * aPos.y * aB.w) * aA.w;
  vec3 wp = aA.xyz + vec3(o.x, dot(o, aC.xy), o.y);
  gl_Position = uPassViewProj * vec4(wp, 1.0);
}`;
const SHADOW_FS = `
#include <frame>
in vec2 vQ; in vec4 vB;
out vec4 oColor;
void main() {
  float d = length(vQ);
  if (vB.x < 0.5) {   // the shade: a soft patch where she stands, a cut-out of her hat (a torn brim) when she floats over the place
    float hov = vB.z, an = atan(vQ.y, vQ.x), rim = 1.0 - hov * (0.05 + 0.035 * sin(an * 5.0 + 0.7) + 0.02 * sin(an * 11.0));
    float a = 0.46 * smoothstep(rim, mix(0.25, rim - 0.1, hov), d) * vB.y; oColor = vec4(0.02, 0.016, 0.055, 1.0) * a;
  }
  else if (vB.x > 1.5) { float a = 0.55 * smoothstep(1.0, 0.42, d) * vB.y; oColor = vec4(0.015, 0.012, 0.045, 1.0) * a; }   // the small dark spot where a sole touches it
  else {
    float r = vB.z, w = 0.035 + 0.05 * r;
    float ring = smoothstep(w, 0.0, abs(d - r)) * (1.0 - r) * vB.y;
    oColor = vec4(uMoonColor.rgb * 0.35 * ring + vec3(0.05, 0.08, 0.1) * ring, 0.0);
  }
}`;
const QUAD = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint32Array([0, 2, 1, 0, 3, 2]), bounds: { min: [-1, -1, 0], max: [1, 1, 0] } };
let markP = null, markMesh = null, markI = null;
const FEET = 1.05;   // m from the traveller's origin down to her soles
const MARKS = 190, markData = new Float32Array(MARKS * 12);
let nMarks = 0;
const markState = { blend: 'premul', depthTest: true, depthWrite: false, cull: 'none' };
let lastFrame = null;

const mod = {
  name: 'actors', slot: 'actors',
  init(gg) {
    g = gg;
    WB.cards.init(g);
    markP = g.program('wb.actors.marks', SHADOW_VS, SHADOW_FS);
    markI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], MARKS);
    markMesh = g.mesh(QUAD, { instances: markI });
  },
  quality(q) { quality = q; },
  update(frame) {
    lastFrame = frame;
    const q = frame.q; quality = q;
    collect(frame);
    animate(frame);
    WB.cards.update(order, frame);
    marksUpdate(frame);
  },
  shadow(pass) { if (pass.cascade === 0) A.stats.shadowDraws = WB.cards.draw(pass, order) ? 1 : 0; },
  opaque(pass) { const d0 = g.counters.draws; WB.cards.draw(pass, order); A.stats.tris = WB.cards.stats.tris; A.stats.draws = g.counters.draws - d0 + (nMarks ? 1 : 0); },
  transparent() { if (nMarks) { g.state(markState); markP.use(); markMesh.draw(nMarks); } },
  dispose() { if (markMesh) markMesh.dispose(); if (markI) markI.dispose(); },
};

// ------------------------------------------------------------------ who is where
const P0 = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, wind: 0, windOn: false, low: 0, dash: 0, dashLeft: 0, inv: 0, speed: 0, hp: 5 };
/** Is this person in the world now? The journey decides (WB.quest.present): guests of the fair, a keeper gone home. Without it everybody of the map is there, the guests are not. */
function present(s, n) { const Q = WB.quest; return Q && Q.present ? Q.present(s, n) !== false : !n.quest; }
function collect(frame) {
  want.length = 0; const dtf = Math.min(0.1, Math.max(0, frame.dt || 0));
  const s = frame.sim, W = WB.world, eye = frame.eye;
  if (A.stage && A.stage.home && s && Math.hypot(s.p.pos.x - A.stage.home[0], s.p.pos.z - A.stage.home[1]) > 5) A.stage = null; // a parade ends when she is moved
  if (A.stage) {
    for (let i = 0; i < A.stage.length; i++) { const st = A.stage[i]; const e = entry('stage:' + i + ':' + st.who, st.who, st.kind || 'stage', st); place(e, st.pos.x, st.pos.y, st.pos.z, eye); want.push(e); }
  } else if (s) {
    const p = s.p;
    const tr = entry('traveller', 'traveller', 'traveller', p); place(tr, p.pos.x, p.pos.y, p.pos.z, eye); A.traveller = tr; // [feel] afterimages and brim lines read her skeleton
    const ph = frame.ui && frame.ui.photo; if (!(ph && ph.hide)) want.push(tr); // 7b: photo mode 隐去旅人 — no figure, no shadow, no lantern
    if (s.boss && (s.phase === 'fight' || s.phase === 'win')) {
      const who = (WB.cast.get(s.boss.id) ? s.boss.id : (s.gate && s.gate.boss)) || 'xianyue';
      const e = entry('keeper:' + (s.gate ? s.gate.id : who), who, 'keeper', s.boss); place(e, s.boss.pos.x, s.boss.pos.y - KEEPER_FEET, s.boss.pos.z, eye); want.push(e);
      const D = s.duel;   // [fxduel] 6c: a likeness (clone body) is her figure, never a ball — the same figure, no tell of its own
      if (D && D.bodies && s.phase === 'fight') for (let k = 0; k < D.nb; k++) {
        const q = D.bodies[k]; if (!q.on || !q.clone) continue;
        const c = entry('clone:' + k + ':' + who, who, 'keeper', s.boss); place(c, q.x, q.y - KEEPER_FEET, q.z, eye); want.push(c);
      }
    } else if (s.phase === 'explore') {
      for (const gt of W.gates) {
        if (!gt.spawn || !gt.boss) continue;
        const e = entry('keeper:' + gt.id, gt.boss, 'keeper', gt); place(e, gt.spawn.x, gt.spawn.y - KEEPER_FEET, gt.spawn.z, eye);
        if (e.d < MAXDIST) want.push(e);
      }
    }
    for (const n of W.npcs || []) {
      const here = present(s, n); let e = live.get('npc:' + n.id); if (!here && !(e && e.open > 0)) continue;
      const nd = Math.hypot(n.pos.x - eye[0], n.pos.y - eye[1], n.pos.z - eye[2]); if (nd >= MAXDIST) continue;
      const old = !!e; e = entry('npc:' + n.id, n.who, 'npc', n); if (e.open === undefined) e.open = here && (!old || nd > 60) ? 1 : 0;
      e.open = Math.max(0, Math.min(1, e.open + (here ? 1 : -1) * dtf / 0.35)); if (e.open <= 0 && !here) continue; // comes and goes like a page of a pop-up book
      place(e, n.pos.x, n.pos.y, n.pos.z, eye); want.push(e);
    }
  }
  // nearest first; a figure needs no build: its drawing is ready at once
  want.sort((a, b) => a.d - b.d);
  order.length = 0;
  for (const e of want) {
    if (order.length >= MAXDRAW) break; // one place each in the atlas of cards
    const t = CK.get(e.id, e.who);
    if (!e.fig || e.fig.type !== t) { e.fig = CK.instance(t); e.card = null; }
    if (e.kind === 'traveller') { const id = e.ref.wear || (s && s.quest && s.quest.wear) || 'own'; if (e.fig.wear !== id) dress(id, e.fig); }
    order.push(e);
  }
  A.stats.figures = order.length;
  // forget figures not seen for a while
  const now = frame.time;
  for (let i = 0; i < want.length; i++) want[i].seen = now;
  if ((frame.index & 127) === 0) for (const [k, e] of live) if (now - e.seen > 20) live.delete(k);
}
const lift = (x, z, y) => (WB.ground || WB.fold).lift(x, z, y); // [cast] 8r the sheet as it is drawn (cast/ground.js)
/** Where a figure is drawn: the exact place of the rules, lifted onto the folded sheet it stands on (lift; the traveller's origin is her middle). */
function place(e, x, y, z, eye) {
  const up = lift(x, z, y - (e.kind === 'traveller' ? FEET : 0)), far = Math.abs(x - (e.lx || 0)) + Math.abs(z - (e.lz || 0)) > 6;
  e.lf = e.lf === undefined || far ? up : e.lf + (up - e.lf) * Math.min(1, 16 * Math.min(0.1, (lastFrame && lastFrame.dt) || 0.016)); e.lx = x; e.lz = z;
  e.x = x; e.y = y + e.lf; e.z = z; e.d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
}

// ------------------------------------------------------------------ motion
const C = { dt: 0, t: 0, s: null, frame: null, ev: null, p: null, e: null, fig: null, focus: false, talk: false, near: 0, tp: { x: 0, y: 0, z: 0 }, low: false,
  light: null, ripple: null, rel: { yaw: 0, pitch: 0, dist: 0 } };
function animate(frame) {
  const dt = Math.min(0.1, Math.max(0, frame.dt || 0)), s = frame.sim;
  env.t = frame.time; const en = frame.env || {};
  const ws = (en.windStrength === undefined ? 0.4 : en.windStrength) * 3.5;
  env.wx = (en.windDir ? en.windDir[0] : 0.7) * ws; env.wz = (en.windDir ? en.windDir[1] : 0.7) * ws;
  C.dt = dt; C.t = frame.time; C.s = s; C.frame = frame; C.ev = frame.events || [];
  C.focus = !!(frame.ui && frame.ui.focus); C.low = quality && quality.name === 'low';
  const tp = A.stage ? A.stage.target : s ? s.p.pos : null;
  if (tp) { C.tp.x = tp.x; C.tp.y = tp.y; C.tp.z = tp.z; }
  for (const e of order) {
    const f = e.fig, spec = f.type.spec;
    C.e = e; C.fig = f; C.p = e.kind === 'traveller' ? (e.ref.p || e.ref) : (e.ref && e.ref.p) || P0;
    C.talk = !!(s && s.talk && e.kind === 'npc' && s.talk.npc === e.ref.id);
    const dx = C.tp.x - e.x, dy = C.tp.y - e.y, dz = C.tp.z - e.z;
    C.rel.dist = e.kind === 'traveller' ? 999 : Math.hypot(dx, dy, dz); C.rel.yaw = Math.atan2(dx, dz); C.rel.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    f.springs = !C.low || e.kind === 'traveller';
    if (e.kind === 'npc' || e.kind === 'stage') f.springs = f.springs && e.d < 60;
    blink(f, e, dt);
    f.flash = Math.max(0, f.flash - dt * 4);
    const FE = e.kind === 'traveller' ? WB.feel : null; // [feel] hit-stop holds her pose (≤ 80 ms); speed adds lean, cloth snap, hat tilt
    if (FE && FE.hold > 0) continue;
    if (e.kind === 'keeper') f.glow = 1; // 7b: perform() multiplies her glow each frame (hp, beat)
    if (e.kind === 'npc' && guest(e.ref)) guestMotion(f, C, e.st, e);
    else if (spec.motion) spec.motion(f, C, e.st, e);
    else if (e.kind === 'keeper') keeperMotion(f, C, e.st, e);
    else npcMotion(f, C, e.st, e);
    if (e.kind === 'keeper') perform(f, C, e.st, e);
    if (FE && FE.figure) FE.figure(f, C);
    CK.pose(f, dt, env);
  }
}
function blink(f, e, dt) {
  f.blinkT -= dt;
  if (f.blink > 0) { f.blink -= dt; if (f.blink <= 0) f.blinkT = 1.8 + 3.5 * frac(e.seed * 97 + f.blinkT * 13.7); }
  else if (f.blinkT <= 0) f.blink = 0.12;
}
const frac = (x) => x - Math.floor(x);
/** Signed angle difference a − b in (−π, π]. */
function angDiff(a, b) { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

/** Head first, then the body: look toward the traveller when within `range`. Returns the body yaw offset used. */
function lookAt(f, c, st, baseYaw, range, bodyFollow) {
  const near = c.rel.dist < range;
  st.near = (st.near || 0) + ((near ? 1 : 0) - (st.near || 0)) * (1 - Math.exp(-2.5 * c.dt));
  const rel = angDiff(c.rel.yaw, baseYaw + (st.body || 0));
  const want = near ? rel : 0;
  const head = clamp(want, -1.0, 1.0);
  // body follows what the head cannot reach, slowly
  const bodyWant = near ? clamp(angDiff(c.rel.yaw, baseYaw), -bodyFollow, bodyFollow) : 0;
  st.body = (st.body || 0) + (bodyWant - (st.body || 0)) * (1 - Math.exp(-0.9 * c.dt));
  CK.aim(f, 'head', clamp(-c.rel.pitch * 0.6, -0.4, 0.35) * st.near + (st.nod || 0), head * 0.7 * st.near, 0, 7);
  CK.aim(f, 'neck', 0, head * 0.3 * st.near, 0, 6);
  f.lookT[0] = clamp(head * 1.4, -1, 1) * st.near; f.lookT[1] = clamp(c.rel.pitch * 1.5, -1, 1) * st.near;
  f.look[0] += (f.lookT[0] - f.look[0]) * (1 - Math.exp(-14 * c.dt)); f.look[1] += (f.lookT[1] - f.look[1]) * (1 - Math.exp(-14 * c.dt));
  return st.body;
}
/** Generic people: stand / sit / float / kneel, breathing, look-at within 20 m, a talking hand while spoken to. */
function npcMotion(f, c, st, e) {
  const n = e.ref || {}, pose = n.pose || 'stand', t = c.t + e.seed * 10;
  const baseYaw = n.yaw || 0;
  const body = lookAt(f, c, st, baseYaw, 20, 1.2);
  const br = Math.sin(t * 1.4) * 0.025;
  CK.aim(f, 'chest', br, body * 0.4, 0); CK.aim(f, 'spine', br * 0.5, body * 0.3, 0);
  standArms(f, t, c.talk);
  let y = e.y, sit = f.type.sk.sit;
  if (pose === 'float') { y += 0.15 + Math.sin(t * 1.1) * 0.08; floatLegs(f, t); }
  else if (pose === 'sit' && !sit) { CK.aim(f, 'thighR', -1.45, 0.12, 0); CK.aim(f, 'thighL', -1.45, -0.12, 0); CK.aim(f, 'shinR', 1.45, 0, 0); CK.aim(f, 'shinL', 1.45, 0, 0); y -= f.type.sk.hipY - 0.45 * f.type.sk.h * 0.5; }
  else if (pose === 'kneel' && !sit) { CK.aim(f, 'thighR', -1.4, 0.1, 0); CK.aim(f, 'thighL', -1.4, -0.1, 0); CK.aim(f, 'shinR', 2.9, 0, 0); CK.aim(f, 'shinL', 2.9, 0, 0); y -= f.type.sk.hipY - f.type.sk.J[12 * 3 + 1] * 0.5 - 0.06; }
  else if (!sit) { CK.aim(f, 'thighR', 0, 0, 0.02); CK.aim(f, 'thighL', 0, 0, -0.02); CK.aim(f, 'shinR', 0.02, 0, 0); CK.aim(f, 'shinL', 0.02, 0, 0); }
  CK.setRoot(f, e.x, y + rootLift(f), e.z, baseYaw + body * 0.6, 0, 0);
  f.expr = c.talk ? talkMouth(c, st) : n.expr !== undefined ? n.expr : 0;
  contact(e, e.x, e.y, e.z, f.type.sk.h);
}
/** [cast] The traveller passing close and fast (≥ 18 m/s within 7 m): an impulse st.sk 1 → 0 (≈ 0.6 s) and the side
    she passed on (st.skS ±1). The gallery stage never skims. */
function skim(c, st, e) {
  st.sk = Math.max(0, (st.sk || 0) - c.dt * 1.6);
  const p = c.s && c.s.p;
  if (!p || !p.vel || e.kind === 'stage' || !(c.rel.dist < 7) || st.sk > 0.3) return st.sk;
  const vx = p.vel.x, vz = p.vel.z, v = Math.hypot(vx, p.vel.y, vz);
  if (v < 18) return st.sk;
  st.sk = Math.min(1, 0.3 + v / 40);
  st.skS = vx * (c.tp.z - e.z) - vz * (c.tp.x - e.x) > 0 ? 1 : -1;
  st.skX = vx / v; st.skZ = vz / v;
  return st.sk;
}
/** [cast] The common body of a person (stand · sit · float · kneel, keepers float and face the traveller): legs by pose,
    root, breathing, head-then-body look-at, the skim sway and cloth snap, the talk blend st.tk, contact. Returns st with
    st.pose, st.t (seeded time), st.wob (skim sway −1..1), st.face (body yaw). The figure then sets arms and props.
    o: {pose, yaw, range (look-at m), follow (body share), dy, expr, still (no breathing sway)} */
function base(f, c, st, e, o) {
  o = o || {};
  const n = e.ref || {}, dt = c.dt, t = c.t + e.seed * 10, keeper = e.kind === 'keeper', SK = f.type.sk;
  const pose = o.pose || (keeper ? 'float' : n.pose) || 'stand';
  let yaw0 = n.yaw || 0;
  if (keeper) { st.kyaw = st.kyaw === undefined ? c.rel.yaw : st.kyaw + angDiff(c.rel.yaw, st.kyaw) * (1 - Math.exp(-2 * dt)); yaw0 = st.kyaw; }
  if (o.yaw !== undefined) yaw0 = o.yaw;
  const body = lookAt(f, c, st, yaw0, o.range || 20, o.follow === undefined ? 0.8 : o.follow);
  const sk = skim(c, st, e), wob = sk * sk * Math.sin((1 - sk) * 9) * (st.skS || 1);
  st.tk = (st.tk || 0) + ((c.talk ? 1 : 0) - (st.tk || 0)) * (1 - Math.exp(-3 * dt));
  let y = e.y;
  if (pose === 'float') { y += 0.15 + Math.sin(t * 1.1) * 0.08; floatLegs(f, t); }
  else if (pose === 'sit' && !SK.sit) { CK.aim(f, 'thighR', -1.45, 0.12, 0); CK.aim(f, 'thighL', -1.45, -0.12, 0); CK.aim(f, 'shinR', 1.45, 0, 0); CK.aim(f, 'shinL', 1.45, 0, 0); CK.aim(f, 'footR', -0.1, 0, 0); CK.aim(f, 'footL', -0.1, 0, 0); y -= SK.hipY - 0.45 * SK.h * 0.5; }
  else if (pose === 'kneel' && !SK.sit) { CK.aim(f, 'thighR', -1.4, 0.1, 0); CK.aim(f, 'thighL', -1.4, -0.1, 0); CK.aim(f, 'shinR', 2.9, 0, 0); CK.aim(f, 'shinL', 2.9, 0, 0); CK.aim(f, 'footR', 0.9, 0, 0); CK.aim(f, 'footL', 0.9, 0, 0); y -= SK.hipY - SK.J[12 * 3 + 1] * 0.5 - 0.06; }
  else if (!SK.sit) { const w = o.still ? 0 : Math.sin(t * 0.21) * 0.5 + 0.5; CK.aim(f, 'thighR', -0.02 * w, 0, 0.03 - 0.03 * w); CK.aim(f, 'thighL', -0.02 * (1 - w), 0, -0.03 + 0.03 * (1 - w)); CK.aim(f, 'shinR', 0.04 * w, 0, 0); CK.aim(f, 'shinL', 0.04 * (1 - w), 0, 0); CK.aim(f, 'hips', 0, 0, (w - 0.5) * 0.05); }
  st.face = yaw0 + body * 0.6;
  CK.setRoot(f, e.x, y + rootLift(f) + (o.dy || 0), e.z, st.face + 0.12 * wob, 0, 0.16 * wob);
  const br = Math.sin(t * 1.3) * 0.022;
  CK.aim(f, 'chest', br, body * 0.4, -0.08 * wob); CK.aim(f, 'spine', br * 0.5, body * 0.3, -0.1 * wob);
  // cloth snaps after a fast pass, along the line she flew
  const p = c.s && c.s.p;
  f.air[0] = (st.skX || 0) * 14 * sk; f.air[1] = 2 * sk; f.air[2] = (st.skZ || 0) * 14 * sk;
  f.expr = c.talk ? talkMouth(c, st) : o.expr !== undefined ? o.expr : n.expr !== undefined ? n.expr : 0;
  contact(e, e.x, e.y, e.z, SK.h);
  st.pose = pose; st.t = t; st.wob = wob; st.body = body;
  return st;
}
const guest = (n) => !!(n && n.quest && n.cup !== undefined && n.pose !== 'stand'), CUP_R = { shangui: 1, xiang: 1, liezi: 1, luoshen: 1 }, lerp = (a, b, t) => a + (b - a) * t;
/** A guest at the fair: seated on a stool, a cup in the hand that carries nothing; drinks now and then, looks at the neighbours, turns to the traveller, beats time when there is music. */
function guestMotion(f, c, st, e) {
  const n = e.ref, SK = f.type.sk, t = c.t + e.seed * 37;
  if (SK.custom) { // 精卫 perches on her stool, wings folded, and looks about
    const y = e.y + 0.33, near = c.rel.dist < 9, jerk = Math.floor(t * 1.3) % 3 - 1, face = (n.yaw || 0) + (near ? clamp(angDiff(c.rel.yaw, n.yaw || 0), -0.9, 0.9) : 0); st.face = st.face === undefined ? face : st.face + angDiff(face, st.face) * (1 - Math.exp(-3 * c.dt));
    CK.setRoot(f, e.x, y + rootLift(f), e.z, st.face, 0.04, 0); for (const s of [1, -1]) { const R = s > 0 ? 'R' : 'L'; CK.aim(f, 'uarm' + R, 0, s * 1.2, -s * 0.55); CK.aim(f, 'farm' + R, 0, -s * 2.5, 0); CK.aim(f, 'hand' + R, 0, s * 2.3, 0); }
    CK.aim(f, 'neck', 0, 0.25 * jerk, 0, 20); CK.aim(f, 'head', 0.05 * Math.sin(t * 2), 0, 0.2 * jerk, 20); f.expr = CK.EXPR.smile; contact(e, e.x, e.y, e.z, 0.5); return;
  }
  const sip = t % 11 > 6.6 && t % 11 < 8.8; base(f, c, st, e, { range: 7, follow: 0.7, expr: sip ? CK.EXPR.serene : Math.sin(t * 0.31) > 0.75 ? CK.EXPR.smile : CK.EXPR.neutral }); f.seat = n.pose === 'sit' && !SK.sit ? 1 : 0; f.floorY = e.y - 0.02;
  const T = t % 11, up = sstep(6, 7, T) * (1 - sstep(8.4, 9.3, T)), R = CUP_R[e.who] ? 'R' : 'L', O = R === 'R' ? 'L' : 'R', g0 = R === 'R' ? 1 : -1, B = c.s && c.s.beat && c.s.beat.on ? c.s.beat.pulse || 0 : 0;
  CK.aim(f, 'uarm' + R, lerp(-0.5, -0.95, up), 0, g0 * 0.16, 4); CK.aim(f, 'farm' + R, lerp(-1.2, -1.95, up), -g0 * 0.3, 0, 4); CK.aim(f, 'hand' + R, lerp(-0.1, -0.5, up), 0, 0, 4);
  CK.aim(f, 'uarm' + O, c.talk ? -0.6 + 0.08 * Math.sin(t * 2.2) : -0.42, 0, -g0 * 0.14, 4); CK.aim(f, 'farm' + O, c.talk ? -0.9 + 0.12 * Math.sin(t * 3.1) : -0.62 - 0.16 * B, 0, 0, 5);
  if (st.near < 0.4) CK.aim(f, 'head', 0.04 - 0.22 * up, 0.55 * Math.sin(t * 0.23) * (1 - up), 0.05 * Math.sin(t * 0.9), 3); f.cup = n.cup ? R : '';
}
/** Root (bind hips) height above the feet: bind joints are measured from the soles. */
function rootLift(f) { return f.type.sk.J[1]; }
function standArms(f, t, talking) {
  const sw = Math.sin(t * 0.9) * 0.03;
  CK.aim(f, 'uarmR', 0.04 + sw, 0, 0.05); CK.aim(f, 'uarmL', 0.04 - sw, 0, -0.05);
  CK.aim(f, 'farmR', -0.25, 0, 0); CK.aim(f, 'farmL', -0.25, 0, 0);
  if (talking) { // the right hand opens toward the listener
    CK.aim(f, 'uarmR', -0.55 + Math.sin(t * 2.2) * 0.08, 0, 0.25, 5); CK.aim(f, 'farmR', -0.9 + Math.sin(t * 3.1) * 0.12, 0.3, 0, 5); CK.aim(f, 'handR', -0.2, 0, -0.4, 5);
  } else CK.aim(f, 'handR', 0, 0, 0);
}
function floatLegs(f, t) {
  const k = Math.sin(t * 0.8) * 0.05;
  CK.aim(f, 'thighR', -0.18 + k, 0, 0.03); CK.aim(f, 'thighL', -0.08 - k, 0, -0.03);
  CK.aim(f, 'shinR', 0.5, 0, 0); CK.aim(f, 'shinL', 0.32, 0, 0);
  CK.aim(f, 'footR', 0.55, 0, 0); CK.aim(f, 'footL', 0.5, 0, 0);
}
/** While a line is being spoken, the mouth moves for a moment (smile ↔ small open), then rests on a smile. */
function talkMouth(c, st) {
  const k = c.s && c.s.talk ? (c.s.talk.key || '') + c.s.talk.i : '';
  if (k !== st.lineKey) { st.lineKey = k; st.lineT = 0; }
  st.lineT = (st.lineT || 0) + c.dt;
  if (st.lineT < 1.3) return Math.floor(st.lineT * 7) % 2 ? CK.EXPR.wonder : CK.EXPR.smile;
  return CK.EXPR.smile;
}
/** Generic keeper: floats, faces the traveller, flinches on hits, strains while bound, bows when the duel is won. */
function keeperMotion(f, c, st, e) {
  const s = c.s, b = s && s.boss, t = c.t;
  const yaw = c.rel.yaw;
  st.yaw = st.yaw === undefined ? yaw : st.yaw + angDiff(yaw, st.yaw) * (1 - Math.exp(-3 * c.dt));
  lookAt(f, c, st, st.yaw, 200, 0.3);
  floatLegs(f, t); standArms(f, t, false);
  const bound = b && b.bound > 0, won = s && s.phase === 'win';
  CK.aim(f, 'spine', won ? 0.6 : bound ? -0.3 : 0, 0, 0); CK.aim(f, 'chest', won ? 0.25 : 0, 0, 0);
  if (b && b.hit > 0) f.flash = Math.max(f.flash, 0.5);
  f.expr = bound ? CK.EXPR.strain : won ? CK.EXPR.serene : CK.EXPR.neutral;
  CK.setRoot(f, e.x, e.y + Math.sin(t * 1.3) * 0.3, e.z, st.yaw, 0, 0);
}

// ------------------------------------------------------------------ 7b: a keeper PERFORMS
/* In a duel she is the music's body. Read from the duel (never written): the performer's planned waves (s.duel.pf.waves:
   kind, shape, n, launch, at), the beat, her hp, the encore ribbon (s.duel.enc: yaw, bank), events. Every wave has its
   gesture timed BACKWARD from its launch: the wind-up opens ≤ 2 beats before (the telegraph a watching player reads),
   the release lands on the beat the wave leaves her hand. Classes: heavy (wound up, then thrown) · volley (a sweep across
   the fan) · string (fingers running) · sustain (a held note of the whole body) · peak (stillness, then one full figure).
   Each keeper with her own tool (STYLE). Between phrases she keeps the pulse. Answers: a strike that lands bends her
   (≤ 0.25 s) and her halo dims a step with her hp; a broken movement staggers her, then she flies the ribbon (banks with
   it, looks back on each gathered note, lifts on encore.full); the traveller's fall → she bows; `lull` → she waits, looks up.
   Duel scale: she grows to SCALE (the halo with her). No allocation: st holds plain numbers. */
const SCALE = { jingwei: 3.4 }, SCALE0 = 2.1;
// tool poses: [bone, x, y, z] for the wind-up (W) and the release (R)
const STYLE = {
  xianyue: { W: [['uarmR', 0.7, 0, 0.35], ['farmR', -0.6, 0, 0], ['spine', 0.1, 0.35, 0], ['chest', 0.05, 0.3, 0]], R: [['uarmR', -2.4, 0, 0.3], ['farmR', -0.05, 0, 0], ['spine', -0.15, -0.2, 0], ['chest', -0.1, -0.2, 0]], arm: 'R' }, // the lantern drawn low behind her, then flung up on the beat
  fengbo: { W: [['uarmR', -1.3, 0.6, -0.5], ['farmR', -1.2, 0, 0], ['chest', 0, 0.5, 0]], R: [['uarmR', -1.2, -0.3, 1.3], ['farmR', -0.2, 0, 0], ['chest', 0, -0.45, 0]], arm: 'R' },
  shangui: { W: [['uarmL', -2.4, 0, -0.6], ['farmL', -0.6, 0, 0], ['spine', -0.15, 0, 0]], R: [['uarmL', -0.9, 0, -0.3], ['farmL', -0.1, 0, 0], ['spine', 0.25, 0, 0]], arm: 'L' },
  tiye: { W: [['uarmR', -2.5, 0, 0.6], ['farmR', -0.9, 0, 0], ['handR', 0.5, 0, 0]], R: [['uarmR', -0.8, 0, -0.2], ['farmR', -0.4, 0, 0], ['handR', -0.4, 0, 0], ['chest', 0.15, 0.2, 0]], arm: 'R' },
  zhinu: { W: [['uarmR', -0.5, 0.4, 0.6], ['farmR', -1.6, 0, 0], ['chest', 0, 0.45, 0]], R: [['uarmR', -1.4, -0.5, -0.4], ['farmR', -0.1, 0, 0], ['chest', 0, -0.4, 0]], arm: 'R' },
  huxian: { W: [['uarmR', 0.6, 0, 0.4], ['farmR', -1.0, 0, 0], ['chest', 0, 0.3, 0]], R: [['uarmR', -1.7, 0, 0.2], ['farmR', -0.1, 0, 0], ['handR', -0.4, 0, 0], ['chest', 0, -0.2, 0]], arm: 'R' },
  houyi: { W: [['uarmL', -1.55, 0, -0.1], ['farmL', 0, 0, 0], ['uarmR', -1.5, 0, 0.3], ['farmR', -2.3, 0, 0], ['chest', 0, 0.5, 0]], R: [['uarmL', -1.55, 0, -0.1], ['uarmR', -1.3, 0, 0.9], ['farmR', -0.5, 0, 0], ['chest', 0, 0.5, 0]], arm: 'R' },
  qingnu: { W: [['uarmR', -0.3, 0, 0.1], ['farmR', -1.8, 0, 0], ['uarmL', -0.3, 0, -0.1], ['farmL', -1.8, 0, 0], ['spine', 0.15, 0, 0]], R: [['uarmR', -1.8, 0, 1.3], ['farmR', -0.1, 0, 0], ['uarmL', -1.8, 0, -1.3], ['farmL', -0.1, 0, 0], ['spine', -0.15, 0, 0], ['chest', -0.15, 0, 0]], arm: 'R' },
  change: null, jingwei: null,
};
STYLE.change = STYLE.qingnu;
const HOLD = [['uarmR', -1.0, 0, 1.25], ['uarmL', -1.0, 0, -1.25], ['farmR', -0.15, 0, 0], ['farmL', -0.15, 0, 0], ['head', -0.22, 0, 0], ['spine', -0.08, 0, 0]];
const OVER = [['uarmR', -2.9, 0, 0.3], ['uarmL', -2.9, 0, -0.3], ['farmR', -0.1, 0, 0], ['farmL', -0.1, 0, 0], ['head', -0.3, 0, 0], ['spine', -0.12, 0, 0]];
const GATHER = [['uarmR', -0.25, 0, 0.12], ['uarmL', -0.25, 0, -0.12], ['farmR', -1.9, 0, 0], ['farmL', -1.9, 0, 0], ['head', 0.15, 0, 0], ['spine', 0.12, 0, 0]];
const FLY = [['uarmR', 0.45, 0, 0.55], ['uarmL', 0.45, 0, -0.55], ['farmR', -0.2, 0, 0], ['farmL', -0.2, 0, 0], ['thighR', -0.15, 0, 0.05], ['thighL', 0.1, 0, -0.05]];
const TIMERS = ['peak', 'stag', 'bow', 'lull', 'bend', 'lb'];
const CL = { none: 0, heavy: 1, volley: 2, string: 3, sustain: 4 };
/** Blend bone targets toward a pose (list of [bone, x, y, z]) by w; the joint springs carry it at `rate`. */
function mixPose(f, list, w, rate) {
  if (!(w > 0.001)) return;
  const T = f.type.nameIdx, E = f.E;
  for (let i = 0; i < list.length; i++) {
    const q = list[i], b = T[q[0]]; if (b === undefined) continue;
    const o = b * 3; E[o] += (q[1] - E[o]) * w; E[o + 1] += (q[2] - E[o + 1]) * w; E[o + 2] += (q[3] - E[o + 2]) * w;
    if (rate) f.rate[b] = rate;
  }
}
function addAim(f, name, x, y, z) { const b = f.type.nameIdx[name]; if (b === undefined) return; f.E[b * 3] += x; f.E[b * 3 + 1] += y; f.E[b * 3 + 2] += z; }
function waveClass(w) {
  if (w.shape === 'announce') return CL.none;
  if (WB.bullets && WB.bullets.isHeavy(w.kind)) return CL.heavy;
  if (w.shape === 'curtain') return CL.sustain;
  if (w.n >= 8 && (w.shape === 'fan' || w.shape === 'cone' || w.shape === 'ring' || w.shape === 'sphere')) return CL.volley;
  return CL.string;
}
function perform(f, c, st, e) {
  const s = c.s, dt = c.dt, who = e.who, fight = !!(s && s.phase === 'fight' && e.kind === 'keeper' && e.ref === s.boss);
  const D = fight ? s.duel : null, B = s && s.beat, len = B && B.len > 0 ? B.len : 0.5, t = B ? B.t : 0;
  // presence: scale and halo open over ≈ 0.7 s when the duel starts, fold back after it
  const pt = fight || (s && s.phase === 'win' && e.ref === s.boss) ? 1 : 0;
  st.pres = s && s.frozen ? pt : (st.pres || 0) + (pt - (st.pres || 0)) * (1 - Math.exp(-2.2 * dt)); // a frozen page (tour, photo) shows the state itself
  const pres = st.pres, ps = pres * pres * (3 - 2 * pres);
  f.scale = 1 + ((SCALE[who] || SCALE0) - 1) * ps;
  const hb = f.type.nameIdx.halo;
  if (A.performOff) { f.scale = 1; if (hb !== undefined) f.bscale[hb - CK.NBODY] = 0.001; return; } // dev: cost.mjs --toggle
  if (hb !== undefined) f.bscale[hb - CK.NBODY] = Math.max(0.001, ps);
  f.bow = 0; f.sq = 1; f.spin = 0; if (st.blowK > 0) { // [duelview] 8s a blow that lands bends the sheet she is cut from round its middle; it springs back in 0.6 s
    st.blowT += dt; const FP = WB.fxPaper, u = FP && typeof FP.hold === 'number' ? FP.hold * 0.75 : st.blowT /* (dev: `hold` lets it stand for a picture) */, w = st.blowK * Math.exp(-u * 6.5) * Math.cos(u * 19); if (u > 0.75) st.blowK = 0; else { f.bow = st.blowS * 0.42 * w; f.sq = 1 - 0.16 * Math.abs(w); f.sqY = 0.8; f.spin = st.blowS * -0.12 * w; } }
  if (pres < 0.002) { f.scale = 1; return; }
  // events
  const b = s.boss;
  for (let i = 0; i < c.ev.length; i++) {
    const ev = c.ev[i];
    if (ev === 'peak') st.peak = 2 * len;
    else if (ev === 'song.end:break' || ev === 'song.end:harmony') st.stag = 1.4;
    else if (ev === 'fall') st.bow = 3;
    else if (ev === 'lull') st.lull = 3.5;
    else if (ev === 'encore.full') st.lift = 1;
    else if (ev === 'enc:miao' || ev === 'enc:zhun') st.lb = 0.7;
  }
  const hitNow = b && b.hit > 0;
  if (hitNow && !st.hitWas) { st.bend = 0.25; st.bendS = (st.bendS || 1) * -1; }
  st.hitWas = hitNow;
  const pk0 = st.peak || 0;
  for (let i = 0; i < TIMERS.length; i++) { const k = TIMERS[i]; if (st[k] > 0) st[k] = Math.max(0, st[k] - dt); }
  if (pk0 > 0 && !(st.peak > 0)) { st.rel = 0; st.rc = CL.none; st.rcPeak = true; } // the stillness ends: the full figure
  if (st.lift > 0) st.lift = Math.max(0, st.lift - dt * 0.8);
  // the performer's next waves: the release falls on a wave's launch; the wind-up opens ≤ 2 beats before it
  let nl = 1e9, nc = CL.none;
  const pf = D && D.pf, enc = D && D.enc && D.enc.on ? D.enc : null;
  if (pf && !enc) for (let i = 0; i < pf.waves.length; i++) {
    const w = pf.waves[i]; if (!w.on || w.launch < t) continue;
    const cl = waveClass(w); if (cl === CL.none) continue;
    const pri = w.launch - (cl === CL.heavy ? 2 * len : cl === CL.volley ? len : 0); // a heavy wave a beat off still wins the wind-up
    if (pri < nl - (nc === CL.heavy ? 2 * len : nc === CL.volley ? len : 0)) { nl = w.launch; nc = cl; }
  }
  st.nl = nl; st.nc = nc;
  // the release: read from the youngest bullets she has thrown (their age is the time since it left her hand) — exact in a
  // frozen picture too; a heavy one, a crowd born together (volley) or a few light ones (string)
  if (!st.rcPeak) {
    let a0 = 9, hv = 0, nn = 0;
    const E = s.enemy;
    if (fight && E) {
      for (let i = 0; i < E.length; i++) { const q = E[i]; if (q.age < a0) a0 = q.age; }
      if (a0 < 2) for (let i = 0; i < E.length; i++) { const q = E[i]; if (q.age < a0 + 0.03) { nn++; if (q.w > 0) hv = 1; } }
    }
    st.rel = a0; st.rc = a0 >= 2 ? CL.none : hv ? CL.heavy : nn >= 8 ? CL.volley : CL.string;
  } else st.rel = (st.rel || 0) + dt;
  const style = STYLE[who];
  const rate = 16;
  // wind-up toward the next heavy / volley (the string and the sustain need none)
  const lead = nl - t, wu = nc === CL.heavy || nc === CL.volley ? 1 - Math.min(1, Math.max(0, lead / (2 * len))) : 0;
  const relW = st.rel < 0.12 ? 1 : Math.max(0, 1 - (st.rel - 0.12) / (st.rc === CL.heavy ? 0.6 : 0.4));
  if (style && !enc) {
    if (st.peak > 0) mixPose(f, GATHER, Math.min(1, (2 * len - st.peak) / len + 0.3), 6); // stillness before the full figure
    else if (st.rcPeak) { if (st.rel < 1.5 * len) mixPose(f, OVER, Math.min(1, (1.5 * len - st.rel) / (0.5 * len)), 14); else st.rcPeak = false; }
    if (wu > 0) mixPose(f, style.W, wu * wu * (3 - 2 * wu), 9);
    if (relW > 0 && st.rc === CL.heavy) mixPose(f, style.R, relW, 24);
    if (relW > 0 && st.rc === CL.volley) { mixPose(f, style.R, relW * 0.85, 22); addAim(f, 'chest', 0, (Math.min(1, st.rel / 0.35) - 0.5) * 1.2 * relW, 0); }
    if (relW > 0 && st.rc === CL.string) { const a = 'farm' + style.arm; addAim(f, a, 0.22 * Math.sin(st.rel / len * Math.PI * 8) * relW, 0, 0); addAim(f, 'hand' + style.arm, 0.35 * Math.sin(st.rel / len * Math.PI * 8 + 1) * relW, 0, 0); }
    if (relW > 0 && st.rc === CL.sustain) mixPose(f, HOLD, relW, 6);
    if (nc === CL.sustain && lead < len) mixPose(f, HOLD, 1 - lead / len, 6);
  }
  // the pulse between phrases: a sway on the beat, a heel on the downbeat (her root dips)
  const pulse = B && B.on ? B.pulse || 0 : 0, down = B && B.on ? B.down || 0 : 0, quiet = wu < 0.1 && relW < 0.1 && !(st.peak > 0);
  if (quiet && fight) { addAim(f, 'chest', 0, 0, 0.06 * Math.sin(t / len * Math.PI)); addAim(f, 'head', 0.05 * pulse, 0, 0); f.rootP[1] -= 0.06 * down; }
  // answers
  if (st.bend > 0) { const k = Math.sin(st.bend / 0.25 * Math.PI); addAim(f, 'spine', -0.45 * k, 0, 0.2 * k * st.bendS); addAim(f, 'chest', -0.3 * k, 0, 0); addAim(f, 'head', -0.25 * k, 0, 0); }
  if (st.stag > 0) { const u = 1 - st.stag / 1.4, k = Math.sin(u * Math.PI); addAim(f, 'spine', 0.5 * k, 0, 0.35 * Math.sin(u * 14) * k); addAim(f, 'uarmR', -0.8 * k, 0, 0.9 * k); addAim(f, 'uarmL', -0.6 * k, 0, -1.0 * k); }
  if (st.bow > 0) { const k = Math.min(1, st.bow, 3 - st.bow); mixPose(f, GATHER, k * 0.6, 5); addAim(f, 'spine', 0.55 * k, 0, 0); addAim(f, 'head', 0.4 * k, 0, 0); }
  if (st.lull > 0) { const k = Math.min(1, st.lull, 3.5 - st.lull); addAim(f, 'head', -0.5 * k, 0.3 * Math.sin(c.t * 0.7) * k, 0); addAim(f, 'chest', -0.1 * k, 0, 0); }
  // 循音: she flies ahead along the ribbon, banks with it, looks back at the traveller on each gathered note
  if (enc) {
    const ey = enc.yaw, bank = enc.bank || 0;
    st.ey = st.ey === undefined ? ey : st.ey + angDiff(ey, st.ey) * (1 - Math.exp(-4 * dt));
    st.bk = (st.bk || 0) + (bank - (st.bk || 0)) * (1 - Math.exp(-4 * dt));
    const lift = st.lift > 0 ? Math.sin((1 - st.lift) * Math.PI) * 1.4 : 0;
    CK.setRoot(f, f.rootP[0], f.rootP[1] + lift, f.rootP[2], st.ey, 0.45, -st.bk);
    mixPose(f, FLY, 0.85, 8);
    if (st.lb > 0) { const k = Math.sin(st.lb / 0.7 * Math.PI); addAim(f, 'head', -0.1 * k, clamp(angDiff(c.rel.yaw, st.ey), -1.2, 1.2) * k, 0); addAim(f, 'chest', 0, 0.5 * clamp(angDiff(c.rel.yaw, st.ey), -1, 1) * k, 0); }
    f.air[0] = -Math.sin(st.ey) * 18; f.air[2] = -Math.cos(st.ey) * 18; // cloth and hair stream behind her
  }
  // the halo turns with the music and dims a step with each fifth of her hp lost
  if (hb !== undefined) {
    st.spin = (st.spin || 0) + dt * (0.25 + 0.9 * pulse + (relW > 0.5 ? 1.2 : 0));
    if (st.spin > 1e4) st.spin -= Math.PI * 2 * 1000;
    f.E[hb * 3 + 2] = st.spin; f.rate[hb] = 30;
  }
  const hpK = b && b.max > 0 ? Math.max(0, Math.min(1, b.hp / b.max)) : 1, step = Math.ceil(hpK * 5) / 5;
  f.glow *= (0.4 + 0.6 * step) * (1 + 0.3 * pulse + 0.5 * relW * (st.rc === CL.heavy ? 1 : 0.4));
}
// ------------------------------------------------------------------ contact shadows + rings
function contact(e, x, y, z, h) { e.cx = x; e.cy = y; e.cz = z; e.ch = h; e.contactSet = true; }
/** One mark on the ground: kind 0 shade, 1 ring, 2 foot; r half its length (m), q its depth over its length, (sx, sz) the fall of the ground, (rx, rz) its long axis. */
function mark(kind, x, y, z, r, a, q, sx, sz, rx, rz, ph) {
  if (nMarks >= MARKS || !(a > 0.01)) return; const o = nMarks++ * 12;
  markData[o] = x; markData[o + 1] = y; markData[o + 2] = z; markData[o + 3] = r; markData[o + 4] = kind; markData[o + 5] = a; markData[o + 6] = ph || 0; markData[o + 7] = q;
  markData[o + 8] = sx; markData[o + 9] = sz; markData[o + 10] = rx; markData[o + 11] = rz;
}
const COV = { water: 0, waterY: 0 }, _ft = new Float64Array(3);
/** The sheet under (x, z) below y0: the folded ground, or the water that stands on it; null over the open sky. */
function floorAt(x, z, y0) {
  const W = WB.world, g0 = W.surface ? W.surface(x, z, y0) : null; if (!g0) return null; let y = g0.y; const isl = g0.island;
  if (isl && W.cover) { try { W.cover(isl, x, z, COV); if (COV.water > 0.45 && COV.waterY > y) return COV.waterY + 0.015; } catch (err) { /* no cover here */ } }
  return y + lift(x, z, y);
}
function marksUpdate(frame) {
  nMarks = 0;
  const cam = V.camera, rl = Math.hypot(cam.right ? cam.right[0] : 1, cam.right ? cam.right[2] : 0) || 1, rx = cam.right ? cam.right[0] / rl : 1, rz = cam.right ? cam.right[2] / rl : 0;
  for (const e of order) {
    const f = e.fig, own = e.contactSet; e.contactSet = false; if (!f) continue;
    const X = own ? e.cx : f.rootP[0], Z = own ? e.cz : f.rootP[2], Y = own ? e.cy : e.y;
    // the ground under her and its fall, looked up again when she has moved a hand's breadth
    if (e.gx === undefined || Math.abs(X - e.gx) + Math.abs(Z - e.gz) > 0.12 || Math.abs(Y - e.gY) > 0.5) {
      e.gx = X; e.gz = Z; e.gY = Y; const y0 = Y + 0.6, g0 = floorAt(X, Z, y0); e.gy = g0 === null ? undefined : g0; e.sx = e.sz = 0;
      if (g0 !== null && e.d < 60) { const q = 0.3, a = floorAt(X + q, Z, y0), b = floorAt(X - q, Z, y0), c = floorAt(X, Z + q, y0), d = floorAt(X, Z - q, y0), k = (u, v) => (u === null || v === null || Math.abs(u - v) > 0.7 ? 0 : (u - v) / (2 * q)); e.sx = k(a, b); e.sz = k(c, d); }
    }
    const stands = e.kind === 'traveller' && e.st && e.st.gnd; if (e.gy === undefined && !own && !stands) continue;
    const gy = stands ? e.y - 1.0 : own && (e.gy === undefined || Math.abs(e.gy - Y) > 0.35) ? Y : e.gy, big = (f.scale || 1) * WB.cards.grow(e), sz = f.type.sk.h / 1.6 * big;
    // the shade: small and dark where she stands, smaller and paler the higher she floats, gone at 6 m
    const hgt = Math.max(0, (e.kind === 'traveller' ? e.y - FEET : e.y) - gy), k = (1 - 0.11 * hgt) * (1 - sstep(5, 6.4, hgt)); if (k <= 0.01) continue;
    mark(0, X, gy + 0.035, Z, (0.5 - 0.03 * Math.min(6, hgt)) * sz, 0.95 * k, 0.6, e.sx, e.sz, rx, rz, sstep(0.2, 1.2, hgt));
    // under each foot of who is near (the feet as the card shows them: laid into the picture plane)
    if (e.d < 24 && !f.type.sk.sit && hgt < 1.4 && f.type.nameIdx.footR !== undefined) for (let i = 0; i < 2; i++) {
      const n = i ? 'footL' : 'footR', b = f.type.nameIdx[n] * 3, J = f.type.sk.J, T = f.type.sk.T; CK.bonePoint(f, n, (J[b] + T[b]) / 2, T[b + 1] - 0.03, (J[b + 2] + T[b + 2]) / 2, _ft);
      const u = ((_ft[0] - f.rootP[0]) * rx + (_ft[2] - f.rootP[2]) * rz) * big, x = f.rootP[0] + u * rx, z = f.rootP[2] + u * rz, h = Math.max(0, _ft[1] - gy - (u * rx * e.sx + u * rz * e.sz));
      mark(2, x, gy + 0.045 + u * rx * e.sx + u * rz * e.sz, z, (0.115 + 0.12 * Math.min(1, h)) * sz, 1 - sstep(0.02, 0.5, h), 0.55, e.sx, e.sz, rx, rz);
    }
  }
  // 7b: contact patches asked for by others this frame (the townsfolk: WB.actors.contact2)
  for (let i = 0; i < nC2; i++) { const q = i * 4; mark(0, c2[q], c2[q + 1] + 0.035, c2[q + 2], c2[q + 3] * 1.35, 0.95, 0.6, 0, 0, rx, rz); mark(2, c2[q], c2[q + 1] + 0.042, c2[q + 2], c2[q + 3] * 0.6, 0.7, 0.5, 0, 0, rx, rz); }
  nC2 = 0;
  // water rings (footsteps on the pool)
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i]; m.age += frame.dt || 0;
    if (m.age > m.life) { marks.splice(i, 1); continue; }
    mark(1, m.x, m.y + 0.02, m.z, m.r, m.a, 1, 0, 0, 1, 0, m.age / m.life);
  }
  markI.update(markData, nMarks);
}
const C2MAX = 48, c2 = new Float32Array(C2MAX * 4); let nC2 = 0;
/** 7b: a soft contact patch under something small that stands at (x, y, z) this frame (radius r m); ≤ 48 a frame. */
function contact2(x, y, z, r) { if (nC2 >= C2MAX) return; const q = nC2++ * 4; c2[q] = x; c2[q + 1] = y; c2[q + 2] = z; c2[q + 3] = r; }
A.contact2 = contact2;
/** [duelview] 8s A 妙 or 准 has cost the keeper paper (WB.fxMoments.blow): her card bends, k 0 … 1. */
A.struck = (k) => { for (const e of order) if (e.kind === 'keeper' && lastFrame && lastFrame.sim && e.ref === lastFrame.sim.boss && e.st) { const st = e.st; st.blowS = (st.blowS || 1) * -1; st.blowT = 0; st.blowK = Math.min(1, k) * (WB.feel && WB.feel.settings && WB.feel.settings.reduced ? 0.4 : 1); } };
/** A ring of ripples on water at (x, y, z). */
function ripple(x, y, z, r = 0.9, a = 1) { if (marks.length < 40) marks.push({ x, y, z, r, a, age: 0, life: 1.6 }); }
C.ripple = ripple;
C.light = (x, y, z, r, gg, b, rad) => { if (lastFrame) lastFrame.addLight(x, y, z, r, gg, b, rad); };

const _lp = new Float64Array(3);
/** The traveller in the paper `id` (WB.quest.PAPERS: cape, trim, accent and a printed motif): her palette and print change, the next picture shows it. 'own' or unknown = her own coat. */
function dress(id, f) {
  f = f || (A.traveller && A.traveller.fig); if (!f) return; const P = id && id !== 'own' && WB.quest && WB.quest.PAPER ? WB.quest.PAPER[id] : null; f.wear = id || 'own'; f.now = true;
  if (!P) { f.pal = null; f.motif = 'bell'; return; }
  const o = f.pal = Object.assign({}, f.type.pal); CK.dye(o, 'cape', P.c[0]); CK.dye(o, 'red', P.c[1]); CK.dye(o, 'print', P.c[2]); f.motif = P.motif;
}
const TRAIL = { id: '', a: [1, 1, 1], b: [1, 1, 1] };
/** The two colours of her wake (linear): what she wears decides. {id, a (head), b (tail)} */
function trail() {
  const s = lastFrame && lastFrame.sim, id = (s && s.quest && s.quest.wear) || 'own';
  if (TRAIL.id !== id) { const P = WB.quest && WB.quest.PAPER && WB.quest.PAPER[id], lin = WB.colour.lin; TRAIL.id = id; TRAIL.a = lin(P ? P.trail[0] : [0.97, 0.02, 90]); TRAIL.b = lin(P ? P.trail[1] : [0.80, 0.08, 215]); } return TRAIL;
}
/** [cast] A figure's own small light as a point light — what a light costs is paid by every lit pixel of the frame
    (≈ 0.5 ms per light at maple-gorge on high), so: only at night (0 by day, full from env.night 0.5) and only near
    (full within 28 m of the eye, gone at 42 m). Beyond that the lamp's own glowing paper (emissive, bloom) finds it. */
function ownLight(c, x, y, z, r, gg, b, rad) {
  const e = c.e; if (!e) return 0;
  const en = c.frame && c.frame.env, night = en && en.night !== undefined ? en.night : 1;
  const k = sstep(0.1, 0.5, night) * (1 - sstep(28, 42, e.d));
  const kb = k * 1.6; // 7b: at night a person stands off the dark by her own lamp (the meter: Δ < 10 at six near stops before)
  if (k > 0.02) c.light(x, y, z, r * kb, gg * kb, b * kb, rad * 1.25);
  return k;
}
/** A lamp a figure carries or sits by: light at the bind point of extra bone `bone` (+dy), flickering (ownLight rules). */
function lamp(f, c, bone, dy, r, gg, b, rad, flick) {
  const i = f.type.nameIdx[bone]; if (i === undefined || i < CK.NBODY) return;
  const t = c.t, fl = flick === 0 ? 1 : 0.9 + 0.06 * Math.sin(t * 11.3 + i) + 0.04 * Math.sin(t * 27.1);
  f.glow = fl;
  if (!c.e || c.e.d > 42) return;
  const a = f.type.bones[i - CK.NBODY].at;
  CK.bonePoint(f, bone, a[0], a[1] + dy, a[2], _lp);
  ownLight(c, _lp[0], _lp[1], _lp[2], r * fl, gg * fl, b * fl, rad);
}
// ------------------------------------------------------------------ 7b: where a figure stands, and a camera that looks at her
const _where = { x: 0, y: 0, z: 0, h: 0, yaw: 0, found: false };
/** Where figure `id` (a WB.cast id) stands: {x, y, z (feet), h (height m), yaw (facing), found}. A drawn figure answers with
    its live place (a keeper in a duel, 精卫 in flight); else its W.npcs entry, else its gate's waiting place. One reused object. */
function where(id) {
  const W = WB.world, o = _where; o.found = false;
  const sk = WB.cast && WB.cast.get(id), h0 = sk && sk.build ? sk.build.h : 1.6;
  for (const e of order) if (e.who === id && e.fig) {
    const sc = e.fig.scale || 1, R = e.fig.rootP; // the drawn root: a flying bird (精卫) is where she flies, not where she lives
    o.x = R[0]; o.y = Math.max(R[1] - e.fig.type.sk.J[1] * sc, e.y === undefined ? -1e9 : e.y); /* (kneeling: the ground, not the lowered hips) */ o.z = R[2]; o.h = (e.fig.type.sk.h || h0) * sc; o.yaw = e.st && e.st.face !== undefined ? e.st.face : (e.ref && e.ref.yaw) || 0; o.found = true; return o;
  }
  const S0 = lastFrame && lastFrame.sim; for (const n of (W && W.npcs) || []) if (n.who === id && (!S0 || present(S0, n))) { o.x = n.pos.x; o.y = n.pos.y; o.z = n.pos.z; o.h = h0; o.yaw = n.yaw || 0; o.found = true; return o; }
  for (const g of (W && W.gates) || []) if (g.boss === id && g.spawn) { o.x = g.spawn.x; o.y = g.spawn.y - KEEPER_FEET; o.z = g.spawn.z; o.h = h0; o.yaw = 0; o.found = true; return o; }
  return null;
}
/** Dev / tour: put the (hidden) traveller's eye at (ex, ey, ez) looking at (tx, ty, tz) — photo mode with 隐去旅人, so the
    figures notice the camera as they would notice her. Needs __wb (shell). Returns [ex, ey, ez, yaw, pitch]. */
function lookFrom(ex, ey, ez, tx, ty, tz, fov) {
  const dx = tx - ex, dy = ty - ey, dz = tz - ez, yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
  const wb = root.__wb; if (wb) { wb.tp(ex, ey - 1, ez, yaw, pitch); wb.photo({ yaw, pitch, dist: 0.01, fov: (fov || 54) * Math.PI / 180, hide: true }); }
  return [ex, ey, ez, yaw, pitch];
}
const VIEW_OFF = { wugang: 1.5, niulang: 0.5, yutu: 0.9 }; // where the plain front is crowded by what the checks cannot see (the cassia, a terrace wall)
/** Frame figure `id` from d m at eye height eh above her feet (o.off: angle from her front, tried first; o.fov deg; o.ty: aim
    height share of her height, 0.6). Picks, among 16 headings, the one nearest o.off with a clear line (rock: W.blocked;
    trunks: W.flora) and the eye above ground. Returns the lookFrom array or null. */
function view(id, d, o) {
  o = o || {}; const W = WB.world, w = where(id); if (!w) return null;
  const small = w.h < 0.8; // 玉兔, 精卫: nearer and lower
  if (small) d = Math.min(d, Math.max(2.2, d * 0.5));
  const x = w.x, y = w.y, z = w.z, ty = y + w.h * (o.ty === undefined ? 0.6 : o.ty), eh = Math.min(o.eh === undefined ? 1.5 : o.eh, small ? 0.9 : 9), off = o.off !== undefined ? o.off : VIEW_OFF[id] || 0;
  let best = null, bs = 1e9;
  for (let j = 0; j < 16; j++) {
    const da = (j & 1 ? 1 : -1) * Math.ceil(j / 2) * Math.PI / 8, a = w.yaw + off + da;
    const ex = x + Math.sin(a) * d, ez = z + Math.cos(a) * d;
    const sf = W.surface ? W.surface(ex, ez, y + eh + 6) : null, ey = Math.max(sf ? sf.y + 1.2 : -1e9, y + eh);
    if (W.inside(ex, ey, ez, 0.6) || W.blocked({ x: ex, y: ey, z: ez }, { x, y: ty, z }, 0) || W.blocked({ x: ex, y: ey, z: ez }, { x, y: y + 0.3, z }, 0)) continue;
    let sc = Math.abs(da) * 0.6 + Math.abs(ey - y - eh) * 1.0; // a terrace riser or a bank between: the eye is pushed up — avoid
    const isl = sf ? sf.island : null;
    if (isl && W.flora) for (const f of W.flora(isl, Math.min(ex, x) - 3, Math.min(ez, z) - 3, Math.max(ex, x) + 3, Math.max(ez, z) + 3)) {
      if (f.s < 0.6 || !/tree|pine|maple|cedar|ginkgo|birch|willow|cherry|bamboo|wisteria|plum|osmanthus|cassia/.test(f.kind || "")) continue;
      const vx = x - ex, vz = z - ez, u = ((f.x - ex) * vx + (f.z - ez) * vz) / (d * d); if (u < 0 || u > 0.95) continue;
      if (Math.hypot(ex + vx * u - f.x, ez + vz * u - f.z) < 1.6 * f.s) sc += 2;
    }
    if (sc < bs) { bs = sc; best = [ex, ey, ez]; }
  }
  if (!best) return null;
  return lookFrom(best[0], best[1], best[2], x, ty, z, o.fov);
}
const MODE = { hover: {}, stand: { pin: { stand: 1 } }, cruise: { sp: 26 }, wind: { sp: 44, wind: 1 }, dive: { sp: 46, wind: 1, pitch: -0.66 }, climb: { sp: 40, wind: 1, pitch: 0.42 }, bankl: { sp: 44, wind: 1, pin: { yr: 1.4 } }, bankr: { sp: 44, wind: 1, pin: { yr: -1.4 } }, focus: { focus: 1, pin: {} },
  dash: { sp: 40, pin: { dash: 0.13 } }, ring: { pin: { ring: 0.5 } }, star: { sp: 44, wind: 1, pin: { star: 1 } }, brake: { sp: 12, pin: { brk: 1 } }, strike: { sp: 26, pin: { str: 0.07 } }, knee: { pin: { stand: 1, knee: 1 } }, hit: { pin: { hit: 1 } } };
/** Dev / tour: rows of figures d m before an eye at (ex, ey, ez) that looks along yaw: 'who@mode:degrees=paper,…|next row' (paper: an id of WB.quest.PAPERS; mode: the traveller's hover stand cruise wind dive climb bankl bankr focus dash ring star brake strike knee hit,
    or a pose stand sit float kneel; 0° faces the eye, 180° shows the back). The parade ends when the traveller is moved. */
function parade(list, ex, ey, ez, yaw, d, fov, gap) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rows = list.split('|'), out = []; gap = gap || 1.9;
  rows.forEach((row, r) => row.split(',').forEach((q, i, L) => {
    const [q1, wear] = q.split('='), [a, deg] = q1.split(':'), [who, m] = a.split('@'), me = who === 'traveller', M = (me && MODE[m || 'hover']) || {}, u = (i - (L.length - 1) / 2) * gap, y = ey - 0.8 + ((rows.length - 1) / 2 - r) * 2.35, face = yaw + Math.PI + (Number(deg) || 0) * Math.PI / 180;
    const st = { who, id: 'par' + r + '.' + i, kind: me ? 'traveller' : 'stage', wear, pose: me ? 'stand' : m || 'stand', yaw: face, pos: { x: ex + fx * d - fz * u, y, z: ez + fz * d + fx * u } };
    if (me) { const sp = M.sp || 0; st.p = { pos: { x: st.pos.x, y: y + 0.95, z: st.pos.z }, vel: { x: Math.sin(face) * sp * Math.cos(M.pitch || 0), y: sp * Math.sin(M.pitch || 0), z: Math.cos(face) * sp * Math.cos(M.pitch || 0) }, yaw: face, pitch: M.pitch || 0, focus: !!M.focus, wind: M.wind ? 1 : 0, windOn: !!M.wind, low: 0, dash: 0, dashLeft: 0, inv: 0, speed: sp, hp: 5, stage: true, pin: M.pin || null }; }
    out.push(st);
  }));
  out.target = { x: ex, y: ey - 1, z: ez }; out.home = [ex, ez]; A.stage = out;
  return lookFrom(ex, ey, ez, ex + fx * d, ey, ez + fz * d, fov || 42);
}
A.dress = dress; A.trail = trail; A.where = where; A.lookFrom = lookFrom; A.view = view; A.parade = parade;
A.helpers = { guestMotion, lamp, ownLight, base, skim, lookAt, npcMotion, keeperMotion, standArms, floatLegs, talkMouth, angDiff, contact, rootLift, ripple };
A.module = mod;
WB.actors = A;
V.addModule(mod);
})(typeof globalThis !== 'undefined' ? globalThis : this);
