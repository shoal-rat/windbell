(()=>{
'use strict';
const S=WindSim,V=WindView;
const el=id=>document.getElementById(id);
const dom={hud:el('hud'),overlay:el('overlay'),menu:el('menu'),result:el('result'),pause:el('pause'),touch:el('touch'),notice:el('notice'),boss:el('bossbar')};
let sim=S.create(),state='menu',last=performance.now(),lag=0,painted='',shotAt=0,audio=null,sound=false;
let held=new Set(),movePointers=new Map(),edges=new Set(),drag=null,mouseX=0,mouseY=0,manualTo=0;
const map=el('map'),mc=map.getContext('2d');
const view=el('view'),keyCodes=new Set(['KeyW','KeyA','KeyS','KeyD','KeyZ','KeyC','KeyX','KeyE','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Escape','KeyR','Tab']);
function resetInput(){held.clear();movePointers.clear();edges.clear();drag=null;mouseX=0;mouseY=0;manualTo=0;for(const b of document.querySelectorAll('#touch .active'))b.classList.remove('active');}
function key(c){return held.has(c)||Array.from(movePointers.values()).includes(c);}
function readInput(){
 const yes=(...k)=>k.some(key)?1:0;
 const r={forward:yes('KeyW')-yes('KeyS'),right:yes('KeyD')-yes('KeyA'),up:yes('Space')-yes('KeyC'),
 look:yes('ArrowRight')-yes('ArrowLeft'),lookUp:yes('ArrowUp')-yes('ArrowDown'),
 mouseX,mouseY,manualLook:!!drag||performance.now()<manualTo,focus:!!yes('ShiftLeft','ShiftRight'),
 shoot:!!yes('KeyZ'),dash:edges.has('dash'),bomb:edges.has('bomb')};
 edges.clear();mouseX=0;mouseY=0;return r;
}
function beep(f,end,life,gain,type='sine',offset=0){
 if(!audio||!sound)return;
 const time=audio.currentTime+offset,o=audio.createOscillator(),g=audio.createGain();
 o.type=type;o.frequency.setValueAtTime(f,time);o.frequency.exponentialRampToValueAtTime(end,time+life*.84);
 g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(gain,time+.013);g.gain.exponentialRampToValueAtTime(.0001,time+life);
 o.connect(g);g.connect(audio.destination);o.start(time);o.stop(time+life+.02);
}
function notes(id){
 const soundbank={
  bell:[659,784,1047],start:[220,261.6,329.6],phase:[293.6,349.2,440],win:[523,659,784,1047],lose:[311,247,165],graze:[1174,1567]
 };
 if(soundbank[id])soundbank[id].forEach((n,j)=>beep(n,n*.995,.46,.075,'sine',j*.085));
 else if(id==='shot'&&sim.clock-shotAt>.105){beep(740,395,.07,.017,'triangle');shotAt=sim.clock;}
 else if(id==='hit')beep(175,60,.27,.11,'triangle');
 else if(id==='warn')beep(510,640,.29,.035,'sine');
 else if(id==='bomb')beep(178,53,.59,.10,'triangle');
 else if(id==='dash')beep(263,148,.14,.037,'sine');
}
el('sound').onclick=()=>{
 sound=!sound;
 if(sound){const AC=window.AudioContext||window.webkitAudioContext;if(AC){audio=audio||new AC();audio.resume().catch(()=>{});notes('bell');}else sound=false;}
 el('sound').setAttribute('aria-pressed',String(sound));el('sound').textContent='音效：'+(sound?'开':'关');
};
function mode(next){
 state=next;resetInput();lag=0;
 dom.overlay.hidden=next==='playing';
 dom.menu.hidden=next!=='menu';
 dom.result.hidden=next==='menu'||next==='playing';
 dom.hud.hidden=next==='menu';
 dom.touch.hidden=next!=='playing';
 dom.pause.disabled=next!=='playing';
 if(next==='paused'||next==='lose'||next==='win'){
   el('result-title').textContent={paused:'歇一会儿',lose:'月色未散',win:'三符皆破'}[next];
   el('result-body').textContent=next==='paused'?'飞行已暂停。回来再闯月门。':next==='lose'?'弹幕耗尽了你的体力。可以先点亮风铃再挑战，或者试试标题页的轻松模式。':'耗时 '+Math.round(sim.record.seconds)+' 秒，擦弹 '+sim.record.graze+' 次，风铃 '+sim.record.bells+'/3。月门已安静下来，你可以继续飞。';
   el('resume').hidden=next==='lose';
   (next==='lose'?el('retry'):el('resume')).focus({preventScroll:true});
 }
}
function begin(difficulty){sim=S.create(difficulty);painted='';shotAt=0;mode('playing');document.activeElement?.blur();}
el('start').onclick=()=>begin('normal');
el('easy').onclick=()=>begin('easy');
el('retry').onclick=()=>begin(sim.mode);
el('resume').onclick=()=>{mode('playing');document.activeElement?.blur();};
el('back').onclick=()=>{sim=S.create();mode('menu');el('start').focus({preventScroll:true});};
dom.pause.onclick=()=>mode('paused');
window.addEventListener('keydown',e=>{
 if(!keyCodes.has(e.code))return;
 if(e.code==='Escape'){
   if(state==='playing')mode('paused');else if(state==='paused')el('resume').click();
   return;
 }
 if(e.code==='KeyR'&&state==='lose'){el('retry').click();return;}
 if(state!=='playing'||e.code==='Tab')return;
 if(e.target instanceof HTMLButtonElement && (e.code==='Space'||e.code==='Enter'))return;
 e.preventDefault();held.add(e.code);
 if(!e.repeat&&e.code==='KeyX')edges.add('dash');
 if(!e.repeat&&e.code==='KeyE')edges.add('bomb');
});
window.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')mode('paused');});
view.addEventListener('pointerdown',e=>{if(state!=='playing'||e.button>0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};view.setPointerCapture(e.pointerId);});
view.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;mouseX+=e.clientX-drag.x;mouseY+=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;manualTo=performance.now()+900;});
for(const event of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
for(const b of document.querySelectorAll('#touch button')){
 b.addEventListener('pointerdown',e=>{
   if(state!=='playing')return;e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('active');
   if(b.dataset.tap)edges.add(b.dataset.tap);else movePointers.set(e.pointerId,b.dataset.move);
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>{movePointers.delete(e.pointerId);b.classList.remove('active');});
}
function mapdraw(){
 mc.clearRect(0,0,160,135);
 const xy=p=>[80+p.x*.63,68-p.z*.44];
 mc.strokeStyle='#c2b9e047';mc.setLineDash([3,5]);mc.beginPath();
 for(const l of [...S.landmark].sort((a,b)=>a.p.z-b.p.z))mc.lineTo(...xy(l.p));
 mc.stroke();mc.setLineDash([]);
 for(const a of S.landmark){
   const [x,y]=xy(a.p);mc.fillStyle=a.kind==='boss'?'#ff9bb065':a.bell&&sim.visited.has(a.id)?'#77ffe25e':'#c6aed146';
   mc.beginPath();mc.ellipse(x,y,a.r*.39,a.r*.27,0,0,Math.PI*2);mc.fill();
   mc.fillStyle='#efe1f3';mc.font='10px sans-serif';mc.textAlign='center';mc.fillText(a.name,x,y+3);
 }
 if(sim.phase==='fight'){mc.fillStyle='#ff92ad';const [x,y]=xy(sim.boss.pos);mc.fillRect(x-2,y-2,4,4);}
 const [x,y]=xy(sim.p.pos);mc.save();mc.translate(x,y);mc.rotate(sim.p.yaw);mc.beginPath();mc.moveTo(0,-6);mc.lineTo(3.9,4);mc.lineTo(-3.9,4);mc.closePath();mc.fillStyle='#fff0cc';mc.fill();mc.restore();
}
function updateHUD(){
 if(state==='menu')return;
 const p=sim.p,phase=sim.phase;
 el('place').textContent=sim.way||'山门';
 const full=S.profiles[sim.mode].hp, hp=p.hp+' / '+full;
 if(painted!==hp){painted=hp;el('hp').setAttribute('aria-label','体力 '+hp);el('hp').innerHTML='♥'.repeat(Math.max(0,p.hp))+'<span class="lost">'+'♡'.repeat(Math.max(0,full-p.hp))+'</span>';}
 el('charge').textContent=p.charge;
 el('graze').textContent=p.graze;
 el('alt').textContent=Math.round(p.pos.y);
 el('bellcounter').textContent='风铃 '+sim.visited.size+' / 3';
 el('objective').textContent=phase==='explore'?'沿路标寻找月门':phase==='fight'?'按住 Z 射击，升降避开弹幕':phase==='win'?'结界已解，继续自由飞行':'体力耗尽';
 dom.notice.textContent=sim.noteTime>0?sim.note:'';
 dom.boss.hidden=phase!=='fight';
 if(phase==='fight'){
   el('spell').textContent=S.spells[sim.boss.spell].name;
   el('spellcount').textContent=(sim.boss.spell+1)+' / 3';
   const percent=100*sim.boss.hp/sim.boss.max;
   el('bosshealth').style.width=percent+'%';el('bosshealth').parentNode.setAttribute('aria-valuenow',String(Math.round(percent)));
 }
 mapdraw();
}
V.resize();window.addEventListener('resize',()=>{V.resize();V.draw(sim);});
let frameNum=0;
function frame(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(state==='playing'){
   lag+=dt;
   while(lag>=1/60){
     S.step(sim,readInput(),1/60);lag-=1/60;
     if(sim.phase==='lose'){mode('lose');break;}
     if(sim.phase==='win'&&!sim.record.shown){sim.record.shown=true;mode('win');break;}
   }
   for(const e of sim.events.splice(0))notes(e);
 }
 V.draw(sim,{focus:key('ShiftLeft')||key('ShiftRight')});
 if(frameNum++%4===0)updateHUD();
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
