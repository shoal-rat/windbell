# api/props — slot `props` (`WB.props`): everything people built, in card
AL (terse notes; how to read them: `docs/CONTRACT.md`). Owner: town. Round 8a. Files: `src/render/props.js` (registry, shader, batching, lights, decals) → `props-card.js` (card kit) → `props-kinds.js` (home, terraces, maple) · `props-west.js` · `props-east.js` · `props-moon.js` · `props-bells.js` · `life-wind.js` (what the wind moves; docs/api/west.md §wind).
C the craft: models cut from card with ruler and knife: flat faces, 3–8 cm thick, a pale cut edge at every rim, folded tubes for posts, pleated sheets for roofs, cut-out windows with tissue behind, printed boards, red thread. Papers = names of `WB.colour.made`; no literal colours in a kind file.

## registry
A `WB.props.register(kind, def)` · `.kind(k)` · `.kinds()`. def `{build(params, MK, ctx?) → MeshData, lights?(p) → [[x,y,z,radius,'stone'|'paper']], alwaysLit?, variant?(p) → key, baked?: true | bakeIf?(p), foot?, blob? (0 = none), blobK?, far?, shadowMax? (last cascade), flags?(p) → 1 rocks on water | 2 glow}`.
C instanced kinds: one mesh per (kind, variant), local space (stands on y 0, faces +Z), instance = x y z yaw s lightId seed flags. Baked kinds: `build(p, MK, ctx)` in WORLD space, `ctx = {island, light, lamp(x,y,z,r,type), blob(x,y,z,r,k,h)}`, merged per island; slot 1 = `ctx.light`.
C shadows: static casters merged per island; boats and bells instanced.

