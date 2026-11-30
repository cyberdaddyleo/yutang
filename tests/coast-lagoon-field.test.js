import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LAGOON_TINT_STOPS,SAND_REFERENCE,LAGOON_DEPTH_MAX,lagoonTint,buildTintLUT,signedShoreDistance,composeLagoonField,poolDepth,surfUniforms,FIELD_TIDE_SPAN,FIELD_SEA_GAIN,FIELD_LAND_FLOOR} from '../src/themes/coast/lagoon-field.js';
import {LAGOON_FRAGMENT,LAGOON_VERTEX,REEF_HEIGHT_UNITS} from '../src/themes/coast/lagoon-gl.js';
import {LAGOON_ART} from '../src/themes/coast/art.js';
import {surfState} from '../src/themes/coast/surf.js';

test('water colour runs from bare sand through mint and teal to offshore blue',()=>{
  const shore=lagoonTint(0);assert.deepEqual([Math.round(shore.r),Math.round(shore.g),Math.round(shore.b)],[...SAND_REFERENCE]);assert.equal(shore.k,1);
  let last=lagoonTint(0);
  for(let d=2;d<=LAGOON_DEPTH_MAX;d+=2){const t=lagoonTint(d);
    assert.ok(t.r<=last.r+1e-6,`red falls with depth at ${d}`);assert.ok(t.k<=last.k+1e-6,`the seabed fades with depth at ${d}`);last=t;}
  const film=lagoonTint(8),mint=lagoonTint(65),deep=lagoonTint(600);
  assert.ok(film.k>.99&&film.r>215,'a film of water barely tints the sand');
  assert.ok(mint.g>mint.r&&mint.g>mint.b,'the shallows are green-leaning');
  assert.ok(deep.b>deep.r*4&&deep.k<.25,'offshore is blue and hides most of the bed');
  assert.deepEqual(LAGOON_TINT_STOPS.map(s=>s[0]),[...LAGOON_TINT_STOPS.map(s=>s[0])].sort((a,b)=>a-b));
  const lut=buildTintLUT(256);assert.equal(lut.length,1024);
  assert.deepEqual([...lut.slice(0,3)],[...SAND_REFERENCE]);assert.equal(lut[3],255);
  // Indexed by sqrt(depth): half of the table describes the first quarter of the range.
  const mid=lagoonTint(.25*LAGOON_DEPTH_MAX*(128/255)**2/.25);assert.ok(Math.abs(lut[128*4]-Math.round(mid.r))<=1);
});

test('signed shore distance is positive in water, negative on land and smooth across cells',()=>{
  const w=40,h=6,coverage=new Uint8Array(w*h);
  // The sea covers x < 20.25 cells: one partly covered column.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)coverage[y*w+x]=x<20?255:x===20?64:0;
  const d=signedShoreDistance(coverage,w,h,4);
  for(let x=0;x<w;x++){const v=d[3*w+x];if(x<20)assert.ok(v>0,`water at ${x}`);else assert.ok(v<0,`land at ${x}`);}
  for(let x=1;x<19;x++)assert.ok(Math.abs((d[3*w+x-1]-d[3*w+x])-4)<1e-3,'one cell is four world px');
  assert.ok(Math.abs(d[3*w+19]-d[3*w+10]+36)<1e-3);
  assert.ok(Math.abs(d[3*w+19])<4&&Math.abs(d[3*w+20])<4,'cells beside the shoreline are within one cell of it');
  // RGBA rasters are read through a stride and channel offset.
  const rgba=new Uint8Array(w*h*4);for(let i=0;i<w*h;i++)rgba[i*4+3]=coverage[i];
  assert.deepEqual(signedShoreDistance(rgba,w,h,4,4,3),d);
  const sea=signedShoreDistance(new Uint8Array(w*h).fill(255),w,h,4);assert.ok(sea.every(v=>v>1000),'open sea has no shoreline');
});

