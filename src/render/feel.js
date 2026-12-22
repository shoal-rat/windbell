/* WB.feel — the feel in the hands (owner: stage). Slot `feel`. Numbers first, paper second. docs/api/feel.md.
   One number drives the sense of speed: `rush` 0..1 from speed (cruise ≈ 0.05, full wind ≈ 0.7, ground effect / lane 1).
   Per frame `tick(frame)` (called by WB.camera before the camera is built, idempotent per frame):
     · rush, dash envelope, wind pop, impact impulses from `frame.events` (skim / strike / cancel / hit / bell / harmony /
       song.end / dash / wind.up / wind.down) → the camera numbers in `WB.feel.cam` and the lens numbers in `WB.feel.post`
     · settings: 镜头震动 `shake` and 闪烁 `flash` (WB.save.settings, bool or 0..1) and prefers-reduced-motion
   Impact is drawn, never simulated: hit-stop = `hold` (the camera stays rigid, the traveller's pose is frozen) — the sim and the
   song never pause. The gear change is an event (up: 80 ms squeeze, then the pop; down: the strips slacken first, the FOV last) ·
   a near pass within 12 m is heard (WB.audio.sfx 'pass') · the strike has three answers (妙 hold + rays, 准 a contact without hold,
   散 an honest miss) and a swing of her arm · a streak grows (3 · 8 · 16 · 32: `F.streak` layers) and falls away with a sigh ·
   对消 rides a wave (`F.wave` {x,y,z,t0,v,n}: read by fx.js, kick and rumble end on the last pop) · a closed 风环 draws the lens in
   and sweeps out on the next beat · on the downbeat of a duel the view breathes in (≤ 0.4°).
   Drawn (cut-outs of WB.fxPaper, no program of its own): curled strips of wind at the picture's rim · the dash: a fan of nine
   speed strips, a cut ring, three flat silhouettes of her that turn away like cards · a crêpe wrap round her while she cannot be
   hurt · chips when she cuts the air beside a rock. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view;
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ tunables (live)
const K = {
  rushLo: 24, rushHi: 47, rushUp: 4.5, rushDown: 1.6,         // m/s → rush; rates /s (fast in, soft settle)
  fovRush: 18, fovDash: 6, fovPop: 3, fovHarmony: -2,         // degrees
  dashIn: 0.06, dashOut: 0.55,                                 // s
  tremble: 0.045,                                              // m of eye shiver at rush 1 (∝ rush²; 7b: the eye, not the angle)
  squeeze: 0.08, fovSqueeze: -1.5,                             // 7b wind up: s of compression, degrees
  wave: { miao: 9, zhun: 6, v: 60, cap: 0.18 },                // 7b 对消 wave: pulse radius m (beat.js), speed m/s, cap s
  breath: -0.4,                                                // 7b downbeat breath, degrees (duel only)
  streak: [3, 8, 16, 32],                                      // 7b combo thresholds of the streak layers
  hold: { skim: 0.08, miao: 0.05, ring: 0.05, ringBeat: 0.07, bump: 0.06 }, // s (≤ 80 ms); [arts] 8r ring: through the tissue of a hoop
  cine: 0.6,                                                   // s of slow camera on the keeper after song.end
};

// ------------------------------------------------------------------ public state
const cam = { fov: 0, rush: 0, low: 0, hold: 0, cine: 0, tremble: 0, kx: 0, ky: 0, kz: 0, roll: 0, zoom: 0, shake: 1, breath: 0 };
const post = { on: 0, rush: 0, flown: 0, her: 0.1, cx: 0.5, cy: 0.5, lx: 0.5, ly: 0.5, punch: 0, chroma: 0, lines: 0, desat: 0, vig: 0, ring: 0, ringA: 0, breath: 0, gold: 0 };
const F = {
  K, cam, post, rush: 0, dash: 0, pop: 0, hold: 0, harmony: 0, frame: -1,
  wave: null, streak: 0, swing: 0, swingK: '',                                    // 7b: 对消 wave · streak layers 0..4 · strike swing
  settings: { shake: 1, flash: 1, blur: 1, reduced: false, calm: false },
  stats: { streaks: 0, ghosts: 0, draws: 0, ms: 0 },
  tick, figure, fire, rumble: null,
  debug: { noPost: false, noDraw: false, noChroma: false, still: false },        // A/B switches for tools
};
WB.feel = F;

// ------------------------------------------------------------------ settings (cheap: re-read twice a second)
let setT = 1e9, mq = null;
function readSettings(dt) {
  setT += dt;
  if (setT < 0.5) return;
  setT = 0;
  let s = null;
  try { s = (WB.game && WB.game.settings && WB.game.settings()) || (WB.save && WB.save.settings && WB.save.settings()) || null; } catch (e) { s = null; }
  const num = (v) => (v === false ? 0 : v === true || v === undefined || v === null ? 1 : clamp(Number(v) || 0, 0, 1));
  F.settings.shake = s ? num(s.shake) : 1;
  F.settings.flash = s ? num(s.flash) : 1;
  F.settings.blur = s ? num(s.blur) : 1; // [orch] 9 0 off · 0.5 light · 1
  F.settings.calm = !!(s && s.calm);
  try { if (!mq && root.matchMedia) mq = root.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { mq = null; }
  F.settings.reduced = !!(mq && mq.matches);
}

// ------------------------------------------------------------------ impulses
// kick: damped spring on the eye offset (world m) — moves the eye, never the aim direction
const kick = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, vr: 0 };
let dashT = 9, popV = 0, zoomV = 0, linesV = 0, chromaV = 0, desatV = 0, vigV = 0, ringT = 9, harmonyT = 9, cineV = 0, holdV = 0;
let airCut = 0;
let sqT = 9, slack = 0, loopRingAt = -1, ringAmp = 1, waveKickT = -1, waveKickM = 0, comboWas = 0, focusWas = false, passT = 9, swingT = 9, wrapT = 9; // 7b
const waveO = { x: 0, y: 0, z: 0, t0: -9, v: 60, n: 0 };
let lastStrike = '', viewT = 0;
const evq = [];                                     // events injected by fire() (debug pages)
function fire(ev) { if (evq.length < 32) evq.push(String(ev)); }
function impulse(x, y, z, roll) {
  const k = cam.shake;
  kick.vx += x * k; kick.vy += y * k; kick.vz += z * k; kick.vr += roll * k;
}
function stepKick(dt) {
  const w = 17, z = 0.42, wr = 15;
  kick.vx += (-w * w * kick.x - 2 * z * w * kick.vx) * dt; kick.x += kick.vx * dt;
  kick.vy += (-w * w * kick.y - 2 * z * w * kick.vy) * dt; kick.y += kick.vy * dt;
  kick.vz += (-w * w * kick.z - 2 * z * w * kick.vz) * dt; kick.z += kick.vz * dt;
  kick.vr += (-wr * wr * kick.r - 2 * 0.4 * wr * kick.vr) * dt; kick.r += kick.vr * dt;
}
/** [arts] 8r a weight that lands (k 0..1): fx-moments calls it for a landing, a pull-out, a cloud torn open. */
F.bump = (k) => { if (!F.settings.reduced) holdV = Math.max(holdV, K.hold.bump * k); zoomV = Math.max(zoomV, 1.6 * k); impulse(0, -4.5 * k, 0, (Math.random() < 0.5 ? -1 : 1) * 0.4 * k); rumble(0.7 * k, 0.4 * k, 80 + 120 * k); };
function rumble(strong, weak, ms) { if (F.settings.shake > 0 && WB.input && WB.input.rumble) WB.input.rumble(strong, weak, ms); }

