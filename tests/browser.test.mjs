// End-to-end browser test on tools/cdp.mjs (private, muted, headless Chrome; no Playwright).
//   node tests/browser.test.mjs            → index.html
//   node tests/browser.test.mjs --bundle   → rebuilds and tests Windbell_Play.html
//   node tests/browser.test.mjs --page some.html
// Screenshots: .tmp/shots/test/<page>-*.png. Exit 1 on any failed step or page error.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { launch, pageUrl, sleep, ROOT, TMP } from '../tools/cdp.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
let page = opt('page', 'index.html');
if (args.includes('--bundle')) {
  const r = spawnSync('python3', [path.join(ROOT, 'tools/bundle.py')], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stdout, r.stderr); process.exit(1); }
  page = 'Windbell_Play.html';
}
const tag = path.basename(page, '.html');
const shots = path.join(TMP, 'shots/test');
const shotFile = (n) => path.join(shots, `${tag}-${n}.png`);
let step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);

async function center(b, sel) {
  const q = `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`;
  let r = await b.evaluate(q);
  for (let i = 0; i < 24 && r; i++) { await sleep(40); await b.evaluate('new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(1))))'); const r2 = await b.evaluate(q); if (r2 && Math.abs(r2[0] - r[0]) < 0.5 && Math.abs(r2[1] - r[1]) < 0.5) break; r = r2; } // [ui] cards unroll (220 ms): wait until it holds still
  assert.ok(r, `${sel} is visible`);
  return r;
}
async function click(b, sel) {
  const [x, y] = await center(b, sel);
  await b.mouse('mouseMoved', x, y, { buttons: 0 }); await b.mouse('mousePressed', x, y); await sleep(30); await b.mouse('mouseReleased', x, y, { buttons: 0 });
}
async function tap(b, sel, hold = 60) {
  const [x, y] = await center(b, sel);
  await b.touch('touchStart', [{ x, y, id: 1 }]); await sleep(hold); await b.touch('touchEnd', []);
}
/** [orch] 8: no page is turning over the picture (WB.ui.turn, the blank first page). */
const STILL = `!document.getElementById('pageturn') && !document.getElementById('boot')`;
/** … and the title's leaf has unfolded. */
const OPENED = `${STILL} && !document.getAnimations().some((a) => a.animationName === 'leafopen' && a.playState === 'running')`;
const visible = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && !!e.offsetParent; })()`;
const ready = 'window.__wb && __wb.ready && __wb.ready.then(() => true)';
/** [guide] 8q: a new journey speaks first (three slips). Turn them as somebody does who has read them; then the lessons come. */
async function turned(b) {
  await b.waitFor(visible('#qscene'), { timeout: 15000 });
  for (let i = 0; i < 8 && await b.evaluate(visible('#qscene')); i++) { await b.key('Enter'); await sleep(220); }
  await b.waitFor(`!(${visible('#qscene')})`, { timeout: 5000 });
}

async function desktop() {
  const b = await launch({ width: 1280, height: 720 });
  try {
    await b.goto(pageUrl(page));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    const title = await b.evaluate(`document.querySelector('#menu h1').innerText.replace(/\\s/g, '')`);
    assert.equal(title, '风铃结界'); assert.ok(await b.evaluate(visible('#menu')));
    assert.ok(await b.evaluate(visible('#start')) && await b.evaluate(visible('#easy')) && await b.evaluate(visible('#settingsbtn')));
    assert.equal(await b.evaluate(visible('#continue')), false, 'no save yet → no 继续旅程');
    await b.screenshot(shotFile('title')); ok('title visible, 起飞 / 轻松模式 / 设置, no 继续旅程');
    { // [orch] 8t: what one module asks of another is there in the running page (a call to nothing stops the frame it happens in)
      const list = JSON.parse(spawnSync(process.execPath, [path.join(ROOT, 'tests/names.test.cjs'), '--members'], { encoding: 'utf8', maxBuffer: 1 << 24 }).stdout);
      const SWITCHES = ['library.onjob', 'photo.noDownload', 'fxAir.weatherOff', 'fxWays.off', 'fx.skipAir']; // set by tests only
      const miss = await b.evaluate(`(${JSON.stringify(list)}).filter(([k]) => { const [a, c] = k.split('.'); return !WB[a] || WB[a][c] === undefined; }).map(([k, at]) => k + ' (' + at + ')')`);
      assert.deepEqual(miss.filter((m) => !SWITCHES.includes(m.split(' ')[0])), [], 'nothing asked for in vain'); ok(`${list.length} members of WB asked for in src/, all there`);
    }

    await click(b, '#easy'); // [ui] 轻松模式 is a seal stamped or not; 起飞 starts in that mode
    assert.equal(await b.evaluate(`document.querySelector('#easy').getAttribute('aria-pressed')`), 'true');
    await click(b, '#start');
    await b.waitFor(`__wb.state() === 'playing' && ${visible('#hud')} && ${STILL}`); // [orch] 8: the page has turned
    await b.waitFor(`/7 \\/ 7/.test(document.querySelector('#hp').getAttribute('aria-label') || '')`);
    assert.equal(await b.evaluate(`document.querySelectorAll('#hp i.bell:not(.broken):not([hidden])').length`), 7);
    ok('轻松模式 (stamped) → 起飞 → HUD shows a string of 7 bells');

    // [ui] teaching: the first slip shows the move keys, leaves when she has moved (not on a timer), and is remembered
    await turned(b); // [guide] the opening's three lines come before the first lesson now
    await b.waitFor(`!!document.querySelector('#teach [data-teach="move"]') && ${visible('#teach')}`, { timeout: 5000 });
    assert.ok(await b.evaluate(`document.querySelectorAll('#teach [data-teach="move"] kbd.cap').length >= 4`), 'key caps on the slip');
    await sleep(1200);
    assert.ok(await b.evaluate(`!!document.querySelector('#teach [data-teach="move"]')`), 'stays until done');
    await b.keyDown('KeyW'); await sleep(300); await b.keyUp('KeyW');
    await b.waitFor(`!document.querySelector('#teach [data-teach="move"]')`, { timeout: 3000 });
    assert.ok(await b.evaluate(`JSON.parse(localStorage.getItem('windbell.settings.v1')).taught.includes('move')`), 'remembered in the settings');
    ok('teaching slip: W A S D caps shown, stays until she moves, leaves on W, remembered');

    const y0 = await b.evaluate('__wb.sim().p.pos.y');
    await b.keyDown('Space'); await sleep(900); await b.keyUp('Space');
    const y1 = await b.evaluate('__wb.sim().p.pos.y');
    assert.ok(y1 > y0 + 4, `altitude rose ${y0.toFixed(1)} → ${y1.toFixed(1)}`);
    await b.waitFor(`Number(document.querySelector('#alt').textContent) > ${Math.round(y0) + 2}`);
    ok(`Space raises altitude (${y0.toFixed(1)} → ${y1.toFixed(1)} m)`);

    await b.keyDown('KeyM'); await b.keyUp('KeyM');
    await b.waitFor(visible('#bigmap')); await b.evaluate('__wb.frames(3)');
    await b.screenshot(shotFile('map'));
    assert.equal(await b.evaluate('__wb.state()'), 'playing', 'map does not pause');
    await b.key('KeyM'); await b.waitFor(`!${visible('#bigmap')}`);
    ok('M opens and closes the full map without pausing');

    await b.evaluate(`(() => { const g = WB.world.gates[0].arena; __wb.sim().lit.add('lesson.beat'); return __wb.tp(g.x, g.y + 30, g.z - 25, 0, 0); })()`); // [guide] her very first duel opens with call and answer (tests/score.test.cjs); here the duel itself is checked
    await b.waitFor(`__wb.sim().phase === 'fight' && ${visible('#bossbar')}`, { timeout: 10000 });
    ok('teleport next to the gate → boss bar appears');

    const hp0 = await b.evaluate('__wb.sim().boss.hp');
    await b.keyDown('KeyZ'); await sleep(4600); // [play] the opening grace (3.1 s) passes first
    await b.screenshot(shotFile('fight'));
    await b.keyUp('KeyZ');
    const hp1 = await b.evaluate('__wb.sim().boss ? __wb.sim().boss.hp : 0');
    assert.ok(hp1 < hp0, `boss hp ${hp0} → ${hp1}`);
    await b.waitFor(`Number(document.querySelector('#bossbar .track').getAttribute('aria-valuenow')) < 100`);
    ok(`holding Z lowers boss health (${hp0} → ${hp1.toFixed(0)})`);
    // [combat] song HUD: name, time bar, grade marks
    assert.match(await b.evaluate(`document.querySelector('#spell').textContent`), /初更/);
    assert.equal(await b.evaluate(`document.querySelectorAll('#bossbar .grades i').length`), 3);
    assert.ok(await b.evaluate(`Number(document.querySelector('#bossbar .songtime').getAttribute('aria-valuenow')) < 100`));
    ok('song bar: 初更 name, time bar running, three grade marks');

    await b.key('Escape');
    await b.waitFor(`__wb.state() === 'paused' && ${visible('#result')}`);
    assert.equal(await b.evaluate(`document.querySelector('#result-title').textContent`), '歇一会儿');
    await b.screenshot(shotFile('pause'));
    const c0 = await b.evaluate('__wb.sim().clock'); await sleep(300);
    assert.equal(await b.evaluate('__wb.sim().clock'), c0, 'sim does not run while paused');
    await click(b, '#resume');
    await b.waitFor(`__wb.state() === 'playing' && ${visible('#bossbar')}`);
    ok('Esc pauses (clock stops), 继续飞行 resumes the fight');

    // [combat] hp 0 → fall: carried to a bell (or the start), short notice, no result card
    await b.evaluate(`(() => { const s = __wb.sim(); s.p.hp = 1; s.p.inv = 0; s.duel.state = 'play'; WB.duel.spawn(s, 'lantern', s.p.pos, 0, 0, 1, 0.1, {}); })()`);
    await b.waitFor(`__wb.sim().phase === 'explore'`, { timeout: 5000 });
    await b.evaluate('__wb.frames(6)');
    assert.equal(await b.evaluate('__wb.state()'), 'playing', 'no lose screen');
    assert.ok(!(await b.evaluate(visible('#result'))), 'no result card');
    assert.match(await b.evaluate(`document.querySelector('#notice').textContent`), /风接住了你/); // [first15] 8s: the line was reworded (note.fall)
    ok('hp 0 → fall: back at a bell, notice shown, no result card');

    // [orch] 6d seam: a duel WON in the world ends on the result scroll (WB.result) — not on the old card whose 再来一次 began a new game
    const won = await b.evaluate(`(() => { const r = __wb.duel('xianyue', 2, { at: 2 }); if (!r) return 'no duel'; const s = __wb.sim(); let n = 0;
      while (s.phase === 'fight' && n++ < 12000) { s.events.length = 0; s.p.inv = 2; WB.sim.step(s, { focus: true }, 1 / 60); }
      return s.phase + ' after ' + n + ' steps, record ' + !!s.record; })()`);
    assert.match(won, /^win after \d+ steps, record true$/, 'fast-forward to the end of her piece: ' + won);
    await b.waitFor(`!!(WB.result && WB.result.isOpen())`, { timeout: 9000 });
    assert.equal(await b.evaluate('__wb.state()'), 'done', 'the world waits behind the scroll');
    assert.ok(!(await b.evaluate(visible('#result'))), 'the old card stays away');
    assert.equal(await b.evaluate(`document.querySelectorAll('#songresult .atl-rs').length`), 3, 'three seal places');
    assert.ok(await b.evaluate(`['again', 'another', 'world'].every((k) => !!document.querySelector('#res-' + k))`), 'choices: 再来一次 · 换一首 · 回到群岛'); // [door] 8q: 再来一次 here plays HER SONG again (WB.game.restart), it does not begin a new game as the old card did (checked below: nothing is reset)
    await sleep(2300); await b.screenshot(shotFile('worldwin'));
    assert.equal(await b.evaluate(`document.querySelectorAll('#songresult .atl-rs.stamped').length`), 3, 'the three seals are stamped');
    const bellsBefore = await b.evaluate('__wb.sim().visited.size');
    await click(b, '#res-world');
    await b.waitFor(`__wb.state() === 'playing' && !WB.result.isOpen()`);
    assert.ok(await b.evaluate(`__wb.sim().won.has(WB.world.gates.find((g) => g.boss === 'xianyue').id)`), 'the gate is won');
    assert.equal(await b.evaluate('__wb.sim().visited.size'), bellsBefore, 'the journey goes on (no new game)');
    ok('a duel won in the world → result scroll with three stamped seals; 回到群岛 flies on, nothing is reset');

    await turned(b); // [door] 8q: what the first won gate means is told on the slip first (one voice at a time: while it is told nobody else speaks)
    // [play] 凝: hold Shift next to a person → a speech bubble over her head (no dialogue box, the game keeps running)
    await b.evaluate(`(() => { const W = WB.world; if (!W.get('npc', 'bt.npc')) W.addNpc({ id: 'bt.npc', who: 'liezi', region: 'home', pos: { x: 640, y: 150, z: -600 }, pose: 'float', lesson: 'loop' }); __wb.tp(640, 151.5, -611, 0, 0); return 1; })()`);
    await b.keyDown('ShiftLeft'); await sleep(900); await b.keyUp('ShiftLeft'); await turned(b); await sleep(300); // [door] 8q: 列子 asks a favour first, on the slip; the next time she is looked at she talks as before
    await b.keyDown('ShiftLeft'); await sleep(1500);
    await b.waitFor(`${visible('#talk')} && /列子/.test(document.querySelector('#talk small').textContent) && document.querySelector('#talk span').textContent.length > 4`, { timeout: 5000 });
    const talk = await b.evaluate(`JSON.stringify({ t: __wb.sim().talk, state: __wb.state(), clock: __wb.sim().clock, line: document.querySelector('#talk span').textContent })`);
    await b.screenshot(shotFile('talk'));
    await b.keyUp('ShiftLeft');
    assert.equal(JSON.parse(talk).state, 'playing', 'talk never pauses');
    assert.ok(!(await b.evaluate(visible('#result'))), 'no dialogue card');
    ok('holding Shift next to 列子 → bubble "' + JSON.parse(talk).line.slice(0, 12) + '…" over her head, game running');
    // [play] 掠: a row lamp lights when flown past (real W key, at wind speed)
    await b.evaluate(`(() => { const W = WB.world; if (!W.get('row', 'bt.row')) W.addRow({ id: 'bt.row', region: 'home', pts: [0, 1, 2].map((i) => ({ x: 700, y: 150, z: -560 + i * 12 })) }); __wb.tp(702, 150, -600, 0, 0); const p = __wb.sim().p; p.wind = 1; p.windOn = true; p.vel = { x: 0, y: 0, z: 44 }; return 1; })()`);
    await b.keyDown('KeyW'); await sleep(1600); await b.keyUp('KeyW');
    await b.waitFor(`__wb.sim().lit.has('bt.row.0') && __wb.sim().lit.has('bt.row.2') && __wb.sim().lit.has('bt.row')`, { timeout: 4000 });
    ok('flying past a row lights its lamps (bt.row.0..2) and completes the row');

    await b.evaluate(`__wb.start('easy')`);
    await b.evaluate(`(() => { const p = WB.world.bells[0].pos; return __wb.tp(p.x, p.y, p.z - 3, 0, 0); })()`);
    await b.waitFor(`__wb.sim().visited.has(WB.world.bells[0].id)`, { timeout: 5000 });
    const bell = await b.evaluate('WB.world.bells[0].id');
    await b.waitFor(`(() => { try { return JSON.parse(localStorage.getItem('windbell.save.v1')).sim.bells.includes(${JSON.stringify(bell)}); } catch (e) { return false; } })()`, { timeout: 5000 });
    ok(`ring bell "${bell}" via teleport → autosaved`);

    await b.goto(pageUrl(page));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    await b.waitFor(visible('#continue'));
    await click(b, '#continue');
    await b.waitFor(`__wb.state() === 'playing' && ${STILL}`);
    assert.ok(await b.evaluate(`__wb.sim().visited.has(${JSON.stringify(bell)})`), 'bell restored');
    assert.equal(await b.evaluate('__wb.sim().mode'), 'easy');
    await b.evaluate('__wb.frames(6)');
    assert.match(await b.evaluate(`document.querySelector('#bellcounter').textContent`), /1 \/ /);
    await b.screenshot(shotFile('explore'));
    ok('reload → 继续旅程 restores the rung bell and mode');
    await b.evaluate('__wb.frames(20)');
    assert.ok(await b.evaluate(`!document.querySelector('#teach [data-teach="move"]')`), 'the move slip never comes back');
    ok('teaching: after a reload the move slip stays away');

    // [ui] photo mode: P → the world stops, one row; 存图 = a PNG of the canvas size; Esc restores camera, hour and HUD
    await b.key('KeyP');
    await b.waitFor(`document.body.classList.contains('photo') && ${visible('#photorow')} && __wb.sim().frozen === true`, { timeout: 3000 });
    const tBefore = await b.evaluate('__wb.sim().time'); // frozen: the hour she stopped at
    assert.ok(!(await b.evaluate(visible('#hud'))), 'HUD gone in photo mode');
    const pc0 = await b.evaluate('__wb.sim().clock'); await sleep(300);
    assert.equal(await b.evaluate('__wb.sim().clock'), pc0, 'world stopped');
    await b.evaluate(`(() => { const i = document.querySelector('#photorow input.wslider'); i.value = '0.9'; i.dispatchEvent(new Event('input')); })()`);
    assert.ok(Math.abs(await b.evaluate('__wb.sim().time') - 0.9) < 1e-6, 'hour slider sets the time at once');
    const cvSize = `(() => { const c = document.getElementById(__wb.game.gl() ? 'view' : 'flat'); return [c.width, c.height]; })()`, was = await b.evaluate(cvSize);   // (a busy machine may change the picture's size while the file is written: either size is right)
    const blob = await b.evaluate(`(WB.photo.noDownload = true, WB.photo.save().then((bl) => JSON.stringify({ size: bl.size, w: WB.photo.last.w, h: WB.photo.last.h, cw: document.getElementById(__wb.game.gl() ? 'view' : 'flat').width, ch: document.getElementById(__wb.game.gl() ? 'view' : 'flat').height, name: WB.photo.last.name, type: bl.type })))`).then(JSON.parse);
    assert.ok(blob.size > 20000 && ((blob.w === blob.cw && blob.h === blob.ch) || (blob.w === was[0] && blob.h === was[1])) && blob.type === 'image/png' && /^windbell-[\w-]+-\d{4}\.png$/.test(blob.name), 'saved ' + JSON.stringify(blob));
    await b.screenshot(shotFile('photo'));
    await b.key('Escape');
    await b.waitFor(`!document.body.classList.contains('photo') && ${visible('#hud')} && __wb.state() === 'playing'`, { timeout: 3000 });
    const tAfter = await b.evaluate('__wb.sim().time');
    assert.ok(Math.abs(tAfter - tBefore) < 2e-3 && await b.evaluate('__wb.sim().frozen') === false && await b.evaluate('__wb.game.held().length') === 0, 'hour, freeze and hold restored ' + tBefore + ' → ' + tAfter);
    ok(`photo mode: P stops the world, hour slider, 存图 → ${blob.name} ${blob.w}×${blob.h} (${(blob.size / 1024).toFixed(0)} KB), Esc restores`);

    // settings persist; corrupt saves are ignored
    await b.evaluate(`__wb.game.mode('paused')`);
    await click(b, '#psettings');
    await b.waitFor(visible('#settings'));
    await b.evaluate(`(() => { const c = document.querySelector('#set-invert'); c.checked = true; c.dispatchEvent(new Event('change')); })()`);
    assert.equal(await b.evaluate(`JSON.parse(localStorage.getItem('windbell.settings.v1')).invertY`), true);
    await b.key('Escape'); await b.waitFor(visible('#result'));
    await b.evaluate(`localStorage.setItem('windbell.save.v1', '{"v":1,"sim":"broken"')`);
    await b.goto(pageUrl(page));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    assert.equal(await b.evaluate(visible('#continue')), false, 'corrupt save ignored');
    ok('settings persist; corrupted save is ignored (no 继续旅程, no error)');

    // [ui] keyboard alone: title → 设置 → change a setting → back → 起飞
    const focusId = () => b.evaluate('document.activeElement && document.activeElement.id');
    await b.waitFor(`document.activeElement && document.activeElement.id === 'start'`, { timeout: 3000 });
    for (let i = 0; i < 6 && await focusId() !== 'settingsbtn'; i++) await b.key('Tab');
    assert.equal(await focusId(), 'settingsbtn');
    await b.key('Space'); await b.waitFor(visible('#settings'));
    for (let i = 0; i < 6 && await focusId() !== 'set-shake'; i++) await b.key('Tab');
    assert.equal(await focusId(), 'set-shake');
    const sh0 = await b.evaluate(`document.querySelector('#set-shake').checked`);
    await b.key('Space');
    await b.waitFor(`JSON.parse(localStorage.getItem('windbell.settings.v1')).shake === ${!sh0}`, { timeout: 2000 });
    await b.key('Escape'); await b.waitFor(`${visible('#menu')} && document.activeElement && document.activeElement.id === 'start'`, { timeout: 2000 });
    await b.key('Space');
    await b.waitFor(`__wb.state() === 'playing'`, { timeout: 4000 });
    ok('keyboard only: Tab → 设置, Tab → 镜头震动, Space toggles (saved), Esc back, Space → 起飞');

    assert.deepEqual(b.errors, [], 'page errors (desktop)');
    ok('zero page errors (desktop)');
    return await b.evaluate('({ gl: __wb.game.gl(), quality: __wb.quality() })');
  } catch (e) {
    await b.screenshot(shotFile('failure')).catch(() => {});
    if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n'));
    throw e;
  } finally { await b.close(); }
}

// [audio] the song clock, the music library (import + IndexedDB), song select → a duel on the chosen track. Silent: the
// harness Chrome runs with --mute-audio; everything here asserts on clocks and state.
const WAV120 = `(() => { const sr = 44100, n = sr * 24, d = new Float32Array(n); /* [play 7b] 24 s: under 20 s is refused (short) */
  for (let k = 0; k < 48; k++) { const s0 = Math.round(k * 0.5 * sr); for (let j = 0; j < 2200 && s0 + j < n; j++) d[s0 + j] += Math.exp(-j / 300) * Math.sin(j * 0.21) * (k % 4 ? 0.5 : 0.9); }
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return new File([buf], '测试节拍.wav', { type: 'audio/wav' }); })()`;
async function music() {
  const b = await launch({ width: 1280, height: 720 });
  const sync = async () => { // median of 5 samples: |audio clock − sim song time|
    const e = []; for (let i = 0; i < 5; i++) { e.push(await b.evaluate('Math.abs(WB.audio.time() - __wb.sim().beat.t)')); await sleep(90); }
    return e.sort((x, y) => x - y)[2];
  };
  try {
    await b.goto(pageUrl(page, 'q=low'));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    assert.equal(await b.evaluate('WB.audio.ready()'), false, 'no AudioContext before a gesture');
    await b.key('KeyQ');
    await b.waitFor('WB.audio.running()', { timeout: 5000 });
    await b.waitFor('WB.audio.time() > 0.05', { timeout: 8000 });
    const ts = []; for (let i = 0; i < 8; i++) { ts.push(await b.evaluate('WB.audio.time()')); await sleep(60); }
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] >= ts[i - 1], `audio clock monotonic: ${ts.join(' ')}`);
    assert.ok(ts[7] - ts[0] > 0.25, `audio clock advances (${(ts[7] - ts[0]).toFixed(3)} s in ${7 * 60} ms + calls)`);
    ok(`key press → AudioContext running, WB.audio.time() rises monotonically (${ts[0].toFixed(2)} → ${ts[7].toFixed(2)} s, track ${await b.evaluate('WB.audio.track() && WB.audio.track().id')})`);

    await b.evaluate(`(window.__prog = []), WB.library.add(${WAV120}, (p) => __prog.push(p)).then((m) => (window.__imp = { id: m.id, bpm: m.chart.bpm, ok: !WB.chart.validate(m.chart) }), (e) => (window.__imp = { err: e.message }))`);
    await b.waitFor('window.__imp', { timeout: 30000 });
    const imp = await b.evaluate('JSON.stringify(Object.assign({ last: __prog[__prog.length - 1], n: __prog.length }, __imp))').then(JSON.parse);
    assert.ok(!imp.err, 'import: ' + imp.err);
    assert.equal(imp.last, 1, 'progress reaches 1'); assert.ok(imp.ok, 'valid chart');
    assert.ok(Math.abs(imp.bpm - 120) < 2, `bpm ${imp.bpm} ≈ 120`);
    assert.ok(await b.evaluate(`WB.library.list().some((e) => e.id === ${JSON.stringify(imp.id)} && e.kind === 'file')`), 'listed');
    await b.goto(pageUrl(page, 'q=low'));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    await b.evaluate('WB.library.ready()');
    assert.ok(await b.evaluate(`WB.library.list().some((e) => e.id === ${JSON.stringify(imp.id)} && e.audio)`), 'still listed after a reload');
    ok(`WAV (24 s of clicks at 120 BPM) → WB.library.add: progress 0 → 1 in ${imp.n} steps, chart ${imp.bpm} BPM, listed, still listed after reload`);

    await click(b, '#selectbtn');
    await b.waitFor(`${visible('#select')} && document.querySelectorAll('#select .piece').length >= 2`, { timeout: 5000 });
    const n = await b.evaluate(`document.querySelectorAll('#select .piece').length`);
    assert.ok(await b.evaluate(`!!document.querySelector('#select .piece.k-file')`), 'the imported piece is in the list');
    await b.screenshot(shotFile('select'));
    const pickId = await b.evaluate(`(document.querySelector('#select .piece[data-id="practice-120"]') || document.querySelector('#select .piece')).dataset.id`);
    await click(b, `#select .piece[data-id="${pickId}"]`); await click(b, '#sel-start');
    await b.waitFor(`__wb.state() === 'playing' && __wb.sim().phase === 'fight'`, { timeout: 15000 });
    ok(`选曲 opens (${n} pieces incl. the import), ${pickId} → 入场 starts a duel`);
    if (await b.evaluate('!!WB.beat')) {
      assert.ok(await b.evaluate('__wb.sim().beat.on'), 'sim.beat.on');
      assert.equal(await b.evaluate('__wb.sim().beat.chart.id'), await b.evaluate('WB.audio.chart().id'), 'the sim runs the chart of the playing track');
      await sleep(3000);
      const e1 = await sync();
      assert.ok(e1 < 0.05, `|audio − sim| ${(e1 * 1000).toFixed(0)} ms after 3 s`);
      await b.key('Escape'); await b.waitFor(`__wb.state() === 'paused'`);
      const a0 = await b.evaluate('WB.audio.time()'); await sleep(400);
      assert.equal(await b.evaluate('WB.audio.time()'), a0, 'the song clock stops while paused');
      await click(b, '#resume'); await b.waitFor(`__wb.state() === 'playing'`); await sleep(1500);
      const e2 = await sync();
      assert.ok(e2 < 0.05, `|audio − sim| ${(e2 * 1000).toFixed(0)} ms after pause / resume`);
      ok(`duel clock = the music: |WB.audio.time() − sim.beat.t| ${(e1 * 1000).toFixed(0)} ms after 3 s, ${(e2 * 1000).toFixed(0)} ms after pause/resume`);
    }
    assert.deepEqual(b.errors, [], 'page errors (music)');
    ok('zero page errors (music)');
  } catch (e) {
    await b.screenshot(shotFile('music-failure')).catch(() => {});
    if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n'));
    throw e;
  } finally { await b.close(); }
}

