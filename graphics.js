import {RoadView} from './roadview.js?v=11'
import {World} from './world.js?v=11'

// Redline Nine always runs the full 3D renderer. Nothing here swaps to the 2D Compatibility view on
// its own: not for software GL, slow frames or a dark frame. The 2D view is used only when
//  - the player explicitly picks Compatibility (session only, never saved), or
//  - the browser cannot create a WebGL 2 context at all, or the GPU context is lost and cannot be
//    rebuilt. Both cases are reported on screen with the reason (see limitation()).
export class Graphics {
 constructor(canvas,progress,change){
  this.base=new RoadView(canvas,progress)
  this.current=this.base
  this.onChange=change
  this.preferSafe=false
  this.graphics=null
  this.ready=false
  this.loaded=this.base.loaded
  this.limit=null // {kind:'unsupported'|'software'|'lost', text}
  this.rebuilds=0
 }
 async prepare(preferSafe,id=this.id||0){
  this.id=id
  this.preferSafe=preferSafe
  await this.loaded
  await this.base.select(id)
  if(this.ready)try{await this.graphics.select(id)}catch(e){this.lost(e)}
  if(this.blocked||this.ready)return
  if(!this.preparing)this.preparing=this.try3D()
  await this.preparing
 }
 async try3D(){
  try{
   const canvas=document.createElement('canvas')
   const probe=canvas.getContext('webgl2',{antialias:true,alpha:false,depth:true,powerPreference:'high-performance'})
   if(!probe){
    this.blocked=true
    this.report('unsupported','This browser or device does not provide WebGL 2, which the Cinematic 3D renderer requires. Showing the 2D Compatibility view instead. Turn on hardware acceleration or update the browser to play in 3D.')
    return
   }
   const ext=probe.getExtension('WEBGL_debug_renderer_info')
   const gpu=ext?probe.getParameter(ext.UNMASKED_RENDERER_WEBGL):''
   // A software rasteriser still gets the full Cinematic renderer; the player is told why it is slow.
   const soft=gpu.match(/swiftshader|llvmpipe|software|microsoft basic|virtualbox/i)
   if(soft)this.report('software',`The browser is drawing with a software renderer (${soft[0]}), not a GPU. Cinematic 3D still runs at full quality, but slowly. Turn on hardware acceleration in the browser settings for full frame rate.`)
   this.graphics=new World(canvas,()=>{},this.id)
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost(Error('GPU context lost'))},{once:true})
   await this.graphics.loaded
   while(this.id!==this.graphics.id)await this.graphics.select(this.id)
   this.ready=true
   if(this.limit?.kind==='lost')this.report(null)
   this.onChange()
  }catch(e){
   this.blocked=true
   this.report('unsupported',`The 3D renderer could not start (${String(e?.message||e).slice(0,90)}). Showing the 2D Compatibility view.`)
  }finally{this.preparing=null}
 }
 // The GPU dropped the context (driver reset, tab in the background on mobile). Rebuild the 3D
 // renderer on a fresh canvas; the 2D view only covers the frames in between, with a visible notice.
 lost(e){
  this.ready=false
  const old=this.graphics;this.graphics=null
  if(this.current===old&&old)this.use(this.base)
  if(++this.rebuilds>3){
   this.blocked=true
   this.report('lost','The GPU stopped responding several times, so the Cinematic 3D renderer was paused. Reload the page to try 3D again.')
   return
  }
  this.report('lost','The GPU reset its graphics context. Rebuilding the Cinematic 3D renderer…')
  setTimeout(()=>{if(!this.ready&&!this.preparing)this.preparing=this.try3D()},400)
 }
 report(kind,text){
  this.limit=kind?{kind,text}:null
  this.onChange()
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
 }
 set xcam(value){
  this.base.xcam=value
  if(this.graphics)this.graphics.xcam=value
 }
 draw(d,dt,back){
  const gpu=this.graphics
  if(this.ready&&!this.preferSafe&&gpu.id===d.id){
   try{
    if(this.current!==gpu){gpu.xcam=this.base.xcam;gpu.resize()}
    gpu.draw(d,dt,back)
    this.use(gpu)
    return
   }catch(e){
    console.error('3D frame failed',e)
    this.lost(e)
   }
  }
  this.use(this.base)
  this.base.draw(d,dt,back)
 }
}
