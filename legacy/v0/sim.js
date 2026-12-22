/* Simulation only. Coordinate convention: +Y up, +Z forward at yaw=0. */
((root)=>{
'use strict';
const TAU=Math.PI*2, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const v=(x=0,y=0,z=0)=>({x,y,z});
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z), sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const mul=(a,n)=>v(a.x*n,a.y*n,a.z*n), dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const len=a=>Math.hypot(a.x,a.y,a.z), unit=a=>mul(a,1/(len(a)||1));
const cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const range=(a,b)=>len(sub(a,b)), mix=(a,b,n)=>add(a,mul(sub(b,a),n));
const landmark=[
 {id:'start',name:'山门',p:v(0,0,-109),r:26,kind:'shrine'},
 {id:'bamboo',name:'青竹渡',p:v(-52,0,-38),r:32,kind:'bamboo',bell:v(-49,11,-38)},
 {id:'pond',name:'月影池',p:v(55,0,-14),r:32,kind:'pond',bell:v(54,16,-14)},
 {id:'tower',name:'高风台',p:v(-39,1,39),r:24,kind:'tower',bell:v(-39,26,39)},
 {id:'boss',name:'月门',p:v(10,0,85),r:34,kind:'boss'},
];
const bells=landmark.filter(a=>a.bell);
const spells=[
 {name:'一符「萤雪回廊」',hint:'侧飞，找旋环之间的缝。',color:'#79e2ff',threshold:.70,order:0},
 {name:'二符「朱雀追月」',hint:'她在读你现在的高度。等红线定住，再升降。',color:'#ff718e',threshold:.36,order:1},
 {name:'终符「月下万灯」',hint:'点亮的风铃会在整片弹幕里留一条青色通道。',color:'#f9ba6a',threshold:0,order:2}
];
const profiles={normal:{rate:1,velocity:1,hp:5},easy:{rate:.75,velocity:.8,hp:7}};
function create(mode='normal'){
 const p={pos:v(0,12,-114),vel:v(),yaw:0,pitch:-.11,hp:profiles[mode].hp,inv:0,charge:1,graze:0,dash:0,dashLeft:0,lastDir:v(0,0,1)};
 return {mode,p,phase:'explore',clock:0,boss:null,enemy:[],friendly:[],effects:[],visited:new Set(),events:[],note:'沿白色路标飞向月门，也可以先去听三处风铃。',noteTime:8,fire:0,spellTimer:0,spellTick:0,warning:null,age:0,cleared:0,way:'',record:null};
}
function emit(s,id){s.events.push(id);}
function tell(s,n,time=4){s.note=n;s.noteTime=time;}
function startBoss(s){
 if(s.phase!=='explore')return;
 s.phase='fight';s.enemy=[];s.friendly=[];s.fire=0;
 s.boss={pos:v(10,24,85),hp:560,max:560,spell:0,hit:0,vel:v()};
 s.age=0;s.spellTimer=1.6;s.spellTick=0;s.warning=null;
 s.p.hp=profiles[s.mode].hp;
 tell(s,'月门守夜人 · 弦月：来都来了，陪我试一张符吧。',4);
 emit(s,'start');
}
const pushFx=(s,p,r,color,life=.5)=>s.effects.push({p:{...p},r,color,life,max:life});
function fire(s,origin,dir,speed,kind='blue'){
 if(s.enemy.length>=1150)return;
 const meta={blue:[.55,'#79e2ff',7.4],pink:[.6,'#ff88c8',6.8],red:[.56,'#ff617f',5.9],gold:[.59,'#ffcb71',7.2]};
 const [r,color,ttl]=meta[kind];
 s.enemy.push({p:{...origin},vel:mul(unit(dir),speed*profiles[s.mode].velocity),r,color,ttl,near:false});
}
function armedBells(s){return bells.filter(a=>s.visited.has(a.id));}
function inLane(s,p){return s.boss?.spell===2 && armedBells(s).some(b=>Math.hypot(p.x-b.bell.x,p.z-b.bell.z)<6.5);}
function patterns(s){
 const b=s.boss,p=s.p,phase=b.spell, rate=profiles[s.mode].rate;
 const aim=unit(sub(p.pos,b.pos));
 const axis=Math.abs(aim.y)>.96?v(1,0,0):v(0,1,0);
 const right=unit(cross(axis,aim)),up=unit(cross(aim,right));
 const n=s.spellTick++;
 if(phase===0){
   const count=20;
   for(let i=0;i<count;i++){
     if((i+n*2)%10<2)continue;
     const a=i*TAU/count+n*.34;
     for(const side of [-1,1]){
       const radial=add(mul(right,Math.cos(a)),mul(up,Math.sin(a)));
       fire(s,b.pos,add(mul(aim,.92),mul(radial,.49+side*.16)),14+side*2,side>0?'blue':'pink');
     }
   }
   s.spellTimer=.86/rate;
 } else if(phase===1){
   if(n%2===0){
     s.warning={p:{...b.pos},end:add(b.pos,mul(aim,130)),aim,right,up,time:.58};
     emit(s,'warn');s.spellTimer=.62;
   } else{
     const w=s.warning;
     if(w)for(let j=-3;j<=3;j++)for(let k=-2;k<=2;k++){
       if(Math.abs(j)+Math.abs(k)>4)continue;
       fire(s,w.p,add(w.aim,add(mul(w.right,j*.066),mul(w.up,k*.082))),24+Math.abs(j),k===0?'gold':'red');
     }
     s.warning=null;
     const roll=n*.47;
     for(let i=0;i<17;i++){
       const a=i*TAU/17+roll; const spread=v(Math.cos(a),Math.sin(a)*.38,Math.sin(a));
       fire(s,b.pos,add(spread,mul(aim,.42)),13,'pink');
     }
     s.spellTimer=.74/rate;emit(s,'burst');
   }
 } else {
   const ring=24, base=n*.38;
   for(let i=0;i<ring;i++){
      const a=i*TAU/ring+base;
      if((i+n)%8===0)continue;
      for(const lift of [-.38,.05,.44])fire(s,b.pos,v(Math.cos(a),lift+Math.sin(2*a)*.12,Math.sin(a)),16,'gold');
   }
   for(let i=-2;i<=2;i++)for(const h of [-.12,.13]){
     fire(s,b.pos,add(aim,add(mul(right,i*.19),mul(up,h))),21,'pink');
   }
   s.spellTimer=.68/rate;emit(s,'burst');
 }
}
function step(s,input={},dt=1/60){
 if(s.phase==='lose')return;
 dt=clamp(dt,0,.05);
 const p=s.p, fighting=s.phase==='fight';
 s.clock+=dt;s.noteTime=Math.max(0,s.noteTime-dt);
 p.inv=Math.max(0,p.inv-dt);p.dash=Math.max(0,p.dash-dt);p.dashLeft=Math.max(0,p.dashLeft-dt);
 let facing=s.boss&&fighting?unit(sub(s.boss.pos,p.pos)):v(0,0,1);
 if(fighting && !input.look && !input.lookUp && !input.manualLook && Math.hypot(facing.x,facing.z)>.15){
   const angle=Math.atan2(facing.x,facing.z);
   p.yaw+=Math.atan2(Math.sin(angle-p.yaw),Math.cos(angle-p.yaw))*Math.min(1,dt*3.0);
 }
 p.yaw+=(input.look||0)*dt*1.95+(input.mouseX||0)*.0042;
 p.pitch=clamp(p.pitch+(input.lookUp||0)*dt*1.28-(input.mouseY||0)*.0032,-.68,.46);
 const front=v(Math.sin(p.yaw),0,Math.cos(p.yaw)),right=v(Math.cos(p.yaw),0,-Math.sin(p.yaw));
 const dir=add(add(mul(front,input.forward||0),mul(right,input.right||0)),v(0,(input.up||0)*.8,0));
 if(len(dir)>.05 && p.dashLeft<=0) p.lastDir=unit(dir);
 if(input.dash && p.dash===0){p.dash=1.1;p.dashLeft=.21;p.inv=Math.max(p.inv,.29);if(len(dir)<.05)p.lastDir=front;pushFx(s,p.pos,3.8,'#a4d5ff',.35);emit(s,'dash');}
 const speed=p.dashLeft>0?51:input.focus?8.2:fighting?17:20;
 const desired=p.dashLeft>0?mul(p.lastDir,speed):mul(dir,speed/Math.max(1,len(dir)));
 p.vel=mix(p.vel,desired,Math.min(1,dt*(p.dashLeft>0?23:input.focus?18:9)));
 p.pos=add(p.pos,mul(p.vel,dt));
 p.pos.x=clamp(p.pos.x,-105,105);p.pos.y=clamp(p.pos.y,3,56);p.pos.z=clamp(p.pos.z,-142,119);
 s.effects=s.effects.filter(e=>(e.life-=dt)>0);
 for(const l of bells){
   if(!s.visited.has(l.id)&&range(p.pos,l.bell)<8.7){
     s.visited.add(l.id);p.charge=Math.min(3,p.charge+1);
     if(!fighting)p.hp=Math.min(profiles[s.mode].hp,p.hp+1);
     tell(s,l.name+'的风铃已响。终符时，这里会留一道安全通道。',4);
     pushFx(s,l.bell,9,'#94ffe9',1);emit(s,'bell');
   }
 }
 s.way=landmark.find(l=>Math.hypot(p.pos.x-l.p.x,p.pos.z-l.p.z)<l.r)?.name||'空山之间';
 if(s.phase==='explore'&&Math.hypot(p.pos.x-10,p.pos.z-85)<23)startBoss(s);
 if(!fighting)return;
 const b=s.boss;
 s.age+=dt;b.hit=Math.max(0,b.hit-dt);s.fire=Math.max(0,s.fire-dt);
 if(input.shoot && s.fire===0){
   // Solve for time-to-intercept at constant velocity. The small in-flight
   // correction below covers the boss changing course mid-shot.
   const q=sub(b.pos,p.pos), a=dot(b.vel,b.vel)-49*49, d=dot(q,b.vel);
   const tau=clamp((-d-Math.sqrt(Math.max(0,d*d-a*dot(q,q))))/a,0,1.8);
   const target=add(b.pos,mul(b.vel,tau));
   for(const n of [-1,1]){
     const o=add(p.pos,mul(right,n*.55));
     s.friendly.push({p:o,vel:mul(unit(sub(target,o)),49),ttl:3,damage:input.focus?5:3.5});
   }
   s.fire=input.focus?.14:.18;emit(s,'shot');
 }
 if(input.bomb && p.charge>0){
   p.charge--;p.inv=Math.max(p.inv,1.3);
   s.enemy=s.enemy.filter(o=>range(o.p,p.pos)>31);
   if(range(b.pos,p.pos)<48)b.hp-=39;
   pushFx(s,p.pos,27,'#c4fff2',.65);emit(s,'bomb');
 }
 const diff=sub(p.pos,b.pos), flat=unit(v(diff.x,0,diff.z));
 const dist=Math.hypot(diff.x,diff.z), orbit=v(-flat.z,0,flat.x);
 const desiredB=add(mul(flat,clamp((dist-29)*.87,-11,15)),mul(orbit,4.2+Math.sin(s.age*.6)*3.2));
 desiredB.y=clamp((p.pos.y+6+Math.sin(s.age*.8)*4-b.pos.y)*1.1,-8,8);
 const oldBossPos=b.pos;
 b.pos=add(b.pos,mul(desiredB,dt));
 b.pos.x=clamp(b.pos.x,-98,98);b.pos.y=clamp(b.pos.y,8,50);b.pos.z=clamp(b.pos.z,-130,113);
 b.vel=mul(sub(b.pos,oldBossPos),1/(dt||1));
 s.friendly=s.friendly.filter(o=>{
   if(range(o.p,b.pos)<13)o.vel=mul(unit(mix(unit(o.vel),unit(sub(b.pos,o.p)),dt*6)),49);
   const old=o.p, d=mul(o.vel,dt), next=add(old,d);
   const closest=add(old,mul(d,clamp(dot(sub(b.pos,old),d)/(dot(d,d)||1),0,1)));
   o.p=next;
   if(range(closest,b.pos)<2.7){b.hp-=o.damage;b.hit=.075;return false;}
   return (o.ttl-=dt)>0;
 });
 if(b.hp<=0){
   b.hp=0;s.phase='win';s.cleared=3;s.enemy=[];s.friendly=[];s.warning=null;
   s.record={seconds:s.age,graze:p.graze,bells:s.visited.size,hp:p.hp};
   tell(s,'弦月：风铃响得很好听。下次见。',8);pushFx(s,b.pos,17,'#ffd3ab',1.6);emit(s,'win');return;
 }
 const next=b.hp/b.max<=spells[1].threshold?2:b.hp/b.max<=spells[0].threshold?1:0;
 if(next!==b.spell){
   b.spell=next;s.cleared=next;s.spellTick=0;s.spellTimer=1.25;s.warning=null;s.enemy=[];
   p.charge=Math.min(3,p.charge+1);
   pushFx(s,b.pos,12,spells[next].color,.8);tell(s,spells[next].hint,4);emit(s,'phase');
 }
 if(s.warning)s.warning.time=Math.max(0,s.warning.time-dt);
 if((s.spellTimer-=dt)<=0)patterns(s);
 s.enemy=s.enemy.filter(e=>{
   const old=e.p,d=mul(e.vel,dt);
   const t=clamp(dot(sub(p.pos,old),d)/(dot(d,d)||1),0,1);
   e.p=add(old,d);
   if(inLane(s,e.p))return false;
   const near=range(add(old,mul(d,t)),p.pos);
   if(near<e.r+(input.focus?.28:.49)&&p.inv===0&&!inLane(s,p.pos)){
     p.hp--;p.inv=1.35;pushFx(s,p.pos,4.5,'#ff839c',.48);emit(s,'hit');
     if(p.hp<=0){s.phase='lose';s.warning=null;emit(s,'lose');}
     return false;
   }
   if(!e.near&&near<e.r+1.9&&near>e.r+.56){e.near=true;p.graze++;if(p.graze%12===0){p.charge=Math.min(3,p.charge+1);emit(s,'graze');}}
   return (e.ttl-=dt)>0;
 });
}
const api={v,add,sub,mul,dot,len,unit,cross,range,mix,clamp,TAU,landmark,bells,spells,profiles,create,step,startBoss,inLane,armedBells};
if(typeof module!=='undefined')module.exports=api;
else root.WindSim=api;
})(globalThis);
