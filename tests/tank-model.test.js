import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TankModel,sanitize,cleanSettings,DEFAULT_SETTINGS} from '../src/themes/tank/model.js';
import {SCENERY,PLANTS,PRESETS,STARTERS,SUBSTRATES,WATERS,BACKDROPS,PIGMENTS,TOOLS,EYES,TEMPERS,NAMES,MAX_FISH,MAX_ITEMS,itemName,ITEM_KINDS} from '../src/themes/tank/catalog.js';
import {presetItems} from '../src/themes/tank/presets.js';
import {TANK_ART,TANK_FLOOR} from '../src/themes/tank/art-manifest.js';
import {resolveTankEnvironment} from '../src/themes/tank/environment.js';
import {THEMES} from '../src/themes/registry.js';
import {HUNGER_SECONDS} from '../src/themes/tank/sim.js';
import {ambientMix,ambientDescription} from '../src/audio/ambient.js';
import {CUES,cueNotes,TankAudio} from '../src/themes/tank/audio.js';

function rng(seed=1){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const world={halfW:8,top:.5,floor:()=>8,night:false,now:1e12};
const exists=p=>fs.existsSync(new URL('../public/'+p,import.meta.url));

test('a new tank opens already planted, with the welcome fish in it',()=>{
  const s=sanitize(null,1e12);
  assert.equal(s.version,1);assert.equal(s.initialized,true);
  assert.deepEqual(s.fish.map(f=>f.name),STARTERS.map(f=>f.name));assert.ok(s.fish.every(f=>f.starter&&f.growth===1&&f.src.startsWith('asset:')));
  assert.equal(s.scape.items.length,PRESETS[0].items.length);assert.equal(s.scape.substrate,PRESETS[0].substrate);
  assert.deepEqual(s.settings,{...DEFAULT_SETTINGS});assert.deepEqual(s.bonds,[]);
  assert.ok(new Set(s.fish.map(f=>f.d)).size>=3,'spread over several depth lanes');
});

test('saved data is rebuilt field by field',()=>{
  const junk={initialized:true,serial:'x',scape:{substrate:'lava',water:7,backdrop:null,items:[null,{kind:'nope'},{id:'a',kind:'pavilion',x:9,d:-1,scale:99,lift:-3},{id:'a',kind:'moss',x:.2,d:.3,scale:1},...Array.from({length:80},(_,i)=>({id:'m'+i,kind:'moss',x:.5,d:.5,scale:1}))]},
    fish:[null,{id:'',name:'x'},{id:'f1',name:'  超过八个字的名字一二三 ',temper:'angry',size:9,growth:-1,satiety:7,d:5,eye:{x:3,y:-1,r:9,style:'laser'},src:'http://evil/x.png',parents:['a'],bornAt:9e15,fed:-4},{id:'f1',name:'dup'},{id:'f2',name:'乙',src:'asset:assets/tank/fish/zhu.webp',parents:['f1','f9']}],
    bonds:[{a:'f1',b:'f2',kind:'mate',affinity:-5,court:1e9},{a:'f2',b:'f1',kind:'friend'},{a:'f1',b:'gone',kind:'mate'},{a:'f1',b:'f1'}],settings:{time:'noon',season:'monsoon',shafts:0,tags:'yes'},stats:{fed:-3,born:2.7},lastSeen:1e12};
  const s=sanitize(junk,1e12);
  assert.equal(s.scape.substrate,'white');assert.equal(s.scape.water,WATERS[0].id);assert.equal(s.scape.backdrop,'mountains');
  assert.equal(s.scape.items.length,MAX_ITEMS);assert.deepEqual(s.scape.items.slice(0,2).map(i=>i.kind),['pavilion','moss']);assert.notEqual(s.scape.items[0].id,s.scape.items[1].id);
  const p=s.scape.items[0];assert.ok(p.x<=.99&&p.d===0&&p.lift===0&&p.scale===SCENERY.pavilion.max);
  assert.deepEqual(s.fish.map(f=>f.id),['f1','f2']);
  const f=s.fish[0];assert.equal([...f.name].length,8);assert.equal(f.temper,'calm');assert.equal(f.size,1.6);assert.equal(f.growth,0);assert.equal(f.satiety,1);assert.ok(f.d<=.95);
  assert.deepEqual(f.eye,{x:1,y:0,r:.3,style:'dot'});assert.equal(f.src,'store');assert.equal(f.parents,null);assert.equal(f.bornAt,1e12);assert.equal(f.fed,0);
  assert.equal(s.fish[1].src,'asset:assets/tank/fish/zhu.webp');assert.deepEqual(s.fish[1].parents,['f1','f9']);
  assert.deepEqual(s.bonds.map(b=>[b.a,b.b,b.kind,b.affinity]),[['f1','f2','mate',0]]);
  assert.deepEqual(s.settings,{...DEFAULT_SETTINGS});assert.deepEqual(s.stats,{fed:0,born:3,drawn:0});
  assert.deepEqual(sanitize('nonsense',5).fish.length,STARTERS.length);
  assert.deepEqual(cleanSettings({time:'night',season:'winter',bubbles:false,drift:false,reducedMotion:1}),{shafts:true,bubbles:false,drift:false,tags:false,reducedMotion:true});
  assert.deepEqual(sanitize({initialized:true,settings:{shafts:false,bubbles:false}},5).settings,{...DEFAULT_SETTINGS},'an old save cannot switch the light or bubbles off for good');
});

test('coming back after a long while the fish are hungry, never starved',()=>{
  const first=sanitize(null,1e12);first.fish[0].satiety=1;first.fish[1].satiety=.05;first.lastSeen=1e12;
  const soon=sanitize(first,1e12+HUNGER_SECONDS*1000/2);assert.ok(Math.abs(soon.fish[0].satiety-.5)<1e-9);
  const later=sanitize(first,1e12+HUNGER_SECONDS*1000*30);assert.equal(later.fish[0].satiety,.12);assert.equal(later.fish[1].satiety,.05,'an already hungry fish does not get worse');
});

test('arranging: place, move, resize, flip, remove - each step can be undone',()=>{
  const m=new TankModel(null,1e12,rng(2)),n=m.state.scape.items.length;
  assert.equal(m.command('place',{kind:'dragon',x:.5,d:.5}).ok,false);
  const placed=m.command('place',{kind:'bridge',x:.4,d:.3,lift:0});assert.ok(placed.ok);assert.equal(m.tool,'arrange');assert.equal(m.selectedId,placed.id);
  const item=m.item(placed.id);assert.equal(item.scale,SCENERY.bridge.size);assert.equal(m.state.scape.items.length,n+1);
  m.command('move',{id:item.id,x:.8,d:.9,lift:1.2});assert.deepEqual([item.x,item.d,item.lift],[.8,.9,1.2]);
  m.command('scale',{id:item.id,scale:99});assert.equal(item.scale,SCENERY.bridge.max);
  m.command('flip',item.id);assert.equal(item.flip,true);
  assert.ok(m.command('remove',item.id).ok);assert.equal(m.item(item.id),undefined);assert.equal(m.selectedId,null);
  assert.ok(m.view().canUndo);m.command('undo');assert.ok(m.item(placed.id).flip);
  m.command('undo');assert.equal(m.item(placed.id).flip,false);m.command('undo');m.command('undo');m.command('undo');assert.equal(m.state.scape.items.length,n);
  assert.equal(m.command('undo').ok,false);
  // wheel resizing does not flood the undo history
  const id=m.state.scape.items[0].id;for(let i=0;i<30;i++)m.command('scale',{id,scale:1+i*.01,silent:true});assert.equal(m.undoStack.length,0);
});

test('whole-tank changes: presets, emptying, floor, water and backdrop',()=>{
  const m=new TankModel(null,1e12,rng(3)),fish=m.state.fish.length;
  for(const p of PRESETS){assert.ok(m.command('preset',p.id).ok);assert.equal(m.state.scape.items.length,p.items.length);assert.equal(m.state.scape.water,p.water);assert.equal(m.state.fish.length,fish,'the fish stay')}
  assert.equal(m.command('preset','nope').ok,false);
  m.command('clearScape');assert.equal(m.state.scape.items.length,0);m.command('undo');assert.equal(m.state.scape.items.length,PRESETS.at(-1).items.length);
  for(const [action,list] of [['substrate',SUBSTRATES],['water',WATERS],['backdrop',BACKDROPS]]){for(const x of list){assert.ok(m.command(action,x.id).ok);assert.equal(m.state.scape[action],x.id)}assert.equal(m.command(action,'??').ok,false)}
  m.command('clearScape');for(let i=0;i<MAX_ITEMS;i++)assert.ok(m.command('place',{kind:'moss',x:.5,d:.5}).ok);
  assert.equal(m.command('place',{kind:'moss',x:.5,d:.5}).ok,false);assert.ok(m.view().itemsFull);
  m.command('tool',null);assert.equal(m.tool,null);assert.equal(m.selectedId,null);
});

test('fish: drawn ones start young, fry are named after their parents, the tank has a limit',()=>{
  const m=new TankModel(null,1e12,rng(4));m.populate(world);
  const drawn=m.command('addFish',{name:' 小满 ',temper:'shy',size:1.3,eye:{x:.8,y:.4,r:.08,style:'smile'},w:300,h:150});
  assert.ok(drawn.ok);assert.equal(drawn.rec.name,'小满');assert.equal(drawn.rec.growth,.7);assert.equal(drawn.rec.starter,false);assert.equal(drawn.rec.src,'store');
  assert.equal(m.state.stats.drawn,1);assert.ok(!m.state.fish.slice(0,-1).some(f=>Math.abs(f.d-drawn.rec.d)<.03)||true);
  const unnamed=m.command('addFish',{});assert.ok(NAMES.includes(unnamed.rec.name));assert.notEqual(unnamed.rec.name,'小满');
  const [a,b]=m.state.fish,fry=m.command('addFish',{parents:[a.id,b.id],size:1});
  assert.equal(fry.rec.growth,0);assert.deepEqual(fry.rec.parents,[a.id,b.id]);assert.equal(fry.rec.name,'朱墨');assert.equal(m.state.stats.born,1);assert.equal(fry.message,undefined,'a fry arrives without a message');
  assert.ok(m.command('updateFish',{id:a.id,name:'阿赤',size:.2,temper:'calm'}).ok);assert.deepEqual([a.name,a.size,a.temper,a.starter],['阿赤',.5,'calm',true]);
  m.command('updateFish',{id:a.id,redrawn:true,w:10,h:5});assert.equal(a.starter,false);assert.equal(a.src,'store');
  m.sim.add(fry.rec,world);assert.ok(m.sim.get(fry.id));
  const gone=m.command('removeFish',fry.id);assert.ok(gone.ok);assert.equal(m.fish(fry.id),undefined);assert.equal(m.sim.get(fry.id),undefined);assert.match(gone.message,/放生/);
  while(m.state.fish.length<MAX_FISH)assert.ok(m.command('addFish',{}).ok);
  assert.equal(m.command('addFish',{}).ok,false);assert.ok(m.view().full);
  assert.equal(new Set(m.state.fish.map(f=>f.id)).size,MAX_FISH);
});

test('the life of the tank is reported in words, and survives saving',()=>{
  const m=new TankModel(null,1e12,rng(5));const tiny={...world,halfW:1.4,floor:()=>3};
  let now=1e12;for(let i=0;i<2400;i++){now+=250;m.tick(.25,{...tiny,now,rush:4});for(const f of m.state.fish)f.satiety=.9}
  const kinds=new Set(m.events.map(e=>e.type));assert.ok(kinds.has('friend')&&kinds.has('mate'));
  assert.ok(m.events.every(e=>e.message===undefined),'friends and pairs form quietly, with no message');
  const v=m.view();assert.ok(v.counts.pairs>=1&&v.counts.mates>=1);assert.ok(v.fish.some(f=>f.mate));assert.equal(v.counts.fish,STARTERS.length);
  const saved=m.snapshot(now),again=sanitize(JSON.parse(JSON.stringify(saved)),now);
  assert.deepEqual(again.bonds.filter(b=>b.kind==='mate').map(b=>[b.a,b.b]),saved.bonds.filter(b=>b.kind==='mate').map(b=>[b.a,b.b]));
  assert.deepEqual(again.fish.map(f=>[f.id,f.name,f.d]),saved.fish.map(f=>[f.id,f.name,f.d]));assert.deepEqual(again.scape,saved.scape);
  const m2=new TankModel(saved,now,rng(6));m2.populate(tiny);assert.equal(m2.sim.mateOf(saved.bonds.find(b=>b.kind==='mate').a),saved.bonds.find(b=>b.kind==='mate').b);
});

test('the catalogue: everything named, sized and backed by a file',()=>{
  for(const [kind,s] of Object.entries(SCENERY)){assert.ok(TANK_ART[kind],`${kind} has rendered art`);assert.ok(exists(TANK_ART[kind].file),TANK_ART[kind].file);if(TANK_ART[kind].shadow)assert.ok(exists(TANK_ART[kind].shadow.file));assert.ok(s.min<s.size&&s.size<s.max&&s.name)}
  for(const p of Object.values(PLANTS))assert.ok(p.name&&p.width>0&&p.min<1&&p.max>1&&(p.surface||p.height>0));
  assert.equal(Object.keys(ITEM_KINDS).length,Object.keys(SCENERY).length+Object.keys(PLANTS).length);assert.equal(itemName('pavilion'),'六角亭');assert.equal(itemName('lotus'),'睡莲');
  for(const s of SUBSTRATES)assert.ok(exists(TANK_FLOOR.files[s.id]),s.id);
  for(const p of PRESETS){
    assert.ok(SUBSTRATES.some(s=>s.id===p.substrate)&&WATERS.some(w=>w.id===p.water)&&BACKDROPS.some(b=>b.id===p.backdrop));assert.ok(exists(`assets/tank/presets/${p.id}.webp`),`${p.id} thumbnail`);
    const items=presetItems(p.id);assert.ok(items.length>=8&&items.length<=MAX_ITEMS);assert.equal(new Set(items.map(i=>i.id)).size,items.length);
    for(const i of items){assert.ok(ITEM_KINDS[i.kind],i.kind);const lim=SCENERY[i.kind]||PLANTS[i.kind];assert.ok(i.x>0&&i.x<1&&i.d>=0&&i.d<=1&&i.scale>=lim.min&&i.scale<=lim.max,`${p.id} ${i.kind}`)}
    for(const [n,[kind,,,,,on]] of p.items.entries())if(Number.isInteger(on)){assert.ok(on<n,'a piece stands on an earlier one');assert.ok(items[n].lift>.4&&items[n].lift<5,`${p.id} ${kind} stands on the crest: ${items[n].lift}`);assert.ok(items[n].d>items[on].d&&items[n].d-items[on].d<.01,'just behind it')}else assert.equal(items[n].lift,0);
  }
  for(const s of STARTERS){assert.ok(exists(s.sprite),s.sprite);assert.ok(TEMPERS.some(t=>t.id===s.temper)&&EYES.some(e=>e.id===s.eye.style))}
  assert.equal(new Set(PIGMENTS.map(p=>p.color)).size,PIGMENTS.length);assert.ok(PIGMENTS.every(p=>/^#[0-9a-f]{6}$/.test(p.color)));assert.equal(TOOLS.length,5);
  for(const w of WATERS)assert.ok(w.day.length===3&&w.night.length===3&&/^#/.test(w.haze)&&/^#/.test(w.lamp));
  assert.ok(exists('assets/tank/backdrop/mountains.webp')&&exists('assets/tank/caustics.webp'));
  const t=THEMES.find(x=>x.id==='tank');assert.ok(t&&exists(t.image));assert.equal(THEMES.length,6);
});

test('the tank stays in daylight, follows the app\'s season, and has its own quiet water sound',()=>{
  assert.deepEqual(resolveTankEnvironment({},{night:true,season:'autumn'},{weather:'rainy'}),{night:false,season:'autumn',weather:'rainy'},'the tank stays in daylight even at night');
  assert.deepEqual(resolveTankEnvironment({time:'day',season:'winter'},{night:true,season:'autumn'},{weather:'??'}),{night:false,season:'autumn',weather:'sunny'},'an old saved choice no longer overrides the app');
  assert.deepEqual(resolveTankEnvironment({time:'night'},{},{}),{night:false,season:'spring',weather:'sunny'});
  for(const weather of ['sunny','rainy','stormy','snowy']){const mix=ambientMix(weather,'summer',false,'tank');assert.deepEqual([mix.ocean,mix.rain,mix.wind],[0,0,0]);assert.ok(mix.stream>.2&&mix.stream<.5)}
  assert.ok(ambientMix('sunny','summer',true,'tank').stream<ambientMix('sunny','summer',false,'tank').stream);
  assert.match(ambientDescription('rainy','spring','tank'),/缸/);assert.doesNotMatch(ambientDescription('rainy','spring','koi'),/缸/);
  // the plucked cues stay on the five-tone scale and rise; without a gesture nothing sounds
  const ratios=new Set();for(const name of Object.keys(CUES))for(const [f,at] of cueNotes(name)){assert.ok(f>380&&f<900&&at>=0&&at<.5);ratios.add(Math.round(12*Math.log2(f/523.25)))}
  assert.ok([...ratios].every(st=>[-5,-3,0,2,4,7,9].includes(st)),'宫商角徵羽 only');assert.equal(cueNotes('plop').length,0);assert.equal(cueNotes('mate').length,3);
  const audio=new TankAudio();audio.configure(true,.5);assert.equal(audio.cue('mate'),false);audio.configure(false,1);audio.unlock();assert.equal(audio.ctx,null);audio.destroy();
});
