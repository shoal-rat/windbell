/* WB.rhythm — the rhythm HUD (owner: feel). DOM + two small 2D canvases inside #hud; reads sim state only.
   · every line is a strip of paper: white rim, coloured core (ink circle, vermilion closing ring, gold in 和鸣)
   · the beat ring round the aim point: a ring closing onto a fixed circle exactly at each beat (s.beat.ph, len), a lighter
     tick on half-beats, the downbeat marked, the colour of the song; four resonance pips (p.res, p.resT); gold and breathing
     during 和鸣 with the bars left
   · judgement 妙 / 准 / 散 written at the ring with a brush stroke (system serif + CSS, no images), early / late as a short
     arc before / after the ring, the combo growing with a pulse and fading quietly when it breaks
   · the track: a strip of paper at the top — title, three movements, sections as cut-paper hills, the playhead, 余韵 marked; a title
     card (piece · BPM · keeper) for two beats when a duel starts
   · outside duels a chart only shows as a faint heartbeat; hidden when s.beat is absent or off.
   A: WB.rhythm.update(sim, {project, camera}, hidden) once a frame (WB.hud.update calls it) · WB.rhythm.stats {ms}.
   Cost: transforms / opacity only (no layout reads), ring ≤ 240² canvas redrawn per frame, track redrawn at 30 Hz.
   [feel] 7b honest time: in a duel the ring is drawn from the audio clock at draw time (WB.audio.time(): the beat as HEARD,
   output latency and calibration included), the sim's song time only without sound · the downbeat lights the ticks gold ·
   a new section turns the circle gold for one bar · the streak grows (16 in a row: a second closing ring half a beat ahead;
   32: the combo in gold).
   [door] 8q the song's ticket (docs/api/ui.md §duel): beside her arc a slip of paper with the rank she is on her way to (one stamp,
   it snaps when it changes), the points (seven wheels) and the distance to her own best run; silent for two bars and in the encore ·
   the chain, from 10 on, big and light at the traveller's lower right, stepping back when a bullet crosses it · early / late = a small
   tick left / right of the ring, the last three stay a moment · the first lesson: four clappers in her bar, four under the traveller.
   Reads s.score (docs/api/score.md); without it only the chain (p.combo) shows. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const T = (k, ...a) => WB.text.t(k, ...a);
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const SIZE = 240, C0 = SIZE / 2, R0 = 42, OPEN = 44;   // css px: canvas, centre, fixed circle radius, closing travel
const GOLD = '#f0a83a', INK = '#27305f', ZHU = '#d8412c', TEAL = '#23897f', YIN2 = '#6f6b88', WHITE = '#fff', TH = 44; // [ui] the interface's papers (style.css tokens); TH: the song strip's height

let d = null, dpr = 1, ax = 0, ay = 0, aimInit = false, lastJudgeT = -1, lastCombo = 0, comboShown = false, cardUntil = -1, noCard = false, padN = 0;
const ringCur = {}; let secWas = -1, secAt = -9; // [feel] 7b
let edgeWas = 0, chartRef = null, phaseWas = '', trackW = 0, trackFrame = 0, staticCv = null, afterglow = [null, null, null];
const stats = { ms: 0 };
const tmp = { x: 0, y: 0, z: 0 };

function el(tag, cls, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
function build() {
  const host = document.getElementById('hud') || document.body;
  d = {};
  d.wrap = el('div', 'rhythm', host); d.wrap.id = 'rhythm'; d.wrap.setAttribute('aria-hidden', 'true');
  d.pos = el('div', 'r-pos', d.wrap);
  d.ring = el('canvas', 'r-ring', d.pos);
  d.judge = el('div', 'r-judge', d.pos); d.jt = el('b', '', d.judge); d.brush = el('i', 'r-brush', d.judge);
  // [door] 8q the chain: a fixed place at the traveller's lower right (not on the ring), so the eye finds it
  d.combo = el('div', 'r-chain', d.wrap); d.cring = el('i', 'r-chain-ring', d.combo); d.cn = el('b', '', d.combo); d.cl = el('small', '', d.combo); d.cl.textContent = T('door.chain.u');
  d.harm = el('div', 'r-harm', d.pos);
  d.track = el('canvas', 'r-track', d.wrap);
  d.card = el('div', 'r-card', d.wrap); d.ct = el('b', '', d.card); d.cs = el('span', '', d.card);
  ticketBuild(); d.path = el('div', 'r-path', host); d.path.setAttribute('aria-hidden', 'true'); // [door] a wind path's strip
  d.rc = d.ring.getContext('2d'); d.tc = d.track.getContext('2d');
  d.hidden = true; d.wrap.style.display = 'none';
  resize();
}
function resize() {
  dpr = Math.min(2, root.devicePixelRatio || 1);
  d.ring.width = Math.round(SIZE * dpr); d.ring.height = Math.round(SIZE * dpr);
  trackW = Math.round(Math.min(560, Math.max(280, (root.innerWidth || 1280) * 0.42)));
  d.track.width = Math.round(trackW * dpr); d.track.height = Math.round(TH * dpr); d.track.style.width = trackW + 'px';
  staticCv = null; d.dpr = dpr;
  { const w = root.innerWidth || 1280, hh = root.innerHeight || 720, slim = w <= 700; chainAt.x0 = w / 2 + (slim ? -30 : 74); chainAt.x1 = chainAt.x0 + (slim ? 90 : 130); chainAt.y1 = hh - (slim ? 40 : hh < 460 ? 14 : 0.075 * hh); chainAt.y0 = chainAt.y1 - (slim ? 50 : 84); chainX = chainAt.x0; chainW = chainAt.x1 - chainAt.x0; chainD = 0; if (d && d.combo) d.combo.style.translate = ''; } // [door] where the chain stands (style.css .r-chain)
}
const chainAt = { x0: 0, y0: 0, x1: 0, y1: 0 }; let chainX = 0, chainW = 0, chainD = 0;

// ------------------------------------------------------------------ colours
function songColor(s) { return s.p && s.p.harmony > 0 ? GOLD : INK; } // [ui] ink on a white rim; 和鸣 turns it gold
let songsCache = null, songsFor = null;
function safeSongs(s) { if (songsFor === s.boss && songsCache) return songsCache; try { songsCache = WB.sim.songs(s); } catch (e) { songsCache = null; } songsFor = s.boss; return songsCache; }

// ------------------------------------------------------------------ ring
/** [feel] 7b the beat as heard now: the audio clock when the playing track is the chart's, else the sim's song time. */
function heard(B) {
  const A = WB.audio;
  let t = B.t;
  try { if (A && A.playing && A.playing() && A.chart && A.chart() === B.chart && B.chart && B.chart.beats) t = A.time(); } catch (e) { t = B.t; }
  if (t === B.t || !WB.chart || !WB.chart.at) { ringCur.ph = B.ph || 0; ringCur.inBar = B.inBar || 0; return ringCur; }
  return WB.chart.at(B.chart, t, ringCur);
}
function drawRing(s, fight) {
  const c = d.rc, B = s.beat, p = s.p, k = dpr;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, SIZE, SIZE);
  const hb0 = fight ? heard(B) : null; // [feel] 7b
  const col = songColor(s), ph = hb0 ? hb0.ph || 0 : B.ph || 0, pulse = B.pulse || 0, down = B.down || 0, meter = B.meter || 4;
  const harm = p.harmony > 0;
  // every line is a strip of paper: a white rim (it reads on night sky) round a coloured core (it reads on cloud)
  const strip = (r, core, lw, a) => { c.globalAlpha = a; c.strokeStyle = WHITE; c.lineWidth = lw + 3; c.beginPath(); c.arc(C0, C0, r, 0, TAU); c.stroke(); c.strokeStyle = core; c.lineWidth = lw; c.beginPath(); c.arc(C0, C0, r, 0, TAU); c.stroke(); };
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (!fight) {                                   // exploring: only a faint heartbeat
    strip(R0 * (1 + 0.05 * pulse), col, 1.2, 0.12 + 0.4 * pulse); c.globalAlpha = 1; return;
  }
  const R = harm ? R0 * (1 + 0.07 * down) : R0;
  if (B.sec !== secWas) { if (secWas >= 0) secAt = s.clock; secWas = B.sec; } // [feel] 7b a new section: one bar of gold
  const secK = clamp(1 - (s.clock - secAt) / Math.max(0.5, (B.len || 0.5) * meter), 0, 1);
  strip(R, secK > 0.02 ? GOLD : col, (harm ? 3.4 : 2.6) + 1.4 * Math.max(secK, pulse * 0.6), 0.72 + 0.28 * Math.max(pulse, secK));
  // half-beat ticks on the diagonals: light up around ph 0.5; the downbeat turns them gold
  const hb = Math.max(0, 1 - Math.abs(ph - 0.5) / 0.09), tk = Math.max(hb, down);
  for (let pass = 0; pass < 2; pass++) {
    c.globalAlpha = 0.3 + 0.7 * tk; c.strokeStyle = pass ? (down > 0.05 ? GOLD : col) : WHITE; c.lineWidth = (pass ? 2 : 5) + down;
    for (let q = 0; q < 4; q++) { const a = (q + 0.5) * TAU / 4; seg(c, a, R + 5, R + 8 + 4 * hb + 4 * down); }
  }
  // the closing ring: reaches the circle exactly on the next beat; doubled when the next beat is a downbeat
  const nextDown = (((hb0 ? hb0.inBar : B.inBar) || 0) + 1) % meter === 0;
  if ((p.combo || 0) >= 16) { // [feel] 7b streak of 16: a second, fainter ring closes half a beat ahead
    const u2 = (1.5 - ph) % 1; strip(R + OPEN * Math.pow(u2, 1.15), (p.combo || 0) >= 32 ? GOLD : TEAL, 1.6, 0.1 + 0.5 * (1 - u2) * (1 - u2));
  }
  {
    const u = 1 - ph, rr = R + OPEN * Math.pow(u, 1.15);
    strip(rr, harm ? GOLD : ZHU, nextDown ? 3.6 : 2.4, 0.18 + 0.82 * ph * ph);
    if (nextDown) for (let pass = 0; pass < 2; pass++) { // downbeat: four notches riding the ring
      c.globalAlpha = 0.25 + 0.75 * ph; c.lineWidth = pass ? 3 : 6; c.strokeStyle = pass ? (harm ? GOLD : ZHU) : WHITE;
      for (let q = 0; q < 4; q++) seg(c, q * TAU / 4 - TAU / 4, rr - 2, rr + 7);
    }
  }
  // resonance pips: four paper diamonds above the circle
  const res = p.res || 0, rt = p.resT || 0;
  for (let i = 0; i < 4; i++) {
    const a = -TAU / 4 + (i - 1.5) * 0.36, x = C0 + Math.cos(a) * (R + 20), y = C0 + Math.sin(a) * (R + 20) - 2;
    const fill = harm ? 1 : i < res ? 1 : i === res ? rt : 0;
    c.globalAlpha = 0.95; c.strokeStyle = WHITE; c.lineWidth = 3; diamond(c, x, y, 5.6); c.stroke();
    c.fillStyle = 'rgba(39,48,95,0.35)'; c.fill();
    if (fill > 0.02) { c.globalAlpha = 1; c.fillStyle = GOLD; diamond(c, x, y, 5.6 * (0.4 + 0.6 * fill)); c.fill(); }
  }
  // [door] early / late: a small tick left (early) or right (late) of the circle, further out the further off; the last three fade
  for (let i = 0; i < 3; i++) {
    const q = ticks[i], age = s.clock - q.t; if (!(age >= 0 && age < 1.1)) continue;
    const a = age < 0.35 ? 1 : 1 - (age - 0.35) / 0.75, off = clamp(Math.abs(q.err) / 0.11, 0, 1), x = C0 + (q.err < 0 ? -1 : 1) * (R + 9 + 17 * off), hh = q.k === 'miao' ? 4 : 6.5;
    for (let pass = 0; pass < 2; pass++) { c.globalAlpha = a; c.strokeStyle = pass ? (q.k === 'miao' ? GOLD : q.k === 'zhun' ? TEAL : YIN2) : WHITE; c.lineWidth = pass ? 3 : 6.4; c.beginPath(); c.moveTo(x, C0 - hh); c.lineTo(x, C0 + hh); c.stroke(); }
  }
  c.globalAlpha = 1;
}
function seg(c, a, r0, r1) { const ca = Math.cos(a), sa = Math.sin(a); c.beginPath(); c.moveTo(C0 + ca * r0, C0 + sa * r0); c.lineTo(C0 + ca * r1, C0 + sa * r1); c.stroke(); }
function diamond(c, x, y, r) { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 0.8, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.8, y); c.closePath(); }

