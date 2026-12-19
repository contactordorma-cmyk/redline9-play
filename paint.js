// Physically based upgrade for the player car (3D renderer on a real GPU).
//  - Crease-aware, angle-weighted normals: removes polygon faceting on curved
//    panels while keeping deliberate panel creases sharp.
//  - Multi-layer automotive paint: MeshPhysicalMaterial base + clearcoat, with a
//    procedural metallic-flake layer under the clear (fades out before it can alias).
//  - Rims: radial (machined) anisotropic highlights from a baked per-vertex brush direction.
//  - Brake rotors: drilled/vented face, machined rings, thermal glow from a braking-energy model.
//  - Glass, tyres, carbon, calipers: calibrated dielectric / rubber / clearcoat responses.
//  - Contact shadow: soft footprint plus dark tyre-contact lobes built from the real wheel positions.
import * as T from './lib/three.module.min.js'

// Turned on by World when the physically based path is active (never on software GL).
export const look={enabled:false}

// Compose several onBeforeCompile hooks on one material (wraps, zones and livery use this too).
export function addHook(mat,key,fn){
 const hooks=mat.userData.hooks??=[]
 const found=hooks.find(h=>h.key===key)
 if(found)found.fn=fn;else hooks.push({key,fn})
 mat.onBeforeCompile=(sh,r)=>{for(const h of hooks)h.fn(sh,r)}
 mat.customProgramCacheKey=()=>hooks.map(h=>h.key).join('|')
 mat.needsUpdate=true
}

// ---------------------------------------------------------------- normals
// Each triangle corner receives the angle-weighted average of the face normals around the
// same position whose orientation is within creaseDeg of its own face. Positions are matched
// on a 0.1 mm grid so separately modelled but touching panels blend across their seam.
export function creased(geometry,creaseDeg=38){
 const g=geometry.index?geometry.toNonIndexed():geometry.clone()
 const p=g.attributes.position.array,n=p.length/3,tris=n/3,limit=Math.cos(creaseDeg*Math.PI/180)
 const fn=new Float32Array(n*3),w=new Float32Array(n)
 for(let t=0;t<tris;t++){
  const a=t*9,b=a+3,c=a+6
  const abx=p[b]-p[a],aby=p[b+1]-p[a+1],abz=p[b+2]-p[a+2],acx=p[c]-p[a],acy=p[c+1]-p[a+1],acz=p[c+2]-p[a+2]
  let nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx
  const l=Math.hypot(nx,ny,nz)
  if(l<1e-14)continue
  nx/=l;ny/=l;nz/=l
  for(let k=0;k<3;k++){fn[a+k*3]=nx;fn[a+k*3+1]=ny;fn[a+k*3+2]=nz}
  // corner angles
  const ang=(o,u,v)=>{
   const ux=p[u]-p[o],uy=p[u+1]-p[o+1],uz=p[u+2]-p[o+2],vx=p[v]-p[o],vy=p[v+1]-p[o+1],vz=p[v+2]-p[o+2]
   const d=(ux*vx+uy*vy+uz*vz)/(Math.hypot(ux,uy,uz)*Math.hypot(vx,vy,vz)+1e-20)
   return Math.acos(Math.max(-1,Math.min(1,d)))
  }
  w[t*3]=ang(a,b,c);w[t*3+1]=ang(b,a,c);w[t*3+2]=ang(c,a,b)
 }
 const groups=new Map()
 for(let i=0;i<n;i++){
  const k=Math.round(p[i*3]*1e4)+','+Math.round(p[i*3+1]*1e4)+','+Math.round(p[i*3+2]*1e4)
  let list=groups.get(k);if(!list)groups.set(k,list=[]);list.push(i)
 }
 const out=new Float32Array(n*3)
 for(const list of groups.values()){
  for(const i of list){
   const ix=fn[i*3],iy=fn[i*3+1],iz=fn[i*3+2]
   let sx=0,sy=0,sz=0
   for(const j of list){
    const jx=fn[j*3],jy=fn[j*3+1],jz=fn[j*3+2]
    if(ix*jx+iy*jy+iz*jz>=limit){sx+=jx*w[j];sy+=jy*w[j];sz+=jz*w[j]}
   }
   const l=Math.hypot(sx,sy,sz)
   if(l>1e-12){out[i*3]=sx/l;out[i*3+1]=sy/l;out[i*3+2]=sz/l}
   else{out[i*3]=ix;out[i*3+1]=iy;out[i*3+2]=iz||1}
  }
 }
 g.setAttribute('normal',new T.BufferAttribute(out,3))
 g.deleteAttribute('tangent')
 return g
}

