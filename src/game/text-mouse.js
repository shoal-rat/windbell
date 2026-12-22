/* WB.text — the words of the mouse and of the streaks at speed, both languages side by side. `.m` = the line said to a hand on the mouse
   (WB.teach takes `<key>.m` before `<key>` when WB.input.device() is 'mouse'). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const L = {
  'settings.mouse': ['鼠标', 'Mouse'],
  'settings.mouse.stick': ['往哪推，往哪飞', 'Push to steer'],
  'settings.mouse.look': ['挪多少，转多少', 'Turn as far as you move'],
  'settings.mouse.drag': ['左键拖着转，右键踩拍', 'Left drag turns, right is the beat'],
  'settings.sheet.drag': ['#鼠标|mL=按住拖动，转向|mR=踩拍，按住射击', '#Mouse|mL=Hold and drag: turn|mR=The beat; hold to fire'], // in place of the mouse part of settings.sheet
  'settings.blur': ['动态模糊', 'Motion blur'],
  'settings.blur.1': ['标准', 'Standard'], 'settings.blur.05': ['弱', 'Light'], 'settings.blur.0': ['关', 'Off'],
  'mouse.L': ['鼠标左键', 'Left mouse button'], 'mouse.R': ['鼠标右键', 'Right mouse button'], 'mouse.M': ['按下滚轮', 'Press the wheel'],
  'mouse.W': ['拨一下滚轮', 'Flick the wheel'], 'mouse.V': ['移动鼠标', 'Move the mouse'],
  'teach.move.m': ['点一下往前飞，再点一下停', 'Click to fly ahead, click again to stop'],
  'teach.climb.m': ['飞起来以后，往上推就升，往下推就降', 'In flight, push it up to climb, down to dive'],
  'teach.look.m': ['往左右推就转弯，推得远，转得多', 'Push left or right to turn; push farther to turn more'],
  'teach.loop.m': ['乘着风，往一边接着推，绕花丛飞一圈', 'On the wind, keep pushing to one side: once round the flowers'],
  'teach.ring.m': ['往一边接着推，绕一圈，把轻弹圈起来', 'Keep pushing to one side: a circle gathers the light shots'],
  'teach.ride.m': ['别停，一直往前飞，就能乘上风', 'Don’t stop: keep flying ahead and you ride the wind'],
  'teach.aim.m': ['按住凝神 — 慢下来，鼠标怎么挪，人就怎么挪', 'Hold focus: you slow down, and the mouse moves you'],
};
const zh = {}, en = {}; for (const k in L) { zh[k] = L[k][0]; en[k] = L[k][1]; }
WB.text.add(zh); if (WB.textEn) Object.assign(WB.textEn, en);
})(typeof globalThis !== 'undefined' ? globalThis : this);
