/* Node loader for the pure modules: loads the `pure` group of src/manifest.js in order, exactly as a
   browser page would, and returns the WB namespace. Usage: const WB = require('./load.cjs'); */
const path = require('node:path');
const root = path.join(__dirname, '..');
const manifest = require(path.join(root, 'src/manifest.js'));
for (const f of manifest.files.pure) require(path.join(root, f));
module.exports = globalThis.WB;
