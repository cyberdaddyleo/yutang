// The life of the tank, with no drawing in it: where each fish is going, who is hungry,
// who has taken to whom. Positions are world units (x centred, y down from the top of the
// screen); every fish keeps to its own depth lane `d` (0 at the glass .. 1 at the back).
import {MAX_FISH} from './catalog.js';

export const FISH_LEN=1.12;                // body length of a grown fish of size 1
export const HUNGER_SECONDS=4*3600;        // a full fish is hungry again after this long
export const GROW_PER_PELLET=.035;         // about thirty meals from fry to grown
export const FRIEND_AT=90;                 // seconds of company (more when fed, much more when sharing a meal)
export const MATE_AT=300;
export const COURT_SECONDS=420;
export const FRY_COOLDOWN_MS=25*60*1000;
export const MAX_FRY_PER_PAIR=3;
export const NEAR=2.4;
const PELLET_REST=22,TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export const TEMPER=Object.freeze({
 lively:{cruise:[1.0,1.55],band:[.06,.9],agility:2.6,notice:9,roam:9},
 calm:{cruise:[.45,.8],band:[.22,.78],agility:1.7,notice:6,roam:5},
 shy:{cruise:[.5,.9],band:[.5,.96],agility:2.1,notice:4.5,roam:3.5},
});
export const fishScale=rec=>clamp(rec.size,.4,1.8)*(.42+.58*clamp(rec.growth,0,1));
/** A long thin drawing is given a little more length and a round one a little less, so every fish has about the same presence. */
export const fishShape=rec=>rec.w>0&&rec.h>0?clamp(Math.sqrt(rec.w/rec.h/1.8),.88,1.24):1;
export const fishLength=rec=>FISH_LEN*fishScale(rec)*fishShape(rec);
export const isAdult=rec=>rec.growth>=.9;
export const bondKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
export function isKin(a,b){
 const pa=a.parents||[],pb=b.parents||[];
 return pa.includes(b.id)||pb.includes(a.id)||pa.some(p=>pb.includes(p));
}

export class TankSim{
 constructor({rng=Math.random,bonds=[]}={}){
  this.rng=rng;this.fish=[];this.pellets=[];this.events=[];this.clock=0;this.bondClock=0;this.serial=0;
  this.bonds=new Map();for(const b of bonds)this.bonds.set(bondKey(b.a,b.b),{...b});
 }
 get(id){return this.fish.find(f=>f.id===id)}
 /** Put a fish (a saved record) in the water. `drop` lets it sink in from the surface. */
 add(rec,world,{x,y,drop=false}={}){
  const r=this.rng,len=fishLength(rec),floor=world.floor(0,rec.d);
  const px=x??(r()*2-1)*(world.halfW-1.2),py=drop?world.top-.3:y??world.top+.8+r()*Math.max(.5,floor-world.top-1.8);
  const dir=r()<.5?1:-1,yaw=dir>0?0:Math.PI;
  const f={id:rec.id,rec,x:clamp(px,-world.halfW+len,world.halfW-len),y:py,vx:0,vy:drop?1.6:0,dir,yaw,yawGoal:yaw,yawTail:yaw,phase:r()*TAU,amp:.3,pitch:0,look:0,
   tx:px,ty:py,timer:0,state:drop?'enter':'wander',stateT:0,vigor:r(),seed:r()*100,tagUntil:-1,heart:-1,ate:-99,pellet:null,blink:2+r()*4};
  if(drop){f.tx=f.x;f.ty=world.top+1.6+r()*1.5}
  this.fish.push(f);return f;
 }
 remove(id){
  this.fish=this.fish.filter(f=>f.id!==id);
  for(const [key,b] of this.bonds)if(b.a===id||b.b===id)this.bonds.delete(key);
 }
 feed(x,y,d,count=5,world){
  const r=this.rng;
  for(let i=0;i<count&&this.pellets.length<48;i++){
   const px=clamp(x+(r()-.5)*.9,-world.halfW+.2,world.halfW-.2);
   this.pellets.push({id:++this.serial,x:px,y:Math.max(world.top,y+(r()-.5)*.35),d:clamp(d+(r()-.5)*.2,0,1),vy:.42+r()*.22,t:0,seed:r()*10,landed:false,rest:0,eaten:false});
  }
 }
 /** The fish under a point (front-most first), or null. */
 at(x,y){
  let best=null;
  for(const f of this.fish){const len=fishLength(f.rec);if(Math.abs(x-f.x)<len*.56&&Math.abs(y-f.y)<Math.max(.22,len*.3)&&(!best||f.rec.d<best.rec.d))best=f}
  return best;
 }
 /** A tapped fish turns to look at you, and shows its name for a while. */
 notice(id){const f=this.get(id);if(!f)return null;f.state='look';f.stateT=0;f.tagUntil=this.clock+5;return f}
 mateOf(id){for(const b of this.bonds.values())if(b.kind==='mate'&&(b.a===id||b.b===id))return b.a===id?b.b:b.a;return null}
 friendsOf(id){const out=[];for(const b of this.bonds.values())if((b.kind==='friend'||b.kind==='mate')&&(b.a===id||b.b===id))out.push(b.a===id?b.b:b.a);return out}
 bondList(){return [...this.bonds.values()].filter(b=>b.kind!=='none'||b.affinity>1).map(b=>({a:b.a,b:b.b,kind:b.kind,affinity:Math.round(b.affinity*10)/10,court:Math.round(b.court||0),fry:b.fry||0,lastFryAt:b.lastFryAt||0,since:b.since||0}))}

