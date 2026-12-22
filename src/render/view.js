/* WB.view (V) — the renderer: owns the WebGL2 context, the frame graph and the module system.
   Outward API (docs/CONTRACT.md §view): init resize setQuality quality draw project camera stats idle addModule.
   Render features are modules: V.addModule({name, slot, order, init(g, V), resize?, update?(frame),
   shadow?(pass), opaque?(pass), sky?(pass), water?(pass), transparent?(pass), dispose?}).
   Frame graph per V.draw: update → shadow cascades → opaque (MSAA HDR) → resolve colour+depth →
   sky → water → transparent → resolve → WB.post (bloom, tonemap, grade, dither, FXAA).
   Module guide: docs/api/render.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const MT = WB.mat;
// [light] global sampler unit 9 = the sky-visibility atlas (chunk `skyvis`, src/render/light-skyvis.js). Module samplers
// keep units 0..8 (no program in the game declares more than 5 of its own).
if (WB.gl && WB.gl.GLOBAL_UNITS) WB.gl.GLOBAL_UNITS.uSkyVis = 9;

// ------------------------------------------------------------------ quality tiers
/** V.q — read by modules; never mutate. */
const TIERS = {
  low: { name: 'low', index: 0, shadowCascades: 0, shadowRes: 0, shadowDist: 0, msaa: 0, fxaa: true, maxPixels: 0.9e6, viewDist: 2600,
    floraDensity: 0.35, floraDist: 160, cloudSteps: 24, cloudScale: 0.5, bloom: true, bloomLevels: 3, ssao: false, maxLights: 8, buildMs: 3 }, // [glow] 6c bloom: low 3 levels (one lobe), med 4, high 6
  med: { name: 'med', index: 1, shadowCascades: 1, shadowRes: 2048, shadowDist: 260, msaa: 2, fxaa: false, maxPixels: 1.3e6, viewDist: 4000,
    floraDensity: 0.6, floraDist: 260, cloudSteps: 32, cloudScale: 0.5, bloom: true, bloomLevels: 4, ssao: true, maxLights: 12, buildMs: 4 }, // [glow]
  high: { name: 'high', index: 2, shadowCascades: 3, shadowRes: 2048, shadowDist: 700, msaa: 4, fxaa: false, maxPixels: 2.3e6, viewDist: 6000,
    floraDensity: 1, floraDist: 420, cloudSteps: 48, cloudScale: 1, bloom: true, bloomLevels: 6, ssao: true, maxLights: 16, buildMs: 6 },
  ultra: { name: 'ultra', index: 3, shadowCascades: 4, shadowRes: 2048, shadowDist: 1100, msaa: 4, fxaa: false, maxPixels: 3.7e6, viewDist: 8000,
    floraDensity: 1.3, floraDist: 600, cloudSteps: 64, cloudScale: 1, bloom: true, bloomLevels: 7, ssao: true, maxLights: 16, buildMs: 6 },
};
for (const k in TIERS) Object.freeze(TIERS[k]);

const NEAR = 0.5, FAR = 8000;
const PASS_KIND = { shadow: 0, opaque: 1, sky: 2, water: 3, transparent: 4 };
const HOOKS = ['shadow', 'opaque', 'sky', 'water', 'transparent'];
const SLOT_ORDER = { sky: 0, terrain: 10, props: 20, flora: 30, actors: 40, water: 50, fx: 60 };

// ------------------------------------------------------------------ environment (replaceable provider)
const srgb = (h) => WB.math.srgb(h);
const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
function defaultEnv(env) {
  const md = [0.12, 0.42, 0.90], l = Math.hypot(md[0], md[1], md[2]);
  env.moonDir[0] = md[0] / l; env.moonDir[1] = md[1] / l; env.moonDir[2] = md[2] / l;
  env.moonRadius = 0.075;
  set3(env.moonColor, mulc(srgb('#bcd0ff'), 1.4)); env.rim = 0.4;
  set3(env.skyAmb, mulc(srgb('#3a3f66'), 0.85)); env.wrap = 0.4;
  set3(env.groundAmb, mulc(srgb('#2a2550'), 0.55));
  env.shadowTint[0] = 0.78; env.shadowTint[1] = 0.74; env.shadowTint[2] = 1.25; env.shadowTintStrength = 0.85;
  set3(env.fogColor, mulc(srgb('#3a3f66'), 0.62)); env.fogDensity = 0.00028;
  set3(env.fogMoon, mulc(srgb('#9aa6d8'), 0.9)); env.fogMoonExp = 6;
  env.heightFog = 0.004; env.heightFalloff = 0.012; env.heightBase = -60; env.fogMax = 0.96;
  env.exposure = 1.0;
  env.windDir[0] = 0.8; env.windDir[1] = 0.6; env.windStrength = 0.5;
  env.cloudY = (WB.world && WB.world.CLOUD_Y) || -54;
  // [look] grade knobs → Frame uWbLook (docs/api/look.md); the sky provider overwrites them per region
  env.mist = 0; env.mistFalloff = 0.02; env.mistBase = -50; env.shafts = 0; env.fill = 1; env.key = 1; env.air = 1; env.warmth = 0;
  env.bloom = 1; env.exposureBias = 0;
  // [sky] uSky defaults (no sky module): night, key = moon with full shadows, no beat
  if (!env.sky) env.sky = new Float32Array(16);
  if (!env.airv) { env.airv = new Float32Array(16); env.rigv = new Float32Array(16); }
  env.sky.fill(0); env.sky[0] = 0; env.sky[1] = -0.8; env.sky[2] = 0.6; env.sky[3] = -0.8; env.sky[8] = 1; env.sky[13] = 99; env.sky[14] = 1;
}
function set3(o, a) { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; }
const env = { moonDir: [0, 0, 1], moonRadius: 0, moonColor: [0, 0, 0], rim: 0, skyAmb: [0, 0, 0], wrap: 0, groundAmb: [0, 0, 0],
  shadowTint: [1, 1, 1], shadowTintStrength: 0, fogColor: [0, 0, 0], fogDensity: 0, fogMoon: [0, 0, 0], fogMoonExp: 1,
  heightFog: 0, heightFalloff: 0.01, heightBase: 0, fogMax: 1, exposure: 1, windDir: [1, 0], windStrength: 0, cloudY: -70,
  mist: 0, mistFalloff: 0.02, mistBase: -50, shafts: 0, fill: 1, key: 1, air: 1, warmth: 0, bloom: 1, exposureBias: 0, // [look]
  sky: new Float32Array(16) }; // [sky] → Frame uSky[4]
