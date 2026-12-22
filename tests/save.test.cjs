/* WB.save: the journey survives — round trip through the real sim, export / import, bad and old saves, two tabs, a full or missing store. */
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const WB = require('./load.cjs'), S = WB.sim, W = WB.world;
const SRC = fs.readFileSync(path.join(__dirname, '../src/game/save.js'), 'utf8');

/** One browser profile: a localStorage shared by its tabs; a write reaches the OTHER tabs as a 'storage' event. */
function profile(o = {}) {
  const data = new Map(), tabs = [];
  function tab() {
    const on = {}, me = { full: !!o.full };
    const store = {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem(k, v) { if (me.full) throw new Error('QuotaExceededError'); data.set(k, String(v)); for (const t of tabs) if (t !== me && t.on.storage) t.on.storage({ key: k, newValue: String(v) }); },
      removeItem(k) { data.delete(k); },
    };
    const ctx = { WB: { sim: S }, addEventListener: (n, f) => { on[n] = f; }, btoa: (x) => Buffer.from(x, 'latin1').toString('base64'), atob: (x) => Buffer.from(x, 'base64').toString('latin1'), JSON, Math, Date, Object, Array, Uint8Array, String, Number };
    if (!o.none) ctx.localStorage = store;
    ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(SRC, ctx);
    me.on = on; me.save = ctx.WB.save; tabs.push(me); return me;
  }
  return { data, tab };
}
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✓ ' + name); };
const same = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);

// a journey with something in it
const st = S.create('easy');
for (const b of W.bells.slice(0, 5)) st.visited.add(b.id);
st.time = 0.42; st.p.pos.x = 12; st.p.pos.y = 140; st.p.pos.z = -7; st.seen.add('maple');
const bits = new Uint8Array(96 * 96); for (let i = 0; i < bits.length; i += 7) bits[i] = 1;

