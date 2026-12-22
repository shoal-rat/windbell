/* WB.camera — third-person chase camera (and menu / photo orbits). Pure maths over WB.world queries;
   WB.view calls update() once per frame and builds the matrices from the result.
   Framing follows legacy/v0/scene.js: 12.5 m behind along the look direction, 4.3 m above, ~54° vertical
   FOV. Critically damped springs smooth angles, FOV, bank and the speed lag; the rig never enters ground.
   Round 2 (combat): while the flight path bends the view yaws toward the centre of curvature and pulls back/up so the
   traveller sees what she is encircling (风环); with focus lock (p.lock) it frames traveller and keeper together.
   Round 3 (play): at rest (spawn, after a fall, hovering) the view lifts so the horizon and the moon show; in a talk
   (sim.talk + lock outside duels) it sits low and to the side so both faces fit; on a 风径 course it leans toward the
   next ring so the rings stay in view through a banked turn.
   Round 4 (feel): one `rush` 0..1 from WB.feel widens the view (54° cruise → 72° full wind, +6° on a dash, fast in /
   slow out), draws the rig long behind at speed (lag + distance), low and close in ground effect, looks a little ahead
   along the velocity, trembles ∝ rush² (≤ 0.15°), takes impact kicks as eye offsets (the aim direction never jumps),
   holds rigid through a hit-stop, and frames the keeper slowly for 0.6 s after a song ends. Numbers: docs/api/feel.md.
   Round 7b (feel): the tremble moves the EYE (near things shiver, the aim point stays still) · tight places: the eye keeps
   1.4 m from solids (houses, walls) by pulling in along the view and rising · a teleport / respawn / duel start (a jump of
   the traveller) starts the camera at its own pose; leaving the title orbit or photo mode hands over without a jump ·
   photo roll · `lookAt(point, weight, s)` holds a point and the traveller together · 循音 looks along the ribbon and banks
   with it · in a duel the view breathes in on the downbeat (≤ 0.4°, off under calm / reduced motion). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const DEG = Math.PI / 180;
const BASE_FOV = 54 * DEG;
const BACK = 12.5, LIFT = 4.3;
/* Round 8r (cast) — presence: at rest, on foot and floating slowly the eye comes near and low, so that the figure is ≈ 22 % of the picture's height and
   the ground before her is seen; from 13 m/s on it glides out to the distances above (NEAR.w rad/s, critically damped ≈ 1.2 s; back in below 9 m/s after
   NEAR.wait s: no pumping at the threshold). Not in duels, talks, courses, photo, title. The player's own choice (WB.camera.near 'near' | 'mid' | 'far') scales it. */
const NEAR = { back: 7.35, lift: 1.8, side: 0.66, rest: 0.045, out: 13, in: 9, w: 2.6, wait: 0.45 };
const CHOICE = { near: 1, mid: 0.55, far: 0 };

/** Implicit critically damped spring; writes into s[k] / s[k + 'v']. */
function spring(s, k, target, omega, dt) {
  const x = s[k], v = s[k + 'v'];
  const f = 1 + 2 * dt * omega, oo = omega * omega, hoo = dt * oo, hhoo = dt * hoo, det = 1 / (f + hhoo);
  s[k] = (f * x + dt * v + hhoo * target) * det;
  s[k + 'v'] = (v + hoo * (target - x)) * det;
}
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function create() {
  return { init: false, mode: 'follow', yaw: 0, yawv: 0, pitch: 0, pitchv: 0, fov: BASE_FOV, fovv: 0, roll: 0, rollv: 0,
    lagx: 0, lagxv: 0, lagy: 0, lagyv: 0, lagz: 0, lagzv: 0, pull: 1, pullv: 0, orbit: 0, lastYaw: 0,
    turn: 0, turnv: 0, lastHead: 0, lock: 0, lockv: 0, lpitch: 0, lpitchv: 0, back: BACK, backv: 0, lift: LIFT, liftv: 0,
    talk: 0, talkv: 0, talkSide: 1, talkId: null, rest: 0, restv: 0, ring: 0, ringv: 0, enc: 0, encv: 0, look: 0, lookv: 0, tight: 0, close: 0, closev: 0, lean: 0, leanv: 0, leanp: 0, leanpv: 0, leanOn: false, steerT: 9, py: 0, pp: 0, wy: 0, wyv: 0, wk: 1, wkv: 0, wyT: 0, wkT: 1, wT: 0, wFree: 0, step: 0, stepv: 0, hov: 0, hovv: 0, asp: 1.78, slow: true, slowT: 0,
    pivot: { x: 0, y: 0, z: 0 }, probe: { x: 0, y: 0, z: 0 } };
}

function setBasis(cam, yaw, pitch, roll) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const f = cam.fwd, r = cam.right, u = cam.up;
  f[0] = sy * cp; f[1] = sp; f[2] = cy * cp;
  // left-handed: right = up × fwd → (cos yaw, 0, −sin yaw) at any pitch
  const rx = cy, rz = -sy;
  // up = fwd × right
  const upx = f[1] * rz, upy = f[2] * rx - f[0] * rz, upz = -f[1] * rx;
  const c = Math.cos(roll), s = Math.sin(roll);
  r[0] = rx * c + upx * s; r[1] = upy * s; r[2] = rz * c + upz * s;
  u[0] = upx * c - rx * s; u[1] = upy * c; u[2] = upz * c - rz * s;
  cam.yaw = yaw; cam.pitch = pitch; cam.roll = roll;
}
function lookFrom(cam, ex, ey, ez, tx, ty, tz) {
  const dx = tx - ex, dy = ty - ey, dz = tz - ez, l = Math.hypot(dx, dy, dz) || 1;
  cam.eye[0] = ex; cam.eye[1] = ey; cam.eye[2] = ez;
  setBasis(cam, Math.atan2(dx, dz), Math.asin(Math.max(-1, Math.min(1, dy / l))), 0);
}

/** [duelview] 8s How much of the way from her (pv) out to the eye is free. Beside her little room is asked for, `pad` only from ≈ 3 m on: a roof over her hat or a wall
    at her elbow no longer throws the eye onto her. */
