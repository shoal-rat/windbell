# render core API — `WB.view` `WB.gl` `WB.glsl` `WB.mat` `WB.camera` `WB.post`
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: glcore. Source of truth = code: `src/render/view.js` `src/gl/gl.js` `src/gl/chunks.js` `src/gl/mat.js`.
§key: V=`WB.view` · g=GL wrapper from `V.init` (also `V.g`) · P=program · I=instance buffer · pass=hook argument

## conventions
F world is LEFT-handed: X east = screen right when facing north (+Z), Y up (CONTRACT right=(cos yaw,0,−sin yaw)). View matrices come from `WB.mat.lookDirLH` (mirrors X) → `gl.frontFace(CW)` every frame. Author meshes CCW-outward in plain right-handed maths (MeshData §); they render correctly. Do not call `gl.frontFace`.
F units m/s/rad · linear HDR colour everywhere until post · `WB.math.srgb(hex)` → linear. Camera near 0.5 m, far 8000 m, standard GL depth (24-bit).
F attribute locations: 0 `aPos` vec3 · 1 `aNrm` vec3 · 2 `aCol` vec4 (rgb linear, a = AO) · 3 `aUv` vec2 · 4..15 instance attributes. Missing arrays read defaults nrm (0,1,0), col (1,1,1,1), uv (0,0).
F UBO bindings: `Frame` 0 · `Pass` 1 · `Lights` 2 · other block names get 3+ on first sight (`g.blockBinding(name)`).
F sampler units: module samplers auto-assigned 0..9 per program. Global units (bound by V every frame, just declare the uniform): `uSkyVis` 9 ([light], via `#include <skyvis>`; so module samplers really get 0..8) · `uSceneDepth` 10 · `uSceneColor` 11 · `uNoise2` 12 · `uNoise3` 13 · `uBlueNoise` 14 · `uShadowMap` 15. N bind your own textures to 10..15.

## module = how every feature plugs in
A `V.addModule(mod)` · `V.removeModule(slot)` · `V.module(slot)` · `V.modules()` → [{name,slot,order,ready,fallback}].
A mod: `{name, slot?, order?, fallback?, init(g,V), resize?(w,h), quality?(q), update?(frame), shadow?(pass), opaque?(pass), sky?(pass), water?(pass), transparent?(pass), dispose?(g)}`.
C slot defaults to name. Same slot → old module disposed, new one replaces it (any load order). `fallback:true` (stand-ins in `src/render/placeholder.js`) never evicts a real module.
C order (low first) defaults by slot: sky 0 · terrain 10 · props 20 · flora 30 · actors 40 · other 45 · water 50 · fx 60.
C init runs lazily at the next V.draw (after V.init). Create every GL object in init: after a context loss V calls init again (old handles dead; reset your arrays there).
M update(frame) does CPU work: culling lists, instance uploads, `frame.addLight`, mesh builds within `frame.q.buildMs` → `frame.busy(n)` while work remains (V.idle() false). N allocate per frame in hooks.

### worked example (≈30 lines): lit, shadowed, fogged mesh + glow sprite source
```js
(function () {
  'use strict';
  const V = WB.view, MT = WB.mat;
  const M = MT.mat4();
  let mesh = null;
  V.addModule({
    name: 'demo.stones', slot: 'props',
    init(g) {
      // MeshData: pos/nrm/col(+AO in a)/idx/bounds — e.g. from WB.meshkit or WB.placeholder helpers
      const B = WB.placeholder.builder();
      WB.placeholder.ellipsoid(B, 2, 1.2, 2, 0, 0, 0, WB.math.srgb('#7c7f95'), 0.9);
      mesh = g.mesh(WB.placeholder.finish(B));
    },
    update(frame) {
      MT.identity(M); MT.translate(M, M, 0, 8, -150); MT.rotateY(M, M, frame.clock * 0.2);
      frame.addLight(0, 11, -150, 2.0, 1.24, 0.6, 16);          // warm lantern pool, radius 16 m
    },
    shadow(pass) { draw(V.standard({ shadow: true }), pass); },
    opaque(pass) { draw(V.standard(), pass); },
    dispose() { mesh.dispose(); },
  });
  function draw(P, pass) {
    if (!pass.cullSphere(0, 8, -150, 3)) return;                // camera frustum, or cascade frustum in shadow
    P.set('uModel', M);
    P.set('uTint', [1, 1, 1, 0]);                               // hoist arrays in real code
    mesh.draw();
  }
})();
```
C own shaders instead of V.standard: `g.program('demo.x', VS, FS, {defines})` with `#include <lighting>` + `#include <fog>`; output `oColor = vec4(wbFog(wbShade(albedo, N, P, ao, emissive), P), 1.0)`; position `gl_Position = uPassViewProj * worldPos` (same VS serves the shadow pass; branch on `wbShadowPass()` or a SHADOW define).

