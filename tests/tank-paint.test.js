import test from 'node:test';
import assert from 'node:assert/strict';
import {floodRegion,growMask,paintRegion,brushWidth,hexToRgb,TOOL_SPEC,BOARD_W,BOARD_H} from '../src/themes/tank/paint.js';
import {trimBounds,fitSize,validSprite,toSpritePoint,SPRITE_MAX} from '../src/themes/tank/sprites.js';
import {TEMPLATES,templateById} from '../src/themes/tank/templates.js';
import {bladeLine,ribbonOutline,swayOffset,seeded,blend,PLANT_KINDS} from '../src/themes/tank/plants.js';
import {PLANTS,TOOLS} from '../src/themes/tank/catalog.js';

/** A blank board with a ring of ink drawn on it. */
function board(w=60,h=40){const data=new Uint8ClampedArray(w*h*4);return {data,w,h,set(x,y,r,g,b,a=255){const i=(y*w+x)*4;data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=a},get(x,y){const i=(y*w+x)*4;return [...data.slice(i,i+4)]}}}
function ring(b,x0,y0,x1,y1,gap=false){for(let x=x0;x<=x1;x++){b.set(x,y0,20,20,20);b.set(x,y1,20,20,20)}for(let y=y0;y<=y1;y++){b.set(x0,y,20,20,20);if(!(gap&&y===Math.round((y0+y1)/2)))b.set(x1,y,20,20,20)}}

test('the bucket fills a closed shape and stops at its outline',()=>{
  const b=board();ring(b,10,8,40,30);
  const r=floodRegion(b.data,b.w,b.h,25,19);
  assert.equal(r.leak,false);assert.equal(r.count,29*21);
  assert.equal(r.mask[19*b.w+25],1);assert.equal(r.mask[8*b.w+25],0,'not the line');assert.equal(r.mask[2*b.w+2],0,'not outside');
  paintRegion(b.data,growMask(r.mask,b.w,b.h,2),[200,40,30],1);
  assert.deepEqual(b.get(25,19),[200,40,30,255]);assert.deepEqual(b.get(25,8),[20,20,20,255],'the outline keeps its ink');assert.equal(b.get(25,5)[3],0,'nothing spills beyond it');
});

test('an open outline is reported instead of flooding the whole board',()=>{
  const b=board();ring(b,10,8,40,30,true);
  const r=floodRegion(b.data,b.w,b.h,25,19);assert.equal(r.leak,true);
  assert.equal(floodRegion(b.data,b.w,b.h,2,2).leak,true,'so is a click on the empty paper');
  assert.deepEqual(floodRegion(b.data,b.w,b.h,-4,2),{mask:new Uint8Array(b.w*b.h),count:0,leak:false});
});

test('soft line edges: the fill slips under them rather than leaving a pale halo',()=>{
  const b=board();ring(b,10,8,40,30);
  for(let y=9;y<30;y++)b.set(11,y,20,20,20,110);                 // an anti-aliased inner edge
  const r=floodRegion(b.data,b.w,b.h,25,19);assert.equal(r.mask[19*b.w+11],0,'the soft edge counts as line');
  const grown=growMask(r.mask,b.w,b.h,2);assert.equal(grown[19*b.w+11],2);assert.equal(grown[19*b.w+25],1);
  paintRegion(b.data,grown,[255,255,255],1);
  const [red,,,alpha]=b.get(11,19);assert.equal(alpha,255,'no gap left');assert.ok(red>100&&red<200,'ink over white, not white over ink');
  // refilling a coloured area with a half-strength colour blends over it
  const again=floodRegion(b.data,b.w,b.h,25,19);assert.equal(again.count,28*21);
  paintRegion(b.data,growMask(again.mask,b.w,b.h,0),[0,0,0],.5);assert.ok(Math.abs(b.get(25,19)[0]-128)<=1);
});

test('transparent pixels are all alike to the bucket, whatever colour hides in them',()=>{
  const b=board();ring(b,10,8,40,30);b.set(20,15,255,0,0,0);b.set(21,15,0,255,0,0);
  assert.equal(floodRegion(b.data,b.w,b.h,25,19).count,29*21);
});

