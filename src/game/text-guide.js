/* WB.text — the words of the guidance (owner: guide): the tag, the next corner, the journal's 路 and 衣, the red thread on the map, 谢幕.
   Chinese and English side by side. The story itself (steps, scenes, errands, flowers, papers) lives in text-quest.js. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const L = {
  'quest.next': ['下一句', 'Next line'],
  'quest.seal.wedge': ['楔', '楔'], 'quest.seal.west': ['西', '西'], 'quest.seal.south': ['南', '南'], 'quest.seal.east': ['东', '东'], 'quest.seal.north': ['北', '北'], 'quest.seal.coda': ['尾', '尾'],
  'quest.seal.pin': ['系', '系'], 'quest.seal.done': ['成', '成'],
  'quest.set.d': ['左上角那条笺，和去处的那根红线', 'The slip at the top left, and the red thread to where you are going'],
  'teach.thread': ['不知往哪走，就引线', 'Lost? Pull the thread'],
  'teach.road': ['翻开行记，看走到哪里了', 'Open the journal: see how far you have come'],
  'teach.pull': ['引线', 'Thread'], 'touch.thread': ['引', '引'],
  // [first15]
  'journal.people.play': ['找{0}打一曲', 'Play a duel with {0}'],
  'teach.bellwave': ['掠过响过的铃，铃声会震碎重的弹', 'Rush past a bell you have rung: its sound breaks the heavy shots'],
  'teach.foldtry': ['试试刚学的「{0}」', 'Try what you were just taught: {0}'],
  // coming back
  'menu.at': ['{0} · {1}', '{0} · {1}'],
  // the journal: 路
  'journal.tab.road': ['路', '路'], 'journal.tab.coat': ['衣', '衣'],
  'journal.name.road': ['走到哪里了', 'The way so far'], 'journal.name.bells': ['风铃与花信', 'Bells and flower winds'], 'journal.name.notes': ['拾到的风笺', 'Letters on the wind'], 'journal.name.people': ['遇见的人', 'People you met'],
  'journal.name.creatures': ['见过的灵', 'Creatures you saw'], 'journal.name.music': ['听过的曲', 'Music you heard'], 'journal.name.folds': ['折法', 'Folds'], 'journal.name.coat': ['花纸与行衣', 'Papers for your coat'],
  'hud.compass.n': ['北', 'N'], 'hud.compass.e': ['东', 'E'], 'hud.compass.s': ['南', 'S'], 'hud.compass.w': ['西', 'W'], // (the words say "go north-west": the compass has to answer in the same letters)
  'road.title': ['走到哪里了', 'How far you have come'], 'road.now': ['眼下', 'Now'], 'road.free': ['路走完了。想去哪里，就去哪里。', 'The road is walked. Go wherever you like.'],
  'road.pin': ['系上红线', 'Tie the thread'], 'road.unpin': ['解开红线', 'Untie'], 'road.pinned': ['红线系在这里', 'The thread is tied here'],
  'road.walked': ['走过了', 'Walked'], 'road.here': ['走到这里', 'You are here'], 'road.ahead': ['还没走到', 'Not reached yet'], 'road.blank': ['还是一张白纸', 'Still a blank sheet'],
  'road.bells': ['风铃 {0}/{1}', 'Bells {0}/{1}'], 'road.keepers': ['守铃人 {0}/{1}', 'Keepers {0}/{1}'], 'road.words': ['捎到的话 {0}/{1}', 'Words delivered {0}/{1}'], 'road.papers': ['花纸 {0}/{1}', 'Papers {0}/{1}'],
  'road.err.ask': ['等你去接', 'Waiting for you'], 'road.err.carry': ['在你身上', 'You have it with you'], 'road.err.done': ['送到了', 'Delivered'],
  'road.err.unknown': ['还有 {0} 句话，没人开口。', '{0} more words nobody has spoken of yet.'],
  'road.hint': ['点一处地方或一句话，红线就系过去。', 'Pick a place or an errand, and the red thread leads there.'],
  // the journal: 铃, the twenty-four winds
  'winds.title': ['二十四番花信', 'The twenty-four flower winds'], 'winds.lead': ['每响一枚铃，就到一番花信。', 'Every bell that rings brings one flower wind.'],
  'winds.by': ['随{0}的铃声来的', 'Came with this bell: {0}'], 'winds.none': ['这一番还没到', 'This one has not come yet'], 'winds.n': ['第{0}番', 'No. {0}'],
  // the journal: 衣
  'coat.src': ['花样来自{0}', 'Pattern after {0}'], 'coat.none': ['还是白纸', 'Still blank'], 'coat.left': ['还有 {0} 张花纸没得到。替人捎话，或者答完守铃人的三问，就会有。', '{0} papers still to come. Carry words for people, or answer all three requests of a keeper.'],
  'coat.trail': ['尾迹', 'Wake'],
  // the map
  'map.legend.4': ['红线 · 眼下要去的地方；点一处标记，红线就系过去', 'Red thread · where you are going; pick a mark to tie it there'],
  'map.keys': ['方向键移动 · ＋ − 缩放 · 0 全图 · 回车系红线，空处回到身边 · M 收起', 'Arrows move · + − zoom · 0 fit · Enter ties the thread, or returns to me · M close'],
  'map.slip.tie': ['点一下，系上红线', 'Click to tie the thread'], 'map.slip.untie': ['红线系在这里，再点一下解开', 'The thread is tied here; click again to untie'],
  'map.slip.silent': ['还没响过', 'Still silent'], 'map.slip.heard': ['在这里听见过一枚铃', 'A bell was heard from here'],
  // 谢幕
  'curtain.title': ['谢幕', 'The curtain call'], 'curtain.again': ['再看一次：谢幕', 'Watch again: the curtain call'], 'curtain.lead': ['这一晚坐在灯树下的，都是从书里来的。', 'Everyone who sat under the lantern tree that night came out of a book.'],
  'curtain.you': ['捎话的人', 'The one who carried the words'], 'curtain.you.d': ['从这里翻开', 'Began on this page'],
  'curtain.xianyue': ['只在这本书里', 'Only in this book'], 'curtain.liezi': ['《庄子》', 'Zhuangzi'], 'curtain.xiang': ['《九歌》', 'Nine Songs'], 'curtain.luoshen': ['《洛神赋》', 'Rhapsody on the Luo'],
  'curtain.fengbo': ['《离骚》', 'Li Sao'], 'curtain.shangui': ['《九歌》', 'Nine Songs'], 'curtain.tiye': ['唐人红叶题诗', 'A Tang tale'], 'curtain.zhinu': ['《古诗十九首》', 'Nineteen Old Poems'], 'curtain.niulang': ['《古诗十九首》', 'Nineteen Old Poems'],
  'curtain.huxian': ['《搜神记》', 'Soushen Ji'], 'curtain.jingwei': ['《山海经》', 'Mountains and Seas'], 'curtain.qingnu': ['《淮南子》', 'Huainanzi'], 'curtain.houyi': ['《淮南子》', 'Huainanzi'],
  'curtain.change': ['《淮南子》', 'Huainanzi'], 'curtain.wugang': ['《酉阳杂俎》', 'Youyang Zazu'], 'curtain.yutu': ['《天问》', 'Heavenly Questions'],
  'curtain.time': ['路上', 'On the way'], 'curtain.days': ['{0}，{1} 个昼夜', '{0}, {1} days and nights'], 'curtain.bells': ['风铃', 'Bells'], 'curtain.words': ['捎到的话', 'Words delivered'], 'curtain.tunes': ['对过的曲', 'Tunes answered'], 'curtain.notes': ['读过的风笺', 'Wind notes read'],
};
const zh = {}, en = {}; for (const k in L) { zh[k] = L[k][0]; en[k] = L[k][1]; }
// the controls sheet: one more key, wherever its owner has it now
const T0 = WB.text.table, E0 = WB.textEn;
const put = (s, after, add) => (typeof s === 'string' && s.indexOf(add) < 0 && s.indexOf(after) >= 0 ? s.replace(after, after + '|' + add) : s);
zh['settings.sheet'] = put(put(put(T0['settings.sheet'], 'E=摇铃', 'T=引线'), 'Back=地图', '▼=引线'), '铃=摇铃', '引=引线');
if (E0) en['settings.sheet'] = put(put(put(E0['settings.sheet'], 'E=Ring', 'T=Thread'), 'Back=Map', '▼=Thread'), '铃=Ring', '引=Thread');
WB.text.add(zh); if (E0) Object.assign(E0, en);
// the small paper notes that hang about in the world: their words stand in the regions' files in Chinese, here they are in English
if (WB.textEnNames) Object.assign(WB.textEnNames, {
  '风吹过草地的时候，草地替风把形状画了出来。': 'When the wind crosses the meadow, the grass draws its shape for it.',
  '鸟居一路往北，尽头是挂着月亮的门。': 'The red gates lead north. At the end stands the gate with the moon in it.',
  '竹子一节一节长高，风也是一节一节吹过来的。': 'Bamboo grows joint by joint. The wind comes through it the same way.',
  '池水一层层往下走，最后一层走进了云里。': 'The water steps down from pool to pool, and the last step goes into the clouds.',
  '石头记得每一阵风，所以长成了台阶。': 'The stone remembers every wind. That is how it came to be stairs.',
  '门里的月亮从不落下。': 'The moon in the gate never sets.',
  '两根石柱握着手，手底下挂着一枚铃。': 'Two pillars hold hands, and under their hands hangs a bell.',
  '松树把根扎进石缝，替整座山守着天。': 'The pine has its roots in a crack and watches the sky for the whole mountain.',
  '云海底下，石柱的脚还在往深处走。': 'Under the cloud sea the feet of the pillars go on, deeper and deeper.',
  '云从这个垭口翻过去，像水找到了最低的地方。': 'The clouds spill over this pass like water that has found the lowest place.',
  '松树只朝一边长，那一边是风常来的方向。': 'The pine grows to one side only: the side the wind likes to come from.',
  '石头从别处飞来，落在这里，就再也不想走了。': 'The rock flew here from somewhere else and has never wanted to leave.',
  '铃不在石头上。石头的影子里，风往上走。': 'The bell is not on the rock. In the rock’s shadow the wind goes up.',
  '桥上看是一谷的红，桥下看是一线天。': 'From the bridge, a whole valley of red. From under it, one thin line of sky.',
  '叶子顺水往下走，风却把它往上吹。': 'The leaf goes down with the water, and the wind blows it up again.',
  '整条溪走到这里，一步迈进了云里。': 'The whole brook walks up to here and steps into the clouds.',
  '一层田一面镜子，每面镜子里都住着一个月亮。': 'Every paddy is a mirror, and a moon lives in each of them.',
  '水从林子里来，一层一层往下走，人跟着水住。': 'The water comes out of the woods and goes down step by step. People live where it goes.',
  '最低的一层田，把水还给了云。': 'The lowest paddy gives the water back to the clouds.',
  '这里什么都没有，只有对面那一轮月亮。': 'There is nothing here but the moon across the way.',
  '一块石头接一块石头，路是绕着走的。': 'Stone after stone: the way goes round.',
  '弓一直背着，箭一直没有搭上。': 'The bow is always on his back, and never an arrow on the string.',
  // [first15] what the keepers' own rules ask for, said in a duel (src/sim/duels/*.js: hint, again)
  '轻的弹怕风：一直往前飞，乘起风就能撞开它们。': 'Light shots fear the wind. Fly straight on and ride through them.',
  '灯是重的，拍不掉。掠过响过的风铃，铃声会把它震碎。': 'Lanterns are heavy. Rush past a bell you have rung: its sound breaks them.',
  '掠过风铃，震碎灯环；再绕一圈，把碎片还给她。': 'Rush past a bell to break the rings of lanterns. Then loop the pieces back to her.',
  '站在上风打：顺风才打得中，逆风全被吹回来。': 'Stand upwind. Shots with the wind land, shots against it blow back.',
  '风一换向，就从他身边穿过去，又是上风。冰雹来了，躲到石柱后面。': 'When the wind turns, fly past him and you are upwind again. Hide from hail behind a pillar.',
  '风绕着他转。跟着风转就打得中，顺风绕一圈能圈住他。': 'The wind circles him. Circle with it and you hit; one loop with the wind holds him.',
  '雾里看不见就打不着。踩着拍子拍一下，雾就退开。': 'You cannot hit what you cannot see. Strike on the beat and the mist draws back.',
  '松果从雾里来。乘风画一个环，雾里就空出一间屋子。': 'Pine cones come out of the mist. Loop on the wind and you clear a room in it.',
  '雾压到眼前了。一直拍，一直画环，给自己留一片亮。': 'The mist is at your face. Keep striking, keep looping, keep a patch of light.',
  '乘风吹开雾，看见她才打得着。': 'You must see her to hit her. Ride the wind to blow the mist apart.',
  '乘风画一个环吹开雾，看见她才打得着。': 'You must see her to hit her. Loop on the wind to open the mist.',
  '踩着拍子拍开雾，或者乘风撕开一条路：看见她才打得着。': 'You must see her to hit her. Strike the mist away on the beat, or ride through it.',
  '撞开的红叶会跟着你。画一个环，整串都还给她。': 'The leaves you break through follow you. Loop, and give the whole string back.',
  '墨团里飞不快。绕开它，或者乘风一口气冲散。': 'Ink slows you down. Go round it, or ride the wind straight through it.',
  '整谷的叶子都追着你。别停，攒满一串，绕一大圈还给她。': 'The whole valley of leaves is after you. Do not stop: gather a string, loop wide, give them back.',
  '停在半空的冰能挡雪：躲到冰晶背后去。': 'Ice hangs where it stops. Get behind a crystal and the snow cannot reach you.',
  '袖子沾了霜，风就起得慢。踩着拍子拍一下，把霜抖掉。': 'Frost on your sleeves slows the wind. Strike on the beat to shake it off.',
  '冰结成墙了。掠过风铃震碎它，或者乘风穿过去。': 'The ice has made a wall. Rush past a bell to break it, or ride the wind through.',
  '线停住，箭就来：离开那条线。从日晕的缺口掠进去，太阳就灭。': 'When the line stops, the arrow comes: leave it. Skim in through the gap in a sun’s ring and it goes out.',
  '箭成双地来，站到两道线中间。等日晕的缺口转到面前，再掠进去。': 'Arrows come in pairs: stand between the lines. Skim in when the gap comes round to you.',
  '九个太阳都是他的弓。掠进缺口灭掉一个，就少一支箭。': 'Nine suns, nine bows. Skim into a gap and put one out: one arrow less.',
  '掠进日晕的缺口，太阳就灭。': 'Skim in through the gap in a sun’s ring and it goes out.',
  '等缺口转到面前，乘风掠进去，太阳就灭。': 'Wait until the gap faces you, then skim in on the wind. The sun goes out.',
  '掠进日晕的缺口，太阳一个一个灭。': 'Skim in through the gaps and put the suns out, one after another.',
  '月还缺着，她送来的都是轻的：乘风迎上去，或者踩着拍子打回去。': 'The moon is not full yet and all she sends is light. Ride into it, or strike it back on the beat.',
  '月圆时，敲响臼、桂树和殿；月缺时，乘风去接。': 'When the moon is full, ring the mortar, the cassia and the hall. When it wanes, ride into what she sends.',
  '月跟着曲子圆缺：响了就圆，静了就缺。听着它飞。': 'The moon follows the tune: loud and it fills, quiet and it wanes. Fly by ear.',
  '梭子身后留着一根丝。慢慢碰会被缠住，乘风撞过去就断。': 'The shuttle trails a thread. Touch it slowly and it winds you in; on the wind you snap it.',
  '梭子顺着丝跑，再扑向你。乘风撞断那根丝，梭子就停。': 'The shuttle runs along a thread, then leaps at you. Snap that thread on the wind and it stops.',
  '掠过风铃，震碎梭子；绕一圈，把断丝收成风花。': 'Rush past a bell to break the shuttles. Loop to gather the cut threads as petals.',
  '扔灯笼的那个才是真的。按住凝神盯住她，假的全灭。': 'The one who throws lanterns is real. Hold focus on her and the false ones go out.',
  '灯一晃，三个人换了位置。重新认出她，凝神盯住。': 'The light flickers and the three change places. Find her again and hold focus on her.',
  '满天狐火，多半是假的。找扔灯笼的那个，凝神盯住她。': 'A sky of foxfire, most of it false. Find the one who throws lanterns and hold focus on her.',
  '她太小太快。乘风绕她一圈，圈住了就打得中。': 'She is too small and too quick. Loop around her on the wind: once held, she can be hit.',
  '画一个环，环里的水就静了，她会停下来歇翅。': 'Draw a loop and the water inside grows still. She stops there to rest her wings.',
  '石头和倒影上下一起来，从中间的缝里飞过去。': 'Stones and their reflections come from above and below at once. Fly through the gap between.',
  '乘风绕她一圈，或者等她歇翅的那一小节。': 'Loop around her on the wind, or wait for the bar when she rests her wings.',
  '画一个环，等她停下歇翅的那一小节。': 'Draw a loop, and wait for the bar when she rests her wings.',
  '她歇翅时才打得中：乘风绕她一圈，圈住了什么都打得中。': 'She can only be hit at rest. Loop around her on the wind and everything lands.',
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
