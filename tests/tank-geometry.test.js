import test from 'node:test';
import assert from 'node:assert/strict';
import {layout,floorHeight,groundToScreen,screenToGround,floorLine,itemBox,itemFoot,itemHit,hitItem,drawOrder,fitItem,depthToFloor,floorToDepth,VIEW_UNITS,SURFACE_Y,FLOOR_HALF,COS} from '../src/themes/tank/geometry.js';
import {TANK_ART,TANK_FLOOR} from '../src/themes/tank/art-manifest.js';

const near=(a,b,eps=1e-6)=>Math.abs(a-b)<=eps;

test('the stage keeps one scale on every screen and the sand always spans it',()=>{
  for(const [w,h] of [[1920,1080],[1440,900],[2560,1080],[3840,1600],[800,1200],[5120,2880]]){
    const L=layout(w,h);
    assert.ok(near(L.u,h/VIEW_UNITS));assert.ok(L.stripW>=w-1e-6,`${w}x${h} sand covers the width`);
    assert.ok(L.stretch>=1&&L.stretch<1.8,`${w}x${h} stretch ${L.stretch}`);
    assert.ok(near(L.stripTop+L.stripH,h));assert.ok(L.frontY>L.originY&&L.originY>L.stripTop);
    assert.ok(near(L.halfW*2*L.u,w));
  }
});

test('the bed banks up toward the back and every floor point maps to the screen and back',()=>{
  const L=layout(1920,1080);
  let front=0,back=0;for(let x=-8;x<=8;x+=.5){front+=floorHeight(x,-FLOOR_HALF);back+=floorHeight(x,FLOOR_HALF);assert.ok(floorHeight(x,0)>-.3&&floorHeight(x,0)<1.2)}
  assert.ok(back>front+33*.3,'higher at the back');
  for(const gx of [-7.5,-3,0,2.2,7.9])for(const gy of [-2.9,-1.4,0,1.7,2.95]){
    const s=groundToScreen(L,gx,gy),g=screenToGround(L,s.x,s.y);
    assert.ok(near(g.gx,gx,1e-6)&&near(g.gy,gy,2e-3)&&g.lift===0,`${gx},${gy} -> ${g.gx},${g.gy}`);
  }
  // farther back is higher on the screen; the floor line a fish may not cross follows it
  for(const gx of [-6,0,6]){let last=Infinity;for(let d=0;d<=1;d+=.1){const y=floorLine(L,gx,d);assert.ok(y<last);last=y}}
  assert.ok(Math.abs(floorLine(L,0,0)*L.u-L.frontY)<L.u*.3,'the glass edge of the bed is where the strip shows it');assert.ok(Math.abs(floorLine(L,0,1)*L.u-L.stripTop)<L.u*.5,'and its back edge is at the top of the strip');
  assert.equal(floorToDepth(depthToFloor(.3)),.3);assert.equal(depthToFloor(2),FLOOR_HALF);
});

test('pointing above the sand lifts a piece; pointing below the glass edge stops at the glass',()=>{
  const L=layout(1920,1080),back=groundToScreen(L,1,FLOOR_HALF);
  const up=screenToGround(L,back.x,back.y-120);
  assert.equal(up.gy,FLOOR_HALF);assert.ok(near(up.lift,120/(L.u*COS),1e-6));
  const again=groundToScreen(L,up.gx,up.gy,up.lift);assert.ok(near(again.y,back.y-120,1e-6));
  const low=screenToGround(L,960,1079);assert.equal(low.gy,-FLOOR_HALF);assert.equal(low.lift,0);
});