let tissueT = -9; // [arts] 8r the last held ring: a row of small rings (the lantern lane) holds the breath once, not at each
function onEvent(ev, s, p) {
  const c = ev.indexOf(':'), id = c < 0 ? ev : ev.slice(0, c);
  const vx = p ? p.vel.x : 0, vy = p ? p.vel.y : 0, vz = p ? p.vel.z : 0, sp = Math.hypot(vx, vy, vz) || 1;
  switch (id) {
    case 'ring': { const on = s && s.beat && s.beat.on ? s.beat.pulse > 0.55 : (+ev.slice(ev.lastIndexOf(':') + 1) & 3) === 3, clk = s ? s.clock || 0 : 0, h = F.settings.reduced || Math.abs(clk - tissueT) < 0.7 ? 0 : on ? K.hold.ringBeat : K.hold.ring; if (h) tissueT = clk; holdV = Math.max(holdV, h); zoomV = Math.min(zoomV, on ? -2.4 : -1.7); linesV = Math.max(linesV, on ? 0.5 : 0); impulse(vx / sp * 5, 0.5, vz / sp * 5, (Math.random() < 0.5 ? -1 : 1) * 0.3); rumble(on ? 0.6 : 0.4, 0.5, on ? 120 : 90); break; } // [arts] 8r
    case 'dash': dashT = 0; ghostStart(); ringStart(p); impulse(-vx / sp * 2.2, 0, -vz / sp * 2.2, 0); rumble(0.25, 0.5, 90); break;
    case 'wind.up': sqT = 0; rumble(0.1, 0.35, 120); break;                  // 7b squeeze first; the pop and the streaks at +80 ms
    case 'wind.down': slack = 1; popV = Math.min(popV, -0.25); break;         // 7b the streaks let go first, the FOV settles last
    case 'skim': holdV = Math.max(holdV, K.hold.skim); linesV = 1; chromaV = 1; zoomV = -2.2; impulse(vx / sp * 9, 1.5, vz / sp * 9, (Math.random() < 0.5 ? -1 : 1) * 0.5); rumble(1, 0.8, 220); break;
    case 'strike': {
      const k = ev.slice(c + 1);
      const L = F.streak, g = 1 + 0.18 * L;                                   // 7b a streak grows the answer
      lastStrike = k; swingT = 0; F.swingK = k;
      if (k === 'miao') { holdV = Math.max(holdV, K.hold.miao); zoomV = -1.4 * g; linesV = Math.max(linesV, Math.min(1, 0.45 * g)); chromaV = Math.max(chromaV, 0.45); rumble(0.45, 0.6, 70); }
      else if (k === 'zhun') { zoomV = Math.min(zoomV, -0.8 * g); linesV = Math.max(linesV, 0.22 * g); chromaV = Math.max(chromaV, 0.18); rumble(0.18, 0.4, 50); } // 7b a contact of its own: small rays, no hold
      else if (k === 'san') { zoomV = Math.max(zoomV, 0.55); impulse(vx / sp * 0.6, -0.25, vz / sp * 0.6, 0); rumble(0.05, 0.15, 40); } // 7b an honest miss: the view overshoots, nothing lights
      break;
    }
    case 'cancel': {
      // 7b the cancels pop outward as a wave from her strike (fx-bullets reads F.wave); the kick and the rumble end on the last pop
      const n = Math.max(1, parseInt(ev.slice(c + 1), 10) || 1), m = Math.log(1 + n) * 0.9;
      const r = lastStrike === 'miao' ? K.wave.miao : K.wave.zhun, dur = Math.min(K.wave.cap, r / K.wave.v);
      waveO.x = p.pos.x; waveO.y = p.pos.y; waveO.z = p.pos.z; waveO.t0 = viewT; waveO.v = K.wave.v; waveO.n = n; F.wave = waveO;
      waveKickT = dur; waveKickM = m;
      chromaV = Math.max(chromaV, Math.min(0.5, 0.08 * Math.log(1 + n)));
      rumble(Math.min(0.8, 0.12 * m + 0.1), Math.min(0.7, 0.25 + 0.05 * m), Math.round(dur * 1000 + 60)); break;
    }
    case 'loop': zoomV = Math.min(zoomV, -1.2); loopRingAt = s && s.beat && s.beat.on ? 1 : 0; if (!loopRingAt) { ringT = 0; ringAmp = 0.5; } rumble(0.2, 0.4, 80); break; // 7b the ring snaps shut
    case 'bomb': zoomV = Math.max(zoomV, 2); ringT = 0; ringAmp = 1; impulse(0, -1.5, 0, 0); rumble(0.7, 0.7, 300); break; // 7b
    case 'enc': if (ev.slice(c + 1) === 'miao') { linesV = Math.max(linesV, 0.3); zoomV = Math.min(zoomV, -0.6); } else if (ev.slice(c + 1) !== 'san') zoomV = Math.min(zoomV, -0.3); break; // 7b 循音 note
    case 'encore.full': ringT = 0; ringAmp = 0.8; linesV = Math.max(linesV, 0.6); rumble(0.3, 0.5, 160); break; // 7b
    case 'hit': wrapT = 0; desatV = 0.5; vigV = 0; impulse(-vx / sp * 4, 2.5, -vz / sp * 4, (Math.random() < 0.5 ? -1 : 1) * 1.2); zoomV = 1.5; rumble(0.9, 0.5, 260); break;
    case 'bell': case 'bell.ring': ringT = 0; ringAmp = 1; rumble(0.2, 0.3, 140); break;
    case 'harmony': harmonyT = 0; rumble(0.4, 0.4, 200); break;
    case 'song.end': cineV = K.cine; break;
    case 'fall': cineV = 0; holdV = 0; break;
    default: break;
  }
}

