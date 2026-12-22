/* WB.teach — the first three minutes (owner: ui): each action is taught ONCE, at the moment it first becomes possible, by ONE
   slip (#teach) that shows the control (key caps · the pad's button · the touch ring's character) and three or four words. The
   slip leaves when she has DONE the thing and never comes back: done ids go to settings.taught (saved). [guide] A lesson of a place leaves with the
   place; what she may leave alone (thread map road folds …) is said for 12 s, three times at most.
   The sim keeps saying what it says (tell); lines this system owns (hint.strike, hint.cancel …) are shown here instead.
   A: update(sim, o) per frame (WB.hud calls it) · done(action) (WB.input use(): move updown look shoot focus dash bomb map) ·
      owns(noteText) → bool · showing() → bool · reset() · current() → id | null · skip(ids) · STEPS (the order). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);

// id · words · controls {key: caps, mouse: parts of a mouse ('mL' …) or caps, pad: buttons, touch: rings ('stick' = the drawn stick)} · hold (the press is held). A line `<text>.m` is said instead of `<text>` to a hand on the mouse.
const STEPS = [
  { id: 'move', text: 'teach.move', key: ['W', 'A', 'S', 'D'], mouse: ['mL'], pad: ['stick'], touch: ['stick'], done: ['move'] },
  { id: 'climb', text: 'teach.climb', key: ['空格', 'C'], mouse: ['mV'], pad: ['A', 'B'], touch: ['升', '降'], done: ['updown'] },
  { id: 'look', text: 'teach.look', key: ['←', '→'], mouse: ['mV'], pad: ['R'], touch: ['stick'], done: ['look'] }, // [ui2] 7b: turning was never taught
  { id: 'foldworld', text: 'teach.foldworld', key: ['E'], mouse: ['mM', '/', 'E'], pad: ['Y'], touch: ['铃'], done: ['bomb'] }, // [arts] a fold out in the world · [first15] so high in the list: it is possible only after a win, and what she has just been taught is tried before the red thread and the map are explained
  { id: 'thread', text: 'teach.thread', key: ['T'], pad: ['▼'], touch: ['引'], done: ['thread'] }, // [guide] once the first step is behind her
  { id: 'ride', text: 'teach.ride', key: ['W'], mouse: [], pad: ['stick'], touch: ['stick'], hold: true },
  { id: 'skim', text: 'teach.skim', key: ['W'], mouse: ['mV'], pad: ['stick'], touch: ['stick'], ev: ['bell', 'bell.ring'] },
  { id: 'loop', text: 'teach.loop', key: ['W', 'A'], mouse: ['mV'], pad: ['stick'], touch: ['stick'], ev: ['loop'] },
  { id: 'focus', text: 'teach.focus', key: ['Shift'], mouse: ['mR'], pad: ['LT'], touch: ['慢'], hold: true, done: ['focus'] },
  { id: 'map', text: 'teach.map', key: ['M'], pad: ['Back'], touch: ['图'], done: ['map'] },
  { id: 'gate', text: 'teach.gate', key: [], pad: [], touch: [] },
  { id: 'pick', text: 'teach.pick', key: ['Shift'], mouse: ['mR'], pad: ['LT'], touch: ['慢'], hold: true }, // [ui2] 7b: one thing a slip — asking for another piece comes after the first duel
  { id: 'shoot', text: 'teach.shoot', key: ['Z', '/', 'L'], mouse: ['mL'], pad: ['RT'], touch: ['射'], hold: true, done: ['shoot'], duel: true },
  { id: 'strike', text: 'teach.strike', key: ['Z', '/', 'L'], mouse: ['mL'], pad: ['RT'], touch: ['射'], ev: ['strike:miao', 'strike:zhun'], duel: true, owns: 'hint.strike' },
  { id: 'cancel', text: 'teach.cancel', key: ['Z', '/', 'L'], mouse: ['mL'], pad: ['RT'], touch: ['射'], hold: true, duel: true, owns: 'hint.cancel' }, // [first15] done when she has HELD it for a second: a tap on the beat scatters shots too, so the one word that says 'hold' was gone in a fifth of a second
  { id: 'skimhit', text: 'teach.skimhit', key: ['W'], mouse: ['mV'], pad: ['stick'], touch: ['stick'], ev: ['skim', 'skim.body'], duel: true, owns: 'hint.skim' },
  { id: 'ring', text: 'teach.ring', key: ['W', 'A'], mouse: ['mV'], pad: ['stick'], touch: ['stick'], ev: ['loop'], duel: true, owns: 'hint.loop' },
  { id: 'bellwave', text: 'teach.bellwave', key: ['W'], mouse: ['mV'], pad: ['stick'], touch: ['stick'], ev: ['bell.ring'], duel: true }, // [first15] said where it is of use: a bell that has rung, near her, in a duel (it used to be told after the first two bells, to somebody who had never seen a duel)
  { id: 'aim', text: 'teach.aim', key: ['Shift'], mouse: ['mR'], pad: ['LT'], touch: ['慢'], hold: true, done: ['focus'], duel: true }, // [ui2] 7b: 凝 in a duel
  { id: 'dash', text: 'teach.dash', key: ['X'], mouse: ['mW'], pad: ['X'], touch: ['闪'], done: ['dash'], duel: true },             // [ui2] 7b
  { id: 'bomb', text: 'teach.bomb', key: ['E'], mouse: ['mM', '/', 'E'], pad: ['Y'], touch: ['铃'], done: ['bomb'], duel: true },
  { id: 'road', text: 'teach.road', key: ['J'], pad: ['▲'], touch: ['记'], done: ['journal'] }, // [guide] after the first win: the page 路 shows how far she has come
  { id: 'folds', text: 'teach.folds', key: ['K'], pad: ['▲'], touch: ['记'] },                 // [arts] the first crease that can be folded
  { id: 'foldnext', text: 'teach.foldnext', key: ['Q'], pad: ['◀', '▶'], touch: ['⟳'], done: ['fold'] }, // [arts] the first fold of a keeper
];
const BY = {}; for (const s of STEPS) BY[s.id] = s;
const OWNED = []; // texts of the sim's lines this system shows instead
let host = null, slip = null, cur = null, taught = null, off = false, straightT = 0, fightT = 0, leaving = false, hookOn = false, devShown = '', fireT = 0;
const doneNow = new Set(); // ids finished this session before the settings were read

function settings() { return (WB.game && WB.game.settings && WB.game.settings()) || null; }
function list() {
  if (taught) return taught;
  const st = settings(); taught = new Set(st && Array.isArray(st.taught) ? st.taught : []);
  for (const id of doneNow) taught.add(id);
  return taught;
}
function persist() {
  const st = settings(); if (!st || off) return;
  st.taught = [...list()]; if (WB.save && WB.save.saveSettings) WB.save.saveSettings(st);
}
function finish(id) {
  if (!id) return;
  const L = list(); if (L.has(id)) return;
  L.add(id); doneNow.add(id); persist();
  if (cur === id) leave();
}
/** Skip (mark done) a list of ids — a returning player who has already flown. */
function skip(ids) { for (const id of ids) { const L = list(); if (!L.has(id)) { L.add(id); doneNow.add(id); } } persist(); }