// ------------------------------------------------------------------ judgement + combo (DOM, WAAPI: transform / opacity only)
const KF_J = [{ transform: 'translate(-50%,0) scale(1.45)', opacity: 0 }, { transform: 'translate(-50%,0) scale(0.96)', opacity: 1, offset: 0.18 }, { transform: 'translate(-50%,-2px) scale(1)', opacity: 1, offset: 0.65 }, { transform: 'translate(-50%,-8px) scale(1)', opacity: 0 }];
const KF_B = [{ transform: 'scaleX(0) skewX(-18deg)', opacity: 0.9 }, { transform: 'scaleX(1) skewX(-18deg)', opacity: 0.85, offset: 0.3 }, { transform: 'scaleX(1) skewX(-18deg)', opacity: 0 }];
const KF_C = [{ transform: 'translate(-50%,0) scale(1.28)' }, { transform: 'translate(-50%,0) scale(1)' }];
const OPT_J = { duration: 560, easing: 'cubic-bezier(.2,.8,.3,1)' }, OPT_B = { duration: 520, easing: 'ease-out' }, OPT_C = { duration: 170, easing: 'ease-out' };
function judge(s) {
  const J = s.judge;
  if (!J || J.t === lastJudgeT) return;
  lastJudgeT = J.t; { const q = ticks[tickN++ % 3]; q.t = s.clock; q.err = J.err || 0; q.k = J.kind; } // [door]
  d.jt.textContent = T('rhythm.' + J.kind);
  d.judge.className = 'r-judge j-' + J.kind;
  if (d.judge.animate) { d.judge.animate(KF_J, OPT_J); if (J.kind !== 'san') d.brush.animate(KF_B, OPT_B); }
}
/** [door] The chain (s.score.chain; the strikes in a row without it): from 10 on, at the traveller's lower right. A broken long one drops like a cut tag. */
function combo(s, o) {
  const p = s.p, n = s.phase !== 'fight' || lessonOn ? 0 : s.score ? s.score.chain | 0 : p.combo || 0;
  if (n !== lastCombo) {
    if (n >= 10) { d.cn.textContent = String(n); if (!comboShown) { d.combo.classList.add('on'); d.combo.classList.remove('lost'); comboShown = true; } if (n > lastCombo && (n % 10 === 0 || n === 10) && d.cn.animate) d.cn.animate(KF_C, OPT_C); }
    else if (comboShown) { d.combo.classList.toggle('lost', lastCombo >= 25); d.combo.classList.remove('on'); comboShown = false; }   // breaks quietly: a fade; from 25 on it falls
    lastCombo = n;
    d.combo.classList.toggle('gold', n >= 50);
  }
  if (comboShown && (frameN & 7) === 4 && chainW > 100 && o && o.project) { // [orch] 8t beside her, never on her: it moves along when she flies where it stands
    const q = o.project(p.pos), w = root.innerWidth; let dx = 0;
    if (q && q.x + 58 > chainX && q.x - 58 < chainX + chainW && q.y + 74 > chainAt.y0 && q.y - 90 < chainAt.y1) { dx = q.x + 58 - chainX; if (chainX + chainW + dx > w - 150) dx = q.x - 58 - chainX - chainW; }
    if (Math.abs(dx - chainD) > 5) { chainD = dx; chainAt.x0 = chainX + dx; chainAt.x1 = chainAt.x0 + chainW; d.combo.style.translate = dx ? Math.round(dx) + 'px 0' : ''; }
  }
  if (comboShown && (frameN & 7) === 0) { // never over bullets: it steps back while one crosses its place
    let busy = false; const E = s.enemy, P = p.pos;
    if (E && o && o.project) for (let i = 0; i < E.length && !busy; i++) { const e = E[i]; if (e.dead) continue; tmp.x = e.p.x; tmp.y = e.p.y; tmp.z = e.p.z; const a = tmp.x - P.x, b = tmp.y - P.y, c = tmp.z - P.z; if (a * a + b * b + c * c > 484) continue; const q = o.project(tmp); if (q && q.x > chainAt.x0 - 24 && q.x < chainAt.x1 + 24 && q.y > chainAt.y0 - 24 && q.y < chainAt.y1 + 24) busy = true; }
    if (busy !== chainBusy) { chainBusy = busy; d.combo.classList.toggle('back', busy); }
  }
}
let chainBusy = false, frameN = 0, tickN = 0;
const ticks = [{ t: -9, err: 0, k: '' }, { t: -9, err: 0, k: '' }, { t: -9, err: 0, k: '' }];
/** [door] chain:<25|50|100|200…>: a ring of paper opens once behind the number. */
function milestone() { if (d && d.cring.animate && !(WB.ui && WB.ui.reduced())) d.cring.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)' }); }