// ------------------------------------------------------------------ per frame (called by WB.camera.update; idempotent)
const scr = { x: 0, y: 0 };
function toScreen(vp, x, y, z, w, out) {
  const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12] * w, cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13] * w;
  const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15] * w;
  if (cw <= 1e-4) return false;
  out.x = cx / cw * 0.5 + 0.5; out.y = cy / cw * 0.5 + 0.5; return true;
}
function tick(frame) {
  if (!frame || frame.index === F.frame) return;
  F.frame = frame.index;
  const dt = F.debug.still ? 0 : Math.max(0, Math.min(0.1, frame.dt || 0)), s = frame.sim, ui = frame.ui || {}; // debug.still: hold every envelope (screenshots)
  readSettings(dt);
  viewT = frame.time || 0;
  const st = F.settings, reduce = st.reduced ? 0.4 : 1;
  cam.shake = st.shake * reduce;
  const p = s && s.p && !ui.menu && !ui.photo ? s.p : null;
  const ev = frame.events || [];
  if (p) {
    for (let i = 0; i < ev.length; i++) onEvent(ev[i], s, p);
    for (let i = 0; i < evq.length; i++) onEvent(evq[i], s, p);
  }
  evq.length = 0;
  // 7b streak layers: 3 · 8 · 16 · 32 妙/准 in a row; a broken streak of ≥ 8 sighs (two falling notes) and the layers fall over a beat
  const combo = p ? p.combo || 0 : 0, KS = K.streak;
  const layers = combo >= KS[3] ? 4 : combo >= KS[2] ? 3 : combo >= KS[1] ? 2 : combo >= KS[0] ? 1 : 0;
  if (layers >= F.streak) F.streak = layers; else F.streak = Math.max(layers, F.streak - dt / Math.max(0.3, s && s.beat && s.beat.len ? s.beat.len : 0.5) * 4);
  if (p && combo < comboWas && comboWas >= KS[1] && WB.audio && WB.audio.sfx) WB.audio.sfx('streak.break', { n: comboWas });
  comboWas = combo;
  // 7b focus: the air quiets; letting go rushes it back
  const foc = !!(ui && ui.focus) && !!p;
  if (focusWas && !foc && p) { burst = Math.max(burst, 0.7); if (WB.audio && WB.audio.sfx) WB.audio.sfx('focus.off'); }
  focusWas = foc;
  // 7b the wave's kick and its end
  if (waveKickT >= 0) { waveKickT -= dt; if (waveKickT < 0) { const a = rnd() * TAU, m = waveKickM; impulse(Math.cos(a) * m, Math.sin(a) * m * 0.6 - 0.3 * m, Math.sin(a) * m, 0); zoomV = Math.min(zoomV, -0.25 * m); } }
  if (F.wave && viewT - F.wave.t0 > K.wave.cap + 0.1) F.wave = null;
  // 7b gear up: squeeze for 80 ms, then the release with the pop and the burst of streaks
  if (sqT < 1) { sqT += dt; if (sqT >= K.squeeze && sqT - dt < K.squeeze) { popV = 1; burst = 1; } }
  slack *= Math.exp(-dt / 0.35);
  // 7b a 风环 closed in a duel: the sweep outward on the next beat
  if (loopRingAt > 0 && s && s.beat && s.beat.pulse > 0.98) { loopRingAt = -1; ringT = 0; ringAmp = 0.5; }
  swingT += dt; F.swing = swingT;
  wrapT += dt;
  // rush
  const speed = p ? (p.speed !== undefined ? p.speed : Math.hypot(p.vel.x, p.vel.y, p.vel.z)) : 0;
  let target = p && p.dashLeft > 0 ? F.rush : clamp((speed - K.rushLo) / (K.rushHi - K.rushLo), 0, 1);
  if (p && p.lane) target = 1;
  if (frame.sim && frame.sim.frozen) target = F.rush;
  const rate = target > F.rush ? K.rushUp : K.rushDown;
  F.rush += (target - F.rush) * (1 - Math.exp(-rate * dt));
  if (!p) F.rush *= Math.exp(-6 * dt);
  // envelopes
  dashT += dt;
  F.dash = dashT < K.dashIn ? smooth(0, K.dashIn, dashT) : Math.exp(-(dashT - K.dashIn) / (K.dashOut * 0.4));
  if (F.dash < 0.002) F.dash = 0;
  popV *= Math.exp(-dt / 0.35); F.pop = sqT < K.squeeze ? K.fovSqueeze / K.fovPop * smooth(0, 0.03, sqT) : popV; // 7b squeeze then pop
  zoomV *= Math.exp(-dt / 0.09);
  linesV *= Math.exp(-dt / 0.12); chromaV *= Math.exp(-dt / 0.14);
  desatV *= Math.exp(-dt / 0.35); vigV *= Math.exp(-dt / 0.45);
  ringT += dt; harmonyT += dt;
  holdV = Math.max(0, holdV - dt); F.hold = holdV;
  cineV = Math.max(0, cineV - dt);
  airCut *= Math.exp(-dt / 0.1);
  stepKick(dt);
  // harmony: the frame opens (FOV −2° then eases back over ≈ 1.6 s), the light breathes on each downbeat
  const hOn = p && (p.harmony || 0) > 0 ? 1 : 0;
  F.harmony += (hOn - F.harmony) * (1 - Math.exp(-3 * dt));
  const hOpen = harmonyT < 1.6 ? Math.sin(Math.min(1, harmonyT / 0.25) * Math.PI / 2) * Math.exp(-Math.max(0, harmonyT - 0.25) / 0.45) : 0;
  const beat = s && s.beat && s.beat.on !== false ? s.beat : null;
  // camera numbers
  cam.rush = F.rush; cam.low = p ? p.low || 0 : 0; cam.hold = holdV; cam.cine = cineV > 0 ? cineV / K.cine : 0;
  cam.fov = (K.fovRush * F.rush + K.fovHarmony * hOpen) * DEG;   // sprung by the camera; dash + pop are added unsprung there
  cam.zoom = zoomV * DEG * Math.max(0.35, st.flash);
  cam.tremble = K.tremble * F.rush * F.rush * cam.shake;
  // 7b the view breathes in on the downbeat of a duel (chart clock); off under calm and reduced motion
  cam.breath = beat && s.phase === 'fight' && !st.calm && !st.reduced ? K.breath * DEG * (beat.down || 0) : 0;
  // eye offset clamped to 0.1 m (≤ 1 px at a 60 m aim point); the rest of an impact goes into roll and zoom (centre-fixed)
  const km = Math.hypot(kick.x, kick.y, kick.z), kc = km > 0.1 ? 0.1 / km : 1;
  cam.kx = kick.x * kc; cam.ky = kick.y * kc; cam.kz = kick.z * kc; cam.roll = clamp(kick.r * 0.6, -0.03, 0.03);
  // lens numbers (post); off on low (FOV and streaks only)
  const low = !frame.q || frame.q.index === 0;
  const fl = st.flash * reduce;
  post.on = low || F.debug.noPost ? 0 : 1;
  // [orch] 9 how much of the streaks (in a duel half: the shots are to be read), how far she flies while the shutter is open (1/125 s), how tall she stands on the picture
  post.rush = low ? 0 : clamp(F.rush * 0.9 + F.dash * 0.35, 0, 1) * st.blur * (st.reduced ? 0.5 : 1) * (s && s.phase === 'fight' ? 0.5 : 1); post.flown = Math.min(speed, 70) * 0.008;
  post.chroma = low || F.debug.noChroma ? 0 : clamp(Math.max(0, F.rush - 0.85) * 0.8 + F.dash * 0.5 + chromaV, 0, 1) * fl;
  post.lines = 0;                                                                          // the rays of a hit are cut from card now: focusCuts()
  post.desat = low ? 0 : desatV * Math.max(0.5, fl);
  post.vig = low ? 0 : vigV * 0.8 + F.dash * 0.25 + Math.max(0, F.rush - 0.7) * 0.4;
  post.ring = ringT < 1.8 ? ringT / 1.8 : 0; post.ringA = low || ringT >= 1.8 ? 0 : Math.sin(Math.PI * ringT / 1.8) * fl * ringAmp;
  post.breath = low || !beat || !hOn ? 0 : (beat.down || 0) * fl;
  post.gold = F.harmony;
  // blur centre = vanishing point of the motion; lines / ring centre = the traveller
  const vp = frame.viewProj || (V && V.camera && V.camera.viewProj);
  if (p && vp && speed > 2) {
    if (toScreen(vp, p.vel.x, p.vel.y, p.vel.z, 0, scr)) { post.cx += (clamp(scr.x, 0.1, 0.9) - post.cx) * Math.min(1, dt * 8); post.cy += (clamp(scr.y, 0.1, 0.9) - post.cy) * Math.min(1, dt * 8); }
  } else { post.cx += (0.5 - post.cx) * Math.min(1, dt * 4); post.cy += (0.5 - post.cy) * Math.min(1, dt * 4); }
  if (p && vp && toScreen(vp, p.pos.x, p.pos.y, p.pos.z, 1, scr)) { post.lx = clamp(scr.x, -0.2, 1.2); post.ly = clamp(scr.y, -0.2, 1.2); const E = V.camera.eye, q = Math.hypot(p.pos.x - E[0], p.pos.y - E[1], p.pos.z - E[2]); post.her = clamp(0.8 / Math.max(1, q) / Math.tan((V.camera.fov || 1) / 2), 0.05, 0.4); }
  post.punch = Math.max(linesV, chromaV);
  F.post = post;
}

