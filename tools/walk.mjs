// The whole journey in a real page, photographed on the way: node tools/walk.mjs [--out .tmp/shots/walk] [--until fair.tree] [--every 25]
//   [--fast 24] [--q high] [--lang en] [--page index.html] [--duel 9] [--minutes 12] [--clumsy] [--smooth 60 [--at x,y,z,yaw,pitch] [--prof]] (frame times of real play instead; --prof: what ran in the slow ones)
// The bot of tests/journey.test.cjs follows the slip in the corner from the first word to the lantern tree. Between pictures the world runs
// `fast` steps to a frame; before a picture it runs at its own pace for a second, so camera, pages and ribbons are where a player sees them.
// A picture is taken: every `every` seconds of flight · when a bell rings · when somebody speaks · twice in a duel · at every result, act and
// ending. Prints one line per picture (game time, slip, what happened) and the page's errors. Silent; nothing of it touches the kept save.
import fs from 'node:fs'; import path from 'node:path';
import { launch, pageUrl, sleep, ROOT } from './cdp.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const out = path.resolve(ROOT, arg('out', '.tmp/shots/walk')), EVERY = +arg('every', 25), FAST = +arg('fast', 24), DUEL = +arg('duel', 9), LIMIT = +arg('minutes', 12) * 60000, UNTIL = arg('until', 'fair.tree');
fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) if (/^\d{3}-.*\.png$/.test(f)) fs.unlinkSync(path.join(out, f));
// the pilot is the test's own (from `function pilot` to the next top-level comment)
const src = fs.readFileSync(path.join(ROOT, 'tests/journey.test.cjs'), 'utf8'), a = src.search(/function pilot\(/), z = src.indexOf('\n/**', a), PILOT = src.slice(a, z), BAD = process.argv.includes('--clumsy');   // --clumsy: she flies like somebody who holds the keys for the first time
if (a < 0) throw new Error('no pilot in tests/journey.test.cjs');
const DRIVER = `(() => {
  const S = WB.sim, W = WB.world, Q = WB.quest, dt = 1 / 60, { clamp } = WB.math, hyp = Math.hypot, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  ${PILOT}
  const w = window.__walk = { fast: 1, t: 0, stop: false, log: [], wish: null, from: '' };
  function* go() {
    let s = __wb.sim(), drive = pilot(s, ${BAD}), me = s; const o = {};
    for (;;) {
      s = __wb.sim(); if (s !== me) { me = s; drive = pilot(s, ${BAD}); }
      const q = s.quest;
      if (s.phase === 'fight') { const b = s.beat, n = b && b.on ? Math.floor(b.t / b.len) : 0, hit = n !== w.b; w.b = n; s.p.inv = Math.max(s.p.inv, 1); yield { focus: (n & 7) < 4, shoot: hit, right: Math.sin(w.t * 1.3), up: 0.6 * Math.sin(w.t * 0.9) }; continue; }
      if (s.phase !== 'explore') { yield {}; continue; }
      if (q && q.scene && q.scene.t > 2.4) Q.next(s);
      const r = q ? Q.target(s, o) : null; if (!r) { yield {}; continue; }
      const P = s.p.pos, d = hyp(r.x - P.x, r.y - P.y, r.z - P.z), cur = Q.current(s);
      if (r.kind === 'npc' && d < 15) { const n = W.get('npc', r.id), away = wrap(Math.atan2(n.pos.x - P.x, n.pos.z - P.z) - s.p.yaw);
        if (Math.abs(away) < 1.2) { let t = 0; while (t < 40) { yield { focus: true }; t += dt; if (q.scene && q.scene.t > 1.6 && !w.hold) Q.next(s); if (t > 1 && !q.scene) break; if (!s.talk && t > 3) break; } for (let i = 0; i < 20; i++) yield { forward: -1, up: 1 }; continue; } }
      if (cur && cur.id === 'fair.tree' && d < 9) { yield {}; continue; }
      yield drive(r);
    }
  }
  const G = go(), B = { forward: 0, right: 0, up: 0, look: 0, lookUp: 0, mouseX: 0, mouseY: 0, manualLook: false, focus: false, shoot: false, dash: false, bomb: false, strikeMs: -1, strikeT: undefined };
  const next = () => { w.t += dt; return Object.assign({}, B, G.next().value); };
  WB.input.read = next;                                    // the page's own loop asks the bot
  const more = () => { requestAnimationFrame(more); if (w.stop || w.fast <= 1 || __wb.state() !== 'playing') return; const s = __wb.sim(); let e = 0;
    for (let i = 0; i < w.fast; i++) { if (w.stop || (s.phase !== 'explore' && !w.duel)) break; if (s.phase === 'win') break; if (w.duel) s.p.inv = 2; S.step(s, w.duel ? Object.assign({}, B, { focus: true }) : next(), dt); for (; e < s.events.length; e++) note(s.events[e]); if (w.wish) break; } };
  const note = (e) => { if (/^(bell|quest|npc|gate|song|fold|win|errand|ending|friend|lane\\.enter)/.test(e)) { w.log.push(e); if (w.log.length > 40) w.log.shift(); } const m = /^bell:/.test(e) ? 'bell' : /^quest\\.act:/.test(e) ? 'act' : /^quest\\.act\\.end:/.test(e) ? 'act-end' : ''; if (m) { w.wish = m + ' ' + e.slice(e.indexOf(':') + 1); w.fast = 1; } };
  requestAnimationFrame(more);
  w.now = () => { const s = __wb.sim(), q = s.quest, c = q && Q.current(s), P = s.p.pos; return { state: __wb.state(), phase: s.phase, t: w.t, at: [P.x | 0, P.y | 0, P.z | 0], step: c ? c.id : '-', scene: !!(q && q.scene), talk: !!s.talk, wish: w.wish, bells: s.visited.size, won: s.won.size, song: s.duel ? s.duel.song : -1, done: !!(q && q.flags.has(${JSON.stringify(UNTIL)})) && !q.scene, result: !!(WB.result && WB.result.isOpen && WB.result.isOpen()), ending: !!(WB.ending && WB.ending.isOpen && WB.ending.isOpen()), heap: performance.memory ? performance.memory.usedJSHeapSize / 1e6 | 0 : 0 }; };
  return true; })()`;
const b = await launch({ width: 1280, height: 720 }), t0 = Date.now(), mmss = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); let n = 0;
const E = (s) => b.evaluate(s), now = () => E('__walk.now()'), fast = (k) => E(`(__walk.fast = ${k}, 1)`);
const snap = async (tag) => { const s = await now(), f = String(n++).padStart(3, '0') + '-' + tag.replace(/[^\w.-]+/g, '_').slice(0, 40) + '.png'; await b.screenshot(path.join(out, f)); console.log(f.padEnd(46), mmss(s.t), s.step, s.phase, s.at.join(','), `bells ${s.bells} won ${s.won} · ${s.heap} MB`); };
try {
  await b.goto(pageUrl(arg('page', 'index.html'), 'shot=1&q=' + arg('q', 'high') + (arg('lang', '') ? '&lang=' + arg('lang', '') : '')));
  await b.waitFor('window.__wb&&__wb.ready&&__wb.ready.then(()=>true)', { timeout: 90000 });
  await E('__wb.hud(true)'); await E(DRIVER); await sleep(1500); await snap('start');
  const SM = +arg('smooth', 0);                            // --smooth 60: no pictures; the bot plays at the world's own pace for so many seconds and the frame times are printed
  if (SM) {
    if (arg('at', '')) { await E(`(__wb.tp(${arg('at', '')}), 1)`); await sleep(2500); }
    await E(`(()=>{const m=window.__meter={d:[],bad:[]};let p=0;const f=(t)=>{if(m.stop)return;requestAnimationFrame(f);if(p){const d=t-p;m.d.push(d);if(d>60){const n=__walk.now();(m.long=m.long||[]).push([d,performance.now(),n.at.join(',')+' '+n.phase+' '+n.t.toFixed(1)]);}if(d>30){const n=__walk.now();m.bad.push([d|0,n.at.join(','),n.phase,n.t.toFixed(1)].join(' '));}}p=t;};requestAnimationFrame(f);return 1})()`);
    const PROF = process.argv.includes('--prof'); let pg0 = 0; if (PROF) { await b.send('Profiler.enable'); await b.send('Profiler.setSamplingInterval', { interval: 400 }); pg0 = await E('performance.now()'); await b.send('Profiler.start'); }
    await sleep(SM * 1000); const prof = PROF ? (await b.send('Profiler.stop')).profile : null, slow = PROF ? (await E('__meter.long||[]')) : [];
    if (prof) {                                             // what ran in the slow frames: the functions with the most samples in each
      const node = new Map(prof.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of prof.nodes) for (const c of n.children || []) up.set(c, n.id);
      const nm = (n) => { const c = n.callFrame; return (c.functionName || '(anon)') + (c.url ? '@' + c.url.split('/').pop() + ':' + (c.lineNumber + 1) : ''); };
      const at = []; let T = 0; for (let i = 0; i < prof.samples.length; i++) { T += prof.timeDeltas[i]; at.push(T / 1000 + pg0); }
      for (const [d, t, where] of slow.sort((x, y) => y[0] - x[0]).slice(0, 8)) {
        const self = new Map(), tot = new Map(); let n = 0;
        for (let i = 0; i < at.length; i++) if (at[i] > t - d - 4 && at[i] < t + 4) { n++; let id = prof.samples[i]; self.set(nm(node.get(id)), (self.get(nm(node.get(id))) || 0) + 1); const seen = new Set(); while (id) { const k = nm(node.get(id)); if (!seen.has(k)) { seen.add(k); tot.set(k, (tot.get(k) || 0) + 1); } id = up.get(id); } }
        const top = (m, k) => [...m].sort((x, y) => y[1] - x[1]).slice(0, k).map(([f, c]) => f + ' ' + (100 * c / n | 0) + '%').join(' · ');
        console.log(`${d | 0} ms at ${where}\n   self  ${top(self, 6)}\n   under ${top(tot, 14)}`);
      }
    }
    const r = await E('(()=>{const m=__meter;m.stop=1;m.long=m.long||[];const d=m.d.slice().sort((a,b)=>a-b),q=(k)=>+d[Math.min(d.length-1,Math.floor(k*d.length))].toFixed(1);return{frames:d.length,mean:+(m.d.reduce((a,b)=>a+b,0)/d.length).toFixed(2),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over30:m.bad.length,bad:m.bad.slice(0,24)}})()');
    console.log(JSON.stringify(r, null, 1)); console.log('errors', JSON.stringify(b.errors.slice(0, 8))); await b.close(); process.exit(0);
  }
  let last = 0, step = '', talked = '', quiet = 0;
  while (Date.now() - t0 < LIMIT) {
    const s = await now(); if (s.done) break;
    if (s.result) { await sleep(1600); await snap('result'); await E(`(document.querySelector('#res-world') || document.querySelector('#result button') || { click() {} }).click()`); await sleep(1500); continue; }
    if (s.state !== 'playing') { await sleep(700); const u = await now(); if (u.state !== 'playing' && !u.result) { await snap('state-' + u.state); await b.key('Escape'); await sleep(500); if (++quiet > 6) { console.log('held in', u.state); break; } } continue; } quiet = 0;
    if (s.phase === 'fight') { await fast(1); for (let i = 0; i < 2; i++) { await sleep(DUEL * 500); await snap('duel-' + (i + 1)); }
      await E('(__walk.duel = true, __walk.fast = 400, 1)'); let songs = 0; for (let i = 0; i < 600; i++) { const u = await now(); if (u.phase !== 'fight') break; if (u.song > songs) { songs = u.song; await E('(__walk.duel = false, __walk.fast = 1, 1)'); await sleep(DUEL * 500); await snap('duel-song' + (songs + 1)); await E('(__walk.duel = true, __walk.fast = 400, 1)'); } await sleep(150); }
      await E('(__walk.duel = false, __walk.fast = 1, 1)'); await sleep(900); await snap('win'); for (let i = 0; i < 20; i++) { const u = await now(); if (u.result || u.phase === 'explore') break; await sleep(400); } last = s.t; continue; }
    if (s.wish) { await sleep(700); await snap(s.wish); await sleep(900); await snap(s.wish + '-after'); await E('(__walk.wish = null, 1)'); await fast(FAST); last = (await now()).t; continue; }
    if (s.scene && talked !== s.step + s.won) { talked = s.step + s.won; await E('(__walk.hold = true, __walk.fast = 1, 1)'); await sleep(1300); await snap('talk-' + s.step); await E('(__walk.hold = false, 1)'); await fast(FAST); continue; }
    if (s.t - last > EVERY || (s.step !== step && s.t - last > 5)) { step = s.step; await fast(1); await sleep(1300); await snap('fly-' + s.step); last = (await now()).t; await fast(FAST); continue; }
    await fast(FAST); await sleep(120);
  }
  const s = await now(); await fast(1); await sleep(1500); await snap('end'); console.log(s.done ? 'ARRIVED' : 'STOPPED', 'at', s.step, 'after', mmss(s.t), 'of play and', ((Date.now() - t0) / 1000).toFixed(0), 's; bells', s.bells, 'won', s.won); console.log('errors', JSON.stringify(b.errors.slice(0, 8), null, 1));
} catch (e) { console.log('FAIL', e.message, JSON.stringify(b.errors.slice(0, 8), null, 1)); await snap('fail').catch(() => {}); }
await b.close(); process.exit(0);