function wayOut(pv, ex, ey, ez, pad) {
  const W = WB.world, dx = ex - pv.x, dy = ey - pv.y, dz = ez - pv.z, L = Math.hypot(dx, dy, dz) || 1, hit = (d) => W.inside(pv.x + dx / L * d, pv.y + dy / L * d, pv.z + dz / L * d, Math.min(pad, 0.06 + 0.28 * d)); let a = 0.3;
  for (let d = 0.5; d < 240; d += 0.6) { /* [bugs] bounded: an eye at no finite place froze the tab */ const q = Math.min(d, L); if (hit(q)) { let lo = a, hi = q; for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; if (hit(m)) hi = m; else lo = m; } a = lo; break; } a = q; if (q >= L) break; }
  return Math.max(0.12, a / L);
}
/** Keep the eye out of terrain: pull in toward the pivot when the line of sight is blocked, stay above ground. */
function avoid(st, cam, px, py, pz, dt) {
  const W = WB.world, cl = st.mode === 'follow' ? Math.max(0, Math.min(1, st.close || 0)) : 0; // [cast] 8r a near eye needs less room
  const pv = st.pivot, pr = st.probe;
  st.head = st.head === undefined ? 1.2 : st.head + ((W && W.inside && W.inside(px, py + 1.25, pz, 0.1) ? 0.45 : 1.2) - st.head) * (1 - Math.exp(-9 * dt)); pv.x = px; pv.y = py + st.head; pv.z = pz; // [duelview] 8s a roof right over her hat: the way to the eye starts at her shoulder
  const ex = cam.eye[0], ez = cam.eye[2]; let ey = cam.eye[1];
  let up = 0; if (cl > 0.3 && W && W.surface) { const g = W.surface(ex, ez, ey + 2); if (g && ey < g.y + 1 && (ey > g.y - 0.3 || W.inside(ex, ey, ez, 0))) up = Math.min(1.3, g.y + 1 - ey) * Math.min(1, (cl - 0.3) / 0.4); } // [cast] 8r a slope behind her: over it, up to 1.3 m, without a jolt at a step
  st.up = st.up === undefined ? up : st.up + (up - st.up) * (1 - Math.exp(-6 * dt)); ey += st.up;
  let t = 1;
  if (W && W.blocked) {
    pr.x = ex; pr.y = ey; pr.z = ez;
    const r = 0.9 - 0.5 * Math.max(cl, st.talk || 0); if (W.blocked(pv, pr, r)) t = wayOut(pv, ex, ey, ez, r); // [duelview] 8s
  }
  // [feel] 7b tight places: W.blocked only sees what crosses the line of sight — a house wall beside the eye filled a third of
  // the frame. Keep the eye CLEAR of solids by 2.4 m: pull in along the view (≤ 5 probes of W.inside, no scan of all props).
  if (W && W.inside && W.solids && W.solids.length) {
    let k2 = t;
    for (let i = 0; i < 5 && k2 > 0.4; i++) { // [duelview] (0.25: it left her too near)
      const x = pv.x + (ex - pv.x) * k2, z = pv.z + (ez - pv.z) * k2; let y = pv.y + (ey - pv.y) * k2;
      if (cl > 0.3) { const g = W.surface(x, z, y + 4); if (g) y = Math.max(y, g.y + 2.6 - 1.5 * cl); } // [cast] 8r rising ground lifts a near eye, it does not push it onto her
      if (!W.inside(x, y, z, 2.4 - 1.5 * Math.max(cl, st.talk || 0))) break; // two faces matter more than elbow room
      k2 -= 0.15;
    }
    if (k2 < t) { t = Math.min(t, Math.max(cl > 0.3 ? 3.1 / Math.max(3.1, Math.hypot(ex - pv.x, ey - pv.y, ez - pv.z)) : 0.2, k2)); // [cast] 8r never nearer than 3.1 m for comfort alone
      st.tight = Math.min(1, (st.tight || 0) + dt * 3); } else st.tight = Math.max(0, (st.tight || 0) - dt * 0.8);
  }
  if (cl > 0.3 && t > 0.3) t = Math.min(t, clearOf(st, pv, ex, ey, ez));
  if (t < 0.45 && W && W.inside) for (let i = 0; i < 9 && t > 0.001; i++) { // [cast] 8r her back to a wall: the eye comes up to her, never into the wall (rising ground does not count: over that the eye is lifted below)
    const x = pv.x + (ex - pv.x) * t, z = pv.z + (ez - pv.z) * t, y = pv.y + (ey - pv.y) * t, g = W.surface(x, z, y + 4); if (!W.inside(x, g ? Math.max(y, g.y + 0.8) : y, z, 0.06)) break; t = t < 0.03 ? 0 : t * 0.7; }
  if (t < st.pull) { if (cl > 0.3 && t > 0.3) spring(st, 'pull', t, 14, dt); else { st.pull = t; st.pullv = 0; } } else spring(st, 'pull', t, 2.5, dt);
  const k = st.pull;
  let x = pv.x + (ex - pv.x) * k, y = pv.y + (ey - pv.y) * k, z = pv.z + (ez - pv.z) * k;
  if (W && W.surface) {
    const s = W.surface(x, z, y + 4);
    const hg = 1.4 - 0.65 * Math.max(0, Math.min(1, st.mode === 'follow' ? st.close || 0 : 0)); if (s && y < s.y + hg && (y > s.y - 0.3 || W.inside(x, y, z, 0))) y = s.y + hg; // [duelview] 8s an isle over the eye is no ground under it
  }
  cam.eye[0] = x; cam.eye[1] = y; cam.eye[2] = z;
}

/* [cast] 8r Plants beside a near eye: a trunk between her and the eye, a bush the eye would stand in. Looked up again when the eye has moved 2 m (a 10 m square of W.flora). */
const TRUNK = /tree|pine|maple|cedar|fir|ginkgo|birch|willow|cherry|sakura|wisteria|plum|osmanthus|cassia|peach|camphor/, BUSH = /bush|azalea|shrub|reed|susuki|fern|hydrangea|camellia|banana|agave/;
const MADE = { torii: [0.3, 4.2, 1.8], storii: [0.34, 4.4, 1.7], lantern: [0.42, 2.3], mtoro: [0.45, 2.4], stele: [0.6, 1.9], shrine: [1.5, 3.2], hut: [2.1, 4.7], pagoda: [2.2, 9], post: [0.12, 2.6], icecrystal: [0.6, 2.6], saltrock: [0.7, 1.8] }; // [half the width, height, a gate's half opening]
function clearOf(st, pv, ex, ey, ez) {
  const W = WB.world, C = st.plants || (st.plants = { x: 1e9, z: 1e9, L: [] }); if (!W || !W.flora) return 1;
  if (Math.abs(ex - C.x) + Math.abs(ez - C.z) > 2) { C.x = ex; C.z = ez; C.L.length = 0; const s = W.surface(ex, ez, ey + 3); if (s && s.island) for (const f of W.flora(s.island, ex - 5, ez - 5, ex + 5, ez + 5)) { const b = BUSH.test(f.kind); if (b || TRUNK.test(f.kind)) C.L.push(f.x, f.z, b ? 0.75 * f.s : 0.28 + 0.12 * f.s, f.y + (b ? 1.3 * f.s : 30)); }
    if (s && s.island) for (const p of W.props(s.island)) { const b = MADE[p.kind], k = p.s || 1; if (!b || Math.abs(p.x - ex) > 7 + b[0] * k || Math.abs(p.z - ez) > 7 + b[0] * k) continue; // gates, stone lanterns, shrines, huts: none has a solid of its own
      if (!b[2]) C.L.push(p.x, p.z, b[0] * k, p.y + b[1] * k); else for (const e of [b[2] * k, -b[2] * k]) C.L.push(p.x + Math.cos(p.rot || 0) * e, p.z - Math.sin(p.rot || 0) * e, b[0] * k, p.y + b[1] * k); } }
  const dx = ex - pv.x, dz = ez - pv.z, l2 = dx * dx + dz * dz; if (l2 < 1) return 1; const len = Math.sqrt(l2); let t = 1;
  for (let i = 0; i < C.L.length; i += 4) { const u = ((C.L[i] - pv.x) * dx + (C.L[i + 1] - pv.z) * dz) / l2; if (u < 0.36 || u > 1.12) continue;
    const r = C.L[i + 2] + (u > 0.85 ? 0.45 : 0.1), // a hand's breadth beside the line, more room round the lens
      d = Math.hypot(pv.x + dx * u - C.L[i], pv.z + dz * u - C.L[i + 1]); if (d < r && pv.y + (ey - pv.y) * Math.min(1, u) < C.L[i + 3]) t = Math.min(t, u - (r + 0.25) / len); }
  return Math.max(0.36, t);
}

