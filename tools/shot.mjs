// Dev-only: open a page of the project in a private, muted, headless Chrome and save a screenshot.
//   node tools/shot.mjs --out .tmp/shots/a.png [--page index.html] [--q "shot=1&q=high"] [--w 1280 --h 720]
//                       [--wait 1500] [--ready "expr"] [--eval "js"] [--keys "KeyW:2000,Space:600"] [--allow-errors]
// --ready  page expression polled until truthy before anything else (default: document.readyState==='complete')
// --eval   page expression run after ready (may return a promise); its JSON result is printed
// --keys   keys held one after another, code:ms
// Exit code 1 when the page logged an error (uncaught exception, console.error, failed resource).
import path from 'node:path';
import { launch, pageUrl, sleep, ROOT } from './cdp.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : args[i + 1]; };
const flag = (name) => args.includes('--' + name);

const width = Number(opt('w', 1280)), height = Number(opt('h', 720));
const out = path.resolve(ROOT, opt('out', '.tmp/shots/shot.png'));
const b = await launch({ width, height });
let code = 0;
try {
  await b.goto(pageUrl(opt('page', 'index.html'), opt('q', '')));
  await b.waitFor(opt('ready', "document.readyState==='complete'"), { timeout: Number(opt('timeout', 30000)) });
  const js = opt('eval', '');
  if (js) console.log('eval:', JSON.stringify(await b.evaluate(js)));
  for (const k of (opt('keys', '') || '').split(',').filter(Boolean)) { const [c, ms] = k.split(':'); await b.key(c, Number(ms || 60)); }
  await sleep(Number(opt('wait', 800)));
  await b.screenshot(out);
  console.log('shot:', out);
  if (b.errors.length) { console.log('errors:', JSON.stringify(b.errors.slice(0, 12), null, 1)); if (!flag('allow-errors')) code = 1; }
} catch (e) {
  console.error('FAIL:', e.message); if (b.errors.length) console.error('errors:', JSON.stringify(b.errors.slice(0, 12), null, 1)); code = 1;
} finally { await b.close(); }
process.exit(code);
