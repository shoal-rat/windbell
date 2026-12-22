/* WB.ending — two quiet scenes, each once per save (WB.journal starts them; the journal replays them). [atlas] round 6d.
   (a) 'bells' — the last of the 24 bells: the interface fades, two strips of paper cloud frame the picture like a stage, the
       hours run on to midnight, the camera draws back behind her with the moon over the archipelago, every bell answers in
       turn (sfx `peal`), the barrier's aurora is full (the sim does that at 24/24); then a card with her journey in a few
       plain lines from the journal and one closing sentence. 继续旅行 leaves her in the world.
   (b) 'moon' — the end of the duet on 广寒 (`finale`): a page turns, and the two of them stand at the lip of the island,
       side by side, the moon behind them; one slip.
   (c) 'curtain' [guide] — 谢幕, when the journey is over (the fair, step fair.tree; WB.questUi starts it, the journal's 路 replays it): the
       picture turns slowly round the lantern tree, then one card: the figures step up one after another with the book each comes from,
       her journey in numbers, the closing line.
   Any key or a press held 0.6 s skips to the scroll; Esc / 继续旅行 end it; a resize changes nothing; nothing traps her.
   After (a) the title card and the chart carry a small gold seal (`mark()`).
   A: play('bells'|'moon', {replay?}) · active() · end() · mark() · stats {frames}
   docs/api/atlas.md */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
let cur = null, layer = null, skipFg = null, scroll = null;

