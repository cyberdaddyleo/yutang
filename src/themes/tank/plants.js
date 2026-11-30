// Painted water plants. Every plant is drawn once from its own seed (so no two clumps are
// alike) into a private canvas, as flat cut-paper illustrations after the reference video:
// one long meandering ribbon held down by a pebble, vase-shaped bushes of round leaves pale at
// the tip, deep green fronds, a see-through crayon clump with chalk lines. No outlines. The
// tank then sways that picture in horizontal bands. Units inside a painter: pixels, origin at the root, y up negative.
import {PLANTS} from './catalog.js';

export function seeded(seed){let a=(seed|0)+0x9e3779b9|0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const mix=(a,b,t)=>a+(b-a)*t;
const hex=c=>[parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)];
export function blend(c1,c2,t,alpha=1){const a=hex(c1),b=hex(c2);return `rgba(${Math.round(mix(a[0],b[0],t))},${Math.round(mix(a[1],b[1],t))},${Math.round(mix(a[2],b[2],t))},${alpha})`}

/** Centre line of a blade: starts at (x0,0), climbs `len`, leaning by `lean` and bowing by `bow` (fractions of len). */
export function bladeLine(x0,len,lean,bow,steps=18,wave=0,phase=0){
 const pts=[];for(let i=0;i<=steps;i++){const t=i/steps;pts.push([x0+len*(lean*t+bow*Math.sin(Math.PI*t)*t+wave*Math.sin(t*5.5+phase)*t),-len*(t-.06*lean*lean*t*t)])}return pts;
}
/** Outline of a ribbon of varying half-width around a centre line. */
export function ribbonOutline(pts,half,halfL=half,halfR=half){
 const left=[],right=[];
 for(let i=0;i<pts.length;i++){
  const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1,u=i/(pts.length-1),wl=halfL(u),wr=halfR(u);
  left.push([pts[i][0]-dy/n*wl,pts[i][1]+dx/n*wl]);right.push([pts[i][0]+dy/n*wr,pts[i][1]-dx/n*wr]);
 }
 return left.concat(right.reverse());
}
function fillPoly(ctx,poly,fill){polyPath(ctx,poly);ctx.fillStyle=fill;ctx.fill()}
function polyPath(ctx,poly){ctx.beginPath();ctx.moveTo(poly[0][0],poly[0][1]);for(let i=1;i<poly.length;i++)ctx.lineTo(poly[i][0],poly[i][1]);ctx.closePath()}
function strokeLine(ctx,pts,width,color){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke()}
function vgrad(ctx,y0,y1,stops){const g=ctx.createLinearGradient(0,y0,0,y1);for(const [p,c] of stops)g.addColorStop(p,c);return g}
const bounds=pts=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const [x,y] of pts){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return {x:x0,y:y0,w:x1-x0,h:y1-y0}};
/** Crayon grain: specks of a colour scattered inside whatever path `clip` builds. */
function grain(ctx,clip,box,color,r,density=.02,size=1.5,alpha=.8){
 ctx.save();clip();ctx.clip();ctx.fillStyle=color;const n=Math.min(14000,Math.round(box.w*box.h*density));
 for(let i=0;i<n;i++){const d=size*(.45+r());ctx.globalAlpha=alpha*(.3+.7*r());ctx.fillRect(box.x+r()*box.w,box.y+r()*box.h,d,d)}
 ctx.restore();
}
/** A chalk or pastel line: broken, grainy, a little wandering. */
function chalk(ctx,pts,width,color,r,alpha=.9){
 ctx.fillStyle=color;
 for(let i=1;i<pts.length;i++){
  const [ax,ay]=pts[i-1],[bx,by]=pts[i],n=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/(width*.3)));
  for(let k=0;k<n;k++){if(r()<.07)continue;const t=k/n,j=width*.32,d=width*(.3+.45*r());ctx.globalAlpha=alpha*(.4+.6*r());ctx.fillRect(ax+(bx-ax)*t+(r()-.5)*j-d/2,ay+(by-ay)*t+(r()-.5)*j-d/2,d,d)}
 }
 ctx.globalAlpha=1;
}
const offsetLine=(pts,by)=>pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1,k=typeof by==='function'?by(i/(pts.length-1)):by;return [p[0]-dy/n*k,p[1]+dx/n*k]});
/** Leaf outlines, from the base (origin) pointing up. spoon: narrow stalk, round tip. lance: pointed. finger: long and blunt. */
function leafPath(ctx,len,wid,kind){
 ctx.beginPath();ctx.moveTo(0,0);
 if(kind==='spoon'){ctx.bezierCurveTo(wid*.16,-len*.3,wid*1.05,-len*.48,wid*.94,-len*.78);ctx.bezierCurveTo(wid*.84,-len*1.05,-wid*.84,-len*1.05,-wid*.94,-len*.78);ctx.bezierCurveTo(-wid*1.05,-len*.48,-wid*.16,-len*.3,0,0)}
 else if(kind==='finger'){ctx.bezierCurveTo(wid*.62,-len*.12,wid*.58,-len*.78,wid*.3,-len*.96);ctx.quadraticCurveTo(0,-len*1.05,-wid*.3,-len*.96);ctx.bezierCurveTo(-wid*.58,-len*.78,-wid*.62,-len*.12,0,0)}
 else{ctx.bezierCurveTo(wid*.95,-len*.2,wid*.72,-len*.72,0,-len);ctx.bezierCurveTo(-wid*.72,-len*.72,-wid*.95,-len*.2,0,0)}
 ctx.closePath();
}
/** A flat leaf, deep at the base and pale at the tip (the look of the reference's drawn plants). */
function leaf(ctx,x,y,ang,len,wid,c0,c1,kind='lance',rib=null,alpha=1){
 ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.globalAlpha=alpha;
 const g=ctx.createLinearGradient(0,0,0,-len);g.addColorStop(0,c0);g.addColorStop(.35,c0);g.addColorStop(1,c1);
 leafPath(ctx,len,wid,kind);ctx.fillStyle=g;ctx.fill();
 if(rib){ctx.globalAlpha=alpha*.55;ctx.beginPath();ctx.moveTo(0,-len*.06);ctx.quadraticCurveTo(wid*.08,-len*.45,0,-len*.82);ctx.lineWidth=Math.max(.7,wid*.08);ctx.strokeStyle=rib;ctx.lineCap='round';ctx.stroke()}
 ctx.restore();
}
/** A stem drawn in short pieces, its colour shifting from root to tip. */
function stem(ctx,pts,width,c0,c1){for(let i=1;i<pts.length;i++){const u=i/(pts.length-1);strokeLine(ctx,[pts[i-1],pts[i]],width*(1-.35*u),blendHex(c0,c1,u))}}
function blendHex(c1,c2,t){const a=hex(c1),b=hex(c2);return '#'+a.map((v,i)=>Math.round(mix(v,b[i],t)).toString(16).padStart(2,'0')).join('')}
/** Smooth curve through control points (Catmull-Rom), `per` samples per span. */
function smooth(ctrl,per=8){
 const out=[];
 for(let i=0;i<ctrl.length-1;i++){
  const p0=ctrl[Math.max(0,i-1)],p1=ctrl[i],p2=ctrl[i+1],p3=ctrl[Math.min(ctrl.length-1,i+2)];
  for(let k=0;k<per;k++){const t=k/per,t2=t*t,t3=t2*t;out.push([0,1].map(j=>.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)))}
 }
 out.push(ctrl.at(-1).slice());return out;
}
const shadeHex=(c,k)=>k<0?blendHex(c,'#062a26',-k):blendHex(c,'#f4f8dc',k);
/**
 * A leaf (or finger, or blade) grown along a curve: it leaves (x,y) heading `ang` (0 = straight
 * up) and turns by `bend` over its length. tip: 'point' | 'round' | 'blunt'. Coloured base -> tip.
 */
