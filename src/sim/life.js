/* WB.life — the living world, sim half (round 6a, owner life). Pure, deterministic, Node-tested (tests/life.test.cjs).
   Creatures are light state in typed arrays. They exist only near the traveller: a place (a 64 m ground cell, an
   updraft, an unrung bell, a roost of paper cranes) spawns its animals by habitat rules from world queries when it
   comes within range and forgets them when far — the same place always holds the same animals. Sky flocks (cranes)
   and the 鲲 are functions of the clock. Nothing of life is saved except first sights (`S.discover` → s.seen).
   Habitat reads W (surface cover flora props regions bells drafts), so regions that land later get animals by rule.
   Called once per sim step after the world rules: `WB.life.step(s, dt)`; dt = 0 populates without moving (frozen
   pages, the title). docs/api/life.md. */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const M = WB.math;
const TAU = Math.PI * 2;
const clamp = (n, a, b) => (n < a ? a : n > b ? b : n);
const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
const h2 = (a, b, s) => M.hash2(a | 0, b | 0, s);

// ------------------------------------------------------------------ kinds
const KIND = { crane: 1, bluebird: 2, paper: 3, kite: 4, finch: 5, egret: 6, deer: 7, fox: 8, hare: 9, squirrel: 10, cat: 11, koi: 12, frog: 13 };
const NAMES = ['', 'crane', 'bluebird', 'paper', 'kite', 'finch', 'egret', 'deer', 'fox', 'hare', 'squirrel', 'cat', 'koi', 'frog'];
const FLYER = [0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
// first sight: distance (m) within which a creature in front of the traveller counts as seen
const SEE = [0, 320, 60, 70, 260, 45, 60, 60, 45, 35, 30, 30, 22, 18];
const L = {
  CAP: 320, CELL: 64, RANGE: 380, FORGET: 470, SKY: 1500, SKY_FORGET: 1700, BELL: 700, ROOST: 520,
  cellsPerStep: 1,           // new ground cells examined per step (a teleport fills all at once)
  kunLen: 150, kunR: 12, kunV: 15, kunDepth: 26, kunRide: 14, kunWind: 1.1,
};

// ------------------------------------------------------------------ state
function arrs(n) {
  return {
    kind: new Uint8Array(n), mood: new Uint8Array(n), grp: new Int16Array(n).fill(-1),
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n),
    vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n),
    yaw: new Float32Array(n), pitch: new Float32Array(n), bank: new Float32Array(n),
    ph: new Float32Array(n), amp: new Float32Array(n), pose: new Float32Array(n),
    hyaw: new Float32Array(n), hpitch: new Float32Array(n), tail: new Float32Array(n),
    t: new Float32Array(n), tx: new Float32Array(n), ty: new Float32Array(n), tz: new Float32Array(n),
    seed: new Float32Array(n), size: new Float32Array(n), vari: new Float32Array(n), vis: new Float32Array(n), aux: new Float32Array(n),
  };
}
function create() {
  const A = arrs(L.CAP);
  const free = new Int16Array(L.CAP); for (let i = 0; i < L.CAP; i++) free[i] = L.CAP - 1 - i;
  return Object.assign(A, {
    n: L.CAP, free, nFree: L.CAP, live: 0,
    groups: [], cells: new Map(), cellX: 1e9, cellZ: 1e9, pending: [], lastX: 1e9, lastZ: 1e9,
    kun: { x: 0, y: -80, z: 0, yaw: 0, pitch: 0, out: 0, ph: 0, ride: false, u: 0 },
    craneOff: 0, seeI: 0, flushes: 0,
  });
}

// ------------------------------------------------------------------ static sites (built once per world, deterministic)
let SITES = null, PROPS = null;
/** Where a small animal can sit on a building, or null: the town's houses by their storeys, the others by ROOF. */
function roofOf(p) {
  if (p.kind !== 'westhouse') return ROOF[p.kind] || null; if (p.type === 'T' || p.style === 'fire') return null;
  const st = p.st || 1, hs = p.hs || [2.9, 2.7, 2.7]; let y = p.base !== undefined ? p.base : 0.25; for (let i = 0; i < st; i++) y += hs[i] || 2.7;
  return { y: y + (p.rise || 1.8) + 0.1, half: (p.w || 5) * 0.22, sill: [0, 0.35, (p.d || 5) / 2 + 0.9], front: [(p.w || 5) / 2 - 0.6, (p.d || 5) / 2 + (p.shop || p.tea ? 1.55 : 0.8)] }; // front: [cast] 8r beside the corner, before the counter, on the paving
}
/** Every roof small birds sit on: [{x, y, z, rot, half}] (the renderer's sparrows). */
let ROOFS = null;
function roofs() { if (!ROOFS) ROOFS = propsAll().filter((p) => p.roof).map((p) => ({ x: p.x, y: p.y + p.roof.y * p.s, z: p.z, rot: p.rot, half: p.roof.half * p.s })); return ROOFS; }
function propsAll() {
  if (PROPS) return PROPS;
  const W = WB.world; PROPS = [];
  for (const isl of W.islands) for (const p of W.props(isl)) PROPS.push({ kind: p.kind, x: p.x, y: p.y, z: p.z, rot: p.rot || 0, s: p.s || 1, isl, yOff: p.yOff || 0, roof: roofOf(p) });
  return PROPS;
}
function sites() {
  if (SITES) return SITES;
  const W = WB.world; SITES = [];
  for (const d of W.drafts || []) SITES.push({ key: 'draft:' + d.id, kind: KIND.kite, x: d.pos.x, y: d.pos.y, z: d.pos.z, r: d.r, h: d.h, range: L.SKY, forget: L.SKY_FORGET, draft: d });
  for (const b of W.bells) SITES.push({ key: 'bell:' + b.id, kind: KIND.bluebird, x: b.pos.x, y: b.pos.y, z: b.pos.z, range: L.BELL, forget: L.BELL + 120, bell: b });
  // paper cranes roost by shrines, torii and hanging lanterns: one roost per such prop where the hash says so
  for (const p of propsAll()) {
    if (p.kind !== 'shrine' && p.kind !== 'torii' && p.kind !== 'paperlantern' && p.kind !== 'pagoda') continue;
    if (h2(Math.round(p.x), Math.round(p.z), 71) > (p.kind === 'shrine' || p.kind === 'pagoda' ? 0.6 : 0.2)) continue;
    if (SITES.some((q) => q.kind === KIND.paper && Math.hypot(q.x - p.x, q.z - p.z) < 60)) continue; // roosts keep apart
    SITES.push({ key: 'roost:' + Math.round(p.x) + ',' + Math.round(p.z), kind: KIND.paper, x: p.x, y: p.y + 4 + 3 * h2(p.x, p.z, 72), z: p.z, range: L.ROOST, forget: L.ROOST + 100, isl: p.isl });
  }
  return SITES;
}
/** Forget the cached world sites (a test that adds regions). */
function rebuildSites() { SITES = null; PROPS = null; ROOFS = null; KUNW.clear(); }

// ------------------------------------------------------------------ allocation
function alloc(L_, kind, g) {
  if (!L_.nFree) return -1;
  const i = L_.free[--L_.nFree];
  L_.kind[i] = kind; L_.grp[i] = g.idx; L_.mood[i] = 0; L_.vis[i] = 1;
  L_.vx[i] = L_.vy[i] = L_.vz[i] = 0; L_.pitch[i] = L_.bank[i] = L_.hyaw[i] = L_.hpitch[i] = L_.tail[i] = 0;
  L_.amp[i] = 0; L_.pose[i] = 0; L_.t[i] = 0; L_.aux[i] = 0; L_.live++;
  return i;
}
function release(L_, g) {
  for (const i of g.slots) { L_.kind[i] = 0; L_.grp[i] = -1; L_.free[L_.nFree++] = i; L_.live--; }
  g.slots.length = 0; g.dead = true;
}
function newGroup(L_, key, kind) {
  let idx = L_.groups.findIndex((g) => g.dead);
  const g = { idx: 0, key, kind, slots: [], dead: false, mood: 0, t: 0, x: 0, y: 0, z: 0, r: 8, isl: null, dx: 0, dz: 0, data: null, site: null };
  if (idx < 0) { idx = L_.groups.length; L_.groups.push(g); } else L_.groups[idx] = g;
  g.idx = idx; return g;
}

// ------------------------------------------------------------------ habitat: one 64 m ground cell
const C = {}, SF = {}, SF2 = {};
const PAD = 2.5; // m inside the rim that ground animals keep
function onIsland(isl, x, z, out) { WB.world.sampleFast(isl, x, z, out); return out.m >= PAD ? out : null; }
/** Examine a cell → its groups (deterministic: only the cell index and the world decide). */
function cellGroups(L_, cx, cz) {
  const W = WB.world, S = L.CELL, x0 = cx * S, z0 = cz * S;
  const water = [], paddy = [], meadow = [], snow = [], any = [];
  let region = null, isl0 = null;
  const ox = h2(cx, cz, 3) * 12, oz = h2(cx, cz, 4) * 12;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = x0 + ox + i * 14 + 3, z = z0 + oz + j * 14 + 3;
    const s = W.surface(x, z); if (!s) continue;
    const isl = s.island; W.cover(isl, x, z, C);
    if (C.m < 3) continue;
    const pt = { x, z, y: s.y, isl, wy: C.waterY, wet: C.water > 0.05 };
    if (!region) { region = W.regionAt(x, z); isl0 = isl; }
    any.push(pt);
    if (C.water > 0.6) { if (C.paddy > 0.5) paddy.push(pt); else water.push(pt); }
    else if (C.snow > 0.5) snow.push(pt);
    else if (C.grass > 0.55 && C.slope < 0.14 && C.path < 0.3) meadow.push(pt);
  }
  const out = [];
  if (!any.length) return out;
  const rid = region ? region.id : 'open';
  const hk = (k) => h2(cx, cz, 100 + k);
  // koi in still water (not paddies); frogs on lotus leaves or at the edge of the same water
  if (water.length) {
    const w = water[(hk(1) * water.length) | 0];
    out.push({ kind: KIND.koi, x: w.x, z: w.z, y: w.wy, isl: w.isl, n: 5 + ((hk(2) * 4) | 0), r: 5 });
    if (hk(3) < 0.75) out.push({ kind: KIND.frog, x: w.x, z: w.z, y: w.wy, isl: w.isl, n: 3 + ((hk(4) * 3) | 0), r: 9 });
  }
  // egrets wade in paddies; in 镜原 they stand in the mirror water wherever it is flat
  if (paddy.length >= 3 && hk(5) < 0.25) { const w = paddy[(hk(6) * paddy.length) | 0]; out.push({ kind: KIND.egret, x: w.x, z: w.z, y: w.wy, isl: w.isl, n: 3 + ((hk(7) * 3) | 0), r: 10 }); }
  if (rid === 'mirror' && hk(8) < 0.6) { const w = (water.length ? water : any)[(hk(9) * (water.length || any.length)) | 0]; out.push({ kind: KIND.egret, x: w.x, z: w.z, y: water.length ? w.wy : w.y, isl: w.isl, n: 2 + ((hk(10) * 3) | 0), r: 12 }); }
  // deer on open meadows of the high islands
  const deerOk = rid === 'home' || rid === 'ridge' || rid === 'wisteria' || rid === 'vista' || rid === 'pillars' || rid === 'terraces' || rid === 'maple';
  if (deerOk && meadow.length >= 6 && hk(11) < (rid === 'ridge' || rid === 'wisteria' ? 0.45 : 0.3)) {
    const m = meadow[(hk(12) * meadow.length) | 0]; out.push({ kind: KIND.deer, x: m.x, z: m.z, y: m.y, isl: m.isl, n: 3 + ((hk(13) * 4) | 0), r: 14 });
  }
  // snow hares on the frost plain (and on any snow)
  const dry = snow.length ? snow : any.filter((q) => !q.wet); // [cast] 8r never on the bed of the lake
  if (dry.length && ((rid === 'frost' && any.length >= 4) || snow.length >= 4)) {
    if (hk(14) < 0.55) { const P = dry, m = P[(hk(15) * P.length) | 0]; out.push({ kind: KIND.hare, x: m.x, z: m.z, y: m.y, isl: m.isl, n: 3 + ((hk(16) * 2) | 0), r: 8 }); }
  }
  // finches forage on grass anywhere but the snow and the moon
  if (meadow.length >= 3 && rid !== 'frost' && rid !== 'moon' && hk(17) < 0.32) {
    const m = meadow[(hk(18) * meadow.length) | 0]; out.push({ kind: KIND.finch, x: m.x, z: m.z, y: m.y, isl: m.isl, n: 8 + ((hk(19) * 6) | 0), r: 4 });
  }
  // squirrels at the feet of trees (maple valley mostly): climb the trunk when startled
  if (isl0 && (rid === 'maple' ? hk(20) < 0.7 : hk(20) < 0.12)) {
    const c0 = any[(hk(22) * any.length) | 0], fl = W.flora(c0.isl, c0.x - 12, c0.z - 12, c0.x + 12, c0.z + 12), trunks = []; // a 24 m patch: flora queries are dear
    for (const f of fl) if (f.kind === 'maple' || f.kind === 'pine' || f.kind === 'ginkgo' || f.kind === 'cedar' || f.kind === 'sakura') {
      if (onIsland(c0.isl, f.x, f.z, SF)) trunks.push({ x: f.x, z: f.z, y: f.y, s: f.s });
      if (trunks.length >= 6) break;
    }
    if (trunks.length >= 2) { const t = trunks[0]; out.push({ kind: KIND.squirrel, x: t.x, z: t.z, y: t.y, isl: c0.isl, n: 3, r: 10, trunks }); }
  }
  // props in the cell: a fox by a torii (more of them round the lantern market), cats on roofs and sills
  const P = propsAll();
  let fox = false, cats = 0;
  for (const p of P) {
    if (p.x < x0 || p.x >= x0 + S || p.z < z0 || p.z >= z0 + S) continue;
    const hp = h2(Math.round(p.x * 3), Math.round(p.z * 3), 130);
    if (!fox && (p.kind === 'torii' && hp < 0.7 || rid === 'lanterns' && (p.kind === 'lantern' || p.kind === 'shrine') && hp < 0.35)) {
      // on the paving just past a post (grass would hide her), else beside the gate on open ground
      let fx = 0, fz = 0, ok = false;
      for (let tr = 0; tr < 8 && !ok; tr++) {
        const a = p.rot + (tr & 1 ? 1 : -1) * (0.9 + 0.25 * (tr >> 1)) + (hp < 0.5 ? 0 : Math.PI), d = 1.8 + (tr >> 1) * 0.9;
        fx = p.x + Math.sin(a) * d; fz = p.z + Math.cos(a) * d;
        if (onIsland(p.isl, fx, fz, SF) && W.cover(p.isl, fx, fz, C).path > 0.55) ok = true;
      }
      if (!ok) { const a = p.rot + 1.25, d = 4; fx = p.x + Math.sin(a) * d; fz = p.z + Math.cos(a) * d; ok = !!onIsland(p.isl, fx, fz, SF); }
      if (ok) { WB.world.sampleFast(p.isl, fx, fz, SF); out.push({ kind: KIND.fox, x: fx, z: fz, y: SF.top, isl: p.isl, n: 3, r: 6, face: p.rot }); fox = true; }
    }
    const roof = p.roof;
    if (roof && cats < 2 && hp < (rid === 'lanterns' ? 0.8 : 0.45)) {
      out.push({ kind: KIND.cat, x: p.x, z: p.z, y: p.y, isl: p.isl, n: 1, r: 1, prop: p, sill: hp < 0.2 }); cats++;
    }
  }
  return out;
}
/* where a cat sits on a building: ridge height (× prop s) and the half length of the ridge; `sill` = the front edge.
   Kinds of other owners are listed as they land; an unknown building kind simply has no cat. */
