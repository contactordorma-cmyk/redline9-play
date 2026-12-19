// Garage 2.0 renderer: puts a build (shop.js schema) on a player car from cars.js
// playerModel(). Used by the workshop preview and by the car you drive.
//
// applyBuild(car, build, id, {detail}) can be called any number of times with different
// builds; everything is reversible (originals are snapshotted on first use). The first call
// also wraps car.update so that stance (ride height, rake, camber, track), air suspension,
// underglow, wraps and livery follow the driving pose every frame.
//
// Wheels: every wheel pivot keeps its place in the model; its factory children move into a
// 'spinner' so the pivot becomes a hub that steers and cambers without wobbling while the
// wheel spins inside it. Aftermarket wheels (wheels.js) are built to keep the factory rolling
// radius, so the tyre never grows into the arch; ride height lowers the body while the hubs
// are compensated, so the tyres stay on the ground.
import * as T from './lib/three.module.min.js'
import {addHook} from './paint.js?v=2'
import {buildWheel,buildBrake,WHEEL_FINISHES} from './wheels.js?v=1'
import {applyWrap,installWraps,updateWraps} from './wraps.js?v=1'
import {applyLivery,updateLivery} from './livery.js?v=1'
import {FITMENT,normalize,limits} from './shop.js?v=2'
import {bodyParts} from './catalog.js?v=1'
import {specs} from './power.js?v=10'

const IN=.0254,DEG=Math.PI/180
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const ST=new WeakMap()
const RE={
 tyre:/tire|tyre|rubber|pneu|protecor|tirebump/i,
 brake:/rotor|disc|brake|caliper|callip|plaquette/i,
 caliper:/caliper|callip/i,
 glass:/glazing|window|windscreen|windshield/i,
 lamp:/lamp|light|led|lens|indicator|signal|turnlight/i,
 head:/^headlamp$|^led white$|hdlightslens|headlight_glass|lamp housing/i,
 tail:/tail|rear ?light|r_glass|redglass|rearlight|smoked rear|ruby red/i,
 chrome:/chrome|^silver$|silver_d|alumin|polished|car_chrome|^metal$|brushed titanium/i,
 exhaust:/exhaust|tailpipe/i,
 grille:/grille|radiator|honeycomb|fence|^mesh/i,
 plate:/plate(?!_)/i
}
// Wrap ids that implement the premium paint finishes.
const FINISH_WRAP={brushed:'brushed-alu',chrome:'chrome',shift:'colour-shift',gold:'gold-chrome',rosegold:'rose-gold',carbon:'carbon'}
const FIN={
 gloss:{metalness:.05,roughness:.3,clearcoat:1,clearcoatRoughness:.03,flake:0},
 metallic:{metalness:.6,roughness:.34,clearcoat:1,clearcoatRoughness:.03,flake:.3},
 satin:{metalness:.35,roughness:.5,clearcoat:.5,clearcoatRoughness:.42,flake:.06},
 matte:{metalness:.12,roughness:.82,clearcoat:.0001,clearcoatRoughness:.6,flake:0},
 pearl:{metalness:.32,roughness:.3,clearcoat:1,clearcoatRoughness:.03,flake:.18,pearl:true}
}

// ------------------------------------------------------------------ shared materials and textures
let carbonTex
function carbonTexture(){
 if(carbonTex)return carbonTex
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d')
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const axis=((Math.floor(x/8)+Math.floor(y/8))%4)<2,a=axis?x:y,b=axis?y:x
  const t=Math.round((axis?62:40)+Math.sin(a*.39)*8+Math.sin(b*3)*3)
  g.fillStyle=`rgb(${t},${t},${t+4})`;g.fillRect(x,y,1,1)
 }
 carbonTex=new T.CanvasTexture(c);carbonTex.wrapS=carbonTex.wrapT=T.RepeatWrapping;carbonTex.colorSpace=T.SRGBColorSpace;carbonTex.anisotropy=4
 return carbonTex
}
const MATS={}
const mat=(k,f)=>MATS[k]??=f()
const carbonMat=()=>mat('carbon',()=>new T.MeshPhysicalMaterial({name:'mod carbon',map:carbonTexture(),metalness:.25,roughness:.34,clearcoat:1,clearcoatRoughness:.04,side:T.DoubleSide}))
const blackMat=()=>mat('black',()=>new T.MeshPhysicalMaterial({name:'mod gloss black',color:0x08090a,metalness:.1,roughness:.3,clearcoat:.8,clearcoatRoughness:.06,side:T.DoubleSide}))
const darkMat=()=>mat('dark',()=>new T.MeshStandardMaterial({name:'mod dark',color:0x050506,roughness:.85,side:T.DoubleSide}))
const steelMat=()=>mat('steel',()=>new T.MeshPhysicalMaterial({name:'mod steel',color:0xcfd3d8,metalness:1,roughness:.18}))
const burntMat=()=>mat('burnt',()=>new T.MeshPhysicalMaterial({name:'mod burnt ti',color:0xa79a8c,metalness:1,roughness:.22,iridescence:1,iridescenceIOR:1.9,iridescenceThicknessRange:[240,820]}))
const rivetMat=()=>mat('rivet',()=>new T.MeshStandardMaterial({name:'mod rivet',color:0xb9bec4,metalness:1,roughness:.25}))
let glowTex
function glowTexture(){
 if(glowTex)return glowTex
 const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d')
 const gr=g.createLinearGradient(0,0,64,0);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=gr;g.fillRect(0,0,64,256)
 g.globalCompositeOperation='destination-in'
 const v=g.createLinearGradient(0,0,0,256);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(.18,'rgba(0,0,0,1)');v.addColorStop(.82,'rgba(0,0,0,1)');v.addColorStop(1,'rgba(0,0,0,0)')
 g.fillStyle=v;g.fillRect(0,0,64,256)
 return glowTex=new T.CanvasTexture(c)
}
// Projected UVs (metres) so carbon weave and paint flake read at a real scale on any part.
function uvs(geo,k=6.1){
 const p=geo.attributes.position,uv=new Float32Array(p.count*2)
 for(let i=0;i<p.count;i++){uv[i*2]=(p.getX(i)+.78*p.getY(i))*k;uv[i*2+1]=(p.getZ(i)+.43*p.getY(i))*k}
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));return geo
}

// ------------------------------------------------------------------ snapshot / restore
const PROPS=['roughness','metalness','clearcoat','clearcoatRoughness','opacity','transparent','depthWrite','emissiveIntensity','iridescence','iridescenceIOR','sheen','sheenRoughness','envMapIntensity','visible']
function snap(s,m){
 if(!m||s.orig.has(m))return
 const o={}
 for(const k of PROPS)if(m[k]!==undefined)o[k]=m[k]
 if(m.color)o.color=m.color.clone();if(m.emissive)o.emissive=m.emissive.clone();if(m.sheenColor)o.sheenColor=m.sheenColor.clone()
 if(m.iridescenceThicknessRange)o.irr=[...m.iridescenceThicknessRange]
 o.map=m.map;o.flake=m.userData.flake?.uFlake?.value
 s.orig.set(m,o)
}
function restore(s,m){
 const o=s.orig.get(m);if(!o)return
 for(const k of PROPS)if(o[k]!==undefined&&m[k]!==o[k])m[k]=o[k]
 if(o.color)m.color.copy(o.color);if(o.emissive)m.emissive.copy(o.emissive);if(o.sheenColor)m.sheenColor.copy(o.sheenColor)
 if(o.irr)m.iridescenceThicknessRange=[...o.irr]
 if(m.map!==o.map){m.map=o.map;m.needsUpdate=true}
 if(o.flake!=null&&m.userData.flake)m.userData.flake.uFlake.value=o.flake
}
function setProps(m,p){
 for(const [k,v] of Object.entries(p)){
  if(m[k]===undefined)continue
  if(k==='iridescence'||k==='sheen'){if((m[k]>0)!==(v>0))m.needsUpdate=true}
  if(m[k]?.isColor)m[k].set(v);else m[k]=v
 }
}