async function mobile() {
  const b = await launch({ width: 390, height: 844, mobile: true, scale: 2 });
  try {
    await b.goto(pageUrl(page));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    const wide = `(() => { const W = innerWidth + 1, bad = []; for (const e of document.querySelectorAll('#overlay *, #hud *, #touch *, header *')) { if (!e.getClientRects().length || e.closest('#labels') || e.closest('.paper-cv, .cord, [aria-hidden=true]') || getComputedStyle(e).visibility === 'hidden') continue; /* (a tag that waits folded away beside the page is not in the picture) */ /* world labels follow the world and are clipped; a card's paper and the red thread run off the page on purpose */ const r = e.getBoundingClientRect(); if (r.width > 0 && (r.right > W || r.left < -1)) bad.push((e.id || e.className || e.tagName) + ' ' + Math.round(r.left) + '…' + Math.round(r.right)); } return JSON.stringify({ bad: bad.slice(0, 6), sw: document.scrollingElement.scrollWidth, w: innerWidth }); })()`;
    const lay = JSON.parse(await b.evaluate(wide));
    assert.ok(!lay.bad.length && lay.sw <= lay.w, 'phone title fits: ' + JSON.stringify(lay));
    await tap(b, '#start');
    await b.waitFor(`__wb.state() === 'playing' && ${visible('#touch')} && ${visible('#stick')} && ${STILL}`);
    for (const t of ['升', '降', '射', '慢', '闪', '铃']) assert.ok(await b.evaluate(`[...document.querySelectorAll('#touch button')].some((e) => e.textContent === ${JSON.stringify(t)} && e.offsetParent)`), `touch button ${t}`);
    await b.waitFor(`!document.querySelector('#qroad').getAnimations().length`, { timeout: 4000 }); // (the tag slides in from the edge: measure it where it stands)
    const lay2 = JSON.parse(await b.evaluate(wide));
    assert.ok(!lay2.bad.length, 'phone HUD fits: ' + JSON.stringify(lay2));
    ok('mobile: touch stick + 升 降 射 慢 闪 铃 visible; title and HUD no wider than 390 px');
    await tap(b, '#touch [data-tap="dash"]');
    await b.waitFor('__wb.sim().p.dash > 0 || __wb.sim().p.inv > 0', { timeout: 3000, every: 20 }); // [audio] exploring has a beat now: an on-beat dash has no cooldown (p.dash 0) but its i-frames show
    ok('mobile: 闪 button dashes');
    const z0 = await b.evaluate('__wb.sim().p.pos.z');
    const [x, y] = await center(b, '#stick');
    await b.touch('touchStart', [{ x, y, id: 2 }]);
    for (let i = 1; i <= 6; i++) { await b.touch('touchMove', [{ x, y: y - i * 9, id: 2 }]); await sleep(30); }
    await sleep(900);
    await b.screenshot(shotFile('mobile'));
    await b.touch('touchEnd', []);
    const z1 = await b.evaluate('__wb.sim().p.pos.z');
    assert.ok(z1 > z0 + 5, `stick forward moves north ${z0.toFixed(1)} → ${z1.toFixed(1)}`);
    ok(`mobile: stick pushes forward (z ${z0.toFixed(0)} → ${z1.toFixed(0)})`);
    assert.deepEqual(b.errors, [], 'page errors (mobile)');
    ok('zero page errors (mobile)');
  } catch (e) {
    await b.screenshot(shotFile('mobile-failure')).catch(() => {});
    if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n'));
    throw e;
  } finally { await b.close(); }
}