// ------------------------------------------------------------------ [door] 8q the ticket: rank on the way · points · against the best run
let tkOn = false, tkRank = '', tkDelta = null, tkDText = '', tkPts = -1;
function ticketBuild() {
  const U = WB.scoreUi, nameCard = document.querySelector('#bossbar .bossname') || d.wrap; // it hangs at the end of her name card, however long the name is
  d.md = el('div', 'r-md', nameCard); d.md.setAttribute('aria-hidden', 'true'); // left of the name: tier and number, practice, twist
  d.tk = el('div', 'r-tk', nameCard); d.tk.setAttribute('aria-hidden', 'true'); d.tkSt = el('span', 'r-tk-st', d.tk); const b = el('div', 'r-tk-b', d.tk);
  d.tkN = U ? U.digits(7) : el('span'); b.appendChild(d.tkN); d.tkD = el('span', 'r-tk-d num', b); d.stamps = {};
  d.les = el('div', 'r-les', d.wrap); d.lesCall = el('div', 'r-les-row call', d.les); d.lesT = el('p', '', d.les); d.lesAns = el('div', 'r-les-row ans', d.wrap);
  for (let i = 0; i < 4; i++) { d.lesCall.appendChild(clapper()); d.lesAns.appendChild(clapper()); }
}
/** A pair of wooden clappers cut from paper. */
function clapper() {
  const NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg'); v.setAttribute('viewBox', '0 0 46 42'); v.setAttribute('class', 'r-clap'); // the night watch's wood block: a hollow block with its slot, the stick on it once it has sounded
  v.innerHTML = '<path class="b" d="M6 18.5 40 16.5q3 0 2.8 3.4L42 33q-.3 3.4-3.6 3.5L8.5 38q-3.3 0-3.6-3.3L4 21.8q-.2-3.2 2-3.3z"/><path class="s" d="M11 29.5 35 28.3"/><g class="t"><path d="M41 3 25 14"/><circle cx="23.5" cy="15" r="4.2"/></g><path class="y" d="M7 11l4.5 3M13.5 4.5l3 5M23 2.5l.6 5"/>'; return v;
}
function ticket(s, fight) {
  const Q = s.score, B = s.beat, E = s.duel && s.duel.enc, m = (B.meter || 4);
  const on = !!(fight && Q && !lessonOn && !(E && E.on) && B.i >= 2 * m && WB.scoreUi);
  modeTag(s, fight);
  if (on !== tkOn) { tkOn = on; d.tk.classList.toggle('on', on); if (on) { tkRank = ''; tkPts = -1; } }
  if (!on || (frameN & 3)) return;
  const v = Q.pts | 0; if (v !== tkPts) { tkPts = v; d.tkN.set(v); }
  if (Q.rank && Q.rank !== tkRank) { // the stamp snaps to the new character
    const first = !tkRank, up = WB.scoreUi.rankAt(Q.rank) > WB.scoreUi.rankAt(tkRank); tkRank = Q.rank;
    if (!d.stamps[tkRank]) { d.stamps[tkRank] = WB.scoreUi.stamp(tkRank, 44); d.tkSt.appendChild(d.stamps[tkRank]); }
    for (const k in d.stamps) d.stamps[k].style.display = k === tkRank ? '' : 'none';
    if (!first && d.tkSt.animate && !(WB.ui && WB.ui.reduced())) d.tkSt.animate(up ? KF_UP : KF_DN, OPT_S);
  }
  const D = typeof Q.delta === 'number' && isFinite(Q.delta) ? Math.round(Q.delta / 10) * 10 : null;
  if (D !== tkDelta) {
    const fell = D !== null && tkDelta !== null && D < tkDelta - 400; tkDelta = D;
    const tx = D === null ? '' : WB.scoreUi.delta(D); if (tx !== tkDText) { tkDText = tx; d.tkD.textContent = tx; d.tk.classList.toggle('nobest', D === null); }
    d.tkD.classList.toggle('behind', D !== null && D < 0);
    if (fell && d.tkD.animate && !(WB.ui && WB.ui.reduced())) d.tkD.animate(KF_DIP, OPT_DIP);
  }
}
/** For the first time ahead of her best run (a flute says it): the distance beside her points leans forward once. */
const KF_AHEAD = [{ transform: 'scale(1)', color: '#c96a10' }, { transform: 'scale(1.55)', color: '#c96a10', offset: 0.22 }, { transform: 'scale(1.5)', color: '#c96a10', offset: 0.6 }, { transform: 'scale(1)' }], OPT_AHEAD = { duration: 900, easing: 'ease-out' };
function ahead() { if (d && tkOn && d.tkD.animate && !(WB.ui && WB.ui.reduced())) d.tkD.animate(KF_AHEAD, OPT_AHEAD); }
/** Which song sheet this is: the tier's chip with its number, 练 or the day's twist beside it. Built once a duel. */
let mdFor = null;
function modeTag(s, fight) {
  const D = fight ? s.duel : null; if (D === mdFor) return; mdFor = D; d.md.textContent = ''; d.md.classList.toggle('on', !!D);
  const U = WB.scoreUi; if (!D || !U) return; if (U.markShut) U.markShut(D.track, D.id);
  const Q = s.score || {}, t = Q.tier || s.mode; d.md.appendChild(U.chip(t, Q.level || U.level(D.chart, D.id, t)));
  const pr = D.practice && typeof D.practice === 'object' ? D.practice.movement : D.practice, tw = U.twistName(D.twist);
  if (typeof pr === 'number' && pr >= 0) d.md.appendChild(el('span', 'r-md-t')).textContent = T('door.prac.n', T('door.mv.' + (pr + 1)));
  else if (tw) d.md.appendChild(el('span', 'r-md-t')).textContent = tw;
}
const KF_UP = [{ transform: 'scale(1.7) rotate(-14deg)', opacity: 0 }, { transform: 'scale(.9) rotate(-5deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], KF_DN = [{ transform: 'none', opacity: 0.2 }, { transform: 'scale(.86) rotate(4deg)', opacity: 1, offset: 0.4 }, { transform: 'none' }], OPT_S = { duration: 240, easing: 'cubic-bezier(.3,1.3,.6,1)' };
const KF_DIP = [{ transform: 'none', opacity: 1 }, { transform: 'translateY(3px)', opacity: 0.55, offset: 0.35 }, { transform: 'none', opacity: 1 }], OPT_DIP = { duration: 460, easing: 'ease-out' };

// ------------------------------------------------------------------ [door] 8q the first lesson: she strikes four times, the traveller answers
let lessonOn = false, lessonCall = false;
/** One word by the clappers, and the key to strike with; the sentence is hers (score.lesson.*, on the thread at the left). */
function lesWord(k, key) {
  d.lesT.textContent = T(k); if (!key) return; const dv = WB.input && WB.input.device ? WB.input.device() : 'key', st = WB.teach && WB.teach.STEPS ? WB.teach.STEPS.find((x) => x.id === 'shoot') : null, c = st ? (dv === 'touch' ? st.touch : dv === 'pad' ? st.pad : dv === 'mouse' ? st.mouse : st.key) : null;
  if (c && c[0]) { if (dv === 'key' || dv === 'mouse') d.lesT.appendChild(WB.ui.cap(c[0])); else d.lesT.appendChild(el('i', 'padb')).textContent = c[0]; }
}
const KF_CLAP = [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }];
function lesson(s, ev) { // ev = 'call' | 'answer' | 'done', i, q
  const a = ev.split(':'), k = a[0].slice(7), i = Math.max(0, Math.min(3, a[1] | 0));
  if (!d) return;
  if (k === 'call') {
    if (!lessonOn || i === 0 || !lessonCall) { lessonOn = true; lessonCall = true; cardUntil = -1; d.card.classList.remove('on'); for (const r of [d.lesCall, d.lesAns]) for (const c of r.children) c.classList.remove('hit', 'miao'); lesWord('door.lesson.call', false); d.les.classList.add('on'); d.lesAns.classList.add('on'); d.les.classList.remove('yours'); }
    const c = d.lesCall.children[i]; c.classList.add('hit'); if (c.animate && !(WB.ui && WB.ui.reduced())) c.animate(KF_CLAP, OPT_C);
    if (i === 3) { lessonCall = false; lesWord('door.lesson.answer', true); d.les.classList.add('yours'); }
  } else if (k === 'answer') { const c = d.lesAns.children[i], q = a[2] || 'zhun'; if (q !== 'san' && q !== 'miss') { c.classList.add('hit'); c.classList.toggle('miao', q === 'miao'); if (c.animate && !(WB.ui && WB.ui.reduced())) c.animate(KF_CLAP, OPT_C); } }
  else if (k === 'done') lessonEnd(0.9);
}
let lessonOff = 0;
function lessonEnd(sec) { lessonOff = performance.now() + sec * 1000; }
function lessonStep(s) {
  const L = s.duel && s.duel.lesson, live = !!(L && L.phase !== 'done' && s.phase === 'fight');
  if (lessonOn && !live && !lessonOff) lessonEnd(0);
  if (lessonOff && performance.now() > lessonOff) { lessonOff = 0; lessonOn = false; lessonCall = false; d.les.classList.remove('on'); d.lesAns.classList.remove('on'); }
}
let hooked = false;
// ------------------------------------------------------------------ [door] a wind path is a short tune: a strip with one paper ring for each of its rings
/* s.courseRun (docs/api/score.md, wind paths): gold = passed on its beat, a tick on its left / right side = early / late, a thin circle closes on
   the next one and touches it on the beat; at the end the rank is stamped at the strip's end. Drawn when a ring is passed; per frame one transform. */
let pRun = null, pI = 0, pDone = false;
function path(s, hidden) {
  const r = hidden || !s ? null : s.courseRun;
  if (!r) { if (pRun) { pRun = null; d.path.classList.remove('on'); } return; }
  if (r !== pRun) {
    pRun = r; pI = 1; pDone = false; d.path.textContent = ''; d.path.classList.remove('done'); for (let i = 1; i < r.n; i++) el('i', '', d.path);
    d.cue = el('b', 'cue', d.path.children[0]); d.path.classList.add('on');
  }
  if (r.i > pI) {
    while (pI < r.i) { const c = d.path.children[pI - 1]; pI++; if (c) c.className = pI < r.i || r.on ? 'on' : r.err < 0 ? 'early' : 'late'; }
    const c = d.path.children[pI - 1]; if (c && c.tagName === 'I') c.appendChild(d.cue); else d.cue.remove();
  }
  if (r.rank && !pDone) { pDone = true; d.cue.remove(); d.path.classList.add('done'); if (WB.scoreUi) d.path.appendChild(WB.scoreUi.stamp(r.rank, 40)); return; }
  const C = s.course; if (!C || pDone) return; const q = r.due > r.t ? (C.t - r.t) / (r.due - r.t) : 1;
  d.cue.style.transform = 'scale(' + (q < 1 ? 1 + 1.9 * (1 - q) : 1).toFixed(3) + ')'; d.cue.style.opacity = q < 0 ? '0' : q < 1.25 ? '1' : '.25';
}
function hook() { if (hooked || !WB.game || !WB.game.on) return; hooked = true; WB.game.on((ev, s) => { const e = String(ev); if (e.indexOf('chain:') === 0) milestone(); else if (e === 'score.best') ahead(); else if (e.indexOf('lesson.') === 0) lesson(s, e); }); }

// ------------------------------------------------------------------ track (top) + title card
const X0 = 16, BASE = TH - 9;
function buildStatic(chart, w) {
  const cv = document.createElement('canvas'); cv.width = Math.round(w * dpr); cv.height = Math.round(TH * dpr);
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const dur = chart.dur || 1, x0 = X0, x1 = w - X0, base = BASE, X = (t) => x0 + (x1 - x0) * t / dur;
  const K = WB.ui ? WB.ui.tokens() : { brush: 'serif', serif: 'serif', zq1: '#fdf7e8' };
  // the strip of paper: white rim, cream face, ends cut in a swallow tail
  const tail = (m) => { c.beginPath(); c.moveTo(m, m); c.lineTo(w - m, m + 1); c.lineTo(w - m - 7, TH / 2); c.lineTo(w - m, TH - m); c.lineTo(m, TH - m - 1); c.lineTo(m + 7, TH / 2); c.closePath(); c.fill(); };
  c.fillStyle = '#fff'; tail(0); c.fillStyle = K.zq1; tail(3);
  // its sections as a little range of cut-paper hills: peaks gold, breaks low and blue
  for (const sc of chart.sections || []) {
    const a = X(sc.t0), b = X(sc.t1), h = 3 + 14 * (sc.level || 0) * (sc.kind === 'break' ? 0.45 : 1);
    c.beginPath(); c.moveTo(a - 1, base); c.quadraticCurveTo(a + (b - a) * 0.12, base - h, (a + b) / 2, base - h); c.quadraticCurveTo(b - (b - a) * 0.12, base - h, b + 1, base); c.closePath();
    c.fillStyle = sc.kind === 'peak' ? '#f8cf86' : sc.kind === 'break' ? '#d3daf3' : '#b9ddd6'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke();
  }
  c.strokeStyle = '#b9b3c4'; c.lineWidth = 1.6; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(x0, base + 0.5); c.lineTo(x1, base + 0.5); c.stroke(); c.setLineDash([]);
  c.font = '600 13px ' + K.brush; c.fillStyle = INK; c.textBaseline = 'alphabetic'; c.fillText(WB.text.name(chart.title), x0 + 2, 16);
  const bpm = chart.free ? T('rhythm.free') : WB.scoreUi ? WB.scoreUi.tempoWords(chart, chart.bpm) : T('rhythm.card', Math.round(chart.bpm || 0)); // [door] a range when it rises from tune to tune
  c.textAlign = 'right'; c.fillStyle = YIN2; c.font = '13px ' + K.serif; c.fillText(bpm, x1 - 2, 16); c.textAlign = 'left';
  // the three movements: a small flag with the numeral in the brush hand
  const songs = chart.songs || [], mw = T('rhythm.move'), mv = mw.indexOf(' ') > 0 ? mw.split(' ') : mw; // [door] 'I II III' in English
  for (let i = 0; i < songs.length; i++) {
    const a = Math.round(X(songs[i].t0));
    c.strokeStyle = ZHU; c.lineWidth = 1.5; c.beginPath(); c.moveTo(a, base - 15); c.lineTo(a, base + 3); c.stroke();
    if (i) { c.fillStyle = ZHU; c.font = '600 13px ' + K.brush; c.fillText(mv[i] || String(i + 1), a + 3, base - 5); }
  }
  return cv;
}
function drawTrack(s) {
  const B = s.beat, chart = B.chart, c = d.tc;
  if (!chart) { d.track.style.opacity = '0'; return; }
  d.track.style.opacity = '';
  if (!staticCv || chartRef !== chart) { staticCv = buildStatic(chart, trackW); chartRef = chart; afterglow[0] = afterglow[1] = afterglow[2] = null; }
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, d.track.width, d.track.height); c.drawImage(staticCv, 0, 0);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const dur = chart.dur || 1, x0 = X0, x1 = trackW - X0, base = BASE, t = clamp(B.t, 0, dur), x = x0 + (x1 - x0) * t / dur;
  // after her ring broke: 循音 (the encore, when play's sim.duel.enc exists: got / n) or 余韵 (the rest of the movement)
  const j = B.song || 0, song = chart.songs && chart.songs[j], E = s.duel && s.duel.enc;
  if (s.boss && s.boss.hp <= 0 && song && !afterglow[j]) afterglow[j] = { t0: t, t1: song.t1, enc: false };
  if (E && E.on && afterglow[j]) afterglow[j].enc = true;
  const K = WB.ui ? WB.ui.tokens() : { brush: 'serif' };
  for (let i = 0; i < 3; i++) {
    const ag = afterglow[i]; if (!ag) continue;
    const a = x0 + (x1 - x0) * ag.t0 / dur, b = x0 + (x1 - x0) * ag.t1 / dur;
    c.fillStyle = ag.enc ? '#8fd3cb' : '#fbe1b0'; c.fillRect(a, base - 2.5, Math.max(1, b - a), 5);
    c.fillStyle = ag.enc ? TEAL : '#a9681a'; c.font = '600 13px ' + K.brush;
    c.fillText(ag.enc ? T('rhythm.encore') + (E && i === j ? ' ' + (E.got | 0) + '/' + (E.n | 0) : '') : T('rhythm.afterglow'), a + 2, base - 4);
  }
  c.fillStyle = s.p.harmony > 0 ? GOLD : ZHU; c.fillRect(x0, base - 1, x - x0, 3);
  // the playhead: a round sticker on the thread
  c.beginPath(); c.arc(x, base + 0.5, 6.5, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(x, base + 0.5, 4.2, 0, TAU); c.fillStyle = s.p.harmony > 0 ? GOLD : ZHU; c.fill();
}
function card(s) {
  const chart = s.beat.chart, b = s.boss;
  let keeper = b && b.name ? b.name : '';
  if (!keeper && b && b.id && WB.cast && WB.cast.get) { const cst = WB.cast.get(b.id); keeper = cst && cst.name ? cst.name : ''; }
  keeper = WB.text.name(keeper); d.ct.textContent = WB.text.name(chart && chart.title);
  d.cs.textContent = (chart && chart.free ? T('rhythm.free') : WB.scoreUi && chart ? WB.scoreUi.tempoWords(chart, chart.bpm) : T('rhythm.card', Math.round((chart && chart.bpm) || s.beat.bpm || 0))) + (keeper ? ' · ' + keeper : '');
  const who = b && b.id && WB.figure && WB.figure.has(b.id) ? b.id : ''; // [orch] 8 her picture beside the title
  if ((d.card.dataset.who || '') !== who) { d.card.dataset.who = who; const old = d.card.querySelector('.fig'); if (old) old.remove(); if (who) d.card.appendChild(WB.figure.person(who, { w: 96, h: 114 })); }
  cardUntil = s.clock + Math.max(who ? 1.6 : 0.9, 2 * (s.beat.len || 0.5));
  d.card.classList.add('on');
}

// ------------------------------------------------------------------ per frame
function update(s, o, hidden) {
  const t0 = performance.now();
  if (!d) { if (typeof document === 'undefined') return; build(); }
  if ((padN++ & 7) === 0 && WB.scoreUi && WB.scoreUi.padHold) WB.scoreUi.padHold(); // [door] both sticks held = R held (also after a fall)
  const B = s && s.beat; path(s, hidden); // [door]
  if (hidden || !B || !B.on || !s.p) {
    if (!d.hidden) { d.wrap.style.display = 'none'; d.hidden = true; if (edgeWas) { edgeWas = 0; if (d.edge) d.edge.style.opacity = '0'; } }
    phaseWas = s ? s.phase : ''; return;
  }
  if (d.hidden) { d.wrap.style.display = ''; d.hidden = false; aimInit = false; }
  if (d.dpr !== Math.min(2, root.devicePixelRatio || 1)) resize();
  const p = s.p, fight = s.phase === 'fight'; if (fight && WB.scoreUi && WB.scoreUi.reached) WB.scoreUi.reached(B, s.duel); // [door]
  d.wrap.classList.toggle('fight', fight);
  d.wrap.classList.toggle('harmony', p.harmony > 0);
  // the aim point: where the traveller looks (60 m along the view), smoothed on screen
  const cp = Math.cos(p.pitch || 0);
  tmp.x = p.pos.x + Math.sin(p.yaw) * cp * 60; tmp.y = p.pos.y + Math.sin(p.pitch || 0) * 60; tmp.z = p.pos.z + Math.cos(p.yaw) * cp * 60;
  const q = o && o.project ? o.project(tmp) : null;
  const tx = q ? q.x : (root.innerWidth || 1280) / 2, ty = q ? q.y : (root.innerHeight || 720) / 2;
  if (!aimInit) { ax = tx; ay = ty; aimInit = true; } else { ax += (tx - ax) * 0.35; ay += (ty - ay) * 0.35; }
  d.pos.style.transform = 'translate3d(' + (ax - C0).toFixed(1) + 'px,' + (ay - C0).toFixed(1) + 'px,0)';
  const fx = WB.scoreUi && WB.scoreUi.dev.fixed; if (fx && s.score) { for (const k in fx) if (k in s.score) s.score[k] = fx[k]; if (fx.err) for (let i = 0; i < 3; i++) { ticks[i].t = s.clock - 0.12 - i * 0.22; ticks[i].err = fx.err[i] / 1000; ticks[i].k = Math.abs(fx.err[i]) <= 55 ? 'miao' : Math.abs(fx.err[i]) <= 110 ? 'zhun' : 'san'; } } // [door] a prepared picture
  frameN++; hook(); lessonStep(s); judge(s); combo(s, o); ticket(s, fight); // [door]
  drawRing(s, fight);
  // [ui] 和鸣: the edges of the screen breathe gold on each downbeat (opacity only; off with the flash setting)
  const eg = fight && p.harmony > 0 ? Math.round((B.down || 0) * 40) / 100 : 0;
  if (eg !== edgeWas) { edgeWas = eg; if (!d.edge) d.edge = document.querySelector('.edgeglow'); if (d.edge) d.edge.style.opacity = String(eg); }
  const hb = p.harmony > 0 ? Math.max(1, Math.ceil(p.harmony / Math.max(0.1, (B.len || 0.5) * (B.meter || 4)))) : 0;
  const ht = hb ? T('rhythm.harmony') + ' · ' + T('rhythm.bars', hb) : '';
  if (d.harm.textContent !== ht) d.harm.textContent = ht;
  // track + title card
  if (fight && phaseWas !== 'fight' && !lessonOn && !noCard) card(s);
  if (fight && chartRef && B.chart !== chartRef && phaseWas === 'fight') card(s);
  phaseWas = s.phase;
  if (cardUntil > 0 && s.clock > cardUntil) { d.card.classList.remove('on'); cardUntil = -1; }
  d.track.style.display = fight ? '' : 'none';
  if (fight && (trackFrame++ & 1) === 0) drawTrack(s);
  stats.ms = stats.ms * 0.95 + (performance.now() - t0) * 0.05;
}

/** A prepared picture wants the field without the opening card. */
function plain(v) { noCard = !!v; if (noCard && d) { cardUntil = -1; d.card.classList.remove('on'); } }
WB.rhythm = { update, stats, resize: () => { if (d) resize(); }, dev: { lesson, plain } }; // [door] dev.lesson(sim, 'lesson.call:0') · dev.plain(true): pictures
})(typeof globalThis !== 'undefined' ? globalThis : this);
