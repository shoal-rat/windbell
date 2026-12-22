# music — built-in pieces, synth, score language (owner: compose)
AL v1.2. Files: `src/music/synth.js` (`WB.synth`) · `src/music/score.js` (`WB.score`, `WB.music`, `WB.chart.fromScore`) · `src/music/pieces/*.js` · `tests/music.test.cjs` · `dev/music.html`. Pure, deterministic, DOM-free, no WebAudio (Node loads them).

## WB.music
A `list()` → `[{id, title, kind:'duel'|'ambient'|'practice', keeper?, bpm (first movement), bpms[], dur (s, incl. tail), stems[], loop?:{t0,t1}}]`
A [composeB] kind 'cue' (short non-loop stingers): not in `list()`, listed by `cues()` → `[{id, title, kind:'cue', dur}]`, `chart(cue)` → null.
A `chart(id)` → chart (CONTRACT §music) from the score: exact beats, `bar0` 0, `meter` 4, `conf` 1, events from the notes played, sections as written, `songs` = movements (single-movement pieces: `WB.chart.splitSongs`), `key`, `chords:[{t,root,minor}]` (changes only). Cached.
A `open(id, sr=48000)` → stream `{frames, stems, loop:{f0,f1}|null, sampleRate, pos, render(outL[5], outR[5], n) → n, seek(frame)}` (= `WB.synth.stream(compile(id), sr)`).
A `barFrame(id, t, sr)` → frame of the bar line at/before t (pass to `seek`). · `get(id)` piece data · `compile(id)` compiled score · `add(piece)`.
A [audio 6d] `motif(id, movement)` → `{midi[≤ 8], deg[], track}` | null — the keeper's motif as heard in that movement (first notes of its motif track: xianyue / change flute · jingwei osti · qingnu glass · houyi horn · others sig; a movement where it rests → the one before). The encore plays it note by note.
A [audio 6d] `colour(id, region)` → `<id>@<region>` (registered on first use) | id — a region's colour of `home-night` / `home-day`: the same score with the lead on another instrument, one added layer, some tracks dropped, a level trim (same beats, same chart grid; kind 'colour', not in `list()`; `chart()` = the base chart). `COLOURS` = pillars ridge maple wisteria terraces lanterns mirror frost vista moon (reed + far frame drum · voice + bowed drone · zither + warm flute · zither + high thread · terraced drops + slow bass · swung zither + hand drum walk · sea + long reverb · glass + ice · low horn + open fifths · the tune nearly alone). home = no colour. Ear: −20 ± 1 LUFS each, ≤ +1 ms render per block.
F render: sequential; output bit-identical for any block sizes (test); per stem `outL[k]`/`outR[k]` Float32Array length ≥ n; returns < n only at the end of a non-loop piece (rest zeroed).
F loop pieces never end: after frame `loop.f1` they continue from `loop.f0` (= 0), ringing notes and reverb carry across the seam (no click: test). `frames` = one pass. Chart `dur` = one pass.
F non-loop: `frames` = (score end + tail) · sr; chart `dur` includes the tail (xianyue: 5 s ringing bell).
F seek(f): clean effects; notes sounding at f (pads, long tones, strings struck < 4 s before) re-enter with their own attack. Deterministic, not identical to playing through.
F stems in entry order (`WB.synth.STEMS`): `base` (pad + sub bass + muted-zither pulse — complete alone, never silent) · `drums` · `lead` (flute / zither melody) · `bells` (chimes, struck bell) · `shine` (octave flute, bowed counter-melody, high glints). Stems sum to the mix: one linked compressor/limiter gain is applied to all five (computed from the full mix), so a muted stem leaves the others slightly ducked as if it played.
F levels (ear, `tools/listen.mjs`; round 6d): duel/practice −16.0 … −16.6 LUFS, ambient (home-*, title, colours) −20 ± 1 (home gains −6.15 / −5.4, title −4.55), cues ≈ −19; true peak ≤ −1.2 dBTP (4× oversampled; limiter ceiling `WB.synth.CEIL` 0.8 = −1.9 dBFS, was 0.85).
A `WB.synth.note({inst, midi, vel, dur, soft?, …}, sr, maxS)` → `{L, R}` one dry note of an instrument (sfx render their notes with it). `soft` scales the upper partials of chime / bell / block (sfx only; pieces never set it, bit-identical).

## pieces
| id | title | kind | key | BPM | length | notes |
| --- | --- | --- | --- | --- | --- | --- |
| xianyue | 月门更漏 | duel, keeper xianyue | D 羽 | 96 · 128 · 148 | 3:46 | I 初更 26 bars · II 三更 38 · III 五更 52; each movement opens on a 2-bar bridge (II, III); II has the 4-bar break; III has the 2-bar held breath, 12-bar chorus, final bell |
| home-night | 云上夜铃 | ambient, loop | A 羽 | 66 | 2:25 | bells, low flute, pad, heartbeat drum |
| home-day | 云上昼风 | ambient, loop | C 宫 | 66 (swing) | 2:25 | same theme degrees: plucks, flute, shaker |
| practice-90/120/150 | 晴川 / 竹影 / 流星 | practice, loop | F 宫 / E 羽 / G 羽 | 90/120/150 | 1:12–1:15 | calm → build → peak → break → peak |
| title | 月门序 | ambient, loop | D 羽 | 72 | 0:47 | xianyue theme, slow |
| fengbo | 千柱风袋 | duel, keeper fengbo [composeA] | E 羽 | 104 · 126 · 144 | 3:01 | I 起风 24 bars · II 穿柱 32 · III 风袋 36; phrases of 7 / 5 beats over the bar; lulls = 2-bar near-silences (pad only) |
| shangui | 雾中薜荔 | duel, keeper shangui [composeA] | D 羽 | 66 · 80 · 112 | 3:12 | I 披薜荔 16 · II 云容容 20 · III 乘赤豹 32; bowed drone, wordless voice; III = gallop (3+3+2) under the same melody |
| tiye | 御沟红叶 | duel, keeper tiye [composeA] | G 宫 | 76 · 88 · 104 | 3:16 | I 红叶 18 · II 御沟 22 · III 流水 32; triplet (12/8) sway in 4/4; falling line handed back an octave up |
| zhinu | 云锦机杼 | duel, keeper zhinu [composeA] | E♭ 宫 | 112 · 126 · 138 | 3:04 | I 理丝 26 · II 穿梭 32 · III 云锦 36; warp climbs / weft falls (interlocked sixteenths), shuttle 3+3+2 on blocks |
| huxian | 狐灯茶话 | duel, keeper huxian [composeA] | B 羽 | 100 · 116 · 132 (swing .28/.22/.16) | 3:06 | I 茶楼 24 · II 幻灯 30 · III 真身 34; every phrase echoed a bar late (varied); 1-bar false endings on VI / iv; true cadence (v sus4 → i) only at the end |
| jingwei | 衔石 | duel, keeper jingwei [composeB] | C 羽 | 88 · 108 · 126 | 3:09 | I 一趟 22 bars · II 十趟 30 · III 百趟 30; sea-alone calms (I sea, II trough, III alone); ostinato grows 8ths → 16ths → 8va |
| qingnu | 霜不落 | duel, keeper qingnu [composeB] | B 羽 | 76 · 96 · 112 | 3:19 | I 降霜 20 · II 冰停 28 · III 霜天 28; glass left ringing (ring 1.5, 14 voices); II 4-bar silence; song ends on F♯ |
| houyi | 九日 | duel, keeper houyi [composeB] | F 羽 | 120 · 138 · 156 | 2:35 | I 引弓 24 · II 九日 32 · III 落 30; the nine-stroke war-drum motif returns 9 → 1 strokes; horn calls |
| change | 圆缺 | duel, keeper change [composeB] — the finale | A 羽 | 72 · 84 · 96 | 3:33 | I 朔 19 · II 上弦 24 · III 既望 30; sung bar / open bar; full moon (III, 10 bars) the one loud place; motif answered, one bell |
| magpie | 鹊桥 | cue [composeB] | A 羽 | 96 | 0:13.5 | wing flutters rising into one flute arch, bell |
| moonstair | 月阶 | cue [composeB] | A 羽 | 108 | 0:12.9 | the bell motif 1 2 3 5 six times a step higher = 24 strikes, held chord, bell |
| wuxin | 无信 | practice [film] | A 羽 | 72 | 0:27 | 7 bars, one movement: calm → build, ends on an open question |
| chengfeng | 乘风 | practice [film] | C 宫 | 132 | 0:48 | 24 bars: lift · soar · higher · above |
| denghui | 灯会 | practice [film] | F 宫 | 96 (swing .2) | 0:29 | 10 bars: street · grass · sit |
| shishan | 十扇门 | duel, no keeper [film] | E 羽 | 156 | 0:57 | 34 bars: pocket · gates (ten bars, one door each) · fight · held · again |
| shaodao | 捎到了 | practice [film] | A 羽 | 88 | 0:51 | 16 bars: letter · carry · home; the world tune sung to its end |