## passes (V.draw order) — state set before each hook; restore anything unusual you change
| pass | target | state on entry | bound / valid |
| --- | --- | --- | --- |
| shadow | each cascade layer of a depth array (res `q.shadowRes`), skipped when `q.shadowCascades`=0 | depth test+write LESS, cull back, polygon offset (1.6, 3), no colour | `uPassViewProj` = light viewProj, `pass.cascade` 0..n−1, `pass.frustum` = cascade box; uShadowMap = dummy |
| opaque | main MSAA HDR target (`q.msaa` samples) cleared to fog colour | `g.OPAQUE` (no blend, depth LESS write, cull back) | camera matrices, shadows, lights |
| (resolve) | main → resolved colour + depth textures | | |
| ssao [light] | half-res rg16f ×2 → multiplied into main | blend `mul` (DST_COLOR, ZERO), no depth | `WB.lightAO.run(frame, main)`; off on low / without colorHalf. Opaque only: sky, water, transparent come after and are never greyed |
| sky | main | depth test LEQUAL no write, no cull | draw at far depth: `#define WB_FAR` + `WB.glsl.fullscreenVS`, `wbViewRay(vUv)` |
| water | main | `g.OPAQUE` | `uSceneColor` `uSceneDepth` = opaque result (refraction, depth fade) |
| transparent | main | blend `premul` (ONE, 1−a), depth test LESS no write, no cull | same; additive = write rgb with a = 0; soft particles: `wbLinearDepth(texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r)` |
| post | bloom mips → canvas | | `WB.post` (do not call) |
C pass fields: `kind` ('shadow'|'opaque'|'sky'|'water'|'transparent') · `kindIndex` · `frame` · `g` · `viewProj` · `frustum` · `cascade` · `sceneColor` · `sceneDepth` · `cullSphere(x,y,z,r)` · `cullBox(x0,y0,z0,x1,y1,z1)`.
C frame fields: `dt time(view s) clock(sim s) day(0..1) sim ui cam q env index width height view proj viewProj invViewProj frustum eye(Float32Array) windTime g V` · `events` (this frame's sim event strings, e.g. `bell:<id>`; read-only; empty in `dev/gl.html`) · `addLight(x,y,z,r,g,b,radius)` · `busy(n=1)` · `cullSphere` · `cullBox` (camera frustum).
C lights: candidates from all modules (≤128); the nearest ≤ `q.maxLights` (16 max) whose spheres touch the frustum reach `wbPointLights`. Colour = linear intensity (lantern ≈ (1.0, 0.62, 0.3)·1.5..3); falloff = window(r) / (1 + 0.06·d²) × (1 + 0.8·e^(−d²/4)) (round 5c [light]: a near-field pool within ≈ 2 m) × hour lamp gain (night 1.25 → noon 0.7).

## Frame UBO (`#include <frame>`, std140, 284 floats; [224..] see `docs/api/look.md`) — [float offset] name: meaning
A [0] uView · [16] uProj · [32] uViewProj · [48] uInvViewProj · [64] uPrevViewProj · [80] uShadowMat[4] (world → uv/depth, bias applied)
A [144] uCamPos xyz,w near · [148] uScreen w,h,1/w,1/h · [152] uTime x view s, y sim clock, z day, w frame index · [156] uMoonDir xyz to moon, w angular radius
A [160] uMoonColor rgb, w rim · [164] uSkyAmb rgb, w wrap · [168] uGroundAmb · [172] uShadowTint rgb mult, w strength · [176] uFogColor rgb, w density/m · [180] uFogMoon rgb, w exponent
A [184] uFogParams x height density, y falloff/m, z base y, w max opacity · [188] uWind x,y dir (world x,z), z strength, w phase time · [192] uWorld x cloud-sea y, y far, z exposure, w tier index
A [196] uPlayer xyz, w speed · [200] uShadowSplits · [204] uShadowParams x count, y 1/res, z bias, w blend band · [208] uShadowTexel (world m per texel) · [212] uReserved[3] (claim in this doc first) — [sky] claims all three: [212] horizon glow rgb, w azimuth · [216] zenith rgb, w star visibility · [220] x aurora level, y barrier radius (see `docs/api/sky.md`)
A Pass block: `uPassViewProj` mat4 · `uPassInfo` x kind 0..4, y cascade, z 1 in shadow pass. Lights block: `uLightInfo.x` count · `uLightPos[16]` xyz,radius · `uLightCol[16]` rgb.

## GLSL chunks (`WB.glsl.<name>`, `#include <name>`; each included once, deps auto)
A `frame`: blocks above · `bool wbShadowPass()` · `float wbViewDepth(vec3 P)` · `vec3 wbViewRay(vec2 uv)` · `vec3 wbWorldPos(vec2 uv, float depth01)`.
A `textures`: declares uSceneDepth uSceneColor uNoise2 (256² RGBA: R fbm p8, G fbm p16, B worley p8, A fbm p32; repeat, mips) uNoise3 (32³ RGBA: R fbm, G/B 1−worley p4/p8, A perlin p8) uBlueNoise (64² R).
A `depth`: `float wbLinearDepth(float d01)` → view distance m.
A `noise`: `vec3 wbHash33(vec3)` `float wbHash13(vec3)` `float wbHash12(vec2)` `float wbNoise3(vec3)` `float wbNoise2(vec2)` (value noise 0..1) `float wbFbm3(vec3,int oct)` `float wbFbm2(vec2,int oct)`.
A `fog`: `vec3 wbFog(vec3 c, vec3 P)` · `float wbFogAmount(vec3 P)` · `vec3 wbFogColor(vec3 rd)` (silvery toward the moon, blue-violet elsewhere).
A `shadow`: `float wbShadow(vec3 P, vec3 N)` (cascade pick, normal offset + receiver-plane bias from N, FIXED kernel of hardware-compared bilinear taps — round 5b: 5×5 tent from 9 taps on high/ultra, 3×3 tent from 4 on med; no rotation, no jitter; cascade blend band adds ≤ 4 taps; beyond the last cascade and on low → `wbFarKey(P)` = crown dapple × terrain horizon; × uSky[2].x strength) · `float wbShadowK(P, N, int taps)` (0 one tap — leaves, the SSAO key share · 1 3×3 tent · 2 = wbShadow) · `wbShadowCascade(int c, P, N, int k)`. Details and numbers: `docs/api/look.md` §rig.
A `skyvis` [light]: `float wbSkyVis(vec3 P)` (0.1..1 how much sky P sees: crowns/roofs above + terrain openness) · `float wbCrownKey(vec3 P)` (key through crowns above, wind-moving gaps) · `float wbHorizonKey(vec3 P)` (terrain occludes the key) · `float wbFarKey(P)`. Folded into every wbShade* already — do not multiply again.
A `lights`: `vec3 wbPointLights(vec3 P, vec3 N)` (irradiance; multiply by albedo; falloff window(r)/(1+0.06·d²)·(1+0.8·e^(−d²/4)), × hour lamp gain) · `vec3 wbPointLights2(vec3 P, vec3 N, float back)` (round 5c [light]: front + back × the back face in one loop — leaves).
A `lighting` (includes frame shadow skyvis lights): `vec3 wbShade(albedo, N, P, ao, emissive)` · `vec3 wbShadeEx(albedo, N, P, ao, emissive, float shadow)` · `vec3 wbShadeFoliage(albedo, N, P, ao, thick, emissive)` · `vec3 wbShadeFigure(albedo, N, P, ao, emissive)` · `vec3 wbSpec(N, P, rough, shadowed)` (add to the result) · `vec3 wbFill(N)` · `vec3 wbPurkinje(vec3)` · `vec3 wbAmbOcc(albedo, x)` (round 5b: the one ambient occlusion, floor 0.2, multi-bounce) · `float wbGlowGain()` (frame chunk: emissive gain by hour). One model for all (see `docs/api/look.md` §rig): key (sun or moon) with hour wrap, hemisphere fill + ground bounce × sky visibility, cool shadow tint (never black), back rim, Purkinje on the lit result (emissive excluded), lamps, + emissive.
A `tonemap`: `wbTonemap(vec3)` (ACES fit) · `wbLinearToSrgb(vec3)` · `wbLuma(vec3)` · `dither`: `vec3 wbDither(vec3 srgb, vec2 fragCoord)`.
A `WB.glsl.fullscreenVS`: attribute-less triangle, `out vec2 vUv`; `defines:{WB_FAR:true}` → at far depth. Draw with `g.fullscreen()`.
M GLSL ES 3.00, no `#version` (added), `precision highp` preset. `#define VERTEX`/`FRAGMENT` set per stage. Compile errors throw with numbered excerpts; any log line → `console.warn` + `V.log()` (keep it empty).

## WB.gl (g)
A `g.program(name, vs, fs, {defines})` → P (cached by name+defines+source): `P.use()` · `P.set(name, value)` (typed setter; unknown names ignored; floats as number, vecN/matN as arrays/Float32Array) · `P.tex(name, T)` · `P.has(name)` · `P.units`.
A `g.mesh(MeshData, {dynamic, instances: I, mode: 'triangles'|'lines'|'points'|'strip'})` → `{draw(instanceCount?, count?), update(MeshData), count, bounds, dispose()}`. idx Uint32Array or Uint16Array; no idx → drawArrays.
A instancing: `const I = g.instances([{loc:4,size:4},{loc:5,size:4}], max)` → `g.mesh(data, {instances: I})` → per frame `I.update(float32, n)` then `mesh.draw(I.count)`. Interleaved floats, stride = Σsize. `V.STD_INSTANCE_LAYOUT()` = mat4 columns at 4..7 + tint at 8 (20 floats) for `V.standard({instanced:true})`.
A textures: `g.texture({w,h,format,data?,filter:'linear'|'nearest',wrap:'clamp'|'repeat'|'mirror',mips,aniso,compare})` → T `{tex,target,w,h,upload(data,x,y,w,h),resize(w,h),dispose()}` · formats rgba8 srgba8 rg8 r8 rgba16f rg16f r16f rgba32f rg32f r32f r11g11b10f depth24 depth32f · `g.texture3d({…,d})` · `g.textureArray({…,layers})` · `g.textureFromCanvas(canvas,{format:'srgba8',mips,wrap,flipY})` · `g.depthTexture(w,h)`.
A targets: `g.target({w,h,colors:['rgba16f',…],depth:'texture'|'renderbuffer'|null,depthFormat:'depth24',samples,colorRenderbuffer,filter})` → RT `{fbo,colors[],depth,samples,complete,bind(),resize(w,h,samples?),blitTo(dst|null,{color,depth,filter}),dispose()}` · `g.layerTarget(arrayTex, layer)` · `g.bindScreen()`.
A misc: `g.ubo(name, floats)` → `{data,update(n?),bind()}` · `g.state({blend:'off'|'alpha'|'premul'|'add'|'mul', depthTest, depthWrite, depthFunc:'less'|'lequal'|'equal'|'greater'|'always', cull:'back'|'front'|'none', offset:[f,u]|null, colorMask})` (cached; hoist the objects) · `g.OPAQUE` · `g.fullscreen()` · `g.bindTexture(unit,T)` · `g.counters {draws,tris,instances}` · `g.caps {colorFloat,colorHalf,floatLinear,maxAniso,hdrFormat,maxSamples,maxTexture,renderer}` · `g.log`.
C HDR fallback: no EXT_color_buffer_float/half_float → `caps.hdrFormat='rgba8'`, scene clamps at 1.0 (bloom only from values near 1), MSAA from RGBA8 samples.
A `V.standard({instanced, shadow})` shared lit material: uniforms `uModel` mat4, `uTint` vec4 (rgb × vertex colour, a = emissive scale), `uEmissive` vec3. Normals use mat3(uModel): keep scale uniform.

## V outward + misc
A `V.init(canvas,{quality, context})` → bool (false without throwing when WebGL2 is missing) · `V.resize()` · `V.setQuality(name)` · `V.quality` · `V.q` · `V.tiers` · `V.draw(sim, ui)` · `V.project(p, out?)` → {x,y CSS px, z depth m}|null · `V.camera` {pos{x,y,z}, yaw, pitch, roll, fov rad, eye, fwd, right, up, view, proj, viewProj, invViewProj, frustum} · `V.stats()` {fps, ms CPU in draw, draws, tris, queue, instances, w, h, tier, lights, shadowDraws} · `V.idle()` · `V.size()` · `V.log()` · `V.textures` {noise2, noise3, blue}.
A env: `V.setEnv(fn)` — fn(env, frame) mutates env each frame (sky module owns it; null → default). `V.defaultEnv(env)` fills the DESIGN §3 night. Keys: moonDir[3] moonRadius moonColor[3] rim skyAmb[3] wrap groundAmb[3] shadowTint[3] shadowTintStrength fogColor[3] fogDensity fogMoon[3] fogMoonExp heightFog heightFalloff heightBase fogMax exposure windDir[2] windStrength cloudY.
A post: `WB.post.params` {bloomThreshold, bloomKnee, bloomIntensity, bloomRadius, shadowTint, highlightTint, saturation, contrast, lift, vignette} (live-tunable).
A camera: `WB.camera.update(state, sim, ui, dt, cam)`; modes ui.menu (orbit spawn isle) · ui.photo {yaw,pitch,dist,fov} · chase (12.5 m back, 4.3 m up, 54° → +10° at 46 m/s, +7° more in a lane, bank ≤ 0.16 rad, pulls in when `W.blocked`, ≥ 1.4 m above `W.surface`). `WB.camera.spring(obj,key,target,omega,dt)` critically damped helper.

## quality table `V.q` (frozen objects; `quality?(q)` hook on change)
| key | low | med | high | ultra |
| --- | --- | --- | --- | --- |
| shadowCascades / shadowRes / shadowDist m | 0 / 0 / 0 | 1 / 2048 / 260 | 3 / 2048 / 700 | 4 / 2048 / 1100 |
| msaa / fxaa | 0 / true | 2 / false | 4 / false | 4 / false |
| maxPixels (× `V.share`) | 0.9 MP | 1.3 MP | 2.3 MP | 3.7 MP |
| viewDist m / floraDensity / floraDist m | 2600 / 0.35 / 160 | 4000 / 0.6 / 260 | 6000 / 1 / 420 | 8000 / 1.3 / 600 |
| cloudSteps / cloudScale | 24 / 0.5 | 32 / 0.5 | 48 / 1 | 64 / 1 |
| bloom / bloomLevels / ssao / maxLights / buildMs | on / 4 / no / 8 / 3 | on / 5 / yes / 12 / 4 | on / 6 / yes / 16 / 6 | on / 7 / yes / 16 / 6 |
C also `name`, `index` 0..3. ssao samples: med 6 · high 10 · ultra 16 (radius ×1.23). Sky visibility map + far key run on every tier (low's only occlusion and its only key shadow).

## pace (round 8, `src/core/pace.js`, pure; `tests/pace.test.cjs`) — sharpness before frames
A `V.share` (0.3 … 1, of min(canvas, maxPixels)) · `V.setShare(s)` reallocates the targets · `WB.pace.make({share, target 17.9 ms})` → `add(ms, calm)` → 0 | the new share (1 · 0.8 · 0.64 · 0.5 · 0.4) · `reset(share)`.
F `game.js` feeds the frame gaps from 2.5 s after the first page has turned; never in shot mode (tools measure the full tier), `?pace=0` switches it off; the share found is kept in the settings (`share`) and starts the next session; a new tier starts at 1.
F down at once when 44 of 48 frames average > 17.9 ms; up only outside duels after 20 s of room, waits double when an attempt fails; two steps without gain (display at 30 Hz, processor busy) → back and 5 min rest. Still too slow at 0.4 → `p.stuck`: the shell takes the next lower tier when nobody chose one by hand (`settings.auto`).
C cost is measured at 1440×810 = 1.17 MP; a Retina window at high draws up to 2.3 MP, so a stop of 15 ms in `tools/cost.mjs` can need 25 ms there: this is what the share is for.

## page (round 8) — the world is a pop-up book
A `V.page({x, z})` a page opens at (x, z): everything that stands on the ground lies folded, then swings up in a wave from there outward (front at 14 t + 60 t² m: the home isle ≈ 1 s, the far isles ≈ 3.5 s; each thing 0.85 s with an overshoot and two quivers; over after 7.5 s) · `V.page({x, z, ripple: 0.05 … 0.4})` a ripple at 75 m/s: what stands there nods away from the centre and quivers (a bell, a win; ignored while a page opens) · `V.page(null)` still · `V.pageOpen()`.
A GLSL (chunk `frame`): Frame [280] `uPop` = centre x z, seconds since it began, kind (> 0 opening · < 0 ripple of that strength · 0 none) · `vec3 wbPage(o, base, r)` turns a point o measured from where the thing stands · `vec3 wbPageNod(base, r)` → xy lean (rad), z how far unfolded.
M a vertex shader that places a standing thing passes its points through `wbPage` (instanced plants, props) or uses the nod (grass: height × z, bend + xy). Merged card houses have no foot of their own: they slide up out of the ground (props.js). Terrain, water, sky, figures, effects stay.
C cost: one uniform test per vertex while nothing moves. Reduced motion (`settings.calm`, prefers-reduced-motion): the shell does not call it.

## frame graph (round 5, 5b) — one frame, in order
1 env: `V.setEnv` fn (sky) → `WB.lightRig.apply(env)` (hour columns of `light-day.js` → wrap, exposure by hour (ev, adaptation range + amount), fill, glow gain, uRig) → UBO.
2 module updates → `WB.lightSky.update` (CPU, ≤2 ms job slice: crown/roof map 512² @2 m ahead of the camera, rebuilt when it moves 64 m or flora tiles change; far terrain map 256² @22 m once) → upload to unit 9.
3 shadow: `q.shadowCascades` depth layers (flora casts in cascades 0–1 only).
4 opaque → main MSAA HDR. Shadow lookups per lit fragment: high 9 (≤ 13 in a blend band), leaves 1 (≤ 2), med 4 / 1, low 0 (far key: 2 map reads + 8 horizon steps).
5 resolve colour + depth → 6 ssao (half res: ao with a fixed 4×4 interleave of 16 angles → 4×4 depth-aware box = one period → ×main) → 7 sky → 8 water → 9 transparent → 10 post (adaptation 32×18 → 1×1, bloom chain, composite: tonemap, split tone, saturation, contrast (power toe below the pivot, linear above), lift, vignette, sRGB, dither; FXAA on low) → canvas.
C costs at 1440×810 high (GPU, passes repeated between readPixels syncs): `docs/api/look.md` §cost.

## debugging
V `dev/gl.html` (pure+render only, scripted flight; `?q=` `?demo=0` `?info=1`); `__wb` {isReady, ready, sim, tp, frames, freeze, demo, menu, photo, stats, idle, quality, log, fight(spell, secs), reset}.
V `node tools/shot.mjs --page dev/gl.html --q "demo=0" --ready "window.__wb&&__wb.isReady&&__wb.idle()" --out .tmp/agents/<you>/x.png`.
C tips: black frame → check `V.log()` and console for `[WB.gl]` errors · object missing only in shadow → you culled with the camera frustum, use `pass.cullSphere` · inside-out mesh → winding vs normals (`WB.placeholder.fixWinding`) · shimmering shadow edges are texel-snapped; acne → raise normal offset in your shader, not the global bias · `WB.post.params.bloomIntensity = 0` isolates bloom.
X: no GPU timer; `V.stats().ms` is CPU time only. No temporal AA (uPrevViewProj is reserved for it).
