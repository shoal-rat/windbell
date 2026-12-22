/* sky: the day as numbers (src/render/sky-day.js) — the sun's path, the key-light handoff without jumps, the table.
   Pure: loads sky-day.js alone (no GL). */
const assert = require('node:assert');
const path = require('node:path');
require(path.join(__dirname, '../src/gl/colour.js'));
require(path.join(__dirname, '../src/render/light-day.js'));
require(path.join(__dirname, '../src/render/sky-day.js'));
const D = globalThis.WB.skyDay;
const ok = (m) => console.log('  ✓ ' + m);
const deg = (r) => r * 180 / Math.PI;

// ---- the sun
{
  const s = {};
  D.sun(0.5, s); assert(Math.abs(deg(s.elev) - 55) < 0.01 && Math.abs(s.x) < 1e-9 && s.z < 0, 'noon: south at 55°');
  D.sun(0.25, s); assert(Math.abs(s.elev) < 1e-9 && s.x > 0.99, 'sunrise in the east');
  D.sun(0.75, s); assert(Math.abs(s.elev) < 1e-9 && s.x < -0.99, 'sunset in the west');
  D.sun(0.0, s); assert(s.y < -0.8 && s.z > 0, 'midnight: under the north');
  let night = 0, gold = 0, twi = 0; const N = 20000;
  for (let i = 0; i < N; i++) {
    D.sun(i / N, s); const e = deg(s.elev);
    if (e < 0) night++; if (e >= 0 && e < 10) gold++; if (e < 0 && e > -12) twi++;
  }
  assert(Math.abs(night / N - 0.5) < 0.002, 'night is half the day');
  const day = 1200;
  assert(gold / N * day / 2 > 45, 'golden hour (0–10°) lasts > 45 s each side: ' + (gold / N * day / 2).toFixed(1));
  assert(twi / N * day / 2 > 45, 'twilight (0…−12°) lasts > 45 s each side: ' + (twi / N * day / 2).toFixed(1));
  ok(`sun: east → south 55° → west; night ${(night / N * 100).toFixed(1)} %; golden hour ${(gold / N * day / 2).toFixed(0)} s, twilight ${(twi / N * day / 2).toFixed(0)} s per side`);
}

// ---- the handoff: no jump anywhere in the day (step 1/12000 day = 0.1 s of game time)
{
  const a = {}, b = {};
  const N = 12000;
  let maxDir = 0, maxCol = 0, maxSh = 0, maxRow = 0, swapAt = [];
  D.light(0, a);
  const snap = (o) => ({ dir: o.keyDir.slice(), col: o.keyColor.slice(), sh: o.shadow, sun: o.keyIsSun, fog: o.fog.slice(), zen: o.zen.slice(), sky: o.sky.slice() });
  let p = snap(a);
  for (let i = 1; i <= N; i++) {
    D.light(i / N % 1, b);
    const q = snap(b);
    const dd = Math.acos(Math.min(1, q.dir[0] * p.dir[0] + q.dir[1] * p.dir[1] + q.dir[2] * p.dir[2]));
    maxDir = Math.max(maxDir, dd);
    for (let k = 0; k < 3; k++) {
      // [light] round 5c: relative key step — ≤ 4 % of the stronger key of the two samples per 0.1 s (floor 0.02 absolute)
      maxCol = Math.max(maxCol, Math.abs(q.col[k] - p.col[k]) / Math.max(0.5, Math.max(...q.col, ...p.col)));
      maxRow = Math.max(maxRow, Math.abs(q.fog[k] - p.fog[k]) / (p.fog[k] + 0.01), Math.abs(q.sky[k] - p.sky[k]) / (p.sky[k] + 0.01));
    }
    maxSh = Math.max(maxSh, Math.abs(q.sh - p.sh));
    if (q.sun !== p.sun) { swapAt.push(i / N); assert(q.sh < 1e-6 && p.sh < 1e-6, 'shadow strength 0 at the swap'); assert(Math.max(...q.col) < 1e-6, 'key dark at the swap'); }
    p = q;
  }
  assert.equal(swapAt.length, 2);
  assert(maxDir < 0.021, 'key direction moves ≤ 1.2° per 0.1 s (only while the key is dark): ' + deg(maxDir).toFixed(3));
  assert(maxCol < 0.04, 'key colour steps ≤ 4 % of the stronger key (≥ 0.02 absolute) per 0.1 s: ' + maxCol.toFixed(4));
  assert(maxSh < 0.02, 'shadow strength steps ≤ 0.02 per 0.1 s: ' + maxSh.toFixed(4));
  assert(maxRow < 0.02, 'haze / ambient change ≤ 2 % per 0.1 s: ' + maxRow.toFixed(4));
  ok(`handoff at t = ${swapAt.map((x) => x.toFixed(4)).join(', ')}; per 0.1 s ≤ ${deg(maxDir).toFixed(2)}° · key ${maxCol.toFixed(4)} · shadow ${maxSh.toFixed(4)} · haze ${(maxRow * 100).toFixed(2)} %`);
}

