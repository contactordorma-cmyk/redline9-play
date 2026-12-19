// Golden light, wet-road reflections and sunlit foliage (the look of the Unreal version, in WebGL).
//  • GOLD_SKY     an analytic low-sun sky with lit clouds. The sky dome and the reflection probe use the
//                 same function, so paint, glass and puddles reflect exactly the sky above them.
//  • GoldenProbe  renders that sky into a small equirect map for scene.environment (only when the sun moves).
//  • litFoliage   gives the tree and shrub cards wrapped sunlight, light through the leaves and a dark base.
//  • SSR          the road traces last frame's picture (post.js History) for real reflections of cars, trees,
//                 rails and mountains; whatever is off screen falls back to the probe.
import * as T from './lib/three.module.min.js'

// Shared by every material below; World.light fills them in once per frame.
export const light={uSunDir:{value:new T.Vector3(0,1,0)},uSunCol:{value:new T.Color(1,1,1)},uAmbCol:{value:new T.Color(1,1,1)},uGold:{value:0}}
export const ssr={tHist:{value:null},uHistVP:{value:new T.Matrix4()},uSSR:{value:0},uFrame:{value:0},uTime:{value:0}}

export const GOLD_SKY=`
float gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}
float gf(vec2 p){float a=0.,w=.5;for(int i=0;i<5;i++){a+=w*gn(p);p=mat2(.8,.6,-.6,.8)*p*2.07+3.1;w*=.5;}return a;}
vec3 goldSky(vec3 d,vec3 s){
 float y=max(d.y,0.),c=max(dot(d,s),0.);
 float az=.5+.5*dot(normalize(d.xz+1e-5),normalize(s.xz+1e-5));          // 1 toward the sun, 0 opposite
 vec3 hz=mix(vec3(.56,.47,.47),vec3(1.22,.76,.43),az*az);
 vec3 md=mix(vec3(.40,.45,.56),vec3(.80,.66,.54),az*az);
 vec3 col=mix(hz,md,smoothstep(.0,.2,y));
 col=mix(col,vec3(.155,.25,.42),smoothstep(.1,.72,y));
 col+=vec3(1.5,.86,.40)*pow(c,9.)*.55+vec3(3.,1.95,1.05)*pow(c,90.)*.9;
 // broken cloud deck: warm where it faces the sun, slate underneath
 if(d.y>.015){
  vec2 p=d.xz/(d.y+.14)*1.05;
  float f=gf(p+vec2(3.7,1.2)),g=gf(p+vec2(3.7,1.2)+normalize(s.xz+1e-5)*.16);
  float a=smoothstep(.44,.68,f)*smoothstep(.015,.16,d.y);
  float lit=clamp(.5+(f-g)*4.2,0.,1.);
  vec3 cl=mix(vec3(.33,.32,.37),mix(vec3(.86,.70,.58),vec3(1.75,1.12,.66),az),lit);
  cl+=vec3(2.2,1.3,.65)*pow(c,14.)*(1.-smoothstep(.55,.8,f));
  col=mix(col,cl,a*.86);
 }
 return col;
}`

