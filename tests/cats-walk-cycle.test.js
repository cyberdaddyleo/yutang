import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {walkFrameIndex,walkCycleDistance,CatGait,travelYaw,traversePose,getWalkSpec,getActionSpec} from '../src/themes/cats/animation.js';
import {traversalPresentation,traversalProgress,traversalLift,TRAVERSAL_TIMING} from '../src/themes/cats/traversal.js';
import {CAT_WALK_CYCLES} from '../src/themes/cats/walk-manifest.js';
import {CAT_PRESETS as PRESETS} from '../src/themes/cats/catalog.js';

test('every painted breed has a stepping walk for both directions',()=>{
  for(const preset of PRESETS){
    if(!getActionSpec(preset.id))continue;
    const spec=getWalkSpec(preset.id);assert.ok(spec,`${preset.id} walk cycle`);
    assert.equal(spec.frames,16);
    // Every frame is the breed's first authored pose of its direction.
    for(let i=0;i<spec.frames;i++)assert.equal(Math.round(i/spec.keyEvery)%4,0);
    for(const dir of ['toward','away']){
      const view=spec[dir],a=view.anchor;assert.ok(a.x>.3&&a.x<.7&&a.y>.85&&a.y<1,`${preset.id} ${dir} anchor`);
      assert.ok(view.cycle>.2&&view.cycle<.5,`${preset.id} ${dir} stride`);
      assert.ok(Math.abs(Math.hypot(...view.heading)-1)<.01);
    }
    assert.ok(spec.toward.heading[1]>0&&spec.away.heading[1]<0,'toward walks down the screen, away walks up');
    assert.ok(spec.referenceWidth>.5&&spec.referenceWidth<1);
    assert.ok(fs.existsSync(new URL(`../public/${spec.image}`,import.meta.url)),spec.image);
  }
  assert.equal(Object.keys(CAT_WALK_CYCLES).length>=16,true);
});

test('legs follow the ground covered: a full cycle shows each frame once and stops with the body',()=>{
  const walk={referenceWidth:.8,cycle:{toward:.2,away:.24}},preset={scale:.07};
  const cycle=walkCycleDistance(walk,false,preset,{});
  assert.ok(Math.abs(cycle-.2/.8*.07)<1e-12,'one cycle covers a quarter of the body width');
  assert.ok(walkCycleDistance(walk,true,preset,{})>cycle);
  assert.ok(Math.abs(walkCycleDistance(walk,false,preset,{size:1.3})/cycle-1.3)<1e-9,'a larger cat takes longer strides');
  const gait=new CatGait();
  assert.equal(walkFrameIndex(gait.advance('a',5,cycle),16),0,'the first sight of a cat never spins its legs');
  const frames=[];for(let i=0;i<16;i++)frames.push(walkFrameIndex(gait.advance('a',5+(i+.5)/16*cycle,cycle),16));
  assert.deepEqual(frames,[...Array(16).keys()]);
  const still=gait.phase('a');for(let i=0;i<5;i++)assert.equal(gait.advance('a',5+15.5/16*cycle,cycle),still,'standing still holds the pose');
  assert.equal(gait.advance('a',9,cycle),still,'a re-homed cat does not replay the distance');
  assert.equal(gait.advance('a',2,cycle),still,'distance never runs backwards');
  assert.equal(walkFrameIndex(-.01,16),15);
  gait.retain(new Set());assert.equal(gait.phase('a'),0);
});

test('legs keep stepping across a step, in proportion to the crossing',()=>{
  const gait=new CatGait();gait.advance('a',1,.02);
  gait.advance('a',1,.02,0,1.5);
  const half=gait.advance('a',1,.02,.5,1.5);assert.ok(Math.abs(half-.75)<1e-9);
  const done=gait.advance('a',1,.02,1,1.5);assert.ok(Math.abs(done-.5)<1e-9,'one and a half cycles over the whole step');
  assert.ok(Math.abs(gait.advance('a',1,.02)-.5)<1e-9,'and nothing more once it is over');
});

test('the painted body eases toward the real direction of travel, within a small limit',()=>{
  const toward=[-.783,.622],along=Math.atan2(.622,-.783);
  assert.ok(Math.abs(travelYaw(along,1,toward))<1e-9,'no turn along the painted heading');
  assert.ok(travelYaw(Math.PI,1,toward)>0,'walking level to the left lifts the head');
  assert.ok(travelYaw(Math.PI/2,1,toward)<0,'walking straight down drops it');
  assert.ok(Math.abs(travelYaw(0,-1,toward)-travelYaw(Math.PI,1,toward))<1e-9,'mirrored cats turn the same way in their own frame');
  for(let a=-Math.PI;a<=Math.PI;a+=.1)for(const flip of [1,-1])assert.ok(Math.abs(travelYaw(a,flip,toward))<=.22+1e-9);
  assert.equal(travelYaw(1,1,null),0);assert.equal(travelYaw(NaN,1,toward),0);
});