/**
 * Update cam (WB.view.camera: eye, fwd, right, up, yaw, pitch, roll, fov) for this frame.
 * Modes: ui.menu → slow orbit around the spawn isle · ui.photo {yaw,pitch,dist,fov} → orbit the player ·
 * otherwise chase. sim may be null (menu orbit).
 */
function update(st, sim, ui, dt, cam, frame) {
  const W = WB.world;
  dt = Math.max(1e-4, Math.min(0.1, dt)); if (frame && frame.width > 0 && frame.height > 0) st.asp = frame.width / frame.height; const tall = tallOf(st), duelTall = tall * (sim && sim.phase === 'fight' ? 1 : 0); // [duelview] 8s an upright phone
  const FE = WB.feel && WB.feel.tick ? WB.feel : null; // [feel]
  if (FE && frame) FE.tick(frame);
  const fc = FE ? FE.cam : NOFEEL;
  const p = sim && sim.p;
  if (ui.menu || !p) {
    st.orbit += dt * 0.05;
    const isl = W && W.get ? W.get('island', 'start') : null;
    const cx = isl ? isl.x : 0, cy = isl ? isl.y : 0, cz = isl ? isl.z : -174;
    const a = Math.PI + 0.55 * Math.sin(st.orbit);
    const ex = cx + Math.sin(a) * 118, ez = cz + Math.cos(a) * 118, ey = cy + 46;
    lookFrom(cam, ex, ey, ez, cx, cy + 14, cz + 40);
    cam.fov = BASE_FOV; st.init = false; st.mode = 'menu';
    return cam;
  }
  if (ui.photo) {
    const ph = ui.photo, yaw = ph.yaw !== undefined ? ph.yaw : p.yaw, pitch = ph.pitch !== undefined ? ph.pitch : p.pitch, dist = ph.dist || BACK;
    setBasis(cam, yaw, pitch, typeof ph.roll === 'number' ? Math.max(-0.27, Math.min(0.27, ph.roll)) : 0); // [feel] 7b ui.photo.roll (±15°)
    cam.eye[0] = p.pos.x - cam.fwd[0] * dist; cam.eye[1] = p.pos.y - cam.fwd[1] * dist + 1; cam.eye[2] = p.pos.z - cam.fwd[2] * dist;
    avoid(st, cam, p.pos.x, p.pos.y, p.pos.z, dt);
    if (ph.tilt) setBasis(cam, yaw, pitch + ph.tilt, 0); // [orch] 8 the eye stays where it stands and looks up (+) or down
    cam.fov = ph.fov || BASE_FOV; st.init = false; st.mode = 'photo';
    return cam;
  }
  // ---- chase
  // [feel] hit-stop: the view holds its pose (eye and basis rigid); the sim keeps running, the lag spring absorbs the catch-up
  if (fc.hold > 0 && st.init && st.mode === 'follow') { st.held = true; cam.fov = st.fovOut || cam.fov; return cam; }
  if (st.held) { st.held = false; if (st.heldEye) { st.lagx += st.heldEye[0] - (p.pos.x - cam.fwd[0] * st.back + st.lagx); st.lagy += st.heldEye[1] - (p.pos.y - cam.fwd[1] * st.back + st.lift + st.lagy); st.lagz += st.heldEye[2] - (p.pos.z - cam.fwd[2] * st.back + st.lagz); } }
  // [feel] 7b a jump of the traveller (teleport, respawn after a fall, gate passage, a duel started elsewhere) → the camera
  // starts at its own pose; coming from the title ease / photo mode the chase springs start from the eye that was shown
  { const lp = st.lastPos || (st.lastPos = { x: p.pos.x, y: p.pos.y, z: p.pos.z, ok: false }), jd = Math.hypot(p.pos.x - lp.x, p.pos.y - lp.y, p.pos.z - lp.z);
    if (lp.ok && jd > 30 + 140 * dt) st.init = false;
    lp.x = p.pos.x; lp.y = p.pos.y; lp.z = p.pos.z; lp.ok = true; }
  const fromShown = st.mode === 'photo' && st.init === false && !st.snapReq ? 1 : 0, shownYaw = cam.yaw, shownPitch = cam.pitch, sx = cam.eye[0], sy = cam.eye[1], sz = cam.eye[2]; // [feel] 7b
  st.snapReq = false;
  if (!st.init || st.mode !== 'follow') {
    st.init = true; st.mode = 'follow'; st.sd = undefined; st.sdT = 0; st.up = undefined;
    st.yaw = p.yaw; st.pitch = p.pitch; st.yawv = st.pitchv = 0; st.fov = BASE_FOV + 8 * DEG * tall; st.fovv = 0; st.roll = st.rollv = 0;
    st.lagx = st.lagy = st.lagz = st.lagxv = st.lagyv = st.lagzv = 0; st.pull = 1; st.pullv = 0; st.lastYaw = p.yaw;
    st.turn = st.turnv = 0; st.lock = st.lockv = 0; st.lpitch = st.lpitchv = 0; st.back = BACK; st.lift = LIFT; st.backv = st.liftv = 0;
    st.lastHead = p.vel && Math.hypot(p.vel.x, p.vel.z) > 3 ? Math.atan2(p.vel.x, p.vel.z) : p.yaw;
    // [play] the first frame (spawn, fall, teleport): at rest the view is already lifted to the horizon and the moon
    const sp0 = p.vel ? Math.hypot(p.vel.x, p.vel.y, p.vel.z) : 0;
    st.rest = sp0 < 3 ? 1 : 0; st.restv = 0; st.pitch = p.pitch + REST_LIFT * st.rest; st.talk = st.talkv = 0; st.ring = st.ringv = 0;
    st.look = st.lookv = 0; st.lookW = 0; st.sit = sim.touch && sim.touch.rest && sim.touch.rest.on && sim.touch.rest.k > 0.5 ? 1 : 0; st.sitv = 0; st.sitSide = 0; st.sitN = 0; // [touch]
    st.slow = sp0 < NEAR.in; st.slowT = 1; st.close = closeWant(st, sim, p); st.closev = 0; st.nb = (NEAR.back - BACK) * st.close; st.nl = (NEAR.lift - LIFT) * st.close; st.lean = st.leanv = st.leanp = st.leanpv = st.wy = st.wyv = st.step = st.stepv = 0; st.leanOn = false; st.steerT = 9; st.py = p.yaw; st.pp = p.pitch; st.wk = 1; st.wkv = 0; st.wyT = 0; st.wkT = 1; st.wT = 0; st.back = BACK + st.nb; st.lift = LIFT + st.nl; st.pitch -= (REST_LIFT - NEAR.rest) * st.rest * st.close;
    if (fromShown && isFinite(shownYaw)) { // [feel] 7b hand-over: start the springs at the angles and the eye that were on screen
      st.yaw = p.yaw + wrapPi(shownYaw - p.yaw); st.pitch = shownPitch;
      const cp = Math.cos(st.pitch);
      st.lagx = sx - (p.pos.x - Math.sin(st.yaw) * cp * st.back); st.lagy = sy - (p.pos.y - Math.sin(st.pitch) * st.back + st.lift); st.lagz = sz - (p.pos.z - Math.cos(st.yaw) * cp * st.back);
    }
  }
  const vel = p.vel || { x: 0, y: 0, z: 0 };
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  // look into the turn: heading rate of the horizontal velocity, smoothed (no jitter at 46 m/s)
  const hv = Math.hypot(vel.x, vel.z), head = hv > 3 ? Math.atan2(vel.x, vel.z) : st.lastHead;
  const rate = hv > 3 ? wrapPi(head - st.lastHead) / dt : 0; st.lastHead = head;
  const turnT = Math.max(-2.4, Math.min(2.4, rate)) * smooth(16, 40, hv) * (p.windOn ? 1 : 0.45) * (p.lane ? 0 : 1);
  spring(st, 'turn', turnT, 2.6, dt);
  const tk = Math.max(-1, Math.min(1, st.turn / 1.9)), ta = Math.abs(tk);
  // focus lock: frame traveller and keeper together (pitch toward a point between them, a little further back)
  const cineT = fc.cine > 0 && sim.boss && sim.boss.pos ? sim.boss.pos : null; // [feel] song.end: 0.6 s of slow camera on the keeper
  const ft = p.lock && sim.focusTarget ? sim.focusTarget : cineT;
  spring(st, 'lock', ft ? 1 : 0, 5, dt);
  if (ft) {
    const dx = ft.x - p.pos.x, dy = ft.y - p.pos.y, dz = ft.z - p.pos.z, h = Math.hypot(dx, dz);
    spring(st, 'lpitch', sim.phase === 'fight' && !cineT ? lockPitch(st, h, dy) : Math.max(-0.6, Math.min(0.5, Math.atan2(dy * 0.55 - LIFT * 0.4, Math.max(h, 4)))), 6, dt);
  } else spring(st, 'lpitch', p.pitch, 6, dt);
  let yawT = p.yaw + tk * 0.42 * (1 - st.lock) + st.turn * (2 / 13); // + feed-forward: cancels the yaw spring's lag in a steady turn
  // [play] at rest the view lifts (horizon low, moon in frame); the player's own pitch still adds
  spring(st, 'rest', (1 - smooth(3, 12, speed)) * (1 - st.lock), 2.2, dt);
  // [cast] 8r presence: near and low while she is slow, with a dead band and a short wait before it comes back
  if (speed > NEAR.out || p.windOn || p.lane) { st.slow = false; st.slowT = 0; } else if (speed < NEAR.in) { st.slowT += dt; if (st.slowT > NEAR.wait) st.slow = true; } else st.slowT = 0;
  spring(st, 'close', closeWant(st, sim, p), NEAR.w, dt); const cl = Math.max(0, Math.min(1, st.close));
  // [duelview] 8s floating low: the near eye stands a little lower and further back and looks down (≤ 6°, slowly) as far as it takes to have her shade on the ground in the picture
  const hs = p.ground !== undefined ? p.pos.y - p.ground : 99; spring(st, 'hov', cl > 0.02 ? smooth(1.3, 2.2, hs) * (1 - smooth(4.8, 6.4, hs)) : 0, 1.7, dt); const hov = Math.max(0, st.hov) * cl;
  const nb = (NEAR.back - BACK) * cl + HOV.back * hov, nl = (NEAR.lift - LIFT) * cl - (HOV.lift + HOV.more * smooth(3, 4.8, hs)) * hov, he0 = st.heldEye, need = hov > 0.001 && he0 && he0[1] ? Math.atan2(he0[1] - p.ground, Math.max(3, Math.hypot(he0[0] - p.pos.x, he0[2] - p.pos.z))) - Math.atan(0.88 * Math.tan(st.fov / 2)) + p.pitch + NEAR.rest : 0, /* (where the eye stood a frame ago) */ down = Math.max(0, Math.min(HOV.down, need)) * (1 - smooth(0.17, 0.28, need)) * hov;
  const pitchT = (p.pitch - 0.12 * ta) * (1 - st.lock) + st.lpitch * st.lock + (REST_LIFT + (NEAR.rest - REST_LIFT) * cl) * st.rest - down;
  // [play] 风径: lean toward the next ring within 160 m so it stays in view through a banked turn
  const co = sim.course && W && W.get ? W.get('course', sim.course.id) : null, nr = co && co.pts[sim.course.i];
  let ringOn = 0;
  if (nr) {
    const rdx = nr.x - p.pos.x, rdz = nr.z - p.pos.z, rd = Math.hypot(rdx, rdz);
    if (rd < 160 && rd > 4) { ringOn = 1; yawT += Math.max(-0.6, Math.min(0.6, wrapPi(Math.atan2(rdx, rdz) - yawT))) * 0.5 * st.ring; }
  }
  spring(st, 'ring', ringOn, 3, dt);
  // [feel] speed: drawn long behind at speed, lower and closer in ground effect; look a little ahead along the velocity
  const rush = fc.rush, gl = fc.low * rush, free = 1 - st.lock;
  if (hv > 6 && rush > 0.01) yawT += Math.max(-0.35, Math.min(0.35, wrapPi(head - p.yaw))) * 0.5 * rush * free;
  st.back += nb - (st.nb || 0); st.lift += nl - (st.nl || 0); st.nb = nb; st.nl = nl; // (moved with its own spring, not through the slower one)
  spring(st, 'back', BACK + nb + 5 * ta + (2.5 + 2 * duelTall) * st.lock + 3 * st.ring + (-1.5 * rush - 2.4 * gl) * free, 3, dt);
  spring(st, 'lift', LIFT + nl + 2.6 * ta + (0.8 + 3.4 * duelTall) * st.lock - (0.5 * rush + 1.5 * gl) * free, 3, dt);
  // angles: follow the shortest way round
  st.yaw = yawT - wrapPi(yawT - st.yaw);
  const cineK = fc.cine > 0 ? 0.3 : 1; // [feel] slow framing after song.end
  spring(st, 'yaw', yawT, 13 * cineK, dt);
  spring(st, 'pitch', pitchT + (speed > 6 ? Math.max(-0.2, Math.min(0.2, Math.asin(Math.max(-1, Math.min(1, vel.y / speed))) - p.pitch)) * 0.3 * rush * free : 0), 11 * cineK, dt);
  const inLane = !!p.lane;
  // [feel] FOV 54° cruise → 72° at full wind (rush) + lane; dash / wind pop / punches added unsprung (fast in, slow out)
  const fovT = BASE_FOV + 8 * DEG * tall + (FE ? fc.fov : 10 * DEG * smooth(24, 46, speed)) + (inLane ? 7 * DEG * smooth(46, 95, speed) : 0);
  spring(st, 'fov', fovT, fovT > st.fov ? 4.5 : 2.2, dt);
  // bank: lateral velocity + yaw rate
  const yawRate = wrapPi(st.yaw - st.lastYaw) / dt; st.lastYaw = st.yaw;
  const lat = vel.x * Math.cos(st.yaw) - vel.z * Math.sin(st.yaw);
  const rollT = Math.max(-0.16, Math.min(0.16, -lat * 0.0035 - yawRate * 0.05));
  spring(st, 'roll', rollT, 4.5, dt);
  // speed lag: the rig trails behind fast motion ([feel] longer with rush: ≈ 3 m at full wind)
  const lagK = 0.035 + 0.02 * rush;
  spring(st, 'lagx', -vel.x * lagK, 5, dt); spring(st, 'lagy', -vel.y * lagK, 5, dt); spring(st, 'lagz', -vel.z * lagK, 5, dt);
  // [feel] 7b the tremble moves the eye (metres, ∝ rush²): what is near shivers, the aim point 60 m out stays still
  const tt = (frame ? frame.time : 0), tr = fc.tremble;
  const ty = tr * (Math.sin(tt * 71.3) * 0.6 + Math.sin(tt * 113.7 + 1.7) * 0.4), tp = tr * (Math.sin(tt * 83.1 + 0.6) * 0.6 + Math.sin(tt * 127.9 + 2.9) * 0.4);
  // [feel] 7b 循音: look along the ribbon (the next two beads) and bank with it
  const E = sim.duel && sim.duel.enc && sim.duel.enc.on && sim.duel.enc.pathN > 2 ? sim.duel.enc : null;
  spring(st, 'enc', E ? 1 : 0, 3, dt);
  if (st.enc > 0.002 && (E || st.encYaw !== undefined)) {
    if (E) { const P = E.path, i = Math.min(E.pathN - 1, 2) * 6, dx = P[i] - p.pos.x, dy = P[i + 1] - p.pos.y, dz = P[i + 2] - p.pos.z, h = Math.hypot(dx, dz);
      if (h > 1) { st.encYaw = Math.atan2(dx, dz); st.encPitch = Math.max(-0.5, Math.min(0.5, Math.atan2(dy, h))) * 0.6; } st.encBank = E.bank || 0; }
    if (st.encYaw !== undefined) { st.yaw += wrapPi(st.encYaw - st.yaw) * Math.min(1, dt * 4 * st.enc); st.pitch += (st.encPitch - st.pitch) * Math.min(1, dt * 3 * st.enc); }
  } else st.encYaw = undefined;
  // [feel] 7b lookAt seam (endings): turn toward a held point by weight, eased over its seconds
  spring(st, 'look', LK.on ? LK.w : 0, LK.rate, dt);
  if (st.look > 0.002 && LK.on !== null) {
    const dx = LK.x - p.pos.x, dy = LK.y - p.pos.y, dz = LK.z - p.pos.z, h = Math.hypot(dx, dz);
    if (h > 0.5) {
      const ly = Math.atan2(dx, dz), lpt = Math.max(-0.7, Math.min(0.7, Math.atan2(dy - LIFT * 0.5, h)));
      st.yaw += wrapPi(ly - st.yaw) * Math.min(1, st.look); st.pitch += (lpt - st.pitch) * Math.min(1, st.look);
    }
  }
  const bank = st.enc * (st.encBank || 0) * 0.35;
  lean(st, sim, p, dt, fc); sideStep(st, sim, p, ft, dt); shoulder(st, sim, p, ft, dt, cl); // [duelview] 8s
  setBasis(cam, st.yaw + st.lean + st.step + st.wy, st.pitch + st.leanp, st.roll + fc.roll + bank);
  const f = cam.fwd, lk = sim.phase === 'fight' ? st.lock * smooth(0.25, 0.6, Math.abs(st.pitch)) : 0, lf = st.lift * st.wk; // [duelview] on a steep line to the keeper the eye stands off square to the line, not straight above it
  cam.eye[0] = p.pos.x - f[0] * st.back + cam.up[0] * lf * lk + st.lagx;
  cam.eye[1] = p.pos.y - f[1] * st.back + lf * (1 - lk + cam.up[1] * lk) + st.lagy;
  cam.eye[2] = p.pos.z - f[2] * st.back + cam.up[2] * lf * lk + st.lagz;
  if (cl > 0.001) { // [cast] 8r beside her: the way before her is open; on her other side when a wall stands on this one
    st.sdT = (st.sdT || 0) - dt; if (st.sdT <= 0 && W && W.inside) { st.sdT = 0.25; const q = (m) => W.inside(cam.eye[0] + cam.right[0] * 1.7 * m, cam.eye[1], cam.eye[2] + cam.right[2] * 1.7 * m, 0.5); st.sdW = q(1) && !q(-1) ? -1 : 1; }
    const sd = st.sdW || 1; st.sd = st.sd === undefined ? sd : st.sd + (sd - st.sd) * (1 - Math.exp(-2.5 * dt)); const o = NEAR.side * cl * st.sd; cam.eye[0] += cam.right[0] * o; cam.eye[2] += cam.right[2] * o; } // [cast] 8r beside her: the way before her is open
  // [play] talk: low and to the side, both faces in frame (blended in and out)
  const talking = !!(ft && sim.talk && sim.talk.npc && sim.phase !== 'fight');
  if (talking && st.talkId !== sim.talk.npc) { st.talkId = sim.talk.npc; st.talkSide = pickSide(p, ft); pickTall(st, p, ft); }
  if (!talking && st.talk < 0.01) st.talkId = null;
  spring(st, 'talk', talking ? 1 : 0, 3.2, dt);
  if (st.talk > 0.002 && (ft || st.talkLast)) talkView(st, cam, p, ft || st.talkLast);
  if (ft) { const L = st.talkLast || (st.talkLast = { x: 0, y: 0, z: 0 }); L.x = ft.x; L.y = ft.y; L.z = ft.z; }
  // [touch] 8r she sits (sim.touch.rest): the eye comes round low behind her shoulder; it drifts a little and her own look still turns it
  const RS = sim.touch && sim.touch.rest, sits = !!(RS && RS.on); if (!(st.sit >= 0)) st.sit = st.sitv = 0;
  spring(st, 'sit', sits && RS.t > 0.2 ? 1 : 0, sits ? 1.9 : 3.2, dt); if (st.sit > 0.002 && RS) restView(st, cam, p, RS, dt);
  // [feel] impact kicks move the eye (never the aim direction); 7b the tremble too (≤ 4.5 cm at full wind)
  cam.eye[0] += fc.kx + cam.right[0] * ty + cam.up[0] * tp; cam.eye[1] += fc.ky + cam.right[1] * ty + cam.up[1] * tp; cam.eye[2] += fc.kz + cam.right[2] * ty + cam.up[2] * tp;
  avoid(st, cam, p.pos.x, p.pos.y, p.pos.z, dt); if (st.talk < 0.3) keepIn(st, cam, p, dt);
  cam.fov = st.fov + (FE ? FE.K.fovDash * DEG * FE.dash + FE.K.fovPop * DEG * FE.pop * (FE.pop > 0 ? 1 : 0.5) : 0) + fc.zoom + (fc.breath || 0); // [feel] 7b breath: downbeat
  cam.fov = Math.max(30 * DEG, Math.min(100 * DEG, cam.fov));
  st.fovOut = cam.fov; const he = st.heldEye || (st.heldEye = [0, 0, 0]); he[0] = cam.eye[0]; he[1] = cam.eye[1]; he[2] = cam.eye[2];
  return cam;
}
// ------------------------------------------------------------------ [duelview] 8s who is where: the keeper on the picture, tight places
/** 1 on an upright phone (narrower than 0.62 of its height), 0 from 0.9 on. */
const tallOf = (st) => 1 - smooth(0.62, 0.9, st.asp || 1.78), HOV = { back: 0.9, lift: 0.9, more: 1.3, down: 6 * DEG };
const LEAN = { max: 26 * DEG, up: 22 * DEG, out: 0.70, in: 0.50, wait: 0.7, w: 7.4, speed: 70 * DEG };
/** a → b by a spring whose speed is limited. */
function ease(st, k, target, w, dt, vmax) { spring(st, k, target, w, dt); const v = st[k + 'v']; if (Math.abs(v) > vmax) { st[k] -= (v - Math.sign(v) * vmax) * dt; st[k + 'v'] = Math.sign(v) * vmax; } }
/** Not steering for 0.7 s and the keeper outside the middle 70 % of the picture: the VIEW turns toward her round the traveller, ≤ 26° (22° up or down), just far
    enough that she stands at half the way to the rim; ≤ 70°/s; it lets go in the frame the player steers. Never in lanes, encores, talks, under 凝; half with reduced
    motion. The target is what 凝 would hold (`sim.focusTarget`): a fox among her doubles is not given away. */
