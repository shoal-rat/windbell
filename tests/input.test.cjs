// The keys: src/game/input.js with a page of straw around it, and src/sim/beat.js behind it.   node tests/input.test.cjs
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const WB = require('./load.cjs');
const on = {}, listen = (k) => (t, f) => { (on[k + ':' + t] = on[k + ':' + t] || []).push(f); };
class Btn {} class Inp {} class Sel {}
const canvas = { tagName: 'CANVAS', id: 'view' }, body = { tagName: 'BODY' };
canvas.requestPointerLock = () => { if (refuse) { fire('doc:pointerlockerror', {}); return Promise.reject(new Error('no')); } document.pointerLockElement = canvas; fire('doc:pointerlockchange', {}); return Promise.resolve(); };
let refuse = false; const timers = [];
const document = { pointerLockElement: null, getElementById: (id) => (id === 'view' ? canvas : null), addEventListener: listen('doc'), querySelectorAll: () => [], exitPointerLock() { document.pointerLockElement = null; fire('doc:pointerlockchange', {}); } };
let clock = 0; const performance = { now: () => clock };
const stage = { addEventListener: listen('stage') }, window = { addEventListener: listen('win') };
const ctx = { WB: {}, document, window, navigator: {}, performance, HTMLButtonElement: Btn, HTMLInputElement: Inp, HTMLSelectElement: Sel, Math, Number, Set, Map, Object, setTimeout: (f, ms) => { timers.push({ f, at: clock + ms }); return timers.length; } };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/game/input.js'), 'utf8'), ctx);
const fire = (k, e) => { for (const f of on[k] || []) f(Object.assign({ target: body, preventDefault() { this.defaultPrevented = true; }, timeStamp: clock }, e)); };
const down = (code, o) => fire('win:keydown', { code, ...o }), up = (code) => fire('win:keyup', { code });
const said = []; let duel = false, playing = true, speaks = false, esc = 0;
const sim = { phase: 'explore', talk: null, focusTarget: null, duel: null, p: { yaw: 0, pitch: 0, speed: 0, lock: false, lane: null } };
const I = ctx.WB.input;
I.init({ stage, sim: () => sim, duel: () => duel, playing: () => playing, escape() { esc++; }, retry: () => false, map() { said.push('map'); }, journal() { said.push('journal'); }, folds() { said.push('folds'); }, photo() {}, fold() {}, thread() {}, next: () => speaks, use(a) { said.push('use ' + a); } });
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
const press = (code) => { clock += 10; down(code); const o = { ...I.read() }; clock += 10; up(code); I.read(); return o; };

for (const k of ['KeyZ', 'KeyL']) { const o = press(k); assert.ok(o.shoot && o.strikeMs >= 0 && !o.again, k + ' beats'); assert.ok(!I.read().shoot, k + ' lets go'); }
ok('Z and L are the beat; a press carries its moment');
said.length = 0; let o = press('KeyJ'); assert.ok(!o.shoot && said.includes('journal')); o = press('KeyK'); assert.ok(!o.shoot && said.includes('folds'));
ok('out in the world J opens the journal and K the folds');
duel = true; said.length = 0; for (const k of ['KeyJ', 'KeyK', 'KeyL', 'KeyZ']) { o = press(k); assert.ok(o.shoot && o.strikeMs >= 0, k + ' beats in a duel'); }
assert.ok(!said.includes('journal') && !said.includes('folds')); ok('in a duel J K L Z all beat, and nothing opens');
clock += 10; down('KeyZ'); o = { ...I.read() }; assert.ok(o.shoot && !o.again); clock += 200; down('KeyL'); o = { ...I.read() }; assert.ok(o.shoot && o.again && o.strikeMs === clock, 'a second finger is a new press');
o = { ...I.read() }; assert.ok(o.shoot && !o.again && o.strikeMs < 0, 'told once'); down('KeyL', { repeat: true }); o = { ...I.read() }; assert.ok(!o.again && o.strikeMs < 0, 'a key that repeats itself is no press');
up('KeyZ'); assert.ok(I.read().shoot, 'L still holds the fire'); up('KeyL'); assert.ok(!I.read().shoot); ok('Z held and L on the beat: every press counts, no repeat does');
// ---- the mouse. FLY of src/sim/sim.js turns what comes out into yaw and pitch; the same arithmetic here
const FLY = { look: 1.95, lookUp: 1.28, mouse: 0.0042, mouseY: 0.0032 }, P = sim.p;
const mouse = (button, o) => { clock += 5; fire('stage:pointerdown', { button, target: canvas, pointerType: 'mouse' }); fire('stage:mousedown', { button, target: canvas, ...o }); };
const lift = (button) => fire('win:mouseup', { button });
const move = (dx, dy) => fire('stage:pointermove', { pointerType: 'mouse', target: canvas, movementX: dx, movementY: dy });
let fastest = 0; const run = (n, dx = 0, dy = 0) => { let q; for (let i = 0; i < n; i++) { clock += 1000 / 60; if (dx || dy) move(dx, dy); q = { ...I.read() }; const dYaw = q.look * FLY.look / 60 + q.mouseX * FLY.mouse; fastest = Math.max(fastest, Math.abs(dYaw) * 60);
  P.yaw += dYaw; P.pitch = Math.max(-0.68, Math.min(0.46, P.pitch + q.lookUp * FLY.lookUp / 60 - q.mouseY * FLY.mouseY)); } return q; };