const ROOF = { hut: { y: 4.95, half: 1.2, sill: [0, 0.5, 2.15] }, shrine: { y: 3.3, half: 0.8, sill: [0, 0.75, 1.2] }, house: { y: 5.2, half: 1.6, sill: [0, 0.6, 2.2] }, shop: { y: 4.6, half: 1.4, sill: [0, 0.9, 2.0] }, teahouse: { y: 5.2, half: 1.6, sill: [0, 0.6, 2.2] } };

// ------------------------------------------------------------------ spawning a group
function spawn(L_, key, spec, s) {
  const g = newGroup(L_, key, spec.kind);
  g.x = spec.x; g.y = spec.y; g.z = spec.z; g.r = spec.r || 8; g.isl = spec.isl || null; g.data = spec; g.site = spec.site || null;
  const hx = Math.round(spec.x * 7), hz = Math.round(spec.z * 7);
  const n = Math.min(spec.n || 1, L_.nFree);
  for (let j = 0; j < n; j++) {
    const i = alloc(L_, spec.kind, g); if (i < 0) break;
    g.slots.push(i);
    const r1 = h2(hx + j * 31, hz, 11), r2 = h2(hx, hz + j * 17, 12), r3 = h2(hx + j, hz - j, 13);
    L_.seed[i] = r1; L_.vari[i] = r2; L_.ph[i] = r3 * TAU;
    L_.size[i] = 1; L_.yaw[i] = r1 * TAU;
    place(L_, i, g, j, r1, r2, r3, s);
  }
  return g;
}
const SIZE = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
function place(L_, i, g, j, r1, r2, r3, s) {
  const k = g.kind, sp = g.data, a = r1 * TAU, d = Math.sqrt(r2) * g.r;
  let x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d, y = g.y;
  switch (k) {
    case KIND.deer: L_.size[i] = j === 0 ? 1.0 : j === 1 && r3 > 0.5 ? 0.62 : 0.84 + r3 * 0.1; L_.aux[i] = j === 0 && r2 < 0.8 ? 1 : 0; break; // aux 1 = antlers (the stag)
    case KIND.fox: { // a vixen and two cubs beside her
      const f = sp.face + Math.PI * 0.5, sd = j === 0 ? 0 : j & 1 ? 1.5 : -1.35; x = g.x + Math.sin(f + 1.57) * sd + Math.sin(f) * (j ? 0.5 : 0); z = g.z + Math.cos(f + 1.57) * sd + Math.cos(f) * (j ? 0.5 : 0);
      L_.size[i] = j === 0 ? 1 + r3 * 0.1 : 0.62 + r3 * 0.08; L_.yaw[i] = f + (j ? sd * -0.25 : 0); L_.pose[i] = 1; break;
    }
    case KIND.hare: L_.size[i] = 0.85 + r3 * 0.3; L_.pose[i] = 1; break;
    case KIND.squirrel: { const t = sp.trunks[j % sp.trunks.length]; x = t.x + Math.sin(a) * 1.5; z = t.z + Math.cos(a) * 1.5; L_.size[i] = 0.85 + r3 * 0.3; break; }
    case KIND.cat: {
      const p = sp.prop, R = p.roof, c = Math.cos(p.rot), sn = Math.sin(p.rot), ps = p.s;
      let lx, ly, lz;
      if (sp.sill && R.front) { // [cast] 8r a shop's cat sits on the paving before the house, where nothing stands; it used to sit in the counter
        const W = WB.world; let q = null;
        for (let k = 0; k < 4 && !q; k++) { const u = R.front[0] * ((k + (r3 > 0.5 ? 1 : 0)) & 1 ? 1 : -1) * (k > 1 ? 0.55 : 1), v = R.front[1] + (k > 1 ? 0.4 : 0), wx = p.x + ps * (c * u + sn * v), wz = p.z + ps * (-sn * u + c * v), g = W.surface(wx, wz, p.y + 1.4);
          if (g && Math.abs(g.y - p.y) < 0.9 && !W.inside(wx, g.y + 0.35, wz, 0.3) && !PROPS.some((o) => o !== p && !o.roof && Math.abs(o.x - wx) < 1.1 && Math.abs(o.z - wz) < 1.1 && Math.hypot(o.x - wx, o.z - wz) < 0.9 && Math.abs(o.y - g.y) < 2.5)) q = [wx, g.y, wz]; }
        if (q) { x = q[0]; y = q[1]; z = q[2]; L_.yaw[i] = p.rot + (r1 - 0.5) * 0.8; L_.pose[i] = 1; L_.size[i] = 0.85 + r3 * 0.3; L_.aux[i] = L_.yaw[i]; break; }
        lx = (r3 - 0.5) * 2 * R.half; ly = R.y; lz = 0; // no free place: up on the roof
      } else if (sp.sill) { lx = (R.sill[0] + (r3 - 0.5) * 1.6) ; ly = R.sill[1]; lz = R.sill[2]; } else { lx = (r3 - 0.5) * 2 * R.half; ly = R.y; lz = 0; }
      x = p.x + ps * (c * lx + sn * lz); z = p.z + ps * (-sn * lx + c * lz); y = p.y + ps * ly;
      L_.yaw[i] = p.rot + (sp.sill ? 0 : (r2 < 0.5 ? 1 : -1) * Math.PI * 0.5) + (r1 - 0.5) * 0.6; L_.pose[i] = 1; L_.size[i] = 0.85 + r3 * 0.3; L_.aux[i] = L_.yaw[i];
      break;
    }
    case KIND.koi: L_.size[i] = 0.6 + r3 * 0.6; break;
    case KIND.frog: L_.size[i] = 0.8 + r3 * 0.5; L_.pose[i] = 1; break;
    case KIND.finch: L_.size[i] = 0.9 + r3 * 0.25; L_.pose[i] = 1; break;
    case KIND.egret: L_.size[i] = 0.9 + r3 * 0.2; L_.pose[i] = 1; break;
    case KIND.kite: L_.size[i] = 0.9 + r3 * 0.35; L_.aux[i] = j; break;
    case KIND.paper: L_.size[i] = 0.8 + r3 * 0.5; L_.aux[i] = j; x = g.x + Math.sin(a) * 4; z = g.z + Math.cos(a) * 4; y = g.y + (r3 - 0.5) * 3; break;
    case KIND.bluebird: L_.size[i] = 1; L_.aux[i] = 0; break;
    default: break;
  }
  // ground creatures stand on their island (or float on their water)
  if (g.isl && (k === KIND.deer || k === KIND.hare || k === KIND.finch || k === KIND.squirrel || k === KIND.fox)) {
    if (!onIsland(g.isl, x, z, SF) || wades(g, x, z) || hits(g, x, SF.top, z, 0.15)) { x = g.x; z = g.z; WB.world.sampleFast(g.isl, x, z, SF); }
    y = SF.top;
  }
  if (k === KIND.koi) y = g.y - 0.35 - r3 * 0.3;
  if (k === KIND.frog) { const lp = frogPad(g, j, r1, r2); x = lp.x; z = lp.z; y = lp.y; }
  if (k === KIND.egret) y = wadeY(g, x, z);
  L_.x[i] = x; L_.y[i] = y; L_.z[i] = z; L_.tx[i] = x; L_.ty[i] = y; L_.tz[i] = z;
  L_.t[i] = r2 * 3;
}
const FP = { x: 0, y: 0, z: 0 };
/** A frog's seat: the nearest lotus leaf to its hashed spot in the group's water, else the water's edge on land. */
function frogPad(g, j, r1, r2) {
  const W = WB.world, sp = g.data;
  if (!sp.pads) {
    sp.pads = [];
    if (g.isl) for (const f of W.flora(g.isl, g.x - 14, g.z - 14, g.x + 14, g.z + 14)) if (f.kind === 'lotus') { sp.pads.push({ x: f.x, y: f.y, z: f.z, s: f.s }); if (sp.pads.length > 12) break; }
  }
  if (sp.pads.length) { const p = sp.pads[(j * 5 + ((r1 * 7) | 0)) % sp.pads.length]; FP.x = p.x + (r2 - 0.5) * 0.3 * p.s; FP.z = p.z; FP.y = p.y + 0.04; return FP; }
  // [cast] 8r no leaf: the first dry spot of the bank round the pool, on the ground itself; none = where it was, on whatever lies on top there
  for (let q = 0; g.isl && q < 9; q++) { const a = r1 * TAU + q * 0.9, R = 3 + q * 1.1, x = g.x + Math.sin(a) * R, z = g.z + Math.cos(a) * R; if (!onIsland(g.isl, x, z, SF)) continue; W.cover(g.isl, x, z, C); if (C.water < 0.3 && Math.abs(C.top - g.y) < 1.2 && !hits(g, x, C.top, z, 0.15)) { FP.x = x; FP.z = z; FP.y = C.top + 0.02; return FP; } }
  FP.x = g.x + Math.sin(r1 * TAU) * 3; FP.z = g.z + Math.cos(r1 * TAU) * 3; FP.y = g.y + 0.02; if (g.isl && onIsland(g.isl, FP.x, FP.z, SF)) FP.y = Math.max(FP.y, W.cover(g.isl, FP.x, FP.z, C).top + 0.02); return FP;
}

