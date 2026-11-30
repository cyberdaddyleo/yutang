// The studio's brush. Strokes are laid down as overlapping soft dabs on a separate stroke
// sheet and only merged into the drawing when the brush lifts, so one stroke has one even
// strength however often it crosses itself. Flood fill and its helpers are plain array
// code and can be tested without a canvas.

export const BOARD_W=900,BOARD_H=600;
export const TOOL_SPEC=Object.freeze({
 brush:{hardness:.72,spacing:.1,flow:1,dynamic:true,width:1},
 liner:{hardness:.92,spacing:.14,flow:1,dynamic:false,width:.36},
 wash:{hardness:0,spacing:.16,flow:.3,dynamic:false,width:2.3},
 eraser:{hardness:.8,spacing:.12,flow:1,dynamic:false,width:1.2,erase:true},
});
export function hexToRgb(hex){const v=/^#?([0-9a-f]{6})$/i.exec(hex||'');const n=v?parseInt(v[1],16):0x1d1c1b;return [n>>16&255,n>>8&255,n&255]}

/** Width factor of the Chinese brush: a quick stroke runs thin and dry, a slow one swells. */
export function brushWidth(speed,size,pressure){
 if(pressure>0&&pressure!==.5)return .28+pressure*1.05;
 return Math.max(.3,Math.min(1.18,1.18-speed/(size*.9+14)*.34));
}

// ---------------------------------------------------------------- flood fill (pure)
/**
 * Region of pixels connected to (x,y) whose colour is within `tolerance` of the seed.
 * Colours are compared premultiplied, so every fully transparent pixel counts as the same.
 * Returns {mask:Uint8Array, count, leak} - leak is true when the region reaches the edge of
 * the board, i.e. the outline is not closed and paint would spill everywhere.
 */
export function floodRegion(data,width,height,x,y,tolerance=38){
 x=Math.round(x);y=Math.round(y);const mask=new Uint8Array(width*height);
 if(x<0||y<0||x>=width||y>=height)return {mask,count:0,leak:false};
 const s=(y*width+x)*4,sa=data[s+3]/255,sr=data[s]*sa,sg=data[s+1]*sa,sb=data[s+2]*sa,st=data[s+3],tol=tolerance*tolerance*4;
 const same=i=>{const a=data[i+3]/255,dr=data[i]*a-sr,dg=data[i+1]*a-sg,db=data[i+2]*a-sb,da=data[i+3]-st;return dr*dr+dg*dg+db*db+da*da<=tol};
 const stack=[x,y];let count=0,leak=false;
 while(stack.length){
  const py=stack.pop(),px=stack.pop();let left=px;
  if(mask[py*width+px]||!same((py*width+px)*4))continue;
  while(left>0&&!mask[py*width+left-1]&&same((py*width+left-1)*4))left--;
  let right=px;while(right<width-1&&!mask[py*width+right+1]&&same((py*width+right+1)*4))right++;
  if(left===0||right===width-1||py===0||py===height-1)leak=true;
  let up=false,down=false;
  for(let i=left;i<=right;i++){
   mask[py*width+i]=1;count++;
   if(py>0){const ok=!mask[(py-1)*width+i]&&same(((py-1)*width+i)*4);if(ok&&!up)stack.push(i,py-1);up=ok}
   if(py<height-1){const ok=!mask[(py+1)*width+i]&&same(((py+1)*width+i)*4);if(ok&&!down)stack.push(i,py+1);down=ok}
  }
 }
 return {mask,count,leak};
}
/** Grow a mask by `radius` pixels (square neighbourhood): 2 where newly added, 1 where original. */
export function growMask(mask,width,height,radius=2){
 const out=new Uint8Array(mask);
 for(let pass=0;pass<radius;pass++){
  const src=new Uint8Array(out);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=y*width+x;if(src[i])continue;
   if((x>0&&src[i-1])||(x<width-1&&src[i+1])||(y>0&&src[i-width])||(y<height-1&&src[i+width]))out[i]=2;
  }
 }
 return out;
}
/**
 * Paint a grown region into RGBA data. Inside the region the colour goes over what is there;
 * in the grown rim (the soft edge of the outline) it goes underneath, so lines stay crisp and
 * no pale halo is left between line and fill.
 */
export function paintRegion(data,grown,rgb,opacity=1){
 const [r,g,b]=rgb,a=Math.max(0,Math.min(1,opacity));
 for(let i=0,p=0;i<grown.length;i++,p+=4){
  const m=grown[i];if(!m)continue;const da=data[p+3]/255;
  if(m===1){const oa=a+da*(1-a);if(oa<=0)continue;data[p]=(r*a+data[p]*da*(1-a))/oa;data[p+1]=(g*a+data[p+1]*da*(1-a))/oa;data[p+2]=(b*a+data[p+2]*da*(1-a))/oa;data[p+3]=oa*255}
  else{const oa=da+a*(1-da);if(oa<=0)continue;data[p]=(data[p]*da+r*a*(1-da))/oa;data[p+1]=(data[p+1]*da+g*a*(1-da))/oa;data[p+2]=(data[p+2]*da+b*a*(1-da))/oa;data[p+3]=oa*255}
 }
 return data;
}