// ------------------------------------------------------------------ the traveller (actors hook: cloth snap, hat tilt, dash tuck)
let flutterT = 0;
function figure(f, c) {
  const p = c && c.p; if (!f || !p) return;
  const r = F.rush, dt = c.dt || 0;
  flutterT += dt * (8 + 14 * r);
  // the air she cuts through: stronger and gusting at speed → robe and scarf stream and snap
  const g = 0.35 * r + 0.6 * F.dash, sn = Math.sin(flutterT) * 0.6 + Math.sin(flutterT * 2.37 + 1.3) * 0.4;
  if (!p.stage) { f.air[0] = -p.vel.x * g * (1 + 0.25 * sn); f.air[1] = -p.vel.y * g * 0.5 + 2.5 * r * sn; f.air[2] = -p.vel.z * g * (1 + 0.25 * sn); }
  const T = f.type, ni = T && T.nameIdx;
  if (!ni) return;
  const hat = ni.hat, ch = ni.chest;
  if (hat !== undefined) { f.E[hat * 3] += -0.18 * r - 0.12 * F.dash + 0.03 * sn * r; f.E[hat * 3 + 2] += 0.04 * sn * r; }
  if (ch !== undefined) f.E[ch * 3] += -0.18 * F.dash - 0.06 * r;
  // 7b the strike in her arm: a 2-frame gather, the sweep through, the follow-through (散: overshoots and comes back late)
  const ua = ni.uarmR, fa = ni.farmR;
  if (ua !== undefined && swingT < 0.45) {
    const k = F.swingK === 'san' ? 1.35 : F.swingK === 'miao' ? 1 : 0.8, u = swingT;
    const sw = u < 0.033 ? -0.35 * (u / 0.033) : u < 0.12 ? -0.35 + 1.25 * k * smooth(0.033, 0.12, u) : (-0.35 + 1.25 * k) * (1 - smooth(0.12, F.swingK === 'san' ? 0.45 : 0.32, u));
    f.E[ua * 3] += -sw * 0.9; f.E[ua * 3 + 2] += sw * 0.35; f.rate[ua] = 26;
    if (fa !== undefined) { f.E[fa * 3] += -sw * 0.4; f.rate[fa] = 22; }
  }
}