// ---------------------------------------------------------------- shared GLSL
const HASH=`
vec3 rlHash3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}`

function flakeHook(mat,scale,amount){
 mat.userData.flake={uFlakeScale:{value:scale},uFlake:{value:amount}}
 addHook(mat,'rl-flake',sh=>{
  Object.assign(sh.uniforms,mat.userData.flake)
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFlakeP;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvFlakeP=position;')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vFlakeP;uniform float uFlakeScale;uniform float uFlake;'+HASH)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 {
  // Metallic flake: each ~1 mm cell tilts the BASE-layer normal (the clearcoat keeps the
  // smooth geometric normal), so sparkle sits under a glassy clear. Faded out once a cell
  // is smaller than a pixel, which keeps distant paint stable instead of shimmering.
  vec3 fp=vFlakeP*uFlakeScale;vec3 fw=fwidth(fp);
  float fade=1.-smoothstep(.22,.85,max(fw.x,max(fw.y,fw.z)));
  vec3 rnd=rlHash3(floor(fp))*2.-1.;
  normal=normalize(normal+rnd*uFlake*fade);
 }`)
 })
}

// Machined, concentric brushing on anything that spins with a wheel.
function brushHook(mat){
 addHook(mat,'rl-brush',sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 aBrush;varying vec3 vBrush;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvBrush=mat3(modelViewMatrix)*aBrush; // normalised per fragment: axle vertices carry a zero direction')
  // The anisotropy frame lives inside the lights_physical_fragment chunk: expand it and swap
  // the UV-derived tangent for the circumferential one (works on meshes without UVs too).
  const chunk=T.ShaderChunk.lights_physical_fragment.replace(/material\.anisotropyT = [^;]+;\s*material\.anisotropyB = [^;]+;/,
    `vec3 rlT=vBrush-dot(vBrush,normal)*normal;
	if(dot(rlT,rlT)<1e-10)rlT=abs(normal.y)<.9?cross(normal,vec3(0.,1.,0.)):cross(normal,vec3(1.,0.,0.));
	material.anisotropyT=normalize(rlT);
	material.anisotropyB=cross(normal,material.anisotropyT);`)
  if(chunk===T.ShaderChunk.lights_physical_fragment)console.warn('paint.js: anisotropy chunk not patched')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vBrush;')
   .replace('#include <lights_physical_fragment>',chunk)
 })
}

function rotorHook(mat,heat){
 mat.userData.heat=heat
 addHook(mat,'rl-rotor',sh=>{
  sh.uniforms.uHeat=heat;sh.uniforms.uRotorR=mat.userData.rotorR
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 aWheel;varying vec3 vWheel;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvWheel=aWheel;')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWheel;uniform float uHeat;uniform float uRotorR;'+HASH)
   .replace('#include <color_fragment>',`#include <color_fragment>
 float rlR=length(vWheel.yz)/uRotorR,rlA=atan(vWheel.z,vWheel.y);
 // three staggered rows of cross-drilled holes on the friction ring
 float rlHole=0.;
 for(int k=0;k<3;k++){
  float rr=.62+.12*float(k),n=30.;
  float a=rlA*n/6.2832+float(k)*.33;
  vec2 q=vec2((fract(a)-.5)*6.2832*rr/n,rlR-rr)*uRotorR;
  rlHole=max(rlHole,1.-smoothstep(.0045,.0062,length(q)));
 }
 float rlRing=smoothstep(.5,.56,rlR)*(1.-smoothstep(.97,1.,rlR));
 rlHole*=rlRing;
 diffuseColor.rgb*=mix(1.,.06,rlHole);
 diffuseColor.rgb*=.92+.08*sin(rlR*uRotorR*2400.);`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
 {
  // Thermal glow: blackbody-like ramp, hottest on the friction ring, dark in the holes.
  float h=clamp(uHeat,0.,1.3);
  // ~550 °C dull cherry → ~800 °C orange → ~950 °C yellow-orange (iron rotor colour temperature)
  vec3 bb=mix(vec3(.42,.025,.003),vec3(1.,.24,.025),smoothstep(.5,1.,h));
  bb=mix(bb,vec3(1.,.5,.13),smoothstep(1.05,1.3,h));
  totalEmissiveRadiance+=bb*pow(max(h-.3,0.),1.8)*2.4*rlRing*(1.-rlHole*.85);
 }`)
 })
}

