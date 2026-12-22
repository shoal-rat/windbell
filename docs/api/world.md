# api/world — `WB.world` (W), actual API
AL v1.2. Owner: world. Contract: `docs/CONTRACT.md` §world (signatures F; this file lists semantics + extensions).
Files: `src/world/core.js` (engine) · `src/world/regions/home.js` · `atlas.js` (all regions) · `pillars.js` (千柱林) · `stones.js` (飞石, loads last).

## conventions
F coords: features, props, flora, lanes, bells: world x/z, world y. Island-local frame only inside profiles (`rot` about +Y).
F determinism: integer hashing / `M.rng(seed)` only; fresh load → identical data (tested).
C load order: region files call add*() at load; `stones.js` after every region (avoids all islands/formations registered before it). New region file → manifest pure group before `src/world/regions/stones.js`.

## data
A `W.RADIUS` 2600 · `CLOUD_Y` −54 (mean height of the cloud-sea top; crests reach ≈ FLOOR_Y) · `FLOOR_Y` −48 · `CEIL_Y` 560 · `GRID` 2 (query grid cell, m) · `W.spawn {pos,yaw,pitch}`.
A arrays: `regions islands formations bells gates notes lanes falls npcs rows patches courses` · `W.get(kind,id)` kind ∈ region|island|formation|bell|gate|note|lane|fall|npc|row|patch|course.
A `W.addNpc({id,who,region,island?,pos,yaw=0,pose='stand'|'sit'|'float'|'kneel',lesson?,lines?,arena?:{x,y,z,r}})` — cast member in the world (`who` = `WB.cast` id; pos = feet; arena = clear air ≥ 120 m kept for a future gate, tested).
A `W.addRow({id,region,island?,kind='lantern',pts:[{x,z,y?}],s=0.9,reward?})` → row; push `row.props` into the island's props (each `lit:'flag:<id>.<i>'`, lit while `sim.lit` has `<id>.<i>`). `W.rowY(row)` fills pts[i].y (lamp height) once islands exist.
A `W.addPatch({id,region,island?,kind:'bellflower'|'wisp',pos,r=8,n=12,mark?,to?,reward?})` — answers a loop flown around it (wisps are delivered by skimming past `to`).
A `W.addCourse({id,region,pts:[{x,y,z}],r=9,reward?})` — 风径: rings to thread in order.
C props `lit` ∈ 'always' | 'bell:<id>' | 'flag:<name>' (lit while `sim.lit` has name; event `lit:<name>` ignites it).
A `W.stoneLines` [{region,a:{x,z},b:{x,z}}] (non-enumerable): home→region lines the islets follow (map/debug).
A region: `{id,name,x,z,r,y,yMax,flora?(default layers),snowY?}` — all 10 of DESIGN §4.3 registered (`atlas.js`).
A bell `{id,region,island|null,name,pos,gate?}` · note `{id,region,pos,text≤28 chars, draft}` · fall `{id,region,kind,from,to,width}`.

## island
A `W.addIsland({id,region,name?,kind?,x,y,z,rx,rz,rot?,seed?,profile='meadow',hill=6,depth=0.9·r, sq=2, wob=0.12, lobes?, bays?, keels?, rimH=1.2, lip=3, strata?, snowY?, rockBias? (0..1 more bare rock), features?, flora?, props?})`
C shape: footprint m = noisy superellipse (`sq` exponent, `wob` outline noise) ∪ lobes `{a (local angle), d (centre, fraction of rx/rz), r (fraction of mean r)}` − bays (same params); smooth min/max k 8 m.
C top = rim lip (rimH over `lip` m, rounded) + rolling ground (`hill`) + features. Underside = bowl + keels (`keels` n | [{a,d,r,k}]) · strata ledges (`strata` step m, 0 = off) · rounded bosses (fbm, [land] 7a; was a ridged crease net) · [land] 7a: ribs (ridged, ~25 m, ±0.11·depth) + spires (one tapering cone (1−q)^1.8 per 24 m cell where its hash > 0.42, r 4.5–9 m, 5–31 m × min(1, depth/45)) from 9–30 m inside the rim, capped so the bottom stays inside `bounds.minY`; `spires: 0` switches both off. top == bot at m == 0; top ≥ bot.
A profiles: `meadow` (default) · `mesa` (pillar caps: flat, shallow underside) · `slope {H, slopeK=1, curve?:[a,p], fall=40}` (local +z rises H·g(t), g = t^slopeK or (5b) a·t + (1−a)·t^p: a long gentle apron under a steep crown, rim fall `fall` m; aim high side with rot: local +z = world (−sin rot, cos rot)). `W.profile(name,{shape(isl,lx,lz,out)})` → out.m/h/d; features composited after.
A `W.outline(isl,lx,lz)` → m from the outline alone (island-local).