function leave() {
  if (!slip || leaving) return;
  leaving = true; const s = slip;
  s.classList.add('out');
  setTimeout(() => { if (s.parentNode) s.parentNode.removeChild(s); if (slip === s) { slip = null; cur = null; host.hidden = true; } leaving = false; }, WB.ui.reduced() ? 10 : 320);
}
function controls(row, caps, hold) {
  const box = WB.ui.el('span', 'keys');
  for (const c of caps) {
    if (c === '/') { box.appendChild(WB.ui.el('small', 'or', T('teach.or'))); continue; } // [orch] 8t either key
    if (c === 'stick') { const s = WB.ui.el('i', 'stickd'); s.setAttribute('aria-label', T('touch.stick')); box.appendChild(s); continue; }
    if (dev() === 'touch') { const bell = c === '铃' ? document.querySelector('#touch [data-tap=bomb]') : null; box.appendChild(WB.ui.el('i', 'padb', (bell && bell.textContent.trim()) || c)); continue; } // [first15] that button carries the sign of the fold she wears: the slip said 铃 and there was no such button
    if (dev() === 'pad') { box.appendChild(WB.ui.el('i', 'padb', c)); continue; }
    box.appendChild(WB.ui.cap(c));
  }
  if (hold && caps.length) box.appendChild(WB.ui.el('small', 'slip-sub hold', T('teach.hold')));
  row.appendChild(box);
}
const dev = () => (WB.input && WB.input.device ? WB.input.device() : 'key');
const capsOf = (st, which) => { const d = dev(); return d === 'touch' ? st[which === 'sub' ? 'subTouch' : 'touch'] : d === 'pad' ? st[which === 'sub' ? 'subPad' : 'pad'] : (d === 'mouse' && which !== 'sub' && st.mouse) || st[which === 'sub' ? 'subKey' : 'key']; };
const line = (k) => (dev() === 'mouse' && WB.text.table[k + '.m'] !== undefined ? T(k + '.m') : T(k));
function show(id) {
  const st = BY[id]; if (!st) return;
  if (slip) { slip.remove(); slip = null; }
  if (cur !== id) shownT = goneT = 0; // [guide]
  cur = id; leaving = false; devShown = dev();
  const s = WB.ui.el('div', 'slip-t teach'); s.dataset.teach = id;
  controls(s, capsOf(st) || [], st.hold);
  const sim0 = id === 'bomb' && WB.game && WB.game.sim ? WB.game.sim() : null; // [arts] the charm answers with the fold she carries
  const simF = id === 'foldworld' && WB.game && WB.game.sim ? WB.game.sim() : null, worn = simF && simF.arts ? simF.arts.worn : ''; // [first15] by its name: she has just been taught it
  s.appendChild(WB.ui.el('span', 'slip-line', worn && worn !== 'bell' ? T('teach.foldtry', T('fold.' + worn)) : sim0 && sim0.arts && sim0.arts.worn !== 'bell' ? T('teach.fold') : line(st.text)));
  if (st.sub) { const r = WB.ui.el('div', 'teach-sub'); controls(r, capsOf(st, 'sub') || [], true); r.appendChild(WB.ui.el('span', 'slip-line', T(st.sub))); s.appendChild(r); }
  host.textContent = ''; host.appendChild(s); host.hidden = false; slip = s;
  WB.ui.sound('ui.toast');
}

