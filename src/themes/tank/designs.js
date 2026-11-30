// 成品、随机与一键上色. The studio can paint a finished fish for you, put a new one together from a
// body, a palette of Chinese pigments and a pattern, or colour in an outline the user drew. Every
// fish is laid down with the studio's own brush and bucket (paint.js), so it looks drawn, and the
// user can go on drawing over it. Board coordinates: 900 x 600, head to the left.
import {growMask,paintRegion,hexToRgb,BOARD_W,BOARD_H} from './paint.js';

export function seededRandom(seed){let a=(seed|0)+0x9e3779b9|0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const pick=(rng,list)=>list[Math.floor(rng()*list.length)%list.length];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rgba=(hex,a)=>{const [r,g,b]=hexToRgb(hex);return `rgba(${r},${g},${b},${a})`};
function mixHex(a,b,t){const x=hexToRgb(a),y=hexToRgb(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')}

// ------------------------------------------------------------------ paths
/** Points every `step` px along an SVG path (M L H V C Q Z, absolute or relative). */
export function samplePath(d,step=4){
 const tok=String(d).match(/[MLHVCQZmlhvcqz]|-?\d*\.?\d+(?:e-?\d+)?/g)||[],pts=[];
 let i=0,cmd='',x=0,y=0,sx=0,sy=0;
 const num=()=>parseFloat(tok[i++]),push=(a,b)=>pts.push([a,b]);
 const line=(x1,y1)=>{const n=Math.max(1,Math.ceil(Math.hypot(x1-x,y1-y)/step));for(let k=1;k<=n;k++)push(x+(x1-x)*k/n,y+(y1-y)*k/n);x=x1;y=y1};
 const cubic=(x1,y1,x2,y2,x3,y3)=>{const len=Math.hypot(x1-x,y1-y)+Math.hypot(x2-x1,y2-y1)+Math.hypot(x3-x2,y3-y2),n=Math.max(2,Math.ceil(len/step));
  for(let k=1;k<=n;k++){const t=k/n,u=1-t;push(u*u*u*x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*x3,u*u*u*y+3*u*u*t*y1+3*u*t*t*y2+t*t*t*y3)}x=x3;y=y3};
 while(i<tok.length){
  if(/^[a-zA-Z]$/.test(tok[i]))cmd=tok[i++];
  const C=cmd.toUpperCase(),rel=cmd!==C,ox=rel?x:0,oy=rel?y:0;
  if(C==='M'){x=num()+ox;y=num()+oy;sx=x;sy=y;push(x,y);cmd=rel?'l':'L'}
  else if(C==='L')line(num()+ox,num()+oy);
  else if(C==='H')line(num()+ox,y);
  else if(C==='V')line(x,num()+oy);
  else if(C==='C')cubic(num()+ox,num()+oy,num()+ox,num()+oy,num()+ox,num()+oy);
  else if(C==='Q'){const qx=num()+ox,qy=num()+oy,ex=num()+ox,ey=num()+oy;cubic(x+2/3*(qx-x),y+2/3*(qy-y),ex+2/3*(qx-ex),ey+2/3*(qy-ey),ex,ey)}
  else if(C==='Z'){line(sx,sy);cmd=''}
  else i++;
 }
 return pts;
}
/** A hand-placed polyline made into a smooth curve (Catmull-Rom), about every 4 px. */
export function smoothLine(pts){
 if(pts.length<3)return pts.map(p=>[...p]);const out=[];
 for(let i=0;i<pts.length-1;i++){
  const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)],n=Math.max(2,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/4));
  for(let k=0;k<n;k++){const t=k/n,t2=t*t,t3=t2*t;out.push([0,1].map(j=>.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)))}
 }
 out.push([...pts.at(-1)]);return out;
}
const ring=(cx,cy,r,n=14)=>Array.from({length:n+1},(_,i)=>[cx+Math.cos(i/n*6.283)*r,cy+Math.sin(i/n*6.283)*r]);

// ------------------------------------------------------------------ pigments and patterns
const C={zhusha:'#d2402c',yanzhi:'#a82d4a',shuhong:'#f0716b',tenghuang:'#f4b52a',zheshi:'#a4603a',jin:'#d9a94a',shilv:'#2a9d7f',sanlv:'#8fcfa8',shiqing:'#1f7fb5',huaqing:'#27466e',dianlan:'#5b6fc0',zi:'#7c5aa6',mo:'#1d1c1b',danmo:'#7b7a78',bai:'#fbf8ef',fen:'#f6c9cf'};

