// Lagoon v6 water, drawn by one WebGL2 fragment shader and composited into the
// 2D scene in two passes:
//   pass 0 "body"    — the seabed (sand, reefs, palm shade) refracted through
//                      moving water, lit by caustics, tinted by depth;
//   pass 1 "surface" — swash foam, breakers, reef-edge foam, sun glints and
//                      wind streaks, drawn above the swimmers.
// The dry beach is never touched: outside the water both passes are fully
// transparent, so the background plate shows through unchanged.
import {WORLD_WIDTH as W,WORLD_HEIGHT as H} from './geometry.js';
import {SAND_REFERENCE,LAGOON_DEPTH_MAX,buildTintLUT} from './lagoon-field.js';

export const REEF_HEIGHT_UNITS=64;
export const LAGOON_VERTEX=`#version 300 es
in vec2 aPos;out vec2 vUv;
void main(){vUv=vec2(aPos.x*.5+.5,.5-aPos.y*.5);gl_Position=vec4(aPos,0.,1.);}`;

export const LAGOON_FRAGMENT=`#version 300 es
precision highp float;
in vec2 vUv;out vec4 outColor;
uniform sampler2D uBed,uRelief,uField,uLut;
uniform vec2 uWorld;
uniform float uTime,uSun,uQuality,uReef,uDepthMax;
uniform vec3 uSand;
uniform vec4 uSurf[2];
uniform int uPass;
const float TAU=6.28318530718;

float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}

// Travelling swell: slope of a small sum of directional waves plus slow noise.
vec2 swell(vec2 p,float t){
  vec2 g=vec2(0.);
  g+=vec2( .866, .500)*cos(dot(p,vec2( .866, .500))*(TAU/168.)+t*.52)*1.00;
  g+=vec2(-.342, .940)*cos(dot(p,vec2(-.342, .940))*(TAU/104.)-t*.71)*.80;
  g+=vec2( .985,-.174)*cos(dot(p,vec2( .985,-.174))*(TAU/63.)+t*.93)*.58;
  g+=vec2( .423, .906)*cos(dot(p,vec2( .423, .906))*(TAU/39.)-t*1.27)*.40;
  g+=vec2(-.766, .643)*cos(dot(p,vec2(-.766, .643))*(TAU/24.)+t*1.66)*.26;
  g+=(vec2(vnoise(p*.021+vec2(t*.11,3.1)),vnoise(p*.021+vec2(8.7,-t*.09)))-.5)*1.3;
  return g;
}
// Light focused by the surface: a net of thin bright seams between irregular
// cells, as on a sunlit sandy bottom. 0 on a seam, growing into the cell.
float seam(vec2 x,float t){
  vec2 n=floor(x),f=fract(x);float f1=8.,f2=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 c=vec2(float(i),float(j));vec2 o=hash22(n+c);
    o=.5+.40*sin(t+TAU*o);
    vec2 r=c+o-f;float d=dot(r,r);
    if(d<f1){f2=f1;f1=d;}else if(d<f2){f2=d;}
  }
  return sqrt(f2)-sqrt(f1);
}
float caustics(vec2 p,float t){
  // Slow warps keep the cells uneven and make the seams sway with the swell.
  vec2 w=vec2(vnoise(p*.017+vec2(0.,t*.07)),vnoise(p*.017+vec2(5.2,-t*.06)))-.5;
  vec2 w2=vec2(vnoise(p*.052+vec2(t*.13,2.)),vnoise(p*.052+vec2(9.1,-t*.11)))-.5;
  vec2 a=p+w*30.+w2*7.;
  float e1=seam(a/23.+vec2(t*.021,t*.013),t*.9);
  float c=(exp(-e1/.070)+.45*exp(-e1/.21))*.50;
  if(uQuality>.5){
    vec2 b=mat2(.799,-.602,.602,.799)*(p+w*44.-w2*9.);
    float e2=seam(b/41.+vec2(-t*.012,t*.017),t*.7+2.);
    c+=(exp(-e2/.055)+.40*exp(-e2/.17))*.44;
  }
  float patchy=.16+.84*smoothstep(.20,.78,.6*vnoise(p*.0085+vec2(t*.03,-t*.02)+11.)+.4*vnoise(p*.023+vec2(-t*.05,t*.04)+3.));
  return clamp(c*patchy,0.,1.6);
}

void main(){
  vec2 p=vUv*uWorld;
  vec4 f=texture(uField,vUv);
  vec3 rel=texture(uRelief,vUv).rgb;
  float d=f.r,sd=f.g;
  float sea=1.-f.a;                              // 0 around the sheltered tide pool
  float along=dot(p,vec2(.0131,.0173));
  // Offshore the bed dips into soft hollows instead of following the shore.
  float dw=max(d,0.);dw+=rel.g*95.*smoothstep(40.,190.,dw);
  // The film breathes at the shoreline and runs up the beach with each breaker.
  float lap=.5+.5*sin(uTime*.85+along*3.3+1.8*sin(along*1.9+uTime*.21));
  float run=0.;
  for(int i=0;i<2;i++){float v=.65+.35*pow(sin(along*1.6+float(i)*2.8),2.);run=max(run,uSurf[i].w*v);}
  float reach=run*2.1*sea+lap*(.5+1.3*sea)-.5;      // the wash is drawn a little bolder than its footprint
  float front=sd+reach;                         // > 0 where water currently lies
  float film=smoothstep(-.9,1.3,front);
  float depth=sd>0.?max(dw,front*.55):max(0.,front)*.7;
  float top=rel.r*uReef;                        // reef surface above the sand
  float over=depth-top;                         // water standing above the bed surface
  float cover=film*smoothstep(-.6,1.6,over);
  float ov=max(over,0.);
  vec2 g=swell(p,uTime);

  if(uPass==0){
    if(cover<=.002&&f.b<=.002&&sd<-22.){outColor=vec4(0.);return;}
    vec2 off=g*(1.5*min(ov,90.)/90.+.3*min(ov,8.)/8.);
    vec3 bed=texture(uBed,(p+off)/uWorld).rgb;
    float c=caustics(p+off*2.,uTime);
    float cw=smoothstep(.6,8.,ov)*(1.-.60*smoothstep(34.,150.,ov)-.30*smoothstep(150.,340.,ov));
    vec3 lit=bed*(1.+c*cw*uSun*.50)+vec3(.96,1.,.94)*(c*cw*uSun*.085);
    vec4 lut=texture(uLut,vec2(sqrt(clamp(ov/uDepthMax,0.,1.)),.5));
    vec3 col=(lut.rgb/uSand)*mix(uSand,lit,lut.a);
    // Slow light bands and the lit / shaded faces of the swell, offshore only.
    float band=fbm(vec2(dot(p,vec2(.0050,.0031))+uTime*.030,dot(p,vec2(-.0017,.0029))-uTime*.018));
    float deep=smoothstep(26.,170.,ov);
    // fine ripple grain: the surface is never glassy, even far from shore
    vec2 rr=mat2(.82,-.57,.57,.82)*p;
    float grain=vnoise(vec2(rr.x*.055+uTime*.16,rr.y*.21-uTime*.05))-.5;
    col*=1.+((band-.5)*.20+dot(g,vec2(-.5,-.86))*.030+grain*.055*uQuality)*deep*(.35+.65*uSun);
    // Damp sand just above the film, and the darker trace of a falling tide.
    float damp=(1.-smoothstep(1.,16.,-sd))*step(sd,0.)*.20;
    float wa=clamp(max(damp,f.b*.30),0.,.4)*(1.-cover)*(1.-rel.b*.35);
    vec3 wetCol=vec3(.640,.560,.420);
    outColor=vec4(col*cover+wetCol*wa,cover+wa);
    return;
  }

  // ---- surface pass ----
  if(film<=.002&&sd<-14.){outColor=vec4(0.);return;}
  float n1=fbm(p*.082+vec2(uTime*.045,-uTime*.028));
  float n2=vnoise(p*.30+vec2(-uTime*.10,uTime*.066));
  float lace=smoothstep(.36,.64,n1*.78+n2*.34);
  float foam=0.;
  // leading edge of the film: a soft white lip that thins into lace behind it
  float lip=smoothstep(-.8,.9,front)*(1.-smoothstep(2.6,9.+8.*n1,front));
  float glow=smoothstep(-1.2,2.,front)*(1.-smoothstep(4.,22.,front))*.16;
  // reef that stands proud of the water only catches a thin wash, not the full lip
  float wash=mix(.22,1.,smoothstep(-5.,1.,over));
  foam+=(lip*(.56+.44*lace)*.94+glow)*(.30+.70*sea)*wash;
  // breakers travelling in from offshore, shared with the game's surf model
  for(int i=0;i<2;i++){
    float D=uSurf[i].x,wd=uSurf[i].y,s=uSurf[i].z;
    float wob=(n1-.5)*9.;
    float band=smoothstep(D-2.,D+1.5,sd+wob)*(1.-smoothstep(D+wd*.25,D+wd*1.15,sd+wob));
    float crest=smoothstep(D-2.4,D+.4,sd+wob)*(1.-smoothstep(D+1.2,D+5.5,sd+wob));
    foam+=s*(band*(.20+.66*lace)+crest*.80)*step(0.,sd)*sea;
  }
  // old foam lines drifting in the first few metres of water
  float lines=smoothstep(.80,.97,.5+.5*sin(sd*.42-uTime*.22+n1*5.))*(1.-smoothstep(6.,44.,sd))*smoothstep(2.,7.,sd);
  foam+=lines*lace*.30*sea;
  // water breaking around reef that stands proud of the surface
  float swash=.5+.5*sin(uTime*1.05+along*6.+n1*3.);
  float ring=0.;
  if(rel.b>.25&&abs(over)<9.&&depth>3.){
    // The waterline on a reef is measured in px (via the local reef slope), so
    // it stays a thin lip on a steep rim and never floods a flat plate top.
    vec2 e=vec2(1.6)/uWorld;
    float sx=(texture(uRelief,vUv+vec2(e.x,0.)).r-texture(uRelief,vUv-vec2(e.x,0.)).r)*uReef/3.2;
    float sy=(texture(uRelief,vUv+vec2(0.,e.y)).r-texture(uRelief,vUv-vec2(0.,e.y)).r)*uReef/3.2;
    float px=abs(over+.2)/max(length(vec2(sx,sy)),.22);
    ring=(1.-smoothstep(.6,2.2+1.5*swash,px))*smoothstep(.25,.6,rel.b)*film*smoothstep(3.,10.,depth);
  }
  foam+=ring*(.26+.50*lace)*(.40+.60*swash);
  foam=clamp(foam,0.,1.);
  // sun on the surface: a few twinkling glints on sunward faces, soft gust streaks
  float open=cover*smoothstep(30.,150.,ov);
  vec2 r=mat2(.82,-.57,.57,.82)*p;
  vec2 cell=floor(r/13.),fq=fract(r/13.)-.5;
  vec2 h=hash22(cell);
  float tw=pow(max(0.,sin(uTime*(1.0+2.4*h.y)+h.x*41.)),14.);
  vec2 dd=(fq-(hash22(cell+7.31)-.5)*.55)*vec2(1.,2.8);
  float facing=smoothstep(-.2,.9,dot(g,vec2(-.5,-.866)));
  float glint=step(.84,h.x)*tw*smoothstep(.17,.02,length(dd))*open*uSun*(.35+.65*facing);
  float st=.6*vnoise(vec2(r.x*.014+uTime*.09,r.y*.085+3.))+.4*vnoise(vec2(r.x*.027+uTime*.15,r.y*.15-1.));
  float gate=smoothstep(.40,.85,vnoise(p*.007+vec2(uTime*.02,7.3)));   // soft gusts, never a uniform rain
  float streak=pow(smoothstep(.45,.98,st),2.6)*gate*open*.060*uSun*uQuality;
  float sheen=smoothstep(.45,1.5,length(g))*.045*cover*smoothstep(12.,90.,ov)*uSun;
  float light=clamp(glint+streak+sheen,0.,1.);
  vec3 foamCol=vec3(.985,.995,.985);
  float a=clamp(foam+light*(1.-foam),0.,1.);
  vec3 rgb=mix(vec3(.93,.985,1.),foamCol,foam/max(a,.001));
  outColor=vec4(rgb*a,a);
}`;

