/* WB.text — the screen of the song: ranks, tiers, the review, the day's song, practice (WB.scoreUi, WB.select, WB.result, WB.rhythm),
   Chinese and English side by side. Owner: door. The simulation's own lines (requests, twists as rules) live in text-score.js. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const L = {
  // ranks 名次: how the Tang critics graded painters · the seal stays Chinese, its reading is written beside it
  'door.rank.yi': ['逸品', 'Beyond'], 'door.rank.shen': ['神品', 'Inspired'], 'door.rank.jing': ['精品', 'Refined'], 'door.rank.neng': ['能品', 'Able'], 'door.rank.xi': ['还在习', 'Learning'],
  'door.rank.yi.d': ['不在规矩里，也没有错过一拍。', 'Outside every rule, and not one beat missed.'], 'door.rank.shen.d': ['曲子像是自己响起来的。', 'As if the tune were playing itself.'],
  'door.rank.jing.d': ['每一处都想过了。', 'Every turn of it thought through.'], 'door.rank.neng.d': ['站得住，也接得上。', 'You held your ground and kept the thread.'], 'door.rank.xi.d': ['曲子已经认得你了。', 'The tune has begun to know you.'],
  // tiers 谱面
  'door.tier': ['谱面', 'Difficulty'], 'door.tier.easy': ['缓', 'Slow'], 'door.tier.normal': ['平', 'Even'], 'door.tier.hard': ['急', 'Swift'], 'door.tier.wild': ['狂', 'Wild'],
  'door.tier.easy.d': ['弹少，体力多两格。', 'Fewer bullets, two more bells of health.'], 'door.tier.normal.d': ['一拍一答。', 'One answer to a beat.'],
  'door.tier.hard.d': ['半拍也要答。', 'The half beats want an answer too.'], 'door.tier.wild.d': ['两种弹交错着来，手和身子一起忙。', 'Light and heavy come interlocked: hands and wings at once.'],
  'door.need.hard': ['用「平」和这位守铃人打完一次这首，就打开。', 'Opens when you have played this tune through with this keeper at Even.'], 'door.need.wild': ['这首打出一个「和」，就打开。', 'Opens with one 和 on this tune.'],
  'door.level': ['难度 {0}', 'Level {0}'], 'door.opened': ['打开了', 'is open now'], 'door.opened.go': ['现在就打', 'Play it'], 'door.first': ['还没打过这一档', 'Not played at this tier yet'], 'door.best': ['最好', 'Best'], 'door.best.line': ['最好 {0}', 'Best {0}'],
  // points
  'door.pts': ['合拍分', 'Points'], 'door.new': ['新高', 'New best'], 'door.same': ['和最好的一次一样', 'Level with your best'], 'door.next.rank': ['离「{0}」还差 {1}', '{1} short of {0}'], 'door.next.clean': ['一拍不漏，就是「{0}」', 'Miss nothing and it is {0}'], 'door.new1': ['第一次的成绩', 'Your first result'], 'door.even': ['正正好', 'dead on'], 'door.early': ['早 {0} 毫秒', '{0} ms early'], 'door.late': ['晚 {0} 毫秒', '{0} ms late'],
  'door.full': ['连珠', 'Unbroken'], 'door.full.d': ['一拍没漏', 'Not a beat missed'], 'door.flawless': ['无瑕', 'Flawless'], 'door.flawless.d': ['拍拍都妙', 'Every beat a 妙'],
  'door.miao': ['妙', '妙'], 'door.zhun': ['准', '准'], 'door.chain': ['最长连珠', 'Longest chain'], 'door.hit': ['中弹', 'Hits taken'], 'door.chain.u': ['连', 'chain'],
  // the review 复盘
  'door.review': ['复盘', 'Looking back'], 'door.verdict': ['成绩', 'Result'], 'door.curve.now': ['这一次', 'This run'], 'door.curve.best': ['最好的一次', 'Best run'], 'door.dip.flag': ['弱', '弱'],
  'door.mv.1': ['第一支曲', 'the first tune'], 'door.mv.2': ['第二支曲', 'the second tune'], 'door.mv.3': ['第三支曲', 'the third tune'],
  'door.part.0': ['开头', 'opening'], 'door.part.1': ['中段', 'middle'], 'door.part.2': ['末尾', 'end'],
  'door.dip.late': ['{0}{1}偏晚，平均晚 {2} 毫秒。', 'Late in the {1} of {0}, by {2} ms on average.'], 'door.dip.early': ['{0}{1}偏早，平均早 {2} 毫秒。', 'Early in the {1} of {0}, by {2} ms on average.'],
  'door.dip.late0': ['{0}{1}偏晚。', 'Late in the {1} of {0}.'], 'door.dip.early0': ['{0}{1}偏早。', 'Early in the {1} of {0}.'],
  'door.dip.missed': ['{0}{1}漏拍最多。', 'Most beats were missed in the {1} of {0}.'], 'door.dip.missedn': ['{0}{1}漏了 {2} 拍，全曲最多。', '{2} beats missed in the {1} of {0}, more than anywhere else.'],
  'door.dip.hurt': ['{0}{1}中了弹，连珠断在那里。', 'You were hit in the {1} of {0}, and the chain broke there.'], 'door.dip.low': ['这一次没跟上拍子。先挑一支练一练，再打整首。', 'The beat got away this time. Practise one tune first, then play the whole.'], 'door.dip.none': ['从头到尾一样稳，没有哪一段掉下去。', 'Steady from end to end. No stretch fell behind.'],
  'door.hist.early': ['早', 'early'], 'door.hist.late': ['晚', 'late'], 'door.mean': ['平均{0}', 'on average {0}'], 'door.mean0': ['平均正好在拍上', 'on the beat, on average'],
  'door.calib.late': ['整首都偏晚 {0} 毫秒，多半是声音到得晚，不是你慢。', 'You are {0} ms late all through. The sound is probably late, not you.'], 'door.calib.early': ['整首都偏早 {0} 毫秒，多半是延迟没有量准，不是你急。', 'You are {0} ms early all through. The delay is probably set wrong, not you.'],
  'door.calib.go': ['量一下延迟', 'Measure the delay'],
  'door.asks': ['三问', 'Three requests'], 'door.ask.done': ['答过了', 'answered'], 'door.ask.open': ['还没答', 'not yet'], 'door.paper': ['三问都答了。衣服上的花纸，送给你了。', 'All three answered. The paper of the keeper’s own clothes is yours.'],
  'door.dev.ask0': ['这一局别摇铃。', 'Do not ring your bell this time.'], 'door.dev.ask1': ['一支曲里，妙四十次。', 'Forty 妙 in one tune.'], 'door.dev.ask2': ['只用环和掠赢我。', 'Win with loops and skims alone.'],
  // what next
  'door.again': ['再来一次', 'Once more'], 'door.again.prac': ['再练一次', 'Practise again'], 'door.whole': ['打整首', 'Play it whole'], 'door.prac': ['练', 'Practise'], 'door.prac.n': ['练{0}', 'Practise {0}'], 'door.prac.weak': ['这一支掉得最多', 'This one fell the most'],
  'door.next': ['复盘', 'Look back'], 'door.prev': ['看成绩', 'The result'], 'door.keys': ['R 再来一次 · 1 2 3 练那一支', 'R once more · 1 2 3 practise that tune'], 'door.keys.pad': ['Y 再来一次 · B 回到群岛', 'Y once more · B back to the islands'],
  'door.n.miao': ['妙', '妙 perfect'], 'door.n.zhun': ['准', '准 close'], 'select.sec.calm': ['静', 'calm'], 'select.sec.build': ['起', 'rising'], 'select.sec.peak': ['烈', 'fierce'], 'select.sec.break': ['歇', 'rest'],
  'door.prac.title': ['练习 · {0}', 'Practice · {0}'], 'door.prac.note': ['练习不记成绩，也不会倒下。', 'Practice keeps no result, and you cannot fall.'], 'door.prac.tag': ['练', '练'],
  // [first15] after a second fall in a row, beside 再打一次; and the way on after a first win
  'door.fall.easy': ['慢一点再打', 'Slower, fewer shots'], 'door.fall.prac': ['只练这一支', 'Just this tune'], 'door.fall.prac.d': ['练的时候不会倒下', 'You cannot fall while you practise'],
  'result.on': ['接着往前飞', 'Fly on'], 'door.keys.first': ['回车 接着往前飞 · R 再来一次', 'Enter fly on · R once more'],
  // the pause card in a duel
  'door.p.whole': ['重打这一首', 'Restart the song'], 'door.p.song': ['重打这一支', 'Restart this tune'], 'door.p.prac': ['练这一支', 'Practise this tune'], 'door.p.other': ['换一首', 'Another song'], 'door.p.hint.pad': ['对局里按住两个摇杆，也能马上重来。', 'In a duel, press both sticks and hold: it starts over at once.'], 'door.p.hint': ['对局里按住 R，也能马上重来。', 'In a duel, hold R to start over at once.'],
  'door.p.duel': ['{0} · {1}', '{0} · {1}'], 'door.hold': ['按住 R 重来', 'Hold R to start over'], 'door.hold.pad': ['两个摇杆按住不放，重来', 'Keep both sticks pressed to start over'], 'door.fall.again': ['再打一次「{0}」', 'Play {0} again'], 'door.fall.at': ['打到了 {0}%', 'You got {0}% of the way'], 'door.fall.far': ['打到了 {0}%，比上次远', 'You got {0}% of the way, further than before'],
  // the door
  'door.play': ['打', 'Play'], 'door.play.whole': ['整首', 'Whole'], 'door.play.mv': ['只练{0}', 'Only {0}'],
  'door.twist': ['变化', 'Twist'], 'door.twist.none': ['照原样', 'As it is'], 'door.twist.need': ['打完一次这首，就能加变化。', 'Play this song through once to add a twist.'],
  'door.twist.mirror': ['左右对调', 'Mirrored'], 'door.twist.mirror.d': ['弹从另一边来。', 'The bullets come from the other side.'], 'door.twist.swift': ['弹快一成', 'A tenth faster'], 'door.twist.swift.d': ['弹飞得快一成，拍子不变。', 'Faster bullets, the same beat.'],
  'door.twist.bare': ['不带余音', 'No echoes'], 'door.twist.bare.d': ['身上没有余音，全靠手和翅膀。', 'You carry no echoes: only hands and wings.'], 'door.twist.dusk': ['只看近处', 'Dusk'], 'door.twist.dusk.d': ['天暗下来，只看得清近处的弹。', 'It grows dark. Only the near bullets are clear.'],
  'door.twist.echo': ['妙多响一次', 'Echoing'], 'door.twist.echo.d': ['每个妙，半拍后再响一次。', 'Every 妙 rings once more, half a beat later.'], 'door.twist.tide': ['两支曲对调', 'Turned tide'], 'door.twist.tide.d': ['第一支和第二支换了先后。', 'The first two tunes change places.'],
  'door.daily': ['今日一曲', 'Song of the day'], 'door.daily.date': ['{0} 月 {1} 日', '{1}/{0}'], 'door.daily.with': ['{0} · {1}', '{0} · {1}'], 'door.daily.streak': ['连着 {0} 天', '{0} days running'], 'door.daily.best': ['今天最好 {0}', 'Best today {0}'], 'door.daily.open': ['今天还没打', 'Not played today'],
  'door.daily.note': ['一天一首，按日子排的。', 'One song a day, set by the date.'], 'door.daily.done': ['今日一曲打过了。连着 {0} 天。', 'Song of the day played. {0} days running.'], 'door.daily.done1': ['今日一曲打过了。明天换一首。', 'Song of the day played. Tomorrow brings another.'],
  'door.sort.level': ['难易', 'Level'], 'door.sort.rank': ['名次', 'Rank'], 'door.free': ['自选', 'Your choice'],
  'select.sort.level': ['难易', 'Level'], 'select.sort.rank': ['名次', 'Rank'], 'door.play.n': ['只练{0}', 'Only {0}'], 'door.dens': ['每秒 {0} 弹，最密 {1}', '{0} bullets/s, {1} at most'], 'door.none': ['还没打', 'not yet'], 'door.colon': ['：', ': '],
  'door.need.hard.s': ['先打「平」', 'after Even'], 'door.need.wild.s': ['先得「和」', 'after a 和'], 'door.twist.prev': ['上一种变化', 'Previous twist'], 'door.twist.next': ['下一种变化', 'Next twist'], 'door.twist.part': ['只练一支的时候，照原样。', 'A tune on its own is played as it is.'],
  'door.asks.s': ['三问', 'Asks'], 'select.keeper.hour': ['{0}的天色', 'As usual: {0}'], 'select.group.0': ['自带 · {0}', 'Of these islands · {0}'], 'select.prev': ['上一步', 'Songs'], // (shorter in English: the row of hours stays one line)
  'door.menu.today': ['今日 · {0}', 'Today · {0}'], 'door.menu.keep': ['今日 · 连着{0}天', 'Today · {0} days running'], 'door.menu.done': ['今日打过了', 'Played today'], 'door.menu.done.n': ['已连着{0}天', '{0} days running'],
  'door.hear': ['试听', 'Listen'], 'door.hear.on': ['选到哪首，就响哪首', 'The piece you pick is heard'], 'door.hear.off': ['安静地选', 'Choose in silence'],
  'door.foot.pad': ['↑ ↓ 选曲 · ← → 请人 · LB RB 换谱面 · A 入场 · B 返回', '↑ ↓ song · ← → keeper · LB RB difficulty · A go · B back'],
  'door.foot': ['↑ ↓ 选曲 · ← → 请人 · Shift+← → 换谱面 · 回车入场 · 打字找曲 · 按住 Delete 移出 · Esc 返回', '↑ ↓ song · ← → keeper · Shift+← → difficulty · Enter go · type to search · hold Delete to remove · Esc back'],
  'door.month.1': ['一月', 'Jan'], 'door.month.2': ['二月', 'Feb'], 'door.month.3': ['三月', 'Mar'], 'door.month.4': ['四月', 'Apr'], 'door.month.5': ['五月', 'May'], 'door.month.6': ['六月', 'Jun'], 'door.month.7': ['七月', 'Jul'], 'door.month.8': ['八月', 'Aug'], 'door.month.9': ['九月', 'Sep'], 'door.month.10': ['十月', 'Oct'], 'door.month.11': ['十一月', 'Nov'], 'door.month.12': ['十二月', 'Dec'],
  // the first lesson: she calls, you answer
  'door.lesson.call': ['听', 'Listen'], 'door.lesson.answer': ['拍', 'Strike'],
};
const zh = {}, en = {}; for (const k in L) { zh[k] = L[k][0]; en[k] = L[k][1]; }
WB.text.add(zh); if (WB.textEn) Object.assign(WB.textEn, en);
})(typeof globalThis !== 'undefined' ? globalThis : this);