// ------------------------------------------------------------------ the 鲲: a fixed circuit round the archipelago, surfacing in clock windows
const KUNW = new Map(), KUNL = new Map();
function kunPath(u, out) {
  const th = u * TAU;
  const R = 1320 + 240 * Math.sin(2 * th + 0.7) + 110 * Math.sin(5 * th + 2.1);
  out.x = R * Math.sin(th); out.z = R * Math.cos(th) + 150;
  return out;
}
const KP = { x: 0, z: 0 }, KP2 = { x: 0, z: 0 }, KUNLOOP = (() => { let l = 0, a = kunPath(0, { x: 0, z: 0 }), b = { x: 0, z: 0 }; for (let i = 1; i <= 720; i++) { kunPath(i / 720, b); l += Math.hypot(b.x - a.x, b.z - a.z); a.x = b.x; a.z = b.z; } return l; })();
const KUN_BACK = 80, KUN_BACK_LEN = 24, KUN_LEAP = 390, KUN_LEAP_LEN = 13;
// [cast] 8r at the height of its leap the fish is a bird (鹏): where the sky is open it climbs on in one wide turn, hangs there, stoops, and is a fish again when it meets the cloud
const KUN_RISE = 28, KUN_TOP = 150, KUN_TURN = 66, KUN_APEX = KUN_LEAP_LEN / 2, sm3 = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const KS = { x: 0, y: 0, z: 0 };
function kunClear(x, z, r) { const W = WB.world, a = W.islandsNear(x, z, r, []); return a.length === 0; }
const kunOpen = (t, r) => { kunPath(t * L.kunV / KUNLOOP, KP); return kunClear(KP.x, KP.z, r); };
/** [cast] 8r The leap of cycle k: {t start, rise s} — the first place on its way with open sky for the whole flight of the bird; else a plain leap at 180 s, if the sky is open there; else null. */
function kunLeap(k) {
  let v = KUNL.get(k); if (v !== undefined) return v; v = null; let plain = null;
  for (let at = 60; at <= 316 && !v; at += 8) { const T = k * KUN_LEAP + at; if (!kunOpen(T + KUN_APEX, 230)) continue; let ok = true; for (let q = 2; q <= KUN_RISE + 2 && ok; q += 2) { const g = (T + KUN_APEX + q) * L.kunV / KUNLOOP; kunPath(g, KP); kunPath(g + 2 / KUNLOOP, KP2); const h = Math.atan2(KP2.x - KP.x, KP2.z - KP.z); KS.x = KP.x; KS.z = KP.z; kunSpiral(Math.min(1, q / KUN_RISE), h, KS); ok = kunClear(KS.x, KS.z, 130); } if (ok) v = { t: T, rise: KUN_RISE }; }
  if (!v && kunOpen(k * KUN_LEAP + 180 + KUN_APEX, 230)) plain = { t: k * KUN_LEAP + 180, rise: 0 };
  KUNL.set(k, v = v || plain); return v;
}
/** Its back shows once in every KUN_BACK s for KUN_BACK_LEN s: at the first place of that stretch with open sky, never while a leap is on. → start time or null */
function kunBack(k) {
  let v = KUNW.get(k); if (v !== undefined) return v; v = null;
  for (let off = 0; off <= KUN_BACK - KUN_BACK_LEN && v === null; off += 8) { const t = k * KUN_BACK + off; let ok = true; for (let q = 4; q <= 20 && ok; q += 2) ok = kunOpen(t + q, 124); if (!ok) continue;
    for (const c of [Math.floor(t / KUN_LEAP), Math.floor((t + KUN_BACK_LEN) / KUN_LEAP)]) { const l = kunLeap(c); if (l && t < l.t + KUN_LEAP_LEN + l.rise + 6 && t + KUN_BACK_LEN > l.t - 6) ok = false; } if (ok) v = t; }
  KUNW.set(k, v); return v;
}
/** The turn of the spiral at share u of the rise, laid over the path: → out.x out.z out.y */
function kunSpiral(u, yaw, out) {
  const a = TAU * sm3(u), fx = Math.sin(yaw), fz = Math.cos(yaw), c = (1 - Math.cos(a)) * KUN_TURN, d = Math.sin(a) * KUN_TURN;
  out.x += fz * c + fx * d; out.z += -fx * c + fz * d; out.y += KUN_TOP * sm3(u / 0.52) * (1 - sm3((u - 0.68) / 0.32)); return out;
}
/** Kun state at clock t (out: x y z yaw pitch bank out ph bird). */
function kunAt(t, out, dbg) {
  const u = t * L.kunV / KUNLOOP;
  kunPath(u, KP); kunPath(u + 2 / KUNLOOP, KP2);
  out.x = KP.x; out.z = KP.z; out.yaw = Math.atan2(KP2.x - KP.x, KP2.z - KP.z); out.u = u;
  const base = WB.world.CLOUD_Y - L.kunDepth;
  let y = base, pitch = 0, o = 0;
  const tk = kunBack(Math.floor(t / KUN_BACK)), tb = tk === null ? -1 : t - tk;
  if (tb >= 0 && tb < KUN_BACK_LEN) { const s = Math.sin(Math.PI * tb / KUN_BACK_LEN); o = 0.36 * s * s; y = base + (L.kunDepth + 5) * s * s; pitch = 0.05 * Math.cos(Math.PI * tb / KUN_BACK_LEN); }
  const lp = kunLeap(Math.floor(t / KUN_LEAP)), t0 = lp ? t - lp.t : -99, rise = lp ? lp.rise : 0, tl = rise ? (t0 < KUN_APEX ? t0 : t0 < KUN_APEX + rise ? KUN_APEX : t0 - rise) : t0;
  const ur = rise ? clamp((t0 - KUN_APEX) / rise, 0, 1) : 0; out.bank = 0; out.bird = 0; let ph = t * 0.42;
  if (tl >= -6 && tl < KUN_LEAP_LEN + 6) {
    const s = clamp(tl / KUN_LEAP_LEN, 0, 1), pre = clamp((tl + 6) / 6, 0, 1), post = clamp((KUN_LEAP_LEN + 6 - tl) / 6, 0, 1);
    const arc = Math.sin(Math.PI * s);
    y = base + (L.kunDepth + 8) * Math.min(pre, post) + 70 * arc;
    pitch = 0.62 * Math.cos(Math.PI * s) * Math.min(1, arc * 3 + 0.3) * (s > 0 && s < 1 ? 1 : 0.3);
    o = Math.max(o, clamp(arc * 1.25, 0, 1));
    if (ur > 0) { // the bird: ten whole turns of the phase (the wings beat), the path's own place plus the spiral; its nose follows the way it goes
      ph += 10 * TAU * sm3(ur); out.bird = sm3(ur / 0.14) * (1 - sm3((ur - 0.86) / 0.14));
      if (ur < 1) { const yb = out.yaw, y0 = y; KS.x = out.x; KS.z = out.z; KS.y = y0; kunSpiral(ur, yb, KS); const ax = KS.x, ay = KS.y, az = KS.z, e = 0.3; kunPath((t + e) * L.kunV / KUNLOOP, KP); kunPath((t + e) * L.kunV / KUNLOOP + 2 / KUNLOOP, KP2);
        KS.x = KP.x; KS.z = KP.z; KS.y = y0; kunSpiral(Math.min(1, ur + e / rise), Math.atan2(KP2.x - KP.x, KP2.z - KP.z), KS);
        out.x = ax; out.z = az; y = ay; const dx = KS.x - ax, dz = KS.z - az, hd = Math.hypot(dx, dz) || 1e-3; out.yaw = Math.atan2(dx, dz); pitch = Math.atan2(KS.y - ay, Math.max(hd, 3)); out.bank = -0.5 * 4 * ur * (1 - ur) * out.bird; }
    }
  }
  if (dbg) { // dev hook: WB.life.debug.kun = {x, z, yaw, out (0.36 back | 1 leap), s (0..1 through the leap)}
    out.x = dbg.x; out.z = dbg.z; out.yaw = dbg.yaw || 0;
    if (dbg.out >= 0.9) { const s = dbg.s === undefined ? 0.5 : dbg.s, arc = Math.sin(Math.PI * s); y = base + L.kunDepth + 8 + 70 * arc; pitch = 0.62 * Math.cos(Math.PI * s); o = clamp(arc * 1.25, 0, 1); }
    else { o = dbg.out || 0; y = base + (L.kunDepth + 5) * Math.sqrt(o / 0.36); pitch = 0; }
  }
  out.y = y; out.pitch = pitch; out.out = o; out.ph = ph;
  return out;
}

// ------------------------------------------------------------------ cranes: two flocks in V on long routes (functions of the clock)
const FLOCKS = [
  { cx: 0, cz: 900, rx: 1400, rz: 460, y: 300, v: 13, n: 9, off: 0.0, dir: 1 },      // crosses before the moon from the home isles
  { cx: 300, cz: -900, rx: 1250, rz: 700, y: 360, v: 14, n: 11, off: 0.45, dir: -1 }, // over the maple valley and the terraces
];
const FL = FLOCKS.map((f) => { let l = 0; for (let i = 0; i < 360; i++) { const a = i / 360 * TAU, b = (i + 1) / 360 * TAU; l += Math.hypot(f.rx * (Math.cos(b) - Math.cos(a)), f.rz * (Math.sin(b) - Math.sin(a))); } return l; });
function flockLead(fi, t, out) {
  const f = FLOCKS[fi], a = f.dir * (t * f.v / FL[fi]) * TAU + f.off * TAU - Math.PI / 2;
  out.x = f.cx + f.rx * Math.cos(a); out.z = f.cz + f.rz * Math.sin(a);
  out.y = f.y + 18 * Math.sin(a * 3 + fi);
  const dx = -f.rx * Math.sin(a) * f.dir, dz = f.rz * Math.cos(a) * f.dir, dl = Math.hypot(dx, dz) || 1;
  out.fx = dx / dl; out.fz = dz / dl; out.a = a;
  return out;
}
const FLO = { x: 0, y: 0, z: 0, fx: 0, fz: 1, a: 0 };

// ------------------------------------------------------------------ the step
const tmp = { x: 0, y: 0, z: 0 }, WX = { wind: { x: 0, z: 0 } };
function step(s, dt) {
  const L_ = s.life; if (!L_) return;
  const W = WB.world, p = s.p, P = p.pos;
  const jump = Math.hypot(P.x - L_.lastX, P.z - L_.lastZ) > 200;
  L_.lastX = P.x; L_.lastZ = P.z;
  if (L_.gallery) { if (!L_.home) L_.home = [P.x, P.z]; if (Math.hypot(P.x - L_.home[0], P.z - L_.home[1]) > 40) { s.life = create(); step(s, dt); return; } galleryStep(s, L_, dt); return; }
  // -- places that come into range / fall out of it
  manageCells(L_, P, jump || dt === 0, s);
  manageSites(L_, P, s);
  ensureFlocks(L_, s);
  // -- the 鲲
  kunAt(s.clock, L_.kun, DEBUG.kun);
  kunRide(s, L_, dt);
  if (dt <= 0) { for (const g of L_.groups) if (!g.dead && g.kind === KIND.crane) stepCranes(s, L_, g, 0); return; }
  // -- every group
  const spd = p.speed || 0; TR = WB.touch ? WB.touch.trustOf(s) : 0; heardClap(s, L_); // [touch]
  for (const g of L_.groups) {
    if (g.dead) continue;
    switch (g.kind) {
      case KIND.crane: stepCranes(s, L_, g, dt); break;
      case KIND.kite: stepKites(s, L_, g, dt); break;
      case KIND.bluebird: stepBluebird(s, L_, g, dt); break;
      case KIND.paper: stepPaper(s, L_, g, dt); break;
      case KIND.finch: case KIND.egret: stepGroundBirds(s, L_, g, dt, spd); break;
      case KIND.koi: stepKoi(s, L_, g, dt, spd); break;
      case KIND.frog: stepFrogs(s, L_, g, dt); break;
      case KIND.cat: stepCats(s, L_, g, dt); break;
      default: stepBeasts(s, L_, g, dt, spd); break;
    }
  }
  // -- first sight: one living creature per step, round robin
  seeOne(s, L_);
}

function cellKey(cx, cz) { return (cx + 4096) * 8192 + (cz + 4096); }
function manageCells(L_, P, all, s) {
  const S = L.CELL, R = L.RANGE, cx0 = Math.floor((P.x - R) / S), cx1 = Math.floor((P.x + R) / S), cz0 = Math.floor((P.z - R) / S), cz1 = Math.floor((P.z + R) / S);
  const ccx = Math.floor(P.x / S), ccz = Math.floor(P.z / S);
  if (ccx !== L_.cellX || ccz !== L_.cellZ || all) {
    L_.cellX = ccx; L_.cellZ = ccz;
    // forget far cells
    for (const [k, c] of L_.cells) {
      const x = c.cx * S + S / 2, z = c.cz * S + S / 2;
      if (Math.hypot(x - P.x, z - P.z) > L.FORGET) { for (const g of c.groups) release(L_, g); L_.cells.delete(k); }
    }
    // queue new ones nearest first
    L_.pending.length = 0;
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
      const x = cx * S + S / 2, z = cz * S + S / 2, d = Math.hypot(x - P.x, z - P.z);
      if (d > R) continue;
      const k = cellKey(cx, cz); if (L_.cells.has(k)) continue;
      L_.pending.push(Math.round(d) * 1e8 + k);
    }
    L_.pending.sort((a, b) => a - b);
    L_.pi = 0;
  }
  let n = all ? 1e9 : L.cellsPerStep;
  while (n-- > 0 && L_.pi < L_.pending.length) {
    const v = L_.pending[L_.pi++], k = v % 1e8, cx = Math.floor(k / 8192) - 4096, cz = (k % 8192) - 4096;
    if (L_.cells.has(k)) continue;
    const c = { cx, cz, groups: [] };
    L_.cells.set(k, c);
    const specs = cellGroups(L_, cx, cz);
    for (let j = 0; j < specs.length; j++) { const g = spawn(L_, 'c' + k + ':' + j, specs[j], s); if (g.slots.length) c.groups.push(g); else g.dead = true; }
  }
}
function manageSites(L_, P, s) {
  const SI = sites();
  L_.siteOn = L_.siteOn || new Map();
  for (const st of SI) {
    const d = Math.hypot(st.x - P.x, st.z - P.z), g = L_.siteOn.get(st.key);
    if (!g && d < st.range) {
      if (st.kind === KIND.bluebird && s.visited.has(st.bell.id)) continue;
      const n = st.kind === KIND.kite ? 3 + ((h2(st.x, st.z, 5) * 2) | 0) : st.kind === KIND.paper ? 4 + ((h2(st.x, st.z, 6) * 4) | 0) : 1;
      const ng = spawn(L_, st.key, { kind: st.kind, x: st.x, y: st.y, z: st.z, r: st.r || 6, n, isl: st.isl, site: st }, s);
      L_.siteOn.set(st.key, ng);
    } else if (g && (d > st.forget || g.dead)) { if (!g.dead) release(L_, g); L_.siteOn.delete(st.key); }
  }
}
function ensureFlocks(L_, s) {
  if (L_.flocks) return;
  L_.flocks = FLOCKS.map((f, fi) => spawn(L_, 'flock:' + fi, { kind: KIND.crane, x: 0, y: f.y, z: 0, r: 1, n: f.n, fi }, s));
  for (const g of L_.flocks) g.fi = g.data.fi;
}

// ------------------------------------------------------------------ behaviours
function faceTo(L_, i, dx, dz, rate, dt) { const a = Math.atan2(dx, dz); L_.yaw[i] += angD(a, L_.yaw[i]) * Math.min(1, rate * dt); }
function headTrack(L_, i, P, rate, dt, lim) {
  const a = Math.atan2(P.x - L_.x[i], P.z - L_.z[i]), d = clamp(angD(a, L_.yaw[i]), -lim, lim);
  L_.hyaw[i] += (d - L_.hyaw[i]) * Math.min(1, rate * dt);
}
function seeOne(s, L_) {
  const n = L_.n; let tries = 6;
  const p = s.p, P = p.pos, cp = Math.cos(p.pitch), fx = Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = Math.cos(p.yaw) * cp;
  // the 鲲 counts when any part of it is out of the cloud and near
  if (L_.kun.out > 0.1 && Math.hypot(L_.kun.x - P.x, L_.kun.y - P.y, L_.kun.z - P.z) < 420) discover(s, 'kun');
  while (tries-- > 0) {
    const i = L_.seeI = (L_.seeI + 1) % n, k = L_.kind[i];
    if (!k || L_.vis[i] < 0.5 || L_.mood[i] === 4) continue;
    if (s.seen.has('creature:' + NAMES[k])) continue;
    const dx = L_.x[i] - P.x, dy = L_.y[i] - P.y, dz = L_.z[i] - P.z, d = Math.hypot(dx, dy, dz);
    if (d > SEE[k] || d < 0.5) continue;
    if ((dx * fx + dy * fy + dz * fz) / d < 0.62) continue;
    discover(s, NAMES[k]);
    break;
  }
}
function discover(s, name) {
  if (WB.sim && WB.sim.discover) WB.sim.discover(s, 'creature', name);
  else if (!s.seen.has('creature:' + name)) { s.seen.add('creature:' + name); s.events.push('discover:creature:' + name); }
}
function emit(s, e) { if (WB.sim && WB.sim._) WB.sim._.emit(s, e); else s.events.push(e); }
function flush(s, L_, g, kind) { if (g.mood !== 2) { g.mood = 2; L_.flushes++; emit(s, 'flush:' + NAMES[kind]); } }

