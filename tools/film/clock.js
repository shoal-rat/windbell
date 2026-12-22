// Injected before any script of the page: a clock that runs live while the world loads and frame by frame while it is filmed.
(() => {
  if (window.__clock) return;
  try { window.AudioContext = window.webkitAudioContext = undefined; } catch (e) { /* the beat must follow the virtual clock, never a real sound clock */ }
  const rNow = performance.now.bind(performance), rRaf = window.requestAnimationFrame.bind(window), rST = window.setTimeout.bind(window), rCT = window.clearTimeout.bind(window), D0 = Date.now() - rNow();
  let manual = false, vt = 0, shift = 0, id = 1 << 20; const rafs = new Map(), timers = new Map(), idles = new Map(), anims = new Map();
  let stepAt = 0; const now = () => (manual ? vt + (window.__clock && window.__clock.creep ? Math.min(window.__clock.creep, rNow() - stepAt) : 0) : rNow() - shift);   // creep: real time leaks in while a step runs, for work that is cut into slices by the clock
  performance.now = now; const RD = Date; RD.now = () => Math.floor(D0 + now());
  window.requestAnimationFrame = (f) => { const k = id++; rafs.set(k, f); if (!manual) rRaf(() => { const g = rafs.get(k); if (g && !manual) { rafs.delete(k); g(now()); } }); return k; };
  window.cancelAnimationFrame = (k) => { rafs.delete(k); };
  const arm = (k) => { const x = timers.get(k); if (x) x.real = rST(() => fire(k), Math.max(0, x.at - now())); };
  const fire = (k) => { const x = timers.get(k); if (!x || manual) return; if (x.every) { x.at = now() + x.every; arm(k); } else timers.delete(k); x.f(...x.a); };
  window.setTimeout = (f, ms = 0, ...a) => { if (typeof f !== 'function') return rST(f, ms); const k = id++; timers.set(k, { f, a, at: now() + (+ms || 0), every: 0 }); if (!manual) arm(k); return k; };
  window.setInterval = (f, ms = 0, ...a) => { const k = id++; timers.set(k, { f, a, at: now() + Math.max(4, +ms || 0), every: Math.max(4, +ms || 0) }); if (!manual) arm(k); return k; };
  window.clearTimeout = window.clearInterval = (k) => { const x = timers.get(k); if (x) { rCT(x.real); timers.delete(k); } else rCT(k); };
  const rIdle = window.requestIdleCallback && window.requestIdleCallback.bind(window);
  if (rIdle) { window.requestIdleCallback = (f, o) => { if (!manual) return rIdle(f, o); const k = id++; idles.set(k, f); return k; }; const rc = window.cancelIdleCallback.bind(window); window.cancelIdleCallback = (k) => { if (!idles.delete(k)) rc(k); }; }
  function css(ms) { // CSS animations and transitions follow the same clock
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished' || a.playState === 'idle') continue;
      let s = anims.get(a); if (!s) { s = { t: +a.currentTime || 0, r: a.playbackRate || 1 }; anims.set(a, s); try { a.pause(); } catch (e) { continue; } } else s.t += ms * s.r;
      const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
      try { if (s.t >= end) { anims.delete(a); a.finish(); } else a.currentTime = s.t; } catch (e) { anims.delete(a); }
    }
  }
  window.__clock = {
    hold() { if (manual) return; vt = rNow() - shift; manual = true; for (const x of timers.values()) rCT(x.real); css(0); },
    go() { if (!manual) return; shift = rNow() - vt; manual = false; for (const k of timers.keys()) arm(k); for (const [k, f] of [...rafs]) { rafs.delete(k); window.requestAnimationFrame(f); } for (const a of anims.keys()) { try { a.play(); } catch (e) { /* gone */ } } anims.clear(); },
    creep: 0,
    step(ms) { vt += ms; stepAt = rNow(); for (let n = 0; n < 400; n++) { let k0 = 0, at = Infinity; for (const [k, x] of timers) if (x.at <= vt && x.at < at) { at = x.at; k0 = k; } if (!k0) break; const x = timers.get(k0); if (x.every) x.at += x.every; else timers.delete(k0); try { x.f(...x.a); } catch (e) { console.error('timer', e); } }
      css(ms); const q = [...rafs]; rafs.clear(); for (const [, f] of q) f(vt); const il = [...idles.values()]; idles.clear(); for (const f of il) f({ didTimeout: false, timeRemaining: () => 8 }); return vt; },
    manual: () => manual, now,
  };
})();
