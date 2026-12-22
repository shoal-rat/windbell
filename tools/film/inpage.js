// What the film needs inside the page: her hands (input), the eye (camera), the encoder, and a list of what sounded.
window.__film = window.__film || (() => {
  const F = { input: {}, cam: null, each: null, log: [], at: 0, fps: 60, enc: null, out: [] }, V = WB.view, I = WB.input, C = WB.camera, camUp = C.update, read = I.read;
  const idle = { forward: 0, right: 0, up: 0, look: 0, lookUp: 0, mouseX: 0, mouseY: 0, manualLook: false, focus: false, shoot: false, dash: false, bomb: false, strikeMs: -1 };
  I.read = function () { return F.live ? read.call(I) : Object.assign({}, idle, F.input); };
  const eye = { x: 0, y: 0, z: 0 };
  C.update = function (st, sim, ui, dt, cam, frame) { const r = camUp.apply(C, arguments); if (F.cam) F.cam(cam, sim, dt, frame); return r; };
  /** The eye at e looking at p: fov in degrees, roll in degrees. */
  F.look = (cam, ex, ey, ez, tx, ty, tz, fov, roll) => { const dx = tx - ex, dy = ty - ey, dz = tz - ez, l = Math.hypot(dx, dy, dz) || 1, yaw = Math.atan2(dx, dz), pitch = Math.asin(Math.max(-1, Math.min(1, dy / l))), cp = Math.cos(pitch), sp = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), f = cam.fwd, r = cam.right, u = cam.up;
    cam.eye[0] = ex; cam.eye[1] = ey; cam.eye[2] = ez; f[0] = sy * cp; f[1] = sp; f[2] = cy * cp; const rx = cy, rz = -sy, ux = f[1] * rz, uy = f[2] * rx - f[0] * rz, uz = -f[1] * rx, k = (roll || 0) * Math.PI / 180, c = Math.cos(k), s = Math.sin(k);
    r[0] = rx * c + ux * s; r[1] = uy * s; r[2] = rz * c + uz * s; u[0] = ux * c - rx * s; u[1] = uy * c; u[2] = uz * c - rz * s; cam.yaw = yaw; cam.pitch = pitch; cam.roll = k; if (fov) cam.fov = fov * Math.PI / 180; };
  F.reset = (o) => { Object.assign(F, o); { const x = !o.title && window.__wb && __wb.sim && __wb.sim(); if (x && x.phase && x.phase !== 'explore' && WB.duel.retreat) { WB.duel.retreat(x); x.events.length = 0; } } F.input = {}; F.cam = null; F.each = null; F.live = false; if (V.q) V.q.maxPixels = o.px + 10; if (V.share !== undefined) V.share = 1; V.resize && V.resize(); document.body.classList.toggle('shot', !o.dom && !o.title); if (!o.title) __wb.hud(!!o.dom); if (!document.getElementById('filmcss')) { const y = document.createElement('style'); y.id = 'filmcss'; y.textContent = '.qa{display:none!important}'; document.head.append(y); } __wb.freeze(false); return 1; };
  // what sounded, with a small picture of the moment, so that it can be rendered again without a sound card
  const A = WB.audio, onEv = A.onEvent; if (onEv) A.onEvent = function (ev, sim) { const p = sim && sim.p, d = sim && sim.duel; F.log.push({ t: +F.at.toFixed(4), ev, p: p ? [p.pos.x, p.pos.y, p.pos.z, p.yaw, p.res || 0].map((v) => +(+v).toFixed(2)) : 0, ph: sim && sim.phase, d: d ? { k: d.keeper, song: d.song, st: d.state } : 0 }); return onEv.apply(A, arguments); };
  const sfx = A.sfx; if (sfx) A.sfx = function (n, o) { let q = null; try { q = o ? JSON.parse(JSON.stringify(o)) : null; } catch (e) { q = null; } F.log.push({ t: +F.at.toFixed(4), sfx: n, o: q }); return sfx.apply(A, arguments); };
  F.open = async () => { F.out = []; F.idx = []; F.dead = null; F.enc = new VideoEncoder({ output(c) { const a = new Uint8Array(c.byteLength); c.copyTo(a); F.out.push(a); F.idx.push([a.length, c.type === 'key' ? 1 : 0]); }, error(e) { console.error('encoder', e); F.dead = e.message; } });
    const cfg = { codec: 'hev1.1.6.L156.B0', width: F.w, height: F.h, bitrate: F.mbps * 1e6, framerate: F.fps, hardwareAcceleration: 'prefer-hardware', latencyMode: 'quality', hevc: { format: 'annexb' } }; const ok = await VideoEncoder.isConfigSupported(cfg); if (!ok.supported) throw new Error('encoder: no ' + cfg.codec); F.enc.configure(cfg); return 1; };
  const b64 = () => { const n = F.out.reduce((s, a) => s + a.length, 0); if (!n) return ''; const u = new Uint8Array(n); let o = 0; for (const a of F.out) { u.set(a, o); o += a.length; } F.out = []; let s = ''; for (let i = 0; i < n; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  /** n pictures; each picture = 60 / fps steps of the world. */
  F.run = async (n, rec, i0) => { const sub = Math.round(60 / F.fps) || 1; for (let i = 0; i < n; i++) { for (let k = 0; k < sub; k++) { F.at = (i0 + i) / F.fps + k / 60; if (F.each) F.each(F.at, i0 + i); __clock.step(1000 / 60); }
      if (rec) { const cv = document.querySelector('canvas#view') || document.querySelector('canvas'); if (F.dead) throw new Error(F.dead); const vf = new VideoFrame(cv, { timestamp: Math.round((i0 + i) * 1e6 / F.fps), duration: Math.round(1e6 / F.fps) }); F.enc.encode(vf, { keyFrame: (i0 + i) % 60 === 0 }); vf.close(); while (F.enc.encodeQueueSize > 6) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } }
    return rec ? b64() : ''; };
  F.close = async () => { await F.enc.flush(); F.enc.close(); F.enc = null; return b64(); };
  return F;
})();