// ------------------------------------------------------------------ [touch] trust: she is quiet, and they come (WB.touch.trustOf: 0 … 1; under 0.3 nothing here changes the old rules)
let TR = 0;
const NEAR = { [KIND.deer]: 3.1, [KIND.fox]: 1.6, [KIND.hare]: 2.3, [KIND.squirrel]: 1.9 }, FAN = [0, 0.62, -0.62, 1.2, -1.2, 1.8, -1.8], COME = 50;
const friendly = (s, above) => TR > 0.3 && s.p.speed < 5 && above < 8 && above > -5;
/** An animal within r of her makes a friend of its kind (the first of each kind is told by WB.touch). */
function friendIf(s, L_, i, r) { const P = s.p.pos, dx = L_.x[i] - P.x, dz = L_.z[i] - P.z, dy = L_.y[i] - P.y; if (dx * dx + dz * dz < r * r && dy * dy < 9 && TR > 0.55 && !s.touch.friends.has(NAMES[L_.kind[i]])) WB.touch.friend(s, NAMES[L_.kind[i]]); }
/** The strike out in the world: small birds in its ring go up, the beasts raise their heads. */
function heardClap(s, L_) {
  const C = s.touch && s.touch.clap; if (!C || C.n === L_.clapN) return; const old = L_.clapN; L_.clapN = C.n; if (old === undefined || s.clock - C.t > 0.1) return;
  for (const g of L_.groups) { if (g.dead) continue; const d = Math.hypot(g.x - C.x, g.z - C.z); if (d > C.r * 1.6 || Math.abs(g.y - C.y) > 14) continue;
    if (g.kind === KIND.finch && g.mood !== 2 && d < C.r) { flush(s, L_, g, g.kind); g.t = 0; g.dx = (g.x - C.x) / (d || 1); g.dz = (g.z - C.z) / (d || 1); goHome(g); }
    else if (BEAST[g.kind] && g.mood === 0) g.mood = 1; }
}
/** One family of a kind comes to her, the nearest on that island; the others stay where they are and look. */
function taken(L_, g, dh, P) { for (const o of L_.groups) if (o !== g && !o.dead && o.kind === g.kind && (o.come || (o.isl === g.isl && o.mood < 2 && Math.hypot(o.x - P.x, o.z - P.z) < dh))) return true; return false; }
function goHome(g) { if (g.by) { g.by = false; g.x = g.data.x; g.z = g.data.z; g.r = g.data.r || 8; } }
/** Its place by her for beast j of a group → tx tz, and how fast it goes there: deer fan out before her and stop three metres off, a fox sits down at her side
    and looks where she looks, its cubs beyond it, a hare goes round her in hops, a squirrel comes by starts. */
function comeTo(s, L_, g, i, j, dt) {
  const P = s.p.pos, k = g.kind, sd = L_.seed[i], d = Math.hypot(P.x - L_.x[i], P.z - L_.z[i]); L_.t[i] -= dt;
  if (k === KIND.deer) { const a = g.ca + FAN[j % 7], r = 3.1 + 0.5 * j + (j > 3 ? 2 : 0); L_.tx[i] = P.x + Math.sin(a) * r; L_.tz[i] = P.z + Math.cos(a) * r; return d > 16 ? 2.6 : d > 7 ? 1.5 : 0.8; }
  if (k === KIND.fox) { const a = s.p.yaw + g.cs * (j ? 0.78 + 0.34 * j : 1.45), r = j ? 2.1 + 0.36 * j : 1.6; L_.tx[i] = P.x + Math.sin(a) * r; L_.tz[i] = P.z + Math.cos(a) * r; return d > 14 ? 2.8 : d > 5 ? 1.7 : 0.9; }
  if (k === KIND.hare) {
    if (d > 4.5) { L_.tx[i] = P.x; L_.tz[i] = P.z; return 2.6; }
    if (L_.t[i] <= 0) { const a = Math.atan2(L_.x[i] - P.x, L_.z[i] - P.z) + (j & 1 ? -1 : 1) * (0.5 + sd * 0.5), r = 2.2 + 0.7 * sd; L_.tx[i] = P.x + Math.sin(a) * r; L_.tz[i] = P.z + Math.cos(a) * r; L_.t[i] = 1.3 + 1.6 * h2(i, (s.clock * 3) | 0, 51); }
    return 2.2;
  }
  if (L_.t[i] <= 0) { // the squirrel
    const a = Math.atan2(L_.x[i] - P.x, L_.z[i] - P.z), r = Math.max(NEAR[k] + 0.5 * j, d - 2.6), b = a + (h2(i, (s.clock * 3) | 0, 52) - 0.5) * (d > 4 ? 0.5 : 0.9); L_.tx[i] = P.x + Math.sin(b) * r; L_.tz[i] = P.z + Math.cos(b) * r; L_.t[i] = 0.9 + 1.3 * h2(i, (s.clock * 5) | 0, 53); }
  return 3.4;
}
/** A roof cat comes down when she is quiet close by: a jump, a walk, a turn round her legs, then it sits down by her; and home again the same way.
    g.c = {st 1 down · 2 on the ground · 3 going home · 4 up, u, x y z (its roof) yaw, jx jy jz (where it lands), a, near} → true while it is away from its roof. */
function catComes(s, L_, g, i, dt) {
  const P = s.p.pos, F = s.touch && s.touch.floor; let c = g.c;
  if (!c) {
    if (TR < 0.6 || !F || F.kind === 'wood' || !g.isl || s.p.speed > 3.5) return false; const dx = P.x - L_.x[i], dz = P.z - L_.z[i], d = Math.hypot(dx, dz), up = L_.y[i] - P.y; if (d > 17 || d < 1 || up < -1.5 || up > 7 || s.clock < (g.look || 0)) return false; g.look = s.clock + 0.7;
    for (let r = 1.4; r < Math.min(d - 0.8, 9); r += 0.8) { // the first open ground between its roof and her
      const x = L_.x[i] + dx / d * r, z = L_.z[i] + dz / d * r; if (!onIsland(g.isl, x, z, SF) || Math.abs(SF.top + 1 - P.y) > 1.6 || L_.y[i] - SF.top < 0.3) continue; const y = SF.top;
      if (WB.world.solidSweep(x, y + 3.2, z, x, y + 0.3, z, 0.2) <= 1 || WB.world.solidSweep(x, y + 0.5, z, P.x, P.y - 0.3, P.z, 0.15) < 0.9) continue;
      g.c = c = { st: 1, u: 0, x: L_.x[i], y: L_.y[i], z: L_.z[i], yaw: L_.aux[i], jx: x, jy: y, jz: z, a: 0, near: 0 }; break;
    }
    if (!c) return false;
  }
  if (c.st === 1 || c.st === 4) { // the jump: gathered, stretched, down on the fore paws
    const T = 0.34 + Math.hypot(c.jx - c.x, c.jz - c.z) / 9; c.u = Math.min(1, c.u + dt / T); const u = c.st === 1 ? c.u : 1 - c.u, h = c.y - c.jy;
    L_.x[i] = c.x + (c.jx - c.x) * u; L_.z[i] = c.z + (c.jz - c.z) * u; L_.y[i] = c.y - h * u * u + 0.55 * Math.sin(Math.PI * u) * (1 - u * 0.4);
    L_.yaw[i] += angD(Math.atan2((c.jx - c.x) * (c.st === 1 ? 1 : -1), (c.jz - c.z) * (c.st === 1 ? 1 : -1)), L_.yaw[i]) * Math.min(1, dt * 9); L_.pose[i] *= 1 - Math.min(1, dt * 12); L_.amp[i] = 0.7; L_.ph[i] = 1.2 + c.u; L_.pitch[i] = (c.st === 1 ? -0.5 : 0.5) * Math.sin(Math.PI * c.u);
    if (c.u >= 1) { L_.pitch[i] = 0; if (c.st === 4) { g.c = null; L_.yaw[i] = c.yaw; L_.y[i] = c.y; L_.amp[i] = 0; } else { c.st = 2; c.u = 0; L_.y[i] = c.jy; } }
    return true;
  }
  const dx = L_.x[i] - P.x, dz = L_.z[i] - P.z, d = Math.hypot(dx, dz); let v = 1.1;
  if (c.st === 2 && (TR < 0.2 || Math.hypot(P.x - c.x, P.z - c.z) > 24)) { c.st = 3; c.u = 0; }
  if (c.st === 3) { L_.tx[i] = c.jx; L_.tz[i] = c.jz; v = 2.2; c.u += dt; if (Math.hypot(c.jx - L_.x[i], c.jz - L_.z[i]) < 0.3 || c.u > 14) { L_.x[i] = c.jx; L_.z[i] = c.jz; c.st = 4; c.u = 0; return true; } }
  else if (d > 1.5) { L_.tx[i] = P.x + dx / d * 0.7; L_.tz[i] = P.z + dz / d * 0.7; v = d > 6 ? 1.9 : 1.1; c.a = Math.atan2(dx, dz); }
  else { c.near += dt; if (c.near < 11) { c.a = Math.atan2(dx, dz) + 0.7; L_.tx[i] = P.x + Math.sin(c.a) * 0.72; L_.tz[i] = P.z + Math.cos(c.a) * 0.72; v = 0.6; } else { v = 0; if (c.near > 40) c.near = 0; } }
  const m = walk(L_, i, g, dt, v), sit = !m && c.st === 2 && v === 0 ? 1 : 0; L_.pose[i] += (sit - L_.pose[i]) * Math.min(1, dt * (sit ? 2 : 6)); L_.tail[i] = 1; L_.ph[i] += m ? 0 : dt; if (d < 9) headTrack(L_, i, P, 4, dt, 1.2); friendIf(s, L_, i, 2);
  return true;
}

// cranes in V
/* A visit: VISIT_AT s after the start and then every VISIT s the second flock leaves its far route for VISIT_LEN s and crosses the
   traveller's view, 26 m before her and a little above. The line is laid out from where she looks when it begins and moves with her. */