test('the brush runs thin when quick and swells when slow; a pen follows its pressure',()=>{
  assert.ok(brushWidth(0,14,0)>1.1);assert.ok(brushWidth(60,14,0)<brushWidth(15,14,0));assert.equal(brushWidth(1e6,14,0),.3);
  assert.ok(brushWidth(60,40,0)>brushWidth(60,8,0),'a big brush holds more ink');
  assert.ok(brushWidth(50,14,.9)>brushWidth(50,14,.2));
  assert.deepEqual(hexToRgb('#d2402c'),[210,64,44]);assert.deepEqual(hexToRgb('nope'),[29,28,27]);
  for(const t of TOOLS)assert.ok(t.id==='fill'||TOOL_SPEC[t.id],t.id);assert.ok(TOOL_SPEC.eraser.erase);assert.ok(TOOL_SPEC.wash.flow<=.35&&TOOL_SPEC.wash.hardness===0,'a wash builds up in passes');
  assert.equal(BOARD_W/BOARD_H,1.5);
});

test('a drawing is trimmed to its ink and scaled to a sensible size',()=>{
  const b=board(80,50);for(let y=10;y<=30;y++)for(let x=20;x<=65;x++)b.set(x,y,9,9,9);b.set(70,40,9,9,9,8);
  assert.deepEqual(trimBounds(b.data,80,50),{x:20,y:10,w:46,h:21});assert.equal(trimBounds(new Uint8ClampedArray(80*50*4),80,50),null);
  assert.deepEqual(fitSize(880,440),[SPRITE_MAX,SPRITE_MAX/2]);assert.deepEqual(fitSize(100,50),[100,50]);assert.deepEqual(fitSize(0,0),[1,1]);
  assert.deepEqual(toSpritePoint(30,20,{x:20,y:10,w:40,h:20},false),{x:.25,y:.5});assert.deepEqual(toSpritePoint(30,20,{x:20,y:10,w:40,h:20},true),{x:.75,y:.5});
  assert.deepEqual(toSpritePoint(-99,999,{x:20,y:10,w:40,h:20},false),{x:0,y:1});
  assert.ok(validSprite('data:image/webp;base64,AAAA'));assert.ok(validSprite('data:image/png;base64,AAAA=='));
  assert.ok(!validSprite('data:image/svg+xml;base64,AAAA'));assert.ok(!validSprite('javascript:alert(1)'));assert.ok(!validSprite('data:image/png;base64,'+'A'.repeat(600_000)));assert.ok(!validSprite(null));
});

test('tracing templates stay on the board; plants are repeatable and rooted',()=>{
  assert.ok(TEMPLATES.length>=8);assert.equal(TEMPLATES[0].paths.length,0);assert.equal(templateById('nope').id,'free');
  for(const t of TEMPLATES)for(const d of t.paths){const nums=d.match(/-?\d+(\.\d+)?/g).map(Number);for(let i=0;i<nums.length;i+=2){assert.ok(nums[i]>=20&&nums[i]<=BOARD_W-20,`${t.id} x ${nums[i]}`);assert.ok(nums[i+1]>=20&&nums[i+1]<=BOARD_H-20,`${t.id} y ${nums[i+1]}`)}}
  assert.deepEqual(PLANT_KINDS.sort(),Object.keys(PLANTS).sort());
  const a=seeded(7),b=seeded(7),c=seeded(8);assert.equal(a(),b());assert.notEqual(a(),c());
  const line=bladeLine(5,100,.2,.1,10);assert.deepEqual(line[0],[5,-0]);assert.ok(line.at(-1)[1]<-95&&line.at(-1)[0]>5);
  const outline=ribbonOutline(line,u=>4*(1-u));assert.equal(outline.length,22);assert.ok(Math.hypot(outline[0][0]-outline.at(-1)[0],outline[0][1]-outline.at(-1)[1])>7.5,'wide at the root');
  for(const kind of PLANT_KINDS){
    assert.ok(Math.abs(swayOffset(kind,0,3.3,5))<1e-12,`${kind} is held at the root`);
    let most=0;for(let t=0;t<40;t+=.37)most=Math.max(most,Math.abs(swayOffset(kind,PLANTS[kind].surface?.5:1,t,5)));assert.ok(most>0&&most<.4*Math.max(.2,PLANTS[kind].sway)+.05,`${kind} sways gently: ${most}`);
  }
  assert.equal(swayOffset('lotus',1,2,3)<1e-9&&swayOffset('lotus',1,2,3)>-1e-9,true,'a lotus pad stays at the surface');
  assert.equal(blend('#000000','#ffffff',.5),'rgba(128,128,128,1)');assert.equal(blend('#ff0000','#ff0000',.3,.25),'rgba(255,0,0,0.25)');
});
