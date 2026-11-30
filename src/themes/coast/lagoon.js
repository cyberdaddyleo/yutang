// Lagoon water (v5 art). A clear, sunlit tropical shallow seen from above:
// transparent mint over sand, turquoise mid-water, deep blue offshore, an
// animated caustic light net on the shallow seabed, slow swell shading and
// sparse sun glints in deeper water. Habitat, tide geometry and the shared
// texture mask used by rock-contact foam are unchanged (see CoastWater).
import {WORLD_WIDTH as W,WORLD_HEIGHT as H,waterBoundary,POOL} from './geometry.js';
import {CoastWater,FIELD_W,FIELD_H,PIXEL,distanceToMask} from './water.js';
import {signedShoreDistance,composeLagoonField} from './lagoon-field.js';

const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
const make=(w,h)=>{const c=typeof document!=='undefined'?document.createElement('canvas'):null;if(c){c.width=w;c.height=h;}return c;};
const TAU=Math.PI*2;
function seeded(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

// ---- optical colour by effective depth (world px) -------------------------
// Stops were sampled from the approved "Ocean Shallows" reference: water over
// pale sand is a thin mint film, then aqua, turquoise and an ink-blue offshore.
export const LAGOON_STOPS=Object.freeze([
  // depth, r, g, b, alpha
  [0, 200,240,224,0],
  [3, 196,240,222,.10],
  [14,160,228,210,.22],
  [40, 96,200,196,.40],
  [85, 44,158,172,.58],
  [150,28,126,158,.72],
  [240,22,104,144,.82],
  [380,16, 86,130,.88],
  [600,12, 70,118,.92],
]);
// Sea floor offshore keeps getting deeper even while the tide is low.
export const SEA_DEPTH_GAIN=.45;
// Vertical tide range expressed as optical depth: beach that only floods at
// high water stays a thin mint film, the low-tide channel turns turquoise.
export const TIDE_SPAN=140;
export const FLOOD_LEVELS=33;
const LUT_STEP=4,LUT_MAX=600,LUT=new Float32Array((LUT_MAX*LUT_STEP+1)*5);
for(let i=0;i<=LUT_MAX*LUT_STEP;i++){
  const d=i/LUT_STEP;let k=0;while(k<LAGOON_STOPS.length-2&&d>LAGOON_STOPS[k+1][0])k++;
  const a=LAGOON_STOPS[k],b=LAGOON_STOPS[k+1],t=smooth(0,1,clamp((d-a[0])/(b[0]-a[0])));
  for(let c=0;c<4;c++)LUT[i*5+c]=a[c+1]+(b[c+1]-a[c+1])*t;
  LUT[i*5+4]=smooth(0,32,d)*(.3+.7*smooth(20,340,d));
}
export function lagoonOptical(depth){
  const i=Math.min(LUT_MAX*LUT_STEP,Math.max(0,Math.round(depth*LUT_STEP)))*5;
  return {r:LUT[i],g:LUT[i+1],b:LUT[i+2],a:LUT[i+3],texture:LUT[i+4]};
}
// Caustic light is strongest a little way out from the swash and fades into
// the deep blue; swell shading and glints only appear further out.
export function causticWeight(depth){return depth<=0?0:smooth(1.5,12,depth)*(1-.5*smooth(35,120,depth)-.5*smooth(120,250,depth));}
export function deepWeight(depth){return smooth(70,260,depth);}
const WET=[200,182,146];
export function fillLagoonPixels(data,texture,mask,inside,peak,peakDistance,seaDepth,shallow,deep,depthOut,floodLevel=null,level=1){
  for(let i=0;i<mask.length;i++){
    const o=i*4,shore=mask[i]?Math.max(0,(inside[i]-.5)*PIXEL):0;
    const tidal=floodLevel?Math.max(0,(level-floodLevel[i])*TIDE_SPAN):shore;
    const depth=mask[i]?Math.min(shore,tidal)+(seaDepth?seaDepth[i]*SEA_DEPTH_GAIN:0):0;
    const q=Math.min(LUT_MAX*LUT_STEP,Math.round(depth*LUT_STEP))*5;
    const wa=mask[i]?LUT[q+3]:0;
    // Freshly uncovered sand stays darker for a while as the sea recedes.
    const wet=peak?.[i]?.26*smooth(0,34,peakDistance[i]*PIXEL)*(1-smooth(0,40,depth)):0;
    const alpha=wa+wet*(1-wa),mix=alpha?wa/alpha:0;
    data[o]=Math.round(WET[0]*(1-mix)+LUT[q]*mix);
    data[o+1]=Math.round(WET[1]*(1-mix)+LUT[q+1]*mix);
    data[o+2]=Math.round(WET[2]*(1-mix)+LUT[q+2]*mix);
    data[o+3]=Math.round(alpha*255);
    if(texture){texture[o]=texture[o+1]=texture[o+2]=255;texture[o+3]=mask[i]?Math.round(LUT[q+4]*255):0;}
    if(shallow){shallow[o]=shallow[o+1]=shallow[o+2]=255;shallow[o+3]=mask[i]?Math.round(causticWeight(depth)*255):0;}
    if(deep){deep[o]=deep[o+1]=deep[o+2]=255;deep[o+3]=mask[i]?Math.round(deepWeight(depth)*255):0;}
    if(depthOut)depthOut[i]=mask[i]?depth:-1;
  }
}

// ---- procedural textures --------------------------------------------------
/** Tileable animated Worley-edge caustics. Returns alpha intensity frames. */
export function causticFrame(t,{size=256,cells=5,seed=3}={}){
  const rnd=seeded(seed),n=cells*cells,base=new Float32Array(n*2),rad=new Float32Array(n),ph=new Float32Array(n),dir=new Int8Array(n);
  for(let i=0;i<n;i++){base[i*2]=.15+.7*rnd();base[i*2+1]=.15+.7*rnd();rad[i]=.10+.12*rnd();ph[i]=rnd()*TAU;dir[i]=rnd()<.5?-1:1;}
  const px=new Float32Array(n),py=new Float32Array(n);
  for(let i=0;i<n;i++){const a=ph[i]+dir[i]*TAU*t;px[i]=base[i*2]+rad[i]*Math.cos(a);py[i]=base[i*2+1]+rad[i]*Math.sin(a);}
  const out=new Uint8ClampedArray(size*size),k=cells/size,tt=TAU*t;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const X=x*k,Y=y*k;
    const wx=X+.10*Math.sin(TAU*(Y/cells)*2+tt)+.06*Math.sin(TAU*(X/cells+Y/cells)*3-tt);
    const wy=Y+.10*Math.sin(TAU*(X/cells)*2-tt+1.3)+.06*Math.sin(TAU*(X/cells-Y/cells)*3+tt);
    const cx=Math.floor(wx),cy=Math.floor(wy);let f1=9,f2=9;
    for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
      const gx=cx+ox,gy=cy+oy,ix=((gx%cells)+cells)%cells,iy=((gy%cells)+cells)%cells,j=iy*cells+ix;
      const d=Math.hypot(wx-(gx+px[j]),wy-(gy+py[j]));
      if(d<f1){f2=f1;f1=d;}else if(d<f2)f2=d;
    }
    const e=f2-f1;let v=Math.exp(-e/.045)*.95+Math.exp(-e/.12)*.22;v*=.72+.28*Math.min(1,f1*2.2);
    out[y*size+x]=Math.round(clamp(v)*255);
  }
  return out;
}
function alphaCanvas(values,size,rgb=[255,255,246]){
  const c=make(size,size);if(!c)return null;const g=c.getContext('2d'),img=g.createImageData(size,size),d=img.data;
  for(let i=0;i<values.length;i++){d[i*4]=rgb[0];d[i*4+1]=rgb[1];d[i*4+2]=rgb[2];d[i*4+3]=values[i];}
  g.putImageData(img,0,0);return c;
}
/** Tileable soft value noise (alpha), used to dapple the caustic light. */
export function dappleTile(size=128,seed=5,cells=4){
  const rnd=seeded(seed),g=new Float32Array(cells*cells);for(let i=0;i<g.length;i++)g[i]=rnd();
  const out=new Uint8ClampedArray(size*size),f=t=>t*t*(3-2*t);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const X=x/size*cells,Y=y/size*cells,ix=Math.floor(X),iy=Math.floor(Y),fx=f(X-ix),fy=f(Y-iy);
    const v=(a,b)=>g[((b%cells)+cells)%cells*cells+((a%cells)+cells)%cells];
    const n=(v(ix,iy)*(1-fx)+v(ix+1,iy)*fx)*(1-fy)+(v(ix,iy+1)*(1-fx)+v(ix+1,iy+1)*fx)*fy;
    out[y*size+x]=Math.round((.28+.72*smooth(.15,.85,n))*255);
  }
  return out;
}
/** Tileable swell: soft lit faces and cool troughs, integer wave vectors. */
export function swellTile(size=256,seed=11){
  const rnd=seeded(seed),waves=[];
  const dirs=[[3,-2],[4,-3],[2,-1],[5,-2],[1,-3],[3,1],[6,-5]];
  for(const [kx,ky] of dirs)waves.push({kx,ky,a:(.6+.8*rnd())/Math.hypot(kx,ky),p:rnd()*TAU});
  const light=new Uint8ClampedArray(size*size),dark=new Uint8ClampedArray(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let gx=0,gy=0;
    for(const w of waves){const ph=TAU*(w.kx*x+w.ky*y)/size+w.p,c=Math.cos(ph)*w.a;gx+=c*w.kx;gy+=c*w.ky;}
    const facing=-(gx*.55+gy*.83)*.22;
    light[y*size+x]=Math.round(clamp(facing-.15)*255);
    dark[y*size+x]=Math.round(clamp(-facing-.2)*255);
  }
  return {light,dark};
}