// ------------------------------------------------------------------ preparation (once per car)
function insideWheels(o,s){for(let p=o;p;p=p.parent)if(s.pivotSet.has(p))return true;return false}
function prepare(car,id){
 let s=ST.get(car);if(s)return s
 const spec=specs[id],key=spec.key,root=car.root,body=car.body
 s={car,id,key,spec,orig:new Map(),wheels:[],pivotSet:new Set(),parts:new T.Group(),build:null,keys:{},
  ride:{F:0,R:0},cur:{F:0,R:0},rake:0,glow:null,lights:new T.Group(),last:null,t:0}
 // rest pose for measuring
 const saved={p:body.position.clone(),r:body.rotation.clone()};body.position.set(0,0,0);body.rotation.set(0,0,0)
 root.updateWorldMatrix(true,true)
 const bodyInv=body.matrixWorld.clone().invert()
 // --- wheels: pivot → hub with a spinner inside
 const pivots=[];root.traverse(o=>{if(/^wheel_(front|rear)_[LR]$/.test(o.name))pivots.push(o)})
 for(const p of pivots){p.rotation.set(0,0,0);p.updateMatrixWorld(true)}
 for(const c of car.calipers)c.rotation.set(0,0,0)
 root.updateWorldMatrix(true,true)
 const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
 for(const p of pivots){
  const pb=p.getWorldPosition(new T.Vector3()).applyMatrix4(bodyInv)
  const toParent=w=>p.parent.worldToLocal(body.localToWorld(w.clone()))
  const sx=Math.sign(pb.x)||1
  const base=toParent(pb)
  const out=toParent(v.copy(pb).add(a.set(sx,0,0))).sub(base),up=toParent(v.copy(pb).add(a.set(0,1,0))).sub(base)
  const side=Math.sign(out.x)||1
  const ws=p.getWorldScale(new T.Vector3()).x/body.getWorldScale(b).x
  const spin=new T.Group();spin.name='rl-factory-spin'
  for(const c of [...p.children])spin.add(c)
  const modSpin=new T.Group(),modStatic=new T.Group(),factoryBrake=new T.Group()
  modSpin.name='rl-mod-spin';modStatic.name='rl-mod-static';factoryBrake.name='rl-factory-brake'
  for(const g of [modSpin,modStatic,factoryBrake])g.scale.setScalar(1/ws)
  p.add(spin,modSpin,modStatic,factoryBrake)
  const axle=/front/.test(p.name)?'front':'rear'
  const w={p,spin,modSpin,modStatic,factoryBrake,axle,side,sx,base:p.position.clone(),out,up,R:pb.y,z:pb.z,x:pb.x,cals:[],rotors:[],rims:[],camber:0,lat:0,vert:0}
  spin.traverse(o=>{
   if(!o.isMesh)return
   const n=(o.material?.name||'')+' '+o.name
   if(RE.caliper.test(n))w.cals.push(o)
   else if(RE.brake.test(n)||o.userData.rotor)w.rotors.push(o)
   else if(!RE.tyre.test(n)){
    o.geometry.computeBoundingSphere()
    if(o.geometry.boundingSphere.radius>w.R*.55)w.rims.push(o)
   }
  })
  s.wheels.push(w);s.pivotSet.add(p)
 }
 // Front calipers ride on the hub (steer and camber with it, never spin).
 for(const c of car.calipers){
  const cb=c.getWorldPosition(new T.Vector3()).applyMatrix4(bodyInv)
  const w=s.wheels.filter(w=>w.axle==='front').sort((x,y)=>x.p.position.distanceTo(c.position)-y.p.position.distanceTo(c.position))[0]
  if(w){w.p.attach(c);w.cals.push(c);c.traverse(o=>{if(o.isMesh)w.cals.push(o)})}
  void cb
 }
 car.calipers.length=0
 // Per-axle factory rim and caliper materials, so each axle can be refinished on its own.
 for(const axle of ['front','rear']){
  const clones=new Map()
  for(const w of s.wheels.filter(w=>w.axle===axle))for(const list of [w.rims,w.cals])for(const o of list){
   if(!o.isMesh)continue
   if(!clones.has(o.material))clones.set(o.material,o.material.clone())
   o.material=clones.get(o.material);snap(s,o.material)
  }
 }
 // --- materials of the body
 s.paint=car.paint.map(m=>{
  if(m.isMeshPhysicalMaterial)return m
  const p=new T.MeshPhysicalMaterial({name:m.name,color:m.color.clone(),map:m.map,metalness:m.metalness,roughness:m.roughness,normalMap:m.normalMap,side:m.side,envMapIntensity:m.envMapIntensity??1,clearcoat:1,clearcoatRoughness:.05})
  root.traverse(o=>{if(o.material===m)o.material=p})
  return p
 })
 car.paint.splice(0,car.paint.length,...s.paint)
 const cls={glass:new Set(),head:new Set(),tail:new Set(),chrome:new Set(),exhaust:new Set(),grille:new Set(),plate:new Set(),caliper:new Set()}
 const paintSet=new Set(s.paint)
 body.traverse(o=>{
  if(!o.isMesh||o.isSprite||Array.isArray(o.material)||insideWheels(o,s))return
  const m=o.material,n=m.name||'';if(paintSet.has(m))return
  if(RE.glass.test(n)&&!RE.lamp.test(n))cls.glass.add(m)
  else if(RE.head.test(n))cls.head.add(m)
  else if(RE.tail.test(n)||(!n&&m.emissive&&m.emissive.r>.8&&m.emissive.g<.15&&m.emissive.b<.15))cls.tail.add(m)
  else if(RE.exhaust.test(n))cls.exhaust.add(m)
  else if(RE.caliper.test(n))cls.caliper.add(m)
  else if(RE.plate.test(n))cls.plate.add(m)
  else if(RE.grille.test(n))cls.grille.add(m)
  else if(RE.chrome.test(n)&&!RE.brake.test(n))cls.chrome.add(m)
 })
 s.cls=cls
 for(const set of Object.values(cls))for(const m of set)snap(s,m)
 for(const m of s.paint){snap(s,m);installWraps(m)}
 // --- body measurements (car body space: nose −Z, floor y=0)
 measure(s,bodyInv)
 for(const m of s.paint)zoneHook(s,m)
 // sprung parts ride with the body; glow and its lights stay on the ground
 s.parts.name='rl-parts';body.add(s.parts)
 s.lights.name='rl-lights';root.add(s.lights)
 body.position.copy(saved.p);body.rotation.copy(saved.r)
 // per-frame hook
 const orig=car.update
 car.update=d=>{pre(s,d);orig(d);post(s,d)}
 ST.set(car,s)
 return s
}

