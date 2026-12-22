# api/meshkit — mesh helpers (`WB.meshkit`, `MK`)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: town. Files `src/render/meshkit.js` (core) `meshkit-shapes.js` (solids). Node-safe, no GL. Round 8a: pruned to what src and dev/ still use.
C which kit: buildings and things → `WB.props.card` (docs/api/props.md) · plants, stars, clouds, flowers → `WB.paperkit` (docs/api/paper.md) · figures → charkit. `MK` = matrices, merging, simplify, five plain solids. N new smooth solids for the world: paper is cut and folded.
F output: MeshData `{pos, nrm, col (linear rgb + a = AO), uv, idx: Uint32Array, bounds{min,max}}` · CCW front faces · unit normals · no degenerate tris · deterministic bytes. Colours: '#rrggbb' (sRGB) | [r,g,b] linear.

A `MK.m4`: `identity translate(x,y,z|[…]) scale(x,y=x,z=x) rotX rotY rotZ mul(a, b, …)` (rightmost first) · `compose(t, [pitch,yaw,roll], s)` = T·Ry·Rx·Rz·S.
A `MK.builder({color})` → `vertex(pos, nrm, col?, uv?)` → index · `tri` · `quad` (CCW) · `append(mesh, mat4?, tint?)` · `build()`.
A solids: `box({size, bevel, bevelSeg, seg, color})` · `lathe(profile [[r,y]…] bottom → top, {seg, crease, smooth, caps, arc, color, colorFn(t)})` · `cylinder({r, rTop, rBottom, h, seg, rings, caps})` · `capsule({r, h})` · `sphere({r, detail})` · `disc({r, rIn, seg, rings})`.
A operations: `transform(mesh, mat4)` · `merge(…)` · `clone` · `make(pos, nrm, col, uv, idx)` · `colorize(mesh, fn(p, n), {mode})` · `simplify(mesh, ratio)` (vertex clusters; shadow casters of instanced props) · `bounds` `finalize` `color`.
C users: props*.js (make merge transform simplify bounds m4) · life-mesh.js (sphere transform bounds m4) · dev/light.html dev/fx.html dev/flora.html (solids, colorize).
V `node tests/meshkit.test.cjs` (9 tests).
