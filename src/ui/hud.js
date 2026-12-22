/* WB.hud — the interface over the world (owner: ui; language: docs/api/ui.md). At rest the screen is the world: each piece
   shows when it has something to say and fades when it has said it.
   · vitals: a string of small bells (one per heart, a broken one hangs torn and grey) + 灵符 paper charms; fades to 60 % after 4 s unchanged
   · the wind arc (bottom centre) only while she rides · height / speed as two tiny numbers only while they change fast
   · the compass: a curved paper ribbon at the top while she turns or something is near (unrung bell < 250 m sends teal rings)
   · the moon window (minimap frame; the drawing inside is WB.map's) · the region title (cut-out paper letters, left third, 3 s, with a seal)
   · the sim's line (sim.note) as a 风笺 slip at the left; discoveries / completions as kit toasts; a speaker's line as a small
     scroll with a tail over the speaker (#talk) · labels over bells and gates (≤ 3) · in a duel: three movement seals + the arc
   A: init() · update(sim, {project, camera, frame, clock}) each frame · onEvent(ev, sim) · used(action) · reset()
      regionCard(name, sealText?) · stats {ms, peak} (hud + rhythm + minimap, measured per frame) · layout() (on resize) */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const W = WB.world, T = WB.text.t;
const el = (id) => document.getElementById(id);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const has = (k) => { const v = T(k); return v && v !== k; };

let d = null, hpKey = '', chKey = '', labels = [], compassCtx = null, cw = 0, ch = 0, dpr = 1;
let lastYaw = 0, turnT = 0, nearT = 0, vitT = 0, lastAlt = 0, lastSpd = 0, gaugeT = 0, windOn = false, windPct = -1, noteKey = '', noteShown = false;
let mapDim = '', bellFlashT = 0, phase = '', primed = false;
const tmpP = { x: 0, y: 0, z: 0 };
const stats = { ms: 0, peak: 0 };
let peakWin = 0, peakAt = 0;
const cand = []; for (let i = 0; i < 16; i++) cand.push({ d: 0, kind: 0, ref: null, x: 0, y: 0 });

function init() {
  d = {};
  for (const id of ['hud', 'hp', 'charge', 'alt', 'speed', 'windarc', 'windbar', 'gauges', 'moonwin', 'bellcounter', 'bossbar', 'bossname', 'spellcount', 'spell', 'bosshealth', 'labels', 'bossarrow', 'steer', 'regioncard', 'notice', 'compass', 'vitals']) d[id] = el(id);
  d.track = d.bossbar.querySelector('.track');
  d.grades = d.bossbar.querySelector('.grades'); d.gradeMarks = [];
  // [combat] time left in the movement: a hairline under the arc (role progressbar; tests read it)
  d.timetrack = document.createElement('div'); d.timetrack.className = 'songtime'; d.timetrack.setAttribute('role', 'progressbar');
  d.timetrack.setAttribute('aria-label', T('hud.song.time')); d.songtime = document.createElement('span'); d.timetrack.appendChild(d.songtime);
  d.bossbar.appendChild(d.timetrack);
  compassCtx = d.compass.getContext('2d');
  // the left column: the sim's line, then the toasts (WB.ui.toast finds #slips)
  d.side = document.createElement('div'); d.side.id = 'sidecol'; d.hud.appendChild(d.side);
  d.notice.className = 'slip-t notice'; d.side.appendChild(d.notice);
  d.noteLine = document.createElement('span'); d.noteLine.className = 'slip-line'; d.notice.appendChild(d.noteLine);
  d.slips = document.createElement('div'); d.slips.id = 'slips'; d.slips.setAttribute('aria-live', 'polite'); d.side.appendChild(d.slips);
  // 凝 speech: a small scroll with a tail over the speaker
  d.talk = document.createElement('div'); d.talk.id = 'talk'; d.talk.className = 'bubble'; d.talk.setAttribute('aria-live', 'polite');
  d.talkName = document.createElement('small'); d.talkLine = document.createElement('span'); d.talk.append(d.talkName, d.talkLine);
  d.labels.appendChild(d.talk); d.talk.hidden = true;
  d.regioncard.textContent = '';
  d.rcName = document.createElement('b'); d.rcSeal = document.createElement('span'); d.rcSeal.className = 'rc-seal';
  d.regioncard.append(d.rcName, d.rcSeal);
  layout();
  root.addEventListener('resize', layout);
  if (WB.questUi) WB.questUi.init(); // [guide] the journey's tag, slips and sheets
  WB.ui.toastGate(() => noteShown || noteDue() || phase === 'fight' || titleShown() || talking() || (WB.questUi && (WB.questUi.busy() || (WB.questUi.speaking && WB.questUi.speaking())))); // [guide] (a toast does not wait for a teaching slip: that one may stand for minutes, and it stands elsewhere) one thing at a time: a voice, the act's sheet, a place's name, then slips
}
const talking = () => { const s = WB.game && WB.game.sim ? WB.game.sim() : null; return !!(s && s.talk); }; // [first15] nobody is interrupted
let titleTo = 0;
const titleShown = () => performance.now() < titleTo;
/** Sizes read once (on init / resize), never per frame. */
function layout() {
  if (!d) return;
  dpr = Math.min(2, root.devicePixelRatio || 1);
  const r = d.compass.getBoundingClientRect();
  cw = Math.round((r.width || 520) * dpr); ch = Math.round((r.height || 60) * dpr);
  if (d.compass.width !== cw || d.compass.height !== ch) { d.compass.width = cw; d.compass.height = ch; }
  if (WB.rhythm && WB.rhythm.resize) WB.rhythm.resize();
}
function reset() {
  hpKey = ''; chKey = ''; phase = ''; talkKey = ''; barKey = ''; noteKey = ''; primed = false; gaugeT = 0;
  if (!d) return;
  if (d.talk) d.talk.hidden = true;
  WB.ui.clearToasts();
  for (const l of labels) l.el.hidden = true;
  d.regioncard.classList.remove('show'); d.notice.classList.remove('on');
  if (WB.teach && WB.teach.reset) WB.teach.reset();
  hush = null; bellLine = ''; // [guide]
}
function used(a) { if (WB.teach && WB.teach.done) WB.teach.done(a); }
/** [guide] The sim has just said something the next frame will show. */
function noteDue() { const s = WB.game && WB.game.sim ? WB.game.sim() : null; return !!(s && s.noteTime > 0.35 && s.note && !(bellLine && s.note === bellLine) && !(WB.teach && WB.teach.owns && WB.teach.owns(WB.text.name(s.note)))); }