/** Colour schemes in the studio's pigments. patterns: which markings suit them. */
export const PALETTES=Object.freeze([
 {id:'dan',name:'丹顶',line:C.yanzhi,body:C.bai,belly:'#ffffff',fin:'#f59a8e',tail:C.shuhong,accent:C.zhusha,patterns:['cap','cap','patches']},
 {id:'kohaku',name:'红白',line:C.mo,body:C.bai,belly:'#ffffff',fin:'#f7ece6',tail:'#f4a090',accent:C.zhusha,patterns:['patches','patches','cap']},
 {id:'sanke',name:'三色',line:C.mo,body:C.bai,belly:'#ffffff',fin:'#f5efe6',tail:'#f2b3a6',accent:C.zhusha,accent2:C.mo,patterns:['patches']},
 {id:'qinghua',name:'青花',line:C.huaqing,body:C.bai,belly:'#ffffff',fin:'#a9cfe6',tail:'#7fb3d9',accent:C.shiqing,accent2:C.dianlan,patterns:['scales','spots','stripes','back']},
 {id:'jin',name:'金鳞',line:C.zheshi,body:C.tenghuang,belly:'#fff3cf',fin:'#f0c86a',tail:C.jin,accent:'#e0891f',accent2:'#fff6d8',patterns:['scales','scales','back','spots']},
 {id:'mo',name:'水墨',line:C.mo,body:'#9a9893',belly:'#e6e3da',fin:'#5c5a56',tail:'#46443f',accent:C.mo,accent2:'#3a3836',patterns:['freckles','back','spots','stripes']},
 {id:'bi',name:'碧玉',line:'#1f5a4a',body:C.sanlv,belly:'#e8f6e6',fin:'#5fbf9c',tail:C.shilv,accent:C.shilv,accent2:C.shiqing,patterns:['stripes','spots','back','scales']},
 {id:'yanzhi',name:'胭脂',line:C.yanzhi,body:C.fen,belly:'#fff4f3',fin:'#f49aa3',tail:C.shuhong,accent:C.yanzhi,accent2:C.bai,patterns:['spots','patches','back','freckles']},
 {id:'dian',name:'靛紫',line:C.huaqing,body:C.dianlan,belly:'#d5daf5',fin:'#9b7cc4',tail:C.zi,accent:C.huaqing,accent2:C.fen,patterns:['scales','back','spots']},
 {id:'ju',name:'橘红',line:C.zheshi,body:'#ef7d3c',belly:'#fde3c6',fin:'#f6a866',tail:'#ec8a46',accent:C.zhusha,accent2:C.bai,patterns:['back','spots','stripes','cap']},
 {id:'shiqing',name:'石青',line:C.huaqing,body:'#6fb4dc',belly:'#e4f2fa',fin:'#a8d4ec',tail:C.shiqing,accent:C.huaqing,accent2:C.bai,patterns:['stripes','back','spots','scales']},
 {id:'xing',name:'杏黄',line:C.zheshi,body:'#f7d27c',belly:'#fff6dc',fin:'#f3b35a',tail:'#e79a45',accent:C.zheshi,accent2:C.zhusha,patterns:['spots','freckles','stripes']},
]);
export const PATTERN_KINDS=['plain','cap','patches','spots','stripes','scales','freckles','back'];

function wobble(ctx,cx,cy,rx,ry,rng,rot=0,n=14,amount=.32){
 const pts=Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2,k=1-amount/2+amount*rng();return [cx+Math.cos(a+rot)*rx*k,cy+Math.sin(a+rot)*ry*k]});
 ctx.beginPath();for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n],m=[(p[0]+q[0])/2,(p[1]+q[1])/2];if(!i)ctx.moveTo((pts[n-1][0]+p[0])/2,(pts[n-1][1]+p[1])/2);ctx.quadraticCurveTo(p[0],p[1],m[0],m[1])}ctx.closePath();
}
const soft=(ctx,px)=>{try{ctx.filter=`blur(${px}px)`}catch{}};
/**
 * Paint a marking over the box of a body (it is cut to the body afterwards, so it may run over).
 * b: {x0,y0,x1,y1,w,h,cx,cy}; head: 'left'|'right'.
 */
