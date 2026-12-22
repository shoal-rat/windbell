/* WB.input — keyboard, mouse (drag or pointer lock), touch (virtual stick + buttons + drag-to-look) and
   standard-mapping gamepads → the CONTRACT §sim input object. Browser only.
   WB.input.init({stage, canvases:[...], stick, buttons, playing(), escape(), retry(), map(), use(action)})
   WB.input.read() → {forward,right,up,look,lookUp,mouseX,mouseY,manualLook,focus,shoot,dash,bomb,strikeMs} (consumes edges;
   strikeMs = event.timeStamp of the latest rising edge of shoot, −1 if none — [audio])
   WB.input.reset() · WB.input.configure({sens, invertY, pointerLock}) · WB.input.focusHeld() · shootHeld() · WB.input.locked() */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const clamp = (n, a, b) => (n < a ? a : n > b ? b : n);

const KEYMAP = {
  KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right', Space: 'up', KeyC: 'down',
  ArrowLeft: 'lookL', ArrowRight: 'lookR', ArrowUp: 'lookU', ArrowDown: 'lookD',
  KeyZ: 'shoot', ShiftLeft: 'focus', ShiftRight: 'focus', KeyX: 'dash', KeyE: 'bomb',
  // [orch] 8t the left hand flies (W A S D, Shift) and cannot also keep the beat with Z: L, and in a duel J and K beside it, beat with the right one;
  // so does the right mouse button (the left one too while the pointer is locked). J and K get here in a duel only (onKeyDown).
  KeyL: 'shoot', KeyJ: 'shoot', KeyK: 'shoot', Mouse2: 'shoot', Mouse0: 'shoot',
};
const USE = { fwd: 'move', back: 'move', left: 'move', right: 'move', up: 'updown', down: 'updown', lookL: 'look', lookR: 'look', lookU: 'look', lookD: 'look', shoot: 'shoot', focus: 'focus', dash: 'dash', bomb: 'bomb' };

const held = new Set();          // key codes
const touchHold = new Map();     // pointerId → action
const edges = new Set();         // dash | bomb (one sim step)
const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0, r: 48, el: null, knob: null };
let drag = null, mouseX = 0, mouseY = 0, manualTo = 0, lockedNow = false, lockReleasedAt = -1e9;
let cfg = { sens: 1, invertY: false, pointerLock: false };
let cb = null;
let device = 'key'; // [ui] the last device used: key | pad | touch (teaching slips show its own controls)
let again = false; // [orch] 8t a new press while another beat key is still down: two fingers in turn, or Z held to fire and L on the beat
let strikeMs = -1, padShootPrev = false; // [audio] timeStamp (performance.now ms) of the last rising edge of shoot
const padPrev = []; let padEaten = 0, keyEaten = ''; // [guide]
const pad = { fwd: 0, right: 0, up: 0, look: 0, lookUp: 0, shoot: false, focus: false };
const out = { forward: 0, right: 0, up: 0, look: 0, lookUp: 0, mouseX: 0, mouseY: 0, manualLook: false, focus: false, shoot: false, dash: false, bomb: false, strikeMs: -1, strikeT: undefined }; // [audio] strikeMs

const now = () => performance.now();
const act = (a) => { for (const c of held) if (KEYMAP[c] === a) return true; for (const v of touchHold.values()) if (v === a) return true; return false; };
const used = (a) => { if (cb && cb.use) cb.use(a); };

function reset() {
  held.clear(); touchHold.clear(); edges.clear(); again = false; strikeMs = -1; // [audio]
  drag = null; mouseX = 0; mouseY = 0; manualTo = 0;
  stick.id = null; stick.x = 0; stick.y = 0; if (stick.knob) stick.knob.style.transform = '';
  for (const b of document.querySelectorAll('#touch .active')) b.classList.remove('active');
}

