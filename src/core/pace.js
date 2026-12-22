/* WB.pace — smooth motion first: the picture gives up a little sharpness before it gives up frames. Pure (tests/pace.test.cjs).
   make({share, target}) → p. p.add(ms, calm) takes the time since the last frame and returns 0, or the new share of the tier's pixels (one of STEPS)
   when it should change. calm = this is a good moment to try a sharper picture (not in a duel). p.reset(share) after a change of tier.
   Rules: 48 frames make a window; its mean without the four slowest (loading) is compared with the target of 17.9 ms (56 frames a second).
   Too slow → one step fewer pixels (at once in the first ten seconds, later after two windows in a row). Two steps that bring nothing mean
   that the pixels are not the cause (a display saving power, a busy processor) → back to where it began, and five minutes of rest.
   At the last step and still too slow for three windows → p.stuck: the shell takes the next lower tier.
   Well inside the target for 20 s → one step sharper; when that fails within half a minute the wait doubles, up to four minutes. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const STEPS = [1, 0.8, 0.64, 0.5, 0.4], WINDOW = 48, SETTLE = 24, WAIT = 20000, WAIT_MAX = 240000, REST = 300000;
function make(o) {
  o = o || {};
  const target = o.target || 17.9, buf = new Float32Array(WINDOW);
  const p = { STEPS, target, share: 1, mean: 0, i: 0, n: 0, skip: SETTLE, clock: 0, good: 0, bad: 0, wait: WAIT, rest: 0, before: 0, futile: 0, from: 0, upAt: -1e9, fast: false, stuck: false };
  const near = (s) => { let b = 0; for (let k = 1; k < STEPS.length; k++) if (Math.abs(STEPS[k] - s) < Math.abs(STEPS[b] - s)) b = k; return b; };
  const go = (i) => { p.i = i; p.n = 0; p.skip = SETTLE; p.good = p.bad = 0; return p.share = STEPS[i]; };
  p.reset = (share) => { p.wait = WAIT; p.rest = 0; p.futile = 0; p.before = 0; p.clock = 0; p.upAt = -1e9; p.stuck = false; return go(near(share || 1)); };
  p.add = (ms, calm) => {
    if (!(ms > 1) || ms > 400) { p.n = 0; p.skip = SETTLE; return 0; } // the window was away: start over
    p.clock += ms;
    if (p.rest > 0) { p.rest -= ms; return 0; }
    if (p.skip > 0) { p.skip--; return 0; }
    buf[p.n++] = ms; if (p.n < WINDOW) return 0;
    p.n = 0; let all = 0; for (const v of buf) all += v;
    const s = Float32Array.from(buf).sort(); let sum = 0; for (let k = 0; k < WINDOW - 4; k++) sum += s[k];
    const m = p.mean = sum / (WINDOW - 4);
    let odd = 0; for (const v of buf) if (Math.abs(v - 8.33) < 1.2 || Math.abs(v - 25) < 1.2) odd++; if (odd > 4) p.fast = true; // steps of 8.3 ms: a display of 120 Hz
    if (m > target) {
      p.good = 0; p.bad++;
      if (p.before) { if (m > p.before * 0.95) p.futile++; else p.futile = 0; if (p.futile >= 2) { const back = go(p.from); p.rest = REST; p.futile = 0; p.before = 0; return back; } if (!p.futile) p.from = p.i; p.before = 0; }
      if (p.i >= STEPS.length - 1) { if (p.bad >= 3 && !p.futile) p.stuck = true; return 0; }
      if (p.bad < (p.clock < 10000 ? 1 : 2)) return 0;
      if (p.clock - p.upAt < 30000) p.wait = Math.min(WAIT_MAX, p.wait * 2);
      if (!p.futile) p.from = p.i;
      p.before = m; const b = p.before; const r = go(p.i + 1); p.before = b; return r;
    }
    p.bad = 0; p.futile = 0; p.before = 0;
    if (m > target * 0.97) { p.good = 0; return 0; }
    p.good += all;
    if (p.good < p.wait || !calm || p.i === 0) return 0;
    if (p.fast && m * (1 + 0.8 * (STEPS[p.i - 1] / STEPS[p.i] - 1)) > target) return 0; // a fast display shows how much room is left: not enough
    p.upAt = p.clock; return go(p.i - 1);
  };
  p.reset(o.share); return p;
}
WB.pace = { make, STEPS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
