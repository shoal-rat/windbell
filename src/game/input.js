/* WB.input — keyboard, mouse, touch (virtual stick + buttons + drag-to-look) and standard-mapping gamepads → the CONTRACT §sim
   input object. Browser only. The mouse alone can play the whole game (docs/api/shell.md §mouse):
     move = steer · left button = fly ahead / stop, in a duel the beat · right button = focus · wheel = dash · middle button = bell.
   WB.input.init({stage, stick, buttons, sim(), playing(), escape(), retry(), map(), use(action)})
   WB.input.read() → {forward,right,up,look,lookUp,mouseX,mouseY,manualLook,focus,shoot,dash,bomb,strikeMs} (consumes edges;
   strikeMs = event.timeStamp of the latest rising edge of shoot, −1 if none — [audio])
   WB.input.reset() · configure({sens, invertY, mouse: 'stick'|'look'|'drag'}) · focusHeld() · shootHeld() · locked() · want(on) (once a
   frame: does play want the pointer?) · go(on?) (flying ahead by herself) · hand() → {on, x, y, fly} (the stick, for the mark beside her) */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const clamp = (n, a, b) => (n < a ? a : n > b ? b : n);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const KEYMAP = {
  KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right', Space: 'up', KeyC: 'down',
  ArrowLeft: 'lookL', ArrowRight: 'lookR', ArrowUp: 'lookU', ArrowDown: 'lookD',
  KeyZ: 'shoot', ShiftLeft: 'focus', ShiftRight: 'focus', KeyX: 'dash', KeyE: 'bomb',
  // [orch] 8t the left hand flies (W A S D, Shift) and cannot also keep the beat with Z: L, and in a duel J and K beside it, beat with the right one.
  // J and K get here in a duel only (onKeyDown). The mouse's own buttons: §the mouse below.
  KeyL: 'shoot', KeyJ: 'shoot', KeyK: 'shoot', MouseBeat: 'shoot', MouseFocus: 'focus',
};
const USE = { fwd: 'move', back: 'move', left: 'move', right: 'move', up: 'updown', down: 'updown', lookL: 'look', lookR: 'look', lookU: 'look', lookD: 'look', shoot: 'shoot', focus: 'focus', dash: 'dash', bomb: 'bomb' };

const held = new Set();          // key codes
const touchHold = new Map();     // pointerId → action
const edges = new Set();         // dash | bomb (one sim step)
const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0, r: 48, el: null, knob: null };
let drag = null, mouseX = 0, mouseY = 0, manualTo = 0, lockedNow = false, lockReleasedAt = -1e9;
let cfg = { sens: 1, invertY: false, mouse: 'stick' };
let cb = null;
let device = 'key'; // [ui] the last device used: key | mouse | pad | touch (teaching slips show its own controls)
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
  drag = null; mouseX = 0; mouseY = 0; manualTo = 0; hand.x = hand.y = hand.dx = hand.dy = hand.hx = hand.hy = hand.turn = hand.level = 0; hand.dash = false; hand.downT = -1; if (!fighting()) hand.go = false; // (in a duel the left button is the beat: behind a pause she flies on as before)
 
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
  if (playing && !e.repeat && (a === 'fwd' || a === 'back')) { // W twice, quickly: she flies on by herself; W or S once: the keys have her again
    const t = now(), twice = a === 'fwd' && t - wAt < 280; wAt = a === 'fwd' && !twice ? t : -1e9; hand.go = twice;
  } else if (playing && a && !hand.live && a !== 'shoot' && a !== 'bomb') hand.go = false; // the keys alone: nothing flies by itself
  if (!a || !playing || ((e.code === 'KeyJ' || e.code === 'KeyK') && !beatJK)) return;
  if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  e.preventDefault();
  if (e.repeat && e.code === keyEaten) return; // [guide]
  if (a === 'focus' && !e.repeat && cb.next && cb.next()) { keyEaten = e.code; return; } // [guide] someone is speaking: the focus key turns her slip, and only that
  if (!e.repeat && a === 'shoot') struck(e.timeStamp); // [audio] the press itself, not the frame that reads it
  if (USE[a] === 'look') handOff();
  held.add(e.code); used(USE[a]);
  if (!e.repeat && a === 'dash') edges.add('dash');
  if (!e.repeat && a === 'bomb') edges.add('bomb');
}

