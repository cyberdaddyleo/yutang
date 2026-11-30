// How a flat drawing swims. The picture is cut into vertical strips from head to tail and
// treated as a sheet of paper standing in the water: each strip is turned about the vertical
// axis by the body wave (and by the turn the fish is making), then projected back on to the
// screen. A strip seen edge-on gets narrow, one that has turned past 90 degrees shows its
// mirror image - so a fish that turns around really seems to come about in three dimensions.

export function makeChain(n){return {n,x:new Float32Array(n),z:new Float32Array(n),c:new Float32Array(n),order:new Uint8Array(n)}}
const smooth=t=>t*t*(3-2*t);

/**
 * yawHead/yawTail: heading of the head and of the tail (radians; 0 faces right, PI faces left,
 * +PI/2 faces the viewer). phase: swim cycle. amp: tail swing in radians.
 * Fills chain.x (strip centres along the screen, in body lengths, 0 at the pivot),
 * chain.z (towards the viewer), chain.c (cos of the strip's yaw: its width factor, negative
 * when mirrored) and chain.order (strips far to near).
 */
export function bodyChain(chain,yawHead,yawTail,phase,amp,waves=1.05,pivot=.36){
 const n=chain.n,ds=1/n;let x=0,z=0,px=0,pz=0,found=false;
 for(let i=0;i<n;i++){
  const u=(i+.5)/n,yaw=yawHead+(yawTail-yawHead)*smooth(u),env=.1+.9*u*u;
  const psi=yaw+amp*env*Math.sin(phase-2*Math.PI*waves*u),c=Math.cos(psi),s=Math.sin(psi);
  x-=.5*ds*c;z-=.5*ds*s;chain.x[i]=x;chain.z[i]=z;chain.c[i]=c;
  if(!found&&u>=pivot){px=x;pz=z;found=true}
  x-=.5*ds*c;z-=.5*ds*s;
 }
 for(let i=0;i<n;i++){chain.x[i]-=px;chain.z[i]-=pz;chain.order[i]=i}
 for(let i=1;i<n;i++){const k=chain.order[i],zk=chain.z[k];let j=i-1;while(j>=0&&chain.z[chain.order[j]]>zk){chain.order[j+1]=chain.order[j];j--}chain.order[j+1]=k}
 return chain;
}

/** Screen position (in body lengths from the pivot) of a point of the drawing: u 0 head .. 1 tail. */
export function chainPoint(chain,u){
 const n=chain.n,f=Math.max(0,Math.min(n-1e-6,u*n)),i=Math.floor(f),local=(f-i-.5)/n;
 return {x:chain.x[i]-local*chain.c[i],z:chain.z[i],c:chain.c[i],index:i};
}

export const stripCount=(lengthPx)=>Math.max(10,Math.min(26,Math.round(lengthPx/7)));
