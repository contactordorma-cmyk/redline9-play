// Photo mode. With 3D graphics: free camera, depth of field, exposure,
// panning motion blur, time of day, headlights, car and driver poses, hidden UI
// and high-resolution PNG export. With compatibility graphics: frozen frame,
// grading filters and export at screen resolution.
import * as T from './lib/three.module.min.js'
import {buildFigure} from './figure.js?v=8'
import {character,equipped,watch} from './profile.js?v=9'
const $=id=>document.getElementById(id)
const POSES={none:'No driver',stand:'Standing',lean:'Leaning on car',crossed:'Arms crossed',crouch:'Crouching by wheel',wave:'Wave'}
const TIMES={auto:'Route default',dawn:'Dawn',noon:'Noon',golden:'Golden hour',dusk:'Dusk',night:'Night'}

export class Photo{
 constructor(world,drive,done){
  this.world=world;this.drive=drive;this.done=done
  this.gpu=world.current===world.graphics?world.graphics:null
  this.o={fov:50,exposure:1,dof:false,focus:8,aperture:.5,blur:0,time:'auto',lights:drive.lights,pose:'none',steer:0,hideUI:true,grade:'none',vignette:.25,scale:2}
  this.keys={};this.dirty=true
  this.panel=$('photo');this.panel.hidden=false;document.body.classList.add('photomode')
  if(this.gpu)this.setup3D()
  this.ui();this.listen();this.frame()
 }
 setup3D(){
  const g=this.gpu,cam=g.camera
  this.cam={pos:cam.position.clone(),yaw:cam.rotation.y,pitch:cam.rotation.x,roll:0}
  this.o.fov=Math.round(cam.fov)
  g.photoHook=(c,fov)=>{
   c.position.copy(this.cam.pos);c.rotation.set(this.cam.pitch,this.cam.yaw,this.cam.roll,'YXZ');return this.o.fov
  }
  g.postRender=(r,scene,cam,d)=>this.render3D(r,scene,cam,d)
  this.saved={exposure:g.renderer.toneMappingExposure,steer:this.drive.steer,lights:this.drive.lights}
 }
 lighting(g){
  const t=this.o.time;if(t==='auto')return
  const L={dawn:[0xffb88a,1.2,0xb9c7e6,.8,8,.85,0xe8c7b8],noon:[0xffffff,3.2,0xe5efff,1.4,80,1.2,0xd5e3ee],golden:[0xffa04a,2.4,0xffd7a8,1,12,1,0xf2c28e],dusk:[0xff6a3a,.9,0x8a7fb0,.7,4,.6,0x6d6188],night:[0x8fa6ff,.08,0x223055,.35,30,.18,0x0b1020]}[t]
  g.sun.color.setHex(L[0]);g.sun.intensity=L[1];g.hemi.color.setHex(L[2]);g.hemi.intensity=L[3]
  const tp=g.sun.target.position;g.sun.position.set(tp.x-60,tp.y+L[4],tp.z-40)
  g.scene.backgroundIntensity=L[5];g.scene.environmentIntensity=L[5];g.scene.fog.color.setHex(L[6]);g.sky.material.color.setScalar(L[5])
 }
 targets(r){
  const size=r.getDrawingBufferSize(new T.Vector2())
  if(!this.rt||this.rt.width!==size.x||this.rt.height!==size.y){
   this.rt?.dispose();this.acc?.dispose()
   this.rt=new T.WebGLRenderTarget(size.x,size.y,{samples:4,type:T.HalfFloatType});this.rt.depthTexture=new T.DepthTexture(size.x,size.y)
   this.acc=new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType})
  }
  if(!this.quad){
   this.ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
   this.dofMat=new T.ShaderMaterial({uniforms:{tColor:{value:null},tDepth:{value:null},near:{value:.1},far:{value:600},focus:{value:8},aperture:{value:.5},res:{value:new T.Vector2()},amount:{value:1}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D tColor,tDepth;uniform float near,far,focus,aperture,amount;uniform vec2 res;varying vec2 vUv;
float lin(float z){z=z*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
float coc(vec2 uv){float d=lin(texture2D(tDepth,uv).x);return clamp(abs(d-focus)/max(d,.01)*aperture*18.,0.,1.);}
void main(){float c=coc(vUv);vec4 sum=texture2D(tColor,vUv);float w=1.;
 for(int i=0;i<36;i++){float a=float(i)*2.39996;float r=sqrt(float(i)+.5)/6.;vec2 o=vec2(cos(a),sin(a))*r*c*14./res;
  float cs=coc(vUv+o);float k=smoothstep(r-.2,r,cs+.15);sum+=texture2D(tColor,vUv+o)*k;w+=k;}
 gl_FragColor=sum/w*amount;}`,depthTest:false,depthWrite:false})
   this.copyMat=new T.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false,toneMapped:false})
   this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.dofMat);this.post=new T.Scene();this.post.add(this.quad)
  }
 }
 render3D(r,scene,cam,d){
  const g=this.gpu;this.lighting(g);this.placeFigure(d)
  r.toneMappingExposure=this.o.exposure
  const n=this.o.blur>0?Math.max(6,Math.round(this.o.blur*18)):1
  if(n===1&&!this.o.dof){r.render(scene,cam);return}
  this.targets(r)
  const car=g.player.root,base=car.position.clone(),cpos=cam.position.clone()
  const fwd=new T.Vector3(0,0,-1).applyQuaternion(car.quaternion),len=this.o.blur*Math.max(8,d.speed||25)*.03
  r.setRenderTarget(this.acc);r.setClearColor(0,1);r.clear()
  for(let i=0;i<n;i++){
   const k=n>1?(i/(n-1)-.5)*len:0
   car.position.copy(base).addScaledVector(fwd,k);cam.position.copy(cpos).addScaledVector(fwd,k);cam.updateMatrixWorld()
   r.setRenderTarget(this.rt);r.render(scene,cam)
   // DOF pass (or straight copy) into the accumulation buffer
   this.quad.material=this.dofMat
   const u=this.dofMat.uniforms;u.tColor.value=this.rt.texture;u.tDepth.value=this.rt.depthTexture;u.near.value=cam.near;u.far.value=cam.far
   u.focus.value=this.o.focus;u.aperture.value=this.o.dof?this.o.aperture:0;u.res.value.set(this.rt.width,this.rt.height);u.amount.value=1
   this.dofMat.transparent=true;this.dofMat.blending=T.CustomBlending;this.dofMat.blendSrc=T.ConstantAlphaFactor;this.dofMat.blendDst=T.OneMinusConstantAlphaFactor
   this.dofMat.blendAlpha=1/(i+1)
   r.setRenderTarget(this.acc);r.autoClear=false;r.render(this.post,this.ortho);r.autoClear=true
  }
  car.position.copy(base);cam.position.copy(cpos);cam.updateMatrixWorld()
  this.copyMat.map=this.acc.texture;this.quad.material=this.copyMat
  r.setRenderTarget(null);r.render(this.post,this.ortho);this.quad.material=this.dofMat
 }
 placeFigure(d){
  const g=this.gpu
  if(this.o.pose==='none'){if(this.fig)this.fig.visible=false;return}
  if(!this.fig||this.figKey!==character().id+JSON.stringify(equipped('top'))){
   if(this.fig)g.scene.remove(this.fig)
   this.fig=buildFigure(character(),{top:equipped('top'),cap:equipped('cap'),shades:equipped('shades'),chain:equipped('chain'),watch:watch()})
   this.figKey=character().id+JSON.stringify(equipped('top'));g.scene.add(this.fig)
  }
  const car=g.player.root,f=this.fig,p=f.userData.parts,sp=d.spec
  f.visible=true;f.position.copy(car.position);f.quaternion.copy(car.quaternion)
  const side=new T.Vector3(1,0,0).applyQuaternion(car.quaternion),fwd=new T.Vector3(0,0,-1).applyQuaternion(car.quaternion)
  for(const k of ['spine','head','armL','armR','elbowL','elbowR','legL','legR','hips'])p[k].rotation.set(0,0,0)
  p.hips.position.y=.95*(character().height/1.8);p.spine.position.y=.98*(character().height/1.8)
  const pose=this.o.pose
  if(pose==='lean'){f.position.addScaledVector(side,sp.width*.5+.32);f.rotateY(Math.PI/2);p.spine.rotation.z=.12;f.position.addScaledVector(fwd,.4);p.armR.rotation.z=.5;p.elbowR.rotation.x=-.5;p.legL.rotation.x=.25}
  else if(pose==='crossed'){f.position.addScaledVector(side,sp.width*.5+.9);f.position.addScaledVector(fwd,sp.length*.38);f.rotateY(-.4);p.armL.rotation.set(-.6,0,-.25);p.elbowL.rotation.set(-1.9,0,0);p.armR.rotation.set(-.6,0,.25);p.elbowR.rotation.set(-1.9,0,0)}
  else if(pose==='crouch'){f.position.addScaledVector(side,sp.width*.5+.55);f.position.addScaledVector(fwd,sp.base*.5);f.rotateY(Math.PI*.4);p.hips.position.y=.42;p.spine.position.y=.45;p.legL.rotation.x=-1.4;p.legR.rotation.x=-.4;p.spine.rotation.x=.25;p.armR.rotation.x=-.9}
  else if(pose==='wave'){f.position.addScaledVector(side,sp.width*.5+1.1);f.position.addScaledVector(fwd,-sp.length*.2);f.rotateY(-.9);p.armR.rotation.set(0,0,2.6);p.elbowR.rotation.set(0,0,.6);p.head.rotation.y=-.4}
  else {f.position.addScaledVector(side,sp.width*.5+.95);f.rotateY(-.6)}
 }
 ui(){
  const o=this.o,is3D=!!this.gpu
  const sel=(k,map)=>`<select data-o="${k}">${Object.entries(map).map(([v,l])=>`<option value="${v}" ${o[k]===v?'selected':''}>${l}</option>`).join('')}</select>`
  const rng=(k,l,a,b,s)=>`<label>${l}<input type="range" data-o="${k}" min="${a}" max="${b}" step="${s}" value="${o[k]}"><output>${o[k]}</output></label>`
  this.panel.innerHTML=`<h3>PHOTO MODE <small>${is3D?'3D':'Compatibility'}</small></h3>`+
   (is3D?rng('fov','Field of view',10,100,1)+rng('exposure','Exposure',.3,2.5,.05)+`<label class="tg">Depth of field<input type="checkbox" data-o="dof" ${o.dof?'checked':''}></label>`+rng('focus','Focus distance (m)',1,60,.5)+rng('aperture','Aperture',.05,2,.05)+rng('blur','Motion blur',0,1,.05)+
   `<label>Time of day${sel('time',TIMES)}</label><label>Driver pose${sel('pose',POSES)}</label>`+rng('steer','Wheel angle',-1,1,.05):'')+
   `<label class="tg">Headlights<input type="checkbox" data-o="lights" ${o.lights?'checked':''}></label>`+
   `<label>Grade${sel('grade',{none:'Natural',warm:'Warm',cool:'Cool',mono:'Mono',punch:'Punchy'})}</label>`+rng('vignette','Vignette',0,1,.05)+
   (is3D?`<label>Export size${sel('scale',{1:'1× screen',2:'2×',3:'3×',4:'4×'})}</label>`:'')+
   `<div class="pbtn"><button class="primary" id="shot">Save PNG</button><button id="exitPhoto">Exit</button></div><p>${is3D?'Drag to look · WASD move · Q/E down/up · Wheel zoom · H hide panel':'H hide panel · 3D graphics unlock the free camera, DOF, blur and time of day'}</p>`
  this.panel.querySelectorAll('[data-o]').forEach(i=>{
   const k=i.dataset.o
   i.oninput=i.onchange=()=>{o[k]=i.type==='checkbox'?i.checked:i.type==='range'?+i.value:(k==='scale'?+i.value:i.value);const out=i.nextElementSibling;if(out?.tagName==='OUTPUT')out.textContent=i.value;this.dirty=true;if(k==='time'&&this.gpu){this.gpu.idx=null;this.gpu.sky.material.color.setScalar(1)}}
  })
  $('shot').onclick=()=>this.save();$('exitPhoto').onclick=()=>this.exit()
 }
 listen(){
  const el=$('world')
  this.down=e=>{if(e.target!==$('world')&&e.target.id!=='lens')return;this.drag=[e.clientX,e.clientY]}
  this.move=e=>{if(!this.drag||!this.cam)return;this.cam.yaw-=(e.clientX-this.drag[0])*.0035;this.cam.pitch=Math.max(-1.4,Math.min(1.4,this.cam.pitch-(e.clientY-this.drag[1])*.0035));this.drag=[e.clientX,e.clientY];this.dirty=true}
  this.up=()=>this.drag=null
  this.wheel=e=>{if(!this.cam||this.panel.contains(e.target))return;this.o.fov=Math.max(10,Math.min(100,this.o.fov+e.deltaY*.02));this.dirty=true;const i=this.panel.querySelector('[data-o=fov]');if(i){i.value=this.o.fov;i.nextElementSibling.textContent=Math.round(this.o.fov)}}
  this.kd=e=>{if(e.target.tagName==='INPUT'&&e.target.type!=='range')return;if(e.code==='Escape'||e.code==='KeyO'){e.preventDefault();this.exit();return}if(e.code==='KeyH')this.panel.classList.toggle('min');this.keys[e.code]=true;e.stopPropagation()}
  this.ku=e=>{this.keys[e.code]=false}
  addEventListener('pointerdown',this.down);addEventListener('pointermove',this.move);addEventListener('pointerup',this.up);addEventListener('wheel',this.wheel,{passive:true})
  addEventListener('keydown',this.kd,true);addEventListener('keyup',this.ku,true)
 }
 frame(){
  let last=performance.now()
  const step=now=>{
   if(this.closed)return
   const dt=Math.min(.05,(now-last)/1000);last=now
   if(this.cam){
    const k=this.keys,sp=(k.ShiftLeft?14:5)*dt,f=new T.Vector3(-Math.sin(this.cam.yaw),0,-Math.cos(this.cam.yaw)),r=new T.Vector3(Math.cos(this.cam.yaw),0,-Math.sin(this.cam.yaw))
    const m=new T.Vector3();if(k.KeyW)m.add(f);if(k.KeyS)m.sub(f);if(k.KeyD)m.add(r);if(k.KeyA)m.sub(r);if(k.KeyE)m.y+=1;if(k.KeyQ)m.y-=1
    if(m.lengthSq()){this.cam.pos.addScaledVector(m.normalize(),sp);this.dirty=true}
   }
   this.drive.lights=this.o.lights;if(this.gpu)this.drive.steer=this.o.steer
   const grade={none:'',warm:'sepia(.18) saturate(1.15)',cool:'hue-rotate(-12deg) saturate(.95) brightness(1.03)',mono:'grayscale(1) contrast(1.15)',punch:'contrast(1.18) saturate(1.3)'}[this.o.grade]
   const exp=this.gpu?'':`brightness(${this.o.exposure})`
   this.filter=(grade+' '+exp).trim();$('world').style.filter=this.filter;$('lens').style.boxShadow=`inset 0 0 ${18+this.o.vignette*30}vmin rgba(0,0,0,${this.o.vignette*.85})`
   if(this.dirty){this.dirty=false;this.world.draw(this.drive,0,false)}
   this.raf=requestAnimationFrame(step)
  }
  this.raf=requestAnimationFrame(step)
 }
 async save(){
  const g=this.gpu;let canvas
  if(g){
   const r=g.renderer,size=r.getSize(new T.Vector2()),pr=r.getPixelRatio(),s=this.o.scale||2
   r.setPixelRatio(pr*s);r.setSize(size.x,size.y,false)
   this.rt=null;this.world.draw(this.drive,0,false);canvas=r.domElement
   const out=this.bake(canvas)
   r.setPixelRatio(pr);r.setSize(size.x,size.y,false);this.rt=null;this.dirty=true
   return download(out)
  }
  download(this.bake($('world')))
 }
 bake(src){
  const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d')
  x.filter=this.filter||'none';x.drawImage(src,0,0);x.filter='none'
  if(this.o.vignette>0){const g=x.createRadialGradient(c.width/2,c.height/2,Math.min(c.width,c.height)*.35,c.width/2,c.height/2,Math.hypot(c.width,c.height)*.55);g.addColorStop(0,'#0000');g.addColorStop(1,`rgba(0,0,0,${this.o.vignette*.8})`);x.fillStyle=g;x.fillRect(0,0,c.width,c.height)}
  return c
 }
 exit(){
  this.closed=true;cancelAnimationFrame(this.raf)
  removeEventListener('pointerdown',this.down);removeEventListener('pointermove',this.move);removeEventListener('pointerup',this.up);removeEventListener('wheel',this.wheel)
  removeEventListener('keydown',this.kd,true);removeEventListener('keyup',this.ku,true)
  if(this.gpu){const g=this.gpu;g.photoHook=null;g.postRender=null;g.renderer.toneMappingExposure=this.saved.exposure;this.drive.steer=this.saved.steer;if(this.fig)this.fig.visible=false;g.idx=null;g.sky.material.color.setScalar(1)}
  this.drive.lights=this.o.lights
  $('world').style.filter='';$('lens').style.boxShadow='';this.panel.hidden=true;document.body.classList.remove('photomode')
  this.done()
 }
}
function download(c){
 c.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='redline-photo-'+Date.now()+'.png';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)},'image/png')
}