/** A press of a beat key at ms. */
function struck(ms) { if (act('shoot') || pad.shoot) again = true; strikeMs = ms; }
// ------------------------------------------------------------------ the mouse
/* [orch] 9 One hand is enough. cfg.mouse:
     'stick' (the default)  the view turns with the hand, at once. In flight the hand also pushes a stick on a spring: a nudge is a nudge, a long push swings her
                            on for a moment, and while the hand keeps pushing she flies a circle (a quarter of the way a plain mouse look needs). Let go she always
                            flies straight on by herself. Its height = how steeply she climbs or dives, level in the middle.
     'look'                 the view always turns as far as the hand moves
     'drag'                 as it was: hold the left button and drag; the right button is the beat
   Under 凝 in a duel the hand moves HER, in the plane of the picture (the view holds the keeper). The pointer is locked while she flies (Esc lets it go and
   pauses; every page lets it go); without a lock the same movements count as long as the pointer is over the picture. hand.live: the hand has the view, from
   its first real movement until the arrow keys, the pad or a finger take it; without it everything is as the keys alone would have it. */
const H = { R: 240, look: 0.0024, tilt: 0.0020, aim: 0.0017, rate: 1.9, free: 0.7, metre: 0.012, reach: 2.2, slow: 5, fast: 11, let: 2.0, keep: 1.1, flat: 0.4, flatTurn: 0.22, up: 0.46, down: 0.68, idle: 8000, tap: 350 };
const hand = { x: 0, y: 0, fly: 0, dx: 0, dy: 0, hx: 0, hy: 0, turn: 0, level: 0, live: false, side: 1, readAt: 0, go: false, was: false, downT: -1, dash: false, at: -1e9, run: 0, runT: -1e9, on: false, wAt: -1e9, wSum: 0, wD: 0, fired: false };
let wAt = -1e9, wanted = false, retryT = 0, pointer = 'mouse', rightDown = false;
const flies = () => cfg.mouse !== 'drag';
const simNow = () => (cb && cb.sim ? cb.sim() : null);
const fighting = () => { const s = simNow(); return !!s && s.phase === 'fight'; };
/** The device whose controls are shown: a hand on the mouse and one on W A S D is a mouse player. */
const handOn = () => flies() && hand.live;
const dev = () => (device === 'key' && handOn() && now() - hand.at < H.idle ? 'mouse' : device);
function atMouse() { hand.at = now(); device = flies() ? 'mouse' : 'key'; }
/** Somebody else steers: the arrow keys, a pad, a finger. */
const handOff = () => { if (hand.live) manualTo = 0; hand.live = false; hand.x = hand.turn = 0; };
/** Stick height ↔ pitch (rad): 0 is level, 1 the steepest climb, −1 the steepest dive. */
const pitchOf = (y) => (y >= 0 ? H.up * Math.pow(y, 1.25) : -H.down * Math.pow(-y, 1.25));
const heightOf = (a) => (a >= 0 ? Math.pow(Math.min(1, a / H.up), 0.8) : -Math.pow(Math.min(1, -a / H.down), 0.8));

function lookTarget(t) { return t && t.tagName === 'CANVAS' && (t.id === 'view' || t.id === 'flat'); }
const onPicture = (e) => lockedNow || lookTarget(e.target);
// Buttons: mousedown, not pointerdown (a second button pressed while the first one is held sends no pointerdown).
function onMouseDown(e) {
  if (!cb.playing() || !onPicture(e) || e.button > 4 || pointer !== 'mouse') return; // (after a tap of a finger the browser sends a mousedown of its own)
  const b = e.button; if (!flies() && b !== 2) return;
  e.preventDefault(); atMouse(); hand.live = flies();
  if (b === 1 || b === 4) { edges.add('bomb'); used('bomb'); return; }
  if (b === 3) { flick(); return; }
  if (!flies()) { if (b === 2) { struck(e.timeStamp); held.add('MouseBeat'); used('shoot'); } return; }
  if (!lockedNow) lock();
  const fight = fighting();
  if ((b === 2 || !fight) && cb.next && cb.next()) return; // [guide] somebody speaks: a click turns the slip, and only that
  if (b === 2) { held.add('MouseFocus'); used('focus'); return; }
  if (fight) { struck(e.timeStamp); held.add('MouseBeat'); used('shoot'); return; }
  hand.was = hand.go; hand.go = true; hand.downT = now(); used('move'); // a click: ahead until the next click; held: as long as it is held
}
function onMouseUp(e) {
  if (e.button === 0 || (e.button === 2 && !flies())) held.delete('MouseBeat');
  if (e.button === 2) held.delete('MouseFocus');
  if (e.button === 0 && hand.downT >= 0) { hand.go = now() - hand.downT > H.tap ? false : !hand.was; hand.downT = -1; }
  if ((e.button === 3 || e.button === 4) && cb.playing()) e.preventDefault(); // (the browser would turn its pages)
}
function flick() { edges.add('dash'); hand.dash = true; used('dash'); }
/** One flick of the wheel (or of two fingers, whichever way) = one dash, however many events it sends and however long it runs on. */
function onWheel(e) {
  if (!cb.playing() || !onPicture(e) || !flies() || e.ctrlKey) return; // (ctrl or two fingers apart: the browser's zoom)
  e.preventDefault(); const t = now(), v = Math.max(Math.abs(e.deltaX), Math.abs(e.deltaY)) * (e.deltaMode ? 40 : 1), fresh = t - hand.wAt > 180;
  if (fresh || (hand.fired && v > 3 * hand.wD + 20)) { hand.wSum = 0; hand.fired = false; }
  hand.wD = fresh ? v : hand.wD * 0.6 + v * 0.4; hand.wAt = t; hand.wSum += v;
  if (!hand.fired && (hand.wSum >= 16 || (fresh && v >= 4))) { hand.fired = true; atMouse(); flick(); }
}
function onPointerDown(e) {
  pointer = e.pointerType || 'mouse';
  if (e.pointerType === 'mouse') atMouse(); else { device = e.pointerType === 'touch' ? 'touch' : 'key'; handOff(); } // [ui]
  if (!cb.playing() || !lookTarget(e.target) || e.button > 0 || (e.pointerType === 'mouse' && flies())) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}
