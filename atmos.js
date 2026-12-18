// Atmosphere for the 3D world (World owns one).
//  • Time of day: Day, Sunset, Night, or a continuous Cycle. Each is a set of multipliers on the route's
//    own lighting (sun, sky panorama, hemisphere fill, reflection probe, fog, exposure), blended smoothly.
//  • Weather: Clear, Rain, Storm. Overcast light, denser fog, wet asphalt (darker, glossy, puddles;
//    see asphalt.js), screen-facing rain streaks that lean with the car's speed, and tyre spray.
//  • Night sky: stars and a moon; the sun disc at sunset. Street-lamp heads and lamps glow (HDR -> bloom).
//  • Particles: tyre smoke (from the drive's own slip/drift telemetry), wet-road spray and verge dust.
// Nothing here touches audio. The low-power (software GL) path gets the same lighting, rain and particles.
import * as T from './lib/three.module.min.js'

const KEYS=[ // 0 day, 1 sunset, 2 night: multipliers on the route lighting
 {tint:[1,1,1],bg:1,fogMul:[1,1,1],fog:1,sunTint:[1,1,1],sun:1,elev:1,hemiTint:[1,1,1],ground:[1,1,1],hemi:1,env:1,exposure:1,night:0,glow:1,lamp:1},
 {tint:[1,.7,.52],bg:.92,fogMul:[1,.75,.6],fog:1.12,sunTint:[1,.6,.33],sun:.86,elev:.16,hemiTint:[1,.8,.66],ground:[.85,.63,.5],hemi:.66,env:.66,exposure:1.1,night:.15,glow:.8,lamp:1.6},
 {tint:[.075,.1,.175],bg:.62,fogMul:[.05,.07,.11],fog:1.2,sunTint:[.55,.68,1],sun:.075,elev:1.15,hemiTint:[.34,.44,.78],ground:[.14,.14,.2],hemi:.11,env:.085,exposure:1.36,night:1,glow:.24,lamp:4.2},
]
export const TIMES=['Day','Sunset','Night','Cycle'],WEATHER=['Clear','Rain','Storm']
const CYCLE=480   // seconds for a full day in Cycle mode
const lerp=(a,b,t)=>a+(b-a)*t
function blend(x){
 const i=Math.min(1,Math.floor(x)),t=x-i,a=KEYS[i],b=KEYS[Math.min(2,i+1)],o={}
 for(const k in a)o[k]=Array.isArray(a[k])?a[k].map((v,j)=>lerp(v,b[k][j],t)):lerp(a[k],b[k],t)
 return o
}
// Cycle: long day, dusk, night, dawn. Returns 0..2 on the day-sunset-night axis.
function cycle(t){
 const u=(t/CYCLE)%1,ease=x=>x*x*(3-2*x)
 if(u<.42)return 0
 if(u<.5)return ease((u-.42)/.08)
 if(u<.56)return 1+ease((u-.5)/.06)
 if(u<.86)return 2
 if(u<.92)return 2-ease((u-.86)/.06)
 return 1-ease((u-.92)/.08)
}

function soft(size,stops){
 const c=document.createElement('canvas');c.width=c.height=size
 const g=c.getContext('2d'),r=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2)
 for(const [p,col] of stops)r.addColorStop(p,col)
 g.fillStyle=r;g.fillRect(0,0,size,size)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t
}