function onKeyDown(e) {
  const playing = cb.playing(); device = 'key';
  if (e.code === 'Escape') {
    if (now() - lockReleasedAt < 350) return; // the same Esc already left pointer lock (and paused)
    cb.escape(); return;
  }
  if (e.code === 'KeyR' && !e.repeat) { if (cb.retry()) e.preventDefault(); return; }
  if (e.code === 'KeyM' && !e.repeat && playing) { e.preventDefault(); cb.map(); used('map'); return; }
  const beatJK = playing && !!cb.duel && cb.duel(); // [orch] 8t in a duel J and K are the beat, not the journal
  if (e.code === 'KeyJ' && !beatJK && !e.repeat && playing && cb.journal) { e.preventDefault(); cb.journal(); return; } // [ui]
  if (e.code === 'KeyP' && !e.repeat && playing && cb.photo) { e.preventDefault(); cb.photo(); return; } // [ui]
  if (e.code === 'KeyK' && !beatJK && !e.repeat && playing && cb.folds) { e.preventDefault(); cb.folds(); return; } // [arts] the book of folds
  if (e.code === 'KeyQ' && !e.repeat && playing && cb.fold) { e.preventDefault(); cb.fold(e.shiftKey ? -1 : 1); used('fold'); return; } // [arts] the next fold
  if (e.code === 'KeyT' && !e.repeat && playing && cb.thread) { e.preventDefault(); cb.thread(); used('thread'); return; } // [guide] the red thread to the next stop
  const a = KEYMAP[e.code];
  if (!a || !playing || ((e.code === 'KeyJ' || e.code === 'KeyK') && !beatJK)) return;
  if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  e.preventDefault();
  if (e.repeat && e.code === keyEaten) return; // [guide]
  if (a === 'focus' && !e.repeat && cb.next && cb.next()) { keyEaten = e.code; return; } // [guide] someone is speaking: the focus key turns her slip, and only that
  if (!e.repeat && a === 'shoot') struck(e.timeStamp); // [audio] the press itself, not the frame that reads it
  held.add(e.code); used(USE[a]);
  if (!e.repeat && a === 'dash') edges.add('dash');
  if (!e.repeat && a === 'bomb') edges.add('bomb');
}

/** A press of a beat key at ms. */
function struck(ms) { if (act('shoot') || pad.shoot) again = true; strikeMs = ms; }
// The beat on the mouse: mousedown, not pointerdown (a second button pressed while the first one turns the view sends no pointerdown).
function onMouseDown(e) {
  if (!cb.playing() || !lookTarget(e.target) || !(e.button === 2 || (e.button === 0 && lockedNow))) return;
  device = 'key'; e.preventDefault(); struck(e.timeStamp); held.add('Mouse' + e.button); used('shoot');
}
function onMouseUp(e) { held.delete('Mouse' + e.button); }

function lookTarget(t) { return t && t.tagName === 'CANVAS' && (t.id === 'view' || t.id === 'flat'); }
function onPointerDown(e) {
  device = e.pointerType === 'touch' ? 'touch' : 'key'; // [ui]
  if (!cb.playing() || !lookTarget(e.target) || e.button > 0) return;
  if (e.pointerType === 'mouse' && cfg.pointerLock && e.target.requestPointerLock) {
    if (!lockedNow) { try { const r = e.target.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* unsupported */ } }
    return;
  }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}
function onPointerMove(e) {
  if (lockedNow) {
    if (!cb.playing()) return;
    mouseX += (e.movementX || 0) * cfg.sens; mouseY += (e.movementY || 0) * cfg.sens * (cfg.invertY ? -1 : 1);
    manualTo = now() + 900; used('look'); return;
  }
  if (!drag || drag.id !== e.pointerId) return;
  const k = cfg.sens * (e.pointerType === 'touch' ? 1.25 : 1);
  mouseX += (e.clientX - drag.x) * k; mouseY += (e.clientY - drag.y) * k * (cfg.invertY ? -1 : 1);
  drag.x = e.clientX; drag.y = e.clientY; manualTo = now() + 900; used('look');
}
function onPointerEnd(e) { if (drag && drag.id === e.pointerId) drag = null; }
function onLockChange() {
  const was = lockedNow;
  lockedNow = !!document.pointerLockElement;
  if (was && !lockedNow) { lockReleasedAt = now(); if (cb.playing()) cb.escape(); }
}

