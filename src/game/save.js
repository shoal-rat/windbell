/* WB.save — progress + settings in localStorage. Never throws: bad, old or foreign data reads as null.
   progress  'windbell.save.v1'     = {v:1, mode, sim:S.serialize(state), explored:<base64 bitmap>, stamp}
   settings  'windbell.settings.v1' = {quality, sound, sens, invertY, mouse ('stick' | 'look' | 'drag'), blur (0 | 0.5 | 1), master, music, sfx (0..1), latency (ms),
             timeLock (null|night|day|dawn|dusk), shake, flash}   [audio]
             + calm (reduce motion), textSize ('' | 'big'), taught (teaching moments done, ≤ 48 ids)   [ui]
   A: snapshot(state) → {mode, sim} | null (null when S.serialize is missing) · write(snap, exploredBits) → bool
      load() → {mode, sim, explored:Uint8Array|null, stamp} | null · has() · clear()
      settings() → merged with defaults · saveSettings(obj) · pack(bits) → string · unpack(str, n) → Uint8Array|null
   [ui2] 7b — a save is never lost quietly:
      · an unreadable save (bad JSON, wrong shape, a newer version) is copied once to 'windbell.save.backup' before anything
        can overwrite it; an OLDER one (no v / v < 1 with a sim object) is migrated in place; issue() → {kind:'backup'|'migrated'|
        'othertab', at} | null tells the shell to say so in one slip (then issueSeen()).
      · two tabs: every write carries this tab's id; a write by another tab (the 'storage' event) stops this tab's autosave
        (write → false, issue 'othertab') until it loads again (load() re-arms) — never two journeys overwriting each other.
      · exportText() → one JSON text {windbell:1, save, settings, journal, chart} · importText(text) → true | error code
        ('json' | 'shape'): the current save goes to the backup slot first. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const KEY = 'windbell.save.v1', SKEY = 'windbell.settings.v1', VERSION = 1;
const BKEY = 'windbell.save.backup', JKEY = 'windbell.journal.v1', CKEY = 'windbell.chart.v1'; // [ui2]
const TAB = Math.random().toString(36).slice(2, 10); // [ui2] this tab's id
let issueNow = null, otherTab = false, fullSaid = false, unkept = null; // [ui2] [bugs] unkept: the journey the browser would not take, for the file
function raw(k) { const s = store(); if (!s) return null; try { return s.getItem(k); } catch (e) { return null; } }
function keepBackup(text, kind) { const s = store(); if (!s || !text) return; try { if (s.getItem(BKEY) !== text) s.setItem(BKEY, text); } catch (e) { /* full: nothing more we can do */ } issueNow = { kind, at: Date.now() }; }
const QUALITIES = ['low', 'med', 'high', 'ultra'];