## features (`isl.features[]`, world coords, evaluated in order; faded to 0 within 4 m of the rim)
A `flat {x,z,r,y?,blend=4,wob?,pave?}` — level disc at world y (pave → cover.path).
A `mound {x,z,r,h}` — (1−d²/r²)² bump.
A `terraces {x,z,r,h,steps=5,wob?}` — stepped cone: flat treads, rock risers.
A `path {pts:[{x,z,y?}],w=3,blend=3,pave?}` — flattened corridor at interpolated pt y; cover.path = 1 within w/2.
A `stairs {from:{x,z,y?},to:{x,z,y?},w=4,steps=8,blend=2}` — quantised flight.
A `crest {pts:[{x,z,h,r?}],r,k=2,pow=2}` — ridge line: h interpolated along pts, cross-section (1−(d/r)^k)^pow (k 3 pow 1.25 = walls).
A `crags {x,z,r,h,scale=0.035,base=0.35,yMin?,yBl=12,ph=0}` — ridged-noise relief (joint ribs, gullies) under (1−d²/r²)² falloff; [land] 7a: `yMin` = only above that world y (ramp `yBl` m: the peaks get notches, the ground below keeps its height), `ph` shifts the pattern.
A `paddies {x,z,r,step=3,y0=0,bund=0.35,lip=0.12,wall=0.2,depth=0.12,blend=8,wob?,holes?:[{x,z,r}],yMin?,yMax?,yJag?}` (yJag m: the upper edge wanders by noise, 5b) — contour rice terraces: tread level L = y0 + step·round; floor L−0.08, bund crest at the outer edge (r<lip), riser (r>1−wall). cover.water + waterY = L+depth−0.08 on wet treads (not on later features, not within 4.2 m of rim); risers count as grass/earth not rock. Island with paddies → `isl.exact` true (W.surface/inside/resolve top from exact sample, no 2 m grid error).
A `joints {x,z,r,h0,s=15,w=2.4,a=0,depth=4,sheet?}` (5b) — granite jointing: two sets of grooves (spacing s, width w, angle a and a+π/2, depth m) and, with `sheet`, sheeting ledges every `sheet` m; weight rises over h0..h0+28 m of local height, (1−d/r)² falloff.
A `pool {x,z,r,level?,rim=1.6,depth=0.9,blend=5,wob?}` — travertine pool: bowl floor below level, rim dam crest level+0.16, cover.water/waterY inside, sand on the dam, moss nearby.
C missing y/level → taken once at addIsland from the terrain built by the preceding features (paths smoothed).

