/* WB.photo — photo mode (owner: ui). The world stops (sim.frozen), the interface goes away except one thin row (#photorow) that
   hides itself after 3 s without input. Drag = orbit round the traveller · wheel / pinch = distance · right-drag or [ ] =
   field of view (24°–90°) · the hour slider sets the time of day at once · 隐去旅人 (ui.photo.hide, read by the renderer when
   it supports it) · a frame (none · a thin gold rule with the place name and a seal) · 存图 saves the WebGL canvas as
   windbell-<region>-<hhmm>.png, grabbed in the same task as the draw (WB.game.grab). Leaving restores camera, hour and HUD.
   A: enter() · leave() · isOn() · save() → Promise<Blob> · last {w, h, size, name} | null. Not active in ?shot=1. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
const DEG = Math.PI / 180;

let on = false, row = null, frameEl = null, cam = null, saved = null, idleT = 0, idleTimer = 0, drag = null, pinch = null, frameKind = 'none', hide = false;
const pointers = new Map();
const api = { enter, leave, isOn: () => on, save, last: null };

function build() {
  row = document.getElementById('photorow');
  const U = WB.ui;
  const slider = (key, min, max, step, val, fn) => {
    const l = U.el('label'); l.appendChild(U.el('span', '', T(key)));
    const i = U.el('input', 'wslider'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = val; i.oninput = () => { fn(Number(i.value)); poke(); };
    l.appendChild(i); row.appendChild(l); return i;
  };
  row.hour = slider('photo.hour', 0, 1, 0.005, 0.5, (v) => { if (WB.game.sim()) WB.game.sim().time = v; });
  row.fov = slider('photo.fov', 24, 90, 1, 54, (v) => { cam.fov = v * DEG; apply(); });
  row.dist = slider('photo.dist', 4, 60, 0.5, 12.5, (v) => { cam.dist = v; apply(); });
  row.roll = slider('photo.roll', -15, 15, 0.5, 0, (v) => { cam.roll = v * DEG; apply(); }); // [ui2] 7b: the roll the camera now takes (±15°)
  row.focus = slider('photo.focus', 0, 1, 0.05, 0.3, (v) => { cam.focus = v; apply(); }); // [orch] 8 a lens close to a small stage
  const hideL = U.el('label'); hideL.appendChild(U.el('span', '', T('photo.hide')));
  row.hide = U.el('input', 'wcheck'); row.hide.type = 'checkbox'; row.hide.onchange = () => { hide = row.hide.checked; apply(); poke(); };
  hideL.appendChild(row.hide); row.appendChild(hideL);
  const fr = U.el('label'); fr.appendChild(U.el('span', '', T('photo.frame')));
  row.frame = U.el('select'); for (const k of ['none', 'gold']) { const o = U.el('option', '', T('photo.frame.' + k)); o.value = k; row.frame.appendChild(o); }
  row.frame.onchange = () => { frameKind = row.frame.value; drawFrame(); poke(); };
  fr.appendChild(row.frame); row.appendChild(fr);
  const sv = U.el('button', 'wbtn main', T('photo.save')); sv.type = 'button'; sv.onclick = () => { save(); poke(); };
  const bk = U.el('button', 'wbtn', T('photo.back')); bk.type = 'button'; bk.onclick = leave;
  row.appendChild(sv); row.appendChild(bk);
  row.msg = U.el('span', 'photo-msg'); row.appendChild(row.msg);
  row.keys = U.el('small', 'photo-keys', T('photo.keys')); row.appendChild(row.keys);
  frameEl = U.el('div'); frameEl.id = 'photoframe'; frameEl.hidden = true;
  document.getElementById('stage').appendChild(frameEl);
  const view = document.getElementById('view');
  view.addEventListener('pointerdown', down); view.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, up);
  view.addEventListener('wheel', (e) => { if (!on) return; e.preventDefault(); cam.dist = Math.max(4, Math.min(60, cam.dist * Math.exp(e.deltaY * 0.0012))); row.dist.value = cam.dist; apply(); poke(); }, { passive: false });
  view.addEventListener('contextmenu', (e) => { if (on) e.preventDefault(); });
  root.addEventListener('keydown', key, true);
  for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel']) root.addEventListener(t, () => { if (on) poke(); }, { passive: true });
}
function poke() {
  if (!on) return;
  row.classList.remove('idle');
  clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (on && !row.contains(document.activeElement)) row.classList.add('idle'); }, 3000);
}
function apply() { WB.game.photo({ yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, fov: cam.fov, roll: cam.roll || 0, focus: cam.focus || 0, hide }); }
function down(e) {
  if (!on) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button });
  try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: cam.dist, my: (a.y + b.y) / 2, fov: cam.fov }; }
}
function move(e) {
  if (!on || !pointers.has(e.pointerId)) return;
  const q = pointers.get(e.pointerId), dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
  if (pointers.size >= 2 && pinch) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), my = (a.y + b.y) / 2;
    cam.dist = Math.max(4, Math.min(60, pinch.dist * pinch.d / Math.max(10, d)));
    cam.fov = Math.max(24 * DEG, Math.min(90 * DEG, pinch.fov + (my - pinch.my) * 0.15 * DEG)); // two fingers sliding = field of view
    row.dist.value = cam.dist; row.fov.value = Math.round(cam.fov / DEG);
  } else if (q.b === 2 || e.shiftKey) {
    cam.fov = Math.max(24 * DEG, Math.min(90 * DEG, cam.fov + dy * 0.12 * DEG)); row.fov.value = Math.round(cam.fov / DEG);
  } else {
    cam.yaw -= dx * 0.006; cam.pitch = Math.max(-1.35, Math.min(1.35, cam.pitch + dy * 0.005));
  }
  apply();
}
function up(e) { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; }
function key(e) {
  if (!on) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); leave(); return; }
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') && e.key !== 'Enter') return;
  let hit = true;
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': cam.yaw += 0.05; break;
    case 'ArrowRight': case 'KeyD': cam.yaw -= 0.05; break;
    case 'ArrowUp': case 'KeyW': cam.pitch = Math.min(1.35, cam.pitch + 0.04); break;
    case 'ArrowDown': case 'KeyS': cam.pitch = Math.max(-1.35, cam.pitch - 0.04); break;
    case 'BracketLeft': cam.fov = Math.max(24 * DEG, cam.fov - 2 * DEG); break;
    case 'BracketRight': cam.fov = Math.min(90 * DEG, cam.fov + 2 * DEG); break;
    case 'Minus': cam.dist = Math.min(60, cam.dist * 1.08); break;
    case 'Equal': cam.dist = Math.max(4, cam.dist / 1.08); break;
    case 'KeyH': row.hide.checked = !row.hide.checked; hide = row.hide.checked; break;
    case 'KeyQ': cam.roll = Math.max(-15 * DEG, (cam.roll || 0) - DEG); row.roll.value = cam.roll / DEG; break; // [ui2] roll
    case 'KeyE': cam.roll = Math.min(15 * DEG, (cam.roll || 0) + DEG); row.roll.value = cam.roll / DEG; break;
    case 'KeyP': leave(); return;
    default: hit = false;
  }
  if (hit) { e.preventDefault(); e.stopImmediatePropagation(); row.fov.value = Math.round(cam.fov / DEG); row.dist.value = cam.dist; apply(); }
}

function placeName(sim) {
  const W = WB.world, P = sim.p.pos;
  return WB.text.name(sim.way || W.placeName(P.x, P.z)) || T('place.open');
}
function drawFrame() {
  frameEl.textContent = '';
  frameEl.hidden = frameKind === 'none' || !on;
  if (frameEl.hidden) return;
  frameEl.appendChild(WB.ui.el('div', 'pf'));
  const n = WB.ui.el('div', 'pf-name'); const nm = placeName(WB.game.sim());
  n.appendChild(WB.ui.el('span', '', nm)); n.appendChild(WB.ui.seal(nm.slice(0, 1), { size: 30 }));
  frameEl.appendChild(n);
}

function enter() {
  if (on || document.body.classList.contains('shot') || !WB.game || !WB.game.sim) return false;
  if (!row) build();
  const sim = WB.game.sim(); if (!sim || !sim.p) return false;
  saved = { time: sim.time, frozen: !!sim.frozen, timeLock: sim.timeLock, photo: null };
  on = true;
  WB.game.pauseFor('photo');
  sim.frozen = true; sim.timeLock = null; // the hour is set by hand while frozen
  const v = WB.game.view(), c = v && v.camera;
  cam = { yaw: c && typeof c.yaw === 'number' ? c.yaw : sim.p.yaw, pitch: c && typeof c.pitch === 'number' ? c.pitch : 0.1, dist: 12.5, fov: (c && c.fov) || 54 * DEG, roll: 0, focus: 0.3 };
  row.hour.value = sim.time; row.fov.value = Math.round(cam.fov / DEG); row.dist.value = cam.dist; row.hide.checked = hide = false; row.roll.value = 0; row.focus.value = cam.focus; row.msg.textContent = '';
  apply();
  document.body.classList.add('photo'); row.hidden = false; drawFrame();
  WB.ui.sound('ui.open');
  const f = row.querySelector('button.main'); if (f) f.focus({ preventScroll: true });
  poke();
  return true;
}
function leave() {
  if (!on) return false;
  on = false; clearTimeout(idleTimer);
  const sim = WB.game.sim();
  if (sim && saved) { sim.time = saved.time; sim.frozen = saved.frozen; sim.timeLock = saved.timeLock; }
  WB.game.photo(null);
  WB.game.pauseFor('photo', false);
  document.body.classList.remove('photo'); row.hidden = true; row.classList.remove('idle'); frameEl.hidden = true;
  pointers.clear(); pinch = null;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  WB.ui.sound('ui.close');
  return true;
}
/** Save the picture: grabbed right after the next draw (same task), the frame composed on a 2D canvas. */
function save() {
  return new Promise((res, rej) => {
    if (!WB.game.grab) { rej(new Error('no grab')); return; }
    WB.game.grab((cv) => {
      const sim = WB.game.sim(), W = WB.world, r = W.regionAt ? W.regionAt(sim.p.pos.x, sim.p.pos.z) : null;
      const mins = Math.round(((sim.time % 1) + 1) % 1 * 1440) % 1440, hhmm = String(Math.floor(mins / 60)).padStart(2, '0') + String(mins % 60).padStart(2, '0');
      const name = 'windbell-' + ((r && r.id) || 'sky') + '-' + hhmm + '.png';
      const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height;
      const g = out.getContext('2d'); g.drawImage(cv, 0, 0);
      if (frameKind === 'gold') composeFrame(g, out.width, out.height, placeName(sim));
      out.toBlob((b) => {
        if (!b) { rej(new Error('toBlob')); return; }
        api.last = { w: out.width, h: out.height, size: b.size, name, blob: b };
        row.msg.textContent = T('photo.saved', name);
        if (!api.noDownload && !/[?&]nodl=1/.test(location.search)) {
          const a = document.createElement('a'); a.download = name; a.href = URL.createObjectURL(b);
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
        WB.ui.sound('ui.seal');
        res(b);
      }, 'image/png');
    });
  });
}
/** The picture as a card: a white rim, the place written in cut-out letters, its seal. */
function composeFrame(g, w, h, name) {
  const K = WB.ui.tokens(), m = Math.round(Math.min(w, h) * 0.032), fs = Math.round(Math.min(w, h) * 0.046), x = w - m * 2 - fs * 0.7, chars = [...name];
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, m); g.fillRect(0, h - m, w, m); g.fillRect(0, 0, m, h); g.fillRect(w - m, 0, m, h);
  g.strokeStyle = 'rgba(59,64,102,.22)'; g.lineWidth = Math.max(1, Math.round(w / 1400)); g.strokeRect(m, m, w - 2 * m, h - 2 * m);
  g.font = '600 ' + fs + 'px ' + K.brush; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
  let y = h - m * 2 - fs * 1.3 - chars.length * fs * 1.12 - fs * 1.4;
  for (const c of chars) { g.strokeStyle = '#fff'; g.lineWidth = fs * 0.24; g.strokeText(c, x, y); g.fillStyle = K.jin2; g.fillText(c, x, y); y += fs * 1.12; }
  const q = fs * 1.15, sx = x - q / 2, sy = h - m * 2 - q - fs * 0.2, r = q * 0.08;   // the seal: a vermilion square on its white sticker
  g.fillStyle = '#fff'; g.fillRect(sx - r, sy - r, q + 2 * r, q + 2 * r); g.fillStyle = K.zhu; g.fillRect(sx, sy, q, q);
  g.fillStyle = '#fff6e6'; g.font = '600 ' + Math.round(q * 0.72) + 'px ' + K.brush; g.textBaseline = 'middle'; g.fillText(chars[0] || '铃', sx + q / 2, sy + q / 2);
}

WB.photo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