 wander(f,world){f.state='wander';f.stateT=0;f.pellet=null;this.pickTarget(f,world)}
 pickTarget(f,world){
  const r=this.rng,rec=f.rec,T=TEMPER[rec.temper]||TEMPER.calm,len=fishLength(rec);
  const top=world.top+len*.3+.15;let x,y;
  const company=rec.growth<.5&&rec.parents?rec.parents.map(id=>this.get(id)).filter(Boolean):[];
  const mate=this.get(this.mateOf(f.id)),friends=this.friendsOf(f.id).map(id=>this.get(id)).filter(Boolean);
  const lead=company.length&&r()<.75?company[Math.floor(r()*company.length)]:mate&&r()<.7?mate:friends.length&&r()<.42?friends[Math.floor(r()*friends.length)]:null;
  if(lead){x=lead.x+(r()-.5)*1.6-lead.dir*.5;y=lead.y+(r()-.5)*.9}
  else if(rec.temper==='shy'&&world.anchors?.length&&r()<.8){const a=world.anchors[Math.floor(r()*world.anchors.length)];x=a.x+(r()-.5)*1.8;y=a.y-r()*1.1}
  else{
   x=f.x+(r()-.5)*2*T.roam;
   const floor=world.floor(clamp(x,-world.halfW,world.halfW),rec.d)-len*.4,span=Math.max(.2,floor-top);
   y=top+span*(T.band[0]+(T.band[1]-T.band[0])*r());
   if(world.night)y=floor-r()*Math.min(1.2,span*.3);
   else if(rec.satiety<.2&&r()<.7)y=top+r()*Math.min(1.6,span*.3);
  }
  const edge=len*.6+.2;x=clamp(x,-world.halfW+edge,world.halfW-edge);
  const floor=world.floor(x,rec.d)-len*.32;
  f.tx=x;f.ty=clamp(y,top,Math.max(top,floor));f.timer=(world.night?7:3)+r()*5;
 }

 update(dt,world){
  if(!(dt>0))return;
  const rush=world.rush||1;this.clock+=dt;
  for(const p of this.pellets){
   if(p.landed){p.rest+=dt;continue}
   p.t+=dt;p.y+=p.vy*dt;p.x+=Math.sin(p.t*2.1+p.seed)*.1*dt;
   const floor=world.floor(p.x,p.d)-.05;if(p.y>=floor){p.y=floor;p.landed=true}
  }
  this.pellets=this.pellets.filter(p=>!p.eaten&&p.rest<PELLET_REST);
  for(const f of this.fish)this.step(f,dt,world,rush);
  this.separate(dt);
  this.bondClock+=dt;if(this.bondClock>=.5){this.bondTick(this.bondClock*rush,world);this.bondClock=0}
 }