const VISIT = 88, VISIT_LEN = 26, VISIT_AT = 7;
function visitLead(g, u, out) { // u 0 … 1 through the visit
  const V = g.v, q = 2 * u - 1, side = V.dir * q * 135, ah = 26 + 64 * q * q, dq = 2 / VISIT_LEN;
  out.x = V.x + V.fx * ah + V.fz * side; out.z = V.z + V.fz * ah - V.fx * side; out.y = V.y + 6.5 + 15 * q * q;
  let vx = V.vx + (V.fx * 128 * q + V.fz * V.dir * 135) * dq, vz = V.vz + (V.fz * 128 * q - V.fx * V.dir * 135) * dq; const vl = Math.hypot(vx, vz) || 1; out.fx = vx / vl; out.fz = vz / vl; out.v = vl;
  return out;
}
function visit(s, g, u) { // begin one (dev: at u of its way)
  const P = s.p.pos, y = s.p.yaw; g.v = { t0: s.clock - (u || 0) * VISIT_LEN, x: P.x, y: P.y, z: P.z, fx: Math.sin(y), fz: Math.cos(y), vx: 0, vz: 0, dir: h2((s.clock / VISIT) | 0, 3, 77) < 0.5 ? 1 : -1, lift: 0 };
}
function visitStep(s, L_, g, dt) {
  const k = Math.floor((s.clock - VISIT_AT) / VISIT);
  if (!g.v) { if (dt > 0 && k !== g.vk && s.clock >= VISIT_AT) { g.vk = k; if (s.phase === 'explore' && s.clock - VISIT_AT - k * VISIT < 4) visit(s, g, 0); } if (!g.v) return false; }
  const V = g.v, u = (s.clock - V.t0) / VISIT_LEN; if (u > 1 || u < 0) { g.v = null; for (const i of g.slots) L_.vis[i] = 1; return false; }
  // the line follows her, so that a flying traveller still meets them
  const P = s.p.pos, e = Math.min(1, dt * 1.6), mx = (P.x - V.x) * e, mz = (P.z - V.z) * e; V.x += mx; V.z += mz; V.y += (P.y - V.y) * e;
  if (dt > 0) { V.vx = mx / dt; V.vz = mz / dt; }
  const vis = Math.min(1, u * 14, (1 - u) * 14), W = WB.world;
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], rank = (j + 1) >> 1, side = j === 0 ? 0 : (j & 1 ? 1 : -1), t = s.clock; visitLead(g, u, FLO);
    const rx = FLO.fz, rz = -FLO.fx, w = 2.5 + Math.sin(t * 0.7 + j * 1.3) * 0.4;
    const x = FLO.x - FLO.fx * rank * 2.1 + rx * side * rank * w, z = FLO.z - FLO.fz * rank * 2.1 + rz * side * rank * w; let y = FLO.y - rank * 0.45 + Math.sin(t * 0.9 + j) * 0.5;
    for (let q = 0; q < 14 && W.inside(x, y, z, 1.6); q++) y += 4; // a tree-high rock on the line: over it
    L_.x[i] = x; L_.z[i] = z; L_.y[i] = y; L_.yaw[i] = Math.atan2(FLO.fx, FLO.fz); L_.pitch[i] = 0; L_.bank[i] = -0.1 * V.dir; L_.vis[i] = vis;
    const bout = Math.sin(t * 0.9 - rank * 0.5) > -0.55 ? 1 : 0; L_.amp[i] += (bout - L_.amp[i]) * Math.min(1, dt * 2 + (dt ? 0 : 1)); L_.ph[i] = t * TAU * 1.15 - rank * 0.9;
    L_.vx[i] = FLO.fx * FLO.v; L_.vz[i] = FLO.fz * FLO.v; L_.pose[i] = 0;
  }
  return true;
}
function stepCranes(s, L_, g, dt) {
  const fi = g.fi, f = FLOCKS[fi], t = s.clock + L_.craneOff;
  if (fi === 1 && visitStep(s, L_, g, dt)) return;
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], rank = (j + 1) >> 1, side = j === 0 ? 0 : (j & 1 ? 1 : -1);
    flockLead(fi, t - rank * 0.28, FLO);
    const rx = FLO.fz, rz = -FLO.fx; // right of travel
    const sway = Math.sin(t * 0.7 + j * 1.3) * 0.5;
    L_.x[i] = FLO.x - FLO.fx * rank * 1.2 + rx * side * rank * (3.0 + sway);
    L_.z[i] = FLO.z - FLO.fz * rank * 1.2 + rz * side * rank * (3.0 + sway);
    L_.y[i] = FLO.y - rank * 0.6 + Math.sin(t * 0.9 + j) * 0.6;
    L_.yaw[i] = Math.atan2(FLO.fx, FLO.fz); L_.pitch[i] = 0; L_.bank[i] = -0.12 * f.dir;
    // the flap wave runs back along the V: long glides between bouts of slow deep beats
    const bout = Math.sin(t * 0.33 + fi * 2) > -0.35 ? 1 : 0;
    L_.amp[i] += (bout - L_.amp[i]) * Math.min(1, dt * 1.5);
    L_.ph[i] = t * TAU * 1.7 - rank * 0.9;
    L_.vx[i] = FLO.fx * f.v; L_.vz[i] = FLO.fz * f.v; L_.pose[i] = 0;
  }
}
// birds circling in an updraft: a kettle that turns where the air rises
function stepKites(s, L_, g, dt) {
  const d = g.site.draft, t = s.clock, P = s.p.pos;
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], sd = L_.seed[i];
    const r = d.r * (0.55 + 0.4 * sd), w = (7.5 + 3 * sd) / r * (j & 1 ? 1 : -1) * (h2(d.pos.x, d.pos.z, 9) < 0.5 ? 1 : -1);
    const a = t * w + sd * TAU;
    // each bird climbs the column and slides down again on its own slow cycle
    const hh = d.pos.y + d.h * (0.5 + 0.38 * Math.sin(t * 0.045 + sd * 9) + 0.1 * j / g.slots.length);
    let x = d.pos.x + Math.cos(a) * r, z = d.pos.z + Math.sin(a) * r;
    // the traveller in the column: they widen round her
    const dx = x - P.x, dz = z - P.z, dd = Math.hypot(dx, dz);
    if (dd < 14 && dd > 0.01 && Math.abs(hh - P.y) < 10) { x += dx / dd * (14 - dd); z += dz / dd * (14 - dd); }
    L_.vx[i] = -Math.sin(a) * r * w; L_.vz[i] = Math.cos(a) * r * w;
    let yy = hh; for (let q = 0; q < 12 && WB.world.inside(x, yy, z, 1.5); q++) yy += 4; // a column with rock in it: over the rock
    L_.x[i] = x; L_.z[i] = z; L_.y[i] = yy;
    L_.yaw[i] = Math.atan2(L_.vx[i], L_.vz[i]);
    L_.bank[i] = clamp(Math.atan(r * w * w / 9.8), -0.7, 0.7) * (w > 0 ? -1 : 1);
    L_.pitch[i] = 0.03; L_.pose[i] = 0;
    const flap = Math.sin(t * 0.21 + sd * 13) > 0.82 ? 1 : 0; // now and then a few beats
    L_.amp[i] += (flap * 0.8 + 0.05 - L_.amp[i]) * Math.min(1, dt * 3); L_.ph[i] += dt * 9;
  }
}
// the bluebird: waits near an unrung bell; when the traveller comes it flies a short way toward the bell and waits again
const LEAD = [52, 30, 15, 5];
const LP = { x: 0, y: 0, z: 0 };
function leadPoint(g, k, out) {
  const W = WB.world, b = g.site.bell.pos, d = LEAD[k];
  if (k === 3) { out.x = b.x; out.y = b.y + 2.2; out.z = b.z; return out; }
  for (let tr = 0; tr < 10; tr++) {
    const rot = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, 3.14][tr], up = tr > 5 ? 0.5 : 0.2;
    const c = Math.cos(rot), sn = Math.sin(rot), ux = g.ux * c + g.uz * sn, uz = -g.ux * sn + g.uz * c;
    for (let f = 1; f >= 0.35; f -= 0.3) {
      out.x = b.x + ux * d * f; out.z = b.z + uz * d * f; out.y = b.y + 2 + d * f * up;
      const gs = W.surface(out.x, out.z, out.y + 50); if (gs && out.y < gs.y + 3) out.y = gs.y + 3;
      if (!W.inside(out.x, out.y, out.z, 1.5) && !W.blocked(b, out, 0.5)) return out;
    }
  }
  out.x = b.x; out.y = b.y + 3; out.z = b.z; return out;
}
function stepBluebird(s, L_, g, dt) {
  const b = g.site.bell, P = s.p.pos, i = g.slots[0];
  if (i === undefined) return;
  const dB = Math.hypot(P.x - b.pos.x, P.y - b.pos.y, P.z - b.pos.z);
  if (s.visited.has(b.id) && L_.mood[i] !== 4) { L_.mood[i] = 4; L_.t[i] = 0; } // rung: a last turn round the bell, then away
  if (L_.mood[i] === 4) {
    L_.t[i] += dt; const t = L_.t[i];
    L_.tx[i] = b.pos.x + Math.cos(t * 2.2) * (4 + t * 3); L_.tz[i] = b.pos.z + Math.sin(t * 2.2) * (4 + t * 3); L_.ty[i] = b.pos.y + 3 + t * 6;
    if (t > 9) L_.vis[i] = Math.max(0, L_.vis[i] - dt * 0.5);
    if (L_.vis[i] <= 0) { release(L_, g); return; }
  } else {
    let k = L_.aux[i] | 0;
    if (dB > 220) { k = 0; g.lead = false; }
    if (!g.lead && dB < 170) { // the traveller's approach fixes the direction the bird leads from
      const dx = P.x - b.pos.x, dz = P.z - b.pos.z, dl = Math.hypot(dx, dz) || 1; g.ux = dx / dl; g.uz = dz / dl; g.lead = true; k = 0;
      g.pts = [0, 1, 2, 3].map((q) => { const o = { x: 0, y: 0, z: 0 }; leadPoint(g, q, o); return o; });
    }
    if (g.lead) {
      const q = g.pts[k], dq = Math.hypot(P.x - q.x, P.y - q.y, P.z - q.z);
      if (k < 3 && (dq < 24 || dB < LEAD[k] * 0.8)) k++;
      const q2 = g.pts[k];
      L_.tx[i] = q2.x; L_.ty[i] = q2.y; L_.tz[i] = q2.z;
      if (k === 3) { // a small ring round the bell, where the air is open
        const a = s.clock * 1.6, cx = L_.tx[i] + Math.cos(a) * 2.6, cz = L_.tz[i] + Math.sin(a) * 2.6;
        if (!WB.world.inside(cx, L_.ty[i], cz, 0.8)) { L_.tx[i] = cx; L_.tz[i] = cz; }
      }
    } else { // rest: a slow loop round the bell, low over it
      const a = s.clock * 0.5 + L_.seed[i] * TAU, q = Math.atan2(P.z - b.pos.z, P.x - b.pos.x) + 1.1 * Math.sin(a); // on her side of the bell, never behind it
      L_.tx[i] = b.pos.x + Math.cos(q) * 5; L_.ty[i] = b.pos.y + 2.6 + Math.sin(a * 2) * 0.8; L_.tz[i] = b.pos.z + Math.sin(q) * 5;
    }
    L_.aux[i] = k;
  }
  flyTo(L_, i, dt, 16, 4.5);
  // hovering on the spot: quick shallow beats; flying: deep ones
  const v = Math.hypot(L_.vx[i], L_.vy[i], L_.vz[i]);
  L_.amp[i] = 1; L_.ph[i] += dt * (v > 4 ? 13 : 17); L_.pose[i] = 0;
}
/** Steer a flyer toward its target (tx ty tz): speed cap, turn rate; keeps it above ground and out of rock. */
function flyTo(L_, i, dt, vmax, acc) {
  const W = WB.world;
  const dx = L_.tx[i] - L_.x[i], dy = L_.ty[i] - L_.y[i], dz = L_.tz[i] - L_.z[i], d = Math.hypot(dx, dy, dz);
  const want = Math.min(vmax, d * 1.2);
  const wx = d > 0.01 ? dx / d * want : 0, wy = d > 0.01 ? dy / d * want : 0, wz = d > 0.01 ? dz / d * want : 0;
  const k = Math.min(1, acc * dt);
  L_.vx[i] += (wx - L_.vx[i]) * k; L_.vy[i] += (wy - L_.vy[i]) * k; L_.vz[i] += (wz - L_.vz[i]) * k;
  let nx = L_.x[i] + L_.vx[i] * dt, ny = L_.y[i] + L_.vy[i] * dt, nz = L_.z[i] + L_.vz[i] * dt;
  if (W.inside(nx, ny, nz, 0) || W.inside(nx, ny, nz, 0.4) && !W.inside(L_.x[i], L_.y[i], L_.z[i], 0.4)) { // rock ahead: hold, lift a little
    nx = L_.x[i]; nz = L_.z[i]; ny = W.inside(nx, L_.y[i] + 0.3, nz, 0.4) ? L_.y[i] : L_.y[i] + 0.3 * dt * 10; L_.vx[i] *= 0.5; L_.vz[i] *= 0.5; L_.vy[i] = 0.5;
  }
  L_.x[i] = nx; L_.y[i] = ny; L_.z[i] = nz;
  const hv = Math.hypot(L_.vx[i], L_.vz[i]);
  if (hv > 0.4) { const a = Math.atan2(L_.vx[i], L_.vz[i]), da = angD(a, L_.yaw[i]); L_.yaw[i] += da * Math.min(1, dt * 6); L_.bank[i] += (clamp(-da * 1.5, -0.8, 0.8) - L_.bank[i]) * Math.min(1, dt * 4); }
  L_.pitch[i] += (clamp(Math.atan2(L_.vy[i], hv + 0.5), -0.6, 0.6) - L_.pitch[i]) * Math.min(1, dt * 4);
}
// paper cranes: drift round their roost; when the traveller passes at wind speed they ride her wake for a while
function stepPaper(s, L_, g, dt) {
  const p = s.p, P = p.pos, wk = s.wake, d = Math.hypot(P.x - g.x, P.y - g.y, P.z - g.z);
  if (g.mood === 0 && p.windOn && d < 36) { g.mood = 2; g.t = 0; emit(s, 'flush:paper'); }
  if (g.mood === 2) { g.t += dt; if (g.t > 14 || !p.windOn && g.t > 4) { g.mood = 1; g.t = 0; } }
  else if (g.mood === 1) { g.t += dt; if (g.t > 20) g.mood = 0; }
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], sd = L_.seed[i];
    if (g.mood === 2 && wk && wk.n > 4) {
      const back = 3 + j * 2, idx = (wk.head - Math.min(back, wk.n - 1) + 160) % 160;
      const side = (j & 1 ? 1 : -1) * (1.5 + (j >> 1) * 0.9);
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      L_.tx[i] = wk.x[idx] + rx * side; L_.ty[i] = wk.y[idx] + 0.6 + Math.sin(s.clock * 2 + j) * 0.8; L_.tz[i] = wk.z[idx] + rz * side;
      flyTo(L_, i, dt, 62, 3.2);
    } else {
      const a = s.clock * (0.32 + 0.1 * sd) * (j & 1 ? 1 : -1) + sd * TAU, r = 3 + 3 * sd, by = TR > 0.5 && d < 34; // [touch] round her when she is quiet
      L_.tx[i] = (by ? P.x : g.x) + Math.cos(a) * r; L_.ty[i] = (by ? P.y + 1.6 : g.y) + Math.sin(s.clock * 0.5 + j) * (by ? 0.6 : 1.2) + (sd - 0.5) * (by ? 1.4 : 3); L_.tz[i] = (by ? P.z : g.z) + Math.sin(a) * r;
      flyTo(L_, i, dt, g.mood === 1 ? 20 : 4, 2);
    }
    L_.ph[i] += dt * (3 + 2 * sd); L_.amp[i] = 0.7; L_.pose[i] = 0;
  }
}
// finches and egrets: on the ground (or in the water) until a fast low pass flushes them
function stepGroundBirds(s, L_, g, dt, spd) {
  const W = WB.world, P = s.p.pos, egret = g.kind === KIND.egret;
  const dxg = g.x - P.x, dzg = g.z - P.z, dh = Math.hypot(dxg, dzg), above = P.y - g.y;
  // flush: a fast low pass straight at them, or anybody too close
  const calm = friendly(s, above); // [touch] she is quiet: they stay, and the finches come down before her
  if (g.mood !== 2 && !calm && ((spd > 22 && dh < (egret ? 34 : 26) && above < (egret ? 18 : 12)) || dh < (egret ? 12 : 7) && above < 8)) {
    flush(s, L_, g, g.kind); g.t = 0;
    const dl = dh || 1; g.dx = dxg / dl; g.dz = dzg / dl;
    if (spd > 5) { const vl = Math.hypot(s.p.vel.x, s.p.vel.z) || 1; g.dx = g.dx * 0.5 + s.p.vel.x / vl * 0.8; g.dz = g.dz * 0.5 + s.p.vel.z / vl * 0.8; const l2 = Math.hypot(g.dx, g.dz) || 1; g.dx /= l2; g.dz /= l2; }
  } else if (g.mood === 0 && dh < (egret ? 45 : 30) && above < 25) g.mood = 1;
  else if (g.mood === 1 && dh > (egret ? 55 : 38)) g.mood = 0;
  if (g.by && !calm && TR < 0.15) { goHome(g); if (g.mood < 2) { g.mood = 3; g.t = 0; } } // [touch]
  else if (!egret && !g.by && calm && TR > 0.62 && spd < 3.5 && dh < 36 && g.isl && g.mood !== 2) {
    const x = P.x + Math.sin(s.p.yaw + 0.35) * 2.7, z = P.z + Math.cos(s.p.yaw + 0.35) * 2.7; if (onIsland(g.isl, x, z, SF) && Math.abs(SF.top + 1 - P.y) < 1.5) { g.by = true; g.x = x; g.z = z; g.r = 1.7; g.mood = 3; g.t = 0; }
  }
  if (g.mood === 2) { g.t += dt; if (g.t > (egret ? 16 : 11) && (dh > 30 || TR > 0.6)) { g.mood = 3; g.t = 0; } } // [touch] they come down again when she is quiet
  else if (g.mood === 3) { g.t += dt; }
  let landed = 0;
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], sd = L_.seed[i];
    if (g.mood === 2) {
      // up and away: out ahead of her line, then round in a wide circle
      const tt = g.t, a = sd * TAU + tt * 0.5 * (j & 1 ? 1 : -1), far = Math.min(1, tt / 2.5);
      const cx = g.x + g.dx * (egret ? 50 : 34) * far, cz = g.z + g.dz * (egret ? 50 : 34) * far;
      L_.tx[i] = cx + Math.cos(a) * (6 + 8 * sd); L_.tz[i] = cz + Math.sin(a) * (6 + 8 * sd); L_.ty[i] = g.y + (egret ? 14 : 9) * far + 3 + sd * 4;
      flyTo(L_, i, dt, egret ? 10 : 13, egret ? 2.2 : 5);
      L_.pose[i] += (0 - L_.pose[i]) * Math.min(1, dt * 8); L_.amp[i] = 1; L_.ph[i] += dt * (egret ? 7 : 22);
    } else if (g.mood === 3) {
      // back down to the home patch, each to its own spot
      const a = sd * TAU, r = g.r * Math.sqrt(L_.vari[i]);
      const hx = g.x + Math.sin(a) * r, hz = g.z + Math.cos(a) * r, hy = egret ? wadeY(g, hx, hz) : groundY(g, hx, hz);
      L_.tx[i] = hx; L_.tz[i] = hz; L_.ty[i] = hy;
      const d = Math.hypot(hx - L_.x[i], hy - L_.y[i], hz - L_.z[i]);
      if (d > 0.4) { flyTo(L_, i, dt, egret ? 8 : 9, 3); L_.amp[i] = d > 3 ? 1 : 0.5; L_.ph[i] += dt * (egret ? 7 : 22); L_.pose[i] += ((d < 2 ? 1 : 0) - L_.pose[i]) * Math.min(1, dt * 4); }
      else { L_.x[i] = hx; L_.y[i] = hy; L_.z[i] = hz; L_.vx[i] = L_.vy[i] = L_.vz[i] = 0; L_.pose[i] = 1; L_.amp[i] = 0; L_.pitch[i] = 0; L_.bank[i] = 0; landed++; }
    } else {
      // on the ground: hops (finches) or slow wading steps (egrets); heads up when she is near
      L_.pose[i] = 1; L_.amp[i] = 0; L_.pitch[i] *= 0.9; L_.bank[i] *= 0.9;
      L_.t[i] -= dt;
      if (L_.t[i] <= 0) {
        const r = h2(i * 13 + (s.clock * 3 | 0), j, 21), r2 = h2(i, (s.clock * 7) | 0, 22);
        L_.t[i] = egret ? 2 + r * 4 : 0.35 + r * 1.2;
        const a = r2 * TAU, st = egret ? 0.8 : 0.5, nx = L_.x[i] + Math.sin(a) * st, nz = L_.z[i] + Math.cos(a) * st;
        if (egret && calm && TR > 0.6 && dh < 40) { const q = Math.atan2(P.x - L_.x[i], P.z - L_.z[i]) + (r2 - 0.5) * 1.8, ex = L_.x[i] + Math.sin(q) * st, ez = L_.z[i] + Math.cos(q) * st; if (Math.hypot(ex - P.x, ez - P.z) > 3.5 && Math.hypot(ex - g.x, ez - g.z) < g.r * 1.3) { L_.tx[i] = ex; L_.tz[i] = ez; L_.ty[i] = L_.y[i]; } } // [touch] it wades her way
        else if (Math.hypot(nx - g.x, nz - g.z) < g.r && (egret || onIsland(g.isl, nx, nz, SF) && !hits(g, nx, SF.top, nz, 0.12))) { L_.tx[i] = nx; L_.tz[i] = nz; L_.ty[i] = egret ? L_.y[i] : SF.top; }
        L_.hpitch[i] = g.mood === 1 ? -0.1 : (r > 0.55 ? 0.7 : -0.05); // peck / fish
      }
      const dx = L_.tx[i] - L_.x[i], dz = L_.tz[i] - L_.z[i], d = Math.hypot(dx, dz);
      if (d > 0.02) {
        const v = egret ? 0.5 : 2.4, mv = Math.min(d, v * dt);
        L_.x[i] += dx / d * mv; L_.z[i] += dz / d * mv; L_.yaw[i] += angD(Math.atan2(dx, dz), L_.yaw[i]) * Math.min(1, dt * 8);
        L_.y[i] = egret ? wadeY(g, L_.x[i], L_.z[i]) : groundY(g, L_.x[i], L_.z[i]) + Math.abs(Math.sin(Math.PI * Math.min(1, d / 0.5))) * 0.12;
        L_.ph[i] += dt * (egret ? 3 : 0);
      }
      if (calm) friendIf(s, L_, i, egret ? 8 : 4.5); // [touch]
      if (g.mood === 1 && !g.by) { headTrack(L_, i, P, 4, dt, 1.4); L_.hpitch[i] = -0.15; } else L_.hyaw[i] *= 1 - Math.min(1, dt * 2);
    }
  }
  if (g.mood === 3 && landed === g.slots.length) g.mood = 0;
}
/** An egret's feet: in the water (a little under its surface) but never under the ground. */
function wadeY(g, x, z) { if (!g.isl) return g.y - 0.1; WB.world.sample(g.isl, x, z, SF2); return Math.max(g.data.y - 0.1, SF2.top + 0.02); }
function groundY(g, x, z) { if (g.isl) { WB.world.sampleFast(g.isl, x, z, SF2); if (SF2.m > -1e8) return SF2.top; } return g.y; }
/** [orch] 8t: how much water lies at (x, z), looked up once per 0.4 m square: a koi asked the island's outline twice a step, which cost more than a duel. */
let PONDS = new WeakMap(), pondN = -1, pondS = null;
function wet(s, isl, x, z) {
  if (pondS !== s || pondN !== s.visited.size) { pondS = s; pondN = s.visited.size; PONDS = new WeakMap(); } // (a bell may let water in)
  let M = PONDS.get(isl); if (!M || M.size > 6000) PONDS.set(isl, M = new Map());
  const cx = Math.floor(x * 2.5), cz = Math.floor(z * 2.5), k = (cx + 32768) * 65536 + cz + 32768; let w = M.get(k);
  if (w === undefined) { WB.world.cover(isl, (cx + 0.5) * 0.4, (cz + 0.5) * 0.4, C); M.set(k, w = C.water); }
  return w;
}
// koi: slow circles under the surface; a skim scatters them
function stepKoi(s, L_, g, dt, spd) {
  const P = s.p.pos, dh = Math.hypot(g.x - P.x, g.z - P.z), above = P.y - g.y;
  const calm = friendly(s, above) && dh < 26; // [touch] they gather where she sits by the water or hangs low over it
  if (g.mood !== 2 && !calm && dh < 11 && above < 7 && (spd > 8 || dh < 5)) { flush(s, L_, g, KIND.koi); g.t = 0; }
  if (g.mood === 2) { g.t += dt; if (g.t > 4) g.mood = 0; }
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], sd = L_.seed[i];
    L_.t[i] -= dt;
    if (g.mood === 2) {
      const dx = L_.x[i] - P.x, dz = L_.z[i] - P.z, d = Math.hypot(dx, dz) || 1;
      L_.tx[i] = L_.x[i] + dx / d * 4; L_.tz[i] = L_.z[i] + dz / d * 4; L_.t[i] = 0.5;
    } else if (L_.t[i] <= 0) {
      const r = h2(i * 7 + ((s.clock * 2) | 0), j, 31), a = h2(i, (s.clock * 5) | 0, 32) * TAU;
      L_.t[i] = 2 + r * 4;
      L_.tx[i] = g.x + Math.sin(a) * g.r * r; L_.tz[i] = g.z + Math.cos(a) * g.r * r;
      if (calm && TR > 0.5) { L_.tx[i] = P.x + Math.sin(a) * (0.5 + 1.6 * r); L_.tz[i] = P.z + Math.cos(a) * (0.5 + 1.6 * r); L_.t[i] = 1.4 + r * 1.6; } // [touch]
    }
    // keep to the water: a target over dry ground is pulled back to the centre
    if (g.isl) { if (wet(s, g.isl, L_.tx[i], L_.tz[i]) < 0.6) { L_.tx[i] = (L_.tx[i] + g.x) * 0.5; L_.tz[i] = (L_.tz[i] + g.z) * 0.5; if (L_.t[i] > 0.3) L_.t[i] = 0.3; } }
    const dx = L_.tx[i] - L_.x[i], dz = L_.tz[i] - L_.z[i], d = Math.hypot(dx, dz);
    const v = g.mood === 2 ? 3.2 : (calm && TR > 0.5 ? 0.9 : 0.35) + 0.25 * sd; if (calm) friendIf(s, L_, i, 4.5); // [touch]
    const want = Math.atan2(dx, dz), da = angD(want, L_.yaw[i]);
    L_.yaw[i] += da * Math.min(1, dt * (g.mood === 2 ? 6 : 1.2));
    const fw = d > 0.2 ? v * Math.max(0, Math.cos(da)) : 0;
    L_.x[i] += Math.sin(L_.yaw[i]) * fw * dt; L_.z[i] += Math.cos(L_.yaw[i]) * fw * dt;
    if (g.isl) { if (wet(s, g.isl, L_.x[i], L_.z[i]) < 0.45) { L_.x[i] -= Math.sin(L_.yaw[i]) * fw * dt * 1.5; L_.z[i] -= Math.cos(L_.yaw[i]) * fw * dt * 1.5; L_.yaw[i] += 0.8 * dt; } }
    L_.y[i] = g.y - 0.16 - 0.22 * sd - (g.mood === 2 ? 0.25 : 0); // just under the skin of the water: their colours read through it
    L_.ph[i] += dt * (2.2 + fw * 3.5); L_.amp[i] = 0.35 + Math.min(1, fw / 2);
    L_.bank[i] = clamp(-da, -0.5, 0.5) * 0.6;
  }
}
// frogs on lotus leaves: plop into the water when she comes near, back on the leaf a while later
function stepFrogs(s, L_, g, dt) {
  const P = s.p.pos, dh = Math.hypot(g.x - P.x, g.z - P.z), above = P.y - g.y;
  const calm = friendly(s, above); // [touch] they stay on their leaves
  if (g.mood === 0 && !calm && dh < 13 && above < 9) { flush(s, L_, g, KIND.frog); g.t = 0; }
  if (g.mood === 2) { g.t += dt; if (g.t > 9 && (dh > 16 || TR > 0.6)) { g.mood = 0; } } // [touch] or she is quiet
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], sd = L_.seed[i];
    if (g.mood === 2) {
      const tt = g.t - sd * 0.5; // not all at once
      if (tt < 0) continue;
      if (tt < 0.5) { const s1 = tt / 0.5; L_.pose[i] = 0; L_.amp[i] = 1; // the jump: up and out, then in
        if (!L_.aux[i]) { L_.aux[i] = 1; L_.vx[i] = Math.sin(L_.yaw[i]) * 2.2; L_.vz[i] = Math.cos(L_.yaw[i]) * 2.2; L_.ty[i] = L_.y[i]; }
        L_.x[i] += L_.vx[i] * dt; L_.z[i] += L_.vz[i] * dt; L_.y[i] = L_.ty[i] + Math.sin(Math.PI * s1) * 0.45 - s1 * 0.3;
      } else { L_.vis[i] = Math.max(0, 1 - (tt - 0.5) * 4); L_.y[i] = g.y - 0.3; }
    } else {
      if (L_.aux[i]) { // back on its leaf
        L_.aux[i] = 0; const lp = frogPad(g, j, L_.seed[i], L_.vari[i]); L_.x[i] = lp.x; L_.y[i] = lp.y; L_.z[i] = lp.z; L_.vis[i] = 1;
      }
      L_.pose[i] = 1; L_.amp[i] = 0; L_.vis[i] = Math.min(1, L_.vis[i] + dt);
      L_.ph[i] += dt * (1.5 + sd); // throat
      if (dh < 25) headTrack(L_, i, P, 2, dt, 0.5); if (calm) friendIf(s, L_, i, 6); // [touch]
    }
  }
}
// cats on roofs and sills: the head follows the traveller
function stepCats(s, L_, g, dt) {
  const P = s.p.pos;
  for (const i of g.slots) {
    if (catComes(s, L_, g, i, dt)) continue; // [touch]
    const d = Math.hypot(P.x - L_.x[i], P.y - L_.y[i], P.z - L_.z[i]);
    if (d < 42) { headTrack(L_, i, P, 3, dt, 1.5); const hp = Math.atan2(P.y - L_.y[i] - 0.3, Math.hypot(P.x - L_.x[i], P.z - L_.z[i])); L_.hpitch[i] += (clamp(hp, -0.6, 0.7) - L_.hpitch[i]) * Math.min(1, dt * 3); L_.mood[i] = 1; }
    else { L_.hyaw[i] *= 1 - Math.min(1, dt); L_.hpitch[i] *= 1 - Math.min(1, dt); L_.mood[i] = 0; }
    L_.ph[i] += dt * (L_.mood[i] ? 2.2 : 0.8); // tail
    L_.tail[i] = d < 12 ? 1 : 0;
  }
}
// deer, foxes, hares, squirrels: graze / sit / hop; heads up; bound away together; never off the island
const BEAST = {
  [KIND.deer]: { alert: 48, flee: 22, skim: 38, walk: 0.9, run: 9.5, calm: 9, back: 0 },
  [KIND.fox]: { alert: 38, flee: 16, skim: 26, walk: 1.2, run: 4.2, calm: 12, back: 1 },
  [KIND.hare]: { alert: 30, flee: 13, skim: 24, walk: 0.8, run: 8, calm: 6, back: 0 },
  [KIND.squirrel]: { alert: 22, flee: 11, skim: 18, walk: 1.2, run: 5, calm: 8, back: 0 },
  [KIND.cat]: { alert: 0, flee: 0, skim: 0, walk: 1, run: 4, calm: 0, back: 0 }, // [touch] only its gait
};
function stepBeasts(s, L_, g, dt, spd) {
  const P = s.p.pos, B = BEAST[g.kind]; if (!B) return;
  const dxg = g.x - P.x, dzg = g.z - P.z, dh = Math.hypot(dxg, dzg), above = P.y - g.y;
  // the group's mood: alert → flee (a skim at speed counts from further) → calm again
  const quiet = friendly(s, above), come = quiet && TR > (g.come ? 0.35 : 0.55) && spd < 3.6 && dh < (g.come || g.mood === 3 ? COME * 1.8 : COME) && !!g.isl && (g.mood < 2 || g.mood === 3 && g.t > 1.5) && (g.come || !taken(L_, g, dh, P)); // [touch]
  if (come || (quiet && TR > 0.55 && dh < COME)) g.last = s.clock; const calm = quiet || s.clock - g.last < 6; // [touch] those who sat with her, or near her, watch her go
  if (come && !g.come) { g.come = true; g.mood = 1; { const R = s.touch.rest, a = angD(Math.atan2(g.x - P.x, g.z - P.z), s.p.yaw); g.ca = s.p.yaw + Math.max(-1.05, Math.min(1.05, a)); g.cs = R.on ? -R.side : a >= 0 ? 1 : -1; } /* before her and at her open side: not between her and the eye */ for (const i of g.slots) L_.t[i] = 0; } else if (!come && g.come) { g.come = false; for (const i of g.slots) { L_.tx[i] = L_.x[i]; L_.tz[i] = L_.z[i]; L_.t[i] = 1.5; } }
  if (g.mood < 2 && !calm && above < 30 && (dh < B.flee || (spd > 24 && dh < B.skim && above < 14))) {
    flush(s, L_, g, g.kind); g.t = 0; fleeDir(g, P);
    if (g.kind === KIND.fox) { g.fx = g.x + g.dx * 11; g.fz = g.z + g.dz * 11; }
  } else if (g.mood === 0 && dh < B.alert && above < 40) g.mood = 1;
  else if (g.mood === 1 && dh > B.alert + 10) g.mood = 0;
  if (g.mood === 2) {
    g.t += dt;
    if (g.t > (g.kind === KIND.fox ? 2.8 : 3.5) && (dh > B.flee * 1.4 || TR > 0.6)) { g.mood = 3; g.t = 0; } // [touch] or she has sat down: they stop and look back
  } else if (g.mood === 3) { g.t += dt; if (g.t > B.calm) { g.mood = dh < B.alert ? 1 : 0; } }
  // a herd that fled settles where it stopped, but never drifts more than 50 m from its own cell
  for (let j = 0; j < g.slots.length; j++) {
    const i = g.slots[j], sd = L_.seed[i];
    let v = 0;
    if (g.mood === 2) {
      if (g.kind === KIND.squirrel) { climb(L_, i, g, dt, true); continue; }
      v = B.run * (0.9 + 0.2 * sd);
      // all wheel the same way; each keeps its place in the herd
      const zig = g.kind === KIND.hare ? Math.sin(g.t * 5 + sd * 6) * 0.8 : 0;
      const c = Math.cos(zig), sn = Math.sin(zig), dx = g.dx * c + g.dz * sn, dz = -g.dx * sn + g.dz * c;
      if (g.kind === KIND.fox) { L_.tx[i] = g.fx - g.dx * j * 1.7 + g.dz * (j & 1 ? 0.8 : 0); L_.tz[i] = g.fz - g.dz * j * 1.7 - g.dx * (j & 1 ? 0.8 : 0); }
      else { L_.tx[i] = L_.x[i] + dx * 8; L_.tz[i] = L_.z[i] + dz * 8; }
    } else if (g.kind === KIND.squirrel && L_.aux[i] > 0) { climb(L_, i, g, dt, false); continue; }
    else if (come) v = comeTo(s, L_, g, i, j, dt); // [touch]
    else {
      L_.t[i] -= dt;
      if (L_.t[i] <= 0) {
        const r = h2(i * 11 + ((s.clock * 1.3) | 0), j, 41), a = h2(i, (s.clock * 3.1) | 0, 42) * TAU;
        L_.t[i] = g.kind === KIND.squirrel ? 0.6 + r * 2 : 3 + r * 7;
        const home = g.mood === 3 ? 0.4 : 1, rr = g.r * Math.sqrt(r);
        const hx = g.x * home + L_.x[i] * (1 - home), hz = g.z * home + L_.z[i] * (1 - home);
        if (r > (g.kind === KIND.fox ? 0.75 : 0.35)) { L_.tx[i] = hx + Math.sin(a) * rr; L_.tz[i] = hz + Math.cos(a) * rr; }
        else { L_.tx[i] = L_.x[i]; L_.tz[i] = L_.z[i]; }
        if (g.kind === KIND.fox && g.mood === 0 && r < 0.75) { const f = g.data.face + Math.PI * 0.5, sd = j === 0 ? 0 : j & 1 ? 1.5 : -1.35; L_.tx[i] = g.data.x + Math.cos(f) * sd; L_.tz[i] = g.data.z - Math.sin(f) * sd; }
      }
      v = g.kind === KIND.squirrel ? 2.4 : B.walk;
    }
    const moved = walk(L_, i, g, dt, v);
    // the look: the herd raises its heads to her; a fox that ran stops and looks back
    const watching = g.mood === 1 || (g.mood === 3 && g.t < 4) || (g.kind === KIND.fox && g.mood !== 0);
    if (watching && !moved) headTrack(L_, i, P, 4, dt, g.kind === KIND.fox ? 2.2 : 1.6);
    else if (watching) headTrack(L_, i, P, 2, dt, 0.6);
    else L_.hyaw[i] += (Math.sin(s.clock * 0.3 + sd * 9) * 0.4 - L_.hyaw[i]) * Math.min(1, dt);
    const graze = g.mood === 0 && !moved && (g.kind === KIND.deer || g.kind === KIND.hare) && Math.sin(s.clock * 0.4 + sd * 20) > -0.2;
    const by = come && !moved && Math.hypot(P.x - L_.x[i], P.z - L_.z[i]) < 6; let bow = false; // [touch] by her: the deer lower their heads, the fox looks where she looks
    if (by) { if (g.kind !== KIND.fox || L_.pose[i] > 0.6) friendIf(s, L_, i, NEAR[g.kind] + 1.3); /* the fox is told when it has sat down */ bow = (g.kind === KIND.deer || g.kind === KIND.hare) && Math.sin(s.clock * 0.55 + sd * 20) > -0.25; if (g.kind === KIND.fox) { faceTo(L_, i, Math.sin(s.p.yaw), Math.cos(s.p.yaw), 2, dt); if (Math.sin(s.clock * 0.35 + sd * 9) > 0) L_.hyaw[i] += (0 - L_.hyaw[i]) * Math.min(1, dt * 7); } else faceTo(L_, i, P.x - L_.x[i], P.z - L_.z[i], g.kind === KIND.hare ? 3 : 1.5, dt); }
    L_.hpitch[i] += ((graze || bow ? -0.95 : watching ? 0.15 : 0) - L_.hpitch[i]) * Math.min(1, dt * 3);
    L_.tail[i] += ((g.mood === 2 || g.mood === 1 && g.kind === KIND.deer && !come ? 1 : 0) - L_.tail[i]) * Math.min(1, dt * 5);
    // sit when calm and still (fox, hare); stand to move
    const sit = (g.kind === KIND.fox || g.kind === KIND.hare) && !moved && g.mood !== 2 ? 1 : 0;
    L_.pose[i] += (sit - L_.pose[i]) * Math.min(1, dt * (sit ? 1.5 : 6));
  }
  if (g.mood === 0) { g.x += (g.data.x - g.x) * Math.min(1, dt * 0.01); g.z += (g.data.z - g.z) * Math.min(1, dt * 0.01); }
  if (g.come) { let mx = 0, mz = 0; for (const i of g.slots) { mx += L_.x[i]; mz += L_.z[i]; } mx /= g.slots.length || 1; mz /= g.slots.length || 1; const u = Math.min(1, dt * 0.8); g.x += (mx - g.x) * u; g.z += (mz - g.z) * u; } // [touch] the herd is where they are
  if (g.mood === 3 && g.kind !== KIND.fox) {
    // the herd's new centre is where it stopped, held within 50 m of home
    let mx = 0, mz = 0; for (const i of g.slots) { mx += L_.x[i]; mz += L_.z[i]; } mx /= g.slots.length || 1; mz /= g.slots.length || 1;
    const ox = mx - g.data.x, oz = mz - g.data.z, ol = Math.hypot(ox, oz);
    const k = ol > 50 ? 50 / ol : 1; g.x = g.data.x + ox * k; g.z = g.data.z + oz * k;
  }
}
function fleeDir(g, P) {
  let ax = g.x - P.x, az = g.z - P.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
  // the first of seven headings round "away" that stays on the island 22 m out
  const ROT = [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6];
  for (const r of ROT) {
    const c = Math.cos(r), sn = Math.sin(r), dx = ax * c + az * sn, dz = -ax * sn + az * c;
    let ok = true;
    for (let d = 6; d <= 22 && ok; d += 8) if (!g.isl || !onIsland(g.isl, g.x + dx * d, g.z + dz * d, SF) || SF.m < PAD + 3 || wades(g, g.x + dx * d, g.z + dz * d)) ok = false;
    if (ok) { g.dx = dx; g.dz = dz; return; }
  }
  g.dx = ax; g.dz = az; // nowhere good: run as far as the rim allows (walk() stops them at it)
}
/** Move a ground creature toward (tx, tz) at v, on its island; false when standing still. Feet on the ground. */
/** [cast] 8r Does a body of radius r at (x, y, z) touch something that stands there? Built solids by W.inside; trunks and stones by a list per 8 m square
    of the island, looked up once. */