// ---------------------------------------------------------------- region title (vertical brush, left third, 3 s)
function regionCard(name, sealText) {
  if (!d || !name) return;
  const c = d.regioncard; titleTo = performance.now() + 3500;
  WB.ui.cutText(d.rcName, WB.text.name(name)); // [ui] one paper letter under the other
  d.rcSeal.textContent = '';
  d.rcSeal.appendChild(WB.ui.seal(sealText || String(name).slice(0, 1), { size: 30, shape: 'square', tone: 'zhu' }));
  c.classList.add('show');
  if (c.animate && !WB.ui.reduced()) c.animate([{ opacity: 0, transform: 'translateY(-10px) scaleY(.6)' }, { opacity: 1, transform: 'none', offset: 0.1 }, { opacity: 1, transform: 'none', offset: 0.82 }, { opacity: 0, transform: 'translateY(4px)' }], { duration: 3600, easing: 'ease-out', fill: 'both' });
  else if (c.animate) c.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 3600, fill: 'both' });
}

// ---------------------------------------------------------------- events → what the world says
function onEvent(ev, sim) {
  const s = String(ev), i = s.indexOf(':'), id = i < 0 ? s : s.slice(0, i), arg = i < 0 ? '' : s.slice(i + 1);
  if (id === 'region' && arg) { const r = W.get('region', arg), go = () => regionCard(r.name, r.seal || r.name.slice(0, 1)), when = (n) => { if (n > 0 && ((WB.questUi && WB.questUi.speaking && WB.questUi.speaking(true)) || (root.innerWidth < 701 && WB.ui.toasting && WB.ui.toasting()))) setTimeout(when, 300, n - 1); else go(); }; if (r && r.name) { if (WB.questUi && WB.questUi.busy()) WB.questUi.later(go); else when(24); } return; } // [first15] nor over the sentence that is being read, nor (on a phone, where both stand at the same height) over a slip // [guide] a place's name waits for a voice
  if (id === 'win' || id === 'bell') { hpKey = ''; }
  if (id === 'bell') { bellFlashT = 4; if (sim && sim.quest) bellLine = sim.note || ''; return; } // [guide] the flower speaks for the bell (questUi: `flower:<n>`); what a rung bell does in a duel is said after the first two
  let text = '', o = null;
  if (id === 'discover') {
    const j = arg.indexOf(':'), kind = arg.slice(0, j), what = arg.slice(j + 1);
    if (kind === 'creature' && has('life.seen.' + what)) { text = T('life.seen.' + what); o = { seal: '见', tone: 'jin', hold: 5, cls: 'quiet' }; }
    else if (kind === 'place') { const nm = placeName(what); if (nm) { text = nm; o = { seal: '至', hold: 3.2, sub: T('toast.place') }; } }
  } else if (id === 'weave') { text = T('toast.weave'); o = { seal: '织', tone: 'jin' }; }
  else if (id === 'kun.ride') { text = T('toast.kun'); o = { seal: '鲲', tone: 'jin', hold: 4.2 }; }
  else {
    const tk = { lesson: 'toast.lesson', row: 'toast.row', patch: 'toast.patch', deliver: 'toast.deliver', course: 'toast.course' }[id];
    if (tk && arg) { const nm = toastName(id, arg); text = T(tk); o = { seal: { lesson: '学', row: '灯', patch: '花', deliver: '萤', course: '径' }[id], tone: 'zhu', sub: nm || '' }; }
  }
  if (!text) return;
  if (o.cls === 'quiet') { hush = { text, o, at: performance.now() }; return; } // [guide]
  // never over a duel's first bars: hold them until she is exploring again
  loud(); WB.ui.toast(text, o); // the kit holds it while a duel runs or the sim's own line shows
}
// [guide] a small sighting (a fox, a flight of cranes) gives way: it waits until nobody has had anything to say for a while, is forgotten
// after 12 s, and leaves at once when something comes that matters
let hush = null, loudAt = 0, calmAt = 0, frameN = 0, bellLine = '';
function loud() { loudAt = performance.now(); const h = document.getElementById('slips'); if (h) for (const n of [...h.children]) if (n.classList.contains('quiet')) n.remove(); }
function sightings() {
  if (!hush) return; const t = performance.now(), h = document.getElementById('slips');
  if (t - hush.at > 12000) { hush = null; return; }
  if (noteShown || phase === 'fight' || titleShown() || d.hud.classList.contains('qopen') || (h && h.children.length) || (WB.questUi && WB.questUi.busy()) || (WB.teach && WB.teach.showing && WB.teach.showing())) { calmAt = t; return; }
  if (t - calmAt < 900 || t - loudAt < 3000) return;
  const q = hush; hush = null; WB.ui.toast(q.text, q.o);
}
function placeName(id) {
  if (has('place.' + id)) return T('place.' + id);
  const r = W.get && (W.get('place', id) || W.get('region', id)); return WB.text.name((r && r.name) || '');
}
function toastName(id, arg) {
  if (id === 'lesson') return T('lesson.' + arg);
  const kind = id === 'deliver' ? 'patch' : id, o = W.get(kind, arg);
  return WB.text.name((o && o.name) || ((o && o.region && W.get('region', o.region) && W.get('region', o.region).name) || ''));
}