defaultEnv(env);
let envFn = defaultEnv;

// ------------------------------------------------------------------ state
const V = { q: TIERS.high, quality: 'high', tiers: TIERS, env, NEAR, FAR, ok: false, g: null };
let g = null, canvas = null, post = null, camState = null;
const modules = [];
let frameUbo = null, passUbo = null, lightUbo = null;
let main = null, resolved = null, shadowTex = null, shadowLayers = [], dummyShadow = null, dummyLayer = null;
const tex = { noise2: null, paper: null, blue: null };
let cssW = 1, cssH = 1, dpr = 1, W = 1, H = 1, samples = 0;
let frameIndex = 0, viewTime = 0, windTime = 0, busyCount = 0, lastBusy = 1;
let fpsEma = 0, msEma = 0, lastStamp = 0;
const stats = { fps: 0, ms: 0, draws: 0, tris: 0, queue: 0, instances: 0, w: 0, h: 0, tier: 'high', shadowDraws: 0 };

// camera / matrices (allocated once)
const cam = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, roll: 0, fov: 0.9425, near: NEAR, far: FAR,
  eye: MT.vec3(), fwd: MT.vec3(0, 0, 1), right: MT.vec3(1, 0, 0), up: MT.vec3(0, 1, 0),
  view: MT.mat4(), proj: MT.mat4(), viewProj: MT.mat4(), invViewProj: MT.mat4(), prevViewProj: MT.mat4(), frustum: MT.planes() };
V.camera = cam;
const shadowVP = [MT.mat4(), MT.mat4(), MT.mat4(), MT.mat4()], shadowMat = [MT.mat4(), MT.mat4(), MT.mat4(), MT.mat4()];
const shadowFrustum = [MT.planes(), MT.planes(), MT.planes(), MT.planes()];
const shadowSplits = new Float32Array(4), shadowTexel = new Float32Array(4);
const BIAS = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]);
const lightRot = MT.mat4(), lightProj = MT.mat4(), tmpM = MT.mat4();
const t3a = MT.vec3(), t3b = MT.vec3(), ORIGIN = MT.vec3(), UPY = MT.vec3(0, 1, 0), UPZ = MT.vec3(0, 0, 1);

// lights
const MAX_CAND = 128;
const lightCand = new Float32Array(MAX_CAND * 8);
let lightN = 0;
const lightPick = new Int32Array(16), lightScore = new Float32Array(MAX_CAND);

// ------------------------------------------------------------------ frame + passes (reused objects)
const NO_EVENTS = Object.freeze([]);
const frame = {
  focus: new Float32Array(2), // [orch] 8: [distance m, strength] of the small-book lens (post.js 3b)
  g: null, V, dt: 0, time: 0, clock: 0, day: 0.5, sim: null, ui: null, cam, q: TIERS.high, env, index: 0, width: 1, height: 1,
  view: cam.view, proj: cam.proj, viewProj: cam.viewProj, invViewProj: cam.invViewProj, frustum: cam.frustum, eye: cam.eye,
  windTime: 0,
  /** Queue a point light for this frame (call in update). The nearest ≤ 16 (q.maxLights) reach the shaders. */
  addLight(x, y, z, r, gg, b, radius) {
    if (lightN >= MAX_CAND) return;
    const o = lightN++ * 8;
    lightCand[o] = x; lightCand[o + 1] = y; lightCand[o + 2] = z; lightCand[o + 3] = radius;
    lightCand[o + 4] = r; lightCand[o + 5] = gg; lightCand[o + 6] = b;
  },
  /** Report pending work (meshes still building, streaming …) → V.idle() stays false. */
  busy(n) { busyCount += n === undefined ? 1 : n; },
  /** Camera-frustum tests. */
  cullSphere: (x, y, z, r) => MT.sphereVisible(cam.frustum, x, y, z, r),
  cullBox: (x0, y0, z0, x1, y1, z1) => MT.boxVisible(cam.frustum, x0, y0, z0, x1, y1, z1),
};
const pass = { kind: 'opaque', kindIndex: 1, frame, g: null, viewProj: cam.viewProj, frustum: cam.frustum, cascade: -1, sceneColor: null, sceneDepth: null,
  /** Frustum test against the current pass (camera or shadow cascade). */
  cullSphere: (x, y, z, r) => MT.sphereVisible(pass.frustum, x, y, z, r),
  cullBox: (x0, y0, z0, x1, y1, z1) => MT.boxVisible(pass.frustum, x0, y0, z0, x1, y1, z1) };