// ------------------------------------------------------------------ when each moment becomes possible
const near = (P, q, r) => { const dx = q.x - P.x, dy = q.y - P.y, dz = q.z - P.z; return dx * dx + dy * dy + dz * dz < r * r; };
function possible(id, sim) {
  const p = sim.p, P = p.pos, W = WB.world, fight = sim.phase === 'fight', D = sim.duel;
  const riding = !!(p.windOn || p.lane) || (p.wind || 0) > 0.6;
  switch (id) {
    case 'move': return !fight;
    case 'climb': return !fight && list().has('move');
    case 'look': return !fight && list().has('climb'); // [ui2]
    case 'thread': return !fight && list().has('look') && !!(WB.quest && sim.quest && WB.questUi) && sim.quest.step !== 'home.rise' && WB.questUi.mode() !== 'off'; // [guide]
    case 'ride': return !fight && straightT > 1.2;
    case 'skim': if (fight || !riding) return false; for (const b of W.bells) if (!sim.visited.has(b.id) && near(P, b.pos, 80)) return true; return false;
    case 'loop': if (fight || !W.patches) return false; for (const pa of W.patches) if (!sim.lit.has(pa.id) && near(P, pa.pos, 70)) return true; return false;
    case 'focus': if (fight) return false; for (const n of W.npcs) if (near(P, n.pos, 30) && !(WB.quest && WB.quest.present && !WB.quest.present(sim, n))) return true; for (const n of W.notes) if (!sim.found.has(n.id) && near(P, n.pos, 30)) return true; return false;
    case 'map': return !fight && sim.visited.size > 0;
    case 'gate': if (fight) return false; for (const g of W.gates) if (!sim.won.has(g.id) && Math.hypot(g.arena.x - P.x, g.arena.z - P.z) < g.trigger + 120 && (!WB.sim.gateReady || WB.sim.gateReady(g))) return true; return false;
    case 'pick': if (fight || !sim.won.size) return false; for (const g of W.gates) { const d = Math.hypot(g.arena.x - P.x, g.arena.z - P.z); if (d > g.trigger && d < g.trigger + 45 && Math.abs(P.y - g.arena.y) < 90 && (!WB.sim.gateReady || WB.sim.gateReady(g))) return true; } return false; // [ui2]
    case 'shoot': return fight && D && D.state === 'play';
    // [ui2] 7b: the duel's moments come one at a time, each when its time and state allow — not each waiting for the one before
    case 'strike': return fight && fightT > 6 && list().has('shoot');
    case 'cancel': return fight && fightT > 12 && list().has('strike');
    case 'skimhit': return fight && fightT > 16 && riding && list().has('shoot');
    case 'ring': return fight && fightT > 22 && riding && list().has('shoot');
    case 'bellwave': if (!fight || fightT < 40 || !riding || !list().has('strike')) return false; for (const b of W.bells) if (sim.visited.has(b.id) && near(P, b.pos, 95)) return true; return false; // [first15]
    case 'aim': return fight && fightT > 28 && list().has('shoot') && !riding;
    case 'dash': return fight && fightT > 34 && list().has('shoot') && dense(sim, 14, 6);
    case 'road': return !fight && !!(WB.road && sim.quest) && sim.won.size > 0; // [guide]
    case 'folds': return !fight && !!(WB.folds && sim.arts) && sim.visited.size > 1 && list().has('map') && !!WB.folds.ready(); // [arts]
    case 'foldnext': return !fight && !!(WB.folds && sim.arts) && sim.won.size > 1 && list().has('foldworld'); // [first15] (with two folds in hand there is something to change to)
    case 'foldworld': return !fight && !!(WB.folds && sim.arts) && sim.won.size > 0 && sim.arts.worn !== 'bell' && !(sim.arts.cool > 0); // [first15] what a keeper has just taught is tried on the way out, before any page is opened
    case 'bomb': return fight && list().has('shoot') && (p.charge | 0) > 0 && dense(sim, 18, 12); // the first charm, when a wave would be worth it
  }
  return false;
}
/** [first15] 弦月's four strokes are running (docs/api/score.md). */
const beatLesson = (sim) => !!(sim.duel && sim.duel.lesson && sim.duel.lesson.phase !== 'done');
/** n bullets of hers within r m of the traveller (a wave / a dash would be worth it). */
function dense(sim, r, n) {
  const E = sim.enemy, P = sim.p.pos; if (!E || !E.length) return false;
  let k = 0; const r2 = r * r;
  for (let i = 0; i < E.length; i++) { const e = E[i]; if (!e || e.dead || !e.p) continue; const dx = e.p.x - P.x, dy = e.p.y - P.y, dz = e.p.z - P.z; if (dx * dx + dy * dy + dz * dz < r2 && ++k >= n) return true; }
  return false;
}
// a moment is "done" by an action (input), an event, or a state
function doneByState(id, sim) {
  const p = sim.p;
  if (id === 'ride') return !!(p.windOn || p.lane) || (p.wind || 0) > 0.7;
  if (id === 'focus') return !!sim.talk;
  if (id === 'gate') return sim.phase === 'fight';
  if (id === 'folds') return !!(sim.arts && sim.arts.learned.size); // [arts]
  if (id === 'pick') return !!(WB.select && WB.select.isOpen && WB.select.isOpen()); // [ui2]
  return false;
}
// ------------------------------------------------------------------ [ui2] 7b: a movement's hint (event "hint") is a slip of this system
// Said when the duel says it (and again when it fires again); it leaves when she has done what it asks — an event of the verb it
// names, or her damage landing again (she found the answer) — or when the movement ends. Never saved: it may come back.
const HINTV = [[/绕|圈|环/, ['loop']], [/掠|擦/, ['skim', 'skim.body', 'bell']], [/拍/, ['strike:miao', 'strike:zhun']], [/铃/, ['bell', 'bomb']]];
let hint = null; // {text, evs[], dmgT, focus, t}
function showHint(sim) {
  const raw = sim && sim.note ? String(sim.note) : '', text = WB.text.name(raw); if (!text) return; // [bugs] in the page's language (the hud asks owns() with that text); the verbs are read off the original
  const evs = []; for (const [re, e] of HINTV) if (re.test(raw)) evs.push(...e);
  hint = { text, evs, dmgT: sim.duel && typeof sim.duel.dmgT === 'number' ? sim.duel.dmgT : 0, focus: /凝神/.test(raw), t: 0 };
  if (slip) { slip.remove(); slip = null; }
  cur = 'hint'; leaving = false; devShown = dev();
  const s = WB.ui.el('div', 'slip-t teach hint'); s.dataset.teach = 'hint';
  if (hint.focus) controls(s, capsOf(BY.aim) || [], true);
  s.appendChild(WB.ui.el('span', 'slip-line', text));
  host.textContent = ''; host.appendChild(s); host.hidden = false; slip = s;
  WB.ui.sound('ui.toast');
}
function hintDone() { if (cur === 'hint') { hint = null; leave(); } else hint = null; }
function onEvent(ev) {
  if (off) return;
  const s = String(ev), id = s.split(':')[0];
  if (id === 'lesson.done') { const g = WB.game && WB.game.sim ? WB.game.sim() : null, q = g && g.duel && g.duel.lesson; skip(q && q.good >= 2 ? ['shoot', 'strike'] : ['shoot']); } // [first15] 弦月 has just taught exactly that: the two slips flashed by in a fifth of a second
  if (s === 'hint') { const sim = WB.game && WB.game.sim ? WB.game.sim() : null; if (sim && sim.phase === 'fight') showHint(sim); return; }
  if (hint && cur === 'hint') { if (id === 'song.end' || id === 'win' || id === 'retreat' || id === 'fall') { hintDone(); return; } for (const e of hint.evs) if (e === s || e === id || (e.indexOf(':') > 0 && s.indexOf(e) === 0)) { hintDone(); return; } }
  for (const st of STEPS) {
    if (!st.ev || list().has(st.id)) continue;
    for (const e of st.ev) if (e === s || e === id || (e.indexOf(':') > 0 && s.indexOf(e) === 0)) { if (cur === st.id || possibleCache[st.id] || (st.duel && fightT > 0)) finish(st.id); break; } // [first15] what she already does in a duel is not taught there: the slip came and was gone again in a fifth of a second
  }
}
const possibleCache = {};
const FIRST = new Set(['move', 'climb', 'look']); // [first15] how one flies may stand beside the sentence that says where to; everything else waits until nobody is saying anything
const quietNow = () => !((WB.scoreUi && WB.scoreUi.offering && WB.scoreUi.offering()) || (WB.questUi && WB.questUi.speaking && WB.questUi.speaking()) || (WB.ui.toasting && WB.ui.toasting()) || (WB.hud && WB.hud.noteShown && WB.hud.noteShown()));
const AT_WILL = new Set(['thread', 'map', 'road', 'folds', 'foldnext', 'foldworld', 'pick']), rest = {}, said = {}; let shownT = 0, goneT = 0; // [guide]