function sprig(ctx,x,y,ang,len,wid,bend,c0,c1,tip='point',alpha=1,mid=.4){
 const N=14,pts=[[x,y]];let px=x,py=y;
 for(let i=1;i<=N;i++){const a=ang+bend*(i-.5)/N;px+=Math.sin(a)*len/N;py-=Math.cos(a)*len/N;pts.push([px,py])}
 const half=t=>wid*(tip==='round'?(t<.6?.32+.68*Math.sin(Math.PI/2*t/.6):Math.sqrt(Math.max(0,1-((t-.6)/.4)**2)))
  :tip==='blunt'?(t<.8?.55+.45*Math.min(1,t/.25):Math.sqrt(Math.max(0,1-((t-.8)/.2)**2)))
  :Math.sin(Math.PI*Math.min(1,t**.85))**.75);
 const g=ctx.createLinearGradient(x,y,px,py);g.addColorStop(0,c0);g.addColorStop(mid,c0);g.addColorStop(1,c1);
 ctx.save();ctx.globalAlpha=alpha;fillPoly(ctx,ribbonOutline(pts,half),g);ctx.restore();
 return pts;
}
/** A stem that rises from (x0,0), leaning out by `out` and curling back up (a vase-shaped bush). */
function vaseStem(x0,len,out,curl,wob,r){
 const ctrl=[[x0,0]];const k=5;
 for(let i=1;i<=k;i++){const u=i/k,a=out*(1-u*curl);ctrl.push([ctrl[i-1][0]+Math.sin(a)*len/k+(r()-.5)*wob*len/k,ctrl[i-1][1]-Math.cos(a)*len/k])}
 return smooth(ctrl,5);
}
const along=(pts,u)=>{const f=u*(pts.length-1),i=Math.min(pts.length-2,Math.floor(f)),t=f-i,a=pts[i],b=pts[i+1];return {x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,ang:Math.atan2(b[0]-a[0],-(b[1]-a[1]))}};
/** The little terracotta stone that holds a ribbon down: a plump dome sitting in the sand. */
function pebble(ctx,x,s,r){
 const rx=s*(.2+.05*r()),ry=rx*(.62+.12*r()),lean=(r()-.5)*.5,g=ctx.createLinearGradient(x-rx*.6,-ry,x+rx*.5,ry*.1);
 g.addColorStop(0,'#d4a594');g.addColorStop(.45,'#b18275');g.addColorStop(1,'#84594f');
 ctx.beginPath();ctx.moveTo(x-rx,s*.015);ctx.bezierCurveTo(x-rx*1.02,-ry*.7,x-rx*.45+lean*rx*.4,-ry*1.08,x+lean*rx*.3,-ry);ctx.bezierCurveTo(x+rx*.5+lean*rx*.4,-ry*.95,x+rx*1.04,-ry*.55,x+rx,s*.015);ctx.closePath();
 ctx.fillStyle=g;ctx.fill();
}