test('a step is walked front paws first; only the cat tree is a gathered leap',()=>{
  assert.equal(traversePose(null,.5),null);assert.equal(traversePose({style:'stride'},.5),null);
  const step=d=>({kind:'surface',style:'jump',direction:d,arc:.016});
  const up=traversePose(step('up'),.5,{bodyLength:68,worldScale:1600}),down=traversePose(step('down'),.5,{bodyLength:68,worldScale:1600});
  assert.ok(up.rot>.2&&up.rot<=.42,'head and shoulders are on the upper level first');
  assert.ok(down.rot<-.2,'front paws reach down first');
  assert.equal(up.leap,false);assert.equal(up.sx,1);assert.ok(up.sy>.97,'no squash and stretch on a step');
  for(const p of [0,1]){const v=traversePose(step('up'),p,{bodyLength:68});assert.ok(Math.abs(v.rot)<1e-9,'level before and after');}
  const hop=traversePose({kind:'surface',style:'hop',direction:'up',arc:.008},.5,{bodyLength:68,worldScale:1600});
  assert.ok(hop.rot>0&&hop.rot<up.rot,'a low ledge tips the body less than a real step');
  const rim=p=>traversePose({kind:'surface',style:'jump',feature:'bed',direction:'up',arc:.014},p,{bodyLength:68,worldScale:1600}).rot;
  assert.ok(rim(.25)>0&&rim(.75)<0,'over the basket rim: up and over');
  const tree=(phase,progress,direction='up')=>traversePose({kind:'climb',style:'climb',phase,progress,direction},.5);
  assert.ok(tree('crouch',1).sy<1&&tree('crouch',1).sx>1,'gathers before the leap');
  assert.ok(tree('jump',.1).rot>0&&tree('jump',.5).sy>1,'launches head first and stretches');
  assert.ok(tree('jump',.1,'down').rot<0,'drops head first');
  assert.ok(tree('land',.4).sy<1,'absorbs the landing');
  assert.equal(tree('jump',.5).leap,true);
});

test('a surface step is one continuous movement over its simulated time',()=>{
  const from={x:.55,y:.30},to={x:.56,y:.24},timing=TRAVERSAL_TIMING.jump,total=timing.crouch+timing.jump+timing.land;
  const at=(phase,elapsed)=>({x:phase==='crouch'?from.x:to.x,y:phase==='crouch'?from.y:to.y,traverse:{kind:'surface',style:'jump',direction:'up',from,to,arc:.016,phase,elapsed}});
  assert.equal(traversalProgress(at('crouch',0).traverse),0);
  assert.ok(Math.abs(traversalProgress(at('jump',timing.jump/2).traverse)-(timing.crouch+timing.jump/2)/total)<1e-9);
  assert.equal(traversalProgress(at('land',timing.land).traverse),1);
  const start=traversalPresentation(at('crouch',0)),end=traversalPresentation(at('land',timing.land));
  assert.ok(Math.abs(start.point.x-from.x)<1e-12&&Math.abs(end.point.y-to.y)<1e-12,'begins and ends exactly where the simulation is');
  // No pause: already moving during the simulated gather, still moving while it settles.
  const gather=traversalPresentation(at('crouch',timing.crouch)),settle=traversalPresentation(at('land',0));
  assert.ok(gather.point.y<from.y&&gather.point.y>to.y);assert.ok(settle.point.y>to.y);
  let last=from.y;for(let i=0;i<=40;i++){const t=i/40*total,phase=t<timing.crouch?'crouch':t<timing.crouch+timing.jump?'jump':'land';
    const elapsed=phase==='crouch'?t:phase==='jump'?t-timing.crouch:t-timing.crouch-timing.jump,p=traversalPresentation(at(phase,elapsed));
    assert.ok(p.point.y<=last+1e-12,'never moves backwards');last=p.point.y;assert.equal(p.opacity,1);
    assert.ok(traversalLift(at(phase,elapsed),1600)<=.016*.45*1600+1e-9,'the body stays low');}
  assert.equal(traversalLift(at('crouch',0),1600),0);assert.equal(traversalLift(at('land',timing.land),1600)<1e-9,true);
  const bed={...at('jump',.2),traverse:{...at('jump',.2).traverse,feature:'bed',duration:.44}};
  assert.ok(traversalLift(bed,1600)>traversalLift(at('jump',.2),1600),'the basket rim still gets its full rise');
});