// ------------------------------------------------------------------ paper in the wind (WB.fxPaper: all put during update, drawn by fx.js)
const FP = WB.fxPaper || null, ID = FP ? FP.ID : null, RIM = [6, 8, 10, 12];           // strips alive at full wind, by tier ([arts] 8r fewer: the wide cards of fx-moments carry the speed)
const AIR_N = 22, air = { x: new Float32Array(AIR_N), y: new Float32Array(AIR_N), z: new Float32Array(AIR_N), age: new Float32Array(AIR_N), life: new Float32Array(AIR_N), k: new Float32Array(AIR_N), on: new Uint8Array(AIR_N) };
let passGap = 9, burst = 0, rngS = 0x9e3779b9;
const rnd = () => { rngS ^= rngS << 13; rngS ^= rngS >>> 17; rngS ^= rngS << 5; return (rngS >>> 0) / 4294967296; };
// the dash: where it began, which way; three silhouettes left behind
const dashO = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, age: 9 }, NG = 3, ghosts = []; for (let i = 0; i < NG; i++) ghosts.push({ age: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, roll: 0 });
let ghostLeft = 0, ghostAcc = 0, ghostNext = 0;
function ghostStart() { ghostLeft = 0.2; ghostAcc = 1; ghostNext = 0; }
function ringStart(p) {
  if (!p) return; const sp = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1, d = p.lastDir && (p.lastDir.x || p.lastDir.y || p.lastDir.z) ? p.lastDir : null;
  dashO.x = p.pos.x; dashO.y = p.pos.y; dashO.z = p.pos.z; dashO.age = 0; dashO.nx = d ? d.x : p.vel.x / sp; dashO.ny = d ? d.y : p.vel.y / sp; dashO.nz = d ? d.z : p.vel.z / sp;
}
const CUT = { x: 0, y: 0, z: 0, hit: false, nx: 0, ny: 0, nz: 0, floor: false }, probe = { x: 0, y: 0, z: 0 };
const GP = [0, 0, 0]; let tier = 2, WHITE = 0, WIND = 0, WINDD = 0, WAY = 0, WAYD = 0, lastAir = 0;