const STANDS = /cedar|pine|maple|sakura|birch|ginkgo|willow|tree|rock|stump|log|plum|peach|cassia|camphor|fir|osmanthus/, OBS = new WeakMap();
let BUILT = null; // the regions that have built solids
const BODY = { torii: 0.5, lantern: 0.4, stele: 0.65, shrine: 1.65, hut: 2.2, pagoda: 2.5, post: 0.16, boat: 1.3, mtoro: 0.45, mmortar: 0.6, mlamp: 0.3, saltrock: 0.8, icecrystal: 0.7, westtea: 1.1 }; // things of the maker that have no solid of their own: half their width (a gate: the foot of a post, 1.8 m to either side)
/** [cast] 8r Would its feet be under a sheet of water at (x, z)? (a flooded paddy is a hand deep: that does not count) */
function wades(g, x, z) { WB.world.cover(g.isl, x, z, C); return C.water > 0.3 && C.waterY - C.top > 0.14; }
function hits(g, x, y, z, r) {
  const W = WB.world; if (!BUILT) BUILT = new Set((W.solids || []).map((q) => q.region)); if (BUILT.has(g.isl.region) && W.inside(x, y + 0.5 + r, z, r)) return true; // (clear of the ground itself)
  let M = OBS.get(g.isl); if (!M) OBS.set(g.isl, M = new Map());
  const cx = Math.floor(x / 8), cz = Math.floor(z / 8), k = (cx + 8192) * 16384 + cz + 8192; let o = M.get(k);
  if (!o) { M.set(k, o = []); for (const f of W.flora(g.isl, cx * 8 - 1.5, cz * 8 - 1.5, cx * 8 + 9.5, cz * 8 + 9.5)) if (STANDS.test(f.kind)) o.push(f.x, f.z, /rock/.test(f.kind) ? 0.5 * f.s : 0.28 * f.s);
    for (const p of W.props(g.isl)) { const b = BODY[p.kind], k = p.s || 1, w = 5 + (b + (p.kind === 'torii' ? 1.8 : 0)) * k; if (!b || Math.abs(p.x - cx * 8 - 4) > w || Math.abs(p.z - cz * 8 - 4) > w) continue; if (p.kind !== 'torii') o.push(p.x, p.z, b * k); else for (const e of [1.8 * k, -1.8 * k]) o.push(p.x + Math.cos(p.rot || 0) * e, p.z - Math.sin(p.rot || 0) * e, b * k); } }
  for (let q = 0; q < o.length; q += 3) { const dx = x - o[q], dz = z - o[q + 1], R = o[q + 2] + r; if (dx * dx + dz * dz < R * R) return true; }
  return false;
}
function walk(L_, i, g, dt, v) {
  const dx = L_.tx[i] - L_.x[i], dz = L_.tz[i] - L_.z[i], d = Math.hypot(dx, dz);
  if (d < 0.15 || v <= 0) { L_.amp[i] += (0 - L_.amp[i]) * Math.min(1, dt * 6); L_.vx[i] = L_.vz[i] = 0; return false; }
  const want = Math.atan2(dx, dz), da = angD(want, L_.yaw[i]);
  L_.yaw[i] += da * Math.min(1, dt * (v > 3 ? 7 : 3));
  const fw = Math.min(d / dt, v) * Math.max(0.15, Math.cos(da));
  let nx = L_.x[i] + Math.sin(L_.yaw[i]) * fw * dt, nz = L_.z[i] + Math.cos(L_.yaw[i]) * fw * dt;
  const wide = g.kind === KIND.deer ? 0.45 : 0.28; // [cast] 8r round posts, trunks, stones and water, never through them
  if (g.isl && (hits(g, nx, L_.y[i], nz, wide) && !hits(g, L_.x[i], L_.y[i], L_.z[i], wide * 0.5) || wades(g, nx, nz) && !wades(g, L_.x[i], L_.z[i]))) {
    let ok = false; const sd = L_.seed[i] < 0.5 ? 1 : -1;
    for (let q = 0; q < 6 && !ok; q++) { const y2 = L_.yaw[i] + sd * (q & 1 ? -1 : 1) * (0.6 + 0.5 * (q >> 1)); nx = L_.x[i] + Math.sin(y2) * fw * dt; nz = L_.z[i] + Math.cos(y2) * fw * dt; if (!hits(g, nx, L_.y[i], nz, wide) && !wades(g, nx, nz)) { ok = true; L_.yaw[i] += angD(y2, L_.yaw[i]) * Math.min(1, dt * 9); } }
    if (!ok) { L_.tx[i] = L_.x[i]; L_.tz[i] = L_.z[i]; L_.t[i] = 0.3; L_.amp[i] *= 0.5; L_.vx[i] = L_.vz[i] = 0; return false; }
  }
  if (!g.isl || !onIsland(g.isl, nx, nz, SF) || Math.abs(SF.top - L_.y[i]) > 0.6 + fw * dt * 1.2) {
    // the rim, a wall or a cliff: stop here and pick again
    L_.tx[i] = L_.x[i]; L_.tz[i] = L_.z[i]; L_.t[i] = 0.3; L_.amp[i] *= 0.5; L_.vx[i] = L_.vz[i] = 0; return false;
  }
  L_.vx[i] = (nx - L_.x[i]) / dt; L_.vz[i] = (nz - L_.z[i]) / dt;
  L_.x[i] = nx; L_.z[i] = nz; L_.y[i] = SF.top;
  // gait: a walk is amp 0.5 (legs ± 18°), a full run 1 (the renderer turns amp > 0.55 into a bound); phase by stride, so that a hoof stays where it is put [cast] 8r
  const B = BEAST[g.kind], rn = clamp((fw - B.walk * 1.3) / Math.max(0.5, B.run * 0.7 - B.walk * 1.3), 0, 1), stride = g.kind === KIND.deer ? 0.62 + 1.4 * rn : g.kind === KIND.fox ? 0.32 + 0.8 * rn : 0.6;
  L_.ph[i] += fw * dt / stride * Math.PI; L_.amp[i] += (0.5 * Math.min(1, fw / (B.walk * 0.5)) + 0.5 * rn - L_.amp[i]) * Math.min(1, dt * 6);
  L_.pitch[i] += (clamp(-Math.atan2(SF.tx * Math.sin(L_.yaw[i]) + SF.tz * Math.cos(L_.yaw[i]), 1), -0.4, 0.4) - L_.pitch[i]) * Math.min(1, dt * 5);
  return true;
}
/** Squirrels up the nearest trunk (aux = height climbed), and down again when calm. */
function climb(L_, i, g, dt, up) {
  const T = g.data.trunks; let best = T[0], bd = 1e9;
  for (const t of T) { const d = Math.hypot(t.x - L_.x[i], t.z - L_.z[i]); if (d < bd) { bd = d; best = t; } }
  if (bd > 0.45 && L_.aux[i] <= 0) { L_.tx[i] = best.x + (L_.x[i] - best.x) / (bd || 1) * 0.35; L_.tz[i] = best.z + (L_.z[i] - best.z) / (bd || 1) * 0.35; walk(L_, i, g, dt, 5.5); L_.pose[i] = 0; return; }
  const top = 3 + 4 * L_.seed[i];
  L_.aux[i] = clamp(L_.aux[i] + (up ? 2.5 : -1.2) * dt, 0, top);
  L_.y[i] = best.y + L_.aux[i]; L_.pose[i] = L_.aux[i] > 0.2 ? 2 : 0; // 2 = on the trunk, head up
  L_.yaw[i] = Math.atan2(best.x - L_.x[i], best.z - L_.z[i]);
  L_.ph[i] += dt * (L_.aux[i] > 0 && L_.aux[i] < top ? 12 : 0); L_.amp[i] = L_.aux[i] > 0 && L_.aux[i] < top ? 0.8 : 0;
}