// ------------------------------------------------------------------ module system
function sortModules() { modules.sort((a, b) => a._order - b._order); }
/**
 * Register a render module. A module whose slot is occupied replaces (and disposes) the previous one,
 * unless it is marked `fallback: true` and the slot already holds a real module (stand-ins never evict).
 */
// [orchestrator] ?off=flora,fx — leave out real modules by slot or name (their stand-in, if any, stays): lets one
// module be looked at while another is broken or missing. Debug only.
const OFF = (() => { try { return new Set((new URLSearchParams(location.search).get('off') || '').split(',').filter(Boolean)); } catch (e) { return new Set(); } })();
V.addModule = (mod) => {
  if (!mod || !mod.name) throw new Error('V.addModule: module needs a name');
  const slot = mod.slot || mod.name;
  if (!mod.fallback && (OFF.has(slot) || OFF.has(mod.name))) return null;
  const i = modules.findIndex((m) => m._slot === slot);
  if (i >= 0) {
    const old = modules[i];
    if (mod.fallback && !old.fallback) return old;
    modules.splice(i, 1);
    if (old._ready && old.dispose) old.dispose(g);
    old._ready = false;
  }
  mod._slot = slot;
  mod._order = mod.order !== undefined ? mod.order : (SLOT_ORDER[slot] !== undefined ? SLOT_ORDER[slot] : 45);
  mod._ready = false;
  modules.push(mod); sortModules();
  return mod;
};
V.removeModule = (slot) => {
  const i = modules.findIndex((m) => m._slot === slot || m.name === slot);
  if (i < 0) return false;
  const m = modules.splice(i, 1)[0];
  if (m._ready && m.dispose) m.dispose(g);
  return true;
};
V.module = (slot) => modules.find((m) => m._slot === slot) || null;
V.modules = () => modules.map((m) => ({ name: m.name, slot: m._slot, order: m._order, ready: m._ready, fallback: !!m.fallback }));
/** Replace the environment provider: fn(env, frame) mutates env each frame (null → default night palette). */
V.setEnv = (fn) => { envFn = fn || defaultEnv; defaultEnv(env); };
V.defaultEnv = defaultEnv;

function initModules() {
  for (let i = 0; i < modules.length; i++) {
    const m = modules[i];
    if (m._ready) continue;
    if (m.init) m.init(g, V);
    m._ready = true;
    if (m.resize) m.resize(W, H);
  }
}

// ------------------------------------------------------------------ setup
function makeGlobals() {
  frameUbo = g.ubo('Frame', 284); passUbo = g.ubo('Pass', 20); lightUbo = g.ubo('Lights', 132); // [look] Frame 232 = +uWbLook[2] · [sky] 248 = +uSky[4]
  const t0 = performance.now();
  tex.blue = g.makeBlueNoise(); tex.noise2 = g.makeNoise2(); tex.paper = g.makePaper(V.q && V.q.index === 0 ? 512 : 1024);
  V.startupMs = performance.now() - t0;
  dummyShadow = g.textureArray({ w: 1, h: 1, layers: 1, format: 'depth24', filter: 'linear', compare: true });
  dummyLayer = g.layerTarget(dummyShadow, 0);
  dummyLayer.bind(); g.state({ depthWrite: true }); g.gl.clearDepth(1); g.gl.clear(g.gl.DEPTH_BUFFER_BIT);
  post = WB.post.create(g, V);
  V.post = post;
  if (WB.lightSky) WB.lightSky.init(g); // [light] sky-visibility maps
  if (WB.lightAO) WB.lightAO.init(g, V); // [light] screen-space occlusion
}
function makeShadows() {
  for (const l of shadowLayers) l.dispose();
  shadowLayers = []; shAt.fill(1e9); // empty maps: draw them all
  if (shadowTex) { shadowTex.dispose(); shadowTex = null; }
  const n = V.q.shadowCascades;
  if (!n) return;
  const res = Math.min(V.q.shadowRes, g.caps.maxTexture);
  shadowTex = g.textureArray({ w: res, h: res, layers: n, format: 'depth24', filter: 'linear', compare: true });
  for (let i = 0; i < n; i++) shadowLayers.push(g.layerTarget(shadowTex, i));
}
function makeTargets() {
  const hdr = g.caps.hdrFormat;
  samples = Math.min(V.q.msaa, g.caps.maxSamples);
  if (samples < 2) samples = 0;
  if (main) main.dispose();
  if (!resolved) resolved = g.target({ w: W, h: H, colors: [hdr], depth: 'texture', depthFormat: 'depth24' });
  else resolved.resize(W, H);
  main = g.target({ w: W, h: H, colors: [hdr], depth: 'renderbuffer', depthFormat: 'depth24', samples, colorRenderbuffer: true });
}

