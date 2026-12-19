// Atmosphere for the 3D world (World owns one).
//  • Conditions: ten presets (CONDITIONS) from clear day to a midnight thunderstorm and a foggy
//    mountain morning. Each sets a time of day, cloud cover, overcast, rain, fog, valley fog and
//    lightning; every value eases toward the new preset, so changes are gradual, never a cut.
//  • Time of day is a set of multipliers on the route's own lighting (sun, sky panorama, hemisphere
//    fill, reflection probe, fog, exposure). Night is dark and neutral (no colour filter): the light
//    comes from street lamps (with pools on the asphalt), headlights, lit offices and the moon.
//  • Weather: a cloud layer that drifts and thickens into an overcast deck, wet asphalt (darker,
//    glossy, puddles; see asphalt.js), 3D rain streaks that lean with the car's speed, tyre spray,
//    headlight beams scattered by rain and fog, and lightning with distant thunder.
//  • Night sky: stars and a moon; the sun disc at sunset. Street-lamp heads and lamps glow (HDR -> bloom).
//  • Particles: tyre smoke (from the drive's own slip/drift telemetry), wet-road spray and verge dust.
// Nothing here touches audio. The low-power (software GL) path gets the same lighting, rain and particles.
import * as T from './lib/three.module.min.js'
import {ssr} from './golden.js?v=1'
import {terrainUniforms} from './terrain.js?v=2'

