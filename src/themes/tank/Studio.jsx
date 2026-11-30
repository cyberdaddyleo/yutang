import {useEffect,useRef,useState} from 'react';
import {Undo2,Redo2,Trash2,Paintbrush,PenLine,Droplets,PaintBucket,Eraser,Dices,ArrowRight,ArrowLeft,FlipHorizontal2,Palette} from 'lucide-react';
import {Panel} from '../../components/Panel.jsx';
import {PIGMENTS,TOOLS,EYES,TEMPERS,MAX_NAME} from './catalog.js';
import {TEMPLATES,templateById} from './templates.js';
import {Painter,BOARD_W,BOARD_H,TOOL_SPEC} from './paint.js';
import {trimSprite} from './sprites.js';
import {drawSwimmer,drawEye} from './fish-draw.js';
import {randomName} from './names.js';
import {DESIGNS,PALETTES,paintDesign,randomDesign,colorize} from './designs.js';

const BASE=import.meta.env.BASE_URL;

const TOOL_ICON={brush:Paintbrush,liner:PenLine,wash:Droplets,fill:PaintBucket,eraser:Eraser};
const STEPS=[['draw','一 · 落墨'],['eye','二 · 点睛入缸']];

function EyeGlyph({style}){
 const ref=useRef(null);
 useEffect(()=>{const c=ref.current,x=c.getContext('2d');x.clearRect(0,0,44,44);x.save();x.translate(22,22);if(style==='none'){x.strokeStyle='rgba(230,244,226,.6)';x.lineWidth=1.5;x.setLineDash([3,3]);x.beginPath();x.arc(0,0,9,0,Math.PI*2);x.stroke()}else drawEye(x,style,10,1,-1);x.restore()},[style]);
 return <canvas ref={ref} width="44" height="44" aria-hidden="true"/>;
}

