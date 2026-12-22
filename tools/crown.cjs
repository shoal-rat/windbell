// How low do the leaves of each build of a tree hang, by distance from the stem? (the real meshes, Node)
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const WB = globalThis.WB || require('../tests/load.cjs'); for (const f of ['src/gl/colour.js', 'src/render/paperkit.js']) if (!(f.includes('colour') ? WB.colour : WB.paperkit)) require(path.join(root, f));
const MA = WB.math, specs = {}, src = fs.readFileSync(path.join(root, 'src/render/flora.js'), 'utf8');
const a = src.indexOf('function builder('), b = src.indexOf('\n}\n', a) + 3; const builder = new Function('MA', src.slice(a, b) + 'return builder;')(MA);
WB.flora = { register: (k, s) => { specs[k] = s; }, specs, K: { builder, build: null, lin: WB.colour.lin } };
require(path.join(root, 'src/render/trees.js'));
for (const k of (process.argv[2] || 'maple,sakura,ginkgo,willow,cedar,pine,birch,wisteria,osmanthus').split(',')) {
  const sp = specs[k]; if (!sp) { console.log(k, 'none'); continue; }
  for (let v = 0; v < (sp.variants || 3); v++) {
    const B = builder(k, v, 0); sp.build(B, v); const bin = new Array(8).fill(99); let R = 0, H = 0;
    for (const t of B.tri) { if (t.mat !== 1 || B.kind === '') continue; for (const p of t.p) { const r = Math.hypot(p[0], p[2]); if (r > R) R = r; if (p[1] > H) H = p[1]; const i = Math.min(7, Math.floor(r / 0.8)); if (p[1] < bin[i]) bin[i] = p[1]; } }
    console.log(k, v, (sp.classes || [])[v] || '', 'R', R.toFixed(1), 'H', H.toFixed(1), 'low by 0.8 m:', bin.map((x) => (x > 90 ? '–' : x.toFixed(1))).join(' '));
  }
}