const RIBBON_TONES=[['#5fd092','#40be84','#2cae86'],['#55c886','#38b479','#26a37a'],['#68d6a0','#47c597','#33b49c']];
const PAINT={
 ribbon(ctx,s,r){                                            // 水兰: one long flat ribbon (sometimes two), meandering, held down by a pebble
  const count=r()<.35?2:1,roots=[];
  for(let i=0;i<count;i++){
   const main=i===0,len=s*(main?4.6+.9*r():3+1.3*r()),x0=main?0:(r()<.5?-1:1)*s*(.13+.05*r());
   const segs=4+Math.floor(r()*2),amp=s*(.16+.11*r()),drift=(r()-.5)*s*.4,ctrl=[[x0,0],[x0+(r()-.5)*s*.04,-len*.1]];
   let side=r()<.5?-1:1;
   for(let k=2;k<=segs;k++){const u=k/segs;side=r()<.85?-side:side;ctrl.push([x0+drift*u+side*amp*(.45+.55*r())*Math.min(1,u*3.6),-len*Math.min(1,u+(k<segs?(r()-.5)*.06:0))])}
   const pts=smooth(ctrl,8),tw=[r()*6,r()*6,1.3+r()*1.2,2.6+r()*1.8],w=s*(.11+.025*r());
   const twist=u=>{const v=.55+.3*Math.sin(u*tw[2]*Math.PI+tw[0])+.2*Math.sin(u*tw[3]*Math.PI+tw[1]);return .52+.52*Math.max(0,Math.min(1,v))};
   const half=u=>w*twist(u)*(u<.05?.8+u/.05*.2:1)*(u>.86?Math.sqrt(Math.max(0,1-((u-.86)/.14)**2)):1);
   const [c0,c1,c2]=RIBBON_TONES[Math.floor(r()*RIBBON_TONES.length)],g=ctx.createLinearGradient(0,0,0,-len);
   for(let k=0;k<=20;k++){const u=k/20,base=u<.45?blendHex(c0,c1,u/.45):blendHex(c1,c2,(u-.45)/.55);g.addColorStop(u,shadeHex(base,-(1.06-twist(u))*.5))}   // darker where the ribbon turns edge-on
   const ew=[r()*6,r()*6,3+r()*3],edge=u=>.16*Math.sin(u*ew[2]*Math.PI+ew[0])+.08*Math.sin(u*ew[2]*2.3*Math.PI+ew[1]);   // the two edges wander on their own
   fillPoly(ctx,ribbonOutline(pts,half,u=>half(u)*(1+edge(u)),u=>half(u)*(1-edge(u))),g);
   roots.push(x0);
  }
  for(const x of roots)pebble(ctx,x+(r()-.5)*s*.03,s,r);
 },
 sweetflag(ctx,s,r){                                         // 菖蒲: a tall clump scribbled in pastel crayon, see-through, pale chalk lines
  const n=6+Math.floor(r()*3),blades=[];
  for(let k=0;k<n;k++){
   const t=n>1?k/(n-1):.5,c=1-Math.abs(t-.5)*2,len=s*(1.35+.7*c)*(.78+.3*r()),w=s*(.15+.05*r()),x0=(t-.5)*s*.7+(r()-.5)*s*.06;
   const lean=(t-.5)*.14+(r()-.5)*.08,pts=bladeLine(x0,len,lean,(r()-.5)*.22,16);
   blades.push({pts,w,outline:ribbonOutline(pts,u=>w*(u<.7?.86+.14*Math.min(1,u/.2):Math.sqrt(Math.max(0,1-((u-.7)/.3)**2))))});
  }
  const tone=['rgba(70,152,122,.66)','rgba(112,184,150,.56)'];
  for(const b of blades)fillPoly(ctx,b.outline,vgrad(ctx,0,-s*2.1,[[0,tone[0]],[1,tone[1]]]));
  const box=bounds(blades.flatMap(b=>b.outline)),clip=()=>{ctx.beginPath();for(const b of blades){ctx.moveTo(b.outline[0][0],b.outline[0][1]);for(const p of b.outline)ctx.lineTo(p[0],p[1]);ctx.closePath()}};
  grain(ctx,clip,box,'#eef5d6',r,.09,Math.max(1,s*.013),.75);
  grain(ctx,clip,box,'#2f6d5c',r,.012,Math.max(1,s*.012),.35);
  for(const b of blades){                                      // each blade outlined in pale chalk, so the clump reads as blades and not a block
   const n=b.outline.length/2;
   chalk(ctx,b.outline.slice(1,n-1),Math.max(1.2,s*.015),'#e6f0cf',r,.62);
   chalk(ctx,b.outline.slice(n+1,-1),Math.max(1.2,s*.015),'#e6f0cf',r,.62);
   if(r()<.5)chalk(ctx,b.pts.slice(3,-4).map(([x,y])=>[x+(r()-.5)*b.w*.3,y]),Math.max(1,s*.012),'#dcebc8',r,.45);
  }
 },
 hornwort(ctx,s,r){                                          // 金鱼藻: deep green fronds, long pointed leaflets curving upward
  const stems=2+Math.floor(r()*2);
  for(let k=0;k<stems;k++){
   const len=s*2.6*(.62+.38*r())*(k?.85:1),x0=(k-(stems-1)/2)*s*.16,pts=vaseStem(x0,len,(k-(stems-1)/2)*.18+(r()-.5)*.14,1.1,.3,r);
   stem(ctx,pts,Math.max(1.4,s*.034),'#0d4a24','#1f6e3a');
   const count=9+Math.floor(r()*4);let side=r()<.5?-1:1;
   for(let i=0;i<count;i++){
    const u=.1+.82*i/count,{x,y,ang}=along(pts,u),ln=s*(.62-.32*u)*(.85+.25*r());side=-side;
    sprig(ctx,x,y,ang+side*(.95-.25*u+(r()-.5)*.2),ln,ln*.11,-side*(.5+.25*r()),blendHex('#0b4a22','#11592a',r()),blendHex('#2a8a48','#3c9c55',u),'point',1,.25);
   }
   const t=along(pts,1);for(const a of [-.5,0,.45])sprig(ctx,t.x,t.y,t.ang+a,s*(a?.22:.28),s*.03,-a*.6,'#11592a','#47a85c','point',1,.2);
  }
 },
 pennywort(ctx,s,r){                                         // 铜钱草: round coins on slender, softly curving stalks
  const n=8+Math.floor(r()*5),leaves=[];
  for(let i=0;i<n;i++){
   const t=i/(n-1),len=s*1.6*(.35+.65*r()),pts=vaseStem((t-.5)*s*.16,len,(t-.5)*1.5+(r()-.5)*.35,.55,.35,r);
   stem(ctx,pts,Math.max(1.4,s*.03),'#2f7a45','#79bb72');leaves.push([pts.at(-1),r(),pts.at(-2)]);
  }
  leaves.sort((a,b)=>a[0][1]-b[0][1]);
  for(const [[x,y],q,[px,py]] of leaves){
   const rx=s*(.16+.06*q),ry=rx*(.38+.3*r()),tilt=(r()-.5)*.4,toward=Math.atan2(py-y,px-x);
   ctx.save();ctx.translate(x,y);ctx.rotate(tilt);
   const g=ctx.createLinearGradient(Math.cos(toward-tilt)*rx,Math.sin(toward-tilt)*ry,-Math.cos(toward-tilt)*rx,-Math.sin(toward-tilt)*ry);
   g.addColorStop(0,'#3d8e4c');g.addColorStop(.5,blendHex('#78c06a','#8fcb72',q));g.addColorStop(1,'#dff0b4');
   ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();
   ctx.globalCompositeOperation='destination-out';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,rx*1.1,toward-tilt-.15,toward-tilt+.15);ctx.closePath();ctx.fill();ctx.globalCompositeOperation='source-over';   // the notch where the stalk joins
   ctx.restore();
  }
 },
 redstem(ctx,s,r){                                           // 红蝴蝶: a vase of curving stems, round spoon leaves pale at the tip, rosy toward the light
  const stems=4+Math.floor(r()*3),list=[];
  for(let k=0;k<stems;k++){const t=stems>1?k/(stems-1):.5;list.push({t,len:s*(1.45+.85*r())*(1-.25*Math.abs(t-.5)),out:(t-.5)*1.3+(r()-.5)*.25})}
  list.sort((a,b)=>b.len-a.len);
  for(const st of list){
   const pts=vaseStem((st.t-.5)*s*.08,st.len,st.out,1.15,.25,r);
   stem(ctx,pts,Math.max(1.4,s*.034),'#3c7f4c','#6b9a5c');
   const count=Math.max(4,Math.round(st.len/(s*.24)));let side=r()<.5?-1:1;
   for(let i=0;i<count;i++){
    const u=.22+.7*i/count,{x,y,ang}=along(pts,u),ln=s*(.34-.1*u)*(.88+.22*r()),rose=u>.8;side=-side;
    sprig(ctx,x,y,ang+side*(.95-.3*u+(r()-.5)*.25),ln,ln*.3,-side*.35,rose?'#a85868':blendHex('#4c955a','#5ea468',u),rose?'#f9d8d0':'#d8edb4','round',.96,.2);
   }
   const tip=along(pts,1);sprig(ctx,tip.x,tip.y,tip.ang+(r()-.5)*.3,s*.2,s*.058,(r()-.5)*.3,'#a85868','#f9d8d0','round',.96,.2);
  }
 },
 broadleaf(ctx,s,r){                                         // 水榕: a low rosette of broad, flat leaves with one pale vein
  const n=7+Math.floor(r()*3);
  for(let k=0;k<n;k++){
   const i=k%2?n-1-Math.floor(k/2):Math.floor(k/2),t=i/(n-1),ang=(t-.5)*2.5+(r()-.5)*.2,ln=s*(.66+.3*r()),wd=ln*(.2+.05*r());
   const pts=sprig(ctx,0,0,ang,ln,wd,-ang*.25,blendHex('#14563d','#1d6a48',r()),blendHex('#8fcb8a','#b4dc98',r()),'round',1,.3);
   ctx.save();ctx.globalAlpha=.5;strokeLine(ctx,pts.slice(2,-2),Math.max(.8,s*.018),'#e8f6cf');ctx.restore();
  }
 },
 bamboo(ctx,s,r){                                            // 水竹: jointed canes, leaves in the 个 pattern of bamboo painting
  const canes=3+Math.floor(r()*2),tips=[];
  for(let k=0;k<canes;k++){
   const len=s*4.6*(.62+.38*r()),x0=(k-(canes-1)/2)*s*.3+(r()-.5)*s*.08,lean=(k-(canes-1)/2)*.05+(r()-.5)*.06,w=s*(.05+.02*r());
   const pts=bladeLine(x0,len,lean,(r()-.5)*.04,24);
   const outline=ribbonOutline(pts,()=>w);fillPoly(ctx,outline,vgrad(ctx,0,-len,[[0,'#3a7a3a'],[.5,blendHex('#5fa548','#72b552',r())],[1,'#b6dc7c']]));
   ctx.save();polyPath(ctx,outline);ctx.clip();strokeLine(ctx,offsetLine(pts,w*.5),w*.45,'rgba(230,250,190,.35)');ctx.restore();
   const node=s*(.34+.08*r());let acc=node*.6;
   for(let i=1;i<pts.length;i++){
    const seg=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);acc+=seg;if(acc<node)continue;acc=0;const [x,y]=pts[i],u=i/(pts.length-1);
    ctx.beginPath();ctx.ellipse(x,y,w*1.2,Math.max(1,w*.28),lean,0,Math.PI*2);ctx.fillStyle='#dcebac';ctx.fill();
    if(u>.36&&r()<.8)tips.push([x,y,r()<.5?-1:1,u]);
   }
   tips.push([pts.at(-1)[0],pts.at(-1)[1],0,1]);
  }
  for(const [x,y,side] of tips){
   const twig=s*(.3+.3*r()),ang=side?side*(.9+.3*r()):(r()-.5)*.5,tx=x+Math.sin(ang)*twig,ty=y-Math.cos(ang)*twig*.6;
   strokeLine(ctx,[[x,y],[tx,ty]],Math.max(.8,s*.014),'#5d9a44');
   const count=3+Math.floor(r()*3);
   for(let q=0;q<count;q++){const a=Math.PI+(q-(count-1)/2)*.5+(side||0)*.5+(r()-.5)*.2,ln=s*(.34+.2*r());leaf(ctx,tx,ty,a,ln,ln*.14,blendHex('#2f7a3a','#3f8e42',r()),blendHex('#a6d873','#dcefa0',r()),'lance')}
  }
 },
 moss(ctx,s,r){                                              // 莫斯团: a cushion of overlapping round tufts, dark below, sunlit on top
  const w=s*.62,h=s*.52,dots=[];
  for(let i=0;i<80;i++){
   const t=r()*2-1,top=Math.sqrt(Math.max(0,1-t*t)),y=-r()*h*top*.95,rad=s*(.055+.045*r())*(.7+.5*top);
   dots.push({x:t*w*.95,y:Math.min(-rad*.35,y),rad,l:Math.min(1,(-y/h)*.9+r()*.35)});
  }
  dots.sort((a,b)=>a.l-b.l);
  const shades=['#1f5c36','#2f7a45','#4a9a54','#6fb862','#a2d57c'];
  const box={x:-w*1.2,y:-h*1.3,w:w*2.4,h:h*1.3},all=()=>{ctx.beginPath();for(const d of dots){ctx.moveTo(d.x+d.rad,d.y);ctx.arc(d.x,d.y,d.rad,0,Math.PI*2)}};
  ctx.save();ctx.beginPath();ctx.rect(-w*2,-h*3,w*4,h*3);ctx.clip();
  for(const d of dots){const c=shades[Math.min(4,Math.floor(d.l*5))],g=ctx.createRadialGradient(d.x-d.rad*.3,d.y-d.rad*.4,d.rad*.1,d.x,d.y,d.rad);g.addColorStop(0,blendHex(c,'#e4f5b8',.25));g.addColorStop(1,c);ctx.beginPath();ctx.arc(d.x,d.y,d.rad,0,Math.PI*2);ctx.fillStyle=g;ctx.fill()}
  grain(ctx,all,box,'#e6f6bd',r,.025,Math.max(1,s*.011),.6);
  grain(ctx,all,box,'#14402a',r,.008,Math.max(1,s*.011),.3);
  ctx.restore();
 },
 antler(ctx,s,r){                                            // 鹿角草: one small stalk with paired finger leaves reaching up, flat as cut paper
  const stalks=r()<.4?2:1,pale=r()<.3;
  for(let k=0;k<stalks;k++){
   const len=s*(k?1.05:1.5)*(.85+.25*r()),x0=k?(r()<.5?-1:1)*s*.22:0,pts=vaseStem(x0,len,(r()-.5)*.25+(k?x0/s*.6:0),1,.25,r);
   const c0=pale?'#c9c99a':'#4f8f7c',c1=pale?'#e6e4bf':'#86bba3';
   stem(ctx,pts,Math.max(1.6,s*.06),c0,blendHex(c0,c1,.5));
   const pairs=3+Math.floor(r()*2);
   for(let i=0;i<pairs;i++){const u=.28+.6*i/pairs,{x,y,ang}=along(pts,u),ln=s*(.46-.2*u)*(.85+.25*r());
    for(const side of [-1,1]){if(i===0&&r()<.3)continue;sprig(ctx,x,y,ang+side*(.85-.25*u+(r()-.5)*.15),ln,s*.036,-side*(.55+.2*r()),c0,c1,'blunt',1,.35)}}
   const t=along(pts,1);for(const a of [-.32,.32])sprig(ctx,t.x,t.y,t.ang+a,s*.26,s*.034,-a*.5,c0,c1,'blunt',1,.35);
  }
 },
 lotus(ctx,s,r,h){                                           // 睡莲: pads on the surface, seen from under water, and one bloom
  const pads=4+Math.floor(r()*2),top=-h+s*.06,span=s*1.25,list=[];
  for(let i=0;i<pads;i++){const t=pads>1?i/(pads-1):.5;list.push({x:(t-.5)*2*span+(r()-.5)*s*.25,rx:s*(.36+.2*r()),q:r()})}
  const flower=list[Math.floor(pads/2)];
  for(const p of list){                                       // stems rise almost straight from a loose clump of roots, with a slow S-bend
   const root=p.x*.42,pts=[];for(let k=0;k<=24;k++){const u=k/24;pts.push([mix(root,p.x,u*u*(3-2*u))+Math.sin(u*Math.PI*2+p.q*6)*s*.16*(.4+p.q)+Math.sin(u*Math.PI)*s*.2*(p.q-.4),mix(0,top+s*.02,u)])}
   strokeLine(ctx,pts,Math.max(1.2,s*.022),vgrad(ctx,0,top,[[0,'rgba(120,180,120,0)'],[.45,'rgba(120,180,120,.22)'],[1,'rgba(130,190,120,.55)']]));
  }
  for(const p of list){
   const ry=p.rx*.2,g=ctx.createLinearGradient(0,top-ry,0,top+ry);g.addColorStop(0,'#b6e08e');g.addColorStop(.5,blend('#4fa45e','#5cb066',p.q));g.addColorStop(1,'#2a7548');
   ctx.beginPath();ctx.ellipse(p.x,top,p.rx,ry,0,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();
   ctx.beginPath();ctx.moveTo(p.x,top);ctx.lineTo(p.x+p.rx*(p.q>.5?.95:-.95),top+ry*.2);ctx.lineTo(p.x+p.rx*(p.q>.5?.8:-.8),top+ry*.95);ctx.closePath();ctx.fillStyle='rgba(12,46,40,.5)';ctx.fill();
  }
  const fx=flower.x+flower.rx*.5,fy=top-s*.03;
  for(let k=0;k<7;k++){const a=(k-3)*.36,ln=s*(.3-.035*Math.abs(k-3));leaf(ctx,fx,fy,a,ln,ln*.32,blendHex('#e87f9d','#f1a6ba',Math.abs(k-3)/3),'#fff2ec','lance')}
  leaf(ctx,fx,fy,0,s*.2,s*.075,'#f4b3c3','#fffaf4','lance');
  const bx=list[0].x+list[0].rx*.4,by=top+s*.5;
  {const root=bx*.42,pts=[];for(let k=0;k<=20;k++){const u=k/20;pts.push([mix(root,bx,u*u*(3-2*u))+Math.sin(u*Math.PI)*s*.1,mix(0,by,u)])}strokeLine(ctx,pts,Math.max(1.2,s*.024),'rgba(120,180,120,.75)')}
  leaf(ctx,bx,by,.12,s*.26,s*.08,'#9cc88a','#f6b9c8','lance');
 },
};