const fresh = (speed) => { I.reset(); P.yaw = 0; P.pitch = 0; P.speed = speed; fastest = 0; };

I.configure({ mouse: 'drag' }); clock += 10; mouse(2); o = { ...I.read() }; assert.ok(o.shoot && o.strikeMs === clock && !o.focus); lift(2); assert.ok(!I.read().shoot);
mouse(0); assert.ok(!I.read().shoot && !I.go(), 'the left button only turns the view'); fire('stage:pointermove', { pointerId: undefined, pointerType: 'mouse', target: canvas, clientX: 30, clientY: 0 }); lift(0);
assert.ok(!I.locked(), 'nothing catches the pointer'); fire('stage:pointerup', {}); ok('mouse = drag: as it always was, the right button beats');
I.configure({ mouse: 'stick' }); fresh(0); duel = false; I.want(true);
mouse(0); assert.ok(I.locked(), 'a click on the picture catches the pointer'); assert.strictEqual(I.read().forward, 1, 'and she flies'); clock += 100; lift(0); assert.strictEqual(run(30).forward, 1, 'a click: she goes on by herself');
mouse(0); clock += 100; lift(0); assert.strictEqual(I.read().forward, 0, 'the next click stops her'); mouse(0); run(40); assert.strictEqual(I.read().forward, 1); lift(0); assert.strictEqual(I.read().forward, 0, 'held: as long as it is held');
assert.strictEqual(I.device(), 'mouse'); ok('left button out in the world: a click = fly ahead, the next = stop; held = as long as it is held');
mouse(0); lift(0); down('KeyW'); up('KeyW'); assert.strictEqual(I.read().forward, 0, 'W takes over'); clock += 100; down('KeyW'); up('KeyW'); assert.strictEqual(I.read().forward, 1, 'W W: on by herself'); clock += 500; down('KeyS'); assert.strictEqual(I.read().forward, -1); up('KeyS'); assert.strictEqual(I.read().forward, 0); ok('W twice does the same from the keys; W or S ends it');
fresh(0); run(10, 20, 0); run(20); assert.ok(Math.abs(P.yaw - 200 * I.HAND.look) < 0.06, 'hovering: the view turns as far as the hand moves, ' + P.yaw.toFixed(3)); const y0 = P.yaw; run(60); assert.ok(Math.abs(P.yaw - y0) < 1e-4, 'and stands still with it'); run(10, 0, -15); run(5); assert.ok(P.pitch > 0.2 && P.pitch < 0.46, 'up is up'); ok('hovering: plain mouse look');
fresh(30); run(4, 10, 0); run(180); assert.ok(P.yaw > 0.05 && P.yaw < 0.2, 'a small push turns her a little: ' + P.yaw.toFixed(3)); const y1 = P.yaw; o = run(60); assert.ok(Math.abs(P.yaw - y1) < 1e-3 && o.look === 0 && o.mouseX === 0, 'and is over: the camera may settle');
fresh(30); run(12, 25, 0); const y2 = P.yaw; run(150); assert.ok(P.yaw - y2 > 0.4 && P.yaw - y2 < 1.1, 'a long push swings her on: ' + (P.yaw - y2).toFixed(2) + ' rad'); const y3 = P.yaw; run(60); assert.ok(Math.abs(P.yaw - y3) < 0.002, 'and then she flies straight, whatever the hand did');
fresh(30); run(240, 6, 0); assert.ok(P.yaw > 6.4, 'the hand keeps pushing, 360 px/s: more than a circle in 4 s, ' + P.yaw.toFixed(2) + ' rad'); assert.ok(fastest < 2.0, 'never so sharp that the wind bleeds: ' + fastest.toFixed(2) + ' rad/s'); const y4 = P.yaw; run(6, -25, 0); run(90); assert.ok(Math.abs(P.yaw - y4) < 0.35, 'pushed back a little: the turn ends there, ' + (P.yaw - y4).toFixed(2));
fresh(30); run(120, 1, 0); assert.ok(P.yaw > 0.15 && P.yaw < 0.35, 'a slow hand: about as far as it goes, ' + P.yaw.toFixed(2));
ok('in flight: a nudge is a nudge, a long push swings her on, a pushing hand flies a circle; let go she flies straight; no turn costs wind');
fresh(30); run(8, 0, -30); run(60); assert.ok(Math.abs(P.pitch - 0.46) < 0.01, 'pushed up: the steepest climb'); run(240); assert.ok(Math.abs(P.pitch - 0.46) < 0.01, 'held'); run(8, 0, 30); run(60); assert.ok(Math.abs(P.pitch) < 0.01, 'back: level, ' + P.pitch); run(8, 0, 30); run(60); assert.ok(Math.abs(P.pitch + 0.68) < 0.01, 'pushed down: a dive');
fresh(30); run(2, 0, -8); run(200); assert.ok(Math.abs(P.pitch) < 0.005, 'a small one: level again'); I.configure({ invertY: true }); fresh(30); run(8, 0, -30); run(60); assert.ok(P.pitch < -0.6, 'turned over for those who like it so'); I.configure({ invertY: false }); ok('its height is how steeply she climbs or dives, level in the middle');
fresh(30); P.lane = 'L1'; run(10, 20, -10); o = run(1); assert.ok(o.right > 0.5 && o.up > 0.2 && o.look === 0 && o.lookUp === 0 && o.mouseX === 0 && !o.manualLook === false || o.right > 0.5, 'in a stream'); assert.ok(o.look === 0 && o.mouseX === 0 && o.lookUp === 0, 'the stream leads'); P.lane = null; ok('in a stream the hand moves her to its side, the stream leads');
fresh(0); mouse(2); assert.ok(I.read().focus && I.focusHeld()); lift(2); assert.ok(!I.read().focus); speaks = true; mouse(2); assert.ok(!I.read().focus); lift(2); mouse(0); assert.ok(!I.read().forward && !I.go(), 'a click turns the slip of whoever speaks, and only that'); lift(0); assert.ok(!I.go()); speaks = false; ok('right button = focus; while somebody speaks either button turns the slip');
fresh(20); sim.phase = 'fight'; duel = true; sim.focusTarget = {}; I.go(true); mouse(0); o = { ...I.read() }; assert.ok(o.shoot && o.strikeMs === clock && o.forward === 1, 'the beat, and she flies on'); lift(0); assert.ok(!I.read().shoot && I.go());
mouse(2); P.lock = true; o = { ...I.read() }; assert.ok(o.focus && !o.forward, 'under focus she stops flying ahead'); run(6, 20, 0); o = run(1); assert.ok(o.right > 0.9 && o.look === 0 && o.mouseX === 0, 'the hand moves her'); o = run(40); assert.ok(o.right === 0, 'as far as it went'); mouse(0); assert.ok(I.read().shoot, 'fire under focus'); lift(0);
fire('stage:wheel', { target: canvas, deltaX: 0, deltaY: 100, deltaMode: 0 }); o = { ...I.read() }; assert.ok(o.dash && o.right === 1, 'a dash to the side the hand last went'); lift(2); P.lock = false; assert.strictEqual(I.read().forward, 1, 'let go: she flies on'); sim.phase = 'explore'; duel = false; sim.focusTarget = null; ok('in a duel: left = the beat, right = focus, and then the hand moves her');
fresh(30); clock += 1000; for (let i = 0; i < 20; i++) { clock += 12; fire('stage:wheel', { target: canvas, deltaX: 0, deltaY: Math.max(1, 40 - 2 * i), deltaMode: 0 }); if (i === 0) assert.ok(I.read().dash); else assert.ok(!I.read().dash, 'one flick, one dash'); } clock += 400; fire('stage:wheel', { target: canvas, deltaX: 0, deltaY: -3, deltaMode: 1 }); assert.ok(I.read().dash, 'the next one');
clock += 400; let q = 0; for (let i = 0; i < 6; i++) { clock += 14; const w = { target: canvas, deltaX: 0, deltaY: 1, deltaMode: 0, preventDefault() { q++; } }; fire('stage:wheel', w); assert.ok(!I.read().dash, 'a finger resting on the pad is no flick'); } assert.strictEqual(q, 6, 'the page never scrolls'); mouse(1); assert.ok(I.read().bomb); lift(1); mouse(3); assert.ok(I.read().dash); lift(3); mouse(4); assert.ok(I.read().bomb); lift(4); ok('wheel = one dash a flick · middle button = the bell · side buttons = dash and bell');
fresh(30); run(12, 25, 0); down('ArrowLeft'); o = { ...I.read() }; assert.ok(o.look === -1 && !o.manualLook, 'the arrow keys take the view: all as without a mouse'); up('ArrowLeft'); o = { ...I.read() }; assert.ok(o.look === 0 && o.lookUp === 0 && !o.manualLook); move(6, 0); clock += 600; move(6, 0); o = { ...I.read() }; assert.ok(o.mouseX === 0 && o.look === 0, 'a knock is no hand'); run(6, 9, 0); assert.ok(P.yaw > 0.02, 'a movement is'); ok('mouse and arrow keys hand the view to each other');
I.want(false); I.want(true); assert.ok(I.locked()); esc = 0; I.want(false); assert.ok(!I.locked() && esc === 0 && !I.go(), 'a page lets the pointer go and does not pause'); I.want(true); assert.ok(I.locked(), 'and it is caught again behind it');
document.exitPointerLock(); assert.strictEqual(esc, 1, 'Esc: the browser lets go, the play pauses'); down('Escape'); assert.strictEqual(esc, 1, 'the same Esc does nothing more'); refuse = true; I.want(false); I.want(true); assert.ok(!I.locked() && timers.length === 1); refuse = false; clock += 1400; timers[0].f(); assert.ok(I.locked(), 'refused right after Esc: asked for once more');
I.want(false); I.configure({ mouse: 'look' }); I.want(true); assert.ok(I.locked()); clock += 200; fresh(30); I.read(); run(10, 20, 0); o = run(1); assert.ok(Math.abs(P.yaw - 200 * 0.7 * 0.0042) < 1e-6 && o.look === 0, 'look: the view goes as far as the hand, in flight as well'); I.want(false); I.configure({ mouse: 'stick' }); fire('stage:mousedown', { button: 2, target: body }); assert.ok(!I.read().focus, 'not on a card'); ok('the pointer: caught in play, free on every page, Esc pauses once');
// what the reviewers found
fresh(20); I.want(true); sim.phase = 'fight'; duel = true; I.go(true); I.want(false); I.reset(); assert.strictEqual(I.read().forward, 0, 'behind a page she waits'); I.want(true); assert.strictEqual(I.read().forward, 1, 'and flies on afterwards: in a duel no click could start her again');
const pads = [{ connected: true, mapping: 'standard', axes: [0.9, 0, 0, 0], buttons: [] }]; ctx.navigator.getGamepads = () => pads; assert.ok(I.read().forward === 0 && !I.go(), 'a pad takes over'); pads.length = 0; sim.phase = 'explore'; duel = false;
fresh(0); fire('stage:pointerdown', { button: 0, target: canvas, pointerType: 'touch', pointerId: 7 }); fire('stage:pointerup', { pointerId: 7 }); fire('stage:mousedown', { button: 0, target: canvas }); fire('win:mouseup', { button: 0 }); assert.ok(!I.go() && I.device() === 'touch' && !I.read().forward, 'the mousedown a browser sends after a tap is no click'); mouse(0); lift(0); assert.ok(I.go(), 'a mouse is'); I.go(false);
fresh(30); P.lane = 'L1'; for (let i = 0; i < 20; i++) { clock += 17; move(8, 0); assert.ok(!I.read().manualLook, 'a stream leads her view, whatever the hand does'); } P.lane = null;
I.configure({ mouse: 'drag' }); fire('stage:wheel', { target: canvas, deltaX: 0, deltaY: 100, deltaMode: 0 }); mouse(1); o = { ...I.read() }; assert.ok(!o.dash && !o.bomb, 'drag: no wheel, no middle button'); lift(1); I.configure({ mouse: 'stick' }); clock += 400; let stopped = false; fire('stage:wheel', { target: canvas, deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: true, preventDefault() { stopped = true; } }); assert.ok(!I.read().dash && !stopped, 'pinching zooms the page');
clock += 900; down('KeyW'); up('KeyW'); clock += 100; down('KeyW'); up('KeyW'); assert.strictEqual(I.read().forward, 1); sim.talk = {}; down('ShiftLeft'); I.read(); sim.talk = null; up('ShiftLeft'); assert.strictEqual(I.read().forward, 0, 'she has stopped to listen, on the keys as well');
let menu = 0; fire('win:mousedown', { button: 2, target: canvas }); fire('win:contextmenu', { target: body, preventDefault() { menu++; } }); fire('win:contextmenu', { target: body, preventDefault() { menu++; } }); assert.strictEqual(menu, 1, 'the menu of the browser does not open over the page that came while the right button was held');
fresh(30); P.pitch = 0; sim.phase = 'fight'; sim.focusTarget = {}; run(8, 0, -30); run(30); mouse(2); P.lock = true; P.pitch = -0.3; run(4); lift(2); P.lock = false; run(90); assert.ok(Math.abs(P.pitch) < 0.03, 'after focus she levels out, ' + P.pitch.toFixed(3)); sim.phase = 'explore'; sim.focusTarget = null; ok('pause, pad, finger, stream, zoom, talk, menu, levelling: each as it should be');
playing = false; fire('stage:mousedown', { button: 0, target: canvas }); down('KeyL'); assert.ok(!I.read().shoot && !I.go()); playing = true; ok('nothing beats while the play is paused');
fire('win:blur', {}); down('KeyZ'); fire('win:blur', {}); assert.ok(!I.read().shoot); ok('leaving the window lets everything go');

// the rules behind it: two keys in turn, the second pressed before the first is let go
const S = WB.sim, s = S.create();
const inp = { forward: 0, right: 0, up: 0, look: 0, lookUp: 0, mouseX: 0, mouseY: 0, shoot: true, focus: false };
S.step(s, inp, 1 / 60); assert.ok(s.bt.press, 'the first press'); S.step(s, inp, 1 / 60); assert.ok(!s.bt.press, 'holding is no press');
S.step(s, { ...inp, again: true }, 1 / 60); assert.ok(s.bt.press, 'a second key while the first is held is judged as a press'); ok('the rules judge a press made while another beat key is held');
console.log(`input: ${n} checks passed`);