function onPointerMove(e) {
  if (e.pointerType === 'mouse' && flies()) {
    if (!cb.playing() || !onPicture(e)) return;
    const dx = clamp(e.movementX || 0, -300, 300), dy = clamp(e.movementY || 0, -300, 300), t = now(); if (!dx && !dy) return;
    if (t - lockedAt < 120) return; // (the jump some systems send when the pointer is caught)
    if (!hand.live) { // a knock against the table is no hand on the mouse: 24 px within half a second are
      hand.run = (t - hand.runT < 500 ? hand.run : 0) + Math.abs(dx) + Math.abs(dy); hand.runT = t; if (hand.run < 24) return; hand.run = 0; hand.live = true;
    }
    atMouse(); hand.dx += dx; hand.dy += dy; return;
  }
  if (!drag || drag.id !== e.pointerId) return;
  const k = cfg.sens * (e.pointerType === 'touch' ? 1.25 : 1);
  mouseX += (e.clientX - drag.x) * k; mouseY += (e.clientY - drag.y) * k * (cfg.invertY ? -1 : 1);
  drag.x = e.clientX; drag.y = e.clientY; manualTo = now() + 900; used('look');
}
function onPointerEnd(e) { if (drag && drag.id === e.pointerId) drag = null; }

// ---- the pointer: caught while she flies, free on every page
let lockedAt = -1e9;
const picture = () => { const v = document.getElementById('view'); return v && !v.hidden ? v : document.getElementById('flat'); };
function lock() {
  if (lockedNow || !wanted || !flies() || !cb.playing()) return;
  const c = picture(); if (!c || !c.requestPointerLock) return;
  try { const r = c.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* unsupported: the pointer over the picture steers as well */ }
}
/** Once a frame from the shell. on: play has the picture for itself (no page, no map, nothing to be clicked). */
function want(on) {
  if (on === wanted) return; wanted = on;
  if (!on) { if (!fighting()) hand.go = false; hand.downT = -1; unlock(); } else if (dev() === 'mouse') lock();
}
function onLockError() { // a browser refuses for a good second after Esc: once more then (the click that went on still counts)
  if (!wanted || retryT || now() - lockReleasedAt > 3000) return;
  retryT = setTimeout(() => { retryT = 0; if (wanted && !lockedNow) lock(); }, 1350);
}
function onLockChange() {
  const was = lockedNow;
  lockedNow = !!document.pointerLockElement;
  if (lockedNow && !was) { lockedAt = now(); if (!wanted) unlock(); } // (a page opened meanwhile)
  if (was && !lockedNow) { lockReleasedAt = now(); if (cb.playing()) cb.escape(); }
}

