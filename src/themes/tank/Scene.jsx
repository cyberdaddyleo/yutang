import {forwardRef,useEffect,useImperativeHandle,useRef} from 'react';
import {TankModel} from './model.js';
import {TankRenderer} from './renderer.js';
import {SpriteStore,composeFry,exportSprite,toSpritePoint} from './sprites.js';
import {loadTank,saveTank} from './storage.js';
import {resolveTankEnvironment} from './environment.js';
import {TankAudio} from './audio.js';
import {SCENERY,PLANTS} from './catalog.js';
import {SURFACE_Y,COS,floorLine,screenToGround,groundToScreen,depthToFloor,floorToDepth,itemFoot,itemHit,drawOrder,fitItem,findSpot} from './geometry.js';
import {renderScale,watchDeviceScale} from '../../engine/rendering.js';
import './theme.css';

const DRAG_SLOP=4;
const Scene=forwardRef(function TankScene({options,environment,desktop,panelOpen=false,onChange,notify},ref){
 const canvas=useRef(null),runtime=useRef(null),latest=useRef(null);
 latest.current={options,environment,desktop,panelOpen,onChange,notify};
 useEffect(()=>{
  const base=import.meta.env.BASE_URL,model=new TankModel(loadTank()),store=new SpriteStore(base),audio=new TankAudio();
  const sound=()=>audio.configure(latest.current.options.sound&&!latest.current.options.paused,(latest.current.options.volume??.18)/.6*.5);
  let dead=false,frame=0,last=0,next=0,time=0,lastUi=0,fps=0,n=0,sample=0,saveTimer=0,warned=false,gesture=null,rush=1,lastSave=0,shelfDrag=null;
  const hidden=()=>document.hidden||latest.current.desktop?.visible===false||latest.current.desktop?.minimized===true;
  const resolved=()=>resolveTankEnvironment(model.state.settings,latest.current.environment,latest.current.options);
  const persist=()=>{clearTimeout(saveTimer);saveTimer=0;lastSave=performance.now();const ok=saveTank(model.snapshot());if(!ok&&!warned){warned=true;latest.current.notify('本机存储空间不足，鱼缸的变化暂时没有保存。')}if(ok)warned=false;return ok};
  const saveSoon=()=>{if(!saveTimer)saveTimer=setTimeout(persist,600)};
  const thumbs=()=>Object.fromEntries(model.state.fish.map(f=>[f.id,store.thumb(f.id)]));
  const publish=()=>{if(!dead)latest.current.onChange({...model.view(),resolved:resolved(),thumbs:thumbs(),dragging:!!(gesture?.moved&&gesture.item)||!!shelfDrag})};
  const renderer=new TankRenderer(canvas.current,message=>{if(dead)return;if(message)latest.current.notify(message);render()},base);
  const world=()=>{const L=renderer.L,env=resolved();return {halfW:L.halfW,top:SURFACE_Y+.12,floor:(x,d)=>floorLine(L,x,d),night:env.night,calm:!!(latest.current.options.reducedMotion||model.state.settings.reducedMotion),now:Date.now(),rush,
   anchors:model.state.scape.items.map(i=>{const f=itemFoot(L,i);return {x:(f.x-L.width/2)/L.u,y:f.y/L.u-.5}})}};
  const render=()=>{if(!dead&&!hidden()){renderer.ui.arrange=!!model.tool;renderer.ui.selectedId=model.selectedId;renderer.draw(model,store,resolved(),latest.current.options,time)}};
  const loadSprites=()=>Promise.all(model.state.fish.map(rec=>store.load(rec))).then(()=>{if(!dead){publish();render()}});
  const message=result=>{if(result?.message)latest.current.notify(result.message);return result};

  // --- events from the life of the tank
  const events=()=>{
   let changed=false;
   for(const e of model.events.splice(0)){
    if(e.type==='ate')continue;changed=true;
    if(e.type==='spawn'){
     const a=store.get(e.a),b=store.get(e.b),pa=model.fish(e.a),pb=model.fish(e.b);if(!a||!b||!pa||!pb)continue;
     const head=Math.random()<.5,A=head?a:b,B=head?b:a,HA=head?pa:pb,sprite=composeFry(A.canvas,B.canvas,(Math.random()-.5)*26);
     const result=model.command('addFish',{parents:[e.a,e.b],temper:Math.random()<.5?pa.temper:pb.temper,size:Math.max(.5,Math.min(1.6,(pa.size+pb.size)/2*(.9+Math.random()*.2))),eye:HA.eye,w:sprite.width,h:sprite.height,d:e.d});
     if(result.ok){store.save(result.id,sprite);const f=model.sim.add(result.rec,world(),{x:e.x,y:e.y});f.heart=model.sim.clock}
    }
   }
   if(changed){saveSoon();publish()}
  };

  // --- commands from the panels
  const command=(action,payload)=>{
   if(dead)return {ok:false};
   if(action==='feed'){feedAt(payload?.x??(Math.random()-.5)*renderer.L.halfW,payload?.y??SURFACE_Y+.5,6);return {ok:true}}
   if(action==='rush'){rush=Math.max(1,Number(payload)||1);return {ok:true}}
   const result=model.command(action,payload);
   if(result.ok){
    if(action==='removeFish')store.remove(payload);
    if(action==='place'||action==='move')audio.cue('place');
    if(!['select','tool','cancel'].includes(action)){if(action==='scale')saveSoon();else persist()}
    publish();render();schedule();
   }
   return message(result);
  };
  /** A finished drawing from the studio becomes a fish (or replaces the picture of one). */
  const adopt=({layer,facingLeft,eye,name,temper,size,replaceId})=>{
   const sprite=exportSprite(layer,facingLeft);if(!sprite)return {ok:false,message:'画面还是空的，先落几笔吧。'};
   const e=eye?{...toSpritePoint(eye.x,eye.y,sprite.box,facingLeft),r:Math.max(.03,Math.min(.25,eye.r/sprite.box.h)),style:eye.style}:null;
   const result=replaceId?model.command('updateFish',{id:replaceId,name,temper,size,eye:e,w:sprite.w,h:sprite.h,redrawn:true}):model.command('addFish',{name,temper,size,eye:e,w:sprite.w,h:sprite.h,growth:.7});
   if(!result.ok)return message(result);
   const id=replaceId||result.id;
   if(!store.save(id,sprite.canvas,sprite.dataUrl)){if(!replaceId)model.command('removeFish',id);return message({ok:false,message:'这台电脑的存储空间不够了，这尾鱼没能留下。可以先放生几尾，或把画画得小一些。'})}
   if(!replaceId){const f=model.sim.add(result.rec,world(),{drop:true});renderer.effect('ink',f.x,SURFACE_Y+.5);f.tagUntil=model.sim.clock+6;sound();audio.unlock();audio.cue('arrive')}
   else latest.current.notify(`${result.rec.name}换了新模样。`);
   persist();publish();render();schedule();
   if(!replaceId)latest.current.notify(`${result.rec.name}入缸了，它活过来了。`);
   return {ok:true,id};
  };
  const feedAt=(x,y,count=5)=>{model.sim.feed(x,Math.max(SURFACE_Y+.08,y),.3+Math.random()*.4,count,world());if(y<SURFACE_Y+.5)renderer.effect('ring',x,SURFACE_Y);audio.cue('plop');schedule()};

  // --- pointer
  const point=e=>{const b=canvas.current.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}};
  const usable=(x,y)=>!dead&&!hidden()&&!latest.current.options.paused&&document.elementFromPoint(x,y)===canvas.current;
  /** Where a dragged or new item would stand if its foot were at this pointer position. */
  const stand=(p,self)=>{
   const L=renderer.L,g=screenToGround(L,p.x,p.y),x=p.x/L.width;
   if(g.lift<=.04)return fitItem({...self,x,d:floorToDepth(g.gy),lift:0});
   // above the sand: stand on whatever is drawn there, just behind it so its crest hides the foot
   const order=drawOrder(model.state.scape.items.filter(i=>i.id!==self.id&&SCENERY[i.kind]));
   for(let i=order.length-1;i>=0;i--){const host=order[i];if(!itemHit(L,host,p.x,p.y))continue;
    const d=Math.min(1,host.d+.004),ground=groundToScreen(L,g.gx,depthToFloor(d)).y;return fitItem({...self,x,d,lift:Math.max(0,(ground-p.y)/(L.u*COS))})}
   return fitItem({...self,x,d:1,lift:0});
  };
  const tap=p=>{
   const w=renderer.world(p.x,p.y),tool=model.tool;
   if(tool?.startsWith('place:')){const kind=tool.slice(6),spot=stand(p,{kind,scale:(SCENERY[kind]||PLANTS[kind]).size||1});command('place',{kind,...spot});renderer.ui.ghost=null;return}
   if(tool==='arrange'){const item=renderer.hit(model.state.scape.items,p.x,p.y);command('select',item?.id||null);return}
   const fish=model.sim.at(w.x,w.y);
   if(fish){model.sim.notice(fish.id);schedule();return}
   if(w.y>SURFACE_Y-.2)feedAt(w.x,w.y,5);
  };
  const down=e=>{
   if(e.button!==0||gesture||!usable(e.clientX,e.clientY))return;const p=point(e);sound();audio.unlock();
   gesture={id:e.pointerId,start:p,moved:false,item:null,grab:null};
   if(model.tool==='arrange'){
    const item=renderer.hit(model.state.scape.items,p.x,p.y);
    if(item){const foot=itemFoot(renderer.L,item);gesture.item={...item};gesture.grab={x:p.x-foot.x,y:p.y-foot.y};model.command('select',item.id);publish();canvas.current.setPointerCapture(e.pointerId);canvas.current.style.cursor='grabbing'}
   }
  };
  const move=e=>{
   const p=point(e),tool=model.tool;
   if(gesture&&e.pointerId===gesture.id){
    if(!gesture.moved&&Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)>DRAG_SLOP){gesture.moved=true;if(gesture.item)publish()}
    if(gesture.item&&gesture.moved){const spot=stand({x:p.x-gesture.grab.x,y:p.y-gesture.grab.y},gesture.item);renderer.ui.drag={id:gesture.item.id,x:spot.x,d:spot.d,lift:spot.lift};if(latest.current.options.paused)render()}
    return;
   }
   if(tool?.startsWith('place:')){const kind=tool.slice(6);renderer.ui.ghost={id:null,kind,seed:7,flip:false,...stand(p,{kind,scale:(SCENERY[kind]||PLANTS[kind]).size||1})};if(latest.current.options.paused)render()}
   else if(tool==='arrange')canvas.current.style.cursor=renderer.hit(model.state.scape.items,p.x,p.y)?'grab':'';
   else{const w=renderer.world(p.x,p.y);canvas.current.style.cursor=model.sim.at(w.x,w.y)?'pointer':''}
  };
  const endGesture=()=>{const g=gesture;gesture=null;const c=canvas.current;if(c){c.style.cursor='';if(g&&c.hasPointerCapture?.(g.id))c.releasePointerCapture(g.id)}return g};
  const up=e=>{
   if(!gesture||e.pointerId!==gesture.id)return;const g=endGesture(),drag=renderer.ui.drag;renderer.ui.drag=null;
   if(g.item&&g.moved&&drag)command('move',drag);else if(!g.moved)tap(point(e));
   if(g.item&&g.moved)publish();render();
  };
  const cancelGesture=()=>{endGesture();renderer.ui.drag=null;render()};
  const leave=()=>{if(!gesture){renderer.ui.ghost=null;if(latest.current.options.paused)render()}};
  const wheel=e=>{
   if(model.tool!=='arrange'||!model.selectedId)return;const item=model.item(model.selectedId);if(!item)return;
   e.preventDefault();command('scale',{id:item.id,scale:item.scale*(e.deltaY<0?1.05:1/1.05),silent:true});
  };
  const key=e=>{
   if(e.target.closest?.('input,textarea,select'))return;
   if(model.tool==='arrange'&&model.selectedId&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();command('remove',model.selectedId)}
  };
  const clear=()=>{endGesture();shelfDrag=null;renderer.ui.ghost=renderer.ui.drag=null;model.command('cancel');publish();render()};

  // --- the scenery shelf: one click adds a piece at a free spot; dragging one out places it where it is let go
  const sizeOf=kind=>(SCENERY[kind]||PLANTS[kind])?.size||1;
  const canvasPoint=(cx,cy)=>{const b=canvas.current.getBoundingClientRect();return {x:cx-b.left,y:cy-b.top}};
  const overTank=(cx,cy)=>{const el=document.elementFromPoint(cx,cy);return el===canvas.current};
  const landed=id=>{const item=model.item(id);if(!item)return;renderer.ui.drops.set(id,time);schedule()};
  const add=(kind,avoid=[])=>{
   if(!SCENERY[kind]&&!PLANTS[kind])return {ok:false};
   const b=canvas.current.getBoundingClientRect(),spot=findSpot(renderer.L,model.state.scape.items,kind,{avoid:avoid.map(r=>({x:r.x-b.left,y:r.y-b.top,w:r.w,h:r.h}))});
   const result=command('place',{kind,...spot});if(result.ok)landed(result.id);return result;
  };
  const hover=(kind,cx,cy)=>{
   shelfDrag=kind||null;
   if(kind&&overTank(cx,cy))renderer.ui.ghost={id:null,kind,seed:7,flip:false,...stand(canvasPoint(cx,cy),{kind,scale:sizeOf(kind)})};
   else renderer.ui.ghost=null;
   if(!renderer.ui.arrange||latest.current.options.paused)render();
  };
  const drop=(kind,cx,cy)=>{
   const ghost=renderer.ui.ghost;renderer.ui.ghost=null;shelfDrag=null;
   if(!kind||!ghost||!overTank(cx,cy)){publish();render();return {ok:false}}
   const result=command('place',{kind,x:ghost.x,d:ghost.d,lift:ghost.lift,scale:sizeOf(kind)});if(result.ok)landed(result.id);return result;
  };

  // --- loop
  const resize=()=>{if(dead)return;const b=canvas.current.getBoundingClientRect(),o=latest.current.options;if(b.width<2||b.height<2)return;renderer.resize(b.width,b.height,renderScale(b.width,b.height,devicePixelRatio||1,o.quality,o.desktopMode,latest.current.desktop?.display?.scaleFactor));model.populate(world());render()};
  const draw=t=>{
   frame=0;if(dead||hidden())return;const o=latest.current.options,interval=o.quality==='low'?1000/30:1000/60;
   if(next&&t<next-1){frame=requestAnimationFrame(draw);return}next=t+interval;
   const dt=last?Math.min(.06,(t-last)/1000):0;last=t;
   if(!o.paused){time+=dt;if(model.tick(dt,world()))saveSoon();events()}
   render();
   if(t-lastUi>1000){publish();lastUi=t}
   if(performance.now()-lastSave>30000)persist();
   n++;if(t-sample>1000){fps=Math.round(n*1000/(t-sample));sample=t;n=0}
   if(!o.paused)frame=requestAnimationFrame(draw);
  };
  const schedule=()=>{if(!dead&&!frame&&!hidden()){last=next=0;frame=requestAnimationFrame(draw)}};
  const visibility=()=>{cancelGesture();cancelAnimationFrame(frame);frame=0;persist();if(!hidden()){publish();schedule()}};
  const observer=new ResizeObserver(resize);observer.observe(canvas.current);const unwatch=watchDeviceScale(resize);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',persist);window.addEventListener('keydown',key);window.addEventListener('blur',cancelGesture);
  canvas.current.addEventListener('wheel',wheel,{passive:false});
  // a click on the desktop (when the user allowed it) or the tray's quick-interaction shortcut
  const off=window.pondDesktop?.onPointer(e=>{if(e.type==='feed'&&!dead&&!hidden()&&!latest.current.options.paused&&!latest.current.panelOpen&&!model.tool)tap({x:e.x,y:e.y})});
  runtime.current={model,renderer,store,command,adopt,clear,resize,schedule,visibility,down,move,up,leave,cancelGesture,sound,add,hover,drop,
   feed:()=>feedAt((Math.random()-.5)*renderer.L.halfW*1.2,SURFACE_Y+.1,6),
   sprite:id=>store.get(id),
   stats:()=>({...renderer.stats(),fps:latest.current.options.paused?0:fps,desktopMode:!!latest.current.options.desktopMode,fish:model.sim.fish.length,pellets:model.sim.pellets.length})};
  if(import.meta.env.DEV)window.__tank=runtime.current;
  resize();loadSprites();publish();persist();schedule();
  return()=>{dead=true;endGesture();persist();clearTimeout(saveTimer);cancelAnimationFrame(frame);observer.disconnect();unwatch?.();off?.();
   document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',persist);window.removeEventListener('keydown',key);window.removeEventListener('blur',cancelGesture);
   canvas.current?.removeEventListener('wheel',wheel);audio.destroy();renderer.destroy();runtime.current=null};
 },[]);
 useEffect(()=>{const r=runtime.current;r?.resize();r?.sound();r?.schedule()},[options,environment]);
 useEffect(()=>runtime.current?.visibility(),[desktop?.visible,desktop?.minimized]);
 useEffect(()=>{if(panelOpen)runtime.current?.cancelGesture()},[panelOpen]);
 useImperativeHandle(ref,()=>({command:(a,p)=>runtime.current?.command(a,p),adopt:p=>runtime.current?.adopt(p),sprite:id=>runtime.current?.sprite(id),clear:()=>runtime.current?.clear(),stats:()=>runtime.current?.stats(),feed:()=>runtime.current?.feed(),add:(k,a)=>runtime.current?.add(k,a),hover:(k,x,y)=>runtime.current?.hover(k,x,y),drop:(k,x,y)=>runtime.current?.drop(k,x,y)}),[]);
 return <div className="tank-stage"><canvas ref={canvas} className="pond-canvas tank-canvas" aria-label="画鱼缸，轻点水面投食，轻点小鱼看它的名字" onPointerDown={e=>runtime.current?.down(e)} onPointerMove={e=>runtime.current?.move(e)} onPointerUp={e=>runtime.current?.up(e)} onPointerCancel={()=>runtime.current?.cancelGesture()} onLostPointerCapture={()=>runtime.current?.cancelGesture()} onPointerLeave={()=>runtime.current?.leave()} onContextMenu={e=>{e.preventDefault();runtime.current?.clear()}}/></div>;
});
export default Scene;
