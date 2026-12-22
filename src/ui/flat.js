/* WB.flat — top-down 2D debug view used when WB.view is missing or WebGL2 is unavailable.
   Same outward shape as the §view subset the shell uses: init(canvas) → bool · resize() · draw(sim, ui)
   project(p) → {x,y,z} CSS px | null · camera {pos,yaw,pitch,fov} · stats() · idle() · setQuality(). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
let cv = null, g = null, k = 1, w = 0, h = 0, scale = 2.2, cx = 0, cz = 0, frames = 0, fps = 0, fpsT = 0, fpsN = 0;
const camera = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, fov: 1 };
const proj = { x: 0, y: 0, z: 0 };

function init(canvas) { cv = canvas; g = cv.getContext('2d'); if (!g) return false; resize(); return true; }
function resize() {
  if (!cv) return;
  k = Math.min(2, root.devicePixelRatio || 1);
  w = cv.clientWidth || innerWidth; h = cv.clientHeight || innerHeight;
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  scale = Math.max(1.2, Math.min(w, h) / 300);
}
function project(p) { proj.x = w / 2 + (p.x - cx) * scale; proj.y = h / 2 - (p.z - cz) * scale; proj.z = 0.5; return proj; }

function dot(x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
function draw(sim, ui) {
  if (!g || !sim) return;
  const now = performance.now(); fpsN++; if (now - fpsT > 500) { fps = fpsN * 1000 / (now - fpsT); fpsT = now; fpsN = 0; }
  frames++;
  const P = sim.p.pos; cx = P.x; cz = P.z;
  camera.pos.x = P.x; camera.pos.y = P.y; camera.pos.z = P.z; camera.yaw = sim.p.yaw; camera.pitch = sim.p.pitch;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const grd = g.createRadialGradient(cv.width * 0.5, cv.height * 0.3, 0, cv.width * 0.5, cv.height * 0.5, Math.max(cv.width, cv.height) * 0.75);
  grd.addColorStop(0, '#d9eef0'); grd.addColorStop(1, '#8fcbe6'); // [ui] the chart's sea paper
  g.fillStyle = grd; g.fillRect(0, 0, cv.width, cv.height);
  // cloud sea texture: soft drifting blobs
  g.globalAlpha = 0.3; g.fillStyle = '#ffffff';
  for (let i = 0; i < 24; i++) {
    const x = ((i * 397.3 - cx * scale * 0.6 + sim.clock * 6) % (cv.width + 400) + cv.width + 400) % (cv.width + 400) - 200;
    const y = ((i * 211.7 + cz * scale * 0.6) % (cv.height + 400) + cv.height + 400) % (cv.height + 400) - 200;
    g.beginPath(); g.ellipse(x, y, 160 * k, 60 * k, 0, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  WB.map.drawWorld(g, sim, cx, cz, scale * k, cv.width / 2, cv.height / 2, { labels: true, fog: false, islandNames: false });
  g.setTransform(k, 0, 0, k, 0, 0);
  const X = (x) => w / 2 + (x - cx) * scale, Y = (z) => h / 2 - (z - cz) * scale;
  for (const b of WB.world.bells) if (sim.visited.has(b.id)) { g.globalAlpha = 0.25 + 0.15 * Math.sin(sim.clock * 3); dot(X(b.pos.x), Y(b.pos.z), 14, '#23897f'); g.globalAlpha = 1; }
  for (const wv of sim.warnings || (sim.warning ? [sim.warning] : [])) { g.strokeStyle = '#d8412caa'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(wv.p.x), Y(wv.p.z)); g.lineTo(X(wv.end.x), Y(wv.end.z)); g.stroke(); }
  // [combat] wake, closed loops, bell waves
  const wk = sim.wake;
  if (wk && wk.n > 1) {
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath();
    for (let i = 0; i < wk.n; i++) { const j = (wk.head - i + wk.t.length) % wk.t.length; g.globalAlpha = 0.7; if (i) g.lineTo(X(wk.x[j]), Y(wk.z[j])); else g.moveTo(X(wk.x[j]), Y(wk.z[j])); }
    g.stroke(); g.globalAlpha = 1;
  }
  for (const L of sim.loops || []) {
    g.globalAlpha = Math.max(0, 1 - (sim.clock - L.t) / 1.2); g.fillStyle = '#ffffff66'; g.strokeStyle = '#23897f'; g.beginPath();
    for (let i = 0; i < L.n; i++) { const x = X(L.poly[i * 2]), y = Y(L.poly[i * 2 + 1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.fill(); g.stroke(); g.globalAlpha = 1;
  }
  for (const R of sim.rings || []) { g.globalAlpha = Math.max(0, 1 - R.r / R.max); g.strokeStyle = '#23897f'; g.lineWidth = 3; g.beginPath(); g.arc(X(R.x), Y(R.z), R.r * scale, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
  for (const e of sim.effects) { g.globalAlpha = Math.max(0, e.life / e.max) * 0.6; g.strokeStyle = e.color; g.lineWidth = 2; g.beginPath(); g.arc(X(e.p.x), Y(e.p.z), e.r * scale * (1.4 - e.life / e.max * 0.4), 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 1;
  for (const o of sim.friendly) dot(X(o.p.x), Y(o.p.z), 2, '#27305f');
  for (const e of sim.enemy) { if (e.w === 1) dot(X(e.p.x), Y(e.p.z), Math.max(3, e.r * scale * 1.6), '#2a1a2e'); dot(X(e.p.x), Y(e.p.z), Math.max(2, e.r * scale * 1.3), e.color); dot(X(e.p.x), Y(e.p.z), Math.max(1, e.r * scale * 0.5), '#fff'); } // [combat] heavy: dark rim
  for (const o of sim.friendly) if (o.kind === 'petal') dot(X(o.p.x), Y(o.p.z), 2.6, '#d9638a');
  if (sim.boss && sim.phase === 'fight') {
    const bx = X(sim.boss.pos.x), by = Y(sim.boss.pos.z);
    dot(bx, by, 13, '#ffffff'); dot(bx, by, 9.5, sim.boss.hit > 0 ? '#f0a83a' : '#8b6bb5');
  }
  // player shadow ring shows altitude above the ground under it
  const s = WB.world.surface(P.x, P.z, P.y);
  if (s) { const hgt = Math.max(0, P.y - s.y); g.strokeStyle = '#0b102680'; g.lineWidth = 2; g.beginPath(); g.arc(X(P.x), Y(P.z), 6 + Math.min(30, hgt * 0.4), 0, Math.PI * 2); g.stroke(); }
}
WB.flat = { init, resize, draw, project, camera, setQuality() {}, quality: 'flat', idle: () => true, stats: () => ({ fps: Math.round(fps), ms: 0, draws: 0, tris: 0, queue: 0 }), frames: () => frames };
})(typeof globalThis !== 'undefined' ? globalThis : this);
