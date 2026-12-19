import {island} from './district.js?v=12'
import {pose} from './island.js?v=8'
import * as T from './lib/three.module.min.js'
import {GLTFLoader} from './lib/GLTFLoader.js'
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js'
import {makeMaterials} from './scenery.js?v=9'
import {chunk,CHUNK,worldMaterials} from './scenery3.js?v=2'
import {Land} from './land.js?v=2'
import {LOOP} from './route.js?v=1'
import {landscape} from './environment.js?v=8'
import {fleet} from './fleet-spec.js?v=7'
import {playerModel,trafficModel} from './cars.js?v=12'
import {specs} from './power.js?v=10'
import {clamp,frame,point,mix,approach,HALF} from './drive.js?v=10'
import {look} from './paint.js?v=2'
import {Post} from './post.js?v=4'
import {presets} from './graphics-presets.js?v=3'
import {upgradeRoad} from './asphalt.js?v=3'
import {Atmos} from './atmos.js?v=3'
import {ssr,light as goldLight,GoldenProbe,goldenDome,litFoliage,lineMaterial,tufts} from './golden.js?v=1'
import {wet,wetPaint} from './wet.js?v=1'
const rad=Math.PI/180
// Aerial perspective: exponential (not squared) distance fog, so the near world stays crisp while
// mountains and the skyline fade naturally over several kilometres, plus height fog that settles in
// the valleys (Foggy Mountain Morning). The world's Haze passes its three numbers through the linear
// fog uniforms: fogNear < 0 marks it (-density), fogFar packs the fog floor and the valley density.
// Ordinary linear fog (the garage) keeps a positive fogNear and is unchanged.
T.ShaderChunk.fog_pars_vertex=T.ShaderChunk.fog_pars_vertex.replace('varying float vFogDepth;','varying float vFogDepth;varying vec3 vFogView;')
T.ShaderChunk.fog_vertex=T.ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z;','vFogDepth = - mvPosition.z;vFogView = mvPosition.xyz;')
T.ShaderChunk.fog_pars_fragment=T.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;','varying float vFogDepth;varying vec3 vFogView;')
T.ShaderChunk.fog_fragment=`#ifdef USE_FOG
 #ifdef FOG_EXP2
  float fogFactor=1.0-exp(-fogDensity*vFogDepth);
 #else
  float fogFactor;
  if(fogNear<0.){
   float dist=length(vFogView),rise=dot(vFogView,viewMatrix[1].xyz);
   float floorY=floor(fogFar)-4000.,valley=fract(fogFar)*.03,H=38.;
   float k0=exp(-clamp((cameraPosition.y-floorY)/H,0.,40.)),t=clamp(rise/H,-7.,40.);
   float g=abs(t)<1e-3?1.:(1.-exp(-t))/t;
   fogFactor=1.0-exp(-(-fogNear*dist+valley*dist*min(1.,k0*g)));
  }else fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
 #endif
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);
#endif`
const FOG=.00036
class Haze extends T.Fog{
 constructor(color,density){super(color,-density,4000);this.isHaze=true}
 set(density,floorY,valley){this.near=-Math.max(1e-7,density);this.far=Math.round(floorY)+4000+Math.min(.999,Math.max(0,valley))}
}
export class World{
 constructor(canvas,onload,id=0){this.id=id;
 this.canvas=canvas;this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(58,1,.065,9000)
 const opts={powerPreference:'high-performance',alpha:false,antialias:true}
 const context=canvas.getContext('webgl2',opts)
 if(!context)throw Error('WebGL 2 is unavailable')
 const debug=context.getExtension('WEBGL_debug_renderer_info')
 this.gpu=debug?context.getParameter(debug.UNMASKED_RENDERER_WEBGL):''
 this.software=/swiftshader|llvmpipe|software|microsoft basic|virtualbox/i.test(this.gpu)
 // Every device gets the physically based renderer. A software GPU is reported by graphics.js,
 // never downgraded. ?lowpower=1 is an automated-test switch only (fast functional runs on
 // headless software GL); nothing in the game sets it.
 this.lowPower=/[?&]lowpower=1(&|$)/.test(location.search)
 look.enabled=!this.lowPower

 this.renderer=new T.WebGLRenderer({canvas,context,...opts})
 const render=this.renderer
 // Physically based path: scene-linear lighting, ACES Filmic display transform. The low-power fallback keeps its tuned untonemapped look.
 if(!this.lowPower){render.toneMapping=T.ACESFilmicToneMapping;render.toneMappingExposure=presets[1].exposure}
 this.maxDpr=Math.min(devicePixelRatio,1.7,Math.sqrt(2600000/(innerWidth*innerHeight)))
 this.dpr=this.lowPower?Math.min(.72,Math.sqrt(387000/(innerWidth*innerHeight))):this.maxDpr
 render.shadowMap.enabled=!this.lowPower;render.shadowMap.type=T.PCFSoftShadowMap
 const sun=this.sun=new T.DirectionalLight(0xffefd8,2.25)
 this.scene.add(sun,sun.target)
 sun.castShadow=true
 const shadow=sun.shadow
 shadow.mapSize.set(2048,2048)
 Object.assign(shadow.camera,{near:.5,far:245,left:-48,right:48,top:58,bottom:-58})
 shadow.camera.updateProjectionMatrix();shadow.normalBias=.024;shadow.bias=-.00016
 this.hemi=new T.HemisphereLight(0xe5efff,0xcbb298,1.27)
 this.scene.add(this.hemi);this.scene.fog=new Haze(0xd8e2e9,FOG)
 this.scene.background=new T.Color(0xc5ddf2)
 this.loaded=this.load(onload)
 this.chunks=new Map();this.ai=[];this.xcam=0;this.frames=0;this.slow=0;this.tc=new T.Color()
 }
 async load(progress){
 const t=new T.TextureLoader(),loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 let count=0
 const tex=async url=>{const pic=await t.loadAsync(url);pic.colorSpace=T.SRGBColorSpace;progress(++count);return pic}
 const [rs,env,rock,alpine,coast]=await Promise.all([loader.loadAsync(specs[this.id].glb+'.glb?v=10').then(x=>{progress(++count);return x.scene}),landscape(),...['rock_face_03.jpg','alpine.jpg','coast.jpg'].map(tex)])
 const asTexture=canvas=>{const m=new T.CanvasTexture(canvas);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;return m}
 this.mats=worldMaterials(makeMaterials({road:asTexture(env.asphalt),rock,earth:asTexture(env.grass),foliage:[env.trees[0],env.trees[3],null,env.trees[4],env.brushes[0],env.trees[5],...env.firs,tufts()].map(e=>e?asTexture(e):null)}))
 const grass=asTexture(env.grass);grass.wrapS=grass.wrapT=T.RepeatWrapping
 const rockT=rock.clone();rockT.wrapS=rockT.wrapT=T.RepeatWrapping;rockT.needsUpdate=true
 const tile=(img,srgb=true)=>{const m=new T.Texture(img);m.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=8;m.needsUpdate=true;return m}
 const P=env.pass,gravel=tile(P.gravel)
 this.mats.gravel=new T.MeshStandardMaterial({map:gravel,color:0xc9c4ba,roughness:.95})
 this.mats.line=lineMaterial()
 if(!this.lowPower)for(const [k,m] of Object.entries(this.mats))if(/^leaf/.test(k))litFoliage(m,k==='leaf9'||k==='leaf4')
 this.land=new Land(this.scene,{grass,rock:rockT,grass2:tile(P.grass),grassN:tile(P.grassN,false),rock2:tile(P.rock),rockN:tile(P.rockN,false),gravel})
 this.land.facades.forEach((m,k)=>this.mats['facade'+k]=m)
 if(!this.lowPower)upgradeRoad(this.mats.road,env.asphalt)
 this.skies=[alpine,coast]
 // A sharp background and a small separate reflection probe avoid filtering the full panorama each time the weather changes.
 this.sky=new T.Mesh(new T.SphereGeometry(505,60,34),new T.MeshBasicMaterial({map:alpine,depthWrite:false,fog:false}))
 if(!this.lowPower){goldenDome(this.sky.material);this.golden=new GoldenProbe()}
 this.sky.geometry.scale(-1,1,1);this.sky.renderOrder=-90;this.scene.add(this.sky)
 this.probes=this.skies.map(tex=>{
 const c=document.createElement('canvas');c.width=this.lowPower?256:1024;c.height=c.width/2
 c.getContext('2d').drawImage(tex.image,0,0,c.width,c.height)
 const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;m.mapping=T.EquirectangularReflectionMapping;return m
 })
 if(this.lowPower){
 for(const [k,m] of Object.entries(this.mats)){
 if(m.isMeshStandardMaterial)this.mats[k]=new T.MeshLambertMaterial({color:m.color,map:m.map,side:m.side})
 if(m.map)m.map.anisotropy=2
 }
 }
 this.player=playerModel(rs,this.id);this.scene.add(this.player.root)
 if(this.lowPower){
 const cache=new Map()
 this.player.root.traverse(o=>{
 if(!o.isMesh||!o.material.isMeshStandardMaterial)return
 const m=o.material
 if(!cache.has(m)){
 let fast=new T.MeshPhongMaterial({color:m.color,emissive:m.emissive,emissiveIntensity:m.emissiveIntensity,map:m.map,side:T.DoubleSide,shininess:48,specular:0x454544})
 if(m.roughness<.32&&m.emissiveIntensity===1){
 fast.onBeforeCompile=shader=>{
 shader.uniforms.reflection={value:this.probes[0]}
 shader.fragmentShader='uniform sampler2D reflection;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
 vec3 viewDirection=normalize(vViewPosition);
 vec3 refl=inverseTransformDirection(reflect(-viewDirection,normal),viewMatrix);
 vec2 coords=vec2(atan(refl.z,refl.x)*0.159155+0.5,asin(clamp(refl.y,-1.0,1.0))*0.31831+0.5);
 outgoingLight+=texture2D(reflection,coords).rgb*(0.22+0.46*pow(1.-abs(dot(viewDirection,normal)),3.));
 #include <opaque_fragment>
 `)
 }
 }
 cache.set(m,fast)
 }
 o.material=cache.get(m)
 })
 }
 const models=this.models=fleet.map((_,i)=>trafficModel(i))
 this.cache=new Map([[this.id,this.player]])
 this.proxy=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({roughness:.36,metalness:.4}),192)
 this.proxy.frustumCulled=false;this.scene.add(this.proxy)
 this.tr=new T.Object3D();this.col=new T.Color()
 for(let i=0;i<96;i++){const v=models[i%models.length].clone();v.userData.type=i%models.length;this.ai.push(v);this.scene.add(v)}
 this.atmos=new Atmos(this)
 this.resize()
 }
 async select(id){
 if(id===this.id)return
 if(!this.cache.has(id)){
 const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(specs[id].glb+'.glb?v=10')
 this.cache.set(id,playerModel(gltf.scene,id))
 }
 this.scene.remove(this.player.root);this.id=id;this.player=this.cache.get(id);this.scene.add(this.player.root)
 }
 resize(){
 const w=innerWidth,h=innerHeight;this.renderer.setSize(Math.round(w*this.dpr),Math.round(h*this.dpr),false)
 this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
 this.post?.setSize(this.canvas.width,this.canvas.height)
 }
 // Detailed road chunks: the stretch from 384 m behind to 640 m ahead, plus any part of the loop
 // that passes within 330 m (switchback legs, the road seen across the bay). Keys are lap-wrapped.
 road(s,cx,cz){
 const n=LOOP/CHUNK,k=Math.floor(s/CHUNK),wrap=i=>((i%n)+n)%n
 const key=k+':'+Math.round(cx/64)+':'+Math.round(cz/64)
 if(this.lastKey===key)return
 this.lastKey=key;this.lastK=k
 if(!this.centres){this.centres=[];for(let i=0;i<n;i++){const f=frame(i*CHUNK+CHUNK/2);this.centres.push([f.x,f.z])}}
 const want=new Set(),behind=new Set()
 for(let i=k-3;i<=k+4;i++){want.add(wrap(i));if(i<k-1)behind.add(wrap(i))}
 for(let i=0;i<n;i++){const c=this.centres[i];if((c[0]-cx)**2+(c[1]-cz)**2<330*330){want.add(i);behind.delete(i)}}
 this.behind=behind
 for(let [i,g] of this.chunks){
 if(!want.has(i)){this.scene.remove(g);for(let o of g.children)o.geometry.dispose();this.chunks.delete(i)}
 }
 for(const i of want){
 if(!this.chunks.has(i)){const g=chunk(i,this.mats);this.chunks.set(i,g);this.scene.add(g)}
 }
 }
 // Valley fog lies about 40 m under the road and follows it slowly, so climbing the pass lifts you
 // out of it and the valleys below fill with white.
 fogFloor(d,p,dt){const t=p.y-40;this.floorY=this.floorY==null||Math.abs(t-this.floorY)>120?t:this.floorY+(t-this.floorY)*Math.min(1,(dt||0)*.8);return this.floorY}
 light(d,p,dt){
 const idx=+d.city
 if(this.idx!==idx){
 this.idx=idx
 this.sky.material.map=this.skies[idx]
 this.sky.rotation.y=(d.city?49:5)*rad
 if(!this.lowPower)this.scene.environment=this.probes[idx]
 this.scene.environmentRotation.y=this.sky.rotation.y
 }
 // Route lighting x time of day x weather (atmos.js). Photo mode may override it afterwards.
 const A=this.atmos.mood(d,dt),c=this.tc
 this.scene.backgroundIntensity=(d.city?1.13:1.24)*A.bg
 this.sky.material.color.setRGB(...A.tint)
 this.scene.fog.color.setHex(d.city?0xffdec4:0xc9d8e5).multiply(c.setRGB(...A.fogMul));this.scene.fog.set(FOG*A.fog,this.fogFloor(d,p,dt),A.valley||0)
 this.sun.color.setHex(d.city?0xffcd9b:0xffedcf).multiply(c.setRGB(...A.sunTint))
 this.hemi.color.setHex(0xe5efff).multiply(c.setRGB(...A.hemiTint));this.hemi.groundColor.setHex(0xcbb298).multiply(c.setRGB(...A.ground))
 if(!this.lowPower&&!this.postRender)this.renderer.toneMappingExposure=(presets[this.q]?.exposure??1)*A.exposure
 // Closely spaced ceiling lights move across the paint as the car passes through.
 const shelter=d.tunnel?1:0
 this.enclosure=(this.enclosure??0)*.66+shelter*.34
 const k=this.enclosure
 this.scene.environmentIntensity=(d.city?1.08:.96)*A.env*(1-.73*k)
 this.sun.intensity=(d.city?2.8:2.3)*A.sun*(1-.89*k)
 this.hemi.intensity=(this.lowPower?2.55*Math.max(A.hemi,.2):(d.city?1.1:1.4)*A.hemi)*(1-.19*k)
 if(!this.portal){
  this.portal=new T.PointLight(0xffedd8,0,11,2)
  this.scene.add(this.portal)
 }
 const offset=(d.s+4)%8-4
 this.portal.position.set(p.x-p.sin*offset,p.y+5.89,p.z+p.cos*offset)
 this.portal.intensity=53*k*(1-.05*offset*offset)
 const x=p.x+p.sin*19,y=p.y,z=p.z-p.cos*19
 this.sun.target.position.set(x,y,z);this.sun.position.set(x-63,y+(d.city?43:69)*A.elev,z-43)
 // golden hour: sky dome, reflection probe, haze and foliage all take their light from the same sun
 if(this.golden){
  const G=A.gold||0,L=goldLight,s=this.sunDir??=new T.Vector3();s.copy(this.sun.position).sub(this.sun.target.position).normalize()
  L.uSunDir.value.copy(s);L.uGold.value=G
  if(G>0)this.scene.fog.color.lerp(c.setRGB(.80,.555,.385),G)
  const want=G>.5?this.golden.get(this.renderer,s):this.probes[idx]
  if(this.scene.environment!==want){this.scene.environment=want;this.scene.environmentRotation.y=want===this.golden.rt.texture?0:this.sky.rotation.y}
  L.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity*.36)
  L.uAmbCol.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity*.3+this.scene.environmentIntensity*.2)
 }
 }
 draw(d,dt,lookBack){
 const q=d.settings.quality??1
 if(q!==this.q){
  const pr=presets[q]??presets[1]
  const big=!this.lowPower&&pr.budget
  this.maxDpr=Math.min(devicePixelRatio,big?2:1.7,Math.sqrt((big||2600000)/(innerWidth*innerHeight)))
  this.q=q;this.dpr=Math.min(this.maxDpr,pr.dpr)
  this.renderer.shadowMap.enabled=!this.lowPower&&q>0
  const map=this.sun.shadow
  map.mapSize.setScalar(this.lowPower?[512,1024,1536,2048,2048][q]:pr.shadow);if(map.map){map.map.dispose();map.map=null}
  this.post?.dispose();this.post=null
  this.resize()
  if(!this.lowPower){
   if(!this.postRender)this.renderer.toneMappingExposure=pr.exposure
   if(pr.post)try{this.post=new Post(this.renderer,this.scene,this.camera,pr.post)}catch(e){console.warn('Post-processing unavailable',e);this.post=null}
  }
 }
 if(d.roam&&!this.district){this.district=island(this.mats);this.scene.add(this.district)}
 if(this.district)this.district.visible=d.roam
 if(!d.roam){const f=frame(d.s);this.road(d.s,f.x,f.z)}
 const p=d.roam?pose(d.x,d.n,d.heading):frame(d.s),v=d.speed/82,t=d.time,cam=this.camera,aspect=cam.aspect
 this.light(d,p,dt)
 const car=this.player.root
 car.position.set(...point(p,d.offset,d.roam?.057:.022))
 car.rotation.set(p.slope,p.yaw-Math.atan(d.lateral/Math.max(23,d.speed*.8))*.89-(d.roam?0:d.driftAngle||0),0,"YXZ")
 this.player.update(d)
 const mode=lookBack?3:d.cam
 for(let [i,g] of this.chunks){g.visible=!d.roam&&(mode===3||!this.behind?.has(i));for(const m of g.children)if(m.userData.grass)m.visible=q>1}
 if(this.land){this.land.group.visible=this.land.far.visible=this.land.ribbon.visible=!d.roam}
 car.visible=mode===0
 let lod=0
 const night=this.atmos.k.night>.45
 for(let i=0;i<this.ai.length;i++){
 const ai=d.traffic[i];let obj=this.ai[i];obj.visible=false
 if(!ai)continue
 const z=d.roam?Math.hypot(ai.x-d.x,ai.n-d.n):ai.s-d.s
 if(Math.abs(z)>[185,260,335,390,450][q])continue
 if(!d.roam&&!d.total&&(mode===3?z>6:z< -12))continue
 const f=d.roam?pose(ai.x,ai.n,ai.heading):frame(ai.s),pos=point(f,d.roam?0:ai.x,d.roam?.059:.018)
 const yaw=f.yaw-Math.atan2(ai.vx,Math.max(ai.v,2))
 if(Math.abs(z)>[65,95,140,175,210][q]){
  const tr=this.tr,a=fleet[ai.type];tr.rotation.set(f.slope,yaw,0,'YXZ')
  tr.position.set(...pos);tr.position.y+=a[5]/2;tr.scale.set(a[2],a[5],a[3]);tr.updateMatrix()
  this.proxy.setMatrixAt(lod,tr.matrix);this.proxy.setColorAt(lod++,this.col.setHex(a[1]))
  tr.position.y+=a[4]*.49;tr.scale.set(a[2]*.82,a[4]-a[5],a[3]*.62);tr.updateMatrix()
  this.proxy.setMatrixAt(lod,tr.matrix);this.proxy.setColorAt(lod++,this.col.setHex(0x253346))
  continue
 }
 if(obj.userData.type!==ai.type){
  this.scene.remove(obj)
  obj=this.ai[i]=this.models[ai.type].clone()
  obj.userData.type=ai.type;this.scene.add(obj)
 }
 obj.visible=true;obj.position.set(...pos);obj.rotation.set(f.slope+(ai.brake?-.012:0),yaw,ai.vx*.018,'YXZ')
 if(d.total&&d.impact.car===ai){
  const t=1-Math.exp(-d.elapsed*2)
  const push=Math.max(0,1-d.elapsed/.35)*.49
  obj.position.y+=Math.sin(t*Math.PI)*.29;obj.position.x+=t*.5*d.impact.side*p.cos+push*p.sin;obj.position.z+=t*.5*d.impact.side*p.sin-push*p.cos;obj.rotation.y+=t*.34*d.impact.side
 }
 for(const piece of obj.children)if(piece.name==='spokes'){
  piece.visible=Math.abs(z)<55
  piece.rotation.x=-ai.spin
 }
 for(const side of [-1,1]){
  obj.getObjectByName('brake'+side).visible=ai.brake>0||night
  obj.getObjectByName('signal'+side).visible=ai.signal===side&&t%0.72<.39
 }
 }
 this.proxy.count=lod;this.proxy.instanceMatrix.needsUpdate=true;if(this.proxy.instanceColor)this.proxy.instanceColor.needsUpdate=true
 this.xcam=approach(this.xcam,d.offset,dt===0?500:9,dt||1)
 // ---- camera rig: the camera is mounted on a spring-damper, not bolted to the car ----------------
 // Longitudinal g pushes the chase camera back / pulls it in and nods the view; lateral motion sways it.
 // Shifts give a short kick (torque cut then re-engagement) and a 1–2° FOV punch. Vibration is layered,
 // speed- and engine-driven, and heavily restrained inside the car so the horizon stays readable.
 const rig=this.rig??={z:0,zv:0,x:0,xv:0,p:0,pv:0,r:0,rv:0,fov:0,lastShift:0,lastLat:0}
 const h=Math.min(Math.max(dt,0),.05)
 if(h>0){
  const latAcc=clamp((d.lateral-rig.lastLat)/h,-30,30);rig.lastLat=d.lateral
  const spring=(k,target,w,z)=>{const a=w*w*(target-rig[k])-2*z*w*rig[k+'v'];rig[k+'v']+=a*h;rig[k]+=rig[k+'v']*h}
  spring('z',-clamp(d.surge,-15,12)*.042,7.5,.55)              // metres along the arm (+ = closer to the car)
  spring('x',d.lateral*.083+latAcc*.004,6.5,.6)                // metres sideways
  spring('p',-clamp(d.surge,-15,12)*.0021,9,.5)                // radians of nod (braking = nose-down view)
  spring('r',-latAcc*.0016-d.roll*.25,8,.6)                    // radians of camera roll
  // shift kick on the rising edge of a new gear change
  if(d.shiftTime>rig.lastShift+.02){
   const load=d.shifting>0?.55+.45*d.throttle:.5
   rig.zv+=(d.shifting>0?1.7:-1.1)*load;rig.pv+=(d.shifting>0?.07:-.05)*load
   rig.fov+=d.shifting>0?1.6*load:-.8
  }
  rig.lastShift=d.shiftTime
  rig.fov*=Math.exp(-h*6.5)
 }
 // layered vibration: incommensurate partials so it never reads as a loop; road texture grows with v²,
 // engine shake near idle and on the limiter. Normalised so `vib` stays within ±1.
 const engineShake=(d.rpm<1400?(1400-d.rpm)/1400*.45:0)+(d.limiter?.6:0)
 const roadShake=Math.min(1.2,v*v*.9)
 const vib=(a,b)=>(Math.sin(t*a+b)*.5+Math.sin(t*a*1.618+b*2.1)*.3+Math.sin(t*a*2.71+b*.7)*.2)
 const shake=d.hurt*.19+roadShake*.012+engineShake*.006+(d.limiter?.004:0),jitter=shake*vib(87,0)
 let fov
 const aim=d.roam?p:frame(d.s+10),offset=point(p,d.offset)
 if(mode===0){
 fov=47+v*9+clamp(1.3-aspect)*24+rig.fov
 const arm=6.95+v*.76+clamp(1.25-aspect)*2.55-rig.z
 const back=d.roam?pose(d.x-arm*p.sin,d.n-arm*p.cos,d.heading):frame(d.s-arm)
 cam.position.set(...point(back,this.xcam+jitter+rig.x,3.09+v*.26+shake*vib(51,1.3)))
 cam.rotation.set(p.slope-(.239+v*.013)+rig.p*.6,p.yaw+(this.xcam-d.offset)*.076+d.lateral*.009+(aim.yaw-p.yaw)*.26,-d.steer*.012*v+jitter*.08+rig.r*.5,'YXZ')
 }else if(mode===3){
 fov=66
 cam.position.set(...point(p,d.offset,1.55));cam.rotation.set(-p.slope-.082,p.yaw+Math.PI,0,'YXZ')
 }else if(mode===4){
 // bumper: low, stiff, wide; the road rushes under the lens
 const ahead=(d.spec?.length??4.6)*.5-.12
 const front=d.roam?pose(d.x+ahead*p.sin,d.n+ahead*p.cos,d.heading):frame(d.s+ahead)
 fov=71+v*9+clamp(1.16-aspect)*20+rig.fov*.6
 cam.position.set(...point(front,d.offset+jitter*.12,.46+d.heave*.6+shake*.35*vib(73,.4)))
 cam.rotation.set(p.slope-.012+rig.p*.35+d.pitch*.5,p.yaw-d.lateral*.006+(aim.yaw-p.yaw)*.12,-d.roll*.6+rig.r*.2+jitter*.03,'YXZ')
 }else{
 const hood=mode===2,damp=hood?.55:.35   // inside the car the body and seat absorb most of it
 fov=(hood?61:66)+v*10+clamp(1.16-aspect)*20+rig.fov*.7
 cam.position.set(...point(p,d.offset+(hood?0:-.33)+jitter*.3*damp,(hood?1.03:1.28)+vib(61,2.2)*shake*.2*damp))
 cam.rotation.set(p.slope-(hood?.073:.092)+d.surge*.0019+rig.p*(hood?.45:.3),p.yaw-d.lateral*.009+(aim.yaw-p.yaw)*.21,-d.steer*v*.025+rig.r*(hood?.35:.25),'YXZ')
 }
 if(mode===1){cam.position.y+=d.heave-(d.id===1?.16:0);cam.rotation.z+=d.roll*.54}
 if(d.total){
 const time=d.elapsed,b=1-Math.exp(-time*1.36),side=d.impact.side
 const runUp=Math.min(3,d.impact.speed*.064)*Math.max(0,1-time/.35)
 car.position.x-=p.sin*runUp;car.position.z+=p.cos*runUp
 car.rotation.y+=side*b*.32;car.rotation.x-=b*.046;car.position.y+=.047*b
 const t=side*(1.16+b*.96)+(d.impact.front<0?Math.PI:0),radius=7.34+b*2.01
 const target=new T.Vector3(...offset);target.y+=.72;target.x+=p.sin*d.impact.front;target.z-=p.cos*d.impact.front
 const shake=Math.cos(time*52)*Math.exp(-Math.abs(time-.35)*6)*.25
 cam.position.set(target.x+Math.sin(t+p.yaw)*radius,target.y+1.05+1.64*b+shake,target.z+Math.cos(t+p.yaw)*radius)
 cam.lookAt(target);fov=51-b*10+shake*6
 }
 if(this.photoHook)fov=this.photoHook(cam,fov,d)
 this.sky.position.copy(cam.position);cam.fov=fov;cam.updateProjectionMatrix()
 cam.updateMatrixWorld(true)
 this.atmos.update(d,dt,cam,q,this.enclosure||0)
 // water beads on the paint: they form within seconds in rain and take a minute to dry off
 if(this.player&&this.wetFor!==this.player){wetPaint(this.player.root);this.wetFor=this.player}
 {const target=this.atmos.k.rain;wet.value+=(target-wet.value)*Math.min(1,(dt||0)*(target>wet.value?.6:.04))}
 // The interior views hide the car root, which would also switch off its headlamp; a scene-level twin takes over.
 const sp=this.player.spot
 if(sp){
  if(!this.beam){this.beam=new T.SpotLight();this.beam.target=new T.Object3D();this.scene.add(this.beam,this.beam.target)}
  const b=this.beam;b.intensity=car.visible?0:sp.intensity
  if(b.intensity>0){b.color.copy(sp.color);b.distance=sp.distance;b.angle=sp.angle;b.penumbra=sp.penumbra;b.decay=sp.decay
   car.updateMatrixWorld(true);sp.getWorldPosition(b.position);sp.target.getWorldPosition(b.target.position)}
 }
 if(this.land&&!d.roam){this.land.update(cam.position.x,cam.position.z,t,this.land.tiles.size===0);this.land.setNight(clamp(this.atmos.k.night??0))}
 this.renderer.setRenderTarget(null)
 this.renderer.setViewport(0,0,this.canvas.width,this.canvas.height)
 if(this.postRender)ssr.uSSR.value=0,this.postRender(this.renderer,this.scene,cam,d)
 else if(this.post){this.post.wet=!d.roam&&this.atmos.k.wet>.02;this.post.render(dt,car)}
 else this.renderer.render(this.scene,cam)
 // Resolution never drops on its own: the preset's pixel budget is fixed (graphics-presets.js).
 this.frames++
 }
}
