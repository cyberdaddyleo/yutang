// Draws the tank: water, light, the sand bed, scenery and plants back to front with the
// fish swimming between them, then bubbles, drifting petals, the surface and the lamp glow.
import {TANK_ART,TANK_FLOOR} from './art-manifest.js';
import {SCENERY,PLANTS,WATERS} from './catalog.js';
import {layout,itemBox,itemFoot,drawOrder,itemHit,SURFACE_Y,depthToFloor,groundToScreen} from './geometry.js';
import {fishLength} from './sim.js';
import {drawSwimmer,fishPose} from './fish-draw.js';
import {paintPlant,swayOffset,seeded,blend} from './plants.js';

const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const SERIF='"Songti SC","STSong","Noto Serif SC",serif';
const LIGHT={sunny:1,cloudy:.72,rainy:.55,snowy:.78,stormy:.45,foggy:.62};
const DRIFT={spring:{colors:['#f6c1cf','#fbdde4','#f29bb4'],shape:'petal',count:16},summer:{colors:['#9fd28a','#7fbf74'],shape:'petal',count:6},
 autumn:{colors:['#e9b440','#d9792b','#c94c34','#f1cf6a'],shape:'leaf',count:14},winter:{colors:['#ffffff','#f3f6f8','#f7dfe6'],shape:'petal',count:10}};
const make=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
/** A coarse map of where a painted picture is not empty, grown by one cell so thin stems are easy to pick up. */
function alphaGrid(canvas){
 try{
  const w=Math.max(4,Math.min(72,Math.round(canvas.width/7))),h=Math.max(4,Math.min(200,Math.round(canvas.height/7))),c=make(w,h),x=c.getContext('2d',{willReadFrequently:true});
  x.drawImage(canvas,0,0,w,h);const a=x.getImageData(0,0,w,h).data,solid=new Uint8Array(w*h),cells=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++)solid[i]=a[i*4+3]>10?1:0;
  for(let y=0;y<h;y++)for(let i=0;i<w;i++){let on=0;for(let dy=-1;dy<=1&&!on;dy++)for(let dx=-1;dx<=1;dx++){const yy=y+dy,xx=i+dx;if(yy>=0&&yy<h&&xx>=0&&xx<w&&solid[yy*w+xx]){on=1;break}}cells[y*w+i]=on}
  return {w,h,cells};
 }catch{return null}
}