export function paintPattern(ctx,kind,b,p,rng,head='left'){
 const hx=t=>head==='left'?b.x0+b.w*t:b.x1-b.w*t;    // 0 at the head, 1 at the tail
 ctx.save();
 if(kind==='cap'){soft(ctx,2.2);ctx.fillStyle=p.accent;wobble(ctx,hx(.2),b.y0+b.h*.26,b.w*.27,b.h*.4,rng,(head==='left'?-.25:.25),16,.14);ctx.fill()}
 else if(kind==='patches'){
  soft(ctx,1.3);ctx.fillStyle=p.accent;const n=2+Math.floor(rng()*3);
  for(let i=0;i<n;i++){const t=.16+(i+.2+rng()*.6)/n*.68;wobble(ctx,hx(t),b.y0+b.h*(.2+.22*rng()),b.w*(.07+.07*rng()),b.h*(.2+.12*rng()),rng,rng()*3,14,.4);ctx.fill()}
  if(p.accent2){ctx.fillStyle=p.accent2;const k=3+Math.floor(rng()*4);for(let i=0;i<k;i++){wobble(ctx,hx(.25+.6*rng()),b.y0+b.h*(.12+.4*rng()),b.h*(.04+.05*rng()),b.h*(.035+.04*rng()),rng,rng()*3,10,.45);ctx.fill()}}
 }
 else if(kind==='spots'){
  soft(ctx,.7);const n=10+Math.floor(rng()*10);
  for(let i=0;i<n;i++){const r=b.h*(.025+.05*rng()),y=b.y0+b.h*(.08+.72*rng()**1.4);ctx.globalAlpha=.75+.25*rng();ctx.fillStyle=p.accent2&&rng()<.3?p.accent2:p.accent;wobble(ctx,hx(.2+.72*rng()),y,r,r*.9,rng,0,9,.25);ctx.fill()}
 }
 else if(kind==='stripes'){
  soft(ctx,1.4);ctx.fillStyle=p.accent;ctx.globalAlpha=.88;const n=3+Math.floor(rng()*3);
  for(let i=0;i<n;i++){const t=.24+i/(n-1||1)*.6+(rng()-.5)*.04,x=hx(t),w=b.w*(.025+.025*rng()),bend=(rng()-.5)*b.w*.05;
   ctx.beginPath();ctx.moveTo(x-w,b.y0-4);ctx.quadraticCurveTo(x-w*.8+bend,b.cy,x-w*.3,b.y0+b.h*(.7+.2*rng()));ctx.lineTo(x+w*.3,b.y0+b.h*(.72+.2*rng()));ctx.quadraticCurveTo(x+w*.8+bend,b.cy,x+w,b.y0-4);ctx.closePath();ctx.fill()}
 }
 else if(kind==='scales'){
  const s=clamp(b.h*.085,9,22);ctx.strokeStyle=p.accent;ctx.globalAlpha=.6;ctx.lineWidth=Math.max(1.6,s*.14);ctx.lineCap='round';
  for(let row=0,y=b.y0+s*.9;y<b.y1-s*.4;row++,y+=s*.78)for(let t=.26+(row%2)*.035;t<.95;t+=s*1.05/b.w){const x=hx(t),dir=head==='left'?1:-1;ctx.beginPath();ctx.arc(x,y,s*.5,dir>0?-Math.PI/2:Math.PI/2,dir>0?Math.PI/2:Math.PI*1.5,false);ctx.stroke()}
 }
 else if(kind==='freckles'){
  const n=22+Math.floor(rng()*16);for(let i=0;i<n;i++){const r=1.6+rng()*3.2;ctx.globalAlpha=.55+.4*rng();ctx.fillStyle=p.accent2||p.accent;ctx.beginPath();ctx.arc(hx(.12+.85*rng()),b.y0+b.h*(.06+.6*rng()),r,0,Math.PI*2);ctx.fill()}
 }
 else if(kind==='back'){
  soft(ctx,2.5);ctx.fillStyle=p.accent;ctx.globalAlpha=.75;ctx.beginPath();ctx.moveTo(b.x0-10,b.y0-10);ctx.lineTo(b.x1+10,b.y0-10);
  for(let k=0;k<=12;k++){const t=1-k/12;ctx.lineTo(b.x0+b.w*t,b.y0+b.h*(.34+.08*Math.sin(t*9+rng()*2)))}ctx.closePath();ctx.fill();
 }
 ctx.restore();
}
/** Volume for any body: a darker back, a pale belly, a sheen along the upper flank. */
export function paintShade(ctx,b,p){
 const top=mixHex(p.body,p.line,.32),g=ctx.createLinearGradient(0,b.y0,0,b.y1);
 g.addColorStop(0,rgba(top,.5));g.addColorStop(.36,rgba(top,0));g.addColorStop(.6,rgba(p.belly||'#ffffff',0));g.addColorStop(1,rgba(p.belly||'#ffffff',.7));
 ctx.fillStyle=g;ctx.fillRect(b.x0-4,b.y0-4,b.w+8,b.h+8);
 ctx.save();soft(ctx,4);ctx.fillStyle='rgba(255,255,255,.2)';ctx.beginPath();ctx.ellipse(b.cx,b.y0+b.h*.3,b.w*.32,b.h*.07,0,0,Math.PI*2);ctx.fill();ctx.restore();
}
/** Fins: deeper at the root, glassy toward the edge, with fine rays. */
export function paintFin(ctx,b,from,p,color){
 const far=Math.max(...[[b.x0,b.y0],[b.x1,b.y0],[b.x0,b.y1],[b.x1,b.y1]].map(([x,y])=>Math.hypot(x-from[0],y-from[1])));
 const g=ctx.createRadialGradient(from[0],from[1],0,from[0],from[1],far);g.addColorStop(0,rgba(mixHex(color,p.line,.25),.55));g.addColorStop(.55,rgba(color,0));g.addColorStop(1,'rgba(255,255,255,.4)');
 ctx.fillStyle=g;ctx.fillRect(b.x0-4,b.y0-4,b.w+8,b.h+8);
 const angles=[[b.x0,b.y0],[b.x1,b.y0],[b.x0,b.y1],[b.x1,b.y1],[b.cx,b.cy]].map(([x,y])=>Math.atan2(y-from[1],x-from[0]));
 const mid=angles[4];let lo=0,hi=0;for(const a of angles.slice(0,4)){let d=a-mid;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;lo=Math.min(lo,d);hi=Math.max(hi,d)}
 const n=Math.max(4,Math.min(11,Math.round((hi-lo)*5)));ctx.strokeStyle=rgba(p.line,.32);ctx.lineWidth=2;ctx.lineCap='round';
 for(let i=1;i<n;i++){const a=mid+lo+(hi-lo)*i/n;ctx.beginPath();ctx.moveTo(from[0]+Math.cos(a)*6,from[1]+Math.sin(a)*6);ctx.quadraticCurveTo(from[0]+Math.cos(a)*far*.5+Math.sin(a)*4,from[1]+Math.sin(a)*far*.5,from[0]+Math.cos(a)*far,from[1]+Math.sin(a)*far);ctx.stroke()}
}