// ---------------------------------------------------------------- speech: a small scroll with a tail over the speaker
let talkKey = '', talkOn = false, talkW = 0, talkVw = 0, talkTail = 0;
const head = { x: 0, y: 0, z: 0 };
function bubble(sim, project) {
  const b = d.talk, tk = sim.talk, on = !!(tk && tk.npc && sim.phase !== 'fight'); if (on !== talkOn) { talkOn = on; d.hud.classList.toggle('talking', on); } // [first15] style.css: the touch buttons step back while she stands before somebody
  if (!tk || !project || sim.phase === 'fight' || (sim.quest && sim.quest.scene)) { if (!b.hidden) { b.hidden = true; talkKey = ''; } return; } // [guide] a story is told on the slip: one voice at a time
  const npc = tk.npc ? W.get('npc', tk.npc) : null, note = tk.note ? W.get('note', tk.note) : null;
  if (!npc && !note) { b.hidden = true; return; }
  if (npc) { head.x = npc.pos.x; head.y = npc.pos.y + (WB.verbs ? WB.verbs.npcHead(npc) : 1.45) + 0.55; head.z = npc.pos.z; }
  else { head.x = note.pos.x; head.y = note.pos.y + 1.2; head.z = note.pos.z; }
  const sp = project(head);
  if (!sp) { b.hidden = true; return; }
  const key = (tk.npc || tk.note) + '|' + (tk.key || tk.text);
  if (key !== talkKey) {
    talkKey = key; talkW = 0;
    d.talkName.textContent = npc ? (has('npc.' + npc.who + '.name') ? T('npc.' + npc.who + '.name') : (WB.cast ? WB.cast.name(npc.who) : '')) : T('talk.note');
    d.talkLine.textContent = tk.key ? T(tk.key) : WB.text.name(tk.text || ''); /* [bugs] a slip's line in the page's language */
   
    const who = npc && WB.figure && WB.figure.has(npc.who) ? npc.who : ''; // [orch] 8 the speaker's picture at the balloon's left
    if ((d.talk.dataset.who || '') !== who) { d.talk.dataset.who = who; const old = d.talk.querySelector('.fig'); if (old) old.remove(); if (who) d.talk.appendChild(WB.figure.person(who, { w: 64, h: 76 })); }
  }
  b.hidden = false;
  const hold = sim.vb ? sim.vb.hold : 0, out = sim.p.lock ? 1 : Math.max(0, Math.min(1, (7 - hold) / 1.2));
  b.style.opacity = (Math.min(1, tk.t / 0.35) * out).toFixed(2);
  // the whole balloon stays on the screen; its tail goes on pointing at the speaker
  const vw = root.innerWidth; if (!talkW || talkVw !== vw) { talkVw = vw; talkW = b.offsetWidth; }
  const half = talkW / 2, lo = half + (b.dataset.who ? 36 : 10), hi = vw - half - 10, x = lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, sp.x)), y = Math.max(80, sp.y);
  const tail = Math.round(Math.max(26 - half, Math.min(half - 30, sp.x - x))); if (tail !== talkTail) { talkTail = tail; b.style.setProperty('--tail', tail + 'px'); }
  b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
}