/** What the hand asks for, once a step (1/60 s), added to what the keys and the pad said. */
function readHand(o) {
  const t = now(); if (t - hand.readAt > 250) hand.dx = hand.dy = 0; hand.readAt = t; // what the hand did while the world stood still (a song loading) is forgotten
  const s = simNow(), p = s && s.p, dx = hand.dx * cfg.sens, dy = hand.dy * cfg.sens, inv = cfg.invertY ? -1 : 1, dt = 1 / 60; hand.dx = hand.dy = 0;
  if (o.focus && s && s.talk) hand.go = false; // she has stopped to listen
  if (!p || !handOn()) { hand.fly = 0; hand.x = hand.turn = 0; if (p) hand.y = heightOf(p.pitch); goOn(o, s); return; }
  const fight = s.phase === 'fight', own = o.forward || o.right || o.up;
  goOn(o, s);
  if (o.focus && fight && s.focusTarget && !p.lane) { // 凝: the hand moves her
    hand.hx = clamp(hand.hx + dx * H.metre, -H.reach, H.reach); hand.hy = clamp(hand.hy - dy * H.metre, -H.reach, H.reach);
    const r = clamp(hand.hx * 1.1, -1, 1), u = clamp(hand.hy * 1.37, -1, 1); hand.hx -= r * 8.2 * dt; hand.hy -= u * 6.56 * dt;
    if (Math.abs(hand.hx) < 0.01) hand.hx = 0; if (Math.abs(hand.hy) < 0.01) hand.hy = 0; if (dx > 2 || dx < -2) hand.side = dx > 0 ? 1 : -1;
    if (hand.dash) { const l = Math.hypot(r, u); if (!own) { o.right = l > 0.15 ? r / l : hand.side; o.up = l > 0.15 ? u / l : 0; } hand.dash = false; }
    else { o.right = clamp(o.right + r, -1, 1); o.up = clamp(o.up + u, -1, 1); }
    hand.x *= 0.85; hand.turn = 0; hand.fly = 0; hand.y = heightOf(p.pitch); hand.level = 1; return;
  }
  hand.hx = hand.hy = 0;
  if (cfg.mouse === 'look') { o.mouseX += dx * H.free; o.mouseY += dy * H.free * inv; if (dx || dy) { manualTo = now() + 900; o.manualLook = true; used('look'); if (Math.abs(p.pitch) > 0.15) used('updown'); } hand.dash = false; return; }
  if (p.lock) { hand.x = hand.turn = hand.fly = 0; hand.y = heightOf(p.pitch); hand.level = 1; hand.dash = false; return; } // (her eyes are on somebody)
  const w = p.lane ? 1 : smooth(H.slow, H.fast, p.speed); hand.fly = w;
  // the turn itself: as far as the hand moves, paid out no faster than a turn that keeps the wind
  const back = dx * hand.x < 0 ? 1 - 0.6 * Math.abs(hand.x) : 1; // (on its way back to the middle the stick only ends the turn, it hardly turns her the other way)
  if (dx * hand.turn < 0) hand.turn = 0; const owe = 0.9 - 0.75 * w; // (what is not paid out yet; in flight little: the stick turns her anyway)
  hand.turn = p.lane ? 0 : clamp(hand.turn + dx * (H.look + (H.aim * back - H.look) * w), -owe, owe);
  if (w < 1) o.mouseY += dy * H.tilt / 0.0032 * (1 - w) * inv;
  if (p.lane) { manualTo = 0; o.manualLook = false; } // the stream leads her view too
  else if (dx || dy) { o.manualLook = true; manualTo = now() + 900; hand.run += Math.abs(dx); if (hand.run > 200) { hand.run = 0; used('look'); } }
  const pay = (room) => { let q = hand.turn * 0.4; if (w > 0) q = clamp(q, -room, room); if (Math.abs(hand.turn) < 1e-5) q = hand.turn; hand.turn -= q; o.mouseX += q / 0.0042; };
  if (w < 0.02) { pay(9); hand.x = 0; hand.y = heightOf(p.pitch); hand.dash = false; return; }
  hand.x = clamp(hand.x + dx / H.R * w, -1, 1); hand.y = clamp(hand.y - dy / H.R * w * inv, -1, 1);
  const ax = Math.abs(hand.x), ay = Math.abs(hand.y), flat = p.lane ? 9 : H.flat + H.flatTurn * smooth(0.5, 0.9, ax);
  hand.x *= 1 - dt * (H.let - H.keep * smooth(0.4, 1, ax)); if (ax < 0.015 && !dx) hand.x = 0; // the spring, softer far out
  if (dy) hand.level = 0; else if (hand.level > 0) { hand.level -= dt; hand.y *= 1 - dt * 4; } // her eyes were on somebody: level again
  if (!dy && ay < flat) { hand.y *= 1 - dt * (p.lane ? 3 : 1.6) * (1 - smooth(flat * 0.7, flat, ay)); if (ay < 0.01) hand.y = 0; } // left alone she levels out, in a tight turn sooner: a circle closes on itself (风环)
  if (hand.dash) { // to the side she is being pushed to
    if (!own && ax + Math.abs(hand.y) > 0.25) { o.forward = 0.6; o.right = clamp(hand.x * 1.6, -1, 1); o.up = clamp(hand.y * 0.8, -1, 1); } hand.dash = false;
  }
  if (p.lane) { o.right = clamp(o.right + hand.x * 1.4, -1, 1); o.up = clamp(o.up + hand.y * 1.4, -1, 1); return; } // her place in the stream; the stream leads
  if (ax > 0.4) used('look'); if (Math.abs(hand.y) > 0.35) used('updown');
  const k = clamp((ax - 0.2) / 0.8, 0, 1), L = Math.sign(hand.x) * Math.pow(k, 1.35) * w; // a long push: she swings on
  o.look = clamp(o.look + L, -1, 1); o.manualLook = true; // (nothing levels her but the hand)
  pay(Math.max(0, H.rate - Math.abs(o.look) * 1.95 * (hand.turn * o.look > 0 ? 1 : 0)) * dt + (1 - w) * 0.05);
  if (o.lookUp) hand.y = heightOf(p.pitch); // (the pad sets the height)
  else { const e = pitchOf(hand.y) - p.pitch; o.lookUp = Math.abs(e) < 0.002 ? 0 : clamp(e * 6, -1, 1) * w; }
}
/** Flying ahead by herself: not while she listens (凝) and not while a keeper bows. */
function goOn(o, s) { if (hand.go && wanted && !o.focus && o.forward > -0.1 && !(s && s.phase === 'fight' && s.duel && s.duel.state === 'intro')) o.forward = 1; }