function lean(st, sim, p, dt, fc) {
  const turned = Math.abs(wrapPi(p.yaw - st.py)) > 1e-5 || (Math.abs(p.pitch - st.pp) > 1e-5 && !(p.relevel > 0)); st.py = p.yaw; st.pp = p.pitch; st.steerT = turned && !p.lock ? 0 : st.steerT + dt;
  const t = sim.phase === 'fight' && !p.lane && !p.lock && !(sim.duel && sim.duel.enc && sim.duel.enc.on) && !(LK.on) && !(fc.cine > 0) && !sim.talk ? sim.focusTarget || (sim.boss && sim.boss.pos) : null; let y = 0, u = 0;
  if (t && st.steerT > LEAN.wait) {
    const T = Math.tan(st.fov / 2), a = Math.max(0.5, Math.min(1.6, st.asp)), cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), dx = t.x - p.pos.x, dz = t.z - p.pos.z, dy = t.y - p.pos.y - st.lift, f = dx * sy + dz * cy + st.back, x = dx * cy - dz * sy, h = Math.hypot(f, x), ax = Math.atan2(x, f), ay = Math.atan2(dy, h) - st.pitch;
    const ox = Math.atan(LEAN.out * T * a), oy = Math.atan(LEAN.out * T), ix = Math.atan(LEAN.in * T * a), iy = Math.atan(LEAN.in * T), A = Math.abs(ax), B = Math.abs(ay); // (a: how much wider than high the picture is, at most 1.6)
    if (A > ox || B > oy) st.leanOn = true; else if (A < ix && B < iy) st.leanOn = false;
    if (st.leanOn) { const k = (1 - smooth(1.9, 2.75, A)) * (WB.feel && WB.feel.settings && WB.feel.settings.reduced ? 0.5 : 1); y = Math.sign(ax) * Math.min(LEAN.max, Math.max(0, A - ix)) * k; u = Math.sign(ay) * Math.min(LEAN.up, Math.max(0, B - iy)) * k * (1 - smooth(1.2, 1.7, A)); const q = Math.hypot(y, u); if (q > LEAN.max * k) { y *= LEAN.max * k / q; u *= LEAN.max * k / q; } }
  } else st.leanOn = false;
  if (!st.leanOn && Math.abs(st.lean) + Math.abs(st.leanp) < 1e-5) { st.lean = st.leanv = st.leanp = st.leanpv = 0; return; }
  const w = turned ? 16 : LEAN.w; ease(st, 'lean', y, w, dt, LEAN.speed); ease(st, 'leanp', u, w, dt, LEAN.speed * 0.7);
}
/** Under 凝 in a duel: the pitch at which the keeper stands in the upper half (0.10 … 0.62 of the way to the top edge), wherever she is; she herself keeps her place in the lower third. */
function lockPitch(st, h, dy) {
  const T = Math.tan(st.fov / 2), B = st.back, L = st.lift, tk = tallOf(st); let th = Math.max(-0.6, Math.min(0.5, Math.atan2(dy * 0.55 - LIFT * 0.4, Math.max(h, 4))));
  for (let i = 0; i < 3; i++) { const s = Math.sin(th), c = Math.cos(th), k = smooth(0.25, 0.6, Math.abs(th)), f = h + c * B + s * L * k, u = dy + s * B - L * (1 - k + c * k), e = Math.atan2(u, Math.max(1, f)), y = Math.tan(Math.max(-1.3, Math.min(1.3, e - th))) / T, w = Math.max(0.10 + 0.06 * tk, Math.min(0.62 - 0.22 * tk, y)); th = Math.max(-0.92, Math.min(0.7, e - Math.atan(w * T))); }
  return th;
}
/** Under 凝: when the two would stand before each other (nearer than 14 % of the picture's width and a figure's height apart), the eye walks slowly round her, ≤ 32°. */
function sideStep(st, sim, p, ft, dt) {
  let want = 0; if (ft && p.lock && sim.phase === 'fight') {
    const T = Math.tan(st.fov / 2), dx = ft.x - p.pos.x, dy = ft.y - p.pos.y, dz = ft.z - p.pos.z, h = Math.hypot(dx, dz), D = Math.hypot(h, dy), y0 = Math.atan2(st.lift, st.back), y1 = Math.atan2(st.lift, st.back + D), gap = (Math.tan(y0) - Math.tan(y1)) / T, need = 1.25 / st.back / T + 1.5 / (st.back + D) / T; // half heights between the two · what two figures take
    const over = smooth(1.12, 0.8, gap / need); if (over > 0 && h > 0.5) { const X = 0.28 * T * Math.min(1.78, st.asp), c = X * (st.back + D) / Math.max(D, 3); want = Math.min(0.56, Math.asin(Math.min(0.9, c))) * over; if (!st.stepS || Math.abs(st.step) < 0.02) { const W = WB.world, q = (m) => { const a = st.yaw + m * want; return W && W.inside && W.inside(p.pos.x - Math.sin(a) * st.back, p.pos.y + st.lift, p.pos.z - Math.cos(a) * st.back, 1); }; st.stepS = q(1) && !q(-1) ? -1 : 1; } want *= st.stepS; }
  }
  if (!want && Math.abs(st.step) < 1e-4) { st.step = st.stepv = 0; return; } ease(st, 'step', want, 1.8, dt, 0.42);
}
/* Tight places (a bell under a rock bridge, a cave, a lane): when the way back from her is shorter than `need`, other seats of the eye are tried 6 times a second —
   lower, higher, round her to either side — and it walks to the one with the most air. */