export class TankRenderer{
 constructor(canvas,onAsset=()=>{},base=''){
  this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.onAsset=onAsset;this.base=base;
  this.images=new Map();this.plants=new Map();this.tinted=new Map();
  this.scale=1;this.L=layout(1280,720);this.nightF=0;this.last=0;this.failed=new Set();
  this.bubbles=[];this.drift=[];this.motes=[];this.effects=[];this.rand=seeded(20261130);
  this.ui={arrange:false,selectedId:null,ghost:null,drag:null,drops:new Map()};
 }
 destroy(){this.images.clear();this.plants.clear();this.tinted.clear()}
 resize(width,height,scale){
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h}
  if(Math.abs(this.L.u-height/9.2)>1e-6||this.scale!==scale){this.plants.clear();this.tinted.clear()}
  this.scale=scale;this.L=layout(width,height);this.motes=[];
 }
 stats(){return {width:this.canvas.width,height:this.canvas.height,plants:this.plants.size,images:this.images.size}}
 /** CSS pixels -> world units. */
 world(px,py){return {x:(px-this.L.width/2)/this.L.u,y:py/this.L.u}}
 /** The front-most thing drawn at a point. Plants answer from their own painted shape, so a lotus does not shield what stands behind its thin stems. */
 hit(items,px,py){const order=drawOrder(items);for(let i=order.length-1;i>=0;i--){const it=order[i];if(PLANTS[it.kind]?this.plantHit(it,px,py):itemHit(this.L,it,px,py))return it}return null}
 plantHit(item,px,py){
  const L=this.L,box=itemBox(L,item);if(px<box.x-L.u*.3||px>box.x+box.w+L.u*.3||py<box.y-L.u*.3||py>box.y+box.h+L.u*.3)return false;
  const p=this.plantSprite(item,box);if(!p)return itemHit(L,item,px,py);
  if(p.mask===undefined)p.mask=alphaGrid(p.canvas);
  if(!p.mask)return itemHit(L,item,px,py);
  const k=1/this.scale,u=((px-box.foot.x)*(item.flip?-1:1)+p.rootX*k)/(p.width*k),v=(py-box.foot.y+p.rootY*k)/(p.height*k),m=p.mask;
  return u>=0&&u<1&&v>=0&&v<1&&m.cells[Math.floor(v*m.h)*m.w+Math.floor(u*m.w)]===1;
 }
 image(path){
  let e=this.images.get(path);
  if(!e){
   e={img:new Image(),ready:false};e.img.decoding='async';
   e.img.onload=()=>{e.ready=true;this.onAsset()};e.img.onerror=()=>{if(!this.failed.has(path)){this.failed.add(path);this.onAsset('有一件布景素材没有载入，请重新进入这个主题。')}};
   e.img.src=this.base+path;this.images.set(path,e);
  }
  return e.ready?e.img:null;
 }
 effect(type,x,y,extra={}){this.effects.push({type,x,y,t:0,...extra});if(this.effects.length>40)this.effects.shift()}

 // ------------------------------------------------------------------ frame
 draw(model,sprites,env,options,time){
  const ctx=this.ctx,L=this.L,s=model.state,W=L.width,H=L.height,u=L.u;
  const dt=clamp(time-this.last,0,.1);this.last=time;
  const still=!!options.paused,calm=!!(options.reducedMotion||s.settings.reducedMotion);
  const night=!!env.night;this.nightF+=((night?1:0)-this.nightF)*(still?1:1-Math.exp(-dt*1.4));if(Math.abs(this.nightF-(night?1:0))<.004)this.nightF=night?1:0;
  const water=WATERS.find(w=>w.id===s.scape.water)||WATERS[0],nf=this.nightF;
  const light=mix(LIGHT[env.weather]??1,.42,nf),t=time*(calm?.55:1);
  ctx.setTransform(this.scale,0,0,this.scale,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';

  // water column
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,blend(water.day[0],water.night[0],nf));g.addColorStop(.52,blend(water.day[1],water.night[1],nf));g.addColorStop(1,blend(water.day[2],water.night[2],nf));
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  this.backdrop(ctx,s.scape.backdrop,water,nf,t);
  // the far end of the bed is lost in the water
  const haze=ctx.createLinearGradient(0,L.stripTop-u*1.5,0,L.stripTop+L.stripH*.42);
  const hz=a=>blend(water.haze,water.night[1],nf*.85,a);haze.addColorStop(0,hz(0));haze.addColorStop(.62,hz(.9));haze.addColorStop(1,hz(0));
  if(s.settings.shafts)this.shafts(ctx,water,light,t,nf);

  // sand, with the light net playing over it
  const sand=this.image(TANK_FLOOR.files[s.scape.substrate]||TANK_FLOOR.files.white);
  if(sand){ctx.drawImage(sand,(W-L.stripW)/2,L.stripTop,L.stripW,L.stripH);this.caustics(ctx,sand,light*(1-nf*.75),t)}
  else{ctx.fillStyle='#b9b4a6';ctx.fillRect(0,L.stripTop+L.stripH*.25,W,L.stripH)}
  ctx.fillStyle=haze;ctx.fillRect(0,L.stripTop-u*1.5,W,u*1.5+L.stripH*.42);

  // everything that stands or swims, back to front
  const list=[];
  for(const item of drawOrder(s.scape.items)){
   let live=this.ui.drag?.id===item.id?{...item,...this.ui.drag}:item,fade=1;
   const dropped=this.ui.drops.get(item.id);
   if(dropped!==undefined){                                   // a new piece sinks the last stretch through the water and settles
    const a=still?1:(time-dropped)/.55;
    if(a>=1){this.ui.drops.delete(item.id);if(!still&&(item.lift||0)<.06){const f=itemFoot(L,item);this.effect('puff',(f.x-L.width/2)/u,f.y/u,{w:itemBox(L,item).w/u})}}
    else{const e=1-(1-a)**3;live={...item,lift:(item.lift||0)+(1-e)*1.4};fade=Math.min(1,.25+a*2)}
   }
   list.push({d:live.d,kind:0,item:live,fade});
  }
  if(this.ui.ghost)list.push({d:this.ui.ghost.d,kind:0,item:this.ui.ghost,ghost:true});
  for(const f of model.sim.fish)list.push({d:f.rec.d,kind:1,fish:f});
  if(s.settings.bubbles)list.push({d:.72,kind:2});
  list.sort((a,b)=>b.d-a.d||a.kind-b.kind);
  if(!still){this.stepBubbles(dt,s.settings.bubbles&&!calm,t);this.stepDrift(dt,s.settings.drift?env.season:null,calm)}
  this.drawDrift(ctx,0);
  for(const e of list){
   if(e.kind===0){if(e.fade<1)ctx.globalAlpha=e.fade;this.drawItem(ctx,e.item,t,calm,e.ghost,light,nf,e.fade??1)}
   else if(e.kind===1)this.drawFish(ctx,e.fish,sprites.get(e.fish.id),model.sim.clock,nf);
   else this.drawBubbles(ctx);
  }
  for(const p of model.sim.pellets)this.drawPellet(ctx,p);
  this.drawDrift(ctx,1);
  this.drawMotes(ctx,dt,still,calm,light);
  this.drawEffects(ctx,dt,still);

  // night falls on everything; then the lamp (or the moon) opens a pool of light in it
  if(nf>.01){                                                  // multiply keeps the contrast of what is lit and turns it moon-blue
   ctx.globalCompositeOperation='multiply';ctx.fillStyle=blend('#ffffff',water.id==='paper'?'#8a8fa6':'#6a82bb',nf);ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation='source-over';
   ctx.fillStyle=`rgba(4,10,26,${.16*nf})`;ctx.fillRect(0,0,W,H);
  }
  this.surface(ctx,water,nf,t,light);
  ctx.globalCompositeOperation='lighter';
  const pool=ctx.createRadialGradient(W*.5,H*.3,0,W*.5,H*.42,H*.86);
  pool.addColorStop(0,blend(water.lamp,'#a8c8ff',nf,.16*light+.04+.1*nf));pool.addColorStop(.5,blend(water.lamp,'#a8c8ff',nf,.05*light+.04*nf));pool.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=pool;ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation='source-over';
  const vig=ctx.createRadialGradient(W*.5,H*.46,H*.42,W*.5,H*.5,Math.hypot(W,H)*.6);
  const edge=water.id==='paper'&&nf<.5?'70,52,26':'2,10,14';                    // paper yellows toward its edges; water darkens
  vig.addColorStop(0,`rgba(${edge},0)`);vig.addColorStop(1,`rgba(${edge},${(water.id==='paper'?.3:.5)+.14*nf})`);ctx.fillStyle=vig;ctx.fillRect(0,0,W,H);

  for(const f of model.sim.fish)this.drawTag(ctx,f,model.sim.clock,s.settings.tags);
  if(this.ui.arrange)this.drawArrange(ctx,s.scape.items);
 }

 // ------------------------------------------------------------------ background
 tint(key,width,height,paint){
  const id=`${key}:${Math.round(width)}x${Math.round(height)}`;let c=this.tinted.get(id);
  if(!c){c=make(width*this.scale,height*this.scale);const x=c.getContext('2d');x.scale(this.scale,this.scale);if(paint(x)===false)return null;this.tinted.set(id,c)}
  return c;
 }
 backdrop(ctx,kind,water,nf,t){
  const L=this.L,W=L.width,u=L.u;
  if(kind==='mountains'){
   const img=this.image('assets/tank/backdrop/mountains.webp');if(!img)return;
   const h=Math.min(L.stripTop*.86,u*5.6),w=Math.max(W,h*img.naturalWidth/img.naturalHeight),light=water.id==='ink';
   const layer=this.tint('mountains:'+water.id,w,h,x=>{x.fillStyle=light?'#bfe0dc':water.id==='paper'?'#23282c':water.id==='celadon'?'#1d5a60':'#06222c';x.fillRect(0,0,w,h);x.globalCompositeOperation='destination-in';x.drawImage(img,0,0,w,h)});
   ctx.globalAlpha=(light?.2:water.id==='paper'?.62:water.id==='celadon'?.5:.85)*(1-nf*.4);ctx.drawImage(layer,(W-w)/2,L.stripTop+u*.75-h,w,h);ctx.globalAlpha=1;
  }else if(kind==='moon'){
   const r=Math.min(u*2.75,W*.3),size=r*2.5;
   const layer=this.tint('moon:'+water.id,size,size,x=>{
    const c=size/2,glow=x.createRadialGradient(c,c,r*.2,c,c,r*1.24);glow.addColorStop(0,'rgba(255,250,228,.95)');glow.addColorStop(.78,'rgba(255,246,214,.82)');glow.addColorStop(.81,'rgba(255,244,210,.28)');glow.addColorStop(1,'rgba(255,244,210,0)');
    x.fillStyle=glow;x.fillRect(0,0,size,size);
    x.save();x.beginPath();x.arc(c,c,r*.985,0,TAU);x.clip();
    const shadow=paintPlant('bamboo',411,r*.5);
    if(shadow){x.globalAlpha=.34;if('filter' in x)x.filter=`blur(${Math.max(1,r*.012)}px) brightness(0.25) saturate(0.5)`;
     x.drawImage(shadow.canvas,c-r*.95-shadow.rootX*.2,c+r*1.02-shadow.rootY,shadow.width,shadow.height);
     x.translate(c*2,0);x.scale(-1,1);x.globalAlpha=.2;x.drawImage(shadow.canvas,c-r*.7-shadow.rootX*.2,c+r*1.25-shadow.rootY,shadow.width*.85,shadow.height*.85);x.filter='none'}
    x.restore();
    x.lineWidth=Math.max(2,r*.035);x.strokeStyle='rgba(74,56,40,.55)';x.beginPath();x.arc(c,c,r*.99,0,TAU);x.stroke();
   });
   if(!layer)return;
   ctx.globalAlpha=mix(water.id==='paper'?.5:.5,.34,nf);ctx.drawImage(layer,W*.5-size/2,L.stripTop*.5-size/2+u*.2,size,size);ctx.globalAlpha=1;
  }
 }
 shafts(ctx,water,light,t,nf){
  const L=this.L,W=L.width,H=L.height;
  if(!this.shaft){
   const c=make(96,256),x=c.getContext('2d'),img=x.createImageData(96,256);
   for(let y=0;y<256;y++)for(let i=0;i<96;i++){const a=Math.exp(-(((i-48)/22)**2))*(1-y/256)**1.25;const k=(y*96+i)*4;img.data[k]=img.data[k+1]=img.data[k+2]=255;img.data[k+3]=Math.round(a*255)}
   x.putImageData(img,0,0);this.shaft=c;
  }
  ctx.save();ctx.globalCompositeOperation='lighter';
  const beams=[[-.32,1.1,.9],[-.13,1.9,1.2],[.02,2.6,1.5],[.2,1.5,1.0],[.36,1.0,.8]];
  for(const [i,[px,width,power]] of beams.entries()){
   const sway=Math.sin(t*.16+i*1.9)*.035+Math.sin(t*.07+i)*.02,x0=W*(.5+px+sway),w=width*L.u*(1+.12*Math.sin(t*.21+i*2.3)),slant=.2+px*.35;
   ctx.setTransform(this.scale*w/96,0,this.scale*slant*H*.9/256,this.scale*H*.9/256,this.scale*(x0-w/2),0);
   ctx.globalAlpha=clamp((.13+.05*Math.sin(t*.33+i*1.3))*power*light*(water.id==='paper'?.5:water.id==='celadon'?.7:1),0,1);ctx.drawImage(this.shaft,0,0);
  }
  ctx.restore();ctx.setTransform(this.scale,0,0,this.scale,0,0);ctx.globalAlpha=1;
 }
 caustics(ctx,sand,light,t){
  const img=this.image('assets/tank/caustics.webp');if(!img||light<.03)return;
  const L=this.L,W=L.width,bw=Math.ceil(W/2),bh=Math.ceil(L.stripH/2);
  if(!this.cau||this.cau.width!==bw||this.cau.height!==bh){this.cau=make(bw,bh);this.cauPattern=null}
  const x=this.cau.getContext('2d');if(!this.cauPattern)this.cauPattern=x.createPattern(img,'repeat');
  x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.clearRect(0,0,bw,bh);
  const cell=L.u*1.9/2/512;                                    // one tile of the net spans about two world units
  for(const [k,[sx,sy,rot]] of [[.021,.012,0],[-.016,.009,.7]].entries()){
   x.setTransform(cell,0,cell*.5*(k?-1:1),cell*.34,(t*sx*512*cell)%(512*cell)-512*cell,(t*sy*512*cell)%(512*cell*.34)-512*cell*.34);
   x.globalAlpha=k?.55:.8;x.fillStyle=this.cauPattern;x.fillRect(-2600,-2600,bw/cell+5200,bh/(cell*.34)+5200);
  }
  // light only shows as much as the sand can throw back: the net takes the sand's own colour, so dark gravel stays dark
  x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-in';
  x.drawImage(sand,(bw-L.stripW/2)/2,0,L.stripW/2,bh);
  x.globalCompositeOperation='destination-in';
  const fade=x.createLinearGradient(0,0,0,bh);fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(.3,'#000');fade.addColorStop(TANK_FLOOR.front-.03,'#000');fade.addColorStop(TANK_FLOOR.front,'rgba(0,0,0,0)');
  x.fillStyle=fade;x.fillRect(0,0,bw,bh);
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=clamp(1.15*light,0,1);ctx.drawImage(this.cau,0,L.stripTop,W,L.stripH);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 }
 surface(ctx,water,nf,t,light){
  const L=this.L,W=L.width,y=SURFACE_Y*L.u;
  const sky=ctx.createLinearGradient(0,0,0,y*3.2);
  sky.addColorStop(0,blend('#f4fbf6','#b9d0f0',nf,.4*light+.1));sky.addColorStop(.32,blend('#eafaf4','#a8c4ee',nf,.16*light+.04));sky.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,y*3.2);
  ctx.beginPath();const step=Math.max(8,W/90);
  for(let x=0;x<=W+step;x+=step){const yy=y+Math.sin(x*.011+t*.9)*L.u*.022+Math.sin(x*.027-t*1.3)*L.u*.012;x?ctx.lineTo(x,yy):ctx.moveTo(x,yy)}
  ctx.lineWidth=Math.max(1,L.u*.02);ctx.strokeStyle=blend('#ffffff','#cfe0ff',nf,.5*light+.1);ctx.stroke();
 }

 // ------------------------------------------------------------------ scenery and plants
 drawItem(ctx,item,t,calm,ghost,light,nf,fade=1){
  const L=this.L,box=itemBox(L,item),base=(ghost?.72:1)*fade;
  ctx.globalAlpha=base;
  if(SCENERY[item.kind]){
   const art=TANK_ART[item.kind];if(!art){ctx.globalAlpha=1;return}
   const img=this.image(art.file),k=box.k;
   if((item.lift||0)<.06&&art.shadow){
    const sh=this.image(art.shadow.file);
    if(sh){
     const w=art.shadow.w*art.shadow.scale*k,h=art.shadow.h*art.shadow.scale*k,dx=art.shadow.dx*k,dy=art.shadow.dy*k;
     ctx.globalAlpha=(ghost?.4:.78)*(1-nf*.35)*fade;
     if(item.flip){ctx.save();ctx.translate(box.x+box.w,box.y);ctx.scale(-1,1);ctx.drawImage(sh,dx,dy,w,h);ctx.restore()}else ctx.drawImage(sh,box.x+dx,box.y+dy,w,h);
     ctx.globalAlpha=base;
    }
   }
   if(img){if(item.flip){ctx.save();ctx.translate(box.x+box.w,box.y);ctx.scale(-1,1);ctx.drawImage(img,0,0,box.w,box.h);ctx.restore()}else ctx.drawImage(img,box.x,box.y,box.w,box.h)}
  }else if(PLANTS[item.kind]){
   if(!PLANTS[item.kind].surface&&!ghost&&(item.lift||0)<.06){              // a breath of shade where it leaves the sand
    const moss=item.kind==='moss',sw=box.w*(moss?.94:.36),sh=Math.max(3,sw*(moss?.2:.26));
    ctx.globalAlpha=(moss?.42:.3)*(1-nf*.35)*fade;ctx.drawImage(this.shade(),box.foot.x-sw*.44,box.foot.y-sh*(moss?.3:.45),sw,sh);ctx.globalAlpha=base;
   }
   this.drawPlant(ctx,item,box,t,calm);
  }
  ctx.globalAlpha=1;
 }
 /** One soft dark blot, stretched under whatever needs grounding. */
 shade(){
  if(!this.blot){const c=make(96,48),x=c.getContext('2d');x.translate(48,24);x.scale(1,.5);const g=x.createRadialGradient(0,0,4,0,0,48);g.addColorStop(0,'rgba(6,22,26,.95)');g.addColorStop(.55,'rgba(6,22,26,.5)');g.addColorStop(1,'rgba(6,22,26,0)');x.fillStyle=g;x.fillRect(-48,-48,96,96);this.blot=c}
  return this.blot;
 }
 plantSprite(item,box){
  const L=this.L,spec=PLANTS[item.kind],unit=Math.max(6,Math.round(L.u*item.scale*this.scale/3)*3),climb=spec.surface?Math.round(box.h*this.scale/8)*8:0;
  const key=`${item.id||'ghost'}:${item.kind}:${item.seed}:${unit}:${climb}`;let p=this.plants.get(key);
  if(!p){
   for(const k of this.plants.keys())if(k.startsWith((item.id||'ghost')+':'))this.plants.delete(k);
   p=paintPlant(item.kind,item.seed||1,unit,climb);if(p)this.plants.set(key,p);
  }
  return p;
 }
 drawPlant(ctx,item,box,t,calm){
  const p=this.plantSprite(item,box);if(!p)return;
  const L=this.L,k=1/this.scale,w=p.width*k,h=p.height*k,rootX=p.rootX*k,rootY=p.rootY*k,foot=box.foot;
  const bands=clamp(Math.round(h/16),6,30),strength=(calm?.4:1)*item.scale,flip=item.flip?-1:1;
  ctx.save();ctx.translate(foot.x,foot.y);ctx.scale(flip,1);
  const top=p.plantHeight*k;
  for(let b=0;b<bands;b++){
   const y0=h*b/bands,y1=h*(b+1)/bands,mid=(y0+y1)/2,up=clamp((rootY-mid)/top,0,1.1);
   const off=swayOffset(item.kind,up,t,item.seed||0,strength)*L.u*flip;
   ctx.drawImage(p.canvas,0,y0*this.scale,p.width,(y1-y0)*this.scale+1.2,-rootX+off,y0-rootY,w,y1-y0+.6);
  }
  ctx.restore();
 }

 // ------------------------------------------------------------------ fish
 drawFish(ctx,f,sprite,clock,nf){
  const L=this.L,rec=f.rec,lane=1.1-.28*rec.d,len=fishLength(rec)*L.u*lane,x=L.width/2+f.x*L.u,y=f.y*L.u;
  if(!sprite){ctx.globalAlpha=.25;ctx.fillStyle='#dfeee5';ctx.beginPath();ctx.ellipse(x,y,len*.4,len*.16,0,0,TAU);ctx.fill();ctx.globalAlpha=1;return}
  const alpha=(1-.22*rec.d)*(f.state==='enter'?clamp(f.stateT/.5,0,1):1);
  const h=drawSwimmer(ctx,sprite,x,y,len,fishPose(f),f.phase,f.amp,f.pitch,rec.eye,f.blink<0?.12:1,alpha);
  if(clock-f.heart<2.6&&f.heart>=0){
   const a=(clock-f.heart)/2.6,hx=x,hy=y-h*.6-a*L.u*.7,s=L.u*.09*(.6+.4*Math.min(1,a*4));
   ctx.globalAlpha=Math.sin(Math.PI*Math.min(1,a))*.95;ctx.fillStyle='#f6a2b6';ctx.beginPath();ctx.moveTo(hx,hy+s);
   ctx.bezierCurveTo(hx-s*1.6,hy-s*.2,hx-s*.8,hy-s*1.4,hx,hy-s*.5);ctx.bezierCurveTo(hx+s*.8,hy-s*1.4,hx+s*1.6,hy-s*.2,hx,hy+s);ctx.fill();ctx.globalAlpha=1;
  }
 }
 drawTag(ctx,f,clock,always){
  const left=f.tagUntil-clock,a=always?1:clamp(Math.min(left*2,(5-left)*4),0,1);if(a<=0)return;
  const L=this.L,rec=f.rec,x=L.width/2+f.x*L.u,y=f.y*L.u-fishLength(rec)*L.u*.36-L.u*.2,size=clamp(L.u*.17,11,22);
  ctx.font=`${size}px ${SERIF}`;ctx.textBaseline='middle';
  const w=ctx.measureText(rec.name).width+size*1.9,h=size*1.75,bx=clamp(x-w/2,6,L.width-w-6),by=Math.max(6,y-h);
  ctx.globalAlpha=a*(always?.82:1);ctx.fillStyle='rgba(10,40,42,.78)';ctx.strokeStyle='rgba(226,246,220,.45)';ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(bx,by,w,h,h/2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#c8372d';ctx.beginPath();ctx.roundRect(bx+size*.45,by+h/2-size*.3,size*.6,size*.6,size*.1);ctx.fill();
  ctx.fillStyle='#f3fbf2';ctx.textAlign='left';ctx.fillText(rec.name,bx+size*1.3,by+h/2+size*.04);ctx.globalAlpha=1;
 }
 drawPellet(ctx,p){
  const L=this.L,x=L.width/2+p.x*L.u,y=p.y*L.u,r=Math.max(1.6,L.u*.034),fade=p.landed?clamp(1-(p.rest-18)/4,0,1):1;
  ctx.globalAlpha=fade;ctx.fillStyle='#b9793a';ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  ctx.fillStyle='rgba(255,228,170,.8)';ctx.beginPath();ctx.arc(x-r*.3,y-r*.3,r*.4,0,TAU);ctx.fill();ctx.globalAlpha=1;
 }

 // ------------------------------------------------------------------ small living things
 stepBubbles(dt,on,t){
  const L=this.L,r=this.rand;
  if(on){
   this.bubbleClock=(this.bubbleClock||0)+dt;
   const burst=.5+.5*Math.sin(t*.7)>.25?46:14;
   while(this.bubbleClock>1/burst&&this.bubbles.length<110){
    this.bubbleClock-=1/burst;const src=r()<.78?.83:.12,gx=(src-.5)*2*L.halfW+(r()-.5)*.25,ground=groundToScreen(L,gx,depthToFloor(.72)).y/L.u;
    this.bubbles.push({x:gx,y:ground-.05,r:.018+.05*r()**2.2,v:1.3+r()*1.4,ph:r()*TAU,w:.5+r()});
   }
  }
  for(const b of this.bubbles){b.y-=b.v*dt*(.7+b.r*9);b.x+=Math.sin(b.ph+b.y*2.4*b.w)*.22*dt;b.r*=1+dt*.05}
  this.bubbles=this.bubbles.filter(b=>b.y>SURFACE_Y);
 }
 drawBubbles(ctx){
  const L=this.L;ctx.lineWidth=Math.max(.8,L.u*.008);
  for(const b of this.bubbles){
   const x=L.width/2+b.x*L.u,y=b.y*L.u,r=b.r*L.u;
   ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle='rgba(226,248,250,.12)';ctx.fill();ctx.strokeStyle='rgba(232,250,252,.58)';ctx.stroke();
   if(r>2.2){ctx.beginPath();ctx.arc(x-r*.35,y-r*.35,r*.24,0,TAU);ctx.fillStyle='rgba(255,255,255,.75)';ctx.fill()}
  }
 }
 stepDrift(dt,season,calm){
  const L=this.L,r=this.rand,spec=season&&DRIFT[season];
  if(this.driftSeason!==season){this.driftSeason=season;this.drift=[]}
  if(spec&&this.drift.length<spec.count&&r()<dt*(calm?.25:.7)){
   const d=r();this.drift.push({x:(r()*2-1)*L.halfW,y:SURFACE_Y+.02,d,vy:.1+.12*r(),ph:r()*TAU,rot:r()*TAU,spin:(r()-.5)*1.2,size:.07+.06*r(),color:spec.colors[Math.floor(r()*spec.colors.length)],shape:spec.shape,rest:0,front:d<.5});
  }
  for(const p of this.drift){
   const floor=groundToScreen(L,p.x,depthToFloor(p.d)).y/L.u-.02;
   if(p.y<floor){p.y=Math.min(floor,p.y+p.vy*dt);p.x+=Math.sin(p.ph+p.y*1.7)*.16*dt;p.rot+=p.spin*dt}else p.rest+=dt;
  }
  this.drift=this.drift.filter(p=>p.rest<14);
 }
 drawDrift(ctx,front){
  const L=this.L;
  for(const p of this.drift){
   if(p.front!==!!front)continue;
   const x=L.width/2+p.x*L.u,y=p.y*L.u,s=p.size*L.u*(1.08-.3*p.d);
   ctx.save();ctx.translate(x,y);ctx.rotate(p.rot);ctx.scale(1,.55+.4*Math.sin(p.ph+p.y*2.1));ctx.globalAlpha=(.9-.25*p.d)*clamp((14-p.rest)/3,0,1);ctx.fillStyle=p.color;ctx.beginPath();
   if(p.shape==='leaf'){ctx.moveTo(0,-s);ctx.bezierCurveTo(s*.9,-s*.5,s*.8,s*.5,0,s);ctx.bezierCurveTo(-s*.8,s*.5,-s*.9,-s*.5,0,-s)}
   else{ctx.moveTo(0,-s*.8);ctx.bezierCurveTo(s*.8,-s*.7,s*.7,s*.5,0,s*.8);ctx.bezierCurveTo(-s*.7,s*.5,-s*.8,-s*.7,0,-s*.8)}
   ctx.fill();ctx.restore();
  }
  ctx.globalAlpha=1;
 }
 drawMotes(ctx,dt,still,calm,light){
  const L=this.L,r=this.rand;
  if(!this.motes.length)for(let i=0;i<70;i++)this.motes.push({x:(r()*2-1)*L.halfW,y:SURFACE_Y+r()*(9.2-SURFACE_Y-1.2),z:r(),ph:r()*TAU});
  ctx.fillStyle='#eafaf2';
  for(const m of this.motes){
   if(!still){m.ph+=dt*(.3+.4*m.z);m.x+=Math.cos(m.ph)*.03*dt*(calm?.4:1)+.012*dt;m.y+=Math.sin(m.ph*.7)*.025*dt;if(m.x>L.halfW)m.x=-L.halfW}
   const s=Math.max(1,L.u*(.008+.014*m.z));ctx.globalAlpha=(.1+.26*m.z)*(.5+.5*light)*(.6+.4*Math.sin(m.ph*2.3));ctx.fillRect(L.width/2+m.x*L.u,m.y*L.u,s,s);
  }
  ctx.globalAlpha=1;
 }
 drawEffects(ctx,dt,still){
  const L=this.L;
  for(const e of this.effects){
   if(!still)e.t+=dt;const x=L.width/2+e.x*L.u,y=e.y*L.u;
   if(e.type==='ink'){                                        // a new fish arrives in a puff of ink that clears
    const a=e.t/1.7;if(a>=1)continue;
    for(let i=0;i<7;i++){const ang=i*2.4+e.x,rad=L.u*(.15+.75*a)*(.6+.4*Math.sin(i*1.7)),px=x+Math.cos(ang)*rad*.8,py=y+Math.sin(ang)*rad*.5+a*L.u*.25,r=L.u*(.2+.5*a);
     const g=ctx.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,`rgba(16,20,24,${.34*(1-a)**1.5})`);g.addColorStop(1,'rgba(16,20,24,0)');ctx.fillStyle=g;ctx.fillRect(px-r,py-r,r*2,r*2)}
   }else if(e.type==='puff'){                                 // a little sand stirred up where a piece lands
    const a=e.t/.9;if(a>=1)continue;const w=L.u*(e.w||1)*(.45+.35*a),h=w*.22;
    const g=ctx.createRadialGradient(x,y,0,x,y,w);g.addColorStop(0,`rgba(236,230,214,${.38*(1-a)**1.4})`);g.addColorStop(1,'rgba(236,230,214,0)');
    ctx.save();ctx.translate(x,y-h*.4);ctx.scale(1,.28);ctx.translate(-x,-y);ctx.fillStyle=g;ctx.fillRect(x-w,y-w,w*2,w*2);ctx.restore();
   }else if(e.type==='ring'){                                 // food touching the water
    const a=e.t/.8;if(a>=1)continue;ctx.globalAlpha=(1-a)*.6;ctx.strokeStyle='#f1fbf6';ctx.lineWidth=Math.max(1,L.u*.012);ctx.beginPath();ctx.ellipse(x,y,L.u*(.08+.3*a),L.u*(.03+.1*a),0,0,TAU);ctx.stroke();ctx.globalAlpha=1;
   }
  }
  this.effects=this.effects.filter(e=>e.t<(e.type==='ink'?1.7:e.type==='puff'?.9:.8));
 }

 // ------------------------------------------------------------------ arranging
 drawArrange(ctx,items){
  const L=this.L,sel=items.find(i=>i.id===this.ui.selectedId),live=sel&&this.ui.drag?.id===sel.id?{...sel,...this.ui.drag}:sel;
  for(const item of [live,this.ui.ghost].filter(Boolean)){
   const b=itemBox(L,item),foot=itemFoot(L,item),m=Math.max(10,L.u*.16);
   ctx.strokeStyle='rgba(248,230,170,.95)';ctx.lineWidth=1.6;ctx.lineCap='round';
   for(const [cx,cy,sx,sy] of [[b.x,b.y,1,1],[b.x+b.w,b.y,-1,1],[b.x,b.y+b.h,1,-1],[b.x+b.w,b.y+b.h,-1,-1]]){ctx.beginPath();ctx.moveTo(cx+sx*m,cy);ctx.lineTo(cx,cy);ctx.lineTo(cx,cy+sy*m);ctx.stroke()}
   ctx.setLineDash([4,5]);ctx.strokeStyle='rgba(248,230,170,.7)';ctx.beginPath();ctx.ellipse(foot.x,foot.y,Math.max(14,b.w*.3),Math.max(4,b.w*.07),0,0,TAU);ctx.stroke();ctx.setLineDash([]);
  }
 }
}
