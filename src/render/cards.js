/* WB.cards — people as cut paper standing in a folded world (docs/api/paper.md, docs/api/actors.md). Owner: cast.
   A figure of WB.charkit is drawn flat (its cut pieces, WB.charkit.cut) into a tile of an atlas from one of eight directions round it, about twelve times a
   second; the world shows that tile as a card: a white border cut round the outline, lit as ONE sheet, its shadow the cut-out itself. When the direction
   changes the card turns over like a page. The townsfolk share the atlas and the draw call: their tiles are drawn once.
     init(g) · update(order, frame) pictures of this frame · still(f, az, near, i) a picture that stays (townsfolk) · add(…) one more card this frame ·
     draw(pass) every card, one instanced draw (shadow and opaque) · params · stats */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const CK = WB.charkit, TAU = Math.PI * 2, OCT = Math.PI / 4;
const params = { w: 2048, h: 3072, step: 1 / 12, stepFar: 1 / 5, border: 0.034, flip: 0.24, tilt: 0.55, perFrame: 2, grow: 0.1, growK: 1.2, growT: 0.55, stepFast: 1 / 22 };
const TILE_VS = `
layout(location=0) in vec3 aPos;      // x: which corner
layout(location=4) in vec4 aA; layout(location=5) in vec4 aB; layout(location=6) in vec4 aC;   // x0 y0 x1 y1 · x2 y2 glow alpha · rgb kind
flat out vec4 vC; flat out vec2 vK;
void main() { vec2 p = aPos.x < 0.5 ? aA.xy : aPos.x < 1.5 ? aA.zw : aB.xy; vC = vec4(aC.rgb, aB.w); vK = vec2(aB.z, aC.w); gl_Position = vec4(p, 0.0, 1.0); }`;
const TILE_FS = `
flat in vec4 vC; flat in vec2 vK;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;   // the picture (square root, premultiplied) · x glow, y paper there
void main() { oA = vec4(vC.rgb * vC.a, vC.a); float k = vK.y * step(0.4, vC.a); oB = vec4(vK.x * vC.a, k, 0.0, vK.y * vC.a); }`;
const CARD_VS = `
#include <frame>
layout(location=0) in vec3 aPos;      // x −1 … 1 across, y 0 … 1 up
layout(location=4) in vec4 aA;        // xyz middle, w half size (m)
layout(location=5) in vec4 aB;        // xy right (world xz), z lean back (rad), w turn in its own plane (rad)
layout(location=6) in vec4 aC;        // tile in the atlas: xy origin, zw size (z < 0: mirrored)
layout(location=7) in vec4 aD;        // x flash, y glow, z border (m), w stretch along her own axis (0 = none, −0.1 = a tenth shorter and a little wider)
layout(location=8) in vec4 aE;        // rgb the cut edge (square root), w how far the card reaches past its picture (> 0: the edge of a duel, a wide one)
layout(location=9) in float aBow;     // [duelview] 8s a blow: her middle is pushed aside and back by this share of her half size, head and feet stay (0: flat)
out vec2 vUv; out vec3 vP; out vec2 vQ; flat out vec4 vT; flat out vec4 vD; flat out vec3 vN; flat out vec4 vE;
void main() {
  vec3 R = vec3(aB.x, 0.0, aB.y); float lean = aB.z;
  if (wbShadowPass()) { vec2 l = uKeyDir.xz; float n = length(l); l = n > 0.05 ? l / n : vec2(0.0, 1.0); vec3 S = vec3(l.y, 0.0, -l.x); R = dot(S, R) < 0.0 ? -S : S; lean = 0.0; }   // the shadow of the whole cut-out
  vec3 F = vec3(R.z, 0.0, -R.x);
  float gr = 1.0 + max(aE.w, 0.0), y = aPos.y * 2.0 - 1.0, cl = cos(lean), sl = sin(lean), ct = cos(aB.w), st = sin(aB.w);
  vec3 U = vec3(0.0, cl, 0.0) - F * sl; vec2 q = vec2(aPos.x * (1.0 - 0.6 * aD.w), y * (1.0 + aD.w)); q.x += aBow * (1.0 - y * y); q = vec2(q.x * ct - q.y * st, q.x * st + q.y * ct);
  vec3 P = aA.xyz + (R * q.x + U * q.y) * aA.w * gr - F * (abs(aBow) * 0.8 * (1.0 - y * y) * aA.w); vE = vec4(aE.rgb, step(1e-5, aE.w));
  vP = P; vN = normalize(F * cl + vec3(0.0, sl, 0.0) - U * (abs(aBow) * 3.0 * y)); vQ = vec2(aPos.x, y) * gr; vD = vec4(aD.xyz, aA.w);
  float m = aC.z < 0.0 ? -aPos.x : aPos.x; vT = vec4(aC.xy, abs(aC.z), aC.w); vUv = aC.xy + (vec2(m, y) * gr * 0.5 + 0.5) * vT.zw;
  gl_Position = uPassViewProj * vec4(P, 1.0);
  // the card keeps its place in the picture but is tested a hand's breadth nearer to the eye: a step, a table edge, the sheet under her soles never cut into it
  if (!wbShadowPass()) { vec3 e = uCamPos.xyz - P; float d = length(e); vec4 q = uPassViewProj * vec4(P + e / max(d, 1e-3) * min(0.24, d * 0.2), 1.0); if (q.w > 0.01) gl_Position.z = q.z / q.w * gl_Position.w; }
}`;
const CARD_FS = `
#include <lighting>
#include <fog>
#include <paper>
in vec2 vUv; in vec3 vP; in vec2 vQ; flat in vec4 vT; flat in vec4 vD; flat in vec3 vN; flat in vec4 vE;
uniform sampler2D uTile; uniform sampler2D uAux; uniform float uMs;   // uMs 1: multisampled target, alpha is coverage
out vec4 oColor;
vec2 inTile(vec2 q) { vec2 h = 1.0 / vec2(textureSize(uAux, 0)); return clamp(q, vT.xy + h, vT.xy + vT.zw - h); }   // a texel inside: what an older, larger picture left beside the tile never shows
void main() {
  vec2 dx = dFdx(vQ), dy = dFdy(vQ); float px = max(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))) * vD.w;   // metres a pixel covers
  vec2 gx = dFdx(vUv), gy = dFdy(vUv), mu = vT.zw / (2.0 * vD.w);        // metres → atlas
  vec4 a0 = texture(uAux, inTile(vUv));
  if (wbShadowPass()) { if (a0.y < 0.5) discard; oColor = vec4(1.0); return; }
  // the outline of the cut: the figure grown by the border (about 3.5 cm; far away never less than a pixel)
  float rb = max(vD.z, px * 1.05), g1 = a0.y, g2 = a0.y;
  for (int i = 0; i < 12; i++) { float a = float(i) * 0.5235988 + 0.2; vec2 d = vec2(cos(a), sin(a)); g1 = max(g1, texture(uAux, inTile(vUv + d * rb * mu)).y); }
  if (rb > px * 1.8) for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; vec2 d = vec2(cos(a), sin(a)); g2 = max(g2, texture(uAux, inTile(vUv + d * rb * 0.66 * mu)).y); }
  float body = max(g1, g2), cov = clamp((body - 0.5) / max(fwidth(body), 0.05) + 0.5, 0.0, 1.0); if (cov < (uMs > 0.5 ? 0.02 : 0.5)) discard;
  vec4 art = 0.25 * (texture(uTile, inTile(vUv + gx * 0.25 + gy * 0.12)) + texture(uTile, inTile(vUv - gx * 0.25 - gy * 0.12)) + texture(uTile, inTile(vUv - gx * 0.12 + gy * 0.25)) + texture(uTile, inTile(vUv + gx * 0.12 - gy * 0.25)));
  float rim = rb > px * 1.8 ? mix(0.9, 1.0, smoothstep(0.3, 0.7, g2)) : 1.0;   // the cut edge itself, a touch darker
  vec3 ec = vE.w > 0.5 ? mix(vec3(0.99, 0.975, 0.93), vE.rgb, smoothstep(0.35, 0.65, g2)) : vec3(0.982, 0.972, 0.945) * rim;   // in a duel: her own colour, and a thin white line round it
  vec3 e = art.rgb + ec * (1.0 - art.a), alb = e * e;
  alb = wbDye(alb, mix(vec3(0.5, 0.0, 0.5), wbSheet(vQ * vD.w * 0.9), 0.35));
  // one sheet, one light: the printed colour in the light of the hour, one flat step down in the shade of a tree or a roof
  vec3 L = uKeyDir.xyz, P = vP; float nt = wbNight(), sh = wbShadowK(P + L * 1.2, vN, 0), nl = dot(vN, L), W = wbWhite();
  float lit = sh * mix(0.72, 1.0, smoothstep(-0.35, 0.35, nl));
  vec3 kt = uKeyColor.rgb / max(max(uKeyColor.r, max(uKeyColor.g, uKeyColor.b)), 1e-4), st = uSkyAmb.rgb / max(max(uSkyAmb.r, max(uSkyAmb.g, uSkyAmb.b)), 1e-4);
  vec3 col = alb * (W * mix(1.0, 0.56, nt)) * mix(mix(vec3(0.66), st * 0.72, 0.4), mix(vec3(1.0), kt, 0.45), lit);
  vec3 pl = wbPointLights(P, vN) * 0.8; float pm = max(pl.r, max(pl.g, pl.b)); col += alb * pl / (1.0 + pm / (0.42 * W * mix(1.0, 0.6, nt)));   // a lamp warms her, never burns her white
  col += alb * a0.x * vD.y * 1.5 * wbGlowGain() * step(0.5, a0.y);
  col = mix(col, ec * ec * W * mix(0.96, 0.8, nt), vE.w * (1.0 - art.a) * 0.85);   // that edge keeps its light in the shade and by night: who is where is seen at a glance
  col = mix(col, vec3(1.15, 1.1, 1.05) * W, vD.x);
  oColor = vec4(max(wbFog(col, P), 0.0), uMs > 0.5 ? cov : 1.0);
}`;
let g = null, rt = null, tileP = null, cardP = null, quad = null, cardI = null, triM = null, triI = null, stillKey = 0;
const slots = [], MAXC = 80, TRIS = 26000;
const CF = 21, cardA = new Float32Array(MAXC * CF), triA = new Float32Array(TRIS * 12); let nCards = 0, built = -1, nTri = 0;
const ST = { blend: 'off', depthTest: true, depthWrite: true, depthFunc: 'less', cull: 'none' }, ST_TILE = { blend: 'premul', depthTest: false, depthWrite: false, cull: 'none' }, ST_FLAT = { cull: 'none' }, ST_BACK = { cull: 'back' };
const stats = { tiles: 0, cards: 0, tris: 0 };
const FOLK0 = 2048, FOLKS = 256;   // the lower third of the atlas: 8 × 4 pictures that stay
function init(gg) {
  g = gg; rt = null; stillKey++; built = -1;
  tileP = g.program('wb.card.tile', TILE_VS, TILE_FS); cardP = g.program('wb.card', CARD_VS, CARD_FS);
  const pos = [], idx = [], N = 6; for (let i = 0; i <= N; i++) pos.push(-1, i / N, 0, 1, i / N, 0); for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  cardI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }, { loc: 7, size: 4 }, { loc: 8, size: 4 }, { loc: 9, size: 1 }], MAXC); quad = g.mesh({ pos: new Float32Array(pos), idx: new Uint32Array(idx), bounds: null }, { instances: cardI });
  triI = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], TRIS); triM = g.mesh({ pos: new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]), bounds: null }, { instances: triI });
  slots.length = 0; slots.push({ x: 0, y: 0, s: 1024 }); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (i > 1 || j > 1) { if (j < 3) slots.push({ x: i * 512, y: j * 512, s: 512 }); }
  for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) slots.push({ x: i * 256, y: 1536 + j * 256, s: 256 });   // one 1024, eight 512, sixteen 256: a fair of two dozen
}
function atlas() { if (!rt) { rt = g.target({ w: params.w, h: params.h, colors: ['rgba8', 'rg8'], depth: null, filter: 'linear' }); fresh = true; } }
let fresh = false;
const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
let begun = false;
function open() { if (begun) return; begun = true; nTri = 0; const gl = g.gl; g.bindFramebuffer(rt.fbo); g.viewport(0, 0, params.w, params.h); g.state(ST_TILE); gl.enable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); if (fresh) { fresh = false; gl.scissor(0, 0, params.w, params.h); gl.clear(gl.COLOR_BUFFER_BIT); } }
/** The pieces of the last WB.charkit.cut → the tile (x, y, side px) of the atlas, c gets its middle and half size (m round her root). */
function take(b, x, y, px, c) {
  const gl = g.gl, bd = params.border * 1.5; open(); gl.scissor(x, y, px, px); gl.clear(gl.COLOR_BUFFER_BIT);
  c.mx = (b.x0 + b.x1) / 2; c.my = (b.y0 + b.y1) / 2; c.half = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 + bd; c.u = x; c.v = y; c.px = px;
  const S = params.w, H = params.h, k = px / (2 * c.half);
  // tile pixels → clip space: x and y have different scales, so emit in pixels and scale here
  const n0 = nTri; nTri = CK.emit(triA, nTri, c.mx, c.my, k, x + px / 2, y + px / 2, TRIS);
  for (let i = n0; i < nTri; i++) { const o = i * 12; triA[o] = triA[o] * 2 / S - 1; triA[o + 1] = triA[o + 1] * 2 / H - 1; triA[o + 2] = triA[o + 2] * 2 / S - 1; triA[o + 3] = triA[o + 3] * 2 / H - 1; triA[o + 4] = triA[o + 4] * 2 / S - 1; triA[o + 5] = triA[o + 5] * 2 / H - 1; }
  stats.tiles++;
}
function close() {
  if (!begun) return; begun = false; const gl = g.gl; gl.disable(gl.SCISSOR_TEST);
  if (nTri) { triI.update(triA, nTri); tileP.use(); triM.draw(nTri); } stats.tris = nTri; g.bindFramebuffer(null);
}
/** The tilt of a picture: a body that lies along its flight is shown as a card that lies in the picture. */
function tiltOf(f, az) { const c = Math.cos(az - f.ry); return -c * f.rp * (0.3 + 0.55 * (0.5 - 0.5 * c)); }
/** Take the pictures that are due. order: nearest first (WB.actors), figures posed. */
function update(order, frame) {
  if (!g) return; atlas(); built = -1; duel = !!(frame.sim && frame.sim.phase === 'fight'); { const q = Math.min(0.1, frame.dt || 0); const out = !(frame.sim && frame.sim.phase !== 'explore'); own = frame.sim && frame.sim.frozen ? (out ? 1 : 0) : out ? Math.min(1, own + q * 1.2) : Math.max(0, own - q * 2.5); if (order.length) for (let i = 0; i < order.length; i++) { const e = order[i]; if (e.kind !== 'traveller') continue; const w = e.st && e.st.gnd ? 1 : 0; e.foot = e.foot === undefined ? w : e.foot + (w - e.foot) * Math.min(1, q * 7); break; } } pxm = 2 * Math.tan((WB.view.camera.fov || 0.94) / 2) / Math.max(1, frame.height || 810); nExtra = 0; stats.tiles = 0;
  const eye = frame.eye, now = frame.time, dt = Math.min(0.1, frame.dt || 0), cam = WB.view.camera, ppm = (frame.H || (WB.view.g && WB.view.g.canvas ? WB.view.g.canvas.height : 810)) / 2 / Math.tan((cam.fov || 0.94) / 2);
  const big = order.length && order[0].d < 14 ? 0 : -1; let next = 1, left = params.perFrame; const crowd = Math.max(1, order.length / 9);   // a crowd shares the pictures of a frame: nobody is left standing still
  for (let i = 0; i < order.length; i++) {
    const e = order[i], f = e.fig; if (!f) continue;
    const c = e.card || (e.card = { q: null, turn: 0, slot: -1, at: -1, mx: 0, my: 0, half: 1, u: 0, v: 0, px: 0, type: null, dir: 1, nextQ: 0 });
    const si = i === big ? 0 : next++; if (si >= slots.length) { c.slot = -1; continue; }
    // which of the eight pictures: the eye's direction round the figure, with a dead band
    const wh = f.whirl || 0, rel = wrap(Math.atan2(eye[0] - e.x, eye[2] - e.z) - f.ry - wh), near = Math.round(rel / OCT); let snap = false; c.res = 0;
    if (wh && c.q !== null) { c.turn = 0; if (near !== c.q) { c.q = near; snap = true; } c.res = wrap(rel - c.q * OCT); }   // a turn round her own axis: a new picture every eighth, the page turned by what is left
    if (c.q === null) c.q = near; else if (Math.abs(wrap(rel - c.q * OCT)) > OCT * 0.72 && c.turn <= 0) { c.nextQ = near; c.dir = wrap(rel - c.q * OCT) > 0 ? 1 : -1; c.turn = 1; }
    let due = snap || f.now || c.slot !== si || c.type !== f.type || now - c.at >= (f.fast ? params.stepFast : (e.d < 40 ? params.step : params.stepFar) * (e.kind === 'traveller' ? 1 : crowd)) || now < c.at;
    if (c.turn > 0) { const b = c.turn; c.turn = Math.max(0, c.turn - dt / params.flip); if (b > 0.5 && c.turn <= 0.5) { c.q = c.nextQ; due = true; } }
    if (!due || (left <= 0 && c.slot === si && !f.now)) continue;
    left--; f.now = false;
    const s = slots[si], az = f.ry + c.q * OCT, b = CK.cut(f, az, tiltOf(f, az), e.d < 26);
    if (!(b.x1 > b.x0)) { c.slot = -1; continue; }
    const size = Math.max(b.x1 - b.x0, b.y1 - b.y0) * (f.scale || 1), px = Math.min(s.s, Math.max(64, Math.ceil(size * ppm / Math.max(1, e.d) * 2 / 16) * 16));
    take(b, s.x, s.y, px, c); c.slot = si; c.type = f.type; c.at = now;
  }
  close();
}
/** A picture that stays: figure f from azimuth az into place i (0 … 31) of the lower third. Returns its card {mx, my, half, u, v, px}. Call between begin and end of an update (openStill / closeStill). */
function still(f, az, i, near) { atlas(); const c = {}, b = CK.cut(f, az, 0, near !== false); take(b, (i % 8) * FOLKS, FOLK0 + Math.floor(i / 8) * FOLKS, FOLKS, c); return c; }
// ------------------------------------------------------------------ the cards of a frame
let fwd = [0, 1];
function right() { // parallel to the picture plane, upright
  const cam = WB.view.camera; let fx = cam.fwd[0], fz = cam.fwd[2]; const fl = Math.hypot(fx, fz);
  if (fl < 0.05) { fx = -cam.up[0] * Math.sign(cam.fwd[1]) || 0; fz = -cam.up[2] * Math.sign(cam.fwd[1]) || 1; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; } else { fx /= fl; fz /= fl; }
  fwd[0] = fx; fwd[1] = fz; const pitch = Math.asin(Math.max(-1, Math.min(1, cam.fwd[1]))); return Math.sign(-pitch) * Math.max(0, Math.abs(pitch) - params.tilt);
}
function card(x, y, z, half, gx, gz, lean, turn, c, mirror, flash, glow, border, sq, bow) {
  if (nCards >= MAXC) return; const o = nCards++ * CF; cardA[o + 20] = bow || 0; const S = params.w, H = params.h; cardA[o + 16] = EG.c[0]; cardA[o + 17] = EG.c[1]; cardA[o + 18] = EG.c[2]; cardA[o + 19] = EG.w;
  cardA[o] = x; cardA[o + 1] = y; cardA[o + 2] = z; cardA[o + 3] = half; cardA[o + 4] = gz; cardA[o + 5] = -gx; cardA[o + 6] = lean; cardA[o + 7] = turn;
  cardA[o + 8] = c.u / S; cardA[o + 9] = c.v / H; cardA[o + 10] = (mirror ? -1 : 1) * c.px / S; cardA[o + 11] = c.px / H; cardA[o + 12] = flash; cardA[o + 13] = glow; cardA[o + 14] = border; cardA[o + 15] = sq || 0;
}
/* [duelview] 8s who is who in a duel: a cut edge of warm white round the traveller, of her own colour (and a thin white line) round the keeper, never thinner than
   2 and 3.4 pixels however far they are; the card reaches as far past its picture as the edge needs. Nobody else has one. */