function measure(s,bodyInv){
 const body=s.car.body,m=new T.Matrix4(),v=new T.Vector3()
 const pts=[],glass=[],plate=[],exhaust=[]
 const box=new T.Box3()
 body.traverse(o=>{
  if(!o.isMesh||o.isSprite||o.name==='contact'||insideWheels(o,s)||Array.isArray(o.material))return
  const pos=o.geometry.attributes.position;if(!pos)return
  m.multiplyMatrices(bodyInv,o.matrixWorld)
  const n=o.material.name||'',isG=s.cls.glass.has(o.material),isP=s.cls.plate.has(o.material),isE=s.cls.exhaust.has(o.material)
  const step=isG||isP||isE?1:Math.max(1,Math.floor(pos.count/5000))
  for(let i=0;i<pos.count;i+=step){
   v.fromBufferAttribute(pos,i).applyMatrix4(m)
   const p=[v.x,v.y,v.z]
   if(isG)glass.push(p);else if(isP)plate.push(p);else if(isE)exhaust.push(p)
   if(i%Math.max(1,step)===0&&(step>1||i%4===0)){pts.push(p);box.expandByPoint(v)}
   void n
  }
 })
 if(box.isEmpty())box.set(new T.Vector3(-.95,0,-2.3),new T.Vector3(.95,1.3,2.3))
 const M=s.M={min:box.min.clone(),max:box.max.clone()}
 const L=M.L=box.max.z-box.min.z,Wd=M.W=box.max.x-box.min.x,H=M.H=box.max.y
 M.halfW=Wd/2;M.cx=(box.max.x+box.min.x)/2;M.cz=(box.max.z+box.min.z)/2
 // cabin from the glass
 // (high glass only: windscreen, roof glass and backlight, not lamp covers)
 const hi=glass.filter(p=>p[1]>H*.74&&Math.abs(p[0])<M.halfW*.5),g=hi.length>20?hi:null
 M.cabF=g?Math.min(...g.map(p=>p[2])):box.min.z+.36*L
 M.cabR=g?Math.max(...g.map(p=>p[2])):box.min.z+.72*L
 const sw=glass.filter(p=>Math.abs(p[0])>M.halfW*.5&&p[2]>M.cabF+.25&&p[2]<M.cabR-.2&&p[1]>H*.4)
 M._glass=glass
 M.belt=sw.length>10?Math.min(...sw.map(p=>p[1]))+.015:g?Math.min(...g.map(p=>p[1]))+.015:H*.6
 const roofPts=pts.filter(p=>p[2]>M.cabF&&p[2]<M.cabR&&Math.abs(p[0])<.3)
 M.roof=roofPts.length?Math.max(...roofPts.map(p=>p[1])):H
 // body side (without mirrors) at the doors
 const side=pts.filter(p=>p[1]>M.belt-.25&&p[1]<M.belt&&p[2]>M.cabF+.45&&p[2]<M.cabR-.15)
 M.bodyHalfW=side.length?Math.max(...side.map(p=>Math.abs(p[0]))):M.halfW*.93
 // nose and tail
 const nose=pts.filter(p=>p[2]<box.min.z+.4),tail=pts.filter(p=>p[2]>box.max.z-.4)
 M.noseY=Math.max(.05,nose.length?Math.min(...nose.filter(p=>p[1]>.02).map(p=>p[1])):.15)
 M.tailY=Math.max(.06,tail.length?Math.min(...tail.filter(p=>p[1]>.02).map(p=>p[1])):.2)
 const xs=[];for(let x=-M.halfW*.92;x<=M.halfW*.92+1e-6;x+=.05)xs.push(x)
 M.noseLine=xs.map(x=>{let z=Infinity;for(const p of pts)if(Math.abs(p[0]-x)<.03&&p[1]<M.noseY+.16&&p[2]<z)z=p[2];return [x,z===Infinity?box.min.z:z]})
 // top surface height grid (5 cm)
 const G=M.grid=new Map(),gk=(x,z)=>Math.round(x/.05)+','+Math.round(z/.05)
 for(const p of pts){const k=gk(p[0],p[2]);if(!(G.get(k)>p[1]))G.set(k,p[1])}
 M.top=(x,z)=>{let y=-1;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const h=G.get(Math.round(x/.05+i)+','+Math.round(z/.05+j));if(h>y)y=h}return y<0?M.belt:y}
 // rear deck trailing edge (for spoilers): scanning forward from the tail, the first cell
 // whose top is above the beltline; then median-smoothed so the lip follows the panel line.
 const raw=[]
 for(let x=-M.bodyHalfW*.78;x<=M.bodyHalfW*.78+1e-6;x+=.05){
  for(let z=box.max.z;z>M.cabR-.1;z-=.025){const y=G.get(gk(x,z));if(y>M.belt*.88){raw.push([x,y,z]);break}}
 }
 const med=(a,i,k)=>{const w=a.slice(Math.max(0,i-3),i+4).map(p=>p[k]).sort((u,v)=>u-v);return w[w.length>>1]}
 M.deck=raw.map((p,i)=>[p[0],med(raw,i,1),med(raw,i,2)])
 for(let pass=0;pass<2;pass++)for(let i=1;i<M.deck.length-1;i++)for(const k of [1,2])M.deck[i][k]=(M.deck[i-1][k]+2*M.deck[i][k]+M.deck[i+1][k])/4
 // sills between the axles
 const F=s.wheels.filter(w=>w.axle==='front'),R=s.wheels.filter(w=>w.axle==='rear')
 M.zF=F.length?F[0].z:box.min.z+.25*L;M.zR=R.length?R[0].z:box.max.z-.25*L
 M.Rf=F.length?F[0].R:.34;M.Rr=R.length?R[0].R:.34
 const za=Math.min(M.zF,M.zR),zb=Math.max(M.zF,M.zR)
 const sill=pts.filter(p=>p[2]>za+.55&&p[2]<zb-.55&&p[1]<.42)
 M.sillW=sill.length?Math.max(...sill.map(p=>Math.abs(p[0]))):M.bodyHalfW*.97
 M.sillY=Math.max(.05,sill.length?Math.min(...sill.filter(p=>p[1]>.02).map(p=>p[1])):.12)
 // arches: outer body width just above each wheel
 for(const w of s.wheels){
  const ap=pts.filter(p=>Math.sign(p[0])===w.sx&&Math.abs(p[2]-w.z)<w.R+.1&&p[1]>w.R*.9&&p[1]<w.R+.3)
  w.archX=ap.length?Math.max(...ap.map(p=>Math.abs(p[0]))):M.bodyHalfW
 }
 // plates: front and rear clusters
 const cluster=(list,front)=>{const c=list.filter(p=>front?p[2]<M.cz:p[2]>=M.cz);if(c.length<4)return null;const b=new T.Box3();for(const p of c)b.expandByPoint(v.fromArray(p));return b}
 M.plates=[cluster(plate,true),cluster(plate,false)].filter(Boolean)
 // exhaust outlets: rearmost exhaust geometry per side
 M.exhaust=exhaust.length?exhaust.filter(p=>p[2]>M.cz):[]
}

