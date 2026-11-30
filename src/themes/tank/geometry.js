// Where things are. The tank is a 2.5-D stage: a sand floor seen from slightly above
// (the same camera the scenery was rendered with) and a water column over it.
// World units: the water is VIEW_UNITS tall on any screen; x runs across, centred.
import {TANK_ART,TANK_FLOOR as F} from './art-manifest.js';
import {SCENERY,PLANTS} from './catalog.js';

export const VIEW_UNITS=9.2;
export const SURFACE_Y=.34;                 // the water surface, in units from the top of the screen
const PITCH=F.pitch*Math.PI/180;
export const SIN=Math.sin(PITCH),COS=Math.cos(PITCH);
export const FLOOR_HALF=F.depth/2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/** Everything the renderer and the pointer need to agree on for one canvas size (CSS pixels). */
export function layout(width,height){
 const u=height/VIEW_UNITS,stripH=F.h/F.ppu*u,natural=F.w/F.ppu*u;
 const stretch=Math.max(1,width/natural),stripTop=height-stripH;
 return {width,height,u,stripH,stripW:natural*stretch,stretch,stripTop,originY:stripTop+F.origin*stripH,frontY:stripTop+F.front*stripH,halfW:width/2/u};
}

/** Height of the sand at a floor position (gy: -FLOOR_HALF at the glass .. +FLOOR_HALF at the back). */
export function floorHeight(gx,gy,stretch=1){
 const H=F.heights,fx=clamp((gx/stretch-H.x0)/(H.x1-H.x0),0,1)*(H.nx-1),fy=clamp((gy-H.y0)/(H.y1-H.y0),0,1)*(H.ny-1);
 const ix=Math.min(H.nx-2,Math.floor(fx)),iy=Math.min(H.ny-2,Math.floor(fy)),tx=fx-ix,ty=fy-iy,z=H.z,i=iy*H.nx+ix;
 return (z[i]*(1-tx)+z[i+1]*tx)*(1-ty)+(z[i+H.nx]*(1-tx)+z[i+H.nx+1]*tx)*ty;
}
export const depthToFloor=d=>-FLOOR_HALF+clamp(d,0,1)*F.depth;
export const floorToDepth=gy=>clamp((gy+FLOOR_HALF)/F.depth,0,1);

export function groundToScreen(L,gx,gy,lift=0){
 const z=floorHeight(gx,gy,L.stretch)+lift;
 return {x:L.width/2+gx*L.u,y:L.originY-(gy*SIN+z*COS)*L.u};
}
/** Screen y of the sand directly under world x at depth d, in world units from the top. */
export const floorLine=(L,gx,d)=>groundToScreen(L,gx,depthToFloor(d)).y/L.u;

/** Pointer -> floor. Above the back edge of the sand the point is "lifted": set on top of something. */
export function screenToGround(L,px,py){
 const gx=(px-L.width/2)/L.u,y=gy=>groundToScreen(L,gx,gy).y;
 if(py<=y(FLOOR_HALF))return {gx,gy:FLOOR_HALF,lift:(y(FLOOR_HALF)-py)/(L.u*COS)};
 if(py>=y(-FLOOR_HALF))return {gx,gy:-FLOOR_HALF,lift:0};
 let near=-FLOOR_HALF,far=FLOOR_HALF;                       // y falls as gy grows: bisect
 for(let i=0;i<22;i++){const mid=(near+far)/2;if(y(mid)>py)near=mid;else far=mid}
 return {gx,gy:(near+far)/2,lift:0};
}

export const itemGround=(L,item)=>({gx:(item.x-.5)*2*L.halfW,gy:depthToFloor(item.d)});
export function itemFoot(L,item){const g=itemGround(L,item);return groundToScreen(L,g.gx,g.gy,item.lift||0)}

/** Screen box of an item: {x,y,w,h} plus its standing point. Plants grow from the foot; a lotus reaches the surface. */
export function itemBox(L,item){
 const foot=itemFoot(L,item),art=TANK_ART[item.kind];
 if(SCENERY[item.kind]&&art){const k=item.scale*L.u/art.ppu,w=art.w*k,h=art.h*k,fx=(item.flip?art.w-art.foot[0]:art.foot[0])*k;return {x:foot.x-fx,y:foot.y-art.foot[1]*k,w,h,foot,k}}
 const p=PLANTS[item.kind];if(!p)return {x:foot.x,y:foot.y,w:0,h:0,foot,k:1};
 const w=p.width*item.scale*L.u,h=p.surface?Math.max(L.u,foot.y-SURFACE_Y*L.u+L.u*.1):p.height*item.scale*L.u;
 return {x:foot.x-w/2,y:foot.y-h,w,h,foot,k:item.scale*L.u};
}

