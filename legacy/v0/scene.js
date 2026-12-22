/* Canvas 2D painter of a real 3D world. No textures, assets or dependencies. */
(()=>{
'use strict';
const {v,add,sub,mul,dot,cross,unit,clamp,TAU,landmark,bells,spells,range}=WindSim;
const canvas=document.querySelector('#view'), ctx=canvas.getContext('2d',{alpha:false});
let w=0,h=0,ratio=1,camera,queue=[],t=0,seed=218,mesh=[];
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function resize(){ratio=Math.min(devicePixelRatio||1,2);w=canvas.clientWidth;h=canvas.clientHeight;canvas.width=Math.max(1,w*ratio);canvas.height=Math.max(1,h*ratio);}
function polygon(a,c){mesh.push({a,c});}
function tone(hex,d){
 const num=parseInt(hex.slice(1),16);
 return 'rgb('+[num>>16,(num>>8)&255,num&255].map(n=>clamp(Math.round(n*d),0,255)).join(',')+')';
}
function box(x,y,z,wx,wy,wz,c){
 const points=[v(x-wx,y,z-wz),v(x+wx,y,z-wz),v(x+wx,y,z+wz),v(x-wx,y,z+wz)];
 const upper=points.map(a=>add(a,v(0,wy,0)));
 polygon(upper,c);
 for(let i=0;i<4;i++){const j=(i+1)%4;polygon([points[i],points[j],upper[j],upper[i]],tone(c,[.73,.54,.87,.64][i]));}
}
function disk(x,y,z,r,c,n=22,zScale=1){
 polygon(Array.from({length:n},(_,i)=>v(x+r*Math.cos(i*TAU/n),y,z+r*zScale*Math.sin(i*TAU/n))),c);
}
function island(l){
 const {r,p}=l,n=22,points=[];
 for(let i=0;i<n;i++){const a=i*TAU/n,s=r*(.86+rnd()*.19);points.push(v(p.x+s*Math.cos(a),p.y,p.z+s*Math.sin(a)));}
 for(let i=0;i<n;i++){
   const j=(i+1)%n,a=points[i],b=points[j],fade=.80+.22*rnd();
   polygon([p,a,b],tone(l.kind==='pond'?'#41515a':'#424c50',fade));
   const a2=add(p,mul(sub(a,p),.7));a2.y=-6-rnd()*4;
   const b2=add(p,mul(sub(b,p),.7));b2.y=-6-rnd()*4;
   polygon([a,b,b2,a2],tone('#38404c',fade));
 }
}
function gate(x,y,z,size=1){
 const r=2.7*size, h=5.1*size;
 for(const d of [-1,1]){box(x+d*r,y,z,.23*size,h,.26*size,'#a94e57');box(x+d*r,y,z,.36*size,.52*size,.4*size,'#55525d');}
 box(x,y+h-1.1*size,z,r+1.05*size,.27*size,.23*size,'#a34c5a');
 box(x,y+h,z,r+1.38*size,.4*size,.5*size,'#cf6c68');
 box(x,y+h+.4*size,z,r+1.65*size,.19*size,.61*size,'#343045');
}
function trees(l,count,style){
 for(let i=0;i<count;i++){
   const a=rnd()*TAU,r=(.62+.25*rnd())*l.r,x=l.p.x+Math.cos(a)*r,z=l.p.z+Math.sin(a)*r;
   const k=rnd(),h=style==='bamboo'?4+6*k:2.6+3*k,y=l.p.y;
   box(x,y,z,.14,h,.14,style==='bamboo'?'#546e54':'#564755');
   for(let j=0;j<3;j++){
     const a2=rnd()*TAU,d=.75+1.45*rnd(),y2=y+h*(.6+j*.19);
     const u=v(x+Math.cos(a2)*d,y2+.18,z+Math.sin(a2)*d),end=v(x-Math.cos(a2)*.82,y2-.3,z-Math.sin(a2)*.82);
     polygon([u,v(x+.22,y2+.37,z-.4),end,v(x-.4,y2-.12,z+.62)],style==='bamboo'?['#608f7f','#779888','#426961'][j]:['#aa7189','#93637f','#6c566f'][j]);
   }
 }
}
function build(){
 for(const l of landmark){
   island(l);
   if(l.kind==='shrine'){
     gate(0,0,-103,1.3);gate(0,0,-91,.97);trees(l,27,'pink');
     for(let i=0;i<8;i++){const z=-121+4.4*i;box(0,.01,z,2.4,.15,1.75,'#707080');}
   }
   if(l.kind==='bamboo'){trees(l,71,'bamboo');gate(l.p.x,0,l.p.z,1.05);}
   if(l.kind==='pond'){
     disk(l.p.x,.16,l.p.z,20,'#365978',32,.84);
     for(let i=0;i<34;i++){const a=rnd()*TAU,r=rnd()*16;disk(l.p.x+r*Math.cos(a),.22,l.p.z+.83*r*Math.sin(a),.2+rnd()*1.1,i%4===0?'#976a98':'#47758c',6,.35);}
     trees(l,22,'pink');
   }
   if(l.kind==='tower'){
     for(let i=0;i<8;i++){box(l.p.x,l.p.y+1.55*i,l.p.z,5.1-.48*i,1.54,4.7-.41*i,i%2?'#724f61':'#9c6578');}
     gate(l.p.x,13,l.p.z,1.4);trees(l,19,'bamboo');
   }
   if(l.kind==='boss'){
     gate(10,0,89,2.7);disk(10,.14,83,17,'#665264',24);disk(10,.2,83,13.8,'#525569',24); trees(l,25,'pink');
     for(let i=0;i<10;i++){const a=i*TAU/10;box(10+19*Math.cos(a),0,83+19*Math.sin(a),.46,2,.48,'#ba7a70');}
   }
 }
 for(let i=0;i<52;i++){
   const x=(rnd()-.5)*390,z=(rnd()-.5)*390;
   if(Math.abs(x)<105&&Math.abs(z)<140)continue;
   const y=-15-rnd()*40,r=4+rnd()*14;
   polygon([v(x-r,y,z),v(x,y+r*1.6,z+r*.24),v(x+r,y,z)], i%2?'#444767':'#505271');
 }
}
build();
const stars=Array.from({length:135},()=>[rnd(),rnd(),rnd()]);
function setup(s){
 const p=s.p;const sy=Math.sin(p.yaw),cy=Math.cos(p.yaw),sp=Math.sin(p.pitch),cp=Math.cos(p.pitch);
 const dir=v(sy*cp,sp,cy*cp),right=v(cy,0,-sy),up=unit(cross(dir,right));
 camera={dir,right,up,pos:add(sub(p.pos,mul(dir,12.5)),v(0,4.3,0)),f:Math.max(h*.97,w*.51),x:w*.50,y:h*.47};
}
function from(p){const d=sub(p,camera.pos);return v(dot(d,camera.right),dot(d,camera.up),dot(d,camera.dir));}
function pix(p){return {x:camera.x+p.x*camera.f/p.z,y:camera.y-p.y*camera.f/p.z,z:p.z};}
function project(p){const d=from(p);return d.z>.38?pix(d):null;}
function worldPoly(a,c){
 const coords=a.map(from),clip=[];
 for(let i=0;i<coords.length;i++){
   const u=coords[i],q=coords[(i+1)%coords.length];
   if(u.z>=.4)clip.push(u);
   if((u.z>=.4)!==(q.z>=.4))clip.push(add(u,mul(sub(q,u),(.4-u.z)/(q.z-u.z))));
 }
 if(clip.length<3)return;
 const ps=clip.map(pix);
 if(ps.every(p=>p.x<-4)||ps.every(p=>p.x>w+4)||ps.every(p=>p.y<-4)||ps.every(p=>p.y>h+4))return;
 const depth=clip.reduce((a,p)=>a+p.z,0)/clip.length;
 queue.push({depth,doit:()=>{
   ctx.beginPath();ctx.moveTo(ps[0].x,ps[0].y);for(const p of ps.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();
   ctx.fillStyle=c;ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=.68;ctx.stroke();
 }});
}
function screen(p,r,draw,depthBias=0){
 const q=project(p);if(!q)return;
 const s=clamp(r*camera.f/q.z,.75,140);
 if(q.x+s*2<-5||q.x-s*2>w+5||q.y+s*2<-5||q.y-s*2>h+5)return;
 queue.push({depth:q.z+depthBias,doit:()=>draw(q.x,q.y,s,q.z)});
}
function line3(a,b,c,width=1,depthBias=0){
 let u=from(a),p=from(b);
 if(u.z<.4&&p.z<.4)return;
 if(u.z<.4)u=add(u,mul(sub(p,u),(.4-u.z)/(p.z-u.z)));
 if(p.z<.4)p=add(p,mul(sub(u,p),(.4-p.z)/(u.z-p.z)));
 const q=pix(u),r=pix(p);
 queue.push({depth:Math.min(q.z,r.z)+depthBias,doit:()=>{ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(r.x,r.y);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();}});
}
function ring(p,r,color,n=34,width=1){
 for(let i=0;i<n;i++){
 const a=i*TAU/n,b=(i+1)*TAU/n;
 line3(add(p,v(r*Math.cos(a),0,r*Math.sin(a))),add(p,v(r*Math.cos(b),0,r*Math.sin(b))),color,width);
 }
}
function path(points,c){ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(const p of points.slice(1))ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fillStyle=c;ctx.fill();}
function orb(x,y,r,color){
 ctx.fillStyle=color+'38';ctx.beginPath();ctx.arc(x,y,r*1.5,0,TAU);ctx.fill();
 ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 ctx.fillStyle='#fff9e6';ctx.beginPath();ctx.arc(x-r*.11,y-r*.13,r*.42,0,TAU);ctx.fill();
}
function witch(q,boss,focus,inv){
 screen(q,boss?1.7:1.04,(x,y,r)=>{
   ctx.save();ctx.translate(x,y);
   if(!boss && inv>0 && Math.floor(t*22)%2===0)ctx.globalAlpha=.46;
   if(boss){
      ctx.strokeStyle='#ed95d37c';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.ellipse(0,0,1.5*r,1.68*r,t*.38,0,TAU);ctx.stroke();
      for(let i=0;i<7;i++){const a=i*TAU/7+t*.74;const dx=Math.cos(a)*1.58*r,dy=Math.sin(a)*1.59*r;orb(dx,dy,Math.max(1,r*.115),'#ff84be');}
   }
   const red=boss?'#764786':'#b63751',accent=boss?'#c088be':'#e66675';
   path([[-r*.37,-r*.94],[-r*.59,-r*.20],[-r*.49,r*.38],[r*.67,r*.5],[r*.64,-r*.67]],'#29243a');
   path([[-r*.30,-r*.63],[r*.37,-r*.63],[r*.44,-r*.19],[0,r*.02],[-r*.37,-r*.13]],boss?'#fcdbcf':'#f6cbbd');
   path([[-r*.15,-r*.12],[r*.28,-r*.12],[r*.62,r*.86],[.1*r,r*1.03],[-r*.59,r*.89]],red);
   path([[-r*.23,.06*r],[-r*.75,.40*r],[-r*.47,.65*r],[-r*.09,.36*r]],accent);
   path([[r*.28,.08*r],[r*.76,.35*r],[r*.59,.64*r],[r*.26,.44*r]],accent);
   path([[-r*.63,r*.66],[r*.56,r*.76],[r*.73,r*.89],[r*.84,r*.83],[r*.69,r*.68],[-r*.60,r*.53]],'#e4b580');
   path([[-r*.77,-r*.67],[-r*.31,-r*.74],[-r*.04,-r*1.15],[r*.16,-r*1.25],[r*.47,-r*.74],[r*.79,-r*.63],[r*.6,-r*.53],[-r*.61,-r*.57]],boss?'#9c609d':'#ed7e79');
   path([[-r*.7,-r*.70],[-r*.33,-r*.59],[-r*.58,-r*.47],[-r*.77,-r*.5]],'#ffd4b9');
   if(focus){ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,Math.max(r*.43,5),0,TAU);ctx.stroke();orb(0,0,2.6,'#ffe5f1');}
   ctx.restore();
 },-1);
}
function sky(s){
 const g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,'#101427');g.addColorStop(.52,'#303450');g.addColorStop(.83,'#585570');g.addColorStop(1,'#272b41');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 for(const [a,b,r] of stars){
   let x=((a*w-s.p.yaw*110)%w+w)%w, y=b*h*.58+s.p.pitch*h*.22;
   ctx.fillStyle='rgba(232,224,255,'+(.18+r*.44)+')';ctx.fillRect(x,y,1+r*1.5,1+r*1.5);
 }
 const mx=w*.76+Math.sin(s.p.yaw*.45)*w*.09,my=h*.24+s.p.pitch*h*.22,mr=Math.min(w,h)*.084;
 const halo=ctx.createRadialGradient(mx,my,2,mx,my,mr*3.1);
 halo.addColorStop(0,'#ecd3d467');halo.addColorStop(1,'#ecd3d400');ctx.fillStyle=halo;ctx.fillRect(mx-mr*3.1,my-mr*3.1,mr*6.2,mr*6.2);
 ctx.fillStyle='#efdacb';ctx.beginPath();ctx.arc(mx,my,mr,0,TAU);ctx.fill();
 ctx.fillStyle='#cfaebf4d';
 for(let i=0;i<8;i++){ctx.beginPath();ctx.ellipse(mx+Math.cos(i*2.7)*mr*.50,my+Math.sin(i*2.7)*mr*.53,mr*.08*(i%3+1),mr*.045*(i%4+1),i,0,TAU);ctx.fill();}
 for(let i=0;i<5;i++){
   const y=h*(.58+i*.105);
   const p=ctx.createLinearGradient(0,y-h*.045,0,y+h*.06);
   p.addColorStop(0,'#c9b8d400');p.addColorStop(.48,i%2?'#b4abd021':'#ccb3ce28');p.addColorStop(1,'#c9b8d400');
   ctx.fillStyle=p;ctx.fillRect(0,y-h*.045,w,h*.105);
 }
}
function label(p,txt,color,small=false){
 screen(p,1,(x,y,r,z)=>{
   const a=clamp((155-z)/85,.24,.92);
   ctx.globalAlpha=a;ctx.font=(small?'11':'13')+'px system-ui';ctx.textAlign='center';
   const pad=7,l=ctx.measureText(txt).width;
   ctx.fillStyle='#15182bc9';ctx.fillRect(x-l/2-pad,y-14,l+2*pad,20);
   ctx.fillStyle=color;ctx.fillText(txt,x,y);ctx.globalAlpha=1;
 },-.5);
}
function draw(s,input={}){
 if(!w||!h)resize();
 t=s.clock;ctx.setTransform(ratio,0,0,ratio,0,0);queue=[];setup(s);sky(s);
 for(const m of mesh)worldPoly(m.a,m.c);
 const fight=s.phase==='fight';
 for(const l of landmark){
   if(range(s.p.pos,l.p)>160)continue;
   if(l.bell){
     const lit=s.visited.has(l.id),color=lit?'#82ffdb':'#e4b4fa';
     const at=add(l.bell,v(0,Math.sin(t*2+l.p.x)*.42,0));
     line3(add(at,v(0,6,0)),add(at,v(0,.5,0)),lit?'#7df6db88':'#c3a9dc77');
     screen(at,1.0,(x,y,r)=>{path([[x,y-r],[x+r*.48,y-r*.31],[x+r*.72,y+r*.48],[x-r*.72,y+r*.48],[x-r*.48,y-r*.31]],color);orb(x,y+r*.64,r*.19,color);});
     ring(add(at,v(0,-.8,0)),2.35,color+'87',16);
     if(!fight||lit)label(add(at,v(0,3.8,0)),l.name+(lit?' · 已响':' · 风铃'),color);
     if(fight&&s.boss.spell===2&&lit){
       for(const y of [5,13,22,32,43,54])ring(v(at.x,y,at.z),6.5,'#79ffdf7b',22,width(y));
       for(let i=0;i<8;i++){const a=i*TAU/8,xx=at.x+6.5*Math.cos(a),zz=at.z+6.5*Math.sin(a);line3(v(xx,2,zz),v(xx,56,zz),'#88ffe23a',1);}
     }
   } else{
     const isBoss=l.kind==='boss';
     if(!(isBoss&&fight))label(add(l.p,v(0,isBoss?19:13,0)),isBoss?'月门 · 守夜人':l.name,isBoss?'#ffd4c3':'#e7d2f3');
     if(isBoss&&s.phase==='explore')ring(v(l.p.x,4,l.p.z),23,'#ee92ac69',42);
   }
 }
 if(s.phase==='explore'){
   for(let i=0;i<11;i++){
     const z=-91+i*16,x=Math.sin(i*.48)*7;
     screen(v(x,12+Math.sin(i*.36)*2,z),.42,(x,y,r)=>{path([[x,y-r],[x+r*.68,y],[x,y+r],[x-r*.68,y]],'#d6d3ee99');});
   }
   witch(v(10,24,85),true,false,0);
 }
 if(s.boss&&s.phase!=='win'){
   if(s.boss.hit>0)screen(s.boss.pos,2.0,(x,y,r)=>orb(x,y,r,'#ffd9f1'));
   witch(s.boss.pos,true,false,0);
   if(fight){
     const q=project(s.boss.pos);
     if(!q||q.x<42||q.x>w-42||q.y<60||q.y>h-65){
       const d=from(s.boss.pos), a=Math.atan2(-d.y,d.z>0?d.x:(d.x>=0?Math.max(1,d.x):Math.min(-1,d.x)));
       const dx=Math.cos(a),dy=Math.sin(a);
       queue.push({depth:-4,doit:()=>{const x=w/2+dx*w*.44,y=h/2+dy*h*.31;ctx.fillStyle='#ffd2dd';ctx.font='13px system-ui';ctx.textAlign='center';ctx.fillText('◆ 弦月',x,y);}});
     }
   }
 }
 if(s.warning){
   line3(s.warning.p,s.warning.end,'#ff496c67',10);
   line3(s.warning.p,s.warning.end,'#ffb4ba',2.4);
 }
 for(const e of s.enemy)screen(e.p,e.r,(x,y,r)=>orb(x,y,clamp(r,2,22),e.color),-.16);
 for(const e of s.friendly)screen(e.p,.22,(x,y,r)=>orb(x,y,clamp(r,1,7),'#fff3b6'));
 for(const f of s.effects){const alpha=Math.round(150*f.life/f.max).toString(16).padStart(2,'0');ring(f.p,Math.max(.5,f.r*(1-f.life/f.max)),f.color+alpha,30,2);}
 witch(s.p.pos,false,!!input.focus,s.p.inv);
 queue.sort((a,b)=>b.depth-a.depth);for(const job of queue)job.doit();
}
const width=y=>y===22?2:1;
window.WindView={draw,resize,project};
})();
