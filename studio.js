import * as T from './lib/three.module.min.js'
import {GLTFLoader} from './lib/GLTFLoader.js'
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js'
import {playerModel} from './cars.js?v=11'
import {specs} from './power.js?v=10'
// Main-menu showroom: the selected car live in 3D behind the whole menu, on a dark gloss floor with its
// reflection, a contact shadow, a pool of light and a slow light sweep across the paint. The canvas is
// full-screen; the camera's view offset puts the car exactly where the #stage box is, so dragging the
// stage and the 2D exhaust-vapour overlay (garage.js) line up with it as before.
const REST={time:0,steer:0,spin:0,roll:0,pitch:0,heave:0,flash:0,burst:0,braking:false}
function radial(stops,size=256){
 const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d')
 const r=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);for(const [o,col] of stops)r.addColorStop(o,col)
 g.fillStyle=r;g.fillRect(0,0,size,size);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t
}
export class Studio{
 constructor(stage,host=stage.parentElement){
  this.stage=stage
  const renderer=this.renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setClearColor(0,0)
  this.scene=new T.Scene();this.assets=new Map()
  this.camera=new T.PerspectiveCamera(19,912/510,.1,80)
  const hemi=new T.HemisphereLight(0xe8efff,0x939aa4,1.52)
  this.scene.add(hemi)
  for(let [x,y,z,c,v] of [[3,5,-4,0xfff5e6,1.98],[-4,2,3,0xbfd8ff,2.1],[5,1,2,0xf5f5ff,.61]]){
   let light=new T.DirectionalLight(c,v);light.position.set(x,y,z);this.scene.add(light)
  }
  // a soft light that sweeps slowly round the car so the reflections drift across the paint
  this.sweep=new T.DirectionalLight(0xffffff,.55);this.scene.add(this.sweep)
  const surface=document.createElement('canvas');surface.width=1024;surface.height=512;const c=surface.getContext('2d')
  let g=c.createLinearGradient(0,0,0,512);g.addColorStop(0,'#eff6ff');g.addColorStop(.38,'#657185');g.addColorStop(.52,'#1e242d');g.addColorStop(1,'#16181d')
  c.fillStyle=g;c.fillRect(0,0,1024,512)
  c.fillStyle='white'
  for(let i=0;i<5;i++){c.fillRect(i*211,111,165,28);c.fillRect(i*211+30,203,113,8)}
  const lightMap=new T.CanvasTexture(surface);lightMap.mapping=T.EquirectangularReflectionMapping;lightMap.colorSpace=T.SRGBColorSpace
  this.scene.environment=lightMap;this.scene.environmentIntensity=1.25
  // floor: the mirrored car shows faintly through a dark gloss disc that fades into the backdrop
  this.mirror=new T.Group();this.mirror.scale.y=-1;this.scene.add(this.mirror)
  const flat=(tex,r,y,order,blend)=>{
   const m=new T.Mesh(new T.CircleGeometry(r,72),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false,blending:blend||T.NormalBlending}))
   m.rotation.x=-Math.PI/2;m.position.y=y;m.renderOrder=order;this.scene.add(m);return m
  }
  flat(radial([[0,'rgba(10,12,16,.8)'],[.34,'rgba(10,12,16,.84)'],[.62,'rgba(10,12,16,.6)'],[1,'rgba(10,12,16,0)']],512),15,.002,2)
  this.pool=flat(radial([[0,'rgba(190,210,240,.16)'],[.55,'rgba(150,170,205,.05)'],[1,'rgba(0,0,0,0)']]),5.4,.003,3,T.AdditiveBlending)
  this.shadow=flat(radial([[0,'rgba(0,0,0,.82)'],[.5,'rgba(0,0,0,.55)'],[1,'rgba(0,0,0,0)']]),1,.004,4)
  const canvas=renderer.domElement;canvas.id='studioBg';canvas.setAttribute('aria-hidden','true')
  const hangar=host.querySelector('.hangar');if(hangar)hangar.after(canvas);else host.prepend(canvas)
 }
 async select(id){
  if(!this.assets.has(id)){
   const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(specs[id].glb+'.glb?v=10')
   const car=playerModel(model.scene,id)
   car.update(REST)
   this.assets.set(id,car)
  }
  if(this.car)this.scene.remove(this.car)
  this.selected=this.assets.get(id);this.car=this.selected.root;this.scene.add(this.car)
  this.mirror.clear();this.mirror.add(this.car.clone())
  const s=specs[id];this.shadow.scale.set((s.width||1.95)*.78,(s.length||4.6)*.62,1)
 }
 // Keep the full-screen canvas sized, and aim the camera so the stage box holds the original framing.
 fit(){
  const r=this.stage.getBoundingClientRect(),W=innerWidth,H=innerHeight
  if(!r.width||!r.height)return false
  const k=Math.min(devicePixelRatio||1,1.5),cv=this.renderer.domElement
  if(cv.width!==Math.round(W*k)||cv.height!==Math.round(H*k)){this.renderer.setPixelRatio(k);this.renderer.setSize(W,H,false)}
  this.camera.aspect=r.width/r.height
  this.camera.setViewOffset(r.width,r.height,-r.left,-r.top,W,H)
  this.camera.updateProjectionMatrix()
  return true
 }
 draw(angle,d,t=performance.now()/1000){
  if(!this.car||!this.fit())return
  this.fired=!!d?.flash;this.selected.update(d||REST)
  let a=angle*Math.PI/12
  this.camera.position.set(-Math.sin(a)*9.72,2.76,-Math.cos(a)*9.72)
  this.camera.lookAt(0,.68,0)
  this.sweep.position.set(Math.sin(t*.21)*7,3.2+Math.sin(t*.13),Math.cos(t*.21)*7)
  this.renderer.render(this.scene,this.camera)
 }
}
