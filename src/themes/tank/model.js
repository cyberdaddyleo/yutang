// What the tank remembers: the scape, the fish, their bonds, a few preferences.
// Saved values are untrusted (hand-edited or from an older build), so everything is rebuilt field by field.
import {SCENERY,PLANTS,SUBSTRATES,WATERS,BACKDROPS,EYES,TEMPERS,STARTERS,MAX_FISH,MAX_ITEMS,PRESETS,itemName} from './catalog.js';
import {presetItems} from './presets.js';
import {fitItem} from './geometry.js';
import {TankSim,HUNGER_SECONDS,bondKey,isAdult} from './sim.js';
import {cleanName,randomName,fryName} from './names.js';

const clone=v=>structuredClone(v),record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const finite=(v,d)=>Number.isFinite(v)?v:d,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const text=(v,n)=>[...String(typeof v==='string'?v:'').trim()].slice(0,n).join('');
const pick=(v,list,d)=>list.includes(v)?v:d;
const LANES=[.14,.3,.46,.62,.78,.9];
export const DEFAULT_SETTINGS=Object.freeze({shafts:true,bubbles:true,drift:true,tags:false,reducedMotion:false});

function cleanEye(e){
 if(!record(e))return null;const style=pick(e.style,EYES.map(x=>x.id),'dot');
 return {x:clamp(finite(e.x,.8),0,1),y:clamp(finite(e.y,.4),0,1),r:clamp(finite(e.r,.08),.02,.3),style};
}
function cleanItems(raw){
 const seen=new Set(),out=[];
 for(const [n,i] of (Array.isArray(raw)?raw:[]).entries()){
  if(out.length>=MAX_ITEMS||!record(i)||!(Object.hasOwn(SCENERY,i.kind)||Object.hasOwn(PLANTS,i.kind)))continue;
  let id=text(i.id,60)||'it-'+n;if(seen.has(id))id+='-'+n;seen.add(id);
  out.push({id,kind:i.kind,...(({x,d,lift,scale,flip})=>({x,d,lift,scale,flip}))(fitItem({kind:i.kind,x:i.x,d:i.d,lift:i.lift,scale:i.scale,flip:i.flip})),seed:Math.abs(Math.round(finite(i.seed,n*131+7)))%100000});
 }
 return out;
}
function starterFish(now){
 return STARTERS.map((s,i)=>({id:'starter-'+s.key,name:s.name,temper:s.temper,size:s.size,growth:1,satiety:.62,d:LANES[(i*2+1)%LANES.length],eye:{...s.eye},src:'asset:'+s.sprite,w:0,h:0,parents:null,bornAt:now,fed:0,starter:true}));
}
function cleanFish(raw,now){
 const seen=new Set(),out=[];
 for(const [n,f] of (Array.isArray(raw)?raw:[]).entries()){
  if(out.length>=MAX_FISH||!record(f))continue;
  const id=text(f.id,60);if(!id||seen.has(id))continue;
  const src=typeof f.src==='string'&&(f.src==='store'||/^asset:assets\/tank\/fish\/[a-z0-9-]+\.webp$/.test(f.src))?f.src:'store';
  seen.add(id);
  out.push({id,name:cleanName(f.name),temper:pick(f.temper,TEMPERS.map(t=>t.id),'calm'),size:clamp(finite(f.size,1),.5,1.6),growth:clamp(finite(f.growth,1),0,1),
   satiety:clamp(finite(f.satiety,.6),0,1),d:clamp(finite(f.d,LANES[n%LANES.length]),.05,.95),eye:cleanEye(f.eye),src,w:Math.max(0,Math.round(finite(f.w,0))),h:Math.max(0,Math.round(finite(f.h,0))),
   parents:Array.isArray(f.parents)&&f.parents.length===2&&f.parents.every(p=>typeof p==='string')?f.parents.map(p=>text(p,60)):null,
   bornAt:Math.min(now,Math.max(0,finite(f.bornAt,now))),fed:Math.max(0,Math.round(finite(f.fed,0))),starter:!!f.starter});
 }
 return out;
}
function cleanBonds(raw,fish,now){
 const ids=new Set(fish.map(f=>f.id)),seen=new Set(),out=[],mated=new Set();
 for(const b of Array.isArray(raw)?raw:[]){
  if(!record(b)||!ids.has(b.a)||!ids.has(b.b)||b.a===b.b)continue;const key=bondKey(b.a,b.b);if(seen.has(key))continue;seen.add(key);
  let kind=pick(b.kind,['none','friend','mate','kin'],'none');
  if(kind==='mate'){if(mated.has(b.a)||mated.has(b.b))kind='friend';else{mated.add(b.a);mated.add(b.b)}}
  out.push({a:b.a,b:b.b,kind,affinity:clamp(finite(b.affinity,0),0,1e6),court:clamp(finite(b.court,0),0,1e6),fry:clamp(Math.round(finite(b.fry,0)),0,99),
   lastFryAt:Math.min(now,Math.max(0,finite(b.lastFryAt,0))),since:Math.min(now,Math.max(0,finite(b.since,0)))});
 }
 return out;
}
export function cleanSettings(st){
 st=record(st)?st:{};
 return {shafts:st.shafts!==false,bubbles:st.bubbles!==false,drift:st.drift!==false,tags:!!st.tags,reducedMotion:!!st.reducedMotion};
}
export function sanitize(saved,now=Date.now()){
 const s=record(saved)?saved:{},fresh=s.initialized!==true,scape=record(s.scape)?s.scape:{},first=PRESETS[0];
 const fish=fresh?starterFish(now):cleanFish(s.fish,now),stats=record(s.stats)?s.stats:{};
 const away=fresh?0:Math.max(0,now-finite(s.lastSeen,now))/1000;
 for(const f of fish)f.satiety=Math.max(Math.min(f.satiety,.12),f.satiety-away/HUNGER_SECONDS);   // back after a long while: hungry, never worse
 return {version:1,initialized:true,serial:clamp(Math.round(finite(s.serial,10)),10,1e9),
  scape:{substrate:pick(scape.substrate,SUBSTRATES.map(x=>x.id),first.substrate),water:pick(scape.water,WATERS.map(x=>x.id),first.water),backdrop:pick(scape.backdrop,BACKDROPS.map(x=>x.id),first.backdrop),
   items:fresh?presetItems(first.id):cleanItems(scape.items)},
  fish,bonds:cleanBonds(s.bonds,fish,now),
  settings:{...DEFAULT_SETTINGS},   // no panel sets these any more (the 光阴 panel is gone), so an old save cannot leave the tank stuck without light or bubbles
  stats:{fed:Math.max(0,Math.round(finite(stats.fed,0))),born:Math.max(0,Math.round(finite(stats.born,0))),drawn:Math.max(0,Math.round(finite(stats.drawn,0)))},lastSeen:now};
}