const EDGE = Object.create(null), EG = { c: [0, 0, 0], w: 0 }, NOEDGE = [0, 0, 0]; let duel = false, pxm = 0.0012;
const EDGED = Object.create(null); // by day: a keeper in the blue of the air gets a deep edge (青女 before the clouds of noon)
function edgeOf(e) { const MAP = WB.fxPaper && WB.fxPaper.F.night < 0.4 ? EDGED : EDGE; let c = MAP[e.kind === 'traveller' ? '' : e.who]; if (c) return c; const C = WB.colour, k = e.kind === 'traveller' ? null : C.STAGE['k_' + e.who] || C.STAGE.k_xianyue, l = C.lin(k ? [MAP === EDGED && k[2] > 185 && k[2] < 270 ? 0.53 : Math.max(0.60, Math.min(0.80, k[0])), Math.max(0.13, k[1]), k[2]] : [0.985, 0.030, 85]); return (MAP[e.kind === 'traveller' ? '' : e.who] = [Math.sqrt(Math.max(0, l[0])), Math.sqrt(Math.max(0, l[1])), Math.sqrt(Math.max(0, l[2]))]); }
/** The width of the edge (m) of entry e whose border would be bd; sets EG (its colour, how far the card must reach past its half size). */
function edge(e, bd, half, margin) { if (!duel || e.kind !== 'traveller' && e.kind !== 'keeper') { EG.c = NOEDGE; EG.w = 0; return bd; } EG.c = edgeOf(e); const w = Math.max(bd, pxm * e.d * (e.kind === 'traveller' ? 2.1 : 3.4)); EG.w = Math.max(1e-4, (w * 1.15 - margin) / half); return w; }
const extra = []; for (let i = 0; i < 64; i++) extra.push({ x: 0, y: 0, z: 0, k: 1, c: null, mirror: false, turn: 0, page: 0 }); let nExtra = 0;
/** One more card this frame (townsfolk): a still c with its root at (x, y, z), scale k, mirrored or not, rocked by `turn`, its page turned by `page` (rad). */
function add(c, x, y, z, k, mirror, turn, page) { if (nExtra >= extra.length) return; const q = extra[nExtra++]; q.c = c; q.x = x; q.y = y; q.z = z; q.k = k; q.mirror = mirror; q.turn = turn || 0; q.page = page || 0; }
/** How much larger than life a figure is drawn at its distance: people a little from 14 m on, the keeper of a duel 1 up to 14 m and 2.2 from 45 m on.
    [duelview] 8s the traveller 1 up to 8 m and 1.55 from 15 m on (at full wind she carries the picture); in a duel never: there a hit is read at her true size (free 0 … 1: how far out of a duel). */
