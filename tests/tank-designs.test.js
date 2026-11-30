import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {samplePath,smoothLine,composeDesign,randomDesign,seededRandom,DESIGNS,SHAPES,SHAPE_IDS,PALETTES,enclosedRegions,suggestEye,maskBox} from '../src/themes/tank/designs.js';
import {EYES} from '../src/themes/tank/catalog.js';
import {BOARD_W,BOARD_H} from '../src/themes/tank/paint.js';
import {layout,findSpot,itemBox} from '../src/themes/tank/geometry.js';
import {presetItems} from '../src/themes/tank/presets.js';

const near=(a,b,e=1e-6)=>Math.abs(a-b)<=e;
test('paths are sampled evenly and end where they end',()=>{
  const line=samplePath('M0 0 L100 0',4);assert.deepEqual(line[0],[0,0]);assert.deepEqual(line.at(-1),[100,0]);assert.equal(line.length,26);
  const box=samplePath('M10 10 L20 10 L20 20 Z',5);assert.deepEqual(box.at(-1),[10,10]);
  const curve=samplePath('M0 0 C0 100 100 100 100 0');assert.ok(near(curve.at(-1)[0],100)&&near(curve.at(-1)[1],0));assert.ok(curve.some(p=>p[1]>70));
  const rel=samplePath('m10 10 l10 0 l0 10');assert.deepEqual(rel.at(-1),[20,20]);
  const smooth=smoothLine([[0,0],[50,40],[100,0]]);assert.deepEqual(smooth[0],[0,0]);assert.deepEqual(smooth.at(-1),[100,0]);assert.ok(smooth.length>20);
});

test('every body and every palette makes a complete fish that stays on the board',()=>{
  const kinds=new Set(['trace','line','fill','region','inside']),eyes=new Set(EYES.map(e=>e.id));
  for(const shape of SHAPE_IDS)for(const p of PALETTES){
    const d=composeDesign({shape,palette:p.id,seed:3});
    assert.ok(d.steps.length>4);for(const s of d.steps)assert.ok(kinds.has(s[0]),s[0]);
    assert.ok(d.steps.some(s=>s[0]==='inside'&&s[2].kind==='shade'));
    assert.ok(eyes.has(d.eye.style));assert.ok(d.eye.x>0&&d.eye.x<BOARD_W&&d.eye.y>0&&d.eye.y<BOARD_H);
    if(!['fish','goldfish','koi','betta'].includes(shape))assert.notEqual(d.pattern,'cap');
    for(const [name,x,y] of SHAPES[shape].regions)assert.ok(x>0&&x<BOARD_W&&y>0&&y<BOARD_H,name);
  }
});

test('random fish are repeatable from a seed and keep the body when asked to',()=>{
  const a=randomDesign(seededRandom(9)),b=randomDesign(seededRandom(9));assert.deepEqual(a.steps,b.steps);
  const seen=new Set();const rng=seededRandom(2);for(let i=0;i<60;i++)seen.add(randomDesign(rng).shape);assert.ok(seen.size>=5);
  for(let i=0;i<10;i++)assert.equal(randomDesign(rng,{shape:'betta'}).shape,'betta');
});

test('ready-made fish: unique, named, each with its gallery picture',()=>{
  assert.ok(DESIGNS.length>=10);assert.equal(new Set(DESIGNS.map(d=>d.id)).size,DESIGNS.length);
  for(const d of DESIGNS){assert.ok(d.name&&[...d.name].length<=8);assert.ok(d.steps.length);assert.ok(existsSync(new URL(`../public/assets/tank/designs/${d.id}.webp`,import.meta.url)),d.id)}
});

function drawRing(W,H,cx,cy,rx,ry,width,gapFrom=null,gapTo=null){
  const data=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const d=Math.hypot((x-cx)/rx,(y-cy)/ry),a=Math.atan2(y-cy,x-cx);if(Math.abs(d-1)*Math.min(rx,ry)<width/2&&!(gapFrom!==null&&a>gapFrom&&a<gapTo))data[(y*W+x)*4+3]=255}
  return data;
}
test('one-click colour finds the shapes the user closed, bridging a small gap',()=>{
  const W=200,H=140;
  const closed=enclosedRegions(drawRing(W,H,100,70,60,40,5),W,H);assert.equal(closed.regions.length,1);assert.ok(closed.regions[0].count>5000);
  const gap=enclosedRegions(drawRing(W,H,100,70,60,40,5,-.05,.05),W,H);assert.equal(gap.regions.length,1,'a gap of a few pixels is bridged');
  const open=enclosedRegions(drawRing(W,H,100,70,60,40,5,-.6,.6),W,H);assert.equal(open.regions.length,0,'a wide opening is not a shape');
  const empty=enclosedRegions(new Uint8ClampedArray(W*H*4),W,H);assert.equal(empty.regions.length,0);
  // the eye goes near the head end, inside the body
  const r=closed.regions[0],mask=new Uint8Array(W*H);for(let i=0;i<mask.length;i++)if(closed.labels[i]===r.id)mask[i]=1;
  const left=suggestEye(mask,{...r},W,true),right=suggestEye(mask,{...r},W,false);
  assert.ok(mask[left.y*W+left.x]&&mask[right.y*W+right.x]);assert.ok(left.x<100&&right.x>100);
  const box=maskBox(mask,W);assert.ok(box.x0>=40&&box.x1<=160&&box.count>=r.count,'the band taken by bridging is given back');
});

test('one-click scenery lands on open sand, on screen and clear of the interface',()=>{
  const L=layout(1440,900),items=presetItems('xishan'),shelf={x:260,y:715,w:920,h:160};
  for(const kind of ['seiryu-small','pavilion','jar','pebbles','ribbon','moss','sweetflag']){
    const spot=findSpot(L,items,kind,{avoid:[shelf],rng:seededRandom(4)}),b=itemBox(L,spot);
    const off=Math.max(0,-b.x)+Math.max(0,b.x+b.w-L.width);assert.ok(off<=b.w*.06,kind+' on screen (its picture has a transparent margin)');
    const overlap=Math.max(0,Math.min(b.x+b.w,shelf.x+shelf.w)-Math.max(b.x,shelf.x))*Math.max(0,Math.min(b.y+b.h,shelf.y+shelf.h)-Math.max(b.y,shelf.y));
    assert.ok(overlap/(b.w*b.h)<.35,kind+' mostly clear of the shelf');
  }
  const lotus=findSpot(L,items,'lotus',{rng:seededRandom(1)});assert.equal(lotus.d,.5);
  assert.equal(findSpot(L,items,'no-such-thing'),null);
});
