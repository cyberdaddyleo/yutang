// Draws one swimming fish from its flat picture. Shared by the tank and by the studio's live preview.
import {makeChain,bodyChain,chainPoint,stripCount} from './swim.js';
const TAU=Math.PI*2,chains=new Map();
const wrapAngle=a=>{a=(a+Math.PI)%TAU;if(a<0)a+=TAU;return a-Math.PI};

/** Heading of head and tail once the fish's glance toward the viewer and its slow drift are added. */
export function fishPose(f){
 const head=wrapAngle(Math.PI/2-f.yaw),tail=wrapAngle(Math.PI/2-f.yawTail),drift=.2*Math.sin((f.seed||0)+f.phase*.11);
 return {head:f.yaw+(f.look||0)*.82*head+drift,tail:f.yawTail+(f.look||0)*.6*tail+drift};
}

/** The dotted eye. Drawn at the origin; r is its radius in pixels, blink 0..1 (1 open), side the way the fish faces. */
export function drawEye(ctx,style,r,blink=1,side=1){
 if(!style||style==='none')return;
 if(style==='smile'){ctx.beginPath();ctx.arc(0,r*.25,r*.8,Math.PI*1.12,Math.PI*1.88);ctx.lineWidth=Math.max(1,r*.36);ctx.lineCap='round';ctx.strokeStyle='#1b1a19';ctx.stroke();return}
 if(style==='round'){ctx.beginPath();ctx.ellipse(0,0,r,Math.max(.4,r*blink),0,0,TAU);ctx.fillStyle='#fbfaf4';ctx.fill();ctx.lineWidth=Math.max(.6,r*.12);ctx.strokeStyle='rgba(20,20,20,.55)';ctx.stroke()}
 const pr=style==='round'?r*.56:r*.86,shift=style==='round'?r*.22*side:0;
 ctx.beginPath();ctx.ellipse(shift,0,pr,Math.max(.4,pr*blink),0,0,TAU);ctx.fillStyle='#161514';ctx.fill();
 if(blink>.6){ctx.beginPath();ctx.arc(shift-pr*.3,-pr*.32,pr*.28,0,TAU);ctx.fillStyle='rgba(255,255,255,.92)';ctx.fill()}
}

/**
 * sprite: {canvas,w,h} facing right. len: body length in pixels on screen.
 * pose: {head,tail} yaw; phase/amp: swim cycle; pitch: nose up/down; eye: {x,y,r,style} in sprite fractions.
 * Returns the drawn height in pixels.
 */
export function drawSwimmer(ctx,sprite,x,y,len,pose,phase,amp,pitch=0,eye=null,blink=1,alpha=1){
 const h=len*sprite.h/sprite.w,n=stripCount(len);let chain=chains.get(n);if(!chain){chain=makeChain(n);chains.set(n,chain)}
 bodyChain(chain,pose.head,pose.tail,phase,amp);
 const facing=Math.cos(pose.head),ds=len/n,sw=sprite.w/n;
 ctx.save();ctx.translate(x,y);ctx.rotate(pitch*facing);ctx.globalAlpha=alpha;
 for(let q=0;q<n;q++){
  const k=chain.order[q],c=chain.c[k],ac=Math.abs(c);if(ac<.02)continue;
  const grow=1+chain.z[k]*.3,over=.7/Math.max(.2,ac);
  ctx.save();ctx.translate(chain.x[k]*len,0);ctx.scale(c,grow);
  ctx.drawImage(sprite.canvas,sprite.w-(k+1)*sw,0,sw,sprite.h,-ds/2-over,-h/2,ds+over*2,h);
  ctx.restore();
 }
 if(eye&&eye.style!=='none'){
  const pt=chainPoint(chain,1-eye.x),grow=1+pt.z*.3;
  ctx.translate(pt.x*len,(eye.y-.5)*h*grow);ctx.scale(Math.max(.3,Math.abs(pt.c)),1);
  drawEye(ctx,eye.style,Math.max(1.2,eye.r*h),blink,Math.sign(pt.c)||1);
 }
 ctx.restore();
 return h;
}
