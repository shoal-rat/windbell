<p align="right"><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

<h1 align="center">Wind Bell Barrier</h1>

<p align="center">A pop-up book you can fly into, and a rhythm game you play with your wings</p>

<p align="center">
  <strong><a href="https://weikezhang.cn/windbell/?lang=en">▶ Play it in your browser</a></strong> · <a href="https://github.com/shoal-rat/windbell/releases/latest">Download one HTML file</a> · <a href="#bring-your-own-song">Bring your own song</a>
</p>

<p align="center">
  <a href="https://weikezhang.cn/windbell/?lang=en"><img src="docs/img/en/title.webp" width="100%" alt="The title page: a traveller with a wind bell on her back, looking out over islands made of paper. Click to play."></a>
</p>

Everything in this world is paper. The ground is dyed sheets pasted in layers, the trees are folded, the people are cut-outs, the animals are origami, and so are the sun and the moon.

Once, twenty-four flower winds went round these islands every year and carried people's words along the way. Then the wind bells fell silent, one after another. No wind, no word. Everyone stayed on their own island and waited. You have a straw hat, a small bell of your own, and the wind under you. Go and carry the words.

## Fly close past a bell, and it rings

<p align="center"><img src="docs/img/en/flight.webp" width="100%" alt="The traveller flies over willows and ponds towards a wind bell that has gone silent. Floating islands stand along the horizon."></p>

Keep flying straight and you are **riding the wind**. Rush past a bell that has gone silent and it rings, and the wind gets through to there again. There are more than two hundred floating islands, twenty-four bells, and eight wind courses to thread in one breath. If you lose track of where you were going, press <kbd>T</kbd>: a red paper thread leaves your wrist and points the way.

## The bullets come on the beat. Send them back on the beat

<p align="center"><img src="docs/img/en/duel.webp" width="100%" alt="A duel with a keeper: the bullets arrive on the beat, and the traveller strikes them back."></p>

Ten keepers each hold a gate and a tune, and each of them changes one rule. The Lord of the Wind makes you fight for the upwind side. The fox is three foxes. Chang'e's bullets wax and wane with the music. The moves are the same ones you fly with:

- **Skim**: ride the wind close past somebody.
- **Loop**: fly a ring until your trail meets itself. The bullets inside turn into petals and fly back.
- **Focus**: slow down and slip through the gaps.
- **Strike**: press on the beat. A ring of sound opens around you, cancels the bullets and returns them as echoes.

Win, and the keeper's fold is yours: lanterns that catch bullets for you, a paper leopard that leaps, a paper double that takes the hit in your place.

## The whole world is a paper instrument

<p align="center">
  <img src="docs/img/en/touch.webp" width="49%" alt="The traveller rests under a red parasol. Origami deer have come close to graze.">
  <img src="docs/img/en/town.webp" width="49%" alt="The lantern town at night. Lamps swing one after another as the traveller flies through.">
</p>

Fly down the lantern street and the lamps you brush swing one after another and play a scale, in the key of whatever tune is on. Strike on the beat and the grass stands up in rings and lies down again. Brush a treetop and its leaves fall behind you. Stand still and a fox comes to sit with you, and the koi gather under the water. Charge at them and they are gone. When you are tired, sit down under a red parasol: the deer come closer to graze, and the little boat you fold and set on the water will still be there the next time you pass.

Nobody tells you any of this. You find out by flying past.

## Bring your own song

Eighteen original tunes to play come with the game, and three more to fly to. Drop an audio file of your own into the window and it listens for the beat, the sections and the loud and quiet parts, lays out a round on the spot, and asks a keeper to play it against you.

<p align="center"><img src="docs/img/en/song.svg" width="100%" alt="How a song becomes a round: decode, find the onsets, lay the grid, tell the sections apart, write the chart, apply the keeper's rule."></p>

There are four charts for every tune, levels from 1 to 15, and a million points for a perfect round. The ranks are the ones Tang critics gave to painters. Afterwards a curve shows where you drifted early and where you dropped the thread. Your music is analysed and kept on your own machine and never uploaded.

## Controls

A mouse is all you need, to fly and to fight. Click once and she keeps flying ahead while your hand only points the way: a nudge turns her a little, a long push swings her round, and while you keep pushing she flies a circle. Rest your hand and she flies straight on. In a duel the left button is the beat; hold the right one to focus, and then she moves as your hand moves. The keyboard works alongside it.