// ------------------------------------------------------------------ bodies
// lines: outlines drawn with the brush (they must close the regions); regions: [name, seed x, seed y, role]
// fins: where each fin or the tail grows from (for its rays); decor: fine liner strokes (barbels, spines).
export const SHAPES=Object.freeze({
 fish:{name:'小鱼',lines:['M170 300 C200 200 420 160 590 262 L735 175 C712 262 712 338 735 425 L590 338 C420 440 200 400 170 300 Z','M590 262 C603 285 603 315 590 338','M330 205 C385 135 470 140 520 222','M360 392 C378 452 440 455 462 386'],
  regions:[['body',380,300,'body'],['tail',672,300,'tail'],['dorsal',430,192,'fin'],['ventral',412,418,'fin']],fins:{tail:[594,300],dorsal:[425,232],ventral:[410,385]},
  gill:'M285 240 C312 285 312 318 284 362',mouth:[[188,306],[206,316],[222,308]],cheek:[244,318],eye:{x:258,y:282,size:15}},
 goldfish:{name:'金鱼',lines:['M190 310 C190 215 300 165 400 180 C500 195 560 250 570 300 C560 365 500 420 400 432 C300 440 190 400 190 310 Z','M560 280 C640 170 760 150 800 190 C760 240 720 285 690 300','M560 325 C640 440 760 465 800 420 C760 370 720 320 690 300','M570 300 L690 300','M326 186 C370 105 470 110 503 213','M360 428 C350 480 410 500 440 428'],
  regions:[['body',380,320,'body'],['tailUp',680,240,'tail'],['tailDown',680,360,'tail'],['dorsal',420,165,'fin'],['ventral',398,462,'fin']],fins:{tailUp:[572,292],tailDown:[572,308],dorsal:[430,192],ventral:[395,428]},
  gill:'M318 214 C342 270 342 352 316 404',mouth:[[205,330],[222,338],[236,332]],cheek:[252,336],eye:{x:262,y:292,size:19}},
 koi:{name:'锦鲤',lines:['M120 300 C150 235 330 205 520 240 C600 255 660 275 690 290 L800 215 C785 275 785 325 800 385 L690 312 C660 330 600 350 520 362 C330 395 150 365 120 300 Z','M690 290 C697 296 697 306 690 312','M330 222 C400 170 500 180 560 245','M300 350 C290 400 340 425 380 372'],
  regions:[['body',400,300,'body'],['tail',760,300,'tail'],['dorsal',450,205,'fin'],['pelvic',335,385,'fin']],fins:{tail:[692,301],dorsal:[445,232],pelvic:[330,360]},
  decor:['M140 318 C120 345 112 362 122 380','M165 330 C150 356 150 374 160 388'],gill:'M236 246 C256 280 256 324 236 352',mouth:[[128,306],[146,314],[160,306]],cheek:[198,306],eye:{x:178,y:286,size:13}},
 betta:{name:'斗鱼',lines:['M170 300 C190 255 300 235 420 270 C460 282 480 292 490 300 C480 310 460 322 420 332 C300 365 190 345 170 300 Z','M480 300 C560 130 740 110 800 220 C830 290 820 360 780 420 C720 500 560 470 480 300 Z','M286 252 C320 125 470 115 507 254','M286 348 C300 480 450 500 506 347'],
  regions:[['body',330,300,'body'],['tail',650,300,'tail'],['dorsal',400,200,'fin'],['anal',390,410,'fin']],fins:{tail:[488,300],dorsal:[380,262],anal:[380,340]},
  gill:'M262 262 C276 285 276 315 262 338',mouth:[[172,304],[183,310],[194,305]],cheek:[224,308],eye:{x:212,y:290,size:12}},
 puffer:{name:'河豚',lines:['M210 300 C210 190 320 140 450 150 C580 160 660 230 660 300 C660 370 580 440 450 450 C320 460 210 410 210 300 Z','M655 300 L760 245 C745 285 745 315 760 355 Z','M430 300 C470 270 520 285 520 320 C500 345 455 340 430 300 Z'],
  regions:[['body',330,340,'body'],['tail',720,300,'tail'],['pectoral',478,312,'fin']],fins:{tail:[660,300],pectoral:[432,300]},
  decor:['M300 175 L290 148','M380 155 L377 126','M470 152 L477 124','M555 178 L574 155','M300 425 L288 452','M385 447 L381 476','M475 449 L482 477','M560 422 L578 444'],
  mouth:[[226,318],[250,334],[274,320]],cheek:[290,332],eye:{x:300,y:270,size:20,style:'smile'}},
 catfish:{name:'鲶鱼',lines:['M130 320 C140 255 260 235 380 255 C520 275 660 290 790 285 C800 300 800 312 790 325 C660 345 520 370 380 385 C260 400 140 385 130 320 Z','M350 252 C380 205 430 205 450 262','M780 285 C830 240 850 235 860 245 C845 285 845 325 860 365 C850 375 830 370 780 325'],
  regions:[['body',450,320,'body'],['dorsal',400,240,'fin'],['tail',835,305,'tail']],fins:{tail:[792,305],dorsal:[400,258]},
  decor:['M150 300 C100 260 70 250 50 262','M150 338 C105 372 80 392 60 388','M185 262 C160 215 140 200 118 200','M185 378 C165 420 150 440 128 444'],
  gill:'M262 262 C280 300 280 348 262 382',mouth:[[134,330],[150,338],[166,334]],eye:{x:196,y:290,size:11}},
 tadpole:{name:'蝌蚪',tail:[[420,300],[470,284],[530,294],[590,318],[650,318],[710,302],[770,304],[822,320]],lines:['M200 300 C200 235 260 200 330 205 C400 210 440 255 440 300 C440 345 400 390 330 395 C260 400 200 365 200 300 Z'],
  regions:[['body',320,300,'body']],fins:{},mouth:[[214,316],[226,322],[238,317]],cheek:[252,322],eye:{x:262,y:286,size:14}},
});
export const SHAPE_IDS=Object.keys(SHAPES);