// ------------------------------------------------------------------ panel zones (paint, two-tone, carbon)
const ZONES=['hood','roof','trunk','mirrors','front','rear','sills','pillars']
function zoneHook(s,m){
 const M=s.M
 const u=m.userData.mz={
  mzInv:{value:new T.Matrix4()},
  mzA:{value:new T.Vector4(M.min.z,M.max.z,M.cabF,M.cabR)},
  mzB:{value:new T.Vector4(M.belt,M.roof,M.bodyHalfW,M.H)},
  mzK:{value:new Array(8).fill(0)},mzC:{value:Array.from({length:8},()=>new T.Color())},
  mzT:{value:new T.Vector4(0,0,0,0)}
 }
 addHook(m,'rl-zones',sh=>{
  Object.assign(sh.uniforms,u)
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 mzInv;varying vec3 mzP;varying vec3 mzN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nmzP=(mzInv*modelMatrix*vec4(transformed,1.)).xyz;mzN=mat3(mzInv)*(mat3(modelMatrix)*objectNormal);')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
uniform vec4 mzA;uniform vec4 mzB;uniform float mzK[8];uniform vec3 mzC[8];uniform vec4 mzT;varying vec3 mzP;varying vec3 mzN;
int mzZone(vec3 p,vec3 n){
 float L=mzA.y-mzA.x,belt=mzB.x;bool up=n.y>.42;
 if(abs(p.x)>mzB.z+.015&&p.y>belt-.12&&p.y<belt+.32&&p.z>mzA.z-.25&&p.z<mzA.z+.6)return 3;
 if(p.z<mzA.z&&up&&p.y>belt*.86&&abs(p.x)<mzB.z-.1)return 0;
 if(p.z>mzA.z-.05&&p.z<mzA.w+.05&&p.y>mzB.y-.08&&n.y>.55)return 1;
 if(p.z>mzA.w&&up&&p.y>belt*.86&&abs(p.x)<mzB.z-.1)return 2;
 if(p.z<mzA.x+.17*L&&p.y<belt*.86)return 4;
 if(p.z>mzA.y-.15*L&&p.y<belt*.86)return 5;
 if(p.y<mzB.w*.24&&p.z>mzA.x+.22*L&&p.z<mzA.y-.22*L)return 6;
 if(p.z>mzA.z-.1&&p.z<mzA.w+.1&&p.y>belt&&n.y<=.55)return 7;
 return -1;
}
vec3 mzCarbon(vec3 p,vec3 n){
 vec3 a=abs(n);vec2 uv=a.y>.6?p.xz:(a.x>a.z?p.zy:p.xy);uv*=110.;
 vec2 g=floor(uv),f=fract(uv);float tw=mod(g.x+g.y,4.)<2.?1.:0.;float s=tw>.5?f.x:f.y;
 return vec3(.004+.022*tw*(.55+.45*sin(s*3.1416))+.006*(1.-tw)*(.5+.5*sin(s*3.1416)));
}`)
  .replace('#include <color_fragment>',`#include <color_fragment>
float mzKind=0.;
{
 vec3 n=normalize(mzN+vec3(0.,1e-5,0.));
 if(mzT.w>.5&&mzP.y<mzB.x*.78)diffuseColor.rgb=mzT.rgb;
 int z=mzZone(mzP,n);
 if(z>=0){mzKind=mzK[z];
  if(mzKind>.5&&mzKind<1.5)diffuseColor.rgb=mzC[z];
  else if(mzKind>1.5&&mzKind<2.5)diffuseColor.rgb=mzCarbon(mzP,n);
  else if(mzKind>2.5)diffuseColor.rgb=vec3(.005);
 }
}`)
  .replace('#include <lights_physical_fragment>',`if(mzKind>1.5&&mzKind<2.5){roughnessFactor=.42;metalnessFactor=.1;}
else if(mzKind>2.5){roughnessFactor=.35;metalnessFactor=0.;}
#include <lights_physical_fragment>
if(mzKind>1.5){
#ifdef USE_CLEARCOAT
 material.clearcoat*=.75;
#endif
#ifdef USE_SHEEN
 material.sheenColor=vec3(0.);
#endif
#ifdef USE_IRIDESCENCE
 material.iridescence=0.;
#endif
}`)
 })
 const prev=m.onBeforeRender
 m.onBeforeRender=function(...a){prev.apply(this,a);u.mzInv.value.copy(s.car.body.matrixWorld).invert()}
}
function setZones(s,b){
 const panels={...b.panels}
 // carbon hood / roof parts and mirror caps are zones too
 const kit=bodyParts(s.key)
 for(const id of Object.values(b.body)){
  const p=kit.find(x=>x.id===id);if(!p)continue
  if(p.slot==='hood'&&p.price>=10000)panels.hood='carbon'
  if(p.slot==='roof')panels.roof='carbon'
  if(id==='mirrors-carbon')panels.mirrors='carbon'
  if(id==='mirrors-body')panels.mirrors='body'
 }
 for(const m of s.paint){
  const u=m.userData.mz;if(!u)continue
  ZONES.forEach((z,i)=>{
   const v=panels[z]
   u.mzK.value[i]=!v||v==='body'?0:v==='carbon'?2:v==='black'?3:1
   if(/^#/.test(v||''))u.mzC.value[i].set(v).convertSRGBToLinear()
  })
  if(b.twoTone){u.mzT.value.set(...new T.Color(b.twoTone).convertSRGBToLinear().toArray(),1)}else u.mzT.value.w=0
 }
}

// ------------------------------------------------------------------ paint, wraps, livery
function setPaint(s,b){
 for(const m of s.paint){
  restore(s,m)
  if(b.paint)m.color.set(b.paint)
  const f=FIN[b.finish]
  if(f){
   setProps(m,{metalness:f.metalness,roughness:f.roughness,clearcoat:f.clearcoat,clearcoatRoughness:f.clearcoatRoughness})
   if(f.pearl){setProps(m,{iridescence:.65,iridescenceIOR:1.55,sheen:.45,sheenRoughness:.4});m.iridescenceThicknessRange=[260,640];m.sheenColor?.copy(m.color).lerp(new T.Color(1,1,1),.6)}
   else setProps(m,{iridescence:0,sheen:0})
   if(m.userData.flake)m.userData.flake.uFlake.value=f.flake
  }else if(m.iridescence>0&&!s.orig.get(m)?.iridescence){m.iridescence=0;m.needsUpdate=true}
  if(m.userData.flake)m.userData.rwFlake0=m.userData.flake.uFlake.value
  // wraps: the player's wrap, else a finish that is implemented as a wrap layer
  const M=s.M,opts={size:[M.L,M.W,M.H],center:[M.cx,M.H/2,M.cz],root:s.car.body}
  if(b.wrap)applyWrap(m,b.wrap.id,{...opts,color:b.wrap.color,color2:b.wrap.color2})
  else if(FINISH_WRAP[b.finish])applyWrap(m,FINISH_WRAP[b.finish],{...opts,color:b.finish==='chrome'?undefined:b.paint||undefined,color2:b.finish==='shift'?b.color2:undefined})
  else applyWrap(m,null,opts)
 }
 s.wrapOn=!!(b.wrap||FINISH_WRAP[b.finish])
}
function setLiveryLayer(s,b){
 const M=s.M
 if(b.livery?.layers?.length){applyLivery(s.paint,b.livery,[M.L,M.W,M.H],[M.cx,Math.max(0,M.min.y),M.cz],{res:s.detail>=2?4096:2048});s.liveryOn=true}
 else if(s.liveryOn){applyLivery(s.paint,null,[M.L,M.W,M.H],[M.cx,0,M.cz]);s.liveryOn=false}
}
function setTrim(s,b){
 const C=s.cls
 for(const m of C.chrome){restore(s,m);if(b.chromeDelete)setProps(m,{color:0x0a0b0c,metalness:.15,roughness:.24})}
 const black=new T.Color(0x020304)
 for(const m of C.glass){
  restore(s,m);const o=s.orig.get(m),t=b.tint,d=t-.55
  if(d>0)m.color.copy(o.color).lerp(black,d/.45*.85);else m.color.copy(o.color).lerp(new T.Color(0x93a6b6),-d/.55*.45)
  if(o.transparent)m.opacity=clamp(o.opacity+d*.7,.12,.97)
 }
 for(const m of C.head){restore(s,m);const o=s.orig.get(m)
  if(b.headTint){m.color.copy(o.color).multiplyScalar(1-.7*b.headTint);if(m.emissive)m.emissive.copy(o.emissive).multiplyScalar(1-.45*b.headTint)}
  if(b.accent&&m.emissive)m.emissive.copy(new T.Color(b.accent)).lerp(o.emissive,.35)
 }
 for(const m of C.tail){restore(s,m);const o=s.orig.get(m)
  if(b.tailTint){m.color.copy(o.color).multiplyScalar(1-.75*b.tailTint);if(m.emissive)m.emissive.copy(o.emissive).multiplyScalar(1-.4*b.tailTint)}
 }
 // grille parts
 const grille=b.body.grille
 for(const m of C.grille){restore(s,m);if(grille)setProps(m,{color:grille==='grille-mesh'?0x15171a:0x050607,metalness:grille==='grille-mesh'?.6:.1,roughness:grille==='grille-mesh'?.4:.25})}
 if(grille==='m5-kidney')for(const m of C.chrome)setProps(m,{color:0x0a0b0c,metalness:.15,roughness:.24})
 // calipers in the body (cars without separate caliper nodes)
 for(const m of C.caliper){restore(s,m);if(b.brakes.color)m.color.set(b.brakes.color)}
 // plates and exhausts hidden when replaced
 // factory plates give way to the build's plates (or a plate delete)
 for(const m of C.plate)m.visible=b.plate.style!=='none'&&!s.M.plates.length
 for(const m of C.exhaust){m.visible=!b.body.tips}
}

// ------------------------------------------------------------------ wheels, brakes, stance
function wheelKey(o){return JSON.stringify(o)}
function setWheels(s,b){
 const fit=FITMENT[s.key]||{front:[19,9],rear:[19,10]}
 for(const w of s.wheels){
  const a=b.wheels[w.axle],after=a.id!=='factory'
  const brakeKit=b.brakes.caliper!=='factory'||b.brakes.rotor!=='plain'
  const facCal=w.cals.find(o=>o.isMesh&&o.material?.color)?.material,oc=facCal&&s.orig.get(facCal)?.color
  const calColor=b.brakes.color||(oc?'#'+oc.getHexString():'#1d1e21')
  // factory wheel visibility
  w.spin.visible=!after
  for(const o of w.cals)o.visible=!after&&!brakeKit
  for(const o of w.rotors)o.visible=!brakeKit
  // factory rim refinish
  for(const o of w.rims){
   restore(s,o.material)
   if(!after&&a.finish){const f=WHEEL_FINISHES[a.finish];if(f){setProps(o.material,{color:f.useColor?a.color:f.color??0xc9cdd3,metalness:f.metalness??.5,roughness:f.roughness??.4,clearcoat:f.clearcoat??0,clearcoatRoughness:f.clearcoatRoughness??0});if(f.carbon)setProps(o.material,{color:0x1a1b1d,metalness:.3,roughness:.32})}}
  }
  for(const o of w.cals)if(o.isMesh){restore(s,o.material);if(b.brakes.color)o.material.color.set(b.brakes.color)}
  // the wheel: aftermarket design or factory wheel with a brake kit
  const D=(after?a.diameter:fit[w.axle][0])*IN,Wm=(after?a.width:fit[w.axle][1])*IN
  const target=w.R*(1+(after?a.profile:0)*.03),tw=Wm+.02,ar=clamp((target-D/2)/tw,.2,.6)
  const brake={rotor:b.brakes.rotor,caliper:b.brakes.caliper==='factory'?'4-pot':b.brakes.caliper,color:calColor}
  const spec=after?{id:a.id,diameter:D,width:Wm,finish:a.finish||undefined,lipFinish:a.lipFinish||undefined,color:a.color,lipColor:a.lipColor,detail:s.detail,side:w.side,
   tyre:{width:tw,sidewall:ar,lettering:b.wheels.lettering,letterColor:b.wheels.letterColor},brake}:brakeKit?{brakeOnly:true,brake,D,Wm,side:w.side,detail:s.detail}:null
  const k=wheelKey(spec)
  if(w.key!==k){
   w.key=k;w.modSpin.clear();w.modStatic.clear();w.factoryBrake.clear();w.outer=w.R
   if(spec?.brakeOnly){
    const {rotor,caliper}=buildBrake(brake,{rimDiameter:D,rimWidth:Wm,side:w.side,detail:s.detail})
    w.modSpin.add(rotor);w.modStatic.add(caliper)
   }else if(spec){
    const g=buildWheel(spec),cal=g.userData.caliper
    if(cal){g.remove(cal);w.modStatic.add(cal)}
    w.modSpin.add(g);w.outer=g.userData.outerRadius
   }
  }
 }
}
function setStance(s,b){
 const S=b.stance
 s.ride={F:S.rideF,R:S.rideR}
 s.aired=!!S.aired;s.airMin=limits(s.key,b).rideF[0]
 if(!s.last){s.cur={...s.ride}}
 for(const w of s.wheels){
  const a=b.wheels[w.axle],F=w.axle==='front'
  w.camber=-w.side*(F?S.camberF:S.camberR)*DEG
  w.lat=((a.offset||0)+(F?S.trackF:S.trackR))/1000
 }
}

// ------------------------------------------------------------------ underglow and lights
function setGlow(s,b){
 const G=b.glow,M=s.M
 s.lights.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
 s.lights.clear();s.glow=null
 if(G.mode!=='off'){
  const geoL=new T.PlaneGeometry(.55,M.L*.62),geoW=new T.PlaneGeometry(.5,M.W*.72)
  const make=(geo,x,z,rot)=>{const m=new T.Mesh(geo,new T.MeshBasicMaterial({map:glowTexture(),color:G.color,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
   m.rotation.x=-Math.PI/2;m.rotation.z=rot;m.position.set(x,.016,z);m.renderOrder=2;s.lights.add(m);return m}
  const zones={
   left:make(geoL,M.sillW-.12,M.cz,0),right:make(geoL,-M.sillW+.12,M.cz,0),
   front:make(geoW,M.cx,M.min.z+.42,Math.PI/2),rear:make(geoW,M.cx,M.max.z-.42,Math.PI/2)
  }
  const lights=[new T.PointLight(G.color,0,3.4,1.6),new T.PointLight(G.color,0,3.4,1.6)]
  lights[0].position.set(0,.14,M.cz-M.L*.24);lights[1].position.set(0,.14,M.cz+M.L*.24)
  s.lights.add(...lights)
  s.glow={G,zones,lights,c1:new T.Color(G.color),c2:new T.Color(G.color2),tmp:new T.Color()}
 }
 if(b.interior){
  const l=new T.PointLight(b.interior,2.6,1.7,1.8);l.position.set(0,M.belt+.05,(M.cabF+M.cabR)/2)
  s.lights.add(l)
 }
}
function animateGlow(s,t){
 const g=s.glow;if(!g)return
 const {G,zones,lights,c1,c2,tmp}=g,sp=G.speed,order=['front','right','rear','left']
 let sum=0
 order.forEach((k,i)=>{
  const m=zones[k];let a=1;tmp.copy(c1)
  if(!G.zones[k]){m.visible=false;return}
  m.visible=true
  switch(G.mode){
   case 'pulse':a=.35+.65*Math.pow(.5+.5*Math.sin(t*sp*5),2);break
   case 'breathe':a=.25+.75*(.5+.5*Math.sin(t*sp*1.6));break
   case 'gradient':tmp.copy(c1).lerp(c2,.5+.5*Math.sin(t*sp*1.4+i*Math.PI/2));break
   case 'rainbow':tmp.setHSL(((t*sp*.12)+i*.25)%1,1,.55);break
   case 'chase':{const ph=(t*sp*1.6)%4;a=.18+.82*Math.max(0,1-Math.min(Math.abs(ph-i),4-Math.abs(ph-i)));break}
   case 'signature':{const ph=(t*sp*1.15)%1,beat=Math.exp(-((ph-.08)**2)/.0018)+.75*Math.exp(-((ph-.27)**2)/.0018);a=.12+.88*Math.min(1,beat);tmp.copy(c1).lerp(c2,.5+.5*Math.sin(t*sp*.7+i*Math.PI/2));break}
   case 'strobe':{const ph=Math.floor(t*sp*7)%4;tmp.copy(ph<2?c1:c2);a=(ph%2===0)?1:.05;if(k==='left'||k==='front')tmp.copy(ph<2?c2:c1);break}
  }
  m.material.color.copy(tmp);m.material.opacity=a;sum+=a
  if(i<2)lights[0].color.copy(tmp);else lights[1].color.copy(tmp)
 })
 const n=Object.values(G.zones).filter(Boolean).length||1
 for(const l of lights)l.intensity=9*sum/n
}

// ------------------------------------------------------------------ body kit geometry
function ribbon(points,depth,thick){
 // points: [[x,y,z],...] along the inner edge; the blade extends by depth along −z (forward)
 const pos=[],idx=[]
 for(const [x,y,z] of points){pos.push(x,y,z, x,y,z-depth, x,y-thick,z-depth, x,y-thick,z)}
 for(let i=0;i<points.length-1;i++){const a=i*4,b=a+4;for(let k=0;k<4;k++){const k2=(k+1)%4;idx.push(a+k,b+k,b+k2, a+k,b+k2,a+k2)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return uvs(g)
}
function box(w,h,d,m,x,y,z,parent){const o=new T.Mesh(uvs(new T.BoxGeometry(w,h,d)),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
function airfoil(chord,thick){
 const s=new T.Shape(),n=16
 const yt=x=>5*thick*(.2969*Math.sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1036*x**4)
 for(let i=0;i<=n;i++){const x=1-i/n;s[i?'lineTo':'moveTo'](x*chord,yt(x)*chord+.04*chord*Math.sin(Math.PI*x))}
 for(let i=1;i<=n;i++){const x=i/n;s.lineTo(x*chord,-yt(x)*chord*.45+.04*chord*Math.sin(Math.PI*x))}
 return s
}
function buildPart(s,p,b){
 const M=s.M,g=new T.Group();g.name='part:'+p.id
 const carbon=carbonMat(),paint=s.paint[0]||carbon
 const isCarbon=/carbon|split|canard|diffuser/i.test(p.name)
 switch(p.slot){
  case 'front':{
   if(/canard/i.test(p.name)){
    for(const sx of [-1,1]){const sh=new T.Shape();sh.moveTo(0,0);sh.lineTo(.2,0);sh.lineTo(.03,.05);sh.lineTo(0,.05)
     const f=new T.Mesh(uvs(new T.ExtrudeGeometry(sh,{depth:.006,bevelEnabled:false})),carbon)
     f.rotation.y=sx>0?Math.PI/2:-Math.PI/2;f.position.set(sx*(M.halfW*.86),M.noseY+.2,M.min.z+.22);g.add(f)
     const f2=f.clone();f2.position.y+=.07;f2.position.z+=.04;g.add(f2)}
    break
   }
   const depth=/split/i.test(p.id)?.075:.04,y=M.noseY+.01
   const pts=M.noseLine.filter(([x])=>Math.abs(x)<M.halfW*.86).map(([x,z])=>[x,y,z+.03])
   if(pts.length>2)g.add(new T.Mesh(ribbon(pts,depth,.012),carbon))
   if(/split/i.test(p.id))for(const sx of [-1,1])box(.006,.07,depth+.05,carbon,sx*M.halfW*.8,y-.03,pts[0]?(M.noseLine[Math.round(M.noseLine.length/2)][1]):M.min.z,g)
   break
  }
  case 'rear':{
   const y=M.tailY+.015,len=.5,w=M.bodyHalfW*1.4,z0=M.max.z-.04
   const plate=box(w,.01,len,carbon,M.cx,y,z0-len/2,g);plate.rotation.x=-.12
   const n=5;for(let i=0;i<n;i++){const x=M.cx+(i-(n-1)/2)*w/(n-1)*.92;const f=box(.006,.11,len*.9,carbon,x,y+.045,z0-len*.48,g);f.rotation.x=-.12}
   break
  }
  case 'skirts':{
   const za=Math.min(M.zF,M.zR)+M.Rf+.06,zb=Math.max(M.zF,M.zR)-M.Rr-.06,len=zb-za,wide=s.wide||0
   for(const sx of [-1,1]){
    const x=sx*(M.sillW+wide*.5+.012)
    box(.03,.07,len,isCarbon?carbon:paint,x,M.sillY+.03,(za+zb)/2,g)
    box(.07,.008,len,carbon,x+sx*.02,M.sillY-.002,(za+zb)/2,g)
   }
   break
  }
  case 'spoiler':{
   const lip=/lip/i.test(p.name),h=lip?.022:/duck/i.test(p.id)?.055:.04,back=lip?.03:.075
   const pts=M.deck
   if(pts.length>2){
    const pos=[],idx=[]
    for(const [x,y,z] of pts){pos.push(x,y-.005,z-back*.9, x,y+h,z+back*.25, x,y-.01,z+back*.35)}
    for(let i=0;i<pts.length-1;i++){const a=i*3,c=a+3;for(let k=0;k<3;k++){const k2=(k+1)%3;idx.push(a+k,c+k,c+k2, a+k,c+k2,a+k2)}}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals()
    const m=new T.Mesh(uvs(geo),/carbon/i.test(p.name)?carbon:paint);m.castShadow=true;g.add(m)
   }
   break
  }
  case 'wing':{
   const zc=M.max.z-.28,deck=Math.max(M.top(M.cx+.3,zc),M.top(M.cx-.3,zc)),swan=p.wing==='swan'
   const y=deck+(swan?.3:.27),span=M.bodyHalfW*1.72,chord=.27
   const geo=new T.ExtrudeGeometry(airfoil(chord,.13),{depth:span,bevelEnabled:false});geo.translate(-chord/2,0,-span/2);geo.rotateY(Math.PI/2)
   const blade=new T.Mesh(uvs(geo),carbon);blade.rotation.x=.12;blade.position.set(M.cx,y,zc);blade.castShadow=true;g.add(blade)
   const gurney=box(span,.018,.006,carbon,M.cx,y+.02,zc+chord/2-.01,g);void gurney
   for(const sx of [-1,1]){
    const ep=new T.Shape();ep.moveTo(-.2,-.09);ep.lineTo(.17,-.06);ep.lineTo(.17,.08);ep.lineTo(-.12,.1);ep.lineTo(-.2,.02)
    const e=new T.Mesh(uvs(new T.ExtrudeGeometry(ep,{depth:.008,bevelEnabled:false})),carbon);e.rotation.y=Math.PI/2;e.position.set(M.cx+sx*span/2,y,zc);g.add(e)
    const x=M.cx+sx*span*.27,hgt=y-deck
    if(swan){
     const curve=new T.CatmullRomCurve3([new T.Vector3(x,deck,zc+.16),new T.Vector3(x,deck+hgt*.7,zc+.12),new T.Vector3(x,y+.09,zc+.02),new T.Vector3(x,y+.04,zc-.06)])
     const t=new T.Mesh(uvs(new T.TubeGeometry(curve,24,.012,6)),carbon);g.add(t)
     box(.012,.025,.09,carbon,x,deck+.012,zc+.16,g)
    }else{const st=box(.012,hgt,.11,carbon,x,deck+hgt/2,zc+.03,g);st.rotation.x=-.12}
   }
   break
  }
  case 'hood':case 'vents':{
   if(p.slot==='hood'&&!p.vents)break
   const rear=p.slot==='vents'&&['svj','r8','jesko'].includes(s.key)
   const z=rear?(M.cabR+M.max.z)/2-.05:M.cabF-(M.cabF-M.min.z)*.42
   for(const sx of [-1,1]){
    const x=M.cx+sx*.22,y=M.top(x,z),y2=M.top(x,z+.15),pitch=Math.atan2(y2-y,.15)
    const v=new T.Group();v.position.set(x,y+.004,z);v.rotation.x=-pitch;g.add(v)
    box(.26,.006,.18,darkMat(),0,0,0,v)
    for(let i=0;i<6;i++)box(.25,.012,.008,blackMat(),0,.006,-.075+i*.03,v).rotation.x=.5
   }
   break
  }
  case 'fenders':case 'widebody':{
   if(/louvre/i.test(p.name)){
    for(const w of s.wheels.filter(w=>w.axle==='front')){
     const x=w.sx*(w.archX-.17),z=w.z,y=M.top(x,z)
     const v=new T.Group();v.position.set(x,y+.003,z);g.add(v)
     for(let i=0;i<7;i++)box(.13,.01,.01,carbon,0,.004,-.1+i*.033,v).rotation.x=.45
    }
    break
   }
   const ext=(p.wide||.05)*.5+.015
   for(const w of s.wheels)g.add(flare(s,w,ext,paint,/rivet|overfender|bolt/i.test(p.name)))
   break
  }
  case 'tips':{
   const L=s.spec.look,gen2=s.spec.gen>1,id=s.id
   const jy=L.jetY??(id===1?.598:.27),jz=L.jetZ??(gen2?L.tail+.013:id?2.52:2.415)
   const xs=L.center?[-L.jet,L.jet]:L.quad?[-L.jet,-L.jet*.35,L.jet*.35,L.jet]:[-L.jet,L.jet]
   const quad=p.id==='tips-quad'&&!L.quad
   const all=quad?xs.flatMap(x=>[x-.05*Math.sign(x||1),x+.05*Math.sign(x||1)]):xs
   const outer=p.id==='tips-carbon'?carbon:p.id==='tips-burnt'?burntMat():steelMat()
   for(const x of all){
    const r=quad?.04:.052
    const t=new T.Mesh(new T.CylinderGeometry(r,r*.94,.13,28,1,true),outer);t.rotation.x=Math.PI/2;t.position.set(x,jy,jz-.03);g.add(t)
    const inner=new T.Mesh(new T.CylinderGeometry(r*.84,r*.84,.12,24,1,true),steelMat());inner.rotation.x=Math.PI/2;inner.position.copy(t.position);g.add(inner)
    const cap=new T.Mesh(new T.CircleGeometry(r*.84,24),darkMat());cap.position.set(x,jy,jz-.08);g.add(cap)
    const lip=new T.Mesh(new T.TorusGeometry(r*.92,.006,8,28),outer);lip.position.set(x,jy,jz+.035);g.add(lip)
   }
   break
  }
 }
 g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
 return g
}
// Wheel-arch flare: a curved shell over the arch, flared out by ext.
function flare(s,w,ext,material,rivets){
 const R=w.R+.075,n=28,a0=-.28,a1=Math.PI+.28,x0=w.archX-.035,sx=w.sx,pos=[],idx=[]
 const sec=[[0,.07],[ext*.55,.055],[ext,.02],[ext+.004,-.012],[ext-.01,-.03]]
 for(let i=0;i<=n;i++){
  const a=a0+(a1-a0)*i/n,cz=Math.cos(a),cy=Math.sin(a)
  for(const [dx,dr] of sec)pos.push(sx*(x0+dx),w.R+(R+dr)*cy,w.z+(R+dr)*cz)
 }
 const k=sec.length
 for(let i=0;i<n;i++)for(let j=0;j<k-1;j++){const a=i*k+j,b=a+k;idx.push(a,b,b+1,a,b+1,a+1)}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals()
 const g=new T.Group(),m=new T.Mesh(uvs(geo),material);m.castShadow=true;g.add(m)
 if(rivets){
  const rg=new T.SphereGeometry(.007,8,6)
  for(let i=1;i<10;i++){const a=a0+(a1-a0)*i/10;const r=new T.Mesh(rg,rivetMat());r.position.set(sx*(x0+ext*.5),w.R+(R+.045)*Math.sin(a),w.z+(R+.045)*Math.cos(a));g.add(r)}
 }
 return g
}
// Licence plates where the factory plates were.
const PLATE={euro:[.52,.11],us:[.305,.152],jdm:[.33,.165]}
function plateTexture(text,style,frame){
 const [w,h]=PLATE[style],c=document.createElement('canvas');c.width=512;c.height=Math.round(512*h/w);const g=c.getContext('2d'),H=c.height
 g.fillStyle=style==='jdm'?'#f4f5ef':'#f2f3f5';g.fillRect(0,0,512,H)
 g.strokeStyle=style==='jdm'?'#1c6b3a':'#1b1c20';g.lineWidth=6;g.strokeRect(5,5,502,H-10)
 let x0=0
 if(style==='euro'){g.fillStyle='#1f4bb0';g.fillRect(8,8,52,H-16);g.fillStyle='#ffd23a';g.font='bold 24px sans-serif';g.textAlign='center';g.fillText('R9',34,H-22);x0=52}
 if(style==='us'){g.fillStyle='#8a1e2c';g.font='bold 30px sans-serif';g.textAlign='center';g.fillText('REDLINE NINE',256,42)}
 g.fillStyle=style==='jdm'?'#1c6b3a':'#14161a';g.textAlign='center';g.textBaseline='middle'
 const t=text||'R9 2026';g.font=`bold ${style==='euro'?78:style==='us'?96:88}px 'Barlow Condensed',Impact,sans-serif`
 g.fillText(t,256+x0/2,style==='us'?H*.6:H/2+4,440-x0)
 if(frame){const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#fff1c2');gr.addColorStop(.45,'#c9a54c');gr.addColorStop(.55,'#7a5a1c');gr.addColorStop(1,'#e8c977')
  g.strokeStyle=gr;g.lineWidth=14;g.strokeRect(7,7,498,H-14);g.fillStyle='#7a5a1c';g.font="bold 15px 'Barlow Condensed',sans-serif";g.textBaseline='alphabetic';g.fillText('MASTERY',256,H-1)}
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
}
function setPlates(s,b){
 if(b.plate.style==='none'||!s.M.plates.length)return
 const [w,h]=PLATE[b.plate.style],tex=plateTexture(b.plate.text,b.plate.style,b.plate.frame)
 const m=new T.MeshPhysicalMaterial({map:tex,roughness:.35,metalness:.1,clearcoat:.6,clearcoatRoughness:.2,polygonOffset:true,polygonOffsetFactor:-2})
 for(const bb of s.M.plates){
  const front=bb.max.z<s.M.cz,c=bb.getCenter(new T.Vector3())
  const pl=new T.Mesh(new T.PlaneGeometry(w,h),m);pl.position.set(c.x,c.y,front?bb.min.z-.004:bb.max.z+.004);if(front)pl.rotation.y=Math.PI
  const back=new T.Mesh(new T.PlaneGeometry(w+.012,h+.012),blackMat());back.position.copy(pl.position);back.position.z+=front?.003:-.003;back.rotation.y=pl.rotation.y
  s.parts.add(back,pl)
 }
 s.plateTex=tex
}
function setBody(s,b){
 s.parts.traverse(o=>{if(o.isMesh&&o.geometry&&!o.geometry.userData?.shared)o.geometry.dispose()})
 s.plateTex?.dispose();s.plateTex=null
 s.parts.clear()
 const kit=bodyParts(s.key),ids=Object.values(b.body)
 // aero packages bring their bundle
 for(const id of [...ids]){const p=kit.find(x=>x.id===id);if(p?.bundle)ids.push(...p.bundle)}
 s.wide=0;for(const id of ids){const p=kit.find(x=>x.id===id);if(p?.wide)s.wide=Math.max(s.wide,p.wide)}
 for(const id of new Set(ids)){const p=kit.find(x=>x.id===id);if(p&&!p.bundle)s.parts.add(buildPart(s,p,b))}
 setPlates(s,b)
}

// ------------------------------------------------------------------ per frame
function pre(s,d){
 const t=+d.time||0,dt=s.last==null?0:clamp(t-s.last,0,.1);s.last=t;s.t=t
 // air suspension airs out when parked; it moves at a believable rate
 s.speed=+d.speed||0
 const parked=s.speed<.5
 const tgt=s.aired&&parked?{F:s.airMin,R:s.airMin}:s.ride
 const rate=s.aired?60*dt:1e3
 for(const k of ['F','R'])s.cur[k]+=clamp(tgt[k]-s.cur[k],-rate,rate)
 s.car.ride=-(s.cur.F+s.cur.R)/2000
 const wb=Math.abs(s.M.zR-s.M.zF)||2.7
 s.rake=(s.cur.F-s.cur.R)/1000/wb
}
// fresh: called right after cars.js update (which rewrote pivot and body transforms);
// otherwise (a direct re-pose after applyBuild) the last values are reused.
function post(s,d,fresh=true){
 const body=s.car.body
 if(fresh){s.pitch0=body.rotation.x;s.heave0=body.position.y+s.car.ride}
 else body.position.y=(s.heave0??0)-s.car.ride
 s.appliedRide=s.car.ride
 body.rotation.x=(s.pitch0??0)+s.rake
 for(const w of s.wheels){
  const p=w.p,spin=fresh?p.rotation.x:w.spinX??0,steer=p.rotation.y,crash=fresh?p.rotation.z:w.crash??0
  w.spinX=spin;w.crash=crash
  p.rotation.order='YZX';p.rotation.set(0,steer,crash+w.camber)
  w.spin.rotation.x=spin;w.modSpin.rotation.x=spin
  const drop=-(w.axle==='front'?s.cur.F:s.cur.R)/1000,vert=drop+((w.outer??w.R)-w.R)
  p.position.copy(w.base).addScaledVector(w.out,w.lat).addScaledVector(w.up,vert)
 }
 animateGlow(s,s.t)
 if(s.wrapOn)updateWraps(s.t,s.car.body)
 if(s.liveryOn)updateLivery(s.car.body)
}

// ------------------------------------------------------------------ public
// Apply a build (any stored or draft build; it is normalized first) to a player car.
export function applyBuild(car,build,id,opts={}){
 if(!car)return null
 const s=prepare(car,id)
 const b=normalize(build,s.key)
 s.detail=opts.detail??s.detail??2
 // Expensive sections (body kit meshes, livery atlas, underglow) rebuild only when their inputs change.
 s.sig??={}
 const sig=(k,v)=>{const j=JSON.stringify(v);if(!opts.force&&s.sig[k]===j)return false;s.sig[k]=j;return true}
 if(sig('paint',[b.paint,b.finish,b.color2,b.wrap]))setPaint(s,b)
 if(sig('livery',[b.livery,s.detail]))setLiveryLayer(s,b)
 setZones(s,b);setTrim(s,b)
 if(sig('body',[b.body,b.plate]))setBody(s,b)
 setWheels(s,b);setStance(s,b)
 if(sig('glow',[b.glow,b.interior]))setGlow(s,b)
 s.build=b
 // pose once so a parked car shows the new stance immediately
 pre(s,{time:s.t,speed:s.speed??0});post(s,{time:s.t},false);return s
}
export function buildState(car){return ST.get(car)||null}
// Car body measurements (for camera shots in the workshop): metres, car body space.
export function carMetrics(car){const s=ST.get(car);return s?{...s.M,wheels:s.wheels.map(w=>({axle:w.axle,x:w.x,z:w.z,R:w.R,side:w.sx}))}:null}