// ---------------------------------------------------------------- brush (canvas)
const dabs=new Map();
function dab(color,hardness){
 const key=color+':'+hardness;let c=dabs.get(key);
 if(!c){
  c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d'),g=x.createRadialGradient(48,48,0,48,48,48),[r,gg,b]=hexToRgb(color),rgba=a=>`rgba(${r},${gg},${b},${a})`;
  if(hardness>0){g.addColorStop(0,rgba(1));g.addColorStop(hardness,rgba(1));g.addColorStop(1,rgba(0))}
  else{for(let i=0;i<=8;i++){const t=i/8;g.addColorStop(t,rgba(Math.exp(-t*t*3.2)*(1-t)))}}
  x.fillStyle=g;x.fillRect(0,0,96,96);if(dabs.size>60)dabs.clear();dabs.set(key,c);
 }
 return c;
}

export class Painter{
 /**
  * layer: the drawing itself. sheet: a canvas of the same size shown above it while a stroke is in progress.
  * lines (optional): a record of the user's own strokes only, without fills or ready-made fish, so one-click
  * colouring can find the shapes the user outlined and repaint them as often as asked.
  */
 constructor(layer,sheet,lines=null){
  this.layer=layer;this.sheet=sheet;this.lines=lines;this.ctx=layer.getContext('2d',{willReadFrequently:true});this.sctx=sheet.getContext('2d');
  this.lctx=lines?.getContext('2d',{willReadFrequently:true})||null;this.undoStack=[];this.redoStack=[];this.stroke=null;this.quiet=0;
 }
 get canUndo(){return this.undoStack.length>0}
 get canRedo(){return this.redoStack.length>0}
 state(){const W=this.layer.width,H=this.layer.height;return {layer:this.ctx.getImageData(0,0,W,H),lines:this.lctx?this.lctx.getImageData(0,0,W,H):null}}
 restore(st){this.ctx.putImageData(st.layer,0,0);if(this.lctx&&st.lines)this.lctx.putImageData(st.lines,0,0)}
 snapshot(){if(this.quiet)return;this.undoStack.push(this.state());if(this.undoStack.length>(this.lctx?14:24))this.undoStack.shift();this.redoStack.length=0}
 undo(){const prev=this.undoStack.pop();if(!prev)return false;this.redoStack.push(this.state());this.restore(prev);return true}
 redo(){const next=this.redoStack.pop();if(!next)return false;this.undoStack.push(this.state());this.restore(next);return true}
 /** Several operations that undo as one: one snapshot first, none inside. Call the returned function when done. */
 group(){this.snapshot();this.quiet++;let open=true;return()=>{if(open){open=false;this.quiet--}}}
 clear(){this.snapshot();this.ctx.clearRect(0,0,this.layer.width,this.layer.height);this.lctx?.clearRect(0,0,this.layer.width,this.layer.height)}
 clearLines(){this.lctx?.clearRect(0,0,this.layer.width,this.layer.height)}
 /** Load a picture into the middle of the board (used to rework a fish already in the tank). */
 place(image,mirror=false){
  this.snapshot();const W=this.layer.width,H=this.layer.height,k=Math.min(W*.62/image.width,H*.6/image.height),w=image.width*k,h=image.height*k;
  this.ctx.clearRect(0,0,W,H);this.clearLines();this.ctx.save();this.ctx.imageSmoothingQuality='high';
  if(mirror){this.ctx.translate(W,0);this.ctx.scale(-1,1)}
  this.ctx.drawImage(image,(W-w)/2,(H-h)/2,w,h);this.ctx.restore();
  return {x:(W-w)/2,y:(H-h)/2,w,h};
 }
 /**
  * Paint inside a region only. `mask` is a Uint8Array over the board (non-zero = inside); `draw(ctx)`
  * paints freely on a scratch canvas which is then cut to the mask and laid over the drawing.
  */
 inside(mask,draw,opacity=1,mode='source-atop'){
  const W=this.layer.width,H=this.layer.height,scratch=document.createElement('canvas');scratch.width=W;scratch.height=H;
  const x=scratch.getContext('2d');draw(x);
  const cut=x.getImageData(0,0,W,H),d=cut.data;for(let i=0;i<mask.length;i++)if(!mask[i])d[i*4+3]=0;else if(mask[i]===2)d[i*4+3]*=.5;x.putImageData(cut,0,0);
  this.ctx.save();this.ctx.globalAlpha=opacity;this.ctx.globalCompositeOperation=mode;this.ctx.drawImage(scratch,0,0);this.ctx.restore();
 }
 begin(tool,{color,size,opacity,noLines=false},p){
  const spec=TOOL_SPEC[tool];if(!spec)return;
  this.snapshot();
  this.stroke={tool,spec,color,size,opacity:spec.erase?1:opacity,last:p,width:spec.dynamic?.5:1,travelled:0,left:0,time:p.time||0,noLines};
  this.stamp(p.x,p.y,this.radius(0));
 }
 radius(speed,pressure){
  const s=this.stroke,target=s.spec.dynamic?brushWidth(speed,s.size,pressure):1;
  s.width+=(target-s.width)*.3;
  const taper=s.spec.dynamic?Math.min(1,.38+s.travelled/(s.size*1.1+4)):1;
  return Math.max(.6,s.size*s.spec.width*s.width*taper/2);
 }
 stamp(x,y,r,alpha=1){
  const s=this.stroke,ctx=s.spec.erase?this.ctx:this.sctx;
  if(s.spec.erase&&this.lctx&&!s.noLines){this.lctx.globalCompositeOperation='destination-out';this.lctx.drawImage(dab('#000000',.8),x-r,y-r,r*2,r*2);this.lctx.globalCompositeOperation='source-over'}
  ctx.globalCompositeOperation=s.spec.erase?'destination-out':'source-over';ctx.globalAlpha=s.spec.flow*alpha;
  // the soft rim of a hard brush is a couple of pixels wide whatever its size, as with real bristles
  const hardness=s.spec.hardness>0?Math.round(Math.max(s.spec.hardness,Math.min(.96,1-(1.3+r*.07)/r))*50)/50:0;
  ctx.drawImage(dab(s.spec.erase?'#000000':s.color,hardness),x-r,y-r,r*2,r*2);
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
 }
 move(p){
  const s=this.stroke;if(!s)return;
  const dx=p.x-s.last.x,dy=p.y-s.last.y,dist=Math.hypot(dx,dy);if(dist<.5)return;
  const dt=Math.max(1,(p.time||0)-s.time),speed=dist/dt*16;                 // pixels per frame-ish
  const r=this.radius(speed,p.pressure),step=Math.max(.8,r*2*s.spec.spacing);
  // a fast, nearly dry brush skips a little: 飞白
  const dry=s.spec.dynamic?Math.max(0,Math.min(.5,(speed-s.size*1.6)/(s.size*6+40))):0;
  let d=step-s.left;
  for(;d<=dist;d+=step){const t=d/dist;s.travelled+=step;this.stamp(s.last.x+dx*t,s.last.y+dy*t,r,dry?1-dry*(.5+.5*Math.sin(s.travelled*.9)):1)}
  s.left=dist-(d-step);s.last=p;s.time=p.time||0;
 }
 /** Lift the brush: the stroke sheet is merged into the drawing at the chosen strength. */
 end(){
  const s=this.stroke;if(!s)return;this.stroke=null;
  if(!s.spec.erase){this.ctx.globalAlpha=s.opacity;this.ctx.drawImage(this.sheet,0,0);if(this.lctx&&!s.noLines){this.lctx.globalAlpha=s.opacity;this.lctx.drawImage(this.sheet,0,0);this.lctx.globalAlpha=1}this.ctx.globalAlpha=1;this.sctx.clearRect(0,0,this.sheet.width,this.sheet.height)}
 }
 cancel(){if(!this.stroke)return;const erased=this.stroke.spec.erase;this.stroke=null;this.sctx.clearRect(0,0,this.sheet.width,this.sheet.height);if(erased)this.undo();else this.undoStack.pop()}
 /** Bucket. Returns 'ok', 'leak' (outline not closed) or 'none'. */
 fill(x,y,color,opacity=1){
  const W=this.layer.width,H=this.layer.height,img=this.ctx.getImageData(0,0,W,H),region=floodRegion(img.data,W,H,x,y);
  if(!region.count)return 'none';if(region.leak)return 'leak';
  this.snapshot();paintRegion(img.data,growMask(region.mask,W,H,2),hexToRgb(color),opacity);this.ctx.putImageData(img,0,0);return 'ok';
 }
 /** The region the bucket would fill at (x,y), as a mask grown under its outline, or null. */
 region(x,y){const W=this.layer.width,H=this.layer.height,img=this.ctx.getImageData(0,0,W,H),r=floodRegion(img.data,W,H,x,y);return r.count&&!r.leak?growMask(r.mask,W,H,1):null}
}
