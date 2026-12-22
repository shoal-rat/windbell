/* WB.text — every player-visible string lives here (zh-CN). Pure: also loaded by Node tests.
   t('key', a, b) fills {0} {1}; an unknown key returns the key itself so a missing line is visible. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const zh = {
  'place.open': '空山之间',
  'note.intro': '循着鸟居往北是月门。路上有三处风铃，也有三个人愿意教你怎么飞。',
  'note.bell': '{0}的风铃已响。对决里高速掠过它，会放出震碎重弹的铃波。',
  'note.retreat': '飞得太远，曲子停了。再飞近，就从头开始。',
  'note.barrier': '结界的风把你轻轻推了回来。',
  'note.fall': '风接住了你，放在{0}的风铃下。', // [combat]
  'note.fall.spawn': '风接住了你，把你放回山门。', // [combat]
  'boss.xianyue.name': '月门守夜人 · 弦月',
  // ---- people (docs/DESIGN.md §4.10): what they say when you hold focus (凝神) near them ----
  'npc.liezi.name': '列子',
  'npc.liezi.1': '别用力。一直朝前飞，风自己会来托你。',
  'npc.liezi.2': '贴着草尖、水面、云顶飞，风来得更快。',
  'npc.liezi.3': '急转弯会把风漏掉。弯要画得圆。',
  'npc.liezi.4': '我乘风十五日才回来一趟。你不必，记得回来就好。',
  'npc.liezi.done': '不知是你乘着风，还是风乘着你。——这样就对了。',
  'npc.xiang.name': '湘夫人',
  'npc.xiang.1': '我在等人。等得久了，就学会了看风的形状。',
  'npc.xiang.2': '乘着风绕一圈，让尾巴接上头——那就是一个环。',
  'npc.xiang.3': '林子里有一竿会亮的竹。绕它一圈，看萤火肯不肯跟你走。',
  'npc.xiang.4': '环里的东西都听你的：花、萤火，还有别人扔过来的雪。',
  'npc.xiang.done': '圆了。风替你记着这一圈。',
  'npc.luoshen.name': '洛神',
  'npc.luoshen.1': '水面比你想的结实。贴着它飞，它会推你一把。',
  'npc.luoshen.2': '响过的铃还能再响。飞快些，从它身边掠过去。',
  'npc.luoshen.3': '铃声一圈圈荡开的时候，再重的灯也要碎。',
  'npc.luoshen.4': '别停下来看我。——好吧，看一眼可以。',
  'npc.luoshen.done': '凌波的不止我一个了。',
  'npc.fengbo.name': '风伯', // [cast]
  'npc.fengbo.1': '袋口我只松一指。松多了，石柱都站不住。', // [cast]
  'npc.fengbo.2': '顺着我的风走，一步当三步；顶着走，三步当一步。', // [cast]
  'npc.fengbo.3': '轻的东西都跟着风拐弯，沙是，叶子也是。', // [cast]
  'npc.fengbo.4': '石柱之间有几处风进不去，在那里别想乘风。', // [cast]
  'npc.fengbo.5': '最高那根柱子顶上挂着铃，风一大，它自己会响。', // [cast]
  'npc.fengbo.after': '风袋又满了。你若再来，我换个方向吹。', // [cast]
  'npc.zhinu.name': '织女', // [cast]
  'npc.zhinu.1': '经线是从天上垂下来的。我只管把纬线穿过去。', // [cast]
  'npc.zhinu.2': '慢慢碰上丝，就被缠住；乘着风撞过去，丝会断。', // [cast]
  'npc.zhinu.3': '梭子只认线走。看清线，就知道梭往哪里去。', // [cast]
  'npc.zhinu.4': '对岸的田该放水了吧。云厚的晚上，看不见那边的灯。', // [cast]
  'npc.zhinu.5': '一年织到头，只为了一个晚上能过河。', // [cast]
  'npc.zhinu.after': '这一匹织完了。剩下的线，留着搭桥用。', // [cast]
  'npc.huxian.name': '狐仙', // [cast]
  'npc.huxian.1': '茶凉了。客人来晚了，总得罚一杯。', // [cast]
  'npc.huxian.2': '灯下的影子，一半不是真的。你分得清哪一半么？', // [cast]
  'npc.huxian.3': '铃声一过，假的东西都站不住。', // [cast]
  'npc.huxian.4': '我这店里有三个我。给你倒茶的，未必是真的那个。', // [cast]
  'npc.huxian.5': '风圈一合，什么尾巴都藏不住。', // [cast]
  'npc.huxian.after': '这杯茶算我的。下回来，记得走正门。', // [cast]
  'npc.jingwei.name': '精卫', // [cast]
  'npc.jingwei.1': '海还没有填平。', // [cast]
  'npc.jingwei.2': '水里也有一块石头，从底下往上落。', // [cast]
  'npc.jingwei.3': '我太小了，你射不中。你只能把我圈住。', // [cast]
  'npc.jingwei.4': '西山的树枝，一根一根。我数过，你不必数。', // [cast]
  'npc.jingwei.after': '再衔一根就好。还差一根。', // [cast]
  'npc.qingnu.name': '青女', // [cast]
  'npc.qingnu.1': '霜要落在夜里最静的时候。你来得正好。', // [cast]
  'npc.qingnu.2': '我掷出的冰不肯落地，就停在半空里。', // [cast]
  'npc.qingnu.3': '停住的冰挡得住你，也挡得住我的雪。', // [cast]
  'npc.qingnu.4': '雪沾得多了，衣袖就沉，风也来得慢。', // [cast]
  'npc.qingnu.after': '这一季的霜落完了。明年秋天再见。', // [cast]
  'npc.change.name': '嫦娥', // [cast]
  'npc.change.1': '那边的灯，从这里看，都很小。', // [cast]
  'npc.change.2': '月缺的时候，来的东西都轻。', // [cast]
  'npc.change.3': '圆的时候，就重了。', // [cast]
  'npc.change.after': '去吧。替我看一眼人间的灯。', // [cast]
  'npc.wugang.name': '吴刚', // [cast]
  'npc.wugang.1': '砍一下，合一下。树不急，我也不急。', // [cast]
  'npc.wugang.2': '桂花落在斧头上，比落在地上香。', // [cast]
  'npc.wugang.3': '你也是从下面上来的？', // [cast]
  'npc.yutu.name': '玉兔', // [cast]
  'npc.yutu.1': '药还没捣好。', // [cast]
  'npc.yutu.2': '捣好了，也不知给谁。', // [cast]
  'npc.yutu.3': '……你身上有下面的味道。', // [cast]
  'npc.xianyue.name': '弦月',
  'npc.shangui.name': '山鬼',
  'npc.shangui.1': '雾是我的衣裳。你看不见我的时候，我看得见你。',
  'npc.shangui.2': '云从脚下流过去的那个垭口，有一枚铃没人敢去敲。',
  'npc.shangui.3': '雾里四十步外的东西，都只是影子。', // [cast]
  'npc.shangui.4': '铃一响，雾就让开一阵。你飞得急，也能撕开它。', // [cast]
  'npc.shangui.5': '豹子认得路。它在哪里停下，你就往哪里看。', // [cast]
  'npc.shangui.after': '雾又合上了。下回进山，先听豹子的脚步。', // [cast]
  'npc.tiye.name': '题叶人',
  'npc.tiye.1': '写了字的叶子，水会替我送出去。送到谁手里，我不问。',
  'npc.tiye.2': '叶子往上飘的地方，风是从谷底来的。',
  'npc.tiye.3': '你飞得越急，身后跟着的叶子就越多。', // [cast]
  'npc.tiye.4': '叶子跟得久了，就画个圈，把它们还给我。', // [cast]
  'npc.tiye.5': '墨落在叶上是字，落在别处只是一点黑。', // [cast]
  'npc.tiye.after': '这一片我写好了。顺水去吧，不必回头。', // [cast]
  // [orch] 7a — 题叶人「题叶成诗」: three quatrains, the game's own verse. Lines 0–2 of a movement are hers (the seals on her ring), line 3 is the answer (和鸣).
  'duel.tiye.verse.0.0': '一叶辞枝去', 'duel.tiye.verse.0.1': '随波到客前', 'duel.tiye.verse.0.2': '莫问题诗者', 'duel.tiye.verse.0.3': '拾得便成篇',
  'duel.tiye.verse.1.0': '深宫秋几度', 'duel.tiye.verse.1.1': '红尽不知年', 'duel.tiye.verse.1.2': '墨落风先冷', 'duel.tiye.verse.1.3': '风回寄一笺',
  'duel.tiye.verse.2.0': '愿君携叶去', 'duel.tiye.verse.2.1': '山外有人间', 'duel.tiye.verse.2.2': '此句留君续', 'duel.tiye.verse.2.3': '同看叶满天',
  'duel.tiye.hint.seal': '她在等一句诗——乘风引叶，收风成环', 'duel.tiye.hint.ready': '叶已成行，收风画环',
  'npc.niulang.name': '牛郎',
  'npc.niulang.1': '田里的水是从最高那一层放下来的。闸在铃底下。',
  'npc.niulang.2': '她在对岸。隔着云看过去，那边的灯是紫的。',
  'npc.niulang.3': '牛老了，走得慢。可它记得每一层田埂。', // [cast]
  'npc.niulang.4': '每年有一个晚上，喜鹊会来。我不知道是哪一晚。', // [cast]
  'npc.niulang.5': '水放满了，月亮就落在每一层田里。', // [cast]
  'npc.houyi.name': '后羿',
  'npc.houyi.1': '太阳我射过九个。月亮，我一箭也没有射过。',
  'npc.houyi.2': '铃都响了，这里会有一条路。我在等那条路。',
  'npc.houyi.3': '箭来之前，先有一道线。看见线，就别站在线上。', // [cast]
  'npc.houyi.4': '九个太阳绕着走，日晕上各有一道缺口。', // [cast]
  'npc.houyi.after': '弓还是不上弦了。路已经在你脚下。', // [cast]
  // ---- shell (page, HUD, map, settings) ----
  'ui.title': '风铃结界 / WIND BELL BARRIER',
  'ui.brand': '风铃结界',
  'ui.brand.en': 'WIND BELL BARRIER',
  'ui.view.aria': '三维飞行与弹幕画面',
  'ui.sound.on': '音效：开',
  'ui.sound.off': '音效：关',
  'ui.pause': '暂停',
  'ui.map': '地图',
  'menu.eyebrow': '云海之上 · 月夜群岛',
  'menu.title.a': '风铃',
  'menu.title.b': '结界',
  'menu.lead': '听见风铃，就飞过去', // [ui] set vertically
  'menu.intro': '月色常驻的云海上散着许多浮空岛。乘风飞过去，把风铃一一敲响；月门前，守夜人弦月打着梆子，等着用三支曲试你。',
  'menu.start': '起飞',
  'menu.easy': '轻松模式',
  'menu.continue': '继续旅程',
  'menu.settings': '设置',
  'menu.note': '你放进来的音乐只在这台机器上分析，不会上传。', // [ui] the one quiet line
  'menu.saved': '上次停在{0} · 风铃 {1} / {2}',
  'menu.sure': '起飞会盖掉这段旅程。要从头开始，再按一次。', 'save.full': '浏览器不让这一页存东西：关掉它，旅程就没了。先到「设置」里把行记导出成文件。', // [bugs]
  'result.eyebrow': '月门纪事',
  'result.paused.title': '歇一会儿',
  'result.paused.body': '旅程已暂停，进度已保存。',
  'result.lose.title': '月色未散',
  'result.lose.body': '弹幕耗尽了你的体力。可以先去点亮风铃再挑战，或者试试标题页的轻松模式。按 R 重来。',
  'result.win.title': '三更已过',
  'result.win.body': '耗时 {0} 秒，擦弹 {1} 次，风铃 {2} / {3}，三支曲：{4}。月门已安静下来，你可以继续飞。',
  'result.retry': '从山门重来',
  'result.resume': '继续',
  'result.back': '返回标题',
  'settings.title': '设置',
  'settings.quality': '画质',
  'settings.q.low': '低',
  'settings.q.med': '中',
  'settings.q.high': '高',
  'settings.q.ultra': '极致',
  'settings.sound': '音效',
  'settings.sens': '视角灵敏度',
  'settings.invertY': '视角上下反转',
  'settings.done': '完成',
  'hud.aria': '飞行状态',
  'hud.traveller': '旅人',
  'hud.hp': '体力 {0} / {1}',
  'hud.charge': '余音',
  'hud.graze': '擦弹',
  'hud.alt': '高度',
  'hud.speed': '速度',
  'hud.wind': '乘风',
  'hud.bells': '风铃 {0} / {1}',
  'hud.boss.aria': '守铃人体力',
  'hud.obj.explore': '听见风铃就飞过去 · 月门在北方',
  'hud.obj.fight': '按住 Shift 凝神锁定对手、Z 射击 · 一直向前乘风，撞开轻弹、掠过对手',
  'hud.obj.win': '结界已解，继续自由飞行',
  'hud.obj.lose': '体力耗尽',
  'hud.song.time': '这一曲还剩的时间', // [combat]
  'hud.song.of': '第 {0} 曲 / 共 {1} 曲', // [combat]
  'grade.pass': '过', // [combat] time ran out
  'grade.break': '破', // [combat] hp 0
  'grade.harmony': '和', // [combat] hp 0, no hit, no 摇铃
  'grade.none': '·', // [combat]
  'hint.wind': '一直向前飞就会乘风：轻的弹怕风，撞得开；重的灯照样疼。', // [combat]
  'hint.loop': '乘风绕一圈让尾流首尾相接：圈里的轻弹变成风花打回去；把对手圈住，对手就动不了。', // [combat]
  'hint.skim': '乘风从对手身边高速擦过去：掠击。', // [combat]
  'hint.bellwave': '高速掠过响过的风铃，它会再响一次，铃波震碎重弹。', // [combat]
  'hint.strike': '踩着拍子按一下射击：身边荡开一圈音波，轻弹被拍成回音打回去；越准圈越大，妙拍连重弹也能拍碎。', // [beat]
  'hint.cancel': '按住射击，子弹会和轻弹同归于尽——在弹幕里打出一条隧道。带红线的灯和护灯拍不掉，要躲或用铃。', // [beat]
  'judge.miao': '妙', // [beat] strike within 50 ms
  'judge.zhun': '准', // [beat] within 110 ms
  'judge.san': '散', // [beat] off the beat: an ordinary shot
  'beat.harmony': '和鸣', // [beat] resonance level 4
  'beat.res': '共鸣', // [beat]
  // [play] 掠/环/凝 outside duels: toasts, lesson names, the map tally, the note speaker
  'toast.lesson': '学会了',
  'toast.row': '灯路全亮',
  'toast.patch': '风铃草醒了',
  'toast.deliver': '萤火送到了',
  'toast.course': '风径一气飞完',
  'lesson.wind': '乘风',
  'lesson.loop': '风环',
  'lesson.wave': '铃波',
  'talk.note': '风笺',
  'map.tally.bells': '铃 {0}/{1}',
  'map.tally.rows': '灯路 {0}/{1}',
  'map.tally.patches': '花 {0}/{1}',
  'map.tally.courses': '风径 {0}/{1}',
  'hud.bell.rung': '已响',
  'hud.bell.silent': '未响',
  'hud.gate': '月门',
  'hud.boss': '弦月',
  'hud.compass.n': '北',
  'hud.compass.e': '东',
  'hud.compass.s': '南',
  'hud.compass.w': '西',
  'hint.move.k': 'WASD',
  'hint.move': '飞行',
  'hint.updown.k': '空格 / C',
  'hint.updown': '升降',
  'hint.look.k': '方向键 / 拖动',
  'hint.look': '转向',
  'hint.shoot.k': 'Z',
  'hint.shoot': '射击',
  'hint.focus.k': 'Shift',
  'hint.focus': '凝神',
  'hint.dash.k': 'X',
  'hint.dash': '闪避',
  'hint.bomb.k': 'E',
  'hint.bomb': '摇铃',
  'hint.map.k': 'M',
  'hint.map': '地图',
  'map.aria': '小地图',
  'map.title': '群岛图',
  'map.close': '按 M 或点这里关闭',
  'map.legend': '青：已响的风铃 · 白：未响 · 粉：月门',
  'touch.aria': '触屏飞行控制',
  'touch.stick': '移动摇杆',
  'touch.up': '升',
  'touch.down': '降',
  'touch.shoot': '射',
  'touch.focus': '慢',
  'touch.dash': '闪',
  'touch.bomb': '铃',
  'nogl.title': '无法启动三维画面',
  'nogl.body': '这个浏览器没有提供 WebGL2，现在显示的是俯视的简易画面。也可以去玩旧版原型。',
  'nogl.link': '打开旧版原型',
  // [audio] music library, song select (选曲台), result card, sound settings, latency calibration
  'menu.select': '选曲',
  'lib.badge.builtin': '自带',
  'lib.badge.embedded': '内置文件',
  'lib.badge.file': '导入',
  'lib.click.100': '节拍练习 · 慢',
  'lib.click.128': '节拍练习 · 快',
  'lib.untitled': '无题',
  'lib.added': '「{0}」已加入曲库',
  'lib.known': '「{0}」已经在曲库里了',
  'lib.err.decode': '这个文件打不开：浏览器解不了它的格式。换成 mp3、m4a、ogg、wav 或 flac 试试。',
  'lib.err.big': '文件太大了（超过 512 MB）。', // [play] 8
  'lib.err.long': '曲子很长（超过 12 分钟）：只用前 12 分钟。', // [play] 8
  'lib.err.quota': '浏览器存储满了：谱面已保存，但下次打开要重新选一次这个音频文件。',
  'lib.err.missing': '「{0}」的音频不在本机了：请把这个文件再拖进来一次。',
  'lib.err.load': '这首曲子现在放不了。',
  'library.err.short': '曲子太短了：不到 20 秒，撑不起一场对局。', // [play 7b]
  'library.err.silent': '这个文件里听不到声音。', // [play 7b]
  'library.err.big': '文件太大了（超过 512 MB）。', // [play 7b]
  'library.err.cancelled': '已取消，这首没有加入曲库。', // [play] 8
  'library.warn.long': '「{0}」超过 12 分钟：对局只用前 12 分钟。', // [play 7b]
  'lib.stage.read': '正在读取',
  'lib.stage.decode': '正在解码',
  'lib.stage.analyse': '正在聆听',
  'lib.stage.done': '听完了',
  'select.title': '选曲台',
  'select.lead': '每一首曲子都是一局。踩着拍子来的弹，踩着拍子还回去。',
  'select.add': '从本机选曲子…',
  'select.drop': '或把音频文件拖到窗口的任何地方',
  'select.keeper': '守铃人',
  'select.difficulty': '难度',
  'select.diff.easy': '轻松',
  'select.diff.normal': '寻常',
  'select.sky': '天色',
  'select.sky.auto': '随曲',
  'select.sky.night': '夜',
  'select.sky.day': '昼',
  'select.sky.dawn': '晨',
  'select.sky.dusk': '昏',
  'select.start': '入场',
  'select.back': '返回',
  'select.free': '散板',
  'select.bpm': '{0} 拍/分',
  'select.empty': '曲库是空的',
  'select.needfile': '需重新选择文件',
  'select.first': '首次选中时聆听',
  'select.remove': '移出曲库',
  'select.pieces': '曲目',
  'songresult.eyebrow': '一曲终了',
  'songresult.miao': '妙',
  'songresult.zhun': '准',
  'songresult.combo': '最长连拍',
  'songresult.again': '再来一次',
  'songresult.another': '换一首',
  'songresult.world': '回到群岛',
  'praise.harmony': '三支曲都是和——风铃替你记住了这一夜。',
  'praise.clean': '一拍不差。这支曲子被你接得严丝合缝。',
  'praise.good': '踩上了拍子，弹幕就成了伴奏。',
  'praise.ok': '曲子走完了。下一次，试试在拍点上按射击。',
  'gate.ask': '凝神，请守铃人换一首曲子',
  'settings.master': '总音量',
  'settings.music': '音乐',
  'settings.sfx': '音效音量',
  'settings.latency': '声音延迟（毫秒）',
  'settings.calibrate': '校准',
  'settings.timeLock': '天色',
  'settings.time.auto': '随时间',
  'settings.shake': '镜头震动', 'settings.near': '站着时的镜头', 'settings.near.near': '近', 'settings.near.mid': '中', 'settings.near.far': '远',
  'settings.flash': '闪烁',
  'calib.title': '延迟校准',
  'calib.body': '听着节拍，在每一下上按任意键或点一下这里。先听四拍，再按十六拍。',
  'calib.count': '{0} / 16',
  'calib.done': '量好了：{0} 毫秒。',
  'calib.fail': '按到的拍子太少了，再试一次。',
  'calib.cancel': '取消',
  'calib.needsound': '先在设置里打开声音。',
  // [feel] the rhythm HUD (src/ui/rhythm.js)
  'rhythm.miao': '妙', 'rhythm.zhun': '准', 'rhythm.san': '散',
  'rhythm.harmony': '和鸣', 'rhythm.bars': '余 {0} 小节', 'rhythm.afterglow': '余韵', 'rhythm.combo': '连拍',
  'rhythm.card': '{0} 拍/分', 'rhythm.free': '散板', 'rhythm.move': '一二三',
  'rhythm.aria': '节拍环',
  // [ways] the ways through the world: gates, 鹊桥, 月阶, 广寒, 织风 (src/sim/sim.js, region files)
  'place.gate.pillars': '风袋口', 'place.gate.ridge': '雾垭', 'place.gate.maple': '题叶溪', 'place.gate.vista': '月前天',
  'place.magpie': '鹊桥', 'place.moonstair': '月阶', 'place.moon': '广寒',
  'way.magpie': '南天飞来了喜鹊，一只衔着一只，在云梯田和紫藤古桥之间搭起了一道桥。',
  'way.moonstair': '二十四枚铃都响了。望月台的鸟居里，有一级一级的光往月亮上去。',
  'way.moon': '广寒到了。这里冷，也静，桂树的影子落在脚边。',
  'way.weave.open': '风开始记路了。从一枚响过的铃，一口气飞到另一枚。',
  'way.weave': '你飞过的那条路，风替你留下了。',
  // [east] 镜原 · 霜晶原 · 广寒 (src/world/regions/mirror.js frost.js moon.js)
  'place.mirror.plain': '镜原', 'place.mirror.tower': '盐塔', 'place.gate.mirror': '衔枝岸',
  'place.frost.crater': '霜晶原', 'place.frost.birch': '岳桦屿', 'place.gate.frost': '霜湖心',
  'place.gate.moon': '桂影', // [duelsC] 嫦娥's duet: the air over the hall and the cassia
  'note.mirror.sky': '低头看，天在脚下；抬头看，天也在。',
  'note.mirror.salt': '水底的盐结成六角，像谁一格一格铺过。',
  'note.mirror.tower': '只有这座盐塔够高，铃挂在它的帽檐底下。',
  'note.mirror.rim': '那只鸟每飞出去一回，海就浅了一根树枝。',
  'note.mirror.lamps': '灯浮在水上，水里也浮着灯。',
  'note.frost.lake': '湖心不冻。冰从岸边往里长，长到一半就停了。',
  'note.frost.birch': '岳桦都朝一边弯着，风是从另一边来的。',
  'note.frost.fall': '湖水从北边的缺口出去，落进云里，再也不结冰。',
  'note.frost.tooth': '最高的那颗牙上，雪站不住，铃站得住。',
  'note.frost.spring': '雪地里有一眼温泉，白气往上走，风也跟着往上走。',
  'note.moon.tree': '斧痕总是差一点就合上。',
  'note.moon.view': '从这里往下看，响过的地方都亮着。',
  'note.moon.still': '水不动的时候，月亮就落在里面。', // [moon]
  'note.moon.herbs': '一畦药草，每一棵都被尝过。', // [moon]
  'note.moon.door': '门是圆的，正好装下一轮月亮。', // [moon]
  // [west] 紫藤古桥 · 浮灯集 (src/world/regions/wisteria.js lanterns.js)
  'place.wisteria.head': '桥头', 'place.wisteria.pool': '镜藤', 'place.wisteria.hall': '无顶殿', 'place.wisteria.loom': '织云台', 'place.wisteria.end': '桥尾',
  'place.wisteria.gate': '断河', // [west]
  'note.wisteria.head': '这桥是人一块一块垒的，为了让她走到东边去。', // [west]
  'note.wisteria.cut': '断口齐得像刀切，不像塌的。是有人从上面划了一道。', // [west]
  'note.wisteria.hall': '屋顶没了以后，藤就替它当了屋顶。', // [west]
  'note.wisteria.loom': '她织一年，只等一个晚上，喜鹊来把缺口补上。', // [west]
  'note.wisteria.vine': '藤不知道桥断了，还是一年一年往对岸爬。', // [west]
  'place.lanterns.town': '浮灯集', 'place.lanterns.square': '灯树坪', 'place.lanterns.tea': '不夜茶寮', 'place.lanterns.gate': '灯下', // [west]
  'note.lanterns.quay': '集上早没人了，灯还是每晚一盏一盏自己亮。', // [west]
  'note.lanterns.tree': '灯树上每一盏，都是一个说好要回来的客人。', // [west]
  'note.lanterns.stilt': '房子一间比一间往外探，都想先看见来船。', // [west]
  'note.lanterns.back': '背面的人家不挂灯。他们说，这边不会有人来。', // [west]
  // ---- [life] creatures: names (journal, first sight) and the line said the first time one is seen ----
  'life.crane': '鹤', 'life.bluebird': '青鸟', 'life.paper': '纸鹤', 'life.kite': '鸢', 'life.finch': '山雀', 'life.egret': '白鹭', // [life]
  'life.deer': '鹿', 'life.fox': '狐', 'life.hare': '雪兔', 'life.squirrel': '松鼠', 'life.cat': '猫', 'life.koi': '锦鲤', 'life.frog': '蛙', 'life.kun': '鲲', // [life]
  'life.seen.crane': '一行鹤从月亮前面过去，谁也没回头。', // [life]
  'life.seen.bluebird': '一只青鸟停在前面，等你跟上。它知道还没响的铃在哪。', // [life]
  'life.seen.paper': '纸鹤跟着你的尾风飞了一段，又回去了。', // [life]
  'life.seen.kite': '上升气流里，鸢一圈一圈不用扇翅膀。', // [life]
  'life.seen.finch': '草里惊起一群山雀。', // [life]
  'life.seen.egret': '白鹭站在水田里，一条腿。', // [life]
  'life.seen.deer': '鹿抬起头看你，耳朵转了一下。', // [life]
  'life.seen.fox': '山门边有只狐狸，看了你一眼，走开几步，又回头。', // [life]
  'life.seen.hare': '雪地上的兔子，不动的时候就是一团雪。', // [life]
  'life.seen.squirrel': '松鼠顺着树干绕到背面去了。', // [life]
  'life.seen.cat': '屋顶上的猫，头跟着你转。', // [life]
  'life.seen.koi': '池里的锦鲤，你一掠过就散开。', // [life]
  'life.seen.frog': '扑通一声，荷叶上的蛙不见了。', // [life]
  'life.seen.kun': '云海底下有一道很长的影子。它浮上来的时候，背比岛还长。', // [life]
  'life.kun.ride': '贴着鲲背飞，它呼出的风托着你。', // [life]
  // ---- [ui] round 6d: the interface's words (title, HUD, cards, settings, teaching, photo, touch) ----
  'menu.journal': '行记', 'touch.map': '图', 'touch.journal': '记', 'touch.photo': '影', 'touch.pause': '歇', // [ui]
  'hud.alt.u': '米', 'hud.speed.u': '米/秒', 'toast.place': '初到', 'toast.weave': '两铃之间织起了一道风', 'toast.kun': '鲲背上的风托住了你', // [ui]
  'settings.part.look': '画面', 'settings.part.sound': '声音', 'settings.part.ctl': '操作', // [ui]
  'settings.calm': '减少动态', 'settings.text': '文字大小', 'settings.text.std': '标准', 'settings.text.big': '大', // [ui]
  'settings.sheet': '#鼠标|mV=左右转弯，上下升降|mL=往前飞 · 停|mL=对决里踩拍，按住射击|mR=按住凝神，和人说话|mW=闪避|mM=摇铃|#键盘|W A S D=飞行|W W=连按两下，一直飞|空格 C=升 · 降|↑ ↓ ← →=转向|Z L=射击 · 踩拍|J K=对决里也是踩拍|Shift=凝神|X=闪避|E=摇铃|Q K=换折纸 · 折谱|M J=地图 · 行记|P=拍照|Esc=暂停 · 退回|#手柄|左摇杆=飞行|右摇杆=转向|A B=升 · 降|RT=射击|LT=凝神|X Y=闪避 · 摇铃|Start=暂停|Back=地图|#触屏|左下圆=摇杆|射 闪=射击 · 闪避|慢=凝神|升 降=升降|铃=摇铃|拖动画面=转向', // [ui]
  'pause.eyebrow': '卷', 'photo.title': '拍照', 'photo.hour': '时辰', 'photo.fov': '视野', 'photo.dist': '远近', 'photo.hide': '隐去旅人', 'photo.roll': '倾侧', 'photo.focus': '景深', 'photo.frame': '画框', 'photo.frame.none': '无', 'photo.frame.gold': '白边', // [ui]
  'photo.save': '存图', 'photo.saved': '已存：{0}', 'photo.back': '回去', 'photo.keys': '拖动 环绕 · 滚轮 远近 · 右键拖 视野 · Q E 倾侧 · H 隐去 · Esc 回去', // [ui]
  'teach.move': '飞行', 'teach.climb': '升降', 'teach.look': '转向', 'teach.ride': '一直向前 — 乘风', 'teach.skim': '贴着没响过的铃飞过去', 'teach.loop': '乘着风，绕花丛飞一圈', 'teach.focus': '凝神 — 慢下来，听它说', // [ui]
  'teach.map': '看地图', 'teach.gate': '飞近这道门，守铃人就来和你对曲', 'teach.pick': '在门前按住凝神 — 自己挑一首曲子', 'teach.shoot': '射击', 'teach.strike': '环合上的一刻按 — 踩拍', // [ui]
  'teach.or': '或', 'teach.cancel': '按住射击 — 把飞来的轻弹打掉', 'teach.skimhit': '乘着风，贴着对手身边飞过去', 'teach.ring': '乘风绕一圈，把轻弹圈起来', 'teach.bomb': '摇铃 — 身边的弹全散开', 'teach.hold': '按住', // [ui]
  'rhythm.encore': '循音', // [ui] the encore's stretch of the track line
  'ui.fall': '风托住了你。', 'ui.music.local': '你放进来的音乐只在这台机器上分析，不会上传。', // [ui]
  // ---- [atlas] round 6d: the chart, the journal 行记, the stage door, the result scroll, the ending ----
  'map.legend.1': '青铃 · 响过的风铃；青线 · 风道', 'map.legend.2': '朱印 · 守铃人，旁边三格是三支曲的印', 'map.legend.3': '小笺 · 读过的风笺；圆点 · 见过的人', // [atlas]
  'map.legend.show': '图例', 'map.heading.north': '北在上', 'map.heading.up': '随身转', 'map.close.short': '收起', 'map.fit': '全图', 'map.here': '回到身边', // [atlas]
  'map.keys': '方向键移动 · ＋ − 缩放 · 0 全图 · 回车回到身边 · M 收起', 'map.slip.rang': '{0} 初响', 'map.slip.unknown': '还不知道何时响的', // [atlas]
  'map.slip.met': '见过', 'map.slip.won': '对过曲', 'map.slip.row': '这一路灯都点亮了', 'map.slip.course': '这条风径飞通了', 'map.slip.way': '这条路已经通了', 'map.slip.lane': '两铃之间的风道', 'map.slip.you': '你在这里', // [atlas]
  'journal.title': '行记', 'journal.tab.bells': '铃', 'journal.tab.notes': '笺', 'journal.tab.people': '人', 'journal.tab.creatures': '灵', 'journal.tab.music': '曲', // [atlas]
  'journal.close': '合上', 'journal.keys': '← → 翻页 · ↑ ↓ 卷动 · J 或 Esc 合上', // [atlas]
  'journal.bells.lead': '每一枚响过的铃，都记着它第一次响的时辰。', 'journal.bells.unrung': '还有 {0} 枚没响', 'journal.bells.unseen': '还有 {0} 片岛群没去过', 'journal.bells.none': '一枚铃也还没响。先往有青光的地方飞。', // [atlas]
  'journal.notes.lead': '系在枝头、鸟居和檐角的纸笺。这个世界的来历只写在这里。', 'journal.notes.blank': '空笺', 'journal.notes.none': '还没读到一张风笺。它们挂在高处，风一吹就响。', // [atlas]
  'journal.people.lead': '见过的人。他们说过的话，替你记在这里。', 'journal.people.none': '还没遇见谁。凝神靠近一个人，她会转头看你。', 'journal.people.left': '还有 {0} 位没见过', // [atlas]
  'journal.people.heard': '听过的话', 'journal.people.piece': '曲子：{0}', 'journal.people.rule': '对局的规矩', 'journal.people.counts': '妙 {0} · 准 {1} · 最长连拍 {2}', 'journal.people.notyet': '还没对过曲。', // [atlas]
  'journal.creatures.lead': '群岛上见过的生灵。没见过的，只留下一个影子。', 'journal.creatures.left': '还有 {0} 种没见过', // [atlas]
  'journal.music.lead': '听过的曲子。每一首都可以拿到选曲台上，请任何一位见过的守铃人来演。', 'journal.music.none': '还没完整听过一首曲子。', 'journal.music.with': '和 {0}', 'journal.music.plays': '演过 {0} 次', // [atlas]
  'journal.ending.again': '再看一次：二十四铃', 'journal.ending.moon': '再看一次：广寒', // [atlas]
  'journal.src.liezi': '出自《庄子·逍遥游》：列子御风而行，十五日而后反。', // [atlas]
  'journal.src.xiang': '出自《楚辞·九歌·湘夫人》；竹上泪斑的传说见晋人《博物志》。', // [atlas]
  'journal.src.luoshen': '出自曹植《洛神赋》：洛水之神，凌波微步。', // [atlas]
  'journal.src.xianyue': '本作原创：月门的守夜人，打更提灯，守着第一枚铃。', // [atlas]
  'journal.src.fengbo': '风神。《周礼》有祭风师之礼，《楚辞·离骚》里叫他飞廉。', // [atlas]
  'journal.src.shangui': '出自《楚辞·九歌·山鬼》：被薜荔兮带女罗，乘赤豹兮从文狸。', // [atlas]
  'journal.src.tiye': '出自唐人“红叶题诗”的故事，见范摅《云溪友议》等笔记：宫人题诗红叶上，随御沟流出。', // [atlas]
  'journal.src.zhinu': '出自《诗经·小雅·大东》与《古诗十九首·迢迢牵牛星》：天河边织云锦的人。', // [atlas]
  'journal.src.niulang': '出自《古诗十九首·迢迢牵牛星》与民间牛郎织女的故事：河汉清且浅，相去复几许。', // [atlas]
  'journal.src.huxian': '志怪里的狐，见《搜神记》《太平广记》狐类诸条：能化人形，开店待客。', // [atlas]
  'journal.src.jingwei': '出自《山海经·北山经》：炎帝少女溺于东海，化为精卫，常衔西山木石以填海。', // [atlas]
  'journal.src.qingnu': '出自《淮南子·天文训》：至秋三月，青女乃出，以降霜雪。', // [atlas]
  'journal.src.houyi': '出自《淮南子·本经训》：十日并出，羿上射十日。', // [atlas]
  'journal.src.wugang': '出自段成式《酉阳杂俎·天咫》：月中桂高五百丈，有人常斫之，树创随合，姓吴名刚。', // [atlas]
  'journal.src.yutu': '出自《楚辞·天问》“顾菟在腹”与汉乐府《董逃行》：月中白兔，长跪捣药。', // [atlas]
  'journal.src.change': '出自《淮南子·览冥训》：羿请不死之药于西王母，姮娥窃以奔月。', // [atlas]
  'journal.rule.xianyue': '护身的七盏更灯留着一个缺口，从缺口掠进去。', 'journal.rule.fengbo': '场上的阵风会改向：顺风快，逆风慢，轻弹跟着风拐弯。', // [atlas]
  'journal.rule.shangui': '雾里看不见远处的弹；铃波和尾流能把雾吹开几秒。', 'journal.rule.tiye': '红叶追着你的尾流走，飞得越快跟得越多，画环把它们还给她。', // [atlas]
  'journal.rule.zhinu': '丝线织成一张慢慢移动的网：乘着风能撞断，慢着碰上就算中弹。', 'journal.rule.huxian': '一半的弹是幻影，铃波和风环让真弹现形；三个她里只有一个是真的。', // [atlas]
  'journal.rule.jingwei': '镜面把每颗落石映成一颗从下方升起的倒影；她太快，只能圈住。', 'journal.rule.qingnu': '冰弹停在空中结成冰晶，既是掩体也是障碍。', // [atlas]
  'journal.rule.houyi': '箭极快，但先有瞄准线；九个太阳绕场，从日冕的缺口掠过去。', 'journal.rule.change': '不是对决，是一支二重奏：月相轮转，和她把曲子一起飞完。', // [atlas]
  'select.door': '登台', 'select.keeper.lead': '守铃人的规矩，你的曲子', 'select.keeper.unmet': '尚未相见', 'select.keeper.hour': '{0}的天色', 'select.step.piece': '一 · 选曲', 'select.step.keeper': '三 · 请人', // [atlas]
  'select.next': '下一步', 'select.prev': '上一步', 'select.privacy': '曲子只留在这台设备上：在这里聆听、在这里保存，不发往任何地方。', 'select.keys': '↑ ↓ 选曲 · ← → 请人 · 回车入场 · 打字找曲 · 按住 Delete 移出 · Esc 返回', 'select.hold': '凝神，请对方换一首曲子', // [atlas]
  'select.sky.own': '本来的时辰', 'select.encore': '循音', // [atlas]
  'calib.why': '耳机、蓝牙和显示器都会让声音晚到一点。按二十下，弹幕就踩在你听见的拍子上。', // [atlas]
  'result.miao': '妙', 'result.zhun': '准', 'result.combo': '最长连拍', 'result.new': '新', 'result.again': '再来一次', 'result.another': '换一首', 'result.world': '回到群岛', // [atlas]
  'result.newmeet': '初次相见，已记入行记', 'result.firsthe': '第一个“和”', 'result.better': '比上次好', 'result.encore': '循音', // [atlas]
  'result.line.harmony': '三支都和。这一曲我记住了。', 'result.line.break': '破得干净。下回我换个曲子。', 'result.line.pass': '曲子走完了，你还在。这就够了。', // [atlas]
  'ending.skip': '按住任意键跳过', 'ending.continue': '继续旅行', 'ending.title': '二十四铃', 'ending.moon.title': '广寒', // [atlas]
  'ending.flown': '你飞了 {0}，过了 {1} 个昼夜。', 'ending.bells': '二十四枚风铃都响过了。', 'ending.notes': '读了 {0} 张风笺，见了 {1} 位旧人。', 'ending.seals': '对过的曲子里，有 {0} 个和、{1} 个破、{2} 个过。', // [atlas]
  'ending.close': '结界亮满了。风会记得你飞过的路，铃会替你守着这些岛。', 'ending.moon.line': '她说：“去吧。灯还亮着，路也还在。”', // [atlas]
  'journal.bell.bamboo': '青竹渡', 'journal.bell.pond': '月影池', 'journal.bell.tower': '高风台', 'journal.bell.pillars.crown': '柱冠', 'journal.bell.pillars.bridge': '石桥底', 'journal.bell.pillars.floor': '柱林深处', // [atlas]
  'journal.bell.ridge.fall': '云瀑里', 'journal.bell.ridge.flyrock': '飞来石下', 'journal.bell.ridge.crevice': '石隙', 'journal.bell.maple.bridge': '廊桥下', 'journal.bell.maple.fall': '瀑布后', 'journal.bell.maple.rock': '溪石上', // [atlas]
  'journal.bell.wisteria.arch': '藤拱', 'journal.bell.wisteria.tunnel': '藤洞', 'journal.bell.lanterns.finial': '檐角', 'journal.bell.lanterns.stilts': '吊脚楼下', 'journal.bell.terraces.sluice': '水闸', 'journal.bell.terraces.hamlet': '晒谷坪', // [atlas]
  'journal.bell.terraces.lip': '田埂下', 'journal.bell.vista': '鸟居中', 'journal.bell.mirror.torii': '水上鸟居', 'journal.bell.mirror.tower': '盐塔', 'journal.bell.frost.cave': '冰窟', 'journal.bell.frost.tooth': '冰牙', // [atlas]
  'ending.minutes': '{0} 分钟', 'ending.hours': '{0} 小时 {1} 分', 'ending.seal': '铃', // [atlas]
  // [ui2] round 7b: the save is never lost quietly
  'save.seal': '存', 'save.backup': '旧存档读不了：已原样另存一份，没有覆盖。从头飞也不会丢掉它。', 'save.migrated': '存档来自旧版本：已经换成新的格式，旧的另存了一份。', // [ui2]
  'save.othertab': '这段旅程在另一个窗口里也开着：这里先不再自动保存，免得互相覆盖。', 'save.exported': '行记已导出成一个文件。', 'save.imported': '行记已导入，从那里接着飞。', // [ui2]
  'save.import.json': '这个文件不是行记：读不出内容。', 'save.import.shape': '这个文件里没有旅程。是从这里导出的行记吗？', // [ui2]
  'settings.lang': '语言', 'settings.journey': '行记文件', 'settings.export': '导出', 'settings.import': '导入', // [ui2]
  // [ui2] round 7b: the lessons and the journal's verbs
  'teach.aim': '按住凝神 — 慢下来，对准对手', 'teach.dash': '闪 — 一下子穿过去', // [ui2]
  'journal.verbs': '四个动作', 'journal.verb.skim': '掠', 'journal.verb.loop': '环', 'journal.verb.focus': '凝', 'journal.verb.strike': '拍', // [ui2]
  'journal.verb.skim.how': '乘风时从它身边高速擦过：敲响风铃，对决里是掠击。', 'journal.verb.loop.how': '乘风绕一圈，让尾流首尾相接：圈住的轻弹都归你。', // [ui2]
  'journal.verb.focus.how': '按住凝神：慢下来，镜头对准眼前的人、风笺或对手。', 'journal.verb.strike.how': '对决里踩着拍子按射击：荡开一圈音波，把轻弹拍回去。', // [ui2]
  // [ui2] round 7b: the stage door's second half, the piece's picture, the list at sixty pieces
  'select.search': '找一首…', 'select.sort': '排序', 'select.sort.order': '次序', 'select.sort.name': '曲名', 'select.sort.len': '长短', 'select.sort.tempo': '快慢', 'select.sort.last': '最近', // [ui2]
  'select.bring': '带一首自己的曲子', 'select.step.bring': '二 · 带一首来', 'select.drop.line': '把你的曲子放在这里，它就成了一局。', // [ui2]
  'select.wait': '排在后面，等前一首听完。', 'select.cancel': '取消', 'select.fold': '收起', // [ui2]
  'select.stage.decode': '解码', 'select.stage.analyse': '听拍', 'select.stage.store': '入册', // [ui2]
  'select.stage.decode.line': '正在把文件解成声音……', 'select.stage.analyse.line': '正在听它的拍子和起伏 · {0}%', 'select.stage.store.line': '正在写进曲库……', // [ui2]
  'select.err.short': '这首不到二十秒，撑不起一局。换一首长些的吧。', 'select.err.long': '曲子很长：取了前十二分钟，够一局了。', // [ui2]
  'select.err.silent': '这首里听不到声音。是空白的音轨吗？换一首试试。', 'select.err.decode': '这个浏览器读不了这种文件。换成 mp3、m4a、ogg、wav 或 flac 再试。', // [ui2]
  'select.err.quota': '这台设备的存储满了：这次能玩，下次打开要再选一次这个文件。', 'select.err.big': '文件超过 512 MB，太大了。剪短些或换个格式再来。', // [ui2]
  'select.added': '已入册。选中它，就能入场。', 'select.known': '这首已经在曲库里了。', // [ui2]
  'select.free.short': '自由拍', 'select.free.line': '自由拍：守铃人会跟着这首曲子的呼吸。', 'select.key.major': '{0} 大调', 'select.key.minor': '{0} 小调', // [ui2]
  'select.mv.1': '一', 'select.mv.2': '二', 'select.mv.3': '三', 'select.mv.lens': '三段 {0} / {1} / {2}', // [ui2]
  'select.sec.calm': '静', 'select.sec.build': '起', 'select.sec.peak': '烈', 'select.sec.break': '歇', // [ui2]
  'select.exp.quiet': '开头安静', 'select.exp.hot': '一开头就烈', 'select.exp.even': '开头不紧不慢', 'select.exp.peak.early': '前段最烈', 'select.exp.peak.mid': '中段最烈', 'select.exp.peak.late': '越往后越烈', // [ui2]
  'select.exp.breath': '中间有一口喘息', 'select.exp.join2': '{0}，{1}。', 'select.exp.join3': '{0}，{1}，{2}。', // [ui2]
  'select.first.long': '还没听过这首：第一次入场时再听它的拍子。', 'select.none': '没有找到这样的曲子。', // [ui2]
  'select.group.0': '自带 · {0}', 'select.group.1': '内置 · {0}', 'select.group.2': '你带来的 · {0}', // [ui2]
  'select.remove.how': '按住不放，移出曲库', 'select.removed': '已移出「{0}」。', 'select.undo': '撤回', // [ui2]
  'select.bytes.0': '不到 1 KB', 'select.bytes.kb': '{0} KB', 'select.bytes.mb': '{0} MB', 'select.bytes.gb': '{0} GB', // [ui2]
  'select.usage': '你带来的 {0} 首曲子占了 {1}。', 'select.usage.free': '这台设备还能放约 {0}。', // [ui2]
};
// [ui2] 7b: the language — 'zh' (default) or 'en' (settings.lang, read once at load; changing it reloads the page)
let lang = 'zh';
try { const st = root.document && root.localStorage && JSON.parse(root.localStorage.getItem('windbell.settings.v1') || '{}'); if (st && st.lang === 'en') lang = 'en'; } catch (e) { /* zh */ }
try { const m = root.document && /[?&]lang=(en|zh)\b/.exec(root.location.search); if (m) lang = m[1]; } catch (e) { /* no address */ } // ?lang=en: a link that opens in English
if (lang === 'en' && root.document) root.document.documentElement.lang = 'en'; // style.css html[lang=en]: Latin spacing
function t(key, ...args) {
  const s = (lang === 'en' && root.WB.textEn && root.WB.textEn[key] !== undefined) ? root.WB.textEn[key] : zh[key];
  return s === undefined ? key : s.replace(/\{(\d)\}/g, (_, i) => (args[i] === undefined ? '' : typeof args[i] === 'string' ? name(args[i]) : String(args[i]))); // [guide] a name out of the world's data in an English sentence is an English name
}
/** A name from the world's own data (a place, a person, a tune, a song like 初更「萤雪回廊」) in the page's language. */
function name(s) {
  const N = lang === 'en' && root.WB.textEnNames; if (!N || !s) return s || '';
  if (N[s]) return N[s];
  const m = /^(.+?)「(.+)」$/.exec(s); if (m) return (N[m[1]] || m[1]) + ' · ' + (N[m[2]] || m[2]);
  return s.includes(' · ') ? s.split(' · ').map((q) => N[q] || q).join(' · ') : s;
}
WB.text = { t, name, table: zh, add: (more) => Object.assign(zh, more), lang: () => lang }; // [ui2] lang()
})(typeof globalThis !== 'undefined' ? globalThis : this);
