// Somebody who presses anything, anywhere, all the time: node tools/monkey.mjs [--seed 1] [--seconds 120] [--q low] [--phone|--land] [--lang en]
//   [--out .tmp/shots/monkey] [--page index.html] [--say] [--mix] [--tame]        (--say: prints every action)
// [bugs] Round the player things happen too (--tame: not): a gamepad is plugged in and played on, the window changes its size, the tab is hidden and comes back,
// another tab writes, the store is full, the sound sleeps, the graphics context is lost and comes back, less motion is asked for; she sits, speaks, carries an
// errand, rides a lane or reads a page when a duel begins, wins, falls, begins again. --mix: every load (five or more in a run) takes another device, language,
// quality and kept journey (none, any step of the main line with errands and folds, old ones, broken ones). At the end: what grew (DOM nodes, GL objects, heap).
// Real keys, mouse and touches go into the real page: she flies, opens the map in the middle of a duel, presses whatever button is on the screen,
// pauses, reloads, is put down somewhere else. After every action the page is asked: any error? is every number a number? do frames still come?
// can this screen be left again? The run is seeded (same seed = same choices, but a loaded machine shifts the timing). Prints each fault once
// with the last twelve actions before it and a picture; exit code 1 if there was one. Silent; private profile: the kept save is never touched.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { launch, pageUrl, sleep, ROOT } from './cdp.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = (n) => process.argv.includes('--' + n);
const SEED = +arg('seed', 1), SECS = +arg('seconds', 120), out = path.resolve(ROOT, arg('out', '.tmp/shots/monkey')), SAY = has('say'), MIX = has('mix'), WILD = !has('tame'); let touch = has('phone') || has('land'), lang = arg('lang', ''), q = arg('q', 'low');
let [W, H] = has('phone') ? [390, 844] : has('land') ? [844, 390] : [1280, 720];
let r32 = (SEED * 2654435761) >>> 0 || 1; const rnd = () => { r32 ^= r32 << 13; r32 >>>= 0; r32 ^= r32 >>> 17; r32 ^= r32 << 5; r32 >>>= 0; return r32 / 4294967296; }, pick = (a) => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
fs.mkdirSync(out, { recursive: true });
// what is on the screen now: the state, the numbers, the buttons that can really be pressed (topmost at their own centre)
const LOOK = `(() => { const s = window.__wb && __wb.sim && __wb.sim(); if (!s) return null; const P = s.p.pos, f = (x) => typeof x === 'number' && isFinite(x), bad = [];
  if (!f(P.x) || !f(P.y) || !f(P.z)) bad.push('position ' + [P.x, P.y, P.z]); for (const k of ['yaw', 'pitch', 'hp', 'wind', 'dash', 'inv']) if (s.p[k] !== undefined && !f(s.p[k])) bad.push(k + ' ' + s.p[k]);
  if (!f(s.time) || !f(s.clock)) bad.push('clock ' + s.time + ' ' + s.clock); if (s.boss && !f(s.boss.hp)) bad.push('keeper hp ' + s.boss.hp); if (Math.abs(P.x) > 9000 || Math.abs(P.z) > 9000 || P.y < -400 || P.y > 4000) bad.push('far away ' + [P.x | 0, P.y | 0, P.z | 0]);
  { const c = WB.view && WB.view.frame && WB.view.frame.cam; if (c && c.eye) for (const k of ['eye', 'fwd', 'up']) if (c[k] && !Array.from(c[k]).every(f)) bad.push('camera ' + k + ' ' + Array.from(c[k])); if (c && c.eye && __wb.state() === 'playing' && !document.querySelector('.photo-on') && Math.hypot(c.eye[0] - P.x, c.eye[1] - P.y, c.eye[2] - P.z) > 400) bad.push('camera far from her ' + [c.eye[0] | 0, c.eye[1] | 0, c.eye[2] | 0]); } // [bugs]
  const bs = [], seen = document.querySelectorAll('button, [role=button], [role=tab], [role=switch], input[type=range], input[type=checkbox], select, summary, label');
  for (const e of seen) { if (e.disabled || e.closest('[hidden],[inert]')) continue; const q = e.getBoundingClientRect(); if (q.width < 6 || q.height < 6) continue; const x = q.left + q.width / 2, y = q.top + q.height / 2; if (x < 2 || y < 2 || x > innerWidth - 2 || y > innerHeight - 2) continue;
    const t = document.elementFromPoint(x, y); if (!t || !(t === e || e.contains(t) || t.contains(e))) continue; const w = (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24); if (/导出|导入|选一首|本机|文件|export|import|file/i.test(w + ' ' + e.id)) continue; bs.push([x | 0, y | 0, (e.id ? '#' + e.id : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName) + ' ' + w]); }
  return { state: __wb.state ? __wb.state() : '?', phase: s.phase, at: [P.x | 0, P.y | 0, P.z | 0], bad, bs, n: window.__mk ? __mk.n : -1, open: document.body.className, wide: document.documentElement.scrollWidth - innerWidth }; })()`;
