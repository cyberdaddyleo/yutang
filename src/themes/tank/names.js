import {NAMES,MAX_NAME} from './catalog.js';
const chars=v=>[...String(typeof v==='string'?v:'').trim()];
export const cleanName=(v,fallback='无名')=>chars(v).slice(0,MAX_NAME).join('')||fallback;
/** A name from the list that nobody in the tank has yet. */
export function randomName(taken=[],rng=Math.random){
 const used=new Set(taken),free=NAMES.filter(n=>!used.has(n)),pool=free.length?free:NAMES;
 return pool[Math.floor(rng()*pool.length)%pool.length];
}
const core=name=>{const c=chars(name);return (c.length>1&&'阿小老大'.includes(c[0])?c[1]:c[0])||'鱼'};
/** A fry is named after both parents: 阿朱 + 小墨 -> 朱墨. */
export function fryName(a,b,taken=[],rng=Math.random){
 const used=new Set(taken),A=core(a),B=core(b);
 for(const n of [A+B,B+A,'小'+A,'小'+B,A+A,B+B])if(!used.has(n))return n;
 return randomName(taken,rng);
}