function stickMove(e) {
  const dx = e.clientX - stick.cx, dy = e.clientY - stick.cy, d = Math.hypot(dx, dy), k = d > stick.r ? stick.r / d : 1;
  stick.x = dx * k / stick.r; stick.y = dy * k / stick.r;
  if (stick.knob) stick.knob.style.transform = `translate(${(dx * k).toFixed(1)}px,${(dy * k).toFixed(1)}px)`;
  if (Math.abs(stick.x) > 0.45) used('look'); // [guide] the stick turns her too: the lesson 转向 shows the stick, so the stick has to end it
}
function bindStick(el) {
  stick.el = el; stick.knob = el.querySelector('.knob');
  el.addEventListener('pointerdown', (e) => {
    if (!cb.playing()) return; e.preventDefault(); device = 'touch';
    const r = el.getBoundingClientRect(); stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; stick.r = r.width * 0.38;
    stick.id = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    stickMove(e); used('move');
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) stickMove(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, (e) => {
    if (e.pointerId !== stick.id) return; stick.id = null; stick.x = 0; stick.y = 0; if (stick.knob) stick.knob.style.transform = '';
  });
}
function bindButton(b) {
  b.addEventListener('pointerdown', (e) => {
    if (!cb.playing()) return; e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    b.classList.add('active');
    if (b.dataset.hold === 'focus' && cb.next && cb.next()) return; // [guide]
    if (b.dataset.tap) { edges.add(b.dataset.tap); used(b.dataset.tap); }
    else { if (b.dataset.hold === 'shoot' && !act('shoot')) strikeMs = e.timeStamp; touchHold.set(e.pointerId, b.dataset.hold); used(USE[b.dataset.hold] || b.dataset.hold); } // [audio] strike stamp
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, (e) => { touchHold.delete(e.pointerId); b.classList.remove('active'); });
}

// [feel] 7b sticks: a radial dead zone of 0.12 with a smooth start, then a response curve (expo 1.6) so small corrections are
// small and a full push is still 1; the right stick's look speed follows the sensitivity setting. Keys are untouched.
const DZ = 0.12, EXPO = 1.6, stk = { x: 0, y: 0 };
function shape(ax, ay, out) {
  const m = Math.hypot(ax, ay);
  if (m <= DZ) { out.x = 0; out.y = 0; return out; }
  const u = Math.min(1, (m - DZ) / (1 - DZ)), r = Math.pow(u, EXPO) / m;
  out.x = ax * r; out.y = ay * r; return out;
}
function pollPad() {
  pad.fwd = 0; pad.right = 0; pad.up = 0; pad.look = 0; pad.lookUp = 0; pad.shoot = false; pad.focus = false;
  const list = navigator.getGamepads ? navigator.getGamepads() : null;
  if (!list) return;
  let g = null;
  for (const p of list) if (p && p.connected && p.mapping === 'standard') { g = p; break; }
  lastPad = g; // [feel] rumble target
  if (!g) return;
  const B = (i) => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.3));
  const edge = (i) => { const d = B(i), was = padPrev[i]; padPrev[i] = d; return d && !was; };
  const playing = cb.playing();
  if (edge(9)) cb.escape();
  if (edge(8) && playing) { cb.map(); used('map'); }
  if (!playing) { for (let i = 0; i < 16; i++) if (i !== 8 && i !== 9) edge(i); return; } // [guide] every button is known again when play goes on
  shape(g.axes[0] || 0, g.axes[1] || 0, stk); pad.right = stk.x; pad.fwd = -stk.y;
  shape(g.axes[2] || 0, g.axes[3] || 0, stk); pad.look = clamp(stk.x * cfg.sens, -1, 1); pad.lookUp = clamp(-stk.y * cfg.sens, -1, 1) * (cfg.invertY ? -1 : 1);
  // [guide] A or the focus trigger turns the slip of whoever speaks; that press does nothing else until it is let go
  const eA = edge(0), eL = edge(6), eB = edge(4); if ((eA || eL || eB) && cb.next && cb.next()) padEaten = eA ? 1 : 2; else if (!B(0) && !B(6) && !B(4)) padEaten = 0;
  pad.up = (B(0) && padEaten !== 1 ? 1 : 0) - (B(1) ? 1 : 0);
  pad.shoot = B(7) || B(5); pad.focus = (B(6) || B(4)) && padEaten !== 2;
  if (pad.shoot && !padShootPrev && !act('shoot')) strikeMs = now(); padShootPrev = pad.shoot; // [audio] polled: ≤ 1 frame late
  if (edge(2)) edges.add('dash'); if (edge(3)) edges.add('bomb');
  if (cb.fold) { if (edge(15)) { cb.fold(1); used('fold'); } if (edge(14)) { cb.fold(-1); used('fold'); } if (edge(12) && cb.folds) cb.folds(); } // [arts] the cross: ◀ ▶ another fold, ▲ the book
  if (edge(13) && cb.thread) { cb.thread(); used('thread'); device = 'pad'; } // [guide] ▼ the red thread
  if (pad.fwd || pad.right) used('move'); if (pad.look || pad.lookUp) used('look');
  if (pad.fwd || pad.right || pad.look || pad.lookUp || pad.up || pad.shoot || pad.focus) device = 'pad'; // [ui]
  if (pad.up) used('updown'); if (pad.shoot) used('shoot'); if (pad.focus) used('focus'); // [ui] teaching sees pad actions too
}

