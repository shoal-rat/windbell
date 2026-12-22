// Where the sound of the film goes. Times are film seconds.
export const LEN = 194.6;
export const CUE = {
  songs: [{ id: 'wuxin', at: 0, db: -2.5 }, { id: 'chengfeng', at: 23.3333, db: 0.7 }, { id: 'denghui', at: 66.9697, db: -1.6 }, { id: 'shishan', at: 91.9697, db: 0.5 }, { id: 'shaodao', at: 144.2774, db: 1.0 }],
  fx: -5, out: 2.2,
  mute: ['quest', 'errand.new', 'errand', 'teach', 'ui.hover', 'ui.tick', 'region', 'day', 'quest.step', 'quest.next', 'quest.line', 'save'],
  gap: { 'lane.enter': 99, 'wind.up': 2, 'wind.down': 2 },
  shot: { v7: 0 },
  air: [[20.6, 23.33, 0.5, 260, 3800], [64.4, 66.97, 0.28, 300, 2600], [89.9, 91.97, 0.4, 240, 4200], [101.9, 104.28, 0.45, 260, 4600], [130.2, 131.97, 0.4, 5200, 500], [133.7, 135.05, 0.5, 260, 5200], [174.6, 177.0, 0.3, 240, 3000]],
  thud: [[23.33, 0.55], [104.28, 0.6], [135.05, 0.7], [91.97, 0.4]],
};