V.init = (cv, opts = {}) => {
  if (V.ok) return true;
  let ctx = null;
  try { ctx = WB.gl.create(cv, opts); } catch (e) { ctx = null; }
  if (!ctx) return false;
  canvas = cv; g = ctx;
  V.g = g; frame.g = g; pass.g = g;
  makeGlobals();
  camState = WB.camera.create();
  let tier = opts.quality;
  if (!tier) { let coarse = false; try { coarse = root.matchMedia && root.matchMedia('(pointer: coarse)').matches; } catch (e) { /* ignore */ } tier = coarse ? 'low' : 'high'; }
  V.q = TIERS[tier] || TIERS.high; V.quality = V.q.name;
  V.ok = true;
  makeShadows();
  V.resize();
  g.onContext('lost', () => { V.ok = false; });
  g.onContext('restored', () => {
    main = null; resolved = null; shadowTex = null; shadowLayers = [];
    makeGlobals(); makeShadows(); V.ok = true; V.resize();
    for (const m of modules) m._ready = false; // modules re-run init (all old GL handles are dead)
  });
  return true;
};

/** Re-read the canvas CSS size and device pixel ratio; apply the tier's pixel budget. */
V.resize = () => {
  if (!g) return;
  cssW = canvas.clientWidth || canvas.width || 1; cssH = canvas.clientHeight || canvas.height || 1;
  dpr = root.devicePixelRatio || 1;
  let w = cssW * dpr, h = cssH * dpr;
  const k = Math.min(1, Math.sqrt(Math.min(w * h, V.q.maxPixels) * V.share / (w * h))); // [orch] 8: share < 1 = WB.pace took some pixels away
  w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  W = w; H = h; frame.width = W; frame.height = H;
  makeTargets();
  post.resize(W, H);
  for (const m of modules) if (m._ready && m.resize) m.resize(W, H);
  stats.w = W; stats.h = H;
};
/** [orch] 8: the part (0.3 … 1) of the pixels in use; WB.pace lowers it before frames are lost. */
V.share = 1;
V.setShare = (s) => { s = Math.max(0.3, Math.min(1, +s || 1)); if (Math.abs(s - V.share) > 0.004) { V.share = s; V.resize(); } return V.share; };
V.setQuality = (name) => {
  const t = TIERS[name]; if (!t) return false;
  V.q = t; V.quality = t.name; frame.q = t; stats.tier = t.name;
  if (g && V.ok) { makeShadows(); V.resize(); for (const m of modules) if (m._ready && m.quality) m.quality(t); }
  return true;
};

