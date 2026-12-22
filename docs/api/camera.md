# WB.camera — the eye behind her (round 8r cast · 8s duelview)
AL (terse notes; how to read them: `docs/CONTRACT.md`). Source: `src/render/camera.js`, pure maths over `WB.world`; `WB.view` calls it once a frame. Numbers of wind, kicks and hit-stop: `docs/api/feel.md`. Node: load it after `tests/load.cjs` and call `update` with a sim; rules held by `tests/camera.test.cjs`.

A `create()` → st · `update(st, sim, ui, dt, cam, frame)` writes eye fwd right up yaw pitch roll fov · `lookAt({x, y, z} | null, weight, seconds)` · `NEAR` (the near rig) · `near` = 'near' | 'mid' | 'far', the player's choice (1 · 0.55 · 0 of the way in; default near).
C modes: menu (orbit of the first isle) · photo · chase; inside chase: talk, course, duel, 循音, ground effect, rest.
C rest [touch] (`sim.touch.rest.on`, spring `st.sit`, `restView`): the eye comes round in ≈ 1.2 s to 4.6 m behind the shoulder on the open side (`rest.side`), a hand above her hat, her at a third of the width on every screen; it drifts 4° (not with reduced motion), nearer when something stands close behind her (three probes of `W.blocked` a second), higher over rising ground; her own look still turns it.

## near and far (8r)
C at rest, on foot, floating below 9 m/s: 7.35 m behind, 1.8 m above, 0.66 m beside her (to her other side while a wall stands on this one, `st.sdW`) → she is ≈ 24 % of the picture's height and the ground before her is seen. From 13 m/s on the eye glides out to 12.5 m / 4.3 m (critically damped, ≈ 1.2 s), back in below 9 m/s after 0.45 s: no pumping between the two speeds.
C not in duels, talks, courses, photo, title: those frame as before.
C `st.close` 0..1 is the state; whatever scales with the distance (room round the eye, lowest height of the eye) reads it.

## who is where in a duel (8s)
C under 凝 (`lockPitch`): pitch solved so that the keeper stands 0.10 … 0.62 of the way from the middle to the top edge wherever she is, the traveller in the lower third; on a steep line the eye stands off square to the line, not straight above it. Would the two cover each other (< 14 % of the width and a figure's height apart), the eye walks round her, ≤ 32°, ≤ 24°/s (`sideStep`).
C without 凝 (`lean`, `C.LEAN`): no steering for 0.7 s and the keeper outside the middle 70 % → the VIEW (N the flight frame `p.yaw`) turns toward her, ≤ 26° (≤ 22° up or down), ≤ 70°/s, just far enough; gone at once when the player steers; half with reduced motion; N in lanes, 循音, talks. Its target is `sim.focusTarget` = what 凝 would hold, so a fox among her doubles is not given away.
C upright phone (width < 0.62–0.9 of the height, `tallOf`): fov + 8°, under 凝 eye 3.4 m higher and 2 m further back → she at 0.77 of the height (above the thumbs), the keeper at 0.2–0.35.
C floating low (< 9 m/s, soles 0.3–4.5 m over ground or water, `C.HOV` {back, lift, more, down}): the near eye stands 0.9 m further back and 0.9 m lower (from 3 m up on: to 2.2 m lower), looks down ≤ 6°, slowly, only as far as it takes to have her shade in the picture (soles ≤ 2.5 m up: always).

## it never enters things
C tight places (8s, `shoulder` `SEATS`): the way back from her shorter than 8 m (near 4.6) → 13 other seats (round her, higher, lower) are tried 6 × a second and the eye walks to the one with the most air; `wayOut` asks for little room beside her, so a roof over her hat no longer throws the eye onto her; `keepIn`: wherever the eye had to go, the view turns until she is on the picture. 24 bells × 8 ways: eye in a wall 0, she off the picture 0 (was 3.8 %), nearer than 2.4 m 1.6 %.
C solids: the eye is pulled in along the view until `W.blocked` is free (0.9 m of room far, 0.4 m near), then raised; ≥ 1.4 m above ground far, 0.75 m near. A slope behind her lifts the near eye by up to 1.3 m (`st.up`, eased) instead of pushing it onto her. Never nearer than 3.1 m for comfort alone; her back to a wall: up to her and no further, 0 of 84 views in the lanes of 浮灯集 inside a wall.
C plants (near only, `clearOf`): trunks that cover her (0.1 m beside the line) or stand at the lens (0.45 m) and bushes the eye would stand in; bamboo stalks do not count; from `W.flora` in a square of 10 m, looked up again after 2 m of way.
C things of the maker without a solid of their own (`MADE`: gate posts, stone lanterns, steles, shrines, huts, ice, salt) go into the same list from `W.props`. X a quick turn round a thin post: the eye may still pass through it for a few frames (36 of 3600 in a test that circles the first gates); on a walk through the maple wood the eye is pulled in for 16 % of the way, on the steep ridge for 46 %.
C people nearer than 3 m to the eye turn edge-on and vanish at 1.9 m, the traveller 2.2 m and 1.1 m (`WB.cards.turnOf`), townsfolk at 2.4 m; leaves right at the lens fold away (flora).
N a second system for any of these.
