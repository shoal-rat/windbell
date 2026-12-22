// Dev-only: minimal headless-Chrome driver over the DevTools protocol.
// No npm dependencies (Node 22+ for global WebSocket/fetch). The game itself never needs this.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Scratch area for test runs (browser profiles, screenshots). Override with WB_TMP. */
export const TMP = process.env.WB_TMP ? path.resolve(process.env.WB_TMP) : path.join(ROOT, '.tmp');

const CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** file:// URL of a project-relative page, with an optional query string ("a=1&b=2"). */
export function pageUrl(rel = 'index.html', query = '') {
  const u = pathToFileURL(path.resolve(ROOT, rel)).href;
  return query ? `${u}?${query.replace(/^\?/, '')}` : u;
}

// ── GPU turn ────────────────────────────────────────────────────────────────────────────────────────────────────────
// Three private Chromes at a time across every process that uses this driver: pictures and tests share the GPU, a cost run
// (`launch({alone: true})`, or WB_GPU_ALONE=1) takes all the places, because a frame-cost number is honest only alone.
// First come, first served: a waiting process leaves a ticket (time-pid) in `gpu.queue/`; only the first ticket may take a
// place. A place is a directory (mkdir is atomic) with its owner inside; one whose owner process is gone, or that is older
// than 20 min, is taken over; the ticket of a dead process is swept. Re-entrant inside one process. WB_GPU_SHARED=1 skips it all.
const GPU_LOCKS = ['gpu.lock', 'gpu.lock1'].map((n) => path.join(TMP, n)), GPU_QUEUE = path.join(TMP, 'gpu.queue'), GPU_MAX_MS = 20 * 60000;
let gpuHeld = 0, gpuTicket = null;
const gpuShared = () => process.env.WB_GPU_SHARED === '1';
const alive = (pid) => { try { process.kill(Number(pid), 0); return true; } catch (e) { return e.code !== 'ESRCH'; } };
/** Take place i if it is free (or its owner is dead) → true. */
function takePlace(i) {
  const lock = GPU_LOCKS[i], owner = path.join(lock, 'owner');
  try { fs.mkdirSync(lock); fs.writeFileSync(owner, `${process.pid} ${Date.now()} ${path.basename(process.argv[1] || 'node')}`); return true; } catch (e) { if (e.code !== 'EEXIST') throw e; }
  let seen = null, stale = false;
  try { seen = fs.readFileSync(owner, 'utf8'); const [pid, t] = seen.split(' '); stale = !alive(pid) || Date.now() - Number(t) > GPU_MAX_MS; }
  catch (e) { try { stale = Date.now() - fs.statSync(lock).mtimeMs > 5000; } catch (e2) { /* released meanwhile */ } } // ownerless for 5 s: its taker died
  if (!stale) return false;
  let same = false;
  try { same = seen === null ? !fs.existsSync(owner) : fs.readFileSync(owner, 'utf8') === seen; } catch (e) { /* gone */ }
  if (same) { const dead = `${lock}.dead.${process.pid}`; try { fs.renameSync(lock, dead); fs.rmSync(dead, { recursive: true, force: true }); } catch (e) { /* another waiter took it over */ } }
  return false;
}
function dropTicket() { if (gpuTicket) { try { fs.unlinkSync(gpuTicket); } catch (e) { /* swept */ } gpuTicket = null; } }
async function gpuAcquire(alone) {
  if (gpuShared()) return;
  if (gpuHeld++ > 0) return;
  fs.mkdirSync(GPU_QUEUE, { recursive: true });
  const name = `${String(Date.now()).padStart(14, '0')}-${process.pid}`; gpuTicket = path.join(GPU_QUEUE, name); fs.writeFileSync(gpuTicket, path.basename(process.argv[1] || 'node'));
  const t0 = Date.now(), got = GPU_LOCKS.map(() => false); let told = false;
  for (;;) {
    let first = 0, line = [];
    try { line = fs.readdirSync(GPU_QUEUE).sort(); } catch (e) { fs.mkdirSync(GPU_QUEUE, { recursive: true }); }
    if (!line.includes(name)) fs.writeFileSync(gpuTicket, path.basename(process.argv[1] || 'node')); // someone cleaned up: stand in the line again
    for (const t of line) { if (t === name) break; if (alive(t.split('-')[1])) first++; else { try { fs.unlinkSync(path.join(GPU_QUEUE, t)); } catch (e) { /* swept */ } } }
    if (first === 0) {
      if (alone) { for (let i = 0; i < got.length; i++) got[i] = got[i] || takePlace(i); if (got.every(Boolean)) { dropTicket(); return; } }
      else if (GPU_LOCKS.some((_, i) => takePlace(i))) { dropTicket(); return; }
    }
    if (!told && Date.now() - t0 > 4000) { told = true; console.error(`[gpu] waiting for a turn (${first} in front)`); }
    await sleep(160 + 120 * Math.random());
  }
}
function gpuRelease() {
  if (gpuShared() || gpuHeld <= 0) return;
  if (--gpuHeld > 0) return;
  dropTicket();
  for (const lock of GPU_LOCKS) try { if (fs.readFileSync(path.join(lock, 'owner'), 'utf8').split(' ')[0] === String(process.pid)) fs.rmSync(lock, { recursive: true, force: true }); } catch (e) { /* not ours */ }
}
process.on('exit', () => { if (gpuHeld > 0) { gpuHeld = 1; gpuRelease(); } });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGALRM']) process.on(sig, () => process.exit(130));

