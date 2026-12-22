/* slot water, part 2 (owner: water) — W.falls as hanging paper: a water fall is a bundle of 5–12 strips in three blues and
   white, rolled over the lip, folded along the middle, swaying a little and sliding past each other, their ends cut like
   ribbons; at the foot white scalloped curls and a toss of paper flecks. A cloud fall (云瀑) is the same with broad white
   sheets whose sides are cut in scallops. No spray, no mist, no translucency: solid paper, drawn with the opaque things.
   Each fall's path is traced once at init: the lip is found at the crest the water spills over, then a particle
   slides over the ground (hugging the terrain top) and falls free where the ground drops away, until it meets
   water, the target height or the cloud sea. One merged mesh holds every strip and curl (1 draw), one instanced batch the
   flecks (1 draw); all motion is in the vertex shader. Called by src/render/water.js (init/update/draw/dispose). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const V = WB.view;
const GRAV = 9.8;

const RVS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;   // across the strip (unit)
layout(location=2) in vec4 aCol;   // metres from the lip, metres to the end, paper (0..3 shallow .. deep, 4 white) + 8 × kind (0 strip, 1 cloud sheet, 2 curl), seed
layout(location=3) in vec2 aUv;    // across −1..1, time of flight (s) · curls: place in the disc
out vec3 vP; out vec3 vR; out vec4 vCol; out vec2 vUv; flat out ivec2 vKind;
void main() {
  int code = int(aCol.z + 0.5), kind = code >> 3; float t = uTime.x, sd = aCol.w;
  vec3 P = aPos;
  if (kind == 2) P.y += 0.06 * sin(t * 2.1 + sd * 40.0);
  else {                                                        // a strip hangs from its lip: the further down, the wider it swings, each in its own time
    float k = kind == 1 ? 0.5 : 1.0, w = min(aCol.x * 0.022, 0.55) * k * (0.5 + uWind.z);
    P += aNrm * (w * sin(t * (0.55 + 0.5 * sd) * k + sd * 31.0 - aCol.x * 0.09)) + vec3(uWind.x, 0.0, uWind.y) * (w * 0.6 * sin(t * 0.7 * k + sd * 17.0 - aCol.x * 0.07));
  }
  // far away a strip never gets thinner than a pixel and a half
  if (kind == 0) P += aNrm * aUv.x * max(0.0, length(uCamPos.xyz - aPos) * 0.0012 - 0.35);
  vP = P; vR = P - uCamPos.xyz; vCol = aCol; vUv = aUv; vKind = ivec2(kind, code & 7);
  gl_Position = uPassViewProj * vec4(P, 1.0);
}`;
const RFS = () => `
#include <lighting>
#include <fog>
#include <noise>
#include <paper>
in vec3 vP; in vec3 vR; in vec4 vCol; in vec2 vUv; flat in ivec2 vKind;
out vec4 oColor;
${WB.water.glsl}
void main() {
  float u = vUv.x, t = uTime.x, sd = vCol.w, fw = max(length(fwidth(vP)) * 0.7071, 1e-4), au = abs(u);
  vec3 c = wBlue(vKind.y);
  if (vKind.x == 2) {                                           // a curl of foam: a white fan with rings printed in it
    float r = length(vUv), f = max(fwidth(r), 1e-3), d = min(abs(r - 0.72), abs(r - 0.42));
    c = mix(c, wBlue(0), (1.0 - smoothstep(0.05 - f, 0.05 + f, d)) * 0.7);
  } else if (vKind.x == 1) {                                    // a cloud sheet: sides cut in scallops, arcs sliding down it
    float m = vCol.x - t * 1.6, e = 0.97 - 0.2 * abs(sin(m * 0.21 + sd * 9.0)) - 0.05 * sin(m * 0.07 + sd * 5.0);
    if (au > e || vCol.y < 3.0 * abs(sin(u * 5.0 + sd * 7.0))) discard;
    float ink = wbSeigaiha(vec2(u * 0.9 + sd * 3.0, m * 0.11));
    c = wbPrint(c, ink, -0.08); c = mix(c, c * 1.08 + 0.07, (1.0 - smoothstep(0.04, 0.07, e - au)) * (1.0 - smoothstep(0.5, 2.0, fw)));
  } else {
    if (vCol.y < 0.55 * (1.0 - au) + 0.02) discard;             // its end is cut like a ribbon
    float fl = (vUv.y - t * 0.8) * 1.5 + sd * 13.0, cell = floor(fl), ff = fract(fl), h = wbHash12(vec2(cell, sd * 97.0));
    float o = (wbHash12(vec2(cell + 5.0, sd * 61.0)) - 0.5) * 0.9, fu = max(fwidth(u), 1e-3);
    float dash = (1.0 - smoothstep(0.10 - fu, 0.10 + fu, abs(u - o))) * smoothstep(0.12, 0.16, ff) * (1.0 - smoothstep(0.72, 0.76, ff)) * step(h, 0.62);
    c = mix(c, vKind.y == 4 ? wBlue(0) : wBlue(4), dash * 0.85 * (1.0 - smoothstep(0.25, 0.8, fu)));   // slots punched in it slide down with the water
    c = mix(c, c * 1.08 + 0.06, smoothstep(0.86, 0.9, au) * (1.0 - smoothstep(0.2, 0.6, fu)));
    c *= u > 0.0 ? 1.0 : 0.93;                                  // folded along the middle
  }
  vec3 N = wbFacet(vR, vec3(0.0, 1.0, 0.0)), P = vP;
  float sh = wbShadow(P, N), face = 0.80 + 0.20 * smoothstep(-0.3, 0.5, dot(N, uKeyDir.xyz));
  vec3 col = c * mix(wShade(), vec3(1.0), mix(0.35, 1.0, sh)) * face * wbWhite() + c * wbPointLights2(P, N, 0.5);
  oColor = vec4(clamp(wbFog(col, P), 0.0, 1024.0), 1.0);
}`;
const SVS = `
#include <frame>
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 iA;   // x y z size
layout(location=5) in vec4 iB;   // velocity xyz, life
layout(location=6) in vec4 iC;   // phase seed, spin, kind (0 tossed up at a foot, 1 falling beside the strips), paper
out vec3 vP; flat out int vPaper;
void main() {
  float ph = fract(uTime.x / iB.w + iC.x), a = iC.y * (uTime.x + iC.x * 50.0), sz = iA.w * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.85, 1.0, ph));
  vec3 c = iA.xyz + iB.xyz * ph * iB.w; if (iC.z < 0.5) c.y -= 2.6 * ph * ph * iB.w * iB.w; else c.xz += 0.35 * vec2(sin(a * 0.7), cos(a * 0.9));
  vec3 X = vec3(cos(a), sin(a * 1.3) * 0.6, sin(a)), Y = vec3(-sin(a) * 0.5, cos(a * 1.3), cos(a) * 0.5);   // a tumbling scrap
  vP = c + (X * aPos.x + Y * aPos.y * 0.7) * sz; vPaper = int(iC.w + 0.5);
  gl_Position = uPassViewProj * vec4(vP, 1.0);
}`;
const SFS = () => `
#include <lighting>
#include <fog>
in vec3 vP; flat in int vPaper;
out vec4 oColor;
${WB.water.glsl}
void main() { oColor = vec4(clamp(wbFog(wBlue(vPaper) * wbWhite(), vP), 0.0, 1024.0), 1.0); }`;

// ================================================================== path tracing (init only)
const S1 = { m: 0, h: 0, d: 0, top: 0, bot: 0 }, C1 = {};
function groundAt(isls, x, z, yMax) {        // highest top ≤ yMax among nearby islands, or −1e9
  let best = -1e9;
  for (const isl of isls) {
    WB.world.sample(isl, x, z, S1);
    if (S1.m > 0.05 && S1.top <= yMax && S1.top > best) best = S1.top;
  }
  return best;
}
function waterAt(isls, x, z) {
  for (const isl of isls) { WB.world.cover(isl, x, z, C1); if (C1.m > 0 && C1.water > 0.3) return C1.waterY; }
  return -1e9;
}
/** → {pts:[{x,y,z,tau,ground}], ux, uz, end: 'water'|'cloud'|'air', footY} */
function trace(f) {
  const W = WB.world, cloud = f.kind === 'cloud';
  const off = cloud ? Math.max(2.0, f.width * 0.12) : 0.07;
  let ux = f.to.x - f.from.x, uz = f.to.z - f.from.z; const H = Math.hypot(ux, uz);
  if (H < 1e-3) { ux = 1; uz = 0; } else { ux /= H; uz /= H; }
  const isls = W.islandsNear((f.from.x + f.to.x) / 2, (f.from.z + f.to.z) / 2, H / 2 + 40, []);
  // lip: the crest just behind `from` where the ground reaches the source level
  let x = f.from.x, z = f.from.z;
  if (!cloud) for (let b = 0; b <= 4; b += 0.1) {
    const gx = f.from.x - ux * b, gz = f.from.z - uz * b, gt = groundAt(isls, gx, gz, f.from.y + 1);
    if (gt >= f.from.y - 0.04) { x = gx; z = gz; break; }
  }
  let g0 = groundAt(isls, x, z, f.from.y + (cloud ? 30 : 1));
  let y = Math.max(f.from.y, g0 + off);
  const pts = [];
  const vh = cloud ? 2.2 : 1.1;                 // horizontal speed of the sheet
  let vy = 0, tau = 0, onG = g0 > -1e8, end = 'air', footY = 0, len = 0;
  const toG = groundAt(isls, f.to.x, f.to.z, f.to.y + 2);
  const yEnd = Math.max(toG > -1e8 && !cloud ? f.to.y - 3 : f.to.y, W.CLOUD_Y + 2);
  pts.push({ x, y, z, tau, ground: onG });
  const toH = H + 6;
  for (let i = 0; i < 6000; i++) {
    const dt = onG ? 0.1 / vh : 0.02;
    const nx = x + ux * vh * dt, nz = z + uz * vh * dt;
    let ny;
    const gt = groundAt(isls, nx, nz, y + (cloud ? 3 : 0.5));
    if (onG && gt > -1e8 && gt + off >= y - vh * dt * 2.5) { ny = gt + off; vy = (ny - y) / dt; }   // slide down the face
    else {
      vy -= GRAV * dt * (cloud ? 0.08 : 1); ny = y + vy * dt;                                    // free fall (clouds sink slowly)
      if (gt > -1e8 && gt + off >= ny) { ny = gt + off; vy = 0; onG = true; } else onG = false;
    }
    len += Math.hypot(nx - x, ny - y, nz - z);
    tau += dt; x = nx; z = nz; y = ny;
    const hd = (x - f.from.x) * ux + (z - f.from.z) * uz;
    if (!cloud && hd > 0.3) {
      const wy = waterAt(isls, x, z);
      if (wy > -1e8 && y <= wy + off + 0.12 && wy < f.from.y - 0.05) { pts.push({ x, y: wy + 0.02, z, tau, ground: true }); end = 'water'; footY = wy; break; }
    }
    if (y <= yEnd) { end = y <= W.CLOUD_Y + 3 ? 'cloud' : 'air'; pts.push({ x, y, z, tau, ground: onG }); break; }
    if (cloud && hd >= H) { pts.push({ x, y, z, tau, ground: onG }); break; }
    if (hd > toH + 40 || len > 400) break;
    pts.push({ x, y, z, tau, ground: onG });
  }
  return { pts, ux, uz, end, footY, isls, off, len };
}
function resample(pts, n) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z));
  const tot = L[L.length - 1], out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const d = tot * k / (n - 1);
    while (j < pts.length - 2 && L[j + 1] < d) j++;
    const a = pts[j], b = pts[j + 1] || a, w = L[j + 1] > L[j] ? (d - L[j]) / (L[j + 1] - L[j]) : 0;
    out.push({ x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w, z: a.z + (b.z - a.z) * w, tau: a.tau + (b.tau - a.tau) * w, ground: w < 0.5 ? a.ground : b.ground, d });
  }
  return { pts: out, len: tot };
}