// ---------------------------------------------------------------- world labels (≤ 3, nearest first)
function label(i) {
  while (labels.length <= i) {
    const e = document.createElement('div'); e.className = 'wlabel'; e.hidden = true;
    const n = document.createElement('b'), s = document.createElement('small'); e.append(n, s);
    d.labels.appendChild(e); labels.push({ el: e, n, s, key: '' });
  }
  return labels[i];
}
function place(i, sx, sy, key, name, sub, cls) {
  const L = label(i);
  if (L.key !== key) { L.key = key; L.n.textContent = name; L.s.textContent = sub; L.el.className = 'wlabel ' + cls; }
  L.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%)`;
  L.el.hidden = false;
}
function labelsPass(sim, project, cam) {
  let n = 0, m = 0;
  if (project) {
    const P = sim.p.pos;
    if (sim.phase !== 'fight') for (const b of W.bells) { // no name tags while she fights
      if (m >= cand.length) break;
      const dist = Math.hypot(b.pos.x - P.x, b.pos.y - P.y, b.pos.z - P.z);
      if (dist > 160) continue;
      tmpP.x = b.pos.x; tmpP.y = b.pos.y + 3; tmpP.z = b.pos.z;
      const s = project(tmpP); if (!s) continue;
      const c = cand[m++]; c.d = dist; c.kind = 0; c.ref = b; c.x = s.x; c.y = s.y;
    }
    if (sim.phase !== 'fight') for (const g of W.gates) {
      if (m >= cand.length) break;
      const a = g.arena, dist = Math.hypot(a.x - P.x, a.z - P.z);
      if (dist > 700 || dist < g.trigger + 6) continue;
      tmpP.x = a.x; tmpP.y = a.y + 30; tmpP.z = a.z;
      const s = project(tmpP); if (!s) continue;
      const c = cand[m++]; c.d = dist * 0.4; c.kind = 1; c.ref = g; c.x = s.x; c.y = s.y; // gates weigh nearer
    }
    // pick the 3 nearest (selection, no allocation)
    for (let k = 0; k < 3 && k < m; k++) {
      let best = k; for (let j = k + 1; j < m; j++) if (cand[j].d < cand[best].d) best = j;
      if (best !== k) { const t = cand[k]; cand[k] = cand[best]; cand[best] = t; }
      const c = cand[k];
      if (c.kind === 0) { const rung = sim.visited.has(c.ref.id); place(n++, c.x, c.y, c.ref.id + rung, WB.text.name(c.ref.name), T(rung ? 'hud.bell.rung' : 'hud.bell.silent'), rung ? 'rung' : ''); }
      else place(n++, c.x, c.y, 'gate' + c.ref.id, WB.text.name(c.ref.name) || T('hud.gate'), '', 'gate');
    }
  }
  for (let i = n; i < labels.length; i++) if (!labels[i].el.hidden) labels[i].el.hidden = true;
  // off-screen keeper: a small gold arrowhead on the edge
  const ar = d.bossarrow;
  if (sim.phase === 'fight' && sim.boss) {
    const s = project ? project(sim.boss.pos) : null, w = root.innerWidth, h = root.innerHeight;
    if (s && s.x > 24 && s.x < w - 24 && s.y > 24 && s.y < h - 24) { if (!ar.hidden) ar.hidden = true; return; }
    const yaw = cam ? cam.yaw : sim.p.yaw, B = sim.boss.pos, C = cam && cam.pos ? cam.pos : sim.p.pos;
    const dx = B.x - C.x, dz = B.z - C.z;
    const fwd = dx * Math.sin(yaw) + dz * Math.cos(yaw), rgt = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    let a = Math.atan2(rgt, fwd);
    if (s) a = Math.atan2(s.x - w / 2, -(s.y - h / 2));
    const rx = w / 2 - 34, ry = h / 2 - 34, x = w / 2 + Math.sin(a) * rx, y = h / 2 - Math.cos(a) * ry;
    ar.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) rotate(${(a + Math.PI / 2).toFixed(3)}rad)`;
    ar.hidden = false;
  } else if (!ar.hidden) ar.hidden = true;
}

