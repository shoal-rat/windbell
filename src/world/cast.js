/* WB.cast — who lives in this world (docs/DESIGN.md §4.10). Pure data, shared by the world (W.npcs[].who, gate.keeper),
   the character renderer, the HUD and the map. Owner: orchestrator (ask before changing).
   Two originals (traveller, xianyue) and figures from classical legend. Every look is designed afresh from the
   source text and the dress of its period: no character, costume or pose from any existing game, anime or comic.
   Fields: name (zh, shown to the player) · source · role 'player'|'mentor'|'keeper'|'friend'|'finale'|'creature' ·
   region · build {h: height m, heads: head-heights tall, frame: 'slight'|'lean'|'sturdy'} ·
   pal {main, second, accent, hair, skin, glow?} (sRGB hex) · look (design brief for the character renderer). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const SKIN = '#f6d3c0';
const cast = {
  traveller: { name: '旅人', source: '本作原创', role: 'player', region: 'home', build: { h: 1.5, heads: 5.6, frame: 'slight' },
    pal: { main: '#2f3e6b', second: '#d9d2c0', accent: '#7dffe0', hair: '#29243a', skin: SKIN, hat: '#d8c48a' },
    look: 'A young traveller who followed the sound of bells. Indigo wrap jacket over a pale under-collar, wide trousers bound at the calf, cloth shoes. A wide, low straw hat (斗笠) with a thin teal ribbon. A long pale sea-green scarf (#b4e4d6) with teal-striped ends whose two tails trail in the wind. A rust-red sash knotted at the back. Short dark ponytail. On the back: a walking staff with one small glass wind bell tied near the top, a small cloth bundle, and her light: a glass bell lantern hanging at the back of the belt that glows teal and breathes with the beat.' }, // [figures]
  xianyue: { name: '弦月', source: '本作原创', role: 'keeper', region: 'home', build: { h: 1.62, heads: 6.2, frame: 'slight' },
    pal: { main: '#1e2a4a', second: '#e8ecff', accent: '#ffb86b', hair: '#dfe4f5', skin: '#fbe0d4', glow: '#ffb86b' },
    look: 'The night-watch of the moon gate. A long night-blue watch coat with a moon-white lining, collar and hem, sleeves wide enough to hide her hands. Silver-white hair, long, tied low with a dark ribbon. In one hand a short pole with a half-moon paper lantern (warm light, the only warm thing about her); at her sash a wooden clapper (梆子) with a cord. Calm, unhurried, a little amused.' },
  liezi: { name: '列子', source: '《庄子·逍遥游》「御风而行」', role: 'mentor', region: 'home', build: { h: 1.68, heads: 6.4, frame: 'lean' },
    pal: { main: '#e6e0cf', second: '#7f9a8a', accent: '#b9c9b0', hair: '#4a4a55', skin: '#eccdb4' },
    look: 'Warring-States recluse. A loose, wrapped hemp robe (深衣) in undyed white with a grey-green sash, very wide sleeves; hair in a topknot held by a plain wooden pin; barefoot. Sits cross-legged a hand\'s breadth above the pillar top, robe and sleeves always moving in a wind nobody else feels. Thin, relaxed, eyes half closed.' },
  xiang: { name: '湘夫人', source: '《九歌·湘夫人》；斑竹的传说', role: 'mentor', region: 'home', build: { h: 1.64, heads: 6.4, frame: 'slight' },
    pal: { main: '#bfe3d0', second: '#2f6b5e', accent: '#e9e2ff', hair: '#16161f', skin: '#f8ddd0' },
    look: 'A lady of Chu waiting on a jetty. A long narrow wrapped robe with a trailing hem (曲裾) in pale jade, bordered in dark teal with a curling cloud pattern; a long sash with jade pendants. Black hair worn loose down the back with a few small pale orchids (杜若). Holds a short flute cut from spotted bamboo. Looks over the water rather than at you.' },
  luoshen: { name: '洛神', source: '曹植《洛神赋》', role: 'mentor', region: 'home', build: { h: 1.66, heads: 6.6, frame: 'slight' },
    pal: { main: '#f4f0ff', second: '#e8a9c0', accent: '#9fe8ff', hair: '#1a1a26', skin: '#fbe3d8' },
    look: 'The spirit of the Luo river, Wei-Jin dress. A moon-white wide-sleeved robe over a pale rose skirt whose hem ends in long fluttering pointed streamers (杂裾垂髾); several very long, light ribbons that float behind her. Hair in two high loops with a small gold ornament. Walks on the surface of the top pool: each step leaves a ring of ripples, the hem never gets wet. Light on her feet, never quite still.' },
  fengbo: { name: '风伯', source: '风神的传说', role: 'keeper', region: 'pillars', build: { h: 1.6, heads: 5.6, frame: 'sturdy' },
    pal: { main: '#5d6f86', second: '#cdbb8f', accent: '#e9f1ff', hair: '#eef0f5', skin: '#e2b999' },
    look: 'An old man of the wind. Short Han-style jacket with the sleeves rolled, bare forearms, trousers tied at the knee, straw sandals. Wild white hair and beard that stream sideways. On his back a huge patched cloth wind sack (风袋), its mouth tied with rope and leaking streaks of air; in his hand a fan of grey feathers. Broad grin.' },
  shangui: { name: '山鬼', source: '《九歌·山鬼》', role: 'keeper', region: 'ridge', build: { h: 1.6, heads: 6.2, frame: 'slight' },
    pal: { main: '#3f6b4a', second: '#8fbf7a', accent: '#c8553a', hair: '#1c2420', skin: '#f1d6c3' },
    look: 'The mountain spirit: "clad in fig-vine, girdled with dodder". A dress that is mostly leaves — overlapping creeping-fig leaves (薜荔) in dark green with a girdle of pale yellow-green dodder threads (女萝); a wreath of small mountain flowers; long, unbound hair with leaves caught in it; barefoot. She rides a red leopard (赤豹) and half disappears into the fog between sentences.' },
  tiye: { name: '题叶人', source: '唐人「红叶题诗」的故事', role: 'keeper', region: 'maple', build: { h: 1.62, heads: 6.3, frame: 'slight' },
    pal: { main: '#c8402f', second: '#f2e3c9', accent: '#f0b24a', hair: '#231a1c', skin: '#fbe0d2' },
    look: 'A Tang palace lady by a stream. High-waisted skirt (齐胸襦裙) in maple red with a cream short jacket and a long thin shawl (披帛) over both arms; hair in a tall Tang bun with one gold comb. Holds a writing brush; red leaves with a line of writing on each drift around her and away down the water.' },
  zhinu: { name: '织女', source: '牛郎织女', role: 'keeper', region: 'wisteria', build: { h: 1.64, heads: 6.4, frame: 'slight' },
    pal: { main: '#3b3a7a', second: '#c9cfee', accent: '#b79cf0', hair: '#15141f', skin: '#fbe2d6' },
    look: 'The weaver of clouds. Han-style layered robe in deep star-violet with silver thread along every seam and a long trailing sash; hair coiled high with one silver pin shaped like a shuttle. Sits or stands at an invisible loom under the wisteria; threads of pale light run from her fingers into the sky. Holds a boat-shaped shuttle.' },
  niulang: { name: '牛郎', source: '牛郎织女', role: 'friend', region: 'terraces', build: { h: 1.7, heads: 6.4, frame: 'sturdy' },
    pal: { main: '#b79f7a', second: '#3a4a68', accent: '#d8c48a', hair: '#1d1a1c', skin: '#e3b792' },
    look: 'A cowherd at the edge of a flooded paddy. Short hemp jacket, indigo trousers rolled to the knee, bare feet in the water, a bamboo hat hanging on his back by its cord, a carrying pole with two baskets. An old water buffalo stands beside him. He looks across the cloud sea toward the wisteria isles.' },
  huxian: { name: '狐仙', source: '志怪小说里的狐仙', role: 'keeper', region: 'lanterns', build: { h: 1.6, heads: 6.2, frame: 'slight' },
    pal: { main: '#d98a3a', second: '#f3ead8', accent: '#c8402f', hair: '#2a1d18', skin: '#fbe1d3' },
    look: 'The only shopkeeper who shows herself in the lantern town. Ming-style stand-collar jacket in amber over a long pleated cream skirt, a red cord at the waist; hair in a neat low bun with a red tassel pin. The tell: the white tip of a fox tail shows under the hem, and her shadow has pointed ears. Carries a tea tray with one cup, never spills it.' },
  jingwei: { name: '精卫', source: '《山海经·北山经》', role: 'keeper', region: 'mirror', build: { h: 0.45, heads: 2.2, frame: 'slight' },
    pal: { main: '#23232e', second: '#f4f1ea', accent: '#d8483a', hair: '#23232e', skin: '#f4f1ea' },
    look: 'A small bird, as the text describes it: shaped like a crow, a patterned head, a white beak, red feet. Carries a twig or a pebble in her beak and drops it into the cloud sea, again and again. Tiny, very fast, never rests. (Modelled as a bird, not a person.)' },
  qingnu: { name: '青女', source: '《淮南子·天文训》', role: 'keeper', region: 'frost', build: { h: 1.66, heads: 6.6, frame: 'slight' },
    pal: { main: '#cfe8ff', second: '#8fb6d8', accent: '#ffffff', hair: '#e9f1ff', skin: '#f6ebe8', glow: '#bfe6ff' },
    look: 'The goddess who brings frost and snow. Layered Han robes in the palest blue-white, the hems stiff with frost crystals; very long sleeves from which snow falls when she lifts her arms; pale hair to the ground, a thin circlet of ice. Walks on the frozen lake without leaving prints; her breath shows.' },
  houyi: { name: '后羿', source: '后羿射日', role: 'keeper', region: 'vista', build: { h: 1.78, heads: 6.8, frame: 'sturdy' },
    pal: { main: '#7a3b2e', second: '#c9b08a', accent: '#c8402f', hair: '#1c1a1d', skin: '#e0b38e' },
    look: 'The archer, in the plain dress of antiquity. Short dark-red tunic belted with leather, trousers and bound shins, a leather arm guard and a thumb ring; hair bound up in a cloth. A tall vermilion bow (彤弓) and a quiver of white-fletched arrows (素矰). Stands at the edge of the platform looking at the moon; does not turn around until you come close.' },
  change: { name: '嫦娥', source: '嫦娥奔月', role: 'finale', region: 'moon', build: { h: 1.66, heads: 6.6, frame: 'slight' },
    pal: { main: '#f3f4ff', second: '#bcd0ff', accent: '#ffe9a8', hair: '#191826', skin: '#fbe6dc', glow: '#dfe8ff' },
    look: 'The lady of the moon. White and silver robes with sleeves long enough to trail, a pale blue sash that floats upward as if there were less weight here; hair in a high coil with two long ribbons. Holds nothing. Looks down at the world she left.' },
  yutu: { name: '玉兔', source: '月中捣药的兔', role: 'friend', region: 'moon', build: { h: 0.5, heads: 2.4, frame: 'slight' },
    pal: { main: '#f8f8ff', second: '#e8a9c0', accent: '#9fe8ff', hair: '#f8f8ff', skin: '#f8f8ff' },
    look: 'A white rabbit standing on its hind legs, pounding herbs in a stone mortar with a long pestle. (Modelled as an animal.)' },
  wugang: { name: '吴刚', source: '吴刚伐桂', role: 'friend', region: 'moon', build: { h: 1.75, heads: 6.4, frame: 'sturdy' },
    pal: { main: '#6f6a5c', second: '#c9b08a', accent: '#e9d27a', hair: '#1d1b1c', skin: '#dcb08c' },
    look: 'A woodcutter with an axe beside a cassia tree whose cuts close as fast as he makes them. Rough short robe, sleeves tied back, a cloth around his head. Resting on the axe more than swinging it.' },
  kun: { name: '鲲', source: '《庄子·逍遥游》', role: 'creature', region: 'clouds', build: { h: 60, heads: 1, frame: 'sturdy' },
    pal: { main: '#2a3558', second: '#9fb4e8', accent: '#7dffe0', hair: '#2a3558', skin: '#2a3558' },
    look: 'A fish too large to see whole, swimming in the cloud sea: usually only a slow shadow under the cloud tops, sometimes a back and a fin, very rarely the whole body in a leap.' },
};
const ids = Object.keys(cast);
for (const id of ids) cast[id].id = id;
WB.cast = { all: cast, ids, get: (id) => cast[id] || null, name: (id) => (cast[id] ? cast[id].name : id) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
