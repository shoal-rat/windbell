/* WB.game — the page shell: state machine (menu | playing | paused | win), fixed 60 Hz sim loop,
   view selection (WB.view, or the WB.flat top-down fallback), overlays, settings, autosave, debug API.
   Loaded last; boots in WB_MANIFEST.ready.then(). Debug surface: window.__wb (docs/CONTRACT.md §debug).
   [audio] music: the first gesture creates the AudioContext; a director picks what plays (ambient by hour while exploring,
   the duel's track in a fight); every frame WB.beat.slave(sim, WB.audio.time()); shoot presses carry strikeT (song time);
   选曲 sessions (WB.select) start a duel on a chosen track and end on a result card (state 'done'). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const STEP = 1 / 60, MAX_STEPS = 8, AUTOSAVE_S = 30, SNAP_S = 2;
// [ui] the hub exists before boot so modules can subscribe at load time (docs/api/ui.md §hub)
const hubFns = [], held = new Set();
WB.game = WB.game || {};
WB.game.on = function (fn) { if (typeof fn !== 'function') return () => {}; hubFns.push(fn); return () => { const i = hubFns.indexOf(fn); if (i >= 0) hubFns.splice(i, 1); }; };
WB.game.pauseFor = function (reason, on) { if (reason == null) return held.size > 0; if (on === false) held.delete(String(reason)); else held.add(String(reason)); return held.size > 0; };

function boot() {
  const S = WB.sim, W = WB.world, T = WB.text.t, I = WB.input, SV = WB.save, A = WB.audio, H = WB.hud, MP = WB.map;
  const el = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot') === '1', debug = params.get('debug') === '1';
  const touch = (root.matchMedia && matchMedia('(pointer:coarse)').matches) || (navigator.maxTouchPoints || 0) > 0;

  // ---------------------------------------------------------------- text
  document.title = T('ui.title');
  for (const n of document.querySelectorAll('[data-t]')) n.textContent = T(n.dataset.t);
  for (const n of document.querySelectorAll('[data-t-aria]')) n.setAttribute('aria-label', T(n.dataset.tAria));
  { const h1 = document.querySelector('#menu h1'); if (h1 && WB.ui && WB.ui.cutText) WB.ui.cutText(h1, T('ui.brand'), 'brand'); } // [ui] the title hangs on the page as cut-out letters
  if (touch) document.body.classList.add('touch');
  if (shot) document.body.classList.add('shot');
  // [ui] the region's seal on the title leaf
  { const ls = document.querySelector('#menu .leaf-seal'); if (ls && WB.ui) ls.appendChild(WB.ui.seal('风铃', { size: 46, shape: 'square', tone: 'zhu' })); }

  // ---------------------------------------------------------------- settings
  const settings = SV.settings();
  const applyLook = () => { document.body.classList.toggle('calm', !!settings.calm); document.body.classList.toggle('big-text', settings.textSize === 'big'); document.body.classList.toggle('noflash', settings.flash === false); if (WB.camera) WB.camera.near = settings.near || 'near'; }; // [ui]
  applyLook();
  const qParam = SV.QUALITIES.includes(params.get('q')) ? params.get('q') : null;
  let quality = qParam || settings.quality || settings.auto || (touch ? 'low' : 'high');
  // [audio] the engine exists from the start but stays silent until the first gesture creates the AudioContext
  A.volumes(settings); A.setEnabled(settings.sound); A.setOffset(settings.latency);
  const gesture = () => { if (A.init()) { A.volumes(settings); A.setEnabled(settings.sound); } };
  for (const t of ['pointerdown', 'keydown', 'touchend']) root.addEventListener(t, gesture, { capture: true, passive: true });

  // ---------------------------------------------------------------- view
  const viewCanvas = el('view'), flatCanvas = el('flat');
  let view = null, glOk = false;
  const V = WB.view;
  if (V && typeof V.init === 'function') {
    try { glOk = !!V.init(viewCanvas, { quality }); } catch (e) { console.warn('WB.view.init failed; using the 2D fallback.', e); glOk = false; }
    if (glOk) view = V; else el('nogl').hidden = shot;
  }
  if (!view) { viewCanvas.hidden = true; flatCanvas.hidden = false; WB.flat.init(flatCanvas); view = WB.flat; }
  function setQuality(q) {
    if (!SV.QUALITIES.includes(q)) return quality;
    quality = q;
    if (view.setQuality) try { view.setQuality(q); } catch (e) { console.warn('setQuality failed', e); }
    if (pace && q !== paceOf) { paceOf = q; pace.reset(1); share(1); } // a new tier starts sharp
    return quality;
  }
  // [orch] 8 smooth motion first: WB.pace takes pixels away before frames are lost, and gives them back; what it found is kept for the next start. Off for tools (shot).
  const pace = !shot && glOk && V.setShare && WB.pace && params.get('pace') !== '0' ? WB.pace.make({ share: settings.share }) : null; let paceOf = quality, paceOn = false; // counts only once the first page has turned: loading says nothing about this computer
  function share(s) { V.setShare(s); if (settings.share !== s) { settings.share = s; SV.saveSettings(settings); } }
  setQuality(quality); if (pace) V.setShare(pace.share);
  const project = (p) => (view.project ? view.project(p) : null);
  const camera = () => view.camera || null;

  // ---------------------------------------------------------------- state
  const MORNING = 0.31, TITLE = 0.40; // [orch] 8 the paper world is met by daylight: a new journey begins in the early morning, the title shows a clear forenoon
  let sim = S.create('normal'); if (!shot) sim.time = TITLE;
  let state = 'menu', last = performance.now(), lag = 0, frame = 0, frozen = false, hudOn = !shot;
  let preFight = null, snapAt = 0, saveAt = 0, settingsFrom = null;
  let session = null, gateHold = 0; // [audio] 选曲 session (a duel on a chosen track) · focus held near a gate
  let homeMode = null, duelO = null, duelOf = null, fellAt = -1e9; // [door] the journey's own mode while a session plays another tier · how the running duel was started · when she last fell out of one
  let winPending = false; // [orch] 6d: a duel won in the world: her last line and the petals get 2.4 s, then the result scroll
  const dom = { hud: el('hud'), overlay: el('overlay'), menu: el('menu'), result: el('result'), settings: el('settings'), pause: el('pause'), touch: el('touch'), mapbtn: el('mapbtn'), journalbtn: el('journalbtn'), photobtn: el('photobtn') };

  /** [ui2] a save is never lost quietly: say what happened to it in one slip (backup kept · migrated · another tab). */
  function saveIssue() { const i = SV.issue && SV.issue(); if (!i || shot || !WB.ui || state === 'menu') return; /* [bugs] the slips hang in the hud, which the title hides: there refreshMenu says it */ WB.ui.toast(T('save.' + i.kind), { seal: T('save.seal'), hold: 7, key: 'save', keep: true }); SV.issueSeen(); }
  function refreshMenu() {
    const s = SV.peek ? SV.peek() : SV.load(); saveIssue(); // [ui2] a peek that does not take the journey back from another tab
    el('continue').hidden = !s || shot;
    // [ui] the one vermilion action is whichever applies; 行记 only once a save exists
    el('continue').classList.toggle('main', !!s && !shot); el('start').classList.toggle('main', !s || shot);
    el('journal').hidden = !s || shot || !(WB.journal && WB.journal.toggle);
    el('pjournal').hidden = !(WB.journal && WB.journal.toggle);
    const line = el('savedline');
    if (s) {
      const pos = Array.isArray(s.sim.pos) ? s.sim.pos : null;
      const where = WB.text.name(pos && W.placeName(pos[0], pos[2])) || T('place.open');
      line.textContent = T('menu.saved', where, Array.isArray(s.sim.bells) ? s.sim.bells.length : 0, W.bells.length); line.hidden = false;
      if (WB.questUi && WB.questUi.menu) WB.questUi.menu(el('continue'), s); // [guide] the act and the step, in small letters on the slip
    } else line.hidden = true;
    { const i = SV.issue && SV.issue(); if (i && !shot) { line.textContent = T('save.' + i.kind); line.hidden = false; SV.issueSeen(); } } sure = -1e9; // [bugs]
    if (WB.select && WB.select.menu && !shot) WB.select.menu(el('selectbtn')); // [door] the day's song, in small letters on its slip
  }
  function showCards(which) {
    dom.menu.hidden = which !== 'menu'; dom.result.hidden = which !== 'result'; dom.settings.hidden = which !== 'settings';
    for (const id of ['select', 'songresult', 'calib']) { const c = el(id); if (c) c.hidden = which !== id; } // [audio]
    if (which !== 'select' && WB.select) WB.select.close();
  }
  function mode(next) {
    state = next; I.reset(); lag = 0;
    if (next !== 'playing') { I.unlock(); MP.toggle(false); }
    dom.overlay.hidden = next === 'playing';
    showCards(next === 'menu' ? 'menu' : next === 'playing' || next === 'done' ? '' : 'result');
    if (next === 'paused') A.pause(); else if (next === 'playing') A.resume(); // [audio] the song stops with the game
    dom.hud.hidden = next === 'menu' || next === 'done' || !hudOn; // [audio] the result card stands alone
    dom.touch.hidden = next !== 'playing' || !touch || !hudOn;
    dom.mapbtn.hidden = next !== 'playing' || !touch;
    dom.journalbtn.hidden = next !== 'playing' || !touch || !(WB.journal && WB.journal.toggle); dom.photobtn.hidden = next !== 'playing' || !touch; // [ui]
    dom.pause.disabled = next !== 'playing';
    dom.pause.hidden = next !== 'playing'; // [ui]
    dom.overlay.classList.toggle('dim', next === 'paused' || next === 'win'); // [ui] pause: the picture dims, still moving slowly
    dom.menu.classList.remove('away');
    if (next === 'menu') { refreshMenu(); (el('continue').hidden ? el('start') : el('continue')).focus({ preventScroll: true }); paperCards(); }
    if (next === 'paused' || next === 'win') { // [play] no lose state: hp 0 is a fall (WB.duel.fall)
      el('result-title').textContent = T('result.' + next + '.title');
      const r = sim.record || { seconds: 0, graze: 0, bells: 0 };
      el('result-body').textContent = next === 'win' ? T('result.win.body', Math.round(r.seconds), r.graze, r.bells, (sim.gate ? sim.gate.bells.length : 3), (r.grades || []).map((g) => T('grade.' + (g || 'none'))).join(' ')) /* [combat] grade marks */ : T('result.' + next + '.body');
      el('resume').hidden = false; dom.result.classList.toggle('win', next === 'win'); el('retry').hidden = next !== 'win';
      if (WB.scoreUi && WB.scoreUi.pauseRow) WB.scoreUi.pauseRow(dom.result, next === 'paused' ? sim : null, (k) => { if (k === 'other') openSelect({ gate: sim.duel.gate, keeper: sim.duel.id }); else game.restart(k); }); // [door]
      el('resume').focus({ preventScroll: true }); paperCards();
      if (next === 'paused') autosave();
    }
  }
  // [ui] starting is not a cut: the leaf rolls away, then the camera eases from the title orbit into the chase view
  let ease = null, sure = -1e9; // [bugs] sure: when 起飞 was pressed over a kept journey
  function begin(difficulty, saved) {
    if (state === 'menu' && !shot && !dom.menu.hidden && dom.menu.classList.contains('away')) return; // [bugs] the page is turning already: a second press began twice
    if (state === 'menu' && !shot && !dom.menu.hidden) {
      dom.menu.classList.add('away'); if (WB.ui) WB.ui.sound('ui.close');
      pageTurn({ mid: () => begin2(difficulty, saved), glide: true }).catch((e) => console.error('begin', e));
      return;
    }
    begin2(difficulty, saved);
  }
  // [orch] 8: a change of place is a page of the book: it turns, and on the new page everything folds up out of the paper.
  let pageHold = false;
  function pageTurn(o) {
    const work = async () => {
      if (o.mid) o.mid();
      pageHold = true; if (view.snapCamera) view.snapCamera();
      const t0 = performance.now(); let n = 0;
      await new Promise((res) => { const f = () => { n++; const t = performance.now() - t0; if ((n > 3 && t > 150 && root.__wb.idle()) || t > (o.wait || 2600)) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    };
    const open = () => {
      pageHold = false; const p = sim.p, still = settings.calm || (WB.ui && WB.ui.reduced());
      if (view.page && !still) { view.page({ x: p.pos.x, z: p.pos.z }); A.sfx('page.stand'); }
      if (o.glide && !still) startEase({ x: p.pos.x - Math.sin(p.yaw + 0.35) * 40, y: p.pos.y + 9, z: p.pos.z - Math.cos(p.yaw + 0.35) * 40, fov: 1.02 }, 3);
      if (o.open) o.open();
    };
    if (!WB.ui || !WB.ui.turn || shot) { try { if (o.mid) o.mid(); if (o.open) o.open(); } catch (e) { return Promise.reject(e); } return Promise.resolve(); }
    return WB.ui.turn({ mid: work, open, cols: o.cols, title: o.title, covered: o.covered, seed: o.title || '' }).finally(() => { pageHold = false; });
  }
  /** The two dyed sheets of a page: the ground and the dark sheet of the place it opens on. */
  function pageCols(x, z) {
    const r = W.regionAt ? W.regionAt(x, z) : null, C = WB.colour, R = C && C.by && r && C.by[r.id];
    return R ? [C.hex(R.c), C.hex(R.a)] : undefined;
  }
  function startEase(from, dur) {
    const p = sim.p, dx = p.pos.x - from.x, dy = p.pos.y - from.y, dz = p.pos.z - from.z, h = Math.hypot(dx, dz);
    ease = { t: 0, dur: dur || 1.6, y0: Math.atan2(dx, dz), p0: Math.atan2(dy, h), d0: Math.hypot(h, dy), f0: from.fov || 0.94, o: { yaw: 0, pitch: 0, dist: 0, fov: 0 } };
    ui.photo = ease.o; stepEase(0);
  }
  function stepEase(dt) {
    if (!ease) return;
    if (ui.photo !== ease.o || state !== 'playing') { ease = null; return; } // photo mode or a harness took the camera
    ease.t += dt; const u = Math.min(1, ease.t / ease.dur), k = u * u * (3 - 2 * u), p = sim.p;
    const dyaw = Math.atan2(Math.sin(p.yaw - ease.y0), Math.cos(p.yaw - ease.y0));
    ease.o.yaw = ease.y0 + dyaw * k; ease.o.pitch = ease.p0 + (-0.12 - ease.p0) * k; ease.o.dist = ease.d0 + (12.5 - ease.d0) * k; ease.o.fov = ease.f0 + (54 * Math.PI / 180 - ease.f0) * k;
    if (u >= 1) { ease = null; ui.photo = null; }
  }
  function begin2(difficulty, saved) {
    let s = null;
    if (saved) { try { s = S.create(saved.mode, saved.sim); } catch (e) { console.warn('save ignored', e); s = null; } }
    sim = s || S.create(difficulty === 'easy' ? 'easy' : 'normal'); if (!s && !shot) sim.time = MORNING;
    sim.frozen = frozen;
    sim.timeLock = settings.timeLock || null; session = null; winPending = false; homeMode = null; duelO = null; // [audio] [door]
    MP.setExplored(s && saved.explored ? saved.explored : null);
    MP.reveal(sim.p.pos.x, sim.p.pos.z);
    preFight = SV.snapshot(sim); snapAt = 0; saveAt = performance.now(); H.reset(); if (WB.questUi) WB.questUi.reset(sim, !!s); // [guide] 上回…接下来…
    mode('playing');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (s) H.regionCard(sim.way || W.placeName(sim.p.pos.x, sim.p.pos.z) || T('place.open'));
    if (s && sim.visited.size > 0 && WB.teach) WB.teach.skip(['move', 'climb', 'ride', 'focus', 'map']); // [ui] a returning traveller has flown
  }
  function resume() { mode('playing'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }

  // ---------------------------------------------------------------- saving
  function autosave() {
    if (shot || !SV.canSave()) return false;
    saveAt = performance.now();
    if (sim.phase === 'fight') return preFight ? SV.write(preFight, MP.explored) : false;
    const snap = SV.snapshot(sim); if (snap && homeMode !== null) snap.mode = homeMode; // [door] a tier belongs to its song, not to the journey
    const ok = snap ? SV.write(snap, MP.explored) : false;
    saveIssue(); // [ui2]
    return ok;
  }
  function onEvent(ev) {
    A.onEvent(ev, sim); H.onEvent(ev, sim); // [audio] sfx in the key of the song
    if (WB.questUi) WB.questUi.onEvent(ev, sim); // [guide]
    for (let i = 0; i < hubFns.length; i++) { try { hubFns[i](ev, sim); } catch (e) { console.error('hub listener', e); } } // [ui]
    if (session) { if (ev === 'strike:miao') session.miao++; else if (ev === 'strike:zhun') session.zhun++; else if (ev === 'win' || (ev === 'track.end' && (sim.phase !== 'explore' || sim.record !== session.rec0))) session.end = true; /* [door] a fall and a retreat end the track too, without a record: no card */ }
    if (ev === 'start') songNow(); // [door]
    else if (ev === 'fall' && duelO) { fellAt = performance.now(); if (WB.scoreUi && WB.scoreUi.offer) WB.scoreUi.offer(duelO); } // [door] she may try again at once
    const id = String(ev).split(':')[0]; if (id === 'win' || id === 'fall' || id === 'retreat') I.go(false); // [orch] 9
    if (WB.folds && WB.folds.onEvent(String(ev), sim)) autosave(); // [arts] learned, folded, carried
    if (view.page && !settings.calm && (id === 'bell' || id === 'bell.ring' || id === 'win')) { // [orch] 8: a bell goes through the paper world as a ripple
      const b = id === 'win' ? sim.gate && sim.gate.arena : W.bells.find((q) => q.id === String(ev).split(':')[1]), at = b && (b.pos || b);
      if (at) view.page({ x: at.x, z: at.z, ripple: id === 'bell.ring' ? 0.12 : 0.22 });
    }
    if (id === 'start') { if (I.device() === 'mouse' && !I.moving()) I.go(true); /* [orch] 9 a duel flown with the mouse alone: she keeps flying, the hand steers */ if (MP.isOpen && MP.isOpen()) MP.toggle(false); /* [bugs] the world goes on behind the open map: a duel never begins there unseen */ if (preFight && !shot) SV.write(preFight, MP.explored); }
    else if (id === 'fall' && !shot && WB.ui && WB.ui.turn && !WB.ui.turning()) { autosave(); pageTurn({ covered: true, wait: 1500, cols: pageCols(sim.p.pos.x, sim.p.pos.z) }).catch(() => {}); } // [orch] 8: carried by the wind = a page turns
    else if (id === 'fall') autosave(); // [combat] hp 0 → the wind carries the traveller to a bell; no lose screen
    else if (id === 'bell' || id === 'note' || id === 'region' || id === 'win') {
      if (sim.phase === 'fight') {
        // keep the pre-fight snapshot but remember what was found mid-fight
        if (preFight && preFight.sim) {
          const k = { bell: 'bells', note: 'notes', region: 'regions' }[id], arg = String(ev).split(':')[1];
          const list = k && Array.isArray(preFight.sim[k]) ? preFight.sim[k] : null;
          const found = id === 'bell' ? [...sim.visited] : arg ? [arg] : [];
          if (list) for (const x of found) if (!list.includes(x)) list.push(x);
        }
        autosave();
      } else autosave();
    }
  }

  // ---------------------------------------------------------------- input + buttons
  I.configure({ sens: settings.sens, invertY: settings.invertY, mouse: settings.mouse });
  I.init({
    stage: el('stage'), stick: el('stick'), buttons: [...document.querySelectorAll('#touch .combat button')],
    duel: () => !!(sim && sim.duel), // [orch] 8t J K L beat
    sim: () => sim, // [orch] 9 the mouse steers by what she is doing
    playing: () => state === 'playing' && !held.size, // [ui] a card holding the world takes the controls
    escape() {
      if (!dom.settings.hidden) { closeSettings(); return; }
      if (state === 'playing') { if (MP.isOpen()) MP.toggle(false); else mode('paused'); }
      else if (state === 'paused') resume();
    },
    retry() { return false; }, // [play] R had meaning only on the removed lose screen
    map() { MP.toggle(); },
    journal() { if (WB.journal && WB.journal.toggle) WB.journal.toggle(); }, // [ui] J (atlas)
    photo() { if (WB.photo) WB.photo.enter(); }, // [ui] P
    fold(dir) { if (WB.scoreUi && WB.scoreUi.choose && WB.scoreUi.choose(dir)) return; if (WB.folds) WB.folds.change(sim, dir); }, // [arts] Q
    folds() { if (WB.folds && WB.journal && WB.journal.open) WB.journal.open('folds'); }, // [arts] K
    thread() { if (WB.questUi) WB.questUi.thread(sim); }, next() { return !!(WB.questUi && WB.questUi.next()); }, // [guide] T · the focus key turns a speaker's slip
    use(a) { H.used(a); },
  });
  H.init();
  MP.init({ mini: el('map'), big: el('bigmap'), bigCanvas: el('bigmapc'), close: el('mapclose'), miniClick: () => { if (state === 'playing') { MP.toggle(); H.used('map'); } } });

  // [ui] 轻松模式 is a seal stamped or not; 起飞 starts in the stamped mode
  let easyOn = false;
  const easyBtn = el('easy');
  function setEasy(v) { easyOn = !!v; easyBtn.setAttribute('aria-pressed', String(easyOn)); easyBtn.classList.toggle('stamped', easyOn); }
  // [bugs] one press beside 继续 must not cost her the journey: over a kept one 起飞 says so and wants a second press; the old journey goes to the backup slot
  el('start').onclick = () => {
    if (!shot && SV.has() && performance.now() - sure > 9000) { sure = performance.now(); const l = el('savedline'); l.textContent = T('menu.sure'); l.hidden = false; if (l.animate && WB.ui && !WB.ui.reduced()) l.animate([{ transform: 'scale(1.06)' }, { transform: 'none' }], 260); return; }
    if (!shot && SV.setAside) SV.setAside(); begin(easyOn ? 'easy' : 'normal');
  };
  easyBtn.onclick = () => { setEasy(!easyOn); if (WB.ui) WB.ui.sound('ui.seal'); };
  const journalOpen = () => { if (WB.journal && WB.journal.toggle) { WB.journal.toggle(); return true; } return false; };
  el('journal').onclick = journalOpen; el('pjournal').onclick = journalOpen;
  el('journalbtn').onclick = () => { if (state === 'playing') journalOpen(); };
  el('selectbtn').onclick = () => openSelect({}); // [audio]
  el('pselect').onclick = () => openSelect({});   // [audio]
  el('continue').onclick = () => { const s = SV.load(); if (s) begin(s.mode, s); else refreshMenu(); };
  el('retry').onclick = () => begin(sim.mode);
  el('resume').onclick = resume;
  el('back').onclick = () => { autosave(); pageTurn({ mid() { sim = S.create(); sim.time = TITLE; session = null; homeMode = null; duelO = null; /* [door] */ mode('menu'); } }).catch((e) => console.error('title', e)); }; // [orch] 8
  dom.pause.onclick = () => { if (state === 'playing') mode('paused'); };
  dom.mapbtn.onclick = () => { if (state === 'playing') { MP.toggle(); H.used('map'); } };
  dom.photobtn.onclick = () => { if (state === 'playing' && WB.photo) WB.photo.enter(); }; // [ui]
  el('pphoto').onclick = () => { resume(); if (WB.photo) WB.photo.enter(); }; // [ui] pause card → 拍照

  function soundLabel() { const b = el('sound'); b.textContent = T(settings.sound ? 'ui.sound.on' : 'ui.sound.off'); b.setAttribute('aria-pressed', String(settings.sound)); el('set-sound').checked = settings.sound; }
  function setSound(v) { A.init(); settings.sound = A.setEnabled(v); soundLabel(); SV.saveSettings(settings); if (settings.sound) A.sfx('ui.confirm'); } // [audio]
  el('sound').onclick = () => setSound(!settings.sound);
  soundLabel(); // [audio] the setting persists; nothing sounds before the first gesture anyway

  // settings card
  const sq = el('set-quality'), ss = el('set-sens'), si = el('set-invert'), sl = el('set-mouse');
  function openSettings() {
    settingsFrom = dom.menu.hidden ? 'result' : 'menu';
    sq.value = quality; ss.value = String(settings.sens); si.checked = settings.invertY; sl.value = settings.mouse; el('set-blur').value = String(settings.blur);
    fillSound(); // [audio]
    el('set-calm').checked = !!settings.calm; if (el('set-near')) el('set-near').value = settings.near || ''; el('set-text').value = settings.textSize || ''; if (el('set-lang')) el('set-lang').value = settings.lang === 'en' ? 'en' : 'zh'; // [ui2] [orch] 8: the value was behind a comment, English showed 中文
    if (el('set-guide') && WB.questUi) el('set-guide').value = WB.questUi.mode(); // [guide]
    showCards('settings'); part('look'); paperCards(); sq.focus({ preventScroll: true });
  }
  // [ui] settings in three short parts (tabs: click, or ←/→ on a tab)
  const tabs = [...document.querySelectorAll('#settings .tab')];
  function part(name, focus) {
    for (const t of tabs) { const on = t.dataset.part === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus({ preventScroll: true }); }
    for (const p of document.querySelectorAll('#settings .setrows')) p.hidden = p.dataset.part !== name;
  }
  for (const t of tabs) {
    t.onclick = () => { part(t.dataset.part); if (WB.ui) WB.ui.sound('ui.page'); };
    t.onkeydown = (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); const i = tabs.indexOf(t), j = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length; part(tabs[j].dataset.part, true); };
  }
  el('set-calm').onchange = (e) => { settings.calm = e.target.checked; applyLook(); SV.saveSettings(settings); };
  if (el('set-guide')) el('set-guide').onchange = (e) => { if (WB.questUi) WB.questUi.mode(e.target.value); }; // [guide] 引路: always | when needed | off
  // [ui2] 7b: the journey as one file — out (a download, a user gesture) and back in (the current save goes to the backup slot)
  if (el('set-export')) el('set-export').onclick = () => {
    autosave();
    const txt = SV.exportText ? SV.exportText() : ''; if (!txt) return;
    const a = document.createElement('a'), d = new Date(), pad = (n) => String(n).padStart(2, '0');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
    a.download = 'windbell-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.json';
    if (!(WB.photo && WB.photo.noDownload) && !/[?&]nodl=1/.test(location.search)) a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    fileSaid(T('save.exported')); // [bugs]
  };
  // [bugs] the answer of 导出 / 导入 stands in the sheet itself: the slips hang in the hud, which the title hides and a paused world keeps waiting
  const fileSaid = (text) => { let n = el('set-said'); if (!n) { n = document.createElement('p'); n.id = 'set-said'; n.className = 'saved'; n.setAttribute('role', 'status'); el('set-import').closest('.row').after(n); } n.textContent = text; n.hidden = !text; };
  if (el('set-import')) el('set-import').onclick = () => { fileSaid(''); el('set-importfile').click(); };
  if (el('set-importfile')) el('set-importfile').onchange = (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    f.text().then((txt) => {
      const r = SV.importText(txt);
      if (r !== true) { fileSaid(T('save.import.' + r)); return; }
      Object.assign(settings, SV.settings()); I.configure(settings); sheet(); applyLook(); A.volumes(settings); A.setEnabled(settings.sound); A.setOffset(settings.latency); if (WB.journal && WB.journal.reread) WB.journal.reread(); // [bugs] the page's own copies went over the imported ones
      const sv = SV.load(); if (sv) begin(sv.mode, sv);
      if (settings.lang !== WB.text.lang()) location.reload(); else if (WB.ui) WB.ui.toast(T('save.imported'), { seal: T('save.seal'), key: 'save', hold: 6 });
    }).catch(() => fileSaid(T('save.import.json'))); // [bugs] a file that cannot be read at all
  };
  if (el('set-lang')) el('set-lang').onchange = (e) => { settings.lang = e.target.value === 'en' ? 'en' : 'zh'; SV.saveSettings(settings); autosave(); location.reload(); }; // [ui2] the language: saved, then the page reloads in it
  if (el('set-near')) el('set-near').onchange = (e) => { settings.near = e.target.value; applyLook(); SV.saveSettings(settings); }; // [orch] 8t
  el('set-blur').onchange = (e) => { settings.blur = Number(e.target.value); SV.saveSettings(settings); }; // [orch] 9 read by feel
  el('set-text').onchange = (e) => { settings.textSize = e.target.value === 'big' ? 'big' : ''; applyLook(); SV.saveSettings(settings); };
  // the controls sheet (mouse · keyboard · gamepad · touch); drawn again when the mouse is set to another way
  function sheet() {
    const sh = el('ctlsheet'); if (!sh) return; sh.textContent = '';
    let rows = T('settings.sheet').split('|'); if (settings.mouse === 'drag') rows = T('settings.sheet.drag').split('|').concat(rows.slice(rows.findIndex((r, i) => i && r.charAt(0) === '#')));
    for (const r of rows) {
      if (r.charAt(0) === '#') { const h = document.createElement('h4'); h.textContent = r.slice(1); sh.appendChild(h); continue; }
      const [keys, what] = r.split('='); const p = document.createElement('p');
      for (const k of keys.split(' ')) p.appendChild(WB.ui.cap(k));
      const b = document.createElement('b'); b.textContent = what || ''; p.appendChild(b); sh.appendChild(p);
    }
  }
  sheet();
  /** [ui] the cut sheet behind each visible card: drawn at its size, again only when that size changes (WB.ui.paperBg). */
  function paperCards() {
    if (!WB.ui) return;
    requestAnimationFrame(() => { for (const c of [dom.menu, dom.result, dom.settings]) { if (!c.hidden) WB.ui.paperBg(c, c.id, 0, 0, { kind: c === dom.menu ? 'leaf' : 'card' }); } });
  }
  function closeSettings() { showCards(settingsFrom || 'menu'); (settingsFrom === 'result' ? el('resume') : el('start')).focus({ preventScroll: true }); }
  el('settingsbtn').onclick = openSettings; el('psettings').onclick = openSettings; el('set-done').onclick = closeSettings;
  sq.onchange = () => { settings.quality = setQuality(sq.value); SV.saveSettings(settings); };
  el('set-sound').onchange = (e) => setSound(e.target.checked);
  const applyInput = () => { settings.sens = Number(ss.value) || 1; settings.invertY = si.checked; settings.mouse = sl.value; I.configure(settings); SV.saveSettings(settings); };
  ss.oninput = applyInput; si.onchange = applyInput; sl.onchange = () => { applyInput(); sheet(); };
  // [audio] volumes, latency (+ calibration), hour lock, shake / flash
  const sv = { master: el('set-master'), music: el('set-music'), sfx: el('set-sfx') }, slat = el('set-latency'), stime = el('set-time');
  function fillSound() {
    for (const k in sv) sv[k].value = String(settings[k]);
    slat.value = String(settings.latency | 0); stime.value = settings.timeLock || ''; el('set-shake').checked = settings.shake !== false; el('set-flash').checked = settings.flash !== false;
  }
  for (const k in sv) sv[k].oninput = () => { settings[k] = Number(sv[k].value); A.volumes(settings); SV.saveSettings(settings); };
  slat.onchange = () => { settings.latency = Math.max(-400, Math.min(400, Math.round(Number(slat.value) || 0))); slat.value = String(settings.latency); A.setOffset(settings.latency); SV.saveSettings(settings); };
  stime.onchange = () => { settings.timeLock = stime.value || null; if (!session) sim.timeLock = settings.timeLock; SV.saveSettings(settings); };
  el('set-shake').onchange = (e) => { settings.shake = e.target.checked; SV.saveSettings(settings); };
  el('set-flash').onchange = (e) => { settings.flash = e.target.checked; applyLook(); SV.saveSettings(settings); };
  el('set-calibrate').onclick = () => {
    A.init();
    WB.select.calibrate({
      done(ms) { settings.latency = ms; A.setOffset(ms); SV.saveSettings(settings); fillSound(); showCards('settings'); slat.focus({ preventScroll: true }); },
      cancel() { showCards('settings'); el('set-calibrate').focus({ preventScroll: true }); },
    });
  };

  // focus / visibility
  root.addEventListener('blur', () => { if (state === 'playing' && !shot) mode('paused'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing' && !shot) mode('paused'); });
  root.addEventListener('resize', () => { if (view.resize) view.resize(); });
  // [ui] no context menu / text selection on the stage (cards and inputs keep theirs)
  el('stage').addEventListener('contextmenu', (e) => { const t = e.target; if (t && (t.tagName === 'CANVAS' || t.closest('#hud') || t.closest('#touch'))) e.preventDefault(); });
  if (view.resize) view.resize();

  // ---------------------------------------------------------------- [audio] music director, 选曲 sessions
  const L = WB.library, same = (a, b) => !!a && !!b && (a === b || (a.id === b.id && Math.abs(a.dur - b.dur) < 1e-3));
  let loading = null; const failed = new Set();
  let ambientId = null, ambList = null, heardOn = false; // [door] heardOn: the deck plays the piece picked at the door
  const want = { what: null, ambient: null, beat: false, heard: null }; // reused every frame (no per-frame allocation)
  function ambientEntry() {
    if (!ambList) { // WB.music.list() compiles scores: read it once
      const M = WB.music; if (!M || !M.list) return null;
      try { ambList = M.list().filter((m) => m.kind === 'ambient'); } catch (e) { ambList = []; }
    }
    let title = null, night = null, day = null, keep = null;
    for (const m of ambList) { if (m.id === 'title') title = m; else if (m.id === 'home-night') night = m; else if (m.id === 'home-day') day = m; if (m.id === ambientId) keep = m; }
    if (state === 'menu' && title) return title; // the title card has its own piece
    const t = sim.time, edge = Math.min(Math.abs(t - 0.26), Math.abs(t - 0.76)) < 0.012;
    if (edge && keep) return keep; // hysteresis at sunrise / sunset
    return (t < 0.26 || t >= 0.76 ? night : day) || night || day || ambList[0] || null;
  }
  /** What should be playing now (fills `want`) — false: leave the deck alone. */
  function wanted() {
    if (want.heard) { want.what = want.heard.id; want.ambient = null; want.beat = false; return true; } // [door]
    if (WB.select.calibrating() || state === 'paused' || pageHold || (session && session.pending)) return false;
    const B = sim.beat;
    want.ambient = null; want.beat = false;
    if ((sim.phase === 'fight' || sim.phase === 'win') && state === 'playing') {
      if (B && B.on && B.chart) { want.what = B.chart; want.beat = true; return true; }
      if (session) { want.what = session.track.id; return true; }
      return false;
    }
    if (session && state === 'done') return false;
    const e = ambientEntry(); if (!e) return false;
    want.what = state === 'menu' ? e.id : A.colourOf(e.id); want.ambient = e; return true; // [audio] 6d: the region's colour of the home tune
  }
  const isWanted = (x) => (typeof x === 'string' ? (A.track() && A.track().id === x) : same(A.chart(), x));
  const sameWhat = (a, b) => a === b || (typeof a !== 'string' && typeof b !== 'string' && same(a, b));
  const failKey = (x) => (typeof x === 'string' ? x : x.id + '|' + x.dur);
  function music(dt) {
    A.update();
    if (!A.ready()) return;
    A.wind(sim, state === 'playing' && !frozen);
    const fight = sim.phase === 'fight' && sim.beat && sim.beat.on, enc = fight && sim.duel && sim.duel.enc && sim.duel.enc.on; // [audio] 6d: during an encore the backing drops to base + pulse
    const hv = want.heard = WB.select.heard && !pageHold && !(session && session.pending) ? WB.select.heard() : null; // [door] the piece picked at the door is heard while she chooses; afterwards the deck goes back to what it was
    if (heardOn && !hv) { heardOn = false; if (state === 'paused' || state === 'done') A.stop(0.4); }
    A.resonance(fight && !hv ? (enc ? 1 : sim.p.harmony > 0 ? 4 : sim.p.res | 0) : 4);
    if (state === 'playing' && sim.phase === 'explore') { const rg = W.regionAt(sim.p.pos.x, sim.p.pos.z); A.region(rg ? rg.id : null); A.stemMute('bells', nearUnrung()); } // [audio] 6d: where she is, the tune knows; a gap near an unrung bell
    else if (sim.phase !== 'explore') A.stemMute('bells', false); // [audio]
    if (session) {
      session.combo = Math.max(session.combo, sim.p.comboMax | 0, sim.p.combo | 0);
      if (session.world) { if (state === 'playing' && sim.phase === 'explore' && !session.pending && !winPending) goHome(); } // [door] a world duel played again ends as one: worldWin
      else if (state === 'playing' && (session.end || (sim.phase === 'fight' && same(A.chart(), session.chart) && A.time() >= session.until + 0.6))) finishSession(); // [door] the simulation closes the song itself (track.end, with its record and the review); the clock is only the way out if it does not
      else if (state === 'playing' && sim.phase === 'explore' && !session.end && !session.pending) goHome(); // fell / retreated: no result
    }
    if (wanted()) {
      const have = isWanted(want.what) && !A.ended() && (!hv || heardOn); // [door]
      if (!have && !(loading && sameWhat(loading, want.what)) && !failed.has(failKey(want.what))) {
        const what = loading = want.what, amb = want.ambient, hear = hv; // [door]
        L.load(what).then((track) => {
          if (loading !== what) return; loading = null;
          if (hear) { if (want.heard && want.heard.id === what) { A.play(track, { at: want.heard.at, fade: 0.45, loop: want.heard.loop }); heardOn = true; } return; } // [door]
          const B = sim.beat, lat = A.latency(), loop = amb ? (track.loop || amb.loop || { t0: 0, t1: track.chart ? track.chart.dur : 600 }) : null;
          if (amb) ambientId = amb.id; // [audio] 6d: the base piece (a colour keeps the dawn/dusk hysteresis)
          if (B && B.on && same(B.chart, track.chart)) A.play(track, { at: Math.max(0, B.t + 0.1 + (lat.output + lat.offset) / 1000), fade: amb ? 1.2 : 0.4, loop }); // join the sim's song time
          else if (amb) {
            const t0 = A.track(), base = (x) => String(x || '').split('@')[0], follow = !!(t0 && A.playing() && base(t0.id) === base(track.id)); // [audio] 6d: a colour change keeps the clock: bar line, two bars of cross-fade
            A.play(track, follow ? { follow: true, bar: true, fade: track.chart && track.chart.beats.length > 8 ? 2 * (track.chart.beats[4] - track.chart.beats[0]) : 2, loop } : { at: 0, fade: 1.5, bar: true, loop });
            if (WB.beat && sim.phase === 'explore' && track.chart) WB.beat.attach(sim, track.chart, { t: A.time(), loop });
          } else A.play(track, { at: 0, fade: 0.6 });
        }, (e) => { if (loading === what) loading = null; failed.add(failKey(what)); console.warn('music: cannot play ' + failKey(what), e && e.message); });
      }
      if (want.ambient && have && WB.beat && sim.phase === 'explore' && sim.beat && A.chart() && !same(sim.beat.chart, A.chart())) WB.beat.attach(sim, A.chart(), { t: A.time(), loop: (A.track() && A.track().loop) || true });
    }
    // every frame: the sim's song time follows the audio clock
    if (WB.beat && sim.beat && sim.beat.on && A.playing() && same(A.chart(), sim.beat.chart) && state === 'playing' && !(session && session.pending)) WB.beat.slave(sim, A.time());
    // focus held near a gate (outside its trigger) → ask the keeper for another piece
    if (state === 'playing' && sim.phase === 'explore' && !sim.talk && I.focusHeld()) {
      let g = null;
      for (const q of W.gates) { if (S.gateReady && !S.gateReady(q)) continue; const d = Math.hypot(sim.p.pos.x - q.arena.x, sim.p.pos.z - q.arena.z); if (d > q.trigger && d < q.trigger + 45 && Math.abs(sim.p.pos.y - q.arena.y) < 90) { g = q; break; } }
      gateHold = g ? gateHold + dt : 0;
      if (g && gateHold > 1.3) { gateHold = 0; mode('paused'); openSelect({ gate: g.id, keeper: g.boss }); }
    } else gateHold = 0;
  }
  function nearUnrung() { // [audio] 6d: an unrung bell within 60 m
    const P = sim.p.pos; for (const b of W.bells) if (!sim.visited.has(b.id) && Math.abs(b.pos.x - P.x) < 60 && Math.abs(b.pos.z - P.z) < 60 && Math.hypot(b.pos.x - P.x, b.pos.y - P.y, b.pos.z - P.z) < 60) return true;
    return false;
  }
  function keepersMet() {
    const K = (WB.duel && WB.duel.keepers) || {}, out = [];
    for (const id of Object.keys(K)) {
      const k = K[id], gate = W.gates.find((g) => g.boss === id);
      const met = id === 'xianyue' || (gate && !(gate.need && !(sim.lit && sim.lit.has(gate.need))) /* [bugs] nobody is waiting there yet: the duel would not begin */ && (sim.won.has(gate.id) || (sim.seen && sim.seen.has(gate.region || '')) || sim.visited.size > 0 && gate.bells && gate.bells.some((b) => sim.visited.has(b))));
      const c = WB.cast && WB.cast.get ? WB.cast.get(id) : null;
      if (met) out.push({ id, name: (c && c.name) || String(k.name || id).split('·').pop().trim() });
    }
    return out.length ? out : [{ id: 'xianyue', name: T('hud.boss') }];
  }
  function openSelect(o) { A.init(); WB.select.open(o || {}); }
  // [door] 8q: a session = {track, keeper, gate, difficulty (a tier), sky, twist?, daily? (ymd), practice? (0–2), from? (0–2), world? (a duel met in the world, played again)}
  const songOfO = (o) => (typeof o.practice === 'number' ? o.practice : o.from | 0);
  /** How the running duel was started (a session's choices, or the duel of a gate), for fourteen seconds after a fall how the last one was; else null. */
  function songNow() {
    const D = sim.duel; if (D && duelOf !== D) { duelOf = D; duelO = session ? session.o : { track: D.track, keeper: D.id, gate: D.gate, difficulty: sim.mode, sky: null, world: true }; }
    return D || performance.now() - fellAt < 14000 ? duelO : null;
  }
  /** The traveller before the keeper, the world at rest: where every session starts. → the gate */
  function place(o) {
    if (state === 'menu' || !sim) { const saved = SV.load(); begin(saved ? saved.mode : easyOn ? 'easy' : 'normal', saved || null); } // (a tier belongs to its song: a new journey takes its mode from the title)
    if (homeMode === null) homeMode = sim.mode;
    if (sim.phase !== 'explore' && WB.duel && WB.duel.retreat) { WB.duel.retreat(sim); sim.note = null; }
    sim.mode = S.profiles[o.difficulty] ? o.difficulty : 'normal';
    const gate = W.gates.find((g) => g.id === o.gate) || W.gates.find((g) => g.boss === o.keeper) || W.gates[0], a = gate.arena, sp = gate.spawn || a;
    const p = sim.p; p.pos.x = a.x; p.pos.y = a.y + 30; p.pos.z = a.z - 25; p.vel = { x: 0, y: 0, z: 0 }; if ('lane' in p) p.lane = null;
    p.yaw = Math.atan2(sp.x - p.pos.x, sp.z - p.pos.z); p.pitch = 0; MP.reveal(p.pos.x, p.pos.z);
    sim.timeLock = o.sky || settings.timeLock || null; sim.events.length = 0; winPending = false;
    return gate;
  }
  /** The song begins; the duel starts when its first sample is heard (output latency + scheduling lead ≈ 0.3 s): the world holds its breath until then. */
  function sing(o, track, gate, fade) {
    const G = track.chart.songs && track.chart.songs[songOfO(o)], at = songOfO(o) > 0 && G ? G.t0 : 0, K = WB.duel && WB.duel.keepers[gate.boss], pr = typeof o.practice === 'number';
    A.play(track, { at, fade });
    session = { o, track, chart: track.chart, gate, world: !!o.world && !pr, keeper: (keepersMet().find((k) => k.id === gate.boss) || {}).name || (K && K.name) || '', miao: 0, zhun: 0, combo: 0, end: false, shown: false, pending: performance.now(), at, until: pr && G ? G.t1 : track.chart.dur, rec0: sim.record };
  }
  function sessionFailed(e) { console.warn('session', e && e.message); WB.select.open({}); const m = document.querySelector('#select .libmsg'); if (m) { m.textContent = e && e.said ? e.message : T('lib.err.load'); /* [bugs] never the browser's own words ("Unable to decode audio data", "missing x.mp3") */ m.classList.add('err'); } }
  const hush = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); };
  function startSession(o) {
    L.load(o.track).then((track) => {
      if (!track.chart) throw new Error('no chart');
      if (!WB.select.isOpen() || pageHold) return null; // [bugs] she went back while the file was read, or pressed twice
      let gate = null;
      const gate0 = W.gates.find((g) => g.id === o.gate) || W.gates.find((g) => g.boss === o.keeper) || W.gates[0];
      return pageTurn({ wait: 4000, cols: pageCols(gate0.arena.x, gate0.arena.z), mid() { A.stop(0.2); gate = place(o); mode('playing'); hush(); }, open: () => { if (gate) sing(o, track, gate, 0.5); } }); // [orch] 8: the song begins as the page opens
    }).catch(sessionFailed);
  }
  /** Once more, at once: no page, no walk, no card. */
  function again(o) {
    const t = session && session.track && session.track.id === o.track && !(session.track.source && session.track.source.render) ? session.track : null; // (a decoded file is used again; one of our own pieces opens a fresh stream)
    const from = state; // [bugs]
    (t ? Promise.resolve(t) : L.load(o.track)).then((track) => { if (!track.chart) throw new Error('no chart'); if (state === 'menu' && from !== 'menu') return; /* [bugs] back on the title meanwhile */ if (WB.result) WB.result.close(); const gate = place(o); sing(o, track, gate, 0.12); mode('playing'); hush(); }).catch(sessionFailed);
  }
  const only = (o, i) => { const n = Object.assign({}, o); delete n.practice; delete n.from; if (typeof i === 'number') n.practice = i; return n; };
  /** The journey's own mode and hour back. */
  function goHome() { if (homeMode !== null) { sim.mode = homeMode; homeMode = null; const m = S.profiles[sim.mode].hp; if (sim.phase !== 'fight') sim.p.hp = m; } sim.timeLock = settings.timeLock || null; session = null; }
  function leave() { if (sim.phase !== 'explore' && WB.duel && WB.duel.retreat) { WB.duel.retreat(sim); sim.note = null; } goHome(); resume(); }
  function startPending() {
    const ss = session, o = ss.o, mv = songOfO(o); ss.pending = 0;
    S.startDuel(sim, ss.gate, { chart: ss.chart, track: ss.track.id, difficulty: o.difficulty, practice: typeof o.practice === 'number' ? { movement: o.practice } : undefined, from: typeof o.practice === 'number' ? undefined : o.from, twist: o.twist || undefined, daily: o.daily });
    if (mv > 0 && sim.duel && sim.duel.song !== mv && WB.duel.selectSong) WB.duel.selectSong(sim, mv); // (until the simulation starts there by itself)
    if (WB.beat && sim.beat && (!sim.beat.on || !same(sim.beat.chart, ss.chart))) WB.beat.attach(sim, ss.chart, { t: Math.max(0, A.time()) });
  }
  /** What the result card can do with this run (o = how it was started). */
  function choices(o, gateId, keeper, home) {
    return {
      again() { again(o); }, practice(i) { again(only(o, i)); }, whole() { again(only(o)); }, tier(t) { const n = only(o); delete n.world; delete n.twist; delete n.daily; n.difficulty = t; again(n); },
      another: gateId && WB.select && WB.select.open ? () => WB.select.open({ gate: gateId, keeper }) : null, world: home,
      calibrate() { const back = () => { showCards('songresult'); const rc = WB.result.card && WB.result.card(); if (rc && rc.open) rc.open(); /* hidden cards leave the kit's stack: R and Esc want it back */ const b = el('res-again'); if (b) b.focus({ preventScroll: true }); }; WB.select.calibrate({ done(ms) { settings.latency = ms; A.setOffset(ms); SV.saveSettings(settings); fillSound(); back(); }, cancel: back }); },
    };
  }
  /** [orch] 6d seam (ui ↔ atlas): a duel won in the world ends on the SAME result scroll as a 选曲 session (WB.result).
      [door] 再来一次 plays the same song with the same keeper again, at once; 换一首 opens the stage door on this keeper, 回到群岛 flies on. */
  function worldWin() {
    const rec = sim.record;
    if (!rec || !(WB.result && WB.result.show)) { mode('win'); return; }
    const K = WB.duel && WB.duel.keepers && WB.duel.keepers[rec.keeper], gateId = sim.wonGate || (K && K.gate) || null;
    const o = duelO && duelO.track === rec.track ? duelO : { track: rec.track, keeper: rec.keeper, gate: gateId, difficulty: rec.mode, sky: null, world: true }, D = sim.duel; // [door]
    mode('done'); autosave(); goHome();
    cardOr(() => WB.result.show(Object.assign({ chart: D && D.chart, hits: D ? D.hits : undefined, onward: true }, rec), choices(o, gateId, rec.keeper, () => { resume(); })), resume);
  }
  /** [bugs] Should the card after a duel ever fail to open, she flies on instead of standing before an empty picture (one shadowed name in the card did that after every win). */
  function cardOr(open, on) { try { open(); } catch (e) { stumble('card', e); if (!(WB.result && WB.result.isOpen && WB.result.isOpen())) on(); } }
  function finishSession() {
    const ss = session; if (!ss || ss.shown) return; ss.shown = true;
    const D = sim.duel, grades = ((sim.record !== ss.rec0 && sim.record && sim.record.grades) || (D && D.grades) || []).slice(0, 3);
    while (grades.length < 3) grades.push(null);
    const r = { title: ss.track.title, keeper: ss.keeper, grades, miao: ss.miao, zhun: ss.zhun, combo: ss.combo };
    const o = ss.o, pr = typeof o.practice === 'number', rec = sim.record !== ss.rec0 ? sim.record : null, rv = rec && rec.review ? rec.review : null; // [door]
    if (!pr) L.setBest(ss.track.id, r);
    Object.assign(r, { track: ss.track.id, mode: o.difficulty, chart: ss.chart, hits: D ? D.hits : undefined, review: rv, practice: pr ? o.practice : undefined, twist: o.twist });
    if (o.daily && rv && !pr && !o.from && WB.scoreUi) r.daily = WB.scoreUi.dailyMark(o.daily, rv) || { streak: 1 };
    mode('done'); A.stop(1.2);
    cardOr(() => WB.select.result(Object.assign({}, r, { keeper: ss.gate.boss || r.keeper, encore: rec && rec.encore }), choices(o, ss.gate.id, o.keeper, leave)), leave); // [orch] 6d: the scroll gets the keeper's id and the encore shares
  }
  WB.select.init({
    overlay: dom.overlay, show: showCards, keepers: keepersMet, start: startSession,
    back() { if (state === 'menu') mode('menu'); else if (state === 'done') { if (session) leave(); else resume(); } /* [orch] 6d: also after a world win */ else if (state === 'paused') { showCards('result'); el('resume').focus({ preventScroll: true }); } else showCards(''); },
    drop() { if (state === 'playing') mode('paused'); },
  });

  // ---------------------------------------------------------------- loop
  let readyResolve; const ready = new Promise((r) => { readyResolve = r; });
  const waiters = [];
  const grabs = []; // [ui] photo: fn(canvas) right after the next draw (same task: no preserveDrawingBuffer needed)
  const dbg = el('debug'); if (debug) dbg.hidden = false;
  const ui = { dt: 0, alpha: 0, focus: false, menu: true, photo: null, hud: hudOn, events: [] };
  // [bugs] one bad frame must never stop the picture for good: each fault is said once in the console, the next frame comes; a keeper whose rule fails for half a second lets her go
  const stumbled = new Set(); let falls = 0;
  function stumble(where, e) { const k = where + ' ' + (e && e.message); if (stumbled.size < 20 && !stumbled.has(k)) { stumbled.add(k); console.error(where, e); } }
  function tick(now) {
    try { oneFrame(now); } catch (e) { stumble('frame', e); lag = 0; frame++; }
    requestAnimationFrame(tick);
  }
  function oneFrame(now) {
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000)), gap = now - last; last = now;
    if (pace && paceOn && !frozen && !document.hidden) { const s = pace.add(gap, state === 'menu' || (state === 'playing' && sim.phase === 'explore')); if (s) share(s);
      if (pace.stuck) { pace.stuck = false; const down = { ultra: 'high', high: 'med', med: 'low' }[quality]; if (down && !qParam && !settings.quality) { setQuality(down); settings.auto = down; SV.saveSettings(settings); el('set-quality').value = down; } } // nobody chose this tier: take the next lower one
    } // [orch] 8
    { const S = WB.scoreUi, offer = !!(S && S.offering && S.offering()); I.want(state === 'playing' && !held.size && !pageHold && !(MP.isOpen && MP.isOpen()) && !offer && !(WB.ui && WB.ui.top && WB.ui.top())); } // [orch] 9 the pointer: hers while she flies, free wherever something can be clicked
    if (session && session.pending && state === 'playing') { // [audio] 选曲: wait for the first heard sample
      if (!A.playing() || A.time() >= session.at - 0.004 || now - session.pending > 2500) startPending(); else lag = -dt; // [door] at: a practised tune starts at itself
    }
    if (state === 'playing' && !frozen && !held.size && !pageHold) { // [ui] held: a card asked the world to stop
      lag += dt; let n = 0;
      while (lag >= STEP && n < MAX_STEPS) {
        const inp = I.read();
        if (inp.strikeMs >= 0 && A.playing()) inp.strikeT = A.songTimeOf(inp.strikeMs); // [audio] the press on the song clock
        try { S.step(sim, inp, STEP); falls = 0; } catch (e) { stumble('step', e); if (++falls === 30 && sim.phase !== 'explore') { try { WB.duel.retreat(sim); } catch (e2) { sim.phase = 'explore'; sim.duel = sim.boss = sim.gate = null; } } } // [bugs]
        lag -= STEP; n++;
        if (sim.phase === 'win' && sim.record && !sim.record.shown) { if (session && !session.world) { sim.record.shown = true; session.end = true; } else winPending = true; } // [audio] a 选曲 session ends on its result card
        if (winPending && (sim.phase !== 'win' || sim.winTime > 3.2)) { winPending = false; if (sim.record) sim.record.shown = true; worldWin(); break; } // [orch] 6d: … and so does a duel won in the world · [first15] 3.2 (2.4): the keeper's last word stands as long as it takes to read, and the story goes on at once when the card is closed (WB.quest waits for 2.6)
      }
      if (n >= MAX_STEPS) lag = 0;
      const t = now / 1000;
      if (sim.phase === 'explore' && !session && t - snapAt > SNAP_S) { snapAt = t; preFight = SV.snapshot(sim); }
      if (now - saveAt > AUTOSAVE_S * 1000) autosave();
    } else {
      lag = 0;
      if (state === 'menu' && !frozen) sim.p.yaw += dt * 0.025; // slow look-around behind the title
    }
    const evs = sim.events.splice(0);
    for (const e of evs) { try { onEvent(e); } catch (x) { stumble('event ' + e, x); } } // [bugs]
    try { music(dt); } catch (e) { stumble('music', e); } // [audio]
    stepEase(dt); // [ui]
    if (WB.ui && WB.ui.padNav) WB.ui.padNav(dt, (state === 'playing' && !held.size && !(WB.ui.top && WB.ui.top())) || !!(MP.isOpen && MP.isOpen())); // [ui2] the pad walks every card
    ui.dt = dt; ui.alpha = lag / STEP; ui.focus = I.focusHeld(); ui.menu = state === 'menu'; ui.hud = hudOn && state !== 'menu';
    ui.events = evs; // this frame's sim events, for render modules (frame.events)
    try { view.draw(sim, ui); if (grabs.length) { const cv = glOk ? viewCanvas : flatCanvas; for (const f of grabs.splice(0)) f(cv); } } catch (e) { if (!tick.warned) { tick.warned = true; console.error('view.draw failed', e); } } // error, not warn: the test harness must see a broken render module
    try { if (state !== 'menu') H.update(sim, { project, camera: camera(), frame, clock: sim.clock, dt }); } catch (e) { stumble('hud', e); } // [bugs]
    { const m0 = performance.now(); MP.update(sim, frame); if (H.meterAdd && state !== 'menu') H.meterAdd(performance.now() - m0); } // [ui] the minimap counts in WB.hud.stats
    if (debug && frame % 15 === 0) { const st = stats(); dbg.textContent = `${quality}${pace && pace.share < 1 ? ' ×' + pace.share : ''} fps ${st.fps} ms ${st.ms} draws ${st.draws} tris ${st.tris} q ${st.queue}\n${sim.phase} ${sim.p.pos.x.toFixed(0)},${sim.p.pos.y.toFixed(0)},${sim.p.pos.z.toFixed(0)} yaw ${sim.p.yaw.toFixed(2)}`; }
    frame++;
    if (frame === 1) { readyResolve(true); root.__wb.isReady = true; }
    for (let i = waiters.length - 1; i >= 0; i--) if (frame >= waiters[i].at) { waiters[i].res(frame); waiters.splice(i, 1); }
  }
  function stats() { try { return view.stats ? view.stats() : { fps: 0, ms: 0, draws: 0, tris: 0, queue: 0 }; } catch (e) { return { fps: 0, ms: 0, draws: 0, tris: 0, queue: 0 }; } }

  // ---------------------------------------------------------------- debug API
  const game = Object.assign(WB.game, {
    state: () => state, sim: () => sim, begin, mode, autosave, setQuality, quality: () => quality, view: () => view, gl: () => glOk, settings: () => settings,
    // [ui] the hub (docs/api/ui.md §hub)
    photo(o) { ui.photo = o && typeof o === 'object' ? o : null; return ui.photo; },
    pauseFor(reason, on) {
      if (reason == null) return held.size > 0;
      const was = held.size > 0;
      if (on === false) held.delete(String(reason)); else held.add(String(reason));
      const now = held.size > 0;
      if (now && !was) { I.reset(); I.unlock(); if (state === 'playing') A.pause(); }
      else if (!now && was) { lag = 0; I.reset(); if (state === 'playing') A.resume(); }
      return now;
    },
    held: () => [...held],
    grab(fn) { if (typeof fn === 'function') grabs.push(fn); },
    /** [door] Play it again at once. kind = 'same' | 'whole' | 'song' (from the running tune on) | 'practice' (the running tune alone) | 'easy' [first15]. In a duel, or up to 14 s after a fall. */
    restart(kind) {
      const D = sim.duel, o = songNow(); if (!o) return false;
      let n = Object.assign({}, o); if (kind && kind !== 'same') { n = only(n); if (kind === 'song') { if (D && D.song > 0) { n.from = D.song; delete n.daily; } } else if (kind === 'practice') { n.practice = D ? D.song : (duelOf && duelOf.song) | 0; delete n.daily; } else if (kind === 'easy') { n.difficulty = 'easy'; delete n.twist; delete n.daily; } } // [first15] 'easy': after a second fall, the same song at 缓; practice after a fall = the tune she fell in
      fellAt = -1e9; again(n); return true;
    },
    canRestart: () => state === 'playing' && !!sim && (sim.phase === 'fight' || sim.phase === 'explore') && !!songNow(),
    session: () => (session ? { o: session.o, pending: !!session.pending } : null),
    photoMode(o) { if (!WB.photo) return false; if (o === false || o === null) return WB.photo.leave(); if (state !== 'playing') resume(); return WB.photo.enter(); },
  });
  WB.game = game;
  root.__wb = {
    ready, isReady: false, game,
    sim: () => sim,
    state: () => state,
    start(m = 'normal') { begin2(m); return state; }, // [ui] harness: no title animation
    page(n, tab) { if (!n) { __wb.hud(false); mode('playing'); return state; } __wb.hud(true); mode(n === 'menu' ? 'menu' : 'paused'); if (n === 'settings') { openSettings(); if (tab) part(tab); } return state; }, // [ui] harness: 'menu' | 'paused' | 'settings' (tab) stay on screen; '' back to play
    tp(x, y, z, yaw, pitch) {
      const p = sim.p; p.pos.x = x; p.pos.y = y; p.pos.z = z; p.vel = { x: 0, y: 0, z: 0 }; if ('lane' in p) p.lane = null;
      if (typeof yaw === 'number') p.yaw = yaw; if (typeof pitch === 'number') p.pitch = pitch;
      { const W = WB.world, g = W.surface(x, z, y + 0.5); p.ground = g ? Math.max(W.FLOOR_Y, g.y) : W.FLOOR_Y; }   // a frozen world does not look for the ground itself
      MP.reveal(x, z); return { x, y, z };
    },
    time(t) { sim.time = ((Number(t) % 1) + 1) % 1; return sim.time; },
    quality(q) { return q ? setQuality(q) : quality; },
    freeze(b) { frozen = b === undefined ? true : !!b; sim.frozen = frozen; return frozen; },
    hud(b) { hudOn = !!b; document.body.classList.toggle('shot', !hudOn); if (state !== 'menu') { dom.hud.hidden = !hudOn; dom.touch.hidden = state !== 'playing' || !touch || !hudOn; } return hudOn; },
    idle() { try { return view.idle ? !!view.idle() : true; } catch (e) { return true; } },
    frames(n = 1) { return new Promise((res) => waiters.push({ at: frame + Math.max(1, n | 0), res })); },
    stats,
    map(open) { return MP.toggle(open); },
    photo(o) { return game.photo(o); }, // orbit camera round the traveller {yaw?, pitch?, dist?, fov?} (WB.camera photo mode); null → chase camera
    audio() { return { ready: A.ready(), running: A.running(), playing: A.playing(), time: A.time(), track: A.track() && A.track().id, beatT: sim.beat ? sim.beat.t : null, session: !!session, stats: A.stats(), latency: A.latency() }; }, // [audio]
    select(o) { openSelect(o); return true; }, // [audio]
    /** [hooks] Start keeper `id`'s duel from anywhere (teleport to her gate), at movement `song` (0…2), optionally `at` s into it
        (stepped now with the traveller held safe). → {keeper, song, gate} | null (no gate / no definition). docs/api/shell.md */
    duelBreak(ride, keep) { const D = WB.duel, ok = !!(D && D.forceBreak && D.forceBreak(sim)), o = {}, fr = sim.frozen; sim.frozen = false; for (let i = 0; ok && i < (ride || 0) * 60 && sim.phase === 'fight' && sim.duel && sim.duel.enc && sim.duel.enc.on; i++) { if (!keep || i < (ride || 0) * 60 - 6) sim.events.length = 0; WB.encore.steer(sim, o, 0); S.step(sim, { forward: o.forward, look: o.look, lookUp: o.lookUp }, STEP); } sim.frozen = fr; if (!keep) sim.events.length = 0; return ok; }, // [play] debug: break the running movement now (→ the encore), then fly its ribbon `ride` s (keep: leave the last steps' events for the picture)
    duel(id, song, o) {
      const D = WB.duel, g = W.gates.find((q) => q.boss === id);
      if (!D || !g || !D.keepers[id]) return null;
      if (state === 'menu') begin('normal');
      if (sim.phase === 'fight') D.retreat(sim);
      if (sim.phase !== 'explore') { sim.phase = 'explore'; sim.boss = null; sim.gate = null; sim.duel = null; sim.wonGate = null; }
      sim.won.delete(g.id);
      const a = g.arena, sp = g.spawn || a, p = sim.p;
      p.pos.x = a.x; p.pos.y = a.y + 30; p.pos.z = a.z - 25; p.vel = { x: 0, y: 0, z: 0 }; if ('lane' in p) p.lane = null;
      p.yaw = Math.atan2(sp.x - p.pos.x, sp.z - p.pos.z); p.pitch = 0; MP.reveal(p.pos.x, p.pos.z);
      S.startDuel(sim, g);
      if (sim.phase !== 'fight') return null;
      const j = Math.max(0, Math.min(2, song | 0));
      if (j) D.selectSong(sim, j);
      const at = o && o.at > 0 ? Math.min(60, o.at) : 0, fr = sim.frozen; sim.frozen = false;
      for (let i = 0; i < at * 60 && sim.phase === 'fight'; i++) { p.inv = Math.max(p.inv, 1); S.step(sim, { focus: true }, STEP); }
      sim.frozen = fr; sim.events.length = 0;
      return { keeper: id, song: sim.duel ? sim.duel.song : j, gate: g.id };
    },
  };

  if (shot) begin('normal'); else mode('menu');
  // [orch] 8: the book opens. The blank first page (#boot, in the HTML: it is there before any script runs) lies over the picture until
  // the title's isles stand — all of them, or after 4 s the ground near her with its plants, at most 15 s — then it turns and they fold up
  // out of the paper.
  const bootEl = el('boot');
  if (bootEl) {
    if (shot || !glOk || !(WB.ui && WB.ui.turn)) bootEl.remove();
    else {
      const t0 = performance.now(), still = () => settings.calm || WB.ui.reduced();
      let near = 0; // since when the near ground stands (ms, 0 = not yet)
      if (WB.turns) WB.turns.covered = true; // nobody sees a frame before the page turns: build as fast as the machine can
      const wait = () => {
        const t = performance.now() - t0, G = WB.terrain && WB.terrain.stats ? WB.terrain.stats() : null;
        near = G && G.near && view.stats && view.stats().queue < 14 ? near || t : 0;
        if (!((frame > 3 && t > 500 && root.__wb.idle()) || (t > 4000 && near && t - near > 300) || t > 15000)) { requestAnimationFrame(wait); return; }
        if (WB.turns) WB.turns.covered = false;
        setTimeout(() => { paceOn = true; }, 2500);
        WB.ui.turn({ covered: true, soft: true, mid() { bootEl.remove(); }, open() {
          if (state !== 'menu') return;
          if (view.page && !still()) { view.page({ x: W.spawn.pos.x, z: W.spawn.pos.z }); A.sfx('page.stand'); }
          if (!still()) { const m = dom.menu; m.style.animation = 'none'; void m.offsetWidth; m.style.animation = ''; m.style.animationDelay = '.45s'; setTimeout(() => { m.style.animationDelay = ''; }, 1600); }
        } }).catch((e) => console.error('book', e));
      };
      requestAnimationFrame(wait);
    }
  }
  if (pace && !bootEl) setTimeout(() => { paceOn = true; }, 8000);
  requestAnimationFrame((t) => { last = t; tick(t); });
}

const go = () => { try { boot(); } catch (e) { console.error(e); } };
if (root.WB_MANIFEST && root.WB_MANIFEST.ready) root.WB_MANIFEST.ready.then(go, () => {}); else go();
})(typeof globalThis !== 'undefined' ? globalThis : this);