// ---------------------------------------------------------------- [orch] 9 the hand on the mouse: which way, how far
let steerK = 0, steerA = 0, steerR = 0;
function steer(dt) {
  const n = d.steer; if (!n) return; const m = WB.input && WB.input.hand ? WB.input.hand() : null, x = m && m.on ? m.x : 0, y = m && m.on ? m.y : 0, r = Math.min(1, Math.hypot(x, y)), want = m && m.on && m.fly > 0.4 && r > 0.14 ? Math.min(1, (r - 0.08) * 3.2) : 0;
  steerK += (want - steerK) * Math.min(1, dt * 12); if (steerK < 0.02) { if (!n.hasAttribute('hidden')) n.setAttribute('hidden', ''); return; }
  const f = WB.feel && WB.feel.post, w = root.innerWidth, h = root.innerHeight, cx = f ? f.lx * w : w / 2, cy = f ? (1 - f.ly) * h : h * 0.6, a = r > 0.1 ? steerA = Math.atan2(-y, x) : steerA, q = r > 0.1 ? steerR = r : steerR, R = (0.06 + 0.085 * q) * h + 14; // (it fades out where it stood)
  n.removeAttribute('hidden'); n.style.opacity = steerK.toFixed(2); n.style.transform = `translate(${(cx + Math.cos(a) * R).toFixed(1)}px,${(cy + Math.sin(a) * R).toFixed(1)}px) translate(-50%,-50%) rotate(${a.toFixed(3)}rad) scale(${(0.8 + 0.35 * q).toFixed(3)})`;
}

