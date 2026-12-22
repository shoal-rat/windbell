/* WB.bullets — the bullet kinds: pure data shared by the sim (weight, radius, lifetime) and the
   renderer (shape, colour). docs/DESIGN.md §5.3: every bullet has a weight.
     w = 0  轻 light — soft, drifting. 乘风 ploughs through it, a 风环 takes it.
     w = 1  重 heavy — solid, outlined. A 铃波 shatters it, terrain stops it; wind does nothing.
   A keeper's file may add kinds with WB.bullets.add(). `shape` must be one of SHAPES (the renderer
   draws by shape index); colour is sRGB hex of the body. r = hit radius in metres (gameplay truth). */
(function (root) {
'use strict';
const WB = root.WB = root.WB || {};
const LIGHT = 0, HEAVY = 1;
// SHAPES: light half, then heavy half. The renderer draws by DRAW id (src/render/fx-bullets.js SH, 0..14); a shape it does
// not draw yet borrows its nearest drawn one ([hooks] round 6b: sand foxfire · hail cone ink shuttle — the fx round draws them).
const SHAPES = ['firefly', 'snow', 'petal', 'leaf', 'paper', 'shard', 'silk', 'feather', 'sand', 'foxfire',
  'lantern', 'stone', 'ice', 'bead', 'arrow', 'ember', 'sun', 'hail', 'cone', 'ink', 'shuttle'];
const DRAW = { firefly: 0, snow: 1, petal: 2, leaf: 3, paper: 4, shard: 5, silk: 6, feather: 7, lantern: 8, stone: 9, ice: 10, bead: 11, arrow: 12, ember: 13, sun: 14,
  sand: 5, foxfire: 0, hail: 10, cone: 9, ink: 11, shuttle: 12 }; // [hooks] borrowed: sand→shard foxfire→firefly hail→ice cone→stone ink→bead shuttle→arrow
const kinds = {
  // ---- light
  firefly: { w: LIGHT, r: 0.55, ttl: 7.4, color: '#9fe8ff', shape: 'firefly' },
  snow:    { w: LIGHT, r: 0.55, ttl: 7.4, color: '#e9f1ff', shape: 'snow' },
  petal:   { w: LIGHT, r: 0.60, ttl: 6.8, color: '#ff9ccf', shape: 'petal' },
  leaf:    { w: LIGHT, r: 0.60, ttl: 7.0, color: '#ff8a5c', shape: 'leaf' },
  paper:   { w: LIGHT, r: 0.58, ttl: 7.0, color: '#f4efe0', shape: 'paper' },
  shard:   { w: LIGHT, r: 0.42, ttl: 5.5, color: '#b9fff0', shape: 'shard' },   // what a shattered heavy bullet leaves
  // ---- heavy
  lantern: { w: HEAVY, r: 0.62, ttl: 7.2, color: '#ffcb71', shape: 'lantern' },
  ember:   { w: HEAVY, r: 0.56, ttl: 5.9, color: '#ff617f', shape: 'ember' },
  stone:   { w: HEAVY, r: 0.66, ttl: 7.0, color: '#aab0c8', shape: 'stone' },
  ice:     { w: HEAVY, r: 0.58, ttl: 7.0, color: '#8fd6ff', shape: 'ice' },
  bead:    { w: HEAVY, r: 0.50, ttl: 7.0, color: '#d9b8ff', shape: 'bead' },
  arrow:   { w: HEAVY, r: 0.45, ttl: 4.0, color: '#ffe9a8', shape: 'arrow' },
};
// v0 names still used by the ported fight until the duel module replaces it
const alias = { blue: 'firefly', pink: 'petal', red: 'ember', gold: 'lantern' };

function kind(name) { return kinds[name] || kinds[alias[name]] || kinds.firefly; }
function add(name, spec) {
  if (SHAPES.indexOf(spec.shape) < 0) throw new Error('bullet shape not in WB.bullets.SHAPES: ' + spec.shape);
  kinds[name] = Object.assign({ w: LIGHT, r: 0.55, ttl: 7 }, spec);
  return kinds[name];
}
/** Render id of a kind's shape (what fx-bullets draws). */
const shapeIndex = (name) => DRAW[kind(name).shape] || 0;
const isHeavy = (name) => kind(name).w === HEAVY;

WB.bullets = { LIGHT, HEAVY, SHAPES, DRAW, kinds, alias, kind, add, shapeIndex, isHeavy };
})(typeof globalThis !== 'undefined' ? globalThis : this);