function read() {
  pollPad();
  const y = (a) => (act(a) ? 1 : 0);
  out.forward = clamp(y('fwd') - y('back') - stick.y + pad.fwd, -1, 1);
  out.right = clamp(y('right') - y('left') + stick.x + pad.right, -1, 1);
  out.up = clamp(y('up') - y('down') + pad.up, -1, 1);
  out.look = clamp(y('lookR') - y('lookL') + pad.look, -1, 1);
  out.lookUp = clamp(y('lookU') - y('lookD') + pad.lookUp, -1, 1);
  out.mouseX = mouseX; out.mouseY = mouseY; mouseX = 0; mouseY = 0;
  out.manualLook = !!drag || now() < manualTo;
  out.focus = act('focus') || pad.focus;
  out.shoot = act('shoot') || pad.shoot || strikeMs >= 0; // [audio] a tap shorter than a frame still counts as a press
  out.dash = edges.has('dash'); out.bomb = edges.has('bomb'); edges.clear();
  out.again = again; again = false; out.strikeMs = strikeMs; strikeMs = -1; out.strikeT = undefined; // [audio] the shell turns strikeMs into song time (strikeT)
  return out;
}

function init(o) {
  cb = o;
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', (e) => { held.delete(e.code); if (e.code === keyEaten) keyEaten = ''; }); // [guide]
  window.addEventListener('blur', reset);
  const stage = o.stage || document.body;
  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp); // [orch] 8t
  stage.addEventListener('pointermove', onPointerMove);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, onPointerEnd);
  document.addEventListener('pointerlockchange', onLockChange);
  if (o.stick) bindStick(o.stick);
  for (const b of o.buttons || []) bindButton(b);
}
function configure(c) {
  Object.assign(cfg, c);
  if (!cfg.pointerLock && lockedNow && document.exitPointerLock) document.exitPointerLock();
}
function unlock() { if (lockedNow && document.exitPointerLock) { lockReleasedAt = now(); lockedNow = false; document.exitPointerLock(); } }

// [feel] gamepad rumble (WB.feel calls it on skim / strike / hit / dash …): strong, weak 0..1, ms; silently absent without haptics
let lastPad = null;
function rumble(strong, weak, ms) {
  const a = lastPad && lastPad.vibrationActuator;
  if (!a || !a.playEffect) return false;
  try { a.playEffect('dual-rumble', { duration: Math.min(400, ms | 0), strongMagnitude: Math.max(0, Math.min(1, strong)), weakMagnitude: Math.max(0, Math.min(1, weak)) }).catch(() => {}); } catch (e) { return false; }
  return true;
}
WB.input = { init, read, reset, configure, unlock, focusHeld: () => act('focus') || pad.focus, shootHeld: () => act('shoot') || pad.shoot /* [first15] */, locked: () => lockedNow, config: () => cfg, rumble, device: () => device };
})(typeof globalThis !== 'undefined' ? globalThis : this);