// [ui2] 7b — the first minutes, the stage door's second half, the pad through a card
async function ui2() {
  const b = await launch({ width: 1280, height: 720 });
  try {
    await b.goto(pageUrl(page, 'q=low'));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    await b.evaluate(`localStorage.removeItem('windbell.settings.v1'), localStorage.removeItem('windbell.save.v1'), 1`);
    await b.goto(pageUrl(page, 'q=low'));
    await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    await b.evaluate(`__wb.start('normal'), 1`); await turned(b); // [guide]
    // the record: which slip showed, when, what it said, when it left
    await b.evaluate(`(() => { const r = window.__teach = []; const t0 = performance.now(); let last = null;
      setInterval(() => { const c = WB.teach.current(); if (c === last) return; const now = ((performance.now() - t0) / 1000).toFixed(2);
        if (last && r.length) r[r.length - 1].left = now;
        if (c) r.push({ id: c, at: now, text: (document.querySelector('#teach .slip-line') || {}).textContent || '', left: null }); last = c; }, 40); return 1; })()`);
    const T0 = Date.now();
    const slip = async (id, t = 6000) => b.waitFor(`WB.teach.current() === ${JSON.stringify(id)}`, { timeout: t });
    const gone = async (id) => b.waitFor(`WB.teach.current() !== ${JSON.stringify(id)}`, { timeout: 3000 });
    await slip('move'); await sleep(500); assert.equal(await b.evaluate('WB.teach.current()'), 'move', 'stays until done');
    await b.keyDown('KeyW'); await sleep(250); await b.keyUp('KeyW'); await gone('move');
    await slip('climb'); await b.keyDown('Space'); await sleep(300); await b.keyUp('Space'); await gone('climb');
    await slip('look'); await b.keyDown('ArrowLeft'); await sleep(300); await b.keyUp('ArrowLeft'); await gone('look');
    await b.evaluate(`__wb.duel('xianyue', 0, { at: 2 }), 1`);
    await slip('shoot'); await b.keyDown('KeyZ'); await sleep(400); await b.keyUp('KeyZ'); await gone('shoot');
    // a movement's hint is a slip of this system, the note slip stays quiet, and it leaves on the verb it names
    await b.evaluate(`(() => { const s = __wb.sim(); s.note = '乘风绕一圈，把她圈进去。'; s.noteTime = 6; s.events.push('hint'); return 1; })()`);
    await slip('hint', 3000);
    assert.equal(await b.evaluate(`document.querySelector('#teach .slip-line').textContent`), '乘风绕一圈，把她圈进去。');
    assert.ok(await b.evaluate(`!WB.teach.owns || WB.teach.owns(__wb.sim().note)`), 'the note slip does not say it twice');
    await b.evaluate(`__wb.sim().events.push('loop:1'), 1`); await gone('hint'); await sleep(150); // the record polls every 40 ms
    const rec = await b.evaluate('JSON.stringify(__teach)').then(JSON.parse);
    const order = rec.map((r) => r.id).join(' '), PATH = ['move', 'climb', 'look', 'shoot', 'hint']; // a world slip (loop near a flower patch …) may come between
    assert.deepEqual(rec.map((r) => r.id).filter((id) => PATH.includes(id)), PATH, 'slip order: ' + order);
    assert.equal(new Set(rec.map((r) => r.id)).size, rec.length, 'no slip twice: ' + order);
    for (const r of rec) assert.ok(r.left !== null && r.text, `${r.id} showed words and left`);
    console.log('    teach record: ' + rec.map((r) => `${r.id}@${r.at}→${r.left} 「${r.text}」`).join(' · '));
    ok(`the first minutes: slips move → climb → look → shoot → hint, each said once and gone when done (${((Date.now() - T0) / 1000).toFixed(1)} s)`);

    // the stage door: one slip per file, an honest sentence, the new piece picked (opened the way the journal opens it: paused first)
    await b.evaluate(`__wb.game.mode('paused'), __wb.select({}), 1`);
    await b.waitFor(visible('#select'));
    assert.ok(await b.evaluate(visible('#sel-add')) && await b.evaluate(visible('.sel-drop')), 'the invitation is on the door');
    await b.evaluate(`WB.select.add([${WAV120}, new File([new Uint8Array(3000).fill(7)], '坏.mp3', { type: 'audio/mpeg' })]), 1`);
    await b.waitFor(`document.querySelectorAll('#select .sel-slip').length >= 2`, { timeout: 3000 });
    await b.waitFor(`WB.select.slips().every((s) => s.state === 'done' || s.state === 'err')`, { timeout: 40000 });
    const sl = await b.evaluate('JSON.stringify(WB.select.slips())').then(JSON.parse);
    assert.equal(sl[0].state, 'done', 'the WAV is read'); assert.equal(sl[1].state, 'err', 'the broken file is refused');
    const sentence = await b.evaluate(`document.querySelectorAll('#select .sel-slip')[1].querySelector('.sel-slip-line').textContent`);
    assert.equal(sentence, await b.evaluate(`WB.text.t('select.err.' + ${JSON.stringify(sl[1].error)})`), 'a sentence, not a code');
    assert.ok(await b.evaluate(`document.querySelector('#select .piece.on').classList.contains('k-file')`), 'the new piece is picked');
    assert.ok(await b.evaluate(`document.querySelector('#select .sel-pic .sel-facts').textContent.length > 4`), 'its picture shows the facts');
    ok(`stage door: two files → two slips (done · ${sl[1].error}: 「${sentence}」), the new piece picked and pictured`);

    // the pad through the door: ↓ walks the list, B backs out
    await b.evaluate(`(() => { const pad = window.__pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [pad]; return 1; })()`);
    const press = async (i) => { await b.evaluate(`__pad.buttons[${i}] = { pressed: true, value: 1 }, 1`); await sleep(120); await b.evaluate(`__pad.buttons[${i}] = { pressed: false, value: 0 }, 1`); await sleep(120); };
    await sleep(150);
    const before = await b.evaluate(`document.querySelector('#select .piece.on').dataset.id`);
    await press(13);
    const after = await b.evaluate(`document.querySelector('#select .piece.on').dataset.id`);
    assert.notEqual(after, before, 'd-pad ↓ moves the pick');
    const diag = await b.evaluate(`JSON.stringify({ padnav: document.body.classList.contains('padnav'), active: document.activeElement && (document.activeElement.id || document.activeElement.className), state: __wb.state(), top: !!WB.ui.top() })`);
    await press(1);
    await b.waitFor(`!(${visible('#select')})`, { timeout: 2000 }).catch((e) => { throw new Error('B did not close the door: ' + diag); });
    ok('pad: d-pad ↓ walks the door\'s list, B closes it');
    assert.deepEqual(b.errors, [], 'page errors (ui2)');
  } catch (e) {
    await b.screenshot(shotFile('ui2-failure')).catch(() => {});
    if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n'));
    throw e;
  } finally { await b.close(); }
}

