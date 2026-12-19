// Redline Nine — rain beading on the player's paint.
// Adds a layer of water beads to the clear coat of every body-paint material (the ones paint.js
// gives a metallic flake), on top of its existing hooks. The beads are a height field over the car's
// own (object-space) surface, so they stay put on the panels as the car moves, and are turned into a
// clear-coat normal with screen-space derivatives (no UVs needed). Reflections break up over each
// bead, exactly where real water sits on a waxed car. uWet fades in with the rain and dries slowly.
import {addHook} from './paint.js?v=2'
export const wet={value:0}
const GLSL=`
float rlWetHash(vec3 p){return fract(sin(dot(p,vec3(17.13,91.71,45.37)))*43758.5453);}
float rlBeads(vec3 p){
 float h=0.;
 for(int i=0;i<2;i++){
  vec3 q=floor(p+vec3(float(i)*.5));
  float r=rlWetHash(q),rad=.16+.26*fract(r*7.13);
  vec3 o=vec3(fract(r*13.7),fract(r*29.3),fract(r*51.1))*.6+.2;
  float d=length(fract(p+vec3(float(i)*.5))-o);
  h=max(h,step(.5,fract(r*3.7))*max(0.,1.-d*d/(rad*rad))*rad);
 }
 return h;
}
vec3 rlWetNormal(vec3 n,vec3 surf){
 vec3 sx=dFdx(surf),sy=dFdy(surf);
 float h=rlBeads(vRlWetP*72.);
 vec2 dh=vec2(dFdx(h),dFdy(h));
 float fade=1.-smoothstep(.15,.6,length(fwidth(vRlWetP*72.)));
 vec3 r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1);
 vec3 g=sign(det)*(dh.x*r1+dh.y*r2)*uRlWet*fade*.75;
 return normalize(abs(det)*n-g);
}`
export function wetPaint(root){
 root.traverse(o=>{
  if(!o.isMesh)return
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m?.userData?.flake||m.userData.rlWet)continue
   m.userData.rlWet=true
   addHook(m,'rl-wet',sh=>{
    sh.uniforms.uRlWet=wet
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRlWetP;')
     .replace('#include <begin_vertex>','#include <begin_vertex>\nvRlWetP=position;')
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRlWetP;uniform float uRlWet;'+GLSL)
     .replace('#include <clearcoat_normal_fragment_maps>','#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nif(uRlWet>.01)clearcoatNormal=rlWetNormal(clearcoatNormal,-vViewPosition);\n#endif')
   })
  }
 })
}