/** Removes a profile. A killed Chrome also leaves the folder of its lock in the system's temp folder; the link in the profile tells which one is ours. */
function wipeProfile(dir) {
  try { const d = path.dirname(fs.readlinkSync(path.join(dir, 'SingletonSocket'))); if (/^(com\.google\.Chrome|com\.microsoft\.edgemac|org\.chromium\.Chromium)\.\w{6}$/.test(path.basename(d))) fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* no link */ }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}
/** A driver that was killed outright leaves its Chrome behind, drawing for nobody: stop those (and only those) before a new launch. */
function sweepOrphans() {
  let dirs = []; try { dirs = fs.readdirSync(TMP).filter((d) => d.startsWith('chrome-')); } catch (e) { return; }
  for (const d of dirs) try {
    const dir = path.join(TMP, d), [driver, chrome] = fs.readFileSync(path.join(dir, 'driver'), 'utf8').split(' ');
    if (alive(driver)) continue;
    if (alive(chrome) && execFileSync('ps', ['-o', 'command=', '-p', chrome], { encoding: 'utf8' }).includes(dir)) process.kill(Number(chrome), 'SIGKILL');
    wipeProfile(dir);
  } catch (e) { /* no driver file, or gone */ }
}
/**
 * Launch a private, muted, headless Chrome and attach to its first page (waits for its GPU turn first, see above).
 * Returns { send, on, goto, evaluate, screenshot, key, keyDown, keyUp, mouse, errors, logs, close }.
 */
