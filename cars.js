import * as T from './lib/three.module.min.js'
import {mergeGeometries} from './lib/BufferGeometryUtils.js'
import {painted} from './scenery.js?v=9'
import {buildVehicle} from './fleet.js?v=7'
import {fleet,lampPosition} from './fleet-spec.js?v=7'
import {specs} from './power.js?v=10'
import {look,prepareRotors,upgrade} from './paint.js?v=2'
import './hq.js?v=2'
function part(root,geometry,mat,x=0,y=0,z=0){
 const mesh=new T.Mesh(geometry,mat);root.add(mesh);mesh.position.set(x,y,z);return mesh
}
const shadowMat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:painted(256,512,(c,w,h)=>{
 c.filter='blur(16px)';c.fillStyle='#08060cdb';c.fillRect(32,36,192,440);c.fillStyle='#00000085';c.fillRect(37,43,182,420)
})})
function shadow(root){
 const s=part(root,new T.PlaneGeometry(2.91,5.53),shadowMat,0,.025,0)
 s.rotation.x=-Math.PI*.5;s.name='contact'
}
const trafficGlow=painted(64,64,c=>{
 const g=c.createRadialGradient(32,32,0,32,32,32)
 g.addColorStop(0,'#fff');g.addColorStop(.21,'#fffb');g.addColorStop(.53,'#fff5');g.addColorStop(1,'#fff0')
 c.fillStyle=g;c.fillRect(0,0,64,64)
})
const stopLamp=new T.SpriteMaterial({map:trafficGlow,color:0xff1007,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
const signalLamp=new T.SpriteMaterial({map:trafficGlow,color:0xff8704,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
export function trafficModel(index){
 const car=buildVehicle(index)
 const [, ,width,length]=fleet[index]
 const [x,y,z]=lampPosition(index)
 const s=part(car,new T.PlaneGeometry(width*1.49,length*1.22),shadowMat,0,.022,0)
 s.rotation.x=-Math.PI/2
 for(const side of [-1,1]){
  const head=new T.Sprite(new T.SpriteMaterial({map:trafficGlow,color:0xfff5da,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.72}))
  head.position.set(side*x,y,-length/2-.05);head.scale.set(.79,.37,1);car.add(head)
  for(const isSignal of [false,true]){
   const lamp=new T.Sprite(isSignal?signalLamp:stopLamp)
   lamp.position.set((x+(isSignal?.069:0))*side,y-(isSignal?.056:0),z+.079)
   lamp.scale.set(isSignal?.5:.81,isSignal?.36:.42,1)
   lamp.name=isSignal?'signal'+side:'brake'+side
   lamp.visible=false
   car.add(lamp)
  }
 }
 return car
}
let weave
function twill(o){
 if(!weave){
  weave=painted(128,128,(ctx,w,h)=>{
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const axis=((Math.floor(x/8)+Math.floor(y/8))%4)<2
    const a=axis?x:y,b=axis?y:x
    const t=Math.round((axis?218:158)+Math.sin(a*.39)*19+Math.sin(b*3)*6)
    ctx.fillStyle='rgb('+t+','+t+','+(t+7)+')';ctx.fillRect(x,y,1,1)
   }
  })
  weave.wrapS=weave.wrapT=T.RepeatWrapping
 }
 const p=o.geometry.attributes.position
 const uv=new Float32Array(p.count*2)
 for(let i=0;i<p.count;i++){
  uv[i*2]=(p.getX(i)+.78*p.getY(i))*6.1
  uv[2*i+1]=(p.getZ(i)+p.getY(i)*.43)*6.1
 }
 o.geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
 o.material.map=weave;o.material.roughness=.215;o.material.metalness=.39
}
// Models written by Tools/cars/import-car.mjs carry extras.redline.hq. Their geometry is
// quantized (meshopt); it is turned back into plain floats so merging and crash deformation
// can rewrite positions freely.
function floatify(g){
 for(const [k,a] of Object.entries(g.attributes)){
  if(a.array instanceof Float32Array&&!a.isInterleavedBufferAttribute&&!a.normalized)continue
  const n=a.count,s=a.itemSize,f=new Float32Array(n*s),get=['getX','getY','getZ','getW']
  for(let i=0;i<n;i++)for(let j=0;j<s;j++)f[i*s+j]=a[get[j]](i)
  g.setAttribute(k,new T.BufferAttribute(f,s))
 }
}
export function playerModel(src,id=0){
 const S=specs[id],L=S.look,gen2=S.gen>1,hq=!!src.userData?.redline?.hq
 const calipers=[]
 if(hq)src.traverse(o=>{if(o.isMesh)floatify(o.geometry)})
 const root=new T.Group(),body=new T.Group(),wheels=[];root.add(body);body.add(src);src.rotation.y=Math.PI
 const lamps=new T.MeshStandardMaterial({color:0xf63223,emissive:0xff0602,emissiveIntensity:1.15,side:T.DoubleSide})
 let brakeLight,flap,head;const paint=[]
 src.traverse(o=>{
 if(/^wheel_(front|rear)_[LR]$/.test(o.name))wheels.push(o)
 if(/^caliper_front_[LR]$/.test(o.name))calipers.push(o)
 if(!o.isMesh)return
 o.receiveShadow=true;o.castShadow=true
 if(Array.isArray(o.material))return
 const name=o.material.name||''
 o.material.side=T.DoubleSide
 if(/Carbon_rear_wing_element0*1$/.test(o.name))flap=o
 if(gen2&&name.includes('carbon twill'))twill(o)
 if(hq&&name===S.paintName){o.material.envMapIntensity=1.25;o.material.roughness=.2;o.material.metalness=.45;paint.push(o.material)}
 if(!hq&&name===S.paintName&&!gen2)paint.push(o.material)
 if(!hq&&gen2&&name===S.paintName){
  o.material.envMapIntensity=1.32;o.material.roughness={m5:.242,rcf:.205,zr1x:.18,r8:.2,jesko:.15}[S.key]??.16;paint.push(o.material)
 }
 if(name==='Headlamp'||name==='LED white')head=o.material
 if(name==='Carrara white metallic'){
  o.material.color.setHex(0xe4e9ec);o.material.roughness=.22;o.material.metalness=.15
  o.material.envMapIntensity=1.04
 }
 if(name.includes('tail LEDs')||o.name.includes('tail_LEDs'))o.material=lamps
 if(name.includes('glazing')&&!hq){o.material.metalness=.72;o.material.roughness=.09;o.material.color.setHex(0x123458)}
 if(o.name.startsWith('Wing_LED_brake_light')){
  brakeLight=o.material.clone();o.material=brakeLight;brakeLight.emissive.setHex(0xff0a03)
 }
 })
 // Physically based path: rotors get their own (heat-glow) materials before merging.
 const rotors=look.enabled?prepareRotors(src,wheels):null
 // Bake static components into material groups in body coordinates. Wheels
 // and their child meshes keep their own pivots and animation transforms.
 src.updateMatrixWorld(true)
 const toLocal=src.matrixWorld.clone().invert(),sets=new Map()
 function collect(o){
  if(wheels.includes(o)||calipers.includes(o)||o===flap||Array.isArray(o.material))return
  if(o.isMesh&&!o.children.length){
   const key=o.material.uuid+':'+Object.keys(o.geometry.attributes).sort().join('/')
   if(!sets.has(key))sets.set(key,[])
   sets.get(key).push(o)
  }
  for(const child of o.children)collect(child)
 }
 collect(src)
 for(const pieces of sets.values()){
  if(pieces.length<2)continue
  const data=pieces.map(o=>o.geometry.clone().applyMatrix4(toLocal.clone().multiply(o.matrixWorld)))
  const combined=mergeGeometries(data)
  if(!combined)continue
  const group=part(src,combined,pieces[0].material)
  group.castShadow=group.receiveShadow=true
  for(const p of pieces)p.removeFromParent()
 }
 // Keep the pivot, combine the hardware within each wheel into one mesh per material.
 for(const wheel of wheels){
  const inv=wheel.matrixWorld.clone().invert(),parts=new Map()
  wheel.traverse(o=>{
   if(!o.isMesh||Array.isArray(o.material)||o.children.length||o===wheel)return
   const key=o.material.uuid+Object.keys(o.geometry.attributes).sort().join()
   if(!parts.has(key))parts.set(key,[])
   parts.get(key).push(o)
  })
  for(const pieces of parts.values()){
   if(pieces.length<2)continue
   const geo=mergeGeometries(pieces.map(o=>o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))))
   if(!geo)continue
   const batch=part(wheel,geo,pieces[0].material);batch.castShadow=true;batch.receiveShadow=true
   pieces.forEach(o=>o.removeFromParent())
  }
 }
 const glowMap=painted(128,128,c=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.16,'#ffffff9f');g.addColorStop(.5,'#ffffff37');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,128,128)})
 const glow=new T.SpriteMaterial({map:glowMap,color:0xff1908,depthWrite:false,blending:T.AdditiveBlending,transparent:true})
 const fire=new T.SpriteMaterial({map:glowMap,color:0xffae43,depthWrite:false,blending:T.AdditiveBlending,transparent:true})
 const tail=L.tail,lampY=L.lampY
 for(let k of [-1,1]){
 let lens=new T.Sprite(glow);body.add(lens);lens.position.set(k*(L.lampX??(gen2?.60:.688)),lampY,tail);lens.scale.set(hq?.6:.85,hq?.27:.36,1)
 let jet=new T.Sprite(fire);body.add(jet);jet.position.set(k*L.jet,L.jetY??(id===1?.598:.27),L.jetZ??(gen2?tail+.013:id?2.52:2.415));if(L.center)jet.scale.set(.3,.3,1)
 if(L.quad){let j2=new T.Sprite(fire);body.add(j2);j2.position.set(k*L.jet*.35,L.jetY,L.jetZ);j2.scale.set(.2,.2,1)};jet.scale.set(.24,.235,1)
 if(L.pair){let j2=new T.Sprite(fire);body.add(j2);j2.position.set(k*L.pair,L.jetY,L.jetZ-.01);j2.scale.set(.21,.21,1);jet.scale.set(.21,.21,1)}
 }
 const jets=[],blink=[],lamps3=[]
 const torch=new T.PointLight(0xff6e1d,0,3,2);torch.position.set(0,L.jetY?L.jetY+.2:.53,L.jetZ?L.jetZ+.55:2.96);body.add(torch)
 for(let s of [-1,1]){
  const b=new T.Sprite(signalLamp);b.position.set(s*(L.signalX??(gen2?.728:.83)),lampY,tail);b.scale.set(.46,.22,1);body.add(b);blink.push(b)
  if(id===1){
   for(let j=0;j<3;j++){
    const jet=part(body,new T.ConeGeometry([.092,.071,.046][j],1,12),new T.MeshBasicMaterial({color:[0x485aff,0xff6421,0xffefa1][j],blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.81}),s*(L.cone??.367),L.coneY??.598,L.coneZ??2.51)
    jet.rotation.x=Math.PI/2;jets.push([jet,j])
   }
  }
 }
 const spot=new T.SpotLight(0xfff6db,0,52,.41,.59,1.6)
 spot.position.set(0,.74,-2.14);spot.target.position.set(0,-.8,-16);root.add(spot,spot.target)
 const saved=[]
 // Body damage: dents from each solid hit (drive.dents, sized by damage.js tiers) and, when TOTALED,
 // the crumpled end. Always rebuilt from the original vertices, so dents never compound or drift.
 function sculpt(d,total){
  if(!saved.length){
   root.updateWorldMatrix(true,true)
   const inverse=root.matrixWorld.clone().invert()
   src.traverse(o=>{
    if(!o.isMesh||!o.geometry.attributes.position)return
    const mat=inverse.clone().multiply(o.matrixWorld);o.geometry=o.geometry.clone()
    const attr=o.geometry.attributes.position;saved.push({attr,original:attr.array.slice(),mat,inv:mat.clone().invert()})
   })
  }
  const v=new T.Vector3(),side=d.impact?.side||1,f=d.impact?.front||1,dents=d.dents||[]
  const hw=(d.spec?.width||1.95)*.5,hl=(d.spec?.length||4.6)*.5
  for(let {attr,original,mat,inv} of saved){
   for(let j=0;j<attr.count;j++){
    v.fromArray(original,3*j).applyMatrix4(mat)
    for(const k of dents){
     const dx=v.x-k.side*hw*.82,dz=v.z+k.front*hl*.9,dy=v.y-.6,r2=(dx*dx+dz*dz*.6+dy*dy*.9)/1.1
     if(r2<1){const w=(1-r2)*(1-r2)*k.k;v.x-=k.side*w*.75;v.z+=k.front*w*.7;v.y-=w*.16;v.x+=w*.16*Math.sin(v.z*29+v.y*11)}
    }
    if(total){
     let w=Math.min(1,Math.max(0,-v.z*f-1.14))*(.83+.19*v.x*side)
     v.z+=f*w*(.53+.075*Math.sin(v.x*25+v.y*3));v.y+=w*(.16+.092*Math.cos(v.z*23+v.x*6))
     v.x+=w*.094*Math.sin(v.y*8)
    }
    v.applyMatrix4(inv);attr.setXYZ(j,v.x,v.y,v.z)
   }
   attr.needsUpdate=true
  }
 }
 let shaped=0,owner=null
 shadow(root)
 const api={root,update,paint,body,ride:0,hq,calipers,spot}
 if(look.enabled)upgrade(api,S,wheels,rotors)
 function update(d){
 api.tick?.(d)
 const want=(d.dents?.length||0)+(d.total&&d.elapsed>=.32?100:0)
 if(want!==shaped||d!==owner&&want){
  if(want)sculpt(d,want>=100)
  else{for(let a of saved){a.attr.array.set(a.original);a.attr.needsUpdate=true}}
  shaped=want
 }
 owner=d
 // a smashed headlamp flickers on a bad connection
 spot.intensity=d.lights?215*(d.lampOut&&Math.sin(d.time*37)*Math.sin(d.time*5.3)>.42?.12:1):0
 if(head)head.emissiveIntensity=d.lights?3.1:1.25
 if(flap)flap.rotation.x=S.activeWing?(d.braking&&d.speed>14?.62:d.speed>58?-.02:.1):d.braking?.25:-.04
 torch.intensity=d.flash&&(id===1||gen2)?d.burst*(id===1?7:2.1):0
 for(let [jet,j] of jets){
  jet.visible=d.flash>0;const len=(.98-j*.29)*d.burst*Math.min(1,d.flash*10)*(.93+.13*Math.sin(310*d.time))
  jet.scale.y=len;jet.position.z=(L.coneZ??2.5)+len*.48
 }
 blink.forEach((b,i)=>b.visible=d.signal===i*2-1&&d.time%.7<.37)
 for(let o of wheels){o.rotation.z=d.total&&d.elapsed>=.32&&o.name.includes(d.impact.front>0?'front':'rear')?.32:0;o.rotation.order='YXZ';o.rotation.x=o.name.includes("rear")?d.rearSpin??d.spin:d.spin;if(o.name.includes('front'))o.rotation.y=-d.steer*.25}
 for(let c of calipers){c.rotation.order='YXZ';c.rotation.y=-d.steer*.25}
 body.rotation.z=d.roll;body.rotation.x=d.pitch
 body.position.y=d.heave-(d.total?.055:0)-api.ride
 if(brakeLight)brakeLight.emissiveIntensity=d.braking?4:.1;lamps.emissiveIntensity=d.braking?4.5:.82;glow.opacity=d.braking?1.2:.36;fire.opacity=d.flash>0?(gen2?.76*d.burst:1.4):0
 }
 return api
}
