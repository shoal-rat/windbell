# The trailer, filmed by the game itself

The clock of the page is stopped, every picture is drawn at 3840 × 2160 however long it takes, and the sound comes from the
same voices the game plays with. So the film shows exactly what the game shows, and it can be shot again after any change.
Everything it makes goes to `.tmp/film`, about 6 GB. It needs Chrome, ffmpeg and a Mac (the pictures are packed by the
hardware encoder). Nothing is heard while it works.

```bash
node tools/film/songs.cjs      # the five songs as sound files (10 s)
node tools/film/cap.mjs        # the captions, folding open and shut (3 min)
node tools/film/rec.mjs        # all 51 shots; goes on where it stopped (25 min)
node tools/film/mix.mjs        # songs and the sounds of what happens in the shots
node tools/film/cut.mjs --sound .tmp/film/film.wav      # .tmp/film/cut/film.mp4, 194.6 s, 4K, 60 pictures a second
```

A version for the web:

```bash
ffmpeg -i .tmp/film/cut/film.mp4 -vf "scale=1920:1080:flags=lanczos,format=yuv420p" -c:v libx264 -crf 16 -maxrate 40M -bufsize 60M -profile:v high -c:a copy -movflags +faststart trailer-1080p60.mp4
```

| File | What is in it |
| --- | --- |
| `shots.mjs` | The storyboard. Every shot has its place, its hour, her way through the air and the camera |
| `caps.mjs` · `cap.html` | The captions and how they fold |
| `score.mjs` | Where the songs begin and how loud everything is |
| `grid.mjs` | The time line. Every cut lies on a bar of the music |
| `stills.mjs` · `cover.mjs` | The pictures of the two READMEs, and the two covers |
| `film.mjs` · `clock.js` · `inpage.js` · `bots.mjs` | The camera, the stopped clock, and the player who flies the duels |

To change one shot, edit it in `shots.mjs`, look at it with `node tools/film/film.mjs tools/film/shots.mjs --only v3 --still 1,3 --out .tmp/film/look`,
record it with `node tools/film/rec.mjs --only v3 --again v3`, then mix and cut again. Pieces that did not change are kept.
