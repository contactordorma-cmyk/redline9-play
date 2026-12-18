import * as T from './lib/three.module.min.js'
import {GLTFLoader} from './lib/GLTFLoader.js'
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js'
import {playerModel} from './cars.js?v=10'
import {specs} from './power.js?v=9'
export class Studio{
 constructor(el){
  this.el=el
  const renderer=this.renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setClearColor(0,0)
  this.scene=new T.Scene();this.assets=new Map()
  this.camera=new T.PerspectiveCamera(19,912/510,.1,45)
  const hemi=new T.HemisphereLight(0xe8efff,0x939aa4,1.52)
  this.scene.add(hemi)
  for(let [x,y,z,c,v] of [[3,5,-4,0xfff5e6,1.98],[-4,2,3,0xbfd8ff,2.1],[5,1,2,0xf5f5ff,.61]]){
   let light=new T.DirectionalLight(c,v);light.position.set(x,y,z);this.scene.add(light)
  }
  const surface=document.createElement('canvas');surface.width=1024;surface.height=512;const c=surface.getContext('2d')
  let g=c.createLinearGradient(0,0,0,512);g.addColorStop(0,'#eff6ff');g.addColorStop(.38,'#657185');g.addColorStop(.52,'#1e242d');g.addColorStop(1,'#16181d')
  c.fillStyle=g;c.fillRect(0,0,1024,512)
  c.fillStyle='white'
  for(let i=0;i<5;i++){c.fillRect(i*211,111,165,28);c.fillRect(i*211+30,203,113,8)}
  const lightMap=new T.CanvasTexture(surface);lightMap.mapping=T.EquirectangularReflectionMapping;lightMap.colorSpace=T.SRGBColorSpace
  this.scene.environment=lightMap;this.scene.environmentIntensity=1.25
  const canvas=renderer.domElement;canvas.id='studio3d';el.append(canvas)
  renderer.setSize(Math.min(1536,Math.round(el.clientWidth*devicePixelRatio)),Math.min(859,Math.round(el.clientHeight*devicePixelRatio)),false)
 }
 async select(id){
  if(!this.assets.has(id)){
   const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(specs[id].glb+'.glb?v=10')
   const car=playerModel(model.scene,id)
   car.update({time:0,steer:0,spin:0,roll:0,pitch:0,heave:0,flash:0,burst:0,braking:false})
   this.assets.set(id,car)
  }
  if(this.car)this.scene.remove(this.car)
  this.selected=this.assets.get(id);this.car=this.selected.root;this.scene.add(this.car)
 }
 draw(angle,d){
  if(!this.car)return
  this.fired=!!d?.flash;this.selected.update(d||{time:0,steer:0,spin:0,roll:0,pitch:0,heave:0,flash:0,burst:0,braking:false})
  let a=angle*Math.PI/12
  this.camera.position.set(-Math.sin(a)*9.72,2.76,-Math.cos(a)*9.72)
  this.camera.lookAt(0,.68,0);this.renderer.render(this.scene,this.camera)
 }
}
