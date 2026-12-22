/* WB.teach tests: node tests/teach.test.cjs — when a lesson comes, how long it stands, when it goes. No page: a tiny document, time by hand. (owner: guide) */
const assert = require('node:assert/strict'), WB = require('./load.cjs');
const mk = () => ({ children: [], dataset: {}, style: {}, hidden: true, _t: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, get textContent() { return this._t; }, set textContent(v) { this.children = []; this._t = v; },
  appendChild(c) { this.children.push(c); c.parentNode = this; return c; }, removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; }, remove() { if (this.parentNode) this.parentNode.removeChild(this); } });
const host = mk(), body = mk(), timers = []; let T = 0, hook = null, st = {}, busy = false;
globalThis.document = { getElementById: (id) => (id === 'teach' ? host : null), createElement: mk, body, querySelectorAll: () => [] };
const realTimeout = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => { timers.push([T + ms / 1000, f]); return 0; };
WB.ui = { el: (t, c, x) => Object.assign(mk(), { className: c, _t: x || '' }), cap: (k) => Object.assign(mk(), { className: 'cap', _t: k }), sound() {}, reduced: () => false };
WB.game = { settings: () => st, state: () => 'playing', on: (f) => { hook = f; } }; WB.input = { device: () => 'key' }; WB.questUi = { busy: () => busy, mode: () => 'need' }; WB.road = {};
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✓ ' + name); };
/** Fly for sec seconds; → [[id, from, for how long], …] of what stood. */
const fly = (s, sec) => { const out = []; let last = WB.teach.current(), t0 = T; for (let i = 0; i < sec * 60; i++) { T += 1 / 60; for (let k = timers.length - 1; k >= 0; k--) if (timers[k][0] <= T) timers.splice(k, 1)[0][1](); WB.teach.update(s, {}); const c = WB.teach.current(); if (c !== last) { if (last) out.push([last, +(T - t0).toFixed(1)]); last = c; t0 = T; } } if (last) out.push([last, +(T - t0).toFixed(1)]); return out; };
const fresh = (...taught) => { // a new player; `taught` = what she knows already
  st = taught.length ? { taught } : {}; busy = false; timers.length = 0; host.textContent = ''; host.hidden = true; delete require.cache[require.resolve('../src/ui/teach.js')]; require('../src/ui/teach.js');
  const s = WB.sim.create('normal'); s.p.vel = { x: 0, y: 0, z: 0 }; s.quest.step = 'home.rise'; return s;
};
const ids = (L) => L.map((x) => x[0]).join(' ');

ok('the first lesson stands still until she moves (it blinked twice a second once), then the next one comes', () => {
  const s = fresh(); assert.deepEqual(ids(fly(s, 20)), 'move'); WB.teach.done('move'); assert.equal(ids(fly(s, 9)), 'move climb'); WB.teach.done('updown'); assert.equal(ids(fly(s, 3)), 'climb look'); assert.deepEqual(st.taught, ['move', 'climb']);
});
ok('nobody teaches while somebody speaks', () => { const s = fresh(); busy = true; assert.equal(fly(s, 5).length, 0); busy = false; assert.equal(ids(fly(s, 1)), 'move'); });
ok('a lesson of a place leaves with the place and comes with the next one', () => {
  const s = fresh('move', 'climb', 'look', 'thread'), P = WB.world.patches[0].pos; Object.assign(s.p.pos, { x: P.x, y: P.y + 5, z: P.z });
  assert.equal(ids(fly(s, 30)), 'loop'); s.p.pos.x += 5000; const L = fly(s, 20); assert.equal(ids(L), 'loop'); assert.ok(L[0][1] > 3 && L[0][1] < 6, 'gone after ' + L[0][1] + ' s'); s.p.pos.x -= 5000; assert.equal(ids(fly(s, 3)), 'loop'); hook('loop:1'); fly(s, 1); assert.ok(st.taught.includes('loop')); assert.ok(!ids(fly(s, 10)).includes('loop'), 'learned: never again');
});
ok('what she may leave alone is said for 12 s, three times at most', () => {
  const s = fresh('move', 'climb', 'look', 'ride', 'skim', 'loop', 'focus', 'gate'); s.quest.step = 'home.bamboo'; Object.assign(s.p.pos, { x: 4000, y: 300, z: 4000 });
  const L = fly(s, 600); assert.equal(ids(L), 'thread thread thread'); for (const x of L) assert.ok(x[1] > 11 && x[1] < 14, x.join(' ')); assert.ok(st.taught.includes('thread'));
});
ok('a lesson of the duel leaves with the duel', () => {
  const s = fresh('move', 'climb', 'look', 'thread', 'map'); s.phase = 'fight'; s.duel = { state: 'play' }; assert.equal(ids(fly(s, 5)), 'shoot'); s.phase = 'explore'; s.duel = null; Object.assign(s.p.pos, { x: 4000, y: 300, z: 4000 });
  assert.ok(fly(s, 5).every((x) => x[0] !== 'shoot' || x[1] < 1)); assert.ok(!(st.taught || []).includes('shoot'), 'and comes back in the next one');
});
ok('every word that stands in the world itself has its English', () => {
  const Z = WB.text.table, E = WB.textEn, N = WB.textEnNames, has = new Set(Object.keys(E).map((k) => Z[k])), miss = [];
  for (const l of ['bells', 'gates', 'notes', 'npcs', 'regions', 'courses', 'rows', 'patches']) for (const o of WB.world[l] || []) for (const f of ['name', 'text', 'title']) { const v = o[f]; if (typeof v === 'string' && /[一-鿿]/.test(v) && !N[v] && !has.has(v)) miss.push(l + ' ' + o.id + ' ' + v); }
  assert.deepEqual(miss, []);
});
globalThis.setTimeout = realTimeout; console.log(`teach: ${n} checks passed`);
