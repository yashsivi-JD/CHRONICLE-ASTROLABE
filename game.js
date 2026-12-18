"use strict";

const $ = s => document.querySelector(s);
const canvas = $("#game-canvas"), ctx = canvas.getContext("2d");
const screens = [...document.querySelectorAll(".screen")];
const state = { mode:"menu", level:0, paused:false, time:0, total:0, water:0, ink:0, mistakes:0, alignments:0, selected:0, rings:[], stars:[], particles:[], inkBlobs:[], last:0, loop:false, animationId:0, tutorial:0, accuracy:0, exposure:0, lastWaterTick:0, constellationTick:0 };

const LEVELS=[
 {name:"The Forgotten Observatory",rings:2,alignments:3,time:150,tolerance:7,water:0,ink:0,mistakes:3,move:false,eclipse:false,tutorial:true},
 {name:"The Rising Tides",rings:3,alignments:4,time:135,tolerance:6,water:1,ink:.25,mistakes:3,move:false,eclipse:false},
 {name:"The Shattered Constellation",rings:4,alignments:5,time:120,tolerance:5,water:0,ink:.55,mistakes:3,move:true,eclipse:false},
 {name:"The Eclipse Chamber",rings:5,alignments:6,time:105,tolerance:4,water:1.4,ink:.75,mistakes:2,move:true,eclipse:true},
 {name:"The Chronicle of Dawn",rings:6,alignments:8,time:90,tolerance:3.5,water:2,ink:1,mistakes:2,move:true,eclipse:true}
];

let audioCtx=null, sound=true;
function tone(freq,dur=.12,type="sine",gain=.08){
 if(!sound)return;
 try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)(); const o=audioCtx.createOscillator(),g=audioCtx.createGain(); o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(gain,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);}catch(e){}
}
function showScreen(id){screens.forEach(s=>s.classList.toggle("active",s.id===id));}
function loadProgress(){try{return JSON.parse(localStorage.getItem("chronicleProgress"))||{unlocked:1,best:{}};}catch(e){return {unlocked:1,best:{}};}}
function saveProgress(p){try{localStorage.setItem("chronicleProgress",JSON.stringify(p));}catch(e){}}
function renderLevelGrid(){
 const p=loadProgress(),grid=$("#level-grid");grid.innerHTML="";
 LEVELS.forEach((l,i)=>{const b=document.createElement("button");b.className="level-card"+(i+1>p.unlocked?" locked":"");b.innerHTML=`<strong>${i+1}</strong><br>${l.name}<br>${i+1>p.unlocked?"LOCKED":"OPEN"}`;b.disabled=i+1>p.unlocked;b.onclick=()=>startLevel(i);grid.appendChild(b);});
}
function menuAction(a){
 if(a==="start")startLevel(0);
 if(a==="continue"){const p=loadProgress();startLevel(Math.min(p.unlocked-1,4));}
 if(a==="levels"){renderLevelGrid();showScreen("level-select");}
 if(a==="how")openModal("How to Play",`<p>Choose a ring, then rotate it with the arrows or A/D. Match every golden target marker. Confirm with Enter or the button.</p><p>Complete all bearings before dawn. Water and ink hazards can limit access. Each ring has a small target angle shown by its golden guide.</p>`,[["Return","close"]]);
 if(a==="settings")openModal("Settings",`<p>Sound effects are currently <b>${sound?"ON":"OFF"}</b>.</p>`,[["Toggle Sound",()=>{sound=!sound;openModal("Settings",`<p>Sound effects are currently <b>${sound?"ON":"OFF"}</b>.</p>`,[["Toggle Sound",()=>menuAction("settings")],["Close","close"]]);}],["Close","close"]]);
 if(a==="credits")openModal("Credits",`<p>Chronicle Astrolabe<br>Original procedural game<br>HTML5 Canvas · CSS · Vanilla JavaScript</p>`,[["Close","close"]]);
 if(a==="menu")showScreen("menu");
}
document.querySelectorAll("[data-action]").forEach(b=>b.onclick=()=>menuAction(b.dataset.action));