const SEATS = [0, 1, 0, 0.35, 0, -0.1, 0.6, 1, -0.6, 1, 0.6, 0.35, -0.6, 0.35, 1.15, 0.6, -1.15, 0.6, 1.15, 0, -1.15, 0, 1.9, 0.5, -1.9, 0.5]; // [turn round her, share of the lift] …
function freeWay(st, p, yaw, pitch, lk, cap) {
  const W = WB.world, cp = Math.cos(pitch), x = -Math.sin(yaw) * cp * st.back, z = -Math.cos(yaw) * cp * st.back, h = st.head || 1.2, y = -Math.sin(pitch) * st.back + st.lift * lk - h, l = Math.hypot(x, y, z) || 1, n = Math.min(l, cap); let d = 0.6;
  for (; d < n; d += 0.7) if (W.inside(p.pos.x + x / l * d, p.pos.y + h + y / l * d, p.pos.z + z / l * d, Math.min(0.7, 0.06 + 0.28 * d))) return Math.max(0, d - 0.7); return n;
}
function shoulder(st, sim, p, ft, dt, cl) {
  const W = WB.world; if (!W || !W.inside) return; st.wT -= dt;
  if (st.wT <= 0) { st.wT = 0.16; const need = cl > 0.3 ? 4.6 : 8, yaw = st.yaw + st.lean + st.step;
    if (ft || p.lane || st.pull > 0.9 && freeWay(st, p, yaw, st.pitch, 1, need) >= need - 0.01) { st.wFree += 0.16; if (st.wFree > 0.45 || ft || p.lane) { st.wyT = 0; st.wkT = 1; } }
    else { let best = -1e9, by = 0, bk = 1; st.wFree = 0; const f0 = freeWay(st, p, yaw, st.pitch, 1, need); if (f0 < need * 0.85 || st.wyT || st.wkT !== 1) { for (let i = 0; i < SEATS.length; i += 2) { const a = SEATS[i], k = SEATS[i + 1], v = freeWay(st, p, yaw + a, st.pitch, k, need) - 0.95 * Math.abs(a) * need / 5 - 0.35 * Math.abs(1 - k) + (a === st.wyT && k === st.wkT ? 0.7 : 0); if (v > best) { best = v; by = a; bk = k; } } st.wyT = by; st.wkT = bk; } }
  }
  if (!st.wyT && st.wkT === 1 && Math.abs(st.wy) < 1e-4 && Math.abs(st.wk - 1) < 1e-3) { st.wy = st.wyv = st.wkv = 0; st.wk = 1; return; }
  ease(st, 'wy', st.wyT, 4.5, dt, 2.4); spring(st, 'wk', st.wkT, 4.5, dt);
}
/** Wherever the eye had to go: she stays on the picture (her middle no lower than 0.70 of the way down, 0.54 on an upright phone where the thumbs lie, 0.46 when the eye is near, and 0.62 to either side). The view turns, the eye stays. */
function keepIn(st, cam, p, dt) {
  const e = cam.eye, dx = p.pos.x - e[0], dy = p.pos.y + 0.1 - e[1], dz = p.pos.z - e[2], f = cam.fwd, u = cam.up, r = cam.right, zf = dx * f[0] + dy * f[1] + dz * f[2], yf = dx * u[0] + dy * u[1] + dz * u[2], xf = dx * r[0] + dy * r[1] + dz * r[2], T = Math.tan((st.fovOut || cam.fov) / 2);
  const b = Math.atan2(yf, Math.max(0.05, zf)), lo = -Math.atan((0.46 + (0.24 - 0.16 * tallOf(st)) * smooth(3, 6.5, zf)) * T), a = Math.atan2(xf, Math.max(0.05, Math.hypot(zf, yf))), la = Math.atan(Math.min(0.62, 0.6 * st.asp) * T), dp = b < lo ? b - lo : 0, da = Math.abs(a) > la ? a - Math.sign(a) * la : 0; if (dp || da) setBasis(cam, cam.yaw + da, Math.max(-1.45, cam.pitch + dp), cam.roll);
}
/** How near the eye wants to be (0 today's distance … 1 near): slow, and nothing else asks for the wide view. */
function closeWant(st, sim, p) {
  const c = CHOICE[WB.camera && WB.camera.near] === undefined ? 1 : CHOICE[WB.camera.near];
  return st.slow && sim.phase !== 'fight' && sim.phase !== 'win' && !p.lock && !sim.course && !sim.talk && !p.lane && !p.windOn ? c : 0;
}
const NOFEEL = { fov: 0, rush: 0, low: 0, hold: 0, cine: 0, tremble: 0, kx: 0, ky: 0, kz: 0, roll: 0, zoom: 0, breath: 0 }; // [feel] without WB.feel
/** [feel] 7b lookAt seam: hold `pt` {x,y,z} and the traveller together by `weight` 0..1, eased in over `seconds`; null lets go. */
const LK = { on: null, x: 0, y: 0, z: 0, w: 0, rate: 2 };
function lookAt(pt, weight, seconds) {
  const sec = Math.max(0.1, +seconds || 1.2); LK.rate = 4.6 / sec;
  if (!pt) { LK.on = false; return false; }
  LK.on = true; LK.x = +pt.x || 0; LK.y = +pt.y || 0; LK.z = +pt.z || 0; LK.w = Math.max(0, Math.min(1, weight === undefined ? 0.7 : +weight));
  return true;
}
const REST_LIFT = 0.13;
/** The side with open air for the talk camera (+1 right of the line traveller → partner, −1 left). */
function pickSide(p, ft) {
  const W = WB.world, dx = ft.x - p.pos.x, dz = ft.z - p.pos.z, h = Math.hypot(dx, dz) || 1, rx = dz / h, rz = -dx / h;
  if (!W || !W.blocked) return 1;
  const a = { x: (p.pos.x + ft.x) / 2, y: (p.pos.y + ft.y) / 2 + 0.3, z: (p.pos.z + ft.z) / 2 }, b = { x: 0, y: a.y, z: 0 };
  b.x = a.x + rx * 6; b.z = a.z + rz * 6; if (!W.blocked(a, b, 0.5)) return 1;
  b.x = a.x - rx * 6; b.z = a.z - rz * 6; return W.blocked(a, b, 0.5) ? 1 : -1;
}
/** A tall screen: how far beside the line the eye stands for 13° between the two faces. */
const tallOff = (B, d) => Math.max(1.3, Math.min(5, 0.23 / (1 / B - 1 / (B + d))));
/** … and how far behind her, on which side: the first place with nothing between the eye and either face (else only hers), so that `avoid` need not push the eye onto her back. */
function pickTall(st, p, ft) {
  const W = WB.world; st.talkB = 6.2; if (!W || !W.blocked || !W.inside) return;
  const P = p.pos, dx = ft.x - P.x, dz = ft.z - P.z, d = Math.max(2, Math.hypot(dx, dz)), fx = dx / d, fz = dz / d, a = { x: P.x, y: P.y + 1.2, z: P.z }, b = { x: 0, y: P.y + 1.15, z: 0 }, c = { x: 0, y: 0, z: 0 }, s0 = st.talkSide;
  for (let both = 1; both >= 0; both--) for (const B of [6.2, 5, 4, 3.2]) for (const s of [s0, -s0]) {
    const o = tallOff(B, d); b.x = P.x - fx * B + fz * o * s; b.z = P.z - fz * B - fx * o * s;
    if (W.blocked(a, b, 0.4) || W.inside(b.x, b.y, b.z, 0.9)) continue;
    c.x = b.x + (ft.x - b.x) * 0.86; c.y = b.y + (ft.y - b.y) * 0.86; c.z = b.z + (ft.z - b.z) * 0.86; if (both && W.blocked(b, c, 0.12)) continue;
    st.talkB = B; st.talkTall = s; return;
  }
  st.talkB = 3.2; st.talkTall = s0;
}
const TV = { eye: [0, 0, 0] };
/** Blend the chase eye/basis toward the talk framing by st.talk. */
function talkView(st, cam, p, ft) {
  const hx = p.pos.x, hy = p.pos.y + 0.35, hz = p.pos.z; // traveller's face (sim point ≈ chest)
  const dx = ft.x - hx, dz = ft.z - hz, d = Math.max(2, Math.hypot(dx, dz)), fx = dx / d, fz = dz / d, rx = fz, rz = -fx;
  const mx = (hx + ft.x) / 2, my = (hy + ft.y) / 2, mz = (hz + ft.z) / 2, L = Math.max(5.2, d * 1.3), side = st.talkSide;
  let ex = mx + rx * L * side - fx * d * 0.4, ez = mz + rz * L * side - fz * d * 0.4, ey = my + 0.25;
  const k = st.talk * st.talk * (3 - 2 * st.talk);
  let yaw2 = Math.atan2(mx - ex, mz - ez), pitch2 = Math.atan2(my - 0.1 - ey, Math.hypot(mx - ex, mz - ez));
  if (root.innerHeight > root.innerWidth * 1.2) { const side = st.talkTall || st.talkSide;   // [orch] 8t (first15) a tall screen is too narrow for two faces side by side: from behind her, she on one side of the middle, the other one beyond her on the other, 13° apart; both below the slip of words
    const B = st.talkB || 6.2, o = tallOff(B, d);
    ex = hx - fx * B + rx * o * side; ez = hz - fz * B + rz * o * side; ey = hy + 0.8;
    const f = Math.atan2(fx, fz), a1 = Math.atan2(o, B), a2 = Math.atan2(o, B + d), e1 = Math.atan2(-0.8, B), e2 = Math.max(-0.5, Math.min(0.5, Math.atan2(ft.y - ey, B + d))); yaw2 = f - side * (a1 + a2) / 2; pitch2 = (e1 + e2) / 2 + 0.06;
  }
  const yaw = st.yaw + wrapPi(yaw2 - st.yaw) * k, pitch = st.pitch + (pitch2 - st.pitch) * k;
  TV.eye[0] = cam.eye[0] + (ex - cam.eye[0]) * k; TV.eye[1] = cam.eye[1] + (ey - cam.eye[1]) * k; TV.eye[2] = cam.eye[2] + (ez - cam.eye[2]) * k;
  setBasis(cam, yaw, pitch, st.roll * (1 - k));
  cam.eye[0] = TV.eye[0]; cam.eye[1] = TV.eye[1]; cam.eye[2] = TV.eye[2];
}

