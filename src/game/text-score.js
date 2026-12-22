/* WB.text — the words of the song itself: the keepers' three requests (三问), 弦月's call and answer, the ranks of a wind path.
   Chinese and English side by side. Owner: score. Used by src/sim/score.js, src/sim/verbs.js; the screen's own words: text-door.js. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const L = {
  // 弦月: her very first duel opens with four strokes of the clapper
  'score.lesson.call': ['弦月：先别急。听我敲四下。', 'Xianyue: No hurry. Listen, I will strike four times.'],
  'score.lesson.answer': ['弦月：该你了，照着刚才的快慢，拍四下。', 'Xianyue: Your turn. Four, at the same pace.'],
  'score.lesson.again': ['弦月：再来一遍。梆子落，手也落。', 'Xianyue: Once more. Strike as the clapper falls.'],
  'score.lesson.done': ['弦月：就是这样。拍在点上，飞来的东西就散了。接着听。', 'Xianyue: That is it. Strike on the beat and what flies at you scatters. Now listen on.'],
  'score.lesson.later': ['弦月：不急。拍子一直在，听熟了，手就跟上了。', 'Xianyue: No hurry. The beat stays. Once you know it, your hand will follow.'],
  // 三问, each in her or his own voice
  'asks.xianyue.1': ['这一局别摇铃，也别用折法。梆子声就够了。', 'No bell and no fold this time. The clapper is enough.'],
  'asks.xianyue.2': ['一更里，跟我拍准六十下「妙」。', 'Within one watch, strike sixty 妙 with me.'],
  'asks.xianyue.3': ['三更的护灯留着一个口子。从那里掠进来，两回。', 'In the third watch my guard lanterns leave a gap. Skim in through it, twice.'],
  'asks.fengbo.1': ['站住上风。被我吹回去的，别超过十五下。', 'Hold the upper wind. No more than fifteen of yours blown back.'],
  'asks.fengbo.2': ['顺着风，从我身边穿过去五回。', 'Ride the wind right past me, five times.'],
  'asks.fengbo.3': ['挑一支曲，一拍也别漏。风就从来不漏。', 'Pick one tune and miss no beat of it. The wind never misses.'],
  'asks.shangui.1': ['一支曲里，把雾拍开二十回。我数着呢。', 'Clap the fog open twenty times in one tune. I am counting.'],
  'asks.shangui.2': ['画三个环，给我看三间亮屋子。', 'Draw three rings. Show me three bright rooms.'],
  'asks.shangui.3': ['松果一颗也别挨。豹子会笑你的。', 'Not one pine cone may touch you. The leopard would laugh.'],
  'asks.tiye.1': ['在一支曲里，把三句诗都写完。', 'Write all three lines within one tune.'],
  'asks.tiye.2': ['攒二十片叶子，一次还给我。', 'Gather twenty leaves and hand them back in one ring.'],
  'asks.tiye.3': ['最后一支，一拍也别漏。漏了，诗就断了。', 'The last tune: miss no beat of it, or the poem breaks off.'],
  'asks.qingnu.1': ['尽管乘风。袖子沉了，三秒之内踩着拍子抖掉。', 'Ride the wind as you like. When your sleeves grow heavy, shake them off on the beat within three seconds.'],
  'asks.qingnu.2': ['一口气碰散三块冰晶。', 'Scatter three crystals in one move.'],
  'asks.qingnu.3': ['我撒十拍，你要接住九拍。', 'Of every ten beats I scatter, catch nine.'],
  'asks.houyi.1': ['把一支曲里的太阳全熄了。', 'Put out every sun of one tune.'],
  'asks.houyi.2': ['看着线，别看箭。整局一下也别挨。', 'Watch the line, not the arrow. Take no hit from first to last.'],
  'asks.houyi.3': ['弦响了再出手。整局里，抢在拍子前头的别超过八下。', 'Let the string sound first. In the whole duel, no more than eight strikes ahead of the beat.'],
  'asks.change.1': ['月圆的时候拍，月缺的时候飞。答错的别超过二十下。', 'Strike when the moon is full, fly when it is thin. No more than twenty wrong answers.'],
  'asks.change.2': ['臼、桂树、殿，都敲响一回。', 'Ring the mortar, the osmanthus and the hall, each of them once.'],
  'asks.change.3': ['从我身边掠过去三回。衣袖不会碰着你。', 'Skim past me three times. My sleeves will not touch you.'],
  'asks.zhinu.1': ['乘一口风，撞断五根丝。', 'Cut five threads on one breath of wind.'],
  'asks.zhinu.2': ['踩着拍子，敲碎二十把梭子。', 'Break twenty shuttles, on the beat.'],
  'asks.zhinu.3': ['挑一支曲，别让丝碰着你。', 'Pick one tune and let no thread touch you.'],
  'asks.huxian.1': ['认得我的人很少打错。打中假的，别超过十二回。', 'Whoever knows me seldom hits the wrong one. Twelve times at most.'],
  'asks.huxian.2': ['把我认出来，三回。', 'Find me, three times.'],
  'asks.huxian.3': ['别摇铃，也别用折法。用眼睛。', 'No bell, no fold. Use your eyes.'],
  'asks.jingwei.1': ['绕着我飞，把我圈住四回。', 'Fly round me and hold me in a ring, four times.'],
  'asks.jingwei.2': ['最后一支，石头一颗也别碰着。', 'The last tune: let no stone touch you.'],
  'asks.jingwei.3': ['海是一颗一颗填的。连着五十拍，别断。', 'The sea is filled one stone at a time. Fifty beats in a row, unbroken.'],
  // a wind path flown
  'score.course.done': ['{0}的风径：{1}。{3} 个环，{2} 个踩在拍上。', 'The wind path of {0}: {1}. {2} of {3} rings on the beat.'],
  'score.course.best': ['{0}的风径：{1}，比上回更好。{3} 个环，{2} 个踩在拍上。', 'The wind path of {0}: {1}, better than last time. {2} of {3} rings on the beat.'],
};
const zh = {}, en = {}; for (const k in L) { zh[k] = L[k][0]; en[k] = L[k][1]; }
WB.text.add(zh); if (WB.textEn) Object.assign(WB.textEn, en);
})(typeof globalThis !== 'undefined' ? globalThis : this);