// ------------------------------------------------------------------ per frame
let frame = 0, acc = 0;
function update(sim, o) {
  if (!host) {
    host = document.getElementById('teach'); if (!host) return;
    off = document.body.classList.contains('shot');
    for (const st of STEPS) if (st.owns) OWNED.push(T(st.owns));
    OWNED.push(T('hint.wind'));
  }
  if (!hookOn && WB.game && WB.game.on) { WB.game.on(onEvent); hookOn = true; }
  if (off || !sim || !sim.p) return;
  const state = WB.game && WB.game.state ? WB.game.state() : 'playing';
  if (state !== 'playing') return;
  const p = sim.p, fight = sim.phase === 'fight';
  // flying straight: horizontal speed and a steady heading
  const hv = p.vel ? Math.hypot(p.vel.x, p.vel.z) : 0;
  const dt = o && o.dt > 0 ? Math.min(0.1, o.dt) : 1 / 60; acc += dt; // [bugs] real seconds (the shell says how long the frame was): at 120 frames a second every lesson left after half its time
  straightT = hv > 9 && Math.abs(p.turn || 0) < 0.5 ? straightT + dt : Math.max(0, straightT - 2 * dt);
  fightT = fight ? fightT + dt : 0; fireT = fight && WB.input && WB.input.shootHeld && WB.input.shootHeld() ? fireT + dt : 0; if (fireT > 0.9) finish('cancel');
  if ((frame++ & 7) !== 0) return; // decide 7.5×/s
  const dt8 = acc; acc = 0;
  const L = list();
  for (const st of STEPS) if (rest[st.id] > 0) rest[st.id] -= dt8; // [guide]
  if (!fight && WB.questUi && WB.questUi.busy()) return; // [guide] someone is speaking, or an act's sheet stands: one thing at a time
  if (cur === 'hint') { // [ui2]
    const D = sim.duel;
    if (!fight || !hint) { hintDone(); return; }
    hint.t += dt8;
    if (D && typeof D.dmgT === 'number' && D.dmgT > hint.dmgT + 0.5 && hint.t > 2) { hintDone(); return; }
    if (hint.focus && (WB.input && WB.input.focusHeld && WB.input.focusHeld()) && hint.t > 2) { hintDone(); return; }
    return;
  }
  if (cur) {
    if (doneByState(cur, sim)) { finish(cur); return; } if (leaving) return; // (it is on its way out)
    // a duel moment never outlives its duel (it comes back the next time); an exploring one waits out the duel
    if (!!BY[cur].duel !== fight || (fight && beatLesson(sim))) { leave(); return; } // [guide] (without the !! every exploring lesson left the moment it came, and came again: it blinked twice a second)
    // [guide] out in the world a lesson belongs to its place: 4 s after the place is behind her it goes, and comes with the next one. What she may just as well
    // leave alone (AT_WILL) is said for 12 s, rests for 80 s, and after three times it counts as said.
    if (fight) { shownT += dt8; if (shownT > 15 && cur !== 'shoot') { rest[cur] = 45; said[cur] = (said[cur] | 0) + 1; if (said[cur] > 3) finish(cur); else leave(); return; } } // [first15] in a duel nothing hangs there for a whole tune
    else {
      shownT += dt8; goneT = possible(cur, sim) ? 0 : goneT + dt8;
      if (goneT > 4) { leave(); return; }
      if (shownT > 12 && AT_WILL.has(cur)) { rest[cur] = 80; said[cur] = (said[cur] | 0) + 1; if (said[cur] > 2) finish(cur); else leave(); return; }
    }
    if (devShown !== dev()) show(cur); // the controls follow the device
    return;
  }
  if (fight && beatLesson(sim)) return; // [first15] 弦月 is teaching the beat: nobody else speaks
  const quiet = fight || quietNow();
  for (const st of STEPS) {
    if (L.has(st.id)) continue;
    const ok = possible(st.id, sim); possibleCache[st.id] = ok;
    if (!ok || rest[st.id] > 0) continue;
    if (doneByState(st.id, sim)) { finish(st.id); continue; }
    if (!quiet && !FIRST.has(st.id)) continue; // [first15]
    show(st.id); break;
  }
}
function done(action) {
  if (off) return;
  for (const st of STEPS) if (st.done && st.done.includes(action) && !list().has(st.id) && (cur === st.id || st.id === 'move' || st.id === 'climb' || st.id === 'map' || st.id === 'road')) finish(st.id);
}
function owns(text) { if (!text || off) return false; if (hint && text === hint.text) return true; for (const t of OWNED) if (t === text) return true; return false; }
function reset() { if (slip) { slip.remove(); slip = null; } cur = null; hint = null; leaving = false; straightT = 0; fightT = 0; if (host) host.hidden = true; taught = null; }

WB.teach = { update, done, owns, reset, skip, showing: () => !!slip, current: () => cur, STEPS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