/** A fish put together from a body, a palette and a pattern, as studio steps. */
export function composeDesign({shape='fish',palette='dan',pattern,seed=1,eyeStyle}={}){
 const s=SHAPES[shape]||SHAPES.fish,p=PALETTES.find(x=>x.id===palette)||PALETTES[0],rng=seededRandom(seed);
 let kind=pattern||pick(rng,p.patterns);if(kind==='cap'&&!['fish','goldfish','koi','betta'].includes(shape))kind=p.patterns.find(k=>k!=='cap')||'spots';
 const steps=[],line=s===SHAPES.tadpole||s===SHAPES.puffer?8:7;
 if(s.tail)steps.push(['line',s.tail,'brush',p.tail||p.fin,38,1,7,['taper',40]]);
 for(const d of s.lines)steps.push(['trace',d,'brush',p.line,line,1,10]);
 for(const [name,x,y,role] of s.regions){steps.push(['fill',x,y,role==='body'?p.body:role==='tail'?(p.tail||p.fin):p.fin,role==='body'?1:.95]);steps.push(['region',name,x,y])}
 steps.push(['inside','body',{kind:'shade'}]);
 if(kind!=='plain')steps.push(['inside','body',{kind,seed:seed*7+3}]);
 for(const [name,,,role] of s.regions)if(role!=='body'&&s.fins[name])steps.push(['inside',name,{kind:'fin',from:s.fins[name],color:role==='tail'?(p.tail||p.fin):p.fin}]);
 for(const d of s.decor||[])steps.push(['trace',d,'liner',p.line,6,.9,10]);
 if(s.gill)steps.push(['trace',s.gill,'liner',p.line,6,.5,10]);
 if(s.mouth)steps.push(['line',s.mouth,'liner',p.line,5,.9,8]);
 if(s.cheek&&rng()<.75)steps.push(['line',[s.cheek,[s.cheek[0]+9,s.cheek[1]+3]],'wash',C.fen,13,1,3]);
 const styles=['round','round','dot','smile'],e=s.eye;
 return {shape,palette:p.id,pattern:kind,seed,name:p.name+s.name.slice(-1),eye:{x:e.x,y:e.y,size:Math.round(e.size*(.9+.25*rng())),style:eyeStyle||e.style||pick(rng,styles)},steps,palette_:p};
}
/** Anything goes, or a new colour for the same body. */
export function randomDesign(rng=Math.random,{shape}={}){
 const weights=[['fish',3],['goldfish',3],['koi',3],['betta',2],['puffer',2],['catfish',1],['tadpole',1]],total=weights.reduce((a,[,w])=>a+w,0);
 let r=rng()*total,id=shape;if(!id)for(const [k,w] of weights){if((r-=w)<0){id=k;break}}
 const palette=pick(rng,PALETTES);
 return composeDesign({shape:id||'fish',palette:palette.id,seed:Math.floor(rng()*1e9)});
}