ok('round trip: what was written is what is read, and the sim takes it back', () => {
  const t = profile().tab(), snap = t.save.snapshot(st);
  assert.ok(snap && t.save.write(snap, bits)); const r = t.save.load();
  assert.strictEqual(r.mode, 'easy'); same(r.sim, snap.sim); same([...r.explored], [...bits]);
  const back = S.create(r.mode, r.sim); same([...back.visited].sort(), [...st.visited].sort()); assert.ok(back.seen.has('maple'));
  same(t.save.snapshot(back).sim, snap.sim, 'a second save of the loaded journey is the same journey');
});
ok('export → a fresh profile → import: the same journey, settings, journal and chart', () => {
  const A = profile(), a = A.tab(); a.save.write(a.save.snapshot(st), bits); a.save.saveSettings({ sens: 1.4, lang: 'en', textSize: 'big', master: 0.5, music: 0.5, sfx: 0.5, sound: true });
  A.data.set('windbell.journal.v1', '{"notes":["a"]}'); A.data.set('windbell.chart.v1', '{"pins":[[1,2]]}');
  const text = a.save.exportText(), B = profile(), b = B.tab();
  assert.strictEqual(b.save.importText(text), true); same(b.save.load().sim, a.save.load().sim);
  assert.strictEqual(b.save.settings().sens, 1.4); assert.strictEqual(b.save.settings().lang, 'en'); assert.strictEqual(B.data.get('windbell.journal.v1'), '{"notes":["a"]}'); assert.strictEqual(B.data.get('windbell.chart.v1'), '{"pins":[[1,2]]}');
});
ok('the mouse and the streaks at speed: kept, unknown values fall back, the old switch for the caught pointer is understood', () => {
  const A = profile(), a = A.tab(); assert.strictEqual(a.save.settings().mouse, 'stick'); assert.strictEqual(a.save.settings().blur, 1);
  a.save.saveSettings({ ...a.save.settings(), mouse: 'drag', blur: 0 }); let b = A.tab().save.settings(); assert.strictEqual(b.mouse, 'drag'); assert.strictEqual(b.blur, 0);
  a.save.saveSettings({ ...b, mouse: 'x', blur: 7 }); b = A.tab().save.settings(); assert.strictEqual(b.mouse, 'stick'); assert.strictEqual(b.blur, 1);
  A.data.set('windbell.settings.v1', '{"pointerLock":true,"blur":0.5}'); b = A.tab().save.settings(); assert.strictEqual(b.mouse, 'look'); assert.strictEqual(b.blur, 0.5);
  A.data.set('windbell.settings.v1', '{"pointerLock":false}'); assert.strictEqual(A.tab().save.settings().mouse, 'stick');
});
ok('import: garbage, foreign files and unreadable journeys are refused and nothing changes', () => {
  const A = profile(), a = A.tab(); a.save.write(a.save.snapshot(st), bits); const before = A.data.get(a.save.KEY), good = JSON.parse(a.save.exportText());
  assert.strictEqual(a.save.importText('{nope'), 'json'); assert.strictEqual(a.save.importText('{"a":1}'), 'shape');
  assert.strictEqual(a.save.importText(JSON.stringify(Object.assign({}, good, { save: Object.assign({}, good.save, { stamp: 'x' }) }))), 'shape', 'no date');
  assert.strictEqual(a.save.importText(JSON.stringify(Object.assign({}, good, { save: Object.assign({}, good.save, { v: 9 }) }))), 'shape', 'a newer game');
  assert.strictEqual(A.data.get(a.save.KEY), before); assert.strictEqual(a.save.backup(), null); assert.strictEqual(a.save.issue(), null);
});
ok('import over a journey: the old one waits in the backup slot', () => {
  const A = profile(), a = A.tab(); a.save.write(a.save.snapshot(st), bits); const old = A.data.get(a.save.KEY), text = a.save.exportText();
  assert.strictEqual(a.save.importText(text), true); assert.strictEqual(a.save.backup(), old);
});
ok('a broken save is set aside before anything can overwrite it; an old one is migrated', () => {
  const A = profile(), a = A.tab(); A.data.set(a.save.KEY, '{"v":1,"sim":'); assert.strictEqual(a.save.load(), null);
  assert.strictEqual(a.save.backup(), '{"v":1,"sim":'); assert.strictEqual(a.save.issue().kind, 'backup');
  const snap = a.save.snapshot(st); A.data.set(a.save.KEY, JSON.stringify({ mode: 'easy', sim: snap.sim })); const r = a.save.load();
  assert.ok(r && r.mode === 'easy'); same(r.sim, snap.sim); assert.strictEqual(a.save.issue().kind, 'migrated');
});
ok('two tabs: the one that writes last holds the journey, the other stops until it loads again', () => {
  const P = profile(), a = P.tab(), b = P.tab(), snap = a.save.snapshot(st);
  assert.ok(a.save.write(snap, bits)); assert.ok(b.save.otherTab()); assert.strictEqual(b.save.write(snap, bits), false); assert.strictEqual(b.save.issue().kind, 'othertab');
  b.save.peek(); assert.ok(b.save.otherTab(), 'a look does not take it back'); assert.ok(b.save.load()); assert.ok(b.save.write(snap, bits)); assert.ok(a.save.otherTab()); assert.strictEqual(a.save.write(snap, bits), false);
});
ok('a full store and no store at all: false and null, never an exception', () => {
  const f = profile({ full: true }).tab(); assert.strictEqual(f.save.write(f.save.snapshot(st), bits), false); assert.strictEqual(f.save.load(), null);
  assert.strictEqual(f.save.importText(JSON.stringify({ windbell: 1, save: { v: 1, sim: {}, stamp: 1 } })), 'shape');
  const x = profile({ none: true }).tab(); assert.strictEqual(x.save.write(x.save.snapshot(st), bits), false); assert.strictEqual(x.save.load(), null); assert.strictEqual(x.save.settings().lang, 'zh'); x.save.clear();
});
// [bugs]
ok('a store that takes nothing is said once, and the exported file still holds the journey', () => {
  const f = profile({ full: true }).tab(), snap = f.save.snapshot(st); assert.strictEqual(f.save.write(snap, bits), false); assert.strictEqual(f.save.issue().kind, 'full'); f.save.issueSeen(); f.save.write(snap, bits); assert.ok(!f.save.issue(), 'once');
  const o = JSON.parse(f.save.exportText()); same(o.save.sim, snap.sim); const b = profile().tab(); assert.strictEqual(b.save.importText(f.save.exportText()), true); same(b.save.load().sim, snap.sim);
});
ok('a new journey over a kept one: the kept one goes to the backup slot, word for word', () => {
  const a = profile().tab(); a.save.write(a.save.snapshot(st), bits); const old = a.data ? a.data.get(a.save.KEY) : null; a.save.setAside(); const b = JSON.parse(a.save.backup()); same(b.sim, a.save.snapshot(st).sim); assert.ok(!a.save.issue()); if (old) assert.strictEqual(a.save.backup(), old);
});
console.log(`save: ${n} checks passed`);
