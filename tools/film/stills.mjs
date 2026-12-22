// The still pictures: those of the two READMEs, and the cover (cover.mjs writes the words on it). When the look of the game changes, these are old too.
// node tools/film/film.mjs tools/film/stills.mjs --only zh-flight,en-flight --still 0.6 --w 1440 --h 810 --scale 1 --fps 30 --out .tmp/film/stills
import { lib } from './shots.mjs'; export { lib };
const both = (s) => ['zh', 'en'].map((g) => ({ ...s, id: g + '-' + s.id, lang: g }));
// The cover: she comes towards us, the whole folded sun behind her; the left third stays free for the title.
const S = (id, o) => { const v = o.v || 22, off = o.off || 0, A = JSON.stringify(o.at); return { id, dur: 1.2, pre: 2.5, open: `const d=WB.sky.sun(${o.time});P.put(${o.at.join(',')},Math.atan2(d.x,d.z)+Math.PI+${off},0); __wb.time(${o.time});`,
  set: `const d=WB.sky.sun(${o.time}),l=Math.hypot(d.x,d.y,d.z),s=[d.x/l,d.y/l,d.z/l],z=Math.atan2(d.x,d.z),a=z+Math.PI+${off},A=${A},R=[Math.cos(z),-Math.sin(z)];window.way=P.path([0,1,2,3,4,5].map((i)=>[A[0]+Math.sin(a)*40*i,A[1]+${o.wave || 2}*Math.sin(i*1.1),A[2]+Math.cos(a)*40*i]));
    P.F.cam=(cam)=>{const p=P.pl().pos,D=${o.d};P.F.look(cam,p.x-s[0]*D+R[0]*${o.side},p.y-s[1]*D+${o.up},p.z-s[2]*D+R[1]*${o.side},p.x+R[0]*${o.lx},p.y+${o.ly},p.z+R[1]*${o.lx},${o.fov},0)};`,
  each: `(t)=>{P.fly(way,${v * 2.5}+${v}*t,${v});P.rush(${o.rush || 0.3})}` }; };
export const shots = [
  ...both({ id: 'title', title: true, dom: true, fresh: true, dur: 2.6, pre: 3 }),
  ...both({ id: 'flight', dom: true, fresh: true, dur: 2, pre: 1.6, open: `P.put(40,16,-60,0.9,0); __wb.time(0.40); __wb.hud(true);`,
    set: `const b=P.W.get('bell','pond').pos;window.way=P.path([[b.x-74,b.y-6,b.z-50],[b.x-40,b.y-8,b.z-26],[b.x-14,b.y-3,b.z-9],[b.x+1.6,b.y-0.6,b.z+1.6],[b.x+20,b.y+3,b.z+16],[b.x+60,b.y+12,b.z+44]]);`, each: `(t)=>{P.fly(way,30+40*(t+0.6),40);P.rush(0.9)}` }),
  ...both({ id: 'duel', dom: true, fresh: true, dur: 8, pre: 20, open: `P.put(-980,190,850,0,0); __wb.time(0.44); __wb.hud(true); P.duel('fengbo',{song:null});`,
    each: `(t)=>{const s=P.sim(),b=s.beat,n=b&&b.on?Math.floor(b.t/b.len):0,hit=n!==window.lastBeat;window.lastBeat=n;s.p.inv=Math.max(s.p.inv||0,1);P.F.input={focus:(n&15)<11,shoot:hit,strikeMs:-1,right:Math.sin(P.F.at*1.1)*0.8,forward:0.4,up:0.5*Math.sin(P.F.at*0.7)}}` }),
  ...both({ id: 'touch', dom: true, fresh: true, dur: 2, pre: 24, open: `const s=WB.touch.seats()[0];P.put(s.x,s.y+0.3,s.z,s.yaw||0,0); __wb.time(0.45);`, each: `(t)=>{P.F.input={focus:true}}` }),
  ...both({ id: 'town', dom: true, fresh: true, dur: 3, pre: 1.5, open: `P.put(458,36.5,-1752.3,1.5,0); __wb.time(0.01);`, set: `window.way=P.path([[458.4,36.5,-1752.3],[479,35.2,-1750.1],[499.9,42.1,-1754.4],[522.6,36.7,-1762.3],[535.3,31.1,-1771.8],[552.1,23,-1780.2],[583.2,11.8,-1751.2]]);P.rig((t)=>({ahead:-6.6,right:1.7,up:0.9,la:10,lu:1.0,fov:56,follow:0.12}));`, each: `(t)=>{P.fly(way,8+15*(t+1.5),15)}` }),
  S('cover', { at: [60, 40, 40], time: 0.246, d: 3.7, side: -0.15, up: 0.0, lx: -1.25, ly: 0.3, fov: 44 }),
];
const still = (id, margin, item) => ({ id, at: 0, end: 0, nout: 0, margin, items: [item] }), name = (x, y, size, gap) => ({ kind: 'name', x, y, size, gap, at: 1, sub: 'WIND BELL BARRIER' });
export const caps = [
  still('wide-name', 70, name(120, 330, 200, 228)), still('wide-line', 60, { text: '整个世界，都是纸折的', x: 122, y: 700, size: 52 }),
  still('slim-name', 70, name(560, 120, 176, 202)), still('slim-line-1', 60, { text: '整个世界，', x: 562, y: 460, size: 56 }), still('slim-line-2', 60, { text: '都是纸折的', x: 562, y: 580, size: 56 }),
];
