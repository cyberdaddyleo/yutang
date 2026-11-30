import {useEffect,useRef,useState} from 'react';
import {Paintbrush,Mountain,BookOpen,Settings,Undo2,Check,Plus,Minus,FlipHorizontal2,Trash2,RefreshCw,Heart,Pencil,Baby,ChevronDown,ChevronUp} from 'lucide-react';
import {Panel} from '../../components/Panel.jsx';
import TankStudio from './Studio.jsx';
import {SCENERY,PLANTS,SUBSTRATES,WATERS,BACKDROPS,PRESETS,TEMPERS,MAX_FISH,MAX_ITEMS,MAX_NAME,itemName,itemLimits} from './catalog.js';
import {TANK_ART} from './art-manifest.js';
import {paintPlant} from './plants.js';

const BASE=import.meta.env.BASE_URL;
export function FeedIcon(){return <svg width="25" height="25" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.4"><circle cx="14" cy="6.5" r="4"/><circle cx="7" cy="20" r="4"/><circle cx="22" cy="20" r="4"/></svg>}
const cmd=(api,action,payload)=>api()?.command(action,payload);

export function TankDock({panel,setPanel,view,api}){return <>{[
 ['studio','画鱼',Paintbrush],['feed','投食',FeedIcon],['scape','布景',Mountain],['fish','鱼谱',BookOpen],['settings','设置',Settings]
 ].map(([id,name,Icon])=>{const target=id==='settings'?id:`tank-${id}`;return <button key={id} className={panel===target||(id==='scape'&&view?.tool)?'active':''} onClick={()=>{if(id==='feed'){setPanel(null);api()?.clear();api()?.feed();return}if(id==='scape'){setPanel(null);if(view?.tool)api()?.clear();else cmd(api,'tool','arrange');return}api()?.clear();setPanel(panel===target?null:target)}}><Icon/><span>{name}{id==='fish'&&view?.counts?.fish?<b className="dock-count">{view.counts.fish}</b>:null}</span></button>})}</>}

/** The little bar shown over the tank while arranging. */
export function TankSelection({view,api,setPanel}){
 if(!view?.tool)return null;
 const placing=view.tool.startsWith('place:'),item=view.scape.items.find(i=>i.id===view.selectedId),lim=item&&itemLimits(item.kind);
 return <div className="tank-selection" role="toolbar" aria-label="布景">
  <span>{placing?`安放${itemName(view.tool.slice(6))}`:item?itemName(item.kind):'布景中 · 轻点缸里一件摆设'}</span>
  {!placing&&item&&<>
   <button aria-label="缩小" disabled={item.scale<=lim.min+.001} onClick={()=>cmd(api,'scale',{id:item.id,scale:item.scale/1.1})}><Minus size={15}/></button>
   <button aria-label="放大" disabled={item.scale>=lim.max-.001} onClick={()=>cmd(api,'scale',{id:item.id,scale:item.scale*1.1})}><Plus size={15}/></button>
   <button aria-label="左右翻转" onClick={()=>cmd(api,'flip',item.id)}><FlipHorizontal2 size={15}/></button>
   <button aria-label="收起这件摆设" onClick={()=>cmd(api,'remove',item.id)}><Trash2 size={15}/></button>
  </>}
  <i/>
  <button disabled={!view.canUndo} aria-label="撤销" onClick={()=>cmd(api,'undo')}><Undo2 size={15}/></button>
  <button className="tank-done" onClick={()=>api()?.clear()}><Check size={14}/>摆好了</button>
 </div>;
}

function PlantThumb({kind}){
 const ref=useRef(null);
 useEffect(()=>{
  const c=ref.current,x=c.getContext('2d'),spec=PLANTS[kind],tall=spec.surface?3.2:Math.min(spec.height,3.6),unit=Math.min(150/(tall+.5),190/(spec.width+.5)),p=paintPlant(kind,31,unit*2,spec.surface?tall*unit*2:0);
  x.clearRect(0,0,c.width,c.height);if(p)x.drawImage(p.canvas,c.width/2-p.rootX,c.height-8-p.rootY);
 },[kind]);
 return <canvas ref={ref} width="400" height="320" aria-hidden="true"/>;
}
const SHELF_TABS=[['stone','山石'],['plant','草木'],['ornament','摆件'],['preset','缸景'],['water','水与砂']];
/**
 * The scenery shelf, docked at the bottom while arranging. A click drops a piece into a free
 * spot of the tank; dragging one out sets it down wherever it is let go (on a stone, too).
 * It stays open, so a whole scape can be laid out without opening anything again.
 */
export function TankShelf({view,api}){
 const [tab,setTab]=useState('stone'),[folded,setFolded]=useState(false),[carrying,setCarrying]=useState(null),ref=useRef(null),full=view.itemsFull;
 const avoid=()=>['.tank-shelf','.tank-selection','.scene-actions'].map(q=>document.querySelector(q)?.getBoundingClientRect()).filter(r=>r&&r.width).map(r=>({x:r.left,y:r.top,w:r.width,h:r.height}));
 const add=kind=>{if(!full)api()?.add(kind,avoid())};
 function grab(e,kind){
  if(e.button!==0||full)return;
  const start={x:e.clientX,y:e.clientY,id:e.pointerId,touch:e.pointerType==='touch'};let moving=false;
  const move=ev=>{
   if(ev.pointerId!==start.id)return;const dx=ev.clientX-start.x,dy=ev.clientY-start.y;
   if(!moving){if(start.touch?!(dy<-8&&Math.abs(dy)>Math.abs(dx)):Math.hypot(dx,dy)<6)return;moving=true;setCarrying(kind)}
   ev.preventDefault();api()?.hover(kind,ev.clientX,ev.clientY);
  };
  const end=ev=>{
   if(ev.pointerId!==start.id)return;window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',end,true);window.removeEventListener('pointercancel',end,true);
   if(moving){setCarrying(null);if(ev.type==='pointerup')api()?.drop(kind,ev.clientX,ev.clientY);else api()?.hover(null)}
   else if(ev.type==='pointerup'&&ev.target.closest?.('[data-kind]')?.dataset.kind===kind)add(kind);
  };
  window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',end,true);window.addEventListener('pointercancel',end,true);
 }
 const piece=(kind,name,thumb)=><button key={kind} type="button" data-kind={kind} className="tank-piece" disabled={full} title={`${name} · 点一下放进缸里，或拖到想放的地方`} onPointerDown={e=>grab(e,kind)} onClick={e=>{if(e.detail===0)add(kind)}} onDragStart={e=>e.preventDefault()}>{thumb}<span>{name}</span></button>;
 const scenery=group=>Object.entries(SCENERY).filter(([k,v])=>v.group===group&&TANK_ART[k]).map(([kind,v])=>piece(kind,v.name,<img src={BASE+TANK_ART[kind].file} alt="" draggable="false"/>));
 return <section ref={ref} className={`tank-shelf ${folded?'folded':''} ${carrying||view.dragging?'carrying':''}`} aria-label="布景素材">
  <header>
   <div className="tank-shelf-tabs" role="tablist">{SHELF_TABS.map(([id,name])=><button key={id} type="button" role="tab" aria-selected={tab===id} onClick={()=>{setTab(id);setFolded(false)}}>{name}</button>)}</div>
   <span className="tank-shelf-note">{full?`缸里摆满了（${MAX_ITEMS} 件），先收起一件`:tab==='preset'?'换一缸景，鱼都留着':tab==='water'?'底砂、水色、背景':`点一下放进缸里 · 拖出来放到想放的地方 · ${view.counts.items}/${MAX_ITEMS}`}</span>
   <button type="button" className="tank-shelf-fold" aria-label={folded?'展开素材架':'收起素材架'} onClick={()=>setFolded(!folded)}>{folded?<ChevronUp size={17}/>:<ChevronDown size={17}/>}</button>
  </header>
  {!folded&&<div className="tank-shelf-row" role="tabpanel">
   {tab==='stone'&&scenery('stone')}
   {tab==='ornament'&&scenery('ornament')}
   {tab==='plant'&&<>{Object.entries(PLANTS).map(([kind,v])=>piece(kind,v.name,<PlantThumb kind={kind}/>))}{scenery('wood')}</>}
   {tab==='preset'&&<>{PRESETS.map(p=><button key={p.id} type="button" className="tank-piece wide" title={p.note} onClick={()=>cmd(api,'preset',p.id)}><img src={`${BASE}assets/tank/presets/${p.id}.webp`} alt="" draggable="false"/><span>{p.name}</span></button>)}
    <button type="button" className="tank-piece wide tank-piece-clear" onClick={()=>cmd(api,'clearScape')}><RefreshCw size={22}/><span>清空，从头开缸</span></button></>}
   {tab==='water'&&<>
    <div className="tank-shelf-group"><small>底砂</small>{SUBSTRATES.map(x=><button key={x.id} type="button" className="tank-chip" aria-pressed={view.scape.substrate===x.id} title={x.note} onClick={()=>cmd(api,'substrate',x.id)}><i className={`sand-${x.id}`}/>{x.name}</button>)}</div>
    <div className="tank-shelf-group"><small>水色</small>{WATERS.map(w=><button key={w.id} type="button" className="tank-chip" aria-pressed={view.scape.water===w.id} title={w.note} onClick={()=>cmd(api,'water',w.id)}><i style={{background:`linear-gradient(${w.day[0]},${w.day[1]} 60%,${w.day[2]})`}}/>{w.name}</button>)}</div>
    <div className="tank-shelf-group"><small>背景</small>{BACKDROPS.map(b=><button key={b.id} type="button" className="tank-chip" aria-pressed={view.scape.backdrop===b.id} title={b.note} onClick={()=>cmd(api,'backdrop',b.id)}>{b.name}</button>)}</div>
   </>}
  </div>}
 </section>;
}

const days=t=>Math.max(1,Math.floor((Date.now()-t)/86400000)+1);
const hunger=s=>s>.6?'吃饱了':s>.3?'不饿':s>.15?'有点饿':'饿了，等你投食';
function FishRow({fish,view,api,open,onToggle,onEdit}){
 const [name,setName]=useState(fish.name),[sure,setSure]=useState(false),byId=id=>view.fish.find(f=>f.id===id)?.name;
 useEffect(()=>{setName(fish.name);setSure(false)},[fish.id,open]);
 const thumb=view.thumbs?.[fish.id],relation=[fish.mate&&`伴侣 ${byId(fish.mate)}`,fish.friends.length&&`知己 ${fish.friends.map(byId).filter(Boolean).join('、')}`,fish.parents&&`${fish.parents.map(byId).filter(Boolean).join(' 与 ')||'爸妈'}的孩子`].filter(Boolean).join(' · ');
 return <div className={`tank-fish-row ${open?'open':''}`}>
  <button className="tank-fish-head" aria-expanded={open} onClick={onToggle}>
   <span className="tank-fish-thumb">{thumb?<img src={thumb} alt=""/>:null}</span>
   <span className="tank-fish-info"><strong>{fish.name}{fish.mate&&<Heart size={13}/>}{fish.parents&&<Baby size={14}/>}</strong><small>{TEMPERS.find(t=>t.id===fish.temper)?.name} · 入缸第 {days(fish.bornAt)} 天 · {fish.adult?'已长成':`还在长 ${Math.round(fish.growth*100)}%`} · {hunger(fish.satiety)}</small>{relation&&<small>{relation}</small>}</span>
  </button>
  {open&&<div className="tank-fish-detail">
   <label className="tank-name">名字<span><input aria-label={`${fish.name}的名字`} maxLength={MAX_NAME} value={name} onChange={e=>setName(e.target.value)} onBlur={()=>{if(name.trim()&&name.trim()!==fish.name)cmd(api,'updateFish',{id:fish.id,name:name.trim()})}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></span></label>
   <label className="brush-control">长成后的个头<input aria-label={`${fish.name}的个头`} type="range" min=".5" max="1.6" step=".05" value={fish.size} onChange={e=>cmd(api,'updateFish',{id:fish.id,size:Number(e.target.value)})}/><span>{Math.round(fish.size*100)}%</span></label>
   <div className="tank-choices" role="group" aria-label="性子">{TEMPERS.map(t=><button key={t.id} aria-pressed={fish.temper===t.id} title={t.note} onClick={()=>cmd(api,'updateFish',{id:fish.id,temper:t.id})}>{t.name}</button>)}</div>
   <div className="tank-buttons"><button className="text-button" onClick={onEdit}><Pencil size={15}/>再画一画</button>
    {sure?<><button className="text-button tank-danger" onClick={()=>cmd(api,'removeFish',fish.id)}>确定放生{fish.name}</button><button className="text-button" onClick={()=>setSure(false)}>再想想</button></>:<button className="text-button" onClick={()=>setSure(true)}><Trash2 size={15}/>放生</button>}</div>
  </div>}
 </div>;
}
function Album({view,api,onDraw,onEdit}){
 const [open,setOpen]=useState(null);
 return <div className="tank-panel">
  <div className="tank-album-head"><span>缸中 {view.counts.fish} / {MAX_FISH} 尾{view.counts.mates?` · 成对 ${view.counts.mates}`:''}{view.counts.fry?` · 缸里出生 ${view.counts.fry}`:''}</span><button className="primary-button" disabled={view.full} onClick={onDraw}><Paintbrush size={16}/>画一尾新的</button></div>
  {view.fish.length===0?<div className="empty-state"><Paintbrush size={30}/><p>缸里还没有鱼。落一笔，就有了。</p></div>:
   <div className="tank-fish-list">{view.fish.map(f=><FishRow key={f.id} fish={f} view={view} api={api} open={open===f.id} onToggle={()=>setOpen(open===f.id?null:f.id)} onEdit={()=>onEdit(f.id)}/>)}</div>}
  <p className="inline-note">常在一处游的鱼会结伴；长成的一对吃饱了、待够了，缸里会多出像它们俩的小鱼。饿着不会有事，只是长得慢。</p>
 </div>;
}

export function TankPanels({panel,view,api,onClose,setPanel}){
 const [editId,setEditId]=useState(null);
 useEffect(()=>{if(panel!=='tank-studio')setEditId(null)},[panel]);
 if(!view||!panel?.startsWith('tank-'))return null;
 const name=panel.slice(5);
 if(name==='studio')return <TankStudio key={editId||'new'} api={api} view={view} editId={editId} onClose={onClose} onBack={editId?()=>setPanel('tank-fish'):null}/>;
 const titles={fish:['鱼谱','缸里的每一尾，都记在这里。']};
 if(!titles[name])return null;const [title,subtitle]=titles[name];
 return <Panel title={title} subtitle={subtitle} onClose={onClose} wide>
  {name==='fish'&&<Album view={view} api={api} onDraw={()=>{setEditId(null);setPanel('tank-studio')}} onEdit={id=>{setEditId(id);setPanel('tank-studio')}}/>}
 </Panel>;
}