// ================================================================== build
let g = null, PR = null, PS = null, ribbon = null, sprites = null, inst = null, nInst = 0, bounds = null;
const api = WB.waterFalls = { feet: new Float32Array(0), list: [], init, update, draw, dispose, trace };

function build() {
  const W = WB.world;
  const pos = [], nrm = [], col = [], uv = [], idx = [], spr = [], feet = [], list = [];
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  const vert = (x, y, z, ax, ay, az, a, b, c, d, u, v) => {
    pos.push(x, y, z); nrm.push(ax, ay, az); col.push(a, b, c, d); uv.push(u, v);
    if (x < min[0]) min[0] = x; if (x > max[0]) max[0] = x; if (y < min[1]) min[1] = y; if (y > max[1]) max[1] = y; if (z < min[2]) min[2] = z; if (z > max[2]) max[2] = z;
    return pos.length / 3 - 1;
  };
  for (const f of W.falls) {
    const cloud = f.kind === 'cloud', tr = trace(f);
    if (tr.pts.length < 2) continue;
    let rs0 = (f.id.length * 7919 + Math.round(f.from.x * 13) + Math.round(f.from.z * 7)) >>> 0;
    const rnd = () => { rs0 = (rs0 * 1664525 + 1013904223) >>> 0; return rs0 / 4294967296; };
    const nA = Math.max(6, Math.min(cloud ? 40 : 34, Math.round(tr.len / (cloud ? 5 : 0.9)) + 3)), rs = resample(tr.pts, nA), P = rs.pts, len = rs.len, last = P[nA - 1];
    const ax = -tr.uz, az = tr.ux, hw0 = f.width / 2, drop = P[0].y - last.y;
    list.push({ id: f.id, kind: f.kind, end: tr.end, len: Math.round(len * 10) / 10, drop: Math.round(drop * 10) / 10 });
    const nS = cloud ? 7 : Math.max(5, Math.min(12, Math.round(f.width * 0.9) + 4)), sw = hw0 / nS * (cloud ? 2.4 : 1.5);
    for (let q = 0; q < nS; q++) {
      const sd = rnd(), u0 = nS > 1 ? (q / (nS - 1) * 2 - 1) * (1 - sw / hw0 * 0.6) : 0, front = ((q * 5) % nS) / nS, off = (front - 0.4) * (cloud ? 5 : 0.5), wK = 0.8 + 0.45 * rnd();
      const paper = cloud ? (q % 3 === 0 ? 0 : 4) : front > 0.7 ? 4 : q % 3 === 0 ? 2 : q % 3 === 1 ? 1 : 0;
      // some strips of a long fall end earlier: a bundle, not a curtain
      const nE = Math.max(4, Math.round(nA * (tr.end === 'water' || drop < 14 ? 1 : 0.62 + 0.38 * rnd()))), L1 = P[nE - 1].d, code = (cloud ? 8 : 0) + paper;
      let a0 = -1;
      const row = (x, y, z, d, tau, hw) => {
        const s = vert(x - ax * hw, y, z - az * hw, ax, 0, az, Math.max(0, d), L1 - d, code, sd, -1, tau), m = vert(x, y, z, ax, 0, az, Math.max(0, d), L1 - d, code, sd, 0, tau), e = vert(x + ax * hw, y, z + az * hw, ax, 0, az, Math.max(0, d), L1 - d, code, sd, 1, tau);
        const k = hw * 0.14; pos[m * 3] += tr.ux * k; pos[m * 3 + 2] += tr.uz * k;   // the middle fold stands out
        if (a0 >= 0) for (const c of [0, 1]) idx.push(a0 + c, s + c, s + c + 1, a0 + c, s + c + 1, a0 + c + 1);
        a0 = s; void e;
      };
      const w0 = sw * wK, x0 = P[0].x + ax * hw0 * u0 + tr.ux * off * 0.2, z0 = P[0].z + az * hw0 * u0 + tr.uz * off * 0.2, rr = (cloud ? 1.5 : 0.2) * (0.8 + 0.5 * sd);
      for (let k = 0; k < 6; k++) { const a = (1 - k / 6) * 4.4; row(x0 - tr.ux * Math.sin(a) * rr, P[0].y + rr * (1 - Math.cos(a)) + off * 0.12, z0 - tr.uz * Math.sin(a) * rr, -(6 - k) * 0.12, 0, w0); }   // rolled over the lip
      for (let i = 0; i < nE; i++) {
        const p = P[i], free = !p.ground && !cloud, fallen = Math.min(1, (P[0].y - p.y) / 40), spread = (free ? 1 + 0.35 * fallen : 1) * (cloud ? 1 + 0.4 * i / (nA - 1) : 1), o = off * Math.min(1, p.d / 2 + 0.15);
        let x = p.x + ax * hw0 * u0 * spread + tr.ux * o, z = p.z + az * hw0 * u0 * spread + tr.uz * o, y = p.y + (p.ground ? 0.04 + (off + 0.2) * 0.12 : 0);
        if (p.ground) { const gt = groundAt(tr.isls, x, z, y + (cloud ? 6 : 0.6)); if (gt > -1e8) y = Math.max(y - (cloud ? 4 : 0.3), gt + tr.off + (off + 0.3) * 0.15); }
        row(x, y, z, p.d, p.tau, w0 * (free ? 1 - 0.25 * fallen : 1));
      }
    }
    if (cloud) continue;
    if (tr.end === 'water') {
      feet.push(last.x, tr.footY, last.z, hw0 * 2);
      // curls of foam: scalloped half discs standing in the water before and beside the strips
      const nC = Math.max(4, Math.min(11, Math.round(f.width * 1.6) + 2));
      for (let i = 0; i < nC; i++) {
        const u = nC > 1 ? i / (nC - 1) * 2 - 1 : 0, r = 0.26 + 0.3 * rnd(), out = 0.15 + 0.45 * rnd() + (1 - u * u) * 0.35, cx = last.x + ax * hw0 * u * 1.1 + tr.ux * out, cz = last.z + az * hw0 * u * 1.1 + tr.uz * out, th = (rnd() - 0.5) * 0.9;
        const dx = ax * Math.cos(th) + tr.ux * Math.sin(th), dz = az * Math.cos(th) + tr.uz * Math.sin(th), lean = 0.25 + 0.25 * rnd(), sd = rnd(), code = 16 + (i % 4 === 1 ? 0 : 4), n = 10;
        const c0 = vert(cx, tr.footY - 0.03, cz, 0, 1, 0, 0, 0, code, sd, 0, 0); let prev = -1;
        for (let k = 0; k <= n; k++) { const a = Math.PI * k / n, rk = r * (k % 2 ? 1.06 : 0.94), X = Math.cos(a) * rk, Y = Math.sin(a) * rk, v = vert(cx + dx * X + tr.ux * Y * lean, tr.footY - 0.03 + Y, cz + dz * X + tr.uz * Y * lean, 0, 1, 0, 0, 0, code, sd, Math.cos(a), Math.sin(a)); if (prev >= 0) idx.push(c0, prev, v); prev = v; }
      }
      for (let i = 0; i < 6 + Math.min(10, Math.round(f.width * 2)); i++) {
        const u = (rnd() - 0.5) * 1.8 * hw0;
        spr.push(last.x + ax * u, tr.footY + 0.05, last.z + az * u, 0.05 + rnd() * 0.05, tr.ux * (0.3 + rnd() * 0.5) + (rnd() - 0.5) * 0.7, 1.1 + rnd() * 1.1, tr.uz * (0.3 + rnd() * 0.5) + (rnd() - 0.5) * 0.7, 0.8 + rnd() * 0.5, rnd(), (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 4), 0, rnd() < 0.7 ? 4 : 0);
      }
    }
    if (drop > 8) for (let i = 0, n = Math.min(40, Math.round(drop * 0.6)); i < n; i++) {
      const p = P[Math.min(nA - 1, Math.floor(nA * (0.15 + 0.7 * rnd())))], u = (rnd() - 0.5) * 2.6 * hw0;
      spr.push(p.x + ax * u + tr.ux * (0.6 + rnd()), p.y, p.z + az * u + tr.uz * (0.6 + rnd()), 0.07 + rnd() * 0.09, (rnd() - 0.5) * 0.6 + tr.ux * 0.5, -1.6 - rnd() * 2, (rnd() - 0.5) * 0.6 + tr.uz * 0.5, 4 + rnd() * 3, rnd(), (rnd() < 0.5 ? -1 : 1) * (1.5 + rnd() * 2.5), 1, rnd() < 0.6 ? 4 : rnd() < 0.5 ? 0 : 1);
    }
  }
  api.feet = new Float32Array(feet); api.list = list;
  bounds = { min, max };
  ribbon = idx.length ? g.mesh({ pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), uv: new Float32Array(uv), idx: new Uint32Array(idx), bounds }) : null;
  api.tris = idx.length / 3; nInst = spr.length / 12;
  if (nInst) {
    inst = g.instances([{ loc: 4, size: 4 }, { loc: 5, size: 4 }, { loc: 6, size: 4 }], nInst);
    inst.update(new Float32Array(spr), nInst);
    const q = { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]), bounds: { min: [-1, -1, 0], max: [1, 1, 0] } };
    sprites = g.mesh(q, { instances: inst });
  }
}

function init(gg) {
  g = gg; ribbon = null; sprites = null; inst = null; nInst = 0;
  PR = g.program('water.falls', RVS, RFS());
  PS = g.program('water.flecks', SVS, SFS());
  build();
}
let visible = false;
function update(frame) {
  visible = !!bounds && frame.cullBox(bounds.min[0] - 20, bounds.min[1] - 20, bounds.min[2] - 20, bounds.max[0] + 20, bounds.max[1] + 20, bounds.max[2] + 20);
}
const TWO = { cull: 'none' };                                    // a strip of paper has two sides
function draw() {
  if (!visible) return;
  g.state(TWO);
  if (ribbon) { PR.use(); ribbon.draw(); }
  if (sprites) { PS.use(); sprites.draw(nInst); }
  g.state(g.OPAQUE);
}
function dispose() {
  if (ribbon) ribbon.dispose(); if (sprites) sprites.dispose(); if (inst && inst.dispose) inst.dispose();
  ribbon = sprites = inst = null; nInst = 0;
}
void V;
})(typeof globalThis !== 'undefined' ? globalThis : this);
