import test from 'node:test';
import assert from 'node:assert/strict';
import {LAGOON_STOPS,lagoonOptical,causticWeight,deepWeight,fillLagoonPixels,causticFrame,swellTile,dappleTile,boxBlur,TIDE_SPAN} from '../src/themes/coast/lagoon.js';

test('lagoon optics: clear at the shoreline, deepening monotonically to ink blue',()=>{
  assert.equal(lagoonOptical(0).a,0);
  let last=-1;for(let d=0;d<=600;d+=5){const o=lagoonOptical(d);assert.ok(o.a>=last-1e-6,`alpha at ${d}`);last=o.a;}
  const shallow=lagoonOptical(20),deep=lagoonOptical(600);
  assert.ok(shallow.a<.35&&shallow.g>200,'shallow water is a thin mint film');
  assert.ok(deep.a>.9&&deep.b>deep.r*5,'offshore water is opaque blue');
  assert.deepEqual(LAGOON_STOPS.map(s=>s[0]),[...LAGOON_STOPS.map(s=>s[0])].sort((a,b)=>a-b));
});

test('caustics live in the shallows; swell and glints only offshore',()=>{
  assert.equal(causticWeight(0),0);assert.ok(causticWeight(30)>.9);assert.ok(causticWeight(300)<.05);
  assert.equal(deepWeight(20),0);assert.ok(deepWeight(400)>.99);
});

test('fill uses tidal depth: freshly flooded beach stays shallow while the channel is deep',()=>{
  const n=3,data=new Uint8ClampedArray(n*4),texture=new Uint8ClampedArray(n*4),sh=new Uint8ClampedArray(n*4),dp=new Uint8ClampedArray(n*4),depth=new Float32Array(n);
  const mask=new Uint8Array([0,1,1]),inside=new Float32Array([0,200,200]),flood=new Float32Array([1,.95,.1]);
  fillLagoonPixels(data,texture,mask,inside,null,null,null,sh,dp,depth,flood,1);
  assert.equal(data[3],0);assert.equal(texture[3],0);assert.equal(depth[0],-1);
  assert.ok(Math.abs(depth[1]-.05*TIDE_SPAN)<1e-3,'beach flooded at 0.95 is ~7px deep');
  assert.ok(Math.abs(depth[2]-.9*TIDE_SPAN)<1e-3);
  assert.ok(data[7]<data[11],'deeper water is more opaque');
  assert.ok(sh[7]>100&&sh[11]<sh[7]*2,'shallow beach gets the caustic net');
});

test('receding sea leaves darker wet sand that fades with distance',()=>{
  const data=new Uint8ClampedArray(8);
  fillLagoonPixels(data,null,new Uint8Array([0,0]),new Float32Array([0,0]),new Uint8Array([1,1]),new Float32Array([1,20]),null,null,null,null);
  assert.ok(data[3]>0&&data[7]>data[3]);
});

test('procedural textures tile seamlessly and stay deterministic',()=>{
  const size=64,a=causticFrame(.3,{size,cells:4,seed:3}),b=causticFrame(.3,{size,cells:4,seed:3});
  assert.deepEqual(a,b);
  let seam=0,inner=0;for(let y=0;y<size;y++){seam+=Math.abs(a[y*size]-a[y*size+size-1]);inner+=Math.abs(a[y*size+size/2]-a[y*size+size/2-1]);}
  assert.ok(seam<inner*2.5+size*12,'left/right edges continue each other');
  const loop0=causticFrame(0,{size,cells:4}),loop1=causticFrame(1,{size,cells:4});
  for(let i=0;i<loop0.length;i++)assert.ok(Math.abs(loop0[i]-loop1[i])<=2,'animation loops');
  const s=swellTile(32);assert.equal(s.light.length,1024);assert.ok(s.light.some(v=>v>0)&&s.dark.some(v=>v>0));
  const d=dappleTile(32,5,4);assert.ok(Math.min(...d)>=60&&Math.max(...d)<=255);
});

test('box blur preserves a constant field',()=>{
  const f=new Float32Array(50).fill(.4),out=boxBlur(f,10,5,2);for(const v of out)assert.ok(Math.abs(v-.4)<1e-6);
});
