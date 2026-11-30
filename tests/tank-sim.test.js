import test from 'node:test';
import assert from 'node:assert/strict';
import {TankSim,fishLength,isAdult,isKin,bondKey,FRIEND_AT,MATE_AT,COURT_SECONDS,HUNGER_SECONDS,FRY_COOLDOWN_MS} from '../src/themes/tank/sim.js';
import {makeChain,bodyChain,chainPoint,stripCount} from '../src/themes/tank/swim.js';
import {randomName,fryName,cleanName} from '../src/themes/tank/names.js';
import {NAMES,MAX_FISH} from '../src/themes/tank/catalog.js';

function rng(seed=1){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const world=(extra={})=>({halfW:8,top:.5,floor:()=>8.2,night:false,now:1e12,...extra});
const rec=(id,extra={})=>({id,name:id,temper:'lively',size:1,growth:1,satiety:.7,d:.5,parents:null,...extra});

test('fish stay inside the water and above the sand, whatever they are doing',()=>{
  const sim=new TankSim({rng:rng(3)}),w=world({floor:(x,d)=>7.4+d*.6+Math.sin(x)*.1});
  for(let i=0;i<12;i++)sim.add(rec('f'+i,{temper:['lively','calm','shy'][i%3],d:.1+i*.07,size:.6+i*.07}),w);
  for(let step=0;step<60*90;step++){
    if(step%600===0)sim.feed((step/600%5-2)*3,1+step/2000,.5,5,w);
    sim.update(1/60,w);
    for(const f of sim.fish){
      const len=fishLength(f.rec);
      assert.ok(f.x>=-w.halfW+len*.5&&f.x<=w.halfW-len*.5,`${f.id} x ${f.x}`);
      assert.ok(f.y>=w.top&&f.y<=w.floor(f.x,f.rec.d)-len*.2,`${f.id} y ${f.y}`);
      assert.ok(Number.isFinite(f.yaw)&&Number.isFinite(f.phase)&&Math.abs(f.pitch)<=.5001);
    }
  }
  assert.ok(sim.fish.some(f=>Math.abs(f.yawGoal)>3),'they did turn around');
});

test('a long thin drawing is given more length than a round one, within limits',()=>{
  const base=fishLength(rec('a'));
  assert.equal(fishLength(rec('b',{w:0,h:0})),base);
  assert.ok(fishLength(rec('koi',{w:440,h:140}))>base*1.2);
  assert.ok(fishLength(rec('ball',{w:300,h:300}))<base*.9);
  assert.ok(fishLength(rec('eel',{w:440,h:20}))<=base*1.24+1e-9&&fishLength(rec('coin',{w:20,h:440}))>=base*.88-1e-9);
});

test('a turn always ends facing the way the fish is going',()=>{
  const sim=new TankSim({rng:rng(8)}),w=world();const f=sim.add(rec('a'),w,{x:0,y:3});
  for(let i=0;i<60*120;i++){
    sim.update(1/60,w);
    const goal=((f.yawGoal%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
    assert.ok(f.dir>0?(goal<1e-6||Math.abs(goal-2*Math.PI)<1e-6):Math.abs(goal-Math.PI)<1e-6);
  }
});

test('food is noticed, eaten, and makes a young fish grow; a full fish leaves it alone',()=>{
  const sim=new TankSim({rng:rng(5)}),w=world();
  const young=sim.add(rec('young',{growth:.2,satiety:.2}),w,{x:-2,y:3}),full=sim.add(rec('full',{satiety:1}),w,{x:2,y:3});
  sim.feed(0,2.5,.5,6,w);assert.equal(sim.pellets.length,6);
  for(let i=0;i<60*20;i++)sim.update(1/60,w);
  assert.ok(young.rec.fed>=4,`young ate ${young.rec.fed}`);assert.ok(young.rec.growth>.2&&young.rec.satiety>.5);
  assert.equal(full.rec.fed||0,0);
  assert.ok(sim.events.some(e=>e.type==='ate'&&e.id==='young'));
  // uneaten food settles on the sand and is cleared away
  sim.feed(6,2,.5,3,w);for(let i=0;i<60*8;i++)sim.update(1/60,{...w,floor:()=>3});
  young.rec.satiety=full.rec.satiety=1;for(let i=0;i<60*40;i++)sim.update(1/60,w);
  assert.equal(sim.pellets.length,0);
});

test('hunger comes slowly and never below empty',()=>{
  const sim=new TankSim({rng:rng(2)}),w=world();const f=sim.add(rec('a',{satiety:1}),w);
  for(let i=0;i<600;i++)sim.update(.05,{...w,rush:HUNGER_SECONDS/60});
  assert.ok(f.rec.satiety<.52&&f.rec.satiety>.45);
  for(let i=0;i<2400;i++)sim.update(.05,{...w,rush:HUNGER_SECONDS/30});
  assert.equal(f.rec.satiety,0);
});

test('company becomes friendship, then a pair, then a fry - for grown, unrelated fish only',()=>{
  const sim=new TankSim({rng:rng(11)}),w=world({halfW:1.2,floor:()=>3});      // a tiny tank keeps everyone close
  const a=sim.add(rec('a'),w),b=sim.add(rec('b'),w),kid=sim.add(rec('kid',{growth:.3,parents:['a','x']}),w);
  assert.ok(isKin(kid.rec,a.rec));assert.ok(!isKin(a.rec,b.rec));
  let now=1e12;const run=(seconds,rush=1)=>{for(let i=0;i<seconds*4;i++){now+=250*rush;sim.update(.25,{...w,now,rush});for(const f of sim.fish)f.rec.satiety=.9}};
  run(FRIEND_AT/1.5+20);
  assert.equal(sim.bonds.get(bondKey('a','b')).kind,'friend');
  assert.equal(sim.bonds.get(bondKey('a','kid')).kind,'kin');
  assert.equal(sim.bonds.get(bondKey('b','kid')).kind,'friend','the young one makes friends too');
  run(MATE_AT/1.5+20);
  assert.equal(sim.mateOf('a'),'b');assert.equal(sim.mateOf('kid'),null,'not grown, so no pair');
  assert.deepEqual(sim.events.filter(e=>e.type==='mate').map(e=>[e.a,e.b]),[['a','b']]);
  run(COURT_SECONDS+30);
  const spawn=sim.events.filter(e=>e.type==='spawn');
  assert.equal(spawn.length,1);assert.deepEqual([spawn[0].a,spawn[0].b],['a','b']);
  run(COURT_SECONDS+30);assert.equal(sim.events.filter(e=>e.type==='spawn').length,1,'a pause between broods');
  now+=FRY_COOLDOWN_MS;run(COURT_SECONDS+30);assert.equal(sim.events.filter(e=>e.type==='spawn').length,2);
  // a third fish cannot break up the pair
  const c=sim.add(rec('c'),w);run(MATE_AT);assert.equal(sim.mateOf('c'),null);assert.equal(sim.bonds.get(bondKey('a','c')).kind,'friend');
  sim.remove('b');assert.equal(sim.mateOf('a'),null);assert.equal(sim.bondList().some(x=>x.a==='b'||x.b==='b'),false);
});

test('no fry once the tank is full',()=>{
  const sim=new TankSim({rng:rng(4)}),w=world({halfW:1.5,floor:()=>3});
  for(let i=0;i<MAX_FISH;i++)sim.add(rec('f'+i),w);
  sim.bonds.set(bondKey('f0','f1'),{a:'f0',b:'f1',kind:'mate',affinity:999,court:COURT_SECONDS-1,fry:0,lastFryAt:0,since:0});
  for(let i=0;i<400;i++){sim.update(.25,w);for(const f of sim.fish)f.rec.satiety=.9}
  assert.equal(sim.events.some(e=>e.type==='spawn'),false);
});

test('tapping finds the fish under the pointer and makes it look at you',()=>{
  const sim=new TankSim({rng:rng(6)}),w=world();const f=sim.add(rec('a'),w,{x:1,y:3});
  assert.equal(sim.at(1.2,3.05)?.id,'a');assert.equal(sim.at(3,3),null);
  sim.notice('a');for(let i=0;i<40;i++)sim.update(1/60,w);
  assert.equal(f.state,'look');assert.ok(f.look>.5);assert.ok(f.tagUntil>sim.clock);
  for(let i=0;i<120;i++)sim.update(1/60,w);assert.equal(f.state,'wander');
});

test('the swimming sheet: side-on it spans one body length; turned, it narrows and mirrors',()=>{
  const chain=makeChain(20);
  bodyChain(chain,0,0,0,0);
  const head=chainPoint(chain,0),tail=chainPoint(chain,1);
  assert.ok(Math.abs(head.x-tail.x-1)<1e-5,'head to the right of the tail by one length');assert.ok(head.x>0&&tail.x<0);
  assert.ok([...chain.c].every(c=>Math.abs(c-1)<1e-6));
  bodyChain(chain,Math.PI,Math.PI,0,0);
  assert.ok(chainPoint(chain,0).x<chainPoint(chain,1).x,'facing left: head on the left');assert.ok([...chain.c].every(c=>c<-.999),'and every strip mirrored');
  bodyChain(chain,Math.PI/2,Math.PI/2,0,0);
  assert.ok(Math.abs(chainPoint(chain,0).x-chainPoint(chain,1).x)<1e-5,'head-on it has no width');assert.ok(chainPoint(chain,0).z>chainPoint(chain,1).z,'the head is nearer than the tail');
  // mid-turn the head has come round while the tail still trails: the far strips are drawn first
  bodyChain(chain,Math.PI,0,1,.4);
  assert.ok(chain.c[0]<0&&chain.c[19]>0);
  for(let i=1;i<20;i++)assert.ok(chain.z[chain.order[i]]>=chain.z[chain.order[i-1]]);
  // the tail swings more than the head
  const sweep=u=>{let lo=1e9,hi=-1e9;for(let p=0;p<6.3;p+=.1){bodyChain(chain,0,0,p,.5);const z=chainPoint(chain,u).z;lo=Math.min(lo,z);hi=Math.max(hi,z)}return hi-lo};
  assert.ok(sweep(.98)>sweep(.05)*2.5);
  assert.equal(stripCount(30),10);assert.equal(stripCount(140),20);assert.equal(stripCount(900),26);
});

test('names: unused ones first; a fry is named after both parents',()=>{
  const r=rng(9),taken=NAMES.slice(1);
  assert.equal(randomName(taken,r),NAMES[0]);assert.ok(NAMES.includes(randomName(NAMES,r)));
  assert.equal(fryName('阿朱','小墨',[]),'朱墨');assert.equal(fryName('阿朱','小墨',['朱墨']),'墨朱');
  assert.equal(fryName('阿朱','小墨',['朱墨','墨朱']),'小朱');
  assert.equal(cleanName('  一二三四五六七八九十 '),'一二三四五六七八');assert.equal(cleanName(''),'无名');assert.equal(cleanName(null,'鱼'),'鱼');
});
