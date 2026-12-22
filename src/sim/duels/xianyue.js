/* Keeper 弦月 — the night-watch of the moon gate (original character). She tells the watches of the night with a
   wooden clapper and carries a half-moon paper lantern. Light: firefly, snow · heavy: lantern (her watch-lanterns) +
   guardlantern (the seven that circle her in the third watch). One voice per movement: WB.perform calls it on the chart,
   so every wave lands on the music — her own piece, any metronome, or a stranger's song.
   Three movements, each teaching one rule of DESIGN §5, each still passable by plain focus-and-shoot play. */
(function (root) {
'use strict';
const WB = root.WB;
const { clamp } = WB.math;
const V = WB.perform.voices;

WB.bullets.add('guardlantern', { w: WB.bullets.HEAVY, r: 1.15, ttl: 1e9, color: '#ffd58a', shape: 'lantern' });

const flutter = { flutter: 1.2 }, flutter2 = { flutter: 1.6 };

WB.duel.define('xianyue', {
  name: '月门守夜人 · 弦月',
  gate: 'moongate',
  piece: 'xianyue', time: 0.02, bpm: 128, dur: 192,
  lines: {
    greet: '弦月：梆——梆——。夜还长，陪我把这三更打完吧。',
    bow: '弦月：这一更，算你赢了。听完它吧。',
    win: '弦月：五更天了。风铃响得真好听，月门为你开着。',
  },
  songs: [
    {
      // 初更: cones of light with a walking gap (mid), strings of snow (high), one slow lantern on the strong lows.
      // Lesson: light yields — ride the wind straight through and skim her; or strike on the beat and send them back.
      name: '初更「萤雪回廊」', color: '#79e2ff', hp: 22,
      hint: '轻的弹怕风：一直往前飞，乘起风就能撞开它们。',
      voice: {
        low: V.strong(0.8, V.aimed('lantern', { n: 1 })),
        mid: V.turn(V.cone('firefly', { n: 18, spread: 0.33, gapN: 9, gapW: 2, opt: flutter }), V.cone('snow', { n: 18, spread: 0.6, gapN: 9, gapW: 2, opt: flutter2 })),
        high: V.string('snow', { n: 3, swing: 0.1, opt: flutter }),
        sustain: V.curtain('snow', { cols: 7, rows: 4, spacing: 2.8, opt: flutter }),
        peak: V.peak(V.both(V.cone('firefly', { n: 20, spread: 0.33, gapN: 10, gapW: 2, opt: flutter }), V.cone('snow', { n: 20, spread: 0.65, gapN: 10, gapW: 2, opt: flutter2 })), { beats: 8, every: 2 }),
        calm: V.calm('firefly', { n: 2 }),
      },
    },
    {
      // 三更: telegraphed lantern lines that lock where you were (low), rings of snow (mid), firefly strings (high),
      // seven guard lanterns circling her with one gap. Lesson: heavy does not yield — dodge, take cover, ring a bell.
      name: '三更「朱雀追月」', color: '#ff718e', hp: 22,
      hint: '灯是重的，拍不掉。掠过响过的风铃，铃声会把它震碎。',
      guard: { kind: 'guardlantern', n: 7, gap: 1, r: 6, w: 0.9 },
      move(c, out) {
        const b = c.boss.pos, P = c.p.pos, dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1;
        const radial = clamp((d - 30) * 0.8, -10, 13), orbit = 3.5 + Math.sin(c.t * 0.5) * 3;
        out.x = dx / d * radial - dz / d * orbit; out.z = dz / d * radial + dx / d * orbit;
        out.y = clamp((P.y + 1.5 - b.y) * 1.2, -9, 9); // she reads your altitude: her plane (and the gap) stays near yours
      },
      voice: {
        low: V.strong(0.6, V.line('lantern', { n: 25, size: 4 })),
        mid: V.ring('snow', { n: 17, lifts: [0.12], gapN: 17, gapW: 3, tele: false, opt: { flutter: 1.4 } }),
        high: V.string('firefly', { n: 3, swing: 0.08 }),
        sustain: V.curtain('snow', { cols: 8, rows: 4, spacing: 2.6, opt: flutter }),
        peak: V.peak(V.both(V.line('lantern', { n: 25, size: 4 }), V.ring('snow', { n: 24, lifts: [-0.1, 0.25], gapN: 8, gapW: 2, tele: false, opt: flutter })), { beats: 8, every: 4 }),
        calm: V.calm('snow', { n: 2 }),
      },
    },
    {
      // 五更: lantern rings on three elevations (low, telegraphed), aimed fans of light (mid), strings (high); rung home
      // bells hold columns. Lesson: the whole combo — bell wave shatters the rings (铃碎), a loop gathers the shards (环收) into 风花 (花返).
      name: '五更「月下万灯」', color: '#f9ba6a', hp: 24, columns: true,
      hint: '掠过风铃，震碎灯环；再绕一圈，把碎片还给她。',
      voice: {
        low: V.strong(0.55, V.ring('lantern', { n: 66, lifts: [-0.38, 0.05, 0.44], wave: 0.12, gapN: 8, gapW: 1, nMin: 18 })),
        mid: V.turn(V.fan('firefly', { n: 10, spread: 0.76, rows: [-0.12, 0.13] }), V.fan('snow', { n: 10, spread: 0.76, rows: [-0.12, 0.13] })),
        high: V.string('firefly', { n: 4, swing: 0.07 }),
        sustain: V.curtain('snow', { cols: 9, rows: 4, spacing: 2.6, opt: flutter }),
        peak: V.peak(V.both(V.ring('lantern', { n: 72, lifts: [-0.38, 0.05, 0.44], wave: 0.12, gapN: 8, gapW: 1, nMin: 18 }), V.fan('snow', { n: 10, spread: 0.9, rows: [-0.15, 0.15] })), { beats: 8, every: 4 }),
        calm: V.calm('firefly', { n: 3 }),
      },
    },
  ],
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