// [play] 8: adding music cannot fail quietly. Every code and warning of WB.library.add once, through the real door (WB.select.add with a
// synthesised file), and the sentence its slip shows read back. WB_ONLY=library runs it alone (≈ 15 s after the page is up). Silent.
//   decode · short · silent · big (stubbed size) · cancelled (her own button, while the piece is being heard) · long (the 12-minute limit
//   lowered to 26 s for one piece: the same path, without 13 minutes in memory) · quota (the store refuses the audio)
const WAVS = `(() => { // wav(name, seconds, level): 8 kHz mono clicks at 120 BPM over a low tone; level 0 = digital silence
  window.__wav = (name, secs, level) => { const sr = 8000, n = sr * secs, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const j = i % (sr / 2), k = Math.floor(i / (sr / 2)); v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, level * (Math.exp(-j / 260) * Math.sin(j * 0.9) * (k % 4 ? 0.45 : 0.9) + 0.02 * Math.sin(i * 0.17)))) * 32767, true); }
    return new File([buf], name + '.wav', { type: 'audio/wav' }); };
  window.__slip = (name) => { const s = WB.select.slips().find((x) => x.name === name), d = [...document.querySelectorAll('#select .sel-slip')].find((x) => x.querySelector('.sel-slip-name').textContent === name);
    return s && d ? { state: s.state, stage: s.stage, error: s.error, id: s.id, line: d.querySelector('.sel-slip-line').textContent } : null; };
  return 1; })()`;