const UNIFORMS=['uBed','uRelief','uField','uLut','uWorld','uTime','uSun','uQuality','uReef','uDepthMax','uSand','uSurf','uPass'];

// A software rasteriser would turn this shader into a slide show; the Canvas
// water is the better choice there. `__COAST_GL_FORCE__` is for test rigs only.
export const lagoonGLForced=()=>typeof globalThis!=='undefined'&&!!globalThis.__COAST_GL_FORCE__;
export function lagoonGLSupported(){
  if(typeof document==='undefined')return false;
  try{const c=document.createElement('canvas'),gl=c.getContext('webgl2',{failIfMajorPerformanceCaveat:!lagoonGLForced()});const ok=!!gl;gl?.getExtension('WEBGL_lose_context')?.loseContext();return ok;}catch{return false;}
}

export class LagoonGL {
  constructor({fieldWidth,fieldHeight}){
    this.fieldWidth=fieldWidth;this.fieldHeight=fieldHeight;this.ok=false;this.lost=false;this.ready={bed:false,relief:false,field:false};
    const canvas=this.canvas=document.createElement('canvas');canvas.width=16;canvas.height=9;
    const gl=this.gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'default',failIfMajorPerformanceCaveat:!lagoonGLForced()});
    if(!gl)return;
    this.onLost=e=>{e.preventDefault();this.lost=true;this.ok=false;};
    canvas.addEventListener('webglcontextlost',this.onLost,false);
    const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){this.error=gl.getShaderInfoLog(s);gl.deleteShader(s);return null;}return s;};
    const vs=compile(gl.VERTEX_SHADER,LAGOON_VERTEX),fs=compile(gl.FRAGMENT_SHADER,LAGOON_FRAGMENT);if(!vs||!fs)return;
    const program=this.program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.bindAttribLocation(program,0,'aPos');gl.linkProgram(program);
    gl.deleteShader(vs);gl.deleteShader(fs);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){this.error=gl.getProgramInfoLog(program);return;}
    this.u=Object.fromEntries(UNIFORMS.map(name=>[name,gl.getUniformLocation(program,name)]));
    this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    const texture=(unit,filter)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return t;};
    this.bed=texture(0,gl.LINEAR_MIPMAP_LINEAR);this.relief=texture(1,gl.LINEAR);this.field=texture(2,gl.LINEAR);this.lut=texture(3,gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,buildTintLUT(256));
    gl.useProgram(program);
    gl.uniform1i(this.u.uBed,0);gl.uniform1i(this.u.uRelief,1);gl.uniform1i(this.u.uField,2);gl.uniform1i(this.u.uLut,3);
    gl.uniform2f(this.u.uWorld,W,H);gl.uniform1f(this.u.uReef,REEF_HEIGHT_UNITS);gl.uniform1f(this.u.uDepthMax,LAGOON_DEPTH_MAX);
    gl.uniform3f(this.u.uSand,SAND_REFERENCE[0]/255,SAND_REFERENCE[1]/255,SAND_REFERENCE[2]/255);
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
    this.ok=true;
  }
  get usable(){return this.ok&&!this.lost&&this.ready.bed&&this.ready.relief&&this.ready.field;}
  setImage(kind,image){
    if(!this.ok)return;const gl=this.gl,bed=kind==='bed';
    try{
      gl.activeTexture(gl.TEXTURE0+(bed?0:1));gl.bindTexture(gl.TEXTURE_2D,bed?this.bed:this.relief);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,image);
      if(bed)gl.generateMipmap(gl.TEXTURE_2D);
      this.ready[kind]=true;
    }catch(error){this.error=String(error);this.ok=false;}
  }
  /** `data` is Float32Array(fieldWidth * fieldHeight * 4), see lagoon-field.js. */
  setField(data){
    if(!this.ok)return;const gl=this.gl;
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.field);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,this.fieldWidth,this.fieldHeight,0,gl.RGBA,gl.FLOAT,data);
    this.ready.field=true;
  }
  resize(width,height){
    width=Math.max(16,Math.round(width));height=Math.max(9,Math.round(height));
    if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}
  }
  /** Returns the GL canvas holding the requested pass, ready for drawImage. */
  render(pass,{time=0,sun=1,quality=1,surf=null}={}){
    if(!this.usable)return null;const gl=this.gl;
    gl.viewport(0,0,this.canvas.width,this.canvas.height);
    gl.useProgram(this.program);gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.bed);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.relief);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.field);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.lut);
    // Keep the phase arguments small: single-precision sines drift on long sessions.
    gl.uniform1f(this.u.uTime,time%3600);gl.uniform1f(this.u.uSun,sun);gl.uniform1f(this.u.uQuality,quality);
    gl.uniform4fv(this.u.uSurf,surf||new Float32Array(8));gl.uniform1i(this.u.uPass,pass);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return this.canvas;
  }
  destroy(){
    this.canvas.removeEventListener('webglcontextlost',this.onLost,false);
    const gl=this.gl;if(gl){
      for(const t of [this.bed,this.relief,this.field,this.lut])if(t)gl.deleteTexture(t);
      if(this.buffer)gl.deleteBuffer(this.buffer);if(this.vao)gl.deleteVertexArray(this.vao);if(this.program)gl.deleteProgram(this.program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.ok=false;this.canvas.width=1;this.canvas.height=1;
  }
}
