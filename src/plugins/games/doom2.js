/**
 * doom2.js — .doom2 / .doomstrike2 — playable DOOM Strike HTML game — raycaster maze shooter with sound.
 *
 * Ported from LUNA MD plugins/doom.js.
 * Name: `doom2` because NexoraFlex already owns `.doom` / `.megumin` / `.doomstrike` (src/plugins/fun/rem-airich.js routes them to the house doom.html game). The original's other commands are NOT claimed here; the alias is `doomstrike2`. This is the LUNA variant of the game, kept verbatim, under a new name. 'BY MOONSON' stays — Moonson is the developer, not a LUNA brand string (same precedent as the staged piano.js).
 * Differences from the LUNA original:
 *     games/piano.js (same verification signature constant +
 *     src/assets/htmlgames/certificate.json, fresh messageSecret and
 *     throwing (the dispatcher would auto-reply an error otherwise).
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { fill } from '../../../config/strings.js';

// Edit text here
const TEXT = {
  description: "Playable DOOM Strike game — raycaster maze shooter with sound.",
  doomStrikeInteractiveGame: "👹 *DOOM STRIKE*\n\nThe interactive game could not be delivered — try again in a moment.",
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Scene verification blob, shared with src/lib/htmlGames.js (same value
// every scene bot ships). Copied from src/plugins/general/ping3.js.
const VERIFICATION_SIGNATURE =
  'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YeN55YRyad2+ZA==';
const CERT_PATH = path.resolve(__dirname, '../../../assets/htmlgames/certificate.json');
let certificateChainCache;
function loadCertificateChain() {
  if (certificateChainCache) return certificateChainCache;
  try {
    const raw = fs.readFileSync(CERT_PATH, 'utf-8');
    const chain = JSON.parse(raw);
    certificateChainCache = Array.isArray(chain) ? chain : [];
  } catch (_) {
    certificateChainCache = [];
  }
  return certificateChainCache;
}

const DOOM_HTML = `
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-touch-callout:none}
html,body{margin:0;padding:0;width:100%;background:transparent;font-family:Arial;color:#fff;overflow:hidden;touch-action:manipulation}
.wrap{width:100%;max-width:640px;margin:auto;padding:10px}
.card{position:relative;border-radius:20px;background:linear-gradient(180deg,#1c1714 0%,#0d0b0a 100%);border:1px solid rgba(255,140,90,.18);box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 0 1px rgba(255,100,50,.08) inset,0 0 40px rgba(255,80,30,.12);overflow:hidden}
.head{padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.08);display:flex;justify-content:space-between;align-items:center;background:linear-gradient(90deg,rgba(255,90,40,.08),transparent)}
.brand{font-size:8px;letter-spacing:2px;color:#ff8a5a;font-weight:900}
.title{font-size:20px;font-weight:900;letter-spacing:1px;text-shadow:0 0 12px rgba(255,90,40,.6)}
.stats{display:flex;gap:14px}
.statBox{text-align:center;background:rgba(0,0,0,.3);padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.06)}
.value{font:900 16px monospace;color:#fff}
.label{font-size:7px;color:rgba(255,255,255,.5);letter-spacing:1px;margin-top:2px}
.main{padding:10px}
.board{position:relative;background:#050607;border:1px solid rgba(255,100,50,.15);border-radius:12px;overflow:hidden;box-shadow:inset 0 0 30px rgba(0,0,0,.8),0 0 20px rgba(255,60,20,.1)}
.board canvas{display:block;width:100%;height:auto}
.overlay{position:absolute;inset:0;background:radial-gradient(80% 80% at 50% 30%,rgba(40,20,15,.9),rgba(5,5,6,.95));display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;padding:20px;z-index:10;backdrop-filter:blur(6px)}
.overlay.hidden{display:none}
.overlay-title{font-size:30px;font-weight:900;color:#fff;text-shadow:0 0 20px #ff5a2a,0 0 40px #ff3a10}
.overlay-sub{font-size:10px;line-height:1.6;color:rgba(255,255,255,.6);margin-top:10px}
.controls{display:grid;grid-template-columns:2.2fr 1fr;gap:8px;margin-top:10px}
.dpad{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,48px);gap:6px}
.btn{border-radius:10px;border:1px solid rgba(255,255,255,.12);background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.03));color:#fff;font-weight:900;font-size:12px;box-shadow:0 4px 10px rgba(0,0,0,.3);transition:all .08s}
.btn:active{transform:scale(.96) translateY(1px);background:rgba(255,120,60,.25);border-color:#ff7a3d}
.btn.active{background:linear-gradient(135deg,rgba(255,90,40,.4),rgba(180,40,20,.4));border-color:#ff7a3d}
.fire{background:linear-gradient(135deg,#ff5a2a 0%,#b82a12 100%);border-color:#ff7a3d;box-shadow:0 6px 20px rgba(255,60,20,.4);font-size:14px;letter-spacing:1px}
.modeRow{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:8px}
.modeRow .btn{height:38px;font-size:7.5px;letter-spacing:.5px}
.status{text-align:center;font:9px monospace;color:rgba(255,255,255,.5);margin-top:8px;min-height:12px;background:rgba(0,0,0,.3);padding:6px;border-radius:8px;border:1px solid rgba(255,255,255,.05)}
.start{margin-top:16px;min-width:160px;height:48px;background:linear-gradient(135deg,#ff5a2a,#8a2210);border-color:#ff7a3d;font-size:12px;letter-spacing:1px;box-shadow:0 8px 25px rgba(255,60,20,.4)}
.mission-ready{color:#7effb8!important;border-color:rgba(100,255,150,.5)!important;background:linear-gradient(135deg,rgba(30,120,70,.4),rgba(20,80,50,.3))!important;box-shadow:0 0 20px rgba(80,255,140,.3)!important}
small{display:block;font-size:6px;color:rgba(255,255,255,.5);margin-top:2px}
.vignette{position:absolute;inset:0;pointer-events:none;background:radial-gradient(90% 90% at 50% 50%,transparent 60%,rgba(0,0,0,.7) 100%);z-index:2}
</style>
<div class="wrap"><div class="card">
<div class="head"><div><div class="brand">NEXORA MD • SOUND EDITION</div><div class="title">DOOM STRIKE</div></div><div class="stats"><div class="statBox"><div class="value" id="kills">00/06</div><div class="label">KILLS</div></div><div class="statBox"><div class="value" id="best">000</div><div class="label">BEST</div></div><div class="statBox"><div class="value" id="lives">3/3</div><div class="label">LIVES</div></div></div></div>
<div class="main"><div class="board" id="board"><canvas id="game" width="560" height="320"></canvas><div class="vignette"></div><div class="overlay" id="overlay"><div class="overlay-title" id="overTitle">DOOM STRIKE SOUND</div><div class="overlay-sub" id="overSub">🔊 3D SOUND • MONSTER GROWL • GUN FIRE • BOSS ROAR<br>AUTO-MAZE • MINIGUN • ARMOR • MEDKIT</div><button class="btn start" id="start">⚔ START WITH SOUND ⚔</button></div></div>
<div class="controls"><div class="dpad"><button class="btn" data-hold="strafeLeft">◀<small>STRAFE</small></button><button class="btn" data-hold="forward">▲<small>FORWARD</small></button><button class="btn" data-hold="strafeRight">▶<small>STRAFE</small></button><button class="btn" data-hold="turnLeft">↺<small>TURN</small></button><button class="btn" data-hold="back">▼<small>BACK</small></button><button class="btn" data-hold="turnRight">↻<small>TURN</small></button></div><button class="btn fire" id="fire">🔥 FIRE 🔥</button></div>
<div class="modeRow"><button class="btn active" id="auto">AUTO: ON</button><button class="btn" id="mission" disabled>MISSION 1</button><button class="btn" id="soundBtn">🔊 SOUND ON</button></div>
<div class="status" id="status">SOUND ULTRA • MONSTER + GUN • NEXORA MD</div></div></div>
<script>
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),board=document.getElementById('board'),overlay=document.getElementById('overlay'),overTitle=document.getElementById('overTitle'),overSub=document.getElementById('overSub'),startButton=document.getElementById('start'),fireButton=document.getElementById('fire'),autoButton=document.getElementById('auto'),killsEl=document.getElementById('kills'),bestEl=document.getElementById('best'),livesEl=document.getElementById('lives'),statusEl=document.getElementById('status'),missionEl=document.getElementById('mission'),soundBtn=document.getElementById('soundBtn');
const keys={turnLeft:false,turnRight:false,strafeLeft:false,strafeRight:false,forward:false,back:false};
const monsterTypes=[{name:'IMP',body:'#c85a3a',glow:'#ff765b',eyes:'#ffd65a',hp:1},{name:'BRUTE',body:'#7a8550',glow:'#c8d87a',eyes:'#ff674f',hp:3},{name:'SPECTER',body:'#6b5f8a',glow:'#aa93e8',eyes:'#85e7ff',hp:2},{name:'BOSS',body:'#8a2a1a',glow:'#ff3a10',eyes:'#ffff00',hp:5}];
const MAP_SIZE=15,FOV=Math.PI/3,RAY_STEP=4;
let maze=[],floorCells=[],wallDepth=[],player={x:1.5,y:1.5,angle:0},exitCell={x:13.5,y:13.5},enemies=[],pickups=[],particles=[],playing=false,autoWalk=true,kills=0,missionKills=0,missionGoal=6,mission=1,missionWon=false,best=0,lives=3,health=100,armor=0,pistolAmmo=40,minigunAmmo=0,weapon='PISTOL',aim=0,spawnTimer=0,pickupTimer=0,respawnTimer=0,last=0,lastShot=0,muzzle=0,recoil=0,damageFlash=0,fireHeld=false,notice='SOUND READY',screenShake=0,soundOn=true;

let audioCtx=null;
function getAudio(){ if(!audioCtx){ audioCtx=new (window.AudioContext||window.webkitAudioContext)(); } if(audioCtx.state==='suspended') audioCtx.resume(); return audioCtx; }

function sndPistol(){
 if(!soundOn) return;
 try{
  let c=getAudio(), now=c.currentTime;
  // gun blast
  let o=c.createOscillator(), g=c.createGain(), f=c.createBiquadFilter();
  o.type='square'; o.frequency.setValueAtTime(180,now); o.frequency.exponentialRampToValueAtTime(40,now+0.12);
  f.type='lowpass'; f.frequency.value=1200;
  g.gain.setValueAtTime(0.5,now); g.gain.exponentialRampToValueAtTime(0.001,now+0.18);
  o.connect(f); f.connect(g); g.connect(c.destination); o.start(now); o.stop(now+0.18);
  // click
  let o2=c.createOscillator(), g2=c.createGain();
  o2.type='sine'; o2.frequency.value=900; g2.gain.setValueAtTime(0.2,now); g2.gain.exponentialRampToValueAtTime(0.001,now+0.06);
  o2.connect(g2); g2.connect(c.destination); o2.start(now); o2.stop(now+0.06);
 }catch(e){}
}
function sndMinigun(){
 if(!soundOn) return;
 try{
  let c=getAudio(), now=c.currentTime;
  let o=c.createOscillator(), g=c.createGain();
  o.type='sawtooth'; o.frequency.setValueAtTime(120,now); o.frequency.linearRampToValueAtTime(80,now+0.08);
  g.gain.setValueAtTime(0.35,now); g.gain.exponentialRampToValueAtTime(0.001,now+0.1);
  o.connect(g); g.connect(c.destination); o.start(now); o.stop(now+0.1);
 }catch(e){}
}
function sndMonsterGrowl(dist){
 if(!soundOn) return;
 if(dist>4) return; // only if close
 try{
  let c=getAudio(), now=c.currentTime;
  let o=c.createOscillator(), g=c.createGain(), f=c.createBiquadFilter();
  o.type='sawtooth'; o.frequency.setValueAtTime(90+Math.random()*30,now); o.frequency.linearRampToValueAtTime(50,now+0.4);
  f.type='lowpass'; f.frequency.value=400;
  let vol=Math.max(0.05, 0.35 - dist*0.06);
  g.gain.setValueAtTime(vol,now); g.gain.exponentialRampToValueAtTime(0.001,now+0.45);
  o.connect(f); f.connect(g); g.connect(c.destination); o.start(now); o.stop(now+0.45);
  // second layer growl
  let o2=c.createOscillator(), g2=c.createGain();
  o2.type='triangle'; o2.frequency.setValueAtTime(180,now); o2.frequency.linearRampToValueAtTime(60,now+0.3);
  g2.gain.setValueAtTime(vol*0.5,now); g2.gain.exponentialRampToValueAtTime(0.001,now+0.3);
  o2.connect(g2); g2.connect(c.destination); o2.start(now); o2.stop(now+0.3);
 }catch(e){}
}
function sndMonsterDeath(){
 if(!soundOn) return;
 try{
  let c=getAudio(), now=c.currentTime;
  [300,150,60].forEach((f,i)=>{
   let o=c.createOscillator(), g=c.createGain();
   o.type='sawtooth'; o.frequency.setValueAtTime(f,now+i*0.06); o.frequency.exponentialRampToValueAtTime(20,now+0.5);
   g.gain.setValueAtTime(0.3,now+i*0.06); g.gain.exponentialRampToValueAtTime(0.001,now+0.6);
   o.connect(g); g.connect(c.destination); o.start(now+i*0.06); o.stop(now+0.6);
  });
 }catch(e){}
}
function sndBossRoar(){
 if(!soundOn) return;
 try{
  let c=getAudio(), now=c.currentTime;
  let o=c.createOscillator(), g=c.createGain(), f=c.createBiquadFilter();
  o.type='sawtooth'; o.frequency.setValueAtTime(60,now); o.frequency.linearRampToValueAtTime(25,now+1.2);
  f.type='lowpass'; f.frequency.value=300;
  g.gain.setValueAtTime(0.6,now); g.gain.exponentialRampToValueAtTime(0.001,now+1.2);
  o.connect(f); f.connect(g); g.connect(c.destination); o.start(now); o.stop(now+1.2);
 }catch(e){}
}
function sndPickup(){
 if(!soundOn) return;
 try{ let c=getAudio(), now=c.currentTime; [600,900,1200].forEach((f,i)=>{ let o=c.createOscillator(),g=c.createGain(); o.frequency.value=f; g.gain.value=0.15; o.connect(g); g.connect(c.destination); o.start(now+i*0.08); g.gain.exponentialRampToValueAtTime(0.001,now+i*0.08+0.2); o.stop(now+i*0.08+0.2); }); }catch(e){}
}
function sndHit(){
 if(!soundOn) return;
 try{ let c=getAudio(), now=c.currentTime; let o=c.createOscillator(),g=c.createGain(); o.type='square'; o.frequency.value=200; g.gain.setValueAtTime(0.3,now); g.gain.exponentialRampToValueAtTime(0.001,now+0.15); o.connect(g); g.connect(c.destination); o.start(now); o.stop(now+0.15); }catch(e){}
}

try{best=parseInt(localStorage.getItem('megumin_doom_best')||'0',10)||0}catch(e){best=0}
function pad(v,s){return String(Math.max(0,Math.floor(v))).padStart(s,'0')}
function updateUI(){killsEl.textContent=pad(missionKills,2)+'/'+pad(missionGoal,2);bestEl.textContent=pad(best,3);livesEl.textContent=lives+'/3';autoButton.textContent='AUTO: '+(autoWalk?'ON':'OFF');autoButton.classList.toggle('active',autoWalk);missionEl.textContent='MISSION '+mission+' • '+(missionKills>=missionGoal?'EXIT':'LOCKED');missionEl.classList.toggle('mission-ready',missionKills>=missionGoal);fireButton.textContent=weapon==='MINIGUN'?'💥 MINIGUN':'🔥 FIRE';const ammo=weapon==='MINIGUN'?minigunAmmo:pistolAmmo;statusEl.textContent=notice+' • '+weapon+' '+ammo+' • '+enemies.length+' 👹';}
function generateMaze(){maze=Array.from({length:MAP_SIZE},()=>Array(MAP_SIZE).fill(1));const stack=[[1,1]];maze[1][1]=0;while(stack.length){const cur=stack[stack.length-1];const dirs=[[2,0],[-2,0],[0,2],[0,-2]].sort(()=>Math.random()-.5);let carved=false;for(const d of dirs){const nx=cur[0]+d[0],ny=cur[1]+d[1];if(nx>0&&ny>0&&nx<MAP_SIZE-1&&ny<MAP_SIZE-1&&maze[ny][nx]===1){maze[cur[1]+d[1]/2][cur[0]+d[0]/2]=0;maze[ny][nx]=0;stack.push([nx,ny]);carved=true;break;}}if(!carved)stack.pop();}floorCells=[];for(let y=1;y<MAP_SIZE-1;y++)for(let x=1;x<MAP_SIZE-1;x++)if(maze[y][x]===0)floorCells.push({x,y});const q=[{x:1,y:1,d:0}],vis=new Set(['1,1']);let far=q[0];for(let i=0;i<q.length;i++){const c=q[i];if(c.d>far.d)far=c;for(const n of [[c.x+1,c.y],[c.x-1,c.y],[c.x,c.y+1],[c.x,c.y-1]]){const k=n[0]+','+n[1];if(vis.has(k)||maze[n[1]]?.[n[0]]!==0)continue;vis.add(k);q.push({x:n[0],y:n[1],d:c.d+1});}}exitCell={x:far.x+.5,y:far.y+.5};}
function isWall(x,y){const cx=Math.floor(x),cy=Math.floor(y);return cx<0||cy<0||cx>=MAP_SIZE||cy>=MAP_SIZE||!maze[cy]||maze[cy][cx]===1;}
function castRay(a,maxD){const lim=maxD||18,step=.035,cos=Math.cos(a),sin=Math.sin(a);let d=0;while(d<lim){d+=step;if(isWall(player.x+cos*d,player.y+sin*d))return d;}return lim;}
function normalizeAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a;}
function movePlayer(amt,off=0){const rad=.19,ang=player.angle+off,dx=Math.cos(ang)*amt,dy=Math.sin(ang)*amt;let moved=false;if(!isWall(player.x+dx+Math.sign(dx)*rad,player.y)){player.x+=dx;moved=true;}if(!isWall(player.x,player.y+dy+Math.sign(dy)*rad)){player.y+=dy;moved=true;}return moved;}
function randomFloor(minD){const cand=floorCells.filter(c=>Math.hypot(c.x+.5-player.x,c.y+.5-player.y)>=minD);const sel=(cand.length?cand:floorCells)[Math.floor(Math.random()*(cand.length||floorCells.length))];return {x:sel.x+.5,y:sel.y+.5};}
function reset(){generateMaze();player={x:1.5,y:1.5,angle:0};enemies=[];pickups=[];particles=[];playing=true;autoWalk=true;kills=0;missionKills=0;missionGoal=6;mission=1;missionWon=false;lives=3;health=100;armor=0;pistolAmmo=40;minigunAmmo=0;weapon='PISTOL';aim=0;spawnTimer=28;pickupTimer=220;respawnTimer=0;last=0;lastShot=0;muzzle=0;recoil=0;damageFlash=0;fireHeld=false;screenShake=0;notice='🔊 SOUND ON • ULTRA';overlay.classList.add('hidden');getAudio();updateUI();}
function startNextMission(){mission++;missionKills=0;missionGoal=Math.min(14,5+mission);missionWon=false;generateMaze();player={x:1.5,y:1.5,angle:0};enemies=[];pickups=[];particles=[];playing=true;health=Math.min(100,health+30);armor=Math.min(100,armor+25);lives=Math.min(3,lives+1);pistolAmmo=Math.min(120,pistolAmmo+24);spawnTimer=38;pickupTimer=190;respawnTimer=0;notice='MISSION '+mission+' 🔊';overlay.classList.add('hidden');updateUI();}
function spawnMonster(){const isBoss=missionKills>=missionGoal-1&&Math.random()<0.4;const type=isBoss?monsterTypes[3]:monsterTypes[Math.floor(Math.random()*3)];const pos=randomFloor(5);enemies.push({type,x:pos.x,y:pos.y,hp:type.hp+(isBoss?mission:0),sway:Math.random()*6.28,speed:.007+Math.random()*.003+(isBoss?0.002:0),hit:0,pathTimer:0,nextCell:null,lastGrowl:0});if(isBoss) sndBossRoar();}
function enemyScreen(e){const dx=e.x-player.x,dy=e.y-player.y,dist=Math.hypot(dx,dy),rel=normalizeAngle(Math.atan2(dy,dx)-player.angle),x=280+Math.tan(rel)*280/Math.tan(FOV/2),scale=Math.max(.12,Math.min(2.3,.92/Math.max(.42,dist))),y=166+scale*20,col=Math.max(0,Math.min(wallDepth.length-1,Math.floor(x/RAY_STEP))),vis=Math.abs(rel)<FOV*.62&&dist<=(wallDepth[col]||18)+.28;return {x,y,scale,dist,rel,vis};}
function pickupScreen(p){const dx=p.x-player.x,dy=p.y-player.y,dist=Math.hypot(dx,dy),rel=normalizeAngle(Math.atan2(dy,dx)-player.angle),x=280+Math.tan(rel)*280/Math.tan(FOV/2),scale=Math.max(.13,Math.min(1.45,.7/Math.max(.42,dist))),y=209+scale*26,col=Math.max(0,Math.min(wallDepth.length-1,Math.floor(x/RAY_STEP))),vis=Math.abs(rel)<FOV*.62&&dist<=(wallDepth[col]||18)+.22;return {x,y,scale,dist,rel,vis};}
function exitScreen(){const dx=exitCell.x-player.x,dy=exitCell.y-player.y,dist=Math.hypot(dx,dy),rel=normalizeAngle(Math.atan2(dy,dx)-player.angle),x=280+Math.tan(rel)*280/Math.tan(FOV/2),scale=Math.max(.12,Math.min(2.2,1.05/Math.max(.42,dist))),y=174+scale*17,col=Math.max(0,Math.min(wallDepth.length-1,Math.floor(x/RAY_STEP))),vis=Math.abs(rel)<FOV*.62&&dist<=(wallDepth[col]||18)+.3;return {x,y,scale,dist,vis};}
function spawnPickup(k,x,y){const types={VEST:{label:'VEST',color:'#5d9ec4'},AMMO:{label:'AMMO',color:'#d9a84d'},MEDKIT:{label:'MEDKIT',color:'#cf574f'},MINIGUN:{label:'MINIGUN',color:'#9ca8ad'}};const sel=types[k]||types.AMMO;const pos=typeof x==='number'?{x,y}:randomFloor(3);pickups.push({kind:types[k]?k:'AMMO',label:sel.label,color:sel.color,x:pos.x,y:pos.y});}
function collectPickup(p){const idx=pickups.indexOf(p);if(idx!==-1)pickups.splice(idx,1);if(p.kind==='VEST'){armor=Math.min(100,armor+50);notice='ARMOR +50 🔊';}else if(p.kind==='MEDKIT'){health=Math.min(100,health+40);notice='HEALTH +40 🔊';}else if(p.kind==='MINIGUN'){weapon='MINIGUN';minigunAmmo=Math.max(minigunAmmo,120);notice='MINIGUN +120 🔊';}else if(weapon==='MINIGUN'){minigunAmmo=Math.min(240,minigunAmmo+60);notice='MINIGUN +60';}else{pistolAmmo=Math.min(120,pistolAmmo+24);notice='AMMO +24';}const s=pickupScreen(p);burst(s.x,s.y,p.color,18);sndPickup();updateUI();}
function dropPickup(e){let k=null;if(kills===3||kills%7===0)k='MINIGUN';else if(Math.random()<.4){if(health<55)k='MEDKIT';else if(armor<45)k='VEST';else k=Math.random()<.6?'AMMO':'VEST';}if(k)spawnPickup(k,e.x,e.y);}
function burst(x,y,color,count){for(let i=0;i<count;i++)particles.push({x,y,vx:(Math.random()-.5)*7,vy:(Math.random()-.65)*6,life:1,size:1+Math.random()*4,color});}
function fire(){if(!playing||respawnTimer>0)return;const now=performance.now(),cd=weapon==='MINIGUN'?65:200;if(now-lastShot<cd)return;const crossX=280+aim*190;let pickT=null,pickD=Infinity;for(const p of pickups){const s=pickupScreen(p),d=Math.abs(s.x-crossX);if(s.vis&&d<22+s.scale*25&&s.dist<pickD){pickT=p;pickD=s.dist;}}if(pickT){collectPickup(pickT);return;}if(weapon==='MINIGUN'&&minigunAmmo<=0){weapon='PISTOL';notice='MINIGUN EMPTY';updateUI();return;}if(weapon==='PISTOL'&&pistolAmmo<=0){notice='OUT OF AMMO';updateUI();return;}lastShot=now;muzzle=weapon==='MINIGUN'?3:6;recoil=weapon==='MINIGUN'?4:10;screenShake=weapon==='MINIGUN'?2:5;if(weapon==='MINIGUN'){minigunAmmo--; sndMinigun();}else{pistolAmmo--; sndPistol();}notice=weapon+' 🔥';let tgt=null,tgtD=Infinity;for(const e of enemies){const s=enemyScreen(e),rad=18+s.scale*(weapon==='MINIGUN'?26:20),d=Math.abs(s.x-crossX);if(s.vis&&d<rad&&s.dist<tgtD){tgt=e;tgtD=s.dist}}if(tgt){tgt.hp-=weapon==='MINIGUN'?3:1;tgt.hit=8;const s=enemyScreen(tgt);burst(s.x,s.y,tgt.type.glow,weapon==='MINIGUN'?18:12);screenShake=8;sndHit();if(tgt.hp<=0){const idx=enemies.indexOf(tgt);if(idx!==-1)enemies.splice(idx,1);kills++;missionKills++;best=Math.max(best,kills);notice=missionKills>=missionGoal?'EXIT OPEN 🔊':'💀 '+tgt.type.name+' DOWN';sndMonsterDeath();dropPickup(tgt);try{localStorage.setItem('megumin_doom_best',String(best))}catch(e){}}else{notice='HIT '+tgt.hp+' HP 🔊';}}else{notice='MISS 🔊';}updateUI();}
function takeDamage(e){const s=enemyScreen(e);burst(s.x,s.y,'#ff533d',22);screenShake=12;const inc=32+Math.floor(Math.random()*15),blk=Math.min(armor,Math.ceil(inc*.65));armor-=blk;health=Math.max(0,health-(inc-blk));damageFlash=14;notice='👹 DAMAGE '+(inc-blk)+(blk?' • ARMOR '+blk:'');sndMonsterGrowl(0.5);if(health<=0)playerDeath();else updateUI();}
function playerDeath(){lives--;fireHeld=false;if(lives<=0){gameOver();return;}health=100;armor=0;pistolAmmo=Math.max(24,pistolAmmo);minigunAmmo=0;weapon='PISTOL';player={x:1.5,y:1.5,angle:0};respawnTimer=100;enemies=enemies.filter(en=>Math.hypot(en.x-player.x,en.y-player.y)>4);notice='RESPAWN • '+lives+' LIVES';updateUI();}
function gameOver(){playing=false;missionWon=false;best=Math.max(best,kills);try{localStorage.setItem('megumin_doom_best',String(best))}catch(e){}overTitle.textContent='💀 FAILED';overSub.textContent='KILLS '+pad(kills,3)+' • BEST '+pad(best,3)+' • SOUND ULTRA';startButton.textContent='🔄 TRY AGAIN';overlay.classList.remove('hidden');updateUI();}
function missionComplete(){if(missionWon)return;playing=false;missionWon=true;fireHeld=false;best=Math.max(best,kills);try{localStorage.setItem('megumin_doom_best',String(best))}catch(e){}overTitle.textContent='🏆 COMPLETE';overSub.textContent='MISSION '+mission+' • '+missionKills+'/'+missionGoal+' • ULTRA SOUND';startButton.textContent='➡ NEXT';overlay.classList.remove('hidden');notice='COMPLETE 🔊';updateUI();}
function findNextMazeCell(fx,fy,tx,ty){const sx=Math.floor(fx),sy=Math.floor(fy),gx=Math.floor(tx),gy=Math.floor(ty),sKey=sx+','+sy,gKey=gx+','+gy;if(sKey===gKey)return {x:tx,y:ty};const q=[[sx,sy]],par=new Map([[sKey,null]]);let found=false;for(let i=0;i<q.length&&!found;i++){const cur=q[i];for(const n of [[cur[0]+1,cur[1]],[cur[0]-1,cur[1]],[cur[0],cur[1]+1],[cur[0],cur[1]-1]]){const k=n[0]+','+n[1];if(n[0]<0||n[1]<0||n[0]>=MAP_SIZE||n[1]>=MAP_SIZE||maze[n[1]][n[0]]===1||par.has(k))continue;par.set(k,cur[0]+','+cur[1]);q.push(n);if(k===gKey){found=true;break}}}if(!found)return null;let stepK=gKey;while(par.get(stepK)&&par.get(stepK)!==sKey)stepK=par.get(stepK);const parts=stepK.split(',').map(Number);return {x:parts[0]+.5,y:parts[1]+.5};}
function updateMonster(e,dt){e.pathTimer-=dt;if(e.pathTimer<=0||!e.nextCell){e.nextCell=findNextMazeCell(e.x,e.y,player.x,player.y);e.pathTimer=18+Math.random()*12;}const tgt=e.nextCell||player,dx=tgt.x-e.x,dy=tgt.y-e.y,dist=Math.hypot(dx,dy)||1,step=Math.min(dist,e.speed*dt);e.x+=dx/dist*step;e.y+=dy/dist*step;if(dist<.08)e.nextCell=null;e.sway+=.08*dt;if(e.hit>0)e.hit-=dt;
// monster sound when close
let dToPlayer=Math.hypot(e.x-player.x,e.y-player.y);
if(dToPlayer<3.5){ e.lastGrowl=(e.lastGrowl||0)-dt; if(e.lastGrowl<=0){ sndMonsterGrowl(dToPlayer); e.lastGrowl=40+Math.random()*60; } }
}
function update(dt){muzzle=Math.max(0,muzzle-dt);recoil=Math.max(0,recoil-.8*dt);damageFlash=Math.max(0,damageFlash-dt);screenShake=Math.max(0,screenShake-dt*0.8);if(respawnTimer>0){respawnTimer=Math.max(0,respawnTimer-dt);notice='RESPAWNING '+Math.ceil(respawnTimer/60);if(respawnTimer===0)notice='READY 🔊';updateUI();return;}if(keys.turnLeft){player.angle=normalizeAngle(player.angle-.035*dt);aim=0}if(keys.turnRight){player.angle=normalizeAngle(player.angle+.035*dt);aim=0}if(autoWalk){if(missionKills>=missionGoal){const next=findNextMazeCell(player.x,player.y,exitCell.x,exitCell.y);if(next){const des=Math.atan2(next.y-player.y,next.x-player.x),turn=normalizeAngle(des-player.angle);player.angle=normalizeAngle(player.angle+Math.max(-.05*dt,Math.min(.05*dt,turn)));if(Math.abs(turn)<.7)movePlayer(.012*dt);}notice='AUTO • EXIT';}else if(castRay(player.angle)<.48){const choices=[-.5*Math.PI,.5*Math.PI,Math.PI].map(o=>{const a=normalizeAngle(player.angle+o);return {a,d:castRay(a)};}).sort((a,b)=>b.d-a.d);player.angle=choices[0].a;notice='AUTO TURN';movePlayer(.011*dt);}else{movePlayer(.011*dt);}}if(keys.forward)movePlayer(.027*dt);if(keys.back)movePlayer(-.019*dt);if(keys.strafeLeft)movePlayer(.022*dt,-Math.PI/2);if(keys.strafeRight)movePlayer(.022*dt,Math.PI/2);if(Math.hypot(exitCell.x-player.x,exitCell.y-player.y)<.5){if(missionKills>=missionGoal){missionComplete();return}notice='LOCKED • '+(missionGoal-missionKills)+' KILLS';}if(fireHeld)fire();spawnTimer-=dt;if(spawnTimer<=0&&enemies.length<6){spawnMonster();const press=Math.min(36,kills*1.15);spawnTimer=Math.max(28,78-press)+Math.random()*30;}pickupTimer-=dt;if(pickupTimer<=0&&pickups.length<2){const k=health<60?'MEDKIT':armor<45?'VEST':'AMMO';spawnPickup(k);pickupTimer=340+Math.random()*120;}for(let i=enemies.length-1;i>=0;i--){const en=enemies[i];updateMonster(en,dt);if(Math.hypot(en.x-player.x,en.y-player.y)<.48){enemies.splice(i,1);takeDamage(en);if(!playing)return;}}for(let i=pickups.length-1;i>=0;i--){if(Math.hypot(pickups[i].x-player.x,pickups[i].y-player.y)<.46)collectPickup(pickups[i]);}for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.12*dt;p.life-=.045*dt;if(p.life<=0)particles.splice(i,1);}updateUI();}
function polygon(pts,fill,stroke){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
function drawCorridor(){const ceil=ctx.createLinearGradient(0,0,0,160);ceil.addColorStop(0,'#090a0b');ceil.addColorStop(0.5,'#1a1512');ceil.addColorStop(1,'#2a1f1a');ctx.fillStyle=ceil;ctx.fillRect(0,0,560,160);const floor=ctx.createLinearGradient(0,160,0,320);floor.addColorStop(0,'#2a1e16');floor.addColorStop(1,'#080706');ctx.fillStyle=floor;ctx.fillRect(0,160,560,160);wallDepth=[];let prev=18;for(let sx=0;sx<560;sx+=RAY_STEP){const ra=player.angle-FOV/2+(sx/560)*FOV,raw=castRay(ra),dist=Math.max(.05,raw*Math.cos(ra-player.angle));wallDepth.push(dist);const h=Math.min(360,225/dist),top=160-h/2,shade=Math.max(.18,Math.min(1,1-dist/10)),r=Math.floor((93+40*shade)*shade),g=Math.floor(76*shade),b=Math.floor(67*shade);ctx.fillStyle='rgb('+r+','+g+','+b+')';ctx.fillRect(sx,top,RAY_STEP+1,h);if(Math.abs(dist-prev)>.22){ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(sx,top,2,h);}prev=dist;}}
function drawExit(){const s=exitScreen();if(!s.vis)return;const open=missionKills>=missionGoal,sc=s.scale;ctx.save();ctx.translate(s.x,s.y);ctx.shadowColor=open?'#4dff9b':'#ff5145';ctx.shadowBlur=20*sc;ctx.fillStyle=open?'rgba(28,101,67,.92)':'rgba(101,35,31,.92)';ctx.strokeStyle=open?'#65ffae':'#ff655a';ctx.lineWidth=3*sc;ctx.fillRect(-27*sc,-46*sc,54*sc,92*sc);ctx.strokeRect(-27*sc,-46*sc,54*sc,92*sc);ctx.fillStyle=open?'#8dffc2':'#ff9a91';ctx.font='bold '+Math.max(7,Math.floor(10*sc))+'px monospace';ctx.textAlign='center';ctx.fillText(open?'EXIT':'LOCKED',0,4*sc);ctx.shadowBlur=0;ctx.restore();}
function drawMonster(en){const s=enemyScreen(en);if(!s.vis)return;const sc=s.scale,x=s.x,y=s.y;ctx.save();ctx.translate(x,y);if(en.hit>0){ctx.globalAlpha=.75;ctx.shadowColor='#fff'}else{ctx.shadowColor=en.type.glow}ctx.shadowBlur=14*sc;ctx.fillStyle=en.hit>0?'#ffffff':en.type.body;ctx.beginPath();ctx.ellipse(0,0,21*sc,31*sc,0,0,Math.PI*2);ctx.fill();ctx.fillRect(-16*sc,19*sc,11*sc,24*sc);ctx.fillRect(5*sc,19*sc,11*sc,24*sc);polygon([[-18*sc,-17*sc],[-30*sc,-35*sc],[-8*sc,-25*sc]],en.type.body);polygon([[18*sc,-17*sc],[30*sc,-35*sc],[8*sc,-25*sc]],en.type.body);ctx.shadowBlur=10*sc;ctx.fillStyle=en.type.eyes;ctx.fillRect(-12*sc,-8*sc,7*sc,4*sc);ctx.fillRect(5*sc,-8*sc,7*sc,4*sc);ctx.shadowBlur=0;ctx.fillStyle='#171313';ctx.fillRect(-9*sc,5*sc,18*sc,5*sc);if(en.hp>1){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(-22*sc,-47*sc,44*sc,5*sc);ctx.fillStyle=en.type.name==='BOSS'?'#ff2200':'#d16b4c';ctx.fillRect(-21*sc,-46*sc,Math.min(42,en.hp*8)*sc,3*sc);}ctx.restore();}
function drawPickup(p){const s=pickupScreen(p);if(!s.vis)return;const sc=s.scale;ctx.save();ctx.translate(s.x,s.y);ctx.shadowColor=p.color;ctx.shadowBlur=16*sc;ctx.fillStyle='rgba(12,16,17,.92)';ctx.strokeStyle=p.color;ctx.lineWidth=2*sc;ctx.fillRect(-23*sc,-17*sc,46*sc,34*sc);ctx.strokeRect(-23*sc,-17*sc,46*sc,34*sc);ctx.fillStyle=p.color;if(p.kind==='VEST'){polygon([[-14*sc,-9*sc],[-5*sc,-14*sc],[0,-8*sc],[5*sc,-14*sc],[14*sc,-9*sc],[10*sc,13*sc],[-10*sc,13*sc]],p.color);}else if(p.kind==='MEDKIT'){ctx.fillRect(-4*sc,-12*sc,8*sc,24*sc);ctx.fillRect(-12*sc,-4*sc,24*sc,8*sc);}else if(p.kind==='MINIGUN'){for(let i=-1;i<=1;i++)ctx.fillRect(-15*sc,i*6*sc,27*sc,3*sc);ctx.fillRect(8*sc,-12*sc,6*sc,24*sc);}else{ctx.fillRect(-13*sc,-9*sc,8*sc,18*sc);ctx.fillRect(-2*sc,-9*sc,8*sc,18*sc);ctx.fillRect(9*sc,-9*sc,8*sc,18*sc);}ctx.shadowBlur=0;ctx.fillStyle='#fff';ctx.font='bold '+Math.max(7,Math.floor(8*sc))+'px monospace';ctx.textAlign='center';ctx.fillText(p.label,0,29*sc);ctx.restore();}
function drawWeapon(){const px=280+aim*46,py=334+recoil;ctx.save();ctx.translate(px,py);if(screenShake>0){ctx.translate((Math.random()-.5)*screenShake,(Math.random()-.5)*screenShake);}ctx.fillStyle='#111416';ctx.strokeStyle='#5d6465';ctx.lineWidth=2;if(weapon==='MINIGUN'){polygon([[-55,-6],[-38,-50],[38,-50],[55,-6]],'#2a3032','#788184');ctx.fillStyle='#0e1112';for(let i=-2;i<=2;i++)ctx.fillRect(i*9-4,-84,7,48);ctx.fillStyle='#737d80';ctx.fillRect(-28,-42,56,14);}else{polygon([[-34,-8],[-21,-62],[21,-62],[34,-8]],'#252a2c','#60696b');ctx.fillStyle='#0e1112';ctx.fillRect(-13,-72,26,38);ctx.fillStyle='#747b78';ctx.fillRect(-9,-69,18,7);}if(muzzle>0){ctx.shadowColor='#ffb23f';ctx.shadowBlur=24;const top=weapon==='MINIGUN'?-84:-72;polygon([[0,top],[-18,top-29],[0,top-19],[15,top-34],[10,top-7],[26,top-11]],'#ffd15a');}ctx.restore();}
function drawBar(x,y,w,val,color,label){ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(x,y,w,18);ctx.fillStyle=color;ctx.fillRect(x+2,y+2,(w-4)*Math.max(0,Math.min(100,val))/100,14);ctx.fillStyle='#fff';ctx.font='bold 9px monospace';ctx.textAlign='left';ctx.fillText(label+' '+Math.floor(val)+'%',x+5,y+13);}
function drawHud(){drawBar(10,10,112,health,'#c73a2a','HEALTH');drawBar(10,32,112,armor,'#3a8abf','ARMOR');const ammo=weapon==='MINIGUN'?minigunAmmo:pistolAmmo;ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(428,10,122,40);ctx.fillStyle=weapon==='MINIGUN'?'#ffd15a':'#e8edf0';ctx.font='bold 10px monospace';ctx.textAlign='right';ctx.fillText(weapon+' 🔊',541,25);ctx.font='bold 16px monospace';ctx.fillText('AMMO '+pad(ammo,3),541,44);ctx.textAlign='left';}
function drawMiniMap(){const sc=3.2,ox=258,oy=6;ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillRect(ox-3,oy-3,MAP_SIZE*sc+6,MAP_SIZE*sc+6);for(let y=0;y<MAP_SIZE;y++)for(let x=0;x<MAP_SIZE;x++){if(maze[y]&&maze[y][x]===1){ctx.fillStyle='rgba(140,90,60,.8)';ctx.fillRect(ox+x*sc,oy+y*sc,sc,sc);}}for(const p of pickups){ctx.fillStyle=p.color;ctx.fillRect(ox+p.x*sc-1,oy+p.y*sc-1,2.5,2.5);}for(const e of enemies){ctx.fillStyle=e.type.name==='BOSS'?'#ff0000':'#ff5944';ctx.fillRect(ox+e.x*sc-1,oy+e.y*sc-1,3,3);}ctx.fillStyle=missionKills>=missionGoal?'#53ff9d':'#ff665c';ctx.fillRect(ox+exitCell.x*sc-2,oy+exitCell.y*sc-2,4,4);ctx.fillStyle='#7fffd4';ctx.beginPath();ctx.arc(ox+player.x*sc,oy+player.y*sc,2.6,0,Math.PI*2);ctx.fill();}
function drawCrosshair(){const x=280+aim*190,y=153;ctx.strokeStyle='rgba(255,231,210,.85)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-16,y);ctx.lineTo(x-5,y);ctx.moveTo(x+5,y);ctx.lineTo(x+16,y);ctx.moveTo(x,y-16);ctx.lineTo(x,y-5);ctx.moveTo(x,y+5);ctx.lineTo(x,y+16);ctx.stroke();ctx.fillStyle='rgba(255,91,57,.9)';ctx.shadowColor='#ff5a2a';ctx.shadowBlur=8;ctx.fillRect(x-1.5,y-1.5,3,3);ctx.shadowBlur=0;}
function draw(){ctx.clearRect(0,0,560,320);if(screenShake>0){ctx.save();ctx.translate((Math.random()-.5)*screenShake,(Math.random()-.5)*screenShake);}drawCorridor();drawExit();const ord=enemies.slice().sort((a,b)=>Math.hypot(b.x-player.x,b.y-player.y)-Math.hypot(a.x-player.x,a.y-player.y));for(const e of ord)drawMonster(e);const ordP=pickups.slice().sort((a,b)=>Math.hypot(b.x-player.x,b.y-player.y)-Math.hypot(a.x-player.x,a.y-player.y));for(const p of ordP)drawPickup(p);for(const p of particles){ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=6;ctx.fillRect(p.x,p.y,p.size,p.size);ctx.shadowBlur=0;}ctx.globalAlpha=1;drawCrosshair();drawWeapon();drawHud();drawMiniMap();if(screenShake>0)ctx.restore();if(respawnTimer>0&&playing){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(194,133,172,48);ctx.fillStyle='#fff';ctx.font='bold 15px monospace';ctx.textAlign='center';ctx.fillText('RESPAWN',280,154);ctx.font='10px monospace';ctx.fillText('LIVES '+lives+'/3',280,171);ctx.textAlign='left';}if(damageFlash>0){ctx.fillStyle='rgba(201,35,24,'+(damageFlash/28)+')';ctx.fillRect(0,0,560,320);}}
function loop(t){if(!last)last=t;const dt=Math.min((t-last)/16.67,2.5);last=t;if(playing)update(dt);draw();requestAnimationFrame(loop);}
function manualOverride(){if(!autoWalk)return;autoWalk=false;notice='MANUAL 🔊';updateUI();}
function setHold(n,v,b){keys[n]=v;if(b)b.classList.toggle('pressed',v);}
document.querySelectorAll('[data-hold]').forEach(btn=>{const n=btn.dataset.hold;btn.addEventListener('pointerdown',e=>{e.preventDefault();manualOverride();if(btn.setPointerCapture)btn.setPointerCapture(e.pointerId);setHold(n,true,btn);});const rel=e=>{if(e){e.preventDefault();}setHold(n,false,btn);};btn.addEventListener('pointerup',rel);btn.addEventListener('pointercancel',rel);btn.addEventListener('pointerleave',rel);btn.addEventListener('lostpointercapture',()=>rel());});
startButton.addEventListener('pointerdown',e=>{e.preventDefault();getAudio();missionWon?startNextMission():reset()});
fireButton.addEventListener('pointerdown',e=>{e.preventDefault();if(fireButton.setPointerCapture)fireButton.setPointerCapture(e.pointerId);fireHeld=true;fireButton.classList.add('pressed');getAudio();fire()});
fireButton.addEventListener('pointerup',e=>{e.preventDefault();fireHeld=false;fireButton.classList.remove('pressed')});
fireButton.addEventListener('pointercancel',()=>{fireHeld=false;fireButton.classList.remove('pressed')});
fireButton.addEventListener('pointerleave',()=>{fireHeld=false;fireButton.classList.remove('pressed')});
autoButton.addEventListener('pointerdown',e=>{e.preventDefault();autoWalk=!autoWalk;notice=autoWalk?'AUTO 🔊':'MANUAL 🔊';updateUI();});
soundBtn.addEventListener('pointerdown',e=>{e.preventDefault();soundOn=!soundOn;soundBtn.textContent=soundOn?'🔊 SOUND ON':'🔇 SOUND OFF';soundBtn.classList.toggle('active',soundOn);if(soundOn) getAudio();});
board.addEventListener('pointerdown',e=>{if(e.target===startButton)return;e.preventDefault();const rect=canvas.getBoundingClientRect(),lx=(e.clientX-rect.left)*(canvas.width/rect.width);aim=Math.max(-1,Math.min(1,(lx-280)/190));getAudio();fire();});
document.addEventListener('keydown',e=>{const m={KeyA:'strafeLeft',KeyD:'strafeRight',KeyQ:'turnLeft',ArrowLeft:'turnLeft',KeyE:'turnRight',ArrowRight:'turnRight',KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back'};if(m[e.code]){e.preventDefault();manualOverride();keys[m[e.code]]=true}if(e.code==='Space'||e.code==='KeyF'){e.preventDefault();fireHeld=true;getAudio();fire()}if(e.code==='KeyR'){e.preventDefault();autoWalk=!autoWalk;notice=autoWalk?'AUTO 🔊':'MANUAL 🔊';updateUI()}});
document.addEventListener('keyup',e=>{const m={KeyA:'strafeLeft',KeyD:'strafeRight',KeyQ:'turnLeft',ArrowLeft:'turnLeft',KeyE:'turnRight',ArrowRight:'turnRight',KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back'};if(m[e.code])keys[m[e.code]]=false;if(e.code==='Space'||e.code==='KeyF')fireHeld=false;});
document.addEventListener('pointerup',()=>{fireHeld=false});
generateMaze();player={x:1.5,y:1.5,angle:0};updateUI();draw();requestAnimationFrame(loop);
</script>
`.trim();

async function sendHtmlScene(sock, m, html, responseId, submessageText) {
  const certificateChain = loadCertificateChain();
  const payload = {
    response_id: responseId,
    sections: [{
      view_model: {
        primitive: {
          __typename: 'GenAIaeacdsnwHtmlPrimitive',
          payload: html,
          url: 'https://nexora.dev',
          trusted_sources: ['nexora.dev'],
        },
        __typename: 'GenAISingleLayoutViewModel',
      },
    }],
  };
  await sock.relayMessage(m.from, {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      messageSecret: crypto.randomBytes(32),
      botMetadata: {
        messageDisclaimerText: submessageText,
        botResponseId: crypto.randomUUID(),
        ...(certificateChain.length
          ? {
              verificationMetadata: {
                proofs: [{
                  version: 1,
                  useCase: 1,
                  signature: VERIFICATION_SIGNATURE,
                  certificateChain,
                }],
              },
            }
          : {}),
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{ messageType: 2, messageText: submessageText }],
          unifiedResponse: { data: Buffer.from(JSON.stringify(payload)).toString('base64') },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
            forwardOrigin: 4,
          },
        },
      },
    },
  }, {});
}

export default {
  name: 'doom2',
  aliases: ['doomstrike2'],
  category: 'games',
  description: TEXT.description,
  cooldown: 3000,
  execute: async ({ m, sock }) => {
    try {
      await sendHtmlScene(sock, m, DOOM_HTML, 'doom-strike-nexora-2026', 'NEXORA MD • DOOM STRIKE SOUND ULTRA - BY MOONSON');
    } catch (err) {
      console.warn('[doom2] relay failed, plain fallback:', err.message);
      await m.reply(TEXT.doomStrikeInteractiveGame);
    }
  },
};
