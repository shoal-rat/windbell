# WB.actors · WB.charkit · WB.cards · WB.folk — the people (round 8r, owner cast)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Look rules: `docs/api/paper.md` (people = flat CUT-OUTS with a white border). Source: `src/render/charkit.js` (skeleton, springs, cutter) · `src/render/cards.js` (pictures + cards) · `src/render/cast/<id>.js` (one figure each) · `src/render/cast/folk.js` (townsfolk) · `src/render/cast/ground.js` (the ground as it is drawn) · `src/render/actors.js` (who, where, motion; slot `actors`). Tests `tests/actors.test.cjs` · gallery `dev/actors.html`.

§key: CK=`WB.charkit` · C=`WB.cards` · A=`WB.actors` · F=`WB.folk` · T figure type · f figure instance · D the cutter

## how a person is made
C a figure has NO mesh. It has a skeleton (17 bones + extra bones + spring chains) and a drawing: `draw(D, f, c)` cuts flat pieces of paper in the picture plane from the posed joints. `CK.cut(f, az, el, near)` makes the pieces seen from azimuth az, sorted by depth z; `CK.emit` writes them as triangles: dropped shade (1.2 cm right, 2 cm down) · lighter cut edge (near < 26 m) · paper.
C the pieces are painted into a tile of ONE atlas (2048 × 3072: slot 0 = 1024² the nearest, 12 × 512², the lower third = 8 × 4 stills of 256²). A card = one quad with that tile, a border grown in the shader (3.4 cm, never under one pixel, ≤ 2.5 px far away, warm white × the light of the hour), one flat light for the whole card, `wbFog`. ALL cards of a frame = 1 instanced draw + 1 in shadow cascade 0.
C eight directions with a dead band of 0.72 × 45°; a change of direction turns the page (`params.flip` s). A picture is taken again every `params.step` s (≈ 12/s), farther than 40 m every `params.stepFar` s, ≤ `params.perFrame` (2) a frame. `C.grow(e)`: the traveller 1 up to 8 m → 1.55 from 15 m on, round her middle in the air, N in a duel (a hit is read at her true size) · a keeper 1 up to 14 m → 2.2 from 45 m on (smooth; the body the rules hit stays as it is) · everybody else up to 1.1 from 14 m on.
N gradient, sheen, texture inside a card: a shade is a second flat tone (`c.<paper>_`).
C duel (8s): a cut edge says who is who: warm white round the traveller ≥ 2 px, the keeper's own colour + a thin white line ≥ 3.4 px, at any distance (`C.edge`; blue ones by day in a deep tone, L .53, for they stand before the sky); it keeps its light in the shade and by night.
C blow (8s): `A.struck(k)` (from `WB.fxMoments.blow`): the keeper's card is pushed in at its middle and springs back in 0.6 s (`f.bow` `f.sq` `f.spin`; reduced motion × 0.4).
M a keeper is DRAWN where the rules say she is (`s.boss.pos`), her face to the traveller: held by `tests/actors.test.cjs`. Errands of peace (精卫's flights, 洛神's circuit) stop while `e.kind === 'keeper'`.