// ------------------------------------------------------------------ the 鲲 gives wind to whoever skims along its back
function kunRide(s, L_, dt) {
  const k = L_.kun, p = s.p, P = p.pos;
  k.ride = false;
  if (k.out < 0.12 || dt <= 0) return;
  // back line: from 0.4 L ahead of the centre to 0.45 L behind, at the top of the body
  const fx = Math.sin(k.yaw) * Math.cos(k.pitch), fy = Math.sin(k.pitch), fz = Math.cos(k.yaw) * Math.cos(k.pitch);
  const top = L.kunR * 0.9;
  const rx = P.x - k.x, ry = P.y - (k.y + top), rz = P.z - k.z;
  const t = clamp(rx * fx + ry * fy + rz * fz, -0.45 * L.kunLen, 0.4 * L.kunLen);
  const cx = rx - fx * t, cy = ry - fy * t, cz = rz - fz * t, d = Math.hypot(cx, cy, cz);
  if (d < L.kunRide && cy > -3 && p.speed >= 16 && !p.lane) {
    k.ride = true;
    p.wind = Math.min(1, p.wind + dt * L.kunWind);
    if (!L_.riding) emit(s, 'kun.ride');
  }
  L_.riding = k.ride;
}

// ------------------------------------------------------------------ dev hooks (dev pages, tour stops; never used by the game)
const DEBUG = { kun: null };
/** Put a crane flock (0 | 1) at its nearest crossing of the line of sight from (x,y,z) to the moon, now. */
function cranesToMoon(s, fi = 0, x, y, z) {
  const L_ = s.life; if (!L_) return;
  const mv = [0.12204, 0.42713, 0.89617], n = Math.hypot(mv[0], mv[1], mv[2]);
  if (x === null || x === undefined) {
    // no eye given: pick the flock's place (clock + k·7 s) and return the eye D = y (default 200) m down the moon line
    // from its centre, in open air with a clear view → [ex, ey, ez, yaw, pitch] for __wb.tp
    const D = y || 200, g = L_.groups.find((q) => !q.dead && q.kind === KIND.crane && q.fi === fi);
    if (!g) return null;
    for (let k = 0; k < 400; k++) {
      L_.craneOff = k * 7; stepCranes(s, L_, g, 0);
      let cx = 0, cy = 0, cz = 0; for (const i of g.slots) { cx += L_.x[i]; cy += L_.y[i]; cz += L_.z[i]; }
      const m = g.slots.length; cx /= m; cy /= m; cz /= m;
      const ex = cx - mv[0] * D, ey = cy - mv[1] * D, ez = cz - mv[2] * D;
      if (WB.world.inside(ex, ey, ez, 6) || WB.world.blocked({ x: ex, y: ey, z: ez }, { x: cx, y: cy, z: cz }, 1)) continue;
      return [ex, ey - 1.2, ez, Math.atan2(mv[0], mv[2]), 0.42];
    }
    return null;
  }
  const f = FLOCKS[fi], t0 = s.clock;
  let best = 0, bd = 1e9;
  for (let k = 0; k < 2000; k++) {
    const dt = k * 0.5; flockLead(fi, t0 + dt, FLO);
    const tt = (FLO.y - y) / (mv[1] / n); if (tt <= 0) continue;
    const ex = x + mv[0] / n * tt, ez = z + mv[2] / n * tt, d = Math.hypot(ex - FLO.x, ez - FLO.z);
    if (d < bd) { bd = d; best = dt; }
  }
  // refine on the flock's own centre (the V trails its lead): ±30 s in 0.1 s steps, the real members
  const g = L_.groups.find((q) => !q.dead && q.kind === KIND.crane && q.fi === fi);
  if (g) {
    let b2 = best, ba = -2;
    for (let k = -300; k <= 300; k++) {
      L_.craneOff = best + k * 0.1; stepCranes(s, L_, g, 0);
      let cx = 0, cy = 0, cz = 0; for (const i of g.slots) { cx += L_.x[i]; cy += L_.y[i]; cz += L_.z[i]; }
      const m = g.slots.length; cx = cx / m - x; cy = cy / m - y; cz = cz / m - z;
      const c = (cx * mv[0] + cy * mv[1] + cz * mv[2]) / (n * Math.hypot(cx, cy, cz));
      if (c > ba) { ba = c; b2 = L_.craneOff; }
    }
    best = b2; L_.craneOff = best; stepCranes(s, L_, g, 0);
  }
  L_.craneOff = best;
  return best;
}
/** Dev gallery: clear the world's animals and stand one of every kind in a row along +x from (x, y, z), facing −z
    (toward a camera south of them). Flyers alternate wings open / folded. Only animation runs (dev/life.html). */