// ---------------------------------------------------------------- compass: a curved paper ribbon at the top, its ends fade out
let K = null;
function compass(sim, cam, clock) {
  const g = compassCtx, k = dpr, w = cw, h = ch;
  if (!w || !h) return;
  if (!K) K = WB.ui.tokens();
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
  const yaw = cam ? cam.yaw : sim.p.yaw, span = Math.PI * 0.5, cx = w / 2, H = 25 * k;
  // the ribbon: a circle of radius R; y0 = its middle line at the top
  const R = w * 2.6, y0 = 22 * k, cy = y0 + R, half = Math.asin(Math.min(1, (w * 0.47) / R));
  const A = (off) => -Math.PI / 2 + off / span * half;
  const arc = (r, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2 - half, -Math.PI / 2 + half); g.stroke(); };
  g.globalAlpha = 1; g.lineCap = 'butt';
  arc(R - 2 * k, H + 6 * k, 'rgba(44,36,66,0.16)'); arc(R, H + 6 * k, '#fff'); arc(R, H, K.zq1);
  // ticks and letters stand on the ribbon, square to its curve
  const at = (off, fn) => { const a = A(off); g.save(); g.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.rotate(a + Math.PI / 2); fn(); g.restore(); };
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let deg = 0; deg < 360; deg += 15) {
    const off = angDiff(deg * Math.PI / 180, yaw); if (Math.abs(off) > span) continue;
    at(off, () => {
      if (deg % 90 === 0) { g.fillStyle = deg === 0 ? K.zhu : K.jin2; g.font = `600 ${17 * k}px ${K.brush}`; g.fillText(T(['hud.compass.n', 'hud.compass.e', 'hud.compass.s', 'hud.compass.w'][deg / 90]), 0, 1 * k); }
      else { g.fillStyle = K.yin2; g.globalAlpha = deg % 45 ? 0.4 : 0.75; g.fillRect(-0.75 * k, H / 2 - (deg % 45 ? 6 : 10) * k, 1.5 * k, (deg % 45 ? 5 : 9) * k); g.globalAlpha = 1; }
    });
  }
  const Pp = sim.p.pos;
  // stickers: diamonds = gates and the keeper, round = bells she has rung
  const mark = (b, col, size, round) => {
    const off = angDiff(b, yaw); if (Math.abs(off) > span) return;
    at(off, () => { const s = size * k; g.beginPath(); if (round) g.arc(0, -H * 0.2, s, 0, 7); else { g.moveTo(0, -s * 1.25); g.lineTo(s, 0); g.lineTo(0, s * 1.25); g.lineTo(-s, 0); g.closePath(); } g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 3.4 * k; g.stroke(); g.fillStyle = col; g.fill(); });
  };
  for (const b of W.bells) {
    const dx = b.pos.x - Pp.x, dz = b.pos.z - Pp.z, bear = Math.atan2(dx, dz);
    if (sim.visited.has(b.id)) mark(bear, '#23897f', 3.2, true);
    else if (dx * dx + dz * dz < 62500) {
      // "you can hear it": rings of sound that open on the ribbon, no exact marker
      const off = angDiff(bear, yaw); if (Math.abs(off) > span) continue;
      const u = (clock * 0.6) % 1;
      at(off, () => { g.strokeStyle = '#23897f'; g.lineWidth = 2 * k; for (let q = 0; q < 2; q++) { const v = (u + q * 0.5) % 1; g.globalAlpha = (1 - v) * 0.85; g.beginPath(); g.ellipse(0, 0, (4 + 22 * v) * k, (3 + 8 * v) * k, 0, 0, 7); g.stroke(); } g.globalAlpha = 1; });
    }
  }
  for (const gt of W.gates) mark(Math.atan2(gt.arena.x - Pp.x, gt.arena.z - Pp.z), '#f0a83a', 5);
  if (sim.phase === 'fight' && sim.boss) mark(Math.atan2(sim.boss.pos.x - Pp.x, sim.boss.pos.z - Pp.z), K.zhu, 5.5);
  // [guide] the red knot: where the thread leads (what she carries: a paler one); behind her it waits at the ribbon's end
  const kn = WB.questUi ? WB.questUi.knots() : null, tie = (x, z, col, size) => {
    const off0 = angDiff(Math.atan2(x - Pp.x, z - Pp.z), yaw), lim = span * 0.72, off = Math.max(-lim, Math.min(lim, off0));
    at(off, () => {
      const s = size * k; g.lineJoin = g.lineCap = 'round';
      for (let q = 0; q < 2; q++) { // the white cut edge, then the thread: two loops, two ends, the knot between
        g.strokeStyle = q ? col : '#fff'; g.lineWidth = (q ? 2.6 : 6) * k; g.beginPath();
        g.moveTo(0, 0); g.bezierCurveTo(-s * 1.1, -s * 1.5, -s * 2.1, -s * 0.2, 0, 0); g.moveTo(0, 0); g.bezierCurveTo(s * 1.1, -s * 1.5, s * 2.1, -s * 0.2, 0, 0);
        g.moveTo(0, 0); g.lineTo(-s * 0.62, s * 1.35); g.moveTo(0, 0); g.lineTo(s * 0.62, s * 1.35); g.stroke();
      }
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, s * 0.42, 0, 7); g.fill(); g.lineCap = 'butt';
    });
  };
  if (kn && kn.on2) tie(kn.x2, kn.z2, '#ef9a7d', 6);
  if (kn && kn.on) tie(kn.x, kn.z, K.zhu, 7.5);
  // the ends fade; the pointer stays solid
  g.globalCompositeOperation = 'destination-in';
  const f = g.createLinearGradient(0, 0, w, 0); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.2, '#000'); f.addColorStop(0.8, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = f; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round'; g.fillStyle = K.zhu; g.strokeStyle = '#fff'; g.lineWidth = 3 * k;
  g.beginPath(); g.moveTo(cx - 7 * k, 3 * k); g.lineTo(cx + 7 * k, 3 * k); g.lineTo(cx, 13 * k); g.closePath(); g.stroke(); g.fill();
}

