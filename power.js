export const specs=[
 {key:'rs',badge:'PORSCHE',title:'911 GT3',series:'RS',label:'911 GT3 RS',tag:'4.0 L FLAT-SIX',tune:'WEISSACH',hp:518,nm:465,top:296,sprint:3.2,limit:9000,idle:950,mass:1515,wheel:.351,base:2.46,width:1.91,length:4.57,ratio:[3.75,2.38,1.72,1.34,1.11,.96,.84],final:4.27,grip:9.06,stop:13.9,corner:13.2,shift:.104,drag:.000364,launch:4800,curve:[.57,.70,.79,.83,.89,.95,.99,1,.978,.893]},
 {key:'svj',badge:'LAMBORGHINI',title:'Aventador',series:'SVJ',label:'Aventador SVJ',tag:'6.5 L V12',tune:'GINTANI STYLE',hp:759,nm:720,top:350,sprint:2.8,limit:8700,idle:920,mass:1670,wheel:.352,base:2.7,width:2.04,length:4.79,ratio:[3.91,2.44,1.81,1.46,1.18,.967,.844],final:3.9,grip:10.32,stop:13.28,corner:12.4,shift:.154,drag:.000304,launch:4550,curve:[.55,.65,.72,.77,.85,.91,.96,1,.98,.86]},
 {key:'gtr',badge:'NISSAN',title:'GT-R',series:'R35',label:'GT-R R35',tag:'3.8 L TWIN-TURBO V6',tune:'WIDEBODY',hp:840,nm:975,top:337,sprint:2.6,limit:7800,idle:865,mass:1810,wheel:.352,base:2.78,width:2.045,length:4.75,ratio:[4.056,2.301,1.595,1.248,1.001,.796],final:3.7,grip:11.25,stop:12.75,corner:11.5,shift:.094,drag:.000345,launch:4200,curve:[.33,.37,.45,.59,.81,.96,1,.98,.90,.77]}
,
 {key:'m5',badge:'BMW',title:'M5',series:'Competition',label:'M5 Competition',tag:'4.4 L TWIN-TURBO V8',tune:'F90 • M xDRIVE',hp:617,nm:750,top:250,sprint:3.3,limit:7200,idle:810,mass:1895,wheel:.343,base:2.982,width:1.903,length:4.982,ratio:[5,3.2,2.143,1.72,1.313,1,.823,.64],final:3.154,grip:9.48,stop:11.93,corner:10.6,shift:.112,drag:.000223,launch:3210,curve:[.42,.65,.96,1,1,1,1,1,.915,.764],front:.54,spring:393,damping:25.5,steering:.91,rollScale:1.13,drive:'AWD',boost:1.43},
 {key:'rcf',badge:'LEXUS',title:'RC F',series:'Track Edition',label:'RC F Track Edition',tag:'5.0 L V8',tune:'STRAIGHT PIPE',hp:472,nm:535,top:270,sprint:4.2,limit:7300,idle:760,mass:1715,wheel:.337,base:2.73,width:1.845,length:4.71,ratio:[4.596,2.724,1.863,1.464,1.231,1,.824,.685],final:3.13,grip:7.20,stop:12.62,corner:11.55,shift:.147,drag:.000231,launch:3630,curve:[.44,.54,.635,.724,.80,.892,.993,1,.933,.86],front:.532,spring:526,damping:30,steering:1.06,rollScale:.84,drive:'RWD'},
 {key:'gt',badge:'FORD',title:'Mustang',series:'GT 5.0',label:'Mustang GT 5.0',tag:'5.0 L COYOTE V8',tune:'STRAIGHT PIPE',hp:460,nm:569,top:250,sprint:4.6,limit:7500,idle:785,mass:1681,wheel:.343,base:2.72,width:1.947,length:4.8,ratio:[3.237,2.104,1.422,1,.814,.622],final:3.55,grip:6.94,stop:11.65,corner:10.18,shift:.242,drag:.000267,launch:3950,curve:[.51,.62,.708,.80,.91,.995,.986,.94,.861,.738],front:.537,spring:338,damping:20,steering:.948,rollScale:1.26,drive:'RWD'},
 {key:'zr1x',badge:'CHEVROLET',title:'Corvette',series:'ZR1X',label:'Corvette ZR1X',tag:'5.5 L TWIN-TURBO V8 HYBRID',tune:'1,250 HP • e-AWD',hp:1250,nm:1320,top:375,sprint:2.0,limit:8000,idle:900,mass:1860,wheel:.352,base:2.722,width:2.024,length:4.685,ratio:[2.91,1.76,1.22,.94,.75,.62,.53,.46],final:5.17,grip:13.8,stop:14.4,corner:13.1,shift:.07,drag:.000362,launch:3600,curve:[.70,.76,.82,.89,.95,1,1,.98,.94,.86],front:.40,spring:470,damping:27,steering:1.02,rollScale:.86,drive:'AWD',boost:1.6,hybrid:true},
 {key:'r8',badge:'AUDI',title:'R8',series:'V10 Performance',label:'R8 V10 Performance',tag:'5.2 L V10',tune:'QUATTRO • STRAIGHT PIPE',hp:611,nm:580,top:331,sprint:3.1,limit:8700,idle:1050,mass:1695,wheel:.345,base:2.65,width:1.94,length:4.429,ratio:[3.13,2.19,1.63,1.29,1.03,.84,.69],final:4.6,grip:10.0,stop:13.5,corner:12.7,shift:.085,drag:.00031,launch:4500,curve:[.60,.69,.76,.82,.88,.93,.97,1,.99,.93],front:.42,spring:450,damping:25,steering:1.04,rollScale:.92,drive:'AWD'},
 {key:'jesko',badge:'KOENIGSEGG',title:'Jesko',series:'Attack',label:'Jesko Attack',tag:'5.0 L TWIN-TURBO V8 • E85',tune:'1,600 HP • LST 9-SPEED',hp:1600,nm:1500,top:350,sprint:2.5,limit:8500,idle:950,mass:1520,wheel:.36,base:2.7,width:2.03,length:4.61,ratio:[3.4,2.55,1.98,1.6,1.33,1.12,.96,.84,.74],final:3.6,grip:10.8,stop:15.6,corner:14.6,shift:.035,drag:.00034,launch:4200,curve:[.40,.50,.66,.85,.96,1,1,.99,.96,.90],front:.44,spring:540,damping:31,steering:1.08,rollScale:.74,drive:'RWD',boost:2.0,lst:true,activeWing:true}
]
for(const [i,p] of specs.entries()){
 p.drive??=i?'AWD':'RWD'
 p.front??=[.39,.43,.54][i]
 p.rollScale??=1;p.steering??=1;p.spring??=460;p.damping??=24
}
specs[2].boost=1.67