function gallery(s, x, y, z, kinds) {
  s.life = create(); const L_ = s.life; L_.gallery = true;
  const list = kinds || ['crane', 'egret', 'bluebird', 'finch', 'kite', 'paper', 'deer', 'deer', 'fox', 'hare', 'squirrel', 'cat', 'koi', 'frog'];
  const GAP = { crane: 3.6, egret: 2.2, kite: 5, deer: 2.6, fox: 1.9, hare: 1.3, squirrel: 1.0, cat: 1.4, koi: 1.3, frog: 0.9 };
  let cx = x;
  list.forEach((name, j) => {
    const kind = KIND[name]; cx += (GAP[name] || 0.8) / 2;
    const g = newGroup(L_, 'gal:' + j, kind); g.x = cx; g.y = y; g.z = z; g.r = 0; g.data = { x: cx, y, z, gallery: true };
    const i = alloc(L_, kind, g); g.slots.push(i);
    L_.x[i] = cx; L_.y[i] = y + (name === 'koi' ? 0.2 : 0); L_.z[i] = z; L_.yaw[i] = Math.PI + 0.6; L_.size[i] = 1; L_.vari[i] = (j * 0.37) % 1; L_.seed[i] = (j * 0.61) % 1;
    L_.pose[i] = FLYER[kind] && j % 2 === 0 ? 0 : 1; L_.amp[i] = FLYER[kind] && L_.pose[i] === 0 ? 1 : 0;
    if (name === 'deer' && j % 2 === 0) L_.aux[i] = 1;
    if (name === 'kun') L_.size[i] = 1;
    cx += (GAP[name] || 0.8) / 2;
  });
  return L_;
}
function galleryStep(s, L_, dt) {
  for (let i = 0; i < L_.n; i++) {
    const k = L_.kind[i]; if (!k) continue;
    L_.ph[i] += dt * (k === KIND.crane || k === KIND.egret ? 10 : k === KIND.kite ? 6 : k === KIND.paper ? 4 : FLYER[k] ? 20 : 3);
    if (!FLYER[k]) { L_.amp[i] = L_.vari[i] > 0.5 ? 0.6 : 0; L_.hyaw[i] = Math.sin(s.clock * 0.6 + i) * 0.6; L_.tail[i] = Math.max(0, Math.sin(s.clock * 0.4 + i)); }
  }
}
/** Dev/tour: a place to stand d m from the nearest group of `name` (centre), facing it, out of rock and with the fewest
    trunks and bushes on the line → [x, y, z, yaw, pitch] for __wb.tp (null if none is near). */
const TALL = /tree|pine|maple|cedar|ginkgo|birch|willow|cherry|bamboo|wisteria|plum|bush|azalea|camellia|reed|pampas/;
function aim(s, name, d = 14, h = 1.6) {
  const L_ = s.life, k = KIND[name], p = s.p.pos; if (!L_ || !k) return null;
  let g = null, bd = 1e9;
  for (const q of L_.groups) {
    if (q.dead || q.kind !== k || !q.slots.length) continue;
    const i = q.slots[0], e = Math.hypot(L_.x[i] - p.x, L_.z[i] - p.z); if (e < bd) { bd = e; g = q; }
  }
  if (!g) return null;
  let cx = 0, cy = 0, cz = 0; for (const i of g.slots) { cx += L_.x[i]; cy += L_.y[i]; cz += L_.z[i]; }
  const m = g.slots.length; cx /= m; cy /= m; cz /= m;
  const W = WB.world; let best = null, bs = 1e9;
  for (let j = 0; j < 16; j++) {
    const a = j * Math.PI / 8, ex = cx + Math.sin(a) * d, ez = cz + Math.cos(a) * d;
    const sf = W.surface(ex, ez, cy + 12), ey = Math.max(sf ? sf.y : -1e9, cy) + h;
    if (W.inside(ex, ey, ez, 0.8) || W.blocked({ x: ex, y: ey, z: ez }, { x: cx, y: cy + 0.4, z: cz }, 0)) continue;
    let sc = Math.abs(ey - cy - h) * 0.3; // prefer level ground
    const isl = sf ? sf.island : null;
    if (isl) for (const f of W.flora(isl, Math.min(ex, cx) - 3, Math.min(ez, cz) - 3, Math.max(ex, cx) + 3, Math.max(ez, cz) + 3)) {
      if (!TALL.test(f.kind)) continue;
      const dx = cx - ex, dz = cz - ez, u = ((f.x - ex) * dx + (f.z - ez) * dz) / (d * d); if (u < -0.6 || u > 0.92) continue; // the chase camera is ~6 m behind
      if (Math.hypot(ex + dx * u - f.x, ez + dz * u - f.z) < 1.4 * f.s) sc += 1;
    }
    if (sc < bs) { bs = sc; best = [ex, ey, ez, Math.atan2(cx - ex, cz - ez) + 0.32, Math.atan2(cy - ey, d) * 0.75]; } // + 0.32: beside her, not behind her
  }
  return best;
}
/** 7b: the centre [x, y, z] of the nearest group of kind `name` (what a stop's camera looks at), or null. */
function target(s, name) {
  const L_ = s.life, k = KIND[name], p = s.p.pos; if (!L_ || !k) return null;
  let g = null, bd = 1e9;
  for (const q of L_.groups) { if (q.dead || q.kind !== k || !q.slots.length) continue; const i = q.slots[0], e = Math.hypot(L_.x[i] - p.x, L_.z[i] - p.z); if (e < bd) { bd = e; g = q; } }
  if (!g) return null;
  let cx = 0, cy = 0, cz = 0; for (const i of g.slots) { cx += L_.x[i]; cy += L_.y[i]; cz += L_.z[i]; }
  const m = g.slots.length; return [cx / m, cy / m, cz / m];
}
/** Dev/tour: the second flock on its visit, u of the way (0.5 = before her). */
function cranesNear(s, u) { const L_ = s.life; ensureFlocks(L_, s); const g = L_.flocks[1]; visit(s, g, u === undefined ? 0.5 : u); visitStep(s, L_, g, 0); return target(s, 'crane'); }
const debug = { aim, target, cranesNear, get kun() { return DEBUG.kun; }, set kun(v) { DEBUG.kun = v; }, cranesToMoon, kunAt, flockLead, rebuildSites, sites, cellGroups: (cx, cz) => cellGroups(null, cx, cz), gallery };

WB.life = { KIND, NAMES, FLYER, L, ROOF, roofs, create, step, kunAt, debug };
})(typeof globalThis !== 'undefined' ? globalThis : this);