// The probe: 512 x 256 half-float equirect of the sky, with dark ground and a hazy tree line below it.
export class GoldenProbe{
 constructor(){
  this.rt=new T.WebGLRenderTarget(512,256,{type:T.HalfFloatType,depthBuffer:false})
  this.rt.texture.mapping=T.EquirectangularReflectionMapping
  this.sun=new T.Vector3()
  this.mat=new T.ShaderMaterial({uniforms:{uS:{value:new T.Vector3()}},depthTest:false,depthWrite:false,
   vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`varying vec2 vU;uniform vec3 uS;${GOLD_SKY}
   void main(){float a=(vU.x-.5)*6.2831853,e=(vU.y-.5)*3.14159265;vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));
    vec3 c=goldSky(d,uS);
    float ridge=.035+.05*gf(vec2(cos(a),sin(a))*3.3)+.02*gn(vec2(cos(a),sin(a))*31.);
    float az=.5+.5*dot(normalize(d.xz),normalize(uS.xz));
    c=mix(mix(vec3(.10,.095,.09),vec3(.34,.235,.16),az*az),c,smoothstep(ridge-.012,ridge+.012,d.y));
    c=mix(vec3(.085,.078,.06),c,smoothstep(-.06,.0,d.y));
    gl_FragColor=vec4(min(c,vec3(14.)),1.);}`})
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.mat);this.quad.frustumCulled=false
  this.scene=new T.Scene();this.scene.add(this.quad);this.cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 }
 // Returns the environment texture for this sun direction, redrawing it only when the sun has moved.
 get(r,sun){
  if(this.sun.distanceToSquared(sun)>.0009){
   this.sun.copy(sun);this.mat.uniforms.uS.value.copy(sun)
   const old=r.getRenderTarget(),tm=r.toneMapping;r.toneMapping=T.NoToneMapping
   r.setRenderTarget(this.rt);r.render(this.scene,this.cam);r.setRenderTarget(old);r.toneMapping=tm
   this.rt.texture.needsPMREMUpdate=true
  }
  return this.rt.texture
 }
}

// Sky dome: the photographic panorama, cross-fading to the golden sky.
export function goldenDome(mat){
 mat.onBeforeCompile=sh=>{
  sh.uniforms.uGold=light.uGold;sh.uniforms.uSunDir=light.uSunDir
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSky;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSky=mat3(modelMatrix)*position;')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSky;uniform float uGold;uniform vec3 uSunDir;\n'+GOLD_SKY)
   .replace('#include <map_fragment>','#include <map_fragment>\nif(uGold>.002)diffuseColor.rgb=mix(diffuseColor.rgb,goldSky(normalize(vSky),uSunDir),uGold);')
 }
 mat.customProgramCacheKey=()=>'rl-dome'
}

