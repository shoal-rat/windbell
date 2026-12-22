// the good player of tests/duelkit.cjs, as page code: window.B = { figBot, tradBot, windBot, beatPress, slip, foxAware, offerPress }
import { createRequire } from 'node:module'; const K = createRequire(import.meta.url)('../../tests/duelkit.cjs');
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../../tests/duelkit.cjs', import.meta.url), 'utf8'); const names = ['tradBot', 'figBot', 'slip', 'windBot', 'foxAware', 'lcg', 'beatPress', 'offerPress'];
const cut = (n) => { const a = src.indexOf(`\nfunction ${n}(`); if (a < 0) throw new Error(n); const b = src.indexOf('\n}\n', a), one = src.slice(a + 1).split('\n')[0]; return /\}\s*$/.test(one) && one.includes('{') && (one.match(/\{/g).length === one.match(/\}/g).length) ? one : src.slice(a + 1, b + 2); };
export const bots = `window.B = (() => { const WB = window.WB, S = WB.sim, W = WB.world, M = WB.math, D = WB.duel; const sees = (e, sight) => !sight || e.vis === undefined || e.vis >= sight;\n${names.map(cut).join('\n')}\nreturn { ${names.join(', ')} }; })();`;
if (process.argv[1] && process.argv[1].endsWith('bots.mjs')) { new Function(bots); console.log('ok', bots.length, 'characters', typeof K.figBot); }