function update(frame) {
  const t0 = performance.now(); tick(frame);                                              // normally already run by the camera this frame
  const s = frame.sim, p = s && s.p && !(frame.ui && (frame.ui.menu || frame.ui.photo)) ? s.p : null, dt = F.debug.still ? 0 : Math.max(0, Math.min(0.1, frame.dt || 0)), frozen = !!(s && s.frozen);
  const sp = p ? Math.hypot(p.vel.x, p.vel.y, p.vel.z) : 0, draw = !!FP && !F.debug.noDraw;
  if (FP) { FP.begin(frame); if (!WHITE) { WHITE = FP.col('white'); WIND = FP.col('wind'); WINDD = FP.col('windD'); WAY = FP.col('way'); WAYD = FP.col('wayD'); GP[0] = WIND; GP[1] = WHITE; GP[2] = WAY; } }
  if (draw) { rimStrips(frame, p, sp, dt, frozen); dashPaper(p, dt, frozen); wrap(p); focusCuts(frame); }
  nearPass(p, sp, dt, frozen); burst *= Math.exp(-dt / 0.25); F.stats.ms = F.stats.ms * 0.9 + (performance.now() - t0) * 0.1;
}
/** Curled strips that hang in the air and slide past at the picture's rim: she flies through them; none near the centre. */
function rimStrips(frame, p, sp, dt, frozen) {
  const vx = p ? p.vel.x : 0, vy = p ? p.vel.y : 0, vz = p ? p.vel.z : 0, c = V.camera, e = c.eye, fw = c.fwd, rt = c.right, up = c.up, n = RIM[tier] || 18, want = Math.round(n * clamp(F.rush * 1.1 + F.dash * 0.4 + burst * 0.5, 0, 1)), tanH = Math.tan((c.fov || 1) / 2), asp = frame.width && frame.height ? frame.width / frame.height : 16 / 9; let live = 0;
  for (let i = 0; i < n; i++) if (air.on[i]) live++;
  for (let i = 0; i < n; i++) {
    if (air.on[i]) { if (!frozen) air.age[i] += dt; const zf = (air.x[i] - e[0]) * fw[0] + (air.y[i] - e[1]) * fw[1] + (air.z[i] - e[2]) * fw[2]; if (air.age[i] > air.life[i] || zf < 2 || (live > want && air.age[i] > 0.2 && rnd() < dt * 4)) { air.on[i] = 0; live--; } }
    if (!air.on[i] && live < want && p && sp > 8 && rnd() < dt * 9) { const z = 16 + 40 * rnd(), a = rnd() * TAU, rho = 0.66 + 0.42 * rnd(), hx = Math.cos(a) * rho * tanH * asp * 0.92 * z, hy = Math.sin(a) * rho * tanH * z; air.x[i] = e[0] + fw[0] * z + rt[0] * hx + up[0] * hy; air.y[i] = e[1] + fw[1] * z + rt[1] * hx + up[1] * hy; air.z[i] = e[2] + fw[2] * z + rt[2] * hx + up[2] * hy; air.age[i] = 0; air.life[i] = 0.8 + 0.8 * rnd(); air.k[i] = rnd(); air.on[i] = 1; live++; }
    if (!air.on[i] || sp < 1) continue;
    const u = smooth(0, 0.2, air.age[i]) * (1 - smooth(air.life[i] - 0.25, air.life[i], air.age[i])) * (1 - 0.7 * slack), dx = air.x[i] - e[0], dy = air.y[i] - e[1], dz = air.z[i] - e[2], d = Math.hypot(dx, dy, dz), L = Math.min((1.8 + 0.085 * sp) * (0.7 + 0.6 * air.k[i]), d * 0.32) * u; if (L < 0.1) continue;
    FP.alongEye(vx, vy, vz, air.x[i], air.y[i], air.z[i]); FP.put(ID.wisp, air.x[i], air.y[i], air.z[i], L, WHITE, i & 1 ? WINDD : WIND, 0, 0.35, 0, air.k[i] < 0.5 ? -1 : 1);   // the curl rolls to either hand
  }
  F.stats.streaks = live;
}
/** The rays of a hit: long wedges cut from card come in from the picture's rim, point at her, and are gone within 200 ms. */
function focusCuts(frame) {
  const L = linesV * F.settings.flash; if (L < 0.07) return; const c = V.camera, D = 3.2, h = Math.tan((c.fov || 1) / 2) * D, asp = frame.width && frame.height ? frame.width / frame.height : 16 / 9, n = tier ? 14 : 8, ox = (post.lx - 0.5) * 2 * asp * 0.6, oy = (post.ly - 0.5) * 2 * 0.6, e = c.eye, seed = Math.floor(viewT / 0.066);
  for (let i = 0; i < n; i++) {
    const v = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453, r = v - Math.floor(v), a = (i + 0.7 * r) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), R1 = Math.hypot(asp, 1) * 1.04, R0 = R1 * (1 - (0.24 + 0.2 * r) * Math.min(1, 0.4 + L));
    const x1 = ox + ca * R1, y1 = oy + sa * R1, x0 = ox + ca * R0, y0 = oy + sa * R0, q = (x, y, k) => e[k] + c.fwd[k] * D + (c.right[k] * x + c.up[k] * y) * h;
    FP.rib(q(x1, y1, 0), q(x1, y1, 1), q(x1, y1, 2), (0.016 + 0.02 * r) * h * Math.min(1, L * 2), q(x0, y0, 0), q(x0, y0, 1), q(x0, y0, 2), 0, 0, 0, 0, 0, 0, 0, 0, 1, i % 3 === 1 ? WAY : WHITE, WIND, 0.5, 0);
  }
}
/** The dash: nine strips fan out behind her, a cut ring opens round the axis, three cards of her stay behind and turn away. */
function dashPaper(p, dt, frozen) {
  if (!frozen) dashO.age += dt;
  if (dashO.age < 0.42 && p) {
    const k = dashO.age / 0.42, open = 1 - Math.pow(1 - Math.min(1, k / 0.35), 3), shut = 1 - smooth(0.5, 1, k), O = dashO, x = p.pos.x - O.nx * 0.5, y = p.pos.y - O.ny * 0.5, z = p.pos.z - O.nz * 0.5, c = V.camera, R = 0.6 + 3.2 * (1 - Math.pow(1 - k, 3));
    FP.ringcut(O.x + p.vel.x * dashO.age * 0.75, O.y + p.vel.y * dashO.age * 0.75, O.z + p.vel.z * dashO.age * 0.75, O.nx, O.ny, O.nz, R, 0.15 * (1 - k * k), WIND, WHITE, 0.5);
    let sx = c.fwd[1] * O.nz - c.fwd[2] * O.ny, sy = c.fwd[2] * O.nx - c.fwd[0] * O.nz, sz = c.fwd[0] * O.ny - c.fwd[1] * O.nx; const sl = Math.hypot(sx, sy, sz); if (sl < 0.15) { sx = c.right[0]; sy = c.right[1]; sz = c.right[2]; } else { sx /= sl; sy /= sl; sz /= sl; }
    for (let i = -4; i <= 4; i++) { const a = i * 0.13 * (0.5 + 0.7 * open), ca = -Math.cos(a), sa = Math.sin(a), wx = O.nx * ca + sx * sa, wy = O.ny * ca + sy * sa, wz = O.nz * ca + sz * sa, off = 0.5 + 1.3 * k + (i & 1 ? 0.5 : 0), L = (i & 1 ? 2.0 : 2.9) * open * shut; if (L < 0.05) continue; const X = x + wx * off + sx * i * 0.05, Y = y + wy * off + 0.1, Z = z + wz * off + sz * i * 0.05; FP.alongEye(-wx, -wy, -wz, X, Y, Z); FP.put(ID.dash, X, Y, Z, L, i === 0 ? WAY : i & 1 ? WHITE : WIND, i === 0 ? WAYD : i & 1 ? WIND : WHITE, 0, 0.6, 0, 0.5); }
  }
  if (p && ghostLeft > 0 && !frozen) { ghostLeft -= dt; ghostAcc += dt; if (ghostAcc >= 0.055 && ghostNext < NG) { ghostAcc = 0; const g = ghosts[ghostNext++], c = V.camera; g.x = p.pos.x; g.y = p.pos.y; g.z = p.pos.z; g.vx = p.vel.x * 0.9; g.vy = p.vel.y * 0.9; g.vz = p.vel.z * 0.9; g.age = 0; g.roll = clamp(-(dashO.nx * c.right[0] + dashO.nz * c.right[2]) * 0.5, -0.5, 0.5); } }
  let n = 0;
  for (let i = 0; i < NG; i++) { const g = ghosts[i]; if (g.age > 0.46) continue; if (!frozen) { g.age += dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; } const k = clamp(g.age / 0.46, 0, 1), turn = smooth(0.3, 1, k) * Math.PI / 2, c = V.camera, sd = i - 1, fan = 1.5 * smooth(0, 0.5, k), X = g.x + c.right[0] * sd * fan, Y = g.y + (sd ? 0.15 : 0.95) * fan, Z = g.z + c.right[2] * sd * fan; n++; FP.faceEye(X, Y, Z, g.roll - sd * 0.3 * k); FP.spinY(turn * (sd < 0 ? -1 : 1)); FP.put(ID.figure, X, Y, Z, Math.min(0.9 * (1 - 0.3 * k), Math.hypot(X - c.eye[0], Y - c.eye[1], Z - c.eye[2]) * 0.075), GP[i], GP[(i + 1) % 3], 0, 0.5); }   // three cards of her fan out to either hand and turn away
  F.stats.ghosts = n;
}
/** After a hit: three strips of crêpe circle her while she cannot be hurt (the invulnerable time shown ON her). */
function wrap(p) {
  if (!p || !((p.inv || 0) > 0.05) || wrapT >= 3) return; const k = clamp(p.inv / 0.6, 0, 1), a0 = viewT * 7.5, R = 0.85, P = p.pos;
  for (let j = 0; j < 3; j++) for (let q = 0; q < 5; q++) { const a = a0 + j * TAU / 3 + q * 0.32, b = a + 0.33, ya = P.y + 0.1 + 0.35 * Math.sin(a * 0.5 + j * 2), yb = P.y + 0.1 + 0.35 * Math.sin(b * 0.5 + j * 2), w = 0.075 * k * (1 - q / 6); FP.rib(P.x + Math.cos(a) * R, ya, P.z + Math.sin(a) * R, w, P.x + Math.cos(b) * R, yb, P.z + Math.sin(b) * R, w * 0.85, 0, 1, 0, q * 0.3, 0, 1, 0, q * 0.3 + 0.3, j === 1 ? WHITE : WIND, WINDD, 3.6, 0); }
}
/** Within 12 m of rock, a crown, a roof at wind speed: a whisper whose pitch falls as it passes; within 3 m the air is cut: chips. */
function nearPass(p, sp, dt, frozen) {
  const W = WB.world; passGap += dt; passT += dt; if (!p || !p.windOn || !W || !W.resolve || frozen) return;
  if (sp > 34 && passT > 0.1) {
    passT = 0.05; probe.x = p.pos.x; probe.y = p.pos.y; probe.z = p.pos.z; W.resolve(probe, 12, CUT);
    if (CUT.hit && passGap > 0.7 && !(CUT.floor && (p.low || 0) > 0.2)) {   // resolve pushes the probe AWAY from the surface: the thing passed lies opposite the push, 12 − |push| m away
      const dx = p.pos.x - CUT.x, dz = p.pos.z - CUT.z, side = clamp((dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / (Math.hypot(dx, dz) || 1), -1, 1), d = Math.max(0, 12 - Math.hypot(dx, p.pos.y - CUT.y, dz));
      if (WB.audio && WB.audio.sfx) WB.audio.sfx('pass', { pan: side * 0.7, v: sp, d, gain: clamp(1.4 - d / 12, 0.3, 1) }); passGap = 0;
    }
  }
  if (sp <= 36) return; lastAir += dt; if (lastAir <= 0.05) return; lastAir = 0; probe.x = p.pos.x; probe.y = p.pos.y; probe.z = p.pos.z; W.resolve(probe, 3.0, CUT);
  if (CUT.hit && !CUT.floor && airCut < 0.3) cutBurst(p, CUT.x - p.pos.x, CUT.y - p.pos.y, CUT.z - p.pos.z);
}
function cutBurst(p, dx, dy, dz) {
  airCut = 1; const l = Math.hypot(dx, dy, dz) || 1, nx = dx / l, ny = dy / l, nz = dz / l;
  if (FP) for (let n = 0; n < 8; n++) { const s = 0.4 + 1.6 * rnd(); FP.bit(n & 1 ? ID.slip : ID.chip, p.pos.x + nx * s + (rnd() - 0.5) * 1.5, p.pos.y + ny * s + (rnd() - 0.5) * 1.2, p.pos.z + nz * s + (rnd() - 0.5) * 1.5, p.vel.x * 0.45 + nx * 3 + (rnd() - 0.5) * 4, p.vel.y * 0.45 + ny * 3 + rnd() * 3, p.vel.z * 0.45 + nz * 3 + (rnd() - 0.5) * 4, 0.1, 0.6, n & 2 ? WHITE : WIND, WINDD, 1.6, 2, 0.8, 9); }
  chromaV = Math.max(chromaV, 0.25 * F.settings.flash); impulse(-nx * 0.8, -ny * 0.4, -nz * 0.8, 0);
}

const mod = {
  name: 'feel', slot: 'feel', order: 58,
  init() { air.on.fill(0); for (const g of ghosts) g.age = 9; dashO.age = 9; },
  quality(q) { tier = q.index; },
  update(frame) { tier = frame.q.index; update(frame); },
};
if (V && V.addModule) V.addModule(mod);
F.module = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this);