function store() { try { return root.localStorage || null; } catch (e) { return null; } }
function get(k) { const s = store(); if (!s) return null; try { const t = s.getItem(k); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
function put(k, v) { const s = store(); if (!s) return false; try { s.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

/** Bit-pack a 0/1 byte array → base64. */
function pack(bits) {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i]) bytes[i >> 3] |= 1 << (i & 7);
  let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
function unpack(str, n) {
  if (typeof str !== 'string') return null;
  try {
    const s = atob(str); if (s.length !== Math.ceil(n / 8)) return null;
    const bits = new Uint8Array(n);
    for (let i = 0; i < n; i++) bits[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1;
    return bits;
  } catch (e) { return null; }
}

const canSave = () => !!(WB.sim && typeof WB.sim.serialize === 'function');
function snapshot(state) {
  if (!canSave() || !state) return null;
  try { const sim = WB.sim.serialize(state); return sim && typeof sim === 'object' ? { mode: state.mode, sim: JSON.parse(JSON.stringify(sim)) } : null; } catch (e) { return null; }
}
function write(snap, bits) {
  if (!snap) return false;
  if (otherTab) return false; // [ui2] another tab holds the journey now
  const o = { v: VERSION, mode: snap.mode === 'easy' ? 'easy' : 'normal', sim: snap.sim, explored: bits ? pack(bits) : null, stamp: Date.now(), tab: TAB }, ok = put(KEY, o); unkept = ok ? null : o;
  if (ok) fullSaid = false; else if (!fullSaid) { fullSaid = true; issueNow = { kind: 'full', at: Date.now() }; } // [bugs] a journey that is not kept (no room, storage refused) says so, once
  return ok;
}
/** [bugs] A new journey is about to take the place of the kept one: that one goes to the backup slot. */
function setAside() { const t = raw(KEY); if (t) { keepBackup(t, 'backup'); issueNow = null; } }
function load(n = 96 * 96) {
  const text = raw(KEY); if (!text) return null;
  let d = null; try { d = JSON.parse(text); } catch (e) { d = null; }
  // [ui2] older shapes: a sim object without a version (or v < 1) is migrated; anything else unreadable is kept aside
  if (d && typeof d === 'object' && d.sim && typeof d.sim === 'object' && (d.v === undefined || (typeof d.v === 'number' && d.v < VERSION))) {
    keepBackup(text, 'migrated');
    d = { v: VERSION, mode: d.mode, sim: d.sim, explored: typeof d.explored === 'string' ? d.explored : null, stamp: typeof d.stamp === 'number' ? d.stamp : Date.now() };
    put(KEY, d);
  }
  if (!d || typeof d !== 'object' || d.v !== VERSION || !d.sim || typeof d.sim !== 'object' || typeof d.stamp !== 'number') { keepBackup(text, 'backup'); return null; }
  otherTab = false;
  return { mode: d.mode === 'easy' ? 'easy' : 'normal', sim: d.sim, explored: unpack(d.explored, n), stamp: d.stamp };
}
/** [ui2] load without taking the journey back from another tab (the title reads it). */
function peek(n) { const o = otherTab; const r = load(n); otherTab = o; return r; }
if (root.addEventListener) root.addEventListener('storage', (e) => { // [ui2] another tab wrote the journey
  if (e.key !== KEY || !e.newValue) return;
  try { const d = JSON.parse(e.newValue); if (d && d.tab && d.tab !== TAB) { otherTab = true; issueNow = { kind: 'othertab', at: Date.now() }; } } catch (err) { /* not ours */ }
});
/** [ui2] One JSON text of everything that is her journey. */
function exportText() {
  const j = (k) => { const t = raw(k); if (!t) return null; try { return JSON.parse(t); } catch (e) { return null; } };
  return JSON.stringify({ windbell: 1, at: Date.now(), save: unkept || j(KEY), settings: j(SKEY), journal: j(JKEY), chart: j(CKEY) });
}
function importText(text) {
  let d = null; try { d = JSON.parse(String(text || '')); } catch (e) { return 'json'; }
  if (!d || d.windbell !== 1 || !d.save || typeof d.save !== 'object' || !d.save.sim || typeof d.save.sim !== 'object') return 'shape';
  const cur = raw(KEY), was = raw(BKEY), held = otherTab, note = issueNow;
  if (!put(KEY, Object.assign({}, d.save, { tab: TAB })) || !load()) { // [orch] 8: what load() cannot read is no journey: everything stays as it was
    const s = store();
    try { if (cur) s.setItem(KEY, cur); else s.removeItem(KEY); if (was) s.setItem(BKEY, was); else s.removeItem(BKEY); } catch (e) { /* no store */ }
    otherTab = held; issueNow = note; return 'shape';
  }
  if (cur) keepBackup(cur, 'backup');
  issueNow = null;
  if (d.settings && typeof d.settings === 'object') put(SKEY, d.settings);
  if (d.journal && typeof d.journal === 'object') put(JKEY, d.journal);
  if (d.chart && typeof d.chart === 'object') put(CKEY, d.chart);
  otherTab = false;
  return true;
}
function clear() { const s = store(); if (s) try { s.removeItem(KEY); } catch (e) { /* ignore */ } }

const DEFAULTS = { quality: null, sound: true, sens: 1, invertY: false, mouse: 'stick', blur: 1, // [orch] 9 mouse: how it steers (WB.input) · blur: how much of the streaks at speed (WB.feel)
  master: 0.9, music: 0.8, sfx: 0.8, latency: 0, timeLock: null, shake: true, flash: true, // [audio] sound keys; sound on by default
  calm: false, textSize: '', near: '', taught: [], lang: 'zh', share: 1, auto: null }; // [orch] 8 share: the part of the pixels WB.pace found right for this computer · [ui2] lang 'zh' | 'en' // [ui] reduce motion · text size '' | 'big' · teaching moments already done
const MICE = ['stick', 'look', 'drag'];
const LOCKS = ['night', 'day', 'dawn', 'dusk']; // [audio] sim.timeLock values (CONTRACT §time)
function settings() {
  const d = get(SKEY) || {}, o = Object.assign({}, DEFAULTS);
  if (QUALITIES.includes(d.quality)) o.quality = d.quality;
  if (typeof d.sound === 'boolean' && typeof d.music === 'number') o.sound = d.sound; // [audio] pre-round-4 saves forced sound off: ignore that
  for (const k of ['master', 'music', 'sfx']) if (typeof d[k] === 'number' && d[k] >= 0 && d[k] <= 1) o[k] = d[k]; // [audio]
  if (typeof d.latency === 'number' && Math.abs(d.latency) <= 400) o.latency = Math.round(d.latency); // [audio]
  if (LOCKS.includes(d.timeLock)) o.timeLock = d.timeLock; // [audio]
  if (typeof d.shake === 'boolean') o.shake = d.shake; // [audio] read by feel
  if (typeof d.flash === 'boolean') o.flash = d.flash; // [audio] read by fx / feel
  if (typeof d.sens === 'number' && d.sens >= 0.2 && d.sens <= 3) o.sens = d.sens;
  if (typeof d.invertY === 'boolean') o.invertY = d.invertY;
  if (MICE.includes(d.mouse)) o.mouse = d.mouse; else if (d.pointerLock === true) o.mouse = 'look'; // (what the old switch meant)
  if (d.blur === 0 || d.blur === 0.5) o.blur = d.blur;
  if (typeof d.calm === 'boolean') o.calm = d.calm; // [ui]
  if (d.textSize === 'big') o.textSize = 'big'; // [ui]
  if (d.near === 'mid' || d.near === 'far') o.near = d.near; // [orch] 8t how near the camera comes when she stands: '' near | mid | far
  if (d.lang === 'en') o.lang = 'en'; // [ui2]
  if (typeof d.share === 'number' && d.share >= 0.3 && d.share <= 1) o.share = d.share; // [orch] 8
  if (QUALITIES.includes(d.auto)) o.auto = d.auto; // the tier found too slow for the default, one below it; a tier chosen by hand wins
  o.taught = Array.isArray(d.taught) ? d.taught.filter((x) => typeof x === 'string' && x.length < 24).slice(0, 48) : []; // [ui]
  return o;
}
function saveSettings(o) {
  const n = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d); // [audio]
  return put(SKEY, { quality: QUALITIES.includes(o.quality) ? o.quality : null, sound: !!o.sound, sens: Number(o.sens) || 1, invertY: !!o.invertY, mouse: MICE.includes(o.mouse) ? o.mouse : 'stick', blur: o.blur === 0 || o.blur === 0.5 ? o.blur : 1,
    master: n(o.master, DEFAULTS.master), music: n(o.music, DEFAULTS.music), sfx: n(o.sfx, DEFAULTS.sfx), latency: Math.max(-400, Math.min(400, Math.round(+o.latency || 0))), // [audio]
    timeLock: LOCKS.includes(o.timeLock) ? o.timeLock : null, shake: o.shake !== false, flash: o.flash !== false, // [audio]
    calm: !!o.calm, textSize: o.textSize === 'big' ? 'big' : '', near: o.near === 'mid' || o.near === 'far' ? o.near : '', taught: Array.isArray(o.taught) ? o.taught.filter((x) => typeof x === 'string' && x.length < 24).slice(0, 48) : [], lang: o.lang === 'en' ? 'en' : 'zh', share: typeof o.share === 'number' && o.share >= 0.3 && o.share <= 1 ? o.share : 1, auto: QUALITIES.includes(o.auto) ? o.auto : null }); // [ui] [ui2] lang
}

WB.save = { KEY, SKEY, VERSION, QUALITIES, pack, unpack, canSave, snapshot, write, setAside, load, has: () => !!peek(), peek, clear, settings, saveSettings,
  BKEY, exportText, importText, issue: () => issueNow, issueSeen: () => { issueNow = null; }, backup: () => raw(BKEY), otherTab: () => otherTab, tab: TAB }; // [ui2]
})(typeof globalThis !== 'undefined' ? globalThis : this);