## the shader's tags — `A.tag(mat, slot, emis | print, wind, hook)`
A `uv.x = slot + emis / EMAX` (slot 0 none · 1 the instance's light · else a light id; uv.x < 0: −1 − metres along the wall for roof, stone, board) · `uv.y = mat + wind / WMAX` · `aCol.a` = shade (lamp: pleat number; lattice: code).
A `WB.props.MAT`: card 0 · print 1 (emis = print number 1 waves 2 hemp leaf 3 seven treasures 4 checks 5 tortoise at 0.8 m, 6–10 the same at 0.46 m; stored × `P.PRINT_E`) · cloth 2 · lamp 3 · thread 4 · glow 5 · moonlamp 8 (cool) · board 10 · roof 12 (far roofs: pleats drawn) · stone 13 (big courses, printed joint) · lattice 14 (one quad = a cut-out window; codes by `pane()`; pat 0–5 closed, 6–7 open rails).
C light through paper: by day card, print, board, roof, stone add their own dye × `wbWhite()` × 0.16 (bells 0.22), least where the key light falls → a shaded wall stays a clean colour, never brown-grey; single sheets (cloth, lamp, glow, moonlamp) also let the key light through (0.38).
C night in the town (`uTown`, batches with lod): beyond 60 m drawn lamp pools in 7.5 m cells, pale walls step back into violet (docs/api/west.md); lit windows grow × 1.2 → 3.2 from 25 to 150 m.
A light level: r32f texture (id → 0…1.8), `lit: 'always'` | `'bell:<id>'` (ignites outward from the bell over ~2.5 s); nearest 24 lit lamps within 260 m → `frame.addLight`.

## the card kit — `WB.props.card` (props-card.js)
A `A = Acc()`: `.frame(x,y,z,yaw)` `.lod(k)` (0 base · 1 far + very far · 2 near · 8 + mask 1 vf 2 far 4 near) `.tag` `.em(e)` `.v .box(x,y,z,sx,sy,sz,col,ry,aoBot,skip) .obox .beam(p,q,w,h,col) .tube(p,q,r0,r1,seg,col,{col2,open,both,spin}) .quad .quad2(…,col,back) .quadUp .tri .tri2 .rings(x,y,z,[[r,y]…],seg,col|fn(j,i)) .disc .sheet(two)` (= the out() of WB.paperkit shapes) `.mesh` → `.out()` (one mesh) | `.outLod()` (town buckets). Thin boxes get pale edges by themselves (sheet = thinnest side < 0.17 m).
A pieces: `lantern(A,x,y,z,r,h,form 0–5 round long hex fish lotus star,col,id,hookY,emis)` (`A.cool` = moonlit paper) · `win(A,F,[u0,u1,v0,v1],{lit,lid,pat,trim,cell,deep,wall,flap})` `moonWin` · `wall(A,F,…,hole,print)` `strip fbox fquad fp` on a face `F = FACE(hw,hd).front|back|left|right` · roofs `hip gable slope prof roll` (`under()` = the soffit, follows the lifted corners below the pleats) · `rail stoneLamp umbrella awning noren poster sign vine plant flower ball octa tassel thread line pennant zig sweep`. Instanced kinds pass `lid: 1`.
C printed strips and trims: `TRIMS` 8 papers (timber vermilion tileTeal indigoL plum jade cedar cream).

## kinds
A home, terraces, maple (props-kinds.js): torii `{glow, s ≥ 2 adds a board}` folded posts, pleated cap · lantern (4 hats) · paperlantern `{lit, yOff, to}` · stele · shrine · pagoda `{tiers}` · hut · boat `{onWater}` · post `{h}` banded · bridge `{to, w, roof?}` · fence `{to}` · flags `{to}` · stairs `{to, w}`.
A wisteria, lanterns → docs/api/west.md · mirror, frost (`storii saltrock floatlamp icecrystal icicle saltdrip moonbridge`) → east.md · moon → moon.md.

## wind bells — `WB.props.bells` (props-bells.js, program `props.bell`)
C one per `W.bells` entry, s 1.5: a bell of folded gores (chrysanthemum 12 · lotus 8 · plum 10) in the two papers of its place (`LOOK` by the first part of the id), a cut shape in every gore, gold cap, red thread and knot, printed slip 0.36 × 1.6 m (sun, waves) that leans with the wind, tassel. It hangs from a banded streamer pole, or from a floating umbrella where no ground is within 13 m.
C silent: closed, papers a little pale, a breath of light in the cuts · rung: the gores open one after another, the lit bud shows, a ring of 12 folded flowers turns round it · flash and swing on `bell:<id>` / `bell.ring:<id>`. All motion in the vertex shader. `list()` → states (read-only).

## town LOD (baked buckets, props-west)
C `NCELL` 36 buckets; index order very far | far only | far & near | near only | rails, `mesh.lod = [4 counts]`; `LOD_VFAR` [26, 60, 95, 130] · `LOD_NEAR` [−1, 10, 16, 24] m (low · med · high · ultra). Shadows: the far range. Every level shows the same shapes and papers.
M discard only in the variant `CUT` (`program(kind, shadow, cut)`): open rails (lattice 6, 7; `cutLast()` puts them at the end of the index list) and batches within 1.6 m of the lens (dither). Everything else draws without discard, so the GPU shades each pixel once: lanterns-square 17.8 → 13.4 ms.
A debug: `WB.props._dbg = {sort, baked, shadow, inst, spr, blob, bells, near}` · `_state()` · `_ui()`.
C [touch] `PROP_VS` reads `uTouch[20]` + `uTouchOn` (`WB.touch3d.lampUniforms(P)`, `docs/api/touch.md`): the eight lamps she brushed last swing away from her and flare, two fronts of light (a street that answers, a clap) run over lamp paper. `uTouchOn` 0 → one compare a vertex.

## light round a lamp, steam (round 8r)
C no soft balls of light: near a lamp = a small core + three flat discs of lit tissue, cut clean (`SPR_FS`, sprite with falloff < 4.5); far = a warm point. Steam at the tea tables (props-west `SPR_FS` shape 1) = curls cut from tracing paper, five to a kettle, that rise, tilt and thin out.
M every program is built in `init` (`program(kind, shadow, cut)` × 6 + blob, spr): nothing compiles in the middle of a flight. A new variant → add it there.
A kind `slab` `{w, d, h, y}`: a flat stone at an exact height (题叶人's seat); `onWater: true` + `y` = not re-seated on the folded ground.