// ---- runtime --------------------------------------------------------------
export function boxBlur(src,w,h,r){
  const tmp=new Float32Array(src.length),out=new Float32Array(src.length);
  for(let y=0;y<h;y++){let acc=0;for(let x=-r;x<=r;x++)acc+=src[y*w+Math.min(w-1,Math.max(0,x))];
    for(let x=0;x<w;x++){tmp[y*w+x]=acc/(2*r+1);acc+=src[y*w+Math.min(w-1,x+r+1)]-src[y*w+Math.max(0,x-r)];}}
  for(let x=0;x<w;x++){let acc=0;for(let y=-r;y<=r;y++)acc+=tmp[Math.min(h-1,Math.max(0,y))*w+x];
    for(let y=0;y<h;y++){out[y*w+x]=acc/(2*r+1);acc+=tmp[Math.min(h-1,y+r+1)*w+x]-tmp[Math.max(0,y-r)*w+x];}}
  return out;
}
export class LagoonWater extends CoastWater {
  constructor({causticFrames=24}={}){
    super();
    this.materialUpgrade=true;this.lagoon=true;
    const low=this.raster(0),din=distanceToMask(low,true);
    this.seaDepth=Float32Array.from(low,(v,i)=>v?Math.max(0,(din[i]-.5)*PIXEL):0);
    // Level at which each cell first floods (a stand-in for seabed height).
    const flood=new Float32Array(FIELD_W*FIELD_H).fill(1.08);
    for(let k=FLOOD_LEVELS-1;k>=0;k--){const lv=k/(FLOOD_LEVELS-1),m=k?this.raster(lv):low;for(let i=0;i<m.length;i++)if(m[i])flood[i]=lv;}
    this.floodLevel=boxBlur(flood,FIELD_W,FIELD_H,2);
    // Sunlight dapple: patchy caustic strength, sampled once at field scale.
    const dap=dappleTile(128,5,4),tileWorld=760;this.dapple=new Float32Array(FIELD_W*FIELD_H);
    for(let y=0;y<FIELD_H;y++)for(let x=0;x<FIELD_W;x++){
      const u=((x*PIXEL+80)/tileWorld*128)%128,v=((y*PIXEL)/tileWorld*128)%128;
      this.dapple[y*FIELD_W+x]=dap[(Math.floor(v)%128)*128+(Math.floor(u)%128)]/255;
    }
    this.lightTime=-1;this.swellTime=-1;
    this.depth=new Float32Array(FIELD_W*FIELD_H).fill(-1);
    this.shallowMask=make(FIELD_W,FIELD_H);this.deepMask=make(FIELD_W,FIELD_H);
    this.shallowPixels=this.shallowMask.getContext('2d').createImageData(FIELD_W,FIELD_H);
    this.deepPixels=this.deepMask.getContext('2d').createImageData(FIELD_W,FIELD_H);
    this.frameCount=causticFrames;this.frames=[];this.frameSeed=3;
    this.light=make(1,1);this.lightCtx=this.light.getContext('2d');this.lightScale=0;
    this.swell=null;this.swellLayer=make(1,1);this.swellCtx=this.swellLayer.getContext('2d');
    const rnd=seeded(77);this.glints=Array.from({length:420},()=>({x:rnd()*W,y:rnd()*H,phase:rnd()*TAU,speed:1.1+rnd()*2.2,len:.8+rnd()*2.4,angle:-.35+rnd()*.25}));
    // v6: float field for the WebGL water (see lagoon-field.js / lagoon-gl.js).
    this.fieldData=new Float32Array(FIELD_W*FIELD_H*4);this.fieldVersion=0;this.shaderWater=false;
    // The pool's signed distance is blurred so its traced rim reads as a soft basin.
    this.pool=boxBlur(boxBlur(signedShoreDistance(this.rasterAlpha(POOL),FIELD_W,FIELD_H,PIXEL,4,3),FIELD_W,FIELD_H,3),FIELD_W,FIELD_H,2);
  }
  /** Anti-aliased coverage of a world polygon on the field grid (ImageData RGBA). */
  rasterAlpha(boundary){
    const ctx=this.maskCtx;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,FIELD_W,FIELD_H);ctx.setTransform(1/PIXEL,0,0,1/PIXEL,0,0);ctx.fillStyle='#fff';
    const p=new Path2D();boundary.forEach((q,i)=>i?p.lineTo(q.x,q.y):p.moveTo(q.x,q.y));p.closePath();ctx.fill(p);
    return ctx.getImageData(0,0,FIELD_W,FIELD_H).data;
  }
  /** Spread texture synthesis across frames so the first paint never stalls. */
  prepare(budgetMs=6){
    const start=performance.now();
    if(!this.swell){
      const s=swellTile(256),c=make(256,256),g=c.getContext('2d'),img=g.createImageData(256,256),d=img.data;
      // One tile carries lit faces (white) and troughs (deep blue).
      for(let i=0;i<s.light.length;i++){const l=s.light[i],k=s.dark[i],a=Math.max(l,k*.62);d[i*4]=l>=k?236:6;d[i*4+1]=l>=k?252:46;d[i*4+2]=l>=k?255:82;d[i*4+3]=a;}
      g.putImageData(img,0,0);this.swell=c;
    }
    while(this.frames.length<this.frameCount&&performance.now()-start<budgetMs){
      const t=this.frames.length/this.frameCount;this.frames.push(alphaCanvas(causticFrame(t,{seed:this.frameSeed}),256));
      this.lightTime=-1;
    }
    return this.frames.length>=this.frameCount;
  }
  setSea(){/* the lagoon surface is procedural */}
  rebuildSea(){this.textureDirty=false;}
  update(level,wetPeak,time){
    const key=Math.round(level*500),wetKey=Math.round(wetPeak*80);
    if(key===this.lastKey&&wetKey===this.lastWetKey)return;
    if(this.lastTime>=0&&time-this.lastTime<.06&&Math.abs(level-this.level)<.012)return;
    this.lastKey=key;this.lastWetKey=wetKey;this.lastTime=time;this.level=level;
    if(this.shaderWater){
      // The shader needs only the float field; skip the 2D colour rasters.
      const signed=signedShoreDistance(this.rasterAlpha(waterBoundary(level)),FIELD_W,FIELD_H,PIXEL,4,3);
      const peakSigned=wetPeak>level+.01?signedShoreDistance(this.rasterAlpha(waterBoundary(wetPeak)),FIELD_W,FIELD_H,PIXEL,4,3):null;
      composeLagoonField(this.fieldData,{signed,seaDepth:this.seaDepth,floodLevel:this.floodLevel,level,pool:this.pool,peakSigned});
      for(let i=0;i<this.depth.length;i++)this.depth[i]=signed[i]>0?this.fieldData[i*4]:-1;
      this.fieldVersion++;return;
    }
    const mask=this.raster(level),inside=distanceToMask(mask,true);
    let peak=null,peakDistance=null;if(wetPeak>level+.01){peak=this.raster(wetPeak);peakDistance=distanceToMask(peak,true);}
    fillLagoonPixels(this.pixels.data,this.texturePixels.data,mask,inside,peak,peakDistance,this.seaDepth,this.shallowPixels.data,this.deepPixels.data,this.depth,this.floodLevel,level);
    this.ctx.putImageData(this.pixels,0,0);this.textureCtx.putImageData(this.texturePixels,0,0);
    const sp=this.shallowPixels.data;for(let i=0;i<this.dapple.length;i++)sp[i*4+3]=Math.round(sp[i*4+3]*this.dapple[i]);
    this.shallowMask.getContext('2d').putImageData(this.shallowPixels,0,0);this.deepMask.getContext('2d').putImageData(this.deepPixels,0,0);
    this.lightTime=-1;this.swellTime=-1;
  }
  depthAt(x,y){
    const fx=Math.min(FIELD_W-1,Math.max(0,Math.floor(x/PIXEL))),fy=Math.min(FIELD_H-1,Math.max(0,Math.floor(y/PIXEL)));
    return this.depth[fy*FIELD_W+fx];
  }
  ensureLight(scale){
    const w=Math.max(64,Math.round(W*scale)),h=Math.max(36,Math.round(H*scale));
    if(this.light.width!==w||this.light.height!==h){this.light.width=w;this.light.height=h;this.lightCtx=this.light.getContext('2d');this.lightTime=-1;}
    const sw=Math.round(W/4),sh=Math.round(H/4);
    if(this.swellLayer.width!==sw||this.swellLayer.height!==sh){this.swellLayer.width=sw;this.swellLayer.height=sh;this.swellCtx=this.swellLayer.getContext('2d');this.swellTime=-1;}
    this.lightScale=w/W;
  }
  /** Sun light through the surface: caustic net on the shallows, swell offshore. */
  drawSurface(ctx,waterPath,time=0,{reducedMotion=false,strength=1,quality='high'}={}){
    this.prepare();if(!this.frames.length||strength<=0)return;
    this.ensureLight(quality==='low'?.5:1);
    const t=reducedMotion?0:time,s=this.lightScale;
    // The light layers animate slowly; refresh them at most ~30 Hz / ~15 Hz.
    if(this.lightTime<0||Math.abs(t-this.lightTime)>=1/30){
      this.lightTime=t;const g=this.lightCtx,w=this.light.width,h=this.light.height;
      g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='copy';g.globalAlpha=1;g.fillStyle='rgba(0,0,0,0)';g.fillRect(0,0,w,h);
      g.globalCompositeOperation='source-over';
      const n=this.frames.length,cycle=n<this.frameCount?0:(t/4.2)%1,f=cycle*n,i=Math.floor(f)%n,j=(i+1)%n,blend=reducedMotion?0:f-Math.floor(f);
      const tile=175*s/256,drift=t*6;
      const layer=(frame,alpha)=>{const p=g.createPattern(frame,'repeat');p.setTransform?.(new DOMMatrix([tile,0,0,tile,drift*s,drift*.4*s]));g.globalAlpha=alpha;g.fillStyle=p;g.fillRect(0,0,w,h);};
      layer(this.frames[i],1-blend);
      if(blend>.02){g.globalCompositeOperation='lighter';layer(this.frames[j],blend);}
      // Caustics only where the water is shallow (and sunlit), from the tide mask.
      g.globalAlpha=1;g.globalCompositeOperation='destination-in';g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium';
      g.drawImage(this.shallowMask,0,0,w,h);g.globalCompositeOperation='source-over';
    }
    if(this.swell&&(this.swellTime<0||Math.abs(t-this.swellTime)>=1/15)){
      this.swellTime=t;const sg=this.swellCtx,sw=this.swellLayer.width,sh=this.swellLayer.height,ss=sw/W;
      const paint=(alpha,dx,dy,scale)=>{const p=sg.createPattern(this.swell,'repeat');p.setTransform?.(new DOMMatrix([scale*ss,0,0,scale*ss,dx*ss,dy*ss]));sg.globalAlpha=alpha;sg.fillStyle=p;sg.fillRect(0,0,sw,sh);};
      sg.setTransform(1,0,0,1,0,0);sg.globalCompositeOperation='copy';sg.globalAlpha=1;sg.fillStyle='rgba(0,0,0,0)';sg.fillRect(0,0,sw,sh);
      sg.globalCompositeOperation='source-over';paint(1,t*11,-t*7,2.6);paint(.55,-t*5+120,t*3+60,4.1);
      sg.globalCompositeOperation='destination-in';sg.globalAlpha=1;sg.drawImage(this.deepMask,0,0,sw,sh);sg.globalCompositeOperation='source-over';
    }
    ctx.save();ctx.clip(waterPath);ctx.imageSmoothingEnabled=true;
    // Canvas fallback only (no GPU): keep the light net faint over the painted bed.
    ctx.globalAlpha=.42*strength;ctx.drawImage(this.light,0,0,W,H);
    if(this.swell){ctx.globalAlpha=.95*strength;ctx.drawImage(this.swellLayer,0,0,W,H);}
    ctx.restore();
  }
  /** Sparse sun glints that twinkle on deeper water. */
  drawGlints(ctx,waterPath,time=0,{reducedMotion=false,strength=1}={}){
    if(strength<=0)return;
    const buckets=[new Path2D(),new Path2D(),new Path2D(),new Path2D()];let any=false;
    for(const g of this.glints){
      const x=(g.x+(reducedMotion?0:time*7))%W,y=(g.y-(reducedMotion?0:time*3)+H)%H,d=this.depthAt(x,y);if(d<60)continue;
      const tw=reducedMotion?.35:Math.pow(Math.max(0,Math.sin(time*g.speed+g.phase)),14);
      const a=tw*deepWeight(d);if(a<.04)continue;
      const b=buckets[Math.min(3,Math.floor(a*4))],c=Math.cos(g.angle)*g.len*(.6+.4*tw),s=Math.sin(g.angle)*g.len*(.6+.4*tw);
      b.moveTo(x-c,y-s);b.lineTo(x+c,y+s);any=true;
    }
    if(!any)return;
    ctx.save();ctx.clip(waterPath);ctx.lineCap='round';
    for(let i=0;i<4;i++){ctx.globalAlpha=strength*(.22+i*.2);ctx.strokeStyle='#fbfff8';ctx.lineWidth=.9+i*.3;ctx.stroke(buckets[i]);}
    ctx.restore();
  }
  drawSea(){/* replaced by drawSurface/drawGlints */}
  destroy(){
    super.destroy();
    for(const c of [this.shallowMask,this.deepMask,this.light,this.swellLayer,...this.frames])if(c)c.width=1;
    this.frames=[];this.depth=null;this.seaDepth=null;this.fieldData=null;this.pool=null;
  }
}
