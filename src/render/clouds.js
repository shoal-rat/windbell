/* the sea of cloud (owner: sky) — the module behind the six cut sheets of clouds-paper.js and the standing crests on them
   (sea-crests.js): the traveller's wake (a slit cut where she skims the top sheet) and the shadows of the islands on the sheets
   (a small map round the camera). Driven by src/render/sky.js: WB.skyClouds.init / update / draw / dispose. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const WAKE_N = 20;
const DBG = { off: false, noIsle: false };

// ------------------------------------------------------------------ the islands' shadows: each caster an ellipse smeared along the key's way down
const ISLE_VS = `
#include <frame>
layout(location = 0) in vec3 aPos;
layout(location = 4) in vec4 iA;          // x, top y, z, radius x
layout(location = 5) in vec4 iB;          // radius z, rotation, bottom y, strength
uniform vec4 uIsle;
out vec2 vQ;
flat out vec4 vA;
flat out vec4 vB;
void main() {
  vec3 L = uMoonDir.xyz;
  vec2 sh = L.xz / max(L.y, 0.08);
  vec2 p0 = iA.xz - sh * (iB.z - uIsle.w), p1 = iA.xz - sh * (iA.y - uIsle.w);
  float r = max(iA.w, iB.x) * 1.3 + 24.0 + 0.16 * max(iA.y - uIsle.w, 0.0);   // [air, 7a] room for the penumbra
  vec2 w = mix(min(p0, p1) - r, max(p0, p1) + r, aPos.xy * 0.5 + 0.5);
  vQ = w; vA = iA; vB = iB;
  gl_Position = vec4((w - uIsle.xy) * uIsle.z * 2.0, 0.0, 1.0);
}`;
const ISLE_FS = `
#include <frame>
in vec2 vQ;
flat in vec4 vA;
flat in vec4 vB;
uniform vec4 uIsle;
out vec4 oColor;
void main() {
  vec3 L = uMoonDir.xyz;
  vec2 sh = L.xz / max(L.y, 0.08);
  float c = cos(vB.y), s = sin(vB.y);
  mat2 R = mat2(c, -s, s, c);
  vec2 inv = 1.0 / vec2(vA.w, vB.x);
  // the axis over the sea point Q at height y lies at C − sh·(y − ys): ellipse distance a + b·y, nearest y on the caster
  vec2 a = (R * (vQ - vA.xz)) * inv, b = (R * sh) * inv;
  float y0 = vB.z - uIsle.w, y1 = vA.y - uIsle.w;
  float u = clamp(-dot(a, b) / max(dot(b, b), 1e-6), y0, y1);
  float e = length(a + b * u);
  // [air, 7a] the penumbra in metres grows with the height above the deck (light scattered in the cloud blurs it: 40 m up a
  // firm shadow, 300 m up a faint wide stain) and is never under 18 m (1.5 map texels: small islets printed square
  // shadows); a wide penumbra spreads the same shadow thinner
  float rm = sqrt(vA.w * vB.x);
  float pm = max(18.0, 6.0 + max(u, 0.0) * 0.13);
  float soft = pm / rm;
  float k = rm / (rm + 0.5 * pm);
  oColor = vec4(smoothstep(1.0 + soft, 1.0 - soft, e) * vB.w * k * k, 0.0, 0.0, 1.0);
}`;
const QUAD = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]), bounds: { min: [-1, -1, 0], max: [1, 1, 0] } };


// ------------------------------------------------------------------ state
let g = null, V = null, PS = null, PI = null, isleT = null, isleI = null, isleM = null, isleN = 0, age = 0, bakedX = 1e9, bakedZ = 1e9;
const ISLE_RES = 512, ISLE_EXT = 6144, ISLE_Y = -50;
const isleU = new Float32Array([0, 0, 1 / ISLE_EXT, ISLE_Y]);
const wake = new Float32Array(WAKE_N * 4), wakeBox = new Float32Array(4), wakeInfo = new Float32Array([0, 7.0, 4.5, 0]);
const ST_BLEND = { blend: 'premul', depthTest: false, depthWrite: false, cull: 'none', offset: null };
const ST_ADD = { blend: 'add', depthTest: false, depthWrite: false, cull: 'none', offset: null };

// [air] the shadow casters, from W.islands and W.formations (built once at init)
function buildIsles() {
  const W = WB.world;
  if (!W || !W.islands) return;
  const n = W.islands.length + (W.formations ? W.formations.length : 0);
  const data = new Float32Array(n * 8);
  let k = 0;
  for (const isl of W.islands) {
    const b = isl.bounds || {}, top = isl.y, bot = top + ((b.minY !== undefined ? b.minY : top - 20) - top) * 0.45;
    if (Math.max(isl.rx, isl.rz) < 4 || top < ISLE_Y - 5) continue;
    const o = k * 8;
    data[o] = isl.x; data[o + 1] = top; data[o + 2] = isl.z; data[o + 3] = isl.rx * 0.92;
    data[o + 4] = isl.rz * 0.92; data[o + 5] = isl.rot || 0; data[o + 6] = Math.max(bot, ISLE_Y); data[o + 7] = 0.9;
    k++;
  }
  for (const f of W.formations || []) {
    const pth = f.path; if (!pth || pth.length < 2) continue;
    const a = pth[0], z = pth[pth.length - 1];
    let r = 0; for (const q of pth) r = Math.max(r, q.r || 0);
    if (r < 1) continue;
    const o = k * 8;
    data[o] = (a.x + z.x) / 2; data[o + 1] = Math.max(a.y, z.y); data[o + 2] = (a.z + z.z) / 2; data[o + 3] = r * 0.9;
    data[o + 4] = r * 0.9; data[o + 5] = 0; data[o + 6] = Math.max(Math.min(a.y, z.y), ISLE_Y); data[o + 7] = 0.85;
    k++;
  }
  isleN = k;
  isleI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }], Math.max(1, k));
  isleI.update(data, k);
  isleM = g.mesh(QUAD, { instances: isleI });
}
/** The map follows the camera in whole texels; the key moves slowly: a fresh one every 8th frame is enough. */
function bakeIsles() {
  if (!isleT || !isleM || !isleN) return;
  const gl = g.gl, cam = V.camera, tx = ISLE_EXT / ISLE_RES * 8, x = Math.round(cam.pos.x / tx) * tx, z = Math.round(cam.pos.z / tx) * tx;
  if (x === bakedX && z === bakedZ && (++age & 7) !== 0) return;
  isleU[0] = bakedX = x; isleU[1] = bakedZ = z;
  isleT.bind();
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (DBG.noIsle) return;
  g.state(ST_ADD);
  PI.use(); PI.set('uIsle', isleU);
  isleM.draw(isleN);
}

