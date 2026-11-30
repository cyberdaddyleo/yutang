// Small synthesised cues for the tank: a pellet touching the water, and plucked notes on the
// five-tone scale when a fish arrives, two fish pair up or a fry is born. No files, no music.
const PENTATONIC=[392,440,523.25,587.33,659.25,783.99,880];      // 徵 羽 宫 商 角 徵 羽
export const CUES=Object.freeze({
 plop:{kind:'plop'},
 arrive:{kind:'pluck',notes:[2,4],gap:.11},
 friend:{kind:'pluck',notes:[3,5],gap:.13},
 mate:{kind:'pluck',notes:[2,4,6],gap:.12},
 born:{kind:'pluck',notes:[4,5,6,5],gap:.1},
 place:{kind:'knock'},
});
/** Notes of a cue as [frequency, start offset] pairs: plain data, so it can be checked without sound. */
export function cueNotes(name){const c=CUES[name];return c?.kind==='pluck'?c.notes.map((n,i)=>[PENTATONIC[n],i*c.gap]):[]}

export class TankAudio{
 constructor(){this.ctx=null;this.enabled=false;this.volume=0;this.last=new Map()}
 configure(enabled,volume){this.enabled=!!enabled;this.volume=Math.max(0,Math.min(1,Number(volume)||0))}
 /** Browsers only allow sound after a gesture: call from a pointer or key handler. */
 unlock(){
  if(!this.enabled||this.volume<=0)return;
  try{this.ctx??=new (window.AudioContext||window.webkitAudioContext)();if(this.ctx.state==='suspended')this.ctx.resume()}catch{this.ctx=null}
 }
 cue(name){
  const c=CUES[name],ctx=this.ctx;if(!c||!ctx||!this.enabled||this.volume<=0||ctx.state!=='running')return false;
  const now=ctx.currentTime;if(now-(this.last.get(name)??-9)<.07)return false;this.last.set(name,now);
  const out=ctx.createGain();out.gain.value=this.volume;out.connect(ctx.destination);
  if(c.kind==='plop'){
   const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(560+Math.random()*120,now);o.frequency.exponentialRampToValueAtTime(170,now+.09);
   g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.5,now+.008);g.gain.exponentialRampToValueAtTime(.0001,now+.16);o.connect(g).connect(out);o.start(now);o.stop(now+.2);
  }else if(c.kind==='knock'){
   const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.setValueAtTime(190,now);o.frequency.exponentialRampToValueAtTime(90,now+.08);
   g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.45,now+.005);g.gain.exponentialRampToValueAtTime(.0001,now+.14);o.connect(g).connect(out);o.start(now);o.stop(now+.18);
  }else for(const [freq,at] of cueNotes(name)){
   // a plucked string: bright attack, quick decay, a quieter octave above
   for(const [mult,level] of [[1,.34],[2,.1],[3,.035]]){
    const o=ctx.createOscillator(),g=ctx.createGain(),t=now+at;o.type=mult===1?'triangle':'sine';o.frequency.value=freq*mult;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(level,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+1.1/mult);o.connect(g).connect(out);o.start(t);o.stop(t+1.2);
   }
  }
  return true;
 }
 destroy(){try{this.ctx?.close()}catch{}this.ctx=null}
}