C [film] = `src/music/pieces/film.js`: the trailer's five songs, one movement each, no keeper of their own; on the song page like any other tune.

## duel pieces, round 6b [composeA]
C shape (checked by `tests/music.test.cjs` group `duel piece <id> [composeA]`): kind duel, keeper = id, 3 movements = 3 songs, tempo rises I < II < III, 150–215 s incl. 5 s tail, exact beats, a calm section (level ≤ 0.2) and a peak (≥ 0.9), band-share of chart events differs between movements (L1 ≥ 0.05) and sections (max L1 ≥ 0.3), all 5 stems used, the world tune quoted on bells in the second half, last onset = a bell, LUFS within ±1.5 dB of xianyue, ≥ 12× RT through `open`.
C every piece opens with its motif in the `base` stem (track `sig`, muted zither): during a fight only `base` sounds at resonance 0 (`src/audio/engine.js` STEM_LEVEL), so the keeper is recognisable before the lead enters. Each II / III opens on a 2-bar bridge that restates it.
C world tune quote: `home` pattern on the `bell` track, degrees 1 – 2 3 | 5 – – – then the keeper's own two bars, in a 4-bar calm section of III (II for none).
### fengbo 千柱风袋 — 风伯
A E 羽 (E G A B D) · chords E aeolian · 4/4 · 104 / 126 / 144 · form: I still → gusts (7-beat phrases) → lull → swell (5-beat) → gale, cut; II bridge → pillars (bass + frame drum 2+2+3) → veer (5) → lull → gale → eye, cut; III bridge → open (high: shaker, chimes, pipes 8va) → whirl → lull → home (tune) → storm → last gust + bell.
A motif 「起风」 degrees 5, 1 2 4 = D4 E4 G4 B4 (B swelled by the reed's attack, cut short); falls answer `1' 5 4 2 1` = E5 D5 B4 G4 E4.
A instruments: reed (pipes, lead + shine 8va), framedrum (kit `f`), handdrum, sub, pad, muted zither 7/5-beat ostinato, chimes, bell, flute whistle slides. Bands: I mid · II low + mid (high quiet) · III high.
### shangui 雾中薜荔 — 山鬼
A D 羽 (D F G A C) · chords D aeolian without v/VII (i, iv, III, VI keep the tonic clear) · 4/4 · 66 / 80 / 112 · form: I fog → voice (A/B) → thicken; II bridge → mist (droplets) → clearing (a bell, the fog blown open) → cloud; III bridge (gallop alone) → leopard → ridge → breath → home → run → gone (motif slow, bell).
A motif 「山阿」 degrees 4 5 1'~ 5 4 = A4 C5 D5 (slide up) C5 A4.
C [audio 6d] I: the muted-zither pulse plays every beat from bar 2 (`steps2`, soft) — a base-stem onset on 97 % of beats (was 63 %). Beats unchanged.
A instruments: voice (wordless sung vowel, lead + shine 8va), bowed drone D2 (2-bar holds), sub gallop 3+3+2, frame drum, sparse hand drum, high zither droplets, chimes, bell. Bands: I mid (sparse) · II mid + high · III low.
### tiye 御沟红叶 — 题叶人
A G 宫 (G A B D E) · chords G major · 4/4 written in triplet eighths ('12:' patterns, long–short per beat = 12/8 sway) · 76 / 88 / 104 · form: I dusk → leaves (fall/catch pairs) → eddy; II bridge → channel (high ripples) → pool → rapids (runs) → reach; III bridge → stream (bowed counter-melody climbs) → fuller → breath → home → flood → last leaf + bell.
A motif 「题叶」 degrees 5 4 2 1 5, = E5 D5 A4 G4 E4 (zither), caught an octave up by the flute the next bar.
C [audio 6d] hook: `hookA` / `hookB` (a repeated triplet pickup 2' 2' 1' / 3' 3' 2' — the leaf snaps off — then the fall) alternate with the fall patterns in I leaves, II channel, III stream / flood; the flute answers them with a rising counter-line (`ansA` `ansB`) instead of echoing. Beats unchanged.
A instruments: zither lead, flute (the catch, 8va), muted-zither triplet sway, sub, hand + low drum triplets, high zither ripples, bowed counter, chimes, bell. Bands: I mid · II high · III low + mid.
### zhinu 云锦机杼 — 织女
A E♭ 宫 (E♭ F G B♭ C) · chords E♭ major · 4/4 · 112 / 126 / 138 · form: I loom (shuttle alone) → threads → pattern → tighten; II bridge → cross (warp/weft 8va) → knot → shuttle → weave → ease; III bridge → unfold → river (chime cascades) → breath → home → galaxy (widest) → cut + bell.
A motif 「穿梭」 degrees 1 4 3 5 4 = E♭4 B♭4 G4 C5 B♭4 (flute; zig-zag of the shuttle).
C [audio 6d] III turns: unfold / river / galaxy start on vi (`6 4 1 5 …`, `4 1 5 6 …`) with new wide-leaping lines `mE` `mF` (was a replay of II's mA–mD over II's chords). Beats unchanged.
A instruments: warp = zither climbing chord tones on even sixteenths (base), weft = muted zither falling on odd sixteenths (lead, panned opposite), blocks b/p 3+3+2 shuttle, flute + flute 8va, bowed counter, chimes, bell. Bands: I mid · II high · III high + low.
### huxian 狐灯茶话 — 狐仙
A B 羽 (B D E F♯ A) · chords B aeolian · 4/4 swung sixteenths · 100 / 116 / 132 · form: I door → tea → gossip → rush → false ending (stop on VI); II bridge → lanterns (two echoes) → whirl → false (iv) → aside → again → false (VI); III bridge → three (three voices) → true → breath → home → finale → false (VI) → cadence (v sus4 → i, bell).
A motif 「狐步」 degrees 5 4 5 2' 1' = A4 F♯4 A4 D5 B4 (plucked, swung); every call is echoed one bar late with one note bent (`~`), a fourth/third away on the second echo.
A instruments: zither lead (teahouse pluck), echo zither 8va (shine), echo flute (lead), muted-zither oom-pah, sub, blocks + hand drum, chimes, bell, bowed counter. Bands: I mid · II mid + high · III low + high.

## duel pieces and cues, round 6b [composeB]
C shape: the four duel pieces pass composeA's group `duel piece <id>` (`DUELS_A.push` in `tests/music.test.cjs`). Loudness −16.8 ± 0.1 LUFS, true peak ≤ −1.4 dBFS.
C at resonance 0 only `base` sounds (audio STEM_LEVEL): each keeper's identity is in `base` — jingwei ostinato (`osti`) + sea · qingnu glass motif (`glass`) · houyi nine-stroke motif (`sun`, kit in base) + horn (`horn`) · change her voice (`flute`). Other stems add drums (res 1), lead (2), bells (3), shine (4).
C world tune quote: `home` pattern (1 – 2 3 | 5 – – – | 3 – 2 1 | 2 – – –) on the `bell` track, once, in a 4-bar calm of III (jingwei `alone`, qingnu `clearing`, houyi `still`, change `farewell`).
### jingwei 衔石 — 精卫
A C 羽 (C E♭ F G B♭) · chords C aeolian · 4/4 · 88 / 108 / 126 · form: I sea (sea alone) → twig (ostinato in 8ths) → heart (frame drum, flute theme) → gather (her call); II bridge → waves (ostinato 16ths 8va, bowed rising lines) → storm → trough (sea alone) → again; III bridge → climb → alone (sea + the world tune on a bell) → last (12 bars, the peak) → shore (ostinato slows, bell).
A motif 「衔石」 degrees 4 5 1' 5 2' = G4 B♭4 C5 B♭4 E♭5 (zither ostinato; it gains notes: `osti2` `osti3` climb to G5). Her call 2'~ 1' = E♭5 (slide) C5.
C [audio 6d] I: `ostiE` / `ostiE2` accent the written beat (`>` on, `_` off the eighths) and `heart` is a quarter pulse — I analysed at 176 BPM (2×), now 88. Beats unchanged.
A instruments: sea (new: swelling stereo noise + sine body, 2-bar waves `att` 2.2 `rel` 2.6), sub, pad, zither ostinato (base), flute + flute 8va, frame drum / hand drum / shaker, bowed rising lines, chimes, bell. Bands: I mid · II high · III mixed (low + mid up).
### qingnu 霜不落 — 青女
A B 羽 (B D E F♯ A) · chords B aeolian, sus2 / sus4 colours · 4/4 · 76 / 96 / 112 · form: I air (motif alone) → frost (snow grains, 梆子 ice clicks, long flute tones) → crystal (glass arpeggios) → held (one cluster); II bridge → drift (zither patter) → gale (low drum = falling ice, the song) → silence (glass alone, 4 bars) → hail; III bridge → whiteout → clearing (world tune on a bell under hanging glass) → brightest (song 8va: the cold bright peak) → still air (bell; glass rings out).
A motif 「凝霜」 degrees 4 1 3 2 = F♯5 B4 E5 D5 (glass, each note left to ring ≥ 1 bar). Song `theme` ends on 4 (F♯), never on the tonic.
A instruments: glass (new: near-harmonic struck bell, long), pad, sub, muted zither arps, zither patter, flute + flute 8va, bowed, chimes (snow), bell, 梆子 / low drum / shaker. Bands: I high (sparse) · II high + mid · III high.
### houyi 九日 — 后羿
A F 羽 (F A♭ B♭ C E♭) · chords F aeolian · 4/4 · 120 / 138 / 156 · form: I draw (9 strokes, the call alone) → aim (march, bowstring pulse, calls and answers) → loose (horn theme) → breath; II bridge (7) → suns (arrows: high zither runs; ends on 6) → glare → eclipse (5, in the dark) → volley; III bridge (4) → barrage (ends on 3) → still (world tune on a bell) → stand (12 bars, ends on 2) → one sun (call slowed, 1 stroke, bell).
A motif 「九日」: war-drum figure of 9 strokes (W/X, positions 0 2 4 6 7 9 11 13 14 of 16), one stroke fewer at each of its 9 returns (`sun9` … `sun1`). Horn call degrees 1 3 4 1' = F3 B♭3 C4 F4.
A instruments: horn (new: two detuned saws, lowpass opening with the envelope, scoop, late vibrato) in base + 8va in shine, war drums (kit `w` F1 / `x` F2 = framedrum), hand drum + shaker, sub 8ths, muted-zither bowstring, zither arrows, bowed, chimes, bell. Bands: I low + mid · II high · III low.
### change 圆缺 — 嫦娥 (finale on 广寒)
A A 羽 (A C D E G; the key of home-night) · chords A aeolian → C (waxing) → F / G / C (full) → Dm / Am (waning) · 4/4 · 72 / 84 / 96 · form: I 朔 dark (glints, the bell motif asked) → duet (sung bar / open bar) → glow; II 上弦 bridge → waxing (zither answers in the open bars) → brighter → half moon; III 既望 rise → full (10 bars: the theme whole in octaves, frame + low drums, the one loud place) → wane (open bars return) → farewell (world tune on a bell, then the bell motif answered 5 3 2 1 → 1) → one (bell).
A motif = the world theme (home-night `theme` 1 – 2 3 | 5 – – – …) slowed and widened: duet phrases `1 – 2 3 | (open) | 5 – – 3' | (open) | 3 – 2 1 | (open) | 2 – – – | (open)` = A4 – C5 D5 | … | G5 – – D6 …; the game's bell motif 1 2 3 5 = A C D G (glass, one note per open bar), answered at last 5 3 2 1 = G4 D4 C4 A3 (bell).
A instruments: flute (her voice, base) + flute 8va, glass (open bars, lead), zither answers, muted-zither arps, pad, sub, bowed low counter (A2), chimes, bell, frame / low / hand drum. Bands: I high (new moon = light) · II high + mid · III low (full moon = heavy).
### cues (kind 'cue')
A `WB.music.cues()` → `[{id, title, kind:'cue', dur}]`; `list()` leaves cues out (the song select never offers them); `chart(cue)` → null; play with `open(id)` like any piece. Loudness −19 LUFS (between ambient −22.6 and duel −16.8). Test group `cue <id> [composeB]`.
A magpie 鹊桥 — A 羽, 96 BPM, 4 bars + 3.5 s ring: shaker / 梆子 wing flutters and a chime run rising, then one flute arch (5, 1 2 3 5 1' 2' 1' = G4 A4 C5 D5 G5 A5 C6 A5) over F → G → Am → C, bell. For the bridge of birds (DESIGN §4.10 鹊桥).
A moonstair 月阶 — A 羽, 108 BPM, 4 bars + 4 s ring: the bell motif 1 2 3 5 six times, each a step higher (24 chime strikes = the 24 bells), glass echoes, then one held C chord, flute + glass A6, low bell. For the moon stair opening (DESIGN §4.10 月阶).
F synth additions [composeB]: `horn` · `sea` · `glass` (MODAL entry) in `MAKERS` / `LEVEL` (horn 0.21, sea 0.45, glass 0.2) / `INSTRUMENTS`; score: kit `w` = framedrum F1 (29), `x` = framedrum F2 (41); bands horn → 1, sea → 0, glass → 2. Older pieces render bit-identically (voices above untouched).

## voices: the world's tune grows (round 8r) [score] §voices
F every keeper won over leaves one quiet line in home-day / home-night: 8 bars in her own instrument, made of the first turn of her own motif, in penta degrees (moves with mode and region), placed in the bars where the tune holds its breath; each sounds in two of the five sections, so ≤ 4 keepers share a section and ≤ 2–3 sound together.
A `M.VOICES` = the ten ids (bit i of the mask) · `M.VOICE[id]` {inst, base [night, day], pan, vel, gain, pats, play {section: 8 letters}} · `M.colour(id, region, mask)` → `home-day@<region>+<hex>` (chart grid unchanged, stem `shine`, old masks forgotten; 广寒 takes none).
A `WB.audio.homeVoices(set of keeper ids)` = `WB.audio.voices(set)` (without an argument `voices()` stays the count of small sounds alive) · `WB.audio.voicesOf(sim)` reads s.won, called every frame by `A.wind`. A new line joins when the tune is next chosen (after the duel, at a region's edge): same clock, bar line, two bars of cross-fade.
| keeper | instrument | sections (1 theme · 2 answer · 3 bells · 4 drift · 5 return) | what it is |
| --- | --- | --- | --- |
| 弦月 | flute | 4, 5 | the wave of her night watch |
| 风伯 | low zither | 1, 2 | a gust up the strings |
| 山鬼 | voice | 2, 5 | humming in the fog |
| 题叶人 | zither | 1, 3 | leaves coming down |
| 青女 | glass | 3, 4 | one flake a beat |
| 后羿 | horn | 2, 5 | a long way off |
| 嫦娥 | bowed | 1, 4 | up to the moon and back |
| 织女 | high zither, damped | 3, 5 | the shuttle |
| 狐仙 | zither, damped | 2, 4 | always off the beat |
| 精卫 | short flute | 3, 4 | a small bird, busy |
V `tools/listen.mjs` renderPiece/analyse, 12-22 (LUFS · true peak): home-night −20.0 · −7.9; +5 voices −20.1; all ten −20.2 · −6.9 | home-day −20.1 · −5.2; +5 −20.1; all ten −20.2 · −6.3. Each line alone 7.9–10.2 dB under the tune (night, solo renders).

## score language (`WB.score.compile(piece)`)
A piece `{id, title, kind, keeper?, loop?, gain dB, tail s, key:{tonic, mode:'gong'|'shang'|'jue'|'zhi'|'yu'}, humanise:{ms, vel}, swing, reverb:{t60, damp}, mix:{stem:{rev, width}}, tracks, pats, movements}`.
A track `{inst, stem, scale:'penta'|'hepta'|'chord'|'kit', base (midi of degree 1; chord: lowest note of the voicing window), vel, pan, gate, poly, damp, ring, att, rel, gain, hum}`.
A movement `{name, bpm, meter 4, swing?, sections:[{name, bars, level 0..1, kind, chords, play:{track: ref|[refs]}, last?:{track: ref}, bpm? (ramp to)}]}`. Tempo may change per movement and ramp per section.
A chords: one token per bar, `a/b` splits a bar: degree 1–7 of the heptatonic parent + `s` sus2 · `q` sus4 · `7` · `5`.
A pattern `'N: tokens'` (N steps per 4/4 bar, default 16): `.` rest · `-` tie · `>`/`_` accent/soft · `+` stacks · degree with `'`/`,` octaves, `#`/`b` (listed as exceptions by the scale test), `~` slide up, `*` grace note · chord tracks: `1 2 3 4` chord tones, `c` whole chord close-voiced · kit: `k` low drum · `h`/`t` hand drum · `g` ghost · `b`/`p` 梆子 · `s` shaker, UPPER = accent.
A ref `'name@2^~*0.8'`: scale-step transpose · octave up (`v` down) · seeded variation (neighbour tones, passing notes, graces) · velocity; `null` = a bar of rest. A list cycles to fill the section; `last` replaces the tail.

## WB.synth
A `stream(compiled, sr)` · `renderAll(compiled, sr, {block, stems})` → `{L[5], R[5], mixL, mixR, frames}` · `loudness(L, R, sr)` → LUFS (BS.1770 gating) · `mtof` · `STEMS` · `INSTRUMENTS` · `LEVEL` · `CEIL`.
F instruments: `zither` (Karplus–Strong: pick position, brightness by velocity, body resonator, slide, optional damping) · `flute` (sine core + harmonics by velocity, breath through a resonator, chiff, vibrato from 0.28 s) · `chime` (free-bar partials 1 : 2.76 : 5.40 : 8.93, beating fundamental — the wind bell) · `bell` (hum/prime/tierce/quint/nominal) · `bowed` (polyBLEP saw, lowpass, formant, vibrato) · `pad` · `sub` · `handdrum` · `lowdrum` · `block` (梆子) · `shaker` · [composeA] `reed` (narrow pulse + octave, reed formant, breath; `att` swells, `rel` cuts) · `voice` (saw through three vowel formants, 'u' low → 'o' high, late vibrato) · `framedrum` (4 membrane modes, pitch fall, skin slap; kit letter `f`).
F bus per stem: 8-line FDN reverb (Householder, damped lines, pre-delay) → stereo width; master: linked compressor (thr 0.32, 2.2:1, control rate 16 frames) + peak limiter.
F note → chart band: sub, low drum → 0 · hand drum, block, pad, bowed, zither < C5 → 1 · shaker, chime, bell, zither ≥ C5, flute notes < 0.25 s → 2 (longer flute → 1). Notes with velocity < 0.2 make no event; same-band notes within 30 ms merge. [composeA] framedrum → 0 · reed, voice → 1.

## cost (Node, M5, 48 kHz, all stems; machine shared, see report)
C quiet machine: xianyue 0.014 × RT, 4096-frame block p95 1.9 ms (max 4.9); practice-150 (densest) 0.018 × RT, p95 2.4 ms. Under load (load avg 15–35): up to 0.04 × RT CPU, p95 5–5.6 ms CPU. `node tests/music.test.cjs --perf-only` prints the table; `--tune` prints gain corrections.

## hard set [play 7b] (`node tools/hardset.mjs`; pieces synthesised with their truth in `tests/pieces.cjs`)
A `tools/hardset.mjs` → one row per piece: F (±70 ms, octave-aware: ½ / ×2 shown), metre true/found, downbeats, conf, free, seconds, the longest slice (`step(7)`), reason. Flags `--rates` (one piece at 22.05 / 44.1 / 48 / 96 kHz), `--long` (12 and 13 min), `--mem`, `--json f`, `--only a,b`, `--level` (the level table: beat.md §round 7b), `--level --keepers`.
A targets: metric F ≥ 0.92 with the right metre (½/×2 tempo accepted) · tempo change F ≥ 0.85 · free → `free`, conf ≤ 0.4 · conf < 0.5 wherever F < 0.7 · silence / noise / bad length → a chart or a reason (`job.reason` short | long | silent), never an exception · four rates within 10 ms.
F analyser v2 (`WB.analyse.VERSION` 2, `chart.av`): channels summed per channel with DC removed (L = −R reads one channel); peak < 1e-3 → reason `silent`, a zero-energy chart; conf × clamp((onset std − 0.005)/0.01) (pads are free); a back-beat test (mid band on alternate half beats) shifts the grid half a beat; downbeat score weighs kick (low − mid) · accents · chord change · bass change; a bar-phase slip is mended only at pass seams and held beats. A 20–45 s piece (`opts.repeat`, used by the library) is heard three times: `chart.pass = {len, n: 3}`, one movement per pass, seams on downbeats. 12 min (`MAX_SECONDS` 720) is heard; more → reason `long`, `chart.full` = the real length, the first 12 min kept. Movements ≥ 12 s: otherwise thirds on bar lines. `sPost` is sliced (8 sub-stages, the clock read after each unit).
D what a 20–45 s piece is: three passes of the same music, one movement each (a duel needs three movements and a welcome of 24 s). What a 12-minute piece is: its sections, grouped into three movements on section bounds (each ≥ 12 s); past 12 min the rest is not played.
V before (round 7b, analyser v2; its own before, v1, is in the history of this file):
| piece | class | bpm true→found | F ±70 ms | metre t/f | downbeat | conf | free | slice ms | reason | target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| steady-60 | metric | 60→60.0 | 1.00 | 4/4 | 100% | 1.00 | · | 9.3 |  | ✓ |
| steady-96 | metric | 96→96.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.9 |  | ✓ |
| steady-128 | metric | 128→128.0 | 1.00 | 4/4 | 100% | 1.00 | · | 12.2 |  | ✓ |
| steady-174 | metric | 174→174.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.9 |  | ✓ |
| waltz-140 | metric | 140→140.0 | 1.00 | 3/3 | 100% | 1.00 | · | 10.0 |  | ✓ |
| six8-88 | metric | 88→88.0 | 0.99 | 2/4 | 100% | 1.00 | · | 9.4 |  | ✓ |
| swing-120 | metric | 120→120.0 | 1.00 | 4/4 | 100% | 1.00 | · | 9.8 |  | ✓ |
| synco-110 | metric | 110→110.0 | 1.00 | 4/4 | 100% | 0.93 | · | 7.2 |  | ✓ |
| trap-140 | metric | 140→70.0 oct | 0.66 (½ 0.99) | 4/4 | 100% | 1.00 | · | 7.3 |  | ✓ |
| step-100-130 | change | 100→129.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.2 |  | ✓ |
| accel-90-126 | change | 90→108.3 | 1.00 | 4/4 | 100% | 1.00 | · | 7.4 |  | ✓ |
| rit-fermata | change | 100→100.0 | 0.93 | 4/4 | 41% b4:18 off:4 | 1.00 | · | 7.6 |  | ✗ mv off bar |
| rubato-flute | free | 76→71.5 | 0.81 | 4/4 | – | 0.32 | free | 9.2 |  | ✓ |
| pad-swells | free | –→87.6 | – | 4/4 | – | 0.00 | free | 7.6 |  | ✓ |
| voice-drone | free | 54→111.1 oct | 0.32 (×2 0.51) | 4/4 | – | 0.26 | free | 8.2 |  | ✓ |
| gap-8s | metric | 112→112.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.8 |  | ✓ |
| fades | metric | 104→104.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.5 |  | ✓ |
| quiet-40db | metric | 118→118.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.1 |  | ✓ |
| clipped | metric | 136→136.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.3 |  | ✓ |
| l-minus-r | metric | 122→122.0 | 1.00 | 4/4 | 97% | 1.00 | · | 7.1 |  | ✓ |
| hum-dc | metric | 92→92.0 | 1.00 | 4/4 | 100% | 1.00 | · | 9.1 |  | ✓ |
| noise | free | –→64.3 | – | 4/4 | – | 0.00 | free | 8.9 |  | ✓ |
| sweep | free | –→107.7 | – | 4/4 | – | 0.00 | free | 9.7 |  | ✓ |
| silence | reason | –→72.0 | – | –/4 | – | 0.00 | free | 7.0 | silent | ✓ |
| len-20s | metric | 120→120.0 | 0.96 | 4/4 | 93% | 1.00 | · | 7.2 |  | ✓ |
| len-15s | reason | 120→120.0 | 0.98 | 4/4 | 100% | 1.00 | · | 7.1 | short | ✓ |
V after (round 8, v3; slices are wall time on a machine at load 60–130: read them only against the quiet run below):
| piece | class | bpm true→found | F ±70 ms | metre t/f | downbeat | conf | free | slice ms | reason | target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| steady-60 | metric | 60→60.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.9 |  | ✓ |
| steady-96 | metric | 96→96.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.2 |  | ✓ |
| steady-128 | metric | 128→128.0 | 1.00 | 4/4 | 100% | 1.00 | · | 15.2 |  | ✓ |
| steady-174 | metric | 174→174.0 | 1.00 | 4/4 | 100% | 1.00 | · | 16.5 |  | ✓ |
| waltz-140 | metric | 140→140.0 | 1.00 | 3/3 | 100% | 1.00 | · | 8.6 |  | ✓ |
| six8-88 | metric | 88→88.0 | 0.99 | 2/4 | 100% | 1.00 | · | 7.7 |  | ✓ |
| swing-120 | metric | 120→120.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.0 |  | ✓ |
| synco-110 | metric | 110→110.0 | 1.00 | 4/4 | 100% | 0.93 | · | 13.5 |  | ✓ |
| trap-140 | metric | 140→70.0 oct | 0.66 (½ 0.99) | 4/4 | 100% | 1.00 | · | 7.7 |  | ✓ |
| step-100-130 | change | 100→129.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.0 |  | ✓ |
| accel-90-126 | change | 90→108.3 | 1.00 | 4/4 | 100% | 1.00 | · | 7.1 |  | ✓ |
| rit-fermata | change | 100→100.0 | 0.94 | 4/4 | 92% | 1.00 | · | 7.0 |  | ✓ |
| rubato-flute | free | 76→71.5 | 0.81 | 4/4 | – | 0.32 | free | 16.1 |  | ✓ |
| pad-swells | free | –→89.1 | – | 4/4 | – | 0.00 | free | 7.8 |  | ✓ |
| voice-drone | free | 54→57.0 | 0.61 | 4/4 | – | 0.26 | free | 7.0 |  | ✓ |
| gap-8s | metric | 112→112.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.9 |  | ✓ |
| fades | metric | 104→104.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.0 |  | ✓ |
| quiet-40db | metric | 118→118.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.0 |  | ✓ |
| clipped | metric | 136→136.0 | 1.00 | 4/4 | 100% | 1.00 | · | 7.0 |  | ✓ |
| l-minus-r | metric | 122→122.0 | 1.00 | 4/4 | 97% | 1.00 | · | 7.0 |  | ✓ |
| hum-dc | metric | 92→92.0 | 1.00 | 4/4 | 100% | 1.00 | · | 9.6 |  | ✓ |
| noise | free | –→64.8 | – | 4/4 | – | 0.00 | free | 7.0 |  | ✓ |
| sweep | free | –→53.3 | – | 4/4 | – | 0.00 | free | 7.4 |  | ✓ |
| silence | reason | –→72.0 | – | –/4 | – | 0.00 | free | 6.9 | silent | ✓ |
| len-20s | metric | 120→120.0 | 0.96 | 4/4 | 93% | 1.00 | · | 8.3 |  | ✓ |
| len-15s | reason | 120→120.0 | 0.98 | 4/4 | 100% | 1.00 | · | 7.0 | short | ✓ |
V rates (steady-128): 22.05 / 48 / 96 kHz beats within 1.1 / 0.9 / 1.2 ms of 44.1 kHz (before 1.3 / 1.4 / 1.3). Long: 12 min 2.48 s of work (0.21 s per audio minute), slice ≤ 13.8 ms; 13 min → `long`, 2.49 s.
X rit-fermata: downbeat 41 % (was 50 %), movements off the bar: the fermata's held beat shifts the bar phase and the slip mend does not find it. Keys are often the relative major/minor (`rel`). trap-140 is found at 70 BPM (half time, F ½ 0.99, accepted).

## level follows the music [play 7b] (`node tools/hardset.mjs --level`; 弦月's voices; bots: rhythm, dodge, idle, and a still dodger for the counts)
A columns: corr (fight density vs music energy per bar, after the 24 s welcome; "flat" = the music's energy hardly moves, not judged) · quiet in breaks (≤ 15 % of the peak's density) · breathes (never empty) · `lull` events · peak (beats from the first peak's downbeat to the nearest arrival, announced) · dense/loud (energy of the densest 8 bars ÷ the loudest 8, ≥ 0.9) · on heard (arrivals within ±40 ms of a true beat or onset, free ±60 ms; ≥ 85 % / 75 %) · gap (longest wait with nothing arriving after the welcome, movement seams excepted, ≤ 0.6 s) · born/s and alive maxima · tele (shortest telegraph, ≥ 0.6 s) · rhythm/dodge dps · idle end · unseen (hits by a bullet seen < 0.45 s).
V before (round 7b: 12 / 24):
| piece | bpm | corr ≥ .6 | quiet ≤ .15 · breathes · lull | peak ± beats | dense/loud energy ≥ .9 | on heard | gap s ≤ .6 | born/s max · alive max | tele s ≥ .6 | rhythm/dodge dps | idle | unseen | target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| steady-60 | 60 | 0.85 | 0.08 · yes · 1 | – | 0.99 | 90% | 0.50 | 44 · 113 | 4.98 | 37.2/24.7 | fell | 0 | ✓ |
| steady-96 | 96 | 0.85 | 0.09 · yes · 1 | 0.0 | 0.99 | 87% | 0.63 | 70 · 141 | 2.49 | 35.5/23.3 | fell | 0 | ✗ d:gap |
| steady-128 | 128 | 0.88 | 0.10 · yes · 1 | 0.0 | 0.97 | 93% | 0.47 | 74 · 126 | 1.86 | 36.9/21.1 | fell | 0 | ✓ |
| steady-174 | 174 | 0.92 | 0.14 · yes · 1 | 0.0 | 1.00 | 99% | 0.35 | 62 · 89 | 1.37 | 33.1/18.9 | fell | 0 | ✓ |
| waltz-140 | 140 | 0.89 | 0.12 · yes · 1 | – | 0.99 | 69% | 0.43 | 45 · 75 | 2.12 | 34.2/22.6 | fell | 0 | ✗ c:arrive |
| six8-88 | 88 | 0.81 | – · – · 0 | 0.5 | 1.00 | 88% | 0.46 | 68 · 120 | 2.72 | 31.3/20.9 | fell | 0 | ✓ |
| swing-120 | 120 | 0.91 | 0.09 · yes · 1 | 0.0 | 0.97 | 88% | 0.50 | 82 · 159 | 1.98 | 34.1/21.1 | fell | 0 | ✓ |
| synco-110 | 110 | 0.90 | 0.10 · yes · 1 | 0.0 | 0.96 | 95% | 0.55 | 88 · 138 | 2.18 | 34.8/22.9 | fell | 0 | ✓ |
| trap-140 | 70 | 0.70 | – · – · 0 | 0.5 | 1.00 | 96% | 0.85 | 60 · 103 | 3.43 | 30.9/21.5 | fell | 0 | ✗ d:gap |
| step-100-130 | 129 | 0.54 | – · – · 0 | – | 0.98 | 93% | 0.59 | 83 · 137 | 1.84 | 30.6/20.9 | fell | 0 | ✗ a:corr |
| accel-90-126 | 108.3 | 0.56 (flat 0.04) | – · – · 0 | – | 0.89 | 93% | 0.51 | 58 · 115 | 1.91 | 35.1/21.5 | fell | 0 | ✗ b:dense |
| rit-fermata | 100 | 0.61 | – · – · 0 | 0.5 | 0.98 | 92% | 0.79 | 71 · 133 | 2.37 | 35.1/20.7 | fell | 0 | ✗ d:gap |
| rubato-flute | 71.6 free | 0.27 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 57% | 1.53 | 43 · 67 | 3.53 | 30.2/24.4 | fell | 0 | ✗ b:peak c:arrive d:gap |
| pad-swells | 88.2 free | -0.04 | – · – · 0 | – | 1.00 | – | 0.57 | 37 · 50 | – | 36.9/23.7 | fell | 0 | ✗ a:corr |
| voice-drone | 111.1 free | 0.29 (flat 0.08) | – · – · 0 | 0.0 | 1.00 | 14% | 0.61 | 57 · 71 | 2.07 | 37.3/23.6 | fell | 0 | ✗ c:arrive d:gap |
| gap-8s | 112 | 0.66 | 0.10 · yes · 1 | 0.0 | 1.00 | 93% | 0.54 | 78 · 145 | 2.14 | 38.0/22.3 | fell | 0 | ✓ |
| fades | 104 | 0.79 | 0.07 · yes · 1 | 0.0 | 0.92 | 94% | 0.58 | 66 · 127 | 2.29 | 36.0/23.3 | fell | 0 | ✓ |
| quiet-40db | 118 | 0.87 | 0.09 · yes · 1 | 0.0 | 0.95 | 92% | 0.51 | 81 · 140 | 2.02 | 36.0/22.7 | fell | 0 | ✓ |
| clipped | 136 | 0.89 | 0.09 · yes · 1 | 0.0 | 0.99 | 89% | 0.44 | 88 · 155 | 1.75 | 35.6/20.6 | fell | 0 | ✓ |
| l-minus-r | 122 | 0.93 | 0.13 · yes · 1 | 0.0 | 0.97 | 92% | 0.49 | 92 · 134 | 1.95 | 34.7/22.6 | fell | 0 | ✓ |
| hum-dc | 92 | 0.31 (flat 0.00) | – · – · 0 | 0.0 | 1.00 | 80% | 0.65 | 71 · 129 | 2.59 | 32.4/23.6 | fell | 0 | ✗ c:arrive d:gap |
| noise | 64.3 free | -0.05 (flat 0.00) | – · – · 0 | 0.0 | 1.00 | – | 1.19 | 74 · 118 | 3.15 | 30.2/19.5 | fell | 0 | ✗ d:gap |
| sweep | 107.7 free | 0.42 | – · – · 0 | 0.5 | 1.00 | – | 1.07 | 47 · 91 | 2.17 | 39.9/25.4 | fell | 0 | ✗ a:corr d:gap |
| len-20s | 120 | 0.84 | – · – · 0 | 0.0 | 1.00 | 90% | 0.50 | 79 · 131 | 1.99 | 34.3/22.0 | fell | 0 | ✓ |
V after (round 8: 15 / 24):
| piece | bpm | corr ≥ .6 | quiet ≤ .15 · breathes · lull | peak ± beats | dense/loud energy ≥ .9 | on heard | gap s ≤ .6 | born/s max · alive max | tele s ≥ .6 | rhythm/dodge dps | idle | unseen | target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| steady-60 | 60 | 0.86 | 0.08 · yes · 1 | – | 0.99 | 99% | 0.50 | 44 · 109 | 4.98 | 34.7/22.9 | fell | 0 | ✓ |
| steady-96 | 96 | 0.85 | 0.09 · yes · 1 | 0.0 | 0.99 | 98% | 0.32 | 71 · 140 | 2.49 | 38.9/25.2 | fell | 0 | ✓ |
| steady-128 | 128 | 0.88 | 0.10 · yes · 1 | 0.0 | 0.97 | 99% | 0.47 | 73 · 126 | 1.86 | 36.6/21.5 | fell | 0 | ✓ |
| steady-174 | 174 | 0.92 | 0.14 · yes · 1 | 0.0 | 1.00 | 99% | 0.35 | 63 · 90 | 1.37 | 33.1/17.8 | fell | 0 | ✓ |
| waltz-140 | 140 | 0.89 | 0.12 · yes · 1 | – | 0.99 | 98% | 0.43 | 46 · 75 | 2.12 | 35.4/23.1 | fell | 0 | ✓ |
| six8-88 | 88 | 0.74 | – · – · 0 | 0.5 | 1.00 | 92% | 0.46 | 66 · 116 | 2.72 | 34.0/20.6 | fell | 0 | ✓ |
| swing-120 | 120 | 0.90 | 0.08 · yes · 1 | 0.0 | 0.97 | 99% | 0.50 | 82 · 159 | 1.98 | 33.5/20.8 | fell | 0 | ✓ |
| synco-110 | 110 | 0.90 | 0.10 · yes · 1 | 0.0 | 0.96 | 95% | 0.55 | 88 · 140 | 2.18 | 35.0/21.8 | fell | 0 | ✓ |
| trap-140 | 70 | 0.66 | – · – · 0 | 0.5 | 1.00 | 98% | 0.54 | 55 · 89 | 3.43 | 33.8/21.7 | fell | 0 | ✓ |
| step-100-130 | 129 | 0.52 | – · – · 0 | – | 1.00 | 98% | 0.60 | 84 · 134 | 1.84 | 32.0/21.3 | fell | 0 | ✗ a:corr |
| accel-90-126 | 108.3 | 0.49 (flat 0.04) | – · – · 0 | – | 0.89 | 99% | 0.60 | 59 · 111 | 1.91 | 35.5/21.8 | fell | 0 | ✗ b:dense |
| rit-fermata | 100 | 0.42 | – · – · 0 | 0.0 | 0.99 | 95% | 0.84 | 72 · 123 | 2.37 | 33.5/20.3 | fell | 0 | ✗ a:corr d:gap |
| rubato-flute | 71.6 free | 0.30 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 82% | 0.99 | 45 · 71 | 3.53 | 35.4/26.3 | fell | 0 | ✗ b:peak d:gap |
| pad-swells | 88.2 free | 0.11 | – · – · 0 | – | 1.00 | – | 0.94 | 33 · 42 | – | 38.7/26.1 | fell | 0 | ✗ a:corr d:gap |
| voice-drone | 56.2 free | 0.09 (flat 0.06) | – · – · 0 | – | 1.00 | 34% | 1.00 | 40 · 64 | – | 35.7/25.1 | fell | 0 | ✗ c:arrive d:gap |
| gap-8s | 112 | 0.66 | 0.10 · yes · 1 | 0.0 | 1.00 | 99% | 0.54 | 78 · 145 | 2.14 | 38.3/23.2 | fell | 0 | ✓ |
| fades | 104 | 0.79 | 0.07 · yes · 1 | 0.0 | 0.92 | 99% | 0.58 | 69 · 136 | 2.29 | 35.7/23.8 | fell | 0 | ✓ |
| quiet-40db | 118 | 0.87 | 0.09 · yes · 1 | 0.0 | 0.95 | 99% | 0.51 | 80 · 140 | 2.02 | 38.2/23.5 | fell | 0 | ✓ |
| clipped | 136 | 0.88 | 0.09 · yes · 1 | 0.0 | 0.99 | 95% | 0.44 | 84 · 151 | 1.75 | 37.1/21.2 | fell | 0 | ✓ |
| l-minus-r | 122 | 0.93 | 0.13 · yes · 1 | 0.0 | 0.97 | 99% | 0.49 | 92 · 134 | 1.95 | 37.9/22.9 | fell | 0 | ✓ |
| hum-dc | 92 | 0.32 (flat 0.00) | – · – · 0 | 0.0 | 1.00 | 82% | 0.48 | 68 · 131 | 2.59 | 37.2/22.5 | fell | 0 | ✗ c:arrive |
| noise | 64.3 free | -0.05 (flat 0.00) | – · – · 0 | 0.0 | 1.00 | – | 0.99 | 71 · 118 | 3.20 | 25.0/20.2 | fell | 0 | ✗ d:gap |
| sweep | 53.8 free | 0.72 | – · – · 0 | 0.0 | 0.99 | – | 1.07 | 33 · 66 | 3.85 | 35.8/24.2 | fell | 0 | ✗ d:gap |
| len-20s | 120 | 0.84 | – · – · 0 | 0.0 | 1.00 | 95% | 0.50 | 79 · 130 | 1.99 | 34.8/22.2 | fell | 0 | ✓ |
V keepers (4 pieces × 10 keepers; round 7b 17 / 40, round 8 13 / 40):
| piece | keeper | bpm | corr ≥ .6 | quiet ≤ .15 · breathes · lull | peak ± beats | dense/loud energy ≥ .9 | on heard | gap s ≤ .6 | born/s max · alive max | tele s ≥ .6 | rhythm/dodge dps | idle | unseen | target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| steady-60 | xianyue | 60 | 0.86 | 0.08 · yes · 1 | – | 0.99 | 99% | 0.50 | 44 · 109 | 4.98 | 34.7/22.9 | fell | 0 | ✓ |
| steady-60 | fengbo | 60 | 0.83 | 0.09 · yes · 1 | – | 0.99 | 99% | 0.50 | 43 · 105 | 4.98 | 26.8/18.2 | fell | 0 | ✓ |
| steady-60 | shangui | 60 | 0.87 | 0.08 · yes · 1 | – | 0.97 | 99% | 1.00 | 54 · 93 | 4.98 | 34.4/14.0 | fell | 0 | ✗ d:gap |
| steady-60 | tiye | 60 | 0.76 | 0.11 · yes · 1 | – | 0.99 | 99% | 0.50 | 52 · 128 | 4.98 | 5.5/5.5 | fell | 0 | ✗ beat no matter |
| steady-60 | qingnu | 60 | 0.82 | 0.08 · yes · 1 | – | 0.99 | 99% | 0.99 | 36 · 90 | 4.98 | 34.2/22.6 | fell | 0 | ✗ d:gap |
| steady-60 | houyi | 60 | 0.80 | 0.12 · yes · 1 | – | 0.97 | 80% | 2.00 | 16 · 54 | 1.48 | 1.4/1.0 | fell | 0 | ✗ c:arrive d:gap |
| steady-60 | change | 60 | 0.80 | 0.08 · yes · 0 | – | 0.99 | 73% | 0.75 | 39 · 94 | 4.98 | 24.6/15.2 | win | 0 | ✗ c:arrive d:gap idle wins |
| steady-60 | zhinu | 60 | 0.86 | 0.09 · yes · 1 | – | 0.99 | 99% | 0.50 | 30 · 73 | 3.99 | 38.3/25.7 | fell | 0 | ✓ |
| steady-60 | huxian | 60 | 0.85 | 0.08 · yes · 1 | – | 0.99 | 100% | 1.00 | 37 · 100 | 4.98 | 13.1/8.5 | fell | 0 | ✗ d:gap |
| steady-60 | jingwei | 60 | 0.90 | 0.10 · yes · 1 | – | 0.99 | 98% | 0.50 | 31 · 70 | 3.99 | 21.2/9.6 | fell | 0 | ✓ |
| steady-174 | xianyue | 174 | 0.92 | 0.14 · yes · 1 | 0.0 | 1.00 | 99% | 0.35 | 63 · 90 | 1.37 | 33.1/17.8 | fell | 0 | ✓ |
| steady-174 | fengbo | 174 | 0.90 | 0.18 · yes · 1 | 0.0 | 0.98 | 99% | 0.35 | 59 · 84 | 1.37 | 24.3/14.7 | fell | 0 | ✗ a:quiet |
| steady-174 | shangui | 174 | 0.91 | 0.14 · yes · 1 | 0.0 | 1.00 | 99% | 0.35 | 58 · 80 | 1.37 | 30.6/11.0 | fell | 0 | ✓ |
| steady-174 | tiye | 174 | 0.90 | 0.16 · yes · 1 | 0.0 | 1.00 | 98% | 0.35 | 61 · 95 | 1.37 | 5.6/5.6 | fell | 0 | ✗ a:quiet beat no matter |
| steady-174 | qingnu | 174 | 0.88 | 0.09 · yes · 1 | 0.0 | 0.99 | 99% | 0.35 | 69 · 97 | 1.37 | 25.5/15.7 | fell | 0 | ✓ |
| steady-174 | houyi | 174 | 0.55 | 0.11 · yes · 1 | 0.0 | 1.00 | 77% | 0.69 | 34 · 54 | 1.36 | 1.1/0.7 | fell | 0 | ✗ a:corr c:arrive d:gap |
| steady-174 | change | 174 | 0.85 | 0.10 · yes · 0 | 0.0 | 1.00 | 79% | 0.86 | 74 · 109 | 1.37 | 23.8/8.8 | win | 0 | ✗ c:arrive d:gap idle wins |
| steady-174 | zhinu | 174 | 0.33 | 0.00 · NO · 0 | 0.0 | 0.98 | 100% | 0.35 | 41 · 62 | 1.37 | 36.5/17.4 | fell | 0 | ✗ a:corr a:dead air |
| steady-174 | huxian | 174 | 0.74 | 0.10 · yes · 1 | 0.0 | 0.99 | 98% | 0.69 | 73 · 102 | 1.37 | 15.3/9.3 | fell | 0 | ✗ d:gap |
| steady-174 | jingwei | 174 | 0.91 | 0.12 · yes · 1 | 0.0 | 0.95 | 98% | 1.04 | 63 · 103 | 1.36 | 21.1/7.1 | fell | 0 | ✗ d:gap |
| rubato-flute | xianyue | 71.6 free | 0.28 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 81% | 0.95 | 45 · 71 | 3.53 | 35.4/26.3 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | fengbo | 71.6 free | 0.11 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 82% | 0.95 | 48 · 68 | 3.53 | 27.3/18.6 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | shangui | 71.6 free | 0.19 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 81% | 0.95 | 49 · 62 | 3.53 | 37.2/18.1 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | tiye | 71.6 free | 0.09 (flat 0.06) | – · – · 0 | 2.9 | 0.90 | 82% | 0.95 | 49 · 79 | 3.53 | 5.6/5.6 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | qingnu | 71.6 free | 0.27 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 83% | 0.98 | 34 · 53 | 3.53 | 38.4/26.5 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | houyi | 71.6 free | 0.20 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 91% | 1.10 | 15 · 54 | 1.49 | 1.4/0.9 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | change | 71.6 free | 0.31 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 86% | 1.86 | 27 · 41 | 3.53 | 34.8/24.4 | win | 0 | ✗ b:peak d:gap idle wins |
| rubato-flute | zhinu | 71.6 free | 0.24 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 81% | 0.95 | 33 · 60 | 3.53 | 38.5/27.3 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | huxian | 71.6 free | 0.30 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 87% | 2.44 | 35 · 63 | 3.53 | 16.4/12.7 | fell | 0 | ✗ b:peak d:gap |
| rubato-flute | jingwei | 71.6 free | 0.25 (flat 0.06) | – · – · 0 | 2.9 | 1.00 | 81% | 0.98 | 35 · 60 | 3.53 | 10.9/7.0 | fell | 0 | ✗ b:peak d:gap |
| len-20s | xianyue | 120 | 0.84 | – · – · 0 | 0.0 | 1.00 | 95% | 0.50 | 79 · 130 | 1.99 | 34.8/22.2 | fell | 0 | ✓ |
| len-20s | fengbo | 120 | 0.79 | – · – · 0 | 0.0 | 1.00 | 95% | 0.50 | 82 · 136 | 1.99 | 25.6/16.9 | fell | 0 | ✓ |
| len-20s | shangui | 120 | 0.78 | – · – · 0 | 0.0 | 1.00 | 95% | 0.50 | 68 · 112 | 1.99 | 34.7/12.3 | fell | 0 | ✓ |
| len-20s | tiye | 120 | 0.83 | – · – · 0 | 0.0 | 1.00 | 95% | 0.50 | 74 · 133 | 1.99 | 5.6/5.6 | fell | 0 | ✗ beat no matter |
| len-20s | qingnu | 120 | 0.87 | – · – · 0 | 0.0 | 1.00 | 95% | 0.50 | 82 · 111 | 1.99 | 30.2/18.1 | fell | 0 | ✓ |
| len-20s | houyi | 120 | 0.56 | – · – · 0 | 0.0 | 1.00 | 78% | 1.00 | 28 · 67 | 1.49 | 1.2/0.7 | fell | 0 | ✗ a:corr c:arrive d:gap |
| len-20s | change | 120 | 0.86 | – · – · 0 | 0.0 | 1.00 | 80% | 1.75 | 63 · 126 | 1.99 | 28.3/15.4 | win | 0 | ✗ c:arrive d:gap idle wins |
| len-20s | zhinu | 120 | 0.69 | – · – · 0 | 0.0 | 1.00 | 95% | 0.50 | 76 · 125 | 1.99 | 34.6/21.4 | fell | 0 | ✓ |
| len-20s | huxian | 120 | 0.76 | – · – · 0 | 0.0 | 1.00 | 95% | 1.00 | 81 · 150 | 1.99 | 11.6/7.4 | fell | 0 | ✗ d:gap |
| len-20s | jingwei | 120 | 0.77 | – · – · 0 | 0.0 | 1.00 | 94% | 0.50 | 81 · 132 | 1.99 | 15.4/3.8 | fell | 0 | ✓ |
X still short: gaps on steady-96 0.63, trap-140 0.85, rit-fermata 0.79 (a held beat), the free and noise pieces (1–1.5 s: nothing to hear); corr on step-100-130 (0.5) and sweep/pad (no beat); on heard waltz-140 69 % (eighths between beats a waltz does not play), rubato 57 %, voice-drone 14 % (free charts are not snapped: it cost the rhythm bot its lead on duel.test's free drone, b/a 1.51 → 1.44) (soft attacks: the chart's onsets trail the truth by > 60 ms), hum-dc 80 %; rubato's peak 2.9 beats late. 后羿 at 60 / 174 BPM and 20 s: corr 0.5–0.6, arrivals 77 %, gaps 0.7–2 s (his arrows are lines on the beat, not waves). 嫦娥 (duet) keeps the 7a performer (`pf.follow` false): her notes are the tune. `idle wins` on 嫦娥 is by design (no fail state in the duet). Idle never wins elsewhere; rhythm > dodge everywhere; unseen hits 0 everywhere.