/** True where the item is really drawn (not just inside its box). Plants use a soft central column. */
export function itemHit(L,item,px,py){
 const b=itemBox(L,item);if(px<b.x||py<b.y||px>b.x+b.w||py>b.y+b.h)return false;
 const art=TANK_ART[item.kind];
 if(!SCENERY[item.kind]||!art?.mask)return Math.abs(px-(b.x+b.w/2))<b.w*.42;
 let u=(px-b.x)/b.w;if(item.flip)u=1-u;const v=(py-b.y)/b.h,m=art.mask;
 return m.rows[Math.min(m.h-1,Math.floor(v*m.h))]?.[Math.min(m.w-1,Math.floor(u*m.w))]==='1';
}

/** Items back-to-front. Ties keep their saved order, so "bring forward" can break them. */
export const drawOrder=items=>items.map((item,i)=>({item,i})).sort((a,b)=>b.item.d-a.item.d||a.i-b.i).map(e=>e.item);
export function hitItem(L,items,px,py){const order=drawOrder(items);for(let i=order.length-1;i>=0;i--)if(itemHit(L,order[i],px,py))return order[i];return null}

/** Keep a dragged item on the stage. */
export function fitItem(item){
 const lim=SCENERY[item.kind]||PLANTS[item.kind]||{min:.4,max:1.6};
 return {...item,x:clamp(Number.isFinite(item.x)?item.x:.5,.01,.99),d:clamp(Number.isFinite(item.d)?item.d:.5,0,1),lift:clamp(Number.isFinite(item.lift)?item.lift:0,0,5.5),
  scale:clamp(Number.isFinite(item.scale)?item.scale:1,lim.min,lim.max),flip:!!item.flip};
}

/**
 * How high a guest standing at screen fraction `x` must be lifted to stand on the crest of `host`
 * (and the depth that puts it just behind that crest, so the stone hides its foot).
 */
export function standOn(L,host,x){
 const art=TANK_ART[host.kind];if(!art?.mask)return {d:host.d,lift:0};
 const box=itemBox(L,host),m=art.mask;let u=(x*L.width-box.x)/box.w;if(host.flip)u=1-u;
 const col=clamp(Math.floor(u*m.w),0,m.w-1);let row=m.rows.findIndex(r=>r[col]==='1');
 if(row<0)return {d:host.d,lift:0};
 const d=Math.min(1,host.d+.004),crest=box.y+(row+.9)/m.h*box.h,ground=groundToScreen(L,(x-.5)*2*L.halfW,depthToFloor(d)).y;
 return {d,lift:Math.max(0,(ground-crest)/(L.u*COS))};
}

const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
/**
 * A good free spot for a new piece added with one click: on the sand, on screen, clear of the
 * interface (`avoid`: screen rectangles) and of the pieces already there, if there is room.
 * Plants may tuck in among stones; stones and ornaments prefer open sand.
 */
export function findSpot(L,items,kind,{avoid=[],rng=Math.random,scale}={}){
 const spec=SCENERY[kind]||PLANTS[kind];if(!spec)return null;
 const plant=!!PLANTS[kind],surface=!!spec.surface,size=scale??spec.size??1;
 const depths=surface?[.5]:plant?[.5,.62,.74,.86,.95]:[.18,.3,.42,.54,.66,.78,.9];
 const others=items.map(i=>({box:itemBox(L,i),plant:!!PLANTS[i.kind]}));
 let best=null;
 for(let x=.06;x<=.941;x+=.022)for(const d of depths){
  const item={kind,x,d,lift:0,scale:size,flip:false},b=itemBox(L,item),area=Math.max(1,b.w*b.h);
  let cost=0;
  for(const o of others){const f=overlap(b,o.box)/area;cost+=f*(plant?(o.plant?.9:.3):(o.plant?.45:1.4))}
  for(const r of avoid)cost+=overlap(b,r)/area*4;
  const off=Math.max(0,-b.x)+Math.max(0,b.x+b.w-L.width);cost+=off/b.w*12;          // nothing half off the screen
  if(!surface&&b.y<SURFACE_Y*L.u+L.u*.2)cost+=1;                           // too tall to stand there under the surface
  cost+=Math.abs(d-(plant?.78:.5))*.12+rng()*.06;
  if(!best||cost<best.cost)best={cost,x,d};
 }
 return fitItem({kind,x:best.x,d:best.d,lift:0,scale:size,flip:rng()<.3});
}