function updateWake(frame) {
  const s = frame.sim, wk = s && s.wake;
  wakeInfo[0] = 0;
  wakeBox[0] = 1; wakeBox[2] = -1;
  if (!wk || !wk.n || !wk.x) return;
  const RING = wk.x.length, floorY = (WB.world && WB.world.FLOOR_Y) || -48;
  const clock = s.clock || 0, step = 4;
  let n = 0, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < wk.n && n < WAKE_N; i += step) {
    const k = (wk.head - i + RING * 4) % RING;
    const y = wk.y[k], age = clock - wk.t[k];
    const near = Math.max(0, Math.min(1, (floorY + 7 - y) / 6));
    const str = near * Math.exp(-Math.max(0, age) / 2.6);
    const o = n * 4;
    wake[o] = wk.x[k]; wake[o + 1] = y; wake[o + 2] = wk.z[k]; wake[o + 3] = str;
    if (str > 0.02) { x0 = Math.min(x0, wk.x[k]); x1 = Math.max(x1, wk.x[k]); z0 = Math.min(z0, wk.z[k]); z1 = Math.max(z1, wk.z[k]); }
    n++;
  }
  if (x1 < x0) return;
  const m = 14;
  wakeBox[0] = x0 - m; wakeBox[1] = z0 - m; wakeBox[2] = x1 + m; wakeBox[3] = z1 + m;
  wakeInfo[0] = n;
}

WB.skyClouds = {
  debug: DBG,
  init(gg, VV) {
    g = gg; V = VV; age = 0; bakedX = 1e9;
    PS = g.program('sky.cloudsPaper', WB.glsl.fullscreenVS, WB.cloudsPaper.fs(WAKE_N));
    PI = g.program('sky.isleShadow', ISLE_VS, ISLE_FS);
    isleT = g.target({ w: ISLE_RES, h: ISLE_RES, colors: ['r8'], depth: null, filter: 'linear' });
    buildIsles();
    WB.seaCrests.init(g, V);
  },
  resize() {},
  quality() {},
  update(frame) { updateWake(frame); bakeIsles(); WB.seaCrests.update(frame); },
  draw() {
    if (DBG.off || !PS) return;
    PS.use();
    PS.tex('uIsleShadow', isleT.colors[0]); PS.set('uIsle', isleU);
    PS.set('uMaxDist', Math.min(V.q.viewDist, 6000));
    PS.set('uSeaDr', WB.seaCrests.drift); PS.set('uSeaInk', WB.sky.seaInk); PS.set('uWake', wake); PS.set('uWakeBox', wakeBox); PS.set('uWakeInfo', wakeInfo);
    g.state(ST_BLEND); g.fullscreen();
    WB.seaCrests.draw();
  },
  dispose() {
    WB.seaCrests.dispose();
    if (isleT) isleT.dispose(); isleT = null;
    if (isleM) { isleM.dispose(); isleI.dispose(); } isleM = isleI = null;
    g = null;
  },
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