## queries
A `W.sample(isl,x,z,out)` exact (mesh builders): out.m, .top, .bot (+ .h, .d). ~0.5 µs.
A `W.paddyQ(isl,x,z,out)` → out.q (ground height before the paddies − y0)/step: integer = tread, fraction r (0..lip bund, ..1−wall floor, ..1 riser) · out.w paddies weight · out.f feature. Mesh builders cut along its iso-lines.
A `W.sampleFast(isl,x,z,out)` — cached bilinear grid (2 m): out.m .top .bot + gradients .tx .tz (top) .bx .bz (bot); m = −1e9 outside the grid.
A `W.cover(isl,x,z,out)` → grass path rock moss sand snow water (sum = 1, smooth) + waterY, top, m, slope (1−ny), nx ny nz + `pave` (round 5: part of `path` that is laid stone — paved paths, flats, stairs; the rest is trodden earth / stream gravel). Path ramp: hw−0.6 … hw+1.1 m (worn shoulder).
A `out.paddy` (5b): share of `water` that is paddy water (0..1). Water drawers: paddy water belongs to the terrain shader's mirror, draw `water − water·paddy` yourselves.
A `W.groundTone(x,z,out=[0,0,0])` (5b) → linear albedo of the ground under (x,z) as the terrain shader draws it at large scale (cover weights × the material albedos; grass = the quiet under-blade tone, GRASS_K 0.9; pave → stone, trodden path → earth, paddy water → mud, rock by kind). Off any island → the grass tone. ~6 µs/call, no allocation with `out`. For grass/flora/impostor tinting so near blades and far ground match.
A `W.rockKind(o)` (5b) → 0 sandstone · 1 granite · 2 karst · 3 volcanic for an island or formation (mirror of terrain-mesh `ROCK_OF`).
C cover rules: rock = slope 0.17..0.33 + rim lip + outcrop noise · moss = near pools + north faces (nz>0) + noise patches · sand = pool dams · snow above `isl.snowY` (default 430; frost region 275).
A `W.surface(x,z,yMax)` · `W.inside(x,y,z,pad)` · `W.blocked(a,b,pad)` (2 m march) · `W.placeName` — all on the grid + formations.
A `W.resolve(p,r,out)` → {x,y,z,hit,nx,ny,nz,floor}: gentle tops (|∇| < 0.9) push straight up (no slide); steep ground, undersides, rock push along the normal; ≤ 4 passes, then climbs out of thick rock in 2 m steps; post-condition never inside (tested on 2e4 random points).
A `W.islandsNear(x,z,r,out)` · `W.formationsNear(x,z,r,out)` · `W.regionAt` · `W.formationGap(f,x,y,z)` (m, < 0 inside).
V perf (node, M-series): 1e5 surface ~8 ms · inside ~18 ms · exact sample ~50 ms · resolve ~50 ms.

## formations
A `W.addFormation({id,region,island?,kind,path:[{x,y,z,r}],seed?,ends?,rock?})` kind ∈ pillar|arch|spire|boulder|granite; ends 'flat' (pillar, arch) | 'round' (spire, boulder); granite 'flat' since 5c [land]. `rock` = KIND overrides.
C granite (5b): polygonal plan (`poly` 4–7 faces, rounded `round`, ellipse `ell`), vertical joint grooves at corners and some mid-faces (`joint`), sheeting blocks every `sheet` m each set back/turned (`setback`) with rounded edges (`edge`); no beds.
C granite (5c, [land]): corner groove `cjoint` 0.015 (sharp corners), poly 4, setback 0.26, edge 0.035, `twist`; `polyA`/`ellA` overridable. `f._K.cut` = tilted joint plane (≤ `tilt` m/m) + broken step (≤ `brk`·r) → `W.cutY(cut,x,z)`; the mesher clamps the top to it and `W.formationGap` collides with it (max of column gap and height above the cut); `_K.cut = null` → flat top.
A `W.loft(f)` → `{path:[{x,y,z}], r:[base], ts:[t per point], frames:[{tx,ty,tz,nx,ny,nz,bx,by,bz}], length, ends, rmin, rmax, radius(t,a)}`.
C surface point = P(t) + radius(t,a)·(cos a·n + sin a·b); t ∈ [0,1] by arc length; frames parallel-transported. radius = base · (1 + strata ledge + seamless noise − vertical fluting); factor ∈ [rmin, rmax]. Ledges (round 5): beds tilt by `dip` (pillar 0.11 · arch 0.12 · spire 0.1 m/m, toward phi from the seed) and pinch out round the column (`W.ledgePinch(bed,cos a,sin a,seed)` 0..1); `f._K` = {strata, ledge, dip, phi, dipR, so} for the mesher.
C collision: capsule chain, exact radius(t,a) at the closest segment; flat ends are planes (caps islands sit on them).
A `W.addPillar({id,region,x,z,top,height,r,lean?:{x,z},taper?,profile?:[[t,k]],cap=true,capFlora?,capOpts?,name?})` → {formation, island}: rock + mesa cap island (same id) at y = top.
A `W.addArch({id,region,a,b,rise,r,rEnd?,n=9,shape?:'round'})` — natural bridge / arch, ends buried at a and b.

