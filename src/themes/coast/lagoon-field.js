// Lagoon v6 water fields. DOM-free: everything here is plain arrays, so the
// optics that drive the WebGL water can be exercised by deterministic tests.
//
// One small field (400 x 225 cells of 4 world px) describes the sea for the
// shader: signed optical depth, signed distance to the tidal shoreline and the
// wet-sand trace left by a receding tide. Habitat and tide geometry are read
// from the game unchanged; nothing here feeds back into gameplay.
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};

// Colours measured on the "Ocean Shallows" reference over pale sand, from the
// swash to the offshore blue, keyed by optical depth (world px of water).
// `k` is how much of the seabed's own colour still reads through the water.
export const SAND_REFERENCE=Object.freeze([247,233,203]);
export const LAGOON_TINT_STOPS=Object.freeze([
  // depth,   r,  g,  b,   k
  [0,   247,233,203, 1],
  [3,   236,231,201, 1],
  [10,  222,229,199, 1],
  [22,  196,217,189, .98],
  [40,  170,212,186, .94],
  [65,  152,211,192, .86],
  [100, 121,192,182, .74],
  [150, 80,160,162, .58],
  [210, 46,123,137, .44],
  [290, 29,97,118, .33],
  [400, 21,81,106, .25],
  [600, 15,68,98, .18],
]);
export const LAGOON_DEPTH_MAX=600;
/** Target water colour over reference sand, and seabed visibility, at a depth. */
export function lagoonTint(depth){
  const d=clamp(depth,0,LAGOON_DEPTH_MAX),s=LAGOON_TINT_STOPS;let i=0;while(i<s.length-2&&d>s[i+1][0])i++;
  const a=s[i],b=s[i+1],t=smooth(0,1,clamp((d-a[0])/(b[0]-a[0])));
  return {r:a[1]+(b[1]-a[1])*t,g:a[2]+(b[2]-a[2])*t,b:a[3]+(b[3]-a[3])*t,k:a[4]+(b[4]-a[4])*t};
}
/** 256-texel lookup, indexed by sqrt(depth / max) for precision in the shallows. */
export function buildTintLUT(size=256){
  const out=new Uint8Array(size*4);
  for(let i=0;i<size;i++){
    const u=i/(size-1),t=lagoonTint(u*u*LAGOON_DEPTH_MAX);
    out[i*4]=Math.round(t.r);out[i*4+1]=Math.round(t.g);out[i*4+2]=Math.round(t.b);out[i*4+3]=Math.round(t.k*255);
  }
  return out;
}

/**
 * Signed distance (world px, positive in water) from an anti-aliased coverage
 * raster. Boundary cells take their sub-cell offset from the coverage, so the
 * shoreline the shader draws is smooth rather than stepped on the 4 px grid.
 */
export function signedShoreDistance(coverage,w,h,pixel,stride=1,offset=0){
  const n=w*h,far=1e6,d=new Float32Array(n),water=new Uint8Array(n);
  for(let i=0;i<n;i++)water[i]=coverage[i*stride+offset]>127?1:0;
  // Seeds: every cell that touches the other side carries |c - .5| * pixel.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,c=coverage[i*stride+offset]/255,me=water[i];
    const edge=(x&&water[i-1]!==me)||(x+1<w&&water[i+1]!==me)||(y&&water[i-w]!==me)||(y+1<h&&water[i+w]!==me);
    d[i]=edge?Math.max(.02,Math.abs(c-.5))*pixel:far;
  }
  const diag=Math.SQRT2*pixel;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,me=water[i];let v=d[i];
    if(x&&water[i-1]===me)v=Math.min(v,d[i-1]+pixel);
    if(y&&water[i-w]===me)v=Math.min(v,d[i-w]+pixel);
    if(x&&y&&water[i-w-1]===me)v=Math.min(v,d[i-w-1]+diag);
    if(y&&x+1<w&&water[i-w+1]===me)v=Math.min(v,d[i-w+1]+diag);
    d[i]=v;
  }
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
    const i=y*w+x,me=water[i];let v=d[i];
    if(x+1<w&&water[i+1]===me)v=Math.min(v,d[i+1]+pixel);
    if(y+1<h&&water[i+w]===me)v=Math.min(v,d[i+w]+pixel);
    if(x+1<w&&y+1<h&&water[i+w+1]===me)v=Math.min(v,d[i+w+1]+diag);
    if(x&&y+1<h&&water[i+w-1]===me)v=Math.min(v,d[i+w-1]+diag);
    d[i]=v;
  }
  // A plate that is entirely sea (or entirely beach) has no shoreline at all.
  for(let i=0;i<n;i++){const v=Math.min(d[i],4096);d[i]=water[i]?v:-v;}
  return d;
}

export const FIELD_TIDE_SPAN=140;       // optical depth gained across the full tide range
export const FIELD_SEA_GAIN=.45;        // extra depth per px offshore of the low-water line
export const FIELD_LAND_FLOOR=-64;      // land cells: negative distance to the water, clamped
/**
 * Fill the RGBA float field: R signed optical depth, G signed shore distance,
 * B wet-sand trace, A permanent pool weight. `signed` comes from
 * signedShoreDistance; `seaDepth` / `floodLevel` are per-cell statics.
 */
export function composeLagoonField(out,{signed,seaDepth=null,floodLevel=null,level=1,pool=null,peakSigned=null}){
  // `pool`: signed distance (px, positive inside) of the permanent tide pool.
  const n=signed.length;
  for(let i=0;i<n;i++){
    const sd=signed[i],o=i*4;let depth,dist=sd,poolWeight=0;
    if(sd>0){
      const tidal=floodLevel?Math.max(0,(level-floodLevel[i])*FIELD_TIDE_SPAN):sd;
      // Sand that has only just flooded is a thin film however far the sea reaches.
      depth=Math.min(sd,Math.max(tidal,Math.min(sd,3)))+(seaDepth?seaDepth[i]*FIELD_SEA_GAIN:0);
    }else depth=Math.max(FIELD_LAND_FLOOR,sd);
    if(pool){
      // The permanent tide pool keeps its own shallow water when the sea is out.
      // `pool` is its signed distance, so its rim is as smooth as the shoreline.
      const ps=pool[i];
      if(ps>dist){dist=ps;poolWeight=1;}
      if(ps>0){const pd=poolDepth(ps);if(pd>depth)depth=pd;}
      else if(sd<=0&&ps>depth)depth=Math.max(FIELD_LAND_FLOOR,ps);
    }
    // Sand uncovered since the last high water stays dark for a while.
    const wet=peakSigned&&sd<=0&&peakSigned[i]>0?.9*smooth(0,34,peakSigned[i])*smooth(0,3,-sd+1):0;
    out[o]=depth;out[o+1]=Math.max(-240,Math.min(240,dist));out[o+2]=wet;out[o+3]=poolWeight;
  }
  return out;
}

/** Depth of the permanent tide pool from its own signed distance (px). */
export function poolDepth(insideDistance){return insideDistance<=0?0:Math.min(26,insideDistance*.55);}

/**
 * Pack the shared surf model (surf.js) for the shader: for each breaker its
 * distance offshore, band width, strength and run-up onto the beach, in px.
 */
export function surfUniforms(states){
  const out=new Float32Array(8);
  for(let i=0;i<2;i++){
    const s=states[i];if(!s)continue;
    const near=clamp(1-s.distance/88);
    out[i*4]=s.distance;out[i*4+1]=s.width;out[i*4+2]=s.opacity*(.22+.78*near);out[i*4+3]=s.runup;
  }
  return out;
}
