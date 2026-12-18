// PBR asphalt for the 3D road.
// The colour texture (environment.js) stays as is. This adds, derived from it at load time:
//  • a tangent-space normal map (aggregate relief from the texture's luminance),
//  • a roughness map (polished rubbered-in wheel lines, slightly damp gutters),
// and a shader layer that works in road coordinates (u across, v·8 = metres along the route):
//  • large-scale wear and patch variation so the 8 m texture repeat never reads as a tile,
//  • procedural skid / launch marks (pairs of tyre streaks, a few per kilometre, some curving),
//  • darker, glossier damp edges along both gutters,
//  • rain (mat.userData.wet.value 0..1, driven by atmos.js): darker soaked binder, near-mirror standing
//    water in the wheel ruts, gutters and low patches, flattened relief under the water film.
import * as T from './lib/three.module.min.js'

const ROAD_W=13.7,REPEAT_M=8   // the road strip spans ±6.85 m and its texture repeats every 8 m (scenery.js)

function maps(canvas){
 const w=canvas.width,h=canvas.height
 const src=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data
 const lum=new Float32Array(w*h)
 for(let i=0,j=0;i<lum.length;i++,j+=4)lum[i]=(src[j]*.2126+src[j+1]*.7152+src[j+2]*.0722)/255
 let mean=0;for(const v of lum)mean+=v;mean/=lum.length
 const normal=new Uint8Array(w*h*4),rough=new Uint8Array(w*h*4)
 const at=(x,y)=>lum[((y+h)%h)*w+((x+w)%w)]
 // lane wheel-line centres in pixels (same positions environment.js darkens)
 const lines=[-4.62,-3.04,-.79,.79,3.04,4.62].map(l=>w/2+w*l/13.6)
 const strength=3.2
 // roughness offsets that depend only on the column: polished wheel lines and damp gutters
 const column=new Float32Array(w)
 for(let x=0;x<w;x++){
  let track=0;for(const c of lines){const d=(x-c)/52;track=Math.max(track,Math.exp(-d*d))}
  const u=x/w,edge=Math.max(1-u/.055,(u-.945)/.055,0)
  column[x]=-.17*track-.3*edge
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,o=i*4
  // Sobel gradient of the luminance "height"
  const gx=(at(x+1,y-1)+2*at(x+1,y)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x-1,y)+at(x-1,y+1))
  const gy=(at(x-1,y+1)+2*at(x,y+1)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x,y-1)+at(x+1,y-1))
  let nx=-gx*strength,ny=gy*strength,nz=1;const l=Math.hypot(nx,ny,nz);nx/=l;ny/=l;nz/=l
  normal[o]=(nx*.5+.5)*255;normal[o+1]=(ny*.5+.5)*255;normal[o+2]=(nz*.5+.5)*255;normal[o+3]=255
  // roughness: bright aggregate tips are worn smooth, binder pockets stay rough
  const r=.84-(lum[i]-mean)*.55+column[x]
  rough[o+1]=Math.max(.08,Math.min(1,r))*255;rough[o]=rough[o+2]=0;rough[o+3]=255
 }
 const tex=data=>{
  const t=new T.DataTexture(data,w,h,T.RGBAFormat)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.generateMipmaps=true
  t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.colorSpace=T.NoColorSpace;t.needsUpdate=true
  return t
 }
 return {normal:tex(normal),rough:tex(rough)}
}

const NOISE=`
float rlh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float rlv(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(rlh(i),rlh(i+vec2(1,0)),f.x),mix(rlh(i+vec2(0,1)),rlh(i+vec2(1,1)),f.x),f.y);}
float rlfbm(vec2 p){return rlv(p)*.55+rlv(p*2.13+7.1)*.3+rlv(p*4.71+3.3)*.15;}
// one pair of tyre streaks per 70 m cell (about 40% of cells), length 12–45 m, optional curve
float rlSkid(float x,float s){
 float cell=floor(s/70.),r=rlh(vec2(cell,3.7));
 if(r>.42)return 0.;
 float s0=cell*70.+rlh(vec2(cell,1.3))*30.,len=12.+rlh(vec2(cell,5.9))*33.;
 float t=(s-s0)/len;if(t<0.||t>1.)return 0.;
 float lane=(floor(rlh(vec2(cell,8.1))*4.)-1.5)*3.4;
 float bend=(rlh(vec2(cell,2.2))-.5)*1.6*t*t;
 float c=lane+bend,track=.78+rlh(vec2(cell,4.4))*.08;
 float w=.11+.05*rlh(vec2(cell,6.6));
 float a=max(1.-smoothstep(w*.55,w,abs(x-c-track)),1.-smoothstep(w*.55,w,abs(x-c+track)));
 // heavy at the start (launch / lock-up), feathering out, with rubber breakup along the streak
 float fade=smoothstep(0.,.04,t)*(1.-smoothstep(.45,1.,t))*(.55+.45*rlv(vec2(s*1.7,x*3.)));
 return a*fade*(.55+.45*r/.42);
}`

export function upgradeRoad(mat,canvas){
 if(!mat?.isMeshStandardMaterial)return
 const m=maps(canvas)
 mat.normalMap=m.normal;mat.normalScale=new T.Vector2(.55,.55)
 mat.roughnessMap=m.rough;mat.roughness=1
 const wet=mat.userData.wet={value:0}
 mat.onBeforeCompile=sh=>{
  sh.uniforms.rlWet=wet
  sh.fragmentShader=sh.fragmentShader
   .replace('#include <common>','#include <common>\nuniform float rlWet;\n'+NOISE)
   .replace('#include <map_fragment>',`#include <map_fragment>
 float rlX=(vMapUv.x-.5)*${ROAD_W.toFixed(2)},rlS=vMapUv.y*${REPEAT_M.toFixed(1)};
 float rlBig=rlfbm(vec2(rlX*.16,rlS*.035));
 float rlPatch=smoothstep(.62,.7,rlv(vec2(rlX*.09+11.,rlS*.012)));      // resurfaced patches: darker, smoother binder
 float rlSk=rlSkid(rlX,rlS);
 float rlEdge=smoothstep(5.6,6.7,abs(rlX));   // gutters
 diffuseColor.rgb*=(.9+.2*rlBig)*(1.-.22*rlPatch)*(1.-.42*rlSk)*(1.-.18*rlEdge);
 float rlRut=0.;for(int i=0;i<4;i++){float c=(float(i)-1.5)*3.4;rlRut=max(rlRut,exp(-pow((abs(rlX-c)-.8)/.28,2.)));}
 float rlPud=rlWet*clamp(smoothstep(.5,.66,rlfbm(vec2(rlX*.42,rlS*.07))+.22*rlRut+.3*rlEdge+.12*rlPatch)+.35*rlEdge,0.,1.);
 diffuseColor.rgb*=mix(1.,.56,rlWet)*(1.-.25*rlPud);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 roughnessFactor=clamp(roughnessFactor+(rlBig-.5)*.14-.12*rlPatch-.22*rlSk-.1*rlEdge,.12,1.);
 roughnessFactor=mix(roughnessFactor,mix(.3,.045,rlPud),rlWet);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 normal=normalize(mix(normal,nonPerturbedNormal,rlPud*.9));
 #ifdef USE_FOG
 // standing water mirrors the bright horizon at grazing angles (the probe's horizon is mostly trees and rock)
 totalEmissiveRadiance+=fogColor*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.)*(rlPud*.6+rlWet*.12);
 #endif`)
 }
 mat.customProgramCacheKey=()=>'rl-asphalt-2'
 mat.needsUpdate=true
}