| | Mouse | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- | --- |
| Fly | Left button: ahead, click again to stop | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>; <kbd>W</kbd> twice to keep going | Left stick | Stick, bottom left |
| Turn | Move left, right | Arrow keys | Right stick | Drag the picture |
| Up · down | Push up · down | <kbd>Space</kbd> · <kbd>C</kbd> | A · B | 升 · 降 |
| Strike, fire | Left button, in a duel | <kbd>Z</kbd> or <kbd>L</kbd>, in a duel also <kbd>J</kbd> <kbd>K</kbd> | RT | 射 |
| Focus, and talk to people | Hold the right button | <kbd>Shift</kbd> | LT | 慢 |
| Dash · ring your bell or use a fold | Flick the wheel · press the wheel | <kbd>X</kbd> · <kbd>E</kbd> | X · Y | 闪 · 铃 |
| Change fold · open the book of folds | | <kbd>Q</kbd> · <kbd>K</kbd> | D-pad left, right · up | |
| The red thread to the next stop | | <kbd>T</kbd> | D-pad down | 引 |
| Map · journal · photo | | <kbd>M</kbd> · <kbd>J</kbd> · <kbd>P</kbd> | Back (map) | 图 · 记 · 影 |

The pointer is hidden while you fly; <kbd>Esc</kbd> brings it back and pauses the game. How the mouse steers is a setting: push to steer (the default), turn as far as the hand moves, or hold the left button and drag (the right one is then the beat).

The whole game is in Chinese and English; add `?lang=en` to the address or change it in the settings. You can turn off shaking, flashing, motion blur and spare motion, make the text larger, and measure the delay of your headphones. There are four levels of picture quality, and on a slow machine the game gives way by itself so that the controls stay sharp.

## Under the paper

There is no engine, no library, no image file and no recording in here. It is about 180 hand-written JavaScript files, just under 50,000 lines, and the meshes, textures, shaders, music and sounds are all made on your machine as you play. Pull the network cable and it still runs.

<p align="center"><img src="docs/img/en/frame.svg" width="100%" alt="How one frame is made: folded meshes, paper fibre and creases, shadows and bounced light, sky and water, and the final composite."></p>

- **Paper.** Every face has a front and a back, fibres, pressed creases and a cut edge. From afar it is flat colour; up close you can see the sheet fray. The rules are in [`docs/api/paper.md`](docs/api/paper.md), and every colour lives in [`src/gl/colour.js`](src/gl/colour.js).
- **Light.** Real-time shadows, contact shadows, and a layer of colour thrown back up from the ground. Even the light that falls through the clouds comes down in strips of paper.
- **Beat.** The simulation runs sixty steps a second, locked to the audio clock. The same key presses always give the same round.
- **Folds.** Skills and effects are folded too. No glowing balls, no particle sprites.

## Run it from source

Double-click `index.html`. There is nothing to install and no server to start.

```bash
node tests/run.cjs           # logic: world, flight, bullets, music, saves …
node tests/browser.all.mjs   # walks the interface in a muted, headless Chrome
python3 tools/bundle.py      # packs everything into one HTML file
```

Where to look if you want to change something:

| Folder | What is in it |
| --- | --- |
| `src/world` `src/sim` `src/music` | Islands, flight, bullets, listening to songs and writing charts. Pure logic that also runs in Node |
| `src/gl` `src/render` | The WebGL2 renderer: paper, light, clouds, water, plants, people |
| `src/ui` `src/game` | Interface, flow, saves, and every line of text in both languages |
| `docs/JOURNEY.md` `docs/DESIGN.md` | How the game is meant to play, and the world behind it (in Chinese) |
| `tools/walk.mjs` `tools/monkey.mjs` | A bot that flies the main line from start to end, and a player who presses everything at random to find what breaks |
| `tools/film` | The trailer, filmed by the game itself, one picture at a time |
| `legacy/v0` | The first prototype, kept as it was |

It is tested in Chrome, whose engine Edge shares, and has been checked in WebKit, the engine of Safari: it starts, flies at 60 frames a second and plays a duel there. Nobody has tried Firefox yet.

## Where the people come from

Liezi, the Lady of the Xiang, the goddess of the Luo, the Lord of the Wind, the Spirit of the Hills, the leaf poet, the Weaver, the Cowherd, the fox, Jingwei, the Maid of Frost, Hou Yi, Chang'e, the Jade Hare and Wu Gang come out of old books: *Zhuangzi*, the *Nine Songs*, the *Rhapsody on the Luo*, the *Classic of Mountains and Seas*, *Huainanzi*, *Soushen Ji*, *Youyang Zazu* and the tales of the Tang. Their looks, tunes, bullets and lines were made for this game. Xianyue, who beats the night watch, lives only here.

[MIT licence](LICENSE).