export class Atmos{
 constructor(world){
  this.w=world;this.clock=0;this.wet=0;this.tod=0;this.k=blend(0);this.lit=new WeakSet()
  const scene=world.scene
  // ---- rain: instanced screen-space quads between each drop's head and tail ------------------------
  const N=3200,quad=new T.InstancedBufferGeometry()
  quad.setAttribute('position',new T.Float32BufferAttribute([-1,0,0, 1,0,0, -1,1,0, 1,1,0],3))
  quad.setIndex([0,1,2,2,1,3])
  const seed=new Float32Array(N*3);for(let i=0;i<seed.length;i++)seed[i]=Math.random()
  quad.setAttribute('seed',new T.InstancedBufferAttribute(seed,3));quad.instanceCount=N
  this.rainMat=new T.ShaderMaterial({
   uniforms:{uCam:{value:new T.Vector3()},uRel:{value:new T.Vector3()},uTime:{value:0},uBox:{value:24},uRes:{value:new T.Vector2(1,1)},
    uWidth:{value:1.4},uAlpha:{value:0},uColor:{value:new T.Color(.74,.79,.86)}},
   vertexShader:`attribute vec3 seed;uniform vec3 uCam,uRel;uniform float uTime,uBox,uWidth;uniform vec2 uRes;varying float vA;
    void main(){
     float sp=8.5+fract(seed.x*91.7)*3.5;
     vec3 p=seed*uBox+vec3(uTime*.9,-uTime*sp,0.);
     p=mod(p-uCam+.5*uBox,uBox)-.5*uBox;                 // drop relative to the camera, wrapped in a box
     float d=length(p);
     vA=(1.-smoothstep(.45*uBox,.5*uBox,d))*smoothstep(.9,2.6,d)*(1.-position.y*.65);
     vec3 st=uRel*(.034+.018*fract(seed.z*37.1));float sl=length(st);if(sl>1.)st/=sl;
     vec3 head=p+uCam,tail=head-st;
     vec4 a=projectionMatrix*viewMatrix*vec4(head,1.),b=projectionMatrix*viewMatrix*vec4(tail,1.);
     if(a.w<.2||b.w<.2){gl_Position=vec4(2.,2.,2.,1.);vA=0.;return;}
     vec2 sa=a.xy/a.w,sb=b.xy/b.w,dir=(sb-sa)*uRes;dir=length(dir)>1e-4?normalize(dir):vec2(0.,1.);
     vec4 c=mix(a,b,position.y);
     c.xy+=vec2(-dir.y,dir.x)/uRes*uWidth*position.x*c.w;
     gl_Position=c;
    }`,
   fragmentShader:`uniform vec3 uColor;uniform float uAlpha;varying float vA;void main(){gl_FragColor=vec4(uColor,uAlpha*vA);}`,
   transparent:true,depthWrite:false,fog:false,side:T.DoubleSide})   // quad winding flips with streak direction
  this.rain=new T.Mesh(quad,this.rainMat);this.rain.frustumCulled=false;this.rain.renderOrder=20;this.rain.visible=false;scene.add(this.rain)
  // ---- stars ------------------------------------------------------------------------------------
  const S=1500,sp=new Float32Array(S*3),ss=new Float32Array(S)
  for(let i=0;i<S;i++){
   const az=Math.random()*Math.PI*2,el=Math.asin(.22+.78*Math.random()),r=470
   sp.set([Math.cos(el)*Math.cos(az)*r,Math.sin(el)*r,Math.cos(el)*Math.sin(az)*r],i*3);ss[i]=.7+Math.random()**3*2.6
  }
  const sg=new T.BufferGeometry();sg.setAttribute('position',new T.BufferAttribute(sp,3));sg.setAttribute('size',new T.BufferAttribute(ss,1))
  this.starMat=new T.ShaderMaterial({uniforms:{uAlpha:{value:0},uDpr:{value:1}},
   vertexShader:'attribute float size;uniform float uDpr;varying float vS;void main(){vS=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*uDpr;}',
   fragmentShader:'uniform float uAlpha;varying float vS;void main(){vec2 q=gl_PointCoord*2.-1.;float a=max(0.,1.-dot(q,q));gl_FragColor=vec4(vec3(.85,.9,1.)*(.6+vS*.5),uAlpha*a*min(1.,vS*.55));}',
   transparent:true,depthWrite:false,fog:false,blending:T.AdditiveBlending})
  this.stars=new T.Points(sg,this.starMat);this.stars.renderOrder=-89;this.stars.frustumCulled=false;this.stars.visible=false;scene.add(this.stars)
  // ---- sun / moon disc --------------------------------------------------------------------------
  this.discTex=soft(128,[[0,'rgba(255,255,255,1)'],[.16,'rgba(255,255,255,1)'],[.2,'rgba(255,255,255,.55)'],[.45,'rgba(255,255,255,.12)'],[1,'rgba(255,255,255,0)']])
  this.disc=new T.Sprite(new T.SpriteMaterial({map:this.discTex,fog:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending}))
  this.disc.renderOrder=-88;this.disc.visible=false;scene.add(this.disc)
  // ---- particles: smoke, spray, dust ------------------------------------------------------------
  const P=this.P=520
  this.pos=new Float32Array(P*3);this.vel=new Float32Array(P*3);this.col=new Float32Array(P*3)
  this.size=new Float32Array(P);this.alpha=new Float32Array(P);this.age=new Float32Array(P).fill(1e9);this.life=new Float32Array(P).fill(1)
  this.spec=new Float32Array(P*5)   // s0,s1,a0,drag,rise
  this.next=0
  const pg=new T.BufferGeometry()
  pg.setAttribute('position',new T.BufferAttribute(this.pos,3).setUsage(T.DynamicDrawUsage))
  pg.setAttribute('aColor',new T.BufferAttribute(this.col,3).setUsage(T.DynamicDrawUsage))
  pg.setAttribute('aSize',new T.BufferAttribute(this.size,1).setUsage(T.DynamicDrawUsage))
  pg.setAttribute('aAlpha',new T.BufferAttribute(this.alpha,1).setUsage(T.DynamicDrawUsage))
  this.partMat=new T.ShaderMaterial({uniforms:{uScale:{value:600},uLight:{value:1}},
   vertexShader:`attribute float aSize,aAlpha;attribute vec3 aColor;uniform float uScale;varying float vA;varying vec3 vC;varying float vR;
    void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
     float z=max(.35,-mv.z);gl_PointSize=min(900.,aSize*uScale/z);vA=aAlpha*smoothstep(.35,1.4,-mv.z);vC=aColor;vR=fract(position.x*3.1+position.z*1.7);}`,
   fragmentShader:`uniform float uLight;varying float vA;varying vec3 vC;varying float vR;
    void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;
     float n=.82+.18*sin(q.x*5.+vR*6.3)*sin(q.y*4.3+vR*3.1);
     float a=vA*pow(1.-r,1.6)*n;if(a<.004)discard;gl_FragColor=vec4(vC*uLight*(.86+.14*(1.-q.y)),a);}`,
   transparent:true,depthWrite:false,fog:false})
  this.parts=new T.Points(pg,this.partMat);this.parts.frustumCulled=false;this.parts.renderOrder=10;scene.add(this.parts)
  this.carVel=new T.Vector3()
  this.tmp=new T.Vector3();this.wheels=null;this.wheelOwner=null
 }
 // Lighting multipliers for this frame. Called from World.light before it sets the lights.
 mood(d,dt){
  const s=d.settings||{}
  this.clock+=Math.max(0,Math.min(dt||0,.1))
  const want=s.tod===3?cycle(this.clock+CYCLE*.3):Math.min(2,s.tod||0)
  // a menu change mid-run fades over ~2 s instead of snapping
  this.tod=dt?this.tod+(want-this.tod)*Math.min(1,dt*1.6):want
  const rain=[0,.62,1][s.weather||0]??0
  this.wet=dt?this.wet+(rain-this.wet)*Math.min(1,dt*.7):rain
  const k=this.k=blend(this.tod),w=this.wet
  const mul=(a,b)=>a.map((v,i)=>v*lerp(1,b[i],w))
  k.tint=mul(k.tint,[.6,.64,.7]);k.bg*=lerp(1,.82,w);k.fogMul=mul(k.fogMul,[.76,.8,.85]);k.fog*=1+1.35*w
  k.sun*=1-.72*w;k.hemi*=1-.1*w;k.env*=1-.12*w;k.exposure*=1+.06*w;k.glow*=1-.3*w
  k.rain=w;k.storm=Math.max(0,(w-.62)/.38)
  // headlights come on by themselves once when a run starts at dusk, at night or in rain
  if((k.night>.5||w>.5)&&!this.lit.has(d)){this.lit.add(d);d.lights=true}
  return k
 }
 // Per frame, after the camera is placed.
 update(d,dt,cam,q,shelter){
  const k=this.k,w=this.w,r=w.renderer,cpos=cam.position
  // rain streaks
  const rainA=k.rain*(1-shelter)
  this.rain.visible=rainA>.02
  if(this.rain.visible){
   const u=this.rainMat.uniforms
   u.uCam.value.copy(cpos);u.uTime.value=this.clock
   u.uRel.value.set(.9,-10,0).sub(this.carVel)
   r.getDrawingBufferSize(u.uRes.value)
   u.uWidth.value=Math.max(1.7,2.3*u.uRes.value.y/1080)
   u.uAlpha.value=rainA*(.36+.14*k.storm)*(.6+.4*k.glow+.3*k.night)
   u.uColor.value.setRGB(.86,.9,.95).multiplyScalar(lerp(1,.5,k.night))
   this.rain.geometry.instanceCount=Math.round([1100,1700,2400,3000,3200][q]*(.62+.38*k.storm*1.6))
  }
  // sky dressing
  const starA=k.night*(1-k.rain)*(1-shelter*.7)
  this.stars.visible=starA>.02
  this.stars.position.copy(cpos);this.starMat.uniforms.uAlpha.value=Math.min(1,starA)*.95;this.starMat.uniforms.uDpr.value=r.getPixelRatio()
  const sun=w.sun,dir=this.tmp.copy(sun.position).sub(sun.target.position).normalize()
  const sunset=Math.max(0,1-Math.abs(this.tod-1)*1.6),moon=Math.max(0,(this.tod-1.4)/.6)
  const discA=Math.max(sunset,moon)*(1-k.rain)
  this.disc.visible=discA>.03
  if(this.disc.visible){
   this.disc.position.copy(cpos).addScaledVector(dir,455)
   const m=this.disc.material
   if(moon>sunset){m.color.setRGB(1.7,1.8,2);this.disc.scale.setScalar(34)}
   else{m.color.setRGB(9,4.6,2.1);this.disc.scale.setScalar(70)}
   m.opacity=discA
  }
  // unlit (MeshBasic) scenery: foliage cards and signs follow the ambient light; signs stay a little
  // brighter at night because they are retroreflective in the headlights
  const amb=Math.min(1,lerp(1,.62,k.rain*.6))*lerp(1,.13,k.night)*lerp(1,.86,Math.max(0,1-Math.abs(this.tod-1)))*(1-.35*shelter)
  for(const [key,m] of Object.entries(w.mats||{})){
   if(!m?.isMeshBasicMaterial||!/^(leaf|board|turn)/.test(key))continue
   m.userData.base??=m.color.clone()
   m.color.copy(m.userData.base).multiplyScalar(key[0]==='l'?amb:Math.max(amb,.42))
  }
  // lamps: street-lamp heads and tunnel strips glow into the bloom at night
  const lm=w.mats?.light
  if(lm){lm.userData.base??=lm.color.clone();lm.color.copy(lm.userData.base).multiplyScalar(k.lamp)}
  // wet asphalt
  const road=w.mats?.road
  if(road?.userData?.wet){road.userData.wet.value=k.rain;road.normalScale?.setScalar(.55*(1-.5*k.rain))}
  else if(road){road.userData.dry??=road.color.clone();road.color.copy(road.userData.dry).multiplyScalar(lerp(1,.62,k.rain))}
  d.cabinDim=Math.min(1,k.night*.92+k.rain*.22)*(1-.5*shelter)
  // the 2D smoke overlay steps aside while this runs
  d.smoke3d=performance.now()
  this.particles(d,dt,cam,q,shelter)
 }
 wheelPoints(){
  const p=this.w.player
  if(this.wheelOwner!==p){
   this.wheelOwner=p
   const L=p.root.getObjectByName('wheel_rear_L'),R=p.root.getObjectByName('wheel_rear_R')
   this.wheels=L&&R?[L,R]:null
  }
  return this.wheels
 }
 emit(x,y,z,vx,vy,vz,c,s0,s1,a0,life,drag,rise){
  const i=this.next;this.next=(i+1)%this.P
  this.pos.set([x,y,z],i*3);this.vel.set([vx,vy,vz],i*3);this.col.set(c,i*3)
  this.spec.set([s0,s1,a0,drag,rise],i*5);this.age[i]=0;this.life[i]=life
 }
 particles(d,dt,cam,q,shelter){
  const car=this.w.player.root,h=Math.min(Math.max(dt||0,0),.05)
  // car velocity from the drive's own speed and slip (frame-rate independent)
  car.updateMatrixWorld()
  const fwd=this.tmp.set(0,0,-1).applyQuaternion(car.quaternion),lat=new T.Vector3(1,0,0).applyQuaternion(car.quaternion)
  this.carVel.copy(fwd).multiplyScalar((d.reverse?-1:1)*(d.speed||0)).addScaledVector(lat,d.roam?0:(d.lateral||0))
  const k=this.k,v=d.speed||0,light=lerp(1,.2,k.night)*(1-.25*k.rain)
  this.partMat.uniforms.uLight.value=light*(1-.35*shelter)+.35*shelter*.6
  const r=this.w.renderer,size=r.getDrawingBufferSize(this.tmp2??=new T.Vector2())
  this.partMat.uniforms.uScale.value=size.y/(2*Math.tan(cam.fov*Math.PI/360))
  const budget=[.35,.6,.85,1,1][q]
  if(h>0&&car.visible!==false&&!d.total){
   const wheels=this.wheelPoints(),pts=[]
   const side=new T.Vector3(1,0,0).applyQuaternion(car.quaternion),back=new T.Vector3(0,0,1).applyQuaternion(car.quaternion)
   if(wheels)for(const wh of wheels){const p=wh.getWorldPosition(new T.Vector3());p.y=car.position.y+.12;pts.push(p)}
   else{const s=d.spec||{},hw=(s.width||1.9)*.4,hb=(s.base||2.7)*.5;for(const sg of [-1,1])pts.push(car.position.clone().addScaledVector(side,sg*hw).addScaledVector(back,hb).setY(car.position.y+.12))}
   const cv=this.carVel,R=()=>Math.random()-.5
   // tyre smoke: the drive's smoke telemetry (wheelspin, slides, line-lock burnouts)
   const smoke=Math.min(1,(d.smoke||0)*1.25+(d.lineLock?.9:0))*(1-.6*k.rain)
   const sRate=smoke>.04?smoke*62*budget:0
   // spray from standing water
   const spray=k.rain>.08&&v>6?k.rain*Math.min(1,v/38)*58*budget*(1-shelter):0
   // verge dust when the tyres run off the asphalt edge
   const dust=!d.roam&&k.rain<.3&&v>6&&Math.abs(d.offset||0)>5.05?Math.min(1,v/30)*34*budget:0
   for(const p of pts){
    for(let n=this.carry(sRate*h,0);n>0;n--){
     const g=.8+Math.random()*.1
     this.emit(p.x+R()*.4,p.y+.05,p.z+R()*.4,cv.x*.22+R()*1.6,.5+Math.random()*.6,cv.z*.22+R()*1.6,[g,g,g*1.02],.55,3.6+Math.random()*1.8,.34*smoke+.08,1.7+Math.random()*1.1,1.5,.42)
    }
    for(let n=this.carry(spray*h,1);n>0;n--){
     this.emit(p.x+R()*.3,p.y,p.z+R()*.3,cv.x*.62+back.x*2+R()*1.4,1+Math.random()*1.6,cv.z*.62+back.z*2+R()*1.4,[.8,.83,.87],.3,2.4+Math.random(),.16+.12*k.storm,.55+Math.random()*.35,2.4,-.6)
    }
    for(let n=this.carry(dust*h,2);n>0;n--){
     this.emit(p.x+R()*.5,p.y,p.z+R()*.5,cv.x*.3+R()*2,.6+Math.random()*.8,cv.z*.3+R()*2,[.64,.56,.45],.5,3.2,.26,1.3+Math.random()*.6,1.6,.2)
    }
   }
  }
  // integrate
  for(let i=0;i<this.P;i++){
   const a=this.age[i]+=h,life=this.life[i]
   if(a>=life){this.alpha[i]=0;this.size[i]=0;continue}
   const o=i*3,s=i*5,t=a/life,drag=Math.exp(-this.spec[s+3]*h)
   this.vel[o]*=drag;this.vel[o+2]*=drag;this.vel[o+1]=this.vel[o+1]*drag+this.spec[s+4]*h
   this.pos[o]+=this.vel[o]*h;this.pos[o+1]+=this.vel[o+1]*h;this.pos[o+2]+=this.vel[o+2]*h
   this.size[i]=lerp(this.spec[s],this.spec[s+1],Math.sqrt(t))
   this.alpha[i]=this.spec[s+2]*Math.min(1,a/.06)*(1-t)**1.4
  }
  const g=this.parts.geometry
  for(const n of ['position','aColor','aSize','aAlpha'])g.attributes[n].needsUpdate=true
 }
 // fractional emission: carries the remainder between frames
 carry(x,k){const a=this.acc??=[0,0,0];a[k]+=x;const n=Math.floor(a[k]);a[k]-=n;return n}
}
