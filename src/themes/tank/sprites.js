// Fish pictures: trimming and saving what was drawn, loading it back, and mixing two
// parents into a fry. Stored pictures always face right; the swimmer mirrors them as needed.
import {readStore,writeStore} from '../../lib/storage.js';
import {SPRITE_KEY} from './catalog.js';

export const SPRITE_MAX=440;                 // longest side of a stored fish, in pixels
const DATA_URL=/^data:image\/(webp|png);base64,[A-Za-z0-9+/]+={0,2}$/;
export const validSprite=v=>typeof v==='string'&&v.length<600_000&&DATA_URL.test(v);

/** Smallest box holding every pixel with alpha above the threshold, or null for an empty picture. */
export function trimBounds(data,width,height,threshold=14){
 let x0=width,y0=height,x1=-1,y1=-1;
 for(let y=0;y<height;y++){const row=y*width*4;for(let x=0;x<width;x++)if(data[row+x*4+3]>threshold){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
 return x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}
export function fitSize(w,h,max=SPRITE_MAX){const k=Math.min(1,max/Math.max(w,h,1));return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))]}
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};

/**
 * Cut the drawing out of the studio board: trimmed, scaled down and turned to face right
 * (mirrored if the fish was drawn facing left). Returns null for an (almost) empty board,
 * otherwise {canvas,w,h,box} where box is the trimmed region of the board.
 */
export function trimSprite(layer,facingLeft=false,max=SPRITE_MAX){
 const ctx=layer.getContext('2d',{willReadFrequently:true}),box=trimBounds(ctx.getImageData(0,0,layer.width,layer.height).data,layer.width,layer.height);
 if(!box||box.w<24||box.h<12)return null;
 const [w,h]=fitSize(box.w,box.h,max),out=make(w,h),o=out.getContext('2d');
 o.imageSmoothingQuality='high';
 if(facingLeft){o.translate(w,0);o.scale(-1,1)}
 o.drawImage(layer,box.x,box.y,box.w,box.h,0,0,w,h);
 return {canvas:out,w,h,box};
}
/** The same, plus the encoded picture that is kept on this computer. */
export function exportSprite(layer,facingLeft=false){
 const sprite=trimSprite(layer,facingLeft);if(!sprite)return null;
 let dataUrl=sprite.canvas.toDataURL('image/webp',.9);if(!dataUrl.startsWith('data:image/webp'))dataUrl=sprite.canvas.toDataURL('image/png');
 return {...sprite,dataUrl};
}
/** Where a point of the drawing (layer pixels) ends up in the stored sprite, as 0..1 fractions. */
export function toSpritePoint(px,py,box,facingLeft){const u=(px-box.x)/box.w,v=(py-box.y)/box.h;return {x:Math.max(0,Math.min(1,facingLeft?1-u:u)),y:Math.max(0,Math.min(1,v))}}

export function loadImage(url){return new Promise((resolve,reject)=>{const img=new Image();img.decoding='async';img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('image'));img.src=url})}
export function toCanvas(img){const c=make(img.naturalWidth||img.width,img.naturalHeight||img.height);c.getContext('2d').drawImage(img,0,0);return c}

/** A fry takes its head from one parent and its tail from the other, with a seam that melts across the middle. */
export function composeFry(a,b,hue=0){
 const w=Math.round((a.width+b.width)/2),h=Math.round((a.height+b.height)/2),[fw,fh]=fitSize(w,h,300);
 const out=make(fw,fh),o=out.getContext('2d'),tail=make(fw,fh),t=tail.getContext('2d');
 o.imageSmoothingQuality=t.imageSmoothingQuality='high';
 t.drawImage(b,0,0,fw,fh);
 const g=t.createLinearGradient(fw*.34,0,fw*.62,0);g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');
 t.globalCompositeOperation='destination-in';t.fillStyle=g;t.fillRect(0,0,fw,fh);
 const head=make(fw,fh),hc=head.getContext('2d');hc.imageSmoothingQuality='high';hc.drawImage(a,0,0,fw,fh);
 const g2=hc.createLinearGradient(fw*.34,0,fw*.62,0);g2.addColorStop(0,'rgba(0,0,0,0)');g2.addColorStop(1,'#000');
 hc.globalCompositeOperation='destination-in';hc.fillStyle=g2;hc.fillRect(0,0,fw,fh);
 if(hue&&'filter' in o)o.filter=`hue-rotate(${Math.round(hue)}deg)`;
 o.drawImage(tail,0,0);o.drawImage(head,0,0);o.filter='none';
 return out;
}

export class SpriteStore{
 constructor(base=''){this.base=base;this.map=new Map();this.thumbs=new Map();this.pending=new Map()}
 get(id){return this.map.get(id)||null}
 set(id,canvas){this.map.set(id,{canvas,w:canvas.width,h:canvas.height});this.thumbs.delete(id)}
 /** Loads a record's picture (from this computer's storage, or a starter that ships with the app). */
 load(rec){
  if(this.map.has(rec.id))return Promise.resolve(this.map.get(rec.id));
  if(this.pending.has(rec.id))return this.pending.get(rec.id);
  const stored=rec.src==='store'?readStore(SPRITE_KEY+rec.id,null):null;
  const url=validSprite(stored)?stored:rec.src?.startsWith('asset:')?this.base+rec.src.slice(6):null;
  if(!url)return Promise.resolve(null);
  const job=loadImage(url).then(img=>{this.set(rec.id,toCanvas(img));return this.map.get(rec.id)}).catch(()=>null).finally(()=>this.pending.delete(rec.id));
  this.pending.set(rec.id,job);return job;
 }
 save(id,canvas,dataUrl){
  let url=dataUrl;if(!url){url=canvas.toDataURL('image/webp',.9);if(!url.startsWith('data:image/webp'))url=canvas.toDataURL('image/png')}
  if(!validSprite(url)||!writeStore(SPRITE_KEY+id,url))return false;
  this.set(id,canvas);return true;
 }
 remove(id){this.map.delete(id);this.thumbs.delete(id);try{localStorage.removeItem(SPRITE_KEY+id)}catch{}}
 /** Small picture for lists. */
 thumb(id){
  if(this.thumbs.has(id))return this.thumbs.get(id);const s=this.map.get(id);if(!s)return null;
  const [w,h]=fitSize(s.w,s.h,150),c=make(w,h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(s.canvas,0,0,w,h);
  let url=null;try{url=c.toDataURL('image/webp',.85)}catch{}
  this.thumbs.set(id,url);return url;
 }
}