/** Margins the painted picture needs around the plant's nominal box. */
const PAD=.3;
/**
 * Paint one plant. `unit` = device pixels per world unit times the item's scale;
 * `surfaceHeight` (device px) is how far a floating plant has to climb.
 * Returns {canvas, rootX, rootY, width, height} - root in canvas pixels.
 */
export function paintPlant(kind,seed,unit,surfaceHeight=0,create=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c}){
 const spec=PLANTS[kind],paint=PAINT[kind];if(!spec||!paint)return null;
 const h=spec.surface?Math.max(unit,surfaceHeight):spec.height*unit,w=spec.width*unit,pad=Math.ceil(PAD*unit);
 const cw=Math.max(8,Math.ceil(w+pad*2)),ch=Math.max(8,Math.ceil(h+pad*(spec.surface?1.6:1.2)));
 const canvas=create(cw,ch),ctx=canvas.getContext('2d'),rootX=cw/2,rootY=ch-Math.ceil(pad*.2);
 ctx.translate(rootX,rootY);paint(ctx,unit,seeded(seed),h);
 return {canvas,rootX,rootY,width:cw,height:ch,plantHeight:h};
}
export const PLANT_KINDS=Object.keys(PAINT);

/** Sideways offset (in world units) of a band of the plant at height u (0 root .. 1 tip) at time t. */
export function swayOffset(kind,u,t,seed=0,strength=1){
 const spec=PLANTS[kind];if(!spec)return 0;
 const profile=spec.surface?Math.sin(Math.PI*Math.min(1,u))*.7:u**1.6,ph=seed*.37;
 return spec.sway*strength*profile*(.16*Math.sin(t*.9+ph-u*2.2)+.07*Math.sin(t*1.7+ph*1.3-u*4.1)+.05*Math.sin(t*.31+ph));
}