// ------------------------------------------------------------------ ready-made fish
// The five welcome fish, stroke for stroke as they were painted, and a few put together from the parts above.
export const DESIGNS=Object.freeze([
 {id:'zhu',name:'丹顶',eye:{x:262,y:292,size:19,style:'round'},shape:'goldfish',steps:[
  ['trace',SHAPES.goldfish.lines[0],'brush',C.yanzhi,7,1,9],['fill',380,340,C.bai,1],
  ['line',[[196,326],[236,300],[300,282],[380,276],[460,282],[530,296],[566,300]],'brush',C.zhusha,6,1,9],['fill',380,230,C.zhusha,1],
  ['trace',SHAPES.goldfish.lines[1],'brush',C.zhusha,8,1,11],['trace',SHAPES.goldfish.lines[2],'brush',C.zhusha,8,1,11],['trace',SHAPES.goldfish.lines[3],'brush',C.zhusha,6,1,9],
  ['fill',680,240,C.shuhong,.95],['fill',680,360,C.shuhong,.95],
  ['trace',SHAPES.goldfish.lines[4],'brush',C.zhusha,8,1,10],['fill',420,165,C.shuhong,.95],
  ['trace',SHAPES.goldfish.lines[5],'brush',C.zhusha,7,1,10],['fill',398,462,C.shuhong,.95],
  ['line',[[250,250],[320,222],[400,212],[480,232]],'wash',C.yanzhi,16,.55,4],
  ['line',[[240,320],[330,300],[430,296],[520,306]],'wash',C.fen,12,.7,4],
  ...[[590,292,770,196],[596,296,790,224],[600,300,760,262],[596,306,790,392],[590,310,770,424],[600,304,762,344]].map(([a,b,c,d])=>['line',[[a,b],[(a+c)/2,(b+d)/2+(d>300?10:-10)],[c,d]],'liner',C.yanzhi,7,.8,14]),
  ...[[372,172,392,134],[410,168,428,128],[448,176,462,142]].map(([a,b,c,d])=>['line',[[a,b],[c,d]],'liner',C.yanzhi,6,.75,12]),
  ...[[330,326],[372,316],[414,326],[352,360],[396,354],[440,362],[456,330],[310,366]].map(([x,y])=>['line',[[x-13,y-9],[x,y+3],[x+13,y-9]],'liner',C.shuhong,6,.85,10]),
  ['line',[[250,334],[262,338]],'wash',C.fen,13,1,3],['line',[[205,330],[222,338],[236,332]],'liner',C.yanzhi,5,.9,8],
 ]},
 {id:'qing',name:'青花',eye:{x:262,y:280,size:14,style:'dot'},shape:'fish',steps:[
  ['trace',SHAPES.fish.lines[0],'brush',C.huaqing,7,1,10],['fill',380,300,C.bai,1],
  ['trace',SHAPES.fish.lines[2],'brush',C.huaqing,7,1,10],['fill',430,188,C.shiqing,.9],
  ['trace',SHAPES.fish.lines[3],'brush',C.huaqing,6,1,10],['fill',412,420,C.shiqing,.9],
  ['line',[[610,282],[690,240]],'wash',C.shiqing,18,1,5],['line',[[610,318],[690,360]],'wash',C.shiqing,18,1,5],['line',[[640,300],[706,300]],'wash',C.shiqing,12,.8,5],
  ['line',[[596,264],[660,236],[722,192]],'liner',C.huaqing,6,.9,12],['line',[[600,300],[665,300],[716,300]],'liner',C.huaqing,6,.9,12],['line',[[596,336],[660,364],[722,408]],'liner',C.huaqing,6,.9,12],
  ['trace',SHAPES.fish.gill,'liner',C.huaqing,7,1,10],
  ['line',[[250,244],[320,216],[400,204],[480,212],[556,248]],'wash',C.shiqing,22,1,4],['line',[[290,236],[380,218],[470,224],[540,252]],'wash',C.shiqing,20,1,4],['line',[[330,250],[420,238],[520,262]],'wash',C.dianlan,14,.9,4],
  ...[[340,290],[386,276],[432,290],[478,282],[362,326],[408,318],[454,328],[500,312],[524,292]].map(([x,y])=>['line',[[x-13,y-10],[x+1,y+3],[x+14,y-10]],'liner',C.shiqing,7,.9,10]),
  ...[[330,366],[384,376],[440,372]].map(([x,y])=>['line',[[x,y],[x+3,y+2]],'brush',C.shiqing,9,.9,3]),
  ['line',[[188,306],[206,316],[222,308]],'liner',C.huaqing,5,.9,8],['line',[[236,318],[246,322]],'wash',C.fen,12,1,3],
 ]},
 {id:'bao',name:'元宝',eye:{x:300,y:270,size:20,style:'smile'},shape:'puffer',steps:[
  ['trace',SHAPES.puffer.lines[0],'brush',C.zheshi,8,1,10],['fill',440,300,C.tenghuang,1],
  ['trace',SHAPES.puffer.lines[1],'brush',C.zheshi,7,1,10],['fill',720,300,C.jin,1],
  ['line',[[270,372],[350,410],[450,422],[550,408],[620,366]],'wash',C.bai,30,1,5],['line',[[300,392],[400,424],[520,418],[590,388]],'wash',C.bai,26,1,5],
  ['line',[[290,214],[380,176],[480,172],[580,206],[630,250]],'wash',C.jin,24,.9,5],
  ['trace',SHAPES.puffer.lines[2],'brush',C.zheshi,6,1,10],['fill',478,312,C.jin,1],
  ...[[350,214],[420,196],[492,200],[556,226],[384,244],[462,238],[532,256],[596,274]].map(([x,y])=>['line',[[x,y],[x+4,y+2]],'brush',C.zheshi,15,.85,3]),
  ['line',[[226,318],[250,334],[274,320]],'liner',C.zheshi,6,1,8],['line',[[286,330],[298,334]],'wash',C.fen,15,1,3],
  ...[[300,170,288,146],[384,152,380,126],[474,150,480,124],[558,176,574,154]].map(([a,b,c,d])=>['line',[[a,b],[c,d]],'liner',C.zheshi,6,1,12]),
 ]},
 {id:'mo',name:'墨蝌',eye:null,shape:'tadpole',steps:[
  ['line',SHAPES.tadpole.tail,'brush',C.mo,40,1,7,['taper',40]],
  ['trace',SHAPES.tadpole.lines[0],'brush',C.mo,12,1,8],['fill',320,300,C.mo,1],
  ['line',[[282,262],[330,246],[386,262]],'wash',C.danmo,12,.75,5],['line',[[262,286],[266,288]],'brush',C.bai,12,1,3],
 ]},
 {id:'koi',name:'锦书',eye:{x:176,y:286,size:13,style:'round'},shape:'koi',steps:[
  ['trace',SHAPES.koi.lines[0],'brush',C.mo,7,1,10],['fill',400,300,C.bai,1],
  ['line',[[690,284],[694,300],[690,318]],'brush',C.mo,6,1,9],['fill',760,300,C.shuhong,.95],
  ['trace',SHAPES.koi.lines[2],'brush',C.mo,7,1,10],['fill',450,205,C.shuhong,.9],
  ['trace',SHAPES.koi.lines[3],'brush',C.mo,6,1,10],['fill',335,385,C.shuhong,.9],
  ['line',ring(232,268,36,16),'brush',C.zhusha,6,1,9],['fill',232,268,C.zhusha,1],
  ['line',[[330,248],[380,236],[440,238],[490,252],[500,280],[470,300],[410,304],[350,296],[322,274],[330,248]],'brush',C.zhusha,6,1,9],['fill',410,270,C.zhusha,1],
  ['line',[[560,272],[600,268],[640,282],[640,304],[604,318],[566,310],[552,290],[560,272]],'brush',C.zhusha,6,1,9],['fill',600,292,C.zhusha,1],
  ['line',[[205,250],[232,240],[258,250]],'wash',C.shuhong,14,.7,4],['line',[[350,256],[410,248],[470,262]],'wash',C.shuhong,16,.7,4],
  ...[[704,288,790,232],[706,296,792,268],[706,304,792,332],[704,312,790,368]].map(([a,b,c,d])=>['line',[[a,b],[(a+c)/2,(b+d)/2],[c,d]],'liner',C.yanzhi,7,.8,14]),
  ...[[400,212,420,190],[450,206,468,186],[500,218,516,200]].map(([a,b,c,d])=>['line',[[a,b],[c,d]],'liner',C.yanzhi,6,.75,12]),
  ...[[300,318],[346,330],[392,336],[438,334],[484,326],[530,318],[324,300],[540,296]].map(([x,y])=>['line',[[x-12,y-8],[x,y+3],[x+12,y-8]],'liner',C.danmo,6,.8,10]),
  ['trace',SHAPES.koi.decor[0],'liner',C.mo,6,.9,9],['trace',SHAPES.koi.decor[1],'liner',C.mo,6,.9,9],
  ['line',[[128,306],[146,314],[160,306]],'liner',C.mo,5,.9,8],['line',[[196,304],[206,308]],'wash',C.fen,13,1,3],
 ]},
 ...[
  ['sanke','三色锦',{shape:'koi',palette:'sanke',pattern:'patches',seed:41,eyeStyle:'round'}],
  ['jinlin','金鳞',{shape:'goldfish',palette:'jin',pattern:'scales',seed:7,eyeStyle:'round'}],
  ['dian','靛紫斗鱼',{shape:'betta',palette:'dian',pattern:'scales',seed:12,eyeStyle:'round'}],
  ['biyu','碧玉',{shape:'fish',palette:'bi',pattern:'stripes',seed:5,eyeStyle:'dot'}],
  ['yanzhi','胭脂豚',{shape:'puffer',palette:'yanzhi',pattern:'spots',seed:3,eyeStyle:'smile'}],
  ['shuimo','水墨鲶',{shape:'catfish',palette:'mo',pattern:'freckles',seed:9,eyeStyle:'dot'}],
  ['juhong','橘红',{shape:'betta',palette:'ju',pattern:'back',seed:21,eyeStyle:'round'}],
 ].map(([id,name,o])=>{const d=composeDesign(o);return {id,name,eye:d.eye,shape:o.shape,steps:d.steps,composed:o}}),
]);
export const designById=id=>DESIGNS.find(d=>d.id===id)||null;

