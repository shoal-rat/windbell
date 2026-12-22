// The film's time line: every shot begins on its picture, and ends where the next begins.
export const PART = [0, 23.33333, 66.9697, 91.9697, 144.2774], LEN = 194.6;
export function grid(shots, fps = 60) {
  const L = shots.map((s) => ({ s, id: s.id, at: PART[s.part - 1] + s.in })).sort((a, b) => a.at - b.at);
  for (const q of L) q.f0 = Math.round(q.at * fps);
  L.forEach((q, i) => { q.f1 = i + 1 < L.length ? L[i + 1].f0 : Math.round(LEN * fps); q.n = q.f1 - q.f0; });
  return L;
}