export async function launch({ width = 1280, height = 720, headless = true, mobile = false, scale = 1, alone = process.env.WB_GPU_ALONE === '1' } = {}) {
  const exe = process.env.CHROME_BIN || CANDIDATES.find((p) => fs.existsSync(p));
  if (!exe) throw new Error('No Chrome/Chromium/Edge found. Set CHROME_BIN.');
  await gpuAcquire(alone);
  fs.mkdirSync(TMP, { recursive: true });
  const profile = fs.mkdtempSync(path.join(TMP, 'chrome-'));
  const args = [
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-sync', '--disable-component-update', '--mute-audio', '--hide-scrollbars',
    `--window-size=${width},${height}`, `--force-device-scale-factor=${scale}`,
    '--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader',
    '--allow-file-access-from-files',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  ];
  if (headless) args.push('--headless=new');
  args.push('about:blank');
  sweepOrphans();
  const proc = spawn(exe, args, { stdio: 'ignore' });
  try { fs.writeFileSync(path.join(profile, 'driver'), `${process.pid} ${proc.pid}`); } catch (e) { /* only for the sweep */ }
  let closed = false;
  const wipe = () => wipeProfile(profile);
  const cleanup = () => {
    if (closed) return; closed = true;
    try { proc.kill('SIGKILL'); } catch (e) { /* ignore */ }
    gpuRelease();
    setTimeout(wipe, 300);
  };
  process.on('exit', () => { try { proc.kill('SIGKILL'); } catch (e) { /* ignore */ } wipe(); });

  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = null;
  for (let i = 0; i < 200 && !port; i++) {
    await sleep(50);
    if (fs.existsSync(portFile)) { const t = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim(); if (t) port = Number(t); }
  }
  if (!port) { cleanup(); throw new Error('Chrome did not open a debugging port'); }
  let target = null;
  for (let i = 0; i < 100 && !target; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); target = list.find((t) => t.type === 'page'); } catch (e) { /* retry */ }
    if (!target) await sleep(50);
  }
  if (!target) { cleanup(); throw new Error('No page target'); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', () => rej(new Error('CDP socket failed')), { once: true }); });
  let nextId = 0;
  const waiting = new Map();
  const handlers = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
    if (m.id !== undefined) {
      const w = waiting.get(m.id);
      if (w) { waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); }
    } else if (m.method) {
      for (const fn of handlers.get(m.method) || []) { try { fn(m.params); } catch (e) { console.error(e); } }
    }
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++nextId; waiting.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  const on = (event, fn) => { if (!handlers.has(event)) handlers.set(event, []); handlers.get(event).push(fn); };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  /** Uncaught page errors and console.error lines, in order. Tests assert this stays empty. */
  const errors = [];
  /** Every console line as "type: text" (capped). */
  const logs = [];
  on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {};
    errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text || 'page exception');
  });
  on('Runtime.consoleAPICalled', (p) => {
    const text = (p.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type)).join(' ');
    if (logs.length < 2000) logs.push(`${p.type}: ${text}`);
    if (p.type === 'error') errors.push(`console.error: ${text}`);
  });
  on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') errors.push(`log: ${e.text} ${e.url || ''}`); });

  const KEYS = {
    Space: [' ', 32], Escape: ['Escape', 27], Enter: ['Enter', 13], Tab: ['Tab', 9],
    ShiftLeft: ['Shift', 16], ShiftRight: ['Shift', 16], ControlLeft: ['Control', 17], AltLeft: ['Alt', 18],
    ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40],
  };
  const keyInfo = (code) => {
    if (KEYS[code]) return { code, key: KEYS[code][0], windowsVirtualKeyCode: KEYS[code][1] };
    const m = /^Key([A-Z])$/.exec(code);
    if (m) return { code, key: m[1].toLowerCase(), windowsVirtualKeyCode: m[1].charCodeAt(0) };
    const d = /^Digit([0-9])$/.exec(code);
    if (d) return { code, key: d[1], windowsVirtualKeyCode: 48 + Number(d[1]) };
    const f = /^F([0-9]{1,2})$/.exec(code);
    if (f) return { code, key: code, windowsVirtualKeyCode: 111 + Number(f[1]) };
    return { code, key: code, windowsVirtualKeyCode: 0 };
  };

  const api = {
    send, on, port, errors, logs,
    /** Navigate and wait for the load event. */
    async goto(url, { timeout = 30000 } = {}) {
      const loaded = new Promise((res) => { const h = handlers.get('Page.loadEventFired') || []; h.push(() => res()); handlers.set('Page.loadEventFired', h); });
      await send('Page.navigate', { url });
      let tm = 0; await Promise.race([loaded, new Promise((ok) => { tm = setTimeout(ok, timeout); })]); clearTimeout(tm);   // [orch] 8t a timer left behind kept every tool alive for a minute after its work
    },
    /** Evaluate an expression in the page (awaits promises). Returns the value; throws with the page's error text. */
    async evaluate(expression, { timeout = 60000 } = {}) {
      const p = send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      let tm = 0; const r = await Promise.race([p, new Promise((_, no) => { tm = setTimeout(() => no(new Error(`evaluate timed out after ${timeout} ms`)), timeout); })]).finally(() => clearTimeout(tm));
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error((d.exception && (d.exception.description || d.exception.value)) || d.text || 'page exception');
      }
      return r.result ? r.result.value : undefined;
    },
    /** Poll a page expression until truthy. */
    async waitFor(expression, { timeout = 30000, every = 100 } = {}) {
      const t0 = Date.now();
      for (;;) {
        const v = await api.evaluate(expression).catch(() => false);
        if (v) return v;
        if (Date.now() - t0 > timeout) throw new Error(`waitFor timed out: ${expression}`);
        await sleep(every);
      }
    },
    async screenshot(file, { format = 'png', quality = 88 } = {}) {
      const r = await send('Page.captureScreenshot', format === 'png' ? { format } : { format, quality });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    },
    async keyDown(code) { await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...keyInfo(code) }); },
    async keyUp(code) { await send('Input.dispatchKeyEvent', { type: 'keyUp', ...keyInfo(code) }); },
    /** Hold a key for ms (default: a tap). */
    async key(code, ms = 40) { await api.keyDown(code); await sleep(ms); await api.keyUp(code); },
    async mouse(type, x, y, { button = 'left', buttons = 1 } = {}) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
    },
    async touch(type, points) { await send('Input.dispatchTouchEvent', { type, touchPoints: points }); },
    async close() {
      try { ws.close(); } catch (e) { /* ignore */ }
      cleanup(); await sleep(350);
    },
  };
  return api;
}