export class TankModel{
 constructor(saved,now=Date.now(),rng=Math.random){
  this.state=sanitize(saved,now);this.rng=rng;this.sim=new TankSim({rng,bonds:this.state.bonds});
  this.undoStack=[];this.tool=null;this.selectedId=null;this.events=[];this.placed=false;
 }
 id(prefix){return prefix+'-'+Date.now().toString(36)+'-'+(++this.state.serial)}
 snapshot(now=Date.now()){this.state.bonds=this.sim.bondList();this.state.lastSeen=now;return clone(this.state)}
 /** Fish enter the water once the stage has a size. */
 populate(world){if(this.placed)return;this.placed=true;for(const rec of this.state.fish)this.sim.add(rec,world)}
 lane(){const used=LANES.map(l=>this.state.fish.filter(f=>Math.abs(f.d-l)<.08).length),min=Math.min(...used),free=LANES.filter((_,i)=>used[i]===min);return free[Math.floor(this.rng()*free.length)]+(this.rng()-.5)*.05}
 item(id){return this.state.scape.items.find(i=>i.id===id)}
 fish(id){return this.state.fish.find(f=>f.id===id)}
 remember(){this.undoStack.push(clone(this.state.scape));if(this.undoStack.length>24)this.undoStack.shift()}

 tick(dt,world){
  this.populate(world);this.sim.update(dt,world);
  let dirty=false;
  for(const e of this.sim.events.splice(0)){
   // life events (friends, pairs, growing up) happen quietly: no messages, only the hearts in the tank and the album
   if(e.type==='ate'){this.state.stats.fed++;dirty=true}
   if(e.type!=='ate')dirty=true;
   this.events.push(e);
  }
  return dirty;
 }

 view(){
  const s=this.state,bonds=this.sim.bondList(),pairs=bonds.filter(b=>b.kind==='friend'||b.kind==='mate');
  return {scape:s.scape,settings:s.settings,stats:s.stats,tool:this.tool,selectedId:this.selectedId,canUndo:this.undoStack.length>0,
   fish:s.fish.map(f=>({...f,adult:isAdult(f),friends:pairs.filter(b=>b.kind==='friend'&&(b.a===f.id||b.b===f.id)).map(b=>b.a===f.id?b.b:b.a),mate:this.sim.mateOf(f.id)})),
   counts:{fish:s.fish.length,drawn:s.fish.filter(f=>!f.starter&&!f.parents).length,pairs:pairs.length,mates:bonds.filter(b=>b.kind==='mate').length,fry:s.fish.filter(f=>f.parents).length,items:s.scape.items.length},
   full:s.fish.length>=MAX_FISH,itemsFull:s.scape.items.length>=MAX_ITEMS};
 }