// Tree, shrub and grass cards. The card has no useful normal, so one is built from its own width:
// each crown shades like a rounded volume, brighter on the sun side and glowing when backlit.
export function litFoliage(mat,grass=false){
 mat.userData.lit=true
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,light)
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFw;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFw=(modelMatrix*vec4(position,1.)).xyz;')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vFw;uniform vec3 uSunDir,uSunCol,uAmbCol;')
   .replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
 {vec3 dx=dFdx(vFw),dy=dFdy(vFw);vec2 ux=dFdx(vMapUv),uy=dFdy(vMapUv);
  vec3 side=dx*uy.y-dy*ux.y;side/=max(length(side),1e-6);
  side*=sign(ux.x*uy.y-uy.x*ux.y+1e-9);
  vec3 V=normalize(cameraPosition-vFw);
  float u=fract(vMapUv.x)*2.-1.,v=clamp(vMapUv.y,0.,1.);
  vec3 n=normalize(side*u*1.1+vec3(0.,.3,0.)+V*.55);
  float wrap=clamp(dot(n,uSunDir)*.62+.38,0.,1.);
  float through=pow(clamp(dot(-V,uSunDir),0.,1.),3.)*.75;
  float ao=${grass?'mix(.5,1.,v)':'mix(.5,1.,smoothstep(.05,.75,v))*mix(.8,1.,abs(u))'};
  vec3 L=uSunCol*(wrap*wrap*1.25+through*${grass?'.9':'.6'})*mix(.75,1.,ao)+uAmbCol*(.72+.28*n.y)*ao;
  diffuseColor.rgb*=L*${grass?'.82':'1.3'};}`)
 }
 mat.customProgramCacheKey=()=>'rl-leaf'+grass
}

// GLSL for the road shader: march the reflected ray through last frame's picture.
export const SSR_GLSL=`
uniform sampler2D tHist;uniform mat4 uHistVP;uniform float uSSR,uFrame,uTime;
vec4 traceSSR(vec3 P,vec3 R,float rough){
 if(uSSR<=0.)return vec4(0.);
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.06711056,.00583715))));
 float stp=.35,t=.25+stp*j;vec2 uv=vec2(0.);bool hit=false;
 for(int i=0;i<30;i++){
  vec4 c=uHistVP*vec4(P+R*t,1.);if(c.w<.1)break;
  uv=c.xy/c.w*.5+.5;if(uv.x<0.||uv.x>1.||uv.y>1.||uv.y<0.)break;
  float d=textureLod(tHist,uv,0.).a;
  if(c.w>d+.04){
   if(c.w-d>stp*2.+1.2){t+=stp;stp*=1.2;continue;}                // passed behind something thin
   float a=t-stp,b=t;for(int k=0;k<5;k++){float m=(a+b)*.5;vec4 q=uHistVP*vec4(P+R*m,1.);vec2 w=q.xy/q.w*.5+.5;if(q.w>textureLod(tHist,w,0.).a+.02)b=m;else a=m;uv=w;}
   hit=true;break;
  }
  t+=stp;stp*=1.2;
 }
 if(!hit)return vec4(0.);
 vec2 e=smoothstep(vec2(0.),vec2(.07,.05),uv)*smoothstep(vec2(0.),vec2(.09,.13),1.-uv);
 vec3 c=textureLod(tHist,uv,clamp(rough*9.,0.,5.)).rgb;
 return vec4(min(c,vec3(16.)),e.x*e.y*uSSR*(1.-smoothstep(.34,.5,rough)));
}`


// Road markings: thermoplastic paint with worn, chipped patches; glossy when wet.
export function lineMaterial(){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,side:T.DoubleSide})
 const wet=m.userData.wet={value:0}
 m.onBeforeCompile=sh=>{
  sh.uniforms.uLW=wet
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vLw;').replace('#include <begin_vertex>','#include <begin_vertex>\nvLw=(modelMatrix*vec4(position,1.)).xyz;')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vLw;uniform float uLW;
float lh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ln(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lh(i),lh(i+vec2(1,0)),f.x),mix(lh(i+vec2(0,1)),lh(i+vec2(1,1)),f.x),f.y);}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
 float lw=ln(vLw.xz*9.)*.5+ln(vLw.xz*31.)*.5,lb=ln(vLw.xz*.7);
 diffuseColor.rgb=mix(diffuseColor.rgb*(.74+.2*lb),vec3(.05,.052,.056),smoothstep(.76,.86,lw+lb*.14)*.7);
 diffuseColor.rgb*=mix(1.,.72,uLW);`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.3,uLW);')
 }
 m.customProgramCacheKey=()=>'rl-line'
 return m
}

// Verge grass: one wide card of individual blades, drawn at load time.
export function tufts(){
 const c=document.createElement('canvas');c.width=512;c.height=160
 const g=c.getContext('2d');let s=90211;const r=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 g.lineCap='round'
 for(let i=0;i<420;i++){
  const clump=.35+.65*Math.abs(Math.sin(i*.37)*Math.cos(i*.11)),x=10+r()*492,h=(26+r()*112)*clump*Math.min(1,Math.min(x,512-x)/60+.25),b=(r()-.5)*44,t=r()
  const col=t<.7?[58+r()*28,82+r()*30,36+r()*14]:t<.93?[92+r()*28,104+r()*24,54+r()*18]:[136+r()*28,126+r()*22,84+r()*18]
  for(let k=0;k<5;k++){const a=k/5,e=(k+1)/5,f=.5+.6*e;g.strokeStyle=`rgb(${col[0]*f|0},${col[1]*f|0},${col[2]*f|0})`;g.lineWidth=3.6*(1-a*.75)
   g.beginPath();g.moveTo(x+b*a*a,160-h*a);g.lineTo(x+b*e*e,160-h*e);g.stroke()}
 }
 return c
}