function stickMove(e) {
  const dx = e.clientX - stick.cx, dy = e.clientY - stick.cy, d = Math.hypot(dx, dy), k = d > stick.r ? stick.r / d : 1;
  stick.x = dx * k / stick.r; stick.y = dy * k / stick.r;
  if (stick.knob) stick.knob.style.transform = `translate(${(dx * k).toFixed(1)}px,${(dy * k).toFixed(1)}px)`;
  if (Math.abs(stick.x) > 0.45) used('look'); // [guide] the stick turns her too: the lesson 转向 shows the stick, so the stick has to end it
}
function bindStick(el) {
  stick.el = el; stick.knob = el.querySelector('.knob');
  el.addEventListener('pointerdown', (e) => {
    if (!cb.playing()) return; e.preventDefault(); device = 'touch'; handOff(); hand.go = false;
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
  if (pad.fwd || pad.right || pad.up) hand.go = false;
  if (pad.fwd || pad.right) used('move'); if (pad.look || pad.lookUp) { used('look'); handOff(); }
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
  out.dash = edges.has('dash'); out.bomb = edges.has('bomb'); edges.clear(); readHand(out);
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
  stage.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp); stage.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('pointermove', onPointerMove);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, onPointerEnd);
  window.addEventListener('mousedown', (e) => { if (e.button === 2) rightDown = !!cb.playing() && onPicture(e); }, true); // a right button pressed on the picture and let go over a page that opened meanwhile (Windows asks for the menu then)
  window.addEventListener('contextmenu', (e) => { if (rightDown) { e.preventDefault(); rightDown = false; } });
  document.addEventListener('pointerlockchange', onLockChange); document.addEventListener('pointerlockerror', onLockError);
  if (o.stick) bindStick(o.stick);
  for (const b of o.buttons || []) bindButton(b);
}
function configure(c) {
  Object.assign(cfg, c);
  if (cfg.mouse !== 'look' && cfg.mouse !== 'drag') cfg.mouse = 'stick';
  if (!flies()) unlock();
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
WB.input = { init, read, reset, configure, unlock, focusHeld: () => act('focus') || pad.focus, shootHeld: () => act('shoot') || pad.shoot /* [first15] */, locked: () => lockedNow, config: () => cfg, rumble, device: dev,
  want, go(on) { if (on !== undefined) { hand.go = !!on; hand.downT = -1; } return hand.go; }, moving: () => act('fwd') || act('back') || act('left') || act('right'), hand: () => { hand.on = handOn(); return hand; }, HAND: H };
})(typeof globalThis !== 'undefined' ? globalThis : this);
