// Every name used in src/ exists, and none is read above the line that declares it (let/const/class in the same function).
// node --check sees neither, and a unit test only sees them when it walks that very line: on 2026-12-22 a const read three lines
// too early stopped the page for good at the first win, with every other test green.   node tests/names.test.cjs [file…]
// The parser is the one inside Node itself (--expose-internals): nothing to install. --members prints every WB.a.b that src/ reads, as JSON:
// tests/browser.test.mjs (desktop) asks the running page whether they are all there.
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
if (!process.execArgv.includes('--expose-internals')) {
  const r = cp.spawnSync(process.execPath, ['--expose-internals', '--no-warnings', __filename, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status === null ? 1 : r.status);
}
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const ROOT = path.join(__dirname, '..');
// what a page (or Node, for the pure half) brings along
const GLOBALS = new Set(('undefined NaN Infinity globalThis window document navigator location history screen console performance localStorage sessionStorage self top parent ' +
  'setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame requestIdleCallback queueMicrotask matchMedia getComputedStyle addEventListener removeEventListener dispatchEvent innerWidth innerHeight devicePixelRatio ' +
  'Object Array String Number Boolean Symbol BigInt Math JSON Date RegExp Map Set WeakMap WeakSet WeakRef Promise Proxy Reflect Error TypeError RangeError SyntaxError EvalError Intl Function eval parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent escape unescape atob btoa ' +
  'ArrayBuffer SharedArrayBuffer DataView Int8Array Uint8Array Uint8ClampedArray Int16Array Uint16Array Int32Array Uint32Array Float32Array Float64Array Float16Array ' +
  'Event CustomEvent KeyboardEvent PointerEvent MouseEvent TouchEvent Element HTMLElement HTMLButtonElement HTMLInputElement HTMLSelectElement HTMLCanvasElement SVGElement Node NodeList DOMParser Image ImageData ImageBitmap createImageBitmap Path2D OffscreenCanvas FontFace Audio AudioContext webkitAudioContext OfflineAudioContext AudioBuffer AudioWorkletNode ' +
  'WebGL2RenderingContext WebGLRenderingContext Blob File FileReader FileList URL URLSearchParams TextEncoder TextDecoder Headers Request Response fetch XMLHttpRequest AbortController MutationObserver ResizeObserver IntersectionObserver indexedDB IDBKeyRange crypto structuredClone alert confirm prompt CSS Worker MediaRecorder DecompressionStream CompressionStream ' +
  'require module exports process global __dirname __filename WB __wb arguments').split(' '));

function check(file, src) {
  const out = [], tree = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true });
  const refs = [];                                             // {name, node, scope}
  const mk = (up, fn) => ({ up, fn, names: new Map() });       // fn: a function's own scope (var lives there)
  const fnOf = (s) => { while (!s.fn) s = s.up; return s; };
  const decl = (s, name, kind, pos, end) => { const S = kind === 'var' ? fnOf(s) : s, old = S.names.get(name); if (!old || old.kind === 'var') S.names.set(name, { kind, pos, end }); };
  const pattern = (p, f) => { if (!p) return; if (p.type === 'Identifier') f(p); else if (p.type === 'ObjectPattern') for (const q of p.properties) pattern(q.type === 'RestElement' ? q.argument : q.value, f); else if (p.type === 'ArrayPattern') for (const q of p.elements) pattern(q, f); else if (p.type === 'AssignmentPattern') pattern(p.left, f); else if (p.type === 'RestElement') pattern(p.argument, f); };
  // the names of a block are known in all of it: collect them first, then walk
  const hoist = (list, s) => { for (const n of list) if (n) {
    if (n.type === 'VariableDeclaration' && n.kind !== 'var') for (const d of n.declarations) pattern(d.id, (i) => decl(s, i.name, n.kind, i.start, d.end));
    else if (n.type === 'ClassDeclaration') decl(s, n.id.name, 'class', n.id.start, n.start + 1);
    else if (n.type === 'FunctionDeclaration') decl(s, n.id.name, 'function', -1, -1);
  } };
  const vars = (n, s) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { for (const q of n) vars(q, s); return; } if (typeof n.type !== 'string') return; if (/Function/.test(n.type) || n.type === 'ClassBody') return; if (n.type === 'VariableDeclaration' && n.kind === 'var') for (const d of n.declarations) pattern(d.id, (i) => decl(s, i.name, 'var', -1, -1)); for (const k in n) if (k !== 'loc') { const v = n[k]; if (v && typeof v === 'object') vars(v, s); } };
  const walk = (n, s) => {
    if (!n) return; if (Array.isArray(n)) { for (const q of n) walk(q, s); return; }
    switch (n.type) {
      case 'Program': { const t = mk(null, true); hoist(n.body, t); vars(n.body, t); walk(n.body, t); return; }
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': {
        const t = mk(s, true); if (n.type === 'FunctionExpression' && n.id) decl(t, n.id.name, 'function', -1, -1);
        for (const p of n.params) pattern(p, (i) => decl(t, i.name, 'param', -1, -1)); for (const p of n.params) defaults(p, t);
        if (n.body.type === 'BlockStatement') { hoist(n.body.body, t); vars(n.body.body, t); walk(n.body.body, t); } else walk(n.body, t); return; }
      case 'BlockStatement': case 'StaticBlock': { const t = mk(s, false); hoist(n.body, t); walk(n.body, t); return; }
      case 'SwitchStatement': { walk(n.discriminant, s); const t = mk(s, false); for (const c of n.cases) hoist(c.consequent, t); for (const c of n.cases) { walk(c.test, t); walk(c.consequent, t); } return; }
      case 'ForStatement': { const t = mk(s, false); hoist([n.init], t); walk(n.init, t); walk(n.test, t); walk(n.update, t); walk(n.body, t); return; }
      case 'ForInStatement': case 'ForOfStatement': { walk(n.right, s); const t = mk(s, false); if (n.left.type === 'VariableDeclaration') { for (const d of n.left.declarations) pattern(d.id, (i) => decl(t, i.name, n.left.kind === 'var' ? 'var' : 'param', -1, -1)); } else walk(n.left, t); walk(n.body, t); return; }
      case 'CatchClause': { const t = mk(s, false); pattern(n.param, (i) => decl(t, i.name, 'param', -1, -1)); hoist(n.body.body, t); walk(n.body.body, t); return; }
      case 'VariableDeclaration': for (const d of n.declarations) { defaults(d.id, s); walk(d.init, s); } return;
      case 'ClassDeclaration': case 'ClassExpression': { walk(n.superClass, s); const t = mk(s, false); if (n.id) decl(t, n.id.name, 'function', -1, -1); for (const m of n.body.body) { if (m.type === 'StaticBlock') { walk(m, t); continue; } if (m.computed) walk(m.key, t); if (m.type === 'PropertyDefinition') { const f = mk(t, true); walk(m.value, f); } else walk(m.value, t); } return; }
      case 'MemberExpression': walk(n.object, s); if (n.computed) walk(n.property, s); return;
      case 'Property': if (n.computed) walk(n.key, s); walk(n.value, s); return;
      case 'LabeledStatement': walk(n.body, s); return;
      case 'BreakStatement': case 'ContinueStatement': case 'MetaProperty': case 'Literal': case 'TemplateElement': case 'ThisExpression': case 'Super': case 'EmptyStatement': case 'DebuggerStatement': return;
      case 'UnaryExpression': if (n.operator === 'typeof' && n.argument.type === 'Identifier') return; walk(n.argument, s); return;
      case 'Identifier': refs.push({ name: n.name, node: n, scope: s }); return;
      case 'PrivateIdentifier': return;
      default: for (const k in n) if (k !== 'loc' && k !== 'type') { const v = n[k]; if (v && typeof v === 'object' && (Array.isArray(v) || typeof v.type === 'string')) walk(v, s); }
    }
  };
  function defaults(p, s) { if (!p) return; if (p.type === 'AssignmentPattern') { walk(p.right, s); defaults(p.left, s); } else if (p.type === 'ObjectPattern') for (const q of p.properties) { if (q.type === 'RestElement') continue; if (q.computed) walk(q.key, s); defaults(q.value, s); } else if (p.type === 'ArrayPattern') for (const q of p.elements) defaults(q, s); }
  walk(tree, null);
  for (const r of refs) {
    let s = r.scope, over = false, hit = null; // over: a function stands between the use and the declaration (it may run later)
    while (s) { if (s.names.has(r.name)) { hit = s.names.get(r.name); break; } if (s.fn) over = true; s = s.up; }
    if (!hit) { if (!GLOBALS.has(r.name)) out.push(`${file}:${r.node.loc.start.line}  no such name: ${r.name}`); continue; }
    if (!over && hit.pos >= 0 && r.node.start < hit.end) out.push(`${file}:${r.node.loc.start.line}  read before its line: ${r.name}`);
  }
  return out;
}
// the test knows its own faults
const bad = check('own', "function a(){ b(q); const q = 1; const f = () => later; const later = 2; let w = w0; { let z = z + 1; } } function b(x){ try { x(); } catch (e) { e; } for (const [k, v] of x) { k + v; } return typeof nothing; }");
const want = ['read before its line: q', 'no such name: w0', 'read before its line: z'];
if (bad.length !== 3 || !want.every((w) => bad.some((b) => b.includes(w)))) { console.error('the check itself is wrong:', bad); process.exit(1); }

