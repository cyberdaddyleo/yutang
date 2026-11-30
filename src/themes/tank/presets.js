// Turns the ready-made tanks of the catalogue into items, working out how high the pieces
// that stand on other pieces must be set - from the rendered art itself, so a re-rendered
// stone never leaves a pavilion hanging in mid-water.
import {PRESETS} from './catalog.js';
import {layout,standOn,fitItem} from './geometry.js';

const NOMINAL=layout(1920,1080);
export function presetItems(preset){
 const spec=PRESETS.find(p=>p.id===preset)||PRESETS[0],items=[];
 for(const [i,[kind,x,d,scale=1,flip=false,on]] of spec.items.entries()){
  const base={id:'p'+(i+1),kind,x,d,scale,flip:!!flip,lift:0,seed:(i*7919+13)%9973};
  items.push(Number.isInteger(on)&&items[on]?{...base,...fitItem({...base,...standOn(NOMINAL,items[on],x)}),id:base.id,kind,seed:base.seed}:base);
 }
 return items;
}