test('field: fresh flood stays a film, the channel deepens offshore, land carries the shore distance',()=>{
  const signed=new Float32Array([-30,-2,2,60,200,200]),flood=new Float32Array([1.08,1.08,.99,.95,.2,.2]),sea=new Float32Array([0,0,0,0,0,300]);
  const out=composeLagoonField(new Float32Array(24),{signed,floodLevel:flood,seaDepth:sea,level:1});
  assert.equal(out[0],-30);assert.equal(out[4],-2);
  assert.ok(Math.abs(out[8]-2)<1e-6,'the first cells of water are as deep as they are wide');
  assert.ok(Math.abs(out[12]-.05*FIELD_TIDE_SPAN)<1e-4,'beach flooded moments ago is still a thin film far from the new shoreline');
  assert.ok(Math.abs(out[16]-.8*FIELD_TIDE_SPAN)<1e-4);
  assert.ok(Math.abs(out[20]-(.8*FIELD_TIDE_SPAN+300*FIELD_SEA_GAIN))<1e-3,'the low-water channel keeps deepening offshore');
  for(let i=0;i<6;i++){assert.equal(out[i*4+1],Math.max(-240,Math.min(240,signed[i])));assert.equal(out[i*4+2],0);assert.equal(out[i*4+3],0);}
  assert.equal(composeLagoonField(new Float32Array(4),{signed:new Float32Array([-500])})[0],FIELD_LAND_FLOOR);
});

test('field: a falling tide leaves wet sand, and the tide pool keeps its own water',()=>{
  const signed=new Float32Array([-6,-40,-6]),peak=new Float32Array([40,3,-5]);
  const out=composeLagoonField(new Float32Array(12),{signed,peakSigned:peak});
  assert.ok(out[2]>.5,'sand the sea has just left is wet');assert.ok(out[6]<out[2],'and dries toward the old high-water line');assert.equal(out[10],0);
  const pool=new Float32Array([20,-3,-80]),dry=new Float32Array([-200,-200,-200]);
  const p=composeLagoonField(new Float32Array(12),{signed:dry,pool});
  assert.equal(p[0],poolDepth(20));assert.equal(p[1],20);assert.equal(p[3],1,'pool water is flagged so the surf leaves it alone');
  assert.equal(p[5],-3);assert.equal(p[7],1);assert.equal(p[4],-3,'the pool rim is a shoreline of its own');
  // Far from the sea, the nearest shoreline is the pool's own.
  assert.equal(p[8],FIELD_LAND_FLOOR);assert.equal(p[9],-80);assert.equal(p[11],1);
  const coast=composeLagoonField(new Float32Array(4),{signed:new Float32Array([-10]),pool:new Float32Array([-90])});
  assert.equal(coast[1],-10);assert.equal(coast[3],0,'beside the sea the surf still runs');
  assert.equal(poolDepth(0),0);assert.ok(poolDepth(500)<=26);
});

test('surf uniforms mirror the shared breaker model',()=>{
  const states=[surfState(1,0,.4),surfState(1,1,.4)],u=surfUniforms(states);
  assert.equal(u.length,8);
  for(let i=0;i<2;i++){assert.equal(u[i*4],Math.fround(states[i].distance));assert.equal(u[i*4+1],Math.fround(states[i].width));assert.equal(u[i*4+3],Math.fround(states[i].runup));
    assert.ok(u[i*4+2]>=0&&u[i*4+2]<=states[i].opacity+1e-6);}
  assert.deepEqual([...surfUniforms([])],[0,0,0,0,0,0,0,0]);
});

test('shader sources are self-consistent and the plates exist',()=>{
  assert.ok(LAGOON_VERTEX.startsWith('#version 300 es'));assert.ok(LAGOON_FRAGMENT.startsWith('#version 300 es'));
  for(const name of ['uBed','uRelief','uField','uLut','uWorld','uTime','uSun','uQuality','uReef','uDepthMax','uSand','uSurf','uPass'])
    assert.ok(new RegExp(`uniform [^;]*\\b${name}\\b`).test(LAGOON_FRAGMENT),`uniform ${name}`);
  // Reserved in GLSL ES 3.00: using one as an identifier fails to compile on every driver.
  for(const word of ['patch','sample','filter','input','output','active','common','partition','superp','external','noinline'])
    assert.ok(!new RegExp(`\\b(float|vec2|vec3|vec4|int)\\s+${word}\\b`).test(LAGOON_FRAGMENT),`reserved word ${word}`);
  const depth=d=>{let n=0;for(const c of d)n+=c==='{'?1:c==='}'?-1:0;return n;};assert.equal(depth(LAGOON_FRAGMENT),0);
  assert.equal(REEF_HEIGHT_UNITS,64);
  for(const url of Object.values(LAGOON_ART)){const file=new URL(`../public/${url.replace(/^\/+/,'')}`,import.meta.url);assert.ok(fs.existsSync(file),url);assert.ok(fs.statSync(file).size>100000,url);}
});