 step(f,dt,world,rush){
  const rec=f.rec,T=TEMPER[rec.temper]||TEMPER.calm,len=fishLength(rec),night=!!world.night;
  rec.satiety=Math.max(0,rec.satiety-dt*rush/HUNGER_SECONDS);f.stateT+=dt;
  if(f.state==='enter'){if(f.stateT>1.5||Math.abs(f.ty-f.y)<.3)this.wander(f,world)}
  else if(f.state==='look'){if(f.stateT>1.8)this.wander(f,world)}
  else{
   let best=null,bd=Infinity;
   if(rec.satiety<.985){const reach=(rec.satiety<.3?99:T.notice)*(night?.6:1);for(const p of this.pellets){if(p.eaten)continue;const d=Math.hypot(p.x-f.x,(p.y-f.y)*1.3);if(d<reach&&d<bd){bd=d;best=p}}}
   if(best){f.state='feed';f.pellet=best;f.tx=best.x;f.ty=Math.min(best.y,world.floor(best.x,rec.d)-len*.25)}
   else if(f.state==='feed')this.wander(f,world);
  }
  if(f.state==='wander'){f.timer-=dt;if(f.timer<=0||Math.hypot(f.tx-f.x,f.ty-f.y)<.3)this.pickTarget(f,world)}

  let cruise=(T.cruise[0]+(T.cruise[1]-T.cruise[0])*f.vigor)*(.7+.3*Math.min(1,len/FISH_LEN));
  if(night&&f.state==='wander')cruise*=.36;if(world.calm)cruise*=.7;
  if(f.state==='feed')cruise=Math.max(cruise*1.9,1.6)*(world.calm?.8:1);else if(f.state==='look')cruise=.04;else if(f.state==='enter')cruise=1.5;
  const dx=f.tx-f.x,dy=f.ty-f.y,dist=Math.hypot(dx,dy)||1e-6,arrive=Math.min(1,dist/.7);
  const k=1-Math.exp(-dt*T.agility);
  f.vx+=(dx/dist*cruise*arrive-f.vx)*k;f.vy+=(dy/dist*cruise*arrive*.75-f.vy)*k;
  f.x+=f.vx*dt;f.y+=f.vy*dt;
  const minX=-world.halfW+len*.55,maxX=world.halfW-len*.55;
  if(f.x<minX){f.x=minX;f.vx=Math.max(0,f.vx);if(f.tx<minX+.4)f.tx=minX+1+this.rng()*2}
  else if(f.x>maxX){f.x=maxX;f.vx=Math.min(0,f.vx);if(f.tx>maxX-.4)f.tx=maxX-1-this.rng()*2}
  const top=world.top+len*.22,bottom=world.floor(f.x,rec.d)-len*.26;
  if(f.y<top&&f.state!=='enter'){f.y=top;f.vy=Math.max(0,f.vy)}
  if(f.y>bottom){f.y=bottom;f.vy=Math.min(0,f.vy);if(f.ty>bottom)f.ty=bottom-.15}

  const speed=Math.hypot(f.vx,f.vy);
  if(Math.abs(f.vx)>.09&&Math.abs(dx)>.22){const nd=f.vx>0?1:-1;if(nd!==f.dir){f.dir=nd;f.yawGoal+=(this.rng()<.64?1:-1)*Math.PI}}
  f.yaw+=(f.yawGoal-f.yaw)*(1-Math.exp(-dt*6.2));f.yawTail+=(f.yaw-f.yawTail)*(1-Math.exp(-dt*3));
  if(Math.abs(f.yawGoal)>=4*Math.PI){const turns=Math.trunc(f.yawGoal/TAU)*TAU;f.yawGoal-=turns;f.yaw-=turns;f.yawTail-=turns}
  const lookTo=f.state==='look'?1:rec.satiety<.18&&f.state==='wander'?.35:0;
  f.look+=(lookTo-f.look)*(1-Math.exp(-dt*5));
  f.phase=(f.phase+dt*(2.1+6.2*Math.min(1,speed/1.6))*(night?.7:1))%TAU;
  f.amp+=(.2+.4*Math.min(1,speed/1.5)-f.amp)*(1-Math.exp(-dt*5));
  f.pitch+=(clamp(Math.atan2(f.vy,Math.max(.3,Math.abs(f.vx)))*.75,-.5,.5)-f.pitch)*(1-Math.exp(-dt*4));
  f.blink-=dt;if(f.blink<-.14)f.blink=2.5+this.rng()*5;

  const p=f.pellet;
  if(f.state==='feed'&&p&&!p.eaten&&Math.hypot(p.x-f.x,p.y-f.y)<.14+len*.46){
   p.eaten=true;f.pellet=null;const grown=isAdult(rec);
   rec.satiety=Math.min(1,rec.satiety+.14);rec.growth=Math.min(1,rec.growth+GROW_PER_PELLET);rec.fed=(rec.fed||0)+1;f.ate=this.clock;
   this.events.push({type:'ate',id:f.id,x:p.x,y:p.y});
   if(!grown&&isAdult(rec))this.events.push({type:'grown',id:f.id});
  }
 }