async function library() {
  const b = await launch({ width: 1280, height: 720 });
  try {
    await b.goto(pageUrl(page, 'q=low')); await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    await b.key('KeyQ'); await click(b, '#selectbtn'); await b.waitFor(visible('#select'), { timeout: 5000 });
    const T0 = Date.now(), seen = {}, read = (n) => b.evaluate(`JSON.stringify(__slip(${JSON.stringify(n)}))`).then(JSON.parse);
    const over = (n, ms = 20000) => b.waitFor(`(() => { const s = __slip(${JSON.stringify(n)}); return !!s && (s.state === 'done' || s.state === 'err'); })()`, { timeout: ms });
    const said = (code, line, word) => { // a sentence: Chinese words with a full stop, no key, no code, and it says what happened
      assert.ok(line && /[\u4e00-\u9fff]{4,}/.test(line) && /[。？！…]$/.test(line) && !/(select|lib|library)\.|undefined|null|\{\d\}/.test(line), `${code}: a sentence, got 「${line}」`);
      assert.match(line, word, `${code}: says what happened`); seen[code] = line; };
    await b.evaluate(WAVS); const had = await b.evaluate(`WB.library.list().filter((e) => e.kind === 'file').length`);
    // four refusals in one drop: each slip gets its own sentence and the queue goes on
    await b.evaluate(`(() => { const big = __wav('太大', 1, 1); Object.defineProperty(big, 'size', { value: 600 * 1048576 });
      WB.select.add([big, new File([new Uint8Array(3000).fill(7)], '坏的.mp3', { type: 'audio/mpeg' }), __wav('太短', 15, 1), __wav('无声', 21, 0)]); return 1; })()`);
    await over('无声');
    for (const [n, code, word] of [['太大', 'big', /太大/], ['坏的', 'decode', /读不了/], ['太短', 'short', /二十秒/], ['无声', 'silent', /听不到/]]) {
      const s = await read(n); assert.equal(s.state, 'err', `${n} is refused`); assert.equal(s.error, code, `${n} → ${code}`); said(code, s.line, word); }
    assert.equal(await b.evaluate(`WB.library.list().filter((e) => e.kind === 'file').length`), had, 'a refused file leaves nothing behind');
    // she cancels while it listens: the slip goes (she knows why), the job ends, nothing is kept, the next one is read
    await b.evaluate(`WB.select.add([__wav('取消', 40, 1)]), 1`);
    await b.waitFor(`(() => { const s = __slip('取消'); return !!s && s.stage === 'analyse'; })()`, { timeout: 10000 });
    await b.evaluate(`[...document.querySelectorAll('#select .sel-slip')].find((x) => x.querySelector('.sel-slip-name').textContent === '取消').querySelector('.sel-slip-btn').click(), 1`);
    await b.waitFor(`!__slip('取消') && WB.library.jobs().length === 0`, { timeout: 5000 });
    said('cancelled', await b.evaluate('WB.library.status.message'), /取消/);
    assert.equal(await b.evaluate(`WB.library.list().filter((e) => e.kind === 'file').length`), had, 'a cancelled file leaves nothing behind');
    // too long: taken, and it says how much of it is played
    await b.evaluate(`(window.__max = WB.chart.DUR_MAX), (WB.chart.DUR_MAX = 26), WB.select.add([__wav('很长', 34, 1)]), 1`);
    await over('很长'); await b.evaluate('(WB.chart.DUR_MAX = __max), 1');
    let s = await read('很长'); assert.equal(s.state, 'done', 'a long piece is taken'); said('long', s.line, /十二分钟/);
    const cut = await b.evaluate(`JSON.stringify(WB.library.list().find((e) => e.id === ${JSON.stringify(s.id)}))`).then(JSON.parse);
    assert.equal(cut.warn, 'long'); assert.ok(cut.cut && Math.abs(cut.cut.dur - 34) < 0.1 && cut.dur <= 26.01, 'cut at the limit: ' + JSON.stringify(cut.cut) + ' dur ' + cut.dur);
    // the device is full: the audio is refused, the chart stays, it plays now, and the slip says what to do next time
    await b.evaluate(`(() => { const P = IDBObjectStore.prototype, put = window.__put = P.put; P.put = function (v, k) { if (this.name === 'audio') throw new DOMException('full', 'QuotaExceededError'); return k === undefined ? put.call(this, v) : put.call(this, v, k); };
      WB.select.add([__wav('存满', 22, 0.8)]); return 1; })()`);
    await over('存满'); await b.evaluate('(IDBObjectStore.prototype.put = __put), 1');
    s = await read('存满'); assert.equal(s.state, 'done', 'a full device still takes the piece'); said('quota', s.line, /满/);
    assert.ok(await b.evaluate(`WB.library.load(${JSON.stringify(s.id)}).then((t) => !!(t && t.chart && t.source), () => false)`), 'and it plays this session');
    assert.ok(await b.evaluate(`WB.library.list().find((e) => e.id === ${JSON.stringify(s.id)}).audio`), 'and the door will start it (it asked for the file again)');
    assert.deepEqual(b.errors, [], 'page errors (library)');
    for (const [k, v] of Object.entries(seen)) console.log(`    ${k.padEnd(9)} 「${v}」`);
    const mb = +(seen.big.match(/(\d+) MB/) || [])[1]; if (mb && mb !== 512) console.log(`    ! select.err.big names ${mb} MB; the library takes 512 MB`);
    ok(`library: all ${Object.keys(seen).length} codes and warnings reached through the door, each one a sentence (${((Date.now() - T0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    await b.screenshot(shotFile('library-failure')).catch(() => {});
    if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n'));
    throw e;
  } finally { await b.close(); }
}

// [door] 8q: the screen of the song, from the door to a practised tune. WB_ONLY=door runs it alone. Silent.
//   levels on the rows · four tier tags, the closed ones say what opens them · a tier starts that tier · R held starts over at once (a short
//   press does nothing) · the pause card's row · the result with its rank, points and looking back · one tune alone · back to the journey's own mode
async function door() {
  const b = await launch({ width: 1440, height: 810 });
  const J = async (e) => JSON.parse(await b.evaluate(`JSON.stringify(${e})`)), fight = (t = 9000) => b.waitFor(`__wb.state() === 'playing' && __wb.sim().phase === 'fight' && __wb.sim().duel !== window.__d0`, { timeout: t }), mark = () => b.evaluate('(window.__d0 = __wb.sim().duel, 1)');
  const toEnd = (j) => b.evaluate(`(() => { const s = __wb.sim(), G = s.duel.chart.songs[${j}]; if (s.duel.song !== ${j}) WB.duel.selectSong(s, ${j}, G.t1 - G.t0 - 1.2); else s.beat.t = G.t1 - 1.2; WB.audio.seek(G.t1 - 1.2); s.p.inv = 9; return 1; })()`);
  try {
    await b.goto(pageUrl(page, 'q=low')); await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    await b.key('KeyQ'); await click(b, '#selectbtn'); await b.waitFor(visible('#select'), { timeout: 5000 });
    await b.waitFor(`[...document.querySelectorAll('#select .piece .plv')].filter((e) => /^\\d+$/.test(e.textContent)).length >= 10`, { timeout: 30000 });
    const d = await J(`{ tiers: [...document.querySelectorAll('#select .sel-tier')].map((e) => [e.dataset.tier, e.querySelector('.tt .num').textContent, e.getAttribute('aria-disabled') === 'true']), daily: !document.querySelector('#sel-daily').hidden, small: [...document.querySelectorAll('#select *')].filter((e) => e.childElementCount === 0 && e.textContent.trim() && e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className + ':' + e.textContent.slice(0, 12)), wide: ((c) => [...document.querySelectorAll('#select *')].filter((e) => e.getClientRects().length && !e.closest('.paper-cv,[aria-hidden=true]') && e.getBoundingClientRect().right > c + 1).map((e) => String(e.className)))(document.querySelector('#select').getBoundingClientRect().right) }`); // (the card's own paper is drawn a little past its edge)
    assert.deepEqual(d.tiers.map((t) => t[0]), ['easy', 'normal', 'hard', 'wild'], 'four tiers'); assert.deepEqual(d.tiers.map((t) => t[2]), [false, false, true, true], 'a new traveller: 急 and 狂 are closed');
    assert.ok(d.tiers.every((t, i, L) => !i || +t[1] >= +L[i - 1][1]), 'levels never fall from tier to tier: ' + JSON.stringify(d.tiers)); assert.equal(d.daily, await b.evaluate('!!WB.score.daily'), '今日一曲 is there'); assert.deepEqual(d.small, [], 'no text under 13 px'); assert.deepEqual(d.wide, [], 'nothing runs out of the card');
    await click(b, '#select .sel-tier[data-tier="hard"]'); assert.ok(await b.evaluate(`document.querySelector('#select .sel-tier.on').dataset.tier !== 'hard' && document.querySelector('#select .sel-tline').textContent.length > 8`), 'a closed tier stays closed and says what opens it');
    await click(b, '#select .sel-tier[data-tier="easy"]'); assert.equal(await b.evaluate(`document.querySelector('#select .sel-tier.on').dataset.tier`), 'easy');
    ok(`door: a level on every row, tiers ${d.tiers.map((t) => t[0] + ' ' + t[1] + (t[2] ? ' (closed)' : '')).join(' · ')}, the day's song`);
    const heard = (id) => b.waitFor(`WB.audio.track() && WB.audio.track().id === '${id}' && WB.audio.playing() && !!document.querySelector('#select .sel-ph.on')`, { timeout: 9000 });
    await heard('xianyue'); const h = await J(`{ t: WB.audio.time(), dur: WB.audio.chart().dur, k: WB.chart.sectionAt(WB.audio.chart(), WB.audio.time() + 0.3) }`); assert.ok(h.t > 5, 'from its strongest stretch, not from the first bar: ' + JSON.stringify(h));
    await click(b, '#select .piece[data-id="fengbo"]'); await heard('fengbo'); await b.screenshot(shotFile('door-hear')); await click(b, '#select .sel-hear'); await b.waitFor(`!(WB.audio.track() && WB.audio.track().id === 'fengbo' && WB.audio.playing())`, { timeout: 9000 });
    await click(b, '#select .sel-hear'); await click(b, '#select .piece[data-id="xianyue"]'); await heard('xianyue'); ok('listening: the picked piece sounds from its strongest bars, the next one takes over, a press of 试听 is quiet');

    await click(b, '#sel-start'); await fight(15000);
    assert.equal(await b.evaluate('__wb.sim().mode'), 'easy', 'the tier is played'); assert.ok(await b.evaluate(`!!__wb.sim().score && __wb.sim().score.tier === 'easy'`), 'and scored');
    await sleep(900); await mark(); await b.key('KeyR'); await sleep(700); assert.ok(await b.evaluate('__wb.sim().duel === window.__d0'), 'a short press of R does nothing');
    await b.evaluate(`(window.__t = [], addEventListener('keydown', (e) => { if (e.code === 'KeyR') __t.push(performance.now()); }), WB.game.on((e) => { if (e === 'start') __t.push(performance.now()); }), 1)`);
    await b.keyDown('KeyR'); await b.waitFor(`__wb.sim().duel !== window.__d0 && __t.length > 1`, { timeout: 6000, every: 20 }); await b.keyUp('KeyR');
    const wait = await b.evaluate('__t[1] - __t[0] - 400'); assert.ok(wait < 1500, `R held → the song again ${wait.toFixed(0)} ms after the hold`); assert.equal(await b.evaluate('__wb.sim().mode'), 'easy', 'the same tier');
    ok(`retry: R held 0.4 s starts the song over ${wait.toFixed(0)} ms later, a tap does nothing`);

    await sleep(500); await b.key('Escape'); await b.waitFor(visible('#result .dr-prow'), { timeout: 3000 });
    assert.equal(await b.evaluate(`document.querySelectorAll('#result .dr-pgrid button').length`), 4, '重打这一首 · 重打这一支 · 练这一支 · 换一首'); await b.screenshot(shotFile('door-pause'));
    await b.evaluate(`(document.querySelectorAll('#result .dr-pgrid button')[3].click(), 1)`); await b.waitFor(visible('#select')); await b.waitFor(`WB.audio.playing()`, { timeout: 9000 }); await b.key('Escape'); await b.waitFor(visible('#result .dr-prow'), { timeout: 3000 }); // the door over a paused duel: heard there, silent on the pause card, and the duel's song goes on where it was
    await b.waitFor(`!WB.audio.playing()`, { timeout: 3000 }); await click(b, '#resume'); await b.waitFor(`WB.audio.playing() && WB.audio.track().id === __wb.sim().duel.track && Math.abs(WB.audio.time() - __wb.sim().beat.t) < 0.1`, { timeout: 6000 }); await sleep(300); await b.key('Escape'); await b.waitFor(visible('#result .dr-prow'), { timeout: 3000 });
    await click(b, '#resume'); await b.waitFor(`__wb.state() === 'playing'`);
    await b.evaluate(`(() => { const s = __wb.sim(); WB.duel.selectSong(s, 1, 6); WB.audio.seek(s.beat.t); s.p.inv = 60; return 1; })()`); await sleep(400);
    for (let i = 0; i < 12; i++) { await b.keyDown('KeyZ'); await sleep(60); await b.keyUp('KeyZ'); await sleep(330); } // a few strokes, so there is something early and late to show
    await toEnd(2); await b.waitFor(visible('#songresult'), { timeout: 12000 }); await sleep(2400); await b.screenshot(shotFile('door-result'));
    const r = await J(`{ stamp: !!document.querySelector('#songresult .dr-verdict .dr-stamp'), curve: !!document.querySelector('#songresult .dr-review .dr-curve'), hist: !!document.querySelector('#songresult .dr-review .dr-hist'), ids: ['again', 'another', 'world'].map((k) => !!document.querySelector('#res-' + k)), over: document.querySelector('#songresult').getBoundingClientRect().bottom - innerHeight, saved: Object.keys(__wb.sim().records) }`);
    assert.ok(r.stamp && r.curve && r.hist && r.ids.every(Boolean), 'the card: rank, curve, early and late, choices: ' + JSON.stringify(r)); assert.ok(r.over <= 0, 'and fits 1440 × 810'); assert.ok(r.saved.some((k) => k.endsWith("|easy")), 'the run is kept under its tier: ' + r.saved);
    ok('result: rank stamp, points, the curve of the run, early and late, three choices, no scrolling');

    const recs = await b.evaluate('JSON.stringify(__wb.sim().records)'); await mark(); await b.evaluate(`(document.querySelectorAll('#songresult .dr-prac button')[2].click(), 1)`); await fight();
    const p = await J(`{ song: __wb.sim().duel.song, t: __wb.sim().beat.t, t0: __wb.sim().duel.chart.songs[2].t0 }`); assert.equal(p.song, 2, 'the third tune alone'); assert.ok(p.t >= p.t0 - 0.2, 'and it starts there');
    await toEnd(2); await b.waitFor(visible('#songresult'), { timeout: 12000 }); assert.equal(await b.evaluate('JSON.stringify(__wb.sim().records)'), recs, 'practice writes no record');
    await click(b, '#res-world'); await b.waitFor(`__wb.state() === 'playing' && __wb.sim().phase === 'explore'`, { timeout: 6000 }); assert.equal(await b.evaluate('__wb.sim().mode'), 'normal', "the journey's own mode is back");
    ok('practice: one tune alone, no record; 回到群岛 gives the journey its own mode back');

    // out in the world: a wind path is a short tune (one paper ring for each of its rings), and after a fall the slip says how far she got
    await b.evaluate(`(async () => { const s = __wb.sim(), Q = WB.score, c = WB.world.get('course', 'ridge.spine'), L = Q.courseLegs(c), two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); Q.courseStart(s, c); let t = 0; for (let i = 1; i < c.pts.length; i++) { await two(); t += L[i] + (i === 2 ? 0.2 : i === 3 ? -0.2 : 0.01); Q.courseRing(s, c, i, t); } await two(); Q.courseEnd(s, c); await two(); return 1; })()`);
    const w = await J(`{ kinds: [...document.querySelectorAll('.r-path.on i')].map((e) => e.className), stamp: !!document.querySelector('.r-path .dr-stamp'), n: WB.world.get('course', 'ridge.spine').pts.length }`);
    assert.equal(w.kinds.length, w.n - 1, 'a paper ring for every ring'); assert.deepEqual(w.kinds.slice(0, 4), ['on', 'late', 'early', 'on'], 'gold on the beat, a tick for late and early'); assert.ok(w.stamp, 'and the rank at the end');
    await mark(); await b.evaluate(`(__wb.duel('xianyue', 0, { at: 9 }), 1)`); await fight(); await sleep(600); await b.evaluate(`(WB.game.canRestart(), WB.duel.fall(__wb.sim()), 1)`);
    await b.waitFor(`/\\d+%/.test((document.querySelector('.dr-hold.on.offer small') || {}).textContent) && ${STILL}`, { timeout: 12000 }); await mark(); // (the page she is carried on turns first)
    assert.ok(await b.evaluate(`(() => { const r = document.querySelector('.dr-hold').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest('.dr-hold'); })()`), 'nothing lies over the slip'); await click(b, '.dr-hold'); await fight(8000);
    ok('a wind path shows every ring early, late or on its beat and its rank; after a fall the slip says how far she got and starts the song again');
    assert.deepEqual(b.errors, [], 'page errors (door)');
  } catch (e) {
    await b.screenshot(shotFile('door-failure')).catch(() => {});
    if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n'));
    throw e;
  } finally { await b.close(); }
}

// [guide] 8q: the journey's interface. WB_ONLY=guide runs it alone (≈ 30 s after the page is up). Silent.
//   a new game → three lines on a slip, turned by Enter, click and the focus key → the tag with a distance; T opens its sentence and lays the
//   thread → the first keeper won: her words, then the sheet of the act → 路: a station and an errand tied and untied → 衣: a paper worn →
//   the chart: a click ties, Enter ties what the ring holds → coming back: 上回… once, the step on 继续
async function guide() {
  const b = await launch({ width: 1440, height: 810 });
  const J = async (e) => JSON.parse(await b.evaluate(`JSON.stringify(${e})`)), line = () => b.evaluate(`document.querySelector('#qscene .qs-line').textContent`), pin = () => J('__wb.sim().quest.pin || null');
  const shown = (sel, t = 6000) => b.waitFor(visible(sel), { timeout: t }), gone = (sel, t = 6000) => b.waitFor(`!(${visible(sel)})`, { timeout: t });
  /** nothing of mine lies on anything else of the picture's edge: tag · open slip · carried thing · toasts · scene · sheet · teaching slip */
  const overlap = () => J(`(() => { const L = ['#qtag', '.qr-open', '.qr-carry', '#qscene', '#qact', '#teach', '#slips .slip-t', '#compass'].flatMap((q) => [...document.querySelectorAll(q)].map((n) => [q, n])).filter(([, n]) => !n.hidden && n.offsetParent && getComputedStyle(n).visibility !== 'hidden' && getComputedStyle(n).opacity > 0.5 && n.offsetWidth > 4).map(([q, n]) => [q, n.getBoundingClientRect()]), out = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i][1], c = L[j][1], w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (w > 3 && h > 3) out.push(L[i][0] + ' × ' + L[j][0] + ' ' + w.toFixed(0) + '×' + h.toFixed(0)); } return out; })()`);
  try {
    await b.goto(pageUrl(page, 'q=low')); await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    await click(b, '#start'); await b.waitFor(`${visible('#qscene')} && ${STILL}`, { timeout: 25000 });
    const l1 = await line(); assert.ok(l1.length > 8 && l1 === await b.evaluate(`WB.text.t('quest.start.1')`), 'the first line: ' + l1);
    assert.ok(await b.evaluate(`+getComputedStyle(document.querySelector('#regioncard')).opacity < 0.1`), 'no title over the first words');
    await b.key('Enter'); await sleep(120); const l2 = await line(); await click(b, '#qscene'); await sleep(120); const l3 = await line(); assert.ok(l1 !== l2 && l2 !== l3, 'Enter and a click turn it');
    await b.key('ShiftLeft'); await gone('#qscene'); await shown('#qtag');
    const t0 = await J(`{ text: document.querySelector('#qtag .qr-t').textContent, dist: document.querySelector('#qtag .qr-d').textContent, h: document.querySelector('#qtag').offsetHeight, x: document.querySelector('#qtag').getBoundingClientRect().left, step: __wb.sim().quest.step }`);
    assert.equal(t0.step, 'home.rise'); assert.ok(t0.text.length > 1 && /\d/.test(t0.dist), 'the tag says what and how far: ' + JSON.stringify(t0)); assert.ok(t0.h >= 24 && t0.h <= 36, 'and stays small');
    ok(`guide: three lines turned by Enter, click and the focus key; the tag 「${t0.text}」 ${t0.dist}`);

    await b.evaluate(`(WB.quest.skipTo(__wb.sim(), 'pillars.go'), __wb.tp(0, 60, 120, 0.4, 0), WB.questUi.reset(__wb.sim(), false), 1)`); await sleep(7500); await gone('#qroad .qr-open'); await b.key('KeyT');
    await shown('#qroad .qr-open', 2500); assert.ok(await b.evaluate('__wb.sim().quest.thread > 0'), 'T lays the thread'); assert.deepEqual(await overlap(), [], 'nothing overlaps');
    // lost: 90 s go by without getting any nearer (the page's clock is pushed on, she flies on the spot) → thread and sentence come by themselves
    const lost = await J(`(() => { const s = __wb.sim(), P = performance.now.bind(performance), Q = WB.questUi, out = []; let off = 0; __wb.freeze(true); s.quest.thread = 0; s.quest.quiet = 0; s.p.speed = 12; performance.now = () => P() + off;
      for (let i = 0; i < 900; i++) { off += 100; s.quest.quiet += 0.1; Q.update(s, { frame: i, camera: null }); if (s.quest.thread > 0) { out.push(i / 10); break; } } delete performance.now; s.quest.thread = 0; __wb.freeze(false); return out; })()`);
    assert.ok(lost.length === 1 && lost[0] >= 60 && lost[0] <= 88, 'lost for a while → the thread comes: ' + JSON.stringify(lost));
    ok(`T: the thread in the air and the sentence under the tag; lost for ${lost[0]} s: both come by themselves`);

    await b.evaluate(`(WB.game.begin('normal'), WB.quest.skipTo(__wb.sim(), 'home.gate'), WB.questUi.reset(__wb.sim(), false), __wb.duel('xianyue'), 1)`); await b.waitFor(`__wb.sim().phase === 'fight'`); // (a new journey: skipTo only goes forward)
    await b.waitFor(`document.querySelector('#qroad').classList.contains('away') || !document.querySelector('#qtag').offsetParent`, { timeout: 1500 }).catch(() => assert.fail('the tag is folded away in a duel')); // (the next frame does it)
    await b.evaluate(`(() => { const s = __wb.sim(); for (let i = 0; i < 24000 && s.phase === 'fight'; i++) { s.p.inv = 1; if (i % 40 === 0) WB.duel.forceBreak(s); WB.sim.step(s, { focus: true }, 1 / 60); } return 1; })()`); // three broken songs, played through at once
    await b.waitFor(`__wb.sim().won.has('moongate')`, { timeout: 5000 });
    const seen = []; for (let i = 0; i < 120; i++) { const v = await J(`{ s: ${visible('#qscene')} ? document.querySelector('#qscene .qs-line').textContent : '', a: ${visible('#qact')} ? document.querySelector('#qact').className : '', card: ${visible('#songresult')} || ${visible('#result')} }`);
      if (v.card) await b.evaluate(`(document.querySelector('#res-world') && document.querySelector('#res-world').offsetParent ? document.querySelector('#res-world').click() : 0, 1)`); const k = v.s || v.a; if (k && seen[seen.length - 1] !== k) { seen.push(k); if (v.s && v.a) seen.push('BOTH'); } if (seen.some((x) => x.startsWith('qa'))) break; await sleep(250); }
    const at = seen.findIndex((x) => x.startsWith('qa')); assert.ok(at >= 2, 'her words, whom she sends her to, then the sheet: ' + JSON.stringify(seen)); assert.ok(!seen.includes('BOTH'), 'never both at once');
    await b.screenshot(shotFile('guide-act')); assert.deepEqual(await overlap(), [], 'nothing overlaps under the sheet');
    ok(`a win: ${at} lines of hers, then the sheet of the act`);

    await b.evaluate(`(WB.questUi.next(), WB.questUi.next(), WB.quest.skipTo(__wb.sim(), 'lanterns.bells'), __wb.tp(60, 50, 40, 0.4, 0), WB.questUi.reset(__wb.sim(), false), 1)`); await b.key('KeyJ'); await shown('#jscroll'); await click(b, '#jtab-road'); await sleep(200);
    const road = await J(`{ panels: document.querySelectorAll('#jscroll .rd-p').length, stations: document.querySelectorAll('#jscroll .rd-s').length, on: document.querySelectorAll('#jscroll .rd-s.on').length, errs: document.querySelectorAll('#jscroll .rd-e').length, over: document.querySelector('#journal-page').scrollWidth - document.querySelector('#journal-page').clientWidth }`);
    assert.deepEqual([road.panels, road.stations, road.on], [6, 12, 1], '路: six panels, twelve stations, she is at one: ' + JSON.stringify(road)); assert.ok(road.errs >= 1, 'and what she has heard of'); assert.ok(road.over <= 0, 'nothing runs out of the page');
    await click(b, '#jscroll [data-pin="st-frost"]'); await sleep(80); const p1 = await pin(); assert.ok(p1 && (p1.id === 'frost' || p1.kind === 'gate'), 'a station tied: ' + JSON.stringify(p1));
    await click(b, '#jscroll [data-pin="st-frost"]'); await sleep(80); assert.equal(await pin(), null, 'and untied');
    await b.evaluate(`(document.querySelector('#jtab-road').focus(), document.querySelector('#journal-page').scrollTop = 0, 1)`); await b.key('ArrowDown'); await b.key('ArrowRight'); const f1 = await b.evaluate('document.activeElement.dataset.pin || ""'); assert.ok(f1.startsWith('st-'), 'the arrows walk into the page: ' + f1);
    const press = () => b.evaluate('(document.activeElement.click(), 1)'); // (what Enter does to a button: a key sent without its text does not)
    await press(); await sleep(80); const p0 = await pin(); assert.ok(p0, 'a press ties what has the focus'); assert.equal(await b.evaluate('document.activeElement.dataset.pin'), f1, 'and the focus stays'); await press(); await sleep(60); assert.equal(await pin(), null);
    await b.evaluate(`(document.querySelector('#jscroll .rd-e button').scrollIntoView({ block: 'center' }), 1)`); await click(b, '#jscroll .rd-e button'); await sleep(80); const p2 = await pin(); assert.equal(p2 && p2.kind, 'errand', 'an errand tied');
    await b.evaluate('(WB.quest.pin(__wb.sim(), null), 1)'); await b.screenshot(shotFile('guide-road'));
    ok(`路: 6 panels, 12 stations, ${road.errs} errands known; a station and an errand tied and untied`);

    await b.evaluate(`(__wb.sim().quest.papers.add('xianyue'), 1)`); await click(b, '#jtab-coat'); await sleep(250); await click(b, '#jscroll .ct-s[data-id="xianyue"]'); await sleep(80);
    assert.equal(await b.evaluate('__wb.sim().quest.wear'), 'xianyue', '衣: worn'); assert.equal(await b.evaluate(`document.querySelectorAll('#jscroll .ct-s').length`), await b.evaluate('WB.quest.PAPERS.length'), 'every paper has its place');
    await click(b, '#jtab-bells'); await sleep(250); assert.equal(await b.evaluate(`document.querySelectorAll('#jscroll .wd-grid > *').length`), 24, '铃: twenty-four winds'); await b.key('Escape'); await b.waitFor(`__wb.state() === 'playing' && !WB.journal.isOpen()`);
    ok('衣: a paper is put on; 铃: twenty-four places for the winds');

    await b.evaluate(`(__wb.sim().seen.add('pillars'), WB.map.reveal(-1000, 760), 1)`); await b.key('KeyM'); await b.waitFor('WB.map.isOpen()'); await sleep(600);
    const g = await J(`(() => { const G = WB.world.gates.find((x) => x.id === 'moongate'), v = WB.map.view, c = [...document.querySelectorAll('canvas')].filter((n) => n.offsetParent && n.offsetWidth > 500 && n.id !== 'view' && n.id !== 'flat').pop().getBoundingClientRect(); v.cx = G.arena.x; v.cz = G.arena.z; WB.map.redraw(); return [c.left + c.width / 2, c.top + c.height / 2]; })()`); await sleep(250);
    await b.mouse('mouseMoved', g[0], g[1], { buttons: 0 }); await b.mouse('mousePressed', g[0], g[1]); await sleep(40); await b.mouse('mouseReleased', g[0], g[1], { buttons: 0 }); await sleep(120);
    const p3 = await pin(); assert.ok(p3, 'a click on a mark ties the thread'); await b.key('ArrowLeft'); await b.key('ArrowRight'); await b.key('Enter'); await sleep(120); assert.equal(await pin(), null, 'Enter unties what the ring holds'); await b.key('KeyM'); await b.waitFor('!WB.map.isOpen()');
    ok(`chart: a click ties (${p3.kind} ${p3.id}), Enter unties`);

    // the same with a gamepad (a standard one, held by the test): A turns a slip and lifts nobody, ▼ draws the thread, the cross walks through 路, A ties, B closes, A ties on the chart
    await b.evaluate(`(window.__pad = { connected: true, mapping: 'standard', id: 'test', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, navigator.getGamepads = () => [window.__pad], 1)`);
    const pad = async (i, ms = 140) => { await b.evaluate(`(__pad.buttons[${i}] = { pressed: true, value: 1 }, 1)`); await sleep(ms); await b.evaluate(`(__pad.buttons[${i}] = { pressed: false, value: 0 }, 1)`); await sleep(110); };
    await b.evaluate(`(WB.game.begin('normal'), WB.quest.skipTo(__wb.sim(), 'pillars.gate'), WB.questUi.reset(__wb.sim(), false), __wb.tp(-900, 120, 760, 0, 0), __wb.sim().won.add('pillarsgate'), 1)`); await shown('#qscene', 9000);
    const s1 = await line(), y1 = await b.evaluate('__wb.sim().p.pos.y'); await pad(0); const s2 = await line(), y2 = await b.evaluate('__wb.sim().p.pos.y'); assert.ok(s1 && s1 !== s2, 'A turns the slip'); assert.ok(Math.abs(y2 - y1) < 1.5, `and she does not rise (${(y2 - y1).toFixed(2)} m)`);
    for (let i = 0; i < 9 && await b.evaluate(`${visible('#qscene')} || ${visible('#qact')}`); i++) await pad(6); await gone('#qscene'); await b.evaluate('(__wb.sim().quest.thread = 0, 1)'); await sleep(300); await pad(13); assert.ok(await b.evaluate('__wb.sim().quest.thread > 0'), '▼ draws the thread');
    await b.evaluate(`(WB.journal.open('road'), 1)`); await shown('#jscroll'); await sleep(300); await pad(13); await pad(13); assert.ok(await b.evaluate(`document.querySelector('#journal-page').contains(document.activeElement) && document.activeElement.tagName === 'BUTTON'`), 'the cross walks into the page'); await pad(0); const p4 = await pin(); assert.ok(p4, 'A ties');
    await pad(1); await b.waitFor('!WB.journal.isOpen()'); await b.evaluate(`(WB.quest.pin(__wb.sim(), null), WB.map.toggle(true), 1)`); await sleep(500); await b.evaluate(`(() => { const G = WB.world.gates.find((x) => x.id === 'moongate'), v = WB.map.view; v.cx = G.arena.x; v.cz = G.arena.z; WB.map.redraw(); return 1; })()`); await sleep(250); await pad(0);
    const p5 = await pin(); assert.ok(p5, 'A ties on the chart'); await pad(1); await b.waitFor('!WB.map.isOpen()'); await b.evaluate('(WB.quest.pin(__wb.sim(), null), delete navigator.getGamepads, 1)');
    ok(`gamepad: A turns a slip (she stays), ▼ the thread, 路 walked and tied (${p4.kind} ${p4.id}), the chart tied (${p5.kind} ${p5.id})`);

    await b.evaluate(`(WB.quest.skipTo(__wb.sim(), 'lanterns.bells'), __wb.tp(60, 50, 40, 0.4, 0), WB.game.save ? WB.game.save() : 0, WB.save.write(WB.save.snapshot(__wb.sim())), 1)`); await b.goto(pageUrl(page, 'q=low')); await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 });
    const em = await b.evaluate(`(document.querySelector('#continue small') || {}).textContent || ''`); assert.ok(em.length > 2, '继续 says where: ' + em); await b.screenshot(shotFile('guide-title')); await click(b, '#continue');
    await b.waitFor(`${visible('#qact')} && ${STILL}`, { timeout: 25000 }); const back = await b.evaluate(`document.querySelector('#qact').textContent`); assert.ok(back.length > 10); await gone('#qact', 9000); await sleep(600); assert.ok(!(await b.evaluate(visible('#qact'))), 'once');
    ok(`coming back: 「${em}」 on the slip of the title; 「${back.slice(0, 26)}…」 once`);
    assert.deepEqual(b.errors, [], 'page errors (guide)');
  } catch (e) {
    await b.screenshot(shotFile('guide-failure')).catch(() => {});
    if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n'));
    throw e;
  } finally { await b.close(); }
}