## flora (`W.flora(isl,x0,z0,x1,z1)` → [{kind,x,y,z,rot,s,tint}])
C layers: `isl.flora` || `region.flora` || `W.DEFAULT_FLORA`. One candidate per hashed jittered world cell (cell = max(10/√per100m2, 1.3·minDist)) → rect-partition invariant, order = layer, row, column.
A layer `{kind | kinds:[[kind,w,clumpK?]…], clump?, per100m2, minDist, cover:{<weight>:[min,max]}, slopeMax, mMin=1.5, patch:{scale,threshold,seed?,invert?,shared?,soft?}, s:[min,max], ages?:[[sMin,sMax,w]…], yOff?, onWater?, in?:[{x,z,r}], out?:[{x,z,r}], near?:[{pts,d}], away?:[{pts,d}], yMin?, yMax?, seed?}` (near/away: within / beyond d of a polyline).
A round 5 (land): `patch.shared` → field independent of the layer index (canopy, understory and glade layers with the same scale/seed/threshold share one stand map) · `patch.soft` → stands thin out over that much field value past the threshold · `clump` (m) + 3rd kinds entry → each kind's weight × max(0, 1 + k·noise), kinds gather in groups · `ages` → age classes (saplings / mature / veterans) replace `s`. Output signature unchanged.
C rejects: formations within 1 m, props' clear radius (PROP_CLEAR by kind × s, or `prop.clear`). onWater → y = pool level.
A crowns (8r): `W.CROWN[kind]` = [[radius, height of the rim, height where a wall meets it, room over a path], [variant, radius, rim]…] at s 1, measured on the real meshes (`node tools/crown.cjs`). A tree whose crown would cut the hillside, rock, a wall, a set piece, a path or a wreath takes the build that fits (`v` on the item), then 0.8 / 0.62 of its size, else it is left out; two trunks stay ≥ 1.5 m apart. Layer `v` = this layer grows one build (the cedar avenue: 3 = high umbrellas).
C kinds used: contract vocabulary only (… + round 3: rice azalea ginkgo pampas). bamboo `s` scales culm height (15–25 m at s 1).

## props (`W.props(isl)` → resolved, cached)
C entry `{kind,x,z,y?,yOff?,rot=0,s=1,lit?,onWater?,clear?,...}`; y = exact top (+yOff) or pool level when onWater; `to` gets y the same way. `lit` ∈ 'always' | 'bell:<id>' (light once that bell rang).
A kinds + params: `torii {s, rot (faces along rot), glow?}` (s 1 ≈ 3.6 m post spacing, 4.6 m tall) · `lantern {s, lit}` stone tōrō ~2 m · `paperlantern {s, lit, yOff (hang height)}` · `stele {s}` · `shrine {s}` · `hut {s}` · `boat {s, onWater}` · `pagoda {s, tiers}` · `bridge {to, w, piles?}` (plank deck pos→to; piles = jetty posts) · `fence {to}` (one segment) · `slab {w, y}` a flat stone of two sheets of card, top at y (with onWater: y as given) · `flags {to, yOff}` (prayer-flag line) · `stairs {to, w, steps}` (stone treads over a stairs feature).
A +kind `post {h, s, chime?}` — tall wooden post with rope and paper streamers (gate arena ring); chime → wind-bell hung on it (terraces bell posts). `bridge {roof?}` → roofed bridge (maple). Unknown kinds/params are skipped by renderers.
A helpers: `W.along(pts,step,fn(x,z,yaw,i),start)` · `W.ring(cx,cz,r,n,phase,fn(x,z,a,i))` · `W.offsetLine(pts,off)` (+ = right of travel).