function openModal(title,html,actions){
 $("#modal-title").textContent=title;$("#modal-content").innerHTML=html;
 const box=$("#modal-actions");box.innerHTML="";
 actions.forEach(([label,fn])=>{const b=document.createElement("button");b.textContent=label;b.onclick=()=>{if(fn==="close")closeModal();else fn();};box.appendChild(b);});
 showScreen("modal");
}
function closeModal(){showScreen(state.mode==="game"?"game":"menu");}
function startLevel(i){
 if(state.animationId)cancelAnimationFrame(state.animationId);
 state.level=i;state.mode="game";state.paused=false;state.time=LEVELS[i].time;state.total=state.time;state.water=0;state.ink=0;state.mistakes=0;state.alignments=0;state.selected=0;state.accuracy=0;state.exposure=0;state.lastWaterTick=0;state.constellationTick=0;state.particles=[];state.inkBlobs=[];state.rings=[];state.stars=[];
 const l=LEVELS[i];
 for(let r=0;r<l.rings;r++){
  const target=(r*47+36*(i+1))%360,angle=(target+55+(r*23)%120)%360;
  state.rings.push({angle,target,display:0,glow:0,selected:r===0});
 }
 for(let s=0;s<l.alignments;s++)state.stars.push({x:Math.random()*.72+.14,y:Math.random()*.72+.14,phase:s*.9,active:false});
 if(l.ink)for(let b=0;b<3;b++)state.inkBlobs.push({x:Math.random(),y:Math.random(),vx:(Math.random()-.5)*.025,vy:(Math.random()-.5)*.025,r:18+l.ink*8});
 $("#level-title").textContent=`LEVEL ${i+1} · ${l.name}`;$("#ring-buttons").innerHTML="";
 for(let r=0;r<l.rings;r++){const b=document.createElement("button");b.textContent=r+1;b.onclick=()=>selectRing(r);$("#ring-buttons").appendChild(b);}
 updateHUD();showScreen("game");resizeCanvas();
 if(l.tutorial){showTutorial(0);}
 state.last=performance.now();state.loop=true;state.animationId=requestAnimationFrame(gameLoop);
}
function showTutorial(n){
 const msgs=["Select a ring with 1 or a ring button.","Rotate clockwise with D / Right Arrow.","Rotate anticlockwise with A / Left Arrow.","Match the golden target guide, then press Confirm."];
 const t=$("#tutorial");t.textContent=msgs[n]||msgs[3];t.classList.remove("hidden");state.tutorial=n;
 setTimeout(()=>{if(state.mode==="game"&&state.tutorial===n)t.classList.add("hidden");},5000);
}
function selectRing(r){const l=LEVELS[state.level];if(r<0||r>=l.rings)return;state.selected=r;state.rings.forEach((x,i)=>x.selected=i===r);document.querySelectorAll("#ring-buttons button").forEach((b,i)=>b.classList.toggle("selected",i===r));tone(260,.08);}
function rotateRing(dir){
 if(state.paused||state.mode!=="game")return;
 const ring=state.rings[state.selected],l=LEVELS[state.level];
 if(l.water&&state.water>70&&state.selected>=l.rings-1)return toast("This control is submerged!");
 ring.angle=(ring.angle+dir*5+360)%360;ring.display=ring.angle;tone(dir>0?340:290,.07,"triangle",.05);
 if(l.tutorial&&state.tutorial<2)showTutorial(dir>0?1:2);
}
function calculateAlignment(r){const d=Math.abs(((r.angle-r.target+540)%360)-180);return d;}
function confirmAlignment(){
 if(state.paused||state.mode!=="game")return;
 const l=LEVELS[state.level],ring=state.rings[state.selected],d=calculateAlignment(ring);
 if(d<=l.tolerance){
  ring.glow=1;ring.target=(ring.target+73)%360;state.accuracy+=Math.max(0,100-d*8);state.alignments++;tone(660,.22,"sine",.12);burst(canvas.width/2,canvas.height/2);
  if(state.alignments>=l.alignments){completeLevel();return;}
  const next=state.rings.findIndex(r=>calculateAlignment(r)>l.tolerance);if(next>=0)selectRing(next);
  toast("Bearing triangulated!");
 }else{state.mistakes++;tone(130,.25,"sawtooth",.1);toast("The bearing is not yet true.");if(state.mistakes>=l.mistakes)loseLevel("The observatory has exceeded its mistake limit.");}
 updateHUD();
}
function updateHUD(){
 const l=LEVELS[state.level];$("#timer").textContent=`${String(Math.floor(state.time/60)).padStart(2,"0")}:${String(Math.floor(state.time%60)).padStart(2,"0")}`;
 $("#water-meter").style.width=state.water+"%";$("#water-label").textContent=Math.floor(state.water)+"%";
 $("#ink-meter").style.width=state.ink+"%";$("#ink-label").textContent=state.ink<20?"DORMANT":state.ink<60?"SPREADING":"DENSE";
 $("#progress-label").textContent=`${state.alignments} / ${l.alignments}`;$("#mistake-label").textContent=`${state.mistakes} / ${l.mistakes}`;
 $("#access-label").textContent=state.water>70?"LOW CONTROLS LOST":"ALL CLEAR";
 $("#water-warning").textContent=state.water>70?"WARNING: LOWER CONTROLS SUBMERGED":state.water>45?"THE WATER IS RISING":"THE TIDE IS CALM";
 $("#objective").textContent=`Align ring ${state.selected+1} · Target ${Math.round(state.rings[state.selected]?.target||0)}°`;
 document.querySelectorAll("#ring-buttons button").forEach((b,i)=>b.classList.toggle("selected",i===state.selected));
}
function gameLoop(now){
 if(!state.loop)return;
 const dt=Math.min(.05,(now-state.last)/1000||0);state.last=now;
 if(state.mode==="game"&&!state.paused){updateGame(dt);}
 renderGame();
 if(state.loop)state.animationId=requestAnimationFrame(gameLoop);
}
function updateGame(dt){
 const l=LEVELS[state.level];state.time-=dt;
 state.rings.forEach(r=>{r.display+=(r.angle-r.display)*Math.min(1,dt*8);r.glow=Math.max(0,r.glow-dt*.22);});
 if(l.water){state.lastWaterTick+=dt;if(state.lastWaterTick>=10){state.lastWaterTick-=10;state.water=Math.min(100,state.water+l.water*12);tone(180,.35,"sine",.08);waterSplash();}}
 if(l.ink){state.ink=Math.min(100,state.ink+dt*(l.ink*2.2));state.exposure+=dt*l.ink;}
 if(l.ink){const ring=state.rings[state.selected],tx=.5+Math.cos(ring.target*Math.PI/180)*.27,ty=.5+Math.sin(ring.target*Math.PI/180)*.27;state.inkBlobs.forEach(b=>{b.x=(b.x+b.vx*dt+1)%1;b.y=(b.y+b.vy*dt+1)%1;if(Math.hypot(b.x-tx,b.y-ty)<.09)state.exposure+=dt*l.ink;});}
 state.constellationTick+=dt;if(l.move&&state.constellationTick>8){state.constellationTick=0;state.stars.forEach(s=>{s.x=Math.random()*.72+.14;s.y=Math.random()*.72+.14;});toast("The constellation has shifted!");}
 state.particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;});state.particles=state.particles.filter(p=>p.life>0);
 updateHUD();checkLoseCondition();
}
function checkLoseCondition(){
 if(state.time<=0)loseLevel("Dawn has broken before the final bearing was completed.");
 else if(state.water>=100)loseLevel("The rising water has submerged the observatory.");
 else if(state.mistakes>=LEVELS[state.level].mistakes)loseLevel("The observatory has exceeded its mistake limit.");
}
function checkWinCondition(){return state.alignments>=LEVELS[state.level].alignments;}
function completeLevel(){
 if(state.mode!=="game")return;
 state.mode="complete";state.loop=false;
 const l=LEVELS[state.level],score=Math.round(state.alignments*500+state.time*20+state.accuracy-state.mistakes*150-state.exposure*5);
 const rank=score>3500?"GOLD":score>2200?"SILVER":"BRONZE";
 const p=loadProgress();p.unlocked=Math.max(p.unlocked,state.level+2);p.best[state.level]=Math.max(p.best[state.level]||0,score);saveProgress(p);tone(880,.5,"sine",.14);
 const final=state.level===4;
 openModal(final?"THE CHRONICLE OF DAWN":"LEVEL COMPLETE",`<p>${l.name}</p><p>Remaining time: ${Math.floor(state.time)}s<br>Accuracy: ${Math.round(state.accuracy/state.alignments)}%</p><div class="rank">${rank}</div><p>Final score: ${score}</p>`,final?[["View Final Victory",()=>openModal("CHRONICLE COMPLETE","<p>The Chronicle of Dawn has opened. You have mastered every celestial bearing and brought the ancient observatory through the night.</p>",[["Main Menu",()=>{closeModal();showScreen("menu");}]])]]:[["Continue",()=>startLevel(state.level+1)],["Main Menu",()=>showScreen("menu")]]);
}
function loseLevel(reason){
 if(state.mode!=="game")return;state.mode="lost";state.loop=false;
 openModal("GAME OVER",`<p>${reason}</p><p>The ancient mechanism awaits another attempt.</p>`,[["Restart Level",()=>startLevel(state.level)],["Main Menu",()=>showScreen("menu")]]);
}
function pauseGame(){
 if(state.mode!=="game")return;state.paused=!state.paused;
 if(state.paused)openModal("PAUSED","<p>The mechanism rests beneath your hand.</p>",[["Resume",()=>{closeModal();state.paused=false;}],["Restart",()=>startLevel(state.level)],["Main Menu",()=>showScreen("menu")]]);
}
function restartLevel(){startLevel(state.level);}
function burst(x,y){for(let i=0;i<24;i++){const a=Math.random()*Math.PI*2,v=25+Math.random()*90;state.particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.6+Math.random()*.7,color:Math.random()>.5?"#f4cf70":"#fff2b2"});}}
function waterSplash(){const w=canvas.clientWidth,h=canvas.clientHeight;for(let i=0;i<14;i++){state.particles.push({x:Math.random()*w,y:h-h*state.water/100,vx:(Math.random()-.5)*80,vy:-40-Math.random()*100,life:.5+Math.random(),color:"#a8d5e7"});}}
function resizeCanvas(){
 const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d);ctx.setTransform(d,0,0,d,0,0);
}
function renderGame(){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const cx=w/2,cy=h/2,r=Math.min(w,h)*.39;
 ctx.clearRect(0,0,w,h);ctx.fillStyle="#d8c39a";ctx.fillRect(0,0,w,h);
 ctx.globalAlpha=.12;for(let i=0;i<24;i++){ctx.fillStyle=i%2?"#7d5a33":"#fff";ctx.beginPath();ctx.arc((i*97)%w,(i*61)%h,1+(i%3),0,7);ctx.fill();}ctx.globalAlpha=1;
 const waterH=h*state.water/100;if(waterH>0){ctx.fillStyle="rgba(68,115,151,.72)";ctx.beginPath();ctx.moveTo(0,h-waterH);for(let x=0;x<=w;x+=12)ctx.lineTo(x,h-waterH+Math.sin(x*.025+state.time)*4);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.fill();}
 ctx.save();ctx.translate(cx,cy);
 ctx.strokeStyle="#4d351f";ctx.lineWidth=12;ctx.beginPath();ctx.arc(0,0,r+11,0,7);ctx.stroke();
 ctx.strokeStyle="#c69a45";ctx.lineWidth=3;
 for(let i=0;i<12;i++){ctx.rotate(Math.PI/6);ctx.beginPath();ctx.moveTo(r-12,0);ctx.lineTo(r+12,0);ctx.stroke();}
 state.rings.forEach((ring,i)=>drawRing(ring,i,r));
 ctx.fillStyle="#5c3b20";ctx.beginPath();ctx.arc(0,0,r*.09,0,7);ctx.fill();ctx.fillStyle="#d7b45e";ctx.beginPath();ctx.arc(0,0,r*.045,0,7);ctx.fill();
 ctx.restore();
 state.stars.forEach((s,i)=>{ctx.fillStyle="#f4ce73";ctx.beginPath();ctx.arc(s.x*w,s.y*h,4+(i%3),0,7);ctx.fill();});
 if(state.ink>0){ctx.fillStyle=`rgba(36,28,25,${Math.min(.55,state.ink/180)})`;state.inkBlobs.forEach(b=>{ctx.beginPath();ctx.arc(b.x*w,b.y*h,b.r+state.ink*.16,0,7);ctx.fill();});}
 if(LEVELS[state.level].eclipse){ctx.fillStyle="rgba(12,19,32,.42)";ctx.fillRect(0,0,w,h);ctx.fillStyle="#f5cf72";ctx.beginPath();ctx.arc(cx,cy,r*.28,0,7);ctx.fill();}
 state.particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,3,3);});ctx.globalAlpha=1;
}
function drawRing(r,i,maxR,total){
 const radius=maxR*(.76-i*.11),a=r.display*Math.PI/180;
 ctx.save();ctx.rotate(a);ctx.strokeStyle=r.glow?"#ffe69a":"#80602f";ctx.lineWidth=r.selected?5:3;
 ctx.beginPath();ctx.arc(0,0,radius,0,7);ctx.stroke();
 ctx.fillStyle=r.selected?"#f6d579":"#b78b40";
 for(let n=0;n<12;n++){ctx.rotate(Math.PI/6);ctx.beginPath();ctx.moveTo(radius-5,-3);ctx.lineTo(radius+7,0);ctx.lineTo(radius-5,3);ctx.fill();}
 ctx.fillStyle=r.selected?"#ffe89a":"#c69a45";
 ctx.beginPath();ctx.moveTo(radius+13,0);ctx.lineTo(radius-8,-7);ctx.lineTo(radius-8,7);ctx.closePath();ctx.fill();
 ctx.restore();
 ctx.save();ctx.rotate(r.target*Math.PI/180);ctx.strokeStyle=r.glow?"#fff3bd":"#f4d470";ctx.lineWidth=r.selected?4:2;
 ctx.beginPath();ctx.moveTo(radius+15,0);ctx.lineTo(radius-9,-8);ctx.lineTo(radius-9,8);ctx.closePath();ctx.stroke();ctx.restore();
}
function toast(text){const t=$("#toast");t.textContent=text;t.classList.remove("hidden");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.add("hidden"),1800);}

$("#pause-btn").onclick=pauseGame;$("#restart-btn").onclick=restartLevel;$("#rotate-left").onclick=()=>rotateRing(-1);$("#rotate-right").onclick=()=>rotateRing(1);$("#confirm").onclick=confirmAlignment;
canvas.addEventListener("pointerdown",e=>{const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,cx=r.width/2,cy=r.height/2,d=Math.hypot(x-cx,y-cy),rad=Math.min(r.width,r.height)*.39;const idx=state.rings.findIndex((_,i)=>Math.abs(d-rad*(.76-i*.11))<18);if(idx>=0)selectRing(idx);});
window.addEventListener("keydown",e=>{
 const k=e.key.toLowerCase();if(["arrowleft","arrowright"," ","enter"].includes(k))e.preventDefault();
 if(k==="arrowleft"||k==="a")rotateRing(-1);if(k==="arrowright"||k==="d")rotateRing(1);
 if(/^[1-6]$/.test(k))selectRing(+k-1);if(k==="enter")confirmAlignment();if(k==="p"||k==="escape")pauseGame();if(k==="r")restartLevel();
});
window.addEventListener("resize",resizeCanvas);
showScreen("menu");