 command(action,payload){
  const s=this.state,scape=s.scape,ok=(extra={})=>({ok:true,...extra}),no=message=>({ok:false,message});
  switch(action){
   case 'tool':this.tool=payload||null;if(!payload)this.selectedId=null;return ok();
   case 'cancel':this.tool=null;this.selectedId=null;return ok();
   case 'select':this.selectedId=this.item(payload)?payload:null;return ok();
   case 'place':{
    if(scape.items.length>=MAX_ITEMS)return no(`缸里最多摆 ${MAX_ITEMS} 件，先移走一件吧。`);
    if(!(Object.hasOwn(SCENERY,payload?.kind)||Object.hasOwn(PLANTS,payload.kind)))return no('这件摆设暂时放不了。');
    this.remember();const lim=SCENERY[payload.kind]||PLANTS[payload.kind];
    const item={id:this.id('it'),kind:payload.kind,...fitItem({kind:payload.kind,x:payload.x,d:payload.d,lift:payload.lift,scale:payload.scale??lim.size??1,flip:payload.flip}),seed:Math.floor(this.rng()*99991)};
    scape.items.push(item);this.selectedId=item.id;this.tool='arrange';return ok({id:item.id,message:`${itemName(item.kind)}放好了，拖动可以再挪。`});
   }
   case 'move':{const item=this.item(payload?.id);if(!item)return no();this.remember();Object.assign(item,fitItem({...item,x:payload.x,d:payload.d,lift:payload.lift}));return ok()}
   case 'scale':{const item=this.item(payload?.id);if(!item)return no();if(!payload.silent)this.remember();Object.assign(item,fitItem({...item,scale:payload.scale}));return ok()}
   case 'flip':{const item=this.item(payload);if(!item)return no();this.remember();item.flip=!item.flip;return ok()}
   case 'remove':{const item=this.item(payload);if(!item)return no();this.remember();scape.items=scape.items.filter(i=>i.id!==payload);if(this.selectedId===payload)this.selectedId=null;return ok({message:`${itemName(item.kind)}收起来了，可以撤销。`})}
   case 'preset':{const p=PRESETS.find(x=>x.id===payload);if(!p)return no();this.remember();Object.assign(scape,{substrate:p.substrate,water:p.water,backdrop:p.backdrop,items:presetItems(p.id)});this.selectedId=null;return ok({message:`换成「${p.name}」了，可以撤销。`})}
   case 'clearScape':this.remember();scape.items=[];this.selectedId=null;return ok({message:'缸里清空了，从一块石头开始吧。可以撤销。'});
   case 'substrate':if(!SUBSTRATES.some(x=>x.id===payload))return no();this.remember();scape.substrate=payload;return ok();
   case 'water':if(!WATERS.some(x=>x.id===payload))return no();this.remember();scape.water=payload;return ok();
   case 'backdrop':if(!BACKDROPS.some(x=>x.id===payload))return no();this.remember();scape.backdrop=payload;return ok();
   case 'undo':{const prev=this.undoStack.pop();if(!prev)return no();s.scape=prev;if(!this.item(this.selectedId))this.selectedId=null;return ok()}
   case 'settings':s.settings=cleanSettings({...s.settings,...(record(payload)?payload:{})});return ok();
   case 'addFish':{
    if(s.fish.length>=MAX_FISH)return no(`缸里已经有 ${MAX_FISH} 尾鱼了，先放生一尾再添新的。`);
    const p=record(payload)?payload:{},taken=s.fish.map(f=>f.name);
    const [rec]=cleanFish([{id:this.id('fish'),name:text(p.name,20)||(p.parents?fryName(this.fish(p.parents[0])?.name,this.fish(p.parents[1])?.name,taken,this.rng):randomName(taken,this.rng)),
     temper:p.temper,size:p.size,growth:p.parents?0:finite(p.growth,.7),satiety:.55,d:finite(p.d,this.lane()),eye:p.eye,src:'store',w:p.w,h:p.h,parents:p.parents||null,bornAt:Date.now(),fed:0}],Date.now());
    if(!rec)return no('这尾鱼没能入缸，再试一次。');
    s.fish.push(rec);if(rec.parents)s.stats.born++;else s.stats.drawn++;
    return ok({id:rec.id,rec,...(rec.parents?{}:{message:`${rec.name}入缸了。`})});
   }
   case 'updateFish':{
    const rec=this.fish(payload?.id);if(!rec)return no();
    const [next]=cleanFish([{...rec,...payload,id:rec.id,src:rec.src==='store'||payload.redrawn?'store':rec.src,parents:rec.parents,bornAt:rec.bornAt,growth:rec.growth,satiety:rec.satiety}],Date.now());
    if(payload.redrawn)next.starter=false;
    Object.assign(rec,next);return ok({rec});
   }
   case 'removeFish':{const rec=this.fish(payload);if(!rec)return no();s.fish=s.fish.filter(f=>f.id!==payload);this.sim.remove(payload);return ok({rec,message:`${rec.name}放生了，愿它去往大江大湖。`})}
   default:return no();
  }
 }
}