// [arts] 8r what flies in the air, on the low tier (where a missing guard shows first) and on high:
//   ten folds and the bell each put folded facets into the picture · a ring's sheet is whole, torn by her passage, listed as torn · landing,
//   cloud page, pleats and air cards draw · the two-colour print never plays with reduced motion
async function artsFx() {
  const b = await launch({ width: 960, height: 540 });
  try {
    for (const q of ['low', 'high']) {
      await b.goto(pageUrl(page, 'shot=1&q=' + q)); await b.waitFor(ready, { timeout: 60000 });
      const r = JSON.parse(await b.evaluate(`(async () => {
        const out = { folds: {}, base: 0 }, fac = () => WB.fxPaper.stats().facets; __wb.freeze(true);
        for (const id of ['', 'lamp', 'wheel', 'leopard', 'letter', 'magpie', 'double', 'pebble', 'snow', 'arrow', 'moon', 'bell']) {
          WB.fxArts.clear(); __wb.duel('xianyue', 0, { at: 5 }); if (id) WB.fxArts.demo(id, 1, 0.3); await __wb.frames(3); if (id) out.folds[id] = fac(); else out.base = fac(); if (id === 'magpie') out.birds = WB.fxArts.REC.some((r) => r.on && r.id === id);
        }
        const s = __wb.sim(), M = WB.fxMoments, co = WB.world.courses[0]; __wb.tp(co.pts[2].x, co.pts[2].y + 60, co.pts[2].z, 0, 0); await __wb.frames(2);
        out.whole = M.torn(co, 2); M.demo('hoop', co.id, 2); await __wb.frames(3); out.torn = M.torn(co, 2); out.hoop = fac();
        out.pieces = {}; for (const k of ['cloud', 'land', 'pleats', 'loop']) { M.clear(); M.hold = 0.2; M.demo(k); await __wb.frames(2); out.pieces[k] = M.PC.filter((p) => p.on).length; }
        M.clear(); M.demo('air'); await __wb.frames(2); out.air = M.AC.filter((c) => c.on).length; M.clear();
        const F = WB.feel.settings, was = F.reduced; F.reduced = true; out.print = M.print(s); F.reduced = was; return JSON.stringify(out);
      })()`));
      for (const [id, n] of Object.entries(r.folds)) assert.ok(id === 'magpie' ? r.birds : n > r.base + 5, `${q}: ${id} is folded paper in the picture (${n} facets, ${r.base} without)`); // (the magpies are cut-outs)
      assert.ok(r.whole === 99 && r.torn < 1.5 && r.hoop > 20, `${q}: a ring's sheet is torn by her passage: ` + JSON.stringify([r.whole, r.torn, r.hoop])); assert.ok(Object.values(r.pieces).every((n) => n > 0) && r.air >= 3, 'moments: ' + JSON.stringify(r.pieces) + ' air ' + r.air);
      assert.equal(r.print, false, 'no print with reduced motion'); assert.deepEqual(b.errors, [], 'page errors (arts)');
    }
    ok('arts: ten folds and the bell, torn hoops, cloud page, landing, air cards on low and high; no print with reduced motion');
  } catch (e) { if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n')); throw e; } finally { await b.close(); }
}

// [near] 8r the ground near by, on low and on high: things lie on the lawn, the shore, the snow and the plaza by day and by night, inside the
//   triangle budget (45k); no page error from ground, plants, litter or water. WB_ONLY=near runs it alone. Silent.
async function nearGround() {
  const b = await launch({ width: 960, height: 540 }), P = { lawn: [24, 8, -168], shore: [60, 16, -24], maple: [-461, 60, -1352], snow: [480, 90, 1665], plaza: [-4, 210, 890] };
  try {
    const seen = {};
    for (const q of ['low', 'high']) {
      await b.goto(pageUrl(page, 'shot=1&q=' + q)); await b.waitFor(ready, { timeout: 90000 }); await b.evaluate('__wb.freeze(true), 1');
      for (const [name, [x, y, z]] of Object.entries(P)) {
        await b.evaluate(`(() => { const s = WB.world.surface(${x}, ${z}, 600); __wb.tp(${x}, (s ? s.y : ${y}) + 1.5, ${z}, 0, -0.2); __wb.time(${name === 'shore' ? 0.97 : 0.42}); return 1; })()`);
        await b.evaluate('__wb.frames(3)'); for (let i = 0; i < 400 && !(await b.evaluate('__wb.idle()')); i++) await sleep(50); await b.evaluate('__wb.frames(20)');
        const st = JSON.parse(await b.evaluate('JSON.stringify(WB.litter.stats())')); seen[q + ' ' + name] = [st.things, st.tris];
        assert.ok(st.things > (q === 'low' ? 15 : 150), `${q}: things lie on the ${name}: ` + JSON.stringify(st)); assert.ok(st.tris <= 45000 && Number.isFinite(st.tris), `${q}: ${st.tris} triangles of litter on the ${name}`);
      }
      assert.deepEqual(b.errors, [], 'page errors (near)');
    }
    ok('near: litter on lawn, shore, maple floor, snow and plaza, low and high, within 45k triangles ' + JSON.stringify(seen));
  } catch (e) { if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n')); throw e; } finally { await b.close(); }
}

// [touch] 8r the world answers her, through the real keys, on low and on high: C held on the grass → she sits, the interface steps back, her hands
//   fold a thing that is drawn → W: up again, the interface back · Z on the lawn: the ring runs (pieces, tabs) · a lamp brushed swings (uTouchOn) ·
//   steps in the snow leave prints (none on low) · a seat turns her to its view and says its sentence · the save keeps thing and seat. WB_ONLY=touch. Silent.
async function touchWorld() {
  const b = await launch({ width: 960, height: 540 });
  const wait = async (js, what, ms = 20000) => { const t = Date.now(); while (!(await b.evaluate(js))) { assert.ok(Date.now() - t < ms, 'waited in vain: ' + what); await sleep(60); } };
  try {
    const seen = {};
    for (const q of ['low', 'high']) {
      await b.goto(pageUrl(page, 'shot=1&q=' + q)); await b.waitFor(ready, { timeout: 90000 });
      const to = (x, z, yaw, time, dy = 1.05) => b.evaluate(`(() => { __wb.freeze(false); const s = WB.world.surface(${x}, ${z}, 600); __wb.tp(${x}, s.y + ${dy}, ${z}, ${yaw}, 0); __wb.time(${time}); return 1; })()`);
      await to(24, -180, 0.4, 0.42); await b.evaluate('__wb.frames(20)');
      await b.keyDown('KeyC'); await wait('__wb.sim().touch.rest.on', q + ': C held → she sits'); await b.keyUp('KeyC');
      await wait("document.body.classList.contains('tch-rest')", q + ': the interface steps back');
      await wait('__wb.sim().touch.left.length === 1 && WB.touch3d.stats().left === 1', q + ': her hands fold a thing'); await b.evaluate('__wb.frames(4)');
      await b.key('KeyW', 160); await wait("!__wb.sim().touch.rest.on && !document.body.classList.contains('tch-rest')", q + ': a move key → up again');
      const kind = await b.evaluate('__wb.sim().touch.left[0].k'); assert.ok(kind, 'a thing is left');
      await to(24, -176, 0.4, 0.42, 2.2); const n0 = await b.evaluate('__wb.sim().touch.clap.n'); await b.evaluate('__wb.frames(6)'); await b.key('KeyZ', 60); await wait(`__wb.sim().touch.clap.n > ${n0}`, q + ': Z → the ring'); await b.evaluate('__wb.frames(12)');
      const bits = await b.evaluate('WB.fxPaper.stats().bits'); assert.ok(bits > 6, `${q}: what lies in the ring hops (${bits})`);
      await b.evaluate(`(() => { const I = WB.touch.index(), s = __wb.sim(); let k = 0; for (let i = 0; i < I.n; i++) if (I.kind[i] === 0 && I.groups[I.g[i]].n > 4) { k = i; break; } __wb.freeze(false); __wb.tp(I.x[k] + 0.7, I.y[k], I.z[k] - 5, 0, 0); return 1; })()`);
      await b.keyDown('KeyW'); await wait('WB.touch3d.lampN > 0 && __wb.sim().touch.nl > 0', q + ': a lamp she brushes swings'); await b.keyUp('KeyW');
      await to(620, 1766, 3.14, 0.42); await b.evaluate('__wb.frames(10)'); await b.keyDown('ShiftLeft'); await b.keyDown('KeyC'); await b.key('KeyW', 1800); await b.keyUp('KeyC'); await b.keyUp('ShiftLeft'); await b.evaluate('__wb.frames(3)'); const pr = await b.evaluate('WB.touch3d.stats().prints'); seen[q] = { kind, bits, prints: pr };
      if (q === 'low') assert.equal(pr, 0, 'no prints on low'); else assert.ok(pr > 1, 'steps in the snow leave prints: ' + pr);
      const seat = await b.evaluate('WB.touch.seats()[0]'); await to(seat.x + 0.8, seat.z - 0.6, seat.yaw + 0.8, 0.42); await b.evaluate('__wb.frames(12)'); await b.keyDown('KeyC'); await wait('__wb.sim().touch.seats.has("home")', q + ': the seat of the first isles'); await b.keyUp('KeyC');
      await sleep(900); const turn = await b.evaluate(`Math.abs(Math.atan2(Math.sin(__wb.sim().p.yaw - ${seat.yaw}), Math.cos(__wb.sim().p.yaw - ${seat.yaw})))`); assert.ok(turn < 0.12, `${q}: she looks the way the seat looks (${turn})`);
      const kept = await b.evaluate('(() => { const d = WB.sim.serialize(__wb.sim()); return JSON.stringify([d.touch.left.length, d.touch.seats]); })()'); assert.equal(kept, JSON.stringify([1, ['home']]), 'the save keeps the thing and the seat: ' + kept);
      assert.deepEqual(b.errors, [], 'page errors (touch)');
    }
    ok('touch: she sits and gets up, folds a thing, the ring, the lamps, prints, a seat, the save; low and high ' + JSON.stringify(seen));
  } catch (e) { if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n')); throw e; } finally { await b.close(); }
}

// ------------------------------------------------------------------ [first15] 8s
// The first quarter of an hour: one voice at a time (a slip, the sentence under the tag and an answer of the world take turns; a word to carry and a flower are never
// dropped) · a fall: one press plays again, a second one offers 缓 and practice · the first win: one press goes on, and the new fold is offered by its name · from a
// keeper's page to her door. WB_ONLY=first15 runs it alone. Silent.
async function firstQuarter() {
  const b = await launch({ width: 1440, height: 810 }), J = async (e) => JSON.parse(await b.evaluate(`JSON.stringify(${e})`));
  const fight = (t = 9000) => b.waitFor(`__wb.sim().phase === 'fight' && !WB.game.session()?.pending`, { timeout: t }), fall = () => b.evaluate('(WB.game.canRestart(), WB.duel.fall(__wb.sim()), 1)');
  try {
    await b.goto(pageUrl(page, 'q=low')); await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 }); await click(b, '#start'); await b.waitFor(`__wb.state() === 'playing'`, { timeout: 12000 });
    await b.evaluate(`(WB.quest.skipTo(__wb.sim(), 'home.gate'), __wb.tp(0, 40, -150, 0, 0), WB.teach.skip(WB.teach.STEPS.map((x) => x.id).filter((x) => x !== 'foldworld')), 1)`); await sleep(400);
    await b.evaluate(`(() => { const t = WB.ui.toast; for (const [x, k] of [['小事一', 0], ['话一', 1], ['小事二', 0], ['话二', 1], ['小事三', 0], ['小事四', 0], ['话三', 1]]) t(x, { keep: !!k }); window.__seen = []; window.__both = 0; const up = (q) => { const n = document.querySelector(q); return !!n && !n.hidden && !!n.offsetParent && getComputedStyle(n).visibility !== 'hidden'; };
      window.__iv = setInterval(() => { for (const n of document.querySelectorAll('#slips .slip-line')) if (!window.__seen.includes(n.textContent)) window.__seen.push(n.textContent); if (up('#slips .slip-t') && (up('#qroad .qr-open') || up('#qscene'))) window.__both++; }, 100); return 1; })()`);
    await b.waitFor(`['话一', '话二', '话三'].every((x) => window.__seen.includes(x))`, { timeout: 30000 }); const q = await J('{ seen: window.__seen, both: window.__both }'); await b.evaluate('(clearInterval(window.__iv), 1)');
    assert.ok(q.seen.length < 7, 'small news gives way: ' + q.seen); assert.ok(q.both <= 3, 'never beside the sentence or a voice (' + q.both + ' looks)');
    ok('one voice at a time: three words to carry all said, small news dropped (' + q.seen.length + ' of 7 shown)');

    await b.evaluate(`(__wb.duel('xianyue', 0, { at: 9 }), 1)`); await fight(); await sleep(300); await fall(); await b.waitFor(visible('.dr-hold.offer'), { timeout: 4000 }); assert.ok(!(await b.evaluate(`!!document.querySelector('.f15-ways.on')`)), 'the first fall offers one thing');
    await b.key('KeyR'); await fight(); await sleep(300); await fall(); await b.waitFor(visible('.f15-ways.on'), { timeout: 4000 }); assert.equal(await b.evaluate(`document.querySelectorAll('.f15-ways button').length`), 2);
    const over = await b.evaluate(`(() => { const L = ['.dr-hold', '.f15-ways', '#notice', '#vitals', '#moonwin'].map((q) => document.querySelector(q)).filter((n) => n && !n.hidden && n.offsetParent && getComputedStyle(n).opacity > 0.3).map((n) => n.getBoundingClientRect()); let k = 0; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (Math.min(L[i].right, L[j].right) - Math.max(L[i].left, L[j].left) > 3 && Math.min(L[i].bottom, L[j].bottom) - Math.max(L[i].top, L[j].top) > 3) k++; return k; })()`); assert.equal(over, 0, 'nothing lies on the slip');
    await b.key('Digit1'); await fight(); assert.equal(await b.evaluate('__wb.sim().mode'), 'easy'); await b.screenshot(shotFile('first15-again'));
    ok('a fall: one press of R plays again; after the second fall 1 = 缓 (practice beside it)');

    await b.waitFor(`!(__wb.sim().duel.lesson && __wb.sim().duel.lesson.phase !== 'done')`, { timeout: 25000 }); await sleep(400); // (弦月 teaches the beat first)
    await b.evaluate(`(() => { const s = __wb.sim(), G = s.duel.chart.songs[2]; if (s.duel.song !== 2) WB.duel.selectSong(s, 2, G.t1 - G.t0 - 1.2); else s.beat.t = G.t1 - 1.2; WB.audio.seek(G.t1 - 1.2); s.p.inv = 9; return 1; })()`); // to the last bar, song and simulation together
    await b.waitFor('WB.result.isOpen()', { timeout: 40000 }); await sleep(300); assert.equal(await b.evaluate('document.activeElement.id'), 'res-world', 'the first win: the way on is the main button'); await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' }); await sleep(40); await b.keyUp('Enter'); /* with its character: a raw key does not press a button */ await b.waitFor(`__wb.state() === 'playing' && !WB.result.isOpen()`, { timeout: 5000 });
    assert.ok(await b.evaluate(`__wb.sim().won.has('moongate') && __wb.sim().mode === 'normal'`), 'won, and the journey keeps its own mode');
    await b.waitFor(`(WB.questUi.busy() && WB.questUi.next(), WB.teach.current() === 'foldworld')`, { timeout: 40000, every: 500 }); assert.match(await b.evaluate(`document.querySelector('#teach').textContent`), /折灯|Lanterns/, 'by its name');
    ok('the first win: one press goes on, and the new fold is offered by its name');

    await b.evaluate(`(WB.journal.toggle(true), WB.journal.page(WB.journal.TABS.indexOf('people')), 1)`); await b.waitFor(visible('.f15-go'), { timeout: 4000 }); assert.equal(await b.evaluate(`document.querySelectorAll('.atl-person.keeper .dr-ask').length`), 3, 'her three requests'); await b.evaluate(`(document.querySelector('.f15-go').click(), 1)`); await b.waitFor(visible('#select'), { timeout: 4000 });
    assert.ok(!(await b.evaluate('WB.journal.isOpen()'))); await b.key('Escape'); await sleep(500); assert.deepEqual(b.errors, [], 'page errors (first15)');
    ok('the journal: a keeper has her three requests, and a button to her door');
  } catch (e) { if (b.errors.length) console.log('page errors:\n' + b.errors.join('\n')); throw e; } finally { await b.close(); }
}

// ------------------------------------------------------------------ [orch] 9
// One hand: the title is clicked, and from then on nothing but the mouse is touched. The page is brought to the front, so the browser really catches the pointer.
// Slips clicked away · ahead, climb, level, one push, a circle that closes (风环), stop · through the gate of the first duel, its lesson, and on by herself: the beat, focus and the hand that moves her, dash, bell · Esc and back:
// she flies on. WB_ONLY=mouse runs it alone (≈ 60 s). Silent.
async function mouseAlone() {
  const b = await launch({ width: 1920, height: 1080 }), J = async (e) => JSON.parse(await b.evaluate(`JSON.stringify(${e})`)); let x = 640, y = 360, held = 0;
  const M = (type, o) => b.send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', button: 'none', buttons: held, ...o }), bit = { left: 1, right: 2, middle: 4 };
  const press = (button) => { held |= bit[button]; return M('mousePressed', { button, clickCount: 1 }); }, lift = (button) => { held &= ~bit[button]; return M('mouseReleased', { button, clickCount: 1 }); }, hit = async (button, ms = 50) => { await press(button); await sleep(ms); await lift(button); };
  const move = async (dx, dy, n = 8) => { for (let i = 0; i < n; i++) { x += dx / n; y += dy / n; await M('mouseMoved'); await sleep(14); } }, home = async () => { x = 640; y = 360; await M('mouseMoved'); };
  const P = () => J('{ v: __wb.sim().p.speed, yaw: __wb.sim().p.yaw, pitch: __wb.sim().p.pitch, x: __wb.sim().p.pos.x, y: __wb.sim().p.pos.y, z: __wb.sim().p.pos.z, wind: __wb.sim().p.wind, go: WB.input.go(), locked: WB.input.locked(), lock: !!__wb.sim().p.lock, n: window.__n }');
  try {
    await b.send('Page.bringToFront'); await b.goto(pageUrl(page, 'q=low')); await b.waitFor(ready, { timeout: 60000 }); await b.waitFor(OPENED, { timeout: 20000 }); await b.send('Page.bringToFront');
    await b.evaluate(`(() => { WB.teach.skip(WB.teach.STEPS.map((x) => x.id)); const n = window.__n = { loop: 0, strike: 0, dash: 0, bomb: 0 }, step = WB.sim.step; WB.sim.step = (s, i, d) => { const r = step(s, i, d); for (const e of s.events) { const k = String(e).split(':')[0]; if (k in n) n[k]++; } return r; }; return 1; })()`);
    await click(b, '#start'); await b.waitFor(`__wb.state() === 'playing' && WB.input.locked()`, { timeout: 15000 }); await b.waitFor(visible('#qscene'), { timeout: 15000 }); await home();
    assert.ok(await b.evaluate(`!!document.querySelector('#qscene .mcap')`), 'the slip shows the mouse'); const a = await P(); for (let i = 0; i < 8 && await b.evaluate(visible('#qscene')); i++) { await hit(i % 2 ? 'right' : 'left'); await sleep(240); }
    let p = await P(); assert.ok(!p.go && Math.hypot(p.x - a.x, p.z - a.z) < 1, 'those clicks turned the slips and did nothing else'); ok('the pointer is caught when play begins; clicks turn the slips of whoever speaks');

    await b.evaluate('(__wb.tp(0, 160, -400, 0, 0), 1)'); await sleep(500); await hit('left'); await sleep(3000); p = await P(); assert.ok(p.go && p.v > 40 && p.wind > 0.9, 'one click: she flies ahead and rides the wind ' + JSON.stringify(p));
    await move(0, -200); await sleep(900); const up = await P(); assert.ok(up.pitch > 0.25 && up.y > p.y + 3, 'pushed up she climbs'); await move(0, 200); await sleep(1300); p = await P(); assert.ok(Math.abs(p.pitch) < 0.05, 'back in the middle: level, ' + p.pitch.toFixed(3));
    await move(240, 0); await sleep(2600); let q = await P(); await sleep(300); const q2 = await P(); assert.ok(q.yaw - p.yaw > 0.5 && q.yaw - p.yaw < 2.2 && Math.abs(q2.yaw - q.yaw) < 0.02, 'one push: a bend, and straight on ' + (q.yaw - p.yaw).toFixed(2)); assert.ok(q2.wind > 0.9, 'the wind is kept');
    await b.evaluate('(__wb.tp(0, 160, -400, 0, 0), 1)'); x = 20; await M('mouseMoved'); await sleep(2600); const n0 = (await P()).n.loop, t0 = Date.now(), x0 = x; let done = false; while (Date.now() - t0 < 4600 && !done) { x = Math.min(1910, x0 + (Date.now() - t0) * 0.42); await M('mouseMoved'); await sleep(12); done = await b.evaluate(`window.__n.loop > ${n0}`); }
    assert.ok(done, 'a hand that keeps pushing closes a ring of wind'); await hit('left'); await sleep(1500); p = await P(); assert.ok(!p.go && p.v < 2, 'the next click stops her'); ok('left button: ahead and stop; the hand bends her way, climbs, dives and closes a ring of wind');

    await home(); await sleep(1800); await b.evaluate('(__wb.tp(0, 78, 30, 0, 0), 1)'); await sleep(400); await hit('left'); await b.waitFor(`__wb.sim().phase === 'fight'`, { timeout: 8000 }); await b.waitFor('__wb.sim().p.speed < 1', { timeout: 4000 }); assert.equal(await b.evaluate('__wb.sim().duel.state'), 'intro'); // through the gate: she stops and listens to the four strokes
    for (let i = 0; i < 90 && await b.evaluate(`__wb.sim().duel.state === 'intro'`); i++) { if (await b.evaluate('!!__wb.sim().duel.lesson')) await hit('left', 40); await sleep(300); }
    await sleep(1300); p = await P(); assert.ok(p.go && p.v > 15, 'the lesson over, she flies on by herself ' + JSON.stringify(p)); const s0 = p.n.strike; for (let i = 0; i < 4; i++) { await hit('left'); await sleep(330); } p = await P(); assert.ok(p.n.strike >= s0 + 4 && p.go, 'the left button is the beat, she flies on');
    await b.evaluate('(__wb.sim().p.inv = 60, 1)'); await press('right'); await sleep(700); q = await P(); assert.ok(q.lock && q.v < 9, 'right button held: focus'); await move(170, 0); await sleep(600); p = await P(); const far = Math.hypot(p.x - q.x, p.z - q.z); assert.ok(far > 1 && far < 5, '170 px of the hand move her ' + far.toFixed(1) + ' m'); const d0 = p.n.dash; await M('mouseWheel', { deltaX: 0, deltaY: 100 }); await sleep(250); p = await P(); assert.equal(p.n.dash, d0 + 1, 'a flick of the wheel: a dash');
    await lift('right'); await sleep(900); p = await P(); assert.ok(p.go && p.v > 15, 'let go: on again'); await b.evaluate('(__wb.sim().p.charge = 2, 1)'); const b0 = p.n.bomb; await hit('middle'); await sleep(200); assert.equal((await P()).n.bomb, b0 + 1, 'the wheel pressed: the bell'); ok('a duel with one hand: the beat, focus and the hand that moves her, the dash, the bell');

    await b.evaluate('(document.exitPointerLock(), 1)'); await b.waitFor(`__wb.state() === 'paused' && ${visible('#resume')}`, { timeout: 3000 }); await click(b, '#resume'); await b.waitFor(`__wb.state() === 'playing' && WB.input.locked()`, { timeout: 5000 }); await sleep(1200); p = await P(); assert.ok(p.go && p.v > 15, 'behind the pause she flies on ' + JSON.stringify(p));
    assert.deepEqual(b.errors, []); ok('Esc lets the pointer go and pauses once; back in play it is caught again and she flies on');
  } finally { await b.close(); }
}

const t0 = Date.now();
console.log(`browser test: ${page}`);
try {
  const only = process.env.WB_ONLY; // [ui2] WB_ONLY=ui2 runs one part alone (a timing check that failed under load is re-run alone)
  let info = { gl: true, quality: '-' };
  if (!only || only === 'desktop') info = await desktop();
  if (!only || only === 'music') await music(); // [audio]
  if (!only || only === 'mobile') await mobile();
  if (!only || only === 'ui2') await ui2(); // [ui2]
  if (!only || only === 'library') await library(); // [play] 8
  if (!only || only === 'door') await door(); // [door] 8q
  if (!only || only === 'guide') await guide(); // [guide] 8q
  if (!only || only === 'arts') await artsFx(); // [arts] 8r
  if (!only || only === 'near') await nearGround(); // [near] 8r
  if (!only || only === 'touch') await touchWorld(); // [touch] 8r
  if (!only || only === 'first15') await firstQuarter(); // [first15] 8s
  if (!only || only === 'mouse') await mouseAlone(); // [orch] 9
  console.log(`PASS ${page} (${step} checks, view: ${info.gl ? 'WebGL2 ' + info.quality : '2D fallback'}, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(0);
} catch (e) {
  console.error(`FAIL at step ${step + 1}: ${e.message}`);
  process.exit(1);
}