const KEYS=[ // 0 day, 1 sunset, 2 night: multipliers on the route lighting
 {tint:[1,1,1],bg:1,fogMul:[1,1,1],fog:1,sunTint:[1,1,1],sun:1,elev:1,hemiTint:[1,1,1],ground:[1,1,1],hemi:1,env:1,exposure:1,night:0,glow:1,lamp:1},
 // golden hour: a low warm key light against a cool sky fill (the sky itself is golden.js)
 {tint:[1,.7,.52],bg:.92,fogMul:[1,.75,.6],fog:1.45,sunTint:[1,.74,.44],sun:1.85,elev:.33,hemiTint:[.86,.88,1],ground:[.62,.5,.4],hemi:.5,env:.9,exposure:1.2,night:.1,glow:.9,lamp:1.5},
 // night: neutral and dark; a faint moon and sky fill, everything else comes from the lamps
 {tint:[.07,.075,.095],bg:.6,fogMul:[.05,.05,.058],fog:1.15,sunTint:[.66,.72,.88],sun:.055,elev:1.15,hemiTint:[.4,.42,.5],ground:[.15,.14,.15],hemi:.075,env:.07,exposure:1.28,night:1,glow:.24,lamp:4.2},
]
export const TIMES=['Day','Sunset','Night','Cycle'],WEATHER=['Clear','Rain','Storm']
// tod 0 day · 1 sunset · 2 night; rain 0..1; wet 0..1: standing water without rain; cloud cover 0..1; over: overcast deck; fog multiplier;
// valley: low fog that pools in valleys; bolt: lightning frequency
export const CONDITIONS=[
 {name:'Clear Day',tod:0,rain:0,cloud:.2,over:0,fog:1,valley:0,bolt:0},
 {name:'Golden Hour',tod:1,rain:0,cloud:.34,over:0,fog:1.1,valley:0,bolt:0},
 {name:'Overcast',tod:0,rain:0,cloud:1,over:1,fog:1.8,valley:0,bolt:0},
 {name:'Light Rain',tod:0,rain:.42,cloud:1,over:1,fog:2.1,valley:0,bolt:0},
 {name:'Heavy Rain',tod:0,rain:1,cloud:1,over:1,fog:3.1,valley:0,bolt:.25},
 {name:'Midnight City',tod:2,rain:0,cloud:.24,over:0,fog:1,valley:0,bolt:0},
 {name:'Midnight Thunderstorm',tod:2,rain:1,cloud:1,over:1,fog:2.4,valley:0,bolt:1},
 {name:'Foggy Mountain Morning',tod:.6,rain:0,cloud:.5,over:.45,fog:2.2,valley:1,bolt:0},
 {name:'Dynamic Day',cycle:true,rain:0,cloud:.3,over:0,fog:1,valley:0,bolt:0},
 // the storm has passed: golden sun on a soaked road. Appended last, so saved choices keep their index.
 {name:'After the Storm',tod:1,rain:0,wet:1,cloud:.34,over:0,fog:1.35,valley:0,bolt:0},
]
// Saves from before the presets only had a time of day and a weather setting.
export function conditionOf(s){
 if(s.sky!=null&&CONDITIONS[s.sky])return s.sky
 const t=s.tod??0,w=s.weather??0
 return t===3?8:w===2?(t===2?6:4):w===1?3:t===1?1:t===2?5:0
}
// ...and other parts of the game still read them (challenges, menus)
export function legacyOf(i){const c=CONDITIONS[i];return {tod:c.cycle?3:c.tod>=1.5?2:c.tod>=.8?1:0,weather:c.rain>=.9?2:c.rain>0?1:0}}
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
  // ---- cloud layer: a drifting fbm deck over the sky panorama, thickening into overcast --------------
  this.cloudMat=new T.ShaderMaterial({
   uniforms:{uCover:{value:0},uOver:{value:0},uTime:{value:0},uSun:{value:new T.Vector3(0,1,0)},uSunCol:{value:new T.Color()},uFog:{value:new T.Color()},
    uFlash:{value:0},uNight:{value:0},uCity:{value:0},uDay:{value:1},uFade:{value:1}},
   vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform float uCover,uOver,uTime,uFlash,uNight,uCity,uDay,uFade;uniform vec3 uSun,uSunCol,uFog;varying vec3 vDir;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<5;i++){a+=w*n(p);p=p*2.03+vec2(1.7,9.2);w*=.5;}return a;}
    void main(){
     vec3 d=normalize(vDir);if(d.y<-.03)discard;
     vec2 uv=d.xz/(d.y+.1)*1.35+vec2(uTime*.0065,uTime*.0022);
     float f=fbm(uv)*.72+fbm(uv*2.9+vec2(-uTime*.011,uTime*.004))*.38;
     float edge=mix(.66,.18,uCover);
     float dens=smoothstep(edge,edge+.24,f);
     dens=max(dens,uOver*smoothstep(.12,.55,f+uOver*.4));
     float thick=smoothstep(edge,edge+.5,f)*(.6+.4*uOver);
     float toward=max(0.,dot(d,uSun));
     // sunlit tops and silver linings by day, a dark grey deck in overcast, city glow underneath at night
     vec3 base=mix(uFog*1.12+vec3(.05)*uDay,uFog*.7,uOver*.75);
     vec3 col=mix(base,uSunCol,uDay*(1.-uOver)*(.18+.55*pow(toward,5.)));
     col*=1.-.42*thick*uOver-.25*thick*(1.-uOver)*(1.-pow(toward,3.));
     col+=uSunCol*uDay*(1.-uOver)*pow(toward,12.)*(1.-thick)*.9;
     col+=vec3(1.,.62,.36)*.05*uNight*uCity*(1.-d.y)*(.5+.5*thick);
     col+=vec3(.82,.86,1.)*uFlash*(.35+.9*thick);
     float hz=smoothstep(-.03,.16,d.y);
     col=mix(uFog,col,hz);
     gl_FragColor=vec4(col,dens*mix(.35,1.,hz)*uFade);
    }`,
   transparent:true,depthWrite:false,fog:false,side:T.BackSide})
  this.clouds=new T.Mesh(new T.SphereGeometry(470,48,24),this.cloudMat);this.clouds.renderOrder=-87;this.clouds.frustumCulled=false;this.clouds.visible=false;scene.add(this.clouds)
  // ---- lightning: a jagged ribbon in the sky for the length of the flash ----------------------------
  this.boltMat=new T.MeshBasicMaterial({color:new T.Color(5,5.4,7),transparent:true,depthWrite:false,fog:false,toneMapped:false,side:T.DoubleSide,blending:T.AdditiveBlending})
  this.bolt=new T.Mesh(new T.BufferGeometry(),this.boltMat);this.bolt.renderOrder=-86;this.bolt.frustumCulled=false;this.bolt.visible=false;scene.add(this.bolt)
  this.flash=0;this.boltT=4;this.strike=null
  // ---- headlight beams: light scattered by rain, mist and fog in front of the lamps ---------------
  const cone=new T.CylinderGeometry(.1,6.2,34,24,6,true);cone.translate(0,-17,0);cone.rotateX(Math.PI/2+.035)
  this.beamMat=new T.ShaderMaterial({uniforms:{uI:{value:0},uTime:{value:0}},
   vertexShader:'varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vV=mv.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*mv;}',
   fragmentShader:`uniform float uI,uTime;varying vec2 vUv;varying vec3 vN,vV;
    void main(){float along=1.-vUv.y;float fade=pow(1.-along,1.7)*smoothstep(0.,.05,along);
     float edge=pow(abs(dot(normalize(vN),normalize(vV))),1.4);
     float grain=.85+.15*sin(along*40.-uTime*9.+vUv.x*31.);
     gl_FragColor=vec4(vec3(1.,.95,.84)*uI*fade*edge*grain,1.);}`,
   transparent:true,depthWrite:false,fog:false,side:T.DoubleSide,blending:T.AdditiveBlending})
  this.beams=new T.Group();this.beams.matrixAutoUpdate=false;this.beams.visible=false
  for(const x of [-.64,.64]){const m=new T.Mesh(cone,this.beamMat);m.position.set(x,.72,-2.05);m.frustumCulled=false;m.renderOrder=12;this.beams.add(m)}
  scene.add(this.beams)
  this.c={tod:0,rain:0,cloud:.2,over:0,fog:1,valley:0,bolt:0,wet:0};this.first=true
  this.carVel=new T.Vector3()
  this.tmp=new T.Vector3();this.wheels=null;this.wheelOwner=null
 }
 // Lighting multipliers for this frame. Called from World.light before it sets the lights.
 mood(d,dt){
  const s=d.settings||{},P=CONDITIONS[conditionOf(s)],c=this.c
  this.clock+=Math.max(0,Math.min(dt||0,.1))
  const want=P.cycle?cycle(this.clock+CYCLE*.3):P.tod
  // a change mid-run eases over a few seconds (rain arrives and clears more slowly)
  const ease=(key,target,rate)=>{c[key]=this.first||!dt?target:c[key]+(target-c[key])*Math.min(1,dt*rate)}
  ease('tod',want,.9);for(const key of ['cloud','over','fog','valley','bolt'])ease(key,P[key],.7);ease('rain',P.rain,.45);ease('wet',P.wet||0,.45)
  this.first=false
  this.tod=c.tod;this.wet=c.rain
  const k=this.k=blend(this.tod),w=this.wet,o=c.over
  const mul=(a,b,t)=>a.map((v,i)=>v*lerp(1,b[i],t))
  // overcast: the sun is gone, the sky fill grows a little and everything greys
  k.tint=mul(k.tint,[.7,.72,.76],o);k.bg*=lerp(1,.72,o);k.sun*=1-.8*o;k.hemi*=1+.4*o;k.env*=1-.08*o;k.elev=lerp(k.elev,1.2,o*.5)
  k.fogMul=mul(k.fogMul,[.9,.92,.95],o)
  // rain on top of that
  k.tint=mul(k.tint,[.82,.85,.88],w);k.bg*=lerp(1,.88,w);k.fogMul=mul(k.fogMul,[.86,.88,.9],w)
  k.sun*=1-.5*w;k.hemi*=1-.08*w;k.env*=1-.1*w;k.exposure*=1+.05*w;k.glow*=1-.3*w
  k.fog*=c.fog*(1+.5*w)
  // valley fog: pale and soft, the low sun diffused through it
  k.fogMul=mul(k.fogMul,[1.1,1.08,1.05],c.valley*(1-k.night));k.sun*=1-.35*c.valley;k.hemi*=1+.2*c.valley
  k.valley=c.valley;k.cloud=c.cloud;k.over=o
  k.rain=w;k.wet=Math.max(w,c.wet)
  // how much of the golden sky shows: full at sunset, gone by night and under overcast
  const gs=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
  k.gold=gs(.35,.9,this.tod)*(1-gs(1.15,1.7,this.tod))*(1-o)*(1-w)
  k.storm=Math.max(0,(w-.62)/.38)
  // lightning lights the whole scene for a few hundredths of a second
  const f=k.flash=this.lightning(dt||0,c.bolt)
  if(f>0){k.hemi+=f*(.5+1.8*k.night);k.bg+=f*.6;k.env+=f*.6;k.tint=k.tint.map(v=>v+f*.55);k.hemiTint=k.hemiTint.map(v=>Math.max(v,.85))}
  // headlights come on by themselves once when a run starts at dusk, at night, in rain or fog
  if((k.night>.5||w>.5||c.valley>.5||o>.8)&&!this.lit.has(d)){this.lit.add(d);d.lights=true}
  return k
 }
 lightning(dt,bolt){
  if(bolt<.05&&!this.strike)return 0
  this.boltT-=dt
  if(this.boltT<=0&&bolt>=.05){
   this.boltT=lerp(16,5,bolt)*(.45+Math.random()*1.1)
   const n=Math.random()<.6?3:2,pulses=[0]
   for(let i=1;i<n;i++)pulses.push(pulses[i-1]+.07+Math.random()*.1)
   this.strike={t:0,pulses,power:.55+Math.random()*.45,near:Math.random()}
   this.makeBolt()
   // sound travels ~340 m/s: a near strike cracks almost at once, a distant one rolls in seconds later
   this.onThunder?.(.25+this.strike.near*4.5,this.strike.power*(1-.5*this.strike.near),this.strike.near)
  }
  let f=0
  const st=this.strike
  if(st){
   st.t+=dt
   for(const p of st.pulses){const u=st.t-p;if(u>=0&&u<.4)f=Math.max(f,(u<.015?u/.015:1)*Math.exp(-u*14))}
   f*=st.power
   if(st.t>1.1)this.strike=null
  }
  return f
 }
 makeBolt(){
  const cam=this.w.camera,fw=new T.Vector3();cam.getWorldDirection(fw);fw.y=0;fw.normalize()
  const az=Math.atan2(fw.x,fw.z)+(Math.random()-.5)*2.2,R=430+Math.random()*25
  const dir=new T.Vector3(Math.sin(az),0,Math.cos(az)),side=new T.Vector3(dir.z,0,-dir.x)
  const P=[],V=[],I=[]
  const branch=(x,y,len,steps,width)=>{
   let px=x,py=y
   for(let i=0;i<steps;i++){
    const nx=px+(Math.random()-.5)*24,ny=py-len/steps*(.7+Math.random()*.6)
    const a=dir.clone().multiplyScalar(R).addScaledVector(side,px).setY(py),b=dir.clone().multiplyScalar(R).addScaledVector(side,nx).setY(ny)
    const wv=side.clone().multiplyScalar(width*(1-i/steps*.6)),k=V.length/3
    V.push(...a.clone().sub(wv).toArray(),...a.clone().add(wv).toArray(),...b.clone().add(wv).toArray(),...b.clone().sub(wv).toArray());I.push(k,k+1,k+2,k,k+2,k+3)
    if(Math.random()<.16&&width>.5)P.push([nx,ny,len*.4,5,width*.45])
    px=nx;py=ny
   }
  }
  branch((Math.random()-.5)*80,170+Math.random()*60,200,16,1.3)
  while(P.length)branch(...P.pop())
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(V,3));g.setIndex(I)
  this.bolt.geometry.dispose();this.bolt.geometry=g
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
  const discA=Math.max(sunset,moon)*(1-k.rain)*(1-k.over)
  this.disc.visible=discA>.03
  if(this.disc.visible){
   this.disc.position.copy(cpos).addScaledVector(dir,455)
   const m=this.disc.material
   if(moon>sunset){m.color.setRGB(1.7,1.8,2);this.disc.scale.setScalar(34)}
   else{m.color.setRGB(9,4.6,2.1);this.disc.scale.setScalar(70)}
   m.opacity=discA
  }
  // clouds
  const cu=this.cloudMat.uniforms,fogC=w.scene.fog?.color
  this.clouds.visible=(k.cloud>.02||k.over>.02)&&k.gold<.98;cu.uFade.value=1-k.gold
  this.clouds.position.copy(cpos)
  cu.uCover.value=k.cloud;cu.uOver.value=k.over;cu.uTime.value=this.clock;cu.uFlash.value=k.flash
  cu.uNight.value=k.night;cu.uCity.value=d.city?1:0;cu.uDay.value=1-k.night
  cu.uSun.value.copy(dir);cu.uSunCol.value.copy(sun.color).multiplyScalar(Math.min(1.6,.6+k.sun*.5))
  if(fogC)cu.uFog.value.copy(fogC)
  // lightning bolt
  this.bolt.visible=k.flash>.04&&shelter<.5;this.bolt.position.copy(cpos);this.boltMat.opacity=Math.min(1,k.flash*1.6)
  // headlight beams follow the car (also in the cockpit view, where the car body is hidden)
  const player=w.player,lights=d.lights&&!d.total&&player
  const scatter=Math.min(1,.06+k.rain*.5+(k.fog-1)*.11+k.valley*.35)*lerp(.12,1,Math.max(k.night,k.over*.5,k.valley*.6))
  this.beamMat.uniforms.uI.value=lights?scatter*.17*(1-.5*shelter):0;this.beamMat.uniforms.uTime.value=this.clock
  this.beams.visible=!!lights&&scatter>.02
  if(this.beams.visible){player.root.updateMatrixWorld();this.beams.matrix.copy(player.root.matrixWorld);this.beams.matrixWorldNeedsUpdate=true}
  // lamp heads glow at dusk and night; pools of their light on the asphalt
  const lampM=w.mats?.lamp
  if(lampM){lampM.userData.base??=lampM.color.clone();lampM.color.copy(lampM.userData.base).multiplyScalar(.4*k.lamp+.15*k.over)}
  const poolM=w.mats?.pool
  if(poolM){const a=Math.max(0,k.night-.08)/.92*(1+.45*k.rain)+.25*k.over*k.night;poolM.visible=a>.02;poolM.color.setRGB(1,.79,.55).multiplyScalar(.36*a)}
  // unlit (MeshBasic) scenery: foliage cards and signs follow the ambient light; signs stay a little
  // brighter at night because they are retroreflective in the headlights
  const amb=Math.min(1,lerp(1,.62,k.rain*.6))*lerp(1,.13,k.night)*lerp(1,.86,Math.max(0,1-Math.abs(this.tod-1)))*(1-.35*shelter)
  for(const [key,m] of Object.entries(w.mats||{})){
   if(!m?.isMeshBasicMaterial||m.userData.lit||!/^(leaf|board|turn)/.test(key))continue
   m.userData.base??=m.color.clone()
   m.color.copy(m.userData.base).multiplyScalar(key[0]==='l'?amb:Math.max(amb,.42))
  }
  // lamps: street-lamp heads and tunnel strips glow into the bloom at night
  const lm=w.mats?.light
  if(lm){lm.userData.base??=lm.color.clone();lm.color.copy(lm.userData.base).multiplyScalar(k.lamp)}
  // wet asphalt
  const road=w.mats?.road
  if(road?.userData?.wet){road.userData.wet.value=k.wet;road.userData.rain.value=k.rain;ssr.uTime.value=this.clock%600;road.normalScale?.setScalar(.55*(1-.3*k.wet))}
  else if(road){road.userData.dry??=road.color.clone();road.color.copy(road.userData.dry).multiplyScalar(lerp(1,.62,k.wet))}
  // the tyre-polish overlay would lie on top of the water; soaked ground and lane paint darken with the road
  if(w.mats?.stripe){w.mats.stripe.visible=k.wet<.5}
  terrainUniforms.uWet.value=Math.max(k.rain,k.wet*.55)
  const line=w.mats?.line;if(line&&line.userData.wet)line.userData.wet.value=k.wet
  d.cabinDim=Math.min(1,k.night*.92+k.rain*.22)*(1-.5*shelter)
  d.rainOnGlass=k.rain*(1-shelter)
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
   const spray=k.wet>.08&&v>6?k.wet*Math.min(1,v/38)*58*budget*(1-shelter):0
   // verge dust when the tyres run off the asphalt edge
   const dust=!d.roam&&k.wet<.3&&v>6&&Math.abs(d.offset||0)>5.05?Math.min(1,v/30)*34*budget:0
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
  // Damage: coolant steam and oil smoke from the engine bay (damage.js tiers), and a smoking wreck when TOTALED.
  const fx=d.fx,steam=d.total?.35:fx?fx.steam:0,oil=d.total?.9:fx?fx.smoke:0
  if(h>0&&car.visible!==false&&(steam>0||oil>0)){
   const s=d.spec||{},hl=(s.length||4.6)*.5,R=()=>Math.random()-.5
   const at=d.total?(d.impact?.front??1)*.86:(d.engineAt??1)*.7,o=car.position.clone().addScaledVector(fwd,at*hl)
   o.y+=d.total?.75:.95
   const cv=this.carVel,b=budget*(1-.45*k.rain)
   for(let n=this.carry(steam*34*b*h,3);n>0;n--)
    this.emit(o.x+R()*.7,o.y,o.z+R()*.7,cv.x*.72+R()*.8,.9+Math.random()*.7,cv.z*.72+R()*.8,[.9,.91,.93],.35,2.3+Math.random(),.2*steam+.05,1.1+Math.random()*.5,1.8,.7)
   for(let n=this.carry(oil*30*b*h,4);n>0;n--){const g=.13+Math.random()*.07
    this.emit(o.x+R()*.6,o.y,o.z+R()*.6,cv.x*.72+R()*.7,.7+Math.random()*.6,cv.z*.72+R()*.7,[g,g*.96,g*.93],.45,3.2+Math.random()*1.4,.3*oil+.08,2.1+Math.random()*.9,1.3,.5)}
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
 carry(x,k){const a=this.acc??=[0,0,0,0,0];a[k]+=x;const n=Math.floor(a[k]);a[k]-=n;return n}
}