// ---------------------------------------------------------------- contact shadow
function contactShadow(spec,wheels,root){
 const W=spec.width*1.32,L=spec.length*1.18,cw=256,ch=Math.round(256*L/W)
 const c=document.createElement('canvas');c.width=cw;c.height=ch
 const g=c.getContext('2d')
 // alphaMap samples the green channel: draw white-on-black, intensity = occlusion
 g.fillStyle='#000';g.fillRect(0,0,cw,ch)
 const toPx=(x,z)=>[(x/W+.5)*cw,(z/L+.5)*ch]
 // soft umbra under the floor pan
 g.filter='blur(14px)';g.fillStyle='rgba(255,255,255,.62)'
 const [x0,z0]=toPx(-spec.width*.43,-spec.length*.44),[x1,z1]=toPx(spec.width*.43,spec.length*.44)
 g.beginPath();g.roundRect(x0,z0,x1-x0,z1-z0,26);g.fill()
 g.filter='blur(5px)';g.fillStyle='rgba(255,255,255,.5)'
 g.beginPath();g.roundRect(x0+10,z0+14,x1-x0-20,z1-z0-28,18);g.fill()
 // tyre contact patches: the darkest, tightest occlusion
 root.updateWorldMatrix(true,true)
 const inv=root.matrixWorld.clone().invert(),v=new T.Vector3()
 for(const w of wheels){
  w.getWorldPosition(v).applyMatrix4(inv)
  const [px,pz]=toPx(v.x,v.z),rw=cw*.13*spec.wheel/.35,rl=ch*.07
  g.filter='blur(6px)';g.fillStyle='rgba(255,255,255,.9)'
  g.beginPath();g.ellipse(px,pz,rw*.62,rl*.9,0,0,Math.PI*2);g.fill()
  g.filter='blur(2px)';g.fillStyle='rgba(255,255,255,.95)'
  g.beginPath();g.ellipse(px,pz,rw*.42,rl*.5,0,0,Math.PI*2);g.fill()
 }
 const map=new T.CanvasTexture(c)
 const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,color:0x000000,opacity:1,polygonOffset:true,polygonOffsetFactor:-2})
 // use the canvas alpha only
 map.colorSpace=T.NoColorSpace
 mat.alphaMap=map;mat.map=null
 const m=new T.Mesh(new T.PlaneGeometry(W,L),mat);m.rotation.x=-Math.PI/2;m.position.y=.018;m.renderOrder=1;m.name='contact'
 return m
}

// ---------------------------------------------------------------- upgrade
const isWheelChild=(o,wheels)=>{for(let p=o;p;p=p.parent)if(wheels.includes(p))return p;return null}

// Called before cars.js merges meshes by material: gives the rotors their own materials.
export function prepareRotors(src,wheels){
 const rotor={front:null,rear:null}
 src.traverse(o=>{
  if(!o.isMesh||Array.isArray(o.material))return
  const w=isWheelChild(o,wheels);if(!w)return
  const n=o.name,m=o.material.name||''
  if(/^Disc[._]?\d*$|brake ?disc/i.test(n)||/brake steel|rotor/i.test(m)){
   const k=/front/.test(w.name)?'front':'rear'
   rotor[k]??=new T.MeshPhysicalMaterial({name:'rl rotor '+k,color:0x6f7276,metalness:.92,roughness:.34,anisotropy:.75,envMapIntensity:.9})
   o.material=rotor[k];o.userData.rotor=k
  }
 })
 return rotor
}