## lanes
A `W.addLane({id,a,b,pts,r=8, kind?, need?, speed?, slow?, ends?, name?})` → lane.length (m) + arc-length Catmull-Rom cache (2 m samples).
A `W.lanePoint(lane,t,out)` · `W.laneNearest(lane,p,out)` → out {t (arc fraction, a→b), dist, x,y,z, tx,ty,tz (unit)}. Works on any `{pts}` object (cache built lazily).
A [ways] kind: 'bell' (default, live when bells a and b rang) · 'arc' 鹊桥 · 'stair' 月阶 (live while `sim.lit` has `need`) · 'woven' 织风 (the sim's own, mirrored by `W.setLanes('woven', list)`). `speed` m/s (default 95) · `slow {t,w,v}` pace eases to v round t (gaussian width w) · `ends [{x,y,z,region}]` where a `need` lane lands (render marks them before it opens).
C lanes clear terrain + rock by ≥ 4 m (tested); bell lanes end at their bells, `need` lanes within 20 m of `ends`. `link.<a>-<b>` (stones.js) join home to each region; islets keep off lanes.

## §solids [west] — built things that stop flight and bullets (round 6c, src/world/core.js)
A `W.addSolid({id, region, box: {x, z, y0, y1, hx, hz, rot} | cyl: {x, z, y0, y1, r}})` (register during world build; box local x → world (cos rot, −sin rot), local z → (sin rot, cos rot)) · `W.solids` (list; each has minX maxX minZ maxZ y0 y1 for envelopes) · `W.solidBounds(region)` · `W.solidSweep(ax,ay,az, bx,by,bz, r)` → first entry t ∈ (0, 1] of a sphere r along a→b, 2 = clear (a start already touching tests the bare core, so it can slide out and never crosses a thin wall).
A hash: 16 m cells (each solid listed in every cell its footprint + 2 m touches) + a per-region AABB early-out; no allocation per query.
A `W.inside` / `W.blocked` count solids · `W.resolve` pushes out of them like rock (closest point; inside → least-penetration face), `out.solid` = the push came from a solid, top faces (ny > 0.6) = floor.
A sim (`src/sim/sim.js`): before resolve, `solidSweep(old → new, 1.0)` clamps the step to t − 0.002 (no tunnelling at 46 m/s, dt ≤ 0.05) · a solid hit with vn < −14 m/s outside a lane costs 0.5 wind. duel (`src/sim/duel.js`): solids within reach grow the arena envelope (bullets stop where `solidAt` says).
V ≈ 1 µs per flight step in the town (sweep + resolve), resolve alone ≈ 0.5 µs; 383 town + 55 wisteria solids.

## §clear [orch, 8r] — nothing hangs inside anything (`src/world/clear.js`, loaded after every region)
A wreaths of courses move by the least way ≤ 14 m until the whole wreath (1.36 × r) hangs free · `co.pass` = radius that counts as through when it is wider than the wreath (`lanterns.lanes` r 2.2, pass 3.4) · `WB.clear.moved`.
V `node tools/clip.cjs [n]`: census of crowns, props, wreaths, lanes, people, strings, updrafts (8r: crowns in rock 12 → 0, in walls 2 → 0, wreaths in walls or crowns 22 → 0).

## §gates [ways] — the pattern a region file follows to add a keeper's gate (round 6a)
A `W.addNpc({id:'<region>.<who>', who, region, island, pos (feet), yaw (facing the arena), pose, gate:'<region>gate'})` — the keeper waiting; no `lines` → the text table's `npc.<who>.1…` are used.
A `W.addGate({id:'<region>gate', name: T('place.gate.<region>'), boss:<who>, region, arena:{x,y,z,r}, trigger, leash, spawn, bells:[the region's bells], npc:<npc id>})`.
F sizes for flight at 46 m/s (turning radius ≈ 24 m): arena.r 100–160 (the air the duel is flown in; terrain inside it is the rule's stage) · trigger 30–40 m horizontal, ±90 m vertical · leash ≥ arena.r + 200 (≈ 380) · spawn = the keeper's hover, open air ≥ 4 m, over the treetops · no bell within trigger + 12 m (ringing never starts a duel) · npc within arena.r.
C `gate.spawn` reads null while `WB.duel.keepers[boss]` is missing (the npc is the figure; `gate.duelSpawn` keeps the point); `S.gateReady(gate)` false → entering the trigger emits `gate.wait:<id>` once, 凝 talks to her, nothing starts. Lanes and 风径 runs never trigger a gate.
D gates: `moongate` 弦月 (home, F) · `pillarsgate` 风伯 风袋口 — the widest hall of columns (-980, 150, 850) r 140, trigger 36, 风伯 on cap `pillars.c10` · `ridgegate` 山鬼 雾垭 — 北垭's fog saddle, r 120, trigger 34 · `maplegate` 题叶人 题叶溪 — the gorge over her pool (s −106), r 110, trigger 32 · `vistagate` 后羿 月前天 — open sky north of the lip (16, 245, 995), r 110, trigger 36. Region owners (west, east) add `wisteriagate` 织女 · `lanternsgate` 狐仙 · `mirrorgate` 精卫 · `frostgate` 青女 the same way.

## §drafts [ways] — updrafts
A `W.addDraft({id, region, pos:{x,y,z} (base centre), r=22, h=140, v=12})` · `W.drafts` · `W.get('draft',id)` · `W.draftAt(x,y,z,out)` → {k 0..1, v m/s, draft|null}: k = (1 − d²/r²)² × smoothstep over the top 35 % of h; full from 6 m under the base.
C where the world earns them: between columns, beside falls of water and cloud, windward cliffs (`W.weatherAt` wind), over steam; core line open air (tested); base `W.FLOOR_Y` = out of the cloud sea. D 11: pillars.gap (the bridge pair: lifts to the bell under the bridge) .west .north .south · ridge.flyrock (through the bell) .west (windward cliff) .cloudfall · maple.lip .gorge · terraces.lip · vista.south (windward face).

## §ways [ways] — totals, 鹊桥, 月阶, 广寒
A `W.BELLS_TOTAL` 24 · `W.BELLS_PER` {home 3, pillars 3, ridge 3, maple 3, wisteria 2, terraces 3, lanterns 2, mirror 2, frost 2, vista 1} (tested for every region with bells) · F `W.MOON` {x 16, y 480, z 1420, r 70} (广寒 rim plane; the moon owner builds the isle) · `W.MOONSTAIR_FROM` (16, 200, 900).
D lane `magpie` (terraces.js): kind arc, need `way.magpie`, r 16, speed 90, slow {t .5, w .16, v 34}, 2.4 km, crown y 470 bowed 360 m south; ends F: terraces (690, 70, −770) · wisteria (−1340, 50, −1300) — 紫藤古桥's builder keeps 40 m of open air round its anchor.
D lane `moonstair` (vista.js): kind stair, need `way.moonstair`, r 10, speed 70; from 6 m over (16, 200, 900) through the great torii (2.6 m from the bell) to (16, 494, 1340) over 广寒's south rim.

## §weather [ways]
A `W.weatherAt(x,y,z,out)` → out {fog snow leaves petals mist 0..1, wind:{x,z} (dir × strength)}; region table × height bands (full inside [yLo, yHi], 30 m fade), regions blend over r − 40 … r + 80, open sky = mist near the cloud sea + the prevailing wind (0.8, 0.6)·0.5. ≈ 0.26 µs, no allocation with out. Ridge fog y 90–250 · frost snow ≥ 180 · maple leaves −20…130 · home petals · wisteria petals · terraces/mirror/pillars mist low. Render owners adopt it (fog, particles, sway); values are starting points. `W.namedIsland(x,z)` → named island under (x,z) | null (discovery).

## content
D home (rounds 1–3): 5 isles (DESIGN §4.4, F) + 天门洞 `moonarch` (opening 29 × 38.5 m) + tower pillars + falls `pond.*` + 3 lanes + notes; spawn (0, 7.2, −190); meadows, pagoda, trellis; people `home.liezi` (wind) `home.xiang` (loop) `home.luoshen` (wave); row `home.corridor`, patch `home.wisp`, course `home.descent`.
D pillars: 47 capped pillars (`pillars.crown` top 268, `gateW/gateE`, `pillars.cNN`), 4 natural bridges, 8 spires; bells crown y 277 · bridge y 140 (under the bridge) · floor y −16. Stones: ≤ 150 islets on home→region and neighbour lines + loose ring; road rows `road.<tag>`.
D ridge (Huangshan, Sanqing): 4 spine islands + knolls + spires + 飞来石; cloud falls `ridge.cloud0..2`; bells `ridge.fall` (in the cloud fall) `ridge.flyrock` `ridge.crevice`; course `ridge.spine`.
D maple (Tōfuku-ji, Nikkō): gorge island, 6 pools, falls `maple.*` + `maple.lip`, avenue, temple, 3 roofed bridges; bells under the middle bridge · behind the lip fall · over the stream rock; row `maple.rim`; course `maple.gorge`.
D terraces (Yuanyang, Longji): slope island with paddies, hamlet (8 huts), sluice, chime posts; bells sluice · hamlet · under the lip; npc `terraces.niulang` (arena reserved); row, course `terraces.skim`. vista: table y ≈ 201, torii facing the moon, bell in the torii, spiral islets, course `vista.spiral`.
D round 6a [ways] bells moved: `ridge.flyrock` from over the balanced rock → 116 m down the pillar's west face (−1628, 60, −116), in the flyrock draft (a note on the rock top points down) · `terraces.hamlet` from 18 m over the roofs → 5.5 m over the threshing floor between the huts (lane out climbs first). Kept: crown (石柱顶), bridge, floor, ridge.fall, crevice, maple ×3, sluice, lip, vista (each already behind/under/inside something).

## content (round 5, owner land)
D 云梯田: slope H 300 slopeK 1.6; paddies step 3.4 lip 0.08 wall 0.12 yMax 170 → 52 levels, median tread band 5.5 m (tested ≥ 5 m); forest crown from y 198 (cedar/pine/bamboo in clumps, ages, stumps, mushrooms), grass + pampas band 168–200, rice planted in groups (fallow treads stay mirrors).
D 枫火谷: avenue densified (a point every ~10 m) so it runs over the bank; flora = one stand field (STAND / STAND_IN / STAND_OUT): maple stands with ginkgo, cedar, pine in clumps and 3 age classes, glade veterans, rim pines (y ≥ 92), stream-side band (maple/bush/azalea 7.5–16 m from the bed), understory under the canopy (azalea, bush, saplings, stumps, rocks, ferns, mushrooms), glade flowers/pampas/bushes, boulders; course rings kept clear (`RINGS`). Tested: ≥ 4 tree kinds, maple s p10 < 0.75 / p90 > 1.15, 15–55 % open bank, understory within 9 m of a tree.
D home: 山门 cedar/sakura in clumps with ages + wood floor (stump/mushroom/rock); tower pine/cedar clumps + ages; pond and gate stands with ages. ridge: pines with ages and soft stands, talus blocks + dead pines. vista: pines with ages (kept out of 后羿's arena), bush/azalea scrub. pillars: cap gardens with ages and maple clumps. atlas default trees: clumps, ages, soft stands + floor layer.
D [foliage] 7a stands: 山门 canopy in `S_STAND` (shared field, scale 24, threshold −.24, soft .25: 15 cedar + 13 sakura, was 18 + scatter), ferns in `S_SHADE` (same field, its dense side); 青竹渡 GLADES ×3 (r 7–10) + walks kept 3 m open, bamboo 17/100 m² in patch −.34; 月影池 willow/sakura in a stand field (scale 26, −.12) + 4 single bank willows (one-candidate `in` circles), the bank clear round them; 枫火谷 STAND −.04 soft .3, canopy 1.4/100 m² minDist 3.0; 雾松岭 saddle pines .8/100 m² minDist 3.4 in a patch (scale 16, −.02): groups with meadow between. Rule: docs/api/flora.md §round 7a F placement.
V world.test: trunks off paths (cover.path > 0.3), out of course rings (0.8 r), npc arenas and the spawn (6 regions); W.flora(maple) < 700 ms (≈ 220 ms idle; streaming asks per tile quadrant).

## content (round 5b, owner land)
D 云梯田 (Yuanyang/Longji): slope H 370 `curve [0.29, 7]` (gentle apron, steep forested crown); paddies step 1.2 bund 0.26 lip 0.07 wall 0.16 yMax 80 ± yJag 16 → many thin treads (tested median band ≥ 3.8 m, p10 ≥ 2 m); mounds halved; forest from y 128, grass/pampas band 84–136.
D 雾松岭 (Huangshan): spines and knobs carry `joints` (grooves + sheeting); spires are `granite` lofts in clusters of 1–3 columns of unequal height on talus (rock flora at the feet), knob domes crowned by clusters, 5c [land]: bundles of 2–4 abutting prisms, near-constant girth, cut tops, no perched boulders; pines fewer and bigger (minDist 9, ages up to 1.7), cliff pines sparse.
D fallen logs (`log`): maple stands (STAND_IN, off avenue/gorge/rings, slope ≤ 0.28) and the home wood (off the axis/meadow/spawn); tested ≥ 20, off paths and rings.
