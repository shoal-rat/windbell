// The keys: src/game/input.js with a page of straw around it, and src/sim/beat.js behind it.   node tests/input.test.cjs
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const WB = require('./load.cjs');
const on = {}, listen = (k) => (t, f) => { (on[k + ':' + t] = on[k + ':' + t] || []).push(f); };
class Btn {} class Inp {} class Sel {}
const canvas = { tagName: 'CANVAS', id: 'view' }, body = { tagName: 'BODY' };
const document = { pointerLockElement: null, addEventListener: listen('doc'), querySelectorAll: () => [], exitPointerLock() { document.pointerLockElement = null; fire('doc:pointerlockchange', {}); } };
let clock = 0; const performance = { now: () => clock };
const stage = { addEventListener: listen('stage') }, window = { addEventListener: listen('win') };
const ctx = { WB: {}, document, window, navigator: {}, performance, HTMLButtonElement: Btn, HTMLInputElement: Inp, HTMLSelectElement: Sel, Math, Number, Set, Map, Object };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/game/input.js'), 'utf8'), ctx);
const fire = (k, e) => { for (const f of on[k] || []) f(Object.assign({ target: body, preventDefault() { this.defaultPrevented = true; }, timeStamp: clock }, e)); };
const down = (code, o) => fire('win:keydown', { code, ...o }), up = (code) => fire('win:keyup', { code });
const said = []; let duel = false, playing = true, speaks = false;
const I = ctx.WB.input;
I.init({ stage, duel: () => duel, playing: () => playing, escape() {}, retry: () => false, map() { said.push('map'); }, journal() { said.push('journal'); }, folds() { said.push('folds'); }, photo() {}, fold() {}, thread() {}, next: () => speaks, use(a) { said.push('use ' + a); } });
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
clock += 10; fire('stage:mousedown', { button: 2, target: canvas }); o = { ...I.read() }; assert.ok(o.shoot && o.strikeMs === clock); fire('win:mouseup', { button: 2 }); assert.ok(!I.read().shoot);
fire('stage:mousedown', { button: 0, target: canvas }); assert.ok(!I.read().shoot, 'the left button only turns the view'); fire('win:mouseup', { button: 0 });
document.pointerLockElement = canvas; fire('doc:pointerlockchange', {}); fire('stage:mousedown', { button: 0, target: canvas }); assert.ok(I.read().shoot, 'locked: the left button beats'); fire('win:mouseup', { button: 0 }); assert.ok(!I.read().shoot);
fire('stage:mousedown', { button: 2, target: body }); assert.ok(!I.read().shoot, 'not on a card'); ok('the right mouse button beats; the left one only while the pointer is locked');
playing = false; fire('stage:mousedown', { button: 2, target: canvas }); down('KeyL'); assert.ok(!I.read().shoot); playing = true; ok('nothing beats while the play is paused');
fire('win:blur', {}); down('KeyZ'); fire('win:blur', {}); assert.ok(!I.read().shoot); ok('leaving the window lets everything go');

// the rules behind it: two keys in turn, the second pressed before the first is let go
const S = WB.sim, s = S.create();
const inp = { forward: 0, right: 0, up: 0, look: 0, lookUp: 0, mouseX: 0, mouseY: 0, shoot: true, focus: false };
S.step(s, inp, 1 / 60); assert.ok(s.bt.press, 'the first press'); S.step(s, inp, 1 / 60); assert.ok(!s.bt.press, 'holding is no press');
S.step(s, { ...inp, again: true }, 1 / 60); assert.ok(s.bt.press, 'a second key while the first is held is judged as a press'); ok('the rules judge a press made while another beat key is held');
console.log(`input: ${n} checks passed`);