const b = await launch({ width: W, height: H, mobile: touch, scale: 1 }), E = (s) => b.evaluate(s, { timeout: 25000 });
await b.send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {}); await b.send('Page.setInterceptFileChooserDialog', { enabled: true }).catch(() => {}); b.on('Page.javascriptDialogOpening', () => { b.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); });
// [bugs] before any script of the game: a gamepad by hand, a tab that can be hidden, a store that can be full, counters of what lives in the graphics memory
const BEFORE = `(() => { const P = window.__pad = { on: false, axes: [0, 0, 0, 0], b: Array(17).fill(0) }, pad = () => ({ id: 'monkey', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: P.axes.slice(), buttons: P.b.map((v) => ({ pressed: v > 0.5, touched: v > 0, value: v })) });
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => P.on ? [pad(), null, null, null] : [null, null, null, null] }); P.plug = (on) => { P.on = on; P.axes.fill(0); P.b.fill(0); dispatchEvent(Object.assign(new Event(on ? 'gamepadconnected' : 'gamepaddisconnected'), { gamepad: pad() })); };
  let hid = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hid }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hid ? 'hidden' : 'visible') });
  window.__hide = (h, blur) => { if (!blur) { hid = h; document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); } dispatchEvent(new Event(h ? 'blur' : 'focus')); };
  const set = Storage.prototype.setItem; window.__full = false; Storage.prototype.setItem = function (k, v) { if (window.__full) throw new DOMException('the quota has been exceeded', 'QuotaExceededError'); return set.call(this, k, v); };
  window.__gl = []; const gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { const c = gc.call(this, t, o); if (t === 'webgl2' && c && !__gl.includes(c)) __gl.push(c); return c; };
  const n = window.__live = {}, G = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype; if (G) for (const k of ['Buffer', 'Texture', 'Framebuffer', 'VertexArray', 'Program']) { n[k] = 0; const c = G['create' + k], d = G['delete' + k]; G['create' + k] = function () { n[k]++; return c.call(this); }; G['delete' + k] = function (x) { if (x) n[k]--; return d.call(this, x); }; }
  window.__ac = []; for (const N of ['AudioContext', 'webkitAudioContext']) { const A = window[N]; if (A) window[N] = class extends A { constructor(o) { super(o); __ac.push(this); } }; }
  const m = /[?&]plant=([^&]+)/.exec(location.search); if (m && !sessionStorage.getItem('planted' + m[1])) { sessionStorage.setItem('planted' + m[1], '1'); const p = (window.__plants || {})[m[1]]; if (p) { localStorage.clear(); for (const k in p) set.call(localStorage, k, p[k]); } }
})()`;
/** Kept things a browser may hold when the page opens: name → {key: text}. */
const PLANTS = (() => { if (!MIX) return {}; const X = createRequire(import.meta.url)('../tests/load.cjs'), Q = X.quest, K = 'windbell.save.v1', keep = (s, o) => JSON.stringify(Object.assign({ v: 1, mode: s.mode, sim: X.sim.serialize(s), explored: null, stamp: 1e12, tab: 'x' }, o)), steps = Q.ACTS.flatMap((a) => a.stations.flatMap((st) => Q.STATION(st).steps.map((x) => x.id))), out = { none: {} };
  for (let i = 0; i < 6; i++) { const s = X.sim.create(rnd() < 0.3 ? 'easy' : 'normal'), id = pick(steps); Q.skipTo(s, id); for (const e of Q.ERRANDS) if (rnd() < 0.4) { s.quest.scene = null; Q.take(s, e.id); } for (const t of X.arts.TREE) if (rnd() < 0.5) X.arts.learn(s, t.id); out['at.' + id] = { [K]: keep(s) }; }
  const s = X.sim.create('normal'), sim = X.sim.serialize(s), bad = Object.assign({}, sim); for (const k of Object.keys(bad)) if (rnd() < 0.5) bad[k] = pick([null, 7, 'x', [], {}, [null, 3], NaN]);
  return Object.assign(out, { cut: { [K]: keep(s).slice(0, 200) }, nul: { [K]: 'null', 'windbell.journal.v1': 'null', 'windbell.settings.v1': 'null' }, odd: { [K]: JSON.stringify({ v: 1, mode: 'x', sim: bad, explored: 'zz', stamp: 5 }) }, newer: { [K]: keep(s, { v: 9 }) }, lists: { 'windbell.journal.v1': '[]', 'windbell.settings.v1': '[1]', 'windbell.chart.v1': '3', 'windbell.daily.v1': '"x"', 'windbell.daily.v1.leaf': '[]', 'windbell.select.v1': '{"last":3}', 'windbell.guide.v1': 'loud' }, big: { 'windbell.settings.v1': '{"textSize":"big","calm":true,"flash":false,"shake":false,"taught":{"a":1}}' } }); })();
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__plants = ${JSON.stringify(PLANTS)};` + BEFORE });
let loads = 0, wide = 'desktop', plant = '', first = null, now = null; const MIXES = ['desktop', 'phone', 'desktop', 'land'];
async function size(w, h) { W = w; H = h; await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch }); }
async function another() { // the next load of a mixed run
  if (!MIX) return; const d = MIXES[(loads + SEED) % MIXES.length]; touch = d !== 'desktop'; wide = d; lang = rnd() < 0.5 ? 'en' : 'zh'; q = pick(['low', 'low', 'med', 'high']); plant = pick(Object.keys(PLANTS)); if (loads % 3 === 0) plant = pick(Object.keys(PLANTS).filter((k) => k.startsWith('at.')));
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 }); await size(...(d === 'phone' ? [390, 844] : d === 'land' ? [844, 390] : pick([[1440, 810], [1280, 720], [1024, 700]]))); did(`load ${loads}: ${d} ${lang} ${q} ${plant}`);
}
const LIVE = `(() => ({ nodes: document.getElementsByTagName('*').length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, ...window.__live }))()`;
const trail = [], faults = new Map(), states = new Map(); let acts = 0, held = '', heldFrom = 0, heldActs = 0, lastN = -1, lastNt = 0, errs = 0;
const did = (s) => { acts++; trail.push(s); if (trail.length > 12) trail.shift(); if (SAY) console.log(s); };
async function fault(kind, what) {
  const key = kind + ': ' + String(what).split('\n')[0].replace(/[-\d.]+/g, '#').slice(0, 160); const f = faults.get(key); if (f) { f.n++; return; } faults.set(key, { n: 1 });
  const pic = 'fault-' + SEED + '-' + faults.size + '.png'; await b.screenshot(path.join(out, pic)).catch(() => {}); console.log(`FAULT ${kind}: ${String(what).slice(0, 700)}\n   ${pic} after: ${trail.join(' > ')}`);
}
async function open() {
  if (now) grew(); await another(); loads++; first = now = null;
  await b.goto(pageUrl(arg('page', 'index.html'), 'q=' + q + (lang ? '&lang=' + lang : '') + (plant ? '&plant=' + plant : '')));
  await b.waitFor('window.__wb&&__wb.ready&&__wb.ready.then(()=>true)', { timeout: 90000 }); await E('(window.__mk = { n: 0 }, (function f() { __mk.n++; requestAnimationFrame(f); })(), 1)'); await b.waitFor(`!document.getElementById('boot')`, { timeout: 30000 }).catch(() => {}); lastN = -1; lastNt = openAt = Date.now();
}
let bare = '', bareFrom = 0, bareN = 0, openAt = 0; const grown = []; function grew() { grown.push(`   ${wide} ${lang || 'zh'} ${q} ${plant || 'its own journey'} · ${Math.round((Date.now() - openAt) / 1000)} s · ` + Object.keys(now).map((k) => `${k} ${(first || now)[k]}→${now[k]}`).join(' · ')); }
const tap = async (x, y, ms = 40) => { if (touch) { await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(ms); await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await b.mouse('mouseMoved', x, y, { buttons: 0 }); await b.mouse('mousePressed', x, y); await sleep(ms); await b.mouse('mouseReleased', x, y, { buttons: 0 }); } };
const drag = async (x, y, X, Y, n = 6) => { if (touch) await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else await b.mouse('mousePressed', x, y); for (let i = 1; i <= n; i++) { const a = x + (X - x) * i / n, c = y + (Y - y) * i / n; if (touch) await b.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a, y: c }] }); else await b.mouse('mouseMoved', a, c); await sleep(24); } if (touch) await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await b.mouse('mouseReleased', X, Y, { buttons: 0 }); };
const PLACES = [[0, 14, -190], [45, 30, 80], [-900, 160, 700], [-1500, 200, -60], [-500, 60, -1300], [-1870, 50, -1390], [480, 30, -1760], [1100, 60, -240], [1720, 70, 570], [500, 350, 1760], [-400, 420, 1500], [110, 380, 1390]], KEEP = ['xianyue', 'fengbo', 'shangui', 'tiye', 'zhinu', 'huxian', 'jingwei', 'qingnu', 'houyi', 'change'];
// [bugs] what she can be in the middle of when something begins, and how a duel can end; words nobody should read; the things that happen round a player
const DO = `(window.__mkdo = (kind, a, c) => { const s = __wb.sim(), W = WB.world, at = (l) => l[Math.floor(a * l.length)], to = (o, dy) => __wb.tp(o.x + (c - 0.5) * 6, o.y + (dy || 0), o.z + 3, c * 6.28, 0);
  if (kind === 'talk') { const n = at(W.npcs); to(n.pos, 1); return n.id; } if (kind === 'note') { const n = at(W.notes); to(n.pos, 1); return n.id; } if (kind === 'bell') { const n = at(W.bells); to(n.pos, 4); return n.id; }
  if (kind === 'lane') { const l = at(W.lanes); to(l.pts[0]); return l.id; } if (kind === 'course') { const l = at(W.courses); to(l.pts[0]); return l.id; } if (kind === 'errand') { const e = at(WB.quest.ERRANDS); if (c < 0.5) s.quest.scene = null; return e.id + ' ' + WB.quest.take(s, e.id); }
  if (kind === 'gate') { if (s.phase !== 'explore') return 'in ' + s.phase; const g = at(W.gates.filter((x) => !x.need || s.lit.has(x.need))); s.won.delete(g.id); s.quest.scene = null; const o = g.arena; __wb.tp(o.x, Math.max(o.y + 2, (g.floor || -999) + 4), o.z, c * 6.28, 0); return g.id; }
  if (kind === 'step') { const L = WB.quest.ACTS.flatMap((x) => x.stations.flatMap((y) => WB.quest.STATION(y).steps.map((z) => z.id))); if (s.phase !== 'explore') return 'no'; const id = at(L); WB.quest.skipTo(s, id); return id; }
  if (kind === 'win') { if (s.phase !== 'fight' || !s.boss) return 'no'; if (c < 0.6) WB.duel.selectSong(s, 2); if (c > 0.35) { for (let i = 0; i < 24000 && s.phase === 'fight'; i++) { s.p.inv = 1; if (i % 40 === 0) WB.duel.forceBreak(s); WB.sim.step(s, { focus: true }, 1 / 60); if (s.phase === 'fight') s.events.length = 0; } return 'played through: ' + s.phase; } if (s.boss) s.boss.hp = 0.01; return 'keeper at the end'; } if (kind === 'fall') { if (s.phase !== 'fight') return 'no'; s.p.hp = 0.01; return 'she at the end'; }
  if (kind === 'again') return at(['same', 'easy', 'practice', 'whole', 'other']) + ' ' + WB.game.restart(at(['same', 'easy', 'practice', 'whole', 'other'])); return ''; }, 1)`;
const WORDS = () => `(() => { const t = document.body.innerText, out = [], m = /undefined|\\bNaN\\b|\\[object|\\{\\d\\}/.exec(t); if (m) out.push(['words', t.slice(Math.max(0, m.index - 50), m.index + 40)]); if (${lang === 'en'}) for (const l of t.split('\\n')) if ((l.match(/[\\u4e00-\\u9fff]/g) || []).length > 7) out.push(['Chinese', l.slice(0, 80)]); return out; })()`;
async function around(st) {
  const k = pick(['pad', 'pad', 'size', 'hide', 'blur', 'full', 'tab', 'sound', 'graphics', 'calm', 'sit', 'talk', 'note', 'bell', 'lane', 'course', 'errand', 'errand', 'gate', 'gate', 'gate', 'step', 'win', 'win', 'fall', 'fall', 'again', 'again']), f = rnd().toFixed(4), g = rnd().toFixed(4), ms = int(200, 1800);
  if (k === 'pad') { const on = rnd() < 0.8, bs = [int(0, 16), pick([0, 1, 2, 3, 9, 12, 13, 14, 15])]; did(`[${st}] pad ${on ? bs + ' ' + ms : 'unplugged'}`); await E(on ? `(!__pad.on && __pad.plug(true), 1)` : `(__pad.plug(false), 1)`); if (!on) return; for (let i = 0; i < 4; i++) { await E(`(__pad.axes = [${[0, 0, 0, 0].map(() => (rnd() * 2 - 1).toFixed(2))}], __pad.b.fill(0), ${bs.map((x) => `__pad.b[${x}] = ${i % 2 ? 0 : 1}`)}, 1)`); await sleep(ms / 4); } await E('(__pad.axes = [0, 0, 0, 0], __pad.b.fill(0), 1)'); }
  else if (k === 'size') { const z = touch ? pick([[390, 844], [844, 390], [360, 640], [768, 1024]]) : pick([[1440, 810], [1280, 720], [900, 900], [1920, 700], [640, 480]]); did(`[${st}] window ${z}`); await size(...z); }
  else if (k === 'hide' || k === 'blur') { did(`[${st}] ${k} ${ms}`); await E(`(__hide(true, ${k === 'blur'}), 1)`); await sleep(ms); await E(`(__hide(false, ${k === 'blur'}), 1)`); }
  else if (k === 'full') { did(`[${st}] store full`); await E(`(window.__full = !window.__full, 1)`); }
  else if (k === 'tab') { did(`[${st}] another tab writes`); await E(`(() => { const K = 'windbell.save.v1', t = localStorage.getItem(K); if (!t) return; try { const o = JSON.parse(t); if (o) { o.tab = 'another'; o.stamp = Date.now(); localStorage.setItem(K, JSON.stringify(o)); } } catch (e) { return; } dispatchEvent(new StorageEvent('storage', { key: K })); })()`); }
  else if (k === 'sound') { did(`[${st}] the sound sleeps ${ms}`); await E(`(__ac.forEach((c) => c.suspend().catch(() => {})), 1)`); await sleep(ms); await E(`(__ac.forEach((c) => c.resume().catch(() => {})), 1)`); }
  else if (k === 'graphics') { if (rnd() < 0.5) return; did(`[${st}] graphics lost ${ms}`); await E(`(() => { const g = __gl.find((x) => !x.isContextLost()); window.__lost = g && g.getExtension('WEBGL_lose_context'); if (__lost) __lost.loseContext(); })()`); await sleep(ms); await E('(window.__lost && __lost.restoreContext(), 1)'); await sleep(1500); if (await E('__gl.length > 0 && __gl.every((x) => x.isContextLost())')) await fault('graphics', 'the context did not come back'); }
  else if (k === 'calm') { did(`[${st}] less motion`); await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: rnd() < 0.6 ? 'reduce' : 'no-preference' }] }); }
  else if (k === 'sit') { did(`[${st}] sits`); await b.keyDown('KeyC'); await sleep(1600); await b.keyUp('KeyC'); }
  else { did(`[${st}] ${k}: ` + await E(`(${DO}, __mkdo('${k}', ${f}, ${g}))`)); if (k === 'talk' || k === 'note') { await b.keyDown('ShiftLeft'); await sleep(1500); await b.keyUp('ShiftLeft'); } }
}
const FLY = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftLeft'], TAP = ['KeyZ', 'KeyZ', 'KeyZ', 'KeyX', 'KeyE', 'KeyT', 'KeyR', 'KeyQ', 'KeyF', 'KeyV', 'KeyH', 'Enter', 'Tab', 'Digit1', 'Digit2', 'Digit3'], OPEN = ['KeyM', 'KeyJ', 'KeyP', 'Escape'];
const t0 = Date.now(), left = () => t0 + SECS * 1000 - Date.now();
try {
  await open(); await sleep(2500);
  while (left() > 0) {
    const s = await E(LOOK); if (!s) { await fault('page', 'no game in the page'); await open(); continue; }
    states.set(s.state + '/' + s.phase, (states.get(s.state + '/' + s.phase) || 0) + 1);
    for (const x of s.bad) await fault('number', x); if (s.wide > 1) await fault('width', `the page is ${s.wide} px wider than the window in ${s.state}`);
    for (; errs < b.errors.length; errs++) await fault('error', b.errors[errs]);
    if (s.n === lastN) { if (Date.now() - lastNt > 9000) { await fault('frames', 'no frame for 9 s in ' + s.state); await open(); continue; } } else { lastN = s.n; lastNt = Date.now(); }
    if (s.state === 'playing' || s.bs.length || s.state !== bare) { bare = s.bs.length ? '' : s.state; bareFrom = Date.now(); bareN = 0; } else if (++bareN > 5 && Date.now() - bareFrom > 12000) { await fault('empty', `nothing to press for 12 s in ${s.state}/${s.phase}`); did('reload'); await open(); bare = ''; continue; } // [bugs] a card that never came
    const key = s.state + '|' + s.open; if (s.state === 'playing' || key !== held) { held = key; heldFrom = Date.now(); heldActs = 0; } else if (++heldActs > 45 && Date.now() - heldFrom > 40000) { await fault('held', `45 actions did not lead out of ${key}`); did('reload'); await open(); held = ''; continue; }
    if (first === null) first = await E(LIVE); now = await E(LIVE); if (acts % 3 === 0) for (const [kind, w] of await E(WORDS())) await fault(kind, w); // [bugs]
    if (MIX && Date.now() - openAt > SECS * 1000 / 5.5) { await open(); held = ''; continue; }
    if (WILD && rnd() < (s.state === 'playing' ? 0.3 : 0.1)) { await around(s.state); continue; }
    const r = rnd();
    if (s.bad.length) { did('reload'); await open(); continue; }
    if (s.state === 'playing') {
      if (r < 0.40 && !touch) { const ks = [pick(FLY), rnd() < 0.7 ? 'KeyW' : pick(FLY)], ms = int(150, 1400); did(ks.join('+') + ' ' + ms); for (const k of ks) await b.keyDown(k); if (rnd() < 0.5) { await sleep(ms / 2); await b.key(pick(TAP)); } await sleep(ms); for (const k of ks) await b.keyUp(k); }
      else if (r < 0.62 && !touch) { const k = pick(TAP), n = int(1, 4); did(k + ' ×' + n); for (let i = 0; i < n; i++) { await b.key(k, int(20, 90)); await sleep(int(20, 260)); } }
      else if (r < 0.70 || (touch && r < 0.45)) { const x = int(20, W - 20), y = int(20, H - 20), X = Math.max(4, Math.min(W - 4, x + int(-300, 300))), Y = Math.max(4, Math.min(H - 4, y + int(-200, 200))); did(`drag ${x},${y}→${X},${Y}`); await drag(x, y, X, Y); }
      else if (r < 0.80 && s.bs.length) { const q = pick(s.bs); did('press ' + q[2]); await tap(q[0], q[1], int(20, touch ? 700 : 90)); }
      else if (r < 0.88) { const k = pick(OPEN); did(k); await b.key(k); await sleep(int(60, 700)); }
      else if (r < 0.94) { const p = pick(PLACES); did('put at ' + p); await E(`(__wb.tp(${p}, ${(rnd() * 6.28).toFixed(2)}, 0), 1)`); }
      else if (r < 0.985) { const k = pick(KEEP), j = int(0, 2); did(`duel ${k} ${j}`); await E(`(__wb.duel('${k}', ${j}, { at: ${int(0, 30)} }), 1)`); }
      else { did('reload'); await open(); }
    } else if (r < 0.62 && s.bs.length) { const go = s.state === 'menu' && rnd() < 0.45 ? s.bs.filter((x) => /^#(start|continue|easy)/.test(x[2])) : [], q = pick(go.length ? go : s.bs); did(`[${s.state}] press ${q[2]}`); /* [bugs] off the title sooner: there is more to break in the air */ await tap(q[0], q[1]); await sleep(int(40, 700)); }
    else if (r < 0.76) { did(`[${s.state}] Escape`); await b.key('Escape'); await sleep(int(40, 500)); }
    else if (r < 0.90) { const k = pick(['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab', 'Space', 'KeyM', 'KeyJ', 'KeyP', 'KeyR', 'KeyZ']); did(`[${s.state}] ${k}`); await b.key(k); await sleep(int(30, 300)); }
    else if (r < 0.97) { const x = int(10, W - 10), y = int(10, H - 10); did(`[${s.state}] tap ${x},${y}`); await tap(x, y); }
    else { const x = int(40, W - 40), y = int(40, H - 40); did(`[${s.state}] drag ${x},${y}`); await drag(x, y, Math.max(4, Math.min(W - 4, x + int(-260, 260))), Math.max(4, Math.min(H - 4, y + int(-260, 260)))); }
  }
  for (; errs < b.errors.length; errs++) await fault('error', b.errors[errs]);
} catch (e) { console.log('STOPPED', e.message, '\n   after: ' + trail.join(' > ')); faults.set('stopped', { n: 1 }); await b.screenshot(path.join(out, `stopped-${SEED}.png`)).catch(() => {}); }
console.log(`seed ${SEED}: ${acts} actions in ${Math.round((Date.now() - t0) / 1000)} s · ${[...states].sort((x, y) => y[1] - x[1]).map(([k, n]) => k + ' ' + n).join(' · ')} · faults ${faults.size}${[...faults].map(([k, f]) => f.n > 1 ? `\n   ${f.n}× ${k}` : '').join('')}`);
if (now) grew(); console.log(grown.join('\n'));
await b.close(); process.exit(faults.size ? 1 : 0);
