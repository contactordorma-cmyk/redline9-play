import {RoadView} from './roadview.js?v=10'
import {World} from './world.js?v=10'

// Test only the world canvas. A working speedometer or dashboard must never
// count as a successful frame. The lower part of the image should contain road.
export function containsRoad(pixels,width,height){
 let min=255,max=0,ground=0,filled=0
 for(let y=0;y<height;y++){
  for(let x=0;x<width;x++){
   const i=(y*width+x)*4
   const light=(pixels[i]*2+pixels[i+1]*3+pixels[i+2])/6
   if(pixels[i+3]<200)continue
   filled++
   min=Math.min(min,light)
   max=Math.max(max,light)
   if(y>=height*.6&&light<185)ground++
  }
 }
 return filled>width*height*.85 && max-min>15 && ground>=width*height*.035
}

export class Graphics {
 constructor(canvas,progress,change){
  this.base=new RoadView(canvas,progress)
  this.current=this.base
  this.onChange=change
  this.preferSafe=false
  this.graphics=null
  this.ready=false
  this.nextCheck=0
  this.loaded=this.base.loaded
  this.check=document.createElement('canvas')
  this.check.width=32;this.check.height=24
  this.ctx=this.check.getContext('2d',{willReadFrequently:true})
 }
 async prepare(preferSafe,id=this.id||0){
  this.id=id
  this.preferSafe=preferSafe
  await this.loaded
  await this.base.select(id)
  if(this.ready&&!preferSafe)try{await this.graphics.select(id)}catch{this.reject3D()}
  if(this.preferSafe || this.blocked || this.ready)return
  if(!this.preparing)this.preparing=this.try3D()
  let timer
  await Promise.race([this.preparing,new Promise(ok=>{timer=setTimeout(ok,6000)})])
  clearTimeout(timer)
 }
 async try3D(){
  try{
   const canvas=document.createElement('canvas')
   const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,depth:true,failIfMajorPerformanceCaveat:true,powerPreference:'high-performance'})
   const ext=gl?.getExtension('WEBGL_debug_renderer_info')
   const force=new URLSearchParams(location.search).get('force3d')==='1' // testing aid: allow software WebGL
   if(!gl || (!force&&ext && /swiftshader|llvmpipe|software|microsoft basic|virtualbox/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)))){
    this.blocked=true
    return
   }
   this.graphics=new World(canvas,()=>{},this.id)
   canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    this.reject3D()
   },{once:true})
   await this.graphics.loaded
   while(this.id!==this.graphics.id)await this.graphics.select(this.id)
   if(!this.blocked)this.ready=true
  }catch{this.reject3D()}
 }
 reject3D(){
  this.blocked=true
  this.ready=false
  if(this.current!==this.base)this.use(this.base)
  else this.onChange()
 }
 use(next){
  if(this.current===next)return
  const previous=this.current
  const from=previous===this.base?previous.el:previous.canvas
  const to=next===this.base?next.el:next.canvas
  next.xcam=previous.xcam
  from.removeAttribute('id')
  to.id='world'
  from.replaceWith(to)
  this.current=next
  this.onChange()
 }
 resize(){
  this.base.resize()
  if(this.ready)this.graphics.resize()
  this.nextCheck=0
 }
 set xcam(value){
  this.base.xcam=value
  if(this.graphics)this.graphics.xcam=value
 }
 draw(d,dt,back){
  const gpu=this.graphics
  if(this.ready&&!this.preferSafe&&gpu.id===d.id){
   try{
    // Check the first frame before showing it, and recheck each camera,
    // route and resize. Some drivers keep the context alive on empty frames.
    const first=this.current!==gpu
    const mode=back?3:d.cam
    if(first){gpu.xcam=this.base.xcam;gpu.resize();this.stalls=0}
    // Some software renderers advertise full WebGL but stall on every frame.
    if(dt>0)this.stalls=dt>.115?this.stalls+1:0
    if(this.stalls>=2&&!d.total&&!/force3d=1/.test(location.search))throw Error('Renderer repeatedly stalled')
    gpu.draw(d,dt,back)
    if(!d.total&&(first||mode!==this.mode||this.city!==d.city||performance.now()>=this.nextCheck)){
     this.ctx.clearRect(0,0,32,24)
     this.ctx.drawImage(gpu.canvas,0,0,32,24)
     if(!containsRoad(this.ctx.getImageData(0,0,32,24).data,32,24)){
      throw Error('No visible road in 3D frame')
     }
     this.nextCheck=performance.now()+(first?250:1800)
     this.mode=mode;this.city=d.city
    }
    this.use(gpu)
    return
   }catch{
    this.reject3D()
   }
  }
  this.use(this.base)
  this.base.draw(d,dt,back)
 }
}