export default function TankStudio({api,view,editId=null,onClose,onBack}){
 const board=useRef(null),layer=useRef(null),sheet=useRef(null),preview=useRef(null),ring=useRef(null),painter=useRef(null),active=useRef(false),sprite=useRef(null),live=useRef({});
 const lines=useRef(null),runner=useRef(null),source=useRef(null),named=useRef(false),[busy,setBusy]=useState(false),[gallery,setGallery]=useState(editId?'trace':'ready'),[picked,setPicked]=useState(null);
 const editing=view?.fish.find(f=>f.id===editId)||null;
 const [step,setStep]=useState('draw'),[template,setTemplate]=useState('free'),[mirror,setMirror]=useState(false);
 const [tool,setTool]=useState('brush'),[color,setColor]=useState(PIGMENTS[0].color),[size,setSize]=useState(14),[opacity,setOpacity]=useState(1),[ground,setGround]=useState('water');
 const [eye,setEye]=useState(null),[eyeStyle,setEyeStyle]=useState('round'),[eyeSize,setEyeSize]=useState(17),[facingLeft,setFacingLeft]=useState(true);
 const [name,setName]=useState(()=>editing?.name||randomName(view?.fish.map(f=>f.name)||[])),[temper,setTemper]=useState(editing?.temper||'lively'),[fishSize,setFishSize]=useState(editing?.size||1);
 const [,setRev]=useState(0),[empty,setEmpty]=useState(true),[hint,setHint]=useState('');
 live.current={eye,eyeStyle,eyeSize,facingLeft,step};

 const refresh=(left=facingLeft)=>{sprite.current=trimSprite(layer.current,left,260);setEmpty(!sprite.current);setRev(v=>v+1)};
 useEffect(()=>{
  if(!lines.current){lines.current=document.createElement('canvas');lines.current.width=BOARD_W;lines.current.height=BOARD_H}
  painter.current=new Painter(layer.current,sheet.current,lines.current);
  const source=editing&&api()?.sprite(editing.id);
  if(source){
   const box=painter.current.place(source.canvas,true);painter.current.undoStack.length=0;
   if(editing.eye&&editing.eye.style!=='none'){setEye({x:box.x+(1-editing.eye.x)*box.w,y:box.y+editing.eye.y*box.h});setEyeStyle(editing.eye.style);setEyeSize(Math.max(6,Math.min(44,Math.round(editing.eye.r*box.h))))}
   else if(editing.eye)setEyeStyle('none');
  }
  refresh(true);
  if(import.meta.env.DEV)window.__tankStudio={painter:painter.current,refresh:()=>refresh()};
  return()=>{runner.current?.cancel();if(import.meta.env.DEV)delete window.__tankStudio};
 },[]);
 // the eye is shown on the stroke sheet while it is being placed
 useEffect(()=>{
  const x=sheet.current.getContext('2d');x.clearRect(0,0,BOARD_W,BOARD_H);sheet.current.style.opacity=1;
  if(step==='eye'&&eye&&eyeStyle!=='none'){x.save();x.translate(eye.x,eye.y);drawEye(x,eyeStyle,eyeSize,1,facingLeft?-1:1);x.restore()}
 },[step,eye,eyeStyle,eyeSize,facingLeft]);
 // live preview: whatever is on the board, already swimming
 useEffect(()=>{
  const c=preview.current,ctx=c.getContext('2d'),s={x:.5,dir:1,yaw:0,goal:0,tail:0,phase:0,t:performance.now(),blink:3};let raf=0,dead=false;
  const frame=now=>{
   if(dead)return;const dt=Math.min(.05,(now-s.t)/1000);s.t=now;
   const dpr=Math.min(2,devicePixelRatio||1),b=c.getBoundingClientRect(),W=Math.max(60,Math.round(b.width*dpr)),H=Math.max(40,Math.round(b.height*dpr));if(c.width!==W||c.height!==H){c.width=W;c.height=H}
   const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#2b7f8c');g.addColorStop(1,'#0f3a48');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
   const sp=sprite.current;
   if(sp){
    const len=Math.min(W*.3,H*.72*sp.w/sp.h),margin=len*.6/W;
    s.x+=s.dir*dt*.16;if(s.x>1-margin&&s.dir>0){s.dir=-1;s.goal+=Math.PI}else if(s.x<margin&&s.dir<0){s.dir=1;s.goal+=Math.PI}
    s.yaw+=(s.goal-s.yaw)*(1-Math.exp(-dt*6));s.tail+=(s.yaw-s.tail)*(1-Math.exp(-dt*3));s.phase+=dt*6.4;s.blink-=dt;if(s.blink<-.14)s.blink=2+Math.random()*3;
    const v=live.current,e=v.step==='eye'&&v.eye&&v.eyeStyle!=='none'?{x:v.facingLeft?1-(v.eye.x-sp.box.x)/sp.box.w:(v.eye.x-sp.box.x)/sp.box.w,y:(v.eye.y-sp.box.y)/sp.box.h,r:v.eyeSize/sp.box.h,style:v.eyeStyle}:null;
    drawSwimmer(ctx,sp,s.x*W,H*.52+Math.sin(s.phase*.21)*H*.05,len,{head:s.yaw,tail:s.tail},s.phase,.42,0,e,s.blink<0?.12:1,1);
   }else{ctx.fillStyle='rgba(226,244,230,.55)';ctx.font=`${Math.round(13*dpr)}px "Songti SC","STSong","Noto Serif SC",serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('落下第一笔，它就在这里游起来',W/2,H/2)}
   raf=requestAnimationFrame(frame);
  };
  raf=requestAnimationFrame(frame);return()=>{dead=true;cancelAnimationFrame(raf)};
 },[]);
 useEffect(()=>{const key=e=>{if(!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='z'||step!=='draw')return;e.preventDefault();e.stopPropagation();if(e.shiftKey)painter.current.redo();else painter.current.undo();refresh()};window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true)},[step,facingLeft]);

 const pos=e=>{const r=board.current.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*BOARD_W,y:(e.clientY-r.top)/r.height*BOARD_H,pressure:e.pointerType==='pen'?e.pressure:0,time:e.timeStamp}};
 function down(e){
  if(e.button!==0||busy)return;const p=pos(e);setHint('');
  if(step==='eye'){const box=sprite.current?.box;setEye({x:p.x,y:p.y});if(box){const left=p.x<box.x+box.w/2;if(left!==facingLeft){setFacingLeft(left);refresh(left)}}if(eyeStyle==='none')setEyeStyle('round');return}
  if(tool==='fill'){const result=painter.current.fill(p.x,p.y,color,opacity);if(result==='leak')setHint('这一块没有封口，颜色会漏出去。把轮廓线连上，再点一下。');else if(result==='ok')refresh();return}
  e.preventDefault();board.current.setPointerCapture(e.pointerId);sheet.current.style.opacity=tool==='eraser'?1:opacity;
  painter.current.begin(tool,{color,size,opacity},p);active.current=true;
 }
 // a ring the size of the brush follows the pointer
 function hover(e){
  const el=ring.current,r=board.current.getBoundingClientRect(),spec=TOOL_SPEC[tool];
  if(!el||step!=='draw'||!spec||e.pointerType==='touch'){if(el)el.hidden=true;return}
  const d=Math.max(5,size*spec.width*r.width/BOARD_W);el.hidden=false;el.style.width=el.style.height=d+'px';el.style.transform=`translate(${e.clientX-r.left-d/2}px,${e.clientY-r.top-d/2}px)`;
 }
 function move(e){hover(e);if(!active.current)return;for(const c of e.nativeEvent.getCoalescedEvents?.()||[e])painter.current.move(pos(c))}
 function up(){if(!active.current)return;active.current=false;painter.current.end();refresh()}
 function act(what){runner.current?.cancel();painter.current[what]();if(what==='clear'){setEye(null);source.current=null;setPicked(null)}refresh()}
 const takenNames=()=>view?.fish.map(f=>f.name)||[];
 /** Paint a ready-made or random fish onto the board; its eye comes with it. */
 function applyDesign(design,{keepLines=false}={}){
  runner.current?.cancel();setHint('');setBusy(true);setStep('draw');setTemplate('free');setMirror(false);
  runner.current=paintDesign(painter.current,design,{keepLines,onDone:ok=>{
   runner.current=null;setBusy(false);if(!ok)return;
   source.current={type:'design',design};setFacingLeft(true);refresh(true);
   if(design.eye){setEye({x:design.eye.x,y:design.eye.y});setEyeStyle(design.eye.style);setEyeSize(design.eye.size)}else{setEye(null);setEyeStyle('none')}
   if(!named.current&&!editing){const n=design.name&&!takenNames().includes(design.name)&&[...design.name].length<=MAX_NAME?design.name:randomName(takenNames());setName(n)}
  }});
 }
 function pickReady(d){setPicked(d.id);applyDesign(d)}
 function pickRandom(){
  const was=source.current?.design;let d=randomDesign(Math.random);
  for(let k=0;k<8&&was&&d.shape===was.shape&&d.palette===(was.palette||was.composed?.palette);k++)d=randomDesign(Math.random);   // never the same fish twice in a row
  setPicked('random');applyDesign(d);
 }
 /** 一键上色 on the user's own outline; on a ready-made or random fish: the same body in new colours. */
 function recolor(){
  const src=source.current;
  if(src?.type==='design'){
   const was=src.design.composed?.palette||src.design.palette;let next=randomDesign(Math.random,{shape:src.design.shape||'fish'});
   for(let k=0;k<6&&next.palette===was;k++)next=randomDesign(Math.random,{shape:src.design.shape||'fish'});
   setPicked(null);applyDesign(next,{keepLines:true});return;
  }
  runner.current?.cancel();
  const result=colorize(painter.current,{facingLeft});
  if(!result){setHint('先画一个封口的轮廓（像个鸭蛋，留个尾巴也行），再点「一键上色」。');return}
  source.current={type:'color'};setHint(`换上了「${PALETTES.find(p=>p.id===result.palette)?.name||''}」的颜色。不喜欢就再点一下。`);
  if(!eye){setEye({x:result.eye.x,y:result.eye.y});setEyeSize(result.eye.size);if(eyeStyle==='none')setEyeStyle('round')}
  refresh();
 }
 function toEye(){if(empty){setHint('画面还是空的，先落几笔吧。');return}refresh();setStep('eye')}
 function finish(){
  const result=api()?.adopt({layer:layer.current,facingLeft,eye:eye&&eyeStyle!=='none'?{x:eye.x,y:eye.y,r:eyeSize,style:eyeStyle}:null,name:name.trim(),temper,size:fishSize,replaceId:editing?.id});
  if(result?.ok)onClose();else setHint(result?.message||'这尾鱼没能入缸，再试一次。');
 }
 const full=!editing&&view?.full,guide=templateById(template);
 return <Panel wide title={editing?`再画一画 · ${editing.name}`:'落笔成鱼'} subtitle={editing?'改几笔，换个模样；它还是它。':'画什么都好。点上眼睛，它就活了。'} onClose={onClose}>
  <div className={`tank-studio step-${step}`}>
   <ol className="tank-steps">{STEPS.map(([id,label])=><li key={id} className={step===id?'current':''}>{label}</li>)}</ol>
   <div className="tank-studio-main">
    {step==='draw'&&<aside className="tank-templates" aria-label="成品与描红底稿">
     <div className="tank-seg" role="tablist">{[['ready','成品'],['trace','描红']].map(([id,label])=><button key={id} type="button" role="tab" aria-selected={gallery===id} onClick={()=>setGallery(id)}>{label}</button>)}</div>
     {gallery==='ready'?<>
      <button type="button" className="tank-random" aria-pressed={picked==='random'} onClick={pickRandom}><Dices size={17}/>随机一尾</button>
      <div className="tank-ready">{DESIGNS.map(d=><button key={d.id} type="button" data-id={d.id} aria-pressed={picked===d.id} title={d.name} onClick={()=>pickReady(d)}><img src={`${BASE}assets/tank/designs/${d.id}.webp`} alt="" draggable="false" onError={e=>{e.currentTarget.style.visibility='hidden'}}/><span>{d.name}</span></button>)}</div>
      <p className="inline-note">选一尾，再添几笔，就是你的了。</p>
     </>:<>
     <div>{TEMPLATES.map(t=><button key={t.id} type="button" aria-pressed={template===t.id} onClick={()=>setTemplate(t.id)}><svg viewBox="0 0 900 600" aria-hidden="true">{t.paths.map((d,i)=><path key={i} d={d}/>)}{!t.paths.length&&<path d="M240 330 C330 180 430 420 520 280 S680 250 700 300"/>}</svg><span>{t.name}</span></button>)}</div>
     <button type="button" className="text-button" onClick={()=>{setMirror(!mirror);setFacingLeft(mirror);refresh(mirror)}}><FlipHorizontal2 size={15}/>底稿调头</button>
     <p className="inline-note">照着描个轮廓，再点右边「一键上色」。</p>
     </>}
    </aside>}
    <div className="tank-board-wrap">
     <div ref={board} className={`tank-board ground-${ground} ${step==='eye'?'dotting':''} ${busy?'busy':''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onPointerLeave={()=>{if(ring.current)ring.current.hidden=true}}>
      {step==='draw'&&guide.paths.length>0&&<svg className="tank-guide" viewBox="0 0 900 600" aria-hidden="true" style={mirror?{transform:'scaleX(-1)'}:undefined}>{guide.paths.map((d,i)=><path key={i} d={d}/>)}</svg>}
      <canvas ref={layer} width={BOARD_W} height={BOARD_H} aria-label="画鱼的画布"/>
      <canvas ref={sheet} width={BOARD_W} height={BOARD_H} aria-hidden="true"/>
      <i ref={ring} className="tank-brush-ring" hidden aria-hidden="true"/>
      <span className="tank-board-note">{step==='eye'?(eye?'再点一下，可以挪动眼睛':'轻点鱼眼的位置，为它点睛'):facingLeft?'鱼头 ←':'→ 鱼头'}</span>
     </div>
     <canvas ref={preview} className="tank-preview" aria-label="入水预览"/>
    </div>
    {step==='draw'?<aside className="tank-tools">
     <div className="tank-tool-row" role="group" aria-label="画具">{TOOLS.map(t=>{const Icon=TOOL_ICON[t.id];return <button key={t.id} type="button" title={t.note} aria-pressed={tool===t.id} onClick={()=>setTool(t.id)}><Icon size={18}/><span>{t.name}</span></button>})}</div>
     <p className="tank-eyebrow">颜料</p>
     <div className="tank-pigments">{PIGMENTS.map(p=><button key={p.id} type="button" title={p.name} aria-label={p.name} aria-pressed={color===p.color} style={{background:p.color}} onClick={()=>{setColor(p.color);if(tool==='eraser')setTool('brush')}}/>)}<label className="custom-color" title="自调一色"><input aria-label="自调颜色" type="color" value={color} onChange={e=>{setColor(e.target.value);if(tool==='eraser')setTool('brush')}}/></label></div>
     <label className="brush-control">笔粗<input aria-label="笔粗" type="range" min="2" max="60" value={size} onChange={e=>setSize(Number(e.target.value))}/><span>{size}</span></label>
     <label className="brush-control">浓淡<input aria-label="浓淡" type="range" min="10" max="100" step="5" value={Math.round(opacity*100)} onChange={e=>setOpacity(Number(e.target.value)/100)}/><span>{Math.round(opacity*100)}%</span></label>
     <div className="tank-actions"><button type="button" className="icon-button" aria-label="撤销" title="撤销 ⌘Z" disabled={!painter.current?.canUndo} onClick={()=>act('undo')}><Undo2 size={18}/></button><button type="button" className="icon-button" aria-label="重做" disabled={!painter.current?.canRedo} onClick={()=>act('redo')}><Redo2 size={18}/></button><button type="button" className="icon-button" aria-label="清空重画" disabled={empty} onClick={()=>act('clear')}><Trash2 size={17}/></button>
      <span className="tank-ground" role="group" aria-label="画纸底色">{[['water','水色'],['paper','宣纸']].map(([id,label])=><button key={id} type="button" aria-pressed={ground===id} onClick={()=>setGround(id)}>{label}</button>)}</span></div>
     <button type="button" className="tank-magic" disabled={empty||busy} onClick={recolor}><Palette size={17}/>{source.current?'换个花色':'一键上色'}</button>
     <p className="inline-note tank-hint" role="status">{hint||(busy?'落墨中……':source.current?'可以接着添几笔：画斑点、改颜色都行。':'毛笔快则细、慢则润；画个封口的轮廓，可以一键上色。')}</p>
     <button type="button" className="primary-button" disabled={empty||full||busy} onClick={toEye}>画好了，去点睛<ArrowRight size={17}/></button>
     {full&&<p className="inline-note">缸里已经住满了，先在「鱼谱」里放生一尾。</p>}
    </aside>:<aside className="tank-tools tank-finish">
     <p className="tank-eyebrow">点睛</p>
     <div className="tank-eyes" role="group" aria-label="眼睛样式">{EYES.map(e=><button key={e.id} type="button" aria-pressed={eyeStyle===e.id} onClick={()=>setEyeStyle(e.id)}><EyeGlyph style={e.id}/><span>{e.name}</span></button>)}</div>
     {eyeStyle!=='none'&&<label className="brush-control">眼睛大小<input aria-label="眼睛大小" type="range" min="6" max="44" value={eyeSize} onChange={e=>setEyeSize(Number(e.target.value))}/><span>{eyeSize}</span></label>}
     <div className="tank-facing"><span>鱼头朝{facingLeft?'左':'右'}</span><button type="button" className="text-button" onClick={()=>{setFacingLeft(!facingLeft);refresh(!facingLeft)}}><FlipHorizontal2 size={15}/>它其实朝{facingLeft?'右':'左'}</button></div>
     <label className="tank-name">给它起个名字<span><input aria-label="鱼的名字" maxLength={MAX_NAME} value={name} onChange={e=>{named.current=true;setName(e.target.value)}} placeholder="名字"/><button type="button" className="icon-button" aria-label="换一个名字" title="换一个" onClick={()=>{named.current=true;setName(randomName([...(view?.fish.map(f=>f.name)||[]),name]))}}><Dices size={18}/></button></span></label>
     <p className="tank-eyebrow">性子</p>
     <div className="tank-tempers" role="group" aria-label="性子">{TEMPERS.map(t=><button key={t.id} type="button" aria-pressed={temper===t.id} title={t.note} onClick={()=>setTemper(t.id)}><strong>{t.name}</strong><small>{t.note}</small></button>)}</div>
     <label className="brush-control">长成后的个头<input aria-label="长成后的个头" type="range" min=".5" max="1.6" step=".05" value={fishSize} onChange={e=>setFishSize(Number(e.target.value))}/><span>{Math.round(fishSize*100)}%</span></label>
     <p className="inline-note tank-hint" role="status">{hint||(editing?'改好了就放回去，它的年岁和伙伴都还在。':'新鱼入缸时还没长足，喂几口就长成。')}</p>
     <div className="tank-finish-buttons"><button type="button" className="text-button" onClick={()=>{setStep('draw');setHint('')}}><ArrowLeft size={15}/>再改几笔</button><button type="button" className="primary-button" disabled={!name.trim()||empty} onClick={finish}>{editing?'放回鱼缸':'放入鱼缸'}<ArrowRight size={17}/></button></div>
    </aside>}
   </div>
   {onBack&&<button type="button" className="text-button tank-back" onClick={onBack}><ArrowLeft size={15}/>回到鱼谱</button>}
  </div>
 </Panel>;
}