function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
const reduced = () => (WB.ui && WB.ui.reduced ? WB.ui.reduced() : !!(root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
const sound = (n, o) => { if (WB.ui && WB.ui.sound) WB.ui.sound(n); else if (WB.audio && WB.audio.sfx) WB.audio.sfx(n, o); };
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function buildLayer() {
  if (layer) return layer;
  const stage = document.getElementById('stage') || document.body;
  layer = h('div'); layer.id = 'ending'; layer.hidden = true; layer.setAttribute('aria-live', 'polite');
  layer.appendChild(h('div', 'atl-veil'));
  for (const side of ['top', 'low']) { const b = h('div', 'atl-bar ' + side); layer.appendChild(b); if (WB.ui && WB.ui.paperBg) WB.ui.paperBg(b, 'bar' + side, 0, 0, { kind: 'leaf', top: true, print: false }); } // [orch] 8: the stage's edge
  const skip = h('p', 'atl-skip'); const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  const bg = document.createElementNS(NS, 'circle'); bg.setAttribute('class', 'bg'); bg.setAttribute('cx', 12); bg.setAttribute('cy', 12); bg.setAttribute('r', 9);
  skipFg = document.createElementNS(NS, 'circle'); skipFg.setAttribute('class', 'fg'); skipFg.setAttribute('cx', 12); skipFg.setAttribute('cy', 12); skipFg.setAttribute('r', 9); skipFg.setAttribute('stroke-dasharray', '56.5'); skipFg.setAttribute('stroke-dashoffset', '56.5');
  svg.append(bg, skipFg); skip.append(svg, h('span', '', T('ending.skip')));
  layer.appendChild(skip);
  stage.appendChild(layer);
  // hold any key / a press 0.6 s → skip to the scroll (the scroll's own buttons and Esc work as usual)
  root.addEventListener('keydown', (e) => { if (!cur || cur.scrolled) return; if (!e.repeat && cur.holdAt < 0) cur.holdAt = performance.now(); e.preventDefault(); e.stopImmediatePropagation(); }, true);
  root.addEventListener('keyup', () => { if (cur) cur.holdAt = -1; }, true);
  root.addEventListener('pointerdown', () => { if (cur && !cur.scrolled) cur.holdAt = performance.now(); }, true);
  for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, () => { if (cur) cur.holdAt = -1; });
  return layer;
}
/** [guide] 谢幕: everybody who sat under the lantern tree, one after another, each with the book they step out of; she comes last. */
const CAST = ['xianyue', 'liezi', 'xiang', 'luoshen', 'fengbo', 'shangui', 'tiye', 'zhinu', 'niulang', 'huxian', 'jingwei', 'qingnu', 'houyi', 'change', 'wugang', 'yutu'];
function curtain(body) {
  const A = WB.atlas, sim = WB.game && WB.game.sim ? WB.game.sim() : null, st = WB.journal ? WB.journal.store() : A.empty(), s = A.summary(A.view(sim || {}), st), q = sim && sim.quest, F = WB.figure;
  body.appendChild(h('p', 'cu-lead', T('curtain.lead')));
  const row = h('div', 'cu-row'), wear = q && q.wear && WB.road ? WB.road.dyes(q.wear) : null, step = 0.42;
  CAST.concat('traveller').forEach((who, i) => {
    const me = who === 'traveller', it = h('figure', 'cu-f' + (me ? ' me' : '')); it.style.animationDelay = (0.5 + i * step).toFixed(2) + 's';
    if (F && F.has(who)) it.appendChild(F.person(who, { w: 76, h: 112, crop: 'full', coat: me ? wear : null, paper: me && q ? q.wear : '' }));
    const c = h('figcaption'); c.append(h('b', '', me ? T('curtain.you') : WB.text.name(A.keeperName(who))), h('small', '', T(me ? 'curtain.you.d' : 'curtain.' + who))); it.appendChild(c); row.appendChild(it);
  });
  body.appendChild(row);
  const min = s.minutes, flown = min >= 60 ? T('ending.hours', A.cn(Math.floor(min / 60)), A.cn(min % 60)) : T('ending.minutes', A.cn(Math.max(1, min)));
  const sent = q ? Object.keys(q.err).filter((k) => q.err[k] === 2).length : 0, of = WB.quest && WB.quest.ERRANDS ? WB.quest.ERRANDS.length : 10, num = h('dl', 'cu-num');
  for (const [k, v] of [['time', T('curtain.days', flown, A.cn(s.days))], ['bells', s.bells + ' / ' + s.bellsAll], ['words', sent + ' / ' + of], ['tunes', String(s.he + s.po + s.gu)], ['notes', s.notes + ' / ' + s.notesAll]]) { const d = h('div'); d.append(h('dt', '', T('curtain.' + k)), h('dd', '', v)); num.appendChild(d); }
  const t1 = 0.7 + (CAST.length + 1) * step; num.style.animationDelay = t1 + 's'; body.appendChild(num);
  const end = h('p', 'close', T('fair.end')); end.style.animationDelay = (t1 + 0.8) + 's'; body.appendChild(end);
}
function journey(kind) {
  const A = WB.atlas, sim = WB.game && WB.game.sim ? WB.game.sim() : null, st = WB.journal ? WB.journal.store() : A.empty();
  const s = A.summary(A.view(sim || {}), st);
  if (kind === 'moon') return [T('ending.moon.line')];
  const min = s.minutes, flown = min >= 60 ? T('ending.hours', A.cn(Math.floor(min / 60)), A.cn(min % 60)) : T('ending.minutes', A.cn(Math.max(1, min)));
  const out = [T('ending.flown', flown, A.cn(s.days)), T('ending.bells'), T('ending.notes', A.cn(s.notes), A.cn(s.people))];
  if (s.he + s.po + s.gu) out.push(T('ending.seals', A.cn(s.he), A.cn(s.po), A.cn(s.gu)));
  return out;
}
/** Start a scene. kind 'bells' | 'moon'. o.replay: from the journal (the world is left exactly as it was). */
const NORTH = Math.atan2(0.12, 0.90); // the moon's azimuth; it stands 24.8° high (src/render/sky-day.js MOON)
/** [orch] 8: the last scene is staged: both at the lip of 广寒, the camera below them out over the edge, looking north into the moon. */
function stageMoon(sim) {
  const W = WB.world, n = (W.npcs || []).find((q) => q.id === 'moon.change'); if (!n || !sim || !sim.p) return null;
  const p = sim.p, isl = W.get('island', n.island), x = n.pos.x + 2.3, z = n.pos.z + 0.3, top = isl ? W.sample(isl, x, z, {}).top : n.pos.y;
  const keep = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, time: sim.time };
  p.pos.x = x; p.pos.y = top + 1.35; p.pos.z = z; p.vel.x = p.vel.y = p.vel.z = 0; p.yaw = Math.PI - 0.12; p.pitch = 0; p.speed = 0;
  if (sim.boss && sim.boss.pos && sim.gate && sim.gate.boss === 'change') { const b = sim.boss; b.pos.x = n.pos.x; b.pos.y = n.pos.y + 1; b.pos.z = n.pos.z; if (b.vel) b.vel.x = b.vel.y = b.vel.z = 0; }
  return keep;
}
function play(kind, o) {
  if (cur) return false;
  o = o || {};
  const G = WB.game; if (!G) return false;
  buildLayer();
  const sim = G.sim && G.sim();
  cur = { kind, t0: performance.now(), holdAt: -1, scrolled: false, raf: 0, pealAt: [], sim, replay: !!o.replay, keep: null, hour: sim ? sim.time : 0, open: false, dur: kind === 'moon' ? 10 : kind === 'curtain' ? 3.4 : 15, frames: 0, cam: { yaw: 0, pitch: 0, dist: 10, fov: 0.94, focus: kind === 'moon' ? 0.3 : 0.12 } };
  if (WB.map && WB.map.isOpen && WB.map.isOpen()) WB.map.toggle(false);
  if (WB.journal && WB.journal.isOpen && WB.journal.isOpen()) WB.journal.close();
  if (G.pauseFor) G.pauseFor('ending');
  document.body.classList.add('atl-ending');
  layer.hidden = false; layer.className = kind; void layer.offsetWidth; layer.classList.add('on');
  // every bell answers in turn: the peal, and the moon's own cadence for (b)
  cur.pealAt = kind === 'bells' ? [2.2] : kind === 'curtain' ? [0.8] : [1.6];
  if (kind === 'moon') cur.keep = stageMoon(sim);
  const loop = () => {
    if (!cur) return;
    cur.frames++;
    let t = (performance.now() - cur.t0) / 1000;
    // (b) the page is turned once the island is built (at most 4 s); the scene's clock starts then
    if (!cur.open) {
      let idle = true; try { idle = !WB.view || !WB.view.idle || !!WB.view.idle(); } catch (e) { /* no view */ }
      if (cur.kind !== 'moon' || (cur.frames > 6 && t > 0.7 && idle) || t > 4) { cur.open = true; if (cur.kind === 'moon') { cur.t0 = performance.now() - 700; t = 0.7; } layer.classList.add('open'); }
      else { t = 0; }
    }
    const rm = reduced();
    if (cur.sim) { // the hours: (a) run on to midnight, (b) are midnight. The world is held, so only the picture reads them
      if (cur.kind === 'moon') cur.sim.time = 0.02;
      else if (cur.kind === 'bells') { const d = 1.01 - (((cur.hour % 1) + 1) % 1); cur.sim.time = (cur.hour + d * (rm ? 1 : ease((t - 0.6) / 5))) % 1; }
    }
    // the camera: orbit round her, pitch > 0 looks up. One object, mutated (no per-frame allocation); fov in radians
    if (G.photo) {
      const o = cur.cam;
      if (cur.kind === 'bells') { const u = ease(t / 13); o.yaw = NORTH + (rm ? 0.1 : -0.42 + 0.6 * u); o.pitch = 0.04 - 0.09 * u; o.dist = 9 + 37 * u; o.fov = (54 + 8 * u) * Math.PI / 180; }
      else if (cur.kind === 'curtain') { const u = ease(t / 60); o.yaw = (cur.sim && cur.sim.p ? cur.sim.p.yaw : 0) + 0.35 + (rm ? 0 : 0.9 * u); o.pitch = -0.1; o.dist = 15 + 3 * u; o.fov = 56 * Math.PI / 180; } // [guide] round the lantern tree, slowly
      else { const u = ease(t / 9); o.yaw = NORTH + (rm ? 0.1 : 0.2 - 0.14 * u); o.pitch = 0.03; o.tilt = 0.12 + 0.05 * u; o.dist = 11.5 + 2 * u; o.fov = (54 + 4 * u) * Math.PI / 180; } // low behind them, looking up: a pitched orbit would dig into the ground
      if (cur.frames === 1) G.photo(o);
    }
    while (cur.pealAt.length && t >= cur.pealAt[0]) { cur.pealAt.shift(); sound(cur.kind === 'bells' ? 'peal' : 'finale'); }
    // skip: held 0.6 s
    const held = cur.holdAt >= 0 ? (performance.now() - cur.holdAt) / 600 : 0;
    if (skipFg) skipFg.setAttribute('stroke-dashoffset', (56.5 * (1 - Math.min(1, held))).toFixed(1));
    if (!cur.scrolled && (t >= cur.dur || held >= 1)) { try { showScroll(); } catch (e) { console.error('ending', e); end(); return; } } // [bugs] a scroll that does not open must not hold the world for ever
    cur.raf = requestAnimationFrame(loop);
  };
  cur.raf = requestAnimationFrame(loop);
  return true;
}
function showScroll() {
  if (!cur || cur.scrolled) return;
  cur.scrolled = true;
  if (layer) layer.classList.add('scrolled');
  const kind = cur.kind, stage = document.getElementById('stage') || document.body;
  const onClose = () => end();
  const head = T(kind === 'moon' ? 'ending.moon.title' : kind === 'curtain' ? 'curtain.title' : 'ending.title');
  if (WB.ui && WB.ui.card) scroll = WB.ui.card('endscroll', { kind: kind === 'moon' ? 'slip' : 'scroll', title: head, host: stage, onClose });
  else { // [atlas] until WB.ui.card
    scroll = h('div', 'wcard scroll'); scroll.id = 'endscroll'; const pp = h('div', 'paper'); pp.appendChild(h('h2', 'wcard-title', T('ending.title'))); scroll.body = h('div', 'wcard-body'); pp.appendChild(scroll.body); scroll.appendChild(pp); stage.appendChild(scroll);
    scroll._o = {}; scroll.isOpen = () => !scroll.hidden;
    scroll.open = () => { scroll.hidden = false; return scroll; }; scroll.close = () => { scroll.hidden = true; if (scroll._o.onClose) scroll._o.onClose(); return scroll; };
  }
  scroll._o.onClose = onClose;
  scroll.classList.add('atl-endscroll'); scroll.classList.toggle('atl-curtain', kind === 'curtain');
  const t = scroll.querySelector('.wcard-title'); if (t) t.textContent = head;
  scroll.body.textContent = '';
  if (kind === 'curtain') curtain(scroll.body); // [guide]
  const lines = h('div', 'atl-elines');
  if (kind !== 'curtain') journey(kind).forEach((s, i) => { const p = h('p', '', s); p.style.animationDelay = (0.25 + i * 0.7) + 's'; lines.appendChild(p); });
  if (kind === 'bells') { const p = h('p', 'close', T('ending.close')); p.style.animationDelay = (0.4 + lines.children.length * 0.7) + 's'; lines.appendChild(p); }
  scroll.body.appendChild(lines);
  const row = h('div', 'menu-buttons'); const b = h('button', 'wbtn main', T('ending.continue')); b.type = 'button'; b.id = 'ending-continue';
  b.onclick = () => { scroll.close(); };
  row.appendChild(b); scroll.body.appendChild(row);
  scroll.open(); b.focus({ preventScroll: true });
  if (kind === 'bells') mark();
}
/** The scene is over: the world is hers again. */
function end() {
  if (!cur) return;
  const c = cur; cur = null; cancelAnimationFrame(c.raf);
  const G = WB.game;
  if (G && G.photo) G.photo(null);
  if (c.sim) { // a replay leaves the world exactly as it was; the first time the night stays, and she stays beside 嫦娥
    if (c.replay) c.sim.time = c.hour;
    if (c.keep && c.replay && c.sim.p) { const p = c.sim.p, k = c.keep; p.pos.x = k.x; p.pos.y = k.y; p.pos.z = k.z; p.yaw = k.yaw; p.pitch = k.pitch; }
  }
  if (G && G.pauseFor) G.pauseFor('ending', false);
  document.body.classList.remove('atl-ending');
  if (layer) { layer.className = ''; layer.hidden = true; }
  if (scroll && scroll.isOpen && scroll.isOpen()) { scroll._o.onClose = null; scroll.close(true); scroll._o.onClose = () => end(); }
}
/** After the 24th bell: a small gold seal on the title card (and the chart draws its own). */
function mark() {
  const st = WB.journal && WB.journal.store ? WB.journal.store() : null;
  if (!st || !st.ended.bells) return false;
  const menu = document.getElementById('menu'); if (!menu || menu.querySelector('.atl-endseal')) return true;
  const s = WB.atlas.kit.seal(T('ending.seal'), { size: 34, tone: 'jin', seed: 'endseal' }); s.classList.add('atl-endseal');
  menu.appendChild(s); return true;
}
WB.ending = { play, active: () => !!cur, end, mark, skip: () => showScroll(), stats: () => ({ frames: cur ? cur.frames : 0 }) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