test('pieces stand on their foot: box, flip, plants and the lotus that reaches the surface',()=>{
  const L=layout(1920,1080),kind=Object.keys(TANK_ART)[0],art=TANK_ART[kind];
  const item={id:'a',kind,x:.5,d:.5,lift:0,scale:1,flip:false,seed:1},box=itemBox(L,item),foot=itemFoot(L,item);
  assert.ok(near(box.w,art.w*L.u/art.ppu)&&near(box.h,art.h*L.u/art.ppu));
  assert.ok(near(box.x+art.foot[0]*box.k,foot.x)&&near(box.y+art.foot[1]*box.k,foot.y));
  const flipped=itemBox(L,{...item,flip:true});assert.ok(near(flipped.x+flipped.w-art.foot[0]*flipped.k,foot.x));
  const doubled=itemBox(L,{...item,scale:2});assert.ok(near(doubled.w,box.w*2));
  const lifted=itemFoot(L,{...item,lift:1});assert.ok(near(foot.y-lifted.y,L.u*COS));
  const plant=itemBox(L,{id:'p',kind:'sweetflag',x:.3,d:.2,lift:0,scale:1,seed:3});assert.ok(near(plant.y+plant.h,plant.foot.y)&&plant.h>L.u);
  const lotus=itemBox(L,{id:'l',kind:'lotus',x:.3,d:.6,lift:0,scale:1,seed:3});assert.ok(lotus.y<=SURFACE_Y*L.u&&near(lotus.y+lotus.h,lotus.foot.y));
});

test('picking follows what is drawn, front-most first; ordering is back to front',()=>{
  const L=layout(1920,1080),kind=Object.keys(TANK_ART)[0];
  const a={id:'back',kind,x:.5,d:.8,lift:0,scale:1,flip:false},b={id:'front',kind,x:.5,d:.2,lift:0,scale:1,flip:false};
  assert.deepEqual(drawOrder([b,a]).map(i=>i.id),['back','front']);
  assert.deepEqual(drawOrder([{...a,id:'x'},{...a,id:'y'}]).map(i=>i.id),['x','y'],'equal depth keeps saved order');
  const box=itemBox(L,b);let solid=null,empty=null;
  for(let v=.05;v<1;v+=.05)for(let u=.05;u<1;u+=.05){const hit=itemHit(L,b,box.x+u*box.w,box.y+v*box.h);if(hit&&!solid)solid=[u,v];if(!hit&&!empty)empty=[u,v]}
  assert.ok(solid,'some of the box is stone');assert.ok(empty,'and some of it is clear water');
  assert.equal(itemHit(L,b,box.x-5,box.y),false);
  const [u,v]=solid;assert.equal(itemHit(L,{...b,flip:true},itemBox(L,{...b,flip:true}).x+(1-u)*box.w,box.y+v*box.h),true,'a flipped piece flips its outline');
  const overlap=itemBox(L,a);let both=null;
  for(let yy=box.y;yy<box.y+box.h&&!both;yy+=6)for(let xx=box.x;xx<box.x+box.w;xx+=6)if(itemHit(L,a,xx,yy)&&itemHit(L,b,xx,yy)){both=[xx,yy];break}
  if(both)assert.equal(hitItem(L,[a,b],both[0],both[1]).id,'front');
  assert.equal(hitItem(L,[a,b],5,5),null);assert.ok(overlap.w>0);
});

test('a dragged piece cannot leave the stage or grow past its limits',()=>{
  const f=fitItem({kind:'pavilion',x:3,d:-2,lift:99,scale:50,flip:1});
  assert.deepEqual([f.x,f.d,f.lift,f.flip],[.99,0,5.5,true]);assert.ok(f.scale<=1.3);
  const g=fitItem({kind:'moss',x:NaN,d:NaN,lift:NaN,scale:NaN});assert.deepEqual([g.x,g.d,g.lift,g.scale,g.flip],[.5,.5,0,1,false]);
});

test('the generated manifest is complete enough to draw from',()=>{
  assert.ok(TANK_FLOOR.w>=2048&&TANK_FLOOR.front>.6&&TANK_FLOOR.front<.95&&TANK_FLOOR.origin>.3&&TANK_FLOOR.origin<TANK_FLOOR.front);
  assert.equal(TANK_FLOOR.heights.z.length,TANK_FLOOR.heights.nx*TANK_FLOOR.heights.ny);
  for(const [name,a] of Object.entries(TANK_ART)){
    assert.ok(a.w>40&&a.h>20&&a.ppu>50,name);assert.ok(a.foot[0]>0&&a.foot[0]<a.w&&a.foot[1]>a.h*.5&&a.foot[1]<=a.h+2,`${name} stands near its bottom edge`);
    assert.equal(a.mask.rows.length,a.mask.h);assert.ok(a.mask.rows.every(r=>r.length===a.mask.w));assert.ok(a.mask.rows.join('').includes('1'));
    if(a.shadow)assert.ok(a.shadow.w>4&&a.shadow.scale>=1);
  }
});