// ------------------------------------------------------------------ playing steps on a painter
function playStroke(painter,pts,tool,color,size,opacity,speed=10,mode){
 if(!pts.length)return;let time=0;
 painter.begin(tool,{color,size,opacity,noLines:true},{x:pts[0][0],y:pts[0][1],pressure:0,time:0});
 for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]),v=Array.isArray(mode)&&mode[0]==='taper'?speed*(1+mode[1]*(i/pts.length)**1.8):speed;time+=d/v*16;painter.move({x:pts[i][0],y:pts[i][1],pressure:0,time})}
 painter.end();
}
export function maskBox(mask,W=BOARD_W){
 let x0=1e9,y0=1e9,x1=-1,y1=-1,n=0,sx=0,sy=0;
 for(let i=0;i<mask.length;i++)if(mask[i]===1){const x=i%W,y=(i-x)/W;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;n++;sx+=x;sy+=y}
 return n?{x0,y0,x1,y1,w:x1-x0+1,h:y1-y0+1,cx:sx/n,cy:sy/n,count:n}:null;
}
/** Run one step. regions: a Map the steps share. */
export function playStep(painter,step,regions,palette){
 const [kind]=step;
 if(kind==='trace')playStroke(painter,samplePath(step[1]),step[2],step[3],step[4],step[5],step[6],step[7]);
 else if(kind==='line')playStroke(painter,smoothLine(step[1]),step[2],step[3],step[4],step[5],step[6],step[7]);
 else if(kind==='fill')painter.fill(step[1],step[2],step[3],step[4]);
 else if(kind==='region'){const mask=painter.region(step[2],step[3]);if(mask)regions.set(step[1],{mask,box:maskBox(mask,painter.layer.width)})}
 else if(kind==='inside'){
  const r=regions.get(step[1]),o=step[2];if(!r?.box||!palette)return;
  painter.inside(r.mask,ctx=>{if(o.kind==='shade')paintShade(ctx,r.box,palette);else if(o.kind==='fin')paintFin(ctx,r.box,o.from,palette,o.color);else paintPattern(ctx,o.kind,r.box,palette,seededRandom(o.seed||1),'left')});
 }
}
/**
 * Paint a design a few steps per frame, so it is seen being painted. Everything it does undoes as
 * one step. Returns {cancel}; onDone(true) when finished, onDone(false) when cancelled.
 */
export function paintDesign(painter,design,{onDone,frame=requestAnimationFrame,cancelFrame=cancelAnimationFrame,budget=9,instant=false,keepLines=false}={}){
 const close=painter.group(),regions=new Map(),palette=design.palette_||PALETTES.find(p=>p.id===design.composed?.palette)||null;let i=0,raf=0,done=false;
 painter.ctx.clearRect(0,0,painter.layer.width,painter.layer.height);if(!keepLines)painter.clearLines();
 const finish=ok=>{if(done)return;done=true;if(ok&&keepLines&&painter.lines)painter.ctx.drawImage(painter.lines,0,0);close();onDone?.(ok)};
 const tick=()=>{const t0=performance.now();do{playStep(painter,design.steps[i++],regions,palette)}while(i<design.steps.length&&(instant||performance.now()-t0<budget));if(i>=design.steps.length)finish(true);else raf=frame(tick)};
 if(instant)tick();else raf=frame(tick);
 return {cancel(){cancelFrame(raf);finish(false)}};
}

// ------------------------------------------------------------------ colouring the user's own outline
/**
 * Shapes the user closed with their lines. Small gaps (up to about 2 x `close` px) are bridged.
 * data: RGBA of the lines only. Returns {labels:Int32Array, regions:[{id,count,x0,y0,x1,y1,w,h,cx,cy}]} largest first.
 */