 separate(dt){
  const fish=this.fish;
  for(let i=0;i<fish.length;i++)for(let j=i+1;j<fish.length;j++){
   const a=fish[i],b=fish[j];if(Math.abs(a.rec.d-b.rec.d)>.3)continue;
   const dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy*1.6)||1e-6,min=(fishLength(a.rec)+fishLength(b.rec))*.36+.12;
   if(dist>=min)continue;
   const push=(min-dist)/min*2.2*dt,nx=dx/dist,ny=dy/dist;
   a.vx-=nx*push;a.vy-=ny*push;b.vx+=nx*push;b.vy+=ny*push;
  }
 }

 /** Company turns into friendship, friendship (for two grown, unattached, unrelated fish) into a pair, a contented pair into a fry. */
 bondTick(elapsed,world){
  const fish=this.fish,now=world.now??Date.now();
  for(let i=0;i<fish.length;i++)for(let j=i+1;j<fish.length;j++){
   const a=fish[i],b=fish[j],key=bondKey(a.id,b.id);let bond=this.bonds.get(key);
   const near=Math.hypot(a.x-b.x,a.y-b.y)<NEAR;
   if(!near){if(bond&&bond.kind==='none')bond.affinity=Math.max(0,bond.affinity-elapsed*.04);continue}
   if(!bond){bond={a:a.id,b:b.id,affinity:0,kind:isKin(a.rec,b.rec)?'kin':'none',court:0,fry:0,lastFryAt:0,since:0};this.bonds.set(key,bond)}
   if(bond.kind==='kin')continue;
   const fed=a.rec.satiety>.4&&b.rec.satiety>.4?1.5:1,shared=Math.abs(a.ate-b.ate)<4&&this.clock-Math.max(a.ate,b.ate)<6?3:1;
   bond.affinity+=elapsed*fed*shared;
   if(bond.kind==='none'&&bond.affinity>=FRIEND_AT){bond.kind='friend';bond.since=now;a.heart=b.heart=this.clock;this.events.push({type:'friend',a:a.id,b:b.id})}
   if(bond.kind==='friend'&&bond.affinity>=MATE_AT&&isAdult(a.rec)&&isAdult(b.rec)&&!this.mateOf(a.id)&&!this.mateOf(b.id)){bond.kind='mate';bond.since=now;a.heart=b.heart=this.clock;this.events.push({type:'mate',a:a.id,b:b.id})}
   if(bond.kind==='mate'&&a.rec.satiety>.45&&b.rec.satiety>.45){
    bond.court+=elapsed;
    if(this.clock-Math.max(a.heart,b.heart)>24){a.heart=b.heart=this.clock}
    const rush=world.rush||1;
    if(bond.court>=COURT_SECONDS&&fish.length<MAX_FISH&&bond.fry<MAX_FRY_PER_PAIR&&now-bond.lastFryAt>=FRY_COOLDOWN_MS/rush){
     bond.court=0;bond.fry++;bond.lastFryAt=now;a.heart=b.heart=this.clock;
     this.events.push({type:'spawn',a:a.id,b:b.id,x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:(a.rec.d+b.rec.d)/2});
    }
   }
  }
 }
}