export function upgrade(api,spec,wheels,rotors){
 const root=api.root,swap=new Map(),heat={front:{value:0},rear:{value:0}}
 const phys=(m,extra)=>{
  if(swap.has(m))return swap.get(m)
  const p=new T.MeshPhysicalMaterial({name:m.name,color:m.color?.clone(),map:m.map,metalness:m.metalness,roughness:m.roughness,
   emissive:m.emissive?.clone(),emissiveIntensity:m.emissiveIntensity,emissiveMap:m.emissiveMap,normalMap:m.normalMap,
   side:m.side,transparent:m.transparent,opacity:m.opacity,envMapIntensity:m.envMapIntensity??1})
  // Keep everything else an authored (glTF) material brings: its other texture maps and,
  // for KHR_materials_* sources, the physical layers. The upgrade's own values go on top.
  for(const k of ['roughnessMap','metalnessMap','aoMap','alphaMap'])if(m[k])p[k]=m[k]
  if(m.aoMap)p.aoMapIntensity=m.aoMapIntensity
  if(m.normalMap&&m.normalScale)p.normalScale.copy(m.normalScale)
  if(m.alphaTest)p.alphaTest=m.alphaTest
  if(m.isMeshPhysicalMaterial){
   for(const k of ['clearcoat','clearcoatRoughness','ior','specularIntensity','sheen','sheenRoughness','transmission','thickness'])p[k]=m[k]
   p.specularColor.copy(m.specularColor);p.sheenColor.copy(m.sheenColor)
   for(const k of ['clearcoatMap','clearcoatNormalMap','clearcoatRoughnessMap','specularIntensityMap','specularColorMap','transmissionMap'])if(m[k])p[k]=m[k]
  }
  p.setValues(extra||{})
  swap.set(m,p);return p
 }
 root.updateWorldMatrix(true,true)
 const paintSet=new Set(api.paint)
 const tmp=new T.Vector3(),q=new T.Matrix4()
 root.traverse(o=>{
  if(!o.isMesh||Array.isArray(o.material)||o.name==='contact')return
  const m=o.material,name=m.name||'',wheel=isWheelChild(o,wheels)
  const tris=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3
  // Authored models (api.hq) keep their own normals; the procedural ones are re-smoothed.
  if((!api.hq||look.recrease)&&o.geometry.attributes.normal&&tris>=8&&!o.isSprite)o.geometry=creased(o.geometry,wheel?30:(api.hq?32:38))
  // wheel-space data for brushed metal and rotor patterns
  if(wheel){
   const toWheel=q.copy(wheel.matrixWorld).invert().multiply(o.matrixWorld)
   const back=new T.Matrix3().setFromMatrix4(toWheel).invert()
   const pos=o.geometry.attributes.position,n=pos.count,brush=new Float32Array(n*3),wp=new Float32Array(n*3)
   for(let i=0;i<n;i++){
    tmp.fromBufferAttribute(pos,i).applyMatrix4(toWheel)
    wp[i*3]=tmp.x;wp[i*3+1]=tmp.y;wp[i*3+2]=tmp.z
    // circumferential direction around the axle (wheel-local x), back in object space
    tmp.set(0,-tmp.z,tmp.y).applyMatrix3(back).normalize()
    brush[i*3]=tmp.x;brush[i*3+1]=tmp.y;brush[i*3+2]=tmp.z
   }
   o.geometry.setAttribute('aBrush',new T.BufferAttribute(brush,3))
   o.geometry.setAttribute('aWheel',new T.BufferAttribute(wp,3))
   if(m.name?.startsWith('rl rotor')){
    let r=0;for(let i=0;i<n;i++)r=Math.max(r,Math.hypot(wp[i*3+1],wp[i*3+2]))
    m.userData.rotorR??={value:0};m.userData.rotorR.value=Math.max(m.userData.rotorR.value,r)
   }
  }
  let next=m
  if(paintSet.has(m)){
   next=phys(m,{clearcoat:1,clearcoatRoughness:.035,roughness:Math.max(.26,m.roughness),metalness:Math.max(.42,m.metalness),envMapIntensity:1})
   if(!next.userData.flake)flakeHook(next,1050,.2)
  }else if(/carbon/i.test(name)){
   next=phys(m,{clearcoat:.95,clearcoatRoughness:.05,envMapIntensity:1})
  }else if(api.hq&&/glazing/i.test(name)){
   // Windows of an authored model: keep its transparency (and the cabin behind it), tint it.
   const see=m.transparent&&m.opacity<.95
   next=phys(m,{color:see?(m.color?.clone()||new T.Color()).lerp(new T.Color(0x0b1219),.6):new T.Color(0x0b1219),metalness:0,roughness:.02,ior:1.52,
    specularIntensity:1,envMapIntensity:1.45,clearcoat:0,transparent:see,opacity:see?Math.max(.42,m.opacity):1,depthWrite:!see})
  }else if(api.hq&&/glass|lens|cover/i.test(name)){
   // lamp lenses: clear, glossy, still see-through
   next=phys(m,{metalness:0,roughness:.03,ior:1.5,specularIntensity:1,envMapIntensity:1.2})
  }else if(/glazing|glass/i.test(name)&&!/lamp|light/i.test(name)){
   next=phys(m,{color:new T.Color(0x0b1219),metalness:0,roughness:.025,ior:1.52,specularIntensity:1,envMapIntensity:1.45,clearcoat:0})
  }else if(/rubber|tire|tyre/i.test(name)){
   next=phys(m,{color:(m.color?.clone()||new T.Color()).lerp(new T.Color(0x1a1a1c),.5),metalness:0,roughness:.9,specularIntensity:.35,envMapIntensity:.5})
  }else if(/caliper/i.test(name)||/caliper/i.test(o.name)){
   next=phys(m,{clearcoat:.8,clearcoatRoughness:.08,roughness:Math.min(.4,m.roughness)})
  }else if(name.startsWith('rl rotor')){
   next=m;if(!m.userData.heat){m.userData.rotorR??={value:.18};rotorHook(m,heat[name.endsWith('front')?'front':'rear']);brushHook(m)}
  }else if(wheel&&(m.metalness>.35||/magnesium|titanium|forged|alloy|rim|spoke|chrome/i.test(name))){
   next=phys(m,{anisotropy:.6,roughness:Math.max(.22,m.roughness),metalness:Math.max(.85,m.metalness),envMapIntensity:1.1})
   if(!next.userData.hooks?.some(h=>h.key==='rl-brush'))brushHook(next)
  }else if(/chrome|titanium|steel|exhaust|tailpipe/i.test(name)){
   next=phys(m,{metalness:1,roughness:Math.max(.12,m.roughness),envMapIntensity:1.1})
  }
  if(next!==m)o.material=next
 })
 api.paint=api.paint.map(m=>swap.get(m)||m)
 // replace the generic blurred rectangle with a footprint built from this car's wheels
 const old=root.getObjectByName('contact');if(old)old.removeFromParent()
 root.add(contactShadow(spec,wheels,root))
 let last=null
 api.tick=d=>{
  // Studio/showroom poses pass partial telemetry: treat missing fields as a parked car.
  const time=+d.time||0,speed=+d.speed||0
  const dt=last==null?0:Math.min(.1,Math.max(0,time-last));last=time
  // Braking energy heats the rotors (front-biased); convection cools them faster with speed.
  const decel=d.braking?Math.max(0,-(+d.surge||0))+(d.handbrake?3:0):0
  const input=speed*decel/1500   // one 250→0 km/h stop ≈ faint glow; repeated hard stops build to orange
  for(const [k,bias] of [['front',1],['rear',.62]]){
   const h=heat[k];h.value+=dt*(input*bias-h.value*(.07+speed*.0035))
   h.value=Math.max(0,Math.min(1.3,h.value))
  }
 }
 api.heat=heat
 return api
}