export function enclosedRegions(data,W,H,{close=4,min=260,threshold=60}={}){
 const N=W*H,stroke=new Uint8Array(N);for(let i=0;i<N;i++)stroke[i]=data[i*4+3]>threshold?1:0;
 const tmp=new Uint8Array(N),shut=new Uint8Array(N);
 for(let y=0;y<H;y++){let run=-1e9;for(let x=0;x<W;x++){if(stroke[y*W+x])run=x;tmp[y*W+x]=x-run<=close?1:0}run=1e9;for(let x=W-1;x>=0;x--){if(stroke[y*W+x])run=x;if(run-x<=close)tmp[y*W+x]=1}}
 for(let x=0;x<W;x++){let run=-1e9;for(let y=0;y<H;y++){if(tmp[y*W+x])run=y;shut[y*W+x]=y-run<=close?1:0}run=1e9;for(let y=H-1;y>=0;y--){if(tmp[y*W+x])run=y;if(run-y<=close)shut[y*W+x]=1}}
 const outside=new Uint8Array(N),stack=[];
 const seed=i=>{if(!shut[i]&&!outside[i]){outside[i]=1;stack.push(i)}};
 for(let x=0;x<W;x++){seed(x);seed((H-1)*W+x)}for(let y=0;y<H;y++){seed(y*W);seed(y*W+W-1)}
 while(stack.length){const i=stack.pop(),x=i%W;if(x>0)seed(i-1);if(x<W-1)seed(i+1);if(i>=W)seed(i-W);if(i<N-W)seed(i+W)}
 const labels=new Int32Array(N),found=[];let next=0;
 for(let s=0;s<N;s++){
  if(shut[s]||outside[s]||labels[s])continue;next++;labels[s]=next;stack.push(s);let count=0,x0=W,y0=H,x1=0,y1=0,sx=0,sy=0;
  while(stack.length){const i=stack.pop(),x=i%W,y=(i-x)/W;count++;sx+=x;sy+=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
   for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<N&&!shut[j]&&!outside[j]&&!labels[j]){labels[j]=next;stack.push(j)}}
  found.push({id:next,count,x0,y0,x1,y1,cx:sx/count,cy:sy/count});
 }
 const keep=new Set(found.filter(r=>r.count>=min).map(r=>r.id));
 for(let i=0;i<N;i++)if(labels[i]&&!keep.has(labels[i]))labels[i]=0;
 // give back the band the bridging took, up to the real lines
 for(let pass=0;pass<=close;pass++){const prev=labels.slice();for(let i=0;i<N;i++){if(prev[i]||stroke[i]||outside[i])continue;const x=i%W;const l=(x>0&&prev[i-1])||(x<W-1&&prev[i+1])||(i>=W&&prev[i-W])||(i<N-W&&prev[i+W]);if(l)labels[i]=l}}
 const regions=found.filter(r=>keep.has(r.id)).map(r=>({...r,w:r.x1-r.x0+1,h:r.y1-r.y0+1})).sort((a,b)=>b.count-a.count);
 return {labels,regions};
}
/** Where to suggest the eye on a coloured-in body: near the head end, a little above the middle. */
export function suggestEye(mask,box,W,facingLeft=true){
 const dir=facingLeft?1:-1;let x=Math.round(facingLeft?box.x0+box.w*.17:box.x1-box.w*.17),y=Math.round(box.y0+box.h*.42);
 for(let k=0;k<60&&!mask[y*W+x];k++){x+=dir*3;y+=Math.sign(box.cy-y)}
 return {x,y,size:Math.round(clamp(box.h*.085,8,26))};
}
/**
 * Colour in what the user outlined: the largest closed shape is the body, the others are fins
 * (the one furthest toward the tail is the tail). Their lines are kept on top.
 * Returns null when nothing is closed, else {eye, palette, pattern}.
 */
export function colorize(painter,{rng=Math.random,facingLeft=true,palette:pid,pattern}={}){
 const W=painter.layer.width,H=painter.layer.height,lines=painter.lctx.getImageData(0,0,W,H),{labels,regions}=enclosedRegions(lines.data,W,H);
 if(!regions.length)return null;
 const p=pid?PALETTES.find(x=>x.id===pid)||pick(rng,PALETTES):pick(rng,PALETTES),kind=pattern||pick(rng,p.patterns),body=regions[0];
 const close=painter.group();
 try{
  const img=painter.ctx.createImageData(W,H);img.data.set(lines.data);
  const masks=new Map();for(const r of regions){const m=new Uint8Array(W*H);for(let i=0;i<m.length;i++)if(labels[i]===r.id)m[i]=1;masks.set(r.id,m)}
  const tailSide=r=>facingLeft?r.cx>body.x0+body.w*.82:r.cx<body.x0+body.w*.18;
  for(const r of regions){const color=r===body?p.body:tailSide(r)?(p.tail||p.fin):p.fin;paintRegion(img.data,growMask(masks.get(r.id),W,H,2),hexToRgb(color),r===body?1:.95)}
  // the lines go back over the colour
  const over=painter.ctx.createImageData(W,H);over.data.set(lines.data);
  painter.ctx.putImageData(img,0,0);const c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').putImageData(over,0,0);
  const bodyMask=growMask(masks.get(body.id),W,H,1),bb=maskBox(bodyMask,W)||{...body,w:body.w,h:body.h};
  painter.inside(bodyMask,ctx=>paintShade(ctx,bb,p));
  if(kind!=='plain')painter.inside(bodyMask,ctx=>paintPattern(ctx,kind,bb,p,seededRandom(Math.floor(rng()*1e9)),facingLeft?'left':'right'));
  for(const r of regions.slice(1)){
   const m=growMask(masks.get(r.id),W,H,1),b=maskBox(m,W);if(!b)continue;
   const from=[clamp(b.cx,body.x0,body.x1),clamp(b.cy,body.y0,body.y1)];from[0]=b.cx<body.x0?body.x0:b.cx>body.x1?body.x1:from[0];
   painter.inside(m,ctx=>paintFin(ctx,b,[from[0]+(b.cx-from[0])*.08,from[1]+(b.cy-from[1])*.08],p,tailSide(r)?(p.tail||p.fin):p.fin));
  }
  painter.ctx.drawImage(c,0,0);
  return {eye:suggestEye(masks.get(body.id),body,W,facingLeft),palette:p.id,pattern:kind};
 }finally{close()}
}