// Per-car behaviour that used to be keyed by array position.
const extra={
 rs:{short:'911 GT3 RS',img:'rs',glb:'gt3rs',gen:1,revRate:4.2,pops:0,dvSound:'dv',look:{tail:2.3,lampY:.885,lampX:.66,signalX:.76,jet:.075,jetY:.40,jetZ:2.33,vapour:.075}},
 svj:{short:'Aventador SVJ',img:'svj',glb:'svj',gen:1,revRate:4.5,pops:1,look:{tail:2.497,lampY:.78,jet:.367,vapour:.367}},
 gtr:{img:'gtr',glb:'gtr',gen:1,revRate:4.2,pops:1,dvSound:'flutter',look:{tail:2.497,lampY:.78,jet:.725,vapour:.725}},
 m5:{short:'M5 Competition',revRate:3.8,throttleRate:9,boostRate:8,boostMix:.72,look:{tail:2.521,lampY:.797,jet:.637,vapour:.628},synthV8:.1,cabinTone:2700},
 rcf:{short:'RC F Track',revRate:4.6,look:{tail:2.406,lampY:.782,jet:.658,vapour:.659},synthV8:.08},
 gt:{short:'Mustang GT',revRate:3.92,burnout:true,spinGain:.71,look:{tail:2.482,lampY:.67,jet:.636,vapour:.63},synthV8:0},
 zr1x:{revRate:4.4,throttleRate:12,boostRate:9,boostMix:.78,look:{tail:2.36,lampY:.81,jet:.2,jetY:.44,jetZ:2.41,vapour:.2,quad:true},synthV8:.05,spinGain:.12},
 r8:{revRate:5.2,throttleRate:13,look:{tail:2.24,lampY:.81,jet:.62,jetY:.34,jetZ:2.27,vapour:.62},synthV8:0,limiterPop:.2},
 jesko:{revRate:5.6,throttleRate:14,boostRate:11,boostMix:.62,dvSound:'flutter',look:{tail:2.33,lampY:.76,jet:.06,jetY:.68,jetZ:2.38,vapour:.06,center:true},synthV8:.04,spinGain:.34}
}
const paintName={'rs': 'Carrara white metallic', 'svj': 'Volcanic black', 'gtr': 'Carrara white metallic', 'm5': 'Frozen Deep Lagoon', 'rcf': 'Sonic Titanium', 'gt': 'Obsidian clearcoat', 'zr1x': 'Torch Red', 'r8': 'Mythos Black metallic', 'jesko': 'Crystal White pearl'}
for(const p of specs){
 const e=extra[p.key];Object.assign(p,{img:p.key,glb:p.key,gen:2,pops:1,dvSound:'dv',throttleRate:11,boostRate:5,boostMix:.57,burnout:false,spinGain:.22,synthV8:0,cabinTone:3850,limiterPop:.11},e,{paintName:paintName[p.key]})
}
import {tuned} from './profile.js?v=9'
const clamp=(n,l=0,h=1)=>Math.min(h,Math.max(n,l))
export const chase=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt)
export function setup(d){
 const p=d.spec=d.stock?specs[d.id]:tuned(specs[d.id])
 d.tops=[0,...p.ratio.map(k=>p.limit*Math.PI*p.wheel/(30*p.final*k))]
 d.smoke=d.slip=d.rearSpin=d.boost=d.shiftTime=d.throttle=d.spin=d.steer=d.surge=d.skid=d.speed=d.lateral=d.cut=d.heave=d.bounce=d.pitch=d.roll=d.yawRate=d.hurt=d.flash=d.burst=d.jolt=d.limiter=d.lock=d.cool=0
 d.driftAngle=d.driftChain=d.driftHold=d.tcCut=0;d.handbrake=false;d.lineLock=false;d.gear=1;d.rpm=p.idle;d.ignition=1;d.reverse=false;d.free=false;d.gas=false;d.braking=false
}
function pop(d,k){
 if(d.lock>0)return
 d.lock=.32+Math.random()*.2;d.burst=k*(.63+Math.random()*.52);d.flash=.071+Math.random()*.12;d.emit('pop',d.burst)
}
export function shift(d,dir){
 const p=d.spec;let g=d.gear+dir
 // Light Speed Transmission: a downshift on throttle jumps straight to the lowest usable gear.
 if(p.lst&&dir<0&&d.throttle>.5)while(g>1&&d.speed<d.tops[g-1]*.86)g--
 if(d.shiftTime>.03||g<1||g>p.ratio.length||d.reverse)return
 if(dir<0&&d.speed>d.tops[g])return d.emit('notice','DOWNSHIFT LOCKED')
 if(dir<0&&p.gen>1&&d.speed/d.tops[g]>.62)pop(d,.51)
 if(dir>0&&d.rpm>p.limit*.68&&d.throttle>.55&&p.pops)pop(d,1)
 d.shiftRPM=d.rpm;d.gear=g;d.shiftTime=p.shift;d.cut=0;d.limiter=false;d.shifting=dir;d.emit('shift',dir)
}
// Arcade-leaning drift model. driftAngle is the body's yaw relative to its
// direction of travel (radians, + = nose right). The handbrake unloads the rear,
// power holds the angle (more easily on RWD), steering into the slide catches it.
function drift(d,dt,p,push,traction,assist,hb,steer){
 const v=d.speed,a=d.driftAngle,rwd=p.drive==='RWD'
 let target=0,rate=1.7
 if(v>5&&!d.reverse){
  if(hb&&Math.abs(steer)>.1){target=Math.sign(steer)*Math.min(.95,.34+v*.012)*Math.abs(steer);rate=3.4}
  else if(hb&&Math.abs(a)>.05){target=a*1.05;rate=1.2}
  else if(Math.abs(a)>.07){
   const power=clamp(push*d.throttle/(traction*(rwd?.55:.8))-.35)*(rwd?1:.3)
   const counter=-Math.sign(a)*steer
   target=Math.sign(a)*Math.min(1.05,Math.abs(a)*(.72+.5*power)+.28*power*Math.max(0,-counter))*(1-.55*Math.max(0,counter))
   rate=1.2+2.2*Math.max(0,counter)+(power?0:.9)
  }
  if(!hb&&rwd&&Math.abs(a)<.07&&Math.abs(steer)>.6&&d.throttle>.9&&push>traction*1.05&&v<45&&!assist.tc){target=Math.sign(steer)*.3;rate=1.4}
 }
 if(assist.drift){target=clamp(target,-.72,.72);if(Math.abs(a)>.6)rate+=1.5
  // Assist: hands off the wheel means the car gathers itself up instead of holding the slide.
  if(!hb&&Math.abs(steer)<.1){target*=.55;rate+=.8}}
 if(assist.esc&&!hb){target*=.35;rate+=2.6}
 d.driftAngle=chase(a,target,rate,dt)
 if(Math.abs(d.driftAngle)<.004&&!target)d.driftAngle=0
}
// Free revving in neutral. Engine speed is integrated from torque, not eased toward a target:
//   d(rpm)/dt = G * (T_engine - T_loss)          (normalised so peak wide-open torque = 1)
// T_engine = torque curve x air the throttle lets through (choked at small openings, so part
// throttle settles at a steady RPM) x boost (turbos barely spool unloaded) x fuel (cut at the limiter).
// T_loss = friction (rising with RPM) + pumping (manifold vacuum at a closed throttle): the lift-off fall rate.
// G comes from the car's revRate (light flywheels rev faster), so tuning parts still change it.
// The idle valve opens below idle, so a sharp lift dips under idle and recovers, as real engines do.
export function freeRev(d,dt,p,tt=!!p.boost,sv=p.key==='svj'){
 const r=Math.max(0,d.rpm/p.limit),G=(p.freeUp||p.revRate*2350)/.81
 const tq=x=>{const i=Math.min(8,Math.floor(x*9));return p.curve[i]+(p.curve[i+1]-p.curve[i])*clamp(x*9-i)}
 // Idle valve: holds the idle speed (raised by the start-up flare), opening further the lower the RPM drops.
 const boost=tt?p.boostMix+(1-p.boostMix)*(.45+.55*d.boost):1,fuel=d.cut>0?0:1
 const r0=p.idle/p.limit,base=(.24+.3*r0*r0)/(tq(r0)*(tt?p.boostMix+(1-p.boostMix)*.45:1)+.16)
 const idle=p.idle+(d.ignition>.07?970*Math.sin(d.ignition*Math.PI):0)
 const air=Math.min(1,Math.max(1.08*d.throttle**1.7/Math.max(r,.08),clamp(base+(idle-d.rpm)/250)))
 const T=tq(r)*air*boost*fuel,loss=.08+.3*r*r+.16*(1-air)
 d.rpm=clamp(d.rpm+G*(T-loss)*dt+Math.sin(d.time*24)*2.5*(1-d.throttle),p.idle*.72,p.limit+90)
 // Fuel-cut limiter: a short cut, the engine falls on its own losses, fuel returns. Repeats while held.
 d.limiter=d.throttle>.3&&(d.rpm>=p.limit-40||d.cut>0&&d.rpm>p.limit-480)
 if(d.rpm>=p.limit&&!d.cut){
  d.cut=.045+Math.random()*.02;d.emit('cut')
  if((sv||p.gen>1)&&Math.random()<(sv?.26:p.limiterPop)*.6)pop(d,sv?.53:.32)
 }
}
export function motion(d,dt,key,slope){
 const p=d.spec,sv=p.key==='svj',tt=!!p.boost,v=d.speed,u=v/80,steer=key.Axis!=null&&Math.abs(key.Axis)>.08?clamp(key.Axis,-1,1):+!!key.KeyD-!!key.KeyA,brake=!!key.KeyS,gas=!!key.KeyW
 d.lineLock=p.burnout&&!!key.KeyH&&v<2&&!d.reverse&&!brake&&d.gear===1
 const hb=d.handbrake=!!key.Handbrake&&!d.showroom&&!d.reverse
 // Neutral (clutch in): the showroom engine always, or the Rev key at a stop. key.Throttle (0..1) is an
 // analog pedal from the garage slider or a controller trigger; without it Rev/Space is a full-throttle blip.
 d.free=!!(key.Rev||d.showroom)&&!d.lineLock;d.braking=brake||d.lineLock||hb&&v>.5;d.launch=brake&&gas&&v<.9&&!d.reverse
 const want=d.free?(key.Throttle!=null?clamp(+key.Throttle||0):key.Rev||key.Space?1:0):0
 const open=d.free?want>.04:gas&&(!brake||d.launch),top=d.reverse?15:d.tops[d.gear],topKph=p.top*(d.fx?d.fx.top:1)
 for(const f of ['cut','shiftTime','flash','lock','cool','ignition'])d[f]=Math.max(0,d[f]-dt)
 d.hurt=Math.max(0,d.hurt-dt*1.65);d.jolt*=Math.exp(-dt*5.7)
 if(d.gas&&!open){
  if(tt&&d.boost>.25&&d.rpm>2900)d.emit(p.dvSound,d.boost)
  if(p.pops&&d.rpm>p.limit*(p.popAt||.66))pop(d,.85)
 }
 d.gas=open;{const aim=d.free?want:+open;d.throttle=chase(d.throttle,aim,aim>d.throttle?p.throttleRate:15,dt)}
 // Damage (damage.js tiers via d.fx): a bent corner pulls the car toward that side at speed.
 const fx=d.fx,pull=fx&&fx.pull&&!d.free?fx.pull*(d.pullSide||0)*clamp(v/14):0
 d.steer=chase(d.steer,clamp(steer+pull,-1,1),(steer?7.7:12.4)*p.steering/(1+u*.32),dt)
 let rpm=v/top*p.limit,slip=(d.gear===1&&!d.reverse)?p.launch*.87:1480
 let target=d.lineLock&&gas?p.limit*.945:d.launch?p.launch:d.free?p.limit*1.047:Math.max(p.idle+Math.sin(d.time*24)*17,rpm+d.slip*p.limit*.23,d.throttle*slip)
 if(d.launch)target+=83*Math.sin(d.time*47)
 if(d.ignition>.07&&!open)target+=970*Math.sin(d.ignition*Math.PI)
 const prog=d.shiftTime/p.shift
 if(prog)target+= (d.shiftRPM-target)*prog**(d.shifting>0?1.6:3)+ (d.shifting<0?Math.sin(Math.PI*prog)*480:0)
 if(d.free&&!prog)freeRev(d,dt,p,tt,sv)
 else{
 d.rpm=clamp(chase(d.rpm,target,d.lineLock?p.revRate:prog?42:23,dt),p.idle-26,p.limit)
 d.limiter=!!(open&&!prog&&!d.launch&&(d.rpm>=p.limit-55||(v>=top-.05&&!d.free)))
 if(d.limiter){
  if(!d.cut){d.cut=.105;d.emit('cut');if((sv||p.gen>1)&&Math.random()<(sv?.26:p.limiterPop))pop(d,sv?.53:.32)}
  d.rpm=p.limit-324*Math.sin(Math.PI*d.cut/.105)**2
 }
 }
 const r=d.rpm/p.limit
 if(tt)d.boost=chase(d.boost,d.throttle*clamp((r-.2)*2.25)*(d.free?.24:d.launch?.85:prog?.68:1),open?p.boostRate:9,dt)
 const idx=Math.min(8,Math.floor(r*9)),torque=p.nm*(p.curve[idx]+(p.curve[idx+1]-p.curve[idx])*(r*9-idx))
 let push=torque*p.ratio[d.gear-1]*p.final*.91/p.mass/p.wheel*(tt?p.boostMix+(1-p.boostMix)*d.boost:1)
 // Mechanical damage: lost power, and misfires (a short fuel cut with a backfire) from the mechanical tier on.
 if(fx){
  push*=fx.power
  if(fx.misfire&&open&&!d.free&&!prog&&!d.cut&&d.rpm>p.idle*1.4&&Math.random()<fx.misfire*dt*2.4){d.cut=.1;d.misfire=.1;d.emit('cut');if(Math.random()<.3)pop(d,.38)}
  if(d.misfire>0){d.misfire-=dt;push*=.22}
 }
 // Rear axle normal load increases under power. Line lock holds the front brakes.
 const rwd=p.drive==='RWD'&&p.gen>1,weight=1-p.front+clamp(d.surge,-10,10)*.506/(9.81*p.base)
 const traction=(rwd?p.grip*clamp(weight/.595,.72,1.09):p.grip)*(1-.15*Math.abs(d.roll)*20)*(d.offroad?.56:1)*(1-d.damage*.0017)
 const spinDemand=d.lineLock&&gas?1:rwd&&!d.free&&!d.reverse&&!brake&&!prog?clamp((push*d.throttle-traction)/4.6)*clamp((18-v)/10)*p.spinGain:0
 const assist=d.settings.assist||{}
 if(assist.tc&&!d.lineLock&&spinDemand>.18)d.tcCut=chase(d.tcCut,1,14,dt);else d.tcCut=chase(d.tcCut,0,6,dt)
 const demand=assist.tc&&!d.lineLock?spinDemand*.25:spinDemand
 d.slip=chase(d.slip,demand,demand>d.slip?7:5,dt)
 drift(d,dt,p,push,traction,assist,hb,steer)
 d.smoke=chase(d.smoke,Math.max(clamp((d.slip-.26)*1.6),clamp((Math.abs(d.driftAngle)-.12)*2.4)*clamp(v/12)),spinDemand>.3||d.driftAngle?3.3:1.9,dt)
 let acc=hb&&v>.3&&!brake?-p.stop*.38:brake?-p.stop*(d.offroad?.52:1):d.free||prog>.16?0:Math.min(traction,push*d.throttle)*(1-d.slip*.1)*(1-.8*clamp((v*3.6-topKph+2)/8))
 if(!brake&&!hb)acc*=1-.1*d.tcCut*(1-clamp(Math.abs(d.driftAngle)*3))
 acc-=Math.abs(Math.sin(d.driftAngle))*(2.2+v*.045)
 acc-=.159+v*v*p.drag+(!open&&!d.free?r*1.48:0)+Math.sin(slope)*9.81*(d.reverse?-1:1)+(d.offroad?2.2+v*.06:0)
 d.speed=d.showroom||v<.085&&(!open||d.free)&&!d.lineLock?0:d.lineLock?Math.max(0,v-p.stop*dt):clamp(v+dt*acc,0,Math.min(top,topKph/3.6))
 d.surge=chase(d.surge,clamp((d.speed-v)/dt,-15,12),10,dt)
 if(d.settings.automatic&&!d.lineLock&&!d.free&&!prog&&!d.reverse){
  if(r>.966&&gas)d.shift(1)
  else if(d.gear>1&&v<d.tops[d.gear-1]*(gas?.82:.54))d.shift(-1)
 }
 const bump=Math.sin(d.meters*1.456)*.0016+Math.sin(d.meters*.441)*.003+Math.sin(d.meters*3.28)*.00095
 d.bounce+=dt*((bump*clamp(v/8)*(d.offroad?5:1)-d.heave)*p.spring-d.bounce*p.damping)
 d.heave+=d.bounce*dt;d.pitch=chase(d.pitch,d.surge*.00254*p.rollScale,p.spring/51,dt)
 d.spin=(d.spin+v*(d.reverse?-1:1)*dt/p.wheel)%(2*Math.PI)
 d.rearSpin=(d.rearSpin+dt*(v*(d.reverse?-1:1)/p.wheel+d.slip*Math.max(0,d.rpm*Math.PI/(30*p.final*p.ratio[d.gear-1])-v/p.wheel)))%(Math.PI*2)
 d.meters+=d.speed*dt
 return d.speed*(d.reverse?-1:1)
}