const given = process.argv.slice(2).filter((a) => !a.startsWith('--')), files = given.length ? given.map((f) => path.resolve(f)) : (function list(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? list(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []); })(path.join(ROOT, 'src'));
if (process.argv.includes('--members')) {
  const M = new Map(), walk = (f, n, p) => {
    if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { for (const q of n) walk(f, q, p); return; } if (typeof n.type !== 'string') return;
    if (n.type === 'MemberExpression' && !n.computed && n.object.type === 'MemberExpression' && !n.object.computed && n.object.object.type === 'Identifier' && n.object.object.name === 'WB') {
      const k = n.object.property.name + '.' + n.property.name; if (!(p && p.type === 'AssignmentExpression' && p.left === n) && !M.has(k)) M.set(k, f + ':' + n.loc.start.line);
    }
    for (const k in n) if (k !== 'loc' && k !== 'type') { const v = n[k]; if (v && typeof v === 'object') walk(f, v, n); }
  };
  for (const f of files) walk(path.relative(ROOT, f), acorn.parse(fs.readFileSync(f, 'utf8'), { ecmaVersion: 'latest', sourceType: 'script', locations: true }), null);
  console.log(JSON.stringify([...M])); process.exit(0);
}
let n = 0; const all = [];
for (const f of files) { n++; try { all.push(...check(path.relative(ROOT, f), fs.readFileSync(f, 'utf8'))); } catch (e) { all.push(`${path.relative(ROOT, f)}: ${e.message}`); } }
if (all.length) { console.log(all.slice(0, 60).join('\n')); console.log(`names: ${all.length} faults in ${n} files`); process.exit(1); }
console.log(`names: ${n} files, every name exists and stands below its declaration`);