// ---------------------------------------------------------------- per frame
const set = (e, cls, on) => { if (e.classList.contains(cls) !== on) e.classList.toggle(cls, on); };
let fdt = 1 / 60; // [bugs] the frame in real seconds (30, 60, 120, 144 a second)
function update(sim, o) {
  const t0 = performance.now(); fdt = o && o.dt > 0 ? Math.min(0.1, o.dt) : 1 / 60;
  if (WB.rhythm) WB.rhythm.update(sim, o, !d || d.hud.hidden); // [feel] the rhythm HUD (src/ui/rhythm.js)
  if (d && !d.hud.hidden) { frameHud(sim, o); steer(fdt); }
  if (WB.teach && WB.teach.update) WB.teach.update(sim, o);
  if (WB.folds) WB.folds.tick(sim, fdt); // [arts] the fold she carries
  if (WB.questUi && d && !d.hud.hidden) WB.questUi.update(sim, o); // [guide]
  if (hush && d && frameN++ % 12 === 0) sightings(); // [guide]
  meter(t0);
}
/** WB.hud.stats: EMA and 5 s peak of the interface's CPU per frame (hud + rhythm + teach; the minimap adds itself via meterAdd). */
let extra = 0;
function meterAdd(ms) { extra += ms; }
function meter(t0) {
  const ms = performance.now() - t0 + extra; extra = 0;
  stats.ms = stats.ms * 0.95 + ms * 0.05;
  if (ms > peakWin) peakWin = ms;
  if (t0 - peakAt > 5000) { stats.peak = peakWin; peakWin = 0; peakAt = t0; }
  if (ms > stats.peak) stats.peak = ms;
}
function frameHud(sim, o) {
  const p = sim.p, ph = sim.phase, frame = o.frame || 0, dt = fdt, fight = ph === 'fight';
  labelsPass(sim, o.project, o.camera);
  bubble(sim, o.project);
  // phase change: the exploring pieces step back in a duel; held slips are released after it
  if (ph !== phase) {
    phase = ph; set(d.hud, 'duel', fight);
  }
  // compass: shown while turning or something is near
  const yaw = o.camera ? o.camera.yaw : p.yaw, yr = Math.abs(angDiff(yaw, lastYaw)) / dt; lastYaw = yaw;
  if (yr > 0.5) turnT = 1.4; else turnT = Math.max(0, turnT - dt);
  if (frame % 15 === 0) {
    let near = fight;
    if (!near) for (const b of W.bells) { if (sim.visited.has(b.id)) continue; const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z; if (dx * dx + dz * dz < 62500) { near = true; break; } }
    if (!near) for (const g of W.gates) { const dx = g.arena.x - p.pos.x, dz = g.arena.z - p.pos.z; if (dx * dx + dz * dz < 160000 && !sim.won.has(g.id)) { near = true; break; } }
    nearT = near ? 1 : 0;
  }
  const compOn = turnT > 0 || nearT > 0 || !!(WB.questUi && WB.questUi.knots().show); // [guide] while the thread is asked for
  set(d.compass, 'on', compOn);
  if (compOn && frame % 2 === 0) compass(sim, o.camera, o.clock || 0);
  if (frame % 4 !== 0) return;
  // vitals: bells + 灵符; rest at 60 % after 4 s unchanged
  const full = WB.sim.profiles[sim.mode].hp, hp = Math.max(0, p.hp), key = hp + '/' + full;
  if (hpKey !== key) {
    hpKey = key; vitT = 4;
    d.hp.setAttribute('aria-label', T('hud.hp', hp, full));
    while (d.hp.children.length < full) d.hp.appendChild(document.createElement('i'));
    for (let i = 0; i < d.hp.children.length; i++) { const b = d.hp.children[i]; b.hidden = i >= full; b.className = i < hp ? 'bell' : 'bell broken'; }
  }
  const chg = String(p.charge | 0);
  if (chKey !== chg) {
    chKey = chg; vitT = 4; d.charge.setAttribute('aria-label', T('hud.charge') + ' ' + chg);
    const n = Math.min(9, p.charge | 0);
    while (d.charge.children.length < n) d.charge.appendChild(document.createElement('i'));
    for (let i = 0; i < d.charge.children.length; i++) d.charge.children[i].hidden = i >= n;
  }
  vitT = Math.max(0, vitT - dt * 4);
  set(d.vitals, 'rest', vitT <= 0 && !fight);
  // the wind arc: only while she rides
  const wind = typeof p.wind === 'number' ? Math.max(0, Math.min(1, p.wind)) : 0;
  const riding = !!(p.windOn || p.lane) || wind > 0.25;
  if (riding !== windOn) { windOn = riding; set(d.windarc, 'on', riding); }
  if (riding) { const pc = Math.round(wind * 100); if (pc !== windPct) { windPct = pc; d.windbar.style.strokeDashoffset = String(100 - pc); } }
  // height / speed: two tiny numbers while they change fast
  const spd = typeof p.speed === 'number' ? p.speed : Math.hypot(p.vel.x, p.vel.y, p.vel.z), alt = p.pos.y;
  const fast = primed && (Math.abs(alt - lastAlt) / (4 * dt) > 7 || Math.abs(spd - lastSpd) / (4 * dt) > 10); primed = true;
  lastAlt = alt; lastSpd = spd;
  if (fast) gaugeT = 1.6; else gaugeT = Math.max(0, gaugeT - 4 * dt);
  d.alt.textContent = String(Math.round(alt)); d.speed.textContent = String(Math.round(spd));
  set(d.gauges, 'on', gaugeT > 0 && !fight);
  // moon window: steps back while flying fast or in a duel; the bell count flashes after a bell
  const md = fight ? 'hide' : spd > 34 ? 'dim' : '';
  if (md !== mapDim) { mapDim = md; d.moonwin.dataset.dim = md; }
  bellFlashT = Math.max(0, bellFlashT - 4 * dt);
  d.bellcounter.textContent = T('hud.bells', sim.visited.size, W.bells.length);
  set(d.bellcounter, 'on', bellFlashT > 0);
  // the sim's line: one slip at the left
  const note = sim.noteTime > 0 && !(bellLine && sim.note === bellLine) ? WB.text.name(sim.note) : '', teachOwns = WB.teach && WB.teach.owns && WB.teach.owns(note);
  if (d.noteLine.textContent !== (teachOwns ? '' : note)) d.noteLine.textContent = teachOwns ? '' : note;
  const showNote = !!note && !teachOwns && sim.noteTime > 0.35;
  if (showNote !== noteShown) { noteShown = showNote; set(d.notice, 'on', showNote); }
  if (showNote && note !== noteKey) { noteKey = note; d.notice.style.setProperty('--sway', ((note.length % 7) - 3) * 0.35 + 'deg'); }
  // duel: three movement seals + the arc
  d.bossbar.hidden = !fight || !sim.boss;
  if (fight && sim.boss) songBar(sim);
}
/** [combat] the movements: three seal places, the current one an arc that empties as her ring breaks. */
let barKey = '', nameWas = '', slimWas = false;
function songBar(sim) {
  const b = sim.boss, i = b.song !== undefined ? b.song : b.spell || 0, list = (WB.sim.songs && WB.sim.songs(sim)) || WB.sim.spells || []; // the movements of whoever plays now
  const sp = list[i] || list[0] || { name: '' }, total = b.songs || list.length || 1;
  const nm = WB.text.name(b.name) || T('boss.xianyue.name'), slim = root.innerWidth <= 700; // [guide] a narrow page: her name without her office
  if (nm !== nameWas || slim !== slimWas) { nameWas = nm; slimWas = slim; d.bossname.textContent = slim ? nm.split('·').pop().trim() : nm; }
  const sn = WB.text.name(sp.name); if (d.spell.textContent !== sn) d.spell.textContent = sn;
  const sc = T('hud.song.of', i + 1, total); if (d.spellcount.textContent !== sc) d.spellcount.textContent = sc;
  const pct = 100 * Math.max(0, b.hp) / (b.max || 1);
  d.bosshealth.style.strokeDashoffset = (100 - pct).toFixed(1); d.track.setAttribute('aria-valuenow', String(Math.round(pct)));
  const left = b.limit ? Math.max(0, 1 - (b.time || 0) / b.limit) : 1;
  d.songtime.style.transform = 'scaleX(' + left.toFixed(3) + ')'; d.timetrack.setAttribute('aria-valuenow', String(Math.round(left * 100)));
  set(d.timetrack, 'low', left < 0.2);
  const grades = (sim.duel && sim.duel.grades) || [];
  while (d.gradeMarks.length < total) { const m = document.createElement('i'); d.grades.appendChild(m); d.gradeMarks.push(m); }
  for (let k = 0; k < d.gradeMarks.length; k++) {
    const m = d.gradeMarks[k], g = grades[k] || '', key = g + (k === i ? '*' : '');
    m.hidden = k >= total;
    if (m.dataset.k === key) continue;
    const was = m.dataset.k || '';
    m.dataset.k = key; m.className = (g ? 'g-' + g : '') + (k === i && !g ? ' now' : '');
    m.textContent = '';
    const txt = T('grade.' + (g || 'none'));
    if (g) {
      m.appendChild(WB.ui.seal(txt, { size: 30, shape: g === 'harmony' ? 'round' : 'square', tone: g === 'harmony' ? 'jin' : 'zhu' }));
      const lbl = document.createElement('span'); lbl.className = 'sr'; lbl.textContent = txt; m.appendChild(lbl);
      if (barKey === 'live' && (was === '' || was === '*')) { // stamped just now
        if (m.animate && !WB.ui.reduced()) m.animate([{ transform: 'scale(1.6) rotate(-8deg)', opacity: 0 }, { transform: 'scale(.92)', opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.3,1.4,.6,1)' });
        WB.ui.sound('ui.seal');
      }
    } else { const t = document.createElement('span'); t.className = 'mv-empty'; t.textContent = txt; m.appendChild(t); }
  }
  barKey = 'live';
}

WB.hud = { init, update, onEvent, used, reset, regionCard, layout, stats, meterAdd, noteShown: () => noteShown, titleShown, loud /* [guide] */ };
})(typeof globalThis !== 'undefined' ? globalThis : this);