// Measure a spec by running the same physics the car drives with.
// Returns 0-100 km/h time, top speed (km/h), 100-0 km/h braking distance (m)
// and a cornering figure (lateral grip limit, m/s²).
export function benchmark(spec){
 const d={id:specs.findIndex(s=>s.key===spec.key),settings:{automatic:true,assist:{tc:true}},time:0,meters:0,damage:0,offroad:false,showroom:false,emit(){}}
 d.shift=dir=>shift(d,dir)
 setup(d);d.spec=spec;d.tops=[0,...spec.ratio.map(k=>spec.limit*Math.PI*spec.wheel/(30*spec.final*k))];d.rpm=spec.idle
 const dt=1/120,gas={KeyW:true}
 let sprint=null,top=0,last=0
 for(let i=0;i<120*80;i++){
  d.time+=dt;motion(d,dt,gas,0)
  if(sprint==null&&d.speed>=100/3.6)sprint=d.time
  if(i%240===0){if(d.speed-last<.02&&d.time>10)break;last=d.speed}
  top=Math.max(top,d.speed)
 }
 // braking from 100 km/h
 setup(d);d.spec=spec;d.tops=[0,...spec.ratio.map(k=>spec.limit*Math.PI*spec.wheel/(30*spec.final*k))];d.speed=100/3.6;d.gear=3
 let dist=0
 for(let i=0;i<120*10&&d.speed>0;i++){motion(d,dt,{KeyS:true},0);dist+=d.speed*dt}
 return {sprint:sprint??99,top:top*3.6,brake:dist,corner:spec.corner*1.14,mass:spec.mass,hp:spec.hp}
}
export function meters(b){
 const c=(v,lo,hi)=>Math.round(100*clamp((v-lo)/(hi-lo)))
 return {Acceleration:c(6-b.sprint,6-5.5,6-1.8),'Top speed':c(b.top,230,420),Braking:c(45-b.brake,45-42,45-24),Handling:c(b.corner,10.5,17.5),Power:c(b.hp/b.mass*1000,150,1100)}
}