// ---- the hours read as they should
{
  const o = {};
  D.light(0.0, o); assert(!o.keyIsSun && o.shadow > 0.99 && o.night > 0.99 && o.stars > 0.99, 'midnight: moon key, full shadows, stars');
  assert(Math.abs(o.keyDir[2] - D.MOON[2]) < 1e-9, 'night key = the moon (fixed)');
  D.light(0.5, o); assert(o.keyIsSun && o.shadow > 0.99 && o.day > 0.99 && o.stars === 0, 'noon: sun key');
  assert(o.zen[2] > o.zen[0] * 3 && o.fog[2] > o.fog[0], 'noon zenith blue, haze pale blue');
  D.light(0.27, o); assert(o.keyIsSun && o.keyColor[0] > o.keyColor[2] * 1.4, 'morning golden hour: warm key ' + o.keyColor.map((x) => x.toFixed(2)));
  D.light(0.73, o); assert(o.keyIsSun && o.side > 0.9, 'evening golden hour on the dusk side');
  D.light(0.8, o); assert(!o.keyIsSun && o.stars > 0.2 && o.stars < 1, 'just after sunset: stars coming out ' + o.stars.toFixed(2));
  for (let i = 0; i < 1000; i++) { D.light(i / 1000, o); for (const k of ['tint', 'sky', 'gnd']) assert(Math.min(...o[k]) > 0.02, 'never black ambient/shadow tint'); }
  ok('midnight moon · noon sun · warm golden hours · stars just after sunset · ambient never black');
}
// ---- [air] the haze follows the rig (CONTRACT §light): a darker night gives darker haze, by formula
{
  const o = {}, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const f = [0, 0, 0], m = [0, 0, 0], f2 = [0, 0, 0], m2 = [0, 0, 0];
  for (const t of [0.0, 0.27, 0.5, 0.73, 0.8]) {
    D.light(t, o);
    D.haze(o, o.sunY, o.sky, o.keyColor, o.sun, o.moon, f, m);
    assert(Math.abs(lum(f) - lum(o.fog)) < 1e-9, 'env haze = table haze at the table rig');
    const half = (c) => c.map((x) => x * 0.5);
    D.haze(o, o.sunY, half(o.sky), half(o.keyColor), half(o.sun), half(o.moon), f2, m2);
    assert(Math.abs(lum(f2) / lum(f) - 0.5) < 1e-6 && Math.abs(lum(m2) / Math.max(lum(m), 1e-9) - 0.5) < 1e-6 || lum(m) < 1e-6, 'half the rig → half the haze at t ' + t);
  }
  D.light(0.0, o);
  assert(lum(o.fog) < 0.3 * lum(o.keyColor) * 0.5, 'night haze darker than moonlit ground (albedo 0.3, n·l 0.5): ' + lum(o.fog).toFixed(3));
  ok('haze and in-scatter scale with the rig (½ rig → ½ haze); night haze below moonlit ground');
}
// ---- [air, 6c] the moon the dome draws: its scale near 广寒, its phase (null = the world's full moon), the dome's entry
{
  const WB = globalThis.WB;
  require(path.join(__dirname, 'load.cjs'));          // the world (W.MOON), pure
  WB.glsl = WB.glsl || {};
  const keepV = WB.view;
  WB.view = { addModule() {}, setEnv() {}, q: { index: 2 } };
  require(path.join(__dirname, '../src/render/sky-stars.js'));   // round 8a: the dome reads the size of the pricked map and the river of heaven from here
  require(path.join(__dirname, '../src/render/sky-dome.js'));
  require(path.join(__dirname, '../src/render/sky.js'));
  const SK = WB.sky, W = WB.world;
  const f3 = () => new Float32Array(3);
  const env = { moonDir: f3(), moonColor: f3(), skyAmb: f3(), groundAmb: f3(), shadowTint: f3(), fogColor: f3(), fogMoon: f3(), airv: new Float32Array(16) };
  const at = (x, y, z) => { SK.provide(env, { day: 0, eye: [x, y, z], dt: 0.016, time: 0, sim: null, events: null }); return SK.moon(); };
  assert.strictEqual(SK.moonPhase(), null, 'the moon is the world\'s own (null) unless 嫦娥\'s duet drives it');
  assert.strictEqual(at(0, 7, -190).phase, null, 'phase null in the world');
  const lip = at(16, 203.5, 902);
  assert.strictEqual(lip.scale, 1, 'at the 望月台 lip (vista-lip) the disc is exactly its own size');
  assert(Math.abs(lip.radiusDeg - SK.MOON_RADIUS * 180 / Math.PI) < 1e-9, 'radius = MOON_RADIUS there');
  const top = at(W.MOON.x, W.MOON.y, W.MOON.z).scale;
  assert(Math.abs(top - 2.2) < 1e-6, '× 2.2 at 广寒: ' + top);
  for (const p of [[0, 480, -190], [-1400, 300, -1300], [16, 480, 300], [800, 480, 1420]]) assert.strictEqual(at(...p).scale, 1, 'no change elsewhere: ' + p);
  let maxStep = 0, prev = 1;
  for (let i = 0; i <= 400; i++) {             // the climb from the lip to 广寒: smooth, no pop
    const u = i / 400, s = at(16 + (W.MOON.x - 16) * u, 203.5 + (W.MOON.y - 203.5) * u, 902 + (W.MOON.z - 902) * u).scale;
    maxStep = Math.max(maxStep, Math.abs(s - prev)); prev = s;
  }
  assert(maxStep < 0.02, 'the disc grows smoothly on the climb (largest step per 0.25 % of the way ' + maxStep.toFixed(4) + ')');
  SK.moonPhase(0.3); assert.strictEqual(at(0, 7, -190).phase, 0.3, 'a driven phase reaches the dome');
  SK.moonPhase(2); assert.strictEqual(SK.moonPhase(), 1, 'clamped to 0 … 1');
  SK.moonPhase(null); assert.strictEqual(at(0, 7, -190).phase, null, 'null gives the moon back to the world');
  const fs = SK.domeSource({ head: '// HEAD', ray: 'vec3 rd = -wbViewRay(vUv);', out: 'oColor = vec4(col * 0.5, 1.0);' });
  assert(fs && fs.includes('// HEAD') && fs.includes('vec3 rd = -wbViewRay(vUv);') && fs.includes('oColor = vec4(col * 0.5, 1.0);') && !fs.includes(WB.skyDome.RAY), 'domeSource: head, ray and output replaced');
  WB.view = keepV;
  ok(`moon: phase null in the world · scale 1 at vista-lip → ${top.toFixed(2)} at 广寒, step ≤ ${maxStep.toFixed(4)} · 1 elsewhere · domeSource markers`);
}
// ---- round 8a: the paper sky as data — the pricked sheet, the six steps of colour, the cut sheets of the sea
{
  const WB = globalThis.WB, lum = (c, o = 0) => 0.2126 * c[o] + 0.7152 * c[o + 1] + 0.0722 * c[o + 2];
  const st = WB.skyStars.build().stars, all = st.length; let cut = 0;
  for (const q of st) { assert(Math.abs(Math.hypot(...q.d) - 1) < 1e-6 && Number.isFinite(q.code), 'a star is a direction and a code'); const k = q.code % 8 | 0; if (k === 2 || k === 3) cut++; }
  assert(all > 2000 && cut >= 40, `stars ${all}, cut ones ${cut}`);
  const f3 = () => new Float32Array(3), env = { moonDir: f3(), moonColor: f3(), skyAmb: f3(), groundAmb: f3(), shadowTint: f3(), fogColor: f3(), fogMoon: f3(), airv: new Float32Array(16) };
  const keep = WB.view; WB.view = { addModule() {}, setEnv() {}, q: { index: 2 } };
  const step = WB.sky.steps, ink = WB.sky.seaInk, prev = new Float32Array(24), pink = new Float32Array(24); let worst = 0, worstSea = 0;
  for (let i = 0; i <= 4800; i++) {                                    // a whole day over the open sea, 0.25 s of game time a step
    WB.sky.provide(env, { day: (i / 4800) % 1, eye: [0, 480, 0], dt: 0.25, time: i * 0.25, sim: null, events: null });
    for (let k = 0; k < 24; k++) { const v = step[k]; assert(Number.isFinite(v) && v >= 0, 'a sheet is a colour: ' + v); if (i && k % 4 < 3) worst = Math.max(worst, Math.abs(v - prev[k]) / (Math.max(v, prev[k]) + 0.02)); prev[k] = v; }
    for (let k = 0; k < 24; k++) if (k % 4 < 3) { const v = ink[k]; assert(Number.isFinite(v) && v >= 0, 'a sheet of the sea is a colour: ' + v); if (i) worstSea = Math.max(worstSea, Math.abs(v - pink[k])); pink[k] = v; }
    if (i % 200 === 0) for (let k = 0; k < 5; k++) assert(lum(ink, k * 4) > lum(ink, k * 4 + 4), `sheet ${k} of the sea is lighter than the one below it at t ${(i / 4800).toFixed(3)}`);
    if (i % 200 === 0) for (let k = 0; k < 5; k++) assert(lum(step, k * 4) > lum(step, k * 4 + 4) * 0.93, `sheet ${k} is not darker than the one above it at t ${(i / 4800).toFixed(3)}`);
  }
  assert(worst < 0.05, 'the six sheets change without a jump all day (largest step per 0.25 s ' + worst.toFixed(4) + ')');
  assert(worstSea < 0.02, 'the sheets of the sea change without a jump all day (largest step per 0.25 s ' + worstSea.toFixed(4) + ' of paper white)');
  WB.view = keep;
  require(path.join(__dirname, '../src/render/clouds-paper.js'));
  const CP = WB.cloudsPaper, d0 = new Float32Array(12), d1 = new Float32Array(12); let open = 0, n = 0;
  for (let x = -2400; x <= 2400; x += 60) for (let z = -2400; z <= 2400; z += 60) { n++; if (CP.sheetAt(x, z, 0) < 0) open++; assert(CP.sheetAt(x, z, 5) > 0, 'the lowest sheet has no gap'); }
  assert(open / n > 0.3 && open / n < 0.9, 'the top sheet covers a part of the sea: ' + (1 - open / n).toFixed(2));
  CP.drift(100, 0.8, 0.6, d0); CP.drift(100.1, 0.8, 0.6, d1); for (let k = 0; k < 12; k++) assert(Math.abs(d1[k] - d0[k]) < 0.4, 'the sheets drift slowly');
  ok(`paper: ${all} pricks, ${cut} cut stars · six sheets, step ≤ ${(worst * 100).toFixed(2)} % per 0.25 s, light below dark · the sea's step ≤ ${(worstSea * 100).toFixed(2)} % · its top sheet over ${((1 - open / n) * 100).toFixed(0)} % of the sea`);
}
console.log('SKY PASS');