// ------------------------------------------------------------------ per-frame helpers
function fillFrame() {
  const d = frameUbo.data, q = V.q;
  d.set(cam.view, 0); d.set(cam.proj, 16); d.set(cam.viewProj, 32); d.set(cam.invViewProj, 48); d.set(cam.prevViewProj, 64);
  for (let i = 0; i < 4; i++) d.set(shadowMat[i], 80 + i * 16);
  d[144] = cam.eye[0]; d[145] = cam.eye[1]; d[146] = cam.eye[2]; d[147] = NEAR;
  d[148] = W; d[149] = H; d[150] = 1 / W; d[151] = 1 / H;
  d[152] = viewTime; d[153] = frame.clock; d[154] = frame.day; d[155] = frameIndex % 65536;
  d[156] = env.moonDir[0]; d[157] = env.moonDir[1]; d[158] = env.moonDir[2]; d[159] = env.moonRadius;
  d[160] = env.moonColor[0]; d[161] = env.moonColor[1]; d[162] = env.moonColor[2]; d[163] = env.rim;
  d[164] = env.skyAmb[0]; d[165] = env.skyAmb[1]; d[166] = env.skyAmb[2]; d[167] = env.wrap;
  d[168] = env.groundAmb[0]; d[169] = env.groundAmb[1]; d[170] = env.groundAmb[2]; d[171] = env.expoEv !== undefined ? Math.pow(2, -env.expoEv) : 3;   // [colour] paper white
  d[172] = env.shadowTint[0]; d[173] = env.shadowTint[1]; d[174] = env.shadowTint[2]; d[175] = env.shadowTintStrength;
  d[176] = env.fogColor[0]; d[177] = env.fogColor[1]; d[178] = env.fogColor[2]; d[179] = env.fogDensity;
  d[180] = env.fogMoon[0]; d[181] = env.fogMoon[1]; d[182] = env.fogMoon[2]; d[183] = env.fogMoonExp;
  d[184] = env.heightFog; d[185] = env.heightFalloff; d[186] = env.heightBase; d[187] = env.fogMax;
  const wl = Math.hypot(env.windDir[0], env.windDir[1]) || 1;
  d[188] = env.windDir[0] / wl; d[189] = env.windDir[1] / wl; d[190] = env.windStrength; d[191] = windTime;
  d[192] = env.cloudY; d[193] = FAR; d[194] = env.exposure; d[195] = q.index;
  if (env.extra) d.set(env.extra, 212); // [sky] uReserved[0..2] from the sky env provider (docs/api/sky.md)
  d.set(env.sky, 232); // [sky] uSky[0..3]: sun, high sunlight, key shadow strength, beat, night (docs/api/look.md §day)
  d.set(env.airv, 248); d.set(env.rigv, 264); // round 5: uAir[4] (owner air) · uRig[4] (owner light); zero until their owners fill them
  d[224] = env.mist; d[225] = env.mistFalloff; d[226] = env.mistBase; d[227] = env.shafts; // [look] uWbLook
  d[228] = env.fill; d[229] = env.key; d[230] = env.air; d[231] = env.warmth;
  const p = frame.sim && frame.sim.p;
  if (p) { d[196] = p.pos.x; d[197] = p.pos.y; d[198] = p.pos.z; d[199] = p.speed !== undefined ? p.speed : Math.hypot(p.vel.x, p.vel.y, p.vel.z); }
  const n = shadowTex ? q.shadowCascades : 0;
  for (let i = 0; i < 4; i++) { d[200 + i] = i < n ? shadowSplits[i] : 1e9; d[208 + i] = shadowTexel[i]; }
  d[204] = n; d[205] = shadowTex ? 1 / shadowTex.w : 0; d[206] = 0.00012; d[207] = 0.12;
  d[280] = page.x; d[281] = page.z; d[282] = page.t; d[283] = page.k; // [orch] 8 the page (V.page)
  frameUbo.update();
}
function setPass(kind, vp, frustum, cascade) {
  pass.kind = kind; pass.kindIndex = PASS_KIND[kind]; pass.viewProj = vp; pass.frustum = frustum; pass.cascade = cascade;
  const d = passUbo.data;
  d.set(vp, 0); d[16] = PASS_KIND[kind]; d[17] = cascade; d[18] = kind === 'shadow' ? 1 : 0; d[19] = 0;
  passUbo.update();
}
function computeCamera(dt) {
  MT.copy(cam.prevViewProj, cam.viewProj);
  WB.camera.update(camState, frame.sim, frame.ui || {}, dt, cam, frame);
  { // [orch] 8 the small-book lens: focus on the isle (title) or on the traveller (photo mode, endings); off in flight
    const u = frame.ui || {}, f = frame.focus, ph = u.photo, p = frame.sim && frame.sim.p;
    let k = 0; if (u.menu) { k = 0.42; f[0] = 118; } else if (ph && ph.focus > 0 && p) { k = ph.focus; f[0] = Math.max(2, Math.hypot(cam.eye[0] - p.pos.x, cam.eye[1] - p.pos.y, cam.eye[2] - p.pos.z)); }
    f[1] += (k - f[1]) * Math.min(1, dt * 4); if (f[1] < 0.004 && !k) f[1] = 0;
  }
  const e = cam.eye;
  MT.lookDirLH(cam.view, e, cam.fwd, cam.up);
  MT.perspective(cam.proj, cam.fov, W / H, NEAR, FAR);
  MT.multiply(cam.viewProj, cam.proj, cam.view);
  MT.invert(cam.invViewProj, cam.viewProj);
  MT.frustum(cam.frustum, cam.viewProj);
  cam.pos.x = e[0]; cam.pos.y = e[1]; cam.pos.z = e[2];
}
// [orch] 8 the far cascades are drawn every 2nd and every 4th frame, 6 % wider so that a turn stays inside; the matrix a map was drawn with stays with it.
// A jump of the camera, a new light or a new tier draws them all at once.
const SH_EVERY = [1, 2, 4, 4], shDue = [true, true, true, true], shAt = new Float64Array(28); // per cascade: eye, forward, light it was drawn with… (7 numbers)
function cascadeDue(c, L) {
  const o = c * 7, e = cam.eye, f = cam.fwd;
  const jump = Math.abs(shAt[o] - e[0]) + Math.abs(shAt[o + 1] - e[1]) + Math.abs(shAt[o + 2] - e[2]) > 14, turn = f[0] * shAt[o + 3] + f[1] * shAt[o + 4] + f[2] * shAt[o + 5] < 0.996, sum = L[0] * 3 + L[1] * 5 + L[2] * 7;
  if (!(jump || turn || Math.abs(sum - shAt[o + 6]) > 0.004 || (frameIndex + c) % SH_EVERY[c] === 0)) return false;
  shAt[o] = e[0]; shAt[o + 1] = e[1]; shAt[o + 2] = e[2]; shAt[o + 3] = f[0]; shAt[o + 4] = f[1]; shAt[o + 5] = f[2]; shAt[o + 6] = sum; return true;
}
function fitCascades() {
  const q = V.q, n = shadowTex ? q.shadowCascades : 0;
  if (!n) return;
  const L = env.moonDir, dist = q.shadowDist, lambda = 0.82, res = shadowTex.w;
  const tanH = Math.tan(cam.fov / 2), tanW = tanH * W / H, k2 = tanH * tanH + tanW * tanW;
  t3b[0] = -L[0]; t3b[1] = -L[1]; t3b[2] = -L[2];
  MT.lookDirLH(lightRot, ORIGIN, t3b, Math.abs(L[1]) > 0.98 ? UPZ : UPY);
  let prev = NEAR;
  for (let c = 0; c < n; c++) {
    const f = (c + 1) / n;
    const split = lambda * NEAR * Math.pow(dist / NEAR, f) + (1 - lambda) * (NEAR + (dist - NEAR) * f);
    shadowSplits[c] = split;
    if (!(shDue[c] = cascadeDue(c, L))) { prev = split; continue; }
    const zc = Math.min(split, 0.5 * (prev + split) * (1 + k2));
    let r = Math.max(Math.hypot(split - zc, split * Math.sqrt(k2)), Math.hypot(zc - prev, prev * Math.sqrt(k2)));
    if (SH_EVERY[c] > 1) r *= 1.06;
    r = Math.ceil(r * 4) / 4;
    const texel = 2 * r / res;
    shadowTexel[c] = texel;
    const cx = cam.eye[0] + cam.fwd[0] * zc, cy = cam.eye[1] + cam.fwd[1] * zc, cz = cam.eye[2] + cam.fwd[2] * zc;
    // centre in light space, snapped to whole texels → stable edges while the camera moves
    let lx = lightRot[0] * cx + lightRot[4] * cy + lightRot[8] * cz;
    let ly = lightRot[1] * cx + lightRot[5] * cy + lightRot[9] * cz;
    const lz = lightRot[2] * cx + lightRot[6] * cy + lightRot[10] * cz;
    lx = Math.floor(lx / texel) * texel; ly = Math.floor(ly / texel) * texel;
    const back = 900;
    MT.ortho(lightProj, lx - r, lx + r, ly - r, ly + r, -(lz + r + back), -(lz - r));
    MT.multiply(shadowVP[c], lightProj, lightRot);
    MT.multiply(shadowMat[c], BIAS, shadowVP[c]);
    MT.frustum(shadowFrustum[c], shadowVP[c]);
    if (env.rigv) env.rigv[12 + c] = 1 / (2 * r + back); // [light] shadow depth per metre (penumbra probes, bias)
    prev = split;
  }
}
function pickLights() {
  const max = Math.min(16, V.q.maxLights);
  const ex = cam.eye[0], ey = cam.eye[1], ez = cam.eye[2];
  for (let i = 0; i < lightN; i++) {
    const o = i * 8, dx = lightCand[o] - ex, dy = lightCand[o + 1] - ey, dz = lightCand[o + 2] - ez;
    const r = lightCand[o + 3];
    let s = Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
    if (!MT.sphereVisible(cam.frustum, lightCand[o], lightCand[o + 1], lightCand[o + 2], r)) s += 1e5;
    lightScore[i] = s;
  }
  let n = 0;
  while (n < max && n < lightN) {
    let best = -1, bs = Infinity;
    for (let i = 0; i < lightN; i++) if (lightScore[i] < bs) { bs = lightScore[i]; best = i; }
    if (best < 0 || bs >= 1e5) break;
    lightPick[n++] = best; lightScore[best] = Infinity;
  }
  const d = lightUbo.data;
  d[0] = n;
  for (let i = 0; i < n; i++) {
    const o = lightPick[i] * 8;
    d[4 + i * 4] = lightCand[o]; d[5 + i * 4] = lightCand[o + 1]; d[6 + i * 4] = lightCand[o + 2]; d[7 + i * 4] = lightCand[o + 3];
    d[68 + i * 4] = lightCand[o + 4]; d[69 + i * 4] = lightCand[o + 5]; d[70 + i * 4] = lightCand[o + 6]; d[71 + i * 4] = 0;
  }
  lightUbo.update(4 + 64 + 64);
  stats.lights = n;
}
function bindGlobals(shadowReal) {
  const U = WB.gl.GLOBAL_UNITS;
  g.bindTexture(U.uSceneDepth, resolved.depth);
  g.bindTexture(U.uSceneColor, resolved.colors[0]);
  g.bindTexture(U.uNoise2, tex.noise2);
  g.bindTexture(U.uWashi, tex.paper);
  g.bindTexture(U.uBlueNoise, tex.blue);
  g.bindTexture(U.uShadowMap, shadowReal && shadowTex ? shadowTex : dummyShadow);
  if (WB.lightSky) g.bindTexture(U.uSkyVis, WB.lightSky.texture()); // [light]
}
function runHook(hook) {
  for (let i = 0; i < modules.length; i++) { const m = modules[i]; if (m._ready && m[hook]) m[hook](pass); }
}

