/* WB.text — the world answers her (WB.touch): one short line the first time a thing happens, Chinese and English side by side. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const L = {
  'touch.first.street': ['一整排灯都应了你一声。', 'The whole row of lamps answered you.'],
  'touch.first.rest': ['坐下歇一会儿。你坐着的时候，天走得快。', 'You sit down for a while. The day runs faster while you sit.'],
  // the eleven seats, one a region: one plain sentence about what is seen from there
  'touch.first.seat': ['这里有一个坐垫。按住 {0} 就能坐下。', 'There is a cushion here. Hold {0} to sit.'], 'touch.key.down': ['降', '降'], 'touch.key.c': ['键盘上的 C', 'C on the keyboard'], /* the button keeps its sign on the English page too */
  'journal.seats': ['坐过的地方', 'Places you have sat'], 'journal.seats.blank': ['还没有坐过', 'Not yet'], 'journal.seats.left': ['还有{0}把红伞没有坐过。远远看见一把红伞，伞下就有坐垫。', '{0} red parasols still to find. Wherever one stands, there is a cushion under it.'],
  'touch.seat.home': ['两棵柳树，正好把池子框在中间。', 'Two willows frame the pond between them.'],
  'touch.seat.pillars': ['石柱一根挨着一根，风从中间穿过去。', 'The pillars stand close together, and the wind goes between them.'],
  'touch.seat.ridge': ['这里的松树都朝一边长，是风吹的。', 'All the pines here lean one way. The wind did that.'],
  'touch.seat.maple': ['水从崖上落下来，叶子跟着它走。', 'The water comes down the cliff, and the leaves go with it.'],
  'touch.seat.wisteria': ['紫藤开在亭子两边，风一来就一起晃。', 'Wisteria hangs on both sides of the pavilion and sways all at once.'],
  'touch.seat.terraces': ['田一层一层，一直叠到云边上。', 'The fields go up, step after step, to the edge of the clouds.'],
  'touch.seat.lanterns': ['灯树一亮，四面的屋檐都是暖的。', 'When the lamp tree is lit, every eave around it turns warm.'],
  'touch.seat.mirror': ['水里还有一座门，和水上的一样高。', 'There is a second gate in the water, as tall as the first.'],
  'touch.seat.frost': ['桥跨过湖上的裂口，那边还没有脚印。', 'The bridge crosses the gap in the lake. No footprints on the far side yet.'],
  'touch.seat.vista': ['门的那一边，就是月亮。', 'On the far side of the gate is the moon.'],
  'touch.seat.moon': ['你飞过的那些岛，从这里都看得见。', 'From here you can see the islands you have flown over.'],
  // what her hands fold while she sits
  'touch.made.boat': ['你折了一只小船，放进水里。', 'You folded a little boat and set it on the water.'],
  'touch.made.lamp': ['你折了一盏小灯，点亮了留在这里。', 'You folded a small lamp, lit it, and left it here.'],
  'touch.made.wheel': ['你折了一架风车，插在草里。', 'You folded a pinwheel and stood it in the grass.'],
  'touch.made.hare': ['你折了一只兔子，放在雪上。', 'You folded a hare and put it on the snow.'],
  'touch.made.slip': ['你把一张纸签系在了枝上。', 'You tied a slip of paper to the branch.'],
  'touch.made.cat': ['你折了一只猫，让它蹲在路边。', 'You folded a cat and sat it by the way.'],
  'touch.made.crane': ['你折了一只鹤，留在这里。', 'You folded a crane and left it here.'],
  // she comes by again
  'touch.left.boat': ['你折的船还在。', 'The boat you folded is still here.'],
  'touch.left.lamp': ['你留的灯还亮着。', 'The lamp you left is still lit.'],
  'touch.left.wheel': ['你插的风车还在转。', 'The pinwheel you left is still turning.'],
  'touch.left.hare': ['你折的雪兔还在。', 'The snow hare you folded is still here.'],
  'touch.left.slip': ['你系的纸签还挂在枝上。', 'The slip you tied still hangs on its branch.'],
  'touch.left.cat': ['你折的猫还蹲在那里。', 'The cat you folded is still sitting there.'],
  'touch.left.crane': ['你折的鹤还在。', 'The crane you folded is still here.'],
  // an animal has come to her
  'touch.friend.fox': ['狐狸在你旁边坐下了。', 'A fox has sat down beside you.'],
  'touch.friend.deer': ['鹿走到跟前，低下头来看你。', 'A deer came close and lowered its head to look at you.'],
  'touch.friend.hare': ['兔子绕着你跳了一圈。', 'A hare hopped all the way round you.'],
  'touch.friend.squirrel': ['松鼠从树上下来看你。', 'A squirrel came down its tree to look at you.'],
  'touch.friend.cat': ['猫贴着你走了一圈。', 'The cat walked round you, close.'],
  'touch.friend.koi': ['锦鲤都游过来了。', 'The koi have all come over.'],
  'touch.friend.frog': ['青蛙没有跳走。', 'The frog did not jump away.'],
  'touch.friend.finch': ['几只小鸟落在你身边。', 'Small birds have landed beside you.'],
  'touch.friend.egret': ['白鹭没有飞走。', 'The egret did not fly off.'],
  'touch.friend.butterfly': ['一只蝴蝶停在你的帽子上。', 'A butterfly has settled on your hat.'],
  'touch.friend.firefly': ['萤火虫围过来了。', 'The fireflies have gathered round.'],
};
const zh = {}, en = {}; for (const k in L) { zh[k] = L[k][0]; en[k] = L[k][1]; }
// the controls sheet of the settings says how she sits down, behind the row for up and down, wherever its owner has it
const E = WB.textEn, put = (s, after, add) => (typeof s === 'string' && s.indexOf(add) < 0 && s.indexOf(after) >= 0 ? s.replace(after, after + '|' + add) : s), K = 'settings.sheet';
zh[K] = put(put(put(WB.text.table[K], '空格 C=升 · 降', 'C=按住坐下'), 'A B=升 · 降', 'B=按住坐下'), '升 降=升降', '降=按住坐下');
if (E) en[K] = put(put(put(E[K], 'Space C=Up · down', 'C=Hold to sit'), 'A B=Up · down', 'B=Hold to sit'), '升 降=Up · down', '降=Hold to sit');
WB.text.add(zh); if (E) Object.assign(E, en);
})(typeof globalThis !== 'undefined' ? globalThis : this);