let own = 1; const ownGrow = (d, free) => { const t = Math.min(1, Math.max(0, (d - 8) / 7)); return 1 + params.growT * (free === undefined ? own : free) * t * t * (3 - 2 * t); };
function grow(e, free) { if (e.kind === 'traveller') return ownGrow(e.d, free); const t = Math.min(1, Math.max(0, (e.d - 14) / (e.kind === 'keeper' ? 31 : 12))); return 1 + (e.kind === 'keeper' ? params.growK * t * t * (3 - 2 * t) : params.grow * t); }
/** How far a card is turned out of the picture plane: what is left of the angle it was cut for, the paper opening, the page turn of a new direction, and, very near, edge-on (never a card across the lens; 99 = not drawn). */
function turnOf(e, c) {
  let turn = (c.res || 0) + (e.open < 1 ? (1 - e.open) * 1.54 : 0); if (c.turn > 0) turn = (c.turn > 0.5 ? (1 - c.turn) * 2 : -c.turn * 2) * (Math.PI / 2) * c.dir;
  const nr = e.kind === 'traveller' ? 2.2 : 3; if (e.d < nr) { if (e.d < nr - 1.1) return 99; turn += (nr - e.d) / 1.1 * 1.5; }
  return turn;
}
function build(order) {
  nCards = 0; const over = right(), fx = fwd[0], fz = fwd[1], bd = params.border;
  for (let i = 0; i < order.length; i++) {
    const e = order[i], c = e.card, f = e.fig; if (!c || c.slot < 0) continue;
    const turn = turnOf(e, c); if (turn > 9) continue;
    const ct = Math.cos(turn), sn = Math.sin(turn), gx = fx * ct + fz * sn, gz = -fx * sn + fz * ct;
    // a little larger than life from 20 m on, so that people are found; the keeper of a duel much larger (WB.cards.grow): grown from the feet
    const sc = f.scale || 1, gk = grow(e), sole = e.kind === 'traveller' ? e.foot || 0 : e.mid ? 0 : 1, lift = (c.my - c.half) * (1 - gk) * sc * sole, k = sc * gk, kp = sc * (1 + (gk - 1) * sole); // [duelview] in the air she grows round her middle (e.mid: the bird too)
    // turned in the plane of the picture round her middle (a bank), stretched or squashed from her feet or her middle (f.sqY)
    const sp = f.spin || 0, sq = (f.sq || 1) - 1, y0 = f.sqY || 0, my = (c.my - y0) * (1 + sq) + y0, mx = c.mx * (1 - 0.6 * sq), cs = Math.cos(sp), sn2 = Math.sin(sp), ox = mx * cs - my * sn2, oy = mx * sn2 + my * cs;
    const wide = edge(e, bd * sc * (e.kind === 'keeper' ? 1 + 0.75 * (gk - 1) : 1), c.half * k, bd * 1.5 * k);
    card(f.rootP[0] + gz * ox * kp, f.rootP[1] + oy * kp + lift, f.rootP[2] - gx * ox * kp, c.half * k, gx, gz, over, sp, c, false, Math.min(1, f.flash || 0), f.glow, wide, sq, f.bow || 0);
  }
  EG.c = NOEDGE; EG.w = 0; for (let i = 0; i < nExtra; i++) { const q = extra[i], c = q.c, k = q.k, ct = Math.cos(q.page), sn = Math.sin(q.page), gx = fx * ct + fz * sn, gz = -fx * sn + fz * ct; card(q.x + gz * c.mx * k * (q.mirror ? -1 : 1), q.y + c.my * k, q.z - gx * c.mx * k * (q.mirror ? -1 : 1), c.half * k, gx, gz, over, q.turn, c, q.mirror, 0, 1, bd * k); }
  cardI.update(cardA, nCards); stats.cards = nCards;
}
/** Every card of the frame in one draw (shadow pass and opaque pass). */
function draw(pass, order) {
  if (!g || !rt) return 0; if (built < 0) { build(order); built = 1; } if (!nCards) return 0;
  const ms = pass.kind !== 'shadow' && (WB.view.q.msaa || 0) > 0, gl = g.gl;
  g.state(pass.kind === 'shadow' ? ST_FLAT : ST);
  cardP.use(); cardP.tex('uTile', rt.colors[0]); cardP.tex('uAux', rt.colors[1]); cardP.set('uMs', ms ? 1 : 0);
  if (ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); quad.draw(nCards); if (ms) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  if (pass.kind === 'shadow') g.state(ST_BACK); return nCards;
}
WB.cards = { grow, turnOf, edge, EG, init, update, still, stillEnd: close, add, draw, params, stats, stillKey: () => stillKey, _rt: () => rt };
})(typeof globalThis !== 'undefined' ? globalThis : this);