// ------------------------------------------------------------------ draw
// pass states (constants: no per-frame allocation)
const ST_CLEAR = { depthWrite: true, colorMask: true }, ST_SHADOW = { offset: [1.6, 3] }, ST_NO_OFFSET = { offset: null };
const ST_SKY = { blend: 'off', depthTest: true, depthWrite: false, depthFunc: 'lequal', cull: 'none', offset: null };
const ST_TRANSPARENT = { blend: 'premul', depthTest: true, depthWrite: false, depthFunc: 'less', cull: 'none', offset: null };
const ST_POST = { blend: 'off', depthTest: false, depthWrite: false, cull: 'none' };
const BLIT_ALL = { color: true, depth: true }, BLIT_COLOR = { color: true, depth: false };
/** Render one frame. sim: WB.sim state (may be null → menu orbit only). ui: {dt, alpha, focus, menu, photo, hud}. */
V.draw = (sim, ui) => {
  if (!V.ok || !g || g.lost) return;
  const t0 = performance.now();
  const gl = g.gl;
  ui = ui || {};
  if ((canvas.clientWidth && canvas.clientWidth !== cssW) || (canvas.clientHeight && canvas.clientHeight !== cssH) || (root.devicePixelRatio || 1) !== dpr) V.resize();
  g.beginFrame(); g.resetState();
  gl.frontFace(gl.CW); // left-handed world: see WB.mat.lookDirLH
  const dt = Math.min(0.1, Math.max(0, ui.dt !== undefined ? ui.dt : 1 / 60));
  viewTime += dt; frameIndex++;
  if (page.k) { page.t += dt; if (page.t > page.end) page.k = 0; } // [orch] 8
  frame.dt = dt; frame.time = viewTime; frame.sim = sim || null; frame.ui = ui; frame.index = frameIndex; frame.q = V.q;
  frame.events = (ui && ui.events) || NO_EVENTS; // sim events drained by the shell this frame (strings, see docs/api/sim.md)
  frame.clock = sim ? sim.clock : viewTime; frame.day = sim && sim.time !== undefined ? sim.time : 0.5;
  busyCount = 0; lightN = 0;

  initModules();
  computeCamera(dt);
  envFn(env, frame);
  if (WB.lightRig) WB.lightRig.apply(env, frame); // [light] rig columns → env.rigv, exposure by hour
  windTime += dt * (0.4 + env.windStrength); frame.windTime = windTime;
  for (let i = 0; i < modules.length; i++) { const m = modules[i]; if (m._ready && m.update) m.update(frame); }
  if (WB.lightSky) WB.lightSky.update(frame); // [light] after flora streamed its tiles
  pickLights();
  fitCascades();
  fillFrame();

  // 1. shadow cascades
  bindGlobals(false);
  let shadowDraws = 0;
  if (shadowTex) {
    const before = g.counters.draws;
    for (let c = 0; c < shadowLayers.length; c++) {
      if (!shDue[c]) continue;
      shadowLayers[c].bind();
      g.state(ST_CLEAR);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      setPass('shadow', shadowVP[c], shadowFrustum[c], c);
      g.state(g.OPAQUE); g.state(ST_SHADOW);
      runHook('shadow');
    }
    g.state(ST_NO_OFFSET);
    shadowDraws = g.counters.draws - before;
  }
  bindGlobals(true);

  // 2. opaque → main (MSAA HDR)
  main.bind();
  g.state(ST_CLEAR);
  gl.clearColor(env.fogColor[0], env.fogColor[1], env.fogColor[2], 1); gl.clearDepth(1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  setPass('opaque', cam.viewProj, cam.frustum, -1);
  g.state(g.OPAQUE);
  runHook('opaque');

  // 3. resolve colour + depth for the later passes
  main.blitTo(resolved, BLIT_ALL);
  pass.sceneColor = resolved.colors[0]; pass.sceneDepth = resolved.depth;
  main.bind();
  if (WB.lightAO) WB.lightAO.run(frame, main); // [light] screen-space occlusion on the opaque scene (ambient share only)

  // 4. sky at far depth
  setPass('sky', cam.viewProj, cam.frustum, -1);
  g.state(ST_SKY);
  runHook('sky');
  // 5. water
  setPass('water', cam.viewProj, cam.frustum, -1);
  g.state(g.OPAQUE);
  runHook('water');
  // 6. transparent / particles (premultiplied alpha; additive = alpha 0)
  setPass('transparent', cam.viewProj, cam.frustum, -1);
  g.state(ST_TRANSPARENT);
  runHook('transparent');

  // 7. resolve HDR colour → post (bloom, tonemap, grade, dither, FXAA) → canvas
  main.blitTo(resolved, BLIT_COLOR);
  g.state(ST_POST);
  post.run(resolved.colors[0], frame);

  // stats
  lastBusy = busyCount;
  const t1 = performance.now();
  msEma = msEma ? msEma * 0.9 + (t1 - t0) * 0.1 : t1 - t0;
  if (lastStamp) { const f = 1000 / Math.max(1, t0 - lastStamp); fpsEma = fpsEma ? fpsEma * 0.9 + f * 0.1 : f; }
  lastStamp = t0;
  stats.fps = fpsEma; stats.ms = msEma; stats.draws = g.counters.draws; stats.tris = g.counters.tris; stats.instances = g.counters.instances;
  stats.queue = lastBusy; stats.shadowDraws = shadowDraws; stats.tier = V.quality;
};

// ------------------------------------------------------------------ queries
/** World point → CSS pixels {x, y, z = view depth m}, or null when behind the camera. out optional. */
V.project = (p, out) => {
  const m = cam.viewProj, x = p.x, y = p.y, z = p.z;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w < NEAR) return null;
  const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
  const o = out || {};
  o.x = (nx * 0.5 + 0.5) * cssW; o.y = (0.5 - ny * 0.5) * cssH; o.z = w;
  return o;
};
/** {fps, ms (CPU ms in V.draw), draws, tris, queue (pending module work), instances, w, h, tier, lights, shadowDraws} */
V.stats = () => Object.assign({}, stats);
/** True when every module is initialised and none reported pending work last frame. */
V.idle = () => V.ok && frameIndex > 1 && lastBusy === 0 && modules.every((m) => m._ready);
/** Size of the render targets in pixels. */
V.size = () => ({ w: W, h: H, cssW, cssH });
/** Shader/link log lines collected by WB.gl (should stay empty). */
V.log = () => (g ? g.log.slice() : []);