/** [touch] 8r She sits: 4.6 m behind her shoulder, a hand above her hat, past her at what she looks at; a slow drift of 4°. She sits at a third of the picture's width, on a tall screen too.
    The side is the open one (rest.side, chosen by WB.touch). */
const RA = { x: 0, y: 0, z: 0 }, RB = { x: 0, y: 0, z: 0 };
function restView(st, cam, p, R, dt) {
  const FS = WB.feel && WB.feel.settings; if (!(FS && (FS.reduced || FS.calm))) st.sitT = (st.sitT || 0) + dt; else st.sitT = st.sitT || 0; st.sitSide = R.side || 1;
  const asp = root.innerWidth && root.innerHeight ? root.innerWidth / root.innerHeight : 1.78, half = Math.atan(Math.tan(st.fov / 2) * asp), off = Math.min(0.34, half * 0.4) * st.sitSide;
  const a = p.yaw + off * (1 + 0.2 * Math.sin(st.sitT * 0.16)), up = Math.max(-0.35, Math.min(0.5, p.pitch)), k = smooth(0, 1, st.sit);
  if (st.sit < 0.01) st.sitN = 0; if (!((st.sitN = (st.sitN || 0) + 1) % 20 - 1)) { // three times a second: nearer when something stands close behind her, higher over rising ground
    const W = WB.world; let d = 4.6; RA.x = p.pos.x; RA.y = p.pos.y + 0.5; RA.z = p.pos.z;
    for (; d > 1.9; d -= 0.6) { RB.x = p.pos.x - Math.sin(a) * d; RB.z = p.pos.z - Math.cos(a) * d; RB.y = p.pos.y + 0.36 - up * d * 0.33; if (!W || !W.blocked || !W.blocked(RA, RB, 0.35)) break; }
    const g = W && W.surface ? W.surface(RB.x, RB.z, RB.y + 1.6) : null; st.sitWant = d; st.sitLift = g ? Math.max(0, g.y + 0.75 - RB.y) : 0; if (st.sitN === 1) { st.sitD = d; st.sitH = st.sitLift; } }
  st.sitD += (st.sitWant - st.sitD) * Math.min(1, dt * 2.5); st.sitH += (st.sitLift - st.sitH) * Math.min(1, dt * 2.5);
  const ex = p.pos.x - Math.sin(a) * st.sitD, ez = p.pos.z - Math.cos(a) * st.sitD, ey = p.pos.y + 0.36 - up * st.sitD * 0.33 + st.sitH, yaw2 = p.yaw + off * 0.12, pitch2 = 0.02 + up * 0.9;
  const yaw = st.yaw + wrapPi(yaw2 - st.yaw) * k, pitch = st.pitch + (pitch2 - st.pitch) * k;
  TV.eye[0] = cam.eye[0] + (ex - cam.eye[0]) * k; TV.eye[1] = cam.eye[1] + (ey - cam.eye[1]) * k; TV.eye[2] = cam.eye[2] + (ez - cam.eye[2]) * k;
  setBasis(cam, yaw, pitch, st.roll * (1 - k)); cam.eye[0] = TV.eye[0]; cam.eye[1] = TV.eye[1]; cam.eye[2] = TV.eye[2];
}

WB.camera = { create, update, spring, lookAt, LEAN, HOV, BASE_FOV, BACK, LIFT, NEAR, near: 'near' };
})(typeof globalThis !== 'undefined' ? globalThis : this);