## CK
A `CK.define(id, { rig(K), draw(D, f, c), motion?(f, c, st, e), build?, bind?, joints? })` · `CK.get(id, who)` → T (cached, at once) · `CK.instance(T)` → f · `CK.pal(id)` → {paper, paper_ (its shade)} linear, from `WB.colour.FOLK.common` + `FOLK[id]`.
A `rig(K)`: `K.J(bone)` · `K.bone(name, parent, at, slots)` · `K.chain(name, parent, pts, o)` (o.open = [waist, hem]: how far a coat may rise, as cosine to the body's up axis; it opens like a bell and never turns over) · `K.tail(name, parent, at, d, n, o)` hanging tail of n points · `K.robe({n, top, bot, r0, r1, segs, flare, parent})` chains hem0… · `K.sleeve(side, drop, o)` · `K.hair(n, len, o)`.
A pose: `CK.setRoot(f, x, y, z, yaw, pitch, roll)` · `setRootAxis` · `aim(f, bone, x, y, z, rate)` (damped springs, zeta 0.62) · `setSlot(f, bone, 0..1)` · `pose(f, dt, {wx, wz, t})` · `chainPoint(f, name, k, out)` · `bonePoint(f, bone, x, y, z, out)` (null / undefined when the figure has no such part) · `f.expr = CK.EXPR.*` `f.look` `f.flash` `f.glow` `f.air`.
A D (coordinates: metres right / up of the root in the picture, `D.z` depth toward the eye, `D.front` = cos of the angle to her front): pieces `begin(z) end()` around several shapes = one piece with prints on it · `tri poly blob disc stamp strip ink` · anatomy `P(bone, x, y, z)` `joint(bone)` `chain(name)` `cols(prefix, n)` `face` · parts `torso(c, {hem, flare, wide})→T` `on(T, u, v)` `band(c, T, v0, v1)` `motif(c, T, u, v, w, h, shape)` `pleats` `collar arm wide legs robe→E fall→E longHair→E head headFrame hp hu hv hand` · props `cone(bone, a, d, r, hgt, c, c2, {n, up, scallop, inside, panels})` `ring plate rod tube`. `D.glow` 0..1 = a paper lit from behind.
M a new figure: 3–4 big shapes, 4–7 papers, one print, one prop that is seen from 60 m; preview all sides before it goes in.

## FOLK (src/gl/colour.js): papers per person
C traveller white + indigo + vermilion, straw, sea-green eyes · 弦月 night blue + silver · 列子 white + sky · 湘夫人 jade + pearl · 洛神 aqua + gold · 风伯 grey-blue + patches · 山鬼 leaf green + flowers · 题叶人 maple red + cream · 织女 lilac · 牛郎 straw + indigo · 狐仙 russet + cream · 精卫 dark + white, red feet · 青女 ice blue · 后羿 vermilion + gold · 嫦娥 moon white + azure · 玉兔 white + red · 吴刚 brown.

## who is told by what
| id | silhouette · prop | height |
|---|---|---|
| traveller | a wide straw hat with a torn brim and a long ribbon (folds to an arrow in a dive); a coat that is a letter: white and indigo, a seal on the back, vermilion inside, one tail long; sleeves pleated like fans that open into wings; two red swallow-tail strips as long as she and a half; satchel with a letter sticking out; gold bell at the belt | 1.5 |
| xianyue | long silver hair, half-moon lantern on a pole | 1.62 |
| liezi | sits on the wind, topknot, blue ribbons, swallow kite | 1.68 |
| xiang | wide jade robe, pearl parasol, orchids | 1.64 |
| luoshen | two hair loops, a ribbon arch over her head | 1.66 |
| fengbo | white mane, a patched wind sack larger than he, feather fan | 1.6 |
| shangui | leaf-toothed dress, flower crown, orchid branch; leopard (life) | 1.6 |
| tiye | tall bun, high red skirt, one great maple leaf and a brush | 1.62 |
| zhinu | loom beam, cloth of cloud, threads rising, shuttle pin | 1.64 |
| niulang | carrying pole with two baskets, hat on his back; ox (life) | 1.7 |
| huxian | fox ears, five tails, tray, foxfire | 1.6 |
| jingwei | feather cloak = wings, striped hood with a beak, red feet, ember twig | 0.8 |
| qingnu | ice crown, hair to the ground, icicle hems | 1.66 |
| houyi | a bow taller than he, vermilion and gold | 1.78 |
| change | crescent behind the coil, trailing sleeves | 1.66 |
| yutu | long ears, red waistcoat, jade mortar | 0.6 |
| wugang | wide axe, head cloth, beard, bundle of wood | 1.75 |

## F: the townsfolk of 浮灯集
C ten types with their own FOLK papers (`folkLantern folkBun folkWheel folkCarp folkCage folkFan folkBook folkFlower folkHaw folkFish`); no moving limbs: three stills a type (front, side, back) taken once (one type a frame, again when `C.stillKey()` changes), placed by `folkPack` in life.js (docs/api/life.md).
A `F.{N, TYPES, TRADE}` · `F.ready()` · `F.put(type, view 0|1|2, x, y, z, k, mirror ±1, page 0..1, rock)` · `F.figure(id)` (tests, previews).

## C
A `C.init(g)` · `C.update(order, frame)` · `C.draw(pass, order)` · `C.still(f, az, i, near)` + `C.stillEnd()` → picture that stays · `C.add(still, x, y, z, k, mirror, rock, page)` one more card this frame · `C.params` {border, step, stepFar, flip, grow, tilt, perFrame} · `C.stats` {tiles, cards, tris} · `C.stillKey()`.

## A
C drawn, nearest first, ≤ 25 (MAXDRAW; slots 1 × 1024, 8 × 512, 16 × 256): the traveller at `s.p.pos` (eye − 0.35 m) · the keeper of a duel at `s.boss.pos` − 1 m and its clones · keepers waiting at their gates · every `W.npcs` entry (`who, pose, yaw`) nearer than 700 m · `A.stage` (dev) instead of all.
A motion context c: `dt t s ev p e focus talk low tp rel{yaw, pitch, dist} light() ripple()` · helpers `A.helpers`: lamp ownLight base skim lookAt npcMotion keeperMotion standArms floatLegs talkMouth angDiff contact contact2 rootLift ripple.
A `A.where(id)` → {x, y, z, h, yaw} · `A.lookFrom(ex, ey, ez, tx, ty, tz, fov)` · `A.view(id, d, {eh, off, fov, ty})` (tour stops) · `A.parade('who@mode:degrees=paper,…|next row', ex, ey, ez, yaw, d, fov, gap)` rows of figures before an eye (traveller modes hover cruise wind focus dash ring brake; ends when she is moved) · stops `cast-me-day cast-me-night cast-all-day cast-poses cast-papers cast-home-xianyue cast-fair-east cast-fair-west cast-shop cast-lane cast-cat-roof` · `A.traveller` · `A.stats`.
C contact: an instanced soft patch under every figure and animal that asks (`contact2`), rings on water.
C own lights only at night and near (`ownLight`): each point light costs.
C 精卫 stays on her perch while the traveller is within 15 m and turns to her; otherwise she flies her trips. As a keeper (duel, waiting at her gate) she beats her wings on the spot and leans into her way (8s).
C townsfolk are never drawn nearer than 2.4 m to the eye; stills need the slot `actors` (`C.stillKey()` 0 = cards not set up).

## the traveller (cast/traveller.js, 8r)
C poses (table `PO`, mixed by what the sim says, springs with overshoot): stand · look round · walk · run · crouch before the leap · hover · cruise · full wind · bank (outer sleeve opens, inner one folds in, the card turns in its own plane) · dive (arrow) · climb · sink · brake (parachute) · 凝 (sits in the air) · ring (star, a turn round the own axis at full wind) · dash · strike on the beat · answer a bell · joy · hit · land (one knee, the coat after the body). · [touch] `rest` (she sits, hands round her knees, +0.15 m on a cushion, turned to `rest.yaw`)
C fields a motion may set for the card: `f.spin` turn in the picture plane · `f.whirl` turn round the own axis · `f.sq f.sqY` stretch and its foot line · `f.fast` 22 pictures a second · `f.now` a new picture at once · `f.dart` the brim folded · `f.wingR f.wingL` sleeves 0..1 · `f.ext[chain]` how far a strip is drawn out · `f.floorY` nothing of a chain below it.
C face: brows, eyes that look at bells, people and (left alone for 9 s) the player; blink; a smile after 妙, rings, bells.
C beside a wall (`W.inside` 1.15 m to her side) that arm and sleeve are drawn in.
A `A.dress(id, f?)` the coat in the paper `WB.quest.PAPER[id]` (cape, trim, print + its printed motif; 'own' = her letter coat); applied when `s.quest.wear` changes, also in `WB.figure.person('traveller', {paper: id})`.
A `A.trail()` → {id, a, b} linear colours of her wake in the paper she wears.

## who is there (8r)
C a person with `n.quest` or a place in the journey is drawn while `WB.quest.present(s, n)` says so; coming and leaving is a page turned (0.35 s). `A.where(id)` is null for who is away.
C `n.quest && n.pose === 'sit'` = a guest: sits on a stool (`f.seat`), robes spread over the knees (`seatRobe`), a cup in the hand (`f.cup`), drinks every 11 s, looks about, eyes open.

## feet (8r)
A `WB.ground.lift(x, z, y)` · `WB.ground.top(isl, x, z, y)`: what `WB.fold.lift/top` say, but for the mesh as it is drawn (vertices every 1.5 m): up to 0.25 m apart on a climbing path or beside a bank. Everybody's feet use it (actors, life, townsfolk); whoever puts a thing on the ground should.
C the shade under a figure (`marksUpdate`): a soft patch where it stands; from 0.2 m up it turns by 1.2 m into a crisp cut-out of the hat with a torn brim, smaller and paler with height, gone between 5 and 6.4 m, on water too; nearer than 24 m a dark spot under each foot, darker the nearer the foot; lies on the slope of the sheet. `mark(0, …, ph)`: ph = 0 standing … 1 floating.
C a card is tested 0.24 m nearer to the eye than it stands (`CARD_VS`): a step, a table edge, the sheet under the soles never cut into it.