// ------------------------------------------------------------------ standard material (shared by stand-ins and round-2 modules)
const STD_VS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
#ifdef INSTANCED
layout(location=4) in vec4 aI0;  // model matrix columns
layout(location=5) in vec4 aI1;
layout(location=6) in vec4 aI2;
layout(location=7) in vec4 aI3;
layout(location=8) in vec4 aITint; // rgb multiply, a = emissive scale
#endif
uniform mat4 uModel;
uniform vec4 uTint;      // rgb multiply, a = emissive scale (non-instanced)
out vec3 vP; out vec3 vN; out vec4 vCol; out float vEmis;
void main() {
#ifdef INSTANCED
  mat4 M = uModel * mat4(aI0, aI1, aI2, aI3);
  vec4 tint = aITint * uTint;
#else
  mat4 M = uModel; vec4 tint = uTint;
#endif
  vec4 wp = M * vec4(aPos, 1.0);
  vP = wp.xyz; vN = normalize(mat3(M) * aNrm);
  vCol = vec4(aCol.rgb * tint.rgb, aCol.a); vEmis = tint.a;
  gl_Position = uPassViewProj * wp;
}`;
const STD_FS = `
#include <lighting>
#include <fog>
in vec3 vP; in vec3 vN; in vec4 vCol; in float vEmis;
uniform vec3 uEmissive;
out vec4 oColor;
void main() {
#ifdef SHADOW
  oColor = vec4(0.0);
#else
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 c = wbShade(vCol.rgb, N, vP, vCol.a, uEmissive + vCol.rgb * vEmis);
  oColor = vec4(wbFog(c, vP), 1.0);
#endif
}`;
/**
 * Shared lit material for MeshData (pos, nrm, col = linear rgb + AO). opts: {instanced, shadow}.
 * Uniforms: uModel (mat4), uTint (vec4: rgb × colour, a = emissive scale), uEmissive (vec3 HDR add).
 * Instanced: attributes 4..7 = model matrix columns, 8 = tint (layout V.STD_INSTANCE_LAYOUT, 20 floats).
 */
V.standard = (opts = {}) => {
  const P = g.program('wb.standard', STD_VS, STD_FS, { defines: { INSTANCED: !!opts.instanced, SHADOW: !!opts.shadow } });
  if (!P._init) { P._init = true; P.set('uModel', MT.mat4()); P.set('uTint', [1, 1, 1, 0]); P.set('uEmissive', [0, 0, 0]); }
  return P;
};
V.STD_INSTANCE_LAYOUT = () => [{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }, { loc: 7, size: 4 }, { loc: 8, size: 4 }];
V.textures = tex;

/** [orch] 8: THE PAGE (docs/api/render.md §page). V.page({x, z}) — a page opens: everything that stands on the ground swings up in a
    wave from (x, z) outward (≈ 3.5 s to the far isles) · V.page({x, z, ripple: 0.05 … 0.25}) — a bell's ripple through it ·
    V.page(null) — still. Vertex shaders of standing things pass through wbPage / wbPageNod (chunk frame). */
const page = { x: 0, z: 0, t: 0, k: 0, end: 0 };
V.page = (o) => {
  if (!o) { page.k = 0; return; }
  if (o.ripple && page.k > 0) return; // never over an opening
  page.x = o.x; page.z = o.z; page.t = 0; page.k = o.ripple ? -Math.min(0.4, o.ripple) : 1; page.end = o.ripple ? 7 : 7.5;
};
V.pageOpen = () => page.k > 0;
/** [orch] 7a, tools: the chase camera starts afresh on the next frame (after a teleport its springs would otherwise carry the
    previous pose for a second: a tour stop shot 7 frames after another showed the earlier stop's pitch and lift). */
V.snapCamera = () => { if (camState) camState.init = false; };
WB.view = V;
})(typeof globalThis !== 'undefined' ? globalThis : this);
